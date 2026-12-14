/**
 * 逐将覆盖探针：把一名武将固定进双方阵容连打若干局，统计它的技能到底有没有被 AI 发动过。
 *
 * 用途：武将技能的行为靠手写分支接入，没接好的技能在对局里只有一个表现——**一次都不发动**。
 * 这个探针不判断「打得对不对」，只回答「有没有接上」，输出的「疑似未接入」清单就是修复队列。
 *
 * 用法：
 *   node scripts/run-engine-checks.mjs checks/engine/_general-probe.ts --generals=xiahoushi,zhoutai --games=3
 *   node scripts/run-engine-checks.mjs checks/engine/_general-probe.ts --limit=20 --games=2
 *   node scripts/run-engine-checks.mjs checks/engine/_general-probe.ts --limit=20 --seat=commander
 *   node scripts/run-engine-checks.mjs checks/engine/_general-probe.ts --limit=500 --games=2 --json=.batch/probe-brawl.json
 *
 * `--json=<path>` 把逐将结果写成机器可读文件，`checks/engine/ai-wiring-baseline.ts` 就是这么生成的
 * （手工抄 372 名武将的触发数不可复核）。
 *
 * 默认关闭推演搜索（与 selfplay:bug / arena 同一套开关）：探针要看的是技能触发，
 * 不是搜索强度，单局 1–3 秒才跑得完批量。
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { Faction, GamePhase, SkillType, type GameState } from 'sgsoffline-shared'
import { getGeneralById, getGeneralPool } from '../../src/engine/generals'
import { forcedLineup } from '../harness'
import { localDeployGenerals } from '../../src/engine/local-match'
import { loadPatchBank } from '../../src/engine/ai-variant'
import { runSelfPlayGame } from '../../src/engine/selfplay'

function arg(name: string, fallback?: string): string | undefined {
    const prefix = `--${name}=`
    const hit = process.argv.find((token) => token.startsWith(prefix))
    if (hit) return hit.slice(prefix.length)
    const bare = process.argv.indexOf(`--${name}`)
    if (bare >= 0 && process.argv[bare + 1] && !process.argv[bare + 1].startsWith('--')) {
        return process.argv[bare + 1]
    }
    return fallback
}

const limitArg = arg('limit')
const gamesArg = arg('games')
const seatArg = arg('seat') as string | undefined
const GAMES = Math.max(1, Number(gamesArg ?? 3) || 3)
const idsArg = arg('generals')
const ids = idsArg
    ? idsArg.split(',').map((id) => id.trim()).filter(Boolean)
    : getGeneralPool('brawl').slice(0, Math.max(1, Number(limitArg ?? 20) || 20)).map((g) => g.id)

if (process.argv.includes('--fast') || !process.argv.includes('--full')) {
    const experiments = {
        macro_pimc: false, play_rollout: false, value_prior: false,
        respond_rollout: false, negate_rollout: false,
        // `--experiments=a,b` 让探针能验证「默认关的新接线」：不打开就永远测不到触发数
        ...Object.fromEntries((arg('experiments') ?? '').split(',')
            .map((name) => name.trim()).filter(Boolean).map((name) => [name, true])),
    }
    const errors = loadPatchBank({
        warm: { id: 'probe-fast', rules: [], experiments },
        cool: { id: 'probe-fast', rules: [], experiments },
    })
    if (errors.length > 0) {
        console.error('快速模式补丁校验失败：')
        for (const error of errors) console.error(`  - ${error}`)
        process.exit(2)
    }
}

/** 目标武将固定在指定座位：随机选将会把样本稀释到 1/4 以下；两侧阵容不重复（场上有同一个武将会引出镜像死循环） */
function forcedSetup(generalId: string, where: 'commander' | 'flank'): (state: GameState) => void {
    return (state: GameState) => {
        const lineup = forcedLineup(generalId, where)
        state.pickState!.warmPicked = lineup.warm.map((id) => getGeneralById(id)!)
        state.pickState!.coolPicked = lineup.cool.map((id) => getGeneralById(id)!)
        state.phase = GamePhase.DEPLOY
        state.deployState = { warmDeployed: false, coolDeployed: false }
        localDeployGenerals(state, Faction.WARM, lineup.warm[0], lineup.warm[1], lineup.warm[2])
        localDeployGenerals(state, Faction.COOL, lineup.cool[0], lineup.cool[1], lineup.cool[2])
    }
}

