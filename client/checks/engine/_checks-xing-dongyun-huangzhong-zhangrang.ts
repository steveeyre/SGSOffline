/**
 * 新武将检查：星董允（弼士 / 正听）、星黄忠（势敌 / 义释 / 骑射）、谋张让（赂存 / 蜕生）。
 */
import { BasicCardName, CardCategory, CardSuit, Faction, ResponseType, TrickCardName, TurnPhase } from 'sgsoffline-shared'
import { dealDamage, handleRespond, handleUseSkill, takeRejectedActions } from '../../src/engine/game-actions'
import { getAttackRange, getHandLimit } from '../../src/engine/game-state'
import { getGeneralById } from '../../src/engine/generals'
import { HUMAN_PLAYER_ID, AI_PLAYER_ID } from '../../src/engine/local-match'
import { aiRespond } from '../../src/engine/local-ai'
import { buildMatch as build, card, check, finishChecks, queue } from '../harness'
import { pendingCtx } from '../../src/engine/pending-context'
import { maybeDongyunXingBishiTurnEnd } from '../../src/engine/game-actions/xing-dongyun-huangzhong-zhangrang-skills'
import { maybeZhangrangMouTuishengPrepare } from '../../src/engine/game-actions/xing-dongyun-huangzhong-zhangrang-skills'

