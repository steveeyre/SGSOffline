/**
 * 第八十九批：界刘谌【战绝】运行期修复与 AI：
 * 修复前：刘谌在战绝决斗中自己受伤时只摸 1 张（攻略口径自己一张+受伤角色一张=2 张）且计数只 +1；
 * AI 在已摸 2 张时（第 3 次仍合法）被 `<2` 门槛挡住；目标先按威胁选再拒手牌>2；
 * 手里只剩桃/闪/无懈且局势不紧急时仍把防御牌全押出去。
 */
import { BasicCardName, CardSuit, Faction, ResponseType, TrickCardName, TurnPhase } from 'sgsoffline-shared'
import { handleRespond } from '../../src/engine/game-actions'
import { runZhanJueSkill } from '../../src/engine/game-actions/card-play-tail'
import { listPlayOptions, runPlayOption } from '../../src/engine/local-ai'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks } from '../harness'
import '../../src/engine/local-ai'

console.log('[第八十九批：界刘谌【战绝】]')

function prep(aiIds: string[], enemyIds: string[], seed: number) {
    const s = build(enemyIds, aiIds, seed)
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = seed
    s.roundSerial = 1
    s.pendingResponseQueue = []
    s.discard = []
    s.log = []
    for (const g of s.generals) {
        g.hp = g.maxHp; g.hand = []; g.erCards = []; g.judgeZone = []
        g.equip = {} as any
        g.skillsUsedThisTurn = []
        g.zhanjueDrawnThisPhase = 0
    }
    return s
}

// 1. 战绝决斗中刘谌自己受伤：自己一张 + 受伤角色一张 = 摸两张，并如实计数
{
    const s = prep(['liuchen', 'sunquan', 'liubei'], ['zhangfei', 'machao', 'lvmeng_jie'], 129001)
    const owner = s.generals[0]
    owner.hp = 4
    s.deck = [
        card('zj-d1', BasicCardName.DODGE, CardSuit.HEART, 1),
        card('zj-d2', BasicCardName.PEACH, CardSuit.HEART, 2),
        card('zj-d3', BasicCardName.ATTACK, CardSuit.CLUB, 3),
    ] as any
    s.pendingResponseQueue = [{
        type: ResponseType.ATTACK_DUEL,
        targetGeneralIndex: 0,
        context: {
            initiatorGeneralIndex: 0,
            duelTargetIndex: 3,
            requiredAttacks: 1,
            attacksReceived: 0,
            zhanjueUserIndex: 0,
        },
    } as any]
    const res = handleRespond(s, owner.playerId, { action: 'decline' } as any) as any
    check('战绝：刘谌在决斗中自己受伤也摸 2 张（修复前只摸 1 张）',
        !(res && res.error) && owner.hand.length === 2 && owner.zhanjueDrawnThisPhase === 2,
        { res, hand: owner.hand.map(c => c.name), count: owner.zhanjueDrawnThisPhase, log: s.log.slice(-4) })
}

// 2. 战绝对手受伤：双方各摸一张，刘谌计数 +1
{
    const s = prep(['liuchen', 'sunquan', 'liubei'], ['zhangfei', 'machao', 'lvmeng_jie'], 129002)
    const owner = s.generals[0]
    const foe = s.generals[3]
    s.deck = [
        card('zj-e1', BasicCardName.DODGE, CardSuit.HEART, 1),
        card('zj-e2', BasicCardName.PEACH, CardSuit.HEART, 2),
    ] as any
    s.pendingResponseQueue = [{
        type: ResponseType.ATTACK_DUEL,
        targetGeneralIndex: 3,
        context: {
            initiatorGeneralIndex: 0,
            duelTargetIndex: 3,
            requiredAttacks: 1,
            attacksReceived: 0,
            zhanjueUserIndex: 0,
        },
    } as any]
    const res = handleRespond(s, foe.playerId, { action: 'decline' } as any) as any
    check('战绝：对手受伤时使用者与受伤角色各摸一张、计数 +1',
        !(res && res.error) && owner.hand.length === 1 && foe.hand.length === 1
        && owner.zhanjueDrawnThisPhase === 1,
        { res, ownerHand: owner.hand.length, foeHand: foe.hand.length, count: owner.zhanjueDrawnThisPhase })
}

