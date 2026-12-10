/**
 * 技能实现：神吕布 / 郝昭·整备。
 *
 * 口径说明（与 generals.ts 的技能文本一一对应，差异处单独标注）：
 *
 * 狂暴（神吕布）：开局 2 枚「暴怒」，造成/受到 1 点伤害后 +1。伤害侧的记账在
 *   damage-triggers.ts（与燔心授予的狂暴共用同一份实现）；这里只补「游戏开始时 +2」。
 *
 * 无谋（神吕布）：普通锦囊牌只能当普通【杀】使用或打出。转化在 card-use.ts 的
 *   dispatch 之前完成（与龙怒同一处），可用性在 legal-actions.ts 里按【杀】的距离与
 *   次数给出；目标数按转化前的锦囊目标数（借刀 2 个）通过 slashMaxTargetsOverride 放行。
 *   注意：这是新技能 id（lvbu_shen_wumou），燔心授予的旧版「无谋」
 *   （shenlvbu_wumou：弃 1 枚暴怒否则无效）保持原样，两者互不影响。
 *
 * 无前（神吕布）：移去 2 枚「暴怒」，令一名角色防具牌失效并获得【☆无双】，
 *   两者都持续到「你下次使用伤害类卡牌未造成伤害」（按【杀】结算结束时的 didDamage 判定）。
 *   ☆无双是衍生技（generals.ts 里登记为 grantedSkills，开局不拥有），由无前写入
 *   acquiredSkills、失效时移除；②「使用【杀】的次数 +X」按当前拥有【无双】的角色数计，
 *   写在 base.ts 的 slashQuota。③结束阶段手里没有伤害类卡牌时，从牌堆（优先）或弃牌堆获得一张。
 *
 * 神愤（神吕布）：移去 6 枚「暴怒」，对所有其他角色各 1 点伤害，然后依次弃光装备、
 *   由每个受害者依次自选弃置至多 4 张手牌（`SKILL_PICK_CARD` 询问，全部弃完才翻面）。
 *   出牌阶段限一次（按阶段键记账）。
 *
 * 整备（郝昭）：郝昭本人或「镇骨」角色的结束阶段开始时，二选一：
 *   失去 1 点体力摸两张 / 弃两张牌（由郝昭自选，不足两张时该选项不可选），若已受伤回复 1 点。
 */
import {
    BasicCardName, Card, CardCategory, GameState, GeneralInstance, ResponseType, TrickCardName, TrickType,
} from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { drawCards } from '../deck'
import { cardFullName } from '../card-utils'
import { registerSlashConversion } from './legal-gates'
import { getGeneralName } from '../generals'
import { pendingCtx } from '../pending-context'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { clearEquipSlot, currentPhaseKey, discardCardsOf, hasSkill, indexOfGeneral, recoverHp } from './base'
import { registerArmorIgnore } from './damage-hooks'
import { registerDamageAftershock } from './damage-aftershock'

export const KUANGBAO = 'shenlvbu_kuangbao'
export const WUMOU = 'lvbu_shen_wumou'
export const WUQIAN = 'lvbu_shen_wuqian'
export const SHENFEN = 'lvbu_shen_shenfen'
export const ZHENGBEI = 'haozhao_zhengbei'
/** ☆无双（衍生技，由【无前】授予，与吕布共用实现） */
export const LVBU_WUSHUANG = 'lvbu_wushuang'

interface LvbuShenDeps {
    dealDamage: (
        state: GameState,
        attacker: GeneralInstance | null,
        target: GeneralInstance,
        amount: number,
        cardId?: string,
        opts?: { nature?: 'normal' | 'fire' | 'thunder'; fromSlash?: boolean },
    ) => void
    flipGeneral: (state: GameState, general: GeneralInstance, reason: string) => void
    loseHp: (state: GameState, general: GeneralInstance, amount: number) => void
    advanceTurnGuarded: (state: GameState) => void
}

