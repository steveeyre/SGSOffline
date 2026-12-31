/**
 * SP许靖 · 赏誉 / 才瑕。
 *
 * 与 huanjie~zhanghe-xing 同构：主动技与询问走技能注册表，其他时机由
 * index.ts / damage.ts 调用本文件导出的 maybe* / init* 函数。
 *
 * 赏誉标记的【杀】会随“交给一名角色”在场上流动，标记本身记在 GameState 上。
 */
import { GameState, GeneralInstance, ResponseType } from 'sgsoffline-shared'
import { addLog, isSlashLikeCard } from '../game-state'
import { cardFullName } from '../card-utils'
import { getGeneralName } from '../generals'
import { pendingCtx } from '../pending-context'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { hasSkill, indexOfGeneral } from './base'
import { registerDamageAftershock } from './damage-aftershock'
import { askSkill, drawForGeneral } from './damage'
import { resolveSkillX } from './skill-x'

const draw = (state: GameState, general: GeneralInstance, n: number): number => {
    const drawn = drawForGeneral(state, general, Math.max(0, n))
    general.hand.push(...drawn)
    return drawn.length
}

/** 赏誉（SP许靖）：游戏开始时获得一张【杀】并标记，然后交给一名角色（由许靖选） */
export function initXujingShangyuState(state: GameState): void {
    for (let i = 0; i < state.generals.length; i++) {
        const general = state.generals[i]
        if (!general.alive || !hasSkill(general, 'xujing_sp_shangyu')) continue
        if (state.shangyuCardId) continue
        if (state.generals.some(g => g.hand.some(c => c.id === state.shangyuCardId))) continue
        const deckIdx = state.deck.findIndex(c => isSlashLikeCard(c))
        if (deckIdx < 0) continue
        const [card] = state.deck.splice(deckIdx, 1)
        state.shangyuCardId = card.id
        state.shangyuRecipients = []
        state.shangyuTurn = state.turnSerial ?? 0
        // 先落到许靖手里，选人只做一次“从谁手里给谁”，牌不会悬在队列里
        general.hand.push(card)
        const candidateIndices = state.generals
            .map((g, idx) => ({ g, idx }))
            .filter(({ g }) => g.alive)
            .map(({ idx }) => idx)
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_CHOOSE_TARGET,
            targetGeneralIndex: i,
            context: {
                skillId: 'xujing_sp_shangyu_target',
                skillName: '赏誉',
                description: `将标记的${cardFullName(card)}交给一名角色`,
                candidateIndices,
                xujing_sp_shangyu_ownerIndex: i,
            },
        })
        addLog(state, `【${getGeneralName(general)}】【赏誉】获得${cardFullName(card)}并标记之`)
    }
}

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'xujing_sp_shangyu_target', ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const cardId = state.shangyuCardId
    if (!cardId) return
    const holder = state.generals.find(g => g.hand.some(c => c.id === cardId))
    if (!holder) return
    const targetIdx = (data.targetIndex as number | undefined) ?? (ctx.xujing_sp_shangyu_ownerIndex as number | undefined)
    const target = targetIdx === undefined ? undefined : state.generals[targetIdx]
    const recipient = target?.alive ? target : general
    if (recipient === holder) {
        state.shangyuRecipients = [...(state.shangyuRecipients ?? []), indexOfGeneral(state, holder)]
        addLog(state, `【${getGeneralName(general)}】【赏誉】标记的${cardFullName(holder.hand.find(c => c.id === cardId)!)}留在【${getGeneralName(holder)}】手中`)
        return
    }
    const hi = holder.hand.findIndex(c => c.id === cardId)
    if (hi < 0) return
    const [card] = holder.hand.splice(hi, 1)
    recipient.hand.push(card)
    state.shangyuRecipients = [...(state.shangyuRecipients ?? []), indexOfGeneral(state, recipient)]
    addLog(state, `【${getGeneralName(general)}】【赏誉】将标记的${cardFullName(card)}交给【${getGeneralName(recipient)}】`)
}) as ResponseHandler)

