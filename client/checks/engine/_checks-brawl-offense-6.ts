/**
 * 乱斗池非族系第二十九批·菜刀/多刀主题（神刘备 / 刘焉 / 吕玲绮）
 * 攻略规则见 docs/handbook/annotations/groups/{liubei_shen,liuyan,lvlingqi}.json。
 */
import { BasicCardName, CardCategory, CardSuit, EquipSlot, EquipmentCardName, Faction, TrickCardName, TurnPhase } from 'sgsoffline-shared'
import { respondSkillActivateConfirm } from '../../src/engine/ai-respond-branches'
import { aiPlayOne } from '../../src/engine/local-ai-play'
import { runEndPhaseSkills } from '../../src/engine/turn-end-phase'
import { maybeLvlingqiGuowuActionStart } from '../../src/engine/game-actions/brawl-passive-new-skills'
import { handTendencyOf } from '../../src/engine/hand-tendency'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks } from '../harness'

console.log('[乱斗池非族系第二十九批·菜刀/多刀主题（神刘备/刘焉/吕玲绮）]')

function prep(aiIds: string[], enemyIds: string[], seed: number) {
    const s = build(enemyIds, aiIds, seed)
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = seed
    s.roundSerial = 1
    s.pendingResponseQueue = []
    s.discard = []
    s.log = []
    s.attackUsedThisTurn = 0
    s.slashUsedThisTurn = 0
    for (const g of s.generals) {
        g.hp = g.maxHp; g.hand = []; g.erCards = []; g.judgeZone = []
        g.chained = false; g.awakened = false; g.acquiredSkills = []
        g.longnuFirePhase = false; g.longnuThunderPhase = false; g.longnuYang = true
        g.limuUsedPhase = false; g.liuyanTongjueCount = 0; g.liuyanTongjuePhaseKey = undefined
        g.liuyanTongjueLocked = []; g.liuyanTongjueLockTurn = undefined
        g.lvlingqiGuowuExtraTargets = 0; g.infiniteRangePhase = false
    }
    return s
}

