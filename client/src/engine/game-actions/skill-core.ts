import { enterDiscardPile } from './card-loss-hooks'
import { runGeneralTriggerHooks } from './general-trigger-hooks'
/**
 * 武将通用工具、自动执行询问与通用判定。
 * 只依赖引擎下层模块，不反向引用 index.ts；index.ts 从这里取用并对外转出。
 */

import { GameState, GeneralInstance, Card, TurnPhase, GameMode, ResponseType, BasicCardName, TrickCardName, TrickType, CardSuit, CardCategory, NegateWindow, type IntentRespond, type PendingResponse } from 'sgsoffline-shared'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { pushPickOwnCardAsk, takePickedCardIds } from './pick-card-ask'
import { addLog, getActiveGeneral, checkGameOver, getAttackRange, maybeChunlaoPickup } from '../game-state'
import '../deck'
import { cardDisplayName, cardFullName, isSlashCard } from '../card-utils'
import '../card-name-length'
import { getGeneralName } from '../generals'
import type { PendingSkillOption } from '../pending-context'
import '../position-score'
import '../ai-memory'
import '../public-events'
import { randomInt } from '../rng'
import '../skill-limit'
import '../combat-stats'
import { syncGeneralMetrics } from '../general-metrics'
import '../skill-registry'
import '../skill-state'
import { pendingCtx } from '../pending-context'
import '../legal-actions'
import './pindian'
import '../transient-marks'
import '../damage-opts'
import { pushNegateCheck } from '../negate'
import { applyNegateCanceledHooks } from '../rule-hooks'
import { continueDelayedTrickJudge, advanceAfterTurn, enterDiscardPhaseOrSkip } from '../turn-manager'
import { GOUDE_DISCARD_HAND, GOUDE_DRAW, checkTuntian, clanSkillIdOf, clearCentralMark, clearEquipSlot, currentPhaseKey, currentRound, discardCardsOf, equipCardsOf, fenjiActiveLoss, findCardAnywhere, getCentralCards, hasSkill, hasWeimu, indexOfGeneral, lowValueCard, markCentralCard, noteCardLoss, registerDiscardBatchHook, sameClan, triggerXiaoji, pushReplacedEquip } from './base'
import { askChooseTarget, askSkill, dealDamage, drawForGeneral, loseHp, maybeShangshi, maybeZongxuan, removeCardFromHandOrEquip, triggerNishou } from './damage'
import './damage'
import './damage'
import './dying'
import './expansion-cards'
import './duel-response'
import './judge'
import './dodge-response'
import './auto-execute'
import './card-use'
import './skill-packs-load'
import { maybeZhurongSpTanluanNegated } from './liujinliupei-skills'
import { maybeXujingShangyuPass } from './xujing-sp-skills'
import '../turn-phase-flow'
// 侧效应导入：SP蒋干的「对辩」把拦截钩子挂到 dealDamage 上
// 侧效应导入：卞玥的「庇族」主动技与「无胁」回合结束询问
// 侧效应导入：SP刘备「乘变」的响应处理与延时拼点扣置监听
import './delayed-pindian-start'
import { syncQianlongCardGains } from './caomao-sp-skills'
import { maybeBuzhiHongde } from './buzhi-skills'
import { maybeJuntun } from './dengai-sp-skills'
import { maybeLiubaZhubi, maybeLiubaLiuzhuanCapture } from './weizi-skills'
import { syncGuoyiLostKinds } from './luoxian-sp-skills'
import { noteHandEmptied } from './luxun-shan-skills'
import { runCardStateSyncHooks } from './card-state-sync-hooks'
import './target-registry'
import './responses'
// 选项类技能的第二阶段处理器在 ./options；依赖由这个模块注入，保持 index → options 单向
import './options'
import './responses/card-advantage'
import { maybeBeishi } from './responses/control'
import { cardAreaIds, tuntianBaseline } from './responses/shared'
import './shefu'
import { lvbosheQingjunAdvance } from './lvboshe-skills'
import { syncWangjiJieDiscardOwners } from './wangji-jie-skills'
import { flushLonghunDiscardPrompts } from './longhun-utils'
import './responses/slash'
import './responses/support'
import './respond-simple'
import { advanceDiaohuSequence, executeDeferredTrickEffect } from './respond-confirm'
import { kongchengBlocksTarget } from '../target-predicates'
// 爬塔模式专属锦囊的响应处理器：注册表是模块级副作用，import 即生效
import { processAutoExecutePendingImpl, noteGainedHandCards } from './respond-batch'


/** 结束阶段技能结算后推进回合；仍有待响应技能时等待 */
export function advanceTurnGuarded(state: GameState): void {
    // 请君（吕伯奢）：设伏询问链还没走完就先不推进回合，等最后一个扣置结算完再进来
    if (lvbosheQingjunAdvance(state)) return
    // 赏誉②（SP许靖）：弃牌阶段 / 阵亡弃牌不走用牌路径，在这里补一次检查
    maybeXujingShangyuPass(state)
    if (state.pendingResponseQueue.length > 0) return
    advanceAfterTurn(state)
}




// 无懈可击窗口逻辑见 ./negate（供本文件与回合流程复用）

// ─────────────────────────────────────────────────────────────
// 武将通用工具
// ─────────────────────────────────────────────────────────────

/** 雄乱（张绣）：本回合不能使用或打出手牌 */
export function cannotUseHandCards(state: GameState, general: GeneralInstance): boolean {
    return general.handForbiddenTurn !== undefined
        && general.handForbiddenTurn === state.turnSerial
}


/** 装备区里牌的数量 */
export function equippedCount(general: GeneralInstance): number {
    return Object.values(general.equip).filter(Boolean).length
}


/**
 * 从谏（张绣）：当你成为目标数大于1的普通锦囊牌的目标时，
 * 你可以交给一名其他目标角色一张牌；若给出的牌为装备牌则摸两张，否则摸一张
 */
export function maybeCongjian(
    state: GameState,
    user: GeneralInstance,
    trickTargets: GeneralInstance[],
): void {
    const aliveTargets = trickTargets.filter((t) => t.alive)
    if (aliveTargets.length < 2) return
    const targetIdxs = aliveTargets.map((t) => state.generals.indexOf(t))
    for (const t of aliveTargets) {
        if (t === user) continue
        if (!hasSkill(t, 'zhangxiu_congjian')) continue
        if (t.hand.length === 0) continue
        const others = targetIdxs.filter((i) => i !== state.generals.indexOf(t))
        if (others.length === 0) continue
        askSkill(state, t, 'zhangxiu_congjian', '从谏',
            '交给一名其他目标角色一张牌：若为装备牌则你摸两张牌，否则摸一张牌',
            { zhangxiu_congjian_candidates: others })
        addLog(state, `【${getGeneralName(t)}】可发动【从谏】`)
    }
}


/**
 * 焚城（李儒）：从 order[pos] 起依次询问「弃置至少 need 张牌」或「受到2点火焰伤害」。
 * 每名角色结算完毕后 need 变为其上家因此弃置的牌数+1。
 */
export function pushFenchengStep(
    state: GameState,
    order: number[],
    pos: number,
    need: number,
    userIndex: number,
): void {
    let cursor = pos
    while (cursor < order.length) {
        const g = state.generals[order[cursor]]
        if (g && g.alive) break
        cursor++
    }
    if (cursor >= order.length) return
    const general = state.generals[order[cursor]]
    // 「弃置至少X张牌」弃的是牌，手牌与装备区都算；只看手牌会把「有装备没手牌」的角色误判成付不出
    const fcAvail = general.hand.length + Object.values(general.equip).filter((c) => !!c).length
    const options: PendingSkillOption[] = []
    if (fcAvail >= need) {
        options.push({ action: 'discard', label: `弃置至少${need}张牌` })
    } else {
        // 付不出就整项藏掉会让玩家以为【焚城】只有挨伤害一条路：列出、置灰、写明差几张
        options.push({
            action: 'discard',
            label: `弃置至少${need}张牌`,
            disabled: true,
            disabledReason: `你的牌不够${need}张（当前${fcAvail}张），无法支付`,
        })
    }
    options.push({ action: 'damage', label: '受到2点火焰伤害' })
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: order[cursor],
        context: {
            skillId: 'liru_fencheng',
            skillName: '焚城',
            description: fcAvail >= need
                ? `弃置至少${need}张牌，或受到2点火焰伤害`
                : `弃置至少${need}张牌（牌不足，无法支付），或受到2点火焰伤害`,
            options,
            liru_fencheng_order: order,
            liru_fencheng_pos: cursor + 1,
            liru_fencheng_need: need,
            liru_fencheng_userIndex: userIndex,
        },
    })
}


/**
 * 兴学（孙休）：令 picks[pos] 起的角色依次摸一张牌并将一张牌置于牌堆顶
 */
export function continueXingxue(
    state: GameState,
    ownerIndex: number,
    picks: number[],
    pos: number,
): void {
    let cursor = pos
    while (cursor < picks.length) {
        const g = state.generals[picks[cursor]]
        if (g && g.alive) break
        cursor++
    }
    if (cursor >= picks.length) {
        advanceTurnGuarded(state)
        return
    }
    const g = state.generals[picks[cursor]]
    const drawn = drawForGeneral(state, g, 1)
    g.hand.push(...drawn)
    addLog(state, `【${getGeneralName(g)}】因【兴学】摸了${drawn.length}张牌`)
    if (g.hand.length <= g.hp) {
        continueXingxue(state, ownerIndex, picks, cursor + 1)
        return
    }
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: picks[cursor],
        context: {
            skillId: 'sunxiu_xingxue',
            skillName: '兴学',
            description: '将一张牌置于牌堆顶',
            count: 1,
            mode: 'topdeck',
            sunxiu_xingxue_ownerIndex: ownerIndex,
            sunxiu_xingxue_picks: picks,
            sunxiu_xingxue_pos: cursor + 1,
        },
    })
}


/** 贞烈（王异）可响应的普通锦囊 */
export const ZHENLIE_TRICK_NAMES: Record<string, string> = {
    dismantle: '过河拆桥',
    steal: '顺手牵羊',
    duel: '决斗',
    fire_attack: '火攻',
    borrow_sword: '借刀杀人',
    iron_chain: '铁索连环',
}


