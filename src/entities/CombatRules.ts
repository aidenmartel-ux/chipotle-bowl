import { ItemId } from '../items/ItemRegistry'

export function attackDamage(item: ItemId | null): number {
  if (item === ItemId.StoneSword) return 3
  if (item === ItemId.WoodenSword || item === ItemId.IronAxe) return 2
  if (item === ItemId.WoodenAxe || item === ItemId.StoneAxe) return 2
  return 1
}
