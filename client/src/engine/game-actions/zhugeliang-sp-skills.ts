import { enterDiscardPile } from './card-loss-hooks'
/**
 * 技能实现：SP诸葛亮 / 谋周瑜 / 界左慈 / SP甘宁 / 星丁奉 / 星诸葛瑾 / 势赵云。
 *
 * 口径说明（与 generals.ts 的技能文本一一对应，差异处单独标注）：
 *
 * 并驱（SP诸葛亮）：准备阶段与一名其他角色各声明一种普通锦囊牌，然后双方依次把
 *   半数手牌（向上取整）当对方声明的牌使用。出哪「半数」由使用者在 `beginBingquCostPick` 窗口里自己挑；
 *   需要目标的锦囊由使用者选目标。
 *
 * 燔心（SP诸葛亮）：游戏开始时（以及被指定的角色死亡后）令一名其他角色获得
 *   【狂暴】【无谋】；该角色回合开始时，可移去其至多 5 枚「暴怒」并摸等量牌。
 *   「狂暴」「无谋」按神吕布的两个技能实现，暴怒标记记在被指定的角色身上。
 *
 * 醉锋（谋周瑜）：出牌阶段限 X 次（X 为体力上限）。弃置一张「该花色在手牌中仅一张」
 *   的牌，观看一名角色手牌并展示其中一张；花色相同则造成 1 点火焰伤害，其可将此牌
 *   当【酒】使用（弃置该牌并获得「酒」效果）。
 *
 * 顾曲（谋周瑜）：锁定技，谋周瑜的回合内，被醉锋展示过的手牌称为「阙」；
 *   手牌中有「阙」的其他角色只能使用「阙」；有「阙」被使用后谋周瑜摸两张牌。
 *
 * 役魂（界左慈）：游戏开始时选一种花色；于游戏开始时、受到伤害后、准备阶段
 *   从牌堆获得一张该花色的牌；使用或打出该花色的牌时摸一张。
 *
 * 新生（界左慈）：获得「役魂」花色的牌后，从 3 名随机未登场武将各取 1 个技能三选一，
 *   本回合首次发动回复 1 点体力。授予到的技能「仅能发动一次」：由 skill-use 在首次
 *   成功发动后失去（与【评鉴】授予的技能同一口径；锁定/被动触发不在「发动」路径上）。
 *
 * 奇袭（SP甘宁）：每回合基础 1 次，把一张牌（手牌或装备区）当【过河拆桥】使用；首次发动后，
 *   本次结算期间每有一张黑色牌置入弃牌堆，本回合可发动次数 +1。
 *
 * 奋威（SP甘宁）：结束阶段，可使用 X 张本回合置入弃牌堆的【杀】（X 为奇袭可发动次数）。
 *
 * 荡尘（星丁奉）：出牌阶段开始时，令一名其他角色交给你任意张牌，然后你可弃置等量张牌；
 *   本阶段内你对其使用【杀】或普通锦囊牌后，可判定，点数为 X 的倍数则对其额外结算一次。
 *
 * 翦羽（星丁奉）：锁定技，其他角色于你的回合内失去装备区里的牌后，你摸一张牌。
 *   实现放在 base.ts 的 clearEquipSlot（避免 base ↔ 技能模块成环）。
 *
 * 尊谏（星诸葛瑾）：出牌阶段每种花色限一次，弃置该花色的所有手牌，令一名角色摸
 *   X 张（X=4-剩余手牌的花色数）；若其手牌数为全场唯一最多，本回合此技能失效，
 *   且其可交给你至多两张手牌。
 *
 * 弘雅（星诸葛瑾）：每回合限一次，成为其他角色使用牌的目标时，重铸一张点数更大的手牌，
 *   令此牌对你无效；若该牌点数大于你其余手牌，本次重铸额外摸 X 张（X=4-花色数）。
 *   结算时机在目标解析之后、逐目标结算之前：与【犷骜】同一套「挂起—恢复」做法，
 *   由玩家确认是否发动并挑一张重铸，问完后带 __hongyaResume 重新执行这次用牌。
 *
 * 武翊（势赵云）：从手牌使用/打出过的基本牌牌名数达到 1/2/3/4 时依次获得
 *   【龙胆】/基本牌无次数限制/【龙魂】/手牌数始终为 4（按手牌上限恒为 4 实现）。
 *
 * 振翼（势赵云）：出牌阶段限一次，弃置一张牌，从牌堆或弃牌堆获取一张与本局
 *   已从手牌使用/打出过的牌牌名不同的基本牌或普通锦囊牌（由玩家在候选里选一张）。
 */
import {
    BasicCardName, Card, CardCategory, CardSuit, GameState, GeneralInstance,
    ResponseType, TrickCardName, TrickType,
} from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { cardFullName, isBlackCard, isSlashCard } from '../card-utils'
import { registerHandCardGate } from './legal-gates'
import { getGeneralById, getGeneralName, getMatchGeneralPool, getSkillDefById } from '../generals'
import { skillPendingCtx } from '../pending-context'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { drawCards } from '../deck'
import { clearCentralMark, currentPhaseKey, detachCardFromHandOrEquip, discardCardsOf, findCardInHandOrEquip, getCentralCards, getDiscardPileCards, hasSkill, indexOfGeneral, markCentralCard, markWineUsed } from './base'
import { registerDeathAfterDiscardHook } from './dying-hooks'
import { resolveSkillX } from './skill-x'

// ─────────────────────────────────────────────────────────────
// 依赖注入（避免与 damage / card-play / respond 的分片成环）
// ─────────────────────────────────────────────────────────────

interface ZhugeliangSpDeps {
    dealDamage: (
        state: GameState,
        attacker: GeneralInstance | null,
        target: GeneralInstance,
        amount: number,
        cardId?: string,
        opts?: { nature?: 'normal' | 'fire' | 'thunder'; fromSlash?: boolean },
    ) => void
    executeVirtualTrick: (
        state: GameState,
        user: GeneralInstance,
        trick: TrickCardName,
        suit: CardSuit,
        value: number,
        targetIndices: number[],
        isVirtual: boolean,
    ) => void
    useVirtualSlash: (
        state: GameState,
        source: GeneralInstance,
        targetIndex: number,
        opts?: { noRange?: boolean; ignoreArmor?: boolean; noLimit?: boolean; label?: string },
    ) => unknown
    /** 继续推进准备阶段（并驱放弃 / 结算完成） */
    continueFromPrepPhase: (state: GameState) => void
    /** 继续推进回合（奋威结算完成） */
    advanceTurnGuarded: (state: GameState) => void
    /** 弘雅询问结束后重新执行这次用牌（带 __hongyaResume 标记） */
    resumeCardUse: (state: GameState, playerId: string, data: unknown) => unknown
}

let deps: ZhugeliangSpDeps = {
    dealDamage: () => undefined,
    executeVirtualTrick: () => undefined,
    useVirtualSlash: () => undefined,
    continueFromPrepPhase: () => undefined,
    advanceTurnGuarded: () => undefined,
    resumeCardUse: () => undefined,
}

export function initZhugeliangSpSkills(d: ZhugeliangSpDeps): void {
    deps = d
}

// ─────────────────────────────────────────────────────────────
// 公共小工具
// ─────────────────────────────────────────────────────────────

/** 从牌堆顶往下找第一张指定花色的牌；没有则到弃牌堆里找。找不到返回 undefined */
function takeCardOfSuit(state: GameState, suit: CardSuit): Card | undefined {
    let idx = state.deck.findIndex(c => c.suit === suit)
    if (idx >= 0) return state.deck.splice(idx, 1)[0]
    const discardPile = getDiscardPileCards(state)
    const picked = discardPile.find(c => c.suit === suit)
    if (!picked) return undefined
    const at = state.discard.findIndex(c => c.id === picked.id)
    if (at < 0) return undefined
    state.discard.splice(at, 1)
    clearCentralMark(picked)
    return picked
}


/** 手牌中出现的花色数 */
function handSuitCount(general: GeneralInstance): number {
    return new Set(general.hand.map(c => c.suit)).size
}

function others(state: GameState, self: GeneralInstance): number[] {
    const selfIdx = indexOfGeneral(state, self)
    return state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== selfIdx)
        .map(({ i }) => i)
}

