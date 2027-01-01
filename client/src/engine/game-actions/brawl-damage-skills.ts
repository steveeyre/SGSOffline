/**
 * 乱斗池技能实现 · 伤害体力与濒死回复。
 * 按技能机制归类；文本以 generals.ts 为准。
 */
import { BasicCardName, Card, CardCategory, CardSuit, EquipSlot, GameState, GeneralInstance, ResponseType, TrickCardName, TrickType, TurnPhase, PendingResponse } from 'sgsoffline-shared'
import { addLog, getActiveGeneral, getAttackRange } from '../game-state'
import { getGeneralName, getGeneralById } from '../generals'
import { cardFullName, isSlashName, isSlashCard } from '../card-utils'
import { isSkillOrdinaryTrickCard } from '../cards'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler, type SkillHandler } from '../skill-registry'
import { pendingCtx, skillPendingCtx } from '../pending-context'
import { registerCardUseInterceptHook } from './card-use-intercept'
import { registerDamagePreventHook } from './damage-prevent-hooks'
import { registerDamagePreHook, type DamagePreCtx } from './damage-pre-hooks'
import { registerDamageModifyHook } from './damage-modify-hooks'
import { registerDamageAftershock } from './damage-aftershock'
import { registerDeathRecordedHook, registerDyingDeathInterceptHook } from './dying-hooks'
import { engineDeps } from './generals-shared'
import { askChooseTarget, askSkill, dealDamage, drawForGeneral, virtualCardRegistry, currentPhaseKey, findCardAnywhere, drawCardsToHand } from './damage'
import { askPickCard } from './skill-primitives'
import { clearEquipSlot, currentRound, discardCardsOf, getDiscardPileCards, hasSkill, indexOfGeneral, isWithinDistanceOne, recoverHp, detachCardFromHandOrEquip, luansuoCardAsIronChain } from './base'
import { randomInt, shuffleInPlace } from '../rng'
import { registerDamagePreventedHook } from './damage-prevented-hooks'
import { registerNegateCanceledHook, registerSlashDodgedHook, registerCardNullifiedHook, registerCardTargetedHook } from '../rule-hooks'
import { ownPickableIds, pushPickOwnCardAsk, takePickedCardIds } from './pick-card-ask'
import { registerCardDeclaredHook } from './card-used-hooks'
import { registerHandIncreaseHook } from './card-gain-hooks'
import { registerSkillUseCase } from './use-case-registry'
import { registerAutoExecute } from './auto-execute'
import { dispatchCardUse } from './card-play'

// ═════════════════════════════════════════════════════════════
// 公共
// ═════════════════════════════════════════════════════════════

const DING_FENGYAN = 'dingfuren_fengyan'

const DING_FUDAO = 'dingfuren_fudao'

const CHENDENG_WANGZU = 'chendeng_sp_wangzu'

const CHENDENG_YINGSHUO = 'chendeng_sp_yingshuo'

const CHENDENG_FUYUAN = 'chendeng_sp_fuyuan'

const HULIE_CHUANYU = 'hulie_chuanyu'

const HULIE_YITOU = 'hulie_yitou'

const XUWEN_FUHUI = 'xuwen_fuhui'

const XUWEN_MOHUA = 'xuwen_mohua'

const WENPIN_BIBU = 'wenpin_sp_bibu'

const WENPIN_JINTANG = 'wenpin_sp_jintang'

function isSlashOrNormalTrick(card: Card): boolean {
    if (isSlashName(String(card.name))) return true
    return isSkillOrdinaryTrickCard(card)
}

function isBlackCard(card: Card): boolean {
    return card.suit === CardSuit.SPADE || card.suit === CardSuit.CLUB
}

function isRedCard(card: Card): boolean {
    return card.suit === CardSuit.HEART || card.suit === CardSuit.DIAMOND
}

function moveHandCard(state: GameState, from: GeneralInstance, to: GeneralInstance, cardId: string): Card | undefined {
    const i = from.hand.findIndex(c => c.id === cardId)
    if (i < 0) return undefined
    const [card] = from.hand.splice(i, 1)
    to.hand.push(card)
    return card
}

function equipCardIds(g: GeneralInstance): string[] {
    return Object.values(EquipSlot).map(slot => g.equip[slot]?.id).filter((id): id is string => !!id)
}

// ═════════════════════════════════════════════════════════════
// 丁夫人：讽言 / 抚悼
// ═════════════════════════════════════════════════════════════

const ASK_FENGYAN_MODE = 'dingfuren_fengyan_mode'

const ASK_FENGYAN_TARGET = 'dingfuren_fengyan_target'

const ASK_FENGYAN_GIVE = 'dingfuren_fengyan_give'

const ASK_FUDAO_TARGET = 'dingfuren_fudao_target'

function fengyanHandCandidates(state: GameState, g: GeneralInstance): number[] {
    return state.generals
        .map((x, i) => ({ x, i }))
        .filter(({ x, i }) => i !== indexOfGeneral(state, g) && x.alive && x.hp <= g.hp)
        .map(({ i }) => i)
}

function fengyanSlashCandidates(state: GameState, g: GeneralInstance): number[] {
    return state.generals
        .map((x, i) => ({ x, i }))
        .filter(({ x, i }) => i !== indexOfGeneral(state, g) && x.alive && x.hand.length <= g.hand.length)
        .map(({ i }) => i)
}

function beginFengyanMode(state: GameState, general: GeneralInstance, mode: 'hand' | 'slash'): void {
    const cands = mode === 'hand' ? fengyanHandCandidates(state, general) : fengyanSlashCandidates(state, general)
    if (cands.length === 0) {
        addLog(state, `【${getGeneralName(general)}】【讽言】没有合法目标`)
        return
    }
    askChooseTarget(state, general, ASK_FENGYAN_TARGET, '讽言',
        mode === 'hand'
            ? '选择一名体力值不大于你的其他角色，其交给你一张手牌'
            : '选择一名手牌数不大于你的其他角色，视为对其使用一张无次数限制的【杀】',
        cands, { dingfuren_fengyan_mode: mode })
}

const runFengyan: SkillHandler = (state, general) => {
    if (!hasSkill(general, DING_FENGYAN)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) {
        return { error: '【讽言】只能在你的出牌阶段发动' }
    }
    const turn = state.turnSerial ?? 0
    const handAvail = general.dingfurenFengyanHandTurn !== turn && fengyanHandCandidates(state, general).length > 0
    const slashAvail = general.dingfurenFengyanSlashTurn !== turn && fengyanSlashCandidates(state, general).length > 0
    if (!handAvail && !slashAvail) return { error: '【讽言】本阶段已无可发动项或没有合法目标' }
    if (handAvail && slashAvail) {
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: indexOfGeneral(state, general),
            context: {
                skillId: ASK_FENGYAN_MODE, skillName: '讽言',
                description: '选择讽言的方式：令其交给你一张手牌，或视为对其使用一张无次数限制的【杀】',
                options: [
                    { action: 'hand', label: '令其交给你一张手牌' },
                    { action: 'slash', label: '视为对其使用一张【杀】' },
                ],
            },
        })
    } else {
        beginFengyanMode(state, general, handAvail ? 'hand' : 'slash')
    }
    addLog(state, `【${getGeneralName(general)}】发动【讽言】`)
    return undefined
}

