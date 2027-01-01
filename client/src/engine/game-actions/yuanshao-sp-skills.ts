import { enterDiscardPile } from './card-loss-hooks'
/**
 * 技能实现：陈武（原 SP袁绍） / 公孙瓒 / 袁术。
 *
 * 口径说明（与 generals.ts 的技能文本一一对应，差异处单独标注）：
 *
 * 明置（共用）：沿用 GeneralInstance.revealedCardIds——引擎里它
 *   本来就是“因技能公开亮出、对所有角色可见的手牌 id”。本次实现只补两件事：
 *   ① 用牌 / 离手后按手牌即时清理（`revealedInHand`），② 客户端手牌上加“明置”标记。
 *
 * 毅烈（陈武）：锁定技。用 card-used 钩子记“使用基本牌的次数”，用摸牌完成钩子记
 *   “摸两张牌的次数”，两者相等时：① slashQuota 里放开【杀】次数（base.ts 已接）；
 *   ② 所有锦囊牌（含延时锦囊、无懈可击与视为使用的锦囊牌）在使用前被拦下，
 *   改为一张虚拟【无中生有】（`card-use-intercept` 第二个钩子）。
 *   【差异】相等判定包含 0（文本未排除 0:0）。
 *
 * 义从（公孙瓒）：锁定技。每次使用牌（不含视为牌）后，按 1→2→3 找首个可执行项，
 *   执行后把该项的数值 +1（累计推进，不按轮重置）：
 *   1 重铸 A 张明置基本牌（A 初始 0）；2 明置 B 张牌（B 初始 1）；
 *   3 摸牌至 C 张（C 初始 2）。三项都不可执行时只记一条日志。
 *
 * 倾鼎（袁术）：锁定技。摸牌 / 回复体力 / 造成伤害各是一个“项”，本轮内记录已执行的项，
 *   每回合限一次“多执行一次”（数值翻倍），已执行另两项时“取消之”（数值 0），
 *   三项齐了“删除本行”——删除后只剩“多执行一次”，不再有惩罚（与用户口径一致）。
 *   摸牌走 draw-event-hooks 的张数钩子，回复走 registerHealPreHook（base.ts 新增），
 *   伤害走 registerDamageHook。
 */
import {
    Card,
    CardCategory,
    GameState,
    GeneralInstance,
    TrickCardName,
    TrickType,
} from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { cardFullName } from '../card-utils'
import { getGeneralName } from '../generals'
import {
    currentRound,
    hasSkill,
    registerHealPreHook,
    virtualCardRegistry,
} from './base'
import { drawForGeneral } from './damage';
import { drawAfterLoss } from './shangshi-timing'
import { registerDamageHook } from './damage-hook-registry';
import { registerCardUsedHook } from './card-used-hooks'
import { registerDrawAmountHook, registerDrawDoneHook } from './draw-event-hooks'
import { registerCardUseInterceptHook } from './card-use-intercept'

export const YILIE = 'chenwu_yilie'
export const YICONG = 'gongsunzan_yicong'
export const QINGDING = 'yuanshu_qingding'

interface YuanshaoDeps {
    /** 毅烈：视为使用一张锦囊（无中生有） */
    handleTrickCard: (
        state: GameState,
        general: GeneralInstance,
        card: Card,
        cardIdx: number,
        targets: GeneralInstance[],
        ...rest: any[]
    ) => { error: string } | void
}

let deps: YuanshaoDeps

export function initYuanshaoSkills(injected: YuanshaoDeps): void {
    deps = injected
}

// ═════════════════════════════════════
// 明置（共用）
// ═════════════════════════════════════

/** 该角色当前“明置”且仍在手牌里的牌（离手即视为不再明置） */
function revealedInHand(general: GeneralInstance): Card[] {
    const ids = new Set(general.revealedCardIds ?? [])
    return general.hand.filter(c => ids.has(c.id))
}

/** 把若干手牌置为“明置” */
function revealCards(general: GeneralInstance, cards: Card[]): void {
    if (cards.length === 0) return
    const ids = new Set(general.revealedCardIds ?? [])
    for (const c of cards) ids.add(c.id)
    general.revealedCardIds = [...ids]
}

/** 把若干牌从“明置”里去掉 */
function forgetRevealed(general: GeneralInstance, ids: string[]): void {
    if (ids.length === 0) return
    const drop = new Set(ids)
    general.revealedCardIds = (general.revealedCardIds ?? []).filter(id => !drop.has(id))
    if (general.revealedCardIds.length === 0) general.revealedCardIds = undefined
}

