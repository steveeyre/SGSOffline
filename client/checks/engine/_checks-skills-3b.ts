/**
 * 单机引擎回归检查：npm run check --workspace=client
 * 全部用例使用固定随机种子，失败时退出码非 0。
 */
import { Faction, TurnPhase, CardSuit, CardCategory, BasicCardName, TrickCardName, EquipSlot, EquipmentCardName, ResponseType } from 'sgsoffline-shared'
import { pendingCtx } from '../../src/engine/pending-context'
import { getHandLimit, getAttackRange, maybeChunlaoPickup } from '../../src/engine/game-state'
import { getGeneralById, getSkillDefById } from '../../src/engine/generals'
import { dealDamage, handleRespond, handleUseCard, handleUseSkill, handleNegateRespond, negateWindowTimeout, processAutoExecutePending, syncCardState, triggerKingdomChoose } from '../../src/engine/game-actions'
import { HUMAN_PLAYER_ID, AI_PLAYER_ID } from '../../src/engine/local-match'
import { handleEndTurn, finishTurn, runTurnStart, beginActionPhase, startJudgePhase } from '../../src/engine/turn-manager'
import { aiAct, aiRespond, takePlayTrace } from '../../src/engine/local-ai'
import { slashMaxTargets } from '../../src/engine/game-actions/card-play'
import { discardCardsOf, currentPhaseKey } from '../../src/engine/game-actions/base'
import { judgeFavorable, planGuanxing } from '../../src/engine/ai-guanxing'
import { cardUseInfo } from '../../src/engine/legal-actions'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'

