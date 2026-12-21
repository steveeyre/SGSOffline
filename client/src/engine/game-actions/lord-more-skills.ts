/**
 * 2026-12-21 主公技补充批次：
 * 若愚 / 勤王 / 兴衰 / 助势 / 制霸 / 诏缚（规则钩子见 game-state）/ 黄天 / 血裔（手牌上限）/ 暴虐。
 */
import {
    BasicCardName,
    Card,
    CardSuit,
    GameState,
    GeneralInstance,
    ResponseType,
    TrickCardName,
    TurnPhase,
} from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { drawCards } from '../deck'
import { getGeneralName } from '../generals'
import { cardFullName } from '../card-utils'
import { pendingCtx } from '../pending-context'
import {
    currentPhaseKey,
    hasSkill,
    indexOfGeneral,
    kingdomOf,
    recoverHp,
    registerHealHook,
} from './base'
import { dealDamage } from './damage'
import { registerSlashSettledHook } from './card-used-hooks'
import { registerDamageAftershock } from './damage-aftershock'
import { performSkillJudge } from './judge'
import { registerDyingQueueHook } from './dying-hooks'
import { registerSkillResponse, registerSkillResponseMatched } from '../skill-registry'
import { registerSkillUseCase } from './use-case-registry'
import { engineDeps } from './generals-shared'

export const LIUSHAN_RUOYU = 'liushan_jie_ruoyu'
export const LIUCHEN_QINWANG = 'liuchen_qinwang'
export const CAORUI_XINGSHUAI = 'caorui_xingshuai'
export const CAOMAO_ZHUSHI_IDS = ['caomao_zhushi', 'caomao_sp_zhushi']
export const SUNCE_ZHiba_IDS = ['sunce_zhiba', 'sunce_jie_zhiba']
export const ZHANGJIAO_HUANGTIAN = 'zhangjiao_jie_huangtian'

function drawToHand(state: GameState, general: GeneralInstance, count: number): Card[] {
    if (!general.alive || count <= 0) return []
    const drawn = drawCards(state, count)
    general.hand.push(...drawn)
    return drawn
}

// ═════════════════════════════════════════════════════════════
// 若愚（界刘禅）：准备阶段若体力值最小，觉醒加体力上限并回复，获得【激将】
// ═════════════════════════════════════════════════════════════
export function maybeLiushanRuoyuStart(state: GameState, general: GeneralInstance): boolean {
    if (!general.alive || !hasSkill(general, LIUSHAN_RUOYU) || general.awakened) return false
    const alive = state.generals.filter((g: GeneralInstance) => g.alive)
    if (alive.length === 0) return false
    const minHp = Math.min(...alive.map((g: GeneralInstance) => g.hp))
    if (general.hp > minHp) return false
    general.awakened = true
    general.maxHp += 1
    recoverHp(state, general, 1)
    general.acquiredSkills.push('liubei_jijiang')
    addLog(state, `【${getGeneralName(general)}】发动【若愚】觉醒！体力上限+1，回复1点体力，获得【激将】`)
    return true
}

// ═════════════════════════════════════════════════════════════
// 勤王（界刘谌）：需要使用/打出【杀】时，令其他蜀势力角色依次打出一张【杀】
// ═════════════════════════════════════════════════════════════
function qinwangAllies(state: GameState, owner: GeneralInstance): GeneralInstance[] {
    return state.generals.filter((g: GeneralInstance) => g.alive && g !== owner
        && kingdomOf(g) === 'shu'
        && g.hand.some((c: Card) => c.name === BasicCardName.ATTACK))
}

