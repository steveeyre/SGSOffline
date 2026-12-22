/**
 * 乱斗池技能实现 · 回合阶段与轮次触发。
 * 按技能机制归类；文本以 generals.ts 为准。
 */
import { BasicCardName, Card, CardCategory, CardSuit, EquipSlot, GameState, GeneralInstance, ResponseType, TrickCardName, TrickType, TurnPhase, PendingResponse } from 'sgsoffline-shared'
import { addLog, getActiveGeneral, getAttackRange } from '../game-state'
import { getGeneralName, getGeneralById } from '../generals'
import { cardFullName, isSlashName, isSlashCard } from '../card-utils'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler, type SkillHandler } from '../skill-registry'
import { pendingCtx } from '../pending-context'
import { registerCardUseInterceptHook } from './card-use-intercept'
import { registerDamagePreventHook } from './damage-prevent-hooks'
import { registerDamageModifyHook } from './damage-modify-hooks'
import { registerDamageAftershock } from './damage-aftershock'
import { registerDeathRecordedHook, registerDyingDeathInterceptHook } from './dying-hooks'
import { engineDeps } from './generals-shared'
import { askChooseTarget, askSkill, dealDamage, drawForGeneral, virtualCardRegistry, currentPhaseKey, findCardAnywhere } from './damage'
import { askPickCard } from './skill-primitives'
import { clearEquipSlot, currentRound, discardCardsOf, hasSkill, indexOfGeneral, isWithinDistanceOne, recoverHp, detachCardFromHandOrEquip, luansuoCardAsIronChain } from './base'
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
    return card.category === CardCategory.TRICK && card.trickType !== TrickType.DELAYED
}

function isBlackCard(card: Card): boolean {
    return card.suit === CardSuit.SPADE || card.suit === CardSuit.CLUB
}

function isRedCard(card: Card): boolean {
    return card.suit === CardSuit.HEART || card.suit === CardSuit.DIAMOND
}

function drawCardsTo(state: GameState, general: GeneralInstance, n: number): number {
    if (n <= 0 || !general.alive) return 0
    const drawn = drawForGeneral(state, general, n)
    general.hand.push(...drawn)
    return drawn.length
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
            const n = drawCardsTo(state, owner, 1)
            addLog(state, `【${getGeneralName(owner)}】【摹画】目标相同，摸${n}张牌`)
        }
        return
    }
    if (rec.category === String(CardCategory.BASIC)) {
        if (rec.name === String(BasicCardName.PEACH)) {
            if (actor.hp < actor.maxHp) recoverHp(state, actor, 1)
            const n = drawCardsTo(state, owner, 1)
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
            const n = drawCardsTo(state, owner, aliveTargets.length)
            addLog(state, `【${getGeneralName(owner)}】【摹画】目标相同，摸${n}张牌`)
        }
        return
    }
    if (aliveTargets.length === 0) return
    engineDeps().executeVirtualTrick(state, actor, name, rec.suit as CardSuit, rec.value, [aliveTargets[0]], false)
    const n = drawCardsTo(state, owner, 1)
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

/** 每轮开始：传舆交给一名角色一张牌，称为“舆” */
export function triggerHulieChuanyuRoundStart(state: GameState): void {
    for (const owner of state.generals) {
        if (!owner.alive || !hasSkill(owner, HULIE_CHUANYU)) continue
        if (owner.hand.length === 0) continue
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: indexOfGeneral(state, owner),
            context: {
                skillId: ASK_CHUANYU_START, skillName: '传舆',
                description: '可将一张手牌交给一名角色，称为“舆”',
                options: [
                    { action: 'confirm', label: '交给一张牌为“舆”' },
                    { action: 'decline', label: '不发动' },
                ],
            },
        })
        addLog(state, `【${getGeneralName(owner)}】可发动【传舆】`)
    }
}

