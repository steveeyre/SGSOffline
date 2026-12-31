/**
 * 技能实现：严峻（潮汐 / 观潮）、陆逊（连营）、闪周瑜（劫火 / 香饵 / 灭虢）。
 */
import {
    BasicCardName, Card, CardCategory, CardSuit, EquipSlot, GameState, GeneralInstance,
    ResponseType, TrickCardName, TrickType, TurnPhase,
} from 'sgsoffline-shared'
import { addLog, getActiveGeneral } from '../game-state'
import { getGeneralName } from '../generals'
import { cardFullName } from '../card-utils'
import { pendingCtx } from '../pending-context'
import { registerSkillHandler, registerSkillResponse } from '../skill-registry'
import { askChooseTarget, askSkill, drawForGeneral, triggerNishou } from './damage'
import { askPickCard } from './skill-primitives'
import {
    clearEquipSlot, currentPhaseKey, discardCardsOf, hasSkill, indexOfGeneral, recoverHp, reduceMaxHp, triggerXiaoji,
} from './base'
import { registerCardDeclaredHook, registerCardUsedHook } from './card-used-hooks'
import { registerDamageAftershock } from './damage-aftershock'
import { registerHandCardGate } from './legal-gates'
import { engineDeps } from './generals-shared'
import { advanceAfterTurn } from '../turn-advance'

export const YANJUN_CHAOXI = 'yanjun_chaoxi'
export const YANJUN_GUANCHAO = 'yanjun_guanchao'
export const LUXUN_LIANYING = 'luxun_lianying'
export const ZHOUYU_SHAN_JIEHUO = 'zhouyu_shan_jiehuo'
export const ZHOUYU_SHAN_XIANGER = 'zhouyu_shan_xianger'
export const ZHOUYU_SHAN_MIEGUO = 'zhouyu_shan_mieguo'

function readIds(data: object): string[] {
    const d = data as Record<string, unknown>
    const raw = (d.cardIds as string[] | undefined) ?? (d.cardId ? [String(d.cardId)] : [])
    return [...new Set(raw.map(String))]
}
function readTargetIndex(data: object): number | undefined {
    const d = data as Record<string, unknown>
    const raw = d.targetIndex ?? (Array.isArray(d.targetIndices) ? (d.targetIndices as number[])[0] : undefined)
    if (raw === undefined || raw === null) return undefined
    const n = Number(raw)
    return Number.isInteger(n) ? n : undefined
}
function ownAreaCards(general: GeneralInstance): Card[] {
    return [
        ...general.hand,
        ...Object.values(general.equip ?? {}).filter((c): c is Card => !!c),
    ]
}
function detachOwnCard(state: GameState, general: GeneralInstance, id: string): Card | undefined {
    const hi = general.hand.findIndex(c => c.id === id)
    if (hi >= 0) return general.hand.splice(hi, 1)[0]
    for (const slot of Object.values(EquipSlot)) {
        const eq = general.equip[slot]
        if (eq?.id !== id) continue
        clearEquipSlot(state, general, slot)
        triggerXiaoji(state, general)
        triggerNishou(state, general, eq)
        return eq
    }
    return undefined
}
function detachAnyCard(state: GameState, owner: GeneralInstance, id: string): Card | undefined {
    const hi = owner.hand.findIndex(c => c.id === id)
    if (hi >= 0) return owner.hand.splice(hi, 1)[0]
    for (const slot of Object.values(EquipSlot)) {
        const eq = owner.equip[slot]
        if (eq?.id !== id) continue
        clearEquipSlot(state, owner, slot)
        triggerXiaoji(state, owner)
        triggerNishou(state, owner, eq)
        return eq
    }
    const ji = owner.judgeZone?.findIndex((c: Card) => c.id === id) ?? -1
    if (ji >= 0) return owner.judgeZone.splice(ji, 1)[0]
    return undefined
}
function poolOfAllAreas(general: GeneralInstance): Card[] {
    return [
        ...general.hand,
        ...Object.values(general.equip ?? {}).filter((c): c is Card => !!c),
        ...(general.judgeZone ?? []),
    ]
}
function isChaoxiYang(general: GeneralInstance): boolean {
    return general.yanjunChaoxiYang !== false
}