let deps: LvbuShenDeps = {
    dealDamage: () => undefined,
    flipGeneral: () => undefined,
    loseHp: () => undefined,
    advanceTurnGuarded: () => undefined,
}

// 狂暴②：每造成或受到 1 点伤害后获得 1 枚「暴怒」。挂在 afterDamageAny 上才是「每一处伤害都算」——
// 原来写在 triggerDamagePassiveSkills 里，那函数只在伤害致濒死时被调用，非致命伤害永远不加标记，
// 标记上限被卡在开局的 2 枚，【神愤】的 6 枚门槛在正常对局里不可达。
registerDamageAftershock('afterDamageAny', 60, ({ state, attacker, target, amount }) => {
    if (amount <= 0) return
    if (attacker && attacker !== target && hasSkill(attacker, KUANGBAO)) {
        attacker.fanxinBaoNu = (attacker.fanxinBaoNu ?? 0) + amount
        addLog(state, `【${getGeneralName(attacker)}】【狂暴】获得${amount}枚“暴怒”`)
    }
    if (hasSkill(target, KUANGBAO)) {
        target.fanxinBaoNu = (target.fanxinBaoNu ?? 0) + amount
        addLog(state, `【${getGeneralName(target)}】【狂暴】获得${amount}枚“暴怒”`)
    }
})

export function initLvbuShenSkills(d: LvbuShenDeps): void {
    deps = d
}

// ─────────────────────────────────────────────────────────────
// 公共小工具
// ─────────────────────────────────────────────────────────────

/** 伤害类卡牌：杀（含火/雷）、决斗、火攻、南蛮、万箭 */
const DAMAGE_NAMES: string[] = [
    BasicCardName.ATTACK, BasicCardName.FIRE_SLASH, BasicCardName.THUNDER_SLASH,
    TrickCardName.DUEL, TrickCardName.FIRE_ATTACK, TrickCardName.BARBARIANS, TrickCardName.ARROWS,
]

function isDamageCard(card: Card): boolean {
    return DAMAGE_NAMES.includes(String(card.name))
}

function others(state: GameState, self: GeneralInstance): GeneralInstance[] {
    return state.generals.filter(g => g.alive && g !== self)
}

/** 该角色当前的防具是否因【无前】失效（持续到神吕布下次使用伤害类卡牌未造成伤害） */
export function armorDisabledByWuqian(_state: GameState, target: GeneralInstance | null | undefined): boolean {
    return !!target && target.wuqianArmorIndex !== undefined
}

/** 普通（非延时）锦囊牌 */
export function isWumouSourceCard(card: Card): boolean {
    return card.category === CardCategory.TRICK && card.trickType !== TrickType.DELAYED
}

/** 无谋持有者手里的这张牌是否只能当【杀】用 */
export function wumouConvertsToSlash(general: GeneralInstance, card: Card): boolean {
    return hasSkill(general, WUMOU) && isWumouSourceCard(card)
}

/** 把锦囊牌按「普通【杀】」的牌面交给结算层（保留原牌的花色/点数/点数信息） */
export function asWumouSlash(card: Card): Card {
    return {
        ...card,
        name: BasicCardName.ATTACK,
        category: CardCategory.BASIC,
        trickType: undefined,
        nature: undefined,
    }
}

registerSlashConversion({ matches: wumouConvertsToSlash, convert: asWumouSlash })

// ═════════════════════════════════════════════════════════════
// 狂暴 · 游戏开始时 +2
// ═════════════════════════════════════════════════════════════

/** 游戏开始时：拥有【狂暴】的角色获得 2 枚「暴怒」 */
export function applyKuangbaoGameStart(state: GameState): void {
    for (const general of state.generals) {
        if (!general.alive || !hasSkill(general, KUANGBAO) || general.kuangbaoStarted) continue
        general.kuangbaoStarted = true
        general.fanxinBaoNu = (general.fanxinBaoNu ?? 0) + 2
        addLog(state, `【${getGeneralName(general)}】【狂暴】游戏开始时获得2枚“暴怒”（当前${general.fanxinBaoNu}枚）`)
    }
}

