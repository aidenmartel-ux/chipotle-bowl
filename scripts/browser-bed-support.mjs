import { chromium } from 'playwright-core'

const url = process.env.CHIPOTLE_QA_URL ?? 'http://127.0.0.1:4173'
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true,
  args: ['--enable-webgl', '--ignore-gpu-blocklist'] })
const errors = []
const seed = 'chipotle-bowl'
const key = `chipotle-bowl:save:v1:${seed}`

try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  const page = await context.newPage()
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
  const save = { version: 1, seed, terrainVersion: 4,
    edits: [[0, 18, -3, 3], [0, 18, -4, 3], [0, 19, -3, 26], [0, 19, -4, 30]],
    drops: [], chests: [], worldTimeSeconds: 400,
    inventory: { slots: Array(8).fill(null), inventory: Array(24).fill(null), crafting: Array(9).fill(null),
      cursor: null, cursorSource: null, selected: 0 },
    player: { x: 0.5, y: 18, z: 0.5, yaw: 0, pitch: -0.45 } }
  await page.addInitScript(({ key, payload }) => {
    if (sessionStorage.getItem('bed-support-fixture')) return
    localStorage.setItem(key, payload)
    sessionStorage.setItem('bed-support-fixture', '1')
  }, { key, payload: JSON.stringify(save) })
  await page.goto(url, { waitUntil: 'networkidle' })
  await page.locator('#play').click()
  await page.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement)
  await page.waitForTimeout(400)
  const target = await page.locator('#coordinates').innerText()
  if (!target.includes('Target Piedra')) throw new Error(`Could not target the bed support: ${target}`)
  await page.locator('canvas').dispatchEvent('mousedown', { button: 0 })
  await page.waitForFunction(key => {
    const saved = JSON.parse(localStorage.getItem(key))
    return saved.edits?.some(edit => edit[0] === 0 && edit[1] === 18 && edit[2] === -3 && edit[3] === 0)
  }, key, { timeout: 10000 })
  await page.locator('canvas').dispatchEvent('mouseup', { button: 0 })
  const after = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), key)
  const bedEdits = after.edits.filter(edit => edit[1] === 19 && (edit[2] === -3 || edit[2] === -4))
  if (bedEdits.length !== 2 || bedEdits.some(edit => edit[3] !== 0)) throw new Error(`Bed stayed after its support was mined: ${JSON.stringify(bedEdits)}`)
  if (after.drops.filter(drop => drop.block === 26).length !== 1) throw new Error('Breaking bed support did not create exactly one bed drop')
  await page.reload({ waitUntil: 'networkidle' })
  const reloaded = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), key)
  if (reloaded.edits.filter(edit => edit[1] === 19 && (edit[2] === -3 || edit[2] === -4)).some(edit => edit[3] !== 0) ||
      reloaded.drops.filter(drop => drop.block === 26).length !== 1) throw new Error('Bed support mining did not persist after reload')
  if (errors.length) throw new Error(`Browser errors: ${errors.join(' | ')}`)
  console.log(JSON.stringify({ target, supportMined: true, bedRemoved: true, oneBedDrop: true, reloaded: true, errors }))
  await context.close()
} finally {
  await browser.close()
}
