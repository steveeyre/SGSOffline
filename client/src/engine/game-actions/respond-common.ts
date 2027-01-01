import { enterDiscardPile } from './card-loss-hooks'
/**
 * 响应链的选项与技能子阶段结算：鸿举 / 吞田 / 慧云 / 小乔天香 / 米途 / 牵柳 / 天启等入口。
 */

import { GameState, GeneralInstance, Card, TurnPhase, ResponseType, PendingResponse, BasicCardName, TrickCardName, CardSuit, IntentRespond, CardCategory } from 'sgsoffline-shared'
import { addFx, addLog, maybeChunlaoPickup } from '../game-state'
import { drawCards, ensureDeck } from '../deck'
import { cardFullName } from '../card-utils'
import { getGeneralById, getGeneralName, getSkillDefById } from '../generals'
import { randomInt } from '../rng'
import { getSkillOption, registerSkillResponse } from '../skill-registry'
import { pendingCtx, PendingContext } from '../pending-context'
import { continueFromPrepPhase } from '../turn-manager'
import { GOUDE_DISCARD_HAND, changeMaxHp, discardCardsOf, cardKeepValue, checkTuntian, clearCentralMark, detachCardFromHandOrEquip, findCardAnywhere, hasSkill, indexOfGeneral, luansuoBlocksHandDiscard, markCentralCard, markGoude, recoverHp, registerDiscardBatchHook, tryResetChain, virtualCardRegistry } from './base'
import { askSkill, checkMingzhe, dealDamage, drawForGeneral } from './damage'
import { drawAfterLoss } from './shangshi-timing'
import { markDaili } from './expansion-cards'
import { AUTO_EXECUTE_HANDLERS } from './auto-execute'
import { handleConfirmDecline } from './respond-confirm'
import { advanceTurnGuarded, triggerFenji, triggerLiangyin } from './skill-core'
import { dispatchCardUse, handleEquipCard, slashDamageOpts } from './card-play'
import { handleSkillActivateConfirm, mituOwnerOf } from './respond-skill-activate'
import { calcKillDamage, jieyingOwnerAlive, askJueTuTarget, maybeShengzhiAfterSkill } from './respond-tail'

export function startHongju(state: GameState, general: GeneralInstance): void {
    const pileBefore = general.generalPile?.length ?? 0
    const drawn = drawForGeneral(state, general, pileBefore)
    general.hand.push(...drawn)
    addLog(state, `【${getGeneralName(general)}】发动【鸿举】，摸${drawn.length}张牌`)
    const pile = general.generalPile?.length ?? 0
    if (general.hand.length === 0 || pile === 0) {
        finishHongju(state, general, [])
        return
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId: 'guanqiujian_hongju',
            skillName: '鸿举',
            mode: 'discard',
            count: Math.min(general.hand.length, pile),
            // 文本是「可以用若干张手牌替换」：若干张 = 至少 1 张；不替换用 放弃(action=decline)
            minCount: 1,
            mandatory: false,
            description: '选择若干张手牌替换等量“荣”（至少 1 张；放弃则直接觉醒）',
        },
    })
}

export function finishHongju(state: GameState, general: GeneralInstance, handIds: string[]): void {
    const pile = general.generalPile ?? (general.generalPile = [])
    const moved: Card[] = []
    for (const id of handIds) {
        const idx = general.hand.findIndex(c => c.id === id)
        if (idx >= 0) moved.push(general.hand.splice(idx, 1)[0])
    }
    const takeCount = Math.min(moved.length, pile.length)
    const taken = pile.splice(0, takeCount)
    general.hand.push(...taken)
    pile.push(...moved)
    general.awakened = true
    general.maxHp = Math.max(0, general.maxHp - 1)
    if (general.hp > general.maxHp) general.hp = general.maxHp
    if (!general.acquiredSkills.includes('guanqiujian_qingce')) general.acquiredSkills.push('guanqiujian_qingce')
    addLog(state, `【${getGeneralName(general)}】发动【鸿举】觉醒！替换${takeCount}张“荣”，减1点体力上限并获得【清侧】`)
}

/** 屯田判定结算 */
export function resolveTuntian(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !ensureDeck(state)) return
    const judgeCard = state.deck.shift()!
    enterDiscardPile(state, judgeCard)
    markCentralCard(state, judgeCard)
    if (judgeCard.suit !== CardSuit.HEART) {
        const idx = state.discard.indexOf(judgeCard)
        if (idx >= 0) state.discard.splice(idx, 1)
        clearCentralMark(judgeCard)
        general.generalPile!.push(judgeCard)
        triggerLiangyin(state, 'out')
        addLog(state, `【${getGeneralName(general)}】发动【屯田】，判定${cardFullName(judgeCard)}，获得一张“田”`)
    } else {
        addLog(state, `【${getGeneralName(general)}】【屯田】判定♥，未获得“田”`)
    }
}

/** 谏计（黄权）：目标获得牌后，若可立即使用则自动使用（桃/装备/无中生有） */
export function tryFreeUse(state: GameState, general: GeneralInstance, card: Card): boolean {
    const idx = general.hand.findIndex(c => c.id === card.id)
    if (idx < 0) return false
    if (card.category === CardCategory.EQUIPMENT) {
        return handleEquipCard(state, general, card, idx) === undefined
    }
    if (card.name === BasicCardName.PEACH) {
        if (general.hp >= general.maxHp) return false
        general.hand.splice(idx, 1)
        enterDiscardPile(state, card)
        general.hp++
        return true
    }
    if (card.name === TrickCardName.DRAW_TWO) {
        general.hand.splice(idx, 1)
        enterDiscardPile(state, card)
        const drawn = drawCards(state, 2)
        general.hand.push(...drawn)
        return true
    }
    return false
}

