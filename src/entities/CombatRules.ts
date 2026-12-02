import { ItemId } from '../items/ItemRegistry'

export function attackDamage(item: ItemId | null): number {
  if (item === ItemId.IronSword) return 9
  if (item === ItemId.StoneSword) return 6
  if (item === ItemId.WoodenSword) return 4
  if (item === ItemId.IronAxe) return 3
  if (item === ItemId.WoodenAxe || item === ItemId.StoneAxe) return 2
  return 1
}