/** 每轮结束：弃置所有“舆”，可令本轮获得过“舆”的角色依次视为对一名角色使用【杀】 */
export function triggerHulieChuanyuRoundEnd(state: GameState): void {
    for (const owner of state.generals) {
        if (!owner.alive || !hasSkill(owner, HULIE_CHUANYU)) continue
        const rn = roundNoOf(state)
        const recipients = owner.hulieYuRecipientsRoundNo === rn ? [...(owner.hulieYuRecipientsRound ?? [])] : []
        // 弃置所有“舆”
        for (const g of state.generals) {
            for (let i = g.hand.length - 1; i >= 0; i--) {
                const c = g.hand[i] as unknown as { __hulieYu?: boolean }
                if (!c.__hulieYu) continue
                const [card] = g.hand.splice(i, 1)
                discardCardsOf(state, g, [card])
                addLog(state, `【传舆】弃置“舆”${cardFullName(card)}`)
            }
            for (const slot of Object.values(EquipSlot)) {
                const eq = g.equip[slot] as unknown as { __hulieYu?: boolean } | undefined
                if (eq?.__hulieYu) clearEquipSlot(state, g, slot)
            }
        }
        owner.hulieYuRecipientsRound = []
        owner.hulieYuRecipientsRoundNo = rn
        if (recipients.length === 0) continue
        const cands = state.generals.map((g, i) => ({ g, i })).filter(({ g }) => g.alive).map(({ i }) => i)
        if (cands.length === 0) continue
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: indexOfGeneral(state, owner),
            context: {
                skillId: ASK_CHUANYU_END, skillName: '传舆',
                description: `本轮获得过“舆”的角色依次视为对一名角色使用【杀】（不限距离）`,
                options: [
                    { action: 'confirm', label: '指定一名角色' },
                    { action: 'decline', label: '不发动' },
                ],
                hulie_chuanyu_recipients: recipients,
            },
        })
        addLog(state, `【${getGeneralName(owner)}】可发动【传舆】`)
    }
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_CHUANYU_START, ((state, general, _pending, data) => {
    state.pendingResponseQueue.shift()
    if (String((data as { action?: string }).action ?? '') !== 'confirm') return
    if (general.hand.length === 0) return
    askPickCard(state, general, ASK_CHUANYU_PICK, '传舆', '选择一张牌称为“舆”交给一名角色', {
        count: 1, mode: 'hulie_chuanyu_pick',
        candidateCardIds: general.hand.map(c => c.id),
        extra: { hulie_chuanyu_stage: 'start' },
        immediate: true,
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, ASK_CHUANYU_PICK, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const ids = (data.cardIds as string[] | undefined) ?? (data.cardId ? [String(data.cardId)] : [])
    const card = ids[0] ? general.hand.find(c => c.id === ids[0]) : undefined
    if (!card) return { error: '请选择一张手牌' }
    state.pendingResponseQueue.shift()
    const cands = state.generals.map((g, i) => ({ g, i })).filter(({ g }) => g.alive).map(({ i }) => i)
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: ASK_CHUANYU_TARGET, skillName: '传舆',
            description: '选择一名角色，交给其这张牌作为“舆”',
            candidateIndices: cands,
            hulie_chuanyu_cardId: card.id,
            hulie_chuanyu_stage: ctx.hulie_chuanyu_stage ?? 'start',
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ASK_CHUANYU_TARGET, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const tIdx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    const target = tIdx === undefined ? undefined : state.generals[tIdx]
    if (!target?.alive) return { error: '请选择一名角色' }
    state.pendingResponseQueue.shift()
    const cardId = String(ctx.hulie_chuanyu_cardId ?? '')
    if ((ctx.hulie_chuanyu_stage as string) === 'move') {
        const di = state.discard.findIndex(c => c.id === cardId)
        if (di < 0) { addLog(state, '【传舆】“舆”已不在弃牌堆'); return }
        const [card] = state.discard.splice(di, 1)
        ;(card as unknown as { __hulieYu?: boolean }).__hulieYu = true
        target.hand.push(card)
        noteYuReceived(state, general, target)
        addLog(state, `【${getGeneralName(general)}】【传舆】将“舆”${cardFullName(card)}交给【${getGeneralName(target)}】`)
        return
    }
    const card = moveHandCard(state, general, target, cardId)
    if (!card) return
    ;(card as unknown as { __hulieYu?: boolean }).__hulieYu = true
    noteYuReceived(state, general, target)
    addLog(state, `【${getGeneralName(general)}】【传舆】将${cardFullName(card)}交给【${getGeneralName(target)}】，称为“舆”`)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_CHUANYU_MOVE, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    if (String((data as { action?: string }).action ?? '') !== 'confirm') return
    const cardId = String(ctx.hulie_chuanyu_cardId ?? '')
    if (!state.discard.some(c => c.id === cardId)) return
    const rn = roundNoOf(state)
    const cands = state.generals.map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && g.hulieYuReceivedRound !== rn)
        .map(({ i }) => i)
    if (cands.length === 0) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: ASK_CHUANYU_TARGET, skillName: '传舆',
            description: '将“舆”交给本轮未获得过“舆”的一名角色',
            candidateIndices: cands,
            hulie_chuanyu_cardId: cardId,
            hulie_chuanyu_stage: 'move',
        },
    })
}) as ResponseHandler)

