import { enterDiscardPile } from './card-loss-hooks'
/**
 * 乱斗池：司马昭（3 体力 / 魏 / 男，主公技）。
 * 谦吞 / 挟征 / 昭凶 / ☆威肆 / ☆荡异。
 */
import {
    CardCategory, ResponseType, TurnPhase, type Card, type GameState, type GeneralInstance,
} from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { skillPendingCtx } from '../pending-context'
import { currentPhaseKey, hasSkill, indexOfGeneral } from './base'
import { askChooseTarget, dealDamage, loseHp } from './damage'
import { registerDamageAftershock } from './damage-aftershock'
import { registerDamageNatureAsk } from './damage-hooks'
import type { DamageOpts } from '../damage-opts'
import { pendingCtx } from '../pending-context'
import { engineDeps } from './generals-shared'
import { askPickCard } from './skill-primitives'

export const SIMAZHAO_QIANTUN = 'simazhao_qiantun'
export const SIMAZHAO_XIEZHENG = 'simazhao_xiezheng'
export const SIMAZHAO_ZHAOXIONG = 'simazhao_zhaoxiong'
export const SIMAZHAO_WEISI = 'simazhao_weisi'
export const SIMAZHAO_DANGYI = 'simazhao_dangyi'
export const SIMAZHAO_DANGYI_CONFIRM = 'simazhao_dangyi_confirm'

const XIEZHENG_CONFIRM = 'simazhao_xiezheng_confirm'
const XIEZHENG_PICK = 'simazhao_xiezheng_pick'
const XIEZHENG_PLACE = 'simazhao_xiezheng_place'
const XIEZHENG_TARGET = 'simazhao_xiezheng_target'
const QT_REVEAL = 'simazhao_qiantun_reveal'
const QT_OWN = 'simazhao_qiantun_own'
const QT_TARGET_PICK = 'simazhao_qiantun_target_pick'
const WS_PICK = 'simazhao_weisi_pick'

function askTarget(
    state: GameState, owner: GeneralInstance, skillId: string, skillName: string, desc: string, cands: number[],
): void {
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, owner),
        context: { skillId, skillName, description: desc, candidateIndices: cands },
    })
}

// ═════════════════════ 谦吞 ═════════════════════
registerSkillHandler(SIMAZHAO_QIANTUN, (state, general, data) => {
    if (!hasSkill(general, SIMAZHAO_QIANTUN)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) {
        return { error: '只能在你的出牌阶段发动' }
    }
    if (general.qiantunUsedPhaseKey === currentPhaseKey(state)) return { error: '本阶段已发动过【谦吞】' }
    if (general.hand.length === 0) return { error: '你没有手牌可拼点' }
    const cands = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && g !== general && g.hand.length > 0)
        .map(({ i }) => i)
    if (cands.length === 0) return { error: '没有有手牌的其他角色' }
    const tidx = (data.targetIndices ?? [])[0]
    if (tidx === undefined) {
        askTarget(state, general, SIMAZHAO_QIANTUN, '谦吞', '选择一名其他角色展示至少一张手牌并与其拼点', cands)
        return
    }
    if (!cands.includes(tidx)) return { error: '请选择一名有手牌的其他角色' }
    startQiantun(state, general, state.generals[tidx])
    return
})

