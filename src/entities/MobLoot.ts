import { ItemId } from '../items/ItemRegistry'
import type { MobKind } from './MobSystem'

export const MOB_DROPS: Record<MobKind, readonly ItemId[]> = {
  sheep: [ItemId.Wool, ItemId.RawMutton],
  chicken: [ItemId.RawChicken, ItemId.Feather],
  cow: [],
  zombie: [ItemId.RottenFlesh],
}

export const MOB_NAMES: Record<MobKind, string> = {
  sheep: 'Sheep',
  chicken: 'Chicken',
  cow: 'Cow',
  zombie: 'Zombie',
}
