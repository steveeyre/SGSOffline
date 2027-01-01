/**
 * 杨仪：狷狭 / 定措。
 *
 * 狷狭——结束阶段，选择一名其他角色，视为依次使用至多三张「牌名各不相同、仅指定唯一目标」的
 *   普通锦囊牌；随后该角色的下一个结束阶段开始时，其可以视为对杨仪使用等量张【杀】。
 *   落地要点：
 *   ① 牌名池 = 决斗 / 过河拆桥 / 顺手牵羊 / 火攻（铁索至多两名、借刀杀人两名、延时锦囊不算普通锦囊）。
 *      是否出现在选项里由 `trickTargetIndices` 判合法：顺手牵羊要看距离 1、火攻要求目标有手牌、
 *      过河拆桥要求目标区域内还有牌——不合法就不给这个选项（「视为使用」也要满足目标条件）。
 *   ② 「依次」用 `xiaanQueue` 队列推进：每张虚拟锦囊结算完（询问队列清空）再推下一张，
 *      所以中途的【无懈】/【决斗】出杀询问不会被打断。续接点只有 `resumeStalledTurn` 的
 *      TURN_END 分支（continueYangyiQueues），与其它结束阶段询问同一套机制。
 *   ③ 欠账记在目标身上（`xiaanDebt` / `xiaanDebtOwnerIndex`），其下一个结束阶段开始时询问一次；
 *      「等量张【杀】」同样用队列逐张结算（`xiaanSlashLeft`），无距离限制（视为使用，口径已确认：
 *      债主与杨仪隔多远都能还，见 `_checks-generals-shared.ts` 的「欠账【杀】不受距离限制」）。
 *   ④ 目标中途死亡：剩余锦囊不再结算，欠账数按实际已用张数。
 *
 * 定措——每回合限一次，对其它角色造成伤害后，或受到来源不是自己的伤害后，摸两张牌；
 *   两张颜色不同则弃一张手牌。伤害后询问挂在 `afterDamageAliveAsk`（与刚烈同层）。
 */
import {
    CardSuit,
    GameState,
    GeneralInstance,
    ResponseType,
    TrickCardName,
} from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { cardFullName } from '../card-utils'
import { getGeneralName } from '../generals'
import { skillPendingCtx } from '../pending-context'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { askChooseTarget, drawForGeneral } from './damage'
import { askPickCard } from './skill-primitives'
import { discardCardsOf, hasSkill, indexOfGeneral } from './base'
import { registerDamageAftershock } from './damage-aftershock'
import { engineDeps, othersAlive } from './generals-shared'

export const XIAAN = 'yangyi_xiaan'
export const DINGCUO = 'yangyi_dingcuo'

/** 狷狭可选的「仅指定唯一目标」普通锦囊（顺序即选项顺序） */
const XIAAN_TRICKS: Array<{ name: TrickCardName; label: string }> = [
    { name: TrickCardName.DUEL, label: '决斗' },
    { name: TrickCardName.STEAL, label: '顺手牵羊' },
    { name: TrickCardName.DISMANTLE, label: '过河拆桥' },
    { name: TrickCardName.FIRE_ATTACK, label: '火攻' },
]

function trickLabel(name: TrickCardName): string {
    return XIAAN_TRICKS.find((t) => t.name === name)?.label ?? String(name)
}

/** 该目标还有哪些牌名可用（排除已选过的；不合法的不给选项） */
function xiaanTrickOptions(
    state: GameState,
    general: GeneralInstance,
    targetIndex: number,
): TrickCardName[] {
    const used = general.xiaanQueue ?? []
    return XIAAN_TRICKS
        .filter((t) => !used.includes(t.name))
        .filter((t) => engineDeps().trickTargetIndices(state, general, t.name).includes(targetIndex))
        .map((t) => t.name)
}

