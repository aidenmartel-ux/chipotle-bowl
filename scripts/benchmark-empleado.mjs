import { chromium } from 'playwright-core'

const url = process.env.CHIPOTLE_QA_URL ?? 'http://127.0.0.1:4177'
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true,
  args: ['--enable-webgl', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
const errors = []
page.on('pageerror', error => errors.push(error.message))
page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })

try {
  await page.goto(url, { waitUntil: 'networkidle' })
  await page.evaluate(async () => {
    const resources = performance.getEntriesByType('resource').map(entry => entry.name)
    const gameUrl = resources.find(name => name.includes('/src/app/Game.ts'))
    const visualUrl = resources.find(name => name.includes('/src/render/EmpleadoVisual.ts'))
    if (!gameUrl || !visualUrl) throw new Error('Game and NPC modules were not loaded')
    const [{ Game }, { EmpleadoVisual }] = await Promise.all([import(gameUrl), import(visualUrl)])
    const summary = Object.getOwnPropertyDescriptor(Game.prototype, 'summary')
    Object.defineProperty(Game.prototype, 'summary', { ...summary, get() {
      window.__benchmarkGame = this
      return summary.get.call(this)
    } })
    window.__showEmpleado = true
    const original = EmpleadoVisual.prototype.update
    EmpleadoVisual.prototype.update = function (state, visible) {
      original.call(this, state, visible && window.__showEmpleado)
    }
  })
  await page.locator('#seed').fill('empleado-benchmark')
  await page.locator('#seed-form button').click()
  await page.locator('#play').click()
  await page.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement && window.__benchmarkGame?.follower?.state)
  const info = await page.evaluate(() => {
    const game = window.__benchmarkGame
    const npc = game.follower.state
    const player = game.player.position
    game.yaw = Math.atan2(-(npc.x - player.x), -(npc.z - player.z))
    game.pitch = Math.atan2(npc.y + 1.3 - player.y - 1.62, Math.hypot(npc.x - player.x, npc.z - player.z))
    const gl = document.querySelector('canvas').getContext('webgl2')
    const debug = gl?.getExtension('WEBGL_debug_renderer_info')
    return { browser: navigator.userAgent, renderer: debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : null,
      viewport: `${innerWidth}x${innerHeight}`, npcDistance: Math.hypot(npc.x - player.x, npc.z - player.z) }
  })
  await page.waitForTimeout(400)
  const inView = await page.evaluate(() => {
    const game = window.__benchmarkGame
    const npc = game.follower.state
    const direction = { x: npc.x - game.camera.position.x, y: npc.y + 1.2 - game.camera.position.y,
      z: npc.z - game.camera.position.z }
    const forward = game.camera.getWorldDirection(new (game.camera.position.constructor)())
    return (forward.x * direction.x + forward.y * direction.y + forward.z * direction.z) /
      Math.hypot(direction.x, direction.y, direction.z) > 0.95
  })
  if (!inView) throw new Error('NPC was not in the camera view for the benchmark')

  async function sample(visible) {
    await page.evaluate(value => { window.__showEmpleado = value }, visible)
    await page.waitForTimeout(250)
    return page.evaluate(async visible => {
      const frames = []
      await new Promise(resolve => {
        let start = null
        const frame = time => {
          if (start === null) start = time
          frames.push(time)
          if (time - start < 4000) requestAnimationFrame(frame)
          else resolve()
        }
        requestAnimationFrame(frame)
      })
      const durations = frames.slice(1).map((time, index) => time - frames[index]).sort((a, b) => a - b)
      const percentile = fraction => durations[Math.min(durations.length - 1, Math.ceil(fraction * durations.length) - 1)]
      return { visible, frames: durations.length, averageFps: Number((durations.length * 1000 / (frames.at(-1) - frames[0])).toFixed(1)),
        medianMs: Number(percentile(0.5).toFixed(1)), p95Ms: Number(percentile(0.95).toFixed(1)),
        p99Ms: Number(percentile(0.99).toFixed(1)), worstMs: Number(durations.at(-1).toFixed(1)),
        over50Ms: durations.filter(ms => ms >= 50).length }
    }, visible)
  }
  const samples = [await sample(false), await sample(true), await sample(false)]
  if (errors.length || samples.some(result => result.frames < 30))
    throw new Error(`NPC benchmark failed: ${JSON.stringify({ info, samples, errors })}`)
  console.log(JSON.stringify({ info, inView, samples, errors }))
} finally {
  await browser.close()
}
