export type Attribute = 'Light' | 'Shadow' | 'Ice' | 'Fire' | 'Sound' | 'Earth'
export type Role = 'Tank' | 'Assassin' | 'Attacker' | 'Mage' | 'Healer'
export type StatusKind = 'Burn' | 'Curse' | 'Taunt' | 'Stealth' | 'ATK Up' | 'DEF Up' | 'DEF Down' | 'Freeze' | 'Debuff Immune'
export type StatusEffect = { kind: StatusKind; turns: number; source?: 'skill' | 'shop' }
export const DEBUFF_STATUS_KINDS: StatusKind[] = ['Burn', 'Curse', 'Freeze', 'DEF Down']
export type Skill = {
  name: string
  cost: number
  power: number
  attribute: Attribute
  additionalAttributes?: Attribute[]
  type: 'physical' | 'magic' | 'heal'
  target: 'enemy' | 'all-enemies' | 'ally' | 'all-allies' | 'self'
  effect?: StatusKind | StatusKind[]
  selfEffect?: StatusKind
  gaugeDrain?: number
  cleanseDebuffs?: boolean
  lifesteal?: number
  description: string
}
export type Unit = {
  id: string
  name: string
  role: Role
  attributes: Attribute[]
  hp: number
  maxHp: number
  physAtk: number
  magAtk: number
  def: number
  spd: number
  ability: string
  passive: string
  skills: [Skill, Skill, Skill, Skill]
  statuses: StatusEffect[]
  gauge: [number, number, number]
  isBoss?: boolean
  isColossal?: boolean
  isMinion?: boolean
  bossUltimate?: boolean
  passiveUsed?: boolean
  art?: string
  row?: 'Front' | 'Back'
  freezeImmuneTurns?: number
  shopAtkStacks?: number
  shopDefStacks?: number
  vaelgorAtkStacks?: number
  vaelgorDefStacks?: number
  vaelgorPassiveStacks?: number
}

export type FloatingText = { id: number; targetId: string; text: string; kind: 'damage' | 'heal' | 'status' }

export const opposingAttribute: Record<Attribute, Attribute> = {
  Light: 'Shadow', Shadow: 'Light', Ice: 'Fire', Fire: 'Ice', Sound: 'Earth', Earth: 'Sound',
}

export const sortBySpeed = <T extends Pick<Unit, 'spd'>>(units: T[]) =>
  units.map((unit, index) => ({ unit, index }))
    .sort((a, b) => b.unit.spd - a.unit.spd || a.index - b.index)
    .map(({ unit }) => unit)

export function calculateDamage(attacker: Unit, defender: Unit, skill: Skill, attackBonus = 0) {
  if (defender.statuses.some((status) => status.kind === 'Stealth')) return 0
  const attack = skill.type === 'physical' ? attacker.physAtk : attacker.magAtk
  const weakened = skill.type === 'physical' && attacker.statuses.some((status) => status.kind === 'Burn')
  const boosted = attacker.statuses.some((status) => status.kind === 'ATK Up' && status.source !== 'shop')
  const shopAttackBonus = 1 + (attacker.shopAtkStacks ?? 0) * 0.25
  const vaelgorAttackBonus = 1 + (attacker.vaelgorAtkStacks ?? 0) * 0.1
  const defenseDown = defender.statuses.some((status) => status.kind === 'DEF Down')
  const attackAttributes = [skill.attribute, ...(skill.additionalAttributes ?? [])]
  const advantage = attackAttributes.reduce((total, attribute) => {
    const dualCancel = defender.attributes.includes(attribute) &&
      defender.attributes.includes(opposingAttribute[attribute])
    return total + (dualCancel ? 1 : defender.attributes.includes(opposingAttribute[attribute]) ? 2 : 1)
  }, 0) / attackAttributes.length
  const defense = defender.def * (1 + formationBonus(defender).def) * (defenseDown ? 0.7 : 1) *
    (defender.statuses.some((status) => status.kind === 'DEF Up' && status.source !== 'shop') ? 1.25 : 1) *
    (1 + (defender.shopDefStacks ?? 0) * 0.25) *
    (1 + (defender.vaelgorDefStacks ?? 0) * 0.1)
  const stoneheartMitigation = defender.ability.startsWith('Stoneheart')
  const resonantMitigation = defender.ability.startsWith('Resonant Stone') && defender.hp / defender.maxHp > 0.5
  const passiveMitigation = stoneheartMitigation || resonantMitigation ? 0.85 : 1
  const enemyAttack = attacker.isBoss || attacker.isMinion
  const debuffAttack = Boolean(skill.effect && (Array.isArray(skill.effect) ? skill.effect : [skill.effect])
    .some((kind) => !['ATK Up', 'DEF Up', 'Stealth'].includes(kind)))
  const ossuaryMitigation = defender.ability.startsWith('Ossuary Aegis') ? 0.75 : 1
  const damage = attack * (1 + attackBonus) * shopAttackBonus * vaelgorAttackBonus * (weakened ? 0.5 : 1) *
    (boosted ? 1.25 : 1) * skill.power / 100 * advantage - defense * 0.35
  return Math.max(1, Math.round(damage * passiveMitigation * ossuaryMitigation *
    (enemyAttack ? 0.75 * (debuffAttack ? 0.75 : 1) : 1)))
}

