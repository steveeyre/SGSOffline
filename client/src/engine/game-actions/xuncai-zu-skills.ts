/**
 * 族荀采 · 还阴（锁定技，进入濒死状态时将手牌摸至四张）／ 烈誓。
 *
 * 还阴原在 `dying.ts` enterDyingState 入口段内联，挂 `dyingEntry` order 20。
 * `drawForGeneral`（含存木类技能的牌堆处理）由 dying.ts 通过 ctx 注入，本包不回读核心文件。
 * 烈誓 2026-12-09 从 `index.ts` 迁来：登记与发起同处一文件。
 */
import { GameState, GeneralInstance, ResponseType } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { hasSkill, indexOfGeneral } from './base'
import { registerDyingEntryHook } from './dying-hooks'
import { registerSkillHandler } from '../skill-registry'
import { LIESHI_OPTIONS, lieshiDisabledReason, lieshiOptionUsable } from './skill-primitives'

function startLieshi(state: GameState, general: GeneralInstance, data: { targetIndices?: number[] }): { error: string } | void {
    if (!hasSkill(general, 'xuncai_zu_lieshi')) return { error: '你没有此技能' }
    // 界面上烈誓是「先点一名其他角色 → 确定发动」：把发动时已选好的目标带进询问，
    // 等族荀采选完自己的选项后直接令该角色选择，不再追问一次目标。
    const preselected = data?.targetIndices?.length === 1 ? state.generals[data.targetIndices[0]] : undefined
    const targetIndex = preselected && preselected !== general && preselected.alive ? data.targetIndices![0] : undefined
    // 本阶段不限次。仍记一笔「已发动」，只给 AI 的每回合一次启发式用：AI 的发动条件是
    // 「手里缺闪或缺杀」，几乎长期成立，放开后在同一个出牌阶段里会反复发动
    // （自对弈 seed 8005 曾因此跑到 6 万步仍未结束）。
    general.skillsUsedThisTurn.push('xuncai_zu_lieshi')
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'xuncai_zu_lieshi',
            skillName: '烈誓',
            description: '选择一项执行，然后令一名其他角色选择其余两项中的一项',
            // 手里没有【闪】/【杀】时对应项仍列出来，只置灰并说明原因（藏起来会让人以为只有一条路）
            options: [
                ...LIESHI_OPTIONS.map(o => (lieshiOptionUsable(general, o.action) ? o : {
                    ...o,
                    disabled: true,
                    disabledReason: lieshiDisabledReason(general, o.action),
                })),
                { action: 'decline', label: '不发动' },
            ],
            xuncai_zu_lieshi_ownerIndex: indexOfGeneral(state, general),
            ...(targetIndex !== undefined ? { xuncai_zu_lieshi_targetIndex: targetIndex } : {}),
        },
    })
    addLog(state, `【${getGeneralName(general)}】发动【烈誓】`)
}

registerSkillHandler('xuncai_zu_lieshi', (state, general, data) => startLieshi(state, general, data))


registerDyingEntryHook(20, ({ state, dying, drawForGeneral }) => {
    if (!hasSkill(dying, 'xuncai_zu_huanyin')) return false
    if (dying.hand.length >= 4) return false
    const hyNeed = 4 - dying.hand.length
    const hyDrawn = drawForGeneral(state, dying, hyNeed)
    dying.hand.push(...hyDrawn)
    addLog(state, `【${getGeneralName(dying)}】【还阴】将手牌摸至四张，摸${hyDrawn.length}张牌`)
    return false
})
