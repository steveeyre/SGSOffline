import { enterDiscardPile } from '../../engine/game-actions/card-loss-hooks'
/**
 * 塔防模式：术法结算（设计稿 §2.4）。
 *
 * 只有部署阶段能打出，费用统一 1；打出后进入弃牌堆（不消耗，洗回后可再抽到）。
 * 位移类**不在这里校验合法性**——把唯一的驻守单位抽走，后果由下一个敌袭阶段的 S / C 判定兑现，
 * 这里只拒绝"结构上不成立"的目标（目标不存在、已在最上 / 最下层、指错阵营）。
 * 所有校验都在扣费之前完成，失败不改动任何状态。
 */
import { CARD_COST, MAX_DEPLOY_VALUE } from './td-tables'
import {
    TD_DEPLOY_FLOORS,
    TD_FLOOR_LABEL,
    type TdFloor,
    type TdSpellCard,
} from './td-types'
import type { TdFieldState, TdUnit } from './td-battle'
import { nextRaidRound, releaseUnitEquipment } from './td-battle'

export interface TdSpellCast {
    /** 要打出的术法卡 id */
    cardId: string
    /** 单体目标（移营 / 退驻 / 鸣金 / 撤防） */
    unitUid?: string
    /** 多目标（进阶版的"至多两名"） */
    unitUids?: string[]
    /** 层目标（筑垒 / 犒功 / 疑兵）；「全体本层」的位移也用它 */
    floor?: TdFloor
}

export interface TdCastResult {
    ok: boolean
    error?: string
}

const UP_ONE: Record<TdFloor, TdFloor | null> = {
    lower: 'middle',
    middle: 'upper',
    upper: null,
    flag: null,
}
const DOWN_ONE: Record<TdFloor, TdFloor | null> = {
    lower: null,
    middle: 'lower',
    upper: 'middle',
    flag: null,
}

function pickTargets(state: TdFieldState, cast: TdSpellCast, spell: TdSpellCard): TdUnit[] {
    const ids = cast.unitUids ?? (cast.unitUid ? [cast.unitUid] : [])
    const units = state.units.filter(u => ids.includes(u.uid) && u.hp > 0)
    if (units.length > 0) return units
    if (spell.effect.type === 'move' && spell.effect.maxTargets === 'all' && cast.floor) {
        return state.units.filter(u => u.hp > 0 && u.floor === cast.floor && !u.enemy)
    }
    return []
}

/** 校验并结算效果；不扣费、不移动卡，失败时状态未变 */
function applyEffect(state: TdFieldState, spell: TdSpellCard, cast: TdSpellCast): TdCastResult {
    const effect = spell.effect
    switch (effect.type) {
        case 'move': {
            const targets = pickTargets(state, cast, spell)
            if (targets.length === 0) return { ok: false, error: '没有合法目标' }
            if (effect.side === 'ally' && targets.some(u => u.enemy)) {
                return { ok: false, error: '这张术法只能指定己方武将' }
            }
            const chosen = effect.maxTargets === 'all' ? targets : targets.slice(0, effect.maxTargets)
            const dests = chosen.map(unit => {
                const dest = effect.toLower
                    ? 'lower'
                    : effect.direction === 'up' ? UP_ONE[unit.floor] : DOWN_ONE[unit.floor]
                return { unit, dest }
            })
            const bad = dests.find(d => !d.dest)
            if (bad) {
                return { ok: false, error: `${bad.unit.name} 已经在最${effect.direction === 'up' ? '上' : '下'}层` }
            }
            for (const { unit, dest } of dests) unit.floor = dest as TdFloor
            state.log.push(`${spell.name}：${dests.map(d => `${d.unit.name}→${TD_FLOOR_LABEL[d.unit.floor]}`).join('、')}`)
            return { ok: true }
        }
        case 'recall': {
            const targets = pickTargets(state, cast, spell)
            if (targets.length === 0) return { ok: false, error: '没有合法目标' }
            if (targets.some(u => u.enemy)) return { ok: false, error: '这张术法只能指定己方武将' }
            const chosen = targets.slice(0, effect.maxTargets)
            for (const unit of chosen) {
                unit.hp = 0
                releaseUnitEquipment(state, unit)
                const card = unit.cardId ? state.consumed.find(c => c.id === unit.cardId) : undefined
                if (!card) continue
                state.consumed = state.consumed.filter(c => c.id !== card.id)
                state.hand.push(card)
                if (effect.freeNextDeploy) state.freeNextDeploy.push(card.id)
            }
            state.log.push(`${spell.name}：${chosen.map(u => u.name).join('、')}回到手牌`)
            return { ok: true }
        }
        case 'deployValue': {
            const floor = cast.floor
            if (!floor || !TD_DEPLOY_FLOORS.includes(floor)) return { ok: false, error: '请指定下层 / 中层 / 上层' }
            state.deployValue[floor] = Math.min(MAX_DEPLOY_VALUE, state.deployValue[floor] + effect.delta)
            state.log.push(`${spell.name}：${TD_FLOOR_LABEL[floor]}部署值 ${state.deployValue[floor]}`)
            return { ok: true }
        }
        case 'blockAscend': {
            const floor = cast.floor
            if (!floor || !TD_DEPLOY_FLOORS.includes(floor)) return { ok: false, error: '请指定下层 / 中层 / 上层' }
            const from = nextRaidRound(state)
            state.blockUntil[floor] = Math.max(state.blockUntil[floor], from + effect.rounds - 1)
            state.log.push(`${spell.name}：${TD_FLOOR_LABEL[floor]} ${effect.rounds} 轮内不上行`)
            return { ok: true }
        }
        case 'delayWave': {
            const target = nextRaidRound(state)
            state.waveDelay[target] = Math.max(state.waveDelay[target] ?? 0, effect.rounds)
            state.log.push(`${spell.name}：第 ${target} 轮敌人推迟 ${effect.rounds} 轮到场`)
            return { ok: true }
        }
        case 'fee': {
            state.fee += effect.delta
            state.log.push(`${spell.name}：费用 +${effect.delta}（${state.fee}）`)
            return { ok: true }
        }
        case 'killDeploy': {
            const floor = cast.floor
            if (!floor || !TD_DEPLOY_FLOORS.includes(floor)) return { ok: false, error: '请指定下层 / 中层 / 上层' }
            state.killDeploy[floor] = { healOnKill: effect.healOnKill }
            state.log.push(`${spell.name}：${TD_FLOOR_LABEL[floor]}击杀可加部署值`)
            return { ok: true }
        }
    }
    return { ok: false, error: '未知术法效果' }
}

export function castSpell(state: TdFieldState, cast: TdSpellCast): TdCastResult {
    const card = state.hand.find(c => c.id === cast.cardId)
    if (!card) return { ok: false, error: '这张卡不在手牌里' }
    if (card.kind !== 'spell') return { ok: false, error: '不是术法卡' }
    if (state.phase !== 'deploy') return { ok: false, error: '术法只能在部署阶段打出' }
    if (state.fee < CARD_COST.spell) return { ok: false, error: `费用不足（需要 ${CARD_COST.spell}）` }

    const result = applyEffect(state, card, cast)
    if (!result.ok) return result

    state.fee -= CARD_COST.spell
    state.hand = state.hand.filter(c => c.id !== card.id)
    enterDiscardPile(state, card)
    return { ok: true }
}
