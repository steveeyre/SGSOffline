/**
 * 新武将检查：夏侯徽（宜室 / 识度 / 追德）、SP郭淮（精策）、韩馥（节应 / 危迫）。
 */
import {
    BasicCardName, CardCategory, CardSuit, ResponseType, TrickCardName, TrickType, TurnPhase, Faction,
} from 'sgsoffline-shared'
import { dealDamage, handleRespond, handleUseCard, handleUseSkill } from '../../src/engine/game-actions'
import { HUMAN_PLAYER_ID, AI_PLAYER_ID } from '../../src/engine/local-match'
import { respondChooseTarget } from '../../src/engine/ai-respond-branches'
import { buildMatch as build, card, check, finishChecks, queue } from '../harness'
import { pendingCtx } from '../../src/engine/pending-context'
import { getHandLimit } from '../../src/engine/game-state'
import { slashMaxTargets } from '../../src/engine/game-actions/card-play'
import { runDeathRecordedHooks, runDeathSelfAskHooks } from '../../src/engine/game-actions/dying-hooks'
import { askChooseTarget } from '../../src/engine/game-actions/damage'
import { runCardUsedHooks, runSlashSettledHooks } from '../../src/engine/game-actions/card-used-hooks'
import { maybeHanfuJieyingEndPhase, maybeHanfuWeipoOnTargets, handleNewGeneralsTurnStart } from '../../src/engine/game-actions/xiahouhui-guohuai-hanfu-skills'
import { finishTurn } from '../../src/engine/turn-finish'

function stateWith(ids: string[], seed: number): any {
    const s: any = build([ids[0], 'huatuo', 'sunquan'], [ids[1], ids[2], 'caocao'], seed)
    s.pendingResponseQueue = []
    s.turnSerial = 900 + seed
    s.actionPhaseSerial = 0
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.deck = Array.from({ length: 60 }, (_, i) => card(`xh-${seed}-${i}`, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    return s
}
const findPending = (s: any, skillId: string, type?: ResponseType) =>
    s.pendingResponseQueue.find((p: any) => pendingCtx(p).skillId === skillId && (!type || p.type === type))

console.log('[夏侯徽·宜室]')
{
    const s: any = stateWith(['xiahouhui', 'machao', 'zhangfei'], 1401)
    const me = s.generals[3]
    me.hand = [
        card('ys-a', BasicCardName.PEACH, CardSuit.HEART, 6),
        card('ys-b', BasicCardName.PEACH, CardSuit.HEART, 7),
        card('ys-c', BasicCardName.PEACH, CardSuit.HEART, 5),
    ]
    const baseLimit = getHandLimit(me, s.generals)
    s.deck = [
        card('ys-d1', BasicCardName.ATTACK, CardSuit.SPADE, 1),
        card('ys-d2', BasicCardName.ATTACK, CardSuit.CLUB, 2),
        card('ys-d3', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('ys-d4', BasicCardName.DODGE, CardSuit.DIAMOND, 4),
        ...s.deck,
    ]
    const r0: any = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'xiahouhui_yishi' } as any)
    check('宜室：主动技能弹出选牌询问', !(r0 && 'error' in r0) && !!findPending(s, 'xiahouhui_yishi', ResponseType.SKILL_PICK_CARD), JSON.stringify(r0) + ' ' + queue(s))
    const bad: any = handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['ys-a'] } as any)
    check('宜室：点数之和不为13会被拒绝', !!bad && 'error' in bad && me.hand.length === 3, JSON.stringify(bad))
    const r1: any = handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['ys-a', 'ys-b'] } as any)
    check('宜室：弃置点数之和为13的牌并摸两倍数量', !(r1 && 'error' in r1) && me.hand.length === 5
        && me.hand.some((c: any) => c.id === 'ys-d1') && !me.hand.some((c: any) => c.id === 'ys-a'), JSON.stringify(r1) + ` hand=${me.hand.map((c: any) => c.id)}`)
    const drawnBlack = me.hand.filter((c: any) => c.id === 'ys-d1' || c.id === 'ys-d2')
    check('宜室：黑色牌标记本回合无距离和次数限制', drawnBlack.length === 2 && drawnBlack.every((c: any) => c.xiahouhuiYishiFreeTurn === s.turnSerial),
        JSON.stringify(drawnBlack.map((c: any) => c.xiahouhuiYishiFreeTurn)))
    check('宜室：红色牌本回合不计入手牌上限', getHandLimit(me, s.generals) === baseLimit + 2,
        `${baseLimit}->${getHandLimit(me, s.generals)}`)
    const r2: any = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'xiahouhui_yishi' } as any)
    check('宜室：出牌阶段限一次', !!r2 && 'error' in r2, JSON.stringify(r2))
}

