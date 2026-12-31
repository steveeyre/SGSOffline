/**
 * 皇甫嵩、董白、谋孟获、高定、孙资刘放、李异谢旌、留赞共用的判定。
 *
 * 只放「多个技能包都要用」的东西：技能 id 常量、伤害牌粗判、本回合弃牌堆增量、
 * 以及「需要目标时先问目标、否则直接使用」的统一用牌流程。
 * 各包自己的结算仍留在 `<武将 id>-skills.ts` 里。
 *
 * 依赖方向与其它技能包一致：需要引擎分发函数时由 index.ts 经 skill-packages.ts 注入，
 * 本文件不 import index。
 */
import {
    Card,
    CardCategory,
    CardSuit,
    GameState,
    GeneralInstance,
    TrickCardName,
} from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { cardFullName, isSlashName } from '../card-utils'
import { getGeneralName } from '../generals'
import { askChooseTarget } from './damage'
import { askPickCard } from './skill-primitives'
import { findCardAnywhere, getCentralCards } from './base'

export const YANJING = 'huangfusong_yanjing'
export const FENYUE = 'huangfusong_fenyue'
export const LIANZHU = 'dongbai_lianzhu'
export const XIAHUI = 'dongbai_xiahui'
export const JIXU = 'menghuo_mou_jixu'
export const ZAILI = 'menghuo_mou_zaili'
export const PANTAN = 'gaoding_pantan'
export const MANYI = 'gaoding_manyi'
export const QINSHEN = 'sunziliufang_qinshen'
export const WEIDANG = 'sunziliufang_weidang'
export const DOUZHEN = 'liyixiejing_douzhen'
export const FENYIN = 'liuzan_fenyin'
export const LIJI = 'liuzan_liji'

/** 伤害牌：杀类基本牌 + 能造成伤害的普通锦囊 */
const DAMAGE_NAMES: string[] = [
    'attack', 'fire_slash', 'thunder_slash', 'ice_slash', 'assassinate',
    String(TrickCardName.DUEL), String(TrickCardName.BARBARIANS),
    String(TrickCardName.ARROWS), String(TrickCardName.FIRE_ATTACK),
]

export function isDamageCard(card: Card): boolean {
    return DAMAGE_NAMES.includes(String(card.name))
}

/** 需要指定一个目标的锦囊 */
const TRICKS_NEED_TARGET: string[] = [
    String(TrickCardName.DISMANTLE), String(TrickCardName.STEAL), String(TrickCardName.DUEL),
    String(TrickCardName.FIRE_ATTACK), String(TrickCardName.IRON_CHAIN), String(TrickCardName.BORROW_SWORD),
]

export function othersAlive(state: GameState, self: GeneralInstance): GeneralInstance[] {
    return state.generals.filter((g) => g.alive && g !== self)
}

/** 本回合进入中央区的牌 */
export function cardsDiscardedThisTurn(state: GameState): Card[] {
    return getCentralCards(state)
}

/** 本回合没有进入过弃牌堆的花色数量（勤慎 / 伪谠的 X，最多 4） */
export function suitsAbsentFromDiscard(state: GameState): number {
    const seen = new Set(cardsDiscardedThisTurn(state).map((c) => c.suit))
    return Math.max(0, 4 - seen.size)
}

/** 能响应该伤害牌的牌（闪对杀、杀对决斗/南蛮、闪对万箭） */
export function canRespondTo(card: Card, damageName: string): boolean {
    if (isSlashName(damageName)) return String(card.name) === 'dodge'
    if (damageName === String(TrickCardName.DUEL) || damageName === String(TrickCardName.BARBARIANS)) {
        return isSlashName(String(card.name))
    }
    if (damageName === String(TrickCardName.ARROWS)) return String(card.name) === 'dodge'
    return false
}

