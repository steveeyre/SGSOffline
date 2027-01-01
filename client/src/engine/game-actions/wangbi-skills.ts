import { enterDiscardPile } from './card-loss-hooks'
/**
 * 技能实现：王必（指逆 / 炴营）。
 *
 * 口径（与 generals.ts 的文本一一对应）：
 *
 * 指逆（准备阶段，可选）：选一名其他有手牌的角色并依次执行：
 *   ① 展示其三张牌（取手牌前 3 张公开并记日志）；
 *   ② 重铸其两张牌——由王必人工选牌（`askPickCard`，候选为展示的牌，张数 min(2, 展示数)），
 *      选中的牌进弃牌堆、目标按张数补摸；
 *   ③ 弃置其一张牌——由王必人工从目标剩余手牌 / 装备区里选（`askPickCard`）。
 *   伤害判定：展示的三张牌全是伤害牌（【杀】族 + 决斗/南蛮/万箭/火攻，按 `isDamageCard`）时
 *   对目标造成 1 点伤害并翻面（文本「出现过三张伤害牌」与「三次均出现伤害牌」在只展示三张时等价）。
 *
 * 炴营（结束阶段，可选）：由王必人工从所有存活角色的手牌 / 装备区里选至多三张牌（`askPickCard`，共 3 张）：
 *   全部置入弃牌堆并按持有者各补摸同量（重铸）；若三张均为王必自己的牌，
 *   改为弹出确认「依次蓄谋之」（`YINGYING_XUMOU`：xumou=置于蓄谋区；recast=照常重铸）。
 *   重铸完成后，每名「因此失去过基本牌」的角色（被选牌里有其基本牌）依次获得一次选择
 *   （`YINGYING_USE`）：将一张手牌当【火杀】或【火攻】对王必使用（`YINGYING_CARD` 再人工选牌），或放弃。
 *   本次被重铸的牌留在弃牌堆并记录在 `general.yingyingRecastIds`（`yingyingRecastTurn` 为当前回合）：
 *   王必可以在响应【杀】时用它们当【闪】打出（`dodge-response.ts` 的 `yingying_recast` 分支）。
 */
import {
    BasicCardName,
    Card,
    CardCategory,
    EquipSlot,
    GameState,
    GeneralInstance,
    ResponseType,
    TrickCardName,
    TrickType,
} from 'sgsoffline-shared'
import { addLog, isSlashLikeCard } from '../game-state'
import { getGeneralName } from '../generals'
import { pendingCtx, skillPendingCtx } from '../pending-context'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { clearEquipSlot, hasSkill, indexOfGeneral } from './base'
import { drawForGeneral } from './damage'
import { drawAfterLoss } from './shangshi-timing'
import { askPickCard } from './skill-primitives'
import { placeXumou } from './simayi-sp-skills'

export const ZHINI = 'wangbi_zhini'
export const YINGYING = 'wangbi_yingying'

const ZHINI_RECAST = 'wangbi_zhini_recast'
const ZHINI_DISCARD = 'wangbi_zhini_discard'
const YINGYING_PICK = 'wangbi_yingying_pick'
const YINGYING_XUMOU = 'wangbi_yingying_xumou'
const YINGYING_USE = 'wangbi_yingying_use'
const YINGYING_CARD = 'wangbi_yingying_use_card'

interface WangbiDeps {
    askChooseTarget: (
        state: GameState,
        general: GeneralInstance,
        skillId: string,
        skillName: string,
        description: string,
        candidateIndices: number[],
        extra?: Record<string, unknown>,
    ) => void
    /** 指逆结算完接回准备阶段后续流程 */
    continueFromPrepPhase: (state: GameState, general: GeneralInstance) => void
    /** 指逆：造成 1 点伤害 */
    dealDamage: (state: GameState, source: GeneralInstance, target: GeneralInstance, amount: number) => unknown
    /** 指逆：翻面 */
    flipGeneral: (state: GameState, general: GeneralInstance, reason: string) => void
    /** 炴营：把选中的一张牌当【火杀】/【火攻】用出去 */
    dispatchCardUse: (
        state: GameState,
        general: GeneralInstance,
        card: Card,
        cardIdx: number,
        targets: GeneralInstance[],
        extra?: Record<string, unknown>,
    ) => { error: string } | void
}

