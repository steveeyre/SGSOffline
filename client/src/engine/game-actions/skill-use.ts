/**
 * 技能发动：发动入口与各武将 useCase 用例。
 * 依赖下层模块，不反向引用 index.ts。
 */

import { GameState, GeneralInstance, Card, TurnPhase, ResponseType, BasicCardName, TrickCardName, TrickType, EquipSlot, CardSuit, IntentUseSkill, CardCategory, SkillType, SkillTrigger } from 'sgsoffline-shared'
import { addLog, addFx, getActiveGeneral, getAttackRange, getHandLimit, isSlashLikeCard } from '../game-state'
import { drawCards } from '../deck'
import { cardFullName, isSlashCard, SUIT_SYMBOL } from '../card-utils'
import { cardNameLength } from '../card-name-length'
import { getGeneralById, getGeneralName, getSkillDefById, skillBaseId } from '../generals'
import '../position-score'
import { rememberCards } from '../ai-memory'
import '../public-events'
import { randomInt } from '../rng'
import { consumeSkillUse, SKILL_USE_LIMIT, skillUseBlocked, skillUsesInPhase, noteSkillUseInPhase } from '../skill-limit'
import { skillMaxUses } from '../skill-max-uses'
import { noteSkillUsed } from '../combat-stats'
import '../general-metrics'
import { getSkillHandler, resolveTargets } from '../skill-registry'
import { skillBlockedReason, tiaoxinSkillIdOf } from '../skill-state'
import '../pending-context'
import type { PendingSkillOption } from '../pending-context'
import '../legal-actions'
import './pindian'
import '../transient-marks'
import '../damage-opts'
import { pushNegateCheck, type DeferredTrickEffect } from '../negate'
import '../rule-hooks'
import { enterDiscardPhaseOrSkip } from '../turn-manager'
import { discardCardsOf, clearEquipSlot, currentPhaseKey, detachCardFromHandOrEquip, findCardInHandOrEquip, hasCardInArea, hasSkill, hasWeimu, indexOfGeneral, recoverHp, triggerXiaoji, pushReplacedEquip } from './base'
import { askSkill, checkMingzhe, dealDamage, drawForGeneral, loseHp, removeCardFromHandOrEquip, triggerNishou } from './damage'
import './damage'
import './damage'
import './dying'
import { markDaili } from './expansion-cards'
import './duel-response'
import './judge'
import './dodge-response'
import './auto-execute'
import './card-use'
import './skill-packs-load'
import { noteYanyuSlashLost } from './caoying-skills'
import '../turn-phase-flow'
// 侧效应导入：SP蒋干的「对辩」把拦截钩子挂到 dealDamage 上
// 侧效应导入：卞玥的「庇族」主动技与「无胁」回合结束询问
// 侧效应导入：SP刘备「乘变」的响应处理与延时拼点扣置监听
import './delayed-pindian-start'
import './target-registry'
import './responses'
// 选项类技能的第二阶段处理器在 ./options；依赖由这个模块注入，保持 index → options 单向
import './options'
import './responses/card-advantage'
import './responses/control'
import { askPickCard } from './responses/shared'
import './shefu'
import './responses/slash'
import './responses/support'
import { useCaseSimayiJieJiaozhao } from './respond-simple'
import { executeDeferredTrickEffect } from './respond-confirm'
import { applySkillUseInputs } from './respond-tail'
import { getSkillUseCase } from './use-case-registry'
// 爬塔模式专属锦囊的响应处理器：注册表是模块级副作用，import 即生效
import { useCaseZhuzhiAnguo, useCaseEquipZhangbaSpear, useCaseLiubeiRende } from './respond-batch'
import {
    SkillUseCaseArgs, getDirectionalTargets, handleBasicCard, isCardUsableAsAttack,
    slashQuotaThisTurn, triggerLiangzhu, useCaseBulianshiAnxu, useCaseCaoxingLiushi,
    useCaseChenqunPindi, useCaseDongzhuoJiuse, useCaseFeiyiYanru, useCaseGanningShenPoxi,
    useCaseGaoshunXianzhen, useCaseGuanyinpingHuxiao, useCaseGuanyinpingWuji, useCaseHubanHuiyun,
    useCaseJiangwanJincui, useCaseJianyongQiaoshuo, useCaseLiyanDuliang, useCaseLusuDimeng,
    useCaseLusuJieDimeng, useCaseLvmengJieGongxin, useCasePangtongLianhuan, useCasePangtongNiepan,
    useCasePangtongSpGuolun, useCaseZhaoyunShenLonghun, useCaseSimayiShenZhiheng, useCaseTaishiciTianyi,
    useCaseWolongHuoji, useCaseXuhuangXingZhiyan, useCaseXunyuQuhu, useCaseXushaoPingjian,
    useCaseXushuJianyan, useCaseYanliangShuangxiong, useCaseZhangzhaoZhijian, useCaseZhoufangDuanfa,
    useCaseZhurongChangbiao, useVirtualSlash,
} from './card-play'
import {
    flipGeneral, handleRespond, maybeLiyanDuliangFailure, noteRejectedAction,
    pileCount, useVirtualDuel,
} from './respond'
import {
    duelTargetBlockReason, findNearestTargets, isZhichiImmune, pushFenchengStep,
    syncCardState, triggerLiangyin,
} from './skill-core'
import { kongchengBlocksTarget } from '../target-predicates'
import { useCaseEquipMuniuLiuma } from './treasures'


// ── 评鉴（界许劭）───────────────────────────────────────────

/** 评鉴可授予的技能：访客的“锁定技”或“无类型标签（被动/触发）”技能 */
export function pingjianVisitorSkills(generalId: string): { id: string; name: string }[] {
    const def = getGeneralById(generalId)
    if (!def) return []
    return def.skills
        .filter(s => s.type === SkillType.LOCKED || s.type === SkillType.PASSIVE)
        .map(s => ({ id: s.id, name: s.name }))
}


/** 评鉴（界许劭）：选择一名“访客”，获得其锁定技/被动技，然后移去一张“访客” */
export function startXushaoJiePingjian(state: GameState, general: GeneralInstance): { error: string } | void {
    const visitors = general.yingmenVisitors ?? []
    const options: PendingSkillOption[] = []
    for (const gid of visitors) {
        const visitorName = getGeneralById(gid)?.name ?? gid
        for (const s of pingjianVisitorSkills(gid)) {
            options.push({
                action: `pingjian:${gid}:${s.id}`,
                label: `获得【${s.name}】（访客：${visitorName}）`,
                // 悬停看技能原文：这些技能平时不在自己将面上，光看名字记不住机制
                desc: getSkillDefById(s.id)?.description ?? '',
            })
        }
    }
    if (options.length === 0) return { error: '没有可以评鉴的“访客”技能' }
    askSkill(state, general, 'xushao_jie_pingjian', '评鉴',
        '选择一名“访客”的技能获得，发动一次后失效', { options })
}


export function slashLimitReached(state: GameState, general: GeneralInstance): boolean {
    return state.attackUsedThisTurn >= slashQuotaThisTurn(state, general)
}


