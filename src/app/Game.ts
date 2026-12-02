import * as THREE from 'three'
import { Keyboard } from '../core/Keyboard'
import { CharacterController, EYE_HEIGHT } from '../physics/CharacterController'
import { findSafeSpawn } from '../physics/SafeSpawn'
import { SurvivalStats, fallDamageFromDistance } from '../player/SurvivalStats'
import { placeBed, placeSelectedBlock, raycastBlocks, type BlockHit } from '../player/BlockInteraction'
import { bedDirectionFromYaw, bedHeadCell, bedHeight, bedPartner, isBedBlock, removeBedBlocks, removeBlockAndUnsupportedBed } from '../world/BedBlocks'
import { BLOCK_NAMES, BlockId, type SolidBlock } from '../world/blocks'
import { DroppedBlock } from '../entities/DroppedBlock'
import { MobSystem } from '../entities/MobSystem'
import { BOSS_MAX_HEALTH, ElEmpleado } from '../entities/ElEmpleado'
import { MOB_DROPS, MOB_NAMES } from '../entities/MobLoot'
import { attackDamage } from '../entities/CombatRules'
import { Hotbar, type HotbarView, type ItemStack } from '../items/Hotbar'
import { ITEMS, ItemId, blockForItem, itemForBlock } from '../items/ItemRegistry'
import { isEffectiveTool, minedDropBlock, miningSeconds } from '../items/ToolRules'
import { canUseRecipe, recipeById, type RecipeId } from '../items/Crafting'
import { smeltRecipeById, type SmeltRecipeId } from '../items/Smelting'
import { CHUNK_SIZE, chunkCoordinate, chunkKey, chunksAffectedByEdit } from '../world/coordinates'
import { World } from '../world/World'
import { landmarkGuide } from '../world/LandmarkGuide'
import { WorldClock } from '../world/WorldClock'
import { meshChunk } from '../render/ChunkMesher'
import { createTextureAtlas } from '../render/TextureAtlas'
import { LanternIndex } from '../render/LanternIndex'
import { DropInstances } from '../render/DropInstances'
import { MobVisuals } from '../render/MobVisuals'
import { EmpleadoVisual } from '../render/EmpleadoVisual'
import { LootVisuals } from '../render/LootVisuals'
import { GroundCover } from '../render/GroundCover'
import { CHEST_SLOTS, MAX_CHESTS, MAX_DROPS, MAX_EDITS, SaveStore, needsPeriodicSave, type SaveData, type SavedLoot } from '../persistence/SaveStore'
import { WorldEditIndex } from '../persistence/WorldEditIndex'

const MIN_WORLD_CHUNK = -16
const MAX_WORLD_CHUNK = 15
const POINTER_LOCK_HELP = 'Pointer lock was blocked. Open the game in a desktop browser tab, allow mouse control, then click Enter world again.'
const keyForCell = (x: number, y: number, z: number): string => `${x},${y},${z}`
function activeBounds(cx: number, cz: number) {
  return {
    minX: Math.max(MIN_WORLD_CHUNK, cx - 2), maxX: Math.min(MAX_WORLD_CHUNK, cx + 1),
    minZ: Math.max(MIN_WORLD_CHUNK, cz - 2), maxZ: Math.min(MAX_WORLD_CHUNK, cz + 1),
  }
}

export class Game {
  private readonly renderer: THREE.WebGLRenderer
  private readonly scene = new THREE.Scene()
  private readonly camera = new THREE.PerspectiveCamera(75, 1, 0.05, 150)
  private readonly world: World
  private readonly groundCover: GroundCover
  private readonly clock: WorldClock
  private readonly survival: SurvivalStats
  private readonly saveStore: SaveStore | null
  private readonly edits = new WorldEditIndex()
  private readonly lanterns = new LanternIndex()
  private readonly chests = new Map<string, Array<ItemStack | null>>()
  private activeChest: string | null = null
  private readonly lanternLights: THREE.PointLight[] = []
  private readonly ambientLight = new THREE.AmbientLight('#ffffff', 2)
  private readonly sunLight = new THREE.DirectionalLight('#fff3d4', 2.3)
  private readonly player: CharacterController
  private readonly keyboard: Keyboard
  private readonly hotbar = new Hotbar()
  private readonly drops: Array<{ item: DroppedBlock }> = []
  private readonly loot: SavedLoot[] = []
  private readonly dropInstances = new DropInstances(this.scene)
  private readonly mobVisuals = new MobVisuals(this.scene)
  private readonly lootVisuals = new LootVisuals(this.scene)
  private readonly mobs: MobSystem
  private readonly follower: ElEmpleado
  private readonly followerVisual: EmpleadoVisual
  private attackCooldown = 0
  private readonly atlas = createTextureAtlas()
  private readonly material = [
    new THREE.MeshLambertMaterial({ map: this.atlas }),
    new THREE.MeshLambertMaterial({ map: this.atlas, transparent: true, opacity: 0.48, depthWrite: false }),
    new THREE.MeshLambertMaterial({ map: this.atlas, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide }),
  ]
  private readonly meshes = new Map<string, THREE.Mesh>()
  private readonly targetOutline: THREE.LineSegments
  private readonly direction = new THREE.Vector3()
  private target: BlockHit | null = null
  private animationId = 0
  private active = false
  private yaw = 0
  private pitch = 0
  private lastFrame = 0
  private accumulator = 0
  private statusTimer = 0
  private fallNotice = ''
  private fallNoticeUntil = 0
  private dropTime = 0
  private saveTimer = 0
  private autosaveTimer = 0
  private environmentTimer = 0
  private saveWarning = ''
  private lastSavedPlayer: SaveData['player'] | null = null
  private lastSavedWorldTimeSeconds = 0
  private miningHeld = false
  private miningTarget = ''
  private miningTool: number | null = null
  private miningElapsed = 0
  private streamChunkX = 0
  private streamChunkZ = 0
  private lightCellX = Number.NaN
  private lightCellZ = Number.NaN

