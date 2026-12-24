/**
 * 规则对账器（离线审计用）：自对弈每步结束后，把「这一步真正发动过的技能」按 generals.ts
 * 文本里的硬条款对账。
 *
 * 与 invariant-monitor 的分工：invariant 查「状态本身是否合法」（牌区重复、体力越界……），
 * 对账器查「结算过程是否符合技能文本」。首批只做能从文本机械判定、且宁少勿误报的两类：
 *
 *   1. skill-turn-limit / skill-round-limit / skill-phase-limit
 *      文本写「每回合 / 每轮 / 每阶段（出牌阶段）限 N 次」的技能，同一作用域内
 *      发动次数不得超过 N。
 *   2. skill-game-limit
 *      限定技整局游戏只能发动一次（被【惶汗】「复原技能」等显式复原的除外）。
 *
 * 计数口径：订阅 `noteSkillUsed`（combat-stats.ts 的真正发动钩子），**不数日志行**——
 * 一次发动可能写多条「发动【X】」文案（伪溃/奇策/奇谋/博图都踩过），日志行数会把 1 次读成 2 次。
 * 钩子撤销（主动技实现校验失败退回）时同步回滚计数与已记录的违例。
 *
 * 作用域键取实时状态（不读日志 meta）：
 *   - 每回合 → `state.turnSerial`
 *   - 每轮   → `state.roundSerial`（「每名存活角色各行动一次记为一轮」，不是行动单元大回合的 roundNumber；
 *              博图等技能自己的每轮计数用的就是它）
 *   - 每阶段 → `turnSerial:turnPhase:actionPhaseSerial`（同回合第二个出牌阶段重新计数）
 *   - 整局   → `game`
 *
 * 判据收窄（都是为了不误报，宁可漏报）：
 *   - 只看描述第一句里的限次：①②/分号多段技能里限次往往只修饰其中一段
 *     （界沮授【渐营】① 触发摸牌不限次，② 才是「出牌阶段限一次」，只看第一句就跳过）；
 *   - 跳过按目标 / 牌名 / 类别计数的（「每种牌名每回合限一次」的 N 不是回合总额）；
 *   - 跳过动态上限（与 skill-max-uses.ts 的 `hasDynamicSkillLimit` 同一口径）；
 *   - 同一技能挂在多个定义上（原生 + 觉醒/授予）按 id 去重，不重复计数；
 *   - 缺 `turnSerial` / `roundSerial` 的夹局（无回合状态）直接跳过，不猜。
 *
 * 入口：
 *   - `assertStateInvariants`（SGS_INVARIANT_MONITOR=1 时生效）会调用它，违例以 InvariantViolation 抛出，
 *     batch-selfplay 的 failing.jsonl 与 scripts/invariant-to-check.mjs 可直接接住；
 *   - `npm run audit:rules`（checks/engine/_rule-audit.ts）在自对弈 `onStep` 里调用它收集疑点，不抛错。
 */
import type { GameState, GeneralInstance, SkillDefinition } from 'sgsoffline-shared'
import { SkillType, TurnPhase } from 'sgsoffline-shared'
import { GENERALS, getGeneralById, getSkillDefById } from './generals'
import { currentPhaseKey } from './game-actions/base'
import { hasDynamicSkillLimit } from './skill-max-uses'
import { addSkillUseListener } from './combat-stats'
import type { InvariantViolation } from './invariant-monitor'

export type SkillLimitScope = 'turn' | 'round' | 'phase' | 'game'

export interface SkillUseLimit {
    scope: SkillLimitScope
    max: number
    /** 命中的文本片段，排查时用 */
    source: string
}

const CN_DIGIT: Record<string, number> = { 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 }
const toNumber = (ch: string): number => (/^\d+$/.test(ch) ? Number(ch) : CN_DIGIT[ch])

/** 「每回合限N次」的 N 是每个维度各自的限额而不是回合总额：整条跳过 */
const PER_KEY_QUALIFIER = /每名角色|每种牌名|每种类别|每个目标|每项|每个选项|各限|每种花色/

