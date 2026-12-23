import { chizhangBlocks } from './legal-gates'
/**
 * 响应链：对杀的闪响应、无懈可击窗口、技能选目标与选牌询问的受理。
 * 依赖 card-play / skill-core 与引擎下层模块，不反向引用 index.ts。
 */

import { GameState, GeneralInstance, Card, TurnPhase, ResponseType, PendingResponse, BasicCardName, TrickCardName, TrickType, EquipSlot, CardSuit, IntentRespond, CardCategory, EquipmentCardName, SkillType } from 'sgsoffline-shared'
import { addLog, getActiveGeneral, getAttackRange, getHandLimit, maybeChunlaoPickup } from '../game-state'
import { drawCards, ensureDeck } from '../deck'
import { cardDisplayName, cardFullName, hasBaguaArmor, suitSymbol, SUIT_SYMBOL, valueName } from '../card-utils'
import '../card-name-length'
import { getGeneralById, getGeneralName, getSkillDefById, skillBaseId } from '../generals'
import '../position-score'
import { rememberCards } from '../ai-memory'
import { noteDecline } from '../public-events'
import { randomInt, shuffleInPlace } from '../rng'
import { consumeSkillUse, skillUseBlocked } from '../skill-limit'
import { noteDeckDraws, noteSkillUsed } from '../combat-stats'
import '../general-metrics'
import { resolveTargets, resolveSkillResponse, registerSkillResponse, getSkillOption } from '../skill-registry'
import { skillBlockedReason } from '../skill-state'
import { pendingCtx, PendingContext } from '../pending-context'
import '../legal-actions'
import { autoPindian, pindianPoolOf, resolvePindian } from './pindian'
import '../transient-marks'
import '../damage-opts'
import '../negate'
import { applySlashDodgedHooks } from '../rule-hooks'
import { xiahuiLocksCard } from './legal-gates'
import { continueTurnFromJudge, continueFromPrepPhase, finishTurn, beginActionPhase, advanceAfterTurn, resolveDufeng, swapQingzhongHands, resolveXiaoguo, continueAfterYanyu, continueAfterZhouxuan, finishJudgePhaseAndContinue, enterDiscardPhaseOrSkip, resumeShuomengPhase } from '../turn-manager'
import { GOUDE_DISCARD_HAND, applyFieldMove, changeMaxHp, discardCardsOf, cardCategoryLabel, cardKeepValue, checkTuntian, clearEquipSlot, currentPhaseKey, currentRound, detachCardFromHandOrEquip, equipCardsOf, findCardAnywhere, findCardInHandOrEquip, hasSkill, indexOfGeneral, luansuoBlocksHandDiscard, markGoude, movableFieldCards, noteFenjiActiveLoss, recoverHp, renjieMarksOf, spendRenjie, triggerLianying, triggerXiaoji, tryResetChain, pushReplacedEquip, virtualCardRegistry, clearZhenyuOnHandBasic, limuNoLimit, markZhenyuUsed, pickZhenyuChainTarget, xianzhenIgnoresArmor, zhenyuBlockedReason , hasWushuangSkill } from './base'
import { askChooseTarget, askSkill, chainGeneral, checkMingzhe, dealDamage, drawForGeneral, loseHp, maybeWeishuDiscard, maybeZongxuan, removeCardFromHandOrEquip, resolvePangtongNiepan, triggerNishou } from './damage'
import { runGiveCardsHooks } from './give-hooks'
import './damage'
import './damage'
import './dying'
import { markDaili, noteExpansionCardUsed, settleJiewuShow, settleJiewuTop } from './expansion-cards'
import { handleDuelResponse } from './duel-response'
import { performSkillJudge, maybeTriggerLeiji } from './judge'
import { handleDodgeResponse, isCardUsableAsDodge, jianECannotNegate, markJianENegate } from './dodge-response'
import { AUTO_EXECUTE_HANDLERS } from './auto-execute'
import './card-use'
import './skill-packs-load'
import '../turn-phase-flow'
import { wanshaSpAllowsSlash } from './jiaxu-sp-skills'
// 龙吟（SP关平）：打出【杀】时的询问
import { maybeAskGuanpingSpLongyinOnPlay } from './guanping-sp-skills'
// 侧效应导入：SP蒋干的「对辩」把拦截钩子挂到 dealDamage 上
// 侧效应导入：卞玥的「庇族」主动技与「无胁」回合结束询问
// 侧效应导入：SP刘备「乘变」的响应处理与延时拼点扣置监听
import './delayed-pindian-start'
import { syncJinfanLing } from './xingganning-skills'
import { resolveHuoshouDamage } from './weizi-skills'
import { tianduTrickCandidates } from './guojia-mou-skills'
import './target-registry'
import { triggerChenqunSpFaen } from './sunquan-zhi-skills'
import './responses'
// 选项类技能的第二阶段处理器在 ./options；依赖由这个模块注入，保持 index → options 单向
import './options'
import './responses/card-advantage'
import './responses/control'
import { askPickCard, settleSankuang } from './responses/shared'
import { shefuNegateOnUseWithResume } from './shefu'
import './responses/slash'
import './responses/support'
import { respondSkillFankuiPick, applyQiaobianSkip, respondSkillGuanxingArrange, respondFireAttackShow, respondSkillTuxiChoose, respondJudgeIntervene, respondSkillMijiGive, respondSkillLuanwuResponse, respondSkillShuomengCard } from './respond-simple'
import { handleConfirmDecline, respondTrickTargetCardPick, respondPeachSaveAsk } from './respond-confirm'
// 爬塔模式专属锦囊的响应处理器：注册表是模块级副作用，import 即生效
import { handleNegateRespondImpl, tryAoeVirtualDodge, confirmCaseZhangliaoTuxi, confirmCaseDaqiaoLiuli, applyZhenshanResponse } from './respond-batch'
import { advanceTurnGuarded, applyKaigongSwap, cannotUseHandCards, continueXingxue, maybeShize, negateWindowTimeoutImpl, pushFenchengStep, resumeLuanwuIfIdle, syncCardState, triggerChongzhen, triggerFenji, triggerJianying, triggerLiangyin } from './skill-core'
import { countTuishiFailures, dispatchCardUse, gainRandomCardFrom, handleBasicCard, handleEquipCard, handleSlashUse, handleTrickCard, isCardUsableAsAttack, markBasicUsed, maybeDoubleSwords, maybeZhongyong, noteSlashTargetResolved, pushToGeneralPile, resumeSheyanUse, slashConvertSkill, slashDamageOpts, useVirtualSlash } from './card-play'
import { respondSkillChooseTarget, respondSkillPickCard } from './respond-target-pick'
import { grantWuyiSkills, maybeYihunDraw, noteWuyiBasic, noteZhenyiUsedName } from './zhugeliang-sp-skills'
import { zhendiBlocks } from './caozhen-skills'
import { juntunBlocks } from './dengai-sp-skills'
export { respondSkillChooseTarget, respondSkillPickCard } from './respond-target-pick'
import {
    confirmCaseSunceJiangJie,
    confirmCaseHanhaoshihuanShenduan,
    confirmCaseHanhaoshihuanYonglue,
    confirmCaseZhaoyunShanZhendanDraw,
    confirmCaseZhaoyunShanLonglin,
    confirmCaseZhaoyunShanLonglinDuel,
    confirmCaseCaoangKangkai,
    confirmCaseCaoangKangkaiUse,
    confirmCaseQinmiJianzheng,
    confirmCaseQinmiZhuanduiAtk,
    confirmCaseQinmiZhuanduiDef,
    confirmCaseKanzeXiashu,
    confirmCaseDoudizhuFeiyang,
    confirmCaseXunyuJieming,
    confirmCaseXunyuJiemingDraw,
    confirmCaseWujingHeji,
    confirmCaseChenqunFaen,
    confirmCaseCaorenMouJieweiFront,
    confirmCaseXiahouyuanShebian,
    confirmCaseZhurongLierend,
    confirmCaseSunjianWulie,
    confirmCaseBulianshiZhuiyi,
    confirmCaseBulianshiZhuiyiDie,
    confirmCaseZhoufangYoudi,
    confirmCaseYangzhongKudu,
    confirmCaseYanliangShuangxiong,
    confirmCaseLusuHaoshi,
    confirmCaseZhoufeiKongsheng,
    confirmCaseCaocaoJianxiong,
    confirmCaseSimayiFankui,
    confirmCaseGuojiaYiji,
    confirmCaseCaoxingLiushiPenalty,
    confirmCaseXiahoudunGanglie,
    confirmCaseZhangjiaoJieLeiji,
    confirmCaseXiahoudunJingGanglie,
    confirmCaseMachaoTieqi,
    confirmCaseMachaoJieTieqi,
    confirmCaseMachaoMouTieqi,
    confirmCaseWangyiZhenlie,
    confirmCaseWangyiMiji,
    confirmCaseWangjiQizhi,
    confirmCaseWangjiJinqu,
    confirmCaseLuxunJieLianying,
    confirmCaseHuangquanJianji,
    confirmCaseXuchuJieLuoyi,
    confirmCaseSunshangxiangXiaoji,
    confirmCaseTaishiciHanzhan,
    confirmCaseTaishiciHanzhanGain,
    confirmCaseZhangfeiTishen,
    confirmCaseDengaiTuntian,
    confirmCaseSpSunshangxiangLiangzhu,
    confirmCaseLuxunJieQianxun,
    confirmCaseSunqianQianya,
    confirmCaseLidianJieWangxi,
    confirmCaseLidianWangxi,
    confirmCaseXunyouZhiyu,
    confirmCaseLitongTuifeng,
    confirmCaseYanyanJuzhan,
    confirmCaseYanyanJieJuzhan,
    confirmCaseGanningJieFenwei,
    confirmCaseXuyouShicai,
    confirmCaseGuotuJigong,
    confirmCaseLujiZhenglun,
    confirmCaseXiahoushiQiaoshi,
    confirmCaseMasuZhiman,
    confirmCaseCaifurenQieting,
    confirmCaseJushouJianying,
    confirmCaseGuanqiujianHongju,
    confirmCaseYuejinXiaoguo,
    confirmCaseDiaochanBiyue,
    confirmCaseZhangheSpZhouxuan,
    confirmCaseZumaoYinbing,
    confirmCaseMadaiQianxi,
    confirmCaseLidianXunxun,
    confirmCaseLingtongXuanfeng,
    confirmCasePangdeJianchu,
    confirmCaseCaifurenXianzhou,
    confirmCaseYuejinXiaoguoApply,
    confirmCaseChengongMingce,
    confirmCaseFuwanMoukui,
    confirmCaseZhenjiLuoshenContinue,
    confirmCaseZhugejinMingzhe,
    confirmCaseZhugejinHongyuan,
    confirmCaseZhugejinJieHongyuan,
    confirmCaseJiangweiZhijiChoice,
    confirmCaseXiaoqiaoTianxiang,
    confirmCaseFazhengJieXuanhuo,
    confirmCaseXiahouyuanShensu1,
    confirmCaseXiahouyuanShensu2,
    confirmCaseEquipGreenDragon,
    confirmCaseEquipIceSword,
    confirmCaseEquipStoneAxe,
    confirmCaseEquipDoubleSwords,
    confirmCaseEquipZhuqueChain,
    confirmCaseEquipKylinBow,
    confirmCaseEquipKylinBowAuto,
    confirmCaseKuailiangJiandjiang,
    confirmCaseXuezongJiexun,
    confirmCaseZhoufeiLiangyinOut,
    confirmCaseZhoufeiLiangyinIn,
    confirmCaseXiahoudunQingjian,
    confirmCaseGuohuaiJingce,
    confirmCaseZhuhuanFenliDraw,
    confirmCaseZhuhuanFenliAction,
    confirmCaseZhuhuanFenliDiscard,
    confirmCaseZhugezhanZuilun,
    confirmCaseZhangxiuCongjian,
    confirmCaseCaochongChengxiang,
    confirmCaseCaoruiHuituo,
    confirmCaseZhonghuiQuanji,
    confirmCaseZhangchunhuaShangshi,
    confirmCaseZhangsongQiangshi,
    confirmCaseFuhuanghouZhuikong,
    confirmCaseCaochongRenxin,
    confirmCaseQinlangSpJinjin,
    confirmCaseZhaoyunZhaduo,
    confirmCaseLiufengXiansi,
    confirmCaseZhangheQiaobian,
    confirmCaseLiufengXiansiUse,
    confirmCaseFuhuanghouSpMituPindian,
    confirmCaseFuhuanghouSpQianliu,
    confirmCaseFuhuanghouSpQianliuGain,
} from './respond-confirm-cases'

/**
 * 被引擎拒绝的动作：自对弈用它衡量“AI 以为能打、规则却不认”的脱节程度。
 * 只做计数与留样，不改变任何结算行为。
 */
const MAX_REJECTED_SAMPLES = 200

/** 假设推演期间静音：推演里被拒的动作不代表真实决策会失败 */
let rejectedMuted = false

let rejectedActions: Array<{ action: string; reason: string }> = []

/** 当前正在响应的事件摘要（type + 技能名），失败原因里带上它才知道该去哪条分支改 */
let pendingHint = ''

export function noteRejectedAction(action: string, reason: string): void {
    if (rejectedMuted) return
    if (rejectedActions.length >= MAX_REJECTED_SAMPLES) return
    const frames = (new Error().stack ?? '').split(String.fromCharCode(10)).slice(2, 8)
        .map(l => l.trim().replace(/^at /, '')).join(' <- ')
    rejectedActions.push({ action: pendingHint ? `${action} @${pendingHint}` : action, reason: reason + ' <<' + frames + '>>' })
}

export function setRejectedActionsMuted(next: boolean): void {
    rejectedMuted = next
}

/** 取走并清空本轮记录 */
export function takeRejectedActions(): Array<{ action: string; reason: string }> {
    const out = rejectedActions
    rejectedActions = []
    return out
}

// 立牧②（刘焉）：判定区有牌时，对攻击范围内的其他角色用牌无距离和次数限制。
// 判定已下沉到 base.ts 的 limuNoLimit，出杀次数与 AI 报价共用一份。

/** 鸿举（毌丘俭觉醒技）：摸“荣”数张牌，然后可用手牌替换等量“荣”，最后减1点体力上限并获得【清侧】 */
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
    general.maxHp = Math.max(1, general.maxHp - 1)
    if (general.hp > general.maxHp) general.hp = general.maxHp
    if (!general.acquiredSkills.includes('guanqiujian_qingce')) general.acquiredSkills.push('guanqiujian_qingce')
    addLog(state, `【${getGeneralName(general)}】发动【鸿举】觉醒！替换${takeCount}张“荣”，减1点体力上限并获得【清侧】`)
}

