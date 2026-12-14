/**
 * 应答决策审计（只观测，不改决策）。
 *
 * 出牌阶段那把 A/B 尺子测不到应答期：`RespondTrace.candidates` 只有 `key`/`score`，没有可重放的
 * `act`，所以「该不该出闪/该不该接杀」这类决策没法离线比较。补 `act` 要给 80 处 `push` 逐条
 * 补 payload，属于长尾工程——动手前先用现成遥测回答一个更便宜的问题：**应答期的规则层到底有多稳**。
 *
 * 两个指标：
 * - `swapped` 率：应答期前瞻（`RespondSearch`）推翻规则层选择的比例。高 → 规则层在应答期常错，
 *   值得为它补一整套可重放的 act。
 * - 险胜率：「做 vs 不做」两条候选的分差 < 10 的比例。高 → 多数决策靠猜，同样是补 act 的理由。
 *
 * 两项都低时结论相反：应答期不是瓶颈，补 act 只是给一把没有靶子的尺子加刻度。
 */
import { Faction } from 'sgsoffline-shared'
import '../../src/engine/local-ai'
import { loadPatchBank } from '../../src/engine/ai-variant'
import { runSelfPlayGame } from '../../src/engine/selfplay'
import type { GeneralPoolVersion } from '../../src/engine/generals'
import type { RespondTrace } from '../../src/engine/local-ai-play'

function readArg(name: string): string | undefined {
    const argv = process.argv.slice(2)
    const eq = argv.find((arg) => arg.startsWith(`--${name}=`))
    if (eq) return eq.slice(name.length + 3)
    const at = argv.indexOf(`--${name}`)
    if (at >= 0) {
        const next = argv[at + 1]
        if (next !== undefined && !next.startsWith('--')) return next
    }
    return undefined
}

function positiveInt(name: string, fallback: number): number {
    const raw = readArg(name)
    if (raw === undefined) return fallback
    const value = Number(raw)
    if (!Number.isInteger(value) || value <= 0) {
        console.error(`--${name} 需为正整数`)
        process.exit(2)
    }
    return value
}

const from = Number(readArg('from') ?? 2000)
const count = positiveInt('count', 10)
const pool = (readArg('pool') ?? 'brawl') as GeneralPoolVersion
/** 险胜门槛：两条候选分差小于这个数就算「几乎靠猜」 */
const CLOSE_MARGIN = Number(readArg('close') ?? 10)

// 关掉全部搜索（同 `--fast` 口径）。应答期前瞻（`respond_rollout`）是每次响应都跑多世界推演，
// 单局就会从 3 秒涨到 5 分钟以上——用它统计 swapped 率不是这个工具该干的事。
// 本工具量的是**规则分自己有没有区分度**（两条候选差几分），那不需要搜索。
const experiments = {
    macro_pimc: false, play_rollout: false, value_prior: false,
    respond_rollout: false, negate_rollout: false,
}
loadPatchBank({
    warm: { id: 'respond-audit', rules: [], experiments },
    cool: { id: 'respond-audit', rules: [], experiments },
})

interface Tally {
    n: number
    withChoices: number
    close: number
    medium: number
    wide: number
    /** 候选最多能到几条：4 条以上说明这个 pending 有真正的多选，不是「做/不做」 */
    multi: number
}

const byType = new Map<string, Tally>()
const blank = (): Tally => ({ n: 0, withChoices: 0, close: 0, medium: 0, wide: 0, multi: 0 })
const total = blank()
const closeKeys: string[] = []

for (let offset = 0; offset < count; offset++) {
    runSelfPlayGame(from + offset, Faction.WARM, {
        poolVersion: pool,
        onDecision: (decision) => {
            const trace: RespondTrace | undefined = decision.respond
            if (!trace) return
            const tally = byType.get(trace.pendingType) ?? blank()
            byType.set(trace.pendingType, tally)
            for (const target of [tally, total]) {
                target.n += 1
                const sorted = [...trace.candidates].sort((a, b) => b.score - a.score)
                if (sorted.length >= 2) {
                    target.withChoices += 1
                    const gap = sorted[0].score - sorted[1].score
                    if (gap < CLOSE_MARGIN) target.close += 1
                    else if (gap < CLOSE_MARGIN * 3) target.medium += 1
                    else target.wide += 1
                    if (sorted.length >= 4) target.multi += 1
                    if (gap < CLOSE_MARGIN) {
                        closeKeys.push(`${decision.seed}@${decision.step}:${trace.pendingType}`
                            + `:${sorted[0].key}[${sorted[0].score}]/`
                            + `${sorted[1].key}[${sorted[1].score}]`)
                    }
                }
            }
        },
    })
}

const pct = (part: number, whole: number) => (whole > 0 ? `${Math.round((part / whole) * 100)}%` : '-')
const rows = [...byType].sort((a, b) => b[1].n - a[1].n).map(([type, tally]) => ({
    type,
    n: tally.n,
    withChoices: tally.withChoices,
    close: tally.close,
    medium: tally.medium,
    wide: tally.wide,
    closeRate: tally.withChoices > 0 ? tally.close / tally.withChoices : null,
    multi: tally.multi,
}))

if (process.argv.includes('--json')) {
    process.stdout.write(`${JSON.stringify({
        schema: 1, mode: 'respond-audit', games: count, from, pool, closeMargin: CLOSE_MARGIN,
        total, rows, closeKeys: closeKeys.slice(0, 40),
    })}\n`)
} else {
    console.log(`应答决策审计 ${count} 局（${from} 起，池 ${pool}，搜索全关）：`)
    console.log(`  应答决策 ${total.n} 个，其中「有备选」的 ${total.withChoices} 个`
        + `（${pct(total.withChoices, total.n)}），候选 ≥4 条的 ${total.multi} 个`)
    console.log(`  分差 <${CLOSE_MARGIN}（几乎靠猜）：${total.close} / ${total.withChoices}`
        + ` = ${pct(total.close, total.withChoices)}`)
    console.log(`  分差 ${CLOSE_MARGIN}–${CLOSE_MARGIN * 3}：${total.medium}`);
    console.log(`  分差 ≥${CLOSE_MARGIN * 3}（规则层有把握）：${total.wide}`)
    console.log('')
    console.log('  类型                              次数   有备选  险胜  中差  大差  险胜率')
    for (const row of rows) {
        console.log(`  ${row.type.padEnd(30)} ${String(row.n).padStart(6)} `
            + `${String(row.withChoices).padStart(6)} ${String(row.close).padStart(5)} `
            + `${String(row.medium).padStart(5)} ${String(row.wide).padStart(5)} `
            + `${(pct(row.close, row.withChoices)).padStart(6)}`)
    }
    if (closeKeys.length > 0) {
        console.log('')
        console.log('  险胜样本（前 12 条）：')
        for (const key of closeKeys.slice(0, 12)) console.log(`    ${key}`)
    }
    console.log('')
    console.log('口径：只观测，不改决策。险胜率高 = 应答层多数决策的前两名只差几分，')
    console.log('     规则分没有区分度，那种点才值得补 act 做离线 A/B；')
    console.log('     险胜率低说明规则层在应答期基本有把握，补 act 的收益有限。')
}
