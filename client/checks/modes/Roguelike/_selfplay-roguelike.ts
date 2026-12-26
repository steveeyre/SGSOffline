/**
 * 爬塔模式原型自对弈：跑通「地图推进 → 战斗 → 奖励 → 牌堆改造」的最小闭环。
 *
 *   node scripts/run-engine-checks.mjs checks/modes/Roguelike/_selfplay-roguelike.ts [局数] [每幕节点数]
 */
import {
    BasicCardName, Card, CardCategory, CardSuit, EquipmentCardName, EquipSlot, Faction, ResponseType, TrickCardName, TrickType, TurnPhase,
    ActionUnitType,
    SeatRole,
} from 'sgsoffline-shared'
import { check, finishChecks } from '../../harness'
import { handleRespond, handleUseCard, negateWindowTimeout, processAutoExecutePending } from '../../../src/engine/game-actions'
import { dealDamage } from '../../../src/engine/game-actions/damage'
import { isSlashCard, isStabSlash } from '../../../src/engine/card-utils'
import { checkGameOver, isSlashLikeCard } from '../../../src/engine/game-state'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../../src/engine/local-match'
import { aiChooseUnit } from '../../../src/engine/ai-sim'
import { chooseActionUnit } from '../../../src/engine/turn-manager'
import {
    applyDrawPhaseHooks,
    applySlashPreHooks,
    registerDrawPhaseHook,
    registerSlashPreHook,
} from '../../../src/engine/rule-hooks'
import {
    applyRoundRules,
    beginOwnRound,
    beginRoguelikeBattle,
    createRogueContext,
    createRoguelikeBattle,
    ENEMY_TACTICS,
    enemyModsOf,
    KILL_VICTORY,
    recordDeaths,
    REST_HAND,
    runRoguelikeBattle,
    settleIdleEnemy,
    settleJudgeDraw,
    settleJudgeReveal,
    settleThunderJudge,
    settleTraces,
    spawnNextWave,
    victoryLabel,
} from '../../../src/modes/Roguelike/roguelike-battle'
import { battleOptionsFor, migrateRun, pendingDuelBattle } from '../../../src/modes/Roguelike/roguelike-session'
import { setRandomSeed } from '../../../src/engine/rng'
import {
    addCardToDeck, createRoguelikeDeck, DECK_MIN, removeFromDeck, upgradeDeckCard, upgradesFor,
} from '../../../src/modes/Roguelike/roguelike-cards'
import { FIXED_LAYERS, generateActMap, NODE_WEIGHTS, nextNodes, TRACKS } from '../../../src/modes/Roguelike/roguelike-map'
import { getGeneralById } from '../../../src/engine/generals'
import { bumpRogueRound } from '../../../src/modes/Roguelike/rogue-turn'
import { loadPatchBank } from '../../../src/engine/ai-variant'
import {
    applyBattleResult,
    actBattleEnemyPool,
    actCampaigns,
    applyDuelResult,
    battleSpecFor,
    buy,
    campHeal,
    chooseSkill,
    chooseTactic,
    continueDuel,
    createDuel,
    createRun,
    deployFromBench,
    nextDuelBattle,
    specialEliteFor,
    ensureSkillChoices,
    ensureTacticChoices,
    GOLD_BY_NODE,
    enterNode,
    nextChoices,
    PRICES,
    shopStock,
    skillPool,
    skillRarityOf,
    SPECIAL_CAMPAIGN_NAMES,
    SPECIAL_CAMPAIGNS,
    SPECIAL_CAMPAIGN_ORDER,
    makeConsumableCard,
    clearPending,
    grantConsumable,
    sealOptions,
    CAMPAIGN_FOES,
    pendingChoice,
    resolvePending,
    deckRemoveCards,
    deckUpgradeEntries,
    deckAddPool,
    tacticEffects,
    TACTICS,
    TACTIC_CATEGORIES,
    tacticCategoryOf,
    tacticDraftWeight,
} from '../../../src/modes/Roguelike/roguelike-run'
import { clearAiObjectiveProviders, aiObjectiveHint, registerAiObjectiveProvider } from '../../../src/engine/ai-objective-hint'
import { detectObjective } from '../../../src/engine/ai-objective'

const runs = Number(process.argv[2] ?? 2)
const nodesPerAct = Number(process.argv[3] ?? 6)

/** 每幕首领按种子抽取；断言特定战役时先找一个会抽到它的种子，避免绑死某个 seed */
function runWithBoss(bossId: string, difficulty: 1 | 2 | 3 | 4 | 5 | 6 = 1, from = 9000) {
    for (let seed = from; seed < from + 80; seed++) {
        const run = createRun(seed, difficulty)
        const node = run.actMap.layers[15][0]
        if (battleSpecFor(run, node).leaderId === bossId) return { run, node, seed }
    }
    throw new Error(`找不到会抽到 ${bossId} 的首领种子`)
}

// 回归只验爬塔规则。引擎的重搜索（PIMC / rollout）在原型规模的残局里会把
// 单步决策拖到分钟级，这里按补丁库关掉，规则判定不受影响。
const LIGHT_AI = {
    id: 'roguelike-check-light',
    rules: [],
    experiments: {
        macro_pimc: false, macro_pimc_deep: false, macro_focus: false, macro_rep_topk: false,
        macro_sequential: false, play_rollout: false, respond_rollout: false, negate_rollout: false,
        peach_rollout: false, value_prior: false, ismcts_root: false, kill_expectimax: false,
        opponent_expectimax: false, leaf_features: false,
    },
}
loadPatchBank({ warm: LIGHT_AI, cool: LIGHT_AI })

// ── 牌堆 ──
const deck = createRoguelikeDeck()
check('共用牌堆 52 张', deck.length === 52, deck.length)
const suitCounts: Record<string, number> = {}
const keys = new Set<string>()
for (const c of deck) {
    suitCounts[c.suit] = (suitCounts[c.suit] ?? 0) + 1
    keys.add(`${c.suit}${c.value}`)
}
const physicalSuits = [CardSuit.SPADE, CardSuit.HEART, CardSuit.CLUB, CardSuit.DIAMOND]
check('四花色各 13 张', physicalSuits.every(s => suitCounts[s] === 13), suitCounts)
check('初始牌堆无花色点数重复', keys.size === 52, `${keys.size} 个不同点数`)

const down = removeFromDeck(deck, deck[0].id)
check('删牌成功', down.ok && deck.length === 51)
const added = addCardToDeck(deck, 'qinglong')
check('加牌来自牌池', added.ok && deck.length === 52)
const rejected = addCardToDeck(deck, 'not_a_card')
check('牌池外的牌被拒绝', !rejected.ok)
while (deck.length > DECK_MIN) removeFromDeck(deck, deck[0].id)
check(`删到 ${DECK_MIN} 张后拒绝继续删`, !removeFromDeck(deck, deck[0].id).ok && deck.length === DECK_MIN)

// ── 牌堆升级：四张升级牌 ──
{
    const up = createRoguelikeDeck()
    const slash = up.find(c => c.name === BasicCardName.ATTACK)!
    const slashId = slash.id
    const opts = upgradesFor(slash)
    check('杀可升级为冰杀与刺杀', opts.length === 2 && opts.every(o => o.supported), opts.map(o => o.name))
    check('升级为冰杀', upgradeDeckCard(up, slashId, '冰杀').ok)
    const ice = up.find(c => c.name === BasicCardName.ICE_SLASH)!
    check('冰杀进牌堆、换新 id、仍被认作杀',
        ice.id !== slashId && isSlashCard(ice) && isSlashLikeCard(ice), ice.id)
    const slash2 = up.find(c => c.name === BasicCardName.ATTACK)!
    check('升级为刺杀', upgradeDeckCard(up, slash2.id, '刺杀').ok)
    const ci = up.find(c => c.name === BasicCardName.ASSASSINATE)!
    check('刺杀带刺【杀】语义', isStabSlash(ci) && isSlashCard(ci))
    const drawTwo = up.find(c => c.name === TrickCardName.DRAW_TWO)!
    check('无中生有升级为洞烛先机', upgradeDeckCard(up, drawTwo.id, '洞烛先机').ok
        && up.some(c => c.name === TrickCardName.CANDLE))
    const dismantle = up.find(c => c.name === TrickCardName.DISMANTLE)!
    check('过河拆桥升级为逐近弃远', upgradeDeckCard(up, dismantle.id, '逐近弃远').ok
        && up.some(c => c.name === TrickCardName.NEAR_FAR))
    check('升级不改变牌堆张数', up.length === 52, up.length)
    check('逐近弃远只能由拆/顺升级', upgradesFor(up.find(c => c.name === BasicCardName.PEACH)!).length === 0)
}

// ── 升级牌的结算（1v1 直接驱动引擎）──
function duelState(seed: number) {
    const state = createRoguelikeBattle({
        seed, deck: createRoguelikeDeck(), allyIds: ['sunquan'], coolIds: ['jiaxu'],
    })
    state.pendingResponseQueue.length = 0
    state.turnPhase = TurnPhase.ACTION
    const warm = state.generals.find(g => g.faction === Faction.WARM)!
    const cool = state.generals.find(g => g.faction === Faction.COOL)!
    return { state, warm, cool }
}

{
    const { state, warm } = duelState(5150)
    const candle: Card = {
        id: 'candle_1', suit: CardSuit.HEART, value: 7, category: CardCategory.TRICK,
        name: TrickCardName.CANDLE, trickType: TrickType.INSTANT,
    }
    warm.hand = [candle]
    const res = handleUseCard(state, HUMAN_PLAYER_ID, { cardId: 'candle_1', targetIndices: [] } as never)
    check('洞烛先机可以使用', !(res && 'error' in res), res)
    negateWindowTimeout(state)
    const gx = state.pendingResponseQueue.find(p => p.type === ResponseType.SKILL_GUANXING_ARRANGE)
    check('洞烛先机先卜算', !!gx && (gx.context as { mode?: string }).mode === 'busuan', gx?.type)
    if (gx) {
        const cards = (gx.context as { guanxingCards: Card[] }).guanxingCards
        const arrange = handleRespond(state, HUMAN_PLAYER_ID,
            { topCardIds: cards.map(c => c.id), bottomCardIds: [] } as never)
        check('卜算排列被接受', !(arrange && 'error' in arrange), arrange)
        check('卜算后摸 2 张', warm.hand.length === 2, warm.hand.length)
    }
}

{
    const { state, warm, cool } = duelState(5151)
    const nearFar: Card = {
        id: 'near_far_1', suit: CardSuit.HEART, value: 3, category: CardCategory.TRICK,
        name: TrickCardName.NEAR_FAR, trickType: TrickType.INSTANT,
    }
    const hostage: Card = {
        id: 'hostage_1', suit: CardSuit.CLUB, value: 4, category: CardCategory.BASIC, name: BasicCardName.PEACH,
    }
    warm.hand = [nearFar]
    cool.hand = [hostage]
    const res = handleUseCard(state, HUMAN_PLAYER_ID, { cardId: 'near_far_1', targetIndices: [1] } as never)
    check('逐近弃远可以使用', !(res && 'error' in res), res)
    negateWindowTimeout(state)
    const pick = state.pendingResponseQueue.find(p => p.type === ResponseType.TRICK_TARGET_CARD_PICK)
    check('距离 1 时逐近弃远改为获得牌',
        !!pick && (pick.context as { trickType?: string }).trickType === 'steal', pick?.type)
}

{
    const { state, warm, cool } = duelState(5152)
    const ice: Card = {
        id: 'ice_1', suit: CardSuit.SPADE, value: 8, category: CardCategory.BASIC,
        name: BasicCardName.ICE_SLASH, nature: 'normal',
    }
    const bait: Card = {
        id: 'bait_1', suit: CardSuit.CLUB, value: 5, category: CardCategory.BASIC, name: BasicCardName.PEACH,
    }
    warm.hand = [ice]
    cool.hand = [bait, { ...bait, id: 'bait_2' }]
    const hpBefore = cool.hp
    const res = handleUseCard(state, HUMAN_PLAYER_ID, { cardId: 'ice_1', targetIndices: [1] } as never)
    check('冰杀可以使用', !(res && 'error' in res), res)
    check('冰杀要求目标出闪', state.pendingResponseQueue.some(p => p.type === ResponseType.DODGE))
    handleRespond(state, AI_PLAYER_ID, { action: 'decline' } as never)
    const icePick = state.pendingResponseQueue.find(p => p.type === ResponseType.EQUIP_ICE_SWORD_PICK)
    check('冰杀改为弃目标两张牌',
        !!icePick && (icePick.context as { iceLabel?: string }).iceLabel === '冰杀', icePick?.type)
    check('冰杀不造成伤害', cool.hp === hpBefore, cool.hp)
}

{
    const { state, warm, cool } = duelState(5153)
    const ci: Card = {
        id: 'ci_1', suit: CardSuit.HEART, value: 10, category: CardCategory.BASIC,
        name: BasicCardName.ASSASSINATE, nature: 'normal',
    }
    const dodge: Card = {
        id: 'dodge_1', suit: CardSuit.DIAMOND, value: 6, category: CardCategory.BASIC, name: BasicCardName.DODGE,
    }
    warm.hand = [ci]
    cool.hand = [dodge, { ...dodge, id: 'dodge_2' }]
    const res = handleUseCard(state, HUMAN_PLAYER_ID, { cardId: 'ci_1', targetIndices: [1] } as never)
    check('刺杀可以使用', !(res && 'error' in res), res)
    handleRespond(state, AI_PLAYER_ID, { cardId: 'dodge_1' } as never)
    const stab = state.pendingResponseQueue.find(p =>
        p.type === ResponseType.SKILL_PICK_CARD
        && (p.context as { skillId?: string }).skillId === 'stab_discard')
    check('刺杀被闪抵消后仍须弃牌否则受伤', !!stab, stab?.type)
}

// ── 爬塔专属锦囊：加牌池与六张牌的结算 ──
for (const [key, name] of [
    ['binglin', TrickCardName.BINGLIN], ['chuyi', TrickCardName.CHUYI],
    ['shushang', TrickCardName.SHUSHANG], ['shuiyan', TrickCardName.SHUIYAN],
    ['chenhuo', TrickCardName.CHENHUO], ['tuixin', TrickCardName.TUIXIN],
] as const) {
    const pool = createRoguelikeDeck()
    const res = addCardToDeck(pool, key)
    check(`加牌池含${key}`, res.ok && pool.length === 53 && pool.some(c => c.name === name), res)
}

{
    // 兵临城下：牌堆顶四张＝杀、非杀、杀、非杀
    const { state, warm, cool } = duelState(5160)
    const binglin: Card = {
        id: 'binglin_1', suit: CardSuit.HEART, value: 7, category: CardCategory.TRICK,
        name: TrickCardName.BINGLIN, trickType: TrickType.INSTANT,
    }
    const slashA: Card = {
        id: 'bl_slash_a', suit: CardSuit.SPADE, value: 8, category: CardCategory.BASIC,
        name: BasicCardName.ATTACK, nature: 'normal',
    }
    const junkA: Card = {
        id: 'bl_junk_a', suit: CardSuit.HEART, value: 2, category: CardCategory.BASIC, name: BasicCardName.PEACH,
    }
    const slashB: Card = {
        id: 'bl_slash_b', suit: CardSuit.CLUB, value: 9, category: CardCategory.BASIC,
        name: BasicCardName.ATTACK, nature: 'normal',
    }
    const junkB: Card = {
        id: 'bl_junk_b', suit: CardSuit.DIAMOND, value: 3, category: CardCategory.BASIC, name: BasicCardName.PEACH,
    }
    warm.hand = [binglin]
    cool.hand = []
    state.deck = [slashA, junkA, slashB, junkB]
    const hp0 = cool.hp
    const res = handleUseCard(state, HUMAN_PLAYER_ID, { cardId: 'binglin_1', targetIndices: [1] } as never)
    check('兵临城下可以使用', !(res && 'error' in res), res)
    negateWindowTimeout(state)
    check('兵临城下逐张要求出闪', state.pendingResponseQueue.some(p => p.type === ResponseType.DODGE))
    for (let guard = 0; guard < 20 && state.pendingResponseQueue.length > 0; guard++) {
        if (state.pendingResponseQueue[0].type === ResponseType.DODGE) {
            handleRespond(state, AI_PLAYER_ID, { action: 'decline' } as never)
        } else {
            processAutoExecutePending(state)
        }
    }
    check('兵临城下两张杀都命中', cool.hp === hp0 - 2, cool.hp)
    check('兵临城下其余牌按原顺序回到牌堆顶',
        state.deck[0]?.id === junkA.id && state.deck[1]?.id === junkB.id,
        state.deck.slice(0, 2).map(c => c.id))
}

{
    // 出其不意：花色不同 → 1 点伤害；花色相同 → 无伤害
    function chuyiCard(id: string, suit: CardSuit): Card {
        return {
            id, suit, value: 8, category: CardCategory.TRICK,
            name: TrickCardName.CHUYI, trickType: TrickType.INSTANT,
        }
    }
    {
        const { state, warm, cool } = duelState(5161)
        warm.hand = [chuyiCard('cy_1', CardSuit.HEART)]
        cool.hand = [{ id: 'cy_other', suit: CardSuit.CLUB, value: 4, category: CardCategory.BASIC, name: BasicCardName.PEACH }]
        const hp0 = cool.hp
        const res = handleUseCard(state, HUMAN_PLAYER_ID, { cardId: 'cy_1', targetIndices: [1] } as never)
        check('出其不意可以使用', !(res && 'error' in res), res)
        negateWindowTimeout(state)
        check('出其不意花色不同时造成 1 点伤害', cool.hp === hp0 - 1, cool.hp)
    }
    {
        const { state, warm, cool } = duelState(5162)
        warm.hand = [chuyiCard('cy_2', CardSuit.HEART)]
        cool.hand = [{ id: 'cy_same', suit: CardSuit.HEART, value: 4, category: CardCategory.BASIC, name: BasicCardName.PEACH }]
        const hp0 = cool.hp
        const res = handleUseCard(state, HUMAN_PLAYER_ID, { cardId: 'cy_2', targetIndices: [1] } as never)
        check('出其不意（同花色）可以使用', !(res && 'error' in res), res)
        negateWindowTimeout(state)
        check('出其不意花色相同时不造成伤害', cool.hp === hp0, cool.hp)
    }
}

{
    // 树上开花：弃一张摸一张；弃装备牌额外多摸一张
    const shushangCard: Card = {
        id: 'ss_1', suit: CardSuit.CLUB, value: 9, category: CardCategory.TRICK,
        name: TrickCardName.SHUSHANG, trickType: TrickType.INSTANT,
    }
    const junk = (id: string): Card => ({
        id, suit: CardSuit.DIAMOND, value: 3, category: CardCategory.BASIC, name: BasicCardName.PEACH,
    })
    const weapon: Card = {
        id: 'ss_weapon', suit: CardSuit.SPADE, value: 6, category: CardCategory.EQUIPMENT,
        name: EquipmentCardName.GUDING_BLADE, equipSlot: EquipSlot.WEAPON, attackRange: 2,
    }
    {
        const { state, warm } = duelState(5163)
        warm.hand = [shushangCard, junk('ss_junk_1'), junk('ss_junk_2')]
        const res = handleUseCard(state, HUMAN_PLAYER_ID, { cardId: 'ss_1', targetIndices: [] } as never)
        check('树上开花可以使用', !(res && 'error' in res), res)
        negateWindowTimeout(state)
        const pick = state.pendingResponseQueue.find(p => p.type === ResponseType.SKILL_PICK_CARD
            && (p.context as { skillId?: string }).skillId === 'rogue_shushang')
        check('树上开花要求弃牌', !!pick, pick?.type)
        const handBefore = warm.hand.length
        handleRespond(state, HUMAN_PLAYER_ID, { cardIds: ['ss_junk_1'] } as never)
        check('树上开花弃一张摸一张', warm.hand.length === handBefore, warm.hand.length)
        check('树上开花弃掉的是指定的那张牌',
            state.discard.some(c => c.id === 'ss_junk_1') && !warm.hand.some(c => c.id === 'ss_junk_1'))
    }
    {
        const { state, warm } = duelState(5164)
        warm.hand = [{ ...shushangCard, id: 'ss_2' }, junk('ss_junk_3')]
        warm.equip.weapon = weapon
        const res = handleUseCard(state, HUMAN_PLAYER_ID, { cardId: 'ss_2', targetIndices: [] } as never)
        check('树上开花（带装备）可以使用', !(res && 'error' in res), res)
        negateWindowTimeout(state)
        const handBefore = warm.hand.length
        handleRespond(state, HUMAN_PLAYER_ID, { cardIds: ['ss_weapon'] } as never)
        check('树上开花弃装备牌额外多摸一张',
            !warm.equip.weapon && warm.hand.length === handBefore + 2, warm.hand.length)
    }
}

{
    // 水淹七军：弃装备区所有牌，或受到 1 点伤害
    const shuiyanCard: Card = {
        id: 'sy_1', suit: CardSuit.DIAMOND, value: 8, category: CardCategory.TRICK,
        name: TrickCardName.SHUIYAN, trickType: TrickType.INSTANT,
    }
    function armor(id: string): Card {
        return {
            id, suit: CardSuit.SPADE, value: 2, category: CardCategory.EQUIPMENT,
            name: EquipmentCardName.EIGHT_TRIGRAMS, equipSlot: EquipSlot.ARMOR,
        }
    }
    {
        const { state, warm, cool } = duelState(5165)
        warm.hand = [{ ...shuiyanCard, id: 'sy_a' }]
        cool.equip.armor = armor('sy_armor_a')
        const res = handleUseCard(state, HUMAN_PLAYER_ID, { cardId: 'sy_a', targetIndices: [1] } as never)
        check('水淹七军可以使用', !(res && 'error' in res), res)
        negateWindowTimeout(state)
        const ask = state.pendingResponseQueue.find(p => p.type === ResponseType.SKILL_ACTIVATE_CONFIRM
            && (p.context as { skillId?: string }).skillId === 'rogue_shuiyan')
        check('水淹七军由目标二选一', !!ask, ask?.type)
        handleRespond(state, AI_PLAYER_ID, { action: 'discard_equips' } as never)
        check('水淹七军弃置装备区所有牌', !cool.equip.armor && state.discard.some(c => c.id === 'sy_armor_a'))
    }
    {
        const { state, warm, cool } = duelState(5166)
        warm.hand = [{ ...shuiyanCard, id: 'sy_b' }]
        cool.equip.armor = armor('sy_armor_b')
        const hp0 = cool.hp
        const res = handleUseCard(state, HUMAN_PLAYER_ID, { cardId: 'sy_b', targetIndices: [1] } as never)
        check('水淹七军（受伤分支）可以使用', !(res && 'error' in res), res)
        negateWindowTimeout(state)
        handleRespond(state, AI_PLAYER_ID, { action: 'take_damage' } as never)
        check('水淹七军选择受伤时保留装备', !!cool.equip.armor && cool.hp === hp0 - 1, cool.hp)
    }
    {
        const { state, warm, cool } = duelState(5167)
        warm.hand = [{ ...shuiyanCard, id: 'sy_c' }]
        const res = handleUseCard(state, HUMAN_PLAYER_ID, { cardId: 'sy_c', targetIndices: [1] } as never)
        check('水淹七军不能指定装备区为空的目标', !!res && 'error' in res, res)
        void cool
    }
}