let deps: WangbiDeps

export function initWangbiSkills(injected: WangbiDeps): void {
    deps = injected
}

const DAMAGE_TRICKS: string[] = [
    TrickCardName.DUEL, TrickCardName.BARBARIANS, TrickCardName.ARROWS,
    TrickCardName.FIRE_ATTACK,
]

/** 伤害牌粗判：【杀】类基本牌（含火杀/雷杀/冰杀/刺杀）+ 决斗/南蛮/万箭/火攻 */
export function isDamageCard(card: Card): boolean {
    if (card.category === CardCategory.BASIC) return isSlashLikeCard(card)
    return DAMAGE_TRICKS.includes(String(card.name))
}

/** 从角色手牌 / 装备区移除一张牌（不进弃牌堆，由调用方决定去向） */
function detachFromArea(state: GameState, owner: GeneralInstance, cardId: string): Card | undefined {
    const hi = owner.hand.findIndex(c => c.id === cardId)
    if (hi >= 0) return owner.hand.splice(hi, 1)[0]
    for (const slot of Object.values(EquipSlot)) {
        if (owner.equip[slot]?.id === cardId) {
            const card = owner.equip[slot]!
            clearEquipSlot(state, owner, slot)
            return card
        }
    }
    return undefined
}

// ═════════════════════════════════════
// 王必：指逆
// ═════════════════════════════════════