// ═════════════════════════════════════════════════════════════
// SP陈登：望族 / 营说 / 扶援
// ═════════════════════════════════════════════════════════════

const ASK_WANGZU_PICK = 'chendeng_sp_wangzu'

const ASK_YINGSHUO_TARGET = 'chendeng_sp_yingshuo_target'

const ASK_YINGSHUO_GIVE = 'chendeng_sp_yingshuo_give'

const ASK_YINGSHUO_OPTION = 'chendeng_sp_yingshuo_option'

const ASK_YINGSHUO_BACK = 'chendeng_sp_yingshuo_back'

const ASK_FUYUAN = 'chendeng_sp_fuyuan'

const runYingshuo: SkillHandler = (state, general) => {
    if (!hasSkill(general, CHENDENG_YINGSHUO)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) {
        return { error: '【营说】只能在你的出牌阶段发动' }
    }
    const turn = state.turnSerial ?? 0
    if (general.chendengSpYingshuoTurn === turn) return { error: '【营说】本回合已发动过' }
    if (general.hand.length === 0) return { error: '【营说】：没有可交出的手牌' }
    const cands = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => i !== indexOfGeneral(state, general) && g.alive
            && getAttackRange(general, g, state.generals).inRange)
        .map(({ i }) => i)
    if (cands.length === 0) return { error: '【营说】：攻击范围内没有其他角色' }
    general.chendengSpYingshuoTurn = turn
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: ASK_YINGSHUO_TARGET, skillName: '营说',
            description: '选择攻击范围内的一名其他角色，交给其一张牌，然后其选择受到1点伤害或交给你至少两张牌',
            candidateIndices: cands,
        },
    })
    addLog(state, `【${getGeneralName(general)}】发动【营说】`)
    return undefined
}

// ═════════════════════════════════════════════════════════════
// 胡烈：传舆 / 倚投
// ═════════════════════════════════════════════════════════════

const ASK_CHUANYU_START = 'hulie_chuanyu_start'

const ASK_CHUANYU_PICK = 'hulie_chuanyu_pick'

const ASK_CHUANYU_TARGET = 'hulie_chuanyu_target'

const ASK_CHUANYU_MOVE = 'hulie_chuanyu_move'

const ASK_CHUANYU_END = 'hulie_chuanyu_end'

const ASK_CHUANYU_END_TARGET = 'hulie_chuanyu_end_target'

const ASK_YITOU = 'hulie_yitou'

function roundNoOf(state: GameState): number {
    return state.roundState?.roundNumber ?? 0
}

function noteYuReceived(state: GameState, owner: GeneralInstance, recipient: GeneralInstance): void {
    const rn = roundNoOf(state)
    if (owner.hulieYuRecipientsRoundNo !== rn) {
        owner.hulieYuRecipientsRoundNo = rn
        owner.hulieYuRecipientsRound = []
    }
    owner.hulieYuRecipientsRound = owner.hulieYuRecipientsRound ?? []
    const idx = indexOfGeneral(state, recipient)
    if (!owner.hulieYuRecipientsRound.includes(idx)) owner.hulieYuRecipientsRound.push(idx)
    recipient.hulieYuReceivedRound = rn
}

// ═════════════════════════════════════════════════════════════
// 徐妏：赋绘 / 摹画
// ═════════════════════════════════════════════════════════════

const ASK_FUHUI_PICK = 'xuwen_fuhui_pick'

const ASK_FUHUI_CATEGORY = 'xuwen_fuhui_category'

const ASK_FUHUI_NAME = 'xuwen_fuhui_name'

const ASK_FUHUI_TARGET = 'xuwen_fuhui_target'

const ASK_FUHUI_DRAW = 'xuwen_fuhui_draw'

const FUHUI_BASIC_NAMES: Array<{ name: string; label: string }> = [
    { name: BasicCardName.ATTACK, label: '【杀】' },
    { name: BasicCardName.FIRE_SLASH, label: '火【杀】' },
    { name: BasicCardName.THUNDER_SLASH, label: '雷【杀】' },
    { name: BasicCardName.PEACH, label: '【桃】' },
    { name: BasicCardName.WINE, label: '【酒】' },
]

const FUHUI_TRICK_NAMES: Array<{ name: string; label: string }> = [
    { name: TrickCardName.DRAW_TWO, label: '【无中生有】' },
    { name: TrickCardName.DISMANTLE, label: '【过河拆桥】' },
    { name: TrickCardName.STEAL, label: '【顺手牵羊】' },
    { name: TrickCardName.DUEL, label: '【决斗】' },
    { name: TrickCardName.BARBARIANS, label: '【南蛮入侵】' },
    { name: TrickCardName.ARROWS, label: '【万箭齐发】' },
    { name: TrickCardName.PEACH_GARDEN, label: '【桃园结义】' },
    { name: TrickCardName.HARVEST, label: '【五谷丰登】' },
    { name: TrickCardName.BORROW_SWORD, label: '【借刀杀人】' },
    { name: TrickCardName.FIRE_ATTACK, label: '【火攻】' },
    { name: TrickCardName.IRON_CHAIN, label: '【铁索连环】' },
]

function fuhuiOptions(cat: 'basic' | 'trick'): Array<{ action: string; label: string }> {
    return (cat === 'trick' ? FUHUI_TRICK_NAMES : FUHUI_BASIC_NAMES)
        .map(x => ({ action: x.name, label: x.label }))
}

function fuhuiCategoryOfName(name: string): 'basic' | 'trick' {
    return FUHUI_BASIC_NAMES.some(x => x.name === name) ? 'basic' : 'trick'
}

const runFuhui: SkillHandler = (state, general) => {
    if (!hasSkill(general, XUWEN_FUHUI)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) {
        return { error: '【赋绘】只能在你的出牌阶段发动' }
    }
    if (general.hand.length < 2) return { error: '【赋绘】：至少需要两张手牌' }
    {
        const curTurn = state.turnSerial ?? 0
        const usedNames = general.xuwenFuhuiTurn === curTurn ? (general.xuwenFuhuiNames ?? []) : []
        const anyBasic = FUHUI_BASIC_NAMES.some(x => !usedNames.includes(x.name))
        const anyTrick = FUHUI_TRICK_NAMES.some(x => !usedNames.includes(x.name))
        if (!anyBasic && !anyTrick) return { error: '【赋绘】：本回合所有牌名均已使用过' }
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: ASK_FUHUI_PICK, skillName: '赋绘',
            description: '选择两张手牌，将这两张手牌当作任意一张基本牌或普通锦囊牌使用',
            count: 2, mode: 'xuwen_fuhui_pick',
            candidateCardIds: general.hand.map(c => c.id),
            xuwen_fuhui_cardIds: [],
        },
    })
    addLog(state, `【${getGeneralName(general)}】发动【赋绘】`)
    return undefined
}