// ═════════════════════════════════════════════════════════════
// 无前
// ═════════════════════════════════════════════════════════════

registerSkillHandler(WUQIAN, (state, general, data) => {
    if (!hasSkill(general, WUQIAN)) return { error: '你没有此技能' }
    if ((general.fanxinBaoNu ?? 0) < 2) return { error: '“暴怒”标记不足2枚' }
    const idx = data.targetIndices?.[0]
    const target = idx === undefined ? undefined : state.generals[idx]
    if (!target?.alive || target === general) return { error: '请选择一名其他角色' }

    general.fanxinBaoNu = (general.fanxinBaoNu ?? 0) - 2
    target.wuqianArmorIndex = idx
    target.wuqianArmorBy = indexOfGeneral(state, general)
    // ☆无双是衍生技：由【无前】授予，满足「下次使用伤害类卡牌未造成伤害」时移除
    general.acquiredSkills = [...(general.acquiredSkills ?? []).filter(id => id !== LVBU_WUSHUANG), LVBU_WUSHUANG]
    general.wuqianWushuang = true
    addLog(state, `【${getGeneralName(general)}】【无前】移去2枚“暴怒”，令【${getGeneralName(target)}】的防具牌失效并获得【☆无双】`)
})

/**
 * 无前的失效判定：持有者（神吕布）使用伤害类卡牌、此牌未造成伤害时，
 * 防具失效与☆无双同时结束。由【杀】结算结束钩子调用。
 */
export function maybeWuqianExpire(state: GameState, card: Card): void {
    if (card.didDamage === true || !isDamageCard(card)) return
    const userIdx = card.usedByIndex ?? card.__hejiUser
    const user = userIdx === undefined ? undefined : state.generals[userIdx]
    if (!user?.alive || !user.wuqianWushuang) return
    const ownerIdx = indexOfGeneral(state, user)
    user.wuqianWushuang = false
    user.acquiredSkills = (user.acquiredSkills ?? []).filter(id => id !== LVBU_WUSHUANG)
    const restored: string[] = []
    for (const g of state.generals) {
        if (g.wuqianArmorBy !== ownerIdx) continue
        g.wuqianArmorIndex = undefined
        g.wuqianArmorBy = undefined
        restored.push(getGeneralName(g))
    }
    addLog(state, `【${getGeneralName(user)}】使用${cardFullName(card)}未造成伤害，`
        + `【无前】结束${restored.length > 0 ? `，【${restored.join('】【')}】的防具恢复` : ''}，失去【☆无双】`)
}

/** 结束阶段③：手里没有伤害类卡牌时，从牌堆（优先）或弃牌堆获得一张 */
export function maybeWuqianEndFetch(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, WUQIAN)) return
    if (general.hand.some(isDamageCard)) return
    let card: Card | undefined
    let fromDeck = false
    const deckIdx = state.deck.findIndex(isDamageCard)
    if (deckIdx >= 0) {
        card = state.deck.splice(deckIdx, 1)[0]
        fromDeck = true
    } else {
        const discardIdx = state.discard.findIndex(isDamageCard)
        if (discardIdx >= 0) card = state.discard.splice(discardIdx, 1)[0]
    }
    if (!card) return
    general.hand.push(card)
    addLog(state, `【${getGeneralName(general)}】【无前】没有伤害类卡牌，从${fromDeck ? '牌堆' : '弃牌堆'}获得${cardFullName(card)}`)
}

// ═════════════════════════════════════════════════════════════
// 神愤
// ═════════════════════════════════════════════════════════════

