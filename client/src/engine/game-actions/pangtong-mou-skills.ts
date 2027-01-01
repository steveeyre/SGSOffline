import { enterDiscardPile } from './card-loss-hooks'
/**
 * 技能实现：谋庞统（寅谋 / 宏策）。
 *
 * 寅谋：转换技。
 *   ① 游戏开始时选择初始阴阳状态（`pangtongMouYinmouYang`，缺省按阳）。
 *   ② 一名角色的回合结束时，若某名存活角色本回合失去的手牌数 ≥ 其当前手牌数，
 *      可观看牌堆顶三张牌并将其中一张交给一名角色，按当前状态标记为阳牌 / 阴牌，然后转换形态。
 *   ③ 一名角色失去一张阳牌 / 阴牌时：阳 → 其摸体力值张牌（至多五张）；
 *      阴 → 其弃置体力值张手牌（不足全弃）。
 *      手牌失去计数与标记牌离开原持有者的检测都走 `registerCardStateSyncHook`。
 * 宏策：首轮开始时令一名角色选择一项并保留该选项，此后改为出牌阶段限一次。
 */
import {
    BasicCardName, Card, CardCategory, CardSuit, GameState, GeneralInstance, ResponseType,
    TrickCardName, TrickType, TurnPhase,
} from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { cardFullName } from '../card-utils'
import { pendingCtx } from '../pending-context'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { askChooseTarget, askSkill, drawForGeneral, drawToHand, removeCardFromHandOrEquip } from './damage'
import { askPickCard } from './skill-primitives'
import { cardKeepValue, currentPhaseKey, discardCardsOf, hasSkill, indexOfGeneral, markCentralCard } from './base'
import { engineDeps, isDamageCard } from './generals-shared'
import { cardLegalTargets } from '../legal-actions'
import { ensureDeck } from '../deck'
import { randomInt } from '../rng'
import { registerCardStateSyncHook } from './card-state-sync-hooks'

export const PANGTONG_MOU_YINMOU = 'pangtong_mou_yinmou'
export const PANGTONG_MOU_HONGCE = 'pangtong_mou_hongce'

function readIds(data: object): string[] {
    const d = data as Record<string, unknown>
    const raw = (d.cardIds as string[] | undefined) ?? (d.cardId ? [String(d.cardId)] : [])
    return [...new Set(raw.map(String))]
}

// ═════════════════════════════════════════════════════════════
// 寅谋：手牌失去计数与标记牌失去检测
// ═════════════════════════════════════════════════════════════

export type HandBaseline = { turn: number; maps: Map<number, Set<string>> }
export type MarkInfo = { owner: number; mark: 'yang' | 'yin' }
const handBaselines = new WeakMap<GameState, HandBaseline>()
const markBaselines = new WeakMap<GameState, Map<string, MarkInfo>>()

/** 跨线程上下文快照：寅谋的手牌基线与阴阳标记基线都挂在模块级 WeakMap 上 */
export interface PangtongMouSnapshot {
    hand: { turn: number; maps: Array<[number, string[]]> } | null
    marks: Array<[string, MarkInfo]>
}

export function exportPangtongMouContext(state: GameState): PangtongMouSnapshot {
    const hb = handBaselines.get(state)
    return {
        hand: hb ? { turn: hb.turn, maps: [...hb.maps.entries()].map(([idx, ids]) => [idx, [...ids]]) } : null,
        marks: [...(markBaselines.get(state)?.entries() ?? [])].map(([id, info]) => [id, { ...info }]),
    }
}

export function importPangtongMouContext(state: GameState, snap: PangtongMouSnapshot | undefined): void {
    if (!snap) return
    if (snap.hand) {
        const maps = new Map<number, Set<string>>()
        for (const [idx, ids] of snap.hand.maps) maps.set(idx, new Set(ids))
        handBaselines.set(state, { turn: snap.hand.turn, maps })
    } else {
        handBaselines.delete(state)
    }
    markBaselines.set(state, new Map(snap.marks.map(([id, info]) => [id, { ...info }])))
}

