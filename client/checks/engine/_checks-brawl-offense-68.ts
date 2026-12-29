/**
 * 第九十批：界朱治【安国】运行期修复与 AI：
 * 修复前：第3项补闪后朱治自己摸的牌未计入“本阶段因此技能获得牌数”，超过1张仍继续第4项护甲；
 * AI 出牌候选永远只对自己发动安国，忽视队友需求；选项固定跳 3，丢失 1/2 项；
 * 安国出杀选项只取第一个敌人而非残血/手牌少的敌人。
 */
import { BasicCardName, CardSuit, Faction, ResponseType, TurnPhase } from 'sgsoffline-shared'
import { handleRespond, handleUseSkill } from '../../src/engine/game-actions'
import { respondSkillActivateConfirm } from '../../src/engine/ai-respond-branches'
import { listPlayOptions, runPlayOption } from '../../src/engine/local-ai'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks } from '../harness'
import '../../src/engine/local-ai'

console.log('[第九十批：界朱治【安国】]')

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
    for (const g of s.generals) {
        g.hp = g.maxHp; g.hand = []; g.erCards = []; g.judgeZone = []
        g.equip = {} as any
        g.skillsUsedThisTurn = []
        g.armorPoints = 0
    }
    return s
}

// 1. 安国第3项：朱治自己摸的牌计入获得牌数，超过1张中断第4项护甲
{
    const s = prep(['zhuzhi_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 130001)
    const zz = s.generals[0]
    s.activeGeneralIndex = 0
    zz.hand = []
    s.deck = [
        card('ag-d1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('ag-d2', BasicCardName.ATTACK, CardSuit.CLUB, 3),
    ] as any
    // 直接走第 3 项（自己为目标时同样计入朱治摸的牌）
    const ask: any = {
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 0,
        context: {
            skillId: 'zhuzhi_anguo', skillName: '安国',
            options: [{ action: '1' }, { action: '2' }, { action: '3' }, { action: '4' }],
            zhuzhi_anguo_ownerIndex: 0, zhuzhi_anguo_targetIndex: 0,
        },
    }
    s.pendingResponseQueue = [ask]
    handleRespond(s, zz.playerId, { action: '3' } as any)
    check('安国：第3项补闪+朱治摸牌共两张，应中断第4项护甲（修复前仍加护甲）',
        zz.hand.length === 2 && (zz.armorPoints ?? 0) === 0,
        { hand: zz.hand.map((c: any) => c.name), armor: zz.armorPoints })
}

// 2. 安国第3项目标已有闪：仅朱治摸一张（总得1张），仍继续第4项护甲
{
    const s = prep(['zhuzhi_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 130002)
    const owner = s.generals[0]
    const target = s.generals[1]
    target.hand = [card('ag-td', BasicCardName.DODGE, CardSuit.HEART, 5)] as any
    s.deck = [card('ag-od', BasicCardName.ATTACK, CardSuit.CLUB, 6)] as any
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 0,
        context: {
            skillId: 'zhuzhi_anguo', skillName: '安国',
            options: [{ action: '1' }, { action: '2' }, { action: '3' }, { action: '4' }],
            zhuzhi_anguo_ownerIndex: 0, zhuzhi_anguo_targetIndex: 1,
        },
    } as any]
    handleRespond(s, owner.playerId, { action: '3' } as any)
    check('安国：目标已有闪时仅朱治摸一张（≤1）仍可执行护甲',
        owner.hand.length === 1 && (target.armorPoints ?? 0) === 1,
        { ownerHand: owner.hand.length, armor: target.armorPoints })
}

// 3. AI 报价：优先把安国给缺闪/残血的队友，而不是永远给自己
{
    const s = prep(['zhuzhi_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 130003)
    const owner = s.generals[0]
    owner.hp = 4
    owner.hand = [
        card('ag-s1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('ag-s2', BasicCardName.ATTACK, CardSuit.SPADE, 3),
    ] as any
    const ally = s.generals[1]
    ally.hp = 2
    ally.hand = []
    s.generals[2].hand = [
        card('ag-a2', BasicCardName.DODGE, CardSuit.HEART, 4),
        card('ag-a2s', BasicCardName.ATTACK, CardSuit.SPADE, 5),
    ] as any
    const opts = listPlayOptions(s, AI_PLAYER_ID)
    const opt = opts.find((o: any) => String(o.key).includes('zhuzhi_anguo'))
    check('安国 AI：报价技能', !!opt, opts.map((o: any) => o.key))
    if (opt) {
        runPlayOption(s, AI_PLAYER_ID, opt.id)
        const ask = findPending(s, 'zhuzhi_anguo')
        check('安国 AI：优先选择缺牌/残血队友（修复前固定选自己）',
            ask?.context?.zhuzhi_anguo_targetIndex === 1,
            { target: ask?.context?.zhuzhi_anguo_targetIndex, queue: s.pendingResponseQueue.map((p: any) => p.context?.skillId) })
    }
}

// 4. AI 选项：己方已有闪但缺杀时从第 1 项起走，不再固定跳第 3 项
{
    const s = prep(['zhuzhi_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 130004)
    const owner = s.generals[0]
    const ally = s.generals[1]
    ally.hand = [card('ag-ad', BasicCardName.DODGE, CardSuit.HEART, 2)] as any
    const p1: any = {}
    respondSkillActivateConfirm(s, owner.playerId, {
        skillId: 'zhuzhi_anguo',
        options: [{ action: '1' }, { action: '2' }, { action: '3' }, { action: '4' }],
        zhuzhi_anguo_ownerIndex: 0, zhuzhi_anguo_targetIndex: 1,
    } as any, 0, p1)
    check('安国 AI：队友有闪缺杀时选第 1 项（补杀并衔接 2/3/4，修复前固定选 3）',
        p1.action === '1', p1)

    ally.hand = [
        card('ag-ad2', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('ag-as2', BasicCardName.ATTACK, CardSuit.SPADE, 3),
    ] as any
    const p2: any = {}
    respondSkillActivateConfirm(s, owner.playerId, {
        skillId: 'zhuzhi_anguo',
        options: [{ action: '1' }, { action: '2' }, { action: '3' }, { action: '4' }],
        zhuzhi_anguo_ownerIndex: 0, zhuzhi_anguo_targetIndex: 1,
    } as any, 0, p2)
    check('安国 AI：队友杀闪齐备时仍从第 1 项起走（可衔接弃牌堆装备）',
        p2.action === '1', p2)

    ally.hand = [card('ag-as3', BasicCardName.ATTACK, CardSuit.SPADE, 3)] as any
    const p3: any = {}
    respondSkillActivateConfirm(s, owner.playerId, {
        skillId: 'zhuzhi_anguo',
        options: [{ action: '1' }, { action: '2' }, { action: '3' }, { action: '4' }],
        zhuzhi_anguo_ownerIndex: 0, zhuzhi_anguo_targetIndex: 1,
    } as any, 0, p3)
    check('安国 AI：队友缺闪时优先第 3 项补闪', p3.action === '3', p3)
}

// 5. AI 安国出杀：优先残血/手牌少的敌人，而非第一个敌人
{
    const s = prep(['zhuzhi_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 130005)
    const owner = s.generals[0]
    const ally = s.generals[1]
    ally.hand = [card('ag-sl', BasicCardName.ATTACK, CardSuit.SPADE, 8)] as any
    s.generals[3].hp = 4
    s.generals[4].hp = 1
    s.generals[5].hp = 2
    const p: any = {}
    respondSkillActivateConfirm(s, owner.playerId, {
        skillId: 'zhuzhi_anguo_slash',
        options: [{ action: 'slash:3' }, { action: 'slash:4' }, { action: 'slash:5' }, { action: 'skip' }],
        zhuzhi_anguo_ownerIndex: 0, zhuzhi_anguo_targetIndex: 1,
    } as any, 0, p)
    check('安国 AI：出杀选项优先残血敌人（修复前取第一个 slash:3）',
        p.action === 'slash:4', p)
}

// 6. 人工选项与目标窗口保留
{
    const s = prep(['zhuzhi_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 130006)
    const zz = s.generals[0]
    zz.hand = []
    const res = handleUseSkill(s, zz.playerId, { skillId: 'zhuzhi_anguo', targetIndices: [1] } as any)
    const ask = findPending(s, 'zhuzhi_anguo')
    check('安国：保留人工目标与 1/2/3/4 选项窗口',
        !(res && (res as any).error) && !!ask
        && [1, 2, 3, 4].every(a => (ask?.context?.options ?? []).some((o: any) => String(o.action) === String(a))),
        { res, options: ask?.context?.options })
}

finishChecks('第九十批：界朱治【安国】')