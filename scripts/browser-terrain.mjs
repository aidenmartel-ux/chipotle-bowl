import { chromium } from 'playwright-core'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

const url = process.env.CHIPOTLE_QA_URL ?? 'http://127.0.0.1:4173'
const executablePath = process.env.CHIPOTLE_CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const browser = await chromium.launch({ executablePath, headless: true, args: ['--enable-webgl', '--ignore-gpu-blocklist'] })
const errors = []
const seed = 'chipotle-bowl'

function fixture(player, terrainVersion = 2) {
  return { version: 1, seed, ...(terrainVersion === null ? {} : { terrainVersion }), edits: [], drops: [], chests: [], worldTimeSeconds: 400,
    inventory: { slots: Array(8).fill(null), inventory: Array(24).fill(null), crafting: Array(9).fill(null),
      cursor: null, cursorSource: null, selected: 0 }, player }
}

async function openAt(player, terrainVersion = 2) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  const page = await context.newPage()
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
  await page.addInitScript(({ key, payload }) => {
    if (sessionStorage.getItem('terrain-fixture')) return
    localStorage.setItem(key, payload)
    sessionStorage.setItem('terrain-fixture', '1')
  }, {
    key: `chipotle-bowl:save:v1:${seed}`, payload: JSON.stringify(fixture(player, terrainVersion)),
  })
  await page.goto(url, { waitUntil: 'networkidle' })
  await page.locator('#play').click()
  await page.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement)
  await page.waitForTimeout(500)
  return { page, context }
}

