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
import { hasSkill, indexOfGeneral } from './base'
import { registerSkillHandler } from '../skill-registry'

function startFuxun(state: GameState, general: GeneralInstance): { error: string } | void {
    if (!hasSkill(general, 'wanghun_zu_fuxun')) return { error: '你没有此技能' }
    if (general.skillsUsedThisTurn.includes('wanghun_zu_fuxun')) return { error: '本阶段【抚循】已发动过' }
    const others = state.generals.filter(g => g.alive && g !== general)
    if (others.length === 0) return { error: '没有其他角色' }
    const canGain = others.some(g => g.hand.length > 0)
    const canGive = general.hand.length > 0
    if (!canGain && !canGive) return { error: '没有可交出的手牌' }
    general.skillsUsedThisTurn.push('wanghun_zu_fuxun')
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

/** 抚循：手牌数与目标相同，且双方手牌本阶段只因此法变化过（用阶段开始快照近似） */
function fuxunOnlyChangedByThis(owner: GeneralInstance, target: GeneralInstance, mode: 'gain' | 'give'): boolean {
    if (target.hand.length !== owner.hand.length) return false
    const ownerDelta = owner.hand.length - (owner.phaseStartHandCount ?? owner.hand.length)
    const targetDelta = target.hand.length - (target.phaseStartHandCount ?? target.hand.length)
    const expected = mode === 'gain' ? 1 : -1
    return ownerDelta === expected && targetDelta === -expected
}

/** 抚循：满足条件后询问是否将一张牌当基本牌使用 */
export function offerFuxunConvert(state: GameState, owner: GeneralInstance, target: GeneralInstance, mode: 'gain' | 'give'): void {
    if (owner.hand.length === 0) return
    if (!fuxunOnlyChangedByThis(owner, target, mode)) return
    const options: Array<{ action: string; label: string }> = [
        { action: 'slash', label: '将一张牌当【杀】使用' },
    ]
    if (owner.hp < owner.maxHp) options.push({ action: 'peach', label: '将一张牌当【桃】使用' })
    options.push({ action: 'wine', label: '将一张牌当【酒】使用' })
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, owner),
        context: {
            skillId: 'wanghun_zu_fuxun_convert',
            skillName: '抚循',
            description: '双方手牌数相同，可将一张牌当基本牌使用',
            options,
        },
    })
    addLog(state, `【${getGeneralName(owner)}】【抚循】满足条件，可将一张牌当基本牌使用`)
}

registerSkillHandler('wanghun_zu_fuxun', (state, general) => startFuxun(state, general))