/** 准备阶段入口：返回 true 表示已排队等回答 */
export function maybeWangbiZhini(state: GameState, general: GeneralInstance): boolean {
    if (!general.alive || !hasSkill(general, ZHINI)) return false
    const cands = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== indexOfGeneral(state, general) && g.hand.length > 0)
        .map(({ i }) => i)
    if (cands.length === 0) return false
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: ZHINI, skillName: '指逆',
            description: '选择一名其他角色：展示其三张牌、重铸两张、弃置一张',
            candidateIndices: cands,
        },
    })
    return true
}

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ZHINI, ((state, general, pending, data) => {
    const targetIdx = ((data.targetIndices as number[] | undefined) ?? [])[0]
        ?? (data.targetIndex as number | undefined)
        ?? pendingCtx(pending).targetIndex
    state.pendingResponseQueue.shift()
    const target = targetIdx !== undefined ? state.generals[targetIdx] : undefined
    if (!target?.alive || target.hand.length === 0) {
        deps.continueFromPrepPhase(state, general)
        return
    }
    const shown = target.hand.slice(0, 3)
    const damageCount = shown.filter(c => isDamageCard(c)).length
    addLog(state, `【${getGeneralName(general)}】【指逆】展示【${getGeneralName(target)}】的 ${shown.length} 张牌`)
    const recastCount = Math.min(2, shown.length)
    askPickCard(state, general, ZHINI_RECAST, '指逆',
        `选择重铸【${getGeneralName(target)}】的 ${recastCount} 张牌`, {
            count: recastCount,
            minCount: recastCount,
            mode: 'discard',
            candidateCardIds: shown.map(c => c.id),
            extra: {
                wangbi_zhini_recast_targetIndex: targetIdx,
                wangbi_zhini_recast_damageCount: damageCount,
                wangbi_zhini_recast_recastCount: recastCount,
            },
        })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, ZHINI_RECAST, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, ZHINI_RECAST)
    const ids = [...new Set(((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : [])))]
    const targetIdx = ctx.wangbi_zhini_recast_targetIndex
    const target = targetIdx !== undefined ? state.generals[targetIdx] : undefined
    const recastCount = ctx.wangbi_zhini_recast_recastCount ?? 0
    if (!target?.alive) {
        state.pendingResponseQueue.shift()
        deps.continueFromPrepPhase(state, general)
        return
    }
    if (ids.length !== recastCount) return { error: `须选择 ${recastCount} 张牌重铸` }
    if (!ids.every(id => target.hand.some(c => c.id === id))) return { error: '只能选择展示过的手牌重铸' }
    state.pendingResponseQueue.shift()
    const recast: Card[] = []
    for (const id of ids) {
        const c = detachFromArea(state, target, id)
        if (c) recast.push(c)
    }
    enterDiscardPile(state, ...recast)
    if (recast.length > 0) {
        const drawn = drawForGeneral(state, target, recast.length) as unknown as Card[]
        target.hand.push(...drawn)
        addLog(state, `【${getGeneralName(target)}】重铸 ${recast.length} 张牌`)
    }
    const remaining = [
        ...target.hand.map(c => c.id),
        ...Object.values(target.equip).filter((c): c is Card => !!c).map(c => c.id),
    ]
    if (remaining.length === 0) {
        finishZhini(state, general, target, ctx.wangbi_zhini_recast_damageCount ?? 0)
        return
    }
    askPickCard(state, general, ZHINI_DISCARD, '指逆',
        `选择弃置【${getGeneralName(target)}】的一张牌`, {
            count: 1,
            minCount: 1,
            mode: 'discard',
            candidateCardIds: remaining,
            extra: {
                wangbi_zhini_discard_targetIndex: targetIdx,
                wangbi_zhini_discard_damageCount: ctx.wangbi_zhini_recast_damageCount ?? 0,
            },
        })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, ZHINI_DISCARD, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, ZHINI_DISCARD)
    const ids = [...new Set(((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : [])))]
    const targetIdx = ctx.wangbi_zhini_discard_targetIndex
    const target = targetIdx !== undefined ? state.generals[targetIdx] : undefined
    state.pendingResponseQueue.shift()
    if (target?.alive && ids.length === 1) {
        const card = detachFromArea(state, target, ids[0])
        if (card) {
            enterDiscardPile(state, card)
            addLog(state, `【${getGeneralName(general)}】【指逆】弃置【${getGeneralName(target)}】一张牌`)
        }
    }
    if (!target?.alive) {
        deps.continueFromPrepPhase(state, general)
        return
    }
    finishZhini(state, general, target, ctx.wangbi_zhini_discard_damageCount ?? 0)
}) as ResponseHandler)

function finishZhini(state: GameState, general: GeneralInstance, target: GeneralInstance, damageCount: number): void {
    if (damageCount >= 3) {
        deps.dealDamage(state, general, target, 1)
        deps.flipGeneral(state, target, '指逆')
        addLog(state, `【${getGeneralName(general)}】【指逆】三张均为伤害牌：对【${getGeneralName(target)}】造成 1 点伤害并翻面`)
    }
    deps.continueFromPrepPhase(state, general)
}

// ═════════════════════════════════════
// 王必：炴营
// ═════════════════════════════════════

/** 结束阶段：人工选全场至多三张牌重铸，全为自己的牌可改为蓄谋；随后失去基本牌者可当火杀/火攻反制 */
export function maybeWangbiYingying(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, YINGYING)) return
    const cands: string[] = []
    for (const g of state.generals) {
        if (!g.alive) continue
        for (const c of g.hand) cands.push(c.id)
        for (const slot of Object.values(EquipSlot)) {
            const eq = g.equip[slot]
            if (eq) cands.push(eq.id)
        }
    }
    if (cands.length === 0) return
    const count = Math.min(3, cands.length)
    askPickCard(state, general, YINGYING_PICK, '炴营',
        `选择任意名角色共计 ${count} 张牌重铸`, {
            count,
            minCount: count,
            mode: 'discard',
            candidateCardIds: cands,
        })
}

