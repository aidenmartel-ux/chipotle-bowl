import { chromium } from 'playwright-core'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

const url = process.env.CHIPOTLE_QA_URL ?? 'http://127.0.0.1:4173'
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true,
  args: ['--enable-webgl', '--ignore-gpu-blocklist'] })
const errors = []

try {
  const locator = await browser.newPage()
  await locator.goto(url, { waitUntil: 'networkidle' })
  const site = await locator.evaluate(async () => {
    const { World } = await import('/src/world/World.ts')
    const world = new World('chipotle-bowl', 4)
    const site = world.villageSite(-1, -1)
    return site && { ...site, approachY: site.base - 2 }
  })
  await locator.close()
  if (!site) throw new Error('Fresh-world meadow has no refined village site')
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  const page = await context.newPage()
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
  const seed = 'chipotle-bowl'
  const key = `chipotle-bowl:save:v1:${seed}`
  const save = { version: 1, seed, terrainVersion: 4, edits: [], drops: [], chests: [], worldTimeSeconds: 400,
    inventory: { slots: Array(8).fill(null), inventory: Array(24).fill(null), crafting: Array(9).fill(null),
      cursor: null, cursorSource: null, selected: 0 },
    player: { x: site.x + 8.5, y: site.approachY, z: site.z + 16.5, yaw: 0, pitch: 0.04 } }
  await page.addInitScript(({ key, payload }) => {
    if (sessionStorage.getItem('village-v4-fixture')) return
    localStorage.setItem(key, payload)
    sessionStorage.setItem('village-v4-fixture', '1')
  }, { key, payload: JSON.stringify(save) })
  await page.goto(url, { waitUntil: 'networkidle' })
  await page.locator('#play').click()
  await page.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement)
  await page.waitForTimeout(500)
  const screenshot = join(tmpdir(), 'chipotle-village-v4.png')
  await page.screenshot({ path: screenshot })
  const before = await page.locator('#coordinates').innerText()
  await page.keyboard.down('KeyW')
  await page.waitForTimeout(850)
  await page.keyboard.up('KeyW')
  const after = await page.locator('#coordinates').innerText()
  if (before === after) throw new Error('Player could not walk toward the house')
  await page.keyboard.down('KeyW')
  for (let step = 0; step < 8; step++) {
    await page.keyboard.down('Space')
    await page.waitForTimeout(100)
    await page.keyboard.up('Space')
    await page.waitForTimeout(550)
  }
  await page.keyboard.up('KeyW')
  const reached = await page.locator('#coordinates').innerText()
  const reachedZ = Number(reached.match(/Z (-?\d+\.\d+)/)?.[1])
  if (!(reachedZ <= site.z + 10.5)) throw new Error(`Player could not climb village approach: ${reached}`)
  if (errors.length) throw new Error(`Browser errors: ${errors.join(' | ')}`)
  await context.close()
  const houses = []
  for (const house of [{ x: 3.5, z: 8.5, insideZ: 5.9 }, { x: 13.5, z: 9.5, insideZ: 7.9 }]) {
    const houseContext = await browser.newContext({ viewport: { width: 1280, height: 720 } })
    try {
      const housePage = await houseContext.newPage()
      housePage.on('pageerror', error => errors.push(error.message))
      housePage.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
      const houseSave = { ...save, player: { x: site.x + house.x, y: site.base + 1, z: site.z + house.z, yaw: 0, pitch: 0 } }
      await housePage.addInitScript(({ key, payload }) => localStorage.setItem(key, payload), { key, payload: JSON.stringify(houseSave) })
      await housePage.goto(url, { waitUntil: 'networkidle' })
      await housePage.locator('#play').click()
      await housePage.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement)
      await housePage.keyboard.down('KeyW')
      await housePage.waitForTimeout(1300)
      await housePage.keyboard.up('KeyW')
      const inside = await housePage.locator('#coordinates').innerText()
      const insideZ = Number(inside.match(/Z (-?\d+\.\d+)/)?.[1])
      if (!(insideZ <= site.z + house.insideZ)) throw new Error(`Player did not enter house at X ${house.x}: ${inside}`)
      await housePage.keyboard.press('KeyE')
      await housePage.locator('#inventory-panel[aria-hidden="false"]').waitFor()
      const station = await housePage.locator('#crafting-title').innerText()
      if (!station.includes('Workbench crafting') || errors.length) throw new Error(`House workbench unavailable: ${JSON.stringify({ station, errors })}`)
      houses.push({ inside, station })
    } finally {
      await houseContext.close()
    }
  }
  console.log(JSON.stringify({ site, before, after, reached, houses, screenshot, errors }))
} finally {
  await browser.close()
}
