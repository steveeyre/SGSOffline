/**
 * 乱斗池第十三批（2026-12-07）：袁绍 / 公孙瓒 / 袁术。
 *
 * 口径说明（与 generals.ts 的技能文本一一对应，差异处单独标注）：
 *
 * 明置（本批引入的共用状态）：沿用 GeneralInstance.revealedCardIds——引擎里它
 *   本来就是“因技能公开亮出、对所有角色可见的手牌 id”。本批只补两件事：
 *   ① 用牌 / 离手后按手牌即时清理（`revealedInHand`），② 客户端手牌上加“明置”标记。
 *
 * 会盟（袁绍）：在 dispatchCardUse 的最前面用拦截钩子接管（`card-use-intercept.ts`），
 *   条件是被指定的唯一目标为袁绍、牌不是【无懈可击】也不是视为牌。接管后询问袁绍
 *   是否明置一张牌，答完再问使用者；两边都有相同花色时，袁绍可选“重铸所有明置牌”
 *   或“转移此牌的唯一目标”。转移用同一张牌带 `__huimengResume` 重新进入 dispatchCardUse，
 *   换成新目标——不做“视为令此牌对你无效”。
 *   【简化】“任意张牌”落地为双方各明置 1 张（多选明置会在“转移唯一目标”时把
 *   交互拉成两段长询问，收益与 1 张几乎相同）；使用者为电脑时由引擎代选：
 *   优先明置一张与袁绍明置牌花色都不同的牌，做不到就不明置。
 *
 * 雄望（袁绍）：锁定技。用 card-used 钩子记“使用基本牌的次数”，用摸牌完成钩子记
 *   “摸两张牌的次数”，两者相等时：① slashQuota 里放开【杀】次数（base.ts 已接）；
 *   ② 普通锦囊在使用前被拦下，改为一张虚拟【无中生有】（`card-use-intercept` 第二个钩子）。
 *   【差异】相等判定包含 0；【无懈可击】与延时锦囊不转化，视为使用的锦囊也不再转化。
 *
 * 义从（公孙瓒）：锁定技。每次使用牌（不含视为牌）后，按 1→2→3 找首个可执行项，
 *   执行后把该项的数值 +1（累计推进，不按轮重置）：
 *   1 重铸 A 张明置基本牌（A 初始 0）；2 明置 B 张牌（B 初始 1）；
 *   3 摸牌至 C 张（C 初始 2）。三项都不可执行时只记一条日志。
 *
 * 倾鼎（袁术）：锁定技。摸牌 / 回复体力 / 造成伤害各是一个“项”，本轮内记录已执行的项，
 *   每回合限一次“多执行一次”（数值翻倍），已执行另两项时“取消之”（数值 0），
 *   三项齐了“删除本行”——删除后只剩“多执行一次”，不再有惩罚（与用户口径一致）。
 *   摸牌走 draw-event-hooks 的张数钩子，回复走 registerHealPreHook（base.ts 新增），
 *   伤害走 registerDamageHook。
 */
import {
    Card,
    CardCategory,
    GameState,
    GeneralInstance,
    ResponseType,
    TrickCardName,
    TrickType,
} from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { cardFullName } from '../card-utils'
import { getGeneralName } from '../generals'
import { pendingCtx } from '../pending-context'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import {
    currentRound,
    hasSkill,
    indexOfGeneral,
    registerHealPreHook,
    virtualCardRegistry,
} from './base'
import { drawForGeneral, registerDamageHook } from './damage'
import { registerCardUsedHook } from './card-used-hooks'
import { registerDrawAmountHook, registerDrawDoneHook } from './draw-event-hooks'
import { registerCardUseInterceptHook } from './card-use-intercept'

export const HUIMENG = 'yuanshao_huimeng'
export const XIONGWANG = 'yuanshao_xiongwang'
export const YICONG = 'gongsunzan_yicong'
export const QINGDING = 'yuanshu_qingding'

