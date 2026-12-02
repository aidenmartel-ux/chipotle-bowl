import { chromium } from 'playwright-core'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

const url = process.env.CHIPOTLE_QA_URL ?? 'http://127.0.0.1:4177'
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true,
  args: ['--enable-webgl', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 720, height: 520 } })
const errors = []
page.on('pageerror', error => errors.push(error.message))
page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })

try {
  await page.goto(url, { waitUntil: 'networkidle' })
  const rendered = await page.evaluate(async () => {
    const THREE = await import('/@id/three')
    const { EmpleadoVisual } = await import('/src/render/EmpleadoVisual.ts')
    document.body.replaceChildren()
    document.body.style.cssText = 'margin:0; background:#31424a'
    const scene = new THREE.Scene()
    scene.background = new THREE.Color('#31424a')
    scene.add(new THREE.AmbientLight('#ffffff', 2))
    const sun = new THREE.DirectionalLight('#ffffff', 2)
    sun.position.set(3, 5, 4)
    scene.add(sun)
    const visual = new EmpleadoVisual(scene)
    visual.update({ x: 0, y: 0, z: 0, heading: -Math.PI / 2, phase: 0.3, moving: true }, true)
    const camera = new THREE.PerspectiveCamera(38, 720 / 520, 0.1, 100)
    camera.position.set(2.4, 2.1, -4.5)
    camera.lookAt(0, 1.25, 0)
    const renderer = new THREE.WebGLRenderer({ antialias: true })
    renderer.setSize(720, 520)
    document.body.append(renderer.domElement)
    renderer.render(scene, camera)
    const group = scene.getObjectByName('El Empleado')
    return { count: scene.children.filter(part => part.name === 'El Empleado').length,
      parts: group?.children.map(part => part.name), label: group?.getObjectByName('El Empleado name')?.visible,
      drawCalls: renderer.info.render.calls }
  })
  const screenshot = join(tmpdir(), 'chipotle-el-empleado-visual.png')
  await page.screenshot({ path: screenshot })
  if (rendered.count !== 1 || rendered.label !== true ||
    !['black-shirt', 'brown-apron', 'pepper-emblem', 'square-head', 'glowing-eye'].every(part => rendered.parts.includes(part)) ||
    errors.length) throw new Error(`El Empleado model failed: ${JSON.stringify({ rendered, errors })}`)
  console.log(JSON.stringify({ ...rendered, screenshot, errors }))
} finally {
  await browser.close()
}
