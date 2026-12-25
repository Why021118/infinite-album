await ready
const expect = (condition, key) => {
  if (!condition) throw Error(key)
}
async function wait(check, key) {
  for (let n = 0; n < 320; n++) {
    if (check()) return
    await new Promise((ok) => setTimeout(ok, 35))
  }
  throw Error('timeout ' + key)
}
const shot = pics.find((x) => x.sample && x.name.includes('八坂通'))
choose(shot.id, 2)
await wait(() => base && p.report, 'open')
const raw = JSON.stringify(p.report)
expect(
  evaluateQuality({ ...p, scene: '', report: { ...p.report, scene: '美食' } }).weights[0] === 55,
  'automatic uses calibrated weights',
)
expect(evaluateQuality({ ...p, scene: '美食' }).weights[3] === 15, 'manual profile')
fmt = 'png'
size = 0
p.opts = defaults()
await reviewOutput()
expect(review.file && review.after.width === p.w, 'PNG without scaling')
expect(!review.adjusted && reviewStats(review).message.includes('未应用修图'), 'encoding-only comparison')
expect(Math.abs(review.before.mean - review.after.mean) < 1, 'unchanged output')
expect(JSON.stringify(review.before.box) === JSON.stringify(review.after.box), 'auto region lock')
action('backEdit')
automatic()
const history = p.history.length
automatic()
expect(p.history.length === history, 'idempotent optimization')
fmt = 'jpeg'
quality = 95
$('[data-act="review"]').click()
await wait(() => review && !review.busy, 'UI review')
expect($$('.measureRows button').length === 6 && $('.divider') && review.file, 'six deltas')
const optimized = reviewStats(review)
expect(optimized.values[1] > 0, 'shadow recovery')
for (let i = 0; i < 6; i++) {
  $('[data-act="metric:' + i + '"]').click()
  expect($('.evidence h3').innerText.includes(dims[i]), 'metric ' + i)
}
$('.artDiff button').click()
expect($('#dialog').innerText.includes('成片'), 'art comparison')
action('close')
action('undo')
expect(!review && p.opts.ev === 0, 'undo exits review')
change({ ev: 20 })
await reviewOutput()
expect(
  review.after.white > review.before.white && reviewStats(review).values[1] < 0,
  'overexposure warning',
)
expect(JSON.stringify(p.report) === raw, 'no raw cache mutation')
action('backEdit')
go(3)
await wait(() => base, 'styles')
change({ ...defaults(), style: 5, power: 100 })
await reviewOutput()
expect(
  review.after.vivid < 5 && !reviewStats(review).same && reviewStats(review).total === null,
  'no misleading change after grayscale',
)
action('backEdit')
const flight = reviewOutput()
action('backEdit')
await flight
expect(!review, 'dismiss pending review')
change({ ...defaults(), sharp: 34, ev: 2 })
fmt = 'png'
const file = renderFile(),
  src = new Image()
src.src = file.data
await src.decode()
const test = document.createElement('canvas')
test.width = p.w
test.height = p.h
const ctx = test.getContext('2d')
ctx.drawImage(src, 0, 0)
const pixels = ctx.getImageData(0, 0, p.w, p.h).data
const ideal = adjust(base, p.opts).data
expect(
  pixels.length === ideal.length && pixels.every((v, i) => v === ideal[i]),
  'strip boundaries match full sharpening',
)
go(4)
await wait(() => base, 'export')
fmt = 'jpeg'
quality = 78
size = 800
await reviewOutput()
expect(review.file.w === 800 && review.after.width === 800, 'resized JPEG')
expect(review.file.key === exportKey(), 'matching revision')
quality = 80
expect(review.file.key !== exportKey(), 'quality invalidates bytes')
quality = 78
action('backEdit')
const pendingReview = reviewOutput()
await new Promise((ok) => setTimeout(ok, 39))
choose(pics.find((x) => x.sample && x !== shot).id, 2)
await pendingReview
expect(!review && p !== shot, 'switch cannot show stale review')
await Promise.all([...pendingWrites])
return 'Review passed: PNG identity, exposure recovery, regression, B&W omission, six axes, boundary pixels, resize, cancel and navigation.'