/** 视为使用锦囊时是否需要选目标（与奇策面板口径一致） */
const AOE_TRICKS: readonly TrickCardName[] = [
    TrickCardName.BARBARIANS, TrickCardName.ARROWS,
    TrickCardName.PEACH_GARDEN, TrickCardName.HARVEST,
    TrickCardName.IRON_CHAIN,
]

function trickNeedsTarget(trick: TrickCardName): boolean {
    if (trick === TrickCardName.DRAW_TWO) return false
    return !AOE_TRICKS.includes(trick)
}

// ═════════════════════════════════════════════════════════════
// SP诸葛亮 · 并驱
// ═════════════════════════════════════════════════════════════

const BINGQU = 'zhugeliang_sp_bingqu'

/** 并驱：准备阶段询问（返回 true 表示已压入询问、准备阶段要等待） */
export function maybeBingquPrep(state: GameState, general: GeneralInstance): boolean {
    if (!general.alive || !hasSkill(general, BINGQU)) return false
    if (general.hand.length === 0) return false
    if (others(state, general).length === 0) return false
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: BINGQU,
            skillName: '并驱',
            description: '与一名其他角色各声明一种普通锦囊牌，然后将半数手牌当对方声明的牌使用？',
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【并驱】`)
    return true
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, BINGQU, ((state, general, _pending, data) => {
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') === 'decline') {
        addLog(state, `【${getGeneralName(general)}】放弃发动【并驱】`)
        deps.continueFromPrepPhase(state)
        return
    }
    const cands = others(state, general)
    if (cands.length === 0) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'zhugeliang_sp_bingqu_target',
            skillName: '并驱',
            description: '选择并驱的另一方',
            candidateIndices: cands,
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'zhugeliang_sp_bingqu_target', ((state, general, _pending, data) => {
    const idx = data.targetIndex as number | undefined
    if (idx === undefined) return { error: '请选择一名其他角色' }
    const partner = state.generals[idx]
    if (!partner?.alive || partner === general) return { error: '请选择一名其他角色' }
    state.pendingResponseQueue.shift()
    general.bingquTargetIndex = idx
    addLog(state, `【${getGeneralName(general)}】【并驱】与【${getGeneralName(partner)}】各声明一种普通锦囊牌`)
    // 先由发起者声明
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_QICE_PICK,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'zhugeliang_sp_bingqu_declare',
            skillName: '并驱',
            description: '声明一种普通锦囊牌',
            zhugeliang_sp_bingqu_ownerIndex: indexOfGeneral(state, general),
        },
    })
}) as ResponseHandler)

/** 声明面板（复用奇策的锦囊选择 UI；这里只记录牌名，不结算） */
registerSkillResponse(ResponseType.SKILL_QICE_PICK, 'zhugeliang_sp_bingqu_declare', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, BINGQU)
    const trick = String(data.action ?? '') as TrickCardName
    const allowed: TrickCardName[] = [
        TrickCardName.DISMANTLE, TrickCardName.STEAL, TrickCardName.DUEL,
        TrickCardName.BARBARIANS, TrickCardName.ARROWS, TrickCardName.PEACH_GARDEN,
        TrickCardName.HARVEST, TrickCardName.BORROW_SWORD, TrickCardName.FIRE_ATTACK,
        TrickCardName.IRON_CHAIN, TrickCardName.DRAW_TWO,
    ]
    if (!allowed.includes(trick)) return { error: '请选择要声明的普通锦囊牌' }
    state.pendingResponseQueue.shift()
    // 发起人一律从 ctx 取：声明面板会分别发给发起者和对方
    const owner = state.generals[ctx.zhugeliang_sp_bingqu_ownerIndex ?? -1]
    if (!owner?.alive) return
    const partnerIdx = owner.bingquTargetIndex ?? -1
    const partner = state.generals[partnerIdx]
    if (!partner?.alive) return
    addLog(state, `【${getGeneralName(general)}】【并驱】声明${cardNameOfTrick(trick)}`)
    if (general === owner) {
        owner.bingquSelfTrick = trick
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_QICE_PICK,
            targetGeneralIndex: partnerIdx,
            context: {
                skillId: 'zhugeliang_sp_bingqu_declare',
                skillName: '并驱',
                description: '声明一种普通锦囊牌（对方将以此为牌使用半数手牌）',
                zhugeliang_sp_bingqu_ownerIndex: indexOfGeneral(state, owner),
            },
        })
        return
    }
    // 对方声明完成：记在发起者身上，然后开始依次使用
    owner.bingquOtherTrick = trick
    beginBingquUse(state, owner, 'self')
}) as ResponseHandler)

function cardNameOfTrick(trick: TrickCardName): string {
    const names: Partial<Record<TrickCardName, string>> = {
        [TrickCardName.DRAW_TWO]: '【无中生有】',
        [TrickCardName.DISMANTLE]: '【过河拆桥】',
        [TrickCardName.STEAL]: '【顺手牵羊】',
        [TrickCardName.DUEL]: '【决斗】',
        [TrickCardName.BARBARIANS]: '【南蛮入侵】',
        [TrickCardName.ARROWS]: '【万箭齐发】',
        [TrickCardName.PEACH_GARDEN]: '【桃园结义】',
        [TrickCardName.HARVEST]: '【五谷丰登】',
        [TrickCardName.BORROW_SWORD]: '【借刀杀人】',
        [TrickCardName.FIRE_ATTACK]: '【火攻】',
        [TrickCardName.IRON_CHAIN]: '【铁索连环】',
    }
    return names[trick] ?? trick
}

/** 依次使用：self 用对方声明的牌，other 用发起者声明的牌 */
function beginBingquUse(state: GameState, owner: GeneralInstance, stage: 'self' | 'other'): void {
    const user = stage === 'self' ? owner : state.generals[owner.bingquTargetIndex ?? -1]
    const trick = (stage === 'self' ? owner.bingquOtherTrick : owner.bingquSelfTrick) as TrickCardName | undefined
    if (!user?.alive || !trick) {
        finishBingqu(state, owner)
        return
    }
    if (user.hand.length === 0) {
        addLog(state, `【${getGeneralName(user)}】【并驱】没有手牌可作为“半数手牌”`)
        advanceBingquStage(state, owner, stage)
        return
    }
    const costCount = Math.ceil(user.hand.length / 2)
    // 需要目标的锦囊：由使用者选目标
    if (trickNeedsTarget(trick)) {
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_CHOOSE_TARGET,
            targetGeneralIndex: indexOfGeneral(state, user),
            context: {
                skillId: 'zhugeliang_sp_bingqu_use',
                skillName: '并驱',
                description: `将${costCount}张手牌当${cardNameOfTrick(trick)}使用，选择目标`,
                candidateIndices: others(state, user),
                zhugeliang_sp_bingqu_stage: stage,
                zhugeliang_sp_bingqu_trick: trick,
                zhugeliang_sp_bingqu_ownerIndex: indexOfGeneral(state, owner),
            },
        })
        return
    }
    beginBingquCostPick(state, owner, stage, trick, [])
}

/** 并驱：用哪「半数」手牌由使用者自己挑（不是引擎按价值代选） */
function beginBingquCostPick(
    state: GameState,
    owner: GeneralInstance,
    stage: 'self' | 'other',
    trick: TrickCardName,
    targetIndices: number[],
): void {
    const user = stage === 'self' ? owner : state.generals[owner.bingquTargetIndex ?? -1]
    if (!user?.alive) {
        finishBingqu(state, owner)
        return
    }
    if (user.hand.length === 0) {
        addLog(state, `【${getGeneralName(user)}】【并驱】没有手牌可作为“半数手牌”`)
        advanceBingquStage(state, owner, stage)
        return
    }
    const costCount = Math.ceil(user.hand.length / 2)
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: indexOfGeneral(state, user),
        context: {
            skillId: 'zhugeliang_sp_bingqu_pick',
            skillName: '并驱',
            description: `选择${costCount}张手牌当${cardNameOfTrick(trick)}使用`,
            count: costCount,
            minCount: costCount,
            mandatory: true,
            exactCount: true,
            mode: 'discard',
            candidateCardIds: user.hand.map(c => c.id),
            zhugeliang_sp_bingqu_stage: stage,
            zhugeliang_sp_bingqu_trick: trick,
            zhugeliang_sp_bingqu_ownerIndex: indexOfGeneral(state, owner),
            zhugeliang_sp_bingqu_targetIndices: targetIndices,
        },
    })
}

registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'zhugeliang_sp_bingqu_pick', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, BINGQU)
    const owner = state.generals[ctx.zhugeliang_sp_bingqu_ownerIndex ?? -1]
    const trick = ctx.zhugeliang_sp_bingqu_trick
    const stage = ctx.zhugeliang_sp_bingqu_stage ?? 'self'
    const targetIndices = ctx.zhugeliang_sp_bingqu_targetIndices ?? []
    const costCount = Math.ceil(general.hand.length / 2)
    const ids = [...new Set((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : []))]
    if (!owner?.alive || !trick) {
        state.pendingResponseQueue.shift()
        return
    }
    if (ids.length !== costCount) return { error: `请选择${costCount}张手牌` }
    if (!ids.every(id => general.hand.some(c => c.id === id))) return { error: '只能选择自己的手牌' }
    state.pendingResponseQueue.shift()
    const cost: Card[] = []
    for (const id of ids) {
        const i = general.hand.findIndex(h => h.id === id)
        if (i >= 0) cost.push(general.hand.splice(i, 1)[0])
    }
    discardCardsOf(state, general, cost)
    addLog(state, `【${getGeneralName(general)}】【并驱】将${cost.length}张手牌当${cardNameOfTrick(trick)}使用`)
    deps.executeVirtualTrick(state, general, trick, CardSuit.SPADE, 1, targetIndices, true)
    advanceBingquStage(state, owner, stage)
}) as ResponseHandler)

/** self 用完轮到 other，other 用完收尾 */
function advanceBingquStage(state: GameState, owner: GeneralInstance, stage: 'self' | 'other'): void {
    if (stage === 'self') beginBingquUse(state, owner, 'other')
    else finishBingqu(state, owner)
}

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'zhugeliang_sp_bingqu_use', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, BINGQU)
    const idx = data.targetIndex as number | undefined
    if (idx === undefined) return { error: '请选择目标' }
    const target = state.generals[idx]
    if (!target?.alive || target === general) return { error: '请选择一名其他角色' }
    state.pendingResponseQueue.shift()
    const owner = state.generals[ctx.zhugeliang_sp_bingqu_ownerIndex ?? -1]
    const trick = ctx.zhugeliang_sp_bingqu_trick
    if (!owner || !trick) return
    beginBingquCostPick(state, owner, ctx.zhugeliang_sp_bingqu_stage ?? 'self',
        trick, [idx])
}) as ResponseHandler)

function finishBingqu(state: GameState, owner: GeneralInstance): void {
    owner.bingquSelfTrick = undefined
    owner.bingquOtherTrick = undefined
    owner.bingquTargetIndex = undefined
    deps.continueFromPrepPhase(state)
}

// ═════════════════════════════════════════════════════════════
// SP诸葛亮 · 燔心
// ═════════════════════════════════════════════════════════════

const FANXIN = 'zhugeliang_sp_fanxin'
export const FANXIN_SKILLS = ['shenlvbu_kuangbao', 'shenlvbu_wumou'] as const

/** 游戏开始时：询问是否令一名其他角色获得「狂暴」「无谋」 */
export function maybeFanxinGameStart(state: GameState): boolean {
    let queued = false
    for (const owner of state.generals) {
        if (!owner.alive || !hasSkill(owner, FANXIN)) continue
        if (owner.fanxinTargetIndex !== undefined) continue
        const cands = others(state, owner).filter(i => !isFanxinTarget(state, i))
        if (cands.length === 0) continue
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: indexOfGeneral(state, owner),
            context: {
                skillId: FANXIN,
                skillName: '燔心',
                description: '令一名其他角色获得【狂暴】【无谋】？',
                zhugeliang_sp_fanxin_candidates: cands,
            },
        })
        addLog(state, `【${getGeneralName(owner)}】可发动【燔心】`)
        queued = true
    }
    return queued
}

/** 该角色是否已经被燔心指定过（同一名角色不重复指定） */
function isFanxinTarget(state: GameState, idx: number): boolean {
    return state.generals.some(g => g.alive && g.fanxinTargetIndex === idx)
        || (state.generals[idx]?.fanxinBaoNu ?? -1) >= 0
}

/** 被指定角色死亡后：可改指另一名其他角色 */
export function maybeFanxinTargetDied(state: GameState, dead: GeneralInstance): void {
    for (const owner of state.generals) {
        if (!owner.alive || !hasSkill(owner, FANXIN)) continue
        if (owner.fanxinTargetIndex !== indexOfGeneral(state, dead)) continue
        owner.fanxinTargetIndex = undefined
        dead.fanxinBaoNu = undefined
        const cands = others(state, owner).filter(i => !isFanxinTarget(state, i))
        if (cands.length === 0) continue
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: indexOfGeneral(state, owner),
            context: {
                skillId: FANXIN,
                skillName: '燔心',
                description: `【${getGeneralName(dead)}】死亡，令另一名角色获得【狂暴】【无谋】？`,
                zhugeliang_sp_fanxin_candidates: cands,
            },
        })
        addLog(state, `【${getGeneralName(owner)}】的【燔心】对象死亡，可改指其他角色`)
    }
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, FANXIN, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, FANXIN)
    const cands = ctx.zhugeliang_sp_fanxin_candidates ?? others(state, general)
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') === 'decline' || cands.length === 0) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'zhugeliang_sp_fanxin_target',
            skillName: '燔心',
            description: '选择获得【狂暴】【无谋】的角色',
            candidateIndices: cands,
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'zhugeliang_sp_fanxin_target', ((state, general, _pending, data) => {
    const idx = data.targetIndex as number | undefined
    if (idx === undefined) return { error: '请选择一名其他角色' }
    const target = state.generals[idx]
    if (!target?.alive || target === general) return { error: '请选择一名其他角色' }
    state.pendingResponseQueue.shift()
    general.fanxinTargetIndex = idx
    target.acquiredSkills = [...(target.acquiredSkills ?? []), ...FANXIN_SKILLS]
        .filter((id, i, arr) => arr.indexOf(id) === i)
    target.fanxinBaoNu = (target.fanxinBaoNu ?? 0) + 2
    addLog(state, `【${getGeneralName(general)}】【燔心】令【${getGeneralName(target)}】获得【狂暴】【无谋】并获得2枚“暴怒”`)
    // 燔心的移去与摸牌发生在该角色的回合开始时
}) as ResponseHandler)

/** 被指定角色的回合开始时：可移去其至多 5 枚「暴怒」并摸等量牌 */
export function maybeFanxinTurnStart(state: GameState, active: GeneralInstance): boolean {
    const activeIdx = indexOfGeneral(state, active)
    for (const owner of state.generals) {
        if (!owner.alive || !hasSkill(owner, FANXIN)) continue
        if (owner.fanxinTargetIndex !== activeIdx) continue
        const marks = active.fanxinBaoNu ?? 0
        if (marks <= 0) continue
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: indexOfGeneral(state, owner),
            context: {
                skillId: 'zhugeliang_sp_fanxin_take',
                skillName: '燔心',
                description: `移去【${getGeneralName(active)}】至多${Math.min(5, marks)}枚“暴怒”，摸等量的牌？`,
                zhugeliang_sp_fanxin_victimIndex: activeIdx,
            },
        })
        addLog(state, `【${getGeneralName(owner)}】可发动【燔心】移去“暴怒”`)
        return true
    }
    return false
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhugeliang_sp_fanxin_take', ((state, general, pending, _data) => {
    const ctx = skillPendingCtx(pending, FANXIN)
    state.pendingResponseQueue.shift()
    const victim = state.generals[ctx.zhugeliang_sp_fanxin_victimIndex ?? -1]
    if (!victim?.alive) return
    const marks = victim.fanxinBaoNu ?? 0
    const take = Math.min(5, marks)
    if (take <= 0) return
    victim.fanxinBaoNu = marks - take
    const drawn = drawCards(state, take)
    general.hand.push(...drawn)
    addLog(state, `【${getGeneralName(general)}】【燔心】移去【${getGeneralName(victim)}】${take}枚“暴怒”，摸${drawn.length}张牌`)
}) as ResponseHandler)

// ═════════════════════════════════════════════════════════════
// 谋周瑜 · 醉锋 / 顾曲
// ═════════════════════════════════════════════════════════════

const ZUIFENG = 'zhouyu_mou_zuifeng'

/** 醉锋：出牌阶段限 X 次（X=体力上限） */
registerSkillHandler(ZUIFENG, (state, general, data) => {
    if (!hasSkill(general, ZUIFENG)) return { error: '你没有此技能' }
    if (general.skillsUsedThisTurn.includes('__zuifeng_blocked__')) return { error: '本回合【醉锋】已失效' }
    const used = general.zuifengUsesPhase ?? 0
    if (used >= resolveSkillX(state, general, ZUIFENG, 'x', general.maxHp)) return { error: '本阶段【醉锋】已用满次数' }
    const cardId = (data.cardIds ?? [])[0]
    const card = cardId ? general.hand.find(c => c.id === cardId) : undefined
    if (!card) return { error: '请选择一张手牌' }
    // 「该花色在手牌中仅一张」
    if (general.hand.filter(c => c.suit === card.suit).length !== 1) {
        return { error: '【醉锋】须弃置一张该花色在手牌中仅有一张的牌' }
    }
    const idx = data.targetIndices?.[0]
    const target = idx === undefined ? undefined : state.generals[idx]
    if (!target?.alive || target === general) return { error: '请选择一名其他角色' }
    if (target.hand.length === 0) return { error: '目标没有手牌' }
    const suit = card.suit
    const i = general.hand.findIndex(c => c.id === card.id)
    general.hand.splice(i, 1)
    discardCardsOf(state, general, [card])
    general.zuifengUsesPhase = used + 1
    addLog(state, `【${getGeneralName(general)}】【醉锋】弃置${cardFullName(card)}，观看【${getGeneralName(target)}】的手牌`)
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'zhouyu_mou_zuifeng_pick',
            skillName: '醉锋',
            description: '展示其一张手牌',
            candidateCardIds: target.hand.map(c => c.id),
            zhouyu_mou_zuifeng_suit: suit,
            zhouyu_mou_zuifeng_targetIndex: idx,
            watchHandCards: target.hand.map(c => ({ ...c })),
            watchHandOwnerIndex: idx,
        },
    })
})

registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'zhouyu_mou_zuifeng_pick', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, ZUIFENG)
    const targetIdx = ctx.zhouyu_mou_zuifeng_targetIndex ?? -1
    const target = state.generals[targetIdx]
    if (!target?.alive || target.hand.length === 0) {
        state.pendingResponseQueue.shift()
        return
    }
    const cardId = (data.cardIds ?? [])[0] ?? data.cardId
    const picked = cardId ? target.hand.find(c => c.id === cardId) : undefined
    // 先校验再出队：无效选择必须留着这条询问，否则调用方拿到错误后连“再选一次”都做不了
    if (!picked) return { error: '请展示其一张手牌' }
    state.pendingResponseQueue.shift()
    addLog(state, `【${getGeneralName(general)}】【醉锋】展示【${getGeneralName(target)}】的${cardFullName(picked)}`)
    // 顾曲：被展示过的手牌称为“阙”
    if (hasSkill(general, 'zhouyu_mou_guqu')) {
        general.quCardIds = [...(general.quCardIds ?? []).filter(id => id !== picked.id), picked.id]
        general.quOwnerIndex = indexOfGeneral(state, general)
        addLog(state, `【${getGeneralName(general)}】【顾曲】此牌称为“阙”`)
    }
    if (picked.suit === ctx.zhouyu_mou_zuifeng_suit) {
        deps.dealDamage(state, general, target, 1, undefined, { nature: 'fire' })
        addLog(state, `【${getGeneralName(general)}】【醉锋】花色相同，对【${getGeneralName(target)}】造成1点火焰伤害`)
    }
    // 目标可将此牌当【酒】使用
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: targetIdx,
        context: {
            skillId: 'zhouyu_mou_zuifeng_wine',
            skillName: '醉锋',
            description: `将${cardFullName(picked)}当【酒】使用？`,
            zhouyu_mou_zuifeng_wineCardId: picked.id,
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhouyu_mou_zuifeng_wine', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, ZUIFENG)
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') !== 'confirm') return
    const cardId = ctx.zhouyu_mou_zuifeng_wineCardId
    const card = cardId ? general.hand.find(c => c.id === cardId) : undefined
    if (!card) return
    general.hand.splice(general.hand.indexOf(card), 1)
    discardCardsOf(state, general, [card])
    markWineUsed(state, general)
    addLog(state, `【${getGeneralName(general)}】【醉锋】将${cardFullName(card)}当【酒】使用`)
}) as ResponseHandler)

/**
 * 顾曲：手牌中有“阙”的其他角色只能使用“阙”。
 * 返回拦截原因；undefined 表示可以使用。base / card-use / legal-actions 共用这一份判据。
 */
export function quHandCardBlocked(
    state: GameState,
    general: GeneralInstance,
    card: Card,
): string | undefined {
    if (!general.alive || !general.hand.some(c => c.id === card.id)) return undefined
    const owner = state.generals[state.activeGeneralIndex]
    if (!owner?.alive || owner === general || !hasSkill(owner, 'zhouyu_mou_guqu')) return undefined
    const qu = owner.quCardIds ?? []
    if (qu.length === 0) return undefined
    if (!general.hand.some(c => qu.includes(c.id))) return undefined
    if (qu.includes(card.id)) return undefined
    return '【顾曲】：手牌中有“阙”，只能使用“阙”'
}

registerHandCardGate('guqu', quHandCardBlocked)

/** 顾曲：有“阙”被使用后，谋周瑜摸两张牌 */
export function noteGuquUsed(state: GameState, card: Card): void {
    for (const owner of state.generals) {
        if (!owner.alive || !hasSkill(owner, 'zhouyu_mou_guqu')) continue
        const qu = owner.quCardIds ?? []
        if (!qu.includes(card.id)) continue
        owner.quCardIds = qu.filter(id => id !== card.id)
        const drawn = drawCards(state, 2)
        owner.hand.push(...drawn)
        addLog(state, `【${getGeneralName(owner)}】【顾曲】有“阙”被使用，摸${drawn.length}张牌`)
    }
}

/** 回合切换：阙只在本回合内有效 */
export function expireGuqu(state: GameState, general: GeneralInstance): void {
    if (!general.quCardIds?.length) return
    general.quCardIds = []
    general.quOwnerIndex = undefined
    addLog(state, `【${getGeneralName(general)}】的“阙”失效`)
}

// ═════════════════════════════════════════════════════════════
// 界左慈 · 役魂 / 新生
// ═════════════════════════════════════════════════════════════

const YIHUN = 'zuoci_jie_yihun'

/** 游戏开始时：选择役魂的花色，然后获得一张该花色的牌 */
export function maybeYihunChoose(state: GameState): boolean {
    let queued = false
    const options = [
        { action: String(CardSuit.SPADE), label: '♠ 黑桃' },
        { action: String(CardSuit.HEART), label: '♥ 红桃' },
        { action: String(CardSuit.CLUB), label: '♣ 梅花' },
        { action: String(CardSuit.DIAMOND), label: '♦ 方块' },
    ]
    for (const general of state.generals) {
        if (!general.alive || !hasSkill(general, YIHUN) || general.yihunSuit) continue
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: indexOfGeneral(state, general),
            context: {
                skillId: 'zuoci_jie_yihun_choose',
                skillName: '役魂',
                description: '选择一种花色：游戏开始时、受到伤害后、准备阶段获得一张该花色的牌',
                options,
            },
        })
        addLog(state, `【${getGeneralName(general)}】选择【役魂】的花色`)
        queued = true
    }
    return queued
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'zuoci_jie_yihun_choose', ((state, general, _pending, data) => {
    state.pendingResponseQueue.shift()
    const action = String(data.action ?? '')
    // 文本是「你选择一种花色」：没选（decline / 其他）就不该落到默认花色上，
    // 否则点"不发动"会被强行定成红桃并白拿一张红桃牌（_decline-probe 抓到）。
    const suits = ([CardSuit.SPADE, CardSuit.HEART, CardSuit.CLUB, CardSuit.DIAMOND] as string[])
    if (!suits.includes(action)) return
    general.yihunSuit = action as CardSuit
    addLog(state, `【${getGeneralName(general)}】【役魂】指定花色${suitLabel(action as CardSuit)}`)
    gainYihunCard(state, general, '游戏开始时')
}) as ResponseHandler)

function suitLabel(suit: CardSuit): string {
    const map: Record<string, string> = {
        [CardSuit.SPADE]: '♠', [CardSuit.HEART]: '♥',
        [CardSuit.CLUB]: '♣', [CardSuit.DIAMOND]: '♦',
    }
    return map[suit] ?? String(suit)
}

/** 役魂：获得一张指定花色的牌 */
export function gainYihunCard(state: GameState, general: GeneralInstance, reason: string): void {
    const suit = general.yihunSuit
    if (!suit || !general.alive) return
    const card = takeCardOfSuit(state, suit)
    if (!card) {
        addLog(state, `【${getGeneralName(general)}】【役魂】牌堆与弃牌堆都没有${suitLabel(suit)}牌`)
        return
    }
    general.hand.push(card)
    addLog(state, `【${getGeneralName(general)}】【役魂】${reason}获得${cardFullName(card)}`)
    maybeXinshengForGained(state, general, suit)
}

/** 役魂：使用或打出该花色的牌时摸一张（card-use / respond 共用） */
export function maybeYihunDraw(state: GameState, general: GeneralInstance, card: Card): void {
    if (!hasSkill(general, YIHUN) || general.yihunSuit !== card.suit) return
    const drawn = drawCards(state, 1)
    general.hand.push(...drawn)
    addLog(state, `【${getGeneralName(general)}】【役魂】使用/打出${suitLabel(card.suit)}牌，摸${drawn.length}张牌`)
}

/** 新生：获得役魂花色的牌后，三选一获得未登场武将的技能 */
function maybeXinshengForGained(state: GameState, general: GeneralInstance, suit: CardSuit): void {
    if (!hasSkill(general, 'zuoci_jie_xinsheng') || general.yihunSuit !== suit) return
    const picks = xinshengPicks(state, general)
    if (picks.length === 0) return
    // desc：三选一的技能来自从未登场的武将，不写原文就只能凭名字赌
    const options = picks.map(p => ({
        action: p.skillId,
        label: `${p.generalName}·${p.skillName}`,
        desc: getSkillDefById(p.skillId)?.description ?? '',
    }))
    // 获得役魂花色的牌后（含受伤后获得的役魂牌），新生询问立即结算
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'zuoci_jie_xinsheng',
            skillName: '新生',
            description: '从三张未登场武将牌中各取一个技能获得之',
            options,
            zuoci_jie_xinsheng_skillIds: picks.map(p => p.skillId),
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【新生】`)
}