function beginFuhuiName(state: GameState, general: GeneralInstance, name: string, cardIds: string[]): void {
    const pairKey = (() => {
        const cs = cardIds.map(id => general.hand.find(c => c.id === id)?.suit ?? '').sort().join('-')
        return cs
    })()
    const turn = state.turnSerial ?? 0
    if (general.xuwenFuhuiTurn !== turn) {
        general.xuwenFuhuiTurn = turn
        general.xuwenFuhuiNames = []
        general.xuwenFuhuiPairs = []
    }
    const pairNew = !(general.xuwenFuhuiPairs ?? []).includes(pairKey)
    const cat = fuhuiCategoryOfName(name)
    if (cat === 'basic' && isSlashName(name)) {
        const cands = engineDeps().slashTargetIndices(state, general)
        if (cands.length === 0) { addLog(state, '【赋绘】没有合法的【杀】目标'); return }
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_CHOOSE_TARGET,
            targetGeneralIndex: indexOfGeneral(state, general),
            context: {
                skillId: ASK_FUHUI_TARGET, skillName: '赋绘',
                description: `选择${name === 'attack' ? '【杀】' : name === 'fire_slash' ? '火【杀】' : '雷【杀】'}的目标`,
                candidateIndices: cands,
                xuwen_fuhui_name: name,
                xuwen_fuhui_cardIds: cardIds,
                xuwen_fuhui_pairNew: pairNew,
            },
        })
        return
    }
    if (cat === 'basic') {
        finishFuhui(state, general, name, cardIds, -1, pairNew)
        return
    }
    const trickName = name as TrickCardName
    const cands = engineDeps().trickTargetIndices(state, general, trickName)
    if (cands.length === 0) {
        finishFuhui(state, general, name, cardIds, -1, pairNew)
        return
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: ASK_FUHUI_TARGET, skillName: '赋绘',
            description: '选择锦囊牌的目标',
            candidateIndices: cands,
            xuwen_fuhui_name: name,
            xuwen_fuhui_cardIds: cardIds,
            xuwen_fuhui_pairNew: pairNew,
        },
    })
}

function finishFuhui(
    state: GameState,
    general: GeneralInstance,
    name: string,
    cardIds: string[],
    targetIdx: number,
    pairNew: boolean,
): void {
    const turn = state.turnSerial ?? 0
    if (general.xuwenFuhuiTurn !== turn) {
        general.xuwenFuhuiTurn = turn
        general.xuwenFuhuiNames = []
        general.xuwenFuhuiPairs = []
    }
    if ((general.xuwenFuhuiNames ?? []).includes(name)) {
        addLog(state, `【赋绘】本回合已使用过此牌名`)
        return
    }
    const rows = cardIds.map(id => general.hand.find(c => c.id === id)).filter((c): c is Card => !!c)
    if (rows.length !== 2) return
    const pairKey = rows.map(c => c.suit).sort().join('-')
    const pairNewNow = !(general.xuwenFuhuiPairs ?? []).includes(pairKey)
    const cat = fuhuiCategoryOfName(name)
    // 记录以本次实际使用的花色组合为准
    general.xuwenFuhuiNames = [...(general.xuwenFuhuiNames ?? []), name]
    if (pairNewNow) general.xuwenFuhuiPairs = [...(general.xuwenFuhuiPairs ?? []), pairKey]
    const suit = rows[0].suit
    const value = rows[0].value ?? 1
    for (const c of rows) {
        const pos = general.hand.findIndex(h => h.id === c.id)
        if (pos >= 0) discardCardsOf(state, general, [general.hand.splice(pos, 1)[0]])
    }
    const virtualCard = {
        id: `xuwen_fuhui_${turn}_${name}_${rows[0].id}`,
        name: cat === 'basic' ? (name as BasicCardName) : (name as TrickCardName),
        category: cat === 'basic' ? CardCategory.BASIC : CardCategory.TRICK,
        trickType: cat === 'trick' ? TrickType.INSTANT : undefined,
        suit,
        value,
        virtual: true,
    } as unknown as Card
    general.hand.push(virtualCard)
    const virtualIdx = general.hand.length - 1
    const targets = targetIdx >= 0 && state.generals[targetIdx]?.alive
        ? [state.generals[targetIdx]]
        : (cat === 'basic' && (name === BasicCardName.PEACH || name === BasicCardName.WINE) ? [general] : [])
    const res = engineDeps().dispatchCardUse(state, general, virtualCard, virtualIdx, targets)
    if (res && 'error' in res) {
        addLog(state, `【赋绘】${res.error}`)
        const vi = general.hand.findIndex(c => c.id === virtualCard.id)
        if (vi >= 0) general.hand.splice(vi, 1)
        general.xuwenFuhuiNames = (general.xuwenFuhuiNames ?? []).filter(x => x !== name)
        return
    }
    addLog(state, `【${getGeneralName(general)}】【赋绘】将两张手牌当作${cat === 'basic' ? '基本牌' : '普通锦囊牌'}使用`)
    if (pairNewNow) {
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: indexOfGeneral(state, general),
            context: {
                skillId: ASK_FUHUI_DRAW, skillName: '赋绘',
                description: '两张手牌的花色组合为本回合首次，可摸一张牌',
                options: [
                    { action: 'confirm', label: '摸一张牌' },
                    { action: 'decline', label: '不摸' },
                ],
            },
        })
    }
}

// ── 摹画 ──
const ASK_MOHUA = 'xuwen_mohua_ask'

