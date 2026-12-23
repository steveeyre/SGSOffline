/**
 * 技能实现：SP贾诩（完杀 / 帷幕）与后续武将。
 *
 * 依赖方向：本文件不 import index.ts，用到的底层能力都从 base / game-state / deck 取，
 * 由 index.ts 侧负责注册与注入，避免 index ↔ 技能文件成环。
 */
import { Card, CardCategory, CardSuit, GameState, GeneralInstance, ResponseType } from 'sgsoffline-shared'
import { addLog, getActiveGeneral, isSlashLikeCard } from '../game-state'
import { drawCards } from '../deck'
import { getGeneralById, getGeneralName } from '../generals'
import { skillPendingCtx } from '../pending-context'
import { registerSkillOption, registerSkillResponse } from '../skill-registry'
import { hasSkill, indexOfGeneral } from './base'
import { loseHp } from './damage'

/** 秘会按六个阶段拆分（准备 / 结束也可以被裁出去） */
type PlanPhase = 'prep' | 'judge' | 'draw' | 'action' | 'discard' | 'end'

const PLAN_PHASES: PlanPhase[] = ['prep', 'judge', 'draw', 'action', 'discard', 'end']

const PLAN_PHASE_NAMES: Record<PlanPhase, string> = {
    prep: '准备', judge: '判定', draw: '摸牌', action: '出牌', discard: '弃牌', end: '结束',
}

/**
 * 六个阶段里自己拿三个、搭档拿另外三个，共 C(6,3)=20 种分法。
 * 排序把「自己摸牌 / 出牌 / 弃牌，对方准备 / 判定 / 结束」放在最前，AI 默认取第一项。
 */
const MIHUI_SPLITS: { self: PlanPhase[]; other: PlanPhase[] }[] = (() => {
    const combos: PlanPhase[][] = []
    for (let a = 0; a < PLAN_PHASES.length; a += 1) {
        for (let b = a + 1; b < PLAN_PHASES.length; b += 1) {
            for (let c = b + 1; c < PLAN_PHASES.length; c += 1) {
                combos.push([PLAN_PHASES[a], PLAN_PHASES[b], PLAN_PHASES[c]])
            }
        }
    }
    const weight = (phases: PlanPhase[]) =>
        (phases.includes('action') ? 3 : 0) + (phases.includes('draw') ? 2 : 0)
        + (phases.includes('discard') ? 1 : 0)
    combos.sort((x, y) => weight(y) - weight(x))
    return combos.map((self) => ({
        self,
        other: PLAN_PHASES.filter(p => !self.includes(p)),
    }))
})()

const phaseNames = (phases: PlanPhase[]) => phases.map(p => PLAN_PHASE_NAMES[p]).join('/')

/**
 * 秘会：自己的额外回合结束，把剩余阶段交给搭档执行。
 * 结束阶段被裁掉的回合也要调用（finishTurn 的跳过分支里会补一次），否则搭档的额外回合会丢。
 */
export function maybeDiaochanSpMihuiHandoff(state: GameState, general: GeneralInstance): void {
    if (!general.alive || general.mihuiPartnerIdx === undefined) return
    const partnerIdx = general.mihuiPartnerIdx
    general.mihuiPartnerIdx = undefined
    const partner = state.generals[partnerIdx]
    const compl = [...(general.mihuiComplOrder ?? [])]
    general.mihuiComplOrder = undefined
    if (!partner?.alive || compl.length === 0) return
    partner.mihuiPlanPending = compl
    state.fangquanFor = partnerIdx
    state.fangquanLabel = '秘会'
    addLog(state, `【${getGeneralName(general)}】【秘会】令【${getGeneralName(partner)}】执行剩余阶段的额外回合（${phaseNames(compl)}）`)
}

/**
 * 秘会（SP貂蝉）：每轮结束时，可选择一名男性角色分摊额外回合。
 *
 * 引擎的回合是「准备 → 判定 → 摸牌 → 出牌 → 弃牌 → 结束」的链式流程，六个阶段都能被裁出来：
 * 貂蝉拿三个、对方拿剩下的三个（分法由她选），两段额外回合都按剩余的阶段依次执行。
 * 阶段计划复用独断的 duduanPlan（带 sixPhases 标记），边界插桩在 turn-phase-flow /
 * turn-discard-phase / turn-finish；准备阶段在 turn-start-phase 的门禁处裁剪。
 */
