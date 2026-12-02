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
  // Inject one controlled sheep within click range. The real Game mouse,
  // combat, loot, pickup, and save paths remain unchanged in this isolated context.
  await page.evaluate(async () => {
    const moduleUrl = performance.getEntriesByType('resource').map(entry => entry.name)
      .find(name => name.includes('/src/entities/MobSystem.ts'))
    if (!moduleUrl) throw new Error('MobSystem module was not loaded')
    const { MobSystem } = await import(moduleUrl)
    const original = MobSystem.prototype.update
    MobSystem.prototype.update = function (dt, player, night) {
      window.__qaSheepSystem = this
      const damage = original.call(this, dt, player, night)
      const id = '0,-1,sheep'
      if (!this.mobs.has(id) && !this.defeated.has(id) && player.z > -1) {
        this.mobs.set(id, { id, kind: 'sheep', x: 0.5, y: 18, z: -2, health: 5, phase: 0,
          attackDelay: 0, heading: 0, desiredHeading: 0, turnTime: 3 })
      }
      const sheep = this.mobs.get(id)
      if (sheep && player.z > -1) {
        sheep.x = 0.5
        sheep.y = 18
        sheep.z = -2
      }
      return damage
    }
  })
  await page.locator('#seed').fill(seed)
  await page.locator('#seed-form button').click()
  await page.locator('#play').click()
  await page.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement)
  await page.waitForTimeout(500)
  for (let hit = 0; hit < 3; hit++) {
    await page.locator('canvas').dispatchEvent('mousedown', { button: 0 })
    if (hit < 2) await page.waitForTimeout(900)
  }
  try {
    await page.waitForFunction(key => (JSON.parse(localStorage.getItem(key)).defeatedMobs ?? []).some(id => id.endsWith(',sheep')), key, { timeout: 8000 })
  } catch (error) {
    const state = await page.evaluate(key => ({ save: JSON.parse(localStorage.getItem(key)), status: document.querySelector('#coordinates')?.textContent,
      sheep: window.__qaSheepSystem?.mobs.get('0,-1,sheep'), mobCount: window.__qaSheepSystem?.mobs.size }), key)
    throw new Error(`Sheep defeat not saved: ${JSON.stringify({ state, errors })}`, { cause: error })
  }
  const defeated = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), key)
  if (defeated.inventory.slots[0]?.durability !== 57 || !defeated.loot.some(drop => drop.item === 41) ||
    !defeated.loot.some(drop => drop.item === 42)) throw new Error('Sheep combat did not wear sword or create both drops')
  await page.keyboard.down('KeyW')
  try {
    await page.waitForFunction(key => {
      const inventory = JSON.parse(localStorage.getItem(key)).inventory
      return [...inventory.slots, ...inventory.inventory].some(stack => stack?.item === 41) &&
        [...inventory.slots, ...inventory.inventory].some(stack => stack?.item === 42)
    }, key, { timeout: 10000 })
  } finally { await page.keyboard.up('KeyW') }
  if (errors.length) throw new Error(`Browser errors: ${errors.join(' | ')}`)
  console.log(JSON.stringify({ sheepDefeated: true, swordWear: true, woolAndMuttonPickedUp: true, errors }))
} finally {
  await browser.close()
}
