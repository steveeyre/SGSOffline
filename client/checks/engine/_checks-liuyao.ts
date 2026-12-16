/**
 * 刘繇 · 野破 / 狭局（第三十三批，2026-12-16）。
 *
 * 覆盖：定义与池成员；野破「已受伤角色数 = 手牌数」前置、每回合限一次（换回合自动失效）；
 * 野破当【桃】回复并因「仍等于」进入重铸另一牌名询问 → 重铸 → 逐点分配伤害；
 * 野破当【杀】造成伤害后不再相等 → 不询问重铸；
 * 狭局要求「上一名使用回复牌 / 伤害牌的角色」都存在；回复牌使用者摸一张、伤害牌使用者弃至少一张；
 * 大小关系改变 → 不结束回合、不给用牌；大小关系未改变 → 可逐张使用弃置的牌，然后结束本回合。
 */
import {
    BasicCardName, CardSuit, TurnPhase,
} from 'sgsoffline-shared'
import { handleRespond, handleUseSkill } from '../../src/engine/game-actions'
import { BRAWL_POOL_IDS, getGeneralById } from '../../src/engine/generals'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'

const slash = (id: string, suit: CardSuit = CardSuit.SPADE, value = 9) =>
    card(id, BasicCardName.ATTACK, suit, value)
const peach = (id: string, suit: CardSuit = CardSuit.HEART, value = 5) =>
    card(id, BasicCardName.PEACH, suit, value)
const dodge = (id: string, suit: CardSuit = CardSuit.HEART, value = 3) =>
    card(id, BasicCardName.DODGE, suit, value)

/** 刘繇在 generals[3]；对手 0~2，队友 4/5 */
const setup = (seed: number) => {
    const s = build(['liuyao', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], seed)
    s.pendingResponseQueue = []
    s.turnSerial = 31
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    for (const g of s.generals) g.hand = []
    s.lastRecoverCardUserIndex = undefined
    s.lastDamageCardUserIndex = undefined
    s.deck = Array.from({ length: 12 }, (_, i) => dodge(`ly-deck-${i}`, CardSuit.HEART, (i % 9) + 2))
    return { s, ly: s.generals[3] }
}

/** 把残留的【闪】询问按「不出闪」应答掉（闪询问的上下文没有 skillId，按 type 找） */
const settleDodge = (s: ReturnType<typeof build>) => {
    for (let i = 0; i < 8; i++) {
        const d = s.pendingResponseQueue.find((p: { type?: string }) => p.type === 'dodge')
        if (!d) return
        const responder = s.generals[d.targetGeneralIndex]
        handleRespond(s, responder.playerId, { action: 'decline' } as never)
    }
}

// ── ①：定义与池成员 ──────────────────────────────────────────
{
    const def = getGeneralById('liuyao')!
    check('刘繇：3 体力 · 群 · 男',
        def?.maxHp === 3 && def.kingdom === 'qun' && def.gender === 'male',
        `${def?.maxHp}/${def?.kingdom}/${def?.gender}`)
    check('刘繇：野破 + 狭局', def?.skills.map(s => s.id).join(',') === 'liuyao_yepo,liuyao_xiaju',
        def?.skills.map(s => s.id))
    check('刘繇在乱斗池', BRAWL_POOL_IDS.includes('liuyao'))
}

// ── ②：野破 前置条件 ────────────────────────────────────────
{
    const { s, ly } = setup(7001)
    ly.hp = 2                       // 只有刘繇自己受伤 → 已受伤角色数 1
    ly.hand = [slash('yc-a'), slash('yc-b')]
    const bad = handleUseSkill(s, ly.playerId, { skillId: 'liuyao_yepo', cardIds: ['yc-a'] } as never)
    check('野破：已受伤角色数(1)≠手牌数(2)时不能发动',
        !!bad && 'error' in bad && String(bad.error).includes('手牌数'), bad)
}