{
    // 趁火打劫：展示一张手牌，目标交牌或受到 1 点伤害
    const chenhuoCard: Card = {
        id: 'ch_1', suit: CardSuit.DIAMOND, value: 7, category: CardCategory.TRICK,
        name: TrickCardName.CHENHUO, trickType: TrickType.INSTANT,
    }
    {
        const { state, warm, cool } = duelState(5168)
        warm.hand = [{ ...chenhuoCard, id: 'ch_a' }]
        cool.hand = [{ id: 'ch_gift', suit: CardSuit.CLUB, value: 4, category: CardCategory.BASIC, name: BasicCardName.PEACH }]
        const res = handleUseCard(state, HUMAN_PLAYER_ID, { cardId: 'ch_a', targetIndices: [1] } as never)
        check('趁火打劫可以使用', !(res && 'error' in res), res)
        negateWindowTimeout(state)
        const ask = state.pendingResponseQueue.find(p => p.type === ResponseType.SKILL_ACTIVATE_CONFIRM
            && (p.context as { skillId?: string }).skillId === 'rogue_chenhuo')
        check('趁火打劫由目标二选一', !!ask, ask?.type)
        handleRespond(state, AI_PLAYER_ID, { action: 'give' } as never)
        check('趁火打劫交牌后归使用者', warm.hand.some(c => c.id === 'ch_gift') && cool.hand.length === 0)
    }
    {
        const { state, warm, cool } = duelState(5169)
        warm.hand = [{ ...chenhuoCard, id: 'ch_b' }]
        cool.hand = [{ id: 'ch_keep', suit: CardSuit.CLUB, value: 4, category: CardCategory.BASIC, name: BasicCardName.PEACH }]
        const hp0 = cool.hp
        const res = handleUseCard(state, HUMAN_PLAYER_ID, { cardId: 'ch_b', targetIndices: [1] } as never)
        check('趁火打劫（受伤分支）可以使用', !(res && 'error' in res), res)
        negateWindowTimeout(state)
        handleRespond(state, AI_PLAYER_ID, { action: 'take_damage' } as never)
        check('趁火打劫选择受伤时保留手牌', cool.hp === hp0 - 1 && cool.hand.length === 1, cool.hp)
    }
    {
        const { state, warm, cool } = duelState(5170)
        warm.hand = [{ ...chenhuoCard, id: 'ch_c' }]
        cool.hand = []
        const res = handleUseCard(state, HUMAN_PLAYER_ID, { cardId: 'ch_c', targetIndices: [1] } as never)
        check('趁火打劫不能指定没有手牌的目标', !!res && 'error' in res, res)
    }
}

{
    // 推心置腹：获得目标区域一张牌，然后交回等量手牌
    const { state, warm, cool } = duelState(5171)
    const tuixin: Card = {
        id: 'tx_1', suit: CardSuit.HEART, value: 6, category: CardCategory.TRICK,
        name: TrickCardName.TUIXIN, trickType: TrickType.INSTANT,
    }
    const junk: Card = {
        id: 'tx_junk', suit: CardSuit.DIAMOND, value: 3, category: CardCategory.BASIC, name: BasicCardName.PEACH,
    }
    const armor: Card = {
        id: 'tx_armor', suit: CardSuit.SPADE, value: 2, category: CardCategory.EQUIPMENT,
        name: EquipmentCardName.EIGHT_TRIGRAMS, equipSlot: EquipSlot.ARMOR,
    }
    warm.hand = [tuixin, junk]
    cool.hand = []
    cool.equip.armor = armor
    const res = handleUseCard(state, HUMAN_PLAYER_ID, { cardId: 'tx_1', targetIndices: [1] } as never)
    check('推心置腹可以使用', !(res && 'error' in res), res)
    negateWindowTimeout(state)
    const pick = state.pendingResponseQueue.find(p => p.type === ResponseType.TRICK_TARGET_CARD_PICK
        && (p.context as { skillId?: string }).skillId === 'rogue_tuixin')
    check('推心置腹先获得目标区域一张牌', !!pick, pick?.type)
    const pickRes = handleRespond(state, HUMAN_PLAYER_ID, { action: 'armor' } as never)
    check('推心置腹可以拿装备区的牌', !(pickRes && 'error' in pickRes) && warm.hand.some(c => c.id === 'tx_armor'), pickRes)
    const give = state.pendingResponseQueue.find(p => p.type === ResponseType.SKILL_GIVE_CARDS
        && (p.context as { skillId?: string }).skillId === 'rogue_tuixin_give')
    check('推心置腹要求交回等量手牌', !!give, give?.type)
    handleRespond(state, HUMAN_PLAYER_ID, { cardIds: ['tx_junk'] } as never)
    check('推心置腹把牌交给原目标', cool.hand.some(c => c.id === 'tx_junk') && !cool.equip.armor)
}

// ── 地图 ──
const map = generateActMap(4242, 1)
check('每幕 16 层', map.layers.length === 16)
check('固定层类型正确', Object.entries(FIXED_LAYERS).every(([layer, kind]) => {
    const nodes = map.layers[Number(layer) - 1]
    return nodes.length === 1 && nodes[0].kind === kind
}))
check('每层 1–3 个节点', map.layers.every(l => l.length >= 1 && l.length <= TRACKS), map.layers.map(l => l.length))
check('末层无出边', map.layers[15].every(n => n.next.length === 0))
check('第 1 层节点都能往下走', nextNodes(map, null).every(n => n.next.length > 0))
check('节点类型同层不重复', map.layers.every(l => new Set(l.map(n => n.kind)).size === l.length))
check('节点轨道号同层唯一', map.layers.every(l => new Set(l.map(n => n.col)).size === l.length))
check('非固定层都有分支（至少两个节点）',
    map.layers.every((l, i) => !!FIXED_LAYERS[i + 1] || l.length >= 2), map.layers.map(l => l.length))
check('除末���外每个节点都能往下走', map.layers.slice(0, 15).every(l => l.every(n => n.next.length > 0)))
check('除首层外每个节点都有入边', map.layers.slice(1).every(l => l.every(n =>
    map.layers[l[0].layer - 2].some(prev => prev.next.includes(n.id)))))
check('相邻层连线不交叉', map.layers.slice(0, 15).every((layer, li) => {
    const next = map.layers[li + 1]
    const edges: Array<[number, number]> = []
    for (const from of layer) {
        for (const id of from.next) {
            const to = next.find(n => n.id === id)
            if (to) edges.push([from.col, to.col])
        }
    }
    edges.sort((a, b) => a[0] - b[0] || a[1] - b[1])
    return edges.every((edge, i) => i === 0 || edge[1] >= edges[i - 1][1])
}))
check('整幕地图从入口全部可达', (() => {
    const seen = new Set<string>()
    const queue = nextNodes(map, null).map(n => n.id)
    while (queue.length > 0) {
        const id = queue.pop() as string
        if (seen.has(id)) continue
        seen.add(id)
        const node = map.layers.flat().find(n => n.id === id)
        if (node) queue.push(...node.next)
    }
    return seen.size === map.layers.flat().length
})())

const allNodes = map.layers.flat()
const noRepeatKind = (kind: string) => kind === 'camp' || kind === 'elite' || kind === 'chest'
check('第 14 层固定商店', map.layers[13].length === 1 && map.layers[13][0].kind === 'shop')
check('前 5 层无精英', map.layers.slice(0, 5).every(l => l.every(n => n.kind !== 'elite')))
check('营地 / 精英 / 宝箱不连续出现两次', allNodes.every(from =>
    from.next.every(id => {
        const to = allNodes.find(n => n.id === id)
        if (!to) return true
        return !(noRepeatKind(from.kind) && to.kind === from.kind)
    })))
check('节点池不再包含锻造台',
    NODE_WEIGHTS.every(n => (n.kind as string) !== 'forge')
    && allNodes.every(n => (n.kind as string) !== 'forge'))
const weightOf = Object.fromEntries(NODE_WEIGHTS.map(n => [n.kind, n.weight]))
check('节点权重：普通 55 / 精英 10 / 事件 20 / 宝箱 5 / 营地 5',
    weightOf.battle === 55 && weightOf.elite === 10 && weightOf.event === 20
    && weightOf.chest === 5 && weightOf.camp === 5, weightOf)

// ── 单局闭环 ──
for (let i = 0; i < runs; i++) {
    const seed = 9100 + i
    const run = createRun(seed, 1)
    check(`seed=${seed} 初始只有主将`, run.roster.length === 1)
    check(`seed=${seed} 开局日志记录种子`, run.log[0]?.includes(`种子 ${seed}`) === true, run.log[0])
    check(`seed=${seed} 狂暴阈值第 8 轮`, run.frenzyThreshold === 8)

    let steps = 0
    let battles = 0
    let wins = 0
    let broke = false
    while (steps < nodesPerAct * 2 && !broke) {
        const choices = nextChoices(run)
        if (choices.length === 0) break
        const node = choices[0]
        const res = enterNode(run, node.id)
        steps++

        if (res.kind === 'battle') {
            battles++
            const result = runRoguelikeBattle({
                seed: seed * 100 + steps,
                deck: run.deck,
                allyIds: res.spec.deploy ?? run.roster,
                coolIds: res.spec.enemies,
                npcId: res.spec.npcId,
                allyStartHp: res.spec.startHp,
                allyMaxHp: res.spec.maxHp,
                allySkills: res.spec.skills,
                frenzyThreshold: run.frenzyThreshold,
                enemyExtraHand: res.spec.extraHand,
                enemyExtraMaxHp: res.spec.extraMaxHp,
                enemyExtraDraw: res.spec.extraDraw,
                restEnabled: res.spec.rest,
                enemyChained: res.spec.enemyChained,
                allyEquip: res.spec.equip,
                allyExtraHand: res.spec.extraHandCards,
                enemyFirst: res.spec.enemyFirst,
                allyArmorGift: res.spec.allyArmorGift,
                enemyHandLimitMinus: res.spec.enemyHandLimitMinus,
                enemySlashDraw: res.spec.enemySlashDraw,
                allyMaxHpBonus: res.spec.allyMaxHpBonus,
                allyChain: res.spec.allyChain,
                allySlashNoRange: res.spec.allySlashNoRange,
                allyAvoidSlash: res.spec.allyAvoidSlash,
                lastStandSave: res.spec.lastStandSave,
                fireBonus: res.spec.fireBonus,
                roundEndDiscard: res.spec.roundEndDiscard,
                shareHand: res.spec.shareHand,
                waves: res.spec.waves,
                victory: res.spec.victory,
                tactic: res.spec.tactic,
                enemyTactics: res.spec.enemyTactics,
                enemyEquip: res.spec.enemyEquip,
                phaseShift: res.spec.phaseShift,
                roundStartDiscardMost: res.spec.roundStartDiscardMost,
                calmRoundDraw: res.spec.calmRoundDraw,
                damageReflect: res.spec.damageReflect,
                killDraw: res.spec.killDraw,
                lowHandDraw: res.spec.lowHandDraw,
                allySlashBonus: res.spec.allySlashBonus,
                firstDamageGuard: res.spec.firstDamageGuard,
                openingStrike: res.spec.openingStrike,
                lowHpGuard: res.spec.lowHpGuard,
                enemyMaxHpMinus: res.spec.enemyMaxHpMinus,
                roundStartDrain: res.spec.roundStartDrain,
                killRampage: res.spec.killRampage,
                scoutDiscard: res.spec.scoutDiscard,
                bulwark: res.spec.bulwark,
                breakSupply: res.spec.breakSupply,
                lonelySlash: res.spec.lonelySlash,
                hurtDraw: res.spec.hurtDraw,
                hitSilence: res.spec.hitSilence,
                maxRounds: 20,
            })
            check(`seed=${seed} 第 ${steps} 节点战斗未卡死`, result.ok, `steps=${result.steps} rounds=${result.rounds}`)
            if (!result.ok) {
                broke = true
                break
            }
            const won = result.outcome === 'win'
            if (won) wins++
            applyBattleResult(run, node.id, result)
            console.log(`       战斗 round=${result.rounds} steps=${result.steps} 胜=${won} 击破=${result.broken} 休整回场=${result.revived} 狂暴=${result.frenzyLevel}`)
            if (!won) broke = true
        }
    }

    console.log(`  run seed=${seed} 节点=${steps} 战斗=${battles} 胜=${wins} 金币=${run.gold} 牌堆=${run.deck.length} 幕=${run.act}`)
    check(`seed=${seed} 至少跑过一场战斗`, battles > 0)
    check(`seed=${seed} 牌堆仍不少于下限`, run.deck.length >= DECK_MIN)
    const spec = battleSpecFor(run, run.actMap.layers[0][0])
    check(`seed=${seed} 普通战斗敌人 1–3 名`, spec.enemies.length >= 1 && spec.enemies.length <= 3, spec.enemies)
}

// ── 休整（只计己方轮次，3 轮后以 3 点体力、3 张手牌回场）──
{
    const state = createRoguelikeBattle({
        seed: 7777,
        deck: createRoguelikeDeck(),
        allyIds: ['lvbu', 'caocao'],
        coolIds: ['jiaxu'],
    })
    const ctx = createRogueContext(6, state.roundState.roundNumber)
    const victim = state.generals.find(g => g.faction === Faction.WARM)
    check('建局给出我方武将', victim !== undefined)
    if (victim) {
        victim.alive = false
        recordDeaths(state, ctx)
        check('阵亡计入击破并进入休整', ctx.broken === 1 && ctx.restAt.size === 1)
        beginOwnRound(state, ctx)
        beginOwnRound(state, ctx)
        check('不足 3 个己方轮次不回场', !victim.alive, `己方轮次 ${ctx.ownRound}`)
        beginOwnRound(state, ctx)
        check('第 3 个己方轮次后回到战斗', victim.alive && victim.hp === 3, victim.hp)
        check('回场时补 3 张手牌', victim.hand.length >= REST_HAND, victim.hand.length)
        check('回场计入统计', ctx.revived === 1)
    }
}

// ── 多人战斗：验证多人局不会卡死 ──
{
    const result = runRoguelikeBattle({
        seed: 8888,
        deck: createRoguelikeDeck(),
        allyIds: ['lvbu', 'caocao', 'guanyu'],
        coolIds: ['jiaxu', 'dengai', 'sunquan'],
        frenzyThreshold: 6,
        restEnabled: true,
        maxRounds: 20,
    })
    check('3v3 战斗未卡死', result.ok, `steps=${result.steps} rounds=${result.rounds}`)
    console.log(`       3v3 round=${result.rounds} steps=${result.steps} winner=${result.winner} 击破=${result.broken} 休整回场=${result.revived} 狂暴=${result.frenzyLevel}`)
}

// ── 技能 / 战法 / 商店 / 体力 ──
{
    const run = createRun(9300, 1, 'sunquan')
    const choices = ensureSkillChoices(run)
    check('首领技能三选一给出 3 个', choices.length === 3, choices)
    const first = chooseSkill(run, 0)
    check('技能写入主将', (run.generalSkills[run.roster[0]] ?? []).length === 1, first)
    run.skillChoices = ['extra_a', 'extra_b']
    chooseSkill(run, 0)
    run.skillChoices = ['extra_c']
    const third = chooseSkill(run, 0)
    check('每名武将最多额外携带 2 个技能', (run.generalSkills[run.roster[0]] ?? []).length === 2, third)
    const commonSkills = skillPool(run, 'common')
    const rareSkills = skillPool(run, 'rare')
    check('技能池带普通 / 稀有稀有度',
        commonSkills.every(id => skillRarityOf(id) === 'common')
        && rareSkills.every(id => skillRarityOf(id) === 'rare')
        && rareSkills.length > 0, `${commonSkills.length}/${rareSkills.length}`)

    const effects = tacticEffects(['士气剥夺', '招募后勤'])
    check('士气剥夺 / 招募后勤落到建局参数',
        effects.enemyMaxHp === -1 && effects.allyHand === -2 && effects.allyDraw === 1, effects)
    const slashEffects = tacticEffects(['胆量剥夺', '隔山打牛', '潜龙在渊', '淬血'])
    check('胆量剥夺 / 隔山打牛 / 潜龙在渊 / 淬血落到建局参数',
        slashEffects.enemySlashMinus === 1 && slashEffects.ignoreEnemyArmor === true
        && slashEffects.allySlashPlus === 1 && slashEffects.cuixueDraw === 1, slashEffects)
    const more = tacticEffects(['屯粮积草', '破釜沉舟', '空城之计', '严刑峻法', '按兵不动', '反客为主', '哀兵必胜'])
    check('屯粮积草等 7 个战法落到建局参数',
        more.stockpile === 1 && more.lastStandDamage === 1 && more.emptyHandGuard === 1
        && more.firstHitBonus === 1 && more.holdFireRounds === 1
        && more.onEnemyDeathDraw === 1 && more.onAllyDownDraw === 2, more)
    const fortifyTactics = tacticEffects([
        '坚壁清野', '围魏救赵', '以逸待劳', '骄兵之计', '兵贵神速', '火烧连营', '背水一战', '草木皆兵',
    ])
    check('坚壁清野等 8 个战法落到建局参数',
        fortifyTactics.fortifySlash === 1 && fortifyTactics.intervene === 1 && fortifyTactics.restraintDraw === 1
        && fortifyTactics.overconfidence === 1 && fortifyTactics.rapidMarch === true && fortifyTactics.fireLink === 1
        && fortifyTactics.lastStandSlash === 1
        && fortifyTactics.enemyDraw === 1 && fortifyTactics.enemyHandPenalty === 1, fortifyTactics)
    ensureTacticChoices(run)
    ensureTacticChoices(run)
    const fresh = ensureTacticChoices(run)
    check('已拥有的战法不再进候选', !fresh.includes(run.tactics[0]), fresh)

    run.gold = 200
    const stock = shopStock(run)
    check('商店至少有 4 件商品', stock.length >= 4, stock.map(i => i.label))
    check('商店有大件与小件两档定价',
        stock.some(i => i.kind === 'rareTactic' && i.price === PRICES.rareTactic)
        && stock.some(i => i.kind === 'remove' && i.price === PRICES.removeFirst),
        stock.map(i => `${i.kind}:${i.price}`))
    check('商店同时有普通 / 稀有装备与额外手牌货位',
        ['equip', 'rareEquip', 'hand', 'rareHand'].every(kind => stock.some(i => i.kind === kind)),
        stock.map(i => i.kind))
    check('商店有普通 / 稀有技能两档',
        stock.some(i => i.kind === 'skill' && i.price === PRICES.skill)
        && stock.some(i => i.kind === 'rareSkill' && i.price === PRICES.rareSkill),
        stock.map(i => `${i.kind}:${i.price}`))
    const bought = buy(run, 'remove')
    check('商店购买删牌并扣金币', bought.ok && run.gold === 200 - PRICES.removeFirst, bought)
    const again = buy(run, 'remove')
    check('删牌第二次按 60（每店最多两次）', again.ok && run.gold === 200 - PRICES.removeFirst - PRICES.remove, again)
    run.gold = 0
    check('金币不足时购买失败', !buy(run, 'recruit').ok)
}

// ── 体力跨战斗持久化与营地 ──
{
    const run = createRun(9301, 1, 'sunquan')
    run.roster.push('guanyu')
    run.maxSlots = 2
    const node = nextChoices(run)[0]
    enterNode(run, node.id)
    applyBattleResult(run, node.id, { outcome: 'win', allyHp: [2, 0], broken: 1 })
    check('战后体力写回', run.teamHp.sunquan === 2, run.teamHp)
    check('阵亡者下场以一半上限登场', run.teamHp.guanyu === Math.floor(4 / 2), run.teamHp)
    check('失败不写回胜利奖励', run.gold === GOLD_BY_NODE.battle, run.gold)
    const healed = campHeal(run, 2)
    check('营地回复体力', run.teamHp.sunquan === 4 && healed.includes('回复体力'), healed)
}