/** “舆”因使用进入弃牌堆：用牌时先挂到队尾，结算后若已在弃牌堆则询问传递 */
registerCardUseInterceptHook((state, _user, card) => {
    const mark = card as unknown as { __hulieYu?: boolean }
    if (!mark.__hulieYu) return false
    for (const owner of state.generals) {
        if (!owner.alive || !hasSkill(owner, HULIE_CHUANYU)) continue
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: indexOfGeneral(state, owner),
            context: {
                skillId: ASK_CHUANYU_MOVE, skillName: '传舆',
                description: `“舆”${cardFullName(card)}因使用进入弃牌堆：可将其交给本轮未获得过“舆”的一名角色`,
                options: [
                    { action: 'confirm', label: '交给一名角色' },
                    { action: 'decline', label: '不发动' },
                ],
                hulie_chuanyu_cardId: card.id,
            },
        })
        addLog(state, `【${getGeneralName(owner)}】可发动【传舆】`)
    }
    return false
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_CHUANYU_END, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    if (String((data as { action?: string }).action ?? '') !== 'confirm') return
    const recipients = (ctx.hulie_chuanyu_recipients as number[] | undefined) ?? []
    const cands = state.generals.map((g, i) => ({ g, i })).filter(({ g }) => g.alive).map(({ i }) => i)
    if (cands.length === 0) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: ASK_CHUANYU_END_TARGET, skillName: '传舆',
            description: '指定一名角色，令本轮获得过“舆”的角色依次视为对其使用【杀】',
            candidateIndices: cands,
            hulie_chuanyu_recipients: recipients,
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ASK_CHUANYU_END_TARGET, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const tIdx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    const target = tIdx === undefined ? undefined : state.generals[tIdx]
    if (!target?.alive) return { error: '请指定一名角色' }
    state.pendingResponseQueue.shift()
    const recipients = (ctx.hulie_chuanyu_recipients as number[] | undefined) ?? []
    addLog(state, `【${getGeneralName(general)}】【传舆】指定【${getGeneralName(target)}】为目标`)
    for (const rIdx of recipients) {
        const src = state.generals[rIdx]
        if (!src?.alive || src === target) continue
        const res = engineDeps().useVirtualSlash(state, src, tIdx, { label: '【传舆】', noRange: true })
        if (res && 'error' in res) addLog(state, `【传舆】${res.error}`)
    }
}) as ResponseHandler)

