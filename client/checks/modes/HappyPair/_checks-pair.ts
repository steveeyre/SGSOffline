import {
    BasicCardName,
    Card,
    CardCategory,
    CardSuit,
    EquipSlot,
    EquipmentCardName,
    Faction,
    GameMode,
    GamePhase,
    ResponseType,
    TrickCardName,
    TrickType,
    TurnPhase,
} from 'sgsoffline-shared'
import { pendingCtx } from '../../../src/engine/pending-context'
import { createDeck } from '../../../src/engine/cards'
import { checkGameOver, toClientView } from '../../../src/engine/game-state'
import { getGeneralPool, getGeneralById } from '../../../src/engine/generals'
import {
    dealDamage, handleRespond, handleUseCard, negateWindowTimeout, syncCardState,
} from '../../../src/engine/game-actions'
import { handleDiscard, handleEndTurn, runTurnStart } from '../../../src/engine/turn-manager'
import { listPlayOptions } from '../../../src/engine/local-ai'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../../src/engine/local-match'
import { buildPairPools, getPairGeneralPool, getPairPointPickPool, pairSeatsOf } from '../../../src/modes/HappyPair/pair-draft'
import { createPairMatch, pairBoardSeats, pairPickGeneral, pairPointPick, setupPairPlay } from '../../../src/modes/HappyPair/pair-match'
import { bumpPairRound } from '../../../src/modes/HappyPair/pair-turn'
import { assert, check, finishChecks } from '../../harness'

console.log('[欢乐成双：池与牌堆]')
const pool = getPairGeneralPool()
const brawlSize = getGeneralPool('brawl').length
assert(pool.length === brawlSize, `模式池 = 乱斗池（${brawlSize} → ${pool.length}）`)
assert(pool.some((g) => g.id === 'wenpin_jing') && pool.some((g) => g.id === 'zhugejin_jie'),
    '文聘-竞、诸葛瑾已并入模式池')
const pools = buildPairPools()
assert(pools.length === 4 && pools.every((p) => p.length === 5), '四池各 5 名')
assert(new Set(pools.flat().map((g) => g.id)).size === 20, '四池互不重复（20 名）')
const fullDeck = createDeck('tongshuai161', false)
assert(fullDeck.length === 160, `关闭加强版开关的统一牌堆 160 张（实际 ${fullDeck.length}）`)
assert(createDeck('tongshuai161').length === 172, '打开「牌堆优化」后 172 张（含 5 宝物 + 5 毒 + 2 EX 锦囊）')
const lightnings = fullDeck.filter((c) => c.name === TrickCardName.LIGHTNING)
assert(lightnings.length === 2, '牌堆含 2 张闪电')
assert(lightnings.some((c) => c.suit === CardSuit.SPADE && c.value === 1), '闪电♠A')
assert(lightnings.some((c) => c.suit === CardSuit.HEART && c.value === 12), '闪电♥Q')
assert(fullDeck.filter((c) => c.name === TrickCardName.NEGATE).length === 7, '军争牌堆含 7 张无懈可击')
assert(fullDeck.filter((c) => c.name === EquipmentCardName.VINE).length === 2, '军争牌堆含 2 张藤甲')

console.log('[欢乐成双：建局与选将]')
const state = createPairMatch(Faction.COOL, 4242)
assert(state.mode === GameMode.HUANLE_SHUANG, 'mode = huanle_shuang')
assert(state.pairHumanSide === Faction.COOL, '人类执冷色')
assert(state.pairPick!.pools.length === 4, '存在四池选将态')
assert(state.pairPick!.picked[1] !== null && state.pairPick!.picked[2] !== null, 'AI 暖色两席即时选将')
assert(state.pairPick!.picked[0] === null && state.pairPick!.picked[3] === null, '冷色两席等待人类选择')
assert(pairSeatsOf(Faction.COOL).join(',') === '0,3', '冷色座位为 1、4 号位')
assert(pairSeatsOf(Faction.WARM).join(',') === '1,2', '暖色座位为 2、3 号位')