function qinwangAskNext(
    state: GameState,
    owner: GeneralInstance,
    rest: number[],
    stage: 'use' | 'duel',
    extra: Record<string, unknown> = {},
): void {
    const nextIdx = rest[0]
    if (nextIdx === undefined) {
        addLog(state, `【${getGeneralName(owner)}】【勤王】没有蜀势力角色打出【杀】`)
        return
    }
    const ally = state.generals[nextIdx]
    if (!ally?.alive || !ally.hand.some((c: Card) => c.name === BasicCardName.ATTACK)) {
        qinwangAskNext(state, owner, rest.slice(1), stage, extra)
        return
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: nextIdx,
        context: {
            skillId: LIUCHEN_QINWANG,
            skillName: '勤王',
            description: `主公【${getGeneralName(owner)}】发动【勤王】：是否为其打出一张【杀】？`,
            liuchen_qinwang_stage: stage,
            liuchen_qinwang_owner_index: indexOfGeneral(state, owner),
            liuchen_qinwang_allies: rest.slice(1),
            ...extra,
            options: [
                { action: 'play', label: '打出【杀】' },
                { action: 'decline', label: '不打出' },
            ],
        },
    })
}

registerSkillUseCase(LIUCHEN_QINWANG, ((a: any) => {
    const { state, general, targets, data } = a
    if (!general?.alive || !hasSkill(general, LIUCHEN_QINWANG)) return { error: '你没有【勤王】' }
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '现在不是出牌阶段' }
    const targetIdx = (targets as GeneralInstance[] | undefined)?.[0]
        ? indexOfGeneral(state, (targets as GeneralInstance[])[0])
        : Number((data?.targetIndices as number[] | undefined)?.[0] ?? -1)
    const target = state.generals[targetIdx]
    if (!target?.alive || target === general) return { error: '请选择一名合法的【杀】目标' }
    const allies = qinwangAllies(state, general)
    if (allies.length === 0) return { error: '没有能打出【杀】的其他蜀势力角色' }
    qinwangAskNext(state, general, allies.map((g: GeneralInstance) => indexOfGeneral(state, g)), 'use', {
        liuchen_qinwang_target_index: targetIdx,
    })
    addLog(state, `【${getGeneralName(general)}】发动【勤王】`)
}) as any)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, LIUCHEN_QINWANG, ((state: GameState, general: GeneralInstance, pending: any, data: any) => {
    const ctx = pendingCtx(pending) as any
    state.pendingResponseQueue.shift()
    const owner = state.generals[Number(ctx.liuchen_qinwang_owner_index ?? -1)]
    if (!owner?.alive) return
    const stage = String(ctx.liuchen_qinwang_stage ?? 'use')
    const rest = ((ctx.liuchen_qinwang_allies as number[] | undefined) ?? []).slice()
    if (String(data.action ?? '') === 'play') {
        const slash = general.hand.find((c: Card) => c.name === BasicCardName.ATTACK)
        if (slash) {
            general.hand.splice(general.hand.indexOf(slash), 1)
            state.discard.push(slash)
            drawToHand(state, general, 1)
            addLog(state, `【${getGeneralName(general)}】为【${getGeneralName(owner)}】【勤王】打出${cardFullName(slash)}，摸一张牌`)
            if (stage === 'use') {
                const targetIdx = Number(ctx.liuchen_qinwang_target_index ?? -1)
                const target = state.generals[targetIdx]
                if (target?.alive) {
                    engineDeps().useVirtualSlash(state, owner, targetIdx, { label: '（勤王）' })
                }
            } else if (stage === 'duel') {
                const opponentIdx = Number(ctx.liuchen_qinwang_opponent_index ?? -1)
                const nextRequired = Number(ctx.liuchen_qinwang_next_required ?? 1)
                state.pendingResponseQueue.unshift({
                    type: ResponseType.ATTACK_DUEL,
                    targetGeneralIndex: opponentIdx,
                    context: {
                        initiatorGeneralIndex: ctx.liuchen_qinwang_initiator_index,
                        duelTargetIndex: ctx.liuchen_qinwang_duel_target_index,
                        requiredAttacks: nextRequired,
                        attacksReceived: 0,
                        duelCardId: ctx.liuchen_qinwang_duel_card_id,
                    },
                })
            }
            return
        }
    }
    qinwangAskNext(state, owner, rest, stage as 'use' | 'duel', {
        liuchen_qinwang_target_index: ctx.liuchen_qinwang_target_index,
        liuchen_qinwang_opponent_index: ctx.liuchen_qinwang_opponent_index,
        liuchen_qinwang_next_required: ctx.liuchen_qinwang_next_required,
        liuchen_qinwang_initiator_index: ctx.liuchen_qinwang_initiator_index,
        liuchen_qinwang_duel_target_index: ctx.liuchen_qinwang_duel_target_index,
        liuchen_qinwang_duel_card_id: ctx.liuchen_qinwang_duel_card_id,
    })
}) as any)

