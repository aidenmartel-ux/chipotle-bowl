import { describe, expect, it } from 'vitest'
import { Hotbar } from '../src/items/Hotbar'
import { ItemId } from '../src/items/ItemRegistry'
import { SaveStore, needsPeriodicSave, parseSave, type SaveData } from '../src/persistence/SaveStore'
import { World } from '../src/world/World'
import { BlockId } from '../src/world/blocks'
import { STONE_TOOL_DURABILITY, WOODEN_TOOL_DURABILITY } from '../src/items/ToolRules'
import { SmeltRecipeId, smeltRecipeById } from '../src/items/Smelting'

function snapshot(seed = 'world-a'): SaveData {
  const hotbar = new Hotbar()
  hotbar.add(ItemId.Log, 3)
  hotbar.add(ItemId.Workbench, 1)
  hotbar.clickSlot(0, 'right')
  return {
    version: 1,
    seed,
    edits: [[-16, 20, 0, BlockId.Air], [15, 20, -1, BlockId.Workbench]],
    inventory: hotbar.view,
    player: { x: 0.5, y: 20, z: -0.5, yaw: 1.3, pitch: -0.2 },
    drops: [{ block: BlockId.Log, position: { x: 2.5, y: 20.14, z: 3.5 }, velocityY: 0, age: 5 }],
  }
}

