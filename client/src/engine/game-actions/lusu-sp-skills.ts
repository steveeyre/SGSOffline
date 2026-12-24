/**
 * 技能实现：SP鲁肃。
 *
 * 口径与差异（与 generals.ts 的文本一一对应）：
 *
 * 赈济（SP鲁肃）：摸牌阶段开始时询问「跳过摸牌阶段并视为使用【五谷丰登】」。
 *   发动后不再摸牌，先走 `executeVirtualTrick(wugu)`，再排一条「获得本回合置入弃牌堆的牌」
 *   的确认（排在五谷的选牌询问之后，所以生效时机在五谷结算完）。
 *   【差异】五谷结算完直接接 `finishDrawPhaseTail` 进入出牌阶段；SP鲁肃自己身上没有
 *   其它摸牌阶段末技能，所以跳过的只是通用询问链。获得的牌按「本回合新进弃牌堆」判定，
 *   与远虑共用 `state.turnDiscardBaseline` 快照。
 *
 * 盟谟（SP鲁肃）：出牌阶段主动技。选一名手牌不多于自己的其他角色，先把超出部分弃掉，
 *   再与其交换「区域内的牌」——本实现交换双方手牌与装备区（判定区不动）。
 *   【差异】文本前半「视为使用一张【无懈可击】」未落地：无懈要在锦囊结算的无懈窗口里
 *   才成立，出牌阶段没有稳定的窗口可挂；本次实现只做「弃至等量 + 交换区域牌」这一半。
 */
import {
    CardSuit,
    GameState,
    GeneralInstance,
    ResponseType,
    TurnPhase,
    TrickCardName,
} from 'sgsoffline-shared'
import { addLog, getActiveGeneral } from '../game-state'
import { getGeneralName } from '../generals'
import { pendingCtx, skillPendingCtx } from '../pending-context'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { clearCentralMark, getCentralCards, hasSkill, indexOfGeneral } from './base'
import { swapAreas } from './mengmo-swap'

export const ZHENJI = 'lusu_sp_zhenji'
export const MENGMO = 'lusu_sp_mengmo'

interface LusuSpDeps {
    /** 赈济：视为使用【五谷丰登】 */
    executeVirtualTrick: (
        state: GameState,
        user: GeneralInstance,
        name: TrickCardName,
        suit: CardSuit,
        value: number,
        targetIndices: number[],
        isVirtual: boolean,
    ) => void
    /** 赈济：五谷结算完接着走摸牌阶段尾巴 */
    finishDrawPhaseTail: (state: GameState, general: GeneralInstance, skipAction: boolean) => void
    /** 赈济：不发动时按正常摸牌补上 */
    drawForGeneral: (state: GameState, general: GeneralInstance, count: number) => unknown
    /** 盟谟：选交换对象 */
    askChooseTarget: (
        state: GameState,
        general: GeneralInstance,
        skillId: string,
        skillName: string,
        description: string,
        candidateIndices: number[],
        extra?: Record<string, unknown>,
    ) => void
    /** 盟谟：弃到与目标等量 */
    askPickCard: (
        state: GameState,
        general: GeneralInstance,
        skillId: string,
        skillName: string,
        description: string,
        opts?: { count?: number; mode?: string; candidateCardIds?: string[]; extra?: Record<string, unknown> },
    ) => void
}

let deps: LusuSpDeps

export function initLusuSpSkills(injected: LusuSpDeps): void {
    deps = injected
}

// ═════════════════════════════════════
// SP鲁肃：赈济
// ═════════════════════════════════════

