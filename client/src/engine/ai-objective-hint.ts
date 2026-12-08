/**
 * AI 目标提示：模式层向目标层注入「这一局该盯谁」。
 *
 * 引擎不能反向依赖 modes，所以由模式在开战前注册 provider；目标层读提示，
 * 具体出牌分值仍由 ai-policy 计算。生命期与战斗绑定，dispose 必须成对调用。
 */
import type { Faction, GameState } from 'sgsoffline-shared'

export type AiObjectiveAim = 'focus' | 'protect'

export interface AiObjectiveHint {
    /** 提示只对哪个阵营生效 */
    faction: Faction
    aim: AiObjectiveAim
    /** 视角内的角色下标（与 state.generals 对齐） */
    targetIndex: number
    priority: number
    reason: string
    /** 围绕目标排序的动作 key；缺省按目标层默认序列 */
    sequence?: string[]
    /** 禁止 AI 用伤害动作把该目标打死（生擒关） */
    avoidKillIndex?: number
}

export type AiObjectiveProvider = (state: GameState, faction: Faction) => AiObjectiveHint | null

const providers: AiObjectiveProvider[] = []

/** 注册 provider；返回值必须在本场战斗结束时调用 */
export function registerAiObjectiveProvider(provider: AiObjectiveProvider): () => void {
    providers.push(provider)
    let disposed = false
    return () => {
        if (disposed) return
        disposed = true
        const at = providers.indexOf(provider)
        if (at >= 0) providers.splice(at, 1)
    }
}

/** 取最近注册、且对当前阵营生效的提示 */
export function aiObjectiveHint(state: GameState, faction: Faction): AiObjectiveHint | null {
    for (let i = providers.length - 1; i >= 0; i--) {
        const hint = providers[i](state, faction)
        if (hint && hint.faction === faction) return hint
    }
    return null
}

/** 测试用：清空注册表，避免用例之间串味 */
export function clearAiObjectiveProviders(): void {
    providers.length = 0
}
