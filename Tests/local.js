await ready
const check = (v, m) => {
  if (!v) throw Error(m)
}
choose(pics.find((q) => q.name.includes('八坂通')).id, 2)
for (let j = 0; j < 250 && !(base && p.report); j++) await new Promise((ok) => setTimeout(ok, 30))
p.opts = defaults()
action('area:toggle')
action('area:spot')
await selectArea(0.5, 0.5)
check($('.areaOverlay') && p.opts.area.label === 0, 'mask displayed')
change({ localLight: 45, localWarm: 22 })
const a = adjust(base, p.opts),
  i = 4 * (Math.floor(a.height / 2) * a.width + Math.floor(a.width / 2))
check(a.data[i] > base.data[i] && a.data[0] === base.data[0], 'spot effect')
action('area:invert')
check(adjust(base, p.opts).data[i] === base.data[i], 'inverted')
action('area:pause')
check(adjust(base, p.opts) === base, 'paused')
action('undo')
action('undo')
check(!p.opts.inverse && p.opts.localOn, 'local undo')
const map = await subjectMap(p, true)
action('area:object')
const pos = map?.pixels.findIndex((v) => v > 0) ?? -1
await selectArea(
  pos >= 0 ? ((pos % map.w) + 0.5) / map.w : 0.5,
  pos >= 0 ? (Math.floor(pos / map.w) + 0.5) / map.h : 0.5,
)
check(!!p.opts.area.label === pos >= 0, 'instance or fallback')
const original = adjust(base, p.opts).data
fmt = 'png'
size = 0
const img = new Image()
img.src = renderFile().data
await img.decode()
const c = document.createElement('canvas')
c.width = p.w
c.height = p.h
const ctx = c.getContext('2d')
ctx.drawImage(img, 0, 0)
check(
  ctx.getImageData(0, 0, p.w, p.h).data.every((v, i) => v === original[i]),
  'no mask overlay or seams in export',
)
action('compare')
check(!$('.areaOverlay'), 'no tint during comparison')
action('area:spot')
await selectArea(0.15, 0.15)
action('undo')
check(!!p.opts.area.label === pos >= 0, 'recover prior selection')
persist()
prefs()
await Promise.all([...pendingWrites])
check(!dirty, 'persist area')
return 'Local mask, invert, pause, undo and PNG match. Vision instance ' + p.opts.area.label