console.log('[夏侯徽·识度]')
{
    const s: any = stateWith(['xiahouhui', 'machao', 'zhangfei'], 1402)
    const me = s.generals[3]
    const foe = s.generals[0]
    me.hp = 2
    me.maxHp = 3
    me.hand = [
        card('sd-a', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('sd-b', BasicCardName.PEACH, CardSuit.HEART, 4),
    ]
    s.deck = [card('sd-judge', BasicCardName.ATTACK, CardSuit.SPADE, 7), ...s.deck]
    dealDamage(s, foe, me, 1)
    const ask = findPending(s, 'xiahouhui_shidu', ResponseType.SKILL_ACTIVATE_CONFIRM)
    check('识度：受到伤害后询问是否判定', !!ask && ask.targetGeneralIndex === 3, queue(s))
    const rc: any = handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('识度：确认后进行一次判定并询问弃牌', !(rc && 'error' in rc) && !!findPending(s, 'xiahouhui_shidu', ResponseType.SKILL_PICK_CARD), JSON.stringify(rc) + ' ' + queue(s))
    const pick = findPending(s, 'xiahouhui_shidu', ResponseType.SKILL_PICK_CARD)
    check('识度：判定结果点数作为弃牌目标', pick && pendingCtx(pick).xiahouhui_shidu_value === 7, JSON.stringify(pick && pendingCtx(pick)))
    const rp: any = handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['sd-a', 'sd-b'] } as any)
    check('识度：弃置点数之和相同的牌并回复1点体力', !(rp && 'error' in rp) && me.hp === 2 && me.hand.length === 0,
        JSON.stringify(rp) + ` hp=${me.hp} hand=${me.hand.length}`)
}

