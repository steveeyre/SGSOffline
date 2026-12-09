import { Card, GameState, GeneralInstance, SkillTrigger, SkillType } from 'sgsoffline-shared'
import { SkillOptionHandler } from '../skill-registry'
import { getAttackRange, addLog } from '../game-state'
import { getGeneralById, getGeneralName, getSkillDefById } from '../generals'
import { pendingCtx } from '../pending-context'
import { indexOfGeneral, kingdomOf, sameClan } from './base'
import { loseHp } from './damage'
import { cardFullName } from '../card-utils'

/**
 * 单点副作用：少数技能只缺「一个收尾函数」，没有独立武将包，先集中在这里。
 *
 * 新增技能不要再往这里加：能放进 \`<武将>-skills.ts\` 的，一律放进对应武将包，
 * 这样「这名武将做了什么」在一个文件里就能读完。本文件只保留已经搬出来的历史条目。
 */

export function nearestOtherIndexes(state: GameState, general: GeneralInstance): number[] {
    const candidates = state.generals
        .map((g, idx) => ({ g, idx }))
        .filter(({ g }) => g.alive && g !== general)
    if (candidates.length === 0) return []
    const dist = (g: GeneralInstance) => getAttackRange(general, g, state.generals).distance
    const min = Math.min(...candidates.map(({ g }) => dist(g)))
    return candidates.filter(({ g }) => dist(g) === min).map(({ idx }) => idx)
}

export function visitorWeakness(generalId: string): number {
    const def = getGeneralById(generalId)
    if (!def) return 100
    const negativeSkills = ['sunluyu_zhixi', 'dingyuan_pansha', 'sunluyu_mumu']
    let score = 0
    for (const s of def.skills) {
        if (negativeSkills.includes(s.id)) score += 40
        else if (s.type === SkillType.LOCKED) score += 4
        else if (s.trigger === SkillTrigger.ACTIVE) score += 10
        else score += 16
    }
    if (def.maxHp >= 4) score += 3
    return score
}

export function grantJilue(state: GameState, general: GeneralInstance): void {
    const granted = [
        'simayi_shen_jilue', 'simayi_shen_guicai', 'simayi_shen_fangzhu',
        'simayi_shen_jizhi', 'simayi_shen_zhiheng', 'simayi_shen_wansha',
    ]
    const owned = general.acquiredSkills ?? []
    general.acquiredSkills = [...owned.filter(id => !granted.includes(id)), ...granted]
    addLog(state, `【${getGeneralName(general)}】获得【极略】（鬼才 / 放逐 / 集智 / 制衡 / 完杀）`)
}

export const xunyouZuDaojieOption: SkillOptionHandler = (state, general, pending, action) => {
    const ctx = pendingCtx(pending)
    const name = getGeneralName(general)
    state.pendingResponseQueue.shift()
    if (action === 'loseSkill') {
        const djLostId = ctx.daojieLockedSkillId as string | undefined
        if (!djLostId) return
        general.lostSkills = [...(general.lostSkills ?? []), djLostId]
        addLog(state, `【${name}】【蹈节】失去锁定技【${getSkillDefById(djLostId)?.name ?? djLostId}】`)
    } else {
        loseHp(state, general, 1)
        addLog(state, `【${name}】【蹈节】失去1点体力`)
    }
    const djCardId = ctx.daojieCardId as string
    const djIdx = state.discard.findIndex(c => c.id === djCardId)
    if (djIdx < 0) return
    const djCard = state.discard.splice(djIdx, 1)[0]
    // 同族 = 同姓氏且拥有宗族技（如【蹈节】）的角色；没有同族时自己收回此牌
    const djAlly = state.generals.find(g =>
        g.alive && g !== general && sameClan(general, g)
        && (getGeneralById(g.generalId)?.skills ?? []).some(s => s.id.endsWith('_daojie')))
    const djRecipient = djAlly ?? general
    djRecipient.hand.push(djCard)
    addLog(state, `【${name}】【蹈节】令【${getGeneralName(djRecipient)}】获得${cardFullName(djCard)}`)
    return
}