export function maybeDiaochanSpMihuiEnd(state: GameState, general: GeneralInstance): boolean {
    if (!general.alive || !hasSkill(general, 'diaochan_sp_mihui')) return false
    // 她的额外回合结束：把剩余阶段交给搭档执行
    if (general.mihuiPartnerIdx !== undefined) {
        maybeDiaochanSpMihuiHandoff(state, general)
        return false
    }
    // 每轮限一次
    const round = state.roundSerial ?? 0
    if (general.mihuiRound === round) return false
    const selfIdx = indexOfGeneral(state, general)
    const males = state.generals
        .map((g, idx) => ({ g, idx }))
        .filter(({ g, idx }) => g.alive && idx !== selfIdx
            && getGeneralById(g.generalId)?.gender === 'male')
    if (males.length === 0) return false
    general.mihuiRound = round
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: selfIdx,
        context: {
            skillId: 'diaochan_sp_mihui', skillName: '秘会',
            description: '选择一名男性角色：你先执行含三个阶段的额外回合，然后其执行剩余阶段的额外回合',
            candidateIndices: males.map(({ idx }) => idx),
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【秘会】`)
    return true
}

/** 秘会：选定搭档后，再选六个阶段怎么分（自己三个 / 对方三个） */
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'diaochan_sp_mihui', (state, general, pending, data) => {
    if (data.action === 'decline') {
        // 「你可以」：不发动直接关闭选搭档询问
        state.pendingResponseQueue.shift()
        return
    }
    const partnerIdx = data.targetIndex as number | undefined
    const ctx = skillPendingCtx(pending, 'diaochan_sp_mihui')
    const candidates = ctx.candidateIndices ?? []
    if (partnerIdx === undefined || !candidates.includes(partnerIdx)) {
        return { error: '请选择一名男性角色' }
    }
    state.pendingResponseQueue.shift()
    const partner = state.generals[partnerIdx]
    if (!partner?.alive) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'diaochan_sp_mihui', skillName: '秘会',
            description: '选择六个阶段的分法：你先执行的三个阶段，其余三个阶段交给对方',
            options: MIHUI_SPLITS.map(({ self, other }) => ({
                action: `take:${self.join(',')}`,
                label: `你：${phaseNames(self)}｜其：${phaseNames(other)}`,
            })),
            diaochan_sp_mihui_partnerIndex: partnerIdx,
        },
    })
})

/** 秘会：建立两段阶段计划，并先给自己一个额外回合 */
registerSkillOption('diaochan_sp_mihui', (state, general, pending, action) => {
    const ctx = skillPendingCtx(pending, 'diaochan_sp_mihui')
    state.pendingResponseQueue.shift()
    const partnerIdx = ctx.diaochan_sp_mihui_partnerIndex
    const partner = partnerIdx === undefined ? undefined : state.generals[partnerIdx]
    if (!partner?.alive || !String(action ?? '').startsWith('take:')) return
    const taken = String(action).slice('take:'.length).split(',').filter(Boolean) as PlanPhase[]
    const valid = taken.length === 3 && new Set(taken).size === 3
        && taken.every(p => PLAN_PHASES.includes(p))
    if (!valid) return
    general.mihuiPlanPending = PLAN_PHASES.filter(p => taken.includes(p))
    general.mihuiComplOrder = PLAN_PHASES.filter(p => !taken.includes(p))
    general.mihuiPartnerIdx = partnerIdx
    state.fangquanFor = indexOfGeneral(state, general)
    state.fangquanLabel = '秘会'
    addLog(state, `【${getGeneralName(general)}】【秘会】选择【${getGeneralName(partner)}】：`
        + `你先执行${phaseNames(general.mihuiPlanPending)}，其执行${phaseNames(general.mihuiComplOrder)}`)
})

// ────────────────────────────────────────────────────────────
// 死志（SP貂蝉）
// 准备阶段或当你受到伤害后，你可摸两张牌并拼点：除非赢的拼点牌为红色，
// 否则须重复此流程；然后此回合结束阶段，你失去没赢次数点体力。
// 选目标与拼点结果分支在 ./diaochan-sp-sizhi（那里要 pindian，属晚初始化模块）。
// ────────────────────────────────────────────────────────────

/** 有手牌、可作拼点对手的其他角色 */
export function sizhiPindianFoes(state: GameState, general: GeneralInstance): number[] {
    const selfIdx = indexOfGeneral(state, general)
    return state.generals
        .map((g, idx) => ({ g, idx }))
        .filter(({ g, idx }) => g.alive && idx !== selfIdx && g.hand.length > 0)
        .map(({ idx }) => idx)
}

/**
 * 死志：准备阶段 / 受伤后询问是否发动。
 * 没有可拼点的对手（其他角色全部空手牌）、且自己也摸不到牌时不询问。
 */
export function maybeDiaochanSpSizhi(
    state: GameState,
    general: GeneralInstance,
    source: 'prepare' | 'damage',
): boolean {
    if (!general.alive || !hasSkill(general, 'diaochan_sp_sizhi')) return false
    if (sizhiPindianFoes(state, general).length === 0) return false
    if (state.deck.length === 0 && general.hand.length === 0) return false
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'diaochan_sp_sizhi',
            skillName: '死志',
            description: source === 'damage'
                ? '摸两张牌并拼点（没赢或赢得不是红牌须重复）：本回合结束阶段失去没赢次数点体力'
                : '准备阶段摸两张牌并拼点（没赢或赢得不是红牌须重复）：失去没赢次数点体力',
            options: [
                { action: 'confirm', label: '摸两张牌并拼点' },
                { action: 'decline', label: '不发动' },
            ],
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【死志】`)
    return true
}

