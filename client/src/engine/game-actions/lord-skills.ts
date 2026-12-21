/**
 * 乱斗主公技补充：
 * - 举才（界曹丕）：其他魏势力角色跳过阶段或回合时，可令主公摸一张牌。
 * - 激将（刘备 / 界刘备）：回合结束时若本回合未使用过【杀】，可选一名其他蜀势力角色使用一张【杀】。
 * - 任能（孙权 / 孙权-竞 / SP孙权）：其他吴势力角色的出牌阶段，可将装备区一张牌交给主公。
 */
import {
    BasicCardName,
    Card,
    EquipSlot,
    GameState,
    GeneralInstance,
    ResponseType,
    TurnPhase,
} from 'sgsoffline-shared'
import { addLog, getAttackRange } from '../game-state'
import { drawCards } from '../deck'
import { getGeneralName } from '../generals'
import { cardFullName } from '../card-utils'
import { pendingCtx } from '../pending-context'
import {
    detachCardFromHandOrEquip,
    hasSkill,
    hasWushuangSkill,
    indexOfGeneral,
    kingdomOf,
} from './base'
import { triggerNishou } from './damage'
import { registerSkillResponse } from '../skill-registry'
import { registerSkillUseCase } from './use-case-registry'

export const CAOPI_JUCAI_IDS = ['caopi_jie_jucai']
export const LIUBEI_JIJIANG_IDS = ['liubei_jijiang', 'liubei_jie_jijiang']
export const SUNQUAN_RENNENG_IDS = ['sunquan_renneng', 'sunquan_jing_renneng', 'sunquan_sp_renneng']
export const SUNQUAN_RENNENG_SKILL = 'sunquan_renneng'

type SkipKind = 'phase' | 'turn'

/**
 * 举才：其他魏势力角色跳过阶段或回合时，询问其是否令拥有【举才】的主公摸一张牌。
 */
export function notifyLordJucaiOnSkip(state: GameState, skipper: GeneralInstance, kind: SkipKind): void {
    if (!skipper?.alive) return
    if (kingdomOf(skipper) !== 'wei') return
    for (const lord of state.generals) {
        if (!lord.alive || lord === skipper) continue
        if (!CAOPI_JUCAI_IDS.some(id => hasSkill(lord, id))) continue
        const lordIdx = indexOfGeneral(state, lord)
        const skipperIdx = indexOfGeneral(state, skipper)
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: skipperIdx,
            context: {
                skillId: 'caopi_jie_jucai',
                skillName: '举才',
                description: `你跳过了${kind === 'turn' ? '回合' : '阶段'}：是否令主公【${getGeneralName(lord)}】摸一张牌？`,
                options: [
                    { action: 'confirm', label: '发动' },
                    { action: 'decline', label: '不发动' },
                ],
                caopi_jie_jucai_lord_index: lordIdx,
            },
        })
        addLog(state, `【${getGeneralName(skipper)}】跳过${kind === 'turn' ? '回合' : '阶段'}，可发动【举才】令【${getGeneralName(lord)}】摸一张牌`)
    }
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'caopi_jie_jucai', ((state: GameState, general: GeneralInstance, pending: any, data: any) => {
    const ctx = pendingCtx(pending) as any
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') === 'decline') return
    const lord = state.generals[Number(ctx.caopi_jie_jucai_lord_index ?? -1)]
    if (!lord?.alive) return
    const drawn = drawCards(state, 1)
    lord.hand.push(...drawn)
    addLog(state, `【${getGeneralName(general)}】【举才】：【${getGeneralName(lord)}】摸${drawn.length}张牌`)
}) as any)

// ═════════════════════════════════════════════════════════════
// 激将（刘备 / 界刘备）：回合结束时，若本回合未使用过【杀】，
// 可选择一名其他蜀势力角色，其可以使用一张【杀】。
// ═════════════════════════════════════════════════════════════

const JIJIANG_RESPONSE_SKILL = 'liubei_jijiang'

function otherAliveShu(state: GameState, lord: GeneralInstance): GeneralInstance[] {
    return state.generals.filter(g => g.alive && g !== lord && kingdomOf(g) === 'shu')
}

