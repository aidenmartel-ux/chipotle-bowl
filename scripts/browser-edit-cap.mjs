import { chromium } from 'playwright-core'

const url = process.env.CHIPOTLE_QA_URL ?? 'http://127.0.0.1:4173'
const seed = 'chipotle-bowl'
const key = `chipotle-bowl:save:v1:${seed}`
const edits = [[0, 18, -3, 3]]
for (let y = 20; y < 23 && edits.length < 100_000; y++) {
  for (let x = 64; x < 256 && edits.length < 100_000; x++) {
    for (let z = 64; z < 256 && edits.length < 100_000; z++) edits.push([x, y, z, 3])
  }
}
const save = {
  version: 1, seed, terrainVersion: 4, edits, drops: [], chests: [], worldTimeSeconds: 400,
  inventory: { slots: [{ item: 2, count: 2 }, { item: 10, count: 1, durability: 60 }, ...Array(6).fill(null)],
    inventory: Array(24).fill(null), crafting: Array(9).fill(null), cursor: null, cursorSource: null, selected: 0 },
  player: { x: 0.5, y: 18, z: 0.5, yaw: 0, pitch: -0.2 },
}
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true,
  args: ['--enable-webgl', '--ignore-gpu-blocklist'] })
const errors = []
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  const page = await context.newPage()
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
  await page.addInitScript(({ key, payload }) => localStorage.setItem(key, payload), { key, payload: JSON.stringify(save) })
  await page.goto(url, { waitUntil: 'networkidle' })
  await page.locator('#play').click()
  await page.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement)
  await page.waitForFunction(() => document.querySelector('#coordinates')?.textContent?.includes('Target Piedra'))
  await page.locator('canvas').dispatchEvent('mousedown', { button: 2 })
  await page.waitForFunction(() => document.querySelector('#coordinates')?.textContent?.includes('World edit limit reached'))
  const rejected = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), key)
  if (rejected.inventory.slots[0]?.count !== 2 || rejected.edits.length !== 100_000 ||
    rejected.edits.some(edit => edit[0] === 0 && edit[1] === 18 && edit[2] === -2)) {
    throw new Error('Rejected placement changed inventory or saved world')
  }
  await page.keyboard.press('Digit2')
  await page.locator('canvas').dispatchEvent('mousedown', { button: 0 })
  await page.waitForFunction(key => {
    const current = JSON.parse(localStorage.getItem(key))
    return current.edits.length === 100_000 && current.edits[0]?.[3] === 0
  }, key, { timeout: 10000 })
  await page.locator('canvas').dispatchEvent('mouseup', { button: 0 })
  const after = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), key)
  if (after.inventory.slots[1]?.durability !== 59 || errors.length) {
    throw new Error(`Existing edit mining failed: ${JSON.stringify({ tool: after.inventory.slots[1], errors })}`)
  }
  console.log(JSON.stringify({ rejectedPlacement: true, minedExistingEdit: true, edits: after.edits.length,
    toolDurability: after.inventory.slots[1].durability, errors }))
  await context.close()
} finally {
  await browser.close()
}
