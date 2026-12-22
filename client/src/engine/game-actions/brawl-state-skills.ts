/**
 * 乱斗池技能实现 · 标记计数状态与技能限制。
 * 按技能机制归类；文本以 generals.ts 为准。
 */
import { BasicCardName, Card, CardCategory, CardSuit, EquipSlot, GameState, GeneralInstance, ResponseType, TrickCardName, TrickType, TurnPhase } from 'sgsoffline-shared'
import { addLog, getActiveGeneral, getAttackRange } from '../game-state'
import { getGeneralName } from '../generals'
import { cardFullName, isSlashName } from '../card-utils'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler, type SkillHandler } from '../skill-registry'
import { pendingCtx } from '../pending-context'
import { registerCardUseInterceptHook } from './card-use-intercept'
import { registerDamagePreventHook } from './damage-prevent-hooks'
import { registerDamageModifyHook } from './damage-modify-hooks'
import { registerDamageAftershock } from './damage-aftershock'
import { registerDeathRecordedHook } from './dying-hooks'
import { engineDeps } from './generals-shared'
import { askChooseTarget, askSkill, dealDamage, drawForGeneral } from './damage'
import { askPickCard } from './skill-primitives'
import { clearEquipSlot, currentRound, discardCardsOf, hasSkill, indexOfGeneral, isWithinDistanceOne, recoverHp } from './base'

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

/** 抚悼：游戏开始时选择一名其他角色作为同伴（local-match 调用） */
export function triggerDingfurenFudaoStart(state: GameState): void {
    for (const g of state.generals) {
        if (!g.alive || !hasSkill(g, DING_FUDAO)) continue
        const cands = state.generals
            .map((x, i) => ({ x, i }))
            .filter(({ x, i }) => x.alive && i !== indexOfGeneral(state, g))
            .map(({ i }) => i)
        if (cands.length === 0) continue
        const idx = indexOfGeneral(state, g)
        askChooseTarget(state, g, ASK_FUDAO_TARGET, '抚悼', '选择一名其他角色作为“抚悼”角色',
            cands)
        addLog(state, `【${getGeneralName(g)}】可发动【抚悼】选择一名同伴`)
    }
}

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ASK_FUDAO_TARGET, ((state, general, _pending, data) => {
    const tIdx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    const target = tIdx === undefined ? undefined : state.generals[tIdx]
    if (!target?.alive || target === general) return { error: '请选择一名其他角色' }
    state.pendingResponseQueue.shift()
    general.fudaoPartnerIndex = tIdx
    addLog(state, `【${getGeneralName(general)}】【抚悼】选择【${getGeneralName(target)}】为同伴`)
}) as ResponseHandler)

/** 抚悼 + 决裂：用牌拦截（互指摸牌、黑色牌指定丁夫人后的禁牌） */
registerCardUseInterceptHook((state, user, card, _cardIdx, targets) => {
    const turn = state.turnSerial ?? 0
    // 1) 抚悼：每回合第一次互相指定后各摸两张
    for (const owner of state.generals) {
        if (!owner.alive || !hasSkill(owner, DING_FUDAO)) continue
        const partnerIdx = owner.fudaoPartnerIndex
        const partner = partnerIdx === undefined ? undefined : state.generals[partnerIdx]
        if (!partner?.alive) continue
        const ownerIdx = indexOfGeneral(state, owner)
        const isPair = (user === owner && targets.includes(partner))
            || (user === partner && targets.includes(owner))
        if (!isPair) continue
        if (owner.fudaoPairTurn === turn) continue
        owner.fudaoPairTurn = turn
        const d1 = drawCardsTo(state, owner, 2)
        const d2 = drawCardsTo(state, partner, 2)
        addLog(state, `【${getGeneralName(owner)}】【抚悼】：与【${getGeneralName(partner)}】互相指定，各摸${d1}/${d2}张牌`)
    }
    // 2) 决裂：拥有决裂标记的角色使用黑色牌指定丁夫人后本回合不能再使用牌
    for (const target of targets) {
        const targetIdx = indexOfGeneral(state, target)
        if (!user.fudaoBrokenOwners?.includes(targetIdx)) continue
        if (!isBlackCard(card)) continue
        if (user.fudaoNoCardsTurn === turn) continue
        user.fudaoNoCardsTurn = turn
        addLog(state, `【${getGeneralName(user)}】的“决裂”生效：使用黑色牌指定【${getGeneralName(target)}】后本回合不能再使用牌`)
    }
    return false
})

/** 决裂①：受到丁夫人或“抚悼”角色造成的伤害 +1 */
registerDamageModifyHook('amount', 120, (ctx) => {
    if (!ctx.attacker || ctx.attacker === ctx.target) return 0
    const srcIdx = indexOfGeneral(ctx.state, ctx.attacker)
    if (!ctx.target.fudaoBrokenSources?.includes(srcIdx)) return 0
    if (ctx.staticDone.has('dingfuren_fudao_broken')) return 0
    ctx.staticDone.add('dingfuren_fudao_broken')
    addLog(ctx.state, `【决裂】：【${getGeneralName(ctx.target)}】受到【${getGeneralName(ctx.attacker)}】的伤害 +1`)
    return 1
})

/** 抚悼②：丁夫人或其同伴死亡后，击杀者获得“决裂”标记 */
registerDeathRecordedHook(40, (state, dead, killer) => {
    if (!killer?.alive) return
    for (const owner of state.generals) {
        if (!owner.alive || !hasSkill(owner, DING_FUDAO)) continue
        const partnerIdx = owner.fudaoPartnerIndex
        const partner = partnerIdx === undefined ? undefined : state.generals[partnerIdx]
        if (dead !== owner && dead !== partner) continue
        if (killer === owner || killer === partner) continue
        const ownerIdx = indexOfGeneral(state, owner)
        const partnerIdx2 = partner ? indexOfGeneral(state, partner) : -1
        killer.fudaoBrokenOwners = [...new Set([...(killer.fudaoBrokenOwners ?? []), ownerIdx])]
        killer.fudaoBrokenSources = [...new Set([
            ...(killer.fudaoBrokenSources ?? []),
            ownerIdx,
            ...(partnerIdx2 >= 0 ? [partnerIdx2] : []),
        ])]
        addLog(state, `【廉悼】${'/* 简化占位 */'}`)
        addLog(state, `【暴悼】`)
        addLog(state, `【抚悼】：【${getGeneralName(killer)}】获得“决裂”标记`)
    }
})
