import { enterDiscardPile } from './card-loss-hooks'
/**
 * 乱斗池：王凌（4 体力 / 魏）秘备；辛宪英（3 体力 / 魏）才鉴 + 诫节。
 *
 * 秘备：出牌阶段限一次，你可以与一名有手牌的其他角色各扣置一张手牌，然后亮出牌堆顶的一张牌，
 *   称为“密”。然后其与你依次选择一项：1.收回并重新扣置一张手牌；2.弃置“密”并重新亮出牌堆顶
 *   的一张牌，称为“密”。然后展示扣置的牌，点数较小者将“密”的点数加到其展示牌上，双方比较大小
 *   后弃置展示牌，若你赢，你摸两张牌，此技能视为未发动。
 * 才鉴：出牌阶段限一次，你可以与一名有手牌的其他角色各扣置一张手牌，然后猜对方扣置牌的牌名；
 *   猜对者获得双方扣置的牌并摸两张牌。
 *   【实现简化（用户确认）】不让对方参与猜牌：直接告知你对方扣置牌的花色、点数、牌名字数，
 *   主方按候选顺序反复猜直到猜中（猜错继续猜，不消耗回合/次数）。
 * 诫节：出牌阶段限一次，选择一名角色并选择一项：直到你的下个回合开始，当其下一次造成/受到伤害后，
 *   其弃置/摸两张牌，你摸一张牌。
 */
import {
    ResponseType, TurnPhase, type GameState, type GeneralInstance, type Card,
} from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { drawCards } from '../deck'
import { cardDisplayName, suitSymbol, valueName } from '../card-utils'
import { cardNameLength, cardNameLengthOf } from '../card-name-length'
import { currentPhaseKey, hasSkill, indexOfGeneral } from './base'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { pendingCtx } from '../pending-context'
import { askPickCard } from './skill-primitives'
import { removeCardFromHandOrEquip } from './damage'
import { registerDamageAftershock } from './damage-aftershock'

export const WANGLING_MIBEI = 'wangling_mibei'
export const XINXIANYING_CAIJIAN = 'xinxianying_caijian'
export const XINXIANYING_JIEJI = 'xinxianying_jieji'

const MB_OWNER_PICK = 'wangling_mibei_owner_pick'
const MB_TARGET_PICK = 'wangling_mibei_target_pick'
const MB_TARGET_CHOICE = 'wangling_mibei_target_choice'
const MB_OWNER_CHOICE = 'wangling_mibei_owner_choice'
const MB_TARGET_RECLAIM = 'wangling_mibei_target_reclaim'
const MB_OWNER_RECLAIM = 'wangling_mibei_owner_reclaim'

const CJ_TARGET = 'xinxianying_caijian_target'
const CJ_OWNER_PICK = 'xinxianying_caijian_owner_pick'
const CJ_TARGET_PICK = 'xinxianying_caijian_target_pick'
const CJ_OWNER_GUESS = 'xinxianying_caijian_owner_guess'

const JJ_TARGET = 'xinxianying_jieji_target'
const JJ_MODE = 'xinxianying_jieji_mode'

function takeHandCard(state: GameState, g: GeneralInstance, id: string): Card | undefined {
    const r = removeCardFromHandOrEquip(state, g, id)
    return 'error' in r ? undefined : r
}

function askTargetFor(
    state: GameState, owner: GeneralInstance, skillId: string, skillName: string, desc: string,
    candidates: number[],
): void {
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, owner),
        context: { skillId, skillName, description: desc, candidateIndices: candidates },
    })
}

// ═════════════════════════ 王凌 · 秘备 ═════════════════════════