/** 屯田判定结算 */
export function resolveTuntian(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !ensureDeck(state)) return
    const judgeCard = state.deck.shift()!
    state.discard.push(judgeCard)
    if (judgeCard.suit !== CardSuit.HEART) {
        const idx = state.discard.indexOf(judgeCard)
        if (idx >= 0) state.discard.splice(idx, 1)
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
        state.discard.push(card)
        general.hp++
        return true
    }
    if (card.name === TrickCardName.DRAW_TWO) {
        general.hand.splice(idx, 1)
        state.discard.push(card)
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
    state.discard.push(card)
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
        state.discard.push(...removed)
        maybeChunlaoPickup(state, victim, removed)
    }
    return removed
}

/** 重铸 count 张牌（手牌与装备区）：弃置保留价值最低的 count 张后摸等量，返回摸到的张数 */
function recastLowestCards(state: GameState, owner: GeneralInstance, count: number): number {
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
    if (removed.length === 0) return 0
    state.discard.push(...removed)
    const drawn = drawForGeneral(state, owner, removed.length)
    owner.hand.push(...drawn)
    return drawn.length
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
        const drawn = recastLowestCards(state, general, count)
        addLog(state, `【${name}】发动【渐专】，重铸${count}张牌并摸了${drawn}张牌`)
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
        attackCardId ?? '', slashDamageOpts(attacker, card))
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

import { handleSkillActivateConfirm, mituOwnerOf } from './respond-skill-activate'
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

/** SKILL_CHOOSE_TARGET 的响应结算，从 handleRespondImpl 的 switch 中提取 */

/** SKILL_PICK_CARD 的响应结算，从 handleRespondImpl 的 switch 中提取 */

