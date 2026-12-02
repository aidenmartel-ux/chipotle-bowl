import { World } from './World'

// The playable 512 × 512 world spans eight 64-block landmark cells per axis.
const MIN_CELL = -4
const MAX_CELL = 3
const DIRECTIONS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const

type Site = { x: number; z: number }

function nearest(sites: Site[], x: number, z: number): Site | undefined {
  let result: Site | undefined
  let bestDistance = Infinity
  for (const site of sites) {
    const distance = Math.hypot(site.x - x, site.z - z)
    if (distance < bestDistance) {
      result = site
      bestDistance = distance
    }
  }
  return result
}

function guide(label: string, site: Site | undefined, x: number, z: number): string | null {
  if (!site) return null
  const dx = site.x - x
  const dz = site.z - z
  const distance = Math.round(Math.hypot(dx, dz))
  const direction = distance <= 3 ? 'here' : DIRECTIONS[(Math.round(Math.atan2(dx, -dz) / (Math.PI / 4)) + 8) % 8]
  return `${label} X ${site.x}, Z ${site.z} (${distance} blocks ${direction})`
}

/** Short navigation hints for the pause menu; no world edits or saved state. */
export function landmarkGuide(world: World, x: number, z: number): string {
  if (world.terrainVersion === 1) return 'Original landscape'
  const villages: Site[] = []
  const caves: Site[] = []
  for (let cellZ = MIN_CELL; cellZ <= MAX_CELL; cellZ++) {
    for (let cellX = MIN_CELL; cellX <= MAX_CELL; cellX++) {
      const village = world.villageSite(cellX, cellZ)
      const cave = world.caveEntrance(cellX, cellZ)
      if (village) villages.push(village)
      if (cave) caves.push(cave)
    }
  }
  return [guide('Village', nearest(villages, x, z), x, z), guide('Cave', nearest(caves, x, z), x, z)]
    .filter((hint): hint is string => hint !== null).join(' · ')
}