interface Brawl34Deps {
    /** 会盟：带标记重新进入用牌流程（转移目标后） */
    dispatchCardUse: (
        state: GameState,
        general: GeneralInstance,
        card: Card,
        cardIdx: number,
        targets: GeneralInstance[],
        extra?: Record<string, unknown>,
    ) => { error: string } | void
    /** 雄望：视为使用一张锦囊（无中生有） */
    handleTrickCard: (
        state: GameState,
        general: GeneralInstance,
        card: Card,
        cardIdx: number,
        targets: GeneralInstance[],
        ...rest: any[]
    ) => { error: string } | void
    /** 会盟：询问转移后的目标 */
    askChooseTarget: (
        state: GameState,
        general: GeneralInstance,
        skillId: string,
        skillName: string,
        description: string,
        candidateIndices: number[],
        extra?: Record<string, unknown>,
    ) => void
}

let deps: Brawl34Deps

export function initBrawl34Skills(injected: Brawl34Deps): void {
    deps = injected
}

// ═════════════════════════════════════
// 明置（共用）
// ═════════════════════════════════════

/** 该角色当前“明置”且仍在手牌里的牌（离手即视为不再明置） */
function revealedInHand(general: GeneralInstance): Card[] {
    const ids = new Set(general.revealedCardIds ?? [])
    return general.hand.filter(c => ids.has(c.id))
}

/** 把若干手牌置为“明置” */
function revealCards(general: GeneralInstance, cards: Card[]): void {
    if (cards.length === 0) return
    const ids = new Set(general.revealedCardIds ?? [])
    for (const c of cards) ids.add(c.id)
    general.revealedCardIds = [...ids]
}

/** 把若干牌从“明置”里去掉 */
function forgetRevealed(general: GeneralInstance, ids: string[]): void {
    if (ids.length === 0) return
    const drop = new Set(ids)
    general.revealedCardIds = (general.revealedCardIds ?? []).filter(id => !drop.has(id))
    if (general.revealedCardIds.length === 0) general.revealedCardIds = undefined
}

/** 重铸一张手牌：置入弃牌堆，然后摸一张 */
function recastCard(state: GameState, general: GeneralInstance, card: Card): boolean {
    const i = general.hand.findIndex(c => c.id === card.id)
    if (i < 0) return false
    general.hand.splice(i, 1)
    forgetRevealed(general, [card.id])
    state.discard.push(card)
    const drawn = drawForGeneral(state, general, 1)
    if (drawn.length > 0) general.hand.push(...drawn)
    return true
}

// ═════════════════════════════════════
// 袁绍：会盟 / 雄望
// ═════════════════════════════════════

/** 明置的牌一旦离手就不再是明置（用牌 / 弃置 / 交给别人都走“牌离手”这条） */
registerCardUsedHook((state, user, card) => {
    if (!user.revealedCardIds?.includes(card.id)) return
    forgetRevealed(user, [card.id])
})

/** 会盟：成为唯一目标时接管这次用牌 */
registerCardUseInterceptHook((state, user, card, cardIdx, targets, extra) => {
    if (extra?.__huimengResume) return false
    if (targets.length !== 1) return false
    const target = targets[0]
    if (!target?.alive || target === user) return false
    if (!hasSkill(target, HUIMENG)) return false
    // 【无懈可击】与视为牌不参与（后者没有实体牌可重铸，也容易连锁）
    if (card.name === TrickCardName.NEGATE || card.virtual) return false
    if (target.hand.length === 0) return false
    const userIdx = indexOfGeneral(state, user)
    const targetIdx = indexOfGeneral(state, target)
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: targetIdx,
        context: {
            skillId: HUIMENG, skillName: '会盟',
            description: `【${getGeneralName(user)}】的${cardFullName(card)}指定你为目标，可与使用者同时明置一张牌`,
            options: [
                { action: 'activate', label: '明置一张牌' },
                { action: 'decline', label: '不发动' },
            ],
            huimengCardId: card.id,
            huimengUserIndex: userIdx,
            huimengTargetIndex: targetIdx,
            huimengStage: 'self',
        },
    })
    return true
})

