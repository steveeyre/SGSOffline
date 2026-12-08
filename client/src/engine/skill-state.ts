/**
 * 「这名角色现在有没有这个技能」「这个技能现在能不能发动」的唯一实现。
 *
 * 第一条判断原本在六个模块里各写了一遍，而且实现并不一致：
 *   - game-actions / turn-manager 会看 lostSkills（失去技能），AI 侧三处都不看；
 *   - 只有 game-actions 看 yijueNoSkillTurn（非锁定技失效）；
 *   - card-utils / ai-synergy 用的是字面 id 比较，认不出界/竞形态。
 *
 * 第二条（能否发动）散得更开：每个「本轮/本阶段/本回合失效」的技能各自有一个标记，
 * 判定分别写在引擎结算、AI 候选生成、界面按钮、回合管理四处。
 *
 * 结果就是同一个问题有多种答案：AI 按「技能还在、还能用」给候选打分，引擎却判定
 * 已失效；界武将的转化技在 cardFit / canPlayAsNegate 里被当成不存在。
 *
 * 这里按最严格的那份统一，其它模块一律转调。放在独立文件是为了避开
 * game-state ↔ card-utils 已有的互相引用。
 */
import { GameState, GeneralInstance, ResponseType, SeatRole, SkillType } from 'sgsoffline-shared'
import { pendingCtx, type PendingContext } from './pending-context'
import { getGeneralById, skillBaseId, skillMatches } from './generals'

/**
 * 判断「有没有这个技能」只需要这几项：武将 id、失去/获得/失效标记。
 * 用最小字段集合而不是 GeneralInstance，界面拿客户端视图也能复用同一份判断。
 */
export interface SkillHolder {
    generalId: string
    lostSkills?: string[]
    acquiredSkills?: string[]
    tempSkills?: string[]
    yijueNoSkillTurn?: number
}

/**
 * 该技能是否属于持有者的非锁定技。
 * 评鉴 / 百出等临时获得的技能不在武将定义里，查不到按非锁定处理（宁严勿松）。
 */
function isNonLockedSkill(general: SkillHolder, skillId: string): boolean {
    const def = getGeneralById(general.generalId)
    if (!def) return true
    const skillDef = def.skills.find((s) => skillMatches(general.generalId, s.id, skillId))
        ?? (def.grantedSkills ?? []).find((s) => skillMatches(general.generalId, s.id, skillId))
    return !skillDef || skillDef.type !== SkillType.LOCKED
}

/**
 * 角色是否持有该技能（拥有性判断）。
 *
 * skillId 可以是基础 id 或带 _jie / _jing 的形态 id：skillMatches 负责形态归一，
 * 因此调用方写 `guanyu_wusheng` 也能匹配界关羽的 `guanyu_jie_wusheng`。
 */
export function generalHasSkill(general: SkillHolder, skillId: string): boolean {
    const gid = general.generalId
    // 蹈节 / 觉醒 / 户晓等技能会让人永久失去技能
    if (general.lostSkills?.some((id) => skillMatches(gid, id, skillId))) return false
    const def = getGeneralById(gid)
    const native = def?.skills.some((s) => skillMatches(gid, s.id, skillId)) ?? false
    const acquired = general.acquiredSkills?.some((id) => skillMatches(gid, id, skillId)) ?? false
    // 诈夺：结算期临时继承的技能按已有技能处理
    const temp = general.tempSkills?.some((id) => skillMatches(gid, id, skillId)) ?? false
    if (!native && !acquired && !temp) return false
    // 「本回合非锁定技失效」：义绝（界关羽）、反间（界周瑜）、铁骑（界马超）共用此标记，
    // 回合开始时统一清理。
    if (general.yijueNoSkillTurn !== undefined && isNonLockedSkill(general, skillId)) return false
    return true
}

/** 同上，但容忍 undefined（AI 侧很多地方直接拿 generals[i] 用） */
export function generalHasSkillMaybe(
    general: SkillHolder | undefined | null,
    skillId: string,
): boolean {
    return general ? generalHasSkill(general, skillId) : false
}