function collectMarkedCards(state: GameState): Map<string, MarkInfo> {
    const out = new Map<string, MarkInfo>()
    state.generals.forEach((g, owner) => {
        const areas: Card[] = [
            ...g.hand,
            ...Object.values(g.equip).filter((c): c is Card => !!c),
            ...(g.judgeZone ?? []),
            ...(g.generalPile ?? []),
        ]
        for (const c of areas) {
            if (c.pangtongMouMark) out.set(c.id, { owner, mark: c.pangtongMouMark })
        }
    })
    return out
}

function applyYinmouMarkLoss(state: GameState, ownerIdx: number, mark: 'yang' | 'yin'): void {
    const owner = state.generals[ownerIdx]
    if (!owner?.alive) return
    if (mark === 'yang') {
        const n = Math.min(Math.max(0, owner.hp), 5)
        if (n <= 0) return
        const drawn = drawForGeneral(state, owner, n)
        owner.hand.push(...drawn)
        addLog(state, `【${getGeneralName(owner)}】失去阳牌，摸${drawn.length}张牌`)
        return
    }
    const n = Math.min(Math.max(0, owner.hp), owner.hand.length)
    if (n <= 0) return
    const picked = [...owner.hand]
        .sort((a, b) => cardKeepValue(a) - cardKeepValue(b))
        .slice(0, n)
    for (const c of picked) {
        const i = owner.hand.findIndex(x => x.id === c.id)
        if (i >= 0) owner.hand.splice(i, 1)
    }
    discardCardsOf(state, owner, picked)
    addLog(state, `【${getGeneralName(owner)}】失去阴牌，弃置${picked.length}张手牌`)
}

registerCardStateSyncHook((state) => {
    // 1) 本回合每名角色失去的手牌数（按手牌 id 差集统计）
    const turn = state.turnSerial ?? 0
    const curHands = new Map<number, Set<string>>()
    state.generals.forEach((g, idx) => curHands.set(idx, new Set(g.hand.map(c => c.id))))
    const hb = handBaselines.get(state)
    if (!hb || hb.turn !== turn) {
        // 新回合只重置基线，不往所有武将身上写字段：快照同步钩子会在「点不发动」前也运行，
        // 无条件写入会让所有武将的 GameState 在拒绝响应时也发生变化。
    } else {
        state.generals.forEach((g, idx) => {
            const prev = hb.maps.get(idx) ?? new Set<string>()
            const cur = curHands.get(idx) ?? new Set<string>()
            let lost = 0
            for (const id of prev) if (!cur.has(id)) lost++
            if (lost > 0) {
                if (g.pangtongMouLostHandTurn !== turn) {
                    g.pangtongMouLostHandTurn = turn
                    g.pangtongMouLostHandCount = 0
                }
                g.pangtongMouLostHandCount = (g.pangtongMouLostHandCount ?? 0) + lost
            }
        })
    }
    handBaselines.set(state, { turn, maps: curHands })

    // 2) 阳/阴标记牌离开原持有者
    const curMarks = collectMarkedCards(state)
    const prevMarks = markBaselines.get(state)
    markBaselines.set(state, curMarks)
    if (!prevMarks) return
    for (const [id, info] of prevMarks) {
        const cur = curMarks.get(id)
        if (cur && cur.owner === info.owner && cur.mark === info.mark) continue
        applyYinmouMarkLoss(state, info.owner, info.mark)
    }
})

/** 游戏开始时：谋庞统选择寅谋的初始阴阳形态 */
export function maybePangtongMouYinmouGameStart(state: GameState): void {
    for (const owner of state.generals) {
        if (!owner.alive || !hasSkill(owner, PANGTONG_MOU_YINMOU)) continue
        if (owner.pangtongMouYinmouInitAsked) continue
        owner.pangtongMouYinmouInitAsked = true
        askSkill(state, owner, PANGTONG_MOU_YINMOU, '寅谋', '转换技：选择【寅谋】的初始阴阳状态', {
            options: [
                { action: 'yang', label: '选择阳' },
                { action: 'yin', label: '选择阴' },
            ],
            pangtong_mou_yinmou_stage: 'game_start',
            pangtong_mou_yinmou_owner: indexOfGeneral(state, owner),
        }, true)
    }
}

