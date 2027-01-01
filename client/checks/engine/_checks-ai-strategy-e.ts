import { Faction, TurnPhase, GamePhase, BasicCardName, CardSuit, CardCategory, TrickCardName } from 'sgsoffline-shared'
import { buildMatch as mk, card, check, finishChecks } from '../harness'
import { aiPlayOne } from '../../src/engine/local-ai-play'
import { aiState } from '../../src/engine/local-ai-state'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { respondChooseTarget } from '../../src/engine/ai-respond-targets'
import { respondSkillActivateConfirm } from '../../src/engine/ai-respond-branches'
import { pickSkillOption } from '../../src/engine/ai-skill-option'

/**
 * AI 策略增强 E：报价候选里的目标选择。
 *
 * 这批只修「按座次/威胁顺位挑第一个有牌目标」的简单口径：拆牌/换牌/逼弃类技能
 * 本就该优先挑牌最多的敌人；红/黑牌转化【火攻】的两支原来挂了一条 keepValue ≤ 3
 * 的死线（保留值最低也有 30 上下），整支永不报价。
 * 夹具固定手牌与血量，不依赖随机。
 */

function fixture(owner: string, mates: string[], foes: string[]): any {
    const s: any = mk(foes, [owner, ...mates], 7)
    s.phase = GamePhase.PLAYING
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.attackUsedThisTurn = 0
    s.pendingResponseQueue = []
    s.deck = []
    for (const g of s.generals) { g.hp = g.maxHp; g.hand = [] }
    return s
}

function optionsOf(s: any): any[] {
    aiState.collectedPlayOptions = null
    aiPlayOne(s, AI_PLAYER_ID, true)
    return aiState.collectedPlayOptions ?? []
}

function targetOf(opts: any[], key: string): number | undefined {
    return opts.find((o: any) => o.key === key)?.act?.targetIndices?.[0]
}

const slash = (id: string, suit: CardSuit, v: number) => card(id, BasicCardName.ATTACK, suit, v)
const dodge = (id: string, suit: CardSuit, v: number) => card(id, BasicCardName.DODGE, suit, v)
const peach = (id: string, suit: CardSuit, v: number) => card(id, BasicCardName.PEACH, suit, v)
const draw = (id: string, suit: CardSuit, v: number) => card(id, TrickCardName.DRAW_TWO, suit, v, CardCategory.TRICK)

// 督粮（李严）：从敌人处拿一张牌，应挑牌最多的敌人，而不是威胁顺位上第一个有牌的。
{
    const s = fixture('liyan', ['sunquan', 'zhenji'], ['caocao', 'guojia', 'machao'])
    // 3 号位四张，4 号位一张；威胁顺位上 4 号位（主公）排在前面，旧口径会先拿 4 号位。
    s.generals[3].hand = [slash('dl3a', CardSuit.SPADE, 7), dodge('dl3b', CardSuit.HEART, 2), peach('dl3c', CardSuit.HEART, 3), draw('dl3d', CardSuit.HEART, 8)]
    s.generals[4].hand = [slash('dl4a', CardSuit.SPADE, 7)]
    s.generals[5].hand = []
    s.generals[0].hand = [slash('dlo', CardSuit.SPADE, 5)]
    const opts = optionsOf(s)
    check('督粮：优先拿走手牌最多的敌人（3 号位四张）',
        targetOf(opts, 'liyan_duliang') === 3,
        opts.map((o: any) => `${o.key}:${JSON.stringify(o.act?.targetIndices ?? [])}`))
}

// 过论（SP庞统）：与敌人换一张牌，应挑手牌最多的敌人。
{
    const s = fixture('pangtong_sp', ['sunquan', 'zhenji'], ['caocao', 'guojia', 'machao'])
    s.generals[3].hand = []
    s.generals[4].hand = [slash('gl4a', CardSuit.SPADE, 7), dodge('gl4b', CardSuit.HEART, 2), peach('gl4c', CardSuit.HEART, 3)]
    s.generals[5].hand = [slash('gl5a', CardSuit.CLUB, 6)]
    s.generals[0].hand = [slash('glo', CardSuit.SPADE, 5)]
    const opts = optionsOf(s)
    check('过论：优先换手牌最多的敌人（4 号位三张）',
        targetOf(opts, 'pangtong_sp_guolun') === 4,
        opts.map((o: any) => `${o.key}:${JSON.stringify(o.act?.targetIndices ?? [])}`))
}

