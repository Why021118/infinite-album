#include "Metrics.h"
#ifdef __wasm__
template <class T> static inline T max(T a, T b) { return a > b ? a : b; }
template <class T> static inline T min(T a, T b) { return a < b ? a : b; }
static inline int clamp(int x, int a, int b) {return min(max(x,a),b);}
static inline double abs(double x) {return __builtin_fabs(x);}
static inline double sqrt(double x) {return __builtin_sqrt(x);}
static inline double ceil(double x) {return __builtin_ceil(x);}
static inline double hypot(double x,double y) {return sqrt(x*x+y*y);}
#else
#include <algorithm>
#include <array>
#include <cmath>
#include <vector>
using namespace std;
#endif
namespace {
struct Tile {
  int count = 0, black = 0, white = 0, clip = 0;
  double noise = 0;
  int patches = 0;
};
#ifdef __wasm__
// The JS caller reserves one residual per 12x12 patch after the luma plane.
struct Patches {
  double* values;
  int count=0;
  void push_back(double v){values[count++]=v;}
  int size() const {return count;}
};
double quantile(Patches &v, double p) {
  if(!v.count) return -1;
  int k=int((v.count-1)*p),left=0,right=v.count-1;
  while(left<right){
    int i=left,j=right;
    double pivot=v.values[(left+right)/2];
    while(i<=j){
      while(v.values[i]<pivot)i++;
      while(v.values[j]>pivot)j--;
      if(i<=j){
        double a=v.values[i];v.values[i++]=v.values[j];v.values[j--]=a;
      }
    }
    if(k<=j)right=j;
    else if(k>=i)left=i;
    else break;
  }
  return v.values[k];
}
#else
double quantile(vector<double> &v, double p) {
  if (v.empty())
    return -1;
  auto it = v.begin() + int((v.size() - 1) * p);
  nth_element(v.begin(), it, v.end());
  return *it;
}
#endif
int zone(int x, int y, int w, int h) { return (y * 5 / h) * 5 + x * 5 / w; }
} // namespace
#ifdef __wasm__
__attribute__((export_name("measure")))
#endif
PhotoStats measure(const uint8_t *rgba, int w, int h, double x, double y,
                   double width, double height) {
  PhotoStats m{};
  m.noise = m.edge = m.separation = -1;
  if (!rgba || w < 1 || h < 1 || w > 8192 || h > 8192)
    return m;
  Tile tiles[25]{};
  int histogram[256]{};
  const int n = w * h;
#ifdef __wasm__
  float* l = (float*)(rgba + n*4);
  Patches residuals{(double*)(l+n)};
#else
  vector<float> l(n);
  vector<double> residuals;
#endif
  int inside = 0;
  double squares = 0, inner = 0;
  int x0 = clamp(int(x * w), 0, w),
      x1 = clamp(int(ceil((x + width) * w)), 0, w);
  int y0 = clamp(int(y * h), 0, h),
      y1 = clamp(int(ceil((y + height) * h)), 0, h);
  for (int j = 0; j < h; j++)
    for (int i = 0; i < w; i++) {
      int k = j * w + i;
      auto p = rgba + 4 * k;
      double a = l[k] = .2126 * p[0] + .7152 * p[1] + .0722 * p[2];
      int high = max(p[0],max(p[1], p[2])), low = min(p[0],min(p[1], p[2]));
      Tile &t = tiles[zone(i, j, w, h)];
      t.count++;
      if (a <= 6) {
        m.black++;
        t.black++;
      }
      if (a >= 249) {
        m.white++;
        t.white++;
      }
      if (high >= 253 && high - low > 25) {
        m.channelClip++;
        t.clip++;
      }
      m.vivid += high - low;
      ++histogram[int(a + .5)];
      m.mean += a;
      squares += a * a;
      if (i >= x0 && i < x1 && j >= y0 && j < y1) {
        inside++;
        inner += a;
      }
    }
  auto percentile = [&](int percent) {
    int rank = int((int64_t(n) * percent + 99) / 100);
    for (int i = 0; i < 256; ++i)
      if ((rank -= histogram[i]) <= 0)
        return i;
    return 255;
  };
  m.p10 = percentile(10);
  m.p50 = percentile(50);
  m.p95 = percentile(95);
  m.regionMean = inside ? inner / inside : m.mean / n;
  if (inside > 0 && inside < n)
    m.separation = abs(m.regionMean - (m.mean - inner) / (n - inside));
  m.mean /= n;
  m.spread = sqrt(max(0., squares / n - m.mean * m.mean));
  m.white /= n;
  m.black /= n;
  m.vivid /= n;
  m.channelClip /= n;
  // Reject strongly textured or clipped blocks. Diagonal difference cancels
  // linear ramps.
  for (int j = 0; j + 12 < h; j += 12)
    for (int i = 0; i + 12 < w; i += 12) {
      double sum = 0, sum2 = 0, hh = 0;
      for (int v = j; v < j + 12; v++)
        for (int u = i; u < i + 12; u++) {
          auto q = &l[v * w + u];
          sum += *q;
          sum2 += q[0] * q[0];
          hh += abs(*q - q[1] - q[w] + q[w + 1]);
        }
      double avg = sum / 144, stddev = sqrt(max(0., sum2 / 144 - avg * avg)),
             sigma = hh / 144 * .626657;
      if (avg < 10 || avg > 245 || stddev > max(6., sigma * 1.7 + 2))
        continue;
      residuals.push_back(sigma);
      auto &t = tiles[zone(i + 6, j + 6, w, h)];
      t.patches++;
      t.noise += sigma;
    }
  if (int(residuals.size()) >= max(5, n / 144 / 80))
    m.noise = quantile(residuals, .5);
  // Normalized high-frequency response on edges only. Skip low-information
  // regions.
  double curvature = 0, energy = 0;
  int valid = 0;
  for (int j = max(1, y0); j < min(h - 1, y1); j++)
    for (int i = max(1, x0); i < min(w - 1, x1); i++) {
      auto q = &l[j * w + i];
      double g = hypot(q[1] - q[-1], q[w] - q[-w]);
      if (g < max(9., m.noise * 4))
        continue;
      double lap = abs(4 * q[0] - q[1] - q[-1] - q[w] - q[-w]);
      curvature += max(0., lap - 2.5 * max(0., m.noise));
      energy += g;
      valid++;
    }
  m.edgeFraction = double(valid) / max(inside, 1);
  if (valid >= max(24, inside / 1600) && energy > 0)
    m.edge = curvature / energy;
  // Compare detail at two distances across the same boundary. Averaging along
  // the boundary and subtracting the noise floor suppresses isolated speckles.
  double fine = 0, wide = 0, fx = 0, fy = 0, wx = 0, wy = 0;
  int textured = 0;
  double floorNoise = max(0., m.noise);
  double gate = max(10., floorNoise * 4);
  for (int j = max(5, y0); j < min(h - 5, y1); j += 2) {
    for (int i = max(5, x0); i < min(w - 5, x1); i += 2) {
      auto q = &l[j * w + i];
      auto grad = [&](int u, int v) {
        return ((q[u - v] + 2 * q[u] + q[u + v]) -
                (q[-u - v] + 2 * q[-u] + q[-u + v])) *
               .25;
      };
      double x = grad(1, w), y = grad(w, 1), bx = grad(4, w),
             by = grad(4 * w, 1);
      double f = x * x + y * y, b = bx * bx + by * by;
      if (max(f, b) < gate * gate)
        continue;
      textured++;
      double penalty = 1.5 * floorNoise * floorNoise;
      fine += max(0., f - penalty);
      wide += max(0., b - penalty);
      fx += x * x;
      fy += y * y;
      wx += bx * bx;
      wy += by * by;
    }
  }
  m.detail = -1;
  m.axis = -1;
  if (textured >= max(12, inside / 4000) && wide > 0) {
    m.detail = sqrt(fine / wide);
    m.axis = sqrt(min((fx + 1) / (wx + 1), (fy + 1) / (wy + 1)));
  }

  double dark = 0, bright = 0, noise = 0, color = 0;
  m.darkTile = m.brightTile = m.noisyTile = m.colorTile = -1;
  for (int i = 0; i < 25; i++) {
    auto t = tiles[i];
    if (!t.count)
      continue;
    double f = 1. / t.count;
    if (t.black * f > dark) {
      dark = t.black * f;
      m.darkTile = i;
    }
    if (t.white * f > bright) {
      bright = t.white * f;
      m.brightTile = i;
    }
    if (t.clip * f > color) {
      color = t.clip * f;
      m.colorTile = i;
    }
    if (t.patches >= 3 && t.noise / t.patches > noise) {
      noise = t.noise / t.patches;
      m.noisyTile = i;
    }
  }
  return m;
}