/** 弃置某角色一张牌（优先装备，否则随机手牌） */
export function discardOneCardOf(state: GameState, victim: GeneralInstance): Card | undefined {
    const slot = (['weapon', 'armor', 'plus_horse', 'minus_horse'] as const).find(s => victim.equip[s])
    if (slot) {
        const card = victim.equip[slot]!
        clearEquipSlot(state, victim, slot)
        enterDiscardPile(state, card)
        maybeChunlaoPickup(state, victim, [card])
        triggerXiaoji(state, victim)
        triggerNishou(state, victim, card)
        maybeZongxuan(state, victim, [card])
        return card
    }
    if (victim.hand.length > 0) {
        const card = victim.hand.splice(randomInt(victim.hand.length), 1)[0]
        enterDiscardPile(state, card)
        maybeChunlaoPickup(state, victim, [card])
        maybeZongxuan(state, victim, [card])
        return card
    }
    return undefined
}


/**
 * 【无中生有】的摸牌数：
 * 统率三军 / 欢乐成双中，己方存活人数少于对方时额外摸 1 张；斗地主模式不适用。
 */
export function drawTwoCount(state: GameState, user: GeneralInstance): number {
    // 斗地主、4v4、血战到底都按经典牌面固定摸 2 张；血战“未提及部分沿用经典身份玩法”，不继承统率/欢乐成双的人少补偿
    if (state.mode === GameMode.DOUDIZHU || state.mode === GameMode.FOUR_VS_FOUR || state.mode === GameMode.BLOODY_BATTLE) return 2
    const myAlive = state.generals.filter(g => g.faction === user.faction && g.alive).length
    const oppAlive = state.generals.filter(g => g.faction !== user.faction && g.alive).length
    return oppAlive > myAlive ? 3 : 2
}


/** 执行被延迟的锦囊效果 */
/**
 * 处理无懈可击玩家响应
 */
/**
 * 无懈可击超时自动结算（服务端定时器调用）
 */
export function negateWindowTimeoutImpl(state: GameState): void {
    if (!state.negateWindow) return
    resolveNegateWindow(state)
}


/**
 * 穷途（闪张郃）：无懈窗口结算后收尾。
 * 自己视为使用的【无懈可击】生效 → 把被响应牌置于武将牌上；
 * 否则势力变更为魏，并获得武将牌上的所有牌。
 */
function resolveQiongtu(state: GameState, nw: NegateWindow): void {
    for (let idx = 0; idx < state.generals.length; idx++) {
        const general = state.generals[idx]
        if (!general.qiongtuPending) continue
        general.qiongtuPending = false
        const respondedId = general.qiongtuNegateCardId
        general.qiongtuNegateCardId = undefined
        if (!general.alive) continue
        const name = getGeneralName(general)
        if (nw.isCurrentlyNegated && nw.lastNegateByIdx === idx && nw.lastNegateBySkill === true) {
            // 只从弃牌堆取牌：判定区的延时锦囊仍由 continueDelayedTrickJudge 收尾
            const discardIdx = respondedId ? state.discard.findIndex(c => c.id === respondedId) : -1
            const card = discardIdx >= 0 ? state.discard.splice(discardIdx, 1)[0] : undefined
            if (card) {
                general.generalPile = general.generalPile ?? []
                general.generalPile.push(card)
                addLog(state, `【${name}】【穷途】的【无懈可击】生效，将${cardFullName(card)}置于武将牌上`)
            } else {
                addLog(state, `【${name}】【穷途】的【无懈可击】生效`)
            }
            continue
        }
        general.kingdomOverride = 'wei'
        const pile = general.generalPile ?? []
        if (pile.length > 0) {
            general.hand.push(...pile)
            general.generalPile = []
            addLog(state, `【${name}】【穷途】的【无懈可击】未生效，势力变更为魏并获得武将牌上的${pile.length}张牌`)
        } else {
            addLog(state, `【${name}】【穷途】的【无懈可击】未生效，势力变更为魏`)
        }
    }
}


/** 结算无懈可击窗口 */
export function resolveNegateWindow(state: GameState): void {
    const nw = state.negateWindow
    if (!nw) return

    state.negateWindow = undefined
    resolveQiongtu(state, nw)
    const queueChengqiNegateDraw = () => {
        const ownerIdx = nw.zhongyao_zu_chengqi_negate_drawOwner
        if (ownerIdx === undefined) return
        const owner = state.generals[ownerIdx]
        if (!owner?.alive) return
        const cands = state.generals
            .map((g, i) => (g.alive ? i : -1))
            .filter(i => i >= 0)
        if (cands.length === 0) return
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_CHOOSE_TARGET,
            targetGeneralIndex: ownerIdx,
            context: {
                skillId: 'zhongyao_zu_chengqi_draw', skillName: '承启',
                description: '此牌牌名字数等于 X：令一名角色摸一张牌',
                candidateIndices: cands,
            },
        })
    }

    // ── 延时锦囊判定前的无懈 ──
    if (nw.delayedTrickJudgeContext) {
        queueChengqiNegateDraw()
        continueDelayedTrickJudge(state, nw.delayedTrickJudgeContext, nw.isCurrentlyNegated)
        flushLonghunDiscardPrompts(state, nw.longhunDiscardPending)
        return
    }

    if (nw.isCurrentlyNegated) {
        // 忠勇（界周仓）：记下实际抵消此锦囊的牌（【无懈可击】等）
        if (nw.trickCardId && nw.lastNegateCardId) {
            const trickCard = findCardAnywhere(state, nw.trickCardId)
            const blockCard = findCardAnywhere(state, nw.lastNegateCardId)
            if (trickCard && blockCard) {
                const ids = trickCard.__zhongyongBlockCardIds ?? []
                if (!ids.includes(blockCard.id)) trickCard.__zhongyongBlockCardIds = [...ids, blockCard.id]
            }
        }
        // 锦囊被无懈
        const trickName = cardDisplayName({ name: nw.trickCardName })
        addLog(state, `【${trickName}】对【${nw.trickTargetName}】的效果被无懈可击抵消`)
        applyNegateCanceledHooks(state, nw)
        // 士则（族陈群 / 族陈泰）：使用牌首次被响应
        maybeShize(state, state.generals[nw.trickUserIndex])
        // 探乱（SP祝融）：被无懈抵消时“蛮后”同样视为未发动过
        maybeZhurongSpTanluanNegated(state, nw.trickUserIndex, nw.trickCardId)
        if (nw.hasFollowUpResponse) {
            // 移除后续的 AOE 响应（AOE_DODGE / AOE_ATTACK / HARVEST_PICK 等）
            state.pendingResponseQueue.shift()
        }
        // 调虎离山：当前目标被无懈后，仍要继续为下一个目标开无懈窗口
        if (nw.deferredEffect?.type === 'diaohu') {
            advanceDiaohuSequence(state, nw.deferredEffect, false)
        }
        // deferredEffect 不执行
    } else {
        // 锦囊生效
        if (nw.deferredEffect) {
            executeDeferredTrickEffect(state, nw.deferredEffect)
            // 谦雅是“成为目标后”的询问，应排在锦囊效果之前；延迟结算把效果询问
            // unshift 到了队首，这里把已入队的谦雅提回来
            const qianyaAsks = state.pendingResponseQueue.filter((p) =>
                p.type === ResponseType.SKILL_ACTIVATE_CONFIRM && pendingCtx(p).skillId === 'sunqian_qianya')
            if (qianyaAsks.length > 0) {
                state.pendingResponseQueue = [
                    ...qianyaAsks,
                    ...state.pendingResponseQueue.filter((p) => !qianyaAsks.includes(p)),
                ]
            }
        }
        // hasFollowUpResponse 的情况：不修改下一个 pending 的 needsNegate
        // processAutoExecutePending 会处理当前 pending 后，checkAndOpenNegateWindow 自然为下一个目标开窗口
    }

    // 同一张牌的额外结算（和衷 / 纷势 / 丰姿 / 狭策）：主窗口结算完再逐个激活后续窗口，各自仍可被无懈
    const chained = nw.chainedWindows
    if (chained && chained.length > 0 && !state.negateWindow) {
        const [next, ...rest] = chained
        if (nw.zhongyao_zu_chengqi_negate_drawOwner !== undefined && next.zhongyao_zu_chengqi_negate_drawOwner === undefined) {
            next.zhongyao_zu_chengqi_negate_drawOwner = nw.zhongyao_zu_chengqi_negate_drawOwner
        }
        if (nw.longhunDiscardPending && nw.longhunDiscardPending.length > 0) {
            next.longhunDiscardPending = [...(next.longhunDiscardPending ?? []), ...nw.longhunDiscardPending]
        }
        if (rest.length > 0) next.chainedWindows = [...(next.chainedWindows ?? []), ...rest]
        state.negateWindow = next
        addLog(state, `询问无懈可击...（${cardDisplayName({ name: next.trickCardName })} → ${next.trickTargetName}）`)
        return
    }
    queueChengqiNegateDraw()
    flushLonghunDiscardPrompts(state, nw.longhunDiscardPending)

    // 递归检查下一个 pending 是否也需要无懈
    checkAndOpenNegateWindow(state)
}


/**
 * 检查当前 pending response 是否需要无懈窗口（用于 AOE 延迟开窗口）。
 * 在每次广播前调用，确保 AOE 的每个目标都能被询问无懈。
 */
export function checkAndOpenNegateWindow(state: GameState): void {
    if (state.negateWindow) return  // 已有窗口
    const pending = state.pendingResponseQueue[0]
    if (!pending) return
    const ctx = pendingCtx(pending)
    if (!ctx?.needsNegate) return

    // 标记已处理，防止重复
    ctx.needsNegate = false

    // 打开无懈窗口
    const { trickCardName, sourceGeneralIndex } = ctx
    if (trickCardName === undefined || sourceGeneralIndex === undefined) return
    pushNegateCheck(
        state,
        trickCardName,
        sourceGeneralIndex,
        pending.targetGeneralIndex,
        ctx.trickTargetName ?? '',
        undefined,
        true,  // hasFollowUpResponse
        ctx.sourceCardId,
        ctx.unavoidable === true,
    )
}


// ─────────────────────────────────────────────────────────────
// 自动执行 pending response（无需用户交互）
// ─────────────────────────────────────────────────────────────