// ── 敌方战法 / 敌方装备 / 阶段转换（§6.2、§7.1）──
{
    const unknown = Object.keys(ENEMY_TACTICS).filter(label => !TACTICS.some(t => t.label === label))
    check('敌方战法池都来自战法池', unknown.length === 0, unknown)

    // 难度 4：精英 / 首领取战役配置 + 一条额外战法
    const easy = runWithBoss('lvbu', 1)
    const easySpec = battleSpecFor(easy.run, easy.node)
    const hardRun = createRun(easy.seed, 4)
    hardRun.act = easy.run.act
    const hardSpec = battleSpecFor(hardRun, hardRun.actMap.layers[15][0])
    check('虎牢关首领自带战法', (easySpec.enemyTactics ?? []).length === 1, easySpec.enemyTactics)
    check('难度 4 首领多一条随机战法',
        (hardSpec.enemyTactics ?? []).length === (easySpec.enemyTactics ?? []).length + 1,
        hardSpec.enemyTactics)
    check('难度 4 的额外战法来自敌方战法池',
        (hardSpec.enemyTactics ?? []).every(l => l in ENEMY_TACTICS || l === '潜龙在渊'), hardSpec.enemyTactics)
    check('虎牢关首领带阶段转换与方天画戟',
        !!hardSpec.phaseShift
        && (hardSpec.enemyEquip ?? []).some(e => e.card.name === EquipmentCardName.FANGTIAN_HALBERD),
        `${hardSpec.phaseShift?.hpAt} / ${(hardSpec.enemyEquip ?? []).map(e => e.card.name)}`)

    // 敌方战法真的结算：士气剥夺压我方上限、屯粮积草多摸
    const morale = createRoguelikeBattle({
        seed: 71, deck: createRoguelikeDeck(), allyIds: ['lvbu'], coolIds: ['jiaxu'],
        enemyTactics: ['士气剥夺'],
    })
    const plain = createRoguelikeBattle({
        seed: 71, deck: createRoguelikeDeck(), allyIds: ['lvbu'], coolIds: ['jiaxu'],
    })
    const allyOf = (s: typeof morale) => s.generals.find(g => g.faction === Faction.WARM)!
    check('敌方战法·士气剥夺压我方体力上限',
        allyOf(morale).maxHp === allyOf(plain).maxHp - 1, `${allyOf(morale).maxHp} vs ${allyOf(plain).maxHp}`)
    const stock = createRoguelikeBattle({
        seed: 72, deck: createRoguelikeDeck(), allyIds: ['lvbu'], coolIds: ['jiaxu'],
        enemyTactics: ['屯粮积草'],
    })
    const coolOf = (s: typeof stock) => s.generals.find(g => g.faction === Faction.COOL)!
    check('敌方战法·屯粮积草让敌方多摸一张', coolOf(stock).hand.length === coolOf(plain).hand.length + 1,
        `${coolOf(stock).hand.length} vs ${coolOf(plain).hand.length}`)

    // 阶段转换：体力降到阈值即暴怒，回血并加伤
    const phase = { hpAt: 3, healTo: 4, damageBonus: 1 }
    const bossState = createRoguelikeBattle({
        seed: 73, deck: createRoguelikeDeck(), allyIds: ['sunquan'], coolIds: ['lvbu'],
        phaseShift: phase,
    })
    const phaseCtx = createRogueContext(15, 1, true, KILL_VICTORY, undefined, {}, phase)
    const bossGen = bossState.generals.find(g => g.faction === Faction.COOL)!
    bossGen.hp = 3
    applyRoundRules(bossState, phaseCtx)
    check('首领体力降到阈值触发阶段转换',
        phaseCtx.phaseDone && phaseCtx.phaseDamage === 1
        && bossGen.hp === Math.min(bossGen.maxHp, phase.healTo),
        `done=${phaseCtx.phaseDone} dmg=${phaseCtx.phaseDamage} hp=${bossGen.hp}/${bossGen.maxHp}`)
    const phaseLog = bossState.log.map(l => String((l as { text?: string }).text ?? l))
        .find(l => l.includes('阶段转换')) ?? ''
    check('阶段转换日志写明触发条件、回血上限与伤害加成',
        phaseLog.includes('体力首次降到 3') && phaseLog.includes('回复至 4（上限）')
        && phaseLog.includes('伤害 +1') && !phaseLog.includes('行动序重置'), phaseLog)

    // 混合胜利条件：击破 或 坚守到指定轮次
    const mixState = createRoguelikeBattle({
        seed: 74, deck: createRoguelikeDeck(), allyIds: ['sunquan'], coolIds: ['jiaxu'],
    })
    const mixCtx = createRogueContext(15, 1, true, { kind: 'kill', orSurvive: 1 })
    beginOwnRound(mixState, mixCtx)
    check('混合胜利条件：坚守到指定轮次即胜', mixCtx.outcome === 'win', mixCtx.outcome)

    // 首领奖励排队：技能三选一之后还有牌堆改造
    const rewardRun = createRun(9531, 1, 'sunquan', true)
    const rewardBoss = rewardRun.actMap.layers[15][0]
    applyBattleResult(rewardRun, rewardBoss.id, { outcome: 'win', allyHp: [4] })
    check('首领奖励先出技能三选一', pendingChoice(rewardRun)?.kind === 'skill', pendingChoice(rewardRun)?.kind)
    check('首领奖励队列里还有牌堆改造', (rewardRun.rewardQueue?.length ?? 0) === 1,
        rewardRun.rewardQueue?.map(r => r.kind))
    resolvePending(rewardRun, 0)
    const queued = pendingChoice(rewardRun)
    check('兑换完技能后自动接上牌堆改造',
        queued?.kind === 'deckRemove' || queued?.kind === 'deckAdd', queued?.kind)
}

// ── 新增 13 条战法（§5.3）──
{
    const fx = tacticEffects([
        '轻兵疾进', '困兽犹斗', '因势利导', '以夷制夷', '勇冠三军', '玉石俱焚',
        '绝处逢生', '厚积薄发', '料事如神', '据险观变', '养精蓄锐', '以血还血',
    ])
    check('新战法落到建局参数',
        fx.lowHandDamage === 1 && fx.woundedDamage === 1 && fx.skillDamage === 1
        && fx.barbarianDamage === 1 && fx.duelDamage === 1 && fx.reboundDamage === 1
        && fx.lastHandLostDraw === 1 && fx.drawHandLimit === true && fx.judgeDraw === 1
        && fx.idleRoundDraw === 1 && fx.healDraw === 1 && fx.healBlast === 1, fx)
    check('锁江连舟落到建局参数', tacticEffects(['锁江连舟']).chainAnyTargets === true)
    check('藏锋敛锐落到建局参数', tacticEffects(['藏锋敛锐']).peachArmor === true)
    const newBatch = tacticEffects(['卧薪尝胆', '及时雨', '守财奴', '雷鸣', '策定天下', '雷震', '偏转甲', '技艺'], 501)
    check('卧薪尝胆 / 及时雨 / 技艺落到字段',
        newBatch.revengeDamage === 1 && newBatch.timelyRainDraw === 2 && newBatch.craftDamage === 1, newBatch)
    check('守财奴只在金币 >500 时加手牌',
        newBatch.allyHand === 2 && (tacticEffects(['守财奴'], 500).allyHand ?? 0) === 0, newBatch.allyHand)
    check('雷鸣 / 雷震 / 偏转甲 / 策定天下落到字段',
        newBatch.thunderJudge === true && newBatch.thunderStart === 1
        && newBatch.deflectArmor === 1 && newBatch.strategyDraw === 2, newBatch)

    // 藏锋敛锐：满体力时用桃改为加护甲
    const peachState = createRoguelikeBattle({
        seed: 86, deck: createRoguelikeDeck(), allyIds: ['sunquan'], coolIds: ['jiaxu'],
        tactic: { peachArmor: true },
    })
    peachState.pendingResponseQueue.length = 0
    peachState.turnPhase = TurnPhase.ACTION
    const peachWarm = peachState.generals.find(g => g.faction === Faction.WARM)!
    const peachCard: Card = {
        id: 'peach_armor_1', suit: CardSuit.HEART, value: 3, category: CardCategory.BASIC,
        name: BasicCardName.PEACH,
    }
    peachWarm.hand = [peachCard]
    peachWarm.hp = peachWarm.maxHp
    const peachRes = handleUseCard(peachState, HUMAN_PLAYER_ID, { cardId: 'peach_armor_1' } as never)
    check('藏锋敛锐：满体力用桃改为护甲',
        !(peachRes && 'error' in peachRes) && peachWarm.armorPoints === 1,
        peachRes && 'error' in peachRes ? peachRes.error : peachWarm.armorPoints)

    // 锁江连舟：建局后我方角色可以给铁索指定任意名目标
    const chainState = createRoguelikeBattle({
        seed: 81, deck: createRoguelikeDeck(), allyIds: ['sunquan'],
        coolIds: ['jiaxu'], tactic: { chainAnyTargets: true },
    })
    check('锁江连舟：我方铁索目标数放开',
        chainState.generals.filter(g => g.faction === Faction.WARM).every(g => g.ironChainAnyTargets === true))

    // 绝处逢生 / 养精蓄锐 / 以血还血：按步比对快照
    const traceState = createRoguelikeBattle({
        seed: 82, deck: createRoguelikeDeck(), allyIds: ['sunquan'], coolIds: ['jiaxu'],
    })
    const traceCtx = createRogueContext(15, 1)
    traceCtx.healDraw = 1
    traceCtx.healBlast = 1
    const traceWarm = traceState.generals.find(g => g.faction === Faction.WARM)!
    const traceFoe = traceState.generals.find(g => g.faction === Faction.COOL)!
    settleTraces(traceState, traceCtx)
    const hand0 = traceWarm.hand.length
    const foeHp0 = traceFoe.hp
    traceWarm.hp = Math.max(1, traceWarm.hp - 1)
    settleTraces(traceState, traceCtx)
    traceWarm.hp += 1
    settleTraces(traceState, traceCtx)
    check('养精蓄锐：回复体力后摸牌', traceWarm.hand.length >= hand0 + 1, `${hand0} → ${traceWarm.hand.length}`)
    check('以血还血：回复体力后敌方受伤', traceFoe.hp < foeHp0, `${foeHp0} → ${traceFoe.hp}`)

    // 绝处逢生：回合外失去最后一张手牌
    const lostState = createRoguelikeBattle({
        seed: 83, deck: createRoguelikeDeck(), allyIds: ['sunquan'], coolIds: ['jiaxu'],
    })
    const lostCtx = createRogueContext(15, 1)
    lostCtx.lastHandLostDraw = 1
    const lostWarm = lostState.generals.find(g => g.faction === Faction.WARM)!
    const lostFoe = lostState.generals.find(g => g.faction === Faction.COOL)!
    settleTraces(lostState, lostCtx)
    lostWarm.hand.length = 0
    lostState.activeGeneralIndex = lostState.generals.indexOf(lostFoe)
    settleTraces(lostState, lostCtx)
    check('绝处逢生：回合外失去最后一张手牌后摸牌', lostWarm.hand.length === 1, lostWarm.hand.length)

    // 及时雨：同样时机，摸 2 张
    const rainState = createRoguelikeBattle({
        seed: 831, deck: createRoguelikeDeck(), allyIds: ['sunquan'], coolIds: ['jiaxu'],
    })
    const rainCtx = createRogueContext(15, 1)
    rainCtx.timelyRainDraw = 2
    const rainWarm = rainState.generals.find(g => g.faction === Faction.WARM)!
    const rainFoe = rainState.generals.find(g => g.faction === Faction.COOL)!
    settleTraces(rainState, rainCtx)
    rainWarm.hand.length = 0
    rainState.activeGeneralIndex = rainState.generals.indexOf(rainFoe)
    settleTraces(rainState, rainCtx)
    check('及时雨：回合外失去最后一张手牌后摸 2 张', rainWarm.hand.length === 2, rainWarm.hand.length)

    // 料事如神：敌方判定阶段判定时我方摸牌（同一回合只结算一次）
    const judgeState = createRoguelikeBattle({
        seed: 84, deck: createRoguelikeDeck(), allyIds: ['sunquan'], coolIds: ['jiaxu'],
    })
    const judgeCtx = createRogueContext(15, 1)
    judgeCtx.judgeDraw = 1
    const judgeWarm = judgeState.generals.find(g => g.faction === Faction.WARM)!
    judgeState.activeGeneralIndex = judgeState.generals.indexOf(
        judgeState.generals.find(g => g.faction === Faction.COOL)!)
    judgeState.turnPhase = TurnPhase.JUDGE
    const beforeJudge = judgeWarm.hand.length
    settleJudgeDraw(judgeState, judgeCtx)
    settleJudgeDraw(judgeState, judgeCtx)
    check('料事如神：敌方判定时我方摸牌且同回合只一次',
        judgeWarm.hand.length === beforeJudge + 1, `${beforeJudge} → ${judgeWarm.hand.length}`)

    // 雷鸣：所有角色判定阶段各一次闪电判定（♠2–9 受 3 点雷电）
    const thunderState = createRoguelikeBattle({
        seed: 86, deck: createRoguelikeDeck(), allyIds: ['sunquan'], coolIds: ['jiaxu'],
    })
    const thunderCtx = createRogueContext(15, 1)
    thunderCtx.thunderJudge = true
    const thunderWarm = thunderState.generals.find(g => g.faction === Faction.WARM)!
    const spade = thunderState.deck.find(c => c.suit === CardSuit.SPADE && c.value === 3)!
    thunderState.deck = [spade, ...thunderState.deck.filter(c => c.id !== spade.id)]
    thunderState.activeGeneralIndex = thunderState.generals.indexOf(thunderWarm)
    thunderState.turnPhase = TurnPhase.JUDGE
    const beforeThunder = thunderWarm.hp
    settleThunderJudge(thunderState, thunderCtx)
    check('雷鸣闪电判定命中造成 3 点雷电伤害',
        thunderWarm.hp === beforeThunder - 3, `${beforeThunder} → ${thunderWarm.hp}`)
    const thunderHp = thunderWarm.hp
    settleThunderJudge(thunderState, thunderCtx)
    check('雷鸣同一回合只判定一次', thunderWarm.hp === thunderHp, thunderWarm.hp)

    // 雷鸣接入完整判定链：有鬼才时先进入 JUDGE_INTERVENE，不直接结算伤害
    const thunderChainState = createRoguelikeBattle({
        seed: 862, deck: createRoguelikeDeck(), allyIds: ['sunquan', 'simayi'], coolIds: ['jiaxu'],
    })
    const thunderChainCtx = createRogueContext(15, 1)
    thunderChainCtx.thunderJudge = true
    const thunderChainWarm = thunderChainState.generals.find(g => g.faction === Faction.WARM)!
    const thunderChainSpade = thunderChainState.deck.find(c => c.suit === CardSuit.SPADE && c.value === 3)!
    thunderChainState.deck = [thunderChainSpade, ...thunderChainState.deck.filter(c => c.id !== thunderChainSpade.id)]
    thunderChainState.activeGeneralIndex = thunderChainState.generals.indexOf(thunderChainWarm)
    thunderChainState.turnPhase = TurnPhase.JUDGE
    const thunderChainHp = thunderChainWarm.hp
    settleThunderJudge(thunderChainState, thunderChainCtx)
    const thunderChainPending = thunderChainState.pendingResponseQueue[0]
    check('雷鸣判定进入鬼才改判链',
        thunderChainPending?.type === ResponseType.JUDGE_INTERVENE
        && (thunderChainPending.context as { judgeType?: string }).judgeType === 'thunder'
        && thunderChainWarm.hp === thunderChainHp,
        `${thunderChainPending?.type} hp=${thunderChainWarm.hp}`)
    if (thunderChainPending) {
        const intervenor = thunderChainState.generals[thunderChainPending.targetGeneralIndex]
        const safeCard = intervenor.hand.find(c =>
            !(c.suit === CardSuit.SPADE && c.value >= 2 && c.value <= 9))
        if (safeCard) {
            const interveneRes = handleRespond(thunderChainState, intervenor.playerId, { cardId: safeCard.id } as never)
            check('鬼才改判后闪电不再命中',
                !(interveneRes && 'error' in interveneRes) && thunderChainWarm.hp === thunderChainHp,
                interveneRes && 'error' in interveneRes ? interveneRes.error : thunderChainWarm.hp)
        }
    }

    // 雷狱：固定阵容 + 额外技能 + 雷云公开
    const leiyu = SPECIAL_CAMPAIGNS.leiyu
    check('雷狱固定阵容与联动配置',
        !!leiyu?.fixedEnemies && leiyu.fixedEnemies.join(',') === 'xiaoqiao,zhangjiao,simayi'
        && !!leiyu.enemyTactics?.includes('雷鸣')
        && !!leiyu.enemySkills?.[0]?.includes('guojia_tiandu')
        && leiyu.judgeReveal === true,
        JSON.stringify(leiyu))
    const leiyuState = beginRoguelikeBattle({
        seed: 863, deck: createRoguelikeDeck(), allyIds: ['sunquan'], coolIds: ['xiaoqiao'],
        enemySkills: [['guojia_tiandu']], enemyTactics: ['雷鸣'], judgeReveal: true,
    })
    const leiyuXiao = leiyuState.state.generals.find(g => g.faction === Faction.COOL)!
    check('雷狱小乔获得额外天妒', leiyuXiao.acquiredSkills.includes('guojia_tiandu'),
        leiyuXiao.acquiredSkills)
    check('雷狱开启雷鸣与雷云', leiyuState.ctx.thunderJudge && leiyuState.ctx.judgeReveal)
    const leiyuSpade = leiyuState.state.deck.find(c => c.suit === CardSuit.SPADE && c.value === 3)!
    leiyuState.state.deck = [leiyuSpade, ...leiyuState.state.deck.filter(c => c.id !== leiyuSpade.id)]
    leiyuState.state.activeGeneralIndex = leiyuState.state.generals.indexOf(leiyuXiao)
    leiyuState.state.turnPhase = TurnPhase.JUDGE
    settleJudgeReveal(leiyuState.state, leiyuState.ctx)
    check('雷云在判定前公开牌堆顶',
        leiyuState.state.log.some(l => l.text.includes('雷云') && l.text.includes('牌堆顶')),
        leiyuState.state.log.slice(-2))
    const leiyuHp = leiyuXiao.hp
    settleThunderJudge(leiyuState.state, leiyuState.ctx)
    check('雷狱红颜使小乔免受闪电判定',
        leiyuXiao.hp === leiyuHp, `${leiyuHp} → ${leiyuXiao.hp}`)
    check('雷狱天妒可收下判定牌',
        leiyuState.state.pendingResponseQueue.some(p => p.type === ResponseType.SKILL_ACTIVATE_CONFIRM))
    leiyuState.finish()

    // 藤甲壁：固定南蛮班底 + 全员藤甲 + 开局南蛮
    const tengjia = SPECIAL_CAMPAIGNS.tengjia
    check('藤甲壁固定阵容与联动配置',
        !!tengjia?.fixedEnemies && tengjia.fixedEnemies.join(',') === 'menghuo_jie,zhurong_jie,zhurong_sp'
        && !!tengjia.enemyTactics?.includes('以夷制夷')
        && tengjia.enemyEquip?.length === 3 && tengjia.enemyEquip.every(k => k === 'vine_add')
        && tengjia.enemyStartCards?.[0]?.key === 'nanman'
        && tengjia.enemyFirst === true,
        JSON.stringify(tengjia))
    const tengjiaState = beginRoguelikeBattle({
        seed: 864, deck: createRoguelikeDeck(), allyIds: ['sunquan'],
        coolIds: ['menghuo_jie', 'zhurong_jie', 'zhurong_sp'],
        enemySkills: [['zhurong_juxiang'], ['menghuo_jie_huoshou'], ['zhurong_juxiang']],
        enemyEquip: [0, 1, 2].map(index => ({ index, card: makeConsumableCard('vine_add')! })),
        enemyStartCards: [{ index: 0, card: makeConsumableCard('nanman')! }],
        enemyTactics: ['以夷制夷'],
    })
    const tengjiaFoes = tengjiaState.state.generals.filter(g => g.faction === Faction.COOL)
    check('藤甲壁三将全员装备藤甲',
        tengjiaFoes.every(g => g.equip.armor?.name === EquipmentCardName.VINE),
        tengjiaFoes.map(g => g.equip.armor?.name))
    check('藤甲壁交叉获得祸首与巨象',
        tengjiaFoes[0].acquiredSkills.includes('zhurong_juxiang')
        && tengjiaFoes[1].acquiredSkills.includes('menghuo_jie_huoshou')
        && tengjiaFoes[2].acquiredSkills.includes('zhurong_juxiang'),
        tengjiaFoes.map(g => g.acquiredSkills))
    check('藤甲壁孟获开局拿到南蛮入侵',
        tengjiaFoes[0].hand.some(c => c.name === TrickCardName.BARBARIANS),
        tengjiaFoes[0].hand.map(c => c.name))
    check('藤甲壁开局手牌写入战斗日志',
        tengjiaState.state.log.some(l => l.text.includes('开局手牌') && l.text.includes('南蛮入侵')))
    tengjiaState.finish()

    // 妙手回春：固定回血班底 + 以血还血 / 养精蓄锐
    const miaoshou = SPECIAL_CAMPAIGNS.miaoshou
    check('妙手回春固定回血阵容与联动配置',
        !!miaoshou?.fixedEnemies && miaoshou.fixedEnemies.join(',') === 'huatuo_jie,sunshangxiang_jie,liubei_jie'
        && !!miaoshou.enemyTactics?.includes('以血还血')
        && !!miaoshou.enemyTactics?.includes('养精蓄锐')
        && !!miaoshou.enemySkills?.[0]?.includes('sunshangxiang_jie_jieyin')
        && !!miaoshou.enemySkills?.[2]?.includes('huatuo_jie_qingnang')
        && miaoshou.enemyFirst === true,
        JSON.stringify(miaoshou))
    const miaoshouState = beginRoguelikeBattle({
        seed: 866, deck: createRoguelikeDeck(), allyIds: ['sunquan'],
        coolIds: ['huatuo_jie', 'sunshangxiang_jie', 'liubei_jie'],
        enemySkills: [['sunshangxiang_jie_jieyin'], [], ['huatuo_jie_qingnang']],
        enemyTactics: ['以血还血', '养精蓄锐'],
        enemyFirst: true,
    })
    const miaoshouFoes = miaoshouState.state.generals.filter(g => g.faction === Faction.COOL)
    check('妙手回春三将获得额外回血技能',
        miaoshouFoes[0].acquiredSkills.includes('sunshangxiang_jie_jieyin')
        && miaoshouFoes[2].acquiredSkills.includes('huatuo_jie_qingnang'),
        miaoshouFoes.map(g => g.acquiredSkills))
    check('妙手回春敌方先手生效',
        miaoshouState.state.activePlayerFaction === Faction.COOL
        && miaoshouState.state.generals[miaoshouState.state.activeGeneralIndex]?.faction === Faction.COOL,
        `${miaoshouState.state.activePlayerFaction}/${miaoshouState.state.activeGeneralIndex}`)
    const miaoAlly = miaoshouState.state.generals.find(g => g.faction === Faction.WARM)!
    const miaoHealer = miaoshouFoes[0]
    settleTraces(miaoshouState.state, miaoshouState.ctx)
    const miaoAllyHp = miaoAlly.hp
    const miaoHealHand = miaoHealer.hand.length
    miaoHealer.hp = Math.max(1, miaoHealer.hp - 1)
    settleTraces(miaoshouState.state, miaoshouState.ctx)
    miaoHealer.hp = Math.min(miaoHealer.maxHp, miaoHealer.hp + 1)
    settleTraces(miaoshouState.state, miaoshouState.ctx)
    check('妙手回春：敌方回血时我方受伤并摸牌',
        miaoAlly.hp === miaoAllyHp - 1 && miaoHealer.hand.length >= miaoHealHand + 1,
        `${miaoAllyHp} → ${miaoAlly.hp}; 手牌 ${miaoHealHand} → ${miaoHealer.hand.length}`)
    miaoshouState.finish()

    // 雷震：开场全场各 1 点雷电伤害
    const rumble = beginRoguelikeBattle({
        seed: 87, deck: createRoguelikeDeck(), allyIds: ['sunquan'], coolIds: ['jiaxu'],
        tactic: { thunderStart: 1 },
    })
    check('雷震开场全场各受 1 点伤害',
        rumble.state.generals.every(g => g.hp === g.maxHp - 1),
        rumble.state.generals.map(g => `${g.generalId}:${g.hp}/${g.maxHp}`))
    rumble.finish()

    // 卧薪尝胆 / 偏转甲 / 技艺：受伤蓄力、反伤、技能加伤
    const combo = beginRoguelikeBattle({
        seed: 88, deck: createRoguelikeDeck(), allyIds: ['sunquan'], coolIds: ['jiaxu'],
        tactic: { revengeDamage: 1, deflectArmor: 1, craftDamage: 1 },
    })
    const comboWarm = combo.state.generals.find(g => g.faction === Faction.WARM)!
    const comboFoe = combo.state.generals.find(g => g.faction === Faction.COOL)!
    combo.state.activeGeneralIndex = combo.state.generals.indexOf(comboFoe)
    const comboFoeHp0 = combo.state.generals
        .filter(g => g.faction === Faction.COOL)
        .reduce((sum, g) => sum + g.hp, 0)
    dealDamage(combo.state, comboFoe, comboWarm, 1)
    check('卧薪尝胆：回合外受伤积累下次伤害',
        combo.ctx.revengeCharges === 1, combo.ctx.revengeCharges)
    check('偏转甲：己方受伤后随机敌人掉 1 血',
        combo.state.generals.filter(g => g.faction === Faction.COOL)
            .reduce((sum, g) => sum + g.hp, 0) === comboFoeHp0 - 1, comboFoeHp0)
    const craftHp0 = comboFoe.hp
    dealDamage(combo.state, comboWarm, comboFoe, 1)
    check('卧薪尝胆 + 技艺：下一击 +2', comboFoe.hp === craftHp0 - 3,
        `${craftHp0} → ${comboFoe.hp}`)
    combo.finish()

    // 策定天下：己方出牌阶段用锦囊造成伤害后摸 2 张
    const strategy = beginRoguelikeBattle({
        seed: 89, deck: createRoguelikeDeck(), allyIds: ['sunquan'], coolIds: ['jiaxu'],
        tactic: { strategyDraw: 2 },
    })
    const strategyWarm = strategy.state.generals.find(g => g.faction === Faction.WARM)!
    const strategyFoe = strategy.state.generals.find(g => g.faction === Faction.COOL)!
    const trick: Card = {
        id: 'strategy_duel', suit: CardSuit.CLUB, value: 7, category: CardCategory.TRICK,
        name: TrickCardName.DUEL, trickType: TrickType.INSTANT,
    }
    strategyWarm.hand.push(trick)
    strategy.state.activeGeneralIndex = strategy.state.generals.indexOf(strategyWarm)
    strategy.state.turnPhase = TurnPhase.ACTION
    const handBefore = strategyWarm.hand.length
    dealDamage(strategy.state, strategyWarm, strategyFoe, 1, trick.id)
    check('策定天下：锦囊伤害后摸 2 张', strategyWarm.hand.length === handBefore + 2,
        `${handBefore} → ${strategyWarm.hand.length}`)
    strategy.finish()

    // 据险观变：敌方整回合没出牌→我方摸牌
    const idleState = createRoguelikeBattle({
        seed: 85, deck: createRoguelikeDeck(), allyIds: ['sunquan'], coolIds: ['jiaxu'],
    })
    const idleCtx = createRogueContext(15, 1)
    idleCtx.idleRoundDraw = 1
    const idleWarm = idleState.generals.find(g => g.faction === Faction.WARM)!
    const idleFoe = idleState.generals.find(g => g.faction === Faction.COOL)!
    idleFoe.cardsUsedOnOthersThisTurn = 0
    const beforeIdle = idleWarm.hand.length
    settleIdleEnemy(idleState, idleCtx, idleState.generals.indexOf(idleFoe))
    check('据险观变：敌方没对他人用牌时我方摸牌', idleWarm.hand.length === beforeIdle + 1)
    idleFoe.cardsUsedOnOthersThisTurn = 2
    settleIdleEnemy(idleState, idleCtx, idleState.generals.indexOf(idleFoe))
    check('据险观变：对他人用过牌就不触发', idleWarm.hand.length === beforeIdle + 1)
}

