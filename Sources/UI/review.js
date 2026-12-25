// Ephemeral review. Only one revision is visible. Never persist a rendered image
// or let its measurements enter the original's SQLite cache.
let review = null
function exportKey() {
  return JSON.stringify([p.id, p.opts, p.scene, p.box, p.verdict, fmt, quality, size])
}
function hasEdits(opts) {
  return Boolean(
    proActive(opts) ||
      zoneActive(opts) ||
      localActive(opts) ||
      smartActive(opts) ||
      opts.denoise ||
      (opts.detailMode === 2 && opts.chroma) ||
      (opts.style && opts.power) ||
      ['ev', 'contrast', 'high', 'shadow', 'temp', 'sat', 'sharp'].some((k) => opts[k]),
  )
}
function* outputStrips(job) {
  const config = job || { image: im, opts: p.opts, map: p.map, fmt, size, quality }
  const { image, opts, map } = config
  if (localActive(opts) && opts.area.label && !map) throw Error('missing mask')
  const [w, h] = outputSize(image.naturalWidth, image.naturalHeight, config.size)
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  try {
    const ctx = c.getContext('2d', { willReadFrequently: true })
    if (!ctx) throw Error('canvas')
    if (!hasEdits(opts)) {
      if (config.fmt === 'jpeg') {
        ctx.fillStyle = '#fff'
        ctx.fillRect(0, 0, w, h)
      }
      ctx.drawImage(image, 0, 0, w, h)
      yield 100
    } else {
      if (config.fmt === 'jpeg') {
        ctx.fillStyle = '#fff'
        ctx.fillRect(0, 0, w, h)
      }
      ctx.drawImage(image, 0, 0, w, h)
      // Microcontrast reads two corrected neighbours beyond the detail pass.
      const pad = (isLook(opts) && opts.power && opts.micro ? 4 : 2) + (zoneActive(opts) ? 1 : 0)
      // Limit transient arrays on panoramas.
      let boundary
      const rows = Math.min(512, Math.max(8, Math.floor(1200000 / w)))
      for (let y = 0; y < h; y += rows) {
        const start = Math.max(0, y - pad),
          end = Math.min(h, y + rows + pad)
        const src = ctx.getImageData(0, start, w, end - start)
        if (boundary) src.data.set(boundary)
        if (y + rows < h)
          boundary = src.data.slice((y + rows - pad - start) * 4 * w, (y + rows - start) * 4 * w)
        ctx.putImageData(
          adjust(src, opts, { w, h, map, y: start }),
          0,
          start,
          0,
          y - start,
          w,
          Math.min(rows, h - y),
        )
        yield Math.min(100, Math.floor((100 * (y + rows)) / h))
      }
    }
    const data = c.toDataURL('image/' + config.fmt, config.quality / 100)
    if (!data.startsWith('data:image/' + config.fmt + ';base64,')) throw Error('encode')
    const thumb = document.createElement('canvas')
    thumb.width = Math.max(1, Math.round((w * 420) / Math.max(w, h)))
    thumb.height = Math.max(1, Math.round((h * 420) / Math.max(w, h)))
    thumb.getContext('2d').drawImage(c, 0, 0, thumb.width, thumb.height)
    const preview = thumb.toDataURL('image/jpeg', 0.84)
    thumb.width = thumb.height = 0
    return { data, thumb: preview, w, h, key: job ? null : exportKey() }
  } finally {
    c.width = c.height = 0
  }
}

