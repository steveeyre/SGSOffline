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
import { comprehensiveScoresOf, highlightChipsOf, highlightFactionOf } from '../../src/pages/gameover-score'
import { ensureBattleStats, recordDamage, recordDraws, recordKill, seatStatsSnapshot } from '../../src/engine/combat-stats'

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

// ── F. 综合评分：满分 100，按全场相对最高值归一化，不看绝对数值 ──
{
    const seats = [
        { seat: 0, kills: 4, damageToEnemy: 12, healing: 2, assists: 5, selfDraws: 3, skillUses: 8 },
        { seat: 1, kills: 1, damageToEnemy: 8, healing: 6, assists: 8, selfDraws: 4, skillUses: 12 },
        { seat: 2, kills: 0, damageToEnemy: 0, healing: 0, assists: 0, selfDraws: 0, skillUses: 0 },
    ]
    const scores = comprehensiveScoresOf(seats)
    check('综合评分：满分 100 且不为负',
        Object.values(scores).every((score) => score >= 0 && score <= 100) && scores[0] > 50,
        scores)
    const scaled = comprehensiveScoresOf(seats.map((s) => ({
        ...s,
        kills: s.kills * 10,
        damageToEnemy: s.damageToEnemy * 10,
        healing: s.healing * 10,
        assists: s.assists * 10,
        selfDraws: s.selfDraws * 10,
        skillUses: s.skillUses * 10,
    })))
    check('综合评分：数值整体放大 10 倍后评分不变（不看绝对数值）',
        JSON.stringify(scores) === JSON.stringify(scaled), { scores, scaled })
    const solo = comprehensiveScoresOf([seats[0]])
    check('综合评分：全场唯一有贡献的座位拿满 100 分', solo[0] === 100, solo)
    check('综合评分：全零数据为 0 分',
        comprehensiveScoresOf([{ seat: 0, kills: 0, damageToEnemy: 0, healing: 0, assists: 0, selfDraws: 0, skillUses: 0 }])[0] === 0,
        'zero')
    const outputOnly = comprehensiveScoresOf([
        { seat: 0, kills: 4, damageToEnemy: 15, healing: 0, assists: 0, selfDraws: 0, skillUses: 0 },
        { seat: 1, kills: 0, damageToEnemy: 2, healing: 12, assists: 12, selfDraws: 6, skillUses: 50 },
    ])
    check('综合评分：纯输出武将不需要回复也能拿满分',
        outputOnly[0] === 100 && outputOnly[1] < 100, outputOnly)
    const skillA = comprehensiveScoresOf([
        { seat: 0, kills: 2, damageToEnemy: 10, healing: 0, assists: 2, selfDraws: 1, skillUses: 0 },
        { seat: 1, kills: 0, damageToEnemy: 4, healing: 2, assists: 3, selfDraws: 2, skillUses: 0 },
    ])
    const skillB = comprehensiveScoresOf([
        { seat: 0, kills: 2, damageToEnemy: 10, healing: 0, assists: 2, selfDraws: 1, skillUses: 999 },
        { seat: 1, kills: 0, damageToEnemy: 4, healing: 2, assists: 3, selfDraws: 2, skillUses: 1 },
    ])
    check('综合评分：技能发动不计分（改次数不影响分数）',
        JSON.stringify(skillA) === JSON.stringify(skillB), { skillA, skillB })
}

