/**
 * 乱斗池技能实现 · 用牌目标响应与牌堆装备。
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
import { registerCardStateSyncHook } from './card-state-sync-hooks'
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

/** 扶援与红色牌目标历史：用牌拦截时判定“此前没有成为过红色牌的目标” */
registerCardUseInterceptHook((state, user, card, _cardIdx, targets) => {
    const turn = state.turnSerial ?? 0
    if (isSlashName(String(card.name))) {
        for (const owner of state.generals) {
            if (!owner.alive || !hasSkill(owner, CHENDENG_FUYUAN)) continue
            for (const target of targets) {
                if (!target.alive) continue
                if (target.redTargetTurn === turn) continue
                if (target.fuyuanDoneTurn === turn) continue
                target.fuyuanDoneTurn = turn
                askSkill(state, owner, CHENDENG_FUYUAN, '扶援',
                    `【${getGeneralName(target)}】成为【杀】的目标，且其本回合此前未成为过红色牌的目标：令其摸一张牌`,
                    { chendeng_sp_fuyuan_target: indexOfGeneral(state, target) })
                addLog(state, `【${getGeneralName(owner)}】可发动【扶援】（目标：【${getGeneralName(target)}】）`)
            }
        }
    }
    if (isRedCard(card)) {
        for (const target of targets) {
            if (target?.alive) target.redTargetTurn = turn
        }
    }
    return false
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, CHENDENG_FUYUAN, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    if (String((data as { action?: string }).action ?? '') === 'decline') return
    const target = state.generals[Number(ctx.chendeng_sp_fuyuan_target ?? -1)]
    if (!target?.alive) return
    const n = drawCardsTo(state, target, 1)
    addLog(state, `【${getGeneralName(general)}】【扶援】：【${getGeneralName(target)}】摸${n}张牌`)
}) as ResponseHandler)

