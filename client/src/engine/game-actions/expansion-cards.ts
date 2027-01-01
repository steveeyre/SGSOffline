/**
 * 扩展卡（EX 包）的使用后钩子：蒺藜、坚白、捷悟、节武、渐见、拾昔、带砺标记。
 *
 * 依赖方向：只 import game-actions 的具体子模块与引擎公共模块，不反向 import index。
 */
import { BasicCardName, Card, CardCategory, GameState, GeneralInstance, ResponseType, TrickCardName, TrickType, TurnPhase } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { cardDisplayName, cardFullName, SUIT_SYMBOL, suitSymbol } from '../card-utils'
import { isSkillOrdinaryTrickCard } from '../cards'
import { cardNameLength } from '../card-name-length'
import { getGeneralName } from '../generals'
import { rememberCards } from '../ai-memory'
import { clanSkillIdOf, discardCardsOf, aliveGeneralIndices, generalAttackRange, equipCountOf, hasSkill, indexOfGeneral } from './base'
import { noteWanshaSpCardUsed } from './jiaxu-sp-skills'
import { noteHuanggaiZhaxiangCardUsed } from './huanggai-skills'
import { askChooseTarget, askSkill, chainGeneral, drawForGeneral, drawCardsForGeneral } from './damage'
import { drawAfterLoss } from './shangshi-timing'
import { noteSkillUsesReset } from '../rule-reconciler'
import { notifyRecast } from './recast-hooks'
import { registerResponseCardUseHook } from './response-card-use-hooks'

/** 带砺（罗宪）：手牌被展示时，将展示的牌标记为“带砺”牌（对所有人可见） */
export function markDaili(state: GameState, owner: GeneralInstance | undefined, cards: Card[]): void {
    if (!owner || !owner.alive || !hasSkill(owner, 'luoxian_daili')) return
    if (cards.length === 0) return
    const ids = owner.dailiCardIds ?? (owner.dailiCardIds = [])
    const newly: Card[] = []
    for (const card of cards) {
        if (!owner.hand.includes(card)) continue
        if (ids.includes(card.id)) continue
        ids.push(card.id)
        newly.push(card)
    }
    if (newly.length === 0) return
    rememberCards(state, state.generals.indexOf(owner), newly, '带砺')
    addLog(state, `【${getGeneralName(owner)}】【带砺】将${newly.map(c => cardFullName(c)).join('、')}标记为“带砺”牌`)
}

