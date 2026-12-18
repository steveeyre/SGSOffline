/**
 * 模式层的规则钩子：摸牌阶段数量修正、出【杀】前的拦截。
 *
 * 与 damage.ts 的伤害钩子同构——不注册时引擎行为完全不变，
 * 爬塔模式用它把战法规则接到既有结算上，而不必在引擎里写模式判断。
 */
import type { Card, GameState, GeneralInstance } from 'sgsoffline-shared'

/** 摸牌阶段数量修正：返回修正后的摸牌数 */
export type DrawPhaseHook = (
    state: GameState,
    general: GeneralInstance,
    count: number,
) => number

/** 出【杀】前钩子：返回 false 表示此【杀】被取消（牌尚未支付，仍留在手里） */
export type SlashPreHook = (
    state: GameState,
    attacker: GeneralInstance,
    targets: GeneralInstance[],
    card: Card,
) => boolean

/** 【杀】被【闪】抵消后触发（目标已成功闪避） */
export type SlashDodgedHook = (
    state: GameState,
    attacker: GeneralInstance | null,
    target: GeneralInstance,
    card?: Card,
) => void

/** 【无懈可击】成功抵消或反制之后触发 */
export type NegateResolvedHook = (state: GameState, user: GeneralInstance) => void

/** 无懈窗口最终判定某张锦囊被无懈（结算生效前）时触发 */
export type NegateCanceledHook = (
    state: GameState,
    nw: { trickCardId?: string; trickUserIndex: number; trickTargetIndex: number; trickCardName: string },
) => void

/** 【铁索连环】结算完成（横置 / 重置）后触发，用于追加横置目标 */
export type IronChainHook = (
    state: GameState,
    user: GeneralInstance,
    targets: GeneralInstance[],
) => void

const drawPhaseHooks: DrawPhaseHook[] = []
const slashPreHooks: SlashPreHook[] = []
const slashDodgedHooks: SlashDodgedHook[] = []
const negateResolvedHooks: NegateResolvedHook[] = []
const negateCanceledHooks: NegateCanceledHook[] = []
const ironChainHooks: IronChainHook[] = []

export function registerSlashDodgedHook(hook: SlashDodgedHook): () => void {
    slashDodgedHooks.push(hook)
    return () => {
        const i = slashDodgedHooks.indexOf(hook)
        if (i >= 0) slashDodgedHooks.splice(i, 1)
    }
}

export function clearSlashDodgedHooks(): void {
    slashDodgedHooks.length = 0
}

export function applySlashDodgedHooks(
    state: GameState,
    attacker: GeneralInstance | null,
    target: GeneralInstance,
    card?: Card,
): void {
    for (const hook of slashDodgedHooks) hook(state, attacker, target, card)
}

export function registerNegateResolvedHook(hook: NegateResolvedHook): () => void {
    negateResolvedHooks.push(hook)
    return () => {
        const i = negateResolvedHooks.indexOf(hook)
        if (i >= 0) negateResolvedHooks.splice(i, 1)
    }
}

export function clearNegateResolvedHooks(): void {
    negateResolvedHooks.length = 0
}

export function applyNegateResolvedHooks(state: GameState, user: GeneralInstance): void {
    for (const hook of negateResolvedHooks) hook(state, user)
}

export function registerNegateCanceledHook(hook: NegateCanceledHook): () => void {
    negateCanceledHooks.push(hook)
    return () => {
        const i = negateCanceledHooks.indexOf(hook)
        if (i >= 0) negateCanceledHooks.splice(i, 1)
    }
}

export function applyNegateCanceledHooks(
    state: GameState,
    nw: { trickCardId?: string; trickUserIndex: number; trickTargetIndex: number; trickCardName: string },
): void {
    for (const hook of negateCanceledHooks) hook(state, nw)
}

export function registerIronChainHook(hook: IronChainHook): () => void {
    ironChainHooks.push(hook)
    return () => {
        const i = ironChainHooks.indexOf(hook)
        if (i >= 0) ironChainHooks.splice(i, 1)
    }
}

export function clearIronChainHooks(): void {
    ironChainHooks.length = 0
}

export function applyIronChainHooks(
    state: GameState,
    user: GeneralInstance,
    targets: GeneralInstance[],
): void {
    for (const hook of ironChainHooks) hook(state, user, targets)
}

export function registerDrawPhaseHook(hook: DrawPhaseHook): () => void {
    drawPhaseHooks.push(hook)
    return () => {
        const i = drawPhaseHooks.indexOf(hook)
        if (i >= 0) drawPhaseHooks.splice(i, 1)
    }
}

export function clearDrawPhaseHooks(): void {
    drawPhaseHooks.length = 0
}

export function applyDrawPhaseHooks(
    state: GameState,
    general: GeneralInstance,
    count: number,
): number {
    let out = count
    for (const hook of drawPhaseHooks) out = Math.max(0, hook(state, general, out))
    return out
}

export function registerSlashPreHook(hook: SlashPreHook): () => void {
    slashPreHooks.push(hook)
    return () => {
        const i = slashPreHooks.indexOf(hook)
        if (i >= 0) slashPreHooks.splice(i, 1)
    }
}

export function clearSlashPreHooks(): void {
    slashPreHooks.length = 0
}

export function applySlashPreHooks(
    state: GameState,
    attacker: GeneralInstance,
    targets: GeneralInstance[],
    card: Card,
): boolean {
    for (const hook of slashPreHooks) {
        if (!hook(state, attacker, targets, card)) return false
    }
    return true
}
export type CardTargetedHook = (
    state: GameState,
    user: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
) => void

/** 牌被无效 / 抵消（防具、藤甲、无懈等）后通知；cardId 与目标下标用于按牌补偿 */
export type CardNullifiedHook = (state: GameState, cardId: string, targetIndex: number) => void

const cardTargetedHooks: CardTargetedHook[] = []
const cardNullifiedHooks: CardNullifiedHook[] = []

export function registerCardTargetedHook(hook: CardTargetedHook): () => void {
    cardTargetedHooks.push(hook)
    return () => {
        const i = cardTargetedHooks.indexOf(hook)
        if (i >= 0) cardTargetedHooks.splice(i, 1)
    }
}

export function applyCardTargetedHooks(
    state: GameState,
    user: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
): void {
    for (const hook of cardTargetedHooks) hook(state, user, card, targets)
}

export function registerCardNullifiedHook(hook: CardNullifiedHook): () => void {
    cardNullifiedHooks.push(hook)
    return () => {
        const i = cardNullifiedHooks.indexOf(hook)
        if (i >= 0) cardNullifiedHooks.splice(i, 1)
    }
}

export function applyCardNullifiedHooks(state: GameState, cardId: string, targetIndex: number): void {
    for (const hook of cardNullifiedHooks) hook(state, cardId, targetIndex)
}
