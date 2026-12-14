/**
 * 叶评估权重的回灌守门（P6 闭环里缺的那一段）。
 *
 * 背景：`_value-train` / `_value-calibrate` 只会把候选权重**打印**出来，人再粘回 `ai-value.ts`；
 * 粘回去的过程没有任何「新权重在同一批种子上真的更强」的检查。这个脚本把那段补上：
 *
 *   1. 校验候选权重（维度 / 有限数 / 非负维度）；
 *   2. 用竞技场跑成对 A/B（同种子、对调座位，候选权重只挂给处理组）；
 *   3. **先看分叉率**：两臂结果几乎一样的改动根本测不出来，直接判「不可判定」，不拿胜率说事；
 *   4. 再看胜率与 p：只有 `胜率 > 50%` 且 `p < 0.05` 才 PASS，其余一律 REJECT（宁可漏掉，不可放进噪声）。
 *
 * 用法：
 *   node scripts/run-engine-checks.mjs checks/engine/_value-promote.ts --weights=.batch/candidate.json --games=300
 *   npm run --silent value:promote -- --weights=.batch/candidate.json
 *
 * 输出最后一行是 `判定：PASS|REJECT|INCONCLUSIVE`，可直接被 CI 或人眼消费。
 */
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { NON_NEGATIVE_VALUE_DIMS, VALUE_WEIGHTS } from '../../src/engine/ai-value'

function arg(name: string, fallback: string): string {
    const hit = process.argv.find((x) => x.startsWith(`--${name}=`))
    return hit ? hit.slice(name.length + 3) : fallback
}

const weightsPath = arg('weights', '')
const games = Number(arg('games', '300'))
const startSeed = Number(arg('start-seed', '1000'))
const alpha = Number(arg('alpha', '0.05'))
const minWin = Number(arg('min-win', '0.5'))
/** 分叉率下限：低于它就说明改动翻不动胜负，胜率读数没有意义 */
const minDivergence = Number(arg('min-divergence', '0.05'))

if (!weightsPath) {
    console.error('缺少 --weights=<候选权重 JSON>')
    process.exit(2)
}
const inputPath = resolve(process.cwd(), weightsPath)
if (!existsSync(inputPath)) {
    console.error(`找不到权重文件：${inputPath}`)
    process.exit(2)
}

function readWeights(path: string): number[] {
    const raw = JSON.parse(readFileSync(path, 'utf8')) as number[] | { weights?: number[] }
    const weights = Array.isArray(raw) ? raw : raw.weights
    if (!Array.isArray(weights) || weights.length === 0) throw new Error('权重文件里没有数组')
    if (weights.some((w) => typeof w !== 'number' || !Number.isFinite(w))) {
        throw new Error('权重必须全是有限数字')
    }
    if (weights.length !== VALUE_WEIGHTS.length) {
        throw new Error(`权重维度不符：文件 ${weights.length} 维，模型 ${VALUE_WEIGHTS.length} 维`)
    }
    for (const dim of NON_NEGATIVE_VALUE_DIMS) {
        if (weights[dim] < 0) throw new Error(`第 ${dim} 维必须非负（领域约束），实际 ${weights[dim]}`)
    }
    return weights
}

const candidate = readWeights(inputPath)
const diff = candidate.map((w, i) => w - VALUE_WEIGHTS[i])
const changed = diff.filter((d) => Math.abs(d) > 1e-6).length
console.log(`候选权重：${inputPath}`)
console.log(`  与现行权重相差 ${changed} 维；最大改动 ${Math.max(...diff.map(Math.abs)).toFixed(4)}`)
if (changed === 0 && !process.argv.includes('--allow-identical')) {
    console.log('判定：REJECT（候选与现行逐位相同，没有可测的改动）')
    process.exit(0)
}
if (changed === 0) {
    // 自等性校验：同一套权重挂到处理组，胜负应当回到 50% 附近、分叉率贴着 0。
    // 这一步红了说明挂载管道本身在作弊（例如只挂了一侧却影响了两侧）。
    console.log('自等性校验：候选与现行相同，预期 ≈50% 且分叉率 ≈0')
}

const outDir = resolve(process.cwd(), arg('out', `.batch/promote-${Date.now()}`))
mkdirSync(outDir, { recursive: true })

