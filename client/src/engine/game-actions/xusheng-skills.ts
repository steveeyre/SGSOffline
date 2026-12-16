/**
 * 技能实现：徐盛 · 破军（2026-12-14 改版，疑城已删）。
 *
 * 破军：出牌阶段限一次，将一名角色的至多 X 张牌置于**你的**武将牌上，称为「军」（X 为其体力值）；
 *   此回合结束时，你交给该角色 X 张「军」，获得剩余的「军」。
 *
 * 与旧版的区别：旧版挂在【杀】指定目标后、牌放**目标**武将牌上并由目标收回；
 * 新版是出牌阶段的主动技（不依赖【杀】），牌放**徐盛自己**的武将牌上，回合结束按 X 拆分归还。
 *
 * 取牌仍由引擎代选（装备优先，其次手牌按价值从低到高）：与旧版一致，避免在目标选牌上多出一个询问层。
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
import { askChooseTarget } from './damage'
import { cardKeepValue, currentPhaseKey, equipCardsOf, hasSkill, indexOfGeneral } from './base'
import { expTakeAreaCard } from './skill-primitives'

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
    const ctx = pending.context as Record<string, any>
    const idx = data.targetIndex as number | undefined
    const candidates = (ctx.candidateIndices as number[]) ?? []
    if (idx === undefined || !candidates.includes(idx)) return { error: '请选择一名角色' }
    const target = state.generals[idx]
    if (!target?.alive) return { error: '目标无效' }
    const limit = Math.max(0, target.hp)
    if (limit <= 0) return { error: '该角色体力值为 0，至多可置 0 张' }
    const pool: Card[] = [
        ...equipCardsOf(target),
        ...[...target.hand].sort((a, b) => cardKeepValue(a) - cardKeepValue(b)),
    ]
    const picked = pool.slice(0, Math.min(limit, pool.length))
    if (picked.length === 0) return { error: '该角色区域里没有牌' }
    state.pendingResponseQueue.shift()
    const taken: Card[] = []
    for (const c of picked) {
        // 装备区的牌走统一原语：清空装备槽并照常触发【枭姬】这类「失去装备区里的牌」的效果。
        // 手牌直接摘走、**不进弃牌堆**（这些牌是「置于武将牌上」，不是弃置）。
        if (c.equipSlot && target.equip[c.equipSlot]?.id === c.id) {
            const got = expTakeAreaCard(state, target, c.id, false)
            if (got) taken.push(got)
            continue
        }
        const i = target.hand.findIndex(x => x.id === c.id)
        if (i >= 0) taken.push(target.hand.splice(i, 1)[0])
    }
    if (taken.length === 0) return { error: '该角色区域里没有牌' }
    general.pojunCards = [...(general.pojunCards ?? []), ...taken]
    general.pojunTurn = state.turnSerial
    general.pojunGiveIndex = idx
    general.pojunGiveCount = limit
    addLog(state, `【${getGeneralName(general)}】【破军】将【${getGeneralName(target)}】的${taken.map(cardFullName).join('、')}置于自己的武将牌上（军）`)
}) as ResponseHandler)

/**
 * 回合结束：把「军」按 X 拆分 —— 交给目标 X 张，剩余的归徐盛。
 * 由 turn-finish 在回合收尾统一调用。
 */
export function returnPojunCards(state: GameState): void {
    for (const g of state.generals) {
        const cards = g.pojunCards
        if (!cards || cards.length === 0) continue
        if (g.pojunTurn !== state.turnSerial) continue
        const giveCount = Math.min(g.pojunGiveCount ?? 0, cards.length)
        const targetIdx = g.pojunGiveIndex ?? -1
        const giveBack = cards.slice(0, giveCount)
        const rest = cards.slice(giveCount)
        g.pojunCards = []
        g.pojunTurn = undefined
        g.pojunGiveIndex = undefined
        g.pojunGiveCount = undefined
        const target = state.generals[targetIdx]
        if (giveBack.length > 0) {
            if (target?.alive) {
                target.hand.push(...giveBack)
                addLog(state, `【${getGeneralName(g)}】【破军】交给【${getGeneralName(target)}】${giveBack.map(cardFullName).join('、')}`)
            } else {
                state.discard.push(...giveBack)
            }
        }
        if (rest.length > 0) {
            if (g.alive) {
                g.hand.push(...rest)
                addLog(state, `【${getGeneralName(g)}】【破军】获得剩余的${rest.map(cardFullName).join('、')}`)
            } else {
                state.discard.push(...rest)
            }
        }
    }
}