// ── E2. 高光武将卡只展示关键表现，不再显示综合得分 ──
{
    const page = readFileSync(join(process.cwd(), 'src', 'pages', 'GameOverPage.tsx'), 'utf8')
    const css = readFileSync(join(process.cwd(), 'src', 'pages', 'GameOverPage.css'), 'utf8')
    check('结算页高光武将不再显示综合得分，只保留关键表现',
        !page.includes('mvp-score')
        && !page.includes('mvpScore')
        && !css.includes('.mvp-score')
        && page.includes('aria-label="关键表现"')
        && page.includes('mvpChips.map('),
        'GameOverPage.tsx / GameOverPage.css')

    // 高光卡的关键表现必须是该武将本人的座位结果，不能取阵营汇总；座位账本要和阵营统计同口径
    {
        const st: any = finishedMatch()
        st.battleStats = undefined
        const landlord = st.generals[3]
        const teammate = st.generals[4]
        const enemy = st.generals[0]
        recordDamage(st, landlord, enemy, 3)
        recordDamage(st, teammate, enemy, 4)
        recordKill(st, landlord, enemy)
        recordDraws(st, landlord, 7, 0)
        const seat = seatStatsSnapshot(st)
        const side = ensureBattleStats(st)
        check('座位统计与阵营统计同口径：本人伤害/过牌/击杀不被摊薄也不汇总他人',
            seat[3].damageToEnemy === 3 && seat[4].damageToEnemy === 4
            && side.warm.damageToEnemy === 7
            && seat[3].kills === 1 && side.warm.kills === 1
            && seat[3].selfDraws === 7 && side.warm.selfDraws === 7,
            { seat3: seat[3], seat4: seat[4], side: side.warm })
    }
    // 主线程 AI 一步在 Worker 克隆局面上结算后 Object.assign 回原局面；
    // 座位账本必须活在后局面本体里，否则 Worker 里打出的伤害/击杀/过牌会只进阵营不进座位。
    {
        const st: any = finishedMatch()
        st.battleStats = undefined
        const landlord = st.generals[3]
        const enemy = st.generals[0]
        recordDamage(st, landlord, enemy, 3)
        recordKill(st, landlord, enemy)
        recordDraws(st, landlord, 5, 0)
        const cloned = structuredClone(st) as any
        // Worker 在克隆体上继续结算：再打出 4 点伤害、击杀一次、过牌 4 张
        recordDamage(cloned, cloned.generals[3], cloned.generals[0], 4)
        recordKill(cloned, cloned.generals[3], cloned.generals[0])
        recordDraws(cloned, cloned.generals[3], 4, 0)
        Object.assign(st, cloned)
        const snap = seatStatsSnapshot(st)
        check('座位账本随 GameState 序列化：Worker 克隆后继续结算仍与阵营统计同口径',
            snap[3]?.damageToEnemy === 7 && ensureBattleStats(st).warm.damageToEnemy === 7
            && snap[3]?.kills === 2 && ensureBattleStats(st).warm.kills === 2
            && snap[3]?.selfDraws === 9 && ensureBattleStats(st).warm.selfDraws === 9,
            { seat3: snap[3], side: ensureBattleStats(st).warm })
    }
    const highlightChips = highlightChipsOf({ kills: 2, damageToEnemy: 9, assists: 0, selfDraws: 26 })
    check('高光武将关键表现：不展示 0 值项，只保留亮点',
        !highlightChips.some((c) => c.label === '补牌')
        && highlightChips.map((c) => `${c.label}=${c.value}`).join(',') === '击杀=2,对敌伤害=9,过牌=26',
        highlightChips)
    check('结算页高光武将使用本人座位统计与亮点过滤',
        page.includes('const mvpStats = mvpPersonal')
        && !page.includes('mvpStatsOf(')
        && page.includes('highlightChipsOf(mvpStats)'),
        'GameOverPage.tsx')
}

// ── G. 玩家战败时高光武将取胜方，而不是败方自己 ──
{
    check('高光候选阵营：玩家战败时切到胜方，获胜/无胜方时仍取我方',
        highlightFactionOf(Faction.WARM, Faction.COOL) === Faction.COOL
            && highlightFactionOf(Faction.COOL, Faction.WARM) === Faction.WARM
            && highlightFactionOf(Faction.WARM, Faction.WARM) === Faction.WARM
            && highlightFactionOf(Faction.WARM, null) === Faction.WARM,
        'highlightFactionOf 没有按胜方切换候选阵营')

    const page = readFileSync(join(process.cwd(), 'src', 'pages', 'GameOverPage.tsx'), 'utf8')
    check('结算页高光武将按胜方阵营筛选，并以胜方身份展示（不再标「本方核心」）',
        page.includes('highlightFactionOf(myFaction, winnerFaction)')
            && page.includes('g.faction === mvpFaction')
            && page.includes('{mvpSideText} · 本局高光武将')
            && !page.includes('本方核心'),
        'GameOverPage.tsx 仍只从 myFaction 取高光武将，或败北时仍标成「本方核心」')
}

finishChecks('结算结果存档')
