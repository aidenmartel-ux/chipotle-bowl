import { chromium } from 'playwright-core'

const url = process.env.CHIPOTLE_QA_URL ?? 'http://127.0.0.1:4173'
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true,
  args: ['--enable-webgl', '--ignore-gpu-blocklist'] })
const errors = []
const seed = 'chipotle-bowl'
const key = `chipotle-bowl:save:v1:${seed}`

function fixture(player, worldTimeSeconds, survival, item) {
  const slots = Array(8).fill(null)
  if (item) slots[0] = { item, count: 2 }
  return { version: 1, seed, terrainVersion: 3, edits: [], drops: [], chests: [], worldTimeSeconds, survival,
    inventory: { slots, inventory: Array(24).fill(null), crafting: Array(9).fill(null), cursor: null, cursorSource: null, selected: 0 }, player }
}

async function open(saved) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  const page = await context.newPage()
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
  await page.addInitScript(({ key, payload }) => {
    if (sessionStorage.getItem('survival-fixture')) return
    localStorage.setItem(key, payload)
    sessionStorage.setItem('survival-fixture', '1')
  }, { key, payload: JSON.stringify(saved) })
  await page.goto(url, { waitUntil: 'networkidle' })
  await page.locator('#play').click()
  await page.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement)
  return { page, context }
}

try {
  const basePlayer = { x: 0.5, y: 18, z: 0.5, yaw: 0, pitch: 0 }
  const food = await open(fixture(basePlayer, 400, { health: 14, hunger: 5, sprintExhaustion: 0, starvationTime: 0 }, 42))
  const initialBars = await food.page.evaluate(() => ({ health: document.querySelector('#health-bar')?.getAttribute('aria-valuenow'),
    hunger: document.querySelector('#hunger-bar')?.getAttribute('aria-valuenow'),
    healthLabel: document.querySelector('#health-bar')?.getAttribute('aria-label'),
    hungerLabel: document.querySelector('#hunger-bar')?.getAttribute('aria-label'),
    labels: [...document.querySelectorAll('.survival-stat > span')].map(label => label.textContent),
    visible: getComputedStyle(document.querySelector('#survival-bars')).display !== 'none' }))
  if (initialBars.health !== '14' || initialBars.hunger !== '5' || !initialBars.visible ||
    initialBars.healthLabel !== 'Salud' || initialBars.hungerLabel !== 'Hambre' ||
    initialBars.labels.join(',') !== 'SALUD,HAMBRE') throw new Error(`Survival bars did not show Spanish labels and saved values: ${JSON.stringify(initialBars)}`)
  await food.page.setViewportSize({ width: 375, height: 600 })
  const compact = await food.page.evaluate(() => {
    const bounds = selector => {
      const { left, right, top, bottom } = document.querySelector(selector).getBoundingClientRect()
      return { left, right, top, bottom }
    }
    return { status: bounds('#play-hud'), bars: bounds('#survival-bars'), hotbar: bounds('#block-palette') }
  })
  if (compact.bars.left < 0 || compact.bars.right > 375 || compact.status.bottom > compact.bars.top ||
    compact.bars.bottom > compact.hotbar.top) throw new Error(`Survival HUD overlapped at 375 × 600: ${JSON.stringify(compact)}`)
  await food.page.setViewportSize({ width: 1280, height: 720 })
  await food.page.locator('canvas').dispatchEvent('mousedown', { button: 2 })
  await food.page.waitForFunction(() => document.querySelector('#coordinates')?.textContent?.includes('Hunger 9/20'))
  await food.page.waitForFunction(() => document.querySelector('#hunger-bar')?.getAttribute('aria-valuenow') === '9')
  await food.page.waitForFunction(key => JSON.parse(localStorage.getItem(key)).inventory.slots[0].count === 1, key)
  const ate = await food.page.evaluate(key => JSON.parse(localStorage.getItem(key)).inventory.slots[0].count, key)
  if (ate !== 1) throw new Error(`Food was not consumed exactly once: ${ate}`)
  await food.page.reload({ waitUntil: 'networkidle' })
  const reloaded = await food.page.evaluate(key => JSON.parse(localStorage.getItem(key)), key)
  if (reloaded.survival.hunger !== 9 || reloaded.survival.health !== 14) throw new Error('Player survival did not persist after reload')
  await food.page.locator('#play').click()
  await food.page.waitForFunction(() => document.querySelector('#health-bar')?.getAttribute('aria-valuenow') === '14' &&
    document.querySelector('#hunger-bar')?.getAttribute('aria-valuenow') === '9')
  await food.context.close()

  const locator = await browser.newPage()
  await locator.goto(url, { waitUntil: 'networkidle' })
  const nearby = await locator.evaluate(async seed => {
    const { World } = await import('/src/world/World.ts')
    const { MobSystem } = await import('/src/entities/MobSystem.ts')
    const world = new World(seed, 3)
    world.generateRegion(-3, 3, -3, 3)
    for (let z = -1; z <= 1; z++) for (let x = -1; x <= 1; x++) {
      const px = x * 16 + 0.5
      const pz = z * 16 + 0.5
      const y = world.surfaceHeight(Math.floor(px), Math.floor(pz)) + 1
      if (world.getBlock(Math.floor(px), y, Math.floor(pz)) !== 0 || world.getBlock(Math.floor(px), y + 1, Math.floor(pz)) !== 0) continue
      const mobs = new MobSystem(world, seed)
      mobs.update(1 / 60, { x: px, y, z: pz }, true)
      const zombie = [...mobs.mobs.values()].find(mob => mob.kind === 'zombie' && Math.hypot(mob.x - px, mob.z - pz) < 11)
      if (zombie) return { player: { x: px, y, z: pz, yaw: 0, pitch: 0 }, zombie: { x: zombie.x, z: zombie.z } }
    }
    return null
  }, seed)
  await locator.close()
  if (!nearby) throw new Error('Could not find a safe deterministic nighttime encounter')
  const night = await open(fixture(nearby.player, 1100, { health: 20, hunger: 20, sprintExhaustion: 0, starvationTime: 0 }))
  await night.page.waitForFunction(() => /Health (1[0-9]|[1-9])\/20/.test(document.querySelector('#coordinates')?.textContent ?? ''), undefined, { timeout: 15000 })
  const status = await night.page.locator('#coordinates').innerText()
  const health = Number(status.match(/Health (\d+)\/20/)?.[1])
  await night.page.waitForFunction(health => document.querySelector('#health-bar')?.getAttribute('aria-valuenow') === String(health), health)
  if (await night.page.locator('#hunger-bar').getAttribute('aria-valuenow') !== '20') throw new Error('Mob attack changed hunger bar')
  if (!status.includes('Hunger 20/20')) throw new Error(`Mob attack incorrectly changed player hunger: ${status}`)
  await night.context.close()
  if (errors.length) throw new Error(`Browser errors: ${errors.join(' | ')}`)
  console.log(JSON.stringify({ food: 'consumed and saved', nightEncounter: nearby, playerDamage: status.match(/Health \d+\/20/)?.[0], mobHunger: 'not present', errors }))
} finally {
  await browser.close()
}
