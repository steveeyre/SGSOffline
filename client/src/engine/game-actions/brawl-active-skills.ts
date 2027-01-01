/**
 * 乱斗池技能实现 · 出牌阶段主动技能。
 * 按技能机制归类；文本以 generals.ts 为准。
 */
import { BasicCardName, Card, CardCategory, CardSuit, EquipSlot, GameState, GeneralInstance, ResponseType, TrickCardName, TrickType, TurnPhase } from 'sgsoffline-shared'
import { addLog, getActiveGeneral, getAttackRange } from '../game-state'
import { getGeneralName, getGeneralById } from '../generals'
import { cardFullName, isSlashName, isSlashCard } from '../card-utils'
import { isSkillOrdinaryTrickCard } from '../cards'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler, type SkillHandler } from '../skill-registry'
import { pendingCtx, skillPendingCtx } from '../pending-context'
import { registerCardUseInterceptHook } from './card-use-intercept'
import { registerDamagePreventHook } from './damage-prevent-hooks'
import { registerDamageModifyHook } from './damage-modify-hooks'
import { registerDamageAftershock } from './damage-aftershock'
import { registerDeathRecordedHook } from './dying-hooks'
import { engineDeps } from './generals-shared'
import { askChooseTarget, askSkill, dealDamage, drawForGeneral, currentPhaseKey, findCardAnywhere, virtualCardRegistry, drawCardsToHand } from './damage'
import { askPickCard } from './skill-primitives'
import { clearEquipSlot, currentRound, discardCardsOf, hasSkill, indexOfGeneral, isWithinDistanceOne, recoverHp, detachCardFromHandOrEquip } from './base'
import { shuffleInPlace } from '../rng'
import { ownPickableIds, pushPickOwnCardAsk, takePickedCardIds } from './pick-card-ask'
import { registerCardDeclaredHook } from './card-used-hooks'
import { registerHandIncreaseHook } from './card-gain-hooks'
import { registerSkillUseCase } from './use-case-registry'
import { cancelActiveSkillUse } from './skill-use-cancel'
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
                    { action: 'decline', label: '取消（不发动【讽言】）' },
                ],
            },
        })
    } else {
        beginFengyanMode(state, general, handAvail ? 'hand' : 'slash')
        addLog(state, `【${getGeneralName(general)}】发动【讽言】`)
    }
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

registerSkillHandler(DING_FENGYAN, runFengyan)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_FENGYAN_MODE, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const mode = String((data as { action?: string }).action ?? '')
    if (mode === 'decline') {
        cancelActiveSkillUse(state, general, 'dingfuren_fengyan', pending)
        addLog(state, `【${getGeneralName(general)}】放弃发动【讽言】`)
        return
    }
    if (mode === 'hand' || mode === 'slash') {
        addLog(state, `【${getGeneralName(general)}】发动【讽言】`)
        beginFengyanMode(state, general, mode)
    }
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ASK_FENGYAN_TARGET, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, DING_FENGYAN)
    const mode = ctx.dingfuren_fengyan_mode === 'hand' ? 'hand' : 'slash'
    const tIdx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    const target = tIdx === undefined ? undefined : state.generals[tIdx]
    if (!target?.alive) return { error: '请选择一名其他角色' }
    state.pendingResponseQueue.shift()
    const turn = state.turnSerial ?? 0
    if (mode === 'hand') {
        if (general.dingfurenFengyanHandTurn === turn) return
        general.dingfurenFengyanHandTurn = turn
        if (target.hand.length === 0) return
        askPickCard(state, target, ASK_FENGYAN_GIVE, '讽言',
            `交给【${getGeneralName(general)}】一张手牌`, {
                count: 1,
                mode: 'dingfuren_fengyan_give',
                candidateCardIds: target.hand.map(c => c.id),
                extra: { dingfuren_fengyan_target: indexOfGeneral(state, general) },
                immediate: true,
            })
    } else {
        if (general.dingfurenFengyanSlashTurn === turn) return
        general.dingfurenFengyanSlashTurn = turn
        if (tIdx === undefined) return
        const res = engineDeps().useVirtualSlash(state, general, tIdx, { label: '【讽言】', noRange: true, noLimit: true })
        if (res && 'error' in res) addLog(state, `【讽言】${res.error}`)
    }
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, ASK_FENGYAN_GIVE, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, DING_FENGYAN)
    const owner = state.generals[ctx.dingfuren_fengyan_target ?? -1]
    const ids = (data.cardIds as string[] | undefined) ?? (data.cardId ? [String(data.cardId)] : [])
    const id = ids[0]
    const card = id ? general.hand.find(c => c.id === id) : undefined
    if (!card) return { error: '请选择一张手牌' }
    state.pendingResponseQueue.shift()
    if (!owner?.alive) return
    moveHandCard(state, general, owner, card.id)
    addLog(state, `【${getGeneralName(owner)}】【讽言】获得【${getGeneralName(general)}】的${cardFullName(card)}`)
}) as ResponseHandler)

