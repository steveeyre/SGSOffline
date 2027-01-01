import { enterDiscardPile } from './card-loss-hooks'
/**
 * 乱斗池武将：
 *  - SP张飞（4 体力 / 蜀 / 男）：暴喝、虚势
 *  - 星孙尚香（3 体力 / 吴 / 女）：闺忌、骄豪
 * 【影】牌工厂与暴喝记账在 shadow-cards.ts。
 */
import {
    BasicCardName, CardCategory, CardSuit, EquipSlot, EQUIP_SLOT_ORDER,
    ResponseType, TurnPhase, type Card, type GameState, type GeneralInstance,
} from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralById, getGeneralName } from '../generals'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { skillPendingCtx } from '../pending-context'
import { hasSkill, indexOfGeneral, currentPhaseKey } from './base'
import { getAttackRange } from '../game-state'
import { askChooseTarget } from './damage'
import { gainShadowCards, noteBaoheSlashDodged, clearBaoheCard } from './shadow-cards'
import { registerSlashDodgedHook } from '../rule-hooks'
import { handleSlashUse } from './card-play'
import { askPickCard } from './skill-primitives'
import { resolveSkillX } from './skill-x'

export const ZHANGFEI_SP_BAOHE = 'zhangfei_sp_baohe'
export const ZHANGFEI_SP_XUSHI = 'zhangfei_sp_xushi'
export const SUNSHANGXIANG_XING_GUIJI = 'sunshangxiang_xing_guiji'
export const SUNSHANGXIANG_XING_JIAOHAO = 'sunshangxiang_xing_jiaohao'

const BAOHE_CONFIRM = 'zhangfei_sp_baohe_confirm'
const BAOHE_PICK = 'zhangfei_sp_baohe_pick'
const GUIJI_TARGET = 'sunshangxiang_xing_guiji_target'
const GUIJI_BACK = 'sunshangxiang_xing_guiji_back'

let resumeActionEnd: ((state: GameState, general: GeneralInstance) => void) | undefined
export function initZhangfeiSpSkills(deps: { resumeActionEnd: (state: GameState, general: GeneralInstance) => void }): void {
    resumeActionEnd = deps.resumeActionEnd
}

function resumeEnd(state: GameState, actor: GeneralInstance): void {
    if (resumeActionEnd) resumeActionEnd(state, actor)
    // 若未注入（单测直接调用时），保留挂起队列供后续驱动
}

function countEmptySlots(general: GeneralInstance): number {
    let empty = 0
    for (const slot of EQUIP_SLOT_ORDER) {
        if (!general.equip[slot]) empty += 1
    }
    return empty
}

// ═════════════════════ 暴喝（出牌阶段结束时） ═════════════════════

