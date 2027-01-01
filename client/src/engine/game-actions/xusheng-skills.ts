import { enterDiscardPile } from './card-loss-hooks'
/**
 * 技能实现：徐盛 · 破军（改版，疑城已删）。
 *
 * 破军：出牌阶段限一次，将一名角色的至多 X 张牌置于**你的**武将牌上，称为「军」（X 为其体力值）；
 *   此回合结束时，你交给该角色 X 张「军」，获得剩余的「军」。
 *
 * 与旧版的区别：旧版挂在【杀】指定目标后、牌放**目标**武将牌上并由目标收回；
 * 新版是出牌阶段的主动技（不依赖【杀】），牌放**徐盛自己**的武将牌上，回合结束按 X 拆分归还。
 *
 * 取哪几张由徐盛自己挑（`SKILL_PICK_CARD`，候选为该角色的手牌与装备牌，至多 X 张）：
 * 装备与手牌都在候选里，选几张也由玩家决定，不再由引擎按价值代选。
 */
import {
    Card,
    GameState,
    GeneralInstance,
    ResponseType,
    TurnPhase,
} from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { cardFullName } from '../card-utils'
import { getGeneralName } from '../generals'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler, type SkillHandler } from '../skill-registry'
import { skillPendingCtx } from '../pending-context'
import { askChooseTarget } from './damage'
import { currentPhaseKey, equipCardsOf, hasSkill, indexOfGeneral } from './base'
import { askPickCard, takeCardFromArea } from './skill-primitives'
import { resolvePoisonTurnEnd } from './poison-skills'
import { advanceAfterTurn } from '../turn-advance'

export const POJUN = 'xusheng_pojun'

const areaCount = (g: GeneralInstance): number => equipCardsOf(g).length + g.hand.length

/** 出牌阶段限一次：选一名区域里有牌的其他角色 */
const runPojun: SkillHandler = (state, general) => {
    if (!hasSkill(general, POJUN)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) {
        return { error: '只能在你的出牌阶段发动' }
    }
    const key = currentPhaseKey(state)
    if (general.pojunPhaseKey === key) return { error: '本阶段已发动过【破军】' }
    const selfIdx = indexOfGeneral(state, general)
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== selfIdx && areaCount(g) > 0)
        .map(({ i }) => i)
    if (candidates.length === 0) return { error: '没有区域里有牌的角色' }
    general.pojunPhaseKey = key
    addLog(state, `【${getGeneralName(general)}】发动【破军】`)
    askChooseTarget(state, general, 'xusheng_pojun_target', '破军',
        '将一名角色的至多X张牌置于你的武将牌上，称为“军”（X为其体力值）；此回合结束时你交给其X张“军”，获得剩余的“军”',
        candidates)
    return
}

registerSkillHandler(POJUN, runPojun)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'xusheng_pojun_target', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, POJUN)
    const idx = data.targetIndex as number | undefined
    const candidates = ctx.candidateIndices ?? []
    if (idx === undefined || !candidates.includes(idx)) return { error: '请选择一名角色' }
    const target = state.generals[idx]
    if (!target?.alive) return { error: '目标无效' }
    const limit = Math.max(0, target.hp)
    if (limit <= 0) return { error: '该角色体力值为 0，至多可置 0 张' }
    const pool: Card[] = [...equipCardsOf(target), ...target.hand]
    if (pool.length === 0) return { error: '该角色区域里没有牌' }
    state.pendingResponseQueue.shift()
    general.pojunTurn = state.turnSerial
    general.pojunGiveIndex = idx
    general.pojunGiveCount = limit
    askPickCard(state, general, 'xusheng_pojun_pick', '破军',
        `选择至多${Math.min(limit, pool.length)}张【${getGeneralName(target)}】的牌置于你的武将牌上（称为“军”）`,
        {
            count: Math.min(limit, pool.length),
            mode: 'pojun',
            candidateCardIds: pool.map(c => c.id),
            extra: { allowEquip: true, minCount: 1, mandatory: true, xusheng_pojun_targetIndex: idx, xusheng_pojun_limit: limit },
        })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'xusheng_pojun_pick', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, POJUN)
    const idx = ctx.xusheng_pojun_targetIndex ?? -1
    const target = state.generals[idx]
    const limit = Math.max(0, ctx.xusheng_pojun_limit ?? 0)
    if (!target?.alive) {
        state.pendingResponseQueue.shift()
        return
    }
    const raw = (data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : [])
    const ids = [...new Set(raw)]
    if (ids.length === 0) return { error: '至少选择一张牌' }
    if (ids.length > limit) return { error: `最多选择 ${limit} 张牌` }
    const picked: Card[] = []
    for (const id of ids) {
        const inEquip = equipCardsOf(target).find(c => c.id === id)
        if (inEquip) {
            const got = takeCardFromArea(state, target, id, false)
            if (got) picked.push(got)
            continue
        }
        const at = target.hand.findIndex(c => c.id === id)
        if (at < 0) return { error: '选择的牌不在目标区域内' }
        picked.push(target.hand.splice(at, 1)[0])
    }
    if (picked.length === 0) return { error: '选择的牌不在目标区域内' }
    state.pendingResponseQueue.shift()
    general.pojunCards = [...(general.pojunCards ?? []), ...picked]
    addLog(state, `【${getGeneralName(general)}】【破军】将【${getGeneralName(target)}】的${picked.map(cardFullName).join('、')}置于自己的武将牌上（军）`)
}) as ResponseHandler)

