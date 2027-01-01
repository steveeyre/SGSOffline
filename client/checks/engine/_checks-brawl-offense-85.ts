/**
 * 第一百零七批：谋诸葛瑾【☆自矜】/ 族陆景·陆康·陆郁生【泽烈】/ 徐妏【摹画】/ 关银屏【雪恨】攻略专用 AI。
 * 覆盖确认 / 选项 / 选牌取舍；人工选择窗口保持原样。断言在补齐 AI 前会失败。
 */
import { BasicCardName, CardCategory, CardSuit, Faction, TrickCardName, TurnPhase } from 'sgsoffline-shared'
import { respondSkillActivateConfirm, respondSkillPickCard } from '../../src/engine/ai-respond-branches'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks } from '../harness'

console.log('[第一百零七批：自矜 / 泽烈 / 摹画 / 雪恨 AI]')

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
const slash = (id: string, v = 7, suit = CardSuit.SPADE) => card(id, BasicCardName.ATTACK, suit, v)
const dodge = (id: string) => card(id, BasicCardName.DODGE, CardSuit.HEART, 2)
const peach = (id: string) => card(id, BasicCardName.PEACH, CardSuit.HEART, 6)
const wine = (id: string) => card(id, BasicCardName.WINE, CardSuit.CLUB, 3)
const trick = (id: string, name = TrickCardName.DISMANTLE) => card(id, name, CardSuit.CLUB, 3, CardCategory.TRICK)

// ── ☆自矜（zhugejin_mou_ziqing）：弃牌 / 失体力二选一 ──
// 攻略：手牌紧张时失体力止损，留牌保下一轮输出；血线濒危时宁可弃牌保血。
{
    // 手牌充裕（3 张废牌）、血线 3：弃一张牌而不是掉血
    const s1 = prep(145100, ['zhugejin_mou', 'liubei', 'zhangfei'])
    s1.generals[0].hp = 3
    s1.generals[0].hand = [slash('zq-a1'), slash('zq-a2'), trick('zq-a3')]
    const p1: any = {}
    respondSkillActivateConfirm(s1, AI_PLAYER_ID, {
        skillId: 'zhugejin_mou_ziqing_choice',
        options: [
            { action: 'discard', label: '弃置一张牌' },
            { action: 'lose', label: '失去1点体力' },
        ],
    } as any, 0, p1)
    check('自矜 AI：手牌充裕时弃置一张牌而不失体力', p1.action === 'discard', p1)

    // 手牌只剩 1 张、血线 3：失体力止损，留牌保下一轮
    const s2 = prep(145101, ['zhugejin_mou', 'liubei', 'zhangfei'])
    s2.generals[0].hp = 3
    s2.generals[0].hand = [slash('zq-b1')]
    const p2: any = {}
    respondSkillActivateConfirm(s2, AI_PLAYER_ID, {
        skillId: 'zhugejin_mou_ziqing_choice',
        options: [
            { action: 'discard', label: '弃置一张牌' },
            { action: 'lose', label: '失去1点体力' },
        ],
    } as any, 0, p2)
    check('自矜 AI：手牌紧张时失体力止损', p2.action === 'lose', p2)

    // 血线 1、手牌只剩 1 张：濒危不掉血，改弃牌
    const s3 = prep(145102, ['zhugejin_mou', 'liubei', 'zhangfei'])
    s3.generals[0].hp = 1
    s3.generals[0].hand = [slash('zq-c1')]
    const p3: any = {}
    respondSkillActivateConfirm(s3, AI_PLAYER_ID, {
        skillId: 'zhugejin_mou_ziqing_choice',
        options: [
            { action: 'discard', label: '弃置一张牌' },
            { action: 'lose', label: '失去1点体力' },
        ],
    } as any, 0, p3)
    check('自矜 AI：濒危时不弃牌以外的选择（保血）', p3.action === 'discard', p3)

    // 弃牌阶段选牌：弃价值最低的一张，不丢防御牌
    const s4 = prep(145103, ['zhugejin_mou', 'liubei', 'zhangfei'])
    s4.generals[0].hand = [peach('zq-d1'), dodge('zq-d2'), slash('zq-d3', 12), trick('zq-d4')]
    const p4: any = {}
    respondSkillPickCard(s4, AI_PLAYER_ID, {
        skillId: 'zhugejin_mou_ziqing_pick', count: 1,
        candidateCardIds: s4.generals[0].hand.map((c) => c.id),
    } as any, 0, p4)
    check('自矜 AI：弃牌选价值最低的非防御牌',
        p4.cardIds?.length === 1 && !['zq-d1', 'zq-d2'].includes(p4.cardIds[0]), p4)
}

