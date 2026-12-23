/**
 * 技能实现：卞玥 · 庇族 / 无胁。
 *
 * 庇族：出牌阶段，令所有手牌数与你相同的角色各摸一张牌；
 *   若本次的目标集合与本回合任意一次发动时的目标集合完全相同，本回合此技能失效且你回复1点体力。
 *   可反复发动，不通过询问（直接结算），所以注册成主动技。
 *
 * 无胁：回合结束时，可与其他角色交换手牌，随后把手牌里的伤害牌全部置于牌堆底。
 *
 * 依赖方向：只用 base / deck / 询问，不 import damage / pindian，准备阶段与回合结束都能安全调用。
 */
import { BasicCardName, Card, GameState, GeneralInstance, ResponseType, TrickCardName } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { drawCards } from '../deck'
import { cardFullName } from '../card-utils'
import { getGeneralName } from '../generals'
import { skillPendingCtx } from '../pending-context'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler, type SkillHandler } from '../skill-registry'
import { hasSkill, indexOfGeneral, recoverHp } from './base'

/** 无胁要置入牌堆底的「伤害牌」 */
const DAMAGE_NAMES: string[] = [
    BasicCardName.ATTACK, BasicCardName.FIRE_SLASH, BasicCardName.THUNDER_SLASH,
    TrickCardName.DUEL, TrickCardName.FIRE_ATTACK, TrickCardName.BARBARIANS, TrickCardName.ARROWS,
]

const isDamageCard = (c: Card) => DAMAGE_NAMES.includes(String(c.name))

// ═════════════════════════════════════════════════════════════
// 庇族
// ═════════════════════════════════════════════════════════════

const runBiyue: SkillHandler = (state, general) => {
    if (!hasSkill(general, 'bianyue_bizu')) return { error: '你没有此技能' }
    const turn = state.turnSerial ?? 0
    if (general.biyueDisabledTurn === turn) return { error: '本回合【庇族】已失效' }
    const targets = state.generals
        .map((g, idx) => ({ g, idx }))
        .filter(({ g }) => g.alive && g.hand.length === general.hand.length)
    if (targets.length === 0) return { error: '没有手牌数与你相同的角色' }
    const signature = targets.map(({ idx }) => idx).sort((a, b) => a - b).join(',')
    for (const { g } of targets) {
        const drawn = drawCards(state, 1)
        g.hand.push(...drawn)
        addLog(state, `【${getGeneralName(g)}】【庇族】摸${drawn.length}张牌`)
    }
    addLog(state, `【${getGeneralName(general)}】【庇族】令手牌数为${general.hand.length - 1}的角色各摸一张牌`)
    const prev = general.biyueTurn === turn ? (general.biyueSets ?? []) : []
    if (prev.includes(signature)) {
        general.biyueDisabledTurn = turn
        general.biyueTurn = turn
        general.biyueSets = prev
        const healed = recoverHp(state, general, 1)
        addLog(state, `【${getGeneralName(general)}】【庇族】本次目标与本回合此前相同，本回合此技能失效并回复${healed}点体力`)
        return
    }
    general.biyueTurn = turn
    general.biyueSets = [...prev, signature]
    return
}
registerSkillHandler('bianyue_bizu', runBiyue)

// ═════════════════════════════════════════════════════════════
// 无胁
// ═════════════════════════════════════════════════════════════

/** 回合结束时：询问是否与一名其他角色交换手牌 */
export function maybeBianyueWuxieEnd(state: GameState, general: GeneralInstance): boolean {
    if (!general.alive || !hasSkill(general, 'bianyue_wuxie')) return false
    const selfIdx = indexOfGeneral(state, general)
    const candidates = state.generals
        .map((g, idx) => ({ g, idx }))
        .filter(({ g, idx }) => g.alive && idx !== selfIdx)
        .map(({ idx }) => idx)
    if (candidates.length === 0) return false
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: selfIdx,
        context: {
            skillId: 'bianyue_wuxie',
            skillName: '无胁',
            description: '选择一名其他角色，与其交换手牌',
            candidateIndices: candidates,
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【无胁】`)
    return true
}

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'bianyue_wuxie', ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (!general.alive) return
    if (String(data.action ?? '') === 'decline') {
        addLog(state, `【${getGeneralName(general)}】放弃发动【无胁】`)
        return
    }
    const ctx = skillPendingCtx(pending, 'bianyue_wuxie')
    const allowed = ctx.candidateIndices ?? []
    const pickIdx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    if (pickIdx === undefined || !allowed.includes(pickIdx)) return
    const other = state.generals[pickIdx]
    if (!other?.alive) return
    // 交换手牌
    const mine = general.hand
    general.hand = other.hand
    other.hand = mine
    addLog(state, `【${getGeneralName(general)}】【无胁】与【${getGeneralName(other)}】交换手牌（各${general.hand.length}张）`)
    // 随后把（换来的）手牌里的伤害牌全部置入牌堆底
    const toBottom = general.hand.filter(isDamageCard)
    if (toBottom.length === 0) {
        addLog(state, `【${getGeneralName(general)}】【无胁】手牌中没有伤害牌`)
        return
    }
    for (const c of toBottom) {
        const i = general.hand.findIndex(x => x.id === c.id)
        if (i >= 0) general.hand.splice(i, 1)
    }
    state.deck.push(...toBottom)
    addLog(state, `【${getGeneralName(general)}】【无胁】将${toBottom.map(cardFullName).join('、')}置于牌堆底`)
}) as ResponseHandler)
