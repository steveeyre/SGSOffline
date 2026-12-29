/**
 * 族陈氏 2 组（族陈群 / 族陈泰）攻略内化断言。
 *
 * 覆盖本批按攻略补/改的偏差：
 * - 革制分配取消不默认留给自己；封牌覆盖自身出牌与全部响应入口（闪、桃救、无懈、南蛮）；
 * - 革制对象为伤害来源与自身，自伤不触发、受伤对象在攻击范围内才触发；
 * - 受伤后【明典】/【革制】可自选先后，AI 优先选能触发已用牌名的明典；
 * - 奋剑限定出牌阶段；切换目标先弃牌且取消不白丢；旧出牌阶段目标不跨阶段继承；
 * - 动虚阳无装备不能发动；杀被抵消后阳形态按指定装备/目标移动，并补齐奋剑攻击范围-1；
 * - AI：手里有【杀】且射程内有敌人时暂缓奋剑；明典优先重铸本回合使用过的牌名。
 */
import {
    BasicCardName, CardCategory, CardSuit, EquipSlot, Faction, ResponseType, TrickCardName, TurnPhase,
} from 'sgsoffline-shared'
import { pendingCtx } from '../../src/engine/pending-context'
import {
    applyDongxuForm, dealDamage, handleNegateRespond, handleRespond, handleUseCard, handleUseSkill,
} from '../../src/engine/game-actions'
import { handleDodgeSucceededAfterRemoval } from '../../src/engine/game-actions/respond-tail'
import { aiRespond, listPlayOptions, runPlayOption } from '../../src/engine/local-ai'
import { HUMAN_PLAYER_ID, AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'

console.log('[族陈氏攻略内化]')

{
    // 革制：分配时点取消不默认留给自己，牌留在弃牌堆
    const s = build(['chenqun_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 9701)
    const cq = s.generals[3]
    const foe = s.generals[0]
    s.turnSerial = 70
    cq.hand = [
        card('ge-cancel-1', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: 'instant' }),
        card('ge-cancel-2', TrickCardName.STEAL, CardSuit.CLUB, 4, CardCategory.TRICK, { trickType: 'instant' }),
    ]
    foe.hand = [card('ge-cancel-foe', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    dealDamage(s, foe, cq, 1)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'ge-cancel-1' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'give_none' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'give_none' } as any)
    check('革制：分配取消不默认留给自己',
        !cq.hand.some(c => c.id === 'ge-cancel-1' || c.id === 'ge-cancel-foe')
        && s.discard.some(c => c.id === 'ge-cancel-1') && s.discard.some(c => c.id === 'ge-cancel-foe')
        && (cq.gezhiDistributeIds ?? []).length === 0,
        `hand=${cq.hand.map(c => c.id)} discard=${s.discard.map(c => c.id)} ids=${cq.gezhiDistributeIds}`)
}

{
    // 革制：弃装备+锦囊封基本牌类别，覆盖出牌、闪、桃救、无懈、南蛮响应全部入口
    const s = build(['chenqun_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 9702)
    const cq = s.generals[3]
    const foe = s.generals[0]
    s.turnSerial = 71
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    cq.hp = Math.max(1, cq.maxHp - 1)
    cq.hand = [
        card('ge-lock-trick', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: 'instant' }),
        card('ge-lock-peach', BasicCardName.PEACH, CardSuit.HEART, 4),
        card('ge-lock-dodge', BasicCardName.DODGE, CardSuit.DIAMOND, 5),
    ]
    foe.hand = []
    foe.equip = {
        weapon: card('ge-lock-foe-eq', 'qinggang_sword' as any, CardSuit.SPADE, 6, CardCategory.EQUIPMENT,
            { equipSlot: EquipSlot.WEAPON, attackRange: 2 }),
    }
    dealDamage(s, foe, cq, 1)
    const orderAsk: any = findPending(s, 'chenqun_zu_damage_order')
    check('受伤同机：明典与革制都满足时询问先后顺序',
        !!orderAsk && (pendingCtx(orderAsk).options as any[]).some(o => o.action === 'gezhi_first')
        && (pendingCtx(orderAsk).options as any[]).some(o => o.action === 'mingdian_first'),
        queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'gezhi_first' } as any)
    check('受伤顺序：选先革制则革制询问排在队首',
        !!findPending(s, 'chenqun_zu_gezhi') && s.pendingResponseQueue[0]?.context?.skillId === 'chenqun_zu_gezhi',
        queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'ge-lock-trick' } as any)
    // 来源只有装备：革制自动弃置来源的装备，两张牌类别为锦囊+装备 ⇒ 封基本牌
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'give_none' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'give_none' } as any)
    if (findPending(s, 'chenqun_zu_mingdian')) handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('革制：弃锦囊+装备后双方封基本牌类别',
        (cq.gezhiLockCategories ?? []).includes(CardCategory.TRICK)
        && (cq.gezhiLockCategories ?? []).includes(CardCategory.EQUIPMENT)
        && !(cq.gezhiLockCategories ?? []).includes(CardCategory.BASIC)
        && (foe.gezhiLockCategories ?? []).length === 2,
        `${cq.gezhiLockCategories} / ${foe.gezhiLockCategories}`)

    const peachUse = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'ge-lock-peach' } as any)
    check('革制封牌：出牌阶段不能使用被封锁的基本牌',
        !!peachUse && !!(peachUse as any).error && /革制/.test((peachUse as any).error)
        && cq.hand.some(c => c.id === 'ge-lock-peach'),
        peachUse)

    s.pendingResponseQueue = [{
        type: ResponseType.DODGE,
        targetGeneralIndex: 3,
        context: { attackerGeneralIndex: 0, requiredDodges: 1, dodgesReceived: 0 },
    } as any]
    const dodgeRes = handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'ge-lock-dodge' } as any)
    check('革制封牌：出【闪】响应入口被拦截',
        !!dodgeRes && /革制/.test((dodgeRes as any).error ?? '')
        && cq.hand.some(c => c.id === 'ge-lock-dodge')
        && s.pendingResponseQueue.some(p => p.type === ResponseType.DODGE),
        dodgeRes)

    s.generals[1].hp = 0
    s.pendingResponseQueue = [{
        type: ResponseType.PEACH_SAVE_ASK,
        targetGeneralIndex: 3,
        context: {
            dyingGeneralIndex: 1, attackerGeneralIndex: -1,
            remainingAskers: [3], neededHp: 1,
        },
    } as any]
    const peachSaveRes = handleRespond(s, HUMAN_PLAYER_ID, { action: 'peach', cardId: 'ge-lock-peach' } as any)
    check('革制封牌：【桃】救援入口被拦截',
        !!peachSaveRes && /革制/.test((peachSaveRes as any).error ?? '')
        && cq.hand.some(c => c.id === 'ge-lock-peach'),
        peachSaveRes)

    // 切到封锦囊：无懈可击（锦囊）被拦截
    cq.gezhiLockCategories = [CardCategory.BASIC, CardCategory.EQUIPMENT]
    cq.hand.push(card('ge-lock-wx', TrickCardName.NEGATE, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: 'instant' }))
    s.negateWindow = {
        trickCardId: 'ge-lock-window-trick', trickCardName: String(TrickCardName.DISMANTLE),
        trickTargetName: '目标', targetGeneralIndex: 0, isCurrentlyNegated: false,
        passedPlayerIds: [], negateCount: 0, startedAt: Date.now(),
    } as any
    const wxRes = handleNegateRespond(s, HUMAN_PLAYER_ID, { cardId: 'ge-lock-wx', generalIndex: 3 } as any)
    check('革制封牌：【无懈可击】响应入口被拦截',
        !!wxRes && /革制/.test((wxRes as any).error ?? '')
        && cq.hand.some(c => c.id === 'ge-lock-wx'),
        wxRes)

    // 封基本牌：南蛮入侵出【杀】响应被拦截
    cq.gezhiLockCategories = [CardCategory.TRICK, CardCategory.EQUIPMENT]
    cq.hand.push(card('ge-lock-aoe-slash', BasicCardName.ATTACK, CardSuit.SPADE, 8))
    s.negateWindow = undefined
    s.pendingResponseQueue = [{
        type: ResponseType.AOE_ATTACK,
        targetGeneralIndex: 3,
        context: { sourceGeneralIndex: 0 },
    } as any]
    const aoeRes = handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'ge-lock-aoe-slash' } as any)
    check('革制封牌：南蛮入侵出【杀】响应入口被拦截',
        !!aoeRes && /革制/.test(JSON.stringify(aoeRes))
        && cq.hand.some(c => c.id === 'ge-lock-aoe-slash')
        && s.pendingResponseQueue.some(p => p.type === ResponseType.AOE_ATTACK),
        `res=${JSON.stringify(aoeRes)} lock=${cq.gezhiLockCategories} turn=${cq.gezhiLockTurn}/${s.turnSerial} queue=${queue(s)}`)
}

