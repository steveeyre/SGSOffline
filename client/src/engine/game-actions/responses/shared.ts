/**
 * 响应表共用的辅助函数：被多个流派的武将共同引用（或由 index.ts 直接调用）的部分。
 */
import { cardFullName } from '../../card-utils'
import { addLog, isSlashLikeCard } from '../../game-state'
import { getGeneralName } from '../../generals'
import { clearEquipSlot, detachCardFromHandOrEquip, equipCardsOf, indexOfGeneral, recoverHp, triggerLianying, triggerXiaoji } from '../base'
import { dealDamage, drawForGeneral } from '../damage'
import { maybeBeishi } from '../responses/control'
import { triggerXianfuHeal } from '../responses/support'
import { BasicCardName, Card, CardCategory, EquipSlot, GameState, GeneralInstance, ResponseType } from 'sgs3v3-shared'
/**
 * 响应表共用的辅助函数。
 *
 * 这些函数原先散落在按扩展批次命名的响应模块里，抽到 shared 之后，
 * 分类文件只放「某个流派某个武将的响应条目」，不再夹带工具函数。
 */

/** 按「响应类型|skillId」注册 */

/**
 * 把「技能转换牌」恢复成原来的身份（国色/立牧/默识都改写过 name / category / trickType）。
 * 素材本身是延时锦囊时必须把 trickType 一起还原，否则这张牌再也无法当作延时锦囊使用。
 */
export function restoreOriginalCard(card: Card): void {
    if (!card.originalName) return
    card.name = card.originalName
    card.category = card.originalCategory ?? card.category
    card.trickType = card.originalTrickType
    delete card.originalName
    delete card.originalCategory
    delete card.originalTrickType
}

/** 定州（神鲁肃）：把目标场上的所有牌转移到自己手中 */
export function expDingzhouTake(state: GameState, owner: GeneralInstance, target: GeneralInstance): void {
    const taken: Card[] = []
    for (const slot of Object.values(EquipSlot)) {
        const card = target.equip[slot]
        if (!card) continue
        clearEquipSlot(state, target, slot)
        triggerXiaoji(state, target)
        taken.push(card)
    }
    taken.push(...target.judgeZone.splice(0))
    for (const card of taken) {
        restoreOriginalCard(card)
        owner.hand.push(card)
    }
    if (taken.length > 0) {
        addLog(state, `【${getGeneralName(owner)}】【定州】获得【${getGeneralName(target)}】场上的${taken.length}张牌`)
        triggerLianying(state, target)
    }
}

export const tuntianBaseline = new WeakMap<GameState, Map<number, Set<string>>>()

/** 手牌+装备区的牌 id 集合（用来判断“失去牌”） */
export function cardAreaIds(general: GeneralInstance): Set<string> {
    const ids = new Set<string>(general.hand.map(c => c.id))
    for (const slot of Object.values(EquipSlot)) {
        const c = general.equip[slot]
        if (c) ids.add(c.id)
    }
    return ids
}

/**
 * 把指定角色当前的手牌/装备区记为“已结算”基线。
 * 弃牌阶段已经显式处理过屯田，后续界面刷新不应把同一批弃牌再当成回合外失去。
 */
export function markCardStateBaseline(state: GameState, general?: GeneralInstance): void {
    const baseline = tuntianBaseline.get(state) ?? new Map<number, Set<string>>()
    const targets = general ? [general] : state.generals
    for (const g of targets) baseline.set(state.generals.indexOf(g), cardAreaIds(g))
    tuntianBaseline.set(state, baseline)
}

/** 陈情：救回濒死角色（视为使用一张【桃】） */
export function expChenqingSave(state: GameState, dying: GeneralInstance, healer: GeneralInstance): void {
    if (!dying.alive || dying.hp > 0) return
    recoverHp(state, dying, 1)
    addLog(state, `【${getGeneralName(healer)}】视为对【${getGeneralName(dying)}】使用一张【桃】，其回复1点体力（${dying.hp}/${dying.maxHp}）`)
    triggerXianfuHeal(state, dying, 1)
}

export function expDrawTo(state: GameState, general: GeneralInstance, count: number): number {
    const drawn = drawForGeneral(state, general, count)
    general.hand.push(...drawn)
    return drawn.length
}

export function expCategoryName(category: CardCategory): string {
    if (category === CardCategory.BASIC) return '基本牌'
    if (category === CardCategory.TRICK) return '锦囊牌'
    return '装备牌'
}

