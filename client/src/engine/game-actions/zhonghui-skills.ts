/**
 * 界钟会 · 权计（造成或受到 1 点伤害后，摸一张牌，然后由当前回合角色将一张手牌置于其武将牌上）。
 *
 * 原内联在 `damage.ts` 的 `if (amount > 0 && target.alive)` 段内，挂 `afterDamageBoth` order 20。
 * 该外层门槛是原代码本来就有的（不是搬迁时新补的），照抄保留。
 */
import { ResponseType } from 'sgsoffline-shared'
import { addLog, getActiveGeneral } from '../game-state'
import { getGeneralName } from '../generals'
import { hasSkill } from './base'
import { registerDamageAftershock } from './damage-aftershock'

registerDamageAftershock('afterDamageBoth', 20, ({ state, attacker, target, amount }) => {
    if (amount <= 0 || !target.alive) return
    const quanjiOwners = [attacker, target].filter(
        (g): g is NonNullable<typeof target> => !!g && g.alive && hasSkill(g, 'zhonghui_quanji')
    )
    for (const qj of quanjiOwners) {
        const times = Math.min(amount, 3)
        for (let qi = 0; qi < times; qi++) {
            const qjPayer = getActiveGeneral(state)
            const qjDesc = qjPayer && qjPayer !== qj && qjPayer.alive
                ? `摸一张牌，然后由【${getGeneralName(qjPayer)}】将一张手牌置于你的武将牌上，称为“权”`
                : '摸一张牌，然后将一张手牌置于你的武将牌上，称为“权”'
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: state.generals.indexOf(qj),
                context: {
                    skillId: 'zhonghui_quanji',
                    skillName: '权计',
                    description: qjDesc,
                    quanjiTimes: times,
                },
            })
        }
        addLog(state, `【${getGeneralName(qj)}】可发动【权计】（${times}次）`)
    }
})