registerSkillHandler(CHENDENG_YINGSHUO, runYingshuo)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ASK_YINGSHUO_TARGET, ((state, general, _pending, data) => {
    const tIdx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    const target = tIdx === undefined ? undefined : state.generals[tIdx]
    if (!target?.alive || target === general) return { error: '请选择一名其他角色' }
    state.pendingResponseQueue.shift()
    if (general.hand.length === 0) return
    askPickCard(state, general, ASK_YINGSHUO_GIVE, '营说', `交给【${getGeneralName(target)}】一张牌`, {
        count: 1,
        mode: 'chendeng_sp_yingshuo_give',
        candidateCardIds: general.hand.map(c => c.id),
        extra: {
            chendeng_sp_yingshuo_target: tIdx,
            chendeng_sp_yingshuo_owner: indexOfGeneral(state, general),
        },
        immediate: true,
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, ASK_YINGSHUO_GIVE, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, CHENDENG_YINGSHUO)
    const ids = (data.cardIds as string[] | undefined) ?? (data.cardId ? [String(data.cardId)] : [])
    const id = ids[0]
    const card = id ? general.hand.find(c => c.id === id) : undefined
    if (!card) return { error: '请选择一张牌交给目标' }
    const tIdx = ctx.chendeng_sp_yingshuo_target ?? -1
    const target = state.generals[tIdx]
    state.pendingResponseQueue.shift()
    if (!target?.alive) return
    moveHandCard(state, general, target, card.id)
    addLog(state, `【${getGeneralName(general)}】【营说】交给【${getGeneralName(target)}】${cardFullName(card)}`)
    const opts = [{ action: 'damage', label: '受到1点伤害' }]
    if (target.hand.length >= 2) opts.push({ action: 'give', label: '交给你至少两张牌' })
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: tIdx,
        context: {
            skillId: ASK_YINGSHUO_OPTION, skillName: '营说',
            description: '选择一项：1.受到【SP陈登】造成的1点伤害；2.交给其至少两张牌',
            options: opts,
            chendeng_sp_yingshuo_target: tIdx,
            chendeng_sp_yingshuo_owner: indexOfGeneral(state, general),
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_YINGSHUO_OPTION, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, CHENDENG_YINGSHUO)
    const action = String((data as { action?: string }).action ?? '')
    const owner = state.generals[ctx.chendeng_sp_yingshuo_owner ?? -1]
    state.pendingResponseQueue.shift()
    if (!owner?.alive) return
    if (action === 'give') {
        if (general.hand.length < 2) return { error: '手牌不足两张，请选择受到1点伤害' }
        askPickCard(state, general, ASK_YINGSHUO_BACK, '营说', `交给【${getGeneralName(owner)}】至少两张牌（选择两张）`, {
            count: 2,
            mode: 'chendeng_sp_yingshuo_back',
            candidateCardIds: general.hand.map(c => c.id),
            extra: {
                chendeng_sp_yingshuo_owner: ctx.chendeng_sp_yingshuo_owner,
                exactCount: true,
            },
            immediate: true,
        })
        return
    }
    dealDamage(state, owner, general, 1)
    addLog(state, `【${getGeneralName(owner)}】【营说】：【${getGeneralName(general)}】受到1点伤害`)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, ASK_YINGSHUO_BACK, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, CHENDENG_YINGSHUO)
    const owner = state.generals[ctx.chendeng_sp_yingshuo_owner ?? -1]
    const ids = ((data.cardIds as string[] | undefined) ?? (data.cardId ? [String(data.cardId)] : []))
        .filter((id, i, arr) => arr.indexOf(id) === i)
    const rows = ids.map(id => general.hand.find(c => c.id === id)).filter((c): c is Card => !!c)
    if (rows.length !== 2) return { error: '请选择两张牌交给其' }
    state.pendingResponseQueue.shift()
    if (!owner?.alive) return
    for (const c of rows) moveHandCard(state, general, owner, c.id)
    addLog(state, `【${getGeneralName(owner)}】【营说】：【${getGeneralName(general)}】交给其${rows.length}张牌`)
}) as ResponseHandler)