interface XinshengPick {
    generalName: string
    skillId: string
    skillName: string
}

/** 三张随机未登场武将，各取一个技能 */
function xinshengPicks(state: GameState, owner: GeneralInstance): XinshengPick[] {
    const inPlay = new Set(state.generals.map(g => g.generalId))
    const bag = getMatchGeneralPool(state)
        .filter(g => !inPlay.has(g.id) && g.skills.length > 0)
        .map(g => g.id)
    const picks: XinshengPick[] = []
    while (picks.length < 3 && bag.length > 0) {
        const gi = Math.floor(Math.random() * bag.length)
        const generalId = bag.splice(gi, 1)[0]
        const def = getGeneralById(generalId)
        if (!def || def.skills.length === 0) continue
        const skill = def.skills[Math.floor(Math.random() * def.skills.length)]
        picks.push({
            generalName: def.name,
            skillId: skill.id,
            skillName: skill.name,
        })
    }
    return picks
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'zuoci_jie_xinsheng', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, 'zuoci_jie_xinsheng')
    state.pendingResponseQueue.shift()
    const allowed = ctx.zuoci_jie_xinsheng_skillIds ?? []
    const action = String(data.action ?? '')
    if (!allowed.includes(action)) return
    general.acquiredSkills = [...(general.acquiredSkills ?? []), action]
    general.xinshengGranted = [...(general.xinshengGranted ?? []), action]
    const name = getGeneralById(general.generalId)?.skills.find(s => s.id === action)?.name
        ?? action
    addLog(state, `【${getGeneralName(general)}】【新生】获得技能【${name}】`)
    // 本回合首次发动回复 1 点体力
    const turn = state.turnSerial ?? 0
    if (general.xinshengHealTurn !== turn) {
        general.xinshengHealTurn = turn
        if (general.hp < general.maxHp) {
            general.hp += 1
            addLog(state, `【${getGeneralName(general)}】【新生】本回合首次发动，回复1点体力`)
        }
    }
}) as ResponseHandler)