/** huanggai_kurou / huanggai_jie_kurou 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
function useCaseHuanggaiKurou(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    if (!hasSkill(general, 'huanggai_kurou')) return { error: '你没有此技能' }
    // 界黄盖（乱斗版）：出牌阶段限一次，弃置一张牌后失去1体力，摸牌由【诈降】提供。
    // 用带 _jie_ 的 id 判定形态：失去【诈降】后仍按界版结算，也不会误判获得【诈降】的标黄盖。
    if (hasSkill(general, 'huanggai_jie_kurou')) {
        const kurouErr = checkOncePerTurn('huanggai_kurou')
        if (kurouErr) return kurouErr
        if (cardIds.length !== 1) return { error: '请选择一张要弃置的牌' }
        const paid = removeCardFromHandOrEquip(state, general, cardIds[0])
        if ('error' in paid) return paid
        markUsed('huanggai_kurou')
        addLog(state, `【${name}】发动【苦肉】，弃置${cardFullName(paid)}`)
        loseHp(state, general, 1)
        return
    }
    addLog(state, `【${name}】发动【苦肉】`)
    loseHp(state, general, 1)
    // 如果产生了濒死（pendingResponseQueue 有 PEACH_SAVE_ASK），
    // 摸牌必须等濒死结算后再执行。插入一个自动确认的摸牌后续。
    if (general.hp <= 0) {
        // 濒死在 pendingResponseQueue[0]，摸牌在其后面
        // 被救活后由 handleRespond 中 SKILL_ACTIVATE_CONFIRM 的 auto-execute 处理
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(general),
            context: {
                skillId: 'huanggai_kurou_draw',
                skillName: '苦肉（摸牌）',
                description: '苦肉结算：摸2张牌',
                autoExecute: true,
            },
        })
    } else if (general.alive) {
        const drawn = drawCards(state, 2)
        general.hand.push(...drawn)
        addLog(state, `【${name}】摸了2张牌`)
    }
    return
}


/** sunquan_zhiheng / sunquan_jing_zhiheng 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
function useCaseSunquanZhiheng(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    const zhihengSkill = hasSkill(general, 'sunquan_jing_zhiheng') ? 'sunquan_jing_zhiheng' : 'sunquan_zhiheng'
    if (!hasSkill(general, zhihengSkill)) return { error: '你没有此技能' }
    const err = checkOncePerTurn(zhihengSkill)
    if (err) return err
    if (cardIds.length === 0) return { error: '请选择要弃置的牌' }
    const hadHand = general.hand.length > 0
    let discardCount = 0
    const discardedCards: Card[] = []
    for (const cid of cardIds) {
        const card = findCardInHandOrEquip(general, cid)
        if (card) discardedCards.push(card)
        const result = removeCardFromHandOrEquip(state, general, cid)
        if ('error' in result) return result
        discardCount++
    }
    const extraDraw = (() => {
        if (!hadHand || general.hand.length > 0) return 0
        if (zhihengSkill === 'sunquan_jing_zhiheng') {
            return state.generals.filter(g => g.faction === general.faction && !g.alive).length
        }
        return 0
    })()
    const drawn = drawCards(state, discardCount + extraDraw)
    general.hand.push(...drawn)
    markUsed(zhihengSkill)
    addLog(state, `【${name}】发动【制衡】，弃${discardedCards.map(c => cardFullName(c)).join('、')}，摸 ${drawn.length} 张牌${extraDraw > 0 ? `（额外摸${extraDraw}张）` : ''}`)
    return
}


/** dongyun_bingzheng 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
function useCaseDongyunBingzheng(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    if (!hasSkill(general, 'dongyun_bingzheng')) return { error: '你没有此技能' }
    const bzErr = checkOncePerTurn('dongyun_bingzheng')
    if (bzErr) return bzErr
    if (targets.length !== 1) return { error: '请选择一名角色' }
    const bzTarget = targets[0]
    if (bzTarget.hand.length === bzTarget.hp) return { error: '该角色的手牌数等于体力值' }
    markUsed('dongyun_bingzheng')
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId: 'dongyun_bingzheng',
            skillName: '秉正',
            description: `令【${getGeneralName(bzTarget)}】弃置一张手牌，或摸一张牌`,
            options: [
                { action: 'discard', label: '令其弃置一张手牌' },
                { action: 'draw', label: '令其摸一张牌' },
            ],
            dongyun_bingzheng_targetIndex: state.generals.indexOf(bzTarget),
        },
    })
    return
}


/** caoren_weikui 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
function useCaseCaorenWeikui(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    if (!hasSkill(general, 'caoren_weikui')) return { error: '你没有此技能' }
    const wkErr = checkOncePerTurn('caoren_weikui')
    if (wkErr) return wkErr
    if (targets.length !== 1) return { error: '请选择一名有手牌的其他角色' }
    const wkTarget = targets[0]
    if (wkTarget === general || !wkTarget.alive) return { error: '目标无效' }
    if (wkTarget.hand.length === 0) return { error: '目标没有手牌' }
    markUsed('caoren_weikui')
    loseHp(state, general, 1)
    rememberCards(state, state.generals.indexOf(wkTarget), wkTarget.hand, '伪溃')
    addLog(state, `【${name}】发动【伪溃】，失去1点体力并观看【${getGeneralName(wkTarget)}】的手牌`)
    general.weikuiTargetSeat = state.generals.indexOf(wkTarget)
    general.weikuiTurn = state.turnSerial
    const wkHasDodge = wkTarget.hand.some((c) => c.name === BasicCardName.DODGE)
    if (wkHasDodge) {
        addLog(state, `【${getGeneralName(wkTarget)}】手牌中有【闪】，视为对其使用【杀】`)
        // 原文「你视为对其使用一张不计入次数限制的【杀】」，点名目标 ⇒ 另加无距离
        useVirtualSlash(state, general, state.generals.indexOf(wkTarget), {
            label: '【伪溃】', noRange: true, noLimit: true,
        })
    } else {
        // 描述是「你弃置其一张手牌」：由曹仁从该角色手牌中选择
        const wkPool = wkTarget.hand.map((c) => c.id)
        if (wkPool.length === 0) return
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_PICK_CARD,
            targetGeneralIndex: state.generals.indexOf(general),
            context: {
                skillId: 'caoren_weikui_pick', skillName: '伪溃',
                description: `弃置【${getGeneralName(wkTarget)}】的一张手牌`,
                count: 1,
                candidateCardIds: wkPool,
                caoren_weikui_targetIndex: state.generals.indexOf(wkTarget),
            },
        })
        addLog(state, `【${getGeneralName(wkTarget)}】没有【闪】，【${name}】弃置其一张手牌`)
    }
    return
}


/** huatuo_qingnang 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
function useCaseHuatuoQingnang(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    if (!hasSkill(general, 'huatuo_qingnang')) return { error: '你没有此技能' }
    const qingnangJie = general.generalId === 'huatuo_jie'
    if (qingnangJie) {
        // 界华佗：上次弃置的牌为红色时本阶段可重复发动
        if (general.qingnangTurn !== undefined && general.qingnangTurn === state.turnSerial
            && !general.qingnangRepeat) {
            return { error: '本阶段已使用过【青囊】' }
        }
    } else {
        const err = checkOncePerTurn('huatuo_qingnang')
        if (err) return err
    }
    if (cardIds.length !== 1) return { error: '请选择1张手牌弃置' }
    if (targets.length !== 1) return { error: '请选择1个目标' }
    const target = targets[0]
    // 本回合首次发动时先清掉上一回合的名称，否则护卫会被旧名单拒绝
    if (qingnangJie && general.qingnangTurn !== state.turnSerial) {
        general.qingnangTurn = state.turnSerial
        general.qingnangTargets = []
    }
    if (qingnangJie
        && (general.qingnangTargets ?? []).includes(state.generals.indexOf(target))) {
        return { error: `【${getGeneralName(target)}】本阶段已受到过【青囊】` }
    }
    if (target.hp >= target.maxHp) return { error: '目标已满血' }
    const result = removeCardsFromHand(cardIds)
    if ('error' in result) return result
    const qingnangCard = result[0]
    discardCardsOf(state, general, result)
    recoverHp(state, target, 1)
    if (qingnangJie) {
        general.qingnangTargets = [...(general.qingnangTargets ?? []), state.generals.indexOf(target)]
        general.qingnangRepeat = qingnangCard.suit === CardSuit.HEART || qingnangCard.suit === CardSuit.DIAMOND
        addLog(state, `【${name}】发动【青囊】，【${getGeneralName(target)}】回复至 ${target.hp}/${target.maxHp}${general.qingnangRepeat ? '（弃置红色牌，本阶段可再次发动）' : ''}`)
    } else {
        markUsed('huatuo_qingnang')
        addLog(state, `【${name}】发动【青囊】，【${getGeneralName(target)}】回复至 ${target.hp}/${target.maxHp}`)
    }
    triggerLiangzhu(state, target)
    return
}


/** sunshangxiang_jieyin 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
function useCaseSunshangxiangJieyin(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    if (!hasSkill(general, 'sunshangxiang_jieyin')) return { error: '你没有此技能' }
    // 界版【结姻】只弃一张手牌（或置入一张装备），与基础版共用 _jieyin 的结算入口：
    // handleUseSkillImpl 会把 sunshangxiang_jie_jieyin 归一成基础 id 再分派。
    // 版本按「是否拥有界结姻」判断，而不是武将 id：博览 / 评荐可以把界结姻授予其他角色，
    // 按 id 判断会让拿到界结姻的人误走基础版（要求弃 2 张），AI 按界版只给 1 张而被拒。
    if (hasSkill(general, 'sunshangxiang_jie_jieyin')) return useCaseSunshangxiangJieJieyin(a)
    const err = checkOncePerTurn('sunshangxiang_jieyin')
    if (err) return err
    if (cardIds.length !== 2) return { error: '需弃置2张手牌' }
    if (targets.length !== 1) return { error: '请选择1名已受伤男性角色' }
    const target = targets[0]
    const targetDef = getGeneralById(target.generalId)
    if (targetDef?.gender !== 'male') return { error: '目标必须是男性角色' }
    if (target.hp >= target.maxHp) return { error: '目标未受伤' }
    // 结姻只能用手牌
    for (const cid of cardIds) {
        const cardIdx = general.hand.findIndex(c => c.id === cid)
        if (cardIdx === -1) return { error: '手牌中找不到此牌' }
    }
    const jieyinCards: Card[] = []
    for (const cid of cardIds) {
        const cardIdx = general.hand.findIndex(c => c.id === cid)
        const card = general.hand.splice(cardIdx, 1)[0]
        jieyinCards.push(card)
        state.discard.push(card)
        checkMingzhe(state, general, card)
    }
    if (general.hp < general.maxHp) general.hp++
    if (target.hp < target.maxHp) target.hp++
    triggerLiangzhu(state, general)
    triggerLiangzhu(state, target)
    markUsed('sunshangxiang_jieyin')
    addLog(state, `【${name}】发动【结姻】弃${jieyinCards.map(c => cardFullName(c)).join('、')}，与【${getGeneralName(target)}】各回复1点体力`)
    return
}


/** sunshangxiang_jie_jieyin 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
function useCaseSunshangxiangJieJieyin(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    if (!hasSkill(general, 'sunshangxiang_jie_jieyin')) return { error: '你没有此技能' }
    const err = checkOncePerTurn('sunshangxiang_jie_jieyin')
    if (err) return err
    if (targets.length !== 1) return { error: '请选择1名男性角色' }
    if (cardIds.length !== 1) return { error: '请选择1张手牌或装备牌' }
    const target = targets[0]
    if (target === general) return { error: '不能选择自己' }
    if (getGeneralById(target.generalId)?.gender !== 'male') return { error: '目标必须是男性角色' }
    const jyCard = findCardInHandOrEquip(general, cardIds[0])
    if (!jyCard) return { error: '找不到该牌' }
    const jyAsEquip = jyCard.category === CardCategory.EQUIPMENT && !!jyCard.equipSlot
    if (jyAsEquip) {
        // 将一张装备牌置入其装备区
        const detached = detachCardFromHandOrEquip(state, general, jyCard.id)
        if ('error' in detached) return detached
        const slot = detached.equipSlot!
        const replaced = target.equip[slot]
        if (replaced) {
            clearEquipSlot(state, target, slot)
            pushReplacedEquip(state, replaced)
            triggerXiaoji(state, target)
            triggerNishou(state, target, replaced)
            addLog(state, `【${getGeneralName(target)}】装备区的${cardFullName(replaced)}被替换进入弃牌堆`)
        }
        target.equip[slot] = detached
        addLog(state, `【${name}】发动【结姻】，将${cardFullName(detached)}置入【${getGeneralName(target)}】的装备区`)
    } else {
        const removed = removeCardFromHandOrEquip(state, general, jyCard.id)
        if ('error' in removed) return removed
        addLog(state, `【${name}】发动【结姻】，弃置${cardFullName(removed)}`)
    }
    markUsed('sunshangxiang_jie_jieyin')
    if (general.hp > target.hp) {
        const drawn = drawForGeneral(state, general, 1)
        general.hand.push(...drawn)
        recoverHp(state, target, 1)
        addLog(state, `【结姻】：体力较高的【${name}】摸${drawn.length}张牌，体力较低的【${getGeneralName(target)}】回复至 ${target.hp}/${target.maxHp}`)
        triggerLiangzhu(state, target)
    } else if (general.hp < target.hp) {
        const drawn = drawForGeneral(state, target, 1)
        target.hand.push(...drawn)
        recoverHp(state, general, 1)
        addLog(state, `【结姻】：体力较高的【${getGeneralName(target)}】摸${drawn.length}张牌，体力较低的【${name}】回复至 ${general.hp}/${general.maxHp}`)
        triggerLiangzhu(state, general)
    } else {
        addLog(state, `【结姻】：双方体力值相同，没有角色摸牌或回复体力`)
    }
    return
}


/** daqiao_jie_guose 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
function useCaseDaqiaoJieGuose(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    if (!hasSkill(general, 'daqiao_jie_guose')) return { error: '你没有此技能' }
    const err = checkOncePerTurn('daqiao_jie_guose')
    if (err) return err
    if (cardIds.length !== 1) return { error: '请选择1张♦牌' }
    if (targets.length !== 1) return { error: '请选择1名目标' }
    const card = findCardInHandOrEquip(general, cardIds[0])
    if (!card) return { error: '找不到该牌' }
    if (card.suit !== CardSuit.DIAMOND) return { error: '须为♦牌' }
    const target = targets[0]
    if (target.abolishedJudgeZone) return { error: '目标的判定区已废除（雄乱）' }
    if (target.judgeZone.some(c => c.name === TrickCardName.OVERINDULGENCE)) return { error: '目标已有乐不思蜀' }
    const removedCard = detachCardFromHandOrEquip(state, general, cardIds[0])
    if ('error' in removedCard) return removedCard
    target.judgeZone.push({
        ...removedCard,
        originalName: removedCard.name,
        originalCategory: removedCard.category,
        originalTrickType: removedCard.trickType,
        name: TrickCardName.OVERINDULGENCE,
        category: CardCategory.TRICK,
        trickType: TrickType.DELAYED,
    })
    markUsed('daqiao_jie_guose')
    addLog(state, `【${name}】发动【国色】（♦牌当乐不思蜀），对【${getGeneralName(target)}】放置`)
    const gsDrawn = drawForGeneral(state, general, 1)
    general.hand.push(...gsDrawn)
    addLog(state, `【国色】结算结束，${name}摸了${gsDrawn.length}张牌`)
    return
}


/** daqiao_jie_guose_discard 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
function useCaseDaqiaoJieGuoseDiscard(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    if (!hasSkill(general, 'daqiao_jie_guose')) return { error: '你没有此技能' }
    const err = checkOncePerTurn('daqiao_jie_guose')
    if (err) return err
    if (cardIds.length !== 1) return { error: '请选择1张♦牌弃置' }
    const card = findCardInHandOrEquip(general, cardIds[0])
    if (!card) return { error: '找不到该牌' }
    if (card.suit !== CardSuit.DIAMOND) return { error: '须为♦牌' }
    const holders = state.generals.filter(g => g.judgeZone.some(c => c.name === TrickCardName.OVERINDULGENCE))
    if (holders.length === 0) return { error: '场上没有【乐不思蜀】' }
    let chosen: GeneralInstance | undefined
    if (targets.length === 1) {
        if (!holders.includes(targets[0])) return { error: '该角色的判定区没有【乐不思蜀】' }
        chosen = targets[0]
    } else if (holders.length === 1) {
        chosen = holders[0]
    } else {
        return { error: '请选择要弃置【乐不思蜀】的角色' }
    }
    const removedCard = removeCardFromHandOrEquip(state, general, cardIds[0])
    if ('error' in removedCard) return removedCard
    const jIdx = chosen!.judgeZone.findIndex(c => c.name === TrickCardName.OVERINDULGENCE)
    if (jIdx >= 0) {
        const [delayed] = chosen!.judgeZone.splice(jIdx, 1)
        state.discard.push(delayed)
        addLog(state, `【${name}】发动【国色】，弃置${cardFullName(removedCard)}，并弃置【${getGeneralName(chosen!)}】判定区的【乐不思蜀】`)
    }
    markUsed('daqiao_jie_guose')
    const gsDrawn2 = drawForGeneral(state, general, 1)
    general.hand.push(...gsDrawn2)
    addLog(state, `【国色】结算结束，${name}摸了${gsDrawn2.length}张牌`)
    return
}


/** zhouyu_fanjian 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
function useCaseZhouyuFanjian(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    const fanjianId = data.skillId
    if (!hasSkill(general, fanjianId)) return { error: '你没有此技能' }
    const err = checkOncePerTurn(fanjianId)
    if (err) return err
    if (general.hand.length === 0) return { error: '你没有手牌可用' }
    if (targets.length !== 1) return { error: '请选择1名目标角色' }
    const target = targets[0]
    if (target === general) return { error: '不能选自己' }
    markUsed(fanjianId)
    // 设置 pendingResponse，让目标选花色（周瑜不需要选牌，之后随机给一张）
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_FANJIAN_SUIT,
        targetGeneralIndex: state.generals.indexOf(target),
        context: {
            skillId: fanjianId,
            zhouyu_fanjian_userIndex: state.generals.indexOf(general),
        },
    })
    addLog(state, `【${name}】对【${getGeneralName(target)}】发动【反间】，请选择一种花色`)
    return
}


/** jiangwei_tiaoxin 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
function useCaseJiangweiTiaoxin(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    // 徐母的 ☆挑衅（id `tiaoxin`）文本与姜维基础挑衅完全一致，共用一个实现：
    // 之前只有 `jiangwei_tiaoxin` 有处理器，裸 `tiaoxin` 被当成「未知技能」，徐母的挑衅整条是死的。
    // 用哪个 id 记次数由 `tiaoxinSkillIdOf` 决定，AI 报价也调它——两端必须同一份判定。
    if (!hasSkill(general, 'jiangwei_tiaoxin') && !hasSkill(general, 'tiaoxin')) return { error: '你没有此技能' }
    const tiaoxinSkillId = tiaoxinSkillIdOf(general)
    const err = checkOncePerTurn(tiaoxinSkillId)
    if (err) return err
    if (targets.length !== 1) return { error: '请选择1名角色' }
    const target = targets[0]
    if (target === general) return { error: '不能挑衅自己' }
    const rangeInfo = getAttackRange(target, general, state.generals)
    // 界姜维：任意其他角色均可选择，只是不在其攻击范围内时不能对你出杀
    const tiaoxinJie = general.generalId === 'jiangwei_jie'
    if (!tiaoxinJie && !rangeInfo.inRange) return { error: `目标攻击范围不够（距离${rangeInfo.distance}，范围${rangeInfo.range}）` }
    markUsed(tiaoxinSkillId)
    // 设置 pendingResponse，让目标选择出杀或放弃
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_TIAOXIN_RESPONSE,
        targetGeneralIndex: state.generals.indexOf(target),
        context: {
            jiangwei_tiaoxin_userIndex: state.generals.indexOf(general),
            jiangwei_tiaoxin_canSlash: rangeInfo.inRange,
        },
    })
    addLog(state, `【${name}】对【${getGeneralName(target)}】发动【挑衅】，请出一张【杀】或令其弃置你一张牌`)
    return
}


/** diaochan_lijian 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
function useCaseDiaochanLijian(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    if (!hasSkill(general, 'diaochan_lijian')) return { error: '你没有此技能' }
    const err = checkOncePerTurn('diaochan_lijian')
    if (err) return err
    if (cardIds.length !== 1) return { error: '请选择1张牌弃置' }
    if (targets.length !== 2) return { error: '请选择2名男性角色' }
    const [t1, t2] = targets
    if (t1 === t2) return { error: '请选择两名不同的男性角色' }
    const t1Def = getGeneralById(t1.generalId)
    const t2Def = getGeneralById(t2.generalId)
    if (t1Def?.gender !== 'male' || t2Def?.gender !== 'male') return { error: '目标必须是男性角色' }
    // 离间的结算就是让 t2 对 t1 使用一张【决斗】，所以 t1 还必须满足【决斗】的目标限制。
    // 这些检查必须在弃牌之前：放到后面（或用 useVirtualDuel 的返回值兜底）时，
    // 代价已经进了弃牌堆、技能也已标记发动，被驳回就等于白白扔掉一张牌。
    const duelIllegal = duelTargetBlockReason(state, general, t1)
    if (duelIllegal) return { error: duelIllegal }
    // 支持手牌和装备牌
    const result = removeCardFromHandOrEquip(state, general, cardIds[0])
    if ('error' in result) return result
    markUsed('diaochan_lijian')
    // 后者对前者使用【决斗】，走锦囊入口以获得【无懈可击】响应窗口
    const duelResult = useVirtualDuel(state, t2, state.generals.indexOf(t1), '离间')
    if (duelResult && 'error' in duelResult) return duelResult
    return
}


/** diaochan_jie_lihun 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
function useCaseDiaochanJieLihun(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    if (!hasSkill(general, 'diaochan_jie_lihun')) return { error: '你没有此技能' }
    const lhErr = checkOncePerTurn('diaochan_jie_lihun'); if (lhErr) return lhErr
    if (cardIds.length !== 1) return { error: '请选择1张牌弃置' }
    const lhVictim = targets[0]
    if (!lhVictim) return { error: '请选择1名男性角色' }
    if (lhVictim === general) return { error: '不能选择自己' }
    if (getGeneralById(lhVictim.generalId)?.gender !== 'male') return { error: '目标必须是男性角色' }
    const lhCost = removeCardFromHandOrEquip(state, general, cardIds[0])
    if ('error' in lhCost) return lhCost
    markUsed('diaochan_jie_lihun')
    flipGeneral(state, general, '离魂')
    const lhTaken = lhVictim.hand.splice(0)
    general.hand.push(...lhTaken)
    general.lihunTargetIndex = state.generals.indexOf(lhVictim)
    general.lihunDebt = Math.min(lhVictim.hp, lhTaken.length)
    addLog(state, `【${name}】发动【离魂】，弃置${cardFullName(lhCost)}并翻面，获得【${getGeneralName(lhVictim)}】的${lhTaken.length}张手牌（本阶段结束须交还${general.lihunDebt}张）`)
    return
}


/** liufeng_qinling 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
function useCaseLiufengQinling(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    if (!hasSkill(general, 'liufeng_qinling')) return { error: '你没有此技能' }
    if (general.qinlingTurn === state.turnSerial) return { error: '【侵凌】本回合已发动过' }
    if (cardIds.length !== 1) return { error: '请选择1张牌弃置' }
    if (targets.length !== 1) return { error: '请选择1名目标' }
    const qlTargetIdx = state.generals.indexOf(targets[0])
    if (qlTargetIdx < 0) return { error: '目标无效' }
    const qlCard = removeCardFromHandOrEquip(state, general, cardIds[0])
    if ('error' in qlCard) return qlCard
    general.qinlingTurn = state.turnSerial
    general.qinlingDiscardId = qlCard.id
    const qlResult = useVirtualSlash(state, general, qlTargetIdx, {
        label: '（侵凌）',
        onCreated: (vc) => { general.qinlingCardId = vc.id },
    })
    if (qlResult && 'error' in qlResult) {
        // 视为使用失败（次数已满/距离不足）：撤销发动并把弃置的牌收回手中
        general.qinlingTurn = undefined
        general.qinlingDiscardId = undefined
        general.qinlingCardId = undefined
        const backIdx = state.discard.findIndex((c) => c.id === qlCard.id)
        if (backIdx >= 0) general.hand.push(state.discard.splice(backIdx, 1)[0])
        return qlResult
    }
    addLog(state, `【${name}】发动【侵凌】，弃置${cardFullName(qlCard)}，视为使用【杀】`)
    return
}


/** liubei_rende / liubei_jie_rende 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
/** 渐营②（界沮授）候选目标：选中的牌会先离开装备区，武器/-1马带来的攻击范围不能算进去 */
export function jianyingSlashTargets(state: GameState, general: GeneralInstance, card: Card): number[] {
    const gearSlot = Object.values(EquipSlot).find(slot => general.equip[slot]?.id === card.id)
    const savedGear = gearSlot ? general.equip[gearSlot] : undefined
    if (gearSlot) general.equip[gearSlot] = undefined
    const selfIdx = state.generals.indexOf(general)
    const indices = state.generals
        .map((g, idx) => ({ g, idx }))
        .filter(({ g, idx }) => g.alive && idx !== selfIdx
            && !(kongchengBlocksTarget(g))
            && getAttackRange(general, g, state.generals).inRange)
        .map(({ idx }) => idx)
    if (gearSlot) general.equip[gearSlot] = savedGear
    return indices
}