// ─────────────────────────────────────────────────────────────
// 阶段时机（语义解析）：
//   文本写明的发动时机应包含发动时的 `state.turnPhase`。
//   覆盖：
//     - A 类：阶段开头（可带「限N次 / 每项限一次 / 各限一次 / 每种花色限一次 / 每名角色限一次 / 限X次（…）」），
//       包括「出牌阶段开始时 / 结束时 / 开始前」「准备阶段和结束阶段」「摸牌阶段，若…你可以…」及
//       「出牌阶段，当你使用牌时…」等阶段内触发句式；
//     - B 类：①② 多段技能逐段解析，各段都有阶段约束且取并集（不同段允许不同阶段）；
//     - 「于/在你的出牌阶段内」这类句中限定；
//     - 阶段边界：`阶段开始时 / 开始前` 允许紧邻的前一阶段（引擎在切阶段前置触发，如 beginActionPhase
//       在 `turnPhase` 仍为 DRAW 时询问「出牌阶段开始时」技能）；`阶段结束时` 允许紧邻的下一阶段；
//   读不准就返回 null（宁漏勿误报）：
//     - 「或当你受到伤害后 / 或每回合 / 或其他角色使用牌后」等非阶段触发替代项 → 任意阶段都可发动；
//     - 多段技能里只要有一段没有阶段约束（如「你的手牌上限+X」「当你使用牌时」）→ 整条不约束；
//     - 描述后半段又出现「然后当你… / ；当你…」等新的非阶段触发 → 整条不约束。
// ─────────────────────────────────────────────────────────────

export interface SkillPhaseOpening {
    /** 发动时允许的 turnPhase 集合（已含阶段边界的紧邻阶段） */
    phases: TurnPhase[]
    /** 文本写明的阶段名（用于违例信息） */
    labels: string[]
    /** 命中的文本片段 */
    source: string
}

const PHASE_BY_WORD: Record<string, TurnPhase> = {
    出牌阶段: TurnPhase.ACTION,
    准备阶段: TurnPhase.TURN_START,
    结束阶段: TurnPhase.TURN_END,
    判定阶段: TurnPhase.JUDGE,
    摸牌阶段: TurnPhase.DRAW,
    弃牌阶段: TurnPhase.DISCARD,
}
const PHASE_WORDS = Object.keys(PHASE_BY_WORD)
const PHASE_LABEL: Record<string, string> = {
    [TurnPhase.TURN_START]: '准备阶段',
    [TurnPhase.JUDGE]: '判定阶段',
    [TurnPhase.DRAW]: '摸牌阶段',
    [TurnPhase.ACTION]: '出牌阶段',
    [TurnPhase.DISCARD]: '弃牌阶段',
    [TurnPhase.TURN_END]: '结束阶段',
}
const PHASE_ORDER: TurnPhase[] = [
    TurnPhase.TURN_START, TurnPhase.JUDGE, TurnPhase.DRAW,
    TurnPhase.ACTION, TurnPhase.DISCARD, TurnPhase.TURN_END,
]
const PHASE_PREFIX_RE = /^(?:锁定技|使命技|转换技|限定技|觉醒技|主公技)[，,]\s*/
const PHASE_LEAD_RE = /^(?:其他角色|一名角色|当前回合角色|你的|其)?的?(出牌阶段|准备阶段|结束阶段|判定阶段|摸牌阶段|弃牌阶段)/
const PHASE_INNER_RE = /(?:于|在)(?:你的|其|其他角色的|一名角色的|自己)?(出牌阶段|准备阶段|结束阶段|判定阶段|摸牌阶段|弃牌阶段)(?:内|中)/
const PHASE_NON_ALT_RE = /(?:或|、|和|及|以及)\s*(?:当你|当|若|每回合|回合内|回合外|你造成|你受到|你使用|其他角色|一名角色|你弃置)/
const PHASE_ALT_LEAD_RE = /^(?:或|和|及|、)\s*(?:其他角色|一名角色|你的|其)?的?(出牌阶段|准备阶段|结束阶段|判定阶段|摸牌阶段|弃牌阶段)/
/** 描述后半段另起的非阶段触发（「然后当你…」「；当你…」），整条不再受首句阶段约束 */
const PHASE_EXTRA_TRIGGER_RE = /(?:[。；]\s*(?:然后)?当|然后当)/