describe('versioned local saves', () => {
  it('skips repeated idle autosaves but keeps movement, looking, and live drops eligible', () => {
    const player = snapshot().player
    expect(needsPeriodicSave(null, player, false)).toBe(true)
    expect(needsPeriodicSave(player, { ...player }, false)).toBe(false)
    expect(needsPeriodicSave(player, { ...player, y: player.y + 0.00001 }, false)).toBe(false)
    expect(needsPeriodicSave(player, { ...player, x: player.x + 0.02 }, false)).toBe(true)
    expect(needsPeriodicSave(player, { ...player, yaw: player.yaw + 0.002 }, false)).toBe(true)
    expect(needsPeriodicSave(player, { ...player, pitch: player.pitch + 0.002 }, false)).toBe(true)
    expect(needsPeriodicSave(player, player, true)).toBe(true)
  })

  it('round trips edits across chunk edges, a held stack, selection, and a falling drop by seed', () => {
    const values = new Map<string, string>()
    const storage = {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => { values.set(key, value) },
    }
    const store = new SaveStore(storage)
    const original = snapshot()
    expect(store.save(original)).toBe(true)
    expect(store.load('world-a')).toEqual({ data: original, error: null })
    expect(store.load('world-b')).toEqual({ data: null, error: null })
    const restored = new Hotbar()
    restored.restore(store.load('world-a').data!.inventory)
    expect(restored.view).toEqual(original.inventory)

    const world = new World('world-a')
    world.generateRegion(-2, 1, -2, 1)
    for (const edit of store.load('world-a').data!.edits) world.setBlock(...edit)
    expect(world.getBlock(-16, 20, 0)).toBe(BlockId.Air)
    expect(world.getBlock(15, 20, -1)).toBe(BlockId.Workbench)
  })

  it('round trips dark planks without changing the supported save version', () => {
    const original = snapshot()
    original.edits.push([16, 20, -16, BlockId.DarkPlanks])
    original.inventory = { ...original.inventory, slots: original.inventory.slots.map((stack, index) => index === 2 ? { item: ItemId.DarkPlanks, count: 4 } : stack) }
    original.drops.push({ block: BlockId.DarkPlanks, position: { x: 16.5, y: 21, z: -16.5 }, velocityY: 0, age: 1 })
    expect(parseSave(JSON.stringify(original), original.seed)).toEqual(original)
    expect(parseSave(JSON.stringify(snapshot()), original.seed)).toEqual(snapshot())
  })

  it('accepts an explicit new terrain version while keeping older saves on legacy generation', () => {
    const legacy = snapshot()
    expect(parseSave(JSON.stringify(legacy), legacy.seed)?.terrainVersion).toBeUndefined()
    const caves = { ...legacy, terrainVersion: 2 }
    expect(parseSave(JSON.stringify(caves), legacy.seed)).toEqual(caves)
    const network = { ...legacy, terrainVersion: 3 }
    expect(parseSave(JSON.stringify(network), legacy.seed)).toEqual(network)
    const refined = { ...legacy, terrainVersion: 4 }
    expect(parseSave(JSON.stringify(refined), legacy.seed)).toEqual(refined)
    const deeperWater = { ...legacy, terrainVersion: 5 }
    expect(parseSave(JSON.stringify(deeperWater), legacy.seed)).toEqual(deeperWater)
    expect(parseSave(JSON.stringify({ ...legacy, terrainVersion: 6 }), legacy.seed)).toBeNull()
  })

  it('round trips player survival, loot, and defeated mobs while rejecting malformed additions', () => {
    const base = snapshot()
    const current = { ...base, survival: { health: 14, hunger: 9, sprintExhaustion: 12, starvationTime: 0 },
      loot: [{ item: ItemId.Wool, x: 1.5, y: 18, z: -2.5, age: 4 }], defeatedMobs: ['-1,2,sheep'] }
    expect(parseSave(JSON.stringify(current), base.seed)).toEqual(current)
    expect(parseSave(JSON.stringify({ ...current, survival: { ...current.survival, hunger: -1 } }), base.seed)).toBeNull()
    expect(parseSave(JSON.stringify({ ...current, defeatedMobs: ['bad'] }), base.seed)).toBeNull()
    expect(parseSave(JSON.stringify({ ...current, loot: [{ ...current.loot[0], age: 121 }] }), base.seed)).toBeNull()
  })

  it('restores chicken loot and defeats without changing the v1 save format', () => {
    const save = snapshot('chicken-save')
    save.loot = [{ item: ItemId.RawChicken, x: -2.5, y: 18, z: 3.5, age: 2 },
      { item: ItemId.Feather, x: -2.5, y: 18, z: 3.5, age: 2 }]
    save.inventory = { ...save.inventory, slots: save.inventory.slots.map((stack, index) =>
      index === 1 ? { item: ItemId.Feather, count: 3 } : stack) }
    save.defeatedMobs = ['-2,1,chicken']
    expect(parseSave(JSON.stringify(save), save.seed)).toEqual(save)
    expect(parseSave(JSON.stringify(snapshot('old-save')), 'old-save')).toEqual(snapshot('old-save'))
  })

  it('restores cow loot and defeats in the existing v1 save format', () => {
    const save = snapshot('cow-save')
    save.loot = [{ item: ItemId.RawBeef, x: 3.5, y: 18, z: -2.5, age: 2 },
      { item: ItemId.Leather, x: 3.5, y: 18, z: -2.5, age: 2 }]
    save.defeatedMobs = ['2,-1,cow']
    expect(parseSave(JSON.stringify(save), save.seed)).toEqual(save)
  })

  it('keeps boss health and unique reward across v1 reloads while accepting old saves', () => {
    const old = snapshot('boss-save')
    expect(parseSave(JSON.stringify(old), old.seed)).toEqual(old)
    const damaged = { ...old, boss: { health: 73, defeated: false } }
    expect(parseSave(JSON.stringify(damaged), old.seed)).toEqual(damaged)
    const defeated = { ...old, boss: { health: 0, defeated: true }, loot: [{ item: ItemId.BossEmblem, x: 1.5, y: 18, z: 2.5, age: 0 }] }
    expect(parseSave(JSON.stringify(defeated), old.seed)).toEqual(defeated)
    expect(parseSave(JSON.stringify({ ...old, boss: { health: 151, defeated: false } }), old.seed)).toBeNull()
    expect(parseSave(JSON.stringify({ ...old, boss: { health: 0, defeated: false } }), old.seed)).toBeNull()
    expect(parseSave(JSON.stringify({ ...old, boss: { health: 1, defeated: true } }), old.seed)).toBeNull()
  })

  it('rejects malformed, incompatible, and oversized save data without partial restoration', () => {
    const good = snapshot()
    expect(parseSave('{', good.seed)).toBeNull()
    expect(parseSave(JSON.stringify({ ...good, version: 2 }), good.seed)).toBeNull()
    expect(parseSave(JSON.stringify(good), 'other-seed')).toBeNull()
    expect(parseSave(JSON.stringify({ ...good, inventory: { ...good.inventory, slots: [{ item: ItemId.Log, count: 999 }] } }), good.seed)).toBeNull()
    expect(parseSave(JSON.stringify({ ...good, edits: [[-16, 0, 0, BlockId.Air]] }), good.seed)).toBeNull()
    expect(parseSave(JSON.stringify({ ...good, edits: [[-16, 20, 0, 34]] }), good.seed)).toBeNull()
    expect(parseSave(JSON.stringify({ ...good, edits: [[-16, 20, 0, 1.5]] }), good.seed)).toBeNull()
    expect(parseSave(JSON.stringify({ ...good, drops: [{ ...good.drops[0], age: 121 }] }), good.seed)).toBeNull()
  })

  it('accepts exactly the saved drop limit and rejects one more', () => {
    const atLimit = snapshot()
    const drop = atLimit.drops[0]
    atLimit.drops = Array.from({ length: 2000 }, () => ({ ...drop, position: { ...drop.position } }))
    expect(parseSave(JSON.stringify(atLimit), atLimit.seed)?.drops).toHaveLength(2000)
    const overLimit = { ...atLimit, drops: [...atLimit.drops, { ...drop }] }
    expect(parseSave(JSON.stringify(overLimit), overLimit.seed)).toBeNull()
    const values = new Map<string, string>()
    const store = new SaveStore({ getItem: key => values.get(key) ?? null, setItem: (key, value) => { values.set(key, value) } })
    expect(store.save(atLimit)).toBe(true)
    const validBytes = values.get(store.key(atLimit.seed))
    expect(store.save(overLimit)).toBe(false)
    expect(values.get(store.key(atLimit.seed))).toBe(validBytes)
  })

  it('reports storage failures instead of claiming a save succeeded', () => {
    const store = new SaveStore({
      getItem: () => { throw new Error('blocked') },
      setItem: () => { throw new Error('quota') },
    })
    expect(store.load('world-a').error).toBe('Local save storage is unavailable.')
    expect(store.save(snapshot())).toBe(false)
  })

  it('does not overwrite a good save with a snapshot the loader would reject', () => {
    const values = new Map<string, string>()
    const store = new SaveStore({
      getItem: key => values.get(key) ?? null,
      setItem: (key, value) => { values.set(key, value) },
    })
    const original = snapshot()
    expect(store.save(original)).toBe(true)
    const tooManyDrops = { ...original, drops: Array.from({ length: 2001 }, () => ({ ...original.drops[0] })) }
    expect(store.save(tooManyDrops)).toBe(false)
    expect(store.load(original.seed)).toEqual({ data: original, error: null })
  })

  it('keeps an invalid original save when a fresh world is first saved', () => {
    const values = new Map<string, string>()
    const store = new SaveStore({
      getItem: key => values.get(key) ?? null,
      setItem: (key, value) => { values.set(key, value) },
    })
    const original = '{broken save'
    values.set(store.key('world-a'), original)
    expect(store.load('world-a').data).toBeNull()
    expect(store.save(snapshot())).toBe(true)
    expect(store.load('world-a').data).toEqual(snapshot())
    expect([...values].some(([key, value]) => key.startsWith(`${store.key('world-a')}:invalid-backup`) && value === original)).toBe(true)
  })

  it('retains the invalid original when its backup cannot be written', () => {
    const original = '{broken save'
    const values = new Map<string, string>()
    const store = new SaveStore({
      getItem: key => values.get(key) ?? null,
      setItem: (key, value) => {
        if (key.includes(':invalid-backup:')) throw new Error('quota')
        values.set(key, value)
      },
    })
    values.set(store.key('world-a'), original)
    expect(store.load('world-a').data).toBeNull()
    expect(store.save(snapshot())).toBe(false)
    expect(values.get(store.key('world-a'))).toBe(original)
  })

  it('isolates seeds and keeps edits, worn tools, chests, drops, and world time together', () => {
    const values = new Map<string, string>()
    const store = new SaveStore({
      getItem: key => values.get(key) ?? null,
      setItem: (key, value) => { values.set(key, value) },
    })
    const inventory = new Hotbar()
    inventory.add(ItemId.StonePickaxe, 1)
    inventory.damageSelectedTool(ItemId.StonePickaxe)
    inventory.add(ItemId.Planks, 7)
    const worldA: SaveData = {
      version: 1, seed: 'world-a',
      edits: [[-16, 19, -1, BlockId.Chest], [16, 20, 0, BlockId.Air], [17, 20, 0, BlockId.Planks]],
      inventory: inventory.view,
      player: { x: -15.5, y: 19, z: -0.5, yaw: 0.4, pitch: -0.2 },
      drops: [{ block: BlockId.DarkLog, position: { x: -17.5, y: 20.14, z: -1.5 }, velocityY: -1, age: 119.5 }],
      chests: [{ x: -16, y: 19, z: -1, slots: [{ item: ItemId.Planks, count: 3 }, ...Array(15).fill(null)] }],
      worldTimeSeconds: 900,
    }
    const worldB = { ...snapshot('world-b'), worldTimeSeconds: 400 }
    expect(store.save(worldA)).toBe(true)
    expect(store.save(worldB)).toBe(true)
    expect(store.load('world-a').data).toEqual(worldA)
    expect(store.load('world-b').data).toEqual(worldB)
    expect(store.load('world-c').data).toBeNull()
    const restored = new Hotbar()
    restored.restore(store.load('world-a').data!.inventory)
    expect(restored.selectedStack).toEqual({ item: ItemId.StonePickaxe, count: 1, durability: 131 })
  })

  it('saves complete atomic smelts before and after reload without intermediate furnace state', () => {
    const values = new Map<string, string>()
    const store = new SaveStore({
      getItem: key => values.get(key) ?? null,
      setItem: (key, value) => { values.set(key, value) },
    })
    const inventory = new Hotbar()
    inventory.add(ItemId.Sand, 2)
    inventory.add(ItemId.Planks, 2)
    const saved: SaveData = {
      version: 1, seed: 'atomic-smelt', edits: [[1, 19, 1, BlockId.Furnace]],
      inventory: inventory.view, player: { x: 0.5, y: 20, z: 0.5, yaw: 0, pitch: 0 }, drops: [],
    }
    expect(store.save(saved)).toBe(true)
    const before = new Hotbar()
    before.restore(store.load(saved.seed).data!.inventory)
    expect(before.count(ItemId.Sand)).toBe(2)
    expect(before.count(ItemId.Planks)).toBe(2)
    expect(before.count(ItemId.Glass)).toBe(0)
    expect(before.smelt(smeltRecipeById(SmeltRecipeId.Glass)!)).toBe(true)
    expect(store.save({ ...saved, inventory: before.view })).toBe(true)
    const after = new Hotbar()
    after.restore(store.load(saved.seed).data!.inventory)
    expect(after.count(ItemId.Sand)).toBe(1)
    expect(after.count(ItemId.Planks)).toBe(1)
    expect(after.count(ItemId.Glass)).toBe(1)
    expect(after.smelt(smeltRecipeById(SmeltRecipeId.Glass)!)).toBe(true)
    expect(after.count(ItemId.Glass)).toBe(2)
  })

  it('keeps worn tool durability and reads older saves without that field', () => {
    const base = snapshot()
    const saved = { ...base, inventory: { ...base.inventory, slots: [...base.inventory.slots] } }
    saved.inventory.slots[0] = { item: ItemId.WoodenAxe, count: 1, durability: 7 }
    expect(parseSave(JSON.stringify(saved), saved.seed)?.inventory.slots[0]?.durability).toBe(7)
    const invalid = { ...saved, inventory: { ...saved.inventory, slots: [...saved.inventory.slots] } }
    invalid.inventory.slots[0] = { item: ItemId.WoodenAxe, count: 1, durability: WOODEN_TOOL_DURABILITY + 1 }
    expect(parseSave(JSON.stringify(invalid), saved.seed)).toBeNull()
    const old = { ...saved, inventory: { ...saved.inventory, slots: [...saved.inventory.slots] } }
    old.inventory.slots[0] = { item: ItemId.WoodenAxe, count: 1 }
    const restored = new Hotbar()
    restored.restore(parseSave(JSON.stringify(old), saved.seed)!.inventory)
    expect(restored.selectedStack?.durability).toBe(WOODEN_TOOL_DURABILITY)
  })

  it('round trips cobblestone edits and accepts stone tools only within their durability range', () => {
    const base = snapshot()
    const saved = { ...base, edits: [[-17, 19, 16, BlockId.Cobblestone] as [number, number, number, BlockId]], inventory: { ...base.inventory, slots: [...base.inventory.slots] } }
    saved.inventory.slots[0] = { item: ItemId.StonePickaxe, count: 1, durability: STONE_TOOL_DURABILITY }
    expect(parseSave(JSON.stringify(saved), saved.seed)?.edits).toEqual(saved.edits)
    const invalid = { ...saved, inventory: { ...saved.inventory, slots: [...saved.inventory.slots] } }
    invalid.inventory.slots[0] = { item: ItemId.StonePickaxe, count: 1, durability: STONE_TOOL_DURABILITY + 1 }
    expect(parseSave(JSON.stringify(invalid), saved.seed)).toBeNull()
  })

  it('restores furnace, smooth stone, and glass edits and inventory from older save format', () => {
    const saved = snapshot()
    saved.edits = [[1, 19, 1, BlockId.Furnace], [2, 19, 1, BlockId.SmoothStone], [3, 19, 1, BlockId.Glass], [4, 19, 1, BlockId.Lantern]]
    const inventory = { ...saved.inventory, slots: [...saved.inventory.slots] }
    inventory.slots[0] = { item: ItemId.Glass, count: 2 }
    saved.inventory = inventory
    expect(parseSave(JSON.stringify(saved), saved.seed)).toEqual(saved)
  })

  it('round trips umbral wood blocks, leaves, drops, and inventory through the existing save version', () => {
    const saved = snapshot()
    saved.edits = [[-17, 20, 16, BlockId.DarkLog], [16, 21, -17, BlockId.DarkLeaves]]
    saved.drops = [{ block: BlockId.DarkLog, position: { x: 1.5, y: 20.14, z: 1.5 }, velocityY: 0, age: 1 }]
    saved.inventory = { ...saved.inventory, slots: [{ item: ItemId.DarkLeaves, count: 2 }, ...saved.inventory.slots.slice(1)] }
    expect(parseSave(JSON.stringify(saved), saved.seed)).toEqual(saved)
  })

  it('restores water edits but rejects water as an inventory drop', () => {
    const saved = snapshot()
    saved.edits = [[-16, 12, 0, BlockId.Water], [15, 12, -1, BlockId.Air]]
    expect(parseSave(JSON.stringify(saved), saved.seed)).toEqual(saved)
    const invalid = { ...saved, drops: [{ ...saved.drops[0], block: BlockId.Water }] }
    expect(parseSave(JSON.stringify(invalid), saved.seed)).toBeNull()
  })

  it('accepts saved world time and remains compatible with older saves without it', () => {
    const old = snapshot()
    expect(parseSave(JSON.stringify(old), old.seed)).toEqual(old)
    const timed = { ...old, worldTimeSeconds: 987.5 }
    expect(parseSave(JSON.stringify(timed), timed.seed)).toEqual(timed)
    for (const invalid of [-1, 1_000_000_001, 'night', Number.NaN]) {
      expect(parseSave(JSON.stringify({ ...timed, worldTimeSeconds: invalid }), timed.seed)).toBeNull()
    }
  })
})