function performMohua(state: GameState, owner: GeneralInstance, actor: GeneralInstance, rec: {
    name: string; suit: string; value: number; targets: number[]; category: string
}): void {
    if (!actor.alive) return
    const aliveTargets = rec.targets.filter(i => state.generals[i]?.alive)
    if (isSlashName(rec.name)) {
        let targetIdx = aliveTargets.find(i => state.generals[i] !== actor)
        if (targetIdx === undefined) {
            targetIdx = state.generals.findIndex((g, i) => g.alive && g !== actor && i >= 0)
        }
        if (targetIdx === undefined || targetIdx < 0) return
        const res = engineDeps().useVirtualSlash(state, actor, targetIdx, { label: '【摹画】', noRange: true, noLimit: true })
        if (res && 'error' in res) { addLog(state, `【摹画】${res.error}`); return }
        if (aliveTargets.includes(targetIdx)) {
            const n = drawCardsToHand(state, owner, 1)
            addLog(state, `【${getGeneralName(owner)}】【摹画】目标相同，摸${n}张牌`)
        }
        return
    }
    if (rec.category === String(CardCategory.BASIC)) {
        if (rec.name === String(BasicCardName.PEACH)) {
            if (actor.hp < actor.maxHp) recoverHp(state, actor, 1)
            const n = drawCardsToHand(state, owner, 1)
            addLog(state, `【${getGeneralName(owner)}】【摹画】视为【${getGeneralName(actor)}】使用【桃】，摸${n}张牌`)
        }
        return
    }
    const name = rec.name as TrickCardName
    if (name === TrickCardName.DRAW_TWO || name === TrickCardName.PEACH_GARDEN
        || name === TrickCardName.HARVEST || name === TrickCardName.BARBARIANS
        || name === TrickCardName.ARROWS) {
        engineDeps().executeVirtualTrick(state, actor, name, rec.suit as CardSuit, rec.value, [], false)
        if (aliveTargets.length > 0) {
            const n = drawCardsToHand(state, owner, aliveTargets.length)
            addLog(state, `【${getGeneralName(owner)}】【摹画】目标相同，摸${n}张牌`)
        }
        return
    }
    if (aliveTargets.length === 0) return
    engineDeps().executeVirtualTrick(state, actor, name, rec.suit as CardSuit, rec.value, [aliveTargets[0]], false)
    const n = drawCardsToHand(state, owner, 1)
    addLog(state, `【${getGeneralName(owner)}】【摹画】目标相同，摸${n}张牌`)
}

// ═════════════════════════════════════════════════════════════
// SP文聘：庇部 / 金汤
// ═════════════════════════════════════════════════════════════

const ASK_BIBU_CONFIRM = 'wenpin_sp_bibu_confirm'

const ASK_BIBU_PICK = 'wenpin_sp_bibu_pick'

function resumeBibuUse(
    state: GameState,
    pendingCtxObj: Record<string, any>,
    newTargetIndex?: number,
): void {
    const user = state.generals[Number(pendingCtxObj.wenpin_sp_bibu_user ?? -1)]
    const cardId = String(pendingCtxObj.wenpin_sp_bibu_cardId ?? '')
    const origTargetIdx = Number(pendingCtxObj.wenpin_sp_bibu_target ?? -1)
    if (!user) return
    let idx = user.hand.findIndex(c => c.id === cardId)
    let card: Card | undefined = idx >= 0 ? user.hand[idx] : state.discard.find(c => c.id === cardId)
    if (!card) return
    if (idx < 0) idx = Number(pendingCtxObj.wenpin_sp_bibu_cardIdx ?? -1)
    const finalIdx = newTargetIndex ?? origTargetIdx
    const finalTarget = state.generals[finalIdx]
    if (!finalTarget?.alive) return
    ;(card as unknown as { __wenpinSpBibu?: boolean }).__wenpinSpBibu = true
    engineDeps().dispatchCardUse(state, user, card, idx, [finalTarget])
}

registerDamagePreventHook('keshou', 60, (ctx) => {
    const { state, attacker, target, amount, damageCardId, opts, resume } = ctx
    if (amount <= 0 || !attacker || attacker === target) return false
    if (opts?.skipWangzu) return false
    if (!target.alive || !hasSkill(target, CHENDENG_WANGZU)) return false
    if (target.hand.length === 0) return false
    const turn = state.turnSerial ?? 0
    if (target.chendengSpWangzuTurn === turn) return false
    target.chendengSpWangzuTurn = turn
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, target),
        context: {
            skillId: CHENDENG_WANGZU, skillName: '望族',
            description: `受到【${getGeneralName(attacker)}】造成的伤害：可弃置一张手牌，令此伤害-1`,
            options: [
                { action: 'confirm', label: '弃一张手牌，伤害-1' },
                { action: 'decline', label: '不发动' },
            ],
            chendeng_sp_wangzu_attacker: indexOfGeneral(state, attacker),
            chendeng_sp_wangzu_target: indexOfGeneral(state, target),
            chendeng_sp_wangzu_amount: amount,
            chendeng_sp_wangzu_cardId: damageCardId,
            chendeng_sp_wangzu_opts: resume({ skipWangzu: true }),
        },
    })
    addLog(state, `【${getGeneralName(target)}】可发动【望族】`)
    return true
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, CHENDENG_WANGZU, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, CHENDENG_WANGZU)
    state.pendingResponseQueue.shift()
    const action = String((data as { action?: string }).action ?? '')
    if (action !== 'confirm' || general.hand.length === 0) {
        const attacker = state.generals[ctx.chendeng_sp_wangzu_attacker ?? -1]
        const target = state.generals[ctx.chendeng_sp_wangzu_target ?? -1]
        const amount = ctx.chendeng_sp_wangzu_amount ?? 0
        if (attacker && target?.alive && amount > 0) {
            dealDamage(state, attacker, target, amount, ctx.chendeng_sp_wangzu_cardId, ctx.chendeng_sp_wangzu_opts)
        }
        return
    }
    askPickCard(state, general, ASK_WANGZU_PICK, '望族', '弃置一张手牌，令此伤害-1', {
        count: 1,
        mode: 'chendeng_sp_wangzu',
        candidateCardIds: general.hand.map(c => c.id),
        extra: {
            chendeng_sp_wangzu_attacker: ctx.chendeng_sp_wangzu_attacker,
            chendeng_sp_wangzu_target: ctx.chendeng_sp_wangzu_target,
            chendeng_sp_wangzu_amount: ctx.chendeng_sp_wangzu_amount,
            chendeng_sp_wangzu_cardId: ctx.chendeng_sp_wangzu_cardId,
            chendeng_sp_wangzu_opts: ctx.chendeng_sp_wangzu_opts,
        },
        immediate: true,
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, ASK_WANGZU_PICK, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, CHENDENG_WANGZU)
    state.pendingResponseQueue.shift()
    const ids = (data.cardIds as string[] | undefined) ?? (data.cardId ? [String(data.cardId)] : [])
    const id = ids[0]
    const card = id ? general.hand.find(c => c.id === id) : undefined
    const attacker = state.generals[ctx.chendeng_sp_wangzu_attacker ?? -1]
    const target = state.generals[ctx.chendeng_sp_wangzu_target ?? -1]
    const baseAmount = ctx.chendeng_sp_wangzu_amount ?? 0
    let amount = baseAmount
    if (card) {
        const pos = general.hand.findIndex(c => c.id === card.id)
        if (pos >= 0) discardCardsOf(state, general, [general.hand.splice(pos, 1)[0]])
        amount = Math.max(0, baseAmount - 1)
        addLog(state, `【${getGeneralName(general)}】【望族】弃置${cardFullName(card)}，令此伤害-1（${baseAmount}→${amount}）`)
    }
    if (attacker && target?.alive && amount > 0) {
        dealDamage(state, attacker, target, amount, ctx.chendeng_sp_wangzu_cardId, ctx.chendeng_sp_wangzu_opts)
    }
}) as ResponseHandler)

