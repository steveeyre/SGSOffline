import {
    BasicCardName,
    Card,
    CardCategory,
    CardSuit,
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
import { checkGameOver } from '../../../src/engine/game-state'
import { pindianStart, resolvePindian } from '../../../src/engine/game-actions/pindian'
import { ensureBattleStats, recordKill } from '../../../src/engine/combat-stats'
import { finishGeneralMetrics } from '../../../src/engine/general-metrics'
import { getGeneralById, getGeneralPool, getSkillDefById } from '../../../src/engine/generals'
import { dealDamage, handleRespond, handleUseCard, handleUseSkill } from '../../../src/engine/game-actions'
import { continueTurnFromJudge, resumeStalledTurn } from '../../../src/engine/turn-manager'
import { aiLandlordDraft, buildLandlordPools, getLandlordGeneralPool, getLandlordPointPickPool, landlordSeatBonus } from '../../../src/modes/FightTheLandlord/landlord-draft'
import { createLandlordMatch, landlordPickGeneral, landlordPointPick, setupLandlordPlay, type LandlordSide } from '../../../src/modes/FightTheLandlord/landlord-match'
import { bumpLandlordRound } from '../../../src/modes/FightTheLandlord/landlord-turn'
import { aiAct, aiPlayOne, aiRespond } from '../../../src/engine/local-ai'
import { negateOptions, planPeachSave } from '../../../src/engine/ai-respond-helpers'
import { aiState } from '../../../src/engine/local-ai-state'
import { AI_PLAYER_ID } from '../../../src/engine/local-match'
import { assert, buildMatch, card, check, finishChecks, queue } from '../../harness'

/**
 * 依次放弃队头待响应，直到队列清空，并按真实调度补跑被开局询问挡住的回合开始。
 *
 * 英魂（界孙坚）的「放弃」关键字是 `skip` 而不是 `decline`：乱斗池扩容后 seed 778 抽到了
 * 界孙坚，`{ action: 'decline' }` 会被回「请选择一名其他角色」，把后面的阵亡奖励挡住。
 */
function settleAll(state: ReturnType<typeof createLandlordMatch>): void {
    for (let round = 0; round < 20; round++) {
        for (let i = 0; i < 200; i++) {
            const head = state.pendingResponseQueue[0]
            if (!head) break
            const responder = state.generals[head.targetGeneralIndex]
            const res = handleRespond(state, responder.playerId, declinePayload(head)) as
                { error?: string } | undefined
            if (res?.error) return
        }
        if (state.pendingResponseQueue.length > 0) return
        if (!state.turnStartResume) return
        resumeStalledTurn(state)
    }
}

/** 「放弃」这一步的应答体：英魂是 skip，其余统一 decline */
function declinePayload(head: { type: ResponseType }): { action: string } {
    return head.type === ResponseType.SKILL_YINGHUN_CHOOSE
        ? { action: 'skip' }
        : { action: 'decline' }
}

/** 依次放弃队头待响应，直到指定类型排到队首 */
function settleUntilHead(state: ReturnType<typeof createLandlordMatch>, type: ResponseType): void {
    for (let i = 0; i < 200; i++) {
        const head = state.pendingResponseQueue[0]
        if (!head || head.type === type) return
        const responder = state.generals[head.targetGeneralIndex]
        const res = handleRespond(state, responder.playerId, declinePayload(head)) as
            { error?: string } | undefined
        if (res?.error) return
    }
}

function finishDraft(state: ReturnType<typeof createLandlordMatch>): void {
    for (let i = 0; i < 3; i++) {
        const pick = state.landlordPick!
        const seat = pick.picked.findIndex((id) => id === null)
        if (seat < 0) break
        aiLandlordDraft(state)
        if (state.landlordPick!.picked[seat] === null) {
            const def = state.landlordPick!.pools[seat][0]
            landlordPickGeneral(state, seat, def.id)
        }
    }
}

console.log('[斗地主：池与牌堆]')
const pool = getLandlordGeneralPool()
const brawlSize = getGeneralPool('brawl').length
assert(pool.length === brawlSize, `模式池 = 乱斗池（${brawlSize} → ${pool.length}）`)
assert(pool.some((g) => g.id === 'wenpin_jing') && pool.some((g) => g.id === 'zhugejin_jie'),
    '文聘-竞、诸葛瑾已并入模式池')
const pools = buildLandlordPools()
assert(pools[0].length === 6 && pools[1].length === 5 && pools[2].length === 5, '三池 6/5/5')
const ids = pools.flat().map((g) => g.id)
assert(new Set(ids).size === 16, '三池互不重复（16 名）')
const deck = createDeck('tongshuai161', false)
assert(deck.length === 160, `关闭加强版开关的统一牌堆 160 张（实际 ${deck.length}）`)
assert(createDeck('tongshuai161').length === 172, '打开「牌堆优化」后 172 张（含 5 宝物 + 5 毒 + 2 EX 锦囊）')
const lightnings = deck.filter((c) => c.name === TrickCardName.LIGHTNING)
assert(lightnings.length === 2, '牌堆含 2 张闪电')
assert(lightnings.some((c) => c.suit === CardSuit.SPADE && c.value === 1), '闪电♠A')
assert(lightnings.some((c) => c.suit === CardSuit.HEART && c.value === 12), '闪电♥Q')
assert(deck.filter((c) => c.name === TrickCardName.NEGATE).length === 7, '含 7 张无懈可击（含♦Q）')
assert(deck.filter((c) => c.name === EquipmentCardName.VINE).length === 2, '含 2 张藤甲（含♠2）')

console.log('[斗地主：建局]')
const state = createLandlordMatch('landlord', 4242)
assert(state.mode === GameMode.DOUDIZHU, 'mode = doudizhu')
assert(state.landlordPick!.pools.length === 3, '存在三池选将态')
assert(state.landlordPick!.picked[1] !== null && state.landlordPick!.picked[2] !== null,
    'AI 农民即时完成选将')
assert(state.landlordPick!.picked[0] === null, '地主席等待人类选择')

finishDraft(state)
assert(state.phase === GamePhase.PLAYING, '三方选完后进入对局')
assert(state.deckMeta?.size === 160 && state.deckMeta?.counts.negate === 7,
    `斗地主按军争 160 定基准（实际 ${state.deckMeta?.size} 张、无懈 ${state.deckMeta?.counts.negate}）`)
assert(state.generals.length === 3, '三名武将落座')
assert(state.generals[0].faction === Faction.WARM && state.generals[0].seatRole === 'commander',
    '1 号位为地主（暖方主帅）')
assert(state.generals[1].faction === Faction.COOL && state.generals[2].faction === Faction.COOL,
    '2、3 号位为农民')
assert(state.generals[1].playerId !== state.generals[2].playerId, '两名农民各有独立 playerId')
assert(state.players[state.generals[1].playerId]?.faction === Faction.COOL
    && state.players[state.generals[2].playerId]?.faction === Faction.COOL, '两名农民仍同属冷方')
const landlordDef = getGeneralById(state.generals[0].generalId)!
// 有「初始体力值」的武将（startingHp < maxHp）起手就不是满血，地主的 +1 同时加在上限与当前体力上
assert(state.generals[0].maxHp === landlordDef.maxHp + 1
    && state.generals[0].hp === (landlordDef.startingHp ?? landlordDef.maxHp) + 1,
    `地主体力上限+1（${state.generals[0].hp}/${state.generals[0].maxHp}，基础 ${landlordDef.maxHp}）`)
assert(state.generals[0].acquiredSkills.includes('doudizhu_feiyang')
    && state.generals[0].acquiredSkills.includes('doudizhu_bahu'), '地主获得【飞扬】【跋扈】')
assert(state.generals.every((g) => g.hand.length >= 4), '三人初始各 4 张手牌')
const totalCards = state.deck.length + state.discard.length + state.generals.reduce(
    (n, g) => n + g.hand.length + Object.values(g.equip).filter(Boolean).length, 0)
assert(totalCards === 160, `牌堆+手牌+弃牌 = 160（实际 ${totalCards}，牌堆 ${state.deck.length}）`)
settleAll(state)
assert(state.log.some((l) => l.text.includes('跋扈')), '首回合【跋扈】摸牌')
assert(state.activeGeneralIndex === 0, '地主先手')

console.log('[斗地主：最近行动归属]')
// 后位农民（seat 2）有独立 playerId：用牌时动效必须记到 seat 2，不能按 playerId 反查命中 seat 1
const fxState = createLandlordMatch('landlord', 4343)
finishDraft(fxState)
fxState.pendingResponseQueue = []
fxState.negateWindow = undefined
fxState.turnPhase = TurnPhase.ACTION
fxState.activeGeneralIndex = 2
const fxFarmerB = fxState.generals[2]
const kylin = card('fx-kylin', EquipmentCardName.KYLIN_BOW, CardSuit.HEART, 5, CardCategory.EQUIPMENT, { equipSlot: 'weapon' })
fxFarmerB.hand = [kylin]
const fxBefore = (fxState.fx ?? []).length
const useRes = handleUseCard(fxState, fxFarmerB.playerId, { cardId: kylin.id, targetIndices: [] })
const useFx = (fxState.fx ?? []).slice(fxBefore).find((e) => e.kind === 'use')
assert(!useRes || !('error' in useRes), `后位农民使用【麒麟弓】应被接受（${JSON.stringify(useRes)}，phase=${fxState.turnPhase}，active=${fxState.activeGeneralIndex}）`)
assert(useFx?.actor === 2, `【麒麟弓】动效归属后位农民（实际 actor=${useFx?.actor}）`)

console.log('[斗地主：独立 playerId 的 AI 接管与击杀归属]')
// 后位农民（独立 playerId）在 AI 接管时不能因为 playerId 与 AI_PLAYER_ID 不同而卡住
const aiState2 = createLandlordMatch('landlord', 4345)
finishDraft(aiState2)
aiState2.pendingResponseQueue = []
aiState2.negateWindow = undefined
aiState2.turnPhase = TurnPhase.ACTION
aiState2.activeGeneralIndex = 2
const aiFarmerB = aiState2.generals[2]
aiFarmerB.hand = [card('ai-kylin', EquipmentCardName.KYLIN_BOW, CardSuit.HEART, 5, CardCategory.EQUIPMENT, { equipSlot: 'weapon' })]
const aiActed = aiAct(aiState2, AI_PLAYER_ID)
assert(aiActed, 'AI 能接管后位农民（独立 playerId）的行动')
// 选将可能抽到出牌阶段有主动技的武将（如刘兰芝【相赴】）：AI 会先发动技能并停在选目标等应答，
// 这里按真实调度先让 AI 应答待响应、再继续行动，直到它真正用出【麒麟弓】；断言的仍是动效座位归属。
// 后位农民抽到带出牌阶段主动技的武将（如族王凌【驳龙】）时，可能先把武器当技能成本用掉而不产生
// use 动效；技能/伤害动效同样应按行动者座位 2 归属，因此这里改用牌或技能动效都算。
const hasAiUseFx = (): boolean => (aiState2.fx ?? []).some((e) => (e.kind === 'use' || e.kind === 'skill') && e.actor === 2)
for (let step = 0; step < 20 && !hasAiUseFx(); step++) {
    const head2 = aiState2.pendingResponseQueue[0]
    if (head2) {
        // 待响应的主人不一定是 AI_PLAYER_ID（如相赴换牌由对方应答）
        const ownerPid = aiState2.generals[head2.targetGeneralIndex]?.playerId ?? AI_PLAYER_ID
        if (!aiRespond(aiState2, ownerPid)) break
    } else if (!aiAct(aiState2, AI_PLAYER_ID)) {
        break
    }
}
assert(hasAiUseFx(), 'AI 接管后位农民用牌的动效座位为 2')

// 击杀只记到实际击杀者（SP吕蒙/后位农民），不能按阵营/共用 playerId 算到先位农民头上
const killState = createLandlordMatch('landlord', 4346)
finishDraft(killState)
recordKill(killState, killState.generals[2], killState.generals[0])
const killMetrics = finishGeneralMetrics(killState)
const bySeat = Object.fromEntries(killMetrics.map((m) => [m.seat, m]))
assert(bySeat[2]?.kills === 1 && bySeat[1]?.kills === 0,
    `击杀归属实际击杀者（seat2=${bySeat[2]?.kills}，seat1=${bySeat[1]?.kills}）`)
assert(ensureBattleStats(killState).cool.kills === 1, '农民阵营总击杀仍为 1')

console.log('[斗地主：独立 playerId 的队友无懈与求桃候选]')
// 两名农民 playerId 不同（human_f2 / ai_f2），但同属冷方：
// 团队候选必须按阵营聚合，不能只看到当前 playerId 对应的那一名武将。
const teamState = createLandlordMatch('landlord', 4347)
finishDraft(teamState)
teamState.pendingResponseQueue = []
teamState.negateWindow = undefined
const teamFarmer1 = teamState.generals[1]
const teamFarmer2 = teamState.generals[2]
teamFarmer1.hand = [card('team-neg-1', TrickCardName.NEGATE, CardSuit.SPADE, 7, CardCategory.TRICK, { trickType: TrickType.INSTANT })]
teamFarmer2.hand = [card('team-neg-2', TrickCardName.NEGATE, CardSuit.CLUB, 8, CardCategory.TRICK, { trickType: TrickType.INSTANT })]
const teamOptsFrom1 = negateOptions(teamState, teamFarmer1.playerId)
const teamOptsFrom2 = negateOptions(teamState, teamFarmer2.playerId)
assert(teamOptsFrom1.some((o) => o.index === 2), '以农民一视角：无懈候选包含农民二')
assert(teamOptsFrom2.some((o) => o.index === 1), '以农民二视角：无懈候选包含农民一')

const saveState = createLandlordMatch('landlord', 4348)
finishDraft(saveState)
saveState.pendingResponseQueue = []
saveState.negateWindow = undefined
const saveFarmer1 = saveState.generals[1]
const saveFarmer2 = saveState.generals[2]
saveFarmer1.alive = true
saveFarmer1.hp = 0
saveFarmer1.hand = [card('team-peach-1', BasicCardName.PEACH, CardSuit.HEART, 3)]
saveFarmer2.alive = true
saveFarmer2.hand = [
    card('team-peach-2a', BasicCardName.PEACH, CardSuit.DIAMOND, 4),
    card('team-peach-2b', BasicCardName.PEACH, CardSuit.HEART, 6),
]
const teamSavePlan = planPeachSave(saveState, saveFarmer1.playerId, 1, {
    dyingGeneralIndex: 1,
    remainingAskers: [2],
} as any)
assert(teamSavePlan?.options.some((o) => o.index === 2) === true,
    '求桃候选包含另一名农民（即使当前 playerId 是农民一）')

console.log('[斗地主：飞扬]')
const landlord = state.generals[0]
const delayed: Card = {
    id: 'probe_le', suit: CardSuit.SPADE, value: 6, category: CardCategory.TRICK,
    name: TrickCardName.OVERINDULGENCE, trickType: TrickType.DELAYED,
}
landlord.judgeZone = [delayed]
state.pendingResponseQueue = []
state.negateWindow = undefined
state.attackUsedThisTurn = 0
state.turnPhase = TurnPhase.TURN_START
continueTurnFromJudge(state, false, false, false)
let pend = state.pendingResponseQueue[0]
assert(pend?.type === ResponseType.SKILL_ACTIVATE_CONFIRM
    && pendingCtx(pend).skillId === 'doudizhu_feiyang', '判定阶段入口询问【飞扬】')
const handBefore = landlord.hand.length
handleRespond(state, 'human', { action: 'confirm' })
pend = state.pendingResponseQueue[0]
assert(pend?.type === ResponseType.SKILL_PICK_CARD, '确认后进入选牌')
// 相邻的界程普【醇醪】会把弃置的【杀】收上武将牌：断言按「离开原区域」而不是
// 「一定在弃牌堆」，否则阵容一换（乱斗池扩员）这条就会误报
const picked = landlord.hand.slice(0, 2).map((c) => c.id)
const pileCount = (st: typeof state) => st.discard.length
    + st.generals.reduce((n, g) => n + (g.generalPile?.length ?? 0), 0)
const discardBefore = state.discard.length
const pileBefore = pileCount(state)
handleRespond(state, 'human', { cardIds: picked })
assert(landlord.judgeZone.length === 0, '弃置判定区一张牌')
assert(picked.every((id) => !landlord.hand.some((c) => c.id === id)
    && (state.discard.some((c) => c.id === id)
        || state.generals.some((g) => (g.generalPile ?? []).some((c) => c.id === id)))), '弃置两张手牌')
assert(pileCount(state) + landlord.judgeZone.length >= pileBefore + 3, '弃牌 + 判定区牌进入弃牌堆')
assert(landlord.skillsUsedThisTurn.includes('doudizhu_feiyang'), '本回合已用【飞扬】')

console.log('[斗地主：阵亡奖励]')
const rewardState = createLandlordMatch('landlord', 777)
finishDraft(rewardState)
settleAll(rewardState)
// 该段只验证击杀奖励：开局遗留的询问（如孙坚【英魂】这种不能放弃的）会挡在奖励询问前面，先清空
rewardState.pendingResponseQueue = []
const rLandlord = rewardState.generals[0]
const farmerA = rewardState.generals[1]
const farmerB = rewardState.generals[2]
// 该段只验证击杀奖励：地主若为新武将（如张华的【穿屋】会在造成伤害时摸牌），
// 会干扰“手牌不变”的断言，故换成无伤害触发摸牌的武将。
rLandlord.generalId = 'caocao'
farmerA.hand = []
farmerA.hp = 1
rLandlord.hand = []
const landlordHandBefore = rLandlord.hand.length
dealDamage(rewardState, rLandlord, farmerA, 2, undefined, { nature: 'thunder' })
settleUntilHead(rewardState, ResponseType.LANDLORD_REWARD)
assert(!farmerA.alive, '农民阵亡')
const rewardPending = rewardState.pendingResponseQueue[0]
assert(rewardPending?.type === ResponseType.LANDLORD_REWARD, '存活农民收到二选一询问')
assert(rewardPending?.targetGeneralIndex === rewardState.generals.indexOf(farmerB), '由存活农民选择')
assert(rLandlord.hand.length === landlordHandBefore, '地主击杀农民无奖励')
const survivorHandBefore = farmerB.hand.length
handleRespond(rewardState, farmerB.playerId, { action: 'draw' })
assert(farmerB.hand.length === survivorHandBefore + 2, '选择摸两张牌')

const rewardState2 = createLandlordMatch('landlord', 778)
finishDraft(rewardState2)
settleAll(rewardState2)
const rL2 = rewardState2.generals[0]
const fA2 = rewardState2.generals[1]
const fB2 = rewardState2.generals[2]
fA2.hand = []
fA2.hp = 1
fB2.hp = Math.max(1, fB2.maxHp - 1)
const survivorHp = fB2.hp
dealDamage(rewardState2, rL2, fA2, 2)
settleUntilHead(rewardState2, ResponseType.LANDLORD_REWARD)
assert(rewardState2.pendingResponseQueue[0]?.type === ResponseType.LANDLORD_REWARD,
    '存活农民收到第二次二选一询问')
handleRespond(rewardState2, fB2.playerId, { action: 'recover' })
assert(fB2.hp === Math.min(fB2.maxHp, survivorHp + 1), '选择回复1点体力')

console.log('[斗地主：强易按目标各限一次]')
{
    // 【强易】文本是“整局游戏每个角色限一次”→ 对每名其他角色各一次，不是整局只发一次。
    // 旧实现写进 usedLimitedSkills 并在 UI 里按限定技变灰，用一次就再也不能对另一名农民发动。
    const qyState = createLandlordMatch('landlord', 1313)
    finishDraft(qyState)
    settleAll(qyState)
    qyState.pendingResponseQueue = []
    qyState.turnPhase = TurnPhase.ACTION
    qyState.activeGeneralIndex = 0
    const qy = qyState.generals[0]
    const qyFarmerA = qyState.generals[1]
    const qyFarmerB = qyState.generals[2]
    qy.hand = [card('qy-pay', BasicCardName.PEACH, CardSuit.HEART, 2)]
    qyFarmerA.hand = [card('qy-a', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    qyFarmerB.hand = [card('qy-b', BasicCardName.PEACH, CardSuit.CLUB, 3)]

    const qyFirst = handleUseSkill(qyState, qy.playerId, {
        skillId: 'doudizhu_qiangyi', targetIndices: [1],
    } as any) as { error?: string } | undefined
    assert(!qyFirst?.error, `强易第一次发动不报错（${qyFirst?.error ?? 'ok'}）`)
    assert(qy.qiangyiUsedSeats?.includes(1) === true, '强易记录目标座位1')
    assert(!qy.usedLimitedSkills.includes('doudizhu_qiangyi'),
        '强易不写进限定技列表（写进去会被 UI 按整局限定技变灰）')
    assert(qyFarmerA.hand.length === 0 && qy.hand.length === 2, '获得目标一张手牌')
    const qyGive = qyState.pendingResponseQueue[0]
    assert(qyGive?.type === ResponseType.SKILL_GIVE_CARDS
        && qyGive.targetGeneralIndex === 0, '获得后进入“交给其一张牌”询问')
    handleRespond(qyState, qy.playerId, { cardIds: ['qy-pay'] } as any)
    assert(qyFarmerA.hand.length === 1, '交回一张牌给目标')

    const qySecond = handleUseSkill(qyState, qy.playerId, {
        skillId: 'doudizhu_qiangyi', targetIndices: [2],
    } as any) as { error?: string } | undefined
    assert(!qySecond?.error, `强易换另一名农民仍可发动（${qySecond?.error ?? 'ok'}）`)
    handleRespond(qyState, qy.playerId, { cardIds: [qy.hand[0].id] } as any)
    const qyThird = handleUseSkill(qyState, qy.playerId, {
        skillId: 'doudizhu_qiangyi', targetIndices: [1],
    } as any) as { error?: string } | undefined
    assert(!!qyThird?.error && qyThird.error.includes('已使用过'),
        `对同一目标重复发动被拒（${qyThird?.error ?? '没有报错'}）`)
    const qyStatUses = ensureBattleStats(qyState).warm.skillUsesByName['强易'] ?? 0
    assert(qyStatUses === 2, `强易两次发动，本局统计记 2 次（实际 ${qyStatUses}）`)
}

console.log('[斗地主：强易拿牌时先触发屯田，再交给其一张牌]')
{
    const qyDeng = createLandlordMatch('landlord', 1314)
    finishDraft(qyDeng)
    settleAll(qyDeng)
    qyDeng.pendingResponseQueue = []
    qyDeng.turnPhase = TurnPhase.ACTION
    qyDeng.activeGeneralIndex = 0
    const lord = qyDeng.generals[0]
    const deng = qyDeng.generals[1]
    deng.generalId = 'dengai'
    // 直接改 generalId 不会失效按对象缓存的技能查询，换一个数组引用触发缓存刷新
    deng.acquiredSkills = []
    deng.hp = deng.maxHp
    lord.hand = [card('qy-deng-pay', BasicCardName.PEACH, CardSuit.HEART, 2)]
    deng.hand = [card('qy-deng-take', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    qyDeng.deck = Array.from({ length: 4 }, (_, i) =>
        card('qy-deng-deck' + i, BasicCardName.ATTACK, CardSuit.HEART, (i % 9) + 1))
    const qyDengUse = handleUseSkill(qyDeng, lord.playerId, {
        skillId: 'doudizhu_qiangyi', targetIndices: [1],
    } as any) as { error?: string } | undefined
    assert(!qyDengUse?.error, `强易对界邓艾发动不报错（${qyDengUse?.error ?? 'ok'}）`)
    assert(deng.hand.length === 0 && lord.hand.length === 2, '强易拿牌瞬间目标已失去手牌')
    const qyDengHead = qyDeng.pendingResponseQueue[0]
    const qyDengNext = qyDeng.pendingResponseQueue[1]
    assert(qyDengHead?.type === ResponseType.SKILL_ACTIVATE_CONFIRM
        && pendingCtx(qyDengHead).skillId === 'dengai_tuntian',
        `拿牌后队头先问屯田（实际 ${queue(qyDeng).join('|')}）`)
    assert(qyDengNext?.type === ResponseType.SKILL_GIVE_CARDS,
        `“交给其一张牌”排在屯田之后（实际 ${queue(qyDeng).join('|')}）`)
    handleRespond(qyDeng, deng.playerId, { action: 'confirm' } as any)
    const qyDengGive = qyDeng.pendingResponseQueue[0]
    assert(qyDengGive?.type === ResponseType.SKILL_GIVE_CARDS
        && qyDengGive.targetGeneralIndex === 0,
        `屯田结算后才问交回牌（实际 ${queue(qyDeng).join('|')}）`)
}

console.log('[斗地主：胜负]')
const overState = createLandlordMatch('farmers', 909)
finishDraft(overState)
assert(!checkGameOver(overState).over, '开局未结束')
overState.generals[0].alive = false
const over1 = checkGameOver(overState)
assert(over1.over && over1.winnerFaction === Faction.COOL, '地主阵亡 → 农民胜')

const overState2 = createLandlordMatch('farmers', 910)
finishDraft(overState2)
overState2.generals[1].alive = false
overState2.generals[2].alive = false
const over2 = checkGameOver(overState2)
assert(over2.over && over2.winnerFaction === Faction.WARM, '两名农民阵亡 → 地主胜')

console.log('[斗地主：地主抓将扣掉队友向技能]')
{
    // 地主没有队友：结姻/资援/仁德/明鉴这类只能给其他角色用的增益在评分里要扣掉
    const allyOnly = [
        { id: 'sunshangxiang_jie', skills: [{ id: 'sunshangxiang_jie_jieyin' }] },
        { id: 'mizhu', skills: [{ id: 'mizhu_ziyuan' }] },
        { id: 'liubei', skills: [{ id: 'liubei_rende' }] },
        { id: 'caorui', skills: [{ id: 'caorui_mingjian' }] },
        { id: 'zhaoyun_jing', skills: [{ id: 'zhaoyun_jiuzhu' }] },
    ]
    for (const def of allyOnly) {
        assert(landlordSeatBonus(def as any) <= -8, `地主对${def.id}的队友向技能扣分`)
    }
    // 不依赖队友的技能不受影响
    const selfOnly = { id: 'zhangfei', skills: [{ id: 'zhangfei_paoxiao' }] }
    assert(landlordSeatBonus(selfOnly as any) === 0, '纯输出技能不扣分')
}

console.log('[斗地主：统一开局钩子与轮次钩子]')
{
    const fixedLandlordState = (ids: string[], seed: number) => {
        const st = createLandlordMatch('landlord', seed, false)
        const defs = ids.map((id) => getGeneralById(id)!)
        st.landlordPick!.pools = defs.map((def) => [def])
        st.landlordPick!.picked = defs.map((def) => def.id)
        setupLandlordPlay(st)
        return st
    }
    const hooks = fixedLandlordState(['yanghu', 'dongzhao', 'zhanghe_jie'], 9115)
    // 地主 4 体力，1 号位首回合摸 2 张；“绥”只记初始 4 张
    assert(hooks.generals[0].huaiyuanSui?.length === 4,
        `怀远：地主初始手牌成为“绥”（实际 ${hooks.generals[0].huaiyuanSui?.length}）`)
    assert(hooks.generals[1].miaolueStarted === true
        && hooks.generals[1].hand.filter((c) => String(c.name) === 'mantian_guohai').length === 2,
        '妙略：斗地主开局获得两张【瞒天过海】')
    assert(hooks.generals[2].qiaobianStartDrawn === true && hooks.generals[2].hand.length === 6,
        `巧变：斗地主开局额外摸两张（实际 ${hooks.generals[2].hand.length} 张）`)

    const roundHooks = fixedLandlordState(['zhaoyun_shan', 'masu_mou', 'huatuo'], 9116)
    assert(roundHooks.pendingResponseQueue.some((p) => pendingCtx(p).skillId === 'masu_mou_chengce'),
        '斗地主第 1 轮开始时触发呈策')
    roundHooks.pendingResponseQueue = []
    roundHooks.turnStartResume = false
    const beforeRound = roundHooks.roundState!.roundNumber
    bumpLandlordRound(roundHooks)
    const ids = roundHooks.pendingResponseQueue.map((p) => pendingCtx(p).skillId)
    assert(roundHooks.roundState!.roundNumber === beforeRound + 1, 'bumpLandlordRound 推进轮号')
    assert(ids.includes('zhaoyun_shan_zhendan_draw'), '斗地主轮结束时触发镇胆')
    assert(ids.includes('masu_mou_chengce'), '斗地主新轮开始时触发呈策')
}

console.log('[选将：场上不重复]')
{
    // 场上出现同一个武将会引出互激死循环（双【盟谟】互顶、双【放权】互顶）。
    // 斗地主的三个席位共用一条「武将已被选走」守卫，这里钉住它——爬塔那边原来就没有。
    const st = createLandlordMatch('landlord', 909091, false, false, undefined, false, true)
    const pool = getLandlordPointPickPool()
    const first = pool[0].id
    const a = landlordPointPick(st, 0, first)
    check('斗地主：地主席点位选成功', !('error' in a), JSON.stringify(a))
    const b = landlordPointPick(st, 1, first)
    check('斗地主：同一武将不能被第二席再选走',
        'error' in b && b.error.includes('已被选走'), JSON.stringify(b))
}

console.log('[斗地主：势桓阶共谋先于跋扈，界孙策保持 4 张并拿到可显示的看破]')
{
    const st = createLandlordMatch('farmers', 1391336887, false, false, undefined, false, true)
    for (const [i, id] of [[0, 'huanjie_shi'], [1, 'sunce_jie'], [2, 'sunjian_shan']] as Array<[number, string]>) {
        landlordPointPick(st, i, id)
    }
    check('斗地主：开局三人各 4 张手牌',
        st.generals.every((g) => g.hand.length === 4),
        JSON.stringify(st.generals.map((g) => g.hand.length)))
    const head = st.pendingResponseQueue[0]
    check('斗地主：势桓阶准备阶段先询问共谋',
        head?.type === ResponseType.SKILL_CHOOSE_TARGET && pendingCtx(head).skillId === 'huanjie_shi_gongmou',
        JSON.stringify(head?.context))
    handleRespond(st, st.generals[0].playerId, { targetIndex: 1 })
    check('斗地主：共谋与界孙策交换 4 张，随后跋扈为势桓阶摸第 5 张',
        st.generals[0].hand.length === 5 && st.generals[1].hand.length === 4 && st.generals[2].hand.length === 4,
        JSON.stringify(st.generals.map((g) => g.hand.length)))
    const sc = st.generals[1]
    check('斗地主：界孙策因共谋获得看破且技能定义可查',
        (sc.acquiredSkills ?? []).includes('wolong_kanpo') && getSkillDefById('wolong_kanpo')?.name === '看破',
        JSON.stringify({ acquired: sc.acquiredSkills, def: getSkillDefById('wolong_kanpo') }))
    const skillFx = (st.fx ?? []).filter((e) => e.kind === 'skill').map((e) => e.skillName)
    check('最近行动：共谋与跋扈的技能发动都进入动作流',
        skillFx.includes('共谋') && skillFx.includes('跋扈'), JSON.stringify(skillFx))
}

console.log('[斗地主：奇策/族荀攸奇策按多方信息选择转化锦囊]')
{
    // 修复前 AI 只把奇策当【决斗】，且要求手牌≥2 + 杀数足够（种子 1391336887 势桓阶回合末只剩一张【杀】时永不发动）；
    // 也不能固定成某一种牌——这里用多组场面验证 AI 会分别选顺/拆/决斗/群伤/桃园/借刀，且候选表同时包含多种锦囊。
    const qiceBoard = (seed: number, hand: Card[], warmHands: Card[][], skillId = 'xunyou_qice') => {
        const s = buildMatch(['caocao', 'sunquan', 'sunjian_shan'], ['huanjie_shi', 'guojia', 'machao'], seed)
        s.generals.forEach((g: any) => { g.hand = []; g.equip = {}; g.judgeZone = []; g.alive = true; g.hp = g.maxHp })
        const self = s.generals[0]
        self.acquiredSkills = [skillId]
        self.hand = hand
        s.activeGeneralIndex = 0
        s.activePlayerFaction = Faction.COOL
        s.attackUsedThisTurn = 99 // 出杀次数已用尽，避免 AI 直接把这张【杀】打出去，测的是奇策本身
        s.generals[3].hand = warmHands[0] ?? []
        s.generals[4].hand = warmHands[1] ?? []
        s.generals[5].hand = warmHands[2] ?? []
        s.deck = Array.from({ length: 20 }, (_, i) => card(`qice-dk${i}`, BasicCardName.DODGE, CardSuit.HEART, (i % 12) + 1))
        return s
    }
    const qiceProbe = (s: any) => {
        aiPlayOne(s, AI_PLAYER_ID, true)
        const keys = ((aiState.collectedPlayOptions ?? []) as Array<{ key?: unknown }>).map((o) => String(o.key))
        aiState.collectedPlayOptions = null
        aiPlayOne(s, AI_PLAYER_ID, false)
        aiRespond(s, AI_PLAYER_ID)
        const log = s.log.map((l: any) => String(l.text ?? '')).join('\n')
        return { keys, log }
    }
    const mkSlash = (id: string) => card(id, BasicCardName.ATTACK, CardSuit.SPADE, 5)
    const mkDodge = (id: string) => card(id, BasicCardName.DODGE, CardSuit.HEART, 5)

    // A：距离 1 的敌人有牌 → 顺（其余敌人手里都有杀，决斗命中率低）
    const a = qiceProbe(qiceBoard(1391336887, [mkSlash('qice-a')],
        [[mkSlash('xa1'), mkSlash('xa2')], [mkDodge('ya1'), mkSlash('ya2')],
            [mkDodge('za1'), mkSlash('za2'), mkSlash('za3')]]))
    check('奇策：手牌仅 1 张【杀】也进入候选表，且同时评估顺/拆/决斗/无中（不再只当【决斗】）',
        a.keys.includes('skill:qice:steal') && a.keys.includes('skill:qice:dismantle')
        && a.keys.includes('skill:qice:duel') && a.keys.includes('skill:qice:draw_two'), JSON.stringify(a.keys))
    check('奇策：距离 1 的敌人有牌时优先【顺手牵羊】', a.log.includes('视为使用顺手牵羊'), a.log)

    // A2：族荀攸的百出奇策共用同一套候选评估
    const az = qiceProbe(qiceBoard(1391336888, [mkSlash('qice-az')],
        [[mkSlash('xaz1'), mkSlash('xaz2')], [mkDodge('yaz1'), mkSlash('yaz2')],
            [mkDodge('zaz1'), mkSlash('zaz2'), mkSlash('zaz3')]], 'xunyou_zu_qice'))
    check('族荀攸奇策：同样按场面选锦囊，不只固定【决斗】',
        az.log.includes('视为使用顺手牵羊') && az.keys.includes('skill:qice:dismantle'), az.log)

    // B：顺的距离外有牌、近处敌人手里有杀 → 拆（不能用断言固定为“顺手牵羊”）
    const b = qiceProbe(qiceBoard(1391336889, [mkSlash('qice-b')],
        [[mkSlash('tb1'), mkSlash('tb2'), mkSlash('tb3'), mkSlash('tb4')],
            [mkSlash('ub1'), mkSlash('ub2'), mkSlash('ub3'), mkSlash('ub4')], []]))
    check('奇策：顺不到时改为【过河拆桥】', !b.keys.includes('skill:qice:steal')
        && b.keys.includes('skill:qice:dismantle') && b.log.includes('视为使用过河拆桥'), b.log)

    // C：单个残血敌人且手里没有牌 → 决斗必中，用来补刀集火
    const cs = qiceBoard(1391336890, [mkSlash('qice-c')], [[], [], []])
    cs.generals[5].hp = 1
    const c = qiceProbe(cs)
    check('奇策：敌方空手残血时用【决斗】集火补刀', c.log.includes('视为使用决斗'), c.log)

    // D：多名敌人残血且空手 → 南蛮/万箭群伤
    const ds = qiceBoard(1391336891, [mkSlash('qice-d')], [[], [], []])
    ds.generals[3].hp = 1
    ds.generals[4].hp = 1
    ds.generals[5].hp = 1
    const d = qiceProbe(ds)
    check('奇策：多名残血敌人时选【南蛮入侵】/【万箭齐发】群伤',
        c.keys.length > 0 && d.keys.includes('skill:qice:barbarians') && d.keys.includes('skill:qice:arrows')
        && (d.log.includes('视为使用南蛮入侵') || d.log.includes('视为使用万箭齐发')), d.log)

    // E：己方三人受伤、敌人满血且手里有杀 → 桃园结义巩固优势
    const es = qiceBoard(1391336892, [mkSlash('qice-e')],
        [[mkSlash('te1'), mkSlash('te2'), mkSlash('te3'), mkSlash('te4')],
            [mkSlash('ue1'), mkSlash('ue2'), mkSlash('ue3'), mkSlash('ue4')], []])
    es.generals[0].hp = 2
    es.generals[1].hp = 1
    es.generals[2].hp = 2
    const e = qiceProbe(es)
    check('奇策：己方多人受伤且敌方满血时选【桃园结义】', e.log.includes('视为使用桃园结义'), e.log)

    // F：远处敌人持连弩、攻击范围内有残血敌人；己方血线低到不能群伤 → 借刀杀人
    const fs = qiceBoard(1391336893, [mkSlash('qice-f')],
        [[mkDodge('tf1'), mkSlash('tf2'), mkSlash('tf3'), mkSlash('tf4')],
            [mkDodge('uf1'), mkSlash('uf2'), mkSlash('uf3'), mkSlash('uf4')],
            [mkDodge('vf1'), mkSlash('vf2'), mkSlash('vf3'), mkSlash('vf4')]])
    fs.generals[1].hp = 1
    fs.generals[2].hp = 1
    fs.generals[3].equip.weapon = {
        id: 'qice-crossbow', name: EquipmentCardName.CROSSBOW, suit: CardSuit.CLUB, value: 1,
        category: CardCategory.EQUIPMENT, equipSlot: 'weapon',
    } as any
    fs.generals[4].hp = 1
    const f = qiceProbe(fs)
    check('奇策：敌人带武器且可借刀打伤害/卸距离时选【借刀杀人】',
        f.keys.includes('skill:qice:borrow_sword') && f.log.includes('视为使用借刀杀人'), f.log)
}

console.log('[斗地主：驱虎拼点赢后 AI 可选目标里没有敌人时，不误伤队友]')
{
    // 种子 1390499082：界荀彧拼点赢界黄盖后，界黄盖攻击范围内只有两名农民（候选 [农民一, 界荀彧]）。
    // 修复前 AI 按候选顺序取第一个，把 1 血队友直接打濒死；应按「敌人 > 自己 > 队友」选目标。
    const st = createLandlordMatch('landlord', 1390499082, false)
    const defs = ['huanggai_jie', 'huatuo', 'xunyu'].map((id) => getGeneralById(id)!)
    st.landlordPick!.pools = defs.map((def) => [def])
    st.landlordPick!.picked = defs.map((def) => def.id)
    setupLandlordPlay(st)
    st.pendingResponseQueue = []
    st.turnStartResume = false
    const [opp, mate, xy] = st.generals
    opp.hp = 5; opp.maxHp = 5
    mate.hp = 1; mate.maxHp = 3
    xy.hp = 2; xy.maxHp = 3
    xy.hand = [card('qh-dd-x', BasicCardName.ATTACK, CardSuit.HEART, 13)]
    opp.hand = [card('qh-dd-o', BasicCardName.ATTACK, CardSuit.SPADE, 2)]
    const xyCard = xy.hand[0]
    const oppCard = opp.hand[0]
    pindianStart(st, xy, opp, 'xunyu_quhu_skill', '驱虎')
    // 双方拼点牌已由玩家/拼点选牌询问选定，直接结算
    st.pendingResponseQueue = []
    resolvePindian(st, xyCard, oppCard)
    const ask = st.pendingResponseQueue[0]
    const cands = ((ask?.context as any)?.candidateIndices as number[]) ?? []
    check('斗地主·驱虎：候选包含队友与界荀彧自己，不含拼点对象',
        pendingCtx(ask).skillId === 'xunyu_quhu_damage' && cands.includes(1) && cands.includes(2) && !cands.includes(0),
        JSON.stringify(cands))
    aiRespond(st, xy.playerId)
    check('斗地主·驱虎：没有敌人可选时让界黄盖打界荀彧自己，而不是 1 血队友',
        xy.hp === 1 && mate.hp === 1 && opp.hp === 5,
        JSON.stringify({ xy: xy.hp, mate: mate.hp, opp: opp.hp, log: st.log.slice(-3).map((l: any) => l.text) }))
}

finishChecks('斗地主检查')