  constructor(
    private readonly mount: HTMLElement,
    readonly seed: string,
    private readonly onActiveChange: (active: boolean) => void,
    private readonly onStatus: (status: string) => void,
    private readonly onHotbarChange: (view: HotbarView) => void,
    private readonly onInventoryRequest: (station: 'personal' | 'workbench' | 'furnace' | 'chest') => void,
    private readonly onMiningProgress: (progress: number, duration: number) => void = () => {},
    private readonly onBossChange: (health: number, maximum: number, visible: boolean) => void = () => {},
    private readonly onSurvivalChange: (health: number, hunger: number) => void = () => {},
  ) {
    performance.mark('chipotle-game-start')
    try { this.saveStore = new SaveStore(window.localStorage) }
    catch { this.saveStore = null; this.saveWarning = 'Local save storage is unavailable.' }
    const loaded = this.saveStore?.load(seed)
    if (loaded?.error) this.saveWarning = loaded.error
    this.world = new World(seed, loaded?.data?.terrainVersion ?? (loaded?.data ? 1 : 5))
    this.groundCover = new GroundCover(this.scene, this.world)
    this.clock = new WorldClock(loaded?.data?.worldTimeSeconds)
    this.survival = new SurvivalStats(loaded?.data?.survival)
    this.mobs = new MobSystem(this.world, seed, loaded?.data?.defeatedMobs)
    this.loot.push(...(loaded?.data?.loot ?? []).map(drop => ({ ...drop })))
    this.lastSavedWorldTimeSeconds = this.clock.seconds
    const savedPosition = loaded?.data?.player
    const validSavedPosition = savedPosition && Math.abs(savedPosition.x) < 256 && Math.abs(savedPosition.z) < 256
      ? savedPosition : null
    this.streamChunkX = validSavedPosition ? chunkCoordinate(validSavedPosition.x) : 0
    this.streamChunkZ = validSavedPosition ? chunkCoordinate(validSavedPosition.z) : 0
    const bounds = activeBounds(this.streamChunkX, this.streamChunkZ)
    this.world.generateRegion(bounds.minX, bounds.maxX, bounds.minZ, bounds.maxZ)
    performance.mark('chipotle-terrain-ready')
    for (const edit of loaded?.data?.edits ?? []) {
      this.edits.set(edit)
      this.lanterns.update(...edit)
      if (this.world.containsCell(edit[0], edit[1], edit[2])) this.world.setBlock(...edit)
    }
    for (const chest of loaded?.data?.chests ?? []) this.chests.set(`${chest.x},${chest.y},${chest.z}`, chest.slots.map(stack => stack ? { ...stack } : null))
    let player: CharacterController | null = null
    if (validSavedPosition && this.world.containsCell(Math.floor(validSavedPosition.x), Math.floor(validSavedPosition.y), Math.floor(validSavedPosition.z))) {
      try {
        player = new CharacterController(this.world, validSavedPosition,
          MIN_WORLD_CHUNK * CHUNK_SIZE, (MAX_WORLD_CHUNK + 1) * CHUNK_SIZE)
      } catch { /* A saved position can become blocked by a world edit. */ }
    }
    if (!player) {
      if (this.streamChunkX !== 0 || this.streamChunkZ !== 0) {
        this.world.generateRegion(-2, 1, -2, 1)
        for (let z = -2; z <= 1; z++) {
          for (let x = -2; x <= 1; x++) {
            for (const edit of this.edits.inChunk(x, z)) this.world.setBlock(...edit)
          }
        }
      }
      this.streamChunkX = 0
      this.streamChunkZ = 0
      const spawn = findSafeSpawn(this.world)
      if (!spawn) throw new Error('No safe spawn space is available near the world origin.')
      player = new CharacterController(this.world, spawn,
        MIN_WORLD_CHUNK * CHUNK_SIZE, (MAX_WORLD_CHUNK + 1) * CHUNK_SIZE)
      if (savedPosition) this.saveWarning = 'Saved player position was unsafe; returned near spawn.'
    }
    this.player = player
    if (loaded?.data) {
      this.hotbar.restore(loaded.data.inventory)
      this.yaw = loaded.data.player.yaw
      this.pitch = loaded.data.player.pitch
    }
    this.renderer = new THREE.WebGLRenderer({ antialias: true })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.mount.append(this.renderer.domElement)
    this.keyboard = new Keyboard(() => this.active)

    this.scene.background = new THREE.Color('#a6cee0')
    this.scene.fog = new THREE.Fog('#a6cee0', 45, 130)
    this.scene.add(this.ambientLight)
    this.scene.add(this.sunLight)
    this.applyEnvironment()
    for (let i = 0; i < 8; i++) {
      const light = new THREE.PointLight('#ffd48a', 11, 9, 2)
      light.visible = false
      this.scene.add(light)
      this.lanternLights.push(light)
    }

    for (const saved of loaded?.data?.drops ?? []) {
      this.spawnDrop(saved.block, Math.floor(saved.position.x), Math.floor(saved.position.y), Math.floor(saved.position.z))
      const drop = this.drops[this.drops.length - 1].item
      Object.assign(drop.position, saved.position)
      drop.velocityY = saved.velocityY
      drop.age = saved.age
    }

    const displayBounds = activeBounds(this.streamChunkX, this.streamChunkZ)
    for (let z = displayBounds.minZ; z <= displayBounds.maxZ; z++) {
      for (let x = displayBounds.minX; x <= displayBounds.maxX; x++) {
        const chunk = this.world.getChunk(x, z)!
        const mesh = new THREE.Mesh(meshChunk(this.world, chunk), this.material)
        mesh.position.set(x * CHUNK_SIZE, 0, z * CHUNK_SIZE)
        this.scene.add(mesh)
        this.meshes.set(chunkKey(x, z), mesh)
        this.groundCover.updateChunk(x, z)
      }
    }
    performance.mark('chipotle-meshes-ready')
    this.world.consumeDirtyChunks()
    this.follower = new ElEmpleado(this.world, seed, this.player.position, this.yaw,
      (x, z) => this.meshes.has(chunkKey(chunkCoordinate(x), chunkCoordinate(z))), loaded?.data?.boss)
    this.followerVisual = new EmpleadoVisual(this.scene)

    const outlineBox = new THREE.BoxGeometry(1.006, 1.006, 1.006)
    this.targetOutline = new THREE.LineSegments(
      new THREE.EdgesGeometry(outlineBox),
      new THREE.LineBasicMaterial({ color: '#fff9d7', depthTest: false }),
    )
    outlineBox.dispose()
    this.targetOutline.visible = false
    this.targetOutline.renderOrder = 10
    this.scene.add(this.targetOutline)

    document.addEventListener('pointerlockchange', this.onPointerLockChange)
    document.addEventListener('visibilitychange', this.onVisibilityChange)
    window.addEventListener('mousemove', this.onMouseMove)
    window.addEventListener('keydown', this.onKeyDown)
    window.addEventListener('wheel', this.onWheel, { passive: false })
    window.addEventListener('blur', this.onBlur)
    window.addEventListener('resize', this.resize)
    window.addEventListener('pagehide', this.flushSave)
    this.renderer.domElement.addEventListener('click', this.requestStart)
    this.renderer.domElement.addEventListener('mousedown', this.onMouseDown)
    window.addEventListener('mouseup', this.onMouseUp)
    this.renderer.domElement.addEventListener('contextmenu', this.onContextMenu)
    this.resize()
    this.reportHotbar()
    this.reportStatus()
    this.reportBoss()
    performance.mark('chipotle-game-ready')
    this.animationId = requestAnimationFrame(this.tick)
  }