/** jushou_jie_jianying 的主动技结算：出牌阶段限一次，将一张牌当任意基本牌使用 */
function useCaseJushouJieJianying(a: SkillUseCaseArgs): { error: string } | void {
    const { state, general, cardIds } = a
    if (!hasSkill(general, 'jushou_jie_jianying')) return { error: '你没有此技能' }
    if (general.jianyingUsePhase === currentPhaseKey(state)) return { error: '本阶段已发动过【渐营】' }
    if (cardIds.length !== 1) return { error: '请选择一张牌' }
    const jyCard = findCardInHandOrEquip(general, cardIds[0])
    if (!jyCard) return { error: '找不到指定的牌' }
    const jyOptions: { action: string; label: string }[] = []
    if (jianyingSlashTargets(state, general, jyCard).length > 0 && !slashLimitReached(state, general)) {
        jyOptions.push(
            { action: 'fire_slash', label: '视为使用【火杀】' },
            { action: 'thunder_slash', label: '视为使用【雷杀】' },
            { action: 'attack', label: '视为使用【杀】' },
        )
    }
    if (general.hp < general.maxHp) jyOptions.push({ action: 'peach', label: '视为使用【桃】' })
    if (!general.wineDrunk) jyOptions.push({ action: 'wine', label: '视为使用【酒】' })
    if (jyOptions.length === 0) return { error: '没有可以视为使用的基本牌' }
    jyOptions.push({ action: 'decline', label: '不发动' })
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId: 'jushou_jie_jianying_use',
            skillName: '渐营',
            description: `将${cardFullName(jyCard)}当任意一张基本牌使用`,
            options: jyOptions,
            jushou_jianying_cardId: jyCard.id,
        },
    })
    return
}


/** menghuo_sp_manwang 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
function useCaseMenghuoSpManwang(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    if (!hasSkill(general, 'menghuo_sp_manwang')) return { error: '你没有此技能' }
    if (cardIds.length === 0) return { error: '请选择至少一张牌弃置' }
    const mwCards: Card[] = []
    for (const id of cardIds) {
        // 蛮王弃置的是“任意张牌”，手牌与装备区都可以
        const removed = removeCardFromHandOrEquip(state, general, id)
        if ('error' in removed) return removed
        mwCards.push(removed)
    }
    notePanqinDiscard(state, general, mwCards)
    const mwCount = Math.min(4, mwCards.length)
    addLog(state, `【${name}】发动【蛮王】，弃置${mwCards.length}张牌，执行${mwCount}项`)
    runManwangItem(state, general, 1, mwCount)
    return
}


/** caimao_zuolian 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
function useCaseCaimaoZuolian(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    if (!hasSkill(general, 'caimao_zuolian')) return { error: '你没有此技能' }
    if ((general.zuolianUsesPhase ?? 0) > 0) return { error: '本阶段已使用过【佐练】' }
    const zlTargets = targets.filter(t => t !== general && t.alive && t.hand.length > 0)
    if (zlTargets.length < 1) return { error: '请选择至少一名有手牌的其他角色' }
    if (zlTargets.length > general.hp) return { error: `至多选择${general.hp}名角色` }
    general.zuolianUsesPhase = 1
    const zlShown: { owner: GeneralInstance; card: Card }[] = []
    for (const t of zlTargets) {
        const c = t.hand[randomInt(t.hand.length)]
        t.hand.splice(t.hand.indexOf(c), 1)
        zlShown.push({ owner: t, card: c })
        addLog(state, `【${name}】发动【佐练】，【${getGeneralName(t)}】展示${cardFullName(c)}`)
    }
    const pickPool = (nature: 'fire' | 'thunder') =>
        [...state.deck, ...state.discard].filter(c => isSlashLikeCard(c) && c.nature === nature)
    let zlPool = pickPool('fire')
    let zlLabel = '火【杀】'
    if (zlPool.length === 0) { zlPool = pickPool('thunder'); zlLabel = '雷【杀】' }
    let zlSwapped = 0
    for (const entry of zlShown) {
        if (zlPool.length === 0) {
            entry.owner.hand.push(entry.card)
            continue
        }
        const pick = zlPool[randomInt(zlPool.length)]
        const pile = state.deck.includes(pick) ? state.deck : state.discard
        pile.splice(pile.indexOf(pick), 1)
        entry.owner.hand.push(pick)
        state.discard.push(entry.card)
        zlPool = zlPool.filter(c => c !== pick)
        zlSwapped++
        addLog(state, `【佐练】用${zlLabel}${cardFullName(pick)}交换${cardFullName(entry.card)}`)
    }
    if (zlSwapped === 0) addLog(state, `【佐练】没有可交换的${zlLabel}`)
    return
}


/** guanyu_jie_yijue 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
function useCaseGuanyuJieYijue(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    if (!hasSkill(general, 'guanyu_jie_yijue')) return { error: '你没有此技能' }
    const errYj = checkOncePerTurn('guanyu_jie_yijue')
    if (errYj) return errYj
    if (cardIds.length !== 1) return { error: '请选择一张牌弃置' }
    if (targets.length !== 1) return { error: '请选择一名其他角色' }
    const yjTarget = targets[0]
    if (yjTarget === general) return { error: '不能选择自己' }
    if (yjTarget.hand.length === 0) return { error: '目标没有手牌' }
    const yjCost = removeCardFromHandOrEquip(state, general, cardIds[0])
    if ('error' in yjCost) return yjCost
    markUsed('guanyu_jie_yijue')
    const yjOwnerIdx = state.generals.indexOf(general)
    const yjTargetIdx = state.generals.indexOf(yjTarget)
    addLog(state, `【${name}】对【${getGeneralName(yjTarget)}】发动【义绝】，弃置${cardFullName(yjCost)}`)
    // 展示哪张牌由**目标自己**选（旧实现是引擎随机抓一张，等于替玩家做决定）。
    // 红色/黑色的结算在展示之后才定，因此整段搬到 guanyu_jie_yijue_show 的响应处理器里。
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: yjTargetIdx,
        context: {
            skillId: 'guanyu_jie_yijue_show', skillName: '义绝',
            description: '展示一张手牌（【义绝】）',
            count: 1, exactCount: true, mode: 'show',
            candidateCardIds: yjTarget.hand.map((c) => c.id),
            guanyu_jie_yijue_ownerIndex: yjOwnerIdx,
            guanyu_jie_yijue_targetIndex: yjTargetIdx,
        },
    })
    return
}


/**
 * guanyu_zhongyi 的主动技结算（自 handleUseSkillImpl 的 switch 提取）
 *
 * 限定技，出牌阶段：在任意名己方角色武将牌上各放置一张牌（每名 1 张，从关羽手牌出），
 * 然后摸等量张牌。武将有“忠义”牌的角色使用【杀】时无视目标防具且伤害+1，
 * 该【杀】结算完毕后把这些牌置入弃牌堆（见 handleSlashUse / noteSlashTargetResolved）。
 */
function useCaseGuanyuZhongyi(a: SkillUseCaseArgs): { error: string } | void {
    const { state, general, name, targets, cardIds, checkLimited, markLimited } = a
    if (!hasSkill(general, 'guanyu_zhongyi')) return { error: '你没有此技能' }
    const errL = checkLimited('guanyu_zhongyi')
    if (errL) return errL
    if (targets.length === 0) return { error: '请选择至少一名己方角色' }
    if (cardIds.length !== targets.length) return { error: `须交出 ${targets.length} 张牌（每名角色一张）` }
    const seen = new Set<number>()
    for (const t of targets) {
        const idx = state.generals.indexOf(t)
        if (!t?.alive || idx < 0) return { error: '目标无效' }
        if (t.faction !== general.faction) return { error: '只能放置在己方角色武将牌上' }
        if (seen.has(idx)) return { error: '不能重复选择同一名角色' }
        if ((t.zhongyiCards?.length ?? 0) > 0) return { error: `【${getGeneralName(t)}】的武将牌上已有“忠义”牌` }
        seen.add(idx)
    }
    const cards: Card[] = []
    for (const id of [...new Set(cardIds)]) {
        const at = general.hand.findIndex(c => c.id === id)
        if (at < 0) return { error: '手牌中找不到该牌' }
        cards.push(general.hand.splice(at, 1)[0])
    }
    if (cards.length !== targets.length) return { error: `须交出 ${targets.length} 张牌` }
    markLimited('guanyu_zhongyi')
    targets.forEach((t, i) => {
        t.zhongyiCards = [...(t.zhongyiCards ?? []), cards[i]]
    })
    addLog(state, `【${name}】发动【忠义】，在${targets.map(t => `【${getGeneralName(t)}】`).join('、')}的武将牌上各放置一张“忠义”牌`)
    const drawn = drawCards(state, cards.length)
    general.hand.push(...drawn)
    addLog(state, `【${name}】【忠义】摸${drawn.length}张牌`)
    return
}


/** wenyang_zhuifeng 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
function useCaseWenyangZhuifeng(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    const zfBlocked = skillBlockedReason(general, 'wenyang_zhuifeng', {
        turnSerial: state.turnSerial, roundNumber: state.roundSerial ?? 0,
    })
    if (zfBlocked) return { error: zfBlocked }
    if (general.skillsUsedThisTurn.filter((id) => id === 'wenyang_zhuifeng').length >= 2) {
        return { error: '本阶段【椎锋】已使用两次' }
    }
    if (targets.length !== 1) return { error: '请选择1名其他角色' }
    const zfTarget = targets[0]
    if (zfTarget === general || !zfTarget.alive) return { error: '目标无效' }
    general.skillsUsedThisTurn.push('wenyang_zhuifeng')
    loseHp(state, general, 1)
    addLog(state, `【${name}】发动【椎锋】，失去1点体力`)
    if (!general.alive || general.hp <= 0) return
    useVirtualDuel(state, general, state.generals.indexOf(zfTarget), '椎锋', true)
    return
}


/** huaxiong_shizhan 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
function useCaseHuaxiongShizhan(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    if (!hasSkill(general, 'huaxiong_shizhan')) return { error: '你没有此技能' }
    // 文本是「出牌阶段限两次」：按阶段键计数，额外出牌阶段重新给两次（不能拿回合计数顶替）
    const szPhase = currentPhaseKey(state)
    if (general.shizhanPhaseKey !== szPhase) {
        general.shizhanPhaseKey = szPhase
        general.shizhanCount = 0
    }
    if ((general.shizhanCount ?? 0) >= 2) return { error: '本阶段【势斩】已使用两次' }
    if (targets.length !== 1) return { error: '请选择1名其他角色' }
    const szTarget = targets[0]
    if (szTarget === general) return { error: '不能指定自己' }
    if (!szTarget.alive) return { error: '目标无效' }
    general.shizhanCount = (general.shizhanCount ?? 0) + 1
    addLog(state, `【${name}】发动【势斩】，令【${getGeneralName(szTarget)}】视为对其使用【决斗】`)
    const szUserIdx = state.generals.indexOf(szTarget)
    const szTargetIdx = state.generals.indexOf(general)
    const szEffect: DeferredTrickEffect = {
        type: 'duel',
        userIndex: szUserIdx,
        targetIndex: szTargetIdx,
        triggerJizhi: false,
    }
    const szDeferred = pushNegateCheck(
        state, TrickCardName.DUEL, szUserIdx, szTargetIdx, getGeneralName(general), szEffect
    )
    if (!szDeferred) executeDeferredTrickEffect(state, szEffect)
    return
}


/** weiyan_qimou 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
function useCaseWeiyanQimou(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    if (!hasSkill(general, 'weiyan_qimou')) return { error: '你没有此技能' }
    const errQm = checkLimited('weiyan_qimou')
    if (errQm) return errQm
    // 文本写的是「失去任意点体力」：上限就是当前体力值（失去全部会进濒死，救回后继续结算）
    const maxLoss = general.hp
    if (maxLoss < 1) return { error: '体力不足，无法发动【奇谋】' }
    markLimited('weiyan_qimou')
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_QIMOU_HP,
        targetGeneralIndex: state.generals.indexOf(general),
        context: { skillId: 'weiyan_qimou', weiyan_qimou_maxHpLoss: maxLoss },
    })
    addLog(state, `【${name}】发动【奇谋】，选择失去的体力数`)
    return
}


/** jiaxu_luanwu / jiaxu_jie_luanwu 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
function useCaseJiaxuLuanwu(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    if (!hasSkill(general, 'jiaxu_luanwu')) return { error: '你没有此技能' }
    const errL = checkLimited('jiaxu_luanwu')
    if (errL) return errL
    markLimited('jiaxu_luanwu')
    addLog(state, `【${name}】发动【乱武】！所有其他角色须对距离最近的角色出杀或失去1点体力`)
    // 按逆时针从使用者下家开始（不包括贾诩本人）
    const generalIdx = state.generals.indexOf(general)
    const orderedTargets = getDirectionalTargets(state, general, 'counterclockwise')
        .filter(g => g.alive)
    if (orderedTargets.length > 0) {
        // 为第一个角色计算距离最近的目标
        const firstTarget = orderedTargets[0]
        const jiaxu_luanwu_nearestIndices = findNearestTargets(state, firstTarget)
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_LUANWU_RESPONSE,
            targetGeneralIndex: state.generals.indexOf(firstTarget),
            context: {
                skillId: 'jiaxu_luanwu',
                jiaxu_luanwu_userIndex: generalIdx,
                jiaxu_luanwu_remainingIndices: orderedTargets.slice(1).map(g => state.generals.indexOf(g)),
                jiaxu_luanwu_nearestIndices,
                // 距离最近有多人时，允许先点选目标再确认出杀，省掉“确认后二次选目标”
                targetSelectOnRespond: true,
                targetCandidates: jiaxu_luanwu_nearestIndices,
            },
        })
        const nearestNames = jiaxu_luanwu_nearestIndices.map((i: number) => getGeneralName(state.generals[i])).join('、')
        addLog(state, `【${getGeneralName(firstTarget)}】：距离最近的角色为【${nearestNames}】，请出【杀】或放弃（失去1血）`)
    }
    return
}


/** ganning_qixi 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
function useCaseGanningQixi(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    if (!hasSkill(general, 'ganning_qixi')) return { error: '你没有此技能' }
    if (cardIds.length !== 1) return { error: '请选择1张黑色牌' }
    if (targets.length !== 1) return { error: '请选择1名目标' }
    // 支持手牌和装备黑色牌
    const card = findCardInHandOrEquip(general, cardIds[0])
    if (!card) return { error: '找不到该牌' }
    if (card.suit !== CardSuit.SPADE && card.suit !== CardSuit.CLUB) return { error: '须为黑色牌' }
    const target = targets[0]
    // 帷幕检查（过河拆桥是黑色锦囊）
    if (hasWeimu(target)) return { error: '目标发动【帷幕】' }
    // 移除牌
    removeCardFromHandOrEquip(state, general, cardIds[0])
    addLog(state, `【${name}】发动【奇袭】（黑色牌当过河拆桥），对【${getGeneralName(target)}】使用`)
    // 走过河拆桥流程：无懈可击 → TRICK_TARGET_CARD_PICK
    const gIdx = state.generals.indexOf(general)
    const tIdx = state.generals.indexOf(target)
    const effect: DeferredTrickEffect = { type: 'dismantle', userIndex: gIdx, targetIndex: tIdx, triggerJizhi: false }
    const deferred = pushNegateCheck(state, TrickCardName.DISMANTLE, gIdx, tIdx, getGeneralName(target), effect, undefined, card.id)
    if (!deferred) {
        executeDeferredTrickEffect(state, effect)
    }
    return
}


/** chengong_mingce 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
function useCaseChengongMingce(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    if (!hasSkill(general, 'chengong_mingce')) return { error: '你没有此技能' }
    const err = checkOncePerTurn('chengong_mingce')
    if (err) return err
    if (cardIds.length !== 1) return { error: '请选择1张装备牌或【杀】' }
    if (targets.length < 1) return { error: '请选择1名受牌角色' }
    const receiver = targets[0]
    if (receiver === general) return { error: '不能交给自己' }
    // 只能交手牌中的装备牌或【杀】
    const giftCard = general.hand.find(c => c.id === cardIds[0])
    if (!giftCard) return { error: '手牌中找不到此牌' }
    const isSlashCard = giftCard.name === BasicCardName.ATTACK
        || giftCard.name === BasicCardName.FIRE_SLASH
        || giftCard.name === BasicCardName.THUNDER_SLASH
    if (giftCard.category !== CardCategory.EQUIPMENT && !isSlashCard) {
        return { error: '只能交给装备牌或【杀】' }
    }
    // 虚拟杀的目标（可省略=只提供摸牌选项），须在受牌者攻击范围内且不是受牌者自己
    const slashTarget = targets[1]
    if (slashTarget) {
        if (slashTarget === receiver) return { error: '【杀】的目标不能是受牌者自己' }
        // 与 handleBasicCard 保持一致：空城角色不能被【杀】指定
        if (kongchengBlocksTarget(slashTarget)) {
            return { error: `【${getGeneralName(slashTarget)}】发动【空城】，不能成为【杀】的目标` }
        }
        const rangeInfo = getAttackRange(receiver, slashTarget, state.generals)
        if (!rangeInfo.inRange) {
            return { error: `【${getGeneralName(slashTarget)}】不在【${getGeneralName(receiver)}】攻击范围内` }
        }
        if (isZhichiImmune(state, slashTarget)) {
            return { error: `【${getGeneralName(slashTarget)}】发动【智迟】，不能成为【杀】的目标` }
        }
    }
    const removed = removeCardsFromHand([giftCard.id])
    if ('error' in removed) return removed
    receiver.hand.push(...removed)
    markUsed('chengong_mingce')
    addLog(state, `【${name}】发动【明策】，将${cardFullName(giftCard)}交给【${getGeneralName(receiver)}】`)
    // 受牌者二选一（确认=视为使用杀，放弃=摸一张牌）
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(receiver),
        context: {
            skillId: 'chengong_mingce',
            skillName: '明策',
            description: slashTarget
                ? `视为对【${getGeneralName(slashTarget)}】使用一张【杀】，或摸一张牌`
                : '摸一张牌',
            chengong_mingce_slashTargetIndex: slashTarget ? state.generals.indexOf(slashTarget) : -1,
            chengong_mingce_fromIndex: state.generals.indexOf(general),
        },
    })
    return
}


/** xuhuang_jie_duanliang / xuhuang_duanliang 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
function useCaseXuhuangJieDuanliang(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    // 基础 id 查询会同时命中界版的 `xuhuang_jie_duanliang`，所以先按形态确认是不是界徐晃
    const jieDuanliang = hasSkill(general, 'xuhuang_jie_duanliang')
    if (!jieDuanliang && !hasSkill(general, 'xuhuang_duanliang')) return { error: '你没有此技能' }
    if (cardIds.length !== 1) return { error: '请选择1张黑色非锦囊牌' }
    if (targets.length !== 1) return { error: '请选择1名目标' }
    // 支持手牌和装备牌
    const card = findCardInHandOrEquip(general, cardIds[0])
    if (!card) return { error: '找不到该牌' }
    if (card.suit !== CardSuit.SPADE && card.suit !== CardSuit.CLUB) return { error: '须为黑色牌' }
    if (card.category === CardCategory.TRICK) return { error: '须为黑色非锦囊牌' }
    const target = targets[0]
    // 距离限制：通常需距离1以内；徐晃对距离2的角色无距离限制，界徐晃改为对手牌数不少于自己的角色无限制
    const duanliangDistance = getAttackRange(general, target, state.generals).distance
    const duanliangFree = jieDuanliang
        ? target.hand.length >= general.hand.length
        : duanliangDistance === 2
    if (!hasSkill(general, 'huangyueying_qicai') && !duanliangFree) {
        if (duanliangDistance > 1) return { error: '目标距离太远（需距离1以内）' }
    }
    if (target.abolishedJudgeZone) return { error: '目标的判定区已废除（雄乱）' }
    if (target.judgeZone.some(c => c.name === TrickCardName.SUPPLY_SHORTAGE)) return { error: '目标已有兵粮寸断' }
    const removedCard = detachCardFromHandOrEquip(state, general, cardIds[0])
    if ('error' in removedCard) return removedCard
    // 将此牌当兵粮寸断放入目标判定区
    target.judgeZone.push({
        ...removedCard,
        originalName: removedCard.name,
        originalCategory: removedCard.category,
        originalTrickType: removedCard.trickType,
        name: TrickCardName.SUPPLY_SHORTAGE,
        category: CardCategory.TRICK,
        trickType: TrickType.DELAYED,
    })
    addLog(state, `【${name}】发动【断粮】（黑色牌当兵粮寸断），对【${getGeneralName(target)}】放置`)
    return
}


/** 厉行①（SP于禁）：黑色基本/装备牌当【兵粮寸断】，可对自己用、无距离限制 */
function useCaseYujinSpLixing(a: SkillUseCaseArgs): { error: string } | void {
    const { state, general, name, targets, cardIds } = a
    if (!hasSkill(general, 'yujin_sp_lixing')) return { error: '你没有此技能' }
    if (cardIds.length !== 1) return { error: '请选择1张黑色基本牌或装备牌' }
    if (targets.length !== 1) return { error: '请选择1名目标' }
    const card = findCardInHandOrEquip(general, cardIds[0])
    if (!card) return { error: '找不到该牌' }
    if (card.suit !== CardSuit.SPADE && card.suit !== CardSuit.CLUB) return { error: '须为黑色牌' }
    if (card.category !== CardCategory.BASIC && card.category !== CardCategory.EQUIPMENT) {
        return { error: '须为黑色基本牌或装备牌' }
    }
    const target = targets[0]
    if (!target?.alive) return { error: '目标已死亡' }
    // 文本没有距离限制，也不限制目标：对自己或其他角色都可以
    if (target.abolishedJudgeZone) return { error: '目标的判定区已废除（雄乱）' }
    if (target.judgeZone.some(c => c.name === TrickCardName.SUPPLY_SHORTAGE)) return { error: '目标已有兵粮寸断' }
    const removedCard = detachCardFromHandOrEquip(state, general, cardIds[0])
    if ('error' in removedCard) return removedCard
    target.judgeZone.push({
        ...removedCard,
        originalName: removedCard.name,
        originalCategory: removedCard.category,
        originalTrickType: removedCard.trickType,
        name: TrickCardName.SUPPLY_SHORTAGE,
        category: CardCategory.TRICK,
        trickType: TrickType.DELAYED,
    })
    addLog(state, `【${name}】发动【厉行】（黑色牌当兵粮寸断），对【${getGeneralName(target)}】放置`)
}

