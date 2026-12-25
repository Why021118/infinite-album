// Never reuse a downsampled tile for a final render. A WeakMap keeps at most
// one set of filtered pixels per live immutable preview source.
const detailCache = new WeakMap()
let draft = null,
  settle
function filtered(src, o, geo) {
  const params = detailParams(o)
  if (!params || geo || (src !== base && src !== draft)) return detailPixels(src, params, geo)
  const key = JSON.stringify(params),
    cached = detailCache.get(src)
  if (cached?.key === key) return cached.result
  const result = detailPixels(src, params)
  detailCache.set(src, { key, result })
  return result
}
function draftPaint() {
  if (!base || review || page === 1) return
  const edge = proActive(p.opts)||zoneActive(p.opts)||smartActive(p.opts)?768:1024
  if (zoom >= 1 || Math.max(base.width, base.height) <= edge) {
    paint()
    return
  }
  const c = document.createElement('canvas'),
    ratio = edge / Math.max(base.width, base.height)
  c.width = Math.max(1, Math.round(base.width * ratio))
  c.height = Math.max(1, Math.round(base.height * ratio))
  const ctx = c.getContext('2d', { willReadFrequently: true })
  try {
    if (!draft || draft.width!==c.width || draft.height!==c.height) {
      ctx.drawImage(im, 0, 0, c.width, c.height)
      draft = ctx.getImageData(0, 0, c.width, c.height)
    }
    const output = adjust(draft, p.opts)
    ctx.putImageData(output, 0, 0)
    const visible = $('#canvas').getContext('2d')
    visible.clearRect(0, 0, base.width, base.height)
    visible.drawImage(c, 0, 0, base.width, base.height)
    drawArea()
    hist(output)
  } finally {
    c.width = c.height = 0
  }
}
function stopPainting() {
  cancelAnimationFrame(raf)
  clearTimeout(settle)
}
function schedule() {
  stopPainting()
  raf = requestAnimationFrame(draftPaint)
  settle = setTimeout(() => {
    cancelAnimationFrame(raf)
    paint()
  }, 145)
}
// Drain synchronously for exact pixel tests. The UI yields between blocks so
// cancellation or navigation discards the partial result before saving anything.
function renderFile() {
  const it = outputStrips()
  let next
  do {
    next = it.next()
  } while (!next.done)
  return next.value
}
async function renderProgress(valid, progress, job) {
  // Post a task between strips rather than relying on background timer cadence.
  const channel = new MessageChannel()
  const yieldTurn = () =>
    new Promise((done) => {
      channel.port1.onmessage = () => done()
      channel.port2.postMessage(0)
    })
  const rev = job ? null : exportKey(),
    screen = drawKey,
    it = outputStrips(job)
  try {
    while (valid() && (job || (base && drawKey === screen && exportKey() === rev))) {
      const next = it.next()
      if (next.done) return next.value
      progress(next.value)
      await yieldTurn()
    }
    return null
  } finally {
    channel.port1.close()
    channel.port2.close()
    it.return()
  }
}
function exportBar(progress) {
  let bar = $('#exportBar')
  if (!bar) {
    bar = document.createElement('div')
    bar.id = 'exportBar'
    bar.className = 'row'
    bar.innerHTML =
      '<span role="status"></span><progress max="100"></progress><button class="second" data-act="cancelSave">取消</button>'
    document.body.append(bar)
  }
  bar.querySelector('span').textContent = progress === 100 ? '正在编码…' : '生成成片 ' + progress + '%'
  bar.querySelector('progress').value = progress
}
