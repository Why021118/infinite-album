await ready
const expect = (condition, key) => {
  if (!condition) throw Error(key)
}
async function wait(check, key) {
  for (let i = 0; i < 350; i++) {
    if (check()) return
    await new Promise((ok) => setTimeout(ok, 40))
  }
  throw Error('timeout: ' + key)
}
expect(pics.length === 13, 'sample count')
let results = []
for (let q of pics) {
  await measurePhoto(q)
  expect(q.report && q.report.mean >= 0, 'missing report for ' + q.name)
  const f = facts(q)
  expect(f.vals.length === 6, 'dimension count')
  results.push([q.name, q.report.scene, f.title])
}
expect(new Set(results.map((x) => x[1])).size > 1, 'scene variance')
choose(pics[0].id)
await wait(() => base && $('.resultRows'), 'measure')
expect(sharpness(p.report) > 0, 'multiscale score')
// Deterministic rubric tests run in the same WebKit runtime as the app.
const fixture = {
  ...p.report,
  width: 1000,
  height: 800,
  spread: 50,
  mean: 120,
  white: 0,
  black: 0,
  edge: 1.15,
  axis: 0.7,
  detail: 0.7,
  noise: 0,
  clip: 0,
  vivid: 30,
  box: [0.2, 0.2, 0.6, 0.6],
  separation: 70,
}
const evaluate = (delta, scene = '通用', verdict = null) =>
  evaluateQuality({ report: { ...fixture, ...delta }, scene, verdict })
expect(evaluate({}).total === 100, 'perfect technical reference')
expect(
  [59, 60, 69, 70, 79, 80, 89, 90, 100].map(gradeFor).join(',') ===
    '重点复查,需改善,需改善,尚可,尚可,良好,良好,优秀,优秀',
  'grade boundaries',
)
const blurred = evaluate({ axis: 0.25, detail: 0.25, edge: 0.2 })
expect(
  blurred.total <= 59 && blurred.pick === 0 && blurred.total === blurred.cap && blurred.avg > blurred.cap,
  'strong blur cap',
)
expect(evaluate({ axis: 0.34, detail: 0.34, edge: 0.4 }).total === 68, 'moderate blur cap')
expect(evaluate({ white: 0.7 }).total <= 59 && evaluate({ white: 0.7 }).pick === 1, 'severe clipping')
expect(evaluate({ noise: 6 }).total === 98 && evaluate({ noise: 6 }).pick === 2, 'weights')
expect(evaluate({ black: 0.15 }, '夜景').total > evaluate({ black: 0.15 }).total, 'night tolerance')
expect(
  evaluate({ axis: -1 }, '慢门').scores[0] === null && evaluate({ axis: -1 }, '慢门').total === 100,
  'intentional blur',
)
expect(
  evaluate({ axis: -1 }).total === null &&
    evaluate({ width: 63 }).count === 0 &&
    evaluate({ spread: 0.2 }).count === 0,
  'withhold unreliable scores',
)
const partial = evaluate({ box: null, noise: 6, vivid: 0 })
expect(
  partial.count === 3 && partial.weight === 85 && partial.total === 98 && partial.scores[5] === null,
  'renormalization',
)
expect(evaluate({ noise: -1, box: null, vivid: 0 }).total === null, 'two axes not enough')
expect(
  evaluate({ axis: 0.25, detail: 0.25, edge: 0.2 }, '人像', 'clear').total === blurred.total,
  'manual review cannot inflate score',
)
for (const key of ['axis', 'white', 'black', 'noise', 'clip', 'separation']) {
  let previous = -1
  for (let i = 0; i <= 100; i++) {
    const value =
      key === 'axis' ? i / 100 : key === 'separation' ? i : key === 'noise' ? 12 - i * 0.12 : 1 - i / 100
    const { total } = evaluate({ [key]: value })
    expect(total >= previous && total <= 100, 'monotonic ' + key)
    previous = total
  }
}
const intentional09 = evaluate({axis:.22,detail:.24,edge:.23},'有意虚化')
expect(intentional09.scores[0]===null&&intentional09.total===100,'intentional blur')
for (const s of scenes) {
  const a = evaluate({}, s)
  expect(a.weights.reduce((a, b) => a + b, 0) === 100 && a.guide, 'scene weights ' + s)
}
expect(evaluate({ noise: 6 }, '夜景').total < evaluate({ noise: 6 }, '风光').total, 'night noise priority')
expect(
  evaluate({ clip: 0.15 }, '美食').total < evaluate({ clip: 0.15 }, '风光').total,
  'food color priority',
)
expect(appearance({ ...fixture, aesthetics: 0.5, utility: false }) === 75, 'separate index')
expect(
  appearance({ ...fixture, aesthetics: 0.7, utility: true }) === null &&
    appearance({ ...fixture, aesthetics: null }) === null,
  'unavailable and utility',
)
expect(
  evaluate({ aesthetics: -1 }).total === evaluate({ aesthetics: 1 }).total,
  'independent technical score',
)
$('.ratingPair button').click()
expect($('#dialog').innerText.includes('观感参考'), 'appearance info')
action('close')

