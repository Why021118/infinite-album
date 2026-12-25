// Injected in the isolated WebKit test target by Scripts/optimize.py.
await ready
function changes(original, edited) {
  const a = original.data,
    b = edited.data
  let addedWhite = 0,
    addedBlack = 0,
    channel = 0,
    abs = 0,
    shift = 0
  for (let i = 0; i < a.length; i += 4) {
    const before = 0.2126 * a[i] + 0.7152 * a[i + 1] + 0.0722 * a[i + 2]
    const after = 0.2126 * b[i] + 0.7152 * b[i + 1] + 0.0722 * b[i + 2]
    if (before < 249 && after >= 249) addedWhite++
    if (before > 6 && after <= 6) addedBlack++
    if (
      (a[i] < 255 && b[i] === 255) ||
      (a[i + 1] < 255 && b[i + 1] === 255) ||
      (a[i + 2] < 255 && b[i + 2] === 255)
    )
      channel++
    shift += after - before
    abs += Math.abs(after - before)
  }
  const n = a.length / 4
  return [addedWhite / n, addedBlack / n, channel / n, shift / n, abs / n]
}
let results = []
for (const [name, value] of cases) {
  const saved = await rpc('drop', { value, file: name })
  const asset = JSON.parse(saved.asset)
  const report = JSON.parse(await rpc('measure', { id: asset.id, refresh: true }))
  const im = new Image()
  im.src = 'data:image/jpeg;base64,' + value
  await im.decode()
  const c = document.createElement('canvas')
  c.width = im.naturalWidth
  c.height = im.naturalHeight
  const ctx = c.getContext('2d')
  ctx.drawImage(im, 0, 0)
  const src = ctx.getImageData(0, 0, c.width, c.height)
  const q = { report }
  const old = baseline(q)
  const recipe = smartPlan(q)
  const output = adjust(src, { ...defaults(), smart: recipe })
  results.push({
    name,
    dark: report.mean < 78 && report.scene !== '夜景',
    before: changes(src, legacyRender(src, { ...defaults(), ...old })),
    after: changes(src, output),
    active: !!recipe,
    oldActive: Object.values(old).some(Boolean),
    items: recipe ? Object.keys(recipe.tune).filter((k) => recipe.tune[k]) : [],
  })
  c.width = c.height = 0
}
return JSON.stringify(results)
