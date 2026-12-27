/**
 * 轮次结束 / 开始钩子统一入口（经典统率、王者之战 4v4、血战到底共用）。
 *
 * 三个模式的“轮”调度不同：统率走开始新大回合，4v4 走 1→8 号位绕回，血战走双方选角清空
 * actedSeats；但「每轮结束时」与「每轮开始时」的技能集合必须一致，避免某个模式漏接导致
 * 技能静默失效。调用方负责在 end 钩子之后推进 roundNumber / roundSerial 等轮次计数，
 * 再调用 start 钩子（与统率原先 startNewRound 的顺序一致）。
 */
import type { GameState } from 'sgsoffline-shared'
import { generalHasSkill as hasSkillById } from './skill-state'
import { triggerZhendanDraw } from './game-actions/damage-triggers'
import { triggerYuzhiRoundEnd, triggerYuzhiRoundStart } from './game-actions/skill-hooks'
import { triggerHulieChuanyuRoundEnd, triggerHulieChuanyuRoundStart } from './game-actions/brawl-phase-skills'
import { triggerHuangchengyanZecaiRoundEnd } from './game-actions/jiangwei-sp-skills'
import { clearZhugeguoPackRound } from './game-actions/zhugeguo-skills'
import { maybeMuruiRoundStart } from './game-actions/zhangyi-skills'
import { cleanupMashuMouRoundEnd, maybeMashuMouChengceRoundStart } from './game-actions/mashu-mou-round'
import { maybePangtongMouHongceRoundStart } from './game-actions/pangtong-mou-skills'
import { maybeShensuRoundStart } from './game-actions/xiahouyuan-sp-skills'

/** 每轮结束时：在轮次计数递增之前调用 */
export function triggerRoundEndHooks(state: GameState): void {
    // 镇胆②（闪赵云）：每轮结束时摸X张牌，然后本轮此技能失效
    for (const g of state.generals) {
        if (g.alive && hasSkillById(g, 'zhaoyun_shan_zhendan')) triggerZhendanDraw(state, g)
    }
    // 迂志（族钟会）②：每轮结束时弃置标记牌，并按条件选择一项
    triggerYuzhiRoundEnd(state)
    // 传舆（胡烈）：每轮结束
    triggerHulieChuanyuRoundEnd(state)
    // 择才（姜维 SP）：到期清理
    triggerHuangchengyanZecaiRoundEnd(state)
    // 诸葛果：轮次清理
    clearZhugeguoPackRound(state)
    // 呈策（谋马谡）：清理上一轮的新斩 / 杀记录
    cleanupMashuMouRoundEnd(state)
}

/** 每轮开始时：在轮次计数递增与 acted 标志重置之后调用 */
export function triggerRoundStartHooks(state: GameState): void {
    // 迂志（族钟会）①：每轮开始时展示一张手牌、标记并摸 X 张牌
    triggerYuzhiRoundStart(state)
    // 暮锐（张翼）①：每轮开始时可使用一张牌
    maybeMuruiRoundStart(state)
    // 传舆（胡烈）：每轮开始
    triggerHulieChuanyuRoundStart(state)
    // 呈策（谋马谡）：每轮开始
    maybeMashuMouChengceRoundStart(state)
    // 宏策（谋庞统）：首轮开始时令一名角色选择一项
    maybePangtongMouHongceRoundStart(state)
    // 神速（SP夏侯渊）：每轮开始时可进行一个使用牌无距离限制的额外回合
    maybeShensuRoundStart(state)
}