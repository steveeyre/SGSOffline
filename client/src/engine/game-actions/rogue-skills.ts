import { enterDiscardPile } from './card-loss-hooks'
/**
 * 爬塔模式专属锦囊的结算（兵临城下 / 出其不意 / 树上开花 / 水淹七军 / 趁火打劫 / 推心置腹）。
 *
 * 这六张牌只经「加牌」进入共用牌堆，不进入任何模式的初始牌堆；结算全部复用既有协议
 * （选牌 / 选项 / 交牌），因此界面不需要新增控件。选项型询问的 skillId 带 `rogue_` 前缀，
 * 查不到技能定义，不会被记进技能发动次数。
 *
 * 与 index.ts 的依赖方向：本文件不 import index，只 import base / damage 里的公共结算；
 * 兵临城下的「依次使用其中的【杀】」需要 dispatchCardUse，留在 index.ts 由
 * initRespondConfirm 注入的回调触发。
 */
import {
    Card,
    CardCategory,
    GameState,
    GeneralInstance,
    PendingResponse,
    IntentRespond,
    ResponseType,
} from 'sgsoffline-shared'
import { cardFullName } from '../card-utils'
import { noteDeckDraws } from '../combat-stats'
import { drawCards } from '../deck'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { pendingCtx, skillPendingCtx } from '../pending-context'
import { registerSkillResponse } from '../skill-registry'
import { checkTuntian, clearEquipSlot, triggerXiaoji } from './base'
import { dealDamage } from './damage'
import { restoreOriginalCard } from './responses/shared'

type Handler = (state: GameState, general: GeneralInstance, pending: PendingResponse, data: IntentRespond) => { error: string } | void

/** 装备栏顺序：弃置 / 获得装备牌时按固定顺序遍历，保证日志与随机结果稳定 */
const ROGUE_EQUIP_SLOTS = ['weapon', 'armor', 'plus_horse', 'minus_horse', 'treasure'] as const

/** 角色区域内（手牌 + 装备 + 判定区）是否有牌 */
function rogueHasAreaCards(g: GeneralInstance): boolean {
    return g.hand.length > 0 || g.judgeZone.length > 0 || ROGUE_EQUIP_SLOTS.some(s => !!g.equip[s])
}

/** 从手牌或装备区取走一张指定牌，返回取到的牌 */
function detachOwnCard(state: GameState, general: GeneralInstance, cardId: string): Card | undefined {
    const handIdx = general.hand.findIndex(c => c.id === cardId)
    if (handIdx >= 0) return general.hand.splice(handIdx, 1)[0]
    for (const slot of ROGUE_EQUIP_SLOTS) {
        if (general.equip[slot]?.id === cardId) return clearEquipSlot(state, general, slot)
    }
    return undefined
}

/** 弃置自己的至多两张牌：手牌与装备区都可选 */
function respondShushang(state: GameState, general: GeneralInstance, pending: PendingResponse, data: IntentRespond) {
    state.pendingResponseQueue.shift()
    const ids = (data.cardIds ?? []).slice(0, 2)
    const discarded: Card[] = []
    for (const id of ids) {
        const card = detachOwnCard(state, general, id)
        if (card) discarded.push(card)
    }
    const equipCount = discarded.filter(c => c.category === CardCategory.EQUIPMENT).length
    if (discarded.length > 0) {
        enterDiscardPile(state, ...discarded)
        addLog(state, `【${getGeneralName(general)}】【树上开花】弃置${discarded.map(c => cardFullName(c)).join('、')}`)
        triggerXiaoji(state, general)
        checkTuntian(state, general, discarded[0])
    }
    const drawCount = discarded.length + (equipCount > 0 ? 1 : 0)
    if (drawCount <= 0) {
        addLog(state, `【${getGeneralName(general)}】【树上开花】未弃置牌，摸牌数为 0`)
        return
    }
    const drawn = drawCards(state, drawCount)
    noteDeckDraws(state, drawn, { cause: 'card' })
    general.hand.push(...drawn)
    addLog(state, `【${getGeneralName(general)}】【树上开花】摸 ${drawn.length} 张牌`
        + (equipCount > 0 ? '（弃置了装备牌，额外多摸 1 张）' : ''))
}