// ── 战斗界面战况面板的数据链路（BattleSession.brief）──
{
    const { run, node, seed } = runWithBoss('lvbu', 4)
    const spec = battleSpecFor(run, node)
    const session = beginRoguelikeBattle(battleOptionsFor(run, spec, seed))
    check('战况：战役名来自 BattleSpec', session.brief.label.includes('虎牢关'), session.brief.label)
    check('战况：带出敌方战法', session.brief.enemyTactics.length >= 1, session.brief.enemyTactics)
    check('战况：胜利条件译成人话',
        session.brief.victory.includes('牵制') || session.brief.victory.includes('连续'), session.brief.victory)
    check('战况：狂暴阈值与单局一致', session.brief.frenzyThreshold === run.frenzyThreshold,
        `${session.brief.frenzyThreshold} vs ${run.frenzyThreshold}`)
    check('战况：列出敌方开局装备',
        session.brief.enemyEquip.some(name => name.includes('方天画戟')), session.brief.enemyEquip)
    const tieHint = aiObjectiveHint(session.state, Faction.WARM)
    check('牵制关向 AI 注入控场目标',
        tieHint?.aim === 'focus' && (tieHint.sequence ?? []).includes('overindulgence'), tieHint)
    session.finish()
}

// ── 关卡胜负条件（生存 / 护卫 / 牵制）──
{
    const state = createRoguelikeBattle({
        seed: 31, deck: createRoguelikeDeck(), allyIds: ['sunquan'], coolIds: ['jiaxu'],
    })
    const ctx = createRogueContext(15, 1, true, { kind: 'survive', rounds: 2 })
    beginOwnRound(state, ctx)
    check('未到坚守轮次不判胜', !ctx.outcome, ctx.reason)
    beginOwnRound(state, ctx)
    check('坚守到轮次判胜', ctx.outcome === 'win', ctx.reason)
}
{
    const state = createRoguelikeBattle({
        seed: 32, deck: createRoguelikeDeck(), allyIds: ['sunquan'], coolIds: ['jiaxu'], npcId: 'caocao',
    })
    const npcIndex = state.generals.length - 1
    const ctx = createRogueContext(15, 1, true, { kind: 'guard', rounds: 3 }, npcIndex)
    state.generals[npcIndex].alive = false
    beginOwnRound(state, ctx)
    check('护卫目标阵亡判负', ctx.outcome === 'lose', ctx.reason)
}
{
    const state = createRoguelikeBattle({
        seed: 33, deck: createRoguelikeDeck(), allyIds: ['sunquan'], coolIds: ['jiaxu'],
    })
    const ctx = createRogueContext(15, 1, false, { kind: 'tieUp', streak: 2 })
    ctx.lastFaction = Faction.WARM
    state.activePlayerFaction = Faction.COOL
    applyRoundRules(state, ctx)
    state.activePlayerFaction = Faction.WARM
    applyRoundRules(state, ctx)
    check('牵制 1 个敌方行动轮不判胜', !ctx.outcome, ctx.tieStreak)
    state.activePlayerFaction = Faction.COOL
    applyRoundRules(state, ctx)
    state.activePlayerFaction = Faction.WARM
    applyRoundRules(state, ctx)
    check('连续 2 个敌方行动轮未造成伤害即胜', ctx.outcome === 'win', ctx.reason)
}

// ── 护卫战 4 人入场（NPC 不参与养成）──
{
    const result = runRoguelikeBattle({
        seed: 9999,
        deck: createRoguelikeDeck(),
        allyIds: ['sunquan', 'guanyu'],
        coolIds: ['zhangxiu'],
        npcId: 'caocao',
        victory: { kind: 'guard', rounds: 3, loseOnBroken: 3 },
        maxRounds: 20,
    })
    check('护卫战 4 人入场不卡死', result.ok, `steps=${result.steps} rounds=${result.rounds}`)
    check('护卫战胜负落在关卡条件上', result.outcome === 'win' || result.outcome === 'lose', result.reason)
    console.log(`       护卫战 outcome=${result.outcome} (${result.reason}) ownRound=${result.ownRounds} 击破=${result.broken}`)
}

// ── 虎牢关：单吕布对三人，按正常座次行动 ──
{
    const huLao = runWithBoss('lvbu')
    const spec = battleSpecFor(huLao.run, huLao.node)
    check('虎牢关只有吕布一名敌人', spec.enemies.length === 1 && spec.enemies[0] === 'lvbu', spec.enemies)
    check('虎牢关不再走特殊插入行动', !('special' in spec), Object.keys(spec))

    const result = runRoguelikeBattle({
        seed: 4242,
        deck: createRoguelikeDeck(),
        allyIds: ['sunquan', 'guanyu', 'caocao'],
        coolIds: ['lvbu'],
        victory: { kind: 'tieUp', streak: 2, loseOnBroken: 2 },
        restEnabled: true,
        maxRounds: 20,
    })
    const state = result.state as { specialActions?: unknown[]; generals: { faction: string }[] }
    check('虎牢关吕布不进入特殊行动队列', !state.specialActions, state.specialActions)
    check('虎牢关场上只有一名敌人', state.generals.filter(g => g.faction === 'cool').length === 1,
        state.generals.filter(g => g.faction === 'cool').length)
    console.log(`       虎牢关 outcome=${result.outcome}（${result.reason}）`)
}

// ── 新增战法：屯粮积草 / 按兵不动 ──
{
    const plain = createRoguelikeBattle({
        seed: 31, deck: createRoguelikeDeck(), allyIds: ['sunquan'], coolIds: ['guanyu'],
    })
    const fed = createRoguelikeBattle({
        seed: 31, deck: createRoguelikeDeck(), allyIds: ['sunquan'], coolIds: ['guanyu'],
        tactic: { stockpile: 1 },
    })
    const plainHand = plain.generals[0].hand.length
    const fedHand = fed.generals[0].hand.length
    check('屯粮积草开局多摸 1 张', fedHand === plainHand + 1, `${plainHand} → ${fedHand}`)

    const state = createRoguelikeBattle({
        seed: 32, deck: createRoguelikeDeck(), allyIds: ['sunquan'], coolIds: ['guanyu'],
    })
    const ctx = createRogueContext(15, 1)
    ctx.holdFireRounds = 1
    ctx.ownRound = 0
    state.activeGeneralIndex = state.generals.findIndex(g => g.faction === Faction.COOL)
    state.turnSerial = (state.turnSerial ?? 0) + 1
    applyRoundRules(state, ctx)
    const enemy = state.generals.find(g => g.faction === Faction.COOL)!
    check('按兵不动让敌方不能出杀', enemy.cannotSlashTurn === true)
}

{
    const plain = createRoguelikeBattle({
        seed: 41, deck: createRoguelikeDeck(), allyIds: ['sunquan'], coolIds: ['guanyu'],
    })
    const back = createRoguelikeBattle({
        seed: 41, deck: createRoguelikeDeck(), allyIds: ['sunquan'], coolIds: ['guanyu'],
        allyMaxHp: [3],
        tactic: { lastStandSlash: 1 },
    })
    const allyPlain = plain.generals.find(g => g.faction === Faction.WARM)!
    const allyBack = back.generals.find(g => g.faction === Faction.WARM)!
    check('背水一战我方体力上限 -1', allyBack.maxHp === allyPlain.maxHp - 1,
        `${allyPlain.maxHp} → ${allyBack.maxHp}`)

    const run = createRun(9500, 1, 'sunquan')
    const node = run.actMap.layers[0][0]
    const beforeMax = battleSpecFor(run, node).maxHp[0]
    run.tacticChoices = ['背水一战']
    chooseTactic(run, 0)
    const afterMax = battleSpecFor(run, node).maxHp[0]
    check('背水一战整局降低体力上限', run.maxHpPenalty === 1 && afterMax === beforeMax - 1,
        `${beforeMax} → ${afterMax}`)

    const grass = createRoguelikeBattle({
        seed: 41, deck: createRoguelikeDeck(), allyIds: ['sunquan'], coolIds: ['guanyu'],
        tactic: { enemyHandPenalty: 1 },
    })
    const coolPlain = plain.generals.find(g => g.faction === Faction.COOL)!
    const coolGrass = grass.generals.find(g => g.faction === Faction.COOL)!
    check('草木皆兵敌方初始手牌 -1', coolGrass.hand.length === coolPlain.hand.length - 1,
        `${coolPlain.hand.length} → ${coolGrass.hand.length}`)

    const state = createRoguelikeBattle({
        seed: 42, deck: createRoguelikeDeck(), allyIds: ['sunquan'], coolIds: ['guanyu'],
    })
    const ctx = createRogueContext(15, 1)
    ctx.rapidMarch = true
    state.activeGeneralIndex = state.generals.findIndex(g => g.faction === Faction.WARM)
    state.turnSerial = (state.turnSerial ?? 0) + 1
    applyRoundRules(state, ctx)
    const mine = state.generals.find(g => g.faction === Faction.WARM)!
    check('兵贵神速第一轮我方杀无距离', mine.slashNoRangeTurn === true)
}

{
    const rewardTactics = tacticEffects([
        '犒赏三军', '借东风', '甲光向日', '抚恤', '背城借一', '空营',
        '陷阵', '断粮', '疑兵之计', '趁火打劫', '先声夺人',
    ])
    check('犒赏三军等 11 个战法落到建局参数',
        rewardTactics.bountyDraw === 1 && rewardTactics.dodgeGift === 1 && rewardTactics.armorDraw === 1
        && rewardTactics.restRoundsMinus === 1 && rewardTactics.handLimitPenalty === 1
        && rewardTactics.firstSlashBonus === 1 && rewardTactics.deathBlast === 1
        && rewardTactics.higherHpSlash === 1 && rewardTactics.enemyDrawMinus === 1
        && rewardTactics.ambush === 1 && rewardTactics.fireReward === 1 && rewardTactics.preemptDiscard === 1, rewardTactics)

    const plain = createRoguelikeBattle({
        seed: 51, deck: createRoguelikeDeck(), allyIds: ['sunquan'], coolIds: ['guanyu'],
    })
    const boost = createRoguelikeBattle({
        seed: 51, deck: createRoguelikeDeck(), allyIds: ['sunquan'], coolIds: ['guanyu'],
        tactic: { preemptDiscard: 1, handLimitPenalty: 1 },
    })
    const gift = createRoguelikeBattle({
        seed: 51, deck: createRoguelikeDeck(), allyIds: ['sunquan'], coolIds: ['guanyu'],
        tactic: { dodgeGift: 1 },
    })
    const allyPlain = plain.generals.find(g => g.faction === Faction.WARM)!
    const allyBoost = boost.generals.find(g => g.faction === Faction.WARM)!
    const allyGift = gift.generals.find(g => g.faction === Faction.WARM)!
    const coolPlain = plain.generals.find(g => g.faction === Faction.COOL)!
    const coolBoost = boost.generals.find(g => g.faction === Faction.COOL)!
    const dodgeOf = (g: { hand: Card[] }) => g.hand.filter(c => c.name === BasicCardName.DODGE).length
    // 赠牌会改变牌堆顺序，摸牌阶段抽到的牌也随之变化，因此只比较手牌张数与日志
    check('借东风让我方多拿一张【闪】',
        allyGift.hand.length === allyPlain.hand.length + 1
        && gift.log.some(l => String((l as { text?: string }).text ?? '').includes('借东风')),
        `${allyPlain.hand.length} → ${allyGift.hand.length}（闪 ${dodgeOf(allyPlain)}/${dodgeOf(allyGift)}）`)
    check('先声夺人扣掉敌方开局手牌', coolBoost.hand.length === coolPlain.hand.length - 1,
        `${coolPlain.hand.length} → ${coolBoost.hand.length}`)
    check('背城借一降低我方手牌上限', (allyBoost.handLimitPenalty ?? 0) === 1)

    // 引擎钩子：未注册时不变，注册后生效，注销后恢复
    const offDraw = registerDrawPhaseHook(() => 2)
    check('摸牌钩子可改变摸牌数', applyDrawPhaseHooks(plain, allyPlain, 4) === 2)
    offDraw()
    check('摸牌钩子注销后恢复', applyDrawPhaseHooks(plain, allyPlain, 4) === 4)

    const slashCard: Card = {
        id: 'hook_slash', suit: CardSuit.SPADE, value: 7, category: CardCategory.BASIC,
        name: BasicCardName.ATTACK,
    }
    const offSlash = registerSlashPreHook(() => false)
    check('出杀前钩子可取消【杀】', applySlashPreHooks(plain, allyPlain, [], slashCard) === false)
    offSlash()
    check('出杀前钩子注销后放行', applySlashPreHooks(plain, allyPlain, [], slashCard) === true)

    // 抚恤：休整回合数 -1
    const state = createRoguelikeBattle({
        seed: 52, deck: createRoguelikeDeck(), allyIds: ['sunquan'], coolIds: ['guanyu'],
    })
    const ctx = createRogueContext(15, 1)
    ctx.restRoundsMinus = 1
    const victim = state.generals.find(g => g.faction === Faction.WARM)!
    victim.alive = false
    recordDeaths(state, ctx)
    check('抚恤让休整缩短到 2 个己方轮次', ctx.restAt.get(0) === 2, ctx.restAt.get(0))

    // 简政：商店全场 -20%
    const shopRun = createRun(9600, 1, 'sunquan')
    shopRun.tacticChoices = ['简政']
    chooseTactic(shopRun, 0)
    const cheap = shopStock(shopRun)
    const basePrice = (kind: string) =>
        kind === 'remove' ? PRICES.removeFirst
            : kind === 'upgrade' ? PRICES.upgrade
                : kind === 'add' ? PRICES.add
                    : kind === 'tactic' ? PRICES.tactic
                        : kind === 'rareTactic' ? PRICES.rareTactic
                            : kind === 'recruit' ? PRICES.recruit
                                : kind === 'rareRecruit' ? PRICES.rareRecruit
                                    : kind === 'equip' ? PRICES.equip
                                        : kind === 'rareEquip' ? PRICES.rareEquip
                                            : kind === 'hand' ? PRICES.hand
                                                : kind === 'rareHand' ? PRICES.rareHand
                                                    : kind === 'rareSkill' ? PRICES.rareSkill
                                                        : PRICES.skill
    check('简政让商店价格 -20%',
        cheap.every(i => i.price === Math.max(1, Math.round(basePrice(i.kind) * 0.8))),
        cheap.map(i => `${i.kind}:${i.price}`))

    // 屯田：每场战斗胜利额外 15 金币
    const farm = createRun(9601, 1, 'sunquan')
    farm.tacticChoices = ['屯田']
    chooseTactic(farm, 0)
    const node = nextChoices(farm)[0]
    enterNode(farm, node.id)
    applyBattleResult(farm, node.id, { outcome: 'win', allyHp: [4] })
    check('屯田每场胜利多给 15 金币', farm.gold === GOLD_BY_NODE.battle + 15, farm.gold)
}

{
    const nightRaidTactics = tacticEffects([
        '结营', '夜袭', '军械整备', '号令三军', '烽火', '犒军',
        '水淹七军', '以杀止杀', '瓮中捉鳖', '铁索横江', '兵不厌诈',
    ])
    check('结营等 11 个战法落到建局参数',
        nightRaidTactics.campHeal === 1 && nightRaidTactics.nightRaid === 1 && nightRaidTactics.armory === 1
        && nightRaidTactics.rally === true && nightRaidTactics.beacon === 1 && nightRaidTactics.floodSeven === 1
        && nightRaidTactics.counterDraw === 1 && nightRaidTactics.emptyTrap === 1
        && nightRaidTactics.chainExtra === 1 && nightRaidTactics.negateDraw === 1, nightRaidTactics)

    // 结营：受伤后下个回合开始回血
    const campState = createRoguelikeBattle({
        seed: 61, deck: createRoguelikeDeck(), allyIds: ['sunquan'], coolIds: ['guanyu'],
    })
    const campCtx = createRogueContext(15, 1)
    campCtx.campHeal = 1
    const campHero = campState.generals.find(g => g.faction === Faction.WARM)!
    campHero.hp = campHero.maxHp - 1
    campCtx.campWounded.add(campState.generals.indexOf(campHero))
    campState.activeGeneralIndex = campState.generals.indexOf(campHero)
    campState.turnSerial = (campState.turnSerial ?? 0) + 1
    const campBefore = campHero.hp
    applyRoundRules(campState, campCtx)
    check('结营让受伤角色回合开始回血', campHero.hp === campBefore + 1,
        `${campBefore} → ${campHero.hp}`)

    // 军械整备：装备武器者回合开始摸牌
    const baseDeck = createRoguelikeDeck()
    const weaponCard = baseDeck.find(c => c.equipSlot === 'weapon')!
    const armState = createRoguelikeBattle({
        seed: 62,
        deck: baseDeck.filter(c => c.id !== weaponCard.id),
        allyIds: ['sunquan'], coolIds: ['guanyu'],
        allyEquip: [{ index: 0, card: weaponCard }],
    })
    const armCtx = createRogueContext(15, 1)
    armCtx.armory = 1
    const armHero = armState.generals.find(g => g.faction === Faction.WARM)!
    armState.activeGeneralIndex = armState.generals.indexOf(armHero)
    armState.turnSerial = (armState.turnSerial ?? 0) + 1
    const armBefore = armHero.hand.length
    applyRoundRules(armState, armCtx)
    check('军械整备让持械角色摸牌', armHero.hand.length === armBefore + 1,
        `${armBefore} → ${armHero.hand.length}`)

    // 号令三军：手牌少于体力值则摸牌
    const rallyState = createRoguelikeBattle({
        seed: 63, deck: createRoguelikeDeck(), allyIds: ['sunquan'], coolIds: ['guanyu'],
    })
    const rallyCtx = createRogueContext(15, 1)
    rallyCtx.rally = true
    const rallyHero = rallyState.generals.find(g => g.faction === Faction.WARM)!
    rallyHero.hand = []
    rallyState.activeGeneralIndex = rallyState.generals.indexOf(rallyHero)
    rallyState.turnSerial = (rallyState.turnSerial ?? 0) + 1
    applyRoundRules(rallyState, rallyCtx)
    check('号令三军让手牌不足者摸牌', rallyHero.hand.length === 1, rallyHero.hand.length)

    // 犒军：战斗胜利后全队回血
    const feast = createRun(9700, 1, 'sunquan')
    feast.tacticChoices = ['犒军']
    chooseTactic(feast, 0)
    feast.teamHp.sunquan = 2
    const feastNode = nextChoices(feast)[0]
    enterNode(feast, feastNode.id)
    applyBattleResult(feast, feastNode.id, { outcome: 'win', allyHp: [2] })
    check('犒军让胜利后全队回血', feast.teamHp.sunquan === 3, feast.teamHp)
}

