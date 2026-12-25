// All colour looks are applied to the same corrected sRGB pixels.
// Never replace a recipe stored in an old undo/redo snapshot.
const cubes = new Map()
const styleDefaults = () => ({ style: 0, power: 75, styleRev: 1, skinGuard: true, micro: 50 })
function keepStyle(o) {
  const keep = styleDefaults()
  for (const k in keep) keep[k] = o[k] ?? keep[k]
  return keep
}
function isLook(o) {
  return o.styleRev === 1 && !!palette.tables[o.style]
}
function readCube(index) {
  if (!cubes.has(index)) {
    const encoded = atob(palette.tables[index])
    if (encoded.length !== 8 * palette.edge ** 3) throw Error('LUT')
    const raw = new Uint8Array(encoded.length)
    for (let j = 0; j < raw.length; j++) raw[j] = encoded.charCodeAt(j)
    cubes.set(index, new Uint16Array(raw.buffer))
  }
  return cubes.get(index)
}
function colorPixels(src, o, reference = false) {
  if (!o.style || !o.power || !isLook(o)) return src
  const { width: w, height: h, data: d } = src
  const lut = readCube(o.style),
    n = palette.edge
  const mix = o.power / 100,
    skin = o.skinGuard && o.style !== 5 ? 0.68 : 0
  const micro = (styles[o.style][2] * o.micro) / 50
  const dst = new ImageData(w, h)
  dst.data.set(d)
  if (fastDetail?.grade && !reference && d.length <= 32000000) {
    const { memory, grade } = fastDetail
    const start = 65536,
      end = start + d.length,
      table = end + d.length
    const count = Math.ceil((table + lut.byteLength - memory.buffer.byteLength) / 65536)
    if (count > 0) memory.grow(count)
    const buf = memory.buffer
    new Uint8Array(buf, start, d.length).set(d)
    new Uint8Array(buf, end, d.length).set(d)
    new Uint16Array(buf, table, lut.length).set(lut)
    grade(start, end, w, h, table, n, mix, skin, micro)
    dst.data.set(new Uint8Array(buf, end, d.length))
  } else {
    // Scalar reference, also used when WebAssembly is unavailable.
    const luma = (i) => 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]
    const strides = [4, 4 * n, 4 * n * n],
      frac = [0, 0, 0]
    for (let i = 0; i < d.length; i += 4) {
      const alpha = d[i + 3]
      if (!alpha) continue
      let base = 0
      for (let c = 0; c < 3; c++) {
        const u = d[i + c] * (n - 1),
          k = Math.min(n - 2, Math.floor(u / 255))
        base += strides[c] * k
        frac[c] = (u - k * 255) / 255
      }
      const [a, b, c] = [0, 1, 2].sort((i, j) => frac[j] - frac[i])
      const last = base + 4 * (1 + n + n * n)
      const sample = (k) =>
        (lut[base + k] * (1 - frac[a]) +
          lut[base + strides[a] + k] * (frac[a] - frac[b]) +
          lut[last - strides[c] + k] * (frac[b] - frac[c]) +
          lut[last + k] * frac[c]) /
        257
      const power = mix * (1 - (skin * sample(3)) / 255)
      const x = (i / 4) % w,
        y = Math.floor(i / 4 / w),
        row = w * 8
      let edge = 0
      if (
        micro &&
        x >= 2 &&
        y >= 2 &&
        x < w - 2 &&
        y < h - 2 &&
        [8, -8, row, -row].every((s) => d[i + s + 3] === alpha)
      ) {
        const l = luma(i),
          detail = l - 0.25 * (luma(i - 8) + luma(i + 8) + luma(i - row) + luma(i + row)),
          mag = Math.abs(detail)
        edge =
          micro *
          bound(detail, -12, 12) *
          bound((mag - 1.5) / 4, 0, 1) *
          bound((64 - mag) / 40, 0, 1) *
          bound(Math.min(l, 255 - l) / 40, 0, 1)
      }
      for (let j = 0; j < 3; j++) {
        const target = sample(j)
        const delta = edge * bound((edge > 0 ? 255 - target : target) / 18, 0, 1)
        dst.data[i + j] = d[i + j] + power * (target + delta - d[i + j])
      }
    }
  }
  return dst
}
function lookControls(o) {
  return `${slider('micro')}${o.style === 5 ? '' : `<div class="split guardRow"><span>肤色保护</span><button class="second ${active(o.skinGuard)}" data-act="guard" aria-pressed="${o.skinGuard}">${o.skinGuard ? '已开启' : '已关闭'}</button></div>`}`
}

function lookSummary(o) {
  return styles[o.style][0] + (o.style ? ' · ' + o.power + '%' + (isLook(o) ? '' : ' · 旧版') : '')
}
function refreshLook() {
  const el = $('#lookSuggestion')
  if (el) el.outerHTML = lookSuggestion()
}
function lookSuggestion() {
  const suggestion = suggestLook(p)
  let body = p.failed
    ? '原片分析失败，可手动选择风格。'
    : p.report
      ? '原片可分析的信息有限，建议保留原图色彩。'
      : '正在分析原片的光线和色彩…'
  if (suggestion) {
    const { opts, scene, why } = suggestion
    const used = Object.keys(opts).every((k) => opts[k] === p.opts[k])
    body = `<div class="split"><strong>${lookSummary(opts)}</strong><button class="txt" data-act="lookApply" ${used ? 'disabled' : ''} title="微反差 ${opts.micro} · ${opts.style === 5 ? '完全黑白' : '开启肤色保护'}">${used ? '已应用' : '应用推荐'}</button></div><div>${esc(scene || '随拍')} · ${why}</div>`
  }
  return `<div id="lookSuggestion">${body}</div>`
}
function selectLook(i) {
  const o = p.opts
  if (i === o.style && (!i || (isLook(o) && o.power))) return
  change({ style: i, styleRev: 1, power: i === 5 ? 100 : o.style === 5 || !o.power ? 75 : o.power })
}

