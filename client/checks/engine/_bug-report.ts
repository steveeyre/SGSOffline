/**
 * 报 bug 现场包读取与复现工具。
 *
 *   npm run bug                        读最新一个 sgsoffline-bug-*.json（Downloads 或 .batch）
 *   npm run bug -- <文件>              读指定包
 *   npm run bug -- <文件> --list       列出包里记录的所有操作步
 *   npm run bug -- <文件> --step=23    换个焦点步（默认用包里标的）
 *   npm run bug -- <文件> --apply      在「该步执行前」的局面上重放该步，比对结算日志并打印结算后的盘面
 *   npm run bug -- <文件> --skills=all 打印全部座位武将的技能文本（默认只打焦点步行动者）
 *
 * 包由界面「报bug」按钮导出（src/engine/bug-report.ts）。本脚本只读不写。
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import type { Card, GameState, GeneralDefinition, LogEntry } from 'sgsoffline-shared'
import type { BugBundle } from '../../src/engine/bug-report'
import type { MatchLogAction } from '../../src/engine/match-log'
import '../../src/engine/game-actions'
import { initGameActions } from '../../src/engine/game-actions/lifecycle'
import { handleNegateRespond, handleRespond, handleUseCard, handleUseSkill } from '../../src/engine/game-actions'
import { advanceOnce } from '../../src/engine/advance'
import { cardFullName } from '../../src/engine/card-utils'
import { getGeneralById } from '../../src/engine/generals'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID, handlePickYield } from '../../src/engine/local-match'
import { pendingCtx } from '../../src/engine/pending-context'
import { importSessionContext } from '../../src/engine/session-context'
import { chooseActionUnit, handleDiscard, handleEndTurn, handleYieldChoice } from '../../src/engine/turn-manager'

initGameActions()

const argv = process.argv.slice(2)

function argOf(name: string): string | undefined {
    const eq = argv.find((arg) => arg.startsWith(`--${name}=`))
    if (eq) return eq.slice(name.length + 3)
    const at = argv.indexOf(`--${name}`)
    if (at >= 0) {
        const next = argv[at + 1]
        if (next !== undefined && !next.startsWith('--')) return next
    }
    return undefined
}

const hasFlag = (name: string): boolean => argv.includes(`--${name}`)

function fmtTime(ms: number | undefined): string {
    if (!ms) return '未知'
    const d = new Date(ms)
    const pad = (n: number): string => String(n).padStart(2, '0')
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

function compactJson(value: unknown, max = 400): string {
    let text: string
    try {
        text = JSON.stringify(value)
    } catch {
        text = String(value)
    }
    if (text === undefined) return 'undefined'
    return text.length > max ? `${text.slice(0, max)}…` : text
}

/** 没给路径时找最新导出的 bug 包：浏览器下载目录优先，其次 .batch */
function findLatestBundle(): string | null {
    const dirs = [join(homedir(), 'Downloads'), resolve(process.cwd(), '.batch', 'bugs'), resolve(process.cwd(), '.batch')]
    let best: { path: string; mtime: number } | null = null
    for (const dir of dirs) {
        if (!existsSync(dir)) continue
        for (const name of readdirSync(dir)) {
            if (!/^sgsoffline-bug-.*\.json$/.test(name)) continue
            const path = join(dir, name)
            const mtime = statSync(path).mtimeMs
            if (!best || mtime > best.mtime) best = { path, mtime }
        }
    }
    return best?.path ?? null
}

function cardLabel(card: Pick<Card, 'suit' | 'value' | 'name'>): string {
    return cardFullName(card)
}

/** 武将实例上除基础字段外的「真值」标记（技能用过的次数、是否已发动等），排查技能状态用 */
const GENERAL_BASE_KEYS = new Set([
    'generalId', 'playerId', 'faction', 'seatRole', 'hp', 'maxHp', 'armor', 'hand', 'equip', 'judgeZone',
    'alive', 'chained', 'skillsUsedThisTurn', 'gender', 'kingdom', 'name', 'seat',
])

/** 纯计数类字段（回合流水、阶段计数）对排查没帮助，只留「是否/开关/标记」类 */
const NOISY_MARK = /(Turn|Count|Serial|Phase|Start|Total|Times|Round|HandCount)/

function generalMarks(general: Record<string, unknown>): string[] {
    const out: string[] = []
    for (const [key, value] of Object.entries(general)) {
        if (GENERAL_BASE_KEYS.has(key) || NOISY_MARK.test(key)) continue
        if (value === true) out.push(key)
        else if (typeof value === 'number' && value !== 0) out.push(`${key}=${value}`)
        else if (typeof value === 'string' && value.length > 0 && value.length < 24) out.push(`${key}=${value}`)
    }
    return out
}

