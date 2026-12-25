await ready
const check = (ok, why) => {
  if (!ok) throw Error(why)
}
const wait = async (f) => {
  for (let i = 0; i < 400; i++) {
    if (f()) return
    await new Promise((ok) => setTimeout(ok, 25))
  }
  throw Error('timeout')
}
const kyoto = pics.find((q) => q.name.includes('八坂通'))
choose(kyoto.id, 2)
await wait(() => base && p.report)
const measured = p.report
check(measured.p10 <= measured.p50 && measured.p50 <= measured.p95, 'percentiles')
p.opts = { ...defaults(), ev: -1, contrast: 18, sat: -13, style: 2, styleRev: 0, power: 48 }
const hand = { ...p.opts }
const matches = (a, b) => a.length === b.length && a.every((v, i) => v === b[i])
const baseline = manualAdjust(base, hand).data
const legacy = { ...hand }
delete legacy.smart
delete legacy.smartMix
delete legacy.denoise
check(matches(adjust(base, legacy).data, baseline), 'pre-0.4 edit compatibility')
check(!$('.smartPanel .main').disabled, 'original proposal available')
$('[data-act=auto]').click()
check(
  p.opts.smart &&
    p.opts.ev === -1 &&
    p.opts.contrast === 18 &&
    p.opts.sat === -13 &&
    p.opts.style === 2 &&
    p.opts.power === 48,
  'preserve manual work',
)
check(!matches(adjust(base, p.opts).data, baseline), 'smart effect applied')
check(matches(adjust(base, { ...p.opts, smartMix: 0 }).data, baseline), 'zero intensity is exact')
action('smartInfo')
check($('#dialog').innerText.includes('百分位'), 'explain measurements')
action('close')
const old = JSON.stringify(p.opts.smart)
action('part:shadow')
check(p.opts.smart.off.includes('shadow'), 'component off')
action('undo')
check(JSON.stringify(p.opts.smart) === old, 'independent undo snapshot')
action('redo')
action('part:ev')
check(!smartActive(p.opts) && matches(adjust(base, p.opts).data, baseline), 'all modules off')
action('removeSmart')
check(matches(adjust(base, p.opts).data, baseline), 'remove layer preserves prior edits')
action('undo')
p.scene = '剪影'
panel()
check($('.smartNote'), 'intent change disclosed')
p.scene = ''
const fixture = {
  ...measured,
  subject: '手选主体',
  regionMean: 46,
  box: [0.25, 0.25, 0.5, 0.5],
  axis: 0.34,
  detail: 0.35,
  noise: 1,
}
const tuning = (fields, scene = '人像', verdict = null) =>
  recommend({ report: { ...fixture, ...fields }, scene, verdict })
check(tuning({}).sharp > 0 && tuning({}).local > 0, 'soft detail and subject')
check(
  !tuning({ axis: 0.24 }).sharp && !tuning({ detail: 0.54 }).sharp && !tuning({ noise: -1 }).sharp,
  'no false restoration',
)
check(!tuning({}, '人像', 'clear').sharp, 'manual verdict')
check(!tuning({ subject: '显著区域' }).local, 'avoid local lift on vague saliency')
check(!tuning({}, '剪影').local && !tuning({}, '夜景').shadow && !tuning({}, '慢门').sharp, 'intent')
check(!Object.values(tuning({ spread: 0 })).some(Boolean), 'blank')
check(tuning({ noise: 7 }).denoise > 0 && !tuning({ noise: 7 }).sharp, 'noise gate')
const smart = smartPlan({ report: fixture })
const isolated = (key) => ({
  ...defaults(),
  smartMix: 100,
  smart: { ...smart, off: Object.keys(parts).filter((k) => k !== key) },
})
const blank = new ImageData(100, 100)
for (let k = 0; k < blank.data.length; k += 4) blank.data.set([48, 48, 48, 255], k)
const center = adjust(blank, isolated('local')).data
check(
  center[0] === 48 && center[4 * (50 * 100 + 50)] > 53 && center[4 * (50 * 100 + 50) + 3] === 255,
  'local mask',
)
const noisy = new ImageData(256, 128)
let seed = 42
for (let i = 0; i < noisy.data.length; i += 4) {
  const v = (i / 4) % 256 < 128 ? 60 : 196
  for (let c = 0; c < 3; c++)
    noisy.data[i + c] = v + ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) % 25) - 12
  noisy.data[i + 3] = 255
}
const clean = adjust(noisy, { ...defaults(), denoise: 75 })
function rms(img) {
  let sum = 0
  for (let i = 0; i < img.data.length; i += 4) {
    const target = (i / 4) % 256 < 128 ? 60 : 196
    for (let c = 0; c < 3; c++) sum += (img.data[i + c] - target) ** 2
  }
  return Math.sqrt(sum / (img.width * img.height * 3))
}
check(rms(clean) < 0.8 * rms(noisy), 'known noise decreases')
const ramp = new ImageData(256, 8)
for (let i = 0; i < ramp.data.length; i += 4) {
  let x = (i / 4) % 256
  ramp.data.set([x, x, x, 255], i)
}
const grad = adjust(ramp, {
  ...defaults(),
  smart: {
    ...smart,
    box: null,
    tune: { ...smart.tune, ev: 8, shadow: 44, high: -28, contrast: 16, sharp: 0 },
  },
}).data
for (let i = 4; i < 1024; i += 4)
  check(grad[i] >= grad[i - 4] && grad[i] === grad[i + 1] && grad[i] === grad[i + 2], 'monotone neutral ramp')
check(grad[0] === 0 && grad[1020] === 255, 'black and white endpoints')
// Verify processing across strip boundaries with detail on both stages.
p.opts = { ...defaults(), smart, sharp: 25, denoise: 25 }
fmt = 'png'
size = 0
const encoded = renderFile(),
  out = new Image()
out.src = encoded.data
await out.decode()
const c = document.createElement('canvas')
c.width = p.w
c.height = p.h
const ctx = c.getContext('2d')
ctx.drawImage(out, 0, 0)
check(matches(ctx.getImageData(0, 0, p.w, p.h).data, adjust(base, p.opts).data), 'no tile seams')
const unaltered = JSON.stringify(p.opts.smart)
const s = $('[data-key=smartMix]')
s.value = 28
s.dispatchEvent(new Event('input', { bubbles: true }))
s.dispatchEvent(new Event('change', { bubbles: true }))
check(p.opts.smartMix === 28 && JSON.stringify(p.opts.smart) === unaltered, 'mix is separate')
action('undo')
check(p.opts.smartMix === 75, 'mix undo')
const snapshot = JSON.stringify(p.opts)
action('mark')
const rect = $('.photo').getBoundingClientRect()
$('.photo').dispatchEvent(
  new PointerEvent('pointerdown', {
    clientX: rect.left + rect.width * 0.4,
    clientY: rect.top + rect.height * 0.6,
    bubbles: true,
  }),
)
await wait(() => p.report?.subject === '手选主体')
check($('.smartNote') && JSON.stringify(p.opts) === snapshot, 'marking preserves old recipe')
automatic()
check(p.opts.smart.subject === '手选主体', 'explicit plan update')
action('unmark')
await wait(() => p.report && p.report.subject !== '手选主体')
check(!p.box, 'restore automatic selection')
await Promise.all([...pendingWrites])
return JSON.stringify({ ok: true, fixtureNoise: rms(noisy), filteredNoise: rms(clean) })
