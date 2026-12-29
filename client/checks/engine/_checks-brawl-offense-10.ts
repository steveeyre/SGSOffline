/**
 * 乱斗池非族系第三十三批·菜刀/多刀主题（SP文鸯 / 伍孚 / 吴景）
 * 攻略规则见 docs/handbook/annotations/groups/{wenyang_sp,wufu,wujing}.json。
 */
import { BasicCardName, CardCategory, CardSuit, Faction, ResponseType, TrickCardName, TurnPhase } from 'sgsoffline-shared'
import { respondChooseTarget, respondSkillActivateConfirm, respondSkillPickCard } from '../../src/engine/ai-respond-branches'
import { aiPlayOne } from '../../src/engine/local-ai-play'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks } from '../harness'

console.log('[乱斗池非族系第三十三批·菜刀/多刀主题（SP文鸯/伍孚/吴景）]')

function prep(aiIds: string[], enemyIds: string[], seed: number) {
    const s = build(enemyIds, aiIds, seed)
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = seed
    s.roundSerial = 1
    s.pendingResponseQueue = []
    s.discard = []
    s.log = []
    s.attackUsedThisTurn = 0
    s.slashUsedThisTurn = 0
    for (const g of s.generals) {
        g.hp = g.maxHp; g.hand = []; g.erCards = []; g.judgeZone = []
        g.chained = false; g.usedLimitedSkills = []; g.acquiredSkills = []
        g.liubingTurn = undefined; g.wufuJuekaiLocked = undefined
        g.wufuJuekaiPhaseKey = undefined; g.skillsUsedThisTurn = []
    }
    s.pindian = undefined
    return s
}

function deckCards(n: number, prefix: string) {
    const out: any[] = []
    for (let i = 0; i < n; i++) out.push(card(`${prefix}-${i}`, BasicCardName.ATTACK, CardSuit.CLUB, (i % 13) + 1))
    return out
}

// ── SP文鸯·覆阵：卖血安全线 ──
{
    const s = prep(['wenyang_sp', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9701)
    const wy = s.generals[0]
    wy.hp = 2; wy.maxHp = 4
    wy.hand = [card('wy-dodge', BasicCardName.DODGE, CardSuit.HEART, 2)] as any
    const payload: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, { skillId: 'wenyang_sp_fuzhen' } as any, 0, payload)
    check('覆阵 AI：2 血且手里没有桃时放弃（残血不硬开，避免失血后被集火带走）',
        payload.action === 'decline', payload)
}

{
    const s = prep(['wenyang_sp', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9702)
    const wy = s.generals[0]
    wy.hp = 2; wy.maxHp = 4
    wy.hand = [card('wy-peach', BasicCardName.PEACH, CardSuit.HEART, 1)] as any
    const payload: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, { skillId: 'wenyang_sp_fuzhen' } as any, 0, payload)
    check('覆阵 AI：2 血但有桃兜底时确认发动', payload.action === 'confirm', payload)

    wy.hp = 3
    wy.hand = []
    const payload2: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, { skillId: 'wenyang_sp_fuzhen' } as any, 0, payload2)
    check('覆阵 AI：3 血安全线以上时确认发动', payload2.action === 'confirm', payload2)
}

// ── SP文鸯·覆阵：秘密目标选最想压血的敌人（残血、手牌少优先），不挑手牌最多的赌空 ──
{
    const s = prep(['wenyang_sp', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9703)
    s.generals[3].hp = 4
    s.generals[3].hand = deckCards(5, 'wy-e3') as any
    s.generals[5].hp = 1
    s.generals[5].hand = deckCards(1, 'wy-e5') as any
    const payload: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'wenyang_sp_fuzhen_secret', candidateIndices: [3, 5],
    } as any, 0, payload)
    check('覆阵秘密目标 AI：选最想压血的残血/少手牌敌人（5号），而非手牌最多的目标',
        payload.targetIndex === 5, payload)
}

// ── SP文鸯·覆阵：多目标优先带横置敌人 ──
{
    const s = prep(['wenyang_sp', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9704)
    s.generals[3].hp = 4
    s.generals[4].hp = 2
    s.generals[5].hp = 4
    s.generals[5].chained = true
    const payload: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'wenyang_sp_fuzhen_target', candidateIndices: [3, 4, 5], maxPicks: 3,
    } as any, 0, payload)
    check('覆阵目标 AI：横置（可被雷属性传导）的敌人排在最前，铺满三名敌人',
        Array.isArray(payload.targetIndices) && payload.targetIndices[0] === 5 && payload.targetIndices.length === 3,
        payload)
}