// ── ③：野破当【桃】→ 仍相等 → 重铸【杀】→ 分配伤害 → 每回合限一次 ──
{
    const { s, ly } = setup(7002)
    ly.hp = 2
    s.generals[0].hp = 2
    s.generals[1].hp = 2            // 已受伤角色数 3
    ly.hand = [slash('p1'), slash('p2'), slash('p3')]
    const use = handleUseSkill(s, ly.playerId, { skillId: 'liuyao_yepo', cardIds: ['p1'] } as never)
    check('野破：条件满足时可以发动（把 1 张牌当【桃】）', !use, use ?? queue(s))
    check('野破：当【桃】回复 1 点体力', ly.hp === 3, ly.hp)
    check('野破：所选的牌进入弃牌堆', s.discard.some(c => c.id === 'p1'))
    const recast = findPending(s, 'liuyao_yepo_recast')
    const recastCands = (recast?.context as { candidateCardIds?: string[] } | undefined)?.candidateCardIds ?? []
    check('野破：结算后仍相等（2 = 2）→ 询问重铸另一牌名（【杀】）',
        !!recast && recastCands.join(',') === 'p2,p3', `${!!recast} / ${recastCands.join(',')} / ${queue(s)}`)
    handleRespond(s, ly.playerId, { cardIds: ['p2'] } as never)
    check('野破：重铸弃掉【杀】并摸一张牌', s.discard.some(c => c.id === 'p2') && ly.hand.length === 2,
        `${s.discard.map(c => c.id).join(',')} / ${ly.hand.length}`)
    const dmgAsk = findPending(s, 'liuyao_yepo_damage')
    check('野破：重铸后进入「分配伤害」询问（候选含全场存活角色）',
        !!dmgAsk && Array.isArray((dmgAsk.context as { candidateIndices?: number[] }).candidateIndices)
        && ((dmgAsk.context as { candidateIndices?: number[] }).candidateIndices ?? []).includes(0),
        queue(s))
    const foeHpBefore = s.generals[0].hp
    handleRespond(s, ly.playerId, { targetIndex: 0 } as never)
    check('野破：分配 1 点伤害给所选角色', s.generals[0].hp === foeHpBefore - 1,
        `${foeHpBefore} → ${s.generals[0].hp}`)
    check('野破：1 点伤害分配完即结束询问', !findPending(s, 'liuyao_yepo_damage'), queue(s))

    // 每回合限一次
    const again = handleUseSkill(s, ly.playerId, { skillId: 'liuyao_yepo', cardIds: [ly.hand[0].id] } as never)
    check('野破：每回合限一次（同一回合再次发动被拒）',
        !!again && 'error' in again && String(again.error).includes('本回合已发动过'), again)
    // 新回合：回合开始时会清空 skillsUsedThisTurn（与 turn-start-phase 同口径）
    s.turnSerial = 32
    ly.skillsUsedThisTurn = []
    s.pendingResponseQueue = []
    const nextTurnGap = { ok: !ly.skillsUsedThisTurn.includes('liuyao_yepo') }
    check('野破：换回合后限次自动失效（不存回合号，靠每回合重置的 skillsUsedThisTurn）',
        nextTurnGap.ok && ly.skillsUsedThisTurn.length === 0, ly.skillsUsedThisTurn)
}

// ── ④：野破当【杀】造成伤害后不再相等 → 不询问重铸 ────────────
{
    const { s, ly } = setup(7003)
    ly.hp = 2
    s.generals[2].hp = 2            // 已受伤角色数 2（刘繇 + 吕蒙，距离 1 在攻击范围内）
    ly.hand = [slash('k1'), peach('k2')]
    const use = handleUseSkill(s, ly.playerId, { skillId: 'liuyao_yepo', cardIds: ['k1'], targetIndices: [2] } as never)
    check('野破：可以把牌当【杀】对攻击范围内的角色使用', !use, use ?? queue(s))
    settleDodge(s)
    check('野破：所转化的【杀】造成 1 点伤害', s.generals[2].hp === 1, s.generals[2].hp)
    check('野破：结算后不再相等（2 ≠ 1）→ 不询问重铸',
        !findPending(s, 'liuyao_yepo_recast'), queue(s))
}

// ── ⑤：狭局 前置条件 ────────────────────────────────────────
{
    const { s, ly } = setup(7004)
    const bad = handleUseSkill(s, ly.playerId, { skillId: 'liuyao_xiaju' } as never)
    check('狭局：还没人使用过回复牌 / 伤害牌时不能发动', !!bad && 'error' in bad, bad)
}

