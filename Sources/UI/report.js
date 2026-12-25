const dims = ['清晰度', '曝光层次', '纯净度', '色彩余量', '主体留白', '明暗分离']
const scenes = ['风光', '街景', '建筑', '人像', '夜景', '美食', '动物', '室内', '户外', '旅行', '剪影', '慢门', '有意虚化']
let marking = false
const pct = (n) => (n * 100).toFixed(1) + '%'
const bound = (n, a, b) => Math.max(a, Math.min(b, n))
// Frozen on the calibration split. Negative values mean insufficient evidence.
function sharpness(r) {
  if (Math.min(r.width, r.height) < 64 || !(r.edge >= 0 && r.detail >= 0 && r.axis >= 0)) return null
  return 0.25 * r.detail + 0.75 * r.axis
}
// Product rubric, not a predicted human rating. Keep raw analysis cache independent.
// Scene priorities are product choices. Each row sums to 100 before exclusions.
const profiles = {
  通用: [[55, 25, 5, 5, 5, 5], '检查主体细节与明暗层次', '放大检查主体是否合焦'],
  风光: [[50, 30, 5, 5, 5, 5], '检查远处纹理和天空层次', '放大远景，检查纹理是否清楚'],
  人像: [[55, 20, 5, 5, 5, 10], '优先看眼部和面部光影', '放大检查眼部是否合焦'],
  夜景: [[40, 30, 15, 5, 5, 5], '保留夜色，留意灯光和颗粒', '检查灯光轮廓有无拖影'],
  美食: [[45, 20, 5, 15, 5, 10], '留意食物质感与颜色溢出', '检查食物表面纹理是否清楚'],
  动物: [[55, 20, 5, 5, 5, 10], '检查眼部、毛发和运动方向', '放大检查眼部或毛发细节'],
  旅行: [[45, 30, 5, 10, 5, 5], '兼顾旅途人物、天空与环境色', '检查远近景物的细节'],
  街景: [[50, 25, 5, 5, 5, 10], '留意动态主体和背景的区分', '检查移动主体是否出现拖影'],
  建筑: [[50, 30, 5, 5, 5, 5], '检查轮廓与亮面细节', '放大检查窗框与建筑线条'],
  室内: [[45, 30, 10, 5, 5, 5], '兼顾窗边亮部与室内暗部', '检查室内主体边缘是否清楚'],
  户外: [[50, 30, 5, 5, 5, 5], '留意逆光和天空层次', '检查远近主体是否合焦'],
  有意虚化: [[0, 40, 15, 10, 10, 25], '保留柔焦效果，单独检查光色和主体层次', '放大检查焦点与虚化过渡'],
  慢门: [[0, 45, 15, 10, 10, 20], '保留动感，免评清晰度', '保留有意的运动轨迹'],
  剪影: [[0, 40, 10, 5, 10, 35], '以轮廓分离为主，免评清晰度', '保留剪影轮廓'],
}
function profileFor(scene) {
  const [weights, guide, focus] = Object.hasOwn(profiles, scene) ? profiles[scene] : profiles.通用
  return { weights, guide, focus }
}
function appearance(r) {
  if (
    r.utility ||
    !Number.isFinite(r.aesthetics) ||
    Math.abs(r.aesthetics) > 1 ||
    Math.min(r.width, r.height) < 128 ||
    r.spread < 1
  )
    return null
  return Math.round((1 + r.aesthetics) * 50)
}
function appearanceNote(r) {
  if (r.utility) return '系统判断这可能是截图、票据等资料图，已略过观感评分。'
  if (r.spread < 1 || Math.min(r.width, r.height) < 128)
    return '画面接近纯色或短边不足 128 像素，暂不评估观感。'
  if (appearance(r) === null)
    return '当前系统未返回结果。观感参考需要支持此功能的 Apple 系统和可用的 Vision 模型。'
  return `这张照片的观感指数是 ${appearance(r)} / 100。系统原始值为 ${r.aesthetics.toFixed(3)}，加 1 后乘 50，再四舍五入。指数越高，模型对画面整体表现的评价越高。`
}
function appearanceInfo() {
  modal(
    '观感参考 · 实验功能',
    `<p class="copy txt">原片 · ${appearanceNote(review?.before ?? p.report)}</p>${review?.after ? '<p class="copy">成片 · ' + appearanceNote(review.after) + '</p>' : ''}
  <h3 class="reading">怎么用这两个分数</h3>
  <p class="copy">技术分帮助你检查合焦、曝光等问题。观感指数来自 Apple Vision 对整张照片的判断，也会受技术缺陷影响。它独立显示，不计入技术分。</p>
  <p class="copy">建议在相似题材之间比较。更换主体或手动指定场景不会改变全图观感。请按自己的拍摄意图取舍，几分之差未必有视觉意义。</p>
  <h3 class="reading">本地验证</h3>
  <p class="copy">AADB 的 1,000 张测试照片中，85 张被识别为资料图。其余 915 张与人工评分的排序相关系数为 0.62。这个结果只反映样本排序，无法预测你本人的偏好。</p>`,
  )
}

