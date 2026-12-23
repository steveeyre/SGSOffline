/**
 * 志孙权（承帆 / 镇舷）检查。
 *
 * 承帆：锁定技，开局 2 个“志”（至多 8），摸牌阶段改为获得点数为 6~5+X 的牌。
 * 镇舷：出牌阶段限 X 次重铸（X = 出牌阶段开始时的“志”数）；重铸点数与本回合上次
 * 相邻 → +1 志，否则 → -1 志；阶段结束时每有一次未用掉的次数 → 再 -1 志。
 */
import { BasicCardName, CardCategory, CardSuit, SkillType, TurnPhase } from 'sgsoffline-shared'
import { handleUseCard, handleUseSkill } from '../../src/engine/game-actions'
import { beginActionPhase, handleEndTurn } from '../../src/engine/turn-manager'
import {
    ZHI_CAP, applyZhenxianPhaseEnd, chengfanNoLimit, chengfanRange, initChengfanMarksState,
    resetZhenxianPhase, resolveChengfanDrawPhase,
} from '../../src/engine/game-actions/sunquan-zhi-skills'
import { getGeneralById } from '../../src/engine/generals'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'

console.log('[志孙权：承帆 / 镇舷]')

const slash = (id: string, value: number) => card(id, BasicCardName.ATTACK, CardSuit.SPADE, value)

function setup(marks = 2) {
    // build(humanIds, aiIds)：暖方（人类）落在 generals[3..]
    const s: any = build(['sunquan_zhi', 'liubei'], ['caocao', 'zhenji', 'guojia'])
    const g = s.generals[3]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 11
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 24 }, (_, i) =>
        card(`dk${i}`, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    g.zhiMarks = marks
    g.hand = [slash('h6', 6), slash('h7', 7), slash('h9', 9), slash('h11', 11)]
    return { s, g }
}

// ── ① 技能定义
{
    const def = getGeneralById('sunquan_zhi')!
    const chengfan = def.skills.find(sk => sk.id === 'sunquan_zhi_chengfan')!
    const zhenxian = def.skills.find(sk => sk.id === 'sunquan_zhi_zhenxian')!
    check('承帆是锁定技', chengfan.type === SkillType.LOCKED, chengfan.type)
    check('承帆文本：至多 8 个“志”、不再有准备阶段移除',
        chengfan.description.includes('至多拥有8个') && !chengfan.description.includes('准备阶段'),
        chengfan.description)
    check('镇舷文本：相邻获得 / 否则失去 / 阶段结束未用失去 / X 取阶段开始时',
        zhenxian.description.includes('否则你失去一个“志”')
        && zhenxian.description.includes('出牌阶段结束时')
        && zhenxian.description.includes('出牌阶段开始时'),
        zhenxian.description)
}

// ── ② 开局获得 2 个“志”，上限 8
{
    const { s, g } = setup(0)
    initChengfanMarksState(s)
    check('开局获得2个“志”', g.zhiMarks === 2, g.zhiMarks)
    g.zhiMarks = ZHI_CAP
    initChengfanMarksState(s)
    check('“志”不会超过上限 8', g.zhiMarks === ZHI_CAP && ZHI_CAP === 8, g.zhiMarks)
}

// ── ③ 点数区间
{
    const { g } = setup(2)
    const r = chengfanRange(g)
    check('“志”2 个时区间为 6~7', !!r && r.min === 6 && r.max === 7, r)
    g.zhiMarks = 8
    const r8 = chengfanRange(g)
    check('“志”8 个时区间为 6~13', !!r8 && r8.max === 13, r8)
    g.zhiMarks = 0
    check('“志”为 0 时没有区间', chengfanRange(g) === undefined, chengfanRange(g))
}

// ── ④ 摸牌阶段：改为获得 X 张 6~5+X 的牌
{
    const { s, g } = setup(2)
    g.hand = []
    s.deck = [
        card('a', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('b', BasicCardName.DODGE, CardSuit.HEART, 6),
        card('c', BasicCardName.DODGE, CardSuit.HEART, 7),
        card('d', BasicCardName.DODGE, CardSuit.HEART, 9),
        card('e', BasicCardName.DODGE, CardSuit.HEART, 6),
    ]
    resolveChengfanDrawPhase(s, g)
    check('承帆摸牌阶段获得 X 张区间内的牌',
        g.hand.length === 2 && g.hand.every((c: any) => c.value >= 6 && c.value <= 7),
        g.hand.map((c: any) => c.value))
    const { s: s2, g: g2 } = setup(0)
    g2.hand = []
    resolveChengfanDrawPhase(s2, g2)
    check('“志”为 0 时摸牌阶段不获得牌', g2.hand.length === 0, g2.hand.length)
}

// ── ⑤ 镇舷：X 取“出牌阶段开始时”的“志”数
{
    const { s, g } = setup(2)
    resetZhenxianPhase(s, g)
    check('出牌阶段开始时快照 X=2', g.chengfanStartZhi === 2, g.chengfanStartZhi)
    g.zhiMarks = 1 // 阶段中途掉志不改变上限
    const r1 = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'sunquan_zhi_zhenxian', cardIds: ['h6'] } as any)
    check('重铸第一次可用（不是用当前“志”数当上限）', !r1, r1)
    check('本回合第一次重铸不结算“志”', g.zhiMarks === 1, g.zhiMarks)
}

