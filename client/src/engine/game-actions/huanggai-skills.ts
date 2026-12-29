/**
 * 黄盖 / 界黄盖：
 * - 将计（标黄盖）：游戏开始时从 ☆苦肉 / ☆诈降 二选一获得（开局询问在 setup.ts）。
 * - ☆诈降（huanggai_jiangji_zhaxiang）：①出牌阶段限一次弃 1 牌失去 1 体力；
 *   ②失去 1 点体力后摸三张；若在自己的出牌阶段，本阶段红色【杀】无距离、不可闪、杀次数上限 +1。
 * - 苦肉（界黄盖）：出牌阶段开始时可交给一名其他角色一张牌再失去 1 体力（交出桃/酒改为失去 2 点）；
 *   每失去 1 点体力获得 2 点护甲（上限 5）。
 * - 诈降（界黄盖）：锁定技，摸牌阶段多摸 X 张；每回合使用的前 X 张牌无距离与次数限制且不能被响应
 *   （X 为已损失体力值）。
 */
import { BasicCardName, ResponseType, TurnPhase } from 'sgsoffline-shared'
import type { GameState, GeneralInstance } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { drawCards } from '../deck'
import { getGeneralName } from '../generals'
import { cardFullName } from '../card-utils'
import { pendingCtx } from '../pending-context'
import { registerSkillHandler, registerSkillResponse } from '../skill-registry'
import { registerHpLostHook } from './hp-lost-hooks'
import { hasSkill, discardCardsOf, detachCardFromHandOrEquip, gainArmorPoints, huanggaiZhaxiangFreeCard, indexOfGeneral } from './base'
import { loseHp } from './damage'

/** 界黄盖【诈降】判定（定义在 base.ts，此处转出供既有引用使用） */
export { huanggaiZhaxiangFreeCard }

/** 伪溃统计用：本回合已使用牌计数（由 noteExpansionCardUsed 在非响应用牌后调用） */
export function noteHuanggaiZhaxiangCardUsed(state: GameState, general: GeneralInstance): void {
    if (!hasSkill(general, 'huanggai_zhaxiang')) return
    if (general.huanggaiZhaxiangTurn === state.turnSerial) {
        general.huanggaiZhaxiangUsed = (general.huanggaiZhaxiangUsed ?? 0) + 1
    } else {
        general.huanggaiZhaxiangTurn = state.turnSerial
        general.huanggaiZhaxiangUsed = 1
    }
}

function triggerJiangjiZhaxiang(state: GameState, target: GeneralInstance, amount: number): void {
    if (!hasSkill(target, 'huanggai_jiangji_zhaxiang')) return
    const idx = state.generals.indexOf(target)
    const points = Math.max(1, amount)
    for (let i = 0; i < points; i++) {
        if (state.turnPhase === TurnPhase.ACTION && state.activeGeneralIndex === idx) {
            target.extraSlashCount = (target.extraSlashCount ?? 0) + 1
            target.slashRedRangeTurn = true
            target.slashUnavoidableTurn = true
            addLog(state, `【${getGeneralName(target)}】【诈降】本阶段使用红色【杀】无距离限制且不能被【闪】响应，使用【杀】的次数上限+1`)
        }
        if (target.hp > 0) {
            const drawn = drawCards(state, 3)
            target.hand.push(...drawn)
            addLog(state, `【${getGeneralName(target)}】【诈降】摸了${drawn.length}张牌`)
        } else {
            // 濒死优先结算，摸牌排在其后
            state.pendingResponseQueue.push({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: idx,
                context: {
                    skillId: 'huanggai_zhaxiang_draw',
                    skillName: '诈降（摸牌）',
                    description: '诈降结算：摸3张牌',
                    autoExecute: true,
                },
            })
        }
    }
}

function triggerJieKurouArmor(state: GameState, target: GeneralInstance, amount: number): void {
    if (!hasSkill(target, 'huanggai_jie_kurou')) return
    const points = Math.max(1, amount)
    for (let i = 0; i < points; i++) {
        const room = 5 - (target.armorPoints ?? 0)
        if (room <= 0) break
        const gain = Math.min(2, room)
        gainArmorPoints(state, target, gain, '苦肉')
    }
}

