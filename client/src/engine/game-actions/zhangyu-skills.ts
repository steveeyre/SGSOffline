/**
 * 技能实现：张裕。
 *
 * 相谶：出牌阶段限一次，选一名角色 → 从其「同势力 + 同初始体力」武将的技能池里
 * 随机抽三个（排除限定技 / 觉醒技 / 主公技）令张裕选择获得一个；已有三个时改为摸一张。
 * 以此获得的技能记在 zhangyuGainedSkills，回合结束时统一失去。
 * 张裕或上次发动选中的角色体力变化后，本阶段可再发动（清空阶段键）。
 *
 * 命定：限定技，进入濒死时接管——体力回到 1、直到自己下个回合结束时受到的伤害为 0、
 * 失去除此技能外的所有技能、摸「相谶 累计获得技能数」（至多 5）张牌并随机获得三个技能，
 * 然后自己的回合结束时失去 1 点体力。
 *
 * 各处落点与其它 skill 模块一致：伤害拦截走 registerDamageHook，体力变化走
 * registerHpChangeHook，濒死接管由 damage.ts 的 enterDyingState 调用 maybeZhangyuMingding。
 */
import { GameState, GeneralInstance, ResponseType, SkillType, TurnPhase } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { GENERALS, getGeneralName, getSkillDefById } from '../generals'
import { randomInt } from '../rng'
import { loseHp, drawForGeneral, askChooseTarget } from './damage';
import { registerDamageHook } from './damage-hook-registry';
import { registerSkillHandler, registerSkillResponse, type ResponseHandler, type SkillHandler } from '../skill-registry'
import { currentPhaseKey, hasSkill, indexOfGeneral, registerHpChangeHook } from './base'
import { pendingCtx, skillPendingCtx } from '../pending-context'
import { isSkillSuppressedByWansha } from '../skill-state'
import { registerDyingQueueHook, registerMingdingResolver } from './dying-hooks'

/** 技能包初始化：依赖为空，只用于在对局装配阶段登记伤害钩子 */
export function initZhangyuSkills(_deps: unknown): void {
    registerDamageHook(zhangyuPreventDamage)
}

/** 相谶可获得的技能：同势力、同初始体力，排除限定 / 觉醒 / 主公技 */
function xiangchenPool(state: GameState, owner: GeneralInstance, target: GeneralInstance): string[] {
    const kingdom = target.kingdomOverride ?? GENERALS.find(g => g.id === target.generalId)?.kingdom ?? 'qun'
    const maxHp = GENERALS.find(g => g.id === target.generalId)?.maxHp ?? target.maxHp
    const ids: string[] = []
    for (const def of GENERALS) {
        if (def.kingdom !== kingdom || def.maxHp !== maxHp) continue
        for (const skill of def.skills) {
            if (skill.type === SkillType.LIMITED || skill.type === SkillType.AWAKENED) continue
            if (skill.commanderOnly) continue
            if (ids.includes(skill.id)) continue
            if (hasSkill(owner, skill.id)) continue
            if (getSkillDefById(skill.id)?.type === SkillType.LIMITED) continue
            ids.push(skill.id)
        }
    }
    void state
    return ids
}

/** 相谶：出牌阶段限一次（体力变化后可再次发动） */
const runXiangchen: SkillHandler = (state, general) => {
    if (!hasSkill(general, 'zhangyu_xiangchen')) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) {
        return { error: '只能在你的出牌阶段发动' }
    }
    const key = currentPhaseKey(state)
    if (general.zhangyuPhaseKey === key) return { error: '本阶段已发动过【相谶】' }
    const candidates = state.generals.map((g, i) => ({ g, i })).filter(({ g }) => g.alive).map(({ i }) => i)
    if (candidates.length === 0) return { error: '没有可选角色' }
    general.zhangyuPhaseKey = key
    addLog(state, `【${getGeneralName(general)}】发动【相谶】`)
    askChooseTarget(state, general, 'zhangyu_xiangchen_target', '相谶',
        '选择一名角色：从其同势力、同初始��力的武将技能中随机抽三个并获得一个', candidates)
    return
}