/** 按顶层逗号切分（括号 / 引号内不切） */
function splitTopLevelClauses(s: string): string[] {
    const out: string[] = []
    let depth = 0
    let cur = ''
    for (const ch of s) {
        if ('（(【['.includes(ch)) depth += 1
        else if ('）)】]'.includes(ch)) depth = Math.max(0, depth - 1)
        if ((ch === '，' || ch === ',') && depth === 0) {
            out.push(cur)
            cur = ''
        } else cur += ch
    }
    if (cur.trim()) out.push(cur)
    return out.map((x) => x.trim()).filter(Boolean)
}

interface SegmentPhaseResult {
    phases: TurnPhase[]
    startEdge: boolean
    endEdge: boolean
    unconstrained: boolean
}

function unconstrainedSegment(): SegmentPhaseResult {
    return { phases: [], startEdge: false, endEdge: false, unconstrained: true }
}

function parsePhaseSegment(rawSeg: string): SegmentPhaseResult {
    const s = rawSeg.trim().replace(PHASE_PREFIX_RE, '')
    if (!s) return unconstrainedSegment()
    const lead = s.match(PHASE_LEAD_RE)
    if (lead) {
        const clauses = splitTopLevelClauses(s)
        const first = clauses[0] ?? ''
        if (PHASE_NON_ALT_RE.test(first)) return unconstrainedSegment()
        if (PHASE_EXTRA_TRIGGER_RE.test(s)) return unconstrainedSegment()
        const phases: TurnPhase[] = []
        for (const w of PHASE_WORDS) {
            if (first.includes(w)) phases.push(PHASE_BY_WORD[w])
        }
        for (let i = 1; i < clauses.length; i += 1) {
            const c = clauses[i]
            if (!/^(?:或|和|及|、)/.test(c)) break
            if (!PHASE_ALT_LEAD_RE.test(c)) return unconstrainedSegment()
            for (const w of PHASE_WORDS) {
                if (c.includes(w)) phases.push(PHASE_BY_WORD[w])
            }
        }
        if (phases.length === 0) return unconstrainedSegment()
        return {
            phases: [...new Set(phases)],
            startEdge: /开始时|开始前|开始时或结束时|开始和结束时/.test(first),
            endEdge: /结束时/.test(first),
            unconstrained: false,
        }
    }
    const inner = s.match(PHASE_INNER_RE)
    if (inner) {
        if (/或当|或你|每回合/.test(s) || PHASE_EXTRA_TRIGGER_RE.test(s)) return unconstrainedSegment()
        return { phases: [PHASE_BY_WORD[inner[1]]], startEdge: false, endEdge: false, unconstrained: false }
    }
    return unconstrainedSegment()
}

/** 语义解析技能描述里的阶段约束；读不准返回 null */
export function parseSkillPhaseOpening(description: string | undefined): SkillPhaseOpening | null {
    if (!description) return null
    const norm = description.replace(PHASE_PREFIX_RE, '')
    const firstMarker = norm.search(/[①②③④⑤⑥⑦⑧⑨]/)
    let segs: string[]
    if (firstMarker >= 0) {
        const prefix = norm.slice(0, firstMarker).trim()
        const hasPhaseInPrefix = PHASE_WORDS.some((w) => prefix.includes(w))
        if (hasPhaseInPrefix) {
            // ①② 只是阶段技能内部的选项（如整备「结束阶段开始时，你可以选择一项：①…②…」），整体按单段解析
            segs = [norm]
        } else {
            // 去掉「锁定技，」「每轮各限一次，」「可选一至两项：」等无阶段前缀，按 ①② 分段
            segs = norm.slice(firstMarker).split(/[①②③④⑤⑥⑦⑧⑨]/).map((x) => x.trim()).filter(Boolean)
        }
    } else {
        segs = [norm]
    }
    if (segs.length === 0) return null
    if (segs.length > 1) {
        // 多段技能：每一段都必须有阶段约束，取并集；任一段无约束（如被动加成、任意时机触发）则整条跳过
        const allPhases = new Set<TurnPhase>()
        let startEdge = false
        let endEdge = false
        for (const seg of segs) {
            const r = parsePhaseSegment(seg)
            if (r.unconstrained || r.phases.length === 0) return null
            for (const p of r.phases) allPhases.add(p)
            startEdge = startEdge || r.startEdge
            endEdge = endEdge || r.endEdge
        }
        return expandPhaseEdges(allPhases, startEdge, endEdge, norm.slice(0, 60))
    }
    const r = parsePhaseSegment(segs[0])
    if (r.unconstrained || r.phases.length === 0) return null
    return expandPhaseEdges(new Set(r.phases), r.startEdge, r.endEdge, segs[0].slice(0, 60))
}

