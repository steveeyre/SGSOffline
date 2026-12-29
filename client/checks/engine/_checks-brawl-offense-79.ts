/**
 * 第一百零一批：马良【应援】、谋马谡【呈策/心战】、孟达【苟得】、谋庞统【寅谋/宏策】攻略专用 AI。
 */
import { BasicCardName, CardCategory, CardSuit, Faction, TrickCardName, TurnPhase } from 'sgsoffline-shared'
import { respondChooseTarget, respondSkillActivateConfirm, respondSkillPickCard } from '../../src/engine/ai-respond-branches'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks } from '../harness'

console.log('[第一百零一批：马良 / 谋马谡 / 孟达 / 谋庞统]')

function prep(seed: number, aiIds = ['maliang', 'masu_mou', 'mengda']) {
    const s = build(['caocao', 'guojia', 'machao'], aiIds, seed)
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = seed
    s.roundSerial = 1
    s.pendingResponseQueue = []
    s.discard = []
    s.deck = []
    for (const g of s.generals) {
        g.hp = g.maxHp; g.hand = []; g.erCards = []; g.judgeZone = []
        g.equip = {} as any
        g.skillsUsedThisTurn = []
    }
    return s
}
const atk = (id: string) => card(id, BasicCardName.ATTACK, CardSuit.SPADE, 7)
const dodge = (id: string) => card(id, BasicCardName.DODGE, CardSuit.HEART, 2)
const peach = (id: string) => card(id, BasicCardName.PEACH, CardSuit.HEART, 6)

// 马良：应援给队友优先手牌最少的队友
{
    const s = prep(141001)
    s.generals[1].hand = [atk('b1'), dodge('b2')]
    s.generals[2].hand = []
    s.generals[3].hand = []
    const p: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'maliang_yingyuan', candidateIndices: [1, 2, 3, 4, 5],
    } as any, 0, p)
    check('应援目标 AI：优先手牌最少的队友', p.targetIndex === 2, p)
}

// 谋马谡：呈策发动；牌堆顶非伤害给队友、伤害牌给敌人；心战按目标响应牌猜
{
    const s = prep(141002, ['masu_mou', 'maliang', 'mengda'])
    const p0: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'masu_mou_chengce', options: [{ action: 'confirm', label: '发动' }, { action: 'decline', label: '不发动' }],
    } as any, 0, p0)
    check('呈策 AI：观看牌堆顶询问默认发动', p0.action === 'confirm', p0)

    s.generals[0].mashuMouChengceTop = [peach('top-p')]
    s.generals[1].hand = []
    s.generals[3].hand = []
    const p1: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'masu_mou_chengce_target', candidateIndices: [1, 2, 3, 4, 5],
        masu_mou_chengce_ownerIndex: 0,
    } as any, 0, p1)
    check('呈策目标 AI：顶牌为非伤害牌时交给队友', [1, 2].includes(p1.targetIndex), p1)

    s.generals[0].mashuMouChengceTop = [atk('top-a')]
    const p2: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'masu_mou_chengce_target', candidateIndices: [1, 2, 3, 4, 5],
        masu_mou_chengce_ownerIndex: 0,
    } as any, 0, p2)
    check('呈策目标 AI：顶牌为伤害牌时导向敌人', [3, 4, 5].includes(p2.targetIndex), p2)

    s.generals[0].hand = [atk('xz-a')]
    s.generals[3].hand = [dodge('xz-d')]
    const p3: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'masu_mou_xinzhan', masu_mou_xinzhan_cardId: 'xz-a', masu_mou_xinzhan_targetIndex: 3,
        options: [{ action: 'guess_yes', label: '会' }, { action: 'guess_no', label: '不会' }, { action: 'decline', label: '不发动' }],
    } as any, 0, p3)
    check('心战 AI：目标有闪时猜测会被响应', p3.action === 'guess_yes', p3)

    s.generals[3].hand = [atk('xz-a2')]
    const p4: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'masu_mou_xinzhan', masu_mou_xinzhan_cardId: 'xz-a', masu_mou_xinzhan_targetIndex: 3,
        options: [{ action: 'guess_yes', label: '会' }, { action: 'guess_no', label: '不会' }, { action: 'decline', label: '不发动' }],
    } as any, 0, p4)
    check('心战 AI：目标无闪时猜测不会被响应', p4.action === 'guess_no', p4)

    s.generals[0].hp = 1
    const p5: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'masu_mou_xinzhan', masu_mou_xinzhan_cardId: 'xz-a', masu_mou_xinzhan_targetIndex: 3,
        options: [{ action: 'guess_yes', label: '会' }, { action: 'guess_no', label: '不会' }, { action: 'decline', label: '不发动' }],
    } as any, 0, p5)
    check('心战 AI：自己残血时不盲猜', p5.action === 'decline', p5)
}

