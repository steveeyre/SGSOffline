/**
 * 界程普：殷鉴（本批调整——移除【疠火】，换入【殷鉴】）。
 *
 * 殷鉴：当有至少两张牌不因使用或打出一次性进入弃牌堆时，你可以摸一张牌。
 *
 * 口径：
 *  - 「不因使用或打出」用 `discardCardsOf` 这条统一出口判定：它正是「弃置/失去而置入弃牌堆」
 *    的入口（萦香、溃诛、奋音等同类技能都从这里统计），使用/打出的牌走别的通道，不会误触发；
 *  - 「一次性」＝同一次 `discardCardsOf` 调用里的批次，批次 ≥2 张才询问（不跨批次累加）；
 *  - 触发者是持有殷鉴的角色（不限弃牌者本人：原文没有归属限定），多个持有者各问一次。
 *  - 询问直接 push 到队列尾部（不走 askSkill 的「同回合五次」额度），答「发动」摸 1 张。
 */
import { ResponseType } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { skillPendingCtx } from '../pending-context'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { registerCardLostHook } from './card-loss-hooks'
import { hasSkill } from './base'
import { drawForGeneral } from './damage'

export const YINJIAN = 'chengpu_jie_yinjian'

registerCardLostHook((state, _owner, cards) => {
    if (cards.length < 2) return
    for (const g of state.generals) {
        if (!g.alive || !hasSkill(g, YINJIAN)) continue
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(g),
            context: {
                skillId: YINJIAN,
                skillName: '殷鉴',
                description: `有 ${cards.length} 张牌不因使用或打出一次性进入弃牌堆：可以摸一张牌`,
                options: [
                    { action: 'accept', label: '发动殷鉴' },
                    { action: 'decline', label: '放弃' },
                ],
                chengpu_jie_yinjian_count: cards.length,
            },
        })
        addLog(state, `【${getGeneralName(g)}】可发动【殷鉴】（一次进入弃牌堆 ${cards.length} 张）`)
    }
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, YINJIAN, ((state, general, pending, data) => {
    const count = Number(skillPendingCtx(pending, YINJIAN).chengpu_jie_yinjian_count ?? 0)
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') !== 'accept') return
    if (!general.alive || !hasSkill(general, YINJIAN)) return
    const drawn = drawForGeneral(state, general, 1)
    general.hand.push(...drawn)
    addLog(state, `【${getGeneralName(general)}】【殷鉴】摸${drawn.length}张牌（本次一次进入弃牌堆 ${count} 张）`)
}) as ResponseHandler)