export function maybeBaoheEnd(state: GameState, actor: GeneralInstance): boolean {
    // 任意角色出牌阶段结束时：存活且拥有暴喝、至少有两张牌的SP张飞可发动
    const zf = state.generals.find(g => g.alive && hasSkill(g, ZHANGFEI_SP_BAOHE) && (g.hand.length + Object.values(g.equip).filter(Boolean).length) >= 2)
    if (!zf) return false
    if (zf.baoheEndKey === currentPhaseKey(state)) return false
    zf.baoheEndKey = currentPhaseKey(state)
    const zfIdx = indexOfGeneral(state, zf)
    const targets = state.generals
        .map((g, idx) => ({ g, idx }))
        .filter(({ g, idx }) => g.alive && idx !== zfIdx && getAttackRange(g, actor, state.generals).inRange)
        .map(({ idx }) => idx)
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: zfIdx,
        context: {
            skillId: BAOHE_CONFIRM,
            skillName: '暴喝',
            description: `【${getGeneralName(actor)}】的出牌阶段结束时：弃置两张牌，视为对其攻击范围内包含其的角色使用一张无距离限制的【杀】？`,
            options: [{ action: 'yes', label: '发动暴喝' }, { action: 'decline', label: '不发动' }],
            zhangfei_sp_baohe_actor: indexOfGeneral(state, actor),
            zhangfei_sp_baohe_targets: targets,
            zhangfei_sp_baohe_resumeActor: indexOfGeneral(state, actor),
        },
    })
    addLog(state, `【${getGeneralName(zf)}】可发动【暴喝】（【${getGeneralName(actor)}】的出牌阶段结束时）`)
    return true
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, BAOHE_CONFIRM, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, ZHANGFEI_SP_BAOHE)
    state.pendingResponseQueue.shift()
    const actor = state.generals[ctx.zhangfei_sp_baohe_resumeActor ?? ctx.zhangfei_sp_baohe_actor ?? -1]
    if (String(data.action ?? '') !== 'yes') {
        if (actor) resumeEnd(state, actor)
        return
    }
    // 弃置哪两张牌由 SP张飞本人选择（手牌或装备），不再由引擎按手牌顺序自动弃
    const pool = [
        ...general.hand,
        ...EQUIP_SLOT_ORDER.map(s => general.equip[s]).filter((c): c is Card => !!c),
    ]
    if (pool.length < 2) {
        if (actor) resumeEnd(state, actor)
        return
    }
    askPickCard(state, general, BAOHE_PICK, '暴喝', '选择弃置两张牌以发动【暴喝】', {
        count: 2,
        minCount: 2,
        candidateCardIds: pool.map(c => c.id),
        extra: {
            zhangfei_sp_baohe_actor: ctx.zhangfei_sp_baohe_actor,
            zhangfei_sp_baohe_targets: ctx.zhangfei_sp_baohe_targets,
            zhangfei_sp_baohe_resumeActor: ctx.zhangfei_sp_baohe_resumeActor,
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, BAOHE_PICK, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, ZHANGFEI_SP_BAOHE)
    const ids = [...new Set((data.cardIds as string[] | undefined) ?? [])]
    if (ids.length !== 2) return { error: '请选择两张牌' }
    const allowed = ctx.candidateCardIds ?? []
    if (ids.some(id => !allowed.includes(id))) return { error: '请选择手牌或装备区里的牌' }
    state.pendingResponseQueue.shift()
    const actor = state.generals[ctx.zhangfei_sp_baohe_resumeActor ?? ctx.zhangfei_sp_baohe_actor ?? -1]
    if (!general.alive) {
        if (actor) resumeEnd(state, actor)
        return
    }
    const discarded: Card[] = []
    for (const id of ids) {
        const hi = general.hand.findIndex(c => c.id === id)
        if (hi >= 0) {
            discarded.push(general.hand.splice(hi, 1)[0])
            continue
        }
        for (const slot of EQUIP_SLOT_ORDER) {
            if (general.equip[slot]?.id === id) {
                discarded.push(general.equip[slot]!)
                general.equip[slot] = undefined
                break
            }
        }
    }
    enterDiscardPile(state, ...discarded)
    addLog(state, `【${getGeneralName(general)}】【暴喝】弃置${discarded.map(c => `【${c.isShadow ? '影' : c.name}】`).join('')}`)
    const targets = (ctx.zhangfei_sp_baohe_targets ?? [])
        .map(i => state.generals[i])
        .filter((g): g is GeneralInstance => !!g && g.alive)
    if (targets.length === 0) {
        if (actor) resumeEnd(state, actor)
        return
    }
    const virtualSlash: Card = {
        id: `baohe_slash_${state.turnSerial}_${indexOfGeneral(state, general)}`,
        suit: CardSuit.SPADE, value: 1, category: CardCategory.BASIC, name: BasicCardName.ATTACK,
        nature: 'normal', virtual: true,
    }
    handleSlashUse(state, general, virtualSlash, -1, targets, false)
    if (actor) resumeEnd(state, actor)
}) as ResponseHandler)
// 闪避响应后记录，供伤害结算读取
registerSlashDodgedHook((state, _attacker, target, card) => {
    if (!card || !card.id.startsWith('baohe_slash_')) return
    noteBaoheSlashDodged(card.id, indexOfGeneral(state, target))
})

// ═════════════════════ 虚势 ═════════════════════

