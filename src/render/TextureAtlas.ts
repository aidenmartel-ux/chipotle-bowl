import * as THREE from 'three'
import { BlockId } from '../world/blocks'
import { isBedBlock } from '../world/BedBlocks'

const TILE_SIZE = 16
export const ATLAS_COLUMNS = 37

const palettes = [
  ['#55a84d', '#63b458', '#72bf62', '#489743'],
  ['#725438', '#856042', '#936a49', '#668b44'],
  ['#6b503b', '#765940', '#846449', '#5d4634'],
  ['#737a80', '#83898e', '#979a9a', '#626c73'],
  ['#bb9b5e', '#caaa6a', '#d5b575', '#ac8d54'],
  ['#5c3d25', '#68472b', '#795335', '#4e321e'],
  ['#9a7045', '#795335', '#b08352', '#5c3d25'],
  ['#426f37', '#4f8240', '#5e9149', '#345d2d'],
  ['#9b6a3d', '#ad7947', '#bd8955', '#875a34'],
  ['#6d4729', '#855735', '#9b6a3d', '#57381f'],
  ['#3a251c', '#4b3021', '#68432b', '#8b6040'],
  ['#596067', '#6c747b', '#858c91', '#454d55'],
  ['#825733', '#95673c', '#a77748', '#6e472b'],
  ['#4d5359', '#626a71', '#737b80', '#363c43'],
  ['#626970', '#798186', '#91989b', '#4b535b'],
  ['#9ba2a5', '#adb4b5', '#c0c4c0', '#899397'],
  ['#75aabb', '#91c2ce', '#b4d7dc', '#5f91a8'],
  ['#bd8648', '#dda755', '#f1ce78', '#6c5038'],
  ['#70492d', '#90603a', '#aa7545', '#4c3124'],
  ['#5a6268', '#737a7e', '#91847c', '#b9906c'],
  ['#84949b', '#aab9bc', '#c8d2ce', '#687981'],
  ['#707a7d', '#899397', '#a8b0ae', '#586569'],
  ['#b0925f', '#c9aa70', '#dfc38a', '#92774e'],
  ['#242931', '#343b43', '#4b545a', '#1a2028'],
  ['#b79b69', '#d0b581', '#e5cc97', '#9e8258'],
  ['#788589', '#9aa6a8', '#bec9c6', '#5e6c70'],
  ['#3b3030', '#483836', '#55433d', '#2d272a'],
  ['#57403b', '#654b43', '#78594c', '#382d2d'],
  ['#294b46', '#365a50', '#477066', '#203e3e'],
  ['#315f75', '#39758d', '#4a8fa5', '#244f66'],
  ['#463431', '#574039', '#674d40', '#35292b'],
  ['#5a4238', '#6c5041', '#7a5d4a', '#44322f'],
  ['#593d52', '#714b5e', '#896579', '#3c2d3b'],
  ['#5b4439', '#705442', '#927354', '#3c2d2d'],
  ['#593d52', '#714b5e', '#896579', '#3c2d3b'],
  ['#416f43', '#4d7c4b', '#598954', '#365f3b'],
  ['#725438', '#856042', '#936a49', '#668b44'],
]

