/**
 * 技能实现：徐盛 · 疑城 / 破军。
 *
 * 疑城：己方角色成为敌方角色【杀】的目标后，徐盛可令其摸一张牌，然后弃置一张手牌；
 *   若弃置的是装备牌，改为装备之。
 *
 * 破军：徐盛使用【杀】指定目标后，可将该角色至多 X 张牌（X 为其体力值）置于其武将牌上，
 *   当前回合结束时其收回这些牌。
 *
 * 取牌一律由引擎代选（装备优先，其次手牌按价值从低到高），不额外弹选牌框：
 * 这两处都发生在【杀】的目标结算之前，逐张询问会让流程变得难以中断。
 */
import { Card, CardCategory, GameState, GeneralInstance, ResponseType } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { cardFullName, isSlashCard } from '../card-utils'
import { getGeneralName } from '../generals'
import { pendingCtx } from '../pending-context'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { cardKeepValue, equipCardsOf, hasSkill, indexOfGeneral, pushReplacedEquip } from './base'
import { drawCards } from '../deck'

// ═════════════════════════════════════════════════════════════
// 疑城
// ═════════════════════════════════════════════════════════════

/** 【杀】指定目标后由 index.ts 调用：己方角色被敌方【杀】指定 → 询问徐盛 */
export function maybeXushengYicheng(
    state: GameState,
    user: GeneralInstance,
    target: GeneralInstance,
    card: Card,
): void {
    if (!isSlashCard(card)) return
    if (!target.alive || user === target) return
    if (target.faction === user.faction) return
    const owner = state.generals.find(g => g.alive && g !== user
        && g.faction === target.faction && hasSkill(g, 'xusheng_yicheng'))
    if (!owner) return
    const selfIdx = indexOfGeneral(state, owner)
    if (state.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'xusheng_yicheng'
        && pendingCtx(p).xusheng_yicheng_targetIndex === indexOfGeneral(state, target))) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: selfIdx,
        context: {
            skillId: 'xusheng_yicheng',
            skillName: '疑城',
            description: `令【${getGeneralName(target)}】摸一张牌，然后弃置一张手牌（装备牌则改为装备之）`,
            options: [
                { action: 'confirm', label: '发动' },
                { action: 'decline', label: '不发动' },
            ],
            xusheng_yicheng_targetIndex: indexOfGeneral(state, target),
        },
    })
    addLog(state, `【${getGeneralName(owner)}】可发动【疑城】`)
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'xusheng_yicheng', ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    if (data.action !== 'confirm') return
    const target = state.generals[(ctx.xusheng_yicheng_targetIndex as number) ?? -1]
    if (!target?.alive) return
    const drawn = drawCards(state, 1)
    target.hand.push(...drawn)
    addLog(state, `【${getGeneralName(general)}】【疑城】令【${getGeneralName(target)}】摸${drawn.length}张牌`)
    if (target.hand.length === 0) return
    // 弃置一张手牌：装备牌优先（弃掉等于直接装备）
    const equipInHand = target.hand.filter(c => c.category === CardCategory.EQUIPMENT && c.equipSlot)
    const pick = equipInHand[0] ?? [...target.hand].sort((a, b) => cardKeepValue(a) - cardKeepValue(b))[0]
    if (!pick) return
    const i = target.hand.findIndex(c => c.id === pick.id)
    if (i >= 0) target.hand.splice(i, 1)
    if (pick.category === CardCategory.EQUIPMENT && pick.equipSlot) {
        const old = target.equip[pick.equipSlot]
        if (old) pushReplacedEquip(state, old)
        target.equip[pick.equipSlot] = pick
        addLog(state, `【${getGeneralName(target)}】【疑城】弃置的${cardFullName(pick)}是装备牌，改为装备之`)
        return
    }
    state.discard.push(pick)
    addLog(state, `【${getGeneralName(target)}】【疑城】弃置${cardFullName(pick)}`)
}) as ResponseHandler)

// ═════════════════════════════════════════════════════════════
// 破军
// ═════════════════════════════════════════════════════════════

/** 徐盛使用【杀】指定目标后：可将其至多 X 张牌置于武将牌上 */
export function maybeXushengPojun(
    state: GameState,
    user: GeneralInstance,
    target: GeneralInstance,
    card: Card,
): void {
    if (!isSlashCard(card) || !hasSkill(user, 'xusheng_pojun')) return
    if (!target.alive || user === target) return
    const limit = Math.max(0, target.hp)
    if (limit === 0) return
    const pool = [...equipCardsOf(target), ...target.hand]
    if (pool.length === 0) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, user),
        context: {
            skillId: 'xusheng_pojun',
            skillName: '破军',
            description: `置【${getGeneralName(target)}】至多${limit}张牌于其武将牌上，本回合结束时归还`,
            options: [
                { action: 'confirm', label: `置其至多${limit}张牌于武将牌上` },
                { action: 'decline', label: '不发动' },
            ],
            xusheng_pojun_targetIndex: indexOfGeneral(state, target),
            xusheng_pojun_limit: limit,
        },
    })
    addLog(state, `【${getGeneralName(user)}】可发动【破军】`)
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'xusheng_pojun', ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    if (data.action !== 'confirm') return
    const target = state.generals[(ctx.xusheng_pojun_targetIndex as number) ?? -1]
    const limit = (ctx.xusheng_pojun_limit as number) ?? 0
    if (!target?.alive || limit <= 0) return
    // 装备优先，其次手牌里价值最低的
    const equips = equipCardsOf(target)
    const hands = [...target.hand].sort((a, b) => cardKeepValue(a) - cardKeepValue(b))
    const picked: Card[] = [...equips, ...hands].slice(0, limit)
    if (picked.length === 0) return
    for (const c of picked) {
        if (c.equipSlot && target.equip[c.equipSlot]?.id === c.id) {
            target.equip[c.equipSlot] = undefined
            continue
        }
        const i = target.hand.findIndex(x => x.id === c.id)
        if (i >= 0) target.hand.splice(i, 1)
    }
    target.pojunCards = [...(target.pojunCards ?? []), ...picked]
    target.pojunTurn = state.turnSerial
    addLog(state, `【${getGeneralName(general)}】【破军】将【${getGeneralName(target)}】的${picked.map(cardFullName).join('、')}置于其武将牌上`)
}) as ResponseHandler)

/** 回合结束：把武将牌上的“破军”牌还给本人 */
export function returnPojunCards(state: GameState): void {
    for (const g of state.generals) {
        const cards = g.pojunCards
        if (!cards || cards.length === 0) continue
        if (g.pojunTurn !== state.turnSerial) continue
        g.pojunCards = []
        g.pojunTurn = undefined
        if (!g.alive) {
            state.discard.push(...cards)
            continue
        }
        g.hand.push(...cards)
        addLog(state, `【${getGeneralName(g)}】【破军】回合结束，收回武将牌上的${cards.map(cardFullName).join('、')}`)
    }
}