  get summary(): string {
    const base = `Seed ${this.seed} · ${this.world.chunkCount} generated chunks · 512 × 512 blocks`
    const { x, z } = this.player.position
    const landmarks = landmarkGuide(this.world, x, z)
    return `${base}${landmarks ? ` · ${landmarks}` : ''}`
  }

  requestStart = (): void => {
    if (this.active) return
    try {
      const result = this.renderer.domElement.requestPointerLock()
      if (result && typeof result.catch === 'function') {
        result.catch(() => this.onStatus(POINTER_LOCK_HELP))
      }
    } catch {
      this.onStatus(POINTER_LOCK_HELP)
    }
  }

  clickInventorySlot(index: number, button: 'left' | 'right'): void {
    if (this.hotbar.clickSlot(index, button)) {
      this.scheduleSave()
      this.reportHotbar()
      this.reportStatus()
    }
  }

  get chestView(): ReadonlyArray<ItemStack | null> {
    return this.activeChest ? (this.chests.get(this.activeChest) ?? []).map(stack => stack ? { ...stack } : null) : []
  }

  transferToChest(index: number, one: boolean): boolean {
    const chest = this.activeChest ? this.chests.get(this.activeChest) : null
    if (!chest || !this.hotbar.transferToContainer(chest, index, one)) return false
    this.scheduleSave()
    this.reportHotbar()
    return true
  }

  transferFromChest(index: number, one: boolean): boolean {
    const chest = this.activeChest ? this.chests.get(this.activeChest) : null
    if (!chest || !this.hotbar.transferFromContainer(chest, index, one)) return false
    this.scheduleSave()
    this.reportHotbar()
    return true
  }

  craftingPreview(grid: 2 | 3) {
    return this.hotbar.previewCrafting(grid)
  }

  takeCraftingOutput(grid: 2 | 3): boolean {
    if (grid === 3 && !this.nearWorkbench()) return false
    const recipe = this.hotbar.takeCraftingOutput(grid)
    if (!recipe) return false
    this.scheduleSave()
    this.reportHotbar()
    this.onStatus(`Crafted ${recipe.name}.`)
    return true
  }

  closeInventory(): void {
    const heldForLater = !this.hotbar.stowCursor()
    this.activeChest = null
    this.hotbar.stowCraftingGrid()
    this.scheduleSave()
    this.reportHotbar()
    this.reportStatus()
    if (heldForLater) this.onStatus('Held stack saved; free inventory space to put it away.')
  }

  craftRecipe(id: RecipeId): boolean {
    const recipe = recipeById(id)
    if (!recipe || !canUseRecipe(recipe, this.nearWorkbench()) || !this.hotbar.craft(recipe)) return false
    this.scheduleSave()
    this.reportHotbar()
    this.onStatus(`Crafted ${recipe.name}.`)
    return true
  }

  canCraftRecipe(id: RecipeId): boolean {
    const recipe = recipeById(id)
    return !!recipe && canUseRecipe(recipe, this.nearWorkbench()) && this.hotbar.canCraft(recipe)
  }

  canSmeltRecipe(id: SmeltRecipeId): boolean {
    const recipe = smeltRecipeById(id)
    return !!recipe && this.nearFurnace() && this.hotbar.canSmelt(recipe)
  }

  smeltRecipe(id: SmeltRecipeId): boolean {
    const recipe = smeltRecipeById(id)
    if (!recipe || !this.nearFurnace() || !this.hotbar.smelt(recipe)) return false
    this.scheduleSave()
    this.reportHotbar()
    this.onStatus(`Smelted ${recipe.name}.`)
    return true
  }

  private nearWorkbench(): boolean {
    return this.nearStation(BlockId.Workbench)
  }

  private nearFurnace(): boolean {
    return this.nearStation(BlockId.Furnace)
  }

  private nearStation(station: BlockId.Workbench | BlockId.Furnace): boolean {
    const { x, y, z } = this.player.position
    for (let bz = Math.floor(z - 3); bz <= Math.floor(z + 3); bz++) {
      for (let bx = Math.floor(x - 3); bx <= Math.floor(x + 3); bx++) {
        for (let by = Math.max(0, Math.floor(y - 2)); by <= Math.floor(y + 2); by++) {
          if (this.world.getBlock(bx, by, bz) === station && Math.hypot(bx + 0.5 - x, by + 0.5 - (y + 0.9), bz + 0.5 - z) <= 3) return true
        }
      }
    }
    return false
  }