const useMibei: Parameters<typeof registerSkillHandler>[1] = (state, general, data) => {
    if (!hasSkill(general, WANGLING_MIBEI)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '只能在出牌阶段发动' }
    if (general.mibeiUsedPhaseKey === currentPhaseKey(state)) return { error: '本阶段已发动过【秘备】' }
    if (general.hand.length === 0) return { error: '你需要有手牌才能发动【秘备】' }
    const tidx = (data.targetIndices ?? [])[0]
    if (tidx !== undefined) {
        const target = state.generals[tidx]
        if (!target?.alive || target === general || target.hand.length === 0) {
            return { error: '请选择一名有手牌的其他角色' }
        }
        startMibei(state, general, tidx)
        return
    }
    const cands = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && g !== general && g.hand.length > 0)
        .map(({ i }) => i)
    if (cands.length === 0) return { error: '没有有手牌的其他角色' }
    askTargetFor(state, general, WANGLING_MIBEI, '秘备', '选择一名有手牌的其他角色', cands)
}
registerSkillHandler(WANGLING_MIBEI, useMibei)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, WANGLING_MIBEI, ((state, general, _p, data) => {
    state.pendingResponseQueue.shift()
    const idx = data.targetIndex
    const target = idx === undefined ? undefined : state.generals[idx]
    if (!target?.alive || target === general || target.hand.length === 0) return { error: '请选择一名有手牌的其他角色' }
    startMibei(state, general, idx!)
}) as ResponseHandler)

function startMibei(state: GameState, owner: GeneralInstance, targetIdx: number): void {
    const target = state.generals[targetIdx]
    owner.mibeiUsedPhaseKey = currentPhaseKey(state)
    state.pendingWanglingMibei = { ownerIdx: indexOfGeneral(state, owner), targetIdx, stage: 'ownerPick' }
    addLog(state, `【${getGeneralName(owner)}】发动【秘备】，与【${getGeneralName(target)}】各扣置一张手牌`)
    askPickCard(state, owner, MB_OWNER_PICK, '秘备', '选择一张手牌扣置（视为“密”的比点牌）', {
        count: 1, mode: 'select', candidateCardIds: owner.hand.map(c => c.id),
        extra: { exactCount: 1, minCount: 1, maxCount: 1 },
    })
}

registerSkillResponse(ResponseType.SKILL_PICK_CARD, MB_OWNER_PICK, ((state, general, _p, data) => {
    const mb = state.pendingWanglingMibei
    if (!mb || mb.ownerCard) return { error: '当前不在扣置阶段' }
    const id = (data.cardIds ?? [])[0] ?? data.cardId ?? ''
    const card = takeHandCard(state, general, id)
    if (!card) return { error: '请选择一张手牌' }
    state.pendingResponseQueue.shift()
    mb.ownerCard = card
    mb.stage = 'targetPick'
    const target = state.generals[mb.targetIdx]
    askPickCard(state, target, MB_TARGET_PICK, '秘备',
        `【${getGeneralName(state.generals[mb.ownerIdx])}】发动【秘备】：选择一张手牌扣置`, {
            count: 1, mode: 'select', candidateCardIds: target.hand.map(c => c.id),
            extra: { exactCount: 1, minCount: 1, maxCount: 1 },
        })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, MB_TARGET_PICK, ((state, general, _p, data) => {
    const mb = state.pendingWanglingMibei
    if (!mb || mb.targetCard) return { error: '当前不在扣置阶段' }
    const id = (data.cardIds ?? [])[0] ?? data.cardId ?? ''
    const card = takeHandCard(state, general, id)
    if (!card) return { error: '请选择一张手牌' }
    state.pendingResponseQueue.shift()
    mb.targetCard = card
    const mi = drawCards(state, 1)[0]
    if (mi) mb.miCard = mi
    mb.stage = 'targetChoice'
    addLog(state, `【秘备】亮出牌堆顶一张牌作为“密”`)
    askMibeiChoice(state, mb.targetIdx, MB_TARGET_CHOICE, '其选择一项：')
}) as ResponseHandler)

function askMibeiChoice(state: GameState, chooserIdx: number, skillId: string, desc: string): void {
    const chooser = state.generals[chooserIdx]
    const options: Array<{ action: string; label: string }> = []
    if (chooser.hand.length > 0) options.push({ action: 'reclaim', label: '收回并重新扣置一张手牌' })
    options.push({ action: 'replace', label: '弃置“密”并重新亮出牌堆顶的一张牌' })
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: chooserIdx,
        context: { skillId, skillName: '秘备', description: desc, options },
    })
}

