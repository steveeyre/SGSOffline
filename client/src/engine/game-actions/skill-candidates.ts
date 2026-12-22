/**
 * 虚拟锦囊 / 借刀杀人的目标候选层：回答"这张牌现在能不能指到他"。
 *
 * 为什么单独一个文件：这些判断要读 `isZhichiImmune`（skill-core），
 * 放进 `base.ts` 会与 skill-core 成环；而留在 `skill-asks*` 里又会让
 * "纯候选计算"和"具体武将的询问流程"混在一起——候选判断被技能流程、AI、
 * 可用性判定三方共用，属于比武将实现更低的一层。
 */
import { GameState, GeneralInstance, TrickCardName } from 'sgsoffline-shared'
import { getAttackRange } from '../game-state'
import { hasSkill, limuNoLimit, wenkanNoLimit, indexOfGeneral, AOE_VIRTUAL_TRICKS } from './base'
import { isZhichiImmune } from './skill-core'
import { kongchengBlocksTarget } from '../target-predicates'

function hasCardInAnyArea(general: GeneralInstance): boolean {
    return general.hand.length > 0
        || Object.values(general.equip).some(Boolean)
        || general.judgeZone.length > 0
}

/** 借刀杀人的持刀者候选：有武器，且存在可被要求出杀的合法目标 */
export function borrowHolderCandidates(state: GameState, user: GeneralInstance, noSelf: boolean): number[] {
    const out: number[] = []
    for (const g of state.generals) {
        if (!g.alive || g === user || !g.equip.weapon) continue
        const victims = state.generals.some(t => t.alive && t !== g && t !== user
            && !isZhichiImmune(state, t)
            && (!noSelf || t !== user)
            && getAttackRange(g, t, state.generals).inRange)
        if (victims) out.push(indexOfGeneral(state, g))
    }
    return out
}

/** 金烬 / 十计可指定的单个目标候选 */
export function virtualTrickTargetCandidates(
    state: GameState,
    user: GeneralInstance,
    name: TrickCardName,
    noSelf: boolean,
): number[] {
    const others = state.generals.map((g, idx) => ({ g, idx }))
        .filter(({ g }) => g.alive && g !== user && !isZhichiImmune(state, g))
    const selfAllowed = !noSelf
    switch (name) {
        case TrickCardName.DRAW_TWO:
            return []
        case TrickCardName.DISMANTLE:
            return others.filter(({ g }) => hasCardInAnyArea(g)).map(({ idx }) => idx)
        case TrickCardName.STEAL:
            return others.filter(({ g, idx }) => {
                if (!hasCardInAnyArea(g)) return false
                const free = hasSkill(user, 'huangyueying_qicai')
                    || limuNoLimit(state, user, [g])
                    || wenkanNoLimit(state, user, [g])
                    || (user.xiongluanTurn === state.turnSerial && user.xiongluanTarget === idx)
                return free || getAttackRange(user, g, state.generals).distance <= 1
            }).map(({ idx }) => idx)
        case TrickCardName.DUEL:
            return others
                .filter(({ g }) => !(kongchengBlocksTarget(g)))
                .map(({ idx }) => idx)
        case TrickCardName.FIRE_ATTACK:
            return others.filter(({ g }) => g.hand.length > 0).map(({ idx }) => idx)
        case TrickCardName.BARBARIANS:
        case TrickCardName.ARROWS:
            return others.map(({ idx }) => idx)
        case TrickCardName.PEACH_GARDEN:
        case TrickCardName.HARVEST: {
            const pool = state.generals.map((g, idx) => ({ g, idx }))
                .filter(({ g }) => g.alive && (selfAllowed || g !== user))
            return pool.map(({ idx }) => idx)
        }
        case TrickCardName.IRON_CHAIN:
            return state.generals.map((g, idx) => ({ g, idx }))
                .filter(({ g }) => g.alive && (selfAllowed || g !== user))
                .map(({ idx }) => idx)
        default:
            return []
    }
}

/** 这张虚拟锦囊现在有没有合法目标（没有就不该让玩家点） */
export function virtualTrickUsable(
    state: GameState,
    user: GeneralInstance,
    name: TrickCardName,
    noSelf: boolean,
): boolean {
    if (name === TrickCardName.DRAW_TWO) return true
    if (name === TrickCardName.BORROW_SWORD) return borrowHolderCandidates(state, user, noSelf).length > 0
    if (AOE_VIRTUAL_TRICKS.includes(name)) {
        return state.generals.some(g => g.alive && (noSelf ? g !== user : true))
    }
    return virtualTrickTargetCandidates(state, user, name, noSelf).length > 0
}
