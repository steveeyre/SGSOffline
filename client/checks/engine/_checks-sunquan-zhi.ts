/**
 * 志孙权（承帆 / 镇舷）检查。
 *
 * 承帆：锁定技，开局 2 个“志”（至多 8），摸牌阶段改为获得点数为 6~5+X 的牌。
 * 镇舷：出牌阶段限 X 次重铸（X = 出牌阶段开始时的“志”数）；重铸点数与本阶段已重铸过的
 * 点数相同 → +1 志；与本阶段上次重铸点数相邻 → 可失去 1 志并使用此牌（无距离和次数限制）。
 */
import { BasicCardName, CardCategory, CardSuit, ResponseType, SkillType, TrickCardName, TurnPhase } from 'sgsoffline-shared'
import { handleRespond, handleUseCard, handleUseSkill } from '../../src/engine/game-actions'
import { beginActionPhase, handleEndTurn } from '../../src/engine/turn-manager'
import {
    ZHI_CAP, applyZhenxianPhaseEnd, chengfanNoLimit, chengfanRange, initChengfanMarksState,
    resetZhenxianPhase, resolveChengfanDrawPhase,
} from '../../src/engine/game-actions/sunquan-zhi-skills'
import { getGeneralById } from '../../src/engine/generals'
import { HUMAN_PLAYER_ID, AI_PLAYER_ID } from '../../src/engine/local-match'
import { respondChooseTarget, respondSkillActivateConfirm } from '../../src/engine/ai-respond-branches'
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
    check('承帆文本：最多 8 个“志”、不再有准备阶段移除',
        chengfan.description.includes('最多拥有8个') && !chengfan.description.includes('准备阶段'),
        chengfan.description)
    check('镇舷文本：同点数获得 / 相差1 使用 / 无距离和次数限制',
        zhenxian.description.includes('点数相同')
        && zhenxian.description.includes('点数相差1')
        && zhenxian.description.includes('无距离和次数限制')
        && zhenxian.description.includes('当你重铸一张牌时')
        && !zhenxian.description.includes('以此法重铸')
        && !zhenxian.description.includes('出牌阶段结束时'),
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

// ── ⑥ 同点数获得“志”，相邻可失去1志并使用此牌
{
    const { s, g } = setup(3)
    resetZhenxianPhase(s, g)
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'sunquan_zhi_zhenxian', cardIds: ['h6'] } as any)
    check('第一次重铸不结算“志”（保持3）', g.zhiMarks === 3, g.zhiMarks)
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'sunquan_zhi_zhenxian', cardIds: ['h7'] } as any)
    const useAsk = s.pendingResponseQueue.find((p: any) => p.context?.skillId === 'sunquan_zhi_zhenxian_use')
    check('与上次重铸点数相邻 → 询问是否失去1志并使用此牌', !!useAsk, queue(s))
    check('使用由玩家确认前不先扣志', g.zhiMarks === 3, g.zhiMarks)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('确认失去1个“志”（3→2）', g.zhiMarks === 2, g.zhiMarks)
    const tgtAsk = s.pendingResponseQueue.find((p: any) => p.type === ResponseType.SKILL_CHOOSE_TARGET
        && p.context?.skillId === 'sunquan_zhi_zhenxian_target')
    const zxCands: number[] = tgtAsk?.context?.candidateIndices ?? []
    check('镇舷使用【杀】时由玩家选择目标（不再自动挑第一个目标）',
        !!tgtAsk && zxCands.includes(0) && zxCands.includes(1) && zxCands.includes(2) && zxCands.includes(4),
        `${JSON.stringify(tgtAsk?.context ?? null)} ${queue(s)}`)
    check('玩家选目标前牌尚未使用', !s.discard.some((c: any) => c.id === 'h7'),
        s.discard.map((c: any) => c.id))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 2 } as any)
    check('玩家选定目标后才使用重铸的牌（进入弃牌堆）', s.discard.some((c: any) => c.id === 'h7'),
        s.discard.map((c: any) => c.id))
    check('镇舷选定的目标收到结算询问或伤害',
        s.log.some((l: any) => l.text.includes('志孙权') && l.text.includes('使用♠7【杀】')),
        s.log.map((l: any) => l.text).join(' | '))
    // 同点数重复重铸 → 获得1个“志”
    const { s: s2, g: g2 } = setup(2)
    resetZhenxianPhase(s2, g2)
    g2.hand.push(slash('h6b', 6))
    handleUseSkill(s2, HUMAN_PLAYER_ID, { skillId: 'sunquan_zhi_zhenxian', cardIds: ['h6'] } as any)
    handleUseSkill(s2, HUMAN_PLAYER_ID, { skillId: 'sunquan_zhi_zhenxian', cardIds: ['h6b'] } as any)
    check('同一点数可在本阶段重复重铸并获得1个“志”（2→3）', g2.zhiMarks === 3, g2.zhiMarks)
}

