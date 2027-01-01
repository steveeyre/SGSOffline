/**
 * 单机引擎回归检查：npm run check --workspace=client
 * 全部用例使用固定随机种子，失败时退出码非 0。
 */
import { Faction, GamePhase, TurnPhase, CardSuit, CardCategory, BasicCardName, TrickCardName, TrickType, EquipSlot, EquipmentCardName, ResponseType } from 'sgsoffline-shared'
import { pendingCtx } from '../../src/engine/pending-context'
import { getHandLimit, getAttackRange, toClientView } from '../../src/engine/game-state'
import { getGeneralById, BRAWL_POOL_IDS } from '../../src/engine/generals'
import { yangjuDrawBonus } from '../../src/engine/game-actions/machao-shan-skills'
import { dealDamage, handleRespond, handleUseCard, handleUseSkill, negateWindowTimeout, processAutoExecutePending, checkAndOpenNegateWindow, loseHp, triggerQiaojiChoose, tryResetChain, triggerBifa, handleNegateRespond } from '../../src/engine/game-actions'
import { enterDyingState } from '../../src/engine/game-actions/dying'
import { isSkillSuppressedByWansha } from '../../src/engine/skill-state'
import { createLocalMatch, localDeployGenerals, HUMAN_PLAYER_ID, AI_PLAYER_ID } from '../../src/engine/local-match'
import { finishJudgePhaseAndContinue, finishTurn, handleDiscard, runTurnStart, enterDiscardPhaseOrSkip, beginActionPhase, startJudgePhase, advanceAfterTurn } from '../../src/engine/turn-manager'
import { runEndPhaseSkills } from '../../src/engine/turn-end-phase'
import { aiAct } from '../../src/engine/local-ai'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'

const tableCardCount = (s: any): number => {
    let n = s.deck.length + s.discard.length + (s.harvestPool?.length ?? 0)
    for (const g of s.generals) {
        n += g.hand.length + g.judgeZone.length
        n += Object.values(g.equip ?? {}).filter(Boolean).length
        n += g.generalPile?.length ?? 0
    }
    return n
}

console.log('[新增武将：田畴 / 高览 / 崔琰 / 张翼]')

{
    // 善刀（田畴）：取被选角色的各一张牌置顶 → 对这些角色五谷丰登 → 对其余角色万箭齐发
    const s = build(['tianchou', 'huatuo', 'sunquan'], ['xiahouyuan', 'guanyu', 'machao'], 910)
    s.turnSerial = 1
    const tc = s.generals[3]
    const xy = s.generals[0]
    const gy = s.generals[1]
    const mc = s.generals[2]
    tc.hand = [card('tc1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    xy.hand = [card('xy1', BasicCardName.DODGE, CardSuit.HEART, 2), card('xy2', BasicCardName.PEACH, CardSuit.HEART, 3)]
    gy.hand = [card('gy1', BasicCardName.WINE, CardSuit.DIAMOND, 9)]
    mc.hand = [card('mc1', BasicCardName.ATTACK, CardSuit.CLUB, 6)]
    s.deck = Array.from({ length: 12 }, (_, i) => card('sd' + i, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    const before = tableCardCount(s)
    const res = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'tianchou_shandao', targetIndices: [0] } as any)
    check('善刀：可以发动', !(res && 'error' in res), res)
    check('善刀：本阶段已使用过', tc.shandaoUsedPhase === true, tc.shandaoUsedPhase)
    check('善刀：先逐目标选牌（手牌或装备区）',
        !!findPending(s, 'tianchou_shandao_pick'), queue(s))
    const sdOpts = (pendingCtx(findPending(s, 'tianchou_shandao_pick')).options ?? []) as { action: string }[]
    check('善刀：目标没有装备时只能取手牌', sdOpts.length === 1 && sdOpts[0].action === 'hand',
        sdOpts.map(o => o.action))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'hand' } as any)
    check('善刀：被选角色少了一张牌', xy.hand.length === 1, xy.hand.map(c => c.id))
    const again = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'tianchou_shandao', targetIndices: [1] } as any)
    check('善刀：本阶段再发动被拒', !!(again && 'error' in again), again)
    check('善刀：先结算五谷丰登',
        s.pendingResponseQueue[0]?.type === ResponseType.HARVEST_PICK
        && s.pendingResponseQueue[0].targetGeneralIndex === 0, queue(s))
    const arrows = s.pendingResponseQueue
        .filter(p => p.type === ResponseType.AOE_DODGE)
        .map(p => p.targetGeneralIndex)
        .sort()
    check('善刀：万箭齐发目标为除被选角色外的其他存活角色（不含田畴）',
        JSON.stringify(arrows) === JSON.stringify([1, 2, 4, 5]), arrows)
    check('善刀：牌数守恒', tableCardCount(s) === before, `${before} -> ${tableCardCount(s)}`)
    const harvestId = s.harvestPool?.[0]?.id
    handleRespond(s, AI_PLAYER_ID, { cardId: harvestId } as any)
    check('善刀：五谷丰登的牌进入目标手牌',
        !!harvestId && xy.hand.some(c => c.id === harvestId), xy.hand.map(c => c.id))
    let guard = 0
    while (s.pendingResponseQueue.length > 0 && guard++ < 12) {
        const head = s.pendingResponseQueue[0]
        const who = s.generals[head.targetGeneralIndex]
        handleRespond(s, who.playerId, { action: 'decline' } as any)
    }
    check('善刀：万箭齐发造成伤害', gy.hp === gy.maxHp - 1, `${gy.hp}/${gy.maxHp}`)
    check('善刀：两次结算后牌数仍守恒', tableCardCount(s) === before, `${before} -> ${tableCardCount(s)}`)
}

{
    // 善刀：判定区的牌不属于角色，不能作为目标；装备区的牌可以明确挑选
    const s = build(['tianchou', 'huatuo', 'sunquan'], ['xiahouyuan', 'guanyu', 'machao'], 940)
    s.turnSerial = 1
    const tc = s.generals[3]
    const xy = s.generals[0]
    const mc = s.generals[2]
    tc.hand = [card('sdc1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    xy.hand = []
    xy.judgeZone = [card('sd_judge', TrickCardName.OVERINDULGENCE, CardSuit.SPADE, 6,
        CardCategory.TRICK, { trickType: TrickType.DELAYED })]
    mc.hand = []
    mc.equip.weapon = card('sd_bow', EquipmentCardName.KYLIN_BOW, CardSuit.SPADE, 5,
        CardCategory.EQUIPMENT, { attackRange: 5 })
    s.deck = Array.from({ length: 12 }, (_, i) => card('sd2_' + i, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    const bad = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'tianchou_shandao', targetIndices: [0] } as any)
    check('善刀：只有判定区有牌的角色不能作为目标', !!(bad && 'error' in bad), bad)
    const ok = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'tianchou_shandao', targetIndices: [2] } as any)
    check('善刀：装备区有牌的角色可以作为目标', !(ok && 'error' in ok), ok)
    const pickPend = findPending(s, 'tianchou_shandao_pick')
    const pickOpts = (pendingCtx(pickPend).options ?? []) as { action: string }[]
    check('善刀：可以选择装备区的具体牌',
        pickOpts.some(o => o.action === 'equip:sd_bow'), pickOpts.map(o => o.action))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'equip:sd_bow' } as any)
    check('善刀：选定的装备牌被取走并翻入五谷丰登',
        !mc.equip.weapon && (s.harvestPool ?? []).some(c => c.id === 'sd_bow'),
        (s.harvestPool ?? []).map(c => c.id))
}

{
    // 峻攻（高览）：X = 本阶段发动次数 + 1；造成伤害后本回合失效
    const s = build(['huatuo', 'sunquan', 'machao'], ['gaolan', 'xiahouyuan', 'guanyu'], 911)
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnSerial = 1
    const gl = s.generals[0]
    gl.hp = 4
    gl.hand = [card('jg1', BasicCardName.DODGE, CardSuit.HEART, 2), card('jg2', BasicCardName.PEACH, CardSuit.HEART, 3)]
    const r1 = handleUseSkill(s, AI_PLAYER_ID, { skillId: 'gaolan_jungong' } as any)
    check('峻攻：可以发动', !(r1 && 'error' in r1), r1)
    const costPend = findPending(s, 'gaolan_jungong')
    const costOpts = (pendingCtx(costPend).options ?? []) as { action: string }[]
    check('峻攻：X=1 时询问代价',
        pendingCtx(costPend).gaolan_jungong_cost === 1
        && costOpts.some(o => o.action === 'discard') && costOpts.some(o => o.action === 'loseHp'),
        costOpts.map(o => o.action))
    handleRespond(s, AI_PLAYER_ID, { action: 'discard' } as any)
    const pickPend = findPending(s, 'gaolan_jungong_discard')
    check('峻攻：弃牌分支需要选 1 张', pendingCtx(pickPend).count === 1, queue(s))
    const mixedPay = handleRespond(s, AI_PLAYER_ID, { cardIds: ['jg1', 'jg2'] } as any)
    check('峻攻：不允许弃牌与失去体力混合支付', !!(mixedPay && 'error' in mixedPay), mixedPay)
    handleRespond(s, AI_PLAYER_ID, { cardIds: ['jg1'] } as any)
    check('峻攻：弃牌后选择【杀】目标', !!findPending(s, 'gaolan_jungong_target'), queue(s))
    handleRespond(s, AI_PLAYER_ID, { targetIndex: 3 } as any)
    check('峻攻：本阶段发动次数 +1', (gl.jungongCount ?? 0) === 1, gl.jungongCount)
    check('峻攻：造成伤害前技能未失效', gl.jungongDisabledTurn === undefined, gl.jungongDisabledTurn)
    handleRespond(s, HUMAN_PLAYER_ID, {} as any)
    check('峻攻：此【杀】造成伤害后本回合失效', gl.jungongDisabledTurn === 1, gl.jungongDisabledTurn)
    const r2 = handleUseSkill(s, AI_PLAYER_ID, { skillId: 'gaolan_jungong' } as any)
    check('峻攻：失效后再用被拒', !!(r2 && 'error' in r2), r2)
}

{
    // 峻攻：X 递增（出闪则技能不失效，可继续发动）
    const s = build(['huatuo', 'sunquan', 'machao'], ['gaolan', 'xiahouyuan', 'guanyu'], 912)
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnSerial = 2
    const gl = s.generals[0]
    const ht = s.generals[3]
    gl.hp = 4
    gl.hand = [card('jk1', BasicCardName.DODGE, CardSuit.HEART, 4), card('jk2', BasicCardName.PEACH, CardSuit.HEART, 5)]
    ht.hand = [card('jk3', BasicCardName.DODGE, CardSuit.DIAMOND, 6)]
    ht.hp = 3
    handleUseSkill(s, AI_PLAYER_ID, { skillId: 'gaolan_jungong' } as any)
    handleRespond(s, AI_PLAYER_ID, { action: 'loseHp' } as any)
    check('峻攻：失去体力分支（X=1）', gl.hp === 3, gl.hp)
    handleRespond(s, AI_PLAYER_ID, { targetIndex: 3 } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'jk3' } as any)
    check('峻攻：出闪则本回合不失效', gl.jungongDisabledTurn === undefined, gl.jungongDisabledTurn)
    handleUseSkill(s, AI_PLAYER_ID, { skillId: 'gaolan_jungong' } as any)
    const costPend2 = findPending(s, 'gaolan_jungong')
    check('峻攻：第二次发动 X=2', pendingCtx(costPend2).gaolan_jungong_cost === 2,
        pendingCtx(costPend2).gaolan_jungong_cost)
}

{
    // 等力（高览）：体力值相等时使用【杀】指定目标 / 成为【杀】目标都可摸一张
    const s = build(['gaolan', 'huatuo', 'sunquan'], ['xiahouyuan', 'guanyu', 'machao'], 913)
    s.turnSerial = 1
    const gl = s.generals[3]
    const xy = s.generals[0]
    gl.hp = 4
    xy.hp = 4
    gl.equip.weapon = card('dl_bow', EquipmentCardName.KYLIN_BOW, CardSuit.SPADE, 5,
        CardCategory.EQUIPMENT, { attackRange: 5 })
    gl.hand = [card('dl1', BasicCardName.ATTACK, CardSuit.SPADE, 8)]
    s.deck = [card('dl-draw', BasicCardName.PEACH, CardSuit.HEART, 7)]
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'dl1', targetIndices: [0] } as any)
    check('等力：使用【杀】且体力相等时询问', !!findPending(s, 'gaolan_dengli'), queue(s))
    const dlHandBefore = gl.hand.length
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('等力：摸一张牌', gl.hand.length === dlHandBefore + 1, gl.hand.length)

    const s2 = build(['gaolan', 'huatuo', 'sunquan'], ['xiahouyuan', 'guanyu', 'machao'], 914)
    const gl2 = s2.generals[3]
    gl2.hp = 3
    s2.generals[0].hp = 4
    gl2.equip.weapon = card('dl_bow2', EquipmentCardName.KYLIN_BOW, CardSuit.SPADE, 5,
        CardCategory.EQUIPMENT, { attackRange: 5 })
    gl2.hand = [card('dl2', BasicCardName.ATTACK, CardSuit.SPADE, 9)]
    handleUseCard(s2, HUMAN_PLAYER_ID, { cardId: 'dl2', targetIndices: [0] } as any)
    check('等力：体力值不相等不询问', !findPending(s2, 'gaolan_dengli'), queue(s2))

    const s3 = build(['gaolan', 'huatuo', 'sunquan'], ['xiahouyuan', 'guanyu', 'machao'], 915)
    s3.activeGeneralIndex = 0
    s3.activePlayerFaction = Faction.COOL
    const gl3 = s3.generals[3]
    gl3.hp = 4
    s3.generals[0].hp = 4
    s3.generals[0].equip.weapon = card('dl_bow3', EquipmentCardName.KYLIN_BOW, CardSuit.SPADE, 5,
        CardCategory.EQUIPMENT, { attackRange: 5 })
    s3.generals[0].hand = [card('dl3', BasicCardName.ATTACK, CardSuit.SPADE, 10)]
    handleUseCard(s3, AI_PLAYER_ID, { cardId: 'dl3', targetIndices: [3] } as any)
    const hisSlash = findPending(s3, 'gaolan_dengli')
    check('等力：成为其他角色【杀】的目标时由高览确认',
        !!hisSlash && hisSlash.targetGeneralIndex === 3, queue(s3))
}

{
    // 雅俊①（崔琰）：摸牌阶段多摸一张牌
    const s = build(['cuiyan', 'huatuo', 'sunquan'], ['xiahouyuan', 'guanyu', 'machao'], 916)
    const cy = s.generals[3]
    cy.hand = []
    s.deck = Array.from({ length: 12 }, (_, i) => card('yj' + i, BasicCardName.DODGE, CardSuit.HEART, 3))
    finishJudgePhaseAndContinue(s, cy, false, false)
    check('雅俊①：摸牌阶段多摸一张（3 张）', cy.hand.length === 3, cy.hand.length)
    const s2 = build(['huatuo', 'sunquan', 'machao'], ['xiahouyuan', 'guanyu', 'zhenji'], 917)
    const ht2 = s2.generals[3]
    ht2.hand = []
    s2.deck = Array.from({ length: 12 }, (_, i) => card('yj2_' + i, BasicCardName.DODGE, CardSuit.HEART, 3))
    finishJudgePhaseAndContinue(s2, ht2, false, false)
    check('雅俊①：对照组只摸两张', ht2.hand.length === 2, ht2.hand.length)
}