/** 其他角色的出牌阶段开始时：若其手牌数为全场最多，胡烈可交出其所有手牌 */
export function maybeHulieYitouActionStart(state: GameState, active: GeneralInstance): void {
    if (!active?.alive) return
    const alive = state.generals.filter(g => g.alive)
    const maxHand = Math.max(...alive.map(g => g.hand.length))
    if (active.hand.length < maxHand) return
    for (const owner of state.generals) {
        if (!owner.alive || owner === active || !hasSkill(owner, HULIE_YITOU)) continue
        if (owner.hand.length === 0) continue
        if (state.pendingResponseQueue.some(p => (p.context as Record<string, unknown>)?.skillId === HULIE_YITOU)) continue
        askSkill(state, owner, HULIE_YITOU, '倚投',
            `【${getGeneralName(active)}】手牌数为全场最多：可将所有手牌交给其，直到本回合结束，其造成伤害后你摸一张牌`)
        addLog(state, `【${getGeneralName(owner)}】可发动【倚投】（目标：【${getGeneralName(active)}】）`)
    }
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, HULIE_YITOU, ((state, general, _pending, data) => {
    state.pendingResponseQueue.shift()
    if (String((data as { action?: string }).action ?? '') === 'decline') return
    const active = getActiveGeneral(state)
    if (!active?.alive || general.hand.length === 0) return
    const cards = general.hand.splice(0, general.hand.length)
    active.hand.push(...cards)
    active.hulieYitouOwner = indexOfGeneral(state, general)
    active.hulieYitouTurn = state.turnSerial ?? 0
    addLog(state, `【${getGeneralName(general)}】【倚投】将所有手牌交给【${getGeneralName(active)}】`)
}) as ResponseHandler)

/** 倚投：获得手牌的角色造成伤害后，胡烈摸一张牌 */
registerDamageAftershock('afterDamage', 520, (ctx) => {
    const { state, attacker, amount } = ctx
    if (!attacker?.alive || amount <= 0) return
    const ownerIdx = attacker.hulieYitouOwner
    if (ownerIdx === undefined || attacker.hulieYitouTurn !== (state.turnSerial ?? 0)) return
    const owner = state.generals[ownerIdx]
    if (!owner?.alive) return
    const n = drawCardsTo(state, owner, 1)
    addLog(state, `【${getGeneralName(owner)}】【倚投】：【${getGeneralName(attacker)}】造成伤害，摸${n}张牌`)
})

/** 记录其他角色出牌阶段使用的基本牌 / 普通锦囊牌 */
registerCardUseInterceptHook((state, user, card, _cardIdx, targets) => {
    if (state.turnPhase !== TurnPhase.ACTION) return false
    const active = getActiveGeneral(state)
    if (!active || user !== active) return false
    if (card.category !== CardCategory.BASIC && !(card.category === CardCategory.TRICK && card.trickType !== TrickType.DELAYED)) return false
    const mark = card as unknown as { __xuwenMohuaTurn?: number }
    const turn = state.turnSerial ?? 0
    if (mark.__xuwenMohuaTurn === turn) return false
    mark.__xuwenMohuaTurn = turn
    if (user.xuwenMohuaTurn !== turn) {
        user.xuwenMohuaTurn = turn
        user.xuwenMohuaCards = []
    }
    const targetsIdx = targets.map(t => indexOfGeneral(state, t))
    user.xuwenMohuaCards = [...(user.xuwenMohuaCards ?? []), {
        name: String(card.name),
        suit: String(card.suit),
        value: card.value ?? 1,
        targets: targetsIdx,
        category: String(card.category),
    }]
    return false
})

