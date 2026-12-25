const platform = window.photoPlatform || 'macOS'
const appleHost = ['macOS', 'iOS'].includes(platform)
const commandKey = appleHost ? '⌘' : 'Ctrl'
const $ = (s) => document.querySelector(s),
  $$ = (s) => [...document.querySelectorAll(s)],
  app = $('#app'),
  native = window.webkit?.messageHandlers?.bridge || (typeof portableBridge !== 'undefined' ? portableBridge : null)
if (native) document.body.className = 'native'
document.body.classList.add(platform)
const ic = (n, z = 18) =>
  `<svg width="${z}" height="${z}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[n]}</svg>`
const btn = (act, i, label, c = 'icon', z = 18) =>
  `<button data-act="${act}" title="${label}" aria-label="${label}" class="${c}">${ic(i, z)}</button>`
const esc = (s) =>
  String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
const nav = ['首页', '照片测评', '修图工作台', '风格选择', '导出照片', '我的收藏', '导出记录'],
  glyph = ['House', 'ScanLine', 'SlidersHorizontal', 'Layers', 'Share', 'Heart', 'History']
const lights = '<div class="lights"><i></i><i></i><i></i></div>'

const styles = palette.styles
const folders = palette.folders
const defaults = () => ({
  ...localDefaults(),
  ...zoneDefaults(),
  detailMode: 2,
  chroma: 0,
  protect: 50,
  pro: null,
  smart: null,
  smartMix: 75,
  denoise: 0,
  ev: 0,
  contrast: 0,
  high: 0,
  shadow: 0,
  temp: 0,
  sat: 0,
  sharp: 0,
  ...styleDefaults(),
})
const params = {
  skyDepth: ['天空层次', -100, 100],
  leafLight: ['植被明快度', -100, 100],
  backLight: ['背景明暗', -100, 100],
  faceLight: ['面部补光', -100, 100],
  faceTemp: ['肤色冷暖', -100, 100],
  faceSoft: ['保边柔肤', 0, 100],
  clarity: ['纹理增强', 0, 100],
  chroma: ['彩噪抑制', 0, 100],
  protect: ['纹理保护', 0, 100],
  localLight: ['局部明暗', -100, 100],
  localWarm: ['局部冷暖', -100, 100],
  radius: ['半径', 3, 100],
  feather: ['羽化', 0, 100],
  smartMix: ['优化强度', 0, 100],
  denoise: ['降噪', 0, 100],
  ev: ['曝光', -20, 20],
  contrast: ['对比度', -100, 100],
  high: ['高光', -100, 100],
  shadow: ['阴影', -100, 100],
  temp: ['色温', -100, 100],
  sat: ['饱和度', -100, 100],
  sharp: ['清晰度', 0, 100],
  power: ['风格强度', 0, 100],
  micro: ['微反差', 0, 100],
  quality: ['图片质量', 20, 100],
}
function entry(id, name, src, time, file) {
  return {
    id,
    name,
    src,
    time,
    file,
    fav: false,
    opts: defaults(),
    history: [],
    future: [],
    out: name + '_编辑',
    used: 0,
  }
}
let pics = [],
  p,
  page = 0,
  list = false,
  sort = 0,
  query = '',
  records = [],
  folded = {},
  dim = -1,
  zoom = 0,
  compare = false,
  cut = 50,
  dx = 0,
  dy = 0,
  drag,
  fmt = 'jpeg',
  size = 0,
  quality = 95,
  timer,
  drawKey = 0,
  base = null,
  im,
  raf = 0,
  settings = { film: true }
const msg = (s) => {
  clearTimeout(timer)
  $('#toast').textContent = s
  $('#toast').className = 'show'
  timer = setTimeout(() => ($('#toast').className = ''), 2500)
}
const like = (q = p, c = '') =>
  btn('like:' + q.id, 'Heart', q.fav ? '取消收藏' : '添加到收藏', 'icon ' + c + (q.fav ? ' liked' : ''), 17)
