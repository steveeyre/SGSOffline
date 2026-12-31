/**
 * 闪司马懿：鹰视 / 蜕骨 / 背誓。
 *
 * 鹰视——当你翻面时：观看牌堆底 3 张，用其中的牌蓄谋 0 次（每有一名角色死亡，数字 +1，每个数字至多 +2），
 *   然后将其余牌与你区域内（手牌 / 装备区 / 判定区）最没用的一张共 1+ 张牌，
 *   进入 `SKILL_GUANXING_ARRANGE(mode='yingshi')` 人工排序窗口，由玩家自行决定哪些「置于牌堆顶」、
 *   哪些「置于牌堆底」以及顺序（与羽化 / 观星同一个面板）。
 *   口径（用户确认）：蓄谋张数 = 已死亡角色数，上限 2；取观到的牌里价值最高的 N 张蓄谋。
 *
 * 蜕骨——回合开始时，你可以翻面：摸 X 张（X = 存活势力数）、本回合手牌上限 +X，
 *   然后可选一名装备区有牌的角色，令其获得其装备区的所有牌（收回手牌）。
 *   每轮结束时，若你本回合未行动过（= 因翻面被跳过的那一回合），你执行一个额外回合。
 *   当你失去装备区里的最后一张牌后，你回复 1 点体力。
 *
 * 背誓——锁定技：有角色于你的回合内失去装备牌后，其下次受到的伤害 +1。
 *   挂在 `clearEquipSlot`（与翦羽同一个出口），伤害加成在 `dealDamage` 里结算。
 */
import {
    Card, EquipSlot, GameState, GeneralInstance, ResponseType, TurnPhase,
} from 'sgsoffline-shared'
import { addFx, addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { pendingCtx, skillPendingCtx } from '../pending-context'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { cardKeepValue, clearEquipSlot, hasSkill, indexOfGeneral, kingdomCount, recoverHp } from './base'
import { askChooseTarget, drawForGeneral } from './damage'

export const YINGSHI = 'simayi_shan_yingshi'
export const TUIGU = 'simayi_shan_tuigu'
export const BEISHI = 'simayi_shan_beishi'

// ── 鹰视 ────────────────────────────────────────────────────

/** 已死亡角色数（蓄谋数字：每死一人 +1，至多 2） */
function deathCount(state: GameState): number {
    return state.generals.filter((g) => !g.alive).length
}

/** 翻面时的鹰视结算（由 `flipGeneral` 调用） */
export function maybeYingshiFlip(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, YINGSHI)) return
    if (state.deck.length === 0) return
    const take = Math.min(2, deathCount(state))
    const viewCount = Math.min(3, state.deck.length)
    const bottom = state.deck.splice(state.deck.length - viewCount, viewCount)
    // 蓄谋：把最值钱的 take 张扣到判定区
    const sorted = [...bottom].sort((a, b) => cardKeepValue(b) - cardKeepValue(a))
    const toXumou = sorted.slice(0, take)
    const rest = bottom.filter((c) => !toXumou.includes(c))
    if (toXumou.length > 0) {
        general.xumouCards = [...(general.xumouCards ?? []), ...toXumou]
        addLog(state, `【${getGeneralName(general)}】【蓄谋】将 ${toXumou.length} 张牌扣置于判定区`)
    }
    addLog(state, `【${getGeneralName(general)}】【鹰视】观看牌堆底${viewCount}张，其中${toXumou.length}张蓄谋`)
    // 区域内（手牌/装备区/判定区）最没用的一张放牌堆顶
    const areaCandidates: { card: Card; take: () => Card | undefined }[] = []
    for (const c of general.hand) {
        areaCandidates.push({
            card: c,
            take: () => {
                const i = general.hand.findIndex((x) => x.id === c.id)
                return i >= 0 ? general.hand.splice(i, 1)[0] : undefined
            },
        })
    }
    for (const slot of Object.values(EquipSlot)) {
        const eq = general.equip[slot]
        if (eq) areaCandidates.push({ card: eq, take: () => clearEquipSlot(state, general, slot) })
    }
    for (const c of general.judgeZone ?? []) {
        areaCandidates.push({
            card: c,
            take: () => {
                const i = general.judgeZone.findIndex((x) => x.id === c.id)
                return i >= 0 ? general.judgeZone.splice(i, 1)[0] : undefined
            },
        })
    }
    const chosen = [...areaCandidates].sort((a, b) => cardKeepValue(a.card) - cardKeepValue(b.card))[0]
    const area = chosen?.take()
    const arrangeCards: Card[] = [...rest, ...(area ? [area] : [])]
    if (arrangeCards.length === 0) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_GUANXING_ARRANGE,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: YINGSHI, skillName: '鹰视',
            mode: 'yingshi',
            guanxingCards: arrangeCards,
            guanxingTopLabel: '置于牌堆顶',
            guanxingBottomLabel: '置于牌堆底',
        },
    })
}

