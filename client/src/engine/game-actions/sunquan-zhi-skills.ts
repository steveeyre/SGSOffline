/**
 * 技能实现：志孙权 / 李婉 / SP陈群 / 势陈群。
 *
 * 与 huanjie/liujinliupei 同构：主动技走技能注册表，触发型技能由
 * index.ts / damage.ts / turn-* 调用本文件导出的 maybe* 函数。
 *
 * 依赖方向：本文件可以 import damage / base / judge，但 damage 不再反向 import 本文件，
 * 需要“伤害时询问”的判定（别君②）与“横置/翻面”的询问（法恩）直接写在触发点里，
 * 确认结算仍注册在本文件，避免形成循环依赖。
 */
import {
    Card, CardSuit, GameState, GeneralInstance, ResponseType, TurnPhase,
} from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { ensureDeck } from '../deck'
import { cardFullName } from '../card-utils'
import { getGeneralName } from '../generals'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler, type SkillHandler } from '../skill-registry'
import { pendingCtx } from '../pending-context'
import { ZHI_CAP, chengfanNoLimit, chengfanRange, currentPhaseKey, getDiscardPileCards, hasSkill, inChengfanRange, indexOfGeneral } from './base'
import {
    askChooseTarget, askSkill, dealDamage, drawForGeneral, lowValueCard, removeCardFromHandOrEquip,
} from './damage'
import { pushPickOwnCardAsk, takePickedCardIds } from './pick-card-ask'
import { registerDamagePreventHook, type DamagePreventCtx } from './damage-prevent-hooks'
import { dispatchCardUse } from './card-play'
import { cardLegalTargets, cardUseInfoOutsideAction } from '../legal-actions'
import { registerRecastHook } from './recast-hooks'
import { registerCardLostHook, enterDiscardPile } from './card-loss-hooks'
export interface SunquanZhiSkillDeps {
    /** 翻面（含法恩 / 酒诗等连带效果），由 index.ts 注入 */
    flipGeneral: (state: GameState, general: GeneralInstance, reason: string) => void
    /** 技能判定；由 index.ts 注入，避免本文件反向引用 judge.ts（会绕回 index） */
    performSkillJudge: (
        state: GameState,
        judgingGeneral: GeneralInstance,
        judgeType: any,
        judgeName: string,
        extra: Record<string, any>,
    ) => boolean
}

let deps: SunquanZhiSkillDeps

export function initSunquanZhiSkills(d: SunquanZhiSkillDeps): void {
    deps = d
}

const draw = (state: GameState, general: GeneralInstance, n: number): number => {
    const drawn = drawForGeneral(state, general, n)
    general.hand.push(...drawn)
    return drawn.length
}

// ═════════════════════════════════════════════════════════════
// 志孙权 · 承帆 / 镇舷
// ═════════════════════════════════════════════════════════════

/** 承帆 / 镇舷的点数区间与不计次数判定已下沉到 base.ts：出杀次数与 AI 报价共用一份 */
export { ZHI_CAP, chengfanRange, inChengfanRange, chengfanNoLimit }

/** 游戏开始时获得 2 个“志”（锁定技部分） */
export function initChengfanMarksState(state: GameState): void {
    for (const general of state.generals) {
        if (!general.alive || !hasSkill(general, 'sunquan_zhi_chengfan')) continue
        if ((general.zhiMarks ?? 0) > 0) continue
        general.zhiMarks = Math.min(ZHI_CAP, 2)
        addLog(state, `【${getGeneralName(general)}】【承帆】获得2个“志”`)
    }
}

/**
 * 镇舷：出牌阶段开始时记录 X（= 此刻的“志”数），并清空本阶段的重铸记录。
 * X 是本阶段的固定上限，阶段中途“志”的变化不再改变上限。
 */
export function resetZhenxianPhase(state: GameState, general: GeneralInstance): void {
    general.chengfanStartZhi = general.zhiMarks ?? 0
    general.chengfanRecastPhase = currentPhaseKey(state)
    general.chengfanRecastValues = []
    general.chengfanRecastCount = 0
    general.chengfanLastRecastValue = undefined
}