// ── 伍孚·忠锷：状态好找敌方手牌最少选对爆；残血找队友摸牌 ──
{
    const s = prep(['wufu', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9705)
    const wf = s.generals[0]
    wf.hp = 4
    s.generals[1].hand = deckCards(3, 'wf-a1') as any
    s.generals[3].hand = deckCards(3, 'wf-e3') as any
    s.generals[4].hand = deckCards(1, 'wf-e4') as any
    s.generals[5].hand = deckCards(2, 'wf-e5') as any
    const payload: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'wufu_zhonge_target', wufu_zhonge_owner: 0, candidateIndices: [1, 3, 4, 5],
    } as any, 0, payload)
    check('忠锷选目标 AI：满血状态好时找敌方手牌最少的 4 号对爆，而不是挑队友',
        payload.targetIndex === 4, payload)

    wf.hp = 2
    const payload2: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'wufu_zhonge_target', wufu_zhonge_owner: 0, candidateIndices: [1, 3, 4, 5],
    } as any, 0, payload2)
    check('忠锷选目标 AI：残血状态差时找队友（1号）选摸牌稳过牌',
        payload2.targetIndex === 1, payload2)
}

// ── 伍孚·忠锷：自己选项按目标阵营（敌方对爆 2 / 队友摸牌 1）；对方选项跟随以拒绝额外执行 ──
{
    const s = prep(['wufu', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9706)
    const payloadEnemy: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'wufu_zhonge_self', wufu_zhonge_owner: 0, wufu_zhonge_target: 3,
    } as any, 0, payloadEnemy)
    check('忠锷自己选项 AI：目标是敌方时选「对爆」(2) 压血线',
        payloadEnemy.action === '2', payloadEnemy)

    const payloadAlly: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'wufu_zhonge_self', wufu_zhonge_owner: 0, wufu_zhonge_target: 1,
    } as any, 0, payloadAlly)
    check('忠锷自己选项 AI：目标是队友时选「摸牌」(1)',
        payloadAlly.action === '1', payloadAlly)

    const otherEnemy: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'wufu_zhonge_other', wufu_zhonge_owner: 0, wufu_zhonge_target: 3,
        wufu_zhonge_selfChoice: '2',
    } as any, 3, otherEnemy)
    check('忠锷对方选项 AI：敌方伍孚选对爆(2)时同样选对爆(2)，不让伍孚对爆额外多执行一次',
        otherEnemy.action === '2', otherEnemy)
}

// ── 伍孚·忠锷：残血 AI 出牌直接找队友发动（而非固定首个敌人） ──
{
    const s = prep(['wufu', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9707)
    const wf = s.generals[0]
    wf.hp = 2; wf.maxHp = 4
    wf.hand = [
        card('wf-d1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('wf-d2', BasicCardName.DODGE, CardSuit.HEART, 3),
    ] as any
    s.deck = deckCards(6, 'wf-deck') as any
    const played = aiPlayOne(s, AI_PLAYER_ID)
    const pending: any = s.pendingResponseQueue[0]
    check('忠锷 AI：2 血时出牌阶段对队友（1号）发动，而非对敌人对爆',
        played === true && pending?.type === ResponseType.SKILL_ACTIVATE_CONFIRM
            && pending?.context?.skillId === 'wufu_zhonge_self'
            && pending?.context?.wufu_zhonge_target === 1,
        { played, pendingType: pending?.type, ctx: pending?.context })
}

// ── 吴景·合击：只对敌人接刀，队友目标不追刀 ──
{
    const s = prep(['wujing', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9708)
    const wj = s.generals[0]
    wj.hand = [card('hj-atk', BasicCardName.ATTACK, CardSuit.SPADE, 7)] as any
    const foePayload: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'wujing_heji', wujing_heji_targetIndex: 3, wujing_heji_cardIds: ['hj-atk'],
    } as any, 0, foePayload)
    check('合击 AI：目标是敌方时确认接刀',
        foePayload.action === 'confirm', foePayload)

    const allyPayload: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'wujing_heji', wujing_heji_targetIndex: 1, wujing_heji_cardIds: ['hj-atk'],
    } as any, 0, allyPayload)
    check('合击 AI：目标是队友时不接刀（避免追刀打己方）',
        allyPayload.action === 'decline', allyPayload)
}

// ── 吴景·合击：优先用实体【杀】/【决斗】触发（非转化牌才摸红牌），不拿低价值转化牌凑 ──
{
    const s = prep(['wujing', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9709)
    const wj = s.generals[0]
    wj.hand = [
        card('hj-dodge', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('hj-slash', BasicCardName.ATTACK, CardSuit.SPADE, 9),
        card('hj-duel', TrickCardName.DUEL, CardSuit.CLUB, 2, CardCategory.TRICK),
    ] as any
    const payload: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'wujing_heji', count: 1, mode: 'use',
        candidateCardIds: ['hj-dodge', 'hj-slash', 'hj-duel'],
        wujing_heji_targetIndex: 3,
    } as any, 0, payload)
    check('合击选牌 AI：优先挑实体【杀】/【决斗】（非转化牌可随机摸红牌），不挑低价值【闪】转化',
        Array.isArray(payload.cardIds) && payload.cardIds.length === 1
            && payload.cardIds[0] !== 'hj-dodge',
        payload)
}

finishChecks('乱斗池非族系第三十三批·菜刀/多刀主题（SP文鸯/伍孚/吴景）')