/** 回合结束时：若某名存活角色本回合失去的手牌数 ≥ 手牌数，谋庞统可发动寅谋 */
export function maybePangtongMouYinmouTurnEnd(state: GameState): void {
    for (const owner of state.generals) {
        if (!owner.alive || !hasSkill(owner, PANGTONG_MOU_YINMOU)) continue
        if (owner.pangtongMouYinmouAskedTurn === state.turnSerial) continue
        const anyQualified = state.generals.some(g => {
            if (!g.alive) return false
            const lost = g.pangtongMouLostHandTurn === state.turnSerial ? (g.pangtongMouLostHandCount ?? 0) : 0
            return lost > 0 && lost >= g.hand.length
        })
        if (!anyQualified) continue
        owner.pangtongMouYinmouAskedTurn = state.turnSerial
        askSkill(state, owner, PANGTONG_MOU_YINMOU, '寅谋',
            `有角色本回合失去的手牌数不小于其当前手牌数，是否发动【寅谋】？`, {
                options: [
                    { action: 'confirm', label: '发动：观看牌堆顶三张牌并交给一名角色' },
                    { action: 'decline', label: '不发动' },
                ],
                pangtong_mou_yinmou_stage: 'turn_end_confirm',
                pangtong_mou_yinmou_owner: indexOfGeneral(state, owner),
            })
        addLog(state, `【${getGeneralName(owner)}】可发动【寅谋】`)
    }
}

// ── 寅谋：确认 / 选牌 / 选交付对象 ──
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, PANGTONG_MOU_YINMOU, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const stage = String(ctx.pangtong_mou_yinmou_stage ?? '')
    const action = String(data.action ?? '')
    const owner = state.generals[ctx.pangtong_mou_yinmou_owner ?? indexOfGeneral(state, general)] ?? general
    if (stage === 'game_start') {
        state.pendingResponseQueue.shift()
        owner.pangtongMouYinmouYang = action !== 'yin'
        addLog(state, `【${getGeneralName(owner)}】【寅谋】初始形态为${owner.pangtongMouYinmouYang ? '阳' : '阴'}`)
        return
    }
    if (stage === 'turn_end_confirm') {
        state.pendingResponseQueue.shift()
        if (action !== 'confirm') {
            addLog(state, `【${getGeneralName(owner)}】放弃发动【寅谋】`)
            return
        }
        if (!owner.alive) return
        ensureDeck(state)
        const count = Math.min(3, state.deck.length)
        const revealed = state.deck.splice(Math.max(0, state.deck.length - count), count)
        if (revealed.length === 0) return
        askPickCard(state, owner, PANGTONG_MOU_YINMOU, '寅谋', '观看牌堆顶的牌，选择一张交给一名角色', {
            count: 1,
            mode: 'choose',
            candidateCardIds: revealed.map(c => c.id),
            extra: {
                minCount: 1,
                exactCount: true,
                mandatory: true,
                pangtong_mou_yinmou_stage: 'pick_card',
                pangtong_mou_yinmou_owner: ctx.pangtong_mou_yinmou_owner,
                pangtong_mou_yinmou_cards: revealed,
            },
        })
        addLog(state, `【${getGeneralName(owner)}】【寅谋】观看牌堆顶的：${revealed.map(cardFullName).join('、')}`)
    }
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, PANGTONG_MOU_YINMOU, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    if (ctx.pangtong_mou_yinmou_stage !== 'pick_card') return
    const ids = readIds(data)
    if (ids.length !== 1) return { error: '请选择一张牌' }
    const revealed = ctx.pangtong_mou_yinmou_cards ?? []
    const chosen = revealed.find(c => c.id === ids[0])
    if (!chosen) return { error: '只能选择观看的牌中的一张' }
    state.pendingResponseQueue.shift()
    const owner = state.generals[ctx.pangtong_mou_yinmou_owner ?? indexOfGeneral(state, general)] ?? general
    // 未选的两张按原顺序放回牌堆顶
    const rest = revealed.filter(c => c.id !== chosen.id)
    if (rest.length > 0) state.deck.push(...rest)
    const recipients = state.generals.map((g, i) => (g.alive ? i : -1)).filter(i => i >= 0)
    if (recipients.length === 0) return
    const mark: 'yang' | 'yin' = owner.pangtongMouYinmouYang === false ? 'yin' : 'yang'
    askChooseTarget(state, owner, PANGTONG_MOU_YINMOU, '寅谋',
        `将${cardFullName(chosen)}交给一名角色${mark === 'yang' ? '（标记为阳牌）' : '（标记为阴牌）'}`,
        recipients, {
            pangtong_mou_yinmou_stage: 'choose_recipient',
            pangtong_mou_yinmou_owner: ctx.pangtong_mou_yinmou_owner ?? indexOfGeneral(state, owner),
            pangtong_mou_yinmou_mark: mark,
            pangtong_mou_yinmou_cards: [chosen],
        })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, PANGTONG_MOU_YINMOU, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    if (ctx.pangtong_mou_yinmou_stage !== 'choose_recipient') return
    const tIdx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    if (tIdx === undefined) return { error: '请选择一名角色' }
    const target = state.generals[tIdx]
    if (!target?.alive) return { error: '请选择一名存活角色' }
    const chosen = (ctx.pangtong_mou_yinmou_cards ?? [])[0]
    if (!chosen) return { error: '选择的牌已不存在' }
    const owner = state.generals[ctx.pangtong_mou_yinmou_owner ?? indexOfGeneral(state, general)] ?? general
    const mark: 'yang' | 'yin' = ctx.pangtong_mou_yinmou_mark ?? 'yang'
    state.pendingResponseQueue.shift()
    chosen.pangtongMouMark = mark
    target.hand.push(chosen)
    owner.pangtongMouYinmouYang = mark !== 'yang'
    addLog(state, `【${getGeneralName(owner)}】【寅谋】将${cardFullName(chosen)}交给【${getGeneralName(target)}】并标记为${mark === 'yang' ? '阳牌' : '阴牌'}`)
}) as ResponseHandler)

