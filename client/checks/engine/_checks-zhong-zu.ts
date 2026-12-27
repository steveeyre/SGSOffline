/**
 * 族钟氏 4 组（族钟会 / 族钟毓 / 族钟繇 / 族钟琰）攻略内化断言。
 *
 * 覆盖本批按攻略补/改的偏差：挟术与保族的横置限制、虚拟伤害牌识别、
 * 捷谏对自己使用的牌补目标、承启用牌记账与承启②选摸牌角色、诫厉选牌交换与空牌堆仍可观看、
 * 以及对应的 AI 取舍。
 */
import { BasicCardName, CardCategory, CardSuit, ResponseType, TrickCardName, TurnPhase, TrickType } from 'sgsoffline-shared'
import { card, check, buildMatch as build, findPending, finishChecks, queue } from '../harness'
import { pendingCtx } from '../../src/engine/pending-context'
import { virtualCardRegistry } from '../../src/engine/game-actions/base'
import { dealDamage, handleRespond, handleUseCard, handleUseSkill } from '../../src/engine/game-actions'
import { triggerJieliEnd } from '../../src/engine/game-actions/skill-hooks'
import { aiRespond } from '../../src/engine/local-ai'
import { AI_PLAYER_ID } from '../../src/engine/local-match'

console.log('[族钟氏攻略内化]')