registerSkillResponse(ResponseType.SKILL_GUANXING_ARRANGE, YINGSHI, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const cards = ctx.guanxingCards ?? []
    const topIds = (data.topCardIds as string[] | undefined) ?? []
    const bottomIds = (data.bottomCardIds as string[] | undefined) ?? []
    const allIds = cards.map(c => c.id)
    const submitted = [...topIds, ...bottomIds]
    if (submitted.length !== allIds.length || new Set(submitted).size !== submitted.length
        || !submitted.every(id => allIds.includes(id))) {
        return { error: '请将所有牌分配到牌堆顶或牌堆底' }
    }
    state.pendingResponseQueue.shift()
    const topCards = topIds.map(id => cards.find(c => c.id === id)!).filter(Boolean)
    const bottomCards = bottomIds.map(id => cards.find(c => c.id === id)!).filter(Boolean)
    state.deck.unshift(...topCards)
    state.deck.push(...bottomCards)
    addLog(state, `【${getGeneralName(general)}】【鹰视】将${topCards.length}张牌置于牌堆顶、${bottomCards.length}张牌置于牌堆底`)
}) as ResponseHandler)

// ── 蜕骨 ────────────────────────────────────────────────────

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, TUIGU, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (data.action !== 'confirm' || !general.alive) return
    // 翻面（蜕骨的翻面是自己选择，直接置位即可，无需走 flipGeneral 的通用口径）
    general.flipped = !general.flipped
    addLog(state, `【${getGeneralName(general)}】【蜕骨】翻面`)
    addFx(state, { kind: 'status', actor: state.generals.indexOf(general), statusChange: general.flipped ? 'flip' : 'unflip' })
    // 翻面即触发鹰视
    if (general.flipped) maybeYingshiFlip(state, general)
    const x = kingdomCount(state)
    if (x > 0) {
        const drawn = drawForGeneral(state, general, x)
        general.hand.push(...drawn)
        general.handLimitDelta = (general.handLimitDelta ?? 0) + x
        addLog(state, `【${getGeneralName(general)}】【蜕骨】摸${drawn.length}张牌，本回合手牌上限+${x}`)
    }
    // 可选：令一名装备区有牌的角色收回其所有装备
    const cands = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && (Object.values(g.equip).filter(Boolean).length > 0))
        .map(({ i }) => i)
    if (cands.length === 0) return
    askChooseTarget(state, general, `${TUIGU}_target`, '蜕骨',
        '选择一名装备区有牌的角色，令其获得其装备区的所有牌', cands)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${TUIGU}_target`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, TUIGU)
    const cands = ctx.candidateIndices ?? []
    const idx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    if (idx === undefined || !cands.includes(idx)) return { error: '请选择一名合法的目标' }
    state.pendingResponseQueue.shift()
    const target = state.generals[idx]
    if (!target?.alive) return
    const taken: string[] = []
    for (const slot of Object.keys(target.equip) as Array<keyof GeneralInstance['equip']>) {
        const card = target.equip[slot]
        if (!card) continue
        delete target.equip[slot]
        target.hand.push(card)
        taken.push(card.id)
    }
    addLog(state, `【${getGeneralName(general)}】【蜕骨】令【${getGeneralName(target)}】收回装备区的${taken.length}张牌`)
    // 失去最后一张装备 → 回血（由 clearEquipSlot 的统一钩子处理；这里手动搬运要自己补）
    if (hasSkill(target, TUIGU)) recoverHp(state, target, 1)
}) as ResponseHandler)

/** 回合开始时询问：需由 `turn-start-phase.ts` 调用 */
export function maybeTuiguTurnStart(state: GameState, general: GeneralInstance): boolean {
    if (!general.alive || !hasSkill(general, TUIGU)) return false
    if (general.flipped) return false
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: TUIGU,
            skillName: '蜕骨',
            description: '翻面：摸 X 张牌（X 为存活势力数）且本回合手牌上限 +X，然后可令一名装备区有牌的角色收回装备',
            options: [
                { action: 'confirm', label: '发动：翻面并摸牌' },
                { action: 'decline', label: '不发动' },
            ],
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【蜕骨】`)
    return true
}

/** 回合结束：本回合因翻面被跳过 → 记下由 `resumeAdvanceAfterTurn` 补一个额外回合 */
export function noteTuiguSkippedTurnEnd(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, TUIGU)) return
    if (general.tuiguSkippedRound !== (state.roundSerial ?? 0)) return
    general.tuiguSkippedRound = undefined
    state.tuiguExtraTurnIdx = indexOfGeneral(state, general)
    addLog(state, `【${getGeneralName(general)}】【蜕骨】本回合未行动，将执行一个额外回合`)
}

// ── 背誓 ────────────────────────────────────────────────────

/** 装备被拿走后的记账（`clearEquipSlot` 调用）：某个闪司马懿的回合内失去装备 → 下次受伤 +1 */
export function noteBeishiEquipLoss(state: GameState, owner: GeneralInstance): void {
    if (!owner.alive) return
    const bsOwner = state.generals.find((g) => g.alive && hasSkill(g, BEISHI)
        && indexOfGeneral(state, g) === state.activeGeneralIndex)
    if (!bsOwner || bsOwner === owner) return
    owner.beishiMark = true
    addLog(state, `【${getGeneralName(owner)}】于【${getGeneralName(bsOwner)}】的回合内失去装备牌，下次受到的伤害+1`)
}
