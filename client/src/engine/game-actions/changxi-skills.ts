/**
 * 技能实现：昌豨（反侧）、刘兰芝（相赴 / 一心）。
 *
 * 口径说明（原文见 generals.ts，差异处在此标注）：
 *
 * 反侧（昌豨）
 *   原文是六组「条件 / 牌名」对。本实现只落地当前牌池能结算的三项，其余两项如实标注不支持：
 *   - ① 若本阶段没有角色使用/获得牌：将你装备区或判定区的一张牌当【洞烛先机】使用；
 *     【无懈可击】需要一个正在结算的锦囊窗口，无法主动使用，暂不提供。
 *   - ② 若你体力值等于上限：将至少半数手牌（本实现代选价值最低的 ceil(手牌/2) 张）当【桃园结义】使用；
 *     若手牌数等于上限：同法当【出其不意】使用（需要目标）。
 *   - ③ 若场上没有武器牌 / 没有与你势力不同的角色：可视为使用【借刀杀人】/【远交近攻】。
 *     没有武器牌时【借刀杀人】没有合法目标，而【远交近攻】不在本作牌表里，这两项暂不提供。
 *   - 「结算后，若上文的所有前半句皆不满足，你交换之」：本实现未落地（交换的双方是哪两组，原文未定义）。
 *   每阶段限一次（fancePhase 记录阶段键）。
 *
 * 相赴（刘兰芝）
 *   - 「与其同时将手牌向对方调整一张」按「手牌多的一方给少的一方一张、相等时互换一张」结算，
 *     代选用价值最低的那张（玩家不逐张点选）。差值 d = 你手牌数 − 对方手牌数：
 *     d>0 你给一张、d<0 对方给一张、d=0 双方各给一张。调整后 d' 对应：
 *     未变化（d=0）→【桃】；变为 0（|d|=2）→【酒】；变为相反数（|d|=1）→【闪】；正负性不变 →【杀】。
 *   - 每回合每项限一次（xiangfuTurn / xiangfuUsed）。
 *   - 【杀】需要选目标；【桃】只在自己已受伤时回复 1 点；【酒】给本回合下一张【杀】+1 伤害；
 *     【闪】没有响应窗口，只写日志（与原文「视为使用」一致，不产生实际结算）。
 *
 * 一心（刘兰芝）
 *   - 锁定：你最近一次「相赴」选择的男性角色视为拥有【相赴】（写入 acquiredSkills，
 *     换人时从旧目标身上移除）。
 */
import {
    BasicCardName, Card, CardSuit, GameState, GeneralInstance,
    ResponseType, TrickCardName, TurnPhase,
} from 'sgsoffline-shared'
import { addLog, getHandLimit } from '../game-state'
import { cardFullName } from '../card-utils'
import { getGeneralById, getGeneralName } from '../generals'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler, type SkillHandler } from '../skill-registry'
import { skillPendingCtx } from '../pending-context'
import { registerCardUsedHook } from './card-used-hooks'
import { registerCardGainHook } from './card-gain-hooks'
import { currentPhaseKey, hasSkill, recoverHp, markWineUsed } from './base'
import {
    askChooseTarget, askSkill, indexOfGeneral,
} from './damage'
import { askPickCard } from './skill-primitives'

export const FANCE = 'changxi_fance'
export const XIANGFU = 'liulanzhi_xiangfu'
export const YIXIN = 'liulanzhi_yixin'

interface ChangxiDeps {
    executeVirtualTrick: (
        state: GameState,
        user: GeneralInstance,
        trick: TrickCardName,
        suit: CardSuit,
        value: number,
        targetIndices: number[],
        isVirtual: boolean,
    ) => void
    useVirtualSlash: (
        state: GameState,
        source: GeneralInstance,
        targetIndex: number,
        opts?: Record<string, unknown>,
    ) => { error: string } | void
    trickTargetIndices: (state: GameState, general: GeneralInstance, name: TrickCardName) => number[]
    slashTargetIndices: (state: GameState, general: GeneralInstance) => number[]
}

