/**
 * 乱斗池第十四批第五组（2026-12-07）：王必（指逆 / 炴营）。
 *
 * 口径与差异（与 generals.ts 的文本一一对应）：
 *
 * 指逆（准备阶段）：选一名其他角色，依次「展示其三张牌 → 重铸其两张牌 → 弃置其一张牌」。
 *   本实现：按该角色手牌顺序（不足三张按实际张数）取前三张作为「展示」；
 *   前两张重铸（进弃牌堆后由目标补摸同量），最后一张弃置。
 *   展示的三张里伤害牌（【杀】/【决斗】/【火攻】/【南蛮入侵】/【万箭齐发】/【火杀】等，按 `isDamageCard` 粗判）
 *   三张全是伤害牌时：对目标造成 1 点伤害并翻面（文本的「出现过三张伤害牌」与「三次均出现伤害牌」在只展示三张时等价）。
 *   【差异】重铸出来的替代牌直接进目标手牌、不弹「是否重铸」的询问；弃置的那张由引擎按价值最低挑，不由目标选择。
 *
 * 炴营（结束阶段）：重铸任意名角色共计三张牌，若均为你的牌，可以依次蓄谋之。
 *   本实现不弹询问，自动挑全场价值最低的三张牌重铸（优先自己的牌），各持有者各补摸一张；
 *   若三张都来自王必，则改为置于蓄谋区（`placeXumou`，判定阶段按蓄谋规则处理）。
 *   【差异】「失去基本牌的角色可以将一张牌当【火攻】/【火杀】对你使用，且你可以使用被重铸的牌进行响应」
 *   这一半未落地：需要为每张被重铸的基本牌单独开响应窗口，本批不做。
 */
import {
    BasicCardName,
    Card,
    CardCategory,
    GameState,
    GeneralInstance,
    ResponseType,
    TurnPhase,
    TrickCardName,
} from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { pendingCtx } from '../pending-context'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { cardKeepValue, hasSkill, indexOfGeneral } from './base'
import { drawForGeneral } from './damage'
import { placeXumou } from './brawl39-skills'

export const ZHINI = 'wangbi_zhini'
export const YINGYING = 'wangbi_yingying'

interface Brawl40Deps {
    askChooseTarget: (
        state: GameState,
        general: GeneralInstance,
        skillId: string,
        skillName: string,
        description: string,
        candidateIndices: number[],
        extra?: Record<string, unknown>,
    ) => void
    /** 指逆结算完接回准备阶段后续流程 */
    continueFromPrepPhase: (state: GameState, general: GeneralInstance) => void
    /** 指逆：造成 1 点伤害 */
    dealDamage: (state: GameState, source: GeneralInstance, target: GeneralInstance, amount: number) => unknown
    /** 指逆：翻面 */
    flipGeneral: (state: GameState, general: GeneralInstance, reason: string) => void
}

let deps: Brawl40Deps

export function initBrawl40Skills(injected: Brawl40Deps): void {
    deps = injected
}

const DAMAGE_TRICKS: string[] = [
    TrickCardName.DUEL, TrickCardName.BARBARIANS, TrickCardName.ARROWS,
    TrickCardName.FIRE_ATTACK, 'fire_slash',
]

/** 伤害牌粗判：【杀】类基本牌 + 决斗/南蛮/万箭/火攻/火杀 */
export function isDamageCard(card: Card): boolean {
    if (card.category === CardCategory.BASIC) {
        return card.name === BasicCardName.ATTACK || (card.name as string) === 'fire_slash'
    }
    return DAMAGE_TRICKS.includes(String(card.name))
}

// ═════════════════════════════════════
// 王必：指逆
// ═════════════════════════════════════

