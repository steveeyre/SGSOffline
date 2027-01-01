import { enterDiscardPile } from './card-loss-hooks'
/**
 * 技能结算用到的原子动作与共享数据：往队列里塞一次「选牌」询问、
 * 从装备或判定区取走一张牌、以及跨文件共用的选项表。
 *
 * 位置在 `base.ts` 之上、`skill-asks.ts` 之下，只依赖 base / damage / shared 类型，
 * 所以任意 `*-skills.ts` 技能包都能直接 import，不会连成 `包 → 询问层 → index → 包` 的环。
 *
 * 2026-12-09 下移：`askPickCard` 原在 `responses/shared.ts`、`takeCardFromArea` 原在 `skill-asks.ts`、
 * `LIESHI_OPTIONS` 原在 `responses/shared.ts`。三处旧位置都改成原样再导出，调用点不动。
 */
import { BasicCardName, IntentUseSkill, Card, EquipSlot, GameState, GeneralInstance, PendingResponse, ResponseType } from 'sgsoffline-shared'
import { isSlashLikeCard } from '../game-state'
import { clearEquipSlot, hasSkill, indexOfGeneral, triggerXiaoji } from './base'
import { SkillHandler } from '../skill-registry'
import { triggerNishou } from './damage'

/** 询问选择自己的牌 */
export function askPickCard(
    state: GameState,
    general: GeneralInstance,
    skillId: string,
    skillName: string,
    description: string,
    opts: { count?: number; minCount?: number; mode?: string; candidateCardIds?: string[]; extra?: Record<string, unknown>; immediate?: boolean } = {},
): void {
    const pickPending: PendingResponse = {
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId, skillName, description,
            count: opts.count ?? 1,
            ...(opts.minCount !== undefined ? { minCount: opts.minCount } : {}),
            mode: opts.mode ?? 'discard',
            candidateCardIds: opts.candidateCardIds,
            ...(opts.extra ?? {}),
        },
    }
    // immediate：技能确认后紧接着要选牌，必须排到已在队里的响应（例如目标的【闪】询问）之前
    if (opts.immediate) state.pendingResponseQueue.unshift(pickPending)
    else state.pendingResponseQueue.push(pickPending)
}

/** 取走区域里的一张牌（装备 / 判定区） */
export function takeCardFromArea(state: GameState, owner: GeneralInstance, cardId: string, discardIt = true): Card | undefined {
    for (const slot of Object.values(EquipSlot)) {
        if (owner.equip[slot]?.id === cardId) {
            const card = owner.equip[slot]!
            clearEquipSlot(state, owner, slot)
            triggerXiaoji(state, owner)
            if (discardIt) {
                enterDiscardPile(state, card)
                triggerNishou(state, owner, card)
            }
            return card
        }
    }
    const jIdx = owner.judgeZone.findIndex(c => c.id === cardId)
    if (jIdx >= 0) {
        const [card] = owner.judgeZone.splice(jIdx, 1)
        if (discardIt) enterDiscardPile(state, card)
        return card
    }
    return undefined
}

/** 烈誓（族荀采）的三个选项：发起时展示，响应时执行 */
export const LIESHI_OPTIONS: Array<{ action: string; label: string }> = [
    { action: 'lieshi_judge', label: '废除判定区并受到1点火焰伤害' },
    { action: 'lieshi_dodge', label: '弃置所有【闪】' },
    { action: 'lieshi_slash', label: '弃置所有【杀】' },
]

/**
 * 烈誓的某一项对这名角色是否付得出：「弃置所有【闪】/【杀】」要求手里真有这种牌。
 * 付不出**不隐藏**——选项照样列出来、置灰（`disabled` + `disabledReason`），
 * 否则玩家会以为【烈誓】只剩一条路，也看不出自己缺哪类牌。
 */
export function lieshiOptionUsable(general: GeneralInstance, action: string): boolean {
    // 判定区已废除的角色不能再选「废除判定区并受火伤」；付不出时不隐藏、只置灰。
    if (action === 'lieshi_judge') return !general.abolishedJudgeZone
    if (action === 'lieshi_dodge') return general.hand.some((c) => c.name === BasicCardName.DODGE)
    if (action === 'lieshi_slash') return general.hand.some((c) => isSlashLikeCard(c))
    return true
}

export function lieshiDisabledReason(general: GeneralInstance, action: string): string {
    if (action === 'lieshi_judge') return general.abolishedJudgeZone ? '判定区已废除，无法再次废除' : '无法执行'
    if (action === 'lieshi_dodge') return '你没有【闪】，无法支付'
    if (action === 'lieshi_slash') return '你没有【杀】，无法支付'
    return '无法执行'
}

/** 包装：先确认角色仍拥有该技能（失去技能 / 义绝失效时统一拒绝） */
export function guardSkill(
    skillId: string,
    impl: (state: GameState, general: GeneralInstance, data: IntentUseSkill) => { error: string } | void,
): SkillHandler {
    return (state, general, data) => {
        if (!hasSkill(general, skillId)) return { error: '你没有此技能' }
        return impl(state, general, data)
    }
}
