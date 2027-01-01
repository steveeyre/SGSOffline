import { enterDiscardPile } from './card-loss-hooks'
/**
 * 宝物牌（装备区第五槽）：木牛流马 / 玉玺 / 定澜夜明珠 / 六龙骖驾 / 照骨镜。
 *
 * 分工：
 * - 六龙骖驾是纯距离修正，写在 `game-state.getAttackRange`（距离是公共原语，
 *   不能为了让宝物结算在这儿而把 game-state 反向依赖到 game-actions）。
 * - 其余四张的钩子与结算都在本文件：
 *   玉玺 = 摸牌阶段的额外一张（`drawForTurn` 调 `yuxiDrawBonus`）+ 出牌阶段开始时的【知己知彼】；
 *   定澜夜明珠 = 弃牌批次钩子（`registerDiscardBatchHook`）；
 *   木牛流马 = 主动「扣置 / 移交 / 取回」（伪技能 id `equip_muniu_liuma`，与丈八蛇矛同一条入口）；
 *   照骨镜 = 出牌阶段结束时的询问（由 `enterDiscardPhaseOrSkip` 的入口链调用）。
 *
 * 落地口径（与既有落地一致，写进 CHANGELOG）：
 * - 【知己知彼】本规则集没有这张锦囊，落成「观看一名其他角色的手牌」，牌面写入公开日志
 *   （与叛探同一条落地）。
 * - 木牛流马「将此装备牌下的牌如手牌般使用或打出」：用牌入口按手牌下标取牌，
 *   手牌区不能凭空多出牌，落成「随时把扣置的牌收回手牌」。
 * - 照骨镜「视为使用之」：【闪】、【无懈可击】在当前时机没有意义，【借刀杀人】要两名目标，
 *   这三张不作为候选；其余基本牌与普通锦囊按原牌名正常结算。
 */
import {
    BasicCardName,
    Card,
    CardCategory,
    EquipmentCardName,
    GameState,
    GeneralInstance,
    ResponseType,
    TrickCardName,
    TrickType,
} from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { cardFullName, isSlashName } from '../card-utils'
import { skillPendingCtx } from '../pending-context'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { askChooseTarget, drawForGeneral } from './damage'
import { askPickCard } from './skill-primitives'
import { virtualTrickTargetCandidates } from './skill-candidates'
import { executeVirtualTrick } from './respond-tail'
import {
    AOE_VIRTUAL_TRICKS,
    currentPhaseKey,
    drinkVirtualWine,
    indexOfGeneral,
    recoverHp,
    registerDiscardBatchHook,
} from './base'
import { useVirtualSlash, virtualSlashTargetIndices } from './card-play-tail'
import { effectiveTreasureOf, noteTongshangSharedEffect, tongshangPartnerOf, treasureEffectOf } from './tongshang-utils'

/** 出牌阶段结束时的续接（照骨镜结算完要回到弃牌阶段），由 index.ts 注入 */
interface TreasureDeps {
    enterDiscardPhaseOrSkip: (state: GameState, general: GeneralInstance) => void
}

let deps: TreasureDeps = {
    enterDiscardPhaseOrSkip: () => { /* 未初始化时不续接 */ },
}

export function initTreasures(next: TreasureDeps): void {
    deps = next
}

const MUNIU = EquipmentCardName.MUNIU_LIUMA
const YUXI = EquipmentCardName.YUXI
const DINGLAN = EquipmentCardName.DINGLAN_PEARL
const ZHAOGU = EquipmentCardName.ZHAOGU_MIRROR

/** 装备区里的宝物牌（没有就是 undefined） */
export function treasureOf(general: GeneralInstance): Card | undefined {
    return general.equip.treasure
}

/**
 * 玉玺：摸牌阶段多摸一张（同裳：共享伙伴的玉玺）。
 * 静态加值没有独立的「发动」时点，不触发同裳的摸牌。
 */
export function yuxiDrawBonus(state: GameState, general: GeneralInstance): number {
    return treasureEffectOf(state, general, YUXI) ? 1 : 0
}

// ════════════════════════════════════════════════════════════
// 玉玺：出牌阶段开始时视为使用一张【知己知彼】
// ════════════════════════════════════════════════════════════