/**
 * 献图（界张松）代价：失去 1 点体力后继续该出牌阶段的收尾。
 * 失去体力可能触发濒死，此时把收尾排到濒死询问之后，等救援结算完再继续。
 */
export function resolveXiantuCost(state: GameState, user: GeneralInstance): void {
    if (user.alive) loseHp(state, user, 1)
    const active = getActiveGeneral(state)
    if (!active) return
    if (state.pendingResponseQueue.length > 0) {
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(active),
            context: {
                skillId: 'zhangsong_xiantu_resume',
                skillName: '献图',
                description: '献图结算完成，继续弃牌阶段',
                autoExecute: true,
            },
        })
        return
    }
    enterDiscardPhaseOrSkip(state, active)
}


/** 自动执行类 pending：按 skillId 查表，处理完即出队（两条路径共用） */
// ─────────────────────────────────────────────────────────────
// 通用技能判定（支持鬼才/缓释介入）
// ─────────────────────────────────────────────────────────────

// ─────────────────────────────────────────────────────────────

/**
 * 执行一次技能判定：翻牌 → 检查鬼才/缓释 → 结算或等待介入
 * @param extraContext 额外上下文信息，会存入 JUDGE_INTERVENE 的 context 中
 * @returns true 如果判定被介入者打断（需等待），false 如果判定已直接结算
 */
/** 洛神（甄姬/界甄姬）：结算生效后的判定牌，返回是否还能继续判定 */
/** 筑围（陆抗）：判定牌生效后，若为【杀】或伤害类锦囊牌，可选择获得之 */
export function checkZhuwei(state: GameState, general: GeneralInstance, judgeCard: Card): void {
    if (!general.alive || !hasSkill(general, 'lukang_zhuwei')) return
    if (!state.discard.includes(judgeCard)) return
    const isSlash = isSlashCard(judgeCard)
    const isDamageTrick = judgeCard.name === TrickCardName.DUEL
        || judgeCard.name === TrickCardName.FIRE_ATTACK
        || judgeCard.name === TrickCardName.BARBARIANS
        || judgeCard.name === TrickCardName.ARROWS
    if (!isSlash && !isDamageTrick) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId: 'lukang_zhuwei',
            skillName: '筑围',
            description: `获得判定牌${cardFullName(judgeCard)}`,
            lukang_zhuwei_cardId: judgeCard.id,
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【筑围】获得判定牌`)
}


/** 飞军（王平）结算：令目标交一张手牌，或弃置其一张装备牌 */
/** 旋风（凌统）：失去装备区的牌，或（界版）一次性失去至少两张牌后发动 */
export function triggerXuanfeng(
    state: GameState,
    general: GeneralInstance,
    discardPhase: boolean,
): void {
    if (!general.alive || !hasSkill(general, 'lingtong_xuanfeng')) return
    // 本次失去牌已由旋风处理过，同步差集检测不再重复询问
    markXuanfengBaseline(state, general)
    if (state.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'lingtong_xuanfeng')) return
    const candidates = state.generals
        .map((g, idx) => ({ g, idx }))
        .filter(({ g }) => g.alive && g !== general
            && (g.hand.length > 0 || Object.values(g.equip).some(Boolean)))
        .map(({ idx }) => idx)
    if (candidates.length === 0) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId: 'lingtong_xuanfeng',
            skillName: '旋风',
            description: '弃置任意名其他角色的共计至多两张牌',
            lingtong_xuanfeng_candidates: candidates,
            lingtong_xuanfeng_discardPhase: discardPhase,
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【旋风】`)
}


/**
 * 冲阵（SP赵云）：发动【龙胆】使用或打出一张手牌后，
 * 可获得对方一张手牌或对其造成1点伤害
 */
export function triggerChongzhen(
    state: GameState,
    owner: GeneralInstance,
    card: Card,
    opponentIndex: number,
): void {
    if (!owner.alive || !hasSkill(owner, 'zhaoyun_sp_chongzhen')) return
    if (!hasSkill(owner, 'zhaoyun_longdan')) return
    const opponent = state.generals[opponentIndex]
    if (!opponent?.alive || opponent === owner) return
    // 只有龙胆的两种转化（任意【杀】当【闪】、【闪】当【杀】）才算发动
    if (card.name !== BasicCardName.DODGE && !isSlashCard(card)) return
    if (state.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'zhaoyun_sp_chongzhen')) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(owner),
        context: {
            skillId: 'zhaoyun_sp_chongzhen',
            skillName: '冲阵',
            description: `发动【龙胆】使用了${cardFullName(card)}，选择一项`,
            options: [
                ...(opponent.hand.length > 0
                    ? [{ action: 'steal', label: `获得【${getGeneralName(opponent)}】一张手牌` }]
                    : []),
                { action: 'damage', label: `对【${getGeneralName(opponent)}】造成1点伤害` },
                { action: 'decline', label: '不发动' },
            ],
            zhaoyun_sp_chongzhen_opponentIndex: opponentIndex,
        },
    })
    addLog(state, `【${getGeneralName(owner)}】可发动【冲阵】`)
}


export const GOUDE_SLASH = 4

export const GOUDE_KINGDOM = 8

const GOUDE_ITEMS: { bit: number; label: string }[] = [
    { bit: GOUDE_SLASH, label: '视为使用一张【杀】' },
    { bit: GOUDE_DISCARD_HAND, label: '弃置一名角色的一张手牌' },
    { bit: GOUDE_DRAW, label: '摸一张牌' },
    { bit: GOUDE_KINGDOM, label: '变更势力' },
]


/** 苟得（孟达）：一名角色的回合结束时，执行一项本回合尚未被同势力角色执行过的项 */
export function triggerGoude(state: GameState, ending: GeneralInstance): void {
    for (const owner of state.generals) {
        if (!owner.alive || !hasSkill(owner, 'mengda_goude')) continue
        if (owner.goudeTurn !== state.turnSerial) continue
        const mask = owner.goudeMask ?? 0
        if (mask === 0) continue
        const options = GOUDE_ITEMS.filter(item => (mask & item.bit) === 0)
            .map(item => ({ action: String(item.bit), label: item.label }))
        if (options.length === 0) continue
        // 文本「可以」：列出放弃项（方案 A：带 options 的窗口没有放弃项会被判强制窗）
        options.push({ action: 'decline', label: '不发动' })
        if (state.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'mengda_goude')) continue
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(owner),
            context: {
                skillId: 'mengda_goude',
                skillName: '苟得',
                description: '本回合同势力角色已执行过摸牌/弃置手牌/视为使用【杀】/变更势力，选择一项未执行过的项执行',
                options,
                endPhaseSkill: true,
            },
        })
        addLog(state, `【${getGeneralName(ending)}】的回合结束时，【${getGeneralName(owner)}】可发动【苟得】`)
    }
}


// ── 带砺（罗宪）──────────────────────────────────────────────
/** 带砺：一名角色的回合结束时，若“带砺”牌数为偶数，可翻面，摸三张牌并展示之 */
export function triggerDaili(state: GameState, ending: GeneralInstance): void {
    for (const owner of state.generals) {
        if (!owner.alive || !hasSkill(owner, 'luoxian_daili')) continue
        const ids = owner.dailiCardIds ?? []
        const count = owner.hand.filter(c => ids.includes(c.id)).length
        // 0 张也是偶数（攻略：空手牌/0张带砺牌在回合结束时同样能翻面摸三）
        if (count % 2 !== 0) continue
        const ownerIdx = state.generals.indexOf(owner)
        if (state.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'luoxian_daili'
            && p.targetGeneralIndex === ownerIdx)) continue
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: ownerIdx,
            context: {
                skillId: 'luoxian_daili',
                skillName: '带砺',
                description: `你有${count}张“带砺”牌（偶数），可翻面，摸三张牌并展示之`,
                options: [
                    { action: 'flip', label: '翻面，摸三张牌并展示之' },
                    { action: 'decline', label: '不发动' },
                ],
                endPhaseSkill: true,
            },
        })
        addLog(state, `【${getGeneralName(ending)}】的回合结束时，【${getGeneralName(owner)}】可发动【带砺】`)
    }
}


// ── 逐日（谋姜维）──────────────────────────────────────────────
/**
 * 逐日（谋姜维）：一个阶段结束时，若手牌数于此阶段内变化过，可与一名其他角色拼点。
 * 引擎在阶段入口记录手牌数快照；阶段切换（或阶段本身结束）时比较快照与本阶段末的手牌数。
 */
