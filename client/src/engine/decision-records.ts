/**
 * AI 决策记录：把「规则 AI 刚做了什么、看到哪些候选、各多少分」整理成可序列化的记录数据。
 *
 * 分成纯函数是因为两条路径都要用它：
 * - 本地同步：算完立刻 `recordDecision` 落到本局记录；
 * - Worker：记录在别的线程算出来，随消息返回，再由主线程落库。
 *
 * 两边共用这一个函数，格式与顺序就不会各自漂移。
 */
import type { GameState } from 'sgsoffline-shared'
import { describeOption, takeDraftTraces, takeSkillTrace } from './local-ai'
import { takePlayTrace } from './local-ai-play'
import type { DecisionInput, DecisionSnapshot } from './match-log'

export interface AiDecisionBatch {
    /** 这次决策产生的记录（选将可能一次多条） */
    inputs: DecisionInput[]
    /** 进入宏动作搜索的耗时；没进搜索是 0 */
    searchMs: number
}

export function buildAiDecisionRecords(
    state: GameState,
    snapshot: DecisionSnapshot,
    logFrom: number,
): AiDecisionBatch {
    const play = takePlayTrace()
    const skill = takeSkillTrace()
    const drafts = takeDraftTraces()
    const searchMs = play?.search ? play.search.elapsedMs : 0
    const inputs: DecisionInput[] = []
    if (!play && !skill && drafts.length === 0) return { inputs, searchMs }
    // 日志文案在主线程与 Worker 里是同一份 state，取法一致
    const logs = state.log.slice(logFrom).map(l => l.text)
    const seat = Math.max(0, state.activeGeneralIndex)
    for (const draft of drafts) {
        const winner = draft.candidates.find(c => c.chosen)
        inputs.push({
            logFrom,
            kind: 'pick',
            source: 'rule',
            side: 'ai',
            seat,
            plan: draft.phase,
            snapshot,
            candidates: draft.candidates.map(c => ({
                id: c.id,
                ruleId: `draft:${draft.phase}`,
                label: c.id,
                score: c.score,
                chosen: c.chosen,
            })),
            chosen: winner
                ? { id: winner.id, ruleId: `draft:${draft.phase}`, label: winner.id, score: winner.score, chosen: true }
                : null,
            logs,
        })
    }
    if (play) {
        const winner = play.candidates.find(c => c.chosen)
        inputs.push({
            logFrom,
            kind: 'play',
            source: 'rule',
            side: 'ai',
            seat,
            plan: play.plan,
            snapshot,
            candidates: play.candidates.map(c => ({
                id: c.key,
                ruleId: c.key,
                label: describeOption(c.key),
                score: c.score,
                finalScore: c.final,
                chosen: c.chosen,
            })),
            chosen: winner
                ? {
                    id: winner.key,
                    ruleId: winner.key,
                    label: describeOption(winner.key),
                    score: winner.score,
                    finalScore: winner.final,
                    chosen: true,
                }
                : null,
            logs,
        })
    }
    if (skill) {
        inputs.push({
            logFrom,
            kind: 'skill',
            source: 'rule',
            side: 'ai',
            seat,
            plan: skill.skillId,
            snapshot,
            candidates: skill.options.map(action => ({
                id: `${skill.skillId}->${action}`,
                ruleId: skill.skillId,
                label: action,
                score: 0,
                chosen: action === skill.chosen,
            })),
            chosen: {
                id: `${skill.skillId}->${skill.chosen}`,
                ruleId: skill.skillId,
                label: skill.chosen,
                score: 0,
                chosen: true,
            },
            logs,
        })
    }
    return { inputs, searchMs }
}