  dispose(): void {
    this.flushSave()
    window.clearTimeout(this.saveTimer)
    cancelAnimationFrame(this.animationId)
    if (document.pointerLockElement === this.renderer.domElement) document.exitPointerLock()
    document.removeEventListener('pointerlockchange', this.onPointerLockChange)
    document.removeEventListener('visibilitychange', this.onVisibilityChange)
    window.removeEventListener('mousemove', this.onMouseMove)
    window.removeEventListener('keydown', this.onKeyDown)
    window.removeEventListener('wheel', this.onWheel)
    window.removeEventListener('blur', this.onBlur)
    window.removeEventListener('resize', this.resize)
    window.removeEventListener('pagehide', this.flushSave)
    this.renderer.domElement.removeEventListener('click', this.requestStart)
    this.renderer.domElement.removeEventListener('mousedown', this.onMouseDown)
    window.removeEventListener('mouseup', this.onMouseUp)
    this.renderer.domElement.removeEventListener('contextmenu', this.onContextMenu)
    this.keyboard.dispose()
    for (const mesh of this.meshes.values()) mesh.geometry.dispose()
    for (const light of this.lanternLights) this.scene.remove(light)
    this.dropInstances.dispose()
    this.mobVisuals.dispose()
    this.followerVisual.dispose()
    this.lootVisuals.dispose()
    this.groundCover.dispose()
    this.targetOutline.geometry.dispose()
    ;(this.targetOutline.material as THREE.Material).dispose()
    for (const material of this.material) material.dispose()
    this.atlas.dispose()
    this.renderer.dispose()
    this.renderer.domElement.remove()
  }

  private readonly onPointerLockChange = (): void => {
    if (document.pointerLockElement === this.renderer.domElement) {
      this.active = true
      this.onActiveChange(true)
    } else {
      this.pause(false)
    }
  }

  private pause(releasePointerLock: boolean): void {
    this.active = false
    this.keyboard.clear()
    this.player.stopInput()
    this.accumulator = 0
    this.target = null
    this.targetOutline.visible = false
    this.miningHeld = false
    this.clearMining()
    this.onActiveChange(false)
    if (releasePointerLock && document.pointerLockElement === this.renderer.domElement) document.exitPointerLock()
  }