// ── 泽烈（lu_zu_zelie）：补牌给缺牌队友，逼敌方多弃一张 ──
// 攻略：补牌优先给缺牌队友；没有缺牌队友时逼对手多弃一张；都不缺则不发动。
function zelieOptions(s: any) {
    return s.generals.map((g: any, idx: number) => g.alive
        ? [
            { action: `zelie_${idx}_draw`, label: `令【${g.generalId}】下次摸牌后额外摸一张` },
            { action: `zelie_${idx}_discard`, label: `令【${g.generalId}】下次弃牌后额外弃一张` },
        ]
        : [])
        .flat()
}
{
    // 有缺牌队友（idx1 手牌 1）：给队友额外摸牌
    const s1 = prep(145110, ['lujing_zu', 'liubei', 'zhangfei'])
    s1.generals[0].hand = [slash('zl-a0'), slash('zl-a0b'), trick('zl-a0c'), slash('zl-a0d')]
    s1.generals[1].hand = [slash('zl-a1')]
    s1.generals[2].hand = [slash('zl-a2'), slash('zl-a2b'), trick('zl-a2c')]
    s1.generals[3].hand = [slash('zl-a3'), slash('zl-a3b'), slash('zl-a3c'), slash('zl-a3d')]
    s1.generals[4].hand = [slash('zl-a4'), slash('zl-a4b')]
    s1.generals[5].hand = [slash('zl-a5'), slash('zl-a5b'), slash('zl-a5c')]
    const p1: any = {}
    respondSkillActivateConfirm(s1, AI_PLAYER_ID, {
        skillId: 'lu_zu_zelie', options: zelieOptions(s1),
    } as any, 0, p1)
    check('泽烈 AI：缺牌队友优先给额外摸牌', p1.action === 'zelie_1_draw', p1)

    // 队友都不缺牌，敌方 idx3 手牌最多：逼其额外弃一张
    const s2 = prep(145111, ['lujing_zu', 'liubei', 'zhangfei'])
    s2.generals[0].hand = [slash('zl-b0'), slash('zl-b0b'), trick('zl-b0c'), slash('zl-b0d')]
    s2.generals[1].hand = [slash('zl-b1'), slash('zl-b1b'), trick('zl-b1c'), slash('zl-b1d')]
    s2.generals[2].hand = [slash('zl-b2'), slash('zl-b2b'), trick('zl-b2c'), slash('zl-b2d')]
    s2.generals[3].hand = [slash('zl-b3'), slash('zl-b3b'), slash('zl-b3c'), slash('zl-b3d'), slash('zl-b3e')]
    s2.generals[4].hand = [slash('zl-b4'), slash('zl-b4b')]
    s2.generals[5].hand = [slash('zl-b5'), slash('zl-b5b'), slash('zl-b5c')]
    const p2: any = {}
    respondSkillActivateConfirm(s2, AI_PLAYER_ID, {
        skillId: 'lu_zu_zelie', options: zelieOptions(s2),
    } as any, 0, p2)
    check('泽烈 AI：无缺牌队友时逼手牌最多的敌方额外弃牌', p2.action === 'zelie_3_discard', p2)

    // 队友不缺牌、敌方都只剩 1 张（逼弃牌也剥不到什么）：不发动
    const s3 = prep(145112, ['lujing_zu', 'liubei', 'zhangfei'])
    s3.generals[0].hand = [slash('zl-c0'), slash('zl-c0b'), trick('zl-c0c'), slash('zl-c0d')]
    s3.generals[1].hand = [slash('zl-c1'), slash('zl-c1b'), trick('zl-c1c'), slash('zl-c1d')]
    s3.generals[2].hand = [slash('zl-c2'), slash('zl-c2b'), trick('zl-c2c'), slash('zl-c2d')]
    s3.generals[3].hand = [slash('zl-c3')]
    s3.generals[4].hand = [slash('zl-c4')]
    s3.generals[5].hand = [slash('zl-c5')]
    const p3: any = {}
    respondSkillActivateConfirm(s3, AI_PLAYER_ID, {
        skillId: 'lu_zu_zelie', options: zelieOptions(s3),
    } as any, 0, p3)
    check('泽烈 AI：双方都不缺牌时放弃发动', p3.action === 'decline', p3)
}