/** 由 turn-phase-flow 在摸牌阶段开始时调用：返回 true 表示已排队等回答 */
export function maybeZhenji(state: GameState, general: GeneralInstance, skipAction: boolean): boolean {
    if (!hasSkill(general, ZHENJI)) return false
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: ZHENJI, skillName: '赈济',
            description: '跳过摸牌阶段并视为使用一张【五谷丰登】？',
            options: [
                { action: 'activate', label: '发动' },
                { action: 'decline', label: '不发动' },
            ],
            skipAction,
            lusu_sp_zhenji_stage: 'ask',
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【赈济】`)
    return true
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ZHENJI, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, ZHENJI)
    const skipAction = !!pendingCtx(pending).skipAction
    const stage = ctx.lusu_sp_zhenji_stage ?? 'ask'
    state.pendingResponseQueue.shift()

    if (stage === 'gain') {
        const fresh = getCentralCards(state)
        if (fresh.length > 0) {
            const ids = new Set(fresh.map(c => c.id))
            state.discard = state.discard.filter(c => !ids.has(c.id))
            for (const c of fresh) clearCentralMark(c)
            general.hand.push(...fresh)
            addLog(state, `【${getGeneralName(general)}】【赈济】获得本回合置入弃牌堆的 ${fresh.length} 张牌`)
        }
        deps.finishDrawPhaseTail(state, general, skipAction)
        return
    }

    if (data.action !== 'activate') {
        // 不发动：照常摸两张，继续原有流程（drawForGeneral 只返回牌，需自己进手牌）
        const drawn = deps.drawForGeneral(state, general, 2) as unknown as unknown[]
        general.hand.push(...(drawn as never[]))
        deps.finishDrawPhaseTail(state, general, skipAction)
        return
    }
    // 发动：跳过摸牌阶段，视为使用五谷丰登
    addLog(state, `【${getGeneralName(general)}】【赈济】跳过摸牌阶段，视为使用【五谷丰登】`)
    const targets = state.generals.map((g, i) => ({ g, i })).filter(({ g }) => g.alive).map(({ i }) => i)
    deps.executeVirtualTrick(state, general, TrickCardName.HARVEST, CardSuit.HEART, 1, targets, false)
    // 排在五谷的选牌询问之后：结算结束时才询问「获得本回合进弃牌堆的牌」
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: ZHENJI, skillName: '赈济',
            description: '获得本回合置入弃牌堆的所有牌？',
            options: [
                { action: 'activate', label: '获得' },
                { action: 'decline', label: '不获得' },
            ],
            skipAction,
            lusu_sp_zhenji_stage: 'gain',
        },
    })
}) as ResponseHandler)


// ═════════════════════════════════════
// SP鲁肃：盟谟
// ═════════════════════════════════════

registerSkillHandler(MENGMO, (state, general) => {
    if (state.turnPhase !== TurnPhase.ACTION || getActiveGeneral(state) !== general) {
        return { error: '只能在你的出牌阶段发动' }
    }
    const cands = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== indexOfGeneral(state, general) && g.hand.length <= general.hand.length)
        .map(({ i }) => i)
    if (cands.length === 0) return { error: '没有手牌数不多于你的其他角色' }
    deps.askChooseTarget(state, general, `${MENGMO}_target`, '盟谟',
        '选择交换手牌与装备区的角色', cands)
})

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${MENGMO}_target`, ((state, general, pending, data) => {
    const targetIdx = ((data.targetIndices as number[] | undefined) ?? [])[0]
    state.pendingResponseQueue.shift()
    const target = targetIdx !== undefined ? state.generals[targetIdx] : undefined
    if (!target?.alive) return
    const excess = general.hand.length - target.hand.length
    if (excess > 0) {
        deps.askPickCard(state, general, `${MENGMO}_discard`, '盟谟',
            `弃置 ${excess} 张手牌，与【${getGeneralName(target)}】手牌等量`,
            { count: excess, mode: 'discard', extra: { lusu_sp_mengmo_targetIndex: targetIdx } })
        return
    }
    swapAreas(state, general, target)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, `${MENGMO}_discard`, ((state, general, pending, data) => {
    const ids = (data.cardIds as string[] | undefined) ?? []
    state.pendingResponseQueue.shift()
    for (const id of ids) {
        const i = general.hand.findIndex(c => c.id === id)
        if (i >= 0) state.discard.push(general.hand.splice(i, 1)[0])
    }
    const ctx = skillPendingCtx(pending, MENGMO)
    const targetIdx = ctx.lusu_sp_mengmo_targetIndex
    if (targetIdx !== undefined) {
        const target = state.generals[targetIdx]
        if (target?.alive) swapAreas(state, general, target)
    }
}) as ResponseHandler)
