/**
 * AI 策略增强 B：技能确认/发动判断里按场面取值的补强断言。
 *
 * 对照来源：client/src/engine/ai-respond/skill-activate-confirm.ts
 * 本批只修归属文件中四处固定取值：擎北花色、志继回血/摸牌、奋激敌我、曲终范围内有敌。
 * 全部固定种子/固定手牌，不依赖随机。
 */
import { CardSuit } from 'sgsoffline-shared'
import { respondSkillActivateConfirm } from '../../src/engine/ai-respond-branches'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks } from '../harness'

const AI_IDS = ['caocao', 'guojia', 'machao']
const HUMAN_IDS = ['liubei', 'zhangfei', 'zhenji']

function freshMatch(): ReturnType<typeof build> {
    const s = build(HUMAN_IDS, AI_IDS, 1731)
    for (const g of s.generals) g.hand = []
    return s
}

describeSection('擎北（陈式）：按花色牌型价值封花色')
{
    // 手里有方块：方块价值最高（闪/无懈多、回合内难用），优先封方块
    const allDiamond = freshMatch()
    allDiamond.generals[0].hand = [
        card('qb1', 'slash', CardSuit.DIAMOND, 3),
        card('qb2', 'slash', CardSuit.DIAMOND, 7),
        card('qb3', 'dodge', CardSuit.DIAMOND, 9),
    ]
    const pAllDiamond: any = {}
    respondSkillActivateConfirm(allDiamond, AI_PLAYER_ID,
        { skillId: 'chenshi_qingbei_suit' } as any, 0, pAllDiamond)
    check('擎北：有方块可选时优先封方块', pAllDiamond.action === CardSuit.DIAMOND, pAllDiamond.action)

    // 手里黑/梅/红各一张、没有方块：红桃次之，优先于黑桃/梅花
    const noDiamond = freshMatch()
    noDiamond.generals[0].hand = [
        card('qb4', 'slash', CardSuit.SPADE, 5),
        card('qb5', 'slash', CardSuit.CLUB, 6),
        card('qb6', 'peach', CardSuit.HEART, 8),
    ]
    const pNoDiamond: any = {}
    respondSkillActivateConfirm(noDiamond, AI_PLAYER_ID,
        { skillId: 'chenshi_qingbei_suit' } as any, 0, pNoDiamond)
    check('擎北：无方块时红桃优先于黑桃/梅花', pNoDiamond.action === CardSuit.HEART, pNoDiamond.action)

    // 梅花张数最多（两张）但有方块在场：方块价值优先，仍不封梅花
    const clubMost = freshMatch()
    clubMost.generals[0].hand = [
        card('qb7', 'slash', CardSuit.CLUB, 4),
        card('qb8', 'slash', CardSuit.CLUB, 6),
        card('qb9', 'slash', CardSuit.SPADE, 5),
        card('qb10', 'peach', CardSuit.HEART, 8),
        card('qb11', 'dodge', CardSuit.DIAMOND, 10),
    ]
    const pClubMost: any = {}
    respondSkillActivateConfirm(clubMost, AI_PLAYER_ID,
        { skillId: 'chenshi_qingbei_suit' } as any, 0, pClubMost)
    check('擎北：方块仍优先于梅花最多的花色', pClubMost.action === CardSuit.DIAMOND, pClubMost.action)
}

describeSection('志继（姜维）：受伤回血、满血摸牌')
{
    const wounded = freshMatch()
    wounded.generals[0].hp = 1
    wounded.generals[0].maxHp = 4
    const pWounded: any = {}
    respondSkillActivateConfirm(wounded, AI_PLAYER_ID,
        { skillId: 'jiangwei_zhiji_choice' } as any, 0, pWounded)
    check('志继：已受伤时选回复1点体力', pWounded.action === 'heal', pWounded.action)

    const full = freshMatch()
    full.generals[0].hp = 4
    full.generals[0].maxHp = 4
    const pFull: any = {}
    respondSkillActivateConfirm(full, AI_PLAYER_ID,
        { skillId: 'jiangwei_zhiji_choice' } as any, 0, pFull)
    check('志继：满血时改摸两张牌', pFull.action === 'draw', pFull.action)
}

describeSection('奋激（周泰）：只给队友补牌，不给敌人白送')
{
    // 受害者是队友（1 号位同为冷方）：掉1血换其摸两张，可发动
    const allyVictim = freshMatch()
    allyVictim.generals[0].hp = 3
    allyVictim.generals[1].alive = true
    const pAlly: any = {}
    respondSkillActivateConfirm(allyVictim, AI_PLAYER_ID,
        { skillId: 'zhoutai_fenji', zhoutai_fenji_victimIndex: 1 } as any, 0, pAlly)
    check('奋激：受害者是队友时发动', pAlly.action === 'confirm', pAlly.action)

    // 受害者是敌人（3 号位为暖方）：掉自己的血给敌人补两张，放弃
    const foeVictim = freshMatch()
    foeVictim.generals[0].hp = 3
    foeVictim.generals[3].alive = true
    const pFoe: any = {}
    respondSkillActivateConfirm(foeVictim, AI_PLAYER_ID,
        { skillId: 'zhoutai_fenji', zhoutai_fenji_victimIndex: 3 } as any, 0, pFoe)
    check('奋激：受害者是敌人时放弃', pFoe.action === 'decline', pFoe.action)
}

describeSection('曲终（界蔡文姬）：攻击范围内有敌人才把弃牌当杀')
{
    // 范围内有敌人（3 号位暖方）：取第一张弃置牌当杀
    const withFoe = freshMatch()
    const pWithFoe: any = {}
    respondSkillActivateConfirm(withFoe, AI_PLAYER_ID,
        { skillId: 'caiwenji_jie_qvzhong',
            options: [{ action: 'use:qv1' }],
            caiwenji_jie_qvzhong_targets: [3] } as any, 0, pWithFoe)
    check('曲终：范围内有敌人时发动并取第一张牌', pWithFoe.action === 'use:qv1', pWithFoe.action)

    // 范围内只有队友（1 号位冷方）：不把弃牌当杀打向队友
    const onlyAlly = freshMatch()
    const pOnlyAlly: any = {}
    respondSkillActivateConfirm(onlyAlly, AI_PLAYER_ID,
        { skillId: 'caiwenji_jie_qvzhong',
            options: [{ action: 'use:qv1' }],
            caiwenji_jie_qvzhong_targets: [1] } as any, 0, pOnlyAlly)
    check('曲终：范围内只有队友时放弃', pOnlyAlly.action === 'decline', pOnlyAlly.action)
}

finishChecks('AI 策略增强 B')

function describeSection(title: string): void {
    console.log(`\n[${title}]`)
}