function stopReview() {
  if (!review) return
  compare = review.priorCompare
  cut = review.priorCut
  review = null
  panel()
  paint()
  overlay()
}
async function reviewOutput() {
  if (!base || ![2, 3, 4].includes(page) || pending || review?.busy) return
  if (marking) {
    marking = false
    resize()
  }
  const state = {
    busy: true,
    priorCompare: review?.priorCompare ?? compare,
    priorCut: review?.priorCut ?? cut,
    key: exportKey(),
    adjusted: hasEdits(p.opts),
  }
  review = state
  stopPainting()
  compare = true
  cut = 50
  panel()
  overlay()
  try {
    await new Promise((ok) => setTimeout(ok, 30))
    if (review !== state) return
    const file = await renderProgress(
      () => review === state,
      (n) => {
        const node = $('#reviewProgress')
        if (node) node.textContent = n === 100 ? '正在编码与测评…' : '生成成片 ' + n + '%'
      },
    )
    if (!file || review !== state) {
      if (review === state) stopReview()
      return
    }
    const images = await rpc('review', { id: p.id, box: p.box, data: file.data })
    if (review !== state) return
    const preview = new Image()
    preview.src = file.data
    await preview.decode()
    if (review !== state) return
    if (state.key !== exportKey()) {
      stopReview()
      return
    }
    const before = JSON.parse(images.before),
      after = JSON.parse(images.after)
    const original = facts({ ...p, report: before }),
      edited = facts({ ...p, report: after, verdict: null })
    Object.assign(state, { file, preview, before, after, original, edited, busy: false, selected: 0 })
    const diff = reviewStats(state)
    state.selected = diff.pick
    paint()
  } catch {
    if (review !== state) return
    state.busy = false
    state.failed = true
    compare = state.priorCompare
  }
  panel()
  overlay()
}
function difference(x, y) {
  return x == null || y == null ? null : y - x
}
function deltaText(n) {
  return n === null ? '—' : n > 0 ? '+' + n : n < 0 ? '−' + Math.abs(n) : '持平'
}
function deltaClass(n) {
  return n > 2 ? 'rise' : n < -2 ? 'fall' : 'steady'
}
function reviewStats(state) {
  const a = state.original.rating,
    b = state.edited.rating
  const values = a.scores.map((s, i) => difference(s, b.scores[i]))
  const same = a.scores.every((v, i) => (v === null) === (b.scores[i] === null))
  const total = same ? difference(a.total, b.total) : null
  const usable = values.map((v, i) => i).filter((i) => values[i] !== null)
  const changed = usable.filter((i) => values[i] !== 0)
  const risk = changed.filter((i) => values[i] < 0 && b.risks[i])
  const order = (l) =>
    l.slice().sort((i, j) => Math.abs(values[j]) * a.weights[j] - Math.abs(values[i]) * a.weights[i])
  const pick = order(risk)[0] ?? order(changed)[0] ?? b.pick
  const gain = order(changed.filter((i) => values[i] >= 3))[0]
  const loss = order(changed.filter((i) => values[i] <= -3))[0]
  const message = !same
    ? '可评项目有变化，只比较两边都有数据的单项。'
    : total === null
      ? '评估依据不足，建议直接对照画面。'
      : gain !== undefined && loss !== undefined
        ? `${dims[gain]}提高 ${values[gain]} 分，${dims[loss]}下降 ${-values[loss]} 分。`
        : risk.length
          ? `${dims[pick]}下降 ${-values[pick]} 分。${b.tips[pick]}。`
          : !changed.length
            ? '可评项目分数持平，请按画面效果取舍。'
            : `${dims[pick]}${values[pick] > 0 ? '提高' : '下降'} ${Math.abs(values[pick])} 分。${Math.abs(total) <= 2 ? '总分变化较小，按观感取舍。' : total < 0 ? '建议检查调整强度。' : '可对照画面确认细节。'}`
  const note =
    !state.adjusted && total !== null ? '未应用修图。分数差异仅反映尺寸、色彩转换或编码影响。' : message
  return { values, total, same, pick, message: note }
}
function reviewPanel() {
  const r = review
  const close = btn('backEdit', 'X', '关闭复测', 'icon', 16)
  const top = head('成片复测', close)
  if (r.busy || r.failed)
    return (
      top +
      `<div class="advice"><h3 id="reviewProgress">${r.failed ? '本次复测未完成' : '正在本机生成并检测成片…'}</h3><p class="copy">${r.failed ? '请返回导出设置尝试较小尺寸。没有保存或覆盖文件。' : '按当前尺寸、格式和质量编码，保留原片和编辑设置。'}</p>${r.failed ? '<button class="second" data-act="review">重新测评</button>' : ''}</div>`
    )
  const { before, after, original, edited, file, selected: j } = r
  const a = original.rating,
    b = edited.rating
  const { values, total, same, message } = reviewStats(r)
  const art = [appearance(before), appearance(after)]
  const bar = (v, kind) => `<i class="${kind}" style="width:${v ?? 0}%"></i>`
  const detail = b.scores[j] === null ? b.reasons[j] : edited.vals[j][1]
  const sizing = file.w !== p.w || file.h !== p.h
  return (
    top +
    `<div class="reviewBody">
  <div class="reviewTop">
   <div class="split"><small>技术画质 · 原片 → 成片</small><small>${esc(original.scene)}</small></div>
   <div class="row reviewScore"><strong>${a.total ?? '—'}</strong>${ic('ArrowRight', 18)}<strong>${b.total ?? '—'}</strong><b class="${deltaClass(total)}">${!same ? '缺项变化' : total === null ? '暂不比较' : deltaText(total)}</b></div>
   <p>${message}</p>
  </div>
  <div class="split artDiff"><button data-act="appearance">观感参考 ${ic('Info', 13)}</button><span>${art[0] ?? '—'}　→　${art[1] ?? '—'}</span><b class="${deltaClass(difference(...art))}">${deltaText(difference(...art))}</b></div>
  <div class="measureRows"><div class="deltaRow labels"><span>单项</span><span></span><span>原片</span><span>成片</span><span>变化</span></div>
  ${dims
    .map(
      (
        name,
        i,
      ) => `<button data-act="metric:${i}" class="deltaRow ${active(i === j)}" aria-pressed="${i === j}">
  <span>${name}</span><span class="twobar">${bar(a.scores[i], 'before')}${bar(b.scores[i], 'after')}</span><span>${a.scores[i] ?? '—'}</span><span>${b.scores[i] ?? '—'}</span><b class="${deltaClass(values[i])}">${deltaText(values[i])}</b></button>`,
    )
    .join('')}</div>
  <div class="advice evidence"><h3 class="txt">成片 · ${dims[j]}</h3><p class="copy">${detail}</p></div>
  <p class="tip">${file.w} × ${file.h} · ${fmt === 'jpeg' ? 'JPEG ' + quality + '%' : 'PNG'} · ${lookSummary(p.opts)}</p>
  <p class="tip">已锁定场景与${before.box ? '主体区域' : '全图范围'}。${sizing ? '尺寸改变会影响清晰度和噪点评估。' : '结果包含编码影响。'}拖动分隔线查看前后差异。</p>
 </div>`
  )
}
