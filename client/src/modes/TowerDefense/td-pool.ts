import { enterDiscardPile } from '../../engine/game-actions/card-loss-hooks'
/**
 * 塔防模式：军团卡池的流转与改造（设计稿 §2.3「军团卡池」、§2.5「卡池改造」）。
 *
 * 三个区：卡池 / 弃牌堆 / 本场消耗区。
 * - 武将、技能、战法打出后进**本场消耗区**，本场洗回也不会再抽到，战斗结束整区退回卡池；
 * - 术法、装备、额外手牌打出后进**弃牌堆**（装备挂在武将装备区，掉落时也回弃牌堆），洗回后可再抽到；
 * - 卡池不足 5 张时只洗弃牌堆，消耗区不参与（抽牌在 td-battle）。
 */
import { CARD_COST, MAX_SKILLS_PER_GENERAL, MAX_TACTICS_PER_FLOOR, TD_POOL_MIN } from './td-tables'
import { TD_SPELLS } from './td-cards'
import { TD_DEPLOY_FLOORS, TD_FLOOR_LABEL, type TdCard, type TdFloor, type TdStar } from './td-types'
import type { TdFieldState } from './td-battle'

/** 找到并校验一张手牌（不改状态）；`commit` 才扣费出牌 */
function peek(state: TdFieldState, cardId: string, kind: TdCard['kind'], cost: number): { card: TdCard } | { error: string } {
    const card = state.hand.find(c => c.id === cardId)
    if (!card) return { error: '这张卡不在手牌里' }
    if (card.kind !== kind) return { error: '卡的类型不对' }
    if (state.phase !== 'deploy') return { error: '只能在部署阶段使用' }
    if (state.fee < cost) return { error: `费用不足（需要 ${cost}）` }
    return { card }
}

function commit(state: TdFieldState, card: TdCard, cost: number): void {
    state.fee -= cost
    state.hand = state.hand.filter(c => c.id !== card.id)
}

function allyUnitOf(state: TdFieldState, uid: string) {
    return state.units.find(u => u.uid === uid && !u.enemy && u.hp > 0)
}

/** 技能装载：每将最多 2 个，同名技能不能重复；技能卡进本场消耗区 */
export function attachSkill(state: TdFieldState, cardId: string, unitUid: string): { ok: boolean; error?: string } {
    const unit = allyUnitOf(state, unitUid)
    if (!unit) return { ok: false, error: '目标不是场上存活的己方武将' }
    if (unit.skillIds.length >= MAX_SKILLS_PER_GENERAL) {
        return { ok: false, error: `每名武将最多 ${MAX_SKILLS_PER_GENERAL} 个技能` }
    }
    const got = peek(state, cardId, 'skill', CARD_COST.skill)
    if ('error' in got) return { ok: false, error: got.error }
    const card = got.card
    if (card.kind !== 'skill') return { ok: false, error: '不是技能卡' }
    if (unit.skillIds.includes(card.skillId)) return { ok: false, error: '这名武将已经有同名技能' }
    commit(state, card, CARD_COST.skill)
    unit.skillIds.push(card.skillId)
    state.consumed.push(card)
    state.log.push(`${unit.name} 装载技能「${card.name}」`)
    return { ok: true }
}

/** 战法：每层最多 3 个，打出后本层单位共享（战法卡进本场消耗区） */
export function assignTactic(state: TdFieldState, cardId: string, floor: TdFloor): { ok: boolean; error?: string } {
    if (!TD_DEPLOY_FLOORS.includes(floor)) return { ok: false, error: '请指定下层 / 中层 / 上层' }
    if (state.tactics[floor].length >= MAX_TACTICS_PER_FLOOR) {
        return { ok: false, error: `每层最多 ${MAX_TACTICS_PER_FLOOR} 个战法` }
    }
    const got = peek(state, cardId, 'tactic', CARD_COST.tactic)
    if ('error' in got) return { ok: false, error: got.error }
    const card = got.card
    if (card.kind !== 'tactic') return { ok: false, error: '不是战法卡' }
    if (state.tactics[floor].includes(card.tacticKey)) {
        return { ok: false, error: '本层已经有同名战法' }
    }
    commit(state, card, CARD_COST.tactic)
    state.tactics[floor].push(card.tacticKey)
    for (const unit of state.units) {
        if (!unit.enemy && unit.hp > 0 && unit.floor === floor) unit.tacticKeys.push(card.tacticKey)
    }
    state.consumed.push(card)
    state.log.push(`${TD_FLOOR_LABEL[floor]} 施加战法「${card.name}」`)
    return { ok: true }
}

/** 装备：挂在武将装备区，不消耗；武将阵亡时卡进弃牌堆 */
export function attachEquipment(state: TdFieldState, cardId: string, unitUid: string): { ok: boolean; error?: string } {
    const unit = allyUnitOf(state, unitUid)
    if (!unit) return { ok: false, error: '目标不是场上存活的己方武将' }
    const got = peek(state, cardId, 'equipment', CARD_COST.equipment)
    if ('error' in got) return { ok: false, error: got.error }
    const card = got.card
    if (card.kind !== 'equipment') return { ok: false, error: '不是装备卡' }
    commit(state, card, CARD_COST.equipment)
    unit.equips = unit.equips ?? []
    unit.equips.push(card.id)
    state.attached.push(card)
    state.log.push(`${unit.name} 装备「${card.name}」`)
    return { ok: true }
}

