import { chromium } from 'playwright-core'

const url = process.env.CHIPOTLE_QA_URL ?? 'http://127.0.0.1:4174'
const seed = 'chipotle-bowl'
const key = `chipotle-bowl:save:v1:${seed}`
// A six-block-deep pond column in terrain version 5 for this seed.
const save = { version: 1, seed, terrainVersion: 5, edits: [], drops: [], chests: [], worldTimeSeconds: 400,
  inventory: { slots: Array(8).fill(null), inventory: Array(24).fill(null), crafting: Array(9).fill(null),
    cursor: null, cursorSource: null, selected: 0 },
  player: { x: -21.5, y: 7, z: -55.5, yaw: 0, pitch: 0 } }
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true,
  args: ['--enable-webgl', '--ignore-gpu-blocklist'] })
const errors = []

try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  const page = await context.newPage()
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
  await page.addInitScript(({ key, payload }) => {
    if (localStorage.getItem(key) === null) localStorage.setItem(key, payload)
  }, { key, payload: JSON.stringify(save) })
  await page.goto(url, { waitUntil: 'networkidle' })
  await page.locator('#play').click()
  await page.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement)
  await page.waitForFunction(() => document.querySelector('#coordinates')?.textContent?.includes('Swimming'))
  const before = await page.locator('#coordinates').innerText()
  const height = status => Number(status.match(/· Y ([-\d.]+)/)?.[1])
  await page.keyboard.down('Space')
  await page.waitForTimeout(1300)
  await page.keyboard.up('Space')
  const raised = await page.locator('#coordinates').innerText()
  if (height(raised) - height(before) < 2 || !raised.includes('Swimming')) {
    throw new Error(`Player did not rise through deep water: ${before} -> ${raised}`)
  }
  await page.keyboard.press('Digit2')
  await page.waitForFunction(key => JSON.parse(localStorage.getItem(key) ?? '{}').inventory?.selected === 1, key)
  await page.reload({ waitUntil: 'networkidle' })
  await page.locator('#play').click()
  await page.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement)
  const restored = await page.locator('#coordinates').innerText()
  const persisted = await page.evaluate(key => JSON.parse(localStorage.getItem(key) ?? '{}'), key)
  if (persisted.terrainVersion !== 5 || Math.abs(height(restored) - height(raised)) > 1 || errors.length) {
    throw new Error(`Deep-water save/reload failed: ${JSON.stringify({ raised, restored, terrainVersion: persisted.terrainVersion, errors })}`)
  }
  console.log(JSON.stringify({ before, raised, restored, terrainVersion: persisted.terrainVersion, errors }))
  await context.close()
} finally {
  await browser.close()
}