/** 使用或打出一张牌后的触发（行图 / 蒺藜 / 止息 / 戮连 / 默识） */
export function noteExpansionCardUsed(
    state: GameState,
    general: GeneralInstance,
    card: Card,
    targetIndices: number[] = [],
    attackRange?: number,
    playedByResponse = false,
    usedFromClanHand = true,
): void {
    // 完杀（SP贾诩）：其他角色使用红色基本牌时，贾诩摸两张牌
    noteWanshaSpCardUsed(state, general, card)
    if (!general.alive) return
    const selfIdx = indexOfGeneral(state, general)
    const isActive = state.activeGeneralIndex === selfIdx
    general.cardsUsedTurnCount = (general.cardsUsedTurnCount ?? 0) + 1
    if (isActive) general.cardsUsedPhaseCount = (general.cardsUsedPhaseCount ?? 0) + 1
    // 族钟氏：本回合使用过的牌数（不含打出/响应）与本轮使用过的牌数
    if (!playedByResponse) {
        general.usedCardsTurnNoResponse = (general.usedCardsTurnNoResponse ?? 0) + 1
        // 诈降（界黄盖）：记录本回合使用的牌数，用于「前 X 张牌」判定
        noteHuanggaiZhaxiangCardUsed(state, general)
        general.roundCardsUsed = (general.roundCardsUsed ?? 0) + 1
        // 死谏（势田丰）：被标记的角色使用下一张牌后须弃置一张牌
        if (general.sijianMarked) {
            general.sijianMarked = false
            const ownIds = [
                ...general.hand.map(c => c.id),
                ...Object.values(general.equip).filter((c): c is Card => !!c).map(c => c.id),
            ]
            if (ownIds.length > 0) {
                state.pendingResponseQueue.unshift({
                    type: ResponseType.SKILL_PICK_CARD,
                    targetGeneralIndex: selfIdx,
                    context: {
                        skillId: 'tianfeng_shi_sijian_discard',
                        skillName: '死谏',
                        count: 1,
                        mode: 'discard',
                        description: '【死谏】：使用一张牌后，弃置一张牌',
                        candidateCardIds: ownIds,
                    },
                })
                addLog(state, `【${getGeneralName(general)}】因【死谏】需弃置一张牌`)
            }
        }
        maybeJiejian(state, general, card, targetIndices)
    }
    // 明典（族陈群）：记录本回合使用过的牌名
    if (isActive && !playedByResponse) {
        const usedName = String(card.name)
        const usedNames = general.usedCardNamesThisTurn ?? []
        if (!usedNames.includes(usedName)) general.usedCardNamesThisTurn = [...usedNames, usedName]
    }
    // 拾昔 / 坚白（族陆郁生）
    if (!playedByResponse) {
        maybeShixiRecord(state, general, card, targetIndices)
        maybeJianbai(state, general, card, isActive, playedByResponse)
    }
    // 捷悟（族杨修）/ 中流（族王凌）
    if (!playedByResponse) {
        maybeJiewu(state, general, card, targetIndices)
        // 中流（族王凌 / 族王允）：这次用牌没有消耗同族角色的手牌 → 武将牌上的技能视为未发动过
        if (clanSkillIdOf(general, '_zhongliu')
            && !usedFromClanHand) {
            general.skillsUsedThisTurn = []
            noteSkillUsesReset(state, general, '*')
            // 中流：本批新宗族技能的自有次数/轮次字段一并视为未发动过。
            // 注意：开济的「每名角色每轮限一次」是角色维度的独立账本，不随本技能是否发动过而清；
            // 离论的「每种牌名每回合限一次」同理保留；限定技与各技能的自有阶段/回合标记才刷新。
            general.dianqueTurn = undefined
            general.shengmoRound = undefined
            general.lilunPhaseKey = undefined
            general.bolongPhaseKey = undefined
            general.anranPhaseKey = undefined
            general.usedLimitedSkills = (general.usedLimitedSkills ?? []).filter(id => !hasSkill(general, id))
            addLog(state, `【${getGeneralName(general)}】【中流】此牌不来自同族角色的手牌，本回合技能视为未发动过`)
        }
        // 岸然牌：本回合使用的下一张牌不能为「岸然」牌；用出任意其他牌后标记随之消失。
        // 响应里使用/打出的牌同样计入「下一张牌」并解除标记（作者确认口径）。
        if (card.anranBlockTurn !== state.turnSerial) {
            for (const c of general.hand) {
                if (c.anranBlockTurn === state.turnSerial) c.anranBlockTurn = undefined
            }
            for (const c of Object.values(general.equip)) {
                if (c && c.anranBlockTurn === state.turnSerial) c.anranBlockTurn = undefined
            }
        }
    }

    // 默识（SP蔡文姬）：记录出牌阶段使用的第一/第二张基本牌或普通锦囊
    // 延时锦囊不是「普通锦囊」，记录下来的牌名也没法当作普通锦囊使用
    if (!playedByResponse && hasSkill(general, 'caiwenji_sp_moshi') && isActive && state.turnPhase === TurnPhase.ACTION
        && (card.category === CardCategory.BASIC
            || isSkillOrdinaryTrickCard(card))) {
        const list = general.moshiCards ?? []
        if (list.length < 2) {
            general.moshiCards = [...list, { name: String(card.name), category: String(card.category) }]
        }
    }

    // 行图（裴秀）
    // 「倍数 → 不计次数」必须在用牌前的 dispatchCardUse 里判定（次数校验更早），这里只记录
    // 上一张点数、结算约数摸牌，以及清掉不是本张的旧标记
    if (hasSkill(general, 'peixiu_xingtu') && card.value > 0) {
        if (general.xingtuFreeCardId && general.xingtuFreeCardId !== card.id) general.xingtuFreeCardId = undefined
        const prev = general.xingtuLastPoint
        if (prev !== undefined && prev > 0) {
            if (prev % card.value === 0) {
                const n = drawCardsForGeneral(state, general, 1)
                addLog(state, `【${getGeneralName(general)}】【行图】${card.value} 是 ${prev} 的约数，摸${n}张牌`)
            } else if (card.value % prev === 0) {
                addLog(state, `【${getGeneralName(general)}】【行图】${card.value} 是 ${prev} 的倍数，此牌不计入次数限制`)
            }
        }
        general.xingtuLastPoint = card.value
    }

    // 蒺藜（沙摩柯）：一回合内使用或打出的第X张牌（X为攻击范围）
    if (hasSkill(general, 'shamoke_jili')) {
        // 装备牌会立刻改变自己的攻击范围，必须用“使用这张牌时”的范围
        const range = attackRange ?? generalAttackRange(state, general)
        if (range > 0 && general.cardsUsedTurnCount === range) {
            const cnt = range
            askSkill(state, general, 'shamoke_jili', '蒺藜',
                `你本回合使用或打出的第${cnt}张牌：摸${cnt}张牌`, { shamoke_jili_count: cnt })
            addLog(state, `【${getGeneralName(general)}】可发动【蒺藜】`)
        }
    }


    // 戮连（孙綝）：使用手牌中某类别的最后一张牌结算完成后
    // ①有目标体力值不大于你 → 此牌的全部目标进入连环状态；②有目标装备区牌数不大于你 → 你摸一张牌
    // 两项都成立时，由你选择一名体力值不为最小的角色，对其造成1点火焰伤害
    if (hasSkill(general, 'sunchen_shi_lulian') && targetIndices.length > 0
        && !general.hand.some(c => c.category === card.category)) {
        const lulianTargets = targetIndices
            .map(i => state.generals[i])
            .filter(g => g?.alive)
        const hpOk = lulianTargets.some(g => g.hp <= general.hp)
        const equipOk = lulianTargets.some(g => equipCountOf(g) <= equipCountOf(general))
        if (hpOk) {
            for (const g of lulianTargets) {
                if (!g.chained) chainGeneral(state, g, '戮连')
            }
            addLog(state, `【${getGeneralName(general)}】【戮连】：此牌的所有目标进入连环状态`)
        }
        if (equipOk) {
            drawCardsForGeneral(state, general, 1)
            addLog(state, `【${getGeneralName(general)}】【戮连】：摸一张牌`)
        }
        if (hpOk && equipOk) {
            const minHp = Math.min(...state.generals.filter(g => g.alive).map(g => g.hp))
            const victims = aliveGeneralIndices(state, g => g.hp > minHp)
            if (victims.length > 0) {
                state.pendingResponseQueue.push({
                    type: ResponseType.SKILL_CHOOSE_TARGET,
                    targetGeneralIndex: selfIdx,
                    context: {
                        skillId: 'sunchen_shi_lulian', skillName: '戮连',
                        description: '对一名体力值不为最小的角色造成1点火焰伤害',
                        candidateIndices: victims, mandatory: true,
                    },
                })
                addLog(state, `【${getGeneralName(general)}】【戮连】：选择一名体力值不为最小的角色`)
            }
        }
    }

    // 识预（王元姬）：被标记角色本回合“使用”过的牌的类别（打出不算）
    if (!playedByResponse && general.shiyuOwnerIndex !== undefined) {
        const usedCategory = String(card.category)
        const seen = general.shiyuUsedCategories ?? []
        if (!seen.includes(usedCategory)) general.shiyuUsedCategories = [...seen, usedCategory]
    }
    // 止息（孙鲁育 / 魅步授予）：第X张牌后或锦囊牌结算后，本阶段不能再使用牌
    const hasZhixi = hasSkill(general, 'sunluyu_zhixi') || !!general.meibuZhixi
    if (hasZhixi && isActive && state.turnPhase === TurnPhase.ACTION) {
        const used = general.cardsUsedPhaseCount ?? 0
        if (used >= general.hp || card.category === CardCategory.TRICK) {
            if (!general.zhixiPhase) {
                general.zhixiPhase = true
                addLog(state, `【${getGeneralName(general)}】【止息】：本阶段不能再使用牌`)
            }
        }
    }
}

