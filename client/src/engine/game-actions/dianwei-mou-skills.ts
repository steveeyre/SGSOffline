/**
 * 技能实现：谋典韦。
 *
 * 狂战：出牌阶段限一次，将手牌摸至体力上限并拼点 X 次（X 为以此法摸到的牌数）。
 *      每次拼点由 pindian.ts 结算后回调 resolveDianweiMouKuangzhanPindian：
 *      赢 → 视为对所有「本回合拼点未赢的其他角色」各使用一张【杀】（累计去重）；
 *      没赢 → 对手视为对谋典韦使用一张【杀】。剩余次数与未赢名单记在武将状态位上。
 * 亢勇：锁定技，回合开始回满体力并记下恢复量，回合结束失去等量体力且至少保留 1 点。
 */
import { GameState, GeneralInstance, ResponseType, TurnPhase } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler, type SkillHandler } from '../skill-registry'
import { askChooseTarget, drawForGeneral, loseHp } from './damage'
import { currentPhaseKey, hasSkill, indexOfGeneral, recoverHp } from './base'
import { skillPendingCtx } from '../pending-context'

const KUANGZHAN = 'dianwei_mou_kuangzhan'
const KANGYONG = 'dianwei_mou_kangyong'

export interface DianweiMouSkillDeps {
    pindianStart: (
        state: GameState,
        initiator: GeneralInstance,
        opponent: GeneralInstance,
        skillId: string,
        skillName: string,
    ) => boolean
    useVirtualSlash: (
        state: GameState,
        source: GeneralInstance,
        targetIndex: number,
        opts?: Record<string, unknown>,
    ) => { error: string } | void
}

let deps: DianweiMouSkillDeps
export function initDianweiMouSkills(d: DianweiMouSkillDeps): void {
    deps = d
}

// ─────────────────────────────────────────────────────────────
// 狂战
// ─────────────────────────────────────────────────────────────

/** 继续下一次拼点：没有剩余次数、没手牌或无人可拼时停手 */
function askNextKuangzhan(state: GameState, general: GeneralInstance): void {
    if (!general.alive) return
    const remaining = general.dianweiMouKuangzhanRemaining ?? 0
    if (remaining <= 0) return
    if (general.hand.length === 0) {
        general.dianweiMouKuangzhanRemaining = 0
        addLog(state, `【${getGeneralName(general)}】【狂战】没有手牌，无法继续拼点`)
        return
    }
    const selfIdx = indexOfGeneral(state, general)
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== selfIdx && g.hand.length > 0)
        .map(({ i }) => i)
    if (candidates.length === 0) {
        general.dianweiMouKuangzhanRemaining = 0
        addLog(state, `【${getGeneralName(general)}】【狂战】没有其他有手牌的角色，无法继续拼点`)
        return
    }
    askChooseTarget(state, general, `${KUANGZHAN}_target`, '狂战',
        `选择一名角色拼点（剩余${remaining}次）`, candidates)
}

const runKuangzhan: SkillHandler = (state, general) => {
    if (!hasSkill(general, KUANGZHAN)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) {
        return { error: '只能在你的出牌阶段发动【狂战】' }
    }
    const key = currentPhaseKey(state)
    if (general.dianweiMouKuangzhanPhaseKey === key) return { error: '本阶段已经发动过【狂战】' }
    if (general.hand.length >= general.maxHp) return { error: '【狂战】：手牌已不少于体力上限' }
    const need = general.maxHp - general.hand.length
    const drawn = drawForGeneral(state, general, need)
    general.hand.push(...drawn)
    const x = drawn.length
    if (x <= 0) return { error: '【狂战】：没有获得牌，无法拼点' }
    general.dianweiMouKuangzhanPhaseKey = key
    general.dianweiMouKuangzhanRemaining = x
    general.dianweiMouKuangzhanTurn = state.turnSerial
    general.dianweiMouKuangzhanLosers = []
    addLog(state, `【${getGeneralName(general)}】【狂战】将手牌摸至体力上限，获得${x}张牌，进行${x}次拼点`)
    askNextKuangzhan(state, general)
}