/** 赏誉①：标记的【杀】造成伤害后，许靖与使用者各摸一张牌 */
export function maybeXujingShangyuDamage(
    state: GameState,
    attacker: GeneralInstance | null,
    damageCardId?: string,
): void {
    if (!attacker || !damageCardId || state.shangyuCardId !== damageCardId) return
    const owner = state.generals.find(g => g.alive && hasSkill(g, 'xujing_sp_shangyu'))
    if (!owner) return
    const ownerDrawn = draw(state, owner, 1)
    const attackerDrawn = attacker === owner ? 0 : draw(state, attacker, 1)
    addLog(state, `【${getGeneralName(owner)}】【赏誉】标记的【杀】造成伤害，`
        + (attacker === owner
            ? `摸${ownerDrawn}张牌`
            : `其与【${getGeneralName(attacker)}】各摸${ownerDrawn}/${attackerDrawn}张牌`))
}

/** 赏誉②：标记的【杀】进入弃牌堆后，交给一名本回合未以此法获得过它的角色 */
export function maybeXujingShangyuPass(state: GameState): void {
    const cardId = state.shangyuCardId
    if (!cardId) return
    const owner = state.generals.find(g => g.alive && hasSkill(g, 'xujing_sp_shangyu'))
    if (!owner) return
    if (state.shangyuTurn !== state.turnSerial) {
        state.shangyuTurn = state.turnSerial ?? 0
        state.shangyuRecipients = []
    }
    const di = state.discard.findIndex(c => c.id === cardId)
    if (di < 0) return
    const received = state.shangyuRecipients ?? []
    const cands = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && !received.includes(i))
    if (cands.length === 0) return
    // 锁定技无“是否发动”，但发给谁仍要选；交给许靖自己或己方最缺牌的角色
    const pick = cands.find(({ g }) => g === owner)
        ?? [...cands].filter(({ g }) => g.faction === owner.faction).sort((a, b) => a.g.hand.length - b.g.hand.length)[0]
        ?? [...cands].sort((a, b) => a.g.hand.length - b.g.hand.length)[0]
    const [card] = state.discard.splice(di, 1)
    pick.g.hand.push(card)
    state.shangyuRecipients = [...received, pick.i]
    addLog(state, `【${getGeneralName(owner)}】【赏誉】标记的${cardFullName(card)}进入弃牌堆，交给【${getGeneralName(pick.g)}】`)
}

/** 才瑕（SP许靖）：造成或受到伤害后，摸至多 X 张（X 为游戏人数且至多 5），之后累计使用等量张牌前失效 */
export function maybeXujingSpCaixia(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, 'xujing_sp_caixia')) return
    if ((general.caixiaRemaining ?? 0) > 0) return
    if (state.deck.length === 0) return
    const x = Math.min(resolveSkillX(state, general, 'xujing_sp_caixia', 'x',
        Math.min(5, state.generals.length)), state.deck.length)
    if (x <= 0) return
    const options = [] as { action: string; label: string; amount?: number }[]
    for (let n = 1; n <= x; n++) {
        options.push({ action: String(n), amount: n, label: `摸${n}张牌（之后累计使用${n}张牌前【才瑕】失效）` })
    }
    options.push({ action: 'decline', label: '不发动' })
    askSkill(state, general, 'xujing_sp_caixia', '才瑕',
        `摸至多${x}张牌，之后累计使用等量张牌前此技能失效`, { options, caixiaMax: x })
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'xujing_sp_caixia', ((state, general, _pending, data) => {
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') === 'decline') return
    const n = Number(data.action)
    if (!Number.isFinite(n) || n <= 0) return
    const drawn = draw(state, general, n)
    if (drawn <= 0) return
    general.caixiaRemaining = drawn
    addLog(state, `【${getGeneralName(general)}】【才瑕】摸${drawn}张牌，需再使用${drawn}张牌后才恢复`)
}) as ResponseHandler)

/** 才瑕：累计使用牌后恢复（由用牌路径每用一张牌调用一次） */
export function noteXujingSpCaixiaCardUsed(general: GeneralInstance): void {
    if ((general.caixiaRemaining ?? 0) <= 0) return
    general.caixiaRemaining = (general.caixiaRemaining ?? 0) - 1
}

// 「伤害后·目标存活」锚点（沿用 damage.ts 原位置的顺序）：赏誉 10 → 才瑕(目标) 20 → 才瑕(来源) 30
registerDamageAftershock('afterDamageAlive', 10, ({ state, attacker, damageCardId }) => {
    maybeXujingShangyuDamage(state, attacker, damageCardId)
})
registerDamageAftershock('afterDamageAlive', 20, ({ state, target }) => {
    maybeXujingSpCaixia(state, target)
})
registerDamageAftershock('afterDamageAlive', 30, ({ state, attacker, target }) => {
    if (attacker && attacker !== target) maybeXujingSpCaixia(state, attacker)
})