/** 玉玺的【知己知彼】：观看一名其他角色的手牌（没有其他角色时直接跳过） */
export function maybeYuxiZhibi(state: GameState, general: GeneralInstance): void {
    const yx = general.alive ? treasureEffectOf(state, general, YUXI) : undefined
    if (!yx) return
    const cands = state.generals
        .map((g, idx) => ({ g, idx }))
        .filter(({ g }) => g.alive && g !== general)
        .map(({ idx }) => idx)
    if (cands.length === 0) return
    noteTongshangSharedEffect(state, general, yx.shared)
    addLog(state, `【${getGeneralName(general)}】的【玉玺】视为使用一张【知己知彼】`)
    askChooseTarget(state, general, 'yuxi_zhibi_target', '玉玺',
        '视为使用【知己知彼】：观看一名其他角色的手牌', cands)
}

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'yuxi_zhibi_target', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, 'yuxi_zhibi')
    const cands = ctx.candidateIndices ?? []
    const idx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    if (idx === undefined || !cands.includes(idx)) return { error: '请选择一名合法的其他角色' }
    state.pendingResponseQueue.shift()
    const target = state.generals[idx]
    if (!target?.alive || !general.alive) return
    const hand = target.hand.length > 0 ? target.hand.map((c) => cardFullName(c)).join('、') : '（没有手牌）'
    addLog(state, `【${getGeneralName(general)}】观看【${getGeneralName(target)}】的手牌：${hand}`)
}) as ResponseHandler)

// ════════════════════════════════════════════════════════════
// 定澜夜明珠：每回合首次弃置牌后摸一张
// ════════════════════════════════════════════════════════════

registerDiscardBatchHook((state, general, count) => {
    if (count <= 0) return
    const dl = general.alive ? treasureEffectOf(state, general, DINGLAN) : undefined
    if (!dl) return
    if (general.dinglanTurn === state.turnSerial) return
    general.dinglanTurn = state.turnSerial
    // drawForGeneral 只返回摸到的牌，入手由调用方负责（与弘德等调用点一致）
    const drawnCards = drawForGeneral(state, general, 1)
    general.hand.push(...drawnCards)
    addLog(state, `【${getGeneralName(general)}】【定澜夜明珠】本回合首次弃置牌后摸${drawnCards.length}张牌`)
    noteTongshangSharedEffect(state, general, dl.shared)
})

// ════════════════════════════════════════════════════════════
// 木牛流马：扣置一张手牌，可将宝物移交；扣置的牌随时可取回
// ════════════════════════════════════════════════════════════

/** 扣置在木牛流马下的牌 */
export function muniuUnderCards(general: GeneralInstance): Card[] {
    const t = treasureOf(general)
    return t?.name === MUNIU ? (t.underCards ?? []) : []
}

/** 木牛流马本阶段是否已发动过 */
export function muniuUsedThisPhase(state: GameState, general: GeneralInstance): boolean {
    return general.muniuPhaseKey === currentPhaseKey(state)
}

/**
 * 木牛流马（伪技能 `equip_muniu_liuma`，与丈八蛇矛同一条「装备主动入口」）。
 * 三种用法，按入参分派：
 * - 只给 cardId：扣置到自己的木牛流马下（本阶段限一次）；
 * - 给 cardId + 目标：扣置后把木牛流马连同其下的牌移交给该角色（其宝物栏须为空）；
 * - 什么都不给：把自己木牛流马下的牌全部收回手牌（不限次数）。
 *
 * 同裳（向宠）：自己没有木牛流马时可发动伙伴的；牌本身仍在伙伴装备区，移交时从伙伴的
 * 装备区移走，扣置的牌来自发动者手牌、取回也进发动者手牌。
 */