/** 结束阶段：狷狭的发动询问 */
export function maybeXiaanEnd(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, XIAAN)) return
    if ((general.xiaanQueue?.length ?? 0) > 0) return
    const cands = othersAlive(state, general)
        .map((g) => indexOfGeneral(state, g))
        .filter((i) => xiaanTrickOptions(state, general, i).length > 0)
    if (cands.length === 0) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: XIAAN,
            skillName: '狷狭',
            description: '选择一名其他角色，视为依次使用至多三张牌名各不相同的仅指定唯一目标的普通锦囊牌',
            options: [{ action: 'xiaan', label: '选择一名其他角色并开始视为使用普通锦囊' }, { action: 'decline', label: '不发动' }],
            yangyi_xiaan_cands: cands,
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【狷狭】`)
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, XIAAN, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, XIAAN)
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') !== 'xiaan') return
    const cands = ctx.yangyi_xiaan_cands ?? []
    if (cands.length === 0) return
    askChooseTarget(state, general, `${XIAAN}_target`, '狷狭', '选择一名其他角色', cands)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${XIAAN}_target`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, XIAAN)
    const cands = ctx.candidateIndices ?? []
    const idx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    if (idx === undefined || !cands.includes(idx)) return { error: '请选择一名合法的其他角色' }
    state.pendingResponseQueue.shift()
    if (!state.generals[idx]?.alive) return { error: '目标无效' }
    general.xiaanTargetIndex = idx
    general.xiaanQueue = []
    general.xiaanUsedCount = 0
    askXiaanPick(state, general)
}) as ResponseHandler)

/** 逐张选牌名；选满三张或没得选就进入结算 */
function askXiaanPick(state: GameState, general: GeneralInstance): void {
    const idx = general.xiaanTargetIndex
    const target = idx === undefined ? undefined : state.generals[idx]
    const picked = general.xiaanQueue ?? []
    const opts = idx === undefined ? [] : xiaanTrickOptions(state, general, idx)
    if (!target?.alive || picked.length >= 3 || opts.length === 0) {
        runXiaanQueue(state, general)
        return
    }
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: `${XIAAN}_pick`,
            skillName: '狷狭',
            description: `对【${getGeneralName(target)}】视为使用第${picked.length + 1}张锦囊`
                + (picked.length > 0 ? `（已选：${picked.map((n) => trickLabel(n as TrickCardName)).join('、')}）` : ''),
            options: [
                ...opts.map((name) => ({ action: `trick:${name}`, label: `视为使用【${trickLabel(name)}】` })),
                { action: 'finish', label: '不再使用锦囊，开始结算' },
            ],
        },
    })
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, `${XIAAN}_pick`, ((state, general, pending, data) => {
    const action = String(data.action ?? '')
    state.pendingResponseQueue.shift()
    if (action === 'finish') {
        runXiaanQueue(state, general)
        return
    }
    if (!action.startsWith('trick:')) return { error: '请选择一个牌名' }
    const name = action.slice('trick:'.length) as TrickCardName
    const idx = general.xiaanTargetIndex
    if (idx === undefined) return { error: '还没有选定目标' }
    const opts = xiaanTrickOptions(state, general, idx)
    if (!opts.includes(name)) return { error: '这个牌名不可用' }
    general.xiaanQueue = [...(general.xiaanQueue ?? []), name]
    addLog(state, `【${getGeneralName(general)}】【狷狭】选定【${trickLabel(name)}】`)
    askXiaanPick(state, general)
}) as ResponseHandler)

/** 依次把队列里的虚拟锦囊结算掉；被询问/无懈窗打断就停下，等 continueYangyiQueues 续推 */
export function runXiaanQueue(state: GameState, general: GeneralInstance): boolean {
    let progressed = false
    while ((general.xiaanQueue?.length ?? 0) > 0) {
        if (state.pendingResponseQueue.length > 0 || state.negateWindow) break
        const name = general.xiaanQueue![0] as TrickCardName
        const idx = general.xiaanTargetIndex
        const target = idx === undefined ? undefined : state.generals[idx]
        if (!target?.alive) {
            general.xiaanQueue = []
            break
        }
        general.xiaanQueue = general.xiaanQueue!.slice(1)
        addLog(state, `【${getGeneralName(general)}】【狷狭】视为对【${getGeneralName(target)}】使用【${trickLabel(name)}】`)
        engineDeps().executeVirtualTrick(state, general, name, CardSuit.SPADE, 1, [idx!], true)
        general.xiaanUsedCount = (general.xiaanUsedCount ?? 0) + 1
        progressed = true
    }
    if ((general.xiaanQueue?.length ?? 0) === 0) settleXiaanDebt(state, general)
    return progressed
}