interface ProbeRow {
    id: string
    name: string
    games: number
    failures: number
    steps: number
    /** 技能名 → 在日志里出现的次数 */
    fires: Record<string, number>
    /** 技能 id → 日志里出现的次数（JSON 口径；给接线基线比对用） */
    fireById: Record<string, number>
    /** 该武将定义里的技能 id 与类型，基线据此判断「新增技能没重跑探针」 */
    skills: Array<{ id: string; name: string; type: string }>
    /** 被动/锁定技零触发（低置信：可能本来就不写日志） */
    silent: string[]
    /** 主动技零触发（高置信：必须走发动询问，日志一定留痕） */
    activeSilent: string[]
    /** 主动技零触发的技能 id（基线用 id 而不是名字，改名不会误报） */
    activeSilentIds: string[]
    /** 技能名 → 日志里「可发动【技能名】」的次数（引擎问过 AI 几次） */
    asks: Record<string, number>
}

function probe(id: string): ProbeRow | null {
    const def = getGeneralById(id)
    if (!def) {
        console.log(`跳过未知武将：${id}`)
        return null
    }
    const fires: Record<string, number> = {}
    const fireById: Record<string, number> = {}
    // 「可发动【X】」= 引擎问过 AI 要不要发动（只覆盖用这句措辞记日志的发动询问）。
    // 零触发时把问过的次数打出来，用来分开「问了但 AI 拒绝」和「一次都没问」两种故障；
    // 没有这句措辞的技能（引擎直接推进/静默结算）问数恒为 0，不能据此反推引擎没触发。
    const asks: Record<string, number> = {}
    for (const skill of def.skills ?? []) {
        fires[skill.name] = 0
        fireById[skill.id] = 0
        asks[skill.name] = 0
    }
    // 主帅技（激将这类 commanderOnly）在边锋位根本无法发动，默认座位会把它算成「主动技零触发」——
    // 和 ☆/★ 前缀一样是探针口径造成的假阴性：没显式指定 --seat 时，按技能定义自动选座位。
    const seat = seatArg === 'commander' || (seatArg === undefined && (def.skills ?? []).some((s) => s.commanderOnly))
        ? 'commander'
        : 'flank'
    let failures = 0
    let steps = 0
    for (let i = 0; i < GAMES; i++) {
        const seed = 6000 + i * 7 + (id.length % 5)
        const result = runSelfPlayGame(seed, i % 2 === 0 ? Faction.WARM : Faction.COOL, {
            maxSteps: 8000,
            poolVersion: 'brawl',
            setup: forcedSetup(id, seat),
        })
        if (!result.ok) failures++
        steps += result.steps
        // 日志行是 { seq, text, meta? } 结构，不是裸字符串；取 text 再拼，否则一条都匹配不到
        const text = result.state.log
            .map((line) => (typeof line === 'string' ? line : (line as { text?: string }).text ?? JSON.stringify(line)))
            .join('\n')
        for (const skill of def.skills ?? []) {
            // 日志里用的是「不带标记的技能名」，而定义里可能是「☆严教」「★xxx」这类加星写法，
            // 直接拼 `【${skill.name}】` 会永远匹配不到，把明明在跑的技能算成「主动技零触发」
            // （徐母的 ☆严教 / ☆挑衅 / 嚣獚 就全靠这个假阴性挂在疑似未接入清单里）。
            const token = `【${skill.name.replace(/^[☆★]+/, '')}】`
            let count = 0
            let at = text.indexOf(token)
            while (at >= 0) {
                count++
                at = text.indexOf(token, at + token.length)
            }
            fires[skill.name] += count
            fireById[skill.id] += count
            const askToken = `可发动【${skill.name.replace(/^[☆★]+/, '')}】`
            let ask = 0
            let askAt = text.indexOf(askToken)
            while (askAt >= 0) {
                ask++
                askAt = text.indexOf(askToken, askAt + askToken.length)
            }
            asks[skill.name] += ask
        }
    }
    // 分层判定，别把两类东西混成一个清单：
    //   主动技（active）零触发 = 高置信「没接上」——它必须走一次发动询问，日志一定留痕；
    //   被动 / 锁定技零触发 = 低置信——很多锁定技是静默生效的，本来就不写日志，只能用「样本够大 + 人工复核」排除。
    // 限定技/觉醒技整局零触发属正常（条件苛刻），两边都不列。
    const silentSkills = (def.skills ?? [])
        .filter((skill) => (fires[skill.name] ?? 0) === 0)
        .filter((skill) => skill.type !== SkillType.LIMITED && skill.type !== SkillType.AWAKENED)
    const activeSilent = silentSkills
        .filter((skill) => skill.type === SkillType.ACTIVE)
        .map((skill) => skill.name)
    const activeSilentIds = silentSkills
        .filter((skill) => skill.type === SkillType.ACTIVE)
        .map((skill) => skill.id)
    const passiveSilent = silentSkills
        .filter((skill) => skill.type !== SkillType.ACTIVE)
        .map((skill) => `${skill.name}(${skill.type})`)
    const skillMeta = (def.skills ?? []).map((skill) => ({ id: skill.id, name: skill.name, type: String(skill.type) }))
    const row: ProbeRow = {
        id, name: def.name, games: GAMES, failures, steps, fires, fireById, skills: skillMeta,
        silent: passiveSilent, activeSilent, activeSilentIds, asks,
    }
    // 零触发的技能后面补「问N」：问过 N 次却一次没发动 = AI 层拒绝；问 0 次 = 引擎条件不成立或静默生效。
    const askHint = (def.skills ?? [])
        .filter((skill) => (fires[skill.name] ?? 0) === 0 && (asks[skill.name] ?? 0) > 0)
        .map((skill) => `${skill.name}问${asks[skill.name]}`)
    console.log(
        `${def.name}(${id}) 局数 ${GAMES} 失败 ${failures} 平均步数 ${Math.round(steps / GAMES)}  ` +
        Object.entries(fires).map(([name, count]) => `${name}×${count}`).join(' ') +
        (askHint.length > 0 ? `  ← 问过未发动：${askHint.join(' ')}` : '') +
        (activeSilent.length > 0 ? `  ← 主动技零触发：${activeSilent.join(' ')}` : ''),
    )
    return row
}

