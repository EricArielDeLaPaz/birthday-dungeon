import { addStatus, DEBUFF_STATUS_KINDS, type Unit } from '../engine/combat'

export type ItemId = 'healing-potion' | 'cleanse-herb' | 'valor-tonic' | 'ironbark-draught' | 'revive-feather'
export type ShopItem = { id: ItemId; name: string; cost: number; description: string }
export const repeatableShopItemIds: ReadonlySet<ItemId> = new Set([
  'healing-potion',
  'valor-tonic',
  'ironbark-draught',
])

export function getShopItemCost(item: ShopItem, purchaseCounts: Record<string, number>): number {
  const purchaseCount = repeatableShopItemIds.has(item.id) ? purchaseCounts[item.id] ?? 0 : 0
  return Math.round(item.cost * Math.pow(1.5, purchaseCount))
}

export const shopItems: ShopItem[] = [
  { id: 'healing-potion', name: 'Party Healing Potion', cost: 70, description: 'Heals every living ally by 30% of their Max HP.' },
  { id: 'cleanse-herb', name: 'Cleanse Herb', cost: 60, description: 'Removes all debuffs from 1 ally and grants Debuff Immune for this stage.' },
  { id: 'valor-tonic', name: 'Valor Tonic', cost: 90, description: 'All allies gain a stack of +25% ATK for this battle.' },
  { id: 'ironbark-draught', name: 'Ironbark Draught', cost: 90, description: 'All allies gain a stack of +25% DEF for this battle.' },
  { id: 'revive-feather', name: 'Revive Feather', cost: 130, description: 'Revive with 30% HP.' },
]

export function applyItem(unit: Unit, item: ItemId): Unit {
  if (item === 'healing-potion') {
    return { ...unit, hp: Math.min(unit.maxHp, unit.hp + Math.round(unit.maxHp * 0.3)) }
  }
  if (item === 'revive-feather') return {
    ...unit,
    hp: Math.max(1, Math.round(unit.maxHp * 0.3)),
    statuses: [],
  }
  if (item === 'cleanse-herb') {
    const cleansed = { ...unit, statuses: unit.statuses.filter((status) => !DEBUFF_STATUS_KINDS.includes(status.kind)) }
    return addStatus(cleansed, 'Debuff Immune', 99)
  }
  const isAttackBuff = item === 'valor-tonic'
  const kind = isAttackBuff ? 'ATK Up' : 'DEF Up'
  return {
    ...unit,
    statuses: [...unit.statuses.filter((status) => status.kind !== kind || status.source !== 'shop'), { kind, turns: 99, source: 'shop' }],
    shopAtkStacks: (unit.shopAtkStacks ?? 0) + (isAttackBuff ? 1 : 0),
    shopDefStacks: (unit.shopDefStacks ?? 0) + (isAttackBuff ? 0 : 1),
  }
}