/** 其他角色回合结束时：摹画 */
export function maybeXuwenMohuaTurnEnd(state: GameState, ending: GeneralInstance): void {
    if (!ending) return
    const endingIdx = indexOfGeneral(state, ending)
    for (const owner of state.generals) {
        if (!owner.alive || !hasSkill(owner, XUWEN_MOHUA)) continue
        if (ending === owner) continue
        if (owner.xuwenMohuaRound === currentRound(state)) continue
        const cards = (ending.xuwenMohuaCards ?? []).filter(() => ending.xuwenMohuaTurn === (state.turnSerial ?? 0))
        if (cards.length === 0) continue
        askSkill(state, owner, XUWEN_MOHUA, '摹画',
            `【${getGeneralName(ending)}】出牌阶段使用过${cards.length}张基本牌/普通锦囊：可依序视为其使用相同牌名的牌`,
            { xuwen_mohua_actor: endingIdx, xuwen_mohua_cards: cards })
        addLog(state, `【${getGeneralName(owner)}】可发动【摹画】（目标：【${getGeneralName(ending)}】）`)
    }
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, XUWEN_MOHUA, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    if (String((data as { action?: string }).action ?? '') === 'decline') return
    if (!general.alive || !hasSkill(general, XUWEN_MOHUA)) return
    if (general.xuwenMohuaRound === currentRound(state)) return
    const actor = state.generals[Number(ctx.xuwen_mohua_actor ?? -1)]
    if (!actor) return
    general.xuwenMohuaRound = currentRound(state)
    const cards = (ctx.xuwen_mohua_cards as Array<{ name: string; suit: string; value: number; targets: number[]; category: string }> | undefined) ?? []
    addLog(state, `【${getGeneralName(general)}】发动【摹画】`)
    for (const rec of cards) {
        if (!actor.alive || !general.alive) break
        performMohua(state, general, actor, rec)
    }
}) as ResponseHandler)

/** 记录本回合受到过伤害的角色（金汤①判定用） */
registerDamageAftershock('afterDamageAny', 2, (ctx) => {
    if (ctx.amount > 0 && ctx.target) ctx.target.lastDamagedTurn = ctx.state.turnSerial ?? 0
})

/** 金汤：一名角色的回合结束时，每达成一项摸一张牌 */
export function maybeWenpinSpJintangTurnEnd(state: GameState, _ending: GeneralInstance): void {
    const turn = state.turnSerial ?? 0
    for (const owner of state.generals) {
        if (!owner.alive || !hasSkill(owner, WENPIN_JINTANG)) continue
        if (owner.wenpinSpJintangTurn === turn) continue
        owner.wenpinSpJintangTurn = turn
        const ownerIdx = indexOfGeneral(state, owner)
        const noOtherDamaged = state.generals.every((g, i) =>
            i === ownerIdx || !g.alive ? true : g.lastDamagedTurn !== turn)
        const handEnough = owner.hand.length >= owner.hp
        let count = 0
        if (noOtherDamaged) count++
        if (handEnough) count++
        if (count <= 0) continue
        const n = drawCardsTo(state, owner, count)
        addLog(state, `【${getGeneralName(owner)}】【金汤】达成${count}项（${noOtherDamaged ? '本回合没有其他角色受到伤害；' : ''}${handEnough ? '手牌数不小于体力值' : ''}），摸${n}张牌`)
    }
}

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

// ═════════════════════════════════════════════════════════════
// 神庞统
// ═════════════════════════════════════════════════════════════

/** 鸾锁：回合开始时记录本回合生效，并给弃牌堆做基线快照 */
export function maybePangtongShenLuansuoTurnStart(state: GameState, general: GeneralInstance): void {
    if (!general?.alive || !hasSkill(general, PANGTONG_LUANSUO)) return
    const turn = state.turnSerial ?? 0
    general.luanSuoActiveTurn = turn
    general.luanSuoDiscardSeen = state.discard.map(c => c.id)
    general.luanSuoReleasedSuits = []
    addLog(state, `【${getGeneralName(general)}】发动【鸾锁】：本回合所有角色不能弃置手牌，手牌视为【铁索连环】`)
}