function findOwnerOfCard(state: GameState, cardId: string): GeneralInstance | undefined {
    for (const g of state.generals) {
        if (!g.alive) continue
        if (g.hand.some(c => c.id === cardId)) return g
        for (const slot of Object.values(EquipSlot)) {
            if (g.equip[slot]?.id === cardId) return g
        }
    }
    return undefined
}

registerSkillResponse(ResponseType.SKILL_PICK_CARD, YINGYING_PICK, ((state, general, pending, data) => {
    const ids = [...new Set(((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : [])))]
    state.pendingResponseQueue.shift()
    if (ids.length === 0 || ids.length > 3) {
        return { error: '炴营须选择 1–3 张牌' }
    }
    const picked: { owner: GeneralInstance; card: Card }[] = []
    for (const id of ids) {
        const owner = findOwnerOfCard(state, id)
        if (!owner) continue
        const card = detachFromArea(state, owner, id)
        if (card) picked.push({ owner, card })
    }
    if (picked.length === 0) return
    const allOwn = picked.every(p => p.owner === general)
    if (allOwn) {
        // 全部是自己的牌：先问「是否依次蓄谋之」，否则照常重铸
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: indexOfGeneral(state, general),
            context: {
                skillId: YINGYING_XUMOU, skillName: '炴营',
                description: `均为你的 ${picked.length} 张牌：可以依次蓄谋之，或照常重铸`,
                options: [
                    { action: 'xumou', label: '依次蓄谋之' },
                    { action: 'recast', label: '照常重铸' },
                ],
                wangbi_yingying_xumou_chosenIds: picked.map(p => p.card.id),
            },
        })
        // 先把牌放回弃牌堆占位，蓄谋分支再从弃牌堆取出
        enterDiscardPile(state, ...picked.map(p => p.card))
        return
    }
    settleYingyingRecast(state, general, picked, false)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, YINGYING_XUMOU, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, YINGYING_XUMOU)
    const ids = ctx.wangbi_yingying_xumou_chosenIds ?? []
    state.pendingResponseQueue.shift()
    const cards = ids
        .map(id => state.discard.find(c => c.id === id))
        .filter((c): c is Card => !!c)
    if (String(data.action ?? '') === 'xumou' && cards.length > 0) {
        for (const c of cards) {
            const di = state.discard.findIndex(x => x.id === c.id)
            if (di >= 0) state.discard.splice(di, 1)
        }
        placeXumou(state, general, cards)
        addLog(state, `【${getGeneralName(general)}】【炴营】依次蓄谋 ${cards.length} 张牌`)
        return
    }
    // 照常重铸：从弃牌堆取出后按原逻辑结算（重铸者补摸）
    const picked: { owner: GeneralInstance; card: Card }[] = []
    for (const id of ids) {
        const di = state.discard.findIndex(c => c.id === id)
        if (di < 0) continue
        const [card] = state.discard.splice(di, 1)
        picked.push({ owner: general, card })
    }
    if (picked.length === 0) return
    settleYingyingRecast(state, general, picked, false)
}) as ResponseHandler)