pairPickGeneral(state, 0, state.pairPick!.pools[0][0].id)
assert(state.phase === GamePhase.GENERAL_PICK, '只选一席时仍在选将阶段')
pairPickGeneral(state, 3, state.pairPick!.pools[3][0].id)
assert(state.phase === GamePhase.PLAYING, '两席选完后进入对局')
assert(state.deckMeta?.size === 160 && state.deckMeta?.counts.negate === 7,
    `欢乐成双按军争 160 定基准（实际 ${state.deckMeta?.size} 张、无懈 ${state.deckMeta?.counts.negate}）`)
assert(state.generals.length === 4, '四名武将落座')
assert(state.generals.map((g) => g.faction).join(',') === 'cool,warm,warm,cool', '座次：冷、暖、暖、冷')
assert(state.generals[0].playerId === HUMAN_PLAYER_ID && state.generals[3].playerId === HUMAN_PLAYER_ID,
    '冷色两席由本地玩家控制')
assert(state.generals[1].playerId === AI_PLAYER_ID && state.generals[2].playerId === AI_PLAYER_ID,
    '暖色两席由 AI 控制')
assert(state.activeGeneralIndex === 0 && state.activePlayerFaction === Faction.COOL, '1 号位（冷色）先手')

console.log('[欢乐成双：执暖色]')
const warmState = createPairMatch(Faction.WARM, 555)
assert(warmState.pairHumanSide === Faction.WARM, '人类执暖色')
assert(warmState.pairPick!.picked[0] !== null && warmState.pairPick!.picked[3] !== null,
    'AI 冷色两席即时选将')
assert(warmState.pairPick!.picked[1] === null && warmState.pairPick!.picked[2] === null,
    '暖色两席等待人类选择')
const aiSeatPick = pairPickGeneral(warmState, 0, warmState.pairPick!.pools[0][0].id)
assert('error' in aiSeatPick, '人类不能替 AI 的冷色座位选将')
pairPickGeneral(warmState, 1, warmState.pairPick!.pools[1][0].id)
pairPickGeneral(warmState, 2, warmState.pairPick!.pools[2][0].id)
assert(warmState.phase === GamePhase.PLAYING, '暖色两席选完后进入对局')
assert(warmState.generals[1].playerId === HUMAN_PLAYER_ID && warmState.generals[2].playerId === HUMAN_PLAYER_ID,
    '暖色两席由本地玩家控制')
assert(warmState.generals[0].playerId === AI_PLAYER_ID && warmState.generals[3].playerId === AI_PLAYER_ID,
    '冷色两席由 AI 控制')
assert(warmState.activeGeneralIndex === 0 && warmState.activePlayerFaction === Faction.COOL,
    'AI 的 1 号位仍然先手')

console.log('[欢乐成双：固定座次]')
const coolRows = pairBoardSeats(Faction.COOL)
assert(coolRows.mySeats.join(',') === '0,3' && coolRows.oppSeats.join(',') === '1,2',
    '执冷：上排 1/4 号位，下排 2/3 号位')
assert(coolRows.mineOnTop, '执冷时己方行显示在上方')
const warmRows = pairBoardSeats(Faction.WARM)
assert(warmRows.mySeats.join(',') === '1,2' && warmRows.oppSeats.join(',') === '0,3',
    '执暖：上排 1/4 号位，下排 2/3 号位')
assert(!warmRows.mineOnTop, '执暖时己方行显示在下方')

console.log('[欢乐成双：1 号位初始手牌 -1、4 号位初始手牌 +1]')
// 固定四名无摸牌阶段加成的武将，便于核对初始手牌数
const fixed = createPairMatch(Faction.COOL, 777, false)
const fixedDefs = ['guanyu', 'zhangfei', 'sunquan', 'huatuo'].map((id) => getGeneralById(id)!)
fixed.pairPick!.pools = fixedDefs.map((def) => [def])
fixed.pairPick!.picked = fixedDefs.map((def) => def.id)
setupPairPlay(fixed)
assert(fixed.log.some((l) => l.text.includes('初始手牌 -1')), '日志记录 1 号位初始手牌 -1')
assert(fixed.log.some((l) => l.text.includes('初始手牌 +1')), '日志记录 4 号位初始手牌 +1')
assert(fixed.generals[0].hand.length === 5, `1 号位起手 3 张 + 首回合摸 2 张（实际 ${fixed.generals[0].hand.length}）`)
assert(fixed.generals[1].hand.length === 4 && fixed.generals[2].hand.length === 4,
    `2、3 号位各 4 张（实际 ${fixed.generals[1].hand.length}/${fixed.generals[2].hand.length}）`)