{
    const stratagemTactics = tacticEffects([
        '望梅止渴', '退避三舍', '抛砖引玉', '连环计', '增兵减灶', '釜底抽薪', '李代桃僵',
        '四两拨千斤', '擒贼擒王', '调虎离山', '四面楚歌', '关门捉贼', '暗度陈仓',
    ])
    check('望梅止渴等 13 个战法落到建局参数',
        stratagemTactics.plumDraw === 1 && stratagemTactics.retreatRange === 1 && stratagemTactics.brickDraw === 1
        && stratagemTactics.chainDraw === 1 && stratagemTactics.handLimitBonus === 1 && stratagemTactics.allyDrawMinus === 1
        && stratagemTactics.enemyFirstDrawMinus === 2 && stratagemTactics.lastGaspHeal === 1
        && stratagemTactics.deflectDiscard === 1 && stratagemTactics.kingSlayer === 1 && stratagemTactics.tigerTrick === true
        && stratagemTactics.emptyHandBurn === 1 && stratagemTactics.lockGate === true && stratagemTactics.secretPass === true,
        stratagemTactics)

    // 增兵减灶：手牌上限 +1（handLimitPenalty 为负即上限增加）
    const zengState = createRoguelikeBattle({
        seed: 71, deck: createRoguelikeDeck(), allyIds: ['sunquan'], coolIds: ['guanyu'],
        tactic: { handLimitBonus: 1 },
    })
    const zengHero = zengState.generals.find(g => g.faction === Faction.WARM)!
    check('增兵减灶提高手牌上限', (zengHero.handLimitPenalty ?? 0) === -1, zengHero.handLimitPenalty)

    // 望梅止渴：体力未满的角色回合开始摸牌
    const plumState = createRoguelikeBattle({
        seed: 72, deck: createRoguelikeDeck(), allyIds: ['sunquan'], coolIds: ['guanyu'],
    })
    const plumCtx = createRogueContext(15, 1)
    plumCtx.plumDraw = 1
    const plumHero = plumState.generals.find(g => g.faction === Faction.WARM)!
    plumHero.hp = plumHero.maxHp - 1
    plumState.activeGeneralIndex = plumState.generals.indexOf(plumHero)
    plumState.turnSerial = (plumState.turnSerial ?? 0) + 1
    const plumBefore = plumHero.hand.length
    applyRoundRules(plumState, plumCtx)
    check('望梅止渴让受伤角色摸牌', plumHero.hand.length === plumBefore + 1,
        `${plumBefore} → ${plumHero.hand.length}`)

    // 四面楚歌：没有手牌的敌方回合开始受伤
    const chuState = createRoguelikeBattle({
        seed: 73, deck: createRoguelikeDeck(), allyIds: ['sunquan'], coolIds: ['guanyu'],
    })
    const chuCtx = createRogueContext(15, 1)
    chuCtx.emptyHandBurn = 1
    const chuEnemy = chuState.generals.find(g => g.faction === Faction.COOL)!
    chuEnemy.hand = []
    chuState.activeGeneralIndex = chuState.generals.indexOf(chuEnemy)
    chuState.turnSerial = (chuState.turnSerial ?? 0) + 1
    const chuBefore = chuEnemy.hp
    applyRoundRules(chuState, chuCtx)
    check('四面楚歌让空手敌方掉血', chuEnemy.hp === chuBefore - 1, `${chuBefore} → ${chuEnemy.hp}`)

    // 调虎离山：第一轮内座次最靠前的敌方只能指定自己
    const tigerState = createRoguelikeBattle({
        seed: 74, deck: createRoguelikeDeck(), allyIds: ['sunquan'], coolIds: ['guanyu', 'zhangfei'],
    })
    const tigerCtx = createRogueContext(15, 1)
    tigerCtx.tigerTrick = true
    const tigerEnemy = tigerState.generals.find(g => g.faction === Faction.COOL)!
    tigerState.activeGeneralIndex = tigerState.generals.indexOf(tigerEnemy)
    tigerState.turnSerial = (tigerState.turnSerial ?? 0) + 1
    applyRoundRules(tigerState, tigerCtx)
    check('调虎离山锁定座次最前的敌方',
        tigerEnemy.useOnlySelfTurn === tigerState.turnSerial, tigerEnemy.useOnlySelfTurn)

    // 李代桃僵：阵亡时体力最低的另一名我方角色回复
    const liState = createRoguelikeBattle({
        seed: 75, deck: createRoguelikeDeck(), allyIds: ['sunquan', 'guanyu'], coolIds: ['jiaxu'],
    })
    const liCtx = createRogueContext(15, 1)
    liCtx.lastGaspHeal = 1
    const liWarm = liState.generals.filter(g => g.faction === Faction.WARM)
    liWarm[1].hp = liWarm[1].maxHp - 2
    liWarm[0].alive = false
    const liBefore = liWarm[1].hp
    recordDeaths(liState, liCtx)
    check('李代桃僵让最低体力者回复', liWarm[1].hp === liBefore + 1, `${liBefore} → ${liWarm[1].hp}`)

    // 卧薪尝胆：改为受伤蓄力，不再扣整局体力上限 / 胜利成长
    check('卧薪尝胆落到受伤蓄力', tacticEffects(['卧薪尝胆']).revengeDamage === 1)
    const woxin = createRun(9800, 1, 'sunquan')
    const woxinBefore = battleSpecFor(woxin, woxin.actMap.layers[0][0]).maxHp[0]
    woxin.tacticChoices = ['卧薪尝胆']
    chooseTactic(woxin, 0)
    check('卧薪尝胆不再扣体力上限',
        woxin.maxHpPenalty === 0
        && battleSpecFor(woxin, woxin.actMap.layers[0][0]).maxHp[0] === woxinBefore)
    const woxinNode = nextChoices(woxin)[0]
    enterNode(woxin, woxinNode.id)
    applyBattleResult(woxin, woxinNode.id, { outcome: 'win', allyHp: [3] })
    check('卧薪尝胆胜利后不再提升体力上限', (woxin.maxHpBonus.sunquan ?? 0) === 0,
        JSON.stringify(woxin.maxHpBonus))

    // 忍辱负重：旧卧薪尝胆的整局惩罚与胜利成长，独立成新战法
    const renru = createRun(9801, 1, 'sunquan')
    const renruBefore = battleSpecFor(renru, renru.actMap.layers[0][0]).maxHp[0]
    renru.tacticChoices = ['忍辱负重']
    chooseTactic(renru, 0)
    check('忍辱负重扣全体体力上限',
        renru.maxHpPenalty === 1
        && battleSpecFor(renru, renru.actMap.layers[0][0]).maxHp[0] === renruBefore - 1)
    const renruNode = nextChoices(renru)[0]
    enterNode(renru, renruNode.id)
    applyBattleResult(renru, renruNode.id, { outcome: 'win', allyHp: [3] })
    check('忍辱负重胜利后随机提升体力上限',
        (renru.maxHpBonus.sunquan ?? 0) === 1, JSON.stringify(renru.maxHpBonus))

    // 失败不触发「每胜一场」的永久成长
    const renruLose = createRun(9802, 1, 'sunquan')
    renruLose.tacticChoices = ['忍辱负重']
    chooseTactic(renruLose, 0)
    const loseNode = nextChoices(renruLose)[0]
    applyBattleResult(renruLose, loseNode.id, { outcome: 'lose', allyHp: [0] })
    check('忍辱负重失败不提升体力上限',
        renruLose.defeated && (renruLose.maxHpBonus.sunquan ?? 0) === 0,
        JSON.stringify(renruLose.maxHpBonus))

    // 战后奖励只由种子与节点决定，不沿用上一场战斗后的全局随机序列
    const rewardA = createRun(9810, 1, 'sunquan', true)
    const rewardB = createRun(9810, 1, 'sunquan', true)
    const nodeA = nextChoices(rewardA)[0]
    setRandomSeed(12345)
    applyBattleResult(rewardA, nodeA.id, { outcome: 'win', allyHp: [3] })
    setRandomSeed(67890)
    applyBattleResult(rewardB, nodeA.id, { outcome: 'win', allyHp: [3] })
    check('战后奖励不受此前随机序列影响',
        JSON.stringify(rewardA.log) === JSON.stringify(rewardB.log) && rewardA.gold === rewardB.gold,
        `gold=${rewardA.gold}/${rewardB.gold} logLen=${rewardA.log.length}/${rewardB.log.length}`)
}