/** 重铸一张手牌：置入弃牌堆，然后摸一张 */
function recastCard(state: GameState, general: GeneralInstance, card: Card): boolean {
    const i = general.hand.findIndex(c => c.id === card.id)
    if (i < 0) return false
    general.hand.splice(i, 1)
    forgetRevealed(general, [card.id])
    enterDiscardPile(state, card)
    if (drawAfterLoss(state, general, 1, { mode: 'general' })) return true
    const drawn = drawForGeneral(state, general, 1)
    if (drawn.length > 0) general.hand.push(...drawn)
    return true
}

// ═════════════════════════════════════
// 陈武：毅烈
// ═════════════════════════════════════

/** 明置的牌一旦离手就不再是明置（用牌 / 弃置 / 交给别人都走“牌离手”这条） */
registerCardUsedHook((state, user, card) => {
    if (!user.revealedCardIds?.includes(card.id)) return
    forgetRevealed(user, [card.id])
})

/** 毅烈：使用基本牌的次数 / 摸两张牌的次数 */
registerCardUsedHook((state, user, card) => {
    if (!hasSkill(user, YILIE)) return
    if (card.category !== CardCategory.BASIC) return
    const before = (user.xiongwangDrawTwo ?? 0) === (user.xiongwangBasic ?? 0)
    user.xiongwangBasic = (user.xiongwangBasic ?? 0) + 1
    const after = (user.xiongwangDrawTwo ?? 0) === user.xiongwangBasic
    if (before !== after) {
        addLog(state, `【${getGeneralName(user)}】【陈武·毅烈】使用基本牌${user.xiongwangBasic}次 / 摸两张牌${user.xiongwangDrawTwo ?? 0}次，${after ? '生效' : '失效'}`)
    }
})

/** 毅烈：摸两张牌的次数（按实际摸到的张数记） */
registerDrawDoneHook((state, general, count) => {
    if (!hasSkill(general, YILIE) || count !== 2) return
    general.xiongwangDrawTwo = (general.xiongwangDrawTwo ?? 0) + 1
})

/** 毅烈：锦囊牌（含延时锦囊、无懈可击、视为锦囊牌）视为【无中生有】 */
registerCardUseInterceptHook((state, general, card, cardIdx) => {
    if (!hasSkill(general, YILIE)) return false
    if ((general.xiongwangBasic ?? 0) !== (general.xiongwangDrawTwo ?? 0)) return false
    if (card.category !== CardCategory.TRICK) return false
    // 文本只说“锦囊牌”：不排除延时锦囊、无懈可击与视为使用的锦囊
    if (!card.virtual) {
        const idx = cardIdx >= 0 && general.hand[cardIdx]?.id === card.id
            ? cardIdx
            : general.hand.findIndex(c => c.id === card.id)
        if (idx < 0) return false
        general.hand.splice(idx, 1)
        card.usedTurnSerial = state.turnSerial
        enterDiscardPile(state, card)
    }
    const seq = (general.xiongwangSeq ?? 0) + 1
    general.xiongwangSeq = seq
    const vc: Card = {
        id: `yilie_${seq}_${state.log.length}`,
        suit: card.suit,
        value: card.value,
        category: CardCategory.TRICK,
        name: TrickCardName.DRAW_TWO,
        trickType: TrickType.INSTANT,
        virtual: true,
    }
    if (virtualCardRegistry.size > 600) virtualCardRegistry.clear()
    virtualCardRegistry.set(vc.id, vc)
    addLog(state, `【${getGeneralName(general)}】【陈武·毅烈】将${cardFullName(card)}视为【无中生有】使用`)
    const err = deps.handleTrickCard(state, general, vc, -1, [general])
    if (err) addLog(state, `【${getGeneralName(general)}】【陈武·毅烈】的【无中生有】无法使用：${err.error}`)
    return true
})

// ═════════════════════════════════════
// 公孙瓒：义从
// ═════════════════════════════════════