// ─────────────────────────────────────────────────────────────
// 严峻 · 潮汐
// ─────────────────────────────────────────────────────────────

export function maybeYanjunChaoxiPrepare(state: GameState, general: GeneralInstance): boolean {
    if (!general?.alive || !hasSkill(general, YANJUN_CHAOXI)) return false
    const key = currentPhaseKey(state)
    if (general.yanjunChaoxiPrepKey === key) return false
    general.yanjunChaoxiPrepKey = key
    if (isChaoxiYang(general)) {
        const drawn = drawForGeneral(state, general, 2)
        general.hand.push(...drawn)
        general.yanjunChaoxiYang = false
        addLog(state, `【${getGeneralName(general)}】【潮汐】（阳）摸${drawn.length}张牌，转换为阴`)
        return false
    }
    const pool = ownAreaCards(general)
    if (pool.length === 0) {
        general.yanjunChaoxiYang = true
        addLog(state, `【${getGeneralName(general)}】【潮汐】（阴）没有牌可弃，转换为阳`)
        return false
    }
    const n = Math.min(2, pool.length)
    askPickCard(state, general, YANJUN_CHAOXI, '潮汐',
        `阴：弃置${n}张牌，然后转换为阳`, {
            count: n,
            minCount: n,
            mode: 'discard',
            candidateCardIds: pool.map(c => c.id),
            extra: { allowEquip: true, mandatory: true, exactCount: true },
        })
    addLog(state, `【${getGeneralName(general)}】【潮汐】（阴）须弃置${n}张牌`)
    return true
}

registerSkillResponse(ResponseType.SKILL_PICK_CARD, YANJUN_CHAOXI, (state, general, _pending, data) => {
    const ids = readIds(data)
    const pool = ownAreaCards(general)
    const need = Math.min(2, pool.length)
    if (ids.length !== need) return { error: `请选择${need}张牌弃置` }
    if (!ids.every(id => pool.some(c => c.id === id))) return { error: '只能弃置自己的牌' }
    state.pendingResponseQueue.shift()
    const picked = ids.map(id => detachOwnCard(state, general, id)).filter((c): c is Card => !!c)
    discardCardsOf(state, general, picked)
    general.yanjunChaoxiYang = true
    addLog(state, `【${getGeneralName(general)}】【潮汐】（阴）弃置${picked.map(cardFullName).join('、')}，转换为阳`)
})

// ─────────────────────────────────────────────────────────────
// 严峻 · 观潮
// ─────────────────────────────────────────────────────────────

registerCardUsedHook((state, user, card) => {
    if (!user?.alive || !hasSkill(user, YANJUN_GUANCHAO)) return
    if (card.category !== CardCategory.TRICK) return
    const cands = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive)
        .map(({ i }) => i)
    if (cands.length === 0) return
    askChooseTarget(state, user, YANJUN_GUANCHAO, '观潮',
        '令一名角色获得或转换“潮汐”', cands)
    addLog(state, `【${getGeneralName(user)}】【观潮】令一名角色获得或转换“潮汐”`)
})

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, YANJUN_GUANCHAO, (state, general, pending, data) => {
    const idx = readTargetIndex(data)
    const ctx = pendingCtx(pending)
    const cands = (ctx.candidateIndices as number[] | undefined) ?? []
    if (idx === undefined || !cands.includes(idx)) return { error: '请选择一名角色' }
    const target = state.generals[idx]
    if (!target?.alive) return { error: '目标无效' }
    state.pendingResponseQueue.shift()
    if (hasSkill(target, YANJUN_CHAOXI) || (target.acquiredSkills ?? []).includes(YANJUN_CHAOXI)) {
        target.yanjunChaoxiYang = !isChaoxiYang(target)
        addLog(state, `【${getGeneralName(general)}】【观潮】令【${getGeneralName(target)}】“潮汐”转换为${isChaoxiYang(target) ? '阳' : '阴'}`)
    } else {
        if (!(target.acquiredSkills ?? []).includes(YANJUN_CHAOXI)) target.acquiredSkills.push(YANJUN_CHAOXI)
        target.yanjunChaoxiYang = true
        addLog(state, `【${getGeneralName(general)}】【观潮】令【${getGeneralName(target)}】获得“潮汐”（阳）`)
    }
})

