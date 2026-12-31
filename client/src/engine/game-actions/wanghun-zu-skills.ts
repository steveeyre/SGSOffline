/**
 * 族王浑 · 抚循（出牌阶段限一次：获得或交给一名其他角色一张手牌；
 * 若双方手牌数相同且本阶段只因此法变化，可继续把一张牌当基本牌使用）。
 *
 * 2026-12-09 从 `game-actions/index.ts` 迁出：发起、条件判断与转化入口同处一文件。
 * `responses/support.ts` 的转化确认分支直接从这里取 `offerFuxunConvert`，
 * 不再经 `../index` 转手。
 */
import { GameState, GeneralInstance, ResponseType } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { hasSkill, indexOfGeneral, wineUsableThisTurn } from './base'
import { getAttackRange } from '../game-state'
import { kongchengBlocksTarget } from '../target-predicates'
import { registerSkillHandler } from '../skill-registry'

function startFuxun(state: GameState, general: GeneralInstance): { error: string } | void {
    if (!hasSkill(general, 'wanghun_zu_fuxun')) return { error: '你没有此技能' }
    if (general.skillsUsedThisTurn.includes('wanghun_zu_fuxun')) return { error: '本阶段【抚循】已发动过' }
    const others = state.generals.filter(g => g.alive && g !== general)
    if (others.length === 0) return { error: '没有其他角色' }
    const canGain = others.some(g => g.hand.length > 0)
    const canGive = general.hand.length > 0
    if (!canGain && !canGive) return { error: '没有可交出的手牌' }
    const options: Array<{ action: string; label: string; disabled?: boolean; disabledReason?: string }> = []
    // 两项都列出来：付不出的置灰并写明原因
    options.push(canGain
        ? { action: 'fuxun_gain', label: '获得一名其他角色的一张手牌' }
        : {
            action: 'fuxun_gain',
            label: '获得一名其他角色的一张手牌',
            disabled: true,
            disabledReason: '其他角色都没有手牌',
        })
    options.push(canGive
        ? { action: 'fuxun_give', label: '交给一名其他角色一张手牌' }
        : {
            action: 'fuxun_give',
            label: '交给一名其他角色一张手牌',
            disabled: true,
            disabledReason: '你没有手牌',
        })
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: { skillId: 'wanghun_zu_fuxun', skillName: '抚循', description: '选择一项', options },
    })
    addLog(state, `【${getGeneralName(general)}】发动【抚循】`)
}

/** 抚循：手牌数与目标相同，且目标手牌本阶段仅因此法变化过（优先按阶段开始手牌 id 集合差判定）。
 * 注意：不要求发动者自己的手牌相对阶段开始恰好变化 1 张——发动者可以先挂装备/用牌调整手牌数再发动，
 * 原文只限制「其（目标）手牌数与你相同且本阶段仅以此法变化过」。 */
function fuxunOnlyChangedByThis(owner: GeneralInstance, target: GeneralInstance, mode: 'gain' | 'give'): boolean {
    if (target.hand.length !== owner.hand.length) return false
    // 有阶段开始的手牌 id 快照时按集合差判断：即使目标先使用/弃置再被补牌、最终张数碰巧相同，
    // 也能识别出「本阶段不仅因此法变化过」。只走这一法时：gain = 少一张原牌，give = 多一张新牌。
    const startIds = target.phaseStartHandIds
    if (Array.isArray(startIds)) {
        const now = new Set(target.hand.map(c => c.id))
        const was = new Set(startIds)
        if (mode === 'gain') {
            return now.size === was.size - 1 && [...now].every(id => was.has(id))
        }
        return now.size === was.size + 1 && [...was].every(id => now.has(id))
    }
    const targetDelta = target.hand.length - (target.phaseStartHandCount ?? target.hand.length)
    const expected = mode === 'gain' ? 1 : -1
    return targetDelta === -expected
}

/** 抚循：满足条件后询问是否将一张牌当基本牌使用 */
export function offerFuxunConvert(state: GameState, owner: GeneralInstance, target: GeneralInstance, mode: 'gain' | 'give'): void {
    if (owner.hand.length === 0) return
    if (!fuxunOnlyChangedByThis(owner, target, mode)) return
    const hasSlashTarget = state.generals.some(g => g.alive && g !== owner
        && getAttackRange(owner, g, state.generals).inRange && !kongchengBlocksTarget(g))
    const options: Array<{ action: string; label: string }> = []
    if (hasSlashTarget) options.push({ action: 'slash', label: '将一张牌当【杀】使用' })
    if (owner.hp < owner.maxHp) options.push({ action: 'peach', label: '将一张牌当【桃】使用' })
    if (wineUsableThisTurn(state, owner)) options.push({ action: 'wine', label: '将一张牌当【酒】使用' })
    if (options.length === 0) return
    options.push({ action: 'decline', label: '不转化' })
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, owner),
        context: {
            skillId: 'wanghun_zu_fuxun_convert',
            skillName: '抚循',
            description: '双方手牌数相同，可将一张牌当基本牌使用',
            options,
            wanghun_zu_fuxun_convert_mode: mode,
        },
    })
    addLog(state, `【${getGeneralName(owner)}】【抚循】满足条件，可将一张牌当基本牌使用`)
}

registerSkillHandler('wanghun_zu_fuxun', (state, general) => startFuxun(state, general))
