await ready
const check = (ok, why) => {
  if (!ok) throw Error(why)
}
const q = pics.find((q) => q.name.includes('八坂通'))
choose(q.id, 3)
for (let j = 0; j < 400 && !(base && p.report); j++) await new Promise((ok) => setTimeout(ok, 20))
check(base && p.report && $$('.folderCard [data-thumb]').length === 6, 'style grid')
const pick = (scene, extra = {}) =>
  suggestLook({
    scene,
    report: { width: 800, height: 600, scene: '室内', p50: 115, p95: 207, vivid: 28, spread: 42, ...extra },
  })?.opts
check(pick('街景').style === 2 && pick('风光').style === 3 && pick('美食').style === 22, 'manual scenes')
check(pick('街景', { subject: '主要人脸' }).style === 6 && pick('建筑', { vivid: 3 }).style === 5, 'subject')
check(pick('夜景', { noise: 5 }).micro === 12 && pick('街景', { white: 0.1 }).style === 1, 'light')
check(!pick('人像', { utility: true }) && !pick('风光', { spread: 1 }) && !suggestLook({}), 'no data')
p.opts = { ...defaults(), ev: -3, style: 2, styleRev: 0, power: 40 }
panel()
check($('.legacy') && lookSummary(p.opts).includes('旧版'), 'legacy')
$('.legacy button').click()
check(isLook(p.opts) && p.opts.power === 40 && !$('.legacy'), 'upgrade')
undo()
check(p.opts.styleRev === 0, 'undo upgrade')
const match = suggestLook(p).opts
$('[data-act=lookApply]').click()
check(Object.keys(match).every((k) => match[k] === p.opts[k]) && p.opts.ev === -3, 'apply')
undo()
check(p.opts.styleRev === 0, 'undo preset')
action('style:5')
check(p.opts.power === 100 && !$('[data-act=guard]'), 'mono')
action('style:3')
action('guard')
check(!p.opts.skinGuard && p.opts.power === 75, 'guard')
const control = $('[data-key=micro]')
control.value = '88'
control.dispatchEvent(new Event('input', { bubbles: true }))
control.dispatchEvent(new Event('change', { bubbles: true }))
check(p.opts.micro === 88, 'manual microcontrast')
undo()
check(p.opts.micro === 50 && !p.opts.skinGuard, 'independent history')
action('style:0')
check(!p.opts.style && p.opts.ev === -3, 'reset look')

const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i])
const clean = adjust(base, p.opts)
const before = JSON.stringify(p.opts)
delete settings.lookVotes055
action('lookStart:0')
const tiles = $$('.lookStudy canvas')
check(tiles.length === 4 && !$('.lookStudy .pairImages').textContent.includes(styles[2][0]), 'blind grid')
check(
  lookRound.options
    .map((o) => o.style)
    .sort()
    .join('') === '0123',
  'counterparts',
)
const baseline = tiles[lookRound.options.findIndex((o) => !o.style)]
check(
  same(clean.data, baseline.getContext('2d').getImageData(0, 0, clean.width, clean.height).data),
  'same corrected baseline',
)
const ix = lookRound.options.findIndex((o) => o.style === 3)
tiles[ix].click()
check(
  lookVotes()[0].label === '冷调通透' &&
    $('.chosen').textContent.includes('冷调通透') &&
    JSON.stringify(p.opts) === before,
  'reveal without change',
)
action('lookUse')
check(p.opts.style === 3 && p.opts.ev === -3 && p.opts.power === 75, 'blind apply')
undo()
check(JSON.stringify(p.opts) === before, 'undo vote application')
action('lookStart:0')
action('lookVote:none')
check(
  lookVotes().length === 1 && lookVotes()[0].label === '都不喜欢' && !$('[data-act=lookUse]'),
  'replace not duplicate',
)
$('#lookMode').value = '2'
$('#lookMode').dispatchEvent(new Event('change'))
check(
  lookRound.options
    .map((o) => o.power)
    .sort((a, b) => a - b)
    .join(',') === '0,50,100',
  'strength triptych',
)
action('lookVote:equal')
check(lookVotes().length === 2 && JSON.stringify(p.opts) === before, 'equal')
action('lookStats')
check($('.lookStats').textContent.includes('无差别'), 'local stats')
action('close')
fmt = 'png'
size = 0
check(base.width === p.w && base.height === p.h && p.h > 512, 'full-resolution fixture')
const testCanvas = document.createElement('canvas')
testCanvas.width = p.w
testCanvas.height = p.h
const context = testCanvas.getContext('2d', { willReadFrequently: true })
for (const style of styles.slice(1).map((_, i) => i + 1)) {
  p.opts = {
    ...defaults(),
    ev: 2,
    smart: smartPlan(p),
    denoise: 60,
    sharp: 25,
    style,
    power: 100,
    micro: 100,
  }
  const original = adjust(base, p.opts)
  const img = new Image()
  img.src = renderFile().data
  await img.decode()
  context.drawImage(img, 0, 0)
  const data = context.getImageData(0, 0, p.w, p.h).data
  check(
    same(original.data, data),
    'strip export seam ' + style + ' at ' + data.findIndex((v, i) => v !== original.data[i]),
  )
}
persist()
await Promise.all([...pendingWrites])
check(!dirty, 'save settings')
return 'Style suggestions, upgrade, blind modes, history and exact PNG parity on 25 recipes passed.'
