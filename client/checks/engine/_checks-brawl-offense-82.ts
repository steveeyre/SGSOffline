/**
 * 第一百零四批：陈泰【救陷/沉勇】、杨婉【诱言/追还】、谋杨婉【暝眩/陷仇】、谋袁术【矜名/枭噬】攻略专用运行期 AI。
 */
import { BasicCardName, CardSuit, Faction, TurnPhase } from 'sgsoffline-shared'
import { respondChooseTarget, respondSkillActivateConfirm, respondSkillPickCard } from '../../src/engine/ai-respond-branches'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks } from '../harness'

console.log('[第一百零四批：陈泰 / 杨婉 / 谋杨婉 / 谋袁术]')

function prep(seed: number, aiIds: string[]) {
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
const atk = (id: string, v = 7, suit = CardSuit.SPADE) => card(id, BasicCardName.ATTACK, suit, v)
const dodge = (id: string, v = 2) => card(id, BasicCardName.DODGE, CardSuit.HEART, v)
const peach = (id: string, v = 6) => card(id, BasicCardName.PEACH, CardSuit.HEART, v)

// 陈泰
{
    const s = prep(144001, ['chentai', 'yangwan', 'yangwan_mou'])
    const p0: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'chentai_chenyong',
        options: [{ action: 'confirm', label: '发动' }, { action: 'decline', label: '不发动' }],
    } as any, 0, p0)
    check('沉勇 AI：结束阶段默认发动摸牌', p0.action === 'confirm', p0)

    s.generals[0].hand = [dodge('ct-d'), peach('ct-p'), atk('ct-a1', 3), atk('ct-a2', 4)]
    const p1: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'chentai_jiuxian_pick', count: 2, chentai_jiuxian_count: 2,
        candidateCardIds: ['ct-d', 'ct-p', 'ct-a1', 'ct-a2'],
    } as any, 0, p1)
    check('救陷重铸 AI：优先重铸非防御冗余牌，保留闪桃',
        Array.isArray(p1.cardIds) && p1.cardIds.length === 2
        && !p1.cardIds.includes('ct-d') && !p1.cardIds.includes('ct-p'), p1)

    s.generals[3].hand = [atk('ct-e3')]
    s.generals[4].hand = []
    const p2: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'chentai_jiuxian_target', candidateIndices: [1, 2, 3, 4, 5],
    } as any, 0, p2)
    check('救陷目标 AI：优先手牌最少的敌人印决斗', p2.targetIndex === 4, p2)

    s.generals[1].hp = 1
    s.generals[4].hp = 1
    const p3: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'chentai_jiuxian_heal', candidateIndices: [1, 2, 3, 4, 5],
    } as any, 0, p3)
    check('救陷回血 AI：优先给攻击范围内残血队友回血', p3.targetIndex === 1, p3)
}

// 杨婉
{
    const s = prep(144002, ['yangwan', 'chentai', 'yangwan_mou'])
    const p0: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'yangwan_youyan',
        options: [{ action: 'confirm', label: '发动' }, { action: 'decline', label: '不发动' }],
    } as any, 0, p0)
    check('诱言 AI：触发补其他花色时默认发动', p0.action === 'confirm', p0)

    s.generals[0].hp = 3
    s.generals[1].hp = 1
    s.generals[3].hp = 2
    const p1: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'yangwan_zhuihuan', targetCandidates: [0, 1, 3],
        options: [{ action: 'confirm', label: '确定' }, { action: 'decline', label: '不发动' }],
    } as any, 0, p1)
    check('追还 AI：挂给最残的己方角色反打，不挂敌人', p1.action === 'confirm' && p1.targetIndex === 1, p1)
}