function settlePojunReturn(
    state: GameState,
    g: GeneralInstance,
    giveBack: Card[],
    rest: Card[],
    targetIdx: number,
): void {
    const target = state.generals[targetIdx]
    if (giveBack.length > 0) {
        if (target?.alive) {
            target.hand.push(...giveBack)
            addLog(state, `【${getGeneralName(g)}】【破军】交给【${getGeneralName(target)}】${giveBack.map(cardFullName).join('、')}`)
        } else {
            enterDiscardPile(state, ...giveBack)
        }
    }
    if (rest.length > 0) {
        if (g.alive) {
            g.hand.push(...rest)
            addLog(state, `【${getGeneralName(g)}】【破军】获得剩余的${rest.map(cardFullName).join('、')}`)
        } else {
            enterDiscardPile(state, ...rest)
        }
    }
    g.pojunCards = []
    g.pojunTurn = undefined
    g.pojunGiveIndex = undefined
    g.pojunGiveCount = undefined
    g.pojunReturnPending = false
}

registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'xusheng_pojun_return', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, POJUN)
    const targetIdx = Number(ctx.xusheng_pojun_return_targetIndex ?? -1)
    const cards = general.pojunCards ?? []
    const giveCount = Math.min(general.pojunGiveCount ?? 0, cards.length)
    const raw = (data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : [])
    const ids = [...new Set(raw)]
    if (ids.length !== giveCount) return { error: `请选择交还 ${giveCount} 张“军”` }
    if (ids.some(id => !cards.some(c => c.id === id))) return { error: '选择的牌不在“军”中' }
    state.pendingResponseQueue.shift()
    const giveBack = ids.map(id => cards.find(c => c.id === id)).filter((c): c is Card => !!c)
    const rest = cards.filter(c => !ids.includes(c.id))
    settlePojunReturn(state, general, giveBack, rest, targetIdx)
    if (returnPojunCards(state)) return
    if (resolvePoisonTurnEnd(state)) return
    advanceAfterTurn(state)
}) as ResponseHandler)

/**
 * 回合结束：把「军」按 X 拆分 —— 交给目标 X 张，剩余的归徐盛。
 * 有可选牌且需要玩家决定哪 X 张交回时，挂起 SKILL_PICK_CARD 由徐盛本人/AI 选牌。
 * 返回 true 表示已挂起询问，调用方不要继续推进回合。
 * 由 turn-finish 在回合收尾统一调用。
 */
export function returnPojunCards(state: GameState): boolean {
    for (const g of state.generals) {
        const cards = g.pojunCards
        if (!cards || cards.length === 0) continue
        if (g.pojunTurn !== state.turnSerial) continue
        if (g.pojunReturnPending) continue
        const giveCount = Math.min(g.pojunGiveCount ?? 0, cards.length)
        const targetIdx = g.pojunGiveIndex ?? -1
        const target = state.generals[targetIdx]
        // 需要玩家选择“哪 X 张交回”时走选牌窗口；全给、全留或目标已阵亡时直接结算
        if (target?.alive && giveCount > 0 && giveCount < cards.length) {
            g.pojunReturnPending = true
            askPickCard(state, g, 'xusheng_pojun_return', '破军',
                `选择交给【${getGeneralName(target)}】的${giveCount}张“军”（其余归你）`, {
                    count: giveCount,
                    minCount: giveCount,
                    mode: 'return',
                    candidateCardIds: cards.map(c => c.id),
                    extra: { xusheng_pojun_return_targetIndex: targetIdx },
                    immediate: true,
                })
            return true
        }
        const giveBack = giveCount >= cards.length ? [...cards] : cards.slice(0, giveCount)
        const rest = giveCount >= cards.length ? [] : cards.slice(giveCount)
        settlePojunReturn(state, g, giveBack, rest, targetIdx)
    }
    return false
}