/** 拾昔：记录单目标普通锦囊的花色与牌名
 *  可按牌名枚举判定的“单目标普通锦囊”：无中生有、过河拆桥、顺手牵羊、决斗、火攻、借刀杀人。
 *  南蛮/万箭/五谷/铁索属于多目标锦囊（或因可指定多名/重铸不能被定义为单目标），不记录。 */
const SHIXI_SINGLE_TARGET_TRICKS = new Set<string>([
    'draw_two', 'dismantle', 'steal', 'duel', 'fire_attack', 'borrow_sword',
])
export function maybeShixiRecord(state: GameState, general: GeneralInstance, card: Card, targetIndices: number[]): void {
    if (!hasSkill(general, 'luyusheng_zu_shixi')) return
    if (card.category !== CardCategory.TRICK || card.trickType !== TrickType.INSTANT) return
    const name = String(card.name)
    if (!SHIXI_SINGLE_TARGET_TRICKS.has(name)) return
    // 无中生有只指定自己，引擎里 targetIndices 可能为空；借刀杀人在引擎里按两名目标（持刀者 + 被杀者）结算
    if (name === 'draw_two') {
        if (targetIndices.length > 1) return
    } else if (name === 'borrow_sword') {
        if (targetIndices.length !== 2) return
    } else if (targetIndices.length !== 1) {
        return
    }
    const suit = String(card.suit)
    const records = general.shixiRecords ?? []
    if (records.some(r => r.suit === suit)) return
    general.shixiRecords = [...records, { suit, name }]
    addLog(state, `【${getGeneralName(general)}】【拾昔】记录${suitSymbol(card.suit)}牌【${cardDisplayName(card)}】`)
}