/** 弃置目标手牌里的一张（随机），用于弓骑等 */
export function discardRandomHandCardOf(state: GameState, picker: GeneralInstance, victim: GeneralInstance): Card | undefined {
    // 鸾锁（神庞统）：本回合所有角色不能弃置手牌
    if (luansuoBlocksHandDiscard(state)) return undefined
    if (victim.hand.length === 0) return undefined
    const card = victim.hand.splice(randomInt(victim.hand.length), 1)[0]
    enterDiscardPile(state, card)
    maybeChunlaoPickup(state, victim, [card])
    addLog(state, `【${getGeneralName(picker)}】弃置了【${getGeneralName(victim)}】的一张手牌${cardFullName(card)}`)
    checkMingzhe(state, victim, card)
    checkTuntian(state, victim)
    triggerFenji(state, victim, picker)
    markGoude(state, victim, GOUDE_DISCARD_HAND)
    return card
}

/** 重铸：全部手牌置入弃牌堆后摸等量的牌 */
export function recastAllHand(state: GameState, owner: GeneralInstance): void {
    const cards = [...owner.hand]
    if (cards.length === 0) return
    owner.hand = []
    discardCardsOf(state, owner, cards)
    if (drawAfterLoss(state, owner, cards.length, {
        mode: 'general',
        log: `【${getGeneralName(owner)}】【晖云】重铸了${cards.length}张手牌`,
    })) return
    const drawn = drawForGeneral(state, owner, cards.length)
    owner.hand.push(...drawn)
    addLog(state, `【${getGeneralName(owner)}】【晖云】重铸了${cards.length}张手牌`)
}

/** 晖云：由被指定角色自行使用一张牌（目标由引擎按其阵营挑选） */
export function useHuiyunCard(state: GameState, user: GeneralInstance, card: Card): void {
    const idx = user.hand.findIndex(c => c.id === card.id)
    if (idx < 0) return
    const others = state.generals.filter(g => g.alive && g !== user)
    const enemies = others.filter(g => g.faction !== user.faction)
    const foes = (enemies.length > 0 ? enemies : others).sort((a, b) => a.hp - b.hp)
    const orders: GeneralInstance[][] = []
    if (card.category === CardCategory.BASIC) {
        if (card.name === BasicCardName.PEACH || card.name === BasicCardName.WINE) {
            orders.push([user])
        } else if (card.name !== BasicCardName.DODGE) {
            for (const f of foes) orders.push([f])
        }
    } else if (card.category === CardCategory.TRICK) {
        for (const f of foes) orders.push([f])
        orders.push([])
    } else if (card.category === CardCategory.EQUIPMENT) {
        orders.push([])
    }
    for (const targets of orders) {
        const outcome = dispatchCardUse(state, user, card, idx, targets)
        if (!outcome || !('error' in outcome)) {
            addLog(state, `【${getGeneralName(user)}】【晖云】使用了${cardFullName(card)}`)
            return
        }
    }
}

/**
 * 追命（转马超）：目标弃牌后，展示其一张牌；颜色与声明相同则
 * 此【杀】不计入次数、不可被响应且伤害+1。
 */
export function resolveZhuimingReveal(
    state: GameState,
    owner: GeneralInstance | undefined,
    target: GeneralInstance,
    resume: { machao_shan_zhuiming_targetIndex: number; machao_shan_zhuiming_cardId: string; machao_shan_zhuiming_color: string },
): void {
    if (!owner?.alive || !target?.alive) return
    const cards: Card[] = [
        ...target.hand,
        ...Object.values(target.equip).filter((c): c is Card => !!c),
    ]
    if (cards.length === 0) {
        addLog(state, `【${getGeneralName(owner)}】【追命】无可展示的牌，此【杀】不获得加成`)
        return
    }
    const shown = cards[randomInt(cards.length)]
    markDaili(state, target, [shown])
    const isRed = shown.suit === CardSuit.HEART || shown.suit === CardSuit.DIAMOND
    const wantRed = resume.machao_shan_zhuiming_color === 'red'
    if (isRed !== wantRed) {
        addLog(state, `【${getGeneralName(owner)}】【追命】展示【${getGeneralName(target)}】的${cardFullName(shown)}，与声明颜色不同`)
        return
    }
    state.attackUsedThisTurn = Math.max(0, state.attackUsedThisTurn - 1)
    owner.zhuimingBonusCardId = resume.machao_shan_zhuiming_cardId
    const dodgePending = state.pendingResponseQueue.find(p =>
        p.type === ResponseType.DODGE
        && p.targetGeneralIndex === resume.machao_shan_zhuiming_targetIndex
        && pendingCtx(p).attackCard?.id === resume.machao_shan_zhuiming_cardId)
    if (dodgePending) pendingCtx(dodgePending).unavoidable = true
    addLog(state, `【${getGeneralName(owner)}】【追命】展示【${getGeneralName(target)}】的${cardFullName(shown)}，颜色相同：此【杀】不计入次数、不可被响应且伤害+1`)
}

