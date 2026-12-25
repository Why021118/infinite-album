// A sparse sample of the unedited frame. No images or signatures leave the device.
const signatures = new WeakMap()
function lookSignals(frame) {
  if (!frame) return {}
  if (signatures.has(frame)) return signatures.get(frame)
  let sky = 0,
    forest = 0,
    sunset = 0,
    neon = 0,
    total = 0
  const step = Math.max(1, Math.ceil(Math.sqrt((frame.width * frame.height) / 9600)))
  for (let y = 0; y < frame.height; y += step)
    for (let x = 0; x < frame.width; x += step) {
      const i = 4 * (frame.width * y + x),
        d = frame.data
      if (d[i + 3] < 128) continue
      total++
      const r = d[i],
        g = d[i + 1],
        b = d[i + 2]
      if (Math.max(r, g, b) - Math.min(r, g, b) < 24) continue
      if (b > r + 22 && g > r + 5 && b >= g - 12) sky++
      if (g > b + 14 && g > r + 4) forest++
      if (r > b + 32 && r > g + 10 && g > b + 4) sunset++
      if (r > g + 24 && b > g + 20) neon++
    }
  const denom = Math.max(total, 1)
  const signal = {
    sky: sky / denom,
    forest: forest / denom,
    sunset: sunset / denom,
    neon: neon / denom,
  }
  signatures.set(frame, signal)
  return signal
}
// Ordered candidates have different colour and tone intents. Interleave folders
// to avoid a panel made up entirely of near-neighbour recipes.
function rankedLooks(q, frame = q === p ? base : null) {
  const r = q.report
  if (!r || r.utility || r.spread < 5 || Math.min(r.width, r.height) < 64 || !Number.isFinite(r.p50))
    return []
  const profile = lightProfile(q,frame)
  const scene = q.scene || profile?.scene || r.scene
  const { sky, forest, sunset, neon } = lookSignals(frame)
  const high = r.white > 0.025 || r.p95 >= 248
  const dim = r.p50 < 64 || scene === '夜景'
  const noisy = r.noise > 3,
    strong = r.clip > 0.022
  const face = scene === '人像' || r.subject === '主要人脸' || (!q.scene && r.faceCount > 0)
  const landscape = ['风光', '户外', '建筑', '旅行'].includes(scene)
  let ids, why
  if (r.vivid < 5) {
    ids = [5, 21, 17, 13, 1]
    why = '色彩很少，突出光影与线条。'
  } else if (face) {
    if (dim) {
      ids = [6, 1, 8, 20, 4, 25]
      why = '人像偏暗，柔和提亮并保护肤色。'
    } else if (high) {
      ids = [1, 9, 7, 25, 4]
      why = '人像亮部偏多，柔化高光并保护肤色。'
    } else if (sunset > 0.36) {
      ids = [9, 1, 6, 15, 25]
      why = '暖色较多，轻微降温并保护肤色。'
    } else {
      ids = [6, 7, 1, 25, 8, 4]
      why = '柔化反差，保留肤色的暖意。'
    }
  } else if (['剪影', '慢门'].includes(scene)) {
    ids = [2, 18, 5, 16, 20]
    why = '保留刻意的明暗反差，轻调冷暖。'
  } else if (dim) {
    if (neon > 0.025) {
      ids = [19, 2, 18, 16, 5]
      why = '暗部和紫红色较多，突出霓虹层次。'
    } else if (sunset > 0.085) {
      ids = [20, 2, 12, 18, 4]
      why = '暗部有暖光，拉开灯光和阴影的冷暖。'
    } else {
      ids = [18, 2, 16, 20, 5]
      why = '暗部较多，保留夜色与灯光的反差。'
    }
  } else if (scene === '美食') {
    ids = forest > 0.12 ? [23, 1, 22, 14, 4] : [22, 4, 23, 14, 1]
    why = ids[0] === 23 ? '绿色较多，突出果蔬的清新色彩。' : '轻暖中间调，保留食物的色泽。'
  } else if (scene === '室内') {
    ids = [4, 24, 25, 1, 8]
    why = '轻加琥珀色，保留室内光线。'
  } else if (profile?.sky && profile.tags.includes('阴天感') && !high) {
    ids = [15, 13, 14, 3, 1]
    why = '上方灰白区域较多，轻提中间调层次。'
  } else if (high) {
    ids = [1, 25, 9, 3, 17]
    why = '亮部接近上限，柔化高光过渡。'
  } else if (r.spread < 38 && r.p50 < 172) {
    ids = [15, 3, 21, 10, 1]
    why = '明暗差较小，提高中间调反差。'
  } else if (landscape && forest > 0.105 && forest > sky) {
    ids = [10, 23, 15, 1, 13]
    why = '绿色较多，拉开植被的明暗层次。'
  } else if (landscape && sunset > 0.18 && sunset > sky) {
    ids = [12, 20, 4, 13, 14]
    why = '暖色占比较高，突出金色光线。'
  } else if (landscape && sky > 0.13) {
    ids = [11, 3, 14, 10, 18]
    why = '蓝青色较多，增强天空与水面层次。'
  } else if (scene === '建筑') {
    ids = [21, 3, 2, 15, 13]
    why = '降低杂色，强化建筑的轮廓与质感。'
  } else if (landscape) {
    ids = [3, 10, 14, 13, 1]
    why = '区分蓝青色调，突出远景轮廓。'
  } else if (scene === '街景') {
    ids = [2, 21, 16, 20, 5]
    why = '加深暗部，突出街头冷暖反差。'
  } else if (scene === '动物') {
    ids = [1, 10, 25, 15, 3]
    why = '轻提暗部，保留毛发与自然色彩。'
  } else {
    ids = [25, 1, 14, 4, 10]
    why = '轻提阴影，让随拍的色彩更柔和。'
  }
  const power = dim || strong ? 45 : high ? 55 : 65
  const micro = noisy ? 12 : face ? 18 : dim ? 20 : high ? 25 : 45
  const list = ids.slice(0, 5).map((style) => ({
    opts: { ...styleDefaults(), style, power: style === 5 ? 100 : power, micro },
    scene,
    why: why + (noisy ? ' 已降低微反差以免放大噪点。' : strong && style !== 5 ? ' 已为高饱和色留余量。' : ''),
  }))
  return adaptList(q,frame,list)
}
function suggestLook(q, frame) {
  return rankedLooks(q, frame)[0] || null
}