/** daqiao_guose 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
function useCaseDaqiaoGuose(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    if (!hasSkill(general, 'daqiao_guose')) return { error: '你没有此技能' }
    // 界版【国色】是出牌阶段限一次、且结算后摸一张牌（另有 daqiao_jie_guose_discard 的拆乐分支），
    // handleUseSkillImpl 会把 daqiao_jie_guose 归一成基础 id 再分派，必须在这里转交。
    if (hasSkill(general, 'daqiao_jie_guose')) return useCaseDaqiaoJieGuose(a)
    if (cardIds.length !== 1) return { error: '请选择1张♦牌' }
    if (targets.length !== 1) return { error: '请选择1名目标' }
    // 支持手牌和装备牌
    const card = findCardInHandOrEquip(general, cardIds[0])
    if (!card) return { error: '找不到该牌' }
    if (card.suit !== CardSuit.DIAMOND) return { error: '须为♦牌' }
    const target = targets[0]
    if (target.abolishedJudgeZone) return { error: '目标的判定区已废除（雄乱）' }
    if (target.judgeZone.some(c => c.name === TrickCardName.OVERINDULGENCE)) return { error: '目标已有乐不思蜀' }
    const removedCard = detachCardFromHandOrEquip(state, general, cardIds[0])
    if ('error' in removedCard) return removedCard
    target.judgeZone.push({
        ...removedCard,
        originalName: removedCard.name,
        originalCategory: removedCard.category,
        originalTrickType: removedCard.trickType,
        name: TrickCardName.OVERINDULGENCE,
        category: CardCategory.TRICK,
        trickType: TrickType.DELAYED,
    })
    addLog(state, `【${name}】发动【国色】（♦牌当乐不思蜀），对【${getGeneralName(target)}】放置`)
    return
}


/** dianwei_jie_qiangxi 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
function useCaseDianweiJieQiangxi(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    if (!hasSkill(general, 'dianwei_jie_qiangxi')) return { error: '你没有此技能' }
    const used = general.qiangxiUsesPhase ?? 0
    if (used >= 2) return { error: '本阶段【强袭】已发动两次' }
    if (targets.length !== 1) return { error: '请选择1名其他角色' }
    const target = targets[0]
    if (target === general) return { error: '不能指定自己' }
    const targetIdx = state.generals.indexOf(target)
    if ((general.qiangxiTargetsPhase ?? []).includes(targetIdx)) {
        return { error: '本阶段已对该角色发动过【强袭】' }
    }
    let paidByCard = false
    if (cardIds.length === 1) {
        const card = findCardInHandOrEquip(general, cardIds[0])
        if (!card) return { error: '找不到该牌' }
        if (card.equipSlot !== EquipSlot.WEAPON) return { error: '须弃置一张武器牌，或受到1点伤害' }
        const removed = detachCardFromHandOrEquip(state, general, cardIds[0])
        if ('error' in removed) return removed
        state.discard.push(removed)
        triggerNishou(state, general, removed)
        paidByCard = true
    }
    general.qiangxiUsesPhase = used + 1
    general.qiangxiTargetsPhase = [...(general.qiangxiTargetsPhase ?? []), targetIdx]
    general.skillsUsedThisTurn.push('dianwei_jie_qiangxi')
    addLog(state, `【${name}】发动【强袭】${paidByCard ? '（弃置武器牌）' : '（受到1点伤害）'}，对【${getGeneralName(target)}】造成1点伤害`)
    if (!paidByCard) dealDamage(state, null, general, 1)
    dealDamage(state, general, target, 1)
    return
}


/** guyong_shenxing / guyong_jie_shenxing 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
function useCaseGuyongShenxing(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    const jieGuyong = hasSkill(general, 'guyong_jie_shenxing')
    if (!jieGuyong && !hasSkill(general, 'guyong_shenxing')) return { error: '你没有此技能' }
    const shenxingSkillId = jieGuyong ? 'guyong_jie_shenxing' : 'guyong_shenxing'
    if (cardIds.length !== 2) return { error: '请选择2张牌' }
    const cards: Card[] = []
    for (const cid of cardIds) {
        const removed = removeCardFromHandOrEquip(state, general, cid)
        if ('error' in removed) return removed
        cards.push(removed)
    }
    const drawn = drawCards(state, 1)
    general.hand.push(...drawn)
    markUsed(shenxingSkillId)
    addLog(state, `【${name}】发动【慎行】，弃置${cards.map(c => cardFullName(c)).join('、')}，摸 ${drawn.length} 张牌`)
    return
}


/** huangquan_jianji 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
function useCaseHuangquanJianji(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    if (!hasSkill(general, 'huangquan_jianji')) return { error: '你没有此技能' }
    const err = checkOncePerTurn('huangquan_jianji')
    if (err) return err
    if (targets.length !== 1) return { error: '请选择1名其他角色' }
    const target = targets[0]
    if (target === general) return { error: '不能指定自己' }
    const drawn = drawCards(state, 1)
    if (drawn.length === 0) return { error: '牌堆为空' }
    markUsed('huangquan_jianji')
    const card = drawn[0]
    target.hand.push(card)
    addLog(state, `【${name}】对【${getGeneralName(target)}】发动【谏计】，其摸一张牌`)
    // 摸到的牌由目标自己决定是否使用，不能替他做主
    const canAuto = (card.category === CardCategory.EQUIPMENT && !!card.equipSlot)
        || (card.name === BasicCardName.PEACH && target.hp < target.maxHp)
        || card.name === TrickCardName.DRAW_TWO
    const canSlash = isCardUsableAsAttack(target, card) && state.generals.some(
        (g) => g.alive && g !== target && getAttackRange(target, g, state.generals).inRange)
    if (!canAuto && !canSlash) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(target),
        context: {
            skillId: 'huangquan_jianji',
            skillName: '谏计',
            description: `是否使用刚摸到的${cardFullName(card)}`,
            huangquan_jianji_cardId: card.id,
            huangquan_jianji_canSlash: canSlash,
        },
    })
    return
}


/** jiangqin_shangyi 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
function useCaseJiangqinShangyi(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    if (!hasSkill(general, 'jiangqin_shangyi')) return { error: '你没有此技能' }
    const err = checkOncePerTurn('jiangqin_shangyi')
    if (err) return err
    if (cardIds.length !== 1) return { error: '请选择1张牌弃置' }
    if (targets.length !== 1) return { error: '请选择1名有手牌的其他角色' }
    const target = targets[0]
    if (target === general) return { error: '不能指定自己' }
    if (target.hand.length === 0) return { error: '目标没有手牌' }
    const removed = removeCardFromHandOrEquip(state, general, cardIds[0])
    if ('error' in removed) return removed
    markUsed('jiangqin_shangyi')
    addLog(state, `【${name}】发动【尚义】，弃置${cardFullName(removed)}`)
    addLog(state, `【${getGeneralName(target)}】观看了【${name}】的手牌：${general.hand.map(c => cardFullName(c)).join('、') || '无'}`)
    addLog(state, `【${name}】观看了【${getGeneralName(target)}】的手牌：${target.hand.map(c => cardFullName(c)).join('、')}`)
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_SHANGYI_PICK,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId: 'jiangqin_shangyi',
            jiangqin_shangyi_targetIndex: state.generals.indexOf(target),
            jiangqin_shangyi_cards: target.hand.map(c => ({
                id: c.id, name: c.name, suit: c.suit, value: c.value, category: c.category,
            })),
        },
    })
    return
}


/** dingfeng_fenxun / dingfeng_jie_fenxun 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
function useCaseDingfengFenxun(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, name, targets,
        checkOncePerTurn, markUsed,
    } = a
    if (!hasSkill(general, 'dingfeng_fenxun')) return { error: '你没有此技能' }
    // 界丁奉的奋迅没有「未对其造成伤害则弃牌」的代价
    const isJie = hasSkill(general, 'dingfeng_jie_fenxun')
    const skillId = isJie ? 'dingfeng_jie_fenxun' : 'dingfeng_fenxun'
    const err = checkOncePerTurn(skillId)
    if (err) return err
    if (targets.length !== 1) return { error: '请选择1名其他角色' }
    const target = targets[0]
    if (target === general) return { error: '不能指定自己' }
    general.fenxunTargetIndex = state.generals.indexOf(target)
    general.fenxunDamagedTarget = false
    general.fenxunNoPenalty = isJie
    markUsed(skillId)
    addLog(state, `【${name}】发动【奋迅】，本回合与【${getGeneralName(target)}】距离视为1`)
    return
}


/** xunyou_qice 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
function useCaseXunyouQice(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    if (!hasSkill(general, 'xunyou_qice')) return { error: '你没有此技能' }
    const qiceUsed = general.skillsUsedThisTurn.filter((id) => id === 'xunyou_qice').length
    if (qiceUsed > (general.qiceBonusThisTurn ?? 0)) {
        return { error: '本阶段【奇策】已使用过' }
    }
    if (general.hand.length === 0) return { error: '你没有手牌可作为奇策的牌' }
    const cost = [...general.hand]
    general.hand = []
    discardCardsOf(state, general, cost)
    markUsed('xunyou_qice')
    addLog(state, `【${name}】发动【奇策】，将 ${cost.length} 张手牌当作普通锦囊使用`)
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_QICE_PICK,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId: 'xunyou_qice',
            xunyou_qice_targetIndices: data.targetIndices ?? [],
        },
    })
    return
}


/** xunyou_zu_qice 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
function useCaseXunyouZuQice(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    if (!hasSkill(general, 'xunyou_zu_qice')) return { error: '你没有此技能' }
    if (general.skillsUsedThisTurn.includes('xunyou_zu_qice')) {
        return { error: '本阶段【奇策】已使用过' }
    }
    if (general.hand.length === 0) return { error: '你没有手牌可作为奇策的牌' }
    const zqCost = [...general.hand]
    general.hand = []
    discardCardsOf(state, general, zqCost)
    markUsed('xunyou_zu_qice')
    addLog(state, `【${name}】发动【奇策】，将 ${zqCost.length} 张手牌当作普通锦囊使用`)
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_QICE_PICK,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId: 'xunyou_zu_qice',
            xunyou_qice_targetIndices: data.targetIndices ?? [],
        },
    })
    return
}


/** guanqiujian_qingce 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
function useCaseGuanqiujianQingce(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    if (!hasSkill(general, 'guanqiujian_qingce')) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '只能在出牌阶段发动' }
    if ((general.generalPile?.length ?? 0) === 0) return { error: '你没有“荣”' }
    const qcRong = general.generalPile!.pop()!
    state.discard.push(qcRong)
    addLog(state, `【${name}】发动【清侧】，移去一张“荣”（剩余${general.generalPile!.length}）`)
    const qcCandidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && hasCardInArea(g))
        .map(({ i }) => i)
    if (qcCandidates.length === 0) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId: 'guanqiujian_qingce', skillName: '清侧',
            description: '弃置场上的一张牌', candidateIndices: qcCandidates,
        },
    })
    return
}


/** dengai_jixi 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
function useCaseDengaiJixi(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    if (!hasSkill(general, 'dengai_jixi')) return { error: '你没有此技能' }
    if ((general.generalPile?.length ?? 0) === 0) return { error: '你没有“田”' }
    if (targets.length !== 1) return { error: '请选择1名目标角色' }
    const target = targets[0]
    if (target === general) return { error: '不能指定自己' }
    const rangeInfo = getAttackRange(general, target, state.generals)
    if (rangeInfo.distance > 1 && !hasSkill(general, 'huangyueying_qicai')) {
        return { error: '目标距离太远（需距离1以内）' }
    }
    if (hasWeimu(target)) return { error: '目标发动【帷幕】' }
    const tian = general.generalPile!.pop()!
    state.discard.push(tian)
    addLog(state, `【${name}】发动【急袭】，将一张“田”当【顺手牵羊】对【${getGeneralName(target)}】使用`)
    const gIdx = state.generals.indexOf(general)
    const tIdx = state.generals.indexOf(target)
    const effect: DeferredTrickEffect = { type: 'steal', userIndex: gIdx, targetIndex: tIdx, triggerJizhi: false }
    const deferred = pushNegateCheck(state, TrickCardName.STEAL, gIdx, tIdx, getGeneralName(target), effect, undefined, tian.id)
    if (!deferred) executeDeferredTrickEffect(state, effect)
    return
}


/** zumao_yinbing 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
function useCaseZumaoYinbing(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    if (!hasSkill(general, 'zumao_yinbing')) return { error: '你没有此技能' }
    const err = checkOncePerTurn('zumao_yinbing')
    if (err) return err
    if (cardIds.length === 0) return { error: '请选择非基本牌' }
    const moved: Card[] = []
    for (const cid of cardIds) {
        const card = findCardInHandOrEquip(general, cid)
        if (!card) return { error: '找不到选择的牌' }
        if (card.category === CardCategory.BASIC) return { error: '只能选择非基本牌' }
        const removed = detachCardFromHandOrEquip(state, general, cid)
        if ('error' in removed) return removed
        moved.push(removed)
    }
    general.generalPile!.push(...moved)
    triggerLiangyin(state, 'out')
    markUsed('zumao_yinbing')
    addLog(state, `【${name}】发动【引兵】，将 ${moved.length} 张牌置于武将牌上`)
    enterDiscardPhaseOrSkip(state, general)
    return
}


/** xuyou_chenglue 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
function useCaseXuyouChenglue(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkLimited, markLimited, removeCardsFromHand,
    } = a
    if (!hasSkill(general, 'xuyou_chenglue')) return { error: '你没有此技能' }
    // 成略文本是「转换技，出牌阶段限一次」：转换技会被 skillMaxUses 判为动态上限，
    // 中央的阶段护栏不接管，这里必须自己按阶段实例计数（同回合第二个出牌阶段要能再发）
    if (skillUsesInPhase(general, currentPhaseKey(state), 'xuyou_chenglue') >= 1) {
        return { error: '本阶段已发动过，次数已用完' }
    }
    const isYang = general.chenglueYang !== false
    const drawCount = isYang ? 1 : 2
    const discardCount = isYang ? 2 : 1
    if (general.hand.length + drawCount < discardCount) return { error: '手牌不足，无法发动【成略】' }
    general.chenglueYang = !isYang
    const drawn = drawForGeneral(state, general, drawCount)
    general.hand.push(...drawn)
    addLog(state, `【${name}】发动【成略】（${isYang ? '阳' : '阴'}），摸${drawn.length}张牌，须弃置${discardCount}张手牌`)
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId: 'xuyou_chenglue',
            skillName: '成略',
            description: `弃置${discardCount}张手牌（弃置牌的花色本回合无距离与次数限制）`,
            count: discardCount,
            mode: 'discard',
        },
    })
    return
}


/** handang_gongqi 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
function useCaseHandangGongqi(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    if (!hasSkill(general, 'handang_gongqi')) return { error: '你没有此技能' }
    const errGq = checkOncePerTurn('handang_gongqi')
    if (errGq) return errGq
    if (cardIds.length !== 1) return { error: '请选择一张牌弃置' }
    const gqCard = findCardInHandOrEquip(general, cardIds[0])
    if (!gqCard) return { error: '找不到该牌' }
    const gqIsEquip = gqCard.category === CardCategory.EQUIPMENT
    const gqRemoved = removeCardFromHandOrEquip(state, general, gqCard.id)
    if ('error' in gqRemoved) return gqRemoved
    markUsed('handang_gongqi')
    general.infiniteRangePhase = true
    general.gongqiSuit = gqCard.suit
    addLog(state, `【${name}】发动【弓骑】，弃置${cardFullName(gqCard)}，本阶段攻击范围无限且${SUIT_SYMBOL[gqCard.suit]}【杀】不计入次数限制`)
    if (gqIsEquip) {
        const gqTargets = state.generals
            .map((g, idx) => ({ g, idx }))
            .filter(({ g }) => g.alive && g !== general
                && (g.hand.length > 0 || Object.values(g.equip).some(Boolean)))
            .map(({ idx }) => idx)
        if (gqTargets.length > 0) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_CHOOSE_TARGET,
                targetGeneralIndex: state.generals.indexOf(general),
                context: {
                    skillId: 'handang_gongqi',
                    skillName: '弓骑',
                    description: '弃置一名其他角色的一张牌',
                    candidateIndices: gqTargets,
                },
            })
        }
    }
    return
}


/** handang_jiefan 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
function useCaseHandangJiefan(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    if (!hasSkill(general, 'handang_jiefan')) return { error: '你没有此技能' }
    const errJf = checkLimited('handang_jiefan')
    if (errJf) return errJf
    if (targets.length !== 1) return { error: '请选择一名角色' }
    const jfTarget = targets[0]
    const jfTargetIdx = state.generals.indexOf(jfTarget)
    const jfSeq = state.generals
        .map((g, idx) => ({ g, idx }))
        .filter(({ g, idx }) => g.alive && idx !== jfTargetIdx
            && getAttackRange(g, jfTarget, state.generals).inRange)
        .map(({ idx }) => idx)
    // 没有攻击范围内含其的角色时发动毫无意义，不能白白消耗限定技
    if (jfSeq.length === 0) return { error: '没有攻击范围内含该角色的其他角色' }
    markLimited('handang_jiefan')
    // 第一轮发动：此回合结束时复原，可再用一次（轮 = roundSerial，第 0 轮即首轮）
    if ((state.roundSerial ?? 0) === 0) general.jiefanRestoreTurn = state.turnSerial
    addLog(state, `【${name}】发动【解烦】，攻击范围内含【${getGeneralName(jfTarget)}】的角色依次选择`)
    const jfFirst = jfSeq.shift()!
    const jfFirstGeneral = state.generals[jfFirst]
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: jfFirst,
        context: {
            skillId: 'handang_jiefan',
            skillName: '解烦',
            description: `弃置一张武器牌，或令【${getGeneralName(jfTarget)}】摸一张牌`,
            options: [
                ...(jfFirstGeneral.equip[EquipSlot.WEAPON]
                    ? [{ action: 'discard', label: '弃置一张武器牌' }] : []),
                { action: 'draw', label: `令【${getGeneralName(jfTarget)}】摸一张牌` },
            ],
            handang_jiefan_targetIndex: jfTargetIdx,
            handang_jiefan_remaining: jfSeq,
        },
    })
    return
}


/** masu_sanyao 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
function useCaseMasuSanyao(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    if (!hasSkill(general, 'masu_sanyao')) return { error: '你没有此技能' }
    const errSy = checkOncePerTurn('masu_sanyao')
    if (errSy) return errSy
    if (cardIds.length === 0) return { error: '请弃置至少一张牌' }
    const syOthers = state.generals.filter(g => g.alive && g !== general)
    if (syOthers.length === 0) return { error: '没有其他存活角色' }
    const syMaxHp = Math.max(...syOthers.map(g => g.hp))
    const syCandidates = syOthers
        .filter(g => g.hp === syMaxHp)
        .map(g => state.generals.indexOf(g))
    // 弃置张数与目标数必须相等：目标不够时只弃置等量的牌
    const syCount = Math.min(cardIds.length, syCandidates.length)
    const syCost = cardIds.slice(0, syCount)
    for (const id of syCost) {
        if (!findCardInHandOrEquip(general, id)) return { error: '找不到该牌' }
    }
    markUsed('masu_sanyao')
    const syDiscarded: Card[] = []
    for (const id of syCost) {
        const removed = removeCardFromHandOrEquip(state, general, id)
        if ('error' in removed) return removed
        syDiscarded.push(removed)
    }
    addLog(state, `【${name}】发动【散谣】，弃置${syDiscarded.length}张牌`
        + `（${syDiscarded.map(c => cardFullName(c)).join('、')}）`)
    if (syCandidates.length <= syDiscarded.length) {
        for (const idx of syCandidates) {
            const victim = state.generals[idx]
            if (!victim?.alive) continue
            addLog(state, `【${name}】【散谣】对【${getGeneralName(victim)}】造成1点伤害`)
            dealDamage(state, general, victim, 1)
        }
        return
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId: 'masu_sanyao_target',
            skillName: '散谣',
            description: `选择${syDiscarded.length}名体力值最大的角色各造成1点伤害`,
            candidateIndices: syCandidates,
            multi: true,
            maxPicks: syDiscarded.length,
        },
    })
    return
}


/** cenhun_jishe 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
function useCaseCenhunJishe(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    if (!hasSkill(general, 'cenhun_jishe')) return { error: '你没有此技能' }
    if (getHandLimit(general) <= 0) return { error: '手牌上限为0，不能发动【极奢】' }
    const jsheDrawn = drawForGeneral(state, general, 1)
    general.hand.push(...jsheDrawn)
    general.handLimitDelta = (general.handLimitDelta ?? 0) - 1
    general.jisheCount = (general.jisheCount ?? 0) + 1
    addLog(state, `【${name}】发动【极奢】，摸${jsheDrawn.length}张牌，本回合手牌上限-1`)
    return
}


/** simayi_jing_jiaozhao / _mod1 / _mod2 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
/** xiahoushi_yanyu 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
function useCaseXiahoushiYanyu(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    if (!hasSkill(general, 'xiahoushi_yanyu')) return { error: '你没有此技能' }
    if (cardIds.length !== 1) return { error: '请选择一张【杀】重铸' }
    const yyCard = general.hand.find(c => c.id === cardIds[0])
    if (!yyCard || !isCardUsableAsAttack(general, yyCard)) return { error: '请选择一张【杀】' }
    general.hand.splice(general.hand.indexOf(yyCard), 1)
    state.discard.push(yyCard)
    general.yanyuRecast = (general.yanyuRecast ?? 0) + 1
    // 重铸同样是“失去【杀】”，计入本阶段的两张门槛
    noteYanyuSlashLost(state, general, yyCard)
    const yyDrawn = drawForGeneral(state, general, 1)
    general.hand.push(...yyDrawn)
    addLog(state, `【${name}】发动【燕语】重铸一张【杀】，摸${yyDrawn.length}张牌（本阶段已失去${general.yanyuLostSlashes ?? 0}张【杀】）`)
    return
}


/** gongsunyuan_jie_huaiyi（界公孙渊）的主动技结算：一种颜色摸一张并本阶段限两次 */
function useCaseGongsunyuanJieHuaiyi(a: SkillUseCaseArgs): { error: string } | void {
    const { state, general, name } = a
    if (!hasSkill(general, 'gongsunyuan_jie_huaiyi')) return { error: '你没有此技能' }
    const hyLimit = general.huaiyiLimitPhase ?? 1
    const hyUsed = general.huaiyiUsesPhase ?? 0
    if (hyUsed >= hyLimit) return { error: '本阶段已使用过此技能' }
    if (general.hand.length === 0) return { error: '没有手牌可展示' }
    const hyRed = general.hand.filter(c => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND).length
    const hyBlack = general.hand.length - hyRed
    general.huaiyiUsesPhase = hyUsed + 1
    addLog(state, `【${name}】发动【怀异】，展示${general.hand.length}张手牌`)
    markDaili(state, general, [...general.hand])
    if (hyRed === 0 || hyBlack === 0) {
        const hyDrawn = drawForGeneral(state, general, 1)
        general.hand.push(...hyDrawn)
        addLog(state, `【${name}】【怀异】手牌只有一种颜色，摸${hyDrawn.length}张牌`)
        if ((general.huaiyiLimitPhase ?? 1) < 2) {
            general.huaiyiLimitPhase = 2
            addLog(state, `【${name}】【怀异】本阶段改为限两次`)
        }
        return
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId: 'gongsunyuan_jie_huaiyi',
            skillName: '怀异',
            description: `弃置一种颜色的所有手牌（红${hyRed}张 / 黑${hyBlack}张），然后获得等量其他角色的各一张牌`,
            gongsunyuan_huaiyi_redCount: hyRed,
            gongsunyuan_huaiyi_blackCount: hyBlack,
            options: [
                { action: 'red', label: `弃置所有红色手牌（${hyRed}张）` },
                { action: 'black', label: `弃置所有黑色手牌（${hyBlack}张）` },
            ],
        },
    })
    return
}

