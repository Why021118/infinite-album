// Disposable libraries only. Do not run against user data.
await ready
const check = (ok, name) => {
  if (!ok) throw Error(name)
}
const delay = () => new Promise((ok) => setTimeout(ok, 30))
const wait = async (f) => {
  for (let i = 0; i < 200 && !f(); i++) await delay()
  check(f(), 'timeout')
}
const c = document.createElement('canvas')
c.width = 300
c.height = 200
const ctx = c.getContext('2d')
const imports = []
for (const color of ['#775599', '#DDCC99', '#556688']) {
  ctx.fillStyle = color
  ctx.fillRect(0, 0, 300, 200)
  const value = c.toDataURL().split(',')[1]
  const row = await rpc('drop', { file: '回收测试.png', value })
  imports.push(JSON.parse(row.asset))
}
const [a, b, z] = imports.map((q) => q.id)
acceptBatch(imports, 0, 0)
go(2)
await wait(() => base)
action('like:' + a)
action('precise:ev')
$('#number09 input').value = '0.8'
$('#number09').requestSubmit()
check(p.opts.ev === 8, 'fine control')
settings.recipes08 = [{ name: '示例', value: recipe08(p.opts) }]
prefs()
transfer09()
settings.recipes08 = []
await readRecipes09()
check(settings.recipes08[0]?.value.ev === 8, 'recipe transfer')
$('#transfer09').value = JSON.stringify({
  format: 'PhotoLocal/1',
  recipes: [{ name: 'bad', value: { style: 999 } }],
})
await readRecipes09()
check(settings.recipes08.length === 1, 'invalid recipe')
action('close')
await delay()
libraryAction09('backup')
await libraryAction09('yes-backup')
await wait(() => base)
change({ ev: -5 })
libraryAction09('recover')
await libraryAction09('yes-recover')
await wait(() => base)
check(p.opts.ev === 8 && p.fav, 'recover')
action('library:single-' + a)
action('library:cancel')
await delay()
check(!bin09.length && p.id === a, 'cancel')
let blocked = false
try {
  await rpc('organize', { command: 'trash', ids: [a, pics.find((q) => q.sample).id] })
} catch {
  blocked = true
}
check(blocked && !(await rpc('catalog')).trash.length, 'transaction rejects samples')
blocked = false
try {
  await rpc('organize', { command: 'purge', ids: [a] })
} catch {
  blocked = true
}
check(blocked, 'no direct purge')
action('library:manage')
action('library:select-' + a)
action('library:select-' + b)
action('library:trash')
await libraryAction09('yes-trash')
await delay()
check(
  !$('#dialog').open && bin09.length === 2 && pics.some((q) => q.id === z) && !pics.some((q) => q.id === a),
  'move',
)
acceptBatch([imports[0]], 1, 0)
check(manager09.trash && manager09.chosen.has(a), 'duplicate prompts restore')
await libraryAction09('restore')
await delay()
check(pics.find((q) => q.id === a)?.opts.ev === 8 && pics.find((q) => q.id === a).fav, 'restore')
action('library:bin')
action('library:all')
action('library:purge')
await libraryAction09('yes-purge')
await delay()
check(!bin09.length && !JSON.parse((await rpc('catalog')).assets).some((q) => q.id === b), 'purge')
let missing = false
try {
  await rpc('original', { id: b })
} catch {
  missing = true
}
check(missing, 'purged source')
action('library:single-' + z)
await libraryAction09('yes-trash')
await delay()
check(bin09.length === 1 && bin09[0].id === z, 'leave in trash')
if (platform === 'macOS') {
  await Promise.all([...pendingWrites])
  check((await rpc('archiveLibrary')).startsWith(document.title.startsWith('无限相册') ? '无限相册 备份 ' : 'Photo Local Backup '), 'archive')
}
await Promise.all([...pendingWrites])
return 'Library passed: backup, precise input, transfer, cancellation, rollback, duplicate, restore, purge and trash.'
