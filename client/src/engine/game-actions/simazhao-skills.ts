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
import { dealDamage, loseHp } from './damage'
import { askPickCard } from './skill-primitives'

export const SIMAZHAO_QIANTUN = 'simazhao_qiantun'
export const SIMAZHAO_XIEZHENG = 'simazhao_xiezheng'
export const SIMAZHAO_ZHAOXIONG = 'simazhao_zhaoxiong'
export const SIMAZHAO_WEISI = 'simazhao_weisi'
export const SIMAZHAO_DANGYI = 'simazhao_dangyi'

const XIEZHENG_CONFIRM = 'simazhao_xiezheng_confirm'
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
    state.discard.push(ownerCard, targetCard)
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
    const others = state.generals.filter(g => g.alive && g !== general).slice(0, 3)
    let stacked = 0
    for (const t of others) {
        const c = t.hand.shift()
        if (!c) continue
        state.deck.unshift(c)
        stacked += 1
    }
    general.xiezhengUsed = true
    addLog(state, `【${getGeneralName(general)}】【挟征】${stacked}名角色各将一张手牌置于牌堆顶，视为使用【兵临城下】`)
    // 兵临城下：展示牌堆顶四张，依次对目标使用其中的【杀】；简化按每张【杀】造成1点伤害处理
    const revealed = state.deck.splice(0, Math.min(4, state.deck.length))
    const slashes = revealed.filter(c => c.name === 'attack' as any || (c as any).name === 'fire_slash' || (c as any).name === 'thunder_slash')
    for (const c of revealed) state.deck.push(c)
    const victims = state.generals.filter(g => g.alive && g !== general)
    let dmg = 0
    for (const c of slashes) {
        const victim = victims[dmg % Math.max(1, victims.length)]
        if (victim?.alive) {
            const before = victim.hp
            dealDamage(state, general, victim, 1, { cardName: String(c.name) } as any)
            if (victim.hp < before) dmg += 1
        }
    }
    if (dmg === 0) {
        loseHp(state, general, 1)
        addLog(state, `【${getGeneralName(general)}】【挟征】未造成伤害，失去1点体力`)
    }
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
    state.pendingSimazhaoWeisi = undefined
    addLog(state, `【${getGeneralName(owner)}】【威肆】视为对【${getGeneralName(target)}】使用【决斗】`)
    const before = target.hp
    // 决斗：简化由目标先受1点伤害
    dealDamage(state, owner, target, 1, { cardName: '决斗' } as any)
    if (target.hp < before && target.alive && target.hand.length > 0) {
        const gains = target.hand.splice(0)
        owner.hand.push(...gains)
        addLog(state, `【${getGeneralName(owner)}】【威肆】此牌造成伤害，获得【${getGeneralName(target)}】所有手牌（${gains.length}张）`)
    }
    void ws
}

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
            state.discard.push(...exiled)
        }
    }
}

void CardCategory