/** gongsunyuan_huaiyi 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
function useCaseGongsunyuanHuaiyi(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    if (!hasSkill(general, 'gongsunyuan_huaiyi')) return { error: '你没有此技能' }
    const errHy = checkOncePerTurn('gongsunyuan_huaiyi')
    if (errHy) return errHy
    if (general.hand.length === 0) return { error: '没有手牌可展示' }
    const gongsunyuan_huaiyi_redCount = general.hand.filter(c => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND).length
    const gongsunyuan_huaiyi_blackCount = general.hand.length - gongsunyuan_huaiyi_redCount
    if (gongsunyuan_huaiyi_redCount === 0 || gongsunyuan_huaiyi_blackCount === 0) return { error: '手牌须包含两种颜色' }
    markUsed('gongsunyuan_huaiyi')
    addLog(state, `【${name}】发动【怀异】，展示${general.hand.length}张手牌`)
    markDaili(state, general, [...general.hand])
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId: 'gongsunyuan_huaiyi',
            skillName: '怀异',
            description: `弃置一种颜色的所有手牌（红${gongsunyuan_huaiyi_redCount}张 / 黑${gongsunyuan_huaiyi_blackCount}张），然后获得等量其他角色的各一张牌`,
            gongsunyuan_huaiyi_redCount,
            gongsunyuan_huaiyi_blackCount,
            options: [
                { action: 'red', label: `弃置所有红色手牌（${gongsunyuan_huaiyi_redCount}张）` },
                { action: 'black', label: `弃置所有黑色手牌（${gongsunyuan_huaiyi_blackCount}张）` },
            ],
        },
    })
    return
}


/** caifuren_xianzhou 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
function useCaseCaifurenXianzhou(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    if (!hasSkill(general, 'caifuren_xianzhou')) return { error: '你没有此技能' }
    const errL = checkLimited('caifuren_xianzhou')
    if (errL) return errL
    if (targets.length !== 1) return { error: '请选择1名其他角色' }
    const target = targets[0]
    if (target === general) return { error: '不能指定自己' }
    const give: Card[] = []
    for (const slot of Object.values(EquipSlot)) {
        if (general.equip[slot]) {
            give.push(general.equip[slot]!)
            clearEquipSlot(state, general, slot)
            triggerXiaoji(state, general)
        }
    }
    if (give.length === 0) return { error: '你的装备区没有牌' }
    target.hand.push(...give)
    markLimited('caifuren_xianzhou')
    addLog(state, `【${name}】发动【献州】，将 ${give.length} 张装备牌交给【${getGeneralName(target)}】`)
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(target),
        context: {
            skillId: 'caifuren_xianzhou',
            skillName: '献州',
            description: `令蔡夫人回复${give.length}点体力，或对其攻击范围内的至多${give.length}名角色各造成1点伤害`,
            options: [
                { action: 'heal', label: `令蔡夫人回复 ${give.length} 点体力` },
                { action: 'damage', label: `对其攻击范围内的至多 ${give.length} 名角色各造成1点伤害` },
            ],
            caifuren_xianzhou_userIndex: state.generals.indexOf(general),
            caifuren_xianzhou_count: give.length,
            caifuren_xianzhou_chooserIndex: state.generals.indexOf(target),
        },
    })
    return
}


/** equip_zhangba_spear 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
/** sunxiu_yanzhu 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
function useCaseSunxiuYanzhu(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    if (!hasSkill(general, 'sunxiu_yanzhu')) return { error: '你没有此技能' }
    const yzErr = checkOncePerTurn('sunxiu_yanzhu'); if (yzErr) return yzErr
    const yzTarget = targets[0]
    if (!yzTarget) return { error: '请选择一名其他角色' }
    if (yzTarget === general) return { error: '不能选择自己' }
    // 修改后的宴诛：直接令一名其他角色获得“诛”
    if (general.yanzhuModified) {
        markUsed('sunxiu_yanzhu')
        yzTarget.yanzhuMarked = true
        addLog(state, `【${name}】发动【宴诛】，令【${getGeneralName(yzTarget)}】获得“诛”直到其下个回合开始`)
        return
    }
    const yzHasEquip = Object.values(yzTarget.equip).some(Boolean)
    if (yzTarget.hand.length === 0 && !yzHasEquip) return { error: '该角色没有牌' }
    markUsed('sunxiu_yanzhu')
    const yzOptions: { action: string; label: string }[] = [
        { action: 'discard', label: '弃置一张牌并获得“诛”直到其下个回合开始' },
    ]
    if (yzHasEquip) {
        yzOptions.push({
            action: 'equip',
            label: '令【孙休】获得你装备区里的所有牌，然后其修改【宴诛】',
        })
    }
    addLog(state, `【${name}】发动【宴诛】，令【${getGeneralName(yzTarget)}】选择一项`)
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(yzTarget),
        context: {
            skillId: 'sunxiu_yanzhu',
            skillName: '宴诛',
            description: '选择一项',
            options: yzOptions,
            sunxiu_yanzhu_ownerIndex: state.generals.indexOf(general),
        },
    })
    return
}


/** zhuzhi_anguo 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
/** zhangxiu_xiongluan 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
function useCaseZhangxiuXiongluan(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    if (!hasSkill(general, 'zhangxiu_xiongluan')) return { error: '你没有此技能' }
    const xlErr = checkLimited('zhangxiu_xiongluan'); if (xlErr) return xlErr
    const xlTarget = targets[0]
    if (!xlTarget) return { error: '请选择一名其他角色' }
    if (xlTarget === general) return { error: '不能选择自己' }
    markLimited('zhangxiu_xiongluan')
    if (general.judgeZone.length > 0) {
        state.discard.push(...general.judgeZone)
        general.judgeZone = []
    }
    for (const slot of Object.values(EquipSlot)) {
        const eq = general.equip[slot]
        if (!eq) continue
        clearEquipSlot(state, general, slot)
        state.discard.push(eq)
        triggerXiaoji(state, general)
        triggerNishou(state, general, eq)
    }
    general.abolishedJudgeZone = true
    general.abolishedSlots = [...new Set([...(general.abolishedSlots ?? []), ...Object.values(EquipSlot)])]
    general.xiongluanTarget = state.generals.indexOf(xlTarget)
    general.xiongluanTurn = state.turnSerial
    xlTarget.handForbiddenTurn = state.turnSerial
    addLog(state, `【${name}】发动【雄乱】，废除判定区与装备区：本回合对【${getGeneralName(xlTarget)}】使用牌无距离和次数限制，且其不能使用或打出手牌`)
    return
}


/** zhonghui_paiyi 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
function useCaseZhonghuiPaiyi(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    if (!hasSkill(general, 'zhonghui_paiyi')) return { error: '你没有此技能' }
    const pyLimit = general.paiyiLimitPhase ?? 1
    if ((general.paiyiUsesPhase ?? 0) >= pyLimit) {
        return { error: `本阶段【排异】已发动 ${general.paiyiUsesPhase ?? 0}/${pyLimit} 次` }
    }
    if (pileCount(general) === 0) return { error: '没有“权”可以移去' }
    const pyTarget = targets[0]
    if (!pyTarget) return { error: '请选择一名角色' }
    general.paiyiUsesPhase = (general.paiyiUsesPhase ?? 0) + 1
    general.skillsUsedThisTurn.push('zhonghui_paiyi')
    const pyCard = general.generalPile!.pop()!
    state.discard.push(pyCard)
    addLog(state, `【${name}】发动【排异】，移去一张“权”（剩余${pileCount(general)}），选择【${getGeneralName(pyTarget)}】`)
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId: 'zhonghui_paiyi',
            skillName: '排异',
            description: `对【${getGeneralName(pyTarget)}】选择一项`,
            options: [
                { action: 'draw', label: '令其摸两张牌' },
                { action: 'damage', label: '对其造成1点伤害' },
            ],
            zhonghui_paiyi_targetIndex: state.generals.indexOf(pyTarget),
        },
    })
    return
}


/** zhangchunhua_jianmie 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
function useCaseZhangchunhuaJianmie(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    if (!hasSkill(general, 'zhangchunhua_jianmie')) return { error: '你没有此技能' }
    const jmErr = checkOncePerTurn('zhangchunhua_jianmie'); if (jmErr) return jmErr
    const jmTarget = targets[0]
    if (!jmTarget) return { error: '请选择一名其他角色' }
    if (jmTarget === general) return { error: '不能选择自己' }
    markUsed('zhangchunhua_jianmie')
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId: 'zhangchunhua_jianmie',
            skillName: '翦灭',
            description: `与【${getGeneralName(jmTarget)}】各选择一种颜色，弃置该颜色的所有手牌`,
            options: [
                { action: 'red', label: '红色' },
                { action: 'black', label: '黑色' },
            ],
            zhangchunhua_jianmie_opponentIndex: state.generals.indexOf(jmTarget),
        },
    })
    return
}


/** zhuran_danshou 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
function useCaseZhuranDanshou(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    if (!hasSkill(general, 'zhuran_danshou')) return { error: '你没有此技能' }
    if (!hasCardInArea(general)) return { error: '你没有牌' }
    const dsTarget = targets[0]
    if (!dsTarget) return { error: '请选择一名角色' }
    const dsUsed = general.danshouItems ?? []
    const dsHasCards = hasCardInArea(dsTarget)
    const dsOptions: { action: string; label: string }[] = []
    if (!dsUsed.includes(1) && dsHasCards) {
        dsOptions.push({ action: '1', label: '①弃置其一张牌' })
    }
    if (!dsUsed.includes(2) && dsHasCards) {
        dsOptions.push({ action: '2', label: '②获得其一张牌' })
    }
    if (!dsUsed.includes(3)) {
        dsOptions.push({ action: '3', label: '③对其造成1点伤害' })
    }
    if (!dsUsed.includes(4)) {
        dsOptions.push({ action: '4', label: '④你与其各摸两张牌' })
    }
    if (dsOptions.length === 0) return { error: '本阶段可执行的项已用尽' }
    general.skillsUsedThisTurn.push('zhuran_danshou')
    addLog(state, `【${name}】发动【胆守】，选择【${getGeneralName(dsTarget)}】`)
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId: 'zhuran_danshou',
            skillName: '胆守',
            description: `选择一项执行（然后须弃置本次序号数张牌）`,
            options: dsOptions,
            zhuran_danshou_targetIndex: state.generals.indexOf(dsTarget),
        },
    })
    return
}


/** mizhu_ziyuan 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
function useCaseMizhuZiyuan(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    if (!hasSkill(general, 'mizhu_ziyuan')) return { error: '你没有此技能' }
    const zyErr = checkOncePerTurn('mizhu_ziyuan'); if (zyErr) return zyErr
    const zyTarget = targets[0]
    if (!zyTarget) return { error: '请选择一名其他角色' }
    if (zyTarget === general) return { error: '不能选择自己' }
    if (!hasSubsetSum(general.hand, 13)) return { error: '没有点数之和为13的牌' }
    markUsed('mizhu_ziyuan')
    addLog(state, `【${name}】发动【资援】，选择【${getGeneralName(zyTarget)}】`)
    askPickCard(state, general, 'mizhu_ziyuan', '资援',
        '选择任意张点数之和为13的牌交给该角色', {
        count: general.hand.length,
        mode: 'give',
        extra: { mizhu_ziyuan_targetIndex: state.generals.indexOf(zyTarget) },
    })
    return
}


/** caorui_mingjian 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
function useCaseCaoruiMingjian(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    if (!hasSkill(general, 'caorui_mingjian')) return { error: '你没有此技能' }
    const mjErr = checkOncePerTurn('caorui_mingjian'); if (mjErr) return mjErr
    const mjTarget = targets[0]
    if (!mjTarget) return { error: '请选择一名其他角色' }
    if (mjTarget === general) return { error: '不能选择自己' }
    if (general.hand.length === 0) return { error: '你没有手牌可以交给其' }
    markUsed('caorui_mingjian')
    const mjCards = [...general.hand]
    general.hand = []
    mjTarget.hand.push(...mjCards)
    mjTarget.mingjianBonus = true
    mjTarget.mingjianHuituoOwner = indexOfGeneral(state, general)
    addLog(state, `【${name}】发动【明鉴】，将${mjCards.length}张手牌交给【${getGeneralName(mjTarget)}】，其下个回合手牌上限+1、使用【杀】次数上限+1，首次造成伤害后【${name}】可发动一次【恢拓】`)
    return
}


/** liru_mieji 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
function useCaseLiruMieji(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    if (!hasSkill(general, 'liru_mieji')) return { error: '你没有此技能' }
    const mjErr = checkOncePerTurn('liru_mieji'); if (mjErr) return mjErr
    const mjTarget = targets[0]
    if (!mjTarget || mjTarget === general) return { error: '请选择一名有牌的其他角色' }
    const mjTargetHasCard = mjTarget.hand.length > 0
        || Object.values(mjTarget.equip).some(Boolean)
    if (!mjTargetHasCard) return { error: '该角色没有牌' }
    const isBlackTrick = (c: Card) => c.category === CardCategory.TRICK
        && (c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB)
    const mjCard = cardIds.length > 0
        ? general.hand.find(c => c.id === cardIds[0] && isBlackTrick(c))
        : general.hand.find(isBlackTrick)
    if (!mjCard) return { error: '需要将一张黑色锦囊牌置于牌堆顶' }
    markUsed('liru_mieji')
    general.hand.splice(general.hand.indexOf(mjCard), 1)
    state.deck.unshift(mjCard)
    const mjTrickHand = mjTarget.hand.filter(c => c.category === CardCategory.TRICK)
    const mjNonTrickCount = mjTarget.hand.filter(c => c.category !== CardCategory.TRICK).length
        + Object.values(mjTarget.equip).filter(Boolean).length
    const mjOptions: { action: string; label: string }[] = []
    if (mjTrickHand.length > 0) mjOptions.push({ action: 'give_trick', label: '交给你一张锦囊牌' })
    if (mjNonTrickCount > 0) mjOptions.push({ action: 'discard_two', label: '依次弃置两张非锦囊牌' })
    if (mjOptions.length === 0) return
    addLog(state, `【${name}】发动【灭计】，将${cardFullName(mjCard)}置于牌堆顶，令【${getGeneralName(mjTarget)}】选择一项`)
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(mjTarget),
        context: {
            skillId: 'liru_mieji',
            skillName: '灭计',
            description: '选择一项：交给其一张锦囊牌，或依次弃置两张非锦囊牌',
            options: mjOptions,
            liru_mieji_ownerIndex: state.generals.indexOf(general),
        },
    })
    return
}


/** liru_fencheng 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
function useCaseLiruFencheng(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    if (!hasSkill(general, 'liru_fencheng')) return { error: '你没有此技能' }
    const fcErr = checkLimited('liru_fencheng'); if (fcErr) return fcErr
    // 焚城：其他角色从使用者下家开始按逆时针依次选择
    const fcOrder: number[] = []
    for (const g of getDirectionalTargets(state, general, 'counterclockwise')) {
        const gi = state.generals.indexOf(g)
        if (gi !== state.generals.indexOf(general) && !fcOrder.includes(gi)) fcOrder.push(gi)
    }
    if (fcOrder.length === 0) return { error: '没有其他角色' }
    markLimited('liru_fencheng')
    addLog(state, `【${name}】发动【焚城】，所有其他角色依次选择弃牌或受到2点火焰伤害`)
    pushFenchengStep(state, fcOrder, 0, 1, state.generals.indexOf(general))
    return
}


export function handleUseSkillImpl(
    state: GameState,
    playerId: string,
    data: IntentUseSkill
): { error: string } | void {
    const generalOrNull = getActiveGeneral(state)
    if (!generalOrNull || generalOrNull.playerId !== playerId) return { error: '不是你的出牌阶段' }
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '当前不是出牌阶段' }
    const general = generalOrNull
    const requestedSkillId = data.skillId

    const name = getGeneralName(general)
    const targets = resolveTargets(state, data)
    const cardIds = data.cardIds ?? []

    // 界许劭【评鉴】：技能 id 归一化会把 xushao_jie_pingjian 折成旧【评荐】xushao_pingjian，
    // 因此必须在归一化之前单独分派。不限发动次数——每次都会移去一张“访客”，由访客数量自然限次。
    if (data.skillId === 'xushao_jie_pingjian') {
        if (!hasSkill(general, 'xushao_jie_pingjian')) return { error: '你没有此技能' }
        const pjjStart = startXushaoJiePingjian(state, general)
        if (pjjStart && 'error' in pjjStart) return pjjStart
        return
    }

    // 界/竞版技能 id 带 _jie/_jing 段：基础版技能存在时，结算分支统一按基础 id 分派；
    // 只有界版独有（觉醒获得等）的技能保留原 id 走独立分支
    if (data.skillId) {
        const baseSkillId = skillBaseId(data.skillId)
        if (baseSkillId !== data.skillId && getSkillDefById(baseSkillId)) {
            data = { ...data, skillId: baseSkillId }
        }
    }

    // 技能注册表：已迁移的主动技查表即接管，查不到再走下面的旧分派与 switch
    const registeredSkill = getSkillHandler(data.skillId)
    if (registeredSkill) return registeredSkill(state, general, data)

    // 限一次检查工具
    function checkOncePerTurn(skillId: string): { error: string } | void {
        if (general.skillsUsedThisTurn.includes(skillId)) {
            return { error: '本回合已使用过此技能' }
        }
    }
    function markUsed(skillId: string) {
        general.skillsUsedThisTurn.push(skillId)
    }

    // 限定技检查
    function checkLimited(skillId: string): { error: string } | void {
        if (general.usedLimitedSkills.includes(skillId)) {
            return { error: '此限定技已使用' }
        }
    }
    function markLimited(skillId: string) {
        general.usedLimitedSkills.push(skillId)
    }

    // 弃牌工具
    function removeCardsFromHand(ids: string[]): { error: string } | Card[] {
        const cards: Card[] = []
        const indices = ids.map(id => general.hand.findIndex(c => c.id === id))
        if (indices.some(i => i === -1)) return { error: '手牌中找不到指定的牌' }
        // 从后往前删
        const sorted = [...indices].sort((a, b) => b - a)
        for (const idx of sorted) {
            cards.push(general.hand.splice(idx, 1)[0])
        }
        return cards
    }

    // switch 里每个 case 都需要同一批入参；拼一次供所有分支复用
    const caseArgs: SkillUseCaseArgs = {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    }
    // 渐营②（界沮授）是主动用法，id 归一化会折成基础版的被动技 jushou_jianying，
    // 走不到下面的 switch，因此在归一化之后、switch 之前单独分派。
    if (requestedSkillId === 'jushou_jie_jianying') return useCaseJushouJieJianying(caseArgs)
    switch (data.skillId) {

        // ── 龙魂（神赵云）：一至两张同花色的牌当对应牌使用
        case 'zhaoyun_shen_longhun':
            return useCaseZhaoyunShenLonghun(caseArgs)

        // ══ 主动技 ══
        // ── 虎啸（关银屏）：对体力值不小于你的角色造成1点火焰伤害，本回合用牌无距离限制
        case 'guanyinping_huxiao':
            return useCaseGuanyinpingHuxiao(caseArgs)
        // ── 武继（关银屏）：修改【雪恨】直到本阶段结束
        case 'guanyinping_wuji':
            return useCaseGuanyinpingWuji(caseArgs)
        // ── 品第（陈群）：弃一张牌，令一名角色摸/弃X张牌
        case 'chenqun_pindi':
            return useCaseChenqunPindi(caseArgs)
        // ── 驱虎（荀彧）：与体力值大于你的角色拼点
        case 'xunyu_quhu':
            return useCaseXunyuQuhu(caseArgs)
        // ── 天义（太史慈）：与一名角色拼点
        case 'taishici_tianyi':
            return useCaseTaishiciTianyi(caseArgs)
        // ── 陷阵（界高顺）：与一名角色拼点
        case 'gaoshun_xianzhen':
            return useCaseGaoshunXianzhen(caseArgs)
        // ── 长标（界祝融）：任意张手牌当一张无距离限制的【杀】
        case 'zhurong_changbiao':
            return useCaseZhurongChangbiao(caseArgs)
        // ── 魄袭（神甘宁）：观看一名其他角色的手牌，弃置四张不同花色的牌
        case 'ganning_shen_poxi':
            return useCaseGanningShenPoxi(caseArgs)
        // ── 攻心（界吕蒙）：观看一名其他角色的手牌，展示并弃置其中一张♥牌
        case 'lvmeng_jie_gongxin':
            return useCaseLvmengJieGongxin(caseArgs)
        // ── 流矢（曹性）：将一张♥牌置于牌堆顶，视为使用一张无距离与次数限制的【杀】
        case 'caoxing_liushi':
            return useCaseCaoxingLiushi(caseArgs)
        // ── 尽瘁（蒋琬-竞）：与一名其他角色交换位置并失去X点体力
        case 'jiangwan_jing_jincui':
            return useCaseJiangwanJincui(caseArgs)
        // ── 直谏（界张昭张纮）：将装备牌置入其他角色装备区，然后摸一张
        case 'zhangzhao_zhijian':
            return useCaseZhangzhaoZhijian(caseArgs)
        // ── 缔盟（鲁肃）：两名角色交换手牌
        case 'lusu_dimeng':
            return useCaseLusuDimeng(caseArgs)
        // ── 缔盟（界鲁肃）：两名角色交换手牌，代价延后到本阶段结束时弃置
        case 'lusu_jie_dimeng':
            return useCaseLusuJieDimeng(caseArgs)
        // ── 晏如（费祎）：手牌为奇数时摸三张再弃至少半数，为偶数时弃至少半数再摸三张（两种形态各限一次）
        case 'feiyi_yanru':
            return useCaseFeiyiYanru(caseArgs)
        // ── 督粮（李严）：获得一名其他角色一张牌，然后选择一项
        case 'liyan_duliang':
            return useCaseLiyanDuliang(caseArgs)
        // ── 治严（星徐晃）：出牌阶段各限一次，交出手牌或补至体力上限
        case 'xuhuang_xing_zhiyan':
            return useCaseXuhuangXingZhiyan(caseArgs)
        // ── 过论（SP庞统）：展示一名其他角色一张手牌，可与之交换；交换前点数小的一方摸一张
        case 'pangtong_sp_guolun':
            return useCasePangtongSpGuolun(caseArgs)
        // ── 荐言（界徐庶）：出牌阶段限一次，亮出牌堆中一张符合类别/颜色的牌，令一名男性角色获得
        case 'xushu_jianyan':
            return useCaseXushuJianyan(caseArgs)
        // ── 巧说（界简雍）：与一名其他角色拼点
        case 'jianyong_qiaoshuo':
            return useCaseJianyongQiaoshuo(caseArgs)
        // ── 安恤（界步练师）：获得两名角色各一张牌，再交给手牌较少者
        case 'bulianshi_anxu':
            return useCaseBulianshiAnxu(caseArgs)
        // ── 断发（周鲂）：弃置任意张黑色牌，摸等量的牌
        case 'zhoufang_duanfa':
            return useCaseZhoufangDuanfa(caseArgs)
        // ── 酒色（界董卓）：一张手牌或女性角色装备区的一张牌当【酒】
        case 'dongzhuo_jiuse':
            return useCaseDongzhuoJiuse(caseArgs)
        // ── 火计（卧龙诸葛）：红色手牌当【火攻】
        case 'wolong_huoji':
            return useCaseWolongHuoji(caseArgs)
        // ── 晖云（胡班）：一张牌当【火攻】使用
        case 'huban_huiyun':
            return useCaseHubanHuiyun(caseArgs)

        // ── 评荐（许劭）：出牌阶段限一次，随机抽取三个技能并选择一个
        case 'xushao_pingjian':
            return useCaseXushaoPingjian(caseArgs)

        // ── 制衡（极略·神司马懿）：移去1枚“忍”，弃任意张牌摸等量牌
        case 'simayi_shen_zhiheng':
            return useCaseSimayiShenZhiheng(caseArgs)

        // ── 连环（庞统）：一张手牌当【铁索连环】
        case 'pangtong_lianhuan':
            return useCasePangtongLianhuan(caseArgs)

        // ── 涅槃（庞统）：出牌阶段主动发动限定技
        case 'pangtong_niepan':
            return useCasePangtongNiepan(caseArgs)
        // ── 双雄（界颜良文丑）：与弃置牌颜色不同的手牌当【决斗】
        case 'yanliang_shuangxiong':
            return useCaseYanliangShuangxiong(caseArgs)

        // ── 苦肉（黄盖）：出牌阶段，失去1体力，摸2张牌
        case 'huanggai_kurou':
        case 'huanggai_jie_kurou':
            return useCaseHuanggaiKurou(caseArgs)

        // ── 制衡（孙权/孙权-竞）：出牌阶段限一次，弃任意张牌摸等量
        case 'sunquan_zhiheng':
        case 'sunquan_jing_zhiheng':
            return useCaseSunquanZhiheng(caseArgs)

        // ── 青囊（华佗）：出牌阶段限一次，弃1张手牌，目标回复1血
        // ── 秉正（董允）：令一名手牌数≠体力值的角色弃一张手牌或摸一张，之后若相等自己摸一张
        case 'dongyun_bingzheng':
            return useCaseDongyunBingzheng(caseArgs)

        // ── 伪溃（SP曹仁）：失去1点体力，观看一名有手牌的其他角色手牌
        case 'caoren_weikui':
            return useCaseCaorenWeikui(caseArgs)

        case 'huatuo_qingnang':
            return useCaseHuatuoQingnang(caseArgs)

        // ── 结姻（孙尚香）：出牌阶段限一次，弃2手牌选一名已受伤男性，各回复1血
        case 'sunshangxiang_jieyin':
            return useCaseSunshangxiangJieyin(caseArgs)

        // ── 结姻（界孙尚香）：选一名男性角色，弃一张手牌或将一张装备牌置入其装备区
        case 'sunshangxiang_jie_jieyin':
            return useCaseSunshangxiangJieJieyin(caseArgs)

        // ── 国色（界大乔）：方块牌当【乐不思蜀】，或弃♦牌拆场上的【乐不思蜀】；结束后摸一张
        case 'daqiao_jie_guose':
            return useCaseDaqiaoJieGuose(caseArgs)

        // ── 国色（界大乔）第二项：弃一张♦牌，并弃置场上的一张【乐不思蜀】；结束后摸一张
        case 'daqiao_jie_guose_discard':
            return useCaseDaqiaoJieGuoseDiscard(caseArgs)

        // ── 反间（周瑜）：出牌阶段限一次，目标选花色 → 获得你一牌 → 不同受伤
        case 'zhouyu_fanjian':
            return useCaseZhouyuFanjian(caseArgs)

        // ── 挑衅（姜维）：出牌阶段限一次，指定攻击范围内角色（目标须能杀到你），其须对你出杀否则弃其一牌
        case 'jiangwei_tiaoxin':
            return useCaseJiangweiTiaoxin(caseArgs)
        // 徐母的 ☆挑衅与姜维基础挑衅同一份实现（文本一致）
        case 'tiaoxin':
            return useCaseJiangweiTiaoxin(caseArgs)

        // ── 离间（貂蝉 / 界貂蝉）：出牌阶段限一次，弃1牌，依次选两名男性角色，视为后者对前者使用【决斗】
        case 'diaochan_lijian':
            return useCaseDiaochanLijian(caseArgs)

        // ── 离魂（界貂蝉，巧计获得）：出牌阶段限一次，弃1张牌并翻面，获得一名男性角色的所有手牌
        //    该（界貂蝉的）出牌阶段结束时须交给其X张牌（X为其体力值，不超过获得的张数），见 turn-manager
        case 'diaochan_jie_lihun':
            return useCaseDiaochanJieLihun(caseArgs)

        // ── 侵凌（界刘封）：每回合限一次，弃1牌视为使用【杀】；造成伤害则摸1，否则弃置的牌置为“逆”
        case 'liufeng_qinling':
            return useCaseLiufengQinling(caseArgs)

        // ── 仁德（刘备/界刘备）：给牌；界刘备每阶段限制受牌者，并在第二张时视为使用基本牌
        case 'liubei_rende':
        case 'liubei_jie_rende':
            return useCaseLiubeiRende(caseArgs)

        // ── 蛮王（SP孟获）：弃置任意张牌，依次执行等量项
        case 'menghuo_sp_manwang':
            return useCaseMenghuoSpManwang(caseArgs)

        // ── 佐练（蔡瑁）：令至多体力值名角色随机展示一张手牌，再从牌堆/弃牌堆找火【杀】随机交换
        case 'caimao_zuolian':
            return useCaseCaimaoZuolian(caseArgs)

        // ── 义绝（界关羽）：弃一张牌，令一名其他角色展示一张手牌
        case 'guanyu_jie_yijue':
            return useCaseGuanyuJieYijue(caseArgs)

        // ── 忠义（关羽限定技）：将一张红色手牌置于武将牌上至本轮结束，期间己方杀+1伤
        case 'guanyu_zhongyi':
            return useCaseGuanyuZhongyi(caseArgs)

        // ── 椎锋（文鸯）：限两次，失去1点体力，视为使用一张【决斗】
        case 'wenyang_zhuifeng':
            return useCaseWenyangZhuifeng(caseArgs)

        // ── 势斩（界华雄）：令一名其他角色视为对你使用【决斗】，每阶段限两次
        case 'huaxiong_shizhan':
            return useCaseHuaxiongShizhan(caseArgs)

        // ── 奇谋（魏延限定技）：失去任意点体力，换取本回合距离-X、杀次数+X
        case 'weiyan_qimou':
            return useCaseWeiyanQimou(caseArgs)

        // ── 乱武（贾诩限定技）：所有其他角色依次选择：对最近角色出杀或失去1血
        case 'jiaxu_luanwu':
        case 'jiaxu_jie_luanwu':
            return useCaseJiaxuLuanwu(caseArgs)

        // ── 奇袭（甘宁）：黑色牌当过河拆桥
        case 'ganning_qixi':
            return useCaseGanningQixi(caseArgs)

        // ── 明策（陈宫）：出牌阶段限一次，交给一名其他角色一张装备牌或【杀】，
        //     然后其选择：视为对其攻击范围内由陈宫指定的一名角色使用【杀】；或摸一张牌
        case 'chengong_mingce':
            return useCaseChengongMingce(caseArgs)

        // ── 断粮（徐晃）：黑色基本/装备牌当兵粮寸断
        case 'xuhuang_jie_duanliang':
        case 'xuhuang_duanliang':
            return useCaseXuhuangJieDuanliang(caseArgs)

        // ── 厉行（SP于禁）：黑色基本/装备牌当兵粮寸断，无距离限制、可对自己用
        case 'yujin_sp_lixing':
            return useCaseYujinSpLixing(caseArgs)

        // ── 国色（大乔）：方块牌当乐不思蜀
        case 'daqiao_guose':
            return useCaseDaqiaoGuose(caseArgs)

        // ── 强袭（界典韦）：限两次，受到1点伤害或弃一张武器牌，对一名其他角色造成1点伤害
        case 'dianwei_jie_qiangxi':
            return useCaseDianweiJieQiangxi(caseArgs)

        // ── 慎行（顾雍/界顾雍）：弃置两张牌，摸一张牌
        case 'guyong_shenxing':
        case 'guyong_jie_shenxing':
            return useCaseGuyongShenxing(caseArgs)

        // ── 去疾（司马朗）：弃X张牌，令至多X名角色各回复1点体力
        // ── 谏计（黄权）：令一名其他角色摸一张牌，然后其可以使用该牌
        case 'huangquan_jianji':
            return useCaseHuangquanJianji(caseArgs)

        // ── 尚义（蒋钦）：弃一张牌，令一名有手牌的其他角色观看你的手牌，然后你观看其手牌并获得其中一张
        case 'jiangqin_shangyi':
            return useCaseJiangqinShangyi(caseArgs)

        // ── 奋迅（丁奉）：本回合与其距离视为1；若回合结束未对其造成伤害，则弃一张牌
        case 'dingfeng_fenxun':
        // ── 奋迅（界丁奉）：同上，但没有未造成伤害的弃牌代价
        case 'dingfeng_jie_fenxun':
            return useCaseDingfengFenxun(caseArgs)

        // ── 奇策（荀攸）：将所有手牌当一张普通锦囊使用
        case 'xunyou_qice':
            return useCaseXunyouQice(caseArgs)

        // ── 妙弦②（阮瑀）：将最后一张黑色手牌当任意一种普通锦囊使用
        case 'ruanyu_miaoxian': {
            const mxErr = checkOncePerTurn('ruanyu_miaoxian')
            if (mxErr) return mxErr
            if (cardIds.length !== 1) return { error: '请选择你要转化的那张黑色手牌' }
            const mxCard = general.hand.find(c => c.id === cardIds[0])
            if (!mxCard) return { error: '手牌中没有此牌' }
            const mxBlack = general.hand.filter(c => c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB)
            if (mxBlack.length !== 1 || mxBlack[0].id !== mxCard.id) {
                return { error: '【妙弦】：只能将你最后一张黑色手牌转化' }
            }
            general.hand.splice(general.hand.indexOf(mxCard), 1)
            state.discard.push(mxCard)
            markUsed('ruanyu_miaoxian')
            addLog(state, `【${name}】【妙弦】将最后一张黑色手牌${cardFullName(mxCard)}当普通锦囊使用`)
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_QICE_PICK,
                targetGeneralIndex: indexOfGeneral(state, general),
                context: {
                    skillId: 'ruanyu_miaoxian',
                    skillName: '妙弦',
                    ruanyu_miaoxian_suit: mxCard.suit,
                    ruanyu_miaoxian_value: mxCard.value,
                    miaoxianCardId: mxCard.id,
                },
            })
            return
        }

        // ── 奇策（族荀攸·百出授予）：出牌阶段限一次，将所有手牌当任意一张普通锦囊使用
        case 'xunyou_zu_qice':
            return useCaseXunyouZuQice(caseArgs)

        // ── 清侧（毌丘俭）：获得一张“荣”并弃置一张手牌，然后弃置场上的一张牌
        case 'guanqiujian_qingce':
            return useCaseGuanqiujianQingce(caseArgs)

        // ── 急袭（邓艾）：将一张“田”当【顺手牵羊】使用
        case 'dengai_jixi':
            return useCaseDengaiJixi(caseArgs)

        // ── 引兵（祖茂）：将任意张非基本牌置于武将牌上
        case 'zumao_yinbing':
            return useCaseZumaoYinbing(caseArgs)

        // ── 献州（蔡夫人限定技）：将装备区所有牌交给一名其他角色
        // ── 成略（许攸）：转换技，摸牌后弃牌，弃置牌的花色本回合无距离与次数限制
        case 'xuyou_chenglue':
            return useCaseXuyouChenglue(caseArgs)

        // ── 弓骑（韩当）：弃一张牌，本阶段攻击范围无限；弃装备牌可再拆一张
        case 'handang_gongqi':
            return useCaseHandangGongqi(caseArgs)

        // ── 解烦（韩当限定技）：攻击范围内含目标者依次弃武器或让目标摸一张
        case 'handang_jiefan':
            return useCaseHandangJiefan(caseArgs)

        // ── 散谣（马谡）：弃一张牌，对体力值最多 / 手牌数最多者造成1点伤害
        case 'masu_sanyao':
            return useCaseMasuSanyao(caseArgs)

        // ── 极奢（岑昏）：摸一张牌，本回合手牌上限-1
        case 'cenhun_jishe':
            return useCaseCenhunJishe(caseArgs)

        // ── 矫诏（司马懿-竞）：将一张牌当任意基本牌；修改一/二为每轮限一次的额外用法
        case 'simayi_jing_jiaozhao':
        case 'simayi_jing_jiaozhao_mod1':
        case 'simayi_jing_jiaozhao_mod2':
            return useCaseSimayiJieJiaozhao(caseArgs)


        // ── 燕语（夏侯氏）：重铸【杀】；本阶段重铸两张后可为一名男性角色摸两张牌
        case 'xiahoushi_yanyu':
            return useCaseXiahoushiYanyu(caseArgs)

        // ── 怀异（公孙渊）：展示手牌，弃一种颜色，获得等量其他角色的各一张牌
        case 'gongsunyuan_huaiyi':
            return useCaseGongsunyuanHuaiyi(caseArgs)

        // ── 怀异（界公孙渊）：一种颜色 → 摸一张且本阶段改为限两次；两种颜色 → 同本体
        case 'gongsunyuan_jie_huaiyi':
            return useCaseGongsunyuanJieHuaiyi(caseArgs)

        case 'caifuren_xianzhou':
            return useCaseCaifurenXianzhou(caseArgs)

        case 'equip_zhangba_spear':
            return useCaseEquipZhangbaSpear(caseArgs)

        // ── 木牛流马（宝物）：扣置一张手牌 / 移交给别人 / 取回扣置的牌
        case 'equip_muniu_liuma':
            return useCaseEquipMuniuLiuma(state, general, data)

        // ══ ：新增武将主动技 ══
        // ── 宴诛（孙休）：令一名有牌的其他角色选择弃一张牌，或令你获得其装备区的所有牌并失去此技能
        case 'sunxiu_yanzhu':
            return useCaseSunxiuYanzhu(caseArgs)

        // ── 安国（朱治）：目标每有一项为全场最少，其执行对应效果；未执行的分支由你执行
        case 'zhuzhi_anguo':
            return useCaseZhuzhiAnguo(caseArgs)

        // ── 雄乱（张绣）：限定技，废除判定区与装备区并选择一名其他角色
        case 'zhangxiu_xiongluan':
            return useCaseZhangxiuXiongluan(caseArgs)

        // ══ ：新增武将主动技 ══
        // ── 排异（界钟会）：移去一张“权”，令一名角色摸两张牌或受到1点伤害
        case 'zhonghui_paiyi':
            return useCaseZhonghuiPaiyi(caseArgs)

        // ── 翦灭（界张春华）：与一名其他角色各选一种颜色并弃置该颜色所有手牌
        case 'zhangchunhua_jianmie':
            return useCaseZhangchunhuaJianmie(caseArgs)

        // ── 胆守（界朱然）：本阶段每项限一次，选择一名角色执行一项
        case 'zhuran_danshou':
            return useCaseZhuranDanshou(caseArgs)

        // ── 资援（糜竺）：交给一名其他角色任意张点数之和为13的牌
        case 'mizhu_ziyuan':
            return useCaseMizhuZiyuan(caseArgs)

        // ── 明鉴（曹叡）：将所有手牌交给一名其他角色
        case 'caorui_mingjian':
            return useCaseCaoruiMingjian(caseArgs)

        // ── 灭计（李儒）：将一张黑色锦囊牌置于牌堆顶，令一名有手牌的其他角色弃置一张牌
        case 'liru_mieji':
            return useCaseLiruMieji(caseArgs)

        // ── 焚城（李儒）：限定技，从指定角色开始依次弃牌或受到2点火焰伤害
        case 'liru_fencheng':
            return useCaseLiruFencheng(caseArgs)

        default: {
            // 技能包自己登记的主动技（registerSkillUseCase）：核心文件不认具体武将
            const registered = getSkillUseCase(data.skillId)
            if (registered) return registered(caseArgs)
            return { error: `未知技能：${data.skillId}` }
        }
    }
}



// ─────────────────────────────────────────────────────────────
// 响应处理
// ─────────────────────────────────────────────────────────────


/**
 * 带选项的技能结算（SKILL_ACTIVATE_CONFIRM 的 context.options）。
 * 选项按钮由界面渲染，点击后通过 action 进入这里。
 */