const PANGTONG_LUANSUO = 'pangtong_shen_luansuo'

const PANGTONG_FENGLIAO = 'pangtong_shen_fengliao'

const PANGTONG_KUNYU = 'pangtong_shen_kunyu'

const LEJIU_CUIJIN = 'lejiu_cuijin'

const ASK_LEJIU_CUIJIN_PICK = 'lejiu_cuijin_pick'

function handAndEquipCards(g: GeneralInstance): Card[] {
    return [...g.hand, ...Object.values(g.equip).filter((c): c is Card => !!c)]
}

function isFireDamageCard(c: Card): boolean {
    if (String(c.name) === String(TrickCardName.FIRE_ATTACK)) return true
    if (String(c.name) === String(BasicCardName.FIRE_SLASH)) return true
    if (String(c.name) === String(BasicCardName.ATTACK) && c.nature === 'fire') return true
    return false
}

// ═════════════════════════════════════════════════════════════
// 乐就：催进
// ═════════════════════════════════════════════════════════════

function isCuijinCard(card: Card): boolean {
    if (isSlashName(String(card.name))) return true
    return String(card.name) === String(TrickCardName.DUEL)
}

function cuijinMarksOf(owner: GeneralInstance) {
    return owner.lejiuCuijinMarks ?? []
}

function ensureCuijinMark(owner: GeneralInstance, cardId: string, userIndex: number, targetIndices: number[]): void {
    const marks = [...cuijinMarksOf(owner)]
    if (marks.some(m => m.cardId === cardId)) return
    marks.push({ cardId, userIndex, targetIndices: [...targetIndices], penalized: [] })
    owner.lejiuCuijinMarks = marks.slice(-30)
}

function resumeCuijinCard(state: GameState, ctx: ReturnType<typeof pendingCtx>, boosted: boolean): void {
    const owner = state.generals[Number(ctx.lejiu_cuijin_ownerIndex ?? -1)]
    const userIndex = Number(ctx.lejiu_cuijin_userIndex ?? -1)
    const user = state.generals[userIndex]
    const cardId = String(ctx.lejiu_cuijin_cardId ?? '')
    const targetIndices = ctx.lejiu_cuijin_targetIndices ?? []
    if (!user?.alive || !cardId) return
    let card = user.hand.find(c => c.id === cardId) ?? virtualCardRegistry.get(cardId)
    if (!card) {
        const snap = ctx.lejiu_cuijin_card
        if (snap) {
            card = { ...snap }
            virtualCardRegistry.set(card.id, card)
        }
    }
    if (!card) return
    if (boosted && owner?.alive) {
        ensureCuijinMark(owner, cardId, userIndex, targetIndices)
        addLog(state, `【${getGeneralName(owner)}】【催进】令此牌对目标角色造成的伤害+1`)
    }
    const targets = targetIndices
        .map(i => state.generals[i])
        .filter((g): g is GeneralInstance => !!g && g.alive)
    const idx = user.hand.findIndex(c => c.id === cardId)
    const resumeExtra: Record<string, unknown> = { ...(ctx.lejiu_cuijin_extra ?? {}), __lejiuResume: true }
    const dispatch = engineDeps().dispatchCardUse as unknown as (
        state: GameState,
        general: GeneralInstance,
        card: Card,
        cardIdx: number,
        targets: GeneralInstance[],
        extra?: Record<string, unknown>,
    ) => { error: string } | void
    const res = dispatch(state, user, card, idx, targets, resumeExtra)
    if (res && 'error' in res) addLog(state, `【${getGeneralName(user)}】${res.error}`)
}

function notifyCuijinPenalty(state: GameState, cardId: string, targetIdx: number): void {
    if (!cardId || targetIdx < 0) return
    for (const owner of state.generals) {
        if (!owner.alive || !hasSkill(owner, LEJIU_CUIJIN)) continue
        const mark = cuijinMarksOf(owner).find(m => m.cardId === cardId)
        if (!mark) continue
        if (mark.targetIndices.length > 0 && !mark.targetIndices.includes(targetIdx)) continue
        if (mark.penalized.includes(targetIdx)) continue
        mark.penalized.push(targetIdx)
        const user = state.generals[mark.userIndex]
        const drawn = drawForGeneral(state, owner, 2)
        owner.hand.push(...drawn)
        addLog(state, `【${getGeneralName(owner)}】【催进】此牌被无效或抵消，${getGeneralName(owner)}摸两张牌并对【${user ? getGeneralName(user) : '使用者'}】造成1点伤害`)
        if (user?.alive) dealDamage(state, owner, user, 1)
        return
    }
}

/** 鹍浴②：濒死求桃结束仍未脱离濒死 → 移出一张火属性伤害牌，体力调整至1；返回是否已救回 */
export function resolvePangtongShenKunyu(state: GameState, general: GeneralInstance): boolean {
    if (!general?.alive || general.hp > 0) return false
    if (!hasSkill(general, PANGTONG_KUNYU)) return false
    const pool: Array<{ zone: 'deck' | 'discard'; card: Card }> = []
    for (const c of state.deck) if (isFireDamageCard(c)) pool.push({ zone: 'deck', card: c })
    for (const c of getDiscardPileCards(state)) if (isFireDamageCard(c)) pool.push({ zone: 'discard', card: c })
    if (pool.length > 0) {
        const pick = pool[randomInt(pool.length)]
        const arr = pick.zone === 'deck' ? state.deck : state.discard
        const i = arr.findIndex(c => c.id === pick.card.id)
        if (i >= 0) arr.splice(i, 1)
        addLog(state, `【${getGeneralName(general)}】【鹍浴】将${cardFullName(pick.card)}永久移出游戏，体力值调整至1点`)
    } else {
        addLog(state, `【${getGeneralName(general)}】【鹍浴】将体力值调整至1点`)
    }
    general.maxHp = 1
    general.hp = 1
    return true
}

registerDyingDeathInterceptHook(30, (state, dying) => resolvePangtongShenKunyu(state, dying))

const XUSHI_WENGUA = 'xushi_wengua'

const XUSHI_WENGUA_GIVE = 'xushi_wengua_give'

const XUSHI_WENGUA_PLACE = 'xushi_wengua_place'

const XUSHI_FUZHU = 'xushi_fuzhu'

const XUSHI_FUZHU_NEXT = 'xushi_fuzhu_next'

const ZHANGBU_CHENGXIONG = 'zhangbu_chengxiong'

const ZHANGBU_CHENGXIONG_DISCARD = 'zhangbu_chengxiong_discard'