// 孟达：苟得按出杀 > 摸牌 > 拆牌的优先级
{
    const s = prep(141003, ['mengda', 'maliang', 'masu_mou'])
    s.generals[3].hand = [dodge('gd-e')]
    const p1: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'mengda_goude',
        options: [{ action: '4', label: '杀' }, { action: '1', label: '摸' }, { action: '2', label: '拆' }],
    } as any, 0, p1)
    check('苟得 AI：优先选择视为出杀', p1.action === '4', p1)

    s.generals[0].goudeMask = 4
    const p2: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'mengda_goude',
        options: [{ action: '1', label: '摸' }, { action: '2', label: '拆' }],
    } as any, 0, p2)
    check('苟得 AI：已用过出杀则优先摸牌', p2.action === '1', p2)
}

// 谋庞统：寅谋开局选阳、阳态给残血队友、阴态塞手牌最多的敌人、选牌取高价值
{
    const s = prep(141004, ['pangtong_mou', 'maliang', 'masu_mou'])
    const p0: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'pangtong_mou_yinmou', pangtong_mou_yinmou_stage: 'game_start',
        options: [{ action: 'yang', label: '阳' }, { action: 'yin', label: '阴' }],
    } as any, 0, p0)
    check('寅谋 AI：开局选择阳态', p0.action === 'yang', p0)

    s.generals[1].hp = 1
    s.generals[1].hand = []
    s.generals[2].hp = 3
    s.generals[2].hand = [atk('pt-a')]
    const p1: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'pangtong_mou_yinmou', pangtong_mou_yinmou_stage: 'choose_recipient',
        pangtong_mou_yinmou_owner: 0, pangtong_mou_yinmou_mark: 'yang', candidateIndices: [1, 2, 3, 4, 5],
    } as any, 0, p1)
    check('寅谋目标 AI：阳态给残血缺牌队友', p1.targetIndex === 1,
        { p: p1, info: s.generals.map((g: any) => ({ id: g.generalId, hp: g.hp, max: g.maxHp, hand: g.hand.length, fac: g.faction })) })

    s.generals[3].hand = [atk('e1'), atk('e2'), atk('e3')]
    s.generals[4].hand = [atk('e4')]
    const p2: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'pangtong_mou_yinmou', pangtong_mou_yinmou_stage: 'choose_recipient',
        pangtong_mou_yinmou_owner: 0, pangtong_mou_yinmou_mark: 'yin', candidateIndices: [1, 2, 3, 4, 5],
    } as any, 0, p2)
    check('寅谋目标 AI：阴态塞给手牌最多的敌人', p2.targetIndex === 3, p2)

    s.generals[0].pangtongMouYinmouYang = true
    s.generals[0].hand = [peach('pt-p'), atk('pt-a')]
    const p3b: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'pangtong_mou_yinmou', pangtong_mou_yinmou_stage: 'pick_card', pangtong_mou_yinmou_owner: 0,
        count: 1, candidateCardIds: ['pt-p', 'pt-a'],
    } as any, 0, p3b)
    check('寅谋选牌 AI：阳态取价值更高的牌给队友', JSON.stringify(p3b.cardIds) === JSON.stringify(['pt-p']), p3b)
}

// 宏策：缺牌选摸三、手牌多选杀；锦囊优先拆/顺；首轮选自己执行
{
    const s = prep(141005, ['pangtong_mou', 'maliang', 'masu_mou'])
    const p1: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'pangtong_mou_hongce', pangtong_mou_hongce_stage: 'option_choose',
        pangtong_mou_hongce_owner: 0, pangtong_mou_hongce_actor: 0, targetIndex: 0,
        options: [{ action: 'option1', label: '杀' }, { action: 'option2', label: '锦囊' }, { action: 'option3', label: '摸三' }],
    } as any, 0, p1)
    check('宏策 AI：手牌见底选摸三不计上限', p1.action === 'option3', p1)

    s.generals[0].hand = [atk('hc1'), atk('hc2'), atk('hc3'), atk('hc4')]
    const p2: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'pangtong_mou_hongce', pangtong_mou_hongce_stage: 'option_choose',
        pangtong_mou_hongce_owner: 0, pangtong_mou_hongce_actor: 0, targetIndex: 0,
        options: [{ action: 'option1', label: '杀' }, { action: 'option2', label: '锦囊' }, { action: 'option3', label: '摸三' }],
    } as any, 0, p2)
    check('宏策 AI：手牌充足且有敌人时选伤害牌杀', p2.action === 'option1', p2)

    const p3: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'pangtong_mou_hongce', pangtong_mou_hongce_stage: 'pick_trick',
        options: [
            { action: `trick:${TrickCardName.DUEL}`, label: '决斗' },
            { action: `trick:${TrickCardName.DISMANTLE}`, label: '拆' },
        ],
    } as any, 0, p3)
    check('宏策 AI：单目标锦囊优先拆桥', p3.action === `trick:${TrickCardName.DISMANTLE}`, p3)

    const p4: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'pangtong_mou_hongce', pangtong_mou_hongce_stage: 'choose_actor',
        pangtong_mou_hongce_owner: 0, candidateIndices: [0, 1, 2, 3, 4, 5],
    } as any, 0, p4)
    check('宏策目标 AI：首轮选自己选择路线', p4.targetIndex === 0, p4)
}

finishChecks('马良 / 谋马谡 / 孟达 / 谋庞统 AI 检查')