/** 镇舷：出牌阶段结束只清理阶段快照，不再因未用次数扣除“志” */
export function applyZhenxianPhaseEnd(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, 'sunquan_zhi_zhenxian')) return
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) return
    general.chengfanStartZhi = undefined
}

/**
 * 摸牌阶段（锁定）：改为从牌堆或弃牌堆获得 X 张点数为 6 至 5+X 的牌。
 * 弃牌堆是公开信息，先取；不足的部分按牌堆顺序检索（只移出匹配的牌，不改变其余牌序）。
 */
export function resolveChengfanDrawPhase(state: GameState, general: GeneralInstance): boolean {
    if (!hasSkill(general, 'sunquan_zhi_chengfan')) return false
    const name = getGeneralName(general)
    const range = chengfanRange(general)
    const want = general.zhiMarks ?? 0
    if (!range || want <= 0) {
        addLog(state, `【${name}】【承帆】没有“志”，摸牌阶段不获得牌`)
        return true
    }
    const picked: Card[] = []
    for (const c of getDiscardPileCards(state)) {
        if (picked.length >= want) break
        if (c.value < range.min || c.value > range.max) continue
        const idx = state.discard.findIndex(x => x.id === c.id)
        if (idx >= 0) picked.push(state.discard.splice(idx, 1)[0])
    }
    while (picked.length < want) {
        const idx = state.deck.findIndex(c => c.value >= range.min && c.value <= range.max)
        if (idx < 0) break
        picked.push(state.deck.splice(idx, 1)[0])
    }
    general.hand.push(...picked)
    addLog(state, `【${name}】【承帆】从牌堆/弃牌堆获得${picked.length}张点数为${range.min}至${range.max}的牌`)
    return true
}

/**
 * 镇舷：任意来源“重铸一张牌”后的统一处理。
 * 以当前阶段为记录窗口：同点数获得“志”，与上一张点数相差 1 可失去“志”并使用该牌。
 */
export function noteZhenxianRecast(state: GameState, general: GeneralInstance, card: Card): void {
    if (!general.alive || !hasSkill(general, 'sunquan_zhi_zhenxian')) return
    const phase = currentPhaseKey(state)
    if (general.chengfanRecastPhase !== phase) {
        if (state.turnPhase === TurnPhase.ACTION && state.activeGeneralIndex === indexOfGeneral(state, general)) {
            resetZhenxianPhase(state, general)
        } else {
            general.chengfanRecastPhase = phase
            general.chengfanRecastValues = []
            general.chengfanLastRecastValue = undefined
        }
    }
    const prevValues = [...(general.chengfanRecastValues ?? [])]
    const prevValue = general.chengfanLastRecastValue
    const value = card.value
    general.chengfanRecastValues = [...prevValues, value]
    general.chengfanLastRecastValue = value

    const same = prevValues.includes(value)
    if (same) {
        const before = general.zhiMarks ?? 0
        general.zhiMarks = Math.min(ZHI_CAP, before + 1)
        if ((general.zhiMarks ?? 0) > before) {
            addLog(state, `【${getGeneralName(general)}】【镇舷】${cardFullName(card)}点数${value}与本阶段重铸过的牌相同，获得1个“志”（共${general.zhiMarks}个）`)
        } else {
            addLog(state, `【${getGeneralName(general)}】【镇舷】${cardFullName(card)}点数${value}与本阶段重铸过的牌相同，但“志”已达上限`)
        }
    }
    const adjacent = prevValue !== undefined && Math.abs(prevValue - value) === 1
    if (!adjacent) return
    addLog(state, `【${getGeneralName(general)}】【镇舷】重铸${cardFullName(card)}：点数${value}与本阶段上一张重铸牌${prevValue}相邻`)

    // 只有此刻能合法使用的牌才询问是否失去“志”使用；
    // 【闪】【无懈可击】这类只能响应的牌、以及满血【桃】/已饮过【酒】等不可用牌不询问。
    if ((general.zhiMarks ?? 0) <= 0 || !state.discard.includes(card)) return
    const previewUsable = (() => {
        general.hand.push(card)
        card.noRange = true
        card.noAttackLimit = true
        const info = cardUseInfoOutsideAction(state, general, card)
        const hi = general.hand.lastIndexOf(card)
        if (hi >= 0) general.hand.splice(hi, 1)
        delete card.noRange
        delete card.noAttackLimit
        return info.usable
    })()
    if (!previewUsable) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'sunquan_zhi_zhenxian_use',
            skillName: '镇舷',
            description: `是否失去1个“志”，使用刚重铸的${cardFullName(card)}（无距离和次数限制）？`,
            options: [
                { action: 'confirm', label: '失去1个“志”并使用' },
                { action: 'decline', label: '不发动' },
            ],
            sunquan_zhi_zhenxian_cardId: card.id,
        },
    })
}