// ── 摹画（xuwen_mohua）：队友回合结束后复现施压；敌方回合结束不复现 ──
// 攻略：复现牌视为原角色使用；配合队友同名重复施压，敌方回合复现等于替对方出力。
{
    const records = [{ name: BasicCardName.ATTACK, suit: String(CardSuit.SPADE), value: 7, targets: [3], category: String(CardCategory.BASIC) }]
    // actor 是队友（idx1）：确认复现
    const s1 = prep(145120, ['xuwen', 'liubei', 'zhangfei'])
    s1.generals[0].hand = [slash('mh-a0')]
    const p1: any = {}
    respondSkillActivateConfirm(s1, AI_PLAYER_ID, {
        skillId: 'xuwen_mohua',
        xuwen_mohua_actor: 1, xuwen_mohua_cards: records,
    } as any, 0, p1)
    check('摹画 AI：队友回合结束后确认复现', p1.action === 'confirm', p1)

    // actor 是敌人（idx3）：放弃，不替对方出力
    const s2 = prep(145121, ['xuwen', 'liubei', 'zhangfei'])
    s2.generals[0].hand = [slash('mh-b0')]
    const p2: any = {}
    respondSkillActivateConfirm(s2, AI_PLAYER_ID, {
        skillId: 'xuwen_mohua',
        xuwen_mohua_actor: 3, xuwen_mohua_cards: records,
    } as any, 0, p2)
    check('摹画 AI：敌方回合结束后放弃复现', p2.action === 'decline', p2)
}

