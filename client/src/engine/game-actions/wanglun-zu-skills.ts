/**
 * 族王沦 · 求心（主动技入口）。
 *
 * 原在 `index.ts` 与它的 `registerSkillHandler` 相邻；搬来后注册随包走，index 只 import 本文件。
 * 见 docs/archive/log/2026-12-09-index-wiring.md §15。
 */
import { GameState, GeneralInstance } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { hasSkill } from './base'
import { askChooseTarget } from './damage'
import { registerSkillHandler } from '../skill-registry'

function startQiuxin(state: GameState, general: GeneralInstance): { error: string } | void {
    if (!hasSkill(general, 'wanglun_zu_qiuxin')) return { error: '你没有此技能' }
    if (general.skillsUsedThisTurn.includes('wanglun_zu_qiuxin')) return { error: '本阶段【求心】已发动过' }
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && g !== general)
        .map(({ i }) => i)
    if (candidates.length === 0) return { error: '没有其他角色' }
    general.skillsUsedThisTurn.push('wanglun_zu_qiuxin')
    askChooseTarget(state, general, 'wanglun_zu_qiuxin_target', '求心',
        '选择一名其他角色，由其选择你下一张使用的牌类型', candidates)
    addLog(state, `【${getGeneralName(general)}】发动【求心】`)
}

registerSkillHandler('wanglun_zu_qiuxin', (state, general) => startQiuxin(state, general))
