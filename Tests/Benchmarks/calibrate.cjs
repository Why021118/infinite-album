// Only KoNIQ training labels participate in the choice of the general profile.
const fs = require('fs'),
  vm = require('vm')
const api = vm.runInNewContext(
  fs.readFileSync('Sources/UI/report.js', 'utf8') + '\n;({evaluateQuality,profiles})',
  { document: { addEventListener() {} } },
)
const values = JSON.parse(fs.readFileSync(0, 'utf8'))
function rank(numbers) {
  const indices = numbers.map((_, i) => i).sort((a, b) => numbers[a] - numbers[b]),
    r = []
  for (let i = 0; i < numbers.length; ) {
    let j = i + 1
    while (j < indices.length && numbers[indices[i]] === numbers[indices[j]]) j++
    for (let k = i; k < j; k++) r[indices[k]] = (i + j - numbers.length) / 2
    i = j
  }
  return r
}
const result = []
for (const sharp of [45, 50, 55, 60, 65])
  for (const noise of [5, 10, 15]) {
    const exposure = 85 - sharp - noise
    if (exposure < 15 || exposure > 35) continue
    const weights = [sharp, exposure, noise, 5, 5, 5]
    api.profiles.通用[0] = weights
    const pairs = values
      .map(([report, mos]) => [api.evaluateQuality({ report }).total, mos])
      .filter((p) => p[0] != null)
    const a = rank(pairs.map((p) => p[0])),
      b = rank(pairs.map((p) => p[1]))
    const dot = (a, b) => a.reduce((s, n, i) => s + n * b[i], 0)
    result.push({ weights, n: a.length, rho: +(dot(a, b) / Math.sqrt(dot(a, a) * dot(b, b))).toFixed(5) })
  }
console.log(
  JSON.stringify(
    result.sort((a, b) => b.rho - a.rho),
    null,
    2,
  ),
)
