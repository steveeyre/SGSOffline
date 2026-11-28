/**
 * 谋张辽（突袭 / 登锋）回归检查：npm run check --workspace=client
 *
 * 突袭没有「发动」时机可点，完全靠获得手牌后的差集钩子触发，
 * 所以这里直接构造「手牌新增 → syncCardState」来驱动整条响应链；
 * 同时覆盖本回合两次上限与「因本技能获得的牌不再触发自己」。
 */
import {
    Faction, SeatRole, GamePhase, TurnPhase, CardSuit, CardCategory,
    BasicCardName, EquipmentCardName, ResponseType,
} from 'sgsoffline-shared'
import { pendingCtx } from '../../src/engine/pending-context'
import { createGeneralInstance } from '../../src/engine/game-state'
import { getGeneralById, BRAWL_POOL_IDS } from '../../src/engine/generals'
import { createLocalMatch, HUMAN_PLAYER_ID, AI_PLAYER_ID } from '../../src/engine/local-match'
import { ensureBattleStats } from '../../src/engine/combat-stats'
import { handleRespond, syncCardState } from '../../src/engine/game-actions'
import { aiRespond } from '../../src/engine/local-ai'
import { runTurnStart } from '../../src/engine/turn-manager'
import { check, finishChecks } from '../harness'

function card(id: string, name: any, suit: CardSuit, value: number,
    category = CardCategory.BASIC, extra: any = {}) {
    return { id, name, suit, value, category, ...extra } as any
}

function build(humanIds: string[], aiIds: string[], seed = 7) {
    const state = createLocalMatch(Faction.WARM, seed)
    state.phase = GamePhase.PLAYING
    state.turnPhase = TurnPhase.ACTION
    state.deck = []
    const roles: any[] = [SeatRole.FLANK_A, SeatRole.COMMANDER, SeatRole.FLANK_B]
    state.generals = [
        ...aiIds.map((id, i) => createGeneralInstance(getGeneralById(id)!, AI_PLAYER_ID, Faction.COOL, roles[i])),
        ...humanIds.map((id, i) => createGeneralInstance(getGeneralById(id)!, HUMAN_PLAYER_ID, Faction.WARM, roles[i])),
    ]
    state.activeGeneralIndex = aiIds.length
    state.activePlayerFaction = Faction.WARM
    state.roundState = { roundNumber: 1, firstMover: Faction.WARM, currentActionStep: 3 }
    state.log = []
    state.pendingResponseQueue = []
    ensureBattleStats(state)
    return state
}

const queue = (state: any) =>
    state.pendingResponseQueue.map((p: any) => p.type + '/' + (pendingCtx(p).skillId ?? ''))
const findPending = (state: any, skillId: string) =>
    state.pendingResponseQueue.find((p: any) => pendingCtx(p).skillId === skillId)
const deckOf = (n: number, tag = 'dk') => Array.from({ length: n }, (_, i) =>
    card(`${tag}${i}`, BasicCardName.ATTACK, CardSuit.SPADE, (i % 9) + 1))

console.log('[谋张辽：池与定义]')
{
    check('乱斗池用谋张辽替换界张辽',
        BRAWL_POOL_IDS.includes('zhangliao_mou') && !BRAWL_POOL_IDS.includes('zhangliao_jie'))
    const def = getGeneralById('zhangliao_mou')
    check('谋张辽有突袭与登锋',
        !!def && def.skills.some(s => s.id === 'zhangliao_mou_tuxi')
        && def.skills.some(s => s.id === 'zhangliao_mou_dengfeng'),
        def?.skills.map(s => s.id).join(','))
}