export function expEquipCount(general: GeneralInstance): number {
    return Object.values(general.equip).filter(Boolean).length
}

export function expHasAnyCard(general: GeneralInstance): boolean {
    return general.hand.length > 0 || expEquipCount(general) > 0
}

/** 三恇的条件数：场上有牌 / 已受伤 / 体力值小于手牌数 */
export function sankuangConditionCount(g: GeneralInstance): number {
    let x = 0
    if (equipCardsOf(g).length + g.judgeZone.length > 0) x++
    if (g.hp < g.maxHp) x++
    if (g.hp < g.hand.length) x++
    return x
}

/** 三恇结算：交出的牌进入发动者手牌，随后由目标获得发动者使用的牌 */
export function settleSankuang(
    state: GameState,
    owner: GeneralInstance,
    target: GeneralInstance,
    given: Card[],
    opts: { x: number; cardId?: string; preHand: number },
): void {
    for (const card of given) {
        const idx = target.hand.indexOf(card)
        if (idx < 0) continue
        target.hand.splice(idx, 1)
        owner.hand.push(card)
    }
    addLog(state, `【${getGeneralName(owner)}】【三���】令【${getGeneralName(target)}】交给${given.length}张牌（X=${opts.x}）`)
    // 卑势：永久记录首次三恇选中的角色，并在交牌后立刻检查“失去最后的手牌”
    if (!owner.beishiDesignated) {
        owner.beishiDesignated = true
        owner.beishiChosenIndex = state.generals.indexOf(target)
        owner.beishiWatchHandCount = opts.preHand
        addLog(state, `【${getGeneralName(owner)}】【卑势】记录首次三恇选中的【${getGeneralName(target)}】`)
        maybeBeishi(state)
    }
    // “并获得你使用的牌”：从弃牌堆或使用者的装备区取回
    let usedCard: Card | undefined
    if (opts.cardId) {
        const dIdx = state.discard.findIndex(c => c.id === opts.cardId)
        if (dIdx >= 0) {
            usedCard = state.discard.splice(dIdx, 1)[0]
        } else {
            const detached = detachCardFromHandOrEquip(state, owner, opts.cardId)
            if (detached && !('error' in detached)) usedCard = detached as Card
        }
    }
    if (usedCard) {
        target.hand.push(usedCard)
        addLog(state, `【${getGeneralName(target)}】获得${getGeneralName(owner)}使用的${cardFullName(usedCard)}`)
    }
}

/** 询问选择自己的牌 */
export function askPickCard(
    state: GameState,
    general: GeneralInstance,
    skillId: string,
    skillName: string,
    description: string,
    opts: { count?: number; mode?: string; candidateCardIds?: string[]; extra?: Record<string, unknown> } = {},
): void {
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId, skillName, description,
            count: opts.count ?? 1,
            mode: opts.mode ?? 'discard',
            candidateCardIds: opts.candidateCardIds,
            ...(opts.extra ?? {}),
        },
    })
}

// 族吴苋 / 族荀采 / 族荀谌（2026-11-14）

export const LIESHI_OPTIONS: Array<{ action: string; label: string }> = [
    { action: 'lieshi_judge', label: '废除判定区并受到1点火焰伤害' },
    { action: 'lieshi_dodge', label: '弃置所有【闪】' },
    { action: 'lieshi_slash', label: '弃置所有【杀】' },
]

/** 烈誓：执行选定项 */
export function applyLieshiOption(state: GameState, general: GeneralInstance, key: string): void {
    const name = getGeneralName(general)
    if (key === 'judge') {
        if (general.judgeZone.length > 0) {
            state.discard.push(...general.judgeZone)
            general.judgeZone = []
        }
        general.abolishedJudgeZone = true
        addLog(state, `【${name}】【烈誓】废除判定区并受到1点火焰伤害`)
        dealDamage(state, null, general, 1, undefined, { nature: 'fire' })
        return
    }
    const wantDodge = key === 'dodge'
    const cards = general.hand.filter(c => wantDodge ? c.name === BasicCardName.DODGE : isSlashLikeCard(c))
    if (cards.length > 0) {
        general.hand = general.hand.filter(c => !cards.includes(c))
        state.discard.push(...cards)
    }
    addLog(state, `【${name}】【烈誓】弃置所有【${wantDodge ? '闪' : '杀'}】${cards.length}张`)
}