function expandPhaseEdges(phases: Set<TurnPhase>, startEdge: boolean, endEdge: boolean, source: string): SkillPhaseOpening {
    const allowed = new Set<TurnPhase>(phases)
    for (const p of phases) {
        const i = PHASE_ORDER.indexOf(p)
        if (i < 0) continue
        if (startEdge && i > 0) allowed.add(PHASE_ORDER[i - 1])
        if (endEdge && i < PHASE_ORDER.length - 1) allowed.add(PHASE_ORDER[i + 1])
    }
    return {
        phases: [...allowed],
        labels: [...phases].map((p) => PHASE_LABEL[p] ?? String(p)),
        source,
    }
}

// ─────────────────────────────────────────────────────────────
// 数值（摸牌数）：文本写死「摸N张牌」，日志里该技能同句却写摸了 M 张（M≠N）⇒ 疑点。
// 判据收窄（宁漏勿误报，均按 150 局自对弈实测 0 误报后落地）：
//   - 文本跳过：补至 / 至多 / 最多 / 至少 / 半数 / 一半 / 各摸 / 每种 / 额外 / 翻倍 / 改为 / 随机 / X / 或 / 斜杠 / 分号 / ① / 编号选项；
//   - 日志跳过：补至 / 至多 / 最多 / 至少 / 各摸 / 每种 / 新出现 / 额外 / 翻倍 / 改为 / 种花色；
//   - 只看「摸了 N 张牌」句式（N ≥ 1），文本里该句式的多个数字必须一致。
// 弃置 / 伤害 / 回复数受手牌不足、人数、加成 / 减伤等动态修正，机械对账误报高，暂不纳入。
// ─────────────────────────────────────────────────────────────

const TEXT_DRAW_SKIP = /补至|至多|最多|至少|半数|一半|各摸|每种|额外|翻倍|改为|随机|X|或|\/|；|①/
const LOG_DRAW_SKIP = /补至|至多|最多|至少|各摸|每种|新出现|额外|翻倍|改为|种花色/
const CN_NUM: Record<string, number> = { 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 }
const parseNum = (ch: string): number => (/^\d+$/.test(ch) ? Number(ch) : CN_NUM[ch])

/** 文本写死的摸牌数（读不准返回 null） */
export function parseSkillStaticDrawCount(description: string | undefined): number | null {
    if (!description) return null
    if (TEXT_DRAW_SKIP.test(description) || /\d\./.test(description)) return null
    const nums = [...description.matchAll(/摸了?([一二两三四五六七八九\d]+)张牌/g)]
        .map((m) => parseNum(m[1]))
        .filter((n) => n !== undefined)
    if (nums.length === 0 || new Set(nums).size !== 1) return null
    return nums[0]
}

let drawSkillDefsByName: Map<string, SkillDefinition[]> | undefined
function skillDefsByName(): Map<string, SkillDefinition[]> {
    if (drawSkillDefsByName) return drawSkillDefsByName
    const map = new Map<string, SkillDefinition[]>()
    for (const g of GENERALS) {
        for (const s of g.skills ?? []) {
            if (!s?.name) continue
            const list = map.get(s.name) ?? []
            list.push(s)
            map.set(s.name, list)
        }
    }
    drawSkillDefsByName = map
    return map
}