/** SKILL_GUANXING_ARRANGE 的响应结算，从 handleRespondImpl 的 switch 中提取 */
/** SKILL_TUXI_CHOOSE 的响应结算，从 handleRespondImpl 的 switch 中提取 */
/** SKILL_FANKUI_PICK 的响应结算，从 handleRespondImpl 的 switch 中提取 */
/** SKILL_LUANWU_RESPONSE 的响应结算，从 handleRespondImpl 的 switch 中提取 */
/** FIRE_ATTACK_SHOW 的响应结算，从 handleRespondImpl 的 switch 中提取 */
/** TRICK_TARGET_CARD_PICK 的响应结算，从 handleRespondImpl 的 switch 中提取 */
/** PEACH_SAVE_ASK 的响应结算，从 handleRespondImpl 的 switch 中提取 */
/** JUDGE_INTERVENE 的响应结算，从 handleRespondImpl 的 switch 中提取 */
/** SKILL_SHUOMENG_CARD 的响应结算，从 handleRespondImpl 的 switch 中提取 */
/** SKILL_MIJI_GIVE 的响应结算，从 handleRespondImpl 的 switch 中提取 */
export function handleRespondImpl(state: GameState, playerId: string, data: IntentRespond): { error: string } | void {
    const pending = state.pendingResponseQueue[0];
    if (!pending) return { error: "当前没有待响应的事件" };
    const ctxOfPending = (pending.context ?? {}) as Record<string, unknown>
    pendingHint = `${pending.type}/${String(ctxOfPending.skillId ?? ctxOfPending.action ?? '')}`
    if (state.negateWindow) return { error: "等待无懈可击结算" };
    const targetGeneral = state.generals[pending.targetGeneralIndex];
    if (!targetGeneral || targetGeneral.playerId !== playerId) {
        return { error: "不是你需要响应" };
    }
    // 武翊（势赵云）/ 振翼（势赵云）：从手牌打出基本牌也计入“使用或打出过的牌名”；
    // 役魂（界左慈）：打出指定花色的牌时摸一张（亮牌展示不算）
    if (data.cardId && pending.type !== ResponseType.FIRE_ATTACK_SHOW) {
        const playedCard = targetGeneral.hand.find((c) => c.id === data.cardId)
        if (playedCard) {
            if (playedCard.category === CardCategory.BASIC && hasSkill(targetGeneral, 'zhaoyun_shi_wuyi')) {
                noteWuyiBasic(targetGeneral, playedCard)
                grantWuyiSkills(state, targetGeneral)
            }
            noteZhenyiUsedName(targetGeneral, playedCard)
            maybeYihunDraw(state, targetGeneral, playedCard)
        }
    }
    // 【复难】只封「使用或打出」。火攻的展示阶段是把牌亮出来，既没离手也没进弃牌堆，
    // 不属于这两者；照拦的话 AI 挑到被封的牌会被驳回，兜底放弃又凑不出牌，
    // 整次待响应只能强制跳过（自对弈里看到的 fire_attack_show 卡死即此）。
    const revealOnly = pending.type === ResponseType.FIRE_ATTACK_SHOW
        && pendingCtx(pending).stage === 'show'
    if (data.cardId && !revealOnly && zhendiBlocks(state, targetGeneral)) {
        return { error: '【镇敌】：本回合不能使用和打出牌' }
    }
    if (data.cardId && !revealOnly && juntunBlocks(state, targetGeneral)) {
        return { error: '【军屯】：本回合不能使用牌' }
    }
    if (data.cardId && !revealOnly && targetGeneral.funanSealedTurn === state.turnSerial
        && targetGeneral.funanSealedCards?.includes(data.cardId)) {
        return { error: "【复难】：本回合不能使用或打出此牌" };
    }
    if (data.cardId && targetGeneral.hand.some((c) => c.id === data.cardId) && cannotUseHandCards(state, targetGeneral)) {
        return { error: "【雄乱】：本回合不能使用或打出手牌" };
    }
    // 黠慧（董白）：体力值减少前不能使用 / 打出带“黠慧”标记的牌。
    // 使用在 card-use 拦；这里补上「打出」这一途（闪 / 杀 / 桃 / 无懈都从这里过），
    // 展示（火攻亮牌）不算使用或打出，故与复难同样排除。
    if (data.cardId && !revealOnly) {
        const playedXiahui = targetGeneral.hand.find((c) => c.id === data.cardId);
        if (playedXiahui && xiahuiLocksCard(targetGeneral, playedXiahui)) {
            return { error: "【黠慧】：体力值减少前不能使用或打出此牌" };
        }
        // 鸱张（黄祖）：其他角色不能使用或打出与弃置牌颜色相同的牌响应此牌
        if (playedXiahui && chizhangBlocks(state, pending, targetGeneral, playedXiahui)) {
            return { error: '【鸱张】：不能使用或打出该颜色的牌响应此牌' };
        }
    }
    // 技能响应：按（响应类型 + skillId）精确路由，未注册的技能交给下面的通用分支
    const skillResponse = resolveSkillResponse(pending)
    if (skillResponse) {
        // 统一钩子：注册表里接手的「发动确认」也记一次（选牌/选目标等分步响应不在这里计）
        const respondSkillName = pending.type === ResponseType.SKILL_ACTIVATE_CONFIRM && data.action !== 'decline'
            ? confirmSkillName(pendingCtx(pending))
            : undefined
        const undoRespondSkill = noteSkillUsed(state, targetGeneral, respondSkillName, 'confirm')
        const shengResult = skillResponse(state, targetGeneral, pending, data)
        if (shengResult) undoRespondSkill?.()
        else maybeShengzhiAfterSkill(state, targetGeneral, pendingCtx(pending).skillId as string | undefined)
        // 「放弃」也必须出队。注册表里的处理器普遍写成 `if (!action.startsWith('xxx:')) return`，
        // 收到 decline 时直接静默返回、询问原地留在队首：单机以前只能靠 ai-sim 的兜底
        // 「强制跳过」脱身，代价是日志里没有「放弃发动】、准备阶段的询问也不会续接
        // （200 局竞技场实测 24 次，全部是神张辽【夺锐】）。这里在分发层统一兜一次：
        // 处理器没推进队列且负载是放弃时，走标准放弃路径。
        if (pending.type === ResponseType.SKILL_ACTIVATE_CONFIRM
            && state.pendingResponseQueue[0] === pending
            && (!data.action || data.action === 'decline')) {
            undoRespondSkill?.()
            return handleConfirmDecline(state, targetGeneral, pending, data, pendingCtx(pending), data.action)
        }
        return shengResult
    }
    if (data.action === "zhenshan") {
        const zsResult = applyZhenshanResponse(state, targetGeneral, pending, data);
        if (zsResult) return zsResult;
    }
    // 义烈（周处）：两张同色手牌当所需基本牌
    if (data.action === 'yilie') {
        const ylResult = applyYilieResponse(state, targetGeneral, pending, data)
        if (ylResult) return ylResult
    }
    // 瑰杰（田丰）：弃两张同色手牌、摸一张，视为打出【闪】
    if (data.action === 'guijie') {
        const gjResult = applyGuijieResponse(state, targetGeneral, pending, data)
        if (gjResult) return gjResult
    }
    // 精舟（蔡瑁）：确认后横置/重置选定角色（未指定时优先重置已横置者）
    if (pendingCtx(pending).skillId === 'caimao_jingzhou') {
        state.pendingResponseQueue.shift()
        if (data.action !== 'confirm') return
        const jzMax = Math.max(0, (pendingCtx(pending).caimao_jingzhou_max as number) ?? 0)
        const jzPicked = data.targetIndices as number[] | undefined
        const jzPool = jzPicked && jzPicked.length > 0
            ? resolveTargets(state, { targetIndices: jzPicked })
            : state.generals.filter(g => g.alive)
                .sort((a, b) => (a.chained === b.chained ? 0 : a.chained ? -1 : 1))
        for (const g of jzPool.slice(0, jzMax)) {
            if (!g.alive) continue
            if (g.chained) {
                tryResetChain(state, g, '精舟')
            } else {
                g.chained = true
                if (jieyingOwnerAlive(state)) g.jieyingBonus = true
                addLog(state, `【${getGeneralName(g)}】因【精舟】横置`)
            }
        }
        return
    }
    // 应援（马良）：把结算后置入弃牌堆的牌交给一名其他角色
    if (pendingCtx(pending).skillId === 'maliang_yingyuan') {
        const yyCtx = pendingCtx(pending)
        state.pendingResponseQueue.shift()
        // 界面点选目标时只带 targetIndex，不额外发 confirm；只有明确的放弃才跳过
        if (data.action === 'decline' || data.targetIndex === undefined) return
        const yyTarget = state.generals[data.targetIndex]
        const yyCardId = yyCtx.maliang_yingyuan_cardId as string | undefined
        const yyIdx = yyCardId ? state.discard.findIndex((c) => c.id === yyCardId) : -1
        if (!yyTarget?.alive || yyIdx < 0) return
        const yyCard = state.discard.splice(yyIdx, 1)[0]
        yyTarget.hand.push(yyCard)
        addLog(state, `【${getGeneralName(targetGeneral)}】【应援】将${cardFullName(yyCard)}交给【${getGeneralName(yyTarget)}】`)
        return
    }
    // 劫营②（神甘宁）：结束阶段把“营”交给选定的角色（也可放弃）
    if (pending.type === ResponseType.SKILL_CHOOSE_TARGET
        && pendingCtx(pending).skillId === 'ganning_shen_jieying_give') {
        state.pendingResponseQueue.shift()
        if (data.action === 'confirm') {
            const yingNext = state.generals[data.targetIndex ?? -1]
            if (yingNext?.alive && targetGeneral.yingMark && yingNext !== targetGeneral) {
                targetGeneral.yingMark = false
                yingNext.yingMark = true
                addLog(state, `【${getGeneralName(targetGeneral)}】【劫营】将“营”交给【${getGeneralName(yingNext)}】`)
            }
        }
        return
    }
    // 素俭（邓芝）：逐张选择获得该牌的角色
    if (pending.type === ResponseType.SKILL_CHOOSE_TARGET
        && pendingCtx(pending).skillId === 'dengzhi_sujian_give') {
        state.pendingResponseQueue.shift()
        const sjCtx = pendingCtx(pending)
        const sjOwnerIdx = pending.targetGeneralIndex
        const sjOwner = state.generals[sjOwnerIdx]
        if (!sjOwner?.alive) return
        const sjCard = sjOwner.hand.find(c => c.id === (sjCtx.dengzhi_sujian_cardId as string))
        const sjTo = data.action === 'decline'
            ? undefined
            : state.generals[data.targetIndex as number]
        if (sjCard && sjTo?.alive && sjTo !== sjOwner) {
            sjOwner.hand.splice(sjOwner.hand.indexOf(sjCard), 1)
            sjTo.hand.push(sjCard)
            addLog(state, `【${getGeneralName(sjOwner)}】【素俭】将${cardFullName(sjCard)}交给【${getGeneralName(sjTo)}】`)
        } else if (sjTo === undefined) {
            addLog(state, `【${getGeneralName(sjOwner)}】【素俭】停止分配`)
            finishTurn(state)
            return
        }
        const sjRest = ((sjCtx.dengzhi_sujian_remaining as string[]) ?? [])
            .filter(id => sjOwner.hand.some(c => c.id === id))
        const sjNext = sjRest[0]
        const sjCandidates = state.generals
            .map((g, i) => ({ g, i }))
            .filter(({ g }) => g.alive && g !== sjOwner)
            .map(({ i }) => i)
        if (sjNext && sjCandidates.length > 0) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_CHOOSE_TARGET,
                targetGeneralIndex: sjOwnerIdx,
                context: {
                    skillId: 'dengzhi_sujian_give', skillName: '素俭',
                    description: '选择获得这张牌的角色',
                    candidateIndices: sjCandidates,
                    dengzhi_sujian_cardId: sjNext,
                    dengzhi_sujian_remaining: sjRest.slice(1),
                },
            })
            return
        }
        finishTurn(state)
        return
    }
    switch (pending.type) {
        case ResponseType.DODGE:
            return handleDodgeResponse(state, targetGeneral, pending, data);
        case ResponseType.ATTACK_DUEL:
            return handleDuelResponse(state, targetGeneral, pending, data);
        // 桃园结义的治疗无需玩家选择：无懈窗口结算后直接生效
        case ResponseType.PEACH_GARDEN_HEAL: {
            state.pendingResponseQueue.shift();
            if (targetGeneral.alive && targetGeneral.hp < targetGeneral.maxHp) {
                targetGeneral.hp++;
                addLog(state, `【${getGeneralName(targetGeneral)}】通过【桃园结义】回复至 ${targetGeneral.hp}/${targetGeneral.maxHp}`);
            }
            return;
        }
        // ── 技能确认：是否发动
        case ResponseType.SKILL_ACTIVATE_CONFIRM: {
            return handleSkillActivateConfirm(state, targetGeneral, pending, data)
        }

        // ── 奇策（荀攸 / 族荀攸）：选择当作哪张普通锦囊
        case ResponseType.SKILL_QICE_PICK: {
            const ctx = pendingCtx(pending)
            const trick = (data.action ?? '') as TrickCardName
            const allowed: TrickCardName[] = [...VIRTUAL_TRICK_NAMES, TrickCardName.DRAW_TWO]
            if (!allowed.includes(trick)) return { error: '请选择要使用的锦囊' }
            const gIdx = state.generals.indexOf(targetGeneral)
            const targetIndices = (ctx.xunyou_qice_targetIndices as number[] | undefined) ?? []
            const needsTarget = trick !== TrickCardName.DRAW_TWO && !AOE_VIRTUAL_TRICKS.includes(trick)
            // 天妒（谋郭嘉）阳：同一条面板，但目标是锦囊选定后才问
            if (ctx.tianduYang === true) {
                state.pendingResponseQueue.shift()
                if (needsTarget) {
                    const cands = tianduTrickCandidates(state, targetGeneral, trick)
                    if (cands.length > 0) {
                        askChooseTarget(state, targetGeneral, 'guojia_mou_tiandu_use', '天妒',
                            `选择${cardDisplayName({ name: trick })}的目标`, cands, { guojia_mou_tiandu_trick: trick })
                        return
                    }
                }
                addLog(state, `【${getGeneralName(targetGeneral)}】发动【天妒】，视为使用${cardDisplayName({ name: trick })}`)
                executeVirtualTrick(state, targetGeneral, trick,
                    CardSuit.SPADE, 1, needsTarget ? targetIndices : [], false)
                // 天妒发生在出牌阶段开始时：锦囊结算完要把出牌阶段接上
                beginActionPhase(state, targetGeneral)
                return
            }
            state.pendingResponseQueue.shift()
            addLog(state, `【${getGeneralName(targetGeneral)}】发动【奇策】，视为使用${cardDisplayName({ name: trick })}`)
            executeVirtualTrick(state, targetGeneral, trick,
                CardSuit.SPADE, 1, needsTarget ? targetIndices : [], false)
            return
        }

        // ── 遗计分配：从手牌中选择 yiji 牌分给其他角色
        case ResponseType.SKILL_YIJI_DISTRIBUTE: {
            const ctx = pendingCtx<Required<Pick<PendingContext, 'remaining' | 'guojia_yiji_cardIds'>>>(pending)
            const targetIdx = data.targetIndex as number | undefined
            // 支持单张 cardId 或多张 cardIds
            const multiCardIds = data.cardIds as string[] | undefined
            const singleCardId = data.cardId
            const cardIdsToGive: string[] = multiCardIds ?? (singleCardId ? [singleCardId] : [])

            if (cardIdsToGive.length > 0 && targetIdx !== undefined) {
                // 校验数量
                if (cardIdsToGive.length > ctx.remaining) return { error: `最多还能分配${ctx.remaining}张牌` }
                // 校验每张牌
                for (const cid of cardIdsToGive) {
                    if (!ctx.guojia_yiji_anyHand && !ctx.guojia_yiji_cardIds.includes(cid)) return { error: '此牌不是遗计可分配的牌' }
                    const cardIdx = targetGeneral.hand.findIndex(c => c.id === cid)
                    if (cardIdx === -1) return { error: '手牌中找不到此牌' }
                }
                const recipient = state.generals[targetIdx]
                if (!recipient?.alive) return { error: '目标不存在' }

                const count = cardIdsToGive.length
                if (recipient !== targetGeneral) {
                    // 给别人
                    for (const cid of cardIdsToGive) {
                        const cardIdx = targetGeneral.hand.findIndex(c => c.id === cid)
                        const card = targetGeneral.hand.splice(cardIdx, 1)[0]
                        recipient.hand.push(card)
                    }
                    addLog(state, `【${getGeneralName(targetGeneral)}】将${count}张牌交给了【${getGeneralName(recipient)}】`)
                } else {
                    addLog(state, `【${getGeneralName(targetGeneral)}】保留了${count}张牌`)
                }

                ctx.guojia_yiji_cardIds = ctx.guojia_yiji_cardIds.filter(id => !cardIdsToGive.includes(id))
                ctx.remaining -= count
                if (ctx.remaining <= 0) {
                    state.pendingResponseQueue.shift()
                }
            } else {
                // 跳过 → 剩余牌全部保留在自己手中
                state.pendingResponseQueue.shift()
                addLog(state, `【${getGeneralName(targetGeneral)}】保留了剩余的牌`)
            }
            return
        }

        // ── 刚烈：伤害来源选择弃2手牌或受1伤
        case ResponseType.SKILL_GANGLIE_CHOICE: {
            const ctx = pendingCtx<Required<Pick<PendingContext, 'xiahoudun_ganglie_sourceIndex'>>>(pending)
            const ganglieUser = state.generals[ctx.xiahoudun_ganglie_sourceIndex]
            // 前端发的是 action、AI 发的是 cardId：两个键都认，否则「弃2张」会被当成人身伤害分支
            const ganglieChoice = String((data as { action?: unknown }).action ?? data.cardId ?? '')
            if (ganglieChoice === 'discard') {
                // 选择弃2张手牌
                if (targetGeneral.hand.length < 2) {
                    // 手牌不足，只能受伤
                    dealDamage(state, ganglieUser, targetGeneral, 1)
                    state.pendingResponseQueue.shift()
                    return
                }
                const cardIds = data.cardIds as string[] | undefined
                if (!cardIds || cardIds.length !== 2) return { error: '请选择2张手牌弃置' }
                for (const id of cardIds) {
                    const idx = targetGeneral.hand.findIndex(c => c.id === id)
                    if (idx === -1) return { error: '手牌中找不到指定的牌' }
                    state.discard.push(targetGeneral.hand.splice(idx, 1)[0])
                }
                addLog(state, `【${getGeneralName(targetGeneral)}】弃置了2张手牌`)
                state.pendingResponseQueue.shift()
            } else {
                // 选择受1伤（或默认放弃）
                state.pendingResponseQueue.shift()
                dealDamage(state, ganglieUser, targetGeneral, 1)
            }
            return
        }

        // ── 观星（诸葛亮）：排列牌堆顶/底
        case ResponseType.SKILL_GUANXING_ARRANGE: {
            return respondSkillGuanxingArrange(state, targetGeneral, pending, data)
        }

        // ── 突袭（张辽）：选择至多2名角色各偷1张手牌
        case ResponseType.SKILL_TUXI_CHOOSE: {
            return respondSkillTuxiChoose(state, targetGeneral, pending, data)
        }

        // ── 神速：选杀目标
        case ResponseType.SKILL_SHENSU_TARGET: {
            const ctx = pendingCtx(pending)
            const shensuTargetIdx = data.targetIndex as number | undefined
            if (shensuTargetIdx === undefined) return { error: '请选择一个目标' }
            const shensuTarget = state.generals[shensuTargetIdx]
            if (!shensuTarget?.alive) return { error: '目标不存在' }
            if (shensuTargetIdx === pending.targetGeneralIndex) return { error: '不能选自己' }

            // 两张【杀】的来历：① 只跳过判定+摸牌（出牌阶段还在），② 已经弃装备并跳过出牌阶段。
            // 阶段由发动处推进，这里只做幂等校正与日志标注，避免后续改动把 ② 又放回出牌阶段。
            const shensuPhase = ctx.xiahouyuan_shensu_phase as number | undefined
            if (shensuPhase === 2 && state.turnPhase !== TurnPhase.DISCARD) state.turnPhase = TurnPhase.DISCARD
            const shensuLabel = shensuPhase === 1 ? '【神速一】' : shensuPhase === 2 ? '【神速二】' : ''

            addLog(state, `【${getGeneralName(targetGeneral)}】${shensuLabel}视为对【${getGeneralName(shensuTarget)}】使用了【杀】`)
            state.pendingResponseQueue.shift()
            state.pendingResponseQueue.unshift({
                type: ResponseType.DODGE,
                targetGeneralIndex: shensuTargetIdx,
                context: {
                    attackerGeneralIndex: pending.targetGeneralIndex,
                    requiredDodges: 1,
                    dodgesReceived: 0,
                },
            })
            // 界神速多项选择：本次【杀】结算后继续选择下一张【杀】的目标
            const xiahouyuan_shensu_remaining = (ctx.xiahouyuan_shensu_remaining as number | undefined) ?? 1
            if (xiahouyuan_shensu_remaining > 1) {
                state.pendingResponseQueue.splice(1, 0, {
                    type: ResponseType.SKILL_SHENSU_TARGET,
                    targetGeneralIndex: pending.targetGeneralIndex,
                    context: { ...ctx, xiahouyuan_shensu_remaining: xiahouyuan_shensu_remaining - 1 },
                })
            }
            return
        }

        // ── 神速二：选弃装备（已装备 或 手牌中的装备牌）
        case ResponseType.SKILL_SHENSU_EQUIP: {
            const action = data.action as string | undefined

            if (action && ['weapon', 'armor', 'plus_horse', 'minus_horse'].includes(action)) {
                // 弃已装备的装备
                const slot = action as keyof typeof targetGeneral.equip
                const equipCard = targetGeneral.equip[slot]
                if (!equipCard) return { error: '该装备栏为空' }
                clearEquipSlot(state, targetGeneral, slot)
                state.discard.push(equipCard)
                triggerXiaoji(state, targetGeneral)
                triggerNishou(state, targetGeneral, equipCard)
                addLog(state, `【${getGeneralName(targetGeneral)}】发动【神速二】，弃置装备${cardFullName(equipCard)}`)
            } else if (data.cardId) {
                // 弃手牌中的装备牌
                const cardIdx = targetGeneral.hand.findIndex(c => c.id === data.cardId)
                if (cardIdx === -1) return { error: '手牌中找不到此牌' }
                const card = targetGeneral.hand[cardIdx]
                if (card.category !== CardCategory.EQUIPMENT) return { error: '此牌不是装备牌' }
                targetGeneral.hand.splice(cardIdx, 1)
                state.discard.push(card)
                addLog(state, `【${getGeneralName(targetGeneral)}】发动【神速二】，弃置手牌中的装备牌${cardFullName(card)}`)
            } else {
                return { error: '请选择要弃置的装备' }
            }

            // 弃装备后，跳过出牌阶段并选杀目标
            state.pendingResponseQueue.shift()
            state.turnPhase = TurnPhase.DISCARD
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_SHENSU_TARGET,
                targetGeneralIndex: pending.targetGeneralIndex,
                context: { xiahouyuan_shensu_phase: 2 },
            })
            return
        }

        // ── 尚义（蒋钦）：观看目标手牌后选择获得其中一张
        case ResponseType.SKILL_SHANGYI_PICK: {
            const ctx = pendingCtx<Required<Pick<PendingContext, 'jiangqin_shangyi_targetIndex'>>>(pending)
            const victim = state.generals[ctx.jiangqin_shangyi_targetIndex]
            if (!victim || victim.hand.length === 0) {
                state.pendingResponseQueue.shift()
                return
            }
            if (!data.cardId) return { error: '请选择一张牌' }
            const idx = victim.hand.findIndex(c => c.id === data.cardId)
            if (idx < 0) return { error: '指定的牌不在其手牌中' }
            const got = victim.hand.splice(idx, 1)[0]
            targetGeneral.hand.push(got)
            addLog(state, `【${getGeneralName(targetGeneral)}】获得【${getGeneralName(victim)}】的${cardFullName(got)}（尚义）`)
            state.pendingResponseQueue.shift()
            return
        }

        // ── 反馈（司马懿）：选伤害来源的一张牌
        case ResponseType.SKILL_FANKUI_PICK: {
            const fkCtx = pendingCtx(pending)
            const fkResult = respondSkillFankuiPick(state, targetGeneral, pending, data)
            if (fkResult) return fkResult
            // 谋弈的【直取敌营】：拿完牌再结算【杀】伤害
            if (fkCtx.machao_mou_tieqi_mouyi_gain) {
                applyMouyiSlashDamage(state, fkCtx.machao_mou_tieqi_mouyi_attackerIndex as number,
                    fkCtx.machao_mou_tieqi_mouyi_victimIndex as number, fkCtx.attackCardId as string | undefined)
            }
            return
        }

        // ── 反间（周瑜）：目标选花色
        case ResponseType.SKILL_FANJIAN_SUIT: {
            const ctx = pendingCtx<Required<Pick<PendingContext, 'zhouyu_fanjian_userIndex'>>>(pending)
            const fanjianUser = state.generals[ctx.zhouyu_fanjian_userIndex]
            const chosenSuit = data.suit
            if (!chosenSuit || !['heart', 'diamond', 'spade', 'club'].includes(chosenSuit)) {
                return { error: '请选择一种花色（heart/diamond/spade/club）' }
            }
            // 随机取周瑜一张手牌
            if (fanjianUser.hand.length === 0) {
                state.pendingResponseQueue.shift()
                addLog(state, `【${getGeneralName(fanjianUser)}】没有手牌，反间失效`)
                return
            }
            const randIdx = randomInt(fanjianUser.hand.length)
            const givenCard = fanjianUser.hand.splice(randIdx, 1)[0]
            addLog(state, `【${getGeneralName(targetGeneral)}】选择了${suitSymbol(chosenSuit as CardSuit)}`)
            addLog(state, `随机抽取的牌为【${suitSymbol(givenCard.suit)}${valueName(givenCard.value)}】`)
            if (givenCard.suit !== chosenSuit) {
                addLog(state, `花色不同！对【${getGeneralName(targetGeneral)}】造成1点伤害`)
                // 无论花色是否相同，对手都获得这张牌
                targetGeneral.hand.push(givenCard)
                state.pendingResponseQueue.shift()
                dealDamage(state, fanjianUser, targetGeneral, 1)
            } else {
                addLog(state, `花色相同，无伤害`)
                // 无论花色是否相同，对手都获得这张牌
                targetGeneral.hand.push(givenCard)
                state.pendingResponseQueue.shift()
            }
            return
        }

        // ── 挑衅：目标选择出杀或放弃
        case ResponseType.SKILL_TIAOXIN_RESPONSE: {
            const ctx = pendingCtx<Required<Pick<PendingContext, 'jiangwei_tiaoxin_userIndex'>>>(pending)
            const tiaoxinUser = state.generals[ctx.jiangwei_tiaoxin_userIndex]
            // ── 嚣翻（彭羕）：观看牌堆底，取一张【杀】响应
            if (data.action === 'xiaofan') return startXiaofanResponse(state, targetGeneral, pending, 'slash')
            if (data.cardId && ctx.jiangwei_tiaoxin_canSlash === false) {
                return { error: '你不在其攻击范围内，不能对其使用【杀】' }
            }
            if (data.cardId) {
                // 出杀：走完整【杀】结算，让武器、铁骑/烈弓/龙吟等用牌技能与防具联动生效
                const cardIdx = targetGeneral.hand.findIndex(c => c.id === data.cardId)
                if (cardIdx === -1) return { error: '手牌中找不到此牌' }
                const card = targetGeneral.hand[cardIdx]
                if (!isCardUsableAsAttack(targetGeneral, card) && !wanshaSpAllowsSlash(state, targetGeneral, card)) return { error: '需要出【杀】' }
                state.pendingResponseQueue.shift()
                // 回合外响应出的【杀】不受出牌阶段【杀】次数限制，也不计入次数
                const slashResult = handleSlashUse(
                    state, targetGeneral, card, cardIdx, [tiaoxinUser], false, { skipAttackLimit: true })
                if (slashResult && 'error' in slashResult) {
                    state.pendingResponseQueue.unshift(pending)
                    return slashResult
                }
            } else {
                // 放弃 → 姜维选目标的手牌或装备弃掉
                addLog(state, `【${getGeneralName(targetGeneral)}】放弃出杀`)
                state.pendingResponseQueue.shift()
                const totalCards = targetGeneral.hand.length + Object.values(targetGeneral.equip).filter(Boolean).length
                if (totalCards > 0) {
                    state.pendingResponseQueue.unshift({
                        type: ResponseType.TRICK_TARGET_CARD_PICK,
                        targetGeneralIndex: ctx.jiangwei_tiaoxin_userIndex,
                        context: {
                            targetIndex: state.generals.indexOf(targetGeneral),
                            trickType: 'dismantle',
                        },
                    })
                    addLog(state, `【${getGeneralName(tiaoxinUser)}】选择弃掉【${getGeneralName(targetGeneral)}】的一张牌`)
                }
            }
            return
        }

        // ── 乱武：每个角色依次出杀或失血
        case ResponseType.SKILL_LUANWU_RESPONSE: {
            return respondSkillLuanwuResponse(state, targetGeneral, pending, data)
        }

        // ── 乱武②（界贾诩）：结算结束后视为使用一张无距离限制的【杀】
        case ResponseType.SKILL_LUANWU_EXTRA_SLASH: {
            const lwCtx = pendingCtx<Required<Pick<PendingContext, 'candidateIndices'>>>(pending)
            const lwUser = state.generals[pending.targetGeneralIndex]
            if (data.action === 'decline') {
                state.pendingResponseQueue.shift()
                addLog(state, `【${getGeneralName(lwUser)}】放弃【乱武】的额外【杀】`)
                return
            }
            const lwTargetIdx = data.targetIndex as number | undefined
            if (lwTargetIdx === undefined || !lwCtx.candidateIndices.includes(lwTargetIdx)) {
                return { error: '请选择合法的目标' }
            }
            const lwVictim = state.generals[lwTargetIdx]
            if (!lwUser?.alive || !lwVictim?.alive) {
                return { error: '目标已死亡' }
            }
            state.pendingResponseQueue.shift()
            addLog(state, `【${getGeneralName(lwUser)}】因【乱武】视为对【${getGeneralName(lwVictim)}】使用一张无距离限制的【杀】`)
            state.pendingResponseQueue.unshift({
                type: ResponseType.DODGE,
                targetGeneralIndex: lwTargetIdx,
                context: {
                    attackerGeneralIndex: state.generals.indexOf(lwUser),
                    requiredDodges: hasWushuangSkill(lwUser) ? 2 : 1,
                    dodgesReceived: 0,
                },
            })
            return
        }

        // ── 英魂（孙坚）：选目标+模式
        case ResponseType.SKILL_YINGHUN_CHOOSE: {
            const ctx = pendingCtx(pending)
            const yAction = data.action as string
            const yTargetIdx = data.targetIndex as number

            if (yAction === 'skip') {
                // 放弃
                addLog(state, `【${getGeneralName(targetGeneral)}】放弃发动【英魂】`)
                state.pendingResponseQueue.shift()
                continueFromPrepPhase(state)
                return
            }

            if (yTargetIdx == null || yTargetIdx < 0 || yTargetIdx >= state.generals.length) {
                return { error: '请选择一名其他角色' }
            }
            const yTarget = state.generals[yTargetIdx]
            if (!yTarget?.alive || yTarget === targetGeneral) return { error: '目标无效' }

            // X 可以是 0（界孙坚满血）：不能用 `|| 1` 兜底，否则「摸0弃1」被悄悄改成「摸1弃1」
            const sunjian_yinghun_lostHp = ctx.sunjian_yinghun_lostHp ?? 0

            if (yAction === 'modeB') {
                // 模式B：摸1弃X
                const drawn = drawCards(state, 1)
                yTarget.hand.push(...drawn)
                const discardCount = Math.min(sunjian_yinghun_lostHp, yTarget.hand.length + Object.values(yTarget.equip).filter(e => e != null).length)
                addLog(state, `【${getGeneralName(targetGeneral)}】发动【英魂】B，【${getGeneralName(yTarget)}】摸1张，需弃${discardCount}张`)
                state.pendingResponseQueue.shift()
                if (discardCount > 0) {
                    state.pendingResponseQueue.unshift({
                        type: ResponseType.SKILL_YINGHUN_DISCARD,
                        targetGeneralIndex: yTargetIdx,
                        context: { discardCount },
                    })
                } else {
                    continueFromPrepPhase(state)
                }
            } else {
                // 模式A：摸X弃1
                const drawn = drawCards(state, sunjian_yinghun_lostHp)
                yTarget.hand.push(...drawn)
                const discardCount = Math.min(1, yTarget.hand.length + Object.values(yTarget.equip).filter(e => e != null).length)
                addLog(state, `【${getGeneralName(targetGeneral)}】发动【英魂】A，【${getGeneralName(yTarget)}】摸${sunjian_yinghun_lostHp}张，需弃1张`)
                state.pendingResponseQueue.shift()
                if (discardCount > 0) {
                    state.pendingResponseQueue.unshift({
                        type: ResponseType.SKILL_YINGHUN_DISCARD,
                        targetGeneralIndex: yTargetIdx,
                        context: { discardCount },
                    })
                } else {
                    continueFromPrepPhase(state)
                }
            }

            return
        }

        // ── 英魂弃牌：目标选择弃哪些牌（手牌/装备）
        case ResponseType.SKILL_YINGHUN_DISCARD: {
            const ctx = pendingCtx(pending)
            const cardIds = data.cardIds as string[] | undefined ?? []
            const equipSlots = data.equipSlots ?? []
            const totalDiscard = cardIds.length + equipSlots.length

            // 弃牌数在发询问时按「当时的」手牌+装备封顶（见英魂结算的 min(...)），
            // 但目标可能在响应前阵亡、牌已经进弃牌堆，此时手里一张都没有，
            // 再按旧的 discardCount 校验就永远过不去（seed 3092 连拒 4 次）。
            const available = targetGeneral.hand.length
                + Object.values(targetGeneral.equip).filter((e) => e != null).length
            if (totalDiscard !== ctx.discardCount && !(totalDiscard === 0 && available === 0)) {
                return { error: `需要弃${ctx.discardCount}张牌（当前选了${totalDiscard}张）` }
            }

            // 弃手牌
            const discardedNames: string[] = []
            for (const cid of cardIds) {
                const idx = targetGeneral.hand.findIndex(c => c.id === cid)
                if (idx === -1) return { error: '手牌中找不到该牌' }
                const card = targetGeneral.hand.splice(idx, 1)[0]
                state.discard.push(card)
                discardedNames.push(cardDisplayName(card))
            }

            // 弃装备
            for (const slot of equipSlots) {
                const s = slot as keyof typeof targetGeneral.equip
                const equipCard = targetGeneral.equip[s]
                if (!equipCard) return { error: `装备栏 ${slot} 为空` }
                clearEquipSlot(state, targetGeneral, s)
                state.discard.push(equipCard)
                discardedNames.push(cardDisplayName(equipCard))
                triggerXiaoji(state, targetGeneral)
                triggerNishou(state, targetGeneral, equipCard)
            }

            addLog(state, `【${getGeneralName(targetGeneral)}】英魂弃牌：${discardedNames.join('、')}`)
            state.pendingResponseQueue.shift()
            // 目标回合外失去牌会触发屯田等响应（如界邓艾）：必须先把它们排进队列，
            // 否则 continueFromPrepPhase 看到队列为空会直接进入判定阶段，兵粮寸断先弹无懈询问
            if (discardedNames.length > 0) checkTuntian(state, targetGeneral)
            continueFromPrepPhase(state)
            return
        }

        // ── 天香选目标
        case ResponseType.SKILL_TIANXIANG_CHOOSE: {
            const ctx = pendingCtx<Required<Pick<PendingContext, 'attackerIndex' | 'damageAmount' | 'damageCardId' | 'xiaoqiao_tianxiang_discardedCardId'>>>(pending)
            const chosenIdx = data.targetIndex as number
            if (chosenIdx == null || chosenIdx < 0 || chosenIdx >= state.generals.length) {
                return { error: '请选择一名其他角色' }
            }
            const newTarget = state.generals[chosenIdx]
            if (!newTarget?.alive || newTarget === targetGeneral) return { error: '目标无效' }

            state.pendingResponseQueue.shift()
            if (!hasSkill(targetGeneral, 'xiaoqiao_jie_tianxiang')) {
                resolveXiaoqiaoTianxiangTransfer(state, targetGeneral, chosenIdx,
                    ctx.damageAmount, ctx.attackerIndex, ctx.damageCardId,
                    getGeneralName(targetGeneral))
                return
            }
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_TIANXIANG_OPTION,
                targetGeneralIndex: state.generals.indexOf(targetGeneral),
                context: {
                    chosenIndex: chosenIdx,
                    damageAmount: ctx.damageAmount,
                    attackerIndex: ctx.attackerIndex,
                    damageCardId: ctx.damageCardId,
                    xiaoqiao_tianxiang_discardedCardId: ctx.xiaoqiao_tianxiang_discardedCardId,
                },
            })
            addLog(state, `【${getGeneralName(targetGeneral)}】发动【天香】，将伤害转移给【${getGeneralName(newTarget)}】`)
            return
        }

        // ── 天香后续：令其受到1点伤害并摸牌，或令其失去1点体力并获得弃牌
        case ResponseType.SKILL_TIANXIANG_OPTION: {
            const ctx = pendingCtx<Required<Pick<PendingContext, 'attackerIndex' | 'chosenIndex'>>>(pending)
            const chosen = state.generals[ctx.chosenIndex]
            if (!chosen) return { error: '目标无效' }
            const action = data.action
            state.pendingResponseQueue.shift()

            if (action === 'damage') {
                const atk = ctx.attackerIndex >= 0 ? state.generals[ctx.attackerIndex] : null
                dealDamage(state, atk, chosen, 1, ctx.damageCardId)
                if (chosen.alive) {
                    const lost = Math.min(5, Math.max(0, chosen.maxHp - chosen.hp))
                    if (lost > 0) {
                        const drawn = drawCards(state, lost)
                        chosen.hand.push(...drawn)
                        addLog(state, `【${getGeneralName(chosen)}】因天香摸${lost}张牌`)
                    }
                }
                return
            }
            if (action === 'lose') {
                loseHp(state, chosen, 1)
                const discardedId = ctx.xiaoqiao_tianxiang_discardedCardId
                const idx = discardedId ? state.discard.findIndex(c => c.id === discardedId) : -1
                if (idx >= 0) {
                    const card = state.discard.splice(idx, 1)[0]
                    chosen.hand.push(card)
                    addLog(state, `【${getGeneralName(chosen)}】获得天香弃置的${cardFullName(card)}`)
                }
                return
            }
            return { error: '请选择天香的后续效果' }
        }

        // ── 奇谋（魏延）：选择失去的体力数
        case ResponseType.SKILL_QIMOU_HP: {
            const ctx = pendingCtx<Required<Pick<PendingContext, 'weiyan_qimou_maxHpLoss'>>>(pending)
            const amount = Number(data.amount)
            if (!Number.isFinite(amount) || amount < 1 || amount > ctx.weiyan_qimou_maxHpLoss) {
                return { error: `请选择 1 到 ${ctx.weiyan_qimou_maxHpLoss} 点体力` }
            }
            state.pendingResponseQueue.shift()
            loseHp(state, targetGeneral, amount)
            // 失去全部体力会当场进濒死：摸牌与距离/杀次数加成要等抢救结算完再做，
            // 否则濒死角色会先摸到牌（甚至摸到自己的【桃】），跟规则顺序相反。
            if (targetGeneral.hp <= 0) {
                state.pendingResponseQueue.push({
                    type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                    targetGeneralIndex: state.generals.indexOf(targetGeneral),
                    context: {
                        skillId: 'weiyan_qimou_finish',
                        skillName: '奇谋（后续）',
                        description: '奇谋结算：摸X张牌，本回合距离-X、杀次数上限+X',
                        autoExecute: true,
                        weiyan_qimou_finish_amount: amount,
                    },
                })
                return
            }
            const qimouDrawn = drawCards(state, amount)
            targetGeneral.hand.push(...qimouDrawn)
            targetGeneral.qimouDistanceReduce = amount
            targetGeneral.qimouSlashBonus = amount
            addLog(state, `【${getGeneralName(targetGeneral)}】发动【奇谋】，失去${amount}点体力，摸${qimouDrawn.length}张牌：本回合距离-${amount}，【杀】次数上限+${amount}`)
            return
        }

        // ── 狂骨（魏延）：回复1点体力或摸一张牌
        case ResponseType.SKILL_KUANGGU_CHOICE: {
            const action = data.action
            state.pendingResponseQueue.shift()
            if (action === 'heal') {
                if (targetGeneral.hp < targetGeneral.maxHp) {
                    recoverHp(state, targetGeneral, 1)
                    addLog(state, `【${getGeneralName(targetGeneral)}】发动【狂骨】，回复1点体力（${targetGeneral.hp}/${targetGeneral.maxHp}）`)
                } else {
                    const drawn = drawCards(state, 1)
                    targetGeneral.hand.push(...drawn)
                    addLog(state, `【${getGeneralName(targetGeneral)}】发动【狂骨】，摸一张牌`)
                }
                return
            }
            if (action === 'draw') {
                const drawn = drawCards(state, 1)
                targetGeneral.hand.push(...drawn)
                addLog(state, `【${getGeneralName(targetGeneral)}】发动【狂骨】，摸一张牌`)
                return
            }
            return
        }

        // ── 流离选目标
        case ResponseType.SKILL_LIULI_REDIRECT: {
            const ctx = pendingCtx<Required<Pick<PendingContext, 'attackerIndex' | 'candidateIndices'>>>(pending)
            const chosenIdx = data.targetIndex as number
            if (!ctx.candidateIndices.includes(chosenIdx)) return { error: '请从候选角色中选择' }
            const newTarget = state.generals[chosenIdx]
            if (!newTarget?.alive) return { error: '目标无效' }
            addLog(state, `【${getGeneralName(targetGeneral)}】将杀转移给【${getGeneralName(newTarget)}】`)
            state.pendingResponseQueue.shift()
            state.pendingResponseQueue.unshift({
                type: ResponseType.DODGE,
                targetGeneralIndex: chosenIdx,
                context: {
                    attackerGeneralIndex: ctx.attackerIndex,
                    requiredDodges: ctx.requiredDodges || 1,
                    dodgesReceived: 0,
                    attackCard: ctx.attackCard,
                },
            })
            // 流离转移后，检查雌雄双股剑（对新目标）
            maybeDoubleSwords(state, ctx.attackerIndex, chosenIdx, ctx.attackCard)
            return
        }

        // ── 乱武选目标：距离最近有多人时由玩家指定
        case ResponseType.SKILL_LUANWU_PICK_TARGET: {
            const ctx = pendingCtx<Required<Pick<PendingContext, 'candidateIndices'>>>(pending)
            const targetIdx = data.targetIndex as number | undefined
            if (targetIdx === undefined || !ctx.candidateIndices.includes(targetIdx)) {
                const names = ctx.candidateIndices.map(i => getGeneralName(state.generals[i])).join('、')
                return { error: `请选择一个目标（${names}）` }
            }
            const chosen = state.generals[targetIdx]
            if (!chosen?.alive) return { error: '目标角色不存在' }

            state.pendingResponseQueue.shift()
            addLog(state, `【${getGeneralName(targetGeneral)}】在乱武中对【${getGeneralName(chosen)}】使用了【杀】`)
            state.pendingResponseQueue.unshift({
                type: ResponseType.DODGE,
                targetGeneralIndex: targetIdx,
                context: {
                    attackerGeneralIndex: state.generals.indexOf(targetGeneral),
                    attackCard: ctx.attackCard,
                    // 与 SKILL_LUANWU_RESPONSE 一致：乱武的【杀】需尊重出杀者的【无双】
                    requiredDodges: hasWushuangSkill(targetGeneral) ? 2 : 1,
                    dodgesReceived: 0,
                },
            })
            return
        }

        // ── 借刀杀人：出杀或交武器
        // ── 火攻：目标展示手牌 → 使用者弃同花色牌造成火焰伤害
        case ResponseType.FIRE_ATTACK_SHOW: {
            return respondFireAttackShow(state, targetGeneral, pending, data)
        }

        case ResponseType.BORROW_SWORD_RESPONSE: {
            const ctx = pendingCtx<Required<Pick<PendingContext, 'killTargetIndex' | 'userIndex'>>>(pending)
            const user = state.generals[ctx.userIndex]

            // ── 嚣翻（彭羕）：观看牌堆底，取一张【杀】响应
            if (data.action === 'xiaofan') return startXiaofanResponse(state, targetGeneral, pending, 'slash')

            if (data.cardId) {
                // 出杀
                const cardIdx = targetGeneral.hand.findIndex(c => c.id === data.cardId)
                if (cardIdx === -1) return { error: '手牌中没有这张牌' }
                const card = targetGeneral.hand[cardIdx]
                if (!isCardUsableAsAttack(targetGeneral, card) && !wanshaSpAllowsSlash(state, targetGeneral, card)) return { error: '需要出【杀】' }

                state.pendingResponseQueue.shift()
                const forcedKillerIdx = state.generals.indexOf(targetGeneral)
                // 设伏（程昱 / ☆设伏）：借刀杀人的【杀】也是“使用”，出牌阶段外同样要问
                if (shefuNegateOnUseWithResume(state, targetGeneral, card, {
                    kind: 'borrow_slash',
                    userIndex: forcedKillerIdx,
                    cardId: card.id,
                    bladeUserIndex: ctx.userIndex,
                    killTargetIndex: ctx.killTargetIndex,
                })) return
                resolveBorrowSwordSlashUse(state, forcedKillerIdx, card.id, ctx.userIndex, ctx.killTargetIndex)
            } else {
                // 不出杀 → 交出武器
                if (targetGeneral.equip.weapon) {
                    const weapon = targetGeneral.equip.weapon
                    clearEquipSlot(state, targetGeneral, 'weapon')
                    triggerXiaoji(state, targetGeneral)
                    user.hand.push(weapon)
                    addLog(state, `【${getGeneralName(targetGeneral)}】放弃出杀，将武器${cardFullName(weapon)}交给【${getGeneralName(user)}】`)
                } else {
                    addLog(state, `【${getGeneralName(targetGeneral)}】放弃出杀但已无武器`)
                }
                state.pendingResponseQueue.shift()
            }
            return
        }

        // ── 过河拆桥/顺手牵羊：使用者选目标的牌
        case ResponseType.TRICK_TARGET_CARD_PICK: {
            return respondTrickTargetCardPick(state, targetGeneral, pending, data)
        }

        // ── 无懈可击已迁移到独立的 negateWindow 机制，不再通过 pendingResponseQueue 处理 ──

        // ── 万箭齐发：出闪或受伤
        case ResponseType.AOE_DODGE: {
            const ctx = pendingCtx<Required<Pick<PendingContext, 'sourceGeneralIndex'>>>(pending)
            // 舍宴（董允）：此牌对其无效
            if (targetGeneral.sheyanTrick && targetGeneral.sheyanTrick.turn === (state.turnSerial ?? 0)
                && targetGeneral.sheyanTrick.name === ctx.trickCardName) {
                targetGeneral.sheyanTrick = undefined
                state.pendingResponseQueue.shift()
                addLog(state, `【${getGeneralName(targetGeneral)}】受到【舍宴】影响，${ctx.trickCardName}对其无效`)
                return
            }
            const source = state.generals[ctx.sourceGeneralIndex]
            const action = data.action as string | undefined

            // 伏骑（麹义）：距离为1的目标不能打出【闪】响应
            if (ctx.quyi_fuqi_noRespond) {
                state.pendingResponseQueue.shift()
                addLog(state, `【${getGeneralName(source)}】发动【伏骑】，【${getGeneralName(targetGeneral)}】不能响应【万箭齐发】`)
                dealDamage(state, source, targetGeneral, 1, ctx.sourceCardId)
                return
            }

            // 謇谔①（陆凯）：被其牌生效的角色本回合不能再抵消牌
            if ((data.cardId || action) && jianECannotNegate(targetGeneral, ctx.sourceCardId)) {
                return { error: '【謇谔】：本回合不能再抵消牌' }
            }

            // ── 嚣翻（彭羕）：观看牌堆底，取一张【闪】响应
            if (action === 'xiaofan') return startXiaofanResponse(state, targetGeneral, pending, 'dodge')

            // 八卦阵判定
            if (action === 'eight_trigrams') {
                if (!hasBaguaArmor(targetGeneral)) return { error: '未装备八卦阵' }
                if (xianzhenIgnoresArmor(state, source, targetGeneral)) {
                    return { error: '【陷阵】无视防具，无法使用八卦阵' }
                }
                if (ctx.eightTrigramsUsed && (ctx.eightTrigramsJudgedFor ?? -1) === (ctx.dodgesReceived ?? 0)) {
                    return { error: '本次响应已使用过【八卦阵】' }
                }
                if (state.deck.length === 0) return { error: '牌堆为空' }
                ctx.eightTrigramsUsed = true
                ctx.eightTrigramsJudgedFor = ctx.dodgesReceived ?? 0
                performSkillJudge(state, targetGeneral, 'eight_trigrams', '八卦阵', {
                    pendingType: 'AOE_DODGE',
                })
                return
            }

            // ── 娴婉（杨艳）：未横置时横置武将牌，视为使用一张【闪】
            if (action === 'xianwan_dodge') {
                if (!hasSkill(targetGeneral, 'yangyan_xianwan')) return { error: '你没有此技能' }
                if (targetGeneral.chained) return { error: '【娴婉】需未横置时发动' }
                chainGeneral(state, targetGeneral, '娴婉')
                state.pendingResponseQueue.shift()
                addLog(state, `【${getGeneralName(targetGeneral)}】发动【娴婉】，横置武将牌，视为使用一张【闪】抵挡万箭齐发`)
                markJianENegate(state, targetGeneral)
                maybeTriggerLeiji(state, targetGeneral)
                // 士则（族陈群 / 族陈泰）：使用牌被响应
                maybeShize(state, source)
                return
            }

            // 其余「视为使用一张【闪】」的技能：和【杀】的 DODGE 响应同一套规则。
            // 这里原先只认八卦阵与娴婉，AI 发活墨时会带着牌落到下面的出闪分支，
            // 被 isCardUsableAsDodge 判成「此牌不能当【闪】使用」，白白丢掉一次技能。
            const aoeVirtual = tryAoeVirtualDodge(state, targetGeneral, action, data)
            if (aoeVirtual.error) return { error: aoeVirtual.error }
            if (aoeVirtual.handled) {
                if (aoeVirtual.awaitingPanel) return
                markJianENegate(state, targetGeneral)
                state.pendingResponseQueue.shift()
                // 士则（族陈群 / 族陈泰）：使用牌被响应
                maybeShize(state, source)
                return
            }

            let playedCard: Card | undefined
            if (data.cardId) {
                const cardIdx = targetGeneral.hand.findIndex(c => c.id === data.cardId)
                if (cardIdx === -1) return { error: '手牌中没有此牌' }
                const card = targetGeneral.hand[cardIdx]
                if (!isCardUsableAsDodge(targetGeneral, card)) return { error: '此牌不能当【闪】使用' }
                if (blockedByQianxi(targetGeneral, card)) return { error: '【潜袭】：不能打出该颜色的手牌' }
                targetGeneral.hand.splice(cardIdx, 1)
                state.discard.push(card)
                playedCard = card
                addLog(state, `【${getGeneralName(targetGeneral)}】出【闪】抵挡万箭齐发`)
            } else {
                noteDecline(state, state.generals.indexOf(targetGeneral), 'dodge',
                    targetGeneral.qianxiColor ? 0.4 : 0.7)
                addLog(state, `【${getGeneralName(targetGeneral)}】未出【闪】`)
                state.pendingResponseQueue.shift()
                dealDamage(state, source, targetGeneral, 1, ctx.sourceCardId)
                return
            }
            state.pendingResponseQueue.shift()
            if (playedCard) {
                // 明哲（诸葛瑾）：先出队再发问，询问才插得到队首、当场询问；
                // 旧写法在出队前调用并 push 到队尾，会等整张万箭结算完才问（种子 1973429898 .a18）
                checkMingzhe(state, targetGeneral, playedCard, true)
                noteExpansionCardUsed(state, targetGeneral, playedCard, [], undefined, true)
                markPlayedBasic(targetGeneral, playedCard)
                // 龙吟（SP关平）：一名角色打出【杀】时（南蛮抵挡等）
                maybeAskGuanpingSpLongyinOnPlay(state, targetGeneral, playedCard)
                // 冲阵（SP赵云）：以【龙胆】将【杀】当【闪】打出后
                if (playedCard.name === BasicCardName.ATTACK) {
                    triggerChongzhen(state, targetGeneral, playedCard, ctx.sourceGeneralIndex)
                }
            }
            // 雷击（张角）：打出【闪】后
            markJianENegate(state, targetGeneral)
            maybeTriggerLeiji(state, targetGeneral)
            // 士则（族陈群 / 族陈泰）：使用牌被响应
            maybeShize(state, source)
            return
        }

        // ── 南蛮入侵：出杀或受伤
        case ResponseType.AOE_ATTACK: {
            const ctx = pendingCtx<Required<Pick<PendingContext, 'sourceGeneralIndex'>>>(pending)
            // 舍宴（董允）：此牌对其无效
            if (targetGeneral.sheyanTrick && targetGeneral.sheyanTrick.turn === (state.turnSerial ?? 0)
                && targetGeneral.sheyanTrick.name === ctx.trickCardName) {
                targetGeneral.sheyanTrick = undefined
                state.pendingResponseQueue.shift()
                addLog(state, `【${getGeneralName(targetGeneral)}】受到【舍宴】影响，${ctx.trickCardName}对其无效`)
                return
            }
            const source = state.generals[ctx.sourceGeneralIndex]
            let playedCard: Card | undefined
            // 伏骑（麹义）：距离为1的目标不能打出【杀】响应
            if (ctx.quyi_fuqi_noRespond) {
                state.pendingResponseQueue.shift()
                addLog(state, `【${getGeneralName(source)}】发动【伏骑】，【${getGeneralName(targetGeneral)}】不能响应【南蛮入侵】`)
                resolveHuoshouDamage(state, source, targetGeneral, ctx.sourceCardId)
                return
            }
            // ── 玄注（陆凯·阳）：置一张牌，视为使用【杀】
            if (data.action === 'lukai_xuanzhu') {
                const outcome = applyXuanzhuResponse(state, targetGeneral, data.cardId, '杀')
                if (outcome) return outcome
                state.pendingResponseQueue.shift()
                // 士则（族陈群 / 族陈泰）：使用牌被响应
                maybeShize(state, source)
                return
            }
            // ── 嚣翻（彭羕）：观看牌堆底，取一张【杀】响应
            if (data.action === 'xiaofan') return startXiaofanResponse(state, targetGeneral, pending, 'slash')
            // ── 镇御（谋朱然）：横置一名未横置的角色，视为使用一张【杀】
            if (data.action === 'zhenyu_slash') {
                const zyReason = zhenyuBlockedReason(state, targetGeneral)
                if (zyReason) return { error: zyReason }
                const zyChain = pickZhenyuChainTarget(state, targetGeneral)
                if (!zyChain) return { error: '没有未横置的角色' }
                chainGeneral(state, zyChain, '镇御')
                markZhenyuUsed(state, targetGeneral, BasicCardName.ATTACK)
                state.pendingResponseQueue.shift()
                addLog(state, `【${getGeneralName(targetGeneral)}】发动【镇御】，横置【${getGeneralName(zyChain)}】，视为使用一张【杀】抵挡${ctx.trickCardName === TrickCardName.BARBARIANS ? '南蛮入侵' : '万箭齐发'}`)
                maybeShize(state, source)
                return
            }
            // ── 卫境（鲁芝）：每轮限一次，视为使用一张【杀】
            if (data.action === 'weijing_slash') {
                if (!hasSkill(targetGeneral, 'luzhi_weijing')) return { error: '你没有此技能' }
                const roundNo = currentRound(state)
                if (targetGeneral.weijingRound !== undefined && targetGeneral.weijingRound === roundNo) {
                    return { error: '本轮已发动过【卫境】' }
                }
                targetGeneral.weijingRound = roundNo
                addLog(state, `【${getGeneralName(targetGeneral)}】发动【卫境】，视为使用一张【杀】抵挡${ctx.trickCardName === TrickCardName.BARBARIANS ? '南蛮入侵' : '万箭齐发'}`)
                state.pendingResponseQueue.shift()
                // 士则（族陈群 / 族陈泰）：使用牌被响应
                maybeShize(state, source)
                return
            }
            // ── 娴婉（杨艳）：横置时重置武将牌，视为使用一张【杀】
            if (data.action === 'xianwan_slash') {
                if (!hasSkill(targetGeneral, 'yangyan_xianwan')) return { error: '你没有此技能' }
                if (!targetGeneral.chained) return { error: '【娴婉】需横置时发动' }
                if (!tryResetChain(state, targetGeneral, '娴婉')) {
                    return { error: '武将牌未能重置，无法发动【娴婉】' }
                }
                state.pendingResponseQueue.shift()
                addLog(state, `【${getGeneralName(targetGeneral)}】发动【娴婉】，重置武将牌，视为使用一张【杀】抵挡南蛮入侵`)
                // 士则（族陈群 / 族陈泰）：使用牌被响应
                maybeShize(state, source)
                return
            }
            // ── 镇胆①（闪赵云）：非基本手牌当【杀】打出
            if (data.action === 'zhendan') {
                const outcome = applyZhendanRespond(state, targetGeneral, data.cardId, BasicCardName.ATTACK)
                if (outcome) return outcome
                state.pendingResponseQueue.shift()
                // 士则（族陈群 / 族陈泰）：使用牌被响应
                maybeShize(state, source)
                return
            }
            if (data.cardId) {
                const cardIdx = targetGeneral.hand.findIndex(c => c.id === data.cardId)
                if (cardIdx === -1) return { error: '手牌中没有此牌' }
                const card = targetGeneral.hand[cardIdx]
                if (!isCardUsableAsAttack(targetGeneral, card) && !wanshaSpAllowsSlash(state, targetGeneral, card)) return { error: '此牌不能当【杀】使用' }
                if (blockedByQianxi(targetGeneral, card)) return { error: '【潜袭】：不能打出该颜色的手牌' }
                targetGeneral.hand.splice(cardIdx, 1)
                state.discard.push(card)
                playedCard = card
                // 龙胆（赵云 / SP赵云）：用【闪】当【杀】抵挡南蛮，日志要说清是哪条转化
                addLog(state, card.name !== BasicCardName.ATTACK && hasSkill(targetGeneral, 'zhaoyun_longdan')
                    ? `【${getGeneralName(targetGeneral)}】发动【龙胆】，将${cardFullName(card)}当【杀】打出抵挡南蛮入侵`
                    : `【${getGeneralName(targetGeneral)}】出【杀】抵挡南蛮入侵`)
            } else {
                noteDecline(state, state.generals.indexOf(targetGeneral), 'slash',
                    targetGeneral.qianxiColor ? 0.4 : 0.8)
                addLog(state, `【${getGeneralName(targetGeneral)}】未出【杀】`)
                state.pendingResponseQueue.shift()
                resolveHuoshouDamage(state, source, targetGeneral, ctx.sourceCardId)
                return
            }
            state.pendingResponseQueue.shift()
            if (playedCard) {
                // 同万箭：出队后再问明哲，避免询问被压到队尾、等整张南蛮结算完才弹
                checkMingzhe(state, targetGeneral, playedCard, true)
                noteExpansionCardUsed(state, targetGeneral, playedCard, [], undefined, true)
                markPlayedBasic(targetGeneral, playedCard)
                // 龙吟（SP关平）：一名角色打出【杀】时（南蛮抵挡等）
                maybeAskGuanpingSpLongyinOnPlay(state, targetGeneral, playedCard)
                // 冲阵（SP赵云）：以【龙胆】将【闪】当【杀】打出后
                if (playedCard.name === BasicCardName.DODGE) {
                    triggerChongzhen(state, targetGeneral, playedCard, ctx.sourceGeneralIndex)
                }
                // 士则（族陈群 / 族陈泰）：使用牌被响应
                maybeShize(state, source)
            }
            return
        }

        // ── 雌雄双股剑：目标选择弃1牌或让对方摸1牌
        case ResponseType.EQUIP_DOUBLE_SWORDS_CHOICE: {
            const ctx = pendingCtx<Required<Pick<PendingContext, 'attackerGeneralIndex'>>>(pending)
            const attacker = state.generals[ctx.attackerGeneralIndex]
            const dsAction = data.action as string

            if (dsAction === 'discard') {
                if (!data.cardId) return { error: '请选择一张手牌弃置' }
                const cardIdx = targetGeneral.hand.findIndex(c => c.id === data.cardId)
                if (cardIdx === -1) return { error: '手牌中找不到此牌' }
                const card = targetGeneral.hand.splice(cardIdx, 1)[0]
                state.discard.push(card)
                addLog(state, `【${getGeneralName(targetGeneral)}】弃置1张手牌（雌雄双股剑）`)
            } else {
                // draw：让攻击者摸1牌
                const drawn = drawCards(state, 1)
                attacker.hand.push(...drawn)
                addLog(state, `【${getGeneralName(targetGeneral)}】让【${getGeneralName(attacker)}】摸1张牌（雌雄双股剑）`)
            }
            state.pendingResponseQueue.shift()
            return
        }

        // ── 麒麟弓：选择弃哪匹马 / 加强版任意装备
        case ResponseType.EQUIP_KYLIN_BOW_CHOICE: {
            const ctx = pendingCtx<Required<Pick<PendingContext, 'attackCard' | 'targetIndex'>>>(pending)
            const kbTarget = state.generals[ctx.targetIndex]

            // 麒麟弓（加强）②：造成伤害后，攻击者弃1张手牌，弃置目标同花色的一张装备
            if (ctx.equip_kylin_bow_afterDamage) {
                const kbAction = data.action as string | undefined
                if (kbAction === 'cancel' || kbAction === 'decline') {
                    state.pendingResponseQueue.shift()
                    return
                }
                if (!kbTarget?.alive) {
                    state.pendingResponseQueue.shift()
                    return
                }
                if (!data.cardId) return { error: '请先选择一张要弃置的手牌' }
                const kbHandIdx = targetGeneral.hand.findIndex(c => c.id === data.cardId)
                if (kbHandIdx < 0) return { error: '手牌中找不到此牌' }
                const kbSlots = ['weapon', 'armor', 'plus_horse', 'minus_horse', 'treasure'] as const
                const kbSlot = kbSlots.find(s => s === kbAction)
                const kbEquip = kbSlot ? kbTarget.equip[kbSlot] : undefined
                if (!kbSlot || !kbEquip) return { error: '目标该装备栏没有牌' }
                // 奇才（界黄月英）：其他角色不能弃置其防具牌
                if (kbSlot === 'armor' && kbTarget.generalId === 'huangyueying_jie'
                    && hasSkill(kbTarget, 'huangyueying_qicai')) {
                    return { error: '奇才：不能弃置其防具牌' }
                }
                const kbHandCard = targetGeneral.hand[kbHandIdx]
                if (kbHandCard.suit !== kbEquip.suit) return { error: '只能弃置与弃牌花色相同的装备' }
                // 询问是在伤害时入队的：真正弃牌前再确认一次“限五次”没被上一次用掉
                if (skillUseBlocked(state, targetGeneral, 'weapon:kylin_bow')) {
                    state.pendingResponseQueue.shift()
                    return
                }
                consumeSkillUse(state, targetGeneral, 'weapon:kylin_bow')
                targetGeneral.hand.splice(kbHandIdx, 1)
                state.discard.push(kbHandCard)
                clearEquipSlot(state, kbTarget, kbSlot)
                state.discard.push(kbEquip)
                triggerXiaoji(state, kbTarget)
                triggerNishou(state, kbTarget, kbEquip)
                addLog(state, `【${getGeneralName(targetGeneral)}】发动【麒麟弓】弃${cardFullName(kbHandCard)}，弃置【${getGeneralName(kbTarget)}】的${cardFullName(kbEquip)}`)
                state.pendingResponseQueue.shift()
                return
            }

            const horseChoice = data.action as string // 'plus' / 'minus' / 装备栏名

            if (kbTarget?.alive) {
                if (ctx.anyEquip) {
                    const slots = ['weapon', 'armor', 'plus_horse', 'minus_horse', 'treasure'] as const
                    const slot = slots.find(s => s === horseChoice)
                    const equipCard = slot ? kbTarget.equip[slot] : undefined
                    if (slot && equipCard) {
                        clearEquipSlot(state, kbTarget, slot)
                        state.discard.push(equipCard)
                        triggerXiaoji(state, kbTarget)
                        triggerNishou(state, kbTarget, equipCard)
                        addLog(state, `【${getGeneralName(targetGeneral)}】发动【麒麟弓】弃了【${getGeneralName(kbTarget)}】的装备${cardFullName(equipCard)}`)
                    }
                } else if (horseChoice === 'plus' && kbTarget.equip.plus_horse) {
                    const plusHorse = kbTarget.equip.plus_horse
                    state.discard.push(plusHorse)
                    clearEquipSlot(state, kbTarget, 'plus_horse')
                    triggerXiaoji(state, kbTarget)
                    triggerNishou(state, kbTarget, plusHorse)
                    addLog(state, `【${getGeneralName(targetGeneral)}】发动【麒麟弓】弃了【${getGeneralName(kbTarget)}】的+1马`)
                } else if (horseChoice === 'minus' && kbTarget.equip.minus_horse) {
                    const minusHorse = kbTarget.equip.minus_horse
                    state.discard.push(minusHorse)
                    clearEquipSlot(state, kbTarget, 'minus_horse')
                    triggerXiaoji(state, kbTarget)
                    triggerNishou(state, kbTarget, minusHorse)
                    addLog(state, `【${getGeneralName(targetGeneral)}】发动【麒麟弓】弃了【${getGeneralName(kbTarget)}】的-1马`)
                }
            }

            // 先移除本 pending，再结算伤害（与 handleDodgeFailed 一致）
            // dealDamage 会 unshift 濒死询问（PEACH_SAVE_ASK）等到队列头；若先造伤后 shift，
            // 被移除的是刚 unshift 进来的濒死询问，本 pending 会留在队头被反复重入 → 目标体力无限下降
            state.pendingResponseQueue.shift()
            // 询问里的 killDamage 只是预览：弃完牌再按当前局面重算，保证加成只在这里消耗一次
            const killDamage = calcKillDamage(state, targetGeneral, kbTarget, ctx.attackCard)
            dealDamage(state, targetGeneral, kbTarget, killDamage, ctx.attackCard?.id, slashDamageOpts(targetGeneral, ctx.attackCard, state.weaponEnhance === true))
            noteSlashTargetResolved(state, ctx.attackCard)
            return
        }

        // ── 寒冰剑：攻击者选择弃目标的牌
        case ResponseType.EQUIP_ICE_SWORD_PICK: {
            const ctx = pendingCtx<Required<Pick<PendingContext, 'iceTargetIndex' | 'remainingPicks'>>>(pending)
            const iceLabel = (ctx as { iceLabel?: string }).iceLabel ?? '寒冰剑'
            const iceTarget = state.generals[ctx.iceTargetIndex]
            if (!iceTarget?.alive) {
                state.pendingResponseQueue.shift()
                return
            }
            // 奇才（黄月英）：其他角色不能弃置其防具牌，该防具不算可弃目标。
            // 之前 hasAnyCard 把它算进来，AI 又按不可弃排除后发出空 payload，
            // 于是落到「无效选择」：放弃同样被拒 → 整条寒冰剑询问被强制跳过。
            const iceArmorLocked = iceTarget.generalId === 'huangyueying_jie'
                && hasSkill(iceTarget, 'huangyueying_qicai')
                && state.generals[state.activeGeneralIndex] !== iceTarget
            const iceSlots = ['weapon', 'armor', 'plus_horse', 'minus_horse'] as const
            const iceAutoSlot = iceSlots.find((s) => !!iceTarget.equip[s] && !(s === 'armor' && iceArmorLocked))
            const iceHasAnyCard = iceTarget.hand.length > 0 || !!iceAutoSlot
            if (!iceHasAnyCard) {
                addLog(state, `【${getGeneralName(iceTarget)}】已无牌可弃，${iceLabel}效果结束`)
                state.pendingResponseQueue.shift()
                return
            }
            const rawIceAction = data.action as string | undefined
            const iceActionValid = (rawIceAction === 'hand' && iceTarget.hand.length > 0)
                || iceSlots.some((s) => s === rawIceAction && !!iceTarget.equip[s]
                    && !(s === 'armor' && iceArmorLocked))
            const action = iceActionValid
                ? rawIceAction as string
                : iceTarget.hand.length > 0 ? 'hand' : iceAutoSlot!

            if (action === 'hand') {
                // 随机弃一张手牌
                const randIdx = randomInt(iceTarget.hand.length)
                const card = iceTarget.hand.splice(randIdx, 1)[0]
                state.discard.push(card)
                addLog(state, `【${getGeneralName(targetGeneral)}】弃了【${getGeneralName(iceTarget)}】的手牌${cardFullName(card)}`)
                checkMingzhe(state, iceTarget, card)
                maybeZongxuan(state, iceTarget, [card])
            } else if (['weapon', 'armor', 'plus_horse', 'minus_horse'].includes(action)) {
                const slot = action as keyof typeof iceTarget.equip
                const equipCard = iceTarget.equip[slot]
                if (!equipCard) return { error: '目标该装备栏为空' }
                clearEquipSlot(state, iceTarget, slot)
                state.discard.push(equipCard)
                triggerXiaoji(state, iceTarget)
                triggerNishou(state, iceTarget, equipCard)
                addLog(state, `【${getGeneralName(targetGeneral)}】弃了【${getGeneralName(iceTarget)}】的装备${cardFullName(equipCard)}`)
                checkMingzhe(state, iceTarget, equipCard)
                maybeZongxuan(state, iceTarget, [equipCard])
            } else {
                return { error: '无效选择' }
            }

            ctx.remainingPicks -= 1
            // 检查目标是否还有牌
            const totalLeft = iceTarget.hand.length + Object.values(iceTarget.equip).filter(Boolean).length
            if (ctx.remainingPicks <= 0 || totalLeft === 0) {
                state.pendingResponseQueue.shift()
                addLog(state, `${iceLabel}效果结束，不造成伤害`)
            }
            return
        }

        // ── 五谷丰登选牌
        case ResponseType.HARVEST_PICK: {
            const pool = state.harvestPool ?? []
            if (pool.length === 0) {
                state.pendingResponseQueue.shift()
                return
            }
            const pickedId = data.cardId
            const pickedIdx = pickedId ? pool.findIndex(c => c.id === pickedId) : -1
            let picked: Card
            if (pickedIdx >= 0) {
                picked = pool.splice(pickedIdx, 1)[0]
            } else {
                // 没选或选无效 → 默认第一张
                picked = pool.splice(0, 1)[0]
            }
            targetGeneral.hand.push(picked)
            rememberCards(state, state.generals.indexOf(targetGeneral), [picked], '五谷丰登')
            addLog(state, `【${getGeneralName(targetGeneral)}】从五谷丰登中选择了${cardFullName(picked)}`)

            state.pendingResponseQueue.shift()

            // 如果没有更多 HARVEST_PICK 待处理，剩余牌进弃牌堆
            const hasMore = state.pendingResponseQueue.some(p => p.type === ResponseType.HARVEST_PICK)
            if (!hasMore && pool.length > 0) {
                state.discard.push(...pool)
                addLog(state, `五谷丰登剩余 ${pool.length} 张牌进入弃牌堆`)
                state.harvestPool = undefined
            }
            return
        }

        // ── 濒死询问：出桃 / 救主 / 急救 / 跳过
        case ResponseType.PEACH_SAVE_ASK: {
            return respondPeachSaveAsk(state, targetGeneral, pending, data)
        }

        // ── 判定介入：鬼才/缓释/鬼道 — 打出牌替换判定牌 或 跳过
        case ResponseType.JUDGE_INTERVENE: {
            return respondJudgeIntervene(state, targetGeneral, pending, data)
        }

        // ── 雷击（张角）：选择令哪名存活角色判定（可放弃）
        case ResponseType.SKILL_LEIJI_TARGET: {
            const leijiAction = data.action as string | undefined
            const chosenIdx = data.targetIndex as number | undefined
            if (leijiAction === 'decline' || chosenIdx === undefined) {
                addLog(state, `【${getGeneralName(targetGeneral)}】放弃发动【雷击】`)
                state.pendingResponseQueue.shift()
                return
            }
            const judgeTarget = state.generals[chosenIdx]
            if (!judgeTarget || !judgeTarget.alive) return { error: '目标不存在或已死亡' }

            const sourceIdx = state.generals.indexOf(targetGeneral)
            state.pendingResponseQueue.shift()
            addLog(state, `【${getGeneralName(targetGeneral)}】发动【雷击】，令【${getGeneralName(judgeTarget)}】判定`)
            // 判定牌归属被指定的角色
            performSkillJudge(state, judgeTarget, 'leiji', '雷击', {
                leijiSourceIndex: sourceIdx,
                zhangjiao_leiji_targetIndex: chosenIdx,
            })
            return
        }

        // ── 刚烈（夏侯惇-竞）：选择令哪名敌方角色判定（可放弃）
        case ResponseType.SKILL_GANGLIE_TARGET: {
            const ganglieAction = data.action as string | undefined
            const chosenIdx = data.targetIndex as number | undefined
            if (ganglieAction === 'decline' || chosenIdx === undefined) {
                addLog(state, `【${getGeneralName(targetGeneral)}】放弃发动【刚烈】`)
                state.pendingResponseQueue.shift()
                return
            }
            const judgeTarget = state.generals[chosenIdx]
            if (!judgeTarget || !judgeTarget.alive) return { error: '目标不存在或已死亡' }
            if (judgeTarget.faction === targetGeneral.faction) return { error: '须选择一名敌方角色' }
            state.pendingResponseQueue.shift()
            addLog(state, `【${getGeneralName(targetGeneral)}】发动【刚烈】，令【${getGeneralName(judgeTarget)}】判定`)
            performSkillJudge(state, judgeTarget, 'ganglie', '刚烈', {
                attackerGeneralIndex: chosenIdx,
                xiahoudun_ganglie_sourceIndex: state.generals.indexOf(targetGeneral),
            })
            return
        }

        // ── 说盟（孙乾）：选择拼点对象
        // ── 通用：技能选择目标（谦雅 / 旋风 / 弘援） ──
        case ResponseType.SKILL_CHOOSE_TARGET: {
            return respondSkillChooseTarget(state, targetGeneral, pending, data)
        }

        // ── 通用：选择交给指定角色的手牌（谦雅 / 忘隙） ──
        case ResponseType.SKILL_GIVE_CARDS: {
            const ctx = pendingCtx(pending)
            const action = data.action as string | undefined
            const receiver = state.generals[ctx.toIndex as number]
            if (action === 'decline') {
                if (ctx.mandatory) return { error: `【${ctx.skillName}】必须选择手牌交给对方` }
                if (ctx.skillId === 'zhugejin_jie_hongyuan_give') targetGeneral.hongyuanGiveQueue = []
                addLog(state, `【${getGeneralName(targetGeneral)}】放弃发动【${ctx.skillName}】`)
                state.pendingResponseQueue.shift()
                return
            }
            if (!receiver?.alive) {
                state.pendingResponseQueue.shift()
                if (ctx.skillId === 'zhugejin_jie_hongyuan_give') {
                    const rest = (targetGeneral.hongyuanGiveQueue ?? []).slice(1)
                    targetGeneral.hongyuanGiveQueue = rest
                    if (rest.length > 0 && targetGeneral.alive && targetGeneral.hand.length > 0) {
                        askGiveCards(state, targetGeneral, rest[0], 'zhugejin_jie_hongyuan_give', '弘援',
                            `选择一张手牌交给【${getGeneralName(state.generals[rest[0]])}】`, 1)
                    }
                }
                return
            }
            const cardIds = (data.cardIds as string[] | undefined) ?? []
            const need = Math.max(0, (ctx.count as number) ?? 0)
            // 谦雅是“任意张牌”：允许把装备区的牌也交出去
            const allowEquip = !!ctx.allowEquip
            if (cardIds.length < Math.max(1, need) || (need > 0 && cardIds.length !== need)) {
                return { error: need > 0 ? `请选择 ${need} 张牌` : '请至少选择 1 张牌' }
            }
            const cards: Card[] = []
            for (const id of [...new Set(cardIds)]) {
                const i = targetGeneral.hand.findIndex(c => c.id === id)
                if (i >= 0) {
                    cards.push(targetGeneral.hand.splice(i, 1)[0])
                    continue
                }
                if (!allowEquip) return { error: '手牌中没有此牌' }
                const detached = detachCardFromHandOrEquip(state, targetGeneral, id)
                if ('error' in detached) return { error: '手牌或装备区中没有此牌' }
                cards.push(detached)
            }
            receiver.hand.push(...cards)
            state.pendingResponseQueue.shift()
            // 「交给」是同一次发动的后续步骤，不是新的一次发动：
            // 标成 skillDetail，赛后统计才不会把一次强易/仁德/弘援记成两次。
            addLog(state, `【${getGeneralName(targetGeneral)}】发动【${ctx.skillName}】，将${cards.map(c => cardFullName(c)).join('、')}交给【${getGeneralName(receiver)}】`,
                { skillDetail: true })
            // 推诚（谋黄权）/ 萦香（族荀莳）等挂在「交给之后」的技能
            runGiveCardsHooks(state, targetGeneral, receiver, cards, ctx.skillId as string | undefined)
            // 定州（界鲁肃）：交够牌之后「获得其场上的所有牌」——装备区和判定区的牌都进手牌。
            // 不是 applyFieldMove 的「移动到自己的装备区」：文本是「获得」，判定区的乐/兵粮到手也是能用的牌。
            if (ctx.skillId === 'lusu_jing_dingzhou' && receiver.alive) {
                const dzGained: Card[] = []
                for (const slot of Object.values(EquipSlot)) {
                    const dzCard = clearEquipSlot(state, receiver, slot)
                    if (!dzCard) continue
                    receiver.lostCardTurn = state.turnSerial
                    triggerXiaoji(state, receiver)
                    checkTuntian(state, receiver)
                    dzGained.push(dzCard)
                }
                dzGained.push(...receiver.judgeZone.splice(0))
                if (dzGained.length > 0) {
                    targetGeneral.hand.push(...dzGained)
                    addLog(state, `【${getGeneralName(targetGeneral)}】【定州】获得【${getGeneralName(receiver)}】场上的${dzGained.length}张牌`)
                }
            }
            triggerLianying(state, targetGeneral)
            // 恩怨②（界法正）：收到的牌花色不为♥，法正摸一张牌
            if (ctx.skillId === 'fazheng_enyuan' && receiver.alive
                && hasSkill(receiver, 'fazheng_jie_enyuan')
                && cards.some(c => c.suit !== CardSuit.HEART)) {
                const drawn = drawForGeneral(state, receiver, 1)
                receiver.hand.push(...drawn)
                addLog(state, `【${getGeneralName(receiver)}】【恩怨】收到的牌花色不为♥，摸${drawn.length}张牌`)
            }
            // 弘援（诸葛瑾）：依次询问下一个交牌目标
            if (ctx.skillId === 'zhugejin_jie_hongyuan_give') {
                const rest = (targetGeneral.hongyuanGiveQueue ?? []).slice(1)
                targetGeneral.hongyuanGiveQueue = rest
                if (rest.length > 0 && targetGeneral.alive && targetGeneral.hand.length > 0) {
                    askGiveCards(state, targetGeneral, rest[0], 'zhugejin_jie_hongyuan_give', '弘援',
                        `选择一张手牌交给【${getGeneralName(state.generals[rest[0]])}】`, 1)
                }
            }
            // 谦雅（孙乾 / 界孙乾）：交给一名角色所有手牌，或交给其他角色的牌数不小于体力值 →「你可以」摸一张牌
            if (ctx.skillId === 'sunqian_qianya' && hasSkill(targetGeneral, 'sunqian_qianya')) {
                const phaseKey = currentPhaseKey(state)
                if ((targetGeneral.hand.length === 0 || cards.length >= targetGeneral.hp)
                    && targetGeneral.qianyaDrawPhase !== phaseKey) {
                    state.pendingResponseQueue.unshift({
                        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                        targetGeneralIndex: state.generals.indexOf(targetGeneral),
                        context: {
                            skillId: targetGeneral.generalId === 'sunqian_jie'
                                ? 'sunqian_jie_qianya_draw' : 'sunqian_qianya_draw',
                            skillName: '谦雅',
                            description: '你可以摸一张牌',
                        },
                    })
                }
            }
            return
        }

        // ── 通用：选择自己的一张牌（弃置 / 置于武将牌上） ──
        // ── 斗地主：存活农民的阵亡奖励二选一 ──
        case ResponseType.LANDLORD_REWARD: {
            const action = data.action as string | undefined
            state.pendingResponseQueue.shift()
            if (action === 'recover') {
                const before = targetGeneral.hp
                recoverHp(state, targetGeneral, 1)
                addLog(state, `【${getGeneralName(targetGeneral)}】选择回复1点体力（${before}→${targetGeneral.hp}）`)
            } else {
                const rewardDrawn = drawCards(state, 2)
                targetGeneral.hand.push(...rewardDrawn)
                addLog(state, `【${getGeneralName(targetGeneral)}】选择摸${rewardDrawn.length}张牌`)
            }
            return
        }

        // ── 4v4：7/8 号位开局置换手牌 ──
        case ResponseType.FOUR_MULLIGAN: {
            const rawIds = Array.isArray(data.cardIds) ? data.cardIds as string[] : []
            const ids = [...new Set(rawIds)]
            const skip = data.action === 'skip' || data.action === 'decline' || ids.length === 0
            if (skip) {
                state.pendingResponseQueue.shift()
                addLog(state, `【${getGeneralName(targetGeneral)}】放弃置换起始手牌`)
                return
            }
            const chosen = targetGeneral.hand.filter((c) => ids.includes(c.id))
            if (chosen.length !== ids.length) {
                return { error: '选择的牌不在手牌中' }
            }
            state.pendingResponseQueue.shift()
            const idSet = new Set(ids)
            targetGeneral.hand = targetGeneral.hand.filter((c) => !idSet.has(c.id))
            const fresh = drawCards(state, chosen.length)
            targetGeneral.hand.push(...fresh)
            state.deck.push(...chosen)
            state.deck = shuffleInPlace(state.deck)
            addLog(state, `【${getGeneralName(targetGeneral)}】置换${chosen.length}张起始手牌`)
            return
        }

        case ResponseType.SKILL_PICK_CARD: {
            return respondSkillPickCard(state, targetGeneral, pending, data)
        }

        case ResponseType.SKILL_SHUOMENG_TARGET: {
            const chosenIdx = data.targetIndex as number | undefined
            const smCtx = pendingCtx(pending)
            const smResume = smCtx.sunqian_shuomeng_resume as string | undefined
            const smExtra = {
                skipAction: !!smCtx.sunqian_shuomeng_skipAction,
                skipDraw: !!smCtx.sunqian_shuomeng_skipDraw,
            }
            if (chosenIdx === undefined) {
                state.pendingResponseQueue.shift()
                addLog(state, `【${getGeneralName(targetGeneral)}】放弃发动【说盟】`)
                resumeShuomengPhase(state, smResume, smExtra)
                return
            }
            const chosen = state.generals[chosenIdx]
            if (!chosen || !chosen.alive || chosen === targetGeneral) {
                return { error: '须选择一名其他存活角色' }
            }
            if (targetGeneral.hand.length === 0 || chosen.hand.length === 0) {
                return { error: '双方都须有手牌' }
            }
            state.pendingResponseQueue.shift()
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_SHUOMENG_CARD,
                targetGeneralIndex: state.generals.indexOf(targetGeneral),
                context: {
                    phase: 'first',
                    opponentIndex: chosenIdx,
                    sunqian_shuomeng_resume: smResume,
                    sunqian_shuomeng_skipAction: smCtx.sunqian_shuomeng_skipAction,
                    sunqian_shuomeng_skipDraw: smCtx.sunqian_shuomeng_skipDraw,
                },
            })
            addLog(state, `【${getGeneralName(targetGeneral)}】发动【说盟】，与【${getGeneralName(chosen)}】拼点，选择一张手牌`)
            return
        }

        // ── 说盟（孙乾）：选择拼点用的手牌
        case ResponseType.SKILL_SHUOMENG_CARD: {
            return respondSkillShuomengCard(state, targetGeneral, pending, data)
        }

        // ── 秘计（王异）：选择交牌对象与手牌
        case ResponseType.SKILL_MIJI_GIVE: {
            return respondSkillMijiGive(state, targetGeneral, pending, data)
        }

        // ── 奇制（王基）：选择弃牌目标
        case ResponseType.SKILL_QIZHI_TARGET: {
            const chosenIdx = data.targetIndex as number | undefined
            if (chosenIdx === undefined) {
                state.pendingResponseQueue.shift()
                addLog(state, `【${getGeneralName(targetGeneral)}】放弃发动【奇制】`)
                return
            }
            const victim = state.generals[chosenIdx]
            const candidates = (pendingCtx(pending).candidateIndices as number[]) ?? []
            if (!victim || !victim.alive || !candidates.includes(chosenIdx)) {
                return { error: '须选择一名非目标角色' }
            }
            if (victim.hand.length === 0 && !Object.values(victim.equip).some(Boolean)) {
                return { error: '该角色没有可弃置的牌' }
            }
            state.pendingResponseQueue.shift()
            state.pendingResponseQueue.unshift({
                type: ResponseType.TRICK_TARGET_CARD_PICK,
                targetGeneralIndex: state.generals.indexOf(targetGeneral),
                context: {
                    targetIndex: chosenIdx,
                    trickType: 'dismantle',
                    label: '奇制',
                    wangji_qizhi_userIndex: state.generals.indexOf(targetGeneral),
                },
            })
            addLog(state, `【${getGeneralName(targetGeneral)}】发动【奇制】，弃置【${getGeneralName(victim)}】一张牌`)
            return
        }

        // ── 独锋（凌操）：失去1点体力或废除一个装备栏
        case ResponseType.SKILL_DUFENG_CHOICE: {
            const action = data.action as string | undefined
            const slot = data.slot as EquipSlot | undefined
            state.pendingResponseQueue.shift()
            const dufengChoice = action === 'both' ? 'both'
                : action === 'abolish' ? 'abolish' : 'loseHp'
            resolveDufeng(state, targetGeneral, dufengChoice, slot)
            return
        }

        // ── 进趋（王基）：选择弃置哪些手牌
        case ResponseType.SKILL_JINQU_DISCARD: {
            const count = Math.max(0, (pendingCtx(pending).discardCount as number) ?? 0)
            const ids: string[] = data.cardIds
                ?? (data.cardId ? [data.cardId] : [])
            if (ids.length !== count) return { error: `须弃置 ${count} 张手牌` }
            if (new Set(ids).size !== ids.length) return { error: '选择的牌重复' }
            const indices: number[] = []
            for (const id of ids) {
                const i = targetGeneral.hand.findIndex((c: Card) => c.id === id)
                if (i === -1) return { error: '手牌中没有此牌' }
                indices.push(i)
            }
            const discarded = indices.sort((a, b) => b - a).map(i => targetGeneral.hand.splice(i, 1)[0])
            state.discard.push(...discarded)
            state.pendingResponseQueue.shift()
            addLog(state, `【${getGeneralName(targetGeneral)}】将手牌弃置至 ${pendingCtx(pending).wangji_jinqu_qizhiTarget ?? 0} 张（进趋）`)
            advanceTurnGuarded(state)
            return
        }

        // ── 点虎（黄权）：游戏开始时选择一名其他角色
        case ResponseType.SKILL_DIANHU_TARGET: {
            const chosenIdx = data.targetIndex as number | undefined
            if (chosenIdx === undefined) {
                addLog(state, `【${getGeneralName(targetGeneral)}】放弃发动【点虎】`)
                state.pendingResponseQueue.shift()
                continueFromPrepPhase(state)
                return
            }
            const chosen = state.generals[chosenIdx]
            if (!chosen || !chosen.alive || chosen === targetGeneral) return { error: '须选择一名其他存活角色' }
            if (chosen.faction === targetGeneral.faction) return { error: '须选择一名敌方角色' }
            targetGeneral.dianhuTargetIndex = chosenIdx
            state.pendingResponseQueue.shift()
            addLog(state, `【${getGeneralName(targetGeneral)}】发动【点虎】，令【${getGeneralName(chosen)}】获得“筹进”标记`)
            continueFromPrepPhase(state)
            return
        }

        // ── 潜袭（马岱）：弃一张牌，令一名距离1的角色不能用/打出同色手牌
        case ResponseType.SKILL_QIANXI_PICK: {
            if (data.cardId === 'decline' || data.action === 'decline') {
                addLog(state, `【${getGeneralName(targetGeneral)}】放弃发动【潜袭】`)
                state.pendingResponseQueue.shift()
                continueFromPrepPhase(state)
                return
            }
            const qianxiCardId = (data.cardIds ?? [])[0] ?? data.cardId
            if (!qianxiCardId) return { error: '请选择一张手牌展示' }
            const qianxiShown = targetGeneral.hand.find((c) => c.id === qianxiCardId)
            if (!qianxiShown) return { error: '须展示一张手牌' }
            const isRed = qianxiShown.suit === CardSuit.HEART || qianxiShown.suit === CardSuit.DIAMOND
            targetGeneral.qianxiCardId = qianxiShown.id
            targetGeneral.qianxiTurn = state.turnSerial
            const qianxiBlocked: string[] = []
            for (const g of state.generals) {
                if (!g.alive || g === targetGeneral) continue
                if (getAttackRange(targetGeneral, g, state.generals).distance > 1) continue
                g.qianxiColor = isRed ? 'red' : 'black'
                qianxiBlocked.push(getGeneralName(g))
            }
            state.pendingResponseQueue.shift()
            addLog(state, `【${getGeneralName(targetGeneral)}】发动【潜袭】，展示${cardFullName(qianxiShown)}，本回合使用此牌造成的伤害+1`)
            if (qianxiBlocked.length > 0) {
                addLog(state, `【潜袭】：【${qianxiBlocked.join('】【')}】本回合不能使用或打出${isRed ? '红' : '黑'}色手牌`)
            }
            continueFromPrepPhase(state)
            return
        }

        // ── 反间（界周瑜）：目标选择弃同花色手牌或失去1点体力
        case ResponseType.SKILL_FANJIAN_CHOICE: {
            const fjCtx = pendingCtx<Required<Pick<PendingContext, 'zhouyu_fanjian_suit'>>>(pending)
            const action = data.action as string | undefined
            state.pendingResponseQueue.shift()
            if (action === 'discard') {
                const suit = fjCtx.zhouyu_fanjian_suit
                const sameSuitCount = targetGeneral.hand.filter(c => c.suit === suit).length
                if (sameSuitCount < 2) return { error: '同花色手牌不足两张，须选择失去1点体力' }
                const kept: Card[] = []
                let discarded = 0
                for (const c of targetGeneral.hand) {
                    if (c.suit === suit) {
                        state.discard.push(c)
                        discarded++
                    } else {
                        kept.push(c)
                    }
                }
                targetGeneral.hand = kept
                addLog(state, `【${getGeneralName(targetGeneral)}】展示所有手牌，弃置 ${discarded} 张${suitSymbol(suit)}牌`)
                triggerLianying(state, targetGeneral)
            } else if (action === 'loseHp') {
                addLog(state, `【${getGeneralName(targetGeneral)}】选择失去1点体力（反间）`)
                loseHp(state, targetGeneral, 1)
            } else {
                return { error: '请选择：弃置同花色牌或失去1点体力' }
            }
            return
        }

        // ── 忠勇（周仓）：选择把杀/闪交给哪名角色
        case ResponseType.SKILL_ZHONGYONG_GIVE: {
            const zyCtx = pendingCtx(pending)
            const action = data.action as string | undefined
            // 界周仓：将此【杀】与目标使用过的【闪】一并交给一名其他角色
            if (zyCtx.zhoucang_zhongyong_allCards) {
                if (!action || action === 'decline') {
                    addLog(state, `【${getGeneralName(targetGeneral)}】放弃发动【忠勇】`)
                    state.pendingResponseQueue.shift()
                    return
                }
                const allIdx = data.targetIndex as number | undefined
                if (allIdx === undefined) return { error: '请选择一名其他角色' }
                const allRecipient = state.generals[allIdx]
                const selfIdx = state.generals.indexOf(targetGeneral)
                if (!allRecipient?.alive || allIdx === selfIdx) return { error: '请选择一名其他角色' }
                const giveIds = [zyCtx.attackCardId, ...((zyCtx.dodgeCardIds as string[] | undefined) ?? [])]
                    .filter((id): id is string => !!id)
                const given: Card[] = []
                for (const id of giveIds) {
                    const di = state.discard.findIndex(c => c.id === id)
                    if (di >= 0) given.push(state.discard.splice(di, 1)[0])
                }
                if (given.length === 0) { state.pendingResponseQueue.shift(); return }
                allRecipient.hand.push(...given)
                state.pendingResponseQueue.shift()
                addLog(state, `【${getGeneralName(targetGeneral)}】发动【忠勇】，将${given.map(c => cardFullName(c)).join('、')}交给【${getGeneralName(allRecipient)}】`)
                const isRed = (c: Card) => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND
                const isBlack = (c: Card) => c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB
                if (given.some(isRed)) pushZhongyongSlash(state, allIdx, selfIdx, given[0])
                if (given.some(isBlack)) {
                    const zyDrawn = drawForGeneral(state, allRecipient, 1)
                    allRecipient.hand.push(...zyDrawn)
                    addLog(state, `【${getGeneralName(allRecipient)}】因【忠勇】获得黑色牌，摸${zyDrawn.length}张牌`)
                }
                return
            }
            if (!action || action === 'decline') {
                addLog(state, `【${getGeneralName(targetGeneral)}】放弃发动【忠勇】`)
                state.pendingResponseQueue.shift()
                return
            }
            const recipientIdx = data.targetIndex as number | undefined
            if (recipientIdx === undefined) return { error: '请选择一名其他角色' }
            const recipient = state.generals[recipientIdx]
            const selfIdx = state.generals.indexOf(targetGeneral)
            if (!recipient?.alive || recipientIdx === selfIdx) return { error: '请选择一名其他角色' }
            const cardId = action === 'give_slash'
                ? zyCtx.attackCardId as string | undefined
                : (zyCtx.dodgeCardIds as string[] | undefined)?.[0]
            if (!cardId) return { error: '没有可交出的牌' }
            const discardIdx = state.discard.findIndex(c => c.id === cardId)
            if (discardIdx === -1) return { error: '此牌已不在弃牌堆' }
            const given = state.discard.splice(discardIdx, 1)[0]
            recipient.hand.push(given)
            state.pendingResponseQueue.shift()
            addLog(state, `【${getGeneralName(targetGeneral)}】发动【忠勇】，将${cardFullName(given)}交给【${getGeneralName(recipient)}】`)
            if (given.suit === CardSuit.HEART || given.suit === CardSuit.DIAMOND) {
                pushZhongyongSlash(state, recipientIdx, selfIdx, given)
            }
            return
        }

        // ── 忠勇：受牌者视为使用一张【杀】
        case ResponseType.SKILL_ZHONGYONG_SLASH: {
            const zyCtx = pendingCtx(pending)
            const action = data.action as string | undefined
            const selfIdx = state.generals.indexOf(targetGeneral)
            if (!action || action === 'decline') {
                addLog(state, `【${getGeneralName(targetGeneral)}】放弃出杀（忠勇）`)
                state.pendingResponseQueue.shift()
                return
            }
            const slashTargetIdx = data.targetIndex as number | undefined
            if (!data.cardId || slashTargetIdx === undefined) return { error: '请选择【杀】和目标' }
            const slashTarget = state.generals[slashTargetIdx]
            if (!slashTarget?.alive || slashTargetIdx === selfIdx) return { error: '请选择一名其他角色' }
            if (!getAttackRange(targetGeneral, slashTarget, state.generals).inRange) {
                return { error: '目标不在攻击范围内' }
            }
            const handIdx = targetGeneral.hand.findIndex(c => c.id === data.cardId)
            if (handIdx === -1) return { error: '手牌中没有此牌' }
            const slashCard = targetGeneral.hand[handIdx]
            if (!isCardUsableAsAttack(targetGeneral, slashCard)) return { error: '此牌不能当【杀】使用' }
            if (blockedByQianxi(targetGeneral, slashCard)) return { error: '【潜袭】：不能打出该颜色的手牌' }
            targetGeneral.hand.splice(handIdx, 1)
            state.discard.push(slashCard)
            state.pendingResponseQueue.shift()
            addLog(state, `【${getGeneralName(targetGeneral)}】通过【忠勇】视为对【${getGeneralName(slashTarget)}】使用【杀】`)
            state.pendingResponseQueue.unshift({
                type: ResponseType.DODGE,
                targetGeneralIndex: slashTargetIdx,
                context: {
                    attackerGeneralIndex: selfIdx,
                    requiredDodges: hasWushuangSkill(targetGeneral) ? 2 : 1,
                    dodgesReceived: 0,
                    attackCard: slashCard,
                },
            })
            return
        }

        default:
            return { error: '未知响应类型' }
    }
}