assert(fixed.generals[3].hand.length === 5, `4 号位起手 5 张（实际 ${fixed.generals[3].hand.length}）`)
assert(fixed.deck.length === 142, `160 张牌堆扣除起手 16 张与 1 号位首回合摸 2 张（实际 ${fixed.deck.length}）`)
assert(fixed.generals[3].acquiredSkills.includes('huanle_feiyang'), '4 号位获得限定技【飞扬】')
assert(!fixed.generals[0].acquiredSkills.includes('huanle_feiyang')
    && !fixed.generals[1].acquiredSkills.includes('huanle_feiyang')
    && !fixed.generals[2].acquiredSkills.includes('huanle_feiyang'), '仅 4 号位拥有【飞扬】')

console.log('[欢乐成双：述志开局]')
const shuzhiState = createPairMatch(Faction.COOL, 778, false)
const shuzhiDefs = ['caocao_jie', 'zhangfei', 'sunquan', 'huatuo'].map((id) => getGeneralById(id)!)
shuzhiState.pairPick!.pools = shuzhiDefs.map((def) => [def])
shuzhiState.pairPick!.picked = shuzhiDefs.map((def) => def.id)
setupPairPlay(shuzhiState)
const shuzhiCc = shuzhiState.generals[0]
assert(!!shuzhiState.pendingResponseQueue.find((p) => pendingCtx(p).skillId === 'caocao_jie_shuzhi'),
    '1 号位界曹操开局询问述志')
const shuzhiHandBefore = shuzhiCc.hand.length
handleRespond(shuzhiState, HUMAN_PLAYER_ID, { action: 'qingzheng' })
assert(shuzhiCc.shuzhiLimited === 'caocao_jie_qingzheng', '述志把【清正】改为限定技')
assert(shuzhiCc.hand.length === shuzhiHandBefore + 2 && shuzhiState.turnPhase === TurnPhase.ACTION,
    `述志结算后继续 1 号位回合（手牌 ${shuzhiHandBefore} → ${shuzhiCc.hand.length}）`)

console.log('[欢乐成双：群体锦囊逆时针]')
const aoeState = createPairMatch(Faction.COOL, 888, false)
const aoeDefs = ['guanyu', 'zhangfei', 'sunquan', 'huatuo'].map((id) => getGeneralById(id)!)
aoeState.pairPick!.pools = aoeDefs.map((def) => [def])
aoeState.pairPick!.picked = aoeDefs.map((def) => def.id)
setupPairPlay(aoeState)
aoeState.pendingResponseQueue = []
aoeState.negateWindow = undefined
aoeState.turnPhase = TurnPhase.ACTION
const nanman: Card = {
    id: 'probe_nanman', suit: CardSuit.SPADE, value: 7, category: CardCategory.TRICK,
    name: TrickCardName.BARBARIANS, trickType: TrickType.INSTANT,
}
aoeState.generals[0].hand.push(nanman)
const nanmanUse = handleUseCard(aoeState, HUMAN_PLAYER_ID, {
    cardId: nanman.id, targetIndices: [], extra: { direction: 'clockwise' },
})
assert(!nanmanUse || !('error' in nanmanUse), '南蛮入侵可以正常使用')
const aoeOrder = aoeState.pendingResponseQueue
    .filter((p) => p.type === ResponseType.AOE_ATTACK)
    .map((p) => p.targetGeneralIndex)
assert(aoeOrder.join(',') === '1,2,3', `按 1→2→3→4 逆时针结算（实际 ${aoeOrder.join(',')}）`)

console.log('[欢乐成双：同阵营手牌可见]')
const humanView = toClientView(fixed, HUMAN_PLAYER_ID)
assert(humanView.generals[0].hand?.length === fixed.generals[0].hand.length
    && humanView.generals[3].hand?.length === fixed.generals[3].hand.length, '冷色玩家可见 1、4 号位手牌')
assert(humanView.generals[1].hand === undefined && humanView.generals[2].hand === undefined, '对方手牌不可见')
const aiView = toClientView(fixed, AI_PLAYER_ID)
assert(!!aiView.generals[1].hand && !!aiView.generals[2].hand, 'AI 可见自身两个座位的手牌')
assert(aiView.generals[0].hand === undefined, 'AI 看不到冷色手牌')

