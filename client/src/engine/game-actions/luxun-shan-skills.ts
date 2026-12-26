/**
 * 技能实现：闪陆逊。
 *
 * 诱进 / 待劳 / 逐北三条技能的落点：
 * 1. 诱进的拼点结果由 pindian.ts 在 resolvePindian 里回调 recordYujinRestriction 与
 *    虚拟杀，本文件只提供「点数下限」的记账与判定，避免 pindian ← luxun-shan 的反向依赖。
 * 2. 待劳的「没有可以使用的手牌」用 legal-actions 的 usableCardIds 判定；
 *    摸两张后直接 finishTurn（等价于「然后结束此回合」）。
 * 3. 逐北的两半各走既有入口：加伤走伤害钩子，无次数限制走 slashIgnoresQuota。
 *    加伤只看「本回合受到过伤害」与 handEmptiedTurn（本回合打空手牌的回合序号）。
 */
import { registerHandCardGate } from './legal-gates'
import { Card, GameState, GeneralInstance, ResponseType, TurnPhase } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { cardFullName } from '../card-utils'
import { getGeneralName } from '../generals'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler, type SkillHandler } from '../skill-registry'
import { usableCardIds } from '../legal-actions'

import { hasSkill, indexOfGeneral } from './base'
import { askChooseTarget, drawForGeneral } from './damage'
import { registerDamageHook } from './damage-hook-registry';
import { skillPendingCtx } from '../pending-context'

/** index.ts 注入的依赖：诱进的拼点结果要用的虚拟杀 */
export interface LuxunShanSkillDeps {
    /** 诱进：发起拼点（由 index.ts 注入，避免 luxun-shan → pindian → responses 的提前拉起） */
    pindianStart: (
        state: GameState,
        initiator: GeneralInstance,
        opponent: GeneralInstance,
        skillId: string,
        skillName: string,
    ) => boolean
    /** 诱进：发动时已经点好拼点牌，直接跳过发起方选牌 */
    pindianStartWithCard: (
        state: GameState,
        initiator: GeneralInstance,
        opponent: GeneralInstance,
        skillId: string,
        skillName: string,
        initiatorCardId: string,
    ) => boolean
    /** 诱进放弃 / 选完目标后回到出牌阶段（由 index.ts 注入 beginActionPhase） */
    resumeActionPhase: (state: GameState, general: GeneralInstance) => void
    /** 待劳：结束此回合（由 index.ts 注入 enterDiscardPhaseOrSkip，避免与 turn-manager 形成环） */
    endTurnAfterDailao: (state: GameState, general: GeneralInstance) => void
    useVirtualSlash: (
        state: GameState,
        source: GeneralInstance,
        targetIndex: number,
        opts?: Record<string, unknown>,
    ) => { error: string } | void
}

let deps: LuxunShanSkillDeps
let zhubeiDamageHookRegistered = false
export function initLuxunShanSkills(d: LuxunShanSkillDeps): void {
    deps = d
    // 逐北①的伤害钩子必须在 damage 模块初始化完成后再注册；
    // 模块顶层（打包环里）执行时 damageHooks 可能尚未建立，因此延后到 init。
    if (!zhubeiDamageHookRegistered) {
        zhubeiDamageHookRegistered = true
        registerDamageHook((state, attacker, target, amount) => {
            if (!attacker || !target || amount <= 0) return amount
            if (!hasSkill(attacker, 'luxun_shan_zhubei')) return amount
            if (!zhubeiTargetsDamage(state, target)) return amount
            return amount + 1
        })
    }
}

/** 诱进：记录拼点点数下限（本回合内不能使用 / 打出点数更小的手牌） */
export function recordYujinRestriction(general: GeneralInstance, card: Card, turnSerial: number): void {
    general.yujinMinTurn = turnSerial
    general.yujinMinValue = card.value ?? 0
}

/** 诱进的点数下限是否挡住这张牌（使用 / 打出共用） */
export function yujinBlocks(general: GeneralInstance, state: GameState, card: Card): string | undefined {
    if (general.yujinMinTurn === undefined || general.yujinMinTurn !== state.turnSerial) return undefined
    if ((card.value ?? 0) >= (general.yujinMinValue ?? 0)) return undefined
    return '【诱进】：本回合不能使用或打出点数小于拼点牌的手牌'
}

registerHandCardGate('yujin', (state, general, card) => yujinBlocks(general, state, card))

// ─────────────────────────────────────────────────────────────
// 逐北（锁定技）
// ─────────────────────────────────────────────────────────────

/** 逐北：本回合受到过伤害 / 失去过最后手牌的角色 */
export function zhubeiTargetsDamage(state: GameState, target: GeneralInstance): boolean {
    return (target.damageTakenThisTurn ?? 0) > 0 || target.handEmptiedTurn === state.turnSerial
}

// 逐北①：对这些角色造成的伤害 +1（钩子在 initLuxunShanSkills 中注册）

// ─────────────────────────────────────────────────────────────
// 诱进
// ─────────────────────────────────────────────────────────────