/** 弃置一名角色保留价值最低的 count 张牌（手牌优先，其次装备区），返回实际弃置的牌 */
function discardLowestCards(state: GameState, victim: GeneralInstance, count: number): Card[] {
    const removed: Card[] = []
    const handPool = [...victim.hand].sort((a, b) => cardKeepValue(a) - cardKeepValue(b))
    const equipPool = Object.values(victim.equip)
        .filter((c): c is Card => !!c)
        .sort((a, b) => cardKeepValue(a) - cardKeepValue(b))
    for (const c of [...handPool, ...equipPool]) {
        if (removed.length >= count) break
        const detached = detachCardFromHandOrEquip(state, victim, c.id)
        if (detached && 'error' in detached) continue
        removed.push(detached as Card)
    }
    if (removed.length > 0) {
        enterDiscardPile(state, ...removed)
        maybeChunlaoPickup(state, victim, removed)
    }
    return removed
}

/** 重铸 count 张牌（手牌与装备区）：弃置保留价值最低的 count 张后摸等量，返回弃置张数 */
function recastLowestCards(state: GameState, owner: GeneralInstance, count: number, logTemplate = ''): number {
    const handPool = [...owner.hand].sort((a, b) => cardKeepValue(a) - cardKeepValue(b))
    const equipPool = Object.values(owner.equip)
        .filter((c): c is Card => !!c)
        .sort((a, b) => cardKeepValue(a) - cardKeepValue(b))
    const picked = [...handPool, ...equipPool].slice(0, count)
    const removed: Card[] = []
    for (const c of picked) {
        const detached = detachCardFromHandOrEquip(state, owner, c.id)
        if (detached && 'error' in detached) continue
        removed.push(detached as Card)
    }
    if (removed.length > 0) enterDiscardPile(state, ...removed)
    // 先弃牌再摸等量：弃牌后先给伤逝留询问，摸牌延后到伤逝之后
    if (removed.length > 0 && drawAfterLoss(state, owner, removed.length, {
        mode: 'general',
        log: logTemplate.replace(/\{n\}/g, String(removed.length)),
    })) return removed.length
    let drawnCount = 0
    if (removed.length > 0) {
        const drawn = drawForGeneral(state, owner, removed.length)
        owner.hand.push(...drawn)
        drawnCount = drawn.length
    }
    if (logTemplate) addLog(state, logTemplate.replace(/\{n\}/g, String(drawnCount)))
    return removed.length
}

/**
 * 渐专（谋曹爽）：执行一个选项。
 * x 为“本阶段发动次数”；第 1 项需要目标，未给出时自动取手牌最多的敌方角色。
 */
export function applyJianzhuanOption(
    state: GameState,
    general: GeneralInstance,
    option: number,
    x: number,
    targetIdx?: number,
): void {
    const name = getGeneralName(general)
    const count = Math.max(1, x)
    if (option === 1) {
        const autoTarget = state.generals
            .filter(g => g.alive && g !== general)
            .sort((a, b) => {
                const aEnemy = a.faction !== general.faction ? 1 : 0
                const bEnemy = b.faction !== general.faction ? 1 : 0
                return (bEnemy - aEnemy) || (b.hand.length - a.hand.length)
            })[0]
        const victim = targetIdx !== undefined ? state.generals[targetIdx] : autoTarget
        if (!victim?.alive) return
        const discarded = discardLowestCards(state, victim, count)
        addLog(state, `【${name}】发动【渐专】，令【${getGeneralName(victim)}】弃置${discarded.length}张牌`)
        return
    }
    if (option === 2) {
        const drawn = drawForGeneral(state, general, count)
        general.hand.push(...drawn)
        addLog(state, `【${name}】发动【渐专】，摸${drawn.length}张牌`)
        return
    }
    if (option === 3) {
        recastLowestCards(state, general, count, `【${name}】发动【渐专】，重铸${count}张牌并摸了{n}张牌`)
        return
    }
    const discarded = discardLowestCards(state, general, count)
    addLog(state, `【${name}】发动【渐专】，弃置${discarded.length}张牌`)
}

/**
 * 技能第二阶段（选项目 / 选牌后的结算）。
 *
 * 与主动技一样走注册表：表项就是原来的 switch case，一个 skillId 一条。
 */
export function resolveSkillOption(
    state: GameState,
    general: GeneralInstance,
    pending: PendingResponse,
    action: string,
    data?: IntentRespond,
): { error: string } | void {
    const ctx = pendingCtx(pending)

    const handler = getSkillOption(ctx?.skillId)
    if (!handler) return
    return handler(state, general, pending, action, data)
}

/**
 * 谋溃（伏完）：选择摸一张牌或弃目标一张牌；只要发动，此【杀】被该角色的【闪】
 * 抵消时就由该角色弃置伏完一张牌。
 */
