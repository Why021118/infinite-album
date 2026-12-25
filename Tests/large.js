// Synthetic 12 MP stress fixture in an isolated test library.
await ready
const check = (v, name) => {
  if (!v) throw Error(name)
}
const c = document.createElement('canvas')
c.width = 4000
c.height = 3000
const ctx = c.getContext('2d', { willReadFrequently: true })
const tile = ctx.createImageData(500, 500)
let seed = 74
for (let i = 0; i < tile.data.length; i += 4) {
  const x = (i / 4) % 500,
    y = Math.floor(i / 2000)
  const color =
    32 + Math.round(12 * Math.sin(x * 0.04) + 18 * Math.cos(y * 0.02)) + (x > 260 && y > 175 ? 66 : 0)
  for (let j = 0; j < 3; j++)
    tile.data[i + j] = color + ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) % 13)
  tile.data[i + 3] = 255
}
for (let j = 0; j < 6; j++) for (let i = 0; i < 8; i++) ctx.putImageData(tile, i * 500, j * 500)
const value = c.toDataURL('image/jpeg', 0.95).split(',')[1]
c.width = c.height = 0
const file = await rpc('drop', { file: '12MP.jpg', value })
const start = performance.now()
acceptBatch([JSON.parse(file.asset)], 0, 0)
for (let i = 0; i < 500 && !(base && p.report); i++) await new Promise((ok) => setTimeout(ok, 30))
check(base.width === (innerWidth < 900 ? 1440 : 1920) && p.w === 4000, 'load original')
const openMs = performance.now() - start
go(2)
for (let i = 0; i < 500 && !base; i++) await new Promise((ok) => setTimeout(ok, 30))
p.report = { ...p.report, subject: '手选主体', box: [0.26, 0.19, 0.38, 0.47], regionMean: 55 }
automatic()
check(p.opts.smart?.tune.local, 'local edit')
p.opts.denoise = 60
p.opts.sharp = 20
let times = []
for (const smartMix of [55, 60, 65, 70, 75]) {
  p.opts.smartMix = smartMix
  const t = performance.now()
  paint()
  times.push(performance.now() - t)
}
action('pixelView')
renderDetail()
const view = $('#detailTile')
check(view.width < 1920 && view.style.display === 'block' && zoom === 1, 'full size tile')
const ox = parseFloat(view.style.left),
  oy = parseFloat(view.style.top)
const actual = view.getContext('2d').getImageData(0, 0, view.width, view.height)
const ref = document.createElement('canvas')
ref.width = p.w
ref.height = 500
// Use the same readback path as outputStrips to avoid GPU color conversion.
const rc = ref.getContext('2d', { willReadFrequently: true })
const y = oy + Math.floor(view.height / 2) - 100
rc.drawImage(im, 0, -y)
const region = adjust(rc.getImageData(0, 0, ref.width, ref.height), p.opts, { w: p.w, h: p.h, y })
for (let row = 100; row < 160; row++) {
  const x = Math.floor(view.width / 2)
  for (let j = 0; j < 200; j++) {
    const a = actual.data[4 * ((row + y - oy) * view.width + x) + j]
    const b = region.data[4 * (row * p.w + x + ox) + j]
    check(a === b, 'crop registration')
  }
}
action('pixelView')
renderDetail()
check(view.style.display === 'none' && zoom === 0, 'fit')
fmt = 'jpeg'
size = 0
quality = 95
const t = performance.now()
const output = renderFile()
const renderMs = performance.now() - t
const img = new Image()
img.src = output.data
await img.decode()
check(img.width === 4000 && img.height === 3000, 'actual encoded dimensions')
await Promise.all([...pendingWrites])
return JSON.stringify({ openMs, previewMs: times, renderMs, size: [img.width, img.height] })