// 3. AI：已摸 2 张（第 3 次仍合法）应报价战绝
{
    const s = prep(['liuchen', 'sunquan', 'liubei'], ['zhangfei', 'machao', 'lvmeng_jie'], 129003)
    const owner = s.generals[0]
    owner.hp = 4
    owner.hand = [card('zj-ai1', BasicCardName.ATTACK, CardSuit.CLUB, 2)] as any
    owner.zhanjueDrawnThisPhase = 2
    s.generals[3].hand = [
        card('zj-foe1', BasicCardName.DODGE, CardSuit.HEART, 4),
        card('zj-foe2', BasicCardName.DODGE, CardSuit.DIAMOND, 5),
    ] as any
    const opts = listPlayOptions(s, AI_PLAYER_ID)
    check('战绝 AI：已摸 2 张时第 3 次仍报价（修复前被 <2 门槛挡住）',
        opts.some((o: any) => String(o.key ?? o.id ?? '').includes('zhanjue')),
        opts.map((o: any) => o.key ?? o.id))
}

// 4. AI：优先打无手牌/最易击杀目标（而不是被高威胁满手牌目标吸走）
{
    const s = prep(['liuchen', 'sunquan', 'liubei'], ['zhangfei', 'machao', 'lvmeng_jie'], 129004)
    const owner = s.generals[0]
    owner.hp = 4
    owner.hand = [card('zj-ai2', BasicCardName.ATTACK, CardSuit.CLUB, 2)] as any
    s.generals[3].hand = [
        card('zj-hi1', BasicCardName.DODGE, CardSuit.HEART, 4),
        card('zj-hi2', BasicCardName.PEACH, CardSuit.DIAMOND, 5),
    ] as any
    s.generals[4].hand = [
        card('zj-m1', BasicCardName.DODGE, CardSuit.HEART, 4),
        card('zj-m2', BasicCardName.PEACH, CardSuit.DIAMOND, 5),
    ] as any
    s.generals[5].hand = []
    const opts = listPlayOptions(s, AI_PLAYER_ID)
    const opt = opts.find((o: any) => String(o.key ?? o.id ?? '').includes('zhanjue'))
    check('战绝 AI：有可选目标时报价', !!opt, opts.map((o: any) => o.key ?? o.id))
    if (opt) {
        runPlayOption(s, AI_PLAYER_ID, opt.id)
        const nw = (s as any).negateWindow
        check('战绝 AI：优先锁定无手牌/最易击杀目标',
            nw?.trickCardName === TrickCardName.DUEL && nw?.trickTargetIndex === 5,
            { card: nw?.trickCardName, target: nw?.trickTargetIndex })
    }
}

// 5. AI：优势且手里只剩桃/闪/无懈时不押防御牌硬开战绝
{
    const s = prep(['liuchen', 'sunquan', 'liubei'], ['zhangfei', 'machao', 'lvmeng_jie'], 129005)
    const owner = s.generals[0]
    owner.hp = 4
    owner.hand = [card('zj-def1', BasicCardName.PEACH, CardSuit.HEART, 3)] as any
    for (const idx of [3, 4, 5]) {
        s.generals[idx].hand = [
            card(`zj-df${idx}a`, BasicCardName.DODGE, CardSuit.HEART, 4),
            card(`zj-df${idx}b`, BasicCardName.PEACH, CardSuit.DIAMOND, 5),
        ] as any
    }
    const opts = listPlayOptions(s, AI_PLAYER_ID)
    check('战绝 AI：满血优势只剩桃时不押防御开战绝（修复前仍报价）',
        !opts.some((o: any) => String(o.key ?? o.id ?? '').includes('zhanjue')),
        opts.map((o: any) => o.key ?? o.id))
}

// 6. 战绝合法入口：保留原技能目标选择与无手牌报错
{
    const s = prep(['liuchen', 'sunquan', 'liubei'], ['zhangfei', 'machao', 'lvmeng_jie'], 129006)
    const owner = s.generals[0]
    owner.hand = []
    const empty = runZhanJueSkill(s, owner, '界刘谌', [s.generals[3]]) as any
    check('战绝：无手牌不能发动', !!empty && /没有手牌/.test(String(empty.error)), empty)
    owner.hand = [card('zj-ok', BasicCardName.ATTACK, CardSuit.SPADE, 7)] as any
    s.pendingResponseQueue = []
    ;(s as any).negateWindow = undefined
    const ok = runZhanJueSkill(s, owner, '界刘谌', [s.generals[3]]) as any
    const nw2 = (s as any).negateWindow
    check('战绝：有手牌可对敌对目标发动并进入决斗/无懈窗口',
        !(ok && ok.error) && owner.hand.length === 0
        && nw2?.trickCardName === TrickCardName.DUEL
        && nw2?.trickTargetIndex === 3,
        { ok, negate: nw2?.trickCardName, target: nw2?.trickTargetIndex,
            hand: owner.hand.length })
}

finishChecks('第八十九批：界刘谌【战绝】')