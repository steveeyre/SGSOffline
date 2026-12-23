/** 评鉴（界许劭）的临时访客技能授予、触发后移去访客的统一入口。 */
import { GameState, GeneralInstance, ResponseType, SkillType } from 'sgsoffline-shared'
import { getGeneralById } from '../generals'
import { getSkillDefById } from '../generals'

/** 可评鉴的访客技能：锁定技或无类型标签（被动/触发）技能 */
export function pingjianVisitorSkills(generalId: string): { id: string; name: string }[] {
    const def = getGeneralById(generalId)
    if (!def) return []
    return def.skills
        .filter(s => s.type === SkillType.LOCKED || s.type === SkillType.PASSIVE)
        .map(s => ({ id: s.id, name: s.name }))
}

/** 触发后询问移去哪一张“访客” */
export function askXushaoJieRemove(state: GameState, general: GeneralInstance, visitorId: string): void {
    const visitors = general.yingmenVisitors ?? []
    if (!general.alive || !visitors.includes(visitorId)) return
    const selfIdx = state.generals.indexOf(general)
    const visitorName = getGeneralById(visitorId)?.name ?? visitorId
    const others = visitors.filter(id => id !== visitorId)
    const options = [{ action: 'removeSelf', label: `移去“访客”【${visitorName}】并摸一张牌` }]
    if (others.length > 0) options.push({ action: 'removeOther', label: '移去另一张“访客”' })
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: selfIdx,
        context: {
            skillId: 'xushao_jie_pingjian_remove', skillName: '评鉴',
            description: '选择一项：移去该“访客”并摸一张牌，或移去另一张“访客”',
            options,
            xushao_jie_pingjian_visitorId: visitorId,
        },
    })
}

/** 消耗一个待发动的访客技能，并按其来源访客询问移去 */
export function consumeXushaoJieGrant(state: GameState, general: GeneralInstance, skillId: string): boolean {
    const grants = general.xushaoJieGrants ?? []
    const idx = grants.findIndex(id => id === skillId)
    if (idx < 0) return false
    const visitorId = general.xushaoJieGrantVisitor?.[idx]
    const rest = grants.filter((_, i) => i !== idx)
    general.xushaoJieGrants = rest
    general.xushaoJieGrantVisitor = (general.xushaoJieGrantVisitor ?? []).filter((_, i) => i !== idx)
    const def = getSkillDefById(skillId)
    if (def) {
        // 日志由调用方补名字更方便，此处只记录技能已发动完毕
    }
    if (visitorId) askXushaoJieRemove(state, general, visitorId)
    return true
}
