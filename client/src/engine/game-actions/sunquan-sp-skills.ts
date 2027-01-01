/**
 * 技能实现：SP孙权（制衡）、SP吕蒙（克己 / 博图 / 揭江）。
 *
 * 口径说明（原文见 generals.ts，差异处在此标注）：
 *
 * 制衡（SP孙权）
 *   「出牌阶段各限一次，你可以将手牌数弃或摸至本回合弃牌堆牌数」：
 *   - 目标数 N = 本回合进入弃牌堆的牌数（`discardTurn === state.turnSerial`）。
 *   - 「弃」与「摸」各限一次：spZhihengPhase 记阶段键，spZhihengDown / spZhihengUp 各记一次。
 *   - 弃牌由玩家在 `askPickCard('sunquan_sp_zhiheng_pick')` 里自己选（选项上已点好牌时直接弃）；摸牌走 drawForGeneral。
 *
 * 克己（SP吕蒙）
 *   「弃牌阶段，若本回合未使用过【杀】，你可以弃置 1 张牌，将此阶段改为摸牌阶段」：
 *   - 触发点在弃牌阶段入口（turn-discard-phase 的 maybeLvmengSpKeji）：询问后弃价值最低的 X 张，
 *     再摸 2 张并直接结束回合（= 弃牌阶段整体替换为摸牌阶段，之后不再有出牌阶段）。
 *   - X 默认 1；发过【揭江】后为 2。
 *
 * 博图（SP吕蒙）
 *   「每轮限 1 次，回合结束时，若本回合有四种花色的牌进入弃牌堆，你可以执行一个额外回合」：
 *   - 触发点在 turn-finish（maybeLvmengSpBotu），四种花色用本回合弃牌堆判断；
 *   - 额外回合复用界吕蒙【博图】的结算入口（state.fangquanFor），每轮上限默认 1、揭江后 2。
 *
 * 揭江（SP吕蒙）
 *   「限定技，出牌阶段，你可以减 1 点体力上限，然后将“克己”“博图”中的“1”改为“2”」：
 *   - 减上限用 maxHp -= 1 并压当前体力；改数值用 jiejiangBoost = 1，克己弃牌数与博图每轮次数各读它。
 */
import { GameState, GeneralInstance, ResponseType, SkillType, TurnPhase } from 'sgsoffline-shared'
import { addLog, getHandLimit } from '../game-state'
import { getGeneralName } from '../generals'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler, type SkillHandler } from '../skill-registry'
import { currentPhaseKey, getCentralCards, hasSkill, indexOfGeneral, markCentralCard } from './base'
import { askSkill, drawForGeneral, removeCardFromHandOrEquip } from './damage'
import { askPickCard } from './skill-primitives'
import { pendingCtx, skillPendingCtx } from '../pending-context'
import { advanceTurnGuarded } from './skill-core'

/** 由 turn-discard-phase 注入：克己把弃牌阶段换成摸牌阶段后要结束本回合 */


export const SUNQUAN_SP_ZHIHENG = 'sunquan_sp_zhiheng'
export const LVMENG_SP_KEJI = 'lvmeng_sp_keji'
export const LVMENG_SP_BOTU = 'lvmeng_sp_botu'
export const LVMENG_SP_JIEJIANG = 'lvmeng_sp_jiejiang'

/** 按点数/价值挑最低的 n 张手牌（AI 报价/预览用；玩家正式发动走 askPickCard 自选） */
function lowestHandCards(general: GeneralInstance, n: number) {
    return [...general.hand]
        .sort((a, b) => (a.value ?? 0) - (b.value ?? 0))
        .slice(0, Math.max(0, n))
}

/** 本回合进入弃牌堆（中央区）的牌数（制衡的目标值；范围是中央区） */
export function discardCountThisTurn(state: GameState): number {
    return getCentralCards(state).length
}

