import { chromium } from 'playwright-core'

const url = process.env.CHIPOTLE_QA_URL ?? 'http://127.0.0.1:4173'
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true,
  args: ['--enable-webgl', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
const errors = []
page.on('pageerror', error => errors.push(error.message))
page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })

try {
  await page.goto(url, { waitUntil: 'networkidle' })
  await page.evaluate(async () => {
    const url = performance.getEntriesByType('resource').map(entry => entry.name)
      .find(name => name.includes('/src/render/MobVisuals.ts'))
    if (!url) throw new Error('MobVisuals module was not loaded')
    const { MobVisuals } = await import(url)
    window.__animalsVisible = true
    window.__animalCount = 0
    const original = MobVisuals.prototype.update
    MobVisuals.prototype.update = function (mobs, dt) {
      const list = [...mobs]
      window.__animalCount = list.filter(mob => mob.kind !== 'zombie').length
      return original.call(this, window.__animalsVisible ? list : [], dt)
    }
  })
  await page.locator('#seed').fill('cow-herd')
  await page.locator('#seed-form button').click()
  await page.locator('#play').click()
  await page.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement)
  await page.waitForFunction(() => window.__animalCount >= 6, undefined, { timeout: 12000 })
  const info = await page.evaluate(() => {
    const canvas = document.querySelector('canvas')
    const gl = canvas.getContext('webgl2')
    const debug = gl?.getExtension('WEBGL_debug_renderer_info')
    return { userAgent: navigator.userAgent, renderer: debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : null,
      viewport: `${innerWidth}x${innerHeight}`, animals: window.__animalCount }
  })
  async function sample(visible) {
    await page.evaluate(value => { window.__animalsVisible = value }, visible)
    await page.waitForTimeout(250)
    return page.evaluate(async visible => {
      const times = []
      await new Promise(resolve => {
        let started = null
        const frame = timestamp => {
          if (started === null) started = timestamp
          times.push(timestamp)
          if (timestamp - started < 4000) requestAnimationFrame(frame)
          else resolve()
        }
        requestAnimationFrame(frame)
      })
      const durations = times.slice(1).map((time, index) => time - times[index]).sort((a, b) => a - b)
      const percentile = fraction => durations[Math.min(durations.length - 1, Math.ceil(fraction * durations.length) - 1)]
      return { visible, frames: durations.length, averageFps: Number((durations.length * 1000 / (times.at(-1) - times[0])).toFixed(1)),
        medianMs: Number(percentile(0.5).toFixed(1)), p95Ms: Number(percentile(0.95).toFixed(1)),
        p99Ms: Number(percentile(0.99).toFixed(1)), worstMs: Number(durations.at(-1).toFixed(1)),
        over50Ms: durations.filter(ms => ms >= 50).length, animals: window.__animalCount }
    }, visible)
  }
  const samples = [await sample(false), await sample(true), await sample(false)]
  if (errors.length || samples.some(result => result.frames < 30 || result.animals < 6))
    throw new Error(`Animal frame pacing benchmark failed: ${JSON.stringify({ info, samples, errors })}`)
  console.log(JSON.stringify({ info, samples, errors }))
} finally {
  await browser.close()
}