// ═════════════════════════════════════════════════════════════
// SP甘宁 · 奇袭 / 奋威
// ═════════════════════════════════════════════════════════════

const QIXI = 'ganning_sp_qixi'

/** 奇袭本回合可发动次数：基础 1，加上首次发动后本回合进弃牌堆的黑色牌数 */
export function qixiQuota(state: GameState, general: GeneralInstance): number {
    const base = 1
    const baseline = general.qixiBaseline
    if (baseline === undefined) return base
    const fresh = state.discard.slice(Math.min(baseline, state.discard.length))
    return base + fresh.filter(c => isBlackCard(c)).length
}

registerSkillHandler(QIXI, (state, general, data) => {
    if (!hasSkill(general, QIXI)) return { error: '你没有此技能' }
    const used = general.qixiUsedThisTurn ?? 0
    if (used >= qixiQuota(state, general)) return { error: '本回合【奇袭】已用尽' }
    const cardId = (data.cardIds ?? [])[0]
    const card = cardId ? findCardInHandOrEquip(general, cardId) : undefined
    if (!card) return { error: '请选择一张牌' }
    const idx = data.targetIndices?.[0]
    const target = idx === undefined ? undefined : state.generals[idx]
    if (!target?.alive) return { error: '请选择一名角色' }
    if (target === general) return { error: '不能拆自己区域内的牌' }
    const hasArea = target.hand.length > 0 || Object.values(target.equip).some(Boolean) || target.judgeZone.length > 0
    if (!hasArea) return { error: '目标没有可以被弃置的牌' }
    if (general.qixiUsedThisTurn === undefined || general.qixiUsedThisTurn === 0) {
        general.qixiBaseline = state.discard.length
    }
    general.qixiUsedThisTurn = used + 1
    const detached = detachCardFromHandOrEquip(state, general, card.id)
    if ('error' in detached) return detached
    discardCardsOf(state, general, [detached])
    addLog(state, `【${getGeneralName(general)}】【奇袭】将${cardFullName(detached)}当【过河拆桥】使用`)
    deps.executeVirtualTrick(state, general, TrickCardName.DISMANTLE, detached.suit, detached.value, [idx as number], true)
})

