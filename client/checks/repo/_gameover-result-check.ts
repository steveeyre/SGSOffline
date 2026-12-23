/**
 * 结算页「刷新后胜利变败北」的回归断言（CHANGELOG F-320）。
 *
 * 根因：结算页的胜负来自 zustand store 的 `myFaction` / `winnerFaction`，而 store 是纯内存态；
 * 终局时 resume 存档又被 `clearResumeSave()` 立刻清掉。刷新后两者都为空，
 * `isWin = winnerFaction === myFaction` 恒为 false —— 赢下的那局刷新一次就显示「💀 败北」。
 *
 * 修法：终局落一份结果存档（`LAST_RESULT_KEY`），结算页在 store 为空时从它兜底。
 * 断言守三件事：
 *  - 没打过 / 存档版本过期时读出 null（不能把上一局或旧契约的胜负当成这一局）；
 *  - 写完能原样读回 myFaction 与 winnerFaction，我方获胜时复算 isWin === true（修复前这条必红）；
 *  - clearLastResult 之后读到 null（开新局要清干净）。
 */
import { Faction } from 'sgsoffline-shared'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { buildMatch, card, check, finishChecks } from '../harness'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import {
    LAST_RESULT_KEY,
    LAST_RESULT_VERSION,
    clearLastResult,
    getLastResult,
    recordLastResult,
} from '../../src/engine/match-result'
import { BasicCardName, CardSuit, GameMode } from 'sgsoffline-shared'

// Node 里没有 localStorage：给 safeStorage() 一个内存实现
const mem = new Map<string, string>()
const stub = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => { mem.set(k, v) },
    removeItem: (k: string) => { mem.delete(k) },
    clear: () => mem.clear(),
    key: (i: number) => [...mem.keys()][i] ?? null,
    get length() { return mem.size },
}
;(globalThis as unknown as { localStorage: unknown }).localStorage = stub

const build = buildMatch

/** 我方（暖色）已把冷色打光的终局局面 */
const finishedMatch = () => {
    const s: any = build(['sunquan', 'huatuo', 'guanping_jie'], ['guojia', 'zhenji', 'xiahoudun'], 901)
    s.turnPhase = 'action'
    s.activeGeneralIndex = 3
    s.generals[3].hand = [card('go-c1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    return s
}

// ── A. 没打过时不能凭空给出一个胜负 ──
mem.clear()
check('结算存档：没有存档时读出 null', getLastResult() === null, getLastResult())

// ── B. 我方获胜写入后，刷新（=重新读）仍是我方获胜 ──
{
    const s = finishedMatch()
    s.players = { ...(s.players ?? {}), [HUMAN_PLAYER_ID]: { ...(s.players?.[HUMAN_PLAYER_ID] ?? {}), faction: Faction.WARM } }
    recordLastResult(s, Faction.WARM, { seed: 4821, mode: GameMode.CLASSIC, hotseat: false, myFaction: Faction.WARM })
    const saved = getLastResult()
    check('结算存档：写完后能读回', !!saved, mem.has(LAST_RESULT_KEY))
    check('结算存档：读回我方阵营', saved?.myFaction === Faction.WARM, saved?.myFaction)
    check('结算存档：读回胜方', saved?.winnerFaction === Faction.WARM, saved?.winnerFaction)
    // 与 GameOverPage 的 isWin 同一条公式：刷新后必须仍然是胜利
    const isWin = !saved?.hotseat && saved?.winnerFaction != null && saved?.winnerFaction === saved?.myFaction
    check('结算存档：刷新后复算仍为胜利', isWin === true, { isWin, hotseat: saved?.hotseat })
    check('结算存档：带回了终局局面（统计表要用）', (saved?.state?.generals?.length ?? 0) === 6,
        saved?.state?.generals?.length)
}

// ── C. 版本过期的存档不能被当成这一局 ──
{
    const raw = JSON.parse(mem.get(LAST_RESULT_KEY)!)
    mem.set(LAST_RESULT_KEY, JSON.stringify({ ...raw, version: LAST_RESULT_VERSION + 1 }))
    check('结算存档：版本过期读出 null', getLastResult() === null, getLastResult()?.version)
}

// ── D. 开新局要清干净 ──
{
    const s = finishedMatch()
    recordLastResult(s, Faction.COOL, { seed: 4822, mode: GameMode.CLASSIC, hotseat: false, myFaction: Faction.WARM })
    check('结算存档：可被下一局覆盖', getLastResult()?.winnerFaction === Faction.COOL, getLastResult()?.winnerFaction)
    clearLastResult()
    check('结算存档：clearLastResult 后读出 null', getLastResult() === null, mem.has(LAST_RESULT_KEY))
}

// ── E. 结算页底部按钮：去斑驳贴图、改干净墨漆/朱砂渐层（深色不发白） ──
{
    const css = readFileSync(join(process.cwd(), 'src', 'pages', 'GameOverPage.css'), 'utf8')
    check('结算页按钮不使用斑驳贴图/颗粒噪点（改干净墨漆渐层）',
        css.includes('.gameover-page .btn::after')
        && css.includes('rgba(74, 59, 39, 0.98) 0%, rgba(43, 34, 22, 0.98) 50%')
        && css.includes('.gameover-page .btn-primary')
        && css.includes('.gameover-page .btn-secondary')
        && !css.includes('paper-fiber')
        && !css.includes('seal-mottle'),
        'GameOverPage.css 仍引用纸纤维/印泥斑驳贴图或缺少干净墨漆规则')
}

finishChecks('结算结果存档')