// 刃掣（谋祝融）：逼敌人弃一张牌，应挑牌最多的敌人。
{
    const s = fixture('zhurong_mou', ['sunquan', 'zhenji'], ['caocao', 'guojia', 'machao'])
    s.generals[3].hand = []
    s.generals[4].hand = [slash('rc4a', CardSuit.SPADE, 7), dodge('rc4b', CardSuit.HEART, 2), peach('rc4c', CardSuit.HEART, 3), draw('rc4d', CardSuit.HEART, 8)]
    s.generals[5].hand = [slash('rc5a', CardSuit.CLUB, 6)]
    s.generals[0].hand = [slash('rco', CardSuit.SPADE, 5), dodge('rcod', CardSuit.HEART, 2)]
    const opts = optionsOf(s)
    check('刃掣：优先逼手牌最多的敌人弃牌（4 号位四张）',
        targetOf(opts, 'zhurong_mou_renche') === 4,
        opts.map((o: any) => `${o.key}:${JSON.stringify(o.act?.targetIndices ?? [])}`))
}

// 魄袭（神甘宁）：对手牌不少于三张的敌人发动，应挑其中手牌最多的。
{
    const s = fixture('ganning_shen', ['sunquan', 'zhenji'], ['caocao', 'guojia', 'machao'])
    s.generals[3].hand = [slash('px3a', CardSuit.SPADE, 7), dodge('px3b', CardSuit.HEART, 2), peach('px3c', CardSuit.HEART, 3), draw('px3d', CardSuit.HEART, 8)]
    s.generals[4].hand = [slash('px4a', CardSuit.SPADE, 7), dodge('px4b', CardSuit.HEART, 2), peach('px4c', CardSuit.HEART, 3)]
    s.generals[5].hand = []
    s.generals[0].hand = [slash('pxo', CardSuit.SPADE, 5), dodge('pxod', CardSuit.HEART, 2)]
    const opts = optionsOf(s)
    check('魄袭：优先打 ≥3 手牌中最多的敌人（3 号位四张）',
        targetOf(opts, 'ganning_shen_poxi') === 3,
        opts.map((o: any) => `${o.key}:${JSON.stringify(o.act?.targetIndices ?? [])}`))
}

// 火计（界卧龙诸葛）：红牌当【火攻】。旧口径挂了 keepValue ≤ 3 的死线（保留值最低也在 30 上下），
// 整支永不报价；目标也只取攻击范围内第一个敌人，可能打到空手牌的人（火攻需要目标有手牌）。
{
    const s = fixture('wolong_jie', ['sunquan', 'zhenji'], ['caocao', 'guojia', 'machao'])
    s.generals[3].hand = []
    s.generals[4].hand = []
    s.generals[5].hand = [slash('hj5a', CardSuit.HEART, 6)]
    s.generals[0].hand = [card('hjo', TrickCardName.PEACH_GARDEN, CardSuit.HEART, 3, CardCategory.TRICK)]
    const opts = optionsOf(s)
    check('火计：有红色手牌时会报价，并选有手牌的敌人（5 号位）',
        targetOf(opts, 'wolong_huoji') === 5,
        opts.map((o: any) => `${o.key}:${JSON.stringify(o.act?.targetIndices ?? [])}`))
}