/** 水淹七军：目标在「弃置装备区所有牌」与「受到 1 点伤害」之间二选一 */
function respondShuiyan(state: GameState, general: GeneralInstance, pending: PendingResponse, data: IntentRespond) {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const source = state.generals[ctx.sourceGeneralIndex ?? -1] ?? null
    const sourceCardId = ctx.sourceCardId
    const equips = ROGUE_EQUIP_SLOTS
        .map(slot => ({ slot, card: general.equip[slot] }))
        .filter((e): e is { slot: typeof ROGUE_EQUIP_SLOTS[number]; card: Card } => !!e.card)
    if (data.action === 'discard_equips' && equips.length > 0) {
        const lost: Card[] = []
        for (const { slot } of equips) {
            const card = clearEquipSlot(state, general, slot)
            if (card) lost.push(card)
        }
        enterDiscardPile(state, ...lost)
        triggerXiaoji(state, general)
        checkTuntian(state, general, lost[0])
        addLog(state, `【${getGeneralName(general)}】【水淹七军】弃置装备区的${lost.map(c => cardFullName(c)).join('、')}`)
        return
    }
    addLog(state, `【${getGeneralName(general)}】【水淹七军】选择受到 1 点伤害`)
    dealDamage(state, source, general, 1, sourceCardId)
}

/** 趁火打劫：目标在「交出被展示的那张牌」与「受到 1 点伤害」之间二选一 */
function respondChenhuo(state: GameState, general: GeneralInstance, pending: PendingResponse, data: IntentRespond) {
    const ctx = skillPendingCtx(pending, 'rogue_chenhuo')
    // sourceGeneralIndex / sourceCardId 是共享协议里的历史无前缀字段，不在窄视图内
    const raw = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const source = state.generals[raw.sourceGeneralIndex ?? -1]
    const sourceCardId = raw.sourceCardId
    const shownId = ctx.rogue_chenhuo_cardId
    const shownIdx = shownId ? general.hand.findIndex(c => c.id === shownId) : -1
    if (data.action === 'give' && shownIdx >= 0 && source?.alive) {
        const card = general.hand.splice(shownIdx, 1)[0]
        source.hand.push(card)
        addLog(state, `【${getGeneralName(general)}】【趁火打劫】将${cardFullName(card)}交给【${getGeneralName(source)}】`)
        return
    }
    addLog(state, `【${getGeneralName(general)}】【趁火打劫】选择受到 1 点伤害`)
    dealDamage(state, source ?? null, general, 1, sourceCardId)
}

/** 推心置腹：把已获得的张数交给目标等量的手牌 */
function pushTuixinGive(state: GameState, user: GeneralInstance, victim: GeneralInstance, gained: number): void {
    if (gained <= 0 || user.hand.length === 0 || !victim.alive) {
        addLog(state, `【${getGeneralName(user)}】【推心置腹】未获得牌，无需交牌`)
        return
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_GIVE_CARDS,
        targetGeneralIndex: state.generals.indexOf(user),
        context: {
            skillId: 'rogue_tuixin_give',
            skillName: '推心置腹',
            description: `交给【${getGeneralName(victim)}】${Math.min(gained, user.hand.length)} 张手牌`,
            count: Math.min(gained, user.hand.length),
            targetIndex: state.generals.indexOf(victim),
        },
    })
}