function discardMi(state: GameState): void {
    const mb = state.pendingWanglingMibei
    if (!mb) return
    if (mb.miCard) enterDiscardPile(state, mb.miCard)
    mb.miCard = undefined
    const next = drawCards(state, 1)[0]
    if (next) mb.miCard = next
    addLog(state, `【秘备】弃置“密”并重新亮出牌堆顶的一张牌作为“密”`)
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, MB_TARGET_CHOICE, ((state, _g, _p, data) => {
    state.pendingResponseQueue.shift()
    const mb = state.pendingWanglingMibei
    if (!mb) return
    const target = state.generals[mb.targetIdx]
    if (data.action === 'reclaim' && target.hand.length > 0 && mb.targetCard) {
        target.hand.push(mb.targetCard)
        mb.targetCard = undefined
        mb.stage = 'targetReclaim'
        askPickCard(state, target, MB_TARGET_RECLAIM, '秘备', '收回并重新扣置一张手牌', {
            count: 1, mode: 'select', candidateCardIds: target.hand.map(c => c.id),
            extra: { exactCount: 1, minCount: 1, maxCount: 1 },
        })
        return
    }
    discardMi(state)
    mb.stage = 'ownerChoice'
    askMibeiChoice(state, mb.ownerIdx, MB_OWNER_CHOICE, '轮到你选择一项：')
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, MB_TARGET_RECLAIM, ((state, general, _p, data) => {
    const mb = state.pendingWanglingMibei
    if (!mb || mb.targetCard) return { error: '当前不在扣置阶段' }
    const id = (data.cardIds ?? [])[0] ?? data.cardId ?? ''
    const card = takeHandCard(state, general, id)
    if (!card) return { error: '请选择一张手牌' }
    state.pendingResponseQueue.shift()
    mb.targetCard = card
    mb.stage = 'ownerChoice'
    askMibeiChoice(state, mb.ownerIdx, MB_OWNER_CHOICE, '轮到你选择一项：')
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, MB_OWNER_CHOICE, ((state, _g, _p, data) => {
    state.pendingResponseQueue.shift()
    const mb = state.pendingWanglingMibei
    if (!mb) return
    const owner = state.generals[mb.ownerIdx]
    if (data.action === 'reclaim' && owner.hand.length > 0 && mb.ownerCard) {
        owner.hand.push(mb.ownerCard)
        mb.ownerCard = undefined
        mb.stage = 'ownerReclaim'
        askPickCard(state, owner, MB_OWNER_RECLAIM, '秘备', '收回并重新扣置一张手牌', {
            count: 1, mode: 'select', candidateCardIds: owner.hand.map(c => c.id),
            extra: { exactCount: 1, minCount: 1, maxCount: 1 },
        })
        return
    }
    discardMi(state)
    revealMibei(state)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, MB_OWNER_RECLAIM, ((state, general, _p, data) => {
    const mb = state.pendingWanglingMibei
    if (!mb || mb.ownerCard) return { error: '当前不在扣置阶段' }
    const id = (data.cardIds ?? [])[0] ?? data.cardId ?? ''
    const card = takeHandCard(state, general, id)
    if (!card) return { error: '请选择一张手牌' }
    state.pendingResponseQueue.shift()
    mb.ownerCard = card
    revealMibei(state)
}) as ResponseHandler)

function revealMibei(state: GameState): void {
    const mb = state.pendingWanglingMibei
    if (!mb) return
    state.pendingWanglingMibei = undefined
    const owner = state.generals[mb.ownerIdx]
    const target = state.generals[mb.targetIdx]
    const oc = mb.ownerCard
    const tc = mb.targetCard
    const mi = mb.miCard
    if (!owner?.alive || !target || !oc || !tc) {
        if (mi) enterDiscardPile(state, mi)
        return
    }
    let ov = oc.value ?? 0
    let tv = tc.value ?? 0
    const miV = mi?.value ?? 0
    addLog(state, `【秘备】展示扣置的牌：${getGeneralName(owner)}的${cardDisplayName(oc)}(${ov})，${getGeneralName(target)}的${cardDisplayName(tc)}(${tv})，“密”点数${miV}`)
    if (ov < tv) ov += miV
    else if (tv < ov) tv += miV
    enterDiscardPile(state, oc, tc)
    if (mi) enterDiscardPile(state, mi)
    if (ov > tv) {
        const drawn = drawCards(state, 2)
        owner.hand.push(...drawn)
        owner.mibeiUsedPhaseKey = undefined
        addLog(state, `【${getGeneralName(owner)}】【秘备】${ov}＞${tv}，获胜摸${drawn.length}张牌，此技能视为未发动`)
    } else {
        addLog(state, `【秘备】${ov}${ov === tv ? '＝' : '＜'}${tv}，未获胜`)
    }
}

// ═════════════════════════ 辛宪英 · 才鉴 ═════════════════════════

const useCaijian: Parameters<typeof registerSkillHandler>[1] = (state, general, data) => {
    if (!hasSkill(general, XINXIANYING_CAIJIAN)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '只能在出牌阶段发动' }
    if (general.skillsUsedThisTurn.includes(XINXIANYING_CAIJIAN)) return { error: '本回合已发动过【才鉴】' }
    if (general.hand.length === 0) return { error: '你需要有手牌才能发动【才鉴】' }
    const tidx = (data.targetIndices ?? [])[0]
    const cands = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && g !== general && g.hand.length > 0)
        .map(({ i }) => i)
    if (tidx === undefined) {
        if (cands.length === 0) return { error: '没有有手牌的其他角色' }
        askTargetFor(state, general, CJ_TARGET, '才鉴', '选择一名有手牌的其他角色', cands)
        return
    }
    if (!cands.includes(tidx)) return { error: '请选择一名有手牌的其他角色' }
    startCaijian(state, general, tidx)
}
registerSkillHandler(XINXIANYING_CAIJIAN, useCaijian)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, CJ_TARGET, ((state, general, _p, data) => {
    state.pendingResponseQueue.shift()
    const idx = data.targetIndex
    const target = idx === undefined ? undefined : state.generals[idx]
    if (!target?.alive || target === general || target.hand.length === 0) return { error: '请选择一名有手牌的其他角色' }
    startCaijian(state, general, idx!)
}) as ResponseHandler)

function startCaijian(state: GameState, owner: GeneralInstance, targetIdx: number): void {
    const target = state.generals[targetIdx]
    owner.skillsUsedThisTurn.push(XINXIANYING_CAIJIAN)
    state.pendingXinxianyingCaijian = { ownerIdx: indexOfGeneral(state, owner), targetIdx, turn: 'owner', round: 0 }
    addLog(state, `【${getGeneralName(owner)}】发动【才鉴】，与【${getGeneralName(target)}】各扣置一张手牌`)
    askPickCard(state, owner, CJ_OWNER_PICK, '才鉴', '选择一张手牌扣置', {
        count: 1, mode: 'select', candidateCardIds: owner.hand.map(c => c.id),
        extra: { exactCount: 1, minCount: 1, maxCount: 1 },
    })
}

registerSkillResponse(ResponseType.SKILL_PICK_CARD, CJ_OWNER_PICK, ((state, general, _p, data) => {
    const cj = state.pendingXinxianyingCaijian
    if (!cj || cj.ownerCard) return { error: '当前不在扣置阶段' }
    const id = (data.cardIds ?? [])[0] ?? data.cardId ?? ''
    const card = takeHandCard(state, general, id)
    if (!card) return { error: '请选择一张手牌' }
    state.pendingResponseQueue.shift()
    cj.ownerCard = card
    const target = state.generals[cj.targetIdx]
    askPickCard(state, target, CJ_TARGET_PICK, '才鉴',
        `【${getGeneralName(state.generals[cj.ownerIdx])}】发动【才鉴】：选择一张手牌扣置`, {
            count: 1, mode: 'select', candidateCardIds: target.hand.map(c => c.id),
            extra: { exactCount: 1, minCount: 1, maxCount: 1 },
        })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, CJ_TARGET_PICK, ((state, general, _p, data) => {
    const cj = state.pendingXinxianyingCaijian
    if (!cj || cj.targetCard) return { error: '当前不在扣置阶段' }
    const id = (data.cardIds ?? [])[0] ?? data.cardId ?? ''
    const card = takeHandCard(state, general, id)
    if (!card) return { error: '请选择一张手牌' }
    state.pendingResponseQueue.shift()
    cj.targetCard = card
    cj.turn = 'owner'
    askCaijianGuess(state, cj)
}) as ResponseHandler)

function allStateCards(state: GameState): Card[] {
    const out: Card[] = []
    for (const g of state.generals) {
        out.push(...(g.hand ?? []))
        out.push(...Object.values(g.equip ?? {}).filter((c): c is Card => !!c))
        out.push(...(g.judgeZone ?? []))
    }
    out.push(...(state.deck ?? []), ...(state.discard ?? []))
    return out
}

function askCaijianGuess(state: GameState, cj: NonNullable<GameState['pendingXinxianyingCaijian']>): void {
    const owner = state.generals[cj.ownerIdx]
    const answer = cj.targetCard
    if (!owner || !answer) { finishCaijian(state, null); return }
    const nameLen = cardNameLength(answer)
    const pool = [...allStateCards(state), ...(cj.ownerCard ? [cj.ownerCard] : []), ...(cj.targetCard ? [cj.targetCard] : [])]
    const names = [...new Set(pool.map(c => String(c.name)).filter(n => cardNameLengthOf(n) === nameLen))]
    const info = `对方扣置的牌：花色${suitSymbol(answer.suit)}，点数${valueName(answer.value)}，牌名 ${nameLen} 个字。请猜牌名`
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: cj.ownerIdx,
        context: {
            skillId: CJ_OWNER_GUESS,
            skillName: '才鉴',
            description: info,
            options: names.map(n => ({ action: n, label: `猜：${n}` })),
            xinxianying_caijian_try: cj.round ?? 0,
        },
    })
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, CJ_OWNER_GUESS, ((state, _g, _p, data) => {
    state.pendingResponseQueue.shift()
    const cj = state.pendingXinxianyingCaijian
    if (!cj) return
    const answer = cj.targetCard
    const guess = String(data.action ?? '')
    if (answer && guess === String(answer.name)) {
        finishCaijian(state, 'owner')
        return
    }
    // 实现简化：不让对方参与猜牌，猜错就继续猜直到猜对
    addLog(state, `【才鉴】猜的不是「${guess || '？'}」，继续猜`)
    cj.round = (cj.round ?? 0) + 1
    askCaijianGuess(state, cj)
}) as ResponseHandler)

function finishCaijian(state: GameState, winner: 'owner' | null): void {
    const cj = state.pendingXinxianyingCaijian
    if (!cj) return
    state.pendingXinxianyingCaijian = undefined
    const owner = state.generals[cj.ownerIdx]
    const target = state.generals[cj.targetIdx]
    const oc = cj.ownerCard
    const tc = cj.targetCard
    if (!owner || !target || !winner) return
    const win = winner === 'owner' ? owner : target
    const cards = [oc, tc].filter((c): c is Card => !!c)
    win.hand.push(...cards)
    const drawn = drawCards(state, 2)
    win.hand.push(...drawn)
    addLog(state, `【${getGeneralName(win)}】【才鉴】猜中牌名，获得双方扣置的牌并摸${drawn.length}张牌`)
}

// ═════════════════════════ 辛宪英 · 诫节 ═════════════════════════

const useJieji: Parameters<typeof registerSkillHandler>[1] = (state, general, data) => {
    if (!hasSkill(general, XINXIANYING_JIEJI)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '只能在出牌阶段发动' }
    if (general.skillsUsedThisTurn.includes(XINXIANYING_JIEJI)) return { error: '本回合已发动过【诫节】' }
    const all = state.generals.map((g, i) => ({ g, i })).filter(({ g }) => g.alive).map(({ i }) => i)
    const tidx = (data.targetIndices ?? [])[0]
    if (tidx === undefined) {
        askTargetFor(state, general, JJ_TARGET, '诫节', '选择一名角色', all)
        return
    }
    if (!all.includes(tidx)) return { error: '请选择一名存活角色' }
    askJiejiMode(state, general, tidx)
}
registerSkillHandler(XINXIANYING_JIEJI, useJieji)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, JJ_TARGET, ((state, general, _p, data) => {
    state.pendingResponseQueue.shift()
    const idx = data.targetIndex
    if (idx === undefined || !state.generals[idx]?.alive) return { error: '请选择一名存活角色' }
    askJiejiMode(state, general, idx)
}) as ResponseHandler)

function askJiejiMode(state: GameState, owner: GeneralInstance, targetIdx: number): void {
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, owner),
        context: {
            skillId: JJ_MODE,
            skillName: '诫节',
            description: `选择对【${getGeneralName(state.generals[targetIdx])}】生效的一项（直到你的下个回合开始）`,
            options: [
                { action: 'deal', label: '当其下一次造成伤害后，其弃置两张牌，你摸一张牌' },
                { action: 'take', label: '当其下一次受到伤害后，其摸两张牌，你摸一张牌' },
            ],
            xinxianying_jieji_target: targetIdx,
            xinxianying_jieji_owner: indexOfGeneral(state, owner),
        },
    })
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, JJ_MODE, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = pendingCtx(pending)
    const owner = state.generals[ctx.xinxianying_jieji_owner ?? indexOfGeneral(state, general)]
    const tidx = ctx.xinxianying_jieji_target
    if (!owner?.alive || tidx === undefined) return
    owner.jiejiTargetIdx = tidx
    owner.jiejiMode = data.action === 'take' ? 'take' : 'deal'
    owner.jiejiCastTurn = state.turnSerial
    owner.skillsUsedThisTurn.push(XINXIANYING_JIEJI)
    addLog(state, `【${getGeneralName(owner)}】对【${getGeneralName(state.generals[tidx])}】发动【诫节】：` +
        (owner.jiejiMode === 'deal' ? '其下一次造成伤害后弃两张牌，你摸一张牌' : '其下一次受到伤害后摸两张牌，你摸一张牌'))
}) as ResponseHandler)

