import { enterDiscardPile } from './card-loss-hooks'
/**
 * 闪郭照：偏宠 / 尊位。
 *
 * 偏宠——每回合限一次，每阶段结束时，若你于此阶段内失去过牌，你可以进行一次判定；
 *   红色摸「此阶段进入弃牌堆的红色牌数」张，黑色摸黑色牌数张。
 *   「本阶段失去过牌」沿用说盟的口径：阶段结束时把当前区域（手牌/装备/判定）与上个检查点做差集；
 *   「此阶段进入弃牌堆」用阶段开始时的弃牌堆 id 快照做差集。六个阶段结束的检查点由
 *   turn-manager / turn-phase-flow / turn-discard-phase / turn-finish 调用 `maybePianchongPhaseEnd`，
 *   询问结算完用 `resumeShuomengPhase` 按 resume 标签续接。
 *
 * 尊位——出牌阶段限一次：选一名其他角色并选一项，然后永久移除该项：
 *   1. 摸至与其手牌数相同（最多摸五张）；
 *   2. 把其装备牌移到你的装备区，直到你的装备区牌数不少于其；
 *   3. 回复体力至与其相同。
 */
import { CardSuit, GameState, GeneralInstance, ResponseType, TurnPhase } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { cardFullName } from '../card-utils'
import { ensureDeck } from '../deck'
import { getGeneralName } from '../generals'
import { skillPendingCtx } from '../pending-context'
import { PIANCHONG } from '../pianchong'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { resumeShuomengPhase } from '../turn-manager'
import {
    applyFieldMove, cardKeepValue, currentPhaseKey, hasSkill, indexOfGeneral, markCentralCard, movableFieldCards, recoverHp, equipCountOf
} from './base'
import { askChooseTarget, askSkill, drawForGeneral } from './damage'
import { othersAlive } from './generals-shared'

export const ZUNWEI = 'guozhao_shan_zunwei'

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, PIANCHONG, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, PIANCHONG)
    state.pendingResponseQueue.shift()
    const resume = String(ctx.guozhao_shan_pianchong_resume ?? general.pianchongResume ?? '')
    const resumeExtra = {
        skipAction: !!ctx.guozhao_shan_pianchong_skipAction,
        skipDraw: !!ctx.guozhao_shan_pianchong_skipDraw,
    }
    const action = String(data.action ?? '')
    if (action !== 'yes' || !general.alive) {
        general.pianchongRed = undefined
        general.pianchongBlack = undefined
        general.pianchongResume = undefined
        resumeShuomengPhase(state, resume, resumeExtra)
        return
    }
    general.pianchongTurn = state.turnSerial
    const red = general.pianchongRed ?? 0
    const black = general.pianchongBlack ?? 0
    const name = getGeneralName(general)
    addLog(state, `【${name}】【偏宠】发动判定（红色摸${red}张、黑色摸${black}张）`)
    // 判定：直接翻牌堆顶（判定牌本身也进入弃牌堆）
    if (!ensureDeck(state)) {
        resumeShuomengPhase(state, resume, resumeExtra)
        return
    }
    const judgeCard = state.deck.shift()!
    enterDiscardPile(state, judgeCard)
    markCentralCard(state, judgeCard)
    const isRed = judgeCard.suit === CardSuit.HEART || judgeCard.suit === CardSuit.DIAMOND
    const count = isRed ? red : black
    addLog(state, `【${name}】【偏宠】判定：${cardFullName(judgeCard)}（${isRed ? '红' : '黑'}色）`)
    if (count > 0) {
        const drawn = drawForGeneral(state, general, count)
        general.hand.push(...drawn)
        addLog(state, `【${name}】【偏宠】摸${drawn.length}张牌`)
    } else {
        addLog(state, `【${name}】【偏宠】该颜色本阶段没有牌进入弃牌堆，不摸牌`)
    }
    general.pianchongRed = undefined
    general.pianchongBlack = undefined
    general.pianchongResume = undefined
    resumeShuomengPhase(state, resume, resumeExtra)
}) as ResponseHandler)

// ── 尊位 ────────────────────────────────────────────────────

/** 当前仍可选的尊位选项（1/2/3），以及各自现在是否可用 */
function zunweiOptions(state: GameState, general: GeneralInstance, target: GeneralInstance) {
    const removed = general.zunweiRemoved ?? []
    const out: { action: string; label: string }[] = []
    if (!removed.includes(1) && target.hand.length > general.hand.length) {
        out.push({
            action: 'opt1',
            label: `摸至与【${getGeneralName(target)}】手牌数相同（最多摸五张）`,
        })
    }
    if (!removed.includes(2) && equipCountOf(target) > equipCountOf(general)
        && movableFieldCards(target, general).length > 0) {
        out.push({
            action: 'opt2',
            label: `将【${getGeneralName(target)}】的装备牌移至你的装备区，直到不少于其`,
        })
    }
    if (!removed.includes(3) && general.hp < target.hp) {
        out.push({ action: 'opt3', label: `回复体力至与【${getGeneralName(target)}】相同` })
    }
    return out
}