// ── 第一段：留出集对数损失（24 秒级，主判据） ────────────────────────────
// 60 种子竞技场里，一份故意劣化的权重只让 4 个种子翻盘（分叉率 6.7%），
// 胜负口径对叶评估权重几乎没有分辨力；能分辨的是「同一批 holdout 上谁的对数损失更低」。
const calibrateGames = Number(arg('calibrate-games', '1200'))
if (process.argv.includes('--skip-calibrate')) {
    console.log('第一段：跳过（已用同批种子做过留出集验收，结论见日志），直接做成对 A/B 确认')
} else {
    console.log(`第一段：留出集对数损失（${calibrateGames} 局自对弈采样，快档）`)
    const calibrate = spawnSync(process.execPath,
        ['scripts/run-engine-checks.mjs', 'checks/engine/_value-calibrate.ts',
            `--games=${calibrateGames}`, '--fast', `--weights=${inputPath}`],
        { cwd: process.cwd(), encoding: 'utf8' })
    if (calibrate.status !== 0) {
        console.error('校准执行失败：')
        console.error((calibrate.stdout ?? '').split('\n').slice(-8).join('\n'))
        process.exit(1)
    }
    console.log((calibrate.stdout ?? '').split('\n').slice(-6).join('\n'))
    const lossPass = /候选验收：PASS/.test(calibrate.stdout ?? '')
    if (!lossPass && !process.argv.includes('--force-arena')) {
        console.log('')
        console.log('判定：REJECT（留出集对数损失没改善，不铺竞技场样本）')
        process.exit(0)
    }
}

// ── 第二段：成对 A/B 确认（胜负口径，确认层） ────────────────────────────
// 叶评估权重只在 value_prior 开关打开、且规则分接近的候选里才有发言权（默认窗口 6 = 0.3 次命中/局），
// 所以守门必须在宽窗口下测：不宽的话两臂下同一盘棋，任何权重都能「通过」。
// 窗口由 --window 控制（默认 60），两臂共用同一份补丁，差别只剩权重。
const windowValue = Number(arg('window', '60'))
const patchPath = join(outDir, 'patch.json')
writeFileSync(patchPath, JSON.stringify({
    id: 'value-weights',
    note: 'P6 叶评估权重回灌：候选权重只挂处理组',
    rules: [{ id: 'wide-value-window', type: 'threshold', name: 'VALUE_TIE_WINDOW', value: windowValue }],
    experiments: { value_prior: true },
}, null, 2))
const args = [
    'scripts/run-engine-checks.mjs', 'checks/engine/_audit.ts',
    '--arena', `--games=${games}`, `--start-seed=${startSeed}`,
    `--patch=${patchPath}`, '--same-patch', `--value-weights=${inputPath}`,
    `--out=${outDir}`, '--label=value-promote',
]
console.log(`竞技场：${games} 个种子（${games * 2} 局），种子 ${startSeed}+，value_prior 开、VALUE_TIE_WINDOW=${windowValue}`)
const run = spawnSync(process.execPath, args, { stdio: 'inherit', cwd: process.cwd() })
if (run.status !== 0) {
    console.error(`竞技场执行失败（exit ${run.status}）`)
    process.exit(1)
}

interface SwingFile {
    total: { wins: number; losses: number; draws: number }
    winRate: number
    p: number
    divergence: number
    diverged: number
    elo?: number
}
const swingPath = join(outDir, 'swing.json')
if (!existsSync(swingPath)) {
    console.error(`没有产出 ${swingPath}`)
    process.exit(1)
}
const swing = JSON.parse(readFileSync(swingPath, 'utf8')) as SwingFile
const decided = swing.total.wins + swing.total.losses
console.log('')
console.log(`结果：${swing.total.wins}胜 ${swing.total.losses}负 ${swing.total.draws}平 = ${(swing.winRate * 100).toFixed(1)}%` +
    `（p=${swing.p.toFixed(3)}，Elo ${swing.elo ?? 0}，分叉率 ${(swing.divergence * 100).toFixed(1)}%）`)

if (decided === 0) {
    console.log('判定：INCONCLUSIVE（没有正常结束的对局）')
    process.exit(0)
}
if (swing.divergence < minDivergence) {
    console.log(`判定：INCONCLUSIVE（分叉率 ${(swing.divergence * 100).toFixed(1)}% < ${(minDivergence * 100).toFixed(0)}%：` +
        '两臂几乎下同一盘棋，胜率读不出来，先让改动真的改变决策）')
    process.exit(0)
}
if (swing.winRate > minWin && swing.p < alpha) {
    console.log(`判定：PASS（胜率 ${(swing.winRate * 100).toFixed(1)}% > ${(minWin * 100).toFixed(0)}%，p=${swing.p.toFixed(3)} < ${alpha}）`)
    console.log('下一步：把下面这行粘回 client/src/engine/ai-value.ts 的 VALUE_WEIGHTS，并记一条 CHANGELOG：')
    console.log(`  ${JSON.stringify(candidate.map((w) => Number(w.toFixed(4))))}`)
    process.exit(0)
}
console.log(`判定：REJECT（胜率 ${(swing.winRate * 100).toFixed(1)}%，p=${swing.p.toFixed(3)}：没到「更强且显著」的门槛）`)