registerDamageAftershock('afterDamageAny', 90, (ctx) => {
    const { state, attacker, target, amount } = ctx
    if (amount <= 0) return
    for (let i = 0; i < state.generals.length; i++) {
        const caster = state.generals[i]
        if (!caster?.alive || caster.jiejiTargetIdx === undefined) continue
        // 到你的下个回合开始失效
        if (state.turnSerial !== caster.jiejiCastTurn && state.activeGeneralIndex === i) {
            caster.jiejiTargetIdx = undefined
            caster.jiejiMode = undefined
            caster.jiejiCastTurn = undefined
            continue
        }
        const tidx = caster.jiejiTargetIdx
        const t = state.generals[tidx]
        if (!t?.alive) { caster.jiejiTargetIdx = undefined; caster.jiejiMode = undefined; continue }
        const mode = caster.jiejiMode
        if (mode === 'deal' && attacker === t) {
            caster.jiejiTargetIdx = undefined
            caster.jiejiMode = undefined
            let n = 0
            for (let k = 0; k < 2; k++) {
                const pool = [...t.hand, ...Object.values(t.equip).filter((c): c is Card => !!c)]
                    .sort((a, b) => (a.value ?? 0) - (b.value ?? 0))
                if (pool.length === 0) break
                if (!('error' in removeCardFromHandOrEquip(state, t, pool[0].id))) n++
            }
            const drawn = drawCards(state, 1)
            caster.hand.push(...drawn)
            addLog(state, `【${getGeneralName(caster)}】【诫节】${getGeneralName(t)}造成伤害后弃置${n}张牌，${getGeneralName(caster)}摸${drawn.length}张牌`)
        } else if (mode === 'take' && target === t) {
            caster.jiejiTargetIdx = undefined
            caster.jiejiMode = undefined
            const d1 = drawCards(state, 2)
            t.hand.push(...d1)
            const d2 = drawCards(state, 1)
            caster.hand.push(...d2)
            addLog(state, `【${getGeneralName(caster)}】【诫节】${getGeneralName(t)}受到伤害后摸${d1.length}张牌，${getGeneralName(caster)}摸${d2.length}张牌`)
        }
    }
})