try {
  const locatorContext = await browser.newContext()
  const locatorPage = await locatorContext.newPage()
  await locatorPage.goto(url, { waitUntil: 'networkidle' })
  const landmarks = await locatorPage.evaluate(async seed => {
    const { World } = await import('/src/world/World.ts')
    const world = new World(seed, 2)
    const caves = []
    for (let z = -2; z <= 2; z++) for (let x = -2; x <= 2; x++) {
      const cave = world.caveEntrance(x, z)
      if (cave) caves.push(cave)
    }
    caves.sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))
    const village = world.villageSite(-1, -1)
    world.generateRegion(-3, -1, -3, -1)
    let exterior = null
    if (village) for (let z = village.z + 7; z <= village.z + 13 && !exterior; z++) {
      const x = village.x + 2
      const ground = world.surfaceHeight(x, z)
      if (world.getBlock(x, ground + 1, z) === 0 && world.getBlock(x, ground + 2, z) === 0) exterior = { x, z, y: ground + 1 }
    }
    const oldWorld = new World(seed)
    oldWorld.generateRegion(-3, -1, -3, -1)
    let legacyPlayer = null
    if (village) for (let dz = 1; dz <= 3 && !legacyPlayer; dz++) for (let dx = 1; dx <= 3 && !legacyPlayer; dx++) {
      const x = village.x + dx
      const z = village.z + dz
      const y = oldWorld.surfaceHeight(x, z) + 1
      if (oldWorld.getBlock(x, y, z) === 0 && oldWorld.getBlock(x, y + 1, z) === 0) legacyPlayer = { x: x + 0.5, y, z: z + 0.5, yaw: 0, pitch: 0 }
    }
    const network = new World(seed, 3)
    const openings = []
    for (let z = -4; z <= 3; z++) for (let x = -4; x <= 3; x++) {
      const site = network.caveEntrance(x, z)
      if (site) openings.push(site)
    }
    const networkEntrance = openings.sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0] ?? null
    return { village, cave: caves[0] ?? null, exterior, legacyPlayer, networkEntrance }
  }, seed)
  await locatorContext.close()
  if (!landmarks.village || !landmarks.cave || !landmarks.exterior || !landmarks.legacyPlayer) throw new Error(`Expected seeded village and cave: ${JSON.stringify(landmarks)}`)

  const village = landmarks.village
  const villageRun = await openAt({ x: village.x + 2.5, y: village.base + 1, z: village.z + 2.5, yaw: 0, pitch: 0 })
  const villageStatus = await villageRun.page.locator('#coordinates').innerText()
  if (!villageStatus.includes('Target Tablones sombríos')) throw new Error(`Village wall was not visible to the player: ${villageStatus}`)
  const villageScreenshot = join(tmpdir(), 'chipotle-new-village.png')
  await villageRun.page.screenshot({ path: villageScreenshot })
  await villageRun.page.reload({ waitUntil: 'networkidle' })
  await villageRun.page.locator('#play').click()
  await villageRun.page.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement)
  await villageRun.page.waitForTimeout(300)
  const villageReload = await villageRun.page.locator('#coordinates').innerText()
  if (!villageReload.includes('Target Tablones sombríos')) throw new Error(`Village was lost after reload: ${villageReload}`)
  await villageRun.page.evaluate(() => document.exitPointerLock())
  await villageRun.page.locator('#menu').waitFor({ state: 'visible' })
  const villageGuide = await villageRun.page.locator('#world-summary').innerText()
  const villageDistance = Number(villageGuide.match(new RegExp(`Village X ${village.x}, Z ${village.z} \\((\\d+) blocks`))?.[1])
  if (!Number.isFinite(villageDistance) || villageDistance > 8)
    throw new Error(`Paused village guide did not use the player's location: ${villageGuide}`)
  await villageRun.context.close()

  const exterior = landmarks.exterior
  const exteriorRun = await openAt({ x: exterior.x + 0.5, y: exterior.y, z: exterior.z + 0.5, yaw: 0, pitch: -0.12 })
  const exteriorStatus = await exteriorRun.page.locator('#coordinates').innerText()
  if (exteriorStatus.includes('Saved player position was unsafe')) throw new Error(`Village exterior fixture was unsafe: ${exteriorStatus}`)
  const exteriorScreenshot = join(tmpdir(), 'chipotle-new-village-exterior.png')
  await exteriorRun.page.screenshot({ path: exteriorScreenshot })
  await exteriorRun.page.keyboard.down('KeyW')
  await exteriorRun.page.waitForTimeout(900)
  await exteriorRun.page.keyboard.up('KeyW')
  await exteriorRun.page.keyboard.down('Space')
  await exteriorRun.page.keyboard.down('KeyW')
  await exteriorRun.page.waitForTimeout(1000)
  await exteriorRun.page.keyboard.up('KeyW')
  await exteriorRun.page.keyboard.up('Space')
  const enteredStatus = await exteriorRun.page.locator('#coordinates').innerText()
  const enteredZ = Number(enteredStatus.match(/· Z ([-\d.]+)/)?.[1])
  if (!Number.isFinite(enteredZ) || enteredZ >= village.z + 4.5) throw new Error(`Village doorway was not walkable: ${exteriorStatus} -> ${enteredStatus}`)
  await exteriorRun.context.close()

  const legacyRun = await openAt(landmarks.legacyPlayer, null)
  const legacyStatus = await legacyRun.page.locator('#coordinates').innerText()
  if (legacyStatus.includes('Saved player position was unsafe') || legacyStatus.includes('Target Tablones sombríos')) throw new Error(`Legacy terrain did not remain safe and unchanged: ${legacyStatus}`)
  await legacyRun.page.evaluate(() => document.exitPointerLock())
  await legacyRun.page.locator('#menu').waitFor({ state: 'visible' })
  const legacyGuide = await legacyRun.page.locator('#world-summary').innerText()
  if (!legacyGuide.includes('Original landscape') || legacyGuide.includes('Village X')) throw new Error(`Legacy guide changed terrain identity: ${legacyGuide}`)
  await legacyRun.context.close()

  const freshContext = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  const freshPage = await freshContext.newPage()
  freshPage.on('pageerror', error => errors.push(error.message))
  freshPage.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
  await freshPage.goto(url, { waitUntil: 'networkidle' })
  await freshPage.locator('#seed').fill('terrain-fresh')
  await freshPage.locator('#seed-form button').click()
  await freshPage.locator('#play').click()
  await freshPage.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement)
  await freshPage.keyboard.press('Digit1')
  await freshPage.waitForFunction(() => JSON.parse(localStorage.getItem('chipotle-bowl:save:v1:terrain-fresh') ?? '{}').terrainVersion === 5)
  const freshWorldSavedTerrainVersion = await freshPage.evaluate(() => JSON.parse(localStorage.getItem('chipotle-bowl:save:v1:terrain-fresh')).terrainVersion)
  await freshContext.close()

  const networkEntrance = landmarks.networkEntrance
  if (!networkEntrance) throw new Error('Version 3 generated no surface cave opening')
  const networkRun = await openAt({ x: networkEntrance.x + 0.5, y: networkEntrance.ground, z: networkEntrance.z + 0.5, yaw: -Math.PI / 2, pitch: -0.1 }, 3)
  const networkStart = await networkRun.page.locator('#coordinates').innerText()
  await networkRun.page.keyboard.down('KeyW')
  await networkRun.page.waitForTimeout(1800)
  await networkRun.page.keyboard.up('KeyW')
  const networkEnd = await networkRun.page.locator('#coordinates').innerText()
  const networkBefore = networkStart.match(/X ([-\d.]+) · Y ([-\d.]+)/)?.slice(1).map(Number)
  const networkAfter = networkEnd.match(/X ([-\d.]+) · Y ([-\d.]+)/)?.slice(1).map(Number)
  if (!networkBefore || !networkAfter || networkAfter[0] - networkBefore[0] < 5 || networkBefore[1] - networkAfter[1] < 2)
    throw new Error(`Network entrance was not descendable: ${networkStart} -> ${networkEnd}`)
  await networkRun.context.close()

  const cave = landmarks.cave
  const yaw = Math.atan2(-cave.directionX, -cave.directionZ)
  const caveRun = await openAt({ x: cave.x + 0.5, y: cave.ground - 1, z: cave.z + 0.5, yaw, pitch: -0.05 })
  const caveStart = await caveRun.page.locator('#coordinates').innerText()
  const caveScreenshot = join(tmpdir(), 'chipotle-new-cave.png')
  await caveRun.page.screenshot({ path: caveScreenshot })
  await caveRun.page.keyboard.down('KeyW')
  await caveRun.page.waitForTimeout(1800)
  await caveRun.page.keyboard.up('KeyW')
  const caveEnd = await caveRun.page.locator('#coordinates').innerText()
  const start = caveStart.match(/X ([-\d.]+) · Y ([-\d.]+) · Z ([-\d.]+)/)?.slice(1).map(Number)
  const end = caveEnd.match(/X ([-\d.]+) · Y ([-\d.]+) · Z ([-\d.]+)/)?.slice(1).map(Number)
  if (!start || !end || Math.hypot(end[0] - start[0], end[2] - start[2]) < 3 || end[1] > start[1] - 1) {
    throw new Error(`Cave entrance was not descendable: ${caveStart} -> ${caveEnd}`)
  }
  await caveRun.context.close()
  if (errors.length) throw new Error(`Browser errors: ${errors.join(' | ')}`)
  console.log(JSON.stringify({ landmarks, villageStatus, villageReload, villageGuide, exteriorStatus, enteredStatus, legacyStatus, legacyGuide, caveStart, caveEnd, networkEntrance, networkStart, networkEnd,
    villageScreenshot, exteriorScreenshot, caveScreenshot, freshWorldSavedTerrainVersion, pageErrors: 0, consoleErrors: 0 }, null, 2))
} finally {
  await browser.close()
}