export function resolveMoukui(
    state: GameState,
    general: GeneralInstance,
    ctx: PendingContext,
    action: string,
): void {
    state.pendingResponseQueue.shift()
    const name = getGeneralName(general)
    const targetIdx = ctx.fuwan_moukui_targetIndex as number
    const target = state.generals[targetIdx]
    const hasCard = !!target && target.alive && (
        target.hand.length > 0 || Object.values(target.equip).some(e => e != null)
    )
    const wantDraw = action === 'moukui_draw'
    const wantDiscard = action === 'moukui_discard' && hasCard
    if (!wantDraw && !wantDiscard) {
        addLog(state, `【${name}】放弃发动【谋溃】`)
        return
    }
    const parts: string[] = []
    if (wantDraw) {
        const drawn = drawCards(state, 1)
        general.hand.push(...drawn)
        parts.push(`摸 ${drawn.length} 张牌`)
    }
    if (wantDiscard) {
        parts.push(`弃置【${getGeneralName(target)}】的一张牌`)
    }
    const dodge = state.pendingResponseQueue.find(p =>
        p.type === ResponseType.DODGE && p.targetGeneralIndex === targetIdx)
    if (dodge) pendingCtx(dodge).fuwan_moukui_penalty = true
    if (wantDiscard) {
        addLog(state, `【${name}】发动【谋溃】，${parts.join('，')}`)
        state.pendingResponseQueue.unshift({
            type: ResponseType.TRICK_TARGET_CARD_PICK,
            targetGeneralIndex: state.generals.indexOf(general),
            context: {
                trickType: 'dismantle',
                noJudge: true,
                label: '谋溃',
                targetIndex: targetIdx,
                fuwan_moukui_slashInfo: {
                    attackerGeneralIndex: ctx.attackerIndex,
                    attackCard: ctx.attackCard,
                    requiredDodges: ctx.requiredDodges ?? 1,
                    targetIndex: targetIdx,
                    fuwan_moukui_penalty: true,
                },
            },
        })
        return
    }
    if (parts.length > 0) addLog(state, `【${name}】发动【谋溃】，${parts.join('，')}`)
}

/** 督粮（李严）：使命失败——失去最后一张手牌后获得【☆庸肆】 */
export function maybeLiyanDuliangFailure(state: GameState): void {
    for (const general of state.generals) {
        if (!general.alive || !hasSkill(general, 'liyan_duliang')) continue
        if (general.hand.length > 0) {
            general.liyanHadHand = true
            continue
        }
        if (!general.liyanHadHand || general.duliangMission) continue
        general.duliangMission = 'failed'
        general.acquiredSkills = [...new Set([...(general.acquiredSkills ?? []), 'liyan_yongsi'])]
        addLog(state, `【${getGeneralName(general)}】【督粮】使命失败，获得技能【☆庸肆】`)
    }
}

/** 选项型确认：按选中的 action 交给第二阶段处理器（resolveSkillOption） */
export function applySkillOptionChoice(
    state: GameState,
    targetGeneral: GeneralInstance,
    pending: PendingResponse,
    ctx: PendingContext,
    action: string | undefined,
    data?: IntentRespond,
): { error: string } | void {
    const ctxOptions = (ctx.options ?? []) as { action: string; label: string }[]
    const picked = action && ctxOptions.some((o) => o.action === action) ? action : undefined;
    const skipSkill = (note?: string) => {
        addLog(state, `【${getGeneralName(targetGeneral)}】${note ?? `放弃发动【${ctx.skillName}】`}`);
        state.pendingResponseQueue.shift();
        if (ctx.skillId === "caifuren_qieting" || ctx.skillId === "caifuren_jie_qieting" || ctx.skillId === "haozhao_zhengu") {
            advanceTurnGuarded(state);
        }
        // 准备阶段的选项型询问（如【绝地】）放弃后必须续接：这条路不经过
        // handleConfirmDecline 末尾的 continueFromPrepPhase，漏了就会停在准备阶段、队列为空
        if (state.turnPhase === TurnPhase.TURN_START) continueFromPrepPhase(state)
    };
    if (picked) {
        maybeShengzhiAfterSkill(state, targetGeneral, ctx.skillId as string | undefined);
        return resolveSkillOption(state, targetGeneral, pending, picked, data)
    }
    if (!action || action === "decline") {
        if (ctx.skillId === "caocao_jie_shuzhi") {
            return resolveSkillOption(state, targetGeneral, pending, "jianxiong");
        }
        if (ctx.skillId === "zhonghui_zili") {
            return resolveSkillOption(state, targetGeneral, pending, "heal");
        }
        // 巧计是锁定技（不可放弃）：收到放弃时按默认的【离间】结算
        if (ctx.skillId === "diaochan_jie_qiaoji") {
            return resolveSkillOption(state, targetGeneral, pending, "lijian");
        }
        // 将计是锁定技（不可放弃）：收到放弃时按默认的【苦肉】结算
        if (ctx.skillId === "huanggai_jiangji") {
            return resolveSkillOption(state, targetGeneral, pending, "kurou");
        }
        // 坚白是锁定技：放弃时按第一个花色（引擎按手牌花色生成，必定合法）照常结算
        if (ctx.skillId === "luyusheng_zu_jianbai") {
            const jbFallback = ctxOptions[0]?.action;
            if (jbFallback) return resolveSkillOption(state, targetGeneral, pending, jbFallback);
        }
        skipSkill();
        return;
    }
    // 选项与当前询问对不上（旧界面、模型幻觉等）：按放弃处理并留痕，避免整个界面卡在这一次询问上
    skipSkill(`【${ctx.skillName}】收到无效选项「${action}」，按放弃处理`);
    return;
}

/** autoExecute 型确认：直接交给 AUTO_EXECUTE_HANDLERS，不问玩家 */
export function runAutoExecuteConfirm(
    state: GameState,
    targetGeneral: GeneralInstance,
    pending: PendingResponse,
    ctx: PendingContext,
): void {
    state.pendingResponseQueue.shift();
const autoHandler = AUTO_EXECUTE_HANDLERS[ctx.skillId as string]
if (autoHandler) autoHandler(state, targetGeneral, pending, ctx)
return
}

/** 通用「放弃发动」结算：各技能在放弃时的收尾各不相同，集中在这里 */
/** 确认类 case 的公共入参：switch 体内已就绪，直接透传给抽出的函数 */
export interface ConfirmCaseArgs {
    state: GameState
    targetGeneral: GeneralInstance
    pending: PendingResponse
    data: IntentRespond
    ctx: PendingContext
    action: string | undefined
    name: string
}

