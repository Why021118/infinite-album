// Interpolation in an sRGB cube. The fourth channel is a protection weight.
static inline double node(const unsigned short *lut, int i, int j, int k,
                          int end, double a, double b, double c) {
  return (lut[i] * (1 - a) + lut[j] * (a - b) + lut[k] * (b - c) +
          lut[end] * c) /
         257.;
}
static inline double luminance(const Byte *p) {
  return .2126 * p[0] + .7152 * p[1] + .0722 * p[2];
}
__attribute__((export_name("grade"))) void
grade(const Byte *restrict src, Byte *restrict out, int w, int h,
      const unsigned short *lut, int n, double mix, double skin, double micro) {
  int plane = n * n;
  for (int y = 0; y < h; y++)
    for (int x = 0; x < w; x++) {
      const int pos = 4 * (y * w + x);
      const Byte *p = src + pos;
      if (!p[3])
        continue;
      int u = p[0] * (n - 1), v = p[1] * (n - 1), z = p[2] * (n - 1);
      int r = u / 255, g = v / 255, b = z / 255;
      if (r == n - 1)
        r--;
      if (g == n - 1)
        g--;
      if (b == n - 1)
        b--;
      int a = u - r * 255, d = v - g * 255, f = z - b * 255;
      int i = 4 * (r + n * g + plane * b), end = i + 4 * (1 + n + plane);
      int first = 4, second = 4 * n, last = 4 * plane;
#define SORT(A, B, P, Q)                                                       \
  if (A < B) {                                                                 \
    int temp = A;                                                              \
    A = B;                                                                     \
    B = temp;                                                                  \
    temp = P;                                                                  \
    P = Q;                                                                     \
    Q = temp;                                                                  \
  }
      SORT(a, d, first, second)
      SORT(d, f, second, last)
      SORT(a, d, first, second)
#undef SORT
      int j = i + first, k = end - last;
      double A = a / 255., D = d / 255., F = f / 255.;
      double power =
          mix * (1 - skin * node(lut + 3, i, j, k, end, A, D, F) / 255.);
      double edge = 0;
      if (micro > 0 && x >= 2 && x + 2 < w && y >= 2 && y + 2 < h) {
        int row = 8 * w;
        if (p[-8 + 3] == p[3] && p[8 + 3] == p[3] && p[-row + 3] == p[3] &&
            p[row + 3] == p[3]) {
          double l = luminance(p);
          double diff = l - .25 * (luminance(p - 8) + luminance(p + 8) +
                                   luminance(p - row) + luminance(p + row));
          double mag = __builtin_fabs(diff);
          edge = micro * clamp(diff, -12., 12.) *
                 clamp((mag - 1.5) / 4., 0., 1.) *
                 clamp((64. - mag) / 40., 0., 1.) *
                 clamp(lower(l, 255. - l) / 40., 0., 1.);
        }
      }
      for (int ch = 0; ch < 3; ch++) {
        double target = node(lut + ch, i, j, k, end, A, D, F);
        // Fade spatial enhancement near the channel's own limits.
        double headroom = edge > 0 ? 255. - target : target;
        double delta = edge * clamp(headroom / 18., 0., 1.);
        out[pos + ch] = (Byte)__builtin_nearbyint(
            clamp(p[ch] + power * (target + delta - p[ch]), 0, 255));
      }
    }
}
