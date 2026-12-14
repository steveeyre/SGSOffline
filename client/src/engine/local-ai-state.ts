/**
 * 拆分 local-ai 后的模块级可变状态。
 * ESM 的 import 绑定只读，两个文件都要「写」的 let 不能各自持有，
 * 统一收在这个对象里：谁都能赋值，仍是同一份真值。
 */
import type { CollectedPlayOption } from './ai-sim'
import type {
    DiscardTrace,
    DraftTrace,
    PlayTrace,
    RespondSearch,
    RespondTrace,
    SkillTrace,
} from './local-ai-play'

export const aiState: {
    rolloutDepth: number
    rolloutSteps: number
    rolloutCloneMs: number
    rolloutCloneCount: number
    respondBranchCount: number
    collectedPlayOptions: CollectedPlayOption[] | null
    lastPlayTrace: PlayTrace | null
    lastSkillTrace: SkillTrace | null
    /**
     * 观测：最近一次出牌里所有敌方目标的基础评分。
     * 只写不读，不参与任何决策——用于离线回答「为什么打他没打残血那个」。
     */
    lastTargetScores: Array<{ index: number; score: number; hp: number }> | null
    lastRespondTrace: RespondTrace | null
    lastRespondSearch: RespondSearch | null
    lastDiscardTrace: DiscardTrace | null
    draftTraces: DraftTrace[]
} = {
    rolloutDepth: 0,
    rolloutSteps: 0,
    rolloutCloneMs: 0,
    rolloutCloneCount: 0,
    respondBranchCount: 0,
    collectedPlayOptions: null,
    lastPlayTrace: null,
    lastSkillTrace: null,
    lastTargetScores: null,
    lastRespondTrace: null,
    lastRespondSearch: null,
    lastDiscardTrace: null,
    draftTraces: [],
}
