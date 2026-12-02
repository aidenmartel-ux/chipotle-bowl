import { CRAFTING_SLOTS, HOTBAR_SIZE, TOTAL_SLOTS, type HotbarView, type ItemStack } from '../items/Hotbar'
import { ITEMS, type ItemId } from '../items/ItemRegistry'
import { maxToolDurability } from '../items/ToolRules'
import type { Position } from '../physics/CharacterController'
import { validSurvival, type SavedSurvival } from '../player/SurvivalStats'
import { BlockId, isBlockId, isSolid, type SolidBlock } from '../world/blocks'
import { WORLD_HEIGHT } from '../world/coordinates'
import { validWorldTime } from '../world/WorldClock'
import { BOSS_MAX_HEALTH, type BossProgress } from '../entities/ElEmpleado'

export type SavedEdit = [number, number, number, BlockId]
export type SavedDrop = { block: SolidBlock; position: Position; velocityY: number; age: number }
export type SavedChest = { x: number; y: number; z: number; slots: Array<ItemStack | null> }
export type SavedLoot = { item: ItemId; x: number; y: number; z: number; age: number }
export type SaveData = {
  version: 1
  seed: string
  edits: SavedEdit[]
  inventory: HotbarView
  player: Position & { yaw: number; pitch: number }
  worldTimeSeconds?: number
  terrainVersion?: 1 | 2 | 3 | 4 | 5
  survival?: SavedSurvival
  loot?: SavedLoot[]
  defeatedMobs?: string[]
  boss?: BossProgress
  drops: SavedDrop[]
  chests?: SavedChest[]
}

export function needsPeriodicSave(previous: SaveData['player'] | null, current: SaveData['player'], hasDrops: boolean): boolean {
  if (!previous || hasDrops) return true
  return Math.hypot(current.x - previous.x, current.y - previous.y, current.z - previous.z) > 0.01 ||
    Math.abs(current.yaw - previous.yaw) > 0.001 || Math.abs(current.pitch - previous.pitch) > 0.001
}

type StoragePort = Pick<Storage, 'getItem' | 'setItem'>
export const MAX_EDITS = 100_000
export const MAX_DROPS = 2_000
export const CHEST_SLOTS = 16
export const MAX_CHESTS = 512

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null
}

function finite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function validStack(value: unknown): value is ItemStack | null {
  if (value === null) return true
  const stack = record(value)
  if (!stack || !Number.isInteger(stack.item) || !(stack.item as number in ITEMS)) return false
  const definition = ITEMS[stack.item as ItemId]
  if (!Number.isInteger(stack.count) || Number(stack.count) < 1 || Number(stack.count) > definition.maxStack) return false
  const maxDurability = maxToolDurability(stack.item as ItemId)
  if (maxDurability === null) return stack.durability === undefined
  return stack.durability === undefined ||
    Number.isInteger(stack.durability) && Number(stack.durability) >= 1 && Number(stack.durability) <= maxDurability
}

function validSlots(value: unknown, length: number): value is Array<ItemStack | null> {
  return Array.isArray(value) && value.length === length && value.every(validStack)
}

function validPosition(value: unknown): value is Position {
  const position = record(value)
  return !!position && finite(position.x) && finite(position.y) && finite(position.z) &&
    Math.abs(position.x) < 4096 && Math.abs(position.z) < 4096 && position.y >= 0 && position.y < WORLD_HEIGHT
}