// ── 神刘备·龙怒阳：红牌视为无距离火杀，远位敌人也能出牌 ──
{
    const s = prep(['liubei_shen', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9701)
    const lb = s.generals[0]
    s.generals[4].alive = false
    s.generals[5].alive = false
    lb.longnuYang = false
    lb.longnuFirePhase = true
    lb.hand = [card('lb-red', BasicCardName.ATTACK, CardSuit.HEART, 2)] as any
    const played = aiPlayOne(s, AI_PLAYER_ID)
    const pending = s.pendingResponseQueue[0] as any
    check('龙怒（阳）AI：红手牌无距离火杀可打到攻击范围外的远位敌人',
        played === true && pending?.targetGeneralIndex === 3 && !lb.hand.some(c => c.id === 'lb-red'),
        { played, pending: pending?.targetGeneralIndex, hand: lb.hand.map(c => c.id) })
}

// ── 神刘备·结营④：优先横置队友，避开藤甲队友 ──
{
    const s = prep(['liubei_shen', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9702)
    const lb = s.generals[0]
    lb.chained = true
    s.deck = Array.from({ length: 8 }, (_, k) => card('lb-jy' + k, BasicCardName.ATTACK, CardSuit.HEART, (k % 13) + 1)) as any
    runEndPhaseSkills(s, lb)
    check('结营 AI：场上存在未横置的队友时，结束阶段优先横置队友而不是敌人',
        s.generals[1].chained === true && s.generals[3].chained === false,
        { ally: s.generals[1].chained, enemy: s.generals[3].chained })
}
{
    const s = prep(['liubei_shen', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9703)
    const lb = s.generals[0]
    lb.chained = true
    s.generals[1].equip = {
        ...s.generals[1].equip,
        armor: card('lb-vine', EquipmentCardName.VINE, CardSuit.SPADE, 2, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR }),
    } as any
    s.deck = Array.from({ length: 8 }, (_, k) => card('lb-jy2-' + k, BasicCardName.ATTACK, CardSuit.HEART, (k % 13) + 1)) as any
    runEndPhaseSkills(s, lb)
    check('结营 AI：队友里既有普通队友又有藤甲队友时，避免优先横置藤甲队友',
        s.generals[2].chained === true && s.generals[1].chained === false,
        { vineAlly: s.generals[1].chained, normalAlly: s.generals[2].chained })
}

// ── 刘焉·通绝：不给敌方群势力角色送牌 ──
{
    const s = prep(['liuyan', 'sunquan', 'caocao'], ['lvbu', 'zhenji', 'guojia'], 9704)
    const ly = s.generals[0]
    ly.hand = [card('ly-give', BasicCardName.ATTACK, CardSuit.SPADE, 4)] as any
    const played = aiPlayOne(s, AI_PLAYER_ID)
    check('通绝 AI：没有群势力队友时，不会把牌交给敌方群势力角色并锁住自己',
        !played || s.generals[3].hand.length === 0,
        { played, enemyHand: s.generals[3].hand.length, locked: (ly as any).liuyanTongjueLocked })
}

// ── 刘焉·图射：先用掉最后一张基本牌，后续非装备牌才能稳定摸牌 ──
{
    const s = prep(['liuyan', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9705)
    const ly = s.generals[0]
    ly.hand = [
        card('ly-slash', BasicCardName.ATTACK, CardSuit.SPADE, 6),
        card('ly-wz', TrickCardName.DRAW_TWO, CardSuit.HEART, 7),
    ] as any
    const played = aiPlayOne(s, AI_PLAYER_ID)
    const remains = ly.hand.map(c => c.id).sort().join(',')
    check('图射 AI：手里只剩最后一张基本牌时，优先出掉基本牌再打锦囊以触发图射',
        played === true && remains === 'ly-wz',
        { played, remains })
}
{
    const s = prep(['liuyan', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9706)
    const ly = s.generals[0]
    const payload: any = {}
    respondSkillActivateConfirm(s, ly.playerId, { skillId: 'liuyan_tuyi', liuyan_tuyi_count: 2 } as any, 0, payload)
    check('图射 AI：没有基本牌触发摸牌确认窗口时必发动', payload.action === 'confirm', payload)
    const tendency = handTendencyOf(ly)
    check('刘焉留牌倾向：♦牌（立牧素材）与非装备锦囊比普通牌更值得留',
        tendency.diamond > 1 && tendency.other > 1,
        { diamond: tendency.diamond, other: tendency.other })
}

// ── 吕玲绮·帼武：AI 必确认展示手牌，按类别数获得效果 ──
{
    const s = prep(['lvlingqi', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9707)
    const ll = s.generals[0]
    ll.hand = [
        card('ll-slash', BasicCardName.ATTACK, CardSuit.SPADE, 5),
        card('ll-dodge', BasicCardName.DODGE, CardSuit.DIAMOND, 6),
        card('ll-equip', EquipmentCardName.ZHUQUE_FAN, CardSuit.HEART, 1, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON }),
    ] as any
    s.discard = [card('ll-discard-slash', BasicCardName.ATTACK, CardSuit.CLUB, 8)] as any
    maybeLvlingqiGuowuActionStart(s, ll)
    const p = findPending(s, 'lvlingqi_guowu')
    const payload: any = {}
    if (p) respondSkillActivateConfirm(s, ll.playerId, p.context as any, 0, payload)
    check('帼武 AI：出牌阶段开始展示手牌确认窗口必发动', !!p && payload.action === 'confirm',
        { pending: !!p, payload })
}
{
    const s = prep(['lvlingqi', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9708)
    const ll = s.generals[0]
    ll.hp = 2
    ll.hand = [card('ll-draw', BasicCardName.ATTACK, CardSuit.SPADE, 3)] as any
    s.deck = Array.from({ length: 8 }, (_, k) => card('ll-dk' + k, BasicCardName.ATTACK, CardSuit.HEART, (k % 13) + 1)) as any
    runEndPhaseSkills(s, ll)
    check('妆戎：回合结束时手牌为 1 触发觉醒，体力回满并摸至上限且获得神威/无双',
        ll.awakened === true && ll.maxHp === 3 && ll.hp === 3 && ll.hand.length === 3
            && ll.acquiredSkills.includes('lvlingqi_shenwei') && ll.acquiredSkills.includes('lvlingqi_wushuang'),
        { awakened: ll.awakened, hp: ll.hp, maxHp: ll.maxHp, hand: ll.hand.length, skills: ll.acquiredSkills })
}

finishChecks('乱斗池非族系第二十九批·菜刀/多刀主题（神刘备/刘焉/吕玲绮）')