/** 供 duel-response 使用：主公在决斗需要打出【杀】时发动【勤王】的起始入口 */
export function startQinwangDuel(state: GameState, owner: GeneralInstance, nextRequired: number, ctx: any): boolean {
    const allies = qinwangAllies(state, owner)
    if (allies.length === 0) return false
    qinwangAskNext(state, owner, allies.map((g: GeneralInstance) => indexOfGeneral(state, g)), 'duel', {
        liuchen_qinwang_opponent_index: ctx.opponentIdx,
        liuchen_qinwang_next_required: nextRequired,
        liuchen_qinwang_initiator_index: ctx.initiatorGeneralIndex,
        liuchen_qinwang_duel_target_index: ctx.duelTargetIdx,
        liuchen_qinwang_duel_card_id: ctx.duelCardId,
    })
    return true
}

// ═════════════════════════════════════════════════════════════
// 兴衰（界曹叡）：限定技，进入濒死时其他魏势力角色选择是否令其回复体力
// ═════════════════════════════════════════════════════════════
function xingshuaiAskNext(
    state: GameState,
    owner: GeneralInstance,
    rest: number[],
    payers: number[],
): void {
    if (rest.length === 0) {
        // 濒死结算结束后结算：把伤害排在当前队列末尾，等求桃/自救询问走完再执行
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: indexOfGeneral(state, owner),
            context: {
                skillId: CAORUI_XINGSHUAI,
                skillName: '兴衰',
                description: '兴衰：选择令你回复体力的角色于此次濒死结算结束后各受到1点无伤害来源的伤害',
                options: [{ action: 'confirm', label: '结算' }],
                caorui_xingshuai_stage: 'due',
                caorui_xingshuai_payers: payers,
            },
        })
        return
    }
    const idx = rest[0]
    const g = state.generals[idx]
    if (!g?.alive || g === owner) {
        xingshuaiAskNext(state, owner, rest.slice(1), payers)
        return
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: idx,
        context: {
            skillId: CAORUI_XINGSHUAI,
            skillName: '兴衰',
            description: `【${getGeneralName(owner)}】发动【兴衰】：是否令其回复1点体力？（你于此濒死结算结束后受到1点无伤害来源的伤害）`,
            caorui_xingshuai_stage: 'payer',
            caorui_xingshuai_owner_index: indexOfGeneral(state, owner),
            caorui_xingshuai_rest: rest.slice(1),
            caorui_xingshuai_payers: payers,
            options: [
                { action: 'pay', label: '是（令其回复1点体力）' },
                { action: 'decline', label: '否' },
            ],
        },
    })
}