// ═════════════════════════════════════════════════════════════
// 宏策：首轮开始时令一名角色选择一项，此后改为出牌阶段限一次
// ═════════════════════════════════════════════════════════════

const HONGCE_TRICKS: Array<{ name: TrickCardName; label: string }> = [
    { name: TrickCardName.DISMANTLE, label: '过河拆桥' },
    { name: TrickCardName.STEAL, label: '顺手牵羊' },
    { name: TrickCardName.DUEL, label: '决斗' },
    { name: TrickCardName.FIRE_ATTACK, label: '火攻' },
    { name: TrickCardName.NEAR_FAR, label: '逐近弃远' },
    { name: TrickCardName.BINGLIN, label: '兵临城下' },
    { name: TrickCardName.CHUYI, label: '出其不意' },
    { name: TrickCardName.SHUIYAN, label: '水淹七军' },
    { name: TrickCardName.CHENHUO, label: '趁火打劫' },
    { name: TrickCardName.TUIXIN, label: '推心置腹' },
    { name: TrickCardName.MANTIAN_GUOHAI, label: '瞒天过海' },
]

function fakeSlash(): Card {
    return {
        id: 'pangtong_mou_hongce_slash_check',
        suit: CardSuit.NONE,
        value: 1,
        category: CardCategory.BASIC,
        name: BasicCardName.ATTACK,
        virtual: true,
    }
}

function fakeTrick(name: TrickCardName, suit: CardSuit = CardSuit.NONE, value = 1): Card {
    return {
        id: `pangtong_mou_hongce_${name}_check`,
        suit,
        value,
        category: CardCategory.TRICK,
        name,
        trickType: TrickType.INSTANT,
        virtual: true,
    }
}

function hongceMode1Usable(state: GameState, actor: GeneralInstance): boolean {
    if (!actor.alive) return false
    return cardLegalTargets(state, actor, fakeSlash()).some(i => i !== indexOfGeneral(state, actor))
}

function hongceAvailableTricks(state: GameState, actor: GeneralInstance, suit: CardSuit = CardSuit.NONE, value = 1): Array<{ name: TrickCardName; label: string; targets: number[] }> {
    const out: Array<{ name: TrickCardName; label: string; targets: number[] }> = []
    for (const t of HONGCE_TRICKS) {
        const card = fakeTrick(t.name, suit, value)
        const targets = cardLegalTargets(state, actor, card)
        if (targets.length > 0) out.push({ ...t, targets })
    }
    return out
}