console.log('[突袭：获得牌后发动，弃牌数决定偷牌人数]')
{
    const s = build(['zhangliao_mou', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 9601)
    const zl = s.generals[3]
    s.turnSerial = 1
    s.deck = deckOf(20)
    s.discard = []
    zl.hand = []
    s.generals[0].hand = [
        card('foe1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('foe2', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('foe3', BasicCardName.ATTACK, CardSuit.CLUB, 4),
    ]
    s.generals[1].hand = [card('mate1', BasicCardName.PEACH, CardSuit.HEART, 5)]
    s.generals[2].hand = [card('mate2', BasicCardName.DODGE, CardSuit.DIAMOND, 6)]
    syncCardState(s)
    zl.hand.push(card('g1', BasicCardName.DODGE, CardSuit.DIAMOND, 5))
    syncCardState(s)
    check('突袭：自己回合获得牌后询问', !!findPending(s, 'zhangliao_mou_tuxi'), queue(s))

    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('突袭：确认后进入置入弃牌堆的选牌', !!findPending(s, 'zhangliao_mou_tuxi_pick'), queue(s))
    check('突袭：候选只含本次获得的牌',
        JSON.stringify(pendingCtx(findPending(s, 'zhangliao_mou_tuxi_pick')!).candidateCardIds) === JSON.stringify(['g1']))

    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['g1'] } as any)
    const targetCtx = findPending(s, 'zhangliao_mou_tuxi_target')
    check('突袭：弃1张后选择至多1名目标', !!targetCtx && targetCtx.context.maxPicks === 1, queue(s))
    check('突袭：目标候选为有手牌的其他角色',
        JSON.stringify(pendingCtx(targetCtx!).candidateIndices) === JSON.stringify([0, 1, 2]),
        pendingCtx(targetCtx!).candidateIndices)

    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [0] } as any)
    check('突袭：获得目标一张手牌',
        s.generals[0].hand.length === 2 && zl.hand.some(c => !['g1'].includes(c.id)),
        `${s.generals[0].hand.length}/${zl.hand.map(c => c.id)}`)
    check('突袭：获得后可重铸', !!findPending(s, 'zhangliao_mou_tuxi_recast'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('突袭：不重铸直接结束', s.pendingResponseQueue.length === 0, queue(s))

    // 第二次：本回合限两次
    zl.hand.push(card('g2', BasicCardName.DODGE, CardSuit.DIAMOND, 6))
    syncCardState(s)
    check('突袭：本回合第二次仍可发动', !!findPending(s, 'zhangliao_mou_tuxi'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['g2'] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [0] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('突袭：因本技能获得/重铸的牌不再触发自己', s.pendingResponseQueue.length === 0, queue(s))

    zl.hand.push(card('g3', BasicCardName.DODGE, CardSuit.DIAMOND, 7))
    syncCardState(s)
    check('突袭：本回合第三次不再询问', !findPending(s, 'zhangliao_mou_tuxi'), queue(s))
}

console.log('[突袭：重铸获得的牌]')
{
    const s = build(['zhangliao_mou', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 9602)
    const zl = s.generals[3]
    s.turnSerial = 1
    s.deck = deckOf(20, 'rc')
    s.discard = []
    zl.hand = []
    s.generals[0].hand = [card('rc_foe', BasicCardName.DODGE, CardSuit.HEART, 2)]
    syncCardState(s)
    zl.hand.push(card('rc1', BasicCardName.DODGE, CardSuit.DIAMOND, 5))
    syncCardState(s)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['rc1'] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [0] } as any)
    const recast = findPending(s, 'zhangliao_mou_tuxi_recast')
    const takenId = pendingCtx(recast!).candidateCardIds?.[0]
    check('突袭：重铸候选为获得的牌', !!takenId, pendingCtx(recast!).candidateCardIds)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: [takenId] } as any)
    check('突袭：重铸后弃牌堆多一张、手牌补一张',
        s.discard.some(c => c.id === takenId) && zl.hand.length === 1,
        `${zl.hand.length}/${s.discard.map(c => c.id)}`)
    check('突袭：重铸后不再触发自己', !findPending(s, 'zhangliao_mou_tuxi'), queue(s))
}

