import { chromium } from 'playwright-core'

const url = process.env.CHIPOTLE_QA_URL ?? 'http://127.0.0.1:4173'
const executablePath = process.env.CHIPOTLE_CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const browser = await chromium.launch({ executablePath, headless: true,
  args: ['--enable-webgl', '--ignore-gpu-blocklist', '--enable-precise-memory-info'] })
const errors = []

function percentile(sorted, fraction) {
  return sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * fraction) - 1)]
}

async function countDrawCalls(page) {
  return page.evaluate(async () => {
    const gl = document.querySelector('canvas')?.getContext('webgl2')
    if (!gl) throw new Error('WebGL2 context was unavailable')
    let calls = 0
    let frames = 0
    const names = ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']
    const originals = names.map(name => [name, gl[name]])
    for (const [name, original] of originals) gl[name] = (...args) => { calls++; return original.apply(gl, args) }
    let active = true
    const frame = () => { if (active) { frames++; requestAnimationFrame(frame) } }
    requestAnimationFrame(frame)
    try { await new Promise(resolve => setTimeout(resolve, 1000)) }
    finally {
      active = false
      for (const [name, original] of originals) gl[name] = original
    }
    return { calls, frames, callsPerFrame: Number((calls / frames).toFixed(1)) }
  })
}

try {
  const results = []
  for (const count of [36, 200, 500, 1000]) {
    const seed = `perf-drops-${count}`
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } })
    const page = await context.newPage()
    page.on('pageerror', error => errors.push(error.message))
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
    await page.addInitScript(({ seed, count }) => {
      const drops = Array.from({ length: count }, (_, index) => ({ block: 2,
        position: { x: index % 20 - 9.5, y: 20 + Math.floor(index / 200), z: -4.5 - Math.floor(index / 20) % 10 },
        velocityY: 0, age: 1 }))
      const save = { version: 1, seed, edits: [], drops, chests: [], worldTimeSeconds: 400,
        inventory: { slots: Array(8).fill(null), inventory: Array(24).fill(null), crafting: Array(9).fill(null),
          cursor: null, cursorSource: null, selected: 0 },
        player: { x: 0.5, y: 18, z: 0.5, yaw: 0, pitch: 0 } }
      const key = `chipotle-bowl:save:v1:${seed}`
      if (localStorage.getItem(key) === null) localStorage.setItem(key, JSON.stringify(save))
    }, { seed, count })
    await page.goto(url, { waitUntil: 'networkidle' })
    await page.locator('#seed').fill(seed)
    await page.locator('#seed-form button').click()
    await page.locator('#play').click()
    await page.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement)
    await page.waitForTimeout(500)
    const raw = await page.evaluate(async () => {
      const before = performance.memory?.usedJSHeapSize ?? null
      const frames = []
      let active = true
      const frame = time => { if (active) { frames.push(time); requestAnimationFrame(frame) } }
      requestAnimationFrame(frame)
      await new Promise(resolve => setTimeout(resolve, 4000))
      active = false
      return { frames, before, after: performance.memory?.usedJSHeapSize ?? null,
        status: document.querySelector('#coordinates')?.textContent }
    })
    const durations = raw.frames.slice(1).map((time, index) => time - raw.frames[index])
    const sorted = [...durations].sort((a, b) => a - b)
    const remaining = await page.evaluate(seed => JSON.parse(localStorage.getItem(`chipotle-bowl:save:v1:${seed}`)).drops.length, seed)
    const drawCalls = await countDrawCalls(page)
    results.push({ drops: count, remaining, frames: durations.length,
      averageFps: Number((durations.length * 1000 / (raw.frames.at(-1) - raw.frames[0])).toFixed(1)),
      p95Ms: Number(percentile(sorted, 0.95).toFixed(1)), p99Ms: Number(percentile(sorted, 0.99).toFixed(1)),
      maxMs: Number(sorted.at(-1).toFixed(1)), over50Ms: durations.filter(ms => ms >= 50).length,
      heapBeforeMiB: raw.before === null ? null : Number((raw.before / 1048576).toFixed(1)),
      heapAfterMiB: raw.after === null ? null : Number((raw.after / 1048576).toFixed(1)), drawCalls, status: raw.status })
    await context.close()
  }
  if (errors.length) throw new Error(`Browser errors: ${errors.join(' | ')}`)
  console.log(JSON.stringify({ chromeVersion: browser.version(), results, browserErrors: errors.length }, null, 2))
} finally {
  await browser.close()
}