registerSkillHandler(ZHANGFEI_SP_XUSHI, (state, general, data) => {
    if (!hasSkill(general, ZHANGFEI_SP_XUSHI)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) {
        return { error: '只能在你的出牌阶段发动' }
    }
    if (general.xushiUsedPhaseKey === currentPhaseKey(state)) return { error: '本阶段已发动过【虚势】' }
    const cardIds = data.cardIds ?? []
    const targetIndices = data.targetIndices ?? []
    if (cardIds.length === 0) return { error: '请选择要交出的手牌' }
    if (targetIndices.length !== cardIds.length) return { error: '每张牌需指定一名目标角色' }
    const pairs: Array<{ card: Card; target: GeneralInstance }> = []
    for (let i = 0; i < cardIds.length; i++) {
        const card = general.hand.find(c => c.id === cardIds[i])
        const target = state.generals[targetIndices[i]]
        if (!card) return { error: '所选牌不在手牌中' }
        if (!target || !target.alive || target === general) return { error: '请选择合法目标' }
        if (new Set(targetIndices).size !== targetIndices.length) return { error: '每名角色至多获得一张牌' }
        if (new Set(cardIds).size !== cardIds.length) return { error: '不能重复选择同一张牌' }
        pairs.push({ card, target })
    }
    for (const { card, target } of pairs) {
        const idx = general.hand.findIndex(c => c.id === card.id)
        if (idx >= 0) general.hand.splice(idx, 1)
        target.hand.push(card)
        addLog(state, `【${getGeneralName(general)}】【虚势】交给【${getGeneralName(target)}】一张【${card.name === 'attack' ? '杀' : card.name}】`)
    }
    general.xushiUsedPhaseKey = currentPhaseKey(state)
    gainShadowCards(state, general, pairs.length * 2)
    return
})

// ═════════════════════ 闺忌 ═════════════════════

registerSkillHandler(SUNSHANGXIANG_XING_GUIJI, (state, general, data) => {
    if (!hasSkill(general, SUNSHANGXIANG_XING_GUIJI)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) {
        return { error: '只能在你的出牌阶段发动' }
    }
    if (general.guijiUsedTurn === (state.turnSerial ?? 0)) return { error: '本回合已发动过【闺忌】' }
    const tidx = (data.targetIndices ?? [])[0]
    const cands = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && g !== general && getGeneralById(g.generalId)?.gender === 'male' && g.hand.length < general.hand.length)
        .map(({ i }) => i)
    if (tidx === undefined) {
        if (cands.length === 0) return { error: '没有手牌数小于你的男性角色' }
        askChooseTarget(state, general, GUIJI_TARGET, '闺忌', '选择一名手牌数小于你的男性角色交换手牌', cands)
        return
    }
    if (!cands.includes(tidx)) return { error: '目标须为手牌数小于你的男性角色' }
    doSwap(state, general, state.generals[tidx])
    general.guijiUsedTurn = state.turnSerial ?? 0
    const target = state.generals[tidx]
    target.guijiPendingOwnerIdx = indexOfGeneral(state, general)
    addLog(state, `【${getGeneralName(target)}】下个出牌阶段结束时，【${getGeneralName(general)}】可再次与其交换手牌`)
    return
})

function doSwap(state: GameState, owner: GeneralInstance, target: GeneralInstance): void {
    const tmp = owner.hand
    owner.hand = target.hand
    target.hand = tmp
    addLog(state, `【${getGeneralName(owner)}】【闺忌】与【${getGeneralName(target)}】交换手牌`)
}

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, GUIJI_TARGET, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, SUNSHANGXIANG_XING_GUIJI)
    const idx = data.targetIndex as number | undefined
    const cands = ctx.candidateIndices ?? []
    if (idx === undefined || !cands.includes(idx)) return { error: '请选择一名手牌数小于你的男性角色' }
    const target = state.generals[idx]
    if (!target?.alive) return { error: '目标已死亡' }
    state.pendingResponseQueue.shift()
    doSwap(state, general, target)
    general.guijiUsedTurn = state.turnSerial ?? 0
    target.guijiPendingOwnerIdx = indexOfGeneral(state, general)
    addLog(state, `【${getGeneralName(target)}】下个出牌阶段结束时，【${getGeneralName(general)}】可再次与其交换手牌`)
}) as ResponseHandler)