/** 奋威：结束阶段，可使用 X 张本回合置入弃牌堆的【杀】（X=奇袭可发动次数） */
export function maybeFenweiEnd(state: GameState, general: GeneralInstance): boolean {
    if (!general.alive || !hasSkill(general, 'ganning_sp_fenwei')) return false
    if (!hasSkill(general, QIXI)) return false
    const slashes = fenweiSlashes(state)
    if (slashes.length === 0) return false
    const x = qixiQuota(state, general)
    if (x <= 0) return false
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'ganning_sp_fenwei',
            skillName: '奋威',
            description: `使用至多${x}张本回合置入弃牌堆的【杀】？`,
            ganning_sp_fenwei_count: x,
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【奋威】（${x}张）`)
    return true
}

function fenweiSlashes(state: GameState): Card[] {
    return getCentralCards(state).filter(c => isSlashCard(c))
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'ganning_sp_fenwei', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, 'ganning_sp_fenwei')
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') !== 'confirm') {
        deps.advanceTurnGuarded(state)
        return
    }
    fenweiStep(state, general, ctx.ganning_sp_fenwei_count ?? 0)
}) as ResponseHandler)

function fenweiStep(state: GameState, general: GeneralInstance, remaining: number): void {
    if (!general.alive || remaining <= 0) {
        deps.advanceTurnGuarded(state)
        return
    }
    const slashes = fenweiSlashes(state)
    if (slashes.length === 0) {
        deps.advanceTurnGuarded(state)
        return
    }
    const cands = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive)
        .map(({ i }) => i)
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'ganning_sp_fenwei_target',
            skillName: '奋威',
            description: `选择一张【杀】的目标（剩余${remaining}张）`,
            candidateIndices: cands,
            ganning_sp_fenwei_remaining: remaining,
        },
    })
}

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'ganning_sp_fenwei_target', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, 'ganning_sp_fenwei')
    state.pendingResponseQueue.shift()
    const idx = data.targetIndex as number | undefined
    const target = idx === undefined ? undefined : state.generals[idx]
    if (!target?.alive) {
        deps.advanceTurnGuarded(state)
        return
    }
    const slashes = fenweiSlashes(state)
    const slash = slashes[0]
    if (!slash) {
        deps.advanceTurnGuarded(state)
        return
    }
    const di = state.discard.findIndex(c => c.id === slash.id)
    if (di < 0) {
        deps.advanceTurnGuarded(state)
        return
    }
    state.discard.splice(di, 1)
    clearCentralMark(slash)
    addLog(state, `【${getGeneralName(general)}】【奋威】使用本回合置入弃牌堆的${cardFullName(slash)}，目标【${getGeneralName(target)}】`)
    deps.useVirtualSlash(state, general, idx as number, { label: '（奋威）' })
    fenweiStep(state, general, (ctx.ganning_sp_fenwei_remaining ?? 1) - 1)
}) as ResponseHandler)

// ═════════════════════════════════════════════════════════════
// 星丁奉 · 荡尘 / 翦羽
// ═════════════════════════════════════════════════════════════

/** 荡尘：出牌阶段开始时询问（返回 true 表示已压入询问） */
export function maybeDangchenActionStart(state: GameState, general: GeneralInstance): boolean {
    if (!general.alive || !hasSkill(general, 'dingfeng_xing_dangchen')) return false
    if (general.dangchenPhaseKey === currentPhaseKey(state)) return false
    if (others(state, general).length === 0) return false
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'dingfeng_xing_dangchen',
            skillName: '荡尘',
            description: '令一名其他角色交给你任意张牌，然后你可弃置等量张牌，本阶段对其用【杀】/普通锦囊后判定',
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【荡尘】`)
    return true
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'dingfeng_xing_dangchen', ((state, general, _pending, data) => {
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') !== 'confirm') return
    const cands = others(state, general)
    if (cands.length === 0) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'dingfeng_xing_dangchen_target',
            skillName: '荡尘',
            description: '选择一名其他角色',
            candidateIndices: cands,
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'dingfeng_xing_dangchen_target', ((state, general, _pending, data) => {
    const idx = data.targetIndex as number | undefined
    const target = idx === undefined ? undefined : state.generals[idx]
    if (!target?.alive || target === general) return { error: '请选择一名其他角色' }
    state.pendingResponseQueue.shift()
    general.dangchenTargetIndex = idx
    general.dangchenPhaseKey = currentPhaseKey(state)
    if (target.hand.length === 0) {
        addLog(state, `【${getGeneralName(target)}】没有手牌可交给【${getGeneralName(general)}】`)
        return
    }
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: idx as number,
        context: {
            skillId: 'dingfeng_xing_dangchen_give',
            skillName: '荡尘',
            description: `交给【${getGeneralName(general)}】任意张牌`,
            candidateCardIds: target.hand.map(c => c.id),
            dingfeng_xing_dangchen_ownerIndex: indexOfGeneral(state, general),
            count: target.hand.length,
            mode: 'give',
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'dingfeng_xing_dangchen_give', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, 'dingfeng_xing_dangchen')
    state.pendingResponseQueue.shift()
    const owner = state.generals[ctx.dingfeng_xing_dangchen_ownerIndex ?? -1]
    if (!owner?.alive) return
    const ids = [...new Set((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : []))]
    const given: Card[] = []
    for (const id of ids) {
        const i = general.hand.findIndex(c => c.id === id)
        if (i < 0) continue
        given.push(general.hand.splice(i, 1)[0])
    }
    if (given.length === 0) {
        addLog(state, `【${getGeneralName(general)}】没有交给【${getGeneralName(owner)}】牌，【荡尘】结束`)
        owner.dangchenTargetIndex = undefined
        owner.dangchenX = 0
        return
    }
    owner.hand.push(...given)
    addLog(state, `【${getGeneralName(general)}】将${given.map(cardFullName).join('、')}交给【${getGeneralName(owner)}】`)
    // 然后可弃置等量张牌
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: indexOfGeneral(state, owner),
        context: {
            skillId: 'dingfeng_xing_dangchen_discard',
            skillName: '荡尘',
            description: `弃置至多${given.length}张牌（弃置张数即 X）`,
            candidateCardIds: owner.hand.map(c => c.id),
            count: given.length,
            mode: 'discard',
            dingfeng_xing_dangchen_max: given.length,
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'dingfeng_xing_dangchen_discard', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, 'dingfeng_xing_dangchen')
    state.pendingResponseQueue.shift()
    const ids = [...new Set((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : []))]
    const max = ctx.dingfeng_xing_dangchen_max ?? ids.length
    if (ids.length > max) return { error: `最多弃置${max}张牌` }
    const cards: Card[] = []
    for (const id of ids) {
        const i = general.hand.findIndex(c => c.id === id)
        if (i < 0) continue
        cards.push(general.hand.splice(i, 1)[0])
    }
    discardCardsOf(state, general, cards)
    general.dangchenX = cards.length
    addLog(state, cards.length > 0
        ? `【${getGeneralName(general)}】【荡尘】弃置${cards.length}张牌，X=${cards.length}`
        : `【${getGeneralName(general)}】【荡尘】未弃置牌，本阶段不再触发额外结算`)
}) as ResponseHandler)

/**
 * 荡尘额外结算：本阶段对指定角色使用【杀】或普通锦囊牌后，
 * 由 index.ts / card-use 在用牌结算完成后调用。返回 true 表示已压入确认。
 */
export function maybeDangchenExtra(
    state: GameState,
    user: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
): boolean {
    if (!user.alive || !hasSkill(user, 'dingfeng_xing_dangchen')) return false
    if (user.dangchenPhaseKey !== currentPhaseKey(state)) return false
    const x = user.dangchenX ?? 0
    const ti = user.dangchenTargetIndex
    if (x <= 0 || ti === undefined) return false
    if (!targets.some(t => indexOfGeneral(state, t) === ti)) return false
    const isSlash = isSlashCard(card)
    const isNormalTrick = card.category === CardCategory.TRICK && card.trickType !== TrickType.DELAYED
    if (!isSlash && !isNormalTrick) return false
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, user),
        context: {
            skillId: 'dingfeng_xing_dangchen_extra',
            skillName: '荡尘',
            description: `判定：点数为 X（${x}）的倍数则此牌对其额外结算一次？`,
            dingfeng_xing_dangchen_targetIndex: ti,
            dingfeng_xing_dangchen_cardName: card.name,
            dingfeng_xing_dangchen_cardSuit: card.suit,
            dingfeng_xing_dangchen_cardValue: card.value,
            dingfeng_xing_dangchen_isSlash: isSlash,
        },
    })
    return true
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'dingfeng_xing_dangchen_extra', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, 'dingfeng_xing_dangchen')
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') !== 'confirm') return
    const x = general.dangchenX ?? 0
    if (x <= 0) return
    if (state.deck.length === 0) return
    const judge = state.deck.shift()!
    enterDiscardPile(state, judge)
    markCentralCard(state, judge)
    judge.discardTurn = state.turnSerial ?? 0
    const ok = judge.value % x === 0
    addLog(state, `【${getGeneralName(general)}】【荡尘】判定${cardFullName(judge)}，${ok ? '为' : '不为'} X（${x}）的倍数`)
    if (!ok) return
    const idx = ctx.dingfeng_xing_dangchen_targetIndex ?? -1
    const target = state.generals[idx]
    if (!target?.alive) return
    const name = ctx.dingfeng_xing_dangchen_cardName
    if (!name) return
    if (ctx.dingfeng_xing_dangchen_isSlash) {
        addLog(state, `【${getGeneralName(general)}】【荡尘】此【杀】对【${getGeneralName(target)}】额外结算一次`)
        // 额外结算是同一张【杀】的重结算，不该再占一次距离/次数
        deps.useVirtualSlash(state, general, idx, { label: '（荡尘）', noRange: true, noLimit: true })
        return
    }
    addLog(state, `【${getGeneralName(general)}】【荡尘】${name}对【${getGeneralName(target)}】额外结算一次`)
    deps.executeVirtualTrick(
        state, general, name as TrickCardName,
        ctx.dingfeng_xing_dangchen_cardSuit ?? CardSuit.SPADE,
        ctx.dingfeng_xing_dangchen_cardValue ?? 1,
        [idx], true,
    )
}) as ResponseHandler)