// ── ⑦ 次数上限为 X（X 为出牌阶段开始时的“志”数）
{
    const { s, g } = setup(2)
    resetZhenxianPhase(s, g)
    g.pendingResponseQueue = s.pendingResponseQueue = []
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'sunquan_zhi_zhenxian', cardIds: ['h6'] } as any)
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'sunquan_zhi_zhenxian', cardIds: ['h7'] } as any)
    if (s.pendingResponseQueue.length > 0) handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    g.hand.push(slash('h9b', 9))
    const over = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'sunquan_zhi_zhenxian', cardIds: ['h9b'] } as any)
    check('超过本阶段的上限就不能再重铸',
        !!over && (over as any).error.includes('本阶段最多发动2次'), over)
}

// ── ⑧ 出牌阶段结束：不再因未使用次数扣除“志”
{
    const { s, g } = setup(5)
    resetZhenxianPhase(s, g)
    g.zhiMarks = 5
    g.chengfanRecastCount = 1
    applyZhenxianPhaseEnd(s, g)
    check('用掉 1 次、剩 4 次未用 → 不失去“志”', g.zhiMarks === 5, g.zhiMarks)
    const { s: s2, g: g2 } = setup(3)
    resetZhenxianPhase(s2, g2)
    g2.zhiMarks = 3
    g2.chengfanRecastCount = 0
    applyZhenxianPhaseEnd(s2, g2)
    check('一次都没用 → 也不失去“志”', g2.zhiMarks === 3, g2.zhiMarks)
}

// ── ⑨ 出牌阶段不再询问准备阶段的“移除志摸牌”
{
    const { s } = setup(2)
    check('承帆不再有准备阶段询问', !findPending(s, 'sunquan_zhi_chengfan_start'), queue(s))
}

// ── ⑩ 不再有“区间外不计次数限制”
{
    const { s: _s, g } = setup(2)
    check('区间内的牌照常计次（旧不计次数规则已移除）',
        chengfanNoLimit(g, card('x', BasicCardName.ATTACK, CardSuit.SPADE, 7)) === false,
        chengfanRange(g))
    check('区间外的牌也不再有免次数效果', chengfanNoLimit(g, card('y', BasicCardName.ATTACK, CardSuit.SPADE, 3)) === false, null)
    g.zhiMarks = 0
    check('没有“志”时也没有免次数效果',
        chengfanNoLimit(g, card('z', BasicCardName.ATTACK, CardSuit.SPADE, 7)) === false, null)
}

// ── ⑪ 走真实出牌入口：区间外的【杀】照常占用次数
{
    const { s, g } = setup(2)
    resetZhenxianPhase(s, g)
    s.pendingResponseQueue = []
    s.attackUsedThisTurn = 1 // 已经用过一张【杀】
    g.hand = [slash('out', 3), card('dodge', BasicCardName.DODGE, CardSuit.HEART, 4)]
    const r = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'out', targetIndices: [0] } as any)
    check('区间外的【杀】照常占出杀次数（报“每回合最多使用1张杀”）',
        !!r && (r as any).error.includes('最多使用'), r)
    check('被拒后出杀次数不变', (s.attackUsedThisTurn ?? 0) === 1, s.attackUsedThisTurn)
}

// ── ⑫ 真实流程：出牌阶段开始记 X，阶段结束不再扣“志”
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
    check('一次都没重铸就结束出牌阶段 → 不失去“志”', g.zhiMarks === 2, g.zhiMarks)
}

// ── ⑬ 镇舷：只能响应的牌（【无懈可击】/【闪】）重铸相邻时不询问是否使用
{
    const { s, g } = setup(3)
    resetZhenxianPhase(s, g)
    g.hand = [slash('zx-10', 10),
        card('zx-negate', TrickCardName.NEGATE, CardSuit.SPADE, 11, CardCategory.TRICK)]
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'sunquan_zhi_zhenxian', cardIds: ['zx-10'] } as any)
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'sunquan_zhi_zhenxian', cardIds: ['zx-negate'] } as any)
    check('镇舷重铸【无懈可击】相邻：不询问是否失去“志”使用',
        !s.pendingResponseQueue.some((p: any) => p.context?.skillId === 'sunquan_zhi_zhenxian_use'),
        queue(s))
    check('镇舷重铸【无懈可击】日志仍记录点数相邻',
        s.log.some((l: any) => l.text.includes('重铸♠J【无懈可击】') && l.text.includes('相邻')),
        s.log.map((l: any) => l.text).join(' | '))

    const { s: s2, g: g2 } = setup(3)
    resetZhenxianPhase(s2, g2)
    g2.hand = [slash('zx-10b', 10),
        card('zx-dodge', BasicCardName.DODGE, CardSuit.HEART, 9)]
    handleUseSkill(s2, HUMAN_PLAYER_ID, { skillId: 'sunquan_zhi_zhenxian', cardIds: ['zx-10b'] } as any)
    handleUseSkill(s2, HUMAN_PLAYER_ID, { skillId: 'sunquan_zhi_zhenxian', cardIds: ['zx-dodge'] } as any)
    check('镇舷重铸【闪】相邻：不询问是否失去“志”使用',
        !s2.pendingResponseQueue.some((p: any) => p.context?.skillId === 'sunquan_zhi_zhenxian_use'),
        queue(s2))
}

