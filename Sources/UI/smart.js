// 0.4 stores a self-contained snapshot, so re-opening or changing the subject
// never silently alters the pixels of an existing edit.
const parts = {
  ev: '曝光',
  shadow: '阴影',
  high: '高光',
  contrast: '反差',
  sat: '护色',
  local: '主体补光',
  denoise: '降噪',
  sharp: '边缘增强',
}
function smartPlan(q) {
  const r = q.report
  const tune = recommend(q)
  if (!Object.values(tune).some(Boolean)) return null
  return {
    version: 1,
    scene: q.scene || r.scene,
    subject: r.subject,
    box: r.box?.slice() || null,
    verdict: q.verdict || null,
    levels: [r.p10, r.p50, r.p95],
    noise: r.noise,
    tune,
    off: [],
  }
}
function samePlan(a, b) {
  return a === b || Boolean(a && b && JSON.stringify({ ...a, off: [] }) === JSON.stringify({ ...b, off: [] }))
}
function smartActive(o) {
  return !!(
    o.smart?.version === 1 &&
    o.smartMix > 0 &&
    Object.keys(parts).some((k) => o.smart.tune[k] && !o.smart.off.includes(k))
  )
}
function applySmart(q) {
  const next = smartPlan(q)
  if (!next) {
    msg(q.opts.smart ? '当前场景无需额外调整，可手动移除原方案' : '没有明显可改善的项目，已保留当前设置')
    return
  }
  if (samePlan(q.opts.smart, next)) {
    if (!smartActive(q.opts)) change({ smart: next, smartMix: 75 })
    return
  }
  change({ smart: next, smartMix: 75 })
  msg('智能优化已应用 · 保留手动调整')
}

// The tone curve is sampled at quarter-code intervals in display sRGB.
// Apply exposure in linear light on the neutral axis and taper it at white.
function toneCurve(t) {
  const curve = new Float32Array(1021)
  for (let i = 0; i < curve.length; i++) {
    const x = i / 1020
    const lin = x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4
    const raised = lin * 2 ** (t.ev * 0.1 * (1 - x * x))
    const y = raised <= 0.0031308 ? raised * 12.92 : 1.055 * raised ** (1 / 2.4) - 0.055
    const shade = ((1 - x) ** 3 * x) / (x + 0.052)
    const highlight = (x ** 3 * (1 - x)) / (1.052 - x)
    const contrast = x * (1 - x) * (2 * x - 1)
    curve[i] = 255 * (y - x) + 0.8 * (t.shadow * shade + t.high * highlight) + 3 * t.contrast * contrast
  }
  return curve
}
function radial(n, offset, full, start, size) {
  const out = new Float32Array(n)
  const center = (start + size * 0.5) * full,
    radius = Math.max(1, size * 0.82 * full)
  for (let i = 0; i < n; i++) out[i] = ((offset + i + 0.5 - center) / radius) ** 2
  return out
}
// Local support is exactly one pixel. Neighbours across colour boundaries
// get a low weight. Stronger chroma smoothing keeps luminance texture intact.
function smartPixels(src, o, geo = {}, reference = false) {
  const enabled = smartActive(o)
  const layer = enabled ? o.smart : null
  const mix = enabled ? o.smartMix / 100 : 0
  const t = {}
  for (const k in parts) t[k] = layer && !layer.off.includes(k) ? layer.tune[k] * mix : 0
  if (o.detailMode === 2) t.sharp = t.denoise = 0
  const clean = o.detailMode === 2 ? 0 : Math.max(o.denoise || 0, t.denoise) / 100
  if (!Object.values(t).some(Boolean) && !clean) return src
  const { width: w, height: h, data: d } = src
  const dst = new ImageData(w, h),
    out = dst.data
  const hasTone = t.ev || t.shadow || t.high || t.contrast
  const curve = hasTone ? toneCurve(t) : null
  const box = layer?.box
  const local = box && (t.local || t.sharp)
  const maskX = local ? radial(w, geo.x || 0, geo.w || w, box[0], box[2]) : null
  const maskY = local ? radial(h, geo.y || 0, geo.h || h, box[1], box[3]) : null
  if (!reference && !clean && !t.sharp && fastDetail?.tone && d.length<=32000000) {
    const {memory,tone}=fastDetail
    const start=65536, table=start+d.length, x=table+(curve?.byteLength||0), y=x+w*4
    const pages=Math.ceil((y+h*4-memory.buffer.byteLength)/65536)
    if(pages>0)memory.grow(pages)
    const buf=memory.buffer
    const pixels=new Uint8Array(buf,start,d.length)
    pixels.set(d)
    if(curve)new Float32Array(buf,table,curve.length).set(curve)
    if(maskX){
      new Float32Array(buf,x,w).set(maskX)
      new Float32Array(buf,y,h).set(maskY)
    }
    tone(start,w,h,curve?table:0,maskX?x:0,maskY?y:0,t.local,t.sat)
    out.set(pixels)
    return dst
  }
  const offsets = [-4, 4, -4 * w, 4 * w]
  const range = 1 / (3 * (10 + clean * 27) ** 2)
  const threshold = Math.max(2, (layer?.noise || 0) * 2)
  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0; x < w; x++, i += 4) {
      let r = d[i],
        g = d[i + 1],
        b = d[i + 2]
      const alpha = d[i + 3]
      out[i + 3] = alpha
      if (!alpha) {
        out[i] = r
        out[i + 1] = g
        out[i + 2] = b
        continue
      }
      let l = 0.2126 * r + 0.7152 * g + 0.0722 * b
      const falloff = local ? Math.max(0, 1 - maskX[x] - maskY[y]) : 0
      const mask = falloff * falloff * (3 - 2 * falloff)
      let edge = 0
      if ((clean || (t.sharp && mask)) && x > 0 && x < w - 1 && y > 0 && y < h - 1) {
        let sr = 0,
          sg = 0,
          sb = 0,
          mass = 1,
          lap = 0
        for (let j = 0; j < 4; j++) {
          const z = i + offsets[j]
          if (d[z + 3] !== alpha) continue
          const dr = d[z] - r,
            dg = d[z + 1] - g,
            db = d[z + 2] - b
          if (clean) {
            const a = 1 + (dr * dr + dg * dg + db * db) * range,
              weight = 1 / (a * a)
            sr += weight * dr
            sg += weight * dg
            sb += weight * db
            mass += weight
          }
          if (t.sharp) lap -= 0.2126 * dr + 0.7152 * dg + 0.0722 * db
        }
        if (clean) {
          const dl = 0.2126 * sr + 0.7152 * sg + 0.0722 * sb
          const k = clean / mass
          r += (sr - 0.38 * dl) * k
          g += (sg - 0.38 * dl) * k
          b += (sb - 0.38 * dl) * k
          l += 0.62 * dl * k
        }
        if (t.sharp) {
          const detail = lap * 0.25
          edge =
            mask *
            (1 - clean) *
            Math.sign(detail) *
            Math.min(6, (Math.max(0, Math.abs(detail) - threshold) * t.sharp) / 70)
        }
      }
      let bump = curve ? curve[Math.round(l * 4)] : 0
      if (t.local && mask) {
        const a = l / 255
        bump += (mask * t.local * 3.6 * (1 - a * a) * a) / (a + 0.065)
      }
      if (t.sat) {
        const max = Math.max(r, g, b),
          min = Math.min(r, g, b)
        const sat = t.sat * 0.01 * bound((max - 213) / 40, 0, 1) * bound((max - min - 15) / 65, 0, 1)
        r += (r - l) * sat
        g += (g - l) * sat
        b += (b - l) * sat
      }
      // Use shared RGB headroom so a lift cannot clip an individual channel.
      const room = bump > 0 ? 255 - Math.max(r, g, b) : Math.min(r, g, b)
      if (bump) bump *= Math.min(1, Math.max(0, room) / (2 * Math.abs(bump) + 0.01))
      const offset = bump + edge
      out[i] = r + offset
      out[i + 1] = g + offset
      out[i + 2] = b + offset
    }
  }
  return dst
}