function validSaveData(parsed: unknown, seed: string): parsed is SaveData {
  const data = record(parsed)
  if (!data || data.version !== 1 || typeof data.seed !== 'string' || data.seed !== seed) return false
  if (!Array.isArray(data.edits) || data.edits.length > MAX_EDITS || !data.edits.every(edit =>
    Array.isArray(edit) && edit.length === 4 && edit.slice(0, 3).every(Number.isInteger) &&
    Math.abs(edit[0]) < 4096 && Math.abs(edit[2]) < 4096 && edit[1] > 0 && edit[1] < WORLD_HEIGHT && isBlockId(edit[3]))) return false
  const inventory = record(data.inventory)
  if (!inventory || !validSlots(inventory.slots, HOTBAR_SIZE) ||
    !validSlots(inventory.inventory, TOTAL_SLOTS - HOTBAR_SIZE) ||
    !validSlots(inventory.crafting, CRAFTING_SLOTS) ||
    !validStack(inventory.cursor) || !Number.isInteger(inventory.selected) ||
    Number(inventory.selected) < 0 || Number(inventory.selected) >= HOTBAR_SIZE ||
    !(inventory.cursorSource === null || Number.isInteger(inventory.cursorSource) &&
      Number(inventory.cursorSource) >= 0 && Number(inventory.cursorSource) < TOTAL_SLOTS + CRAFTING_SLOTS) ||
    (inventory.cursor === null) !== (inventory.cursorSource === null)) return false
  const player = record(data.player)
  if (!player || !validPosition(data.player) || !finite(player.yaw) || !finite(player.pitch) ||
    Math.abs(player.yaw) > 100_000 || Math.abs(player.pitch) > Math.PI / 2) return false
  if (data.worldTimeSeconds !== undefined && !validWorldTime(data.worldTimeSeconds)) return false
  if (data.terrainVersion !== undefined && data.terrainVersion !== 1 && data.terrainVersion !== 2 && data.terrainVersion !== 3 && data.terrainVersion !== 4 && data.terrainVersion !== 5) return false
  if (data.survival !== undefined && !validSurvival(data.survival)) return false
  if (data.loot !== undefined && (!Array.isArray(data.loot) || data.loot.length > 2000 || !data.loot.every(value => {
    const loot = record(value)
    return !!loot && Number.isInteger(loot.item) && (loot.item as number in ITEMS) &&
      finite(loot.x) && finite(loot.y) && finite(loot.z) && Math.abs(loot.x) < 4096 && Math.abs(loot.z) < 4096 &&
      loot.y >= 0 && loot.y < WORLD_HEIGHT && finite(loot.age) && loot.age >= 0 && loot.age < 120
  }))) return false
  if (data.defeatedMobs !== undefined && (!Array.isArray(data.defeatedMobs) || data.defeatedMobs.length > 2048 ||
    !data.defeatedMobs.every(id => typeof id === 'string' && /^-?\d+,-?\d+,(sheep|chicken|cow|zombie)$/.test(id)))) return false
  if (data.boss !== undefined) {
    const boss = record(data.boss)
    if (!boss || typeof boss.defeated !== 'boolean' || !Number.isInteger(boss.health) ||
      Number(boss.health) < 0 || Number(boss.health) > BOSS_MAX_HEALTH ||
      (boss.defeated ? boss.health !== 0 : boss.health === 0)) return false
  }
  if (!Array.isArray(data.drops) || data.drops.length > MAX_DROPS || !data.drops.every(drop => {
    const item = record(drop)
    return !!item && isBlockId(item.block) && isSolid(item.block) &&
      validPosition(item.position) && finite(item.velocityY) && Math.abs(item.velocityY) <= 25 &&
      finite(item.age) && item.age >= 0 && item.age < 120
  })) return false
  if (data.chests !== undefined) {
    if (!Array.isArray(data.chests) || data.chests.length > MAX_CHESTS) return false
    const seen = new Set<string>()
    const editedBlocks = new Map<string, BlockId>()
    for (const edit of data.edits) editedBlocks.set(`${edit[0]},${edit[1]},${edit[2]}`, edit[3])
    for (const value of data.chests) {
      const chest = record(value)
      if (!chest || !Number.isInteger(chest.x) || !Number.isInteger(chest.y) || !Number.isInteger(chest.z) ||
        Math.abs(Number(chest.x)) >= 4096 || Math.abs(Number(chest.z)) >= 4096 || Number(chest.y) <= 0 || Number(chest.y) >= WORLD_HEIGHT ||
        !validSlots(chest.slots, CHEST_SLOTS)) return false
      const key = `${chest.x},${chest.y},${chest.z}`
      if (seen.has(key)) return false
      seen.add(key)
      if (editedBlocks.get(key) !== BlockId.Chest) return false
    }
  }
  return true
}

export function parseSave(raw: string, seed: string): SaveData | null {
  let parsed: unknown
  try { parsed = JSON.parse(raw) } catch { return null }
  return validSaveData(parsed, seed) ? parsed : null
}

function backupHash(raw: string): string {
  let hash = 2166136261
  for (let index = 0; index < raw.length; index++) {
    hash ^= raw.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return (hash >>> 0).toString(16).padStart(8, '0')
}

export class SaveStore {
  private readonly invalidRaw = new Map<string, string>()

  constructor(private readonly storage: StoragePort) {}

  key(seed: string): string { return `chipotle-bowl:save:v1:${seed}` }

  load(seed: string): { data: SaveData | null; error: string | null } {
    try {
      const raw = this.storage.getItem(this.key(seed))
      if (raw === null) {
        this.invalidRaw.delete(seed)
        return { data: null, error: null }
      }
      const data = parseSave(raw, seed)
      if (data) {
        this.invalidRaw.delete(seed)
        return { data, error: null }
      }
      this.invalidRaw.set(seed, raw)
      return { data: null, error: 'Invalid save; original will be backed up before new progress is saved.' }
    } catch {
      return { data: null, error: 'Local save storage is unavailable.' }
    }
  }

  save(data: SaveData): boolean {
    try {
      if (!validSaveData(data, data.seed)) return false
      const original = this.invalidRaw.get(data.seed)
      if (original !== undefined) {
        const backupKey = `${this.key(data.seed)}:invalid-backup:${backupHash(original)}`
        const existing = this.storage.getItem(backupKey)
        if (existing === null) this.storage.setItem(backupKey, original)
        else if (existing !== original) return false
      }
      this.storage.setItem(this.key(data.seed), JSON.stringify(data))
      this.invalidRaw.delete(data.seed)
      return true
    } catch { return false }
  }
}