/** 叛侵（SP孟获）：记录本阶段弃置的牌 */
function notePanqinDiscard(state: GameState, general: GeneralInstance, cards: Card[]): void {
    if (!general.panqinOwned) return
    const key = state.turnPhase === TurnPhase.DISCARD ? 'discard' : 'action'
    if (general.panqinPhaseKey !== key) {
        general.panqinPhaseKey = key
        general.panqinDiscardIds = []
        general.panqinAskedPhase = undefined
    }
    general.panqinDiscardIds = [...new Set([...(general.panqinDiscardIds ?? []), ...cards.map(c => c.id)])]
}


/** 蛮王（SP孟获）：逐项执行（1 获得叛侵 / 2 摸一 / 3 回复 / 4 摸二并失去叛侵） */
export function runManwangItem(state: GameState, general: GeneralInstance, step: number, remaining: number): void {
    if (!general.alive) return
    const name = getGeneralName(general)
    switch (step) {
        case 1:
            if (!(general.acquiredSkills ?? []).includes('menghuo_sp_panqin')) general.acquiredSkills.push('menghuo_sp_panqin')
            general.panqinOwned = true
            addLog(state, `【${name}】【蛮王】获得技能【叛侵】`)
            break
        case 2: {
            const mwDrawn = drawForGeneral(state, general, 1)
            general.hand.push(...mwDrawn)
            addLog(state, `【${name}】【蛮王】摸${mwDrawn.length}张牌`)
            break
        }
        case 3:
            if (general.hp < general.maxHp) {
                recoverHp(state, general, 1)
                addLog(state, `【${name}】【蛮王】回复1点体力（${general.hp}/${general.maxHp}）`)
            } else {
                addLog(state, `【${name}】【蛮王】体力已满，未回复`)
            }
            break
        case 4: {
            const mwDrawn = drawForGeneral(state, general, 2)
            general.hand.push(...mwDrawn)
            general.acquiredSkills = (general.acquiredSkills ?? []).filter(id => id !== 'menghuo_sp_panqin')
            general.panqinOwned = false
            addLog(state, `【${name}】【蛮王】摸${mwDrawn.length}张牌并失去【叛侵】`)
            break
        }
    }
    if (remaining > 1) {
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(general),
            context: {
                skillId: 'menghuo_sp_manwang_item', skillName: '蛮王', autoExecute: true,
                menghuo_sp_manwang_step: step + 1, menghuo_sp_manwang_item_remaining: remaining - 1,
            },
        })
    }
}


