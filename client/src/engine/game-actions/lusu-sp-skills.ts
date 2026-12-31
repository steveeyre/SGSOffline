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
 * 盟谟（SP鲁肃）：仅在锦囊结算/判定前的无懈窗口发动（`state.negateWindow`）。
 *   人类在无懈面板选择目标、若手牌多于目标则在面板自选要弃的牌，提交 `targetIndex + cardIds`；
 *   引擎在 `respond-batch.ts` 校验并结算：弃至与目标等量 → 视为使用【无懈可击】（翻转抵消状态、
 *   记入无懈响应链与使用牌记账）→ 交换双方手牌、装备区与判定区。AI 在 `local-ai.ts`
 *   的无懈分支选择敌方目标并按牌值挑低价值手牌，再调用同一入口。
 *   出牌阶段没有可响应的锦囊/判定，因此不提供主动发动入口。
 */
import {
    CardSuit,
    GameState,
    GeneralInstance,
    ResponseType,
    TrickCardName,
} from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { pendingCtx, skillPendingCtx } from '../pending-context'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { clearCentralMark, getCentralCards, hasSkill, indexOfGeneral } from './base'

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
// （仅在无懈窗口结算，见 `respond-batch.ts` 的 `lusu_sp_mengmo` 分支）
// ═════════════════════════════════════
