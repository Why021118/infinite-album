// All spatial coordinates are normalized in the oriented original. Keep the
// compact horizon and subject in the edit so exports never reclassify a strip.
const zoneKeys = ['skyDepth', 'leafLight', 'backLight', 'faceLight', 'faceTemp', 'faceSoft', 'clarity']
const zoneDefaults = () => ({ regions: null, ...Object.fromEntries(zoneKeys.map((k) => [k, 0])) })
const zoneActive = (o) => !!o.regions && zoneKeys.some((k) => o[k])
const ramp01 = (n) => (n < 0 ? 0 : n > 1 ? 1 : n)
function skyWeight(r, g, b) {
  const blue = ramp01((b - r - 7) / 32) * ramp01((g - r + 2) / 15) * ramp01((b - g + 17) / 21)
  const cloud =
    ramp01((Math.min(r, g, b) - 139) / 57) * ramp01((38 - Math.max(r, g, b) + Math.min(r, g, b)) / 23)
  return Math.max(blue * ramp01((b - 85) / 65), cloud)
}
function leafWeight(r, g, b) {
  return ramp01((g - r + 3) / 25) * ramp01((g - b - 6) / 32) * ramp01((g - 23) / 32)
}
// Broad chroma gate, only inside a face or an explicitly marked portrait.
function skinWeight(r, g, b) {
  const red = r - g,
    wash = g - b
  return (
    ramp01((red + 4) / 17) *
    ramp01((wash + 16) / 19) *
    ramp01((100 - red) / 38) *
    ramp01((95 - wash) / 32) *
    ramp01((r - 20) / 36) *
    ramp01((255 - g) / 20)
  )
}
// Count long vertical edges with at least two crossbars on a small intensity grid.
// This is a fallback for a missing scene label, never a landmark identification.
function structuralLines(frame) {
  const { width, height, data } = frame
  if (Math.min(width, height) < 96) return false
  const plane = new Uint8Array(96 * 96)
  for (let y = 0; y < 96; y++)
    for (let x = 0; x < 96; x++) {
      const i = 4 * (Math.floor(((y + 0.5) * height) / 96) * width + Math.floor(((x + 0.5) * width) / 96))
      plane[y * 96 + x] = (data[i] + 2 * data[i + 1] + data[i + 2]) / 4
    }
  function runs(step, across) {
    let count = 0
    for (let col = 1; col < 95; col++) {
      let strength = 0
      for (let row = 1; row < 95; row++) {
        const i = row * step + col * across
        const edge = Math.abs(plane[i + across] - plane[i - across])
        const slope = Math.abs(plane[i + step] - plane[i - step])
        strength = edge > 28 && edge > 1.5 * slope ? strength + 1 : Math.max(0, strength - 2)
        if (strength >= 10) {
          count++
          col += 2
          break
        }
      }
    }
    return count
  }
  return runs(96, 1) >= 4 && runs(1, 96) >= 2
}
const terrainCache = new WeakMap()
function inspectFrame(frame) {
  if (terrainCache.has(frame)) return terrainCache.get(frame)
  const { width: w, height: h, data: d } = frame
  const horizon = [],
    cols = 40,
    rows = 36
  let leaf = 0,
    sky = 0,
    cloud = 0,
    warm = 0,
    valid = 0,
    nightLight = 0
  for (let col = 0; col < cols; col++) {
    let last = -1,
      blocked = false
    for (let row = 0; row < rows; row++) {
      let mass = 0,
        gray = 0
      for (let v = 0; v < 3; v++)
        for (let u = 0; u < 3; u++) {
          const x = Math.floor(((col + (u + 0.5) / 3) * w) / cols)
          const y = Math.floor(((row + (v + 0.5) / 3) * h) / rows)
          const i = (y * w + x) * 4
          if (d[i + 3] < 128) continue
          const r = d[i],
            g = d[i + 1],
            b = d[i + 2]
          const a = skyWeight(r, g, b)
          valid++
          mass += a
          if (Math.abs(r - b) < 24) gray += a
          leaf += leafWeight(r, g, b)
          if (row < rows * 0.55 && r > 150 && r - b > 45 && g > b + 10) warm++
          if (Math.max(r, g, b) > 175 && Math.max(r, g, b) - Math.min(r, g, b) > 70) nightLight++
        }
      if (row > 24 || row - last > 2) blocked = true
      if (!blocked && mass > 3.1) {
        last = row
        sky += mass
        cloud += gray
      }
    }
    horizon.push((last + 1) / rows)
  }
  const n = Math.max(1, valid)
  const result = {
    lines: structuralLines(frame),
    sky: sky / n,
    cloud: cloud / n,
    leaf: leaf / n,
    warm: warm / n,
    nightLight: nightLight / n,
    horizon: horizon.map((v, i) =>
      Math.round((100 * (2 * v + (horizon[i - 1] ?? v) + (horizon[i + 1] ?? v))) / 4),
    ),
  }
  terrainCache.set(frame, result)
  return result
}
function lightProfile(q, frame) {
  const r = q.report
  if (!r || !frame || r.utility || r.spread < 2 || Math.min(frame.width, frame.height) < 64) return null
  const s = inspectFrame(frame)
  // Attention can span most of a landscape. Only an actual face or a
  // user-selected subject should carve a hole in the sky and foliage masks.
  const box = r.subject === '显著区域' ? null : r.box?.slice() || null
  const mainFace = r.subject === '主要人脸'
  const portrait = (q.scene || r.scene) === '人像' || (!q.scene && mainFace && box && box[2] * box[3] > 0.024)
  const face = portrait && box && (mainFace || r.subject === '手选主体')
  const night = (q.scene || r.scene) === '夜景' || (!q.scene && r.p50 < 55)
  const sky = s.sky > 0.055 && !night && !['室内', '美食'].includes(q.scene || r.scene)
  const green = s.leaf > 0.067
  let scene = q.scene || r.scene
  if (!scene || scene === '待确认')
    scene = night ? '夜景' : portrait ? '人像' : s.lines ? '建筑' : green || sky ? '风光' : '随拍'
  const backlit = box && r.mean - r.regionMean > 28 && r.p95 > 185
  const tags = [scene]
  if (s.lines && !portrait && scene !== '建筑') tags.push('建筑线条')
  if (backlit) tags.push('逆光')
  if (night && s.nightLight > 0.008) tags.push('彩色灯光')
  if (!night && s.warm > 0.075) tags.push('暖色斜光')
  if (sky) tags.push(s.cloud > s.sky * 0.66 ? '阴天感' : '蓝天')
  if (green) tags.push('绿植')
  if (!night && r.p95 - r.p10 < 100) tags.push('低反差')
  if (tags.length === 1) tags.push(r.p50 < 84 ? '暗调' : r.p50 > 173 ? '高调' : '自然光感')
  const z = { version: 1, box, face: !!face, horizon: s.horizon }
  const plan = { ...zoneDefaults(), regions: z }
  if (!['剪影', '慢门', '有意虚化'].includes(scene)) {
    if (sky && !portrait) plan.skyDepth = s.cloud > s.sky * 0.66 ? 38 : 26
    if (green && !portrait) plan.leafLight = r.clip > 0.04 ? 13 : 26
    if (box && !night && !portrait && r.regionMean > 45 && backlit)
      plan.backLight = -16
    if (face && !night && r.regionMean < 120 && (backlit || r.regionMean < 84)) {
      plan.faceLight = Math.round(bound((134 - r.regionMean) * 0.38, 0, 26))
    }
    if (!night && !portrait && r.noise >= 0 && r.noise < 3 && sharpness(r) > 0.3 && q.verdict !== 'clear')
      plan.clarity = r.spread < 45 ? 32 : 14
  }
  return { tags, scene, sky, green, portrait, backlit, plan }
}
function zoneWeight(kind, z, x, y, r, g, b) {
  const a = z.box
  let center = 0
  if (a) {
    const dx = (x - a[0]) / a[2] - 0.5,
      dy = (y - a[1]) / a[3] - 0.5
    center = ramp01((0.43 - dx * dx - dy * dy) * 4.2)
    center *= center * (3 - 2 * center)
  }
  if (kind === 'face') return z.face ? center * skinWeight(r, g, b) : 0
  if (kind === 'background') return a ? 1 - center : 0
  if (kind === 'green') return leafWeight(r, g, b) * (1 - center)
  const u = bound(x * z.horizon.length - 0.5, 0, z.horizon.length - 1),
    lo = Math.floor(u)
  const end = z.horizon[lo] + ((z.horizon[lo + 1] ?? z.horizon[lo]) - z.horizon[lo]) * (u - lo)
  return skyWeight(r, g, b) * ramp01((end * 0.01 - y) * 23) * (1 - center)
}
function regionPixels(src, o, geo = {}, original = src, reference = false) {
  if (!zoneActive(o)) return src
  const { width: w, height: h, data: d } = src,
    raw = original.data
  const z = o.regions,
    stride = w * 4,
    out = new ImageData(w, h),
    dest = out.data
  const face = z.face && (o.faceSoft || o.faceLight || o.faceTemp)
  if (!reference && fastDetail?.regions && d.length <= 32000000 && z.horizon.length === 40) {
    const { memory, regions } = fastDetail
    const first = 65536,
      last = first + d.length,
      source = raw === d ? first : last + d.length
    const horizon = Math.max(last, source) + d.length
    const pages = Math.ceil((horizon + 40 - memory.buffer.byteLength) / 65536)
    if (pages > 0) memory.grow(pages)
    const buf = memory.buffer
    new Uint8Array(buf, first, d.length).set(d)
    new Uint8Array(buf, last, d.length).set(d)
    if (raw !== d) new Uint8Array(buf, source, d.length).set(raw)
    new Uint8Array(buf, horizon, 40).set(z.horizon)
    regions(
      first,
      source,
      last,
      w,
      h,
      geo.x || 0,
      geo.y || 0,
      geo.w || w,
      geo.h || h,
      horizon,
      ...(z.box || [0, 0, 0, 0]),
      face ? 1 : 0,
      ...zoneKeys.map((k) => o[k] || 0),
    )
    dest.set(new Uint8Array(buf, last, d.length))
    return out
  }
  dest.set(d)
  for (let j = 0, i = 0; j < h; j++) {
    const y = (j + 0.5 + (geo.y || 0)) / (geo.h || h)
    for (let k = 0; k < w; k++, i += 4) {
      if (!d[i + 3]) continue
      const x = (k + 0.5 + (geo.x || 0)) / (geo.w || w)
      const r = raw[i],
        g = raw[i + 1],
        b = raw[i + 2]
      const sky = o.skyDepth ? (zoneWeight('sky', z, x, y, r, g, b) * o.skyDepth) / 100 : 0
      const green = o.leafLight ? (zoneWeight('green', z, x, y, r, g, b) * o.leafLight) / 100 : 0
      const bg = o.backLight ? (zoneWeight('background', z, x, y, r, g, b) * o.backLight) / 100 : 0
      const skin = face ? zoneWeight('face', z, x, y, r, g, b) : 0
      if (!(sky || green || bg || skin || o.clarity)) continue
      const l = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]
      const mid = 4 * (l / 255) * (1 - l / 255)
      let light = mid * (-sky * 36 + green * 18 + bg * 28 + skin * o.faceLight * 0.44)
      const temp = skin * o.faceTemp * 0.22
      if ((o.clarity || (skin && o.faceSoft)) && j && k && j + 1 < h && k + 1 < w) {
        let delta = 0,
          weight = 0
        for (let m = 0; m < 4; m++) {
          const n = i + (m < 2 ? (m ? -4 : 4) : m === 2 ? stride : -stride)
          if (d[n + 3] !== d[i + 3]) continue
          const diff = 0.2126 * d[n] + 0.7152 * d[n + 1] + 0.0722 * d[n + 2] - l
          const wt = ramp01(1 - (diff * diff) / 1600)
          delta += diff * wt
          weight += wt
        }
        const detail = delta / Math.max(1, weight)
        const gain = ramp01((Math.abs(detail) - 1.5) / 4) * o.clarity * 0.008 * (1 - skin)
        light += bound(detail * (skin * o.faceSoft * 0.008 - gain), -8, 8) * mid
      }
      const sat = sky * 0.09 + green * 0.12
      const cr = light + temp + sat * (d[i] - l),
        cg = light + sat * (d[i + 1] - l),
        cb = light - temp + sat * (d[i + 2] - l)
      const room = (v, t) => (t > 0 ? (255 - v) / t : t < 0 ? -v / t : 1)
      const mix = Math.min(1, room(d[i], cr), room(d[i + 1], cg), room(d[i + 2], cb))
      dest[i] += cr * mix
      dest[i + 1] += cg * mix
      dest[i + 2] += cb * mix
    }
  }
  return out
}

