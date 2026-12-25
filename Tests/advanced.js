// Requires the isolated TEST Mac host or an Electron host with a temporary destination.
await ready
const check = (ok, what) => {
  if (!ok) throw Error(what)
}
const wait = async (f) => {
  for (let i = 0; i < 400 && !f(); i++) await new Promise((ok) => setTimeout(ok, 25))
  check(f(), 'timeout')
}
const neutral = neutralPro()
check(!proActive({}) && !proActive({ pro: neutral }), 'legacy')
check(
  curve08(knots08).every((v, i) => v === i),
  'exact identity',
)
const fixture = new ImageData(
  Uint8ClampedArray.from([255, 0, 0, 255, 118, 118, 118, 255, 33, 45, 68, 0, 0, 255, 255, 255]),
  4,
  1,
)
neutral.hsl[0] = [30, 0, 0]
check(
  String(proPixels(fixture, { pro: neutral }).data) ===
    '255,128,0,255,118,118,118,255,33,45,68,0,0,255,255,255',
  'hue isolation, gray and alpha',
)
check(!grayGain(new ImageData(4, 4), 1, 1), 'transparent picker')
const warm = new ImageData(Uint8ClampedArray.from([185, 165, 131, 255]), 1, 1)
const gray = proPixels(warm, { pro: { ...neutral, wb: grayGain(warm, 0, 0) } }).data
check(gray[0] === gray[1] && gray[1] === gray[2], 'neutral sample')
choose(pics[0].id, 2)
await wait(() => base && p.report)
action('pro:toggle')
action('pro:wb')
action('pro:pick')
check($('#overlay img') && marking === 'wb', 'original on pick')
sampleNeutral(0.4, 0.4)
check(!$('#overlay img') && !marking, 'clear original')
undo()
action('pro:curve')
action('pro:s')
check(proActive(p.opts), 'curve')
action('pro:hsl')
const adjuster = $('[data-pro="1"]')
for (const v of [14, 28]) {
  adjuster.value = v
  adjuster.dispatchEvent(new Event('input', { bubbles: true }))
}
adjuster.dispatchEvent(new Event('change', { bubbles: true }))
undo()
check(p.opts.pro.hsl[0][1] === 0 && p.opts.pro.curves[0][1] === 52, 'undo drag')
undo(true)
check(p.opts.pro.hsl[0][1] === 28, 'redo drag')
action('pro:recipes')
$('#recipeName').value = '城市 / 夕阳'
action('pro:save')
$('#recipeName').value = '城市 / 夕阳'
action('pro:save')
check(settings.recipes08.length === 1 && $('#recipeError').textContent, 'unique recipe')
action('close')
action('pro:reset')
action('pro:recipes')
action('pro:use0')
check(p.opts.pro.hsl[0][1] === 28, 'use recipe')
const state = () => JSON.stringify(pics.map((q) => [q.opts, q.history, q.future]))
const initial = state()
go(4)
await wait(() => base)
action('batch:open')
const b = batch08
check(b.chosen.has(p) && b.mode === 'sync', 'reference')
action('batch:all')
check(b.chosen.size === pics.length, 'select all')
action('batch:none')
for (const q of pics.slice(0, 3)) action('batch:q' + q.id)
b.size = 800
b.prefix = 'Trip/08'
b.fmt = 'png'
await batchAction('setup')
check($('.batchCanvas canvas') && b.jobs.length === 3, 'preview')
await batchAction('next')
check(b.jobs[1].opts.pro.hsl[0][1] === 28, 'shared values')
check(
  !('area' in b.reference) && !('smart' in b.reference) && !('regions' in b.reference),
  'geometry excluded',
)
for (const mode of ['smart', 'look', 'r0']) {
  b.mode = mode
  await batchSetup()
  check(b.jobs[0].opts && $('.batchCanvas canvas'), 'mode ' + mode)
}
const firstPlan = b.jobs[0]
const job = await batchSource(b, firstPlan, false)
const png = await renderProgress(
  () => true,
  () => {},
  { ...job, size: 800, fmt: 'png', quality: 90 },
)
const ref = document.createElement('canvas')
ref.width = png.w
ref.height = png.h
const ctx = ref.getContext('2d', { willReadFrequently: true })
ctx.drawImage(job.image, 0, 0, ref.width, ref.height)
ctx.putImageData(
  adjust(ctx.getImageData(0, 0, ref.width, ref.height), job.opts, {
    w: ref.width,
    h: ref.height,
    map: null,
  }),
  0,
  0,
)
check(png.data === ref.toDataURL('image/png'), 'strip and whole-frame equality')
const renderOriginal = renderProgress
let count = 0
try {
  renderProgress = async (...args) => {
    count++
    if (count === 2) throw Error('injected job failure')
    if (count === 3) batchAction('stop')
    return renderOriginal(...args)
  }
  await batchRun()
} finally {
  renderProgress = renderOriginal
}
check(b.jobs[0].saved && b.jobs[1].error && !b.jobs[2].saved && b.cancel, 'stop after failure')
const first = b.jobs[0].saved
await batchAction('retry')
check(
  b.jobs.every((row) => row.saved) && b.jobs[0].saved === first && b.jobs[1].saved !== first,
  'retry failed and pending only',
)
check(records.length === 3 && state() === initial, 'non-destructive')
action('batch:close')
await wait(() => !batch08)
go(0)
action('batch:open')
check(batch08.mode === 'keep', 'safe home default')
action('batch:q' + pics[0].id)
batch08.size = 800
batch08.fmt = 'jpeg'
await batchAction('setup')
await batchRun()
check(records.length === 4 && records[0].name.endsWith('.jpg'), 'JPEG')
await Promise.all(pendingWrites)
check(!dirty, 'saved')
return 'Professional colour, recipes, masks excluded, 3 PNG + 1 JPEG, failure, cancellation and selective retry passed.'