/** 队列走完：把欠账记到目标身上（其下一个结束阶段开始时还） */
function settleXiaanDebt(state: GameState, general: GeneralInstance): void {
    const count = general.xiaanUsedCount ?? 0
    const idx = general.xiaanTargetIndex
    general.xiaanQueue = undefined
    general.xiaanTargetIndex = undefined
    general.xiaanUsedCount = 0
    if (count <= 0 || idx === undefined) return
    const target = state.generals[idx]
    if (!target?.alive || target === general) return
    target.xiaanDebt = (target.xiaanDebt ?? 0) + count
    target.xiaanDebtOwnerIndex = indexOfGeneral(state, general)
    addLog(state, `【${getGeneralName(target)}】须在其下一个结束阶段开始时视为对【${getGeneralName(general)}】使用${count}张【杀】`)
}

/** 结束阶段：目标偿还狷狭的欠账（询问一次，放弃即作废） */
export function maybeXiaanDebtEnd(state: GameState, general: GeneralInstance): void {
    if (!general.alive) return
    const debt = general.xiaanDebt ?? 0
    const ownerIdx = general.xiaanDebtOwnerIndex
    general.xiaanDebt = 0
    general.xiaanDebtOwnerIndex = undefined
    if (debt <= 0 || ownerIdx === undefined) return
    const owner = state.generals[ownerIdx]
    if (!owner?.alive || owner === general) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: `${XIAAN}_slash`,
            skillName: '狷狭',
            description: `你可以视为对【${getGeneralName(owner)}】使用${debt}张【杀】`,
            options: [{ action: 'xiaan_slash', label: `视为对【${getGeneralName(owner)}】使用${debt}张【杀】` }, { action: 'decline', label: '不发动' }],
            yangyi_xiaan_slashCount: debt,
            yangyi_xiaan_ownerIndex: ownerIdx,
        },
    })
    addLog(state, `【${getGeneralName(general)}】的【狷狭】欠账到期：${debt}张【杀】`)
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, `${XIAAN}_slash`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, XIAAN)
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') !== 'xiaan_slash') return
    const count = ctx.yangyi_xiaan_slashCount ?? 0
    const ownerIdx = ctx.yangyi_xiaan_ownerIndex
    if (count <= 0 || ownerIdx === undefined) return
    if (!state.generals[ownerIdx]?.alive) return
    general.xiaanSlashLeft = count
    general.xiaanSlashOwnerIndex = ownerIdx
    runXiaanSlashQueue(state, general)
}) as ResponseHandler)

/** 逐张结算欠账的【杀】，同样被询问打断就等续接 */
export function runXiaanSlashQueue(state: GameState, general: GeneralInstance): boolean {
    let progressed = false
    while ((general.xiaanSlashLeft ?? 0) > 0) {
        if (state.pendingResponseQueue.length > 0 || state.negateWindow) break
        const ownerIdx = general.xiaanSlashOwnerIndex
        const owner = ownerIdx === undefined ? undefined : state.generals[ownerIdx]
        if (!owner?.alive || owner === general) {
            general.xiaanSlashLeft = 0
            break
        }
        general.xiaanSlashLeft = (general.xiaanSlashLeft ?? 0) - 1
        addLog(state, `【${getGeneralName(general)}】【狷狭】视为对【${getGeneralName(owner)}】使用一张【杀】`)
        // noRange 才是「无距离限制」（noLimit 只管【杀】的次数额度）
        const result = engineDeps().useVirtualSlash(state, general, ownerIdx!, {
            noRange: true,
            noLimit: true,
            label: '狷狭',
        })
        if (result && 'error' in result) {
            addLog(state, `【${getGeneralName(general)}】【狷狭】${result.error}`)
            general.xiaanSlashLeft = 0
            break
        }
        progressed = true
    }
    if ((general.xiaanSlashLeft ?? 0) === 0) {
        general.xiaanSlashLeft = undefined
        general.xiaanSlashOwnerIndex = undefined
    }
    return progressed
}