/** 义从：使用牌后按 1→2→3 执行首个可执行项，并把该项数值 +1 */
registerCardUsedHook((state, user, card) => {
    if (!hasSkill(user, YICONG)) return
    if (card.virtual) return
    const a = user.yicongA ?? 0
    const b = user.yicongB ?? 1
    const c = user.yicongC ?? 2
    const revealedBasics = revealedInHand(user).filter(x => x.category === CardCategory.BASIC)
    if (a > 0 && revealedBasics.length >= a) {
        let n = 0
        for (const rc of revealedBasics.slice(0, a)) if (recastCard(state, user, rc)) n += 1
        user.yicongA = a + 1
        addLog(state, `【${getGeneralName(user)}】【义从】第1项：重铸${n}张明置基本牌（下次需${a + 1}张）`)
        return
    }
    const hidden = user.hand.filter(x => !(user.revealedCardIds ?? []).includes(x.id))

    if (b > 0 && hidden.length >= b) {
        const cards = hidden.slice(0, b)
        revealCards(user, cards)
        user.yicongB = b + 1
        addLog(state, `【${getGeneralName(user)}】【义从】第2项：明置${b}张牌（下次需明置${b + 1}张）`)
        return
    }
    if (c > user.hand.length) {
        const drawn = drawForGeneral(state, user, c - user.hand.length)
        if (drawn.length > 0) user.hand.push(...drawn)
        user.yicongC = c + 1
        addLog(state, `【${getGeneralName(user)}】【义从】第3项：摸牌至${c}张（下次摸至${c + 1}张）`)
        return
    }
    addLog(state, `【${getGeneralName(user)}】【义从】三项均不可执行`)
})

// ═════════════════════════════════════
// 袁术：倾鼎
// ═════════════════════════════════════

type QingdingKind = 'draw' | 'heal' | 'damage'

const QINGDING_LABEL: Record<QingdingKind, string> = { draw: '摸牌', heal: '回复体力', damage: '造成伤害' }

/** 本轮重置 */
function qingdingSyncRound(state: GameState, general: GeneralInstance): void {
    const round = currentRound(state)
    if (general.qingdingRound === round) return
    general.qingdingRound = round
    general.qingdingItems = []
}

/**
 * 倾鼎的判定：返回本次数值倍数（0 = 取消，1 = 原样，2 = 多执行一次）。
 * 记录口径见文件头：取消的那一项不算“已执行”。
 */
function qingdingResolve(state: GameState, general: GeneralInstance, kind: QingdingKind): number {
    qingdingSyncRound(state, general)
    const items = general.qingdingItems ?? []
    if (general.qingdingDeleted) {
        addLog(state, `【${getGeneralName(general)}】【倾鼎】（本行已删除）${QINGDING_LABEL[kind]}多执行一次`)
        return 2
    }
    if (items.length >= 3) {
        general.qingdingDeleted = true
        addLog(state, `【${getGeneralName(general)}】【倾鼎】三项已齐，删除“另两项，取消之；所有项，删除本行”`)
        return 2
    }
    if (items.includes(kind)) return 1
    if (items.length === 0) {
        general.qingdingItems = [kind]
        return 1
    }
    if (items.length === 1) {
        general.qingdingItems = [...items, kind]
        if ((general.qingdingTurn ?? -1) === (state.turnSerial ?? 0)) return 1
        general.qingdingTurn = state.turnSerial ?? 0
        addLog(state, `【${getGeneralName(general)}】【倾鼎】本轮已执行1项：${QINGDING_LABEL[kind]}多执行一次`)
        return 2
    }
    // 已执行两项
    if ((general.qingdingTurn ?? -1) === (state.turnSerial ?? 0)) {
        general.qingdingItems = [...items, kind]
        addLog(state, `【${getGeneralName(general)}】【倾鼎】三项已齐（本回合已用过“多执行一次”）`)
        return 1
    }
    general.qingdingTurn = state.turnSerial ?? 0
    addLog(state, `【${getGeneralName(general)}】【倾鼎】本轮已执行另两项：${QINGDING_LABEL[kind]}取消之`)
    return 0
}

/** 倾鼎：摸牌 */
registerDrawAmountHook((state, general, count) => {
    if (count <= 0 || !hasSkill(general, QINGDING)) return count
    const times = qingdingResolve(state, general, 'draw')
    return times === 0 ? 0 : count * times
})

/** 倾鼎：回复体力 */
registerHealPreHook((state, target, amount) => {
    if (amount <= 0 || !hasSkill(target, QINGDING)) return amount
    const times = qingdingResolve(state, target, 'heal')
    return times === 0 ? 0 : amount * times
})

/** 倾鼎：造成伤害 */
registerDamageHook((state, attacker, target, amount) => {

    if (amount <= 0 || !attacker || !hasSkill(attacker, QINGDING)) return amount
    const times = qingdingResolve(state, attacker, 'damage')
    return times === 0 ? 0 : amount * times
})

/** 倾鼎没有主动询问；技能表里登记为锁定技，不需要注册处理器 */


