import { addStatus, DEBUFF_STATUS_KINDS, type Unit } from '../engine/combat'

export type ItemId = 'healing-potion' | 'cleanse-herb' | 'valor-tonic' | 'ironbark-draught' | 'revive-feather'
export type ShopItem = { id: ItemId; name: string; cost: number; description: string }

export const shopItems: ShopItem[] = [
  { id: 'healing-potion', name: 'Healing Potion', cost: 70, description: 'Restore 30% of max HP.' },
  { id: 'cleanse-herb', name: 'Cleanse Herb', cost: 60, description: 'Removes all debuffs from 1 ally and grants Debuff Immune for this stage.' },
  { id: 'valor-tonic', name: 'Valor Tonic', cost: 90, description: '+25% ATK for this stage.' },
  { id: 'ironbark-draught', name: 'Ironbark Draught', cost: 90, description: '+25% DEF for this stage.' },
  { id: 'revive-feather', name: 'Revive Feather', cost: 130, description: 'Revive with 30% HP.' },
]

export function applyItem(unit: Unit, item: ItemId): Unit {
  if (item === 'healing-potion') {
    const healing = unit.statuses.some((status) => status.kind === 'Curse') ? 0.15 : 0.3
    return { ...unit, hp: Math.min(unit.maxHp, unit.hp + Math.round(unit.maxHp * healing)) }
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
  const kind = item === 'valor-tonic' ? 'ATK Up' : 'DEF Up'
  return { ...unit, statuses: [...unit.statuses.filter((status) => status.kind !== kind), { kind, turns: 99 }] }
}
