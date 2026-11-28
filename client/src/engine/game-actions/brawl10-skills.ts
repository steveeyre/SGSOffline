/**
 * 技能实现：志孙权 / 李婉 / SP陈群 / 势陈群（乱斗池新增，2026-11-28）。
 *
 * 与 brawl2/brawl3 同构：主动技走技能注册表，触发型技能由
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
import { currentPhaseKey, hasSkill, indexOfGeneral } from './base'
import {
    askChooseTarget, askSkill, dealDamage, drawForGeneral, lowValueCard, removeCardFromHandOrEquip,
} from './damage'

export interface Brawl10SkillDeps {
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

let deps: Brawl10SkillDeps

export function initBrawl10Skills(d: Brawl10SkillDeps): void {
    deps = d
}

const ctxOf = (pending: unknown): Record<string, any> =>
    (pending as { context: Record<string, any> }).context

const draw = (state: GameState, general: GeneralInstance, n: number): number => {
    const drawn = drawForGeneral(state, general, n)
    general.hand.push(...drawn)
    return drawn.length
}

// ═════════════════════════════════════════════════════════════
// 志孙权 · 承帆
// ═════════════════════════════════════════════════════════════

/** 承帆点数区间：6 至 5+X（X 为“志”的数量）；“志”为 0 时没有区间 */
export function chengfanRange(general: GeneralInstance): { min: number; max: number } | undefined {
    const x = general.zhiMarks ?? 0
    if (x <= 0) return undefined
    return { min: 6, max: 5 + x }
}

export function inChengfanRange(general: GeneralInstance, card: Card): boolean {
    const range = chengfanRange(general)
    return !!range && card.value >= range.min && card.value <= range.max
}

/** 镇舷：“点数不为承帆区间”的牌无次数限制且不计入次数 */
export function chengfanNoLimit(general: GeneralInstance, card: Card): boolean {
    if (!hasSkill(general, 'sunquan_zhi_zhenxian')) return false
    if (card.value <= 0) return false
    return !inChengfanRange(general, card)
}

/** 游戏开始时获得 2 个“志”（锁定技部分） */
export function initChengfanMarks(state: GameState): void {
    for (const general of state.generals) {
        if (!general.alive || !hasSkill(general, 'sunquan_zhi_chengfan')) continue
        if ((general.zhiMarks ?? 0) > 0) continue
        general.zhiMarks = 2
        addLog(state, `【${getGeneralName(general)}】【承帆】获得2个“志”`)
    }
}

/** 准备阶段：可移除任意张“志”，摸等量牌 */
export function maybeChengfanPrep(state: GameState, general: GeneralInstance): boolean {
    if (!general.alive || !hasSkill(general, 'sunquan_zhi_chengfan')) return false
    const marks = general.zhiMarks ?? 0
    if (marks <= 0) return false
    const options = Array.from({ length: marks }, (_, i) => ({
        action: String(i + 1),
        label: `移除${i + 1}个“志”，摸${i + 1}张牌`,
    }))
    askSkill(state, general, 'sunquan_zhi_chengfan_start', '承帆',
        `移除任意张“志”，摸等量牌（当前${marks}个）`, { options, chengfanPrepMax: marks })
    addLog(state, `【${getGeneralName(general)}】可发动【承帆】移除“志”摸牌`)
    return true
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'sunquan_zhi_chengfan_start', ((state, general, _pending, data) => {
    state.pendingResponseQueue.shift()
    if (data.action === 'decline') return
    const n = Math.max(0, Math.min(Number(data.action) || 0, general.zhiMarks ?? 0))
    if (n <= 0) return
    general.zhiMarks = (general.zhiMarks ?? 0) - n
    const got = draw(state, general, n)
    addLog(state, `【${getGeneralName(general)}】【承帆】移除${n}个“志”，摸${got}张牌（剩余${general.zhiMarks}个）`)
}) as ResponseHandler)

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
    for (const pile of [state.discard, state.deck]) {
        while (picked.length < want) {
            const idx = pile.findIndex(c => c.value >= range.min && c.value <= range.max)
            if (idx < 0) break
            picked.push(pile.splice(idx, 1)[0])
        }
    }
    general.hand.push(...picked)
    addLog(state, `【${name}】【承帆】从牌堆/弃牌堆获得${picked.length}张点数为${range.min}至${range.max}的牌`)
    return true
}

/** 镇舷：出牌阶段限 X 次的重铸（不能与本次阶段已重铸的点数重复） */
const runZhenxianRecast: SkillHandler = (state, general, data) => {
    if (!hasSkill(general, 'sunquan_zhi_zhenxian')) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) {
        return { error: '只能在你的出牌阶段发动' }
    }
    const turn = state.turnSerial ?? 0
    const phase = currentPhaseKey(state)
    if (general.chengfanRecastPhase !== phase) {
        general.chengfanRecastPhase = phase
        general.chengfanRecastValues = []
        general.chengfanRecastCount = 0
    }
    const limit = general.zhiMarks ?? 0
    if (limit <= 0) return { error: '没有“志”，不能重铸' }
    if ((general.chengfanRecastCount ?? 0) >= limit) return { error: `本阶段最多发动${limit}次` }
    const cardId = (data.cardIds ?? [])[0]
    const card = cardId ? general.hand.find(c => c.id === cardId) : undefined
    if (!card) return { error: '请选择一张手牌' }
    if ((general.chengfanRecastValues ?? []).includes(card.value)) {
        return { error: `本阶段已重铸过点数为${card.value}的牌` }
    }
    const removed = removeCardFromHandOrEquip(state, general, card.id)
    if ('error' in removed) return removed
    general.chengfanRecastValues = [...(general.chengfanRecastValues ?? []), card.value]
    general.chengfanRecastCount = (general.chengfanRecastCount ?? 0) + 1
    const got = draw(state, general, 1)
    // 与本回合上次重铸的点数相邻 → 获得1个“志”（不超过9）
    const prevValue = general.chengfanLastRecastTurn === turn ? general.chengfanLastRecastValue : undefined
    let gained = false
    if (prevValue !== undefined && Math.abs(prevValue - card.value) === 1 && (general.zhiMarks ?? 0) < 9) {
        general.zhiMarks = (general.zhiMarks ?? 0) + 1
        gained = true
    }
    general.chengfanLastRecastValue = card.value
    general.chengfanLastRecastTurn = turn
    addLog(state, `【${getGeneralName(general)}】【镇舷】重铸${cardFullName(card)}，摸${got}张牌`
        + (gained ? `；与上次重铸点数相邻，获得1个“志”（共${general.zhiMarks}个）` : ''))
    return
}