function stateWith(ids: string[], seed: number): any {
    const s: any = build([ids[0], 'huatuo', 'sunquan'], [ids[1], ids[2], 'caocao'], seed)
    s.pendingResponseQueue = []
    s.turnSerial = 900 + seed
    s.actionPhaseSerial = 0
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.deck = Array.from({ length: 40 }, (_, i) => card(`xd-${seed}-${i}`, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    return s
}
const findPending = (s: any, skillId: string, type?: ResponseType) =>
    s.pendingResponseQueue.find((p: any) => pendingCtx(p).skillId === skillId && (!type || p.type === type))

console.log('[星黄忠·势敌/骑射]')
{
    const s: any = stateWith(['huangzhong_xing', 'machao', 'zhangfei'], 1701)
    const me = s.generals[3]
    for (const g of s.generals) g.huangzhongXingOwnTurn = false
    const base = getAttackRange(me, s.generals[0], s.generals).distance
    me.huangzhongXingOwnTurn = true
    const r1 = getAttackRange(me, s.generals[0], s.generals)
    s.generals[0].huangzhongXingOwnTurn = false
    const r2 = getAttackRange(s.generals[0], me, s.generals)
    check('势敌：回合内距离-1、回合外对方向其距离+1',
        r1.distance === base - 1 && r2.distance >= 1
        && !!getGeneralById('huangzhong_xing')?.skills.some(s => s.id === 'huangzhong_xing_shidi'),
        `base=${base} in=${r1.distance} out=${r2.distance}`)
    s.generals[0].equip.weapon = card('eq-w', TrickCardName.DISMANTLE, CardSuit.SPADE, 1) as any
    s.generals[0].equip.armor = card('eq-a', TrickCardName.DISMANTLE, CardSuit.SPADE, 1) as any
    s.generals[0].equip.weapon.category = CardCategory.EQUIPMENT
    s.generals[0].equip.armor.category = CardCategory.EQUIPMENT
    me.equip.weapon = card('eq-w2', TrickCardName.DISMANTLE, CardSuit.SPADE, 1) as any
    me.equip.armor = card('eq-a2', TrickCardName.DISMANTLE, CardSuit.SPADE, 1) as any
    me.equip.weapon.category = CardCategory.EQUIPMENT
    me.equip.armor.category = CardCategory.EQUIPMENT
    const hlBase = getHandLimit(me, s.generals)
    check('骑射②：手牌上限与攻击范围+X（装备区牌数）', hlBase === 4 + 2 && getAttackRange(me, s.generals[0], s.generals).range >= 2, `hl=${hlBase} range=${getAttackRange(me, s.generals[0], s.generals).range}`)
    me.hand = [card('eq-hand', TrickCardName.DISMANTLE, CardSuit.SPADE, 2) as any]
    me.hand[0].category = CardCategory.EQUIPMENT
    const r0: any = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'huangzhong_xing_qishe' } as any)
    const pick = findPending(s, 'huangzhong_xing_qishe_pick', ResponseType.SKILL_PICK_CARD)
    check('骑射①：弹出将装备牌当【酒】使用的选牌询问', !(r0 && 'error' in r0) && !!pick, JSON.stringify(r0) + queue(s))
}
console.log('[星黄忠·义释]')
{
    const s: any = stateWith(['huangzhong_xing', 'machao', 'zhangfei'], 1702)
    const me = s.generals[3]
    const target = s.generals[0]
    target.equip.weapon = card('eq-t', TrickCardName.DISMANTLE, CardSuit.SPADE, 1) as any
    target.equip.weapon.category = CardCategory.EQUIPMENT
    dealDamage(s, me, target, 2)
    const ask = findPending(s, 'huangzhong_xing_yishi', ResponseType.SKILL_ACTIVATE_CONFIRM)
    check('义释：对有装备角色造成伤害时询问是否减伤并获得装备', !!ask, queue(s))
    const rr: any = handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    const pick = findPending(s, 'huangzhong_xing_yishi_pick', ResponseType.SKILL_PICK_CARD)
    check('义释：确认后弹出获得其装备区牌询问', !(rr && 'error' in rr) && !!pick && target.hp >= 2, JSON.stringify(rr) + queue(s))
}
console.log('[星黄忠·义释：选牌询问插队首 + 目标离场静默撤下]')
{
    // 4914 两臂 39 次「目标无效」：确认后 askPickCard 被 push 到队尾，轮到它时目标已离场/装备已空，
    // handler 报错且不 shift → AI 放弃也被拒 → finishRespond 强制跳过
    const s: any = stateWith(['huangzhong_xing', 'machao', 'zhangfei'], 1708)
    const me = s.generals[3]
    const target = s.generals[0]
    target.hp = 3
    target.equip.weapon = card('eq-y', TrickCardName.DISMANTLE, CardSuit.SPADE, 1) as any
    target.equip.weapon.category = CardCategory.EQUIPMENT
    // 队里已有其它响应（模拟伤害结算期间入队的询问）
    s.pendingResponseQueue.push({ type: ResponseType.DODGE, targetGeneralIndex: 0, context: {} })
    dealDamage(s, me, target, 2)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    const pick2 = findPending(s, 'huangzhong_xing_yishi_pick', ResponseType.SKILL_PICK_CARD)
    check('义释：确认后的选牌询问插队首（排在已入队的其它响应之前）',
        !!pick2 && s.pendingResponseQueue[0] === pick2 && target.hp === 2,
        `head=${queue(s)[0]} queue=${queue(s)} hp=${target.hp}`)
    // 目标已离场：静默撤下询问（不报「目标无效」），其余队列不受影响
    target.alive = false
    const rDead: any = handleRespond(s, HUMAN_PLAYER_ID, {} as any)
    const pickAfter = findPending(s, 'huangzhong_xing_yishi_pick', ResponseType.SKILL_PICK_CARD)
    check('义释：目标离场后选牌询问静默撤下（不返回「目标无效」）',
        !(rDead && 'error' in rDead) && !pickAfter && s.pendingResponseQueue.length === 1,
        `res=${JSON.stringify(rDead)} queue=${queue(s)}`)
}
console.log('[星黄忠·势敌②：AI 候选与引擎同一份判定]')
{
    const s: any = build(['machao', 'zhangfei', 'sunquan'], ['huangzhong_xing', 'caocao', 'liubei'], 1709)
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    for (const g of s.generals) g.huangzhongXingOwnTurn = false
    const star = s.generals[0]
    star.hp = 3
    star.hand = [card('sd-dodge', BasicCardName.DODGE, CardSuit.DIAMOND, 6)]
    const attackCard = card('sd-slash', BasicCardName.ATTACK, CardSuit.HEART, 8)
    s.pendingResponseQueue.push({
        type: ResponseType.DODGE, targetGeneralIndex: 0,
        context: { attackerGeneralIndex: 3, dodgesReceived: 0, requiredDodges: 1, attackCard },
    })
    takeRejectedActions()
    aiRespond(s, AI_PLAYER_ID)
    const rej = takeRejectedActions()
    check('势敌②：回合外被红【杀】攻击时 AI 不报价出【闪】（不被引擎拒绝，也不把放弃一并拒掉）',
        rej.length === 0 && star.hand.some((c: any) => c.id === 'sd-dodge') && s.pendingResponseQueue.length === 0,
        `rej=${JSON.stringify(rej)} hand=${star.hand.map((c: any) => c.id)} queue=${queue(s)}`)
}
console.log('[星董允·正听/弼士]')
{
    const s: any = stateWith(['dongyun_xing', 'machao', 'zhangfei'], 1703)
    const me = s.generals[3]
    me.hand = [card('zt-h', BasicCardName.PEACH, CardSuit.HEART, 1), card('zt-s', BasicCardName.PEACH, CardSuit.SPADE, 2)]
    const r0: any = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'dongyun_xing_zhengting' } as any)
    const choose = findPending(s, 'dongyun_xing_zhengting_target', ResponseType.SKILL_CHOOSE_TARGET)
    check('正听：发动后询问一名其他角色', !(r0 && 'error' in r0) && !!choose, JSON.stringify(r0) + queue(s))
    const r1: any = handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    const ask = findPending(s, 'dongyun_xing_zhengting', ResponseType.SKILL_ACTIVATE_CONFIRM)
    check('正听：选目标后弹出二选一', !(r1 && 'error' in r1) && !!ask, JSON.stringify(r1) + queue(s))
    const s2: any = stateWith(['dongyun_xing', 'machao', 'zhangfei'], 1705)
    const me2 = s2.generals[3]
    const ending = s2.generals[0]
    ending.hand = Array.from({ length: ending.hp - 1 }, (_, i) => card('bs-' + i, BasicCardName.PEACH, CardSuit.HEART, 2))
    me2.hand = [card('bs-give', BasicCardName.PEACH, CardSuit.HEART, 3)]
    const rb = maybeDongyunXingBishiTurnEnd(s2, ending)
    const bAsk = findPending(s2, 'dongyun_xing_bishi', ResponseType.SKILL_ACTIVATE_CONFIRM)
    check('弼士：回合结束时询问是否交给其牌', rb && !!bAsk, queue(s2))
    const rb2: any = handleRespond(s2, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    const bPick = findPending(s2, 'dongyun_xing_bishi_give', ResponseType.SKILL_PICK_CARD)
    check('弼士：确认后弹出选牌交给其', !(rb2 && 'error' in rb2) && !!bPick, JSON.stringify(rb2) + queue(s2))
    const rb3: any = handleRespond(s2, HUMAN_PLAYER_ID, { cardIds: ['bs-give'] } as any)
    // 交牌后队列已空：finishTurnTail 会立刻推进回合并消费 pending 标记进入额外出牌阶段，
    // 因此直接断言额外出牌阶段已启动（active=目标、仅有出牌阶段、首牌不可响应标记就绪），
    // 不再断言已被消费的中间态 dongyunXingBishiPendingExtra。
    check('弼士：交牌后手牌数等于体力值则进入额外出牌阶段',
        !(rb3 && 'error' in rb3) && ending.hand.length === ending.hp
        && s2.activeGeneralIndex === 0 && s2.turnPhase === TurnPhase.ACTION
        && ending.dongyunXingBishiExtraActive === true && ending.dongyunXingBishiExtraFirst === true,
        JSON.stringify(rb3) + ', hand=' + ending.hand.length + ', active=' + s2.activeGeneralIndex
        + ', turnPhase=' + s2.turnPhase + ', extraActive=' + ending.dongyunXingBishiExtraActive
        + ', extraFirst=' + ending.dongyunXingBishiExtraFirst)
}
console.log('[谋张让·赂存/蜕生]')
{
    const s: any = stateWith(['zhangrang_mou', 'machao', 'zhangfei'], 1704)
    const me = s.generals[3]
    const r0: any = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhangrang_mou_lucun' } as any)
    const ask = findPending(s, 'zhangrang_mou_lucun', ResponseType.SKILL_ACTIVATE_CONFIRM)
    check('赂存：发动后弹出视为使用牌的选项', !(r0 && 'error' in r0) && !!ask, JSON.stringify(r0) + queue(s))
    const r1: any = handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('赂存：可放弃', !(r1 && 'error' in r1), JSON.stringify(r1))
    const s2: any = stateWith(['zhangrang_mou', 'machao', 'zhangfei'], 1706)
    const r2: any = handleUseSkill(s2, HUMAN_PLAYER_ID, { skillId: 'zhangrang_mou_lucun' } as any)
    handleRespond(s2, HUMAN_PLAYER_ID, { action: 'attack' } as any)
    const tAsk = findPending(s2, 'zhangrang_mou_lucun_target', ResponseType.SKILL_CHOOSE_TARGET)
    check('赂存：选择视为使用的牌后询问目标', !(r2 && 'error' in r2) && !!tAsk, queue(s2))
    const s3: any = stateWith(['zhangrang_mou', 'machao', 'zhangfei'], 1707)
    const me3 = s3.generals[3]
    me3.hp = 2
    me3.hand = [card('ts-1', BasicCardName.PEACH, CardSuit.HEART, 1), card('ts-2', BasicCardName.PEACH, CardSuit.SPADE, 2)]
    const rt = maybeZhangrangMouTuishengPrepare(s3, me3)
    const tAsk2 = findPending(s3, 'zhangrang_mou_tuisheng', ResponseType.SKILL_ACTIVATE_CONFIRM)
    check('蜕生：准备阶段询问是否发动', rt && !!tAsk2, queue(s3))
    const rt2: any = handleRespond(s3, HUMAN_PLAYER_ID, { action: 'opt1' } as any)
    check('蜕生：选择一项并回复1点体力且所有手牌置为赂', !(rt2 && 'error' in rt2) && me3.hp === 3 && me3.hand.every((c: any) => c.zhangrangMouLucunTag === true), JSON.stringify(rt2) + ', hp=' + me3.hp)
}
finishChecks('星董允·星黄忠·谋张让')