/** 是否存在点数之和恰好为 target 的牌子集（资援） */
function hasSubsetSum(cards: Card[], target: number): boolean {
    const reachable = new Array<boolean>(target + 1).fill(false)
    reachable[0] = true
    for (const c of cards) {
        const v = Math.min(c.value, target)
        if (v <= 0) continue
        for (let s = target; s >= v; s--) {
            if (reachable[s - v]) reachable[s] = true
        }
    }
    return reachable[target]
}


export function handleUseSkill(
    state: GameState,
    playerId: string,
    data: IntentUseSkill
): { error: string } | void {
    const activeBefore = state.activeGeneralIndex
    const actor = getActiveGeneral(state)
    const skillKey = data.skillId ? skillBaseId(data.skillId) : undefined
    // 阶段 key 在入口取一次：技能发动后可能推进阶段（如直接结束出牌阶段），
    // 结算后再取就记到下一个阶段去了
    const phaseKeyAtStart = currentPhaseKey(state)
    // 文本档上限的最终裁决：界面按同一个 skillMaxUses 灰掉按钮，引擎也必须拒。
    // 否则「按钮已经灰了、还能点进去发动」——2026-12-14 探针实测 28 个主动技如此。
    // 计数按**阶段**分桶：文本写「出牌阶段限两次」是每个出牌阶段两次，
    // 同回合第二个出牌阶段（殿军/贵相/观微）要重新计数。
    if (actor && data.skillId) {
        const base = skillBaseId(data.skillId)
        // 文本要按原始 id 取：skillBaseId 会把界评鉴折成旧评荐，读到的就是另一段描述
        const desc = getSkillDefById(data.skillId)?.description ?? getSkillDefById(base)?.description
        const max = skillMaxUses(base, desc)
        // 只接管「出牌阶段限 N 次」这一档。写「每回合 / 每轮限 N 次」的技能都有自己的
        // `xxTurn` / `xxRound` 字段裁决，这里再拦一层会把「同回合第二个出牌阶段」算成新阶段，
        // 反而放行超发；「每回合」也没有现成的回合级键可记。
        const isPhaseScoped = !!desc && desc.includes('出牌阶段限')
        // null = 理论上无限发动（动态上限/文本没写次数），这里不拦，交给技能自己的字段裁决
        if (isPhaseScoped && max !== null && skillUsesInPhase(actor, phaseKeyAtStart, base) >= max) {
            return { error: '本阶段已发动过，次数已用完' }
        }
    }
    // 界面按钮只认 skillsUsedThisTurn 的条数；技能实现自己记没记，靠发动前后的长度差判断
    const uiUsedBefore = actor ? actor.skillsUsedThisTurn.length : 0
    if (actor && skillKey && skillUseBlocked(state, actor, skillKey)) {
        return { error: `本回合该技能发动次数已达上限（${SKILL_USE_LIMIT} 次）` }
    }
    // 统一钩子：主动技在结算前先记一次，让技能内部的「发动【技能】」被识别为同一次；
    // 结算报错时撤销
    const undoSkillUse = actor && skillKey
        ? noteSkillUsed(state, actor, getSkillDefById(skillKey)?.name)
        : undefined
    const result = handleUseSkillImpl(state, playerId, data)
    if (result && 'error' in result) undoSkillUse?.()
    if (!result && actor && skillKey) {
        consumeSkillUse(state, actor, skillKey)
        // 文本档计数按阶段记，供文本上限裁决使用（与界面读的回合数组是两套口径）
        noteSkillUseInPhase(actor, phaseKeyAtStart, skillKey)
        // 界面按钮只读 skillsUsedThisTurn 的条数（view-skill-row 的 skillButtonStateOf），
        // 引擎的规则计数写在 skillUseCountsThisTurn，界面不读。技能实现自己没记的时候补一条，
        // 否则「发动成功、按钮不变灰」，文本写「出牌阶段限一次」的技能可以反复点
        // （2026-12-14 探针实测 75 个 ACTIVE 技能如此）。自带计数的技能长度会变，不重复补。
        if (data.skillId && actor.skillsUsedThisTurn.length === uiUsedBefore) {
            actor.skillsUsedThisTurn.push(data.skillId)
        }
        // 沉雅 / 简远（族王浑 / 族王沦）：有人发动“出牌阶段限一次”的技能后触发
        triggerJianyuanChenya(state, actor, skillKey)
        // 圣质（神孙权）：发动非锁定技后，本回合下一张牌无距离和次数限制
        const usedSkillDef = getSkillDefById(skillKey)
        if (usedSkillDef && usedSkillDef.type !== SkillType.LOCKED
            && hasSkill(actor, 'sunquan_shen_shengzhi')) {
            actor.shengzhiNext = true
            addLog(state, `【${getGeneralName(actor)}】【圣质】本回合下一张牌无距离和次数限制`)
        }
    }
    // 评鉴（界许劭）：从“访客”获得的技能发动一次后失效
    const pjjGrantedId = data.skillId
        ? (actor?.xushaoJieGrants ?? []).find(id => id === data.skillId
            || skillBaseId(id) === skillBaseId(data.skillId!))
        : undefined
    if (!result && actor && pjjGrantedId) {
        const pjjGrantedDef = getSkillDefById(pjjGrantedId)
        if (pjjGrantedDef
            && (pjjGrantedDef.type === SkillType.ACTIVE || pjjGrantedDef.trigger === SkillTrigger.ACTIVE)) {
            actor.acquiredSkills = (actor.acquiredSkills ?? []).filter(id => id !== pjjGrantedId)
            actor.xushaoJieGrants = (actor.xushaoJieGrants ?? []).filter(id => id !== pjjGrantedId)
            addLog(state, `【${getGeneralName(actor)}】【评鉴】发动【${pjjGrantedDef.name}】后失去之`)
        }
    }
    // 新生（界左慈）：从“未登场武将”获得的技能只能发动一次，发动后失去
    const xsGrantedId = data.skillId
        ? (actor?.xinshengGranted ?? []).find(id => id === data.skillId
            || skillBaseId(id) === skillBaseId(data.skillId!))
        : undefined
    if (!result && actor && xsGrantedId) {
        const xsGrantedDef = getSkillDefById(xsGrantedId)
        if (xsGrantedDef
            && (xsGrantedDef.type === SkillType.ACTIVE || xsGrantedDef.trigger === SkillTrigger.ACTIVE)) {
            actor.acquiredSkills = (actor.acquiredSkills ?? []).filter(id => id !== xsGrantedId)
            actor.xinshengGranted = (actor.xinshengGranted ?? []).filter(id => id !== xsGrantedId)
            addLog(state, `【${getGeneralName(actor)}】【新生】发动【${xsGrantedDef.name}】后失去之`)
        }
    }
    // 拒绝记录带上技能 id：只写 'use_skill' 时，同一句错误文本分不清是哪个技能报的
    // （自对弈里「本回合已使用过此技能」曾同时来自 7 个技能，只能靠栈去猜）。
    if (result && 'error' in result) noteRejectedAction(`use_skill:${data.skillId ?? '?'}`, result.error)
    // 首问即选目标的主动技：发动时已点好目标就直接用它作答，省掉第二次点击
    if (!result && skillKey) applySkillUseInputs(state, playerId, data, skillKey)
    if (!result) {
        addFx(state, {
            kind: 'skill',
            actor: state.generals.findIndex((g) => g.playerId === playerId),
            targets: data.targetIndices,
            skillName: (data as { skillId?: string }).skillId,
        })
    }
    maybeLiyanDuliangFailure(state)
    syncCardState(state, activeBefore)
    return result
}