export function useCaseEquipMuniuLiuma(
    state: GameState,
    general: GeneralInstance,
    data: { cardIds?: string[]; targetIndices?: number[]; targetIndex?: number },
): { error: string } | void {
    // 同裳：自己没有木牛流马时借用伙伴的（partner=true 时牌在伙伴装备区）
    const ownTreasure = treasureOf(general)
    const partner = ownTreasure ? undefined : tongshangPartnerOf(state, general)
    const holder = ownTreasure?.name === MUNIU ? general
        : partner && treasureOf(partner)?.name === MUNIU ? partner : undefined
    const treasure = holder ? treasureOf(holder) : undefined
    if (!treasure || !holder || treasure.name !== MUNIU) return { error: '你没有装备【木牛流马】' }
    const shared = holder !== general
    const name = getGeneralName(general)
    const cardIds = data.cardIds ?? []
    const targetIdx = (data.targetIndices ?? [])[0] ?? data.targetIndex

    // —— 取回：把扣置的牌收回手牌 ——
    if (cardIds.length === 0) {
        const under = treasure.underCards ?? []
        if (under.length === 0) return { error: '【木牛流马】下没有牌' }
        treasure.underCards = []
        general.hand.push(...under)
        addLog(state, `【${name}】取回【木牛流马】下的${under.length}张牌`)
        noteTongshangSharedEffect(state, general, shared)
        return
    }

    if (muniuUsedThisPhase(state, general)) return { error: '本阶段已发动过【木牛流马】' }
    const card = general.hand.find((c) => c.id === cardIds[0])
    if (!card) return { error: '手牌中没有此牌' }
    if (targetIdx !== undefined && targetIdx !== indexOfGeneral(state, general)) {
        const target = state.generals[targetIdx]
        if (!target?.alive) return { error: '目标角色不合法' }
        if (target.equip.treasure) return { error: '该角色的宝物栏已有牌' }
    }

    general.muniuPhaseKey = currentPhaseKey(state)
    general.hand.splice(general.hand.indexOf(card), 1)
    treasure.underCards = [...(treasure.underCards ?? []), card]
    addLog(state, `【${name}】将${cardFullName(card)}扣置于【木牛流马】下`)
    noteTongshangSharedEffect(state, general, shared)

    if (targetIdx === undefined || targetIdx === indexOfGeneral(state, general)) return
    const target = state.generals[targetIdx]
    if (!target) return
    holder.equip.treasure = undefined
    target.equip.treasure = treasure
    addLog(state, `【${name}】将【木牛流马】移至【${getGeneralName(target)}】的装备区`)
}

// ════════════════════════════════════════════════════════════
// 照骨镜：出牌阶段结束时，展示一张基本牌或普通锦囊牌，然后视为使用之
// ════════════════════════════════════════════════════════════

const ZHAOGU_ID = 'zhaogu_mirror'

/** 照骨镜可展示的牌：【闪】/【无懈可击】/【借刀杀人】在当前时机没有意义 */
function zhaoguCandidates(general: GeneralInstance): Card[] {
    return general.hand.filter((c) => {
        if (c.category === CardCategory.BASIC) return c.name !== BasicCardName.DODGE
        if (c.category !== CardCategory.TRICK) return false
        if (c.trickType === TrickType.DELAYED) return false
        return c.name !== TrickCardName.NEGATE && c.name !== TrickCardName.BORROW_SWORD
    })
}

/** 照骨镜：出牌阶段结束时的询问。返回 true 表示已挂起询问（调用方要停下） */
export function maybeZhaoguMirrorEnd(state: GameState, general: GeneralInstance): boolean {
    if (!general.alive) return false
    if (!treasureEffectOf(state, general, ZHAOGU)) return false
    const key = `${state.turnSerial ?? 0}:${state.actionPhaseSerial ?? 0}`
    if (general.zhaoguPhaseKey === key) return false
    if (zhaoguCandidates(general).length === 0) return false
    general.zhaoguPhaseKey = key
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'zhaogu_mirror',
            skillName: '照骨镜',
            description: '出牌阶段结束时：展示一张基本牌或普通锦囊牌，然后视为使用之？',
            options: [
                { action: 'zhaogu_yes', label: '发动：展示一张牌并视为使用' },
                { action: 'decline', label: '不发动' },
            ],
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【照骨镜】（出牌阶段结束时）`)
    return true
}

/** 照骨镜结算完成后回到弃牌阶段 */
function resumeDiscard(state: GameState, general: GeneralInstance): void {
    deps.enterDiscardPhaseOrSkip(state, general)
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ZHAOGU_ID, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') !== 'zhaogu_yes') {
        resumeDiscard(state, general)
        return
    }
    const zg = treasureEffectOf(state, general, ZHAOGU)
    if (zg) noteTongshangSharedEffect(state, general, zg.shared)
    const cands = zhaoguCandidates(general)
    if (cands.length === 0) {
        resumeDiscard(state, general)
        return
    }
    askPickCard(state, general, `${ZHAOGU_ID}_card`, '照骨镜',
        '展示一张基本牌或普通锦囊牌，然后视为使用之', {
            mode: 'discard',
            candidateCardIds: cands.map((c) => c.id),
        })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, `${ZHAOGU_ID}_card`, ((state, general, pending, data) => {
    const cardIds = (data.cardIds as string[] | undefined) ?? (typeof data.cardId === 'string' ? [data.cardId] : [])
    const card = general.hand.find((c) => c.id === cardIds[0])
    if (!card || !zhaoguCandidates(general).some((c) => c.id === card.id)) {
        return { error: '只能展示基本牌或普通锦囊牌' }
    }
    state.pendingResponseQueue.shift()
    // 展示后视为使用之：原牌离手进弃牌堆，另起一张同名同花色的虚拟牌结算
    general.hand.splice(general.hand.indexOf(card), 1)
    enterDiscardPile(state, card)
    addLog(state, `【${getGeneralName(general)}】发动【照骨镜】，展示${cardFullName(card)}并视为使用之`)
    const virtual: Card = { ...card, id: `${card.id}#zhaogu` }
    resolveZhaoguUse(state, general, virtual)
}) as ResponseHandler)

