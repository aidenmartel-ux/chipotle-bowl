import { chromium } from 'playwright-core'

const url = process.env.CHIPOTLE_QA_URL ?? 'http://127.0.0.1:4177'
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true,
  args: ['--enable-webgl', '--ignore-gpu-blocklist'] })
const context = await browser.newContext({ viewport: { width: 1280, height: 720 } })
const page = await context.newPage()
const errors = []
page.on('pageerror', error => errors.push(error.message))
page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })

async function instrument() {
  await page.evaluate(async () => {
    const resources = performance.getEntriesByType('resource').map(entry => entry.name)
    const followerUrl = resources.find(name => name.includes('/src/entities/ElEmpleado.ts'))
    const visualUrl = resources.find(name => name.includes('/src/render/EmpleadoVisual.ts'))
    if (!followerUrl || !visualUrl) throw new Error('El Empleado modules were not loaded')
    const [{ ElEmpleado }, { EmpleadoVisual }] = await Promise.all([import(followerUrl), import(visualUrl)])
    window.__empleadoTrace = []
    window.__relocationEvents = []
    window.__empleadoInstances = new Set()
    const updateFollower = ElEmpleado.prototype.update
    ElEmpleado.prototype.update = function (...args) {
      const before = this.state
      const beforeRelocations = this.relocations
      const beforeGround = before ? this.groundAt(before.x, before.z, before.y) : null
      const beforeActive = before ? this.visibleCell(Math.floor(before.x), Math.floor(before.z)) : false
      updateFollower.apply(this, args)
      if (this.relocations !== beforeRelocations) window.__relocationEvents.push({ before, after: this.state,
        beforeGround, beforeActive, player: args[1] })
      window.__empleadoInstances.add(this)
      window.__empleado = { state: this.state, relocations: this.relocations }
      if (this.state && window.__empleadoTrace.length < 2000)
        window.__empleadoTrace.push({ x: this.state.x, y: this.state.y, z: this.state.z, heading: this.state.heading,
          moving: this.state.moving,
          relocations: this.relocations, playerX: args[1].x, playerZ: args[1].z, yaw: args[2],
          feetBlock: this.world.getBlock(Math.floor(this.state.x), Math.floor(this.state.y), Math.floor(this.state.z)),
          headBlock: this.world.getBlock(Math.floor(this.state.x), Math.floor(this.state.y + 1.5), Math.floor(this.state.z)) })
    }
    const updateVisual = EmpleadoVisual.prototype.update
    EmpleadoVisual.prototype.update = function (...args) {
      updateVisual.apply(this, args)
      const character = this.scene.getObjectByName('Herobrine')
      window.__empleadoVisual = { count: this.scene.children.filter(part => part.name === 'Herobrine').length,
        visible: character?.visible, parts: character?.children.map(part => part.name) ?? [] }
    }
  })
}

function playerFromHud(text) {
  const match = text.match(/X (-?\d+\.\d+) · Y (-?\d+\.\d+) · Z (-?\d+\.\d+)/)
  if (!match) throw new Error(`Player coordinates unavailable: ${text}`)
  return { x: Number(match[1]), y: Number(match[2]), z: Number(match[3]) }
}
function distance(a, b) { return Math.hypot(a.x - b.x, a.z - b.z) }

