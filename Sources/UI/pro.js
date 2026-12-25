// RGB gains and curves operate on display-referred sRGB. HSL uses circular
// interpolation so that adjacent colour bands share a smooth boundary.
const knots08 = [0, 64, 128, 192, 255]
const hues08 = [0, 30, 60, 120, 180, 240, 275, 315, 360]
const neutralPro = () => ({
  wb: [1, 1, 1],
  curves: Array.from({ length: 4 }, () => knots08.slice()),
  hsl: Array.from({ length: 8 }, () => [0, 0, 0]),
})
const copy08 = (value) => JSON.parse(JSON.stringify(value))
const proActive = (o) => !!o.pro && JSON.stringify(o.pro) !== JSON.stringify(neutralPro())
function curve08(y) {
  const x = knots08,
    slopes = x.slice(1).map((v, i) => (y[i + 1] - y[i]) / (v - x[i]))
  // Harmonic tangents flatten extrema and avoid overshoot.
  const m = slopes.map((s, i) =>
    !i ? s : s * slopes[i - 1] <= 0 ? 0 : (2 * s * slopes[i - 1]) / (s + slopes[i - 1]),
  )
  m.push(slopes[3])
  return Uint8ClampedArray.from({ length: 256 }, (_, v) => {
    const i = v >> 6,
      d = x[i + 1] - x[i],
      t = (v - x[i]) / d,
      u = 1 - t
    return (
      y[i] * (1 + 2 * t) * u * u + y[i + 1] * (1 + 2 * u) * t * t + d * t * u * (m[i] * u - m[i + 1] * t)
    )
  })
}
function mix08(data, i, r, g, b, bands) {
  const hi = Math.max(r, g, b),
    lo = Math.min(r, g, b),
    delta = hi - lo
  if (!delta) return
  let h = 60 * (hi === r ? (g - b) / delta : hi === g ? 2 + (b - r) / delta : 4 + (r - g) / delta)
  if (h < 0) h += 360
  let j = 0
  while (j < 7 && h >= hues08[j + 1]) j++
  const t = (h - hues08[j]) / (hues08[j + 1] - hues08[j]),
    u = t * t * (3 - 2 * t)
  const a = bands[j],
    b2 = bands[(j + 1) % 8]
  const dh = a[0] * (1 - u) + b2[0] * u,
    ds = a[1] * (1 - u) + b2[1] * u,
    dl = a[2] * (1 - u) + b2[2] * u
  if (!dh && !ds && !dl) return
  let l = (hi + lo) / 510,
    s = delta / (255 - Math.abs(hi + lo - 255))
  const weight = Math.min(1, delta / 24)
  l += ((weight * dl) / 160) * (dl > 0 ? 1 - l : l)
  s = Math.min(1, s * (1 + ds / 100))
  h = ((h + dh + 360) % 360) / 30
  const amp = s * Math.min(l, 1 - l)
  for (let c = 0; c < 3; c++) {
    const k = (h + 12 - 4 * c) % 12
    data[i + c] = 255 * (l - amp * Math.max(-1, Math.min(1, k - 3, 9 - k)))
  }
}
function proPixels(src, o) {
  if (!proActive(o)) return src
  const { wb, curves, hsl } = o.pro
  const master = curve08(curves[0])
  const lut = wb.map((gain, c) => {
    const ch = curve08(curves[c + 1])
    return Uint8Array.from(master, (_, v) => master[ch[Math.min(255, Math.round(v * gain))]])
  })
  const mix = hsl.some((row) => row.some(Boolean))
  const out = new ImageData(new Uint8ClampedArray(src.data), src.width, src.height),
    data = out.data
  for (let i = 0; i < data.length; i += 4) {
    if (!data[i + 3]) continue
    const r = (data[i] = lut[0][data[i]]),
      g = (data[i + 1] = lut[1][data[i + 1]]),
      b = (data[i + 2] = lut[2][data[i + 2]])
    if (mix) mix08(data, i, r, g, b, hsl)
  }
  return out
}
function grayGain(frame, x, y) {
  const { width: w, height: h, data } = frame,
    sums = [0, 0, 0]
  let count = 0
  for (let j = Math.max(0, y - 3); j <= Math.min(y + 3, h - 1); j++)
    for (let k = Math.max(0, x - 3); k <= Math.min(x + 3, w - 1); k++) {
      const i = 4 * (j * w + k)
      if (
        data[i + 3] < 240 ||
        Math.min(data[i], data[i + 1], data[i + 2]) < 14 ||
        Math.max(data[i], data[i + 1], data[i + 2]) > 247
      )
        continue
      for (let c = 0; c < 3; c++) sums[c] += data[i + c]
      count++
    }
  if (!count) return null
  const gray = 0.2126 * sums[0] + 0.7152 * sums[1] + 0.0722 * sums[2]
  return sums.map((v) => bound(Math.round((gray / v) * 1000) / 1000, 0.5, 2))
}
let proOpen = false,
  proTab = 'curve',
  channel08 = 0,
  band08 = 0,
  point08 = 2