function scanSkillValueLogs(state: GameState, rs: ReconcileState): void {
    const logs = state.log ?? []
    if (logs.length < rs.logCursor) rs.logCursor = 0
    if (logs.length === rs.logCursor) return
    const defsByName = skillDefsByName()
    for (let i = rs.logCursor; i < logs.length; i += 1) {
        const text = String(logs[i]?.text ?? '')
        if (!text.includes('张牌') || LOG_DRAW_SKIP.test(text)) continue
        const logCounts = [...text.matchAll(/摸了?\s*(\d+)\s*张牌/g)].map((m) => Number(m[1])).filter((n) => n >= 1)
        if (logCounts.length === 0) continue
        for (const m of text.matchAll(/【([^】]{1,8})】/g)) {
            const defs = defsByName.get(m[1])
            if (!defs) continue
            for (const sk of defs) {
                const expected = parseSkillStaticDrawCount(sk.description)
                if (expected === null) continue
                for (const actual of logCounts) {
                    if (actual === expected) continue
                    const key = `${sk.id}|${text}`
                    if (rs.valueFlagged.has(key)) continue
                    rs.valueFlagged.add(key)
                    rs.violations.push({
                        name: 'skill-value-mismatch',
                        message: `【${sk.name}】(${sk.id}) 文本写摸 ${expected} 张牌，日志「${text.slice(0, 80)}」写了摸了 ${actual} 张牌`,
                    })
                }
            }
        }
    }
    rs.logCursor = logs.length
}

/**
 * 从技能描述里读出「可机械对账的次数上限」；读不准就返回 null（宁可不查，也不误报）。
 * `type` 传技能定义上的 SkillType（限定技识别用）。
 */
export function parseSkillUseLimit(description: string | undefined, type?: string): SkillUseLimit | null {
    if (!description) return null
    if (type === SkillType.LIMITED) {
        // 能被重置 / 再次发动的「限定技」不适用整局一次
        if (/重置|视为未发动|再次发动|重新发动/.test(description)) return null
        return { scope: 'game', max: 1, source: '限定技' }
    }
    if (hasDynamicSkillLimit(description)) return null
    if (PER_KEY_QUALIFIER.test(description)) return null
    // 只看第一句：①②/分号多段技能里限次往往只修饰其中一段
    const head = description.split(/[。；]/)[0] ?? ''
    if (/[①②③④⑤⑥]/.test(head)) return null
    let m = head.match(/每回合限([一二两三四五六七八九\d])次/)
    if (m) return { scope: 'turn', max: toNumber(m[1]), source: m[0] }
    m = head.match(/每轮限([一二两三四五六七八九\d])次/)
    if (m) return { scope: 'round', max: toNumber(m[1]), source: m[0] }
    m = head.match(/每阶段限([一二两三四五六七八九\d])次/)
    if (m) return { scope: 'phase', max: toNumber(m[1]), source: m[0] }
    m = head.match(/出牌阶段限([一二两三四五六七八九\d])次/)
    if (m) return { scope: 'phase', max: toNumber(m[1]), source: m[0] }
    return null
}

/** 该角色当前拥有的、名字为 name 的全部技能定义（原生 + 授予 + 觉醒等已获得），按 id 去重 */
function ownedSkillsNamed(general: GeneralInstance, name: string): SkillDefinition[] {
    const def = getGeneralById(general.generalId)
    const candidates: Array<SkillDefinition | undefined> = [
        ...(def?.skills ?? []),
        ...(def?.grantedSkills ?? []),
    ]
    for (const id of general.acquiredSkills ?? []) candidates.push(getSkillDefById(id))
    const out: SkillDefinition[] = []
    const seen = new Set<string>()
    for (const skill of candidates) {
        if (!skill || skill.name !== name || seen.has(skill.id)) continue
        seen.add(skill.id)
        out.push(skill)
    }
    return out
}

interface LimitBucket {
    seat: number
    generalId: string
    skillId: string
    skillName: string
    scope: SkillLimitScope
    scopeKey: string
    max: number
    count: number
    flagged: boolean
}