/** 坚白①：每回合每类别限一次，锁定——保留哪种花色由玩家选，其余手牌重铸 */
export function maybeJianbai(state: GameState, general: GeneralInstance, card: Card, isActive: boolean, playedByResponse: boolean): void {
    void isActive
    if (!hasSkill(general, 'luyusheng_zu_jianbai') || playedByResponse) return
    // 每回合每类别限一次：按 turnSerial 重置（任何角色的回合内使用牌都计入该回合）
    if (general.jianbaiUsedTurn !== state.turnSerial) {
        general.jianbaiUsedTurn = state.turnSerial
        general.jianbaiUsedCategories = []
        general.jianbaiKept = {}
        general.jianbaiTriggeredTurn = undefined
    }
    const category = String(card.category)
    if ((general.jianbaiUsedCategories ?? []).includes(category)) return
    if (general.hand.length === 0) return
    general.jianbaiUsedCategories = [...(general.jianbaiUsedCategories ?? []), category]
    general.jianbaiTriggeredTurn = state.turnSerial
    const counts = new Map<string, number>()
    for (const c of general.hand) counts.set(String(c.suit), (counts.get(String(c.suit)) ?? 0) + 1)
    const suits = [...counts.keys()]
    // 只有一种花色：没有可重铸的牌，按该花色直接结算
    if (suits.length <= 1) {
        if (suits.length === 1) settleJianbaiKeep(state, general, suits[0])
        return
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'luyusheng_zu_jianbai',
            skillName: '坚白',
            mandatory: true,
            description: '选择要保留的花色，其余手牌重铸',
            options: suits.map((suit) => ({
                action: `keep:${suit}`,
                label: `保留${SUIT_SYMBOL[suit] ?? suit}花色${counts.get(suit)}张，重铸其余${general.hand.length - (counts.get(suit) ?? 0)}张`,
            })),
        },
    })
    addLog(state, `【${getGeneralName(general)}】【坚白】选择要保留的花色`)
}