// 谬焰（王瓘）：黑牌当【火攻】。同样的 keepValue ≤ 3 死线让整支永不报价；目标按座次取第一个有手牌的。
{
    const s = fixture('wangguan', ['sunquan', 'zhenji'], ['caocao', 'guojia', 'machao'])
    s.generals[3].hand = []
    s.generals[4].hand = [slash('my4a', CardSuit.SPADE, 7), dodge('my4b', CardSuit.CLUB, 2)]
    s.generals[5].hand = [slash('my5a', CardSuit.CLUB, 6)]
    s.generals[0].hand = [card('myo', TrickCardName.IRON_CHAIN, CardSuit.CLUB, 2, CardCategory.TRICK)]
    const opts = optionsOf(s)
    check('谬焰：有黑色手牌时会报价，并优先换手牌多的敌人（4 号位两张）',
        targetOf(opts, 'wangguan_miaoyan') === 4,
        opts.map((o: any) => `${o.key}:${JSON.stringify(o.act?.targetIndices ?? [])}`))
}

// 劫营（神甘宁）：AI 交营目标——高牌量弱威胁敌人 > 多刀/缺牌队友；无合适目标放弃（留营）
{
    const jyCtx = (cands: number[]) => ({ skillId: 'ganning_shen_jieying_give', candidateIndices: cands } as any)
    // ① 两个敌人都有牌：选牌多得多的（不再按座次拿第一个敌人）
    const s1 = fixture('ganning_shen', ['sunquan', 'zhenji'], ['caocao', 'guojia', 'machao'])
    s1.generals[1].hand = []
    s1.generals[2].hand = []
    s1.generals[3].hand = [dodge('jy-e3a', CardSuit.HEART, 2)]
    s1.generals[4].hand = Array.from({ length: 9 }, (_, i) => dodge('jy-e4' + i, CardSuit.CLUB, (i % 9) + 1))
    s1.generals[5].hand = []
    const p1: any = {}
    respondChooseTarget(s1, AI_PLAYER_ID, jyCtx([1, 2, 3, 4, 5]), 0, p1)
    check('劫营 AI：优先把手牌更多的敌人作为交营目标（4 号位 9 张）',
        p1.targetIndex === 4, p1)
    // ② 没有合适敌人，但有缺牌/多刀队友 → 交给队友
    const s2 = fixture('ganning_shen', ['sunquan', 'zhenji'], ['caocao', 'guojia', 'machao'])
    s2.generals[1].hand = [slash('jy-a1a', CardSuit.SPADE, 7), slash('jy-a1b', CardSuit.CLUB, 8)]
    s2.generals[2].hand = [dodge('jy-a2a', CardSuit.HEART, 2), dodge('jy-a2b', CardSuit.HEART, 3), dodge('jy-a2c', CardSuit.HEART, 4), dodge('jy-a2d', CardSuit.HEART, 5)]
    for (const i of [3, 4, 5]) s2.generals[i].hand = []
    const p2: any = {}
    respondChooseTarget(s2, AI_PLAYER_ID, jyCtx([1, 2, 3, 4, 5]), 0, p2)
    check('劫营 AI：无合适敌人时交给多刀队友（1 号位），不强行塞给手牌少的敌人',
        p2.targetIndex === 1, p2)
    // ③ 敌人全空手、队友满手无杀 → 放弃，把营留给自己
    const s3 = fixture('ganning_shen', ['sunquan', 'zhenji'], ['caocao', 'guojia', 'machao'])
    for (const i of [1, 2]) {
        s3.generals[i].hand = Array.from({ length: 4 }, (_, j) => dodge(`jy3-a${i}-${j}`, CardSuit.HEART, 2 + j))
    }
    for (const i of [3, 4, 5]) s3.generals[i].hand = []
    const p3: any = {}
    respondChooseTarget(s3, AI_PLAYER_ID, jyCtx([1, 2, 3, 4, 5]), 0, p3)
    check('劫营 AI：没有合适目标时放弃（营留给自己），不再默认塞给第一个敌人',
        p3.action === 'decline' && p3.targetIndex === undefined, p3)
}

// 义襄（陶谦）：无代价摸自己没有的基本牌，AI 不再落默认放弃
{
    const s = fixture('taoqian', ['sunquan', 'zhenji'], ['caocao', 'guojia', 'machao'])
    const tyPayload: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'taoqian_yixiang',
        options: [{ action: 'confirm' }, { action: 'decline' }],
        taoqian_yixiang_owner: 0,
    } as any, 0, tyPayload)
    check('义襄 AI：纯收益摸基本牌确认发动', tyPayload.action === 'confirm', tyPayload)
}