function startQiantun(state: GameState, owner: GeneralInstance, target: GeneralInstance): void {
    state.pendingSimazhaoQiantun = { ownerIdx: indexOfGeneral(state, owner), targetIdx: indexOfGeneral(state, target), shownIds: [] }
    addLog(state, `【${getGeneralName(owner)}】发动【谦吞】，令【${getGeneralName(target)}】展示至少一张手牌`)
    askPickCard(state, target, QT_REVEAL, '谦吞',
        `【${getGeneralName(owner)}】发动【谦吞】：选择至少一张手牌展示`, {
            count: 1, mode: 'select', candidateCardIds: target.hand.map(c => c.id),
            extra: { minCount: 1, maxCount: target.hand.length },
        })
}

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, SIMAZHAO_QIANTUN, ((state, general, pending, data) => {
    const idx = data.targetIndex as number | undefined
    const cands = skillPendingCtx(pending, SIMAZHAO_QIANTUN).candidateIndices ?? []
    if (idx === undefined || !cands.includes(idx)) return { error: '请选择一名有手牌的其他角色' }
    const target = state.generals[idx]
    if (!target?.alive) return { error: '目标已死亡' }
    state.pendingResponseQueue.shift()
    startQiantun(state, general, target)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, QT_REVEAL, ((state, general, _pending, data) => {
    const qt = state.pendingSimazhaoQiantun
    if (!qt || qt.targetIdx !== indexOfGeneral(state, general)) return { error: '当前不在展示阶段' }
    const ids: string[] = [...((data.cardIds as string[] | undefined) ?? [])]
    if (ids.length === 0 && data.cardId) ids.push(data.cardId as string)
    const valid = ids.filter(id => general.hand.some(c => c.id === id))
    if (valid.length === 0) return { error: '须展示至少一张手牌' }
    state.pendingResponseQueue.shift()
    qt.shownIds = valid
    addLog(state, `【${getGeneralName(general)}】展示手牌若干张`)
    const owner = state.generals[qt.ownerIdx]
    if (!owner?.alive) return
    askPickCard(state, owner, QT_OWN, '谦吞', '选择一张手牌作为拼点牌', {
        count: 1, mode: 'pindian', candidateCardIds: owner.hand.map(c => c.id),
        extra: { exactCount: 1, minCount: 1, maxCount: 1 },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, QT_OWN, ((state, general, _pending, data) => {
    const qt = state.pendingSimazhaoQiantun
    if (!qt || qt.ownerIdx !== indexOfGeneral(state, general)) return { error: '当前不在谦吞选牌阶段' }
    const id = (data.cardIds ?? [])[0] ?? data.cardId
    const card = id ? general.hand.find(c => c.id === id) : undefined
    if (!card) return { error: '请选择一张手牌' }
    state.pendingResponseQueue.shift()
    qt.ownerCardId = card.id
    const target = state.generals[qt.targetIdx]
    if (!target?.alive) { state.pendingSimazhaoQiantun = undefined; return }
    askPickCard(state, target, QT_TARGET_PICK, '谦吞',
        `你展示了手牌：须从展示牌中选择一张与【${getGeneralName(general)}】拼点`, {
            count: 1, mode: 'pindian', candidateCardIds: qt.shownIds,
            extra: { exactCount: 1, minCount: 1, maxCount: 1 },
        })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, QT_TARGET_PICK, ((state, general, _pending, data) => {
    const qt = state.pendingSimazhaoQiantun
    if (!qt || qt.targetIdx !== indexOfGeneral(state, general)) return { error: '当前不在谦吞拼点阶段' }
    const id = (data.cardIds ?? [])[0] ?? data.cardId
    if (!id || !qt.shownIds.includes(id)) return { error: '本次拼点牌只能从展示牌中选择' }
    const targetCard = general.hand.find(c => c.id === id)
    const owner = state.generals[qt.ownerIdx]
    const ownerCard = owner?.hand.find(c => c.id === qt.ownerCardId)
    if (!targetCard || !owner || !ownerCard) { state.pendingSimazhaoQiantun = undefined; return { error: '拼点牌已失效' } }
    state.pendingResponseQueue.shift()
    state.pendingSimazhaoQiantun = undefined
    general.hand.splice(general.hand.indexOf(targetCard), 1)
    owner.hand.splice(owner.hand.indexOf(ownerCard), 1)
    enterDiscardPile(state, ownerCard, targetCard)
    const won = ownerCard.value > targetCard.value
    addLog(state, `【${getGeneralName(owner)}】与【${getGeneralName(general)}】拼点：${ownerCard.value} vs ${targetCard.value}，${won ? '赢' : '没赢'}`)
    if (won) {
        const shownSet = new Set(qt.shownIds)
        const gains = general.hand.filter(c => shownSet.has(c.id))
        for (const c of gains) general.hand.splice(general.hand.indexOf(c), 1)
        owner.hand.push(...gains)
        addLog(state, `【${getGeneralName(owner)}】【谦吞】拼点赢，获得【${getGeneralName(general)}】展示的${gains.length}张手牌`)
    } else {
        const hidden = general.hand.filter(c => !qt.shownIds.includes(c.id))
        for (const c of hidden) general.hand.splice(general.hand.indexOf(c), 1)
        owner.hand.push(...hidden)
        addLog(state, `【${getGeneralName(owner)}】【谦吞】拼点没赢，获得【${getGeneralName(general)}】未展示的${hidden.length}张手牌`)
    }
    addLog(state, `【${getGeneralName(owner)}】展示手牌：${owner.hand.length}张`)
}) as ResponseHandler)

// ═════════════════════ 挟征（结束阶段） ═════════════════════
export function maybeSimazhaoXiezhengEnd(state: GameState, _actor: GeneralInstance): boolean {
    const sz = state.generals.find(g => g.alive && hasSkill(g, SIMAZHAO_XIEZHENG))
    if (!sz) return false
    const key = currentPhaseKey(state)
    if (sz.xiezhengEndKey === key) return false
    sz.xiezhengEndKey = key
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, sz),
        context: {
            skillId: XIEZHENG_CONFIRM, skillName: '挟征',
            description: '结束阶段：令至多三名角色依次将一张手牌置于牌堆顶，然后视为使用一张【兵临城下】？',
            options: [{ action: 'yes', label: '发动挟征' }, { action: 'decline', label: '不发动' }],
        },
    })
    return true
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, XIEZHENG_CONFIRM, ((state, general, _pending, data) => {
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') !== 'yes') return
    general.xiezhengUsed = true
    const cands = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && g.hand.length > 0)
        .map(({ i }) => i)
    if (cands.length === 0) {
        askXiezhengBinglinTarget(state, general)
        return
    }
    askChooseTarget(state, general, XIEZHENG_PICK, '挟征',
        '选择至多三名有手牌的角色，令其依次将一张手牌置于牌堆顶',
        cands, { minTargets: 1, maxTargets: Math.min(3, cands.length) })
}) as ResponseHandler)

/** 依次询问被选中的角色各将一张手牌置于牌堆顶 */
function askXiezhengPlace(state: GameState, ownerIdx: number, remaining: number[], placed: number): void {
    while (remaining.length > 0) {
        const tIdx = remaining[0]
        const target = state.generals[tIdx]
        if (!target?.alive || target.hand.length === 0) {
            remaining = remaining.slice(1)
            continue
        }
        askPickCard(state, target, XIEZHENG_PLACE, '挟征',
            `【${getGeneralName(state.generals[ownerIdx])}】发动【挟征】：选择一张手牌置于牌堆顶`, {
                count: 1, mode: 'select', candidateCardIds: target.hand.map(c => c.id),
                extra: {
                    simazhao_xiezheng_ownerIdx: ownerIdx,
                    simazhao_xiezheng_remaining: remaining.slice(1),
                    simazhao_xiezheng_placed: placed,
                },
            })
        return
    }
    askXiezhengBinglinTarget(state, state.generals[ownerIdx], placed)
}

/** 置顶结算完毕后，为视为使用的【兵临城下】选择目标 */
function askXiezhengBinglinTarget(state: GameState, owner: GeneralInstance | undefined, placed?: number): void {
    if (!owner?.alive) return
    const ownerIdx = indexOfGeneral(state, owner)
    const cands = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && g !== owner)
        .map(({ i }) => i)
    if (placed !== undefined) {
        addLog(state, `【${getGeneralName(owner)}】【挟征】${placed}名角色依次将一张手牌置于牌堆顶`)
    }
    if (cands.length === 0) {
        loseHp(state, owner, 1)
        addLog(state, `【${getGeneralName(owner)}】【挟征】没有【兵临城下】目标，失去1点体力`)
        return
    }
    askChooseTarget(state, owner, XIEZHENG_TARGET, '挟征', '选择视为使用【兵临城下】的目标', cands, {
        simazhao_xiezheng_ownerIdx: ownerIdx,
    })
}

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, XIEZHENG_PICK, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, SIMAZHAO_XIEZHENG)
    const cands = ctx.candidateIndices ?? []
    const raw = (data.targetIndices as number[] | undefined)
        ?? (data.targetIndex !== undefined ? [data.targetIndex as number] : [])
    const picked = [...new Set(raw)]
    if (picked.length === 0 || picked.length > 3) return { error: '请选择至多三名角色' }
    for (const i of picked) {
        if (!cands.includes(i) || !state.generals[i]?.alive) return { error: '目标无效' }
    }
    state.pendingResponseQueue.shift()
    askXiezhengPlace(state, indexOfGeneral(state, general), picked, 0)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, XIEZHENG_PLACE, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, SIMAZHAO_XIEZHENG)
    const id = (data.cardIds ?? [])[0] ?? data.cardId
    const cardIdx = id ? general.hand.findIndex(c => c.id === id) : -1
    if (cardIdx < 0) return { error: '请选择一张手牌' }
    state.pendingResponseQueue.shift()
    const [card] = general.hand.splice(cardIdx, 1)
    state.deck.unshift(card)
    addLog(state, `【${getGeneralName(general)}】将${card.name}置于牌堆顶`)
    const ownerIdx = Number(ctx.simazhao_xiezheng_ownerIdx ?? indexOfGeneral(state, general))
    const remaining = (ctx.simazhao_xiezheng_remaining as number[] | undefined) ?? []
    const placed = Number(ctx.simazhao_xiezheng_placed ?? 0) + 1
    askXiezhengPlace(state, ownerIdx, remaining, placed)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, XIEZHENG_TARGET, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, SIMAZHAO_XIEZHENG)
    const cands = ctx.candidateIndices ?? []
    const raw = (data.targetIndices as number[] | undefined)
        ?? (data.targetIndex !== undefined ? [data.targetIndex as number] : [])
    const idx = raw[0]
    if (idx === undefined || !cands.includes(idx)) return { error: '请选择一名合法的其他角色' }
    const target = state.generals[idx]
    if (!target?.alive) return { error: '目标已死亡' }
    state.pendingResponseQueue.shift()
    const before = general.damageDealtThisTurn ?? 0
    addLog(state, `【${getGeneralName(general)}】【挟征】视为使用【兵临城下】`)
    engineDeps().startBinglin(state, general, idx, () => {
        if (!general.alive) return
        if ((general.damageDealtThisTurn ?? 0) <= before) {
            loseHp(state, general, 1)
            addLog(state, `【${getGeneralName(general)}】【挟征】未造成过伤害，失去1点体力`)
        }
    })
}) as ResponseHandler)

