/**
 * 赵云（诈夺）检查：npm run check --workspace=client
 *
 * 诈夺分三段结算：取牌 → 视为【杀】 → 另一名角色视为【决斗】。
 * 后两段靠 autoExecute 标记排队，所以这里按引擎的真实顺序一步步驱动队列，
 * 顺带验证「结算期临时继承技能」（tempSkills）在执行中被看见、收尾后被清掉。
 *
 * 座次：0 曹操 / 1 甄姬 / 2 郭嘉 / 3 赵云 / 4 孙权 / 5 华佗。
 * 2 与 4 都紧邻 3，取这两家的牌后【杀】不会被距离卡掉。
 */
import { BasicCardName, CardSuit, ResponseType } from 'sgsoffline-shared'
import { BRAWL_POOL_IDS, getGeneralById } from '../../src/engine/generals'
import { generalHasSkill } from '../../src/engine/skill-state'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { handleRespond } from '../../src/engine/game-actions'
import { runEndPhaseSkills } from '../../src/engine/turn-end-phase'
import { buildMatch as build, card, check, finishChecks } from '../harness'

const deckOf = (n: number, tag = 'zd') => Array.from({ length: n }, (_, i) =>
    card(`${tag}${i}`, BasicCardName.ATTACK, CardSuit.SPADE, (i % 9) + 1))

const zdTable = (seed: number) => {
    const s = build(['zhaoyun', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], seed)
    s.turnSerial = 1
    s.roundSerial = 1
    s.activeGeneralIndex = 3
    s.deck = deckOf(40)
    s.generals[2].hand = [card('g1', BasicCardName.ATTACK, CardSuit.SPADE, 5),
        card('g2', BasicCardName.DODGE, CardSuit.HEART, 6)]
    s.generals[4].hand = [card('q1', BasicCardName.DODGE, CardSuit.DIAMOND, 7),
        card('q2', BasicCardName.PEACH, CardSuit.HEART, 8)]
    s.generals[3].hand = [card('z1', BasicCardName.ATTACK, CardSuit.CLUB, 9)]
    return s
}

const pendingIds = (s: ReturnType<typeof zdTable>) =>
    s.pendingResponseQueue.map(p => (p as { context?: { skillId?: string } }).context?.skillId)

/** 只留指定 skillId 的那条询问，方便逐个阶段驱动 */
const keepOnly = (s: ReturnType<typeof zdTable>, skillId: string) => {
    s.pendingResponseQueue = s.pendingResponseQueue.filter(p =>
        (p as { context?: { skillId?: string } }).context?.skillId === skillId)
}

console.log('[赵云：池与定义]')
{
    check('乱斗池包含赵云', BRAWL_POOL_IDS.includes('zhaoyun'))
    const def = getGeneralById('zhaoyun')
    check('赵云有诈夺', !!def && def.skills.some(s => s.id === 'zhaoyun_zhaduo'))
    check('诈夺是结束阶段技能', !!def
        && def.skills.some(s => s.id === 'zhaoyun_zhaduo' && s.trigger === 'on_turn_end'))
}

console.log('[诈夺：结束阶段询问]')
{
    const s = zdTable(7001)
    runEndPhaseSkills(s, s.generals[3])
    check('结束阶段询问诈夺', pendingIds(s).includes('zhaoyun_zhaduo'), pendingIds(s).join(','))

    const s2 = zdTable(7002)
    s2.generals[2].hand = []
    s2.generals[4].hand = []
    s2.generals[5].hand = [card('h1', BasicCardName.ATTACK, CardSuit.SPADE, 3)]
    runEndPhaseSkills(s2, s2.generals[3])
    check('可获牌的其他角色不足两名时不询问', !pendingIds(s2).includes('zhaoyun_zhaduo'))
}