/**
 * 沉雅（族王浑）/ 简远（族王沦）：有人发动“出牌阶段限一次”的技能后，
 * 可令其重铸任意张牌名字数为 X 的牌。
 */
export function triggerJianyuanChenya(state: GameState, skillUser: GeneralInstance, skillId: string): void {
    const def = getSkillDefById(skillId)
    const isActive = !!def && (def.type === SkillType.ACTIVE || def.trigger === SkillTrigger.ACTIVE)
    if (!isActive) return
    const userIdx = indexOfGeneral(state, skillUser)
    if (userIdx < 0) return
    const wanghun_zu_chenya_nameLength = skillUser.hand.length
    const jianyuanX = skillUser.cardsUsedPhaseCount ?? 0
    for (const owner of state.generals) {
        if (!owner.alive) continue
        if (hasSkill(owner, 'wanghun_zu_chenya')
            && wanghun_zu_chenya_nameLength > 0
            && skillUser.hand.some(c => cardNameLength(c) === wanghun_zu_chenya_nameLength)) {
            askSkill(state, owner, 'wanghun_zu_chenya', '沉雅',
                `令【${getGeneralName(skillUser)}】重铸任意张牌名字数为${wanghun_zu_chenya_nameLength}的牌`,
                { chenyaTargetIndex: userIdx, wanghun_zu_chenya_nameLength }, false)
        }
        if (hasSkill(owner, 'wanglun_zu_jianyuan')
            && jianyuanX > 0
            && skillUser.hand.some(c => cardNameLength(c) === jianyuanX)) {
            askSkill(state, owner, 'wanglun_zu_jianyuan', '简远',
                `令【${getGeneralName(skillUser)}】重铸任意张牌名字数为${jianyuanX}的牌`,
                { chenyaTargetIndex: userIdx, wanghun_zu_chenya_nameLength: jianyuanX }, false)
        }
    }
}


