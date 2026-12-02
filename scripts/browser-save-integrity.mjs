import { chromium } from 'playwright-core'

const url = process.env.CHIPOTLE_QA_URL ?? 'http://127.0.0.1:4173'
const executablePath = process.env.CHIPOTLE_CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const browser = await chromium.launch({ executablePath, headless: true, args: ['--enable-webgl', '--ignore-gpu-blocklist'] })
const errors = []
const saveKey = seed => `chipotle-bowl:save:v1:${seed}`

function fixture(seed = 'chipotle-bowl') {
  return {
    version: 1, seed, edits: [], drops: [], worldTimeSeconds: 900,
    inventory: {
      slots: Array(8).fill(null), inventory: Array(24).fill(null), crafting: Array(9).fill(null),
      cursor: null, cursorSource: null, selected: 0,
    },
    player: { x: 0.5, y: 18, z: 0.5, yaw: 0, pitch: 0 },
  }
}

async function pageIn(context) {
  const page = await context.newPage()
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
  return page
}

async function selectSeed(page, seed) {
  await page.locator('#seed').fill(seed)
  await page.locator('#seed-form button').click()
  await page.waitForFunction(expected => document.querySelector('#coordinates')?.textContent?.includes(`Seed ${expected}`), seed)
}

try {
  const corruptContext = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  const corruptPage = await pageIn(corruptContext)
  const corruptSeed = 'integrity-broken'
  const corruptRaw = '{incomplete save'
  await corruptPage.addInitScript(({ key, raw }) => {
    if (localStorage.getItem(key) === null) localStorage.setItem(key, raw)
  }, { key: saveKey(corruptSeed), raw: corruptRaw })
  await corruptPage.goto(url, { waitUntil: 'networkidle' })
  await selectSeed(corruptPage, corruptSeed)
  const warning = await corruptPage.locator('#coordinates').innerText()
  if (!warning.includes('Invalid save; original will be backed up')) throw new Error(`Invalid save warning was missing: ${warning}`)
  await corruptPage.locator('#play').click()
  await corruptPage.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement)
  await corruptPage.keyboard.press('Digit2')
  await corruptPage.waitForFunction(key => {
    const raw = localStorage.getItem(key)
    try { return JSON.parse(raw).inventory.selected === 1 } catch { return false }
  }, saveKey(corruptSeed))
  const backup = await corruptPage.evaluate(key => {
    const backupKey = Object.keys(localStorage).find(candidate => candidate.startsWith(`${key}:invalid-backup:`))
    return backupKey ? { key: backupKey, value: localStorage.getItem(backupKey) } : null
  }, saveKey(corruptSeed))
  if (!backup || backup.value !== corruptRaw) throw new Error('Original malformed save was overwritten without a backup')

  await corruptPage.evaluate(() => document.exitPointerLock())
  await corruptPage.waitForFunction(() => document.pointerLockElement === null)
  await selectSeed(corruptPage, 'integrity-other')
  const otherStatus = await corruptPage.locator('#coordinates').innerText()
  if (!otherStatus.includes('Day 1 · 08:00') || !otherStatus.includes('Empty hand')) throw new Error(`New seed inherited another world's state: ${otherStatus}`)
  await selectSeed(corruptPage, corruptSeed)
  const restoredSelection = await corruptPage.locator('.palette-slot.selected').getAttribute('data-slot')
  if (restoredSelection !== '1') throw new Error(`Saved selection did not survive seed switching: ${restoredSelection}`)
  await corruptPage.locator('#play').click()
  await corruptPage.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement)
  await corruptPage.reload({ waitUntil: 'networkidle' })
  await selectSeed(corruptPage, corruptSeed)
  if (await corruptPage.locator('.palette-slot.selected').getAttribute('data-slot') !== '1') throw new Error('Active-game reload lost the selected slot')
  await corruptContext.close()

  const toolContext = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  const toolPage = await pageIn(toolContext)
  const wornSave = fixture()
  wornSave.inventory.slots[0] = { item: 17, count: 1, durability: 25 }
  await toolPage.addInitScript(payload => {
    const key = 'chipotle-bowl:save:v1:chipotle-bowl'
    if (localStorage.getItem(key) === null) localStorage.setItem(key, JSON.stringify(payload))
  }, wornSave)
  await toolPage.goto(url, { waitUntil: 'networkidle' })
  await toolPage.locator('#play').click()
  await toolPage.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement)
  await toolPage.keyboard.press('KeyE')
  await toolPage.locator('#inventory-panel').waitFor({ state: 'visible' })
  await toolPage.locator('#manual-mode').click()
  await toolPage.locator('[data-inventory-slot="0"]').click()
  await toolPage.locator('[data-craft-slot="0"]').click()
  await toolPage.keyboard.press('KeyE')
  await toolPage.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement)
  await toolPage.reload({ waitUntil: 'networkidle' })
  const wornAfter = await toolPage.evaluate(key => JSON.parse(localStorage.getItem(key) ?? '{}').inventory, saveKey('chipotle-bowl'))
  if (wornAfter.slots[0]?.item !== 17 || wornAfter.slots[0]?.durability !== 25 || wornAfter.crafting.some(Boolean)) {
    throw new Error(`Closing the grid changed the worn tool: ${JSON.stringify(wornAfter)}`)
  }
  await toolContext.close()

  const fullContext = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  const fullPage = await pageIn(fullContext)
  const fullSave = fixture()
  fullSave.inventory.slots = Array.from({ length: 8 }, () => ({ item: 2, count: 64 }))
  fullSave.inventory.inventory = Array.from({ length: 24 }, () => ({ item: 2, count: 64 }))
  fullSave.inventory.cursor = { item: 3, count: 1 }
  fullSave.inventory.cursorSource = 0
  await fullPage.addInitScript(payload => {
    const key = 'chipotle-bowl:save:v1:chipotle-bowl'
    if (localStorage.getItem(key) === null) localStorage.setItem(key, JSON.stringify(payload))
  }, fullSave)
  await fullPage.goto(url, { waitUntil: 'networkidle' })
  await fullPage.locator('#play').click()
  await fullPage.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement)
  await fullPage.keyboard.press('KeyE')
  await fullPage.locator('#inventory-panel').waitFor({ state: 'visible' })
  await fullPage.keyboard.press('KeyE')
  await fullPage.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement)
  await fullPage.reload({ waitUntil: 'networkidle' })
  const fullAfter = await fullPage.evaluate(key => JSON.parse(localStorage.getItem(key) ?? '{}').inventory, saveKey('chipotle-bowl'))
  if (fullAfter.cursor?.item !== 3 || fullAfter.cursor.count !== 1 || fullAfter.slots[0]?.count !== 64 || fullAfter.cursorSource !== 0) {
    throw new Error(`Full-inventory close lost the held item: ${JSON.stringify(fullAfter)}`)
  }
  await fullContext.close()

  const dropContext = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  const dropPage = await pageIn(dropContext)
  const nearExpiry = fixture()
  nearExpiry.drops = [{ block: 5, position: { x: 0.5, y: 18.14, z: -1.5 }, velocityY: 0, age: 119.8 }]
  await dropPage.addInitScript(payload => {
    const key = 'chipotle-bowl:save:v1:chipotle-bowl'
    if (localStorage.getItem(key) === null) localStorage.setItem(key, JSON.stringify(payload))
  }, nearExpiry)
  await dropPage.goto(url, { waitUntil: 'networkidle' })
  await dropPage.locator('#play').click()
  await dropPage.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement)
  await dropPage.waitForFunction(key => JSON.parse(localStorage.getItem(key) ?? '{}').drops?.length === 0, saveKey('chipotle-bowl'), { timeout: 5000 })
  await dropPage.reload({ waitUntil: 'networkidle' })
  const dropsAfter = await dropPage.evaluate(key => JSON.parse(localStorage.getItem(key) ?? '{}').drops, saveKey('chipotle-bowl'))
  if (dropsAfter?.length !== 0) throw new Error(`Expired drop returned after reload: ${JSON.stringify(dropsAfter)}`)
  await dropContext.close()

  if (errors.length) throw new Error(`Browser errors: ${JSON.stringify(errors)}`)
  console.log(JSON.stringify({ invalidSaveBackedUp: true, seedIsolationAndActiveReload: true, wornToolGridReload: true, fullInventoryCursorPreserved: true, expiredDropStayedGone: true, browserErrors: errors.length }, null, 2))
} finally {
  await browser.close()
}
