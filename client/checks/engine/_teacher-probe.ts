/**
 * 决策级探针：全知视野（teacher_vision）在「知道对方手里有桃」的局面上到底改不改得动选择？
 *
 *   node scripts/run-engine-checks.mjs checks/engine/_teacher-probe.ts
 *
 * 背景（docs/design/ai-strength-roadmap.md §9 的遗留问题）：
 *   teacher_vision 的 200 局成对 A/B 是 51.5%（p=0.57），两种解释分不清——
 *   到底是「学生没学会老师」，还是「老师自己在全知下也没改出该有的那一手」。
 *   本探针取后者：不跑整局，只摆一个一步决策——
 *
 *     AI（cool，出牌阶段，张飞）：手牌 = 【过河拆桥】+【杀】（可选再加一张【无中生有】）
 *     敌方（warm，1 血 1 手牌）：手牌 = 【桃】（背面暗牌，学生看不到）
 *
 *   学生视角该先拆（赌它那张是桃）再杀；全知老师知道那就是桃，更应该先拆。
 *   对比 teacher_vision 开/关下 AI 选了什么、规则层分差多少、有没有真的进宏动作搜索。
 *
 * 对照组：敌方那张手牌换成【闪】（全知也拿不到桃子信息）——两次都不该有差别。
 */
import { BasicCardName, CardCategory, CardSuit, Faction, GamePhase, TrickCardName, TurnPhase } from 'sgsoffline-shared'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { aiPlayOne, takePlayTrace } from '../../src/engine/local-ai'
import { aiState } from '../../src/engine/local-ai-state'
import { loadPatchBank } from '../../src/engine/ai-variant'
import { buildMatch as build, card } from '../harness'

function setup(hidden: 'peach' | 'dodge', withDraw: boolean, prefix: string): any {
    // buildMatch(humanIds, aiIds)：暖方（index 3..5）= 人类位，冷方（0..2）= AI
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
        card(`${prefix}-dismantle`, TrickCardName.DISMANTLE, CardSuit.CLUB, 3, CardCategory.TRICK),
        ...(withDraw ? [card(`${prefix}-draw`, TrickCardName.DRAW_TWO, CardSuit.HEART, 8, CardCategory.TRICK)] : []),
        card(`${prefix}-slash`, BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ]
    // 敌方 1 血、1 张背面手牌（桃 / 闪）
    s.generals[3].hp = 1
    s.generals[3].hand = [
        hidden === 'peach'
            ? card(`${prefix}-hidden`, BasicCardName.PEACH, CardSuit.HEART, 4)
            : card(`${prefix}-hidden`, BasicCardName.DODGE, CardSuit.DIAMOND, 4),
    ]
    // 牌堆全是闪：拆完再杀，对方手里那张已经没了，不会摸到新的闪
    s.deck = Array.from({ length: 24 }, (_, i) =>
        card(`${prefix}-d${i}`, BasicCardName.DODGE, CardSuit.DIAMOND, (i % 9) + 1))
    return s
}

interface ProbeResult {
    chosen: string
    top: Array<{ key: string; score: number }>
    search: string
}

function probe(hidden: 'peach' | 'dodge', withDraw: boolean, teacher: boolean): ProbeResult {
    const patch = { id: 'probe-tv', rules: [], experiments: { teacher_vision: true } }
    loadPatchBank(teacher ? { warm: patch, cool: patch } : null)
    const s = setup(hidden, withDraw, `${hidden}-${withDraw ? 'draw' : 'plain'}-${teacher ? 'on' : 'off'}`)
    aiState.collectedPlayOptions = null
    aiPlayOne(s, AI_PLAYER_ID, true)
    const trace: any = takePlayTrace()
    const opts = (aiState.collectedPlayOptions ?? []) as Array<{ key: string; score: number }>
    aiState.collectedPlayOptions = null
    loadPatchBank(null)
    const sorted = [...opts].sort((a, b) => b.score - a.score)
    const chosen = trace?.candidates?.find((c: any) => c.chosen)?.key
        ?? sorted[0]?.key ?? '(none)'
    return {
        chosen,
        top: sorted.slice(0, 8).map((o) => ({ key: o.key, score: Math.round(o.score) })),
        search: trace?.search ? `${trace.search.tier} base=${trace.search.baseKey ?? '-'}` : '未进入搜索',
    }
}

for (const withDraw of [false, true]) {
    for (const hidden of ['peach', 'dodge'] as const) {
        console.log(`\n=== 手牌=${withDraw ? '拆+无中+杀' : '拆+杀'} ｜ 敌方暗牌=${hidden === 'peach' ? '桃' : '闪'} ===`)
        for (const teacher of [false, true]) {
            const r = probe(hidden, withDraw, teacher)
            console.log(`  teacher_vision=${teacher ? 'on ' : 'off'} → chosen=${r.chosen} ｜ 搜索=${r.search}`)
            console.log(`    top: ${r.top.map((o) => `${o.key}:${o.score}`).join(' | ')}`)
        }
    }
}
