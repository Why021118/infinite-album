// Only small previews stay in the catalog. Load one original at a time.
const rpc = (op, args = {}) => native.postMessage({ op, ...args })
const pendingWrites = new Set()
const stamp = (v) =>
  v
    ? new Date(+v).toLocaleString('zh-CN', {
        month: 'numeric',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '内置样片'
let originalID = '',
  originalSrc = '',
  dirty = false
function write(request) {
  pendingWrites.add(request)
  request
    .catch(() => {
      dirty = true
      msg('照片库写入失败，请检查磁盘空间')
    })
    .finally(() => pendingWrites.delete(request))
}
function persist(q = p) {
  if (!q) return
  const { fav, opts, history, future, out, used, scene, box, verdict } = q
  write(
    rpc('edit', {
      id: q.id,
      value: JSON.stringify({ fav, opts, history, future, out, used, scene, box, verdict }),
    }),
  )
}
function prefs() {
  write(rpc('prefs', { value: JSON.stringify({ last: p.id, settings, list, sort, fmt, quality, size }) }))
}
function hydrate(row, edits = '{}') {
  let r = entry(row.id, row.file.replace(/\.[^.]+$/, ''), row.thumb, stamp(row.created), row.file)
  Object.assign(
    r,
    { fav: false, used: row.created, meta: row.metadata, sample: row.sample, box: null, scene: '' },
    JSON.parse(edits),
  )
  r.opts = restoreDetail(r.opts)
  r.history = r.history.map(restoreDetail)
  r.future = r.future.map(restoreDetail)
  if (r.used) r.time = stamp(r.used)
  return r
}
async function boot(refreshOnly=false) {
  try {
    const catalog = await rpc('catalog')
    const deleted = new Map(catalog.trash || [])
    bin09 = []
    backup09 = catalog.backup
    pics = []
    for(const row of JSON.parse(catalog.assets)){
      const q=hydrate(row,catalog.edits[row.id])
      if(deleted.has(q.id)){q.deleted=+deleted.get(q.id);bin09.push(q)}
      else pics.push(q)
    }
    bin09.sort((a,b)=>b.deleted-a.deleted)
    let ui = JSON.parse(catalog.preferences)
    p = pics.find((v) => v.id === ui.last) || pics[0]
    settings = ui.settings || settings
    if(!refreshOnly)welcomeVisible=!settings.guided10 && !ui.last && !bin09.length && pics.every(q=>q.sample&&!q.used&&!q.fav&&!q.history.length) && !catalog.exports.length
    list = !!ui.list
    sort = ui.sort || 0
    fmt = ui.fmt || fmt
    quality = ui.quality || quality
    size = ui.size || size
    records = catalog.exports.filter(([id])=>!deleted.has(id)).map(([id, name, time, src]) => ({ id, name, time: stamp(time), src }))
    if(!refreshOnly)render()
  } catch (e) {
    app.innerHTML = '<div class="empty fill">无法载入照片库，请重新打开应用。</div>'
    throw e
  }
}
function acceptBatch(rows, duplicates, errors) {
  if (!rows.length) return msg('照片读取失败，请检查格式、尺寸与磁盘空间')
  const hidden=rows.filter(row=>bin09.some(q=>q.id===row.id))
  if(hidden.length){
    rows=rows.filter(row=>!hidden.includes(row))
    duplicates=Math.max(0,duplicates-hidden.length)
    if(!rows.length){
      if(!batch08&&!organizing09)openManager09(true,hidden.map(q=>q.id))
      return msg('照片在最近删除中，可选择恢复')
    }
  }
  for (let row of rows) if (!pics.some((x) => x.id === row.id)) pics.unshift(hydrate(row))
  if(firstVisit())finishWelcome()
  if(!batch08&&!organizing09)choose(rows[0].id)
  msg(
    [
      '已导入 ' + (rows.length - duplicates) + ' 张',
      duplicates ? '已在库中 ' + duplicates + ' 张' : '',
      hidden.length ? hidden.length+' 张在最近删除中' : '',
      errors ? '失败 ' + errors + ' 张' : '',
    ]
      .filter(Boolean)
      .join(' · '),
  )
}
async function loadFiles(files) {
  let rows = [],
    dups = 0,
    errors = 0
  for (const file of [...files]) {
    try {
      if (file.size > 160000000) throw Error()
      const value = await new Promise((ok, no) => {
        let r = new FileReader()
        r.onload = () => ok(r.result.split(',')[1])
        r.onerror = no
        r.readAsDataURL(file)
      })
      const result = await rpc('drop', { file: file.name, value })
      rows.push(JSON.parse(result.asset))
      if (!result.fresh) dups++
    } catch {
      errors++
    }
  }
  acceptBatch(rows, dups, errors)
}
async function showOriginal(q, image, token) {
  try {
    if (originalID !== q.id) {
      let src = await rpc('original', { id: q.id })
      if (token !== drawKey) return
      originalSrc = src
      originalID = q.id
    }
    image.onerror = () => {
      if (token === drawKey){$('.stage')?.removeAttribute('aria-busy');msg('当前文件无法解码')}
    }
    image.src = originalSrc
  } catch {
    if (token !== drawKey) return
    $('.stage')?.removeAttribute('aria-busy')
    $('.inspector').innerHTML =
      '<div class="scroll"><h2>原片不可用</h2><p class="copy">请重新导入相同文件以恢复本地副本。</p><button data-act="import" class="main">重新导入</button></div>'
  }
}
function metadata() {
  let m = p.meta,
    details = [
      ['文件', p.file],
      ['来源', p.sample ? '内置样片' : '本机导入'],
      ['像素', m.width + ' × ' + m.height],
      ['格式', m.format.toUpperCase() + ' · ' + (m.bytes / 1048576).toFixed(2) + ' MB'],
      ['颜色配置', m.profile],
      ['拍摄时间', m.date],
      ['相机', m.camera],
      ['镜头', m.lens],
      ['拍摄参数', m.shoot],
      ['内容编号', p.id.slice(0, 16)],
    ]
  modal(
    '照片信息',
    '<div class="summary meta">' +
      details
        .map(([k, v]) => `<div class="split"><span>${k}</span><div>${esc(v || '未记录')}</div></div>`)
        .join('') +
      '</div><p class="tip">仅显示原片已有信息。导出副本不附带原始 EXIF 和定位信息。</p>',
  )
}