function slashUsableVictims(state: GameState, user: GeneralInstance): GeneralInstance[] {
    return state.generals.filter(g => g.alive && g !== user
        && getAttackRange(user, g, state.generals).inRange)
}

/** 回合结束时询问是否发动【激将】（由 turn-end-phase 调用） */
export function maybeJijiangEndPhase(state: GameState, general: GeneralInstance): void {
    if (!general.alive) return
    if (!LIUBEI_JIJIANG_IDS.some(id => hasSkill(general, id))) return
    if ((state.slashUsedThisTurn ?? 0) > 0) return
    const targets = otherAliveShu(state, general)
    if (targets.length === 0) return
    if (state.pendingResponseQueue.some(p => pendingCtx(p).skillId === JIJIANG_RESPONSE_SKILL
        && p.context?.liubei_jijiang_stage === 'owner')) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: JIJIANG_RESPONSE_SKILL,
            skillName: '激将',
            description: '本回合未使用过【杀】：选择一名其他蜀势力角色，其可以使用一张【杀】？',
            endPhaseSkill: true,
            liubei_jijiang_stage: 'owner',
            options: [
                ...targets.map(t => ({
                    action: `target:${indexOfGeneral(state, t)}`,
                    label: `令【${getGeneralName(t)}】使用一张【杀】`,
                })),
                { action: 'decline', label: '不发动' },
            ],
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【激将】`)
}

function askJijiangAllySlash(
    state: GameState,
    owner: GeneralInstance,
    ally: GeneralInstance,
): void {
    const slash = ally.hand.find((c: Card) => c.name === BasicCardName.ATTACK)
    if (!slash) {
        addLog(state, `【${getGeneralName(ally)}】没有【杀】，【激将】无法令其使用【杀】`)
        return
    }
    const victims = slashUsableVictims(state, ally)
    if (victims.length === 0) {
        addLog(state, `【${getGeneralName(ally)}】攻击范围内没有合法目标，【激将】无法令其使用【杀】`)
        return
    }
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, ally),
        context: {
            skillId: JIJIANG_RESPONSE_SKILL,
            skillName: '激将',
            description: `主公【${getGeneralName(owner)}】发动【激将】：你可以使用一张【杀】`,
            liubei_jijiang_stage: 'ally_use',
            liubei_jijiang_owner_index: indexOfGeneral(state, owner),
            liubei_jijiang_slash_card_id: slash.id,
            options: [
                ...victims.map(v => ({
                    action: `slash:${indexOfGeneral(state, v)}`,
                    label: `对【${getGeneralName(v)}】使用${cardFullName(slash)}`,
                })),
                { action: 'skip', label: '不使用【杀】' },
            ],
        },
    })
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, JIJIANG_RESPONSE_SKILL, ((state: GameState, general: GeneralInstance, pending: any, data: any) => {
    const ctx = pendingCtx(pending) as any
    const action = String(data.action ?? '')
    const stage = String(ctx.liubei_jijiang_stage ?? '')
    if (stage === 'owner') {
        state.pendingResponseQueue.shift()
        if (action === 'decline' || !action.startsWith('target:')) return
        const owner = general
        const allyIdx = Number(action.slice('target:'.length))
        const ally = state.generals[allyIdx]
        if (!ally?.alive || ally === owner || kingdomOf(ally) !== 'shu') return
        addLog(state, `【${getGeneralName(owner)}】发动【激将】，选择【${getGeneralName(ally)}】`)
        askJijiangAllySlash(state, owner, ally)
        return
    }
    if (stage === 'ally_use') {
        state.pendingResponseQueue.shift()
        const ally = general
        const owner = state.generals[Number(ctx.liubei_jijiang_owner_index ?? -1)]
        if (!owner?.alive || !action.startsWith('slash:')) return
        const victimIdx = Number(action.slice('slash:'.length))
        const victim = state.generals[victimIdx]
        const slashId = String(ctx.liubei_jijiang_slash_card_id ?? '')
        const slash = ally.hand.find(c => c.id === slashId && c.name === BasicCardName.ATTACK)
        if (!victim?.alive || !slash) return
        const allyIdx = indexOfGeneral(state, ally)
        ally.hand.splice(ally.hand.indexOf(slash), 1)
        state.discard.push(slash)
        addLog(state, `【${getGeneralName(ally)}】因主公【${getGeneralName(owner)}】【激将】，对【${getGeneralName(victim)}】使用${cardFullName(slash)}`)
        state.pendingResponseQueue.unshift({
            type: ResponseType.DODGE,
            targetGeneralIndex: victimIdx,
            context: {
                attackerGeneralIndex: allyIdx,
                requiredDodges: hasWushuangSkill(ally) ? 2 : 1,
                dodgesReceived: 0,
                attackCard: slash,
            },
        })
        return
    }
}) as any)

// ═════════════════════════════════════════════════════════════
// 任能（孙权 / 孙权-竞 / SP孙权）：其他吴势力角色的出牌阶段，
// 其可以将装备区的一张牌交给主公。
// ═════════════════════════════════════════════════════════════

function findRennengLord(state: GameState, actor: GeneralInstance): GeneralInstance | undefined {
    return state.generals.find(g => g.alive && g !== actor
        && SUNQUAN_RENNENG_IDS.some(id => hasSkill(g, id)))
}

function equipSlotOptions(general: GeneralInstance): { slot: EquipSlot; card: Card }[] {
    const out: { slot: EquipSlot; card: Card }[] = []
    for (const slot of Object.values(EquipSlot)) {
        const card = general.equip[slot]
        if (card) out.push({ slot, card })
    }
    return out
}

function giveEquipToLord(
    state: GameState,
    giver: GeneralInstance,
    lord: GeneralInstance,
    slot: string,
): { error: string } | void {
    const card = giver.equip[slot as EquipSlot]
    if (!card) return { error: '装备区没有所选牌' }
    const detached = detachCardFromHandOrEquip(state, giver, card.id)
    if (!detached || 'error' in detached) return detached
    triggerNishou(state, giver, detached)
    lord.hand.push(detached)
    addLog(state, `【${getGeneralName(giver)}】发动【任能】，将装备区的${cardFullName(detached)}交给【${getGeneralName(lord)}】`)
}

export const SUNQUAN_RENNENG = SUNQUAN_RENNENG_SKILL

registerSkillUseCase(SUNQUAN_RENNENG_SKILL, ((a: any) => {
    const { state, general, data } = a
    if (!general?.alive) return { error: '角色已阵亡' }
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '现在不是出牌阶段' }
    if (kingdomOf(general) !== 'wu') return { error: '只有吴势力角色可以发动【任能】' }
    const lord = findRennengLord(state, general)
    if (!lord) return { error: '没有拥有【任能】的吴势力主公' }
    const options = equipSlotOptions(general)
    if (options.length === 0) return { error: '装备区没有牌' }
    const extra = (data as any)?.extra ?? {}
    const directSlot = extra?.equipSlot as string | undefined
    if (directSlot) return giveEquipToLord(state, general, lord, directSlot)
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: SUNQUAN_RENNENG_SKILL,
            skillName: '任能',
            description: `选择装备区一张牌交给主公【${getGeneralName(lord)}】`,
            options: options.map(({ slot, card }) => ({
                action: `slot:${slot}`,
                label: `交给【${getGeneralName(lord)}】${cardFullName(card)}`,
            })),
            sunquan_renneng_lord_index: indexOfGeneral(state, lord),
        },
    })
}) as any)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, SUNQUAN_RENNENG_SKILL, ((state: GameState, general: GeneralInstance, pending: any, data: any) => {
    const ctx = pendingCtx(pending) as any
    const action = String(data.action ?? '')
    state.pendingResponseQueue.shift()
    if (!action.startsWith('slot:')) return
    const lord = state.generals[Number(ctx.sunquan_renneng_lord_index ?? -1)]
    if (!lord?.alive) return
    giveEquipToLord(state, general, lord, action.slice('slot:'.length))
}) as any)

export const LORD_SKILLS_REGISTERED = ['caopi_jie_jucai', 'liubei_jijiang', 'liubei_jie_jijiang', ...SUNQUAN_RENNENG_IDS]