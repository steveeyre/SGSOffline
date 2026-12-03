/**
 * 李典 / 界李典 的忘隙分歧 + 池归属检查。
 *
 * 平衡池、平衡扩展池改用本体李典（忘隙：与其各摸一张牌）；界李典仍在乱斗池，
 * 忘隙是「摸两张牌，交给其一张」，两者技能 id 分别为 lidian_wangxi / lidian_jie_wangxi。
 * 恂恂两个版本相同，共用 lidian_xunxun。
 *
 *   node scripts/run-engine-checks.mjs checks/engine/_checks-lidian.ts
 */
import { BasicCardName, CardSuit, ResponseType } from 'sgsoffline-shared'
import { handleRespond } from '../../src/engine/game-actions'
import { dealDamage } from '../../src/engine/game-actions/damage'
import {
    BALANCE_EXT_POOL_IDS, BALANCE_POOL_IDS, BRAWL_POOL_IDS, getGeneralById,
} from '../../src/engine/generals'
import { generalHasSkill } from '../../src/engine/skill-state'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'

console.log('[李典 / 界李典]')

const deckOf = (prefix: string) => Array.from({ length: 30 }, (_, i) =>
    card(`${prefix}${i}`, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))

// ── ① 定义与池归属
{
    const def = getGeneralById('lidian')!
    const jieDef = getGeneralById('lidian_jie')!
    check('李典 3 体力 / 魏 / 男',
        def.maxHp === 3 && def.kingdom === 'wei' && def.gender === 'male',
        `${def.maxHp}/${def.kingdom}`)
    check('李典技能 = 恂恂 + 忘隙（本体版）',
        def.skills.map((s) => s.id).join(',') === 'lidian_xunxun,lidian_wangxi',
        def.skills.map((s) => s.id))
    check('界李典的忘隙改挂 lidian_jie_wangxi',
        jieDef.skills.map((s) => s.id).join(',') === 'lidian_xunxun,lidian_jie_wangxi',
        jieDef.skills.map((s) => s.id))
    check('恂恂文本一致（两个版本共用同一技能）',
        def.skills[0].description === jieDef.skills[0].description,
        def.skills[0].description)
    check('平衡池 / 平衡扩展池用本体李典',
        BALANCE_POOL_IDS.includes('lidian') && !BALANCE_POOL_IDS.includes('lidian_jie')
        && BALANCE_EXT_POOL_IDS.includes('lidian') && !BALANCE_EXT_POOL_IDS.includes('lidian_jie'),
        { balance: BALANCE_POOL_IDS.includes('lidian'), ext: BALANCE_EXT_POOL_IDS.includes('lidian') })
    check('界张辽在乱斗池', BRAWL_POOL_IDS.includes('zhangliao_jie'),
        BRAWL_POOL_IDS.includes('zhangliao_jie'))
}

// ── ② 忘隙（李典）：与其各摸一张牌
{
    const s: any = build(['lidian', 'liubei', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 701)
    const ld = s.generals[3]
    const foe = s.generals[0]
    s.deck = deckOf('ld')
    s.pendingResponseQueue = []
    ld.hand = [card('ld1', BasicCardName.DODGE, CardSuit.HEART, 3)]
    foe.hand = [card('fk1', BasicCardName.DODGE, CardSuit.SPADE, 4)]
    const ldBefore = ld.hand.length
    const foeBefore = foe.hand.length
    dealDamage(s, ld, foe, 1)
    check('李典造成伤害后询问【忘隙】（lidian_wangxi）',
        !!findPending(s, 'lidian_wangxi'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('李典【忘隙】：双方各摸一张',
        ld.hand.length === ldBefore + 1 && foe.hand.length === foeBefore + 1,
        `${ld.hand.length}/${foe.hand.length}`)
    check('李典【忘隙】没有交牌询问', !s.pendingResponseQueue.some((p: any) =>
        p.type === ResponseType.SKILL_GIVE_CARDS), queue(s))
}

// ── ③ 忘隙（界李典）：摸两张并交给其一张
{
    const s: any = build(['lidian_jie', 'liubei', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 702)
    const ld = s.generals[3]
    const foe = s.generals[0]
    s.deck = deckOf('lj')
    s.pendingResponseQueue = []
    ld.hand = [card('lj1', BasicCardName.DODGE, CardSuit.HEART, 3)]
    foe.hand = []
    dealDamage(s, ld, foe, 1)
    check('界李典造成伤害后询问【忘隙】（lidian_jie_wangxi）',
        !!findPending(s, 'lidian_jie_wangxi'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('界李典【忘隙】：先摸两张',
        ld.hand.length === 3, ld.hand.length)
    const give = s.pendingResponseQueue.find((p: any) =>
        p.type === ResponseType.SKILL_GIVE_CARDS && p.context?.skillId === 'lidian_jie_wangxi')
    check('界李典【忘隙】：排上「交给其一张」（count 1）',
        !!give && give.context?.count === 1 && give.context?.toIndex === 0, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: [ld.hand[0].id] } as any)
    check('界李典【忘隙】：交给对方一张',
        foe.hand.length === 1 && ld.hand.length === 2,
        `${ld.hand.length}/${foe.hand.length}`)
}

// ── ④ 两个版本都持有恂恂（观星式四选二）
{
    const s: any = build(['lidian', 'liubei', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 703)
    check('李典持有恂恂', generalHasSkill(s.generals[3], 'lidian_xunxun'), null)
    check('界李典持有恂恂（共用同一技能 id）',
        generalHasSkill(build(['lidian_jie', 'liubei', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 704).generals[3],
            'lidian_xunxun'), null)
}

finishChecks('李典 / 界李典检查')
