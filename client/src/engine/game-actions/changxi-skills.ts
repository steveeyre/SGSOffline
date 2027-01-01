import { enterDiscardPile } from './card-loss-hooks'
/**
 * 技能实现：昌豨（反侧）、刘兰芝（相赴 / 一心）。
 *
 * 口径说明（原文见 generals.ts，差异处在此标注）：
 *
 * 反侧（昌豨）
 *   原文是三组「条件 / 效果」（每组前半句含两条并列条件）：
 *   - A 组：若本阶段没有角色使用/获得牌 → 场上一张牌当【洞烛先机】使用
 *     （【无懈可击】只能在无懈窗口响应，需走无懈响应通道，不能出牌阶段主动使用）；
 *   - B 组：若你的体力值/手牌数等于上限 → 将至少半数手牌当【桃园结义】/【出其不意】使用；
 *   - C 组：若场上没有武器牌/与你势力不同的角色 → 视为使用【借刀杀人】/【远交近攻】。
 *   - 三组前半句可交换（用户拍板）：当三组条件全不满足时，由玩家在 6 种排列中选择
 *     「效果组 → 条件组」的映射，保存在 `fanceConditionPerm`；同一阶段限交换一次。
 *   - 每阶段限一次用牌（fancePhase 记录阶段键）；交换不消耗本次用牌机会。
 *   - 【远交近攻】已在共享牌表补齐定义与结算（目标摸 1，自己摸 3）。
 *
 * 相赴（刘兰芝）
 *   - 「与其同时将手牌向对方调整一张」按「手牌多的一方给少的一方一张、相等时互换一张」结算，
 *     由手牌多的一方在 `askPickCard`（`liulanzhi_xiangfu_give`）窗口里自己选给哪张（AI 走同一询问）；差值 d = 你手牌数 − 对方手牌数：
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
    const phaseKey = currentPhaseKey(state)
    phaseActivity.set(state, { ...(phaseActivity.get(state) ?? {}), used: phaseKey })
    for (const g of state.generals) if (hasSkill(g, FANCE)) g.fanceActivityUsedPhase = phaseKey
})

registerCardGainHook((state: GameState): void => {
    const phaseKey = currentPhaseKey(state)
    phaseActivity.set(state, { ...(phaseActivity.get(state) ?? {}), gained: phaseKey })
    for (const g of state.generals) if (hasSkill(g, FANCE)) g.fanceActivityGainedPhase = phaseKey
})

/** 装备区 / 判定区里的一张牌（反侧①的成本） */
function fieldCardOf(general: GeneralInstance): Card | undefined {
    for (const slot of Object.values(general.equip ?? {})) if (slot) return slot as Card
    return general.judgeZone[0]
}

/** 反侧①当前是否可用，以及要拿来当【洞烛先机】的那张场牌；AI 报价与选项共用同一口径 */
export function fanceCandleFieldCard(state: GameState, general: GeneralInstance): Card | undefined {
    const phaseKey = currentPhaseKey(state)
    if (general.fancePhase === phaseKey) return undefined
    const track = phaseActivity.get(state) ?? {}
    if (track.used === phaseKey || track.gained === phaseKey) return undefined
    return fieldCardOf(general)
}