// ── ⑦ 镇舷重铸【桃】：按牌规则只能对自己使用，不能选受伤队友当桃目标 ──
{
    const { s, g } = setup(3)
    resetZhenxianPhase(s, g)
    g.hp = g.maxHp - 1
    s.generals[4].hp = s.generals[4].maxHp - 1
    const allyHp = s.generals[4].hp
    g.hand = [slash('zx-p6', 6), card('zx-peach', BasicCardName.PEACH, CardSuit.HEART, 7)]
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'sunquan_zhi_zhenxian', cardIds: ['zx-p6'] } as any)
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'sunquan_zhi_zhenxian', cardIds: ['zx-peach'] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('镇舷重铸【桃】：不弹出选目标窗口（只能对自己使用）',
        !s.pendingResponseQueue.some((p: any) => p.type === ResponseType.SKILL_CHOOSE_TARGET
            && p.context?.skillId === 'sunquan_zhi_zhenxian_target'), queue(s))
    check('镇舷重铸【桃】：回复的是志孙权自己，受伤队友不回复',
        g.hp === g.maxHp - 1 + 1 && s.generals[4].hp === allyHp,
        `self=${g.hp}/${g.maxHp} ally=${s.generals[4].hp}/${s.generals[4].maxHp}`)
}

// ── 镇舷 AI：按实际使用的牌选目标（桃只给自己，进攻牌给敌人） ──
{
    const s: any = build(['caocao', 'zhenji', 'guojia'], ['sunquan_zhi', 'liubei', 'machao'], 9711)
    s.generals[0].hp = s.generals[0].maxHp - 1
    s.generals[0].hand = [card('zx-ai-peach', BasicCardName.PEACH, CardSuit.HEART, 6)]
    const peachPayload: any = { action: 'decline' }
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'sunquan_zhi_zhenxian_target',
        sunquan_zhi_zhenxian_cardId: 'zx-ai-peach',
        candidateIndices: [0, 1, 2],
    } as any, 0, peachPayload)
    check('镇舷 AI：视【桃】只选自己，不选受伤队友/敌人', peachPayload.targetIndex === 0, JSON.stringify(peachPayload))
    // 自己不在候选（例如自己满血而受伤队友在）时放弃，不能把桃给队友
    const peachAllyOnly: any = { action: 'decline' }
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'sunquan_zhi_zhenxian_target',
        sunquan_zhi_zhenxian_cardId: 'zx-ai-peach',
        candidateIndices: [1, 2],
    } as any, 0, peachAllyOnly)
    check('镇舷 AI：自己不在候选时放弃【桃】而不是给队友', peachAllyOnly.action === 'decline' && peachAllyOnly.targetIndex === undefined, JSON.stringify(peachAllyOnly))

    s.generals[0].hand = [card('zx-ai-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.generals[3].hp = 3
    s.generals[4].hp = 1
    s.generals[5].hp = 2
    const slashPayload: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'sunquan_zhi_zhenxian_target',
        sunquan_zhi_zhenxian_cardId: 'zx-ai-slash',
        candidateIndices: [1, 3, 4, 5],
    } as any, 0, slashPayload)
    check('镇舷 AI：进攻牌优先残血敌人而不是队友/首个候选', slashPayload.targetIndex === 4, JSON.stringify(slashPayload))
}

// ── 镇舷 AI：志余量足/重铸牌是进攻牌且有敌可打才发动；志=1 的废牌不耗 ──
{
    const s: any = build(['caocao', 'zhenji', 'guojia'], ['sunquan_zhi', 'liubei', 'machao'], 9712)
    const z = s.generals[3]
    z.zhiMarks = 1
    s.discard = [card('zx-use-dodge', BasicCardName.DODGE, CardSuit.HEART, 9)]
    const lowMarkJunk: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'sunquan_zhi_zhenxian_use', sunquan_zhi_zhenxian_cardId: 'zx-use-dodge',
    } as any, 3, lowMarkJunk)
    check('镇舷 AI：志=1 且重铸牌是闪时不发动', lowMarkJunk.action !== 'confirm', JSON.stringify(lowMarkJunk))

    z.zhiMarks = 2
    const enoughMarks: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'sunquan_zhi_zhenxian_use', sunquan_zhi_zhenxian_cardId: 'zx-use-dodge',
    } as any, 3, enoughMarks)
    check('镇舷 AI：志余量足（≥2）时确认发动', enoughMarks.action === 'confirm', JSON.stringify(enoughMarks))

    z.zhiMarks = 1
    s.discard = [card('zx-use-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    const slashHasFoe: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'sunquan_zhi_zhenxian_use', sunquan_zhi_zhenxian_cardId: 'zx-use-slash',
    } as any, 3, slashHasFoe)
    check('镇舷 AI：志=1 但重铸牌是杀且有敌人时发动', slashHasFoe.action === 'confirm', JSON.stringify(slashHasFoe))
}

void CardCategory

finishChecks('志孙权检查')
