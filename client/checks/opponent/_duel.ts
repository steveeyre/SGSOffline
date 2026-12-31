// @ts-nocheck
/**
 * 冻结陪练 vs 当前版：同一张状态机上两套引擎各自出招。
 *
 * 为什么两份引擎能在同一个进程里对打：引擎是「状态对象 → 状态对象」的纯函数集合，
 * 状态是普通对象，谁算出来的都能喂给对方。不需要跨进程序列化，只要按
 * 「这一招归哪一方」把调用分给对应版本：
 *   - 冻结快照（陪练）= 由 `frozenIsHuman` 决定坐玩家位还是 AI 位；
 *   - 另一侧 = 当前工作树。
 *
 * 两个必须做对的细节：
 *   1. **同一个种子跑两盘，双方换座位**。`HUMAN_PLAYER_ID` 这一侧本身有约 +7pp 的
 *      座位优势（同引擎 40 局对照是 17:23），单盘数据会把座位优势算进版本强弱里。
 *      换座位后座位优势在配对里相互抵消，才是版本差。
 *   2. **武将池取两份引擎的交集**。新版本新增的武将旧引擎没有技能结算，混进去测的
 *      就不是「版本强弱」，而是「旧引擎不认识技能」。交集上限 400 出头，够用。
 *
 * 双方都跑 `--fast`（关掉推演类搜索）：搜索路径有采样，跨版本没法保证可复现。
 *
 * 用法（client 根目录）：
 *   node scripts/run-engine-checks.mjs checks/opponent/_duel.ts
 * 环境变量：
 *   SGS_DUEL_SEEDS  种子个数，默认 60（每个种子打两盘换座位 = 120 局）
 *   SGS_DUEL_SEED   起始种子，默认 7000
 *   SGS_DUEL_SAME=1 两侧都用当前引擎（座位偏差对照，应当接近 50%）
 *   SGS_DUEL_DEBUG=1 卡死时打印局面
 */
import { Faction, GamePhase } from 'sgsoffline-shared'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID, createLocalMatch } from '../../src/engine/local-match'
import { checkAndOpenNegateWindow, negateWindowTimeout, processAutoExecutePending } from '../../src/engine/game-actions'
import { initGameActions } from '../../src/engine/game-actions/lifecycle'
import {
    aiAct as cuActRaw,
    aiOwnsPending as cuOwnsPending,
    aiRespond as cuRespondRaw,
    takeDiscardTrace,
    takePlayTrace,
    takeRespondTrace,
    takeSkillTrace,
} from '../../src/engine/local-ai'
import { loadPatchBank as cuLoadPatchBank, variantStats as cuVariantStats } from '../../src/engine/ai-variant'
import { BRAWL_POOL_IDS as CU_POOL, getGeneralPool } from '../../src/engine/generals'
import { checkGameOver } from '../../src/engine/game-state'
import { resumeStalledTurn } from '../../src/engine/turn-manager'

// 冻结快照（旧版本）：它内部的相对 import 指向那一份副本，不是当前工作树
import {
    aiAct as fzActRaw,
    aiOwnsPending as fzOwnsPending,
    aiRespond as fzRespondRaw,
    takePlayTrace as fzTakePlay,
    takeRespondTrace as fzTakeRespond,
    takeSkillTrace as fzTakeSkill,
    takeDiscardTrace as fzTakeDiscard,
} from '../../.batch/opponents/v0-2026-12-15/src/engine/local-ai'
import { initGameActions as fzInitGameActions } from '../../.batch/opponents/v0-2026-12-15/src/engine/game-actions/lifecycle'
import { loadPatchBank as fzLoadPatchBank } from '../../.batch/opponents/v0-2026-12-15/src/engine/ai-variant'
import { BRAWL_POOL_IDS as FZ_POOL } from '../../.batch/opponents/v0-2026-12-15/src/engine/generals'

