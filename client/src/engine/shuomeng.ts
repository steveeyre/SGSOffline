/**
 * 说盟（孙乾）：每个阶段结束时，如果你本阶段失去至少2张牌，你可以与一名角色拼点。
 * 若你赢，视为你使用【无中生有】；若你没赢，视为其对你使用【过河拆桥】。
 *
 * 「本阶段失去过」按牌 id 统计：每个阶段结束的检查点把当前区域（手牌 / 装备 / 判定）
 * 的牌 id 与上个检查点比较，差集就是本阶段失去的牌。与典财（吕范）同一口径，
 * 好处是不必给两百多处弃牌 / 交牌 / 被拿的代码各插一个计数钩子。
 *
 * 六个阶段结束的检查点分别落在 turn-manager / turn-phase-flow / turn-discard-phase /
 * turn-finish，询问结算完由 resumeShuomengPhase（turn-manager）按 resume 标签续接。
 */
import { Card, GameState, GeneralInstance, ResponseType } from 'sgsoffline-shared'
import { addLog } from './game-state'
import { getGeneralName } from './generals'
import { generalHasSkill as hasSkillById } from './skill-state'
import { currentPhaseKey } from './game-actions/base'

/** 说盟检查点对应的阶段，结算完据此回到该阶段的流程 */
export type ShuomengResume = 'prep' | 'judge' | 'draw' | 'action' | 'discard' | 'end'

/** 角色拥有的牌 id（手牌 / 装备区）；判定区的牌不属于角色，离开判定区不算失去牌 */
function areaCardIds(general: GeneralInstance): string[] {
    return [
        ...general.hand.map(c => c.id),
        ...Object.values(general.equip).filter((c): c is Card => !!c).map(c => c.id),
    ]
}

/**
 * 阶段结束检查点：刷新“上个检查点”快照，并在本阶段失去至少两张牌时询问说盟。
 * 返回 true 表示已经排上询问，调用方必须立刻 return，等响应里续接。
 */
export function maybeShuomengPhaseEnd(
    state: GameState,
    resume: ShuomengResume,
    extra: { skipAction?: boolean; skipDraw?: boolean; phaseKey?: string } = {},
): boolean {
    const phaseKey = extra.phaseKey ?? currentPhaseKey(state)
    let asked = false
    for (const general of state.generals) {
        if (!general.alive || !hasSkillById(general, 'sunqian_shuomeng')) continue
        const isJie = hasSkillById(general, 'sunqian_jie_shuomeng')
        // 基础孙乾只在出牌阶段结束时发动；界孙乾每个阶段结束时且需本阶段失去至少两张牌
        if (!isJie && resume !== 'action') continue
        // 同一个阶段只评估一次：结束阶段的阶段键与弃牌阶段会重合，用 phaseKey 覆盖区分
        if (general.shuomengSnapshotPhase === phaseKey) continue
        const baseline = general.shuomengPhaseIds
        const current = areaCardIds(general)
        const currentSet = new Set(current)
        const lost = baseline ? baseline.filter(id => !currentSet.has(id)).length : 0
        general.shuomengPhaseIds = current
        general.shuomengSnapshotPhase = phaseKey
        if (asked) continue
        if (isJie && lost < 2) continue
        if (general.hand.length === 0) continue
        const candidates = state.generals
            .map((g, idx) => ({ g, idx }))
            .filter(({ g }) => g.alive && g !== general && g.hand.length > 0)
            .map(({ idx }) => idx)
        if (candidates.length === 0) continue
        const gainTarget = isJie ? '另一名其他角色' : '一名角色'
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_SHUOMENG_TARGET,
            targetGeneralIndex: state.generals.indexOf(general),
            context: {
                skillId: 'sunqian_shuomeng',
                skillName: '说盟',
                description: isJie
                    ? `本阶段失去了${lost}张牌：与${gainTarget}拼点，赢→视为使用【无中生有】，没赢→其视为对你使用【过河拆桥】`
                    : `出牌阶段结束：与${gainTarget}拼点，赢→视为使用【无中生有】，否则其视为对你使用【过河拆桥】`,
                candidateIndices: candidates,
                sunqian_shuomeng_resume: resume,
                sunqian_shuomeng_skipAction: !!extra.skipAction,
                sunqian_shuomeng_skipDraw: !!extra.skipDraw,
            },
        })
        addLog(state, isJie
            ? `【${getGeneralName(general)}】可发动【说盟】（本阶段失去${lost}张牌）`
            : `【${getGeneralName(general)}】可发动【说盟】`)
        asked = true
    }
    return asked
}