/** 会盟：把这张牌按原目标（或新目标）继续用完 */
function resumeHuimengUse(
    state: GameState,
    target: GeneralInstance,
    ctx: Record<string, unknown>,
    newTargetIndex?: number,
): void {
    const cardId = ctx.huimengCardId as string | undefined
    const userIdx = (ctx.huimengUserIndex as number | undefined) ?? -1
    const user = state.generals[userIdx]
    const origTargetIdx = (ctx.huimengTargetIndex as number | undefined) ?? -1
    if (!cardId || !user) return
    const idx = user.hand.findIndex(c => c.id === cardId)
    if (idx < 0) {
        addLog(state, `【${getGeneralName(target)}】【会盟】${cardId}已不在【${getGeneralName(user)}】的手牌里`)
        return
    }
    const card = user.hand[idx]
    const finalIdx = newTargetIndex ?? origTargetIdx
    const finalTarget = state.generals[finalIdx]
    if (!finalTarget?.alive) return
    addLog(state, `【${getGeneralName(target)}】【会盟】${cardFullName(card)}的目标为【${getGeneralName(finalTarget)}】`)
    deps.dispatchCardUse(state, user, card, idx, [finalTarget], { __huimengResume: true })
}

/** 会盟：袁绍是否明置一张 */
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, HUIMENG, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending) as Record<string, unknown>
    if (data.action === 'decline') {
        state.pendingResponseQueue.shift()
        addLog(state, `【${getGeneralName(general)}】【会盟】不发动`)
        resumeHuimengUse(state, general, ctx)
        return
    }
    if (general.hand.length === 0) {
        state.pendingResponseQueue.shift()
        resumeHuimengUse(state, general, ctx)
        return
    }
    state.pendingResponseQueue.shift()
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            ...ctx,
            skillId: HUIMENG, skillName: '会盟',
            description: '明置一张手牌（对所有角色可见）',
            count: 1, mode: 'huimeng', candidateCardIds: general.hand.map(c => c.id),
            huimengStage: 'self-pick',
        },
    })
}) as ResponseHandler)

/** 会盟：袁绍选完，接着问使用者（电脑代选） */
registerSkillResponse(ResponseType.SKILL_PICK_CARD, HUIMENG, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending) as Record<string, unknown>
    const ids = [...new Set((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : []))]

    if (data.action === 'decline' || ids.length === 0) {
        state.pendingResponseQueue.shift()
        addLog(state, `【${getGeneralName(general)}】【会盟】没有明置牌`)
        resumeHuimengUse(state, general, ctx)
        return
    }
    const picked = general.hand.find(c => ids.includes(c.id))
    if (!picked) return { error: '请选择一张手牌' }
    state.pendingResponseQueue.shift()
    general.huimengSelfReveal = [picked.id]
    general.huimengTurn = state.turnSerial
    revealCards(general, [picked])
    addLog(state, `【${getGeneralName(general)}】【会盟】明置${cardFullName(picked)}`)
    const user = state.generals[(ctx.huimengUserIndex as number | undefined) ?? -1]
    if (!user) return
    // 使用者是电脑（local-match 的 AI_PLAYER_ID = 'ai'）：引擎代选一张花色与袁绍
    // 明置牌都不同的牌，做不到就不明置
    if (user.playerId === 'ai') {
        const selfSuit = picked.suit
        const safe = user.hand.find(c => c.suit !== selfSuit)
        if (!safe) {
            addLog(state, `【${getGeneralName(user)}】没有不同花色的牌可明置`)
            general.huimengUserReveal = []
            resumeHuimengUse(state, general, ctx)
            return
        }
        general.huimengUserReveal = [safe.id]
        revealCards(user, [safe])
        addLog(state, `【${getGeneralName(user)}】同时明置${cardFullName(safe)}`)
        finishHuimengReveal(state, general, ctx)
        return
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: indexOfGeneral(state, user),
        context: {
            ...ctx,
            skillId: `${HUIMENG}_user`, skillName: '会盟',
            description: '与【会盟】同时明置一张手牌（可不明置）',
            count: 1, mode: 'huimeng', candidateCardIds: user.hand.map(c => c.id),
            huimengStage: 'user-pick',
        },
    })
    return
}) as ResponseHandler)