// ── 雪恨（guanyinping_xuehen）：按作者口径，寻求爆发且自身存活无虞时防御牌也可转化 ──
// 非爆发或不安全时仍保留桃/闪/酒/无懈；爆发且安全时也优先转化废牌并尽量留一张防御牌。
{
    // 手里有桃/闪/酒 + 两张废牌，已损失 2 点体力：只展示废牌，不碰防御牌
    const s1 = prep(145130, ['guanyinping', 'liubei', 'zhangfei'])
    s1.generals[0].hp = 2
    s1.generals[0].hand = [peach('xh-a1'), dodge('xh-a2'), wine('xh-a3'), slash('xh-a4', 9), trick('xh-a5')]
    const p1: any = {}
    respondSkillPickCard(s1, AI_PLAYER_ID, {
        skillId: 'guanyinping_xuehen', count: 2,
        candidateCardIds: s1.generals[0].hand.map((c) => c.id),
    } as any, 0, p1)
    check('雪恨 AI：存活不无虞时仍保留桃/闪/酒，只展示废牌',
        Array.isArray(p1.cardIds) && p1.cardIds.length > 0
        && p1.cardIds.every((id: string) => !['xh-a1', 'xh-a2', 'xh-a3'].includes(id)), p1)

    // 手牌只有防御牌且团队无回复支援/无攻击转化收益：放弃发动
    const s2 = prep(145131, ['guanyinping', 'liubei', 'zhangfei'])
    s2.generals[0].hp = 2
    s2.generals[0].hand = [dodge('xh-b2'), wine('xh-b3')]
    const p2: any = {}
    respondSkillPickCard(s2, AI_PLAYER_ID, {
        skillId: 'guanyinping_xuehen', count: 2,
        candidateCardIds: s2.generals[0].hand.map((c) => c.id),
    } as any, 0, p2)
    check('雪恨 AI：手牌全是防御牌时放弃发动', p2.action === 'decline', p2)

    // 多张废牌时展示张数不超过上限 X
    const s3 = prep(145132, ['guanyinping', 'liubei', 'zhangfei'])
    s3.generals[0].hp = 2
    s3.generals[0].hand = [slash('xh-c1', 3), slash('xh-c2', 5), slash('xh-c3', 8), trick('xh-c4')]
    const p3: any = {}
    respondSkillPickCard(s3, AI_PLAYER_ID, {
        skillId: 'guanyinping_xuehen', count: 2,
        candidateCardIds: s3.generals[0].hand.map((c) => c.id),
    } as any, 0, p3)
    check('雪恨 AI：展示张数不超过已损失体力值 X',
        Array.isArray(p3.cardIds) && p3.cardIds.length > 0 && p3.cardIds.length <= 2, p3)

    // 寻求爆发（敌方残血可斩杀）且自身存活无虞（满血附近）：防御牌也可作为可转化牌，
    // 但仍优先废牌，并尽量保留一张价值最高的防御牌。
    const s4 = prep(145133, ['guanyinping', 'liubei', 'zhangfei'])
    s4.generals[0].hp = 3
    s4.generals[0].maxHp = 4
    s4.generals[3].hp = 2
    s4.generals[0].hand = [peach('xh-d1'), dodge('xh-d2'), slash('xh-d3', 8), trick('xh-d4')]
    const p4: any = {}
    respondSkillPickCard(s4, AI_PLAYER_ID, {
        skillId: 'guanyinping_xuehen', count: 3,
        candidateCardIds: s4.generals[0].hand.map((c) => c.id),
    } as any, 0, p4)
    check('雪恨 AI：寻求爆发且存活无虞时防御牌可转化，优先废牌并保留一张防御牌',
        Array.isArray(p4.cardIds) && p4.cardIds.length === 3
        && p4.cardIds.includes('xh-d3') && p4.cardIds.includes('xh-d4')
        && (p4.cardIds.includes('xh-d1') || p4.cardIds.includes('xh-d2'))
        && !(p4.cardIds.includes('xh-d1') && p4.cardIds.includes('xh-d2')), p4)

    // 无团队回复支援：敌方残血也不消耗桃/闪；改后不设自身 HP 阈值，以团队回复牌与攻击需求判断
    const s5 = prep(145134, ['guanyinping', 'liubei', 'zhangfei'])
    s5.generals[0].hp = 2
    s5.generals[0].maxHp = 4
    s5.generals[3].hp = 2
    s5.generals[0].hand = [dodge('xh-e2'), slash('xh-e3', 8), trick('xh-e4'), wine('xh-e5')]
    const p5: any = {}
    respondSkillPickCard(s5, AI_PLAYER_ID, {
        skillId: 'guanyinping_xuehen', count: 3,
        candidateCardIds: s5.generals[0].hand.map((c) => c.id),
    } as any, 0, p5)
    check('雪恨 AI：团队无回复支援时不转化闪/酒等防御牌',
        Array.isArray(p5.cardIds) && p5.cardIds.length > 0
        && p5.cardIds.every((id: string) => !['xh-e2', 'xh-e5'].includes(id)), p5)

    // 自身 1 血（不设 HP 阈值）但队友有桃支援且敌方残血：判定为可爆发，转化一张防御牌并保留一张
    const s6 = prep(145135, ['guanyinping', 'liubei', 'zhangfei'])
    s6.generals[0].hp = 1
    s6.generals[0].maxHp = 4
    s6.generals[1].hand = [peach('xh-f0')]
    s6.generals[3].hp = 2
    s6.generals[0].hand = [dodge('xh-f1'), wine('xh-f2'), slash('xh-f3', 8), trick('xh-f4')]
    const p6: any = {}
    respondSkillPickCard(s6, AI_PLAYER_ID, {
        skillId: 'guanyinping_xuehen', count: 3,
        candidateCardIds: s6.generals[0].hand.map((c) => c.id),
    } as any, 0, p6)
    check('雪恨 AI：不设自身 HP 阈值，团队有桃且敌方残血时低血也转化防御牌并保留一张',
        Array.isArray(p6.cardIds) && p6.cardIds.length === 3
        && p6.cardIds.includes('xh-f3') && p6.cardIds.includes('xh-f4')
        && (p6.cardIds.includes('xh-f1') || p6.cardIds.includes('xh-f2'))
        && !(p6.cardIds.includes('xh-f1') && p6.cardIds.includes('xh-f2')), p6)
}