interface ReconcileState {
    buckets: Map<string, LimitBucket>
    /** 尚未被 checkRuleReconcile 取走的违例（观察者同步写入，undo 时可撤回） */
    violations: InvariantViolation[]
    /**
     * 主动技入口（origin='active'）已打点、等待同 id 确认询问（origin='confirm'）来合账的次数。
     * 主动技处理器常先 `noteSkillUsed` 再由确认询问（skillId 就是真技能 id）再打一次点——
     * 那是同一次发动的两步（谄谀/摧锋都是），confirm 到来时消耗一次额度、不重复计数。
     */
    activeCredits: Map<string, number>
    /** 已报过的「阶段时机不符」：`座位|技能id|turnSerial|实际阶段`，同一次内不重复报 */
    phaseFlagged: Set<string>
    /** 已扫到的日志位置（数值类对账按日志增量扫描） */
    logCursor: number
    /** 已报过的「数值不符」：`技能id|日志文本` */
    valueFlagged: Set<string>
}

const reconcileByState = new WeakMap<GameState, ReconcileState>()

function reconcileStateOf(state: GameState): ReconcileState {
    let rs = reconcileByState.get(state)
    if (!rs) {
        rs = {
            buckets: new Map(),
            violations: [],
            activeCredits: new Map(),
            phaseFlagged: new Set(),
            logCursor: 0,
            valueFlagged: new Set(),
        }
        reconcileByState.set(state, rs)
    }
    return rs
}

/** 作用域键取实时状态；缺字段返回 undefined（整局不限） */
function liveScopeKey(state: GameState, scope: SkillLimitScope): string | undefined {
    if (scope === 'game') return 'game'
    if (scope === 'turn') return state.turnSerial === undefined ? undefined : String(state.turnSerial)
    if (scope === 'round') return state.roundSerial === undefined ? undefined : String(state.roundSerial)
    if (state.turnSerial === undefined || state.turnPhase === undefined) return undefined
    // 阶段键统一走 currentPhaseKey（出牌阶段带 actionPhaseSerial，第二个出牌阶段重新计数）
    return currentPhaseKey(state)
}

const SCOPE_LABEL: Record<SkillLimitScope, string> = {
    turn: '每回合',
    round: '每轮',
    phase: '每阶段',
    game: '整局',
}