console.log('[欢乐成双：同阵营阵亡补偿]')
const rewardState = createPairMatch(Faction.COOL, 999, false)
const rewardDefs = ['guanyu', 'zhangfei', 'sunquan', 'huatuo'].map((id) => getGeneralById(id)!)
rewardState.pairPick!.pools = rewardDefs.map((def) => [def])
rewardState.pairPick!.picked = rewardDefs.map((def) => def.id)
setupPairPlay(rewardState)
const attacker = rewardState.generals[1]
const victim = rewardState.generals[3]
victim.hp = 1
victim.hand = []
dealDamage(rewardState, attacker, victim, 3)
// 依次放弃濒死救援，直到死亡并弹出补偿
for (let i = 0; i < 20; i++) {
    const head = rewardState.pendingResponseQueue[0]
    if (!head || head.type === ResponseType.LANDLORD_REWARD) break
    const responder = rewardState.generals[head.targetGeneralIndex]
    const res = handleRespond(rewardState, responder.playerId, { action: 'decline' }) as
        { error?: string } | undefined
    if (res?.error) break
}
const reward = rewardState.pendingResponseQueue[0]
assert(reward?.type === ResponseType.LANDLORD_REWARD, '队友阵亡后弹出二选一询问')
assert(reward?.targetGeneralIndex === 0, '由存活的同阵营角色（1 号位）选择')
const survivor = rewardState.generals[0]
const hpBefore = survivor.hp
handleRespond(rewardState, HUMAN_PLAYER_ID, { action: 'recover' })
assert(survivor.hp === Math.min(survivor.maxHp, hpBefore + 1), '选择回复 1 点体力生效')

console.log('[欢乐成双：全员阵亡判负]')
const overState = createPairMatch(Faction.COOL, 123, false)
// 直接构造：暖色两名阵亡、冷色仍存活
overState.generals = fixed.generals.map((g) => ({ ...g, alive: true }))
overState.generals[1].alive = false
overState.generals[2].alive = false
assert(checkGameOver(overState).winnerFaction === Faction.COOL, '暖色全员阵亡 → 冷色胜')
overState.generals[1].alive = true
overState.generals[2].alive = true
overState.generals[0].alive = false
overState.generals[3].alive = false
assert(checkGameOver(overState).winnerFaction === Faction.WARM, '冷色全员阵亡 → 暖色胜')

// ── 顺手牵羊日志 / 屯田归属 / 恃才询问 / AI 出牌顺序 ──
function fixedPairState(ids: string[], seed = 9100) {
    const st = createPairMatch(Faction.COOL, seed, false)
    const defs = ids.map((id) => getGeneralById(id)!)
    st.pairPick!.pools = defs.map((def) => [def])
    st.pairPick!.picked = defs.map((def) => def.id)
    setupPairPlay(st)
    return st
}

/** 把局面直接摆到某位角色的出牌阶段 */
function enterActionFor(st: ReturnType<typeof fixedPairState>, index: number): void {
    st.pendingResponseQueue = []
    st.negateWindow = undefined
    st.phase = GamePhase.PLAYING
    st.turnPhase = TurnPhase.ACTION
    st.activeGeneralIndex = index
    st.activePlayerFaction = st.generals[index].faction
    st.attackUsedThisTurn = 0
}

function probeCard(
    id: string, name: string, suit: CardSuit, value: number,
    category = CardCategory.BASIC, extra: Record<string, unknown> = {},
): Card {
    return { id, name, suit, value, category, ...extra } as Card
}