registerSkillHandler(KUANGZHAN, runKuangzhan)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${KUANGZHAN}_target`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, KUANGZHAN)
    const idx = data.targetIndex as number | undefined
    const candidates = ctx.candidateIndices ?? []
    if (idx === undefined || !candidates.includes(idx)) return { error: '请选择一名角色' }
    const target = state.generals[idx]
    if (!target?.alive) return { error: '目标无效' }
    if (target.hand.length === 0) return { error: '目标没有手牌，无法拼点' }
    if ((general.dianweiMouKuangzhanRemaining ?? 0) <= 0) return { error: '没有剩余拼点次数' }
    state.pendingResponseQueue.shift()
    if (!deps.pindianStart(state, general, target, KUANGZHAN, '狂战')) {
        general.dianweiMouKuangzhanRemaining = 0
        addLog(state, '【狂战】拼点条件不足，结算取消')
    }
}) as ResponseHandler)

/**
 * 狂战单次拼点结算（由 pindian.ts 的 resolvePindian 调用）。
 * @param won 谋典韦（发起者）是否拼点赢
 */
export function resolveDianweiMouKuangzhanPindian(
    state: GameState,
    initiator: GeneralInstance,
    opponent: GeneralInstance,
    won: boolean,
): void {
    if (initiator.dianweiMouKuangzhanTurn !== state.turnSerial) {
        initiator.dianweiMouKuangzhanTurn = state.turnSerial
        initiator.dianweiMouKuangzhanLosers = []
    }
    let losers = initiator.dianweiMouKuangzhanLosers ?? []
    if (won) {
        const opponentIdx = indexOfGeneral(state, opponent)
        if (opponentIdx >= 0 && !losers.includes(opponentIdx)) losers = [...losers, opponentIdx]
        initiator.dianweiMouKuangzhanLosers = losers
        const targets = losers.filter((i) => {
            const g = state.generals[i]
            return !!g && g.alive && g !== initiator
        })
        addLog(state, `【${getGeneralName(initiator)}】【狂战】拼点赢，视为对${targets.map(i => `【${getGeneralName(state.generals[i])}】`).join('')}使用【杀】`)
        for (const ti of targets) {
            if (!initiator.alive) break
            if (!state.generals[ti]?.alive) continue
            deps.useVirtualSlash(state, initiator, ti, {
                noRange: true, noLimit: true, label: '（狂战）',
            })
        }
    } else {
        addLog(state, `【${getGeneralName(initiator)}】【狂战】拼点没赢，【${getGeneralName(opponent)}】视为对其使用【杀】`)
        if (opponent.alive && initiator.alive) {
            deps.useVirtualSlash(state, opponent, indexOfGeneral(state, initiator), {
                noRange: true, noLimit: true, label: '（狂战）',
            })
        }
    }
    initiator.dianweiMouKuangzhanRemaining = Math.max(0, (initiator.dianweiMouKuangzhanRemaining ?? 1) - 1)
    if (initiator.alive) askNextKuangzhan(state, initiator)
}

// ─────────────────────────────────────────────────────────────
// 亢勇（锁定技）
// ─────────────────────────────────────────────────────────────

export function maybeDianweiMouKangyongTurnStart(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, KANGYONG)) return
    if (state.activeGeneralIndex !== indexOfGeneral(state, general)) return
    const before = general.hp
    const recovered = before < general.maxHp ? recoverHp(state, general, general.maxHp - before) : 0
    general.dianweiMouKangyongTurn = state.turnSerial
    general.dianweiMouKangyongLoss = recovered
    if (recovered > 0) {
        addLog(state, `【${getGeneralName(general)}】【亢勇】将体力回复至体力上限（回复${recovered}点）`)
    }
}

export function maybeDianweiMouKangyongTurnEnd(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, KANGYONG)) return
    if (general.dianweiMouKangyongTurn !== state.turnSerial) return
    const loss = general.dianweiMouKangyongLoss ?? 0
    general.dianweiMouKangyongTurn = undefined
    general.dianweiMouKangyongLoss = 0
    if (loss <= 0) return
    // 至多失去至 1 点体力：至少保留 1 点
    const actual = Math.min(loss, Math.max(0, general.hp - 1))
    if (actual <= 0) return
    addLog(state, `【${getGeneralName(general)}】【亢勇】回合结束，失去${actual}点体力`)
    loseHp(state, general, actual)
}