/** 额外手牌：交给武将一张实牌，打出后进弃牌堆 */
export function playExtraHand(state: TdFieldState, cardId: string, unitUid: string): { ok: boolean; error?: string } {
    const unit = allyUnitOf(state, unitUid)
    if (!unit) return { ok: false, error: '目标不是场上存活的己方武将' }
    const got = peek(state, cardId, 'extraHand', CARD_COST.extraHand)
    if ('error' in got) return { ok: false, error: got.error }
    const card = got.card
    if (card.kind !== 'extraHand') return { ok: false, error: '不是额外手牌' }
    commit(state, card, CARD_COST.extraHand)
    enterDiscardPile(state, card)
    state.log.push(`${unit.name} 获得额外手牌「${card.name}」`)
    return { ok: true }
}

/**
 * 卡池改造的宿主：只要求"卡池 + 日志"，战场（`TdFieldState`）与单局（`TdRun`）都满足。
 * 补给站阶段没有手牌，所以 `hand` 可缺省。
 */
export interface TdPoolHost {
    pool: TdCard[]
    hand?: TdCard[]
    log: string[]
}

/** 升星：武将卡 1★→2★→3★，费用与部署占用同步变成星级 */
export function upgradeGeneralCard(host: TdPoolHost, cardId: string): { ok: boolean; error?: string } {
    const card = host.pool.find(c => c.id === cardId) ?? host.hand?.find(c => c.id === cardId)
    if (!card) return { ok: false, error: '卡不在卡池或手牌里' }
    if (card.kind !== 'general') return { ok: false, error: '只有武将卡可以升星' }
    if (card.star >= 3) return { ok: false, error: '已经是 3 星' }
    card.star = (card.star + 1) as TdStar
    // 主将的费用恒为 0（体力上限 +1 与必在手牌是主将身份给的），升星只改占用与星级
    card.cost = card.isMain ? 0 : card.star
    card.deploy = card.star
    host.log.push(`${card.name} 升为 ${card.star} 星`)
    return { ok: true }
}

/** 删卡：卡池不低于下限，否则拒绝 */
export function removeCard(host: TdPoolHost, cardId: string): { ok: boolean; error?: string } {
    if (host.pool.length <= TD_POOL_MIN) return { ok: false, error: `卡池不能少于 ${TD_POOL_MIN} 张` }
    const card = host.pool.find(c => c.id === cardId)
    if (!card) return { ok: false, error: '卡不在卡池里' }
    host.pool = host.pool.filter(c => c.id !== cardId)
    host.log.push(`卡池删除「${card.name}」`)
    return { ok: true }
}

/** 加卡 */
export function addCard(host: TdPoolHost, card: TdCard): void {
    host.pool.push(card)
    host.log.push(`卡池加入「${card.name}」`)
}

/** 术法升级：基础版换成同家族的进阶版，卡实例 id 不变 */
export function upgradeSpellCard(host: TdPoolHost, cardId: string): { ok: boolean; error?: string } {
    const idx = host.pool.findIndex(c => c.id === cardId)
    if (idx < 0) return { ok: false, error: '卡不在卡池里' }
    const card = host.pool[idx]
    if (card.kind !== 'spell') return { ok: false, error: '只有术法卡可以升级' }
    if (card.tier === 'plus') return { ok: false, error: '已经是进阶版' }
    const plus = TD_SPELLS.find(s => s.family === card.family && s.tier === 'plus')
    if (!plus) return { ok: false, error: '这张术法没有进阶版' }
    host.pool[idx] = { ...plus, id: card.id }
    host.log.push(`术法「${card.name}」升级为「${plus.name}」`)
    return { ok: true }
}

/**
 * 一场战役结束后的卡池复原：三区并回卡池，武将卡按定义重新取满状态。
 *
 * 武将卡本身不带体力与技能（部署时才按 `makeUnit` 取满状态），所以"技能清空、满血上场"
 * 只需要把技能卡收回池、清掉场上的临时挂载；公有牌堆改造（删卡 / 加卡 / 升级）不在本函数里动。
 */
export function restoreAfterBattle(state: TdFieldState): void {
    state.pool = [...state.pool, ...state.discard, ...state.consumed, ...state.hand, ...state.attached]
    state.discard = []
    state.consumed = []
    state.hand = []
    state.attached = []
    state.freeNextDeploy = []
    state.opening = false
    state.killDeploy = {}
    state.blockUntil = { lower: 0, middle: 0, upper: 0, flag: 0 }
    state.tactics = { lower: [], middle: [], upper: [], flag: [] }
    for (const unit of state.units) {
        unit.skillIds = []
        unit.equips = []
        unit.tacticKeys = []
    }
    state.log.push(`卡池复原：${state.pool.length} 张`)
}
