#include "Metrics.h"
#include <cassert>
#include <cmath>
#include <cstdio>
#include <random>
#include <vector>

int main() {
  std::vector<uint8_t> buffer(512 * 512 * 4, 255);
  std::mt19937 gen(8);
  auto run = [&](int mode) {
    for (int y = 0; y < 512; y++)
      for (int x = 0; x < 512; x++) {
        int n = mode == 0   ? 0
                : mode == 1 ? 255
                : mode == 2 ? 127
                : mode == 3
                    ? 127 + int(gen() % 41) - 20
                    : 128 + int(105 * std::sin(x * .1) + 9 * std::sin(y * .1));
        if (mode == 5)
          n = ((x / 32 + y / 32) % 2) * 215 + 20;
        for (int k = 0; k < 3; k++)
          buffer[(y * 512 + x) * 4 + k] = n;
      }
    return measure(buffer.data(), 512, 512, 0, 0, 1, 1);
  };
  auto dark = run(0), light = run(1), flat = run(2), noisy = run(3),
       soft = run(4), sharp = run(5);
  assert(dark.p10 == 0 && dark.p95 == 0 && light.p10 == 255 &&
         flat.p10 == 127 && flat.p50 == 127 && flat.p95 == 127);
  assert(sharp.p10 == 20 && sharp.p95 == 235 && sharp.p50 == 20);
  assert(dark.black == 1 && light.white == 1 && flat.black == 0 &&
         flat.white == 0);
  assert(flat.edge == -1 && flat.noise == 0 && noisy.noise > 7);
  assert(sharp.edge > soft.edge && soft.edge >= 0);
  assert(std::abs(flat.mean - 127) < .01);
  printf("Metrics passed. Edge soft %.3f vs sharp %.3f. Noise %.2f vs %.2f\n",
         soft.edge, sharp.edge, flat.noise, noisy.noise);
}
