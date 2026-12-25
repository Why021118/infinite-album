const { chromium } = require('playwright-core')
;(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true })
  try {
    const tab = await browser.newPage({ viewport: { width: 1380, height: 860 } })
    await tab.goto('file://' + process.cwd() + '/.build/portable/index.html')
    await tab.evaluate(async () => {
      await ready
      choose(pics[0].id, 2)
    })
    await tab.waitForFunction(() => base && p.report)
    const session = await tab.context().newCDPSession(tab)
    const result = []
    for (let n = 0; n < 50; n++) {
      const ms = await tab.evaluate(async (n) => {
        const t = performance.now()
        choose(pics[n % pics.length].id, 2)
        while (!base || !p.report) await new Promise((r) => setTimeout(r, 10))
        for (let i = 0; i < 100; i++) {
          p.opts.ev = (i % 20) - 10
          draftPaint()
        }
        paint()
        return Math.round(performance.now() - t)
      }, n)
      await session.send('HeapProfiler.collectGarbage')
      const memory = await session.send('Runtime.getHeapUsage')
      result.push({
        steps: (n + 1) * 100,
        ms,
        usedJSBytes: memory.usedSize,
        backingBytes: memory.backingStorageSize,
      })
    }
    console.log(JSON.stringify(result, null, 2))
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error(e.message.slice(0, 200))
  process.exitCode = 1
})