/** 坚白①的结算：保留指定花色的手牌，其余重铸并摸等量牌 */
export function settleJianbaiKeep(state: GameState, general: GeneralInstance, keepSuit: string): void {
    if (!general.alive) return
    const kept = general.hand.filter(c => String(c.suit) === keepSuit)
    const recast = general.hand.filter(c => String(c.suit) !== keepSuit)
    if (kept.length === 0) return
    let deferred = false
    if (recast.length > 0) {
        general.hand = kept
        discardCardsOf(state, general, recast)
        for (const c of recast) notifyRecast(state, general, c)
        deferred = drawAfterLoss(state, general, recast.length, {
            mode: 'general',
            log: `【${getGeneralName(general)}】【坚白】保留${kept.length}张同花色牌，重铸${recast.length}张并摸{n}张`,
        })
    }
    // 保留次数按本回合累计（三种类别各触发一次，同一张牌最多被保留三次）；无牌可重铸同样算一次保留
    const keptMap = { ...(general.jianbaiKept ?? {}) }
    for (const c of kept) keptMap[c.id] = (keptMap[c.id] ?? 0) + 1
    general.jianbaiKept = keptMap
    if (recast.length > 0 && !deferred) {
        const drawn = drawForGeneral(state, general, recast.length)
        general.hand.push(...drawn)
        addLog(state, `【${getGeneralName(general)}】【坚白】保留${kept.length}张同花色牌，重铸${recast.length}张并摸${drawn.length}张`)
    } else if (recast.length === 0) {
        addLog(state, `【${getGeneralName(general)}】【坚白】保留${kept.length}张同花色牌`)
    }
}

// 坚白①：响应中「使用」的牌（【闪】【桃】【无懈可击】等）同样触发；「打出」由
// playedByResponse 标记排除。已在本回合同类别用过的再次进入会被 usedCategories 挡住。
registerResponseCardUseHook((state, user, card) => {
    if (!user.alive) return
    maybeJianbai(state, user, card, state.activeGeneralIndex === indexOfGeneral(state, user), false)
})

/** 坚白②：回合结束时交给其他角色一张牌并摸X张（X为该牌本回合被保留的次数）——交给谁与给哪张都由玩家选 */
export function maybeJianbaiEnd(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, 'luyusheng_zu_jianbai')) return
    if (general.jianbaiTriggeredTurn !== state.turnSerial) return
    const others = state.generals.filter(g => g.alive && g !== general)
    if (general.hand.length === 0 || others.length === 0) return
    askChooseTarget(state, general, 'luyusheng_zu_jianbai_end', '坚白',
        '交给一名其他角色一张牌，然后摸X张牌（X为此牌本回合被保留的次数）',
        others.map(g => indexOfGeneral(state, g)))
    addLog(state, `【${getGeneralName(general)}】可发动【坚白】交给一名其他角色一张牌`)
}

/** 捷悟：使用牌指定其他角色为目标后，展示该角色的一张手牌（展示哪张由玩家选） */
export function maybeJiewu(state: GameState, owner: GeneralInstance, card: Card, targetIndices: number[]): void {
    if (!hasSkill(owner, 'yangxiu_zu_jiewu')) return
    if (owner.jiewuTurn !== state.turnSerial) return
    const ownerIdx = indexOfGeneral(state, owner)
    // 「使用牌指定其他角色为目标后，展示该角色的一张手牌」：被展示的是这张牌的目标角色，不是开局选定的可见角色
    const tIdx = targetIndices.find(i => i !== ownerIdx && state.generals[i]?.alive && state.generals[i].hand.length > 0)
    if (tIdx === undefined) return
    const target = state.generals[tIdx]
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: ownerIdx,
        context: {
            skillId: 'yangxiu_zu_jiewu_show',
            skillName: '捷悟',
            description: `展示【${getGeneralName(target)}】的一张手牌`,
            yangxiu_zu_jiewu_victimIndex: tIdx,
            yangxiu_zu_jiewu_cardSuit: String(card.suit),
            candidateCardIds: target.hand.map(c => c.id),
        },
    })
    addLog(state, `【${getGeneralName(owner)}】【捷悟】：选择展示【${getGeneralName(target)}】的一张手牌`)
}