const seedCount = Number(process.env.SGS_DUEL_SEEDS ?? 60)
const startSeed = Number(process.env.SGS_DUEL_SEED ?? 7000)
const AB = process.env.SGS_DUEL_AB === '1'
const SAME_ENGINE = AB || process.env.SGS_DUEL_SAME === '1' || process.argv.includes('--same')
const DEBUG = process.env.SGS_DUEL_DEBUG === '1'
const MAX_STEPS = 4000
const MAX_ROUNDS = 200

const FAST_OFF = {
    macro_pimc: false, play_rollout: false, value_prior: false,
    respond_rollout: false, negate_rollout: false,
} as any
// 当前侧可额外打开的默认关实验（冻结侧永远保持 FAST_OFF，旧规则电脑不变）。
// SGS_DUEL_EXPERIMENTS=rule-all 打开全部在 fast 档有实际效果的规则/信念/留牌开关；
// 也可以用逗号分隔指定单个实验名。搜索类开关（macro/rollout/ismcts/leaf_* 等）在
// fast 档不会被调用，要测它们需另走完整搜索档，避免这里误以为已覆盖。
const RULE_ALL = [
    'value_prior', 'belief_calibrate', 'belief_ml_calib', 'belief_peach_guard',
    'suit_density_judge', 'dodge_hold_face', 'evidence_decay', 'keep_aggro',
    'keep_ctx_play', 'pay_intent', 'junk_line_70', 'focus_finish_first',
    'peach_keep_team', 'negate_posterior',
]
const expRaw = (process.env.SGS_DUEL_EXPERIMENTS ?? '').trim()
const extraNames = expRaw === 'rule-all' ? RULE_ALL
    : expRaw.split(',').map((s) => s.trim()).filter(Boolean)
const EXTRA = Object.fromEntries(extraNames.map((name) => [name, true])) as any
{
    const cuErrors = cuLoadPatchBank({
        warm: { id: 'duel-warm', rules: [], experiments: { ...FAST_OFF, ...EXTRA } },
        cool: { id: 'duel-cool', rules: [], experiments: { ...FAST_OFF, ...EXTRA } },
    })
    const fzErrors = fzLoadPatchBank({
        warm: { id: 'duel-warm', rules: [], experiments: FAST_OFF },
        cool: { id: 'duel-cool', rules: [], experiments: FAST_OFF },
    })
    if (cuErrors.length || fzErrors.length) {
        console.error('补丁校验失败：', cuErrors, fzErrors)
        process.exit(2)
    }
}
if (extraNames.length) console.error(`[duel] 当前侧实验：${extraNames.join(', ')}`)
initGameActions()
fzInitGameActions()

const hitTotals: Record<string, number> = {}
function loadCuPatchForSide(treatmentFaction: Faction | null): void {
    const expFor = (faction: Faction) => ({
        ...FAST_OFF,
        ...(treatmentFaction === faction ? EXTRA : {}),
    })
    const errors = cuLoadPatchBank({
        warm: { id: 'duel-warm', rules: [], experiments: expFor(Faction.WARM) },
        cool: { id: 'duel-cool', rules: [], experiments: expFor(Faction.COOL) },
    })
    if (errors.length) throw new Error(`补丁校验失败：${errors.join('; ')}`)
}
function collectCuHits(): void {
    const rules = cuVariantStats().rules
    for (const [key, value] of Object.entries(rules)) {
        hitTotals[key] = (hitTotals[key] ?? 0) + value
    }
}

function drain(): void {
    takePlayTrace(); takeRespondTrace(); takeSkillTrace(); takeDiscardTrace()
    fzTakePlay(); fzTakeRespond(); fzTakeSkill(); fzTakeDiscard()
}

