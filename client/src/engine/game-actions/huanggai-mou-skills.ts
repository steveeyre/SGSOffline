import { enterDiscardPile } from './card-loss-hooks'
/**
 * 技能实现：谋黄盖（烈计 / 趋舟）。
 *
 * 烈计：使用锦囊牌结算后，可令手牌中的伤害牌本回合造成的伤害+1（每张牌按牌 id 累加）。
 * 趋舟：出牌阶段限一次，反复亮出牌堆顶直到亮出【杀】或亮出存活角色数张：
 *   最后是【杀】则使用之（需选目标）；否则获得全部亮出的牌。
 */
import {
    BasicCardName, Card, CardCategory, ResponseType, TurnPhase,
} from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { cardFullName, isSlashCard } from '../card-utils'
import { pendingCtx } from '../pending-context'
import { registerSkillHandler, registerSkillResponse } from '../skill-registry'
import { askSkill } from './damage'
import { currentPhaseKey, hasSkill, indexOfGeneral } from './base'
import { drawCards, ensureDeck } from '../deck'
import { dispatchCardUse, slashTargetsInRange } from './card-play'
import { isDamageCard } from './generals-shared'
import { registerCardUsedHook } from './card-used-hooks'
import { registerDamageModifyHook } from './damage-modify-hooks'

export const HUANGGAI_MOU_LIEJI = 'huanggai_mou_lieji'
export const HUANGGAI_MOU_QUZHOU = 'huanggai_mou_quzhou'

// ─────────────────────────────────────────────────────────────
// 烈计
// ─────────────────────────────────────────────────────────────

registerCardUsedHook((state, user, card) => {
    if (!user.alive || !hasSkill(user, HUANGGAI_MOU_LIEJI)) return
    if (card.category !== CardCategory.TRICK) return
    const damageCards = user.hand.filter(c => isDamageCard(c))
    if (damageCards.length === 0) return
    askSkill(
        state, user, HUANGGAI_MOU_LIEJI, '烈计',
        `是否令手牌中的伤害牌（${damageCards.map(cardFullName).join('、')}）本回合造成的伤害+1？`,
        {
            options: [
                { action: 'confirm', label: '发动：手牌中的伤害牌本回合伤害+1' },
                { action: 'decline', label: '不发动' },
            ],
        },
    )
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, HUANGGAI_MOU_LIEJI, (state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') !== 'confirm') return
    if (!general.alive) return
    const turn = state.turnSerial ?? 0
    if (general.huanggaiMouLiejiTurn !== turn) {
        general.huanggaiMouLiejiTurn = turn
        general.huanggaiMouLiejiBonus = {}
    }
    const bonus = { ...(general.huanggaiMouLiejiBonus ?? {}) }
    const affected: string[] = []
    for (const c of general.hand) {
        if (!isDamageCard(c)) continue
        bonus[c.id] = (bonus[c.id] ?? 0) + 1
        affected.push(cardFullName(c))
    }
    general.huanggaiMouLiejiBonus = bonus
    addLog(state, `【${getGeneralName(general)}】【烈计】令手牌中的${affected.join('、') || '伤害牌'}本回合造成的伤害+1`)
})

registerDamageModifyHook('amount', 170, (ctx) => {
    const { state, attacker, damageCardId } = ctx
    if (!attacker || !damageCardId || !hasSkill(attacker, HUANGGAI_MOU_LIEJI)) return 0
    const turn = state.turnSerial ?? 0
    if (attacker.huanggaiMouLiejiTurn !== turn) return 0
    const bonus = attacker.huanggaiMouLiejiBonus?.[damageCardId] ?? 0
    if (bonus <= 0) return 0
    addLog(state, `【${getGeneralName(attacker)}】【烈计】伤害+${bonus}`)
    return bonus
})

// ─────────────────────────────────────────────────────────────
// 趋舟
// ─────────────────────────────────────────────────────────────

registerSkillHandler(HUANGGAI_MOU_QUZHOU, (state, general) => {
    if (!hasSkill(general, HUANGGAI_MOU_QUZHOU)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '只能在出牌阶段发动' }
    if (state.activeGeneralIndex !== indexOfGeneral(state, general)) return { error: '只能在自己的出牌阶段发动' }
    const key = currentPhaseKey(state)
    if (general.huanggaiMouQuzhouPhaseKey === key) return { error: '本阶段已发动过【趋舟】' }
    general.huanggaiMouQuzhouPhaseKey = key
    const aliveCount = Math.max(1, state.generals.filter(g => g.alive).length)
    const revealed: Card[] = []
    ensureDeck(state)
    while (revealed.length < aliveCount) {
        const drawn = drawCards(state, 1)
        if (drawn.length === 0) break
        const c = drawn[0]
        revealed.push(c)
        if (c.category === CardCategory.BASIC
            && (c.name === BasicCardName.ATTACK || isSlashCard(c))) break
    }
    if (revealed.length === 0) {
        addLog(state, `【${getGeneralName(general)}】【趋舟】牌堆为空，没有亮出牌`)
        return
    }
    addLog(state, `【${getGeneralName(general)}】【趋舟】亮出了${revealed.map(cardFullName).join('、')}`)
    const last = revealed[revealed.length - 1]
    const lastIsSlash = !!last && last.category === CardCategory.BASIC
        && (last.name === BasicCardName.ATTACK || isSlashCard(last))
    if (lastIsSlash) {
        // 之前亮出的非【杀】牌进入弃牌堆，最后亮出的【杀】置入手牌后使用
        for (const c of revealed.slice(0, -1)) enterDiscardPile(state, c)
        general.hand.push(last)
        const cands = slashTargetsInRange(state, general)
        if (cands.length === 0) {
            addLog(state, `【${getGeneralName(general)}】【趋舟】没有可使用的【杀】目标，${cardFullName(last)}保留在手牌`)
            return
        }
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_CHOOSE_TARGET,
            targetGeneralIndex: indexOfGeneral(state, general),
            context: {
                skillId: HUANGGAI_MOU_QUZHOU,
                skillName: '趋舟',
                description: `使用亮出的${cardFullName(last)}，选择目标`,
                candidateIndices: cands,
                huanggai_mou_quzhou_cardId: last.id,
            },
        })
        return
    }
    general.hand.push(...revealed)
    addLog(state, `【${getGeneralName(general)}】【趋舟】将亮出的${revealed.length}张牌收入手牌`)
})

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, HUANGGAI_MOU_QUZHOU, (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const tIdx = (data.targetIndex as number | undefined) ?? (data.targetIndices as number[] | undefined)?.[0]
    if (tIdx === undefined) return { error: '请选择一名目标' }
    const cands = (ctx.candidateIndices as number[] | undefined) ?? []
    if (!cands.includes(tIdx) || !state.generals[tIdx]?.alive) return { error: '目标无效' }
    const cardId = ctx.huanggai_mou_quzhou_cardId as string | undefined
    const card = cardId ? general.hand.find(c => c.id === cardId) : undefined
    if (!card) return { error: '亮出的【杀】已不在手牌中' }
    state.pendingResponseQueue.shift()
    const idx = general.hand.findIndex(c => c.id === card.id)
    const res = dispatchCardUse(state, general, card, idx, [state.generals[tIdx]])
    if (res && 'error' in res) addLog(state, `【趋舟】${res.error}`)
})