const active = (v) => (v ? 'on' : '')
const head = (t, r = '') => `<div class="split"><h2>${t}</h2>${r}</div>`
function render() {
  stopPainting()
  draft = null
  leaveArea()
  if (review) {
    compare = false
    review = null
  }
  original = false
  drag = null
  cancelAnimationFrame(raf)
  drawKey++
  base = null
  if (page == 0 || page > 4) home()
  else studio()
}
function go(n) {
  if (n === 0 || n > 4) query = ''
  if (n === 3) openFolder = -1
  if(n>=1&&n<=4&&firstVisit())finishWelcome()
  page = n
  marking = false
  dim = -1
  zoom = dx = dy = 0
  cut = 50
  compare = false
  render()
}
function choose(id, to = 1) {
  p = pics.find((q) => q.id == id) || p
  p.used = Date.now()
  p.time = stamp(p.used)
  persist()
  prefs()
  go(to)
}
function home() {
  let heroID = p.id
  const navItems = (a, b) =>
    nav
      .map((t, i) =>
        i < a || i > b
          ? ''
          : `<button class="${active(i == page)}" data-act="go:${i}">${ic(glyph[i], 18)}${t}${i == 5 ? `<b>${pics.filter((q) => q.fav).length}</b>` : ''}</button>`,
      )
      .join('')
  app.innerHTML = `<aside>${lights}<div class="brand row">${logo}无限相册</div>
 <div class="navlabel">工作区</div><nav>${navItems(0, 4)}</nav><div class="line"></div><div class="navlabel">资料库</div><nav>${navItems(5, 6)}</nav>
 <div class="bottom"><button class="guideSidebar" data-act="guide:start">${ic('CircleHelp')}使用指南</button><button data-act="study:start">${ic('Columns2')}偏好盲选</button><button data-act="keys">${ic('Keyboard')}快捷键</button><button data-act="settings">${ic('Settings')}设置</button><div class="status row"><i></i>本地处理 · 离线可用</div></div></aside>
 <main class="home"><div class="wrap"><div class="homeHeader row"><h1 class="fill">${nav[page]}</h1>
 <label class="search row">${ic('Search', 16)}<input type="search" id="search" placeholder="搜索照片" aria-label="搜索照片" value="${esc(query)}"></label>
 <button class="second batchEntry" data-act="batch:open">${ic("Layers",16)}批量处理</button>
 <button class="main" data-act="import">${ic('Plus', 18)}导入照片<span class="key">${commandKey} O</span></button></div>
 ${page === 0 ? firstVisit() ? welcomeHero() : `<section class="hero"><img src="${p.src}" alt=""><div class="row">${ic('History', 16)}当前照片</div><h2 class="ellipsis">${esc(p.name)}</h2><p class="ellipsis" id="heroMeta">${esc(p.file)}</p><button data-act="go:2">继续编辑 ${ic('ArrowRight', 17)}</button></section>` : ''}
 <div class="galleryHead row"><h2 class="fill" id="count"></h2><button class="manage09" data-act="library:manage">${ic('Trash2',15)}整理<span>照片</span></button><button class="sort" data-act="sort">${ic('ArrowUpDown', 15)}${['最近优先', '名称排序', '最早优先'][sort]}</button><div class="modes row">${btn('grid', 'LayoutGrid', '网格视图', list ? '' : 'sel', 16)}${btn('list', 'List', '列表视图', list ? 'sel' : '', 16)}</div></div>
 <div class="gallery ${list ? 'list' : ''}"></div></div></main>`
  let h = $('.hero img')
  if (h) {
    let update = () => {
      if(!$('#heroMeta'))return
      if (!h.isConnected) return
      $('#heroMeta').textContent =
        p.file + '　 · 　' + p.meta.width + ' × ' + p.meta.height + '　 · 　' + p.time
    }
    h.onload = update
    if (h.complete) update()
  }
  gallery()
  if (heroID === originalID) h && (h.src = originalSrc)
  else if (h)
    rpc('original', { id: heroID })
      .then((src) => {
        if (h.isConnected) h.src = src
      })
      .catch(() => {})
}
function gallery() {
  let ar = page == 6 ? [...records] : pics.filter((q) => page != 5 || q.fav).sort((a, b) => b.used - a.used)
  ar = ar.filter((q) => (q.name + q.file).toLowerCase().includes(query.toLowerCase()))
  if (sort == 1) ar.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'))
  if (sort == 2) ar.reverse()
  $('#count').innerHTML =
    (query ? '搜索结果' : page == 0 ? '最近打开' : page == 5 ? '收藏的照片' : '最近导出') +
    `<span>${ar.length}</span>`
  if ($('.hero')) $('.hero').style.display = query ? 'none' : 'flex'
  $('.gallery').innerHTML =
    ar
      .map(
        (q) =>
          `<article class="card"><button class="tile" data-act="open:${q.id}" title="${page == 6 ? '查看源照片' : '进入照片测评'}"><div class="pic"><img alt="" class="cover" loading="lazy" src="${q.src}"></div><div class="info"><b class="ellipsis">${esc(q.name)}</b><small>${q.time}${page == 6 ? ' · 查看源照片' : ''}</small></div></button>${page == 6 ? '' : like(q, 'fav')+(q.sample?'':btn('library:single-'+q.id,'Trash2','移到最近删除','remove09',15))}</article>`,
      )
      .join('') ||
    `<div class="empty">${ic(page == 6 ? 'FileDown' : 'Images', 32)}<p>${query ? '找不到匹配的照片' : page == 5 ? '点按照片上的心形即可收藏' : '还没有导出照片'}</p><button class="second" data-act="go:0">返回首页</button></div>`
}
function studio() {
  app.innerHTML = `<div class="work"><header><div class="row">${lights}${btn('go:0', 'ChevronLeft', '返回首页')}<h2>${nav[page]}</h2></div>
 <div class="mid dim">${ic('Image', 16)}<span class="ellipsis">${esc(p.file)}</span></div>
 <div class="row">${p.sample?'':btn('library:single-'+p.id,'Trash2','移到最近删除')}${like()}<div class="sep"></div>${btn('undo', 'Undo2', '撤销 ' + commandKey + ' Z') + btn('redo', 'Redo2', '重做 Shift ' + commandKey + ' Z')}${page == 4 ? '' : `<button class="main" data-act="go:4">${ic('Share', 16)}导出</button>`}</div></header>
 <div class="rail col">${['首页', '测评', '修图', '风格', '导出'].map((name, i) => `${i === 1 ? '<div class="line"></div>' : ''}<button class="${active(i == page)}" title="${nav[i]}" data-act="go:${i}">${ic(glyph[i], 21)}${name}</button>`).join('')}<div style="flex:1"></div>${btn('keys', 'Keyboard', '快捷键') + btn('settings', 'Settings', '设置')}</div>
 <section class="studio"><div class="tools split"><div class="row" style="gap:3px">${btn('out', 'ZoomOut', '缩小')}<button data-act="fit" class="pct">适应</button>${btn('in', 'ZoomIn', '放大') + btn('fit', 'Maximize2', '适应窗口')}</div><div class="row" style="gap:4px">
 ${page === 1 ? `<small>原图测评</small>` : `<button data-act="compare">${ic('Columns2', 16)}前后对比</button><button data-act="pixelView" title="查看原尺寸细节，再点适应窗口">100%</button><div class="sep"></div><button data-act="original" title="按住空格键查看原图">${ic('Eye', 16)}看原图</button>`}</div></div>
 <div class="stage"><div class="photo"><canvas id="canvas"></canvas><canvas id="detailTile" style="display:none"></canvas><div id="overlay"></div></div></div>
 <div class="tools split"><button class="mono" id="meta" data-act="metadata" title="查看照片与拍摄信息"></button><small class="row">${ic('ShieldCheck', 15)}保留原图</small></div>
 ${settings.film ? `<div class="film row">${pics.map((q) => `<button class="${q === p ? 'active' : ''}" data-act="switch:${q.id}" title="${esc(q.name)}"><img alt="${esc(q.name)}" src="${q.src}" class="cover"></button>`).join('')}</div>` : ''}</section>
 <section class="inspector"></section></div>`
  $('.film .active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  let d = drawKey
  im = new Image()
  $('.stage').setAttribute('aria-busy','true')
  im.onload = () => {
    if (d != drawKey) return
    $('.stage').removeAttribute('aria-busy')
    p.w = im.naturalWidth
    p.h = im.naturalHeight
    $('#meta').innerHTML =
      ic('Info', 15) + p.w + ' × ' + p.h + ' px　 · 　' + esc(p.meta.format.toUpperCase())
    let ratio = Math.min(1, (innerWidth<900 ? 1440 : 1920) / Math.max(p.w, p.h)),
      c = $('#canvas')
    c.width = Math.max(1, Math.round(p.w * ratio))
    c.height = Math.max(1, Math.round(p.h * ratio))
    let ctx = c.getContext('2d', { willReadFrequently: true })
    ctx.drawImage(im, 0, 0, c.width, c.height)
    base = ctx.getImageData(0, 0, c.width, c.height)
    resize()
    panel()
    paint()
    overlay()
  }
  const q = p,
    image = im
  restoreMap(q).then(() => {
    if (d === drawKey) showOriginal(q, image, d)
  })
  if ([1, 2, 3].includes(page)) measurePhoto(p)
}
function resize() {
  let stage = $('.stage')
  if (!stage || !base) return
  const factor = Math.min(
      (stage.clientWidth - (innerWidth <= 1140 ? 28 : 52)) / p.w,
      (stage.clientHeight - 24) / p.h,
    ),
    k = zoom || factor
  p.fit = factor
  queueDetail()
  $('.pct').textContent = Math.round(k * 100) + '%'
  let mx = Math.max(0, (p.w * k - stage.clientWidth) / 2),
    my = Math.max(0, (p.h * k - stage.clientHeight) / 2)
  dx = Math.min(mx, Math.max(-mx, dx))
  dy = Math.min(my, Math.max(-my, dy))
  $('.photo').style.cssText =
    `width:${p.w * k}px;height:${p.h * k}px;transform:translate(${dx}px,${dy}px);cursor:${marking ? 'crosshair' : mx || my ? 'grab' : 'default'}`
}
window.addEventListener('resize', resize)
const sections = [
  ['光线', 'SunMedium', 'ev', 'contrast', 'high', 'shadow'],
  ['色彩', 'Palette', 'temp', 'sat'],
  ['细节', 'Focus', 'denoise', 'sharp'],
]
function slider(k) {
  let [l, min, max] = params[k],
    v = k == 'quality' ? quality : (p.opts[k] ?? defaults()[k])
  return `<div class="sl"><label class="split">${l}<output id="val-${k}" role="button" tabindex="0" title="精确输入" aria-label="设置${l}" data-act="precise:${k}"></output></label><input type="range" aria-label="${l}" title="双击重置" data-key="${k}" min="${min}" max="${max}" value="${v}"></div>`
}
function tint(el) {
  let k = el.dataset.key,
    v = +el.value,
    a = ((v - el.min) / (el.max - el.min)) * 100,
    mid = +el.min < 0 ? 50 : 0
  el.style.background =
    k == 'temp'
      ? 'linear-gradient(90deg,#759ffd,#abacae,#ffbf66)'
      : `linear-gradient(90deg,#48484d ${Math.min(a, mid)}%,var(--a) ${Math.min(a, mid)}% ${Math.max(a, mid)}%,#48484d ${Math.max(a, mid)}%)`
  $('#val-' + k).textContent =
    (v > 0 && el.min < 0 ? '+' : '') +
    (k == 'ev' ? (v / 10).toFixed(1) + ' EV' : v + (['power', 'quality', 'smartMix'].includes(k) ? '%' : ''))
}

function panel() {
  let html,
    action,
    label,
    icon,
    old = $('.scroll')?.scrollTop || 0
  if (review) {
    $('.inspector').innerHTML =
      `<div class="scroll">${reviewPanel()}</div><div class="foot reviewFoot"><button class="second" data-act="backEdit">${review.busy ? '取消复测' : '返回调整'}</button>${review.file ? `<button class="main" data-act="${page === 4 ? 'save' : 'go:4'}">${page === 4 ? '保存成片' : '导出设置'} ${ic('ArrowRight', 15)}</button>` : ''}</div>`
    $('.scroll').scrollTop = old
    buttons()
    return
  }
  if (page === 1) {
    html = assessment()
    action = 'go:2'
    label = '进入修图工作台'
    icon = 'ArrowRight'
  }
  if (page === 2) {
    html =
      head(
        '基础调整',
        `<div class="row subjectTools">${p.box && !marking ? btn('unmark', 'X', '恢复自动主体', 'icon', 14) : ''}<button data-act="mark" class="rulesBtn ${active(marking === true || p.box)}">${ic('Focus', 14)}${marking === true ? '取消点选' : p.box ? '改选主体' : '点选主体'}</button>${btn('reset', 'RotateCcw', '重置智能优化与手动调整', 'icon', 16)}</div>`,
      ) +
      sceneRow() +
      proPanel() +
      smartPanel() +
      zonePanel() +
      areaPanel() +
      '<canvas id="hist" aria-label="RGB 直方图"></canvas>' +
      sections
        .map(
          ([l, i, ...keys], j) =>
            `<div class="line"></div><button class="fold" data-act="fold:${j}"><span class="row">${ic(i, 16)}${l}</span>${ic(folded[j] ? 'ChevronRight' : 'ChevronDown', 15)}</button>${folded[j] ? '' : j === 2 ? detailPanel() : keys.map(slider).join('')}`,
        )
        .join('')
    action = 'go:3'
    label = '选择风格'
    icon = 'Layers'
  }
  if (page === 3) {
    html = stylePanel()
    action = 'go:4'
    label = '前往导出'
    icon = 'ArrowRight'
  }
  if (page === 4) {
    let [w, h] = target()
    html =
      head('导出设置') +
      '<button class="second batchEntry" data-act="batch:open">批量处理 · 同步到其他照片</button>' +
      `<label class="field">文件名称<input id="filename" value="${esc(p.out)}"></label>
 <label class="field">文件格式<select id="format"><option value="jpeg">JPEG  ·  适合分享</option><option value="png">PNG  ·  无损</option></select></label>
 ${fmt == 'jpeg' ? slider('quality') : ''}
 <label class="field">输出尺寸<select id="size"><option value="0">原始尺寸</option><option value="2048">长边最多 2048 px</option><option value="1280">长边最多 1280 px</option><option value="800">长边最多 800 px</option></select></label>
 <div class="line"></div><h3>成片信息</h3><div class="summary" style="margin-top:9px">
 <div class="split"><span>分辨率</span>${w} × ${h} px</div><div class="split"><span>风格</span>${lookSummary(p.opts)}</div>
 <div class="split"><span>色彩空间</span>sRGB</div><div class="split"><span>位置及拍摄信息</span>移除</div></div>
 <div class="advice"><h3 class="row">${ic('ShieldCheck', 17)}另存副本</h3><p class="copy">${native ? '下一步选择保存位置。' : '使用浏览器下载设置保存。'}原始照片保持不变。</p></div>`
    action = 'save'
    label = fmt == 'jpeg' ? '导出 JPEG' : '导出 PNG'
    icon = 'Download'
  }
  $('.inspector').innerHTML =
    `<div class="scroll">${html}</div><div class="foot ${page === 1 ? '' : 'withReview'}">${page === 1 ? '' : `<button class="second" data-act="review" title="按导出设置复测成片">${ic('ScanLine', 16)}成片复测</button>`}<button class="main" data-act="${action}">${label} ${ic(icon, 16)}</button></div>`
  $('.scroll').scrollTop = old
  if (page == 4) {
    $('#size').value = size
    $('#format').value = fmt
  }
  if (page == 3) {
    $('[data-key=power]').disabled = !p.opts.style
    thumbs()
  }
  $$('[data-key]').forEach(tint)
  buttons()
}
function buttons() {
  if (!$('[data-act=undo]')) return
  $('[data-act=undo]').disabled = !p.history.length
  $('[data-act=redo]').disabled = !p.future.length
}

function adjust(src, o, geo) {
  const modern = o.detailMode === 2
  const refined = modern ? filtered(src, o, geo) : src
  const input = proPixels(regionPixels(localPixels(smartPixels(refined, o, geo), o, geo), o, geo, src),o)
  if (modern && o.sharp) o = { ...o, sharp: 0 }
  if (isLook(o)) {
    const hand = o.ev || o.contrast || o.high || o.shadow || o.temp || o.sat || o.sharp
    return colorPixels(hand ? manualAdjust(input, { ...o, style: 0 }) : input, o)
  }
  if (!o.ev && !o.contrast && !o.high && !o.shadow && !o.temp && !o.sat && !o.sharp && !(o.style && o.power))
    return input
  return manualAdjust(input, o)
}
function manualAdjust(src, o) {
  const { data: d, width: w, height: h } = src,
    dst = new ImageData(w, h),
    t = dst.data
  const e = 2 ** (o.ev / 10),
    c = 1 + o.contrast / 120,
    s = 1 + o.sat / 100,
    a = o.temp * 0.45,
    k = o.sharp / 55,
    m = o.power / 100,
    j = o.style
  for (let i = 0; i < d.length; i += 4) {
    let r = d[i],
      g = d[i + 1],
      b = d[i + 2],
      l = r * 0.21 + g * 0.72 + b * 0.07,
      x = l / 255
    let bump = (o.shadow * (1 - x) * (1 - x) + o.high * x * x) * 0.9
    if (k && i >= 4 * w && i < d.length - 4 * w && i % (w * 4) > 0 && i % (w * 4) < (w - 1) * 4)
      bump += k * (g - (d[i + 5] + d[i - 3] + d[i + 1 + w * 4] + d[i + 1 - w * 4]) / 4)
    let light = (l * e - 128) * c + 128 + bump
    r = light + (r - l) * s * c * e + a
    g = light + (g - l) * s * c * e
    b = light + (b - l) * s * c * e - a
    if (j === 1) {
      r += m * (14 - r * 0.055 + (r - light) * 0.14)
      g += m * (13 - g * 0.048 + (g - light) * 0.13)
      b += m * (9 - b * 0.045 + (b - light) * 0.09)
    }
    if (j === 2) {
      r += m * (0.26 * r - 20 + (r - light) * 0.18)
      g += m * (0.24 * g - 29)
      b += m * (0.12 * b - 21 - (r - b) * 0.13)
    }
    if (j === 3) {
      r += m * (0.12 * r - 26)
      g += m * (0.12 * g - 9)
      b += m * (0.16 * b + 4 + (b - light) * 0.12)
    }
    if (j === 4) {
      r += m * (39 - r * 0.065)
      g += m * (21 - g * 0.08)
      b += m * (9 - b * 0.22)
    }
    if (j === 5) {
      const gray = (r * 0.32 + g * 0.55 + b * 0.13 - 125) * 1.24 + 127
      r += m * (gray - r)
      g += m * (gray - g)
      b += m * (gray - b)
    }
    t[i] = r
    t[i + 1] = g
    t[i + 2] = b
    t[i + 3] = d[i + 3]
  }
  return dst
}
function thumbs() {
  $$('[data-thumb]').forEach((c) => {
    let ctx = c.getContext('2d'),
      f = Math.max(c.width / p.w, c.height / p.h)
    ctx.drawImage(im, (c.width - p.w * f) / 2, (c.height - p.h * f) / 2, p.w * f, p.h * f)
    ctx.putImageData(
      adjust(
        ctx.getImageData(0, 0, c.width, c.height),
        { ...p.opts, style: +c.dataset.thumb, styleRev: 1, power: 100 },
        { x: (p.w * f - c.width) / 2, y: (p.h * f - c.height) / 2, w: p.w * f, h: p.h * f },
      ),
      0,
      0,
    )
  })
}
function hist(img) {
  let c = $('#hist')
  if (!c) return
  c.width = 510
  c.height = 145
  let ctx = c.getContext('2d'),
    data = img.data
  ctx.globalCompositeOperation = 'screen'
  ;['#ff6a67', '#53ca91', '#639aff'].forEach((v, j) => {
    let a = new Array(128).fill(0)
    for (let i = j; i < data.length; i += 44) a[data[i] >> 1]++
    let max = Math.max(...a.slice(2, 125)) || 1
    ctx.fillStyle = v + '87'
    ctx.strokeStyle = v
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.moveTo(0, 145)
    a.forEach((y, i) => ctx.lineTo(4 * i, 145 - Math.min(141, 132 * Math.pow(y / max, 0.63))))
    ctx.lineTo(510, 145)
    ctx.fill()
    ctx.stroke()
  })
}
function paint() {
  if (!base) return
  drawArea()
  renderDetail()
  if (review?.preview) {
    const ctx = $('#canvas').getContext('2d')
    ctx.clearRect(0, 0, base.width, base.height)
    ctx.drawImage(review.preview, 0, 0, base.width, base.height)
    return
  }
  let dst = page == 1 ? base : adjust(base, p.opts)
  $('#canvas').getContext('2d').putImageData(dst, 0, 0)
  hist(dst)
}
let original = false
function overlay() {
  if (!$('#overlay')) return
  const inspect = $('.inspect')
  if (inspect) inspect.innerHTML = ic(zoom ? 'Maximize2' : 'ZoomIn', 14) + (zoom ? '适应窗口' : '100% 检查')
  const pixel = $('[data-act=pixelView]')
  if (pixel) pixel.classList.toggle('on', zoom === 1)
  let sel = $('[data-act=compare]')
  if (sel) sel.classList.toggle('on', compare)
  let inside = ''
  if (page === 1 && zoom && base && (p.w > base.width || p.h > base.height))
    inside = '<img class="detailOriginal" src="' + originalSrc + '" alt="">'
  if (page == 1 && dim >= 0 && regionFor(dim)) {
    let [x, y, w, h] = regionFor(dim).map((v) => 100 * v)
    inside += `<div class="mask"><div class="call" style="left:${x}%;top:${y}%;width:${w}%;height:${h}%"><span>${dims[dim]}</span></div></div>`
  } else if (page != 1 && (original || compare || marking==='wb'))
    inside = `<img src="${originalSrc}" style="position:absolute;inset:0;width:100%;height:100%;clip-path:inset(0 ${original || marking==='wb' ? 0 : 100 - cut}% 0 0);pointer-events:none" alt=""><span class="tag" style="left:12px">原图</span>${original || marking==='wb' ? '' : `<span class="tag" style="right:12px">${review?.file ? '成片' : '调整后'}</span><div class="divider" style="left:${cut}%"><b>${ic('ChevronsLeftRight', 19)}</b></div>`}`
  $('#overlay').innerHTML = inside
  drawArea()
}
function remember(old = { ...p.opts }) {
  p.history.push(old)
  if (p.history.length > 80) p.history.shift()
  p.future = []
  buttons()
}
function change(v) {
  remember()
  Object.assign(p.opts, v)
  persist()
  panel()
  paint()
}
function undo(redo = false) {
  let from = redo ? p.future : p.history,
    to = redo ? p.history : p.future
  if (from.length) {
    if (review) stopReview()
    to.push({ ...p.opts })
    p.opts = from.pop()
    persist()
    panel()
    paint()
  }
}
function modal(title, body) {
  let el = $('#dialog')
  el.innerHTML = head(title, btn('close', 'X', '关闭')) + '<section>' + body + '</section>'
  if (!el.open) el.showModal()
}
function settingsDlg() {
  modal(
    '设置',
    `<button class="guideSettings" data-act="guide:start">${logo}<span>无限相册 <small>1.0</small></span>使用指南 ${ic('ChevronRight',15)}</button><div class="summary filmSetting"><div class="split">底部照片栏<button class="second" data-act="film">${settings.film ? '显示中' : '已隐藏'}</button></div></div>
 ${platform==='macOS'?manageButton('archive','完整备份图库'):''}<div class="setting09">${manageButton('bin','最近删除 · '+bin09.length)}${manageButton('transfer','迁移个人预设')}${manageButton('backup','备份编辑记录')}${backup09?manageButton('recover','恢复编辑记录'):''}</div><p class="tip">${backup09?'本机编辑备份 · '+stamp(backup09):'编辑备份不包含原片，请另存完整图库。'}</p>
 <button class="txt tasteBar" data-act="taste:open">我的风格偏好</button>
 <div class="line"></div><h3>无限相册 · ${platform} 1.0.1</h3>
 <p class="copy">本机导入 ${pics.filter((q) => !q.sample).length} 张，内置样片 ${pics.filter((q) => q.sample).length} 张。原片按内容去重并保留原始格式。收藏、调整与撤销记录自动保存在本机。</p>
 <button data-act="reveal" class="second" style="margin-top:14px">${ic('FolderOpen', 16)}打开照片库目录</button>
 <p class="copy">${platform === 'macOS' ? '备份时请退出应用，复制整个 Library 文件夹。不要单独移动库内原片。' : '照片库只保存在本机，各设备独立。卸载应用或清除数据可能丢失编辑记录，请保留原片并另存成片。'}</p>
 <p class="tip">清晰度复核只保存在本机，重新选择主体将清除旧复核。色彩风格为原创模拟预设。</p><button class="txt" data-act="credits">样片与图标来源 ${ic('ChevronRight', 14)}</button>`,
  )
}
function keys() {
  modal(
    '键盘快捷键',
    `<div class="summary">${[
      ['移到最近删除', 'Delete / ⌫'],
      ['导入照片', '⌘ O'],
      ['跳转到五个页面', '1 – 5'],
      ['上一张 / 下一张', '← / →'],
      ['按住查看原图', '空格'],
      ['前后对比', 'C'],
      ['收藏照片', 'F'],
      ['撤销 / 重做', '⌘ Z / ⇧ ⌘ Z'],
      ['打开导出设置', '⌘ E'],
      ['返回首页', 'Esc'],
    ]
      .map(([l, k]) => `<div class="split">${l}<kbd>${k.replaceAll('⌘', commandKey).replaceAll('⇧', 'Shift')}</kbd></div>`)
      .join('')}</div>`,
  )
}
function action(act) {
  let [a, b] = act.split(':'),
    i = +b
  if(organizing09)return
  if(a==='precise')return number09(b)
  if(a==='library')return libraryAction09(b)
  if(manager09 && $('#dialog').open && a!=='close')return
  if (a==='batch')return batchAction(b)
  if (batch08?.running || (batch08 && a!=='close'))return
  if(marking==='wb' && a!=='pro'){marking=false;overlay();resize()}
  if(a==='guide')return guideAction(b)
  if (a==='pro')return proAction(b)
  if (a === 'cancelSave' && pending?.rendering) pending.cancelled = true
  if (a == 'go') go(i)
  if (a == 'open') choose(b, page == 6 ? 2 : 1)
  if (a == 'switch') choose(b, page)
  if (a == 'import') {
    if (native && platform==='macOS') native.postMessage('open')
    else $('#file').click()
  }
  if (a == 'like') {
    let q = pics.find((z) => z.id == b)
    q.fav = !q.fav
    persist(q)
    if ($('.gallery')) {
      let sc = $('.home').scrollTop
      home()
      $('.home').scrollTop = sc
    } else $('header .icon[data-act^=like]').outerHTML = like()
  }
  if (a == 'grid' || a == 'list' || a == 'sort') {
    if (a == 'sort') sort = (sort + 1) % 3
    else list = a == 'list'
    prefs()
    home()
  }
  if (a === 'study') {
    studyAction(b)
    return
  }
  if (a == 'keys') keys()
  if (a === 'taste') {
    if(b==='toggle'){
      settings.taste07=!settings.taste07
      prefs()
      if(page===3 && !review && base)panel()
    }
    tasteDialog()
  }
  if (a == 'settings') settingsDlg()
  if (a == 'film') {
    settings.film = !settings.film
    prefs()
    render()
    settingsDlg()
  }
  if (a == 'credits')
    modal(
      '样片与图标来源',
      '<p class="copy">内置样片来自 Unsplash，中文标题仅用于整理。图标来自 Lucide。</p>' +
        sampleInfo
          .map(
            (x) =>
              `<p class="copy"><a target="_blank" rel="noopener" href="${esc(x.source)}">${esc(x.title)} ↗</a></p>`,
          )
          .join(''),
    )
  if (a == 'reveal' && platform==='macOS') native.postMessage('reveal')
  if (a == 'metadata') metadata()
  if (a === 'rubric' && p?.report) rubric()
  if (a === 'appearance' && (p?.report || review?.before)) appearanceInfo()
  if (a == 'close') $('#dialog').close()
  if (!base) return
  if (a === 'zone') zoneAction(b)
  if (a === 'area') {zoneMask=''; areaAction(b)}
  if (a === 'pixelView') {
    if (zoom === 1) action('fit')
    else {
      const [x, y, w, h] = p.opts.smart?.box || p.report?.box || [0, 0, 1, 1]
      zoomAt(x + w / 2, y + h / 2)
    }
  }
  if (a == 'fit') {
    zoom = dx = dy = 0
    resize()
    overlay()
  }
  if (a == 'in' || a == 'out') {
    zoom = Math.max(0.05, Math.min(6, (zoom || p.fit) * (a == 'in' ? 1.25 : 0.8)))
    resize()
    overlay()
  }
  if (a == 'retry') measurePhoto(p, true)
  if (a == 'mark') {
    showArea = false
    marking = marking !== true
    if (marking && compare) {
      compare = false
      overlay()
    }
    panel()
    resize()
    if (page === 2) paint()
    if (marking) msg('请在照片上点选主体中心')
  }
  if (a == 'unmark') pickSubject(null)
  if (a === 'verdict' && ['clear', 'soft', 'reset'].includes(b)) {
    p.verdict = b === 'reset' ? null : b
    dim = 0
    persist()
    panel()
    overlay()
    msg(p.verdict ? '复核已保存到本机' : '已恢复系统判断')
  }
  if (a === 'inspect' && p.report) {
    if (zoom) {
      action('fit')
      return
    }
    let target = dim < 0 ? facts(p).pick : dim
    const [x, y, w, h] = regionFor(target) || [0, 0, 1, 1]
    zoomAt(x + w / 2, y + h / 2)
  }
  if (a == 'dim') {
    if (zoom) action('fit')
    const fromKeyboard = document.activeElement?.classList.contains('axis')
    dim = dim === i ? -1 : i
    panel()
    if (fromKeyboard) $('.axis' + i)?.focus({ preventScroll: true })
    overlay()
  }
  if (a === 'kernel' && i !== p.opts.detailMode) change({ detailMode: i })
  if (a == 'fold') {
    folded[i] = !folded[i]
    panel()
    hist(adjust(base, p.opts))
  }
  if (a == 'reset') {
    change({ ...defaults(), ...keepStyle(p.opts) })
    msg('已重置智能优化与手动调整')
  }
  if (a == 'auto') automatic()
  if (a === 'part') toggleSmartPart(b)
  if (a === 'smartInfo') smartInfo()
  if (a === 'removeSmart' && p.opts.smart) change({ smart: null, smartMix: 75 })
  if (a === 'guard') change({ skinGuard: !p.opts.skinGuard })
  if (a === 'lookFolder') browseFolder(i)
  if (a === 'style') selectLook(i)
  if (a === 'lookAdapt') adaptSelected()
  if (a === 'lookInfo') lookInfo()
  if (a === 'lookStart') startLooks(i)
  if (a === 'lookZoom') zoomLook(i)
  if (a === 'lookVote') voteLook(b)
  if (a === 'lookUse') useLook()
  if (a === 'lookReturn') backToLineup()
  if (a === 'lookStats' || a === 'lookConfirm') lookStats(a === 'lookConfirm')
  if (a === 'lookClear') {
    delete settings.lookVotes055
    refreshLook()
    if (lookRound?.answered && $('#lookAnswer span')) $('#lookAnswer span').textContent = '记录已清空 · 当前修图未改变'
    prefs()
    lookStats()
  }
  if (a === 'lookApply' && suggestLook(p)) applyLook(suggestLook(p).opts)
  if (a == 'compare') {
    if (showArea) {
      showArea = false
      panel()
      hist(adjust(base, p.opts))
    }
    compare = !compare
    overlay()
  }
  if (a == 'undo' || a == 'redo') undo(a == 'redo')
  if (a === 'review') reviewOutput()
  if (a === 'backEdit') stopReview()
  if (a === 'metric' && review?.file && dims[i]) {
    const focus = document.activeElement?.classList.contains('deltaRow')
    review.selected = i
    panel()
    if (focus) $('[data-act="metric:' + i + '"]').focus({ preventScroll: true })
  }
  if (a == 'save') save()
}
document.addEventListener('click', (e) => {
  let b = e.target.closest('[data-act]')
  if (b) action(b.dataset.act)
  else if (!organizing09 && !batch08?.running && e.target === $('#dialog') && e.target.getBoundingClientRect().top > e.clientY) e.target.close()
})
document.addEventListener('pointerdown', (e) => {
  let t = e.target
  if (t.closest('[data-act=original]')) {
    original = true
    overlay()
    return
  }
  if (marking && t.closest('.photo')) {
    let r = $('.photo').getBoundingClientRect()
    if(marking==='wb')return sampleNeutral((e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height)
    if (marking === 'portrait') {
      const box=[bound((e.clientX-r.left)/r.width-.13,0,.74),bound((e.clientY-r.top)/r.height-.13,0,.74),.26,.26]
      p.scene='人像'
      if(p.opts.regions){
        remember()
        p.opts.regions={...p.opts.regions,face:true,box:box.slice()}
      }
      pickSubject(box)
      return
    }
    if (typeof marking === 'string') {
      if (marking !== 'busy')
        selectArea(
          bound((e.clientX - r.left) / r.width, 0, 0.999999),
          bound((e.clientY - r.top) / r.height, 0, 0.999999),
        )
      return
    }
    pickSubject([
      bound((e.clientX - r.left) / r.width - 0.13, 0, 0.74),
      bound((e.clientY - r.top) / r.height - 0.13, 0, 0.74),
      0.26,
      0.26,
    ])
    return
  }
  if (t.closest('.divider')) drag = { divider: true }
  else if (t.closest('.photo') && zoom) drag = { x: e.clientX - dx, y: e.clientY - dy }
  if (drag) e.preventDefault()
})
document.addEventListener('pointermove', (e) => {
  if (!drag || !base) return
  if (drag.divider) {
    let rect = $('.photo').getBoundingClientRect()
    cut = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100))
    if (!$('.divider')) {
      drag = null
      return
    }
    $('.divider').style.left = cut + '%'
    $('#overlay img').style.clipPath = 'inset(0 ' + (100 - cut) + '% 0 0)'
  } else {
    dx = e.clientX - drag.x
    dy = e.clientY - drag.y
    resize()
  }
})
function release() {
  drag = null
  if (original) {
    original = false
    overlay()
  }
}
window.addEventListener('pointerup', release)
window.addEventListener('blur', release)
window.addEventListener('pointercancel', release)
let sliding = null
document.addEventListener('input', (e) => {
  let t = e.target,
    k = t.dataset.key
  if (t.id == 'search') {
    query = t.value
    gallery()
  }
  if (t.id == 'filename') {
    p.out = t.value
    persist()
  }
  if (k) {
    if (k == 'quality') {
      quality = +t.value
      prefs()
    } else {
      if (sliding !== t) remember()
      if (showArea && ['localLight', 'localWarm'].includes(k)) {
        showArea = false
        const button = $('[data-act="area:mask"]')
        button?.classList.remove('on')
        button?.setAttribute('aria-pressed', 'false')
      }
      if(zoneKeys.includes(k)){
        zoneMask=''
        if(!p.opts.regions)p.opts.regions=lightProfile(p,base)?.plan.regions
      }
      sliding = t
      p.opts[k] = +t.value
      persist()
      schedule()
    }
    tint(t)
  }
})
document.addEventListener('change', (e) => {
  sliding = null
  let t = e.target
  if(zoneKeys.includes(t.dataset.key)) updateZone()
  if (['micro', 'power'].includes(t.dataset.key)) refreshLook()
  if (t.dataset.key === 'micro' && page === 3 && !review && base) thumbs()
  if (t.id == 'format') {
    fmt = t.value
    prefs()
    panel()
  }
  if (t.id == 'size') {
    size = +t.value
    prefs()
    panel()
  }
  if (t.id == 'file') {
    loadFiles(t.files)
    t.value = ''
  }
})
function zoomAt(x, y) {
  zoom = 1
  dx = (0.5 - x) * p.w
  dy = (0.5 - y) * p.h
  resize()
  overlay()
}
document.addEventListener('dblclick', (e) => {
  let k = e.target.dataset.key
  if (k) {
    if (k == 'quality') {
      quality = 95
      prefs()
      panel()
    } else change({ [k]: defaults()[k] })
  }
  if (e.target.closest('.photo') && !e.target.closest('.divider')) {
    if (zoom) {
      action('fit')
      return
    }
    let rect = $('.photo').getBoundingClientRect()
    zoomAt((e.clientX - rect.left) / rect.width, (e.clientY - rect.top) / rect.height)
  }
})
document.addEventListener('keydown', (e) => {
  if ($('#dialog').open) return
  const k = e.key.toLowerCase(),
    mod = e.metaKey || e.ctrlKey
  if (mod && k == 'o') {
    e.preventDefault()
    action('import')
    return
  }
  if (e.target.matches('input,select')) {
    if (k == 'escape') e.target.blur()
    return
  }
  if(!mod && (k==='delete'||k==='backspace') && page>=1 && page<=4 && !p.sample && !review){
    e.preventDefault()
    return libraryAction09('single-'+p.id)
  }
  if (mod) {
    if (k == 'e') {
      e.preventDefault()
      go(4)
    }
    if (k == 'z' && base && page != 1) {
      e.preventDefault()
      undo(e.shiftKey)
    }
    return
  }
  if (k == 'escape') {
    if (review) {
      stopReview()
      return
    }
    if (marking) {
      marking = false
      overlay()
      panel()
      if (page === 2) paint()
      resize()
    } else go(0)
  }
  if (/^[1-5]$/.test(k)) go(+k - 1)
  if (k == 'f') action('like:' + p.id)
  if (!base) return
  if (k == 'c' && page != 1) action('compare')
  if (k == ' ' && !e.target.matches('button')) {
    e.preventDefault()
    if (!original) {
      original = true
      overlay()
    }
  }
  if (k == 'arrowright' || k == 'arrowleft')
    choose(pics[(pics.indexOf(p) + (k == 'arrowright' ? 1 : -1) + pics.length) % pics.length].id, page)
})
window.addEventListener('keyup', (e) => {
  if (e.key == ' ') release()
})