export function applyLifesteal(caster: Unit, totalDamageDealt: number, lifesteal?: number): { unit: Unit; healed: number } | null {
  if (!lifesteal || totalDamageDealt <= 0 || caster.hp <= 0) return null
  const hp = Math.min(caster.maxHp, caster.hp + Math.round(totalDamageDealt * lifesteal))
  return { unit: { ...caster, hp }, healed: hp - caster.hp }
}

export function chargeGauge(unit: Unit, skillIndex: number): Unit {
  const gauge = [...unit.gauge] as Unit['gauge']
  if (skillIndex === 0) {
    for (let i = 0; i < gauge.length; i += 1) gauge[i] = Math.min(4, gauge[i] + 1)
  } else gauge[skillIndex - 1] = 0
  return { ...unit, gauge }
}

export function getTargetId(targets: Unit[]) {
  const livingTargets = targets.filter((unit) => unit.hp > 0)
  const tauntingTargets = livingTargets.filter((unit) =>
    unit.statuses.some((status) => status.kind === 'Taunt'),
  )
  const candidates = tauntingTargets.length ? tauntingTargets : livingTargets
  return candidates.length ? candidates[Math.floor(Math.random() * candidates.length)].id : undefined
}

export function tickStatuses(unit: Unit): { unit: Unit; damage: number } {
  let damage = 0
  const hadFreeze = unit.statuses.some((status) => status.kind === 'Freeze')
  const statuses = unit.statuses.flatMap((status) => {
    if (status.kind === 'Burn' || status.kind === 'Curse') {
      damage += Math.max(1, Math.round(unit.maxHp * (status.kind === 'Burn' ? 0.06 : 0.08)))
    }
    if (status.kind === 'Debuff Immune' || status.source === 'shop') return [status]
    return status.turns > 1 ? [{ ...status, turns: status.turns - 1 }] : []
  })
  const hasFreeze = statuses.some((status) => status.kind === 'Freeze')
  const freezeImmuneTurns = hadFreeze && !hasFreeze ? 1 : !hadFreeze ? Math.max(0, (unit.freezeImmuneTurns ?? 0) - 1) : unit.freezeImmuneTurns
  return { unit: { ...unit, hp: Math.max(0, unit.hp - damage), statuses, freezeImmuneTurns }, damage }
}

export function addStatus(unit: Unit, kind: StatusKind, turns = 2): Unit {
  if (isDebuffStatus(kind) && isStatusImmune(unit, kind)) return unit
  const source = 'skill'
  return {
    ...unit,
    statuses: [
      ...unit.statuses.filter((status) => status.kind !== kind || status.source !== source),
      { kind, turns, source },
    ],
  }
}

export function isDebuffStatus(kind: StatusKind): boolean {
  return DEBUFF_STATUS_KINDS.includes(kind)
}

export function isStatusImmune(unit: Unit, kind: StatusKind): boolean {
  const attributes = unit.attributes.map((attribute) => attribute.toLowerCase())
  if (!isDebuffStatus(kind)) return false
  if (unit.statuses.some((status) => status.kind === 'Debuff Immune')) return true
  if (kind === 'Freeze' && (unit.freezeImmuneTurns ?? 0) > 0) return true
  return (kind === 'Freeze' && attributes.includes('ice')) ||
    (kind === 'Burn' && attributes.includes('fire')) ||
    (kind === 'Curse' && attributes.includes('light'))
}

const ROLE_HUNTER_DEBUFF_PRIORITY: Record<Role, Array<'Burn' | 'Freeze' | 'Curse'>> = {
  Assassin: ['Burn', 'Freeze', 'Curse'],
  Attacker: ['Burn', 'Freeze', 'Curse'],
  Healer: ['Curse', 'Freeze', 'Burn'],
  Tank: ['Curse', 'Freeze', 'Burn'],
  Mage: ['Freeze', 'Curse', 'Burn'],
}

export function applyRoleHunterDebuff(unit: Unit): { unit: Unit; applied?: 'Burn' | 'Freeze' | 'Curse'; immune: boolean } {
  const priority = ROLE_HUNTER_DEBUFF_PRIORITY[unit.role]
  const eligible = priority.filter((kind) => !isStatusImmune(unit, kind))
  const nextStatus = eligible.find((kind) => !unit.statuses.some((status) => status.kind === kind))
  if (nextStatus) return { unit: addStatus(unit, nextStatus, nextStatus === 'Freeze' ? 1 : 2), applied: nextStatus, immune: false }
  return { unit, immune: eligible.length === 0 }
}

export function formationBonus(unit: Unit) {
  if (unit.row === 'Front' && unit.role === 'Tank') return { def: 0.25, phys: 0, mag: 0, heal: 0 }
  if (unit.row === 'Front' && unit.role === 'Assassin') return { def: 0, phys: 0.2, mag: 0, heal: 0 }
  if (unit.row === 'Back' && unit.role === 'Attacker') return { def: 0, phys: 0.2, mag: 0, heal: 0 }
  if (unit.row === 'Back' && unit.role === 'Mage') return { def: 0, phys: 0, mag: 0.2, heal: 0 }
  if (unit.row === 'Back' && unit.role === 'Healer') return { def: 0, phys: 0, mag: 0, heal: 0.25 }
  return { def: 0, phys: 0, mag: 0, heal: 0 }
}

export function expireStageBuffs(unit: Unit): Unit {
  return {
    ...unit,
    statuses: unit.statuses.filter((status) => status.kind !== 'ATK Up' && status.kind !== 'DEF Up'),
    shopAtkStacks: 0,
    shopDefStacks: 0,
  }
}
