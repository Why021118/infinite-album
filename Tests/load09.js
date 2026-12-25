// TEST host only, isolated library. Exercise the real serial queue.
await ready
const ctx = document.createElement('canvas').getContext('2d')
const now = () => Math.round(performance.now())
const rows = []
const t = now()
for (let i = 0; i < count; i++) {
  const [w, h] = count === 100 ? [960, 640] : i ? [8000, 6000] : [6000, 4000]
  ctx.canvas.width = w
  ctx.canvas.height = h
  const fill = ctx.createLinearGradient(0, 0, w, h)
  fill.addColorStop(0, 'hsl(' + i * 3 + ' 50% 25%)')
  fill.addColorStop(1, '#f2d1b0')
  ctx.fillStyle = fill
  ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = '#e6e1d9'
  ctx.font = 'bold 90px sans-serif'
  ctx.fillText('Photo ' + i, 50, 155)
  const value = ctx.canvas.toDataURL('image/jpeg', 0.94).split(',')[1]
  ctx.canvas.width = ctx.canvas.height = 0
  const r = await rpc('drop', { file: 'same.jpg', value })
  if (!r.fresh) throw Error('duplicate')
  rows.push(hydrate(JSON.parse(r.asset)))
}
pics.unshift(...rows)
openBatch()
const pro = neutralPro()
pro.curves[0] = [0, 55, 128, 201, 255]
pro.hsl[1] = [2, -5, 4]
Object.assign(batch08, {
  chosen: new Set(rows),
  mode: 'sync',
  reference: recipe08({ ...defaults(), pro, style: 1, sharp: 15 }),
  size: 0,
  quality: 90,
  fmt: 'jpeg',
})
const start = now()
await batchSetup()
await batchRun()
if (
  records.length !== count ||
  !batch08.jobs.every((j) => j.saved) ||
  new Set(records.map((x) => x.name)).size !== count
)
  throw Error(
    'batch ' + records.length + ' / ' + count + ' ' + batch08.jobs.map((j) => j.error).filter(Boolean)[0],
  )
return JSON.stringify({ n: count, importMs: start - t, exportMs: now() - start })