console.log('[欢乐成双：顺手牵羊日志写明拿到的牌]')
const stealLogState = fixedPairState(['xuyou', 'dengai', 'liubei', 'mizhu'], 9101)
enterActionFor(stealLogState, 0)
stealLogState.generals[0].hand = [
    probeCard('probe_steal', TrickCardName.STEAL, CardSuit.SPADE, 3, CardCategory.TRICK,
        { trickType: TrickType.INSTANT }),
]
stealLogState.generals[1].hand = [probeCard('probe_wine', 'wine', CardSuit.CLUB, 9)]
const stealUse = handleUseCard(stealLogState, HUMAN_PLAYER_ID, {
    cardId: 'probe_steal', targetIndices: [1],
})
assert(!stealUse || !('error' in stealUse), '顺手牵羊可以正常使用')
if (stealLogState.negateWindow) negateWindowTimeout(stealLogState)
handleRespond(stealLogState, HUMAN_PLAYER_ID, { action: 'hand', cardId: 'probe_wine' })
assert(stealLogState.log.some((l) => l.text.includes('从【界邓艾】处拿了一张手牌♣9【酒】')),
    '日志写明拿到的牌名、花色与点数')

console.log('[欢乐成双：屯田的回合归属]')
const tuntianState = fixedPairState(['xuyou', 'dengai', 'liubei', 'mizhu'], 9102)
enterActionFor(tuntianState, 1) // 界邓艾的回合
const tuntianDengai = tuntianState.generals[1]
while (tuntianDengai.hand.length < 5) {
    tuntianDengai.hand.push(probeCard(`probe_filler_${tuntianDengai.hand.length}`, 'attack', CardSuit.SPADE, 7))
}
// 弃一张非【杀】：验证回合内弃牌不会被差集检测当成回合外失去牌。
// 弃【杀】会按屯田的另一条规则正常触发，不属于本用例。
tuntianDengai.hand[0] = probeCard('probe_tuntian_nonlethal', TrickCardName.DRAW_TWO, CardSuit.SPADE, 8,
    CardCategory.TRICK, { trickType: TrickType.INSTANT })
syncCardState(tuntianState) // 界面刷新，建立“失去牌”基线
handleEndTurn(tuntianState, AI_PLAYER_ID)
const tuntianDiscard = tuntianDengai.hand[0]
handleDiscard(tuntianState, AI_PLAYER_ID, [tuntianDiscard.id])
assert(tuntianState.activeGeneralIndex === 2, '弃牌后回合交给刘备',
    `active=${tuntianState.activeGeneralIndex} phase=${tuntianState.turnPhase} ` +
    `discarded=${tuntianDiscard.name} ` +
    `queue=${tuntianState.pendingResponseQueue.map((p) => pendingCtx(p).skillId ?? p.type).join(',')}`)
syncCardState(tuntianState) // 下一回合的界面刷新
const tuntianPrompts = tuntianState.pendingResponseQueue
    .filter((p) => pendingCtx(p).skillId === 'dengai_tuntian')
assert(tuntianPrompts.length === 0, '自己回合内弃掉的牌不会被当成回合外失去牌（屯田不该触发）',
    tuntianState.pendingResponseQueue.map((p) => pendingCtx(p).skillId ?? p.type))

const tuntianState2 = fixedPairState(['xuyou', 'dengai', 'liubei', 'mizhu'], 9103)
enterActionFor(tuntianState2, 2) // 刘备的回合
syncCardState(tuntianState2)
tuntianState2.generals[1].hand.splice(0, 1) // 回合外被顺走一张牌
syncCardState(tuntianState2)
assert(tuntianState2.pendingResponseQueue.some((p) => pendingCtx(p).skillId === 'dengai_tuntian'),
    '其他人的回合里失去牌仍然询问屯田')

console.log('[欢乐成双：恃才首次使用锦囊]')
const shicaiState = fixedPairState(['xuyou', 'dengai', 'liubei', 'mizhu'], 9104)
enterActionFor(shicaiState, 0)
shicaiState.generals[0].usedCardCategories = []
shicaiState.generals[0].hand = [
    probeCard('probe_draw_two', TrickCardName.DRAW_TWO, CardSuit.SPADE, 8, CardCategory.TRICK,
        { trickType: TrickType.INSTANT }),
]
const shicaiUse = handleUseCard(shicaiState, HUMAN_PLAYER_ID, {
    cardId: 'probe_draw_two', targetIndices: [0],
})
assert(!shicaiUse || !('error' in shicaiUse), '无中生有可以正常使用')
if (shicaiState.negateWindow) negateWindowTimeout(shicaiState)
assert(shicaiState.pendingResponseQueue.some((p) => pendingCtx(p).skillId === 'xuyou_shicai'),
    '本回合第一次使用锦囊时询问恃才')