function boardLines(state: GameState): string[] {
    const lines: string[] = []
    const topDiscard = state.discard.length > 0 ? cardLabel(state.discard[state.discard.length - 1]) : '无'
    lines.push(`  第 ${state.roundState?.roundNumber ?? 0} 回合 · 行动序号 ${state.turnSerial ?? 0} · ${state.phase}/${state.turnPhase} · 当前行动座次 ${state.activeGeneralIndex}（${state.activePlayerFaction}）`)
    lines.push(`  牌堆 ${state.deck.length} 张 · 弃牌堆 ${state.discard.length} 张（顶：${topDiscard}） · 本回合已用杀 ${state.attackUsedThisTurn ?? 0}`)
    if (state.pendingResponseQueue.length > 0) {
        lines.push(`  待响应队列（${state.pendingResponseQueue.length}）：`)
        for (const pending of state.pendingResponseQueue) {
            const ctx = pendingCtx(pending) as unknown as Record<string, unknown>
            const skill = ctx.skillId ? `${ctx.skillName ?? ''}(${ctx.skillId}) ` : ''
            lines.push(`    - ${pending.type} → 座位${pending.targetGeneralIndex} ${skill}${compactJson(ctx, 260)}`)
        }
    } else {
        lines.push('  待响应队列：空')
    }
    if (state.negateWindow) lines.push(`  无懈窗口：${compactJson(state.negateWindow, 300)}`)
    state.generals.forEach((g, seat) => {
        const def = getGeneralById(g.generalId)
        const hand = g.hand.length > 0 ? g.hand.map((c) => `${cardLabel(c)}#${c.id}`).join(' ') : '无'
        const equip = Object.entries(g.equip ?? {})
            .filter(([, c]) => !!c)
            .map(([slot, c]) => `${slot}:${cardLabel(c as Card)}#${(c as Card).id}`)
            .join(' ') || '无'
        const judge = g.judgeZone.length > 0 ? g.judgeZone.map((c) => cardLabel(c)).join(' ') : '无'
        const marks = generalMarks(g as unknown as Record<string, unknown>)
        lines.push(`  座位${seat} ${def?.name ?? g.generalId}（${g.faction}/${g.seatRole ?? '-'}）${g.alive ? '' : '【阵亡】'} 体力 ${g.hp}/${g.maxHp}${g.armorPoints ? ` 护甲${g.armorPoints}` : ''}${g.chained ? ' 横置' : ''} 手牌${g.hand.length}张`)
        lines.push(`      手牌: ${hand}`)
        lines.push(`      装备: ${equip} · 判定: ${judge}`)
        if (marks.length > 0) lines.push(`      状态: ${marks.join(' ')}`)
    })
    return lines
}

function skillLines(def: GeneralDefinition): string[] {
    const all = [...def.skills, ...(def.grantedSkills ?? [])]
    return all.map((s) => {
        const flags = [s.type, s.trigger, s.commanderOnly ? '主帅技' : '', s.kingdomOnly ? `仅${s.kingdomOnly}` : '']
            .filter(Boolean)
            .join('/')
        return `    【${s.name}】${s.id}（${flags}）：${s.description}`
    })
}

/** 包里能拿到的全部日志文本（行动记录 + 焦点窗口），用来数某技能被提到/发动了几次 */
function allLogTexts(bundle: BugBundle): string[] {
    const texts = new Set<string>()
    for (const entry of bundle.logs) texts.add(entry.text)
    for (const action of bundle.actions) for (const line of action.logs) texts.add(line)
    return [...texts]
}

function actionLine(action: MatchLogAction): string {
    const payload = action.payload !== undefined ? ` ${compactJson(action.payload, 160)}` : ''
    const first = action.logs[0] ?? '（无日志）'
    const err = action.error ? ` [失败: ${action.error}]` : ''
    return `a${action.seq} ${action.side}/${action.kind} 座位${action.seat} ${action.actor}${payload}${err} · ${first}`
}

let bundleHotseat = false

