/**
 * 自对弈失误分类：把“明显不该这样走”的决策从 trace 里挑出来，按类型计数。
 *
 * 只统计规则上明确错误的动作，不评价风格差异；命中数用于看改动有没有
 * 把某类失误压下去，比单看总胜率更敏感。
 */
import { Faction, ResponseType } from 'sgs3v3-shared'
import type { PlayTrace, RespondTrace } from '../../src/engine/local-ai'

export interface DecisionTrace {
    seed: number
    step: number
    round: number
    faction?: Faction
    activeIndex: number
    play?: PlayTrace
    respond?: RespondTrace
}

export type MistakeKind =
    | 'missed-kill'
    | 'focus-drift'
    | 'landlord-passive'
    | 'wasted-negate'
    | 'missed-critical-negate'
    | 'dodge-decline-lethal'

export interface Mistake {
    kind: MistakeKind
    seed: number
    step: number
    detail: string
}

const KILL_KEYS = new Set([
    'slash', 'lihuo', 'longdan', 'wusheng', 'duel', 'fire_attack',
    'barbarians', 'arrows', 'wine',
])

const PRESSURE_KEYS = new Set([
    ...KILL_KEYS,
    'overindulgence', 'supply_shortage', 'dismantle', 'steal', 'borrow_sword',
])

const PASSIVE_VALUE_KEYS = new Set(['draw_two', 'harvest', 'peach'])

function chosenKey(play: PlayTrace): string | null {
    return play.candidates.find((candidate) => candidate.chosen)?.key ?? null
}

function hasCandidate(play: PlayTrace, keys: Set<string>): boolean {
    return play.candidates.some((candidate) => keys.has(candidate.key))
}

function scoreOf(play: PlayTrace, key: string): number {
    return play.candidates.find((candidate) => candidate.key === key)?.score ?? -Infinity
}

/** 响应期失误：无懈的性价比、该出闪却硬吃致死伤害 */
function classifyRespondMistake(trace: DecisionTrace, respond: RespondTrace): Mistake | null {
    const meta = respond.meta as Record<string, unknown>
    const negateValue = typeof meta.negateValue === 'number' ? meta.negateValue : undefined
    const teamNegates = typeof meta.teamNegates === 'number' ? meta.teamNegates : 0

    if (respond.pendingType === 'negate' && negateValue !== undefined) {
        if (respond.chosen === 'negate:play' && negateValue < 50) {
            return {
                kind: 'wasted-negate', seed: trace.seed, step: trace.step,
                detail: `无懈价值仅 ${negateValue}，仍然打出`,
            }
        }
        if (respond.chosen !== 'negate:play' && negateValue >= 85 && teamNegates > 0) {
            return {
                kind: 'missed-critical-negate', seed: trace.seed, step: trace.step,
                detail: `无懈价值 ${negateValue}，团队有 ${teamNegates} 张却放弃`,
            }
        }
        return null
    }

    const dodgeTypes = new Set<string>([ResponseType.DODGE, ResponseType.AOE_DODGE])
    if (dodgeTypes.has(respond.pendingType) && respond.chosen.endsWith(':decline')) {
        const hold = meta.hold as { hold?: boolean } | undefined
        const currentDamage = typeof meta.currentDamage === 'number' ? meta.currentDamage : 1
        const hp = typeof meta.hp === 'number' ? meta.hp : 99
        if (meta.dodgeAvailable === true && !hold?.hold && currentDamage >= hp) {
            return {
                kind: 'dodge-decline-lethal', seed: trace.seed, step: trace.step,
                detail: `有闪却硬吃 ${currentDamage} 点伤害（体力 ${hp}）`,
            }
        }
    }
    return null
}

/** 命中返回一种失误；同一决策只归入最严重的一类 */
export function classifyMistake(
    trace: DecisionTrace,
    opts: { firstOfTurn?: boolean } = {},
): Mistake | null {
    if (trace.respond) return classifyRespondMistake(trace, trace.respond)
    const play = trace.play
    if (!play) return null
    const chosen = chosenKey(play)
    if (!chosen) return null
    const objective = play.objective

    // 已经进入斩杀线，却既没补刀也没做酒/铁索这类前置
    if (objective?.kind === 'focus-core' && objective.reason.includes('斩杀') &&
        !KILL_KEYS.has(chosen)) {
        return {
            kind: 'missed-kill', seed: trace.seed, step: trace.step,
            detail: `${objective.reason}，却选择了 ${chosen}`,
        }
    }

    // 集火目标明确，却去摸牌/上装备，且伤害候选的分数并不低
    if (objective?.kind === 'focus-core' && (PASSIVE_VALUE_KEYS.has(chosen) || chosen.startsWith('equip_')) &&
        hasCandidate(play, KILL_KEYS) &&
        Math.max(...[...KILL_KEYS].map((key) => scoreOf(play, key))) >=
            scoreOf(play, chosen)) {
        return {
            kind: 'focus-drift', seed: trace.seed, step: trace.step,
            detail: `集火目标未变，却选择了 ${chosen}`,
        }
    }

    // 地主首回合的第一手没有做任何压制（伤害或延时控制）
    if (opts.firstOfTurn && trace.faction === Faction.WARM && trace.round === 1 &&
        trace.activeIndex === 0 && !PRESSURE_KEYS.has(chosen)) {
        return {
            kind: 'landlord-passive', seed: trace.seed, step: trace.step,
            detail: `地主首回合选择了 ${chosen}`,
        }
    }

    return null
}

export function summarizeMistakes(mistakes: Mistake[]): Record<MistakeKind, number> {
    const out: Record<MistakeKind, number> = {
        'missed-kill': 0,
        'focus-drift': 0,
        'landlord-passive': 0,
        'wasted-negate': 0,
        'missed-critical-negate': 0,
        'dodge-decline-lethal': 0,
    }
    for (const mistake of mistakes) out[mistake.kind]++
    return out
}