/** 镇舷：出牌阶段限 X 次的重铸；同点数重复获得“志”，与上次重铸点数相邻可失去1志并使用此牌 */
registerRecastHook((state, general, card) => noteZhenxianRecast(state, general, card))

const runZhenxianRecast: SkillHandler = (state, general, data) => {
    if (!hasSkill(general, 'sunquan_zhi_zhenxian')) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) {
        return { error: '只能在你的出牌阶段发动' }
    }
    const phase = currentPhaseKey(state)
    if (general.chengfanRecastPhase !== phase) {
        // 兜底：没经过 beginActionPhase 的直接调用也按此刻的“志”数快照
        resetZhenxianPhase(state, general)
    }
    const limit = general.chengfanStartZhi ?? 0
    if (limit <= 0) return { error: '没有“志”，不能重铸' }
    if ((general.chengfanRecastCount ?? 0) >= limit) return { error: `本阶段最多发动${limit}次` }
    const cardId = (data.cardIds ?? [])[0]
    const card = cardId ? general.hand.find(c => c.id === cardId) : undefined
    if (!card) return { error: '请选择一张手牌' }
    const removed = removeCardFromHandOrEquip(state, general, card.id)
    if ('error' in removed) return removed
    general.chengfanRecastCount = (general.chengfanRecastCount ?? 0) + 1
    const got = draw(state, general, 1)
    addLog(state, `【${getGeneralName(general)}】【镇舷】重铸${cardFullName(card)}，摸${got}张牌`)
    noteZhenxianRecast(state, general, card)
    return
}

/** 镇舷：取回刚重铸的牌并尝试使用（无距离与次数限制） */
const ZHENXIAN_TARGET = 'sunquan_zhi_zhenxian_target'

function abandonZhenxianCard(state: GameState, general: GeneralInstance, card: Card): void {
    const hi = general.hand.indexOf(card)
    if (hi >= 0) general.hand.splice(hi, 1)
    if (!state.discard.includes(card)) enterDiscardPile(state, card)
    delete card.noRange
    delete card.noAttackLimit
    addLog(state, `【${getGeneralName(general)}】【镇舷】未能使用${cardFullName(card)}，置入弃牌堆`)
}

function useZhenxianRecastCard(state: GameState, general: GeneralInstance, cardId: string): void {
    const discardIdx = state.discard.findIndex(c => c.id === cardId)
    if (discardIdx < 0) return
    const [card] = state.discard.splice(discardIdx, 1)
    general.hand.push(card)
    card.noRange = true
    card.noAttackLimit = true
    // 需要目标的牌（【杀】/单体锦囊等）交由玩家选择目标（AI 由 respondChooseTarget 代选），
    // 不再按座位顺序默认挑第一个能用的目标；无目标牌直接使用（装备/群体锦囊等）。
    const candidates = cardLegalTargets(state, general, card)
    if (candidates.length > 0) {
        askChooseTarget(state, general, ZHENXIAN_TARGET, '镇舷',
            `选择${cardFullName(card)}的目标（无距离和次数限制）`, candidates,
            { sunquan_zhi_zhenxian_cardId: card.id })
        return
    }
    const idx = general.hand.indexOf(card)
    const outcome = dispatchCardUse(state, general, card, idx, [])
    if (outcome && 'error' in outcome) {
        abandonZhenxianCard(state, general, card)
        return
    }
    addLog(state, `【${getGeneralName(general)}】【镇舷】失去1个“志”，使用${cardFullName(card)}（无距离和次数限制）`)
}