/** sunce_jiang_jie 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** hanhaoshihuan_shenduan 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** hanhaoshihuan_yonglue 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** zhaoyun_shan_zhendan_draw 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** zhaoyun_shan_longlin 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** zhaoyun_shan_longlin_duel 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** caoang_kangkai 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** caoang_kangkai_use 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** qinmi_jianzheng 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** qinmi_zhuandui_atk 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** qinmi_zhuandui_def 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** kanze_xiashu 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** doudizhu_feiyang 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** xunyu_jieming 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** xunyu_jieming_draw 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** wujing_heji 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** chenqun_faen 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** caoren_mou_jiewei_front 的确认结算（谋曹仁）：摸护甲值张牌，可弃一张牌，然后移动场上一张牌 */

/** xiahouyuan_shebian 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** zhurong_lierend 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** sunjian_wulie 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** 追忆的实际结算：目标摸三张牌并回复1点体力（结束阶段与死亡时共用） */
export function settleZhuiyi(state: GameState, target: GeneralInstance, name: string): void {
    const zyDrawn = drawForGeneral(state, target, 3);
    target.hand.push(...zyDrawn);
    recoverHp(state, target, 1);
    addLog(state, `【${name}】发动【追忆】，【${getGeneralName(target)}】摸${zyDrawn.length}张牌并回复1点体力`);
}

/** bulianshi_zhuiyi 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** bulianshi_zhuiyi_die：死亡时对结束阶段指定的角色再次发动追忆 */

/** zhoufang_youdi 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** yangzhong_zu_kudu 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** yanliang_shuangxiong 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** lusu_haoshi / lusu_jie_haoshi 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** zhoufei_kongsheng 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** caocao_jianxiong 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** simayi_fankui 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** guojia_yiji / guojia_jie_yiji 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** caoxing_liushi_penalty（流矢②）的确认结算：当前回合角色本回合手牌上限-1 */

/** xiahoudun_ganglie 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** zhangjiao_jie_leiji 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** xiahoudun_jing_ganglie 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** machao_tieqi 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** machao_jie_tieqi 的确认结算（界马超：先令其非锁定技失效，再判定花色） */

/** 谋弈的两个选项：双方所选不同时发动者执行自己选的那项 */
export const MOUYI_OPTIONS: { action: string; label: string }[] = [
    { action: 'mouyi_gain', label: '直取敌营：获得其一张牌' },
    { action: 'mouyi_draw', label: '扰阵疲敌：你摸两张牌' },
]

/** 谋弈结束后的【杀】伤害：【闪】已被铁骑封住，不走原来的 DODGE 结算 */
export function applyMouyiSlashDamage(
    state: GameState,
    attackerIdx: number,
    victimIdx: number,
    attackCardId?: string,
): void {
    const attacker = state.generals[attackerIdx]
    const victim = state.generals[victimIdx]
    if (!attacker?.alive || !victim?.alive) return
    const card = attackCardId
        ? (findCardAnywhere(state, attackCardId) ?? virtualCardRegistry.get(attackCardId))
        : undefined
    dealDamage(state, attacker, victim, calcKillDamage(state, attacker, victim),
        attackCardId ?? '', slashDamageOpts(attacker, card, false, state))
}

/** machao_mou_tieqi 的确认结算（谋马超：封闪 + 非锁定技失效，然后谋弈） */

/** wangyi_zhenlie / wangyi_jie_zhenlie 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** wangyi_miji 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** wangji_qizhi 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** wangji_jinqu 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** luxun_jie_lianying 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** huangquan_jianji 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** xuchu_jie_luoyi 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** sunshangxiang_xiaoji / sunshangxiang_jie_xiaoji 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** taishici_hanzhan 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** taishici_hanzhan_gain 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** zhangfei_tishen 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** dengai_tuntian 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** sp_sunshangxiang_liangzhu 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** luxun_jie_qianxun 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** sunqian_qianya 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** lidian_jie_wangxi 的确认结算：界李典摸两张牌，再交给对方一张 */

/** lidian_wangxi 的确认结算：李典与其各摸一张牌 */

/** xunyou_zhiyu 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** litong_tuifeng 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** yanyan_juzhan 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** yanyan_jie_juzhan 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** 奋威：令当前锦囊对某一名目标无效（铁索按横置状态反转，其余牌移除其待响应） */
export function applyFenweiNegate(state: GameState, chosenIdx: number, trickName: string, cardId: string): void {
    if (trickName === TrickCardName.IRON_CHAIN) {
        const deferred = state.negateWindow?.deferredEffect
        if (deferred && deferred.type === 'iron_chain') {
            const idxs = deferred.extra?.targetIndices ?? []
            deferred.extra = { ...deferred.extra ?? {}, targetIndices: idxs.filter((i: number) => i !== chosenIdx) }
            return
        }
        const g = state.generals[chosenIdx]
        if (!g?.alive) return
        if (g.chained) {
            tryResetChain(state, g, '奋威')
        } else {
            g.chained = true
            addFx(state, { kind: 'status', actor: chosenIdx, statusChange: 'chain' })
            if (jieyingOwnerAlive(state)) g.jieyingBonus = true
        }
        return
    }
    if (trickName === TrickCardName.DIAOHU_LISHAN || trickName === TrickCardName.YIYI_DAILAO) {
        const deferred = state.negateWindow?.deferredEffect
        if (deferred && (deferred.type === 'diaohu' || deferred.type === 'yiyi')) {
            const idxs = deferred.extra?.targetIndices ?? []
            deferred.extra = { ...deferred.extra ?? {}, targetIndices: idxs.filter((i: number) => i !== chosenIdx) }
            return
        }
    }
    for (let i = state.pendingResponseQueue.length - 1; i >= 0; i--) {
        const p = state.pendingResponseQueue[i]
        if (p.context?.sourceCardId === cardId && p.targetGeneralIndex === chosenIdx) {
            state.pendingResponseQueue.splice(i, 1)
        }
    }
}