{
    // 革制：对象是伤害来源与自己；自伤不触发、受伤对象不在攻击范围内不触发
    const s = build(['chenqun_zu', 'sunquan', 'zhenji'], ['caocao', 'guojia', 'huatuo'], 9703)
    const cq = s.generals[3]
    s.turnSerial = 72
    cq.hand = [card('ge-own-1', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: 'instant' })]
    s.generals[2].hand = [card('ge-own-src', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.generals[4].hand = [card('ge-own-victim', BasicCardName.PEACH, CardSuit.HEART, 4)]
    s.pendingResponseQueue = []
    dealDamage(s, s.generals[2], s.generals[4], 1)
    const ownAsk: any = findPending(s, 'chenqun_zu_gezhi')
    check('革制：队友在攻击范围内受伤后可替其发动，弃牌对象是来源与陈群',
        !!ownAsk && ownAsk.targetGeneralIndex === 3
        && pendingCtx(ownAsk).chenqun_zu_gezhi_sourceIndex === 2,
        `${ownAsk?.targetGeneralIndex}/${pendingCtx(ownAsk).chenqun_zu_gezhi_sourceIndex}`)

    s.pendingResponseQueue = []
    s.turnSerial = 73
    s.generals[1].hand = [card('ge-own-src2', BasicCardName.ATTACK, CardSuit.CLUB, 7)]
    s.generals[0].hand = [card('ge-own-victim2', BasicCardName.DODGE, CardSuit.HEART, 1)]
    dealDamage(s, s.generals[1], s.generals[0], 1)
    check('革制：受伤对象不在攻击范围内时不触发',
        !findPending(s, 'chenqun_zu_gezhi'), queue(s))

    s.pendingResponseQueue = []
    s.turnSerial = 74
    s.generals[4].hand = [card('ge-own-victim3', BasicCardName.DODGE, CardSuit.HEART, 2)]
    dealDamage(s, cq, s.generals[4], 1)
    check('革制：自己造成的伤害不触发自己的革制',
        !findPending(s, 'chenqun_zu_gezhi'), queue(s))
}

{
    // 受伤同机：选先明典时队列顺序反过来；AI 在明典能触发已用牌名时选 mingdian_first
    const s = build(['chenqun_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 9704)
    const cq = s.generals[3]
    const foe = s.generals[0]
    s.turnSerial = 75
    cq.hand = [
        card('ge-order-md', BasicCardName.PEACH, CardSuit.HEART, 4),
        card('ge-order-ge', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: 'instant' }),
    ]
    foe.hand = [card('ge-order-foe', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    dealDamage(s, foe, cq, 1)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'mingdian_first' } as any)
    check('受伤顺序：选先明典则明典询问排在队首，革制仍在队列',
        s.pendingResponseQueue[0]?.context?.skillId === 'chenqun_zu_mingdian'
        && !!findPending(s, 'chenqun_zu_gezhi'),
        queue(s))

    const aiState = build(['sunquan', 'guojia', 'zhenji'], ['chenqun_zu', 'caocao', 'huatuo'], 9705)
    aiState.turnSerial = 76
    const aiCq = aiState.generals[0]
    aiCq.hand = [
        card('ge-ai-md', BasicCardName.PEACH, CardSuit.HEART, 4),
        card('ge-ai-ge', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: 'instant' }),
    ]
    aiCq.usedCardNamesThisTurn = [String(BasicCardName.PEACH)]
    aiState.generals[3].hand = [card('ge-ai-foe', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    dealDamage(aiState, aiState.generals[3], aiCq, 1)
    aiRespond(aiState, AI_PLAYER_ID)
    check('AI 受伤顺序：明典能重铸本回合用过的牌名时优先明典',
        aiState.pendingResponseQueue[0]?.context?.skillId === 'chenqun_zu_mingdian'
        && !!findPending(aiState, 'chenqun_zu_gezhi'),
        queue(aiState))
}

{
    // 奋剑：只能在自己的出牌阶段发动
    const s = build(['chentai_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 9706)
    const ct = s.generals[3]
    s.turnSerial = 77
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.DISCARD
    ct.hand = [card('fj-phase-peach', BasicCardName.PEACH, CardSuit.HEART, 4)]
    const wrongPhase = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'chentai_zu_fenjian', targetIndices: [2],
    } as any)
    check('奋剑：非出牌阶段拒绝发动',
        !!wrongPhase && !!(wrongPhase as any).error
        && !findPending(s, 'chentai_zu_fenjian_choice'),
        wrongPhase)

    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    const wrongTurn = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'chentai_zu_fenjian', targetIndices: [2],
    } as any)
    check('奋剑：不是自己的回合拒绝发动',
        !!wrongTurn && !!(wrongTurn as any).error
        && !findPending(s, 'chentai_zu_fenjian_choice'),
        wrongTurn)
}

{
    // 奋剑：换目标先弃牌；选比较项前取消不白丢牌；阶段切换后不继承旧目标
    const s = build(['chentai_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 9707)
    const ct = s.generals[3]
    const foeA = s.generals[0]
    const foeB = s.generals[2]
    s.turnSerial = 78
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    ct.hand = [card('fj-cost', BasicCardName.PEACH, CardSuit.HEART, 4)]
    foeA.hand = []
    foeB.hand = []

    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'chentai_zu_fenjian', targetIndices: [0] } as any)
    const firstAsk: any = findPending(s, 'chentai_zu_fenjian_choice')
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'eq' } as any)
    handleRespond(s, AI_PLAYER_ID, {} as any)
    check('奋剑：首次目标无需弃牌且命中后攻击范围-1',
        ct.fenjianLastTarget === 0 && ct.fenjianRangePenalty === 1
        && ct.hand.some(c => c.id === 'fj-cost'),
        `${ct.fenjianLastTarget}/${ct.fenjianRangePenalty}/${ct.hand.map(c => c.id)}`)

    // 攻击范围已降为 0，目标攻击范围 1 ⇒ 大于你（gt）；换目标须带一张代价牌
    const noCost = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'chentai_zu_fenjian', targetIndices: [2],
    } as any)
    check('奋剑：更换目标未提供代价牌时拒绝',
        !!noCost && !!(noCost as any).error && !findPending(s, 'chentai_zu_fenjian_choice'),
        noCost)
    const secondRes = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'chentai_zu_fenjian', targetIndices: [2], cardIds: ['fj-cost'],
    } as any)
    check('奋剑：换目标代价在选定比较项前仍在手牌',
        !!findPending(s, 'chentai_zu_fenjian_choice') && ct.hand.some(c => c.id === 'fj-cost'),
        `res=${JSON.stringify(secondRes)} queue=${queue(s)} hand=${ct.hand.map(c => c.id)} active=${s.activeGeneralIndex} phase=${s.turnPhase}`)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('奋剑：取消比较项不弃置代价牌',
        ct.hand.some(c => c.id === 'fj-cost') && !s.discard.some(c => c.id === 'fj-cost'),
        `hand=${ct.hand.map(c => c.id)} discard=${s.discard.map(c => c.id)}`)

    const secondUse = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'chentai_zu_fenjian', targetIndices: [2], cardIds: ['fj-cost'],
    } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'gt' } as any)
    check('奋剑：确认比较项后才弃置代价牌并记录本项已用',
        !ct.hand.some(c => c.id === 'fj-cost') && s.discard.some(c => c.id === 'fj-cost')
        && (ct.fenjianUsed ?? []).includes('gt') && ct.fenjianLastTarget === 2,
        `use=${JSON.stringify(secondUse)} hand=${ct.hand.map(c => c.id)} used=${ct.fenjianUsed} last=${ct.fenjianLastTarget} queue=${queue(s)}`)

    // 新的出牌阶段重置：旧阶段目标不继承，无需代价牌
    ct.fenjianPhaseKey = 'old-phase'
    ct.fenjianUsed = ['lt', 'eq', 'gt']
    ct.fenjianLastTarget = 2
    const nextPhase = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'chentai_zu_fenjian', targetIndices: [0],
    } as any)
    check('奋剑：新阶段不继承旧目标，无需弃牌即可选新目标',
        !(nextPhase as any)?.error && !!findPending(s, 'chentai_zu_fenjian_choice'),
        nextPhase)
}