/** 死志：摸两张牌，然后选一名有手牌的角色拼点（重复流程时也从这里进入） */
export function sizhiDrawAndAsk(state: GameState, general: GeneralInstance): void {
    if (!general.alive) return
    const drawn = drawCards(state, 2)
    general.hand.push(...drawn)
    if (drawn.length > 0) addLog(state, `【${getGeneralName(general)}】【死志】摸${drawn.length}张牌`)
    if (general.hand.length === 0) {
        addLog(state, '【死志】没有手牌可拼点，本次流程结束')
        return
    }
    const foes = sizhiPindianFoes(state, general)
    if (foes.length === 0) {
        addLog(state, '【死志】没有可拼点的其他角色，本次流程结束')
        return
    }
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'diaochan_sp_sizhi_target',
            skillName: '死志',
            description: '选择一名有手牌的其他角色拼点（赢且拼点牌为红色则流程结束）',
            candidateIndices: foes,
        },
    })
}

/**
 * 死志：本回合结束阶段失去「没赢次数」点体力。
 * 受伤触发可能发生在别人的回合，「此回合」以记录下来的回合序号为准；
 * 次数在结束阶段结算后清空，跨回合残留不会叠加。
 */
export function maybeDiaochanSpSizhiEnd(state: GameState, general: GeneralInstance): void {
    const fails = general.sizhiFailCount ?? 0
    const turn = general.sizhiTurn
    general.sizhiFailCount = 0
    general.sizhiTurn = undefined
    if (!general.alive || fails <= 0) return
    if (turn !== state.turnSerial) return
    loseHp(state, general, fails)
    addLog(state, `【${getGeneralName(general)}】【死志】本回合拼点没赢${fails}次，失去${fails}点体力`)
}

// ────────────────────────────────────────────────────────────
// 完杀（SP贾诩）
// 锁定技，你的回合内，除濒死角色外，所有其他角色的红色基本牌均视为【杀】，
// 且使用时你摸两张牌。
// ────────────────────────────────────────────────────────────

/** 当前回合角色是存活的 SP贾诩时返回其本人 */
export function wanshaSpOwner(state: GameState): GeneralInstance | undefined {
    const owner = getActiveGeneral(state)
    if (!owner || !owner.alive || !hasSkill(owner, 'jiaxu_sp_wansha')) return undefined
    return owner
}

/** 完杀是否作用于该角色：贾诩本人与濒死角色（hp<=0）除外 */
export function wanshaSpApplies(state: GameState, general: GeneralInstance): boolean {
    const owner = wanshaSpOwner(state)
    if (!owner || owner === general) return false
    if (!general.alive || general.hp <= 0) return false
    return true
}

/**
 * 完杀：这张牌现在只能当【杀】用。
 * 红色基本牌里本来就属于杀系（杀 / 火杀 / 雷杀）的牌不受影响，真正被改写的只有
 * 【闪】【桃】【酒】。
 */
export function wanshaSpConvertsCard(state: GameState, general: GeneralInstance, card: Card): boolean {
    if (!wanshaSpApplies(state, general)) return false
    if (card.category !== CardCategory.BASIC) return false
    if (card.suit !== CardSuit.HEART && card.suit !== CardSuit.DIAMOND) return false
    return !isSlashLikeCard(card)
}

/** 完杀：该角色能否把这张红色基本牌当【杀】使用/打出 */
export function wanshaSpAllowsSlash(state: GameState, general: GeneralInstance, card: Card): boolean {
    return wanshaSpConvertsCard(state, general, card)
}

/**
 * 完杀②：其他角色使用红色基本牌时，SP贾诩摸两张牌。
 * 同一张牌只结算一次（同一张牌可能先后经过使用/响应两条记录路径）。
 */
const wanshaSpCounted = new Set<string>()

export function noteWanshaSpCardUsed(state: GameState, user: GeneralInstance, card: Card): void {
    const owner = wanshaSpOwner(state)
    if (!owner || owner === user || !owner.alive) return
    if (card.category !== CardCategory.BASIC) return
    if (card.suit !== CardSuit.HEART && card.suit !== CardSuit.DIAMOND) return
    const key = `${state.turnSerial ?? 0}:${card.id}`
    if (wanshaSpCounted.has(key)) return
    if (wanshaSpCounted.size > 500) wanshaSpCounted.clear()
    wanshaSpCounted.add(key)
    const drawn = drawCards(state, 2)
    owner.hand.push(...drawn)
    addLog(state, `【${getGeneralName(owner)}】发动【完杀】，${getGeneralName(user)}使用红色基本牌，摸两张牌`)
}