/** 奋威：一次性豁免所有己方目标，返回剩下的候选（不含已豁免的己方角色） */
export function applyFenweiAllFriends(
    state: GameState,
    owner: GeneralInstance,
    candidates: number[],
    trickName: string,
    cardId: string,
): number[] {
    const friends = candidates.filter(i => state.generals[i]?.faction === owner.faction)
    for (const i of friends) applyFenweiNegate(state, i, trickName, cardId)
    if (friends.length > 0) {
        addLog(state, `【${getGeneralName(owner)}】发动【奋威】，令【${friends.map(i => getGeneralName(state.generals[i])).join('、')}】不受该锦囊影响`)
    }
    return candidates.filter(i => !friends.includes(i))
}

/** ganning_jie_fenwei 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** xuyou_shicai 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** guotu_jie_jigong 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** luji_zhenglun 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** xiahoushi_qiaoshi 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** masu_zhiman 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** caifuren_qieting 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** jushou_jianying 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** guanqiujian_hongju 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** yuejin_xiaoguo 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** diaochan_biyue 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** zhanghe_sp_zhouxuan 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** zumao_yinbing 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** madai_qianxi 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** lidian_xunxun 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** lingtong_xuanfeng 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** pangde_jianchu 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** caifuren_xianzhou 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** yuejin_xiaoguo_apply 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** chengong_mingce 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** fuwan_moukui 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** zhenji_luoshen_continue 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** zhangliao_tuxi / zhangliao_jie_tuxi 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */
/** zhugejin_mingzhe 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** zhugejin_hongyuan 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** zhugejin_jie_hongyuan 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** jiangwei_zhiji_choice 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** daqiao_liuli 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */
/** 天香（小乔）：弃♥手牌后把这次伤害原样转移给目标，再按其已损失体力摸牌 */
export function resolveXiaoqiaoTianxiangTransfer(
    state: GameState,
    general: GeneralInstance,
    chosenIdx: number,
    dmgAmount: number,
    atkIdx: number,
    damageCardId: string | undefined,
    name: string,
): void {
    const chosen = state.generals[chosenIdx]
    if (!chosen?.alive || chosen === general) return
    const atk = atkIdx >= 0 ? state.generals[atkIdx] : null
    addLog(state, `【${name}】发动【天香】，将${dmgAmount}点伤害转移给【${getGeneralName(chosen)}】`)
    dealDamage(state, atk, chosen, dmgAmount, damageCardId,
        { skipArmor: true, skipTianxiang: true })
    if (!chosen.alive) return
    const lost = Math.max(0, chosen.maxHp - chosen.hp)
    if (lost === 0) return
    const drawn = drawCards(state, lost)
    chosen.hand.push(...drawn)
    addLog(state, `【${getGeneralName(chosen)}】因天香摸${drawn.length}张牌`)
}

/** 天香选牌后进入转移目标 / 后续效果 */
export function pushTianxiangChoose(
    state: GameState,
    general: GeneralInstance,
    dmgAmount: number,
    atkIdx: number,
    damageCardId: string | undefined,
    xiaoqiao_tianxiang_discardedCardId: string,
    chosenIdx: number | undefined,
    name: string,
): void {
    const chosen = chosenIdx !== undefined ? state.generals[chosenIdx] : undefined
    if (chosen?.alive && chosen !== general) {
        // 界小乔仍是「防止伤害 + 二选一」；普通小乔按原文把伤害整份转移
        if (!hasSkill(general, 'xiaoqiao_jie_tianxiang')) {
            resolveXiaoqiaoTianxiangTransfer(state, general, chosenIdx!, dmgAmount, atkIdx, damageCardId, name)
            return
        }
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_TIANXIANG_OPTION,
            targetGeneralIndex: state.generals.indexOf(general),
            context: {
                chosenIndex: chosenIdx,
                damageAmount: dmgAmount,
                attackerIndex: atkIdx,
                damageCardId,
                xiaoqiao_tianxiang_discardedCardId,
            },
        })
        addLog(state, `【${name}】发动【天香】，将伤害转移给【${getGeneralName(chosen)}】`)
        return
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_TIANXIANG_CHOOSE,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId: 'xiaoqiao_tianxiang',
            damageAmount: dmgAmount,
            attackerIndex: atkIdx,
            damageCardId,
            xiaoqiao_tianxiang_discardedCardId,
        },
    })
    addLog(state, `【${name}】发动【天香】，请选择转移目标`)
}

/** xiaoqiao_tianxiang / xiaoqiao_jie_tianxiang 的确认结算 */

/** 飘零（界小乔）：结束阶段确认后发起判定 */