registerSkillHandler('sunquan_zhi_zhenxian', runZhenxianRecast)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ZHENXIAN_TARGET, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const cands = (ctx.candidateIndices as number[] | undefined) ?? []
    const idx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    if (idx === undefined || !cands.includes(idx)) return { error: '请选择合法目标' }
    const target = state.generals[idx]
    const cardId = String(ctx.sunquan_zhi_zhenxian_cardId ?? '')
    const cardIdx = general.hand.findIndex(c => c.id === cardId)
    if (!target || cardIdx < 0) return
    state.pendingResponseQueue.shift()
    const card = general.hand[cardIdx]
    const outcome = dispatchCardUse(state, general, card, cardIdx, [target])
    if (outcome && 'error' in outcome) {
        abandonZhenxianCard(state, general, card)
        return
    }
    addLog(state, `【${getGeneralName(general)}】【镇舷】失去1个“志”，使用${cardFullName(card)}（无距离和次数限制）`)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'sunquan_zhi_zhenxian_use', ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (data.action === 'decline') return
    const ctx = pendingCtx(pending)
    if (!general.alive || (general.zhiMarks ?? 0) <= 0) return
    general.zhiMarks = Math.max(0, (general.zhiMarks ?? 0) - 1)
    useZhenxianRecastCard(state, general, String(ctx.sunquan_zhi_zhenxian_cardId ?? ''))
}) as ResponseHandler)

// ═════════════════════════════════════════════════════════════
// 李婉 · 联对 / 别君
// ═════════════════════════════════════════════════════════════

/**
 * 联对：使用牌时按“上一张牌的使用者”双向触发。
 * - 李婉自己用牌：上一张不是自己 → 李婉可令其摸两张；
 * - 其他角色用牌：上一张是李婉 → 该角色可令李婉摸两张。
 */
export function maybeLiwanLiandui(
    state: GameState,
    user: GeneralInstance,
    prevUserIndex: number | undefined,
): void {
    if (prevUserIndex === undefined) return
    const userIdx = indexOfGeneral(state, user)
    const prev = state.generals[prevUserIndex]
    if (!prev?.alive) return
    if (hasSkill(user, 'liwan_liandui') && prevUserIndex !== userIdx) {
        askSkill(state, user, 'liwan_liandui', '联对',
            `令上一张牌的使用者【${getGeneralName(prev)}】摸两张牌`,
            { liwan_liandui_targetIndex: prevUserIndex })
        addLog(state, `【${getGeneralName(user)}】可发动【联对】`)
        return
    }
    if (prevUserIndex !== userIdx && hasSkill(prev, 'liwan_liandui')) {
        askSkill(state, user, 'liwan_liandui', '联对',
            `令【${getGeneralName(prev)}】摸两张牌`,
            { liwan_liandui_targetIndex: prevUserIndex })
        addLog(state, `【${getGeneralName(user)}】可发动【联对】`)
    }
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'liwan_liandui', ((state, _general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (data.action === 'decline') return
    const target = state.generals[pendingCtx(pending).liwan_liandui_targetIndex ?? -1]
    if (!target?.alive) return
    const got = draw(state, target, 2)
    addLog(state, `【联对】：【${getGeneralName(target)}】摸${got}张牌`)
}) as ResponseHandler)

/**
 * 别君①：其他角色的出牌阶段限一次，其可以交给李婉一张手牌。
 * 由出牌阶段入口调用；阶段键记在李婉身上，按“阶段 + 交牌者”去重。
 */