/** 重铸落账：牌进弃牌堆、各持有者补摸、记下可供响应重铸牌，并给失去基本牌者开火杀/火攻询问 */
function settleYingyingRecast(
    state: GameState,
    wangbi: GeneralInstance,
    picked: { owner: GeneralInstance; card: Card }[],
    alreadyInDiscard: boolean,
): void {
    if (!alreadyInDiscard) enterDiscardPile(state, ...picked.map(p => p.card))
    const owners = new Set(picked.map(p => p.owner))
    for (const owner of owners) {
        const n = picked.filter(p => p.owner === owner).length
        // 重铸先失去牌再摸等量：失去牌后先给伤逝等时机询问，摸牌排在后面
        if (drawAfterLoss(state, owner, n, { mode: 'general' })) continue
        const drawn = drawForGeneral(state, owner, n) as unknown as Card[]
        owner.hand.push(...drawn)
    }
    addLog(state, `【${getGeneralName(wangbi)}】【炴营】重铸 ${picked.length} 张牌`)
    wangbi.yingyingRecastIds = picked.map(p => p.card.id)
    wangbi.yingyingRecastTurn = state.turnSerial ?? 0
    // 失去基本牌的角色：各自可以选一张手牌当【火攻】或火【杀】对王必使用
    const lostBasicOwners = new Set<GeneralInstance>()
    for (const p of picked) {
        if (p.card.category === CardCategory.BASIC) lostBasicOwners.add(p.owner)
    }
    for (const owner of lostBasicOwners) {
        if (!owner.alive || owner === wangbi || owner.hand.length === 0) continue
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: indexOfGeneral(state, owner),
            context: {
                skillId: YINGYING_USE, skillName: '炴营',
                description: `你失去了基本牌：可以将一张手牌当火【杀】或【火攻】对【${getGeneralName(wangbi)}】使用`,
                options: [
                    { action: 'fire_slash', label: '当火【杀】使用' },
                    { action: 'fire_attack', label: '当【火攻】使用' },
                    { action: 'decline', label: '放弃' },
                ],
            },
        })
    }
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, YINGYING_USE, ((state, general, pending, data) => {
    const action = String(data.action ?? '')
    state.pendingResponseQueue.shift()
    if ((action !== 'fire_slash' && action !== 'fire_attack') || general.hand.length === 0) return
    askPickCard(state, general, YINGYING_CARD, '炴营',
        `选择一张手牌当${action === 'fire_slash' ? '火【杀】' : '【火攻】'}使用`, {
            count: 1,
            minCount: 1,
            mode: 'discard',
            candidateCardIds: general.hand.map(c => c.id),
            extra: {
                wangbi_yingying_use_card_mode: action,
            },
        })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, YINGYING_CARD, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, YINGYING_CARD)
    const ids = [...new Set(((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : [])))]
    const mode = ctx.wangbi_yingying_use_card_mode
    state.pendingResponseQueue.shift()
    if (ids.length !== 1 || (mode !== 'fire_slash' && mode !== 'fire_attack')) return
    const raw = detachFromArea(state, general, ids[0])
    if (!raw) return
    enterDiscardPile(state, raw)
    const wangbi = state.generals.find(g => g.alive && hasSkill(g, YINGYING))
    if (!wangbi) return
    const ownerIdx = indexOfGeneral(state, general)
    const vc: Card = {
        id: `wangbi_yingying_${state.turnSerial ?? 0}_${state.log?.length ?? 0}_${ownerIdx}_${raw.id}`,
        suit: raw.suit,
        value: raw.value,
        category: mode === 'fire_slash' ? CardCategory.BASIC : CardCategory.TRICK,
        name: mode === 'fire_slash' ? BasicCardName.FIRE_SLASH : TrickCardName.FIRE_ATTACK,
        trickType: mode === 'fire_attack' ? TrickType.INSTANT : undefined,
        nature: 'fire',
        virtual: true,
    }
    addLog(state, `【${getGeneralName(general)}】【炴营】将一张牌当${mode === 'fire_slash' ? '火【杀】' : '【火攻】'}对【${getGeneralName(wangbi)}】使用`)
    deps.dispatchCardUse(state, general, vc, -1, [wangbi])
}) as ResponseHandler)

/** 炴营重铸记录是否仍在当前回合（供响应层判断） */
export function yingyingRecastCardUsable(state: GameState, general: GeneralInstance, cardId: string): boolean {
    if (!hasSkill(general, YINGYING)) return false
    if (general.yingyingRecastTurn !== (state.turnSerial ?? 0)) return false
    return (general.yingyingRecastIds ?? []).includes(cardId)
}

/** 取出一张被重铸的牌（用于响应后清账） */
export function consumeYingyingRecastCard(general: GeneralInstance, cardId: string): void {
    general.yingyingRecastIds = (general.yingyingRecastIds ?? []).filter(id => id !== cardId)
}