/** 其下个出牌阶段结束时：若场上有对该角色的闺忌待触发，询问其原发动者是否再次交换 */
export function maybeGuijiBackEnd(state: GameState, actor: GeneralInstance): boolean {
    if (actor.guijiBackAskedKey === currentPhaseKey(state)) return false
    const pendingIdx = state.generals.findIndex(g => g.alive && g !== actor && g.guijiPendingOwnerIdx !== undefined && g === actor && hasSkill(g, SUNSHANGXIANG_XING_GUIJI))
    // 找到源发动者：凡是记录了 guijiOwnerIdx 的角色
    const ownerIdx = actor.guijiPendingOwnerIdx
    if (ownerIdx === undefined) return false
    const owner = state.generals[ownerIdx]
    if (!owner || !owner.alive) return false
    actor.guijiBackAskedKey = currentPhaseKey(state)
    actor.guijiPendingOwnerIdx = undefined
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: ownerIdx,
        context: {
            skillId: GUIJI_BACK,
            skillName: '闺忌',
            description: `【${getGeneralName(actor)}】的出牌阶段结束时：是否再次与其交换手牌？`,
            options: [{ action: 'yes', label: '交换手牌' }, { action: 'decline', label: '不交换' }],
            sunshangxiang_xing_guiji_actor: indexOfGeneral(state, actor),
        },
    })
    void pendingIdx
    return true
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, GUIJI_BACK, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, SUNSHANGXIANG_XING_GUIJI)
    state.pendingResponseQueue.shift()
    const actor = state.generals[ctx.sunshangxiang_xing_guiji_actor ?? -1]
    if (String(data.action ?? '') === 'yes' && actor && actor.alive && general.alive) {
        doSwap(state, general, actor)
    }
    if (actor) resumeEnd(state, actor)
}) as ResponseHandler)

// ═════════════════════ 骄豪 ═════════════════════

/** 准备阶段：获得 X 张【影】，X 为空置装备栏数的一半（向上取整） */
export function maybeJiaohaoPrepare(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, SUNSHANGXIANG_XING_JIAOHAO)) return
    const empty = countEmptySlots(general)
    const x = resolveSkillX(state, general, SUNSHANGXIANG_XING_JIAOHAO, 'x', Math.ceil(empty / 2))
    if (x > 0) gainShadowCards(state, general, x)
}

/** 其他角色出牌阶段限一次：将一张手牌中的装备牌置入星孙尚香的装备区 */
registerSkillHandler(SUNSHANGXIANG_XING_JIAOHAO, (state, general, data) => {
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '只能在出牌阶段发动' }
    if (state.activeGeneralIndex === indexOfGeneral(state, general)) return { error: '只有其他角色可以发动【骄豪】' }
    if (general.skillsUsedThisTurn.includes(SUNSHANGXIANG_XING_JIAOHAO)) return { error: '本阶段已发动过【骄豪】' }
    const host = state.generals.find(g => g.alive && hasSkill(g, SUNSHANGXIANG_XING_JIAOHAO))
    if (!host) return { error: '场上没有拥有【骄豪】的角色' }
    const cardId = (data.cardIds ?? [])[0]
    const card = cardId ? general.hand.find(c => c.id === cardId && c.category === CardCategory.EQUIPMENT && c.equipSlot) : undefined
    if (!card) return { error: '请选择一张手牌中的装备牌' }
    const slot = card.equipSlot!
    const hIdx = general.hand.findIndex(c => c.id === card.id)
    general.hand.splice(hIdx, 1)
    const old = host.equip[slot]
    if (old) enterDiscardPile(state, old)
    host.equip[slot] = card
    general.skillsUsedThisTurn.push(SUNSHANGXIANG_XING_JIAOHAO)
    addLog(state, `【${getGeneralName(general)}】发动【骄豪】，将装备牌【${card.name}】置入【${getGeneralName(host)}】的装备区`)
    return
})

// 曝露：点数为 A 的虚拟杀命名清晰，避免与真实牌混淆
void EquipSlot