registerSkillHandler(SHENFEN, (state, general) => {
    if (!hasSkill(general, SHENFEN)) return { error: '你没有此技能' }
    if ((general.fanxinBaoNu ?? 0) < 6) return { error: '“暴怒”标记不足6枚' }
    const phaseKey = currentPhaseKey(state)
    if (general.shenfenPhaseKey === phaseKey) return { error: '本阶段已发动过【神愤】' }

    general.fanxinBaoNu = (general.fanxinBaoNu ?? 0) - 6
    general.shenfenPhaseKey = phaseKey
    addLog(state, `【${getGeneralName(general)}】【神愤】移去6枚“暴怒”，对所有其他角色各造成1点伤害`)

    const victims = others(state, general)
    for (const victim of victims) {
        if (victim.alive) deps.dealDamage(state, general, victim, 1)
    }
    // 依次弃置装备区里的所有牌，再依次弃置四张手牌
    for (const victim of victims) {
        if (!victim.alive) continue
        const slots = Object.keys(victim.equip) as Array<keyof GeneralInstance['equip']>
        const lost: Card[] = []
        for (const slot of slots) {
            const card = clearEquipSlot(state, victim, slot)
            if (card) lost.push(card)
        }
        if (lost.length > 0) {
            discardCardsOf(state, victim, lost)
            addLog(state, `【${getGeneralName(victim)}】因【神愤】弃置装备区里的${lost.length}张牌`)
        }
    }
    // 手牌由受害者依次自行选择（不再由引擎代选），全部弃完后再翻面
    startShenfenHandDiscards(state, indexOfGeneral(state, general),
        victims.map(v => indexOfGeneral(state, v)))
})

/** 神愤：依次询问每个受害者弃置至多 4 张手牌 */
function startShenfenHandDiscards(state: GameState, ownerIdx: number, victims: number[]): void {
    const rest = [...victims]
    while (rest.length > 0) {
        const idx = rest.shift()!
        const victim = state.generals[idx]
        if (!victim?.alive || victim.hand.length === 0) continue
        const count = Math.min(4, victim.hand.length)
        addLog(state, `【${getGeneralName(victim)}】因【神愤】需弃置${count}张手牌`)
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_PICK_CARD,
            targetGeneralIndex: idx,
            context: {
                skillId: SHENFEN,
                skillName: '神愤',
                mode: 'discard',
                count,
                exactCount: true,
                description: `弃置${count}张手牌`,
                shenfenOwnerIndex: ownerIdx,
                shenfenRemaining: rest,
            },
        })
        return
    }
    finishShenfen(state, ownerIdx)
}

/** 神愤：所有手牌弃完，发动者翻面 */
function finishShenfen(state: GameState, ownerIdx: number): void {
    const owner = state.generals[ownerIdx]
    if (!owner?.alive) return
    deps.flipGeneral(state, owner, '神愤')
}

registerSkillResponse(ResponseType.SKILL_PICK_CARD, SHENFEN, ((state, general, pending, data) => {
    const ctx = pendingCtx<{
        count?: number
        shenfenOwnerIndex?: number
        shenfenRemaining?: number[]
    }>(pending)
    const wanted = Math.max(0, ctx.count ?? 0)
    const ids = [...new Set((data.cardIds as string[] | undefined) ?? [])]
    if (ids.length !== wanted) return { error: `需要弃置${wanted}张手牌（当前选了${ids.length}张）` }
    const cards: Card[] = []
    for (const id of ids) {
        const i = general.hand.findIndex(c => c.id === id)
        if (i < 0) return { error: '手牌中没有此牌' }
        cards.push(general.hand.splice(i, 1)[0])
    }
    state.pendingResponseQueue.shift()
    discardCardsOf(state, general, cards)
    addLog(state, `【${getGeneralName(general)}】因【神愤】弃置${cards.length}张手牌`)
    startShenfenHandDiscards(state, ctx.shenfenOwnerIndex ?? -1, ctx.shenfenRemaining ?? [])
}) as ResponseHandler)

// ═════════════════════════════════════════════════════════════
// 整备
// ═════════════════════════════════════════════════════════════

/**
 * 结束阶段开始时询问【整备】。
 * 触发者：郝昭本人，或本回合结束、且其身上带「镇骨」标记的角色（此时由郝昭选择）。
 */
