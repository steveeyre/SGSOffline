/**
 * 技能实现：费诗（攒和 / 按祚）。
 *
 * 口径与差异（与 generals.ts 的文本一一对应）：
 *
 * 攒和（出牌阶段）：本实现做成主动技——依次与「手牌数与当前相差 1 / 2 / 3」的其他角色各交换一次手牌，
 *   凑满三次后视为使用一张基本牌（受伤优先【桃】，否则【杀】，目标取合法敌人）；
 *   三次交换后手牌数没有减少，则本技能本轮失效（`feishiZanheRound` 记轮次）。
 *   【差异】文本是「当你需要使用基本牌时」——引擎里没有「需求基本牌」的通用询问入口，
 *   因此落成玩家主动点技能；不足三次时不视为使用，只交换手牌。
 *
 * 按祚（限定技）：出牌阶段选一名角色，加 1 点体力上限，并标记其「按祚」后续两项：
 *   ① 首次失去所有手牌后回复 1 点体力（`registerCardLostHook`）；
 *   ② 首次回满体力后减 1 点体力上限（`registerHpChangeHook`）。
 *   两项各只触发一次，触发后清标记。
 */
import {
    BasicCardName,
    Card,
    CardSuit,
    GameState,
    GeneralInstance,
    ResponseType,
    TurnPhase,
} from 'sgsoffline-shared'
import { addLog, getActiveGeneral } from '../game-state'
import { getGeneralName } from '../generals'

