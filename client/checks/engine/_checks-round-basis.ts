/**
 * 轮次记账常驻：`state.roundSerial` 必须由引擎自己在「每名存活角色各行动一次」后 +1。
 *
 * 为什么单独测这个（F-447 的教训）：
 *   - F-446 曾把 `roundState.roundNumber` 当成「每轮」，理由是「身份局从不动它」。
 *     实际上 `turn-manager.ts:141` 有 `rs.roundNumber++`（`rs` 是 `state.roundState` 的别名），
 *     当初只 grep 字面量 `roundState.roundNumber` 才漏掉。
 *   - 更麻烦的是：大量技能断言用 `s.roundSerial = 3` 或 `s.roundState = { roundNumber: 3 }`
 *     来「模拟换轮」。这种写法测的是「字段相等比较」，测不到「轮号到底会不会涨」，
 *     所以实现取错字段（取 roundNumber）时照样全绿。
 *
 * 这条检查用真实的 `runTurnStart` 走一圈，把「轮号由引擎产生」这件事钉死：
 * 谁把 `turn-start-phase.ts` 的 roundSeen 记账改坏，这里立刻红。
 */
import '../../src/engine/game-actions'
import { runTurnStart } from '../../src/engine/turn-start-phase'
import { buildMatch as build, check, finishChecks } from '../harness'

/** 让引擎按座位顺序真实推进：`turns` 个回合。每次都走 turn-start-phase 的完整记账 */
function runTurns(s: any, turns: number): void {
    const seats = s.generals.filter((g: any) => g.alive).length
    for (let i = 0; i < turns; i++) {
        s.activeGeneralIndex = i % seats
        s.pendingResponseQueue = []
        runTurnStart(s)
    }
}

// ── 一轮 = 每名存活角色各行动一次；轮到「已经行动过的人」时才 +1 ──
{
    const s: any = build(['liubei', 'guanyu', 'zhangfei'], ['caocao', 'guojia', 'zhenji'])
    const seats = s.generals.filter((g: any) => g.alive).length
    const start = s.roundSerial ?? 0
    const startRoundNumber = s.roundState?.roundNumber

    runTurns(s, seats)
    check('轮次：每人各行动一次（第一圈）时还不涨轮号', (s.roundSerial ?? 0) === start,
        `roundSerial=${s.roundSerial} roundSeen=${JSON.stringify(s.roundSeen)}`)
    check('轮次：第一圈结束时 roundSeen 已记满所有存活座位',
        (s.roundSeen ?? []).length === seats,
        `roundSeen=${JSON.stringify(s.roundSeen)} / seats=${seats}`)

    runTurns(s, 1)
    check('轮次：轮到已经行动过的人时 roundSerial +1', (s.roundSerial ?? 0) === start + 1,
        `${start} -> ${s.roundSerial}`)
    check('轮次：+1 后 roundSeen 从当前座位重新开始',
        (s.roundSeen ?? []).length === 1,
        `roundSeen=${JSON.stringify(s.roundSeen)}`)
    check('轮次：roundState.roundNumber 不跟着这个节奏走（两者不是一回事）',
        (s.roundState?.roundNumber ?? 0) === (startRoundNumber ?? 0),
        `roundNumber ${startRoundNumber} -> ${s.roundState?.roundNumber}，roundSerial ${start} -> ${s.roundSerial}`)
}

// ── 再跑一轮，确认是稳定 +1，不是偶然 ──
{
    const s: any = build(['sunquan', 'huatuo', 'zhouyu'], ['lvbu', 'diaochan', 'xiahoudun'])
    const seats = s.generals.filter((g: any) => g.alive).length
    const base = s.roundSerial ?? 0
    runTurns(s, seats * 2 + 1)
    check('轮次：连续两圈后 roundSerial 恰好 +2', (s.roundSerial ?? 0) === base + 2,
        `${base} -> ${s.roundSerial}`)
}

finishChecks('轮次记账（roundSerial 由引擎推进）')