export function maybeLiwanBiejunGive(state: GameState, active: GeneralInstance): void {
    if (!active.alive || active.hand.length === 0) return
    const holder = state.generals.find(g => g.alive && g !== active && hasSkill(g, 'liwan_biejun'))
    if (!holder) return
    const key = `${currentPhaseKey(state)}:${indexOfGeneral(state, active)}`
    if ((holder.biejunPhaseKeys ?? []).includes(key)) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, active),
        context: {
            skillId: 'liwan_biejun', skillName: '别君',
            description: `交给【${getGeneralName(holder)}】一张手牌`,
            liwan_biejun_ownerIndex: indexOfGeneral(state, holder),
        },
    })
    addLog(state, `【${getGeneralName(holder)}】【别君】：【${getGeneralName(active)}】可交给其一张手牌`)
}

/**
 * 别君②：手牌中没有本回合以此法获得的牌时，可翻面防止此伤害。
 * 原本内联在 `damage.ts` 的「天香之后、帷幕之前」，搬来后挂在 `biejun` stage，与原位置一一对应。
 */
registerDamagePreventHook('biejun', 10, (ctx: DamagePreventCtx) => {
    const { state, attacker, target, amount, damageCardId, opts, resume } = ctx
    if (opts?.skipBiejun || amount <= 0 || !target.alive) return false
    if (!hasSkill(target, 'liwan_biejun') || target.biejunPreventTurn === state.turnSerial) return false
    if (target.biejunGivenTurn === state.turnSerial
        && target.hand.some(c => (target.biejunGivenIds ?? []).includes(c.id))) return false
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(target),
        context: {
            skillId: 'liwan_biejun', skillName: '别君',
            description: `翻面，防止此${amount}点伤害`,
            liwan_biejun_prevent: true,
            liwan_biejun_amount: amount,
            liwan_biejun_attackerIndex: attacker ? state.generals.indexOf(attacker) : -1,
            liwan_biejun_cardId: damageCardId,
            liwan_biejun_resumeOpts: resume({ skipBiejun: true }),
        },
    })
    return true // 中断伤害，等待响应
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'liwan_biejun', ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    // 别君②：翻面防止伤害
    if (ctx.liwan_biejun_prevent) {
        state.pendingResponseQueue.shift()
        if (data.action === 'decline') {
            const attacker = state.generals[ctx.liwan_biejun_attackerIndex ?? -1]
            dealDamage(state, attacker?.alive ? attacker : null, general,
                (ctx.liwan_biejun_amount as number) ?? 1, ctx.liwan_biejun_cardId, ctx.liwan_biejun_resumeOpts)
            return
        }
        general.biejunPreventTurn = state.turnSerial
        deps.flipGeneral(state, general, '别君')
        addLog(state, `【${getGeneralName(general)}】【别君】翻面，防止此伤害`)
        return
    }
    state.pendingResponseQueue.shift()
    if (data.action === 'decline') return
    const holder = state.generals[ctx.liwan_biejun_ownerIndex ?? -1]
    if (!holder?.alive) return
    // 「交给其一张手牌」：交哪张由出牌人自己挑（原来按价值代挑）
    if (!pushPickOwnCardAsk(state, general, {
        skillId: 'liwan_biejun_give',
        skillName: '别君',
        description: `【别君】选择一张手牌交给【${getGeneralName(holder)}】`,
        allowEquip: false,
        extraContext: { liwan_biejun_ownerIndex: ctx.liwan_biejun_ownerIndex },
    })) {
        addLog(state, `【${getGeneralName(general)}】【别君】没有手牌可交给【${getGeneralName(holder)}】`)
    }
}) as ResponseHandler)