const KINGDOM_NAMES: Record<string, string> = { wei: '魏', shu: '蜀', wu: '吴', qun: '群' }

/**
 * 势力技（kingdomOnly）在当前势力下是否可用。
 * 闪张辽 / 闪张郃的群、魏双形态靠 kingdomOverride 切换，技能本身不会被失去。
 */
export function skillKingdomAllowed(general: GeneralInstance, skillId: string): boolean {
    const def = getGeneralById(general.generalId)
    const skillDef = def?.skills.find((s) => skillMatches(general.generalId, s.id, skillId))
    const need = skillDef?.kingdomOnly
    if (!need) return true
    const current = general.kingdomOverride ?? def?.kingdom ?? 'qun'
    return current === need
}

/** 判定「失效标记」需要的回合上下文 */
export interface SkillTurnContext {
    turnSerial?: number
    roundNumber?: number
    /** 传入后会额外判定「完杀」这类依赖整局状态的失效 */
    state?: GameState
    /** 当前阶段键（currentPhaseKey）；「每阶段限一次」的技能靠它判断次数是否属于本阶段 */
    phaseKey?: string
}

/**
 * 单技能级的「本轮/本阶段/本回合失效」标记 → 失效原因。
 *
 * 标记按作用域分两类：按回合（turnSerial 相等）、按轮（roundNumber 相等）。
 */
const TURN_SCOPED_BLOCKERS: Array<{
    skillId: string
    turn: (g: GeneralInstance) => number | undefined
    reason: string
}> = [
    { skillId: 'wenyang_zhuifeng', turn: (g) => g.zhuifengDisabledTurn, reason: '本阶段【椎锋】已失效' },
    { skillId: 'gaolan_jungong', turn: (g) => g.jungongDisabledTurn, reason: '本回合【峻攻】已失效' },
    { skillId: 'zhonghui_zu_xieshu', turn: (g) => g.xieshuDisabledTurn, reason: '本回合【挟术】已失效' },
    { skillId: 'dongzhuo_banghuai', turn: (g) => g.banghuaiDisabledTurn, reason: '本回合【崩坏】已失效' },
    { skillId: 'jianyong_qiaoshuo', turn: (g) => g.cannotUseTrickTurn, reason: '本回合【巧说】已失效' },
    // 奋剑（夏侯荣）：「每回合各限一次」的两条分支各记一次，这里只封已用过的【决斗】分支；
    // 【桃】分支由濒死询问自己按 fenjianPeachTurn 判定
    { skillId: 'xiahourong_fenjian', turn: (g) => g.fenjianDuelTurn, reason: '本回合【奋剑】的【决斗】已发动过' },
]

/**
 * 按「出牌阶段」失效的技能：标记在阶段结束时由 turn-manager 复位。
 * 黩武是布尔标记，战绝是计数阈值（本阶段以此法摸过三张牌后失效）。
 */
const PHASE_SCOPED_BLOCKERS: Array<{
    skillId: string
    blocked: (g: GeneralInstance) => boolean
    reason: string
}> = [
    { skillId: 'zhugeke_duwu', blocked: (g) => g.duwuLockedThisPhase === true, reason: '本阶段【黩武】已失效' },
    {
        skillId: 'liuchen_zhanjue',
        blocked: (g) => (g.zhanjueDrawnThisPhase ?? 0) >= 3,
        reason: '本阶段【战绝】已失效',
    },
]

/**
 * 完杀②（界贾诩）：其回合内的濒死结算期间，除濒死者和其以外的角色非锁定技失效。
 *
 * 作用域是「本次濒死结算」，既不属于回合也不属于阶段，只能读 pendingResponseQueue。
 */
export function isSkillSuppressedByWansha(state: GameState, general: GeneralInstance): boolean {
    const ask = state.pendingResponseQueue.find((p) => p.type === ResponseType.PEACH_SAVE_ASK)
    if (!ask) return false
    const owner = state.generals[state.activeGeneralIndex]
    // 按界版完杀的技能 id 判定：奇技授予的【完杀】同样能压制非锁定技
    if (!owner?.alive || !generalHasSkill(owner, 'jiaxu_jie_wansha')) return false
    if (general === owner) return false
    const dyingIdx = pendingCtx(ask).dyingGeneralIndex as number | undefined
    if (dyingIdx !== undefined && state.generals[dyingIdx] === general) return false
    return true
}

