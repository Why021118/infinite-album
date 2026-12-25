await ready
const check = (ok, k) => {
  if (!ok) throw Error(k)
}
const wait = async (f) => {
  for (let i = 0; i < 500 && !f(); i++) await new Promise((resolve) => setTimeout(resolve, 20))
  check(f(), 'timeout')
}
const w = 720,
  h = 1080
const c = document.createElement('canvas')
c.width = w
c.height = h
const ctx = c.getContext('2d', { willReadFrequently: true })
const src = ctx.createImageData(w, h)
for (let y = 0, i = 0; y < h; y++)
  for (let x = 0; x < w; x++, i += 4) {
    const t = (x * 7 + y * 3) % 13
    const rgb =
      y < 320
        ? [112, 181, 235]
        : x < 126
          ? [47, 144, 64]
          : x > 585
            ? [205, 145, 116]
            : [133 + t, 91 + t, 69 + t]
    src.data.set([...rgb, 255], i)
  }
ctx.putImageData(src, 0, 0)
const row = JSON.parse(
  (await rpc('drop', { value: c.toDataURL().split(',')[1], file: 'RegionQA.png' })).asset,
)
acceptBatch([row], 0, 0)
await wait(() => base && p.report)
go(2)
await wait(() => base)
const q = { scene: '风光', report: { ...p.report, box: null, subject: '全图' } }
const info = lightProfile(q, src)
const landscape = lightProfile({ ...q, report: { ...q.report, subject: '显著区域', box: [.1,.1,.8,.8] } }, src)
check(!landscape.plan.regions.box, 'attention region must not hide sky')
check(info.green && info.sky && info.plan.skyDepth && info.plan.leafLight, 'light profile')
const onlySky = regionPixels(src, { ...zoneDefaults(), regions: info.plan.regions, skyDepth: 64 })
check(onlySky.data[0] < src.data[0] && onlySky.data[4 * w * 460] === src.data[4 * w * 460], 'sky isolation')
const green = regionPixels(src, { ...zoneDefaults(), regions: info.plan.regions, leafLight: 70 })
check(
  green.data[4 * w * 460 + 1] > src.data[4 * w * 460 + 1] && green.data[0] === src.data[0],
  'vegetation isolation',
)
const a = lightProfile({ ...q, scene: '剪影' }, src)
check(!zoneActive(a.plan), 'silhouette')
action('zone:open')
action('zone:sky')
check($('.zoneMask'), 'visible selection')
action('zone:sky')
check(!$('.zoneMask'), 'hide selection')
action('zone:all')
check(zoneActive(p.opts), 'combined')
action('undo')
check(!hasEdits(p.opts), 'one undo')
action('zone:portrait')
const rect = $('.photo').getBoundingClientRect()
$('.photo').dispatchEvent(
  new PointerEvent('pointerdown', {
    bubbles: true,
    clientX: rect.left + rect.width * 0.5,
    clientY: rect.top + rect.height * 0.5,
  }),
)
await wait(() => p.report?.subject === '手选主体')
check(p.scene === '人像' && $('[data-act="zone:beauty"]'), 'manual face')
action('zone:beauty')
check(p.opts.faceSoft === 24 && zoneActive(p.opts), 'portrait controls')
const corrected = adjust(src, p.opts).data
const center = 4 * (w * 540 + 360),
  edge = 4 * (w * 540 + 619)
check(corrected[center] > src.data[center] && corrected[edge] === src.data[edge], 'face isolation')
const back = regionPixels(src, { ...zoneDefaults(), regions: p.opts.regions, backLight: -55 })
check(back.data[center] === src.data[center] && back.data[edge] < src.data[edge], 'background isolation')
const all = { ...p.opts, skyDepth: 48, leafLight: -52, clarity: 57, backLight: 28, faceTemp: -44 }
check(fastDetail?.regions, 'WebAssembly region kernel loaded')
const scalar = regionPixels(src, all, {}, src, true).data
check(
  regionPixels(src, all).data.every((v, i) => v === scalar[i]),
  'scalar and WebAssembly pixel equality',
)
const snap = JSON.stringify(p.opts)
action('zone:reset')
check(!hasEdits(p.opts), 'clear')
action('undo')
check(JSON.stringify(p.opts) === snap, 'restore')
change({ denoise: 24, sharp: 18, style: 1, clarity: 30, skyDepth: 24, leafLight: 22, backLight: -10 })
fmt = 'png'
size = 0
const png = renderFile()
const image = new Image()
image.src = png.data
await image.decode()
ctx.drawImage(image, 0, 0)
const output = ctx.getImageData(0, 0, w, h).data
const ref = adjust(base, p.opts).data
check(
  ref.every((x, i) => x === output[i]),
  'no seams with denoise, zones and LUT',
)
go(3)
await wait(() => base)
const ranked = rankedLooks(p)
const target = ranked[1].opts.style
const before = JSON.stringify(p.opts)
settings.lookVotes055 = {}
for (const id of ['a', 'b', 'c'])
  settings.lookVotes055[id + '#-1'] = { scene: '人像', style: target, choice: true, power: 49, time: 1 }
settings.lookVotes055['a#-2'] = { scene: '人像', style: target, choice: true, power: 49, time: 2 }
check(rankedLooks(p)[0].opts.style !== target, 'off by default')
action('taste:toggle')
check(tasteProfile('人像', p.id).count === 3, 'no double counting')
check(rankedLooks(p)[0].opts.style === target && before === JSON.stringify(p.opts), 'preference rerank only')
action('taste:toggle')
check(rankedLooks(p)[0].opts.style !== target, 'off restores original')
action('close')
const candidate = pics.find((x) => x.sample)
candidate.opts = { ...defaults(), style: target, power: 60 }
candidate.fav = true
check(tasteProfile('人像', p.id).count === 4, 'favorite')
candidate.fav = false
candidate.history = [{ ...candidate.opts, power: 30 }]
check(tasteProfile('人像', p.id).count === 4, 'power change')
action('lookAdapt')
check(p.opts.power >= 22 && p.opts.power <= 86, 'adaptive look')
action('undo')
check(before === JSON.stringify(p.opts), 'undo adaptation')
await Promise.all([...pendingWrites])
check(!dirty, 'storage')
return '0.7 scene, masks, skin, background, combined, strip parity, preferences and undo passed.'
