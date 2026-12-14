/**
 * 视角卡技能区的「省略顺序」——纯函数，不碰 DOM。
 *
 * 底边带高度固定、技能区不滚动，放不下时按这里的优先级从「最不要紧的」开始收进「…」。
 * 抽成独立文件是为了能在 `checks/` 里直接断言顺序（组件本身要跑 React，检查里不方便拉）。
 */
import { SkillType, type GeneralClientView } from 'sgsoffline-shared'
import type { SkillDef } from './skill-buttons'

/** 主动技能按钮的优先级：0，永远最后才省略 */
export const BUTTON_PRIORITY = 0

/**
 * 折叠优先级：数值越大越先被「…」省略。
 *
 * 已用完的限定技与已触发的觉醒技最不重要（它们不会再触发），锁定技次之（不需要玩家操作），
 * 未用的限定技与授予技保持可见。主动技能按钮是 0，永远最后才省略。
 */
export function tagPriorityOf(tag: SkillDef, general: GeneralClientView): number {
    if (tag.type === SkillType.LIMITED && (general.usedLimitedSkills ?? []).includes(tag.id)) return 3
    if (tag.type === SkillType.AWAKENED && general.awakened) return 3
    if (tag.type === SkillType.LOCKED) return 2
    return 1
}

export interface FoldCandidate {
    key: string
    priority: number
}

/**
 * 省略顺序：优先级高的先收；同优先级时**靠后**的先收（保持前面的常用技能在视野里）。
 * 返回的是 key 序列，调用方取前 N 个当「已省略」。
 */
export function foldOrderOf(items: FoldCandidate[]): string[] {
    return items
        .map((item, index) => ({ key: item.key, priority: item.priority, index }))
        .sort((a, b) => (b.priority - a.priority) || (b.index - a.index))
        .map((entry) => entry.key)
}