export function maybeZhuri(state: GameState, general: GeneralInstance, closing = false): void {
    if (!general.alive || !hasSkill(general, 'jiangwei_mou_zhuri')) return
    if (general.zhuriTurn !== state.turnSerial) {
        general.zhuriTurn = state.turnSerial
        general.lostSkills = (general.lostSkills ?? []).filter(s => s !== 'jiangwei_mou_zhuri')
    }
    const key = currentPhaseKey(state)
    const snapHand = general.zhuriPhaseHand
    const snapIds = general.zhuriPhaseIds
    const snapKey = general.zhuriPhaseKey
    const handNow = general.hand.length
    const idsNow = general.hand.map(c => c.id).sort().join(',')
    const snapValid = snapKey !== undefined && snapHand !== undefined
    const ended = closing ? snapValid && snapKey === key : snapValid && snapKey !== key
    general.zhuriPhaseHand = handNow
    general.zhuriPhaseIds = idsNow
    general.zhuriPhaseKey = key
    // 「手牌数变化过」不是净变化：同阶段内又摸又弃回到原值时，牌名集合已经变了
    if (!ended || (snapHand === handNow && (snapIds ?? '') === idsNow)) return
    const candidates = state.generals
        .map((g, idx) => ({ g, idx }))
        .filter(({ g }) => g.alive && g !== general && g.hand.length > 0)
        .map(({ idx }) => idx)
    if (candidates.length === 0) return
    if (state.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'jiangwei_mou_zhuri')) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId: 'jiangwei_mou_zhuri',
            skillName: '逐日',
            description: '你本阶段的手牌数变化过：与一名其他角色拼点',
            candidateIndices: candidates,
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【逐日】`)
}


// ── 泥首（屈晃）後续结算 ──────────────────────────────────────────
/**
 * 泥首（屈晃）：交换选项在本阶段结束时才执行，由阶段切换处调用。
 */
export function resolveNishouPendingSwap(state: GameState, general: GeneralInstance): void {
    if (!general.nishouPendingSwap) return
    general.nishouPendingSwap = undefined
    if (!general.alive) return
    const others = state.generals.filter(g => g.alive && g !== general)
    if (others.length === 0) return
    const minHand = Math.min(...others.map(g => g.hand.length))
    const victim = others.find(g => g.hand.length === minHand)!
    const ownHand = general.hand
    general.hand = victim.hand
    victim.hand = ownHand
    addLog(state, `【${getGeneralName(general)}】【泥首】阶段结束，与【${getGeneralName(victim)}】交换手牌`)
}


/** 慨公：展示的牌与牌堆底等量张牌交换 */
export function applyKaigongSwap(
    state: GameState,
    owner: GeneralInstance,
    holder: GeneralInstance,
    cards: Card[],
    allowUse: boolean,
): void {
    const n = Math.min(cards.length, state.deck.length)
    if (n <= 0) return
    const taken = cards.slice(0, n)
    for (const c of taken) {
        const idx = holder.hand.indexOf(c)
        if (idx >= 0) holder.hand.splice(idx, 1)
    }
    const bottoms = state.deck.splice(state.deck.length - n, n)
    holder.hand.push(...bottoms)
    state.deck.push(...taken)
    owner.kaigongTurn = state.turnSerial
    addLog(state, `【${getGeneralName(owner)}】【慨公】将【${getGeneralName(holder)}】的${taken.map(c => cardFullName(c)).join('、')}与牌堆底${bottoms.length}张牌交换`)
    const suits = new Set(bottoms.map(c => c.suit))
    if (allowUse && suits.size >= 3) pushKaigongUse(state, owner, bottoms.map(c => c.id))
}


/** 慨公②：交换的牌至少三种花色时，可使用其中的一张 */
function pushKaigongUse(state: GameState, owner: GeneralInstance, cardIds: string[]): void {
    const usable = cardIds
        .map(id => owner.hand.find(c => c.id === id))
        .filter((c): c is Card => !!c)
    if (usable.length === 0) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(owner),
        context: {
            skillId: 'lidian_ji_kaigong_use',
            skillName: '慨公',
            description: '交换的牌包含至少三种花色，可使用其中一张（不计入次数限制）',
            options: [
                ...usable.map(c => ({ action: `use:${c.id}`, label: `使用${cardFullName(c)}` })),
                { action: 'decline', label: '放弃使用' },
            ],
        },
    })
}


// 新武将技能工具（陈宫 / 沮授 / 伏完）

/**
 * 智迟（陈宫）：回合外受到伤害后，本回合【杀】和普通锦囊牌对其无效
 * 免疫标识记录“受伤时的回合”（当时行动武将下标），当前回合一致才生效
 */
export function isZhichiImmune(state: GameState, target: GeneralInstance): boolean {
    if (!hasSkill(target, 'chengong_zhichi')) return false
    if (target.zhichiImmuneTurn === undefined) return false
    return target.zhichiImmuneTurn === state.activeGeneralIndex
}


/**
 * 伏骑（麹义）：与你距离为 1 的其他角色不能响应此牌。
 * 描述覆盖「【杀】或普通锦囊牌」，因此【决斗】/【南蛮入侵】/【万箭齐发】
 * 这类要求目标打出【杀】【闪】的结算也要被封锁。
 */
export function fuqiBlocksResponse(state: GameState, sourceIndex: number, targetIndex: number): boolean {
    const source = state.generals[sourceIndex]
    const target = state.generals[targetIndex]
    if (!source?.alive || !target?.alive || source === target) return false
    if (!hasSkill(source, 'quyi_fuqi')) return false
    return getAttackRange(source, target, state.generals).distance === 1
}


/**
 * 视为使用【决斗】时目标侧的限制，与 handleTrickCard 里 DUEL 分支的拒绝条件保持一致。
 * 离间用它把非法目标挡在付代价之前——离间产生的是无色【决斗】，【帷幕】不拦它。
 */
export function duelTargetBlockReason(
    state: GameState,
    source: GeneralInstance,
    target: GeneralInstance,
): string | undefined {
    if (target === source) return '不能成为【决斗】的目标'
    if (target.jianEImmuneThisTurn === true) {
        return `【${getGeneralName(target)}】发动【謇谔】，本回合不能成为牌的目标`
    }
    if (isZhichiImmune(state, target)) {
        return `【${getGeneralName(target)}】发动【智迟】，【决斗】对其无效`
    }
    if (kongchengBlocksTarget(target)) {
        return '目标发动【空城】，不能被【决斗】指定'
    }
    return undefined
}


/**
 * 激昂（孙策 / 界孙策）：当你使用或成为红色【杀】/【决斗】的目标后，你可以摸一张牌。
 * 「可以」由本人决定，引擎不代为摸牌。
 */
export function askJiang(state: GameState, general: GeneralInstance): void {
    if (!general.alive) return
    const jie = hasSkill(general, 'sunce_jie_jiang')
    if (!jie && !hasSkill(general, 'sunce_jiang')) return
    const selfIdx = state.generals.indexOf(general)
    if (state.pendingResponseQueue.some(p => p.type === ResponseType.SKILL_ACTIVATE_CONFIRM
        && p.targetGeneralIndex === selfIdx
        && ['sunce_jiang', 'sunce_jie_jiang'].includes(pendingCtx(p).skillId as string))) return
    askSkill(state, general, jie ? 'sunce_jie_jiang' : 'sunce_jiang', '激昂',
        '你使用或被指定为红色【杀】/【决斗】的目标：摸一张牌')
}


/**
 * 渐营（沮授）：出牌阶段内使用与上一张花色或点数相同的牌时可以摸一张牌
 * 上一张使用的牌记录在 lastUsedCard
 */
export function triggerJianying(state: GameState, general: GeneralInstance, card: Card): void {
    if (!hasSkill(general, 'jushou_jianying') && !hasSkill(general, 'jushou_jie_jianying')) return
    const prev = general.lastUsedCard
    general.lastUsedCard = { suit: card.suit, value: card.value }
    if (!prev) return
    const sameSuit = prev.suit === card.suit
    const sameValue = prev.value === card.value
    if (!sameSuit && !sameValue) return
    const reason = sameSuit && sameValue ? '花色与点数' : sameSuit ? '花色' : '点数'
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId: 'jushou_jianying',
            skillName: '渐营',
            description: `与上一张${reason}相同，是否摸一张牌`,
        },
    })
}


const xuanfengBaseline = new WeakMap<GameState, Map<number, { hand: Set<string>; equip: Set<string> }>>()


function xuanfengAreas(general: GeneralInstance): { hand: Set<string>; equip: Set<string> } {
    return {
        hand: new Set(general.hand.map(c => c.id)),
        equip: new Set(Object.values(general.equip).filter((c): c is Card => !!c).map(c => c.id)),
    }
}


/** 把旋风可观测的手牌/装备区记为基线（弃牌阶段已显式处理时调用，避免差集重复触发） */
function markXuanfengBaseline(state: GameState, general?: GeneralInstance): void {
    const baseline = xuanfengBaseline.get(state) ?? new Map()
    const targets = general ? [general] : state.generals
    for (const g of targets) baseline.set(state.generals.indexOf(g), xuanfengAreas(g))
    xuanfengBaseline.set(state, baseline)
}


/**
 * 旋风（凌统）的失去牌检测：装备区任意一张牌离开即触发；
 * 界凌统额外支持“一次性失去至少两张牌”。仅跟踪拥有旋风的角色，开销可忽略。
 */
function syncXuanfengLosses(state: GameState): void {
    const prev = xuanfengBaseline.get(state)
    const cur = new Map<number, { hand: Set<string>; equip: Set<string> }>()
    state.generals.forEach((g, i) => {
        if (g.alive && hasSkill(g, 'lingtong_xuanfeng')) cur.set(i, xuanfengAreas(g))
    })
    xuanfengBaseline.set(state, cur)
    if (!prev) return
    for (const [idx, area] of cur) {
        const before = prev.get(idx)
        if (!before) continue
        const owner = state.generals[idx]
        if (!owner?.alive) continue
        const lostEquip = [...before.equip].filter(id => !area.equip.has(id)).length
        const lostHand = [...before.hand].filter(id => !area.hand.has(id)).length
        const lost = lostEquip + lostHand
        if (lost === 0) continue
        const isJie = hasSkill(owner, 'lingtong_jie_xuanfeng')
        if (lostEquip > 0 || (isJie && lost >= 2)) triggerXuanfeng(state, owner, false)
    }
}


/**
 * 屯田（邓艾）的“回合外失去牌”统一检测。
 * 引擎里有上百处直接搬运手牌/装备的代码（使用、打出、被弃置、被拿走……），
 * 逐个挂钩容易漏，这里用动作前后的牌区差集判定。
 * @param activeIdx 这些失去牌发生在谁的回合：默认取当前行动者，由动作包装函数传入动作开始时的行动者，
 *                  否则“弃牌阶段弃牌后直接切换回合”会被误判成回合外失去牌
 */
export function syncCardLosses(state: GameState, activeIdx: number = state.activeGeneralIndex): void {
    const prev = tuntianBaseline.get(state)
    const cur = new Map<number, Set<string>>()
    state.generals.forEach((g, i) => {
        if (hasSkill(g, 'dengai_tuntian')) cur.set(i, cardAreaIds(g))
    })
    tuntianBaseline.set(state, cur)
    if (!prev) return
    for (const [idx, ids] of cur) {
        const before = prev.get(idx)
        if (!before) continue
        let lost = false
        for (const id of before) {
            if (!ids.has(id)) { lost = true; break }
        }
        if (lost) checkTuntian(state, state.generals[idx], undefined, activeIdx)
    }
}


const pileBaseline = new WeakMap<GameState, Set<string>>()


/**
 * 良姻（周妃）的“武将牌上的牌”变化检测：
 * 有牌被置于武将牌上（移出游戏）→ ①；有牌从武将牌上进入手牌区 → ②。
 * 屯田/陷嗣/屯田/醇醪/推锋/珠/荣/权 等所有标记牌都走这里，避免逐个技能漏挂。
 */
function syncPileChanges(state: GameState): void {
    const prev = pileBaseline.get(state)
    const cur = new Set<string>()
    for (const g of state.generals) {
        for (const c of g.generalPile ?? []) cur.add(c.id)
    }
    pileBaseline.set(state, cur)
    if (!prev) return
    let movedOut = false
    let returned = false
    for (const id of cur) {
        if (!prev.has(id)) { movedOut = true; break }
    }
    for (const id of prev) {
        if (cur.has(id)) continue
        if (state.generals.some(g => g.hand.some(c => c.id === id))) {
            returned = true
            break
        }
    }
    if (movedOut) triggerLiangyin(state, 'out')
    if (returned) triggerLiangyin(state, 'in')
}


const panqinHandBaseline = new WeakMap<GameState, Map<number, Set<string>>>()


/**
 * 叛侵（SP孟获）：记录出牌阶段内本人弃置的牌。
 * 弃牌的入口遍布各技能，这里用动作前后的牌区差集补齐，只认“失去且已进弃牌堆”的牌。
 */
function notePanqinDiscards(state: GameState): void {
    const prev = panqinHandBaseline.get(state)
    const cur = new Map<number, Set<string>>()
    state.generals.forEach((g, i) => cur.set(i, cardAreaIds(g)))
    panqinHandBaseline.set(state, cur)
    if (!prev || state.turnPhase !== TurnPhase.ACTION) return
    const activeIdx = state.activeGeneralIndex
    const owner = state.generals[activeIdx]
    if (!owner?.panqinOwned) return
    const before = prev.get(activeIdx)
    const after = cur.get(activeIdx)
    if (!before || !after) return
    const lost = [...before].filter(id => !after.has(id) && state.discard.some(c => c.id === id))
    if (lost.length === 0) return
    if (owner.panqinPhaseKey !== 'action') {
        owner.panqinPhaseKey = 'action'
        owner.panqinDiscardIds = []
        owner.panqinAskedPhase = undefined
    }
    owner.panqinDiscardIds = [...new Set([...(owner.panqinDiscardIds ?? []), ...lost])]
}


const shouchengHandIds = new WeakMap<GameState, Map<number, Set<string>>>()


/** 守成（蒋琬-竞）：角色于其出牌阶段外失去最后的手牌时，可令其摸一张牌 */
function maybeShouchengLosses(state: GameState): void {
    const prev = shouchengHandIds.get(state)
    const cur = new Map<number, Set<string>>()
    state.generals.forEach((g, i) => cur.set(i, new Set(g.hand.map(c => c.id))))
    shouchengHandIds.set(state, cur)
    if (!prev) return
    for (const [idx, ids] of cur) {
        const before = prev.get(idx)
        if (!before || before.size === 0 || ids.size > 0) continue
        const victim = state.generals[idx]
        if (!victim?.alive) continue
        if (state.activeGeneralIndex === idx && state.turnPhase === TurnPhase.ACTION) continue
        for (const jw of state.generals) {
            if (!jw.alive || !hasSkill(jw, 'jiangwan_jing_shoucheng')) continue
            const jwIdx = state.generals.indexOf(jw)
            if (state.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'jiangwan_jing_shoucheng'
                && p.targetGeneralIndex === jwIdx
                && pendingCtx(p).jiangwan_jing_shoucheng_targetIndex === idx)) continue
            state.pendingResponseQueue.push({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: jwIdx,
                context: {
                    skillId: 'jiangwan_jing_shoucheng',
                    skillName: '守成',
                    description: `【${getGeneralName(victim)}】于其出牌阶段外失去了最后的手牌，令其摸一张牌？`,
                    options: [
                        { action: 'confirm', label: '发动' },
                        { action: 'decline', label: '不发动' },
                    ],
                    jiangwan_jing_shoucheng_targetIndex: idx,
                },
            })
            addLog(state, `【${getGeneralName(jw)}】可发动【守成】`)
        }
    }
}


const shangshiHandIds = new WeakMap<GameState, Map<number, Set<string>>>()


/**
 * 伤逝（界张春华）的兜底检测：失去手牌的入口很多（拆牌、顺牌、弃置、交给……），
 * 这里用动作前后的手牌差集补齐，明确的手牌减少询问（弃牌阶段、翦灭）已在队列里时不重复追加。
 */
function maybeShangshiHandLosses(state: GameState): void {
    const prev = shangshiHandIds.get(state)
    const cur = new Map<number, Set<string>>()
    state.generals.forEach((g, i) => {
        if (g.alive) cur.set(i, new Set(g.hand.map(c => c.id)))
    })
    shangshiHandIds.set(state, cur)
    if (!prev) return
    for (const [idx, ids] of cur) {
        const before = prev.get(idx)
        if (!before || before.size === 0) continue
        let lost = false
        for (const id of before) {
            if (!ids.has(id)) {
                lost = true
                break
            }
        }
        if (!lost) continue
        const owner = state.generals[idx]
        if (owner?.alive) maybeShangshi(state, owner)
    }
}


const zoneCardsBaseline = new WeakMap<GameState, Set<string>>()

/**
 * 中央区兜底标记：上一轮同步时还在角色区域（手牌/装备区/判定区/武将牌上）的牌，
 * 本回合若出现在弃牌堆中且不是装备替换，视为因使用/打出/弃置/判定离场 → 中央区。
 * 主要覆盖技能内部直接 `enterDiscardPile(state, )` 的路径；核心弃置原语另有显式标记。
 */
function noteCentralZoneEntries(state: GameState): void {
    const cur = new Set<string>()
    for (const g of state.generals) {
        for (const c of g.hand) cur.add(c.id)
        for (const c of Object.values(g.equip)) if (c) cur.add(c.id)
        for (const c of g.judgeZone) cur.add(c.id)
        if (g.generalPile) for (const c of g.generalPile) cur.add(c.id)
    }
    const prev = zoneCardsBaseline.get(state)
    zoneCardsBaseline.set(state, cur)
    if (!prev) return
    for (const card of state.discard) {
        if (card.centralTurn === (state.turnSerial ?? 0)) continue
        if (card.replacedEquipTurn === state.turnSerial) continue
        if (prev.has(card.id) && !cur.has(card.id)) markCentralCard(state, card)
    }
}

const discardTurnBaseline = new WeakMap<GameState, Set<string>>()


/**
 * 给本回合新进入弃牌堆的牌打上回合标记（俭衣）。
 * 装备替换由 pushReplacedEquip 单独标记，不计入“因弃置”。
 */
function noteDiscardTurns(state: GameState): void {
    const prev = discardTurnBaseline.get(state)
    const cur = new Set(state.discard.map(c => c.id))
    discardTurnBaseline.set(state, cur)
    if (!prev) return
    const fresh: Card[] = []
    for (const card of state.discard) {
        if (prev.has(card.id)) continue
        fresh.push(card)
        if (card.replacedEquipTurn === state.turnSerial) continue
        card.discardTurn = state.turnSerial
    }
    if (fresh.length === 0) return
    maybeZhenbianDiscards(state, fresh)
    maybeBaoxiDiscards(state, fresh)
    maybeXinchuanDiscards(state, fresh)
    // 流转（刘巴）：本回合被标记的牌进入弃牌堆后回收；铸币（刘巴）：方块牌因弃置进弃牌堆后置顶【无中生有】
    maybeLiubaLiuzhuanCapture(state, fresh)
    maybeLiubaZhubi(state, fresh)
}


export function syncCardState(state: GameState, activeIdx: number = state.activeGeneralIndex): void {
    // 影：进入弃牌堆后销毁（游戏外无限供应，不回到任何牌堆）
    if (state.discard.some(c => c.isShadow)) state.discard = state.discard.filter(c => !c.isShadow)
    // 逐武将计量放在最前：要在 noteGainedHandCards 消费摸牌归属之前读牌堆来源
    syncGeneralMetrics(state, activeIdx)
    syncCardLosses(state, activeIdx)
    // 毒（加强版牌堆）：正面失去【毒】→ 获得一枚“毒”标记（由 poison-skills 登记在钩子里）
    runCardStateSyncHooks(state)
    syncXuanfengLosses(state)
    syncCardLossCounts(state)
    // 果毅（SP罗宪）：本回合失去过的牌类型数
    syncGuoyiLostKinds(state)
    // 弘德（步骘）：一次性获得或失去至少两张牌后可令一名角色摸一张
    maybeBuzhiHongde(state)
    // 军屯（SP邓艾）：累计失去手牌 / 装备达到阈值后调整摸牌数、加上限并封本回合
    maybeJuntun(state)
    // 逐北（闪陆逊）：本回合打空手牌的记账
    noteHandEmptied(state)
    maybeShouchengLosses(state)
    syncPileChanges(state)
    maybeFenjiLosses(state, activeIdx)
    maybeHezhong(state)
    maybeQiejian(state)
    noteGainedHandCards(state)
    notePanqinDiscards(state)
    noteCentralZoneEntries(state)
    noteDiscardTurns(state)
    // 进趋（界王基）：给本回合新进弃牌堆的牌补上弃置者，供“弃置过非伤害牌的角色”判定
    syncWangjiJieDiscardOwners(state)
    // 截路（谋朱然）：观察本回合下一张进入弃牌堆的牌
    maybeJieluDiscard(state)
    // 暮往（谋沮授）：基本牌/普通锦囊首次进入弃牌堆后收回
    maybeMuwang(state)
    // 泽烈（族陆郁生 / 族陆景 / 族陆康）：同族角色失去场上最后一张牌
    maybeZelie(state)
    // 去惑（族杨修 / 族杨众 / 族杨赐 / 族杨彪）
    maybeQuhuo(state)
    // 间难（族杨彪）：失去所有间难牌或最后手牌
    runGeneralTriggerHooks(state)
    // 卑势（族荀谌）：首次三恇点名的角色失去最后的手牌
    maybeBeishi(state)
    // 伤逝（界张春华）：任何手牌减少都补一次询问
    maybeShangshiHandLosses(state)
    // 潜龙（SP曹髦）：获得牌时获得“决”
    syncQianlongCardGains(state)
    // 怀远（羊祜）：失去“绥”时
    maybeHuaiyuanLosses(state)
}


const cardLossBaseline = new WeakMap<GameState, Map<number, Set<string>>>()
const basicLossBaseline = new WeakMap<GameState, Map<number, Set<string>>>()

/** 跨线程导出「本回合失去牌」的差集基线（否则导入后第一拍只重建基线，漏计一次失去） */
export function exportCardLossBaselines(state: GameState): {
    cardLoss: Array<[number, string[]]>
    basicLoss: Array<[number, string[]]>
} {
    const pack = (map: Map<number, Set<string>> | undefined) =>
        [...(map ?? new Map<number, Set<string>>())].map(([idx, ids]): [number, string[]] => [idx, [...ids]])
    return {
        cardLoss: pack(cardLossBaseline.get(state)),
        basicLoss: pack(basicLossBaseline.get(state)),
    }
}

export function importCardLossBaselines(state: GameState, data: {
    cardLoss: Array<[number, string[]]>
    basicLoss: Array<[number, string[]]>
} | null | undefined): void {
    if (!data) return
    const toMap = (rows: Array<[number, string[]]>) =>
        new Map<number, Set<string>>(rows.map(([idx, ids]) => [idx, new Set(ids)]))
    cardLossBaseline.set(state, toMap(data.cardLoss))
    basicLossBaseline.set(state, toMap(data.basicLoss))
}


/**
 * 定品（势陈群）：“本回合失去牌最多”的统计。
 * 用动作前后的手牌 + 装备差集判定，覆盖使用、弃置、被获得、被拿走等全部入口；
 * 装备牌从手牌置入自己的装备区时仍在集合内，不算失去牌。
 * 同一份差集也记录“本回合新失去的基本牌张数”，供共护（乐綝）消费。
 */
function syncCardLossCounts(state: GameState): void {
    const needed = state.generals.some(g => g.alive
        && (hasSkill(g, 'chenqun_shi_dingpin') || hasSkill(g, 'lechen_gonghu') || hasSkill(g, 'guojia_sp_xianmou')))
    if (!needed) {
        cardLossBaseline.delete(state)
        basicLossBaseline.delete(state)
        return
    }
    const cur = new Map<number, Set<string>>()
    const curBasic = new Map<number, Set<string>>()
    state.generals.forEach((g, i) => {
        const ids = new Set<string>(g.hand.map(c => c.id))
        const basics = new Set<string>()
        for (const c of g.hand) if (c.category === CardCategory.BASIC) basics.add(c.id)
        for (const c of Object.values(g.equip)) {
            if (!c) continue
            ids.add(c.id)
            if (c.category === CardCategory.BASIC) basics.add(c.id)
        }
        cur.set(i, ids)
        curBasic.set(i, basics)
    })
    const prev = cardLossBaseline.get(state)
    const prevBasic = basicLossBaseline.get(state)
    cardLossBaseline.set(state, cur)
    basicLossBaseline.set(state, curBasic)
    if (!prev) return
    for (const [idx, ids] of cur) {
        const before = prev.get(idx)
        if (!before) continue
        const lost = [...before].filter(id => !ids.has(id)).length
        if (lost > 0) {
            const g = state.generals[idx]
            noteCardLoss(state, g, lost)
            const beforeBasic = prevBasic?.get(idx)
            const lostBasic = beforeBasic
                ? [...beforeBasic].filter(id => !ids.has(id)).length : 0
            if (lostBasic > 0 && g.alive && hasSkill(g, 'lechen_gonghu')) {
                g.lechenBasicLossPending = (g.lechenBasicLossPending ?? 0) + lostBasic
            }
        }
    }
}


const fenjiHandIds = new WeakMap<GameState, Map<number, Set<string>>>()


function maybeFenjiLosses(state: GameState, activeIdx: number): void {
    const prev = fenjiHandIds.get(state)
    const cur = new Map<number, Set<string>>()
    state.generals.forEach((g, i) => cur.set(i, new Set(g.hand.map(c => c.id))))
    fenjiHandIds.set(state, cur)
    if (!prev) return
    const source = state.generals[activeIdx]
    if (!source?.alive) return
    const activeLoss = fenjiActiveLoss.get(state)
    for (const [idx, ids] of cur) {
        const before = prev.get(idx)
        if (!before) continue
        const lostIds = [...before].filter(id => !ids.has(id))
        const active = activeLoss?.get(idx) ?? 0
        if (activeLoss && active > 0) activeLoss.set(idx, 0)
        if (lostIds.length === 0) continue
        const victim = state.generals[idx]
        if (!victim?.alive || victim === source) continue
        // 主动使用/弃置的部分扣除，其余（被弃置、被获得…）都算失去手牌
        if (active >= lostIds.length) continue
        if (!state.generals.some(g => g.alive && g !== victim && hasSkill(g, 'zhoutai_fenji') && g.hp > 1)) continue
        triggerFenji(state, victim, source)
    }
}


const hezhongHandCount = new WeakMap<GameState, Map<number, number>>()


/**
 * 和衷（费祎）：手牌数变化为 1 后，可展示之并摸一张牌。
 * 手牌变化的入口太多（摸、拿、给、弃……），这里同屯田一样用动作前后的数值差集判定：
 * 每个动作结束都会调一次 syncCardState，首次记录只作基线不触发。
 */
function maybeHezhong(state: GameState): void {
    const prev = hezhongHandCount.get(state) ?? new Map<number, number>()
    const cur = new Map<number, number>()
    state.generals.forEach((g, i) => {
        if (hasSkill(g, 'feiyi_hezhong')) cur.set(i, g.hand.length)
    })
    hezhongHandCount.set(state, cur)
    for (const [idx, count] of cur) {
        if (!prev.has(idx) || prev.get(idx) === 1) continue
        if (count !== 1) continue
        const owner = state.generals[idx]
        if (!owner?.alive) continue
        if (owner.skillsUsedThisTurn.includes('feiyi_hezhong_ask')) continue
        owner.skillsUsedThisTurn.push('feiyi_hezhong_ask')
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: idx,
            context: {
                skillId: 'feiyi_hezhong', skillName: '和衷',
                description: '手牌数变化为1：展示这张牌并摸一张牌',
            },
        })
        addLog(state, `【${getGeneralName(owner)}】可发动【和衷】`)
    }
}


const qiejianHandCount = new WeakMap<GameState, Map<number, number>>()


/**
 * 切谏（屈晃）：一名角色失去最后的手牌后，屈晃可与其各摸一张牌，
 * 然后弃置场上一张牌，或本轮不能对该角色再发动此技能。
 */
function maybeQiejian(state: GameState): void {
    const prev = qiejianHandCount.get(state)
    const cur = new Map<number, number>()
    state.generals.forEach((g, i) => cur.set(i, g.hand.length))
    qiejianHandCount.set(state, cur)
    if (!prev) return
    for (const [idx, count] of cur) {
        const before = prev.get(idx)
        if (before === undefined || before === 0 || count !== 0) continue
        const victim = state.generals[idx]
        if (!victim?.alive) continue
        for (const owner of state.generals) {
            if (!owner.alive || !hasSkill(owner, 'quhuang_qiejian')) continue
            if (owner.qiejianRound === currentRound(state)
                && (owner.qiejianForbidden ?? []).includes(idx)) continue
            const ownerIdx = state.generals.indexOf(owner)
            if (state.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'quhuang_qiejian'
                && p.targetGeneralIndex === ownerIdx)) continue
            state.pendingResponseQueue.push({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: ownerIdx,
                context: {
                    skillId: 'quhuang_qiejian',
                    skillName: '切谏',
                    description: `【${getGeneralName(victim)}】失去了最后的手牌：与其各摸一张牌`,
                    quhuang_qiejian_targetIndex: idx,
                },
            })
            addLog(state, `【${getGeneralName(owner)}】可发动【切谏】`)
        }
    }
}


/** 奋激（周泰）：一名角色被另一名角色弃置或获得而失去手牌后，可失去1点体力令其摸两张 */
const fenjiLastKey = new WeakMap<GameState, string>()


export function triggerFenji(state: GameState, victim: GeneralInstance, source: GeneralInstance): void {
    if (victim === source) return
    const dedupeKey = `${state.turnSerial}:${state.generals.indexOf(victim)}`
    if (fenjiLastKey.get(state) === dedupeKey) return
    fenjiLastKey.set(state, dedupeKey)
    for (const zt of state.generals) {
        if (!zt.alive || zt === victim || zt === source) continue
        if (!hasSkill(zt, 'zhoutai_fenji')) continue
        if (zt.hp <= 1) continue
        if (state.deck.length === 0) continue
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(zt),
            context: {
                skillId: 'zhoutai_fenji',
                skillName: '奋激',
                description: `失去1点体力，令【${getGeneralName(victim)}】摸两张牌`,
                zhoutai_fenji_victimIndex: state.generals.indexOf(victim),
            },
        })
        addLog(state, `【${getGeneralName(zt)}】可发动【奋激】`)
    }
}


/** 乱武②（界贾诩）：所有结算结束后，可视为使用一张无距离限制的【杀】 */
function maybeLuanwuExtraSlash(state: GameState, userIdx: number): void {
    const user = state.generals[userIdx]
    if (!user?.alive || user.generalId !== 'jiaxu_jie') return
    const candidateIndices = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== userIdx)
        .map(({ i }) => i)
    if (candidateIndices.length === 0) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_LUANWU_EXTRA_SLASH,
        targetGeneralIndex: userIdx,
        context: {
            skillId: 'jiaxu_luanwu', skillName: '乱武',
            candidateIndices,
            description: '是否视为使用一张无距离限制的【杀】？',
        },
    })
    addLog(state, `【${getGeneralName(user)}】【乱武】结算结束，可视为使用一张无距离限制的【杀】`)
}


// ─────────────────────────────────────────────────────────────
// 方向选择工具
// ─────────────────────────────────────────────────────────────

/** 找出距离某角色最近的所有其他存活角色的 index 列表（用于乱武） */
export function findNearestTargets(state: GameState, general: GeneralInstance): number[] {
    const others = state.generals.filter(g => g.alive && g !== general)
    if (others.length === 0) return []
    let minDist = Infinity
    for (const o of others) {
        const d = getAttackRange(general, o, state.generals).distance
        if (d < minDist) minDist = d
    }
    return others
        .filter(o => getAttackRange(general, o, state.generals).distance === minDist)
        .map(o => state.generals.indexOf(o))
}


/** 良姻（周妃）：有牌移出游戏 / 游戏外的牌进入手牌区 */
export function triggerLiangyin(state: GameState, kind: 'out' | 'in'): void {
    for (const g of state.generals) {
        if (!g.alive || !hasSkill(g, 'zhoufei_liangyin')) continue
        const key = kind === 'out' ? 'zhoufei_liangyin_out' : 'zhoufei_liangyin_in'
        if (g.skillsUsedThisTurn.includes(key)) continue
        // 同一动作里可能既被技能直接调用又被牌区差集命中，已在队列中就不再重复询问
        if (state.pendingResponseQueue.some(p => pendingCtx(p).skillId === key
            && p.targetGeneralIndex === state.generals.indexOf(g))) continue
        if (kind === 'out') {
            const selfIdx = state.generals.indexOf(g)
            const cands = state.generals
                .map((o, i) => ({ o, i }))
                .filter(({ o, i }) => o.alive && i !== selfIdx && o.hand.length > g.hand.length)
                .map(({ i }) => i)
            if (cands.length === 0) continue
            askChooseTarget(state, g, key, '良姻', '令一名手牌数大于你的其他角色摸一张牌', cands)
        } else {
            const selfIdx = state.generals.indexOf(g)
            const cands = state.generals
                .map((o, i) => ({ o, i }))
                .filter(({ o, i }) => o.alive && i !== selfIdx && o.hand.length < g.hand.length)
                .map(({ i }) => i)
            if (cands.length === 0) continue
            askChooseTarget(state, g, key, '良姻', '令一名手牌数小于你的其他角色弃置一张牌', cands)
        }
    }
}


export function processAutoExecutePending(state: GameState): void {
    const activeBefore = state.activeGeneralIndex
    processAutoExecutePendingImpl(state)
    syncCardState(state, activeBefore)
    resumeLuanwuIfIdle(state)
}


/**
 * 乱武（贾诩）：等上一名角色的【杀】结算（出闪 / 伤害 / 濒死）全部完成、
 * 队列空下来之后，再创建下一名角色的询问
 */
export function resumeLuanwuIfIdle(state: GameState): void {
    const scheduled = state.pendingLuanwu
    if (!scheduled) return
    if (state.pendingResponseQueue.length > 0 || state.negateWindow) return
    state.pendingLuanwu = undefined
    const remaining = scheduled.jiaxu_luanwu_remainingIndices
    while (remaining.length > 0 && !checkGameOver(state).over) {
        const nextIdx = remaining.shift()!
        const nextGeneral = state.generals[nextIdx]
        if (!nextGeneral?.alive) continue
        const nextNearest = findNearestTargets(state, nextGeneral)
        if (nextNearest.length === 0) continue
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_LUANWU_RESPONSE,
            targetGeneralIndex: nextIdx,
            context: {
                skillId: 'jiaxu_luanwu',
                jiaxu_luanwu_userIndex: scheduled.jiaxu_luanwu_userIndex,
                jiaxu_luanwu_remainingIndices: remaining,
                jiaxu_luanwu_nearestIndices: nextNearest,
                // 同首名角色：最近有多人时先点目标再确认出杀
                targetSelectOnRespond: true,
                targetCandidates: nextNearest,
            },
        })
        const nearestNames = nextNearest.map((i: number) => getGeneralName(state.generals[i])).join('、')
        addLog(state, `【${getGeneralName(nextGeneral)}】：距离最近的角色为【${nearestNames}】，请出【杀】或放弃（失去1血）`)
        return
    }
    maybeLuanwuExtraSlash(state, scheduled.jiaxu_luanwu_userIndex)
}


/** 怀远①：失去“绥”后，令一名角色执行一项 */
function askHuaiyuanTarget(state: GameState, owner: GeneralInstance): void {
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive)
        .map(({ i }) => i)
    if (candidates.length === 0) return
    askChooseTarget(state, owner, 'yanghu_huaiyuan_target', '怀远',
        '你失去了一张“绥”：令一名角色执行一项（手牌上限+1 / 攻击范围+1 / 摸一张牌）', candidates)
    addLog(state, `【${getGeneralName(owner)}】【怀远】失去“绥”，选择一名角色`)
}


/** 怀远：用牌区差集检测离开手牌的“绥” */
export function maybeHuaiyuanLosses(state: GameState): void {
    for (const owner of state.generals) {
        const sui = owner.huaiyuanSui
        if (!sui || sui.length === 0) continue
        const handIds = new Set(owner.hand.map((c) => c.id))
        const lost = sui.filter((id) => !handIds.has(id))
        if (lost.length === 0) continue
        owner.huaiyuanSui = sui.filter((id) => handIds.has(id))
        if (!owner.alive || !hasSkill(owner, 'yanghu_huaiyuan')) continue
        // 每失去一张“绥”各触发一次
        for (let i = 0; i < lost.length; i++) askHuaiyuanTarget(state, owner)
    }
}


// ── 士则（族陈群 / 族陈泰）──

export function applyShize(state: GameState, owner: GeneralInstance, targetIdx: number): void {
    const target = state.generals[targetIdx]
    if (!target?.alive) return
    target.shizeBonus = (target.shizeBonus ?? 0) + 1
    addLog(state, `【${getGeneralName(owner)}】【士则】令【${getGeneralName(target)}】攻击范围+1（${target.shizeBonus}），直到其下次受到伤害`)
}


export function maybeShize(state: GameState, user: GeneralInstance | null | undefined): void {
    if (!user?.alive || !hasSkill(user, 'chen_zu_shize')) return
    if (state.activeGeneralIndex !== state.generals.indexOf(user)) return
    if (user.shizeTurn === state.turnSerial) return
    const candidates = state.generals
        .map((g, idx) => ({ g, idx }))
        .filter(({ g }) => g.alive && sameClan(g, user))
        .map(({ idx }) => idx)
    if (candidates.length === 0) return
    user.shizeTurn = state.turnSerial
    if (candidates.length === 1) {
        applyShize(state, user, candidates[0])
        return
    }
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(user),
        context: {
            skillId: 'chen_zu_shize',
            skillName: '士则',
            mandatory: true,
            description: '令一名同族角色攻击范围+1，直到其下次受到伤害',
            options: candidates.map(idx => ({
                action: `shize_${idx}`,
                label: `令【${getGeneralName(state.generals[idx])}】攻击范围+1`,
            })),
        },
    })
}


/** 泽烈：同族角色失去场上最后一张牌后，令一名角色下次摸牌后额外摸一张 */
function maybeZelie(state: GameState): void {
    for (const g of state.generals) {
        const field = equipCardsOf(g).length + g.judgeZone.length
        const prev = g.fieldCardCount ?? field
        if (prev > 0 && field === 0) {
            // 文本没有“每回合限一次”：同族角色（含自己）失去场上最后一张牌后都可以发动
            const owner = state.generals.find(o => o.alive && !!clanSkillIdOf(o, '_zelie')
                && sameClan(o, g))
            if (owner) {
                const zelieId = clanSkillIdOf(owner, '_zelie') ?? 'lu_zu_zelie'
                owner.zelieTurn = state.turnSerial
                const options = state.generals
                    .map((t, idx) => ({ t, idx }))
                    .filter(({ t }) => t.alive)
                    .flatMap(({ t, idx }) => ([
                        {
                            action: `zelie_${idx}_draw`,
                            label: `令【${getGeneralName(t)}】下次摸牌后额外摸一张`,
                        },
                        {
                            action: `zelie_${idx}_discard`,
                            label: `令【${getGeneralName(t)}】下次弃牌后额外弃一张`,
                        },
                    ]))
                options.push({ action: 'decline', label: '不发动' })
                state.pendingResponseQueue.push({
                    type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                    targetGeneralIndex: state.generals.indexOf(owner),
                    context: { skillId: zelieId, skillName: '泽烈',
                        description: `【${getGeneralName(g)}】失去场上最后一张牌`, options },
                })
            }
        }
        g.fieldCardCount = field
    }
}


/**
 * 泽烈：本回合「下一次弃牌后额外弃一张」的兑现。
 * 标记由响应里挂（`zeliePenaltyTurn`），这里在弃置批次钩子上补弃一张；
 * 先清标记再弃，第二次进钩子不会递归。
 */
registerDiscardBatchHook((state, general) => {
    if (!general.alive) return
    if (general.zeliePenaltyTurn === undefined || general.zeliePenaltyTurn !== state.turnSerial) return
    general.zeliePenaltyTurn = undefined
    // 额外弃哪一张由本人自己挑（原来自动弃最便宜的）
    if (!pushPickOwnCardAsk(state, general, {
        skillId: 'zelie_extra_discard',
        skillName: '泽烈',
        description: '【泽烈】弃牌后额外弃置一张牌',
        count: 1,
    })) return
})

registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'zelie_extra_discard', ((state, general, pending, data) => {
    const picked = takePickedCardIds(general, pending, data)
    if ('error' in picked) return picked
    state.pendingResponseQueue.shift()
    for (const id of picked.ids) removeCardFromHandOrEquip(state, general, id)
    addLog(state, `【${getGeneralName(general)}】【泽烈】弃牌后额外弃置${picked.ids.length}张牌`)
}) as ResponseHandler)


/** 去惑：每回合第一次非使用/打出/弃置地失去【酒】或装备牌后，令同族角色回复1点体力 */
const quhuoBaseline = new WeakMap<GameState, Map<number, Card[]>>()
/** 每名角色当前拥有的去惑技能 id（新武将用不同 skill id 时按后缀取） */
const quhuoSkillIds = new WeakMap<GameState, Map<number, string>>()


function maybeQuhuo(state: GameState): void {
    const prev = quhuoBaseline.get(state)
    const cur = new Map<number, Card[]>()
    const ids = new Map<number, string>()
    state.generals.forEach((g, i) => {
        const sid = clanSkillIdOf(g, '_quhuo')
        if (sid) { cur.set(i, g.hand.map(c => c)); ids.set(i, sid) }
    })
    quhuoBaseline.set(state, cur)
    quhuoSkillIds.set(state, ids)
    if (!prev) return
    for (const [idx, cards] of cur) {
        const before = prev.get(idx)
        if (!before) continue
        const g = state.generals[idx]
        if (!g.alive || g.quhuoTurn === state.turnSerial) continue
        const curIds = new Set(cards.map(c => c.id))
        const lost = before.find(c => !curIds.has(c.id)
            && !state.discard.some(d => d.id === c.id)
            // 「使用装备牌」也是使用：牌只是从手牌挪进了自己的装备区，不算去惑的触发条件
            && !Object.values(g.equip).some(e => e?.id === c.id)
            && (c.name === BasicCardName.WINE || c.category === CardCategory.EQUIPMENT))
        if (!lost) continue
        g.quhuoTurn = state.turnSerial
        const options = state.generals
            .map((t, i) => ({ t, i }))
            .filter(({ t }) => t.alive && sameClan(t, g))
            .map(({ i }) => ({ action: `quhuo_${i}`, label: `令【${getGeneralName(state.generals[i])}】回复1点体力` }))
        if (options.length === 0) continue
        options.push({ action: 'decline', label: '不发动' })
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(g),
            context: { skillId: quhuoSkillIds.get(state)?.get(idx) ?? 'yang_zu_quhuo', skillName: '去惑', description: '令一名同族角色回复1点体力', options },
        })
    }
}


// ─────────────────────────────────────────────────────────────
// 暮往（谋沮授）
// ─────────────────────────────────────────────────────────────

const muwangOwnedBaseline = new WeakMap<GameState, Map<number, Set<string>>>()


/** 暮往：基本牌 / 普通锦囊每回合首次进入弃牌堆后，随机收回其中一张 */
function maybeMuwang(state: GameState): void {
    const prev = muwangOwnedBaseline.get(state)
    const cur = new Map<number, Set<string>>()
    state.generals.forEach((g, i) => {
        cur.set(i, new Set([
            ...g.hand.map(c => c.id),
            ...Object.values(g.equip).filter((c): c is Card => !!c).map(c => c.id),
        ]))
    })
    muwangOwnedBaseline.set(state, cur)
    if (!prev) return
    state.generals.forEach((g, idx) => {
        if (!g.alive || !hasSkill(g, 'jushou_mou_muwang')) return
        const before = prev.get(idx)
        const after = cur.get(idx)
        if (!before || !after) return
        // 收回的牌本回合下一次失去后，弃置一张牌
        if (g.muwangCardId && !after.has(g.muwangCardId)) {
            const lostTag = g.muwangCardId
            g.muwangCardId = undefined
            for (const c of g.hand) {
                if (c.id === lostTag) delete c.muwangTagged
            }
            if (g.muwangTurn === state.turnSerial) {
                // 「须弃置一张牌」：弃哪张由本人挑（原来自动弃最便宜的）
                if (pushPickOwnCardAsk(state, g, {
                    skillId: 'jushou_mou_muwang_discard',
                    skillName: '暮往',
                    description: '【暮往】失去了收回的牌：选择一张牌弃置',
                })) {
                    addLog(state, `【${getGeneralName(g)}】【暮往】失去了收回的牌，选择一张牌弃置`)
                }
            }
        }
        if (g.muwangTurn === state.turnSerial) return
        const lost = [...before].filter(id => !after.has(id))
        const central = getCentralCards(state)
        const discarded = lost
            .map(id => central.find(c => c.id === id))
            .filter((c): c is Card => !!c
                && (c.category === CardCategory.BASIC
                    || (c.category === CardCategory.TRICK && c.trickType === TrickType.INSTANT)))
        if (discarded.length === 0) return
        g.muwangTurn = state.turnSerial
        const pick = discarded[randomInt(discarded.length)]
        const di = state.discard.indexOf(pick)
        if (di < 0) return
        state.discard.splice(di, 1)
        clearCentralMark(pick)
        pick.muwangTagged = true
        g.hand.push(pick)
        g.muwangCardId = pick.id
        addLog(state, `【${getGeneralName(g)}】【暮往】从弃牌堆收回${cardFullName(pick)}`)
    })
}


// ── 镇边 ────────────────────────────────────────────────────

/** 镇边：不因使用置入弃牌堆的牌记录花色，集齐四种且上限未满 8 时上限 +1 */
function maybeZhenbianDiscards(state: GameState, fresh: Card[]): void {
    const nonUsed = fresh.filter(c => c.usedTurnSerial !== state.turnSerial)
    if (nonUsed.length === 0) return
    for (const owner of state.generals) {
        if (!owner.alive || !hasSkill(owner, 'dongzhuo_xing_zhenbian')) continue
        const suits = new Set<CardSuit>(owner.zhenbianSuits ?? [])
        const before = suits.size
        for (const card of nonUsed) suits.add(card.suit)
        if (suits.size === before) continue
        owner.zhenbianSuits = [...suits]
        if (suits.size < 4) {
            addLog(state, `【${getGeneralName(owner)}】【镇边】记录了${suits.size}种花色`)
            continue
        }
        if (owner.maxHp >= 8) continue
        owner.zhenbianSuits = []
        owner.maxHp += 1
        addLog(state, `【${getGeneralName(owner)}】【镇边】四种花色齐备，清除记录并加1点体力上限（${owner.hp}/${owner.maxHp}）`)
    }
}


// ── 暴袭 ────────────────────────────────────────────────────

export function baoxiTargetCandidates(state: GameState, owner: GeneralInstance, mode: 'duel' | 'slash'): number[] {
    return state.generals
        .map((g, idx) => ({ g, idx }))
        .filter(({ g, idx }) => {
            if (!g.alive || g === owner) return false
            if (isZhichiImmune(state, g)) return false
            if (mode === 'duel') {
                return !(kongchengBlocksTarget(g))
            }
            return getAttackRange(owner, g, state.generals).inRange
        })
        .map(({ idx }) => idx)
}


function maybeBaoxiDiscards(state: GameState, fresh: Card[]): void {
    const nonUsed = fresh.filter(c => c.usedTurnSerial !== state.turnSerial)
    const basicCount = nonUsed.filter(c => c.category === CardCategory.BASIC).length
    const nonBasicCount = nonUsed.length - basicCount
    for (const owner of state.generals) {
        if (!owner.alive || !hasSkill(owner, 'dongzhuo_xing_baoxi')) continue
        if (owner.maxHp <= 0 || owner.hand.length === 0) continue
        const ownerIdx = indexOfGeneral(state, owner)
        const round = currentRound(state)
        const tryAsk = (mode: 'duel' | 'slash', count: number) => {
            if (count < 2) return
            if ((mode === 'duel' ? owner.baoxiDuelRound : owner.baoxiSlashRound) === round) return
            if (baoxiTargetCandidates(state, owner, mode).length === 0) return
            if (state.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'dongzhuo_xing_baoxi'
                && pendingCtx(p).dongzhuo_xing_baoxi_mode === mode && p.targetGeneralIndex === ownerIdx)) return
            if (mode === 'duel') owner.baoxiDuelRound = round
            else owner.baoxiSlashRound = round
            askSkill(state, owner, 'dongzhuo_xing_baoxi', '暴袭',
                mode === 'duel'
                    ? '减1点体力上限，将一张手牌当【决斗】使用'
                    : '减1点体力上限，将一张手牌当不计入次数限制的【杀】使用',
                { dongzhuo_xing_baoxi_mode: mode }, false)
        }
        tryAsk('duel', basicCount)
        tryAsk('slash', nonBasicCount)
    }
}


// ── 薪传 ────────────────────────────────────────────────────

/** 本回合弃牌堆里出现的花色数 */
export function turnDiscardSuitCount(state: GameState): number {
    const suits = new Set<CardSuit>()
    for (const card of getCentralCards(state)) suits.add(card.suit)
    return suits.size
}


function maybeXinchuanDiscards(state: GameState, fresh: Card[]): void {
    for (const card of fresh) {
        if (card.category !== CardCategory.TRICK || card.trickType !== TrickType.INSTANT) continue
        if (card.usedTurnSerial !== state.turnSerial) continue
        const ownerIdx = card.usedByIndex
        if (ownerIdx === undefined) continue
        const owner = state.generals[ownerIdx]
        if (!owner?.alive || !hasSkill(owner, 'xizhicai_mou_xinchuan')) continue
        if (card.xinchuanFiredTurn === state.turnSerial) continue
        card.xinchuanFiredTurn = state.turnSerial
        const x = 4 - turnDiscardSuitCount(state)
        if (x <= 0) continue
        if (state.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'xizhicai_mou_xinchuan'
            && p.targetGeneralIndex === ownerIdx)) continue
        askSkill(state, owner, 'xizhicai_mou_xinchuan', '薪传',
            `令一名角色依次摸${x}张牌并依次弃置${x}张牌`, {}, false)
    }
}


// ── 截路（谋朱然）──

export const jieluDiscardBaseline = new WeakMap<GameState, Set<string>>()


/** 截路：本回合下一张进入弃牌堆的牌点数更大时，对目标造成1点伤害 */
function maybeJieluDiscard(state: GameState): void {
    const prev = jieluDiscardBaseline.get(state)
    const cur = new Set(state.discard.map(c => c.id))
    jieluDiscardBaseline.set(state, cur)
    if (!prev) return
    const owner = state.generals.find(g => g.alive && g.jieluTurn === state.turnSerial
        && g.jieluTargetIndex !== undefined)
    if (!owner) return
    const first = state.discard.find(c => !prev.has(c.id))
    if (!first) return
    const targetIdx = owner.jieluTargetIndex!
    const discardedValue = owner.jieluValue ?? 0
    owner.jieluTurn = undefined
    owner.jieluTargetIndex = undefined
    owner.jieluValue = undefined
    const target = state.generals[targetIdx]
    if (!target?.alive) return
    if (first.value > discardedValue) {
        addLog(state, `【${getGeneralName(owner)}】【截路】：${cardFullName(first)}点数大于被弃置的牌，对【${getGeneralName(target)}】造成1点伤害`)
        dealDamage(state, owner, target, 1)
    } else {
        addLog(state, `【${getGeneralName(owner)}】【截路】：${cardFullName(first)}点数不大于被弃置的牌，不造成伤害`)
    }
}

// 暮往的「须弃置一张牌」落地：牌由本人自选
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'jushou_mou_muwang_discard', ((
    state: GameState,
    general: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
) => {
    const picked = takePickedCardIds(general, pending, data)
    if ('error' in picked) return picked
    state.pendingResponseQueue.shift()
    const removed = removeCardFromHandOrEquip(state, general, picked.ids[0])
    if ('error' in removed) return removed
    // 移除函数已入弃牌堆；重复 push 会让同一张牌在牌堆里出现两份
    addLog(state, `【${getGeneralName(general)}】【暮往】弃置${cardFullName(removed)}`)
}) as ResponseHandler)
