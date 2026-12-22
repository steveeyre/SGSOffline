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
import { createDeck165 } from '../../../src/engine/cards'
import { checkGameOver } from '../../../src/engine/game-state'
import { ensureBattleStats } from '../../../src/engine/combat-stats'
import { getGeneralById, getGeneralPool } from '../../../src/engine/generals'
import { dealDamage, handleRespond, handleUseSkill } from '../../../src/engine/game-actions'
import { continueTurnFromJudge, resumeStalledTurn } from '../../../src/engine/turn-manager'
import { aiLandlordDraft, buildLandlordPools, getLandlordGeneralPool, getLandlordPointPickPool, landlordSeatBonus } from '../../../src/modes/FightTheLandlord/landlord-draft'
import { createLandlordMatch, landlordPickGeneral, landlordPointPick, type LandlordSide } from '../../../src/modes/FightTheLandlord/landlord-match'
import { assert, card, check, finishChecks, queue } from '../../harness'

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
const deck = createDeck165('tongshuai161', false)
assert(deck.length === 160, `关闭加强版开关的统一牌堆 160 张（实际 ${deck.length}）`)
assert(createDeck165('tongshuai161').length === 172, '打开「牌堆优化」后 172 张（含 5 宝物 + 5 毒 + 2 EX 锦囊）')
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
assert(state.generals[1].playerId === state.generals[2].playerId, '两名农民由同一玩家控制')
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

finishChecks('斗地主检查')