/** 订阅 noteSkillUsed：每真正发动一次技能记一次；返回的撤销函数把这一次的计数与违例撤回 */
addSkillUseListener((state, actor, skillName, origin) => {
    const seat = state.generals.indexOf(actor)
    if (seat < 0) return
    const rs = reconcileStateOf(state)
    const undo: Array<() => void> = []
    for (const skill of ownedSkillsNamed(actor, skillName)) {
        // ── 阶段时机：文本写明阶段约束（阶段开头 / 阶段内触发 / ①② 多段逐段语义解析）⇒ 实际发动阶段应在允许集合内 ──
        const opening = parseSkillPhaseOpening(skill.description)
        if (opening && state.turnPhase !== undefined && !opening.phases.includes(state.turnPhase)) {
            const phaseKey = `${seat}|${skill.id}|${state.turnSerial ?? ''}|${state.turnPhase}`
            if (!rs.phaseFlagged.has(phaseKey)) {
                rs.phaseFlagged.add(phaseKey)
                const generalName = getGeneralById(actor.generalId)?.name ?? actor.generalId
                const pushed: InvariantViolation = {
                    name: 'skill-phase-mismatch',
                    message: `【${generalName}】(${actor.generalId}, 座位${seat}) 【${skill.name}】(${skill.id}) `
                        + `文本要求${opening.labels.join('或')}发动（「${opening.source}…」），实际发动阶段为${PHASE_LABEL[state.turnPhase] ?? state.turnPhase}`
                        + `（turnSerial=${state.turnSerial ?? '-'}）`,
                }
                rs.violations.push(pushed)
                undo.push(() => {
                    rs.phaseFlagged.delete(phaseKey)
                    const at = rs.violations.indexOf(pushed)
                    if (at >= 0) rs.violations.splice(at, 1)
                })
            }
        }
        const limit = parseSkillUseLimit(skill.description, skill.type)
        if (!limit) continue
        const creditKey = `${seat}|${skill.id}`
        // 主动技入口打点后，同 id 的确认询问只是这次发动的第二步：消耗额度、不重复计数
        if (origin === 'confirm') {
            const credit = rs.activeCredits.get(creditKey) ?? 0
            if (credit > 0) {
                if (credit > 1) rs.activeCredits.set(creditKey, credit - 1)
                else rs.activeCredits.delete(creditKey)
                undo.push(() => rs.activeCredits.set(creditKey, (rs.activeCredits.get(creditKey) ?? 0) + 1))
                continue
            }
        }
        const scopeKey = liveScopeKey(state, limit.scope)
        if (scopeKey === undefined) continue
        const key = `${seat}|${skill.id}|${limit.scope}|${scopeKey}`
        let bucket = rs.buckets.get(key)
        if (!bucket) {
            bucket = {
                seat,
                generalId: actor.generalId,
                skillId: skill.id,
                skillName,
                scope: limit.scope,
                scopeKey,
                max: limit.max,
                count: 0,
                flagged: false,
            }
            rs.buckets.set(key, bucket)
        }
        bucket.count += 1
        if (origin === 'active') rs.activeCredits.set(creditKey, (rs.activeCredits.get(creditKey) ?? 0) + 1)
        let pushed: InvariantViolation | undefined
        if (bucket.count > bucket.max && !bucket.flagged) {
            bucket.flagged = true
            const generalName = getGeneralById(actor.generalId)?.name ?? actor.generalId
            pushed = {
                name: `skill-${bucket.scope}-limit`,
                message: `【${generalName}】(${bucket.generalId}, 座位${seat}) 【${bucket.skillName}】(${bucket.skillId}) `
                    + `${SCOPE_LABEL[bucket.scope]}限 ${bucket.max} 次，${bucket.scope} 作用域 ${bucket.scopeKey} 内已发动 ${bucket.count} 次`,
            }
            rs.violations.push(pushed)
        }
        undo.push(() => {
            bucket!.count = Math.max(0, bucket!.count - 1)
            if (origin === 'active') {
                const left = (rs.activeCredits.get(creditKey) ?? 1) - 1
                if (left > 0) rs.activeCredits.set(creditKey, left)
                else rs.activeCredits.delete(creditKey)
            }
            if (pushed) {
                const at = rs.violations.indexOf(pushed)
                if (at >= 0) rs.violations.splice(at, 1)
                bucket!.flagged = false
            }
        })
    }
    if (undo.length === 0) return
    return () => {
        for (const fn of undo) fn()
    }
})

/**
 * 技能「视为未发动过 / 复原 / 重置」时通知对账器，把该角色对应技能的计数清零。
 *
 * 这类复原往往写在**别的**技能里（再砺→击虚、惶汗→保族、献馘→摧锋/登难、中流→全部技能……），
 * 单看被复原技能自己的文本看不出来，必须由复原处的代码显式告知，否则会被误报成超发。
 *
 * @param skillRef 技能 id、技能名，或 `'*'`（该角色全部技能，对应「武将牌上的技能视为未发动过」）
 */
export function noteSkillUsesReset(state: GameState, general: GeneralInstance, skillRef: string): void {
    const rs = reconcileByState.get(state)
    if (!rs) return
    const seat = state.generals.indexOf(general)
    if (seat < 0) return
    for (const bucket of rs.buckets.values()) {
        if (bucket.seat !== seat) continue
        if (skillRef !== '*' && bucket.skillId !== skillRef && bucket.skillName !== skillRef) continue
        bucket.count = 0
        bucket.flagged = false
    }
}

/**
 * 取走上次调用以来新记录的违例（观察者同步写入，这里只负责取出并清空）。
 * 同一个 GameState 每步调用一次（`assertStateInvariants` 或自对弈 `onStep`）。
 */
export function checkRuleReconcile(state: GameState): InvariantViolation[] {
    const rs = reconcileStateOf(state)
    // 数值类：扫上一轮以来新增的日志行（技能【名】+「摸了N张牌」对照文本静态值）
    scanSkillValueLogs(state, rs)
    if (rs.violations.length === 0) return []
    return rs.violations.splice(0, rs.violations.length)
}

/** 清掉某个 GameState 的对账进度（检查脚本造完假日志想重跑时用） */
export function resetRuleReconcile(state: GameState): void {
    reconcileByState.delete(state)
}