export function maybeZhengbeiEnd(state: GameState, actor: GeneralInstance): void {
    const owner = hasSkill(actor, ZHENGBEI)
        ? actor
        : (actor.zhenguBy !== undefined ? state.generals[actor.zhenguBy] : undefined)
    if (!owner?.alive || !hasSkill(owner, ZHENGBEI)) return
    const phaseKey = currentPhaseKey(state)
    if (owner.zhengbeiPhaseKey === phaseKey) return

    const canDiscard = owner.hand.length >= 2
    const options = [
        { action: 'lose', label: '失去1点体力，然后摸两张牌' },
        ...(canDiscard ? [{ action: 'discard', label: '弃置两张牌，若你已受伤则回复1点体力' }] : []),
    ]
    owner.zhengbeiPhaseKey = phaseKey
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, owner),
        context: {
            skillId: ZHENGBEI,
            skillName: '整备',
            description: owner === actor
                ? '结束阶段：选择一项'
                : `【${getGeneralName(actor)}】的结束阶段：选择一项`,
            options,
            zhengbeiOwnerIndex: indexOfGeneral(state, owner),
            zhengbeiActorIndex: indexOfGeneral(state, actor),
        },
    })
    addLog(state, `【${getGeneralName(owner)}】可发动【整备】`)
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ZHENGBEI, ((state, general, _pending, data) => {
    state.pendingResponseQueue.shift()
    if (!general?.alive) {
        deps.advanceTurnGuarded(state)
        return
    }
    const action = String(data.action ?? '')
    if (action === 'lose') {
        deps.loseHp(state, general, 1)
        if (general.alive) {
            const drawn = drawCards(state, 2)
            general.hand.push(...drawn)
            addLog(state, `【${getGeneralName(general)}】【整备】失去1点体力，摸${drawn.length}张牌`)
        }
    } else if (action === 'discard') {
        if (general.hand.length < 2) {
            // 选项在询问时已经过滤；真的走到这里说明手牌数在询问后变了，按放弃处理。
            deps.advanceTurnGuarded(state)
            return
        }
        // 弃哪两张由发动者自己选（不再由引擎代选）
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_PICK_CARD,
            targetGeneralIndex: indexOfGeneral(state, general),
            context: {
                skillId: ZHENGBEI,
                skillName: '整备',
                mode: 'discard',
                count: 2,
                exactCount: true,
                description: '弃置两张牌',
                zhengbeiOwnerIndex: indexOfGeneral(state, general),
            },
        })
        return
    }
    deps.advanceTurnGuarded(state)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, ZHENGBEI, ((state, general, _pending, data) => {
    const ids = [...new Set((data.cardIds as string[] | undefined) ?? [])]
    if (ids.length !== 2) return { error: `需要弃置2张牌（当前选了${ids.length}张）` }
    const cards: Card[] = []
    for (const id of ids) {
        const i = general.hand.findIndex(c => c.id === id)
        if (i < 0) return { error: '手牌中没有此牌' }
        cards.push(general.hand.splice(i, 1)[0])
    }
    state.pendingResponseQueue.shift()
    discardCardsOf(state, general, cards)
    const healed = general.hp < general.maxHp ? recoverHp(state, general, 1) : 0
    addLog(state, `【${getGeneralName(general)}】【整备】弃置${cards.length}张牌${healed > 0 ? '，回复1点体力' : ''}`)
    deps.advanceTurnGuarded(state)
}) as ResponseHandler)

/**
 * 无前 / 整备的结算尾巴：这些技能没有后续询问，由 turn-end-phase 统一在
 * 所有结束阶段询问压完之后调用，避免与镇骨等询问抢推进。
 */
export function maybeWendPhaseTail(state: GameState, general: GeneralInstance): void {
    maybeWuqianEndFetch(state, general)
    maybeZhengbeiEnd(state, general)
}

// 无前：目标防具失效的判定，damage 侧按注册表询问
registerArmorIgnore((state, target) => armorDisabledByWuqian(state, target))