// 偏宠 / 尊位（闪郭照）：AI 不能永远放弃偏宠，也不能把尊位目标交给默认兜底
{
    const s = fixture('guozhao_shan', ['sunquan', 'zhenji'], ['caocao', 'guojia', 'machao'])
    s.generals[0].pianchongRed = 2
    s.generals[0].pianchongBlack = 0
    const pcYes: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'guozhao_shan_pianchong',
        options: [{ action: 'yes' }, { action: 'no' }],
    } as any, 0, pcYes)
    check('偏宠 AI：单色计数≥2 时发动判定', pcYes.action === 'yes', pcYes)
    s.generals[0].pianchongRed = 1
    s.generals[0].pianchongBlack = 0
    const pcNo: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'guozhao_shan_pianchong',
        options: [{ action: 'yes' }, { action: 'no' }],
    } as any, 0, pcNo)
    check('偏宠 AI：单色仅 1 张时不赌空判定', pcNo.action === 'no', pcNo)

    const zs = fixture('guozhao_shan', ['sunquan', 'zhenji'], ['caocao', 'guojia', 'machao'])
    const zo = zs.generals[0]
    zo.hp = 2; zo.maxHp = 4; zo.hand = [dodge('zw-o', CardSuit.HEART, 2)]
    zs.generals[1].hp = 4; zs.generals[1].maxHp = 4; zs.generals[1].hand = [dodge('zw-a', CardSuit.HEART, 3)]
    const foeEq = { weapon: { id: 'zw-w' }, armor: { id: 'zw-a2' }, horseMinus: { id: 'zw-h' } }
    ;(zs.generals[3] as any).equip = foeEq
    zs.generals[3].hand = [dodge('zw-e1', CardSuit.CLUB, 4), dodge('zw-e2', CardSuit.CLUB, 5)]
    const zwPayload: any = {}
    respondChooseTarget(zs, AI_PLAYER_ID, {
        skillId: 'guozhao_shan_zunwei_target',
        candidateIndices: [1, 2, 3, 4, 5],
    } as any, 0, zwPayload)
    check('尊位 AI：目标选择优先能搬 3 件敌方装备的角色，而非默认首个敌人/队友',
        zwPayload.targetIndex === 3, zwPayload)
    const zwOpt = pickSkillOption(zs, zo as any, zo.playerId, 'guozhao_shan_zunwei_opt', [
        { action: 'opt1', label: '摸牌差' }, { action: 'opt2', label: '搬装备' }, { action: 'opt3', label: '回体力' },
    ], { guozhao_shan_zunwei_target: 3 })
    check('尊位 AI：对 3 装备敌人优先搬装备（opt2）', zwOpt === 'opt2', zwOpt)
    // 己方残血高上限目标：回体力收益最高
    const zs2 = fixture('guozhao_shan', ['sunquan', 'zhenji'], ['caocao', 'guojia', 'machao'])
    const zo2 = zs2.generals[0]
    zo2.hp = 1; zo2.maxHp = 4; zo2.hand = [dodge('zw2-o', CardSuit.HEART, 2)]
    zs2.generals[1].hp = 1; zs2.generals[1].maxHp = 4
    zs2.generals[1].hand = [dodge('zw2-a', CardSuit.HEART, 3)]
    zs2.generals[1].hp = 4
    zs2.generals[1].hand = [dodge('zw2-a1', CardSuit.HEART, 3), dodge('zw2-a2', CardSuit.HEART, 4)]
    const zwOpt2 = pickSkillOption(zs2, zo2 as any, zo2.playerId, 'guozhao_shan_zunwei_opt', [
        { action: 'opt1', label: '摸牌差' }, { action: 'opt3', label: '回体力' },
    ], { guozhao_shan_zunwei_target: 1 })
    check('尊位 AI：残血时对高体力目标优先回体力（opt3）', zwOpt2 === 'opt3', zwOpt2)
}

finishChecks('AI 策略增强 E')
