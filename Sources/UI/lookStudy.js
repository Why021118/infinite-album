// Existing votes use mode 0 for the legacy trio or a positive ID for strength.
// Negative modes add shortlists and folders without changing those saved keys.
let lookRound = null
const lookVotes = () => Object.values(settings.lookVotes055 || {})
const letter = (i) => 'ABCDEF'[i]
const localMode = -1,
  randomMode = -2
const folderMode = (i) => -10 - i
function modeName(mode) {
  if (mode === localMode) return '本地推荐'
  if (mode === randomMode) return '随机抽取'
  if (mode === 0) return '经典三款'
  return mode > 0 ? styles[mode][0] + ' · 强度' : folders[folderMode(mode)][0] + ' · 整组'
}
function shuffleLooks(list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor((crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296) * (i + 1))
    ;[list[i], list[j]] = [list[j], list[i]]
  }
  return list
}
function makeLineup(mode, count, ranked, previous) {
  const recipe = (style, power = style === 5 ? 100 : 75) => ({ ...styleDefaults(), style, power })
  let group
  if (mode === localMode) group = ranked.slice(0, count).map((r) => r.opts)
  else if (mode === randomMode) {
    // Exclude the last draw when refreshing so the new group is genuinely different.
    const skip = previous?.mode === mode ? previous.options.map((o) => o.style) : []
    const pool = styles.map((_, i) => i).filter((i) => i && !skip.includes(i))
    group = shuffleLooks(pool)
      .slice(0, count)
      .map((i) => recipe(i))
  } else if (mode > 0) group = [recipe(mode, 50), recipe(mode, 100)]
  else group = (mode === 0 ? [1, 2, 3] : folders[folderMode(mode)][2]).map((i) => recipe(i))
  return shuffleLooks([recipe(0, 0), ...group])
}
function lookMenu(mode) {
  const option = (i) => `<option value="${i}" ${mode === i ? 'selected' : ''}>${modeName(i)}</option>`
  return `<select aria-label="比较方式" id="lookMode">${option(localMode)}${option(randomMode)}
 <optgroup label="分类对比">${folders.map((_, i) => option(folderMode(i))).join('')}${option(0)}</optgroup>
 ${folders.map(([name, , ids]) => `<optgroup label="${name} · 强度对比">${ids.map(option).join('')}</optgroup>`).join('')}</select>`
}
function startLooks(mode = localMode, count = lookRound?.count || 4) {
  if (!base || page !== 3 || review) return
  const ranked = rankedLooks(p)
  const fallback = mode === localMode && !ranked.length
  if (fallback) mode = randomMode
  const adjustable = mode === localMode || mode === randomMode
  const options = makeLineup(mode, count, ranked, lookRound)
  const corrected = adjust(base, { ...p.opts, style: 0 })
  lookRound = { key: exportKey(), mode, options, count, answered: false }
  modal(
    '风格盲选',
    `<div class="lookStudy"><div class="split">
 <div class="row">${lookMenu(mode)}
 ${adjustable ? `<select id="lookCount" aria-label="候选风格数"><option value="4" ${count === 4 ? 'selected' : ''}>4 款</option><option value="5" ${count === 5 ? 'selected' : ''}>5 款</option></select>` : ''}
 ${mode === randomMode ? `<button class="second" data-act="lookStart:-2">${ic('RefreshCw', 14)}换一组</button>` : ''}
 <small>${fallback ? (p.busy ? '分析中，先随机展示' : '原片信息有限，已随机展示') : '选中后揭晓配方'}</small></div>
 <button class="txt" data-act="lookStats">本机记录 · ${lookVotes().length}</button></div>
 <div class="pairImages tiles${options.length} ${mode > 0 ? 'triptych' : ''}">${options.map((_, i) => `<div class="lookTile"><button class="pick" data-act="lookVote:${i}" aria-label="选择 ${letter(i)}"><canvas></canvas><b>${letter(i)}</b></button>${btn('lookZoom:' + i, 'Maximize2', '放大 ' + letter(i), 'lookZoom', 15)}</div>`).join('')}</div>
 <div class="split" id="lookAnswer"><small>含 1 张未加风格的对照，均保留当前修图 · 投票后可选择应用</small><div class="row"><button class="second" data-act="lookVote:equal">无差别</button><button class="second" data-act="lookVote:none">都不喜欢</button></div></div></div>`,
  )
  $('#lookMode').onchange = (e) => startLooks(+e.target.value)
  if ($('#lookCount')) $('#lookCount').onchange = (e) => startLooks(mode, +e.target.value)
  $$('.lookStudy canvas').forEach((c, i) => {
    c.width = corrected.width
    c.height = corrected.height
    c.getContext('2d').putImageData(colorPixels(corrected, options[i]), 0, 0)
  })
}
function zoomLook(index) {
  const grid = $('.lookStudy .pairImages')
  if (!grid) return
  const tiles = $$('.lookTile')
  grid.classList.toggle('singleLook', index >= 0)
  tiles.forEach((t, i) => {
    t.hidden = index >= 0 && i !== index
    const zoom = t.querySelector('.lookZoom')
    zoom.dataset.act = 'lookZoom:' + (index >= 0 ? -1 : i)
    zoom.title = index >= 0 ? '回到全部' : '放大 ' + letter(i)
    zoom.setAttribute('aria-label', zoom.title)
    zoom.innerHTML = ic(index >= 0 ? 'Minimize2' : 'Maximize2', 15)
  })
  $('.lookNav')?.remove()
  if (index >= 0) {
    const n = tiles.length
    grid.insertAdjacentHTML(
      'beforeend',
      `<div class="lookNav">${btn('lookZoom:' + ((index + n - 1) % n), 'ChevronLeft', '上一张')}<button data-act="lookZoom:-1">返回全部</button>${btn('lookZoom:' + ((index + 1) % n), 'ChevronRight', '下一张')}</div>`,
    )
  }
}
function voteLook(value) {
  const round = lookRound
  if (!round || round.answered || !$('#lookAnswer') || !$('#dialog').open) return
  if (round.key !== exportKey()) return $('#dialog').close()
  const { mode, options } = round
  const choice = options[value]
  if (!choice && !['equal', 'none'].includes(value)) return
  zoomLook(-1)
  round.answered = true
  round.choice = choice
  const label = choice
    ? choice.style
      ? mode > 0
        ? choice.power + '%'
        : styles[choice.style][0]
      : '不加风格'
    : value === 'equal'
      ? '无差别'
      : '都不喜欢'
  const slate = options
    .map((o) => o.style)
    .sort((a, b) => a - b)
    .join('-')
  const id = p.id + '#' + mode + (mode === randomMode || mode === localMode ? '#' + slate : '')
  const scene = p.scene || p.report?.scene || '未分类'
  settings.lookVotes055 = { ...settings.lookVotes055, [id]: { mode, scene, label, choice:!!choice,style:choice?.style,power:choice?.power,time:Date.now() } }
  prefs()
  refreshLook()
  $('[data-act=lookStats]').textContent = '本机记录 · ' + lookVotes().length
  $$('.lookStudy .pairImages .pick').forEach((button, i) => {
    button.disabled = true
    button.classList.toggle('chosen', choice === options[i])
    const name = letter(i) + '　' + (options[i].style ? lookSummary(options[i]) : '不加风格')
    button.querySelector('b').textContent = name
    button.setAttribute('aria-label', name)
  })
  $('#lookAnswer').innerHTML =
    `<span>已记录「${label}」 · 当前修图未改变</span><div class="row"><button class="second" data-act="close">完成</button>${choice ? `<button class="main" data-act="lookUse">应用 ${letter(+value)}</button>` : ''}</div>`
}
function useLook() {
  const round = lookRound
  if (!round?.choice || !$('#dialog').open || !$('#lookAnswer')) return
  $('#dialog').close()
  if (round.key !== exportKey()) return
  applyLook(
    round.choice.style
      ? round.choice
      : { ...styleDefaults(), skinGuard: p.opts.skinGuard, micro: p.opts.micro },
  )
}
function lookStats(clear = false) {
  const votes = lookVotes()
  const groups = new Map()
  for (const { mode, scene, label } of votes) {
    const k = modeName(mode) + ' · ' + scene
    if (!groups.has(k)) groups.set(k, new Map())
    const counts = groups.get(k)
    counts.set(label, 1 + (counts.get(label) || 0))
  }
  const summary = [...groups]
    .map(
      ([k, counts]) =>
        `<p><b>${esc(k)}</b><br>${[...counts].map(([l, n]) => esc(l) + ' ' + n).join('　')}</p>`,
    )
    .join('')
  const studyPanel = $('.lookStudy')
  if (!studyPanel) return
  studyPanel.hidden = true
  $('#dialog h2').textContent = '风格盲选记录'
  $('.lookStats')?.remove()
  studyPanel.insertAdjacentHTML(
    'afterend',
    `<div class="lookStats"><p class="tip">同一照片同一模式下，候选相同的组只保留最后一次选择。记录只在本机保存。开启「我的偏好」后用于推荐。</p>${summary || '<p>暂无记录</p>'}<div class="split"><button class="second" data-act="lookReturn">返回盲选</button>${votes.length ? `<button class="txt" data-act="${clear ? 'lookClear' : 'lookConfirm'}">${clear ? '确认清空风格盲选记录' : '清空记录'}</button>` : ''}</div></div>`,
  )
}
function backToLineup() {
  if (!$('.lookStudy')) return
  $('.lookStats')?.remove()
  $('.lookStudy').hidden = false
  $('#dialog h2').textContent = '风格盲选'
  $('[data-act=lookStats]').textContent = '本机记录 · ' + lookVotes().length
}
$('#dialog').addEventListener('close', () => {
  if (!$('#dialog').open) {
    lookRound = null
    $('.lookStudy')?.remove()
  }
})