function applyStep(state: GameState, action: MatchLogAction, actorPlayerId: string): { error: string } | void {
    const payload = action.payload as Record<string, any> | undefined
    switch (action.kind) {
        case 'use_card':
            return handleUseCard(state, actorPlayerId, payload as never)
        case 'use_skill':
            return handleUseSkill(state, actorPlayerId, payload as never)
        case 'respond':
            return handleRespond(state, actorPlayerId, payload as never)
        case 'negate':
            return handleNegateRespond(state, actorPlayerId, payload as never)
        case 'end_turn':
            return handleEndTurn(state, actorPlayerId)
        case 'discard':
            return handleDiscard(state, actorPlayerId, (payload?.cardIds ?? []) as string[])
        case 'yield':
            return handleYieldChoice(state, actorPlayerId, !!payload?.yield)
        case 'yield_pick': {
            const faction = state.generals[action.seat]?.faction
            if (!faction) return { error: '找不到行动者座位，无法重放 yield_pick' }
            return handlePickYield(state, faction, !!payload?.yield)
        }
        case 'choose_unit':
            return chooseActionUnit(state, actorPlayerId, payload?.unit, payload?.flankOrder)
        case 'ai_step':
            advanceOnce(state, {
                humanPlayerId: HUMAN_PLAYER_ID,
                aiPlayerId: AI_PLAYER_ID,
                hotseat: bundleHotseat,
            })
            return
        default:
            throw new Error(`不支持重放的步骤类型：${action.kind}`)
    }
}