const FANCE_PERMS: number[][] = [
    [0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0],
]
function fancePermOf(general: GeneralInstance): number[] {
    const p = general.fanceConditionPerm
    return Array.isArray(p) && p.length === 3 && new Set(p).size === 3 ? p as number[] : [0, 1, 2]
}
function fanceHasWeaponOnField(state: GameState): boolean {
    return state.generals.some(g => g.alive && !!g.equip?.weapon)
}
function fanceHasOtherFaction(state: GameState, general: GeneralInstance): boolean {
    return state.generals.some(g => g.alive && g !== general && g.faction !== general.faction)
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
    const hpFull = general.hp >= general.maxHp
    const handFull = general.hand.length === getHandLimit(general, state.generals)
    const noWeapon = !fanceHasWeaponOnField(state)
    const noOtherFaction = !fanceHasOtherFaction(state, general)
    const perm = fancePermOf(general)
    const identity = perm[0] === 0 && perm[1] === 1 && perm[2] === 2
    const condGroup = [quietPhase, hpFull || handFull, noWeapon || noOtherFaction]
    const activeFor = (effectGroup: number) => identity
        ? [quietPhase, effectGroup === 1 ? hpFull : handFull, effectGroup === 2 ? noWeapon : noOtherFaction][effectGroup]
        : condGroup[perm[effectGroup]]
    const half = Math.ceil(general.hand.length / 2)
    const options: Array<{ action: string; label: string }> = []
    // ① 场牌当【洞烛先机】（【无懈可击】只能在无懈窗口响应，见 negate）
    if (activeFor(0) && fieldCardOf(general)) {
        options.push({ action: 'fance_candle', label: '将场上一张牌当【洞烛先机】使用' })
    }
    // ② 桃园结义 / 出其不意（未交换时分别对应体力满 / 手牌数等于上限；
    // 交换后整组前半句共用，任一原条件成立即可）
    const peachOk = half > 0 && (identity ? hpFull : activeFor(1))
    const chuyiOk = half > 0 && (identity ? handFull : activeFor(1))
    if (peachOk) options.push({ action: 'fance_peach', label: `将${half}张手牌当【桃园结义】使用` })
    if (chuyiOk) options.push({ action: 'fance_chuyi', label: `将${half}张手牌当【出其不意】使用` })
    // ③ 借刀杀人 / 远交近攻
    if (identity ? noWeapon : activeFor(2)) {
        const bt = deps.trickTargetIndices(state, general, TrickCardName.BORROW_SWORD)
        if (bt.length > 0) options.push({ action: 'fance_borrow', label: '视为使用【借刀杀人】' })
    }
    if (identity ? noOtherFaction : activeFor(2)) {
        const ft = deps.trickTargetIndices(state, general, TrickCardName.FAR_REACH)
        if (ft.length > 0) options.push({ action: 'fance_far', label: '视为使用【远交近攻】' })
    }
    if (options.length === 0) {
        const allHalvesUnsatisfied = !quietPhase && !hpFull && !handFull && !noWeapon && !noOtherFaction
        if (!allHalvesUnsatisfied) {
            return { error: '当前没有满足条件的【反侧】用法' }
        }
        if (general.fanceExchangePhase === phaseKey) {
            return { error: '当前没有满足条件的【反侧】用法（本阶段已交换过前半句）' }
        }
        options.push({ action: 'fance_exchange', label: '三项前半句皆不满足：交换三组前半句' })
    }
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
    if (action === 'fance_exchange') {
        // 三组「逗号前的条件」可在三组效果间任意排列；玩家自选交换结果（6 种排列）
        general.fanceExchangePhase = phaseKey
        askSkill(state, general, `${FANCE}_perm`, '反侧',
            '当前三项前半句皆不满足：选择如何交换三组前半句（A=本阶段未用/获牌，B=体力/手牌满，C=无武器/无异势力）', {
                options: FANCE_PERMS.map((p) => ({
                    action: `perm:${p.join(',')}`,
                    label: `1→${'ABC'[p[0]]} / 2→${'ABC'[p[1]]} / 3→${'ABC'[p[2]]}`,
                })),
            })
        return
    }
    general.fancePhase = phaseKey
    if (action === 'fance_far' || action === 'fance_borrow') {
        const trick = action === 'fance_far' ? TrickCardName.FAR_REACH : TrickCardName.BORROW_SWORD
        const cands = deps.trickTargetIndices(state, general, trick)
        if (cands.length === 0) return
        askChooseTarget(state, general, `${FANCE}_target`, '反侧',
            action === 'fance_far' ? '选择【远交近攻】的目标' : '选择【借刀杀人】的目标',
            cands, { changxi_fance_action: action })
        return
    }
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
    enterDiscardPile(state, field)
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
    enterDiscardPile(state, ...paid)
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
    const action = ctx.changxi_fance_action ?? ''
    if (action === 'fance_far' || action === 'fance_borrow') {
        const trick = action === 'fance_far' ? TrickCardName.FAR_REACH : TrickCardName.BORROW_SWORD
        addLog(state, `【${getGeneralName(general)}】【反侧】视为使用【${action === 'fance_far' ? '远交近攻' : '借刀杀人'}】`)
        deps.executeVirtualTrick(state, general, trick, CardSuit.HEART, 1, [idx], true)
        return
    }
    const suit = ctx.changxi_fance_suit ?? CardSuit.HEART
    const value = ctx.changxi_fance_value ?? 1
    deps.executeVirtualTrick(state, general, TrickCardName.CHUYI, suit, value, [idx], true)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, `${FANCE}_perm`, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const action = String(data.action ?? '')
    const body = action.startsWith('perm:') ? action.slice(5) : ''
    const parts = body.split(',').map((n) => Number(n))
    if (parts.length !== 3 || new Set(parts).size !== 3 || parts.some((n) => ![0, 1, 2].includes(n))) return
    general.fanceConditionPerm = parts
    addLog(state, `【${getGeneralName(general)}】【反侧】交换三组前半句为 ${parts.map((n) => 'ABC'[n]).join('-')}`)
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