const runZhiheng: SkillHandler = (state, general) => {
    if (!hasSkill(general, SUNQUAN_SP_ZHIHENG)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) {
        return { error: '只能在你的出牌阶段发动' }
    }
    const phaseKey = currentPhaseKey(state)
    if (general.spZhihengPhase !== phaseKey) {
        general.spZhihengPhase = phaseKey
        general.spZhihengDown = false
        general.spZhihengUp = false
    }
    const pile = discardCountThisTurn(state)
    const hand = general.hand.length
    // 两项都列出来：本阶段已发动过 / 手牌数方向不对的，置灰并写明原因，不再整项消失
    const options: Array<{ action: string; label: string; disabled?: boolean; disabledReason?: string }> = []
    options.push(general.spZhihengDown || hand <= pile
        ? {
            action: 'zhiheng_down',
            label: `弃置${Math.max(0, hand - pile)}张牌，手牌数弃至${pile}`,
            disabled: true,
            disabledReason: general.spZhihengDown
                ? '本阶段这一项已发动过'
                : `你的手牌（${hand}张）已不多于弃牌堆（${pile}张）`,
        }
        : { action: 'zhiheng_down', label: `弃置${hand - pile}张牌，手牌数弃至${pile}` })
    options.push(general.spZhihengUp || hand >= pile
        ? {
            action: 'zhiheng_up',
            label: `摸${Math.max(0, pile - hand)}张牌，手牌数摸至${pile}`,
            disabled: true,
            disabledReason: general.spZhihengUp
                ? '本阶段这一项已发动过'
                : `你的手牌（${hand}张）已不少于弃牌堆（${pile}张）`,
        }
        : { action: 'zhiheng_up', label: `摸${pile - hand}张牌，手牌数摸至${pile}` })
    if (options.every(o => o.disabled)) {
        return { error: `本回合弃牌堆为${pile}张，手牌数已与之一致` }
    }
    options.push({ action: 'decline', label: '不发动' })
    askSkill(state, general, `${SUNQUAN_SP_ZHIHENG}_use`, '制衡', '选择一项发动【制衡】', {
        options,
        // 「弃至」这一项要弃几张：界面据此让玩家先把牌点好
        sunquan_sp_zhiheng_discardCount: Math.max(0, hand - pile),
    })
    return
}
registerSkillHandler(SUNQUAN_SP_ZHIHENG, runZhiheng)

/** 由 skill-packages 注入：制衡的弃牌由玩家点选（AI 走同一套询问） */
interface SunquanSpDeps {
    askPickCard: (
        state: GameState,
        general: GeneralInstance,
        skillId: string,
        skillName: string,
        description: string,
        opts?: { count?: number; mode?: string; candidateCardIds?: string[]; extra?: Record<string, unknown> },
    ) => void
    finishTurn: (state: GameState) => void
}

const deps: SunquanSpDeps = {
    askPickCard: () => undefined,
    finishTurn: () => undefined,
}

export function initSunquanSpSkills(d: SunquanSpDeps): void {
    Object.assign(deps, d)
}

/** 检查片用：覆盖克己的「结束回合」入口，避免测试里真的推进回合 */
let kejiFinishOverride: ((state: GameState) => void) | undefined