// ═════════════════════ 昭凶（限定技，准备阶段） ═════════════════════
export function maybeSimazhaoZhaoxiongPrepare(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, SIMAZHAO_ZHAOXIONG)) return
    if (general.zhaoxiongUsed || !general.xiezhengUsed) return
    if (general.hp >= general.maxHp) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: SIMAZHAO_ZHAOXIONG, skillName: '昭凶',
            description: '限定技：变更势力至晋，失去【谦吞】，获得【威肆】【荡异】？',
            options: [{ action: 'activate', label: '发动昭凶' }, { action: 'decline', label: '不发动' }],
        },
    })
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, SIMAZHAO_ZHAOXIONG, ((state, general, _pending, data) => {
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') !== 'activate') return
    general.zhaoxiongUsed = true
    general.kingdomOverride = 'jin' as any
    general.lostSkills = [...(general.lostSkills ?? []), SIMAZHAO_QIANTUN]
    general.acquiredSkills = [...(general.acquiredSkills ?? []), SIMAZHAO_WEISI, SIMAZHAO_DANGYI]
    general.dangyiLeft = Math.max(0, general.maxHp - general.hp) + 1
    addLog(state, `【${getGeneralName(general)}】【昭凶】变更为晋势力，失去【谦吞】并获得【威肆】【荡异】（荡异剩余${general.dangyiLeft}次）`)
}) as ResponseHandler)