registerSkillHandler(ZUNWEI, ((state: GameState, general: GeneralInstance) => {
    if (!general.alive || !hasSkill(general, ZUNWEI)) return { error: '你没有【尊位】' }
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '只能在出牌阶段发动【尊位】' }
    if (state.activeGeneralIndex !== indexOfGeneral(state, general)) return { error: '只能在你的回合发动【尊位】' }
    const phaseKey = currentPhaseKey(state)
    if (general.zunweiPhaseKey === phaseKey) return { error: '本阶段已发动过【尊位】' }
    if (state.pendingResponseQueue.length > 0) return { error: '当前有未结算的询问' }
    const removed = general.zunweiRemoved ?? []
    if ([1, 2, 3].every((o) => removed.includes(o))) return { error: '【尊位】的选项已全部移除' }
    const cands = othersAlive(state, general)
        .map((g) => indexOfGeneral(state, g))
        .filter((i) => zunweiOptions(state, general, state.generals[i]).length > 0)
    if (cands.length === 0) return { error: '没有可以对其执行剩余选项的角色' }
    general.zunweiPhaseKey = phaseKey
    askChooseTarget(state, general, `${ZUNWEI}_target`, '尊位',
        '选择一名其他角色，再选择一项可执行的选项（该选项会被永久移除）', cands)
}) as any)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${ZUNWEI}_target`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, ZUNWEI)
    const cands = ctx.candidateIndices ?? []
    const idx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    if (idx === undefined || !cands.includes(idx)) return { error: '请选择一名合法的其他角色' }
    state.pendingResponseQueue.shift()
    const target = state.generals[idx]
    if (!target?.alive) return
    const options = zunweiOptions(state, general, target)
    if (options.length === 0) return
    askSkill(state, general, `${ZUNWEI}_opt`, '尊位',
        `对【${getGeneralName(target)}】选择一项执行，然后移除该项`,
        { options, guozhao_shan_zunwei_target: idx }, true)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, `${ZUNWEI}_opt`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, ZUNWEI)
    state.pendingResponseQueue.shift()
    const targetIdx = ctx.guozhao_shan_zunwei_target ?? -1
    const target = state.generals[targetIdx]
    if (!general.alive || !target?.alive) return
    const action = String(data.action ?? '')
    const pick = action === 'opt1' ? 1 : action === 'opt2' ? 2 : action === 'opt3' ? 3 : 0
    if (pick === 0) return
    if ((general.zunweiRemoved ?? []).includes(pick)) return { error: '该项已被移除' }
    const name = getGeneralName(general)
    if (pick === 1) {
        const need = Math.max(0, target.hand.length - general.hand.length)
        const count = Math.min(5, need)
        if (count > 0) {
            const drawn = drawForGeneral(state, general, count)
            general.hand.push(...drawn)
            addLog(state, `【${name}】【尊位】摸${drawn.length}张牌，手牌数至${general.hand.length}（【${getGeneralName(target)}】${target.hand.length}）`)
        } else {
            addLog(state, `【${name}】【尊位】手牌数已不少于【${getGeneralName(target)}】，不摸牌`)
        }
    } else if (pick === 2) {
        let moved = 0
        for (let guard = 0; guard < 8 && equipCountOf(general) < equipCountOf(target); guard++) {
            const pool = movableFieldCards(target, general)
                .sort((a, b) => cardKeepValue(a) - cardKeepValue(b))
            if (pool.length === 0) break
            if (!applyFieldMove(state, general, targetIdx, indexOfGeneral(state, general), pool[0].id, '尊位')) break
            moved += 1
        }
        addLog(state, `【${name}】【尊位】将【${getGeneralName(target)}】的${moved}张装备牌移至自己的装备区（${equipCountOf(general)}/${equipCountOf(target)}）`)
    } else {
        const delta = Math.max(0, target.hp - general.hp)
        if (delta > 0) {
            recoverHp(state, general, delta)
            addLog(state, `【${name}】【尊位】回复${delta}点体力至${general.hp}（【${getGeneralName(target)}】${target.hp}）`)
        } else {
            addLog(state, `【${name}】【尊位】体力已不少于【${getGeneralName(target)}】，不回复`)
        }
    }
    general.zunweiRemoved = [...(general.zunweiRemoved ?? []), pick]
    addLog(state, `【${name}】【尊位】第${pick}项已永久移除（剩余：${[1, 2, 3].filter((o) => !general.zunweiRemoved!.includes(o)).join('/') || '无'}）`)
}) as ResponseHandler)
