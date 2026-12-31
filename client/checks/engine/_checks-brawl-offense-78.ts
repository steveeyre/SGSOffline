/**
 * 第一百批：陈式【擎北】、董予安【泽光/承恩】、谋黄月英【理贤/并才】、罗宪【带砺】攻略专用 AI。
 * 覆盖选项/确认/选牌/选目标，保留人工窗口；断言在补齐 AI 前会失败。
 */
import { BasicCardName, CardCategory, CardSuit, Faction, TrickCardName, TurnPhase } from 'sgsoffline-shared'
import { respondChooseTarget, respondSkillActivateConfirm, respondSkillPickCard } from '../../src/engine/ai-respond-branches'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks } from '../harness'

console.log('[第一百批：陈式 / 董予安 / 谋黄月英 / 罗宪]')

function prep(seed: number) {
    const s = build(['caocao', 'guojia', 'machao'], ['chenshi', 'dongyuan', 'huangyueying_mou'], seed)
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = seed
    s.roundSerial = 1
    s.pendingResponseQueue = []
    s.discard = []
    for (const g of s.generals) {
        g.hp = g.maxHp; g.hand = []; g.erCards = []; g.judgeZone = []
        g.equip = {} as any
        g.skillsUsedThisTurn = []
    }
    s.generals[0].hp = 4
    s.generals[1].hp = 3
    s.generals[2].hp = 3
    return s
}
const atk = (id: string) => card(id, BasicCardName.ATTACK, CardSuit.SPADE, 7)
const dodge = (id: string) => card(id, BasicCardName.DODGE, CardSuit.HEART, 2)
const peach = (id: string) => card(id, BasicCardName.PEACH, CardSuit.HEART, 6)

// 擎北：封方块首选
{
    const s = prep(140001)
    const p: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'chenshi_qingbei_suit',
        options: [
            { action: CardSuit.SPADE, label: '♠' }, { action: CardSuit.CLUB, label: '♣' },
            { action: CardSuit.HEART, label: '♥' }, { action: CardSuit.DIAMOND, label: '♦' },
            { action: 'decline', label: '不选择' },
        ],
    } as any, 0, p)
    check('擎北 AI：手牌花色张数并列时按固定顺序封黑桃',
        p.action === CardSuit.SPADE && Array.isArray(p.actions) && p.actions[0] === CardSuit.SPADE, p)
}

// 泽光：确认重铸；分牌给自己；承恩拼点目标选敌人
{
    const s = prep(140002)
    const p1: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'dongyuan_zeguang', options: [{ action: 'confirm', label: '发动' }, { action: 'decline', label: '不发动' }],
    } as any, 1, p1)
    check('泽光 AI：首次伤害可重铸时发动', p1.action === 'confirm', p1)

    const p2: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'dongyuan_zeguang_give', targetCandidates: [0, 1, 2, 3, 4],
        options: [{ action: 'confirm', label: '给牌' }, { action: 'decline', label: '不交出' }],
    } as any, 1, p2)
    check('泽光分牌 AI：无残血队友时留给自己摸三张',
        p2.action === 'confirm' && (p2.targetIndex === 1 || (p2.targetIndices ?? []).includes(1)), p2)

    s.generals[3].hand = [atk('e1')]
    const p3: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'dongyuan_chengen', candidateIndices: [0, 2, 3, 4],
    } as any, 1, p3)
    check('承恩目标 AI：优先选敌人拼点', [3, 4].includes(p3.targetIndex), p3)

    const p4: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'dongyuan_chengen_slash', dongyuan_chengen_initiatorIndex: 3,
        options: [{ action: 'confirm', label: '使用杀' }, { action: 'decline', label: '不使用' }],
    } as any, 0, p4)
    check('承恩响应 AI：敌人 initiator 时才出杀', p4.action === 'confirm', p4)

    const p5: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'dongyuan_chengen_slash', dongyuan_chengen_initiatorIndex: 1,
        options: [{ action: 'confirm', label: '使用杀' }, { action: 'decline', label: '不使用' }],
    } as any, 0, p5)
    check('承恩响应 AI：队友 initiator 不出杀', p5.action === 'decline', p5)
}

// 理贤：选项优先无中生有；选牌低价值；目标选残血敌人；并才确认与重铸锦囊
{
    const s = prep(140003)
    const p1: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'huangyueying_mou_lixian',
        options: [
            { action: `use_${TrickCardName.DISMANTLE}`, label: '拆' },
            { action: `use_${TrickCardName.DRAW_TWO}`, label: '无中' },
            { action: 'decline', label: '不发动' },
        ],
    } as any, 2, p1)
    check('理贤选项 AI：优先无中生有', p1.action === `use_${TrickCardName.DRAW_TWO}`, p1)

    s.generals[2].hand = [dodge('d1'), atk('a1'), card('t1', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK)]
    const p2: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'huangyueying_mou_lixian_pick', count: 1,
        candidateCardIds: s.generals[2].hand.map((c) => c.id),
        huangyueying_mou_lixian_name: String(TrickCardName.DISMANTLE),
    } as any, 2, p2)
    check('理贤选牌 AI：取低价值牌不拆防御核心', p2.cardIds?.length === 1
        && p2.cardIds[0] !== 'd1' && p2.cardIds[0] !== 'a1', p2)

    const p3: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'huangyueying_mou_lixian_target', candidateIndices: [0, 1, 3, 4],
        huangyueying_mou_lixian_name: String(TrickCardName.DISMANTLE),
    } as any, 2, p3)
    check('理贤目标 AI：对敌人使用进攻/控制锦囊', [3, 4].includes(p3.targetIndex), p3)

    const p4: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'huangyueying_mou_bingcai',
        options: [{ action: 'confirm', label: '发动' }, { action: 'decline', label: '不发动' }],
    } as any, 2, p4)
    check('并才确认 AI：可重铸时发动', p4.action === 'confirm', p4)

    s.generals[2].hand = [
        card('t2', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK),
        atk('a2'), dodge('d2'),
    ]
    const p5: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'huangyueying_mou_bingcai_pick', count: 1, candidateCardIds: ['t2', 'a2', 'd2'],
    } as any, 2, p5)
    check('并才选牌 AI：优先重铸锦囊补理贤牌名',
        JSON.stringify(p5.cardIds) === JSON.stringify(['t2']), p5)
}

// 带砺：低血/手牌枯竭翻面；状态好不无脑翻
{
    const s = prep(140004)
    s.generals[2].hp = 2
    s.generals[2].hand = [dodge('ll1')]
    const p1: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'luoxian_daili', options: [{ action: 'flip', label: '翻面摸三' }, { action: 'decline', label: '不发动' }],
    } as any, 2, p1)
    check('带砺 AI：残血/手牌少时翻面补牌', p1.action === 'flip', p1)

    const s2 = prep(140005)
    s2.generals[2].hp = 4
    s2.generals[2].hand = [dodge('ll2'), peach('ll3'), atk('ll4'), atk('ll5')]
    const p2: any = {}
    respondSkillActivateConfirm(s2, AI_PLAYER_ID, {
        skillId: 'luoxian_daili', options: [{ action: 'flip', label: '翻面摸三' }, { action: 'decline', label: '不发动' }],
    } as any, 2, p2)
    check('带砺 AI：状态健康时不无脑翻面跳回合', p2.action !== 'flip', p2)
}

finishChecks('陈式 / 董予安 / 谋黄月英 / 罗宪 AI 检查')