/**
 * 「按次数用完」的主动技 → 不可发动原因。
 *
 * 这些技能的计数器没有写进 skillsUsedThisTurn（有的按回合序号、有的按阶段键、
 * 有的带追加次数），界面按钮与 AI 候选只读 skillsUsedThisTurn 就会一直以为还能用，
 * 于是出现「按钮亮着、点下去必定被拒」。结算分支仍是权威，这里把同一份状态
 * 投影成一行判定，供按钮与 skillUseInfo 共用。
 */
const USAGE_EXHAUSTED_BLOCKERS: Array<{
    skillId: string
    reason: (g: GeneralInstance, ctx: SkillTurnContext) => string | undefined
}> = [
    {
        // 三陈（杜预）：出牌阶段限一次；弃牌类别均不同时由结算分支退回次数
        skillId: 'duyu_sanchen',
        reason: (g, ctx) => {
            const key = phaseKeyOf(ctx)
            if (key === undefined || g.sanchenPhaseKey !== key) return undefined
            return (g.sanchenUsed ?? 0) >= 1 + (g.sanchenBonus ?? 0) ? '本阶段【三陈】已发动' : undefined
        },
    },
    {
        // 破竹（杜预）：未造成伤害则本回合失效
        skillId: 'duyu_pozhou',
        reason: (g, ctx) => g.pozhouDisabledTurn !== undefined && g.pozhouDisabledTurn === ctx.turnSerial
            ? '本回合【破竹】已失效' : undefined,
    },
    { skillId: 'caimao_zuolian', reason: (g) => (g.zuolianUsesPhase ?? 0) > 0 ? '本阶段【佐练】已发动' : undefined },
    { skillId: 'yangqiu_saojian', reason: (g) => g.saojianUsed === true ? '本阶段【扫奸】已发动' : undefined },
    {
        skillId: 'zhurong_sp_manhou',
        reason: (g, ctx) => g.manhouTurn !== undefined && g.manhouTurn === ctx.turnSerial
            ? '本回合【蛮后】已发动' : undefined,
    },
    {
        // 离论（族王广）：用阶段键判断，额外出牌阶段可以再发动
        skillId: 'wangguang_zu_lilun',
        reason: (g, ctx) => {
            const key = phaseKeyOf(ctx)
            return key !== undefined && g.lilunPhaseKey === key ? '本阶段【离论】已发动过' : undefined
        },
    },
    {
        // 青囊（界华佗）：弃红牌可在本阶段再发动一次，弃非红牌本阶段即用完
        skillId: 'huatuo_qingnang',
        reason: (g, ctx) => generalHasSkill(g, 'huatuo_jie_qingnang')
            && g.qingnangTurn !== undefined && g.qingnangTurn === ctx.turnSerial && !g.qingnangRepeat
            ? '本阶段已使用过【青囊】' : undefined,
    },
    // ── 乱斗池第八批 ──
    {
        // 醉锋（谋周瑜）：出牌阶段限 X 次（X = 体力上限）
        skillId: 'zhouyu_mou_zuifeng',
        reason: (g) => g.skillsUsedThisTurn.includes('__zuifeng_blocked__')
            ? '本回合【醉锋】已失效'
            : (g.zuifengUsesPhase ?? 0) >= g.maxHp ? '本阶段【醉锋】已用满次数' : undefined,
    },
    {
        // 奇袭（SP甘宁）：基础 1 次 + 首次发动后本回合进弃牌堆的黑色牌数
        skillId: 'ganning_sp_qixi',
        reason: (g, ctx) => {
            const extra = g.qixiBaseline === undefined || !ctx.state
                ? 0
                : ctx.state.discard
                    .slice(Math.min(g.qixiBaseline, ctx.state.discard.length))
                    .filter((c) => c.suit === 'spade' || c.suit === 'club').length
            return (g.qixiUsedThisTurn ?? 0) >= 1 + extra ? '本回合【奇袭】已用尽' : undefined
        },
    },
    {
        // 尊谏（星诸葛瑾）：每个花色每阶段限一次；手牌数全场唯一最多后本回合失效
        skillId: 'zhugejin_xing_zunjian',
        reason: (g, ctx) => g.zunjianDisabledTurn !== undefined && g.zunjianDisabledTurn === ctx.turnSerial
            ? '本回合【尊谏】已失效'
            : (g.zunjianSuitsPhase ?? []).length >= 4 ? '本阶段【尊谏】各花色已用尽' : undefined,
    },
    {
        // 振翼（势赵云）：出牌阶段限两次
        skillId: 'zhaoyun_shi_zhenyi',
        reason: (g) => (g.zhenyiUsesPhase ?? 0) >= 2 ? '本阶段【振翼】已用满两次' : undefined,
    },
]