registerSkillHandler('sunquan_zhi_zhenxian', runZhenxianRecast)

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
            { lianduiTargetIndex: prevUserIndex })
        addLog(state, `【${getGeneralName(user)}】可发动【联对】`)
        return
    }
    if (prevUserIndex !== userIdx && hasSkill(prev, 'liwan_liandui')) {
        askSkill(state, user, 'liwan_liandui', '联对',
            `令【${getGeneralName(prev)}】摸两张牌`,
            { lianduiTargetIndex: prevUserIndex })
        addLog(state, `【${getGeneralName(user)}】可发动【联对】`)
    }
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'liwan_liandui', ((state, _general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (data.action === 'decline') return
    const target = state.generals[ctxOf(pending).lianduiTargetIndex ?? -1]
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
            biejunOwnerIndex: indexOfGeneral(state, holder),
            biejunGive: true,
        },
    })
    addLog(state, `【${getGeneralName(holder)}】【别君】：【${getGeneralName(active)}】可交给其一张手牌`)
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'liwan_biejun', ((state, general, pending, data) => {
    const ctx = ctxOf(pending)
    // 别君②：翻面防止伤害
    if (ctx.biejunPrevent) {
        state.pendingResponseQueue.shift()
        if (data.action === 'decline') {
            const attacker = state.generals[ctx.biejunAttackerIndex ?? -1]
            dealDamage(state, attacker?.alive ? attacker : null, general,
                (ctx.biejunAmount as number) ?? 1, ctx.biejunCardId, ctx.biejunResumeOpts)
            return
        }
        general.biejunPreventTurn = state.turnSerial
        deps.flipGeneral(state, general, '别君')
        addLog(state, `【${getGeneralName(general)}】【别君】翻面，防止此伤害`)
        return
    }
    state.pendingResponseQueue.shift()
    if (data.action === 'decline') return
    const holder = state.generals[ctx.biejunOwnerIndex ?? -1]
    const card = lowValueCard(general)
    if (!holder?.alive || !card) return
    const idx = general.hand.findIndex(c => c.id === card.id)
    if (idx < 0) return
    general.hand.splice(idx, 1)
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
    const cardId = (data.cardIds ?? [])[0]
    const card = cardId ? general.hand.find(c => c.id === cardId) : undefined
    if (!card) return { error: '请选择一张手牌' }
    if ((general.dingpinSpCategories ?? []).includes(card.category)) {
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

/** 法恩（SP陈群）：任意角色翻面或横置后，可令其摸一张牌 */
export function triggerChenqunSpFaen(state: GameState, target: GeneralInstance): void {
    if (!target.alive) return
    for (const owner of state.generals) {
        if (!owner.alive || !hasSkill(owner, 'chenqun_sp_faen')) continue
        askSkill(state, owner, 'chenqun_sp_faen', '法恩',
            `令【${getGeneralName(target)}】摸一张牌`,
            { faenSpTargetIndex: indexOfGeneral(state, target) })
        addLog(state, `【${getGeneralName(owner)}】可发动【法恩】`)
    }
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'chenqun_sp_faen', ((state, _general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (data.action === 'decline') return
    const target = state.generals[ctxOf(pending).faenSpTargetIndex ?? -1]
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
        { dingpinShiPick: true })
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
            ],
            faenShiUserIndex: indexOfGeneral(state, user),
        },
    })
    addLog(state, `【${getGeneralName(holder)}】可发动【法恩】`)
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'chenqun_shi_faen', ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (data.action === 'decline') return
    const user = state.generals[ctxOf(pending).faenShiUserIndex ?? -1]
    if (!user?.alive) return
    const mode = data.action === 'discard' ? 'discard' : 'draw'
    if (mode === 'draw') {
        const got = draw(state, user, 1)
        addLog(state, `【${getGeneralName(general)}】【法恩】：【${getGeneralName(user)}】摸${got}张牌`)
    } else {
        const card = lowValueCard(user)
        if (card) {
            removeCardFromHandOrEquip(state, user, card.id)
            addLog(state, `【${getGeneralName(general)}】【法恩】：【${getGeneralName(user)}】弃置${cardFullName(card)}`)
        }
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
    const card = lowValueCard(user)
    if (!card) return
    removeCardFromHandOrEquip(state, user, card.id)
    addLog(state, `【${getGeneralName(holder)}】【法恩】追加：令【${getGeneralName(user)}】弃置${cardFullName(card)}`)
}