let deps: ChangxiDeps = {
    executeVirtualTrick: () => undefined,
    useVirtualSlash: () => ({ error: '技能依赖未初始化' }),
    trickTargetIndices: () => [],
    slashTargetIndices: () => [],
}

export function initChangxiSkills(d: ChangxiDeps): void {
    deps = d
}

const isSlashName = (name: string) => name === BasicCardName.ATTACK
    || name === BasicCardName.FIRE_SLASH
    || name === BasicCardName.THUNDER_SLASH
    || name === BasicCardName.ICE_SLASH
    || name === BasicCardName.ASSASSINATE

// ═════════════════════════════════════════════════════════════
// 昌豨 · 反侧
// ═════════════════════════════════════════════════════════════

/** 本阶段是否发生过「使用牌 / 获得牌」（WeakMap：随对局对象回收） */
const phaseActivity = new WeakMap<GameState, { used?: string; gained?: string }>()

registerCardUsedHook((state: GameState): void => {
    phaseActivity.set(state, { ...(phaseActivity.get(state) ?? {}), used: currentPhaseKey(state) })
})

registerCardGainHook((state: GameState): void => {
    phaseActivity.set(state, { ...(phaseActivity.get(state) ?? {}), gained: currentPhaseKey(state) })
})

/** 装备区 / 判定区里的一张牌（反侧①的成本） */
function fieldCardOf(general: GeneralInstance): Card | undefined {
    for (const slot of Object.values(general.equip ?? {})) if (slot) return slot as Card
    return general.judgeZone[0]
}

const runFance: SkillHandler = (state, general, data) => {
    if (!hasSkill(general, FANCE)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) {
        return { error: '只能在你的出牌阶段发动' }
    }
    const phaseKey = currentPhaseKey(state)
    if (general.fancePhase === phaseKey) return { error: '本阶段已发动过【反侧】' }
    const track = phaseActivity.get(state) ?? {}
    const quietPhase = track.used !== phaseKey && track.gained !== phaseKey
    const half = Math.ceil(general.hand.length / 2)
    const options: Array<{ action: string; label: string }> = []
    if (quietPhase && fieldCardOf(general)) {
        options.push({ action: 'fance_candle', label: '将场上一张牌当【洞烛先机】使用' })
    }
    if (general.hp >= general.maxHp && half > 0) {
        options.push({ action: 'fance_peach', label: `将${half}张手牌当【桃园结义】使用` })
    }
    if (general.hand.length === getHandLimit(general, state.generals) && half > 0) {
        options.push({ action: 'fance_chuyi', label: `将${half}张手牌当【出其不意】使用` })
    }
    if (options.length === 0) return { error: '当前没有满足条件的【反侧】用法' }
    options.push({ action: 'decline', label: '不发动' })
    askSkill(state, general, `${FANCE}_use`, '反侧', '选择一项发动【反侧】', { options })
    return
}

