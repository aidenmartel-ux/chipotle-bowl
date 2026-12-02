import { chromium } from 'playwright-core'

const url = process.env.CHIPOTLE_QA_URL ?? 'http://127.0.0.1:4173'
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true,
  args: ['--enable-webgl', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
const errors = []
page.on('pageerror', error => errors.push(error.message))
page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })

try {
  const seed = 'mob-rules'
  const key = `chipotle-bowl:save:v1:${seed}`
  const save = { version: 1, seed, terrainVersion: 3, edits: [], drops: [], chests: [], worldTimeSeconds: 400,
    inventory: { slots: Array(8).fill(null), inventory: Array(24).fill(null), crafting: Array(9).fill(null),
      cursor: null, cursorSource: null, selected: 0 },
    player: { x: 0.5, y: 18, z: 0.5, yaw: 0, pitch: 0 } }
  await page.addInitScript(({ key, payload }) => {
    if (sessionStorage.getItem('sheep-motion-fixture')) return
    localStorage.setItem(key, payload)
    sessionStorage.setItem('sheep-motion-fixture', '1')
  }, { key, payload: JSON.stringify(save) })
  await page.goto(url, { waitUntil: 'networkidle' })
  await page.evaluate(async () => {
    const moduleUrl = performance.getEntriesByType('resource').map(entry => entry.name)
      .find(name => name.includes('/src/entities/MobSystem.ts'))
    if (!moduleUrl) throw new Error('MobSystem module was not loaded')
    const { MobSystem } = await import(moduleUrl)
    window.__sheepMotion = []
    const original = MobSystem.prototype.update
    MobSystem.prototype.update = function (dt, player, night) {
      const damage = original.call(this, dt, player, night)
      const sheep = [...this.mobs.values()].find(mob => mob.kind === 'sheep' && (!window.__sheepId || mob.id === window.__sheepId))
      if (sheep && window.__sheepMotion.length < 600) {
        window.__sheepId = sheep.id
        window.__sheepMotion.push({ x: sheep.x, y: sheep.y, z: sheep.z, heading: sheep.heading })
      }
      return damage
    }
  })
  await page.locator('#seed').fill(seed)
  await page.locator('#seed-form button').click()
  await page.locator('#play').click()
  await page.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement)
  await page.waitForFunction(() => window.__sheepMotion?.length >= 400, undefined, { timeout: 20000 })
  const { trace, id } = await page.evaluate(() => ({ trace: window.__sheepMotion, id: window.__sheepId }))
  let maxVerticalStep = 0, maxTurnStep = 0
  for (let i = 1; i < trace.length; i++) {
    maxVerticalStep = Math.max(maxVerticalStep, Math.abs(trace[i].y - trace[i - 1].y))
    const turn = Math.atan2(Math.sin(trace[i].heading - trace[i - 1].heading), Math.cos(trace[i].heading - trace[i - 1].heading))
    maxTurnStep = Math.max(maxTurnStep, Math.abs(turn))
  }
  const travel = Math.hypot(trace.at(-1).x - trace[0].x, trace.at(-1).z - trace[0].z)
  if (!id || travel < 0.1 || maxVerticalStep > 0.051 || maxTurnStep <= 0 || maxTurnStep > 0.026 || errors.length) {
    throw new Error(`Natural sheep motion failed: ${JSON.stringify({ id, samples: trace.length, travel, maxVerticalStep, maxTurnStep, errors })}`)
  }
  console.log(JSON.stringify({ naturalSheepId: id, samples: trace.length, travel, maxVerticalStep, maxTurnStep, errors }))
} finally {
  await browser.close()
}