// ─────────────────────────────────────────────────────────────
// 陆逊 · 连营
// ─────────────────────────────────────────────────────────────

const LUXUN_LIANYING_PICK = 'luxun_lianying'

function luxunAskLianyingChoice(state: GameState, general: GeneralInstance): void {
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: LUXUN_LIANYING,
            skillName: '连营',
            description: '视为使用【火攻】或【无懈可击】',
            options: [
                { action: 'fireAttack', label: '视为使用【火攻】' },
                { action: 'wuxie', label: '视为使用【无懈可击】' },
                { action: 'decline', label: '放弃' },
            ],
        },
    })
}

registerSkillHandler(LUXUN_LIANYING, (state, general) => {
    if (!general?.alive || !hasSkill(general, LUXUN_LIANYING)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '只能在出牌阶段发动' }
    if (state.activeGeneralIndex !== indexOfGeneral(state, general)) return { error: '只能在自己的出牌阶段发动' }
    const n = general.hand.length
    if (n === 1) return { error: '手牌数已为1，无法调整' }
    if (n === 0) {
        const drawn = drawForGeneral(state, general, 1)
        general.hand.push(...drawn)
        addLog(state, `【${getGeneralName(general)}】【连营】将手牌数调整至1（摸${drawn.length}张）`)
        luxunAskLianyingChoice(state, general)
        return
    }
    askPickCard(state, general, LUXUN_LIANYING_PICK, '连营',
        `将手牌数调整至1：弃置${n - 1}张手牌`, {
            count: n - 1,
            minCount: n - 1,
            mode: 'discard',
            candidateCardIds: general.hand.map(c => c.id),
            extra: { allowEquip: false, mandatory: true, exactCount: true },
        })
    addLog(state, `【${getGeneralName(general)}】【连营】弃置${n - 1}张手牌，将手牌数调整至1`)
})

