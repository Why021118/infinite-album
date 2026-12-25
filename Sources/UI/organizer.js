// Durable mutations use the same state machine on SQLite and IndexedDB.
// Only imported items can be selected. Recovery never deletes an export.
let bin09 = [],
  backup09 = '',
  manager09 = null,
  organizing09 = false
const manageButton = (key, title, kind = 'second') =>
  `<button class="${kind}" data-act="library:${key}">${title}</button>`
function openManager09(trash = false, selected = []) {
  if (batch08 || pending || organizing09) return
  manager09 = { trash, chosen: new Set(selected), term: '', fromPhoto: false }
  drawManager09()
}
function rows09() {
  const { trash, term } = manager09
  return (trash ? bin09 : pics.filter((q) => !q.sample).sort((a, b) => b.used - a.used)).filter((q) =>
    q.file.toLowerCase().includes(term.trim().toLowerCase()),
  )
}
function drawManager09() {
  const { trash, term } = manager09
  modal(
    '整理照片',
    `<div class="manager09">
    <div class="row tabs09">${manageButton('manage', '已导入 · ' + pics.filter((q) => !q.sample).length, trash ? 'second' : 'selected09')}${manageButton('bin', '最近删除 · ' + bin09.length, trash ? 'selected09' : 'second')}</div>
    <p class="copy">${trash ? '一直保留到你手动清理。恢复时会带回收藏、修图记录和撤销历史。' : '选择要移到最近删除的照片。只管理导入的副本，内置样片不会被选中。'}</p>
    <div class="row"><input type="search" aria-label="搜索文件名" id="search09" class="fill" placeholder="搜索文件名" value="${esc(term)}">${manageButton('all', '全选当前')}${manageButton('clear', '取消选择')}</div>
    <div class="files09"></div>
    <div class="row status09"><span class="fill" role="status"></span>${trash ? manageButton('purge', '永久删除', 'danger09') + manageButton('restore', '恢复', 'main') : manageButton('trash', '移到最近删除', 'danger09')}</div></div>`,
  )
  $('#search09').oninput = (e) => {
    manager09.term = e.target.value
    drawRows09()
  }
  drawRows09()
}
function drawRows09() {
  const { trash, chosen } = manager09
  $('.files09').innerHTML =
    rows09()
      .map(
        (q) =>
          `<button class="file09" aria-pressed="${chosen.has(q.id)}" data-act="library:select-${q.id}"><img src="${q.src}" alt="" loading="lazy"><span class="fill ellipsis">${esc(q.file)}<small>${trash ? '删除于 ' + stamp(q.deleted) : q.meta.width + ' × ' + q.meta.height + '　' + (q.fav ? '已收藏' : '') + (hasEdits(q.opts) ? ' 已编辑' : '')}</small></span><b>${ic('Check', 14)}</b></button>`,
      )
      .join('') ||
    `<div class="blank09">${ic(trash ? 'Trash2' : 'Images', 32)}<p>${manager09.term ? '没有匹配的照片' : trash ? '最近删除为空' : '还没有导入照片'}</p></div>`
  count09()
}
function count09() {
  const n = manager09.chosen.size
  $('.status09 span').textContent = '已选 ' + n + ' 张'
  for (const el of $$('.status09 button')) el.disabled = !n
}
function ask09(command) {
  const titles = {
    trash: '移到最近删除',
    purge: '永久删除',
    backup: '备份编辑记录',
    recover: '恢复编辑记录',
  }
  const copy = {
    trash:
      '照片会从图库、收藏和导出记录中隐藏。可以在「整理照片 → 最近删除」恢复。不会删除外部原片和已导出的文件。',
    purge:
      '将永久删除应用内原片副本、编辑、备份中的对应记录和导出历史，无法撤销。外部原片和已导出的文件会保留。',
    backup:
      '在本机保存全部照片的编辑、撤销记录和收藏。会替换上次编辑备份。此备份与图库共用原片，不能用于找回已永久删除的照片。',
    recover:
      '用上次备份替换当时已有照片的编辑和收藏，包括最近删除中的照片。之后导入的照片不受影响。当前未备份的调整将丢失。',
  }
  const ids = [...(manager09?.chosen || [])]
  const selected = (command === 'purge' ? bin09 : pics).filter((q) => ids.includes(q.id))
  modal(
    titles[command] + (selected.length ? ' ' + selected.length + ' 张' : ''),
    `<div class="confirm09">
    ${
      selected.length
        ? `<div class="row">${selected
            .slice(0, 4)
            .map((q) => `<img src="${q.src}" alt="">`)
            .join('')}</div><p class="copy">${esc(
            selected
              .slice(0, 3)
              .map((q) => q.file)
              .join('、'),
          )}${selected.length > 3 ? '…' : ''}</p>`
        : ''
    }
    <p>${copy[command]}</p><p role="status"></p>
    <div class="row">${manageButton('cancel', '取消')}${manageButton('yes-' + command, titles[command], ['purge', 'recover'].includes(command) ? 'danger09' : 'main')}</div></div>`,
  )
  $('[data-act="library:cancel"]').focus()
}
async function commit09(command) {
  if (organizing09 || pending || batch08) return
  const ids = [...(manager09?.chosen || [])]
  if (!ids.length && !['backup', 'recover'].includes(command)) return
  organizing09 = true
  const info = $('#dialog [role=status]')
  if (info) info.textContent = '正在处理…'
  for (const el of $$('#dialog button')) el.disabled = true
  const oldPage = page,
    oldId = p.id
  try {
    await Promise.all([...pendingWrites])
    const next = copy08(settings)
    if (command === 'purge') {
      for (const id of ids) delete next.choices043?.[id]
      for (const key of Object.keys(next.lookVotes055 || {}))
        if (ids.includes(key.split('#')[0])) delete next.lookVotes055[key]
    }
    const value = JSON.stringify({ last: oldId, settings: next, list, sort, fmt, quality, size })
    const missed = await rpc('organize', { command, ids, value })
    if (command !== 'backup') {
      originalSrc = originalID = ''
      im = null
      lastField = null
      page = 0
      marking = false
      zoom = dx = dy = 0
      compare = false
      await boot(true)
      p = pics.find((q) => q.id === oldId) || pics[0]
      go(oldPage >= 1 && oldPage <= 4 && p.id !== oldId ? 0 : oldPage)
      prefs()
    } else backup09 = Date.now()
    manager09 = null
    $('#dialog').close()
    const labels = {
      trash: '已移到最近删除',
      restore: '已恢复',
      purge: '已永久删除',
      backup: '已备份编辑记录',
      recover: '已恢复编辑记录',
    }
    msg(
      missed
        ? '已移除记录，' + missed + ' 个库内文件未清理，请检查存储权限'
        : labels[command] + (ids.length ? ' · ' + ids.length + ' 张' : ''),
    )
  } catch {
    for (const el of $$('#dialog button')) el.disabled = false
    if (info) info.textContent = '操作未完成，请检查空间和写入权限'
  } finally {
    organizing09 = false
  }
}
function libraryAction09(key) {
  if (organizing09 || batch08 || pending) return
  if (key === 'archive') return archive09()
  if (key === 'bin' || key === 'manage') return openManager09(key === 'bin')
  if (key.startsWith('single-')) {
    const q = pics.find((q) => q.id === key.slice(7))
    if (!q || q.sample) return
    manager09 = { chosen: new Set([q.id]), fromPhoto: true }
    return ask09('trash')
  }
  if (key === 'cancel') {
    if (manager09 && !manager09.fromPhoto) return drawManager09()
    return $('#dialog').close()
  }
  if (key.startsWith('yes-')) return commit09(key.slice(4))
  if (['trash', 'purge', 'backup', 'recover'].includes(key)) return ask09(key)
  if (key === 'restore') return commit09(key)
  if (key === 'transfer') return transfer09()
  if (key === 'read') return readRecipes09()
  const { chosen } = manager09
  if (key.startsWith('select-')) {
    const id = key.slice(7)
    if (chosen.has(id)) chosen.delete(id)
    else chosen.add(id)
    $('[data-act="library:' + key + '"]').setAttribute('aria-pressed', chosen.has(id))
    return count09()
  }
  if (key === 'all') for (const q of rows09()) chosen.add(q.id)
  if (key === 'clear') chosen.clear()
  drawRows09()
}
$('#dialog').addEventListener('cancel', (e) => {
  if (organizing09) e.preventDefault()
})
$('#dialog').addEventListener('close', () => {
  if (!$('#dialog').open && manager09) {
    manager09 = null
    $('#dialog').innerHTML = ''
  }
})
function number09(k) {
  const target = $('[data-key="' + k + '"]')
  if (!target || target.disabled) return
  const [label, min, max] = params[k],
    factor = k === 'ev' ? 10 : 1
  modal(
    label,
    `<form id="number09"><label>范围 ${min / factor} 至 ${max / factor}${factor === 10 ? ' EV' : ''}
    <input type="number" required min="${min / factor}" max="${max / factor}" step="${1 / factor}" value="${+target.value / factor}"></label>
    <div class="row"><button type="button" class="second">恢复默认</button><button class="main">确定</button></div></form>`,
  )
  const field = $('#number09 input')
  field.focus()
  field.select()
  $('#number09 button').onclick = () => (field.value = (k === 'quality' ? 95 : defaults()[k]) / factor)
  $('#number09').onsubmit = (e) => {
    e.preventDefault()
    const n = Math.round(field.valueAsNumber * factor)
    if (!Number.isFinite(n) || n < min || n > max) return
    $('#dialog').close()
    if (n === +target.value) return
    target.value = n
    for (const type of ['input', 'change']) target.dispatchEvent(new Event(type, { bubbles: true }))
  }
}
document.addEventListener(
  'keydown',
  (e) => {
    if (e.target.matches('output[data-act]') && ['Enter', ' '].includes(e.key)) {
      e.preventDefault()
      action(e.target.dataset.act)
    }
  },
  true,
)