// 谋杨婉
{
    const s = prep(144003, ['yangwan_mou', 'chentai', 'yangwan'])
    s.generals[3].hand = [atk('ym-e-slash')]
    s.generals[1].hand = [dodge('ym-a-d')]
    const p0: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'yangwan_mou_mingxuan', mode: 'mingxuan_choose', count: 0,
        options: [{ action: 'slash', label: '出杀' }, { action: 'give', label: '交牌' }],
    } as any, 3, p0)
    check('暝眩选择 AI：敌方有杀时出杀反打谋杨婉', p0.action === 'slash', p0)

    const p1: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'yangwan_mou_mingxuan', mode: 'mingxuan_choose', count: 0,
        options: [{ action: 'give', label: '交牌' }],
    } as any, 1, p1)
    check('暝眩选择 AI：己方无杀时交牌反哺谋杨婉', p1.action === 'give', p1)

    s.generals[1].hand = [dodge('ym-d-low', 2), atk('ym-a-high', 13)]
    const p2: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'yangwan_mou_mingxuan_give', count: 1, candidateCardIds: ['ym-d-low', 'ym-a-high'],
    } as any, 1, p2)
    check('暝眩交牌 AI：交出进攻牌而非防御闪', JSON.stringify(p2.cardIds) === JSON.stringify(['ym-a-high']), p2)

    s.generals[1].hand = [atk('ym-a-slash')]
    s.generals[2].hand = [dodge('ym-a2-d'), dodge('ym-a2-d2')]
    s.generals[3].hand = [atk('ym-e3-slash'), atk('ym-e3-2')]
    const p3: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'yangwan_mou_xianchou', mode: 'xianchou_pick', targetCandidates: [1, 2, 3, 4, 5],
        options: [{ action: 'confirm', label: '发动' }, { action: 'decline', label: '不发动' }],
    } as any, 0, p3)
    check('陷仇目标 AI：优先挑有杀、有输出能力的队友借刀', p3.action === 'confirm' && p3.targetIndex === 1, p3)

    const p4: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'yangwan_mou_xianchou', mode: 'xianchou_choose', count: 0, targetIndices: [3],
        options: [{ action: 'discard', label: '弃牌' }, { action: 'no_discard', label: '不弃牌' }],
    } as any, 1, p4)
    check('陷仇选择 AI：己方队友愿意弃牌换摸牌与回血', p4.action === 'discard', p4)

    const p5: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'yangwan_mou_xianchou_discard', count: 1, candidateCardIds: ['ym-a-slash'],
    } as any, 1, p5)
    check('陷仇弃牌 AI：弃置一张可用牌', Array.isArray(p5.cardIds) && p5.cardIds.length === 1, p5)
}

// 谋袁术
{
    const s = prep(144004, ['yuanshu_mou', 'chentai', 'yangwan'])
    s.generals[0].hand = [atk('ys-1'), atk('ys-2'), atk('ys-3'), atk('ys-4')]
    const p0: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'yuanshu_mou_jinming_choice',
        options: [{ action: '1', label: '回血' }, { action: '2', label: '弃牌' }, { action: '3', label: '三类型' }, { action: '4', label: '四伤害' }],
    } as any, 0, p0)
    check('矜名 AI：满血且手牌充足时选易达成的选项2', p0.action === '2', p0)

    const p1: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'yuanshu_mou_xiaoshi_confirm', yuanshu_mou_xiaoshi_targets: [1, 3],
        options: [{ action: 'confirm', label: '发动' }, { action: 'decline', label: '不发动' }],
    } as any, 0, p1)
    check('枭噬确认 AI：有额外合法目标时发动多指', p1.action === 'confirm', p1)

    s.generals[1].hand = [dodge('ys-d1')]
    s.generals[2].hand = [dodge('ys-d2'), dodge('ys-d3')]
    s.generals[3].hp = 2
    ;(s.generals[0] as any).jinmingRecord = 2
    const p2: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'yuanshu_mou_xiaoshi_target', candidateIndices: [1, 2, 3, 4, 5],
    } as any, 0, p2)
    check('枭噬额外目标 AI：记录值大时对残血少牌队友补牌', p2.targetIndex === 1, p2)

    ;(s.generals[0] as any).jinmingRecord = 1
    const p3: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'yuanshu_mou_xiaoshi_target', candidateIndices: [1, 2, 3, 4, 5],
    } as any, 0, p3)
    check('枭噬额外目标 AI：记录值小时对残血敌人多指施压', p3.targetIndex === 3, p3)

    const p4: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'yuanshu_mou_xiaoshi_settle', __xiaoshiTargetIdxs: [1],
        options: [{ action: 'losehp', label: '失体力' }, { action: 'draw', label: '摸牌' }],
    } as any, 0, p4)
    check('枭噬结算 AI：有队友目标且记录值>0时令其摸牌而非资敌', p4.action === 'draw', p4)

    const p5: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'yuanshu_mou_xiaoshi_draw_target', candidateIndices: [1, 2, 3, 4, 5],
    } as any, 0, p5)
    check('枭噬摸牌目标 AI：令手牌最少的己方目标摸牌', p5.targetIndex === 1, p5)
}

finishChecks('陈泰 / 杨婉 / 谋杨婉 / 谋袁术 AI 检查')