function smartPanel() {
  const plan = p.opts.smart
  const proposed = p.report ? smartPlan(p) : null
  const stale = plan && p.report && !samePlan(plan, proposed)
  const shown = plan || proposed
  const keys = shown ? Object.keys(parts).filter((k) => shown.tune[k]) : []
  const icon = ic('WandSparkles', 17)
  const scene = shown?.scene || p.scene || p.report?.scene || '本机分析'
  const detail = shown ? btn('smartInfo', 'Info', '查看优化依据', 'icon', 15) : ''
  const waiting = !p.report && !p.failed
  const severe =
    p.report &&
    sharpness(p.report) !== null &&
    sharpness(p.report) <= 0.3 &&
    !['剪影', '慢门'].includes(scene)
  const warning = severe && p.verdict !== 'clear' ? '主体可能失焦，未自动锐化。请放大检查。' : ''
  const intro = waiting
    ? '正在分析原片…'
    : p.failed
      ? '未能完成分析'
      : proposed
        ? keys.map((k) => parts[k]).join(' · ')
        : '全图曝光和细节可保持原样，局部可在下方单独调整。'
  const note = stale
    ? '<div class="smartNote">测评条件已变化，保留原方案。' +
      (proposed ? '<button class="txt" data-act="auto">更新方案</button>' : '') +
      '</div>'
    : ''
  const controls = plan
    ? `<div class="smartParts">${keys
        .map((k) => {
          const on = !plan.off.includes(k)
          return `<button data-act="part:${k}" class="${active(on)}" aria-pressed="${on}" title="点击${on ? '关闭' : '启用'}${parts[k]}">${on ? ic('Check', 12) : ''}${parts[k]}</button>`
        })
        .join('')}</div>${slider('smartMix')}${note}`
    : `<div class="smartIntro">${intro}</div>`
  return `<div class="smartPanel">
  <div class="split"><div class="row">${icon}<h3>${esc(scene)} · 全局优化</h3>${detail}</div>
  ${plan ? '<button class="removeSmart" data-act="removeSmart">移除</button>' : p.failed ? '<button class="second" data-act="retry">重试</button>' : proposed ? '<button class="main" data-act="auto">一键优化</button>' : ''}</div>
  ${controls}${warning ? '<div class="smartNote">' + warning + '</div>' : ''}</div>`
}
function refreshSmart() {
  if (page !== 2 || review || !base || !$('.smartPanel')) return
  $('.smartPanel').outerHTML = smartPanel()
  updateZone()
  if ($('.editScene')) $('.editScene').outerHTML = sceneRow()
  const s = $('[data-key=smartMix]')
  if (s) tint(s)
}
function smartInfo() {
  const plan = p.opts.smart || smartPlan(p)
  if (!plan) return
  const t = plan.tune,
    levels = plan.levels
  const explains = {
    ev: t.ev > 0 ? '提亮中间调，越靠近白色调整越小。' : '适度压低中间调，保留明亮氛围。',
    shadow: '提亮较暗区域，让纯黑保持原样。',
    high: '压低亮部，纯白区域丢失的纹理无法恢复。',
    contrast: '增加中间调反差，避免大幅改变黑白端点。',
    sat: '仅收敛接近通道上限的浓艳颜色。',
    local: `以${plan.subject}为中心柔和补光，边缘逐渐减弱。选区可能包含背景。`,
    denoise: '优先平滑色彩颗粒，保留明显边界。手动降噪和智能降噪取较强值。',
    sharp: '轻度增强主体边缘，无法重建已经缺失的细节。',
  }
  const value = (k) => {
    if (plan.off.includes(k)) return '已关闭'
    if (k === 'ev') return (t.ev > 0 ? '+' : '') + (t.ev / 10).toFixed(1) + ' EV'
    return (t[k] > 0 ? '+' : '') + t[k]
  }
  const list = Object.keys(parts)
    .filter((k) => t[k])
    .map(
      (k) =>
        `<div class="smartReason"><div class="split"><b>${parts[k]}</b><small>${value(k)}</small></div><p class="copy">${explains[k]}</p></div>`,
    )
    .join('')
  modal(
    '智能优化依据',
    `<p class="copy">${esc(plan.scene)} · 原片亮度的第 10、50、95 百分位为 ${levels.join('、')}（满值 255）。${plan.noise >= 0 ? '噪声估计 ' + plan.noise.toFixed(1) + ' 级。' : '平坦区不足，未估计噪声。'}</p>${list}<p class="tip">这里显示满强度参数。点击亮起的项目可分别关闭，强度归零或移除会保留手调和风格。${['剪影', '夜景', '慢门'].includes(plan.scene) ? '已按拍摄意图限制提亮和锐化。' : ''}</p>`,
  )
}
function toggleSmartPart(k) {
  const plan = p.opts.smart
  if (!plan || !Object.hasOwn(parts, k) || !plan.tune[k]) return
  const off = plan.off.includes(k) ? plan.off.filter((v) => v !== k) : [...plan.off, k]
  change({ smart: { ...plan, off } })
}

