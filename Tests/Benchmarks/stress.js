// fixtures are 30 distinct research photos, supplied by Scripts/stress.py.
await ready
const results = []
const check = (v, k) => {
  if (!v) throw Error(k)
}
async function wait(fn) {
  for (let i = 0; i < 1200 && !fn(); i++) await new Promise((ok) => setTimeout(ok, 10))
  check(fn(), 'timeout')
}
async function stressOne(data, i) {
  const input = new Image()
  input.src = 'data:image/jpeg;base64,' + data
  await input.decode()
  const c = document.createElement('canvas')
  c.width = 4000
  c.height = 3000
  const scale = Math.max(c.width / input.width, c.height / input.height)
  const w = input.width * scale,
    h = input.height * scale
  c.getContext('2d', { willReadFrequently: true }).drawImage(input, (4000 - w) / 2, (3000 - h) / 2, w, h)
  const value = c.toDataURL('image/jpeg', 0.95).split(',')[1]
  c.width = c.height = 0
  const file = await rpc('drop', { file: 'stress-' + i + '.jpg', value })
  check(file.fresh, 'unique')
  const start = performance.now()
  acceptBatch([JSON.parse(file.asset)], 0, 0)
  await wait(() => base && p.report)
  const assess = performance.now() - start
  check(p.w === 4000 && p.h === 3000, 'full input')
  go(2)
  await wait(() => base)
  p.opts = {
    ...defaults(),
    ...combinedRecipe(p,base),
    denoise: 60,
    sharp: 20,
    ...(styleStress
      ? { style: 1 + (i % (styles.length - 1)), power: i % (styles.length - 1) === 4 ? 100 : 75 }
      : {}),
  }
  const preview = []
  for (const k of [55, 60, 65, 70, 75]) {
    p.opts.smartMix = k
    const t = performance.now()
    draftPaint()
    preview.push(performance.now() - t)
  }
  const t = performance.now()
  paint()
  const settleMs = performance.now() - t
  const t2 = performance.now()
  p.opts.ev = 1
  paint()
  const warmMs = performance.now() - t2
  fmt = 'jpeg'
  size = 0
  quality = 95
  p.out = 'stress-' + i
  const t3 = performance.now()
  await save()
  const output = performance.now() - t3
  check(records.length === i + 1 && records[0].id === p.id && !pending && !dirty, 'written ' + i)
  return { style: p.opts.style, assess, preview, settleMs, warmMs, output }
}
for (const data of fixtures) {
  const row = await stressOne(data, results.length)
  results.push(row)
  await rpc('timing', { value: JSON.stringify(row) })
}
await Promise.all([...pendingWrites])
check(!dirty, 'write failure')
return JSON.stringify(results)