assert(shicaiState.log.some((l) => l.text.includes('可发动【恃才】')), '日志记录恃才询问')

console.log('[欢乐成双：AI 酒杀与延时锦囊目标]')
const aiOrder = fixedPairState(['xuyou', 'dengai', 'liubei', 'mizhu'], 9105)
enterActionFor(aiOrder, 1) // 界邓艾（暖色 AI）的回合
const aiDengai = aiOrder.generals[1]
const aiTarget = aiOrder.generals[0]
aiDengai.hand = [
    probeCard('probe_ai_wine', 'wine', CardSuit.CLUB, 9),
    probeCard('probe_ai_slash', 'thunder_slash', CardSuit.SPADE, 8),
    probeCard('probe_ai_supply', TrickCardName.SUPPLY_SHORTAGE, CardSuit.CLUB, 4, CardCategory.TRICK,
        { trickType: TrickType.DELAYED }),
]
aiTarget.hp = 3
aiTarget.hand = []
aiTarget.equip.armor = undefined
aiOrder.generals[3].hand = [
    probeCard('probe_mizhu_1', 'dodge', CardSuit.HEART, 2),
    probeCard('probe_mizhu_2', 'dodge', CardSuit.HEART, 3),
]
const optionKeys = listPlayOptions(aiOrder, AI_PLAYER_ID).map((o) => o.key)
assert(optionKeys.includes('wine'),
    `空手无防具的目标面前会先喝酒（3 点体力也值得，实际选项 ${optionKeys.join('/')}）`)

aiTarget.hp = 2
const optionKeys2 = listPlayOptions(aiOrder, AI_PLAYER_ID).map((o) => o.key)
assert(optionKeys2.includes('wine'), '酒杀可以致死时先喝酒')
assert(!optionKeys2.includes('supply_shortage'), '不会给可能被击杀的目标贴兵粮寸断')

console.log('[欢乐成双：火攻的展示询问]')
const fireState = fixedPairState(['xuyou', 'dengai', 'liubei', 'mizhu'], 9106)
enterActionFor(fireState, 0)
fireState.generals[0].hand = [
    probeCard('probe_fire', TrickCardName.FIRE_ATTACK, CardSuit.HEART, 2, CardCategory.TRICK,
        { trickType: TrickType.INSTANT }),
    probeCard('probe_fire_suit', 'attack', CardSuit.HEART, 7),
]
fireState.generals[1].hand = [probeCard('probe_fire_victim', 'dodge', CardSuit.HEART, 5)]
const fireUse = handleUseCard(fireState, HUMAN_PLAYER_ID, {
    cardId: 'probe_fire', targetIndices: [1],
})
assert(!fireUse || !('error' in fireUse), '火攻可以正常使用')
if (fireState.negateWindow) negateWindowTimeout(fireState)
const firePrompt = fireState.pendingResponseQueue[0]
assert(firePrompt?.type === ResponseType.FIRE_ATTACK_SHOW
    && firePrompt.targetGeneralIndex === 1
    && pendingCtx(firePrompt).stage === 'show',
    '火攻先询问目标展示一张手牌')
handleRespond(fireState, AI_PLAYER_ID, { cardId: 'probe_fire_victim' })
const fireDiscardPrompt = fireState.pendingResponseQueue[0]
assert(fireDiscardPrompt?.type === ResponseType.FIRE_ATTACK_SHOW
    && fireDiscardPrompt.targetGeneralIndex === 0
    && pendingCtx(fireDiscardPrompt).stage === 'discard',
    '展示后由使用者选择是否弃同花色牌')