// ── 战役：过五关斩六将（波次）/ 斗将 / 特殊精英 ──
{
    // 过五关：击破当前守将后，待命守将依次补位
    const five = createRoguelikeBattle({
        seed: 8301, deck: createRoguelikeDeck(),
        allyIds: ['guanyu'], coolIds: ['jiaxu'],
        victory: { kind: 'kill', loseOnBroken: 1 },
        restEnabled: false,
    })
    const fiveCtx = createRogueContext(15, 1)
    fiveCtx.pendingWaves = ['zhangfei', 'guanyu']
    for (const g of five.generals) if (g.faction === Faction.COOL) g.alive = false
    const spawnedFirst = spawnNextWave(five, fiveCtx)
    const waveOne = five.generals.filter(g => g.faction === Faction.COOL && g.alive)
    check('过五关斩六将：守将被击破后补位下一人',
        spawnedFirst && waveOne.length === 1 && waveOne[0].generalId === 'zhangfei',
        waveOne.map(g => g.generalId))
    check('过五关斩六将：补位消耗待命队列', fiveCtx.pendingWaves.length === 1, fiveCtx.pendingWaves)
    check('过五关斩六将：场上仍有守将时不补位',
        spawnNextWave(five, fiveCtx) === false, fiveCtx.pendingWaves)
    for (const g of waveOne) g.alive = false
    const spawnedSecond = spawnNextWave(five, fiveCtx)
    check('过五关斩六将：第二名守将登场',
        spawnedSecond && fiveCtx.pendingWaves.length === 0, fiveCtx.pendingWaves)
    for (const g of five.generals) if (g.faction === Faction.COOL) g.alive = false
    check('过五关斩六将：六将尽数击破后不再补位', spawnNextWave(five, fiveCtx) === false)

    // 过五关斩六将：只派一名武将上阵
    let fiveSpec: ReturnType<typeof battleSpecFor> | undefined
    for (let s = 1; s < 400 && !fiveSpec; s++) {
        const trial = createRun(s, 1, 'sunquan')
        trial.roster = ['sunquan', 'guanyu', 'zhangfei']
        const node = trial.actMap.layers.flatMap(l => l)
            .find(n => n.kind === 'elite' && specialEliteFor(trial, n) === 'fiveGates')
        if (node) fiveSpec = battleSpecFor(trial, node)
    }
    check('过五关斩六将只派一员上阵',
        !!fiveSpec && fiveSpec.deploy?.length === 1
        && fiveSpec.startHp.length === 1 && fiveSpec.skills.length === 1,
        fiveSpec?.deploy)

    // 斗将：胜者留场、败者淘汰
    const duelRun = createRun(8302, 1, 'sunquan')
    duelRun.roster = ['sunquan', 'guanyu']
    const duel = createDuel(duelRun, ['jiaxu', 'zhangfei'])
    const first = nextDuelBattle(duel)
    check('斗将首场对阵按顺序上阵',
        first?.allyId === 'sunquan' && first?.coolId === 'jiaxu', first)
    applyDuelResult(duel, 'warm', 3)
    check('斗将胜者留场并回复 1 点',
        duel.allyAlive[0] === 'sunquan' && duel.coolAlive[0] === 'zhangfei'
        && duel.allyHp.sunquan === 4, duel)
    nextDuelBattle(duel)
    applyDuelResult(duel, 'cool', 0)
    check('斗将败者退场换人', duel.allyAlive[0] === 'guanyu' && duel.allyAlive.length === 1, duel)
    applyDuelResult(duel, 'warm', 2)
    check('斗将击破全部敌人判胜', duel.winner === 'warm', duel.winner)

    // 斗将：整条 KOF 流程接进节点结算
    let duelNode: ReturnType<typeof nextChoices>[number] | undefined
    let duelTrial: ReturnType<typeof createRun> | undefined
    for (let s = 1; s < 400 && !duelNode; s++) {
        const trial = createRun(s, 1, 'sunquan')
        trial.roster = ['sunquan', 'guanyu']
        const node = trial.actMap.layers.flatMap(l => l)
            .find(n => n.kind === 'elite' && specialEliteFor(trial, n) === 'duel')
        if (node) { duelNode = node; duelTrial = trial }
    }
    check('地图能生成斗将节点', !!duelNode)
    if (duelNode && duelTrial) {
        duelTrial.current = duelNode.id
        const openSpec = battleSpecFor(duelTrial, duelNode)
        check('斗将只派一人、只上一名对手',
            openSpec.deploy?.length === 1 && openSpec.enemies.length === 1
            && openSpec.victory.loseOnBroken === 1,
            { deploy: openSpec.deploy, enemies: openSpec.enemies })
        // 敌方胜者留场：剩余体力 +1 并带进下一场
        const coolHpTrial = createRun(duelTrial.seed, 1, 'sunquan')
        coolHpTrial.roster = ['sunquan', 'guanyu']
        coolHpTrial.current = duelNode.id
        const coolHpSpec = battleSpecFor(coolHpTrial, duelNode)
        const firstEnemy = coolHpSpec.enemies[0]
        applyBattleResult(coolHpTrial, duelNode.id, { outcome: 'lose', allyHp: [0], enemyHp: [2] })
        const coolPair = nextDuelBattle(coolHpTrial.duel!)
        check('斗将敌方胜者留场并继承剩余体力（2→+1）',
            coolPair?.coolId === firstEnemy && coolPair?.allyId === 'guanyu' && coolPair?.coolHp === 3,
            { pair: coolPair, want: firstEnemy })
        check('斗将下一场把敌方剩余体力传进建局参数',
            battleSpecFor(coolHpTrial, duelNode).startEnemyHp?.[0] === 3,
            JSON.stringify(battleSpecFor(coolHpTrial, duelNode).startEnemyHp))
        const order = [...(duelTrial.duel?.coolAlive ?? [])]
        for (let i = 0; i < order.length; i++) {
            const spec = i === 0 ? openSpec : continueDuel(duelTrial)
            check(`斗将第 ${i + 1} 场按队列对位`,
                spec?.enemies[0] === order[i], { got: spec?.enemies, want: order[i] })
            applyBattleResult(duelTrial, duelNode.id, { outcome: 'win', allyHp: [2] })
            if (i < order.length - 1) {
                const pending = pendingDuelBattle(duelTrial)
                check(`斗将第 ${i + 1} 场后仍可继续下一场`,
                    pending?.nodeId === duelNode.id && pending?.spec.enemies[0] === order[i + 1],
                    { pending: pending?.spec.enemies, want: order[i + 1] })
                check(`斗将第 ${i + 1} 场后地图锁住不跳过节点`,
                    nextChoices(duelTrial).length === 0,
                    `next=${nextChoices(duelTrial).length}`)
            }
        }
        check('斗将连环打完后不再挂起继续战斗',
            pendingDuelBattle(duelTrial) === undefined,
            pendingDuelBattle(duelTrial)?.spec.enemies.join(','))
        check('斗将连胜后按精英结算并清空队列',
            duelTrial.duel === undefined && duelTrial.battlesWon === 1
            && duelTrial.defeated === false,
            { duel: duelTrial.duel, won: duelTrial.battlesWon })

        // 单人队伍输一场即整局失败
        const loseTrial = createRun(duelTrial.seed, 1, 'sunquan')
        loseTrial.roster = ['sunquan']
        battleSpecFor(loseTrial, duelNode)
        applyBattleResult(loseTrial, duelNode.id, { outcome: 'lose', allyHp: [0] })
        check('斗将单人队伍输一场即整局失败',
            loseTrial.defeated && loseTrial.duel?.winner === 'cool',
            { defeated: loseTrial.defeated, winner: loseTrial.duel?.winner })
    }

    // 合肥逍遥津：敌方先手
    const hefei = runRoguelikeBattle({
        seed: 8303, deck: createRoguelikeDeck(),
        allyIds: ['sunquan', 'guanyu', 'zhangfei'], coolIds: ['jiaxu'],
        enemyFirst: true, maxRounds: 6,
    })
    check('合肥逍遥津：敌方先手', hefei.state.roundState.firstMover === Faction.COOL,
        hefei.state.roundState.firstMover)

    // 赤壁：敌方开局横置
    const chibi = createRoguelikeBattle({
        seed: 8304, deck: createRoguelikeDeck(),
        allyIds: ['sunquan'], coolIds: ['guanyu'], enemyChained: true,
    })
    const chainedEnemy = chibi.generals.find(g => g.faction === Faction.COOL)
    check('赤壁：敌方开局横置', chainedEnemy?.chained === true, chainedEnemy?.chained)

    // 精英特殊战役：选取稳定且能带出战役参数
    const eliteRun = createRun(8305, 1, 'sunquan')
    const eliteNode = eliteRun.actMap.layers.flatMap(l => l).find(n => n.kind === 'elite')
    if (eliteNode) {
        check('特殊精英战役选取稳定',
            specialEliteFor(eliteRun, eliteNode) === specialEliteFor(eliteRun, eliteNode))
        const spec = battleSpecFor(eliteRun, eliteNode)
        check('精英战役参数可读出',
            spec.campaignId === undefined || typeof spec.campaignId === 'string', spec.campaignId)
    }

    // ── 战役双视角：同一场战役拆成两条独立条目 ──
    check('战役池 79 个视角', SPECIAL_CAMPAIGN_ORDER.length === 79
        && Object.keys(SPECIAL_CAMPAIGN_NAMES).length === 79, SPECIAL_CAMPAIGN_ORDER.length)
    check('战役名互不重复',
        new Set(SPECIAL_CAMPAIGN_ORDER.map(id => SPECIAL_CAMPAIGN_NAMES[id])).size === 79)

    const specs = new Map<string, ReturnType<typeof battleSpecFor>>()
    for (let s = 1; s <= 3000 && specs.size < SPECIAL_CAMPAIGN_ORDER.length; s++) {
        const scan = createRun(s, 1, 'sunquan')
        scan.roster = ['sunquan', 'guanyu', 'zhangfei']
        for (const node of scan.actMap.layers.flatMap(l => l)) {
            const id = specialEliteFor(scan, node)
            if (id && !specs.has(id)) specs.set(id, battleSpecFor(scan, node))
        }
    }
    check('所有战役都能被选中', specs.size === SPECIAL_CAMPAIGN_ORDER.length,
        SPECIAL_CAMPAIGN_ORDER.filter(id => !specs.has(id)))

    // 战役专属敌人池：不再借用本幕战役池
    const foeIds = [...new Set(Object.values(CAMPAIGN_FOES).flat())]
    check('战役敌人池的武将都存在', foeIds.every(id => !!getGeneralById(id)),
        foeIds.filter(id => !getGeneralById(id)))
    check('除斗将外的视角都配了敌人池',
        SPECIAL_CAMPAIGN_ORDER.filter(id => id !== 'duel')
            .every(id => (CAMPAIGN_FOES[id]?.length ?? 0) >= (SPECIAL_CAMPAIGNS[id]?.fixedEnemies?.length ?? 6)),
        SPECIAL_CAMPAIGN_ORDER.filter(id => id !== 'duel'
            && (CAMPAIGN_FOES[id]?.length ?? 0) < (SPECIAL_CAMPAIGNS[id]?.fixedEnemies?.length ?? 6)))
    check('战役敌人取自专属池',
        [...specs.entries()].every(([id, spec]) => {
            const pool = CAMPAIGN_FOES[id as keyof typeof CAMPAIGN_FOES]
            return !pool || spec.enemies.every(enemy => pool.includes(enemy))
        }),
        [...specs.entries()].filter(([id, spec]) => {
            const pool = CAMPAIGN_FOES[id as keyof typeof CAMPAIGN_FOES]
            return !!pool && spec.enemies.some(enemy => !pool.includes(enemy))
        }).map(([id]) => id))

    const leiyuSpec = specs.get('leiyu')
    check('雷狱战役按固定顺序带出三将',
        !!leiyuSpec && leiyuSpec.enemies.join(',') === 'xiaoqiao,zhangjiao,simayi'
        && !!leiyuSpec.enemySkills?.[0]?.includes('guojia_tiandu')
        && !!leiyuSpec.enemyTactics?.includes('雷鸣')
        && leiyuSpec.judgeReveal === true
        && !!leiyuSpec.enemyEquip?.some(e => e.index === 0 && e.card.name === EquipmentCardName.EIGHT_TRIGRAMS)
        && !!leiyuSpec.enemyEquip?.some(e => e.index === 1 && e.card.name === EquipmentCardName.SILVER_LION),
        JSON.stringify(leiyuSpec && {
            enemies: leiyuSpec.enemies,
            enemySkills: leiyuSpec.enemySkills,
            enemyTactics: leiyuSpec.enemyTactics,
            judgeReveal: leiyuSpec.judgeReveal,
            enemyEquip: leiyuSpec.enemyEquip?.map(e => [e.index, e.card.name]),
        }))

    const tengjiaSpec = specs.get('tengjia')
    check('藤甲壁战役带出固定三将、藤甲与南蛮',
        !!tengjiaSpec && tengjiaSpec.enemies.join(',') === 'menghuo_jie,zhurong_jie,zhurong_sp'
        && tengjiaSpec.enemyFirst === true
        && !!tengjiaSpec.enemyTactics?.includes('以夷制夷')
        && tengjiaSpec.enemyEquip?.filter(e => e.card.name === EquipmentCardName.VINE).length === 3
        && !!tengjiaSpec.enemyStartCards?.some(e => e.index === 0 && e.card.name === TrickCardName.BARBARIANS),
        JSON.stringify(tengjiaSpec && {
            enemies: tengjiaSpec.enemies,
            enemyFirst: tengjiaSpec.enemyFirst,
            enemyTactics: tengjiaSpec.enemyTactics,
            enemyEquip: tengjiaSpec.enemyEquip?.map(e => [e.index, e.card.name]),
            enemyStartCards: tengjiaSpec.enemyStartCards?.map(e => [e.index, e.card.name]),
        }))

    const miaoshouSpec = specs.get('miaoshou')
    check('妙手回春战役带出固定回血阵容',
        !!miaoshouSpec && miaoshouSpec.enemies.join(',') === 'huatuo_jie,sunshangxiang_jie,liubei_jie'
        && miaoshouSpec.enemyFirst === true
        && !!miaoshouSpec.enemySkills?.[0]?.includes('sunshangxiang_jie_jieyin')
        && !!miaoshouSpec.enemySkills?.[2]?.includes('huatuo_jie_qingnang')
        && !!miaoshouSpec.enemyTactics?.includes('以血还血')
        && !!miaoshouSpec.enemyTactics?.includes('养精蓄锐'),
        JSON.stringify(miaoshouSpec && {
            enemies: miaoshouSpec.enemies,
            enemyFirst: miaoshouSpec.enemyFirst,
            enemySkills: miaoshouSpec.enemySkills,
            enemyTactics: miaoshouSpec.enemyTactics,
        }))

    const huozhouSpec = specs.get('huozhou')
    check('连营火舟战役带出横置火舟与三把朱雀羽扇',
        !!huozhouSpec && huozhouSpec.enemies.join(',') === 'zhouyu,huanggai_jie,luxun_jie'
        && huozhouSpec.enemyFirst === true
        && huozhouSpec.enemyChained === true
        && huozhouSpec.enemyChainedLabel === '火舟'
        && !!huozhouSpec.enemyTactics?.includes('火烧连营')
        && !!huozhouSpec.enemyTactics?.includes('连环计')
        && huozhouSpec.enemyEquip?.filter(e => e.card.name === EquipmentCardName.ZHUQUE_FAN).length === 3
        && !!huozhouSpec.enemyStartCards?.some(e => e.index === 0 && e.card.name === TrickCardName.FIRE_ATTACK)
        && !!huozhouSpec.enemyStartCards?.some(e => e.index === 1 && e.card.name === BasicCardName.FIRE_SLASH)
        && !!huozhouSpec.enemyStartCards?.some(e => e.index === 2 && e.card.name === TrickCardName.IRON_CHAIN),
        JSON.stringify(huozhouSpec && {
            enemies: huozhouSpec.enemies,
            enemyFirst: huozhouSpec.enemyFirst,
            enemyChained: huozhouSpec.enemyChained,
            enemyChainedLabel: huozhouSpec.enemyChainedLabel,
            enemyTactics: huozhouSpec.enemyTactics,
            enemyEquip: huozhouSpec.enemyEquip?.map(e => [e.index, e.card.name]),
            enemyStartCards: huozhouSpec.enemyStartCards?.map(e => [e.index, e.card.name]),
        }))

    const tieqiSpec = specs.get('tieqi')
    check('夜袭铁骑战役带出先手骑阵',
        !!tieqiSpec && tieqiSpec.enemies.join(',') === 'zhangliao,xiahouyuan_jie,caochun'
        && tieqiSpec.enemyFirst === true
        && !!tieqiSpec.enemyTactics?.includes('夜袭')
        && !!tieqiSpec.enemyTactics?.includes('兵贵神速')
        && !!tieqiSpec.enemyTactics?.includes('轻兵疾进')
        && !!tieqiSpec.enemyStartCards?.some(e => e.index === 0 && e.card.name === TrickCardName.DUEL)
        && !!tieqiSpec.enemyEquip?.some(e => e.card.name === EquipmentCardName.QINGGANG_SWORD),
        JSON.stringify(tieqiSpec && {
            enemies: tieqiSpec.enemies,
            enemyFirst: tieqiSpec.enemyFirst,
            enemyTactics: tieqiSpec.enemyTactics,
            enemyStartCards: tieqiSpec.enemyStartCards?.map(e => [e.index, e.card.name]),
        }))

    const shuiyanSpec = specs.get('shuiyan')
    check('水淹七军战役带出水攻与决斗',
        !!shuiyanSpec && shuiyanSpec.enemies.join(',') === 'guanyu,yujin_mou,pangde'
        && !!shuiyanSpec.enemyTactics?.includes('水淹七军')
        && !!shuiyanSpec.enemyTactics?.includes('背水一战')
        && !!shuiyanSpec.enemySkills?.[0]?.includes('pangde_jianchu')
        && !!shuiyanSpec.enemySkills?.[1]?.includes('guanyu_wusheng')
        && (shuiyanSpec.allyArmorGift ?? 0) === 1
        && shuiyanSpec.enemyStartCards?.filter(e => e.card.name === TrickCardName.SHUIYAN).length === 2,
        JSON.stringify(shuiyanSpec && {
            enemies: shuiyanSpec.enemies,
            enemyTactics: shuiyanSpec.enemyTactics,
            enemySkills: shuiyanSpec.enemySkills,
            allyArmorGift: shuiyanSpec.allyArmorGift,
            enemyStartCards: shuiyanSpec.enemyStartCards?.map(e => [e.index, e.card.name]),
        }))

    const huchiSpec = specs.get('huchi')
    check('虎痴卫队战役带出决斗与三武器',
        !!huchiSpec && huchiSpec.enemies.join(',') === 'xuchu_jie,dianwei_jie,caocao_jie'
        && huchiSpec.enemyFirst === true
        && !!huchiSpec.enemyTactics?.includes('勇冠三军')
        && !!huchiSpec.enemyTactics?.includes('以杀止杀')
        && huchiSpec.enemyStartCards?.filter(e => e.card.name === TrickCardName.DUEL).length === 2
        && huchiSpec.enemyEquip?.length === 3,
        JSON.stringify(huchiSpec && {
            enemies: huchiSpec.enemies,
            enemyFirst: huchiSpec.enemyFirst,
            enemyTactics: huchiSpec.enemyTactics,
            enemyStartCards: huchiSpec.enemyStartCards?.map(e => [e.index, e.card.name]),
            enemyEquip: huchiSpec.enemyEquip?.map(e => [e.index, e.card.name]),
        }))

    const of = (id: string) => specs.get(id)
    check('每个战役都带环境说明',
        SPECIAL_CAMPAIGN_ORDER.every(id => (of(id)?.env ?? '').length > 0))
    check('逍遥津·孙权：亲卫死战',
        of('hefei_sunquan')?.enemyFirst === true
        && (of('hefei_sunquan')?.tactic.dodgeGift ?? 0) >= 1)
    const chainLabelState = beginRoguelikeBattle({
        seed: 866, deck: createRoguelikeDeck(), allyIds: ['sunquan'], coolIds: ['zhouyu'],
        enemyChained: true, enemyChainedLabel: '火舟',
    })
    check('连营火舟开局横置日志带专属标签',
        chainLabelState.state.log.some(l => l.text.includes('【火舟】') && l.text.includes('横置'))
        && chainLabelState.state.generals.some(g => g.faction === Faction.COOL && g.chained),
        chainLabelState.state.log.filter(l => l.text.includes('横置')).map(l => l.text))
    chainLabelState.finish()
    const enemyFirstState = beginRoguelikeBattle({
        seed: 865, deck: createRoguelikeDeck(), allyIds: ['sunquan'], coolIds: ['zhangliao'],
        enemyFirst: true,
    })
    check('敌方先手时第一个行动的是敌方角色',
        enemyFirstState.state.activePlayerFaction === Faction.COOL
        && enemyFirstState.state.generals[enemyFirstState.state.activeGeneralIndex]?.faction === Faction.COOL,
        `${enemyFirstState.state.activePlayerFaction}/${enemyFirstState.state.activeGeneralIndex}`)
    check('爬塔 AI 不走统率三军行动单元选择',
        aiChooseUnit(enemyFirstState.state, AI_PLAYER_ID) === false)
    const unitResult = chooseActionUnit(enemyFirstState.state, HUMAN_PLAYER_ID, ActionUnitType.COMMANDER)
    check('爬塔拒绝统率三军行动单元命令',
        !!(unitResult && 'error' in unitResult), unitResult)
    const warmSeats = enemyFirstState.state.generals.filter(g => g.faction === Faction.WARM)
    check('爬塔主将不是统率三军主帅',
        warmSeats[0]?.seatRole === SeatRole.LEADER && !warmSeats.some(g => g.seatRole === SeatRole.COMMANDER),
        warmSeats.map(g => `${g.generalId}:${g.seatRole}`))
    const allyLeader = enemyFirstState.state.generals.find(g => g.faction === Faction.WARM)
    if (allyLeader) allyLeader.alive = false
    check('爬塔主帅阵亡不触发统率三军判负',
        checkGameOver(enemyFirstState.state).over === false)
    if (allyLeader) allyLeader.alive = true
    // 爬塔换轮只走自己的 bumpRogueRound，不应清理统率三军的行动步骤字段
    enemyFirstState.state.roundState.currentActionStep = 3
    bumpRogueRound(enemyFirstState.state)
    check('爬塔换轮不重置统率三军行动步骤',
        enemyFirstState.state.roundState.currentActionStep === 3,
        `currentActionStep=${enemyFirstState.state.roundState.currentActionStep}`)
    check('敌方先手跨轮保持不变',
        enemyFirstState.state.roundState.firstMover === Faction.COOL,
        `firstMover=${enemyFirstState.state.roundState.firstMover}`)
    enemyFirstState.finish()
    check('逍遥津·张辽：单人上阵打三人',
        of('hefei_zhangliao')?.deploy?.length === 1 && of('hefei_zhangliao')?.enemies.length === 3
        && of('hefei_zhangliao')?.tactic.rapidMarch === true
        && (of('hefei_zhangliao')?.tactic.firstHitBonus ?? 0) >= 1)
    check('赤壁两视角：联军锁敌船 / 曹操靠连环互救',
        of('chibi_lianjun')?.enemyChained === true && of('chibi_caocao')?.allyChain === true)
    check('街亭两视角：蜀军据山 / 魏军断汲道',
        (of('jieting_shu')?.allyArmorGift ?? 0) >= 1
        && (of('jieting_wei')?.enemyHandLimitMinus ?? 0) >= 1)
    check('草船借箭两视角：草人受箭 / 大雾禁杀',
        (of('caochuan_kongming')?.enemySlashDraw ?? 0) >= 1
        && (of('caochuan_caocao')?.tactic.holdFireRounds ?? 0) >= 1)
    check('长坂坡·赵云：单人护卫刘备',
        of('changban_zhaoyun')?.npcId === 'liubei'
        && of('changban_zhaoyun')?.victory.kind === 'guard'
        && of('changban_zhaoyun')?.deploy?.length === 1)
    check('长坂坡·张飞：断桥拒敌 + 坚守 4 轮',
        of('changban_zhangfei')?.victory.kind === 'survive'
        && of('changban_zhangfei')?.victory.rounds === 4
        && (of('changban_zhangfei')?.tactic.ambush ?? 0) >= 1)
    check('乌巢两视角：火烧乌巢 / 守粮待援',
        of('wuchao_caocao')?.enemyFirst === true
        && (of('wuchao_caocao')?.tactic.nightRaid ?? 0) >= 1
        && (of('wuchao_yuanshao')?.allyMaxHpBonus ?? 0) >= 1
        && of('wuchao_yuanshao')?.victory.kind === 'survive')
    check('过五关斩六将保留 5 波守将', (of('fiveGates')?.waves?.length ?? 0) === 5)
    check('斗将保留单人 1v1 建局',
        of('duel')?.deploy?.length === 1 && of('duel')?.enemies.length === 1)

    // 单人战役允许玩家指定上阵者
    check('单人战役给出候选名单',
        (of('fiveGates')?.soloPool?.length ?? 0) === 3
        && (of('changban_zhaoyun')?.soloPool?.length ?? 0) === 3)
    let pickNode: ReturnType<typeof nextChoices>[number] | undefined
    let pickRun: ReturnType<typeof createRun> | undefined
    for (let s = 1; s < 240 && !pickNode; s++) {
        const trial = createRun(s, 1, 'sunquan')
        trial.roster = ['sunquan', 'guanyu', 'zhangfei']
        const node = trial.actMap.layers.flatMap(l => l)
            .find(n => n.kind === 'elite' && specialEliteFor(trial, n) === 'fiveGates')
        if (node) { pickNode = node; pickRun = trial }
    }
    check('地图能生成单人战役节点', !!pickNode)
    if (pickNode && pickRun) {
        const picked = battleSpecFor(pickRun, pickNode, { soloHero: 'guanyu' })
        check('单人战役按玩家指定上阵',
            picked.soloHero === 'guanyu' && picked.deploy?.[0] === 'guanyu', picked.soloHero)
        const fallback = battleSpecFor(pickRun, pickNode, { soloHero: 'not_in_team' })
        check('指定无效时回落到主将', fallback.soloHero === pickRun.roster[0], fallback.soloHero)
    }

    // 新参数在建局层生效
    const armorState = createRoguelikeBattle({
        seed: 8401, deck: createRoguelikeDeck(),
        allyIds: ['sunquan', 'guanyu'], coolIds: ['jiaxu'], allyArmorGift: 1,
    })
    const armorHero = armorState.generals.find(g => g.faction === Faction.WARM)!
    check('街亭蜀军视角：主将开局装备八卦阵',
        armorHero.equip.armor?.name === EquipmentCardName.EIGHT_TRIGRAMS, armorHero.equip.armor?.name)
    const limitState = createRoguelikeBattle({
        seed: 8402, deck: createRoguelikeDeck(),
        allyIds: ['sunquan'], coolIds: ['jiaxu'], enemyHandLimitMinus: 1,
    })
    check('街亭魏军视角：敌方手牌上限 -1',
        limitState.generals.filter(g => g.faction === Faction.COOL)
            .every(g => (g.handLimitPenalty ?? 0) === 1))
    const hpBonusState = createRoguelikeBattle({
        seed: 8403, deck: createRoguelikeDeck(),
        allyIds: ['sunquan'], coolIds: ['jiaxu'], allyMaxHpBonus: 1,
    })
    const plainState = createRoguelikeBattle({
        seed: 8403, deck: createRoguelikeDeck(),
        allyIds: ['sunquan'], coolIds: ['jiaxu'],
    })
    const hpBonusHero = hpBonusState.generals.find(g => g.faction === Faction.WARM)!
    const plainHero = plainState.generals.find(g => g.faction === Faction.WARM)!
    check('乌巢袁绍视角：我方体力上限 +1',
        hpBonusHero.maxHp === plainHero.maxHp + 1, `${plainHero.maxHp} → ${hpBonusHero.maxHp}`)

    // ── 消耗品：开局装备 / 开局额外手牌 ──
    {
        const run = createRun(9600, 1, 'sunquan')
        const equip = grantConsumable(run, 'equip', 'qinglong')
        const hand = grantConsumable(run, 'hand', 'leisha')
        check('消耗品可获取并带使用次数',
            run.equipment.length === 1 && run.extraHand.length === 1
            && equip.charges === 2 && hand.charges === 4,
            { equip, hand })
        const node = nextChoices(run)[0]
        const spec = battleSpecFor(run, node)
        check('开局装备进入建局参数',
            spec.equip.length === 1 && spec.equip[0].card.equipSlot === 'weapon',
            spec.equip.map(e => e.card.name))
        check('开局额外手牌进入建局参数',
            spec.extraHandCards.length === 1
            && spec.extraHandCards[0].card.name === BasicCardName.THUNDER_SLASH,
            spec.extraHandCards.map(e => e.card.name))
        applyBattleResult(run, node.id, { outcome: 'lose', allyHp: [0] })
        check('战斗结束消耗一次次数', (run.equipment[0]?.charges ?? 0) === 1, run.equipment)
        applyBattleResult(run, node.id, { outcome: 'lose', allyHp: [0] })
        check('次数耗尽后消耗品损毁', run.equipment.length === 0, run.equipment)
    }

    // ── 失败条件：三人全灭才判负，主帅阵亡不提前结束 ──
    {
        const state = createRoguelikeBattle({
            seed: 9700, deck: createRoguelikeDeck(),
            allyIds: ['sunquan', 'guanyu', 'zhangfei'], coolIds: ['jiaxu'],
            restEnabled: false,
        })
        const ctx = createRogueContext(15, 1, false)
        const warm = state.generals.filter(g => g.faction === Faction.WARM)
        warm[0].alive = false
        applyRoundRules(state, ctx)
        check('主帅阵亡但队友存活时不判负', ctx.outcome !== 'lose', ctx.reason)
        warm[1].alive = false
        warm[2].alive = false
        applyRoundRules(state, ctx)
        check('三人全灭才判负',
            ctx.outcome === 'lose' && ctx.reason.includes('三人全部阵亡'), ctx.reason)
    }

    // 逍遥津用休整替代阵亡
    check('逍遥津两视角带休整',
        of('hefei_sunquan')?.rest === true && of('hefei_zhangliao')?.rest === true)

    // ── 交互模式：宝箱 / 营地 / 商店的选择 ──
    {
        const reach = (run: ReturnType<typeof createRun>, kind: string) => {
            const nodes = run.actMap.layers.flatMap(l => l)
            const target = nodes.find(n => n.kind === kind)
            if (!target) return undefined
            const prev = nodes.find(n => n.next.includes(target.id))
            run.current = prev ? prev.id : null
            return target
        }

        const chestRun = createRun(9800, 1, 'sunquan', true)
        const chest = reach(chestRun, 'chest')
        check('交互模式能走到宝箱层', !!chest)
        if (chest) {
            enterNode(chestRun, chest.id)
            const pending = pendingChoice(chestRun)
            check('宝箱给出随机三选一',
                pending?.kind === 'tactic' && pending.options.length === 3, pending)
            const want = pending?.kind === 'tactic' ? pending.options[1] : ''
            const got = resolvePending(chestRun, 1)
            check('宝箱按玩家选择发放战法',
                !!want && chestRun.tactics.includes(want) && pendingChoice(chestRun) === undefined, got)
        }

        const campRun = createRun(9801, 1, 'sunquan', true)
        const camp = reach(campRun, 'camp')
        check('交互模式能走到营地层', !!camp)
        if (camp) {
            enterNode(campRun, camp.id)
            check('营地给出回复/精简二选一', pendingChoice(campRun)?.kind === 'camp')
            const before = campRun.deck.length
            resolvePending(campRun, 1)
            const first = pendingChoice(campRun)
            check('营地精简第一次进入选牌', first?.kind === 'deckRemove', first?.kind)
            if (first?.kind === 'deckRemove') resolvePending(campRun, 0)
            const second = pendingChoice(campRun)
            check('营地精简还剩第二次',
                second?.kind === 'deckRemove' || second?.kind === 'deckUpgrade', second?.kind)
            if (second?.kind === 'deckRemove') resolvePending(campRun, 0)
            if (second?.kind === 'deckUpgrade') resolvePending(campRun, 0)
            check('营地两次精简都生效', campRun.deck.length === before - 2,
                `${before} → ${campRun.deck.length}`)
            check('两次精简后关闭选择', pendingChoice(campRun) === undefined, pendingChoice(campRun))
        }

        const shopRun = createRun(9803, 1, 'sunquan', true)
        shopRun.gold = 400
        const shop = reach(shopRun, 'shop')
        check('交互模式能走到商店层', !!shop)
        if (shop) {
            enterNode(shopRun, shop.id)
            const stock = pendingChoice(shopRun)
            check('商店列出商品供选择',
                stock?.kind === 'shop' && stock.items.length >= 4,
                stock?.kind === 'shop' ? stock.items.map(i => i.key) : stock)
            // items[0] 是删牌：买下后进入选牌，选完自动回到商品列表
            const text = resolvePending(shopRun, 0)
            const afterBuy = pendingChoice(shopRun)
            check('商店买删牌后进入选牌', afterBuy?.kind === 'deckRemove', afterBuy?.kind ?? text)
            if (afterBuy?.kind === 'deckRemove') resolvePending(shopRun, 0)
            check('改造完成后回到商店', pendingChoice(shopRun)?.kind === 'shop')
            clearPending(shopRun)
            check('离开商店清空选择', pendingChoice(shopRun) === undefined)
        }
    }

    // 连环：满血者以 1 点体力换队友回复
    const chainState = createRoguelikeBattle({
        seed: 8404, deck: createRoguelikeDeck(), allyIds: ['sunquan', 'guanyu'], coolIds: ['jiaxu'],
    })
    const chainCtx = createRogueContext(15, 1)
    chainCtx.allyChain = true
    const chainWarm = chainState.generals.filter(g => g.faction === Faction.WARM)
    chainWarm[1].hp = chainWarm[1].maxHp - 2
    chainState.activeGeneralIndex = chainState.generals.indexOf(chainWarm[0])
    chainState.turnSerial = (chainState.turnSerial ?? 0) + 1
    const chainSum = chainWarm[0].hp + chainWarm[1].hp
    applyRoundRules(chainState, chainCtx)
    check('连环：满血者失 1 点换队友回复',
        chainWarm[0].hp === chainWarm[0].maxHp - 1
        && chainWarm[1].hp === chainWarm[1].maxHp - 1
        && chainSum === chainWarm[0].hp + chainWarm[1].hp, chainWarm.map(g => g.hp))

    // 草人受箭：敌方出【杀】时我方全体摸牌
    let arrowHit = false
    for (let s = 1; s <= 40 && !arrowHit; s++) {
        const res = runRoguelikeBattle({
            seed: 8500 + s, deck: createRoguelikeDeck(),
            allyIds: ['sunquan', 'guanyu'], coolIds: ['jiaxu'],
            enemySlashDraw: 1, maxRounds: 10,
        })
        arrowHit = res.state.log.some(l => JSON.stringify(l).includes('草人受箭'))
    }
    check('草船借箭孔明视角：敌方出杀我方摸牌', arrowHit)

    // ── 新增四场战役 ──
    check('定军山·黄忠：斩将胜利条件',
        of('dingshan_huangzhong')?.victory.kind === 'decapitate'
        && of('dingshan_huangzhong')?.allySlashNoRange === true)
    check('定军山·夏侯渊：轮末分兵', of('dingshan_xiahou')?.shareHand === true)
    check('夷陵·刘备：连营', of('yiling_liubei')?.lastStandSave === true)
    check('夷陵·陆逊：火攻', (of('yiling_luxun')?.fireBonus ?? 0) >= 1)
    check('下邳·曹操：水淹', (of('xiapi_caocao')?.roundEndDiscard ?? 0) >= 1)
    check('下邳·吕布：飞将',
        of('xiapi_lvbu')?.allySlashNoRange === true && of('xiapi_lvbu')?.allyAvoidSlash === true)
    check('界桥·麴义：强弩', of('jieqiao_quyi')?.allyAvoidSlash === true)
    check('界桥·公孙瓒：白马',
        of('jieqiao_gongsun')?.allySlashNoRange === true
        && (of('jieqiao_gongsun')?.tactic.nightRaid ?? 0) >= 1)

    // ── 新四场战役：潼关 / 五丈原 / 石亭 / 东兴 ──
    check('潼关·马超：铁骑冲阵',
        of('tongguan_machao')?.allySlashNoRange === true
        && of('tongguan_machao')?.hitSilence === true)
    check('潼关·曹操：渭南离间', (of('tongguan_caocao')?.roundStartDiscardMost ?? 0) >= 1)
    check('五丈原·孔明：屯田久驻', (of('wuzhang_kongming')?.calmRoundDraw ?? 0) >= 1)
    check('五丈原·司马懿：坚守不出', (of('wuzhang_simayi')?.damageReflect ?? 0) >= 1)
    check('石亭·陆逊：断其归路', (of('shiting_luxun')?.killDraw ?? 0) >= 1)
    check('东兴·丁奉：雪中奋短兵', (of('dongxing_dingfeng')?.lowHandDraw ?? 0) >= 1)
    check('陈仓·孔明：云梯强攻', (of('chencang_zhugeliang')?.allySlashBonus ?? 0) >= 1)
    check('陈仓·郝昭：孤城死守',
        (of('chencang_haozhao')?.firstDamageGuard ?? 0) >= 1
        && of('chencang_haozhao')?.victory.kind === 'survive')
    check('白狼山·张辽：轻兵奇袭',
        (of('bailang_zhangliao')?.openingStrike ?? 0) >= 1
        && of('bailang_zhangliao')?.tactic.rapidMarch === true)
    check('东兴·司马昭：三路并进',
        (of('dongxing_simazhao')?.enemies.length ?? 0) === 4,
        of('dongxing_simazhao')?.enemies)

    // ── 新七场战役（附录 B 素材） ──
    check('石亭·曹休：残血死战',
        (of('shiting_caoxiu')?.lowHpGuard ?? 0) >= 1
        && of('shiting_caoxiu')?.victory.kind === 'survive')
    check('濡须口·朱桓：诱敌分兵',
        of('ruxukou_zhuhuan')?.enemies.length === 4
        && (of('ruxukou_zhuhuan')?.enemyMaxHpMinus ?? 0) >= 1
        && of('ruxukou_zhuhuan')?.victory.kind === 'survive',
        of('ruxukou_zhuhuan')?.enemies)
    check('濡须口·曹仁：声东击西', of('ruxukou_caoren')?.roundStartDrain === true)
    check('洮西·姜维：乘胜追击', of('taoxi_jiangwei')?.killRampage === true)
    check('洮西·王经：残卒死战',
        (of('taoxi_wangjing')?.tactic.onAllyDownDraw ?? 0) >= 2
        && of('taoxi_wangjing')?.victory.kind === 'survive')
    check('段谷·邓艾：料敌先机', of('duangu_dengai')?.scoutDiscard === true)
    check('段谷·姜维：孤军深入',
        of('duangu_jiangwei')?.deploy?.length === 1
        && (of('duangu_jiangwei')?.lonelySlash ?? 0) === 2,
        { deploy: of('duangu_jiangwei')?.deploy, bonus: of('duangu_jiangwei')?.lonelySlash })
    check('兴势·王平：多张旗帜', (of('xingshi_wangping')?.bulwark ?? 0) >= 1)
    check('兴势·曹爽：谷道转运', of('xingshi_caoshuang')?.breakSupply === true)
    check('易京·公孙瓒：高楼自固',
        (of('yijing_gongsun')?.allyMaxHpBonus ?? 0) >= 1
        && of('yijing_gongsun')?.victory.kind === 'survive')
    check('晋灭吴·王濬：楼船顺流',
        of('jinguow_wangjun')?.allySlashNoRange === true
        && (of('jinguow_wangjun')?.killDraw ?? 0) >= 1)

    // ── 按附录 B 顺序补齐的 21 场战役 ──
    const defOf = (id: keyof typeof SPECIAL_CAMPAIGNS) => SPECIAL_CAMPAIGNS[id]
    const effectsOf = (id: keyof typeof SPECIAL_CAMPAIGNS) => defOf(id).mods?.({}) ?? {}
    check('讨董·曹操：伏兵突起',
        defOf('taodong_caocao').enemyChained === true
        && defOf('taodong_caocao').victory.kind === 'survive')
    check('兖州两视角：三城苦守 / 濮阳反复',
        (effectsOf('yanzhou_caocao').lastGaspHeal ?? 0) >= 1
        && (effectsOf('yanzhou_caocao').onAllyDownDraw ?? 0) >= 1
        && defOf('yanzhou_lvbu').allyAvoidSlash === true)
    check('平江东·孙策：转斗千里',
        defOf('sunce_jiangdong').allySlashNoRange === true
        && (defOf('sunce_jiangdong').killDraw ?? 0) >= 1)
    check('易京·袁绍：掘地焚楼', effectsOf('yijing_yuanshao').ignoreEnemyArmor === true)
    check('官渡两视角：许攸夜投 / 乌巢火起',
        (effectsOf('guandu_caocao').preemptDiscard ?? 0) >= 1
        && (effectsOf('guandu_yuanshao').firstHitBonus ?? 0) >= 1)
    check('仓亭·曹操：诱敌深入', (effectsOf('cangting_caocao').holdFireRounds ?? 0) >= 1)
    check('平阳·钟繇：关中援军',
        defOf('pingyang_zhongyao').enemyFirst === true
        && (effectsOf('pingyang_zhongyao').stockpile ?? 0) >= 1)
    check('博望坡·刘备：烧屯伪退',
        defOf('bowang_liubei').enemyFirst === true
        && (effectsOf('bowang_liubei').holdFireRounds ?? 0) >= 1)
    check('南郡·周瑜：中箭督战', (defOf('nanjun_zhouyu').hurtDraw ?? 0) >= 1)
    check('益州·刘备：围成都', (defOf('yizhou_liubei').enemyMaxHpMinus ?? 0) >= 1)
    check('皖城·孙权：拂晓先登',
        (effectsOf('wancheng_sunquan').nightRaid ?? 0) >= 1
        && effectsOf('wancheng_sunquan').rapidMarch === true)
    check('汉中·刘备：敛众据险',
        (effectsOf('hanzhong_liubei').restraintDraw ?? 0) >= 1
        && defOf('hanzhong_liubei').victory.kind === 'survive')
    check('襄樊两视角：水淹七军 / 死守樊城',
        (effectsOf('xiangfan_guanyu').floodSeven ?? 0) >= 1
        && (effectsOf('xiangfan_caoren').bountyDraw ?? 0) >= 1)
    check('荆州两视角：白衣渡江 / 回救荆州',
        (effectsOf('jingzhou_lvmeng').enemyHandPenalty ?? 0) >= 2
        && (defOf('jingzhou_guanyu').allySlashBonus ?? 0) >= 1
        && defOf('jingzhou_guanyu').lastStandSave === true)
    check('南中·诸葛亮：七擒七纵', (effectsOf('nanzhong_kongming').onKillHeal ?? 0) >= 1)
    check('辽东·司马懿：雨夜合围',
        defOf('liaodong_simayi').enemyFirst === true
        && (effectsOf('liaodong_simayi').dodgeGift ?? 0) >= 1)
    check('淮南三叛两视角：诸军合围 / 死守寿春',
        (defOf('huainan_simazhao').roundStartDiscardMost ?? 0) >= 2
        && (defOf('huainan_zhugedan').enemyCountBonus ?? 0) >= 1
        && defOf('huainan_zhugedan').lastStandSave === true)
    check('新城两视角：暑疫相持 / 诈降缓兵',
        (defOf('xincheng_zhugeke').enemyHandLimitMinus ?? 0) >= 1
        && (effectsOf('xincheng_zhangte').campHeal ?? 0) >= 1)
    check('侯和两视角：先据要地 / 沓中屯田',
        (defOf('houhe_dengai').openingStrike ?? 0) >= 2
        && (effectsOf('houhe_jiangwei').bountyDraw ?? 0) >= 1)
    check('魏灭蜀两视角：偷渡阴平 / 诈降钟会',
        (defOf('weimieshu_dengai').openingStrike ?? 0) >= 2
        && defOf('weimieshu_dengai').allySlashNoRange === true
        && (effectsOf('weimieshu_jiangwei').deathBlast ?? 0) >= 1)
    check('西陵·陆抗：先破援军',
        (defOf('xiling_lukang').enemyCountBonus ?? 0) >= 1
        && (defOf('xiling_lukang').killDraw ?? 0) >= 1)

    // 渭南离间：轮初敌方手牌最多者弃牌
    const lianState = createRoguelikeBattle({
        seed: 8701, deck: createRoguelikeDeck(), allyIds: ['sunquan'], coolIds: ['jiaxu'],
    })
    const lianCtx = createRogueContext(15, 1)
    lianCtx.roundStartDiscardMost = 1
    const lianEnemy = lianState.generals.find(g => g.faction === Faction.COOL)!
    const lianBefore = lianEnemy.hand.length
    beginOwnRound(lianState, lianCtx)
    check('渭南离间：轮初敌方弃牌',
        lianEnemy.hand.length === Math.max(0, lianBefore - 1),
        { before: lianBefore, after: lianEnemy.hand.length })

    // 雪中奋短兵：手牌不足 2 张时补 2 张
    const lowState = createRoguelikeBattle({
        seed: 8702, deck: createRoguelikeDeck(), allyIds: ['sunquan'], coolIds: ['jiaxu'],
    })
    const lowCtx = createRogueContext(15, 1)
    lowCtx.lowHandDraw = 2
    const lowHero = lowState.generals.find(g => g.faction === Faction.WARM)!
    lowHero.hand = lowHero.hand.slice(0, 2)
    lowState.activeGeneralIndex = lowState.generals.indexOf(lowHero)
    lowState.turnSerial = (lowState.turnSerial ?? 0) + 1
    applyRoundRules(lowState, lowCtx)
    check('雪中奋短兵：手牌不足补 2 张', lowHero.hand.length === 4, lowHero.hand.length)

    // 屯田久驻：无人受伤的轮次结束补牌
    const calmState = createRoguelikeBattle({
        seed: 8703, deck: createRoguelikeDeck(), allyIds: ['sunquan'], coolIds: ['jiaxu'],
    })
    const calmCtx = createRogueContext(15, 1)
    calmCtx.calmRoundDraw = 1
    calmCtx.ownRound = 1
    const calmHero = calmState.generals.find(g => g.faction === Faction.WARM)!
    const calmBefore = calmHero.hand.length
    beginOwnRound(calmState, calmCtx)
    check('屯田久驻：上一轮无伤则全体摸牌',
        calmHero.hand.length === calmBefore + 1, { before: calmBefore, after: calmHero.hand.length })

    // 坚守不出 / 断其归路 / 铁骑冲阵 / 云梯强攻 / 孤城死守 / 轻兵奇袭：跑多局看战斗日志
    const campTags = new Set<string>()
    for (let s = 1; s <= 12; s++) {
        const res = runRoguelikeBattle({
            seed: 8800 + s, deck: createRoguelikeDeck(),
            allyIds: ['sunquan', 'guanyu'], coolIds: ['jiaxu'],
            hitSilence: true, damageReflect: 1, killDraw: 2,
            allySlashBonus: 1, firstDamageGuard: 1, openingStrike: 1,
            maxRounds: 12,
        })
        const text = res.state.log.map(l => JSON.stringify(l)).join('')
        for (const tag of ['轻兵奇袭', '云梯强攻', '铁骑冲阵', '坚守不出', '断其归路']) {
            if (text.includes(tag)) campTags.add(tag)
        }
    }
    check('新战役钩子在战斗中生效', campTags.size >= 4, [...campTags])

    // 石亭 / 兴势 / 段谷：伤害钩子（残血减伤 / 手牌不亏减伤 / 缺员加伤）
    const guardTags = new Set<string>()
    for (let s = 1; s <= 12; s++) {
        const res = runRoguelikeBattle({
            seed: 8900 + s, deck: createRoguelikeDeck(),
            allyIds: ['sunquan', 'guanyu'], coolIds: ['jiaxu', 'dengai', 'zhangfei'],
            allyStartHp: [2, 2],
            lowHpGuard: 1, bulwark: 1, lonelySlash: 2, hurtDraw: 1,
            maxRounds: 12,
        })
        const text = res.state.log.map(l => JSON.stringify(l)).join('')
        for (const tag of ['死里求生', '多张旗帜', '孤军深入', '中箭督战']) {
            if (text.includes(tag)) guardTags.add(tag)
        }
    }
    check('石亭 / 兴势 / 段谷 / 南郡钩子在战斗中生效', guardTags.size >= 3, [...guardTags])

    // 声东击西：抽敌方最多者一张牌，交给手牌最少的我方
    const drainState = createRoguelikeBattle({
        seed: 8710, deck: createRoguelikeDeck(), allyIds: ['sunquan'], coolIds: ['jiaxu'],
    })
    const drainCtx = createRogueContext(15, 1)
    drainCtx.roundStartDrain = true
    const drainEnemy = drainState.generals.find(g => g.faction === Faction.COOL)!
    const drainHero = drainState.generals.find(g => g.faction === Faction.WARM)!
    drainHero.hand = []
    const drainBefore = drainEnemy.hand.length
    beginOwnRound(drainState, drainCtx)
    check('声东击西：抽敌一牌补我方最穷者',
        drainEnemy.hand.length === drainBefore - 1 && drainHero.hand.length === 1,
        { enemy: drainEnemy.hand.length, warm: drainHero.hand.length })

    // 料敌先机：轮初看穿并弃置敌方一张【杀】
    const scoutState = createRoguelikeBattle({
        seed: 8711, deck: createRoguelikeDeck(), allyIds: ['sunquan'], coolIds: ['jiaxu'],
    })
    const scoutCtx = createRogueContext(15, 1)
    scoutCtx.scoutDiscard = true
    const scoutEnemy = scoutState.generals.find(g => g.faction === Faction.COOL)!
    const slashAt = scoutState.deck.findIndex(c => c.name === 'attack')
    if (slashAt >= 0) {
        const [slashCard] = scoutState.deck.splice(slashAt, 1)
        scoutEnemy.hand = [slashCard]
        beginOwnRound(scoutState, scoutCtx)
        check('料敌先机：轮初弃掉敌方一张【杀】',
            scoutEnemy.hand.length === 0 && scoutState.discard.includes(slashCard),
            scoutEnemy.hand.length)
    }

    // 谷道转运：轮初破坏敌方装备
    const supplyState = createRoguelikeBattle({
        seed: 8712, deck: createRoguelikeDeck(), allyIds: ['sunquan'], coolIds: ['jiaxu'],
    })
    const supplyCtx = createRogueContext(15, 1)
    supplyCtx.breakSupply = true
    const supplyEnemy = supplyState.generals.find(g => g.faction === Faction.COOL)!
    const weaponAt = supplyState.deck.findIndex(c => c.equipSlot === 'weapon')
    if (weaponAt >= 0) {
        const [weapon] = supplyState.deck.splice(weaponAt, 1)
        supplyEnemy.equip.weapon = weapon
        beginOwnRound(supplyState, supplyCtx)
        check('谷道转运：轮初破坏敌方装备',
            !supplyEnemy.equip.weapon && supplyState.discard.includes(weapon))
    }

    // 乘胜追击：击破后本回合【杀】不计次数
    const rampageState = createRoguelikeBattle({
        seed: 8713, deck: createRoguelikeDeck(), allyIds: ['sunquan'], coolIds: ['jiaxu'],
    })
    const rampageCtx = createRogueContext(15, 1, false)
    rampageCtx.killRampage = true
    rampageCtx.enemyAlive = 1
    const rampageEnemy = rampageState.generals.find(g => g.faction === Faction.COOL)!
    rampageEnemy.alive = false
    applyRoundRules(rampageState, rampageCtx)
    const rampageHero = rampageState.generals.find(g => g.faction === Faction.WARM)!
    check('乘胜追击：击破后【杀】不计次数',
        rampageHero.extraSlashCount === 99, rampageHero.extraSlashCount)

    // 连营：首次阵亡保留 1 点体力，每人一次
    const saveState = createRoguelikeBattle({
        seed: 8601, deck: createRoguelikeDeck(), allyIds: ['sunquan', 'guanyu'], coolIds: ['jiaxu'],
    })
    const saveCtx = createRogueContext(15, 1)
    saveCtx.lastStandSave = true
    const saveHero = saveState.generals.find(g => g.faction === Faction.WARM)!
    saveHero.alive = false
    saveHero.hp = 0
    recordDeaths(saveState, saveCtx)
    check('连营：首次阵亡保留 1 点体力', saveHero.alive && saveHero.hp === 1, saveHero.hp)
    saveHero.alive = false
    recordDeaths(saveState, saveCtx)
    check('连营：每人只保命一次', !saveHero.alive && saveCtx.broken === 1, saveCtx.broken)

    // 水淹：轮末敌方随机弃牌
    const floodState = createRoguelikeBattle({
        seed: 8602, deck: createRoguelikeDeck(), allyIds: ['sunquan'], coolIds: ['jiaxu'],
    })
    const floodCtx = createRogueContext(15, 1)
    floodCtx.roundEndDiscard = 1
    const floodEnemy = floodState.generals.find(g => g.faction === Faction.COOL)!
    const floodBefore = floodEnemy.hand.length
    beginOwnRound(floodState, floodCtx)
    beginOwnRound(floodState, floodCtx)
    check('水淹：轮末敌方弃牌', floodEnemy.hand.length <= floodBefore,
        `${floodBefore} → ${floodEnemy.hand.length}`)

    // 分兵：手牌最多者给最少者 1 张
    const shareState = createRoguelikeBattle({
        seed: 8603, deck: createRoguelikeDeck(), allyIds: ['sunquan', 'guanyu'], coolIds: ['jiaxu'],
    })
    const shareCtx = createRogueContext(15, 1)
    shareCtx.shareHand = true
    const shareWarm = shareState.generals.filter(g => g.faction === Faction.WARM)
    shareWarm[0].hand = []
    const shareBefore = shareWarm[1].hand.length
    beginOwnRound(shareState, shareCtx)
    beginOwnRound(shareState, shareCtx)
    check('分兵：手牌最多的队友转 1 张给最少者',
        shareWarm[0].hand.length >= 1 && shareWarm[1].hand.length === shareBefore - 1,
        shareWarm.map(g => g.hand.length))

    // 斩将：击破敌方体力上限最高者即胜
    const slashState = createRoguelikeBattle({
        seed: 8604, deck: createRoguelikeDeck(), allyIds: ['sunquan'], coolIds: ['jiaxu', 'guanyu'],
    })
    const slashCtx = createRogueContext(15, 1, false, { kind: 'decapitate', decapitate: 'highest' })
    let topIdx = -1
    let topMax = -1
    slashState.generals.forEach((g, i) => {
        if (g.faction !== Faction.COOL) return
        if (g.maxHp > topMax) { topMax = g.maxHp; topIdx = i }
    })
    slashCtx.decapTargetIndex = topIdx
    slashState.generals[topIdx].alive = false
    applyRoundRules(slashState, slashCtx)
    check('斩将：主将阵亡即胜', slashCtx.outcome === 'win', slashCtx.reason)
}

