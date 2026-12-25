// The stack has a dedicated 64 KiB page. RGB inputs and outputs never overlap.
const fastDetail = (() => {
  try {
    const memory = new WebAssembly.Memory({ initial: 1 })
    const module = new WebAssembly.Module(Uint8Array.from(atob(kernelBytes), (s) => s.charCodeAt(0)))
    const env = {
      __linear_memory: memory,
      __stack_pointer: new WebAssembly.Global({ value: 'i32', mutable: true }, 65536),
      __indirect_function_table: new WebAssembly.Table({ element: 'anyfunc', initial: 0 }),
    }
    const { refine, grade, regions, tone } = new WebAssembly.Instance(module, { env }).exports
    return { memory, refine, grade, regions, tone }
  } catch {
    return null
  }
})()
// Older recipes stay on their original kernel until explicitly upgraded.
function restoreDetail(o) {
  const prev = o.denoise || o.sharp || o.smart?.tune?.sharp || o.smart?.tune?.denoise
  return { ...defaults(), detailMode: prev ? 1 : 2, styleRev: o.style ? 0 : 1, ...o }
}
function detailPanel() {
  const classic = p.opts.detailMode === 1
  return `<div class="areaBtns"><button class="${active(!classic)}" data-act="kernel:2">保边增强</button><button class="${active(classic)}" data-act="kernel:1">经典</button><button data-act="pixelView">100% 检查</button></div>
 ${slider('denoise') + (classic ? '' : slider('chroma')) + slider('sharp') + (classic ? '' : slider('protect'))}
 <p class="tip">${classic ? '沿用旧版降噪与清晰度。' : '彩噪抑制可单独使用。提高纹理保护可减少平滑，并限制细碎噪点的锐化。'}</p>`
}
function detailParams(o) {
  const layer = smartActive(o) ? o.smart : null
  const amount = (k) => (layer && !layer.off.includes(k) ? (layer.tune[k] * o.smartMix) / 100 : 0)
  const clean = Math.max(o.denoise || 0, amount('denoise')) / 100
  const chroma = Math.max(o.chroma || 0, clean * 100) / 100
  const sharp = amount('sharp')
  if (!(clean || chroma || sharp || o.sharp)) return null
  return {
    clean,
    chroma,
    sharp,
    manual: o.sharp || 0,
    protect: (o.protect ?? 50) / 100,
    noise: Math.max(0, layer?.noise || 0),
    box: sharp ? layer.box : null,
  }
}
// A single pass samples two radii. Each neighbour contributes only when its
// opacity matches. Limit luma sharpening to the local envelope to avoid halos.
function detailPixels(src, params, geo = {}, reference = false) {
  if (!params) return src
  const { clean, chroma, sharp, manual, protect, noise, box } = params
  const { width: w, height: h, data: d } = src
  const dst = new ImageData(w, h),
    out = dst.data
  out.set(d)
  const stride = 4 * w
  const offsets = [
    -4,
    4,
    -stride,
    stride,
    -stride - 4,
    -stride + 4,
    stride - 4,
    stride + 4,
    -8,
    8,
    -2 * stride,
    2 * stride,
  ]
  const spatial = [1, 1, 1, 1, 0.78, 0.78, 0.78, 0.78, 0.48, 0.48, 0.48, 0.48]
  const mx = box ? radial(w, geo.x || 0, geo.w || w, box[0], box[2]) : null
  const my = box ? radial(h, geo.y || 0, geo.h || h, box[1], box[3]) : null
  const range = 1 / (3 * ((14 + chroma * 35) * (1.32 - 0.64 * protect)) ** 2)
  const gate = (1.2 + Math.min(10, noise) * 0.8 + clean * 6) * (0.35 + protect * 1.3)
  const lMix = clean * (1 - 0.42 * protect)
  if (!reference && fastDetail && d.length <= 32000000) {
    const { memory, refine } = fastDetail,
      start = 65536,
      end = start + d.length,
      x = end + d.length,
      y = x + w * 4
    const pages = Math.ceil((y + h * 4 - memory.buffer.byteLength) / 65536)
    if (pages > 0) memory.grow(pages)
    const buf = memory.buffer
    new Uint8Array(buf, start, d.length).set(d)
    new Uint8Array(buf, end, d.length).set(d)
    if (mx) {
      new Float32Array(buf, x, w).set(mx)
      new Float32Array(buf, y, h).set(my)
    }
    refine(start, end, w, h, mx ? x : 0, my ? y : 0, clean, chroma, sharp, manual, range, gate, lMix)
    out.set(new Uint8Array(buf, end, d.length))
    return dst
  }
  for (let y = 2; y < h - 2; y++) {
    for (let x = 2, i = (y * w + 2) * 4; x < w - 2; x++, i += 4) {
      const r = d[i],
        g = d[i + 1],
        b = d[i + 2],
        a = d[i + 3]
      if (!a) continue
      let sr = 0,
        sg = 0,
        sb = 0,
        mass = 1,
        near = 0,
        far = 0,
        lo = 0,
        hi = 0
      const t = box ? Math.max(0, 1 - mx[x] - my[y]) : 0
      const amount = Math.max(manual, sharp * t * t * (3 - 2 * t))
      for (let j = 0; j < 12; j++) {
        const z = i + offsets[j]
        if (d[z + 3] !== a) continue
        const dr = d[z] - r,
          dg = d[z + 1] - g,
          db = d[z + 2] - b
        if (chroma) {
          const k = 1 + (dr * dr + dg * dg + db * db) * range
          const weight = spatial[j] / (k * k)
          sr += weight * dr
          sg += weight * dg
          sb += weight * db
          mass += weight
        }
        if (amount) {
          const dl = 0.2126 * dr + 0.7152 * dg + 0.0722 * db
          if (j < 8) near -= dl
          else far -= dl
          lo = Math.min(lo, dl)
          hi = Math.max(hi, dl)
        }
      }
      let common = 0
      if (chroma) {
        const lum = (0.2126 * sr + 0.7152 * sg + 0.0722 * sb) / mass
        common = (lMix - chroma) * lum
      }
      if (amount) {
        const detail = near * 0.075 + far * 0.1
        const step =
          Math.sign(detail) *
          Math.min(18, Math.max(0, Math.abs(detail) - gate) * amount * 0.021 * (1 - clean * 0.6))
        common += bound(step, lo * 0.85, hi * 0.85)
      }
      const scale = chroma / mass
      out[i] = r + bound(sr * scale + common, -r * 0.9, (255 - r) * 0.9)
      out[i + 1] = g + bound(sg * scale + common, -g * 0.9, (255 - g) * 0.9)
      out[i + 2] = b + bound(sb * scale + common, -b * 0.9, (255 - b) * 0.9)
    }
  }
  return dst
}
