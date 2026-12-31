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

    // 手牌只有桃/闪/酒：放弃发动，不留可转化的废牌
    const s2 = prep(145131, ['guanyinping', 'liubei', 'zhangfei'])
    s2.generals[0].hp = 2
    s2.generals[0].hand = [peach('xh-b1'), dodge('xh-b2'), wine('xh-b3')]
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

    // 同上局面但自身血线不安全（已损失一半体力）：仍不消耗桃/闪
    const s5 = prep(145134, ['guanyinping', 'liubei', 'zhangfei'])
    s5.generals[0].hp = 2
    s5.generals[0].maxHp = 4
    s5.generals[3].hp = 2
    s5.generals[0].hand = [peach('xh-e1'), dodge('xh-e2'), slash('xh-e3', 8), trick('xh-e4')]
    const p5: any = {}
    respondSkillPickCard(s5, AI_PLAYER_ID, {
        skillId: 'guanyinping_xuehen', count: 3,
        candidateCardIds: s5.generals[0].hand.map((c) => c.id),
    } as any, 0, p5)
    check('雪恨 AI：敌方残血但自身存活有虞时不转化桃/闪',
        Array.isArray(p5.cardIds) && p5.cardIds.length > 0
        && p5.cardIds.every((id: string) => !['xh-e1', 'xh-e2'].includes(id)), p5)
}

finishChecks('第一百零七批：自矜 / 泽烈 / 摹画 / 雪恨 AI 检查')