const ZHANGBU_WANGZHUAN = 'zhangbu_wangzhuan'

const ZHUZHI_SP_ANGUO = 'zhuzhi_sp_anguo'

const ZHUZHI_SP_FENGZHI = 'zhuzhi_sp_fengzhi'

const ZHUZHI_SP_FENGZHI_TAKE = 'zhuzhi_sp_fengzhi_take'

const ZHUZHI_SP_FENGZHI_DISCARD = 'zhuzhi_sp_fengzhi_discard'

function cardColor(card: Card | undefined): 'red' | 'black' | undefined {
    if (!card) return undefined
    if (card.suit === CardSuit.HEART || card.suit === CardSuit.DIAMOND) return 'red'
    if (card.suit === CardSuit.SPADE || card.suit === CardSuit.CLUB) return 'black'
    return undefined
}

function areaCardCount(g: GeneralInstance): number {
    return g.hand.length + Object.values(g.equip).filter((c): c is Card => !!c).length
}

function drawOneFromDeckEnd(state: GameState, general: GeneralInstance, fromBottom: boolean): void {
    if (!general.alive) return
    if (fromBottom) {
        if (state.deck.length === 0) return
        const card = state.deck.pop()!
        general.hand.push(card)
        addLog(state, `【${getGeneralName(general)}】从牌堆底摸一张牌（${cardFullName(card)}）`)
    } else {
        const drawn = drawForGeneral(state, general, 1)
        general.hand.push(...drawn)
        addLog(state, `【${getGeneralName(general)}】从牌堆顶摸一张牌`)
    }
}

function fuzhuShuffleDeck(state: GameState, owner: GeneralInstance): void {
    shuffleInPlace(state.deck)
    addLog(state, `【${getGeneralName(owner)}】【伏诛】洗牌`)
}

function runFuzhuStep(
    state: GameState,
    owner: GeneralInstance,
    targetIdx: number,
    cards: Card[],
    from: number,
): void {
    const target = state.generals[targetIdx]
    let i = from
    while (i < cards.length) {
        const card = cards[i]
        if (!owner.alive || !target?.alive) break
        owner.hand.push(card)
        const handIdx = owner.hand.findIndex((c) => c.id === card.id)
        const slashUsedBefore = state.attackUsedThisTurn
        const slashLimitBefore = owner.slashLimitDelta ?? 0
        owner.slashLimitDelta = slashLimitBefore + 1
        card.noRange = true
        const outcome = dispatchCardUse(state, owner, card, handIdx, [target])
        delete card.noRange
        owner.slashLimitDelta = slashLimitBefore
        state.attackUsedThisTurn = Math.min(state.attackUsedThisTurn, slashUsedBefore)
        if (outcome && 'error' in outcome) {
            const backIdx = owner.hand.findIndex((c) => c.id === card.id)
            if (backIdx >= 0) owner.hand.splice(backIdx, 1)
            addLog(state, `【${getGeneralName(owner)}】【伏诛】的${cardFullName(card)}不能使用（${outcome.error}）`)
            state.deck.push(...cards.slice(i))
            fuzhuShuffleDeck(state, owner)
            return
        }
        addLog(state, `【${getGeneralName(owner)}】【伏诛】对【${getGeneralName(target)}】使用${cardFullName(card)}`)
        if (state.pendingResponseQueue.length > 0) {
            state.pendingResponseQueue.push({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: indexOfGeneral(state, owner),
                context: {
                    autoExecute: true,
                    skillId: XUSHI_FUZHU_NEXT,
                    xushi_fuzhu_owner: indexOfGeneral(state, owner),
                    xushi_fuzhu_target: targetIdx,
                    xushi_fuzhu_cards: cards,
                    xushi_fuzhu_next: i + 1,
                },
            })
            return
        }
        i++
    }
    if (i < cards.length) {
        state.deck.push(...cards.slice(i))
    }
    fuzhuShuffleDeck(state, owner)
}

// ═════════════════════════════════════════════════════════════
// 张布 · 惩凶
// ═════════════════════════════════════════════════════════════

/** 使用锦囊牌仅指定其他角色为目标后：询问是否发动惩凶 */
function maybeZhangbuChengxiongDeclared(
    state: GameState,
    general: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
): void {
    if (!general?.alive || !hasSkill(general, ZHANGBU_CHENGXIONG)) return
    if (card.category !== CardCategory.TRICK) return
    if (targets.length === 0) return
    if (!targets.every((t) => t && t !== general)) return
    const x = general.cardsUsedPhaseCount ?? 1
    const color = cardColor(card)
    askSkill(
        state,
        general,
        ZHANGBU_CHENGXIONG,
        '惩凶',
        `你可以选择一名牌数大于等于${x}的角色，然后弃置其一张牌；若此牌颜色与使用的锦囊牌颜色相同，你对其造成1点伤害`,
        { zhangbu_chengxiong_x: x, zhangbu_chengxiong_color: color ?? '' },
        true,
    )
}

// ═════════════════════════════════════════════════════════════
// SP朱治 · 安国
// ═════════════════════════════════════════════════════════════

function attackRangeCount(state: GameState, target: GeneralInstance): number {
    let count = 0
    for (const other of state.generals) {
        if (!other.alive || other === target) continue
        if (getAttackRange(target, other, state.generals).inRange) count++
    }
    return count
}

// ═════════════════════════════════════════════════════════════
// SP朱治 · 奉贽
// ═════════════════════════════════════════════════════════════

/** 一名其他角色手牌数增加时：SP朱治选择令其交一张牌或弃两张牌（每回合对每名角色限一次） */
function maybeZhuzhiSpFengzhiIncrease(state: GameState, receiver: GeneralInstance): void {
    if (!receiver?.alive) return
    const receiverIdx = indexOfGeneral(state, receiver)
    const holder = state.generals.find((g) => g.alive && g !== receiver && hasSkill(g, ZHUZHI_SP_FENGZHI))
    if (!holder) return
    const key = `${state.turnSerial ?? 0}:${receiverIdx}`
    if ((holder.zhuzhiSpFengzhiKeys ?? []).includes(key)) return
    if (state.pendingResponseQueue.some((p) => {
        const ctx = pendingCtx(p)
        return (ctx.skillId === ZHUZHI_SP_FENGZHI || ctx.skillId === ZHUZHI_SP_FENGZHI_TAKE || ctx.skillId === ZHUZHI_SP_FENGZHI_DISCARD)
            && ctx.zhuzhi_sp_fengzhi_key === key
    })) return
    const own = ownPickableIds(receiver, true)
    const options: Array<{ action: string; label: string }> = []
    if (own.length >= 1) options.push({ action: 'take', label: '令其交给你一张牌' })
    if (own.length >= 2) options.push({ action: 'discard', label: '令其弃置两张牌' })
    if (options.length === 0) return
    holder.zhuzhiSpFengzhiKeys = [...(holder.zhuzhiSpFengzhiKeys ?? []), key]
    askSkill(
        state,
        holder,
        ZHUZHI_SP_FENGZHI,
        '奉贽',
        `【${getGeneralName(receiver)}】手牌数增加：选择一项`,
        {
            options,
            zhuzhi_sp_fengzhi_target: receiverIdx,
            zhuzhi_sp_fengzhi_owner: indexOfGeneral(state, holder),
            zhuzhi_sp_fengzhi_key: key,
        },
        true,
    )
}

