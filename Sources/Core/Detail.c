// Freestanding numerical kernel. Keep the order of operations in sync with
// Sources/UI/detail.js. Caller supplies the input and an initialized output.
typedef unsigned char Byte;
static inline double lower(double a, double b) { return a < b ? a : b; }
static inline double upper(double a, double b) { return a > b ? a : b; }
static inline double clamp(double v, double lo, double hi) {
  return lower(upper(v, lo), hi);
}
static inline Byte channel(double v, double delta) {
  return (Byte)__builtin_nearbyint(v + clamp(delta, -v * .9, (255 - v) * .9));
}
__attribute__((export_name("refine"))) void
refine(const Byte *restrict in, Byte *restrict out, int w, int h,
       const float *mx, const float *my, double clean, double chroma,
       double sharp, double manual, double range, double gate, double mix) {
  const int row = w * 4;
  const int offsets[] = {-4,      4,       -row, row, -row - 4, -row + 4,
                         row - 4, row + 4, -8,   8,   -2 * row, 2 * row};
  for (int y = 2; y < h - 2; y++) {
    for (int x = 2; x < w - 2; x++) {
      const int i = (w * y + x) * 4;
      const Byte a = in[i + 3];
      if (!a)
        continue;
      const double r = in[i], g = in[i + 1], b = in[i + 2];
      const double t = mx ? upper(0, 1.0 - mx[x] - my[y]) : 0;
      const double amount = upper(manual, sharp * t * t * (3 - 2 * t));
      double sr = 0, sg = 0, sb = 0, mass = 1, near = 0, far = 0, lo = 0,
             hi = 0;
      for (int j = 0; j < 12; j++) {
        const int z = i + offsets[j];
        if (in[z + 3] != a)
          continue;
        const double dr = in[z] - r, dg = in[z + 1] - g, db = in[z + 2] - b;
        if (chroma) {
          const double k = 1 + (dr * dr + dg * dg + db * db) * range;
          const double weight =
              ((j < 4) ? 1.0 : ((j < 8) ? .78 : .48)) / (k * k);
          sr += weight * dr;
          sg += weight * dg;
          sb += weight * db;
          mass += weight;
        }
        if (amount) {
          const double dl = .2126 * dr + .7152 * dg + .0722 * db;
          if (j < 8)
            near -= dl;
          else
            far -= dl;
          lo = lower(lo, dl);
          hi = upper(hi, dl);
        }
      }
      double common = 0;
      if (chroma) {
        const double lum = (.2126 * sr + .7152 * sg + .0722 * sb) / mass;
        common = (mix - chroma) * lum;
      }
      if (amount) {
        const double detail = near * .075 + far * .1;
        const double step = lower(18, upper(0, __builtin_fabs(detail) - gate) *
                                          amount * .021 * (1 - clean * .6));
        common += clamp(detail < 0 ? -step : step, lo * .85, hi * .85);
      }
      const double scale = chroma / mass;
      out[i] = channel(r, sr * scale + common);
      out[i + 1] = channel(g, sg * scale + common);
      out[i + 2] = channel(b, sb * scale + common);
    }
  }
}

#include "Color.h"
#include "Regions.h"

// In-place display-light correction after the independent denoise/sharpen pass.
// Match smartPixels' quarter-code indexing and Uint8ClampedArray tie rounding.
__attribute__((export_name("tone"))) void
tone(Byte *pixels, int w, int h, const float *curve, const float *mx,
     const float *my, double local, double saturation) {
  for (int y = 0; y < h; y++) {
    for (int x = 0; x < w; x++) {
      Byte *p = pixels + (w * y + x) * 4;
      if (!p[3]) continue;
      double r = p[0], g = p[1], b = p[2];
      const double light = .2126 * r + .7152 * g + .0722 * b;
      double bump = curve ? curve[(int)(light * 4 + .5)] : 0;
      if (mx && local) {
        const double t = upper(0, 1.0 - mx[x] - my[y]);
        const double mask = t * t * (3 - 2 * t), a = light / 255;
        bump += mask * local * 3.6 * (1 - a * a) * a / (a + .065);
      }
      if (saturation) {
        const double hi = upper(r, upper(g,b)), lo = lower(r, lower(g,b));
        const double s = saturation * .01 * clamp((hi - 213) / 40, 0, 1)
                         * clamp((hi - lo - 15) / 65, 0, 1);
        r += (r - light) * s;
        g += (g - light) * s;
        b += (b - light) * s;
      }
      if (bump) {
        const double room = bump > 0 ? 255 - upper(r,upper(g,b)) : lower(r,lower(g,b));
        bump *= clamp(room / (2 * __builtin_fabs(bump) + .01), 0, 1);
      }
      p[0] = (Byte)__builtin_nearbyint(clamp(r+bump,0,255));
      p[1] = (Byte)__builtin_nearbyint(clamp(g+bump,0,255));
      p[2] = (Byte)__builtin_nearbyint(clamp(b+bump,0,255));
    }
  }
}