// ── 斩首 / 生擒 / 每幕首领池 / 普通战斗随幕次变强 ──
{
    check('每幕有 3 个首领候选', [1, 2, 3].every(a => actCampaigns(a).length === 3))
    const allBosses = [1, 2, 3].flatMap(a => actCampaigns(a))
    check('9 个首领候选互不重复', new Set(allBosses.map(c => c.boss)).size === allBosses.length)
    check('首领池同时覆盖斩首与生擒',
        allBosses.some(c => c.bossVictory.kind === 'decapitate')
        && allBosses.some(c => c.bossVictory.kind === 'capture'))
    check('斩首 / 生擒的人话文案',
        victoryLabel({ kind: 'decapitate', decapitate: 'leader' }).includes('斩首')
        && victoryLabel({ kind: 'capture' }).includes('生擒'))

    // 同一局反复取同一个首领，换种子会换到别的候选
    const bossNode = createRun(9200, 1).actMap.layers[15][0]
    const stableRun = createRun(9200, 1)
    const stableA = battleSpecFor(stableRun, bossNode)
    const stableB = battleSpecFor(stableRun, bossNode)
    check('同一局首领抽取稳定',
        stableA.leaderId === stableB.leaderId && stableA.victory.kind === stableB.victory.kind)
    check('首领战敌人首位就是主将', stableA.enemies[0] === stableA.leaderId, stableA.enemies)
    const leaderSlots = new Set<number>()
    for (let s = 9200; s < 9212; s++) {
        const spec = battleSpecFor(createRun(s, 1), bossNode)
        leaderSlots.add(actCampaigns(1).findIndex(c => c.boss === spec.leaderId))
    }
    check('不同种子会抽到不同首领', leaderSlots.size >= 2, [...leaderSlots])

    // 斩首：只认主将，打死副将不算通关
    const beheadState = createRoguelikeBattle({
        seed: 8610, deck: createRoguelikeDeck(), allyIds: ['sunquan'], coolIds: ['huaxiong_jie', 'lisu'],
    })
    const beheadCtx = createRogueContext(15, 1, false, { kind: 'decapitate', decapitate: 'leader' })
    const leaderIdx = beheadState.generals.findIndex(g => g.faction === Faction.COOL && g.generalId === 'huaxiong_jie')
    const guardIdx = beheadState.generals.findIndex(g => g.faction === Faction.COOL && g.generalId === 'lisu')
    beheadCtx.decapTargetIndex = leaderIdx
    beheadState.generals[guardIdx].alive = false
    applyRoundRules(beheadState, beheadCtx)
    check('斩首：打死副将不算通关', beheadCtx.outcome === undefined, beheadCtx.reason)
    beheadState.generals[leaderIdx].alive = false
    applyRoundRules(beheadState, beheadCtx)
    check('斩首：主将阵亡即胜', beheadCtx.outcome === 'win', beheadCtx.reason)

    // 生擒：体力 1 + 失去行动能力才成立
    const captureState = createRoguelikeBattle({
        seed: 8611, deck: createRoguelikeDeck(), allyIds: ['sunquan'], coolIds: ['liushan_jie', 'qiaozhou'],
    })
    const captureCtx = createRogueContext(15, 1, false, { kind: 'capture', capture: { hpAt: 1 } })
    const targetIdx = captureState.generals.findIndex(g => g.faction === Faction.COOL && g.generalId === 'liushan_jie')
    const filler = createRoguelikeDeck()[0]
    const target = captureState.generals[targetIdx]
    captureCtx.captureTargetIndex = targetIdx
    target.hp = 2
    target.hand = [filler]
    target.chained = false
    target.judgeZone = []
    applyRoundRules(captureState, captureCtx)
    check('生擒：体力未到阈值不结算', captureCtx.outcome === undefined, captureCtx.reason)
    target.hp = 1
    applyRoundRules(captureState, captureCtx)
    check('生擒：只压体力仍有行动能力不结算', captureCtx.outcome === undefined, captureCtx.reason)
    target.chained = true
    applyRoundRules(captureState, captureCtx)
    check('生擒：体力 1 + 被横置即胜', captureCtx.outcome === 'win', captureCtx.reason)

    // 生擒：手牌为空与判定区延时锦囊两条分支
    const emptyState = createRoguelikeBattle({
        seed: 8612, deck: createRoguelikeDeck(), allyIds: ['sunquan'], coolIds: ['liushan_jie'],
    })
    const emptyCtx = createRogueContext(15, 1, false, { kind: 'capture', capture: { hpAt: 1 } })
    const emptyTarget = emptyState.generals.find(g => g.faction === Faction.COOL)
    check('生擒建局给出敌方目标', emptyTarget !== undefined)
    if (emptyTarget) {
        emptyCtx.captureTargetIndex = emptyState.generals.indexOf(emptyTarget)
        emptyTarget.hp = 1
        emptyTarget.hand = []
        emptyTarget.chained = false
        emptyTarget.judgeZone = []
        applyRoundRules(emptyState, emptyCtx)
        check('生擒：体力 1 + 手牌为空即胜', emptyCtx.outcome === 'win', emptyCtx.reason)
    }

    const delayState = createRoguelikeBattle({
        seed: 8613, deck: createRoguelikeDeck(), allyIds: ['sunquan'], coolIds: ['liushan_jie'],
    })
    const delayCtx = createRogueContext(15, 1, false, { kind: 'capture', capture: { hpAt: 1 } })
    const delayTarget = delayState.generals.find(g => g.faction === Faction.COOL)
    const lebu = createRoguelikeDeck().find(c => c.name === TrickCardName.OVERINDULGENCE)
    check('牌堆里有【乐不思蜀】', lebu !== undefined)
    if (delayTarget && lebu) {
        delayCtx.captureTargetIndex = delayState.generals.indexOf(delayTarget)
        delayTarget.hp = 1
        delayTarget.hand = [filler]
        delayTarget.chained = false
        delayTarget.judgeZone = [lebu]
        applyRoundRules(delayState, delayCtx)
        check('生擒：判定区有【乐不思蜀】即胜', delayCtx.outcome === 'win', delayCtx.reason)
    }

    // 生擒：把目标打死判负
    const deadState = createRoguelikeBattle({
        seed: 8614, deck: createRoguelikeDeck(), allyIds: ['sunquan'], coolIds: ['liushan_jie', 'qiaozhou'],
    })
    const deadCtx = createRogueContext(15, 1, false, { kind: 'capture', capture: { hpAt: 1 } })
    const deadTarget = deadState.generals.find(g => g.faction === Faction.COOL && g.generalId === 'liushan_jie')
    check('生擒目标在场', deadTarget !== undefined)
    if (deadTarget) {
        deadCtx.captureTargetIndex = deadState.generals.indexOf(deadTarget)
        deadTarget.alive = false
        applyRoundRules(deadState, deadCtx)
        check('生擒：目标阵亡判负', deadCtx.outcome === 'lose', deadCtx.reason)
    }

    // 普通战斗随幕次变强：池子分层、体力上限、敌方战法
    const battleNode = createRun(9300, 1).actMap.layers[0][0]
    const act1Run = createRun(9300, 1)
    const act3Run = createRun(9300, 1)
    act3Run.act = 3
    const spec1 = battleSpecFor(act1Run, battleNode)
    const spec3 = battleSpecFor(act3Run, battleNode)
    check('第一幕普通战斗没有敌方战法', (spec1.enemyTactics ?? []).length === 0, spec1.enemyTactics)
    check('第三幕普通战斗更强',
        spec3.extraMaxHp > spec1.extraMaxHp
        && spec3.extraHand > spec1.extraHand
        && (spec3.enemyTactics ?? []).length >= 2,
        { hp: [spec1.extraMaxHp, spec3.extraMaxHp], hand: [spec1.extraHand, spec3.extraHand], tactics: spec3.enemyTactics })
    const act3Pool = actBattleEnemyPool(3)
    check('第三幕普通战斗只用第三幕池', spec3.enemies.every(id => act3Pool.includes(id)), spec3.enemies)

    // 己方轮次按「回合开始」计数：一个回合内出多张牌不能重复计轮，1 人队伍也要能正常计数
    const turnState = createRoguelikeBattle({
        seed: 8615, deck: createRoguelikeDeck(), allyIds: ['sunquan'], coolIds: ['jiaxu'],
    })
    const turnCtx = createRogueContext(15, 1)
    applyRoundRules(turnState, turnCtx)
    const onceRound = turnCtx.ownRound
    applyRoundRules(turnState, turnCtx)
    applyRoundRules(turnState, turnCtx)
    check('同一回合内多次结算不重复计轮', turnCtx.ownRound === onceRound, `${onceRound} → ${turnCtx.ownRound}`)
    turnState.turnSerial = (turnState.turnSerial ?? 0) + 1
    applyRoundRules(turnState, turnCtx)
    check('换回合才计一轮', turnCtx.ownRound === onceRound + 1, `${onceRound} → ${turnCtx.ownRound}`)
}

