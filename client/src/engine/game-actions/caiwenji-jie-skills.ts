/**
 * 界蔡文姬 · 悲歌（一名角色受到【杀】伤害后的判定询问）。
 *
 * 原在 `damage.ts` 的受伤后段落里内联：任一存活角色持有【悲歌】、
 * 有牌可弃且牌堆非空时，为受伤角色入队一次判定询问。挂 `afterDamageSettled` order 20。
 */
import { ResponseType } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { hasSkill } from './base'
import { registerDamageAftershock } from './damage-aftershock'
import { registerDeathSelfAskHook } from './dying-hooks'

registerDamageAftershock('afterDamageSettled', 20, ({ state, attacker, target, amount, fromSlash }) => {
    if (amount <= 0 || !fromSlash || !target.alive) return
    const tgtName = getGeneralName(target)
    for (const bg of state.generals) {
        if (!bg.alive || !hasSkill(bg, 'caiwenji_jie_beige')) continue
        if (bg.hand.length === 0 && !Object.values(bg.equip).some(Boolean)) continue
        if (state.deck.length === 0) continue
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(bg),
            context: {
                skillId: 'caiwenji_jie_beige',
                skillName: '悲歌',
                description: `令【${tgtName}】进行判定，然后你弃置一张牌决定悲歌效果`,
                caiwenji_jie_beige_ownerIndex: state.generals.indexOf(bg),
                caiwenji_jie_beige_victimIndex: state.generals.indexOf(target),
                caiwenji_jie_beige_sourceIndex: attacker ? state.generals.indexOf(attacker) : -1,
            },
        })
        addLog(state, `【${getGeneralName(bg)}】可发动【悲歌】`)
    }
})

/**
 * 断肠（界蔡文姬）：阵亡时指定一名存活角色，其选择失去一个武将技能。
 * 原在 `dying.ts` handleDeath 里、阵亡询问之前内联，挂 `deathSelfAsk` order 10。
 */
registerDeathSelfAskHook(10, ({ state, dead, askChooseTarget, duanchangSkillOptions }) => {
    if (!hasSkill(dead, 'caiwenji_jie_duanchang')) return
    const deadIdx = state.generals.indexOf(dead)
    const dcCandidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== deadIdx && duanchangSkillOptions(g).length > 0)
        .map(({ i }) => i)
    if (dcCandidates.length === 0) return
    askChooseTarget(state, dead, 'caiwenji_jie_duanchang_target', '断肠',
        '指定一名角色，其选择失去一个武将技能', dcCandidates)
    addLog(state, `【${getGeneralName(dead)}】【断肠】：指定一名角色失去一个武将技能`)
})