function hongceOptionUsable(state: GameState, actor: GeneralInstance, option: 1 | 2 | 3): boolean {
    if (!actor.alive) return false
    if (option === 1) return hongceMode1Usable(state, actor)
    if (option === 2) return actor.hand.length > 0 && hongceAvailableTricks(state, actor).length > 0
    return true
}

function hongceOptionsFor(state: GameState, actor: GeneralInstance): Array<Record<string, unknown>> {
    const make = (option: 1 | 2 | 3, label: string) => {
        const usable = hongceOptionUsable(state, actor, option)
        return {
            action: `option${option}`,
            label,
            ...(usable ? {} : { disabled: true, disabledReason: option === 2 ? '没有可重铸的手牌或没有合法锦囊目标' : '攻击范围内没有合法目标' }),
        }
    }
    return [
        make(1, '① 将一半手牌（向上取整）置入弃牌堆并随机获得等量伤害牌，然后视为使用无次数限制的【杀】'),
        make(2, '② 重铸一张手牌，视为使用一张仅指定一个目标的普通锦囊牌'),
        make(3, '③ 摸三张牌，这些牌不计入手牌上限'),
    ]
}

/** 首轮开始时：谋庞统令一名角色选择一项 */
export function maybePangtongMouHongceRoundStart(state: GameState): void {
    if (state.roundState && state.roundState.roundNumber !== 1) return
    if (!state.roundState && (state.roundSerial ?? 0) > 0) return
    for (const owner of state.generals) {
        if (!owner.alive || !hasSkill(owner, PANGTONG_MOU_HONGCE)) continue
        if (owner.pangtongMouHongceMode !== undefined) continue
        const candidates = state.generals.map((g, i) => (g.alive ? i : -1)).filter(i => i >= 0)
        if (candidates.length === 0) continue
        askChooseTarget(state, owner, PANGTONG_MOU_HONGCE, '宏策',
            '首轮开始：选择一名角色，令其选择一项', candidates, {
                pangtong_mou_hongce_stage: 'choose_actor',
                pangtong_mou_hongce_owner: indexOfGeneral(state, owner),
            })
        addLog(state, `【${getGeneralName(owner)}】发动【宏策】`)
    }
}

function startHongceOption(
    state: GameState,
    owner: GeneralInstance,
    actor: GeneralInstance,
    option: 1 | 2 | 3,
    active: boolean,
): { error: string } | void {
    if (!actor.alive) return { error: '选择的角色已不在场' }
    if (!hongceOptionUsable(state, actor, option)) return { error: '该角色无法执行所选选项' }
    if (!active && owner.pangtongMouHongceMode === undefined) owner.pangtongMouHongceMode = option
    const ownerIdx = indexOfGeneral(state, owner)
    const actorIdx = indexOfGeneral(state, actor)
    if (option === 3) {
        const cards = drawToHand(state, actor, 3)
        for (const c of cards) c.pangtongMouNoHandLimit = true
        addLog(state, `【${getGeneralName(actor)}】【宏策】摸${cards.length}张牌，这些牌不计入手牌上限`)
        return
    }
    if (option === 1) {
        const count = Math.ceil(actor.hand.length / 2)
        if (count === 0 || actor.hand.length === 0) {
            finishHongceOption1(state, actor, ownerIdx, actorIdx, 0)
            return
        }
        askPickCard(state, actor, PANGTONG_MOU_HONGCE, '宏策',
            `将${count}张手牌置入弃牌堆，随机获得等量伤害牌，然后视为使用一张无次数限制的【杀】`, {
                count,
                mode: 'discard',
                candidateCardIds: actor.hand.map(c => c.id),
                extra: {
                    minCount: count,
                    exactCount: true,
                    mandatory: true,
                    pangtong_mou_hongce_stage: 'option1_pick',
                    pangtong_mou_hongce_owner: ownerIdx,
                    pangtong_mou_hongce_actor: actorIdx,
                    pangtong_mou_hongce_option: 1,
                },
            })
        return
    }
    // option 2：先重铸一张手牌
    askPickCard(state, actor, PANGTONG_MOU_HONGCE, '宏策',
        '选择一张手牌重铸，然后视为使用一张仅指定一个目标的普通锦囊牌', {
            count: 1,
            mode: 'recast',
            candidateCardIds: actor.hand.map(c => c.id),
            extra: {
                minCount: 1,
                exactCount: true,
                mandatory: true,
                pangtong_mou_hongce_stage: 'option2_recast',
                pangtong_mou_hongce_owner: ownerIdx,
                pangtong_mou_hongce_actor: actorIdx,
                pangtong_mou_hongce_option: 2,
            },
        })
}