console.log('[诈夺：取牌与选人]')
{
    const s = zdTable(7003)
    runEndPhaseSkills(s, s.generals[3])
    keepOnly(s, 'zhaoyun_zhaduo')

    const before = s.generals[3].hand.length
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    const choose = s.pendingResponseQueue[0] as unknown as { type: string; context: { skillId: string; multi?: boolean } }
    check('确认后进入选人阶段', choose?.type === ResponseType.SKILL_CHOOSE_TARGET
        && choose.context.skillId === 'zhaoyun_zhaduo', JSON.stringify(choose?.context))
    check('选人阶段是多选', choose?.context.multi === true)

    const err = handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [2] } as any)
    check('只选一名角色被拒绝', !!(err && (err as { error?: string }).error))
    check('被拒绝后询问仍在', s.pendingResponseQueue.length > 0)

    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [2, 4] } as any)
    // 现在对每名目标依次弹人工选牌：先郭嘉、再孙权
    check('诈夺：先对第一名目标弹人工选牌', pendingIds(s).includes('zhaoyun_zhaduo_pick'), pendingIds(s).join(','))
    const pick1 = handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['g1'] } as any)
    check('诈夺：第一名目标的牌已获得', !(pick1 && (pick1 as { error?: string }).error), pick1)
    const pick2 = handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['q1'] } as any)
    check('诈夺：第二名目标的牌已获得', !(pick2 && (pick2 as { error?: string }).error), pick2)
    check('从两名角色各获得一张牌', s.generals[3].hand.length === before + 2,
        `${before} -> ${s.generals[3].hand.length}`)
    const slashAsk = s.pendingResponseQueue[0] as unknown as { type: string; context: { skillId: string; candidateIndices: number[] } }
    check('随后选择承受【杀】的角色', slashAsk?.type === ResponseType.SKILL_CHOOSE_TARGET
        && slashAsk.context.skillId === 'zhaoyun_zhaduo_slash', JSON.stringify(slashAsk?.context))
    check('候选就是刚取牌的两人', JSON.stringify(slashAsk?.context?.candidateIndices) === '[2,4]',
        JSON.stringify(slashAsk?.context?.candidateIndices))
}

console.log('[诈夺：结算期临时继承技能]')
{
    const s = zdTable(7004)
    runEndPhaseSkills(s, s.generals[3])
    keepOnly(s, 'zhaoyun_zhaduo')
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [2, 4] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['g1'] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['q1'] } as any)
    check('结算前赵云没有借来的技能', !generalHasSkill(s.generals[3], 'sunquan_zhiheng'))

    // 选 2（郭嘉）承受【杀】→ 结算期继承 4（孙权）的技能
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 2 } as any)
    check('和承受【杀】者结算时视为拥有另一名的技能（制衡）',
        generalHasSkill(s.generals[3], 'sunquan_zhiheng'), JSON.stringify(s.generals[3].tempSkills))
    check('另一名的技能此时看不到', !generalHasSkill(s.generals[3], 'guojia_yiji'))
    check('结算期先问【闪】', s.pendingResponseQueue.some(p => p.type === ResponseType.DODGE
        && p.targetGeneralIndex === 2), s.pendingResponseQueue.map(p => p.type).join(','))
    check('队列尾部排着【决斗】步骤', pendingIds(s).includes('zhaoyun_zhaduo_duel'), pendingIds(s).join(','))

    // 清掉【闪】询问，模拟【杀】已结算完毕
    keepOnly(s, 'zhaoyun_zhaduo_duel')
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('【决斗】阶段改继承承受【杀】者的技能（遗计）',
        generalHasSkill(s.generals[3], 'guojia_yiji'), JSON.stringify(s.generals[3].tempSkills))
    const zw = (s as unknown as { negateWindow?: { trickCardName?: string; trickUserIndex?: number; trickTargetIndex?: number } }).negateWindow
    check('另一名角色视为对赵云使用【决斗】', zw?.trickCardName === 'duel'
        && zw?.trickUserIndex === 4 && zw?.trickTargetIndex === 3, JSON.stringify(zw ?? null).slice(0, 120))

    // 收尾：跳过【决斗】本身的结算，验证临时技能会被清掉
    ;(s as unknown as { negateWindow?: unknown }).negateWindow = undefined
    s.pendingResponseQueue = s.pendingResponseQueue.filter(p => p.type !== ResponseType.ATTACK_DUEL)
    keepOnly(s, 'zhaoyun_zhaduo_cleanup')
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('结算结束后临时技能被清除', !generalHasSkill(s.generals[3], 'guojia_yiji')
        && !generalHasSkill(s.generals[3], 'sunquan_zhiheng')
        && !s.generals[3].tempSkills?.length, JSON.stringify(s.generals[3].tempSkills))
}

finishChecks('赵云（诈夺）检查')
