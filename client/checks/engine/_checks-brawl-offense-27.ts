/**
 * 第四十九批：刘永（诛佞/封乡）、张星彩（甚贤/枪舞）、李肃（利熏/馈珠）的攻略口径与 AI 内化。
 */
import { BasicCardName, CardSuit, Faction, TurnPhase } from 'sgsoffline-shared'
import { pickSkillOption } from '../../src/engine/ai-skill-option'
import { aiPlayOne } from '../../src/engine/local-ai-play'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks } from '../harness'

console.log('[第四十九批：刘永 / 张星彩 / 李肃]')

function prep(aiIds: string[], enemyIds: string[], seed: number) {
    const s = build(enemyIds, aiIds, seed)
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = seed
    s.roundSerial = 1
    s.pendingResponseQueue = []
    s.discard = []
    s.deck = []
    s.log = []
    s.attackUsedThisTurn = 0
    s.slashUsedThisTurn = 0
    for (const g of s.generals) {
        g.hp = g.maxHp; g.hand = []; g.erCards = []; g.equip = {} as any; g.judgeZone = []
        g.chained = false; g.usedLimitedSkills = []; g.acquiredSkills = []
        g.generalPile = []
    }
    return s
}

const logText = (s: any) => s.log.map((l: any) => String(l?.text ?? l)).join('\n')

// ── 刘永·诛佞：给牌挂隙交给队友做封乡锚点，不给敌人；只有防御牌时不硬交 ──
{
    const s = prep(['liuyong', 'sunquan', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99901)
    s.generals[0].hand = [
        card('ly-peach', BasicCardName.PEACH, CardSuit.HEART, 2),
        card('ly-dodge', BasicCardName.DODGE, CardSuit.DIAMOND, 3),
        card('ly-wine', BasicCardName.WINE, CardSuit.SPADE, 9),
    ]
    s.generals[1].hand = [card('ly-ally', BasicCardName.ATTACK, CardSuit.SPADE, 5)]
    aiPlayOne(s, AI_PLAYER_ID)
    check('诛佞报价 AI：把“隙”牌交给队友而不是敌方，且不交桃/闪',
        s.generals[1].hand.some((c: any) => c.liuyongXi)
        && !s.generals[3].hand.some((c: any) => c.liuyongXi)
        && s.generals[0].hand.some((c: any) => c.id === 'ly-peach')
        && s.generals[0].hand.some((c: any) => c.id === 'ly-dodge')
        && logText(s).includes('诛佞'),
        s.generals.map((g: any) => g.hand.map((c: any) => `${c.id}:${c.liuyongXi ? '隙' : ''}`)))

    const s2 = prep(['liuyong', 'sunquan', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99902)
    s2.generals[0].hand = [
        card('ly-only-peach', BasicCardName.PEACH, CardSuit.HEART, 2),
        card('ly-only-dodge', BasicCardName.DODGE, CardSuit.DIAMOND, 3),
    ]
    aiPlayOne(s2, AI_PLAYER_ID)
    check('诛佞报价 AI：手里只有桃/闪时不为发动技能硬交防御牌',
        !logText(s2).includes('诛佞') && s2.generals[0].hand.length === 2,
        { log: logText(s2), hand: s2.generals[0].hand.map((c: any) => c.id) })
}

// ── 张星彩·枪舞：手里没有能受益的【杀】时不白交牌 ──
{
    const s = prep(['zhangxingcai', 'sunquan', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99911)
    s.generals[0].hand = [
        card('zx-peach', BasicCardName.PEACH, CardSuit.HEART, 2),
        card('zx-dodge', BasicCardName.DODGE, CardSuit.DIAMOND, 3),
    ]
    aiPlayOne(s, AI_PLAYER_ID)
    check('枪舞报价 AI：手里没有【杀】时不为枪舞硬交桃/闪',
        !logText(s).includes('枪舞') && s.generals[0].hand.length === 2,
        { log: logText(s), hand: s.generals[0].hand.map((c: any) => c.id) })
}

// ── 李肃·馈珠：优先移珠泄压，只有能补刀残血敌人时才选伤害 ──
{
    const s = prep(['lisu', 'sunquan', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99921)
    s.generals[3].hp = 3
    const opts = [
        { action: 'pearl', label: '移去1个“珠”' },
        { action: 'damage', label: '造成1点伤害' },
    ]
    const pickNormal = pickSkillOption(s, s.generals[0] as any, AI_PLAYER_ID,
        'lisu_kuizhu_option', opts, { lisu_kuizhu_option_victims: [3] })
    check('馈珠选项 AI：敌人非残血时优先移去1个“珠”泄压，而不是贪1点伤害',
        pickNormal === 'pearl', pickNormal)

    s.generals[3].hp = 1
    const pickLethal = pickSkillOption(s, s.generals[0] as any, AI_PLAYER_ID,
        'lisu_kuizhu_option', opts, { lisu_kuizhu_option_victims: [3] })
    check('馈珠选项 AI：攻击范围内有1血敌人时选伤害补刀',
        pickLethal === 'damage', pickLethal)
}

finishChecks('第四十九批')