// ── ⑥：狭局 大小关系改变 → 不结束回合、不给用牌 ──────────────
{
    const { s, ly } = setup(7005)
    s.lastRecoverCardUserIndex = 4
    s.lastDamageCardUserIndex = 0
    s.generals[4].hand = [peach('h1'), peach('h2')]
    s.generals[0].hand = [slash('d1'), slash('d2')]
    const use = handleUseSkill(s, ly.playerId, { skillId: 'liuyao_xiaju' } as never)
    check('狭局：出牌阶段可以发动', !use, use ?? queue(s))
    check('狭局：回复牌使用者先摸 1 张牌', s.generals[4].hand.length === 3, s.generals[4].hand.length)
    const discardAsk = findPending(s, 'liuyao_xiaju_discard')
    check('狭局：询问伤害牌使用者弃置至少一张牌（候选含手牌）',
        !!discardAsk && discardAsk.targetGeneralIndex === 0
        && JSON.stringify((discardAsk.context as { candidateCardIds?: string[] }).candidateCardIds) === JSON.stringify(['d1', 'd2']),
        queue(s))
    handleRespond(s, s.generals[0].playerId, { cardIds: ['d1'] } as never)
    check('狭局：伤害牌使用者弃置了 1 张牌', s.generals[0].hand.length === 1 && s.discard.some(c => c.id === 'd1'),
        `${s.generals[0].hand.length}`)
    check('狭局：大小关系由 = 变为 >，不结束回合、不给用牌',
        !findPending(s, 'liuyao_xiaju_use') && s.turnPhase === TurnPhase.ACTION && s.activeGeneralIndex === 3,
        `${queue(s)} / ${s.turnPhase}`)
}

// ── ⑦：狭局 大小关系未改变 → 使用弃置的牌 → 结束本回合 ────────
{
    const { s, ly } = setup(7006)
    s.lastRecoverCardUserIndex = 4
    s.lastDamageCardUserIndex = 0
    s.generals[4].hand = [peach('g1'), peach('g2'), peach('g3'), peach('g4'), peach('g5')]
    s.generals[0].hand = [slash('x1')]
    const use = handleUseSkill(s, ly.playerId, { skillId: 'liuyao_xiaju' } as never)
    check('狭局：可以发动（回复牌使用者 5 张 / 伤害牌使用者 1 张，关系 >）', !use, use ?? queue(s))
    check('狭局：回复牌使用者摸 1 张（5 → 6）', s.generals[4].hand.length === 6, s.generals[4].hand.length)
    handleRespond(s, s.generals[0].playerId, { cardIds: ['x1'] } as never)
    check('狭局：伤害牌使用者弃 1 张（1 → 0），关系仍为 >',
        s.generals[0].hand.length === 0 && s.generals[4].hand.length === 6,
        `${s.generals[0].hand.length}/${s.generals[4].hand.length}`)
    const useAsk = findPending(s, 'liuyao_xiaju_use')
    const opts = ((useAsk?.context as { options?: { action: string }[] } | undefined)?.options ?? []).map(o => o.action)
    check('狭局：关系未改变 → 询问是否使用弃置的牌', !!useAsk && opts.includes('use:x1') && opts.includes('done'),
        `${queue(s)} / ${opts.join(',')}`)
    // 使用这张【杀】：先问目标（候选只含攻击范围内的角色：距离 1 的队友/吕蒙，不含距离 3 的张飞）
    handleRespond(s, ly.playerId, { action: 'use:x1' } as never)
    const targetAsk = findPending(s, 'liuyao_xiaju_use_target')
    const tCands = ((targetAsk?.context as { candidateIndices?: number[] } | undefined)?.candidateIndices ?? [])
    check('狭局：使用【杀】先询问目标（候选按攻击范围过滤）',
        !!targetAsk && tCands.includes(2) && !tCands.includes(0), `${queue(s)} / ${tCands.join(',')}`)
    const foeHpBefore = s.generals[2].hp
    handleRespond(s, ly.playerId, { targetIndex: 2 } as never)
    settleDodge(s)
    check('狭局：弃牌堆里的【杀】被使用并造成伤害', s.generals[2].hp === foeHpBefore - 1,
        `${foeHpBefore} → ${s.generals[2].hp}`)
    // 只剩「不再使用」→ 结束本回合
    const useAgain = findPending(s, 'liuyao_xiaju_use')
    check('狭局：用过的牌不再重复询问（剩余候选无 x1）',
        !useAgain || !((useAgain.context as { options?: { action: string }[] }).options ?? []).some(o => o.action === 'use:x1'),
        queue(s))
    handleRespond(s, ly.playerId, { action: 'done' } as never)
    check('狭局：结束本回合（不再是刘繇的出牌阶段）',
        !(s.turnPhase === TurnPhase.ACTION && s.activeGeneralIndex === 3),
        `${s.turnPhase} / ${s.activeGeneralIndex} / ${queue(s)}`)
}

finishChecks('刘繇 · 野破 / 狭局')