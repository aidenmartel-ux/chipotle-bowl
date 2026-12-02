import { chromium } from 'playwright-core'

const url = process.env.CHIPOTLE_QA_URL ?? 'http://127.0.0.1:4179'
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true,
  args: ['--enable-webgl', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
const errors = []
page.on('pageerror', error => errors.push(error.message))
page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })

try {
  const seed = 'boss-browser-qa'
  const key = `chipotle-bowl:save:v1:${seed}`
  const slots = Array(8).fill(null)
  slots[0] = { item: 50, count: 1, durability: 250 }
  const save = { version: 1, seed, terrainVersion: 3, edits: [], drops: [], chests: [], worldTimeSeconds: 400,
    inventory: { slots, inventory: Array(24).fill(null), crafting: Array(9).fill(null), cursor: null, cursorSource: null, selected: 0 },
    player: { x: 0.5, y: 18, z: 0.5, yaw: 0, pitch: -0.32 }, boss: { health: 18, defeated: false } }
  await page.addInitScript(({ key, payload }) => {
    if (sessionStorage.getItem('boss-fixture')) return
    localStorage.setItem(key, payload)
    sessionStorage.setItem('boss-fixture', '1')
  }, { key, payload: JSON.stringify(save) })
  await page.goto(url, { waitUntil: 'networkidle' })
  const instrument = () => page.evaluate(async () => {
    const moduleUrl = performance.getEntriesByType('resource').map(entry => entry.name)
      .find(name => name.includes('/src/entities/ElEmpleado.ts'))
    if (!moduleUrl) throw new Error('Boss module was not loaded')
    const { ElEmpleado } = await import(moduleUrl)
    const original = ElEmpleado.prototype.update
    ElEmpleado.prototype.update = function (dt, player, yaw, pitch) {
      window.__qaBoss = this
      if (!this.__qaPlaced && this.state && !this.defeated) {
        this.current = { ...this.current, x: 0.5, y: 18, z: -2, heading: Math.PI / 2 }
        this.combatTime = 10
        this.__qaPlaced = true
      }
      return original.call(this, dt, player, yaw, pitch)
    }
  })
  await instrument()
  await page.locator('#seed').fill(seed)
  await page.locator('#seed-form button').click()
  await page.locator('#play').click()
  await page.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement)
  await page.waitForFunction(() => window.__qaBoss?.health === 18)
  if (await page.locator('#boss-bar').count() !== 0) throw new Error('Boss health was exposed in the gameplay HUD')
  await page.locator('canvas').dispatchEvent('mousedown', { button: 0 })
  await page.waitForFunction(key => JSON.parse(localStorage.getItem(key) ?? '{}').boss?.health === 9, key, { timeout: 5000 })
  await page.reload({ waitUntil: 'networkidle' })
  await instrument()
  await page.locator('#seed').fill(seed)
  await page.locator('#seed-form button').click()
  await page.locator('#play').click()
  await page.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement)
  await page.waitForFunction(() => window.__qaBoss?.health === 9)
  if (await page.locator('#boss-bar').count() !== 0) throw new Error('Boss health was exposed after reload')
  await page.locator('canvas').dispatchEvent('mousedown', { button: 0 })
  await page.locator('canvas').dispatchEvent('mousedown', { button: 0 })
  await page.waitForFunction(key => JSON.parse(localStorage.getItem(key) ?? '{}').boss?.defeated === true, key, { timeout: 5000 })
  const defeated = await page.evaluate(key => ({ save: JSON.parse(localStorage.getItem(key)),
    npcCount: [...document.querySelectorAll('canvas')].length }), key)
  if (defeated.save.boss.health !== 0 || defeated.save.inventory.slots[0]?.durability !== 248 ||
    defeated.save.loot.filter(drop => drop.item === 51).length !== 1)
    throw new Error(`Boss combat failed: ${JSON.stringify(defeated)}`)
  await page.keyboard.down('KeyW')
  try {
    await page.waitForFunction(key => {
      const save = JSON.parse(localStorage.getItem(key) ?? '{}')
      return [...(save.inventory?.slots ?? []), ...(save.inventory?.inventory ?? [])].some(stack => stack?.item === 51)
    }, key, { timeout: 10000 })
  } finally { await page.keyboard.up('KeyW') }
  await page.reload({ waitUntil: 'networkidle' })
  await page.locator('#seed').fill(seed)
  await page.locator('#seed-form button').click()
  await page.locator('#play').click()
  await page.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement)
  await page.waitForTimeout(700)
  const reloaded = await page.evaluate(key => ({ save: JSON.parse(localStorage.getItem(key)), bossHudCount: document.querySelectorAll('#boss-bar').length }), key)
  if (!reloaded.save.boss?.defeated || reloaded.bossHudCount !== 0 ||
    ![...reloaded.save.inventory.slots, ...reloaded.save.inventory.inventory].some(stack => stack?.item === 51))
    throw new Error(`Boss defeat did not persist: ${JSON.stringify(reloaded)}`)
  if (errors.length) throw new Error(`Chrome errors: ${errors.join(' | ')}`)
  console.log(JSON.stringify({ firstHitDamage: 9, partialHealthReload: true, duplicateHitPrevented: true, uniqueReward: true, reloadedDefeat: true, errors }))
} finally { await browser.close() }