function main(): void {
    const fileArg = argv.find((a) => !a.startsWith('--'))
    const file = fileArg ? resolve(fileArg) : findLatestBundle()
    if (!file || !existsSync(file)) {
        console.error('找不到 bug 包：请把界面导出的 sgsoffline-bug-*.json 路径传给 npm run bug -- <文件>')
        process.exit(2)
    }
    let bundle: BugBundle
    try {
        bundle = JSON.parse(readFileSync(file, 'utf8')) as BugBundle
    } catch (err) {
        console.error(`读取失败：${(err as Error)?.message ?? err}`)
        process.exit(2)
    }
    if (bundle?.kind !== 'sgsoffline-bug' || !bundle.match) {
        console.error('这不是 sgsoffline 的 bug 包（kind 应为 sgsoffline-bug）')
        process.exit(2)
    }
    bundleHotseat = !!bundle.match.hotseat

    if (hasFlag('list')) {
        console.log(`# ${file}`)
        console.log(`对局 ${bundle.match.id} · ${bundle.match.mode} · 种子 ${bundle.match.seed} · 共 ${bundle.focus.totalActions} 步（包内保留最近 ${bundle.actions.length} 步）`)
        for (const action of bundle.actions) console.log(`  ${actionLine(action)}`)
        return
    }

    const stepArg = argOf('step')
    const focusSeq = stepArg !== undefined ? Number(stepArg) : bundle.focus.actionSeq
    const action = bundle.actions.find((a) => a.seq === focusSeq) ?? null
    const focusLogs: LogEntry[] = bundle.logs.filter((entry) => entry.actionSeq === focusSeq)

    console.log(`# bug 包  ${file}`)
    console.log(`对局 ${bundle.match.id} · ${bundle.match.mode} · 种子 ${bundle.match.seed} · 开始 ${fmtTime(bundle.match.startedAt)}`
        + `${bundle.match.winner ? ` · 胜方 ${bundle.match.winner}` : ''} · 共 ${bundle.focus.totalActions} 步 / ${bundle.logTotal} 条日志`)
    console.log('阵容：')
    for (const g of bundle.match.generals) {
        const def = getGeneralById(g.id)
        const skills = def ? [...def.skills, ...(def.grantedSkills ?? [])].map((s) => `【${s.name}】${s.id}`).join(' ') : ''
        console.log(`  座位${g.seat} ${g.name}（${g.faction}/${g.role || '-'}）：${skills}`)
    }
    console.log(`焦点步：${focusSeq != null ? `a${focusSeq}` : '无'}`
        + `（快照覆盖 ${bundle.focus.snapshotRange ? `a${bundle.focus.snapshotRange.from}–a${bundle.focus.snapshotRange.to}` : '无'}`
        + `，步前局面${bundle.focus.exactBefore ? '完整 ✓' : '缺失'}${bundle.focus.logSeq != null ? `，点中日志 l${bundle.focus.logSeq}` : ''}）`)

    if (!action) {
        console.log(`  （包内 actions 没有 a${focusSeq}：它可能早于包内保留的最近 ${bundle.actions.length} 步）`)
    } else {
        console.log(`  ${actionLine(action)}`)
        console.log(`  该步日志（当时记录，${action.logs.length} 条）：`)
        for (const line of action.logs) console.log(`    - ${line}`)
        const skillNames = [...new Set(focusLogs.map((e) => e.meta?.skillName).filter((n): n is string => !!n))]
        if (skillNames.length > 0) console.log(`  该步涉及技能：${skillNames.join('、')}`)
        const before = bundle.actions.filter((a) => a.seq < action.seq).slice(-3)
        if (before.length > 0) {
            console.log('  前几步：')
            for (const a of before) console.log(`    ${actionLine(a)}`)
        }
        const after = bundle.actions.filter((a) => a.seq > action.seq).slice(0, 2)
        if (after.length > 0) {
            console.log('  后几步：')
            for (const a of after) console.log(`    ${actionLine(a)}`)
        }
    }

    const skillScope = argOf('skills') ?? 'actor'
    const actorGeneral = action ? bundle.match.generals.find((g) => g.seat === action.seat) : undefined
    console.log('技能文本：')
    if (skillScope === 'all') {
        for (const g of bundle.match.generals) {
            const def = getGeneralById(g.id)
            if (!def) continue
            console.log(`  [座位${g.seat} ${def.name}]`)
            for (const line of skillLines(def)) console.log(line)
        }
    } else {
        const def = actorGeneral ? getGeneralById(actorGeneral.id) : undefined
        if (def) {
            console.log(`  [焦点步行动者 座位${actorGeneral!.seat} ${def.name}]`)
            for (const line of skillLines(def)) console.log(line)
        }
        // 该步日志里提到了哪些武将（别的座位的技能被牵扯进来时，把他们的技能文本也打出来）
        for (const g of bundle.match.generals) {
            if (g.id === actorGeneral?.id) continue
            const d = getGeneralById(g.id)
            if (!d) continue
            if (!focusLogs.some((entry) => entry.text.includes(`【${d.name}】`))) continue
            console.log(`  [该步日志提及 座位${g.seat} ${d.name}]`)
            for (const line of skillLines(d)) console.log(line)
        }
    }

    // 技能发动统计：本包能拿到的日志里每个技能名被提到 / 明确写「发动」的次数
    const texts = allLogTexts(bundle)
    console.log('技能发动统计（本包日志范围内）：')
    for (const g of bundle.match.generals) {
        const def = getGeneralById(g.id)
        if (!def) continue
        const stats = [...def.skills, ...(def.grantedSkills ?? [])].map((s) => {
            const mentioned = texts.filter((t) => t.includes(`【${s.name}】`)).length
            const fired = texts.filter((t) => t.includes(`发动【${s.name}】`) || t.includes(`发动了【${s.name}】`)).length
            return `【${s.name}】提及${mentioned}/发动${fired}`
        })
        console.log(`  座位${g.seat} ${def.name}：${stats.join('  ')}`)
    }

    if (!bundle.before) {
        console.log('步前局面：包内没有（这一步已滚出快照窗口，或导出时还没有完成任何前置步骤）')
        if (hasFlag('apply')) console.log('  → 无法 --apply')
        return
    }

    console.log('步前局面：')
    for (const line of boardLines(bundle.before.state)) console.log(line)

    if (!hasFlag('apply')) return
    if (!action) {
        console.log('无法 --apply：包内没有焦点步的操作记录')
        return
    }
    // 深拷贝一份再重放，保留原局面不受影响（下面是独立的 JSON 往返，与快照同路径）
    const state = JSON.parse(JSON.stringify(bundle.before.state)) as GameState
    importSessionContext(state, bundle.before.context)
    const actorPlayerId = bundle.before.actorPlayerId || state.generals[action.seat]?.playerId || HUMAN_PLAYER_ID
    const logFrom = state.log.length
    let res: { error: string } | void
    try {
        res = applyStep(state, action, actorPlayerId)
    } catch (err) {
        console.log(`重放抛异常：${(err as Error)?.stack ?? err}`)
        process.exitCode = 1
        return
    }
    const produced = state.log.slice(logFrom).map((entry) => entry.text)
    const recorded = action.logs
    console.log('重放该步：')
    if (res && 'error' in res) console.log(`  引擎拒绝：${res.error}`)
    const same = produced.length === recorded.length && produced.every((line, i) => line === recorded[i])
    if (same) {
        console.log(`  结算日志与当时记录逐条一致 ✓（${produced.length} 条）`)
    } else {
        console.log(`  结算日志与当时记录不一致 ✗（当时 ${recorded.length} 条 / 重放 ${produced.length} 条）`)
        console.log('  当时记录：')
        for (const line of recorded) console.log(`    - ${line}`)
        console.log('  重放产生：')
        for (const line of produced) console.log(`    - ${line}`)
    }
    console.log('重放后局面：')
    for (const line of boardLines(state)) console.log(line)
}

main()