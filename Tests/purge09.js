// Mac TEST host only. Verify against physical files in Scripts/recovery09.py.
await ready
const check = (condition, why) => {
  if (!condition) throw Error(why)
}
const fixture = new Image()
fixture.src = 'data:image/jpeg;base64,' + bytes09
await fixture.decode()
const raw = await rpc('drop', { file: 'external.jpg', value: bytes09 })
const item = JSON.parse(raw.asset),
  id = item.id
check(raw.fresh, 'fresh')
const source = await rpc('original', { id })
await rpc('save', { id, data: source, thumb: item.thumb, name: 'export.jpg' })
await rpc('measure', { id })
await boot()
const selected = pics.find((q) => q.id === id)
selected.fav = true
selected.opts.ev = 4
persist(selected)
await Promise.all([...pendingWrites])
const op = (command) => rpc('organize', { command, ids: [id], value: '{}' })
await op('trash')
await boot()
check(!records.length && !pics.some((q) => q.id === id), 'hidden')
await op('restore')
await boot()
check(records[0]?.id === id && pics.find((q) => q.id === id).opts.ev === 4, 'restore log and edits')
await op('trash')
await op('purge')
await boot()
check(!records.length && !bin09.length && !pics.some((q) => q.id === id), 'purge')
return 'ok'