console.log('[神孙权]')
{
    // 驭衡：弃置花色不同的牌，同花色重复只计一张
    const s = build(['sunquan_shen', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1400)
    const sq = s.generals[3]
    s.turnSerial = 500
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.TURN_START
    s.pendingResponseQueue = []
    for (const g of s.generals) g.hand = []
    sq.hand = [
        card('yh-h', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('yh-h2', BasicCardName.DODGE, CardSuit.HEART, 4),
        card('yh-c', BasicCardName.DODGE, CardSuit.CLUB, 5),
        card('yh-s', BasicCardName.DODGE, CardSuit.SPADE, 6),
    ]
    s.deck = Array.from({ length: 12 }, (_, i) => card('yh-d' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    runTurnStart(s)
    check('驭衡：回合开始时询问', findPending(s, 'sunquan_shen_yuheng')?.type === ResponseType.SKILL_PICK_CARD, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['yh-h', 'yh-h2', 'yh-c'] } as any)
    const yhGained = sq.yuhengSkills ?? []
    check('驭衡：同花色最多弃一张，按弃牌数随机获得技能',
        s.discard.some(c => c.id === 'yh-h') && !s.discard.some(c => c.id === 'yh-h2')
        && s.discard.some(c => c.id === 'yh-c') && !s.discard.some(c => c.id === 'yh-s')
        && yhGained.length === 2 && (sq.acquiredSkills ?? []).length === 2,
        `${s.discard.map(c => c.id)}/${yhGained}/${queue(s)}`)
    check('驭衡：技能数未超过体力上限时不发动帝力',
        !findPending(s, 'sunquan_shen_dianli'), queue(s))
}

{
    // 驭衡：放弃发动
    const s = build(['sunquan_shen', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1401)
    const sq = s.generals[3]
    s.turnSerial = 501
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.TURN_START
    s.pendingResponseQueue = []
    for (const g of s.generals) g.hand = []
    sq.hand = [card('yd1', BasicCardName.PEACH, CardSuit.HEART, 3)]
    s.deck = Array.from({ length: 8 }, (_, i) => card('yd-d' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    runTurnStart(s)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('驭衡：放弃后不弃牌也不获得技能',
        sq.hand.some(c => c.id === 'yd1') && (sq.acquiredSkills ?? []).length === 0
        && sq.yuhengSkills === undefined && !findPending(s, 'sunquan_shen_dianli'),
        `${sq.hand.length}/${queue(s)}`)
}

{
    // 帝力：驭衡获得 3 个技能后技能数 5 > 体力上限 4，觉醒并获得三个☆技能
    const s = build(['sunquan_shen', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1402)
    const sq = s.generals[3]
    s.turnSerial = 502
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.TURN_START
    s.pendingResponseQueue = []
    for (const g of s.generals) g.hand = []
    sq.hand = [
        card('dl-h', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('dl-c', BasicCardName.DODGE, CardSuit.CLUB, 4),
        card('dl-s', BasicCardName.DODGE, CardSuit.SPADE, 5),
    ]
    s.deck = Array.from({ length: 12 }, (_, i) => card('dl-d' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    runTurnStart(s)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['dl-h', 'dl-c', 'dl-s'] } as any)
    const dlAsk = findPending(s, 'sunquan_shen_dianli')
    const dlOptions = (pendingCtx(dlAsk).options ?? []).map((o: any) => o.action)
    check('帝力：技能数大于体力上限时询问觉醒',
        dlAsk?.type === ResponseType.SKILL_ACTIVATE_CONFIRM
        && dlOptions.join(',') === 'dianli_1,dianli_2,dianli_3,dianli_0',
        `${dlOptions}/${queue(s)}`)
    const yhTemp = (sq.yuhengSkills ?? []).slice()
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'dianli_3' } as any)
    check('帝力：减1点体力上限，失去3个驭衡技能并获得三☆技能',
        sq.maxHp === 3 && sq.hp === 3 && sq.awakened === true
        && ['sunquan_shen_shengzhi', 'sunquan_shen_quandao', 'sunquan_shen_chigang']
            .every(id => (sq.acquiredSkills ?? []).includes(id))
        && !(sq.acquiredSkills ?? []).some(id => yhTemp.includes(id))
        && (sq.lostSkills ?? []).length === 0,
        `${sq.maxHp}/${sq.hp}/${sq.acquiredSkills}/${yhTemp}`)
    check('持纲：帝力获得后本回合改写判定阶段（阳→摸牌）',
        sq.chigangYang === false && String(s.turnPhase) === TurnPhase.ACTION,
        `${sq.chigangYang}/${s.turnPhase}/${queue(s)}`)
}

{
    // 持纲：阳→摸牌阶段；阴→出牌阶段
    const s = build(['sunquan_shen', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1403)
    const sq = s.generals[3]
    s.turnSerial = 503
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.TURN_START
    s.pendingResponseQueue = []
    for (const g of s.generals) g.hand = []
    sq.hand = [card('cg1', BasicCardName.PEACH, CardSuit.HEART, 3)]
    sq.acquiredSkills = ['sunquan_shen_chigang']
    s.deck = Array.from({ length: 8 }, (_, i) => card('cg-d' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    startJudgePhase(s)
    check('持纲（阳）：判定阶段改为摸牌阶段',
        sq.chigangYang === false && String(s.turnPhase) === TurnPhase.ACTION && sq.hand.length === 3,
        `${sq.chigangYang}/${s.turnPhase}/${sq.hand.length}`)
    s.turnPhase = TurnPhase.TURN_START
    s.pendingResponseQueue = []
    startJudgePhase(s)
    check('持纲（阴）：判定阶段改为出牌阶段且不摸牌',
        sq.chigangYang === true && String(s.turnPhase) === TurnPhase.ACTION && sq.hand.length === 3,
        `${sq.chigangYang}/${s.turnPhase}/${sq.hand.length}`)
}

{
    // 权道：使用普通锦囊后将杀弃至与锦囊数相同，再摸一张
    const s = build(['sunquan_shen', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1404)
    const sq = s.generals[3]
    s.turnSerial = 504
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    sq.acquiredSkills = ['sunquan_shen_quandao']
    sq.hand = [
        card('qd-t', TrickCardName.DRAW_TWO, CardSuit.HEART, 7, CardCategory.TRICK, { trickType: 'instant' }),
        card('qd-s1', BasicCardName.ATTACK, CardSuit.SPADE, 5),
        card('qd-s2', BasicCardName.ATTACK, CardSuit.CLUB, 6),
    ]
    s.deck = Array.from({ length: 8 }, (_, i) => card('qd-d' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'qd-t', targetIndices: [] } as any)
    negateWindowTimeout(s)
    check('权道：使用锦囊后将杀弃至与锦囊数相同并摸一张',
        s.discard.some(c => c.id === 'qd-s1') && s.discard.some(c => c.id === 'qd-s2')
        && sq.hand.length === 3 && sq.hand.every(c => c.name === BasicCardName.PEACH),
        `${sq.hand.map(c => c.name)}/${s.discard.slice(-3).map(c => c.id)}/${queue(s)}`)
}

{
    // 圣质：发动非锁定技后，下一张牌无距离和次数限制
    const s = build(['sunquan_shen', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1405)
    const sq = s.generals[3]
    s.turnSerial = 505
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    sq.acquiredSkills = ['sunquan_shen_shengzhi', 'sunquan_jing_zhiheng']
    sq.hand = [
        card('sz1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('sz2', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ]
    s.deck = Array.from({ length: 8 }, (_, i) => card('sz-d' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'sunquan_jing_zhiheng', targetIndices: [], cardIds: ['sz1'] } as any)
    check('圣质：发动非锁定技后标记下一张牌', sq.shengzhiNext === true, `${sq.shengzhiNext}/${queue(s)}`)
    s.attackUsedThisTurn = 3
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'sz2', targetIndices: [4] } as any)
    check('圣质：下一张杀不受次数限制',
        s.attackUsedThisTurn === 3 && sq.shengzhiNext === undefined && !sq.hand.some(c => c.id === 'sz2'),
        `${s.attackUsedThisTurn}/${sq.shengzhiNext}/${queue(s)}`)
}

{
    // 驭衡：回合结束失去临时技能并摸等量牌
    const s = build(['sunquan_shen', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1406)
    const sq = s.generals[3]
    s.turnSerial = 506
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.TURN_END
    s.pendingResponseQueue = []
    for (const g of s.generals) g.hand = []
    sq.acquiredSkills = ['sunquan_jing_zhiheng', 'guyong_jie_shenxing']
    sq.yuhengSkills = ['sunquan_jing_zhiheng', 'guyong_jie_shenxing']
    s.deck = Array.from({ length: 8 }, (_, i) => card('ex-d' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    finishTurn(s)
    check('驭衡：回合结束失去临时技能并摸等量牌',
        (sq.acquiredSkills ?? []).length === 0 && sq.yuhengSkills === undefined && sq.hand.length === 2,
        `${sq.acquiredSkills}/${sq.yuhengSkills}/${sq.hand.length}/${queue(s)}`)
}

{
    // 驭衡技能池：数据登记在 generals.ts 的 神孙权.obtainableSkills，15 个 id 都必须能查到定义
    const pool = getGeneralById('sunquan_shen')?.obtainableSkills ?? []
    check('神孙权：驭衡池登记 15 个技能', pool.length === 15, pool.length)
    check('神孙权：驭衡池 id 全部有定义',
        pool.every(id => !!getSkillDefById(id)), pool.filter(id => !getSkillDefById(id)))
    check('神孙权：驭衡池不含自身技能',
        !pool.includes('sunquan_shen_yuheng') && !pool.includes('sunquan_shen_dianli'), pool)
}

console.log('[神孙权 AI]')
{
    // AI 驭衡：每种花色弃一张，获得技能后觉醒
    const s = build(['huatuo', 'sunquan', 'zhenji'], ['sunquan_shen', 'guojia', 'caocao'], 1407)
    const sq = s.generals[0]
    s.turnSerial = 507
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.TURN_START
    s.pendingResponseQueue = []
    for (const g of s.generals) g.hand = []
    sq.hand = [
        card('aiy-h', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('aiy-c', BasicCardName.DODGE, CardSuit.CLUB, 4),
        card('aiy-s', BasicCardName.DODGE, CardSuit.SPADE, 5),
    ]
    s.deck = Array.from({ length: 12 }, (_, i) => card('aiy-d' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    runTurnStart(s)
    aiRespond(s, AI_PLAYER_ID)
    check('AI 驭衡：每种花色弃一张并触发帝力',
        (sq.yuhengSkills ?? []).length === 3 && !!findPending(s, 'sunquan_shen_dianli'),
        `${sq.yuhengSkills}/${queue(s)}`)
    aiRespond(s, AI_PLAYER_ID)
    check('AI 帝力：选满三技能并进入出牌阶段',
        sq.maxHp === 3 && sq.hp === 3
        && ['sunquan_shen_shengzhi', 'sunquan_shen_quandao', 'sunquan_shen_chigang']
            .every(id => (sq.acquiredSkills ?? []).includes(id))
        && sq.chigangYang === false && String(s.turnPhase) === TurnPhase.ACTION,
        `${sq.maxHp}/${sq.acquiredSkills}/${sq.chigangYang}/${s.turnPhase}/${queue(s)}`)
}

console.log('[修正：镇卫 / 说盟 / 鞬出 / 旋风 / 神速 / 醇醪]')
{
    // 镇卫：同阵营角色互相计算距离时不加光环
    const s = build(['sunquan', 'huatuo', 'caocao'], ['wenpin_jing', 'zhenji', 'machao'], 173)
    const sameSide = getAttackRange(s.generals[1], s.generals[2], s.generals)
    check('镇卫不作用于同阵营距离',
        !sameSide.modifiers.some(m => m.label === '镇卫'), sameSide.modifiers)
    const crossSide = getAttackRange(s.generals[3], s.generals[2], s.generals)
    check('镇卫仍作用于敌方距离',
        crossSide.modifiers.some(m => m.label === '镇卫' && m.value === 1), crossSide.modifiers)
}

{
    // 说盟：基础版「出牌阶段结束时」；界版「每个阶段结束时 + 本阶段失去至少两张牌」；
    // 另外目标无手牌时取消且不先弃拼点牌
    const baseSq = getGeneralById('sunqian')!.skills.find(s => s.name === '说盟')!
    const jieSq = getGeneralById('sunqian_jie')!.skills.find(s => s.name === '说盟')!
    check('说盟文本：基础版出牌阶段结束；界版每阶段失去至少2张',
        baseSq.description.includes('出牌阶段结束时') && !baseSq.description.includes('至少2张牌')
        && jieSq.description.includes('每个阶段结束时') && jieSq.description.includes('至少2张牌'),
        `${baseSq.description} / ${jieSq.description}`)

    const s = build(['sunqian', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 174)
    const sq = s.generals[3]
    sq.hand = [card('sm-keep', BasicCardName.ATTACK, CardSuit.SPADE, 9)]
    s.generals[0].hand = []
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_SHUOMENG_CARD,
        targetGeneralIndex: 3,
        context: { phase: 'first', opponentIndex: 0, sunqian_shuomeng_resume: 'action' },
    }]
    handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'sm-keep' } as any)
    check('说盟目标无手牌时取消且不弃拼点牌',
        sq.hand.some(c => c.id === 'sm-keep'), sq.hand.map(c => c.id))
}

{
    // 鞬出：基础庞德弃到非基本牌同样封锁【闪】
    const nonBasic = build(['pangde', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 175)
    const pd = nonBasic.generals[3]
    const victim = nonBasic.generals[2]
    pd.hand = [card('pd-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    victim.hand = [card('pd-trick', TrickCardName.DISMANTLE, CardSuit.CLUB, 3, CardCategory.TRICK, { trickType: 'instant' })]
    victim.hp = 4
    handleUseCard(nonBasic, HUMAN_PLAYER_ID, { cardId: 'pd-slash', targetIndices: [2] } as any)
    const jcAsk = findPending(nonBasic, 'pangde_jianchu')
    check('鞬出在杀指定目标后询问', !!jcAsk, queue(nonBasic))
    if (jcAsk) {
        handleRespond(nonBasic, HUMAN_PLAYER_ID, { action: 'yes' } as any)
        const pick = nonBasic.pendingResponseQueue.find(p => p.type === ResponseType.TRICK_TARGET_CARD_PICK
            && pendingCtx(p).label === '鞬出')
        check('鞬出进入弃牌选择', !!pick, queue(nonBasic))
        if (pick) {
            handleRespond(nonBasic, HUMAN_PLAYER_ID, { action: 'hand', cardId: 'pd-trick' } as any)
            check('基础庞德弃非基本牌封锁【闪】并造成伤害',
                victim.hp === 3 && !nonBasic.pendingResponseQueue.some(p => p.type === ResponseType.DODGE),
                `hp=${victim.hp} ${queue(nonBasic)}`)
        }
    }

    const basic = build(['pangde', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 176)
    const pd2 = basic.generals[3]
    const victim2 = basic.generals[2]
    pd2.hand = [card('pd-slash2', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    victim2.hand = [card('pd-peach', BasicCardName.PEACH, CardSuit.HEART, 3)]
    victim2.hp = 4
    handleUseCard(basic, HUMAN_PLAYER_ID, { cardId: 'pd-slash2', targetIndices: [2] } as any)
    const jcAsk2 = findPending(basic, 'pangde_jianchu')
    if (jcAsk2) {
        handleRespond(basic, HUMAN_PLAYER_ID, { action: 'yes' } as any)
        const pick2 = basic.pendingResponseQueue.find(p => p.type === ResponseType.TRICK_TARGET_CARD_PICK
            && pendingCtx(p).label === '鞬出')
        if (pick2) {
            handleRespond(basic, HUMAN_PLAYER_ID, { action: 'hand', cardId: 'pd-peach' } as any)
            check('基础庞德弃基本牌不封锁【闪】',
                victim2.hp === 4
                && basic.pendingResponseQueue.some(p => p.type === ResponseType.DODGE),
                `hp=${victim2.hp} ${queue(basic)}`)
            check('基础庞德弃基本牌时目标获得此【杀】',
                basic.log.some(l => l.text.includes('获得此【杀】')),
                basic.log.slice(-4).map(l => l.text))
        }
    }

    const jie = build(['pangde_jie', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 187)
    const pdj = jie.generals[3]
    const victimJ = jie.generals[2]
    pdj.hand = [card('pdj-slash', BasicCardName.ATTACK, CardSuit.SPADE, 8)]
    victimJ.hand = [card('pdj-trick', TrickCardName.DISMANTLE, CardSuit.CLUB, 4, CardCategory.TRICK, { trickType: 'instant' })]
    victimJ.hp = 4
    handleUseCard(jie, HUMAN_PLAYER_ID, { cardId: 'pdj-slash', targetIndices: [2] } as any)
    const jieAsk = findPending(jie, 'pangde_jianchu')
    if (jieAsk) {
        handleRespond(jie, HUMAN_PLAYER_ID, { action: 'yes' } as any)
        const jiePick = jie.pendingResponseQueue.find(p => p.type === ResponseType.TRICK_TARGET_CARD_PICK
            && pendingCtx(p).label === '鞬出')
        if (jiePick) {
            handleRespond(jie, HUMAN_PLAYER_ID, { action: 'hand', cardId: 'pdj-trick' } as any)
            check('界庞德弃非基本牌时本回合【杀】次数上限+1',
                pdj.extraSlashCount === 1 && victimJ.hp === 3,
                `extra=${pdj.extraSlashCount} hp=${victimJ.hp}`)
        }
    }
    check('基础庞德弃非基本牌不增加【杀】次数上限',
        pd.extraSlashCount === undefined, String(pd.extraSlashCount))
}

{
    // 旋风：失去装备立即触发；界版额外支持一次性失去至少两张牌
    const equip = () => card('xf-eq', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.CLUB, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })

    const base = build(['lingtong', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 177)
    const lt = base.generals[3]
    base.generals[0].hand = [card('xf-t1', BasicCardName.PEACH, CardSuit.HEART, 3)]
    lt.equip.armor = equip()
    syncCardState(base)
    delete lt.equip.armor
    syncCardState(base)
    check('基础凌统失去装备触发旋风', !!findPending(base, 'lingtong_xuanfeng'), queue(base))

    const baseHand = build(['lingtong', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 178)
    const lt2 = baseHand.generals[3]
    baseHand.generals[0].hand = [card('xf-t2', BasicCardName.PEACH, CardSuit.HEART, 3)]
    lt2.hand = [
        card('xf-h1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('xf-h2', BasicCardName.PEACH, CardSuit.HEART, 4),
    ]
    syncCardState(baseHand)
    lt2.hand = []
    syncCardState(baseHand)
    check('基础凌统非弃牌阶段一次失去两张手牌不触发旋风',
        !findPending(baseHand, 'lingtong_xuanfeng'), queue(baseHand))

    const jie = build(['lingtong_jie', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 179)
    const ltj = jie.generals[3]
    jie.generals[0].hand = [card('xf-t3', BasicCardName.PEACH, CardSuit.HEART, 3)]
    ltj.hand = [
        card('xf-j1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('xf-j2', BasicCardName.PEACH, CardSuit.HEART, 4),
    ]
    syncCardState(jie)
    ltj.hand = []
    syncCardState(jie)
    check('界凌统一次失去两张牌触发旋风', !!findPending(jie, 'lingtong_xuanfeng'), queue(jie))
}

{
    // 界神速：无装备不提供②；②可用手牌装备；③只翻面不跳弃牌；逐张选杀目标
    const noEquip = build(['xiahouyuan_jie', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 180)
    runTurnStart(noEquip)
    const noEquipAsk = findPending(noEquip, 'xiahouyuan_shensu_jie')
    check('界神速在准备阶段询问', !!noEquipAsk, queue(noEquip))
    const noEquipActions = (pendingCtx(noEquipAsk).options ?? []).map(o => o.action)
    check('界神速无装备时不提供②',
        noEquipActions.length > 0 && !noEquipActions.some(a => a.includes('two')), noEquipActions)

    const s = build(['xiahouyuan_jie', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 181)
    const xy = s.generals[3]
    xy.hand = [card('ss-eq', EquipmentCardName.KYLIN_BOW, CardSuit.SPADE, 5,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON })]
    runTurnStart(s)
    const ask = findPending(s, 'xiahouyuan_shensu_jie')
    const askActions = (pendingCtx(ask).options ?? []).map(o => o.action)
    check('界神速有手牌装备时提供②', askActions.includes('two'), askActions)

    if (ask) {
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'two' } as any)
        check('界神速②可弃置手牌中的装备牌',
            !xy.hand.some(c => c.id === 'ss-eq'), xy.hand.map(c => c.id))
        check('界神速②标记待跳过的出牌阶段',
            xy.shensuSkipActionPending === true, String(xy.shensuSkipActionPending))
        handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
        handleRespond(s, AI_PLAYER_ID, {} as any)
        processAutoExecutePending(s)
        check('界神速②未选①时跳过出牌阶段并进入弃牌阶段或结束回合',
            xy.shensuSkipActionPending === false
            && (s.turnPhase === TurnPhase.DISCARD || s.activeGeneralIndex !== 3),
            `pending=${xy.shensuSkipActionPending} phase=${s.turnPhase} active=${s.activeGeneralIndex} queue=${queue(s)}`)
    }

    const s3 = build(['xiahouyuan_jie', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 182)
    const xy3 = s3.generals[3]
    runTurnStart(s3)
    const ask3 = findPending(s3, 'xiahouyuan_shensu_jie')
    if (ask3) {
        handleRespond(s3, HUMAN_PLAYER_ID, { action: 'three' } as any)
        check('界神速③只翻面，不设置跳过弃牌阶段',
            xy3.flipped === true && xy3.skipDiscardPhase !== true,
            `flipped=${xy3.flipped} skip=${xy3.skipDiscardPhase}`)
        check('界神速③仍要求选择杀目标',
            s3.pendingResponseQueue.some(p => p.type === ResponseType.SKILL_SHENSU_TARGET), queue(s3))
    }

    const text = getGeneralById('xiahouyuan_jie')!.skills.find(s => s.name === '神速')!
    check('界神速文本不再写跳过弃牌阶段',
        !text.description.includes('跳过弃牌阶段') && text.description.includes('3.翻面'),
        text.description)

    const multi = build(['xiahouyuan_jie', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 183)
    runTurnStart(multi)
    const multiAsk = findPending(multi, 'xiahouyuan_shensu_jie')
    if (multiAsk) {
        handleRespond(multi, HUMAN_PLAYER_ID, { action: 'one' } as any)
        const firstTarget = multi.pendingResponseQueue[0]
        check('界神速逐张选择杀目标',
            firstTarget?.type === ResponseType.SKILL_SHENSU_TARGET
            && pendingCtx(firstTarget).xiahouyuan_shensu_remaining === 1, queue(multi))
        handleRespond(multi, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
        check('界神速杀结算后继续推进回合',
            multi.pendingResponseQueue.some(p => p.type === ResponseType.DODGE), queue(multi))
    }
}

{
    // 醇醪：按“醇”是否为空判断；界形态用界醇醪 id 识别
    const empty = build(['chengpu', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 184)
    const cp = empty.generals[3]
    cp.hand = [card('cl-s1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    handleEndTurn(empty, HUMAN_PLAYER_ID)
    const clAsk = findPending(empty, 'chengpu_chunlao')
    check('基础程普武将牌上没有“醇”时可发动醇醪',
        !!clAsk, queue(empty))
    check('醇醪：若干张【杀】≥1（选牌下限为 1 张）', pendingCtx(clAsk).minCount === 1,
        JSON.stringify(pendingCtx(clAsk).minCount ?? null))

    const filled = build(['chengpu', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 185)
    const cp2 = filled.generals[3]
    cp2.hand = [card('cl-s2', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    cp2.generalPile = [card('cl-chun', BasicCardName.ATTACK, CardSuit.CLUB, 8)]
    handleEndTurn(filled, HUMAN_PLAYER_ID)
    check('基础程普武将牌上已有“醇”时不再询问',
        !findPending(filled, 'chengpu_chunlao'), queue(filled))

    const jie = build(['chengpu_jie', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 186)
    const cp3 = jie.generals[3]
    cp3.hand = [card('cl-s3', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    handleEndTurn(jie, HUMAN_PLAYER_ID)
    check('界程普（已无疠火）不进入基础醇醪的结束阶段放置',
        !findPending(jie, 'chengpu_chunlao'), queue(jie))

    const jiePickup = build(['chengpu_jie', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 187)
    const cp4 = jiePickup.generals[3]
    cp4.generalPile = []
    const thrown = card('cl-thrown', BasicCardName.ATTACK, CardSuit.CLUB, 9)
    jiePickup.discard = [thrown]
    maybeChunlaoPickup(jiePickup, cp4, [thrown])
    check('界程普醇醪按界版收集【杀】',
        (cp4.generalPile ?? []).some(c => c.id === 'cl-thrown'), cp4.generalPile?.map(c => c.id))
}

console.log('[P1：奇才② / 评鉴 / 谦雅 / 洛神提示 / 咆哮② / 苦肉]')
{
    // 奇才②（界黄月英）：只有界形态、且只有「弃置」才取消防具
    const armor = (id: string) => card(id, EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
    const pickState = (targetId: string, seed: number) => {
        const s = build([targetId, 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], seed)
        s.activeGeneralIndex = 2
        s.activePlayerFaction = Faction.COOL
        s.generals[3].equip.armor = armor('qc-armor-' + seed)
        s.generals[3].hand = [card('qc-hand-' + seed, BasicCardName.PEACH, CardSuit.HEART, 3)]
        return s
    }

    const jie = pickState('huangyueying_jie', 301)
    jie.generals[2].hand = [card('qc-dm1', TrickCardName.DISMANTLE, CardSuit.CLUB, 3,
        CardCategory.TRICK, { trickType: 'instant' })]
    handleUseCard(jie, AI_PLAYER_ID, { cardId: 'qc-dm1', targetIndices: [3] } as any)
    negateWindowTimeout(jie)
    handleRespond(jie, AI_PLAYER_ID, { action: 'armor' } as any)
    check('奇才②取消界黄月英防具的弃置',
        !!jie.generals[3].equip.armor && jie.generals[3].hand.length === 0,
        `armor=${jie.generals[3].equip.armor?.id} hand=${jie.generals[3].hand.map(c => c.id)} ${queue(jie)}`)

    const base = pickState('huangyueying', 302)
    base.generals[2].hand = [card('qc-dm2', TrickCardName.DISMANTLE, CardSuit.CLUB, 3,
        CardCategory.TRICK, { trickType: 'instant' })]
    handleUseCard(base, AI_PLAYER_ID, { cardId: 'qc-dm2', targetIndices: [3] } as any)
    negateWindowTimeout(base)
    handleRespond(base, AI_PLAYER_ID, { action: 'armor' } as any)
    check('标黄月英的防具不能免除弃置',
        !base.generals[3].equip.armor && base.discard.some(c => c.id === 'qc-armor-302'),
        base.generals[3].equip.armor?.id)

    const steal = pickState('huangyueying_jie', 303)
    steal.generals[2].hand = [card('qc-st1', TrickCardName.STEAL, CardSuit.CLUB, 3,
        CardCategory.TRICK, { trickType: 'instant' })]
    handleUseCard(steal, AI_PLAYER_ID, { cardId: 'qc-st1', targetIndices: [3] } as any)
    negateWindowTimeout(steal)
    handleRespond(steal, AI_PLAYER_ID, { action: 'armor' } as any)
    check('顺手牵羊获得界黄月英的防具不受奇才②影响',
        !steal.generals[3].equip.armor
        && steal.generals[2].hand.some(c => c.id === 'qc-armor-303'),
        `armor=${steal.generals[3].equip.armor?.id} hand=${steal.generals[2].hand.map(c => c.id)}`)
}

{
    // 评鉴：只给锁定技与无类型标签技能，主动技不给
    const s = build(['xushao_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 304)
    const xs = s.generals[3]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 48
    xs.yingmenVisitors = ['sunquan', 'caocao']
    xs.hand = []
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'xushao_jie_pingjian' } as any)
    const ask = findPending(s, 'xushao_jie_pingjian')
    const actions = ((pendingCtx(ask).options ?? []) as { action: string }[]).map(o => o.action)
    check('评鉴不提供主动技', !actions.includes('pingjian:sunquan:sunquan_zhiheng'), actions)
    check('评鉴提供无类型标签技能', actions.includes('pingjian:caocao:caocao_jianxiong'), actions)
}

{
    // 谦雅：自己成为目标、延时锦囊、群体锦囊都要触发
    const self = build(['sunqian', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 305)
    self.generals[3].hand = [
        card('qy-wz', TrickCardName.DRAW_TWO, CardSuit.HEART, 7, CardCategory.TRICK, { trickType: 'instant' }),
        card('qy-keep', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    self.deck = Array.from({ length: 4 }, (_, i) => card('qyd' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    handleUseCard(self, HUMAN_PLAYER_ID, { cardId: 'qy-wz', targetIndices: [3] } as any)
    check('无中生有指定自己时触发谦雅', !!findPending(self, 'sunqian_qianya'), queue(self))

    const delayed = build(['sunqian', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 306)
    delayed.generals[3].hand = [card('qy-keep2', BasicCardName.PEACH, CardSuit.HEART, 3)]
    delayed.generals[2].hand = [card('qy-le', TrickCardName.OVERINDULGENCE, CardSuit.SPADE, 6,
        CardCategory.TRICK, { trickType: 'delayed' })]
    delayed.activeGeneralIndex = 2
    delayed.activePlayerFaction = Faction.COOL
    handleUseCard(delayed, AI_PLAYER_ID, { cardId: 'qy-le', targetIndices: [3] } as any)
    check('延时锦囊同样触发谦雅', !!findPending(delayed, 'sunqian_qianya'), queue(delayed))

    const aoe = build(['sunqian', 'sunqian', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 307)
    aoe.generals[3].hand = [card('qy-h3', BasicCardName.PEACH, CardSuit.HEART, 3)]
    aoe.generals[4].hand = [card('qy-h4', BasicCardName.PEACH, CardSuit.CLUB, 3)]
    aoe.generals[2].hand = [card('qy-nm', TrickCardName.BARBARIANS, CardSuit.SPADE, 7,
        CardCategory.TRICK, { trickType: 'instant' })]
    aoe.activeGeneralIndex = 2
    aoe.activePlayerFaction = Faction.COOL
    handleUseCard(aoe, AI_PLAYER_ID, { cardId: 'qy-nm', targetIndices: [] } as any)
    const aoeAsks = aoe.pendingResponseQueue.filter(p => pendingCtx(p).skillId === 'sunqian_qianya')
    check('南蛮入侵按每名孙乾目标分别询问谦雅', aoeAsks.length === 2, queue(aoe))

    const garden = build(['sunqian', 'sunqian', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 308)
    garden.generals[3].hand = [card('qy-h5', BasicCardName.PEACH, CardSuit.HEART, 3)]
    garden.generals[4].hand = [card('qy-h6', BasicCardName.PEACH, CardSuit.CLUB, 3)]
    garden.generals[2].hand = [card('qy-ty', TrickCardName.PEACH_GARDEN, CardSuit.HEART, 7,
        CardCategory.TRICK, { trickType: 'instant' })]
    garden.activeGeneralIndex = 2
    garden.activePlayerFaction = Faction.COOL
    handleUseCard(garden, AI_PLAYER_ID, { cardId: 'qy-ty', targetIndices: [] } as any)
    const gardenAsks = garden.pendingResponseQueue.filter(p => pendingCtx(p).skillId === 'sunqian_qianya')
    check('桃园结义按每名孙乾目标分别询问谦雅', gardenAsks.length === 2, queue(garden))
}

{
    // 谦雅②「每阶段限一次」：管的是摸牌那一项，同一阶段只摸一次（界孙乾）
    const s = build(['sunqian_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 309)
    const sq = s.generals[3]
    const phaseKey = currentPhaseKey(s)
    s.deck = Array.from({ length: 6 }, (_, i) => card('qy-m' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    const confirmDraw = () => {
        s.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: 3,
            context: { skillId: 'sunqian_jie_qianya_draw', skillName: '谦雅', description: '你可以摸一张牌' },
        } as any)
        const before = sq.hand.length
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        return sq.hand.length - before
    }
    check('界孙乾谦雅：本阶段首次确认摸一张并记下本阶段',
        confirmDraw() === 1 && sq.qianyaDrawPhase === phaseKey, `${sq.hand.length}/${sq.qianyaDrawPhase}`)
    check('界孙乾谦雅：同一阶段第二次不再摸牌（每阶段限一次）', confirmDraw() === 0, `${sq.hand.length}`)
}

{
    // 谦雅②（界孙乾）：交光手牌后可选择摸一张
    const s = build(['sunqian_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 309)
    const sq = s.generals[3]
    sq.hand = [card('qy-give', BasicCardName.PEACH, CardSuit.HEART, 3)]
    s.generals[2].hand = [card('qy-duel', TrickCardName.DUEL, CardSuit.SPADE, 1,
        CardCategory.TRICK, { trickType: 'instant' })]
    s.deck = [card('qy-bonus', BasicCardName.DODGE, CardSuit.CLUB, 4)]
    s.activeGeneralIndex = 2
    s.activePlayerFaction = Faction.COOL
    handleUseCard(s, AI_PLAYER_ID, { cardId: 'qy-duel', targetIndices: [3] } as any)
    negateWindowTimeout(s)
    check('决斗指定界孙乾时触发谦雅', !!findPending(s, 'sunqian_qianya'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 4 } as any)
    const qyGive = findPending(s, 'sunqian_qianya')
    check('界孙乾谦雅：手牌与装备区都可交出（allowEquip=true）',
        !!qyGive && pendingCtx(qyGive).allowEquip === true, pendingCtx(qyGive))
    sq.equip.weapon = {
        ...card('qy-eq', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6),
        category: 'equipment', equipSlot: 'weapon', attackRange: 2,
    }
    const qyZero = handleRespond(s, HUMAN_PLAYER_ID, { cardIds: [] } as any)
    check('界孙乾谦雅：若干张≥1，给 0 张被拒绝',
        !!qyZero && 'error' in qyZero && sq.hand.length === 1, `${JSON.stringify(qyZero)}/${sq.hand.length}`)
    const qyEquip = handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['qy-give', 'qy-eq'] } as any)
    check('界孙乾谦雅：手牌与装备区的牌都可以交出',
        !qyEquip && sq.equip.weapon === undefined
        && s.generals[4].hand.some((c: any) => c.id === 'qy-eq')
        && s.generals[4].hand.some((c: any) => c.id === 'qy-give'),
        `${JSON.stringify(qyEquip)}/${sq.equip.weapon?.id}/${s.generals[4].hand.map((c: any) => c.id)}`)
    check('界孙乾交光手牌后询问是否摸牌',
        !!findPending(s, 'sunqian_jie_qianya_draw') && sq.hand.length === 0, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('谦雅②摸一张牌', sq.hand.length === 1 && sq.hand[0].id === 'qy-bonus',
        sq.hand.map(c => c.id))

    const decline = build(['sunqian_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 310)
    const sq2 = decline.generals[3]
    sq2.hand = [card('qy-give2', BasicCardName.PEACH, CardSuit.HEART, 3)]
    decline.generals[2].hand = [card('qy-duel2', TrickCardName.DUEL, CardSuit.SPADE, 1,
        CardCategory.TRICK, { trickType: 'instant' })]
    decline.deck = [card('qy-bonus2', BasicCardName.DODGE, CardSuit.CLUB, 4)]
    decline.activeGeneralIndex = 2
    decline.activePlayerFaction = Faction.COOL
    handleUseCard(decline, AI_PLAYER_ID, { cardId: 'qy-duel2', targetIndices: [3] } as any)
    negateWindowTimeout(decline)
    handleRespond(decline, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    handleRespond(decline, HUMAN_PLAYER_ID, { targetIndex: 4 } as any)
    handleRespond(decline, HUMAN_PLAYER_ID, { cardIds: ['qy-give2'] } as any)
    handleRespond(decline, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('谦雅②可以不摸牌', sq2.hand.length === 0 && sq2.qianyaDrawPhase === undefined,
        `${sq2.hand.length}/${sq2.qianyaDrawPhase}`)
}

{
    // 洛神判定提示：缓释可以用装备区的牌
    const s = build(['zhenji', 'zhugejin_jie', 'sunquan'], ['caocao', 'guojia', 'zhenji_jie'], 312)
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.pendingResponseQueue = []
    s.deck = [card('ls-log', BasicCardName.PEACH, CardSuit.HEART, 3)]
    s.generals[4].hand = [card('hs-log', BasicCardName.PEACH, CardSuit.CLUB, 4)]
    runTurnStart(s)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('洛神缓释提示涵盖装备区',
        s.log.some(l => l.text.includes('从其手牌或装备区选一张牌')),
        s.log.slice(-4).map(l => l.text))
}

{
    // 咆哮②（界张飞）：失去【替身】后仍按界咆哮触发
    const s = build(['zhangfei_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 313)
    const zf = s.generals[3]
    const victim = s.generals[2]
    s.turnSerial = 1
    zf.lostSkills = ['zhangfei_tishen']
    zf.hand = [
        card('px-s1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('px-s2', BasicCardName.ATTACK, CardSuit.SPADE, 8),
    ]
    victim.hand = [card('px-d1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s.deck = Array.from({ length: 6 }, (_, i) => card('pxd' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'px-s1', targetIndices: [2] } as any)
    handleRespond(s, AI_PLAYER_ID, { cardId: 'px-d1' } as any)
    check('界张飞【杀】被闪后获得咆哮加成', zf.paoxiaoBonus === true, zf.paoxiaoBonus)
    const hpBefore = victim.hp
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'px-s2', targetIndices: [2] } as any)
    handleRespond(s, AI_PLAYER_ID, {} as any)
    check('咆哮②令下一次【杀】伤害+1', victim.hp === hpBefore - 2, `${hpBefore} -> ${victim.hp}`)
}

{
    // 诈降（界黄盖）：失去【诈降】后不再提供前 X 张牌的无距离/次数/不可响应增益
    const s = build(['huanggai_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 314)
    const hg = s.generals[3]
    hg.lostSkills = ['huanggai_zhaxiang']
    hg.hp = 2
    hg.hand = [card('hg-j1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.pendingResponseQueue = []
    const farSlash = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'hg-j1', targetIndices: [1] } as any)
    check('界黄盖失去诈降后【杀】不再免距离', !!farSlash && 'error' in farSlash, farSlash)
}

console.log('[观星排列]')
{
    // 自己判定区：乐不思蜀没有♥可判，只能牺牲最低价值的牌；随后预留两张摸牌
    const s = build(['sunquan', 'huatuo', 'caocao'], ['zhugeliang_jie', 'guojia', 'zhenji'], 401)
    const gz = s.generals[3]
    gz.judgeZone = [card('gxj-le', TrickCardName.OVERINDULGENCE, CardSuit.SPADE, 6)]
    s.generals[4].judgeZone = [card('gxj-supply0', TrickCardName.SUPPLY_SHORTAGE, CardSuit.SPADE, 4)]
    const cards = [
        card('gxa', BasicCardName.DODGE, CardSuit.SPADE, 2),
        card('gxb', BasicCardName.PEACH, CardSuit.CLUB, 3),
        card('gxc', BasicCardName.ATTACK, CardSuit.CLUB, 4),
        card('gxd', BasicCardName.DODGE, CardSuit.DIAMOND, 5),
        card('gxe', BasicCardName.ATTACK, CardSuit.SPADE, 6),
    ]
    const plan = planGuanxing({ state: s, selfIndex: 3, cards, score: (c) => c.value })
    check('观星：无♥时用最低价值牌判乐', plan.top[0]?.id === 'gxa', plan.top.map(c => c.id).join(','))
    check('观星：判乐后仍预留本人两张摸牌并继续控下家摸牌', plan.top.length === cards.length, `top=${plan.top.length}`)
    const friendJudge = plan.top[3]
    check('观星：友方下家兵粮寸断安排♣', friendJudge?.suit === CardSuit.CLUB,
        friendJudge ? `${friendJudge.suit}${friendJudge.value}` : 'none')
    check('观星：牌全部被分配', plan.top.length + plan.bottom.length === cards.length)
}

{
    // 自己兵粮寸断判♣解除；敌方下家的乐不思蜀安排非♥
    const s = build(['sunquan', 'huatuo', 'caocao'], ['zhugeliang_jie', 'guojia', 'zhenji'], 402)
    const gz = s.generals[2]
    gz.judgeZone = [card('gxj-supply', TrickCardName.SUPPLY_SHORTAGE, CardSuit.SPADE, 9)]
    s.generals[3].judgeZone = [card('gxj-le2', TrickCardName.OVERINDULGENCE, CardSuit.HEART, 10)]
    const cards = [
        card('gy-a', BasicCardName.ATTACK, CardSuit.CLUB, 2),
        card('gy-b', BasicCardName.PEACH, CardSuit.HEART, 9),
        card('gy-c', BasicCardName.DODGE, CardSuit.HEART, 8),
        card('gy-d', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('gy-e', BasicCardName.DODGE, CardSuit.HEART, 3),
    ]
    const plan = planGuanxing({ state: s, selfIndex: 2, cards, score: (c) => c.value })
    check('观星：自己兵粮寸断判♣解除', plan.top[0]?.id === 'gy-a', plan.top[0]?.id)
    check('观星：判♣后正常摸两张并控下家判定/摸牌', plan.top.length === 2 + 1 + 1 + 1, `top=${plan.top.length}`)
    check('观星：敌方下家乐不思蜀安排非♥', plan.top[3]?.suit === CardSuit.SPADE, plan.top[3]?.suit)
}

{
    // 闪电：自己判定优先避免♠2~9；友方下家判定则优先命中
    const s = build(['sunquan', 'huatuo', 'caocao'], ['zhugeliang_jie', 'guojia', 'zhenji'], 403)
    const gz = s.generals[3]
    gz.judgeZone = [card('gxj-light', TrickCardName.LIGHTNING, CardSuit.HEART, 6)]
    s.generals[4].judgeZone = [card('gxj-light2', TrickCardName.LIGHTNING, CardSuit.HEART, 6)]
    const cards = [
        card('gz-a', BasicCardName.ATTACK, CardSuit.SPADE, 5),
        card('gz-b', BasicCardName.PEACH, CardSuit.HEART, 10),
        card('gz-c', BasicCardName.ATTACK, CardSuit.CLUB, 9),
        card('gz-d', BasicCardName.DODGE, CardSuit.DIAMOND, 8),
        card('gz-e', BasicCardName.ATTACK, CardSuit.SPADE, 2),
    ]
    const plan = planGuanxing({ state: s, selfIndex: 3, cards, score: (c) => c.value })
    check('观星：自己闪电判定避开♠2~9', judgeFavorable(TrickCardName.LIGHTNING, plan.top[0]!), plan.top[0]?.id)
    const nextJudge = plan.top[3]
    check('观星：友方下家闪电安排命中牌', nextJudge?.suit === CardSuit.SPADE && nextJudge.value >= 2 && nextJudge.value <= 9,
        nextJudge ? `${nextJudge.suit}${nextJudge.value}` : 'none')
}

{
    // 结束阶段再次观星：不预留自己的判定/摸牌，只安排下家判定
    const s = build(['sunquan', 'huatuo', 'caocao'], ['zhugeliang_jie', 'guojia', 'zhenji'], 404)
    const gz = s.generals[3]
    gz.judgeZone = [card('gxj-le3', TrickCardName.OVERINDULGENCE, CardSuit.SPADE, 6)]
    s.generals[4].judgeZone = [card('gxj-supply2', TrickCardName.SUPPLY_SHORTAGE, CardSuit.SPADE, 4)]
    const cards = [
        card('gw-a', BasicCardName.ATTACK, CardSuit.CLUB, 2),
        card('gw-b', BasicCardName.PEACH, CardSuit.HEART, 9),
        card('gw-c', BasicCardName.DODGE, CardSuit.HEART, 3),
    ]
    const plan = planGuanxing({ state: s, selfIndex: 3, cards, score: (c) => c.value, endPhase: true })
    check('观星②：结束阶段不再安排自己判定，仍控制下家判定与摸牌',
        plan.top.length === 3 && plan.top[0].id === 'gw-a',
        plan.top.map(c => c.id).join(','))
}

{
    // AI 实际响应：乐不思蜀优先把唯一的♥放到牌堆顶
    const s = build(['sunquan', 'huatuo', 'caocao'], ['zhugeliang_jie', 'guojia', 'zhenji'], 405)
    const gz = s.generals[0]
    gz.judgeZone = [card('gxr-le', TrickCardName.OVERINDULGENCE, CardSuit.SPADE, 6)]
    const cards = [
        card('gxr-a', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('gxr-b', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('gxr-c', BasicCardName.DODGE, CardSuit.CLUB, 5),
        card('gxr-d', BasicCardName.ATTACK, CardSuit.DIAMOND, 4),
        card('gxr-e', BasicCardName.DODGE, CardSuit.SPADE, 2),
    ]
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_GUANXING_ARRANGE,
        targetGeneralIndex: 0,
        context: { guanxingCards: cards },
    }]
    aiRespond(s, AI_PLAYER_ID)
    check('AI观星把♥判定牌置于牌堆顶', s.deck[0]?.id === 'gxr-b', s.deck[0]?.id)
    check('AI观星未丢失任何牌', s.deck.length === cards.length, `deck=${s.deck.length}`)
}

{
    // 下家是队友：观星不仅控判定，还把剩余高价值牌放到牌堆顶给队友摸
    const s = build(['sunquan', 'huatuo', 'caocao'], ['zhugeliang_jie', 'guojia', 'zhenji'], 406)
    const cards = [
        card('nf-a', BasicCardName.PEACH, CardSuit.HEART, 10),
        card('nf-b', BasicCardName.DODGE, CardSuit.HEART, 9),
        card('nf-c', BasicCardName.ATTACK, CardSuit.SPADE, 8),
        card('nf-d', BasicCardName.ATTACK, CardSuit.CLUB, 7),
        card('nf-e', BasicCardName.ATTACK, CardSuit.DIAMOND, 2),
    ]
    const plan = planGuanxing({ state: s, selfIndex: 0, cards, score: (c) => c.value })
    check('观星：下家是队友时摸牌也拿高分牌', plan.top[2]?.value === 8 && plan.top[3]?.value === 7,
        plan.top.map(c => c.value).join(','))
}
{
    // 下家是敌人：剩余低价值废牌塞到牌堆顶给敌人摸
    const s = build(['sunquan', 'huatuo', 'caocao'], ['zhugeliang_jie', 'guojia', 'zhenji'], 407)
    const cards = [
        card('ne-a', BasicCardName.PEACH, CardSuit.HEART, 10),
        card('ne-b', BasicCardName.DODGE, CardSuit.HEART, 9),
        card('ne-c', BasicCardName.ATTACK, CardSuit.SPADE, 8),
        card('ne-d', BasicCardName.ATTACK, CardSuit.CLUB, 2),
        card('ne-e', BasicCardName.ATTACK, CardSuit.DIAMOND, 1),
    ]
    const plan = planGuanxing({ state: s, selfIndex: 2, cards, score: (c) => c.value })
    check('观星：下家是敌人时把低价值废牌放牌堆顶', plan.top[2]?.value === 1 && plan.top[3]?.value === 2,
        plan.top.map(c => c.value).join(','))
}

console.log('[闪张郃：穷途]')
{
    // 群势力视为使用【无懈可击】：生效 → 被响应牌置于武将牌上
    const s = build(['zhanghe_shan', 'huatuo', 'sunquan'], ['zhenji', 'caocao', 'guojia'], 641)
    const zh = s.generals[3]
    s.turnSerial = 1
    zh.hand = []
    s.deck = [card('qk-draw', BasicCardName.ATTACK, CardSuit.HEART, 3)]
    s.generals[0].hand = [card('qk-dm', TrickCardName.DISMANTLE, CardSuit.SPADE, 3,
        CardCategory.TRICK, { trickType: 'instant' })]
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    handleUseCard(s, AI_PLAYER_ID, { cardId: 'qk-dm', targetIndices: [5] } as any)
    check('穷途：锦囊打开无懈窗口', !!s.negateWindow && s.negateWindow.trickCardId === 'qk-dm', s.negateWindow)
    const res = handleNegateRespond(s, HUMAN_PLAYER_ID, { generalIndex: 3, skillId: 'zhanghe_shan_qiongtu' } as any)
    check('穷途：可视为使用无懈可击', !(res && 'error' in res), res)
    // 无懈打出要发一条舞台动效（界面据此播冷青光带 + 飞牌），普通无懈不带反制标记
    const plainNegFx = [...(s.fx ?? [])].reverse().find((f: any) => f.kind === 'use')
    check('无懈：打出无懈会发一条用牌动效',
        plainNegFx?.kind === 'use' && plainNegFx?.cardName === TrickCardName.NEGATE
        && plainNegFx?.counter === false, plainNegFx)
    check('穷途：摸一张牌', zh.hand.length === 1, zh.hand.map((c) => c.id))
    check('穷途：窗口记录技能无懈',
        s.negateWindow?.lastNegateBySkill === true && s.negateWindow?.lastNegateByIdx === 3, s.negateWindow)
    negateWindowTimeout(s)
    const pile = zh.generalPile ?? []
    check('穷途：生效后被响应牌置于武将牌上', pile.some((c) => c.id === 'qk-dm'), pile.map((c) => c.id))
    check('穷途：被响应牌离开弃牌堆', !s.discard.some((c) => c.id === 'qk-dm'), s.discard.map((c) => c.id))
    check('穷途：锦囊效果被抵消',
        !s.pendingResponseQueue.some((p: any) => p.type === ResponseType.TRICK_TARGET_CARD_PICK), queue(s))
    check('穷途：生效后势力仍为群', (zh.kingdomOverride ?? 'qun') === 'qun', zh.kingdomOverride)

    // 同一回合再次询问：每回合限一次
    s.generals[0].hand.push(card('qk-dm2', TrickCardName.DISMANTLE, CardSuit.CLUB, 4,
        CardCategory.TRICK, { trickType: 'instant' }))
    handleUseCard(s, AI_PLAYER_ID, { cardId: 'qk-dm2', targetIndices: [5] } as any)
    const res2 = handleNegateRespond(s, HUMAN_PLAYER_ID, { generalIndex: 3, skillId: 'zhanghe_shan_qiongtu' } as any)
    check('穷途：每回合限一次', !!res2 && 'error' in res2, res2)
    negateWindowTimeout(s)
}

{
    // 被反制无懈：未生效 → 势力变更至魏并获得武将牌上的所有牌
    const s = build(['zhanghe_shan', 'huatuo', 'sunquan'], ['zhenji', 'caocao', 'guojia'], 642)
    const zh = s.generals[3]
    s.turnSerial = 1
    zh.hand = []
    zh.generalPile = [card('qk2-pre', BasicCardName.ATTACK, CardSuit.CLUB, 2)]
    s.deck = []
    s.generals[0].hand = [card('qk2-dm', TrickCardName.DISMANTLE, CardSuit.SPADE, 3,
        CardCategory.TRICK, { trickType: 'instant' })]
    s.generals[1].hand = [card('qk2-wp', TrickCardName.NEGATE, CardSuit.SPADE, 2, CardCategory.TRICK)]
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    handleUseCard(s, AI_PLAYER_ID, { cardId: 'qk2-dm', targetIndices: [5] } as any)
    handleNegateRespond(s, HUMAN_PLAYER_ID, { generalIndex: 3, skillId: 'zhanghe_shan_qiongtu' } as any)
    const counter = handleNegateRespond(s, AI_PLAYER_ID, { cardId: 'qk2-wp', generalIndex: 1 } as any)
    check('穷途：可被其他无懈反制', !(counter && 'error' in counter), counter)
    // 反制无懈（对无懈的无懈）动效要带反制标记：界面据它放全屏闪白与「反制」大字
    const counterFx = [...(s.fx ?? [])].reverse().find((f: any) => f.kind === 'use')
    check('反制无懈的动效带反制标记',
        counterFx?.kind === 'use' && counterFx?.cardName === TrickCardName.NEGATE
        && counterFx?.counter === true, counterFx)
    negateWindowTimeout(s)
    check('穷途：未生效势力变更为魏', zh.kingdomOverride === 'wei', zh.kingdomOverride)
    check('穷途：获得武将牌上的所有牌', zh.hand.some((c) => c.id === 'qk2-pre')
        && (zh.generalPile ?? []).length === 0, zh.hand.map((c) => c.id))
}

console.log('[闪张郃：先著]')
{
    const s = build(['zhanghe_shan', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 643)
    const zh = s.generals[3]
    zh.hand = [card('xz-dodge', BasicCardName.DODGE, CardSuit.HEART, 2)]
    const qiBlocked = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'zhanghe_shan_xianzhu', cardIds: ['xz-dodge'], targetIndices: [2] } as any)
    check('先著：群势力不能发动', !!qiBlocked && 'error' in qiBlocked, qiBlocked)

    zh.kingdomOverride = 'wei'
    zh.hand.push(card('xz-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7))
    const dmgBlocked = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'zhanghe_shan_xianzhu', cardIds: ['xz-slash'], targetIndices: [2] } as any)
    check('先著：不能弃置伤害牌', !!dmgBlocked && 'error' in dmgBlocked, dmgBlocked)

    const before = s.generals[2].hp
    const res = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'zhanghe_shan_xianzhu', cardIds: ['xz-dodge'], targetIndices: [2] } as any)
    check('先著：弃置非伤害牌视为使用杀', !(res && 'error' in res), res)
    check('先著：弃置的牌进入弃牌堆', s.discard.some((c) => c.id === 'xz-dodge'),
        s.discard.map((c) => c.id))
    check('先著：记录本阶段已用类型', (zh.xianzhuCategories ?? []).includes(CardCategory.BASIC),
        zh.xianzhuCategories)
    check('先著：产生出闪询问', s.pendingResponseQueue[0]?.type === ResponseType.DODGE, queue(s))
    handleRespond(s, AI_PLAYER_ID, { action: 'decline' } as any)
    check('先著：视为的杀造成伤害', s.generals[2].hp === before - 1, s.generals[2].hp)
    const reuse = findPending(s, 'zhanghe_shan_xianzhu_use')
    check('先著：造成伤害后询问使用弃置牌', !!reuse, queue(s))
    if (reuse) {
        s.pendingResponseQueue = [reuse]
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        check('先著：闪无法再次使用并退回弃牌堆', s.discard.some((c) => c.id === 'xz-dodge'),
            s.discard.map((c) => c.id))
    }

    // 同类型每阶段限一次
    zh.hand.push(card('xz-peach', BasicCardName.PEACH, CardSuit.HEART, 5))
    const again = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'zhanghe_shan_xianzhu', cardIds: ['xz-peach'], targetIndices: [2] } as any)
    check('先著：同类型本阶段限一次', !!again && 'error' in again, again)
}

{
    // 弃置锦囊造成伤害后，可使用本次弃置的牌
    const s = build(['zhanghe_shan', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 644)
    const zh = s.generals[3]
    zh.kingdomOverride = 'wei'
    zh.hand = [card('xz3-dm', TrickCardName.DISMANTLE, CardSuit.SPADE, 3,
        CardCategory.TRICK, { trickType: 'instant' })]
    s.generals[2].hand = [card('xz3-victim', BasicCardName.PEACH, CardSuit.HEART, 3)]
    handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'zhanghe_shan_xianzhu', cardIds: ['xz3-dm'], targetIndices: [2] } as any)
    handleRespond(s, AI_PLAYER_ID, { action: 'decline' } as any)
    const reuse = findPending(s, 'zhanghe_shan_xianzhu_use')
    check('先著：弃置锦囊造成伤害后询问使用', !!reuse, queue(s))
    if (reuse) {
        s.pendingResponseQueue = [reuse]
        const res = handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        check('先著：弃置的锦囊牌可再次使用', !(res && 'error' in res), res)
        negateWindowTimeout(s)
        check('先著：再次使用的牌离开手牌', !zh.hand.some((c) => c.id === 'xz3-dm'),
            zh.hand.map((c) => c.id))
    }
}

console.log('[SP张翼：殿军]')
{
    const s = build(['zhangyi_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 701)
    const zyj = s.generals[3]
    s.pendingResponseQueue = []
    s.turnSerial = 1
    s.turnPhase = TurnPhase.TURN_END
    const hp = zyj.hp
    finishTurn(s)
    check('殿军：回合结束时受到1点伤害', zyj.hp === hp - 1, zyj.hp)
    const kr = findPending(s, 'zhangyi_sp_kangrui')
    check('殿军：受伤触发亢锐询问', !!kr, queue(s))
    check('殿军：亢锐结算前等待额外出牌阶段', zyj.dianjunPending === true, zyj.dianjunPending)
    check('殿军：询问挂起时回合已标记为结束阶段',
        (s.turnPhase as TurnPhase) === TurnPhase.TURN_END, s.turnPhase)
    if (kr) {
        // 出牌阶段已计过 2 刀、喝过酒：额外出牌阶段是新的「本阶段」，两者都要作废
        s.attackUsedThisTurn = 2
        zyj.wineBonusAttackNo = 1
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('殿军：可放弃亢锐', !findPending(s, 'zhangyi_sp_kangrui'), queue(s))
        check('殿军：结算后执行额外出牌阶段',
            (s.turnPhase as TurnPhase) === TurnPhase.ACTION && zyj.dianjunPending === false,
            `${s.turnPhase}/${zyj.dianjunPending}`)
        check('殿军：额外出牌阶段重置出杀次数', s.attackUsedThisTurn === 0, s.attackUsedThisTurn)
        check('殿军：额外出牌阶段清掉酒的加伤索引', zyj.wineBonusAttackNo === undefined, zyj.wineBonusAttackNo)
    }
}

console.log('[SP张翼：亢锐]')
{
    // 选择回复：摸一张牌；其本回合造成伤害后手牌上限为0
    const s = build(['zhangyi_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 702)
    const zyj = s.generals[3]
    const cc = s.generals[0]
    s.pendingResponseQueue = []
    s.turnSerial = 2
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.deck = [card('kr-d1', BasicCardName.PEACH, CardSuit.HEART, 1)]
    dealDamage(s, null, cc, 1)
    const kr = findPending(s, 'zhangyi_sp_kangrui')
    check('亢锐：角色于自己回合首次受伤后询问', !!kr, queue(s))
    if (kr) {
        const handBefore = zyj.hand.length
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'heal' } as any)
        check('亢锐：摸一张牌', zyj.hand.length === handBefore + 1, zyj.hand.map((c) => c.id))
        check('亢锐：回复1点体力', cc.hp === cc.maxHp, `${cc.hp}/${cc.maxHp}`)
        check('亢锐：回复后仍挂上造成伤害标记', cc.kangruiWatch === true, cc.kangruiWatch)

        const zyjHp = zyj.hp
        dealDamage(s, cc, zyj, 1)
        check('亢锐：回复选项不额外加伤', zyj.hp === zyjHp - 1, `${zyjHp}→${zyj.hp}`)
        check('亢锐：其本回合造成伤害后手牌上限为0',
            cc.kangruiHandLimitZero === true && getHandLimit(cc) === 0,
            `${cc.kangruiHandLimitZero}/${getHandLimit(cc)}`)
    }

    // 选择加伤：本回合下次伤害+1
    const s2 = build(['zhangyi_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 703)
    const zyj2 = s2.generals[3]
    const cc2 = s2.generals[0]
    s2.pendingResponseQueue = []
    s2.turnSerial = 3
    s2.activeGeneralIndex = 0
    s2.activePlayerFaction = Faction.COOL
    s2.deck = [card('kr-d2', BasicCardName.PEACH, CardSuit.HEART, 1)]
    dealDamage(s2, null, cc2, 1)
    handleRespond(s2, HUMAN_PLAYER_ID, { action: 'bonus' } as any)
    const zyjHp2 = zyj2.hp
    dealDamage(s2, cc2, zyj2, 1)
    check('亢锐：加伤选项使本次伤害+1', zyj2.hp === zyjHp2 - 2, `${zyjHp2}→${zyj2.hp}`)
    check('亢锐：加伤后手牌上限同样为0',
        cc2.kangruiHandLimitZero === true && getHandLimit(cc2) === 0,
        `${cc2.kangruiHandLimitZero}/${getHandLimit(cc2)}`)
}

console.log('[闪张辽：势力选择 / 整兵]')
{
    const s = build(['zhangliao_shan', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 710)
    const zl = s.generals[3]
    s.pendingResponseQueue = []
    triggerKingdomChoose(s)
    const choose = findPending(s, 'setup_kingdom')
    check('开局：闪张辽选择势力', !!choose, queue(s))
    if (choose) {
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'wei' } as any)
        check('开局：可选魏势力', zl.kingdomOverride === 'wei', zl.kingdomOverride)
    }

    zl.hand = [card('zb-block', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    const blocked = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'zhangliao_shan_zhengbing', cardIds: ['zb-block'] } as any)
    check('整兵：魏势力不能发动', !!blocked && 'error' in blocked, blocked)

    zl.kingdomOverride = 'qun'
    zl.hand = [
        card('zb-s', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('zb-d', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('zb-p', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    s.deck = Array.from({ length: 8 }, (_, i) =>
        card('zb-draw' + i, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    const r1 = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'zhangliao_shan_zhengbing', cardIds: ['zb-s'] } as any)
    check('整兵：可重铸【杀】', !(r1 && 'error' in r1), r1)
    check('整兵：重铸【杀】手牌上限+2', zl.zhengbinHandLimit === 2, zl.zhengbinHandLimit)
    check('整兵：重铸后摸一张牌', zl.hand.length === 3, zl.hand.map((c) => c.id))
    check('整兵：记录【杀】选项', (zl.zhengbinOptions ?? []).includes('sha'), zl.zhengbinOptions)

    const r2 = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'zhangliao_shan_zhengbing', cardIds: ['zb-d'] } as any)
    check('整兵：重铸【闪】摸两张牌',
        !(r2 && 'error' in r2) && zl.hand.length === 4, zl.hand.map((c) => c.id))
    check('整兵：记录【闪】选项', (zl.zhengbinOptions ?? []).includes('dodge'), zl.zhengbinOptions)

    zl.hp = 3
    const r3 = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'zhangliao_shan_zhengbing', cardIds: ['zb-p'] } as any)
    check('整兵：重铸【桃】立即视为使用【桃】回复体力',
        !(r3 && 'error' in r3) && zl.hp === 4, zl.hp)
    check('整兵：不再拖到回合结束的额外出牌阶段', zl.zhengbinExtraPhase === undefined, zl.zhengbinExtraPhase)
    check('整兵：触发所有选项后变更魏势力',
        (zl.kingdomOverride as string | undefined) === 'wei', zl.kingdomOverride)
    check('整兵：本阶段发动三次', zl.zhengbinCount === 3, zl.zhengbinCount)

    const s2 = build(['zhangliao_shan', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 712)
    const zl2 = s2.generals[3]
    s2.pendingResponseQueue = []
    triggerKingdomChoose(s2)
    const choose2 = findPending(s2, 'setup_kingdom')
    if (choose2) handleRespond(s2, HUMAN_PLAYER_ID, { action: 'qun' } as any)
    check('开局：可选群势力', zl2.kingdomOverride === 'qun', zl2.kingdomOverride)
}

console.log('[闪张辽：突围]')
{
    const s = build(['zhangliao_shan', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 711)
    const zl = s.generals[3]
    const zj = s.generals[2]
    s.pendingResponseQueue = []
    s.turnSerial = 1
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    zl.kingdomOverride = 'wei'
    zl.hand = [card('tw-my', BasicCardName.DODGE, CardSuit.HEART, 4)]
    for (const g of s.generals) if (g !== zl) g.hand = []
    zj.hand = [card('tw-zj', BasicCardName.PEACH, CardSuit.HEART, 3)]

    s.turnPhase = TurnPhase.ACTION
    const usedTuwei = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhangliao_shan_tuwei' } as any)
    check('突围：出牌阶段可主动发动', !(usedTuwei && 'error' in usedTuwei), usedTuwei)
    const pick = findPending(s, 'zhangliao_shan_tuwei_pick')
    check('突围：询问攻击范围内的角色', pick?.type === ResponseType.SKILL_CHOOSE_TARGET, queue(s))
    if (pick) {
        const cands = pendingCtx(pick).candidateIndices as number[]
        check('突围：候选仅含攻击范围内有牌的角色',
            cands.length === 1 && cands[0] === 2, cands)
        const res = handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [2] } as any)
        check('突围：获得目标一张牌',
            !(res && 'error' in res) && zj.hand.length === 0 && zl.hand.length === 2,
            `${zj.hand.length}/${zl.hand.length}`)
        check('突围：记录目标（未受伤要还牌）', (zl.tuweiDebt ?? []).includes(2), zl.tuweiDebt)
        check('突围：下一张牌无次数限制（单牌免次数标记）', zl.tuweiFreeNextCardTurn === s.turnSerial, zl.tuweiFreeNextCardTurn)

        const again = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhangliao_shan_tuwei' } as any)
        check('突围：同一角色本阶段不能重复拿牌', !!again && 'error' in again, again)

        s.turnPhase = TurnPhase.TURN_END
        finishTurn(s)
        check('突围：未受伤的目标回合结束时获得一张牌',
            zj.hand.length === 1 && zl.hand.length === 1,
            `${zj.hand.length}/${zl.hand.length}`)
        check('突围：返还后清空记录', zl.tuweiDebt === undefined || zl.tuweiDebt.length === 0, zl.tuweiDebt)
    }

    // 造成伤害后视为未发动过：可以对该角色再拿一次
    const s3 = build(['zhangliao_shan', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 713)
    const zl3 = s3.generals[3]
    const zj3 = s3.generals[2]
    s3.pendingResponseQueue = []
    s3.turnSerial = 2
    s3.activeGeneralIndex = 3
    s3.turnPhase = TurnPhase.ACTION
    zl3.kingdomOverride = 'wei'
    zl3.hand = []
    for (const g of s3.generals) if (g !== zl3) g.hand = []
    zj3.hand = [
        card('tw3-a', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('tw3-b', BasicCardName.DODGE, CardSuit.HEART, 4),
    ]
    handleUseSkill(s3, HUMAN_PLAYER_ID, { skillId: 'zhangliao_shan_tuwei' } as any)
    handleRespond(s3, HUMAN_PLAYER_ID, { targetIndices: [2] } as any)
    check('突围：第一次拿到一张牌', zl3.hand.length === 1 && zj3.hand.length === 1,
        `${zl3.hand.length}/${zj3.hand.length}`)
    dealDamage(s3, zl3, zj3, 1)
    check('突围：造成伤害后解除该角色的限制', !(zl3.tuweiUsed ?? []).includes(2), zl3.tuweiUsed)
    const again3 = handleUseSkill(s3, HUMAN_PLAYER_ID, { skillId: 'zhangliao_shan_tuwei' } as any)
    check('突围：可以再对该角色发动一次', !(again3 && 'error' in again3), again3)
}
{
    // 下一张非杀基本牌（酒）也豁免阶段额度；用掉后标记清除，第二口酒不再豁免
    const s = build(['zhangliao_shan', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 714)
    const zl = s.generals[3]
    const zj = s.generals[2]
    s.pendingResponseQueue = []
    s.turnSerial = 3
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    zl.kingdomOverride = 'wei'
    zl.hand = [
        card('tw-w1', BasicCardName.WINE, CardSuit.SPADE, 3),
        card('tw-w2', BasicCardName.WINE, CardSuit.CLUB, 4),
    ]
    for (const g of s.generals) if (g !== zl) g.hand = []
    zj.hand = [card('tw-zj', BasicCardName.PEACH, CardSuit.HEART, 3)]
    // 模拟本阶段已经喝过一口酒：正常口径第二口被「每阶段限一次」拦住
    zl.wineUsedPhaseKey = currentPhaseKey(s)
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhangliao_shan_tuwei' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [2] } as any)
    check('突围：免次数标记已挂上', zl.tuweiFreeNextCardTurn === s.turnSerial, zl.tuweiFreeNextCardTurn)
    const wineInfo = cardUseInfo(s, HUMAN_PLAYER_ID, 'tw-w1')
    check('突围：下一张【酒】无视本阶段额度', wineInfo.usable, wineInfo)
    const first = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'tw-w1', targetIndices: [] } as any)
    check('突围：这口酒可以用出', !(first && 'error' in first), first)
    check('突围：下一张牌结算后标记清除', zl.tuweiFreeNextCardTurn === undefined, zl.tuweiFreeNextCardTurn)
    const second = cardUseInfo(s, HUMAN_PLAYER_ID, 'tw-w2')
    check('突围：标记消耗后第二口酒不再豁免', !second.usable, second)
}
{
    // 出杀次数已用完时，下一张【杀】仍被免次数标记放行
    const s = build(['zhangliao_shan', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 715)
    const zl = s.generals[3]
    const zj = s.generals[2]
    s.pendingResponseQueue = []
    s.turnSerial = 4
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    zl.kingdomOverride = 'wei'
    zl.hand = [card('tw-s1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    for (const g of s.generals) if (g !== zl) g.hand = []
    zj.hand = [card('tw-zj2', BasicCardName.PEACH, CardSuit.HEART, 3)]
    s.attackUsedThisTurn = 1 // 基础出杀额度 1，本回合杀已用完
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhangliao_shan_tuwei' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [2] } as any)
    const slashInfo = cardUseInfo(s, HUMAN_PLAYER_ID, 'tw-s1')
    check('突围：下一张【杀】无视出杀次数', slashInfo.usable, slashInfo)
}

console.log('[疠火：目标上限 / 转化口径 / AI 报价]')
{
    const s = build(['caocao', 'guojia'], ['chengpu', 'sunquan'], 1900)
    const cp = s.generals[0]
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 71
    s.pendingResponseQueue = []
    for (const g of s.generals) g.hand = []

    const fire = card('lh-fire', BasicCardName.FIRE_SLASH, CardSuit.HEART, 9,
        CardCategory.BASIC, { nature: 'fire' })
    const plain = card('lh-plain', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    check('疠火：基础版用火【杀】时可多选一个目标', slashMaxTargets(s, cp, fire) === 2,
        slashMaxTargets(s, cp, fire))
    check('疠火：基础版用普通【杀】时不加目标', slashMaxTargets(s, cp, plain) === 1,
        slashMaxTargets(s, cp, plain))

    // 转化口径：基础版只收普通【杀】，火【杀】再转化必须被拒
    cp.hand = [fire, plain]
    const rejectFire = handleUseCard(s, AI_PLAYER_ID,
        { cardId: 'lh-fire', targetIndices: [3], extra: { lihuo: true } } as any)
    check('疠火：基础版不能把火【杀】再转成火【杀】',
        !!(rejectFire && 'error' in rejectFire), JSON.stringify(rejectFire))

    // 转化成功：普通【杀】变火【杀】，并在结算末尾挂上反噬询问
    const foe = s.generals[3]
    const used = handleUseCard(s, AI_PLAYER_ID,
        { cardId: 'lh-plain', targetIndices: [3], extra: { lihuo: true } } as any)
    check('疠火：基础版把普通【杀】改为火【杀】', !(used && 'error' in used), JSON.stringify(used))
    check('疠火：转化期间置位火杀标记', cp.lihuoFirePhase === true, cp.lihuoFirePhase)
    check('疠火：结算末尾挂上反噬询问',
        s.pendingResponseQueue.some((p: any) => p.context?.skillId === 'chengpu_lihuo_cost'), queue(s))
    void foe

    // 界版：殷鉴（2026-12 调整，疠火已移除）——一次 ≥2 张不因使用进弃牌堆才询问，发动后摸一张
    const js = build(['caocao', 'guojia'], ['chengpu_jie', 'sunquan'], 1901)
    const jcp = js.generals[0]
    js.activeGeneralIndex = 0
    js.activePlayerFaction = Faction.COOL
    js.turnPhase = TurnPhase.ACTION
    js.turnSerial = 72
    js.pendingResponseQueue = []
    for (const g of js.generals) g.hand = []
    js.deck = Array.from({ length: 6 }, (_, i) => card('yj-d' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    jcp.hand = []

    // 单张弃置不该触发
    discardCardsOf(js, jcp, [card('yj-single', BasicCardName.DODGE, CardSuit.CLUB, 6)])
    check('殷鉴：单张弃牌不询问',
        !js.pendingResponseQueue.some((p: any) => p.context?.skillId === 'chengpu_jie_yinjian'), queue(js))

    // 一次两张：走 discardCardsOf 统一出口
    discardCardsOf(js, jcp, [
        card('yj-a', BasicCardName.DODGE, CardSuit.CLUB, 7),
        card('yj-b', BasicCardName.DODGE, CardSuit.SPADE, 8),
    ])
    const yjAsk = js.pendingResponseQueue.find((p: any) => p.context?.skillId === 'chengpu_jie_yinjian')
    check('殷鉴：一次进入弃牌堆 ≥2 张时询问', !!yjAsk, queue(js))
    if (yjAsk) handleRespond(js, AI_PLAYER_ID, { action: 'accept' } as any)
    check('殷鉴：发动后摸一张牌', jcp.hand.length === 1, jcp.hand.map(c => c.id))

    // AI：基础程普也要报价疠火（此前只有界版有出价）
    const ai = build(['caocao', 'guojia'], ['chengpu', 'sunquan'], 1902)
    const aiCp = ai.generals[0]
    ai.activeGeneralIndex = 0
    ai.activePlayerFaction = Faction.COOL
    ai.turnPhase = TurnPhase.ACTION
    ai.turnSerial = 73
    ai.pendingResponseQueue = []
    for (const g of ai.generals) g.hand = []
    aiCp.hand = [card('lh-ai', BasicCardName.ATTACK, CardSuit.SPADE, 5)]
    ai.generals[3].equip.armor = card('lh-vine', EquipmentCardName.VINE, CardSuit.CLUB, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
    aiAct(ai, AI_PLAYER_ID)
    const trace = takePlayTrace()
    check('疠火：AI 为基础程普报价疠火', !!trace?.candidates.some((c) => c.key === 'lihuo'),
        trace?.candidates.map((c) => c.key))
}


{
    // 基神速：①跳过判定+摸牌、②弃装备跳过出牌阶段，各自推出选杀目标；两张都记 phase 供结算区分
    const s = build(['xiahouyuan', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 401)
    const xy = s.generals[3]
    runTurnStart(s)
    const ask1 = findPending(s, 'xiahouyuan_shensu_1')
    check('基神速①在准备阶段询问', !!ask1, queue(s))
    if (ask1) {
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        const t1 = s.pendingResponseQueue.find(p => p.type === ResponseType.SKILL_SHENSU_TARGET)
        check('基神速①推出选杀目标并记 phase=1',
            !!t1 && pendingCtx(t1).xiahouyuan_shensu_phase === 1,
            t1 ? JSON.stringify(pendingCtx(t1)) : queue(s))
        check('基神速①确认后跳过判定和摸牌、停在出牌阶段',
            s.turnPhase === TurnPhase.ACTION, String(s.turnPhase))

        const bad = handleRespond(s, HUMAN_PLAYER_ID, {} as any) as any
        check('基神速①不选目标被拒且询问不消失',
            bad?.error === '请选择一个目标'
            && s.pendingResponseQueue.some(p => p.type === ResponseType.SKILL_SHENSU_TARGET),
            bad?.error ?? queue(s))

        handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
        const dodge = s.pendingResponseQueue.find(p => p.type === ResponseType.DODGE)
        check('基神速①选目标后进入【杀】响应且攻方是夏侯渊',
            !!dodge && pendingCtx(dodge).attackerGeneralIndex === s.generals.indexOf(xy),
            dodge ? JSON.stringify(pendingCtx(dodge)) : queue(s))
    }

    const s2 = build(['xiahouyuan', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 402)
    const xy2 = s2.generals[3]
    xy2.equip[EquipSlot.WEAPON] = card('xy2-wp', EquipmentCardName.KYLIN_BOW, CardSuit.SPADE, 5,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON })
    beginActionPhase(s2, xy2)
    const ask2 = findPending(s2, 'xiahouyuan_shensu_2')
    check('基神速②在出牌阶段询问', !!ask2, queue(s2))
    if (ask2) {
        handleRespond(s2, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        const equipAsk = s2.pendingResponseQueue.find(p => p.type === ResponseType.SKILL_SHENSU_EQUIP)
        check('基神速②先要求弃一张装备', !!equipAsk, queue(s2))
        handleRespond(s2, HUMAN_PLAYER_ID, { action: 'weapon' } as any)
        const t2 = s2.pendingResponseQueue.find(p => p.type === ResponseType.SKILL_SHENSU_TARGET)
        check('基神速②选目标询问记 phase=2',
            !!t2 && pendingCtx(t2).xiahouyuan_shensu_phase === 2,
            t2 ? JSON.stringify(pendingCtx(t2)) : queue(s2))
        check('基神速②弃掉装备并跳过出牌阶段',
            xy2.equip[EquipSlot.WEAPON] == null && s2.turnPhase === TurnPhase.DISCARD,
            `equip=${xy2.equip[EquipSlot.WEAPON]?.id} phase=${s2.turnPhase}`)
    }
}

finishChecks('检查')