// ── 全套战法同时生效不卡死 ──
{
    const all = [
        '士气剥夺', '招募后勤', '以战养战', '胆量剥夺', '隔山打牛', '潜龙在渊', '淬血',
        '屯粮积草', '破釜沉舟', '空城之计', '严刑峻法', '按兵不动', '反客为主', '哀兵必胜',
        '坚壁清野', '围魏救赵', '以逸待劳', '骄兵之计', '兵贵神速', '火烧连营', '背水一战', '草木皆兵',
        '犒赏三军', '借东风', '甲光向日', '抚恤', '背城借一', '空营', '陷阵', '断粮', '疑兵之计', '趁火打劫', '先声夺人',
        '结营', '夜袭', '军械整备', '号令三军', '烽火', '犒军',
        '水淹七军', '以杀止杀', '瓮中捉鳖', '铁索横江', '兵不厌诈',
        '望梅止渴', '退避三舍', '抛砖引玉', '连环计', '增兵减灶', '釜底抽薪', '李代桃僵',
        '四两拨千斤', '擒贼擒王', '调虎离山', '四面楚歌', '关门捉贼', '暗度陈仓',
    ]
    const result = runRoguelikeBattle({
        seed: 5555,
        deck: createRoguelikeDeck(),
        allyIds: ['sunquan', 'guanyu'],
        coolIds: ['jiaxu', 'zhangfei'],
        tactic: tacticEffects(all),
        frenzyThreshold: 4,
        maxRounds: 20,
    })
    check('全套战法战斗未卡死', result.ok, `steps=${result.steps} rounds=${result.rounds}`)
    check('全套战法打到结算', result.outcome === 'win' || result.outcome === 'lose' || result.outcome === 'timeout',
        result.reason)
    console.log(`       全套战法 outcome=${result.outcome} ownRound=${result.ownRounds}`)
}

// ── 牌堆改造：在界面上指定具体牌与升级形态 ──
{
    const trim = createRun(9600, 1, 'sunquan')
    const target = trim.deck.find(c => c.name === BasicCardName.DODGE)!
    const before = trim.deck.length
    trim.pending = { kind: 'deckRemove', label: '测试', cards: deckRemoveCards(trim) }
    const at = trim.pending.cards.findIndex(c => c.id === target.id)
    const text = resolvePending(trim, at)
    check('删牌可以指定具体牌',
        trim.deck.length === before - 1 && !trim.deck.some(c => c.id === target.id), text)
}
{
    const up = createRun(9601, 1, 'sunquan')
    const slash = up.deck.find(c => c.name === BasicCardName.ATTACK)!
    const before = up.deck.length
    up.pending = { kind: 'deckUpgrade', label: '测试', entries: deckUpgradeEntries(up) }
    const at = up.pending.entries.findIndex(e => e.cardId === slash.id && e.upgrade === '刺杀')
    check('同一张杀在升级列表里有两种形态',
        up.pending.entries.filter(e => e.cardId === slash.id).length === 2)
    const text = resolvePending(up, at)
    check('升级可以指定为刺杀',
        up.deck.length === before && up.deck.some(c => c.name === BasicCardName.ASSASSINATE), text)
}
{
    const grow = createRun(9602, 1, 'sunquan')
    const before = grow.deck.length
    grow.pending = { kind: 'deckAdd', label: '测试', pool: deckAddPool() }
    const at = grow.pending.pool.findIndex(p => p.key === 'fangtian')
    const text = resolvePending(grow, at)
    check('加牌可以指定具体牌',
        grow.deck.length === before + 1
        && grow.deck.some(c => c.name === EquipmentCardName.FANGTIAN_HALBERD), text)
}
{
    // 商店删牌：付钱 → 进入选牌 → 放弃则退款并回到商店
    const shop = createRun(9603, 1, 'sunquan')
    shop.gold = 500
    shop.pending = { kind: 'shop', label: '商店', items: shopStock(shop) }
    const at = shop.pending.items.findIndex(i => i.key === 'remove')
    const text = resolvePending(shop, at)
    check('商店删牌先进入选牌',
        String(shop.pending?.kind) === 'deckRemove' && shop.gold === 500 - PRICES.removeFirst, text)
    clearPending(shop)
    check('放弃改造退回金币并回到商店',
        shop.gold === 500 && shop.pending?.kind === 'shop' && !shop.shopBought.includes('remove'),
        `${shop.gold} bought=${shop.shopBought.join(',')}`)
    const again = buy(shop, 'remove')
    check('放弃删牌后再次购买仍按首单八折',
        again.ok && shop.gold === 500 - PRICES.removeFirst, `${again.text} gold=${shop.gold}`)
    clearPending(shop)
}
{
    // 第三幕首领胜利即通关
    const run = createRun(9604, 1, 'sunquan')
    run.act = 3
    run.actMap = generateActMap(run.seed, 3)
    const boss = run.actMap.layers[15][0]
    run.current = boss.id
    applyBattleResult(run, boss.id, { outcome: 'win', allyHp: [3] })
    check('第三幕首领胜利即通关', run.cleared === true && !run.defeated, run.log.slice(-1))
    check('第三幕首领只结算金币，不再弹奖励选择',
        run.gold === GOLD_BY_NODE.boss && !run.pending && run.skillChoices === null,
        `${run.gold} / ${String(run.pending?.kind)}`)
}

// ── 技能包裹与难度 6 封印 ──
{
    const pkg = createRun(9700, 1, 'sunquan')
    pkg.roster.push('zhangfei')
    pkg.maxSlots = 2
    pkg.generalSkills['zhangfei'] = ['paoxiao']
    pkg.gold = 500
    const text = buy(pkg, 'recruit')
    check('满员时招募进预备席，不顶替上阵武将',
        pkg.bench.length === 1 && pkg.roster.length === 2 && pkg.roster[1] === 'zhangfei', text)
    check('在役武将的技能不会因为招募被抽走',
        pkg.generalSkills['zhangfei']?.[0] === 'paoxiao' && pkg.skillPackage.length === 0)
    const rookie = pkg.bench[0]
    check('主将不能下场', deployFromBench(pkg, rookie, 'sunquan').includes('主将'))
    const open = createRun(9701, 1, 'sunquan')
    open.maxSlots = 2
    open.gold = 500
    const openText = buy(open, 'recruit')
    check('有空位时招募直接上阵', open.roster.length === 2 && open.bench.length === 0, openText)
    const swapped = deployFromBench(pkg, rookie, 'zhangfei')
    check('满员上阵需指定下场武将',
        pkg.roster[1] === rookie && pkg.bench.length === 1 && pkg.bench[0] === 'zhangfei', swapped)
    check('下场武将的技能回到包裹', pkg.generalSkills['zhangfei'] === undefined
        && pkg.skillPackage.includes('paoxiao'), pkg.skillPackage)
    pkg.maxSlots = 3
    const back = deployFromBench(pkg, 'zhangfei')
    check('有空位时直接上阵', pkg.roster.includes('zhangfei') && pkg.bench.length === 0, back)
}

// ── 旧存档迁移：版本新增的字段读盘时补默认值 ──
{
    const legacy: Record<string, unknown> = { ...createRun(9800, 1, 'sunquan') }
    delete legacy.bench
    delete legacy.skillPackage
    delete legacy.maxHpPenalty
    delete legacy.maxHpBonus
    delete legacy.deckTrims
    const map0 = legacy.actMap as { layers: Array<Array<Record<string, unknown>>> }
    for (const layer of map0.layers) {
        for (const node of layer) delete node.col
    }
    const fixed = migrateRun(legacy as never)
    check('旧存档补出预备席', Array.isArray(fixed.bench) && fixed.bench.length === 0, fixed.bench)
    check('旧存档补出技能包裹与体力上限修正',
        Array.isArray(fixed.skillPackage) && fixed.maxHpPenalty === 0 && !!fixed.maxHpBonus)
    check('旧存档的地图节点补出轨道号',
        fixed.actMap.layers.every(l => l.every(n => typeof n.col === 'number' && n.col >= 0 && n.col < TRACKS)))
    check('迁移后的旧存档能继续推进',
        fixed.roster.length === 1 && nextChoices(fixed).length > 0, nextChoices(fixed).map(n => n.id))
}
{
    const seal = createRun(9701, 6, 'sunquan', true)
    seal.generalSkills['sunquan'] = ['zhiheng']
    const boss = seal.actMap.layers[15][0]
    const prev = seal.actMap.layers[14].find(n => nextNodes(seal.actMap, n.id).some(x => x.id === boss.id))
    seal.current = prev!.id
    const res = enterNode(seal, boss.id)
    check('难度 6 首领战前先选封印',
        res.kind === 'resolved' && String(seal.pending?.kind) === 'seal', res.kind)
    const idx = seal.pending?.kind === 'seal'
        ? seal.pending.options.findIndex(o => o.skillId === 'zhiheng')
        : -1
    resolvePending(seal, idx)
    check('封印写入且暂缓开战',
        seal.sealed?.skillId === 'zhiheng' && seal.pendingBattle === boss.id, seal.sealed)
    const spec = battleSpecFor(seal, boss)
    check('被封印的技能不进入战斗', !spec.skills[0].includes('zhiheng'), spec.skills[0])
    check('封印候选来自已携带技能', sealOptions(seal).some(o => o.skillId === 'zhiheng'))
}

{
    // 战法分类：全部战法必须全部有且只有一类，六类都要有样本
    check('战法总数仍是 83 条', TACTICS.length === 83, TACTICS.length)
    check('每条战法都有分类', TACTICS.every(t => !!t.category), TACTICS.filter(t => !t.category).map(t => t.label))
    const catCounts = new Map<string, number>()
    for (const t of TACTICS) catCounts.set(t.category, (catCounts.get(t.category) ?? 0) + 1)
    check('六类战法都有样本',
        TACTIC_CATEGORIES.every(cat => (catCounts.get(cat) ?? 0) > 0),
        [...catCounts.entries()])
    check('战法分类查询按 label 命中',
        tacticCategoryOf('胆量剥夺') === '控制' && tacticCategoryOf('屯田') === '经济')

    // 加权：流派倾向 ×3；残血抬防御 / 续航；缺类优先补
    const baseCtx = { bias: '均衡' as const, tactics: [], teamHpRatio: 1, gold: 200, deckSize: 52, act: 1 }
    const offense = TACTICS.find(t => t.category === '输出')!
    const economy = TACTICS.find(t => t.category === '经济')!
    const neutralOffense = tacticDraftWeight({ ...baseCtx, bias: '控制' }, offense)
    const biasedOffense = tacticDraftWeight({ ...baseCtx, bias: '输出' }, offense)
    check('流派倾向让同类战法权重 ×3', biasedOffense > neutralOffense * 2.9, [neutralOffense, biasedOffense])
    const defense = TACTICS.find(t => t.category === '防御')!
    const lowHpDefense = tacticDraftWeight({ ...baseCtx, teamHpRatio: 0.3 }, defense)
    check('残血时防御战法加权', lowHpDefense > tacticDraftWeight(baseCtx, defense),
        [lowHpDefense, tacticDraftWeight(baseCtx, defense)])
    check('金币少时经济战法加权',
        tacticDraftWeight({ ...baseCtx, gold: 40 }, economy) > tacticDraftWeight(baseCtx, economy))

    // 三选一：确定性、三项不重复、不含已拥有
    const draftRun = createRun(9600, 1, 'sunquan', false, '输出')
    draftRun.tactics.push(TACTICS[0].label)
    const choices = ensureTacticChoices(draftRun)
    check('战法三选一给出三项', choices.length === 3, choices)
    check('战法三选一不重复', new Set(choices).size === 3, choices)
    check('战法三选一不含已拥有', choices.every(c => !draftRun.tactics.includes(c)), choices)
    const draftAgain = createRun(9600, 1, 'sunquan', false, '输出')
    draftAgain.tactics.push(TACTICS[0].label)
    check('加权抽取可复现',
        JSON.stringify(ensureTacticChoices(draftAgain)) === JSON.stringify(choices), [choices, ensureTacticChoices(draftAgain)])
}
{
    // 敌方战法对称钩子：新补的 6 条必须落到真实字段
    const mods = enemyModsOf(['破釜沉舟', '困兽犹斗', '轻兵疾进', '擒贼擒王', '空城之计', '坚壁清野'])
    check('敌方残血增伤', mods.lastStandDamage === 1 && mods.lowHpDamage === 1, mods)
    check('敌方少牌增伤', mods.lowHandDamage === 1, mods)
    check('敌方集火高上限目标', mods.highMaxHpDamage === 1, mods)
    check('敌方空手 / 防具减伤', mods.emptyHandGuard === 1 && mods.armorGuard === 1, mods)
    check('敌方战法池 77 条（与玩家池共用，仅排除经济类）', Object.keys(ENEMY_TACTICS).length === 77, Object.keys(ENEMY_TACTICS).length)
    check('7 条战斗类新战法进入敌方池',
        ['卧薪尝胆', '及时雨', '雷鸣', '策定天下', '雷震', '偏转甲', '技艺']
            .every(l => l in ENEMY_TACTICS))
    check('守财奴 / 会员 / 忍辱负重不进入敌方池',
        !('守财奴' in ENEMY_TACTICS) && !('会员' in ENEMY_TACTICS) && !('忍辱负重' in ENEMY_TACTICS))
    check('敌方战法都在战法总表里', Object.keys(ENEMY_TACTICS).every(k => TACTICS.some(t => t.label === k)))
}
{
    // 目标提示注册表：阵营过滤、目标层能读、dispose 后清空
    clearAiObjectiveProviders()
    const dispose = registerAiObjectiveProvider((_s, faction) => faction === Faction.WARM
        ? { faction, aim: 'focus', targetIndex: 1, priority: 140, reason: '测试生擒目标' }
        : null)
    const hint = aiObjectiveHint({} as never, Faction.WARM)
    check('提示只对注册阵营生效', aiObjectiveHint({} as never, Faction.COOL) === null && !!hint)
    const plan = detectObjective({
        focusIndex: 0,
        allies: [],
        enemies: [{ index: 1, g: { alive: true } as never }],
        plans: [],
        killWindow: false,
        commanderKill: false,
        hints: hint ? [hint] : undefined,
    })
    check('目标层采纳模式提示', plan?.targetIndex === 1 && plan.priority === 140, plan)
    dispose()
    check('dispose 后提示不再生效', aiObjectiveHint({} as never, Faction.WARM) === null)
}

finishChecks('爬塔模式原型自对弈')
