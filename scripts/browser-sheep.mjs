import { chromium } from 'playwright-core'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

const url = process.env.CHIPOTLE_QA_URL ?? 'http://127.0.0.1:4173'
const kind = process.env.CHIPOTLE_ANIMAL_KIND ?? 'sheep'
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true,
  args: ['--enable-webgl', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 720, height: 520 } })
const errors = []
page.on('pageerror', error => errors.push(error.message))
page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })

try {
  await page.goto(url, { waitUntil: 'networkidle' })
  const parts = await page.evaluate(async kind => {
    const THREE = await import('/@id/three')
    const { MobVisuals } = await import('/src/render/MobVisuals.ts')
    document.body.replaceChildren()
    document.body.style.cssText = 'margin:0; background:#34434c'
    const scene = new THREE.Scene()
    scene.background = new THREE.Color('#34434c')
    scene.add(new THREE.AmbientLight('#ffffff', 2))
    const sun = new THREE.DirectionalLight('#ffffff', 2)
    sun.position.set(3, 5, 4)
    scene.add(sun)
    const visuals = new MobVisuals(scene)
    visuals.update([{ id: kind, kind, x: 0, y: 0, z: 0, health: kind === 'cow' ? 7 : kind === 'chicken' ? 3 : 5, phase: 0, attackDelay: 0,
      heading: -Math.PI / 2, desiredHeading: -Math.PI / 2, turnTime: 3 }])
    const camera = new THREE.PerspectiveCamera(38, 720 / 520, 0.1, 100)
    camera.position.set(2.4, 1.7, -3.7)
    camera.lookAt(0, 0.9, 0)
    const renderer = new THREE.WebGLRenderer({ antialias: true })
    renderer.setSize(720, 520)
    document.body.append(renderer.domElement)
    renderer.render(scene, camera)
    const group = scene.getObjectByName(kind)
    return { parts: group?.children.map(part => part.name), drawCalls: renderer.info.render.calls }
  }, kind)
  const path = join(tmpdir(), `chipotle-${kind}-visual.png`)
  await page.screenshot({ path })
  const required = kind === 'cow' ? ['cow-body', 'cow-head', 'cow-legs'] :
    kind === 'chicken' ? ['chicken-body', 'chicken-head', 'legs'] : ['legs', 'eyes']
  if (!required.every(part => parts.parts?.includes(part)) || errors.length) {
    throw new Error(`${kind} render failed: ${JSON.stringify({ parts, errors })}`)
  }
  console.log(JSON.stringify({ ...parts, screenshot: path, errors }))
} finally {
  await browser.close()
}