{
    // 动虚：阳形态无装备不能发动；杀被抵消后按指定装备/目标移动并补齐奋剑攻击范围-1
    const s = build(['chentai_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 9708)
    const ct = s.generals[3]
    const damageTarget = s.generals[0]
    s.turnSerial = 79
    s.activeGeneralIndex = 0
    s.turnPhase = TurnPhase.ACTION
    ct.dongxuYang = true
    ct.equip = {}
    ct.hand = [card('dx-noeq-dodge', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s.pendingResponseQueue = [{
        type: ResponseType.DODGE,
        targetGeneralIndex: 3,
        context: { attackerGeneralIndex: 0, requiredDodges: 1, dodgesReceived: 0 },
    } as any]
    const noEquip = handleRespond(s, HUMAN_PLAYER_ID, { action: 'dongxu_dodge' } as any)
    check('动虚（阳）：没有装备牌时不能发动',
        !!noEquip && /装备/.test((noEquip as any).error ?? '')
        && s.pendingResponseQueue.some(p => p.type === ResponseType.DODGE)
        && ct.dongxuYang === true,
        noEquip)

    // 斜阳：被【闪】抵消的【杀】触发询问时，阳形态没有装备不应弹询问
    ct.hand = []
    s.pendingResponseQueue = []
    const slashCard = card('dx-pierce-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    handleDodgeSucceededAfterRemoval(s, damageTarget, {
        attackerGeneralIndex: 3, attackCard: slashCard, requiredDodges: 1, dodgesReceived: 1,
    } as any)
    check('动虚（阳）：没有装备时杀被抵消不询问动虚',
        !findPending(s, 'chentai_zu_dongxu_damage'), queue(s))

    // 装备与目标按玩家指定执行；奋剑标记在结算末尾被清掉后由动虚恢复，补记攻击范围-1
    ct.equip = {
        weapon: card('dx-yang-eq', 'qinggang_sword' as any, CardSuit.SPADE, 6, CardCategory.EQUIPMENT,
            { equipSlot: EquipSlot.WEAPON, attackRange: 2 }),
    }
    ct.dongxuYang = true
    ct.fenjianCardId = undefined
    ct.fenjianRangePenalty = 0
    const hpBefore = damageTarget.hp
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 3,
        context: {
            skillId: 'chentai_zu_dongxu_damage', skillName: '动虚',
            description: '令此【杀】依然造成伤害',
            chentai_zu_dongxu_pierceTarget: 0,
            attackCard: slashCard,
            chentai_zu_dongxu_yang: true,
            chentai_zu_dongxu_fenjian: true,
        },
    } as any]
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', cardId: 'dx-yang-eq', targetIndex: 2 } as any)
    check('动虚（阳）：杀被抵消后按指定装备与目标移动装备',
        s.generals[2].equip.weapon?.id === 'dx-yang-eq' && !ct.equip.weapon && Boolean(ct.dongxuYang) === false,
        `${s.generals[2].equip.weapon?.id}/${ct.equip.weapon?.id}/${ct.dongxuYang}`)
    check('动虚（阳）+奋剑：令被抵消的奋剑杀依然受伤并补记攻击范围-1',
        damageTarget.hp === hpBefore - 1 && ct.fenjianRangePenalty === 1,
        `hp ${hpBefore}->${damageTarget.hp}, penalty=${ct.fenjianRangePenalty}`)
}

{
    // AI：手里有【杀】且射程内有敌人时先出真杀，暂缓奋剑；没有杀时奋剑进入候选
    const s = build(['sunquan', 'guojia', 'zhenji'], ['chentai_zu', 'caocao', 'huatuo'], 9709)
    s.turnSerial = 80
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.attackUsedThisTurn = 0
    const ct = s.generals[0]
    ct.hasActed = false
    ct.hp = ct.maxHp = 4
    ct.hand = [card('fj-ai-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    const optsWithSlash = listPlayOptions(s, AI_PLAYER_ID).map(o => o.key)
    check('AI 奋剑：有真杀且射程内有敌人时暂缓奋剑',
        optsWithSlash.some(k => k === 'slash' || k === 'attack')
        && !optsWithSlash.includes('skill:chentai_zu_fenjian'),
        optsWithSlash)

    ct.hand = [card('fj-ai-peach', BasicCardName.PEACH, CardSuit.HEART, 4)]
    const optsNoSlash = listPlayOptions(s, AI_PLAYER_ID).map(o => o.key)
    check('AI 奋剑：没有真杀时进入候选', optsNoSlash.includes('skill:chentai_zu_fenjian'), optsNoSlash)
}

{
    // AI：明典主动重铸优先挑本回合使用过的牌名，并真的落地执行
    const s = build(['sunquan', 'guojia', 'zhenji'], ['chenqun_zu', 'caocao', 'huatuo'], 9710)
    s.turnSerial = 81
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    const cq = s.generals[0]
    cq.hp = cq.maxHp = 3
    cq.hand = [
        card('md-ai-peach', BasicCardName.PEACH, CardSuit.HEART, 4),
        card('md-ai-dodge', BasicCardName.DODGE, CardSuit.DIAMOND, 3),
    ]
    cq.usedCardNamesThisTurn = [String(BasicCardName.PEACH)]
    s.deck = Array.from({ length: 12 }, (_, i) => card('md-ai-deck-' + i, BasicCardName.WINE, CardSuit.SPADE, 9))
    const mdOpt = listPlayOptions(s, AI_PLAYER_ID).find(o => o.key === 'chenqun_zu_mingdian')
    check('AI 明典：重铸本回合用过的牌名时进入候选', !!mdOpt,
        listPlayOptions(s, AI_PLAYER_ID).map(o => o.key))
    const played = mdOpt ? runPlayOption(s, AI_PLAYER_ID, mdOpt.id) : false
    check('AI 明典：优先重铸本回合使用过的桃（保留闪）',
        played && !cq.hand.some(c => c.id === 'md-ai-peach')
        && cq.hand.some(c => c.id === 'md-ai-dodge'),
        `played=${played} hand=${cq.hand.map(c => c.id)}`)
}

{
    // AI 革制选自己弃牌：残血时避免弃非基本牌导致封掉基本牌
    const s = build(['sunquan', 'guojia', 'zhenji'], ['chenqun_zu', 'caocao', 'huatuo'], 9711)
    s.turnSerial = 82
    const cq = s.generals[0]
    cq.hp = 1
    cq.hand = [
        card('gz-ai-basic', BasicCardName.DODGE, CardSuit.DIAMOND, 2),
        card('gz-ai-trick', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: 'instant' }),
    ]
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: 0,
        context: {
            skillId: 'chenqun_zu_gezhi_self', skillName: '革制', label: '弃置你的一张牌',
            chenqun_zu_gezhi_sourceIndex: 3,
            candidateCardIds: ['gz-ai-basic', 'gz-ai-trick'],
        },
    } as any]
    aiRespond(s, AI_PLAYER_ID)
    const pickedBasic = !cq.hand.some(c => c.id === 'gz-ai-basic')
    check('AI 革制：残血时优先弃基本牌，避免封掉基本类别',
        pickedBasic, `hand=${cq.hand.map(c => c.id)}`)
}

finishChecks('族陈氏攻略内化')