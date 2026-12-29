/**
 * 技能实现：SP蔡文姬 · 玲珑。
 *
 * 出牌阶段限一次，交给一名其他角色一张牌（手牌或装备区），由该角色选择：
 * 1. 令你回复 1 点体力；2. 令你摸两张牌。
 */
import { GameState, GeneralInstance, ResponseType, TurnPhase } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { cardFullName } from '../card-utils'
import { getGeneralName } from '../generals'
import { pendingCtx } from '../pending-context'
import {
    registerSkillHandler, registerSkillOption, registerSkillResponse,
    type ResponseHandler, type SkillHandler,
} from '../skill-registry'
import { askChooseTarget, drawForGeneral } from './damage'
import { detachCardFromHandOrEquip, equipCardsOf, hasSkill, indexOfGeneral, recoverHp } from './base'
import { askPickCard } from './skill-primitives'
import { registerAutoExecute } from './auto-execute'
import { resumeDiscardPhase } from '../turn-discard-phase'

const LINGLONG = 'caiwenji_sp_linglong'
const LINGLONG_TARGET = 'caiwenji_sp_linglong_target'
const LINGLONG_PICK = 'caiwenji_sp_linglong_pick'

function ownedCards(general: GeneralInstance) {
    return [...general.hand, ...equipCardsOf(general)]
}

function giveLinglongCard(
    state: GameState,
    general: GeneralInstance,
    target: GeneralInstance,
    cardId: string,
): { error: string } | void {
    if (!hasSkill(general, LINGLONG)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) {
        return { error: '只能在你的出牌阶段发动' }
    }
    if (!target?.alive || target === general) return { error: '请选择一名其他角色' }
    const detached = detachCardFromHandOrEquip(state, general, cardId)
    if ('error' in detached) return { error: detached.error }
    target.hand.push(detached)
    addLog(state, `【${getGeneralName(general)}】发动【玲珑】，将${cardFullName(detached)}交给【${getGeneralName(target)}】`)
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, target),
        context: {
            skillId: LINGLONG,
            skillName: '玲珑',
            description: `令【${getGeneralName(general)}】回复1点体力，或令其摸两张牌`,
            options: [
                { action: 'heal', label: `令【${getGeneralName(general)}】回复1点体力` },
                { action: 'draw', label: `令【${getGeneralName(general)}】摸两张牌` },
            ],
            caiwenji_sp_linglong_ownerIndex: indexOfGeneral(state, general),
        },
    })
}

const runLinglong: SkillHandler = (state, general, data) => {
    if (!hasSkill(general, LINGLONG)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) {
        return { error: '只能在你的出牌阶段发动' }
    }
    if (general.skillsUsedThisTurn.includes(LINGLONG)) return { error: '本阶段已发动过【玲珑】' }
    const pool = ownedCards(general)
    if (pool.length === 0) return { error: '你没有可以交出的牌' }
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && g !== general)
        .map(({ i }) => i)
    if (candidates.length === 0) return { error: '没有其他可选角色' }
    const chosenTarget = data.targetIndices?.[0]
    const chosenCard = data.cardIds?.[0]
    if (chosenTarget !== undefined && candidates.includes(chosenTarget)) {
        const target = state.generals[chosenTarget]
        if (chosenCard && pool.some(c => c.id === chosenCard)) {
            return giveLinglongCard(state, general, target, chosenCard)
        }
        askPickCard(state, general, LINGLONG_PICK, '玲珑',
            `交给【${getGeneralName(target)}】一张牌（手牌或装备区）`, {
                count: 1,
                mode: 'give',
                candidateCardIds: pool.map(c => c.id),
                extra: {
                    allowEquip: true,
                    caiwenji_sp_linglong_targetIndex: chosenTarget,
                },
            })
        return
    }
    askChooseTarget(state, general, LINGLONG_TARGET, '玲珑',
        '选择一名其他角色，交给其一张牌，令其选择一项：1.令你回复1点体力；2.令你摸两张牌',
        candidates,
        chosenCard && pool.some(c => c.id === chosenCard)
            ? { caiwenji_sp_linglong_cardId: chosenCard }
            : {})
    return
}

registerSkillHandler(LINGLONG, runLinglong)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, LINGLONG_TARGET, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const idx = data.targetIndex as number | undefined
    const candidates = ctx.candidateIndices ?? []
    if (data.action === 'decline') {
        state.pendingResponseQueue.shift()
        return
    }
    if (idx === undefined || !candidates.includes(idx)) return { error: '请选择一名其他角色' }
    const target = state.generals[idx]
    if (!target?.alive || target === general) return { error: '目标无效' }
    const cardId = ctx.caiwenji_sp_linglong_cardId
    if (typeof cardId === 'string' && ownedCards(general).some(c => c.id === cardId)) {
        state.pendingResponseQueue.shift()
        return giveLinglongCard(state, general, target, cardId)
    }
    state.pendingResponseQueue.shift()
    const pool = ownedCards(general)
    if (pool.length === 0) return { error: '你没有可以交出的牌' }
    askPickCard(state, general, LINGLONG_PICK, '玲珑',
        `交给【${getGeneralName(target)}】一张牌（手牌或装备区）`, {
            count: 1,
            mode: 'give',
            candidateCardIds: pool.map(c => c.id),
            extra: { allowEquip: true, caiwenji_sp_linglong_targetIndex: idx },
        })
    return
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, LINGLONG_PICK, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    if (data.action === 'decline') return
    const ids = [...new Set((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : []))]
    if (ids.length === 0) return { error: '请选择一张牌' }
    const targetIdx = ctx.caiwenji_sp_linglong_targetIndex
    const target = typeof targetIdx === 'number' ? state.generals[targetIdx] : undefined
    if (!target?.alive) return { error: '目标已不在场' }
    return giveLinglongCard(state, general, target, ids[0])
}) as ResponseHandler)

registerSkillOption(LINGLONG, (state, general, pending, action) => {
    state.pendingResponseQueue.shift()
    const ctx = pendingCtx(pending)
    const owner = state.generals[Number(ctx.caiwenji_sp_linglong_ownerIndex ?? -1)]
    if (!owner?.alive) return
    if (action === 'heal') {
        const before = owner.hp
        const healed = recoverHp(state, owner, 1)
        addLog(state, `【${getGeneralName(general)}】令【${getGeneralName(owner)}】回复${healed}点体力（当前 ${owner.hp}/${owner.maxHp}${healed === 0 && before >= owner.maxHp ? '，已满体力' : ''}）`)
        return
    }
    if (action === 'draw') {
        const drawn = drawForGeneral(state, owner, 2)
        owner.hand.push(...drawn)
        addLog(state, `【${getGeneralName(general)}】令【${getGeneralName(owner)}】摸${drawn.length}张牌`)
    }
})

// 默识两段式结算结束（或放弃）后回到弃牌阶段；落在队尾，排在用牌产生的响应结算之后
registerAutoExecute('caiwenji_sp_discard_resume', (state, general) => {
    if (state.turnPhase === TurnPhase.DISCARD && state.activeGeneralIndex === indexOfGeneral(state, general)) {
        resumeDiscardPhase(state, general)
    }
})