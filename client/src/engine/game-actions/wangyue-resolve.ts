/**
 * 王越（试锋 / 剑道）的公共结算辅助。
 *
 * 单独成文件是为了避免 card-play-tricks ↔ wangyue-skills 的循环依赖：
 * 试锋②要在【决斗】出牌前插入询问并原地改目标，牌面流程会直接调用这里的
 * “是否改目标”helper；而响应处理仍在 wangyue-skills.ts 里登记。
 */
import {
    Card, CardCategory, GameState, GeneralInstance, TrickCardName, TrickType,
} from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { cardFullName } from '../card-utils'
import { ensureDeck } from '../deck'
import { randomInt } from '../rng'
import { askPickCard } from './skill-primitives'
import { askSkill, removeCardFromHandOrEquip } from './damage'
import { hasSkill, indexOfGeneral } from './base'
import { isDamageCard } from './generals-shared'

export const WANGYUE_SHIFENG = 'wangyue_shifeng'
export const WANGYUE_JIANDAO = 'wangyue_jiandao'

/** 伤害类锦囊牌：剑道①会把它们都当作【决斗】使用 */
export function isWangyueDamageTrick(card: Card): boolean {
    return card.category === CardCategory.TRICK && isDamageCard(card)
}

/** 王越的伤害类锦囊牌按【决斗】结算时的牌面副本 */
export function wangyueDuelCopy(card: Card): Card {
    return {
        ...card,
        name: TrickCardName.DUEL,
        trickType: TrickType.INSTANT,
    }
}

/** 从牌堆随机获得一张伤害牌（剑道②/④）。noCount 时该牌使用时无次数限制。 */
export function gainWangyueRandomDamageCard(
    state: GameState,
    owner: GeneralInstance,
    noCount: boolean,
    label: string,
): Card | undefined {
    if (!owner.alive) return undefined
    ensureDeck(state)
    const candidates = state.deck
        .map((c, idx) => ({ c, idx }))
        .filter(x => isDamageCard(x.c))
    if (candidates.length === 0) {
        addLog(state, `【${getGeneralName(owner)}】${label}：牌堆中没有伤害牌`)
        return undefined
    }
    const pick = candidates[randomInt(candidates.length)]
    state.deck.splice(pick.idx, 1)
    if (noCount) pick.c.noAttackLimit = true
    owner.hand.push(pick.c)
    addLog(state, `【${getGeneralName(owner)}】${label}：随机获得${cardFullName(pick.c)}${noCount ? '（使用时无次数限制）' : ''}`)
    return pick.c
}

/** 剑道④：偶数次造成伤害后，本局【杀】伤害+1，再弃一张非伤害手牌换一张伤害牌 */
function triggerWangyueEvenDamage(state: GameState, owner: GeneralInstance): void {
    owner.wangyueSlashDamageBonus = (owner.wangyueSlashDamageBonus ?? 0) + 1
    addLog(state, `【${getGeneralName(owner)}】【剑道】已第${owner.wangyueDamageDealtCount}次造成伤害，本局【杀】造成的伤害+${owner.wangyueSlashDamageBonus}`)
    const candidates = owner.hand.filter(c => !isDamageCard(c))
    if (candidates.length === 0) {
        addLog(state, `【${getGeneralName(owner)}】【剑道】没有非伤害牌可置入弃牌堆`)
        return
    }
    if (candidates.length === 1) {
        removeCardFromHandOrEquip(state, owner, candidates[0].id)
        gainWangyueRandomDamageCard(state, owner, false, '【剑道】')
        return
    }
    askPickCard(state, owner, WANGYUE_JIANDAO, '剑道',
        '将一张非伤害牌置入弃牌堆，然后随机获得一张伤害牌',
        {
            count: 1,
            mode: 'discard',
            candidateCardIds: candidates.map(c => c.id),
            extra: {
                wangyue_jiandao_stage: 'even_discard',
                wangyue_jiandao_caster_index: indexOfGeneral(state, owner),
            },
        })
}