registerSkillHandler(XUWEN_FUHUI, runFuhui)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, ASK_FUHUI_PICK, ((state, general, _pending, data) => {
    const ids = ((data.cardIds as string[] | undefined) ?? (data.cardId ? [String(data.cardId)] : []))
        .filter((id, i, arr) => arr.indexOf(id) === i)
    const rows = ids.map(id => general.hand.find(c => c.id === id)).filter((c): c is Card => !!c)
    if (rows.length !== 2) return { error: '请选择两张手牌' }
    state.pendingResponseQueue.shift()
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: ASK_FUHUI_CATEGORY, skillName: '赋绘',
            description: '选择转化的牌类别：基本牌或普通锦囊牌',
            options: (() => {
                const t = state.turnSerial ?? 0
                const used = general.xuwenFuhuiTurn === t ? (general.xuwenFuhuiNames ?? []) : []
                const opts: Array<{ action: string; label: string }> = []
                if (FUHUI_BASIC_NAMES.some(x => !used.includes(x.name))) opts.push({ action: 'basic', label: '基本牌' })
                if (FUHUI_TRICK_NAMES.some(x => !used.includes(x.name))) opts.push({ action: 'trick', label: '普通锦囊牌' })
                return opts
            })(),
            xuwen_fuhui_cardIds: rows.map(c => c.id),
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_FUHUI_CATEGORY, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, XUWEN_FUHUI)
    const action = String((data as { action?: string }).action ?? '')
    if (action !== 'basic' && action !== 'trick') return { error: '请选择牌类别' }
    state.pendingResponseQueue.shift()
    const turn = state.turnSerial ?? 0
    if (general.xuwenFuhuiTurn !== turn) {
        general.xuwenFuhuiTurn = turn
        general.xuwenFuhuiNames = []
        general.xuwenFuhuiPairs = []
    }
    const avail = fuhuiOptions(action).filter(o => !(general.xuwenFuhuiNames ?? []).includes(o.action))
    if (avail.length === 0) return { error: '本回合此类牌名均已发动过' }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: ASK_FUHUI_NAME, skillName: '赋绘',
            description: '选择转化成的牌名（每种牌名每回合限一次）',
            options: avail,
            xuwen_fuhui_cardIds: ctx.xuwen_fuhui_cardIds ?? [],
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_FUHUI_NAME, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, XUWEN_FUHUI)
    const name = String((data as { action?: string }).action ?? '')
    if (!name) return { error: '请选择牌名' }
    state.pendingResponseQueue.shift()
    const cardIds = ctx.xuwen_fuhui_cardIds ?? []
    if (cardIds.length !== 2) return
    beginFuhuiName(state, general, name, cardIds)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ASK_FUHUI_TARGET, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, XUWEN_FUHUI)
    const tIdx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    const name = String(ctx.xuwen_fuhui_name ?? '')
    const cardIds = ctx.xuwen_fuhui_cardIds ?? []
    if (!name || cardIds.length !== 2) { state.pendingResponseQueue.shift(); return }
    if (tIdx === undefined || !state.generals[tIdx]?.alive) return { error: '请选择目标' }
    state.pendingResponseQueue.shift()
    finishFuhui(state, general, name, cardIds, tIdx, !!ctx.xuwen_fuhui_pairNew)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_FUHUI_DRAW, ((state, general, _pending, data) => {
    state.pendingResponseQueue.shift()
    if (String((data as { action?: string }).action ?? '') !== 'confirm') return
    const n = drawCardsToHand(state, general, 1)
    addLog(state, `【${getGeneralName(general)}】【赋绘】花色组合为本回合首次，摸${n}张牌`)
}) as ResponseHandler)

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