const initial = facts(p).rating
expect($$('.radar .axis').length === 6 && $$('.web circle').length === initial.count, 'six axes')
expect($('.qualityHero strong').textContent === String(initial.total), 'rendered score')
for (let i = 0; i < 6; i++) {
  $('.axis' + i).click()
  expect(
    $('.axis' + i).getAttribute('aria-pressed') === 'true' &&
      $('.evidence h3').textContent.includes(dims[i]),
    'dimension ' + i,
  )
}
$('.rulesBtn').click()
expect(
  $('#dialog').open &&
    $$('.rubric tbody tr').length === 6 &&
    $('.bands .on').innerText.includes(initial.grade),
  'rubric matches photo',
)
$('.rubric summary').click()
expect($('.rubric details').open && $('.rubric details').innerText.includes('0.38 → 52'), 'rubric scales')
action('close')
const originalReport = p.report
p.report = { ...fixture, box: null, noise: 6, vivid: 0 }
panel()
expect(
  !$('.web polygon.profile') && $$('.web circle').length === 3 && $('.axis5 b').textContent === '—',
  'missing axes stay empty',
)
p.report = { ...fixture, spread: 0 }
panel()
expect($('.qualityHero strong').textContent === '—' && !$('.web circle'), 'flat image unscored')
p.report = originalReport
for (const scene of ['剪影', '']) {
  const selector = $('#scene')
  selector.value = scene
  selector.dispatchEvent(new Event('change', { bubbles: true }))
  expect($('.axis0 b').textContent === (scene ? '—' : String(initial.scores[0])), 'change intent')
}

action('inspect')
expect(zoom === 1 && $('.pct').textContent === '100%', 'inspect subject')
action('inspect')
expect(zoom === 0, 'fit after inspection')
const check = { ...p.report, edge: 0.72, axis: 0.28, detail: 0.5 }
expect(facts({ report: check }).vals[0][0] === '偏柔', 'directional blur')
expect(facts({ report: check }).tune.sharp === 0, 'never sharpen likely streaks')
expect(facts({ report: check, scene: '慢门' }).vals[0][0] === '保留意图', 'long exposure')
expect(facts({ report: check, scene: '剪影' }).tune.shadow === 0, 'silhouette')
expect(facts({ report: { ...check, axis: -1 } }).vals[0][0] === '待确认', 'insufficient evidence')
expect(!Object.values(facts({ report: { ...check, spread: 0 } }).tune).some(Boolean), 'flat image')
action('dim:4')
expect($('.call') || !p.report.box, 'bounding box')
action('metadata')
expect($('#dialog').innerText.includes('1920'), 'image dimensions')
action('close')
const original = await rpc('original', { id: p.id })
let src = original.split(',')[1]
const same = await rpc('drop', { value: src, file: 'renamed.jpg' })
expect(!same.fresh, 'dedup sample')
let bad = false
try {
  await rpc('drop', { value: 'AQIDBA==', file: 'bad.png' })
} catch {
  bad = true
}
expect(bad, 'corrupt input')
const c = document.createElement('canvas')
c.width = 720
c.height = 480
const ctx = c.getContext('2d')
ctx.fillStyle = 'rgb(16,16,16)'
ctx.fillRect(0, 0, 720, 480)
ctx.fillStyle = 'white'
ctx.fillRect(0, 0, 80, 90)
ctx.fillStyle = 'red'
ctx.fillRect(610, 390, 110, 90)
const file = '同名 <测试> "01".png'
const bytes = c.toDataURL().split(',')[1]
const first = await rpc('drop', { file, value: bytes })
const again = await rpc('drop', { file, value: bytes })
ctx.fillStyle = '#fff'
ctx.fillRect(0, 0, 720, 480)
const second = await rpc('drop', { file, value: c.toDataURL().split(',')[1] })
expect(first.fresh && !again.fresh && second.fresh, 'same filename, different content')
acceptBatch([JSON.parse(first.asset), JSON.parse(second.asset)], 0, 0)
await wait(() => base && p.report, 'custom analysis')
expect(p.w === 720 && p.report.tiles[1] === 0 && p.report.tiles[3] === 24, 'measured zones')
expect(p.report.mean < 50, 'dark fixture')
action('verdict:clear')
expect(p.verdict === 'clear', 'personal correction')
action('verdict:reset')
expect(!p.verdict, 'clear correction')
action('verdict:soft')
pickSubject([0.1, 0.1, 0.25, 0.25])
await wait(() => p.report?.subject === '手选主体', 'manual')
expect($('.call'), 'new ROI')
expect(!p.verdict, 'discard correction from previous ROI')
action('verdict:clear')
const sc = $('#scene')
sc.value = '人像'
sc.dispatchEvent(new Event('change', { bubbles: true }))
action('like:' + p.id)
go(2)
await wait(() => base, 'editor')
action('auto')
expect(p.opts.smart.tune.ev > 0 && p.opts.smart.tune.shadow > 0, 'adaptive exposure')
expect(!p.opts.ev && !p.opts.shadow && hasEdits(p.opts), 'separate layer')
let slider = $('[data-key=contrast]')
slider.value = 27
slider.dispatchEvent(new Event('input', { bubbles: true }))
slider.dispatchEvent(new Event('change', { bubbles: true }))
action('undo')
expect(p.opts.contrast !== 27, 'undo')
action('redo')
expect(p.opts.contrast === 27, 'redo')
go(3)
await wait(() => base, 'styles')
action('style:2')
action('compare')
expect($('.divider') && $$('[data-thumb]').length === 6, 'compare')
go(4)
await wait(() => base, 'export')
p.out = 'test'
fmt = 'png'
await reviewOutput()
expect(
  review.file && review.after.subject === '手选主体' && review.after.box[0] === 0.1,
  'manual subject locked',
)
expect(review.edited.scene === '人像' && review.original.scene === '人像', 'keep manual intent')
await save()
expect(records.length === 1, 'PNG')
await save()
expect(records.length === 1, 'overwrite protected')
action('backEdit')
fmt = 'jpeg'
await reviewOutput()
expect(review.file && review.file.data.startsWith('data:image/jpeg;base64,'), 'encoded JPEG')
await save()
expect(records.length === 2, 'JPEG')
prefs()
persist()
await Promise.all([...pendingWrites])
expect(!dirty, 'storage error')
return JSON.stringify(results)
