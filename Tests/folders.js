await ready
const check = (ok, msg) => {
  if (!ok) throw Error(msg)
}
const q = pics.find((q) => q.name.includes('八坂通'))
choose(q.id, 3)
for (let j = 0; j < 400 && !(base && p.report); j++) await new Promise((ok) => setTimeout(ok, 20))
check(base && p.report && folders.length === 6 && styles.length === 26, 'boot')
const ids = folders.flatMap((g) => g[2])
check(new Set(ids).size === 25 && ids.every((id) => isLook({ style: id, styleRev: 1 })), 'catalog')
const sample = (r, g, b) => new ImageData(new Uint8ClampedArray([r, g, b, 255]), 1, 1)
const terrain = { scene: '风光', report: { spread: 52, vivid: 46, p50: 120, p95: 206 } }
for (const [rgb, id] of [
  [[12, 50, 128], 11],
  [[12, 150, 25], 10],
  [[160, 80, 32], 12],
]) {
  check(suggestLook(terrain, sample(...rgb)).opts.style === id, 'local color ' + id)
}
for (const scene of scenes) {
  const ranked = rankedLooks({ ...terrain, scene })
  check(ranked.length === 5 && new Set(ranked.map((r) => r.opts.style)).size === 5, 'unique ranking ' + scene)
}
const select = (sel, v) => {
  $(sel).value = String(v)
  $(sel).dispatchEvent(new Event('change', { bubbles: true }))
}
const current = () => lookRound.options.map((o) => o.style)
const sorted = (ids) =>
  ids
    .slice()
    .sort((a, b) => a - b)
    .join(',')
const snap = () => JSON.stringify(p.opts)
p.opts = { ...defaults(), contrast: 12, ev: -1 }
panel()
const before = snap()
for (let i = 0; i < folders.length; i++) {
  $$('.folderCard')[i].click()
  const ids = folders[i][2]
  check(
    sorted($$('.stylegrid [data-thumb]').map((t) => +t.dataset.thumb)) === sorted(ids) && before === snap(),
    'browse ' + i,
  )
  $('.blindGroup').click()
  check(sorted(current()) === sorted([0, ...ids]), 'folder contest ' + i)
  action('close')
  $('.stylegrid button').click()
  check(p.opts.style === ids[0] && p.opts.ev === -1 && isLook(p.opts), 'style ' + i)
  $('.currentLook button').click()
  check(snap() === before, 'remove ' + i)
  $('.folderBack').click()
}
$('.lookStart').click()
const top = rankedLooks(p).map((r) => r.opts.style)
check(sorted(current()) === sorted([0, ...top.slice(0, 4)]), 'four suggestions')
select('#lookCount', 5)
check(sorted(current()) === sorted([0, ...top]), 'five suggestions')
check($('.lookStudy .pairImages').textContent === 'ABCDEF', 'no labels before reveal')
$('.lookZoom').click()
check($$('.lookTile:not([hidden])').length === 1 && !lookRound.answered, 'zoom')
$('.lookNav [title="下一张"]').click()
check(!$$('.lookTile')[1].hidden, 'next')
$('.lookNav [data-act="lookZoom:-1"]').click()
check($$('.lookTile:not([hidden])').length === 6, 'all')
select('#lookMode', -2)
const first = current()
$('.lookStudy [data-act="lookStart:-2"]').click()
check(
  current().length === 6 &&
    new Set(current()).size === 6 &&
    current().every((id) => !id || !first.includes(id)),
  'fresh random styles',
)
const layout = current().join()
action('lookStats')
action('lookReturn')
check(layout === current().join() && !$('.lookStudy').hidden, 'return without reshuffle')
const ix = current().findIndex((id) => id > 5)
const chosen = lookRound.options[ix]
$$('.pick')[ix].click()
check(snap() === before && $('.chosen').textContent.includes(styles[chosen.style][0]), 'vote without change')
action('lookUse')
check(
  p.opts.style === chosen.style && openFolder === folderFor(chosen.style) && p.opts.ev === -1,
  'apply opens folder',
)
undo()
check(snap() === before, 'undo random choice')
const report = p.report
p.report = { ...report, utility: true }
action('lookStart:-1')
check(lookRound.mode === -2 && $('.lookStudy').textContent.includes('已随机展示'), 'explicit fallback')
action('close')
p.report = report
action('lookStart:-1')
action('lookVote:equal')
action('lookStats')
check(
  $('.lookStats').textContent.includes('随机抽取') && $('.lookStats').textContent.includes('本地推荐'),
  'both modes',
)
action('close')
await Promise.all([...pendingWrites])
check(!dirty, 'local save')
return '25 styles, 6 folders, ranking, shortlist sizes, random redraw, zoom, fallback, voting and undo passed.'