registerSkillResponse(ResponseType.SKILL_PICK_CARD, LUXUN_LIANYING_PICK, (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    if (ctx.skillId !== LUXUN_LIANYING_PICK) return
    const ids = readIds(data)
    const need = general.hand.length - 1
    if (need < 0) return { error: '手牌数已为1' }
    if (ids.length !== need) return { error: `请选择${need}张手牌弃置` }
    if (!ids.every(id => general.hand.some(c => c.id === id))) return { error: '只能弃置手牌' }
    state.pendingResponseQueue.shift()
    const picked = ids.map(id => detachOwnCard(state, general, id)).filter((c): c is Card => !!c)
    discardCardsOf(state, general, picked)
    addLog(state, `【${getGeneralName(general)}】【连营】弃置${picked.map(cardFullName).join('、')}，手牌数调整为${general.hand.length}`)
    luxunAskLianyingChoice(state, general)
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, LUXUN_LIANYING, (state, general, _pending, data) => {
    const action = String((data as { action?: string }).action ?? '')
    state.pendingResponseQueue.shift()
    if (!general?.alive || !hasSkill(general, LUXUN_LIANYING)) return
    if (action === 'decline') {
        addLog(state, `【${getGeneralName(general)}】【连营】放弃视为使用牌`)
        return
    }
    if (action === 'wuxie') {
        addLog(state, `【${getGeneralName(general)}】【连营】视为使用【无懈可击】`)
        return
    }
    if (action !== 'fireAttack') return
    const cands = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== indexOfGeneral(state, general))
        .map(({ i }) => i)
    if (cands.length === 0) {
        addLog(state, `【${getGeneralName(general)}】【连营】没有【火攻】的目标`)
        return
    }
    askChooseTarget(state, general, `${LUXUN_LIANYING}_fire`, '连营',
        '选择【火攻】的目标', cands)
})

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${LUXUN_LIANYING}_fire`, (state, general, pending, data) => {
    const idx = readTargetIndex(data)
    const ctx = pendingCtx(pending)
    const cands = (ctx.candidateIndices as number[] | undefined) ?? []
    if (idx === undefined || !cands.includes(idx)) return { error: '请选择【火攻】的目标' }
    const target = state.generals[idx]
    if (!target?.alive || target === general) return { error: '目标无效' }
    state.pendingResponseQueue.shift()
    const virtualCard = {
        id: `luxun_lianying_fire_${state.turnSerial}_${target.hand.length}`,
        name: TrickCardName.FIRE_ATTACK,
        category: CardCategory.TRICK,
        trickType: TrickType.INSTANT,
        suit: CardSuit.HEART,
        value: 1,
        virtual: true,
    } as unknown as Card
    general.hand.push(virtualCard)
    const vi = general.hand.findIndex(c => c.id === virtualCard.id)
    const res = engineDeps().dispatchCardUse(state, general, virtualCard, vi, [target])
    if (res && 'error' in res) {
        const pos = general.hand.findIndex(c => c.id === virtualCard.id)
        if (pos >= 0) general.hand.splice(pos, 1)
        addLog(state, `【${getGeneralName(general)}】【连营】${res.error}`)
        return { error: res.error }
    }
    addLog(state, `【${getGeneralName(general)}】【连营】视为对【${getGeneralName(target)}】使用【火攻】`)
})

// ─────────────────────────────────────────────────────────────
// 闪周瑜 · 劫火
// ─────────────────────────────────────────────────────────────

export function maybeZhouyuShanJiehuoTurnStart(state: GameState, general: GeneralInstance): boolean {
    if (!general?.alive || !hasSkill(general, ZHOUYU_SHAN_JIEHUO)) return false
    if (general.zhouyuShanJiehuoAskedTurn === state.turnSerial) return false
    general.zhouyuShanJiehuoAskedTurn = state.turnSerial
    askSkill(state, general, ZHOUYU_SHAN_JIEHUO, '劫火',
        '回合开始时，可令场上下次出现的伤害改为3点火焰伤害；若造成此伤害的角色不为你，你减1点体力上限', {
            options: [
                { action: 'confirm', label: '令下次伤害改为3点火焰伤害' },
                { action: 'decline', label: '不发动' },
            ],
        }, true)
    addLog(state, `【${getGeneralName(general)}】可发动【劫火】`)
    return true
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ZHOUYU_SHAN_JIEHUO, (state, general, _pending, data) => {
    const action = String((data as { action?: string }).action ?? '')
    state.pendingResponseQueue.shift()
    if (action !== 'confirm' || !general?.alive || !hasSkill(general, ZHOUYU_SHAN_JIEHUO)) return
    general.zhouyuShanJiehuoActive = true
    addLog(state, `【${getGeneralName(general)}】【劫火】令场上下次出现的伤害改为3点火焰伤害`)
})

/** 劫火：伤害结算完成后根据使用者是否为自己决定使命失败 */
registerDamageAftershock('afterDamage', 266, ({ state, attacker }) => {
    if (!state) return
    for (const g of state.generals) {
        if (!hasSkill(g, ZHOUYU_SHAN_JIEHUO)) continue
        const resolved = g.zhouyuShanJiehuoResolvedAttackerIndex
        if (resolved === undefined) continue
        g.zhouyuShanJiehuoResolvedAttackerIndex = undefined
        const attackerIdx = attacker ? indexOfGeneral(state, attacker) : -1
        if (attackerIdx !== indexOfGeneral(state, g)) {
            addLog(state, `【${getGeneralName(g)}】【劫火】使命失败（造成伤害的角色不为你），减1点体力上限`)
            reduceMaxHp(state, g, '劫火')
        } else {
            addLog(state, `【${getGeneralName(g)}】【劫火】使命成功（伤害由你造成）`)
        }
        void resolved
    }
})

// ─────────────────────────────────────────────────────────────
// 闪周瑜 · 香饵
// ─────────────────────────────────────────────────────────────

registerSkillHandler(ZHOUYU_SHAN_XIANGER, (state, general) => {
    if (!general?.alive || !hasSkill(general, ZHOUYU_SHAN_XIANGER)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '只能在出牌阶段发动' }
    if (state.activeGeneralIndex !== indexOfGeneral(state, general)) return { error: '只能在自己的出牌阶段发动' }
    const key = `${currentPhaseKey(state)}|${ZHOUYU_SHAN_XIANGER}`
    if ((general.skillUsesByPhase?.[key] ?? 0) > 0 || general.zhouyuShanXiangerPhaseKey === currentPhaseKey(state)) {
        return { error: '本阶段已发动过【香饵】' }
    }
    const cands = state.generals.map((g, i) => ({ g, i })).filter(({ g }) => g.alive).map(({ i }) => i)
    if (cands.length === 0) return { error: '没有目标' }
    askChooseTarget(state, general, ZHOUYU_SHAN_XIANGER, '香饵',
        '令一名角色于其下个结束阶段回复2点体力；期间其不能使用点数大于6的牌。若期间其受到的伤害值小于2，你减1点体力上限',
        cands)
    addLog(state, `【${getGeneralName(general)}】可发动【香饵】`)
})

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ZHOUYU_SHAN_XIANGER, (state, general, pending, data) => {
    const idx = readTargetIndex(data)
    const ctx = pendingCtx(pending)
    const cands = (ctx.candidateIndices as number[] | undefined) ?? []
    if (idx === undefined || !cands.includes(idx)) return { error: '请选择一名角色' }
    const target = state.generals[idx]
    if (!target?.alive) return { error: '目标无效' }
    state.pendingResponseQueue.shift()
    general.zhouyuShanXiangerPhaseKey = currentPhaseKey(state)
    target.zhouyuShanXiangerOwner = indexOfGeneral(state, general)
    target.zhouyuShanXiangerActive = true
    addLog(state, `【${getGeneralName(general)}】【香饵】令【${getGeneralName(target)}】于其下个结束阶段回复2点体力；期间其不能使用点数大于6的牌`)
})

registerHandCardGate('zhouyu_shan_xianger', (state, general, card) => {
    if (!general.zhouyuShanXiangerActive) return undefined
    if ((card.value ?? 0) > 6) return '【香饵】：期间不能使用点数大于6的牌'
    return undefined
})

registerDamageAftershock('afterDamage', 267, ({ state, target, amount }) => {
    if (!state || !target || amount <= 0) return
    if (!target.zhouyuShanXiangerActive) return
    if (amount < 2) {
        const owner = target.zhouyuShanXiangerOwner === undefined ? undefined : state.generals[target.zhouyuShanXiangerOwner]
        target.zhouyuShanXiangerActive = false
        target.zhouyuShanXiangerOwner = undefined
        addLog(state, `【${getGeneralName(target)}】【香饵】期间受到的伤害值小于2，使命失败`)
        if (owner?.alive) {
            addLog(state, `【${getGeneralName(owner)}】【香饵】使命失败，减1点体力上限`)
            reduceMaxHp(state, owner, '香饵')
        }
    }
})

/** 香饵：目标的下个结束阶段回复2点体力并结束使命 */
export function maybeZhouyuShanXiangErEndPhase(state: GameState, general: GeneralInstance): void {
    if (!general?.alive || !general.zhouyuShanXiangerActive) return
    const ownerIdx = general.zhouyuShanXiangerOwner
    general.zhouyuShanXiangerActive = false
    general.zhouyuShanXiangerOwner = undefined
    recoverHp(state, general, 2)
    const owner = ownerIdx === undefined ? undefined : state.generals[ownerIdx]
    addLog(state, `【${getGeneralName(general)}】【香饵】结束阶段回复2点体力${owner?.alive ? `，【${getGeneralName(owner)}】使命成功` : ''}`)
}

// ─────────────────────────────────────────────────────────────
// 闪周瑜 · 灭虢
// ─────────────────────────────────────────────────────────────

/** 额定回合结束后：询问是否发动灭虢 */
export function maybeZhouyuShanMieguoNormalTurnEnd(state: GameState): boolean {
    for (const g of state.generals) {
        if (!g?.alive || !hasSkill(g, ZHOUYU_SHAN_MIEGUO)) continue
        if (state.generals[state.activeGeneralIndex] !== g) continue
        if (g.zhouyuShanMieguoDone || g.zhouyuShanMieguoExtraActive) continue
        if (g.zhouyuShanMieguoAskedTurn === state.turnSerial) continue
        g.zhouyuShanMieguoAskedTurn = state.turnSerial
        askSkill(state, g, ZHOUYU_SHAN_MIEGUO, '灭虢',
            '额定回合结束后，可以获得一名其他角色至多三张牌并令其指定等量角色，然后执行一个不能对其指定角色使用牌的额外回合；若此回合你未使用过牌，减1点体力上限', {
                options: [
                    { action: 'confirm', label: '发动【灭虢】' },
                    { action: 'decline', label: '不发动' },
                ],
            }, true)
        addLog(state, `【${getGeneralName(g)}】可发动【灭虢】`)
        return true
    }
    return false
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ZHOUYU_SHAN_MIEGUO, (state, general, _pending, data) => {
    const action = String((data as { action?: string }).action ?? '')
    state.pendingResponseQueue.shift()
    if (action !== 'confirm' || !general?.alive || !hasSkill(general, ZHOUYU_SHAN_MIEGUO)) {
        advanceAfterTurn(state)
        return
    }
    general.zhouyuShanMieguoDone = true
    const selfIdx = indexOfGeneral(state, general)
    const cands = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== selfIdx && poolOfAllAreas(g).length > 0)
        .map(({ i }) => i)
    if (cands.length === 0) {
        addLog(state, `【${getGeneralName(general)}】【灭虢】没有可获取牌的其他角色`)
        advanceAfterTurn(state)
        return
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: selfIdx,
        context: {
            skillId: `${ZHOUYU_SHAN_MIEGUO}_target`,
            skillName: '灭虢',
            description: '选择一名其他角色，获得其至多三张牌',
            candidateIndices: cands,
        },
    })
})

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${ZHOUYU_SHAN_MIEGUO}_target`, (state, general, pending, data) => {
    const idx = readTargetIndex(data)
    const ctx = pendingCtx(pending)
    const cands = (ctx.candidateIndices as number[] | undefined) ?? []
    if (idx === undefined || !cands.includes(idx)) return { error: '请选择一名有其他角色' }
    const victim = state.generals[idx]
    if (!victim?.alive || victim === general) return { error: '目标无效' }
    state.pendingResponseQueue.shift()
    const pool = poolOfAllAreas(victim)
    if (pool.length === 0) {
        advanceAfterTurn(state)
        return
    }
    askPickCard(state, general, `${ZHOUYU_SHAN_MIEGUO}_pick`, '灭虢',
        `获得【${getGeneralName(victim)}】至多三张牌`, {
            count: Math.min(3, pool.length),
            minCount: 1,
            mode: 'gain',
            candidateCardIds: pool.map(c => c.id),
            extra: { allowEquip: true, mandatory: false, zhouyu_shan_mieguo_victimIndex: idx },
        })
})