  private readonly onMouseMove = (event: MouseEvent): void => {
    if (!this.active) return
    this.yaw -= event.movementX * 0.0022
    this.pitch = Math.max(-Math.PI / 2 + 0.02, Math.min(Math.PI / 2 - 0.02, this.pitch - event.movementY * 0.0022))
  }

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (!this.active) return
    if (event.code === 'KeyE') {
      event.preventDefault()
      this.onInventoryRequest(this.nearWorkbench() ? 'workbench' : this.nearFurnace() ? 'furnace' : 'personal')
      this.pause(true)
      return
    }
    if (/^Digit[1-8]$/.test(event.code)) {
      this.hotbar.select(Number(event.code.slice(5)) - 1)
      this.scheduleSave()
      this.reportHotbar()
      this.reportStatus()
      event.preventDefault()
    }
  }

  private readonly onWheel = (event: WheelEvent): void => {
    if (!this.active || event.deltaY === 0) return
    event.preventDefault()
    this.hotbar.moveSelection(Math.sign(event.deltaY))
    this.scheduleSave()
    this.reportHotbar()
    this.reportStatus()
  }

  private readonly onContextMenu = (event: MouseEvent): void => { event.preventDefault() }

  private readonly onMouseDown = (event: MouseEvent): void => {
    if (!this.active || (event.button !== 0 && event.button !== 2)) return
    event.preventDefault()
    if (event.button === 0) {
      if (this.attackCooldown <= 0) {
        if (this.loot.length > 1997) { this.onStatus('Too many uncollected drops nearby.'); return }
        this.camera.getWorldDirection(this.direction)
        const held = this.hotbar.selectedStack?.item
        const damage = attackDamage(held ?? null)
        const obstruction = this.target?.distance ?? 3.2
        const bossDistance = this.follower.targetDistance(this.camera.position, this.direction, obstruction)
        const hit = this.mobs.hit(this.camera.position, this.direction, bossDistance ?? obstruction, damage)
        if (hit) {
          this.attackCooldown = 0.45
          if (held === ItemId.WoodenSword || held === ItemId.StoneSword || held === ItemId.IronSword) this.hotbar.damageSelectedTool(held)
          if (hit.killed) {
            this.mobVisuals.defeat(hit.mob)
            const drops = MOB_DROPS[hit.mob.kind]
            for (const item of drops) this.loot.push({ item, x: hit.mob.x, y: hit.mob.y + 0.45, z: hit.mob.z, age: 0 })
            this.onStatus(`${MOB_NAMES[hit.mob.kind]} defeated. Collect its drops.`)
          }
          this.scheduleSave()
          this.reportHotbar()
          return
        }
        if (bossDistance !== null) {
          const bossHit = this.follower.hit(this.camera.position, this.direction, obstruction, damage)
          if (bossHit) {
            this.attackCooldown = 0.45
            if (held === ItemId.WoodenSword || held === ItemId.StoneSword || held === ItemId.IronSword) this.hotbar.damageSelectedTool(held)
            if (bossHit.killed) {
              const state = this.follower.state!
              this.loot.push({ item: ItemId.BossEmblem, x: state.x, y: state.y + 0.45, z: state.z, age: 0 })
              this.onStatus('Herobrine defeated. Collect the medallion.')
            }
            this.scheduleSave()
            this.reportHotbar()
            this.reportBoss()
            return
          }
        }
      }
      if (!this.target) return
      this.miningHeld = true
      this.clearMining()
    } else {
      const food = this.hotbar.selectedStack?.item
      if (food === ItemId.RawMutton || food === ItemId.CookedMutton || food === ItemId.RottenFlesh || food === ItemId.RawChicken || food === ItemId.RawBeef) {
        if (this.survival.eat(food === ItemId.CookedMutton ? 7 : food === ItemId.RawMutton || food === ItemId.RawBeef ? 4 : food === ItemId.RawChicken ? 3 : 1)) {
          if (food === ItemId.CookedMutton) this.survival.heal(2)
          this.hotbar.consumeSelected()
          this.scheduleSave()
          this.reportHotbar()
          this.reportStatus()
        }
        return
      }
      if (!this.target) return
      if (this.world.getBlock(this.target.x, this.target.y, this.target.z) === BlockId.Chest) {
        const key = `${this.target.x},${this.target.y},${this.target.z}`
        if (!this.chests.has(key)) this.chests.set(key, Array(CHEST_SLOTS).fill(null))
        this.activeChest = key
        this.onInventoryRequest('chest')
        this.pause(true)
        return
      }
      if (this.world.getBlock(this.target.x, this.target.y, this.target.z) === BlockId.Workbench) {
        this.onInventoryRequest('workbench')
        this.pause(true)
        return
      }
      if (this.world.getBlock(this.target.x, this.target.y, this.target.z) === BlockId.Furnace) {
        this.onInventoryRequest('furnace')
        this.pause(true)
        return
      }
      if (isBedBlock(this.world.getBlock(this.target.x, this.target.y, this.target.z))) {
        if (this.clock.sleepUntilMorning()) {
          this.survival.heal(4)
          this.scheduleSave()
          this.applyEnvironment()
          this.onStatus('You slept until morning.')
        } else this.onStatus('You can sleep here at night.')
        return
      }
      const x = this.target.x + this.target.normalX
      const y = this.target.y + this.target.normalY
      const z = this.target.z + this.target.normalZ
      if (this.hotbar.selectedStack?.item === ItemId.Bed) {
        const facing = bedDirectionFromYaw(this.yaw)
        const head = bedHeadCell({ x, y, z }, facing)
        if (!this.edits.canAdd([[x, y, z], [head.x, head.y, head.z]], MAX_EDITS)) {
          this.onStatus('World edit limit reached. Existing edited blocks can still be changed.')
          return
        }
        if (placeBed(this.world, this.hotbar, this.player.position, x, y, z, facing)) {
          this.recordEdit(x, y, z, this.world.getBlock(x, y, z))
          this.recordEdit(head.x, head.y, head.z, this.world.getBlock(head.x, head.y, head.z))
          this.rebuildAround(x, z)
          this.rebuildAround(head.x, head.z)
          this.reportHotbar()
          this.reportStatus()
        } else this.onStatus('A bed needs two open spaces with solid ground beneath both.')
        return
      }
      if (this.hotbar.selectedStack?.item === ItemId.Chest && this.chests.size >= MAX_CHESTS) {
        this.onStatus('Chest limit reached in this world.')
        return
      }
      const selected = this.hotbar.selectedStack?.item
      if (selected !== undefined && blockForItem(selected) !== null && !this.edits.canAdd([[x, y, z]], MAX_EDITS)) {
        this.onStatus('World edit limit reached. Existing edited blocks can still be changed.')
        return
      }
      if (placeSelectedBlock(this.world, this.hotbar, this.player.position, x, y, z)) {
        this.recordEdit(x, y, z, this.world.getBlock(x, y, z))
        this.rebuildAround(x, z)
        this.reportHotbar()
        this.reportStatus()
      }
    }
    this.updateTarget()
  }

  private readonly onMouseUp = (event: MouseEvent): void => {
    if (event.button !== 0) return
    this.miningHeld = false
    this.clearMining()
  }

  private clearMining(): void {
    if (this.miningElapsed > 0) this.onMiningProgress(0, 0)
    this.miningElapsed = 0
    this.miningTarget = ''
    this.miningTool = null
  }

  private updateMining(dt: number): void {
    const target = this.target
    if (!this.miningHeld || !target || target.y === 0) { this.clearMining(); return }
    const block = this.world.getBlock(target.x, target.y, target.z)
    if (block === BlockId.Air) { this.clearMining(); return }
    if (block === BlockId.Chest && this.chests.get(keyForCell(target.x, target.y, target.z))?.some(stack => stack !== null)) {
      this.miningHeld = false
      this.clearMining()
      this.onStatus('Empty the chest before mining it.')
      return
    }
    const held = this.hotbar.selectedStack?.item ?? null
    const key = `${target.x},${target.y},${target.z}`
    if (key !== this.miningTarget || held !== this.miningTool) {
      this.miningTarget = key
      this.miningTool = held
      this.miningElapsed = 0
    }
    this.miningElapsed += dt
    const duration = miningSeconds(block, held)
    this.onMiningProgress(Math.min(1, this.miningElapsed / duration), duration)
    if (this.miningElapsed < duration) return
    const dropsNeeded = isBedBlock(block) ? 1 :
      Number(minedDropBlock(block, held) !== null) + Number(bedPartner(this.world, { x: target.x, y: target.y + 1, z: target.z }) !== null)
    if (this.drops.length + dropsNeeded > MAX_DROPS) {
      this.miningHeld = false
      this.clearMining()
      this.onStatus('Too many dropped blocks. Collect them or wait before mining.')
      return
    }
    const affected: Array<readonly [number, number, number]> = [[target.x, target.y, target.z]]
    const partner = isBedBlock(block) ? bedPartner(this.world, target) :
      bedPartner(this.world, { x: target.x, y: target.y + 1, z: target.z })
    if (partner) {
      if (!isBedBlock(block)) affected.push([target.x, target.y + 1, target.z])
      affected.push([partner.x, partner.y, partner.z])
    }
    if (!this.edits.canAdd(affected, MAX_EDITS)) {
      this.miningHeld = false
      this.clearMining()
      this.onStatus('World edit limit reached. Existing edited blocks can still be changed.')
      return
    }
    if (isBedBlock(block)) {
      const removed = removeBedBlocks(this.world, target)
      if (removed) {
        for (const cell of removed) {
          this.recordEdit(cell.x, cell.y, cell.z, this.world.getBlock(cell.x, cell.y, cell.z))
          this.rebuildAround(cell.x, cell.z)
        }
        this.spawnDrop(BlockId.Bed, target.x, target.y, target.z)
        if (held !== null && isEffectiveTool(block, held) && this.hotbar.damageSelectedTool(held)) this.reportHotbar()
      }
      this.clearMining()
      return
    }
    const replacement = this.world.naturalFluidAt(target.x, target.y, target.z)
    const unsupportedBed = removeBlockAndUnsupportedBed(this.world, target, replacement)
    if (unsupportedBed) {
      this.recordEdit(target.x, target.y, target.z, replacement)
      const drop = minedDropBlock(block, held)
      if (drop !== null) this.spawnDrop(drop, target.x, target.y, target.z)
      this.rebuildAround(target.x, target.z)
      if (unsupportedBed.length) {
        for (const cell of unsupportedBed) {
          this.recordEdit(cell.x, cell.y, cell.z, this.world.getBlock(cell.x, cell.y, cell.z))
          this.rebuildAround(cell.x, cell.z)
        }
        this.spawnDrop(BlockId.Bed, target.x, target.y + 1, target.z)
      }
      if (held !== null && isEffectiveTool(block, held) && this.hotbar.damageSelectedTool(held)) {
        this.reportHotbar()
        this.reportStatus()
      }
    }
    this.clearMining()
  }

  private spawnDrop(block: SolidBlock, x: number, y: number, z: number): void {
    const item = new DroppedBlock(block, x, y, z)
    this.drops.push({ item })
  }

  private updateDrops(dt: number): void {
    let pickedUp = false
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const drop = this.drops[i]
      drop.item.update(this.world, dt)
      if (drop.item.expired) {
        this.drops.splice(i, 1)
        this.scheduleSave()
        continue
      }
      if (!drop.item.nearPlayer(this.player.position)) continue
      if (this.hotbar.add(itemForBlock(drop.item.block), 1) !== 0) continue
      this.drops.splice(i, 1)
      this.scheduleSave()
      pickedUp = true
    }
    if (pickedUp) {
      this.reportHotbar()
      this.reportStatus()
    }
  }

  private updateLoot(dt: number): void {
    let collected = false
    for (let index = this.loot.length - 1; index >= 0; index--) {
      const drop = this.loot[index]
      if (!this.world.getChunk(chunkCoordinate(drop.x), chunkCoordinate(drop.z))) continue
      if (drop.item !== ItemId.BossEmblem) drop.age += dt
      if (drop.age >= 120) { this.loot.splice(index, 1); this.scheduleSave(); continue }
      if (Math.hypot(drop.x - this.player.position.x, drop.z - this.player.position.z) > 1.3 ||
        Math.abs(drop.y - this.player.position.y) > 2) continue
      if (this.hotbar.add(drop.item, 1) !== 0) continue
      this.loot.splice(index, 1)
      this.scheduleSave()
      collected = true
    }
    if (collected) { this.reportHotbar(); this.reportStatus() }
  }

  private handleDeath(): void {
    this.world.generateRegion(-2, 1, -2, 1)
    for (let z = -2; z <= 1; z++) for (let x = -2; x <= 1; x++) {
      for (const edit of this.edits.inChunk(x, z)) this.world.setBlock(...edit)
    }
    const spawn = findSafeSpawn(this.world)
    if (spawn) Object.assign(this.player.position, spawn)
    this.player.resetForRespawn()
    this.survival.respawn()
    this.scheduleSave()
    this.onStatus('You respawned with your inventory intact.')
  }

  private reportHotbar(): void {
    this.onHotbarChange(this.hotbar.view)
  }

  private reportBoss(): void {
    const state = this.follower.state
    const near = !!state && Math.hypot(state.x - this.player.position.x, state.z - this.player.position.z) <= 24
    this.onBossChange(this.follower.health, BOSS_MAX_HEALTH, !this.follower.defeated && (near || this.follower.engaged))
  }

  private streamAroundPlayer(): void {
    const lightCellX = Math.floor(this.player.position.x / 4)
    const lightCellZ = Math.floor(this.player.position.z / 4)
    if (lightCellX !== this.lightCellX || lightCellZ !== this.lightCellZ) {
      this.lightCellX = lightCellX
      this.lightCellZ = lightCellZ
      this.refreshLanternLights()
    }
    const cx = chunkCoordinate(this.player.position.x)
    const cz = chunkCoordinate(this.player.position.z)
    if (cx === this.streamChunkX && cz === this.streamChunkZ) return
    this.streamChunkX = cx
    this.streamChunkZ = cz
    const bounds = activeBounds(cx, cz)
    this.world.generateRegion(bounds.minX, bounds.maxX, bounds.minZ, bounds.maxZ)
    for (let z = bounds.minZ; z <= bounds.maxZ; z++) {
      for (let x = bounds.minX; x <= bounds.maxX; x++) {
        for (const edit of this.edits.inChunk(x, z)) this.world.setBlock(...edit)
      }
    }
    const dirty = this.world.consumeDirtyChunks()
    const visible = new Set<string>()
    for (let z = bounds.minZ; z <= bounds.maxZ; z++) {
      for (let x = bounds.minX; x <= bounds.maxX; x++) visible.add(chunkKey(x, z))
    }
    for (const [key, mesh] of this.meshes) {
      if (visible.has(key)) continue
      this.scene.remove(mesh)
      mesh.geometry.dispose()
      this.meshes.delete(key)
      this.groundCover.removeChunk(mesh.position.x / CHUNK_SIZE, mesh.position.z / CHUNK_SIZE)
    }
    for (let z = bounds.minZ; z <= bounds.maxZ; z++) {
      for (let x = bounds.minX; x <= bounds.maxX; x++) {
        const key = chunkKey(x, z)
        const chunk = this.world.getChunk(x, z)!
        const mesh = this.meshes.get(key)
        if (mesh && dirty.has(key)) {
          const oldGeometry = mesh.geometry
          mesh.geometry = meshChunk(this.world, chunk)
          oldGeometry.dispose()
          this.groundCover.updateChunk(x, z)
        } else if (!mesh) {
          const created = new THREE.Mesh(meshChunk(this.world, chunk), this.material)
          created.position.set(x * CHUNK_SIZE, 0, z * CHUNK_SIZE)
          this.scene.add(created)
          this.meshes.set(key, created)
          this.groundCover.updateChunk(x, z)
        }
      }
    }
  }

  private recordEdit(x: number, y: number, z: number, block: BlockId): void {
    this.edits.set([x, y, z, block])
    const key = keyForCell(x, y, z)
    if (block === BlockId.Chest) this.chests.set(key, Array(CHEST_SLOTS).fill(null))
    else this.chests.delete(key)
    if (this.lanterns.update(x, y, z, block)) this.refreshLanternLights()
    this.scheduleSave()
  }

  private refreshLanternLights(): void {
    const near = this.lanterns.near(this.player.position)
    for (let i = 0; i < this.lanternLights.length; i++) {
      const light = this.lanternLights[i]
      const lamp = near[i]
      light.visible = Boolean(lamp)
      if (lamp) light.position.set(lamp.x + 0.5, lamp.y + 0.5, lamp.z + 0.5)
    }
  }

  private scheduleSave(): void {
    if (!this.saveStore || this.saveTimer) return
    this.saveTimer = window.setTimeout(this.flushSave, 300)
  }

  private readonly flushSave = (): void => {
    if (this.saveTimer) window.clearTimeout(this.saveTimer)
    this.saveTimer = 0
    if (!this.saveStore) return
    const { x, y, z } = this.player.position
    const data: SaveData = {
      version: 1,
      seed: this.seed,
      edits: [...this.edits.values()],
      inventory: this.hotbar.view,
      player: { x, y, z, yaw: this.yaw, pitch: this.pitch },
      worldTimeSeconds: this.clock.seconds,
      terrainVersion: this.world.terrainVersion,
      survival: this.survival.snapshot,
      loot: this.loot.map(drop => ({ ...drop })),
      defeatedMobs: [...this.mobs.defeated],
      boss: this.follower.progress,
      drops: this.drops.filter(({ item }) => !item.expired).map(({ item }) => ({
        block: item.block, position: { ...item.position }, velocityY: item.velocityY, age: item.age,
      })),
      chests: [...this.chests].map(([key, slots]) => {
        const [cx, cy, cz] = key.split(',').map(Number)
        return { x: cx, y: cy, z: cz, slots: slots.map(stack => stack ? { ...stack } : null) }
      }),
    }
    const saved = this.saveStore.save(data)
    this.saveWarning = saved ? '' : 'Save failed; current progress was not written.'
    if (saved) {
      this.lastSavedPlayer = data.player
      this.lastSavedWorldTimeSeconds = this.clock.seconds
    }
    this.reportStatus()
  }

  private rebuildAround(x: number, z: number): void {
    for (const [cx, cz] of chunksAffectedByEdit(x, z)) this.rebuildChunk(cx, cz)
  }

  private rebuildChunk(cx: number, cz: number): void {
    const chunk = this.world.getChunk(cx, cz)
    const mesh = this.meshes.get(chunkKey(cx, cz))
    if (!chunk || !mesh) return
    const oldGeometry = mesh.geometry
    mesh.geometry = meshChunk(this.world, chunk)
    oldGeometry.dispose()
    this.groundCover.updateChunk(cx, cz)
  }

  private updateTarget(): void {
    if (!this.active) return
    this.camera.getWorldDirection(this.direction)
    const { x, y, z } = this.camera.position
    this.target = raycastBlocks(this.world, { x, y, z }, this.direction, 6)
    this.targetOutline.visible = this.target !== null
    if (this.target) {
      const block = this.world.getBlock(this.target.x, this.target.y, this.target.z)
      const height = isBedBlock(block) ? bedHeight(this.world, this.target) : 1
      this.targetOutline.scale.y = height
      this.targetOutline.position.set(this.target.x + 0.5, this.target.y + height / 2, this.target.z + 0.5)
    }
  }

  private readonly onBlur = (): void => {
    this.pause(true)
  }

  private readonly onVisibilityChange = (): void => {
    if (document.hidden) this.pause(true)
  }

  private readonly resize = (): void => {
    const width = Math.max(1, this.mount.clientWidth)
    const height = Math.max(1, this.mount.clientHeight)
    this.camera.aspect = width / height
    this.camera.updateProjectionMatrix()
    this.renderer.setSize(width, height)
  }

  private applyEnvironment(): void {
    const lighting = this.clock.lighting
    const underwater = this.player.headUnderwater
    const sky = underwater ? [18, 75, 88] : lighting.sky
    const background = this.scene.background as THREE.Color
    background.setRGB(sky[0] / 255, sky[1] / 255, sky[2] / 255, THREE.SRGBColorSpace)
    const fog = this.scene.fog as THREE.Fog
    fog.color.copy(background)
    fog.near = underwater ? 1 : lighting.fogNear
    fog.far = underwater ? 18 : lighting.fogFar
    this.ambientLight.intensity = underwater ? Math.max(0.45, lighting.ambient * 0.65) : lighting.ambient
    this.sunLight.intensity = underwater ? lighting.sun * 0.25 : lighting.sun
    this.sunLight.color.set(underwater ? '#79b8c0' : lighting.night ? '#b3c9ed' : '#fff3d4')
    this.sunLight.position.set(Math.cos(lighting.orbitAngle) * 80, Math.max(8, Math.abs(Math.sin(lighting.orbitAngle)) * 80), 25)
  }

  private reportStatus(): void {
    const { x, y, z } = this.player.position
    const selected = this.hotbar.selectedStack
    const item = selected ? `${ITEMS[selected.item].name}${ITEMS[selected.item].maxStack > 1 ? ` ×${selected.count}` : ''}` : 'Empty hand'
    const target = this.target ? this.world.getBlock(this.target.x, this.target.y, this.target.z) : BlockId.Air
    const targetName = target === BlockId.Air ? '' : ` · Target ${BLOCK_NAMES[target]}`
    const pickaxeHint = (target === BlockId.IronOre || target === BlockId.IronBlock) && minedDropBlock(target, selected?.item ?? null) === null
      ? ` · ${target === BlockId.IronBlock ? 'Iron' : 'Stone'} pickaxe needed for drop`
      : (target === BlockId.Stone || target === BlockId.Cobblestone || target === BlockId.Furnace || target === BlockId.SmoothStone || target === BlockId.StoneBricks || target === BlockId.Sandstone || target === BlockId.CharcoalBlock || target === BlockId.CutSandstone || target === BlockId.StoneTiles) && minedDropBlock(target, selected?.item ?? null) === null
        ? ' · Pickaxe needed for drop' : ''
    const waterHint = this.player.swimming ? ' · Swimming' : ''
    const edgeHint = x <= MIN_WORLD_CHUNK * CHUNK_SIZE + 0.5 || x >= (MAX_WORLD_CHUNK + 1) * CHUNK_SIZE - 0.5 ||
      z <= MIN_WORLD_CHUNK * CHUNK_SIZE + 0.5 || z >= (MAX_WORLD_CHUNK + 1) * CHUNK_SIZE - 0.5 ? ' · World edge' : ''
    const fallNotice = this.clock.seconds < this.fallNoticeUntil ? ` · ${this.fallNotice}` : ''
    this.onStatus(`X ${x.toFixed(1)} · Y ${y.toFixed(1)} · Z ${z.toFixed(1)} · ${this.clock.label} · Health ${this.survival.health}/20 · Hunger ${this.survival.hunger}/20 · ${item}${targetName}${pickaxeHint}${waterHint}${edgeHint} · Seed ${this.seed} · ${this.world.chunkCount} chunks${fallNotice}${this.saveWarning ? ` · ${this.saveWarning}` : ''}`)
    this.onSurvivalChange(this.survival.health, this.survival.hunger)
  }

  private readonly tick = (now: number): void => {
    const delta = this.lastFrame ? Math.min((now - this.lastFrame) / 1000, 0.1) : 0
    this.lastFrame = now
    if (this.active) {
      this.streamAroundPlayer()
      this.accumulator += delta
      let steps = 0
      while (this.accumulator >= 1 / 60 && steps < 6) {
        this.clock.advance(1 / 60)
        this.attackCooldown = Math.max(0, this.attackCooldown - 1 / 60)
        const moving = this.keyboard.forward !== 0 || this.keyboard.strafe !== 0
        const sprinting = this.keyboard.sprint && moving && this.survival.hunger > 0
        this.player.update({
          forward: this.keyboard.forward,
          strafe: this.keyboard.strafe,
          sprint: sprinting,
          jump: this.keyboard.jump,
          yaw: this.yaw,
        }, 1 / 60)
        const fallDamage = fallDamageFromDistance(this.player.landingDistance)
        if (fallDamage && this.survival.damage(fallDamage)) {
          if (this.survival.health === 0) {
            this.handleDeath()
            this.fallNotice = 'Fatal fall; respawned with inventory'
          } else {
            this.scheduleSave()
            this.fallNotice = `Hard landing: -${fallDamage} health`
          }
          this.fallNoticeUntil = this.clock.seconds + 3
          this.reportStatus()
        }
        if (this.survival.update(1 / 60, sprinting)) this.scheduleSave()
        const damage = this.mobs.update(1 / 60, this.player.position, this.clock.lighting.night)
        this.follower.update(1 / 60, this.player.position, this.yaw, this.pitch)
        if (damage && this.survival.damage(damage)) {
          if (this.survival.health === 0) this.handleDeath()
          else this.scheduleSave()
        }
        this.updateMining(1 / 60)
        this.updateDrops(1 / 60)
        this.updateLoot(1 / 60)
        this.accumulator -= 1 / 60
        steps++
      }
      if (steps === 6) this.accumulator = 0
      this.environmentTimer += delta
      if (this.environmentTimer >= 0.25) {
        this.applyEnvironment()
        this.environmentTimer = 0
      }
      this.statusTimer += delta
      if (this.statusTimer > 0.25) {
        this.reportStatus()
        this.reportBoss()
        this.statusTimer = 0
      }
      this.autosaveTimer += delta
      if (this.autosaveTimer >= 5) {
        this.autosaveTimer = 0
        const { x, y, z } = this.player.position
        if (needsPeriodicSave(this.lastSavedPlayer, { x, y, z, yaw: this.yaw, pitch: this.pitch }, this.drops.some(({ item }) => item.hasLoadedTerrain(this.world))) ||
          this.clock.seconds - this.lastSavedWorldTimeSeconds >= 30) this.scheduleSave()
      }
    } else {
      this.accumulator = 0
    }

    const { x, y, z } = this.player.position
    this.camera.position.set(x, y + EYE_HEIGHT, z)
    this.camera.rotation.order = 'YXZ'
    this.camera.rotation.y = this.yaw
    this.camera.rotation.x = this.pitch
    this.updateTarget()
    this.dropTime += delta
    this.dropInstances.update(this.drops, this.dropTime)
    this.mobVisuals.update(this.mobs.mobs.values(), delta)
    const follower = this.follower.state
    this.followerVisual.update(follower, !!follower && this.meshes.has(chunkKey(chunkCoordinate(follower.x), chunkCoordinate(follower.z))))
    this.lootVisuals.update(this.loot, this.dropTime)
    this.renderer.render(this.scene, this.camera)
    this.animationId = requestAnimationFrame(this.tick)
  }
}