// ═════════════════════════════════════════════════════════════
// 张布 · 妄专
// ═════════════════════════════════════════════════════════════

registerDamageAftershock('afterDamageSettled', 80, ({ state, attacker, target, amount, damageCardId }) => {
    if (amount <= 0) return
    const owner = state.generals.find((g) => g.alive && hasSkill(g, ZHANGBU_WANGZHUAN)
        && (g === attacker || g === target))
    if (!owner) return
    const srcCard = damageCardId
        ? (findCardAnywhere(state, damageCardId) ?? virtualCardRegistry.get(damageCardId))
        : undefined
    if (srcCard && !srcCard.virtual) return
    if (state.pendingResponseQueue.some((p) => p.context?.skillId === ZHANGBU_WANGZHUAN)) return
    askSkill(
        state,
        owner,
        ZHANGBU_WANGZHUAN,
        '妄专',
        '你受到或造成了没有对应实体牌的伤害，可以摸一张牌，然后当前回合角色本回合非锁定技失效',
        {},
        true,
    )
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ZHANGBU_WANGZHUAN, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (String((data as any)?.action ?? 'confirm') === 'decline') return
    if (!general?.alive || !hasSkill(general, ZHANGBU_WANGZHUAN)) return
    const drawn = drawForGeneral(state, general, 1)
    general.hand.push(...drawn)
    const current = state.generals[state.activeGeneralIndex]
    if (current?.alive) current.yijueNoSkillTurn = state.turnSerial
    addLog(state, `【${getGeneralName(general)}】【妄专】摸一张牌${current ? `，【${getGeneralName(current)}】本回合非锁定技失效` : ''}`)
}) as ResponseHandler)

// ═════════════════════════════════════════════════════════════
// 仓慈【清约】
// ═════════════════════════════════════════════════════════════

const CANGCI_QINGYUE = 'cangci_qingyue'

const CANGCI_QINGYUE_DISCARD = 'cangci_qingyue_discard'

registerDamagePreventHook('keshou', 70, (ctx) => {
    const { state, attacker, target, amount, damageCardId, opts, resume } = ctx
    if (opts?.skipQingyue || amount <= 0) return false
    if (!target?.alive || !hasSkill(target, CANGCI_QINGYUE)) return false
    const turn = state.turnSerial ?? 0
    if (target.cangciQingyueTurn === turn) return false
    if (!attacker?.alive) return false
    if (attacker.hand.length <= target.hand.length) return false
    // 摸一张牌后须能弃置两张牌（手牌或装备区）
    if (ownPickableIds(target, true).length + 1 < 2) return false
    if (state.pendingResponseQueue.some((p) => {
        const c = pendingCtx(p)
        return c.skillId === CANGCI_QINGYUE && p.targetGeneralIndex === indexOfGeneral(state, target)
    })) return false
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, target),
        context: {
            skillId: CANGCI_QINGYUE,
            skillName: '清约',
            description: `受到${amount}点伤害，伤害来源手牌数大于你，可以摸一张牌并弃置两张牌，防止此伤害`,
            options: [
                { action: 'confirm', label: '摸一张牌并弃置两张牌，防止此伤害' },
                { action: 'decline', label: '不发动' },
            ],
            cangci_qingyue_amount: amount,
            cangci_qingyue_attacker: indexOfGeneral(state, attacker),
            cangci_qingyue_cardId: damageCardId ?? '',
            cangci_qingyue_resumeOpts: resume({ skipQingyue: true }) as Record<string, unknown>,
        },
    })
    addLog(state, `【${getGeneralName(target)}】可发动【清约】防止此伤害`)
    return true
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, CANGCI_QINGYUE, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, CANGCI_QINGYUE)
    state.pendingResponseQueue.shift()
    const target = state.generals[pending.targetGeneralIndex ?? state.generals.indexOf(general)] ?? general
    const amount = ctx.cangci_qingyue_amount ?? 1
    const action = String((data as { action?: string }).action ?? '')
    if (action === 'confirm' && target?.alive && hasSkill(target, CANGCI_QINGYUE)) {
        target.cangciQingyueTurn = state.turnSerial ?? 0
        const drawn = drawForGeneral(state, target, 1)
        target.hand.push(...drawn)
        addLog(state, `【${getGeneralName(target)}】【清约】摸${drawn.length}张牌，防止此伤害并须弃置两张牌`)
        const ok = pushPickOwnCardAsk(state, target, {
            skillId: CANGCI_QINGYUE_DISCARD,
            skillName: '清约',
            description: '弃置两张牌防止此伤害',
            count: 2,
            allowEquip: true,
            extraContext: { cangci_qingyue_amount: amount },
        })
        if (!ok) {
            const cards: Card[] = []
            for (const id of ownPickableIds(target, true).slice(0, 2)) {
                const detached = detachCardFromHandOrEquip(state, target, id)
                if (!('error' in detached)) cards.push(detached as Card)
            }
            discardCardsOf(state, target, cards)
        }
        return
    }
    const attacker = state.generals[ctx.cangci_qingyue_attacker ?? -1] ?? null
    const opts = ctx.cangci_qingyue_resumeOpts ?? {}
    dealDamage(state, attacker, target, amount,
        ctx.cangci_qingyue_cardId, { ...opts, skipQingyue: true } as any)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, CANGCI_QINGYUE_DISCARD, ((state, general, pending, data) => {
    const picked = takePickedCardIds(general, pending, data, true)
    if ('error' in picked) return { error: picked.error }
    const cards: Card[] = []
    for (const id of picked.ids) {
        const detached = detachCardFromHandOrEquip(state, general, id)
        if ('error' in detached) {
            for (const c of cards) general.hand.push(c)
            return { error: detached.error }
        }
        cards.push(detached as Card)
    }
    state.pendingResponseQueue.shift()
    discardCardsOf(state, general, cards)
    addLog(state, `【${getGeneralName(general)}】【清约】弃置${cards.map((c) => cardFullName(c)).join('、')}，防止此伤害`)
}) as ResponseHandler)

// ═════════════════════════════════════════════════════════════
// 势程普 · 蔽扦
// ═════════════════════════════════════════════════════════════

const CHENGPU_BIQIAN = 'chengpu_shi_biqian'