const grades = [
  [90, '优秀'],
  [80, '良好'],
  [70, '尚可'],
  [60, '需改善'],
  [0, '重点复查'],
]
const gradeFor = (n) => (n === null ? '暂不评分' : grades.find(([lo]) => n >= lo)[1])
// Shared by the scorer and the in-app conversion table.
const scales = {
  sharp: [
    [0.18, 0],
    [0.3, 28],
    [0.38, 52],
    [0.46, 71],
    [0.56, 88],
    [0.7, 100],
  ],
  edge: [
    [0.15, 5],
    [0.35, 35],
    [0.6, 70],
    [0.85, 95],
    [1.15, 100],
  ],
  spread: [
    [1, 5],
    [15, 42],
    [32, 85],
    [48, 100],
  ],
  bright: [
    [0, 100],
    [0.025, 98],
    [0.12, 85],
    [0.4, 56],
    [0.75, 0],
  ],
  dark: [
    [0, 100],
    [0.045, 92],
    [0.22, 67],
    [0.65, 18],
    [0.95, 0],
  ],
  night: [
    [0, 100],
    [0.3, 90],
    [0.6, 65],
    [0.95, 0],
  ],
  tone: [
    [0, 0],
    [55, 65],
    [110, 100],
  ],
  noise: [
    [0, 100],
    [3, 88],
    [6, 65],
    [12, 25],
    [20, 0],
  ],
  clip: [
    [0, 100],
    [0.04, 70],
    [0.15, 40],
    [0.45, 0],
  ],
  margin: [
    [0, 55],
    [0.025, 75],
    [0.08, 95],
    [0.15, 100],
  ],
  separation: [
    [0, 45],
    [12, 75],
    [40, 95],
    [65, 100],
  ],
}
function conversionTable(scene) {
  const night = ['夜景', '剪影'].includes(scene)
  const curves = [
    ['方向细节', 'sharp'],
    ['边缘强度', 'edge'],
    ['近白占比', 'bright', true],
    ['近黑占比', night ? 'night' : 'dark', true],
    ...(night
      ? []
      : [
          ['平均亮度', 'tone'],
          ['亮度标准差', 'spread'],
        ]),
    ['噪点估计', 'noise'],
    ['溢色占比', 'clip', true],
    ['最近边距', 'margin', true],
    ['明暗差值', 'separation'],
  ]
  return `<details><summary>各项测量值如何换算成分数</summary>
  <p class="copy">箭头左侧是测量值，右侧是分数。两点之间按比例换算，超出范围取最近端点，单项四舍五入。清晰度由方向细节分的 70% 与边缘强度分的 30% 相加。曝光取各项亮度分中最低的一项。${night ? '本场景忽略平均亮度和标准差。' : ''}</p>
  ${curves.map(([label, key, ratio]) => `<p class="tip"><b>${label}</b>　${scales[key].map(([v, n]) => `<span>${ratio ? Number((v * 100).toFixed(1)) + '%' : v} → ${n}</span>`).join('　')}</p>`).join('')}
  </details>`
}
function interpolate(x, anchors) {
  if (!Number.isFinite(x)) return NaN
  if (x <= anchors[0][0]) return anchors[0][1]
  for (let i = 1; i < anchors.length; i++) {
    const [a, u] = anchors[i - 1],
      [b, v] = anchors[i]
    if (x <= b) return u + ((v - u) * (x - a)) / (b - a)
  }
  return anchors.at(-1)[1]
}
function subjectMargin([x, y, w, h]) {
  return Math.max(0, Math.min(x, y, 1 - x - w, 1 - y - h))
}
function evaluateQuality(q) {
  const r = q.report,
    scene = q.scene || r.scene
  const night = ['夜景', '剪影'].includes(scene),
    intentional = ['慢门', '剪影','有意虚化'].includes(scene)
  const { guide, focus } = profileFor(scene)
  const weights = profileFor(q.scene || '通用').weights
  const invalid =
    Math.min(r.width, r.height) < 64
      ? '照片尺寸过小，请使用原片。'
      : r.spread < 1
        ? '画面接近纯色，缺少可测细节。'
        : ''
  const signal = sharpness(r)
  const margin = r.box ? subjectMargin(r.box) : null
  const bright = interpolate(r.white, scales.bright)
  const dark = interpolate(r.black, night ? scales.night : scales.dark)
  const tone = night ? 100 : interpolate(r.mean, scales.tone)
  const spread = night ? 100 : interpolate(r.spread, scales.spread)
  const exposure = Math.min(bright, dark, tone, spread)
  const flatFirst = spread === exposure && spread < 85
  const highlightsFirst =
    !flatFirst && (bright === exposure || (r.white > 0.025 && r.black <= (night ? 0.3 : 0.045) && tone >= 85))
  const scores = [
    intentional || signal === null
      ? null
      : 0.7 * interpolate(signal, scales.sharp) + 0.3 * interpolate(r.edge, scales.edge),
    exposure,
    r.noise >= 0 ? interpolate(r.noise, scales.noise) : null,
    r.vivid >= 5 ? interpolate(r.clip, scales.clip) : null,
    r.box ? interpolate(margin, scales.margin) : null,
    r.box && r.separation >= 0 ? interpolate(r.separation, scales.separation) : null,
  ].map((v) => (invalid || !Number.isFinite(v) ? null : Math.round(v)))
  const reasons = [
    intentional ? scene + '保留创作意图' : '有效边缘不足',
    '缺少亮度数据',
    '平坦区域不足',
    '彩度过低',
    '未定位主体',
    r.box ? '背景范围不足' : '未定位主体',
  ].map((t) => invalid || t)
  const used = scores.map((v, i) => i).filter((i) => scores[i] !== null)
  const weight = used.reduce((s, i) => s + weights[i], 0)
  const points = used.reduce((s, i) => s + weights[i] * scores[i], 0)
  const missing =
    invalid ||
    (!intentional && scores[0] === null
      ? '缺少清晰度依据，请点选有纹理的主体。'
      : scores[1] === null || used.length < 3
        ? '可评项目不足，请尝试点选主体。'
        : '')
  const avg = missing ? null : Math.round(points / weight)
  const critical = scores[0] !== null && scores[0] <= scores[1] ? 0 : 1
  const cap = missing ? 100 : Math.min(100, Math.round(38 + 0.76 * scores[critical]))
  const total = missing ? null : Math.min(avg, cap)
  // A score below the ideal does not automatically justify an edit.
  const risks = [
    signal !== null && (signal < 0.38 || scores[0] < 60),
    exposure < 85 || r.white > 0.025 || r.black > (night ? 0.3 : 0.045),
    r.noise > 3,
    r.clip > 0.04,
    margin !== null && margin < 0.025,
    r.separation >= 0 && r.separation < 12,
  ]
  const flagged = used.filter((i) => risks[i])
  const loss = (i) => (100 - scores[i]) * weights[i]
  const worst = (indices) => indices.reduce((a, b) => (loss(a) >= loss(b) ? a : b), indices[0] ?? 0)
  const tips = [
    focus,
    flatFirst
      ? '明暗层次较弱，检查是否需要增加对比度'
      : highlightsFirst
        ? '检查亮部纹理，可尝试压低高光'
        : night
          ? '检查深色区域，保留有意的暗调'
          : '检查暗部细节，可尝试提亮阴影',
    '放大检查暗部颗粒，避免过度锐化',
    '检查高饱和区域，可适当降低饱和度',
    '检查主体边缘是否被裁切',
    '主体与背景明暗接近，检查主体是否突出',
  ]
  const systemSoft = signal !== null && signal < 0.38
  const conflict = q.verdict && !intentional && signal !== null && (q.verdict === 'soft') !== systemSoft
  let pick = avg > cap ? critical : flagged.length ? worst(flagged) : worst(used)
  if (missing) pick = invalid || (scores[0] === null && !intentional) ? 0 : 4
  else if (conflict && avg <= cap) pick = 0
  const strength = used.filter((i) => scores[i] >= 85 && !risks[i]).sort((i, j) => scores[j] - scores[i])[0]
  const plus = ['细节清楚', '曝光平稳', '噪点较少', '色彩留有余量', '主体留白充足', '主体明暗分明'][strength]
  const summary =
    missing ||
    (conflict && pick === 0
      ? '复核与系统判断不同，以原片为准。'
      : risks[pick]
        ? (plus && total >= 70 && pick !== strength ? plus + '。' : '') + tips[pick] + '。'
        : total < 70
          ? '建议放大检查主体和明暗层次。'
          : scores[0] >= 80 && scores[1] >= 80
            ? '细节清晰，曝光平稳，可直接分享。'
            : '已测项目表现稳定，可保留原片。')
  return {
    scores,
    weights,
    guide,
    reasons,
    weight,
    points,
    avg,
    cap,
    total,
    grade: gradeFor(total),
    count: used.length,
    pick,
    summary,
    critical,
    highlightsFirst,
    flatFirst,
    risks,
    tips,
  }
}