registerDyingQueueHook(95, (state: GameState, target: GeneralInstance) => {
    if (!target.alive || !hasSkill(target, CAORUI_XINGSHUAI)) return
    if (target.usedLimitedSkills.includes(CAORUI_XINGSHUAI)) return
    const weiOthers = state.generals
        .map((g: GeneralInstance, idx: number) => ({ g, idx }))
        .filter(({ g, idx }) => g.alive && idx !== indexOfGeneral(state, target) && kingdomOf(g) === 'wei')
        .map(({ idx }) => idx)
    if (weiOthers.length === 0) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, target),
        context: {
            skillId: CAORUI_XINGSHUAI,
            skillName: '兴衰',
            description: '限定技：令其他魏势力角色选择是否令你回复1点体力',
            caorui_xingshuai_stage: 'activate',
            caorui_xingshuai_wei: weiOthers,
            options: [
                { action: 'confirm', label: '发动【兴衰】' },
                { action: 'decline', label: '不发动' },
            ],
        },
    })
    addLog(state, `【${getGeneralName(target)}】进入濒死，可发动【兴衰】`)
})

registerSkillResponseMatched(ResponseType.SKILL_ACTIVATE_CONFIRM, CAORUI_XINGSHUAI, (p: any) => pendingCtx(p)?.caorui_xingshuai_stage !== 'due', ((state: GameState, general: GeneralInstance, pending: any, data: any) => {
    const ctx = pendingCtx(pending) as any
    state.pendingResponseQueue.shift()
    const owner = state.generals[Number(ctx.caorui_xingshuai_owner_index ?? indexOfGeneral(state, general))]
    const stage = String(ctx.caorui_xingshuai_stage ?? 'activate')
    if (stage === 'activate') {
        if (String(data.action ?? '') === 'decline') return
        if (!owner?.alive) return
        if (owner.usedLimitedSkills.includes(CAORUI_XINGSHUAI)) return
        owner.usedLimitedSkills.push(CAORUI_XINGSHUAI)
        addLog(state, `【${getGeneralName(owner)}】发动限定技【兴衰】`)
        const wei = ((ctx.caorui_xingshuai_wei as number[] | undefined) ?? []).slice()
        xingshuaiAskNext(state, owner, wei, [])
        return
    }
    if (stage === 'payer') {
        const payers = ((ctx.caorui_xingshuai_payers as number[] | undefined) ?? []).slice()
        const rest = ((ctx.caorui_xingshuai_rest as number[] | undefined) ?? []).slice()
        if (!owner?.alive) return
        if (String(data.action ?? '') === 'pay') {
            if (!payers.includes(indexOfGeneral(state, general))) payers.push(indexOfGeneral(state, general))
            recoverHp(state, owner, 1)
            addLog(state, `【${getGeneralName(general)}】响应【兴衰】，令【${getGeneralName(owner)}】回复1点体力`)
        }
        xingshuaiAskNext(state, owner, rest, payers)
    }
}) as any)

registerSkillResponseMatched(ResponseType.SKILL_ACTIVATE_CONFIRM, CAORUI_XINGSHUAI, (p: any) => pendingCtx(p)?.caorui_xingshuai_stage === 'due', ((state: GameState, general: GeneralInstance, pending: any) => {
    const ctx = pendingCtx(pending) as any
    state.pendingResponseQueue.shift()
    const payers = ((ctx.caorui_xingshuai_payers as number[] | undefined) ?? []).slice()
    for (const idx of payers) {
        const g = state.generals[idx]
        if (!g?.alive) continue
        addLog(state, `【${getGeneralName(g)}】因【兴衰】受到1点无伤害来源的伤害`)
        dealDamage(state, null, g, 1, undefined, { noDamageSource: true })
    }
}) as any)