let openFolder = -1
const folderFor = (id) => folders.findIndex(([, , ids]) => ids.includes(id))
function applyLook(opts) {
  if (opts.style) openFolder = folderFor(opts.style)
  change(opts)
}
function browseFolder(index) {
  if (page !== 3 || review || (!folders[index] && index !== -1)) return
  const previous = openFolder
  openFolder = index
  panel()
  $('.scroll').scrollTop = 0
  const target =
    index === -1 ? $('[data-act="lookFolder:' + previous + '"]') : $('[data-act="lookFolder:-1"]')
  target?.focus({ preventScroll: true })
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
    $('.lookShelf').animate(
      [
        { opacity: 0.2, transform: 'translateY(7px) scale(.985)' },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 195, easing: 'ease-out' },
    )
}
function lookThumb(id) {
  return `<canvas class="cover" aria-hidden="true" data-thumb="${id}" width="276" height="162"></canvas>`
}
function lookShelf(o) {
  if (openFolder === -1) {
    const covers = [2, 7, 11, 17, 19, 24]
    return `<div class="split shelfHead"><span>风格文件夹</span><small>${folders.length} 类 · ${styles.length - 1} 款</small></div>
 <div class="folderGrid">${folders
   .map(([title, color, ids], i) => {
     const current = ids.includes(o.style)
     return `<button class="folderCard" data-act="lookFolder:${i}" style="--tab:${color}" aria-label="打开${title}，${ids.length}款${current ? '，当前风格所在分类' : ''}">
  <span class="folderCover">${lookThumb(current ? o.style : covers[i])}<span class="folderCount">${ids.length}</span></span>
  <span class="split">${title}${current ? ic('CircleCheck', 15) : ic('ChevronRight', 13)}</span></button>`
   })
   .join('')}</div>`
  }
  const [title, color, ids] = folders[openFolder]
  const next = (openFolder + 1) % folders.length
  return `<div class="split shelfHead"><button class="folderBack" data-act="lookFolder:-1">${ic('ChevronLeft', 15)}全部</button>
 <strong style="color:${color}">${ic('FolderOpen', 16)} ${title}</strong>
 <button class="folderNext" data-act="lookFolder:${next}" title="打开${folders[next][0]}">下一类${ic('ChevronRight', 14)}</button></div>
 <div class="stylegrid">${ids
   .map((i) => {
     const [name, sub] = styles[i]
     const sel = isLook(o) && o.style === i
     return `<button data-act="style:${i}" aria-pressed="${sel}" class="${sel ? 'txt' : ''}"><div class="pic">${lookThumb(i)}${sel ? `<b>${ic('Check', 13)}</b>` : ''}</div>${name}<small>${sub}</small></button>`
   })
   .join('')}</div>
 <button class="blindGroup second" data-act="lookStart:${folderMode(openFolder)}">${ic('Columns2', 15)}盲选本组 ${ids.length} 款</button>`
}
function stylePanel() {
  const o = p.opts,
    old = o.style && !isLook(o)
  return (
    head(
      '色彩风格',
      `<div class="row"><button class="second lookStart" data-act="lookStart:-1">${ic('Columns2', 15)}风格盲选</button>${btn('lookInfo', 'Info', '了解调色与推荐')}</div>`,
    ) +
    lookSuggestion() +
    `<div class="split tasteBar"><button class="txt" data-act="taste:open">${ic('Heart',13)} 我的偏好 · ${settings.taste07?'已开启':'未开启'}</button>
    ${isLook(o)&&o.style!==5?'<button class="txt" data-act="lookAdapt">自适应强度</button>':'<small>原片试色推荐</small>'}</div>` +
    `<div class="lookShelf">${lookShelf(o)}</div>` +
    (old
      ? `<div class="split legacy">旧版效果保留中<button class="txt" data-act="style:${o.style}">切换新版</button></div>`
      : '') +
    `<div class="split currentLook"><span>当前 · ${styles[o.style][0]}</span>${o.style ? '<button class="txt" data-act="style:0">移除风格</button>' : '<small>保留修图调整</small>'}</div>` +
    `<div ${o.style ? '' : 'hidden'}>${slider('power')}${isLook(o) ? lookControls(o) : ''}</div>` +
    `<p class="tip">${old ? '选择新版后可撤销。' : o.style === 5 ? '强度 100% 为纯黑白，降低强度可保留部分色彩。' : openFolder < 0 ? '点开文件夹查看预设，也可以盲选本地推荐或随机风格。' : '缩略图为满强度预览。移除风格会保留基础修图。'}</p>`
  )
}
function lookInfo() {
  modal(
    '调色与推荐',
    `<p>打开文件夹，点击照片预览添加风格。天气组调整色调和反差，不会生成雨雪或替换天空。</p>
 <p>推荐依据原片的场景、光线、颜色和人脸信息在本机计算。可在测评页更正场景。应用推荐会设置风格、强度、微反差及肤色保护，可一步撤销。</p>
 <p>风格盲选可比较本地推荐、随机风格或整个文件夹，也可比较单款强度。每组都有一张保留修图但未加风格的对照。</p>
 <p>微反差增强纹理，噪点多时建议调低。肤色保护按颜色减弱调色，也会影响相近的暖色物体。两项均随强度归零。</p>
 <p>预设采用原创 sRGB 三维查找表。hs、lk 和 cs 是经典风格的代号。</p>`,
  )
}