function finishAfterKeji(state: GameState): void {
    const fn = kejiFinishOverride ?? deps.finishTurn
    kejiFinishOverride = undefined
    fn(state)
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, `${SUNQUAN_SP_ZHIHENG}_use`, ((state, general, _pending, data) => {
    const action = String(data.action ?? '')
    state.pendingResponseQueue.shift()
    if (action === 'decline' || !action.startsWith('zhiheng_')) return
    const pile = discardCountThisTurn(state)
    const name = getGeneralName(general)
    if (action === 'zhiheng_down') {
        general.spZhihengDown = true
        const n = Math.max(0, general.hand.length - pile)
        // 选项上已经点好要弃的牌：直接弃，不再弹一次选牌
        const prePicked = ((data.cardIds as string[] | undefined) ?? [])
            .filter(id => general.hand.some(c => c.id === id)
                || Object.values(general.equip).some(c => c?.id === id))
        if (n > 0 && prePicked.length === n) {
            discardZhihengCards(state, general, prePicked)
            addLog(state, `【${name}】发动【制衡】，弃置${prePicked.length}张牌，手牌数变为${general.hand.length}（弃牌堆${pile}张）`)
            return
        }
        deps.askPickCard(state, general, `${SUNQUAN_SP_ZHIHENG}_pick`, '制衡',
            `选择弃置 ${n} 张牌（手牌数弃至${pile}）`,
            { count: n, mode: 'discard', extra: { sunquan_sp_zhiheng_pickCount: n } })
        addLog(state, `【${name}】发动【制衡】，请选择弃置${n}张牌`)
        return
    }
    if (action === 'zhiheng_up') {
        general.spZhihengUp = true
        const n = Math.max(0, pile - general.hand.length)
        const drawn = drawForGeneral(state, general, n)
        general.hand.push(...drawn)
        addLog(state, `【${name}】发动【制衡】，摸${n}张牌，手牌数变为${general.hand.length}`)
    }
}) as ResponseHandler)

/** 制衡（SP孙权）：弃置指定的牌并记入本回合弃牌堆 */
function discardZhihengCards(state: GameState, general: GeneralInstance, ids: string[]): void {
    for (const cid of ids) {
        const card = general.hand.find((c) => c.id === cid)
        const removed = removeCardFromHandOrEquip(state, general, cid)
        if ('error' in removed) continue
        // 移除函数已把牌放进弃牌堆，再补中央区标记；再 push 会让同一张牌出现两份
        if (card) {
            card.discardTurn = state.turnSerial
            markCentralCard(state, card)
        }
    }
}

registerSkillResponse(ResponseType.SKILL_PICK_CARD, `${SUNQUAN_SP_ZHIHENG}_pick`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, SUNQUAN_SP_ZHIHENG)
    const need = ctx.sunquan_sp_zhiheng_pickCount ?? 0
    const ids = (data.cardIds ?? []) as string[]
    if (ids.length !== need) {
        return { error: `【制衡】需要弃置 ${need} 张牌` }
    }
    state.pendingResponseQueue.shift()
    discardZhihengCards(state, general, ids)
    addLog(state, `【${getGeneralName(general)}】【制衡】弃置${ids.length}张牌，手牌数变为${general.hand.length}`)
}) as ResponseHandler)