registerSkillHandler('zhangyu_xiangchen', runXiangchen)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'zhangyu_xiangchen_target', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, 'zhangyu_xiangchen')
    const idx = data.targetIndex as number | undefined
    const candidates = ctx.candidateIndices ?? []
    if (idx === undefined || !candidates.includes(idx)) return { error: '请选择一名角色' }
    const target = state.generals[idx]
    if (!target?.alive) return { error: '目标无效' }
    state.pendingResponseQueue.shift()
    general.zhangyuLastTarget = idx
    const gained = general.zhangyuGainedSkills ?? []
    if (gained.length >= 3) {
        const drawn = drawForGeneral(state, general, 1)
        general.hand.push(...drawn)
        addLog(state, `【${getGeneralName(general)}】【相谶】已有三个以此法获得的技能，改为摸${drawn.length}张牌`)
        return
    }
    const pool = xiangchenPool(state, general, target)
    if (pool.length === 0) {
        const drawn = drawForGeneral(state, general, 1)
        general.hand.push(...drawn)
        addLog(state, `【${getGeneralName(general)}】【相谶】没有可选技能，改为摸${drawn.length}张牌`)
        return
    }
    const picks: string[] = []
    const bag = [...pool]
    while (picks.length < 3 && bag.length > 0) picks.push(bag.splice(randomInt(bag.length), 1)[0])
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'zhangyu_xiangchen_pick',
            skillName: '相谶',
            description: '选择获得一个技能（回合结束时失去）',
            // desc 让悬停能读出技能原文：这三个候选来自目标将面，不认识的技能没法凭名字判断
            options: picks.map(id => ({
                action: id,
                label: `获得【${getSkillDefById(id)?.name ?? id}】`,
                desc: getSkillDefById(id)?.description ?? '',
            })),
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhangyu_xiangchen_pick', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, 'zhangyu_xiangchen')
    state.pendingResponseQueue.shift()
    const options = (ctx.options ?? []).map(o => o.action)
    const picked = options.includes(String(data.action)) ? String(data.action) : options[0]
    if (!picked) return
    if (data.action === 'decline') return
    const gained = general.zhangyuGainedSkills ?? []
    if (gained.length >= 3) return
    general.acquiredSkills = [...(general.acquiredSkills ?? []), picked]
    general.zhangyuGainedSkills = [...gained, picked]
    general.zhangyuGainedCount = (general.zhangyuGainedCount ?? 0) + 1
    addLog(state, `【${getGeneralName(general)}】【相谶】获得技能【${getSkillDefById(picked)?.name ?? picked}】直到回合结束`)
}) as ResponseHandler)

/** 相谶②：张裕或上次目标体力变化后，本阶段可再发动一次 */
registerHpChangeHook((state, general) => {
    const owner = state.generals.find(g => g.alive && hasSkill(g, 'zhangyu_xiangchen'))
    if (!owner) return
    const selfIdx = state.generals.indexOf(owner)
    const touched = state.generals.indexOf(general) === selfIdx || state.generals.indexOf(general) === owner.zhangyuLastTarget
    if (!touched) return
    if (owner.zhangyuPhaseKey === undefined) return
    owner.zhangyuPhaseKey = undefined
    addLog(state, `【${getGeneralName(owner)}】【相谶】体力变化，本阶段可再次发动`)
})

/** 相谶：回合结束时失去以此法获得的技能；命定：回合结束时失去 1 点体力并结束免疫 */
export function maybeZhangyuTurnEnd(state: GameState, general: GeneralInstance): void {
    if (!general || state.generals.indexOf(general) !== state.activeGeneralIndex) return
    if (hasSkill(general, 'zhangyu_xiangchen') || (general.zhangyuGainedSkills?.length ?? 0) > 0) {
        const gained = general.zhangyuGainedSkills ?? []
        if (gained.length > 0) {
            general.acquiredSkills = (general.acquiredSkills ?? []).filter(id => !gained.includes(id))
            addLog(state, `【${getGeneralName(general)}】【相谶】失去${gained.length}个以此法获得的技能`)
        }
        general.zhangyuGainedSkills = []
    }
    if (general.zhangyuImmune && general.zhangyuImmuneArmedTurn !== undefined
        && (state.turnSerial ?? 0) > general.zhangyuImmuneArmedTurn) {
        general.zhangyuImmune = false
        general.zhangyuImmuneArmedTurn = undefined
        addLog(state, `【${getGeneralName(general)}】【命定】本回合结束，不再防止伤害`)
    }
    if (general.mingdingUsed) {
        loseHp(state, general, 1)
        addLog(state, `【${getGeneralName(general)}】【命定】回合结束，失去1点体力`)
    }
}