/** 眩惑（界法正）：结算完毕后回到出牌阶段 / 弃牌阶段 */
export function resumeAfterJieXuanhuo(state: GameState, ownerIdx: number, skipAction: boolean): void {
    const owner = state.generals[ownerIdx]
    if (!owner?.alive) return
    if (state.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'fazheng_jie_xuanhuo_resume')) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: ownerIdx,
        context: {
            skillId: 'fazheng_jie_xuanhuo_resume',
            autoExecute: true,
            fazheng_jie_xuanhuo_resumeIndex: ownerIdx,
            fazheng_jie_xuanhuo_skipAction: skipAction,
        },
    })
}

/** 眩惑（界法正）确认后：先选收牌角色 */

/** xiahouyuan_shensu_1 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** xiahouyuan_shensu_2 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** equip_green_dragon 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** equip_ice_sword 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** equip_stone_axe 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** equip_double_swords 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** equip_zhuque_chain 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** equip_kylin_bow 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** equip_kylin_bow_auto 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** kuailiang_jiandjiang 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** kuailiang_jiandjiang_target 的响应结算：并列最少者由发动者选定 */
export function resolveJiandjiangTarget(
    state: GameState,
    general: GeneralInstance,
    targetIdx: number | undefined,
): { error: string } | void {
    if (targetIdx === undefined) return
    const poorest = state.generals[targetIdx]
    if (!poorest?.alive) return { error: '目标已阵亡' }
    const jjMinHand = Math.min(...state.generals.filter(g => g.alive).map(g => g.hand.length))
    if (poorest.hand.length !== jjMinHand) return { error: '只能选择手牌数最少的角色' }
    const drawn = drawCards(state, 1)
    poorest.hand.push(...drawn)
    addLog(state, `【${getGeneralName(general)}】发动【荐降】，【${getGeneralName(poorest)}】摸${drawn.length}张牌`)
    return
}

/** yangzhong_zu_juetu_keep 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */
export function confirmCaseYangzhongJueTuKeep({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    const juetuIds = (data.cardIds as string[] | undefined) ?? [];
    const juetuKeep: Card[] = [];
    const juetuSuits = new Set<string>();
    for (const id of juetuIds) {
        const card = targetGeneral.hand.find(c => c.id === id);
        if (!card || juetuSuits.has(String(card.suit))) continue;
        juetuSuits.add(String(card.suit));
        juetuKeep.push(card);
    }
    // 每种花色都必须留一张：没选到的花色补一张（AI 或旧界面没传齐时兜底）
    for (const card of targetGeneral.hand) {
        if (juetuSuits.has(String(card.suit))) continue;
        juetuSuits.add(String(card.suit));
        juetuKeep.push(card);
    }
    const juetuRest = targetGeneral.hand.filter(c => !juetuKeep.includes(c));
    targetGeneral.hand = juetuKeep;
    discardCardsOf(state, targetGeneral, juetuRest);
    addLog(state, `【${name}】【绝途】保留${juetuKeep.map(c => cardFullName(c)).join('、')}，其余${juetuRest.length}张置入弃牌堆`);
    askJueTuTarget(state, targetGeneral);
    return
}

/** xuezong_jiexun 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** zhoufei_liangyin_out 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** zhoufei_liangyin_in 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** xiahoudun_qingjian 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** guohuai_jingce 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** zhuhuan_fenli_draw 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** zhuhuan_fenli_action 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** zhuhuan_fenli_discard 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** zhugezhan_zuilun 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** zhangxiu_congjian 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** caochong_chengxiang 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** caorui_huituo 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** zhonghui_quanji 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** zhangchunhua_shangshi 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** zhangsong_qiangshi 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** fuhuanghou_zhuikong 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** caochong_renxin 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** 矜谨（SP秦朗）：询问通过后调整手牌上限，再把「弃几张」交给伤害来源自己选 */

/** zhaoyun_zhaduo 的确认结算：选择两名其他角色，各获得其一张牌 */

/** 诈夺：另一名角色的全部技能 id，结算期由赵云临时继承 */
export function zhaduoInheritedSkillIds(general: GeneralInstance | undefined): string[] {
    if (!general) return []
    const def = getGeneralById(general.generalId)
    if (!def) return []
    return [...def.skills, ...(def.grantedSkills ?? [])].map((s) => s.id)
}

/** liufeng_xiansi 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** zhanghe_qiaobian 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** liufeng_xiansi_use 的确认结算（自 handleSkillActivateConfirm 的 switch 提取） */

/** 确认型技能的统计名：只认能解析成真实技能定义的 skillId，合成 id（二次确认）不重复计数 */
export function confirmSkillName(ctx: PendingContext): string | undefined {
    return ctx.skillId ? getSkillDefById(ctx.skillId)?.name : undefined
}

export { handleSkillActivateConfirm, mituOwnerOf } from './respond-skill-activate'


/** 密图：由伏皇后指定本次拼点对象 */
export function mituAskOpponent(state: GameState, owner: GeneralInstance): void {
    const oppCands = state.generals
        .map((g, idx) => ({ g, idx }))
        .filter(({ g, idx }) => g.alive && idx !== indexOfGeneral(state, owner) && g.hand.length > 0)
        .map(({ idx }) => idx)
    const canPin = (owner.mituParticipants ?? []).some(idx => {
        const g = state.generals[idx]
        return !!g?.alive && g.hand.length > 0
    })
    if (!canPin || oppCands.length === 0) {
        finishMitu(state, owner)
        return
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, owner),
        context: {
            skillId: 'fuhuanghou_sp_mitu_opp', skillName: '密图',
            description: '指定一名角色：此前选中的角色可以与其拼点',
            candidateIndices: oppCands,
        },
    })
}