registerSkillHandler(FANCE, runFance)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, `${FANCE}_use`, ((state, general, pending, data) => {
    const action = String(data.action ?? '')
    state.pendingResponseQueue.shift()
    if (action === 'decline' || !action.startsWith('fance_')) return
    const phaseKey = currentPhaseKey(state)
    general.fancePhase = phaseKey
    if (action === 'fance_candle') {
        const fieldIds = [
            ...Object.values(general.equip ?? {}).filter((c): c is Card => !!c).map(c => c.id),
            ...general.judgeZone.map(c => c.id),
        ]
        if (fieldIds.length === 0) return
        askPickCard(state, general, `${FANCE}_field`, '反侧',
            '选择你场上一张牌当【洞烛先机】使用', {
                count: 1,
                mode: 'discard',
                candidateCardIds: fieldIds,
                extra: { allowEquip: true, mandatory: true },
            })
        return
    }
    const need = Math.ceil(general.hand.length / 2)
    if (general.hand.length < need || need <= 0) return
    askPickCard(state, general, `${FANCE}_pay`, '反侧',
        action === 'fance_peach'
            ? `选择至少${need}张手牌当【桃园结义】使用`
            : `选择至少${need}张手牌当【出其不意】使用`, {
        count: general.hand.length,
        mode: 'discard',
        candidateCardIds: general.hand.map(c => c.id),
        extra: { minCount: need, mandatory: true, changxi_fance_action: action },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, `${FANCE}_field`, ((state, general, pending, data) => {
    const ids = ((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : [])).filter(Boolean)
    const fieldId = ids[0]
    if (!fieldId) return { error: '请选择一张牌' }
    let field: Card | undefined
    for (const slot of Object.values(general.equip ?? {})) {
        if (slot?.id === fieldId) {
            field = slot
            ;(general.equip as Record<string, Card | undefined>)[
                Object.keys(general.equip).find(k => (general.equip as Record<string, Card | undefined>)[k]?.id === fieldId)!
            ] = undefined
            break
        }
    }
    if (!field) {
        const ji = general.judgeZone.findIndex(c => c.id === fieldId)
        if (ji >= 0) field = general.judgeZone.splice(ji, 1)[0]
    }
    if (!field) return { error: '找不到该牌' }
    state.pendingResponseQueue.shift()
    state.discard.push(field)
    addLog(state, `【${getGeneralName(general)}】【反侧】将${cardFullName(field)}当【洞烛先机】使用`)
    deps.executeVirtualTrick(state, general, TrickCardName.CANDLE, CardSuit.HEART, 1, [], true)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, `${FANCE}_pay`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, FANCE)
    const action = ctx.changxi_fance_action ?? ''
    const ids = [...new Set((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : []))]
    if (ids.length === 0) return { error: '请选择手牌' }
    if (!ids.every(id => general.hand.some(c => c.id === id))) return { error: '只能选择自己的手牌' }
    const need = Math.ceil(general.hand.length / 2)
    if (ids.length < need) return { error: `至少选择${need}张手牌` }
    state.pendingResponseQueue.shift()
    const paid: Card[] = []
    for (const id of ids) {
        const at = general.hand.findIndex(c => c.id === id)
        if (at >= 0) paid.push(general.hand.splice(at, 1)[0])
    }
    state.discard.push(...paid)
    const suit = CardSuit.HEART
    const value = 1
    if (action === 'fance_peach') {
        addLog(state, `【${getGeneralName(general)}】【反侧】将${paid.length}张手牌当【桃园结义】使用`)
        deps.executeVirtualTrick(state, general, TrickCardName.PEACH_GARDEN, suit, value, [], true)
        return
    }
    const cands = deps.trickTargetIndices(state, general, TrickCardName.CHUYI)
    if (cands.length === 0) {
        addLog(state, `【${getGeneralName(general)}】【反侧】没有【出其不意】的合法目标`)
        return
    }
    addLog(state, `【${getGeneralName(general)}】【反侧】将${paid.length}张手牌当【出其不意】使用`)
    askChooseTarget(state, general, `${FANCE}_target`, '反侧', '选择【出其不意】的目标', cands,
        { changxi_fance_suit: suit, changxi_fance_value: value })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${FANCE}_target`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, FANCE)
    const cands = ctx.candidateIndices ?? []
    const idx = data.targetIndex as number | undefined
    if (idx === undefined || !cands.includes(idx)) return { error: '请选择合法目标' }
    state.pendingResponseQueue.shift()
    const suit = ctx.changxi_fance_suit ?? CardSuit.HEART
    const value = ctx.changxi_fance_value ?? 1
    deps.executeVirtualTrick(state, general, TrickCardName.CHUYI, suit, value, [idx], true)
}) as ResponseHandler)

// ═════════════════════════════════════════════════════════════
// 刘兰芝 · 相赴
// ═════════════════════════════════════════════════════════════

const XIANG_ITEMS: Record<number, string> = { 1: '杀', 2: '酒', 3: '闪', 4: '桃' }

/** 按差值变化判定本次相赴的项：1 杀 / 2 酒 / 3 闪 / 4 桃 */
function xiangfuItemOf(d0: number, d1: number): number | undefined {
    if (d1 === d0) return 4
    if (d1 === 0) return 2
    if (d1 === -d0) return 3
    if (Math.sign(d1) === Math.sign(d0) && d1 !== 0) return 1
    return undefined
}

const runXiangfu: SkillHandler = (state, general, data) => {
    if (!hasSkill(general, XIANGFU)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) {
        return { error: '只能在你的出牌阶段发动' }
    }
    const turn = state.turnSerial ?? 0
    if (general.xiangfuTurn !== turn) {
        general.xiangfuTurn = turn
        general.xiangfuUsed = []
    }
    if ((general.xiangfuUsed ?? []).length >= 4) return { error: '本回合四项已全部发动过' }
    const myGender = getGeneralById(general.generalId)?.gender
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && g !== general && getGeneralById(g.generalId)?.gender !== myGender)
        .map(({ i }) => i)
    if (candidates.length === 0) return { error: '没有其他异性角色' }
    askChooseTarget(state, general, XIANGFU, '相赴', '选择一名其他异性角色交换手牌', candidates)
    return
}

registerSkillHandler(XIANGFU, runXiangfu)

function startXiangfuGive(
    state: GameState,
    ownerIdx: number,
    targetIdx: number,
    d0: number,
    givers: number[],
): void {
    const giverIdx = givers[0]
    const giver = state.generals[giverIdx]
    const receiverIdx = giverIdx === ownerIdx ? targetIdx : ownerIdx
    const receiver = state.generals[receiverIdx]
    if (!giver?.alive || !receiver?.alive || giver.hand.length === 0) {
        finishXiangfu(state, ownerIdx, targetIdx, d0)
        return
    }
    askPickCard(state, giver, `${XIANGFU}_give`, '相赴',
        `选择一张手牌交给【${getGeneralName(receiver)}】`, {
            count: 1,
            mode: 'give',
            candidateCardIds: giver.hand.map(c => c.id),
            immediate: true,
            extra: {
                liulanzhi_xiangfu_generalIndex: ownerIdx,
                liulanzhi_xiangfu_targetIndex: targetIdx,
                liulanzhi_xiangfu_d0: d0,
                liulanzhi_xiangfu_remain: givers.slice(1),
                liulanzhi_xiangfu_receiverIndex: receiverIdx,
                mandatory: true,
            },
        })
}

function finishXiangfu(state: GameState, ownerIdx: number, targetIdx: number, d0: number): void {
    const general = state.generals[ownerIdx]
    const target = state.generals[targetIdx]
    if (!general?.alive || !target?.alive) return
    const d1 = general.hand.length - target.hand.length
    const item = xiangfuItemOf(d0, d1)
    if (item === undefined) {
        addLog(state, `【${getGeneralName(general)}】【相赴】手牌差由${d0}变为${d1}，不满足任何项`)
        return
    }
    const used = general.xiangfuUsed ?? []
    if (used.includes(item)) {
        addLog(state, `【${getGeneralName(general)}】【相赴】手牌差由${d0}变为${d1}，对应【${XIANG_ITEMS[item]}】本回合已发动过`)
        return
    }
    general.xiangfuUsed = [...used, item]
    // 一心：记录/迁移“相赴”目标
    if (hasSkill(general, YIXIN)) {
        const prev = general.yixinTargetIdx
        if (prev !== undefined && prev !== targetIdx) {
            const old = state.generals[prev]
            if (old?.alive) {
                old.acquiredSkills = (old.acquiredSkills ?? []).filter(id => id !== XIANGFU)
            }
        }
        general.yixinTargetIdx = targetIdx
        target.acquiredSkills = [...new Set([...(target.acquiredSkills ?? []), XIANGFU])]
    }
    addLog(state, `【${getGeneralName(general)}】【相赴】手牌差${d0}→${d1}，视为使用【${XIANG_ITEMS[item]}】`)
    if (item === 1) {
        const cands = deps.slashTargetIndices(state, general)
        if (cands.length === 0) {
            addLog(state, `【${getGeneralName(general)}】【相赴】没有合法【杀】目标`)
            return
        }
        askChooseTarget(state, general, `${XIANGFU}_slash`, '相赴', '选择【杀】的目标', cands)
        return
    }
    if (item === 2) {
        markWineUsed(state, general)
        addLog(state, `【${getGeneralName(general)}】【相赴】视为使用【酒】，本回合下一张【杀】伤害+1`)
        return
    }
    if (item === 4) {
        if (general.hp < general.maxHp) {
            recoverHp(state, general, 1)
            addLog(state, `【${getGeneralName(general)}】【相赴】视为使用【桃】，回复1点体力`)
        } else {
            addLog(state, `【${getGeneralName(general)}】【相赴】视为使用【桃】，体力已满`)
        }
        return
    }
    addLog(state, `【${getGeneralName(general)}】【相赴】视为使用【闪】（没有响应窗口，仅记录）`)
}

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, XIANGFU, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, XIANGFU)
    const cands = ctx.candidateIndices ?? []
    const idx = data.targetIndex as number | undefined
    if (idx === undefined || !cands.includes(idx)) return { error: '请选择一名其他异性角色' }
    const target = state.generals[idx]
    if (!target?.alive) return { error: '目标无效' }
    state.pendingResponseQueue.shift()
    const ownerIdx = indexOfGeneral(state, general)
    const d0 = general.hand.length - target.hand.length
    // 手牌多的一方交出一张；相等时双方各交出一张。交哪张由交出者自己挑。
    const givers = d0 >= 0
        ? (d0 === 0 ? [ownerIdx, idx] : [ownerIdx])
        : [idx]
    startXiangfuGive(state, ownerIdx, idx, d0, givers)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, `${XIANGFU}_give`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, XIANGFU)
    const ids = (data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : [])
    if (ids.length !== 1) return { error: '请选择一张手牌' }
    const card = general.hand.find(c => c.id === ids[0])
    if (!card) return { error: '只能选择自己的手牌' }
    const receiver = state.generals[ctx.liulanzhi_xiangfu_receiverIndex ?? -1]
    if (!receiver?.alive) return { error: '对方已阵亡' }
    state.pendingResponseQueue.shift()
    general.hand.splice(general.hand.indexOf(card), 1)
    receiver.hand.push(card)
    addLog(state, `【${getGeneralName(general)}】将${cardFullName(card)}交给【${getGeneralName(receiver)}】`)
    const ownerIdx = ctx.liulanzhi_xiangfu_generalIndex ?? -1
    const targetIdx = ctx.liulanzhi_xiangfu_targetIndex ?? -1
    const remain = ctx.liulanzhi_xiangfu_remain ?? []
    if (remain.length > 0) {
        startXiangfuGive(state, ownerIdx, targetIdx, ctx.liulanzhi_xiangfu_d0 ?? 0, remain)
        return
    }
    finishXiangfu(state, ownerIdx, targetIdx, ctx.liulanzhi_xiangfu_d0 ?? 0)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${XIANGFU}_slash`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, XIANGFU)
    const cands = ctx.candidateIndices ?? []
    const idx = data.targetIndex as number | undefined
    if (idx === undefined || !cands.includes(idx)) return { error: '请选择【杀】的目标' }
    state.pendingResponseQueue.shift()
    const result = deps.useVirtualSlash(state, general, idx, { label: '（相赴）' })
    if (result && 'error' in result) addLog(state, `【${getGeneralName(general)}】【相赴】${result.error}`)
}) as ResponseHandler)