{
    // 挟术：已处于连环状态不能再触发；虚拟伤害牌也能识别牌名字数
    const s = build(['zhonghui_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 9301)
    const zh = s.generals[3]
    const foe = s.generals[0]
    s.turnSerial = 70
    s.pendingResponseQueue = []
    zh.hp = 3
    zh.hand = [card('xs-h1', BasicCardName.DODGE, CardSuit.DIAMOND, 2)]
    zh.chained = true
    s.discard.push(card('xs-c1', BasicCardName.ATTACK, CardSuit.SPADE, 6))
    dealDamage(s, foe, zh, 1, 'xs-c1')
    check('挟术：已横置时不能再触发', !findPending(s, 'zhonghui_zu_xieshu'),
        s.pendingResponseQueue.map(p => pendingCtx(p).skillId))
    // 解除横置后，虚拟伤害牌（承启等）同样按牌名字数触发
    zh.chained = false
    s.pendingResponseQueue = []
    virtualCardRegistry.set('virt-zs-xieshu', card('virt-zs-xieshu', BasicCardName.ATTACK, CardSuit.SPADE, 7))
    dealDamage(s, foe, zh, 1, 'virt-zs-xieshu')
    check('挟术：虚拟牌造成的伤害同样可触发',
        !!findPending(s, 'zhonghui_zu_xieshu'),
        s.pendingResponseQueue.map(p => pendingCtx(p).skillId))
    virtualCardRegistry.delete('virt-zs-xieshu')
}

{
    // 惶汗：虚拟伤害牌同样识别牌名字数
    const s = build(['zhongyu_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 9302)
    const zy = s.generals[3]
    const foe = s.generals[0]
    s.turnSerial = 71
    s.pendingResponseQueue = []
    zy.hp = 2
    zy.hand = [card('hh-v-h', BasicCardName.DODGE, CardSuit.CLUB, 3)]
    virtualCardRegistry.set('virt-zs-huanghan', card('virt-zs-huanghan', TrickCardName.DISMANTLE, CardSuit.SPADE, 6))
    dealDamage(s, foe, zy, 1, 'virt-zs-huanghan')
    check('惶汗：虚拟牌造成的伤害同样可触发',
        !!findPending(s, 'zhongyu_zu_huanghan'),
        s.pendingResponseQueue.map(p => pendingCtx(p).skillId))
    virtualCardRegistry.delete('virt-zs-huanghan')
}

{
    // 保族：濒死目标已横置时无法发动（令其横置不成立）
    const s = build(['zhongyao_zu', 'zhonghui_zu', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 9303)
    const target = s.generals[4]
    const foe = s.generals[0]
    s.turnSerial = 72
    s.pendingResponseQueue = []
    target.hp = 1
    target.chained = true
    s.discard.push(card('bz-c', BasicCardName.ATTACK, CardSuit.SPADE, 9))
    dealDamage(s, foe, target, 1, 'bz-c')
    const baozuAsk = s.pendingResponseQueue.find(
        p => String(pendingCtx(p).skillId ?? '').endsWith('_baozu'))
    check('保族：目标已横置时不再询问发动', !baozuAsk,
        s.pendingResponseQueue.map(p => pendingCtx(p).skillId))
}

{
    // 捷谏：桃、酒、无中生有等只指定自己的牌也能补自己（引擎的 targetIndices 可能为空）
    const s = build(['zhongyu_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 9304)
    const zy = s.generals[3]
    s.turnSerial = 73
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.pendingResponseQueue = []
    zy.usedCardsTurnNoResponse = 0
    zy.usedCardNamesThisTurn = []
    zy.hp = 2
    zy.hand = [card('jj-peach', BasicCardName.PEACH, CardSuit.HEART, 4)]
    s.deck = Array.from({ length: 8 }, (_, i) => card('jjd-n' + i, BasicCardName.DODGE, CardSuit.CLUB, i + 2))
    handleUseCard(s, zy.playerId, { cardId: 'jj-peach', targetIndices: [] } as any)
    const jjAsk = findPending(s, 'zhongyu_zu_jiejian')
    const jjCands = ((jjAsk?.context as any)?.candidateIndices ?? [])
    check('捷谏：使用【桃】时目标按包含自己处理（给出自己作为候选）',
        !!jjAsk && jjCands.includes(3), jjCands)
    const handBefore = zy.hand.length
    handleRespond(s, zy.playerId, { targetIndex: 3 } as any)
    check('捷谏：可选择自己摸牌', zy.hand.length === handBefore + 1,
        `${handBefore} -> ${zy.hand.length}`)
}

{
    // 承启：使用后记入本回合用过的牌名，供诫厉 Y 与后续承启排除牌名使用
    const s = build(['zhongyao_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 9305)
    const zy = s.generals[3]
    const foe = s.generals[0]
    const ally = s.generals[4]
    s.turnSerial = 74
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 10 }, (_, i) => card('cqd-g' + i, BasicCardName.DODGE, CardSuit.CLUB, i + 2))
    zy.usedCardNamesThisTurn = []
    zy.usedCardsTurnNoResponse = 0
    zy.hand = [
        card('cq-g1', TrickCardName.DUEL, CardSuit.CLUB, 6, CardCategory.TRICK, { trickType: 'instant' }),
        card('cq-g2', TrickCardName.FIRE_ATTACK, CardSuit.DIAMOND, 7, CardCategory.TRICK, { trickType: 'instant' }),
    ]
    foe.hand = [card('foe-g1', BasicCardName.DODGE, CardSuit.HEART, 9)]
    handleUseSkill(s, zy.playerId, { skillId: 'zhongyao_zu_chengqi', cardIds: ['cq-g1', 'cq-g2'] } as any)
    handleRespond(s, zy.playerId, { action: String(TrickCardName.DISMANTLE) } as any)
    handleRespond(s, zy.playerId, { targetIndex: 0 } as any)
    const drawAsk = findPending(s, 'zhongyao_zu_chengqi_draw')
    check('承启：牌名字数等于 X 时先询问由谁摸牌', !!drawAsk, queue(s))
    handleRespond(s, zy.playerId, { targetIndex: 3 } as any)
    check('承启：使用的虚拟牌名记入本回合用过的牌名',
        (zy.usedCardNamesThisTurn ?? []).includes(String(TrickCardName.DISMANTLE))
        && (zy.usedCardsTurnNoResponse ?? 0) === 1,
        `${zy.usedCardNamesThisTurn}/${zy.usedCardsTurnNoResponse}`)
    // 诫厉 Y 取本回合使用牌的最大牌名字数：承启用过 4 字的过河拆桥，Y 应为 4
    s.pendingResponseQueue = []
    s.negateWindow = undefined
    ally.hand = [card('jl-g1', TrickCardName.DISMANTLE, CardSuit.CLUB, 5)]
    triggerJieliEnd(s, zy)
    const jlAsk = findPending(s, 'zhongyao_zu_jieli')
    check('诫厉：Y 计入承启使用的牌名字数（4字）',
        !!jlAsk && (jlAsk.context as any).zhongyao_zu_jieli_maxNameLength === 4,
        (jlAsk?.context as any)?.zhongyao_zu_jieli_maxNameLength)
}

{
    // 诫厉：牌堆为空时仍可发动观看（只是没有可交换的牌）
    const s = build(['zhongyao_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 9306)
    const zy = s.generals[3]
    const ally = s.generals[4]
    s.turnSerial = 75
    s.turnPhase = TurnPhase.TURN_END
    s.activeGeneralIndex = 3
    s.pendingResponseQueue = []
    s.deck = []
    zy.usedCardNamesThisTurn = [String(TrickCardName.DISMANTLE)]
    ally.hand = [card('jl-empty', TrickCardName.DISMANTLE, CardSuit.CLUB, 6)]
    triggerJieliEnd(s, zy)
    check('诫厉：牌堆为空时仍给出观看询问', !!findPending(s, 'zhongyao_zu_jieli'), queue(s))
}

{
    // 观骨 AI：选择观看牌数时优先匹配自己手里能凑啸咏首次的字数
    const s = build(['caocao', 'guojia', 'zhenji'], ['zhongyan_zu', 'huatuo', 'sunquan'], 9307)
    const zy = s.generals[0]
    s.turnSerial = 76
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    s.pendingResponseQueue = []
    zy.guanguYang = true
    zy.guanguUsedTurn = undefined
    zy.hand = [card('ai-gg-k', BasicCardName.ATTACK, CardSuit.SPADE, 8)]
    s.deck = Array.from({ length: 4 }, (_, i) => card('ai-gg-d' + i, BasicCardName.DODGE, CardSuit.CLUB, i + 2))
    handleUseSkill(s, AI_PLAYER_ID, { skillId: 'zhongyan_zu_guangu', cardIds: [], targetIndices: [], useCard: false } as any)
    aiRespond(s, AI_PLAYER_ID)
    check('观骨·AI：手里有1字牌时选看1张以凑啸咏',
        zy.guanguViewedCount === 1,
        zy.guanguViewedCount)
}

{
    // 承启 AI：有牌名字数恰好等于 X 的牌名时优先选它（能额外摸一张）
    const s = build(['caocao', 'guojia', 'zhenji'], ['zhongyao_zu', 'huatuo', 'sunquan'], 9308)
    const zy = s.generals[0]
    s.turnSerial = 77
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 10 }, (_, i) => card('ai-cq-d' + i, BasicCardName.DODGE, CardSuit.CLUB, i + 2))
    zy.usedCardNamesThisTurn = []
    zy.hand = [
        card('ai-cq-1', TrickCardName.DUEL, CardSuit.CLUB, 6, CardCategory.TRICK, { trickType: 'instant' }),
        card('ai-cq-2', TrickCardName.FIRE_ATTACK, CardSuit.DIAMOND, 7, CardCategory.TRICK, { trickType: 'instant' }),
    ]
    handleUseSkill(s, AI_PLAYER_ID, { skillId: 'zhongyao_zu_chengqi', cardIds: ['ai-cq-1', 'ai-cq-2'] } as any)
    aiRespond(s, AI_PLAYER_ID)
    check('承启·AI：X=4 时优先选4字牌名并进入承启②摸牌选择',
        !!findPending(s, 'zhongyao_zu_chengqi_draw'),
        s.pendingResponseQueue.map(p => pendingCtx(p).skillId))
}

{
    // 惶汗 AI：摸1弃2的亏本且手牌不充裕时不发动；摸4弃1的赚牌发动
    const s = build(['caocao', 'guojia', 'zhenji'], ['zhongyu_zu', 'huatuo', 'sunquan'], 9309)
    const zy = s.generals[0]
    s.turnSerial = 78
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    zy.maxHp = 3
    zy.hp = 1
    zy.hand = [card('ai-hh-1', BasicCardName.DODGE, CardSuit.CLUB, 2)]
    s.deck = Array.from({ length: 10 }, (_, i) => card('ai-hh-d' + i, BasicCardName.PEACH, CardSuit.HEART, i + 3))
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 0,
        context: {
            skillId: 'zhongyu_zu_huanghan', skillName: '惶汗',
            description: '摸1张，弃2张',
            zhongyu_zu_huanghan_drawCount: 1,
            zhongyu_zu_huanghan_discard: 2,
        },
    }]
    aiRespond(s, AI_PLAYER_ID)
    check('惶汗·AI：残血摸1弃2且手牌不充裕时不发动',
        (zy.huanghanCount ?? 0) === 0, zy.huanghanCount)
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 0,
        context: {
            skillId: 'zhongyu_zu_huanghan', skillName: '惶汗',
            description: '摸4张，弃1张',
            zhongyu_zu_huanghan_drawCount: 4,
            zhongyu_zu_huanghan_discard: 1,
        },
    }]
    aiRespond(s, AI_PLAYER_ID)
    check('惶汗·AI：摸4弃1时发动', (zy.huanghanCount ?? 0) === 1, zy.huanghanCount)
}

{
    // 诫厉 AI：从观看牌里挑价值最低的交换，而不是把好牌换走
    const s = build(['caocao', 'guojia', 'zhenji'], ['zhongyao_zu', 'huatuo', 'sunquan'], 9310)
    const zy = s.generals[0]
    const ally = s.generals[1]
    s.turnSerial = 79
    s.turnPhase = TurnPhase.TURN_END
    s.activeGeneralIndex = 0
    ally.hand = [
        card('ai-jl-hi', TrickCardName.DISMANTLE, CardSuit.CLUB, 6),
        card('ai-jl-lo', BasicCardName.ATTACK, CardSuit.SPADE, 2),
    ]
    s.deck = Array.from({ length: 5 }, (_, i) => card('ai-jl-d' + i, BasicCardName.DODGE, CardSuit.HEART, i + 2))
    s.pendingResponseQueue = [
        {
            type: ResponseType.SKILL_PICK_CARD,
            targetGeneralIndex: 0,
            context: {
                skillId: 'zhongyao_zu_jieli_pick', skillName: '诫厉',
                description: '选择至多1张牌名字数最大的手牌交换',
                count: 1, minCount: 0, maxCount: 1, mode: 'jieli',
                candidateCardIds: ['ai-jl-hi', 'ai-jl-lo'],
                zhongyao_zu_jieli_targetIndex: 1,
                zhongyao_zu_jieli_maxSwap: 1,
            },
        },
        {
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: 2,
            context: { skillId: 'test_hold', skillName: '占位', description: '测试占位' },
        },
    ]
    aiRespond(s, AI_PLAYER_ID)
    check('诫厉·AI：从观看牌中挑牌交换（不再因候选不属于自己而放弃）',
        ['ai-jl-hi', 'ai-jl-lo'].includes(s.deck[0]?.id)
        && ally.hand.some((c: any) => c.id === 'ai-jl-d0'),
        `${s.deck[0]?.id}/${ally.hand.map((c: any) => c.id)}`)
}

finishChecks('族钟氏攻略内化')