import { chromium } from 'playwright-core'

const url = process.env.CHIPOTLE_QA_URL ?? 'http://127.0.0.1:4173'
const kind = process.env.CHIPOTLE_ANIMAL_KIND ?? 'chicken'
const seed = kind === 'cow' ? 'cow-herd' : 'chicken-flock'
const requiredParts = kind === 'cow' ? ['cow-body', 'cow-head', 'horns', 'cow-legs'] :
  ['chicken-body', 'chicken-head', 'left-wing', 'right-wing', 'legs']
const iconNames = kind === 'cow' ? ['raw-beef', 'leather'] : ['raw-chicken', 'feather']
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true,
  args: ['--enable-webgl', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
const errors = []
page.on('pageerror', error => errors.push(error.message))
page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })

try {
  await page.goto(url, { waitUntil: 'networkidle' })
  await page.evaluate(async kind => {
    const resources = performance.getEntriesByType('resource').map(entry => entry.name)
    const mobUrl = resources.find(name => name.includes('/src/entities/MobSystem.ts'))
    const visualUrl = resources.find(name => name.includes('/src/render/MobVisuals.ts'))
    if (!mobUrl || !visualUrl) throw new Error('Animal modules were not loaded')
    const [{ MobSystem }, { MobVisuals }] = await Promise.all([import(mobUrl), import(visualUrl)])
    window.__animalSamples = []
    window.__animalRender = null
    const updateMobs = MobSystem.prototype.update
    MobSystem.prototype.update = function (dt, player, night) {
      const damage = updateMobs.call(this, dt, player, night)
      const animal = [...this.mobs.values()].find(mob => mob.kind === kind)
      if (animal && window.__animalSamples.length < 180)
        window.__animalSamples.push({ x: animal.x, y: animal.y, z: animal.z, moving: animal.moving })
      return damage
    }
    const updateVisuals = MobVisuals.prototype.update
    MobVisuals.prototype.update = function (...args) {
      updateVisuals.apply(this, args)
      const group = this.scene.getObjectByName(kind)
      if (group) window.__animalRender = { parts: [...group.children.map(part => part.name),
        ...(group.getObjectByName('cow-head')?.children.map(part => part.name) ?? [])],
        motion: kind === 'cow' ? group.getObjectByName('cow-head')?.rotation.x : group.getObjectByName('left-wing')?.rotation.z }
    }
  }, kind)
  await page.locator('#seed').fill(seed)
  await page.locator('#seed-form button').click()
  await page.locator('#play').click()
  await page.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement)
  await page.waitForFunction(() => window.__animalSamples?.length >= 180 && window.__animalRender, undefined, { timeout: 20000 })
  const result = await page.evaluate(async iconNames => {
    const samples = window.__animalSamples
    const icons = await Promise.all(iconNames.map(async name => {
      const response = await fetch(`/assets/items/${name}.svg`)
      return { name, ok: response.ok, type: response.headers.get('content-type') }
    }))
    return { samples: samples.length, travel: Math.hypot(samples.at(-1).x - samples[0].x, samples.at(-1).z - samples[0].z),
      movedFrames: samples.filter(sample => sample.moving).length, render: window.__animalRender, icons }
  }, iconNames)
  if (result.travel < 0.1 || result.movedFrames < 10 ||
    !requiredParts.every(part => result.render.parts.includes(part)) ||
    result.icons.some(icon => !icon.ok) || errors.length) throw new Error(`${kind} Chrome QA failed: ${JSON.stringify({ result, errors })}`)
  console.log(JSON.stringify({ kind, ...result, errors }))
} finally {
  await browser.close()
}