// ── 泽烈 AI（作者新口径）：按本回合触发难易选择摸牌/弃牌目标；族陆康【孤城】的摸牌与弃牌能力纳入判断 ──
{
    // 族陆康自己当前回合、孤城尚可用、手牌不缺：给自身挂额外摸牌（孤城拼点摸牌易触发），胜过敌方数量不多的弃牌惩罚
    const s1 = prep(145140, ['lukang_zu', 'liubei', 'zhangfei'])
    s1.activeGeneralIndex = 0
    s1.activePlayerFaction = Faction.COOL
    s1.generals[0].hp = 4; s1.generals[0].maxHp = 4
    s1.generals[0].hand = [slash('zl-d0'), slash('zl-d0b'), trick('zl-d0c'), slash('zl-d0d')]
    s1.generals[1].hand = [slash('zl-d1'), slash('zl-d1b'), trick('zl-d1c'), slash('zl-d1d')]
    s1.generals[2].hand = [slash('zl-d2'), slash('zl-d2b'), trick('zl-d2c'), slash('zl-d2d')]
    s1.generals[3].hand = [slash('zl-d3'), slash('zl-d3b')]
    s1.generals[4].hand = [slash('zl-d4'), slash('zl-d4b')]
    s1.generals[5].hand = [slash('zl-d5'), slash('zl-d5b')]
    const p1: any = {}
    respondSkillActivateConfirm(s1, AI_PLAYER_ID, {
        skillId: 'lu_zu_zelie', options: zelieOptions(s1),
    } as any, 0, p1)
    check('泽烈 AI：族陆康自身本回合可用孤城摸牌时，优先给自己额外摸牌',
        p1.action === 'zelie_0_draw', p1)

    // 当前回合的敌人手牌 5 超过体力 3、正处于出牌阶段：即使己方有缺牌队友，也优先逼该敌人额外弃牌
    const s2 = prep(145141, ['lujing_zu', 'liubei', 'zhangfei'])
    s2.activeGeneralIndex = 3
    s2.activePlayerFaction = Faction.WARM
    s2.generals[0].hand = [slash('zl-e0'), slash('zl-e0b'), trick('zl-e0c'), slash('zl-e0d')]
    s2.generals[1].hand = [slash('zl-e1'), slash('zl-e1b')]
    s2.generals[2].hand = [slash('zl-e2'), slash('zl-e2b'), trick('zl-e2c'), slash('zl-e2d')]
    s2.generals[3].hp = 3; s2.generals[3].maxHp = 4
    s2.generals[3].hand = [slash('zl-e3'), slash('zl-e3b'), slash('zl-e3c'), slash('zl-e3d'), slash('zl-e3e')]
    s2.generals[4].hand = [slash('zl-e4'), slash('zl-e4b')]
    s2.generals[5].hand = [slash('zl-e5'), slash('zl-e5b'), slash('zl-e5c')]
    const p2: any = {}
    respondSkillActivateConfirm(s2, AI_PLAYER_ID, {
        skillId: 'lu_zu_zelie', options: zelieOptions(s2),
    } as any, 0, p2)
    check('泽烈 AI：当前回合敌人手牌超上限时，优先令该敌人额外弃牌而不是给队友挂摸牌',
        p2.action === 'zelie_3_discard', p2)

    // 己方族陆康正处出牌阶段且孤城尚可用：其弃置敌人牌的能力让敌方弃牌惩罚更易兑现，优先于缺牌队友的摸牌
    const s3 = prep(145142, ['lujing_zu', 'lukang_zu', 'liubei'])
    s3.activeGeneralIndex = 1
    s3.activePlayerFaction = Faction.COOL
    s3.generals[0].hand = [slash('zl-f0'), slash('zl-f0b'), trick('zl-f0c'), slash('zl-f0d')]
    s3.generals[1].hp = 4; s3.generals[1].maxHp = 4
    s3.generals[1].hand = [slash('zl-f1'), slash('zl-f1b'), trick('zl-f1c'), slash('zl-f1d')]
    s3.generals[2].hand = [slash('zl-f2'), slash('zl-f2b')]
    s3.generals[3].hand = [slash('zl-f3'), slash('zl-f3b'), slash('zl-f3c')]
    s3.generals[4].hand = [slash('zl-f4'), slash('zl-f4b')]
    s3.generals[5].hand = [slash('zl-f5'), slash('zl-f5b')]
    const p3: any = {}
    respondSkillActivateConfirm(s3, AI_PLAYER_ID, {
        skillId: 'lu_zu_zelie', options: zelieOptions(s3),
    } as any, 0, p3)
    check('泽烈 AI：己方族陆康本回合可用孤城弃敌牌时，优先让敌人挂额外弃牌',
        p3.action === 'zelie_3_discard', p3)
}

finishChecks('第一百零七批：自矜 / 泽烈 / 摹画 / 雪恨 AI 检查')
