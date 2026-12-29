/**
 * 第六十四批：用户拍板的四处规则/AI 修补——
 * 辛宪英才鉴（对方不猜、主方顺序循环猜至中）、陈登周旋任意分配、李丰屯储防御牌溢出存粮、闪孙坚平讨多目标生效。
 */
import {
    BasicCardName, CardCategory, CardSuit, Faction, TurnPhase,
} from 'sgsoffline-shared'
import { handleRespond, handleUseCard, handleUseSkill } from '../../src/engine/game-actions'
import { slashMaxTargets } from '../../src/engine/game-actions/card-play'
import { respondSkillActivateConfirm, respondSkillPickCard } from '../../src/engine/ai-respond-branches'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks } from '../harness'

console.log('[第六十四批：才鉴 / 周旋分配 / 屯储溢出 / 平讨多目标]')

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
    for (const g of s.generals) {
        g.hp = g.maxHp; g.hand = []; g.erCards = []; g.equip = {} as any; g.judgeZone = []
        g.chained = false; g.usedLimitedSkills = []; g.acquiredSkills = []
        g.generalPile = []; g.skillsUsedThisTurn = []; g.cardsUsedTurnCount = 0
    }
    return s
}

// ── 辛宪英·才鉴：对方不参与猜；主方按选项顺序循环猜至中；隐藏牌牌名必须在候选里 ──
{
    const s = prep(['xinxianying', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99990)
    s.generals[0].hand = [card('cj-own', BasicCardName.PEACH, CardSuit.HEART, 3)]
    s.generals[3].hand = [card('cj-target', BasicCardName.DODGE, CardSuit.HEART, 6)]
    s.deck = [card('cj-d1', BasicCardName.PEACH, CardSuit.CLUB, 4), card('cj-d2', BasicCardName.PEACH, CardSuit.DIAMOND, 5)]
    s.generals[3].hand[0].value = 2
    handleUseSkill(s, AI_PLAYER_ID, { skillId: 'xinxianying_caijian', targetIndices: [3] } as any)
    handleRespond(s, AI_PLAYER_ID, { cardIds: ['cj-own'] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['cj-target'] } as any)
    const guess = findPending(s, 'xinxianying_caijian_owner_guess')
    const gOpts = ((guess?.context as any)?.options as any[] | undefined)?.map(o => o.action) ?? []
    check('才鉴：扣置后只弹出主方猜牌窗口，不再让目标参与猜牌',
        !!guess && !findPending(s, 'xinxianying_caijian_target_guess'), `guess=${!!guess} opts=${gOpts.length}`)
    check('才鉴：候选牌名包含对方扣置的隐藏牌（即使该牌已离手不在场上）',
        gOpts.includes(String(BasicCardName.DODGE)), gOpts)
    const wrong = gOpts.find(a => a !== String(BasicCardName.DODGE)) ?? ''
    handleRespond(s, AI_PLAYER_ID, { action: wrong } as any)
    const again = findPending(s, 'xinxianying_caijian_owner_guess')
    check('才鉴：猜错后继续向主方循环提问（对方仍不参与）',
        !!again && !findPending(s, 'xinxianying_caijian_target_guess'), `again=${!!again}`)
    handleRespond(s, AI_PLAYER_ID, { action: String(BasicCardName.DODGE) } as any)
    check('才鉴：主方猜中后获得双方扣置牌并摸两张，临时区清空',
        s.generals[0].hand.some((c: any) => c.id === 'cj-own')
        && s.generals[0].hand.some((c: any) => c.id === 'cj-target')
        && s.generals[0].hand.length === 4
        && !findPending(s, 'xinxianying_caijian_owner_guess'),
        `hand=${s.generals[0].hand.map((c: any) => c.id)}`)

    const pAi: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'xinxianying_caijian_owner_guess', xinxianying_caijian_try: 1,
        options: [{ action: '杀', label: '猜：杀' }, { action: '闪', label: '猜：闪' }],
    } as any, 0, pAi)
    check('才鉴 AI：按候选顺序循环索引猜牌，保证最终猜中', pAi.action === '闪', pAi)
}

