/**
 * 斩杀线：本回合从手牌出发，对一个目标能兑现多少伤害、有没有直接打死的路径。
 *
 * 旧口径（local-ai 里的 damagePotential）只看「手里的杀 + 酒」，于是决斗、南蛮/万箭、
 * 火攻造成的致死一律不算数：AI 会把「已经能打死却去打别人」当成正常选择，
 * missed-kill 失误统计也跟着失真。所有伤害源汇总到这里，以后改口径只改这一处。
 */
import {
    BasicCardName, Card, EquipmentCardName, GameState, TrickCardName,
} from 'sgs3v3-shared'
import { getActiveGeneral, getAttackRange } from './game-state'
import { guessHand } from './ai-memory'
import { predictDuel } from './ai-forecast'
import { isSlashCard } from './card-utils'

export interface LethalLine {
    /** 本回合手牌能兑现的最大单点伤害（含【酒】加成） */
    maxDamage: number
    /** 已存在一条能直接打死的路径 */
    lethal: boolean
    /** 走通的具体路径，写进决策说明便于复核 */
    sources: string[]
}

export interface LethalOptions {
    /** 手里还有【酒】可用，一张【杀】按 2 点算 */
    wineReady?: boolean
    /** 本回合还能不能使用【杀】（配额、天义落败等） */
    canSlash?: boolean
    /** 一张【杀】的实际伤害，技能加成由调用方给出 */
    slashDamage?: number
}

/** 本回合对该目标的致死路径；非自己回合或目标已阵亡时返回空 */
export function lethalLine(
    state: GameState,
    playerId: string,
    targetIndex: number,
    opts: LethalOptions = {},
): LethalLine {
    const target = state.generals[targetIndex]
    const active = getActiveGeneral(state)
    if (!target?.alive || !active || active.playerId !== playerId) {
        return { maxDamage: 0, lethal: false, sources: [] }
    }
    const hand = active.hand ?? []
    const slashes = hand.filter(isSlashCard)
    const sources: string[] = []
    let maxDamage = 0
    const lethalIf = (label: string, damage: number): void => {
        maxDamage = Math.max(maxDamage, damage)
        if (target.hp <= damage) sources.push(label)
    }

    if ((opts.canSlash ?? true) && slashes.length > 0
        && getAttackRange(active, target, state.generals).inRange) {
        lethalIf('杀', (opts.slashDamage ?? 1) + (opts.wineReady ? 1 : 0))
    }
    // 决斗比的是双方手里的杀：赢面够大才算一条能兑现的路径
    if (hand.some((c) => c.name === TrickCardName.DUEL)
        && predictDuel(state, playerId, slashes.length, target).winChance >= 0.6) {
        lethalIf('决斗', 1)
    }
    // 藤甲免疫南蛮/万箭的普通伤害；火攻是火焰伤害，穿藤甲反而更痛，单独判断
    if (target.equip.armor?.name !== EquipmentCardName.VINE) {
        const aoe: Array<[string, string, 'slash' | 'dodge']> = [
            [TrickCardName.BARBARIANS, '南蛮入侵', 'slash'],
            [TrickCardName.ARROWS, '万箭齐发', 'dodge'],
        ]
        for (const [name, label, answer] of aoe) {
            if (!hand.some((c) => c.name === name)) continue
            if (1 - guessHand(state, playerId, targetIndex).atLeastOne(answer) >= 0.5) lethalIf(label, 1)
        }
    }
    // 火攻要目标有手牌可展示，代价是随后弃一张同花色牌
    if (target.hand.length > 0 && hand.some((c) => c.name === TrickCardName.FIRE_ATTACK)) {
        lethalIf('火攻', 1)
    }
    return { maxDamage, lethal: sources.length > 0, sources }
}
