/**
 * 界董卓 · 横征（酒色的转化在 card-play-tail 的 useCaseDongzhuoJiuse）。
 *
 * 横征：摸牌阶段，没有手牌或体力值为 1 时，可放弃摸牌，改为获得每名其他角色**区域内**的一张牌。
 * 「区域」按规则是手牌区 + 装备区 + 判定区，三处都算候选（取装备走 takeCardFromArea，
 * 会照常触发【枭姬】；判定区直接拿走）。取哪一张由**董卓自己**选，不交给目标。
 *
 * 逐人询问走 SKILL_AREA_PICK：一次问一名角色，选完自动接下一名，全部处理完才收尾摸牌阶段。
 * 残留的下标列表放在 context 里，跨响应不丢状态。
 *
 * 依赖方向：本文件不 import turn-phase-flow / index，摸牌阶段收尾由 index 注入，
 * 否则 `包 → turn-phase-flow → 包` 成环。
 */
import {
    Card,
    EquipSlot,
    GameState,
    GeneralInstance,
    ResponseType,
} from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { randomInt } from '../rng'
import { cardFullName } from '../card-utils'
import { pendingCtx, skillPendingCtx } from '../pending-context'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { hasSkill, indexOfGeneral } from './base'
import { takeCardFromArea } from './skill-primitives'

const HENGZHENG = 'dongzhuo_hengzheng'
const HENGZHENG_PICK = `${HENGZHENG}_pick`

export interface DongzhuoJieSkillDeps {
    /** 摸牌阶段收尾：进入出牌阶段，或按「跳过出牌」规则直接进弃牌阶段 */
    finishDrawPhaseTail: (state: GameState, general: GeneralInstance, skipAction: boolean) => void
}

let deps: DongzhuoJieSkillDeps = {
    finishDrawPhaseTail: () => {},
}

export function initDongzhuoJieSkills(d: DongzhuoJieSkillDeps): void {
    deps = d
}

const equipCardsOf = (g: GeneralInstance): Card[] =>
    Object.values(EquipSlot).map(slot => g.equip[slot]).filter((c): c is Card => !!c)

/** 该角色「区域」里还有牌可拿（手牌 / 装备区 / 判定区） */
function areaCardsOf(g: GeneralInstance): Card[] {
    return [...g.hand, ...equipCardsOf(g), ...g.judgeZone]
}

const hasAreaCards = (g: GeneralInstance): boolean => areaCardsOf(g).length > 0

// ─────────────────────────────────────────────────────────────
// 横征：摸牌阶段的替代
// ─────────────────────────────────────────────────────────────

/** 摸牌阶段询问是否发动；压入询问返回 true（由 turn-phase-flow 调用） */
export function askDongzhuoHengzheng(
    state: GameState,
    general: GeneralInstance,
    skipAction: boolean,
): boolean {
    if (!general.alive || !hasSkill(general, HENGZHENG)) return false
    // 文本条件：没有手牌，或体力值为 1
    if (general.hand.length > 0 && general.hp > 1) return false
    const pickable = hengzhengCandidates(state, general)
    if (pickable.length === 0) return false
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: HENGZHENG,
            skillName: '横征',
            description: `放弃摸牌，改为获得${pickable.length}名其他角色区域内的一张牌`,
            skipAction,
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【横征】`)
    return true
}

/** 可被横征取牌的其他角色下标（区域里还有牌） */
function hengzhengCandidates(state: GameState, general: GeneralInstance): number[] {
    const ownIdx = indexOfGeneral(state, general)
    return state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== ownIdx && hasAreaCards(g))
        .map(({ i }) => i)
}

/** 逐人询问：跳过已经空了的角色，全问完就收尾摸牌阶段 */
function askNextHengzhengPick(
    state: GameState,
    general: GeneralInstance,
    remaining: number[],
    skipAction: boolean,
): void {
    let queue = [...remaining]
    while (queue.length > 0) {
        const targetIdx = queue.shift()!
        const target = state.generals[targetIdx]
        if (!target?.alive || !hasAreaCards(target)) continue
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_AREA_PICK,
            targetGeneralIndex: indexOfGeneral(state, general),
            context: {
                skillId: HENGZHENG_PICK,
                skillName: '横征',
                description: `获得【${getGeneralName(target)}】区域内的一张牌`,
                dongzhuo_hengzheng_targetIndex: targetIdx,
                dongzhuo_hengzheng_remaining: queue,
                dongzhuo_hengzheng_skipAction: skipAction,
            },
        })
        return
    }
    deps.finishDrawPhaseTail(state, general, skipAction)
}

const confirmHengzheng: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const skipAction = ctx.skipAction === true
    state.pendingResponseQueue.shift()
    if (data.action === 'decline') {
        deps.finishDrawPhaseTail(state, general, skipAction)
        return
    }
    addLog(state, `【${getGeneralName(general)}】发动【横征】，放弃摸牌`)
    askNextHengzhengPick(state, general, hengzhengCandidates(state, general), skipAction)
}
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, HENGZHENG, confirmHengzheng)

const pickHengzheng: ResponseHandler = (state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, HENGZHENG)
    const targetIdx = ctx.dongzhuo_hengzheng_targetIndex
    const remaining = [...(ctx.dongzhuo_hengzheng_remaining ?? [])]
    const skipAction = ctx.dongzhuo_hengzheng_skipAction === true
    state.pendingResponseQueue.shift()
    const target = typeof targetIdx === 'number' ? state.generals[targetIdx] : undefined
    const rawId = data.cardId ?? (data.cardIds ?? [])[0]
    // 手牌是暗信息，界面只给「随机一张」这个选项
    const cardId = rawId === '__random_hand__'
        ? (target?.hand.length ? target.hand[randomInt(target.hand.length)].id : undefined)
        : rawId
    if (target && cardId) {
        const card = takeAreaCard(state, target, cardId)
        if (!card) return { error: '请选择其区域内的一张牌' }
        general.hand.push(card)
        addLog(state, `【${getGeneralName(general)}】【横征】获得【${getGeneralName(target)}】的${cardFullName(card)}`)
    }
    askNextHengzhengPick(state, general, remaining, skipAction)
}
registerSkillResponse(ResponseType.SKILL_AREA_PICK, HENGZHENG_PICK, pickHengzheng)

/** 从某角色「区域」拿走一张牌（手牌 → 装备区 → 判定区） */
function takeAreaCard(state: GameState, owner: GeneralInstance, cardId: string): Card | undefined {
    const inHand = owner.hand.findIndex(c => c.id === cardId)
    if (inHand >= 0) return owner.hand.splice(inHand, 1)[0]
    for (const slot of Object.values(EquipSlot)) {
        if (owner.equip[slot]?.id === cardId) return takeCardFromArea(state, owner, cardId, false)
    }
    const inJudge = owner.judgeZone.findIndex(c => c.id === cardId)
    if (inJudge >= 0) return owner.judgeZone.splice(inJudge, 1)[0]
    return undefined
}