function transfer09() {
  const data = JSON.stringify({ format: 'PhotoLocal/1', recipes: settings.recipes08 || [] })
  modal(
    '迁移个人预设',
    `<p class="copy">复制下方文本到另一台设备，在相同页面粘贴并导入。只包含预设名称和全局参数，不含照片。已有同名预设会跳过。</p>
    <textarea id="transfer09" maxlength="160000" spellcheck="false" aria-label="预设文本">${esc(data)}</textarea>
    <p role="status"></p><div class="row"><button class="second" id="copy09">全选文本</button>${manageButton('read', '导入预设', 'main')}</div>`,
  )
  $('#copy09').onclick = () => {
    $('#transfer09').focus()
    $('#transfer09').select()
  }
}
function checkedRecipe09(row) {
  const check = (ok) => {
    if (!ok) throw Error('recipe')
  }
  const { name, value: v } = row
  check(typeof name === 'string' && name.trim().length && name.length <= 28)
  const clean = recipe08(v)
  for (const key of Object.keys(recipe08(defaults()))) {
    const n = v[key]
    if (key === 'pro') continue
    if (key === 'skinGuard') check(typeof n === 'boolean')
    else if (key === 'style') check(Number.isInteger(n) && n >= 0 && n < styles.length)
    else if (key === 'styleRev') check(n === 0 || n === 1)
    else if (key === 'detailMode') check([1, 2].includes(n))
    else check(Number.isInteger(n) && n >= params[key][1] && n <= params[key][2])
  }
  if (v.pro != null) {
    const { curves, wb, hsl } = v.pro
    const array = (x, n, f) => Array.isArray(x) && x.length === n && x.every(f)
    check(array(wb, 3, (n) => Number.isFinite(n) && n >= 0.5 && n <= 2))
    check(array(curves, 4, (a) => array(a, 5, (n) => Number.isInteger(n) && n >= 0 && n <= 255)))
    check(array(hsl, 8, (a) => array(a, 3, (n, i) => Number.isInteger(n) && Math.abs(n) <= (i ? 100 : 30))))
    clean.pro = { curves, wb, hsl }
  } else clean.pro = null
  return { name: name.trim(), value: clean }
}
async function readRecipes09() {
  const info = $('#dialog [role=status]')
  try {
    const raw = $('#transfer09').value
    if (raw.length > 160000) throw Error()
    const file = JSON.parse(raw)
    if (file.format !== 'PhotoLocal/1' || !Array.isArray(file.recipes) || file.recipes.length > 60)
      throw Error()
    const recipes = [...(settings.recipes08 || [])]
    const before = recipes.length
    for (const row of file.recipes.map(checkedRecipe09))
      if (!recipes.some((r) => r.name === row.name)) recipes.push(row)
    if (recipes.length > 60) {
      info.textContent = '导入后会超过 60 项，请先整理预设'
      return
    }
    const next = { ...settings, recipes08: recipes }
    await rpc('prefs', {
      value: JSON.stringify({ last: p.id, settings: next, list, sort, fmt, quality, size }),
    })
    settings = next
    info.textContent =
      '已导入 ' +
      (recipes.length - before) +
      ' 项 · 跳过 ' +
      (file.recipes.length - recipes.length + before) +
      ' 项'
  } catch {
    info.textContent = '导入失败，请检查预设内容和存储空间'
  }
}
async function archive09() {
  organizing09 = true
  modal(
    '完整备份图库',
    '<p class="copy" role="status">请选择图库之外的文件夹。备份时会校验原片，完成前请保持应用打开。</p>',
  )
  $('#dialog [data-act=close]').disabled = true
  try {
    await Promise.all([...pendingWrites])
    const name = await rpc('archiveLibrary')
    if (!name) {
      $('#dialog').close()
      return
    }
    $('#dialog [role=status]').textContent =
      '已完成并校验。文件夹为 ' +
      name +
      '。恢复时先退出应用，将现有 Library 改名保留，再把备份文件夹复制到原位置并命名为 Library。'
  } catch {
    $('#dialog [role=status]').textContent = '未完成备份，请检查库内原片和目标位置的写入权限及剩余空间。'
  } finally {
    organizing09 = false
    $('#dialog [data-act=close]').disabled = false
  }
}
