/**
 * AI 响应分支的注入依赖。
 *
 * B2 第 2 步把 4 个家族函数从 ai-respond-branches.ts 搬到 ai-respond/ 之后，这些依赖
 * 必须有个不依赖那个文件的落点，否则会形成「块文件 → ai-respond-branches → 块文件」的循环。
 *
 * 用法：init 在 local-ai.ts 顶部调用一次；块文件直接 import 具体的 `let`（ESM 活绑定），
 * 因此 init 必须在第一次响应之前执行完毕。
 */
import type { Card, Faction, GameState, GeneralInstance } from 'sgsoffline-shared'
import type { GeneralView } from '../ai-respond-helpers'

export interface AiRespondBranchDeps {
    aliveEnemies: (state: GameState, playerId: string) => Array<{ g: GeneralView; index: number }>
    myGenerals: (state: GameState, playerId: string) => Array<{ g: GeneralView; index: number }>
    equippedCards: (g: GeneralView | undefined) => Card[]
    isDodge: (card: Card) => boolean
    isEnemy: (state: GameState, g: { faction: Faction }, playerId: string) => boolean
    isPeach: (card: Card) => boolean
    isSlash: (card: Card) => boolean
    lowestValueCardsWithEquip: (g: GeneralView | undefined, count: number, excludeIds?: string[]) => string[]
    lowestValueCards: (hand: Card[], count: number) => string[]
    equipCardValue: (card: Card) => number
    lixunWillPrevent: (state: GameState, targetIndex: number) => boolean
    xiaofanResponseCandidates: (
        state: GameState, general: GeneralInstance, kind: 'dodge' | 'slash' | 'peach', dying?: GeneralInstance,
    ) => Card[]
    xiaofanResponseWorth: (state: GameState, general: GeneralInstance) => boolean
    guanxingDrawValue: (state: GameState, selfIndex: number, card: Card) => number
    getRolloutDepth: () => number
    isRedCard: (card: Card) => boolean
    isDelayedTrickInJudgeZone: (card: Card) => boolean
}

// 全部导出：块文件按需 import（ESM 活绑定，init 之后读到的是注入值）
export let aliveEnemies: AiRespondBranchDeps['aliveEnemies']
export let myGenerals: AiRespondBranchDeps['myGenerals']
export let equippedCards: AiRespondBranchDeps['equippedCards']
export let isDodge: AiRespondBranchDeps['isDodge']
export let isEnemy: AiRespondBranchDeps['isEnemy']
export let isPeach: AiRespondBranchDeps['isPeach']
export let isSlash: AiRespondBranchDeps['isSlash']
export let lowestValueCardsWithEquip: AiRespondBranchDeps['lowestValueCardsWithEquip']
export let lowestValueCards: AiRespondBranchDeps['lowestValueCards']
export let equipCardValue: AiRespondBranchDeps['equipCardValue']
export let lixunWillPrevent: AiRespondBranchDeps['lixunWillPrevent']
export let xiaofanResponseCandidates: AiRespondBranchDeps['xiaofanResponseCandidates']
export let xiaofanResponseWorth: AiRespondBranchDeps['xiaofanResponseWorth']
export let guanxingDrawValue: AiRespondBranchDeps['guanxingDrawValue']
export let getRolloutDepth: AiRespondBranchDeps['getRolloutDepth']
export let isRedCard: AiRespondBranchDeps['isRedCard']
export let isDelayedTrickInJudgeZone: AiRespondBranchDeps['isDelayedTrickInJudgeZone']

export function initAiRespondBranches(deps: AiRespondBranchDeps): void {
    aliveEnemies = deps.aliveEnemies
    myGenerals = deps.myGenerals
    equippedCards = deps.equippedCards
    isDodge = deps.isDodge
    isEnemy = deps.isEnemy
    isPeach = deps.isPeach
    isSlash = deps.isSlash
    lowestValueCardsWithEquip = deps.lowestValueCardsWithEquip
    lowestValueCards = deps.lowestValueCards
    equipCardValue = deps.equipCardValue
    lixunWillPrevent = deps.lixunWillPrevent
    xiaofanResponseCandidates = deps.xiaofanResponseCandidates
    xiaofanResponseWorth = deps.xiaofanResponseWorth
    guanxingDrawValue = deps.guanxingDrawValue
    getRolloutDepth = deps.getRolloutDepth
    isRedCard = deps.isRedCard
    isDelayedTrickInJudgeZone = deps.isDelayedTrickInJudgeZone
}