function sampleNeutral(x, y) {
  const wb = grayGain(base, Math.floor(x * base.width), Math.floor(y * base.height))
  if (!wb) return msg('此处太暗或过曝，请重新点选中性灰')
  marking = false
  overlay()
  change({ pro: { ...(p.opts.pro || neutralPro()), wb } })
  resize()
}
function recipe08(o) {
  const { pro, detailMode, denoise, sharp, protect, chroma, ev, contrast, high, shadow, temp, sat } = o
  return copy08({
    pro,
    detailMode,
    denoise,
    sharp,
    protect,
    chroma,
    ev,
    contrast,
    high,
    shadow,
    temp,
    sat,
    ...keepStyle(o),
  })
}
function proButton(id, text, on = false) {
  return `<button class="second${on ? ' sel' : ''}" data-act="pro:${id}">${text}</button>`
}
function curveGraphic(values) {
  const lut = curve08(values)
  return `<path stroke="currentColor" fill="none" stroke-width="2.5" d="M${Array.from(lut, (v, i) => i + ',' + (255 - v)).join(' L')}"/>${values.map((v, i) => `<circle cx="${knots08[i]}" cy="${255 - v}" r="${point08 === i ? 8 : 5}" fill="${point08 === i ? 'white' : 'currentColor'}"/>`).join('')}`
}
function proSlider(k, label, min, max, value) {
  return `<div class="sl"><label class="split">${label}<output>${value}</output></label><input type="range" aria-label="${label}" data-pro="${k}" value="${value}" min="${min}" max="${max}"></div>`
}
function proPanel() {
  const { curves, hsl, wb } = p.opts.pro || neutralPro()
  const head08 = `<div class="line"></div><button class="fold" data-act="pro:toggle"><span class="row">${ic('SlidersHorizontal', 16)}专业调色${proActive(p.opts) ? ' · 已启用' : ''}</span>${ic(proOpen ? 'ChevronDown' : 'ChevronRight', 15)}</button>`
  if (!proOpen) return head08
  let inner = ''
  if (proTab === 'curve') {
    inner =
      ['RGB', '红', '绿', '蓝'].map((n, i) => proButton('c' + i, n, i === channel08)).join('') +
      `<svg id="curve08" viewBox="-10 -10 275 275" style="color:${['var(--a)', '#ff7975', '#74d6a3', '#87bafa'][channel08]}" aria-label="点按或拖动调整曲线"><path stroke="#8887" stroke-width="1" fill="none" d="M0 255L255 0 M64 0V255 M128 0V255 M192 0V255 M0 64H255 M0 128H255 M0 192H255"/> <g>${curveGraphic(curves[channel08])}</g></svg>` +
      proSlider('y', '输入 ' + knots08[point08] + ' · 输出', 0, 255, curves[channel08][point08]) +
      proButton('s', '柔和 S') +
      proButton('flat', '重置通道')
  } else if (proTab === 'hsl') {
    inner =
      '<div class="bands08">' +
      [...'红橙黄绿青蓝紫洋']
        .map(
          (n, i) =>
            `<button aria-label="${n}色" aria-pressed="${band08 === i}" style="--band:hsl(${hues08[i]} 76% 60%)" data-act="pro:b${i}"></button>`,
        )
        .join('') +
      '</div>' +
      ['色相', '饱和度', '明度']
        .map((n, i) =>
          proSlider(
            i,
            ['红', '橙', '黄', '绿', '青', '蓝', '紫', '洋红'][band08] + ' · ' + n,
            i ? -100 : -30,
            i ? 100 : 30,
            hsl[band08][i],
          ),
        )
        .join('') +
      proButton('zero', '重置此色')
  } else
    inner =
      '<p>在原片中点选应为灰色或白色的区域，避开反光和过曝。</p>' +
      proButton('pick', marking === 'wb' ? '取消取样' : '点选中性灰', marking === 'wb') +
      proButton('neutral', '还原') +
      '<p>RGB 增益　' +
      wb.map((n) => n.toFixed(2)).join(' / ') +
      '</p>'
  return (
    head08 +
    `<div class="pro08">${proButton('curve', '曲线', proTab === 'curve')}${proButton('hsl', '混色', proTab === 'hsl')}${proButton('wb', '白平衡', proTab === 'wb')}<div class="tools08">${inner}</div>${proButton('recipes', '我的预设')}${proButton('reset', '重置调色')}</div>`
  )
}
function recipes08(remove = -1) {
  const entries = settings.recipes08 || []
  modal(
    '我的预设',
    `<p class="copy">保存全局调色、基础调整、细节和风格。应用时保留每张照片的智能优化、分区和局部选点。</p>
  <div class="row"><input id="recipeName" class="fill" maxlength="28" placeholder="为当前调整命名" aria-label="预设名称">${proButton('save', '保存')}</div><p id="recipeError" role="status"></p>` +
      entries
        .map(
          ({ name }, i) =>
            `<div class="row recipe08"><span class="ellipsis fill">${esc(name)}</span>${proButton('use' + i, '应用')}${remove === i ? proButton('delete' + i, '确认删除') : proButton('ask' + i, '删除')}</div>`,
        )
        .join(''),
  )
}
function proAction(key) {
  if (!base) return
  const next = copy08(p.opts.pro || neutralPro())
  const pick = key === 'pick' && marking !== 'wb'
  if (marking === 'wb') {
    marking = false
    overlay()
    resize()
  }
  if (key === 'recipes') return recipes08()
  if (key === 'save') {
    const name = $('#recipeName').value.trim(),
      items = (settings.recipes08 ||= [])
    if (!name || items.some((x) => x.name === name) || items.length >= 60) {
      $('#recipeError').textContent = !name
        ? '请填写名称'
        : items.length >= 60
          ? '最多可保存 60 项'
          : '名称已使用，请换个名称'
      return
    }
    items.unshift({ name, value: recipe08(p.opts) })
    prefs()
    return recipes08()
  }
  if (key.startsWith('ask')) return recipes08(+key.slice(3))
  if (key.startsWith('delete')) {
    settings.recipes08.splice(+key.slice(6), 1)
    prefs()
    return recipes08()
  }
  if (key.startsWith('use')) {
    $('#dialog').close()
    return change(copy08(settings.recipes08[+key.slice(3)].value))
  }
  if (key === 'toggle') proOpen = !proOpen
  else if (['curve', 'hsl', 'wb'].includes(key)) proTab = key
  else if (key === 'pick') {
    if (pick) {
      leaveArea()
      marking = 'wb'
      compare = false
      overlay()
      resize()
      msg('点选照片中的中性灰或白色区域')
    }
  } else if (/^c\d$/.test(key)) channel08 = +key[1]
  else if (/^b\d$/.test(key)) band08 = +key[1]
  else {
    if (key === 's') next.curves[channel08] = [0, 52, 128, 204, 255]
    if (key === 'flat') next.curves[channel08] = knots08.slice()
    if (key === 'zero') next.hsl[band08] = [0, 0, 0]
    if (key === 'neutral') next.wb = [1, 1, 1]
    return change({ pro: key === 'reset' ? null : next })
  }
  panel()
}
let moving08
function update08(t, key, v) {
  if (moving08 !== t) {
    remember()
    moving08 = t
  }
  const next = copy08(p.opts.pro || neutralPro())
  if (key === 'y') {
    next.curves[channel08][point08] = v
    $('#curve08 g').innerHTML = curveGraphic(next.curves[channel08])
    $('.pro08 input').value = v
    $('.pro08 label').firstChild.nodeValue = '输入 ' + knots08[point08] + ' · 输出'
  } else next.hsl[band08][+key] = v
  $('.pro08 input[data-pro="' + key + '"]').previousElementSibling.querySelector('output').value = v
  p.opts.pro = next
  const title = $('[data-act="pro:toggle"] span')
  if (title) title.lastChild.nodeValue = '专业调色' + (proActive(p.opts) ? ' · 已启用' : '')
  persist()
  schedule()
}
document.addEventListener('input', ({ target: t }) => {
  if (t.dataset.pro !== undefined) update08(t, t.dataset.pro, +t.value)
})
document.addEventListener('change', () => {
  moving08 = null
})
document.addEventListener('pointerdown', (e) => {
  const svg = e.target.closest('#curve08')
  if (!svg || !e.isPrimary) return
  e.preventDefault()
  svg.setPointerCapture(e.pointerId)
  const at = (ev) => new DOMPoint(ev.clientX, ev.clientY).matrixTransform(svg.getScreenCTM().inverse())
  point08 = bound(Math.round(at(e).x / 64), 0, 4)
  svg.onpointermove = (ev) => update08(svg, 'y', bound(Math.round(255 - at(ev).y), 0, 255))
  svg.onlostpointercapture = () => {
    moving08 = null
    svg.onpointermove = null
  }
  svg.onpointermove(e)
})
