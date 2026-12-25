// Run the application scoring functions unchanged on the measured images.
const fs = require('node:fs'),
  vm = require('node:vm'),
  exec = require('node:child_process').execFileSync
function load(version) {
  const file = 'Sources/UI/report.js'
  const code = version
    ? exec('git', ['show', version + ':' + file], { encoding: 'utf8' })
    : fs.readFileSync(file, 'utf8')
  return vm.runInNewContext(
    code + '\n;({evaluateQuality, aesthetic: typeof appearance==="function"? appearance:null})',
    { document: { addEventListener() {} } },
  )
}
const old = load('v0.3.2'),
  now = load()
const rows = JSON.parse(fs.readFileSync(0, 'utf8'))
const aesthetic = (r) =>
  r.utility || !Number.isFinite(r.aesthetics) ? null : Math.round((1 + r.aesthetics) * 50)
function rank(a) {
  const ids = a.map((_, i) => i).sort((i, j) => a[i] - a[j]),
    r = []
  for (let i = 0; i < ids.length; ) {
    let j = i + 1
    while (j < ids.length && a[ids[i]] === a[ids[j]]) j++
    for (let k = i; k < j; k++) r[ids[k]] = (i + j - ids.length) / 2
    i = j
  }
  return r
}
function rho(rows, idx) {
  let a = rank(rows.map((r) => r[idx])),
    b = rank(rows.map((r) => r[0]))
  let dot = (x, y) => x.reduce((s, v, i) => s + v * y[i], 0)
  return dot(a, b) / Math.sqrt(dot(a, a) * dot(b, b))
}
const round = (x) => +x.toFixed(4)
function describe(sample, art = false, boot = true) {
  const all = sample.map(({ mos, report }) => {
    if (!art) return [mos, old.evaluateQuality({ report }).total, now.evaluateQuality({ report }).total]
    const v = aesthetic(report)
    if (now.aesthetic && now.aesthetic(report) !== v) throw Error('inconsistent aesthetics')
    return [mos, v, v]
  })
  const data = all.filter((r) => r.every(Number.isFinite))
  const hist = (i) =>
    [0, 60, 70, 80, 90].map(
      (v, j) => data.filter((r) => r[i] >= v && r[i] < [60, 70, 80, 90, 101][j]).length,
    )
  const result = {
    matched: all.length,
    paired: data.length,
    unscored: all.length - data.length,
    oldRho: art ? undefined : round(rho(data, 1)),
    rho: round(rho(data, 2)),
    oldBins: art ? undefined : hist(1),
    bins: hist(2),
  }
  if (!boot) return result
  let seed = 350
  const stats = [],
    delta = []
  for (let i = 0; i < 1500; i++) {
    const sub = data.map(
      () =>
        data[
          Math.floor(((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296) * data.length)
        ],
    )
    const v = rho(sub, 2)
    stats.push(v)
    if (!art) delta.push(v - rho(sub, 1))
  }
  const ci = (d) => {
    d.sort((a, b) => a - b)
    return [round(d[37]), round(d[1462])]
  }
  result.ci95 = ci(stats)
  if (!art) result.delta95 = ci(delta)
  return result
}
const out = {}
const audit = rows.filter((r) => r.dataset === 'audit')
if (audit.length) out.audit = describe(audit)
const train = rows.filter((r) => r.group === 'training'),
  held = rows.filter((r) => ['validation', 'test'].includes(r.group)),
  aadb = rows.filter((r) => r.dataset === 'aadb')
if (train.length) out.training = describe(train, false, false)
if (held.length) {
  out.held = describe(held)
  out.test = describe(
    held.filter((r) => r.group === 'test'),
    false,
    false,
  )
  out.scenes = {}
  for (const scene of [...new Set(held.map((r) => r.report.scene))].sort()) {
    const group = held.filter((r) => r.report.scene === scene)
    out.scenes[scene] = group.length >= 20 ? describe(group, false, false) : { matched: group.length }
  }
}
if (aadb.length) {
  out.aadb = describe(aadb, true)
  out.aadb.utility = aadb.filter((r) => r.report.utility).length
  out.aadb.pass = out.aadb.paired >= 400 && out.aadb.ci95[0] > 0.3
}
console.log(JSON.stringify(out, null, 2))
