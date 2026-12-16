/**
 * 主动技的「出牌阶段结算」分派表。
 *
 * 背景：`skill-use.ts` 是核心结算文件，按包的规范它**不能** `from './xxx-skills'`
 * 去认具体武将（见 `_import-guard-check` 的 PACK_VALUE_IMPORT 基线：只许变短）。
 * 但主动技要拿 `targets / cardIds`，光靠 `registerSkillResponse` 的响应表接不上。
 *
 * 于是技能包在自己的模块里 `registerSkillUseCase(id, fn)`，`skill-use.ts` 的 switch
 * 落到 default 之前先查这张表——包与核心之间只剩一个字符串。
 */
import type { GameState, GeneralInstance } from 'sgsoffline-shared'

export interface SkillUseCaseArgs {
    state: GameState
    general: GeneralInstance
    targets: GeneralInstance[]
    cardIds: string[]
    phaseKey?: string
}

type SkillUseCase = (args: SkillUseCaseArgs) => { error: string } | void

const cases = new Map<string, SkillUseCase>()

export function registerSkillUseCase(skillId: string, fn: SkillUseCase): void {
    cases.set(skillId, fn)
}

export function getSkillUseCase(skillId: string): SkillUseCase | undefined {
    return cases.get(skillId)
}

/** 已登记的主动技（给检查用） */
export function registeredSkillUseCases(): string[] {
    return [...cases.keys()]
}