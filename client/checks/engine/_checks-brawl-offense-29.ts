/**
 * 第五十一批：卞玥（庇族/无胁）、界周妃（良姻/箜声）的攻略口径、人工选牌窗口与运行期 AI 内化。
 */
import {
    BasicCardName, CardCategory, CardSuit, EquipmentCardName, EquipSlot, Faction, ResponseType, TurnPhase,
} from 'sgsoffline-shared'
import {
    respondChooseTarget, respondSkillActivateConfirm, respondSkillPickCard,
} from '../../src/engine/ai-respond-branches'
import { handleRespond } from '../../src/engine/game-actions'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { listPlayOptions } from '../../src/engine/local-ai'
import { buildMatch as build, card, check, finishChecks, findPending } from '../harness'

console.log('[第五十一批：卞玥 / 界周妃]')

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

// ── 卞玥·庇族：同手牌数队友多于敌人才发；否则替敌方一起过牌 ──
{
    const s = prep(['bianyue', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99801)
    s.generals[0].hand = [card('by-a1', BasicCardName.ATTACK, CardSuit.SPADE, 5), card('by-a2', BasicCardName.DODGE, CardSuit.HEART, 6)]
    s.generals[1].hand = [card('by-b1', BasicCardName.ATTACK, CardSuit.CLUB, 7), card('by-b2', BasicCardName.DODGE, CardSuit.HEART, 8)]
    s.generals[3].hand = [card('by-c1', BasicCardName.ATTACK, CardSuit.CLUB, 3), card('by-c2', BasicCardName.DODGE, CardSuit.DIAMOND, 4)]
    s.generals[4].hand = [card('by-d1', BasicCardName.ATTACK, CardSuit.CLUB, 9), card('by-d2', BasicCardName.DODGE, CardSuit.DIAMOND, 10)]
    const tieKeys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
    check('庇族 AI：同手牌数队友与敌人数量相当时不发动，避免资敌',
        !tieKeys.some((k) => k.includes('bianyue_bizu')), tieKeys)

    const s2 = prep(['bianyue', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99802)
    s2.generals[0].hand = [card('by2-a1', BasicCardName.ATTACK, CardSuit.SPADE, 5), card('by2-a2', BasicCardName.DODGE, CardSuit.HEART, 6)]
    s2.generals[1].hand = [card('by2-b1', BasicCardName.ATTACK, CardSuit.CLUB, 7), card('by2-b2', BasicCardName.DODGE, CardSuit.HEART, 8)]
    s2.generals[2].hand = [card('by2-e1', BasicCardName.ATTACK, CardSuit.CLUB, 7), card('by2-e2', BasicCardName.DODGE, CardSuit.HEART, 8)]
    for (const idx of [3, 4, 5]) s2.generals[idx].hand = [card(`by2-f${idx}`, BasicCardName.ATTACK, CardSuit.SPADE, 4)]
    const richKeys = listPlayOptions(s2, AI_PLAYER_ID).map((o) => o.key)
    check('庇族 AI：同手牌数队友多于敌人时发动群体摸牌',
        richKeys.some((k) => k.includes('bianyue_bizu')), richKeys)
}

// ── 卞玥·无胁：换走敌方菜刀/强命核心的手牌，而不是单纯手牌最多者 ──
{
    const s = prep(['bianyue', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99803)
    s.generals[3].hand = [card('by-dodge', BasicCardName.DODGE, CardSuit.HEART, 5)]
    s.generals[4].hand = [card('by-slash', BasicCardName.ATTACK, CardSuit.SPADE, 5)]
    const payload: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'bianyue_wuxie', candidateIndices: [3, 4, 5],
    } as any, 0, payload)
    check('无胁目标 AI：优先选手里有【杀】等输出牌的敌方菜刀，而非只按手牌数/座次',
        payload.targetIndices?.[0] === 4, payload)
}

// ── 界周妃·良姻：摸牌给队友、弃牌压敌人；弃牌由被指定角色自己选，不再随机代弃 ──
{
    const s = prep(['zhoufei_jie', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99811)
    const outPayload: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'zhoufei_liangyin_out', candidateIndices: [3, 1],
    } as any, 0, outPayload)
    check('良姻摸牌 AI：只给手牌数比自己多的队友补牌，不先选敌方',
        outPayload.targetIndex === 1, outPayload)

    const inPayload: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'zhoufei_liangyin_in', candidateIndices: [1, 3],
    } as any, 0, inPayload)
    check('良姻弃牌 AI：优先压敌方关键手牌，而不是让队友弃牌',
        inPayload.targetIndex === 3, inPayload)

    const s2 = prep(['zhoufei_jie', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99812)
    s2.generals[0].hand = [card('zy-c1', BasicCardName.ATTACK, CardSuit.SPADE, 3), card('zy-c2', BasicCardName.DODGE, CardSuit.HEART, 4),
        card('zy-c3', BasicCardName.ATTACK, CardSuit.CLUB, 5)]
    s2.generals[3].hand = [card('zy-t1', BasicCardName.PEACH, CardSuit.HEART, 4), card('zy-t2', BasicCardName.ATTACK, CardSuit.SPADE, 5)]
    s2.pendingResponseQueue = [{
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: 0,
        context: { skillId: 'zhoufei_liangyin_in', candidateIndices: [3] },
    } as any]
    handleRespond(s2, AI_PLAYER_ID, { targetIndex: 3 } as any)
    const discardAsk = findPending(s2, 'zhoufei_liangyin_discard')
    check('良姻②：指定角色弃牌时必须弹出人工选牌窗口，由该角色自己选择弃哪张',
        !!discardAsk && discardAsk.targetGeneralIndex === 3, s2.pendingResponseQueue)
    handleRespond(s2, HUMAN_PLAYER_ID, { cardIds: ['zy-t2'] } as any)
    check('良姻②：弃置的是被指定角色人工选定的牌，不再随机代弃',
        discardedChosen(s2, 'zy-t2'), { hand: s2.generals[3].hand.map((c: any) => c.id), discard: s2.discard.map((c: any) => c.id) })
}