function finishHongceOption1(
    state: GameState,
    actor: GeneralInstance,
    ownerIdx: number,
    actorIdx: number,
    gainCount: number,
): void {
    if (!actor.alive) return
    ensureDeck(state)
    let gained = 0
    for (let i = 0; i < gainCount; i++) {
        const candidates = state.deck
            .map((c, idx) => ({ c, idx }))
            .filter(x => isDamageCard(x.c))
        if (candidates.length === 0) break
        const pick = candidates[randomInt(candidates.length)]
        state.deck.splice(pick.idx, 1)
        actor.hand.push(pick.c)
        gained++
    }
    if (gained > 0) addLog(state, `【${getGeneralName(actor)}】【宏策】随机获得${gained}张伤害牌`)
    const legalTargets = cardLegalTargets(state, actor, fakeSlash())
        .filter(i => state.generals[i]?.alive && i !== indexOfGeneral(state, actor))
    if (legalTargets.length === 0) {
        addLog(state, `【${getGeneralName(actor)}】【宏策】没有可指定的【杀】目标`)
        return
    }
    askChooseTarget(state, actor, PANGTONG_MOU_HONGCE, '宏策',
        '视为使用一张无次数限制的【杀】，选择目标', legalTargets, {
            pangtong_mou_hongce_stage: 'option1_target',
            pangtong_mou_hongce_owner: ownerIdx,
            pangtong_mou_hongce_actor: actorIdx,
            pangtong_mou_hongce_option: 1,
        })
}

