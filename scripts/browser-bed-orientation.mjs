import { chromium } from 'playwright-core'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

const url = process.env.CHIPOTLE_QA_URL ?? 'http://127.0.0.1:4173'
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true,
  args: ['--enable-webgl', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 480 } })
const errors = []
page.on('pageerror', error => errors.push(error.message))
page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })

try {
  await page.goto(url, { waitUntil: 'networkidle' })
  const result = await page.evaluate(async () => {
    const THREE = await import('/@id/three')
    const { World } = await import('/src/world/World.ts')
    const { bedHeadCell, bedParts } = await import('/src/world/BedBlocks.ts')
    const { meshChunk } = await import('/src/render/ChunkMesher.ts')
    const { createTextureAtlas } = await import('/src/render/TextureAtlas.ts')
    const world = new World('bed-visual-directions', 3)
    const chunk = world.generateChunk(0, 0)
    chunk.blocks.fill(0)
    const directions = ['north', 'east', 'south', 'west']
    directions.forEach((direction, index) => {
      const foot = { x: 2 + index * 4, y: 4, z: 7 }
      const head = bedHeadCell(foot, direction)
      const [footBlock, headBlock] = bedParts(direction)
      chunk.set(foot.x, foot.y, foot.z, footBlock)
      chunk.set(head.x, head.y, head.z, headBlock)
    })
    document.body.replaceChildren()
    document.body.style.cssText = 'margin:0; background:#33434d'
    const scene = new THREE.Scene()
    scene.background = new THREE.Color('#33434d')
    scene.add(new THREE.AmbientLight('#ffffff', 2))
    const geometry = meshChunk(world, chunk)
    const atlas = createTextureAtlas()
    const material = new THREE.MeshLambertMaterial({ map: atlas, side: THREE.DoubleSide })
    scene.add(new THREE.Mesh(geometry, material))
    const camera = new THREE.OrthographicCamera(-8, 8, 3, -3, 0.1, 50)
    camera.up.set(0, 0, -1)
    camera.position.set(8, 15, 7)
    camera.lookAt(8, 4, 7)
    const renderer = new THREE.WebGLRenderer({ antialias: true })
    renderer.setSize(1280, 480)
    document.body.append(renderer.domElement)
    renderer.render(scene, camera)
    return { directions, drawCalls: renderer.info.render.calls }
  })
  const screenshot = join(tmpdir(), 'chipotle-bed-directions.png')
  await page.screenshot({ path: screenshot })
  if (errors.length || result.drawCalls < 1) throw new Error(`Bed visual QA failed: ${JSON.stringify({ result, errors })}`)
  console.log(JSON.stringify({ ...result, screenshot, errors }))
} finally {
  await browser.close()
}