/** 照骨镜的实际结算：基本牌按牌名，锦囊走 executeVirtualTrick（多目标的一次全给） */
function resolveZhaoguUse(state: GameState, general: GeneralInstance, card: Card): void {
    if (card.category === CardCategory.BASIC) {
        if (isSlashName(card.name)) {
            const cands = virtualSlashTargetIndices(state, general)
            if (cands.length === 0) {
                addLog(state, `【${getGeneralName(general)}】【照骨镜】没有合法的【杀】目标`)
                resumeDiscard(state, general)
                return
            }
            askChooseTarget(state, general, `${ZHAOGU_ID}_slash_target`, '照骨镜',
                '选择【杀】的目标', cands, { zhaogu_mirror_nature: card.nature ?? 'normal' })
            return
        }
        if (card.name === BasicCardName.PEACH) {
            recoverHp(state, general, 1)
            addLog(state, `【${getGeneralName(general)}】【照骨镜】视为使用【桃】，回复1点体力`)
        } else if (card.name === BasicCardName.WINE) {
            drinkVirtualWine(state, general)
        }
        resumeDiscard(state, general)
        return
    }
    const trick = card.name as TrickCardName
    const cands = virtualTrickTargetCandidates(state, general, trick, false)
    const singleTarget = cands.length > 0
        && !AOE_VIRTUAL_TRICKS.includes(trick)
        && trick !== TrickCardName.PEACH_GARDEN
        && trick !== TrickCardName.HARVEST
        && trick !== TrickCardName.IRON_CHAIN
        && trick !== TrickCardName.DRAW_TWO
    if (singleTarget) {
        askChooseTarget(state, general, `${ZHAOGU_ID}_trick_target`, '照骨镜',
            `选择【${cardFullName(card)}】的目标`, cands,
            { zhaogu_mirror_trick: trick, zhaogu_mirror_suit: card.suit, zhaogu_mirror_value: card.value })
        return
    }
    let targets: number[] = []
    if (AOE_VIRTUAL_TRICKS.includes(trick)) {
        targets = cands.filter((i) => i !== indexOfGeneral(state, general))
    } else if (trick === TrickCardName.DRAW_TWO) {
        targets = [indexOfGeneral(state, general)]
    } else {
        targets = cands
    }
    executeVirtualTrick(state, general, trick, card.suit, card.value, targets, true)
    resumeDiscard(state, general)
}

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${ZHAOGU_ID}_slash_target`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, ZHAOGU_ID)
    const cands = ctx.candidateIndices ?? []
    const idx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    if (idx === undefined || !cands.includes(idx)) return { error: '请选择一个合法目标' }
    state.pendingResponseQueue.shift()
    const nature = ctx.zhaogu_mirror_nature ?? 'normal'
    const res = useVirtualSlash(state, general, idx, { label: '【照骨镜】', nature })
    if (res && 'error' in res) addLog(state, `【${getGeneralName(general)}】【照骨镜】的【杀】无法使用：${res.error}`)
    resumeDiscard(state, general)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${ZHAOGU_ID}_trick_target`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, ZHAOGU_ID)
    const cands = ctx.candidateIndices ?? []
    const idx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    if (idx === undefined || !cands.includes(idx)) return { error: '请选择一个合法目标' }
    state.pendingResponseQueue.shift()
    const trick = ctx.zhaogu_mirror_trick ?? ('' as TrickCardName)
    const suit = ctx.zhaogu_mirror_suit as Card['suit']
    const value = ctx.zhaogu_mirror_value ?? 1
    executeVirtualTrick(state, general, trick, suit, value, [idx], true)
    resumeDiscard(state, general)
}) as ResponseHandler)