/** 命定：进入濒死时接管（由 damage.ts 的 enterDyingState 调用，返回 true 表示已接管） */
export function maybeZhangyuMingding(state: GameState, general: GeneralInstance): boolean {
    if (!general || !general.alive || general.hp > 0) return false
    if (!hasSkill(general, 'zhangyu_mingding')) return false
    if ((general.usedLimitedSkills ?? []).includes('zhangyu_mingding')) return false
    general.usedLimitedSkills = [...(general.usedLimitedSkills ?? []), 'zhangyu_mingding']
    general.mingdingUsed = true
    general.hp = 1
    general.zhangyuImmune = true
    general.zhangyuImmuneArmedTurn = state.turnSerial
    // 失去除此技能外的所有技能
    const own = GENERALS.find(g => g.id === general.generalId)?.skills.map(s => s.id) ?? []
    general.lostSkills = [...new Set([...(general.lostSkills ?? []), ...own.filter(id => id !== 'zhangyu_mingding')])]
    const drawCount = Math.min(5, general.zhangyuGainedCount ?? 0)
    if (drawCount > 0) {
        const drawn = drawForGeneral(state, general, drawCount)
        general.hand.push(...drawn)
        addLog(state, `【${getGeneralName(general)}】【命定】摸${drawn.length}张牌`)
    }
    // 随机获得三个技能（永久）
    const pool = GENERALS.filter(g => g.kingdom === (GENERALS.find(x => x.id === general.generalId)?.kingdom ?? 'qun'))
        .flatMap(g => g.skills)
        .filter(s => s.type !== SkillType.LIMITED && s.type !== SkillType.AWAKENED && !s.commanderOnly)
        .map(s => s.id)
        .filter(id => !hasSkill(general, id))
    const gained: string[] = []
    const bag = [...new Set(pool)]
    while (gained.length < 3 && bag.length > 0) gained.push(bag.splice(randomInt(bag.length), 1)[0])
    general.acquiredSkills = [...new Set([...(general.acquiredSkills ?? []), ...gained])]
    addLog(state, `【${getGeneralName(general)}】【命定】体力回复至1点，获得技能：${gained.map(id => `【${getSkillDefById(id)?.name ?? id}】`).join('')}`)
    return true
}

/**
 * 命定：防止伤害（直到自己下个回合结束）。
 * 由 initZhangyuSkills 在对局装配时注册——zhangyu 会被 dying.ts 引用，若在模块顶层调
 * registerDamageHook 会撞上 damage → dying → zhangyu 的环（damageHooks 还没初始化）。
 */
export function zhangyuPreventDamage(
    state: GameState,
    _attacker: GeneralInstance | null,
    target: GeneralInstance,
    amount: number,
): number {
    if (amount <= 0) return amount
    if (!target.zhangyuImmune) return amount
    addLog(state, `【${getGeneralName(target)}】【命定】防止此伤害`)
    return 0
}

// 命定（张裕）：濒死询问后的接管判定（返回 false 时 dying.ts 中止其后续清理）
registerMingdingResolver((state, general) => maybeZhangyuMingding(state, general))
// 濒死入队 40：命定（限定技；已在队列里就不重复入队）
registerDyingQueueHook(40, (state, target) => {
    if (!target.alive || !hasSkill(target, 'zhangyu_mingding')) return
    if (target.usedLimitedSkills.includes('zhangyu_mingding')) return
    if (isSkillSuppressedByWansha(state, target)) return
    if (state.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'zhangyu_mingding')) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(target),
        context: {
            skillId: 'zhangyu_mingding',
            skillName: '命定',
            description: '体力回复至1点，直到你的下个回合结束防止受到伤害，然后失去除此技能外的所有技能并随机获得三个技能',
        },
    })
    addLog(state, `【${getGeneralName(target)}】可发动【命定】`)
})