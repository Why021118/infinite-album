await ready
const check = (value, why) => {
  if (!value) throw Error(why)
}
const wait = async (fn) => {
  for (let j = 0; j < 300 && !fn(); j++) await new Promise((r) => setTimeout(r, 25))
  check(fn(), 'timeout')
}
const shot = pics.find((q) => q.name.includes('八坂通'))
choose(shot.id, 2)
await wait(() => base && p.report)
p.opts = { ...defaults(), sharp: 24, denoise: 60 }
const count = records.length
const steady = adjust(base, p.opts)
p.opts.denoise = 40
const changeResult = adjust(base, p.opts)
check(changeResult !== steady && changeResult.data.some((a, i) => a !== steady.data[i]), 'cache invalidation')
p.opts.denoise = 60
check(
  adjust(base, p.opts).data.every((a, i) => a === steady.data[i]),
  'cache exact',
)
draftPaint()
check(draft.width === 1024, 'fast paint')
paint()
const canvas = $('#canvas').getContext('2d')
check(
  canvas.getImageData(0, 0, base.width, base.height).data.every((a, i) => a === steady.data[i]),
  'settled preview',
)
fmt = 'png'
size = 0
p.out = 'cancel'
const job = save()
check(pending?.rendering && $('#exportBar'), 'in progress')
$('#exportBar button').click()
await job
check(!pending && !$('#exportBar') && count === records.length, 'cancelled save')
const job2 = save()
p.opts.ev = 1
await job2
check(!pending && count === records.length, 'cancel on revision')
let events = []
const png = await renderProgress(
  () => true,
  (n) => events.push(n),
)
check(
  png.data === renderFile().data && events.length >= 2 && events.at(-1) === 100,
  'identical progress render',
)
const job3 = save()
choose(pics.find((q) => q.id !== shot.id).id, 2)
await job3
await wait(() => base && p.report)
check(!pending && records.length === count && !draft, 'switch mid-save')
const task = reviewOutput()
await wait(
  () =>
    $('#reviewProgress')?.textContent.includes('%') ||
    !review?.busy ||
    $('#reviewProgress')?.textContent.includes('编码与测评'),
)
action('backEdit')
await task
check(!review && !$('#reviewProgress'), 'review closed')
const sel = $('#editScene')
sel.value = '剪影'
sel.dispatchEvent(new Event('change', { bubbles: true }))
check(!smartPlan(p) && p.scene === '剪影', 'edit intent')
await Promise.all([...pendingWrites])
check(!dirty, 'write failure')
return 'Preview cache, output equivalence, cancellation during render, switching and intent passed.'
