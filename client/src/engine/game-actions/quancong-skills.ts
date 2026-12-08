/**
 * 界全琮 · 邀名（造成或受到伤害后，每回合限一次，选择一名角色：其手牌数不少于你则弃其一张牌，
 * 不多于你则令其摸一张牌）。
 *
 * 原内联在 `damage.ts` 的 `if (amount > 0 && target.alive)` 段内，但它排在 `maybeShangshi`
 * （伤逝）之后，所以单独挂 `afterDamageBothTail` order 10，由 伤逝 之后的那次锚点调用触发。
 * `yaomingTurn === state.turnSerial` 的每回合一次标记与候选列表（含界全琮自己）照原样保留。
 */
import { ResponseType } from 'sgsoffline-shared'
import { hasSkill } from './base'
import { registerDamageAftershock } from './damage-aftershock'

registerDamageAftershock('afterDamageBothTail', 10, ({ state, attacker, target, amount }) => {
    if (amount <= 0 || !target.alive) return
    const yaomingUsers = [attacker, target].filter(
        (g): g is NonNullable<typeof target> => !!g && g.alive && hasSkill(g, 'quancong_yaoming')
    )
    for (const qc of yaomingUsers) {
        if (qc.yaomingTurn === state.turnSerial) continue
        const qcIdx = state.generals.indexOf(qc)
        // 邀名可选择任意存活角色，包括界全琮自己（手牌数相同时转入“弃一张/摸一张”选择）
        const candidates = state.generals
            .map((g, i) => ({ g, i }))
            .filter(({ g }) => g.alive)
            .map(({ i }) => i)
        if (candidates.length === 0) continue
        qc.yaomingTurn = state.turnSerial
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_CHOOSE_TARGET,
            targetGeneralIndex: qcIdx,
            context: {
                skillId: 'quancong_yaoming',
                skillName: '邀名',
                description: '选择一名角色：其手牌数不少于你则弃其一张牌，不多于你则令其摸一张牌',
                candidateIndices: candidates,
            },
        })
    }
})
