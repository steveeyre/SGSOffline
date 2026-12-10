/**
 * SP张翼 · 亢锐（伤害侧实现）。
 *
 * 亢锐：一名角色于其回合内首次受到伤害后，张翼可以摸一张牌，
 * 令其回复 1 点体力或其本回合下次造成的伤害 +1。
 *
 * 原为 `damage.ts` 的 `maybeKangrui`，在存活段最前面被调用。搬出后登记在锚点
 * `afterDamageAliveEarly` 的 order 10——与失路(20)、勤励(30) 复原原书写顺序。
 *
 * 时机约束：判据是 `target.damageTakenThisTurn`，**必须在本次伤害累加之前**。
 * `damage.ts` 里该锚点仍在累加之前的原位，所以顺序天然成立。
 */
import { ResponseType, type GameState, type GeneralInstance } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { hasSkill } from './base'
import { registerDamageAftershock } from './damage-aftershock'

registerDamageAftershock('afterDamageAliveEarly', 10, ({ state, target, amount }) => {
    if (amount <= 0 || !target.alive || target.hp <= 0) return
    if (state.activeGeneralIndex !== state.generals.indexOf(target)) return
    if (target.damageTakenThisTurn) return
    if (target.kangruiTurn === state.turnSerial) return
    const owner = state.generals.find(g => g.alive && hasSkill(g, 'zhangyi_sp_kangrui'))
    if (!owner) return
    target.kangruiTurn = state.turnSerial
    enqueueKangruiAsk(state, owner, target)
    addLog(state, `【${getGeneralName(owner)}】可发动【亢锐】（【${getGeneralName(target)}】本回合首次受伤）`)
})

function enqueueKangruiAsk(state: GameState, owner: GeneralInstance, target: GeneralInstance): void {
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(owner),
        context: {
            skillId: 'zhangyi_sp_kangrui',
            skillName: '亢锐',
            description: `摸一张牌，令【${getGeneralName(target)}】回复1点体力，或令其本回合下次造成的伤害+1`,
            options: [
                { action: 'heal', label: `【${getGeneralName(target)}】回复1点体力` },
                { action: 'bonus', label: `【${getGeneralName(target)}】本回合下次伤害+1` },
                { action: 'decline', label: '不发动' },
            ],
            zhangyi_sp_kangrui_targetIndex: state.generals.indexOf(target),
        },
    })
}
