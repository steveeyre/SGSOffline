/**
 * SP荀彧 · 赍志（每回合首次进入濒死状态时回复 1 点体力；其他角色不能对其使用【桃】）。
 *
 * 原在 `dying.ts` enterDyingState 入口段内联，拆成两个锚点：
 * `dyingEntry` order 10（回血，回满且脱离濒死时短路整段濒死流程）、
 * `dyingSoloRescue` order 10（救援询问只问本人）。
 *
 * 另含异合（锁定技，回合内各限一次：一名角色受伤时比较其与来源的体力 / 手牌大小关系，
 * 不同则此伤害 +1，相同则双方各摸两张）。原为 `damage.ts` 里 `staticDone` 之后的第一段，
 * 搬走后由核心在原位置调用 `maybeXunyuSpYihe`，返回值就是修正后的伤害值。
 */
import type { GameState, GeneralInstance } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { drawForGeneral } from './damage'
import { hasSkill, recoverHp } from './base'
import { registerDamagePreHook, type DamagePreCtx } from './damage-pre-hooks'
import { registerDyingEntryHook, registerDyingSoloRescueHook } from './dying-hooks'

/** 异合：不同则此伤害 +1；相同则双方各摸两张（伤害不变） */
registerDamagePreHook('yihe', 10, (ctx: DamagePreCtx) => {
    const { state, attacker, target, amount, staticDone } = ctx
    if (amount.value <= 0 || !attacker || attacker === target || !attacker.alive) return false
    if (staticDone.has('yihe')) return false
    staticDone.add('yihe')
    const yiheOwner = state.generals.find(g => g.alive && hasSkill(g, 'xunyu_sp_yihe'))
    if (!yiheOwner) return false
    const yiheTurn = state.turnSerial ?? 0
    const sign = (n: number) => (n > 0 ? 1 : n < 0 ? -1 : 0)
    const hpRel = sign(target.hp - attacker.hp)
    const handRel = sign(target.hand.length - attacker.hand.length)
    if (hpRel !== handRel) {
        if (yiheOwner.yiheDamageTurn !== yiheTurn) {
            yiheOwner.yiheDamageTurn = yiheTurn
            amount.value += 1
            addLog(state, `【${getGeneralName(yiheOwner)}】【异合】其与来源的体力值与手牌数大小关系不同，此伤害+1`)
        }
    } else if (yiheOwner.yiheDrawTurn !== yiheTurn) {
        yiheOwner.yiheDrawTurn = yiheTurn
        for (const g of [target, attacker]) {
            if (!g.alive) continue
            const yiheDrawn = drawForGeneral(state, g, 2)
            g.hand.push(...yiheDrawn)
            addLog(state, `【${getGeneralName(g)}】【异合】大小关系相同，摸${yiheDrawn.length}张牌`)
        }
    }
    return false
})


registerDyingEntryHook(10, ({ state, dying }) => {
    if (!hasSkill(dying, 'xunyu_sp_jizhi')) return false
    if (dying.jizhiTurn === state.turnSerial) return false
    dying.jizhiTurn = state.turnSerial
    const jzHealed = recoverHp(state, dying, 1)
    addLog(state, `【${getGeneralName(dying)}】【赍志】本回合首次进入濒死状态，回复${jzHealed}点体力`)
    return dying.hp > 0
})

registerDyingSoloRescueHook(10, (_state, dying) => hasSkill(dying, 'xunyu_sp_jizhi'))