console.log('[夏侯徽·追德]')
{
    const s: any = stateWith(['xiahouhui', 'machao', 'zhangfei'], 1403)
    const me = s.generals[3]
    me.alive = false
    const other = s.generals[1]
    s.deck = [
        card('zd-1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('zd-2', BasicCardName.ATTACK, CardSuit.CLUB, 8),
        card('zd-3', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('zd-4', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('zd-5', BasicCardName.PEACH, CardSuit.DIAMOND, 4),
        card('zd-6', BasicCardName.WINE, CardSuit.SPADE, 9),
        card('zd-7', BasicCardName.DODGE, CardSuit.DIAMOND, 10),
        ...s.deck,
    ]
    runDeathSelfAskHooks({ state: s, dead: me, killer: null, askChooseTarget, askSkill: () => {}, duanchangSkillOptions: () => [] } as any)
    const ask = findPending(s, 'xiahouhui_zhuide', ResponseType.SKILL_CHOOSE_TARGET)
    check('追德：死亡时询问选择一名其他角色', !!ask, queue(s))
    const r: any = handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [1] } as any)
    const drew = other.hand.filter((c: any) => c.id.startsWith('zd-'))
    check('追德：目标摸四张不同牌名的基本牌', !(r && 'error' in r) && drew.length === 4
        && new Set(drew.map((c: any) => c.name)).size === 4, JSON.stringify(r) + ` drew=${drew.map((c: any) => c.name)}`)
    check('追德：未摸到非基本牌', !other.hand.some((c: any) => c.id === 'zd-7'), other.hand.map((c: any) => c.id).join(','))

    // 追德 AI：若死者是 AI，选目标必须优先己方手牌最少的队友而不是座次靠前的敌人
    const za = build(['huatuo', 'sunquan', 'machao'], ['xiahouhui', 'zhangfei', 'zhenji'], 14031)
    za.generals[0].alive = false
    za.generals[1].hand = [card('zd-a1', BasicCardName.ATTACK, CardSuit.SPADE, 3), card('zd-a2', BasicCardName.DODGE, CardSuit.HEART, 4)] as any
    za.generals[2].hand = [] as any
    za.generals[3].hand = [] as any
    const zaPayload: any = {}
    respondChooseTarget(za, AI_PLAYER_ID, {
        skillId: 'xiahouhui_zhuide', candidateIndices: [1, 2, 3, 4, 5],
    } as any, 0, zaPayload)
    check('追德 AI：优先手牌最少的队友而非座次靠前的敌人', zaPayload.targetIndex === 2, JSON.stringify(zaPayload))
}

console.log('[SP郭淮·精策]')
{
    const s: any = stateWith(['guohuai_sp', 'machao', 'zhangfei'], 1404)
    const me = s.generals[3]
    me.hp = 4
    me.cardsUsedThisTurn = 4
    me.guohuaiSpUsedSuits = ['spade']
    const handBefore = me.hand.length
    const r: any = finishTurn(s)
    const ask = findPending(s, 'guohuai_sp_jingce', ResponseType.SKILL_ACTIVATE_CONFIRM)
    check('精策：结束阶段满足牌数条件时询问', !(r && 'error' in r) && !!ask, JSON.stringify(r) + ' ' + queue(s))
    const resp: any = handleRespond(s, HUMAN_PLAYER_ID, { action: 'draw' } as any)
    check('精策：选择执行摸牌阶段摸两张牌', !(resp && 'error' in resp) && me.hand.length === handBefore + 2,
        JSON.stringify(resp) + ` ${handBefore}->${me.hand.length}`)
}
{
    const s: any = stateWith(['guohuai_sp', 'machao', 'zhangfei'], 1405)
    const me = s.generals[3]
    me.hp = 4
    me.cardsUsedThisTurn = 4
    me.guohuaiSpUsedSuits = ['spade', 'heart', 'club', 'diamond']
    const handBefore = me.hand.length
    finishTurn(s)
    const ask = findPending(s, 'guohuai_sp_jingce', ResponseType.SKILL_ACTIVATE_CONFIRM)
    check('精策：花色数也满足时两个阶段均执行', !!ask && pendingCtx(ask).guohuai_sp_jingce_both === true, JSON.stringify(ask && pendingCtx(ask)))
    const resp: any = handleRespond(s, HUMAN_PLAYER_ID, { action: 'both' } as any)
    check('精策：两个阶段均执行时先摸两张并进入额外出牌阶段', !(resp && 'error' in resp) && me.hand.length === handBefore + 2 && s.turnPhase === TurnPhase.ACTION,
        JSON.stringify(resp) + ` hand=${me.hand.length} phase=${s.turnPhase}`)
}

console.log('[韩馥·节应]')
{
    const s: any = stateWith(['hanfu', 'machao', 'zhangfei'], 1406)
    const me = s.generals[3]
    const target = s.generals[0]
    const started = maybeHanfuJieyingEndPhase(s, me)
    const ask = findPending(s, 'hanfu_jieying', ResponseType.SKILL_ACTIVATE_CONFIRM)
    check('节应：结束阶段询问是否发动', started && !!ask, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    const choose = findPending(s, 'hanfu_jieying', ResponseType.SKILL_CHOOSE_TARGET)
    check('节应：确认后选择一名其他角色', !!choose && (pendingCtx(choose).candidateIndices as number[]).includes(0), queue(s))
    const rt: any = handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [0] } as any)
    check('节应：目标获得下回合状态', !(rt && 'error' in rt) && target.hanfuJieyingPending === true, JSON.stringify(rt))
    s.pendingResponseQueue = []
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnSerial += 10
    handleNewGeneralsTurnStart(s, target)
    check('节应：目标下回合开始激活', target.hanfuJieyingActiveTurn === s.turnSerial, `${target.hanfuJieyingActiveTurn}/${s.turnSerial}`)
    const slash = card('jy-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    check('节应：目标的【杀】可多指定一个目标', slashMaxTargets(s, target, slash) === 2, `max=${slashMaxTargets(s, target, slash)}`)
    dealDamage(s, target, s.generals[4], 1)
    check('节应：目标造成伤害后本回合不能再使用牌', target.hanfuJieyingNoUseTurn === s.turnSerial, `${target.hanfuJieyingNoUseTurn}/${s.turnSerial}`)
    target.hand = [card('jy-slash2', BasicCardName.ATTACK, CardSuit.SPADE, 8)]
    const use: any = handleUseCard(s, target.playerId, { cardId: 'jy-slash2', targetIndices: [4] } as any)
    check('节应：禁牌后使用牌被拒绝', !!use && 'error' in use, JSON.stringify(use))
}

console.log('[韩馥·节应·普通锦囊额外目标]')
{
    const s: any = stateWith(['hanfu', 'machao', 'zhangfei'], 1408)
    const target = s.generals[0]
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    target.hanfuJieyingActiveTurn = s.turnSerial
    const t3 = s.generals[3]
    const t4 = s.generals[4]
    t3.hand = [card('jy-t3', BasicCardName.PEACH, CardSuit.HEART, 2)]
    t4.hand = [card('jy-t4', BasicCardName.PEACH, CardSuit.HEART, 3)]
    target.hand = [card('jy-trick', TrickCardName.DISMANTLE, CardSuit.SPADE, 4, CardCategory.TRICK, { trickType: TrickType.INSTANT })]
    const r: any = handleUseCard(s, target.playerId, { cardId: 'jy-trick', targetIndices: [3, 4] } as any)
    const jyOk = !(r && 'error' in r) && (s.pendingResponseQueue.some((p: any) => pendingCtx(p).skillId === 'extra_target_use')
        || (t3.hand.length === 0 && t4.hand.length === 0))
    check('节应：普通锦囊可多指定一个目标并进入二次结算', jyOk,
        JSON.stringify(r) + ` q=${queue(s)} t3=${t3.hand.length} t4=${t4.hand.length}`)
}

console.log('[韩馥·危迫]')
{
    const s: any = stateWith(['hanfu', 'machao', 'zhangfei'], 1407)
    const hf = s.generals[3]
    const foe = s.generals[2]
    s.activeGeneralIndex = 2
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    hf.hp = 3
    hf.maxHp = 4
    hf.hand = [card('wp-h1', BasicCardName.PEACH, CardSuit.HEART, 2)]
    foe.hand = [card('wp-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    const slash = foe.hand[0]
    const r: any = handleUseCard(s, foe.playerId, { cardId: 'wp-slash', targetIndices: [3] } as any)
    check('危迫：其他角色使用【杀】指定你为目标后摸至体力上限', !(r && 'error' in r) && hf.hand.length === 4,
        JSON.stringify(r) + ` hand=${hf.hand.length}`)
    check('危迫：记录此牌结算前的手牌数', (hf.hanfuWeipoRecords ?? []).some((x: any) => x.cardId === slash.id && x.handCount === 4),
        JSON.stringify(hf.hanfuWeipoRecords))
    s.pendingResponseQueue = []
    // 模拟此牌结算完毕时手牌数减少
    hf.hand.splice(0, 1)
    runSlashSettledHooks(s, slash)
    const pick = findPending(s, 'hanfu_weipo', ResponseType.SKILL_PICK_CARD)
    check('危迫：结算完毕手牌减少时询问交出一张手牌', !!pick && hf.hanfuWeipoDisabled === true, queue(s))
    const giveId = hf.hand[0].id
    const rg: any = handleRespond(s, HUMAN_PLAYER_ID, { cardIds: [giveId] } as any)
    check('危迫：交给使用者一张手牌', !(rg && 'error' in rg) && foe.hand.some((c: any) => c.id === giveId) && hf.hand.length === 2,
        JSON.stringify(rg) + ` hf=${hf.hand.length} foe=${foe.hand.map((c: any) => c.id)}`)
    const before = hf.hand.length
    maybeHanfuWeipoOnTargets(s, foe, card('wp-trick', TrickCardName.DISMANTLE, CardSuit.SPADE, 3), [hf])
    check('危迫：失效期间不再摸至体力上限', hf.hand.length === before, `${before}->${hf.hand.length}`)
}

finishChecks('夏侯徽/SP郭淮/韩馥技能检查')