function drawDetails(context: CanvasRenderingContext2D, tile: number, offset: number): void {
  const fill = (color: string, x: number, y: number, width: number, height: number): void => {
    context.fillStyle = color
    context.fillRect(offset + x, y, width, height)
  }
  switch (tile) {
    case 0: // Grass: irregular short blades and darker soil specks.
      for (let x = 1; x < TILE_SIZE; x += 3) {
        fill('#3e6b3c', x, 3 + (x % 4), 1, 2)
        fill('#b2bd67', x + 1, 10 + (x % 3), 1, 2)
      }
      break
    case 35: // Grove turf keeps its cool, shaded identity.
      for (let x = 1; x < TILE_SIZE; x += 3) {
        fill('#294f35', x, 3 + (x % 4), 1, 2)
        fill('#729969', x + 1, 10 + (x % 3), 1, 2)
      }
      break
    case 36: // Grove grass side has a dark green turf edge over dirt.
      fill('#294f35', 0, 3, 16, 1)
      for (let x = 1; x < TILE_SIZE; x += 4) fill('#476f48', x, 4, 2, 1 + (x % 3))
      break
    case 1: // Grassy side: a readable turf edge over dirt.
      fill('#385e35', 0, 3, 16, 1)
      for (let x = 1; x < TILE_SIZE; x += 4) fill('#547c3c', x, 4, 2, 1 + (x % 3))
      break
    case 2: // Dirt: compact strata and warm pebbles.
      for (let x = 1; x < TILE_SIZE; x += 5) {
        fill('#4e382b', x, 5 + (x % 4), 2, 1)
        fill('#a07b56', x + 1, 11 + (x % 2), 1, 1)
      }
      break
    case 3: // Stone: angular seams.
      fill('#565e68', 2, 3, 5, 1)
      fill('#565e68', 7, 4, 1, 4)
      fill('#5d6870', 10, 8, 5, 1)
      fill('#b1b5ae', 3, 11, 4, 1)
      break
    case 4: // Sand: sparse ripples.
      for (let y = 3; y < TILE_SIZE; y += 5) {
        fill('#e3ca8b', 2, y, 7, 1)
        fill('#8f7548', 10, y + 2, 4, 1)
      }
      break
    case 5: // Log end: dark outer bark and concentric growth rings.
      fill('#402a1d', 0, 0, 16, 2)
      fill('#402a1d', 0, 14, 16, 2)
      fill('#402a1d', 0, 2, 2, 12)
      fill('#402a1d', 14, 2, 2, 12)
      fill('#bc8b56', 3, 3, 10, 10)
      fill('#69482d', 5, 5, 6, 6)
      fill('#d2a570', 6, 6, 4, 4)
      fill('#5b3b26', 7, 7, 2, 2)
      break
    case 6: // Bark: long vertical grain and broken knots.
      for (let x = 1; x < TILE_SIZE; x += 4) {
        fill('#3d2b21', x, 0, 1, 6)
        fill('#9a7046', x + 2, 4, 1, 8)
        fill('#3d2b21', x, 10, 1, 6)
      }
      fill('#bc8750', 7, 6, 2, 3)
      break
    case 7: // Leaves: clustered light and shade, not a flat green square.
      for (let y = 1; y < TILE_SIZE; y += 4) {
        for (let x = 1 + (y % 3); x < TILE_SIZE; x += 5) {
          fill('#234c36', x, y, 2, 2)
          fill('#88a75b', x + 1, y + 1, 2, 1)
        }
      }
      break
    case 8: // Plank top: separate boards with staggered joints.
      for (let y = 0; y < TILE_SIZE; y += 4) {
        fill('#553924', 0, y, 16, 1)
        fill('#d6a56e', 1, y + 1, 14, 1)
        fill('#62432b', y % 8 === 0 ? 6 : 12, y + 1, 1, 3)
      }
      break
    case 9: // Workbench sides: framed tool cabinet and square drawers.
      fill('#3c2921', 0, 0, 16, 2)
      fill('#3c2921', 0, 14, 16, 2)
      fill('#3c2921', 0, 2, 2, 12)
      fill('#3c2921', 14, 2, 2, 12)
      fill('#c29561', 2, 3, 12, 2)
      fill('#352b2b', 2, 7, 12, 1)
      fill('#352b2b', 7, 5, 1, 9)
      fill('#d4b078', 4, 10, 2, 1)
      fill('#d4b078', 10, 10, 2, 1)
      break
    case 10: // Workbench top: inset 3 × 3 craft grid.
      fill('#3c2921', 0, 0, 16, 2)
      fill('#3c2921', 0, 14, 16, 2)
      fill('#3c2921', 0, 2, 2, 12)
      fill('#3c2921', 14, 2, 2, 12)
      fill('#cda16a', 2, 2, 12, 12)
      for (let x = 3; x <= 9; x += 4) for (let y = 3; y <= 9; y += 4) {
        fill('#59402c', x, y, 3, 3)
        fill('#e0bc80', x, y, 2, 1)
      }
      break
    case 11: // Cobblestone: irregular mortar joints.
      fill('#3e4b53', 0, 5, 16, 1)
      fill('#3e4b53', 0, 11, 16, 1)
      fill('#3e4b53', 5, 0, 1, 5)
      fill('#3e4b53', 11, 6, 1, 5)
      fill('#3e4b53', 4, 12, 1, 4)
      fill('#a4a9a3', 7, 2, 3, 1)
      fill('#a4a9a3', 2, 8, 3, 1)
      break
    case 12: // Plank side: horizontal courses and visible board grain.
      for (let y = 0; y < TILE_SIZE; y += 5) {
        fill('#4a3224', 0, y, 16, 1)
        fill('#c39159', 1, y + 1, 12, 1)
        fill('#5f4129', y % 10 === 0 ? 4 : 11, y + 2, 1, 3)
      }
      break
    case 13: // Furnace side: stone frame and dark firebox.
      fill('#323941', 0, 0, 16, 2)
      fill('#323941', 0, 14, 16, 2)
      fill('#323941', 0, 2, 2, 12)
      fill('#323941', 14, 2, 2, 12)
      fill('#252c34', 3, 6, 10, 7)
      fill('#8a9292', 3, 3, 10, 2)
      fill('#ad764c', 6, 10, 4, 2)
      break
    case 14: // Furnace top: iron-rimmed vent.
      fill('#333b43', 1, 1, 14, 2)
      fill('#333b43', 1, 13, 14, 2)
      fill('#333b43', 1, 3, 2, 10)
      fill('#333b43', 13, 3, 2, 10)
      fill('#252c34', 5, 4, 6, 8)
      fill('#a7aeb0', 4, 4, 1, 8)
      fill('#a7aeb0', 11, 4, 1, 8)
      break
    case 15: // Smooth stone: lighter cut slabs.
      fill('#727d82', 0, 0, 16, 1)
      fill('#727d82', 0, 15, 16, 1)
      fill('#d5d7d0', 1, 2, 12, 1)
      fill('#858e90', 3, 11, 10, 1)
      break
    case 16: // Glass: blue pane with an original lattice pattern.
      fill('#41687b', 0, 0, 16, 2)
      fill('#41687b', 0, 14, 16, 2)
      fill('#41687b', 0, 2, 2, 12)
      fill('#41687b', 14, 2, 2, 12)
      fill('#d7ecdf', 3, 3, 6, 1)
      fill('#d7ecdf', 3, 4, 1, 5)
      fill('#5f94a8', 8, 8, 5, 1)
      fill('#5f94a8', 8, 9, 1, 4)
      break
    case 17: // Lantern: framed amber light with a bright center.
      fill('#473728', 0, 0, 16, 2)
      fill('#473728', 0, 14, 16, 2)
      fill('#473728', 0, 2, 2, 12)
      fill('#473728', 14, 2, 2, 12)
      fill('#fff0aa', 4, 4, 8, 8)
      fill('#ffcc6c', 6, 6, 4, 4)
      fill('#6b5037', 7, 2, 2, 12)
      fill('#6b5037', 2, 7, 12, 2)
      break
    case 18: // Chest: oak panels with a dark lid seam and brass latch.
      fill('#3f2b22', 0, 0, 16, 2)
      fill('#3f2b22', 0, 6, 16, 2)
      fill('#3f2b22', 0, 14, 16, 2)
      fill('#4a3024', 1, 2, 2, 12)
      fill('#4a3024', 13, 2, 2, 12)
      fill('#c18e55', 4, 3, 8, 2)
      fill('#d7b36c', 6, 6, 4, 5)
      fill('#5b3a27', 7, 8, 2, 2)
      break
    case 19: // Iron ore: cool stone crossed by warm mineral seams.
      fill('#4c555d', 1, 3, 6, 1)
      fill('#555c61', 9, 11, 5, 1)
      fill('#c49570', 3, 4, 3, 2)
      fill('#a8755e', 5, 6, 2, 2)
      fill('#e0b190', 10, 3, 3, 2)
      fill('#966956', 9, 5, 2, 3)
      fill('#c49570', 3, 11, 3, 2)
      break
    case 20: // Iron block: brushed panels and inset rivets.
      fill('#60727a', 0, 0, 16, 2)
      fill('#60727a', 0, 14, 16, 2)
      fill('#60727a', 0, 2, 2, 12)
      fill('#60727a', 14, 2, 2, 12)
      fill('#dbe3dd', 3, 3, 10, 1)
      fill('#899ba1', 3, 11, 10, 1)
      fill('#52636b', 4, 4, 2, 2)
      fill('#52636b', 10, 4, 2, 2)
      fill('#52636b', 4, 10, 2, 2)
      fill('#52636b', 10, 10, 2, 2)
      break
    case 21: // Stone bricks: staggered rectangular masonry.
      fill('#414d53', 0, 7, 16, 1)
      fill('#414d53', 7, 0, 1, 7)
      fill('#414d53', 3, 8, 1, 8)
      fill('#b4b9b3', 1, 2, 5, 1)
      fill('#a2aaa9', 6, 11, 6, 1)
      break
    case 22: // Sandstone: warm sediment bands.
      for (let y = 3; y < 16; y += 5) {
        fill('#8f734e', 0, y, 16, 1)
        fill('#e9d29a', 2, y + 1, 9, 1)
      }
      break
    case 23: // Charcoal block: compressed dark facets.
      fill('#131a20', 0, 0, 16, 2)
      fill('#131a20', 0, 14, 16, 2)
      fill('#222a31', 3, 3, 5, 5)
      fill('#57616a', 4, 4, 3, 1)
      fill('#222a31', 9, 8, 5, 5)
      fill('#636b6c', 10, 9, 3, 1)
      break
    case 24: // Cut sandstone: smooth carved border and inset center.
      fill('#947b52', 0, 0, 16, 2)
      fill('#947b52', 0, 14, 16, 2)
      fill('#e8d29d', 2, 2, 12, 2)
      fill('#e8d29d', 2, 12, 12, 2)
      fill('#ac9062', 3, 5, 10, 1)
      fill('#ac9062', 3, 10, 10, 1)
      break
    case 25: // Stone tiles: inset square panels.
      fill('#45535a', 0, 7, 16, 1)
      fill('#45535a', 7, 0, 1, 16)
      fill('#d0d8d1', 2, 2, 4, 1)
      fill('#d0d8d1', 10, 2, 4, 1)
      fill('#d0d8d1', 2, 10, 4, 1)
      fill('#d0d8d1', 10, 10, 4, 1)
      break
    case 26: // Umbral bark: vertical dark grain and narrow knots.
      for (let x = 1; x < TILE_SIZE; x += 4) {
        fill('#231f25', x, 0, 1, 7)
        fill('#806052', x + 2, 3, 1, 9)
        fill('#231f25', x, 10, 1, 6)
      }
      fill('#907161', 8, 7, 2, 2)
      break
    case 27: // Umbral log end: rings on the cut ends only.
      fill('#292228', 0, 0, 16, 2)
      fill('#292228', 0, 14, 16, 2)
      fill('#292228', 0, 2, 2, 12)
      fill('#292228', 14, 2, 2, 12)
      fill('#8c6b59', 3, 3, 10, 10)
      fill('#453333', 5, 5, 6, 6)
      fill('#a58770', 6, 6, 4, 4)
      fill('#2a2529', 7, 7, 2, 2)
      break
    case 28: // Umbral leaves: shaded blue-green clusters.
      for (let y = 1; y < TILE_SIZE; y += 4) {
        for (let x = 1 + (y % 3); x < TILE_SIZE; x += 5) {
          fill('#172f34', x, y, 2, 2)
          fill('#709187', x + 1, y + 1, 2, 1)
        }
      }
      break
    case 29: // Still water: short, broken ripples over deep blue-green.
      for (let y = 2; y < TILE_SIZE; y += 5) {
        fill('#80b7bd', 2 + (y % 3), y, 5, 1)
        fill('#1d4d65', 10, y + 2, 4, 1)
      }
      break
    case 30: // Umbral plank sides: dark courses and staggered joints.
      for (let y = 0; y < TILE_SIZE; y += 5) {
        fill('#2d2428', 0, y, 16, 1)
        fill('#8b6a56', 1, y + 1, 12, 1)
        fill('#392b2e', y % 10 === 0 ? 4 : 11, y + 2, 1, 3)
      }
      break
    case 31: // Umbral plank top: separate dark boards.
      for (let y = 0; y < TILE_SIZE; y += 4) {
        fill('#34282b', 0, y, 16, 1)
        fill('#96745d', 1, y + 1, 14, 1)
        fill('#453333', y % 8 === 0 ? 6 : 12, y + 1, 1, 3)
      }
      break
    case 32: // Bed top: pillow, muted blanket, and a woven edge.
      fill('#d8d1b8', 1, 1, 14, 5)
      fill('#ac9d86', 2, 5, 12, 1)
      fill('#4a3448', 1, 6, 14, 9)
      for (let x = 2; x < 15; x += 4) fill('#8d687b', x, 11, 2, 1)
      break
    case 33: // Bed sides: blanket over a dark plank frame.
      fill('#4a3448', 0, 0, 16, 8)
      fill('#8d687b', 0, 7, 16, 1)
      fill('#3c2d2d', 0, 12, 16, 4)
      for (let x = 2; x < 16; x += 5) fill('#9b7654', x, 12, 2, 1)
      break
    case 34: // Bed foot top: uninterrupted woven blanket.
      fill('#4a3448', 1, 1, 14, 14)
      fill('#8d687b', 1, 2, 14, 1)
      for (let x = 2; x < 15; x += 4) fill('#8d687b', x, 10, 2, 1)
      break
  }
}