/**
 * 狷狭的多步续接：询问队列已经清空时把剩余锦囊/欠账【杀】推进一步。
 * 由 `resumeStalledTurn` 的 TURN_END 分支调用（与其它结束阶段询问共用同一个续接点）。
 */
export function continueYangyiQueues(state: GameState): boolean {
    if (state.pendingResponseQueue.length > 0 || state.negateWindow) return false
    for (const g of state.generals) {
        if (!g.alive) continue
        if ((g.xiaanQueue?.length ?? 0) > 0) return runXiaanQueue(state, g)
        if ((g.xiaanSlashLeft ?? 0) > 0) return runXiaanSlashQueue(state, g)
        // 队列已被询问打断后走空（例如最后一张是【顺手牵羊】）：在这里补记欠账
        if (g.xiaanTargetIndex !== undefined) settleXiaanDebt(state, g)
    }
    return false
}

// ── 定措 ────────────────────────────────────────────────────

function isRedSuit(suit: CardSuit): boolean {
    return suit === CardSuit.HEART || suit === CardSuit.DIAMOND
}

registerDamageAftershock('afterDamageAliveAsk', 45, ({ state, attacker, target }) => {
    if (!target.alive) return
    // ① 造成伤害：来源是杨仪、被打的是别人
    if (attacker && attacker !== target && attacker.alive && hasSkill(attacker, DINGCUO)) {
        queueDingcuo(state, attacker)
    }
    // ② 受到伤害：被打的是杨仪、来源不是自己（无来源伤害不触发）
    if (attacker && attacker !== target && target.alive && hasSkill(target, DINGCUO)) {
        queueDingcuo(state, target)
    }
})

/** 定措的询问：每回合限一次，由发动者自己记回合序号 */
function queueDingcuo(state: GameState, general: GeneralInstance): void {
    if (general.dingcuoTurn === state.turnSerial) return
    general.dingcuoTurn = state.turnSerial
    // 造成 / 受到伤害后的询问要立即结算，不能排在群伤余下目标之后
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: DINGCUO,
            skillName: '定措',
            description: '摸两张牌，然后若这两张牌颜色不同，弃置一张手牌',
            options: [{ action: 'dingcuo', label: '摸两张牌（颜色不同再弃一张手牌）' }, { action: 'decline', label: '不发动' }],
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【定措】`)
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, DINGCUO, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') !== 'dingcuo') return
    if (!general.alive) return
    const drawn = drawForGeneral(state, general, 2)
    general.hand.push(...drawn)
    addLog(state, `【${getGeneralName(general)}】【定措】摸${drawn.length}张牌`)
    if (drawn.length < 2) return
    const colorsDiffer = isRedSuit(drawn[0].suit) !== isRedSuit(drawn[1].suit)
    if (!colorsDiffer) return
    if (general.hand.length === 0) return
    askPickCard(state, general, `${DINGCUO}_discard`, '定措',
        '两张牌颜色不同，弃置一张手牌', {
            count: 1,
            mode: 'discard',
            immediate: true,
            candidateCardIds: general.hand.map((c) => c.id),
        })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, `${DINGCUO}_discard`, ((state, general, pending, data) => {
    const ids = (data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : [])
    if (ids.length !== 1) return { error: '请选择一张手牌' }
    const card = general.hand.find((c) => c.id === ids[0])
    if (!card) return { error: '手牌中没有这张牌' }
    state.pendingResponseQueue.shift()
    general.hand = general.hand.filter((c) => c.id !== card.id)
    discardCardsOf(state, general, [card])
    addLog(state, `【${getGeneralName(general)}】【定措】弃置${cardFullName(card)}`)
}) as ResponseHandler)