/** 会盟：使用者明置完毕（人类） */
registerSkillResponse(ResponseType.SKILL_PICK_CARD, `${HUIMENG}_user`, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending) as Record<string, unknown>
    const ids = [...new Set((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : []))]
    state.pendingResponseQueue.shift()
    const owner = state.generals[(ctx.huimengTargetIndex as number | undefined) ?? -1]
    if (!owner) return
    const picked = ids.length > 0 ? general.hand.find(c => ids.includes(c.id)) : undefined
    if (picked) {
        owner.huimengUserReveal = [picked.id]
        revealCards(general, [picked])
        addLog(state, `【${getGeneralName(general)}】同时明置${cardFullName(picked)}`)
    } else {
        owner.huimengUserReveal = []
    }
    finishHuimengReveal(state, owner, ctx)
    return
}) as ResponseHandler)

/** 会盟：两边明置后判断花色是否相同 */
function finishHuimengReveal(
    state: GameState,
    general: GeneralInstance,
    ctx: Record<string, unknown>,
): void {
    const selfCards = (general.huimengSelfReveal ?? [])
        .map(id => general.hand.find(c => c.id === id))
        .filter((c): c is Card => !!c)
    const userIdx = (ctx.huimengUserIndex as number | undefined) ?? -1
    const user = state.generals[userIdx]
    const userCards = (general.huimengUserReveal ?? [])
        .map(id => user?.hand.find(c => c.id === id))
        .filter((c): c is Card => !!c)
    const shared = selfCards.some(a => userCards.some(b => a.suit === b.suit))
    if (!shared || selfCards.length === 0 || userCards.length === 0) {
        addLog(state, `【${getGeneralName(general)}】【会盟】双方明置牌花色不同，仅明置`)
        resumeHuimengUse(state, general, ctx)
        return
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            ...ctx,
            skillId: `${HUIMENG}_choice`, skillName: '会盟',
            description: '双方有相同花色：可重铸你的所有明置牌，或转移此牌的唯一目标',
            options: [
                { action: 'recast', label: '重铸所有明置牌' },
                { action: 'transfer', label: '转移目标' },
                { action: 'decline', label: '都不做' },
            ],
            huimengStage: 'choice',
        },
    })
}

/** 会盟：重铸 / 转移 / 都不做 */
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, `${HUIMENG}_choice`, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending) as Record<string, unknown>
    if (data.action === 'recast') {
        state.pendingResponseQueue.shift()
        const cards = revealedInHand(general)
        let n = 0
        for (const c of cards) if (recastCard(state, general, c)) n += 1
        addLog(state, `【${getGeneralName(general)}】【会盟】重铸${n}张明置牌`)
        general.huimengSelfReveal = undefined
        general.huimengUserReveal = undefined
        resumeHuimengUse(state, general, ctx)
        return
    }
    if (data.action === 'transfer') {
        const exclude = new Set([indexOfGeneral(state, general), (ctx.huimengUserIndex as number | undefined) ?? -1])
        const cands = state.generals
            .map((g, i) => ({ g, i }))
            .filter(({ g, i }) => g.alive && !exclude.has(i))
            .map(({ i }) => i)
        if (cands.length === 0) {
            state.pendingResponseQueue.shift()
            addLog(state, `【${getGeneralName(general)}】【会盟】没有可转移的目标`)
            resumeHuimengUse(state, general, ctx)
            return
        }
        state.pendingResponseQueue.shift()
        // extra 里不能再带 skillId：askChooseTarget 会用 `${HUIMENG}_target` 覆盖，带回去会串成上一段
        const { skillId: _sid, skillName: _sname, description: _desc, options: _opts, ...rest } = ctx as any
        deps.askChooseTarget(state, general, `${HUIMENG}_target`, '会盟',
            '选择此牌转移后的唯一目标', cands, { ...rest, huimengStage: 'target' })
        return
    }
    state.pendingResponseQueue.shift()
    addLog(state, `【${getGeneralName(general)}】【会盟】不重铸也不转移`)
    resumeHuimengUse(state, general, ctx)
    return
}) as ResponseHandler)