function combinedRecipe(q, frame) {
  const smart = smartPlan(q)
  const plan = { ...(lightProfile(q, frame)?.plan || zoneDefaults()) }
  if (smart?.tune.local) plan.faceLight = Math.round(plan.faceLight * 0.45)
  if (smart?.tune.sharp) plan.clarity = 0
  if (smart?.tune.high) plan.skyDepth = Math.round(plan.skyDepth * 0.65)
  if (!zoneActive(plan)) plan.regions = null
  return { ...plan, smart, smartMix: 75 }
}
let zoneOpen = false,
  zoneMask = ''
function zonePanel() {
  const info = lightProfile(p, base),
    saved = p.opts.regions
  if (!info && !saved) return '<div id="zonePanel"></div>'
  const z = saved || info.plan.regions
  const keys = zoneKeys.filter((k) => p.opts[k])
  const different = saved && info && JSON.stringify(saved) !== JSON.stringify(info.plan.regions)
  const button = (key, label) =>
    `<button class="second ${active(zoneMask === key)}" aria-pressed="${zoneMask === key}" data-act="zone:${key}">${label}</button>`
  const subtitle = keys.length ? keys.length + ' 项已启用' : '查看分区'
  const masks =
    button('sky', '天空') +
    button('green', '植被') +
    (z.box ? button('background', '背景') : '') +
    (z.face ? button('face', '肤色') : '')
  const auto = info && zoneActive(info.plan)
  const globalPlan = info && smartPlan(p)
  const offer = globalPlan && !p.opts.smart ? '综合优化' : '应用分区'
  return `<div id="zonePanel">
  <button class="fold" data-act="zone:open" aria-expanded="${zoneOpen}"><span class="row">${ic('Layers', 16)}智能分区</span><span class="row"><small>${subtitle}</small>${ic(zoneOpen ? 'ChevronDown' : 'ChevronRight', 14)}</span></button>
  <div class="split zoneQuick"><div class="zoneTags">${(info?.tags || []).map((t) => '<span>' + esc(t) + '</span>').join('')}</div>
  ${auto && !saved ? `<button class="txt" data-act="zone:${p.opts.smart?'apply':'all'}">${offer}</button>` : ''}</div>
  ${
    zoneOpen
      ? `<div class="zoneContent">
   <div class="split"><strong>按画面调整</strong><button class="txt" data-act="zone:apply" ${auto ? '' : 'disabled'}>${auto ? (saved ? '重算分区' : '应用建议') : '暂无建议'}</button></div>
   ${different ? '<p class="tip">主体已变化。现有分区沿用旧选区，可重新定位或清除。</p><button class="txt" data-act="zone:locate">按新主体定位</button>' : ''}
   <div class="zoneButtons">${masks}</div>
   <p class="tip">${zoneMask ? '橙色为估计范围，再点一次关闭预览。' : '轻点区域名称预览范围。按位置和颜色估计，可能误选相近颜色。'}</p>
   ${slider('skyDepth') + slider('leafLight') + (z.box ? slider('backLight') : '<p class="tip">在上方点选主体后，可单独调整背景明暗。</p>') + slider('clarity')}
   <div class="split"><strong>自然人像</strong>${button('portrait', marking === 'portrait' ? '取消点选' : '点选面部')}</div>
   ${z.face ? '<button class="txt" data-act="zone:beauty">自然润色 · 保留纹理</button>' : ''}
   ${z.face ? slider('faceLight') + slider('faceTemp') + slider('faceSoft') : '<p class="tip">点选面部后轻点照片中的脸部中心，开启补光、肤色冷暖和柔肤。</p>'}
   ${saved ? '<button class="txt" data-act="zone:reset">清除分区调整</button>' : ''}
   </div>`
      : ''
  }</div>`
}
function updateZone() {
  if (!$('#zonePanel')) return
  $('#zonePanel').outerHTML = zonePanel()
  $$('#zonePanel input').forEach(tint)
}
function zoneAction(key) {
  const info = lightProfile(p, base)
  zoneMask = zoneMask === key ? '' : key
  showArea = false
  if (!['sky', 'green', 'background', 'face'].includes(key)) zoneMask = ''
  if (key === 'open') zoneOpen = !zoneOpen
  if (key === 'all' && info) {
    zoneOpen = true
    change(combinedRecipe(p, base))
    msg(p.opts.smart ? '已应用全局与分区建议，可一步撤销' : '已应用分区建议，可一步撤销')
  }
  if (key === 'beauty' && info && (p.opts.regions || info?.plan.regions)?.face)
    change({
      regions: p.opts.regions || info.plan.regions,
      faceLight: Math.round(bound((145 - p.report.regionMean) * 0.45, 0, 34)),
      faceSoft: 24,
      faceTemp: 4,
    })
  if (key === 'reset') change(zoneDefaults())
  if (key === 'apply' && info && zoneActive(info.plan)) {
    zoneOpen = true
    change(info.plan)
  }
  if (key === 'locate' && info) {
    const regions = info.plan.regions
    change({
      regions,
      ...(!regions.face ? { faceSoft: 0, faceLight: 0, faceTemp: 0 } : {}),
      ...(!regions.box ? { backLight: 0 } : {}),
    })
  }
  if (key === 'portrait' && marking !== 'portrait') {
    marking = 'portrait'
    compare = false
    msg('请在照片上点一下脸部中心')
    resize()
  } else if (marking === 'portrait') {
    marking = false
    resize()
  }
  if (zoneMask) compare = false
  updateZone()
  overlay()
}
function drawZone(host) {
  host.querySelector('.zoneMask')?.remove()
  if (!zoneMask || review || !base || page !== 2 || original || compare || showArea) return
  const z = p.opts.regions || lightProfile(p, base)?.plan.regions
  if (!z) return
  const c = document.createElement('canvas'),
    scale = Math.min(1, 720 / base.width, 720 / base.height)
  const w = (c.width = Math.max(1, Math.round(base.width * scale))),
    h = (c.height = Math.max(1, Math.round(base.height * scale)))
  const data = new ImageData(w, h),
    d = base.data
  for (let j = 0, n = 0; j < h; j++)
    for (let i = 0; i < w; i++, n += 4) {
      const x = (i + 0.5) / w,
        y = (j + 0.5) / h,
        k = (Math.floor(y * base.height) * base.width + Math.floor(x * base.width)) * 4
      data.data[n] = 255
      data.data[n + 1] = 108
      data.data[n + 2] = 45
      data.data[n + 3] = d[k + 3] * 0.65 * zoneWeight(zoneMask, z, x, y, d[k], d[k + 1], d[k + 2])
    }
  c.getContext('2d').putImageData(data, 0, 0)
  c.className = 'zoneMask'
  host.append(c)
}
