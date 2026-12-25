await ready
function check(v, key) {
  if (!v) throw Error(key)
}
const original = JSON.stringify(pics.map((q) => q.opts))
const shot = pics.find((q) => q.name.includes('八坂通'))
const report = JSON.parse(await rpc('measure', { id: shot.id }))
for (const scene of scenes) {
  const tune = recommend({ scene, report: { ...report, noise: 4, regionMean: 60, subject: '主要人脸' } })
  check(Object.values(tune).every(Number.isFinite), 'scene ' + scene)
  if (scene === '剪影') check(!Object.values(tune).some(Boolean), 'silhouette')
  if (['夜景', '慢门'].includes(scene)) check(!tune.ev && !tune.shadow, 'intent')
}
action('study:start')
check($('.studyIntro') && studyStats([]).rate === '—', 'start')
await studyAction('samples')
check(study?.item && $$('.pairImages canvas').length === 2, 'two canvases')
check(
  !$('.pairStage').textContent.includes('优化') && !$('.pairStage').textContent.includes('原图'),
  'hidden',
)
const a = study.item
const canvases = $$('.pairImages canvas')
const image = new Image()
image.src = await rpc('original', { id: a.id })
await image.decode()
const source = canvases[+a.left],
  target = canvases[+!a.left]
const probe = document.createElement('canvas')
probe.width = source.width
probe.height = source.height
const draw = probe.getContext('2d', { willReadFrequently: true })
draw.drawImage(image, 0, 0, probe.width, probe.height)
const originalPixels = draw.getImageData(0, 0, probe.width, probe.height)
const input = source.getContext('2d').getImageData(0, 0, probe.width, probe.height)
check(
  input.data.every((v, i) => v === originalPixels.data[i]),
  'original color channels',
)
const q = pics.find((q) => q.id === a.id)
const smart = smartPlan({ ...q, report: JSON.parse(await rpc('measure', { id: q.id, box: q.box })) })
const resultPixels = adjust(originalPixels, { ...defaults(), smart })
const displayed = target.getContext('2d').getImageData(0, 0, probe.width, probe.height)
check(
  displayed.data.every((v, i) => v === resultPixels.data[i]),
  'optimized color channels',
)
$('#reason').selectedIndex = 2
await studyAction(a.left ? 'a' : 'b')
const b = study.item
await studyAction(b.left ? 'b' : 'a')
await studyAction('equal')
await studyAction('skip')
studyAction('end')
let rows = Object.values(responses())
const result = studyStats(rows)
check(
  result.rate === '33%' && result.total === 3 && result.equal === 1 && result.original === 1,
  'vote orientation',
)
check(responses()[a.id].vote === 'optimized' && responses()[a.id].reason === '色彩自然', 'mapping')
check(JSON.stringify(pics.map((q) => q.opts)) === original, 'unchanged edits')
await Promise.all([...pendingWrites])
check(
  Object.keys(JSON.parse((await rpc('catalog')).preferences).settings.choices043).length === 3,
  'persistence',
)
await studyAction('samples')
check(!responses()[study.item.id] && !study.queue.some((q) => responses()[q.id]), 'unique')
const flight = studyAction('skip')
action('close')
await flight
check(!$('#dialog').open, 'no stale callback')
studyAction('confirm')
studyAction('clear')
check(!Object.keys(responses()).length, 'reset')
await Promise.all([...pendingWrites])
return scenes.length + ' intents, A/B assignment, tie, skip, deduplication, persistence and cancellation passed.'