/** 会盟：选定转移目标 */
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${HUIMENG}_target`, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending) as Record<string, unknown>
    const targetIdx = ((data.targetIndices as number[] | undefined) ?? [])[0]
        ?? (data.targetIndex as number | undefined)
    const newTarget = targetIdx !== undefined ? state.generals[targetIdx] : undefined
    state.pendingResponseQueue.shift()
    if (data.action === 'decline' || !newTarget?.alive) {
        resumeHuimengUse(state, general, ctx)
        return
    }
    addLog(state, `【${getGeneralName(general)}】【会盟】把此牌的目标转移给【${getGeneralName(newTarget)}】`)
    general.huimengSelfReveal = undefined
    general.huimengUserReveal = undefined
    resumeHuimengUse(state, general, ctx, targetIdx)
}) as ResponseHandler)

/** 雄望：使用基本牌的次数 / 摸两张牌的次数 */
registerCardUsedHook((state, user, card) => {
    if (!hasSkill(user, XIONGWANG)) return
    if (card.category !== CardCategory.BASIC) return
    const before = (user.xiongwangDrawTwo ?? 0) === (user.xiongwangBasic ?? 0)
    user.xiongwangBasic = (user.xiongwangBasic ?? 0) + 1
    const after = (user.xiongwangDrawTwo ?? 0) === user.xiongwangBasic
    if (before !== after) {
        addLog(state, `【${getGeneralName(user)}】【雄望】使用基本牌${user.xiongwangBasic}次 / 摸两张牌${user.xiongwangDrawTwo ?? 0}次，${after ? '生效' : '失效'}`)
    }
})

/** 雄望：摸两张牌的次数（按实际摸到的张数记） */
registerDrawDoneHook((state, general, count) => {
    if (!hasSkill(general, XIONGWANG) || count !== 2) return
    general.xiongwangDrawTwo = (general.xiongwangDrawTwo ?? 0) + 1
})

/** 雄望：普通锦囊视为【无中生有】 */
registerCardUseInterceptHook((state, general, card, cardIdx) => {
    if (!hasSkill(general, XIONGWANG)) return false
    if ((general.xiongwangBasic ?? 0) !== (general.xiongwangDrawTwo ?? 0)) return false
    if (card.category !== CardCategory.TRICK) return false
    if (card.trickType !== TrickType.INSTANT) return false
    if (card.name === TrickCardName.NEGATE || card.virtual) return false
    // 实体锦囊进弃牌堆，然后当作【无中生有】结算
    const idx = cardIdx >= 0 && general.hand[cardIdx]?.id === card.id
        ? cardIdx
        : general.hand.findIndex(c => c.id === card.id)
    if (idx < 0) return false
    general.hand.splice(idx, 1)
    card.usedTurnSerial = state.turnSerial
    state.discard.push(card)
    const vc: Card = {
        id: `xiongwang_${state.log.length}_${idx}`,
        suit: card.suit,
        value: card.value,
        category: CardCategory.TRICK,
        name: TrickCardName.DRAW_TWO,
        trickType: TrickType.INSTANT,
        virtual: true,
    }
    if (virtualCardRegistry.size > 600) virtualCardRegistry.clear()
    virtualCardRegistry.set(vc.id, vc)
    addLog(state, `【${getGeneralName(general)}】【雄望】将${cardFullName(card)}视为【无中生有】使用`)
    const err = deps.handleTrickCard(state, general, vc, -1, [general])
    if (err) addLog(state, `【${getGeneralName(general)}】【雄望】的【无中生有】无法使用：${err.error}`)
    return true
})

// ═════════════════════════════════════
// 公孙瓒：义从
// ═════════════════════════════════════

/** 义从：使用牌后按 1→2→3 执行首个可执行项，并把该项数值 +1 */
registerCardUsedHook((state, user, card) => {
    if (!hasSkill(user, YICONG)) return
    if (card.virtual) return
    const a = user.yicongA ?? 0
    const b = user.yicongB ?? 1
    const c = user.yicongC ?? 2
    const revealedBasics = revealedInHand(user).filter(x => x.category === CardCategory.BASIC)
    if (a > 0 && revealedBasics.length >= a) {
        let n = 0
        for (const rc of revealedBasics.slice(0, a)) if (recastCard(state, user, rc)) n += 1
        user.yicongA = a + 1
        addLog(state, `【${getGeneralName(user)}】【义从】第1项：重铸${n}张明置基本牌（下次需${a + 1}张）`)
        return
    }
    const hidden = user.hand.filter(x => !(user.revealedCardIds ?? []).includes(x.id))

    if (b > 0 && hidden.length >= b) {
        const cards = hidden.slice(0, b)
        revealCards(user, cards)
        user.yicongB = b + 1
        addLog(state, `【${getGeneralName(user)}】【义从】第2项：明置${b}张牌（下次需明置${b + 1}张）`)
        return
    }
    if (c > user.hand.length) {
        const drawn = drawForGeneral(state, user, c - user.hand.length)
        if (drawn.length > 0) user.hand.push(...drawn)
        user.yicongC = c + 1
        addLog(state, `【${getGeneralName(user)}】【义从】第3项：摸牌至${c}张（下次摸至${c + 1}张）`)
        return
    }
    addLog(state, `【${getGeneralName(user)}】【义从】三项均不可执行`)
})

// ═════════════════════════════════════
// 袁术：倾鼎
// ═════════════════════════════════════

type QingdingKind = 'draw' | 'heal' | 'damage'

const QINGDING_LABEL: Record<QingdingKind, string> = { draw: '摸牌', heal: '回复体力', damage: '造成伤害' }

/** 本轮重置 */
function qingdingSyncRound(state: GameState, general: GeneralInstance): void {
    const round = currentRound(state)
    if (general.qingdingRound === round) return
    general.qingdingRound = round
    general.qingdingItems = []
}

/**
 * 倾鼎的判定：返回本次数值倍数（0 = 取消，1 = 原样，2 = 多执行一次）。
 * 记录口径见文件头：取消的那一项不算“已执行”。
 */
function qingdingResolve(state: GameState, general: GeneralInstance, kind: QingdingKind): number {
    qingdingSyncRound(state, general)
    const items = general.qingdingItems ?? []
    if (general.qingdingDeleted) {
        addLog(state, `【${getGeneralName(general)}】【倾鼎】（本行已删除）${QINGDING_LABEL[kind]}多执行一次`)
        return 2
    }
    if (items.length >= 3) {
        general.qingdingDeleted = true
        addLog(state, `【${getGeneralName(general)}】【倾鼎】三项已齐，删除“另两项，取消之；所有项，删除本行”`)
        return 2
    }
    if (items.includes(kind)) return 1
    if (items.length === 0) {
        general.qingdingItems = [kind]
        return 1
    }
    if (items.length === 1) {
        general.qingdingItems = [...items, kind]
        if ((general.qingdingTurn ?? -1) === (state.turnSerial ?? 0)) return 1
        general.qingdingTurn = state.turnSerial ?? 0
        addLog(state, `【${getGeneralName(general)}】【倾鼎】本轮已执行1项：${QINGDING_LABEL[kind]}多执行一次`)
        return 2
    }
    // 已执行两项
    if ((general.qingdingTurn ?? -1) === (state.turnSerial ?? 0)) {
        general.qingdingItems = [...items, kind]
        addLog(state, `【${getGeneralName(general)}】【倾鼎】三项已齐（本回合已用过“多执行一次”）`)
        return 1
    }
    general.qingdingTurn = state.turnSerial ?? 0
    addLog(state, `【${getGeneralName(general)}】【倾鼎】本轮已执行另两项：${QINGDING_LABEL[kind]}取消之`)
    return 0
}

/** 倾鼎：摸牌 */
registerDrawAmountHook((state, general, count) => {
    if (count <= 0 || !hasSkill(general, QINGDING)) return count
    const times = qingdingResolve(state, general, 'draw')
    return times === 0 ? 0 : count * times
})

/** 倾鼎：回复体力 */
registerHealPreHook((state, target, amount) => {
    if (amount <= 0 || !hasSkill(target, QINGDING)) return amount
    const times = qingdingResolve(state, target, 'heal')
    return times === 0 ? 0 : amount * times
})

/** 倾鼎：造成伤害 */
registerDamageHook((state, attacker, target, amount) => {

    if (amount <= 0 || !attacker || !hasSkill(attacker, QINGDING)) return amount
    const times = qingdingResolve(state, attacker, 'damage')
    return times === 0 ? 0 : amount * times
})

/** 倾鼎没有主动询问；技能表里登记为锁定技，不需要注册处理器 */