function discardedChosen(s: any, id: string): boolean {
    return !s.generals[3].hand.some((c: any) => c.id === id) && s.discard.some((c: any) => c.id === id)
}

// ── 界周妃·箜声：AI 会发动并实际扣置/使用扣置牌（而非空手池放弃） ──
{
    const s = prep(['zhoufei_jie', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99813)
    s.generals[3].hand = [
        card('ks-peach', BasicCardName.PEACH, CardSuit.HEART, 4),
        card('ks-junk', BasicCardName.ATTACK, CardSuit.SPADE, 5),
    ]
    const confirm: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'zhoufei_kongsheng', zhoufei_kongsheng_holderIndex: 3,
    } as any, 0, confirm)
    check('箜声确认 AI：当前回合角色有牌可扣置时发动', confirm.action === 'confirm', confirm)

    const pick: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'zhoufei_kongsheng', zhoufei_kongsheng_holderIndex: 3,
        candidateCardIds: ['ks-peach', 'ks-junk'],
    } as any, 0, pick)
    check('箜声选牌 AI：从当前回合角色（不是周妃自己）的牌中扣置高价值牌',
        pick.cardIds?.length === 1 && pick.cardIds[0] === 'ks-peach', pick)

    s.generals[3].kongshengCardIds = ['ks-peach']
    s.generals[3].generalPile = [card('ks-peach', BasicCardName.PEACH, CardSuit.HEART, 4)]
    const endConfirm: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'zhoufei_kongsheng_end', zhoufei_kongsheng_holderIndex: 3,
    } as any, 0, endConfirm)
    check('箜声结束 AI：有扣置牌时会在结束阶段选择使用', endConfirm.action === 'confirm', endConfirm)

    const usePick: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'zhoufei_kongsheng_use', zhoufei_kongsheng_holderIndex: 3,
        candidateCardIds: ['ks-peach'],
    } as any, 0, usePick)
    check('箜声结束选牌 AI：从扣置牌中挑一张使用，而不是因自己手牌池为空放弃',
        usePick.cardIds?.[0] === 'ks-peach', usePick)
}

finishChecks('第五十一批')