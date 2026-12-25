await ready
go(2)
for (let j = 0; j < 250 && !base; j++) await new Promise((ok) => setTimeout(ok, 30))
if (
  !base ||
  !p.opts.area ||
  !localActive(p.opts) ||
  p.opts.localLight !== 45 ||
  (p.opts.area.label && !p.map)
)
  throw Error('map reload')
action('area:toggle')
action('area:mask')
if (!$('.areaOverlay')) throw Error('overlay')
action('area:remove')
if (localActive(p.opts) || $('.areaOverlay')) throw Error('remove')
return 'Local edits survived restart.'
