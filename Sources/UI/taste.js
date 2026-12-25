// Derived entirely from the current catalog. A photo contributes at most one
// vote and one current edit, regardless of how often its sliders were moved.
function tasteProfile(scene, exclude = '') {
  const stats = new Map(),
    voters = new Map(),
    sources = new Set()
  const add = (id, style, power, weight, subject) => {
    if (!Number.isInteger(style) || !styles[style] || id === exclude) return
    const w = weight * (scene && scene === subject ? 1.5 : 1)
    const s = stats.get(style) || { style, weight: 0, sum: 0, mass: 0 }
    s.weight += w
    if (Number.isFinite(power) && power > 0 && power <= 100) {
      s.sum += power * w
      s.mass += w
    }
    stats.set(style, s)
    sources.add(id)
  }
  for (const [key, v] of Object.entries(settings.lookVotes055 || {})) {
    const id = key.split('#')[0]
    if(bin09.some(q=>q.id===id))continue
    const style =
      v.style ??
      (v.label === '不加风格'
        ? 0
        : v.mode > 0 && /^\d+%$/.test(v.label)
          ? v.mode
          : styles.findIndex((a) => a[0] === v.label))
    if (style < 0 || v.choice === false) continue
    const old = voters.get(id)
    if (!old || (v.time || 0) >= (old.time || 0))
      voters.set(id, { ...v, style, power: v.power ?? (v.mode > 0 ? parseInt(v.label) : null) })
  }
  for (const [id, v] of voters) add(id, v.style, v.power, 1, v.scene)
  for (const q of pics) {
    const o = q.opts
    if (q.id === exclude || !isLook(o) || !o.power) continue
    const prior = q.history?.some((h) => h.style === o.style && h.power !== o.power)
    if (q.fav || prior) add(q.id, o.style, o.power, q.fav ? 0.85 : 0.38, q.scene)
  }
  return { stats, count: sources.size }
}
function tasteDialog() {
  const enabled = !!settings.taste07
  const { stats, count } = enabled ? tasteProfile('') : { stats: new Map(), count: 0 }
  const rows = [...stats.values()].sort((a, b) => b.weight - a.weight).slice(0, 4)
  modal(
    '我的风格偏好',
    `<div class="tastePanel">
    <div class="split"><strong>本机个性化推荐</strong><button class="second" aria-pressed="${enabled}" data-act="taste:toggle">${enabled ? '已开启 · 关闭' : '开启学习'}</button></div>
    <p class="copy">使用本机风格盲选、已收藏照片的风格和调过强度的编辑记录。同题材优先，每张照片只计最近一次有效投票和当前编辑。无差别、都不喜欢不加分。</p>
    ${
      enabled
        ? `<div class="summary"><div class="split"><b>有效照片</b><strong>${count} 张</strong></div>
    ${rows.map((s) => `<div class="split"><span>${s.style ? esc(styles[s.style][0]) : '保留原色'}</span><small>${s.mass ? '常用强度 ' + Math.round(s.sum / s.mass) + '%' : s.style ? '盲选偏好' : '偏好原色'}</small></div>`).join('')}</div>
    <p class="tip">推荐时排除当前照片，至少需要另外 3 张。只在适合原图的候选中调整顺序和强度，随机盲选保持随机。</p>`
        : ''
    }
    <p class="copy">关闭后立即恢复通用推荐。偏好按需计算，不另存画像。原有编辑、收藏和投票都会保留，盲选记录可在风格盲选中清除。</p></div>`,
  )
}
const probes = new WeakMap()
function sampleResponse(frame, style) {
  if (!frame || Math.min(frame.width, frame.height) < 64 || style === 5) return null
  let item = probes.get(frame)
  if (!item) {
    const pixels = new ImageData(48, 40)
    for (let y = 0, i = 0; y < 40; y++)
      for (let x = 0; x < 48; x++, i += 4) {
        const j =
          4 *
          (Math.floor(((y + 0.5) * frame.height) / 40) * frame.width +
            Math.floor(((x + 0.5) * frame.width) / 48))
        pixels.data.set(frame.data.subarray(j, j + 4), i)
      }
    item = { pixels, results: new Map() }
    probes.set(frame, item)
  }
  if (item.results.has(style)) return item.results.get(style)
  const a = item.pixels.data,
    b = colorPixels(item.pixels, { ...styleDefaults(), style, power: 100, micro: 0 }).data
  let count = 0,
    delta = 0,
    skinMass=0, skinShift=0,
    clip = 0
  for (let i = 0; i < a.length; i += 4) {
    if (a[i + 3] < 128) continue
    count++
    const skin=skinWeight(a[i],a[i+1],a[i+2])
    skinMass+=skin
    skinShift+=skin*Math.max(Math.abs((a[i]-a[i+1])-(b[i]-b[i+1])),Math.abs((a[i+2]-a[i+1])-(b[i+2]-b[i+1])))
    for (let c = i; c < i + 3; c++) {
      delta += Math.abs(b[c] - a[c])
      if ((b[c] >= 253 && a[c] < 249) || (b[c] <= 2 && a[c] > 6)) clip++
    }
  }
  const result = { skinShift:skinMass>=16?skinShift/skinMass:0, delta: delta / Math.max(1, count * 3), clip: clip / Math.max(1, count * 3) }
  item.results.set(style, result)
  return result
}
function adaptRecipe(q, frame, opts, profile) {
  const r = q.report,
    next = { ...opts }
  const probe = sampleResponse(frame, opts.style)
  if (!probe){if(['有意虚化','慢门'].includes(q.scene))next.micro=0;return next}
  const pref = profile?.stats.get(opts.style)
  const original = profile?.stats.get(0)?.weight || 0
  const noise = Math.max(0, r.noise || 0)
  const high = bound(((r.p95 || 0) - 224) / 31, 0, 1)
  const face = q.scene === '人像' || r.subject === '主要人脸'
  // Protect colour differences on skin and avoid boosting noisy shadows.
  const skinPenalty=face?bound((probe.skinShift-2)*1.5,0,14):0
  const fragile=['有意虚化','慢门'].includes(q.scene)
  const caution = bound(probe.clip * 6 + Math.max(0,(r.clip||0)-.03)*.45, 0, 0.38)
  const maxPower = 86 - skinPenalty - high * 9 - caution * 72 - (face ? 6 : 0)
  const basePower = opts.power - skinPenalty + bound((12 - probe.delta) * 0.95, -15, 8) - caution * 35
  const blend = pref?.mass ? Math.min(0.42, pref.mass / (4 + pref.mass)) : 0
  next.power = Math.round(
    bound(
      basePower * (1 - blend) + (blend ? (blend * pref.sum) / pref.mass : 0) - Math.min(14, original * 3),
      22,
      maxPower,
    ),
  )
  next.micro = Math.round(bound(opts.micro * (1 - 0.35 * high) * (1 - Math.min(0.4, noise / 25)), 5, 55))
  if(fragile)next.micro=0
  else if(noise>4||r.p50<50) next.micro=Math.min(next.micro,Math.round(bound(35-noise*2,10,30)))
  next.skinGuard = true
  return next
}
function adaptList(q, frame, list) {
  if (!frame || Math.min(frame.width, frame.height) < 64) return list
  const scene = list[0]?.scene
  let profile = settings.taste07 ? tasteProfile(scene, q.id) : null
  if (profile?.count < 3) profile = null
  return list
    .map((entry, i) => {
      const opts = adaptRecipe(q, frame, entry.opts, profile)
      const weight = profile?.stats.get(opts.style)?.weight || 0
      const note = profile ? ' 已参考本机偏好。' : ''
      return { ...entry, opts, why: entry.why + note, rank: i - Math.min(4.5, weight * 1.15) }
    })
    .sort((a, b) => a.rank - b.rank)
}
function adaptSelected() {
  if (!isLook(p.opts) || !p.report || !base || p.opts.style === 5) return
  const scene = p.scene || p.report.scene
  const profile = settings.taste07 ? tasteProfile(scene, p.id) : null
  const face = scene === '人像' || p.report.subject === '主要人脸'
  const next = adaptRecipe(
    p,
    base,
    {
      ...styleDefaults(),
      style: p.opts.style,
      power: p.report.p50 < 64 ? 50 : 67,
      micro: face ? 20 : p.report.noise > 3 ? 16 : 44,
    },
    profile?.count >= 3 ? profile : null,
  )
  if (Object.keys(next).some((k) => next[k] !== p.opts[k])) applyLook(next)
  msg('已按原片试色 · 强度 ' + next.power + '% · 微反差 ' + next.micro)
}
