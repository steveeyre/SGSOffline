/**
 * 技能实现：谋郭嘉。
 *
 * 天妒（转换技）：出牌阶段开始时询问一次，阴阳面轮流切换。
 *   阳：弃置两张手牌，视为使用一张普通锦囊牌。
 *       弃哪两张由玩家选（SKILL_PICK_CARD），随后走奇策同款的锦囊选择面板
 *       （SKILL_QICE_PICK + `tianduYang`），需要目标的锦囊再走一次选目标。
 *       弃置牌的花色记进 `tianduDiscardedSuits`，供阴面判定用。
 *   阴：判定并获得判定牌；若判定牌花色包含在本局以此技能弃置过的花色里，
 *       受到 1 点无来源伤害。判定结算走 `judge.ts` 的 'tiandu_mou' 分支。
 *
 * 遗计：①受到伤害后摸两张，然后可将至多等量张手牌分配给其他角色
 *       —— 复用 guojia_yiji 那条确认链（把 `guojia_mou_yiji` 当作界版处理）；
 *       ②每轮首次进入濒死状态时摸两张，然后可将至多等量张牌交给一名其他角色。
 */
import { GameState, GeneralInstance, ResponseType } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { drawForGeneral } from './damage'
import { discardCardsOf, hasSkill, indexOfGeneral } from './base'
import { registerDyingTailHook } from './dying-hooks'
import { skillPendingCtx } from '../pending-context'

export interface GuojiaMouSkillDeps {
    /** 天妒阳：把选中的锦囊当作虚拟锦囊结算（复用奇策那套） */
    executeVirtualTrick: (
        state: GameState,
        user: GeneralInstance,
        trick: string,
        suit: any,
        value: number,
        targetIndices: number[],
        isVirtual: boolean,
    ) => void
    /** 天妒阳：继续出牌阶段开始时链 */
    resumeActionPhase: (state: GameState, general: GeneralInstance) => void
}

let deps: GuojiaMouSkillDeps
export function initGuojiaMouSkills(d: GuojiaMouSkillDeps): void {
    deps = d
}

// ─────────────────────────────────────────────────────────────
// 天妒
// ─────────────────────────────────────────────────────────────

const TIANDU_SKILL = 'guojia_mou_tiandu'

