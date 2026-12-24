/**
 * 开发/检查构建用的运行时 invariant 监控。
 *
 * 只在 `SGS_INVARIANT_MONITOR=1`（或 setInvariantMonitorEnabled(true)）时生效，
 * 生产/普通对局不额外付费。自对弈循环每一步结束后调用一次，违例带 seed + step + 检查名
 * 直接抛出，让 batch-selfplay 的 failing.jsonl / repro dump 能自动抓到最小复现点。
 *
 * 首批 invariant（宁少勿误报，后续按误报/漏报逐步加）：
 *   1. card-zone-duplicate  同一张牌 id 同时出现在多个牌区（牌堆/弃牌堆/手牌/装备区/判定区）
 *   2. hp-bounds            体力 > 上限，或体力上限为负
 *   3. pending-index        确认询问的 targetGeneralIndex 越界
 *   4. locked-mandatory     锁定技的 SKILL_ACTIVATE_CONFIRM 没声明 mandatory: true（界面会出现「放弃」）
 *   5. 规则对账器（rule-reconciler.ts）的条款违例：技能文本写明的「每回合/每轮/每阶段限 N 次」超发、
 *      限定技发动多次等（只在 assertStateInvariants 里追加，checkStateInvariants 仍是纯状态检查）。
 *
 * 注意：不检查「询问目标是否拥有 context.skillId」——放逐二选一、别君等子询问会问被影响者，
 * 目标本来就不拥有发起者的技能；实测会误报，故不设此 invariant。
 */
import { GameState, GeneralInstance, ResponseType, SkillType, type PendingResponse } from 'sgsoffline-shared'
import type { PendingContext } from './pending-context'
import { getSkillDefById } from './generals'
import { checkRuleReconcile } from './rule-reconciler'

export interface InvariantViolation {
    name: string
    message: string
}

// 浏览器里没有 Node 的 process 全局，直接读 process.env 会在模块求值时抛 ReferenceError，
// 让整条 import 链（selfplay-loop → 爬塔等）白屏；这里做一次可用性判断。
const envMonitorEnabled =
    typeof process !== 'undefined' && process.env ? process.env.SGS_INVARIANT_MONITOR === '1' : false
let monitorEnabled = envMonitorEnabled

export function setInvariantMonitorEnabled(enabled: boolean): void {
    monitorEnabled = enabled
}

const zoneCards = (state: GameState): Array<{ zone: string; ids: string[] }> => {
    const out: Array<{ zone: string; ids: string[] }> = []
    out.push({ zone: 'deck', ids: state.deck.map((c) => c.id) })
    out.push({ zone: 'discard', ids: state.discard.map((c) => c.id) })
    state.generals.forEach((g, i) => {
        out.push({ zone: `g${i}.hand`, ids: g.hand.map((c) => c.id) })
        out.push({
            zone: `g${i}.equip`,
            ids: Object.values(g.equip ?? {}).filter(Boolean).map((c) => (c as { id: string }).id),
        })
        out.push({ zone: `g${i}.judge`, ids: (g.judgeZone ?? []).map((c) => c.id) })
    })
    return out
}

function checkCardZoneDuplicates(state: GameState): InvariantViolation[] {
    const seen = new Map<string, string>()
    const dupes = new Map<string, Set<string>>()
    for (const { zone, ids } of zoneCards(state)) {
        for (const id of ids) {
            const first = seen.get(id)
            if (first !== undefined) {
                if (!dupes.has(id)) dupes.set(id, new Set([first]))
                dupes.get(id)!.add(zone)
            } else {
                seen.set(id, zone)
            }
        }
    }
    if (dupes.size === 0) return []
    const detail = [...dupes.entries()].slice(0, 4)
        .map(([id, zones]) => `${id} @ ${[...zones].join(' / ')}`).join('；')
    return [{ name: 'card-zone-duplicate', message: `牌 id 重复出现在多个牌区：${detail}` }]
}

function checkHpBounds(state: GameState): InvariantViolation[] {
    const bad: string[] = []
    state.generals.forEach((g: GeneralInstance, i) => {
        if (g.maxHp < 0 || g.hp > g.maxHp) bad.push(`g${i}(${g.generalId}) hp=${g.hp}/${g.maxHp}`)
    })
    if (bad.length === 0) return []
    return [{ name: 'hp-bounds', message: `体力越界：${bad.slice(0, 4).join('；')}` }]
}

function checkPending(state: GameState): InvariantViolation[] {
    const violations: InvariantViolation[] = []
    for (const pending of state.pendingResponseQueue ?? []) {
        const p = pending as PendingResponse
        const targetIdx = p.targetGeneralIndex
        const target = Number.isInteger(targetIdx) ? state.generals[targetIdx] : undefined
        if (p.type === ResponseType.SKILL_ACTIVATE_CONFIRM) {
            if (!target || targetIdx < 0 || targetIdx >= state.generals.length) {
                violations.push({
                    name: 'pending-index',
                    message: `SKILL_ACTIVATE_CONFIRM targetGeneralIndex 越界：${targetIdx}（场上 ${state.generals.length} 人）`,
                })
                continue
            }
            const ctx = p.context as PendingContext | undefined
            const skillId = typeof ctx?.skillId === 'string' ? ctx.skillId : undefined
            const def = skillId ? getSkillDefById(skillId) : undefined
            if (def?.type === SkillType.LOCKED && typeof ctx?.mandatory !== 'boolean') {
                violations.push({
                    name: 'locked-mandatory',
                    message: `锁定技【${def.name}】(${skillId}) 的确认询问缺少 mandatory 声明（true 不可放弃 / false 显式可放弃）`,
                })
            }
        }
    }
    return violations
}

/** 纯检查：返回当前状态的全部 invariant 违例 */
export function checkStateInvariants(state: GameState): InvariantViolation[] {
    return [
        ...checkCardZoneDuplicates(state),
        ...checkHpBounds(state),
        ...checkPending(state),
    ]
}

export interface InvariantMeta {
    seed?: number
    step?: number
}

export class InvariantViolationError extends Error {
    readonly violations: InvariantViolation[]
    readonly seed?: number
    readonly step?: number
    constructor(violations: InvariantViolation[], meta: InvariantMeta = {}) {
        const primary = violations[0]
        super(`[invariant:${primary.name}] seed=${meta.seed ?? '?'} step=${meta.step ?? '?'} ${primary.message}`
            + (violations.length > 1 ? `（另有 ${violations.length - 1} 条）` : ''))
        this.name = 'InvariantViolationError'
        this.violations = violations
        this.seed = meta.seed
        this.step = meta.step
    }
}

/** 开启监控时检查状态并立刻抛出（错误信息带 seed/step/检查名，供批量自对弈抓取） */
export function assertStateInvariants(state: GameState, meta: InvariantMeta = {}): void {
    if (!monitorEnabled) return
    const violations = [
        ...checkStateInvariants(state),
        // 规则对账器是有状态的（按 state.log 游标增量对账），所以只挂在 assert 这层，不放 checkStateInvariants
        ...checkRuleReconcile(state),
    ]
    if (violations.length > 0) throw new InvariantViolationError(violations, meta)
}