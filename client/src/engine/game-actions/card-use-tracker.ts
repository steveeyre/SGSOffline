/**
 * 「上一名使用回复牌 / 伤害牌的角色」记账（刘繇【狭局】用）。
 *
 * 中立模块：不 import 任何技能包，也不认识具体武将（只记 state.generals 的下标），
 * 让 card-play / respond-confirm 这些核心文件可以安全调用（不触碰 import-guard 基线）。
 *
 * 口径：
 * - 回复牌：【桃】、【桃园结义】，以及濒死时当【桃】用的【酒】。
 * - 伤害牌：杀类（普通 / 火 / 雷 / 冰 / 刺杀）与【决斗】【南蛮入侵】【万箭齐发】【火攻】，
 *   与 card-play-tail 的 isDamageCard 同口径（这里不 import 它，避免核心文件互相牵连）。
 */
import { BasicCardName, Card, GameState, GeneralInstance, TrickCardName } from 'sgsoffline-shared'
import { isSlashLikeCard } from '../game-state'

const DAMAGE_TRICKS: ReadonlySet<string> = new Set<string>([
    TrickCardName.DUEL,
    TrickCardName.BARBARIANS,
    TrickCardName.ARROWS,
    TrickCardName.FIRE_ATTACK,
])

/** 这张牌是不是「回复牌」（按牌名判断） */
export function isRecoverCardName(name: string): boolean {
    return name === BasicCardName.PEACH || name === TrickCardName.PEACH_GARDEN
}

/** 这张牌是不是「伤害牌」（按牌名判断） */
export function isDamageCardName(card: Card): boolean {
    return isSlashLikeCard(card) || DAMAGE_TRICKS.has(String(card.name))
}

/** 一张牌被使用时调用：记下「上一名使用回复牌 / 伤害牌的角色」 */
export function noteCardUseTracked(state: GameState, user: GeneralInstance | null | undefined, card: Card): void {
    if (!user) return
    const idx = state.generals.indexOf(user)
    if (idx < 0) return
    if (isRecoverCardName(String(card.name))) state.lastRecoverCardUserIndex = idx
    if (isDamageCardName(card)) state.lastDamageCardUserIndex = idx
}

/** 濒死时当【桃】使用的【酒】：只把回复牌的「上一名」记到这名角色头上 */
export function noteRecoverUseTracked(state: GameState, user: GeneralInstance | null | undefined): void {
    if (!user) return
    const idx = state.generals.indexOf(user)
    if (idx >= 0) state.lastRecoverCardUserIndex = idx
}