{
    // 雅俊②：出牌阶段开始时可用任意手牌拼点（不再要求本回合获得的牌）；赢则可把拼点牌置于牌堆顶
    const s = build(['cuiyan', 'huatuo', 'sunquan'], ['xiahouyuan', 'guanyu', 'machao'], 918)
    s.turnSerial = 3
    const cy = s.generals[3]
    const ht = s.generals[4]
    cy.hand = [card('cy_k', BasicCardName.ATTACK, CardSuit.SPADE, 13), card('cy_2', BasicCardName.DODGE, CardSuit.HEART, 2)]
    cy.gainedCardIdsThisTurn = []
    ht.hand = [card('ht_2', BasicCardName.ATTACK, CardSuit.CLUB, 2)]
    s.deck = Array.from({ length: 8 }, (_, i) => card('pin' + i, BasicCardName.DODGE, CardSuit.HEART, 4))
    beginActionPhase(s, cy)
    const yjPend = findPending(s, 'cuiyan_yajun')
    check('雅俊②：没有本回合获得的牌也可询问拼点', !!yjPend, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('雅俊②：选择拼点对象', !!findPending(s, 'cuiyan_yajun_target'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 4 } as any)
    const pinPick = s.pendingResponseQueue[0]
    const pinCandidates = pendingCtx(pinPick).candidateCardIds as string[] | undefined
    check('雅俊②：拼点候选为全部手牌', pinPick?.type === ResponseType.SKILL_PICK_CARD
        && pendingCtx(pinPick).mode === 'pindian'
        && pinCandidates?.includes('cy_k') === true && pinCandidates?.includes('cy_2') === true,
        pinCandidates)
    const anyPick = handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'cy_k' } as any)
    check('雅俊②：可用非本回合获得的牌拼点', !(anyPick && 'error' in anyPick), anyPick)
    handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'ht_2' } as any)
    const placePend = findPending(s, 'cuiyan_yajun_place')
    check('雅俊②：拼点赢后可选择一张拼点牌置顶', !!placePend, queue(s))
    const deckBefore = s.deck.length
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'place:cy_k' } as any)
    check('雅俊②：拼点牌置于牌堆顶', s.deck[0]?.id === 'cy_k' && s.deck.length === deckBefore + 1,
        s.deck[0]?.id)

    // 没赢：本回合手牌上限 -1
    const s2 = build(['cuiyan', 'huatuo', 'sunquan'], ['xiahouyuan', 'guanyu', 'machao'], 919)
    s2.turnSerial = 4
    const cy2 = s2.generals[3]
    const ht2 = s2.generals[4]
    cy2.hand = [card('cy2_small', BasicCardName.ATTACK, CardSuit.SPADE, 2)]
    cy2.gainedCardIdsThisTurn = []
    ht2.hand = [card('ht2_big', BasicCardName.ATTACK, CardSuit.CLUB, 13)]
    beginActionPhase(s2, cy2)
    handleRespond(s2, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    handleRespond(s2, HUMAN_PLAYER_ID, { targetIndex: 4 } as any)
    handleRespond(s2, HUMAN_PLAYER_ID, { cardId: 'cy2_small' } as any)
    handleRespond(s2, HUMAN_PLAYER_ID, { cardId: 'ht2_big' } as any)
    check('雅俊②：拼点没赢则本回合手牌上限-1', (cy2.handLimitDelta ?? 0) === -1, cy2.handLimitDelta)
}

{
    // 雅俊②直接发起：发动前点好对手与拼点牌，确认后直接进拼点，不再二次问目标
    const s = build(['cuiyan', 'huatuo', 'sunquan'], ['xiahouyuan', 'guanyu', 'machao'], 920)
    s.turnSerial = 5
    const cy = s.generals[3]
    const ht = s.generals[4]
    cy.hand = [
        card('yjd_k', BasicCardName.ATTACK, CardSuit.SPADE, 13),
        card('yjd_2', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    cy.gainedCardIdsThisTurn = []
    ht.hand = [card('yjd_ht', BasicCardName.ATTACK, CardSuit.CLUB, 2)]
    s.deck = Array.from({ length: 8 }, (_, i) => card('yjd_pin' + i, BasicCardName.DODGE, CardSuit.HEART, 4))
    beginActionPhase(s, cy)
    const yjAsk = findPending(s, 'cuiyan_yajun')
    // 可提前选择的声明只在客户端视图里补（引擎状态保持原样），所以要按视图取
    const yjView = toClientView(s, HUMAN_PLAYER_ID)
    const yjViewPending = yjView.pendingResponse
    const yjCtx = (yjViewPending ? pendingCtx(yjViewPending) : {}) as Record<string, unknown>
    check('雅俊②：发动询问声明了可选目标与拼点牌',
        !!yjAsk && !!yjCtx.targetSelectOnActivate && !!yjCtx.cardSelectOnActivate, yjCtx)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', targetIndices: [4], cardIds: ['yjd_k'] } as any)
    check('雅俊②：带目标与拼点牌发动后直接进入拼点',
        s.pindian?.opponentIndex === 4 && s.pindian?.sunqian_shuomeng_firstCard?.id === 'yjd_k'
        && !findPending(s, 'cuiyan_yajun_target'),
        { pindian: s.pindian, queue: queue(s) })
    const yjOppPick = s.pendingResponseQueue[0]
    check('雅俊②：直接进入对方选牌', yjOppPick?.type === ResponseType.SKILL_PICK_CARD
        && pendingCtx(yjOppPick).pindianStage === 'opponent', queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'yjd_ht' } as any)
}

{
    // 尊嫡（崔琰）：判定黑色 → 目标摸三张牌
    const s = build(['cuiyan', 'huatuo', 'sunquan'], ['xiahouyuan', 'guanyu', 'machao'], 920)
    s.turnSerial = 5
    const cy = s.generals[3]
    const xy = s.generals[0]
    cy.hand = [card('zd1', BasicCardName.DODGE, CardSuit.CLUB, 2), card('zd2', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.deck = [
        card('jd_black', BasicCardName.ATTACK, CardSuit.SPADE, 5),
        ...Array.from({ length: 8 }, (_, i) => card('zd_deck' + i, BasicCardName.DODGE, CardSuit.HEART, 4)),
    ]
    const zres = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'cuiyan_zundi', targetIndices: [0], cardIds: ['zd1'] } as any)
    check('尊嫡：可以发动', !(zres && 'error' in zres), zres)
    check('尊嫡：本阶段已使用过', cy.zundiUsedPhase === true, cy.zundiUsedPhase)
    check('尊嫡：判定黑色时目标摸三张牌', xy.hand.length === 3, xy.hand.length)
    check('尊嫡：判定黑色不产生移动询问', !findPending(s, 'cuiyan_zundi_move'), queue(s))

    // 尊嫡：判定红色 → 目标可以移动场上的一张牌
    const s2 = build(['cuiyan', 'huatuo', 'sunquan'], ['xiahouyuan', 'guanyu', 'machao'], 921)
    s2.turnSerial = 6
    const cy2 = s2.generals[3]
    const xy2 = s2.generals[0]
    const mc2 = s2.generals[2]
    cy2.hand = [card('zd3', BasicCardName.DODGE, CardSuit.CLUB, 3)]
    s2.deck = [
        card('jd_red', BasicCardName.PEACH, CardSuit.HEART, 9),
        ...Array.from({ length: 8 }, (_, i) => card('zd_deck2_' + i, BasicCardName.DODGE, CardSuit.HEART, 4)),
    ]
    mc2.equip.weapon = card('zd_eq', EquipmentCardName.KYLIN_BOW, CardSuit.SPADE, 5,
        CardCategory.EQUIPMENT, { attackRange: 5 })
    handleUseSkill(s2, HUMAN_PLAYER_ID, { skillId: 'cuiyan_zundi', targetIndices: [0], cardIds: ['zd3'] } as any)
    const movePend = findPending(s2, 'cuiyan_zundi_move')
    check('尊嫡：判定红色时目标可以移动场上的一张牌',
        !!movePend && movePend.targetGeneralIndex === 0, queue(s2))
    handleRespond(s2, AI_PLAYER_ID, { action: 'confirm' } as any)
    check('尊嫡：选择装备来源', !!findPending(s2, 'cuiyan_zundi_move_src'), queue(s2))
    handleRespond(s2, AI_PLAYER_ID, { targetIndex: 2 } as any)
    check('尊嫡：选择装备获得者', !!findPending(s2, 'cuiyan_zundi_move_dst'), queue(s2))
    handleRespond(s2, AI_PLAYER_ID, { targetIndex: 0 } as any)
    check('尊嫡：获得者确定后选择要移动的具体牌',
        !!findPending(s2, 'cuiyan_zundi_move_card'), queue(s2))
    handleRespond(s2, AI_PLAYER_ID, { cardId: 'zd_eq' } as any)
    check('尊嫡：装备牌已移动到目标装备区',
        s2.generals[0].equip.weapon?.id === 'zd_eq' && !mc2.equip.weapon,
        s2.generals[0].equip.weapon?.id)
    check('尊嫡：目标没有额外摸牌', xy2.hand.length === 0, xy2.hand.length)
}

{
    // 尊嫡：判定区的牌也可以被移动
    const s = build(['cuiyan', 'huatuo', 'sunquan'], ['xiahouyuan', 'guanyu', 'machao'], 922)
    s.turnSerial = 7
    const cy = s.generals[3]
    const mc = s.generals[2]
    cy.hand = [card('zjd1', BasicCardName.DODGE, CardSuit.CLUB, 4)]
    s.deck = [
        card('jd_red2', BasicCardName.PEACH, CardSuit.HEART, 8),
        ...Array.from({ length: 8 }, (_, i) => card('zjd_deck' + i, BasicCardName.DODGE, CardSuit.HEART, 4)),
    ]
    mc.judgeZone = [card('zjd_leo', TrickCardName.OVERINDULGENCE, CardSuit.SPADE, 6,
        CardCategory.TRICK, { trickType: TrickType.DELAYED })]
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'cuiyan_zundi', targetIndices: [0], cardIds: ['zjd1'] } as any)
    check('尊嫡：只有判定区有牌也可以成为移动来源',
        !!findPending(s, 'cuiyan_zundi_move'), queue(s))
    handleRespond(s, AI_PLAYER_ID, { action: 'confirm' } as any)
    handleRespond(s, AI_PLAYER_ID, { targetIndex: 2 } as any)
    handleRespond(s, AI_PLAYER_ID, { targetIndex: 1 } as any)
    handleRespond(s, AI_PLAYER_ID, { cardId: 'zjd_leo' } as any)
    check('尊嫡：判定区的牌移动到目标判定区',
        s.generals[1].judgeZone.some(c => c.id === 'zjd_leo') && mc.judgeZone.length === 0,
        s.generals[1].judgeZone.map(c => c.id))
}

{
    // 尊嫡：目标同槽装备已占用时不能作为获得者（装备不替换）
    const s = build(['cuiyan', 'huatuo', 'sunquan'], ['xiahouyuan', 'guanyu', 'machao'], 923)
    s.turnSerial = 8
    const cy = s.generals[3]
    const xy = s.generals[0]
    const mc = s.generals[2]
    cy.hand = [card('zod1', BasicCardName.DODGE, CardSuit.CLUB, 4)]
    s.deck = [
        card('jd_red3', BasicCardName.PEACH, CardSuit.HEART, 8),
        ...Array.from({ length: 8 }, (_, i) => card('zod_deck' + i, BasicCardName.DODGE, CardSuit.HEART, 4)),
    ]
    mc.equip.weapon = card('zod_bow', EquipmentCardName.KYLIN_BOW, CardSuit.SPADE, 5,
        CardCategory.EQUIPMENT, { attackRange: 5 })
    xy.equip.weapon = card('xy_weapon', EquipmentCardName.KYLIN_BOW, CardSuit.SPADE, 5,
        CardCategory.EQUIPMENT, { attackRange: 5 })
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'cuiyan_zundi', targetIndices: [0], cardIds: ['zod1'] } as any)
    handleRespond(s, AI_PLAYER_ID, { action: 'confirm' } as any)
    handleRespond(s, AI_PLAYER_ID, { targetIndex: 2 } as any)
    const dstPend = findPending(s, 'cuiyan_zundi_move_dst')
    const dstCandidates = (pendingCtx(dstPend).candidateIndices ?? []) as number[]
    check('尊嫡：同槽装备已占用的角色不能作为获得者', !dstCandidates.includes(0), dstCandidates)
    handleRespond(s, AI_PLAYER_ID, { targetIndex: 1 } as any)
    handleRespond(s, AI_PLAYER_ID, { cardId: 'zod_bow' } as any)
    check('尊嫡：装备移动到空槽位且不覆盖原装备',
        s.generals[1].equip.weapon?.id === 'zod_bow' && xy.equip.weapon?.id === 'xy_weapon',
        s.generals[1].equip.weapon?.id)
}


{
    // 巧变（张郃）：跳过出牌阶段 → 来源 → 获得者 → 具体牌；判定区的牌也能移动
    const s = build(['huatuo', 'sunquan', 'machao'], ['zhanghe_jie', 'xiahouyuan', 'guanyu'], 941)
    s.turnSerial = 9
    const zh = s.generals[0]
    const xy = s.generals[1]
    zh.hand = [card('qb1', BasicCardName.DODGE, CardSuit.HEART, 4)]
    xy.judgeZone = [card('qb_leo', TrickCardName.OVERINDULGENCE, CardSuit.SPADE, 6,
        CardCategory.TRICK, { trickType: TrickType.DELAYED })]
    beginActionPhase(s, zh)
    check('巧变：出牌阶段开始询问跳过', !!findPending(s, 'zhanghe_qiaobian'), queue(s))
    handleRespond(s, AI_PLAYER_ID, { action: 'confirm' } as any)
    handleRespond(s, AI_PLAYER_ID, { cardIds: ['qb1'] } as any)
    check('巧变：弃牌后选择移动来源', !!findPending(s, 'zhanghe_qiaobian_move'), queue(s))
    handleRespond(s, AI_PLAYER_ID, { targetIndex: 1 } as any)
    check('巧变：选择牌的去处', !!findPending(s, 'zhanghe_qiaobian_move_to'), queue(s))
    handleRespond(s, AI_PLAYER_ID, { targetIndex: 0 } as any)
    check('巧变：获得者确定后选择具体牌', !!findPending(s, 'zhanghe_qiaobian_move_card'), queue(s))
    handleRespond(s, AI_PLAYER_ID, { cardId: 'qb_leo' } as any)
    check('巧变：判定区的牌移动到目标判定区',
        zh.judgeZone.some(c => c.id === 'qb_leo') && xy.judgeZone.length === 0,
        zh.judgeZone.map(c => c.id))
}

console.log('[竞版调整：界伏完 / 界刘封 / 界貂蝉 / 张郃-竞]')
{
    check('界伏完 / 界刘封 / 张郃-竞均有定义',
        !!getGeneralById('fuwan_jie') && !!getGeneralById('liufeng_jie') && !!getGeneralById('zhanghe_jie'))
    check('乱斗池含竞版新武将',
        BRAWL_POOL_IDS.includes('fuwan_jie') && BRAWL_POOL_IDS.includes('liufeng_jie')
        && BRAWL_POOL_IDS.includes('zhanghe_jie'))
    check('乱斗池不再含旧版武将',
        !BRAWL_POOL_IDS.includes('fuwan') && !BRAWL_POOL_IDS.includes('liufeng')
        && !BRAWL_POOL_IDS.includes('zhanghe')
        && !getGeneralById('liufeng') && !getGeneralById('zhanghe'))
    check('界貂蝉技能含巧计',
        (getGeneralById('diaochan_jie')?.skills ?? []).some((s) => s.id === 'diaochan_jie_qiaoji'))
    check('界貂蝉不再自带离间',
        !(getGeneralById('diaochan_jie')?.skills ?? []).some((s) => s.id === 'diaochan_lijian'))
}