import { applyZhendanRespond, pushZhongyongSlash, calcKillDamage, blockedByQianxi, askGiveCards, jieyingOwnerAlive, markPlayedBasic, resolveFunan, resolveBorrowSwordSlashUse, applyXuanzhuResponse, applyYilieResponse, applyGuijieResponse, askJueTuTarget, maybeShengzhiAfterSkill, VIRTUAL_TRICK_NAMES, AOE_VIRTUAL_TRICKS, executeVirtualTrick, startXiaofanResponse } from './respond-tail'
export { zhenshanRequiredBasic, applyZhendanRespond, handleDodgeSucceededAfterRemoval, pushZhongyongSlash, calcKillDamage, blockedByQianxi, resolveQiangshiView, askGiveCards, flipGeneral, jieyingOwnerAlive, drawToHandSize, pushJieQingxiChoice, resumeXuanqiuUse, pileCount, useVirtualDuel, qiaobianPhaseLabel, autoMoveEquip, markPlayedBasic, applyJieming, gainRandomRedCardFromDeck, handleNegateRespond, negateWindowTimeout, resolveFunan, handleRespond, resolveBorrowSwordSlashUse, putDelayedTrickAs, resolveYonglueAttack, settleXuanzhu, applyXuanzhuResponse, pushFieldMoveDest, pushFieldMoveCardPick, sameCardColor, yilieNameFree, markYilieUsed, applyYilieResponse, applyGuijieResponse, recastYanghuCard, gainRandomTrickCard, resetSanchenPhase, handAndEquipOf, askJueTuTarget, triggerKudu, resolveXieshu, maybeShengzhiAfterSkill, VIRTUAL_TRICK_NAMES, AOE_VIRTUAL_TRICKS, executeVirtualTrick, xiaofanCategoryCount, xiaofanResponseCandidates, startXiaofanResponse } from './respond-tail'
export type { XiaofanResponseKind } from './respond-tail'

