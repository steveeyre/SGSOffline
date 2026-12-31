/**
 * 检查脚本共用的断言、对局夹具与退出处理。
 *
 * 各检查文件以前各写一份 `check` / `assert`（两种输出格式、三种退出方式），
 * 这里统一为一种实现：失败计数集中在这里，结束时调用 finishChecks() 决定退出码。
 *
 * 夹具（card / buildMatch / findPending / queue / buildBench）同理：曾经 12 个文件
 * 各抄一份 `card()`、8 个文件各抄一份 `build()`，改一处口径要改十几遍。
 * 各文件用 `buildMatch as build` 这类别名导入，调用处保持不变。
 */
import { BasicCardName, CardCategory, CardSuit, Faction, GamePhase, SeatRole, TrickCardName, TurnPhase } from 'sgsoffline-shared'
import type { GameState } from 'sgsoffline-shared'
import { ensureBattleStats } from '../src/engine/combat-stats'
import { createGeneralInstance } from '../src/engine/game-state'
import { getGeneralById } from '../src/engine/generals'
import { AI_PLAYER_ID, createLocalMatch, HUMAN_PLAYER_ID } from '../src/engine/local-match'
import { pendingCtx } from '../src/engine/pending-context'
// 结算层必须先求值，下面才能登记响应表与技能包（规则 A 只扫 src，checks 侧允许桶引用）
import '../src/engine/game-actions'
import { initGameActions } from '../src/engine/game-actions/lifecycle'

// 全部引擎用例共用：先装配响应表与技能包，再做任何断言
initGameActions()

export let failures = 0

export function check(name: string, ok: boolean, detail?: unknown): void {
    if (ok) {
        console.log(`  ok   ${name}`)
        return
    }
    failures++
    console.log(`  FAIL ${name}`)
    if (detail !== undefined) console.log('       ', detail)
}

/** 与 check 同义：按“断言”组织的检查文件使用 */
export function assert(cond: boolean, label: string, detail?: unknown): void {
    check(label, cond, detail)
}

export function finishChecks(label: string): void {
    if (failures > 0) {
        console.log(`\n${label}失败 ${failures} 项`)
        process.exit(1)
    }
    console.log(`\n${label}全部通过`)
}

/** 造一张牌；extra 用来补技能需要的字段 */
export function card(
    id: string,
    name: any,
    suit: CardSuit | string,
    value: number,
    category: any = CardCategory.BASIC,
    extra: any = {},
): any {
    return { id, name, suit, value, category, ...extra }
}

/**
 * 3v3 对局夹具：aiIds 坐冷方、humanIds 坐暖方，人类方处于出牌阶段、空牌堆。
 * 先手方与当前行动武将都指向暖方第一个武将（即 generals[aiIds.length]）。
 */
export function buildMatch(humanIds: string[], aiIds: string[], seed = 7): GameState {
    const state = createLocalMatch(Faction.WARM, seed)
    state.phase = GamePhase.PLAYING
    state.turnPhase = TurnPhase.ACTION
    state.deck = []
    // 真实对局的首个回合开始就会把 turnSerial 置 1；夹具不设会让 `x === state.turnSerial`
    // 在字段未初始化（同样是 undefined）时误命中
    state.turnSerial = 1
    // 轮次序号故意与 roundState.roundNumber（1）取不同值，实现取错字段时断言才会红
    state.roundSerial = 0
    const roles: any[] = [SeatRole.FLANK_A, SeatRole.COMMANDER, SeatRole.FLANK_B]
    state.generals = [
        ...aiIds.map((id, i) => createGeneralInstance(getGeneralById(id)!, AI_PLAYER_ID, Faction.COOL, roles[i])),
        ...humanIds.map((id, i) => createGeneralInstance(getGeneralById(id)!, HUMAN_PLAYER_ID, Faction.WARM, roles[i])),
    ]
    state.activeGeneralIndex = aiIds.length
    state.activePlayerFaction = Faction.WARM
    state.roundState = { roundNumber: 1, firstMover: Faction.WARM, currentActionStep: 3 }
    state.log = []
    state.pendingResponseQueue = []
    ensureBattleStats(state)
    return state
}