import { registerSkillHandler, registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { currentRound, indexOfGeneral, recoverHp, registerHpChangeHook } from './base'
import { registerCardLostHook } from './card-loss-hooks'

export const ZANHE = 'feishi_zanhe'
export const ANZUO = 'feishi_anzuo'

interface FeishiDeps {
    askChooseTarget: (
        state: GameState,
        general: GeneralInstance,
        skillId: string,
        skillName: string,
        description: string,
        candidateIndices: number[],
        extra?: Record<string, unknown>,
    ) => void
    /** 攒和第三次交换后的「视为使用基本牌」 */
    handleBasicCard: (
        state: GameState,
        general: GeneralInstance,
        card: Card,
        handIdx: number,
        targets: GeneralInstance[],
    ) => { error: string } | void
    slashTargetIndices: (state: GameState, general: GeneralInstance) => number[]
}

let deps: FeishiDeps

export function initFeishiSkills(injected: FeishiDeps): void {
    deps = injected
}

// ═════════════════════════════════════
// 费诗：攒和
// ═════════════════════════════════════

registerSkillHandler(ZANHE, (state, general) => {
    if (state.turnPhase !== TurnPhase.ACTION || getActiveGeneral(state) !== general) {
        return { error: '只能在你的出牌阶段发动' }
    }
    const round = currentRound(state)
    if (general.feishiZanheRound !== undefined && general.feishiZanheRound === round) {
        return { error: '【攒和】本轮已失效' }
    }
    if (general.hand.length === 0) return { error: '没有手牌可交换' }
    const swaps = performSwaps(state, general)
    // 一次都没换成（差值链在「不换更少的手牌」这条口径下断掉）：什么都不做，
    // 也不能让它变成「发动了但没生效，于是可以无限重发」——直接报错就此打住。
    if (swaps === 0) return { error: '没有可以交换手牌的角色' }
    if (swaps < 3) {
        addLog(state, `【${getGeneralName(general)}】【攒和】只交换了 ${swaps} 次，不视为使用基本牌`)
        return
    }
    // 三次交换后手牌没有减少 ⇒ 本轮失效
    if (general.hand.length >= (general.feishiZanheBaseline ?? general.hand.length)) {
        general.feishiZanheRound = round
        addLog(state, `【${getGeneralName(general)}】【攒和】手牌数未减少，本轮失效`)
    }
    general.feishiZanheBaseline = undefined
    // 视为使用基本牌：受伤补【桃】，否则【杀】
    const wantPeach = general.hp < general.maxHp
    const source: Card = {
        id: `zanhe-${round}`,
        name: wantPeach ? BasicCardName.PEACH : BasicCardName.ATTACK,
        category: 'basic' as any,
        suit: CardSuit.NONE,
        value: 1,
        virtual: true,
    } as Card
    if (wantPeach) {
        general.hand.push(source)
        deps.handleBasicCard(state, general, source, general.hand.length - 1, [general])
        return
    }
    const cands = deps.slashTargetIndices(state, general)
    if (cands.length === 0) {
        addLog(state, `【${getGeneralName(general)}】【攒和】没有合法的【杀】目标`)
        return
    }
    deps.askChooseTarget(state, general, `${ZANHE}_target`, '攒和', '选择【杀】的目标', cands)
    return
})

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${ZANHE}_target`, ((state, general, pending, data) => {
    const ctx = (pending.context ?? {}) as Record<string, unknown>
    const targetIdx = ((data.targetIndices as number[] | undefined) ?? [])[0] ?? ctx.targetIndex
    state.pendingResponseQueue.shift()
    const target = targetIdx !== undefined ? state.generals[targetIdx] : undefined
    if (!target?.alive) return
    const source: Card = {
        id: `zanhe-slash-${currentRound(state)}`,
        name: BasicCardName.ATTACK,
        category: 'basic' as any,
        suit: CardSuit.NONE,
        value: 1,
        virtual: true,
    } as Card
    general.hand.push(source)
    deps.handleBasicCard(state, general, source, general.hand.length - 1, [target])
}) as ResponseHandler)

/** 依次与差值 1/2/3 的角色交换手牌，返回实际交换次数 */
function performSwaps(state: GameState, general: GeneralInstance): number {
    general.feishiZanheBaseline = general.feishiZanheBaseline ?? general.hand.length
    let swaps = 0
    const selfIdx = indexOfGeneral(state, general)
    const swapped = new Set<number>()
    for (const delta of [1, 2, 3]) {
        const size = general.hand.length
        // 同一差值常有多个候选。按座位顺序取第一个，等于把交换对象交给座位决定；
        // 交换是「换成对方那手牌」，所以该挑同差值里手牌最多的那位——多换几张才是真收益，
        // 并列时先挑敌人（他从我们这里换走的是较少的那手牌）。
        const cand = state.generals
            .map((g, i) => ({ g, i }))
            .filter(({ g, i }) => i !== selfIdx && !swapped.has(i) && g.alive
                // 换到比自己少的手牌等于自减手牌（差 3 的空手牌角色最常见），
                // 手牌减少会触发「本轮失效」的代价，所以只跟手牌不少于自己的角色换。
                && g.hand.length >= size
                && Math.abs(g.hand.length - size) === delta)
            .sort((a, b) => (b.g.hand.length - a.g.hand.length)
                || (Number(b.g.faction !== general.faction) - Number(a.g.faction !== general.faction))
                || (a.i - b.i))[0]
        if (!cand) continue
        swapped.add(cand.i)
        const other = cand.g
        const mine = general.hand
        general.hand = other.hand
        other.hand = mine
        swaps++
        addLog(state, `【${getGeneralName(general)}】【攒和】与【${getGeneralName(other)}】交换手牌（差值 ${delta}）`)
    }
    return swaps
}

// ═════════════════════════════════════
// 费诗：按祚
// ═════════════════════════════════════

registerSkillHandler(ANZUO, (state, general) => {
    if (state.turnPhase !== TurnPhase.ACTION || getActiveGeneral(state) !== general) {
        return { error: '只能在你的出牌阶段发动' }
    }
    if (general.usedLimitedSkills.includes(ANZUO)) {
        return { error: '【按祚】已经用过了' }
    }
    const cands = state.generals.map((g, i) => (g.alive ? i : -1)).filter(i => i >= 0)
    deps.askChooseTarget(state, general, `${ANZUO}_target`, '按祚', '选择加 1 点体力上限的角色', cands)
    return
})

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${ANZUO}_target`, ((state, general, pending, data) => {
    const ctx = (pending.context ?? {}) as Record<string, unknown>
    const targetIdx = ((data.targetIndices as number[] | undefined) ?? [])[0] ?? ctx.targetIndex
    state.pendingResponseQueue.shift()
    const target = targetIdx !== undefined ? state.generals[targetIdx] : undefined
    if (!target?.alive) return
    general.usedLimitedSkills.push(ANZUO)
    target.maxHp += 1
    target.feishiAnzuo = true
    target.feishiAnzuoDrained = false
    target.feishiAnzuoFull = false
    addLog(state, `【${getGeneralName(general)}】【按祚】令【${getGeneralName(target)}】加 1 点体力上限`)
}) as ResponseHandler)

// ── 按祚的两条后续（全局钩子，按被标记的角色逐个判断） ──
registerCardLostHook((state, owner) => {
    if (!owner.feishiAnzuo || owner.feishiAnzuoDrained) return
    if (owner.hand.length > 0) return
    owner.feishiAnzuoDrained = true
    const healed = recoverHp(state, owner, 1)
    if (healed > 0) addLog(state, `【${getGeneralName(owner)}】【按祚】失去所有手牌后回复 1 点体力`)
})

registerHpChangeHook((state, general) => {
    if (!general.feishiAnzuo || general.feishiAnzuoFull) return
    if (general.hp < general.maxHp) return
    general.feishiAnzuoFull = true
    general.maxHp = Math.max(1, general.maxHp - 1)
    if (general.hp > general.maxHp) general.hp = general.maxHp
    addLog(state, `【${getGeneralName(general)}】【按祚】回满体力后减 1 点体力上限`)
})