/** 次数判定要阶段键（额外出牌阶段可再用）；调用方没给阶段键时退化为「不判定」 */
function phaseKeyOf(ctx: SkillTurnContext): string | undefined {
    return ctx.phaseKey
}

/**
 * 这个技能现在能不能发动；能发动返回 undefined，不能则返回可展示的原因。
 *
 * 覆盖「持有但暂时失效」与「次数已用完」两类；通用的限一次 / 限定技
 * 仍由各技能与 skillsUsedThisTurn、usedLimitedSkills 自行判断。
 */
export function skillBlockedReason(
    general: GeneralInstance,
    skillId: string,
    ctx: SkillTurnContext = {},
): string | undefined {
    if (!generalHasSkill(general, skillId)) {
        return general.yijueNoSkillTurn !== undefined
            ? '本回合非锁定技失效'
            : '已失去该技能'
    }

    // 势力技：势力不符时技能仍在，但不可发动
    const def = getGeneralById(general.generalId)
    const needKingdom = def?.skills.find((s) => skillMatches(general.generalId, s.id, skillId))?.kingdomOnly
    if (needKingdom) {
        const current = general.kingdomOverride ?? def?.kingdom ?? 'qun'
        if (current !== needKingdom) {
            return `势力技：需${KINGDOM_NAMES[needKingdom]}势力（当前${KINGDOM_NAMES[current] ?? current}）`
        }
    }
    // 主帅技：边锋位拿不到（激将这类要求「令你的边锋……」的技能只能由主帅发动）
    const needCommander = def?.skills.find((s) => skillMatches(general.generalId, s.id, skillId))?.commanderOnly
        ?? (def?.grantedSkills ?? []).find((s) => skillMatches(general.generalId, s.id, skillId))?.commanderOnly
    if (needCommander && general.seatRole !== SeatRole.COMMANDER) {
        return '主帅技：需主帅位'
    }

    const base = skillBaseId(skillId)
    // 镇胆（闪赵云）：每轮结束时摸牌后本轮失效
    if (base === 'zhaoyun_shan_zhendan'
        && general.zhendanDisabledRound !== undefined
        && general.zhendanDisabledRound === (ctx.roundNumber ?? 0)) {
        return '本轮【镇胆】已失效'
    }
    for (const blocker of PHASE_SCOPED_BLOCKERS) {
        if (skillBaseId(blocker.skillId) !== base) continue
        if (blocker.blocked(general)) return blocker.reason
    }
    for (const blocker of TURN_SCOPED_BLOCKERS) {
        if (skillBaseId(blocker.skillId) !== base) continue
        const turn = blocker.turn(general)
        if (turn !== undefined && turn === (ctx.turnSerial ?? 0)) return blocker.reason
    }
    for (const blocker of USAGE_EXHAUSTED_BLOCKERS) {
        if (skillBaseId(blocker.skillId) !== base) continue
        const reason = blocker.reason(general, ctx)
        if (reason) return reason
    }
    if (ctx.state && isNonLockedSkill(general, skillId)
        && isSkillSuppressedByWansha(ctx.state, general)) {
        return '完杀：濒死结算期间非锁定技失效'
    }
    return undefined
}