registerSkillResponse(ResponseType.SKILL_PICK_CARD, `${ZHOUYU_SHAN_MIEGUO}_pick`, (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const victimIdx = Number(ctx.zhouyu_shan_mieguo_victimIndex ?? -1)
    const victim = state.generals[victimIdx]
    if (!victim?.alive) return { error: '目标无效' }
    const ids = readIds(data)
    if (ids.length === 0 || ids.length > 3) return { error: '请选择至多三张牌' }
    const pool = poolOfAllAreas(victim)
    if (!ids.every(id => pool.some(c => c.id === id))) return { error: '请选择该角色区域里的牌' }
    state.pendingResponseQueue.shift()
    const gained = ids.map(id => detachAnyCard(state, victim, id)).filter((c): c is Card => !!c)
    general.hand.push(...gained)
    addLog(state, `【${getGeneralName(general)}】【灭虢】获得【${getGeneralName(victim)}】的${gained.map(cardFullName).join('、') || '零张牌'}`)
    const x = gained.length
    const cands = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive)
        .map(({ i }) => i)
    if (x === 0 || cands.length === 0) {
        advanceAfterTurn(state)
        return
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: victimIdx,
        context: {
            skillId: `${ZHOUYU_SHAN_MIEGUO}_designate`,
            skillName: '灭虢',
            description: `令你指定${x}名角色（你执行额外回合时不能使用牌指定这些角色）`,
            candidateIndices: cands,
            zhouyu_shan_mieguo_remaining: x,
            zhouyu_shan_mieguo_chosen: [],
            zhouyu_shan_mieguo_ownerIndex: indexOfGeneral(state, general),
        },
    })
})

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${ZHOUYU_SHAN_MIEGUO}_designate`, (state, victim, pending, data) => {
    const ctx = pendingCtx(pending)
    const idx = readTargetIndex(data)
    const cands = (ctx.candidateIndices as number[] | undefined) ?? []
    if (idx === undefined || !cands.includes(idx)) return { error: '请指定一名角色' }
    const remaining = Number(ctx.zhouyu_shan_mieguo_remaining ?? 0)
    const chosen = [...((ctx.zhouyu_shan_mieguo_chosen as number[] | undefined) ?? [])]
    if (!chosen.includes(idx)) chosen.push(idx)
    const left = remaining - 1
    state.pendingResponseQueue.shift()
    if (left > 0 && chosen.length < cands.length) {
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_CHOOSE_TARGET,
            targetGeneralIndex: indexOfGeneral(state, victim),
            context: {
                skillId: `${ZHOUYU_SHAN_MIEGUO}_designate`,
                skillName: '灭虢',
                description: `请再指定${left}名角色`,
                candidateIndices: cands,
                zhouyu_shan_mieguo_remaining: left,
                zhouyu_shan_mieguo_chosen: chosen,
                zhouyu_shan_mieguo_ownerIndex: ctx.zhouyu_shan_mieguo_ownerIndex,
            },
        })
        return
    }
    const ownerIdx = Number(ctx.zhouyu_shan_mieguo_ownerIndex ?? -1)
    const owner = state.generals[ownerIdx]
    if (owner?.alive) {
        owner.zhouyuShanMieguoForbidden = chosen
        owner.zhouyuShanMieguoPendingExtra = true
        addLog(state, `【${getGeneralName(owner)}】【灭虢】令【${getGeneralName(victim)}】指定了${chosen.map(i => `【${getGeneralName(state.generals[i])}】`).join('、')}，随后执行额外回合`)
    }
    advanceAfterTurn(state)
})

/** 灭虢额外回合结束：若本回合未使用过牌则减1点体力上限，并清理禁牌标记 */
export function cleanupZhouyuShanMieguoExtraTurnEnd(state: GameState): void {
    for (const g of state.generals) {
        if (!g?.zhouyuShanMieguoExtraActive) continue
        const used = !!g.zhouyuShanMieguoCardUsed
        g.zhouyuShanMieguoExtraActive = false
        g.zhouyuShanMieguoCardUsed = false
        g.zhouyuShanMieguoForbidden = []
        if (!used && g.alive) {
            addLog(state, `【${getGeneralName(g)}】【灭虢】额外回合未使用过牌，使命失败，减1点体力上限`)
            reduceMaxHp(state, g, '灭虢')
        } else if (used) {
            addLog(state, `【${getGeneralName(g)}】【灭虢】额外回合使命成功`)
        }
    }
}

registerCardDeclaredHook((state, user) => {
    if (!user?.zhouyuShanMieguoExtraActive) return
    user.zhouyuShanMieguoCardUsed = true
})