export function useCaseZhuzhiSpAnguo(a: {
    state: GameState
    general: GeneralInstance
    targets: GeneralInstance[]
}): { error: string } | void {
    const { state, general, targets } = a
    if (!hasSkill(general, ZHUZHI_SP_ANGUO)) return { error: '你没有此技能' }
    const target = targets[0]
    if (!target || !target.alive) return { error: '请选择一名角色' }
    addLog(state, `【${getGeneralName(general)}】发动【安国】，选择【${getGeneralName(target)}】`)
    const before = attackRangeCount(state, target)
    const equipIds = Object.values(target.equip)
        .filter((c): c is Card => !!c)
        .map((c) => c.id)
    const gained: Card[] = []
    for (const id of equipIds) {
        const detached = detachCardFromHandOrEquip(state, target, id)
        if ('error' in detached) continue
        const card = detached as Card
        target.hand.push(card)
        gained.push(card)
    }
    addLog(state, `【${getGeneralName(target)}】获得其装备区的${gained.length}张牌${gained.length ? `（${gained.map((c) => cardFullName(c)).join('、')}）` : ''}`)
    const after = attackRangeCount(state, target)
    if (after < before) {
        const drawn = drawForGeneral(state, general, 1)
        general.hand.push(...drawn)
        addLog(state, `【${getGeneralName(general)}】【安国】其攻击范围角色数由${before}减少到${after}，摸一张牌`)
    }
}

registerSkillUseCase(ZHUZHI_SP_ANGUO, useCaseZhuzhiSpAnguo)

// ═════════════════════════════════════════════════════════════
// 势贺齐 · 闪袭
// ═════════════════════════════════════════════════════════════

const HEQI_SHANXI = 'heqi_shi_shanxi'

export function useCaseHeqiShiShanxi(a: {
    state: GameState
    general: GeneralInstance
    targets: GeneralInstance[]
    cardIds: string[]
}): { error: string } | void {
    const { state, general, targets, cardIds } = a
    if (!hasSkill(general, HEQI_SHANXI)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '只能在出牌阶段发动' }
    const target = targets[0]
    if (!target || !target.alive) return { error: '请选择一名其他角色' }
    if (target === general) return { error: '不能以自己为目标' }
    const phaseKey = currentPhaseKey(state)
    const targetIdx = state.generals.indexOf(target)
    const usedTargets = general.heqiShiShanxiPhaseKey === phaseKey
        ? (general.heqiShiShanxiTargets ?? []) : []
    if (usedTargets.includes(targetIdx)) return { error: '本阶段已对该角色发动过【闪袭】' }
    const cardId = cardIds[0]
    if (!cardId) return { error: '请选择一张“应机”牌' }
    const origIdx = general.hand.findIndex((c) => c.id === cardId && c.yingji)
    if (origIdx < 0) return { error: '须选择一张“应机”牌' }
    const orig = general.hand[origIdx]
    general.hand.splice(origIdx, 1)
    const virtualCard: Card = {
        id: `heqi_shanxi_${state.log.length}_${orig.id}`,
        name: TrickCardName.DUEL,
        category: CardCategory.TRICK,
        trickType: TrickType.INSTANT,
        suit: orig.suit,
        value: orig.value,
        virtual: true,
    }
    general.hand.push(virtualCard)
    const virtualIdx = general.hand.length - 1
    const res = engineDeps().dispatchCardUse(state, general, virtualCard, virtualIdx, [target])
    if (res && 'error' in res) {
        const vi = general.hand.findIndex((c) => c.id === virtualCard.id)
        if (vi >= 0) general.hand.splice(vi, 1)
        general.hand.splice(origIdx, 0, orig)
        return res
    }
    general.heqiShiShanxiPhaseKey = phaseKey
    general.heqiShiShanxiTargets = [...usedTargets, targetIdx]
    discardCardsOf(state, general, [orig])
    addLog(state, `【${getGeneralName(general)}】【闪袭】将一张“应机”牌当作【决斗】对【${getGeneralName(target)}】使用`)
}

registerSkillUseCase(HEQI_SHANXI, useCaseHeqiShiShanxi)