// ── ⑥ 重铸相邻 → +1，不相邻 → -1
{
    const { s, g } = setup(1)
    resetZhenxianPhase(s, g)
    g.zhiMarks = 4
    g.chengfanStartZhi = 3
    g.chengfanRecastCount = 0
    g.chengfanRecastValues = []
    g.chengfanLastRecastValue = undefined
    g.chengfanLastRecastTurn = undefined
    // 第一次：本回合还没有上次 → 不结算
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'sunquan_zhi_zhenxian', cardIds: ['h6'] } as any)
    check('第一次重铸不结算“志”（保持4）', g.zhiMarks === 4, g.zhiMarks)
    // 第二次：6 → 7 相邻 → +1
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'sunquan_zhi_zhenxian', cardIds: ['h7'] } as any)
    check('与上次相邻获得1个“志”（4→5）', g.zhiMarks === 5, g.zhiMarks)
    // 第三次：7 → 9 不相邻 → -1
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'sunquan_zhi_zhenxian', cardIds: ['h9'] } as any)
    check('与上次不相邻失去1个“志”（5→4）', g.zhiMarks === 4, g.zhiMarks)
}

// ── ⑦ 本阶段不能重铸同一点数，且次数上限为 X
{
    const { s, g } = setup(2)
    resetZhenxianPhase(s, g)
    g.hand.push(slash('h6b', 6))
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'sunquan_zhi_zhenxian', cardIds: ['h6'] } as any)
    const dup = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'sunquan_zhi_zhenxian', cardIds: ['h6b'] } as any)
    check('同一点数不能在本阶段重复重铸',
        !!dup && (dup as any).error.includes('已重铸过点数'), dup)
    // 上限 X=2：已经用了 1 次，再成功 1 次后就不许再发动
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'sunquan_zhi_zhenxian', cardIds: ['h7'] } as any)
    g.hand.push(slash('h9b', 9))
    const over = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'sunquan_zhi_zhenxian', cardIds: ['h9b'] } as any)
    check('超过本阶段的上限就不能再重铸',
        !!over && (over as any).error.includes('本阶段最多发动2次'), over)
}

// ── ⑧ 出牌阶段结束：未使用的重铸次数 → 失去“志”
{
    const { s, g } = setup(5)
    resetZhenxianPhase(s, g)
    g.zhiMarks = 5
    g.chengfanRecastCount = 1
    applyZhenxianPhaseEnd(s, g)
    check('用掉 1 次、剩 4 次未用 → 失去4个“志”', g.zhiMarks === 1, g.zhiMarks)
    const { s: s2, g: g2 } = setup(3)
    resetZhenxianPhase(s2, g2)
    g2.zhiMarks = 3
    g2.chengfanRecastCount = 0
    applyZhenxianPhaseEnd(s2, g2)
    check('一次都没用 → 失去全部“志”', g2.zhiMarks === 0, g2.zhiMarks)
    const { s: s3, g: g3 } = setup(2)
    resetZhenxianPhase(s3, g3)
    g3.chengfanRecastCount = 2
    applyZhenxianPhaseEnd(s3, g3)
    check('用满 X 次 → 不失去“志”', g3.zhiMarks === 2, g3.zhiMarks)
}

// ── ⑨ 出牌阶段不再询问准备阶段的“移除志摸牌”
{
    const { s } = setup(2)
    check('承帆不再有准备阶段询问', !findPending(s, 'sunquan_zhi_chengfan_start'), queue(s))
}

// ── ⑩ 不计入次数限制：区间外的牌
{
    const { s, g } = setup(2)
    check('区间内的牌照常计次', !chengfanNoLimit(g, card('x', BasicCardName.ATTACK, CardSuit.SPADE, 7)) === true
        && chengfanNoLimit(g, card('x', BasicCardName.ATTACK, CardSuit.SPADE, 7)) === false,
        chengfanRange(g))
    check('区间外的牌不计入次数限制', chengfanNoLimit(g, card('y', BasicCardName.ATTACK, CardSuit.SPADE, 3)), null)
    g.zhiMarks = 0
    check('没有“志”时所有牌都不计入次数限制',
        chengfanNoLimit(g, card('z', BasicCardName.ATTACK, CardSuit.SPADE, 7)), null)
}

// ── ⑪ 走真实出牌入口：区间外的【杀】不占次数
{
    const { s, g } = setup(2)
    resetZhenxianPhase(s, g)
    s.pendingResponseQueue = []
    s.attackUsedThisTurn = 1 // 已经用过一张【杀】
    g.hand = [slash('out', 3), card('dodge', BasicCardName.DODGE, CardSuit.HEART, 4)]
    const r = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'out', targetIndices: [0] } as any)
    check('区间外的【杀】不占出杀次数（不报“每回合最多使用1张杀”）',
        !r || !(r as any).error?.includes('最多使用'), r)
    check('区间外的【杀】不计入次数', (s.attackUsedThisTurn ?? 0) === 1, s.attackUsedThisTurn)
}

// ── ⑫ 真实流程：出牌阶段开始记 X，阶段结束按未使用次数掉“志”
{
    const { s, g } = setup(2)
    s.turnPhase = TurnPhase.DRAW
    s.pendingResponseQueue = []
    beginActionPhase(s, g)
    s.pendingResponseQueue = []
    check('出牌阶段开始时记录 X（走 beginActionPhase）',
        g.chengfanStartZhi === 2 && s.turnPhase === TurnPhase.ACTION,
        `${g.chengfanStartZhi}/${s.turnPhase}`)
    handleEndTurn(s, HUMAN_PLAYER_ID)
    check('一次都没重铸就结束出牌阶段 → 失去全部“志”', g.zhiMarks === 0, g.zhiMarks)
}

void CardCategory

finishChecks('志孙权检查')