/** 伤害来源为王越时累计“造成伤害次数”并检查剑道④ */
export function noteWangyueDamageDealt(
    state: GameState,
    attacker: GeneralInstance | null,
    amount: number,
): void {
    if (!attacker || amount <= 0 || !attacker.alive) return
    if (!hasSkill(attacker, WANGYUE_JIANDAO)) return
    attacker.wangyueDamageDealtCount = (attacker.wangyueDamageDealtCount ?? 0) + 1
    if ((attacker.wangyueDamageDealtCount % 2) === 0) {
        triggerWangyueEvenDamage(state, attacker)
    }
}

/**
 * 一张牌结算结束后（card-used hook 与试锋②改目标后的补触发共用）：
 * - 剑道②：王越使用【决斗】，或目标包含王越的伤害牌结算结束 → 随机获得一张伤害牌；
 * - 试锋①：其他角色使用目标包含王越的伤害牌结算结束 → 可视为对其使用【决斗】。
 */
export function triggerWangyueCardResolved(
    state: GameState,
    user: GeneralInstance,
    card: Card,
    targets?: GeneralInstance[],
): void {
    const resolvedTargets = targets ?? []
    const jiandaoOwner = state.generals.find(g => g.alive && hasSkill(g, WANGYUE_JIANDAO))
    if (jiandaoOwner) {
        const usedDuelByOwner = user === jiandaoOwner && card.name === TrickCardName.DUEL
        const targetIncludesOwnerDamageCard = resolvedTargets.includes(jiandaoOwner) && isDamageCard(card)
        if (usedDuelByOwner || targetIncludesOwnerDamageCard) {
            gainWangyueRandomDamageCard(state, jiandaoOwner, true, '【剑道】')
        }
    }
    const shifengOwner = state.generals.find(g => g.alive && hasSkill(g, WANGYUE_SHIFENG))
    if (!shifengOwner) return
    if (user === shifengOwner || !user.alive) return
    if (!isDamageCard(card) || !resolvedTargets.includes(shifengOwner)) return
    if (shifengOwner.wangyueShifengDuelTurn === state.turnSerial) return
    askSkill(
        state,
        shifengOwner,
        WANGYUE_SHIFENG,
        '试锋',
        `是否视为对【${getGeneralName(user)}】使用一张【决斗】？`,
        {
            wangyue_shifeng_stage: 'back_duel',
            wangyue_shifeng_caster_index: indexOfGeneral(state, user),
            wangyue_shifeng_target_indices: [indexOfGeneral(state, user)],
        },
        false,
    )
}

/**
 * 试锋②：其他角色使用【决斗】指定目标后，若目标不包含王越，
 * 询问王越是否获得此牌并将目标改为王越。
 * 返回 true 表示已挂起询问，handleTrickCard 本次不继续结算。
 */
export function maybeWangyueDeferDuelRetarget(
    state: GameState,
    caster: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
    extra: Record<string, unknown> | undefined,
): boolean {
    if (card.name !== TrickCardName.DUEL) return false
    if (extra?.__wangyueRetargetResume) return false
    const owner = state.generals.find(
        g => g.alive && g !== caster && hasSkill(g, WANGYUE_SHIFENG),
    )
    if (!owner) return false
    if (targets.length === 0 || targets.includes(owner)) return false
    if (owner.wangyueShifengRetargetTurn === state.turnSerial) return false
    askSkill(
        state,
        owner,
        WANGYUE_SHIFENG,
        '试锋',
        `是否获得【${getGeneralName(caster)}】使用的【决斗】，并将目标改为你？`,
        {
            wangyue_shifeng_stage: 'retarget',
            wangyue_shifeng_caster_index: indexOfGeneral(state, caster),
            wangyue_shifeng_card_id: card.id,
            wangyue_shifeng_target_indices: targets.map(t => indexOfGeneral(state, t)),
        },
        false,
    )
    addLog(state, `【${getGeneralName(caster)}】使用【决斗】指定目标后，【${getGeneralName(owner)}】可选择发动【试锋】`)
    return true
}