// ═════════════════════════════════════════════════════════════
// 助势（曹髦 / SP曹髦）：其他魏势力角色回合内回复体力时，其可令你摸一张牌
// ═════════════════════════════════════════════════════════════
registerHealHook((state: GameState, target: GeneralInstance, healed: number) => {
    if (healed <= 0 || !target?.alive) return
    if (kingdomOf(target) !== 'wei') return
    const active = state.generals[state.activeGeneralIndex]
    if (active !== target) return // 每名其他魏势力的角色的回合限一次
    for (const lord of state.generals) {
        if (!lord.alive || lord === target) continue
        if (!CAOMAO_ZHUSHI_IDS.some(id => hasSkill(lord, id))) continue
        const usedKey = `caomao_zhushi_${indexOfGeneral(state, lord)}`
        const usedMap = ((target as any).__zhushiUsed ?? {}) as Record<string, number>
        if (usedMap[usedKey] !== undefined && usedMap[usedKey] === (state.turnSerial ?? 0)) continue
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: indexOfGeneral(state, target),
            context: {
                skillId: 'caomao_zhushi',
                skillName: '助势',
                description: `你回复了体力：是否令主公【${getGeneralName(lord)}】摸一张牌？`,
                options: [
                    { action: 'confirm', label: '发动' },
                    { action: 'decline', label: '不发动' },
                ],
                caomao_zhushi_lord_index: indexOfGeneral(state, lord),
                caomao_zhushi_target_index: indexOfGeneral(state, target),
            },
        })
        addLog(state, `【${getGeneralName(target)}】回复体力，可发动【助势】令【${getGeneralName(lord)}】摸一张牌`)
    }
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'caomao_zhushi', ((state: GameState, general: GeneralInstance, pending: any, data: any) => {
    const ctx = pendingCtx(pending) as any
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') === 'decline') return
    const lord = state.generals[Number(ctx.caomao_zhushi_lord_index ?? -1)]
    const target = state.generals[Number(ctx.caomao_zhushi_target_index ?? indexOfGeneral(state, general))]
    if (!lord?.alive || !target?.alive) return
    if (!CAOMAO_ZHUSHI_IDS.some(id => hasSkill(lord, id))) return
    const usedMap = (((target as any).__zhushiUsed ?? {}) as Record<string, number>)
    const usedKey = `caomao_zhushi_${indexOfGeneral(state, lord)}`
    if (usedMap[usedKey] !== undefined && usedMap[usedKey] === (state.turnSerial ?? 0)) return
    usedMap[usedKey] = state.turnSerial ?? 0
    ;(target as any).__zhushiUsed = usedMap
    const drawn = drawToHand(state, lord, 1)
    addLog(state, `【${getGeneralName(target)}】【助势】：【${getGeneralName(lord)}】摸${drawn.length}张牌`)
}) as any)

// ═════════════════════════════════════════════════════════════
// 制霸（孙策 / 界孙策）：其他吴势力角色出牌阶段限一次，使用【杀】结算后可交给主公并令其摸牌
// ═════════════════════════════════════════════════════════════
function findZhibaLord(state: GameState, user: GeneralInstance): GeneralInstance | undefined {
    return state.generals.find((g: GeneralInstance) => g.alive && g !== user
        && SUNCE_ZHiba_IDS.some(id => hasSkill(g, id)))
}

