/**
 * 探针：信念层「敌方手里可能有桃」在规则层是否真的改得出「先拆顺再杀」。
 *
 *   SGS_BUNDLE_SUFFIX=probe node scripts/run-engine-checks.mjs checks/engine/_belief-peach-probe.ts
 *
 * 摆一个本回合能打死的局面：AI（cool，出牌阶段，张飞）手牌 = 【过河拆桥】+【杀】，
 * 敌方 1 血；敌方手牌都是背面暗牌（猜不出具体牌，只能按公开信息后验 P(桃)）。
 * 打印信念层各数值、规则层候选分与 chosen，开关 `belief_peach_guard` 开/关各跑一遍。
 */
import { BasicCardName, CardCategory, CardSuit, EquipSlot, EquipmentCardName, Faction, GamePhase, TrickCardName, TurnPhase } from 'sgsoffline-shared'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { aiPlayOne, takePlayTrace } from '../../src/engine/local-ai'
import { aiState } from '../../src/engine/local-ai-state'
import { loadPatchBank } from '../../src/engine/ai-variant'
import { enemyTeamPeachChance, likelyPeachHolders, saveChance, seatBelief } from '../../src/engine/ai-belief'
import { poolView } from '../../src/engine/ai-memory'
import { getAttackRange } from '../../src/engine/game-state'
import { buildMatch as build, card } from '../harness'

function setup(opts: { focusHand: number; mateHand: number; prefix: string }): any {
    // buildMatch(humanIds, aiIds)：warm（index 3..5）= 人类位，cool（0..2）= AI
    const s: any = build(['caocao', 'zhenji', 'guojia'], ['zhangfei', 'sunquan', 'huatuo'], 7001)
    s.phase = GamePhase.PLAYING
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.pendingResponseQueue = []
    s.discard = []
    s.log = []
    s.attackUsedThisTurn = 0
    s.slashUsedThisTurn = 0
    for (const g of s.generals) {
        g.hand = []
        g.equip = {} as any
        g.judgeZone = []
    }
    s.generals[0].hand = [
        card(`${opts.prefix}-dismantle`, TrickCardName.DISMANTLE, CardSuit.CLUB, 3, CardCategory.TRICK),
        card(`${opts.prefix}-slash`, BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ]
    // 麒麟弓（攻击范围 5）让 0 号位够得着所有敌人：3v3 站位下 0→3 距离为 3
    s.generals[0].equip = {
        weapon: card(`${opts.prefix}-bow`, EquipmentCardName.KYLIN_BOW, CardSuit.HEART, 5, CardCategory.EQUIPMENT,
            { equipSlot: EquipSlot.WEAPON, attackRange: 5 }),
    } as any
    // 敌方 3 号（集火目标）1 血；5 号（队友）也留一堆暗牌
    s.generals[3].hp = 1
    const hiddenKinds: any[] = [BasicCardName.DODGE, BasicCardName.DODGE, BasicCardName.ATTACK, BasicCardName.PEACH]
    for (let i = 0; i < opts.focusHand; i++) {
        s.generals[3].hand.push(card(`${opts.prefix}-f${i}`, hiddenKinds[i % hiddenKinds.length], CardSuit.DIAMOND, (i % 9) + 1))
    }
    for (let i = 0; i < opts.mateHand; i++) {
        s.generals[5].hand.push(card(`${opts.prefix}-m${i}`, BasicCardName.DODGE, CardSuit.DIAMOND, (i % 9) + 1))
    }
    // 牌堆：把剩余牌凑满一个真牌堆的量级（一张桃已经“在敌方暗牌里”，牌堆里不能再露桃面）
    s.deck = Array.from({ length: 120 }, (_, i) =>
        card(`${opts.prefix}-d${i}`, BasicCardName.DODGE, CardSuit.DIAMOND, (i % 9) + 1))
    return s
}

function run(label: string, opts: { focusHand: number; mateHand: number }, guard: boolean): void {
    const patch = { id: 'probe-bpg', rules: [], experiments: { belief_peach_guard: true } }
    loadPatchBank(guard ? { warm: patch, cool: patch } : null)
    const s = setup({ ...opts, prefix: `${label}-${guard ? 'on' : 'off'}` })
    const pool = poolView(s, AI_PLAYER_ID)
    console.log(`\n=== ${label} ｜ focus手牌=${opts.focusHand} 队友手牌=${opts.mateHand} ｜ belief_peach_guard=${guard ? 'on' : 'off'} ===`)
    console.log(`  pool: unseen=${pool.unseen} leftPeach=${pool.left('peach')} peachRate=${pool.rate('peach').toFixed(3)}`)
    for (const i of [3, 4, 5]) {
        const b = seatBelief(s, AI_PLAYER_ID, i)
        console.log(`  seat${i}: hand=${b.handSize} pPeach=${b.pPeach.toFixed(3)} pDodge=${b.pDodge.toFixed(3)} pSlash=${b.pSlash.toFixed(3)} expectedPeach=${b.expectedPeach.toFixed(2)}`)
    }
    console.log(`  saveChance(3)=${saveChance(s, AI_PLAYER_ID, 3).toFixed(3)}  enemyTeamPeach=${enemyTeamPeachChance(s, AI_PLAYER_ID).toFixed(3)}`)
    console.log(`  holders=${JSON.stringify(likelyPeachHolders(s, AI_PLAYER_ID).map((h) => ({ i: h.index, p: Number(h.pPeach.toFixed(3)), n: h.handSize })))}`)
    for (const i of [3, 4, 5]) {
        console.log(`  seat${i}: inRange=${getAttackRange(s.generals[0], s.generals[i], s.generals).inRange}`)
    }
    aiState.collectedPlayOptions = null
    aiPlayOne(s, AI_PLAYER_ID, true)
    const trace: any = takePlayTrace()
    const list = (aiState.collectedPlayOptions ?? []) as Array<{ key: string; score: number; act?: any }>
    aiState.collectedPlayOptions = null
    loadPatchBank(null)
    const sorted = [...list].sort((a, b) => b.score - a.score)
    const chosen = trace?.candidates?.find((c: any) => c.chosen)
    console.log(`  chosen=${chosen?.key ?? sorted[0]?.key} targets=${JSON.stringify(chosen?.targetIndices ?? sorted[0]?.act?.targetIndices ?? [])}`)
    console.log(`  top: ${sorted.slice(0, 6).map((o) => `${o.key}:${Math.round(o.score)}${o.act?.targetIndices ? JSON.stringify(o.act.targetIndices) : ''}`).join(' | ')}`)
    for (const o of sorted.slice(0, 2)) console.log(`    raw ${o.key}: ${JSON.stringify(o)}`)
}

for (const opts of [
    { focusHand: 3, mateHand: 0 },
    { focusHand: 1, mateHand: 5 },
    { focusHand: 4, mateHand: 4 },
]) {
    const label = `f${opts.focusHand}m${opts.mateHand}`
    for (const guard of [false, true]) run(label, opts, guard)
}
