import { enterDiscardPile } from './card-loss-hooks'
/**
 * 技能实现：星甘宁 · 锦帆 / 射却。
 *
 * 锦帆：
 *   ①弃牌阶段开始时，可将任意张手牌置于武将牌上，称为“铃”（每种花色至多各一张）。
 *   ②“铃”可以当手牌使用或打出。
 *   ③当“铃”离开武将牌上时，从牌堆中获得一张同花色的牌。
 *
 * 实现口径：引擎里“铃”仍然留在 hand，只是用 general.lingCards 记下归属——
 *   这样②（当手牌使用/打出）与全部既有取牌路径天然一致，不用改写 200 多处 hand 查找；
 *   ①的置牌在弃牌阶段开始时由玩家确认选牌（询问在 turn-discard-phase 里）；`maybeJinfanPlace` 仅旧入口；
 *   ③靠 syncJinfanLing 在每次用牌/响应/回合开始处比对 hand，发现“铃”已不在手里即按同花色补一张。
 *
 * 射却：其他角色的准备阶段，若其装备区里有牌，星甘宁可对其使用一张【杀】（此【杀】无视防具）。
 *   需要手里真的有一张【杀】，用掉后以虚拟【杀】结算（带 ignoreArmor），避免另开一条用牌链路。
 */
import { Card, CardSuit, GameState, GeneralInstance, ResponseType } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { cardFullName, isSlashCard } from '../card-utils'
import { getGeneralName } from '../generals'
import { pendingCtx, skillPendingCtx } from '../pending-context'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { cardKeepValue, equipCardsOf, hasSkill, indexOfGeneral } from './base'

const SUIT_ORDER: CardSuit[] = [CardSuit.SPADE, CardSuit.HEART, CardSuit.CLUB, CardSuit.DIAMOND]

// ═════════════════════════════════════════════════════════════
// 锦帆
// ═════════════════════════════════════════════════════════════

/** 是否是某人的“铃” */
function isLing(general: GeneralInstance, card: Card): boolean {
    return (general.lingCards ?? []).some(c => c.id === card.id)
}

/**
 * 锦帆①：弃牌阶段开始时置“铃”。
 * 每种花色至多一张；已在武将牌上的花色不再重复置。选牌由玩家确认，询问在 turn-discard-phase 里。
 */
export function jinfanCandidateCards(general: GeneralInstance): Card[] {
    if (!general.alive || !hasSkill(general, 'xingganning_jinfan')) return []
    if (general.hand.length === 0) return []
    const taken = new Set((general.lingCards ?? []).map(c => c.suit))
    return general.hand.filter(c => !taken.has(c.suit) && !isLing(general, c))
}

export function placeJinfanCards(state: GameState, general: GeneralInstance, cards: Card[]): void {
    const legal = cards.filter(c => general.hand.some(h => h.id === c.id) && !isLing(general, c))
    const suits = new Set<CardSuit>()
    const picked: Card[] = []
    for (const c of legal) {
        if (suits.has(c.suit)) continue
        suits.add(c.suit)
        picked.push(c)
    }
    if (picked.length === 0) return
    general.lingCards = [...(general.lingCards ?? []), ...picked]
    addLog(state, `【${getGeneralName(general)}】【锦帆】将${picked.map(cardFullName).join('、')}置于武将牌上，称为“铃”`)
}

/** 引擎代选的旧入口：仅供不经过弃牌流程的调用方使用 */
export function maybeJinfanPlace(state: GameState, general: GeneralInstance): void {
    const cands = jinfanCandidateCards(general)
    if (cands.length === 0) return
    const picked: Card[] = []
    const suits = new Set<CardSuit>()
    for (const suit of SUIT_ORDER) {
        const ofSuit = cands.filter(c => c.suit === suit)
        if (ofSuit.length === 0) continue
        const best = [...ofSuit].sort((a, b) => cardKeepValue(a) - cardKeepValue(b))[0]
        if (suits.has(best.suit)) continue
        suits.add(best.suit)
        picked.push(best)
    }
    placeJinfanCards(state, general, picked)
}

/**
 * 锦帆③：比对 hand，发现“铃”已离开 → 从牌堆获得一张同花色的牌。
 * 由用牌、响应、回合开始的入口调用（引擎没有统一的“离开手牌”事件，只在关键节点对齐）。
 */