// ═════════════════════════════════════════════════════════════
// 星诸葛瑾 · 尊谏 / 弘雅
// ═════════════════════════════════════════════════════════════

const ZUNJIAN = 'zhugejin_xing_zunjian'

registerSkillHandler(ZUNJIAN, (state, general, data) => {
    if (!hasSkill(general, ZUNJIAN)) return { error: '你没有此技能' }
    if (general.zunjianDisabledTurn === state.turnSerial) return { error: '本回合【尊谏】已失效' }
    const suit = (data.extra?.suit as CardSuit | undefined)
        ?? general.hand.find(c => c.id === (data.cardIds ?? [])[0])?.suit
    const suits = ([CardSuit.SPADE, CardSuit.HEART, CardSuit.CLUB, CardSuit.DIAMOND] as string[])
    if (!suit || !suits.includes(suit)) return { error: '请选择一种花色' }
    if (!general.hand.some(c => c.suit === suit)) return { error: '没有该花色的手牌' }
    const used = general.zunjianSuitsPhase ?? []
    if (used.includes(suit)) return { error: '本阶段此花色已使用过【尊谏】' }
    const idx = data.targetIndices?.[0]
    const target = idx === undefined ? undefined : state.generals[idx]
    if (!target?.alive) return { error: '请选择一名角色' }
    const cost = general.hand.filter(c => c.suit === suit)
    general.hand = general.hand.filter(c => c.suit !== suit)
    discardCardsOf(state, general, cost)
    general.zunjianSuitsPhase = [...used, suit]
    const x = Math.max(0, 4 - handSuitCount(general))
    addLog(state, `【${getGeneralName(general)}】【尊谏】弃置${suitLabel(suit)}手牌${cost.length}张，令【${getGeneralName(target)}】摸${x}张牌`)
    const drawn = drawCards(state, x)
    target.hand.push(...drawn)
    // 手牌数为全场唯一最多 → 本回合此技能失效，且其可交给你至多两张手牌
    const maxHand = Math.max(...state.generals.filter(g => g.alive).map(g => g.hand.length))
    const uniqueMax = target.hand.length === maxHand
        && state.generals.filter(g => g.alive && g.hand.length === maxHand).length === 1
    if (uniqueMax && target !== general) {
        general.zunjianDisabledTurn = state.turnSerial
        addLog(state, `【${getGeneralName(target)}】的手牌数为全场唯一最多，【尊谏】本回合失效`)
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_PICK_CARD,
            targetGeneralIndex: idx as number,
            context: {
                skillId: 'zhugejin_xing_zunjian_give',
                skillName: '尊谏',
                description: `交给【${getGeneralName(general)}】至多两张手牌`,
                candidateCardIds: target.hand.map(c => c.id),
                count: 2,
                mode: 'give',
                zhugejin_xing_zunjian_ownerIndex: indexOfGeneral(state, general),
            },
        })
    }
    return
})

registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'zhugejin_xing_zunjian_give', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, ZUNJIAN)
    state.pendingResponseQueue.shift()
    const owner = state.generals[ctx.zhugejin_xing_zunjian_ownerIndex ?? -1]
    if (!owner?.alive) return
    const ids = [...new Set((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : []))]
        .slice(0, 2)
    const given: Card[] = []
    for (const id of ids) {
        const i = general.hand.findIndex(c => c.id === id)
        if (i < 0) continue
        given.push(general.hand.splice(i, 1)[0])
    }
    if (given.length === 0) return
    owner.hand.push(...given)
    addLog(state, `【${getGeneralName(general)}】交给【${getGeneralName(owner)}】${given.map(cardFullName).join('、')}`)
}) as ResponseHandler)

const HONGYA = 'zhugejin_xing_hongya'
const HONGYA_PICK = 'zhugejin_xing_hongya_pick'

/**
 * 弘雅挂起的这次用牌：问完（确认 / 挑牌 / 放弃）后带 __hongyaResume 重新执行。
 * 与【犷骜】的 pendingKuangaoUse 同一套思路，区别只是这里把上下文挂在询问里，
 * 不新增 GameState 字段（同一张牌的所有询问共用这一份）。
 */
interface HongyaUse {
    playerId: string
    cardId: string
    /** 被指定这张牌的点数：只有点数更大的手牌才能重铸 */
    cardValue: number
    /** 恢复时原样回传的 targetIndices（AOE 牌本来就是空数组，由引擎重算目标） */
    replayTargetIndices: number[]
    /** 实际目标在 state.generals 里的下标（AOE 牌也有值，用来找弘雅持有者与剔除目标） */
    targetPositions: number[]
    extra: Record<string, unknown>
    /** 已经因弘雅被无效的目标下标（恢复时从目标里剔除） */
    invalid: number[]
}

/**
 * 弘雅：成为其他角色使用牌的目标时询问是否重铸。
 * 返回 true 表示这次用牌已挂起，问完后由响应处理器恢复；false 表示继续原流程。
 */
export function maybeHongyaDefer(
    state: GameState,
    user: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
    extra: Record<string, unknown> | undefined,
    targetIndices: number[],
): boolean {
    if (targets.length === 0) return false
    const turn = state.turnSerial ?? 0
    const hasOwner = targets.some(t => t !== user && t.alive && hasSkill(t, HONGYA)
        && t.hongyaTurn !== turn && t.hand.some(c => c.value > card.value))
    if (!hasOwner) return false
    const use: HongyaUse = {
        playerId: user.playerId,
        cardId: card.id,
        cardValue: card.value,
        replayTargetIndices: [...targetIndices],
        targetPositions: targets.map(t => indexOfGeneral(state, t)).filter(i => i >= 0),
        extra: { ...(extra ?? {}) },
        invalid: [],
    }
    return askNextHongya(state, use)
}

/** 依次询问每一个符合条件的持有者；都问过（或没有）时返回 false */
function askNextHongya(state: GameState, use: HongyaUse): boolean {
    const turn = state.turnSerial ?? 0
    const user = state.generals.find(g => g.playerId === use.playerId)
    const owner = use.targetPositions
        .map(i => state.generals[i])
        .find(t => !!t && t.alive && t !== user && t.hongyaTurn !== turn
            && hasSkill(t, HONGYA) && t.hand.some(c => c.value > use.cardValue))
    if (!owner) return false
    // 问过就记一次：放弃也算本回合已问过，同一回合不会重复打扰
    owner.hongyaTurn = turn
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, owner),
        context: {
            skillId: HONGYA,
            skillName: '弘雅',
            description: `是否重铸一张点数大于 ${use.cardValue} 的手牌，令这张牌对你无效？`,
            options: [
                { action: 'confirm', label: '重铸（令其无效）' },
                { action: 'decline', label: '不发动' },
            ],
            zhugejin_xing_hongya_use: use,
        },
    })
    addLog(state, `【${getGeneralName(owner)}】可发动【弘雅】`)
    return true
}

/** 问完一位：还有下一位就继续问，否则恢复用牌 */
function nextHongyaOrResume(state: GameState, use: HongyaUse): void {
    if (askNextHongya(state, use)) return
    resumeHongyaUse(state, use)
}

