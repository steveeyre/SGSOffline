/**
 * 「重铸一张牌」的统一通知钩子。
 *
 * 新镇舷写作“当你重铸一张牌时”，不再只盯镇舷自身；铁索连环的火重铸与其他技能的
 * 重铸都要进入同一套阶段记录。用注册表保持单向依赖，避免 card-use 反向 import 技能包。
 */
import type { Card, GameState, GeneralInstance } from 'sgsoffline-shared'

export type RecastHook = (state: GameState, general: GeneralInstance, card: Card) => void

const hooks: RecastHook[] = []

export function registerRecastHook(fn: RecastHook): void {
    if (!hooks.includes(fn)) hooks.push(fn)
}

export function notifyRecast(state: GameState, general: GeneralInstance, card: Card): void {
    for (const fn of hooks) fn(state, general, card)
}