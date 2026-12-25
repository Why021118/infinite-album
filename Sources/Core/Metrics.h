#pragma once
#include <stdint.h>
#ifdef __cplusplus
extern "C" {
#endif
typedef struct {
  double mean, black, white, vivid, channelClip, spread, separation;
  double detail, axis, edge, noise, edgeFraction, regionMean;
  int p10, p50, p95;
  int darkTile, brightTile, noisyTile, colorTile;
} PhotoStats;
// Pixels in display orientation, 8-bit sRGB RGBA composited on neutral gray.
// Region is normalized from top left. Tile indices refer to a 5 x 5 grid.
PhotoStats measure(const uint8_t *rgba, int w, int h, double x, double y,
                   double width, double height);
#ifdef __cplusplus
}
#endif
