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
  const fixture = await page.evaluate(async () => {
    const { World } = await import('/src/world/World.ts')
    const { ElEmpleado } = await import('/src/entities/ElEmpleado.ts')
    const seed = 'empleado-browser-qa'
    const player = { x: 0.5, y: 18, z: 0.5 }
    const world = new World(seed, 5)
    world.generateRegion(-2, 1, -2, 1)
    const visible = (x, z) => world.containsCell(x, 1, z) && Math.floor(x / 16) <= 1 && Math.floor(z / 16) <= 1
    const edits = []
    const blocked = []
    for (const obstacle of ['water', 'wall', 'tree', 'hole']) {
      const candidate = new ElEmpleado(world, seed, player, 0, visible).state
      if (!candidate) throw new Error(`No candidate before ${obstacle}`)
      const x = Math.floor(candidate.x), z = Math.floor(candidate.z), floor = candidate.y - 1
      blocked.push({ obstacle, x, z, y: candidate.y })
      const put = (y, block) => {
        if (!world.setBlock(x, y, z, block)) throw new Error(`Could not make ${obstacle} at ${x},${y},${z}`)
        edits.push([x, y, z, block])
      }
      if (obstacle === 'water') put(floor, 24)
      if (obstacle === 'wall') { put(candidate.y, 3); put(candidate.y + 1, 3) }
      if (obstacle === 'tree') { put(candidate.y, 5); put(candidate.y + 1, 6) }
      if (obstacle === 'hole') for (let y = floor; y >= floor - 3; y--) put(y, 0)
    }
    const expected = new ElEmpleado(world, seed, player, 0, visible).state
    if (!expected) throw new Error('No safe arrival after obstacle edits')
    const save = { version: 1, seed, terrainVersion: 5, edits, drops: [], worldTimeSeconds: 400,
      inventory: { slots: Array(8).fill(null), inventory: Array(24).fill(null), crafting: Array(9).fill(null),
        cursor: null, cursorSource: null, selected: 0 },
      player: { ...player, yaw: 0, pitch: 0 } }
    localStorage.setItem(`chipotle-bowl:save:v1:${seed}`, JSON.stringify(save))
    return { seed, blocked, expected, editCount: edits.length }
  })
  await page.evaluate(async () => {
    const resources = performance.getEntriesByType('resource').map(entry => entry.name)
    const url = resources.find(name => name.includes('/src/entities/ElEmpleado.ts'))
    const { ElEmpleado } = await import(url)
    const original = ElEmpleado.prototype.update
    ElEmpleado.prototype.update = function (...args) {
      original.apply(this, args)
      window.__safetyFollower = this.state
    }
  })
  await page.locator('#seed').fill(fixture.seed)
  await page.locator('#seed-form button').click()
  await page.locator('#play').click()
  await page.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement && window.__safetyFollower)
  const result = await page.evaluate(() => ({ state: window.__safetyFollower,
    save: JSON.parse(localStorage.getItem('chipotle-bowl:save:v1:empleado-browser-qa')) }))
  const distance = Math.hypot(result.state.x - 0.5, result.state.z - 0.5)
  if (result.state.x !== fixture.expected.x || result.state.z !== fixture.expected.z ||
    fixture.blocked.some(candidate => candidate.x === Math.floor(result.state.x) && candidate.z === Math.floor(result.state.z)) ||
    distance < 18 || distance > 22 || result.save.edits.length !== fixture.editCount || errors.length)
    throw new Error(`Unsafe NPC arrival in Chrome: ${JSON.stringify({ fixture, result, distance, errors })}`)
  console.log(JSON.stringify({ blocked: fixture.blocked, safeArrival: result.state, distance,
    savedEdits: result.save.edits.length, errors }))
} finally {
  await browser.close()
}