console.log('[突袭：AI 会发动]')
{
    const s = build(['caocao', 'guojia', 'huatuo'], ['zhangliao_mou', 'zhenji', 'sunquan'], 9603)
    const zl = s.generals[0]
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnSerial = 1
    s.deck = deckOf(20, 'ai')
    s.discard = []
    zl.hand = []
    s.generals[3].hand = [
        card('ai_foe1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('ai_foe2', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    syncCardState(s)
    zl.hand.push(card('ai_g1', BasicCardName.DODGE, CardSuit.DIAMOND, 5))
    syncCardState(s)
    check('突袭：AI 获得牌后询问', !!findPending(s, 'zhangliao_mou_tuxi'), queue(s))
    aiRespond(s, AI_PLAYER_ID)
    check('突袭：AI 确认发动', !!findPending(s, 'zhangliao_mou_tuxi_pick'), queue(s))
    aiRespond(s, AI_PLAYER_ID)
    check('突袭：AI 选牌后进入选目标', !!findPending(s, 'zhangliao_mou_tuxi_target'), queue(s))
    aiRespond(s, AI_PLAYER_ID)
    check('突袭：AI 偷到敌方手牌',
        s.generals[3].hand.length === 1,
        `${s.generals[3].hand.length}/${queue(s)}`)
}

console.log('[登锋：选项1 拆装备]')
{
    const s = build(['zhangliao_mou', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 9604)
    const zl = s.generals[3]
    s.deck = deckOf(30, 'df')
    s.discard = []
    s.turnSerial = 0
    s.turnPhase = TurnPhase.TURN_START
    s.generals[0].equip.weapon = card('df_w', EquipmentCardName.KYLIN_BOW, CardSuit.SPADE, 5, CardCategory.EQUIPMENT)
    s.generals[0].equip.armor = card('df_a', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.CLUB, 2, CardCategory.EQUIPMENT)
    s.generals[0].hand = [card('df_h', BasicCardName.PEACH, CardSuit.HEART, 3)]
    runTurnStart(s)
    check('登锋：准备阶段询问', !!findPending(s, 'zhangliao_mou_dengfeng'), queue(s))
    const opts = (pendingCtx(findPending(s, 'zhangliao_mou_dengfeng')!).options ?? []).map(o => o.action)
    check('登锋：选项含装备 / 杀 / 背水 / 不发动',
        ['equip', 'slash', 'beishui', 'decline'].every(a => opts.includes(a)), opts)

    handleRespond(s, HUMAN_PLAYER_ID, { action: 'equip' } as any)
    check('登锋：选项1后选择一名其他角色', !!findPending(s, 'zhangliao_mou_dengfeng_target'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    const pick = findPending(s, 'zhangliao_mou_dengfeng_pick')
    check('登锋：进入装备区选牌', !!pick, queue(s))
    check('登锋：候选为目标的装备牌', (pendingCtx(pick!).candidateCardIds ?? []).length === 2,
        pendingCtx(pick!).candidateCardIds)
    const taken = (pendingCtx(pick!).candidateCardIds ?? [])[0]
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: [taken] } as any)
    check('登锋：目标获得自己装备区的一张牌',
        s.generals[0].hand.some(c => c.id === taken)
        && s.generals[0].equip.weapon?.id !== taken,
        `${s.generals[0].hand.map(c => c.id)}/${Object.values(s.generals[0].equip).filter(Boolean).length}`)
    check('登锋：结算后不再有登锋询问',
        !s.pendingResponseQueue.some(p => (pendingCtx(p).skillId ?? '').startsWith('zhangliao_mou_dengfeng')),
        queue(s))
}

console.log('[登锋：选项2 从牌堆获得一张【杀】]')
{
    const s = build(['zhangliao_mou', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 9605)
    const zl = s.generals[3]
    s.deck = [card('df_slash', BasicCardName.THUNDER_SLASH, CardSuit.SPADE, 7), ...deckOf(20, 'df2')]
    s.discard = []
    s.turnSerial = 0
    s.turnPhase = TurnPhase.TURN_START
    s.generals[0].hand = [card('df2_h', BasicCardName.PEACH, CardSuit.HEART, 3)]
    zl.hand = []
    runTurnStart(s)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'slash' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    check('登锋：选项2 从牌堆获得一张【杀】',
        zl.hand.some(c => c.id === 'df_slash') && !s.deck.some(c => c.id === 'df_slash'),
        zl.hand.map(c => c.id))
    check('登锋：选项2 不失去体力', zl.hp === zl.maxHp, `${zl.hp}/${zl.maxHp}`)
}

console.log('[登锋：背水同时执行两项并失去 1 点体力]')
{
    const s = build(['zhangliao_mou', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 9606)
    const zl = s.generals[3]
    s.deck = [card('bs_slash', BasicCardName.ATTACK, CardSuit.SPADE, 7), ...deckOf(20, 'bs')]
    s.discard = []
    s.turnSerial = 0
    s.turnPhase = TurnPhase.TURN_START
    s.generals[0].equip.weapon = card('bs_w', EquipmentCardName.KYLIN_BOW, CardSuit.SPADE, 5, CardCategory.EQUIPMENT)
    s.generals[0].hand = [card('bs_h', BasicCardName.PEACH, CardSuit.HEART, 3)]
    zl.hand = []
    const hpBefore = zl.hp
    runTurnStart(s)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'beishui' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    const pick = findPending(s, 'zhangliao_mou_dengfeng_pick')
    check('登锋：背水先选装备牌', !!pick, queue(s))
    const taken = (pendingCtx(pick!).candidateCardIds ?? [])[0]
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: [taken] } as any)
    check('登锋：背水两项都执行',
        s.generals[0].hand.some(c => c.id === taken)
        && zl.hand.some(c => c.id === 'bs_slash'),
        `${s.generals[0].hand.map(c => c.id)}/${zl.hand.map(c => c.id)}`)
    check('登锋：背水失去 1 点体力', zl.hp === hpBefore - 1, `${zl.hp}/${hpBefore}`)
}

console.log('[登锋：AI 选项决策]')
{
    const s = build(['caocao', 'guojia', 'huatuo'], ['zhangliao_mou', 'zhenji', 'sunquan'], 9607)
    s.deck = deckOf(20, 'dfai')
    s.generals[3].equip.weapon = card('ai_w', EquipmentCardName.KYLIN_BOW, CardSuit.SPADE, 5, CardCategory.EQUIPMENT)
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 0,
        context: {
            skillId: 'zhangliao_mou_dengfeng',
            skillName: '登锋',
            description: '选择一项',
            options: [
                { action: 'equip', label: '选项1' },
                { action: 'slash', label: '选项2' },
                { action: 'beishui', label: '背水' },
                { action: 'decline', label: '不发动' },
            ],
        },
    }]
    aiRespond(s, AI_PLAYER_ID)
    check('登锋：AI 优先拆敌方装备', !!findPending(s, 'zhangliao_mou_dengfeng_target'), queue(s))
}

finishChecks('谋张辽检查')