const rows: ProbeRow[] = []
for (const id of ids) {
    const row = probe(id)
    if (row) rows.push(row)
}

const activeRows = rows.filter((row) => row.activeSilent.length > 0)
const passiveRows = rows.filter((row) => row.silent.length > 0)
console.log('')
console.log(`探针完成：${rows.length} 名武将 × ${GAMES} 局（座位 ${seatArg ?? 'auto'}）`)
console.log(`高置信（主动技零触发，疑似未接入）${activeRows.length} / ${rows.length}`)
for (const row of activeRows) console.log(`  - ${row.name}(${row.id})：${row.activeSilent.join(' ')}`)
console.log(`低置信（被动/锁定技零触发，需人工复核样本与日志口径）${passiveRows.length} / ${rows.length}`)
for (const row of passiveRows) console.log(`  - ${row.name}(${row.id})：${row.silent.join(' ')}`)
if (rows.some((row) => row.failures > 0)) process.exitCode = 1

// 机器可读输出：接线基线（checks/engine/ai-wiring-baseline.ts）用这份数据生成，
// 手工抄 362 名武将的触发数不可复核。`--json=<path>` 只写文件，不改控制台口径。
const jsonPath = arg('json')
if (jsonPath) {
    const payload = {
        command: `probe:general --games=${GAMES}${seatArg ? ` --seat=${seatArg}` : ''}`,
        games: GAMES,
        seat: seatArg ?? 'auto',
        fast: !process.argv.includes('--full'),
        rows,
    }
    const target = resolve(jsonPath)
    mkdirSync(dirname(target), { recursive: true })
    writeFileSync(target, `${JSON.stringify(payload, null, 2)}\n`, 'utf8')
    console.log(`JSON 已写出：${target}`)
}

