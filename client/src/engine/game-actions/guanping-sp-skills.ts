/**
 * SP关平（4 体力 / 蜀）：义继 + 龙吟。
 *
 * 义继：你可以将一张红色牌当【杀】使用或打出。
 *   - 使用侧复用 `handleWushengAttack` 的完整杀逻辑；打出侧靠 `registerSlashConversion`，
 *     让 `isCardUsableAsAttack` 在决斗 / 南蛮 / 借刀杀人等响应里认它。
 *
 * 龙吟：当一名角色使用或打出【杀】时，你可以弃置一张牌令此【杀】不计入次数限制。
 *        若此【杀】为红色，你于回合结束时摸一张牌；若你弃置的牌与此【杀】颜色相同，其于回合结束时摸一张牌。
 *   - 「不计入次数」沿用界关平那招：结算后把 `attackUsedThisTurn` 减 1（该字段只记当前回合角色的杀）。
 *   - 两笔摸牌都是回合结束时才到手，记在 `longyinSpEndDraws`，由 `maybeGuanpingSpLongyinEnd`
 *     在本次回合的结束阶段结算。
 */
import { BasicCardName, CardSuit, ResponseType, type Card, type GameState, type GeneralInstance, type IntentRespond, type PendingResponse } from 'sgsoffline-shared'
import { cardFullName } from '../card-utils'
import { addLog, isSlashLikeCard } from '../game-state'
import { getGeneralName } from '../generals'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { registerSlashConversion } from './legal-gates'
import { drawForGeneral, removeCardFromHandOrEquip } from './damage'
import { hasSkill } from './base'
import { pushPickOwnCardAsk, takePickedCardIds } from './pick-card-ask'

export const YIJI = 'guanping_sp_yiji'
export const SP_LONGYIN = 'guanping_sp_longyin'
const SP_LONGYIN_DISCARD = 'guanping_sp_longyin_discard'

const isRedCard = (c: Card) => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND

// ── 义继：红色牌当【杀】使用或打出 ──
registerSlashConversion({
    matches: (general, card) => hasSkill(general, YIJI)
        && isRedCard(card)
        && card.name !== BasicCardName.ATTACK,
    convert: (card) => ({ ...card, name: BasicCardName.ATTACK, nature: 'normal' } as Card),
})

// ── 龙吟：使用 / 打出【杀】时的询问 ──
/** 使用 / 打出一张【杀】后，遍历持有龙吟的角色各问一次（打出侧由响应流程调用） */
export function maybeAskGuanpingSpLongyinOnPlay(
    state: GameState,
    user: GeneralInstance,
    card: Card,
): void {
    if (!isSlashLikeCard(card)) return
    const userIdx = state.generals.indexOf(user)
    for (const gp of state.generals) {
        if (gp.alive && hasSkill(gp, SP_LONGYIN)) askGuanpingSpLongyin(state, gp, card, userIdx)
    }
}

/** 推一条龙吟询问；slash 是那张【杀】，slashUserIndex 是使用/打出它的人 */
export function askGuanpingSpLongyin(
    state: GameState,
    gp: GeneralInstance,
    slash: Card,
    slashUserIndex: number,
): void {
    if (!gp.alive) return
    if (gp.hand.length === 0 && !Object.values(gp.equip).some(Boolean)) return
    const red = isRedCard(slash)
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(gp),
        context: {
            skillId: SP_LONGYIN,
            skillName: '龙吟',
            description: '弃置一张牌，令此【杀】不计入次数限制'
                + '（红色【杀】：你于回合结束时摸一张牌；弃置同色牌：使用者于回合结束时摸一张牌）',
            guanping_sp_longyin_red: red,
            guanping_sp_longyin_color: red ? 'red' : 'black',
            guanping_sp_longyin_userIndex: slashUserIndex,
        },
    })
    addLog(state, `【${getGeneralName(gp)}】可发动【龙吟】`)
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, SP_LONGYIN, ((
    state: GameState,
    general: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
) => {
    const ctx = (pending.context ?? {}) as Record<string, any>
    state.pendingResponseQueue.shift()
    if (data.action !== 'confirm') return
    pushPickOwnCardAsk(state, general, {
        skillId: SP_LONGYIN_DISCARD,
        skillName: '龙吟',
        description: '【龙吟】：选择一张牌弃置',
        extraContext: {
            guanping_sp_longyin_red: !!ctx.guanping_sp_longyin_red,
            guanping_sp_longyin_color: ctx.guanping_sp_longyin_color,
            guanping_sp_longyin_userIndex: ctx.guanping_sp_longyin_userIndex,
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, SP_LONGYIN_DISCARD, ((
    state: GameState,
    general: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
) => {
    const picked = takePickedCardIds(general, pending, data)
    if ('error' in picked) return picked
    const ctx = (pending.context ?? {}) as Record<string, any>
    state.pendingResponseQueue.shift()
    const removed = removeCardFromHandOrEquip(state, general, picked.ids[0])
    if ('error' in removed) return removed
    // 不计入次数：打出本来就不计，减到 0 为止
    state.attackUsedThisTurn = Math.max(0, state.attackUsedThisTurn - 1)
    addLog(state, `【${getGeneralName(general)}】【龙吟】弃置${cardFullName(removed)}，此【杀】不计入次数`)

    const red = !!ctx.guanping_sp_longyin_red
    const slashColor = String(ctx.guanping_sp_longyin_color ?? '')
    const userIndex = Number(ctx.guanping_sp_longyin_userIndex ?? -1)
    const user = state.generals[userIndex]
    // 红色【杀】：关平摸一张（回合结束时结算）
    if (red) queueLongyinEndDraw(state, general, 1)
    // 弃置同色牌：使用者摸一张（回合结束时结算）
    if (slashColor && (isRedCard(removed) ? 'red' : 'black') === slashColor) {
        queueLongyinEndDraw(state, user?.alive ? user : general, 1)
    }
}) as ResponseHandler)

/** 记一笔「回合结束时摸牌」的欠账 */
function queueLongyinEndDraw(state: GameState, who: GeneralInstance, count: number): void {
    const idx = state.generals.indexOf(who)
    if (idx < 0 || count <= 0) return
    const list = state.longyinSpEndDraws ?? []
    const found = list.find((e) => e.index === idx)
    if (found) found.count += count
    else list.push({ index: idx, count })
    state.longyinSpEndDraws = list
}

/** 结束阶段结算龙吟的欠账，并清空 */
export function maybeGuanpingSpLongyinEnd(state: GameState): void {
    const list = state.longyinSpEndDraws ?? []
    if (list.length === 0) return
    state.longyinSpEndDraws = []
    for (const e of list) {
        const g = state.generals[e.index]
        if (!g?.alive || e.count <= 0) continue
        const drawn = drawForGeneral(state, g, e.count)
        g.hand.push(...drawn)
        addLog(state, `【${getGeneralName(g)}】【龙吟】回合结束，摸${drawn.length}张牌`)
    }
}