/** 强制阵容的陪练池：互相之间与目标武将都不重复，够凑 1 名目标 + 2 名队友 + 3 名对手 */
const FORCED_BENCH = ['liubei', 'zhangfei', 'zhenji', 'sunquan', 'caocao', 'guojia', 'machao', 'huatuo', 'xiahoudun']

/**
 * 点将夹具：目标武将只在暖方出现，冷方取另一组陪练。
 *
 * 以前探针与 `_audit --generals` 都把同一套三名武将塞进双方（场上出现同一个武将），
 * 于是双 SP鲁肃【盟谟】互顶、双刘禅互放权这类镜像死循环会被记成「技能 bug」。
 * 真实对局里 `localPickGeneral` 已经拒绝重复选将，夹具必须守同一条口径。
 */
export function forcedLineup(generalId: string, seat: 'commander' | 'flank' = 'commander'): { warm: string[]; cool: string[] } {
    const pool = FORCED_BENCH.filter((id) => id !== generalId)
    const mates = pool.slice(0, 2)
    const foes = pool.slice(2, 5)
    if (!getGeneralById(generalId) || mates.length !== 2 || foes.length !== 3) {
        throw new Error(`强制阵容缺少武将：${generalId}`)
    }
    const warm = seat === 'commander' ? [generalId, mates[0], mates[1]] : [mates[0], generalId, mates[1]]
    return { warm, cool: [...foes] }
}

/** 找出当前挂在队列里的某个技能询问 */
export const findPending = (state: any, skillId: string) =>
    state.pendingResponseQueue.find((p: any) => pendingCtx(p).skillId === skillId)

/** 待响应队列的简短描述，失败输出里用来看卡在哪一步 */
export const queue = (state: any) =>
    state.pendingResponseQueue.map((p: any) => p.type + '/' + (pendingCtx(p).skillId ?? ''))

/**
 * AI 决策基准对局：固定阵容（张飞/孙权/华佗 对 曹操/甄姬/马超），
 * 牌堆全是闪、曹操手牌固定一刀一闪一桃一无中。prefix 用来区分各基准的牌 id。
 */
export function buildBench(seed: number, prefix = 'bench'): GameState {
    const state = createLocalMatch(Faction.WARM, seed)
    state.phase = GamePhase.PLAYING
    state.turnPhase = TurnPhase.ACTION
    state.turnSerial = 1
    // 轮次序号故意与 roundState.roundNumber（1）取不同值，实现取错字段时断言才会红
    state.roundSerial = 0
    const roles: any[] = [SeatRole.FLANK_A, SeatRole.COMMANDER, SeatRole.FLANK_B]
    state.generals = [
        ...['zhangfei', 'sunquan', 'huatuo'].map((id, i) =>
            createGeneralInstance(getGeneralById(id)!, AI_PLAYER_ID, Faction.COOL, roles[i])),
        ...['caocao', 'zhenji', 'machao'].map((id, i) =>
            createGeneralInstance(getGeneralById(id)!, HUMAN_PLAYER_ID, Faction.WARM, roles[i])),
    ]
    state.activeGeneralIndex = 0
    state.activePlayerFaction = Faction.WARM
    state.roundState = { roundNumber: 1, firstMover: Faction.WARM, currentActionStep: 3 }
    state.log = []
    state.deck = Array.from({ length: 30 }, (_, i) =>
        card(prefix + '-d' + i, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    state.generals[0].hand = [
        card(prefix + '-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card(prefix + '-dodge', BasicCardName.DODGE, CardSuit.DIAMOND, 6),
        card(prefix + '-peach', BasicCardName.PEACH, CardSuit.HEART, 3),
        card(prefix + '-draw', TrickCardName.DRAW_TWO, CardSuit.HEART, 8, CardCategory.TRICK),
    ]
    return state
}
