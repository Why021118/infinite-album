await ready
function check(v, k) {
  if (!v) throw Error(k)
}
const old = restoreDetail({ sharp: 30, denoise: 32 })
check(old.detailMode === 1 && restoreDetail({ sharp: 0 }).detailMode === 2, 'upgrade')
const img = new ImageData(160, 80),
  d = img.data
let seed = 74
for (let i = 0; i < d.length; i += 4) {
  const x = (i / 4) % 160,
    l = x < 78 ? 40 : x >= 82 ? 200 : 40 + [16, 50, 110, 144][x - 78]
  const v = ((seed = Math.imul(seed, 16807) >>> 0) % 31) - 15
  d.set([l + v, l, l - v, 255], i)
}
check(fastDetail, 'compiled kernel')
for (const opts of [
  { sharp: 60, denoise: 75 },
  { chroma: 65 },
  { sharp: 20, protect: 0 },
  { sharp: 100, protect: 95, denoise: 100 },
]) {
  const config = detailParams({ ...defaults(), ...opts })
  config.sharp = 67
  config.box = [0.12, 0.21, 0.37, 0.25]
  const quick = detailPixels(img, config)
  const ref = detailPixels(img, config, {}, true)
  check(
    quick.data.every((v, i) => v === ref.data[i]),
    'compiled pixels',
  )
}
const chroma = adjust(img, { ...defaults(), chroma: 90 })
const enhanced = adjust(img, { ...defaults(), denoise: 75, sharp: 60 })
const before = adjust(img, old)
const legacyRef = manualAdjust(smartPixels(img, old), old).data
check(
  before.data.every((v, i) => v === legacyRef[i]),
  'compatibility',
)
const luma = (d, i) => d[i] * 0.2126 + d[i + 1] * 0.7152 + d[i + 2] * 0.0722
let error = 0,
  total = 0,
  initial = 0,
  final = 0,
  gradient = 0,
  sharpened = 0
for (let y = 2; y < 78; y++)
  for (let x = 2; x < 158; x++) {
    const i = 4 * (160 * y + x)
    initial += Math.abs(d[i] - d[i + 2])
    final += Math.abs(chroma.data[i] - chroma.data[i + 2])
    error += Math.abs(luma(d, i) - luma(chroma.data, i))
    total++
    if (x === 79) {
      gradient += luma(d, i + 4) - luma(d, i)
      sharpened += luma(enhanced.data, i + 4) - luma(enhanced.data, i)
    }
  }
check(error / total < 0.6 && final / initial < 0.6, 'chroma only')
check(sharpened > gradient, 'soft edge improved')
for (let i = 0; i < d.length; i += 4) {
  const value = (i / 4) % 160 < 80 ? 40 : 210
  d.set([value, value, value, 255], i)
}
const fixed = adjust(img, { ...defaults(), sharp: 100 })
check(
  d.every((v, i) => fixed.data[i] === v),
  'no halo across hard steps',
)
const legacy = adjust(img, { ...defaults(), detailMode: 1, sharp: 75 })
check(!d.every((v, i) => legacy.data[i] === v), 'legacy still available')
d[4 * 30 * 160 + 3] = 0
check(adjust(img, { ...defaults(), denoise: 100 }).data[4 * 30 * 160 + 3] === 0, 'transparent')
return JSON.stringify({
  chromaResidual: final / initial,
  lumaError: error / total,
  slopeRatio: sharpened / gradient,
})