// ── 陈登·周旋：触发后弹出逐张分配窗口，AI 优先自己（未满上限）/缺牌队友 ──
{
    const s = prep(['chendeng', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99991)
    s.generals[0].hp = 3
    const p1: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'chendeng_zhouxuan_distribute', chendeng_zhouxuan_ownerIndex: 0,
        options: [
            { action: 'to_0', label: '给自己' }, { action: 'to_1', label: '给队友' }, { action: 'to_3', label: '给敌人' },
        ],
    } as any, 0, p1)
    check('周旋分配 AI：自己手牌未到上限时优先分给自己', p1.action === 'to_0', p1)

    s.generals[0].hand = [
        card('zx1', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('zx2', BasicCardName.ATTACK, CardSuit.CLUB, 3),
        card('zx3', BasicCardName.ATTACK, CardSuit.HEART, 4),
    ]
    s.generals[1].hand = []
    s.generals[3].hand = []
    const p2: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'chendeng_zhouxuan_distribute', chendeng_zhouxuan_ownerIndex: 0,
        options: [
            { action: 'to_0', label: '给自己' }, { action: 'to_1', label: '给队友' }, { action: 'to_3', label: '给敌人' },
        ],
    } as any, 0, p2)
    check('周旋分配 AI：自己手牌已到上限时把牌给缺牌己方队友，不资敌', p2.action === 'to_1', p2)
}

// ── 李丰·屯储：只有防御牌但手牌溢出时也发动存粮，留至少一张 ──
{
    const s = prep(['lifeng', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99992)
    s.generals[0].hp = 3
    s.generals[0].maxHp = 3
    s.generals[0].hand = [
        card('lf-p1', BasicCardName.PEACH, CardSuit.HEART, 2),
        card('lf-d1', BasicCardName.DODGE, CardSuit.DIAMOND, 3),
        card('lf-p2', BasicCardName.PEACH, CardSuit.HEART, 4),
        card('lf-d2', BasicCardName.DODGE, CardSuit.DIAMOND, 5),
        card('lf-p3', BasicCardName.PEACH, CardSuit.HEART, 6),
    ]
    const pConf: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, { skillId: 'lifeng_tunchu' } as any, 0, pConf)
    check('屯储 AI：只有桃/闪但手牌溢出时应当发动存粮', pConf.action === 'confirm', pConf)
    const pPick: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'lifeng_tunchu', count: 5, minCount: 1,
        candidateCardIds: s.generals[0].hand.map((c: any) => c.id),
    } as any, 0, pPick)
    const picks: string[] = pPick.cardIds ?? []
    check('屯储选牌 AI：防御牌溢出时只存多余张数（2 张），不把防御牌全存光',
        picks.length === 2 && s.generals[0].hand.length - picks.length >= 1, pPick)
}

// ── 闪孙坚·平讨：本回合下一张【杀】可多指定一个目标，使用后消耗 ──
{
    const s = prep(['sunjian_shan', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99993)
    const pt = s.generals[0]
    pt.hand = [card('pt-s', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    pt.pingtaoExtraTargets = 1
    const ptTurn0 = s.turnSerial!
    pt.pingtaoTurn = ptTurn0
    check('平讨：【杀】目标上限 +1（本回合生效）',
        slashMaxTargets(s, pt, pt.hand[0]) === 2, slashMaxTargets(s, pt, pt.hand[0]))
    pt.pingtaoTurn = ptTurn0 - 1
    check('平讨：过期（非本回合）不再增加【杀】目标上限',
        slashMaxTargets(s, pt, pt.hand[0]) === 1, slashMaxTargets(s, pt, pt.hand[0]))
    pt.pingtaoTurn = ptTurn0
    const used = handleUseCard(s, AI_PLAYER_ID, { cardId: 'pt-s', targetIndices: [5] } as any)
    check('平讨：下一张【杀】用出后消耗多目标标记',
        !(used && 'error' in used) && pt.pingtaoExtraTargets === undefined && pt.pingtaoTurn === undefined,
        `res=${JSON.stringify((used as any)?.error ?? 'ok')} extra=${pt.pingtaoExtraTargets} turn=${pt.pingtaoTurn}`)
}

finishChecks('brawl-offense-42')