document.addEventListener('dragover', (e) => {
  e.preventDefault()
  $('#drop').className = 'show'
})
document.addEventListener('dragleave', (e) => {
  if (!e.relatedTarget) $('#drop').className = ''
})
document.addEventListener('drop', (e) => {
  e.preventDefault()
  $('#drop').className = ''
  if(!$('#dialog').open&&!organizing09)loadFiles(e.dataTransfer.files)
})
function target() {return outputSize(p.w,p.h,size)}
function outputSize(width,height,edge){
  let f=edge?Math.min(1,edge/Math.max(width,height)):1
  return [Math.max(1, Math.round(width*f)), Math.max(1, Math.round(height*f))]
}
let pending
async function save() {
  if (localActive(p.opts) && p.opts.area.label && !p.map)
    return msg('主体蒙版不可用，请重新选区或移除局部调整')
  if (!p.out.trim()) return msg('请填写文件名称')
  if (pending) return
  const name =
    p.out
      .trim()
      .replace(/[/:]/g, '-')
      .replace(/\.(jpg|jpeg|png)$/i, '') + (fmt == 'jpeg' ? '.jpg' : '.png')
  try {
    const job = (pending = { rendering: true })
    const filename = p.out
    const file =
      review?.file?.key === exportKey()
        ? review.file
        : await renderProgress(() => !job.cancelled && p.out === filename, exportBar)
    $('#exportBar')?.remove()
    if (!file) {
      pending = null
      msg('导出已取消，未保存文件')
      return
    }
    pending = { id: p.id, name, time: stamp(Date.now()), src: file.thumb }
    if (native) {
      try {
        let savedName = await rpc('save', {
          id: p.id,
          name,
          thumb: pending.src,
          data: file.data,
        })
        if (savedName) pending.name = savedName
        saved(!!savedName)
      } catch {
        pending = null
        msg('未能保存，请选择库外的新文件名并检查空间')
      }
      return
    }
    let a = document.createElement('a')
    a.href = file.data
    a.download = name
    a.click()
    saved(true)
  } catch (e) {
    pending = null
    $('#exportBar')?.remove()
    msg('无法导出，请尝试较小的尺寸')
  }
}
function saved(ok) {
  if (ok && pending) {
    records.unshift(pending)
    records.length = Math.min(100, records.length)
    msg((native && platform!=='Offline' ? '已保存副本 · ' : '已请求下载 · ') + pending.name)
  } else msg(ok === false ? '已取消保存' : '保存失败，请更换位置或尺寸')
  pending = null
}

if (native && platform === 'macOS')
  document.addEventListener('mousedown', (e) => {
    if (!e.target.closest('button,input,select') && e.target.closest('.lights,header,.brand,.homeHeader'))
      native.postMessage('drag')
  })
