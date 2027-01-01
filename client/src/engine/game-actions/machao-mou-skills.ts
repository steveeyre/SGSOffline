/**
 * 谋马超 · 铁骑谋弈（双方各选一项，相同则无事发生；不同则按选择结算）。
 *
 * 原在 `index.ts`（`mouyiChoices` 的秘密选择状态 + 选项处理器 + 登记）。
 *
 * 归位方式见 docs/archive/log/2026-12-09-index-wiring.md §17。
 */
import { drawCards } from '../deck'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { pendingCtx, skillPendingCtx } from '../pending-context'
import { SkillOptionHandler, registerSkillOption } from '../skill-registry'
import { hasCardInHandOrEquip } from './base'
import { MOUYI_OPTIONS, applyMouyiSlashDamage } from './respond'
import { GameState, ResponseType } from 'sgsoffline-shared'

/** 双方各选一项的秘密选择：第二个人提交前不得看到第一个人的结果 */
export const mouyiChoices = new WeakMap<GameState, { self?: string; other?: string }>()

/** machao_mou_tieqi_mouyi 的选项结算（谋马超铁骑的谋弈） */
export const machaoMouyiOption: SkillOptionHandler = (state, general, pending, action) => {
    const ctx = skillPendingCtx(pending, 'machao_mou_tieqi_mouyi')
    const attackCardId = pendingCtx(pending).attackCardId
    const attackerIdx = ctx.machao_mou_tieqi_mouyi_attackerIndex ?? -1
    const victimIdx = ctx.machao_mou_tieqi_mouyi_victimIndex ?? -1
    const attacker = state.generals[attackerIdx]
    const victim = state.generals[victimIdx]
    const pick = action === 'mouyi_gain' ? 'gain' : 'draw'
    state.pendingResponseQueue.shift()
    const store = mouyiChoices.get(state) ?? {}
    const labelOf = (value: string): string => (value === 'gain' ? '直取敌营' : '扰阵疲敌')
    if (ctx.machao_mou_tieqi_mouyi_side !== 'other') {
        store.self = pick
        mouyiChoices.set(state, store)
        addLog(state, `【谋弈】【${getGeneralName(attacker)}】已选择`)
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: victimIdx,
            context: {
                skillId: 'machao_mou_tieqi_mouyi',
                skillName: '谋弈',
                description: '与对方各选一项，所选相同则无事发生',
                options: MOUYI_OPTIONS,
                machao_mou_tieqi_mouyi_side: 'other',
                machao_mou_tieqi_mouyi_attackerIndex: attackerIdx,
                machao_mou_tieqi_mouyi_victimIndex: victimIdx,
                attackCardId,
            },
        })
        return
    }
    store.other = pick
    mouyiChoices.delete(state)
    if (!attacker?.alive || !victim?.alive) return
    addLog(state, `【谋弈】【${getGeneralName(attacker)}】选${labelOf(store.self ?? '')}，【${getGeneralName(victim)}】选${labelOf(pick)}`)
    if (store.self === pick) {
        addLog(state, '【谋弈】双方所选相同，谋弈失败')
    } else if (store.self === 'gain') {
        if (hasCardInHandOrEquip(victim)) {
            addLog(state, `【谋弈】【${getGeneralName(attacker)}】执行【直取敌营】`)
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_FANKUI_PICK,
                targetGeneralIndex: attackerIdx,
                context: {
                    sourceGeneralIndex: victimIdx,
                    skillName: '谋弈',
                    machao_mou_tieqi_mouyi_gain: true,
                    machao_mou_tieqi_mouyi_attackerIndex: attackerIdx,
                    machao_mou_tieqi_mouyi_victimIndex: victimIdx,
                    attackCardId,
                },
            })
            return
        }
        addLog(state, `【谋弈】【${getGeneralName(victim)}】没有牌可拿`)
    } else {
        const drawn = drawCards(state, 2)
        attacker.hand.push(...drawn)
        addLog(state, `【谋弈】【${getGeneralName(attacker)}】执行【扰阵疲敌】，摸${drawn.length}张牌`)
    }
    applyMouyiSlashDamage(state, attackerIdx, victimIdx, attackCardId)
}

registerSkillOption('machao_mou_tieqi_mouyi', machaoMouyiOption)