console.log('[欢乐成双：麒麟弓两匹马]')
{
    const kb = fixedPairState(['shamoke', 'chengpu_jie', 'liubei', 'mizhu'], 9107)
    enterActionFor(kb, 0)
    const smk = kb.generals[0]
    const cp = kb.generals[1]
    smk.equip.weapon = probeCard('kb-bow', EquipmentCardName.KYLIN_BOW, CardSuit.HEART, 5,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 5 })
    cp.equip.minus_horse = probeCard('kb-minus', EquipmentCardName.MINUS_HORSE, CardSuit.SPADE, 5,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.MINUS_HORSE })
    cp.equip.plus_horse = probeCard('kb-plus', EquipmentCardName.PLUS_HORSE, CardSuit.SPADE, 6,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.PLUS_HORSE })
    smk.hand = [probeCard('kb-slash', BasicCardName.ATTACK, CardSuit.CLUB, 11)]
    kb.deck = Array.from({ length: 12 }, (_, i) =>
        probeCard('kbd' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    handleUseCard(kb, HUMAN_PLAYER_ID, { cardId: 'kb-slash', targetIndices: [1] })
    handleRespond(kb, AI_PLAYER_ID, { action: 'decline' })
    const bowPrompt = kb.pendingResponseQueue[0]
    assert(bowPrompt?.type === ResponseType.SKILL_ACTIVATE_CONFIRM
        && pendingCtx(bowPrompt).skillId === 'equip_kylin_bow',
        '两匹马时先询问是否发动麒麟弓')
    handleRespond(kb, HUMAN_PLAYER_ID, { action: 'confirm' })
    const choicePrompt = kb.pendingResponseQueue[0]
    assert(choicePrompt?.type === ResponseType.EQUIP_KYLIN_BOW_CHOICE
        && choicePrompt.targetGeneralIndex === 0,
        '确认后由使用者选择弃哪匹马')
    handleRespond(kb, HUMAN_PLAYER_ID, { action: 'minus' })
    assert(!cp.equip.minus_horse && !!cp.equip.plus_horse, '只弃掉所选的-1马')
    assert(cp.hp === 3, `被弃坐骑后仍然造成1点伤害（实际 ${cp.hp}）`)
}

console.log('[欢乐成双：4 号位限定技【飞扬】]')
{
    const delayedLe: Card = {
        id: 'probe_huanle_le', suit: CardSuit.SPADE, value: 6, category: CardCategory.TRICK,
        name: TrickCardName.OVERINDULGENCE, trickType: TrickType.DELAYED,
    }
    const enterSeat4Prep = (st: ReturnType<typeof fixedPairState>) => {
        st.pendingResponseQueue = []
        st.negateWindow = undefined
        st.attackUsedThisTurn = 0
        st.activeGeneralIndex = 3
        st.activePlayerFaction = st.generals[3].faction
        st.turnPhase = TurnPhase.TURN_START
    }

    const fy = fixedPairState(['guanyu', 'zhangfei', 'sunquan', 'huatuo'], 9110)
    enterSeat4Prep(fy)
    const fySeat4 = fy.generals[3]
    fySeat4.judgeZone = [delayedLe]
    runTurnStart(fy)
    let fyPend = fy.pendingResponseQueue[0]
    assert(fyPend?.type === ResponseType.SKILL_ACTIVATE_CONFIRM
        && pendingCtx(fyPend).skillId === 'huanle_feiyang'
        && fyPend.targetGeneralIndex === 3, '4 号位准备阶段询问限定技【飞扬】')
    handleRespond(fy, HUMAN_PLAYER_ID, { action: 'confirm' })
    fyPend = fy.pendingResponseQueue[0]
    assert(fyPend?.type === ResponseType.SKILL_PICK_CARD
        && pendingCtx(fyPend).skillId === 'huanle_feiyang', '确认【飞扬】后进入选牌')
    const fyPicked = fySeat4.hand.slice(0, 2).map((c) => c.id)
    handleRespond(fy, HUMAN_PLAYER_ID, { cardIds: fyPicked })
    assert(fySeat4.judgeZone.length === 0, '【飞扬】弃置判定区一张牌')
    assert(fyPicked.every((id) => !fySeat4.hand.some((c) => c.id === id)
        && (fy.discard.some((c) => c.id === id)
            || fy.generals.some((g) => (g.generalPile ?? []).some((c) => c.id === id)))), '【飞扬】弃置两张手牌')
    assert(fySeat4.usedLimitedSkills.includes('huanle_feiyang'), '【飞扬】记入限定技已用')

    // 限定技：下一回合即使再次满足条件也不再询问
    enterSeat4Prep(fy)
    fySeat4.judgeZone = [{ ...delayedLe, id: 'probe_huanle_le_2' }]
    runTurnStart(fy)
    assert(!fy.pendingResponseQueue.some((p) => pendingCtx(p).skillId === 'huanle_feiyang'),
        '限定技使用后不再询问【飞扬】')

    // 放弃不消耗限定技
    const fyDecline = fixedPairState(['guanyu', 'zhangfei', 'sunquan', 'huatuo'], 9111)
    enterSeat4Prep(fyDecline)
    const declineSeat4 = fyDecline.generals[3]
    declineSeat4.judgeZone = [{ ...delayedLe, id: 'probe_huanle_le_3' }]
    runTurnStart(fyDecline)
    assert(fyDecline.pendingResponseQueue[0]
        && pendingCtx(fyDecline.pendingResponseQueue[0]).skillId === 'huanle_feiyang', '放弃前先询问【飞扬】')
    handleRespond(fyDecline, HUMAN_PLAYER_ID, { action: 'decline' })
    assert(fyDecline.log.some((l) => l.text.includes('放弃发动【飞扬】')), '日志记录放弃【飞扬】')
    assert(!declineSeat4.usedLimitedSkills.includes('huanle_feiyang'), '放弃【飞扬】不记入限定技已用')
}

console.log('[欢乐成双：统一开局钩子与轮次钩子]')
{
    const hooksA = fixedPairState(['yanghu', 'liubei_shen', 'zhanghe_jie', 'dongzhao'], 9112)
    assert(hooksA.generals[0].huaiyuanSui?.length === 3,
        `怀远：初始手牌成为“绥”且不含首回合摸牌（实际 ${hooksA.generals[0].huaiyuanSui?.length}）`)
    assert(hooksA.generals[1].chained && hooksA.generals[1].jieyingBonus === true,
        '结营：开局横置并获得手牌上限加成')
    assert(hooksA.generals[2].qiaobianStartDrawn === true && hooksA.generals[2].hand.length === 6,
        `巧变：开局额外摸两张（实际 ${hooksA.generals[2].hand.length} 张）`)
    assert(hooksA.generals[3].miaolueStarted === true
        && hooksA.generals[3].hand.filter((c) => String(c.name) === 'mantian_guohai').length === 2,
        '妙略：开局获得两张【瞒天过海】')

    const hooksB = fixedPairState(['luji', 'zhanghuyuechen', 'mizhu', 'huatuo'], 9113)
    assert(hooksB.generals[0].orangeMarks === 3, '怀橘：开局获得3个“橘”')
    assert(hooksB.generals[1].jueMarks === 4, '袭爵：开局获得4个“爵”')
    assert(hooksB.generals[2].jujiaDrawn === true && hooksB.generals[2].hand.length === 7,
        `巨贾：3体力上限开局额外摸3张（实际 ${hooksB.generals[2].hand.length} 张）`)

    const roundHooks = fixedPairState(['zhaoyun_shan', 'masu_mou', 'huatuo', 'sunquan'], 9114)
    assert(roundHooks.pendingResponseQueue.some((p) => pendingCtx(p).skillId === 'masu_mou_chengce'),
        '第 1 轮开始时触发呈策')
    roundHooks.pendingResponseQueue = []
    roundHooks.turnStartResume = false
    const beforeRound = roundHooks.roundState!.roundNumber
    bumpPairRound(roundHooks)
    const ids = roundHooks.pendingResponseQueue.map((p) => pendingCtx(p).skillId)
    assert(roundHooks.roundState!.roundNumber === beforeRound + 1, 'bumpPairRound 推进轮号')
    assert(ids.includes('zhaoyun_shan_zhendan_draw'), '欢乐成双轮结束时触发镇胆')
    assert(ids.includes('masu_mou_chengce'), '欢乐成双新轮开始时触发呈策')
}

console.log('[选将：场上不重复]')
{
    // 与斗地主同一条规则：四个席位共用「武将已被选走」，场上不允许出现同一个武将。
    const st = createPairMatch(Faction.WARM, 909092, false, false, undefined, false, true)
    const id = getPairPointPickPool()[0].id
    const a = pairPointPick(st, 0, id)
    check('欢乐成双：一号位选成功', !('error' in a), JSON.stringify(a))
    const b = pairPointPick(st, 1, id)
    check('欢乐成双：同一武将不能被第二席再选走',
        'error' in b && b.error.includes('已被选走'), JSON.stringify(b))
}

finishChecks('欢乐成双检查')