/** 推心置腹：获得目标区域内一张牌（至多两张，逐张询问） */
function respondTuixinPick(state: GameState, general: GeneralInstance, pending: PendingResponse, data: IntentRespond) {
    const ctx = skillPendingCtx(pending, 'rogue_tuixin')
    const raw = pendingCtx(pending)
    const victim = state.generals[raw.targetIndex ?? -1]
    if (!victim?.alive) {
        state.pendingResponseQueue.shift()
        return
    }
    const gainedBefore = ctx.rogue_tuixin_gained ?? 0
    if (data.action === 'decline') {
        state.pendingResponseQueue.shift()
        pushTuixinGive(state, general, victim, gainedBefore)
        return
    }
    let card: Card | undefined
    const action = data.action as string | undefined
    if (action === 'judge') {
        const judgeId = data.cardId as string | undefined
        const idx = judgeId ? victim.judgeZone.findIndex(c => c.id === judgeId) : -1
        if (idx >= 0) {
            card = victim.judgeZone.splice(idx, 1)[0]
            restoreOriginalCard(card)
        }
    } else if (action === 'hand') {
        const wantId = data.cardId as string | undefined
        const idx = wantId ? victim.hand.findIndex(c => c.id === wantId) : -1
        card = idx >= 0
            ? victim.hand.splice(idx, 1)[0]
            : victim.hand.length > 0 ? victim.hand.splice(0, 1)[0] : undefined
    } else if (action && (ROGUE_EQUIP_SLOTS as readonly string[]).includes(action)) {
        card = clearEquipSlot(state, victim, action)
    }
    if (!card) {
        // 选择与目标区域对不上：按「可获得的最前一张」兜底，避免询问卡死
        card = victim.hand.shift()
            ?? victim.judgeZone.shift()
            ?? ROGUE_EQUIP_SLOTS.map(s => clearEquipSlot(state, victim, s)).find(Boolean)
    }
    state.pendingResponseQueue.shift()
    if (!card) {
        pushTuixinGive(state, general, victim, gainedBefore)
        return
    }
    general.hand.push(card)
    triggerXiaoji(state, victim)
    checkTuntian(state, victim, card)
    addLog(state, `【${getGeneralName(general)}】【推心置腹】获得【${getGeneralName(victim)}】的${cardFullName(card)}`)
    const gained = gainedBefore + 1
    if (gained < 2 && rogueHasAreaCards(victim)) {
        state.pendingResponseQueue.unshift({
            type: ResponseType.TRICK_TARGET_CARD_PICK,
            targetGeneralIndex: state.generals.indexOf(general),
            context: {
                skillId: 'rogue_tuixin',
                trickType: 'steal',
                label: '推心置腹',
                targetIndex: state.generals.indexOf(victim),
                rogue_tuixin_gained: gained,
                description: '还可以再获得其一张牌（可放弃）',
            },
        })
        return
    }
    pushTuixinGive(state, general, victim, gained)
}

/** 推心置腹：交给目标等量手牌 */
function respondTuixinGive(state: GameState, general: GeneralInstance, pending: PendingResponse, data: IntentRespond) {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const victim = state.generals[ctx.targetIndex ?? -1]
    const need = Math.max(0, ctx.count ?? 0)
    const given: Card[] = []
    for (const id of (data.cardIds ?? []).slice(0, need)) {
        const idx = general.hand.findIndex(c => c.id === id)
        if (idx >= 0) given.push(general.hand.splice(idx, 1)[0])
    }
    if (!victim?.alive) return
    victim.hand.push(...given)
    if (given.length > 0) {
        addLog(state, `【${getGeneralName(general)}】【推心置腹】交给【${getGeneralName(victim)}】${given.map(c => cardFullName(c)).join('、')}`)
    }
}

export function initRogueCards(): void {
    registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'rogue_shushang', respondShushang as Handler)
    registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'rogue_shuiyan', respondShuiyan as Handler)
    registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'rogue_chenhuo', respondChenhuo as Handler)
    registerSkillResponse(ResponseType.TRICK_TARGET_CARD_PICK, 'rogue_tuixin', respondTuixinPick as Handler)
    registerSkillResponse(ResponseType.SKILL_GIVE_CARDS, 'rogue_tuixin_give', respondTuixinGive as Handler)
}

initRogueCards()

/** 树上开花可弃置的候选牌 id（手牌 + 装备区） */
export function shushangCandidates(general: GeneralInstance): string[] {
    return [
        ...general.hand.map(c => c.id),
        ...ROGUE_EQUIP_SLOTS.map(s => general.equip[s]?.id).filter((id): id is string => !!id),
    ]
}
