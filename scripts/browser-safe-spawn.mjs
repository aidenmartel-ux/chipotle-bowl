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
  await page.goto(url, { waitUntil: 'networkidle' })
  const surface = await page.evaluate(async seed => {
    const { World } = await import('/src/world/World.ts')
    return new World(seed, 4).surfaceHeight(0, 0)
  }, seed)
  const save = { version: 1, seed, terrainVersion: 4,
    edits: Array.from({ length: 6 }, (_, depth) => [0, surface - depth, 0, 0]),
    drops: [], chests: [], worldTimeSeconds: 400,
    survival: { health: 20, hunger: 20, sprintExhaustion: 0, starvationTime: 0 },
    inventory: { slots: Array(8).fill(null), inventory: Array(24).fill(null), crafting: Array(9).fill(null),
      cursor: null, cursorSource: null, selected: 0 },
    player: { x: 0.5, y: 0, z: 0.5, yaw: 0, pitch: 0 } }
  await page.addInitScript(({ key, payload }) => {
    if (sessionStorage.getItem('safe-spawn-fixture')) return
    localStorage.setItem(key, payload)
    sessionStorage.setItem('safe-spawn-fixture', '1')
  }, { key, payload: JSON.stringify(save) })
  await page.reload({ waitUntil: 'networkidle' })
  await page.locator('#play').click()
  await page.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement)
  const status = await page.locator('#coordinates').innerText()
  const match = status.match(/X (-?\d+\.\d+) · Y (-?\d+\.\d+) · Z (-?\d+\.\d+)/)
  if (!match || Number(match[1]) === 0.5 && Number(match[3]) === 0.5 ||
    !status.includes('Saved player position was unsafe')) throw new Error(`Spawn remained over the mined hole: ${status}`)
  await page.waitForTimeout(1000)
  const settled = await page.locator('#coordinates').innerText()
  if (!settled.includes('Health 20/20')) throw new Error(`Safe spawn lost health: ${settled}`)
  await page.reload({ waitUntil: 'networkidle' })
  const restored = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), key)
  if (restored.player.x === 0.5 && restored.player.z === 0.5 || restored.survival.health !== 20 ||
    restored.edits.length !== 6) throw new Error('Reload lost the safe position, health, or mined edits')
  if (errors.length) throw new Error(`Browser errors: ${errors.join(' | ')}`)
  console.log(JSON.stringify({ surface, status, settled, reloadedPosition: restored.player, preservedEdits: restored.edits.length, errors }))
  await context.close()
} finally {
  await browser.close()
}