/** 弃牌阶段入口：克己把弃牌阶段整个换成摸牌阶段（返回 true 表示已接管） */
export function maybeLvmengSpKeji(
    state: GameState,
    general: GeneralInstance,
    finishTurnOverride?: (state: GameState) => void,
): boolean {
    if (!hasSkill(general, LVMENG_SP_KEJI)) return false
    if (typeof general.kejiSpUsedTurn === 'number' && general.kejiSpUsedTurn === state.turnSerial) return false
    if ((general.basicUsedThisTurn ?? []).includes('attack') || state.attackUsedThisTurn > 0) return false
    if (general.hand.length === 0 && !Object.values(general.equip ?? {}).some(Boolean)) return false
    if (finishTurnOverride) kejiFinishOverride = finishTurnOverride
    general.kejiSpUsedTurn = state.turnSerial
    const n = 1 + (general.jiejiangBoost ?? 0)
    askSkill(state, general, `${LVMENG_SP_KEJI}_use`, '克己',
        `弃置${n}张牌，将弃牌阶段改为摸牌阶段？`, {
        options: [
            { action: 'keji_yes', label: `弃置${n}张牌，改为摸牌阶段` },
            { action: 'decline', label: '不发动' },
        ],
    })
    return true
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, `${LVMENG_SP_KEJI}_use`, ((state, general, _pending, data) => {
    const action = String(data.action ?? '')
    state.pendingResponseQueue.shift()
    if (action !== 'keji_yes') {
        // 放弃：回到正常弃牌阶段，弃哪几张由玩家自己选
        const limit = getHandLimit(general, state.generals)
        const excess = general.hand.length - limit
        if (excess > 0) {
            askPickCard(state, general, `${LVMENG_SP_KEJI}_discard`, '克己',
                `弃牌阶段：选择${excess}张手牌弃置至手牌上限`, {
                    count: excess,
                    mode: 'discard',
                    candidateCardIds: general.hand.map(c => c.id),
                    immediate: true,
                    extra: { allowEquip: false, mandatory: true, exactCount: true },
                })
            return
        }
        finishAfterKeji(state)
        return
    }
    const n = 1 + (general.jiejiangBoost ?? 0)
    const pool = [
        ...general.hand.map(c => c.id),
        ...Object.values(general.equip).filter((c): c is NonNullable<typeof c> => !!c).map(c => c.id),
    ]
    const count = Math.min(n, pool.length)
    if (count <= 0) {
        finishAfterKeji(state)
        return
    }
    // 选项上已经点好要弃的牌：直接弃置并改摸牌阶段，不再弹第二次选牌
    const prePicked = [...new Set((data.cardIds as string[] | undefined) ?? [])]
        .filter(id => pool.includes(id))
    if (prePicked.length === count) {
        let dumped = 0
        for (const id of prePicked) {
            const removed = removeCardFromHandOrEquip(state, general, id)
            if ('error' in removed) continue
            removed.discardTurn = state.turnSerial
            markCentralCard(state, removed)
            dumped++
        }
        addLog(state, `【${getGeneralName(general)}】发动【克己】，弃置${dumped}张牌，将弃牌阶段改为摸牌阶段`)
        general.hand.push(...drawForGeneral(state, general, 2))
        finishAfterKeji(state)
        return
    }
    askPickCard(state, general, `${LVMENG_SP_KEJI}_pick`, '克己',
        `选择${count}张牌弃置，将弃牌阶段改为摸牌阶段`, {
            count,
            mode: 'discard',
            candidateCardIds: pool,
            immediate: true,
            extra: { allowEquip: true, mandatory: true, exactCount: true, lvmeng_sp_keji_pickCount: count },
        })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, `${LVMENG_SP_KEJI}_pick`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, LVMENG_SP_KEJI)
    const need = ctx.lvmeng_sp_keji_pickCount ?? 1
    const ids = [...new Set((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : []))]
    if (ids.length !== need) return { error: `【克己】需要弃置 ${need} 张牌` }
    const owned = new Set([
        ...general.hand.map(c => c.id),
        ...Object.values(general.equip).filter((c): c is NonNullable<typeof c> => !!c).map(c => c.id),
    ])
    if (!ids.every(id => owned.has(id))) return { error: '只能选择自己的牌' }
    state.pendingResponseQueue.shift()
    let dumped = 0
    for (const id of ids) {
        const removed = removeCardFromHandOrEquip(state, general, id)
        if ('error' in removed) continue
        removed.discardTurn = state.turnSerial
        markCentralCard(state, removed)
        dumped++
    }
    addLog(state, `【${getGeneralName(general)}】发动【克己】，弃置${dumped}张牌，将弃牌阶段改为摸牌阶段`)
    general.hand.push(...drawForGeneral(state, general, 2))
    finishAfterKeji(state)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, `${LVMENG_SP_KEJI}_discard`, ((state, general, _pending, data) => {
    const limit = getHandLimit(general, state.generals)
    const excess = Math.max(0, general.hand.length - limit)
    const ids = [...new Set((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : []))]
    if (ids.length !== excess) return { error: `请选择${excess}张手牌` }
    if (!ids.every(id => general.hand.some(c => c.id === id))) return { error: '只能选择手牌' }
    let n = 0
    for (const id of ids) {
        const removed = removeCardFromHandOrEquip(state, general, id)
        if ('error' in removed) continue
        removed.discardTurn = state.turnSerial
        markCentralCard(state, removed)
        n++
    }
    if (n > 0) addLog(state, `【${getGeneralName(general)}】弃牌阶段弃置${n}张牌`)
    finishAfterKeji(state)
}) as ResponseHandler)

/** 回合结束：四种花色齐备时给额外回合（返回 true 表示已挂起询问） */
export function maybeLvmengSpBotu(state: GameState, general: GeneralInstance): boolean {
    if (!hasSkill(general, LVMENG_SP_BOTU)) return false
    if (general.skillsUsedThisTurn.includes(LVMENG_SP_BOTU)) return false
    if (state.pendingResponseQueue.some((p) => pendingCtx(p).skillId === LVMENG_SP_BOTU)) return false
    // 博图的每轮限次用 roundSerial（不能用行动单元大回合 roundNumber）；揭江后 1→2
    const round = state.roundSerial ?? 0
    const used = general.spBotuRound === round ? (general.spBotuUses ?? 0) : 0
    const limit = 1 + (general.jiejiangBoost ?? 0)
    if (used >= limit) return false
    const suits = new Set(getCentralCards(state).map((c) => c.suit))
    if (suits.size < 4) return false
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            // SP吕蒙【博图】独立技能 id 与结算，不与界吕蒙【博图】共用确认入口
            skillId: LVMENG_SP_BOTU,
            skillName: '博图',
            description: '本回合四种花色均已进入弃牌堆，可执行一个额外回合',
            options: [
                { action: 'confirm', label: '发动：执行一个额外回合' },
                { action: 'decline', label: '不发动' },
            ],
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【博图】`)
    return true
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, LVMENG_SP_BOTU, ((state, general, _pending, data) => {
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') === 'confirm') {
        const round = state.roundSerial ?? 0
        const used = general.spBotuRound === round ? (general.spBotuUses ?? 0) : 0
        const limit = 1 + (general.jiejiangBoost ?? 0)
        if (used < limit) {
            general.spBotuRound = round
            general.spBotuUses = used + 1
            if (!general.skillsUsedThisTurn.includes(LVMENG_SP_BOTU)) {
                general.skillsUsedThisTurn.push(LVMENG_SP_BOTU)
            }
            state.fangquanFor = indexOfGeneral(state, general)
            state.fangquanLabel = '博图'
            addLog(state, `【${getGeneralName(general)}】发动【博图】，本回合结束后执行一个额外回合`)
        }
    }
    advanceTurnGuarded(state)
}) as ResponseHandler)

const runJiejiang: SkillHandler = (state, general) => {
    if (!hasSkill(general, LVMENG_SP_JIEJIANG)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) {
        return { error: '只能在你的出牌阶段发动' }
    }
    // 限定技的「已发动」统一记在 usedLimitedSkills，与 AI 报价同一口径
    if (general.jiejiangUsed || (general.usedLimitedSkills ?? []).includes(LVMENG_SP_JIEJIANG)) {
        return { error: '【揭江】已发动过' }
    }
    askSkill(state, general, `${LVMENG_SP_JIEJIANG}_use`, '揭江',
        '减 1 点体力上限，令“克己”“博图”中的“1”改为“2”？', {
        options: [
            { action: 'jiejiang_yes', label: '发动：减 1 点体力上限' },
            { action: 'decline', label: '不发动' },
        ],
    })
    return
}
registerSkillHandler(LVMENG_SP_JIEJIANG, runJiejiang)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, `${LVMENG_SP_JIEJIANG}_use`, ((state, general, _pending, data) => {
    const action = String(data.action ?? '')
    state.pendingResponseQueue.shift()
    if (action !== 'jiejiang_yes') return
    general.jiejiangUsed = true
    if (!(general.usedLimitedSkills ?? []).includes(LVMENG_SP_JIEJIANG)) {
        general.usedLimitedSkills = [...(general.usedLimitedSkills ?? []), LVMENG_SP_JIEJIANG]
    }
    general.jiejiangBoost = 1
    general.maxHp = Math.max(0, general.maxHp - 1)
    if (general.hp > general.maxHp) general.hp = general.maxHp
    addLog(state, `【${getGeneralName(general)}】发动【揭江】，减 1 点体力上限，“克己”“博图”中的“1”改为“2”`)
}) as ResponseHandler)