// 鸾锁②：手牌视为【铁索连环】——拦截用牌并转为虚拟【铁索连环】 / 重铸
registerCardUseInterceptHook((state, user, card, cardIdx, targets, extra) => {
    if (cardIdx < 0 || user.hand[cardIdx]?.id !== card.id) return false
    if (!luansuoCardAsIronChain(state, card)) return false
    if (String(card.name) === String(TrickCardName.IRON_CHAIN)) return false

    if (extra?.recast === true) {
        user.hand.splice(cardIdx, 1)
        discardCardsOf(state, user, [card])
        const drawn = drawForGeneral(state, user, 1)
        user.hand.push(...drawn)
        addLog(state, `【鸾锁】将${cardFullName(card)}视为【铁索连环】重铸，摸一张牌`)
        return true
    }

    user.hand.splice(cardIdx, 1)
    discardCardsOf(state, user, [card])
    const vc: Card = {
        ...card,
        id: `luansuo_${card.id}`,
        name: TrickCardName.IRON_CHAIN,
        category: CardCategory.TRICK,
        trickType: TrickType.INSTANT,
        virtual: true,
    }
    virtualCardRegistry.set(vc.id, vc)
    const ironTargets = targets && targets.length > 0
        ? targets.filter(t => !!t?.alive)
        : state.generals.filter(g => g.alive)
    const res = engineDeps().dispatchCardUse(state, user, vc, -1, ironTargets)
    if (res && 'error' in res) addLog(state, `【${getGeneralName(user)}】${res.error}`)
    return true
})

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
        const ctx = (p.context ?? {}) as Record<string, any>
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
// 徐氏 · 伏诛
// ═════════════════════════════════════════════════════════════

/** 一名男性角色的结束阶段：满足牌堆数条件时询问徐氏是否发动伏诛 */
export function maybeXushiFuzhuEnd(state: GameState, active: GeneralInstance): void {
    if (!active?.alive || getGeneralById(active.generalId)?.gender !== 'male') return
    const holder = state.generals.find((g) => g.alive && hasSkill(g, XUSHI_FUZHU))
    if (!holder) return
    if (state.deck.length > holder.hp * 10) return
    const holderIdx = indexOfGeneral(state, holder)
    const targetIdx = indexOfGeneral(state, active)
    if (state.pendingResponseQueue.some((p) => {
        const ctx = (p.context ?? {}) as Record<string, any>
        return (ctx.skillId === XUSHI_FUZHU || ctx.skillId === XUSHI_FUZHU_NEXT)
            && ctx.xushi_fuzhu_target === targetIdx
    })) return
    askSkill(
        state,
        holder,
        XUSHI_FUZHU,
        '伏诛',
        `牌堆剩余${state.deck.length}张（不大于你体力值的十倍），你可以对【${getGeneralName(active)}】依次使用牌堆中所有【杀】（至多为游戏人数），然后洗牌`,
        { xushi_fuzhu_owner: holderIdx, xushi_fuzhu_target: targetIdx },
        false,
    )
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, XUSHI_FUZHU, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (String((data as any)?.action ?? 'confirm') === 'decline') return
    const ctx = ((pending.context ?? {}) as Record<string, any>)
    const owner = state.generals[(ctx.xushi_fuzhu_owner as number) ?? -1]
    const target = state.generals[(ctx.xushi_fuzhu_target as number) ?? -1]
    if (!owner?.alive || !hasSkill(owner, XUSHI_FUZHU) || !target?.alive) return
    if (state.deck.length > owner.hp * 10) return
    const cap = state.generals.length
    const selected: Card[] = []
    const remain: Card[] = []
    for (const card of state.deck) {
        if (selected.length < cap && isSlashCard(card)) selected.push(card)
        else remain.push(card)
    }
    state.deck.splice(0, state.deck.length, ...remain)
    addLog(state, `【${getGeneralName(owner)}】【伏诛】对【${getGeneralName(target)}】依次使用牌堆中的${selected.length}张【杀】`)
    if (selected.length === 0) {
        fuzhuShuffleDeck(state, owner)
        return
    }
    runFuzhuStep(state, owner, indexOfGeneral(state, target), selected, 0)
}) as ResponseHandler)

registerAutoExecute(XUSHI_FUZHU_NEXT, (state, _general, _pending, ctx) => {
    const c = ctx as Record<string, any>
    const owner = state.generals[(c.xushi_fuzhu_owner as number) ?? -1]
    const targetIdx = (c.xushi_fuzhu_target as number) ?? -1
    const cards = (c.xushi_fuzhu_cards as Card[]) ?? []
    const next = (c.xushi_fuzhu_next as number) ?? 0
    if (!owner?.alive) {
        if (cards.length > next) state.deck.push(...cards.slice(next))
        return
    }
    runFuzhuStep(state, owner, targetIdx, cards, next)
})
