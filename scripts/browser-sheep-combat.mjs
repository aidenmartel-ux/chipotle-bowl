import { chromium } from 'playwright-core'

const url = process.env.CHIPOTLE_QA_URL ?? 'http://127.0.0.1:4173'
const kind = process.env.CHIPOTLE_ANIMAL_KIND ?? 'sheep'
const health = { sheep: 5, chicken: 3, cow: 7 }[kind]
const drops = { sheep: [41, 42], chicken: [46, 47], cow: [48, 49] }[kind]
if (!health || !drops) throw new Error(`Unsupported QA animal: ${kind}`)
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true,
  args: ['--enable-webgl', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
const errors = []
page.on('pageerror', error => errors.push(error.message))
page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })

try {
  const seed = 'mob-rules'
  const key = `chipotle-bowl:save:v1:${seed}`
  const slots = Array(8).fill(null)
  slots[0] = { item: 11, count: 1, durability: 60 }
  const save = { version: 1, seed, terrainVersion: 3, edits: [], drops: [], chests: [], worldTimeSeconds: 400,
    inventory: { slots, inventory: Array(24).fill(null), crafting: Array(9).fill(null), cursor: null, cursorSource: null, selected: 0 },
    player: { x: 0.5, y: 18, z: 0.5, yaw: 0, pitch: -0.32 } }
  await page.addInitScript(({ key, payload }) => {
    if (sessionStorage.getItem('combat-fixture')) return
    localStorage.setItem(key, payload)
    sessionStorage.setItem('combat-fixture', '1')
  }, { key, payload: JSON.stringify(save) })
  await page.goto(url, { waitUntil: 'networkidle' })
  // Inject one controlled animal within click range. The real Game mouse,
  // combat, loot, pickup, and save paths remain unchanged in this isolated context.
  await page.evaluate(async ({ kind, health }) => {
    const moduleUrl = performance.getEntriesByType('resource').map(entry => entry.name)
      .find(name => name.includes('/src/entities/MobSystem.ts'))
    if (!moduleUrl) throw new Error('MobSystem module was not loaded')
    const { MobSystem } = await import(moduleUrl)
    const original = MobSystem.prototype.update
    MobSystem.prototype.update = function (dt, player, night) {
      window.__qaAnimalSystem = this
      const damage = original.call(this, dt, player, night)
      const id = `0,-1,${kind}`
      if (!this.mobs.has(id) && !this.defeated.has(id) && player.z > -1) {
        this.mobs.set(id, { id, kind, x: 0.5, y: 18, z: -2, health, phase: 0,
          attackDelay: 0, heading: 0, desiredHeading: 0, turnTime: 3 })
      }
      const animal = this.mobs.get(id)
      if (animal && player.z > -1) {
        animal.x = 0.5
        animal.y = 18
        animal.z = -2
      }
      return damage
    }
  }, { kind, health })
  await page.locator('#seed').fill(seed)
  await page.locator('#seed-form button').click()
  await page.locator('#play').click()
  await page.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement)
  await page.waitForTimeout(500)
  const hits = Math.ceil(health / 4)
  for (let hit = 0; hit < hits; hit++) {
    await page.locator('canvas').dispatchEvent('mousedown', { button: 0 })
    if (hit < hits - 1) await page.waitForTimeout(900)
  }
  try {
    await page.waitForFunction(({ key, kind }) => (JSON.parse(localStorage.getItem(key)).defeatedMobs ?? []).some(id => id.endsWith(`,${kind}`)), { key, kind }, { timeout: 8000 })
  } catch (error) {
    const state = await page.evaluate(({ key, kind }) => ({ save: JSON.parse(localStorage.getItem(key)), status: document.querySelector('#coordinates')?.textContent,
      animal: window.__qaAnimalSystem?.mobs.get(`0,-1,${kind}`), mobCount: window.__qaAnimalSystem?.mobs.size }), { key, kind })
    throw new Error(`${kind} defeat not saved: ${JSON.stringify({ state, errors })}`, { cause: error })
  }
  const defeated = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), key)
  if (defeated.inventory.slots[0]?.durability !== 60 - hits ||
    drops.some(item => defeated.loot.filter(drop => drop.item === item).length !== 1))
    throw new Error(`${kind} combat did not wear the sword or create exactly one of each drop`)
  await page.keyboard.down('KeyW')
  try {
    await page.waitForFunction(({ key, drops }) => {
      const inventory = JSON.parse(localStorage.getItem(key)).inventory
      return drops.every(item => [...inventory.slots, ...inventory.inventory].some(stack => stack?.item === item))
    }, { key, drops }, { timeout: 10000 })
  } finally { await page.keyboard.up('KeyW') }
  await page.reload({ waitUntil: 'networkidle' })
  await page.locator('#seed').fill(seed)
  await page.locator('#seed-form button').click()
  await page.locator('#play').click()
  await page.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement)
  await page.keyboard.press('Digit2')
  await page.waitForFunction(({ key, kind, drops }) => {
    const save = JSON.parse(localStorage.getItem(key) ?? '{}')
    const stacks = [...(save.inventory?.slots ?? []), ...(save.inventory?.inventory ?? [])]
    return save.inventory?.selected === 1 && save.defeatedMobs?.includes(`0,-1,${kind}`) &&
      drops.every(item => stacks.some(stack => stack?.item === item))
  }, { key, kind, drops }, { timeout: 8000 })
  if (errors.length) throw new Error(`Browser errors: ${errors.join(' | ')}`)
  console.log(JSON.stringify({ kind, defeated: true, hits, swordWear: true, dropsPickedUp: drops, reloaded: true, errors }))
} finally {
  await browser.close()
}