registerHpLostHook(10, ({ state, target, amount }) => {
    triggerJiangjiZhaxiang(state, target, amount)
    triggerJieKurouArmor(state, target, amount)
})

/** 界黄盖【苦肉】①：出牌阶段开始时可以选择发动 */
export function maybeHuanggaiJieKurouStart(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, 'huanggai_jie_kurou')) return
    if (state.generals.indexOf(general) !== state.activeGeneralIndex) return
    if (!state.generals.some(g => g.alive && g !== general)) return
    const ownCards = general.hand.length + Object.values(general.equip).filter(Boolean).length
    if (ownCards === 0) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId: 'huanggai_jie_kurou',
            skillName: '苦肉',
            description: '交给一名其他角色一张牌，然后失去1点体力（交出【桃】或【酒】改为失去2点体力）',
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【苦肉】`)
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'huanggai_jie_kurou', (state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (data.action === 'decline') return
    const candidates = state.generals
        .map((g, idx) => (g.alive && g !== general ? idx : -1))
        .filter(idx => idx >= 0)
    if (candidates.length === 0) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'huanggai_jie_kurou_target',
            skillName: '苦肉',
            description: '选择一名其他角色，交给其一张牌',
            candidateIndices: candidates,
        },
    })
})

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'huanggai_jie_kurou_target', (state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const targetIdx = data.targetIndex as number | undefined
    const target = targetIdx !== undefined ? state.generals[targetIdx] : undefined
    if (!target?.alive || target === general) return
    const ids = [
        ...general.hand.map(c => c.id),
        ...Object.values(general.equip).filter((c): c is NonNullable<typeof c> => !!c).map(c => c.id),
    ]
    if (ids.length === 0) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'huanggai_jie_kurou_give',
            skillName: '苦肉',
            description: `交给【${getGeneralName(target)}】一张牌（交出【桃】或【酒】改为失去2点体力）`,
            count: 1,
            exactCount: true,
            candidateCardIds: ids,
            allowEquip: true,
            huanggai_jie_kurou_targetIndex: targetIdx,
        },
    })
})

registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'huanggai_jie_kurou_give', (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const ids = data.cardIds ?? (data.cardId ? [data.cardId] : [])
    if (ids.length !== 1) return { error: '请选择一张要交出的牌' }
    const targetIdx = ctx.huanggai_jie_kurou_targetIndex as number | undefined
    const target = targetIdx !== undefined ? state.generals[targetIdx] : undefined
    if (!target?.alive) {
        state.pendingResponseQueue.shift()
        return
    }
    const paid = detachCardFromHandOrEquip(state, general, ids[0])
    if ('error' in paid) return paid
    state.pendingResponseQueue.shift()
    target.hand.push(paid)
    addLog(state, `【${getGeneralName(general)}】发动【苦肉】，将${cardFullName(paid)}交给【${getGeneralName(target)}】`)
    const loss = paid.name === BasicCardName.PEACH || paid.name === BasicCardName.WINE ? 2 : 1
    loseHp(state, general, loss)
})

registerSkillHandler('huanggai_jiangji_zhaxiang', (state, general, data) => {
    if (!hasSkill(general, 'huanggai_jiangji_zhaxiang')) return { error: '你没有此技能' }
    const idx = indexOfGeneral(state, general)
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== idx) {
        return { error: '只能在出牌阶段发动' }
    }
    if (general.skillsUsedThisTurn.includes('huanggai_jiangji_zhaxiang')) {
        return { error: '本回合已发动过【诈降】' }
    }
    const ids = data.cardIds ?? []
    if (ids.length !== 1) return { error: '请选择一张要弃置的牌' }
    const card = detachCardFromHandOrEquip(state, general, ids[0])
    if ('error' in card) return card
    general.skillsUsedThisTurn.push('huanggai_jiangji_zhaxiang')
    discardCardsOf(state, general, [card])
    addLog(state, `【${getGeneralName(general)}】发动【诈降】，弃置${cardFullName(card)}并失去1点体力`)
    loseHp(state, general, 1)
})