function facts(q) {
  const r = q.report,
    scene = q.scene || r.scene,
    night = ['夜景', '剪影'].includes(scene)
  const low = r.black > (night ? 0.3 : 0.045),
    high = r.white > 0.025,
    signal = sharpness(r),
    measuredSoft = signal !== null && signal < 0.38,
    soft = q.verdict ? q.verdict === 'soft' : measuredSoft,
    directional = measuredSoft && r.detail - r.axis > 0.045,
    borderline = signal !== null && Math.abs(signal - 0.38) < 0.02
  const noisy = r.noise > 3,
    mono = r.vivid < 5,
    clip = r.clip > 0.04
  const tiny = Math.min(r.width, r.height) < 64,
    unclear = signal === null && !q.verdict
  const lowKey = r.mean < 55 && !night
  const rating = evaluateQuality(q)
  const note = rating.flatFirst
    ? '明暗范围偏窄，雾景和柔光可以保留。'
    : high && rating.highlightsFirst
      ? '亮部接近纯白，先看是否仍有纹理。'
      : low || lowKey || rating.risks[1]
        ? night
          ? '深色区域较多，请确认是否符合拍摄意图。'
          : '暗部较多。若需保留细节，可适当提亮阴影。'
        : night
          ? '按低调画面检查，保留夜色与剪影。'
          : '极亮和极暗区域占比不高。'
  const pos = r.box ? [(r.box[0] + r.box[2] / 2) * 100, (r.box[1] + r.box[3] / 2) * 100] : null
  const edge = pos && Math.min(...pos, 100 - pos[0], 100 - pos[1]) < 20
  const near = pos && subjectMargin(r.box) < 0.025
  const weak = r.separation >= 0 && r.separation < 12
  const focus = ['慢门','剪影','有意虚化'].includes(scene)
  const area = r.subject
  let focusNote = unclear
    ? '有效边缘不足，暂时无法判断清晰度。试着点选有纹理的主体。'
    : focus
      ? '已保留拍摄意图。慢门、剪影和有意的虚化不触发锐化建议。'
      : borderline
        ? '细节接近判断边界，建议检查主体轮廓。'
        : rating.scores[0] !== null && rating.scores[0] < 60 && !measuredSoft
          ? '边缘响应较弱，建议放大查看细节。'
          : directional
            ? '不同方向的边缘清晰度差异较大，建议检查是否有拖影。'
            : measuredSoft
              ? '细线条比粗轮廓弱，建议检查焦点是否落在主体上。'
              : '细节可辨，无需额外锐化。'
  if (q.verdict)
    focusNote =
      '建议已采用你的复核，系统分保持不变。' +
      (signal === null ? '系统缺少有效边缘。' : '系统初判为' + (measuredSoft ? '偏柔。' : '有细节。'))
  const vals = [
    [
      q.verdict
        ? soft
          ? '已确认偏柔'
          : '已确认清晰'
        : unclear
          ? '待确认'
          : focus
            ? '保留意图'
            : soft
              ? '偏柔'
              : '有细节',
      area +
        ' · ' +
        focusNote +
        (signal !== null && !focus
          ? ' 方向细节 ' + signal.toFixed(3) + '，边缘强度 ' + r.edge.toFixed(3) + '。'
          : ''),
    ],
    [
      rating.risks[1] ? '需检查' : '平稳',
      `平均亮度 ${Math.round(r.mean)}/255，近黑 ${pct(r.black)}，近白 ${pct(r.white)}，亮度标准差 ${r.spread.toFixed(1)}。${note}`,
    ],
    [
      r.noise < 0 ? '待确认' : noisy ? '噪点明显' : '噪点较少',
      r.noise < 0
        ? '可用的平坦区域不足，无法可靠估计噪点。'
        : `平坦区域的噪声约为 ${r.noise.toFixed(1)} 级（8 位亮度）。${noisy ? '建议检查暗部颗粒。' : '缩图可能掩盖原片噪点。'}`,
    ],
    [
      mono ? '低彩度' : clip ? '检查溢色' : '有层次',
      `平均通道差 ${r.vivid.toFixed(1)}/255，彩色通道接近上限的像素占 ${pct(r.clip)}。${mono ? '黑白作品可保留。' : clip ? '检查高饱和区域的纹理。' : '保留现场光线，按喜好微调色温。'}`,
    ],
    [
      !pos ? '待确认' : near ? '靠近边缘' : edge ? '偏侧' : '画面内',
      !pos
        ? '未找到明确主体，可在图中手动点选。'
        : `${r.subject}距最近画边 ${pct(subjectMargin(r.box))}。${near ? '检查画面边缘有无意外截断。' : '裁切时可留出视线和移动空间。'}`,
    ],
    [
      !pos || r.separation < 0 ? '待确认' : weak ? '接近背景' : '有区分',
      !pos || r.separation < 0
        ? '请先指定主体，再比较前后景亮度。'
        : `主体与周围的平均亮度相差 ${r.separation.toFixed(1)} 级。${weak ? '颜色与虚实也可突出主体。' : '可保留现有的光影关系。'}`,
    ],
  ]
  const tune = recommend(q)
  return { title: rating.grade, vals, pick: rating.pick, tune, scene, rating }
}
// Decisions use measured light, clipping and noise. No score is optimized.
function recommend(q) {
  const r = q.report,
    scene = q.scene || r.scene
  const out = { ev: 0, shadow: 0, high: 0, contrast: 0, sat: 0, local: 0, denoise: 0, sharp: 0 }
  if (Math.min(r.width, r.height) < 64 || r.spread < 1 || ![r.p10, r.p50, r.p95].every(Number.isFinite))
    return out
  const night = scene === '夜景',
    silhouette = scene === '剪影',
    motion = scene === '慢门' || scene === '有意虚化'
  const lowKey = night || silhouette
  const protectedScene = lowKey || motion
  const face = r.subject === '主要人脸'
  const reliable = r.box && (face || r.subject === '手选主体')
  const noise = Math.max(0, r.noise)
  const dark = bound((88 - r.p50) / 65, 0, 1)
  const floor = bound((20 - r.p10) / 15, 0, 1)
  const headroom = bound((252 - r.p95) / 60, 0, 1)
  const quiet = bound(1 - noise / 15, 0.4, 1)
  // EV here is a target for the middle of the curve, with highlight roll-off.
  if (!protectedScene) {
    out.ev = Math.round(
      10 * quiet * (0.78 * dark * (0.45 + 0.55 * headroom) - 0.48 * bound((r.p50 - 184) / 55, 0, 1)),
    )
    if (r.p50 < 110 || r.black > 0.045) out.shadow = Math.round(quiet * (floor * 24 + dark * 20))
    if (r.p95 - r.p10 < 100 && r.spread < 40 && r.p50 > 60 && r.p50 < 205)
      out.contrast = Math.round(bound((110 - r.p95 + r.p10) * 0.32, 4, 16))
  }
  if (!silhouette && (r.white > 0.012 || r.p95 > 238)) {
    out.high = -Math.round(bound((r.p95 - 234) * 0.8 + r.white * 140, 5, 28) * (night ? 0.6 : 1))
  }
  if (!silhouette && r.vivid >= 5 && r.clip > 0.022) {
    out.sat = -Math.round(bound(4 + 100 * r.clip, 5, 22) * (night ? 0.5 : 1))
  }
  if (reliable && !silhouette && !motion && r.regionMean < 112) {
    const backlit = bound((r.mean - r.regionMean - 7) / 60, 0, 1)
    const under = bound((106 - r.regionMean) / 80, 0, 1)
    out.local = Math.round(quiet * (night ? 0.58 : 1) * bound(under * (face ? 8 : 6) + backlit * 6, 0, 10))
  }
  if (noise > 2.1 && !silhouette) {
    out.denoise = Math.round(bound(18 + (noise - 2) * 9, 18, 78) * (face ? 0.8 : 1))
  }
  const signal = sharpness(r)
  const soft = q.verdict ? q.verdict === 'soft' : signal < 0.38
  if (
    soft &&
    signal !== null &&
    signal > 0.3 &&
    signal < 0.48 &&
    r.detail - r.axis <= 0.045 &&
    (Math.abs(signal - 0.38) >= 0.02 || q.verdict === 'soft') &&
    !motion &&
    !silhouette &&
    r.noise >= 0 &&
    !out.denoise &&
    r.box
  ) {
    out.sharp = Math.round(bound((0.45 - signal) * 230, 12, 32) * (face ? 0.68 : 1))
  }
  // Only scale measured corrections. Do not force an effect based on a label.
  // Keep a lifted shadow floor quiet and reduce light on a bright background.
  if(!protectedScene && r.p95-r.p10>185 && r.p50<129){
    const range=bound((r.p95-r.p10-185)/60,0,1)
    out.shadow=Math.max(out.shadow,Math.round(quiet*range*16))
    if(r.p95>242)out.high=Math.min(out.high,-Math.round(range*13))
    if(reliable && r.mean-r.regionMean>34){
      out.ev=Math.round(out.ev*.55)
      out.local=Math.max(out.local,Math.round(quiet*7))
    }
  }
  if(noise>2.1 && out.denoise && out.shadow>15)
    out.denoise=Math.min(78,Math.round(out.denoise*(1+out.shadow/220)))
  const priorities = {
    人像: { sharp: 0.65, contrast: 0.65, local: 1.15, shadow: 0.86 },
    风光: { high: 1.12, shadow: 0.88, contrast: 1.08 },
    动物: { sharp: 1.08, denoise: 0.76 },
    建筑: { high: 1.08, sharp: 0.82 },
    美食: { sat: 0.75, contrast: 0.75, sharp: 0.86 },
    街景: { ev: 0.8, shadow: 0.85, sharp: 0.75 },
    户外: { high: 1.1, shadow: 0.9 },
    室内: { ev: 0.85, high: 1.1, shadow: 1.06, denoise: 1.08 },
    夜景: { local: 0.82, denoise: 1.12, sharp: 0.5 },
    慢门: { denoise: 0.75, high: 0.8 },
  }
  for (const [key, multiplier] of Object.entries(priorities[scene] || {}))
    out[key] = Math.round(out[key] * multiplier)
  if (silhouette || r.utility)
    return { ...out, ev: 0, shadow: 0, high: 0, sat: 0, denoise: 0, sharp: 0, contrast: 0, local: 0 }
  return out
}