// 别君①：交牌落地（连「以此法获得的牌」记账一起放这里，别再让引擎替他挑牌）
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'liwan_biejun_give', ((state, general, pending, data) => {
    const picked = takePickedCardIds(general, pending, data, false)
    if ('error' in picked) return picked
    const holder = state.generals[pendingCtx(pending).liwan_biejun_ownerIndex ?? -1]
    if (!holder?.alive) return
    state.pendingResponseQueue.shift()
    const idx = general.hand.findIndex((c) => c.id === picked.ids[0])
    if (idx < 0) return { error: '手牌中没有此牌' }
    const [card] = general.hand.splice(idx, 1)
    holder.hand.push(card)
    // 记录“以此法获得的牌”：别君②要求手牌中没有这些牌才能发动（换回合即清空）
    const turn = state.turnSerial ?? 0
    if (holder.biejunGivenTurn !== turn) {
        holder.biejunGivenTurn = turn
        holder.biejunGivenIds = []
    }
    holder.biejunGivenIds = [...(holder.biejunGivenIds ?? []), card.id]
    holder.biejunPhaseKeys = [...(holder.biejunPhaseKeys ?? []),
        `${currentPhaseKey(state)}:${indexOfGeneral(state, general)}`]
    addLog(state, `【${getGeneralName(general)}】【别君】将${cardFullName(card)}交给【${getGeneralName(holder)}】`)
}) as ResponseHandler)

// ═════════════════════════════════════════════════════════════
// SP陈群 · 定品 / 法恩
// ═════════════════════════════════════════════════════════════

/** 定品（SP陈群）：弃一张手牌（类别本回合未使用/弃置过），令一名已受伤角色判定 */
const runChenqunSpDingpin: SkillHandler = (state, general, data) => {
    if (!hasSkill(general, 'chenqun_sp_dingpin')) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) {
        return { error: '只能在你的出牌阶段发动' }
    }
    const turn = state.turnSerial ?? 0
    if (general.dingpinSpTurn !== turn) {
        general.dingpinSpTurn = turn
        general.dingpinSpCategories = []
        general.dingpinSpBlocked = []
    }
    if (general.dingpinSpLostTurn !== turn) {
        general.dingpinSpLostTurn = turn
        general.dingpinSpLostCategories = []
    }
    const cardId = (data.cardIds ?? [])[0]
    const card = cardId ? general.hand.find(c => c.id === cardId) : undefined
    if (!card) return { error: '请选择一张手牌' }
    const dpBannedCategories = new Set<string>([
        ...(general.dingpinSpCategories ?? []),
        ...(general.usedCardCategories ?? []),
        ...(general.dingpinSpLostCategories ?? []),
    ])
    if (dpBannedCategories.has(card.category)) {
        return { error: '本回合已使用或弃置过该类别的牌' }
    }
    const targetIdx = (data.targetIndices ?? [])[0]
    const target = targetIdx !== undefined ? state.generals[targetIdx] : undefined
    if (!target?.alive) return { error: '请选择一名已受伤的角色' }
    if (target.hp >= target.maxHp) return { error: '只能选择已受伤的角色' }
    if ((general.dingpinSpBlocked ?? []).includes(targetIdx)) {
        return { error: `本回合不能再对【${getGeneralName(target)}】发动【定品】` }
    }
    const removed = removeCardFromHandOrEquip(state, general, card.id)
    if ('error' in removed) return removed
    general.dingpinSpCategories = [...(general.dingpinSpCategories ?? []), card.category]
    addLog(state, `【${getGeneralName(general)}】【定品】弃置${cardFullName(card)}，令【${getGeneralName(target)}】判定`)
    if (!ensureDeck(state)) return
    deps.performSkillJudge(state, target, 'dingpin_sp', '定品', {
        dingpinSpOwnerIndex: indexOfGeneral(state, general),
        dingpinSpTargetIndex: targetIdx,
    })
    return
}

registerSkillHandler('chenqun_sp_dingpin', runChenqunSpDingpin)

// 定品素材限制：本回合因弃置进入弃牌堆的牌类别也算「已弃置过的类型」（装备牌含装备类别）
registerCardLostHook((state, owner, cards) => {
    if (!owner?.alive || !hasSkill(owner, 'chenqun_sp_dingpin') || cards.length === 0) return
    const turn = state.turnSerial ?? 0
    if (owner.dingpinSpLostTurn !== turn) {
        owner.dingpinSpLostTurn = turn
        owner.dingpinSpLostCategories = []
    }
    const cats = new Set<string>([
        ...(owner.dingpinSpLostCategories ?? []),
        ...cards.map(c => String(c.category)),
    ])
    owner.dingpinSpLostCategories = [...cats]
})

