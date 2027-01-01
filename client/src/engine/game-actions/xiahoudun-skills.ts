/**
 * 夏侯惇系 · 刚烈（夏侯惇 / 界 / 谋 / 竞 四版共用入口）。
 *
 * 原内联在 `damage.ts` 的「存活且未濒死」段里（反馈 / 遗计 / 流矢 之后、解围之前）。
 * 现在挂在 `afterDamageAliveAsk` 的 order 40：同一次锚点调用内排在流矢之后，
 * 与原来「流矢 → 刚烈」的相邻顺序一致。
 *
 * 函数本身仍导出，因为 `damage-triggers.ts` 的受伤管线（`triggerDamagePassiveSkills`）
 * 还有一处同名调用，从本包直接 import。
 *
 * 四版差异照原样保留：
 *   - 谋：不判定，先问「弃你或来源一张牌 / 对来源造成 1 点伤害」，且要求有存活来源；
 *   - 竞：按点数逐次询问，判定对象由夏侯惇自己选，不要求来源；
 *   - 基础：要求有来源，按点数逐次询问判定。
 */
import type { GameState, GeneralInstance } from 'sgsoffline-shared'
import { ResponseType, TurnPhase } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { cardFullName } from '../card-utils'
import { getGeneralName } from '../generals'
import { askSkill } from './damage'
import { hasSkill } from './base'
import { registerDamageAftershock } from './damage-aftershock'
import { registerDrawGainedHook } from './draw-event-hooks'

export function queueGangliePrompts(
    state: GameState,
    target: GeneralInstance,
    attacker: GeneralInstance | null | undefined,
    amount: number,
): void {
    // 谋夏侯惇【刚烈】不用判定牌，先于牌堆检查处理：一次伤害只问一次
    if (target.alive && hasSkill(target, 'xiahoudun_mou_ganglie')) {
        if (!attacker || !attacker.alive) return
        const mouOwnerIdx = state.generals.indexOf(target)
        const mouSrcIdx = state.generals.indexOf(attacker)
        // 判定区的牌不属于该角色：文本「一张牌」只算手牌 + 装备区
        const areaOf = (g: GeneralInstance) =>
            g.hand.length + Object.values(g.equip).filter(Boolean).length
        const canDiscard = areaOf(target) > 0 || (attacker !== target && areaOf(attacker) > 0)
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: mouOwnerIdx,
            context: {
                skillId: 'xiahoudun_mou_ganglie',
                skillName: '刚烈',
                description: '选择一项执行：1.弃置你或伤害来源的一张牌；2.对伤害来源造成1点伤害',
                options: [
                    ...(canDiscard ? [{ action: 'ganglie_mou_option1', label: '弃置你或伤害来源的一张牌' }] : []),
                    { action: 'ganglie_mou_option2', label: `对【${getGeneralName(attacker)}】造成1点伤害` },
                    { action: 'decline', label: '不发动' },
                ],
                xiahoudun_ganglie_mouOwnerIndex: mouOwnerIdx,
                xiahoudun_ganglie_mouSourceIndex: mouSrcIdx,
            },
        })
        addLog(state, `【${getGeneralName(target)}】可发动【刚烈】`)
        return
    }
    if (!target.alive || state.deck.length === 0) return
    const tgtName = getGeneralName(target)
    if (hasSkill(target, 'xiahoudun_jing_ganglie')) {
        // 文本为“当你受到1点伤害后”：按点数逐次询问；判定对象由夏侯惇自己选
        if (!state.generals.some(g => g.alive && g !== target)) return
        for (let gi = 0; gi < amount; gi++) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: state.generals.indexOf(target),
                context: {
                    skillId: 'xiahoudun_jing_ganglie',
                    skillName: '刚烈',
                    description: `选择一名其他角色判定：红色你对其造成1点伤害、黑色你弃其一张牌（第${gi + 1}/${amount}次）`,
                },
            })
        }
        addLog(state, `【${tgtName}】可发动【刚烈】（${amount}次）`)
        return
    }
    if (!attacker || !hasSkill(target, 'xiahoudun_ganglie')) return
    for (let gi = 0; gi < amount; gi++) {
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(target),
            context: {
                skillId: 'xiahoudun_ganglie',
                skillName: '刚烈',
                description: `判定，非♥则来源弃2牌或受1伤（第${gi + 1}/${amount}次）`,
                attackerGeneralIndex: state.generals.indexOf(attacker),
            },
        })
    }
    addLog(state, `【${tgtName}】可发动【刚烈】（${amount}次）`)
}

registerDamageAftershock('afterDamageAliveAsk', 40, ({ state, attacker, target, amount }) => {
    queueGangliePrompts(state, target, attacker, amount)
})

/**
 * 清俭（界夏侯惇）：摸牌阶段外获得牌后，可将一张牌交给其他角色，当前回合角色手牌上限+1。
 *
 * 原为 `damage.ts` 的模块级 helper + 导出，被四处调用：`drawForGeneral` 内部一处（现在改为
 * `draw-event-hooks` 的「获得牌后」钩子，落点与原调用行完全一致），以及 `respond-confirm.ts`、
 * `respond-confirm-cases.ts`、`skill-resolve.ts` 三处显式调用（那三个文件不是核心三文件，改为从本包 import）。
 */
export function triggerQingjian(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, 'xiahoudun_qingjian')) return
    if (state.generals[state.activeGeneralIndex] !== general) return
    if (state.turnPhase === TurnPhase.DRAW) return
    if (general.skillsUsedThisTurn.includes('xiahoudun_qingjian')) return
    if (general.hand.length === 0) return
    const friend = state.generals
        .filter(o => o !== general && o.alive && o.faction === general.faction)
        .sort((a, b) => a.hand.length - b.hand.length)[0]
    if (!friend) return
    const gift = [...general.hand].sort((a, b) => (a.value ?? 0) - (b.value ?? 0))[0]
    askSkill(state, general, 'xiahoudun_qingjian', '清俭',
        `将${cardFullName(gift)}交给【${getGeneralName(friend)}】，当前回合角色本回合手牌上限+1`,
        { xiahoudun_qingjian_cardId: gift.id, xiahoudun_qingjian_targetIndex: state.generals.indexOf(friend) })
}

registerDrawGainedHook((state, general) => triggerQingjian(state, general))