registerSlashSettledHook((state: GameState, card: Card) => {
    const userIdx = (card as any).__hejiUser ?? (card as any).usedByIndex
    const user = userIdx === undefined ? undefined : state.generals[Number(userIdx)]
    if (!user?.alive || kingdomOf(user) !== 'wu') return
    if (state.turnPhase !== TurnPhase.ACTION || state.generals[state.activeGeneralIndex] !== user) return
    const lord = findZhibaLord(state, user)
    if (!lord) return
    const phaseKey = currentPhaseKey(state)
    if ((user as any).sunceZhibaPhaseKey === phaseKey) return
    const discardIdx = state.discard.findIndex((c: Card) => c.id === card.id)
    if (discardIdx < 0) return
    ;(user as any).sunceZhibaPhaseKey = phaseKey
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, user),
        context: {
            skillId: 'sunce_zhiba',
            skillName: '制霸',
            description: `是否将此【杀】交给主公【${getGeneralName(lord)}】？`,
            sunce_zhiba_stage: 'giver',
            sunce_zhiba_lord_index: indexOfGeneral(state, lord),
            sunce_zhiba_slash_id: card.id,
            options: [
                { action: 'give', label: '交给主公' },
                { action: 'decline', label: '不发动' },
            ],
        },
    })
    addLog(state, `【${getGeneralName(user)}】使用【杀】结算结束，可发动【制霸】`)
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'sunce_zhiba', ((state: GameState, general: GeneralInstance, pending: any, data: any) => {
    const ctx = pendingCtx(pending) as any
    state.pendingResponseQueue.shift()
    const stage = String(ctx.sunce_zhiba_stage ?? 'giver')
    if (stage === 'giver') {
        if (String(data.action ?? '') === 'decline') return
        const lord = state.generals[Number(ctx.sunce_zhiba_lord_index ?? -1)]
        const slashId = String(ctx.sunce_zhiba_slash_id ?? '')
        if (!lord?.alive) return
        const i = state.discard.findIndex((c: Card) => c.id === slashId)
        if (i < 0) return
        const card = state.discard.splice(i, 1)[0]
        lord.hand.push(card)
        addLog(state, `【${getGeneralName(general)}】【制霸】将此${cardFullName(card)}交给【${getGeneralName(lord)}】`)
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: indexOfGeneral(state, lord),
            context: {
                skillId: 'sunce_zhiba',
                skillName: '制霸',
                description: `是否令【${getGeneralName(general)}】摸一张牌？`,
                sunce_zhiba_stage: 'lord_draw',
                sunce_zhiba_user_index: indexOfGeneral(state, general),
                options: [
                    { action: 'confirm', label: '令其摸一张牌' },
                    { action: 'decline', label: '不摸牌' },
                ],
            },
        })
        return
    }
    if (stage === 'lord_draw') {
        if (String(data.action ?? '') === 'decline') return
        const user = state.generals[Number(ctx.sunce_zhiba_user_index ?? -1)]
        if (!user?.alive) return
        const drawn = drawToHand(state, user, 1)
        addLog(state, `【${getGeneralName(general)}】【制霸】令【${getGeneralName(user)}】摸${drawn.length}张牌`)
    }
}) as any)

// ═════════════════════════════════════════════════════════════
// 黄天（界张角）：其他群势力角色出牌阶段限一次，交给主公一张【闪】或【闪电】
// ═════════════════════════════════════════════════════════════
function findHuangtianLord(state: GameState, actor: GeneralInstance): GeneralInstance | undefined {
    return state.generals.find((g: GeneralInstance) => g.alive && g !== actor
        && hasSkill(g, ZHANGJIAO_HUANGTIAN))
}

function huangtianEligibleCards(general: GeneralInstance): Card[] {
    return general.hand.filter((c: Card) => c.name === BasicCardName.DODGE || c.name === TrickCardName.LIGHTNING)
}

function doHuangtianGive(state: GameState, giver: GeneralInstance, lord: GeneralInstance, cardId: string): { error: string } | void {
    const i = giver.hand.findIndex((c: Card) => c.id === cardId
        && (c.name === BasicCardName.DODGE || c.name === TrickCardName.LIGHTNING))
    if (i < 0) return { error: '手牌中没有【闪】或【闪电】' }
    const phaseKey = currentPhaseKey(state)
    if ((giver as any).zhangjiaoHuangtianPhaseKey === phaseKey) return { error: '本阶段已发动过【黄天】' }
    ;(giver as any).zhangjiaoHuangtianPhaseKey = phaseKey
    const card = giver.hand.splice(i, 1)[0]
    lord.hand.push(card)
    addLog(state, `【${getGeneralName(giver)}】发动【黄天】，将${cardFullName(card)}交给【${getGeneralName(lord)}】`)
}