/** 天妒：出牌阶段开始时询问（转换技轮流切换） */
export function maybeGuojiaMouTiandu(state: GameState, general: GeneralInstance): boolean {
    if (!general.alive || !hasSkill(general, TIANDU_SKILL)) return false
    // 恢复出牌阶段会重入这条链，本回合只问一次
    if (general.tianduTurn === state.turnSerial) return false
    const yang = general.tianduYang !== false
    general.tianduTurn = state.turnSerial
    if (yang && general.hand.length < 2) {
        // 阳面没有两张手牌就跳过这次询问（阴面仍可判定）
        return false
    }
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: TIANDU_SKILL,
            skillName: '天妒',
            description: yang
                ? '阳：弃置两张手牌，视为使用一张普通锦囊牌？'
                : '阴：判定并获得判定牌，若花色与以此法弃置过的牌相同，你受到1点伤害？',
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【天妒】（${yang ? '阳' : '阴'}）`)
    return true
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, TIANDU_SKILL, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (data.action === 'decline') {
        deps.resumeActionPhase(state, general)
        return
    }
    const yang = general.tianduYang !== false
    // 切换转换技的状态：本次阳 → 下次阴，反之亦然
    general.tianduYang = !yang
    if (!yang) {
        // 阴面：判定（结算在 judge.ts 的 'tiandu_mou'）
        const judgeDeps = getJudgeRunner()
        judgeDeps?.(state, general, 'tiandu_mou', '天妒', {})
        deps.resumeActionPhase(state, general)
        return
    }
    // 阳面：先弃两张手牌
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: TIANDU_SKILL,
            skillName: '天妒',
            description: '阳：选择两张手牌弃置，然后视为使用一张普通锦囊牌',
            count: 2,
            candidateCardIds: general.hand.map(c => c.id),
        },
    })
}) as ResponseHandler)

/** judge.ts 的 performSkillJudge 由 index.ts 注入，避免 judge ↔ 技能模块的环 */
let judgeRunner: ((
    state: GameState,
    general: GeneralInstance,
    type: any,
    name: string,
    ctx: Record<string, any>,
) => void) | undefined
export function setJudgeRunner(fn: NonNullable<typeof judgeRunner>): void {
    judgeRunner = fn
}
function getJudgeRunner() {
    return judgeRunner
}

registerSkillResponse(ResponseType.SKILL_PICK_CARD, TIANDU_SKILL, ((state, general, pending, data) => {
    const ids = [...new Set((data.cardIds as string[] | undefined) ?? [])]
    // AI / 界面放弃：本次天妒作废，但出牌阶段要继续
    if (data.action === 'decline' || ids.length === 0) {
        state.pendingResponseQueue.shift()
        general.tianduYang = !(general.tianduYang !== false)
        deps.resumeActionPhase(state, general)
        return
    }
    if (ids.length !== 2) return { error: '须弃置两张手牌' }
    const cards = []
    for (const id of ids) {
        const i = general.hand.findIndex(c => c.id === id)
        if (i === -1) return { error: '手牌中没有此牌' }
        cards.push(general.hand.splice(i, 1)[0])
    }
    state.pendingResponseQueue.shift()
    // 记录花色：阴面判定要用「本局以此技能弃置过的牌的花色」
    general.tianduDiscardedSuits = [...new Set([
        ...(general.tianduDiscardedSuits ?? []),
        ...cards.map(c => String(c.suit)),
    ])]
    discardCardsOf(state, general, cards)
    addLog(state, `【${getGeneralName(general)}】【天妒】阳：弃置${cards.length}张牌，视为使用一张普通锦囊`)
    // 进入锦囊选择（复用奇策的面板；tianduYang 标记让结算走天妒文案与选目标）
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_QICE_PICK,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: TIANDU_SKILL,
            skillName: '天妒',
            tianduYang: true,
        },
    })
}) as ResponseHandler)

/** 天妒阳：选定锦囊后需要目标时的候选（由 index.ts 的奇策分支调用） */
export function tianduTrickCandidates(state: GameState, general: GeneralInstance, trick: string): number[] {
    const selfIdx = indexOfGeneral(state, general)
    return state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== selfIdx)
        .filter(({ g }) => {
            if (trick === 'dismantle') {
                return g.hand.length > 0 || Object.values(g.equip ?? {}).some(Boolean) || g.judgeZone.length > 0
            }
            if (trick === 'steal') {
                return g.hand.length > 0 || Object.values(g.equip ?? {}).some(Boolean)
            }
            return true
        })
        .map(({ i }) => i)
}

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'guojia_mou_tiandu_use', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, 'guojia_mou_tiandu')
    const trick = String(ctx.guojia_mou_tiandu_trick ?? '')
    const idx = data.targetIndex as number | undefined
    const target = idx === undefined ? undefined : state.generals[idx]
    if (!target?.alive || target === general) return { error: '请选择一名其他角色' }
    state.pendingResponseQueue.shift()
    addLog(state, `【${getGeneralName(general)}】【天妒】视为对【${getGeneralName(target)}】使用${trick}`)
    deps.executeVirtualTrick(state, general, trick, 'spade', 1, [idx as number], true)
    // 出牌阶段开始时被这次询问打断，锦囊落地后接回出牌阶段
    deps.resumeActionPhase(state, general)
}) as ResponseHandler)

// ─────────────────────────────────────────────────────────────
// 遗计②
// ─────────────────────────────────────────────────────────────

/** 遗计②：每轮首次进入濒死状态时，摸两张并可交给一名其他角色至多两张 */
export function maybeGuojiaMouYijiDying(state: GameState, general: GeneralInstance): boolean {
    if (!general.alive || !hasSkill(general, 'guojia_mou_yiji')) return false
    const round = state.roundSerial ?? 0
    if (general.yijiDyingRound === round) return false
    general.yijiDyingRound = round
    // 濒死询问排到队首：先摸两张（可再交给其他角色），再回落到求桃与涅槃等询问
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'guojia_mou_yiji_dying',
            skillName: '遗计',
            description: '每轮首次进入濒死：摸两张牌，然后可将至多两张牌交给一名其他角色？',
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【遗计】（濒死）`)
    return true
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'guojia_mou_yiji_dying', ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (data.action === 'decline' || !general.alive) return
    const drawn = drawForGeneral(state, general, 2)
    general.hand.push(...drawn)
    addLog(state, `【${getGeneralName(general)}】【遗计】濒死摸${drawn.length}张牌`)
    if (drawn.length === 0) return
    // 分牌紧接摸牌结算，先于求桃
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_YIJI_DISTRIBUTE,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            guojia_yiji_cardIds: drawn.map(c => c.id),
            remaining: drawn.length,
            guojia_yiji_anyHand: true,
        },
    })
}) as ResponseHandler)

// 濒死询问收尾：遗计②（谋郭嘉）每轮首次濒死摸两张
registerDyingTailHook(10, (state, target) => { maybeGuojiaMouYijiDying(state, target) })