// ── 宏策：主动技入口（首轮转化后） ──
registerSkillHandler(PANGTONG_MOU_HONGCE, (state, general) => {
    if (!hasSkill(general, PANGTONG_MOU_HONGCE)) return { error: '你没有此技能' }
    if (general.pangtongMouHongceMode === undefined) return { error: '【宏策】须先在首轮开始时选择一项' }
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '只能在出牌阶段发动' }
    if (state.activeGeneralIndex !== indexOfGeneral(state, general)) return { error: '只能在自己的出牌阶段发动' }
    if (general.pangtongMouHongcePhaseKey === currentPhaseKey(state)) return { error: '本阶段已发动过【宏策】' }
    const mode = general.pangtongMouHongceMode
    const candidates = state.generals
        .map((g, i) => (g.alive && hongceOptionUsable(state, g, mode) ? i : -1))
        .filter(i => i >= 0)
    if (candidates.length === 0) return { error: '没有可执行该选项的角色' }
    askChooseTarget(state, general, PANGTONG_MOU_HONGCE, '宏策',
        '选择一名角色执行【宏策】的选项', candidates, {
            pangtong_mou_hongce_stage: 'active_actor',
            pangtong_mou_hongce_owner: indexOfGeneral(state, general),
            pangtong_mou_hongce_option: mode,
        })
})

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, PANGTONG_MOU_HONGCE, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const stage = String(ctx.pangtong_mou_hongce_stage ?? '')
    const tIdx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    if (tIdx === undefined) return { error: '请选择一名角色' }
    const target = state.generals[tIdx]
    if (!target?.alive) return { error: '请选择一名存活角色' }
    if (stage === 'choose_actor' || stage === 'active_actor') {
        const owner = state.generals[ctx.pangtong_mou_hongce_owner ?? -1]
        if (!owner?.alive) return { error: '谋庞统已不在场' }
        if (stage === 'active_actor') {
            const mode = (ctx.pangtong_mou_hongce_option ?? owner.pangtongMouHongceMode) as 1 | 2 | 3
            if (!mode) return { error: '【宏策】尚未选择选项' }
            if (owner.pangtongMouHongcePhaseKey === currentPhaseKey(state)) return { error: '本阶段已发动过【宏策】' }
            if (!hongceOptionUsable(state, target, mode)) return { error: '该角色无法执行所选选项' }
            state.pendingResponseQueue.shift()
            owner.pangtongMouHongcePhaseKey = currentPhaseKey(state)
            const res = startHongceOption(state, owner, target, mode, true)
            if (res) return res
            return
        }
        state.pendingResponseQueue.shift()
        const options = hongceOptionsFor(state, target)
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: tIdx,
            context: {
                skillId: PANGTONG_MOU_HONGCE,
                skillName: '宏策',
                description: '选择一项执行（此后【宏策】改为出牌阶段限一次且仅保留此选项）',
                options,
                pangtong_mou_hongce_stage: 'option_choose',
                pangtong_mou_hongce_owner: ctx.pangtong_mou_hongce_owner,
                pangtong_mou_hongce_actor: tIdx,
            },
        })
        return
    }
    if (stage === 'option1_target') {
        const actor = state.generals[ctx.pangtong_mou_hongce_actor ?? indexOfGeneral(state, general)] ?? general
        if (!actor?.alive) return { error: '角色已不在场' }
        if (tIdx === indexOfGeneral(state, actor)) return { error: '不能对自己使用【杀】' }
        state.pendingResponseQueue.shift()
        const res = engineDeps().useVirtualSlash(state, actor, tIdx, { label: '【宏策】', noLimit: true })
        if (res && 'error' in res) addLog(state, `【${getGeneralName(actor)}】【宏策】无法使用【杀】：${res.error}`)
        return
    }
    if (stage === 'option2_target') {
        const actor = state.generals[ctx.pangtong_mou_hongce_actor ?? indexOfGeneral(state, general)] ?? general
        if (!actor?.alive) return { error: '角色已不在场' }
        const trick = String(ctx.pangtong_mou_hongce_trick ?? '') as TrickCardName
        const suit = (ctx.pangtong_mou_hongce_suit ?? CardSuit.NONE) as CardSuit
        const value = ctx.pangtong_mou_hongce_value ?? 1
        if (!HONGCE_TRICKS.some(t => t.name === trick)) return { error: '锦囊牌名无效' }
        if (!cardLegalTargets(state, actor, fakeTrick(trick, suit, value)).includes(tIdx)) {
            return { error: '该角色不是此锦囊的合法目标' }
        }
        state.pendingResponseQueue.shift()
        engineDeps().executeVirtualTrick(state, actor, trick, suit, value, [tIdx], false)
    }
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, PANGTONG_MOU_HONGCE, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const stage = String(ctx.pangtong_mou_hongce_stage ?? '')
    const action = String(data.action ?? '')
    if (stage === 'option_choose') {
        const owner = state.generals[ctx.pangtong_mou_hongce_owner ?? -1]
        const actor = state.generals[ctx.pangtong_mou_hongce_actor ?? indexOfGeneral(state, general)] ?? general
        if (!owner?.alive || !actor?.alive) return { error: '角色已不在场' }
        if (owner.pangtongMouHongceMode !== undefined) return { error: '【宏策】已经选择过选项' }
        const option = action === 'option1' ? 1 : action === 'option2' ? 2 : action === 'option3' ? 3 : 0
        if (!option) return { error: '请选择一项' }
        if (!hongceOptionUsable(state, actor, option)) return { error: '该选项此刻无法执行' }
        state.pendingResponseQueue.shift()
        const res = startHongceOption(state, owner, actor, option, false)
        if (res) return res
        return
    }
    if (stage === 'pick_trick') {
        const actor = state.generals[ctx.pangtong_mou_hongce_actor ?? indexOfGeneral(state, general)] ?? general
        const suit = (ctx.pangtong_mou_hongce_suit ?? CardSuit.NONE) as CardSuit
        const value = ctx.pangtong_mou_hongce_value ?? 1
        const name = action.startsWith('trick:') ? action.slice(6) : ''
        if (!HONGCE_TRICKS.some(t => t.name === name)) return { error: '请选择一张普通锦囊牌' }
        const trick = name as TrickCardName
        const targets = cardLegalTargets(state, actor, fakeTrick(trick, suit, value))
        if (targets.length === 0) return { error: '该锦囊没有合法目标' }
        state.pendingResponseQueue.shift()
        askChooseTarget(state, actor, PANGTONG_MOU_HONGCE, '宏策',
            `视为使用【${HONGCE_TRICKS.find(t => t.name === trick)?.label ?? name}】，选择目标`, targets, {
                pangtong_mou_hongce_stage: 'option2_target',
                pangtong_mou_hongce_owner: ctx.pangtong_mou_hongce_owner,
                pangtong_mou_hongce_actor: ctx.pangtong_mou_hongce_actor,
                pangtong_mou_hongce_trick: name,
                pangtong_mou_hongce_suit: suit,
                pangtong_mou_hongce_value: value,
            })
    }
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, PANGTONG_MOU_HONGCE, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const stage = String(ctx.pangtong_mou_hongce_stage ?? '')
    const actor = state.generals[ctx.pangtong_mou_hongce_actor ?? indexOfGeneral(state, general)] ?? general
    if (!actor?.alive) return { error: '角色已不在场' }
    const ids = readIds(data)
    if (stage === 'option1_pick') {
        const count = Number(ctx.count ?? Math.ceil(actor.hand.length / 2))
        if (ids.length !== count) return { error: `请选择${count}张手牌` }
        const cards: Card[] = []
        for (const id of ids) {
            const c = actor.hand.find(x => x.id === id)
            if (!c) return { error: '选择的手牌已不存在' }
            cards.push(c)
        }
        state.pendingResponseQueue.shift()
        for (const c of cards) {
            const i = actor.hand.findIndex(x => x.id === c.id)
            if (i >= 0) actor.hand.splice(i, 1)
        }
        enterDiscardPile(state, ...cards)
        for (const c of cards) markCentralCard(state, c)
        addLog(state, `【${getGeneralName(actor)}】【宏策】将${cards.map(cardFullName).join('、')}置入弃牌堆`)
        finishHongceOption1(
            state, actor,
            ctx.pangtong_mou_hongce_owner ?? -1,
            ctx.pangtong_mou_hongce_actor ?? indexOfGeneral(state, actor),
            cards.length,
        )
        return
    }
    if (stage === 'option2_recast') {
        if (ids.length !== 1) return { error: '请选择一张手牌' }
        const card = actor.hand.find(c => c.id === ids[0])
        if (!card) return { error: '选择的手牌已不存在' }
        const available = hongceAvailableTricks(state, actor, card.suit, card.value)
        if (available.length === 0) return { error: '没有可视为使用的普通锦囊牌' }
        state.pendingResponseQueue.shift()
        const removed = removeCardFromHandOrEquip(state, actor, card.id)
        if ('error' in removed) return { error: removed.error }
        const drawn = drawForGeneral(state, actor, 1)
        actor.hand.push(...drawn)
        addLog(state, `【${getGeneralName(actor)}】【宏策】重铸${cardFullName(card)}`)
        const refreshed = hongceAvailableTricks(state, actor, card.suit, card.value)
        if (refreshed.length === 0) {
            addLog(state, `【${getGeneralName(actor)}】【宏策】没有可视为使用的普通锦囊牌`)
            return
        }
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: indexOfGeneral(state, actor),
            context: {
                skillId: PANGTONG_MOU_HONGCE,
                skillName: '宏策',
                description: '选择一张仅指定一个目标的普通锦囊牌视为使用',
                options: refreshed.map(t => ({ action: `trick:${t.name}`, label: `视为使用【${t.label}】` })),
                pangtong_mou_hongce_stage: 'pick_trick',
                pangtong_mou_hongce_owner: ctx.pangtong_mou_hongce_owner,
                pangtong_mou_hongce_actor: ctx.pangtong_mou_hongce_actor,
                pangtong_mou_hongce_suit: card.suit,
                pangtong_mou_hongce_value: card.value,
            },
        })
        return
    }
    return { error: '未知的宏策选牌阶段' }
}) as ResponseHandler)