/** 法恩（SP陈群）：任意角色翻面或横置后，可令其摸一张牌 */
export function triggerChenqunSpFaen(state: GameState, target: GeneralInstance): void {
    if (!target.alive) return
    for (const owner of state.generals) {
        if (!owner.alive || !hasSkill(owner, 'chenqun_sp_faen')) continue
        askSkill(state, owner, 'chenqun_sp_faen', '法恩',
            `令【${getGeneralName(target)}】摸一张牌`,
            { chenqun_faen_spTargetIndex: indexOfGeneral(state, target) })
        addLog(state, `【${getGeneralName(owner)}】可发动【法恩】`)
    }
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'chenqun_sp_faen', ((state, _general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (data.action === 'decline') return
    const target = state.generals[pendingCtx(pending).chenqun_faen_spTargetIndex ?? -1]
    if (!target?.alive) return
    const got = draw(state, target, 1)
    addLog(state, `【法恩】：【${getGeneralName(target)}】摸${got}张牌`)
}) as ResponseHandler)

// ═════════════════════════════════════════════════════════════
// 势陈群 · 定品 / 法恩
// ═════════════════════════════════════════════════════════════

/**
 * 定品（势陈群）：每轮限一次，每回合结束时令本回合失去牌最多的一名角色摸两张牌。
 * 失去牌数由 noteCardLoss（base.ts）在各失去牌路径累加。
 */
export function maybeChenqunShiDingpinTurnEnd(state: GameState, _ending: GeneralInstance): void {
    const holder = state.generals.find(g => g.alive && hasSkill(g, 'chenqun_shi_dingpin'))
    if (!holder) return
    // 每轮限一次按 roundSerial（每名存活角色各行动一次记一轮），不是大回合编号
    const round = state.roundSerial ?? 0
    if (holder.dingpinShiRound === round) return
    const turn = state.turnSerial ?? 0
    const counts = state.generals.map((g, i) => ({
        i,
        n: g.alive && g.cardLossTurn === turn ? (g.cardLossCount ?? 0) : 0,
    }))
    const max = Math.max(0, ...counts.map(c => c.n))
    if (max <= 0) return
    const candidates = counts.filter(c => c.n === max).map(c => c.i)
    askChooseTarget(state, holder, 'chenqun_shi_dingpin', '定品',
        `令本回合失去牌最多（${max}张）的一名角色摸两张牌`, candidates,
        {})
    addLog(state, `【${getGeneralName(holder)}】可发动【定品】`)
}

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'chenqun_shi_dingpin', ((state, general, _pending, data) => {
    state.pendingResponseQueue.shift()
    const idx = (data.targetIndices ?? [])[0]
    const target = idx !== undefined ? state.generals[idx] : undefined
    if (!target?.alive) return
    // 每轮限一次按 roundSerial（每名存活角色各行动一次记一轮），不是大回合编号
    const round = state.roundSerial ?? 0
    if (general.dingpinShiRound === round) return
    general.dingpinShiRound = round
    const got = draw(state, target, 2)
    addLog(state, `【${getGeneralName(general)}】【定品】令【${getGeneralName(target)}】摸${got}张牌`)
}) as ResponseHandler)

