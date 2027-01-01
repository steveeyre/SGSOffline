/**
 * 万年公主（枕戈 / 兴汉）与神姜维（天任 / 九伐 / 平襄）。
 *
 * - 枕戈：准备阶段令一名角色攻击范围 +1（每名角色至多 +5）；
 *   若除其以外的角色都在其攻击范围内，可令其视为对另一名角色使用一张【杀】。
 * - 兴汉：被枕戈选择过的角色使用本回合第一张【杀】造成伤害后，万年公主摸牌
 *   （手牌数不是全场唯一最多时改为摸其攻击范围张，至多 5）。
 * - 天任：基本牌 / 普通锦囊牌不因使用进入弃牌堆后获得“天任”标记；标记数
 *   达到体力上限时移除等量标记、增加 1 点体力上限并摸两张牌。
 * - 九伐：使用或打出九张不同牌名的牌后，可亮出牌堆顶九张牌，获得其中
 *   点数重复的牌各一张，其余置入弃牌堆。
 * - 平襄：限定技，减 9 点体力上限，视为使用至多九张火【杀】，然后失去九伐
 *   且本局游戏手牌上限改为体力上限。
 */
import {
    Card,
    CardCategory,
    GameState,
    GeneralInstance,
    ResponseType,
    TrickType,
    TurnPhase,
} from 'sgsoffline-shared'
import { addLog, getAttackRange } from '../game-state'
import { getGeneralName } from '../generals'
import { cardFullName } from '../card-utils'
import { isSkillOrdinaryTrickCard } from '../cards'
import { pendingCtx } from '../pending-context'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler, type SkillHandler } from '../skill-registry'
import { ensureDeck } from '../deck'
import { askChooseTarget, drawForGeneral } from './damage'
import {
    changeMaxHp,
    hasSkill,
    indexOfGeneral,
    isUniqueHandMax,
    markCentralCard,
} from './base'
import { registerCardLostHook, enterDiscardPile } from './card-loss-hooks'
import { registerCardPlayedHook, registerCardUsedHook, registerSlashUsedHook } from './card-used-hooks'
import { registerDamageAftershock } from './damage-aftershock'
import { registerDiscardBatchHook } from './base'
import { engineDeps } from './generals-shared'

export const WANNIAN_ZHENGE = 'wanniangongzhu_zhenge'
export const WANNIAN_XINGHAN = 'wanniangongzhu_xinghan'
export const TIANREN = 'jiangwei_shen_tianren'
export const JIUFA = 'jiangwei_shen_jiufa'
export const PINGXIANG = 'jiangwei_shen_pingxiang'

interface WannianJiangweiDeps {
    useVirtualSlash: (
        state: GameState,
        source: GeneralInstance,
        targetIndex: number,
        opts?: { label?: string; nature?: 'normal' | 'fire' | 'thunder'; noLimit?: boolean; noRange?: boolean },
    ) => { error: string } | void
    continueFromPrepPhase: (state: GameState) => void
}

const deps: WannianJiangweiDeps = {
    useVirtualSlash: () => ({ error: '技能依赖未初始化' }),
    continueFromPrepPhase: () => undefined,
}

export function initWannianJiangweiSkills(d: WannianJiangweiDeps): void {
    Object.assign(deps, d)
}

function drawToHand(state: GameState, general: GeneralInstance, count: number): Card[] {
    const drawn = drawForGeneral(state, general, Math.max(0, count))
    general.hand.push(...drawn)
    return drawn
}

function isBasicOrNormalTrick(card: Card): boolean {
    if (card.category === CardCategory.BASIC) return true
    return isSkillOrdinaryTrickCard(card)
}

// ═════════════════════════════════════════════════════════════
// 万年公主 · 枕戈
// ═════════════════════════════════════════════════════════════