function pixelVariation(tile: number, x: number, y: number): number {
  let value = Math.imul(tile + 17, 374761393) ^ Math.imul(x + 11, 668265263) ^ Math.imul(y + 23, 2147483647)
  value = Math.imul(value ^ (value >>> 13), 1274126177)
  return (value >>> 16) & 3
}

export function textureTile(block: BlockId, faceY: number, grove = false): number {
  if (isBedBlock(block)) return faceY > 0 ? block >= BlockId.BedHeadNorth ? 32 : 34 : 33
  switch (block) {
    case BlockId.Grass: return faceY > 0 ? grove ? 35 : 0 : faceY < 0 ? 2 : grove ? 36 : 1
    case BlockId.Dirt: return 2
    case BlockId.Stone: return 3
    case BlockId.Sand: return 4
    case BlockId.Log: return faceY === 0 ? 6 : 5
    case BlockId.Leaves: return 7
    case BlockId.DarkLog: return faceY === 0 ? 26 : 27
    case BlockId.DarkLeaves: return 28
    case BlockId.Water: return 29
    case BlockId.Planks: return faceY === 0 ? 12 : 8
    case BlockId.DarkPlanks: return faceY === 0 ? 30 : 31
    case BlockId.Workbench: return faceY > 0 ? 10 : 9
    case BlockId.Cobblestone: return 11
    case BlockId.Furnace: return faceY > 0 ? 14 : 13
    case BlockId.SmoothStone: return 15
    case BlockId.Glass: return 16
    case BlockId.Lantern: return 17
    case BlockId.Chest: return 18
    case BlockId.IronOre: return 19
    case BlockId.IronBlock: return 20
    case BlockId.StoneBricks: return 21
    case BlockId.Sandstone: return 22
    case BlockId.CharcoalBlock: return 23
    case BlockId.CutSandstone: return 24
    case BlockId.StoneTiles: return 25
    default: return 2
  }
}

