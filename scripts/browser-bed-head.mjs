import { chromium } from 'playwright-core'

const url = process.env.CHIPOTLE_QA_URL ?? 'http://127.0.0.1:4173'
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true,
  args: ['--enable-webgl', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
const errors = []
page.on('pageerror', error => errors.push(error.message))
page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })

try {
  const seed = 'chipotle-bowl'
  const key = `chipotle-bowl:save:v1:${seed}`
  const save = { version: 1, seed, terrainVersion: 4,
    edits: [[2, 17, -4, 3], [0, 18, -3, 3], [0, 19, -3, 26], [0, 19, -4, 30]], drops: [], chests: [], worldTimeSeconds: 1100,
    inventory: { slots: Array(8).fill(null), inventory: Array(24).fill(null), crafting: Array(9).fill(null),
      cursor: null, cursorSource: null, selected: 0 },
    player: { x: 2.5, y: 18, z: -3.5, yaw: Math.PI / 2, pitch: -0.1 } }
  await page.addInitScript(({ key, payload }) => localStorage.setItem(key, payload), { key, payload: JSON.stringify(save) })
  await page.goto(url, { waitUntil: 'networkidle' })
  await page.locator('#play').click()
  await page.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement)
  try {
    await page.waitForFunction(() => document.querySelector('#coordinates')?.textContent?.includes('Target Cama'), undefined, { timeout: 5000 })
  } catch (error) {
    throw new Error(`Could not target head half: ${await page.locator('#coordinates').innerText()}; errors=${JSON.stringify(errors)}`, { cause: error })
  }
  await page.locator('canvas').dispatchEvent('mousedown', { button: 2 })
  await page.waitForFunction(key => JSON.parse(localStorage.getItem(key)).worldTimeSeconds >= 1600, key)
  const slept = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), key)
  if (!slept.edits.some(edit => edit[3] === 26) || !slept.edits.some(edit => edit[3] === 30)) {
    throw new Error('Sleeping from the head changed a bed half')
  }
  await page.locator('canvas').dispatchEvent('mousedown', { button: 0 })
  await page.waitForFunction(key => {
    const data = JSON.parse(localStorage.getItem(key))
    return data.edits.some(edit => edit[0] === 0 && edit[1] === 19 && edit[2] === -3 && edit[3] === 0) &&
      data.edits.some(edit => edit[0] === 0 && edit[1] === 19 && edit[2] === -4 && edit[3] === 0)
  }, key, { timeout: 10000 })
  await page.locator('canvas').dispatchEvent('mouseup', { button: 0 })
  const mined = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), key)
  if (mined.drops?.filter(drop => drop.block === 26).length !== 1 || errors.length) {
    throw new Error(`Head-half mining failed: ${JSON.stringify({ drops: mined.drops, errors })}`)
  }
  console.log(JSON.stringify({ headHalfTargeted: true, nightSleep: true, bothHalvesMined: true, oneBedDrop: true, errors }))
} finally {
  await browser.close()
}