try {
  await page.goto(url, { waitUntil: 'networkidle' })
  await instrument()
  await page.locator('#seed').fill('empleado-browser-qa')
  await page.locator('#seed-form button').click()
  await page.locator('#play').click()
  await page.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement)
  await page.waitForFunction(() => window.__empleado?.state && window.__empleadoVisual?.count === 1)
  const initial = await page.evaluate(() => ({ npc: window.__empleado.state, visual: window.__empleadoVisual }))
  const initialPlayer = playerFromHud(await page.locator('#coordinates').innerText())
  const initialDistance = distance(initial.npc, initialPlayer)
  if (initialDistance < 18 || initialDistance > 22 || initial.visual.count !== 1 ||
    !['black-shirt', 'brown-apron', 'pepper-emblem', 'square-head', 'glowing-eye', 'Herobrine name'].every(part => initial.visual.parts.includes(part)))
    throw new Error(`Unsafe or incomplete first appearance: ${JSON.stringify({ initial, initialPlayer, initialDistance })}`)

  await page.keyboard.down('KeyW')
  await page.waitForTimeout(6000)
  await page.keyboard.up('KeyW')
  const afterTravel = await page.evaluate(() => ({ npc: window.__empleado.state, visual: window.__empleadoVisual,
    trace: window.__empleadoTrace, instances: window.__empleadoInstances.size, events: window.__relocationEvents }))
  const traveledPlayer = playerFromHud(await page.locator('#coordinates').innerText())
  const traveledDistance = distance(afterTravel.npc, traveledPlayer)
  const npcTravel = distance(initial.npc, afterTravel.npc)
  const maxStep = afterTravel.trace.slice(1).reduce((max, point, index) =>
    Math.max(max, distance(point, afterTravel.trace[index])), 0)
  const continuous = afterTravel.trace.slice(1).flatMap((point, index) =>
    point.relocations === afterTravel.trace[index].relocations ? [{ before: afterTravel.trace[index], after: point }] : [])
  const maxGroundStep = Math.max(...continuous.map(({ before, after }) => Math.abs(after.y - before.y)))
  const maxTurnStep = Math.max(...continuous.map(({ before, after }) =>
    Math.abs(Math.atan2(Math.sin(after.heading - before.heading), Math.cos(after.heading - before.heading)))))
  const movementSamples = afterTravel.trace.filter(point => point.moving).length
  const clippedSamples = afterTravel.trace.filter(point => point.feetBlock !== 0 || point.headBlock !== 0).length
  const jumps = afterTravel.trace.slice(1).flatMap((point, index) => {
    const before = afterTravel.trace[index]
    return distance(point, before) > 0.2 ? [{ before, after: point }] : []
  })
  const inView = (point, x, z) => {
    const dx = x - point.playerX, dz = z - point.playerZ
    return (-Math.sin(point.yaw) * dx - Math.cos(point.yaw) * dz) / Math.hypot(dx, dz) > 0.52
  }
  if (jumps.some(jump => jump.after.relocations === jump.before.relocations ||
    inView(jump.after, jump.before.x, jump.before.z) || inView(jump.after, jump.after.x, jump.after.z)))
    throw new Error(`Follower teleported in camera view: ${JSON.stringify(jumps)}`)
  if (npcTravel < 1 || movementSamples < 20 || traveledDistance > 48 || clippedSamples ||
    maxGroundStep > 0.051 || maxTurnStep > 0.038 ||
    afterTravel.visual.count !== 1 || afterTravel.instances !== 1 || errors.length)
    throw new Error(`Follower travel failed: ${JSON.stringify({ npcTravel, traveledDistance, maxStep,
      movementSamples, clippedSamples, events: afterTravel.events, errors })}`)

  await page.evaluate(() => document.exitPointerLock())
  await page.waitForFunction(() => document.pointerLockElement === null)
  await page.waitForTimeout(100)
  const paused = await page.evaluate(() => window.__empleado.state)
  await page.waitForTimeout(500)
  const stillPaused = await page.evaluate(() => window.__empleado.state)
  if (JSON.stringify(paused) !== JSON.stringify(stillPaused)) throw new Error('Follower advanced during pause')
  await page.locator('#play').click()
  await page.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement)
  await page.waitForTimeout(200)
  if (await page.evaluate(() => window.__empleadoVisual.count) !== 1) throw new Error('Pause/resume duplicated El Empleado')

  await page.reload({ waitUntil: 'networkidle' })
  await instrument()
  await page.locator('#seed').fill('empleado-browser-qa')
  await page.locator('#seed-form button').click()
  await page.locator('#play').click()
  await page.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement)
  await page.waitForFunction(() => window.__empleado?.state && window.__empleadoVisual?.count === 1)
  const afterReload = await page.evaluate(() => ({ npc: window.__empleado.state, count: window.__empleadoVisual.count,
    instances: window.__empleadoInstances.size, save: JSON.parse(localStorage.getItem('chipotle-bowl:save:v1:empleado-browser-qa')) }))
  const reloadedPlayer = playerFromHud(await page.locator('#coordinates').innerText())
  const reloadDistance = distance(afterReload.npc, reloadedPlayer)
  if (afterReload.count !== 1 || afterReload.instances !== 1 || reloadDistance < 18 || reloadDistance > 22 ||
    'empleado' in afterReload.save || afterReload.save.version !== 1 || afterReload.save.boss?.health !== 150 || errors.length) throw new Error(`Follower reload failed: ${JSON.stringify({ afterReload, reloadDistance, errors })}`)
  await page.evaluate(() => { window.__empleadoTrace = [] })
  const beforeApproach = afterReload.npc
  const beforeApproachPlayer = playerFromHud(await page.locator('#coordinates').innerText())
  await page.keyboard.down('KeyS')
  await page.keyboard.down('KeyA')
  await page.waitForTimeout(5000)
  await page.keyboard.up('KeyA')
  await page.keyboard.up('KeyS')
  await page.waitForTimeout(5200)
  const approach = await page.evaluate(() => ({ npc: window.__empleado.state, trace: window.__empleadoTrace,
    visualCount: window.__empleadoVisual.count, relocations: window.__empleado.relocations }))
  const closest = Math.min(...approach.trace.map(point => distance(point, { x: point.playerX, z: point.playerZ })))
  const afterApproachPlayer = playerFromHud(await page.locator('#coordinates').innerText())
  const finalDistance = distance(approach.npc, afterApproachPlayer)
  const retreated = distance(beforeApproach, approach.npc)
  if (closest >= 16 || retreated < 1 || finalDistance <= closest + 1 || approach.visualCount !== 1 || errors.length)
    throw new Error(`Follower retreat failed: ${JSON.stringify({ closest, finalDistance, retreated,
      beforeApproachPlayer, afterApproachPlayer, npc: approach.npc,
      relocations: approach.relocations, errors })}`)
  console.log(JSON.stringify({ initialDistance, npcTravel, traveledDistance, maxStep, relocations: afterTravel.events,
    movementSamples, clippedSamples, maxGroundStep, maxTurnStep, pauseStable: true, reloadDistance, closestApproach: closest,
    retreatDistance: finalDistance, singleInstance: true, saveVersion1: true, errors }))
} finally {
  await browser.close()
}
