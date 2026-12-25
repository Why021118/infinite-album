// A batch is a temporary export plan. It never assigns an edit to a catalog row.
let batch08 = null
function batchButton(key, title, primary = false, disabled = false) {
  return `<button class="${primary ? 'main' : 'second'}" data-act="batch:${key}" ${disabled ? 'disabled' : ''}>${title}</button>`
}
function batchOptions(entries, selected) {
  return entries
    .map(
      ([key, label]) =>
        `<option value="${key}" ${String(selected) === String(key) ? 'selected' : ''}>${esc(label)}</option>`,
    )
    .join('')
}
function openBatch() {
  if (pending || batch08) return
  const rows = pics.filter((q) => page !== 5 || q.fav).sort((a, b) => b.used - a.used)
  if (sort === 1) rows.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'))
  if (sort === 2) rows.reverse()
  const fromEditor = page >= 1 && page <= 4
  batch08 = {
    rows,
    chosen: new Set(fromEditor ? [p] : []),
    term: page === 6 ? '' : query,
    reference: recipe08(p.opts),
    mode: fromEditor ? 'sync' : 'keep',
    fmt,
    quality,
    size,
    prefix: '',
    version: 0,
    index: 0,
    jobs: [],
  }
  batchPick()
}
function batchRows(b) {
  return b.rows.filter((q) => (q.name + q.file).toLowerCase().includes(b.term.toLowerCase()))
}
function batchPick() {
  const b = batch08
  b.version++
  modal(
    '批量处理',
    `<div class="batch08"><div class="row batchTools"><input type="search" class="fill" id="batchQuery" aria-label="搜索待处理照片" placeholder="搜索照片" value="${esc(b.term)}">${batchButton('all', '全选当前')}${batchButton('none', '清空')}</div>
    <div class="batchGrid"></div><div class="row batchFoot"><span class="fill" role="status"></span>${batchButton('setup', '调整与预览', true)}</div></div>`,
  )
  $('#batchQuery').oninput = (e) => {
    b.term = e.target.value
    batchTiles()
  }
  batchTiles()
}
function batchCount() {
  const n = batch08.chosen.size
  $('.batchFoot span').textContent = '已选 ' + n + ' 张'
  $('[data-act="batch:setup"]').disabled = !n
}
function batchTiles() {
  const b = batch08
  $('.batchGrid').innerHTML =
    batchRows(b)
      .map(
        (q) =>
          `<button data-act="batch:q${q.id}" aria-pressed="${b.chosen.has(q)}"><img src="${q.src}" loading="lazy" alt=""><span class="ellipsis">${esc(q.name)}</span></button>`,
      )
      .join('') || '<p>没有匹配的照片</p>'
  batchCount()
}
function batchSetup() {
  const b = batch08
  b.jobs = b.rows.filter((q) => b.chosen.has(q)).map((q) => ({ q, opts: null }))
  b.index = 0
  const modes = [
    ['keep', '保留各自编辑'],
    ['smart', '逐张综合优化'],
    ['look', '逐张推荐风格'],
    ['sync', '同步 · ' + p.name],
    ...(settings.recipes08 || []).map(({ name }, i) => ['r' + i, '预设 · ' + name]),
  ]
  modal(
    '调整与预览',
    `<div class="batch08"><div class="batchBody">
    <div class="batchView"><div class="batchCanvas"></div><div class="row batchNav">${batchButton('prev', '上一张')}<span class="fill ellipsis"></span>${batchButton('next', '下一张')}</div><p id="batchNote"></p></div>
    <div class="batchConfig"><label>处理方式<select id="batchMode">${batchOptions(modes, b.mode)}</select></label>
    <p class="batchHint"></p>
    <div class="row"><label>格式<select id="batchFormat">${batchOptions(
      [
        ['jpeg', 'JPEG'],
        ['png', 'PNG'],
      ],
      b.fmt,
    )}</select></label>
    <label class="fill">长边<select id="batchEdge">${batchOptions(
      [
        [0, '原尺寸'],
        [2048, '2048 px'],
        [1280, '1280 px'],
        [800, '800 px'],
      ],
      b.size,
    )}</select></label></div>
    <label id="batchCompression">JPEG 质量　<output>${b.quality}</output><input type="range" min="20" max="100" id="batchQuality" value="${b.quality}"></label>
    <label>文件名前缀<input id="batchPrefix" maxlength="20" placeholder="可选" value="${esc(b.prefix)}"></label>
    <p id="batchExample"></p><p>在所选位置新建文件夹，仅导出副本，保留原片和图库编辑。</p></div></div>
    <div class="row batchFoot">${batchButton('back', '重新选片')}<span class="fill"></span>${batchButton('run', '导出 ' + b.jobs.length + ' 张', true)}</div></div>`,
  )
  $('#batchMode').onchange = (e) => {
    if (b.running) return
    b.mode = e.target.value
    b.jobs = b.jobs.map(({ q }) => ({ q, opts: null }))
    batchPreview()
  }
  $('#batchFormat').onchange = (e) => {
    b.fmt = e.target.value
    batchExample()
  }
  $('#batchEdge').onchange = (e) => {
    b.size = +e.target.value
    batchExample()
  }
  $('#batchQuality').oninput = (e) => {
    $('#batchCompression output').value = b.quality = +e.target.value
  }
  $('#batchPrefix').oninput = (e) => {
    b.prefix = e.target.value
    batchExample()
  }
  return batchPreview()
}
function batchName(b, row) {
  const clean = (v, n) =>
    Array.from(v.trim().replace(/[<>:"|?*\\/\x00-\x1f]/g, '_'))
      .slice(0, n)
      .join('')
  const prefix = clean(b.prefix, 20)
  return (
    (prefix ? prefix + '-' : '') +
    String(b.jobs.indexOf(row) + 1).padStart(3, '0') +
    '-' +
    clean(row.q.name, 32) +
    (b.fmt === 'jpeg' ? '.jpg' : '.png')
  )
}
function batchExample() {
  const b = batch08,
    row = b.jobs[b.index]
  $('#batchCompression').hidden = b.fmt !== 'jpeg'
  const { width, height } = row.q.meta
  $('#batchExample').textContent = batchName(b, row) + ' · ' + outputSize(width, height, b.size).join(' × ')
}
async function batchSource(b, row, preview) {
  const { q } = row
  const image = new Image()
  image.src = await rpc('original', { id: q.id })
  await image.decode()
  const analyze = !row.opts && ['smart', 'look'].includes(b.mode)
  let frame
  if (preview || analyze) {
    const c = document.createElement('canvas')
    ;[c.width, c.height] = outputSize(
      image.naturalWidth,
      image.naturalHeight,
      innerWidth < 900 ? 1440 : 1920,
    )
    const ctx = c.getContext('2d', { willReadFrequently: true })
    ctx.drawImage(image, 0, 0, c.width, c.height)
    frame = ctx.getImageData(0, 0, c.width, c.height)
    c.width = c.height = 0
  }
  if (!row.opts) {
    let patch = {}
    row.note = ''
    if (analyze) {
      const report = q.report || JSON.parse(await rpc('measure', { id: q.id, box: q.box }))
      const photo = { ...q, report }
      if (b.mode === 'smart') patch = combinedRecipe(photo, frame)
      else patch = rankedLooks(photo, frame)[0]?.opts
      if (!patch || (b.mode === 'smart' && !patch.smart && !zoneActive(patch))) {
        row.note = '无适合推荐，沿用原编辑'
        patch = {}
      }
    } else if (b.mode === 'sync') patch = b.reference
    else if (b.mode.startsWith('r')) patch = settings.recipes08[+b.mode.slice(1)].value
    row.opts = { ...q.opts, ...patch }
  }
  const opts = row.opts
  const map = localActive(opts) && opts.area.label ? await subjectMap({ ...q }, false) : null
  if (localActive(opts) && opts.area.label && !map) throw Error('mask')
  return { image, frame, map, opts }
}
async function batchPreview() {
  const b = batch08,
    row = b.jobs[b.index],
    version = ++b.version
  const live = () => batch08 === b && b.version === version
  $('.batchHint').textContent =
    {
      keep: '分别沿用每张照片的当前调整。',
      smart: '重新计算智能修正和分区，保留手动调整和风格。',
      look: '仅替换风格，按每张照片的光线和题材推荐。',
    }[b.mode] || '同步全局调色、细节和风格，保留每张的智能优化、分区和局部选点。'
  $('.batchNav span').textContent = b.index + 1 + ' / ' + b.jobs.length + ' · ' + row.q.name
  $('[data-act="batch:prev"]').disabled = b.index === 0
  $('[data-act="batch:next"]').disabled = b.index === b.jobs.length - 1
  const target08 = $('.batchCanvas')
  target08.textContent = '正在准备预览…'
  $('#batchNote').textContent = ''
  batchExample()
  // Let rapid navigation settle before decoding the next original.
  await new Promise((resolve) => setTimeout(resolve, 90))
  if (!live()) return
  try {
    const { frame, map, opts } = await batchSource(b, row, true)
    if (!live()) return
    const c = document.createElement('canvas')
    c.width = frame.width
    c.height = frame.height
    const ctx = c.getContext('2d')
    const output = adjust(frame, opts, { map, w: c.width, h: c.height })
    ctx.putImageData(output, 0, 0)
    target08.innerHTML = batchButton('before', '查看原图')
    target08.prepend(c)
    const toggle = target08.querySelector('button')
    let before = false
    toggle.removeAttribute('data-act')
    toggle.onclick = () => {
      before = !before
      ctx.putImageData(before ? frame : output, 0, 0)
      toggle.textContent = before ? '查看效果' : '查看原图'
    }
    $('#batchNote').textContent =
      (row.note ? row.note + ' · ' : '') +
      lookSummary(opts) +
      (proActive(opts) ? ' · 专业调色' : '') +
      ' · 缩放预览'
  } catch {
    if (live()) target08.textContent = '无法预览，请检查原片或局部蒙版'
  }
}
function batchStatus(b) {
  const finished = b.jobs.filter((row) => row.saved).length
  const failed = b.jobs.filter((row) => row.error).length
  const rest = b.jobs.length - finished - failed
  modal(
    b.running ? '批量导出' : rest ? '已停止' : failed ? '部分导出失败' : '导出完成',
    `<div class="batch08">
    <div class="batchSummary" role="status">已保存 ${finished}　失败 ${failed}　待处理 ${rest}</div>
    <progress max="${b.jobs.length * 100}" value="${(finished + failed) * 100}"></progress>
    <div class="batchList">${b.jobs.map((row, i) => `<div class="row" id="job${i}"><img src="${row.q.src}" alt=""><div class="fill ellipsis">${esc(batchName(b, row))}<small>${esc(row.saved ? row.saved + row.warning : row.note || '')}</small></div><span>${row.saved ? '已保存' : row.error || '等待'}</span></div>`).join('')}</div>
    <div class="row batchFoot"><span class="fill" role="status">${esc(b.message || '')}</span>${b.running ? batchButton('stop', '停止导出') : batchButton('close', '完成', !rest && !failed) + (rest + failed ? batchButton('retry', '重试未保存项', true) : '')}</div></div>`,
  )
  $('#dialog [data-act=close]').disabled = b.running
}
async function batchRun() {
  const b = batch08
  if (!b || b.running) return
  b.running = true
  const startButton = $('[data-act="batch:run"],[data-act="batch:retry"]')
  if (startButton) startButton.disabled = true
  b.cancel = false
  let folder
  try {
    folder = await rpc('batchStart')
    if (!folder) return
    b.version++
    for (const row of b.jobs) row.error = ''
    b.message = '另存到 ' + folder
    batchStatus(b)
    let done = b.jobs.filter((row) => row.saved).length
    const valid = () => !b.cancel
    for (const [i, row] of b.jobs.entries()) {
      if (!valid()) break
      if (row.saved) continue
      const label = $('#job' + i + ' span')
      label.scrollIntoView({ block: 'nearest' })
      label.textContent = '正在读取'
      let error = '原片或蒙版不可用'
      let decoded
      try {
        const { image, map, opts } = await batchSource(b, row, false)
        decoded=image
        error = '渲染失败'
        const file = await renderProgress(
          valid,
          (n) => {
            label.textContent = n + '%'
            $('.batch08 progress').value = done * 100 + n
          },
          { image, map, opts, fmt: b.fmt, quality: b.quality, size: b.size },
        )
        if (!file || !valid()) break
        label.textContent = '保存中'
        error = '写入失败'
        const id = row.q.id
        const result = await rpc('batchSave', {
          id,
          name: batchName(b, row),
          data: file.data,
          thumb: file.thumb,
        })
        if (!result) throw Error()
        const name = result.name
        row.warning = result.logged ? '' : ' · 未记入历史'
        row.saved = folder
        records.unshift({ id, name, time: stamp(Date.now()), src: file.thumb })
        records.length = Math.min(100, records.length)
        label.textContent = '已保存'
      } catch {
        label.textContent = row.error = error
      } finally {
        decoded?.removeAttribute('src')
      }
      done++
      $('.batchSummary').textContent = '已处理 ' + done + ' / ' + b.jobs.length
      $('.batch08 progress').value = done * 100
    }
  } catch {
    if (!folder) {
      const h = $('.batchHint') || $('.batchFoot span')
      h.textContent = '无法创建文件夹，请选择可写位置'
    } else b.message = '导出中断，已写入的副本仍保留'
  } finally {
    if (folder) await rpc('batchEnd').catch(() => {})
    b.running = false
    if (startButton) startButton.disabled = false
    if (folder) batchStatus(b)
  }
}
function batchAction(key) {
  const b = batch08
  if (key === 'open') return openBatch()
  if (!b) return
  if (b.running) {
    if (key === 'stop') {
      b.cancel = true
      $('.batchFoot span').textContent = '正在停止，已保存文件将保留'
    }
    return
  }
  if (key === 'close') return $('#dialog').close()
  if (key === 'setup') return batchSetup()
  if (key === 'run' || key === 'retry') return batchRun()
  if (key === 'back') return batchPick()
  if (key === 'next' || key === 'prev') {
    b.index = bound(b.index + (key === 'prev' ? -1 : 1), 0, b.jobs.length - 1)
    return batchPreview()
  }
  if (key === 'all') for (const q of batchRows(b)) b.chosen.add(q)
  else if (key === 'none') b.chosen.clear()
  else if (key.startsWith('q')) {
    const q = b.rows.find((q) => q.id === key.slice(1))
    if (b.chosen.has(q)) b.chosen.delete(q)
    else b.chosen.add(q)
    $('[data-act="batch:' + key + '"]').setAttribute('aria-pressed', b.chosen.has(q))
    return batchCount()
  }
  batchTiles()
}
$('#dialog').addEventListener('cancel', (e) => {
  if (batch08?.running) e.preventDefault()
})
$('#dialog').addEventListener('close', () => {
  if (!batch08 || $('#dialog').open) return
  batch08 = null
  $('#dialog').innerHTML = ''
  if (page === 6) gallery()
})
