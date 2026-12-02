import { chromium } from 'playwright-core'

const url = process.env.CHIPOTLE_QA_URL ?? 'http://127.0.0.1:4173'
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true,
  args: ['--enable-webgl', '--ignore-gpu-blocklist'] })
const errors = []
const seed = 'bed-qa'
const key = `chipotle-bowl:save:v1:${seed}`

async function open(time) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  const page = await context.newPage()
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
  const save = { version: 1, seed, terrainVersion: 3, edits: [[0, 18, -2, 26]], drops: [], chests: [], worldTimeSeconds: time,
    survival: { health: 12, hunger: 15, sprintExhaustion: 0, starvationTime: 0 },
    inventory: { slots: Array(8).fill(null), inventory: Array(24).fill(null), crafting: Array(9).fill(null),
      cursor: null, cursorSource: null, selected: 0 },
    player: { x: 0.5, y: 18, z: 0.5, yaw: 0, pitch: -0.4 } }
  await page.addInitScript(({ key, payload }) => {
    if (sessionStorage.getItem('bed-fixture')) return
    localStorage.setItem(key, payload)
    sessionStorage.setItem('bed-fixture', '1')
  }, { key, payload: JSON.stringify(save) })
  await page.goto(url, { waitUntil: 'networkidle' })
  await page.locator('#seed').fill(seed)
  await page.locator('#seed-form button').click()
  await page.locator('#play').click()
  await page.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement)
  await page.waitForFunction(() => document.querySelector('#coordinates')?.textContent?.includes('Target Cama'), undefined, { timeout: 5000 })
  return { context, page }
}

try {
  const day = await open(400)
  await day.page.locator('canvas').dispatchEvent('mousedown', { button: 2 })
  await day.page.waitForTimeout(500)
  const daySave = await day.page.evaluate(key => JSON.parse(localStorage.getItem(key)), key)
  if (daySave.worldTimeSeconds >= 1200 || daySave.survival.health !== 12) throw new Error('Daytime bed changed time or health')
  await day.context.close()

  const night = await open(1100)
  await night.page.locator('canvas').dispatchEvent('mousedown', { button: 2 })
  await night.page.waitForFunction(() => document.querySelector('#coordinates')?.textContent?.includes('Day 2 · 08:00'))
  await night.page.waitForFunction(key => JSON.parse(localStorage.getItem(key)).worldTimeSeconds >= 1600, key)
  const slept = await night.page.evaluate(key => JSON.parse(localStorage.getItem(key)), key)
  if (slept.survival.health !== 16 || slept.survival.hunger !== 15 || slept.edits[0]?.[3] !== 26) {
    throw new Error(`Sleep or bed save incorrect: ${JSON.stringify({ survival: slept.survival, edits: slept.edits })}`)
  }
  await night.page.reload({ waitUntil: 'networkidle' })
  await night.page.locator('#seed').fill(seed)
  await night.page.locator('#seed-form button').click()
  await night.page.locator('#play').click()
  await night.page.waitForFunction(() => document.querySelector('#coordinates')?.textContent?.includes('Target Cama'))
  if (!await night.page.locator('#coordinates').innerText().then(value => value.includes('Health 16/20'))) throw new Error('Sleep health did not survive reload')
  await night.context.close()

  const craftContext = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  const craftPage = await craftContext.newPage()
  craftPage.on('pageerror', error => errors.push(error.message))
  craftPage.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
  const craftSlots = Array(8).fill(null)
  craftSlots[0] = { item: 41, count: 3 }
  craftSlots[1] = { item: 40, count: 3 }
  const craftSave = { version: 1, seed, terrainVersion: 3, edits: [[0, 18, -2, 8]], drops: [], chests: [], worldTimeSeconds: 400,
    inventory: { slots: craftSlots, inventory: Array(24).fill(null), crafting: Array(9).fill(null),
      cursor: null, cursorSource: null, selected: 0 },
    player: { x: 0.5, y: 18, z: 0.5, yaw: 0, pitch: -0.4 } }
  await craftPage.addInitScript(({ key, payload }) => {
    if (sessionStorage.getItem('bed-craft-fixture')) return
    localStorage.setItem(key, payload)
    sessionStorage.setItem('bed-craft-fixture', '1')
  }, { key, payload: JSON.stringify(craftSave) })
  await craftPage.goto(url, { waitUntil: 'networkidle' })
  await craftPage.locator('#seed').fill(seed)
  await craftPage.locator('#seed-form button').click()
  await craftPage.locator('#play').click()
  await craftPage.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement)
  await craftPage.keyboard.press('KeyE')
  await craftPage.locator('[data-recipe="bed"]').click()
  if (await craftPage.locator('.pattern-cell .wool').count() !== 3 ||
    await craftPage.locator('.pattern-cell .planks').count() !== 3) throw new Error('Bed recipe preview was incorrect')
  await craftPage.locator('#craft-output').click()
  await craftPage.waitForFunction(() => [...document.querySelectorAll('[data-inventory-slot]')].some(slot => slot.getAttribute('title')?.includes('Cama ×1')))
  const crafted = await craftPage.evaluate(key => JSON.parse(localStorage.getItem(key)), key)
  if (![...crafted.inventory.slots, ...crafted.inventory.inventory].some(stack => stack?.item === 45)) {
    await craftPage.waitForFunction(key => [...JSON.parse(localStorage.getItem(key)).inventory.slots].some(stack => stack?.item === 45), key)
  }
  await craftContext.close()
  if (errors.length) throw new Error(`Browser errors: ${errors.join(' | ')}`)
  console.log(JSON.stringify({ daytimeBlocked: true, nightToMorning: true, healthRestored: true, bedAndStatsReloaded: true, woolToBedCrafted: true, errors }))
} finally {
  await browser.close()
}
