/**
 * 「交给其他角色牌」完成后的通知钩子。
 *
 * `respond.ts` 的 SKILL_GIVE_CARDS 是所有「交给」流程的唯一出口：弘援、谦雅、
 * 定州、各种给牌技都从这里把牌移动到接收者手里。推诚（谋黄权）与萦香（族荀莳）
 * 都要在这个动作之后结算，但 respond 不能反向 import 具体技能包（会成环），
 * 所以把通知做成注册表：技能包在模块求值时登记，respond 只负责调用。
 *
 * 与 `damage-aftershock.ts` 同一套写法：本文件只依赖 shared 类型。
 */
import type { Card, GameState, GeneralInstance } from 'sgsoffline-shared'

export type GiveCardsHook = (
    state: GameState,
    giver: GeneralInstance,
    receiver: GeneralInstance,
    cards: Card[],
    skillId: string | undefined,
) => void

const hooks: GiveCardsHook[] = []

export function registerGiveCardsHook(fn: GiveCardsHook): void {
    if (!hooks.includes(fn)) hooks.push(fn)
}

export function runGiveCardsHooks(
    state: GameState,
    giver: GeneralInstance,
    receiver: GeneralInstance,
    cards: Card[],
    skillId?: string,
): void {
    if (cards.length === 0) return
    for (const fn of hooks) fn(state, giver, receiver, cards, skillId)
}