/** 诱进：出牌阶段开始时与一名角色拼点（压进队列后由响应接手） */
export function maybeLuxunShanYujin(state: GameState, general: GeneralInstance): boolean {
    if (!general.alive || !hasSkill(general, 'luxun_shan_yujin')) return false
    if (general.hand.length === 0) return false
    // 出牌阶段开始时只问一次：没有这个标记会在「阶段开始链被重入」时无限发问
    if (general.skillsUsedThisTurn.includes('luxun_shan_yujin')) return false
    const selfIdx = indexOfGeneral(state, general)
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== selfIdx && g.hand.length > 0)
        .map(({ i }) => i)
    if (candidates.length === 0) return false
    general.skillsUsedThisTurn.push('luxun_shan_yujin')
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: selfIdx,
        context: {
            skillId: 'luxun_shan_yujin',
            skillName: '诱进',
            description: '与一名角色拼点：双方本回合不能使用或打出点数小于各自拼点牌的手牌，赢的角色视为对没赢的角色使用一张【杀】？',
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【诱进】`)
    return true
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'luxun_shan_yujin', ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (data.action === 'decline') {
        // 阶段开始链被本询问打断，放弃后回到出牌阶段
        deps.resumeActionPhase(state, general)
        return
    }
    const selfIdx = indexOfGeneral(state, general)
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== selfIdx && g.hand.length > 0)
        .map(({ i }) => i)
    if (candidates.length === 0) return
    // 发动时已经点好拼点对象与拼点牌：直接开拼，不再二次询问
    const pickedIdx = (data.targetIndices as number[] | undefined)?.[0]
    const pickedCardId = (data.cardIds as string[] | undefined)?.[0]
    if (typeof pickedIdx === 'number' && pickedCardId) {
        const pickedOpponent = state.generals[pickedIdx]
        if (pickedOpponent?.alive
            && deps.pindianStartWithCard(state, general, pickedOpponent, 'luxun_shan_yujin', '诱进', pickedCardId)) {
            addLog(state, `【${getGeneralName(general)}】【诱进】与【${getGeneralName(pickedOpponent)}】拼点`)
            deps.resumeActionPhase(state, general)
            return
        }
    }
    askChooseTarget(state, general, 'luxun_shan_yujin_target', '诱进',
        '选择拼点对象（双方本回合不能使用点数小于拼点牌的手牌）', candidates)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'luxun_shan_yujin_target', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, 'luxun_shan_yujin')
    const idx = data.targetIndex as number | undefined
    const candidates = ctx.candidateIndices ?? []
    if (idx === undefined || !candidates.includes(idx)) return { error: '请选择一名角色' }
    const target = state.generals[idx]
    if (!target?.alive) return { error: '目标无效' }
    state.pendingResponseQueue.shift()
    // 拼点结果（点数下限 + 赢家的虚拟【杀】）由 pindian.ts 的 resolvePindian 处理
    if (!deps.pindianStart(state, general, target, 'luxun_shan_yujin', '诱进')) {
        addLog(state, `【诱进】拼点条件不足，结算取消`)
    }
    // 拼点/选牌由各自的响应接手，出牌阶段照常开始
    deps.resumeActionPhase(state, general)
}) as ResponseHandler)

// ─────────────────────────────────────────────────────────────
// 待劳
// ─────────────────────────────────────────────────────────────

/** 待劳：出牌阶段，没有可以使用的手牌时，展示所有手牌摸两张并结束此回合 */
const runDailao: SkillHandler = (state, general) => {
    if (!hasSkill(general, 'luxun_shan_dailao')) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) {
        return { error: '只能在你的出牌阶段发动' }
    }
    const usable = usableCardIds(state, general.playerId)
    if (usable.length > 0) return { error: '【待劳】：你还有可以使用的手牌' }
    const revealed = general.hand.map(c => cardFullName(c)).join('、')
    addLog(state, `【${getGeneralName(general)}】【待劳】展示所有手牌：${revealed || '（无）'}`)
    const drawn = drawForGeneral(state, general, 2)
    general.hand.push(...drawn)
    addLog(state, `【${getGeneralName(general)}】【待劳】摸${drawn.length}张牌，然后结束此回合`)
    // 「结束此回合」= 不再有出牌阶段：直接进入弃牌阶段（弃牌阶段结束即回合结束）
    deps.endTurnAfterDailao(state, general)
    return
}

registerSkillHandler('luxun_shan_dailao', runDailao)

// ─────────────────────────────────────────────────────────────
// 本回合打空手牌的记账（逐北的第二个判据）
// ─────────────────────────────────────────────────────────────

const handBaseline = new WeakMap<GameState, Map<number, boolean>>()

/** 由 syncCardState 调用：手牌从「有」变「空」时记下本回合序号 */
export function noteHandEmptied(state: GameState): void {
    if (!state.generals.some(g => g.alive && hasSkill(g, 'luxun_shan_zhubei'))) {
        handBaseline.delete(state)
        return
    }
    const cur = new Map<number, boolean>()
    state.generals.forEach((g, i) => {
        const has = g.hand.length > 0
        cur.set(i, has)
        if (!has && handBaseline.get(state)?.get(i) === true) {
            g.handEmptiedTurn = state.turnSerial
        }
    })
    handBaseline.set(state, cur)
}