registerSkillUseCase(ZHANGJIAO_HUANGTIAN, ((a: any) => {
    const { state, general, data } = a
    if (!general?.alive) return { error: '角色已阵亡' }
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '现在不是出牌阶段' }
    if (kingdomOf(general) !== 'qun') return { error: '只有群势力角色可以发动【黄天】' }
    const lord = findHuangtianLord(state, general)
    if (!lord) return { error: '没有拥有【黄天】的群势力主公' }
    const cards = huangtianEligibleCards(general)
    if (cards.length === 0) return { error: '手牌中没有【闪】或【闪电】' }
    const directCardId = (data as any)?.extra?.cardId ?? (data?.cardIds as string[] | undefined)?.[0]
    if (directCardId) return doHuangtianGive(state, general, lord, String(directCardId))
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: ZHANGJIAO_HUANGTIAN,
            skillName: '黄天',
            description: `选择一张牌交给主公【${getGeneralName(lord)}】`,
            options: cards.map((c: Card) => ({
                action: `card:${c.id}`,
                label: `交给【${getGeneralName(lord)}】${cardFullName(c)}`,
            })),
            zhangjiao_jie_huangtian_lord_index: indexOfGeneral(state, lord),
        },
    })
}) as any)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ZHANGJIAO_HUANGTIAN, ((state: GameState, general: GeneralInstance, pending: any, data: any) => {
    const ctx = pendingCtx(pending) as any
    const action = String(data.action ?? '')
    state.pendingResponseQueue.shift()
    if (!action.startsWith('card:')) return
    const lord = state.generals[Number(ctx.zhangjiao_jie_huangtian_lord_index ?? -1)]
    if (!lord?.alive) return
    doHuangtianGive(state, general, lord, action.slice('card:'.length))
}) as any)

// ═════════════════════════════════════════════════════════════
// 暴虐（界董卓）：其他群势力角色造成伤害后，可判定，♠主公回复1点体力
// ═════════════════════════════════════════════════════════════
registerDamageAftershock('afterDamageSettled', 61, ({ state, attacker, amount }: any) => {
    if (!attacker?.alive || amount <= 0) return
    if (kingdomOf(attacker) !== 'qun') return
    const lord = state.generals.find((g: GeneralInstance) => g.alive && g !== attacker
        && hasSkill(g, 'dongzhuo_baonue'))
    if (!lord) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, attacker),
        context: {
            skillId: 'dongzhuo_baonue',
            skillName: '暴虐',
            description: `是否发动【暴虐】进行判定？（判定为♠️则主公【${getGeneralName(lord)}】回复1点体力）`,
            options: [
                { action: 'confirm', label: '发动判定' },
                { action: 'decline', label: '不发动' },
            ],
            dongzhuo_baonue_lord_index: indexOfGeneral(state, lord),
        },
    })
    addLog(state, `【${getGeneralName(attacker)}】造成伤害后，可发动【暴虐】进行判定`)
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'dongzhuo_baonue', ((state: GameState, general: GeneralInstance, pending: any, data: any) => {
    const ctx = pendingCtx(pending) as any
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') === 'decline') return
    const lord = state.generals[Number(ctx.dongzhuo_baonue_lord_index ?? -1)]
    if (!lord?.alive) return
    performSkillJudge(state, general, 'baonue', '暴虐', {
        dongzhuo_baonue_lord_index: indexOfGeneral(state, lord),
    })
}) as any)

/** resolveSkillJudge 的暴虐判定结算（由 judge.ts 调用，避免技能包反向依赖） */
export function resolveBaonueJudge(
    state: GameState,
    judgeSuit: CardSuit,
    extraContext: Record<string, any>,
): void {
    const lord = state.generals[Number(extraContext.dongzhuo_baonue_lord_index ?? -1)]
    if (!lord?.alive) return
    if (judgeSuit === CardSuit.SPADE) {
        const healed = recoverHp(state, lord, 1)
        addLog(state, `【${getGeneralName(lord)}】【暴虐】判定为♠️，回复${healed}点体力`)
    } else {
        addLog(state, `【${getGeneralName(lord)}】【暴虐】判定不为♠️，不回复体力`)
    }
}