/** 密图：依次询问每位被选中的角色是否与指定角色拼点 */
export function resumeMituPindian(state: GameState): void {
    const owner = mituOwnerOf(state)
    if (!owner) return
    const oppIdx = owner.fuhuanghou_sp_mitu_opponentIndex
    const opp = oppIdx === undefined ? undefined : state.generals[oppIdx]
    const participants = owner.mituParticipants ?? []
    let cursor = owner.mituCursor ?? 0
    // 没有拼点牌的角色在询问前就计入“未用展示牌拼点”
    while (cursor < participants.length) {
        const g = state.generals[participants[cursor]]
        if (g?.alive && g.hand.length > 0 && opp?.alive && opp.hand.length > 0) break
        owner.mituSkips = (owner.mituSkips ?? 0) + 1
        cursor++
    }
    owner.mituCursor = cursor
    if (cursor >= participants.length || !opp?.alive) {
        finishMitu(state, owner)
        return
    }
    const participant = state.generals[participants[cursor]]
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: participants[cursor],
        context: {
            skillId: 'fuhuanghou_sp_mitu_ask',
            skillName: '密图',
            description: `与【${getGeneralName(opp)}】拼点：赢的角色视为对没赢的角色使用一张【杀】`,
            fuhuanghou_sp_mitu_ask_ownerIndex: indexOfGeneral(state, owner),
            fuhuanghou_sp_mitu_opponentIndex: oppIdx,
        },
    })
    addLog(state, `【${getGeneralName(participant)}】可发动【密图】与【${getGeneralName(opp)}】拼点`)
}

/** 密图结算收尾：未拼点的人数即为伏皇后减的体力上限 */
export function finishMitu(state: GameState, owner: GeneralInstance): void {
    const skips = Math.max(0, owner.mituSkips ?? 0)
    owner.mituParticipants = undefined
    owner.mituCursor = undefined
    owner.fuhuanghou_sp_mitu_opponentIndex = undefined
    owner.mituSkips = undefined
    if (owner.alive) {
        if (skips > 0) {
            changeMaxHp(state, owner, -skips)
            if (owner.hp > owner.maxHp) owner.hp = owner.maxHp
            addLog(state, `【${getGeneralName(owner)}】【密图】有${skips}名角色未拼点，减${skips}点体力上限（${owner.hp}/${owner.maxHp}）`)
        }
    }
    if (state.turnPhase === TurnPhase.TURN_START) continueFromPrepPhase(state)
}

/** 密图（SP伏皇后）：参与者确认拼点 → 与指定角色拼点，赢的一方视为对另一方使用【杀】 */

/** 潜流：把观看的牌交给玩家在「牌堆顶 / 牌堆底」之间分配 */
export function pushQianliuArrange(state: GameState, owner: GeneralInstance, cards: Card[]): void {
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_GUANXING_ARRANGE,
        targetGeneralIndex: indexOfGeneral(state, owner),
        context: {
            skillId: 'fuhuanghou_sp_qianliu', skillName: '潜流',
            mode: 'qianliu',
            guanxingCards: cards,
            guanxingTopLabel: '置于牌堆顶',
            guanxingBottomLabel: '置于牌堆底',
        },
    })
}

/** 潜流（SP伏皇后）：确认发动 → 观看牌堆底四张 */

/** 潜流（SP伏皇后）：展示并获得牌堆底的这四张牌 */

export function zhongxinOptionLabel(opt: number): string {
    if (opt === 1) return '①令其交给你一张牌名不同的牌'
    if (opt === 2) return '②你获得其手牌中所有“众信”记录牌名的牌'
    if (opt === 3) return '③令其本回合受到的伤害+1'
    return '④强攻：记录一个基本牌名'
}

/** 天启：把手牌中“本回合被使用过牌名”的牌扣置到武将牌上 */
export function applyTianqi(state: GameState, owner: GeneralInstance, target: GeneralInstance): void {
    const usedNames = new Set(state.usedCardNamesThisTurn ?? [])
    const placed = target.hand.filter(c => usedNames.has(c.name))
    if (placed.length === 0) {
        addLog(state, `【${getGeneralName(owner)}】【天启】：【${getGeneralName(target)}】没有本回合被使用过牌名的手牌`)
        return
    }
    target.hand = target.hand.filter(c => !placed.includes(c))
    target.tianqiCards = [...(target.tianqiCards ?? []), ...placed]
    addLog(state, `【${getGeneralName(owner)}】【天启】将【${getGeneralName(target)}】的${placed.map(c => cardFullName(c)).join('、')}置于其武将牌上`)
    const recorded = new Set(owner.zhongxinNames ?? [])
    const hitRecorded = placed.some(c => recorded.has(c.name))
    const allHand = target.hand.length === 0
    if ((hitRecorded || allHand) && target.hp < target.maxHp) {
        askSkill(state, owner, 'zhangjiao_zhi_tianqi_draw', '天启',
            `令【${getGeneralName(target)}】将手牌摸至体力上限（${target.maxHp}）`,
            { zhangjiao_zhi_tianqi_targetIndex: indexOfGeneral(state, target) }, false)
    }
}

// 督粮（李严）：弃置类失去手牌（含弃牌阶段、技能弃置）后判定使命是否失败
registerDiscardBatchHook((state) => maybeLiyanDuliangFailure(state))

// 荐降（蒯良蒯越）：并列最少者由发动者选定
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'kuailiang_jiandjiang_target',
    (state, general, _pending, data) => {
        state.pendingResponseQueue.shift()
        return resolveJiandjiangTarget(state, general, data.targetIndex as number | undefined)
    })