registerDamagePreHook('jinjian', 20, (ctx: DamagePreCtx) => {
    const { state, attacker, target, amount, damageCardId, opts, staticDone, resume } = ctx
    if (amount.value <= 0 || !opts?.fromSlash) return false
    if (staticDone.has('chengpu_biqian')) return false
    const owner = state.generals.find((g) => g.alive && hasSkill(g, CHENGPU_BIQIAN))
    if (!owner) return false
    const canSelf = owner.hand.length > owner.hp
    const canTarget = target.alive && target.hand.length > target.hp
    if (!canSelf && !canTarget) return false
    if (state.pendingResponseQueue.some((p) => p.context?.skillId === CHENGPU_BIQIAN)) return true
    const options: Array<{ action: string; label: string }> = []
    if (canSelf) options.push({ action: 'self', label: `令自己弃置至${owner.hp}张手牌` })
    if (canTarget) options.push({ action: 'target', label: `令【${getGeneralName(target)}】弃置至${target.hp}张手牌` })
    if (options.length === 1) options.unshift({ action: 'confirm', label: '发动【蔽扦】' })
    options.push({ action: 'decline', label: '不发动' })
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, owner),
        context: {
            skillId: CHENGPU_BIQIAN,
            skillName: '蔽扦',
            description: '一名角色受到【杀】造成的伤害：可令你或者其将手牌数弃置至当前体力值，然后令此伤害-1',
            options,
            chengpu_shi_biqian_owner: indexOfGeneral(state, owner),
            chengpu_shi_biqian_attacker: attacker ? indexOfGeneral(state, attacker) : -1,
            chengpu_shi_biqian_target: indexOfGeneral(state, target),
            chengpu_shi_biqian_amount: amount.value,
            chengpu_shi_biqian_card_id: damageCardId,
            chengpu_shi_biqian_opts: resume(),
        },
    })
    return true
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, CHENGPU_BIQIAN, ((state, _general, pending, data) => {
    const ctx = skillPendingCtx(pending, CHENGPU_BIQIAN)
    state.pendingResponseQueue.shift()
    const owner = state.generals[ctx.chengpu_shi_biqian_owner ?? -1]
    const target = state.generals[ctx.chengpu_shi_biqian_target ?? -1]
    const attacker = state.generals[ctx.chengpu_shi_biqian_attacker ?? -1]
    if (!target?.alive) return
    const action = String(data.action ?? 'decline')
    const baseOpts = { ...(ctx.chengpu_shi_biqian_opts ?? {}) }
    const applied = new Set<string>((baseOpts.staticApplied as string[] | undefined) ?? [])
    applied.add('chengpu_biqian')
    const continueDamage = (value: number): void => {
        const finalOpts = { ...baseOpts, staticApplied: [...applied] }
        dealDamage(state, attacker?.alive ? attacker : null, target, value,
            ctx.chengpu_shi_biqian_card_id, finalOpts as any)
    }
    if (action === 'decline') {
        continueDamage(Math.max(0, ctx.chengpu_shi_biqian_amount ?? 1))
        return
    }
    let chosen: GeneralInstance | undefined
    if (action === 'self' && owner?.alive && owner.hand.length > owner.hp) chosen = owner
    else if (action === 'target' && target.alive && target.hand.length > target.hp) chosen = target
    else if (action === 'confirm') {
        if (owner?.alive && owner.hand.length > owner.hp) chosen = owner
        else if (target.alive && target.hand.length > target.hp) chosen = target
    }
    if (chosen) {
        const excess = chosen.hand.length - chosen.hp
        if (excess > 0) {
            // 具体弃哪几张由被令弃置者本人选择（人工选牌；AI 走 ai-respond-skill-pick 分支）
            askPickCard(state, chosen, 'chengpu_shi_biqian_pick', '蔽扦',
                `手牌数大于体力值：弃置${excess}张手牌至${chosen.hp}张，然后此伤害-1`,
                {
                    count: excess,
                    mode: 'discard',
                    immediate: true,
                    extra: {
                        chengpu_shi_biqian_pick_owner: ctx.chengpu_shi_biqian_owner,
                        chengpu_shi_biqian_pick_chosen: indexOfGeneral(state, chosen),
                        chengpu_shi_biqian_pick_amount: ctx.chengpu_shi_biqian_amount,
                        chengpu_shi_biqian_pick_card_id: ctx.chengpu_shi_biqian_card_id,
                        chengpu_shi_biqian_pick_opts: ctx.chengpu_shi_biqian_opts,
                        chengpu_shi_biqian_pick_target: ctx.chengpu_shi_biqian_target,
                        chengpu_shi_biqian_pick_attacker: ctx.chengpu_shi_biqian_attacker,
                    },
                })
            return
        }
    }
    continueDamage(Math.max(0, Number(ctx.chengpu_shi_biqian_amount ?? 1)))
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'chengpu_shi_biqian_pick', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, 'chengpu_shi_biqian_pick')
    const chosenIdx = ctx.chengpu_shi_biqian_pick_chosen ?? -1
    const chosen = state.generals[chosenIdx] ?? general
    if (!chosen?.alive) return
    const picked = takePickedCardIds(chosen, pending, data)
    if ('error' in picked) return picked
    const excess = chosen.hand.length - chosen.hp
    if (picked.ids.length !== excess) return { error: `需要弃置${excess}张手牌` }
    const selected = new Set(picked.ids)
    const discarded = chosen.hand.filter(c => selected.has(c.id))
    if (discarded.length !== excess) return { error: '所选牌不在手牌中' }
    state.pendingResponseQueue.shift()
    chosen.hand = chosen.hand.filter(c => !selected.has(c.id))
    discardCardsOf(state, chosen, discarded)
    const owner = state.generals[ctx.chengpu_shi_biqian_pick_owner ?? -1]
    const target = state.generals[ctx.chengpu_shi_biqian_pick_target ?? chosenIdx]
    const attacker = state.generals[ctx.chengpu_shi_biqian_pick_attacker ?? -1]
    addLog(state, `【${getGeneralName(owner ?? chosen)}】【蔽扦】令【${getGeneralName(chosen)}】弃置${discarded.length}张手牌至${chosen.hp}张，此伤害-1`)
    const baseOpts = { ...(ctx.chengpu_shi_biqian_pick_opts ?? {}) }
    const applied = new Set<string>((baseOpts.staticApplied as string[] | undefined) ?? [])
    applied.add('chengpu_biqian')
    if (target?.alive) {
        dealDamage(state, attacker?.alive ? attacker : null, target,
            Math.max(0, Number(ctx.chengpu_shi_biqian_pick_amount ?? 1) - 1),
            ctx.chengpu_shi_biqian_pick_card_id, { ...baseOpts, staticApplied: [...applied] } as any)
    }
}) as ResponseHandler)