export interface Generals17Deps {
    /** 按正常流程使用一张手牌（装备 / 基本 / 锦囊都走这里） */
    dispatchCardUse: (
        state: GameState,
        general: GeneralInstance,
        card: Card,
        cardIdx: number,
        targets: GeneralInstance[],
    ) => { error: string } | void
    slashTargetIndices: (state: GameState, general: GeneralInstance) => number[]
    trickTargetIndices: (state: GameState, general: GeneralInstance, name: TrickCardName) => number[]
    /** 视为对某角色使用一张【决斗】 */
    useVirtualDuel: (
        state: GameState,
        source: GeneralInstance,
        targetIndex: number,
        label: string,
    ) => { error: string } | void
    /** 视为使用一张【杀】 */
    useVirtualSlash: (
        state: GameState,
        source: GeneralInstance,
        targetIndex: number,
        opts?: Record<string, unknown>,
    ) => { error: string } | void
    /** 视为使用一张普通锦囊（狷狭 / 定措之外的多张虚拟锦囊也走这里） */
    executeVirtualTrick: (
        state: GameState,
        user: GeneralInstance,
        trick: TrickCardName,
        suit: CardSuit,
        value: number,
        targetIndices: number[],
        noSelf: boolean,
    ) => void
    /** 展示牌堆顶四张并逐张使用其中的【杀】（兵临城下） */
    startBinglin: (
        state: GameState,
        caster: GeneralInstance,
        targetIdx: number,
        onFinish?: () => void,
    ) => void
    /** 询问结束后带恢复标记重新执行这次用牌 */
    resumeCardUse?: (
        state: GameState,
        playerId: string,
        data: { cardId: string; targetIndices?: number[]; extra?: Record<string, unknown> },
    ) => { error: string } | void
}

const deps: Generals17Deps = {
    dispatchCardUse: () => ({ error: '技能依赖未初始化' }),
    slashTargetIndices: () => [],
    trickTargetIndices: () => [],
    useVirtualDuel: () => ({ error: '技能依赖未初始化' }),
    useVirtualSlash: () => ({ error: '技能依赖未初始化' }),
    executeVirtualTrick: () => undefined,
    startBinglin: () => undefined,
    resumeCardUse: () => ({ error: '技能依赖未初始化' }),
}

export function initGeneralsShared(d: Partial<Generals17Deps>): void {
    Object.assign(deps, d)
}

export function engineDeps(): Generals17Deps {
    return deps
}

/**
 * 使用一张手牌：杀先问【杀】目标，需要目标的锦囊先问目标，其余直接分发。
 * 返回 false 表示这张牌没能用出去（没有合法目标 / 分发报错）。
 */
export function useHandCard(
    state: GameState,
    general: GeneralInstance,
    card: Card,
    skillId: string,
    skillName: string,
): boolean {
    const cardIdx = general.hand.findIndex((c) => c.id === card.id)
    if (cardIdx < 0) return false
    if (isSlashName(String(card.name))) {
        const cands = deps.slashTargetIndices(state, general)
        if (cands.length === 0) {
            addLog(state, `【${getGeneralName(general)}】【${skillName}】没有合法的【杀】目标`)
            return false
        }
        askChooseTarget(state, general, `${skillId}_target`, skillName, '选择【杀】的目标', cands,
            { generals17CardId: card.id })
        return true
    }
    if (card.category === CardCategory.TRICK && TRICKS_NEED_TARGET.includes(String(card.name))) {
        const cands = deps.trickTargetIndices(state, general, card.name as TrickCardName)
        if (cands.length === 0) {
            addLog(state, `【${getGeneralName(general)}】【${skillName}】没有合法的锦囊目标`)
            return false
        }
        askChooseTarget(state, general, `${skillId}_target`, skillName, '选择锦囊的目标', cands,
            { generals17CardId: card.id })
        return true
    }
    const result = deps.dispatchCardUse(state, general, card, cardIdx, [])
    if (result && 'error' in result) {
        addLog(state, `【${getGeneralName(general)}】【${skillName}】${result.error}`)
        return false
    }
    return true
}

/** 结算 useHandCard 挂起的目标询问：从 hand 里取回那张牌并按正常流程分发 */
export function resolveUseHandCardTarget(
    state: GameState,
    general: GeneralInstance,
    ctx: Record<string, unknown>,
    targetIndex: number,
): { error: string } | void {
    const cardId = String(ctx.generals17CardId ?? '')
    const cardIdx = general.hand.findIndex((c) => c.id === cardId)
    if (cardIdx < 0) return { error: '手牌中没有这张牌' }
    const result = deps.dispatchCardUse(state, general, general.hand[cardIdx], cardIdx, [state.generals[targetIndex]])
    if (result && 'error' in result) addLog(state, `【${getGeneralName(general)}】${result.error}`)
}
