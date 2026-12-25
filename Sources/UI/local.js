// A selected instance is stored as an ID, its immutable pixels live in SQLite.
const localDefaults = () => ({
  area: null,
  localLight: 0,
  localWarm: 0,
  radius: 24,
  feather: 40,
  inverse: false,
  localOn: true,
})
let areaOpen = false,
  showArea = false,
  areaJob = 0
function leaveArea() {
  zoneMask=''
  zoneOpen=false
  areaJob++
  areaOpen = showArea = false
  if (typeof marking === 'string') marking = false
}
async function subjectMap(q, create) {
  if (q.map !== undefined) return q.map
  const raw = JSON.parse(await rpc('subjects', { id: q.id, create }))
  if (!raw) return (q.map = null)
  const pixels = Uint8Array.from(atob(raw.pixels), (v) => v.charCodeAt(0))
  if (!raw.width || !raw.height || raw.width * raw.height !== pixels.length) throw Error('mask')
  return (q.map = { w: raw.width, h: raw.height, pixels })
}
async function restoreMap(q) {
  if ([q.opts, ...q.history, ...q.future].some((o) => o.area?.label)) {
    try {
      await subjectMap(q, false)
    } catch {
      msg('主体蒙版不可用，请重新选择局部区域')
    }
  }
}
function areaPanel() {
  const o = p.opts,
    a = o.area
  const status =
    marking === 'busy'
      ? '正在识别…'
      : typeof marking === 'string' && marking!=='wb'
        ? '点按照片'
        : a
          ? o.localOn
            ? '已启用'
            : '已暂停'
          : ''
  const title = `<button class="fold" data-act="area:toggle"><span class="row">${ic('Focus', 16)}局部调整</span><span class="row"><small>${status}</small>${ic(areaOpen ? 'ChevronDown' : 'ChevronRight', 15)}</span></button>`
  if (!areaOpen) return '<div class="line"></div>' + title
  const option = (key, text, on = false) =>
    `<button data-act="area:${key}" aria-pressed="${!!on}" class="${active(on)}">${text}</button>`
  return (
    '<div class="line"></div>' +
    title +
    `<div class="areaCard">
 <div class="areaBtns">${appleHost ? option('object', '识别主体', marking === 'object' || !!a?.label) : ''}${option('spot', '柔边圆', marking === 'spot' || (a && !a.label))}${option('mask', '显示蒙版', showArea)}</div>
 ${typeof marking === 'string' ? '<p class="copy">' + (marking === 'busy' ? '本机正在提取轮廓…' : '在照片上点一下，Esc 取消。') + '</p>' : ''}
 ${
   a
     ? `<div class="split areaRow"><small>${a.label ? '主体轮廓' : '柔边圆'} · ${o.inverse ? '选区外' : '选区内'}</small><div class="row">${option('invert', '反选', o.inverse)}${option('pause', o.localOn ? '暂停' : '启用')}${option('remove', '移除')}</div></div>
 ${slider('localLight') + slider('localWarm') + (a.label ? '' : slider('radius')) + slider('feather')}`
     : '<p class="copy">识别前景轮廓，或用柔边圆指定位置。未命中主体时会使用柔边圆。</p>'
 }
 </div>`
  )
}
function areaAction(kind) {
  if (page !== 2 || review) return
  const o = p.opts
  areaJob++
  const previous = marking
  marking = false
  if (kind === 'toggle') {
    areaOpen = !areaOpen
    if (!areaOpen) showArea = false
  }
  if (kind === 'object' || kind === 'spot') {
    if (previous !== kind) marking = kind
    compare = showArea = false
  } else if (kind === 'mask') {
    if (!o.area) msg('请先选取局部区域')
    else {
      showArea = !showArea
      compare = false
    }
  } else if (kind === 'remove') {
    showArea = false
    change(localDefaults())
  } else if (kind === 'invert') change({ inverse: !o.inverse })
  else if (kind === 'pause') change({ localOn: !o.localOn })
  panel()
  paint()
  overlay()
  resize()
}
async function selectArea(x, y) {
  const token = ++areaJob,
    q = p,
    kind = marking
  let label = 0
  if (kind === 'object') {
    marking = 'busy'
    panel()
    paint()
    try {
      const map = await subjectMap(q, true)
      if (map) label = map.pixels[Math.floor(y * map.h) * map.w + Math.floor(x * map.w)]
    } catch {}
    if (token !== areaJob || q !== p || marking !== 'busy' || page !== 2 || review) return
    if (!label) msg('未识别到此处的主体，已使用柔边圆')
  }
  marking = false
  showArea = true
  compare = false
  change({ area: { x, y, label }, localOn: true })
  overlay()
  resize()
}
// Separable box feathering on the instance grid, then bilinear upsampling
// using full image coordinates, including tiles and cropped style thumbnails.
let lastField
function fieldFor(map, label, feather) {
  if (lastField?.map === map && lastField.label === label && lastField.feather === feather)
    return lastField.field
  const { w, h, pixels } = map,
    r = Math.round(feather * 0.09)
  let field = Float32Array.from(pixels, (v) => +(v === label))
  if (r)
    for (const step of [1, w]) {
      const dst = new Float32Array(field.length)
      const len = step === 1 ? w : h
      for (let i = 0; i < field.length; i++) {
        const pos = Math.floor(i / step) % len
        for (let d = -r; d <= r; d++) dst[i] += field[i + (bound(pos + d, 0, len - 1) - pos) * step]
        dst[i] /= 2 * r + 1
      }
      field = dst
    }
  lastField = { map, label, feather, field }
  return field
}
function areaField(o, w, h, geo = {}) {
  const W = geo.w || w,
    H = geo.h || h,
    X = geo.x || 0,
    Y = geo.y || 0
  const { label, x, y } = o.area,
    map = Object.hasOwn(geo,'map') ? geo.map : p.map
  const weights = new Float32Array(w * h)
  if (label) {
    if (!map) return weights
    const src = fieldFor(map, label, o.feather),
      mw = map.w,
      mh = map.h
    for (let j = 0, i = 0; j < h; j++) {
      const v = bound(((Y + j + 0.5) * mh) / H - 0.5, 0, mh - 1),
        top = Math.floor(v) * mw,
        bottom = Math.min(top + mw, (mh - 1) * mw),
        fy = v % 1
      for (let k = 0; k < w; k++, i++) {
        const u = bound(((X + k + 0.5) * mw) / W - 0.5, 0, mw - 1),
          left = Math.floor(u),
          right = Math.min(left + 1, mw - 1),
          fx = u % 1
        weights[i] =
          (1 - fy) * (src[top + left] * (1 - fx) + src[top + right] * fx) +
          fy * (src[bottom + left] * (1 - fx) + src[bottom + right] * fx)
      }
    }
  } else {
    const rad = o.radius * 0.01 * Math.min(W, H)
    const soft = Math.max(0.01, o.feather * 0.01)
    for (let j = 0, i = 0; j < h; j++) {
      const dy = (Y + j + 0.5 - y * H) / rad
      for (let k = 0; k < w; k++, i++) {
        const dx = (X + k + 0.5 - x * W) / rad
        const t = bound((1 - Math.sqrt(dx * dx + dy * dy)) / soft, 0, 1)
        weights[i] = t * t * (3 - 2 * t)
      }
    }
  }
  if (o.inverse) for (let i = 0; i < weights.length; i++) weights[i] = 1 - weights[i]
  return weights
}
function localActive(o) {
  return !!(o.area && o.localOn && (o.localLight || o.localWarm))
}
function localPixels(input, o, geo) {
  if (!localActive(o) || (o.area.label && !(geo && Object.hasOwn(geo,'map') ? geo.map : p.map))) return input
  const { width: w, height: h, data: d } = input
  const weights = areaField(o, w, h, geo),
    out = new ImageData(w, h)
  out.data.set(d)
  for (let i = 0, k = 0; i < d.length; i += 4, k++) {
    const weight = weights[k]
    if (!weight || !d[i + 3]) continue
    const y = (d[i] * 0.2126 + d[i + 1] * 0.7152 + d[i + 2] * 0.0722) / 255
    const strength = weight * y * (1 - y)
    const light = strength * o.localLight * 2.2,
      warmth = strength * o.localWarm * 1.35
    for (let j = 0; j < 3; j++) {
      const v = d[i + j],
        delta = light + (1 - j) * warmth
      out.data[i + j] = v + bound(delta, -v * 0.85, (255 - v) * 0.85)
    }
  }
  return out
}
function drawArea() {
  const host = $('#overlay')
  if (!host) return
  host.querySelector('.areaOverlay')?.remove()
  drawZone(host)
  if (!showArea || page !== 2 || !p.opts.area || review || compare || original || !base) return
  const canvas = document.createElement('canvas'),
    ratio = Math.min(1, 1024 / Math.max(p.w, p.h))
  canvas.className = 'areaOverlay'
  const w = (canvas.width = Math.max(1, Math.round(p.w * ratio))),
    h = (canvas.height = Math.max(1, Math.round(p.h * ratio)))
  const weights = areaField(p.opts, w, h),
    image = new ImageData(w, h)
  for (let k = 0; k < weights.length; k++) {
    const i = k * 4
    image.data[i] = 255
    image.data[i + 1] = 80
    image.data[i + 2] = 83
    image.data[i + 3] = 130 * weights[k]
  }
  canvas.getContext('2d').putImageData(image, 0, 0)
  host.append(canvas)
}