export function syncJinfanLing(state: GameState): void {
    for (const g of state.generals) {
        const ling = g.lingCards
        if (!ling || ling.length === 0) continue
        const kept: Card[] = []
        const left: Card[] = []
        for (const c of ling) {
            if (g.alive && g.hand.some(h => h.id === c.id)) kept.push(c)
            else left.push(c)
        }
        if (left.length === 0) continue
        g.lingCards = kept
        for (const c of left) {
            const idx = state.deck.findIndex(d => d.suit === c.suit)
            const label = `【${getGeneralName(g)}】【锦帆】“铃”${cardFullName(c)}离开武将牌`
            if (idx < 0) {
                addLog(state, `${label}，牌堆里没有同花色的牌`)
                continue
            }
            const got = state.deck.splice(idx, 1)[0]
            g.hand.push(got)
            addLog(state, `${label}，从牌堆获得${cardFullName(got)}`)
        }
    }
}

// ═════════════════════════════════════════════════════════════
// 射却
// ═════════════════════════════════════════════════════════════

/** 射却：其他角色的准备阶段，若其装备区里有牌 → 询问星甘宁 */
export function maybeXingganningSheque(state: GameState, active: GeneralInstance): void {
    if (!active.alive) return
    if (equipCardsOf(active).length === 0) return
    const activeIdx = indexOfGeneral(state, active)
    for (const owner of state.generals) {
        if (!owner.alive || owner === active) continue
        if (!hasSkill(owner, 'xingganning_sheque')) continue
        if ((owner.shequeVictims ?? []).includes(activeIdx)) continue
        if (!owner.hand.some(c => isSlashCard(c))) continue
        if (state.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'xingganning_sheque'
            && pendingCtx(p).xingganning_sheque_victimIndex === activeIdx)) continue
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: indexOfGeneral(state, owner),
            context: {
                skillId: 'xingganning_sheque',
                skillName: '射却',
                description: `对【${getGeneralName(active)}】使用一张【杀】（此【杀】无视防具）`,
                options: [
                    { action: 'confirm', label: '发动' },
                    { action: 'decline', label: '不发动' },
                ],
                xingganning_sheque_victimIndex: activeIdx,
            },
        })
        addLog(state, `【${getGeneralName(owner)}】可对【${getGeneralName(active)}】发动【射却】`)
        return
    }
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'xingganning_sheque', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, 'xingganning_sheque')
    state.pendingResponseQueue.shift()
    const victimIdx = ctx.xingganning_sheque_victimIndex ?? -1
    const victim = state.generals[victimIdx]
    general.shequeVictims = [...(general.shequeVictims ?? []), victimIdx]
    if (String(data.action ?? '') !== 'confirm') return
    if (!victim?.alive) return
    const slash = general.hand.find(c => isSlashCard(c))
    if (!slash) return
    const i = general.hand.findIndex(c => c.id === slash.id)
    if (i >= 0) general.hand.splice(i, 1)
    if (isLing(general, slash)) {
        // 用掉的若是“铃”，交由 syncJinfanLing 补同花色牌
        general.lingCards = (general.lingCards ?? []).filter(c => c.id !== slash.id)
    }
    enterDiscardPile(state, slash)
    addLog(state, `【${getGeneralName(general)}】【射却】使用${cardFullName(slash)}（无视防具）`)
    xingganningDeps.useVirtualSlash(state, general, victimIdx, {
        ignoreArmor: true,
        // 原文点名「对其使用」：无距离限制 + 不计入次数限制
        noRange: true,
        noLimit: true,
        label: '（射却）',
    })
    syncJinfanLing(state)
}) as ResponseHandler)

/** 用牌入口由 index.ts 注入（直接 import 会绕进 responses 的循环依赖） */
let xingganningDeps: {
    useVirtualSlash: (state: GameState, source: GeneralInstance, targetIndex: number,
        opts?: { noRange?: boolean; ignoreArmor?: boolean; noLimit?: boolean; label?: string }) => unknown
} = { useVirtualSlash: () => undefined }

export function initXingganningSkills(deps: typeof xingganningDeps): void {
    xingganningDeps = deps
}