/** 只保留两份引擎都认识的武将；不够 16 个用确定性洗牌补满 */
function restrictPool(state: any, seed: number): void {
    // 必须同时改 poolVersion：建武将时按 id 回查「本局武将池」的定义，
    // 池里塞了当前池没有的 id 就查不到定义，hp/maxHp 会变成 undefined/NaN，
    // 弃牌阶段上限算不出来，整局停在 discard 阶段（实测症状）。
    state.poolVersion = 'brawl'
    const shared = new Set(CU_POOL.filter((id: string) => FZ_POOL.includes(id)))
    let rng = seed >>> 0
    const next = () => {
        rng = (rng + 0x6d2b79f5) >>> 0
        let t = rng
        t = Math.imul(t ^ (t >>> 15), t | 1)
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
    // pickState.pool 装的是 GeneralDefinition 对象，不是 id
    const idOf = (entry: any) => (typeof entry === 'string' ? entry : entry?.id)
    const picked = state.pickState.pool.filter((entry: any) => shared.has(idOf(entry)))
    const used = new Set(picked.map(idOf))
    const rest = [...shared].filter((id) => !used.has(id))
    // 补位必须拿完整武将定义（maxHp/hp 都在里面），只给 id 会建出体力 NaN 的武将
    const template = new Map<string, any>()
    for (const def of getGeneralPool('brawl')) template.set(def.id, def)
    while (picked.length < 16 && rest.length) {
        const i = Math.floor(next() * rest.length)
        const id = rest.splice(i, 1)[0]
        picked.push(template.get(id) ?? { id })
    }
    state.pickState.pool = picked
}

type StepOutcome = 'continue' | 'acted' | 'stuck'

function makeStep(frozenIsHuman: boolean) {
    return (state: any): StepOutcome => {
        processAutoExecutePending(state)
        checkAndOpenNegateWindow(state)
        if (state.negateWindow) {
            // 无懈窗口两侧各问一次；顺序固定为 HUMAN 位在前，与自对弈一致
            const humanEngine = frozenIsHuman && !SAME_ENGINE ? 'fz' : 'cu'
            const actOf = (engine: string, pid: string) =>
                engine === 'fz' ? fzActRaw(state, pid) : cuActRaw(state, pid)
            const first = humanEngine === 'fz' && !SAME_ENGINE
                ? actOf('fz', HUMAN_PLAYER_ID)
                : actOf('cu', HUMAN_PLAYER_ID)
            const second = humanEngine !== 'fz' && !SAME_ENGINE
                ? actOf('fz', AI_PLAYER_ID)
                : actOf('cu', AI_PLAYER_ID)
            if (!first && !second) negateWindowTimeout(state)
            return 'continue'
        }
        if (state.phase === GamePhase.PLAYING && state.pendingResponseQueue.length > 0) {
            // 待响应归哪一方，就由那一方的引擎决定；顺序：先冻结方再当前方
            const sides: Array<[string, string]> = SAME_ENGINE
                ? [['cu', HUMAN_PLAYER_ID], ['cu', AI_PLAYER_ID]]
                : [[frozenIsHuman ? 'fz' : 'cu', HUMAN_PLAYER_ID], [frozenIsHuman ? 'cu' : 'fz', AI_PLAYER_ID]]
            for (const [engine, pid] of sides) {
                const owns = engine === 'fz' ? fzOwnsPending(state, pid) : cuOwnsPending(state, pid)
                if (!owns) continue
                const ok = engine === 'fz' ? fzRespondRaw(state, pid) : cuRespondRaw(state, pid)
                return ok ? 'acted' : 'stuck'
            }
            return 'stuck'
        }
        const order: Array<[string, string]> = SAME_ENGINE
            ? [['cu', HUMAN_PLAYER_ID], ['cu', AI_PLAYER_ID]]
            : [[frozenIsHuman ? 'fz' : 'cu', HUMAN_PLAYER_ID], [frozenIsHuman ? 'cu' : 'fz', AI_PLAYER_ID]]
        for (const [engine, pid] of order) {
            const ok = engine === 'fz' ? fzActRaw(state, pid) : cuActRaw(state, pid)
            if (ok) return 'acted'
        }
        return 'stuck'
    }
}

interface Leg {
    seed: number
    frozenFaction: string
    frozenIsHuman: boolean
    winner: string
    currentWon: boolean | null
    steps: number
    ok: boolean
}

function playLeg(seed: number, frozenFaction: Faction, frozenIsHuman: boolean): Leg {
    // 同引擎 A/B：冻结位改当对照侧，另一侧（处理侧）挂 EXTRA，两侧换座位抵消偏差
    if (AB) {
        const treatment = frozenFaction === Faction.WARM ? Faction.COOL : Faction.WARM
        loadCuPatchForSide(treatment)
    }
    // 第一个参数是「HUMAN_PLAYER_ID 坐哪一方」：冻结版不坐玩家位时，玩家位归当前版
    const humanFaction = frozenIsHuman
        ? frozenFaction
        : (frozenFaction === Faction.WARM ? Faction.COOL : Faction.WARM)
    const state: any = createLocalMatch(humanFaction, seed, false)
    restrictPool(state, seed)
    const step = makeStep(frozenIsHuman)
    let steps = 0
    let winner = 'draw'
    let ok = true
    for (; steps < MAX_STEPS; steps += 1) {
        if (state.phase === GamePhase.PLAYING) {
            const over = checkGameOver(state)
            if (over.over) { winner = over.winnerFaction ?? 'draw'; break }
            if ((state.roundState?.roundNumber ?? 0) > MAX_ROUNDS) { winner = 'draw'; break }
        }
        if (state.phase === GamePhase.GAME_OVER) {
            winner = checkGameOver(state).winnerFaction ?? 'draw'
            break
        }
        const outcome = step(state)
        drain()
        if (outcome === 'stuck') {
            if (resumeStalledTurn(state)) continue
            if (DEBUG) {
                console.log('--- STUCK ---', JSON.stringify({
                    phase: state.phase, turnPhase: state.turnPhase,
                    active: state.activeGeneralIndex, faction: state.activePlayerFaction,
                    pending: state.pendingResponseQueue?.[0]?.type ?? 'none',
                    negate: !!state.negateWindow,
                    generals: state.generals.map((g: any) => `${g.generalId}/${g.faction}/hp${g.hp}/max${g.maxHp}/${g.hand.length}手`),
                }))
            }
            ok = false
            winner = 'stuck'
            break
        }
    }
    if (AB) collectCuHits()
    const currentWon = winner === 'draw' || winner === 'stuck' ? null : winner !== frozenFaction
    return { seed, frozenFaction, frozenIsHuman, winner, currentWon, steps, ok }
}

const legs: Leg[] = []
const summary: any = {
    seeds: seedCount,
    legs: seedCount * 2,
    startSeed,
    opponent: 'v0-2026-12-15',
    mode: AB ? '同引擎 A/B（处理侧 vs 对照侧）' : SAME_ENGINE ? '同引擎对照' : '冻结版 vs 当前版',
    poolIntersection: CU_POOL.filter((id: string) => FZ_POOL.includes(id)).length,
    currentWins: 0, frozenWins: 0, draws: 0, broken: 0, steps: 0,
    avgSteps: 0, currentWinRate: 0,
    experimentsOn: extraNames,
}

for (let i = 0; i < seedCount; i += 1) {
    const seed = startSeed + i
    // 每个种子打两盘：冻结版坐暖方 / 坐冷方，座位与先手都被配对抵消
    legs.push(playLeg(seed, Faction.WARM, true))
    legs.push(playLeg(seed, Faction.COOL, false))
}

for (const leg of legs) {
    if (!leg.ok) summary.broken += 1
    else if (leg.currentWon === null) summary.draws += 1
    else if (leg.currentWon) summary.currentWins += 1
    else summary.frozenWins += 1
    summary.steps += leg.steps
}
summary.avgSteps = Math.round(summary.steps / legs.length)
const decided = summary.currentWins + summary.frozenWins
summary.currentWinRate = decided ? Number((summary.currentWins / decided * 100).toFixed(1)) : 0
summary.experimentHits = AB ? hitTotals : cuVariantStats().rules
console.log(JSON.stringify({ summary, legs }, null, 2))