/** 准备阶段：可令一名角色攻击范围 +1（每名角色至多 +5） */
export function maybeWannianZhengePrep(state: GameState, general: GeneralInstance): boolean {
    if (!general?.alive || !hasSkill(general, WANNIAN_ZHENGE)) return false
    const cands = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && (g.wannianZhengeRange ?? 0) < 5)
        .map(({ i }) => i)
    if (cands.length === 0) return false
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: WANNIAN_ZHENGE,
            skillName: '枕戈',
            description: '令一名角色的攻击范围+1（每名角色至多+5）',
            options: [
                { action: 'confirm', label: '发动【枕戈】' },
                { action: 'decline', label: '不发动' },
            ],
            wannian_zhenge_stage: 'ask',
            wannian_zhenge_candidates: cands,
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【枕戈】`)
    return true
}

function continuePrepIfIdle(state: GameState): void {
    if (state.turnPhase === TurnPhase.TURN_START && state.pendingResponseQueue.length === 0) {
        deps.continueFromPrepPhase(state)
    }
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, WANNIAN_ZHENGE, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending) as any
    state.pendingResponseQueue.shift()
    const action = String(data.action ?? '')
    if (action !== 'confirm' || !general?.alive || !hasSkill(general, WANNIAN_ZHENGE)) {
        continuePrepIfIdle(state)
        return
    }
    const cands = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && (g.wannianZhengeRange ?? 0) < 5)
        .map(({ i }) => i)
    if (cands.length === 0) {
        continuePrepIfIdle(state)
        return
    }
    askChooseTarget(state, general, `${WANNIAN_ZHENGE}_choose`, '枕戈',
        '选择一名角色，令其攻击范围+1', cands, { wannian_zhenge_stage: 'choose' }, true)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${WANNIAN_ZHENGE}_choose`, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending) as any
    const cands = (ctx.candidateIndices as number[] | undefined) ?? []
    const raw = (data.targetIndices as number[] | undefined)
        ?? (data.targetIndex !== undefined ? [data.targetIndex as number] : [])
    const tIdx = raw.find(i => cands.includes(i) && state.generals[i]?.alive)
    if (tIdx === undefined) return { error: '请选择一名合法角色' }
    if (!general?.alive || !hasSkill(general, WANNIAN_ZHENGE)) return
    const target = state.generals[tIdx]
    if ((target.wannianZhengeRange ?? 0) >= 5) return { error: '该角色已达攻击范围加成上限' }
    state.pendingResponseQueue.shift()
    target.wannianZhengeRange = (target.wannianZhengeRange ?? 0) + 1
    addLog(state, `【${getGeneralName(general)}】【枕戈】令【${getGeneralName(target)}】攻击范围+1（累计+${target.wannianZhengeRange}）`)
    const chosenIdx = tIdx
    const others = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== chosenIdx)
    const allInRange = others.every(({ g }) => getAttackRange(target, g, state.generals).inRange)
    if (allInRange && others.length > 0) {
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: indexOfGeneral(state, general),
            context: {
                skillId: `${WANNIAN_ZHENGE}_slash_ask`,
                skillName: '枕戈',
                description: `所有其他角色都在【${getGeneralName(target)}】攻击范围内，是否令其视为对另一名角色使用一张【杀】？`,
                options: [
                    { action: 'confirm', label: '令其视为使用【杀】' },
                    { action: 'decline', label: '不发动' },
                ],
                wannian_zhenge_chosen: chosenIdx,
            },
        })
        return
    }
    continuePrepIfIdle(state)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, `${WANNIAN_ZHENGE}_slash_ask`, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending) as any
    state.pendingResponseQueue.shift()
    const action = String(data.action ?? '')
    if (action !== 'confirm' || !general?.alive || !hasSkill(general, WANNIAN_ZHENGE)) {
        continuePrepIfIdle(state)
        return
    }
    const chosenIdx = Number(ctx.wannian_zhenge_chosen ?? -1)
    const chosen = state.generals[chosenIdx]
    if (!chosen?.alive) {
        continuePrepIfIdle(state)
        return
    }
    const cands = engineDeps().slashTargetIndices(state, chosen).filter(i => i !== chosenIdx)
    if (cands.length === 0) {
        continuePrepIfIdle(state)
        return
    }
    askChooseTarget(state, general, `${WANNIAN_ZHENGE}_slash_target`, '枕戈',
        `令【${getGeneralName(chosen)}】视为对一名角色使用一张【杀】`, cands,
        { wannian_zhenge_chosen: chosenIdx }, true)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${WANNIAN_ZHENGE}_slash_target`, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending) as any
    const cands = (ctx.candidateIndices as number[] | undefined) ?? []
    const raw = (data.targetIndices as number[] | undefined)
        ?? (data.targetIndex !== undefined ? [data.targetIndex as number] : [])
    const tIdx = raw.find(i => cands.includes(i) && state.generals[i]?.alive)
    if (tIdx === undefined) return { error: '请选择一名合法角色' }
    const chosenIdx = Number(ctx.wannian_zhenge_chosen ?? -1)
    const chosen = state.generals[chosenIdx]
    if (!chosen?.alive) {
        state.pendingResponseQueue.shift()
        continuePrepIfIdle(state)
        return
    }
    state.pendingResponseQueue.shift()
    const res = deps.useVirtualSlash(state, chosen, tIdx, { label: '【枕戈】', noLimit: true })
    if (res && 'error' in res) addLog(state, `【${getGeneralName(general)}】【枕戈】${res.error}`)
    continuePrepIfIdle(state)
}) as ResponseHandler)

// ═════════════════════════════════════════════════════════════
// 万年公主 · 兴汉
// ═════════════════════════════════════════════════════════════

/** 记录每名角色本回合使用的第一张【杀】（先于伤害触发写入，避免后续第二张顶替） */
registerSlashUsedHook((state, user, card) => {
    const turn = state.turnSerial ?? 0
    if (user.wannianFirstSlashTurn !== turn) {
        user.wannianFirstSlashTurn = turn
        user.wannianFirstSlashCardId = card.id
    }
})

registerDamageAftershock('afterDamageSettled', 9070, (ctx) => {
    const { state, attacker, target } = ctx
    if (!attacker || !ctx.fromSlash || !ctx.damageCardId || ctx.amount <= 0) return
    const turn = state.turnSerial ?? 0
    if ((attacker.wannianZhengeRange ?? 0) <= 0) return
    if (attacker.wannianFirstSlashTurn !== turn || attacker.wannianFirstSlashCardId !== ctx.damageCardId) return
    const owner = state.generals.find(g => g.alive && hasSkill(g, WANNIAN_XINGHAN))
    if (!owner) return
    // 同一张第一张【杀】只结算一次兴汉
    attacker.wannianFirstSlashCardId = undefined
    const uniqueMax = isUniqueHandMax(state, owner)
    const range = getAttackRange(attacker, target, state.generals).range
    const drawCount = uniqueMax ? 1 : Math.max(0, Math.min(5, range))
    const drawn = drawToHand(state, owner, drawCount)
    addLog(state, `【${getGeneralName(owner)}】【兴汉】【${getGeneralName(attacker)}】本回合第一张【杀】造成伤害，摸${drawn.length}张牌`)
})

// ═════════════════════════════════════════════════════════════
// 神姜维 · 天任
// ═════════════════════════════════════════════════════════════

function grantTianrenMark(state: GameState, owner: GeneralInstance): void {
    owner.tianrenMarks = (owner.tianrenMarks ?? 0) + 1
    while (owner.alive && owner.maxHp > 0 && (owner.tianrenMarks ?? 0) >= owner.maxHp) {
        const need = owner.maxHp
        owner.tianrenMarks = (owner.tianrenMarks ?? 0) - need
        changeMaxHp(state, owner, 1)
        const drawn = drawToHand(state, owner, 2)
        addLog(state, `【${getGeneralName(owner)}】【天任】移去${need}枚“天任”，增加1点体力上限并摸${drawn.length}张牌（${owner.hp}/${owner.maxHp}）`)
    }
}

/**
 * 扫描弃牌堆新增的牌：基本牌 / 普通锦囊牌且本回合不是因使用进入弃牌堆者，
 * 每张给神姜维一枚“天任”标记。按弃牌堆当前成员集合做增量，牌被洗回或拿走后再进入
 * 弃牌堆也能重新计数。
 */
export function syncShenjiangweiTianren(state: GameState): void {
    const owners = state.generals.filter(g => g.alive && hasSkill(g, TIANREN))
    if (owners.length === 0) return
    const current: Card[] = state.discard
    const currentIds = current.map(c => c.id)
    const turn = state.turnSerial ?? 0
    for (const owner of owners) {
        const prev = new Set(owner.tianrenDiscardIds ?? [])
        owner.tianrenDiscardIds = currentIds
        for (const card of current) {
            if (prev.has(card.id)) continue
            if (!isBasicOrNormalTrick(card)) continue
            if (card.usedTurnSerial === turn) continue
            grantTianrenMark(state, owner)
        }
    }
}

registerCardLostHook((state) => { syncShenjiangweiTianren(state) })
registerCardUsedHook((state) => { syncShenjiangweiTianren(state) })
registerDiscardBatchHook((state) => { syncShenjiangweiTianren(state) })

// ═════════════════════════════════════════════════════════════
// 神姜维 · 九伐
// ═════════════════════════════════════════════════════════════

function noteJiufaName(state: GameState, general: GeneralInstance, card: Card | undefined): void {
    if (!general?.alive || !hasSkill(general, JIUFA) || !card) return
    const name = String(card.name ?? '')
    if (!name) return
    const names = general.shenjiangweiJiufaNames ?? []
    if (names.includes(name)) return
    const next = [...names, name]
    general.shenjiangweiJiufaNames = next
    if (next.length < 9) return
    // 达到九张不同牌名：清空本轮进度后再询问是否发动
    general.shenjiangweiJiufaNames = []
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: JIUFA,
            skillName: '九伐',
            description: '亮出牌堆顶九张牌，选择并获得其中点数重复的牌各一张，其余置入弃牌堆',
            options: [
                { action: 'confirm', label: '发动【九伐】' },
                { action: 'decline', label: '不发动' },
            ],
        },
    })
    addLog(state, `【${getGeneralName(general)}】已使用或打出九张不同牌名的牌，可发动【九伐】`)
}

registerCardUsedHook((state, user, card) => { noteJiufaName(state, user, card) })
registerCardPlayedHook((general, card, state) => {
    if (state) noteJiufaName(state, general, card)
})

function moveRevealedToDiscard(state: GameState, cards: Card[]): void {
    for (const c of cards) {
        enterDiscardPile(state, c)
        markCentralCard(state, c)
    }
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, JIUFA, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const action = String(data.action ?? '')
    if (action !== 'confirm' || !general?.alive || !hasSkill(general, JIUFA)) return
    ensureDeck(state)
    const n = Math.min(9, state.deck.length)
    const revealed = state.deck.splice(0, n)
    if (revealed.length === 0) {
        addLog(state, `【${getGeneralName(general)}】【九伐】牌堆已无牌，无法亮出`)
        return
    }
    addLog(state, `【${getGeneralName(general)}】【九伐】亮出牌堆顶${revealed.length}张牌：${revealed.map(c => cardFullName(c)).join('、')}`)
    const counts = new Map<number, number>()
    for (const c of revealed) counts.set(c.value, (counts.get(c.value) ?? 0) + 1)
    const dupValues = [...counts.entries()].filter(([, cnt]) => cnt >= 2).map(([v]) => v)
    if (dupValues.length === 0) {
        general.shenjiangweiJiufaRevealed = undefined
        moveRevealedToDiscard(state, revealed)
        addLog(state, `【${getGeneralName(general)}】【九伐】其中没有点数重复的牌，全部置入弃牌堆`)
        syncShenjiangweiTianren(state)
        return
    }
    general.shenjiangweiJiufaRevealed = revealed
    const candidates = revealed.filter(c => dupValues.includes(c.value))
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: JIUFA,
            skillName: '九伐',
            description: `选择并获得点数重复的牌各一张（重复点数：${dupValues.join('、')}）`,
            count: dupValues.length,
            minCount: dupValues.length,
            exactCount: true,
            mode: 'gain',
            candidateCardIds: candidates.map(c => c.id),
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, JIUFA, ((state, general, pending, data) => {
    const revealed = general?.shenjiangweiJiufaRevealed ?? []
    if (revealed.length === 0) {
        state.pendingResponseQueue.shift()
        return
    }
    const counts = new Map<number, number>()
    for (const c of revealed) counts.set(c.value, (counts.get(c.value) ?? 0) + 1)
    const dupValues = [...counts.entries()].filter(([, cnt]) => cnt >= 2).map(([v]) => v)
    const ids = [...new Set((data.cardIds as string[] | undefined) ?? (data.cardId ? [String(data.cardId)] : []))]
    if (ids.length !== dupValues.length) {
        return { error: `需为每种重复点数各选一张牌，共${dupValues.length}张（当前选了${ids.length}张）` }
    }
    const chosen: Card[] = []
    for (const id of ids) {
        const card = revealed.find(c => c.id === id)
        if (!card) return { error: '只能选择亮出且点数重复的牌' }
        if (chosen.some(c => c.value === card.value)) return { error: '同一重复点数只能选择一张牌' }
        chosen.push(card)
    }
    for (const v of dupValues) {
        if (!chosen.some(c => c.value === v)) return { error: `点数为${v}的重复牌必须选择一张` }
    }
    state.pendingResponseQueue.shift()
    const leftover = revealed.filter(c => !chosen.some(s => s.id === c.id))
    general.shenjiangweiJiufaRevealed = undefined
    general.hand.push(...chosen)
    moveRevealedToDiscard(state, leftover)
    addLog(state, `【${getGeneralName(general)}】【九伐】获得${chosen.map(c => cardFullName(c)).join('、')}，其余${leftover.length}张置入弃牌堆`)
    syncShenjiangweiTianren(state)
}) as ResponseHandler)

// ═════════════════════════════════════════════════════════════
// 神姜维 · 平襄
// ═════════════════════════════════════════════════════════════

function finishPingxiang(state: GameState, general: GeneralInstance): void {
    if (!general.alive) return
    if (!(general.lostSkills ?? []).includes(JIUFA)) {
        general.lostSkills = [...(general.lostSkills ?? []), JIUFA]
    }
    general.shenjiangweiJiufaNames = []
    general.shenjiangweiJiufaRevealed = undefined
    general.shenjiangweiHandLimitMaxHp = true
    addLog(state, `【${getGeneralName(general)}】【平襄】失去【九伐】，本局游戏手牌上限改为体力上限`)
}

registerSkillHandler(PINGXIANG, ((state, general) => {
    if (!hasSkill(general, PINGXIANG)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '现在不是出牌阶段' }
    if ((general.usedLimitedSkills ?? []).includes(PINGXIANG)) return { error: '限定技【平襄】已使用' }
    if (general.maxHp <= 9) return { error: '体力上限不足，无法减9点体力上限' }
    general.usedLimitedSkills.push(PINGXIANG)
    changeMaxHp(state, general, -9)
    addLog(state, `【${getGeneralName(general)}】【平襄】减9点体力上限（${general.hp}/${general.maxHp}）`)
    if (!general.alive || general.hp <= 0) return
    const cands = engineDeps().slashTargetIndices(state, general)
    if (cands.length === 0) {
        finishPingxiang(state, general)
        return
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: PINGXIANG,
            skillName: '平襄',
            description: '视为使用至多九张火【杀】：选择至多九名角色',
            candidateIndices: cands,
            multi: true,
            maxPicks: Math.min(9, cands.length),
        },
    })
}) as SkillHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, PINGXIANG, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending) as any
    const cands = (ctx.candidateIndices as number[] | undefined) ?? []
    const raw = (data.targetIndices as number[] | undefined)
        ?? (data.targetIndex !== undefined ? [data.targetIndex as number] : [])
    const picks = [...new Set(raw.filter(i => cands.includes(i) && state.generals[i]?.alive))]
    if (picks.length > 9) return { error: '至多选择九名角色' }
    if (raw.some(i => !cands.includes(i))) return { error: '选择了不合法的目标' }
    state.pendingResponseQueue.shift()
    if (!general?.alive) return
    for (const idx of picks) {
        const target = state.generals[idx]
        if (!target?.alive) continue
        const targetIdx = state.generals.indexOf(target)
        const res = deps.useVirtualSlash(state, general, targetIdx, {
            label: '【平襄】', nature: 'fire', noLimit: true,
        })
        if (res && 'error' in res) {
            addLog(state, `【${getGeneralName(general)}】【平襄】${res.error}`)
        }
    }
    finishPingxiang(state, general)
}) as ResponseHandler)

/** 供测试断言直接导出 */
export { deps as wannianJiangweiDeps }