// Render only the viewport at source resolution when inspecting large photos.
// Two extra pixels on every side supply neighbourhoods for both detail passes.
let tileFrame = 0
function queueDetail() {
  cancelAnimationFrame(tileFrame)
  tileFrame = requestAnimationFrame(renderDetail)
}
function renderDetail() {
  cancelAnimationFrame(tileFrame)
  const tile = $('#detailTile'),
    full = $('#canvas')
  if (!tile || !base) return
  if (page === 1 || zoom < 1 || (p.w === base.width && p.h === base.height)) {
    tile.style.display = 'none'
    full.style.visibility = 'visible'
    return
  }
  const stage = $('.stage')
  const cx = p.w / 2 - dx / zoom,
    cy = p.h / 2 - dy / zoom
  const rw = stage.clientWidth / (2 * zoom) + 8,
    rh = stage.clientHeight / (2 * zoom) + 8
  const x = Math.max(0, Math.floor(cx - rw)),
    y = Math.max(0, Math.floor(cy - rh))
  const w = Math.min(p.w, Math.ceil(cx + rw)) - x,
    h = Math.min(p.h, Math.ceil(cy + rh)) - y
  if (!w || !h) return
  tile.width = w
  tile.height = h
  const ctx = tile.getContext('2d', { willReadFrequently: true })
  if (review?.preview) {
    ctx.drawImage(review.preview, -x, -y, p.w, p.h)
  } else {
    ctx.drawImage(im, x, y, w, h, 0, 0, w, h)
    const output = adjust(ctx.getImageData(0, 0, w, h), p.opts, { x, y, w: p.w, h: p.h })
    ctx.putImageData(output, 0, 0)
  }
  tile.style.cssText = `display:block;left:${x * zoom}px;top:${y * zoom}px;width:${w * zoom}px;height:${h * zoom}px`
  full.style.visibility = 'hidden'
}