/** 恢复这次用牌：被无效的目标放在 __hongyaInvalid 里，由 card-use 在结算前剔除 */
function resumeHongyaUse(state: GameState, use: HongyaUse): void {
    const user = state.generals.find(g => g.playerId === use.playerId)
    if (!user?.alive) return
    const kept = use.targetPositions.filter(i => !use.invalid.includes(i))
    if (kept.length === 0) {
        // 唯一目标都被无效：整张牌按「无其他目标」取消
        const card = user.hand.find(c => c.id === use.cardId)
        if (card) {
            user.hand.splice(user.hand.indexOf(card), 1)
            if (!card.virtual) enterDiscardPile(state, card)
        }
        addLog(state, `【${getGeneralName(user)}】的${card ? cardFullName(card) : '牌'}因目标全部被【弘雅】无效而被取消`)
        return
    }
    deps.resumeCardUse(state, use.playerId, {
        cardId: use.cardId,
        targetIndices: use.replayTargetIndices,
        extra: { ...use.extra, __hongyaResume: true, __hongyaInvalid: use.invalid },
    })
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, HONGYA, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, HONGYA)
    state.pendingResponseQueue.shift()
    const use = ctx.zhugejin_xing_hongya_use as HongyaUse | undefined
    if (!use) return
    const cands = general.hand.filter(c => c.value > use.cardValue)
    if (String(data.action ?? '') !== 'confirm' || cands.length === 0) {
        nextHongyaOrResume(state, use)
        return
    }
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: HONGYA_PICK,
            skillName: '弘雅',
            description: `选择一张点数大于 ${use.cardValue} 的手牌重铸`,
            candidateCardIds: cands.map(c => c.id),
            count: 1,
            mode: 'discard',
            zhugejin_xing_hongya_use: use,
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, HONGYA_PICK, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, HONGYA)
    state.pendingResponseQueue.shift()
    const use = ctx.zhugejin_xing_hongya_use as HongyaUse | undefined
    if (!use) return
    const ids = (data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : [])
    const cardId = ids[0]
    const pick = cardId
        ? general.hand.find(c => c.id === cardId && c.value > use.cardValue)
        : undefined
    if (!pick) {
        // 没选牌 / 选了不合法：视同放弃，继续问下一位
        nextHongyaOrResume(state, use)
        return
    }
    general.hand.splice(general.hand.indexOf(pick), 1)
    discardCardsOf(state, general, [pick])
    const first = drawCards(state, 1)
    general.hand.push(...first)
    addLog(state, `【${getGeneralName(general)}】【弘雅】重铸${cardFullName(pick)}，此牌对其无效`)
    const restMax = general.hand.reduce((m, c) => Math.max(m, c.value), 0)
    if (pick.value > restMax) {
        const x = Math.max(0, 4 - handSuitCount(general))
        const extra = drawCards(state, x)
        general.hand.push(...extra)
        addLog(state, `【${getGeneralName(general)}】【弘雅】重铸的牌点数大于其余手牌，多摸${extra.length}张牌`)
    }
    use.invalid = [...use.invalid, indexOfGeneral(state, general)]
    nextHongyaOrResume(state, use)
}) as ResponseHandler)

// ═════════════════════════════════════════════════════════════
// 势赵云 · 武翊 / 振翼
// ═════════════════════════════════════════════════════════════

/** 武翊：记录「从手牌使用/打出过的基本牌牌名」，并按阈值授予效果 */
export function noteWuyiBasic(general: GeneralInstance, card: Card): void {
    if (card.category !== CardCategory.BASIC) return
    const names = general.wuyiBasicNames ?? []
    if (names.includes(card.name)) return
    general.wuyiBasicNames = [...names, card.name]
}

/** 阈值检查：每记录一个新牌名后调用一次 */
export function grantWuyiSkills(state: GameState, general: GeneralInstance): void {
    if (!hasSkill(general, 'zhaoyun_shi_wuyi')) return
    const n = (general.wuyiBasicNames ?? []).length
    const acquired = general.acquiredSkills ?? []
    const add = (id: string): void => {
        if (!acquired.includes(id)) general.acquiredSkills = [...(general.acquiredSkills ?? []), id]
    }
    if (n >= 1) add('zhaoyun_longdan')
    if (n >= 2 && !general.wuyiNoLimit) {
        general.wuyiNoLimit = true
    }
    if (n >= 3) add('zhaoyun_shen_longhun')
    if (n >= 4 && general.handLimitOverride !== 4) {
        general.handLimitOverride = 4
    }
    if (n >= 2) {
        // 只记录一次，避免每张牌都写日志
        if (general.wuyiAnnounced !== n) {
            general.wuyiAnnounced = n
            addLog(state, `【${getGeneralName(general)}】【武翊】基本牌名数达到 ${n}`)
        }
    }
}

/** 振翼（势赵云）：记录本局从手牌使用或打出过的牌名 */
export function noteZhenyiUsedName(general: GeneralInstance, card: Card): void {
    if (!hasSkill(general, 'zhaoyun_shi_zhenyi')) return
    const names = general.zhanyiUsedNames ?? []
    if (!names.includes(card.name)) general.zhanyiUsedNames = [...names, card.name]
}

/** 振翼：出牌阶段限一次 */
registerSkillHandler('zhaoyun_shi_zhenyi', (state, general, data) => {
    if (!hasSkill(general, 'zhaoyun_shi_zhenyi')) return { error: '你没有此技能' }
    const used = general.zhenyiUsesPhase ?? 0
    if (used >= 1) return { error: '本阶段【振翼】已发动' }
    const cardId = (data.cardIds ?? [])[0]
    if (!cardId) return { error: '请弃置一张牌' }
    const card = findCardInHandOrEquip(general, cardId)
    if (!card) return { error: '请弃置一张牌' }
    const usedNames = new Set(general.zhanyiUsedNames ?? [])
    const DELAYED_TRICK_NAMES: readonly string[] = [
        TrickCardName.OVERINDULGENCE, TrickCardName.SUPPLY_SHORTAGE, TrickCardName.LIGHTNING,
    ]
    const cands = [
        ...state.deck.map(c => ({ c, from: 'deck' as const })),
        ...getDiscardPileCards(state).map(c => ({ c, from: 'discard' as const })),
    ].filter(({ c }) => (c.category === CardCategory.BASIC
        || (c.category === CardCategory.TRICK && c.trickType !== TrickType.DELAYED
            && !DELAYED_TRICK_NAMES.includes(c.name))) && !usedNames.has(c.name))
    if (cands.length === 0) return { error: '没有牌名不同的基本牌或普通锦囊牌可获取' }
    const detached = detachCardFromHandOrEquip(state, general, cardId)
    if ('error' in detached) return detached
    discardCardsOf(state, general, [detached])
    general.zhenyiUsesPhase = used + 1
    addLog(state, `【${getGeneralName(general)}】【振翼】弃置${cardFullName(card)}`)
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'zhaoyun_shi_zhenyi_pick',
            skillName: '振翼',
            description: '从牌堆或弃牌堆获取一张牌名不同的基本牌或普通锦囊牌',
            candidateCardIds: cands.map(({ c }) => c.id),
            count: 1,
            mode: 'gain',
        },
    })
})

registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'zhaoyun_shi_zhenyi_pick', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, 'zhaoyun_shi_zhenyi')
    const cardId = (data.cardIds ?? [])[0] ?? data.cardId
    state.pendingResponseQueue.shift()
    if (!cardId) return { error: '请选择一张牌' }
    if (!(ctx.candidateCardIds ?? []).includes(cardId)) {
        return { error: '这张牌不在候选里' }
    }
    let card = state.deck.find(c => c.id === cardId)
    if (card) {
        state.deck.splice(state.deck.indexOf(card), 1)
    } else {
        card = getDiscardPileCards(state).find(c => c.id === cardId)
        if (card) {
            state.discard.splice(state.discard.indexOf(card), 1)
            clearCentralMark(card)
        }
    }
    if (!card) return { error: '找不到这张牌' }
    general.hand.push(card)
    addLog(state, `【${getGeneralName(general)}】【振翼】获得${cardFullName(card)}`)
}) as ResponseHandler)

// 阵亡弃牌后：焚心（SP诸葛亮）改指另一名其他角色
registerDeathAfterDiscardHook(10, (state, dead) => maybeFanxinTargetDied(state, dead))