/** 法恩（势陈群）：上一张牌的使用者为势陈群时，可令使用者摸一张或弃置一张 */
export function maybeChenqunShiFaen(
    state: GameState,
    user: GeneralInstance,
    prevUserIndex: number | undefined,
): void {
    const holder = state.generals.find(g => g.alive && hasSkill(g, 'chenqun_shi_faen'))
    if (!holder) return
    const holderIdx = indexOfGeneral(state, holder)
    if (prevUserIndex !== holderIdx) return
    const turn = state.turnSerial ?? 0
    if (holder.faenShiTurn !== turn) {
        holder.faenShiTurn = turn
        holder.faenShiUses = 0
    }
    if ((holder.faenShiUses ?? 0) >= 2) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: holderIdx,
        context: {
            skillId: 'chenqun_shi_faen', skillName: '法恩',
            description: `令【${getGeneralName(user)}】摸一张牌或弃置一张牌`,
            options: [
                { action: 'draw', label: '令其摸一张牌' },
                { action: 'discard', label: '令其弃置一张牌' },
                { action: 'decline', label: '不发动' },
            ],
            chenqun_shi_faen_shiUserIndex: indexOfGeneral(state, user),
        },
    })
    addLog(state, `【${getGeneralName(holder)}】可发动【法恩】`)
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'chenqun_shi_faen', ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (data.action === 'decline') return
    const user = state.generals[pendingCtx(pending).chenqun_shi_faen_shiUserIndex ?? -1]
    if (!user?.alive) return
    const mode = data.action === 'discard' ? 'discard' : 'draw'
    if (mode === 'draw') {
        const got = draw(state, user, 1)
        addLog(state, `【${getGeneralName(general)}】【法恩】：【${getGeneralName(user)}】摸${got}张牌`)
    } else if (!pushPickOwnCardAsk(state, user, {
        // 法恩是「令其弃置一张牌」：弃哪张由该角色自己挑
        skillId: 'chenqun_shi_faen_discard',
        skillName: '法恩',
        description: `【${getGeneralName(general)}】【法恩】：选择一张牌弃置（手牌或装备区）`,
    })) {
        addLog(state, `【${getGeneralName(general)}】【法恩】：【${getGeneralName(user)}】没有牌可弃`)
    }
    general.faenShiUses = (general.faenShiUses ?? 0) + 1
    // 本回合下一张牌被使用时，使用者额外执行另一项
    general.faenShiExtra = mode === 'draw' ? 'discard' : 'draw'
    general.faenShiTurn = state.turnSerial
}) as ResponseHandler)

/** 法恩（势陈群）的后续项：本回合下一张牌被使用时，由势陈群令使用者额外执行另一项 */
export function applyChenqunShiFaenExtra(state: GameState, user: GeneralInstance): void {
    const holder = state.generals.find(g => g.alive && hasSkill(g, 'chenqun_shi_faen'))
    if (!holder || !holder.faenShiExtra) return
    if (holder.faenShiTurn !== state.turnSerial) {
        holder.faenShiExtra = undefined
        return
    }
    const mode = holder.faenShiExtra
    holder.faenShiExtra = undefined
    if (mode === 'draw') {
        const got = draw(state, user, 1)
        addLog(state, `【${getGeneralName(holder)}】【法恩】追加：令【${getGeneralName(user)}】摸${got}张牌`)
        return
    }
    // 「令其弃置一张牌」：弃哪张由该角色自己挑（追加项与主动项同一口径）
    pushPickOwnCardAsk(state, user, {
        skillId: 'chenqun_shi_faen_extra_discard',
        skillName: '法恩',
        description: `【${getGeneralName(holder)}】【法恩】追加：选择一张牌弃置（手牌或装备区）`,
    })
}

/** 法恩②（弃置那一项）的落地：牌由被指定的角色自己点 */
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'chenqun_shi_faen_discard', ((state, general, pending, data) => {
    const picked = takePickedCardIds(general, pending, data)
    if ('error' in picked) return picked
    state.pendingResponseQueue.shift()
    const removed = removeCardFromHandOrEquip(state, general, picked.ids[0])
    if ('error' in removed) return removed
    addLog(state, `【${getGeneralName(general)}】【法恩】弃置${cardFullName(removed)}`)
}) as ResponseHandler)

/** 法恩追加项的弃牌落地（同上，牌由使用者自己点） */
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'chenqun_shi_faen_extra_discard', ((state, general, pending, data) => {
    const picked = takePickedCardIds(general, pending, data)
    if ('error' in picked) return picked
    state.pendingResponseQueue.shift()
    const removed = removeCardFromHandOrEquip(state, general, picked.ids[0])
    if ('error' in removed) return removed
    addLog(state, `【${getGeneralName(general)}】【法恩】追加：弃置${cardFullName(removed)}`)
}) as ResponseHandler)
