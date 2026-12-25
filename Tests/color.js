await ready
const check = (ok, k) => {
  if (!ok) throw Error(k)
}
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i])
check(typeof fastDetail?.grade === 'function', 'color kernel')
const swatch = new ImageData(256, 64)
let seed = 55
for (let i = 0; i < swatch.data.length; i += 4) {
  const v = (i / 4) % 256
  for (let c = 0; c < 3; c++)
    swatch.data[i + c] = i < 1024 ? v : (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) >>> 24
  swatch.data[i + 3] = i > 1024 && i % 92 === 0 ? 0 : 255
}
const legacy = restoreDetail({ style: 2, power: 75, ev: 1 })
check(legacy.styleRev === 0 && same(adjust(swatch, legacy).data, manualAdjust(swatch, legacy).data), 'legacy')
const skin = new ImageData(
  new Uint8ClampedArray([206, 146, 116, 255, 168, 102, 68, 255, 101, 61, 44, 255, 233, 181, 147, 255]),
  4,
)
const field = new ImageData(40, 24)
for (let i = 0; i < field.data.length; i += 4) {
  const shade = (i / 4) % 40 < 20 ? 100 : 126
  field.data.set([shade, shade, shade, 255], i)
}
const variance = (micro) => {
  const opt = { ...defaults(), style: 3, power: 100, micro }
  const arr = adjust(field, opt).data
  return arr[4 * 420] - arr[4 * 419]
}
check(variance(100) > variance(0), 'local contrast')
const results = {}
for (const id of Object.keys(palette.tables)) {
  const style = Number(id)
  const full = { ...defaults(), style, power: 100 }
  const mono = style === 5
  const output = colorPixels(swatch, full)
  const ref = colorPixels(swatch, full, true)
  check(same(output.data, ref.data), 'reference ' + style)
  check(adjust(swatch, { ...full, power: 0 }) === swatch, 'identity')
  check(!same(swatch.data, output.data), 'visible change')
  let prev = -1
  for (let i = 0; i < output.data.length; i += 4) {
    const [r, g, b, a] = output.data.subarray(i, i + 4)
    check(a === swatch.data[i + 3], 'alpha')
    if (!a) check(same(output.data.subarray(i, i + 4), swatch.data.subarray(i, i + 4)), 'hidden rgb')
    if (mono && a) check(r === g && g === b, 'monochrome')
    if (i < 1024) {
      const y = 0.2126 * r + 0.7152 * g + 0.0722 * b
      check(y >= prev - 0.001, 'gray reversal ' + style + ' ' + i / 4)
      prev = y
    }
  }
  const shift = (on) =>
    colorPixels(skin, { ...full, skinGuard: on }).data.reduce(
      (s, v, i) => s + Math.abs(v - skin.data[i]),
      0,
    ) / 12
  if (!mono) check(shift(true) < shift(false), 'protect skin')
  results[style] = [shift(false), shift(true)]
}
return JSON.stringify(results)