/** 捷悟的展示结算；牌名本回合已展示过时，再询问“手牌较多的角色”要置顶哪张牌 */
export function settleJiewuShow(
    state: GameState,
    owner: GeneralInstance,
    victimIdx: number,
    cardId: string,
    usedSuit?: string,
): void {
    const victim = state.generals[victimIdx]
    if (!owner.alive || !victim?.alive) return
    const revealed = victim.hand.find(c => c.id === cardId)
    if (!revealed) return
    markDaili(state, victim, [revealed])
    owner.jiewuCount = (owner.jiewuCount ?? 0) + 1
    const repeated = (owner.jiewuRevealedIds ?? []).includes(revealed.id)
    owner.jiewuRevealedIds = [...(owner.jiewuRevealedIds ?? []), revealed.id]
    addLog(state, `【${getGeneralName(owner)}】【捷悟】展示【${getGeneralName(victim)}】的${cardFullName(revealed)}（${repeated ? '本回合已展示过' : '首次展示'}）`)
    if (usedSuit !== undefined && String(revealed.suit) === usedSuit) {
        const drawn = drawForGeneral(state, owner, 1)
        owner.hand.push(...drawn)
        addLog(state, `【捷悟】与使用的牌花色相同，摸${drawn.length}张牌`)
    }
    if (!repeated) return
    const rich = owner.hand.length >= victim.hand.length ? owner : victim
    if (rich.hand.length === 0) return
    const richIdx = indexOfGeneral(state, rich)
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: indexOfGeneral(state, owner),
        context: {
            skillId: 'yangxiu_zu_jiewu_top',
            skillName: '捷悟',
            description: `将【${getGeneralName(rich)}】的一张手牌置于牌堆顶`,
            yangxiu_zu_jiewu_top_richIndex: richIdx,
            candidateCardIds: rich.hand.map(c => c.id),
        },
    })
    addLog(state, `【${getGeneralName(owner)}】【捷悟】：选择将【${getGeneralName(rich)}】的哪张手牌置于牌堆顶`)
}

/** 捷悟②：把选中的牌置于牌堆顶 */
export function settleJiewuTop(state: GameState, owner: GeneralInstance, richIdx: number, cardId: string): void {
    const rich = state.generals[richIdx]
    if (!rich?.alive) return
    const idx = rich.hand.findIndex(c => c.id === cardId)
    if (idx < 0) return
    const moved = rich.hand.splice(idx, 1)[0]
    state.deck.unshift(moved)
    addLog(state, `【捷悟】将【${getGeneralName(rich)}】的${cardFullName(moved)}置于牌堆顶`)
}

/**
 * 捷谏：当你使用非装备牌指定目标后，若此牌为你本回合使用的第 X 张牌
 *（X 为此牌牌名字数），你可以令其中一名目标角色摸 X 张牌。
 *
 * 由 noteExpansionCardUsed 调用（那里已经统计了“本回合使用过的牌数”）。
 */
export function maybeJiejian(
    state: GameState,
    general: GeneralInstance,
    card: Card,
    targetIndices: number[],
): void {
    if (!general.alive || !hasSkill(general, 'zhongyu_zu_jiejian')) return
    if (card.category === CardCategory.EQUIPMENT) return
    const x = cardNameLength(card)
    if (x <= 0) return
    if ((general.usedCardsTurnNoResponse ?? 0) !== x) return
    const candidates = targetIndices.filter(idx => state.generals[idx]?.alive)
    // 桃、酒、无中生有等只指定自己的牌在引擎里 targetIndices 可能为空，按“目标包含自己”补上
    if (candidates.length === 0) {
        const selfOnly = (card.category === CardCategory.BASIC
            && (card.name === BasicCardName.PEACH || card.name === BasicCardName.WINE))
            || (card.category === CardCategory.TRICK && card.name === TrickCardName.DRAW_TWO)
        if (selfOnly) candidates.push(indexOfGeneral(state, general))
    }
    if (candidates.length === 0) return
    askChooseTarget(state, general, 'zhongyu_zu_jiejian', '捷谏',
        `此牌为你本回合使用的第${x}张牌：令其中一名目标角色摸${x}张牌`,
        candidates, { zhongyu_zu_jiejian_cardOrdinal: x })
    addLog(state, `【${getGeneralName(general)}】可发动【捷谏】（第${x}张牌）`)
}
