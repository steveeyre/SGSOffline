/**
 * 界张春华 · 绝情（每当你造成或受到伤害后，你可以弃置伤害来源和受伤害角色各一张牌）。
 *
 * 旧版是「即将造成的伤害视为失去体力」，写在 `damage.ts` 的 `dealDamage` 内联块里、
 * 由 `damage-prevent-hooks.ts` 的 `jueqing` stage 接回；改为伤害后触发后整段搬到这里，
 * 挂在 `afterDamageSettled`，与悲歌同段、排在悲歌之后。
 *
 * 选牌沿用引擎既有的代选口径（`lowValueCard` 同档），不额外给玩家开选牌子窗口：
 * 这名角色的牌由技能持有者决定弃哪张，代价与收益都很小，代选不会改变强度。
 */
import type { Card, GameState, GeneralInstance } from 'sgsoffline-shared'
import { ResponseType } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { pendingCtx } from '../pending-context'
import { registerSkillResponse } from '../skill-registry'
import { detachCardFromHandOrEquip, hasCardInArea, hasSkill, indexOfGeneral, lowValueCard } from './base'
import { registerDamageAftershock } from './damage-aftershock'

const JUEQING = 'zhangchunhua_jueqing'

/** 手牌或装备区里最便宜的一张（同价优先手牌；装备按点数比） */
function pickCheapest(general: GeneralInstance): Card | undefined {
    const handCard = lowValueCard(general)
    let equipCard: Card | undefined
    for (const card of Object.values(general.equip)) {
        if (!card) continue
        if (!equipCard || card.value < equipCard.value) equipCard = card
    }
    if (!handCard) return equipCard
    if (!equipCard) return handCard
    return handCard.value <= equipCard.value ? handCard : equipCard
}

/** 弃置该角色一张牌（手牌或装备区）；没有牌可弃时返回 false */
function discardOne(state: GameState, general: GeneralInstance | undefined): boolean {
    if (!general?.alive || !hasCardInArea(general)) return false
    const card = pickCheapest(general)
    if (!card) return false
    const detached = detachCardFromHandOrEquip(state, general, card.id)
    if ('error' in detached) return false
    state.discard.push(detached)
    return true
}

// order 只用来错开同一点的先后（10 于禁谋 / 20 界蔡文姬 / 30 界董卓 / 40 界华雄 / 50 李通 / 60 魏延），
// 取 35：绝情只弃牌、不读「伤害结算后」的其它结果，夹在界董卓与界华雄之间不改变谁的收益。
registerDamageAftershock('afterDamageSettled', 35, ({ state, attacker, target, amount }) => {
    if (amount <= 0) return
    if (!attacker || !attacker.alive) return
    // 张春华本人造成 / 受到这次伤害时才发动；同一人既是来源又是目标时只问一次、弃两张
    const owners = [attacker, target]
        .filter((g): g is GeneralInstance => !!g && g.alive && hasSkill(g, JUEQING))
    if (owners.length === 0) return
    const owner = owners[0]
    if (state.pendingResponseQueue.some((p) => pendingCtx(p).skillId === JUEQING)) return
    // 两侧都没牌可弃时没有可结算的内容
    if (!hasCardInArea(attacker) && !hasCardInArea(target)) return
    const targets = attacker === target ? [attacker] : [attacker, target]
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, owner),
        context: {
            skillId: JUEQING,
            skillName: '绝情',
            description: '弃置伤害来源和受伤害角色各一张牌',
            zhangchunhua_jueqing_sourceIndex: indexOfGeneral(state, attacker),
            zhangchunhua_jueqing_victimIndex: indexOfGeneral(state, target),
            zhangchunhua_jueqing_targetIndices: targets.map((g) => indexOfGeneral(state, g)),
            options: [{ action: 'confirm', label: '弃置伤害来源和受伤害角色各一张牌' }],
        },
    })
    addLog(state, `【${getGeneralName(owner)}】可发动【绝情】`)
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, JUEQING, (state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (!general?.alive) return
    if (String(data.action ?? '') === 'decline') return
    const ctx = pendingCtx(pending)
    const idxList = (ctx.zhangchunhua_jueqing_targetIndices as number[] | undefined) ?? []
    let discarded = 0
    for (const idx of idxList) {
        if (discardOne(state, state.generals[idx])) discarded += 1
    }
    if (discarded === 0) {
        addLog(state, `【${getGeneralName(general)}】【绝情】无可弃置的牌`)
        return
    }
    addLog(state, `【${getGeneralName(general)}】【绝情】弃置${discarded}张牌`)
})