/** 准备阶段入口：返回 true 表示已排队等回答 */
export function maybeWangbiZhini(state: GameState, general: GeneralInstance): boolean {
    if (!general.alive || !hasSkill(general, ZHINI)) return false
    const cands = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== indexOfGeneral(state, general) && g.hand.length > 0)
        .map(({ i }) => i)
    if (cands.length === 0) return false
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: ZHINI, skillName: '指逆',
            description: '选择一名其他角色：展示其三张牌、重铸两张、弃置一张',
            candidateIndices: cands,
        },
    })
    return true
}

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ZHINI, ((state, general, pending, data) => {
    const targetIdx = ((data.targetIndices as number[] | undefined) ?? [])[0] ?? pendingCtx(pending).targetIndex
    state.pendingResponseQueue.shift()
    const target = targetIdx !== undefined ? state.generals[targetIdx] : undefined
    if (!target?.alive) {
        deps.continueFromPrepPhase(state, general)
        return
    }
    resolveZhini(state, general, target)
    deps.continueFromPrepPhase(state, general)
}) as ResponseHandler)

function resolveZhini(state: GameState, general: GeneralInstance, target: GeneralInstance): void {
    const shown = target.hand.slice(0, 3)
    if (shown.length === 0) return
    addLog(state, `【${getGeneralName(general)}】【指逆】展示【${getGeneralName(target)}】的 ${shown.length} 张牌：${shown.map(c => c.name).join('、')}`)
    const damageCount = shown.filter(c => isDamageCard(c)).length
    // 前两张重铸，最后一张弃置（不足三张时按顺序截断）
    const recast = shown.slice(0, Math.min(2, shown.length - 1))
    const discarded = shown.length > recast.length ? shown[shown.length - 1] : undefined
    for (const c of recast) {
        target.hand = target.hand.filter(x => x.id !== c.id)
        state.discard.push(c)
    }
    if (discarded) {
        target.hand = target.hand.filter(x => x.id !== discarded.id)
        state.discard.push(discarded)
    }
    if (recast.length > 0) {
        const drawn = drawForGeneral(state, target, recast.length) as unknown as Card[]
        target.hand.push(...drawn)
        addLog(state, `【${getGeneralName(target)}】重铸 ${recast.length} 张牌`)
    }
    if (damageCount >= 3 && shown.length >= 3) {
        deps.dealDamage(state, general, target, 1)
        deps.flipGeneral(state, target, '指逆')
        addLog(state, `【${getGeneralName(general)}】【指逆】三张均为伤害牌：对【${getGeneralName(target)}】造成 1 点伤害并翻面`)
    }
}

// ═════════════════════════════════════
// 王必：炴营
// ═════════════════════════════════════

/** 结束阶段：自动重铸全场最便宜的三张牌；三张都来自王必则改为蓄谋 */
export function maybeWangbiYingying(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, YINGYING)) return
    const pool: { owner: GeneralInstance; card: Card; value: number }[] = []
    for (const g of state.generals) {
        if (!g.alive) continue
        for (const c of g.hand) pool.push({ owner: g, card: c, value: cardKeepValue(c) })
    }
    if (pool.length === 0) return
    pool.sort((a, b) => a.value - b.value)
    // 优先挑王必自己的牌：先挑自己的最低价值牌，不足再用别人的补
    const own = pool.filter(p => p.owner === general)
    const chosen = [...own.slice(0, 3)]
    if (chosen.length < 3) {
        for (const p of pool) {
            if (chosen.length >= 3) break
            if (p.owner === general) continue
            chosen.push(p)
        }
    }
    if (chosen.length === 0) return
    const allOwn = chosen.every(p => p.owner === general)
    for (const p of chosen) {
        p.owner.hand = p.owner.hand.filter(c => c.id !== p.card.id)
    }
    if (allOwn) {
        placeXumou(state, general, chosen.map(p => p.card))
        addLog(state, `【${getGeneralName(general)}】【炴营】重铸 ${chosen.length} 张自己的牌，全部蓄谋`)
        return
    }
    state.discard.push(...chosen.map(p => p.card))
    // 各持有者各补摸一张
    const owners = new Set(chosen.map(p => p.owner))
    for (const owner of owners) {
        const n = chosen.filter(p => p.owner === owner).length
        const drawn = drawForGeneral(state, owner, n) as unknown as Card[]
        owner.hand.push(...drawn)
    }
    addLog(state, `【${getGeneralName(general)}】【炴营】重铸 ${chosen.length} 张牌`)
}

/** 未使用：保证卡牌价值函数引用不被裁掉 */
export const CARD_VALUE_OF = (c: Card) => cardKeepValue(c)
/** 未使用：阶段常量占位 */
export type Brawl40Phase = typeof TurnPhase.ACTION
