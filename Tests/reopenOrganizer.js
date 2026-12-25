await ready
const keep = pics.filter((q) => q.file === '回收测试.png')
if (bin09.length !== 1 || keep.length !== 1 || !keep[0].fav || keep[0].opts.ev !== 8 || !backup09)
  throw Error('reopen')
action('library:bin')
action('library:all')
await libraryAction09('restore')
if (bin09.length || pics.filter((q) => q.file === '回收测试.png').length !== 2)
  throw Error('reopen restore')
return 'Recently deleted and edits survived restart.'