// ═════════════════════ ☆威肆 ═════════════════════
registerSkillHandler(SIMAZHAO_WEISI, (state, general, data) => {
    if (!hasSkill(general, SIMAZHAO_WEISI)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) {
        return { error: '只能在你的出牌阶段发动' }
    }
    if (general.weisiUsedPhaseKey === currentPhaseKey(state)) return { error: '本阶段已发动过【威肆】' }
    const tidx = (data.targetIndices ?? [])[0]
    const cands = state.generals.map((g, i) => ({ g, i })).filter(({ g }) => g.alive && g !== general).map(({ i }) => i)
    if (tidx === undefined) {
        if (cands.length === 0) return { error: '没有其他角色' }
        askTarget(state, general, SIMAZHAO_WEISI, '威肆', '选择一名其他角色：令其将任意张手牌移出游戏直到回合结束，视为对其使用【决斗】', cands)
        return
    }
    if (!cands.includes(tidx)) return { error: '请选择一名其他角色' }
    const target = state.generals[tidx]
    general.weisiUsedPhaseKey = currentPhaseKey(state)
    state.pendingSimazhaoWeisi = { ownerIdx: indexOfGeneral(state, general), targetIdx: tidx, removed: [] }
    if (target.hand.length > 0) {
        askPickCard(state, target, WS_PICK, '威肆',
            `【${getGeneralName(general)}】发动【威肆】：选择任意张手牌移出游戏直到回合结束（可不选）`, {
                count: target.hand.length, mode: 'select', candidateCardIds: target.hand.map(c => c.id),
                extra: { minCount: 0, maxCount: target.hand.length, optional: true },
            })
    } else {
        resolveWeisiDuel(state, general, target)
    }
    return
})

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, SIMAZHAO_WEISI, ((state, general, pending, data) => {
    const idx = data.targetIndex as number | undefined
    const cands = skillPendingCtx(pending, SIMAZHAO_WEISI).candidateIndices ?? []
    if (idx === undefined || !cands.includes(idx)) return { error: '请选择一名其他角色' }
    const target = state.generals[idx]
    if (!target?.alive) return { error: '目标已死亡' }
    state.pendingResponseQueue.shift()
    general.weisiUsedPhaseKey = currentPhaseKey(state)
    state.pendingSimazhaoWeisi = { ownerIdx: indexOfGeneral(state, general), targetIdx: idx, removed: [] }
    if (target.hand.length > 0) {
        askPickCard(state, target, WS_PICK, '威肆',
            `【${getGeneralName(general)}】发动【威肆】：选择任意张手牌移出游戏直到回合结束（可不选）`, {
                count: target.hand.length, mode: 'select', candidateCardIds: target.hand.map(c => c.id),
                extra: { minCount: 0, maxCount: target.hand.length, optional: true },
            })
    } else {
        resolveWeisiDuel(state, general, target)
    }
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, WS_PICK, ((state, general, _pending, data) => {
    const ws = state.pendingSimazhaoWeisi
    if (!ws || ws.targetIdx !== indexOfGeneral(state, general)) return { error: '当前不在威肆阶段' }
    const ids: string[] = [...((data.cardIds as string[] | undefined) ?? [])]
    if (ids.length === 0 && data.cardId) ids.push(data.cardId as string)
    state.pendingResponseQueue.shift()
    const removed: Card[] = []
    for (const id of ids) {
        const idx = general.hand.findIndex(c => c.id === id)
        if (idx >= 0) removed.push(general.hand.splice(idx, 1)[0])
    }
    ws.removed = removed
    general.weisiExiled = [...(general.weisiExiled ?? []), ...removed]
    const owner = state.generals[ws.ownerIdx]
    if (!owner?.alive) { state.pendingSimazhaoWeisi = undefined; return }
    resolveWeisiDuel(state, owner, general)
}) as ResponseHandler)

function resolveWeisiDuel(state: GameState, owner: GeneralInstance, target: GeneralInstance): void {
    const ws = state.pendingSimazhaoWeisi
    if (!ws) return
    const targetIdx = indexOfGeneral(state, target)
    const duelCardId = `virtual_duel_${state.log.length}_${targetIdx}`
    ws.duelCardId = duelCardId
    state.pendingSimazhaoWeisi = ws
    const duel = engineDeps().useVirtualDuel(state, owner, targetIdx, '威肆')
    if (duel && 'error' in duel) {
        state.pendingSimazhaoWeisi = undefined
        addLog(state, `【${getGeneralName(owner)}】【威肆】${duel.error}`)
    }
}

registerDamageAftershock('afterDamage', 290, ({ state, attacker, target, amount, damageCardId }) => {
    const ws = state.pendingSimazhaoWeisi
    if (!ws?.duelCardId || !damageCardId || ws.duelCardId !== damageCardId) return
    if (amount <= 0) return
    const owner = state.generals[ws.ownerIdx]
    if (!owner || !attacker || attacker !== owner) return
    ws.duelCardId = undefined
    state.pendingSimazhaoWeisi = undefined
    if (!target.alive || target.hp <= 0 || target.hand.length === 0) return
    const gains = target.hand.splice(0)
    owner.hand.push(...gains)
    addLog(state, `【${getGeneralName(owner)}】【威肆】此牌造成伤害，获得【${getGeneralName(target)}】所有手牌（${gains.length}张）`)
})

/** 回合结束时：威肆移出游戏的手牌归还其原持有者（当前实现记在目标身上，若目标死亡则置入弃牌堆） */
export function returnWeisiExiledAtTurnEnd(state: GameState): void {
    for (const g of state.generals) {
        const exiled = g.weisiExiled ?? []
        if (exiled.length === 0) continue
        g.weisiExiled = []
        if (g.alive) {
            g.hand.push(...exiled)
            addLog(state, `【${getGeneralName(g)}】取回【威肆】移出游戏的${exiled.length}张手牌`)
        } else {
            enterDiscardPile(state, ...exiled)
        }
    }
}

// ═════════════════════ ☆荡异（主公技，造成伤害时手动确认） ═════════════════════
registerDamageNatureAsk(({ state, attacker, target, amount, damageCardId, opts, resume }) => {
    if (opts?.skipDangyi || opts?.dangyiBonus) return false
    if (!attacker || attacker === target || !attacker.alive) return false
    if ((attacker.dangyiLeft ?? 0) <= 0) return false
    const hasDangyi = (attacker.acquiredSkills ?? []).includes(SIMAZHAO_DANGYI)
        || (attacker.tempSkills ?? []).includes(SIMAZHAO_DANGYI)
    if (!hasDangyi) return false
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, attacker),
        context: {
            skillId: SIMAZHAO_DANGYI_CONFIRM,
            skillName: '荡异',
            description: `令此伤害值+1（本局剩余${attacker.dangyiLeft}次）？`,
            simazhao_dangyi_attackerIndex: state.generals.indexOf(attacker),
            simazhao_dangyi_targetIndex: state.generals.indexOf(target),
            simazhao_dangyi_amount: amount,
            simazhao_dangyi_cardId: damageCardId,
            simazhao_dangyi_opts: resume({ skipDangyi: true }),
            options: [
                { action: 'confirm', label: '发动：此伤害值+1' },
                { action: 'decline', label: '不发动' },
            ],
        },
    })
    addLog(state, `【${getGeneralName(attacker)}】可发动【荡异】`)
    return true
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, SIMAZHAO_DANGYI_CONFIRM, ((state, _general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const attacker = state.generals[(ctx.simazhao_dangyi_attackerIndex as number | undefined) ?? -1]
    const target = state.generals[(ctx.simazhao_dangyi_targetIndex as number | undefined) ?? -1]
    const amount = Number(ctx.simazhao_dangyi_amount ?? 1)
    const cardId = ctx.simazhao_dangyi_cardId as string | undefined
    const savedOpts = (ctx.simazhao_dangyi_opts as DamageOpts | undefined) ?? {}
    if (!attacker?.alive || !target?.alive) return
    if (String(data.action ?? '') === 'confirm' && (attacker.dangyiLeft ?? 0) > 0) {
        attacker.dangyiLeft = (attacker.dangyiLeft ?? 1) - 1
        addLog(state, `【${getGeneralName(attacker)}】发动【荡异】，此伤害值+1（剩余${attacker.dangyiLeft}次）`)
        dealDamage(state, attacker, target, amount, cardId, { ...savedOpts, dangyiBonus: true })
    } else {
        dealDamage(state, attacker, target, amount, cardId, savedOpts)
    }
}) as ResponseHandler)

void CardCategory