registerCardUseInterceptHook((state, user, card, cardIdx, targets) => {
    const mark = card as unknown as { __wenpinSpBibu?: boolean }
    if (mark.__wenpinSpBibu) return false
    if (!isSlashOrNormalTrick(card)) return false
    if (targets.length !== 1) return false
    const target = targets[0]
    if (!target?.alive) return false
    const turn = state.turnSerial ?? 0
    for (const owner of state.generals) {
        if (!owner.alive || !hasSkill(owner, WENPIN_BIBU)) continue
        if (owner === user || owner === target) continue
        if (!isWithinDistanceOne(state, owner, target)) continue
        if (owner.wenpinSpBibuTurn !== turn) {
            owner.wenpinSpBibuTurn = turn
            owner.wenpinSpBibuTargets = []
        }
        const targetIdx = indexOfGeneral(state, target)
        if (owner.wenpinSpBibuTargets?.includes(targetIdx)) continue
        const cands = [...owner.hand.map(c => c.id), ...equipCardIds(owner)]
        if (cands.length === 0) continue
        owner.wenpinSpBibuTargets = [...(owner.wenpinSpBibuTargets ?? []), targetIdx]
        mark.__wenpinSpBibu = true
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: indexOfGeneral(state, owner),
            context: {
                skillId: ASK_BIBU_CONFIRM, skillName: '庇部',
                description: `【${getGeneralName(user)}】使用${cardFullName(card)}指定【${getGeneralName(target)}】：可弃置一张牌，将此牌目标改为你`,
                options: [
                    { action: 'confirm', label: '弃置一张牌，改为以你为目标' },
                    { action: 'decline', label: '不发动' },
                ],
                wenpin_sp_bibu_cardId: card.id,
                wenpin_sp_bibu_cardIdx: cardIdx,
                wenpin_sp_bibu_user: indexOfGeneral(state, user),
                wenpin_sp_bibu_target: targetIdx,
            },
        })
        addLog(state, `【${getGeneralName(owner)}】可发动【庇部】`)
        return true
    }
    return false
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_BIBU_CONFIRM, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const confirm = String((data as { action?: string }).action ?? '') === 'confirm'
    if (!confirm) {
        resumeBibuUse(state, ctx as unknown as Record<string, any>)
        return
    }
    const cands = [...general.hand.map(c => c.id), ...equipCardIds(general)]
    if (cands.length === 0) {
        resumeBibuUse(state, ctx as unknown as Record<string, any>)
        return
    }
    askPickCard(state, general, ASK_BIBU_PICK, '庇部', '弃置一张牌，将此牌目标改为你', {
        count: 1,
        mode: 'wenpin_sp_bibu',
        candidateCardIds: cands,
        extra: {
            wenpin_sp_bibu_cardId: ctx.wenpin_sp_bibu_cardId,
            wenpin_sp_bibu_cardIdx: ctx.wenpin_sp_bibu_cardIdx,
            wenpin_sp_bibu_user: ctx.wenpin_sp_bibu_user,
            wenpin_sp_bibu_target: ctx.wenpin_sp_bibu_target,
        },
        immediate: true,
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, ASK_BIBU_PICK, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const ids = (data.cardIds as string[] | undefined) ?? (data.cardId ? [String(data.cardId)] : [])
    const id = ids[0]
    let discarded: Card | undefined
    if (id) {
        const hi = general.hand.findIndex(c => c.id === id)
        if (hi >= 0) {
            discarded = general.hand.splice(hi, 1)[0]
            discardCardsOf(state, general, [discarded])
        } else {
            for (const slot of Object.values(EquipSlot)) {
                if (general.equip[slot]?.id !== id) continue
                discarded = clearEquipSlot(state, general, slot)
                if (discarded) discardCardsOf(state, general, [discarded])
                break
            }
        }
    }
    if (discarded) {
        addLog(state, `【${getGeneralName(general)}】【庇部】弃置${cardFullName(discarded)}，将此牌目标改为自己`)
        resumeBibuUse(state, ctx as unknown as Record<string, any>, indexOfGeneral(state, general))
    } else {
        addLog(state, `【${getGeneralName(general)}】【庇部】未选择可弃置的牌`)
        resumeBibuUse(state, ctx as unknown as Record<string, any>)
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

/** 凤燎：使用牌指定唯一目标后，阳令其摸一张 / 阴造成1点火焰伤害（转换技） */
export function maybePangtongShenFengliao(
    state: GameState,
    user: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
): void {
    if (!user?.alive || !hasSkill(user, PANGTONG_FENGLIAO)) return
    if (card.category === CardCategory.EQUIPMENT) return
    if (targets.length !== 1) return
    const target = targets[0]
    if (!target?.alive) return
    const yang = user.pangtongShenFengliaoYang !== false
    user.pangtongShenFengliaoYang = !yang
    if (yang) {
        const drawn = drawForGeneral(state, target, 1)
        target.hand.push(...drawn)
        addLog(state, `【${getGeneralName(user)}】【凤燎】阳：令【${getGeneralName(target)}】摸一张牌`)
    } else {
        addLog(state, `【${getGeneralName(user)}】【凤燎】阴：对【${getGeneralName(target)}】造成1点火焰伤害`)
        dealDamage(state, user, target, 1, undefined, { nature: 'fire' })
    }
}

/** 催进：当乐就或攻击范围内的角色使用【杀】/【决斗】时询问是否弃一张牌加伤 */
registerCardUseInterceptHook((state, user, card, _cardIdx, targets, extra) => {
    if (!isCuijinCard(card)) return false
    if (!user?.alive) return false
    const owner = state.generals.find(g => g.alive && hasSkill(g, LEJIU_CUIJIN)
        && (g === user || getAttackRange(g, user, state.generals).inRange))
    if (!owner) return false
    if (cuijinMarksOf(owner).some(m => m.cardId === card.id)) return false
    const pool = handAndEquipCards(owner).filter(c => !(owner === user && c.id === card.id))
    if (pool.length === 0) return false
    const ownerIdx = indexOfGeneral(state, owner)
    const userIdx = indexOfGeneral(state, user)
    const targetIndices = targets.map(t => indexOfGeneral(state, t)).filter(i => i >= 0)
    const pending: PendingResponse = {
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: ownerIdx,
        context: {
            skillId: LEJIU_CUIJIN,
            skillName: '催进',
            description: '你可以弃置一张牌，令此牌对目标角色造成的伤害 + 1',
            lejiu_cuijin_ownerIndex: ownerIdx,
            lejiu_cuijin_userIndex: userIdx,
            lejiu_cuijin_cardId: card.id,
            lejiu_cuijin_targetIndices: targetIndices,
            lejiu_cuijin_card: { ...card },
            lejiu_cuijin_extra: extra ? { ...extra } : undefined,
        },
    }
    state.pendingResponseQueue.unshift(pending)
    addLog(state, `【${getGeneralName(owner)}】可发动【催进】`)
    return true
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, LEJIU_CUIJIN, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const action = String(data.action ?? '')
    if (action === 'decline' || !general.alive) {
        state.pendingResponseQueue.shift()
        resumeCuijinCard(state, ctx, false)
        return
    }
    const ownerIdx = Number(ctx.lejiu_cuijin_ownerIndex ?? -1)
    const userIdx = Number(ctx.lejiu_cuijin_userIndex ?? -1)
    const cardId = String(ctx.lejiu_cuijin_cardId ?? '')
    const pool = handAndEquipCards(general).filter(c => !(ownerIdx === userIdx && c.id === cardId))
    if (pool.length === 0) {
        state.pendingResponseQueue.shift()
        resumeCuijinCard(state, ctx, false)
        return
    }
    state.pendingResponseQueue.shift()
    const pick: PendingResponse = {
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: ownerIdx,
        context: {
            skillId: ASK_LEJIU_CUIJIN_PICK,
            skillName: '催进',
            description: '弃置一张牌，令此牌对目标角色造成的伤害 + 1',
            count: 1,
            mode: 'discard',
            candidateCardIds: pool.map(c => c.id),
            lejiu_cuijin_ownerIndex: ownerIdx,
            lejiu_cuijin_userIndex: userIdx,
            lejiu_cuijin_cardId: cardId,
            lejiu_cuijin_targetIndices: ctx.lejiu_cuijin_targetIndices ?? [],
            lejiu_cuijin_card: ctx.lejiu_cuijin_card,
            lejiu_cuijin_extra: ctx.lejiu_cuijin_extra,
        },
    }
    state.pendingResponseQueue.unshift(pick)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, ASK_LEJIU_CUIJIN_PICK, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const ids: string[] = Array.isArray(data.cardIds) && data.cardIds.length > 0
        ? data.cardIds
        : data.cardId ? [data.cardId] : []
    if (ids.length !== 1) {
        state.pendingResponseQueue.shift()
        resumeCuijinCard(state, ctx, false)
        return
    }
    const cardId = ids[0]
    const ownerIdx = Number(ctx.lejiu_cuijin_ownerIndex ?? -1)
    const userIdx = Number(ctx.lejiu_cuijin_userIndex ?? -1)
    if (ownerIdx === userIdx && cardId === String(ctx.lejiu_cuijin_cardId ?? '')) {
        return { error: '不能弃置正在使用的牌' }
    }
    const inHand = general.hand.some(c => c.id === cardId)
    const inEquip = Object.values(general.equip).some(c => c?.id === cardId)
    if (!inHand && !inEquip) return { error: '请选择你的牌' }
    const detached = detachCardFromHandOrEquip(state, general, cardId)
    if ('error' in detached) return { error: detached.error }
    state.pendingResponseQueue.shift()
    discardCardsOf(state, general, [detached])
    addLog(state, `【${getGeneralName(general)}】【催进】弃置${cardFullName(detached)}`)
    resumeCuijinCard(state, ctx, true)
}) as ResponseHandler)

/** 给催进加伤：此牌对目标角色造成的伤害 +1（每张牌每名目标一次） */
registerDamageModifyHook('amount', 95, (ctx) => {
    const cardId = ctx.damageCardId
    if (!cardId) return 0
    const targetIdx = ctx.state.generals.indexOf(ctx.target)
    for (const owner of ctx.state.generals) {
        if (!owner.alive || !hasSkill(owner, LEJIU_CUIJIN)) continue
        const mark = cuijinMarksOf(owner).find(m => m.cardId === cardId)
        if (!mark) continue
        if (mark.targetIndices.length > 0 && !mark.targetIndices.includes(targetIdx)) continue
        const key = `lejiu_cuijin_dmg_${cardId}_${targetIdx}`
        if (ctx.staticDone.has(key)) continue
        ctx.staticDone.add(key)
        addLog(ctx.state, `【${getGeneralName(owner)}】【催进】此牌对【${getGeneralName(ctx.target)}】造成的伤害+1`)
        return 1
    }
    return 0
})

/** 催进补偿：每名目标限一次，此牌被无效 / 抵消或伤害被防止 → 乐就摸两张，对使用者造成1点伤害 */
/** 此牌被技能/防具无效或抵消时由核心调用 */
export function notifyLejiuCuijinNullified(state: GameState, cardId: string, targetIdx: number): void {
    notifyCuijinPenalty(state, cardId, targetIdx)
}

registerSlashDodgedHook((state, _attacker, target, card) => {
    if (!card) return
    notifyCuijinPenalty(state, card.id, indexOfGeneral(state, target))
})

registerDamagePreventedHook((state, _attacker, target, damageCardId) => {
    if (!damageCardId) return
    notifyCuijinPenalty(state, damageCardId, indexOfGeneral(state, target))
})

registerNegateCanceledHook((state, nw) => {
    if (!nw.trickCardId) return
    notifyCuijinPenalty(state, nw.trickCardId, nw.trickTargetIndex)
})

registerCardTargetedHook((state, user, card, targets) => {
    maybePangtongShenFengliao(state, user, card, targets)
})

registerCardNullifiedHook((state, cardId, targetIndex) => {
    notifyLejiuCuijinNullified(state, cardId, targetIndex)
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

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ZHANGBU_CHENGXIONG, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (String((data as any)?.action ?? 'confirm') === 'decline') return
    const ctx = ((pending.context ?? {}) as Record<string, any>)
    const x = Number(ctx.zhangbu_chengxiong_x ?? 1)
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && areaCardCount(g) >= x)
        .map(({ i }) => i)
    if (candidates.length === 0) {
        addLog(state, `【${getGeneralName(general)}】【惩凶】没有牌数大于等于${x}的角色`)
        return
    }
    askChooseTarget(
        state,
        general,
        ZHANGBU_CHENGXIONG,
        '惩凶',
        `选择一名牌数大于等于${x}的角色`,
        candidates,
        {
            zhangbu_chengxiong_x: x,
            zhangbu_chengxiong_color: ctx.zhangbu_chengxiong_color ?? '',
        },
    )
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ZHANGBU_CHENGXIONG, ((state, general, pending, data) => {
    const ctx = ((pending.context ?? {}) as Record<string, any>)
    const idx = Number((data as any)?.targetIndex ?? (data as any)?.generalIndex ?? -1)
    const target = state.generals[idx]
    const x = Number(ctx.zhangbu_chengxiong_x ?? 1)
    if (!target?.alive || areaCardCount(target) < x) return { error: '请选择一名牌数符合要求的角色' }
    state.pendingResponseQueue.shift()
    askSkill(
        state,
        general,
        ZHANGBU_CHENGXIONG_DISCARD,
        '惩凶',
        `是否弃置【${getGeneralName(target)}】的一张牌？`,
        {
            zhangbu_chengxiong_target: idx,
            zhangbu_chengxiong_color: ctx.zhangbu_chengxiong_color ?? '',
        },
        true,
    )
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ZHANGBU_CHENGXIONG_DISCARD, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (String((data as any)?.action ?? 'confirm') === 'decline') return
    const ctx = ((pending.context ?? {}) as Record<string, any>)
    const targetIdx = Number(ctx.zhangbu_chengxiong_target ?? -1)
    const target = state.generals[targetIdx]
    if (!target?.alive) return { error: '目标已死亡' }
    const ids = ownPickableIds(target, true)
    if (ids.length === 0) {
        addLog(state, `【${getGeneralName(target)}】没有牌可以弃置`)
        return
    }
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: ZHANGBU_CHENGXIONG_DISCARD,
            skillName: '惩凶',
            description: `选择弃置【${getGeneralName(target)}】的一张牌`,
            count: 1,
            candidateCardIds: ids,
            areaOwnerIndex: targetIdx,
            zhangbu_chengxiong_color: ctx.zhangbu_chengxiong_color ?? '',
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, ZHANGBU_CHENGXIONG_DISCARD, ((state, general, pending, data) => {
    const ctx = ((pending.context ?? {}) as Record<string, any>)
    const targetIdx = Number(ctx.areaOwnerIndex ?? -1)
    const target = state.generals[targetIdx]
    if (!target?.alive) return { error: '目标已死亡' }
    const ids = [...new Set((data as any)?.cardIds ?? ((data as any)?.cardId ? [(data as any).cardId] : []))] as string[]
    if (ids.length !== 1) return { error: '请选择一张牌' }
    const cardId = ids[0]
    const owned = ownPickableIds(target, true).includes(cardId)
    if (!owned) return { error: '只能选择该角色的牌' }
    const detached = detachCardFromHandOrEquip(state, target, cardId)
    if ('error' in detached) return { error: detached.error }
    const card = detached as Card
    state.pendingResponseQueue.shift()
    discardCardsOf(state, general, [card])
    addLog(state, `【${getGeneralName(general)}】【惩凶】弃置【${getGeneralName(target)}】的${cardFullName(card)}`)
    const trickColor = String(ctx.zhangbu_chengxiong_color ?? '')
    if (trickColor && cardColor(card) === trickColor) {
        addLog(state, `【${getGeneralName(general)}】【惩凶】颜色相同，对【${getGeneralName(target)}】造成1点伤害`)
        dealDamage(state, general, target, 1, undefined)
    }
}) as ResponseHandler)

// 登记「使用牌指定目标后」通用钩子（惩凶）
registerCardDeclaredHook((state, general, card, targets) => {
    maybeZhangbuChengxiongDeclared(state, general, card, targets)
})

// ═════════════════════════════════════════════════════════════
// 势贺齐 · 绮胄
// ═════════════════════════════════════════════════════════════

const HEQI_QIZHOU = 'heqi_shi_qizhou'
const HEQI_QIZHOU_TARGET = 'heqi_shi_qizhou_target'
const HEQI_QIZHOU_PICK = 'heqi_shi_qizhou_pick'

function areaZoneCardIds(g: GeneralInstance): Set<string> {
    const ids = new Set<string>()
    for (const c of g.judgeZone ?? []) ids.add(c.id)
    for (const c of Object.values(g.equip ?? {})) if (c) ids.add((c as Card).id)
    return ids
}

const heqiAreaBaseline = new WeakMap<GameState, Map<number, Set<string>>>()

/** 有牌进入势贺齐的判定区或装备区后：询问绮胄① */
function syncHeqiQizhouAreaEnter(state: GameState): void {
    const prev = heqiAreaBaseline.get(state)
    const cur = new Map<number, Set<string>>()
    state.generals.forEach((g, i) => cur.set(i, areaZoneCardIds(g)))
    heqiAreaBaseline.set(state, cur)
    if (!prev) return
    state.generals.forEach((owner, idx) => {
        if (!owner.alive || !hasSkill(owner, HEQI_QIZHOU)) return
        const before = prev.get(idx) ?? new Set<string>()
        const after = cur.get(idx) ?? new Set<string>()
        const entered = [...after].filter((id) => !before.has(id))
        if (entered.length === 0) return
        if (!state.generals.some((g) => g.alive && g.hand.length > 0)) return
        for (const cardId of entered) {
            if (state.pendingResponseQueue.some((p) => {
                const c = (p.context ?? {}) as Record<string, unknown>
                return (c.skillId === HEQI_QIZHOU || c.skillId === HEQI_QIZHOU_TARGET || c.skillId === HEQI_QIZHOU_PICK)
                    && c.heqi_shi_qizhou_card_id === cardId
            })) continue
            askSkill(
                state, owner, HEQI_QIZHOU, '绮胄',
                '有牌进入你的判定区或装备区：可以将一名角色的一张手牌标记为“应机”牌',
                { heqi_shi_qizhou_owner: idx, heqi_shi_qizhou_card_id: cardId },
                true,
            )
        }
    })
}

registerCardStateSyncHook(syncHeqiQizhouAreaEnter)

/** 回合结束后：所有角色将手牌中的“应机”牌置入弃牌堆 */
export function clearHeqiYingjiAtTurnEnd(state: GameState): void {
    let cleared = 0
    for (const g of state.generals) {
        if (!g.alive) continue
        const kept: Card[] = []
        for (const c of g.hand) {
            if (c.yingji) {
                state.discard.push(c)
                cleared += 1
            } else {
                kept.push(c)
            }
        }
        g.hand = kept
    }
    if (cleared > 0) addLog(state, `“应机”牌置入弃牌堆（${cleared}张）`)
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, HEQI_QIZHOU, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') === 'decline') return
    if (!general.alive || !hasSkill(general, HEQI_QIZHOU)) return
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && g.hand.length > 0)
        .map(({ i }) => i)
    if (candidates.length === 0) return
    askChooseTarget(
        state, general, HEQI_QIZHOU_TARGET, '绮胄',
        '选择一名有手牌的角色，将其一张手牌标记为“应机”牌',
        candidates,
        {
            heqi_shi_qizhou_owner: ctx.heqi_shi_qizhou_owner ?? indexOfGeneral(state, general),
            heqi_shi_qizhou_card_id: ctx.heqi_shi_qizhou_card_id,
        },
    )
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, HEQI_QIZHOU_TARGET, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const idx = Number((data as Record<string, unknown>).targetIndex)
    const target = state.generals[idx]
    if (!target?.alive || target.hand.length === 0) return
    if (!general.alive) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: HEQI_QIZHOU_PICK,
            skillName: '绮胄',
            description: `选择【${getGeneralName(target)}】的一张手牌标记为“应机”牌`,
            count: 1,
            minCount: 1,
            exactCount: true,
            candidateCardIds: target.hand.map((c) => c.id),
            heqi_shi_qizhou_owner: ctx.heqi_shi_qizhou_owner ?? indexOfGeneral(state, general),
            heqi_shi_qizhou_target: idx,
            heqi_shi_qizhou_card_id: ctx.heqi_shi_qizhou_card_id,
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, HEQI_QIZHOU_PICK, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const owner = state.generals[(ctx.heqi_shi_qizhou_owner as number) ?? indexOfGeneral(state, general)]
    const target = state.generals[(ctx.heqi_shi_qizhou_target as number) ?? -1]
    if (!owner?.alive || !target?.alive) return
    const raw = (data as Record<string, unknown>)
    const id = String(raw.cardId ?? (Array.isArray(raw.cardIds) ? (raw.cardIds as string[])[0] : '') ?? '')
    const card = target.hand.find((c) => c.id === id)
    if (!card) return
    card.yingji = true
    addLog(state, `【${getGeneralName(owner)}】【绮胄】将【${getGeneralName(target)}】的一张手牌标记为“应机”牌`)
    if (owner.heqiShiQizhouBonus) {
        owner.heqiShiQizhouBonus = false
        const drawn = drawForGeneral(state, owner, 2)
        owner.hand.push(...drawn)
        for (const c of drawn) c.yingji = true
        addLog(state, `【${getGeneralName(owner)}】【绮胄】下次发动后摸${drawn.length}张牌并标记为“应机”牌`)
    }
    if (isSlashCard(card)) {
        owner.heqiShiQizhouBonus = true
        addLog(state, `【${getGeneralName(owner)}】【绮胄】标记的牌为【杀】，下次以此法发动后摸两张牌并标记为“应机”牌`)
    }
}) as ResponseHandler)