{
    // 巧计（界貂蝉）：游戏开始时从【离间】【离魂】二选一
    const s = build(['diaochan_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 940)
    const dc = s.generals[3]
    triggerQiaojiChoose(s)
    const prompt = findPending(s, 'diaochan_jie_qiaoji')
    const opts = (pendingCtx(prompt).options ?? []) as { action: string }[]
    check('开局询问巧计', !!prompt, queue(s))
    check('巧计不可放弃', pendingCtx(prompt).mandatory === true)
    check('巧计选项为【离间】/【离魂】', opts.length === 2
        && opts.some((o) => o.action === 'lijian') && opts.some((o) => o.action === 'lihun'),
        opts.map((o) => o.action))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'lihun' } as any)
    check('巧计选择离魂后写入 acquiredSkills',
        dc.qiaojiSkill === 'diaochan_jie_lihun' && dc.acquiredSkills.includes('diaochan_jie_lihun'),
        `${dc.qiaojiSkill}/${dc.acquiredSkills}`)
    check('巧计结算后不再询问', !findPending(s, 'diaochan_jie_qiaoji'), queue(s))

    const s2 = build(['diaochan_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 941)
    const dc2 = s2.generals[3]
    triggerQiaojiChoose(s2)
    handleRespond(s2, HUMAN_PLAYER_ID, { action: 'lijian' } as any)
    check('巧计选择离间后写入 acquiredSkills',
        dc2.qiaojiSkill === 'diaochan_lijian' && dc2.acquiredSkills.includes('diaochan_lijian'),
        `${dc2.qiaojiSkill}/${dc2.acquiredSkills}`)

    // 规则 AI 自动完成巧计，避免开局询问卡住整局
    const s3 = build(['diaochan_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 943)
    const dc3 = s3.generals[3]
    triggerQiaojiChoose(s3)
    aiAct(s3, HUMAN_PLAYER_ID)
    check('规则 AI 会自动完成巧计',
        !!dc3.qiaojiSkill && !findPending(s3, 'diaochan_jie_qiaoji'), `${dc3.qiaojiSkill} ${queue(s3)}`)
}

{
    // 离魂（界貂蝉）：弃1张牌并翻面，获得一名男性角色的所有手牌；出牌阶段结束时交还其体力值张牌
    const s = build(['diaochan_jie', 'sunquan', 'huatuo'], ['zhangfei', 'guojia', 'zhenji'], 942)
    s.turnSerial = 1
    const dc = s.generals[3]
    const zf = s.generals[0]
    dc.acquiredSkills = ['diaochan_jie_lihun']
    dc.hand = [
        card('lh1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('lh2', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ]
    zf.hand = [
        card('lh_a', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('lh_b', BasicCardName.DODGE, CardSuit.DIAMOND, 4),
    ]
    zf.hp = 2
    const res = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'diaochan_jie_lihun', cardIds: ['lh1'], targetIndices: [0] } as any)
    check('离魂可以发动', !(res && 'error' in res), res)
    check('离魂弃一张牌并翻面', !dc.hand.some((c) => c.id === 'lh1') && dc.flipped === true,
        `${dc.flipped}/${dc.hand.map((c) => c.id)}`)
    check('离魂获得目标所有手牌',
        zf.hand.length === 0 && dc.hand.some((c) => c.id === 'lh_a') && dc.hand.some((c) => c.id === 'lh_b'),
        dc.hand.map((c) => c.id))
    check('离魂记录交还目标与张数',
        dc.lihunTargetIndex === 0 && dc.lihunDebt === 2, `${dc.lihunTargetIndex}/${dc.lihunDebt}`)
    const again = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'diaochan_jie_lihun', cardIds: [dc.hand[0].id], targetIndices: [0] } as any)
    check('离魂本回合已发动过', !!(again && 'error' in again), again)
    s.pendingResponseQueue = []
    enterDiscardPhaseOrSkip(s, dc)
    const lhPickQ = findPending(s, 'diaochan_jie_lihun_return')
    check('离魂：阶段结束弹出人工选牌窗口', !!lhPickQ, queue(s))
    check('离魂：选牌窗口承接后清空旧记录',
        dc.lihunTargetIndex === undefined && dc.lihunDebt === undefined,
        `${dc.lihunTargetIndex}/${dc.lihunDebt}`)
    if (lhPickQ) {
        const lhAskCtx = pendingCtx(lhPickQ)
        check('离魂：人工窗口要求交还 2 张手牌并可任选',
            lhAskCtx.count === 2 && lhAskCtx.minCount === 2 && lhAskCtx.mandatory === true
            && Array.isArray(lhAskCtx.candidateCardIds) && lhAskCtx.candidateCardIds.length === 3,
            `${lhAskCtx.count}/${lhAskCtx.minCount}/${JSON.stringify(lhAskCtx.candidateCardIds)}`)
        handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['lh2', 'lh_b'] } as any)
    }
    check('离魂：按玩家选择交还指定牌', zf.hand.length === 2
        && zf.hand.some(c => c.id === 'lh2') && zf.hand.some(c => c.id === 'lh_b')
        && dc.hand.some(c => c.id === 'lh_a'),
        `zf=${zf.hand.map(c => c.id)}/dc=${dc.hand.map(c => c.id)}`)
    check('离魂：交还后清空记录',
        dc.lihunTargetIndex === undefined && dc.lihunDebt === undefined,
        `${dc.lihunTargetIndex}/${dc.lihunDebt}`)
}

{
    // 离魂（界貂蝉）：获得手牌的那名角色在出牌阶段内阵亡 → 阶段结束时无处交还，
    // 手牌必须留在自己手里（旧实现走「静默弃置最不值钱的 lihunDebt 张」兜底，整副手牌会凭空消失）
    const s = build(['diaochan_jie', 'sunquan', 'huatuo'], ['zhangfei', 'guojia', 'zhenji'], 943)
    s.turnSerial = 1
    const dc = s.generals[3]
    const zf = s.generals[0]
    dc.acquiredSkills = ['diaochan_jie_lihun']
    dc.hand = [
        card('lhx1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('lhx2', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ]
    zf.hand = [
        card('lhx_a', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('lhx_b', BasicCardName.DODGE, CardSuit.DIAMOND, 4),
    ]
    zf.hp = 2
    const r = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'diaochan_jie_lihun', cardIds: ['lhx1'], targetIndices: [0] } as any)
    check('离魂(阵亡)：可以发动', !(r && 'error' in r), r)
    // 目标在出牌阶段内阵亡
    zf.alive = false
    zf.hp = 0
    s.pendingResponseQueue = []
    const discardBefore = s.discard.length
    enterDiscardPhaseOrSkip(s, dc)
    const dcIds = dc.hand.map(c => c.id).sort()
    check('离魂(阵亡)：阶段结束时不再询问交还', !findPending(s, 'diaochan_jie_lihun_return'), queue(s))
    check('离魂(阵亡)：手牌不因无处交还而消失',
        dcIds.length === 3 && ['lhx2', 'lhx_a', 'lhx_b'].every(id => dcIds.includes(id)), dcIds.join(','))
    check('离魂(阵亡)：不会把牌静默丢进弃牌堆',
        !s.discard.slice(discardBefore).some(c => ['lhx2', 'lhx_a', 'lhx_b'].includes(c.id)),
        s.discard.slice(discardBefore).map(c => c.id).join(','))
    check('离魂(阵亡)：清空记录', dc.lihunTargetIndex === undefined && dc.lihunDebt === undefined,
        `${dc.lihunTargetIndex}/${dc.lihunDebt}`)
}

{
    // 张郃-竞：游戏开始时额外摸两张
    const st = createLocalMatch(Faction.WARM, 950)
    st.phase = GamePhase.DEPLOY
    st.deployState = { warmDeployed: false, coolDeployed: false }
    const warmPicked = ['caocao', 'sunquan', 'huatuo'].map((id) => getGeneralById(id)!)
    const coolPicked = ['zhanghe_jie', 'guojia', 'zhenji'].map((id) => getGeneralById(id)!)
    st.pickState!.warmPicked = warmPicked
    st.pickState!.coolPicked = coolPicked
    localDeployGenerals(st, Faction.COOL, 'zhanghe_jie', 'guojia', 'zhenji')
    localDeployGenerals(st, Faction.WARM, 'caocao', 'sunquan', 'huatuo')
    const zh = st.generals.find((g) => g.generalId === 'zhanghe_jie')!
    const zhenji = st.generals.find((g) => g.generalId === 'zhenji')!
    check('张郃-竞开局额外摸两张', zh.hand.length === 6, zh.hand.length)
    check('同阵营边锋只摸四张（对照）', zhenji.hand.length === 4, zhenji.hand.length)
    check('张郃-竞开局不询问巧计', !st.pendingResponseQueue.some((p) => pendingCtx(p).skillId === 'diaochan_jie_qiaoji'),
        queue(st))
}

{
    // 巧变（张郃-竞）：本回合有阶段被跳过 → 回合结束摸一张
    const s = build(['zhanghe_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 951)
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.TURN_END
    s.pendingResponseQueue = []
    const zh = s.generals[3]
    zh.hand = []
    zh.skippedPhasesThisTurn = ['draw']
    s.deck = Array.from({ length: 8 }, (_, i) => card('qb' + i, BasicCardName.DODGE, CardSuit.HEART, 3))
    finishTurn(s)
    check('巧变：有阶段被跳过时回合结束摸一张', zh.hand.length === 1, zh.hand.length)

    const s2 = build(['zhanghe_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 952)
    s2.activeGeneralIndex = 3
    s2.turnPhase = TurnPhase.TURN_END
    s2.pendingResponseQueue = []
    const zh2 = s2.generals[3]
    zh2.hand = []
    zh2.skippedPhasesThisTurn = []
    s2.deck = Array.from({ length: 8 }, (_, i) => card('qb2_' + i, BasicCardName.DODGE, CardSuit.HEART, 3))
    finishTurn(s2)
    check('巧变：没有阶段被跳过则不摸牌', zh2.hand.length === 0, zh2.hand.length)
}

{
    // 谋溃（界伏完）：摸一张牌；此【杀】未造成伤害时再弃一张牌
    const s = build(['fuwan_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 960)
    s.turnSerial = 1
    const fw = s.generals[3]
    const cc = s.generals[0]
    fw.equip.weapon = card('mk_bow', EquipmentCardName.KYLIN_BOW, CardSuit.SPADE, 5,
        CardCategory.EQUIPMENT, { attackRange: 5 })
    fw.hand = [card('mk1', BasicCardName.ATTACK, CardSuit.SPADE, 8)]
    cc.hand = [card('mk_dodge', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s.deck = Array.from({ length: 10 }, (_, i) => card('mkd' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'mk1', targetIndices: [0] } as any)
    const mkPrompt = findPending(s, 'fuwan_jie_moukui')
    const mkOpts = (pendingCtx(mkPrompt).options ?? []) as { action: string }[]
    check('谋溃（竞）：使用【杀】后询问', !!mkPrompt, queue(s))
    check('谋溃（竞）：选项为摸一 / 弃一 / 都选',
        mkOpts.some((o) => o.action === 'moukui_jing_draw')
        && mkOpts.some((o) => o.action === 'moukui_jing_discard')
        && mkOpts.some((o) => o.action === 'moukui_jing_both'), mkOpts.map((o) => o.action))
    const mkHandBefore = fw.hand.length
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'moukui_jing_draw' } as any)
    check('谋溃（竞）：立刻摸一张牌', fw.hand.length === mkHandBefore + 1, fw.hand.length)
    handleRespond(s, AI_PLAYER_ID, { cardId: 'mk_dodge' } as any)
    const mkBacklash = findPending(s, 'fuwan_jie_moukui')
    check('谋溃（竞）：未造成伤害时询问自己弃哪张牌',
        !!mkBacklash && pendingCtx(mkBacklash).mode === 'discard', queue(s))
    if (mkBacklash) {
        handleRespond(s, HUMAN_PLAYER_ID, { cardId: fw.hand[0].id } as any)
    }
    check('谋溃（竞）：自行选择后弃一张牌', fw.hand.length === mkHandBefore, fw.hand.length)
}

{
    // 谋溃（界伏完）：两项都选且未造成伤害 → 失去1点体力
    const s = build(['fuwan_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 961)
    s.turnSerial = 1
    const fw = s.generals[3]
    const cc = s.generals[0]
    fw.equip.weapon = card('mk_bow2', EquipmentCardName.KYLIN_BOW, CardSuit.SPADE, 5,
        CardCategory.EQUIPMENT, { attackRange: 5 })
    fw.hand = [card('mk2', BasicCardName.ATTACK, CardSuit.SPADE, 9)]
    // 给目标两张【闪】：都选要随机弃其一张，剩下的那张仍能抵消此【杀】
    cc.hand = [
        card('mk_dodge2a', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('mk_dodge2b', BasicCardName.DODGE, CardSuit.DIAMOND, 4),
        card('mk_wine', BasicCardName.WINE, CardSuit.SPADE, 9),
    ]
    s.deck = Array.from({ length: 10 }, (_, i) => card('mkd2_' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    const fwHp = fw.hp
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'mk2', targetIndices: [0] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'moukui_jing_both' } as any)
    const pick = s.pendingResponseQueue[0]
    check('谋溃（竞）：都选时先弃其一张牌',
        pick?.type === ResponseType.TRICK_TARGET_CARD_PICK, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'hand' } as any)
    const leftDodge = s.generals[0].hand.find((c) => c.name === BasicCardName.DODGE)
    handleRespond(s, AI_PLAYER_ID, { cardId: leftDodge?.id } as any)
    const mkBothBacklash = findPending(s, 'fuwan_jie_moukui')
    check('谋溃（竞）：都选反噬由自己选牌',
        !!mkBothBacklash && pendingCtx(mkBothBacklash).mode === 'discard', queue(s))
    if (mkBothBacklash) handleRespond(s, HUMAN_PLAYER_ID, { cardId: fw.hand[0].id } as any)
    check('谋溃（竞）：都选且未造成伤害时失去1点体力', fw.hp === fwHp - 1, fw.hp)
}

{
    // 谋溃（伏完）：发动任一项后，此【杀】被【闪】抵消即由目标弃置伏完一张牌
    const s = build(['fuwan', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 962)
    s.turnSerial = 1
    const fw = s.generals[3]
    const cc = s.generals[0]
    fw.equip.weapon = card('mk_bow3', EquipmentCardName.KYLIN_BOW, CardSuit.SPADE, 5,
        CardCategory.EQUIPMENT, { attackRange: 5 })
    fw.hand = [card('mk3', BasicCardName.ATTACK, CardSuit.SPADE, 10)]
    cc.hand = [card('mk_dodge3', BasicCardName.DODGE, CardSuit.HEART, 5)]
    s.deck = Array.from({ length: 10 }, (_, i) => card('mkd3_' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'mk3', targetIndices: [0] } as any)
    const mkPrompt = findPending(s, 'fuwan_moukui')
    check('谋溃（伏完）：使用【杀】后询问', !!mkPrompt, queue(s))
    const mkOpts = (pendingCtx(mkPrompt).options ?? []) as { action: string }[]
    check('谋溃（伏完）：只能选摸一或弃一',
        !mkOpts.some((o) => o.action === 'moukui_both')
        && mkOpts.filter((o) => o.action !== 'decline').length === 2,
        mkOpts.map((o) => o.action))
    const fwHandBefore = fw.hand.length
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'moukui_draw' } as any)
    check('谋溃（伏完）：选择摸一张牌', fw.hand.length === fwHandBefore + 1, fw.hand.length)
    handleRespond(s, AI_PLAYER_ID, { cardId: 'mk_dodge3' } as any)
    const penalty = s.pendingResponseQueue.find(p => p.type === ResponseType.TRICK_TARGET_CARD_PICK
        && pendingCtx(p).label === '谋溃' && pendingCtx(p).targetIndex === 3)
    check('谋溃（伏完）：被抵消后由目标自己选择弃伏完的牌',
        !!penalty && penalty.targetGeneralIndex === 0, queue(s))
    const fwHandBeforePenalty = fw.hand.length
    if (penalty) handleRespond(s, AI_PLAYER_ID, { action: 'hand' } as any)
    check('谋溃（伏完）：选择后弃置伏完一张牌', fw.hand.length === fwHandBeforePenalty - 1, fw.hand.length)
}

{
    // 谋溃（界伏完）：造成伤害则不再反噬
    const s = build(['fuwan_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 962)
    s.turnSerial = 1
    const fw = s.generals[3]
    const cc = s.generals[0]
    fw.equip.weapon = card('mk_bow3', EquipmentCardName.KYLIN_BOW, CardSuit.SPADE, 5,
        CardCategory.EQUIPMENT, { attackRange: 5 })
    fw.hand = [card('mk3', BasicCardName.ATTACK, CardSuit.SPADE, 10)]
    cc.hand = []
    s.deck = Array.from({ length: 10 }, (_, i) => card('mkd3_' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'mk3', targetIndices: [0] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'moukui_jing_draw' } as any)
    const afterDraw = fw.hand.length
    handleRespond(s, AI_PLAYER_ID, {} as any)
    check('谋溃（竞）：此【杀】造成伤害', cc.hp === cc.maxHp - 1, `${cc.hp}/${cc.maxHp}`)
    check('谋溃（竞）：造成伤害后不再自罚弃牌', fw.hand.length === afterDraw, fw.hand.length)
}

{
    // 谋溃（界伏完）：普通锦囊指定其他角色同样触发，结算后未造成伤害则反噬
    const s = build(['fuwan_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 963)
    s.turnSerial = 1
    const fw = s.generals[3]
    fw.hand = [
        card('mkz1', TrickCardName.DISMANTLE, CardSuit.SPADE, 4, CardCategory.TRICK, { trickType: 'instant' }),
        card('mkz2', BasicCardName.DODGE, CardSuit.CLUB, 2),
    ]
    s.generals[0].hand = [card('mkz_t0', BasicCardName.PEACH, CardSuit.HEART, 3)]
    s.deck = Array.from({ length: 10 }, (_, i) => card('mkzd' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    const res = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'mkz1', targetIndices: [0] } as any)
    check('谋溃（竞）：普通锦囊使用成功', !(res && 'error' in res), res)
    negateWindowTimeout(s)
    const mkzAsk = findPending(s, 'fuwan_jie_moukui')
    const mkzSettle = findPending(s, 'fuwan_jie_moukui_settle')
    check('谋溃（竞）：锦囊指定其他角色后询问', !!mkzAsk, queue(s))
    if (mkzAsk) {
        s.pendingResponseQueue = [mkzAsk, mkzSettle].filter(Boolean)
        const before = fw.hand.length
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'moukui_jing_draw' } as any)
        check('谋溃（竞）：锦囊也立即摸一张牌', fw.hand.length === before + 1, fw.hand.length)
        const settle = findPending(s, 'fuwan_jie_moukui_settle')
        check('谋溃（竞）：锦囊结算后入队检查', !!settle, queue(s))
        if (settle) {
            s.pendingResponseQueue = [settle]
            processAutoExecutePending(s)
            const mkzBacklash = findPending(s, 'fuwan_jie_moukui')
            check('谋溃（竞）：锦囊未造成伤害时询问弃哪张牌',
                !!mkzBacklash && pendingCtx(mkzBacklash).mode === 'discard', queue(s))
            if (mkzBacklash) handleRespond(s, HUMAN_PLAYER_ID, { cardId: fw.hand[0].id } as any)
            check('谋溃（竞）：锦囊未造成伤害时弃一张牌', fw.hand.length === before, fw.hand.length)
            const used = s.discard.find(c => c.id === 'mkz1') as any
            check('谋溃（竞）：结算后清空标记', !used || !used.__moukuiJing?.length, used?.__moukuiJing)
        }
    }
}

{
    // 谋溃（界伏完）：决斗造成伤害 → “未造成过伤害”的自罚不触发
    const s = build(['fuwan_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 964)
    s.turnSerial = 1
    const fw = s.generals[3]
    const cc = s.generals[0]
    fw.hand = [
        card('mkd_duel', TrickCardName.DUEL, CardSuit.SPADE, 1, CardCategory.TRICK, { trickType: 'instant' }),
        card('mkd_junk', BasicCardName.DODGE, CardSuit.CLUB, 2),
    ]
    cc.hand = [card('mkd_dodge', BasicCardName.DODGE, CardSuit.HEART, 4)]
    s.deck = Array.from({ length: 10 }, (_, i) => card('mkdd' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'mkd_duel', targetIndices: [0] } as any)
    negateWindowTimeout(s)
    const duelPending = s.pendingResponseQueue.find(p => p.type === ResponseType.ATTACK_DUEL)
    const mkDuelAsk = findPending(s, 'fuwan_jie_moukui')
    const mkDuelSettle = findPending(s, 'fuwan_jie_moukui_settle')
    check('谋溃（竞）：决斗进入出杀响应', !!duelPending, queue(s))
    if (duelPending) {
        s.pendingResponseQueue = [duelPending, mkDuelAsk, mkDuelSettle].filter(Boolean)
        handleRespond(s, AI_PLAYER_ID, {} as any)
        check('谋溃（竞）：决斗目标受到伤害', cc.hp === cc.maxHp - 1, `${cc.hp}/${cc.maxHp}`)
    }
    check('谋溃（竞）：决斗也询问', !!mkDuelAsk, queue(s))
    if (mkDuelAsk) {
        s.pendingResponseQueue = [mkDuelAsk, mkDuelSettle].filter(Boolean)
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'moukui_jing_draw' } as any)
        const afterDraw = fw.hand.length
        const settle = mkDuelSettle
        if (settle) {
            s.pendingResponseQueue = [settle]
            processAutoExecutePending(s)
        }
        check('谋溃（竞）：锦囊造成伤害后不再自罚弃牌', fw.hand.length === afterDraw, fw.hand.length)
    }
}

{
    // 谋溃（界伏完）：延时锦囊在判定结算后才检查是否造成伤害
    const s = build(['fuwan_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 965)
    s.turnSerial = 1
    const fw = s.generals[3]
    fw.hand = [
        card('mky1', TrickCardName.OVERINDULGENCE, CardSuit.SPADE, 6, CardCategory.TRICK, { trickType: 'delayed' }),
        card('mky2', BasicCardName.DODGE, CardSuit.CLUB, 2),
    ]
    s.deck = [
        card('mky_judge', BasicCardName.PEACH, CardSuit.SPADE, 3),
        ...Array.from({ length: 12 }, (_, i) => card('mkyd' + i, BasicCardName.PEACH, CardSuit.CLUB, 3)),
    ]
    const put = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'mky1', targetIndices: [0] } as any)
    check('谋溃（竞）：延时锦囊放置成功', !(put && 'error' in put), put)
    const mkDelayedAsk = findPending(s, 'fuwan_jie_moukui')
    check('谋溃（竞）：延时锦囊也询问', !!mkDelayedAsk, queue(s))
    if (mkDelayedAsk) {
        s.pendingResponseQueue = [mkDelayedAsk]
        const before = fw.hand.length
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'moukui_jing_draw' } as any)
        check('谋溃（竞）：延时锦囊立即摸一张牌', fw.hand.length === before + 1, fw.hand.length)
        s.activeGeneralIndex = 0
        s.turnPhase = TurnPhase.JUDGE
        startJudgePhase(s)
        check('延时锦囊判定前打开无懈窗口', !!s.negateWindow)
        negateWindowTimeout(s)
        const mkDelayedBacklash = findPending(s, 'fuwan_jie_moukui')
        check('谋溃（竞）：延时锦囊结算后询问自罚选牌',
            !!mkDelayedBacklash && pendingCtx(mkDelayedBacklash).mode === 'discard', queue(s))
        if (mkDelayedBacklash) handleRespond(s, HUMAN_PLAYER_ID, { cardId: fw.hand[0].id } as any)
        check('谋溃（竞）：延时锦囊结算后检查并自罚', fw.hand.length === before, fw.hand.length)
    }
}

{
    // 谋溃（界伏完）：群体锦囊按引擎展开的目标逐名询问；只指定自己的牌不询问
    const s = build(['fuwan_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 966)
    const fw = s.generals[3]
    fw.hand = [card('mkp1', TrickCardName.PEACH_GARDEN, CardSuit.HEART, 1, CardCategory.TRICK, { trickType: 'instant' })]
    s.generals[0].hp -= 1
    s.deck = Array.from({ length: 10 }, (_, i) => card('mkpd' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'mkp1', targetIndices: [] } as any)
    const mkAoeAsks = s.pendingResponseQueue.filter(p => pendingCtx(p).skillId === 'fuwan_jie_moukui')
    check('谋溃（竞）：群体锦囊对每名其他角色各询问一次', mkAoeAsks.length === 5, mkAoeAsks.length)

    const s2 = build(['fuwan_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 967)
    const fw2 = s2.generals[3]
    fw2.hand = [card('mkw1', TrickCardName.DRAW_TWO, CardSuit.HEART, 7, CardCategory.TRICK, { trickType: 'instant' })]
    s2.deck = Array.from({ length: 10 }, (_, i) => card('mkw' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    handleUseCard(s2, HUMAN_PLAYER_ID, { cardId: 'mkw1', targetIndices: [] } as any)
    check('谋溃（竞）：只指定自己的牌不询问',
        !s2.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'fuwan_jie_moukui'), queue(s2))
}

{
    // 侵凌（界刘封）：弃1张牌视为使用【杀】；造成伤害摸一张，否则弃置的牌成为“逆”
    const s = build(['liufeng_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 970)
    s.turnSerial = 1
    const lf = s.generals[3]
    const cc = s.generals[0]
    lf.equip.weapon = card('ql_bow', EquipmentCardName.KYLIN_BOW, CardSuit.SPADE, 5,
        CardCategory.EQUIPMENT, { attackRange: 5 })
    lf.hand = [card('ql1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    cc.hand = []
    s.deck = Array.from({ length: 10 }, (_, i) => card('qld' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    const res = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'liufeng_qinling', cardIds: ['ql1'], targetIndices: [0] } as any)
    check('侵凌可以发动', !(res && 'error' in res), res)
    check('侵凌本回合已发动过', lf.qinlingTurn === 1, lf.qinlingTurn)
    check('侵凌视为使用【杀】', s.pendingResponseQueue.some((p) => p.type === ResponseType.DODGE), queue(s))
    const lfHand = lf.hand.length
    handleRespond(s, AI_PLAYER_ID, {} as any)
    check('侵凌的【杀】造成伤害', cc.hp === cc.maxHp - 1, `${cc.hp}/${cc.maxHp}`)
    check('侵凌结算后清空视为牌记录', lf.qinlingCardId === undefined, lf.qinlingCardId)
    check('侵凌的【杀】造成伤害后摸一张牌', lf.hand.length === lfHand + 1, lf.hand.length)

    const s2 = build(['liufeng_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 971)
    s2.turnSerial = 1
    const lf2 = s2.generals[3]
    const cc2 = s2.generals[0]
    lf2.equip.weapon = card('ql_bow2', EquipmentCardName.KYLIN_BOW, CardSuit.SPADE, 5,
        CardCategory.EQUIPMENT, { attackRange: 5 })
    lf2.hand = [card('ql2', BasicCardName.DODGE, CardSuit.HEART, 4)]
    cc2.hand = [card('ql_dodge', BasicCardName.DODGE, CardSuit.DIAMOND, 5)]
    s2.deck = Array.from({ length: 10 }, (_, i) => card('qld2_' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    handleUseSkill(s2, HUMAN_PLAYER_ID, { skillId: 'liufeng_qinling', cardIds: ['ql2'], targetIndices: [0] } as any)
    handleRespond(s2, AI_PLAYER_ID, { cardId: 'ql_dodge' } as any)
    check('侵凌未造成伤害时弃置的牌成为“逆”',
        (lf2.generalPile ?? []).some((c) => c.id === 'ql2'), (lf2.generalPile ?? []).map((c) => c.id))
}

console.log('[乱斗扩充：界严颜 / 转马超]')
{
    // 拒战①（界严颜）：成为其他角色【杀】的目标后，与其各摸一张牌，然后其本回合不能再对你使用牌
    const s = build(['yanyan_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 811)
    const jj = s.generals[3]
    const jjSource = s.generals[2]
    s.activeGeneralIndex = 2
    s.activePlayerFaction = Faction.COOL
    s.attackUsedThisTurn = 0
    jj.hand = []
    jjSource.hand = [
        card('jj_slash', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('jj_dismantle', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: 'instant' }),
    ]
    s.deck = Array.from({ length: 8 }, (_, i) => card('jjd' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    handleUseCard(s, AI_PLAYER_ID, { cardId: 'jj_slash', targetIndices: [3] } as any)
    check('界严颜拒战在出闪之前询问', queue(s)[0] === 'skill_activate_confirm/yanyan_jie_juzhan', queue(s))
    check('界严颜不再额外挂出旧严颜转换技（yanyan_juzhan）的询问',
        !queue(s).some((q: string) => q === 'skill_activate_confirm/yanyan_juzhan'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('拒战令双方各摸一张牌', jj.hand.length === 1 && jjSource.hand.length === 2,
        `${jj.hand.length}/${jjSource.hand.length}`)
    check('拒战令来源本回合不能再对你使用牌',
        jjSource.forbiddenTargetIndices?.includes(3) === true && jjSource.forbiddenTargetTurn === 2,
        `${jjSource.forbiddenTargetIndices}/${jjSource.forbiddenTargetTurn}`)
    check('拒战结算后原【杀】仍要求目标出【闪】', queue(s)[0]?.startsWith('dodge'), queue(s))
    const jjHpBefore = jj.hp
    handleRespond(s, HUMAN_PLAYER_ID, {} as any)
    check('拒战结算后原【杀】继续结算并可造成伤害', jj.hp === jjHpBefore - 1,
        `${jjHpBefore} -> ${jj.hp}`)
    const jjBlocked = handleUseCard(s, AI_PLAYER_ID, { cardId: 'jj_dismantle', targetIndices: [3] } as any)
    check('拒战后来源对你的用牌被拒绝', !!jjBlocked && 'error' in jjBlocked, jjBlocked)
}

{
    // 拒战②（界严颜）：使用【杀】指定目标后，获得其一张牌，然后本回合不能再对其使用牌
    const s = build(['yanyan_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 812)
    const jj = s.generals[3]
    const victim = s.generals[2]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.attackUsedThisTurn = 0
    jj.hand = [card('jy_slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    victim.hand = [card('jy_v1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s.deck = Array.from({ length: 8 }, (_, i) => card('jyd' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'jy_slash', targetIndices: [2] } as any)
    check('拒战在用【杀】指定目标后询问', queue(s)[0] === 'skill_activate_confirm/yanyan_jie_juzhan', queue(s))
    check('界严颜使用【杀】时不会同时挂出旧严颜转换技询问',
        !queue(s).some((q: string) => q === 'skill_activate_confirm/yanyan_juzhan'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('拒战令自己本回合不能再对该目标使用牌',
        jj.forbiddenTargetIndices?.includes(2) === true && jj.forbiddenTargetTurn === 3,
        `${jj.forbiddenTargetIndices}/${jj.forbiddenTargetTurn}`)
    check('拒战可获取目标一张牌', queue(s)[0] === 'trick_target_card_pick/', queue(s))
    check('拒战询问获得牌时原【杀】的【闪】响应仍留在队列中',
        queue(s).some((q: string) => q.startsWith('dodge')), queue(s))
    const jjHandBefore = jj.hand.length
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'hand' } as any)
    check('拒战获得目标一张手牌',
        jj.hand.length === jjHandBefore + 1 && victim.hand.length === 0,
        `${jjHandBefore} -> ${jj.hand.length} / ${victim.hand.length}`)
    check('拒战获得牌后原【杀】继续询问目标出【闪】',
        queue(s)[0]?.startsWith('dodge'), queue(s))
    const victimHpBefore = victim.hp
    handleRespond(s, AI_PLAYER_ID, {} as any)
    check('拒战获得牌后原【杀】继续结算并可造成伤害', victim.hp === victimHpBefore - 1,
        `${victimHpBefore} -> ${victim.hp}`)
}

{
    // 拒战②（界严颜·回归）：同一回合对两名不同目标发动，禁限累加而不是后一次覆盖前一次
    // 现场 bug（种子 2627376889）：先对许攸发动拒战，再对界顾雍发动后，仍能对许攸用【过河拆桥】【杀】
    const s = build(['yanyan_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 8121)
    const jj = s.generals[3]
    const foeA = s.generals[2]
    const foeB = s.generals[1]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.attackUsedThisTurn = 0
    jj.equip.weapon = card('jj2_bow', EquipmentCardName.KYLIN_BOW, CardSuit.SPADE, 5,
        CardCategory.EQUIPMENT, { attackRange: 5 })
    jj.hand = [
        card('jj2_slash_a', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('jj2_slash_b', BasicCardName.ATTACK, CardSuit.CLUB, 7),
        card('jj2_dismantle_a', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: 'instant' }),
        card('jj2_dismantle_b', TrickCardName.DISMANTLE, CardSuit.SPADE, 4, CardCategory.TRICK, { trickType: 'instant' }),
    ]
    foeA.hand = [
        card('jj2_va1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('jj2_va2', BasicCardName.PEACH, CardSuit.HEART, 5),
    ]
    foeB.hand = [
        card('jj2_vb1', BasicCardName.DODGE, CardSuit.HEART, 6),
        card('jj2_vb2', BasicCardName.PEACH, CardSuit.HEART, 7),
    ]
    s.deck = Array.from({ length: 8 }, (_, i) => card('jj2d' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))

    // 第一次：对 foeA（座位 2）使用【杀】并发动拒战②
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'jj2_slash_a', targetIndices: [2] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'hand' } as any)
    handleRespond(s, AI_PLAYER_ID, {} as any)
    check('拒战②第一次发动只禁 foeA',
        jj.forbiddenTargetIndices?.length === 1 && jj.forbiddenTargetIndices[0] === 2,
        jj.forbiddenTargetIndices)

    // 第二次：同一回合对 foeB（座位 1）使用【杀】并再次发动拒战②
    s.attackUsedThisTurn = 0
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'jj2_slash_b', targetIndices: [1] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'hand' } as any)
    handleRespond(s, AI_PLAYER_ID, {} as any)
    check('拒战②同回合第二次发动：对两名角色的禁限都保留（不互相覆盖）',
        jj.forbiddenTargetIndices?.includes(2) === true && jj.forbiddenTargetIndices?.includes(1) === true
        && jj.forbiddenTargetTurn === 3,
        `${jj.forbiddenTargetIndices}/${jj.forbiddenTargetTurn}`)
    const backA = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'jj2_dismantle_a', targetIndices: [2] } as any)
    check('拒战②第二次发动后仍不能对第一名角色使用牌', !!backA && 'error' in backA, backA)
    const backB = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'jj2_dismantle_b', targetIndices: [1] } as any)
    check('拒战②后不能对第二名角色使用牌', !!backB && 'error' in backB, backB)
}

{
    // 飏驹（闪马超，原「转马超」改名）：本回合每对其他角色使用一张牌，距离 -1；
    // 摸牌阶段多摸 X 张（X = 与全场角色的最远距离）
    const s = build(['machao_shan', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 813)
    const mz = s.generals[3]
    check('转马超已改名为闪马超', getGeneralById('machao_shan')?.name === '闪马超',
        getGeneralById('machao_shan')?.name)
    const before = getAttackRange(mz, s.generals[0], s.generals)
    check('飏驹：还没对他人用牌时不减距离',
        !before.modifiers.some((m) => m.label === '飏驹') && before.distance === before.baseDistance,
        `${before.baseDistance} -> ${before.distance}`)
    mz.yangjuUsed = 1
    mz.yangjuTurn = s.turnSerial
    const after = getAttackRange(mz, s.generals[0], s.generals)
    check('飏驹：本回合对他人用一张牌后距离 -1',
        after.modifiers.some((m) => m.label === '飏驹') && after.distance === after.baseDistance - 1,
        `${after.baseDistance} -> ${after.distance}`)
    check('飏驹：摸牌阶段多摸「最远距离」张',
        yangjuDrawBonus(s, mz) === 3, yangjuDrawBonus(s, mz))
}

{
    // 追命（转马超）：声明颜色 + 令目标弃牌，展示同色牌后杀不计次数、不可响应、伤害+1
    const s = build(['machao_shan', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 814)
    const owner = s.generals[3]
    const victim = s.generals[2]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.attackUsedThisTurn = 0
    owner.hand = [card('zm_slash', BasicCardName.ATTACK, CardSuit.CLUB, 7)]
    victim.hand = [
        card('zm_junk', BasicCardName.WINE, CardSuit.CLUB, 2),
        card('zm_red', BasicCardName.DODGE, CardSuit.HEART, 5),
    ]
    s.deck = Array.from({ length: 8 }, (_, i) => card('zmd' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'zm_slash', targetIndices: [2] } as any)
    check('追命在用【杀】指定唯一目标后询问',
        queue(s)[0] === 'skill_activate_confirm/machao_shan_zhuiming', queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'red' } as any)
    check('追命令目标弃置一张牌', queue(s)[0] === 'skill_pick_card/machao_shan_zhuiming_discard', queue(s))
    handleRespond(s, AI_PLAYER_ID, { cardId: 'zm_junk' } as any)
    check('追命命中后此【杀】不计入次数', s.attackUsedThisTurn === 0, s.attackUsedThisTurn)
    check('追命命中后记录伤害加成', owner.zhuimingBonusCardId === 'zm_slash', owner.zhuimingBonusCardId)
    const zmDodge = s.pendingResponseQueue.find((p: any) => p.type === ResponseType.DODGE)
    check('追命命中后此【杀】不可被【闪】响应',
        pendingCtx(zmDodge).unavoidable === true, zmDodge?.context)
    const zmHp = victim.hp
    dealDamage(s, owner, victim, 1, 'zm_slash', { fromSlash: true })
    check('追命命中后此【杀】伤害+1', victim.hp === zmHp - 2, `${zmHp} -> ${victim.hp}`)
}

console.log('[乱斗扩充：SP张郃 / 族荀攸]')
{
    // 周旋②（SP张郃）：使用牌后按“旋”的数量摸牌，并移去一张“旋”
    const s = build(['zhanghe_sp', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 824)
    const zh = s.generals[3]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnSerial = 6
    // 让别人手牌更多，避免“手牌数全场唯一最多时X=1”
    s.generals[0].hand = [
        card('zz_a', BasicCardName.ATTACK, CardSuit.SPADE, 5),
        card('zz_b', BasicCardName.ATTACK, CardSuit.SPADE, 6),
    ]
    zh.hand = [card('zx_wine', BasicCardName.WINE, CardSuit.SPADE, 9)]
    zh.generalPile = [
        card('zx_p1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('zx_p2', BasicCardName.DODGE, CardSuit.CLUB, 3),
    ]
    s.deck = Array.from({ length: 8 }, (_, i) => card('zxd' + i, BasicCardName.PEACH, CardSuit.HEART, 4))
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'zx_wine', targetIndices: [] } as any)
    check('周旋按“旋”的数量摸牌', zh.hand.length === 2, zh.hand.length)
    check('周旋移去一张“旋”并置入弃牌堆',
        (zh.generalPile ?? []).length === 1 && s.discard.some((c: any) => c.id === 'zx_p1'),
        (zh.generalPile ?? []).map((c: any) => c.id))
}

{
    // 周旋①：弃牌阶段开始时可将至多五张手牌置于武将牌上，下个出牌阶段结束时收回
    const s = build(['zhanghe_sp', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 825)
    const zh = s.generals[3]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnSerial = 7
    s.turnPhase = TurnPhase.ACTION
    zh.hand = [
        card('zx1', BasicCardName.ATTACK, CardSuit.SPADE, 5),
        card('zx2', BasicCardName.DODGE, CardSuit.HEART, 6),
        card('zx3', BasicCardName.PEACH, CardSuit.CLUB, 7),
    ]
    enterDiscardPhaseOrSkip(s, zh)
    check('周旋在弃牌阶段开始时询问', !!findPending(s, 'zhanghe_sp_zhouxuan'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('周旋确认后询问放置的张数',
        queue(s)[0] === 'skill_pick_card/zhanghe_sp_zhouxuan', queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['zx1', 'zx2'] } as any)
    check('周旋将两张手牌置于武将牌上',
        (zh.generalPile ?? []).length === 2 && zh.hand.length === 1,
        `${(zh.generalPile ?? []).length}/${zh.hand.length}`)
    check('周旋记录“旋”的归属回合', zh.zhouxuanTurn === 7, zh.zhouxuanTurn)
    s.turnSerial = 8
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    enterDiscardPhaseOrSkip(s, zh)
    check('周旋在下个出牌阶段结束时收回“旋”',
        (zh.generalPile ?? []).length === 0 && zh.hand.length === 3,
        `${(zh.generalPile ?? []).length}/${zh.hand.length}`)
}

{
    // 百出①（族荀攸）：首次使用的“花色+类别”组合被记录，并随手记录一张普通锦囊牌名
    const s = build(['xunyou_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 826)
    const xy = s.generals[3]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnSerial = 9
    xy.daojieTurn = 9   // 本回合不触发蹈节，单独验证百出
    xy.hand = [card('bc1', TrickCardName.DRAW_TWO, CardSuit.SPADE, 7, CardCategory.TRICK, { trickType: 'instant' })]
    s.deck = Array.from({ length: 10 }, (_, i) => card('bcd' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'bc1', targetIndices: [] } as any)
    negateWindowTimeout(s)
    check('百出记录“花色+类别”组合', (xy.baichuCombos ?? []).includes('spade:trick'), xy.baichuCombos)
    check('百出记录一张普通锦囊牌名', (xy.baichuNames ?? []).length === 1, xy.baichuNames)
    check('百出：优先记录牌堆常见且关键的【无懈可击】', xy.baichuNames?.[0] === String(TrickCardName.NEGATE), xy.baichuNames)
    check('百出首次组合不授予奇策', !(xy.acquiredSkills ?? []).includes('xunyou_zu_qice'), xy.acquiredSkills)
}

{
    // 百出①重复组合：本轮视为拥有【奇策】，并可用它把所有手牌当普通锦囊使用
    const s = build(['xunyou_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 827)
    const xy = s.generals[3]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnSerial = 10
    xy.daojieTurn = 10
    xy.baichuCombos = ['spade:trick']
    xy.baichuNames = []
    xy.hand = [card('bc2', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: 'instant' })]
    s.deck = Array.from({ length: 10 }, (_, i) => card('bcd2' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'bc2', targetIndices: [0] } as any)
    negateWindowTimeout(s)
    check('百出重复组合后本轮视为拥有奇策',
        (xy.acquiredSkills ?? []).includes('xunyou_zu_qice'), xy.acquiredSkills)
    xy.hand = [
        card('zq1', BasicCardName.ATTACK, CardSuit.CLUB, 4),
        card('zq2', BasicCardName.DODGE, CardSuit.DIAMOND, 5),
    ]
    s.pendingResponseQueue = []
    const zqRes = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'xunyou_zu_qice', targetIndices: [] } as any)
    check('奇策可以发动', !(zqRes && 'error' in zqRes), zqRes)
    // 队列项的编码是「类型/技能id」；奇策的 context 带 skillId（荀攸 / 族荀攸各一份），
    // 断言只认类型前缀，免得技能 id 一变就误报。
    check('奇策进入选择锦囊', String(queue(s)[0] ?? '').startsWith('skill_qice_pick/'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'draw_two' } as any)
    negateWindowTimeout(s)
    check('奇策视为无中生有摸两张牌', xy.hand.length === 2, xy.hand.length)
}

{
    // 蹈节（族荀攸）：每回合第一次使用非伤害普通锦囊后，失去1点体力或一个锁定技，
    // 然后令一名同族角色获得此牌（同族 = 拥有同一宗族技；当前将池无其他宗族武将，故自己收回）
    const s = build(['xunyou_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 828)
    const xy = s.generals[3]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnSerial = 11
    xy.hand = [card('dj1', TrickCardName.DRAW_TWO, CardSuit.HEART, 8, CardCategory.TRICK, { trickType: 'instant' })]
    s.deck = Array.from({ length: 10 }, (_, i) => card('djd' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'dj1', targetIndices: [] } as any)
    negateWindowTimeout(s)
    const djAsk = findPending(s, 'xunyou_zu_daojie')
    check('蹈节在使用非伤害普通锦囊后询问', !!djAsk, queue(s))
    check('蹈节：锁定技询问带 mandatory: true（界面不渲染「放弃」）',
        pendingCtx(djAsk).mandatory === true, JSON.stringify(pendingCtx(djAsk).mandatory))
    if (djAsk) {
        s.pendingResponseQueue = [djAsk]
        const djHp = xy.hp
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'loseHp' } as any)
        check('蹈节失去1点体力', xy.hp === djHp - 1, `${djHp} -> ${xy.hp}`)
        check('蹈节无同族时自己收回此牌', xy.hand.some((c: any) => c.id === 'dj1'),
            xy.hand.map((c: any) => c.id))
        check('蹈节每回合限一次', xy.daojieTurn === 11, xy.daojieTurn)
    }
}

{
    // 蹈节的“失去锁定技”优先放弃【蹈节】自身，而不是【百出】
    const s = build(['xunyou_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 829)
    const xy = s.generals[3]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnSerial = 12
    xy.hand = [card('dj2', TrickCardName.DRAW_TWO, CardSuit.CLUB, 4, CardCategory.TRICK, { trickType: 'instant' })]
    s.deck = Array.from({ length: 10 }, (_, i) => card('djd2' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'dj2', targetIndices: [] } as any)
    negateWindowTimeout(s)
    const djAsk2 = findPending(s, 'xunyou_zu_daojie')
    check('蹈节的“失去锁定技”选项指向【蹈节】',
        pendingCtx(djAsk2).daojieLockedSkillId === 'xunyou_zu_daojie',
        pendingCtx(djAsk2).daojieLockedSkillId)
    if (djAsk2) {
        s.pendingResponseQueue = [djAsk2]
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'loseSkill' } as any)
        check('蹈节放弃的是【蹈节】而非【百出】',
            (xy.lostSkills ?? []).includes('xunyou_zu_daojie')
            && !(xy.lostSkills ?? []).includes('xunyou_zu_baichu'),
            xy.lostSkills)
    }
}

{
    // 百出：响应牌中，回合外【闪】算使用牌
    const s = build(['xunyou_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 830)
    const xy = s.generals[3]
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnSerial = 13
    s.turnPhase = TurnPhase.ACTION
    xy.baichuCombos = []
    xy.baichuNames = []
    xy.daojieTurn = 13
    xy.hand = [card('bc-dodge', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s.pendingResponseQueue = [{
        type: ResponseType.DODGE,
        targetGeneralIndex: 3,
        context: {
            attackerGeneralIndex: 0,
            attackCard: card('bc-atk', BasicCardName.ATTACK, CardSuit.SPADE, 7),
            requiredDodges: 1, dodgesReceived: 0,
        },
    }]
    const dodgeRes = handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'bc-dodge' } as any)
    check('百出：回合外使用【闪】响应也记录花色+类别',
        !(dodgeRes && 'error' in dodgeRes) && (xy.baichuCombos ?? []).includes('heart:basic'),
        { res: dodgeRes, combos: xy.baichuCombos })
}

{
    // 百出：响应【万箭齐发】的【闪】不算使用牌（规则集排除项）
    const s = build(['xunyou_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 831)
    const xy = s.generals[3]
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnSerial = 14
    s.turnPhase = TurnPhase.ACTION
    xy.baichuCombos = []
    xy.baichuNames = []
    xy.daojieTurn = 14
    xy.hand = [card('bc-aoe-dodge', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s.deck = [card('bc-aoe-d1', BasicCardName.DODGE, CardSuit.DIAMOND, 3)]
    s.pendingResponseQueue = [{
        type: ResponseType.AOE_DODGE,
        targetGeneralIndex: 3,
        context: {
            sourceGeneralIndex: 0,
            trickCardName: '万箭齐发',
            sourceCardId: 'aoe-card',
            trickTargetIndex: 3,
        },
    }]
    const aoeRes = handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'bc-aoe-dodge' } as any)
    check('百出：响应【万箭齐发】的【闪】不算使用牌',
        !(aoeRes && 'error' in aoeRes) && !(xy.baichuCombos ?? []).includes('heart:basic'),
        { res: aoeRes, combos: xy.baichuCombos })
}

{
    // 百出：响应使用【无懈可击】也算使用牌
    const s = build(['xunyou_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 832)
    const xy = s.generals[3]
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnSerial = 15
    s.turnPhase = TurnPhase.ACTION
    xy.baichuCombos = []
    xy.baichuNames = []
    xy.daojieTurn = 15
    xy.hand = [card('bc-wx', TrickCardName.NEGATE, CardSuit.SPADE, 11, CardCategory.TRICK, { trickType: TrickType.INSTANT })]
    s.discard = []
    s.negateWindow = {
        trickCardName: '无中生有', trickUserIndex: 0, trickTargetIndex: 3, trickTargetName: '族荀攸',
        trickCardId: 'trick-x', isCurrentlyNegated: false, hasFollowUpResponse: false,
        passedPlayerIds: [], startedAt: Date.now(), anyoneHasNegate: true,
    }
    const negRes = handleNegateRespond(s, HUMAN_PLAYER_ID, { cardId: 'bc-wx', generalIndex: 3 })
    check('百出：使用【无懈可击】响应也记录花色+类别',
        !(negRes && 'error' in negRes) && (xy.baichuCombos ?? []).includes('spade:trick'),
        { res: negRes, combos: xy.baichuCombos })
}

{
    // 族荀攸：奇策把全部手牌当非伤害锦囊后，蹈节能把全部实体牌收回
    const s = build(['xunyou_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 833)
    const xy = s.generals[3]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnSerial = 16
    s.turnPhase = TurnPhase.ACTION
    xy.acquiredSkills = ['xunyou_zu_qice']
    xy.baichuCombos = ['spade:trick']
    xy.baichuNames = []
    xy.daojieTurn = undefined
    xy.skillsUsedThisTurn = []
    xy.hand = [
        card('zq-r1', BasicCardName.ATTACK, CardSuit.CLUB, 4),
        card('zq-r2', BasicCardName.DODGE, CardSuit.DIAMOND, 5),
    ]
    s.deck = Array.from({ length: 10 }, (_, i) => card('zq-rd' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    const zqUse = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'xunyou_zu_qice', targetIndices: [] } as any)
    check('奇策（族荀攸）：可以发动', !(zqUse && 'error' in zqUse), zqUse)
    const qiceRes = handleRespond(s, HUMAN_PLAYER_ID, { action: 'draw_two' } as any)
    check('奇策：选无中生有结算', !(qiceRes && 'error' in qiceRes), qiceRes)
    negateWindowTimeout(s)
    const djAsk = findPending(s, 'xunyou_zu_daojie')
    check('奇策视为使用非伤害锦囊后触发【蹈节】', !!djAsk, queue(s))
    if (djAsk) {
        s.pendingResponseQueue = [djAsk]
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'loseHp' } as any)
        check('奇策+蹈节：全部奇策手牌均被蹈节收回',
            (xy.hand ?? []).some((c: any) => c.id === 'zq-r1')
            && (xy.hand ?? []).some((c: any) => c.id === 'zq-r2')
            && !s.discard.some((c: any) => c.id === 'zq-r1' || c.id === 'zq-r2'),
            `hand=${xy.hand.map((c: any) => c.id)} discard=${s.discard.map((c: any) => c.id)} ctx=${JSON.stringify(pendingCtx(djAsk))} log=${s.log.slice(-4).map((l: any) => l.text)}`)
    }
}

{
    // 族荀采：同一张牌同时触发【蹈节】与【点盏】时，先蹈节收回锦囊再结算点盏重铸
    const s = build(['xuncai_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 834)
    const xc = s.generals[3]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnSerial = 17
    s.turnPhase = TurnPhase.ACTION
    s.roundSerial = 5
    xc.daojieTurn = undefined
    xc.dianzhanRound = 5
    xc.dianzhanSuits = []
    xc.hand = [
        card('dz-trick', TrickCardName.DRAW_TWO, CardSuit.HEART, 7, CardCategory.TRICK, { trickType: TrickType.INSTANT }),
        card('dz-same', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('dz-other', BasicCardName.DODGE, CardSuit.CLUB, 4),
    ]
    s.deck = Array.from({ length: 12 }, (_, i) => card('dz-d' + i, BasicCardName.DODGE, CardSuit.DIAMOND, (i % 9) + 1))
    const useRes = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'dz-trick', targetIndices: [] } as any)
    check('点盏+蹈节：使用锦囊成功', !(useRes && 'error' in useRes), useRes)
    negateWindowTimeout(s)
    const djAsk = findPending(s, 'xuncai_zu_daojie')
    check('点盏+蹈节：先进入蹈节询问', !!djAsk, queue(s))
    check('点盏+蹈节：蹈节未结算前点盏延后（不提前记录花色）',
        !(xc.dianzhanSuits ?? []).includes(CardSuit.HEART), xc.dianzhanSuits)
    if (djAsk) {
        s.pendingResponseQueue = [djAsk]
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'loseHp' } as any)
        check('点盏+蹈节：蹈节收回锦囊后再点盏，重铸包含被收回的锦囊（2张同花色）',
            (xc.dianzhanSuits ?? []).includes(CardSuit.HEART)
            && s.log.some((l: any) => String(l.text ?? '').includes('【点盏】') && String(l.text ?? '').includes('重铸2张手牌')),
            `suits=${xc.dianzhanSuits} logs=${s.log.slice(-4).map((l: any) => l.text)}`)
    }
}

console.log('[乱斗扩充：谋曹爽 / 神刘备]')
{
    // 渐专①（谋曹爽）：出牌阶段使用牌时询问，选“摸X张牌”，X为本阶段发动次数
    const s = build(['caoshuang_mou', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 841)
    const cs = s.generals[3]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 21
    cs.hand = [card('jz_wine', BasicCardName.WINE, CardSuit.SPADE, 9)]
    s.deck = Array.from({ length: 10 }, (_, i) => card('jzd' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'jz_wine', targetIndices: [] } as any)
    check('渐专在使用牌后询问', !!findPending(s, 'caoshuang_mou_jianzhuan'), queue(s))
    const jzHandBefore = cs.hand.length
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'jianzhuan_2' } as any)
    check('渐专选择摸牌项后摸1张（X=1）', cs.hand.length === jzHandBefore + 1,
        `${jzHandBefore} -> ${cs.hand.length}`)
    check('渐专记录本阶段发动次数与已选项',
        cs.jianzhuanCount === 1 && (cs.jianzhuanUsedOptions ?? []).includes(2),
        `${cs.jianzhuanCount}/${cs.jianzhuanUsedOptions}`)

    // 渐专②：第二次发动 X=2，已用过的选项不再列出
    cs.wineDrunk = false
    cs.basicUsedThisTurn = []
    cs.wineUsedPhaseKey = undefined // 【酒】次数改为按出牌阶段记账，模拟新阶段额度
    cs.hand = [
        card('jz_wine2', BasicCardName.WINE, CardSuit.CLUB, 6),
        card('jz_x1', BasicCardName.ATTACK, CardSuit.CLUB, 3),
        card('jz_x2', BasicCardName.ATTACK, CardSuit.DIAMOND, 4),
        card('jz_x3', BasicCardName.DODGE, CardSuit.DIAMOND, 5),
    ]
    s.pendingResponseQueue = []
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'jz_wine2', targetIndices: [] } as any)
    const jzAsk2 = findPending(s, 'caoshuang_mou_jianzhuan')
    const jzOptions2 = (pendingCtx(jzAsk2).options ?? []).map((o: any) => o.action)
    check('渐专每项各限一次：第二次不再提供已用选项',
        !!jzAsk2 && !jzOptions2.includes('jianzhuan_2') && jzOptions2.length === 3, jzOptions2)
    const jzHandBefore2 = cs.hand.length
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'jianzhuan_4' } as any)
    check('渐专第二次发动按X=2弃置2张牌', cs.hand.length === jzHandBefore2 - 2,
        `${jzHandBefore2} -> ${cs.hand.length}`)
}

{
    // 渐专②：选项 3「重铸X张牌」的牌可以来自装备区
    const s = build(['caoshuang_mou', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 847)
    const cs = s.generals[3]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 28
    cs.hand = [card('jzr_hand', BasicCardName.WINE, CardSuit.SPADE, 9)]
    cs.equip = { [EquipSlot.ARMOR]: card('jzr_armor', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.CLUB, 2) }
    s.deck = Array.from({ length: 10 }, (_, i) => card('jzrd' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'jzr_hand', targetIndices: [] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'jianzhuan_3' } as any)
    check('渐专选项3可以重铸装备区的牌',
        s.discard.some((c: any) => c.id === 'jzr_armor') && !cs.equip[EquipSlot.ARMOR]
        && cs.hand.length === 1,
        `${cs.hand.map((c: any) => c.id)}/${cs.equip[EquipSlot.ARMOR]?.id}`)
}

{
    // 渐专③：本阶段四个选项都选过后，出牌阶段结束时随机删除一个选项
    const s = build(['caoshuang_mou', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 842)
    const cs = s.generals[3]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 22
    cs.jianzhuanUsedOptions = [1, 2, 3, 4]
    cs.jianzhuanCount = 4
    cs.hand = []
    enterDiscardPhaseOrSkip(s, cs)
    check('渐专四项用尽后随机删除一个选项',
        (cs.jianzhuanRemovedOptions ?? []).length === 1, cs.jianzhuanRemovedOptions)
    check('渐专删除选项后清空本阶段已选项',
        (cs.jianzhuanUsedOptions ?? []).length === 0 && (cs.jianzhuanCount ?? 0) === 0,
        `${cs.jianzhuanUsedOptions}/${cs.jianzhuanCount}`)
}

{
    // 返势（谋曹爽·觉醒）：结束阶段渐专剩余选项<2 → 执行三次剩余选项、+2体力上限、回复2体力、换技能
    const s = build(['caoshuang_mou', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 843)
    const cs = s.generals[3]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.DISCARD
    s.turnSerial = 23
    cs.jianzhuanRemovedOptions = [1, 2, 3]
    cs.hp = 2
    cs.maxHp = 4
    cs.hand = Array.from({ length: 6 }, (_, i) => card('fs' + i, BasicCardName.ATTACK, CardSuit.SPADE, 3))
    finishTurn(s)
    check('返势觉醒：加2点体力上限并回复2点体力',
        cs.maxHp === 6 && cs.hp === 4, `${cs.hp}/${cs.maxHp}`)
    check('返势觉醒：执行三次剩余选项（弃置3张牌）', cs.hand.length === 3, cs.hand.length)
    check('返势觉醒：失去【渐专】获得【覆斗】',
        (cs.lostSkills ?? []).includes('caoshuang_mou_jianzhuan')
        && (cs.acquiredSkills ?? []).includes('caoshuang_mou_fudou')
        && cs.awakened === true,
        `${cs.lostSkills}/${cs.acquiredSkills}`)
}

{
    // 覆斗（谋曹爽）：红色牌指定未伤害过你的唯一目标 → 各摸一张牌
    const s = build(['caoshuang_mou', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 844)
    const cs = s.generals[3]
    const victim = s.generals[2]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 24
    s.attackUsedThisTurn = 0
    cs.lostSkills = ['caoshuang_mou_jianzhuan']
    cs.acquiredSkills = ['caoshuang_mou_fudou']
    cs.hand = [card('fd_red', BasicCardName.ATTACK, CardSuit.HEART, 7)]
    victim.hand = []
    s.deck = Array.from({ length: 10 }, (_, i) => card('fdd' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'fd_red', targetIndices: [2] } as any)
    check('覆斗在红色牌指定唯一目标后询问',
        queue(s)[0] === 'skill_activate_confirm/caoshuang_mou_fudou', queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('覆斗令你与其各摸一张牌', cs.hand.length === 1 && victim.hand.length === 1,
        `${cs.hand.length}/${victim.hand.length}`)
}

{
    // 覆斗（谋曹爽）：黑色牌指定已对你造成过伤害的目标 → 各失去1点体力
    const s = build(['caoshuang_mou', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 845)
    const cs = s.generals[3]
    const enemy = s.generals[2]
    s.activeGeneralIndex = 2
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 25
    cs.lostSkills = ['caoshuang_mou_jianzhuan']
    cs.acquiredSkills = ['caoshuang_mou_fudou']
    dealDamage(s, enemy, cs, 1)
    check('覆斗记录已对你造成过伤害的角色',
        (cs.fudouDamagedBy ?? []).includes(2), cs.fudouDamagedBy)
    s.pendingResponseQueue = []
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.attackUsedThisTurn = 0
    cs.hand = [card('fd_black', BasicCardName.ATTACK, CardSuit.SPADE, 8)]
    s.deck = Array.from({ length: 10 }, (_, i) => card('fbd' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'fd_black', targetIndices: [2] } as any)
    check('覆斗在黑色牌指定已伤害过你的目标后询问',
        queue(s)[0] === 'skill_activate_confirm/caoshuang_mou_fudou', queue(s))
    const fdHp = cs.hp
    const fdEnemyHp = enemy.hp
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('覆斗令你与其各失去1点体力',
        cs.hp === fdHp - 1 && enemy.hp === fdEnemyHp - 1, `${cs.hp}/${enemy.hp}`)
}

{
    // 龙怒（神刘备·转换技）：出牌阶段开始时按阳/阴切换并结算摸牌
    const s = build(['liubei_shen', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 846)
    const lb = s.generals[3]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.DRAW
    s.turnSerial = 26
    lb.hp = 3
    lb.maxHp = 6
    lb.hand = []
    s.deck = Array.from({ length: 10 }, (_, i) => card('lnd' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    beginActionPhase(s, lb)
    check('龙怒（阳）：失去1点体力并摸已损失体力值张牌',
        lb.hp === 2 && lb.hand.length === 4, `${lb.hp}/${lb.hand.length}`)
    check('龙怒（阳）：本阶段红色手牌视为火【杀】',
        lb.longnuFirePhase === true && lb.longnuThunderPhase === false && lb.longnuYang === false,
        `${lb.longnuFirePhase}/${lb.longnuThunderPhase}/${lb.longnuYang}`)
    // 第二次出牌阶段：切换为阴
    s.turnPhase = TurnPhase.DRAW
    s.turnSerial = 27
    s.pendingResponseQueue = []
    const lbMax = lb.maxHp
    const lbHpBefore = lb.hp
    beginActionPhase(s, lb)
    check('龙怒（阴）：减1点体力上限并摸体力值张牌',
        lb.maxHp === lbMax - 1 && lb.hand.length === 4 + lbHpBefore, `${lb.maxHp}/${lb.hand.length}`)
    check('龙怒（阴）：本阶段锦囊牌视为雷【杀】',
        lb.longnuThunderPhase === true && lb.longnuFirePhase === false && lb.longnuYang === true,
        `${lb.longnuThunderPhase}/${lb.longnuFirePhase}`)
}

{
    // 龙怒转化：红色手牌当火【杀】使用且无距离限制
    const s = build(['liubei_shen', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 847)
    const lb = s.generals[3]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 28
    s.attackUsedThisTurn = 0
    lb.longnuFirePhase = true
    lb.hand = [card('ln_red', BasicCardName.DODGE, CardSuit.HEART, 5)]
    s.deck = Array.from({ length: 8 }, (_, i) => card('lncd' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    const lnRes = handleUseCard(s, HUMAN_PLAYER_ID,
        { cardId: 'ln_red', targetIndices: [1], extra: { longnu: true } } as any)
    check('龙怒可以把红色手牌当火【杀】使用（远距离无距离限制）',
        !(lnRes && 'error' in lnRes)
        && s.pendingResponseQueue.some((p: any) => p.type === ResponseType.DODGE),
        lnRes ?? queue(s))
}

{
    // 龙怒转化：红色锦囊（非基本牌）当火【杀】、锦囊当雷【杀】也必须按基本牌结算并消耗原牌
    for (const [label, fire, trickId, suit] of [
        ['阳·红锦囊化火杀', true, 'ln_red_trick', CardSuit.HEART],
        ['阴·锦囊化雷杀', false, 'ln_thunder_trick', CardSuit.SPADE],
    ] as const) {
        const s = build(['liubei_shen', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], fire ? 850 : 851)
        const lb = s.generals[3]
        s.activeGeneralIndex = 3
        s.activePlayerFaction = Faction.WARM
        s.turnPhase = TurnPhase.ACTION
        s.turnSerial = 31 + (fire ? 0 : 1)
        s.attackUsedThisTurn = 0
        lb.longnuFirePhase = fire
        lb.longnuThunderPhase = !fire
        lb.hand = [card(trickId, TrickCardName.HARVEST, suit, 5, CardCategory.TRICK, { trickType: TrickType.INSTANT })]
        s.deck = Array.from({ length: 8 }, (_, i) => card(`lntd${i}`, BasicCardName.PEACH, CardSuit.CLUB, 3))
        const res = handleUseCard(s, HUMAN_PLAYER_ID,
            { cardId: trickId, targetIndices: [2], extra: { longnu: true } } as any)
        check(`龙怒${label}：按【杀】消耗原牌并进入出闪询问`,
            !(res && 'error' in res) && !lb.hand.some((c: any) => c.id === trickId)
            && s.pendingResponseQueue.some((p: any) => p.type === ResponseType.DODGE),
            res ?? `${lb.hand.map((c: any) => c.name)} / ${queue(s)}`)
    }
}

{
    // 结营（神刘备）：已横置手牌上限+2；即将重置时取消
    const s = build(['liubei_shen', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 848)
    const lb = s.generals[3]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 29
    lb.hp = 4
    lb.maxHp = 4
    lb.chained = true
    lb.jieyingBonus = true
    check('结营令已横置的自己手牌上限+2', getHandLimit(lb) === 6, getHandLimit(lb))
    check('结营取消武将牌的重置', tryResetChain(s, lb, '测试') === false && lb.chained === true,
        lb.chained)
    lb.hp = 4
    dealDamage(s, s.generals[0], lb, 1, undefined, { nature: 'fire' })
    check('结营取消属性伤害后的重置', lb.chained === true, lb.chained)
}

{
    // 结营④：结束阶段横置一名其他角色，已横置的角色各摸一张牌
    const s = build(['liubei_shen', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 849)
    const lb = s.generals[3]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.DISCARD
    s.turnSerial = 30
    lb.chained = true
    lb.jieyingBonus = true
    lb.hand = []
    const jyOther = s.generals[0]
    jyOther.chained = false
    jyOther.hand = []
    // 己方孙权已横置、己方华佗未横置：结营优先横置未横置的队友（华佗），不走敌方曹操
    const jyAlly = s.generals[4]
    jyAlly.chained = true
    jyAlly.hand = []
    const jyUnchainedAlly = s.generals[5]
    jyUnchainedAlly.chained = false
    jyUnchainedAlly.hand = []
    s.deck = Array.from({ length: 10 }, (_, i) => card('jyd' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    // 只跑结束阶段：finishTurn 会接着开下一名角色的回合，队友摸牌阶段会混进计数
    runEndPhaseSkills(s, lb)
    check('结营在结束阶段横置一名未横置队友',
        !!(jyUnchainedAlly.chained as boolean) && !(jyOther.chained as boolean),
        `${jyUnchainedAlly.chained}/${jyOther.chained}`)
    check('结营只让己方横置的角色摸一张牌',
        lb.hand.length === 1 && jyAlly.hand.length === 1 && jyUnchainedAlly.hand.length === 1 && jyOther.hand.length === 0,
        `${lb.hand.length}/${jyAlly.hand.length}/${jyUnchainedAlly.hand.length}/${jyOther.hand.length} | ${s.log.slice(-8).map((l: any) => l.text).join(' / ')}`)
}

console.log('[乱斗扩充：神司马懿 / 界许劭]')
{
    // 忍戒（神司马懿）：受到伤害后 / 弃牌阶段弃置手牌后获得等量“忍”
    const s = build(['simayi_shen', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 851)
    const sm = s.generals[3]
    s.turnSerial = 41
    s.deck = Array.from({ length: 20 }, (_, i) => card('rjd' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    dealDamage(s, s.generals[0], sm, 2)
    check('忍戒受伤后获得2枚“忍”', (sm.renjieMarks ?? 0) === 2, sm.renjieMarks)

    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.DISCARD
    sm.hp = 2
    sm.hand = [
        card('rj1', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('rj2', BasicCardName.ATTACK, CardSuit.CLUB, 4),
        card('rj3', BasicCardName.DODGE, CardSuit.DIAMOND, 5),
        card('rj4', BasicCardName.DODGE, CardSuit.HEART, 6),
    ]
    // 占位一条待响应，避免弃牌后直接 finishTurn 推进到下一回合
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM, targetGeneralIndex: 0,
        context: { skillId: 'check_placeholder' },
    } as any]
    handleDiscard(s, HUMAN_PLAYER_ID, ['rj1', 'rj2'])
    check('忍戒弃牌阶段弃置2张手牌后再得2枚“忍”', (sm.renjieMarks ?? 0) === 4, sm.renjieMarks)

    // 客户端视图必须带上“忍”：漏了这一条，武将牌上的标记数在界面上永远是空的（作者报的那个 bug）
    const smView = toClientView(s, HUMAN_PLAYER_ID).generals[3]
    check('客户端视图带出“忍”标记数（武将牌展示用）', smView.renjieMarks === 4, String(smView.renjieMarks))
}

{
    // 拜印（神司马懿·觉醒）：准备阶段“忍”≥4 → 减1点体力上限，获得【极略】与五个子技能
    const s = build(['simayi_shen', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 852)
    const sm = s.generals[3]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.TURN_START
    s.turnSerial = 42
    s.deck = Array.from({ length: 30 }, (_, i) => card('byd' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    sm.renjieMarks = 4
    const byMax = sm.maxHp
    runTurnStart(s)
    check('拜印觉醒减1点体力上限', sm.maxHp === byMax - 1 && sm.awakened === true,
        `${byMax} -> ${sm.maxHp} / awakened=${sm.awakened}`)
    const jilue = ['simayi_shen_jilue', 'simayi_shen_guicai', 'simayi_shen_fangzhu',
        'simayi_shen_jizhi', 'simayi_shen_zhiheng', 'simayi_shen_wansha']
    check('拜印觉醒获得【极略】与五个子技能',
        jilue.every((id) => (sm.acquiredSkills ?? []).includes(id)), sm.acquiredSkills)
}

{
    // 极略·制衡（神司马懿）：每发动 1 次消耗 1 枚“忍”，忍不足则不能发动
    const s = build(['simayi_shen', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 853)
    const sm = s.generals[3]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 43
    s.deck = Array.from({ length: 20 }, (_, i) => card('rhd' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    sm.acquiredSkills = ['simayi_shen_jilue', 'simayi_shen_zhiheng']
    sm.renjieMarks = 2
    sm.hand = [
        card('rh1', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('rh2', BasicCardName.ATTACK, CardSuit.CLUB, 4),
    ]
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'simayi_shen_zhiheng', cardIds: ['rh1', 'rh2'] } as any)
    check('极略·制衡移去1枚“忍”', sm.renjieMarks === 1, sm.renjieMarks)
    check('极略·制衡弃2摸2（弃光手牌再额外摸1张）', sm.hand.length === 3, sm.hand.length)

    sm.skillsUsedThisTurn = []
    sm.hand = [card('rh3', BasicCardName.ATTACK, CardSuit.SPADE, 5)]
    sm.renjieMarks = 0
    const noRen = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'simayi_shen_zhiheng', cardIds: ['rh3'] } as any)
    check('“忍”不足时极略·制衡不能发动', !!noRen && 'error' in noRen, noRen)
}

{
    // 极略·集智（神司马懿）：使用非转化锦囊牌结算结束后，可移去1枚“忍”摸一张牌
    const s = build(['simayi_shen', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 854)
    const sm = s.generals[3]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 44
    s.deck = Array.from({ length: 20 }, (_, i) => card('rjd' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    sm.acquiredSkills = ['simayi_shen_jilue', 'simayi_shen_jizhi']
    sm.renjieMarks = 1
    sm.hand = [card('rjz', TrickCardName.DRAW_TWO, CardSuit.SPADE, 7, CardCategory.TRICK, { trickType: 'instant' })]
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'rjz', targetIndices: [] } as any)
    negateWindowTimeout(s)
    check('极略·集智在使用锦囊结算后询问',
        !!findPending(s, 'simayi_shen_jizhi'), queue(s))
    const jzHand = sm.hand.length
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'jizhi' } as any)
    check('极略·集智移去1枚“忍”并摸一张牌',
        sm.renjieMarks === 0 && sm.hand.length === jzHand + 1,
        `${sm.renjieMarks} / ${jzHand} -> ${sm.hand.length}`)
}

{
    // 极略·放逐（神司马懿）：选中目标后**由目标自己**二选一（与界曹丕【放逐】同文案同结算）
    const s = build(['caocao', 'guojia', 'zhenji'], ['simayi_shen', 'sunquan', 'huatuo'], 855)
    const sm = s.generals[3]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnSerial = 45
    s.deck = Array.from({ length: 20 }, (_, i) => card('fzd' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    sm.acquiredSkills = ['simayi_shen_fangzhu']
    sm.hp = 2
    sm.maxHp = 4 // 受伤后已损失 3 点 → X = 3
    sm.renjieMarks = 3 // 留余量：受伤时【忍戒】还会再加
    const fzVictim = s.generals[0]
    fzVictim.hand = [
        card('fz1', BasicCardName.DODGE, CardSuit.CLUB, 3),
        card('fz2', BasicCardName.DODGE, CardSuit.CLUB, 4),
        card('fz3', BasicCardName.DODGE, CardSuit.CLUB, 5),
        card('fz4', BasicCardName.DODGE, CardSuit.CLUB, 6),
    ]
    dealDamage(s, s.generals[1], sm, 1)
    check('极略·放逐：受伤后有“忍”时询问放逐目标', !!findPending(s, 'simayi_shen_fangzhu'), queue(s))
    const fzMarksBefore = sm.renjieMarks ?? 0
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    const fzChoice = s.pendingResponseQueue[0]
    const fzOpts = ((pendingCtx(fzChoice).options ?? []) as Array<{ action: string }>).map(o => o.action)
    check('极略·放逐：改由被选中的角色二选一（摸牌+翻面 / 弃牌失血）',
        pendingCtx(fzChoice).simayi_shen_fangzhu_stage === 'choice'
        && fzOpts.includes('draw') && fzOpts.includes('discard'),
        queue(s))
    check('极略·放逐发动即移去 1 枚“忍”',
        (sm.renjieMarks ?? 0) === fzMarksBefore - 1, `${fzMarksBefore}→${sm.renjieMarks}`)
    const fzHp = fzVictim.hp
    handleRespond(s, AI_PLAYER_ID, { action: 'discard' } as any)
    const fzPick: any = s.pendingResponseQueue[0]
    check('极略·放逐的「弃置」也交给本人自选（弃 X=3 张）',
        fzPick?.type === 'skill_pick_card'
        && fzPick?.context?.skillId === 'simayi_shen_fangzhu_discard'
        && fzPick?.context?.count === 3 && fzPick?.context?.mandatory === true,
        fzPick?.context)
    handleRespond(s, AI_PLAYER_ID, { cardIds: ['fz1', 'fz3', 'fz4'] } as any)
    check('极略·放逐选“弃牌失血”：弃 X 张并失去 1 点体力',
        fzVictim.hand.length === 1 && fzVictim.hand[0].id === 'fz2' && fzVictim.hp === fzHp - 1,
        `${fzVictim.hand.map((c: any) => c.id).join('/')} / ${fzHp}→${fzVictim.hp}`)}

{
    // 放逐的选项条件：目标牌数不足 X 时，「弃置」照样列出来但置灰（藏起来玩家会以为只有摸牌一条路）
    const s = build(['caocao', 'guojia', 'zhenji'], ['simayi_shen', 'sunquan', 'huatuo'], 856)
    const sm = s.generals[3]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnSerial = 46
    s.deck = Array.from({ length: 20 }, (_, i) => card('fpd' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    sm.acquiredSkills = ['simayi_shen_fangzhu']
    sm.hp = 2
    sm.maxHp = 4 // 受伤后已损失 3 点 → X = 3
    sm.renjieMarks = 3
    const poor = s.generals[0]
    poor.hand = [card('fp1', BasicCardName.DODGE, CardSuit.CLUB, 3)] // 只有 1 张，不够 3
    dealDamage(s, s.generals[1], sm, 1)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    const poorOpts = ((pendingCtx(s.pendingResponseQueue[0]).options ?? []) as Array<{ action: string; disabled?: boolean; disabledReason?: string }>)
    const poorDiscard = poorOpts.find(o => o.action === 'discard')
    check('放逐：牌不够 X 时「弃置」仍列出、但标成 disabled 并说明差几张',
        poorOpts.some(o => o.action === 'draw')
        && !!poorDiscard?.disabled && !!poorDiscard?.disabledReason,
        poorDiscard)
    // 即便 AI / 旧存档硬报 discard，也不能空转：退回摸牌并翻面
    const poorHand = poor.hand.length
    const poorHp = poor.hp
    handleRespond(s, AI_PLAYER_ID, { action: 'discard' } as any)
    check('放逐：硬报「弃置」但牌不够时退回摸牌并翻面',
        poor.hp === poorHp && poor.flipped === true && poor.hand.length === poorHand + 3,
        `${poor.hp}/${poor.flipped}/${poor.hand.length}`)
}

{
    // 极略·完杀（神司马懿）改为「非濒死角色于其回合内使用【桃】时可取消之」：
    // 不再是濒死期间的群体压制，也不自动消耗“忍”。取消流程见 `_checks-simayi-shen.ts`。
    const s = build(['simayi_shen', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 858)
    const sm = s.generals[0]
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.WARM
    s.turnSerial = 48
    s.deck = Array.from({ length: 20 }, (_, i) => card('wsd' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    sm.acquiredSkills = ['simayi_shen_wansha']
    sm.renjieMarks = 1
    const dying = s.generals[3]
    dying.hp = -1
    enterDyingState(s, s.generals[1], dying)
    check('极略·完杀：濒死期间不再压制其他角色的非锁定技',
        isSkillSuppressedByWansha(s, s.generals[1]) === false)
    check('极略·完杀：不再自动移去“忍”', sm.renjieMarks === 1, sm.renjieMarks)
}

{
    // 连破（神司马懿）：非锁定技，回合结束时询问；确认后才执行额外回合
    const s = build(['simayi_shen', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 857)
    const sm = s.generals[3]
    s.activeGeneralIndex = 4
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.TURN_END
    s.turnSerial = 47
    s.pendingResponseQueue = []
    sm.lianpoKillTurn = 47
    s.deck = Array.from({ length: 20 }, (_, i) => card('lpd' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    advanceAfterTurn(s)
    check('连破在回合结束时询问，不再自动执行额外回合',
        !!findPending(s, 'simayi_shen_lianpo') && s.activeGeneralIndex === 4, queue(s))
    const lianpoSerial = s.turnSerial
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('连破确认后由神司马懿执行额外回合',
        s.activeGeneralIndex === 3 && s.turnSerial > lianpoSerial,
        `${s.activeGeneralIndex}/${lianpoSerial}->${s.turnSerial}`)
}

{
    // 连破：放弃时必须接回收尾推进，回合不能停在 TURN_END
    const s = build(['simayi_shen', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 858)
    const sm = s.generals[3]
    s.activeGeneralIndex = 4
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.TURN_END
    s.turnSerial = 48
    s.pendingResponseQueue = []
    sm.lianpoKillTurn = 48
    s.deck = Array.from({ length: 20 }, (_, i) => card('lpe' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    advanceAfterTurn(s)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('连破放弃后不再询问且回合继续推进',
        !findPending(s, 'simayi_shen_lianpo') && sm.lianpoKillTurn === undefined && s.turnSerial > 48,
        `${queue(s)}/${s.turnSerial}`)
}

{
    // 伏骑（麹义）：描述覆盖普通锦囊牌，距离1的目标不能响应【决斗】
    const s = build(['quyi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 859)
    const qy = s.generals[3]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 49
    s.attackUsedThisTurn = 0
    s.pendingResponseQueue = []
    qy.hand = [card('fq_duel', TrickCardName.DUEL, CardSuit.SPADE, 1, CardCategory.TRICK, { trickType: 'instant' })]
    s.deck = Array.from({ length: 10 }, (_, i) => card('fqd' + i, BasicCardName.ATTACK, CardSuit.CLUB, 3))
    const fqNear = s.generals.findIndex((g, i) => i !== 3 && getAttackRange(qy, g, s.generals).distance === 1)
    check('伏骑：存在与麹义距离1的角色', fqNear >= 0, fqNear)
    if (fqNear >= 0) {
        const fqTarget = s.generals[fqNear]
        const fqHpBefore = fqTarget.hp
        handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'fq_duel', targetIndices: [fqNear] } as any)
        negateWindowTimeout(s)
        processAutoExecutePending(s)
        check('伏骑令距离1的目标不能响应【决斗】，直接受到1点伤害',
            fqTarget.hp === fqHpBefore - 1
            && !s.pendingResponseQueue.some((p: any) => p.type === ResponseType.ATTACK_DUEL),
            `${fqHpBefore}->${fqTarget.hp} ${queue(s)}`)
    }
}

{
    // 伏骑（麹义）：【南蛮入侵】对距离1的目标不再询问出【杀】，直接造成伤害
    const s = build(['quyi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 860)
    const qy = s.generals[3]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 50
    s.attackUsedThisTurn = 0
    s.pendingResponseQueue = []
    for (const g of s.generals) g.hand = []
    qy.hand = [card('fq_nm', TrickCardName.BARBARIANS, CardSuit.SPADE, 7, CardCategory.TRICK, { trickType: 'instant' })]
    s.deck = Array.from({ length: 10 }, (_, i) => card('fqnd' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    const nmNear = s.generals.findIndex((g, i) => i !== 3 && getAttackRange(qy, g, s.generals).distance === 1)
    if (nmNear >= 0) {
        const nmTarget = s.generals[nmNear]
        const nmHpBefore = nmTarget.hp
        const nmUse = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'fq_nm', targetIndices: [] } as any)
        negateWindowTimeout(s)
        const nmPending = s.pendingResponseQueue.find((p: any) =>
            p.type === ResponseType.AOE_ATTACK && p.targetGeneralIndex === nmNear)
        check('伏骑给距离1的【南蛮入侵】目标标记不可响应',
            !!nmPending && pendingCtx(nmPending).quyi_fuqi_noRespond === true,
            `${JSON.stringify(nmUse)} ${queue(s)}`)
        if (nmPending) {
            s.negateWindow = undefined
            s.pendingResponseQueue = [nmPending]
            checkAndOpenNegateWindow(s)
            negateWindowTimeout(s)
            processAutoExecutePending(s)
            check('伏骑目标无需出【杀】，无懈窗口关闭后直接受到1点伤害',
                nmTarget.hp === nmHpBefore - 1 && s.pendingResponseQueue.length === 0,
                `${nmHpBefore}->${nmTarget.hp} ${queue(s)} ${s.log.slice(-2).map((l: any) => l.text)}`)
        }
    } else {
        check('伏骑：【南蛮入侵】测试需要距离1的目标', false, nmNear)
    }
}

{
    // 盈门（界许劭）：回合开始时将“访客”补至四张，且不包含本局已上场的武将
    const s = build(['xushao_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 855)
    const xs = s.generals[3]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.TURN_START
    s.turnSerial = 45
    s.deck = Array.from({ length: 30 }, (_, i) => card('ymd' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    runTurnStart(s)
    check('盈门回合开始时“访客”补至4张',
        (xs.yingmenVisitors ?? []).length === 4, xs.yingmenVisitors)
    check('盈门“访客”不包含本局已上场的武将',
        (xs.yingmenVisitors ?? []).every((id) => !s.generals.some((g) => g.generalId === id)),
        xs.yingmenVisitors)
}

{
    // 评鉴（界许劭）：只临时选定一名“访客”的技能，不真正获得技能、不立刻移去访客
    const s = build(['xushao_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 856)
    const xs = s.generals[3]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 46
    s.deck = Array.from({ length: 20 }, (_, i) => card('pjd' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    xs.yingmenVisitors = ['machao', 'sunquan', 'guojia', 'zhenji']
    xs.hand = []
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'xushao_jie_pingjian' } as any)
    const pjAsk = findPending(s, 'xushao_jie_pingjian')
    check('评鉴列出“访客”的锁定技/无触发标签技能', !!pjAsk, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'pingjian:machao:machao_mashu' } as any)
    check('评鉴不写入 acquiredSkills（界许劭不能获得访客技能）',
        !(xs.acquiredSkills ?? []).includes('machao_mashu'), xs.acquiredSkills)
    check('评鉴只记录待发动的访客技能',
        (xs.xushaoJieGrants ?? []).includes('machao_mashu')
        && (xs.xushaoJieGrantVisitor ?? []).includes('machao'), `${xs.xushaoJieGrants}/${xs.xushaoJieGrantVisitor}`)
    check('尚未发动时不询问移去“访客”',
        !findPending(s, 'xushao_jie_pingjian_remove'), queue(s))
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'xushao_jie_pingjian' } as any)
    check('同一时间只能保留一个待发动的访客技能',
        !findPending(s, 'xushao_jie_pingjian'), queue(s))
    // 未到对应时机发动：下个回合开始只清空待发动技能，不移去访客
    s.pendingResponseQueue = []
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.TURN_START
    s.deck = Array.from({ length: 30 }, (_, i) => card('pjd2' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    const visitorsBefore = [...(xs.yingmenVisitors ?? [])]
    runTurnStart(s)
    check('未发动的评鉴技能失效，且不移去访客、不写入 acquiredSkills',
        (xs.xushaoJieGrants ?? []).length === 0
        && (xs.yingmenVisitors ?? []).join(',') === visitorsBefore.join(',')
        && !(xs.acquiredSkills ?? []).includes('machao_mashu'),
        `${xs.xushaoJieGrants}/xs.yingmenVisitors=${xs.yingmenVisitors}/acq=${xs.acquiredSkills}`)
}

{
    // 评鉴（界许劭）：对应时机实际发动后才移去访客，且“移去另一张访客”由玩家选择
    const s = build(['xushao_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 857)
    const xs = s.generals[3]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 47
    s.deck = Array.from({ length: 20 }, (_, i) => card('pjp' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    xs.yingmenVisitors = ['machao', 'sunquan', 'guojia', 'zhenji']
    xs.hand = []
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'xushao_jie_pingjian' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'pingjian:guojia:guojia_yiji' } as any)
    check('评鉴选定【遗计】后不立刻询问移去访客',
        !findPending(s, 'xushao_jie_pingjian_remove')
        && !(xs.acquiredSkills ?? []).includes('guojia_yiji'), queue(s))
    dealDamage(s, s.generals[0], xs, 1)
    const removeAsk = findPending(s, 'xushao_jie_pingjian_remove')
    check('评鉴技能受伤时机实际发动后才询问移去访客', !!removeAsk, queue(s))
    check('评鉴技能发动后清掉待发动记录',
        (xs.xushaoJieGrants ?? []).length === 0, xs.xushaoJieGrants)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'removeOther' } as any)
    const pickAsk = findPending(s, 'xushao_jie_pingjian_remove_pick')
    const pickActions = ((pickAsk?.context?.options ?? []) as { action: string }[]).map(o => o.action)
    check('移去另一张访客改为玩家选择', pickActions.length > 0, queue(s))
    check('选择项不含刚发动的访客', !pickActions.includes('remove:guojia'), pickActions)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'remove:zhenji' } as any)
    check('按玩家选择移去指定访客且不移去刚发动的访客',
        !(xs.yingmenVisitors ?? []).includes('zhenji') && (xs.yingmenVisitors ?? []).includes('guojia'),
        xs.yingmenVisitors)
    // 清空遗留询问后，可以再次评鉴下一个访客技能
    s.pendingResponseQueue = []
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'xushao_jie_pingjian' } as any)
    check('上一个访客技能消耗后可再次发动评鉴', !!findPending(s, 'xushao_jie_pingjian'), queue(s))
}

console.log('[陈琳：笔伐 / 颂词]')
{
    // 笔伐（改版）：结束阶段不再先摸一张牌，直接把一张牌扣置到目标武将牌上
    const s = build(['chenlin', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2111)
    const cl = s.generals[3]
    s.deck = [
        card('cl-d1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('cl-d2', BasicCardName.DODGE, CardSuit.DIAMOND, 4),
    ]
    cl.hand = [card('cl-h1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    triggerBifa(s, cl)
    const bifaAsk = findPending(s, 'chenlin_bifa')
    check('笔伐：结束阶段询问发动', !!bifaAsk, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('笔伐：改版后确认发动不再摸牌',
        cl.hand.length === 1 && !cl.hand.some((c: any) => c.id === 'cl-d1'),
        cl.hand.map((c: any) => c.id))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['cl-h1'] } as any)
    check('笔伐：扣置一张手牌到目标武将牌上',
        s.generals[0].bifaCards?.length === 1 && cl.hand.length === 0,
        { onTarget: s.generals[0].bifaCards?.length, own: cl.hand.length })

    // 笔伐：手牌为空时不再询问（改版后没有「先摸一张」兜底）
    const s0 = build(['chenlin', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2112)
    const cl0 = s0.generals[3]
    cl0.hand = []
    triggerBifa(s0, cl0)
    check('笔伐：手牌与装备都为空时不询问', !findPending(s0, 'chenlin_bifa'), queue(s0))

    // 笔伐：「一张牌」含装备区 —— 只有装备时也能发动，并可以把装备扣置
    const s27 = build(['chenlin', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2116)
    const cl27 = s27.generals[3]
    cl27.hand = []
    cl27.equip = { ...cl27.equip, weapon: card('cl2-w', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6) } as any
    triggerBifa(s27, cl27)
    check('笔伐：只有装备牌时也可以发动', !!findPending(s27, 'chenlin_bifa'), queue(s27))
    handleRespond(s27, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    handleRespond(s27, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    const pickQ = s27.pendingResponseQueue.find((q: any) => q.type === ResponseType.SKILL_PICK_CARD)
    check('笔伐：扣置候选包含装备区的牌',
        (pendingCtx(pickQ ?? ({} as any)).candidateCardIds as string[] | undefined)?.includes('cl2-w') === true,
        JSON.stringify(pendingCtx(pickQ ?? ({} as any)).candidateCardIds))
    handleRespond(s27, HUMAN_PLAYER_ID, { cardIds: ['cl2-w'] } as any)
    check('笔伐：装备牌可以被扣置到目标武将牌上',
        s27.generals[0].bifaCards?.some((c: any) => c.id === 'cl2-w') === true,
        (s27.generals[0].bifaCards ?? []).map((c: any) => c.id))

    // 颂词：每阶段每名角色限一次
    const sc = build(['chenlin', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2113)
    const scTarget = sc.generals[0]
    sc.turnSerial = 5
    sc.turnPhase = TurnPhase.ACTION
    sc.deck = Array.from({ length: 12 }, (_, i) =>
        card('scd' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    scTarget.hp = 4
    scTarget.hand = [card('sc-h1', BasicCardName.PEACH, CardSuit.HEART, 2)]
    const sc1 = handleUseSkill(sc, HUMAN_PLAYER_ID, { skillId: 'chenlin_songci', targetIndices: [0] } as any)
    check('颂词：手牌少于体力者摸两张',
        !(sc1 as any)?.error && scTarget.hand.length === 3,
        (sc1 as any)?.error ?? scTarget.hand.length)
    const sc2 = handleUseSkill(sc, HUMAN_PLAYER_ID, { skillId: 'chenlin_songci', targetIndices: [0] } as any)
    check('颂词：同一阶段不能对同一角色再次发动', !!(sc2 as any)?.error, (sc2 as any)?.error)
    scTarget.hand = [card('sc-h2', BasicCardName.PEACH, CardSuit.HEART, 6)]
    sc.turnSerial = 6
    const sc3 = handleUseSkill(sc, HUMAN_PLAYER_ID, { skillId: 'chenlin_songci', targetIndices: [0] } as any)
    check('颂词：阶段变化后可对同一角色再次发动',
        !(sc3 as any)?.error && scTarget.hand.length === 3,
        (sc3 as any)?.error ?? scTarget.hand.length)

    // 颂词①：文本是「令一名角色」，可以对自己发动（手牌多于体力 → 自己摸两张）
    const scSelf = build(['chenlin', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2114)
    const clSelf = scSelf.generals[3]
    scSelf.turnSerial = 7
    scSelf.turnPhase = TurnPhase.ACTION
    scSelf.deck = Array.from({ length: 12 }, (_, i) =>
        card('scs' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    clSelf.hp = 3
    clSelf.hand = [card('scs-h1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    const scSelfUse = handleUseSkill(scSelf, HUMAN_PLAYER_ID,
        { skillId: 'chenlin_songci', targetIndices: [3] } as any)
    check('颂词：可以对自己发动', !(scSelfUse as any)?.error, (scSelfUse as any)?.error)
    check('颂词：对自己发动时自己摸两张', clSelf.hand.length === 3, clSelf.hand.length)

    // 颂词②：目标「须弃置两张」——只交 1 张不放行，交足 2 张才结算
    const scDiscard = build(['chenlin', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2115)
    const cl2 = scDiscard.generals[3]
    const victim = scDiscard.generals[0]
    scDiscard.turnSerial = 8
    scDiscard.turnPhase = TurnPhase.ACTION
    victim.hp = 2
    victim.hand = [
        card('scd-h1', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('scd-h2', BasicCardName.DODGE, CardSuit.CLUB, 4),
        card('scd-h3', BasicCardName.PEACH, CardSuit.HEART, 5),
    ]
    const scDiscardUse = handleUseSkill(scDiscard, HUMAN_PLAYER_ID,
        { skillId: 'chenlin_songci', targetIndices: [0] } as any)
    check('颂词：手牌多于体力者进入弃牌询问', !(scDiscardUse as any)?.error, (scDiscardUse as any)?.error)
    const scAsk = findPending(scDiscard, 'chenlin_songci_discard')
    check('颂词弃牌询问要求恰好两张',
        !!scAsk && pendingCtx(scAsk).count === 2 && pendingCtx(scAsk).exactCount === true,
        scAsk?.context)
    const scShort = handleRespond(scDiscard, AI_PLAYER_ID, { cardIds: ['scd-h1'] } as any)
    check('颂词：只交一张时引擎拒绝、询问仍在',
        !!(scShort as any)?.error && !!findPending(scDiscard, 'chenlin_songci_discard'),
        (scShort as any)?.error ?? queue(scDiscard))
    const scFull = handleRespond(scDiscard, AI_PLAYER_ID, { cardIds: ['scd-h1', 'scd-h2'] } as any)
    check('颂词：交足两张后真的弃掉两张',
        !(scFull as any)?.error && victim.hand.length === 1
        && victim.hand[0].id === 'scd-h3' && !findPending(scDiscard, 'chenlin_songci_discard'),
        (scFull as any)?.error ?? victim.hand.map((c: any) => c.id))
    // 颂词选项独立：同一阶段对同一角色先用弃牌项，之后可再用摸牌项
    scDiscard.deck = Array.from({ length: 8 }, (_, i) =>
        card('scd2-' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    const scBoth = handleUseSkill(scDiscard, HUMAN_PLAYER_ID, { skillId: 'chenlin_songci', targetIndices: [0] } as any)
    check('颂词：弃牌项与摸牌项各自限一次，同阶段可分别发动',
        !(scBoth as any)?.error && victim.hand.length === 3,
        (scBoth as any)?.error ?? victim.hand.length)
    // 颂词①「不大于」包含相等：手牌数等于体力值时走摸两张
    const scEq = build(['chenlin', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2116)
    const eqTarget = scEq.generals[0]
    scEq.turnSerial = 9
    scEq.turnPhase = TurnPhase.ACTION
    eqTarget.hp = 2
    eqTarget.hand = [
        card('sceq1', BasicCardName.PEACH, CardSuit.HEART, 2),
        card('sceq2', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    scEq.deck = Array.from({ length: 6 }, (_, i) =>
        card('sceqd' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    const scEqRes = handleUseSkill(scEq, HUMAN_PLAYER_ID, { skillId: 'chenlin_songci', targetIndices: [0] } as any)
    check('颂词：手牌数等于体力值时发动摸牌项',
        !(scEqRes as any)?.error && eqTarget.hand.length === 4,
        (scEqRes as any)?.error ?? eqTarget.hand.length)
}

{
    // 义绝（界关羽）：展示哪张手牌由**目标自己**选，不再由引擎随机抓一张
    const s = build(['guanyu_jie', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 9401)
    s.turnSerial = 1
    const gy = s.generals[3]
    const victim = s.generals[0]
    gy.hand = [card('yj-cost', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('yj-keep', BasicCardName.PEACH, CardSuit.HEART, 3)]
    victim.hand = [card('yj-black', BasicCardName.DODGE, CardSuit.CLUB, 6),
        card('yj-red', BasicCardName.DODGE, CardSuit.HEART, 9)]
    const yjRes = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'guanyu_jie_yijue', cardIds: ['yj-cost'], targetIndices: [0],
    } as any)
    check('义绝：发动后请目标自己选一张手牌展示', !(yjRes && 'error' in yjRes), JSON.stringify(yjRes))
    const yjAsk: any = findPending(s, 'guanyu_jie_yijue_show')
    check('义绝：选牌询问落在目标身上、只给目标手牌',
        !!yjAsk && yjAsk.targetGeneralIndex === 0
        && (yjAsk.context as any).mode === 'show'
        && String((yjAsk.context as any).candidateCardIds).includes('yj-black'),
        yjAsk && `${yjAsk.targetGeneralIndex}/${JSON.stringify((yjAsk.context as any).candidateCardIds)}`)

    // 目标明确挑黑色那张 —— 引擎必须照它结算，而不是自己随机挑
    handleRespond(s, victim.playerId!, { cardIds: ['yj-black'] } as any)
    check('义绝：目标选黑牌 → 按黑牌结算（非锁定技失效 + 不能用打手牌）',
        victim.yijueNoSkillTurn === s.turnSerial && victim.cannotUseHandTurn === s.activeGeneralIndex,
        `noSkill=${victim.yijueNoSkillTurn} cannotUse=${victim.cannotUseHandTurn}`)
    check('义绝：黑牌留在目标手里', victim.hand.some(c => c.id === 'yj-black'),
        victim.hand.map(c => c.id))

    // 同一批再用一次：目标挑红牌 → 牌归关羽
    s.turnSerial = 2
    gy.skillsUsedThisTurn = []
    gy.hand = [card('yj-cost2', BasicCardName.ATTACK, CardSuit.SPADE, 8)]
    const yjRes2 = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'guanyu_jie_yijue', cardIds: ['yj-cost2'], targetIndices: [0],
    } as any)
    check('义绝：第二回合可再发动', !(yjRes2 && 'error' in yjRes2), JSON.stringify(yjRes2))
    handleRespond(s, victim.playerId!, { cardIds: ['yj-red'] } as any)
    check('义绝：目标选红牌 → 该牌交给关羽',
        gy.hand.some(c => c.id === 'yj-red') && !victim.hand.some(c => c.id === 'yj-red'),
        `gy=${gy.hand.map(c => c.id)} victim=${victim.hand.map(c => c.id)}`)
}

{
    // 义绝：AI 当目标时会自己选牌，且宁可交红色（丢一张）也不吃黑色那串减益
    const s = build(['guanyu_jie', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 9402)
    s.turnSerial = 1
    const gy = s.generals[3]
    const victim = s.generals[0]
    gy.hand = [card('yj2-cost', BasicCardName.ATTACK, CardSuit.SPADE, 9)]
    victim.hand = [card('yj2-red', BasicCardName.PEACH, CardSuit.HEART, 4),
        card('yj2-black', BasicCardName.DODGE, CardSuit.SPADE, 2)]
    const yjRes = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'guanyu_jie_yijue', cardIds: ['yj2-cost'], targetIndices: [0],
    } as any)
    check('义绝：AI 目标时同样先询问（不替它随机）',
        !(yjRes && 'error' in yjRes) && !!findPending(s, 'guanyu_jie_yijue_show'), JSON.stringify(yjRes))
    aiAct(s, victim.playerId!)
    check('义绝：AI 目标交红色那张、牌归关羽',
        !findPending(s, 'guanyu_jie_yijue_show')
        && gy.hand.some(c => c.id === 'yj2-red')
        && victim.hand.some(c => c.id === 'yj2-black'),
        `gy=${gy.hand.map(c => c.id)} victim=${victim.hand.map(c => c.id)}`)
}

finishChecks('检查')