function regionFor(i) {
  const r = p.report
  if (!r) return null
  if ([0, 4, 5].includes(i)) return r.box
  let tile = r.tiles[i === 1 ? (evaluateQuality(p).highlightsFirst ? 1 : 0) : i === 2 ? 2 : 3]
  if (
    tile < 0 ||
    (i === 2 && r.noise < 0) ||
    (i === 1 && Math.max(r.white, r.black) < 0.001) ||
    (i === 3 && r.clip < 0.001)
  )
    return null
  return [(tile % 5) / 5, Math.floor(tile / 5) / 5, 0.2, 0.2]
}
function radar(a, j, vals) {
  const point = (i, v) => {
    const t = (i * Math.PI) / 3
    return [100 + v * 0.94 * Math.sin(t), 100 - v * 0.94 * Math.cos(t)].map((n) => n.toFixed(2))
  }
  const grid = (v) => dims.map((_, i) => point(i, v)).join(' ')
  const pts = a.scores.map((v, i) => (v === null ? null : point(i, v)))
  // Never close an area across an unmeasured axis.
  const shape =
    a.count === 6
      ? `<polygon class="profile" points="${pts.join(' ')}"/>`
      : pts
          .map((pt, i) =>
            pt && pts[(i + 1) % 6] ? `<polyline class="profile" points="${pt} ${pts[(i + 1) % 6]}"/>` : '',
          )
          .join('')
  return `<div class="radar resultRows" role="group" aria-label="六维画质图，分数越高越靠外">
  <svg class="web" viewBox="0 0 200 200" aria-hidden="true">
    ${[25, 50, 75, 100].map((v) => `<polygon class="level-${v}" points="${grid(v)}"/>`).join('')}
    ${dims.map((_, i) => `<path d="M100,100 L${point(i, 100)}"/>`).join('')}
    ${shape}
    ${pts.map((pt, i) => (pt ? `<circle class="${i === j ? 'current' : ''}" cx="${pt[0]}" cy="${pt[1]}" r="${i === j ? 5 : 3.6}" data-act="dim:${i}"/>` : '')).join('')}
  </svg>
  ${dims.map((name, i) => `<button class="axis axis${i} ${active(i === j)}" aria-pressed="${i === j}" title="${a.scores[i] === null ? a.reasons[i] : vals[i][0]} · 查看依据" data-act="dim:${i}"><span>${name}</span><b>${a.scores[i] ?? '—'}</b></button>`).join('')}
  </div>`
}
function rubric() {
  const { rating: a, scene } = facts(p)
  const measures = [
    '主体或全图的边缘细节',
    '亮暗占比与亮度分布',
    '平坦区域的噪点水平',
    '彩色通道接近上限的比例',
    '主体框距最近画边的距离',
    '主体与背景的平均亮度差',
  ]
  const formula =
    a.total === null
      ? a.summary
      : `加权平均 ${(a.points / 100).toFixed(2)} ÷ ${a.weight}% ≈ ${a.avg} 分${a.total < a.avg ? '，因' + dims[a.critical] + '为' + a.scores[a.critical] + ' 分，限为 ' + a.cap + ' 分' : ''}。`
  modal(
    '技术画质评分标准',
    `<div class="rubric">
  <p class="copy">每轴从中心向外依次为 0、25、50、75、100 分。得分越高，检测到的风险越少。取景、情绪和故事感由你判断。手动复核会改变清晰度建议，系统分数保留原值。</p>
  <div class="bands">${grades.map(([lo, g], i) => `<div class="${active(g === a.grade)}">${g}<b>${lo}–${i ? grades[i - 1][0] - 1 : 100}</b></div>`).join('')}</div>
  <h3>本张计算 · ${esc(scene)}</h3><p class="tip">${a.guide}。${p.scene ? '已启用手动场景权重。' : '自动模式使用通用权重。手动选择场景可切换权重。'}</p>
  <table><thead><tr><th>维度</th><th>测量依据或缺项原因</th><th>场景权重</th><th>得分</th></tr></thead><tbody>
  ${dims.map((name, i) => `<tr><td>${name}</td><td>${a.scores[i] === null ? a.reasons[i] : measures[i]}</td><td>${a.weights[i]}%</td><td>${a.scores[i] ?? '—'}</td></tr>`).join('')}
  </tbody></table>
  <p class="copy txt">${formula}</p>
  <p class="copy">各项分数乘以权重，求和后除以有效权重并四舍五入。横线表示不参与计算。清晰度和曝光取较低分，乘以 0.76 再加 38，四舍五入得到总分上限，最高 100。免评清晰度时仅用曝光。</p>
  <p class="copy">至少需要三项有效数据，含曝光和清晰度。慢门、剪影和有意虚化免评清晰度。夜景和剪影放宽暗部标准。短边不足 64 像素或接近纯色时暂不评分。</p>
  ${conversionTable(scene)}
  <p class="tip">本机采样 ${p.report.width} × ${p.report.height} · 技术评分 0.3.5 · 仅评原片</p></div>`,
  )
  $('#dialog').scrollTop = 0
}
function assessment() {
  const r = p.report
  if (!r)
    return (
      head('测评报告') +
      `<div class="advice"><h3>${p.failed ? '暂时无法测评' : '正在本机分析原图…'}</h3><p class="copy">照片不会上传。</p>${p.failed ? '<button data-act="retry" class="second">重新分析</button>' : ''}</div>`
    )
  const { vals, pick, rating: a } = facts(p),
    j = dim < 0 ? pick : dim
  const reason = !a.count ? '暂不评分' : a.scores[j] === null ? a.reasons[j] : vals[j][0]
  return (
    head('原片画质', `<button class="rulesBtn" data-act="rubric">${ic('Info', 14)}评分标准</button>`) +
    `<div class="qualityHero">
    <div class="ratingPair">
     <div><small>技术画质 · 百分制</small><div class="row"><strong>${a.total ?? '—'}</strong><b>${a.grade}</b></div></div>
     ${!appleHost ? `<button data-act="mark"><small>${r.box ? '已标记主体' : '补评主体两项'}</small><span style="font-size:15px">${ic('Focus', 15)} ${marking ? '取消点选' : r.box ? '重选主体' : '点选主体'}</span></button>` :
       `<button data-act="appearance" title="了解观感指数"><small>观感参考 ${ic('Info', 12)}</small><span>${appearance(r) ?? '—'}<em> / 100</em></span></button>`}
    </div>
    <p>${a.summary}</p>
    ${a.total!==null&&a.count<6?'<small>仅按可评项计分，缺失项不扣分。</small>':''}
    ${a.total!==null&&a.total<a.avg?`<small>加权 ${a.avg} 分，受${dims[a.critical]}限制。</small>`:''}
   </div>
   <div class="split radarHeading"><h3>六维分析</h3><small>${a.count} / 6 项可评 · 点击看依据</small></div>
   ${radar(a, j, vals)}
   <div class="zoneTags">${(lightProfile(p,base)?.tags||[]).map(t=>`<span>${esc(t)}</span>`).join('')}</div>
   <div class="advice evidence"><div class="split"><h3 class="txt">${dims[j]} · ${a.scores[j] ?? '—'}</h3><button class="inspect" data-act="inspect" title="查看当前区域的原片">${ic('ZoomIn', 14)}${zoom ? '适应窗口' : '100% 检查'}</button></div>
   <p class="copy"><b>${reason}</b>　${a.count ? vals[j][1] : '有效尺寸和明暗细节是计算画质的基础。'}</p>
   ${a.count&&a.risks[j]&&a.scores[j]!=null?`<p class="tip">建议　${a.tips[j]}。${['先检查焦点，再决定是否提高清晰度。','在光线面板中小幅调整并复测。','在细节面板中先降噪，再锐化。','用混色单独调低溢色区域的饱和度。','如果构图有意贴边，可保留原样。','在智能分区中检查主体与背景的明暗。'][j]}</p>`:''}
   ${j === 0 && a.count && a.scores[0]!==null ? `<div class="verdict row"><small>我的复核</small><button class="${active(p.verdict === 'clear')}" data-act="verdict:clear">清晰</button><button class="${active(p.verdict === 'soft')}" data-act="verdict:soft">偏柔</button>${p.verdict ? btn('verdict:reset', 'RotateCcw', '恢复系统判断', 'icon', 14) : ''}</div>` : ''}</div>
   <div class="reportTitle"><p class="guide">${p.scene ? '场景权重' : '通用权重'} · ${a.guide}</p>
   <div class="split"><select id="scene" aria-label="场景与拍摄意图"><option value="">自动 · ${esc(r.scene)}</option>${scenes.map((s) => `<option ${s === p.scene ? 'selected' : ''}>${s}</option>`).join('')}</select>
   <button class="second" data-act="mark">${ic('Focus', 15)}${marking ? '取消点选' : '点选主体'}</button></div>
   <div class="split"><small>${r.subject}${r.faceCount ? ' · ' + r.faceCount + ' 张人脸' : ''}</small>${p.box ? '<button class="txt" data-act="unmark">恢复自动</button>' : `<small>${p.scene ? '手动场景' : r.label ? '场景置信度 ' + pct(r.confidence) : '场景待确认'}</small>`}</div>
   </div>`
  )
}
async function measurePhoto(q, refresh = false) {
  if ((q.report && !refresh) || (q.busy && !refresh)) return
  let token = (q.run = (q.run || 0) + 1)
  q.busy = true
  q.failed = false
  try {
    const result = await rpc('measure', { id: q.id, box: q.box, refresh })
    if (token !== q.run) return
    q.report = JSON.parse(result)
  } catch {
    if (token === q.run) q.failed = true
  }
  if (token !== q.run) return
  q.busy = false
  if (p === q && base && page === 2) refreshSmart()
  if (p === q && base && page === 3) refreshLook()
  if (p === q && base && page === 1) {
    panel()
    overlay()
  }
}
function pickSubject(box) {
  p.verdict = null
  p.box = box
  zoneMask=''
  dim = 0
  marking = false
  persist()
  p.report = null
  p.failed = false
  panel()
  if (page === 2) paint()
  overlay()
  resize()
  if (page === 2 && box) {
    const [x, y, w, h] = box
    const spot = document.createElement('div')
    spot.className = 'selectedArea'
    spot.style.cssText =
      'left:' + x * 100 + '%;top:' + y * 100 + '%;width:' + w * 100 + '%;height:' + h * 100 + '%'
    $('.photo').append(spot)
    setTimeout(() => spot.remove(), 1200)
  }
  measurePhoto(p, true)
}
function automatic() {
  if (!p.report) {
    measurePhoto(p)
    msg('正在分析原图，请稍后再试')
    return
  }
  applySmart(p)
}
document.addEventListener('change', (e) => {
  if (e.target.id === 'editScene' && page === 2 && !review) {
    p.scene = e.target.value
    persist()
    refreshSmart()
  }
  if (e.target.id === 'scene') {
    p.scene = e.target.value
    dim = -1
    zoom = dx = dy = 0
    resize()
    persist()
    panel()
    overlay()
  }
})
