/**
 * 卞玥（庇族 / 无胁）。
 *
 * 覆盖：定义与池成员；庇族令所有同手牌数角色各摸一张、目标集合重复则本回合失效并回复1点体力、
 * 失效后不能再发动；无胁交换手牌并把换来的伤害牌置入牌堆底。
 */
import { BasicCardName, CardCategory, CardSuit, TrickCardName, TrickType } from 'sgsoffline-shared'
import { handleRespond, handleUseSkill } from '../../src/engine/game-actions'
import { BRAWL_POOL_IDS, getGeneralById } from '../../src/engine/generals'
import { maybeBianyueWuxieEnd } from '../../src/engine/game-actions/bianyue-skills'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'

const dodge = (id: string, suit: CardSuit = CardSuit.CLUB, value = 2) =>
    card(id, BasicCardName.DODGE, suit, value)
const slash = (id: string, suit: CardSuit = CardSuit.SPADE, value = 9) =>
    card(id, BasicCardName.ATTACK, suit, value)
const peach = (id: string) => card(id, BasicCardName.PEACH, CardSuit.HEART, 3)

// ── ①：定义与池成员 ────────────────────────────────────────
{
    const def = getGeneralById('bianyue')!
    check('卞玥：体力上限3、势力魏、女性', def?.maxHp === 3 && def?.kingdom === 'wei' && def?.gender === 'female',
        `${def?.maxHp}/${def?.kingdom}/${def?.gender}`)
    check('卞玥：两个技能', def?.skills.map(s => s.id).join(',') === 'bianyue_bizu,bianyue_wuxie',
        def?.skills.map(s => s.id))
    check('卞玥在乱斗池', BRAWL_POOL_IDS.includes('bianyue'))
}

// ── ②：庇族（同手牌数角色各摸一张）──────────────────────────
{
    const s = build(['bianyue', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 6101)
    const by = s.generals[3]
    s.activeGeneralIndex = 3
    s.turnSerial = 3
    s.deck = Array.from({ length: 8 }, (_, i) => dodge(`bz-d${i}`, CardSuit.HEART, (i % 9) + 1))
    by.hand = [dodge('by1'), dodge('by2')]
    s.generals[0].hand = [dodge('cc1'), dodge('cc2')]   // 2 张，与卞玥相同
    s.generals[1].hand = [dodge('gj1')]                  // 1 张，不同
    const use = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'bianyue_bizu' } as any)
    check('庇族：可以发动', !use, use)
    check('庇族：同手牌数的角色各摸一张',
        by.hand.length === 3 && s.generals[0].hand.length === 3, `${by.hand.length}/${s.generals[0].hand.length}`)
    check('庇族：手牌数不同的角色不摸', s.generals[1].hand.length === 1, s.generals[1].hand.length)
    // 第二次：目标集合仍为 {卞玥, 曹操} → 本回合失效并回复1点体力
    by.hp = 2
    const use2 = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'bianyue_bizu' } as any)
    check('庇族：目标集合重复时仍结算摸牌', !use2 && by.hand.length === 4, use2 ?? by.hand.length)
    check('庇族：目标集合重复 → 本回合失效', by.biyueDisabledTurn === 3, by.biyueDisabledTurn)
    check('庇族：目标集合重复 → 回复1点体力', by.hp === 3, by.hp)
    const use3 = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'bianyue_bizu' } as any)
    check('庇族：失效后本回合不能再发动', !!use3 && 'error' in use3, use3)
}

// ── ③：无胁（交换手牌，伤害牌压牌堆底）────────────────────
{
    const s = build(['bianyue', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 6102)
    const by = s.generals[3]
    s.turnSerial = 5
    s.deck = [dodge('wx-deck1', CardSuit.CLUB, 4)]
    by.hand = [slash('wx-by-slash'), peach('wx-by-peach')]
    s.generals[0].hand = [
        dodge('wx-cc-dodge', CardSuit.HEART, 6),
        slash('wx-cc-slash', CardSuit.SPADE, 7),
        card('wx-cc-trick', TrickCardName.DRAW_TWO, CardSuit.DIAMOND, 8, CardCategory.TRICK, { trickType: TrickType.INSTANT }),
    ]
    const fired = maybeBianyueWuxieEnd(s, by)
    check('无胁：回合结束时询问', fired && !!findPending(s, 'bianyue_wuxie'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [0] } as any)
    check('无胁：交换后的手牌归卞玥', by.hand.some(c => c.id === 'wx-cc-dodge')
        && by.hand.some(c => c.id === 'wx-cc-trick'), by.hand.map(c => c.id))
    check('无胁：换来的伤害牌被压到牌堆底', !by.hand.some(c => c.id === 'wx-cc-slash')
        && s.deck[s.deck.length - 1]?.id === 'wx-cc-slash', s.deck.map(c => c.id))
    check('无胁：原手牌归对方', s.generals[0].hand.some(c => c.id === 'wx-by-slash')
        && s.generals[0].hand.some(c => c.id === 'wx-by-peach'), s.generals[0].hand.map(c => c.id))
}

finishChecks('卞玥')