export function atlasUV(tile: number): [number, number, number, number] {
  const inset = 0.5 / (ATLAS_COLUMNS * TILE_SIZE)
  const u0 = tile / ATLAS_COLUMNS + inset
  const u1 = (tile + 1) / ATLAS_COLUMNS - inset
  const v0 = 0.5 / TILE_SIZE
  const v1 = 1 - v0
  return [u0, v0, u1, v1]
}

export function createTextureAtlas(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = TILE_SIZE * ATLAS_COLUMNS
  canvas.height = TILE_SIZE
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Unable to create the original block texture atlas.')

  for (let tile = 0; tile < ATLAS_COLUMNS; tile++) {
    for (let y = 0; y < TILE_SIZE; y++) {
      for (let x = 0; x < TILE_SIZE; x++) {
        const swatch = palettes[tile][pixelVariation(tile, x, y)]
        context.fillStyle = (tile === 1 || tile === 36) && y < 4
          ? palettes[tile === 36 ? 35 : 0][pixelVariation(tile === 36 ? 35 : 0, x, y)] : swatch
        context.fillRect(tile * TILE_SIZE + x, y, 1, 1)
      }
    }
    drawDetails(context, tile, tile * TILE_SIZE)
  }

  const texture = new THREE.CanvasTexture(canvas)
  texture.magFilter = THREE.NearestFilter
  texture.minFilter = THREE.NearestFilter
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}
