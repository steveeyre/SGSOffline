/**
 * 许劭 · 评荐（伤害与行动/结束阶段侧实现）。
 *
 * 评荐：行动阶段、结束阶段、受到伤害后，从对应时机的技能池里随机抽取三个，令其选择获得一个，直到该时机结束。
 * 界许劭的【评鉴】与旧【评荐】共用基础 id，两者不能混用，所以这里仍显式排除 `xushao_jie_pingjian`。
 *
 * 原为 `damage.ts` 的整函数 `maybePingjian`（自带技能判定与队列去重）。搬走后核心留同名出口，
 * 本文件在模块求值时用 `initPingjianHook` 注册实现；`dealDamage` 里原先那句额外的 `hasSkill` 前置判断
 * 已删除——判在本实现内，外部无需重复判一次。
 */
import { ResponseType, type GameState, type GeneralInstance } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName, getSkillDefById } from '../generals'
import { pendingCtx } from '../pending-context'
import { randomInt } from '../rng'
import { hasSkill } from './base'
import { initPingjianHook, pingjianSkillPool } from './damage'

initPingjianHook((state: GameState, owner: GeneralInstance, timing: 'action' | 'end' | 'damage') => {
    if (!owner.alive || !hasSkill(owner, 'xushao_pingjian')) return
    if (hasSkill(owner, 'xushao_jie_pingjian')) return
    if (state.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'xushao_pingjian')) return
    const gained = owner.pingjianGained ?? []
    const pool = pingjianSkillPool(state, timing).filter(id => !gained.includes(id))
    if (pool.length === 0) return
    const picks: string[] = []
    const bag = [...pool]
    while (picks.length < 3 && bag.length > 0) {
        picks.push(bag.splice(randomInt(bag.length), 1)[0])
    }
    const nameOf = (id: string): string => getSkillDefById(id)?.name ?? id
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(owner),
        context: {
            skillId: 'xushao_pingjian', skillName: '评荐',
            description: '从将池技能中随机抽取三个，选择获得其中一个直到时机结束',
            // desc 让悬停能读出技能原文——候选多是别的武将的技能，凭名字选等于闭眼选
            options: [
                ...picks.map(id => ({
                    action: id,
                    label: `获得【${nameOf(id)}】`,
                    desc: getSkillDefById(id)?.description ?? '',
                })),
                { action: 'decline', label: '不发动' },
            ],
            xushao_pingjian_timing: timing,
        },
    })
    addLog(state, `【${getGeneralName(owner)}】可发动【评荐】`)
})
