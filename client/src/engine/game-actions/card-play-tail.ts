import { enterDiscardPile } from './card-loss-hooks'
/**
 * 出牌阶段的武将主动技分支（丹争 / 强识 / 反间 / 战决 / 溃围 … 直到文件末尾），由 `aiPlayOne` 的候选生成与出牌结算共同调用。
 */
import { GameState, GeneralInstance, Card, TurnPhase, GameMode, ResponseType, PendingResponse, BasicCardName, TrickCardName, TrickType, EquipSlot, CardSuit, Faction, IntentUseSkill, IntentRespond, CardCategory, EquipmentCardName, SkillType, SkillTrigger } from 'sgsoffline-shared'
import { addLog, getActiveGeneral, getAttackRange, isSlashLikeCard } from '../game-state'
import { drawCards, ensureDeck } from '../deck'
import { cardDisplayName, cardFullName, isSlashCard, suitSymbol, valueName } from '../card-utils'
import { isSkillOrdinaryTrickCard } from '../cards'
import '../card-name-length'
import { getGeneralById, getGeneralName, skillMatches } from '../generals'
import '../position-score'
import { rememberCards } from '../ai-memory'
import '../public-events'
import { randomInt } from '../rng'
import { runCardUsedHooks, runSlashSettledHooks } from './card-used-hooks'
import { slashConversionFor } from './legal-gates'
import { consumeSkillUse, skillUseBlocked } from '../skill-limit'
import { noteDeckDraws } from '../combat-stats'
import '../general-metrics'
import { registerSkillHandler, registerSkillResponse, resolveTargets } from '../skill-registry'
import { generalHasSkill, skillBlockedReason } from '../skill-state'
import { pendingCtx, PendingContext } from '../pending-context'
import '../legal-actions'
import { pindianStart } from './pindian'
import type { MoukuiJingMark } from '../transient-marks'
import type { DamageOpts } from '../damage-opts'
import { pushNegateCheck, type DeferredTrickEffect } from '../negate'
import { applySlashPreHooks } from '../rule-hooks'
import { beginExtraActionPhase, enterDiscardPhaseOrSkip } from '../turn-manager'
import { discardCardsOf, cardCategoryLabel, cardKeepValue, checkTuntian, clearEquipSlot, currentPhaseKey, currentRound, equipCardsOf, expansionCardUseBlocked, generalAttackRange, findCardAnywhere, findCardInHandOrEquip, hasCardInArea, hasCardInHandOrEquip, hasSkill, hasWeimu, indexOfGeneral, isHongyanHeart, isUniqueHandMax, isWithinDistanceOne, lowValueCard, markGoude, recoverHp, renjieMarksOf, sameClan, seatOrderFrom, slashQuota, spendRenjie, triggerXiaoji, pushReplacedEquip, virtualCardRegistry, zhanshenEffect, clearZhenyuOnHandBasic, limuNoLimit, slashIgnoresQuota, wenkanNoLimit, wineUsableThisTurn, xianzhenExtraTarget, xianzhenIgnoresArmor, xianzhenNoLimit } from './base'
import { askChooseTarget, askSkill, chainGeneral, dealDamage, drawForGeneral, expireXushaoJiePassive, loseHp, maybePingjian, maybeShangshi, removeCardFromHandOrEquip, resolvePangtongNiepan, tongxieMarkActive, triggerNishou } from './damage'
import { askJizhiOnTrickUse, jizhiDrawOnce } from './damage'
import './damage'
import './dying'
import { noteExpansionCardUsed } from './expansion-cards'
import './duel-response'
import { maybeTriggerLeiji } from './judge'
import './dodge-response'
import { registerAutoExecute } from './auto-execute'
import { drawAfterLoss } from './shangshi-timing'
import { handleUseCardImpl, initCardUse } from './card-use'
import { maybeCangzhuoNullify, maybeKuangbiUse, maybeMingjieExtraTarget, maybeQinlangSpHaochong, maybeSunjianShanJuelie, maybeZhujunShanFendi, maybeZhujunCuipo } from './wangyun-zu-skills'
import { maybeChendengZhouxuanOnCard, maybeWenpinShouyu } from './huanjie-skills'
import { bulianshiAnxuCandidates } from './bulianshi-skills'
import { maybeLiujinQixinUse, maybeZhongyuZhidui } from './liujinliupei-skills'
import { applyPindiChain, maybeCaoyingLingrenUse, noteYanyuSlashLost } from './caoying-skills'
import { applyQiangwuOnSlash, maybeMachaoSpZhuiji, maybeShichouResolved, maybeXujingEjian, maybeZhangliaoXingWeifeng, sweepXujingEjianLoss, noteShichouSlash } from './zhanghe-xing-skills'
import { maybeXujingShangyuPass, noteXujingSpCaixiaCardUsed } from './xujing-sp-skills'
import { takeCardFromArea } from './skill-primitives'
import './skill-packs-load'
import '../turn-phase-flow'
import { maybeCongfeng, maybeDinganNameUsed } from './xunyu-zu-luxun-skills'
// 侧效应导入：SP蒋干的「对辩」把拦截钩子挂到 dealDamage 上
// 侧效应导入：卞玥的「庇族」主动技与「无胁」回合结束询问
// 侧效应导入：SP刘备「乘变」的响应处理与延时拼点扣置监听
import './delayed-pindian-start'
import { guanyuSpSlashFree, maybeGuanyuSpWushengResolved } from './guanyu-sp-skills'
import { maybeFuzhenResolved } from './wenyang-sp-skills'
import { huanshiWineBlocked, maybeJiezhuResolved, noteHuanshiSlash } from './zhuji-skills'
import { noteCardTargets } from './target-registry'
import { applyChenqunShiFaenExtra, maybeChenqunShiFaen, maybeLiwanLiandui } from './sunquan-zhi-skills'
import './responses'
// 选项类技能的第二阶段处理器在 ./options；依赖由这个模块注入，保持 index → options 单向
import './options'
import './responses/card-advantage'
import './responses/control'
import { askPickCard, hasAnyCardInAreas } from './responses/shared'
import './shefu'
import { xiaceExtraTimes } from './chengong-sp-skills'
import { maybeMiehaiSlashResolved } from './huatuo-sp-skills'
import { maybeCaorenBangbeiTargetAsk } from './caoren-skills'
import { isChangzuiWinePersist, maybeYanfurenBaocheng } from './yanfuren-skills'
import { triggerQizhiJie } from './wangji-jie-skills'
import './responses/slash'
import './responses/support'
import './respond-simple'
import { executeDeferredTrickEffect } from './respond-confirm'
// 爬塔模式专属锦囊的响应处理器：注册表是模块级副作用，import 即生效
import { resolveTrickArrows } from './respond-batch'
import {
    GOUDE_SLASH, askJiang, fuqiBlocksResponse, isZhichiImmune,
    maybeCongjian, triggerChongzhen, triggerFenji, triggerJianying,
    triggerLiangyin,
} from './skill-core'
import { maybeWuqianExpire } from './lvbu-shen-skills'
import { gainRandomCardFrom, gainCardByIdFrom, distanceTooFarText, dispatchCardUse, slashConvertSkill, handleBasicCard } from './card-play'
import { kongchengBlocksTarget } from '../target-predicates'
import { handleTrickCard } from './card-play-tricks'
import { maybeZhenqiaoRepeat } from './liubei-shan-skills'



// ─────────────────────────────────────────────────────────────
// 技能处理
// ─────────────────────────────────────────────────────────────

/**
 * 镇胆①（闪赵云）：将一张非基本手牌当任意基本牌使用。
 *
 * 已迁移到技能注册表：switch 里的 case 与注册表指向同一个函数，
 * 两条路径共用一份实现，行为不可能漂移。
 */
export function runZhendanSkill(
    state: GameState,
    general: GeneralInstance,
    cardIds: string[],
    targets: GeneralInstance[],
): { error: string } | void {
    // 镇胆的两条记录都是「本轮」语义：轮 = roundSerial，不能用行动单元大回合 roundNumber
    const zdRoundNow = state.roundSerial ?? 0
    const zdBlocked = skillBlockedReason(general, 'zhaoyun_shan_zhendan', { roundNumber: zdRoundNow })
    if (zdBlocked) return { error: zdBlocked }
    if (cardIds.length !== 1) return { error: '请选择一张非基本手牌' }
    const zdHandCard = general.hand.find(c => c.id === cardIds[0])
    if (!zdHandCard) return { error: '只能使用手牌' }
    if (zdHandCard.category === CardCategory.BASIC) return { error: '须使用一张非基本牌' }
    const zdUsedNames = general.basicUsedRound === zdRoundNow ? (general.basicUsedThisRound ?? []) : []
    const zdAllOptions = [
        { action: 'attack', label: '杀', name: BasicCardName.ATTACK },
        { action: 'peach', label: '桃', name: BasicCardName.PEACH },
        { action: 'wine', label: '酒', name: BasicCardName.WINE },
    ]
    const zdOptions = zdAllOptions
        .filter(o => !zdUsedNames.includes(o.name))
        .map(({ action, label }) => ({ action, label }))
    if (zdOptions.length === 0) return { error: '本轮使用过的基本牌不能再用' }
    general.zhendanCardId = zdHandCard.id
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId: 'zhaoyun_shan_zhendan_declare', skillName: '镇胆',
            description: `将${cardFullName(zdHandCard)}当一张基本牌使用`,
            options: zdOptions,
            targetIndices: targets.map(t => state.generals.indexOf(t)),
        },
    })
}


/**
 * 强易（斗地主地主技）：获得一名其他角色的一张手牌，然后交给其一张牌。
 *
 * 文本为“整局游戏每个角色限一次”，即**对每名其他角色各一次**，不是整局只发一次：
 * 按目标座位记 `qiangyiUsedSeats`，同一目标重复发动报错，换目标仍可发动。
 * 已迁移到技能注册表：switch 里的 case 与注册表指向同一个函数，
 * 两条路径共用一份实现，行为不可能漂移。
 */
export function runQiangyiSkill(
    state: GameState,
    general: GeneralInstance,
    name: string,
    targets: GeneralInstance[],
): { error: string } | void {
    if (!hasSkill(general, 'doudizhu_qiangyi')) return { error: '你没有此技能' }
    if (state.mode !== GameMode.DOUDIZHU) return { error: '【强易】仅在斗地主模式可用' }
    const qyTarget = targets.find(t => t !== general)
    if (!qyTarget) return { error: '请选择一名其他角色' }
    if (!qyTarget.alive) return { error: '目标无效' }
    if (qyTarget.hand.length === 0) return { error: '该角色没有手牌' }
    const qySeat = state.generals.indexOf(qyTarget)
    if ((general.qiangyiUsedSeats ?? []).includes(qySeat)) return { error: '对这名角色已使用过【强易】' }
    general.qiangyiUsedSeats = [...(general.qiangyiUsedSeats ?? []), qySeat]
    const qyTaken = qyTarget.hand.splice(randomInt(qyTarget.hand.length), 1)[0]
    general.hand.push(qyTaken)
    addLog(state, `【${name}】发动【强易】，获得【${getGeneralName(qyTarget)}】的${cardFullName(qyTaken)}`)
    // 目标在“获得”这一刻就已失去手牌：先排入屯田等失去牌触发，再排“交给其一张牌”的后续步骤。
    // 否则「交给」先入队头、屯田被动作收尾的差集检测塞到队尾，会变成先交回牌才问屯田。
    checkTuntian(state, qyTarget)
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_GIVE_CARDS,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            toIndex: qySeat,
            count: 1,
            skillName: '强易',
            mandatory: true,
        },
    })
}


/**
 * 反间（界周瑜）：展示一张手牌交给目标，令其本回合非锁定技失效，再令其弃同花色牌或失去1点体力。
 *
 * 已迁移到技能注册表：switch 里的 case 与注册表指向同一个函数。
 */
export function runFanJianSkill(
    state: GameState,
    general: GeneralInstance,
    name: string,
    cardIds: string[],
    targets: GeneralInstance[],
): { error: string } | void {
    if (!generalHasSkill(general, 'zhouyu_jie_fanjian')) return { error: '你没有此技能' }
    if (general.skillsUsedThisTurn.includes('zhouyu_jie_fanjian')) return { error: '本回合已使用过此技能' }
    if (cardIds.length !== 1) return { error: '请选择1张手牌展示并交给目标' }
    if (targets.length !== 1) return { error: '请选择1名敌方角色' }
    const target = targets[0]
    if (target === general) return { error: '不能选自己' }
    if (target.faction === general.faction) return { error: '只能选择敌方角色' }
    const fanjianIdx = general.hand.findIndex(c => c.id === cardIds[0])
    if (fanjianIdx === -1) return { error: '手牌中找不到该牌' }
    general.skillsUsedThisTurn.push('zhouyu_jie_fanjian')
    const givenCard = general.hand.splice(fanjianIdx, 1)[0]
    target.hand.push(givenCard)
    target.yijueNoSkillTurn = state.turnSerial
    addLog(state, `【${name}】对【${getGeneralName(target)}】发动【反间】，展示并交给其${cardFullName(givenCard)}，其本回合非锁定技失效`)
    rememberCards(state, state.generals.indexOf(target), [givenCard], '反间')
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_FANJIAN_CHOICE,
        targetGeneralIndex: state.generals.indexOf(target),
        context: {
            skillId: 'zhouyu_fanjian',
            zhouyu_fanjian_userIndex: state.generals.indexOf(general),
            zhouyu_fanjian_suit: givenCard.suit,
        },
    })
}


/**
 * 战绝（刘谌）：将所有手牌当【决斗】使用，然后受伤双方各摸一张；
 * 本阶段以此法摸过三张牌后失效。
 *
 * 已迁移到技能注册表：switch 里的 case 与注册表指向同一个函数。
 */
export function runZhanJueSkill(
    state: GameState,
    general: GeneralInstance,
    name: string,
    targets: GeneralInstance[],
): { error: string } | void {
    const blocked = skillBlockedReason(general, 'liuchen_zhanjue', {
        turnSerial: state.turnSerial,
        roundNumber: state.roundSerial ?? 0,
        state,
    })
    if (blocked) return { error: blocked }
    if (general.hand.length === 0) return { error: '没有手牌可以当作【决斗】' }
    if (targets.length !== 1) return { error: '请选择1名其他角色' }
    const zjTarget = targets[0]
    if (zjTarget === general) return { error: '不能指定自己' }
    if (!zjTarget.alive) return { error: '目标无效' }
    if (kongchengBlocksTarget(zjTarget)) {
        return { error: '【空城】目标没有手牌，不能成为【决斗】目标' }
    }
    const zjCost = [...general.hand]
    general.hand = []
    discardCardsOf(state, general, zjCost)
    addLog(state, `【${name}】发动【战绝】，将 ${zjCost.length} 张手牌当【决斗】对【${getGeneralName(zjTarget)}】使用`)
    const zjUserIdx = state.generals.indexOf(general)
    const zjTargetIdx = state.generals.indexOf(zjTarget)
    const zjEffect: DeferredTrickEffect = {
        type: 'duel',
        userIndex: zjUserIdx,
        targetIndex: zjTargetIdx,
        triggerJizhi: false,
        extra: { zhanjueUserIndex: zjUserIdx },
    }
    const zjDeferred = pushNegateCheck(
        state, TrickCardName.DUEL, zjUserIdx, zjTargetIdx, getGeneralName(zjTarget), zjEffect
    )
    if (!zjDeferred) executeDeferredTrickEffect(state, zjEffect)
}


/**
 * 黩武（诸葛恪）：弃置目标体力值张牌，对其造成1点伤害；因此进入濒死则失去1点体力且本阶段失效。
 *
 * 已迁移到技能注册表：switch 里的 case 与注册表指向同一个函数。
 */
export function runDuwuSkill(
    state: GameState,
    general: GeneralInstance,
    name: string,
    cardIds: string[],
    targets: GeneralInstance[],
): { error: string } | void {
    const blocked = skillBlockedReason(general, 'zhugeke_duwu', {
        turnSerial: state.turnSerial,
        roundNumber: state.roundSerial ?? 0,
        state,
    })
    if (blocked) return { error: blocked }
    if (targets.length !== 1) return { error: '请选择1名其他角色' }
    const target = targets[0]
    if (target === general) return { error: '不能指定自己' }
    if (!getAttackRange(general, target, state.generals).inRange) return { error: '目标不在攻击范围内' }
    const x = target.hp
    if (x <= 0) return { error: '目标体力值不足' }
    if (cardIds.length !== x) return { error: `须弃置 ${x} 张牌` }
    for (const cid of cardIds) {
        if (!findCardInHandOrEquip(general, cid)) return { error: '找不到选择的牌' }
    }
    for (const cid of cardIds) removeCardFromHandOrEquip(state, general, cid)
    addLog(state, `【${name}】发动【黩武】弃 ${x} 张牌，对【${getGeneralName(target)}】造成1点伤害`)
    // 黩武自身失去1点体力的代价照常支付
    dealDamage(state, general, target, 1)
    if (target.hp <= 0) {
        general.duwuLockedThisPhase = true
        loseHp(state, general, 1)
        addLog(state, `【${name}】【黩武】导致濒死，失去1点体力且本阶段【黩武】失效`)
    }
}


/**
 * 黩武（界诸葛恪）：选择攻击范围内一名其他角色，弃置 X 张牌（X为该角色体力值），对其造成1点伤害。
 * 若其因受到此伤害进入濒死状态，则当此濒死结算结束后，若其存活，你失去1点体力，此技能于此回合内无效。
 */
export function runDuwuJieSkill(
    state: GameState,
    general: GeneralInstance,
    name: string,
    cardIds: string[],
    targets: GeneralInstance[],
): { error: string } | void {
    const blocked = skillBlockedReason(general, 'zhugeke_jie_duwu', {
        turnSerial: state.turnSerial,
        roundNumber: state.roundSerial ?? 0,
        state,
    })
    if (blocked) return { error: blocked }
    if (targets.length !== 1) return { error: '请选择1名其他角色' }
    const target = targets[0]
    if (target === general) return { error: '不能指定自己' }
    if (!getAttackRange(general, target, state.generals).inRange) return { error: '目标不在攻击范围内' }
    const x = target.hp
    if (x <= 0) return { error: '目标体力值不足' }
    if (cardIds.length !== x) return { error: `须弃置 ${x} 张牌` }
    for (const cid of cardIds) {
        if (!findCardInHandOrEquip(general, cid)) return { error: '找不到选择的牌' }
    }
    for (const cid of cardIds) removeCardFromHandOrEquip(state, general, cid)
    addLog(state, `【${name}】发动【黩武】选择【${getGeneralName(target)}】并弃置 ${x} 张牌，对其造成1点伤害`)
    dealDamage(state, general, target, 1, undefined, { duwuJieOwnerIndex: indexOfGeneral(state, general) })
}


/** 主动技 case 的公共入参：switch 之前已就绪的局部量与工具闭包 */
export interface SkillUseCaseArgs {
    state: GameState
    general: GeneralInstance
    data: IntentUseSkill
    name: string
    targets: GeneralInstance[]
    cardIds: string[]
    checkOncePerTurn: (skillId: string) => { error: string } | void
    markUsed: (skillId: string) => void
    checkLimited: (skillId: string) => { error: string } | void
    markLimited: (skillId: string) => void
    removeCardsFromHand: (ids: string[]) => { error: string } | Card[]
}


/** zhaoyun_shen_longhun 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
export function useCaseZhaoyunShenLonghun(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    if (!hasSkill(general, 'zhaoyun_shen_longhun')) return { error: '你没有此技能' }
    if (cardIds.length < 1 || cardIds.length > 2) return { error: '请选择一至两张同花色的牌' }
    const lhCards: Card[] = []
    for (const id of cardIds) {
        const c = findCardInHandOrEquip(general, id)
        if (!c) return { error: '找不到该牌' }
        lhCards.push(c)
    }
    const lhSuit = lhCards[0].suit
    if (lhCards.some(c => c.suit !== lhSuit)) return { error: '须选择同花色的牌' }
    if (lhSuit === CardSuit.CLUB) return { error: '【闪】只能在响应时使用' }
    if (lhSuit === CardSuit.SPADE) return { error: '【无懈可击】只能在响应时使用' }
    const lhDouble = lhCards.length === 2
    if (lhSuit === CardSuit.HEART) {
        if (general.hp >= general.maxHp) return { error: '你已满血' }
        for (const c of lhCards) {
            const lhRemoved = removeCardFromHandOrEquip(state, general, c.id)
            if ('error' in lhRemoved) return lhRemoved
        }
        const lhHeal = lhDouble ? 2 : 1
        recoverHp(state, general, lhHeal)
        addLog(state, `【${name}】发动【龙魂】，将${lhCards.length}张♥牌当【桃】使用，回复${lhHeal}点体力`)
        return
    }
    if (targets.length === 0) return { error: '请选择【杀】的目标' }
    for (const c of lhCards) {
        const lhRemoved = removeCardFromHandOrEquip(state, general, c.id)
        if ('error' in lhRemoved) return lhRemoved
    }
    const lhSlash: Card = {
        id: `longhun_${state.log.length}_${general.hand.length}`,
        suit: CardSuit.DIAMOND,
        value: lhCards[0].value ?? 1,
        category: CardCategory.BASIC,
        name: BasicCardName.FIRE_SLASH,
        nature: 'fire',
        virtual: true,
    }
    if (lhDouble) {
        general.longhunBonus = true
        general.longhunSlashCardId = lhSlash.id
    } else {
        general.longhunBonus = false
        general.longhunSlashCardId = undefined
    }
    addLog(state, `【${name}】发动【龙魂】，将${lhCards.length}张♦牌当火【杀】使用${lhDouble ? '（伤害+1）' : ''}`)
    return handleBasicCard(state, general, lhSlash, -1, targets)
}


/** guanyinping_huxiao 的主动技结算：对体力值不小于你的角色造成1点火焰伤害，然后本回合用牌无距离限制 */
export function useCaseGuanyinpingHuxiao(a: SkillUseCaseArgs): { error: string } | void {
    const { state, general, name, targets, checkOncePerTurn, markUsed } = a
    if (!hasSkill(general, 'guanyinping_huxiao')) return { error: '你没有此技能' }
    const hxErr = checkOncePerTurn('guanyinping_huxiao'); if (hxErr) return hxErr
    const hxTarget = targets[0]
    if (!hxTarget?.alive || hxTarget === general) return { error: '请选择一名其他角色' }
    if (hxTarget.hp < general.hp) return { error: '目标须为体力值不小于你的角色' }
    markUsed('guanyinping_huxiao')
    general.huxiaoNoRangeTurn = state.turnSerial
    addLog(state, `【${name}】发动【虎啸】，对【${getGeneralName(hxTarget)}】造成1点火焰伤害，本回合使用牌无距离限制`)
    dealDamage(state, general, hxTarget, 1, undefined, { nature: 'fire' })
    return
}


/** guanyinping_wuji 的主动技结算：修改【雪恨】直到本阶段结束 */
export function useCaseGuanyinpingWuji(a: SkillUseCaseArgs): { error: string } | void {
    const { state, general, name } = a
    if (!hasSkill(general, 'guanyinping_wuji')) return { error: '你没有此技能' }
    if (general.usedLimitedSkills.includes('guanyinping_wuji')) return { error: '此限定技已使用' }
    general.usedLimitedSkills.push('guanyinping_wuji')
    general.xuehenPhaseKey = currentPhaseKey(state)
    general.xuehenModifyGain = general.xuehenModifyGain ?? 0
    addLog(state, `【${name}】发动【武继】，修改【雪恨】直到本阶段结束：使用以此法转化的【杀】结算结束后摸一张牌`)
    return
}


/** jiangwan_jing_jincui 的主动技结算：与另一名角色交换位置，失去X点体力 */
export function useCaseJiangwanJincui(a: SkillUseCaseArgs): { error: string } | void {
    const { state, general, targets, name } = a
    if (!hasSkill(general, 'jiangwan_jing_jincui')) return { error: '你没有此技能' }
    if (general.usedLimitedSkills.includes('jiangwan_jing_jincui')) return { error: '此限定技已使用' }
    const jcTarget = targets[0]
    if (!jcTarget?.alive || jcTarget === general) return { error: '请选择一名其他角色' }
    const jcIndex = Math.max(0, general.hp - (general.jiangwan_jing_shengxi_count ?? 0))
    general.usedLimitedSkills.push('jiangwan_jing_jincui')
    addLog(state, `【${name}】发动【尽瘁】，与【${getGeneralName(jcTarget)}】交换位置并失去${jcIndex}点体力`)
    swapSeats(state, general, jcTarget)
    if (jcIndex > 0) loseHp(state, general, jcIndex)
    return
}


/** chenqun_pindi 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
export function useCaseChenqunPindi(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    if (!hasSkill(general, 'chenqun_pindi')) return { error: '你没有此技能' }
    const pdCard = cardIds.length > 0 ? findCardInHandOrEquip(general, cardIds[0]) : undefined
    if (!pdCard) return { error: '请选择一张牌弃置' }
    const pdCategory = pdCard.category
    // 每名角色每阶段限一次：阶段内已选过的角色不能再选（含自己）
    const pdPhase = currentPhaseKey(state)
    const pdPickedKeys = general.pindiTargetPhaseKeys ?? []
    const pdCandidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && !pdPickedKeys.includes(`${pdPhase}:${i}`))
        .map(({ i }) => i)
    if (pdCandidates.length === 0) return { error: '本阶段已对每名角色发动过【品第】' }
    if ((general.pindiCategories ?? []).includes(pdCategory)) return { error: '本回合已弃置过该类别的牌' }
    const pdTargetIdx = targets.length > 0 ? state.generals.indexOf(targets[0]) : pdCandidates[0]
    if (pdTargetIdx < 0 || !pdCandidates.includes(pdTargetIdx)) return { error: '该角色本阶段已被【品第】选过' }
    const pdTarget = state.generals[pdTargetIdx]
    if (!pdTarget?.alive) return { error: '目标已阵亡' }
    const pdCount = (general.pindiCount ?? 0) + 1
    general.pindiCount = pdCount
    general.pindiTargets = [...(general.pindiTargets ?? []), pdTargetIdx]
    general.pindiTargetPhaseKeys = [...pdPickedKeys, `${pdPhase}:${pdTargetIdx}`]
    general.pindiCategories = [...(general.pindiCategories ?? []), pdCategory]
    removeCardFromHandOrEquip(state, general, pdCard.id)
    // 若其已受伤：未横置则横置你，已横置则重置你
    applyPindiChain(state, general, pdTarget)
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId: 'chenqun_pindi_effect', skillName: '品第',
            description: `令【${getGeneralName(pdTarget)}】摸${pdCount}张牌或弃置${pdCount}张牌`,
            options: [
                { action: 'draw', label: `其摸${pdCount}张牌` },
                { action: 'discard', label: `其弃置${pdCount}张牌` },
            ],
            chenqun_pindi_targetIndex: pdTargetIdx,
            chenqun_pindi_times: pdCount,
        },
    })
    addLog(state, `【${name}】发动【品第】，弃置${cardFullName(pdCard)}`)
    return
}


/** xunyu_quhu 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
export function useCaseXunyuQuhu(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    if (!hasSkill(general, 'xunyu_quhu')) return { error: '你没有此技能' }
    const qhErr = checkOncePerTurn('xunyu_quhu'); if (qhErr) return qhErr
    const qhOpp = targets[0]
    if (!qhOpp) return { error: '请选择一名角色' }
    if (qhOpp.hp <= general.hp) return { error: '只能与体力值大于你的角色拼点' }
    if (general.hand.length === 0 || qhOpp.hand.length === 0) return { error: '拼点双方都需要有手牌' }
    markUsed('xunyu_quhu')
    pindianStart(state, general, qhOpp, 'xunyu_quhu_skill', '驱虎')
    return
}


/** taishici_tianyi 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
export function useCaseTaishiciTianyi(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    if (!hasSkill(general, 'taishici_tianyi')) return { error: '你没有此技能' }
    const tyErr = checkOncePerTurn('taishici_tianyi'); if (tyErr) return tyErr
    const tyOpp = targets[0]
    if (!tyOpp) return { error: '请选择一名角色' }
    if (general.hand.length === 0 || tyOpp.hand.length === 0) return { error: '拼点双方都需要有手牌' }
    markUsed('taishici_tianyi')
    pindianStart(state, general, tyOpp, 'taishici_tianyi', '天义')
    return
}


/** gaoshun_xianzhen 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
export function useCaseGaoshunXianzhen(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    if (!hasSkill(general, 'gaoshun_xianzhen')) return { error: '你没有此技能' }
    const xzErr = checkOncePerTurn('gaoshun_xianzhen'); if (xzErr) return xzErr
    const xzOpp = targets[0]
    if (!xzOpp) return { error: '请选择一名角色' }
    if (general.hand.length === 0 || xzOpp.hand.length === 0) return { error: '拼点双方都需要有手牌' }
    markUsed('gaoshun_xianzhen')
    pindianStart(state, general, xzOpp, 'gaoshun_xianzhen', '陷阵')
    return
}


/** zhurong_changbiao 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
export function useCaseZhurongChangbiao(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    if (!hasSkill(general, 'zhurong_changbiao')) return { error: '你没有此技能' }
    const cbErr = checkOncePerTurn('zhurong_changbiao'); if (cbErr) return cbErr
    const cbTarget = targets[0]
    if (!cbTarget) return { error: '请选择一名角色' }
    const cbCards = cardIds.length > 0
        ? cardIds.map(id => general.hand.find(c => c.id === id)).filter((c): c is Card => !!c)
        : []
    if (cbCards.length === 0) return { error: '请选择用于转化的手牌' }
    markUsed('zhurong_changbiao')
    for (const c of cbCards) {
        const ci = general.hand.indexOf(c)
        if (ci >= 0) general.hand.splice(ci, 1)
    }
    addLog(state, `【${name}】发动【长标】，将${cbCards.length}张手牌当【杀】使用`)
    const cbResult = useVirtualSlash(state, general, state.generals.indexOf(cbTarget), { noRange: true })
    if (cbResult && 'error' in cbResult) {
        general.hand.push(...cbCards)
        general.skillsUsedThisTurn = general.skillsUsedThisTurn.filter(s => s !== 'zhurong_changbiao')
        return cbResult
    }
    return
}


/** ganning_shen_poxi 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
export function useCaseGanningShenPoxi(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    if (!hasSkill(general, 'ganning_shen_poxi')) return { error: '你没有此技能' }
    const pxErr = checkOncePerTurn('ganning_shen_poxi'); if (pxErr) return pxErr
    const pxTarget = targets[0]
    if (!pxTarget || pxTarget === general) return { error: '请选择一名其他角色' }
    if (pxTarget.hand.length === 0) return { error: '目标没有手牌' }
    if (general.hand.length === 0) return { error: '你没有手牌' }
    markUsed('ganning_shen_poxi')
    addLog(state, `【${name}】发动【魄袭】，观看【${getGeneralName(pxTarget)}】的手牌：${pxTarget.hand.map(c => cardFullName(c)).join('、')}`)
    // 「你可以弃置你与其手牌中共计四张不同花色的牌」：弃哪几张（或都不弃）由发动者决定
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId: 'ganning_shen_poxi_pick', skillName: '魄袭',
            description: '弃置你与其手牌中至多四张不同花色的牌（不选则不弃）',
            count: 4, mode: 'discard',
            candidateCardIds: [...pxTarget.hand, ...general.hand].map(c => c.id),
            ganning_shen_poxi_targetIndex: state.generals.indexOf(pxTarget),
            watchHandCards: pxTarget.hand.map(c => ({ ...c })),
            watchHandOwnerIndex: state.generals.indexOf(pxTarget),
        },
    })
    return
}


/** 魄袭：按玩家选中的牌弃置（须不同花色），再按其中自己的牌数结算 */
export function resolveGanningShenPoxiPick(
    state: GameState,
    general: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    const ctx = pendingCtx(pending)
    const ids = [...new Set((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : []))]
    const target = state.generals[ctx.ganning_shen_poxi_targetIndex as number]
    if (!target?.alive) {
        state.pendingResponseQueue.shift()
        return
    }
    if (ids.length > 4) return { error: '最多弃置四张牌' }
    const picks: { card: Card; owner: GeneralInstance }[] = []
    const suits: CardSuit[] = []
    for (const id of ids) {
        const owner = general.hand.some(c => c.id === id) ? general
            : target.hand.some(c => c.id === id) ? target : undefined
        if (!owner) return { error: '所选牌不在双方手牌中' }
        const card = owner.hand.find(c => c.id === id)!
        if (suits.includes(card.suit)) return { error: '须选择不同花色的牌' }
        suits.push(card.suit)
        picks.push({ card, owner })
    }
    state.pendingResponseQueue.shift()
    let pxMine = 0
    for (const { card, owner } of picks) {
        const ci = owner.hand.indexOf(card)
        if (ci < 0) continue
        owner.hand.splice(ci, 1)
        enterDiscardPile(state, card)
        if (owner === general) pxMine += 1
    }
    addLog(state, `【${getGeneralName(general)}】【魄袭】弃置${picks.length}张不同花色的牌，其中你自己的${pxMine}张`)
    if (pxMine === 0) {
        general.maxHp = Math.max(0, general.maxHp - 1)
        if (general.hp > general.maxHp) general.hp = general.maxHp
        addLog(state, `【${getGeneralName(general)}】因【魄袭】减1点体力上限（${general.hp}/${general.maxHp}）`)
    } else if (pxMine === 1) {
        general.handLimitDelta = (general.handLimitDelta ?? 0) - 1
        addLog(state, `【${getGeneralName(general)}】因【魄袭】本回合手牌上限-1，结束出牌阶段`)
        enterDiscardPhaseOrSkip(state, general)
        return
    } else if (pxMine === 3) {
        if (general.hp < general.maxHp) {
            recoverHp(state, general, 1)
            addLog(state, `【${getGeneralName(general)}】因【魄袭】回复1点体力（${general.hp}/${general.maxHp}）`)
        }
    } else if (pxMine === 4) {
        const pxDrawn = drawForGeneral(state, general, 4)
        general.hand.push(...pxDrawn)
        addLog(state, `【${getGeneralName(general)}】因【魄袭】摸${pxDrawn.length}张牌`)
    }
    return
}


/** lvmeng_jie_gongxin 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
export function useCaseLvmengJieGongxin(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    if (!hasSkill(general, 'lvmeng_jie_gongxin')) return { error: '你没有此技能' }
    const gxErr = checkOncePerTurn('lvmeng_jie_gongxin'); if (gxErr) return gxErr
    const gxTarget = targets[0]
    if (!gxTarget || gxTarget === general) return { error: '请选择一名其他角色' }
    if (gxTarget.hand.length === 0) return { error: '目标没有手牌' }
    markUsed('lvmeng_jie_gongxin')
    addLog(state, `【${name}】发动【攻心】，观看【${getGeneralName(gxTarget)}】的手牌：${gxTarget.hand.map(c => cardFullName(c)).join('、')}`)
    const gxHeart = gxTarget.hand.find(c => c.suit === CardSuit.HEART)
    if (!gxHeart) {
        addLog(state, `【${name}】【攻心】其没有♥牌，无效果`)
        return
    }
    // 文本是「展示其中一张♥牌并选择一项：1.弃置此牌；2.置于牌堆顶」，
    // 两个分支都由发动者选，不能直接替玩家弃置。
    addLog(state, `【${name}】【攻心】展示${cardFullName(gxHeart)}`)
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId: 'lvmeng_jie_gongxin_choice', skillName: '攻心',
            description: `选择${cardFullName(gxHeart)}的处理方式`,
            options: [
                { action: 'discard', label: '弃置此牌' },
                { action: 'top', label: '将此牌置于牌堆顶' },
            ],
            lvmeng_jie_gongxin_cardId: gxHeart.id,
            lvmeng_jie_gongxin_targetIndex: state.generals.indexOf(gxTarget),
            watchHandCards: gxTarget.hand.map(c => ({ ...c })),
            watchHandOwnerIndex: state.generals.indexOf(gxTarget),
        },
    })
    return
}


/** caoxing_liushi 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
export function useCaseCaoxingLiushi(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    if (!hasSkill(general, 'caoxing_liushi')) return { error: '你没有此技能' }
    const lsTarget = targets[0]
    if (!lsTarget) return { error: '请选择【杀】的目标' }
    if (lsTarget === general) return { error: '不能对自己使用【杀】' }
    // 红颜（小乔）：♠视为♥。花色转换必须先于流矢的选牌与校验
    const isHeartForLiushi = (c: Card): boolean => isHongyanHeart(general, c)
    const lsCard = cardIds.length > 0
        ? general.hand.find(c => c.id === cardIds[0])
        : undefined
    if (!lsCard || !isHeartForLiushi(lsCard)) return { error: '请选择一张♥手牌（红颜：♠视为♥）' }
    const lsIdx = general.hand.indexOf(lsCard)
    if (lsIdx >= 0) general.hand.splice(lsIdx, 1)
    state.deck.unshift(lsCard)
    addLog(state, `【${name}】发动【流矢】，将${cardFullName(lsCard)}置于牌堆顶`)
    const lsResult = useVirtualSlash(state, general, state.generals.indexOf(lsTarget),
        { noRange: true, label: '（流矢）', liushi: true })
    if (lsResult && 'error' in lsResult) {
        // 使用失败：牌已置顶，按规则不再退回
        return lsResult
    }
    // 流矢①：目标角色的手牌上限-1（不因伤害而改判时机，由斩腕恢复）
    lsTarget.handLimitPenalty = (lsTarget.handLimitPenalty ?? 0) + 1
    lsTarget.liushiPenalty = (lsTarget.liushiPenalty ?? 0) + 1
    addLog(state, `【${getGeneralName(lsTarget)}】因【流矢】手牌上限-1（累计-${lsTarget.liushiPenalty}）`)
    return
}


/** zhangzhao_zhijian 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
export function useCaseZhangzhaoZhijian(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    if (!hasSkill(general, 'zhangzhao_zhijian')) return { error: '你没有此技能' }
    const zjTarget = targets[0]
    if (!zjTarget || zjTarget === general) return { error: '请选择一名其他角色' }
    const zjCard = cardIds.length > 0
        ? general.hand.find(c => c.id === cardIds[0])
        : undefined
    if (!zjCard || zjCard.category !== CardCategory.EQUIPMENT) return { error: '请选择一张装备牌' }
    const zjSlot = zjCard.equipSlot!
    const zjOld = zjTarget.equip[zjSlot]
    if (zjOld) {
        clearEquipSlot(state, zjTarget, zjSlot)
        pushReplacedEquip(state, zjOld)
        triggerXiaoji(state, zjTarget)
        triggerNishou(state, zjTarget, zjOld)
    }
    general.hand.splice(general.hand.indexOf(zjCard), 1)
    zjTarget.equip[zjSlot] = zjCard
    addLog(state, `【${name}】发动【直谏】，将${cardFullName(zjCard)}置入【${getGeneralName(zjTarget)}】的装备区`)
    const zjDrawn = drawForGeneral(state, general, 1)
    general.hand.push(...zjDrawn)
    return
}


/** lusu_dimeng 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
export function useCaseLusuDimeng(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    if (!hasSkill(general, 'lusu_dimeng')) return { error: '你没有此技能' }
    const dmErr = checkOncePerTurn('lusu_dimeng'); if (dmErr) return dmErr
    if (targets.length < 2) return { error: '请选择两名其他角色' }
    const [dmA, dmB] = targets
    const dmX = Math.abs(dmA.hand.length - dmB.hand.length)
    if (general.hand.length < dmX) return { error: `需要弃置 ${dmX} 张牌` }
    const dmCostIds = [...new Set(cardIds)].filter(id => general.hand.some(c => c.id === id))
    if (dmCostIds.length < dmX) return { error: `请选择弃置${dmX}张手牌` }
    markUsed('lusu_dimeng')
    for (const id of dmCostIds.slice(0, dmX)) {
        removeCardFromHandOrEquip(state, general, id)
    }
    const dmHandA = dmA.hand.splice(0)
    const dmHandB = dmB.hand.splice(0)
    dmA.hand.push(...dmHandB)
    dmB.hand.push(...dmHandA)
    // 交换手牌同样是“被另一名角色获得而失去手牌”
    triggerFenji(state, dmA, dmB)
    triggerFenji(state, dmB, dmA)
    addLog(state, `【${name}】发动【缔盟】，弃置${dmX}张牌，令【${getGeneralName(dmA)}】与【${getGeneralName(dmB)}】交换手牌`)
    return
}


/** lusu_jie_dimeng 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
export function useCaseLusuJieDimeng(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    if (!hasSkill(general, 'lusu_jie_dimeng')) return { error: '你没有此技能' }
    const dmjErr = checkOncePerTurn('lusu_jie_dimeng'); if (dmjErr) return dmjErr
    if (targets.length < 2) return { error: '请选择两名其他角色' }
    const [dmjA, dmjB] = targets
    if (dmjA === general || dmjB === general) return { error: '请选择两名其他角色' }
    const dmjX = Math.abs(dmjA.hand.length - dmjB.hand.length)
    if (general.hand.length < dmjX) return { error: `需要弃置 ${dmjX} 张牌` }
    markUsed('lusu_jie_dimeng')
    const dmjHandA = dmjA.hand.splice(0)
    const dmjHandB = dmjB.hand.splice(0)
    dmjA.hand.push(...dmjHandB)
    dmjB.hand.push(...dmjHandA)
    // 交换手牌同样是“被另一名角色获得而失去手牌”
    triggerFenji(state, dmjA, dmjB)
    triggerFenji(state, dmjB, dmjA)
    general.dimengDebt = (general.dimengDebt ?? 0) + dmjX
    addLog(state, `【${name}】发动【缔盟】，令【${getGeneralName(dmjA)}】与【${getGeneralName(dmjB)}】交换手牌，此阶段结束时弃置${dmjX}张牌`)
    return
}


/** feiyi_yanru 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
export function useCaseFeiyiYanru(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    if (!hasSkill(general, 'feiyi_yanru')) return { error: '你没有此技能' }
    if (general.hand.length === 0) return { error: '手牌数为0时不能发动【晏如】' }
    const yanruOdd = general.hand.length % 2 === 1
    const yanruKey = yanruOdd ? 'feiyi_yanru_odd' : 'feiyi_yanru_even'
    if (general.skillsUsedThisTurn.includes(yanruKey)) return { error: '本阶段已发动过这一形态的【晏如】' }
    markUsed(yanruKey)
    if (yanruOdd) {
        const drawn = drawForGeneral(state, general, 3)
        general.hand.push(...drawn)
        addLog(state, `【${name}】发动【晏如】，摸了${drawn.length}张牌`)
    }
    const total = general.hand.length
    const minDiscard = Math.ceil(total / 2)
    if (minDiscard === 0) {
        if (!yanruOdd) {
            const drawn = drawForGeneral(state, general, 3)
            general.hand.push(...drawn)
            addLog(state, `【${name}】【晏如】摸了${drawn.length}张牌`)
        }
        return
    }
    askPickCard(state, general, 'feiyi_yanru_discard', '晏如',
        `弃置至少${minDiscard}张手牌（当前${total}张）`,
        { count: total, mode: 'discard', extra: { feiyi_yanru_min: minDiscard, feiyi_yanru_drawAfter: !yanruOdd } })
    return
}


/** liyan_duliang 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
export function useCaseLiyanDuliang(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    if (!hasSkill(general, 'liyan_duliang')) return { error: '你没有此技能' }
    const dlErr = checkOncePerTurn('liyan_duliang'); if (dlErr) return dlErr
    const dlTarget = targets.find(t => t !== general)
    if (!dlTarget) return { error: '请选择一名其他角色' }
    if (!hasCardInHandOrEquip(dlTarget)) return { error: '该角色没有可获得的牌' }
    markUsed('liyan_duliang')
    const dlGained = (cardIds[0]
        ? gainCardByIdFrom(state, general, dlTarget, cardIds[0])
        : undefined) ?? gainRandomCardFrom(state, general, dlTarget)
    addLog(state, `【${name}】发动【督粮】，获得【${getGeneralName(dlTarget)}】的${dlGained ? cardFullName(dlGained) : '一张牌'}`)
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId: 'liyan_duliang_choice', skillName: '督粮',
            description: '选择一项',
            options: [
                { action: 'peek', label: '观看牌堆顶三张牌，其中的至多三张基本牌令其获得' },
                { action: 'draw', label: '令其下个回合摸牌阶段多摸两张牌' },
            ],
            liyan_duliang_targetIndex: state.generals.indexOf(dlTarget),
        },
    })
    return
}


/** xuhuang_xing_zhiyan 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
export function useCaseXuhuangXingZhiyan(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    if (!hasSkill(general, 'xuhuang_xing_zhiyan')) return { error: '你没有此技能' }
    const zyGiveTarget = targets.find(t => t !== general)
    if (zyGiveTarget) {
        if (general.skillsUsedThisTurn.includes('xuhuang_xing_zhiyan_give')) {
            return { error: '本阶段已发动过“交给手牌”' }
        }
        if (general.hand.length <= general.hp) return { error: '手牌数须大于体力值' }
        markUsed('xuhuang_xing_zhiyan_give')
        const zyMoveCount = general.hand.length - general.hp
        // 交给哪些牌由发动者选择：cardIds 优先，不足的部分按最低价值补齐
        const zyMoved = (cardIds ?? [])
            .map(id => general.hand.find(c => c.id === id))
            .filter((c): c is Card => !!c)
        for (const c of [...general.hand].sort((a, b) => cardKeepValue(a) - cardKeepValue(b))) {
            if (zyMoved.length >= zyMoveCount) break
            if (!zyMoved.includes(c)) zyMoved.push(c)
        }
        zyMoved.length = Math.min(zyMoved.length, zyMoveCount)
        for (const c of zyMoved) {
            const gi = general.hand.indexOf(c)
            if (gi < 0) continue
            general.hand.splice(gi, 1)
            zyGiveTarget.hand.push(c)
        }
        addLog(state, `【${name}】发动【治严】，将${zyMoved.length}张手牌交给【${getGeneralName(zyGiveTarget)}】`)
        return
    }
    if (general.skillsUsedThisTurn.includes('xuhuang_xing_zhiyan_fill')) {
        return { error: '本阶段已发动过“补至体力上限”' }
    }
    if (general.hand.length >= general.maxHp) return { error: '手牌数已不少于体力上限' }
    markUsed('xuhuang_xing_zhiyan_fill')
    const zyNeed = general.maxHp - general.hand.length
    const zyDrawn = drawForGeneral(state, general, zyNeed)
    general.hand.push(...zyDrawn)
    addLog(state, `【${name}】发动【治严】，摸了${zyDrawn.length}张牌至体力上限`)
    return
}


/** pangtong_sp_guolun 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
export function useCasePangtongSpGuolun(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    if (!hasSkill(general, 'pangtong_sp_guolun')) return { error: '你没有此技能' }
    const glErr = checkOncePerTurn('pangtong_sp_guolun'); if (glErr) return glErr
    const glTarget = targets.find(t => t !== general)
    if (!glTarget) return { error: '请选择一名其他角色' }
    if (glTarget.hand.length === 0) return { error: '该角色没有手牌' }
    if (general.hand.length === 0) return { error: '你没有可交换的牌' }
    markUsed('pangtong_sp_guolun')
    const glShown = glTarget.hand[randomInt(glTarget.hand.length)]
    addLog(state, `【${name}】【过论】展示【${getGeneralName(glTarget)}】的${cardFullName(glShown)}`)
    // 交换可选，用哪张牌也由发动者决定：此处只压询问，不直接交换
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId: 'pangtong_sp_guolun_swap', skillName: '过论',
            description: `展示【${getGeneralName(glTarget)}】的${cardFullName(glShown)}，是否用你的一张牌与其交换？交换前点数小的一方摸一张牌`,
            pangtong_sp_guolun_swap_glTargetIndex: state.generals.indexOf(glTarget),
            pangtong_sp_guolun_swap_glShownId: glShown.id,
        },
    })
    return
}


/** 荐言（界徐庶）：选择一种牌的类别或颜色，亮出牌堆中一张符合要求的牌并令一名男性角色获得 */
export function useCaseXushuJianyan(a: SkillUseCaseArgs): { error: string } | void {
    const { state, general, checkOncePerTurn, markUsed } = a
    if (!hasSkill(general, 'xushu_jianyan')) return { error: '你没有此技能' }
    // 荐言：类别（基本/锦囊/装备）与颜色（红/黑）各限一次
    const jyAll = ['basic', 'trick', 'equipment', 'red', 'black']
    const jyUsed = general.jianyanUsed ?? []
    const jyAvail = jyAll.filter(x => !jyUsed.includes(x))
    if (jyAvail.length === 0) return { error: '本阶段【荐言】的类别与颜色均已使用' }
    const jyLabels: Record<string, string> = {
        basic: '基本牌', trick: '锦囊牌', equipment: '装备牌', red: '红色', black: '黑色',
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId: 'xushu_jianyan_kind', skillName: '荐言',
            description: '选择一种类别或颜色，然后亮出牌堆中一张符合要求的牌',
            options: jyAvail.map(x => ({ action: x, label: jyLabels[x] })),
        },
    })
    return
}


/** xushu_jianyan_kind 的确认结算：亮出符合要求的牌，然后选择获得者 */
export function confirmXushuJianyanKind(
    state: GameState,
    targetGeneral: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    const action = data.action as string | undefined
    state.pendingResponseQueue.shift()
    if (!action || action === 'decline') return
    const jyIsRed = (c: Card) => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND
    const jyMatch = (c: Card): boolean => {
        if (action === 'red' || action === 'black') return jyIsRed(c) === (action === 'red')
        if (action === 'basic') return c.category === CardCategory.BASIC
        if (action === 'trick') return c.category === CardCategory.TRICK
        if (action === 'equipment') return c.category === CardCategory.EQUIPMENT
        return false
    }
    const jyIndex = state.deck.findIndex(jyMatch)
    if (jyIndex < 0) {
        addLog(state, `【${getGeneralName(targetGeneral)}】【荐言】牌堆中没有符合要求的牌`)
        return
    }
    const jyCard = state.deck[jyIndex]
    targetGeneral.jianyanUsed = [...(targetGeneral.jianyanUsed ?? []), action]
    addLog(state, `【${getGeneralName(targetGeneral)}】【荐言】亮出${cardFullName(jyCard)}`)
    const jyCandidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive)
        .map(({ i }) => i)
    if (jyCandidates.length === 0) return
    askChooseTarget(state, targetGeneral, 'xushu_jianyan_target', '荐言',
        `令一名角色获得${cardFullName(jyCard)}`, jyCandidates,
        { xushu_jianyan_cardId: jyCard.id, mandatory: true })
    return
}


/** xushu_jianyan_target 的目标结算：亮出的牌交给选定的男性角色 */
export function respondXushuJianyanTarget(
    state: GameState,
    general: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const jyCardId = ctx.xushu_jianyan_cardId as string | undefined
    const jyIndex = jyCardId ? state.deck.findIndex(c => c.id === jyCardId) : -1
    if (jyIndex < 0) return
    const jyCandidates = (ctx.candidateIndices as number[]) ?? []
    const jyPicked = data.targetIndex as number | undefined
    const jyReceiver = jyPicked !== undefined && jyCandidates.includes(jyPicked)
        ? state.generals[jyPicked]
        : state.generals[jyCandidates[0]]
    if (!jyReceiver?.alive) return
    const jyCard = state.deck.splice(jyIndex, 1)[0]
    jyReceiver.hand.push(jyCard)
    addLog(state, `【${getGeneralName(general)}】【荐言】将${cardFullName(jyCard)}交给【${getGeneralName(jyReceiver)}】`)
    return
}


/** jianyong_qiaoshuo 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
export function useCaseJianyongQiaoshuo(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    const qsBlocked = skillBlockedReason(general, 'jianyong_qiaoshuo', {
        turnSerial: state.turnSerial, roundNumber: state.roundSerial ?? 0, state,
    })
    if (qsBlocked) return { error: qsBlocked }
    const qsErr = checkOncePerTurn('jianyong_qiaoshuo'); if (qsErr) return qsErr
    const qsTarget = targets.find(t => t !== general)
    if (!qsTarget) return { error: '请选择一名其他角色' }
    if (general.hand.length === 0 || qsTarget.hand.length === 0) return { error: '双方都需要有手牌' }
    markUsed('jianyong_qiaoshuo')
    if (!pindianStart(state, general, qsTarget, 'jianyong_qiaoshuo', '巧说')) {
        return { error: '拼点条件不足' }
    }
    return
}


/** bulianshi_anxu 的主动技结算：选两名角色（自己仅可取装备区），逐一人工选牌，再展示一张交给手牌较少者 */
export function useCaseBulianshiAnxu(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, name, targets, checkOncePerTurn, markUsed,
    } = a
    if (!hasSkill(general, 'bulianshi_anxu')) return { error: '你没有此技能' }
    const axErr = checkOncePerTurn('bulianshi_anxu'); if (axErr) return axErr
    const axTargets = targets.slice(0, 2).filter((t, i, arr) => t && arr.indexOf(t) === i)
    if (axTargets.length !== 2) return { error: '请选择两名角色' }
    if (axTargets.some((t) => bulianshiAnxuCandidates(general, t).length === 0)) {
        return { error: '所选角色没有可获得的牌' }
    }
    markUsed('bulianshi_anxu')
    const idxs = axTargets.map((t) => state.generals.indexOf(t))
    const firstPool = bulianshiAnxuCandidates(general, axTargets[0])
    addLog(state, `【${name}】发动【安恤】，选择【${axTargets.map(t => getGeneralName(t)).join('、')}】`)
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId: 'bulianshi_anxu_pick', skillName: '安恤',
            description: `选择获得【${getGeneralName(axTargets[0])}】的一张牌`,
            count: 1, exactCount: true, mandatory: true,
            candidateCardIds: firstPool.map(c => c.id),
            bulianshi_anxu_pick_targets: idxs,
            bulianshi_anxu_pick_stage: 0,
            bulianshi_anxu_pick_gained: [],
        },
    })
    return
}

/** zhoufang_duanfa 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
export function useCaseZhoufangDuanfa(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    if (!hasSkill(general, 'zhoufang_duanfa')) return { error: '你没有此技能' }
    const dfLeft = Math.max(0, general.maxHp - (general.duanfaCount ?? 0))
    if (dfLeft <= 0) return { error: '本阶段已弃置足够数量的黑色牌' }
    let dfCards = cardIds.length > 0
        ? cardIds.map(id => general.hand.find(c => c.id === id)).filter((c): c is Card => !!c)
        : [...general.hand].filter(c => c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB)
            .sort((a, b) => cardKeepValue(a) - cardKeepValue(b)).slice(0, 1)
    dfCards = dfCards.filter(c => c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB).slice(0, dfLeft)
    if (dfCards.length === 0) return { error: '请选择至少一张黑色牌' }
    general.duanfaCount = (general.duanfaCount ?? 0) + dfCards.length
    for (const c of dfCards) {
        const di = general.hand.indexOf(c)
        if (di >= 0) general.hand.splice(di, 1)
        enterDiscardPile(state, c)
    }
    const dfLog = `【${name}】发动【断发】，弃置${dfCards.length}张黑色牌，摸{n}张牌`
    if (drawAfterLoss(state, general, dfCards.length, { mode: 'general', log: dfLog })) return
    const dfDrawn = drawForGeneral(state, general, dfCards.length)
    general.hand.push(...dfDrawn)
    addLog(state, `【${name}】发动【断发】，弃置${dfCards.length}张黑色牌，摸${dfDrawn.length}张牌`)
    return
}


/** dongzhuo_jiuse 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
export function useCaseDongzhuoJiuse(a: SkillUseCaseArgs): { error: string } | void {
    const { state, general, cardIds, name } = a
    if (!hasSkill(general, 'dongzhuo_jiuse')) return { error: '你没有此技能' }
    const chosenId = cardIds[0]
    const idx = chosenId ? general.hand.findIndex(c => c.id === chosenId) : -1
    let jcCard: Card | undefined
    if (idx >= 0) {
        jcCard = general.hand[idx]
    } else {
        // 女性角色装备区里的一张牌：离场后当【酒】打出，不占手牌下标
        jcCard = takeFemaleEquipForJiuse(state, general, chosenId, name)
    }
    if (!jcCard) {
        return { error: '请选择一张手牌，或女性角色装备区里的一张牌当【酒】使用' }
    }
    addLog(state, `【${name}】将${cardFullName(jcCard)}当【酒】使用`)
    return handleBasicCard(state, general,
        { ...jcCard, name: BasicCardName.WINE, category: CardCategory.BASIC, nature: undefined },
        idx, [general])
}

/**
 * 酒色（界董卓）：从女性角色装备区取一张牌当【酒】。
 *
 * 口径（2026-12-14 定）：取走时照常触发【枭姬】（「失去装备区里的一张牌」），
 * 但**不**触发【泥首】—— 这张牌是直接当【酒】用掉的，没有「装备区里的牌进入弃牌堆」
 * 这一步，所以走 `takeCardFromArea(..., discardIt=false)`。
 * 返回的牌已离开装备区、尚未进弃牌堆 —— 由当【酒】的结算把它推进去。
 */
function takeFemaleEquipForJiuse(state: GameState, user: GeneralInstance, cardId: string | undefined, name: string): Card | undefined {
    for (const owner of state.generals) {
        if (!owner.alive || getGeneralById(owner.generalId)?.gender !== 'female') continue
        const equipCards = Object.values(EquipSlot)
            .map(slot => owner.equip[slot])
            .filter((c): c is Card => !!c)
        const card = cardId
            ? equipCards.find(c => c.id === cardId)
            : [...equipCards].sort((x, y) => x.value - y.value)[0]
        if (!card) continue
        const taken = takeCardFromArea(state, owner, card.id, false)
        if (!taken) continue
        addLog(state, `【${name}】取走【${getGeneralName(owner)}】装备区的${cardFullName(taken)}当【酒】使用`)
        return taken
    }
    return undefined
}


/** wolong_huoji 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
export function useCaseWolongHuoji(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    if (!hasSkill(general, 'wolong_huoji') && !hasSkill(general, 'wolong_jie_huoji')) return { error: '你没有此技能' }
    const hjBase = data.skillId === 'wolong_huoji'
    if (hjBase && (general.skillUseCountsThisTurn?.['wolong_huoji'] ?? 0) >= 2) {
        return { error: '【火计】一回合限2次' }
    }
    const hjCard = cardIds.length > 0
        ? general.hand.find(c => c.id === cardIds[0])
        : undefined
    if (!hjCard || (hjCard.suit !== CardSuit.HEART && hjCard.suit !== CardSuit.DIAMOND)) {
        return { error: '需要一张红色手牌' }
    }
    if (targets.length !== 1) return { error: '【火攻】需要指定一名目标' }
    const hjIdx = general.hand.indexOf(hjCard)
    const hjConverted: Card = {
        ...hjCard, name: TrickCardName.FIRE_ATTACK, category: CardCategory.TRICK,
        trickType: TrickType.INSTANT,
    }
    const hjCounts = hjBase
        ? (general.skillUseCountsThisTurn ?? (general.skillUseCountsThisTurn = {}))
        : undefined
    if (hjCounts) hjCounts.wolong_huoji = (hjCounts.wolong_huoji ?? 0) + 1
    const hjResult = handleTrickCard(state, general, hjConverted, hjIdx, targets, undefined)
    if (hjCounts && hjResult && typeof hjResult === 'object' && 'error' in hjResult) {
        hjCounts.wolong_huoji = Math.max(0, (hjCounts.wolong_huoji ?? 1) - 1)
    }
    return hjResult
}


/** huban_huiyun 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
export function useCaseHubanHuiyun(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    if (!hasSkill(general, 'huban_huiyun')) return { error: '你没有此技能' }
    if (cardIds.length !== 1) return { error: '请选择一张牌' }
    if (targets.length !== 1) return { error: '【火攻】需要指定一名目标' }
    const hyTarget = targets[0]
    // 火攻可以打自己；这张牌先离手，打自己时手牌按付完这张之后算
    if (!hyTarget.alive) return { error: '【火攻】的目标须为存活角色' }
    const hyHandIdx = general.hand.findIndex(c => c.id === cardIds[0])
    let hyCard: Card | undefined
    let hyEquipSlot: EquipSlot | undefined
    if (hyHandIdx >= 0) {
        hyCard = general.hand[hyHandIdx]
    } else {
        for (const slot of Object.values(EquipSlot)) {
            if (general.equip[slot]?.id === cardIds[0]) {
                hyCard = general.equip[slot]!
                hyEquipSlot = slot
                break
            }
        }
    }
    if (!hyCard) return { error: '【晖云】须使用一张手牌或装备区的牌' }
    const hyFromHand = hyHandIdx >= 0
    const hyHandAfter = hyTarget === general ? general.hand.length - (hyFromHand ? 1 : 0) : hyTarget.hand.length
    if (hyHandAfter <= 0) return { error: '【火攻】的目标须有手牌' }
    const hyIdx = hyFromHand ? hyHandIdx : -1
    general.huiyunTurn = state.turnSerial
    general.huban_huiyun_targetIndex = state.generals.indexOf(hyTarget)
    general.huiyunPending = true
    general.huban_huiyun_shownCardId = undefined
    const hyConverted: Card = {
        ...hyCard, name: TrickCardName.FIRE_ATTACK, category: CardCategory.TRICK,
        trickType: TrickType.INSTANT,
    }
    if (hyEquipSlot !== undefined) {
        // 装备区牌当【火攻】：先从装备区卸下（不先进弃牌堆，由火攻结算统一置入）
        clearEquipSlot(state, general, hyEquipSlot)
    }
    addLog(state, `【${name}】【晖云】将${cardFullName(hyCard)}当【火攻】使用`)
    const hyRes = handleTrickCard(state, general, hyConverted, hyIdx, [hyTarget], undefined)
    if (hyRes && 'error' in hyRes) {
        if (hyEquipSlot !== undefined) general.equip[hyEquipSlot] = hyCard
        return hyRes
    }
    if (hyEquipSlot !== undefined) triggerXiaoji(state, general)
    return hyRes
}


/** xushao_pingjian 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
export function useCaseXushaoPingjian(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    if (!hasSkill(general, 'xushao_pingjian')) return { error: '你没有此技能' }
    const pjErr = checkOncePerTurn('xushao_pingjian')
    if (pjErr) return pjErr
    markUsed('xushao_pingjian')
    maybePingjian(state, general, 'action')
    return
}


/** simayi_shen_zhiheng 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
export function useCaseSimayiShenZhiheng(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    if (!hasSkill(general, 'simayi_shen_zhiheng')) return { error: '你没有此技能' }
    const jlErr = checkOncePerTurn('simayi_shen_zhiheng')
    if (jlErr) return jlErr
    if (renjieMarksOf(general) <= 0) return { error: '没有“忍”标记' }
    if (cardIds.length === 0) return { error: '请选择要弃置的牌' }
    let jlCount = 0
    const jlDiscarded: Card[] = []
    for (const cid of cardIds) {
        const jlCard = findCardInHandOrEquip(general, cid)
        if (jlCard) jlDiscarded.push(jlCard)
        const jlRemoved = removeCardFromHandOrEquip(state, general, cid)
        if ('error' in jlRemoved) return jlRemoved
        jlCount++
    }
    if (!spendRenjie(state, general)) return { error: '没有“忍”标记' }
    const jlExtra = general.hand.length === 0 ? 1 : 0
    const jlLog = `【${name}】【极略·制衡】弃置${jlDiscarded.map(c => cardFullName(c)).join('、')}，摸 {n} 张牌${jlExtra > 0 ? '（弃光了手牌，额外摸1张）' : ''}`
    if (drawAfterLoss(state, general, jlCount + jlExtra, { mode: 'raw', log: jlLog })) {
        markUsed('simayi_shen_zhiheng')
        return
    }
    const jlDrawn = drawCards(state, jlCount + jlExtra)
    general.hand.push(...jlDrawn)
    markUsed('simayi_shen_zhiheng')
    addLog(state, `【${name}】【极略·制衡】弃置${jlDiscarded.map(c => cardFullName(c)).join('、')}，摸 ${jlDrawn.length} 张牌${jlExtra > 0 ? '（弃光了手牌，额外摸1张）' : ''}`)
    return
}


/** pangtong_jie_lianhuan 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
export function useCasePangtongLianhuan(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    if (!hasSkill(general, 'pangtong_jie_lianhuan') && !hasSkill(general, 'pangtong_lianhuan')) return { error: '你没有此技能' }
    const lhBase = data.skillId === 'pangtong_lianhuan'
    if (lhBase && (general.skillUseCountsThisTurn?.['pangtong_lianhuan'] ?? 0) >= 2) {
        return { error: '【连环】一回合限2次' }
    }
    const lhCard = cardIds.length > 0
        ? general.hand.find(c => c.id === cardIds[0])
        : undefined
    if (!lhCard) return { error: '请选择一张手牌' }
    const lhCounts = lhBase
        ? (general.skillUseCountsThisTurn ?? (general.skillUseCountsThisTurn = {}))
        : undefined
    const lhBump = () => { if (lhCounts) lhCounts.pangtong_lianhuan = (lhCounts.pangtong_lianhuan ?? 0) + 1 }
    const lhRollback = () => { if (lhCounts) lhCounts.pangtong_lianhuan = Math.max(0, (lhCounts.pangtong_lianhuan ?? 1) - 1) }
    if (data.extra?.recast || (lhBase && targets.length === 0)) {
        lhBump()
        const lhRecastIdx = general.hand.indexOf(lhCard)
        general.hand.splice(lhRecastIdx, 1)
        enterDiscardPile(state, lhCard)
        const lhLog = `【${name}】发动【连环】，重铸${cardFullName(lhCard)}，摸{n}张牌`
        if (drawAfterLoss(state, general, 1, { mode: 'raw', log: lhLog })) return
        const lhRecastDrawn = drawCards(state, 1)
        general.hand.push(...lhRecastDrawn)
        addLog(state, `【${name}】发动【连环】，重铸${cardFullName(lhCard)}，摸${lhRecastDrawn.length}张牌`)
        return
    }
    const lhIdx = general.hand.indexOf(lhCard)
    const lhConverted: Card = {
        ...lhCard, name: TrickCardName.IRON_CHAIN, category: CardCategory.TRICK,
        trickType: TrickType.INSTANT,
    }
    lhBump()
    const lhResult = handleTrickCard(state, general, lhConverted, lhIdx, targets, undefined)
    if (lhCounts && lhResult && typeof lhResult === 'object' && 'error' in lhResult) lhRollback()
    return lhResult
}


/** pangtong_jie_niepan 的主动技结算：出牌阶段主动发动限定技 */
export function useCasePangtongNiepan(a: SkillUseCaseArgs): { error: string } | void {
    const { state, general, checkLimited } = a
    if (!hasSkill(general, 'pangtong_jie_niepan')) return { error: '你没有此技能' }
    const npErr = checkLimited('pangtong_jie_niepan')
    if (npErr) return npErr
    if (state.turnPhase !== TurnPhase.ACTION
        || state.activeGeneralIndex !== state.generals.indexOf(general)) {
        return { error: '【涅槃】只能在你的出牌阶段发动' }
    }
    resolvePangtongNiepan(state, general)
    return
}


/** yanliang_shuangxiong 的主动技结算（自 handleUseSkillImpl 的 switch 提取） */
export function useCaseYanliangShuangxiong(a: SkillUseCaseArgs): { error: string } | void {
    const {
        state, general, data, name, targets, cardIds,
        checkOncePerTurn, markUsed, checkLimited, markLimited, removeCardsFromHand,
    } = a
    if (!hasSkill(general, 'yanliang_shuangxiong')) return { error: '你没有此技能' }
    if (!general.shuangxiongColor) return { error: '本回合尚未发动【双雄】' }
    const sxCard = cardIds.length > 0
        ? general.hand.find(c => c.id === cardIds[0])
        : undefined
    if (!sxCard) return { error: '请选择一张手牌' }
    const sxRed = sxCard.suit === CardSuit.HEART || sxCard.suit === CardSuit.DIAMOND
    if ((general.shuangxiongColor === 'red') !== sxRed) return { error: '此牌颜色与【双雄】弃置的牌相同' }
    if (targets.length !== 1) return { error: '【决斗】需要指定一名目标' }
    const sxIdx = general.hand.indexOf(sxCard)
    const sxConverted: Card = {
        ...sxCard, name: TrickCardName.DUEL, category: CardCategory.TRICK,
        trickType: TrickType.INSTANT,
    }
    return handleTrickCard(state, general, sxConverted, sxIdx, targets, undefined)
}


/** 谋溃（伏完）：摸一 / 弃一（发动后此【杀】被【闪】抵消则其弃你一张） */
export function moukuiOptions(target: GeneralInstance): { action: string; label: string }[] {
    const options = [{ action: 'moukui_draw', label: '摸一张牌（此【杀】被抵消时其弃你一张牌）' }]
    const hasCard = target.hand.length > 0 || Object.values(target.equip).some((e) => e != null)
    if (hasCard) {
        options.push({ action: 'moukui_discard', label: `弃置【${getGeneralName(target)}】的一张牌（此【杀】被抵消时其弃你一张牌）` })
    }
    options.push({ action: 'decline', label: '不发动' })
    return options
}


export function moukuiDescription(target: GeneralInstance): string {
    return `对【${getGeneralName(target)}】：摸一张牌 或 弃其一张牌；若如此做，此【杀】被其【闪】抵消时其弃你一张牌`
}


/** 谋溃（界伏完）：摸一 / 弃其一 / 背水 */
export function moukuiJingOptions(target: GeneralInstance): { action: string; label: string }[] {
    const options = [{ action: 'moukui_jing_draw', label: '摸一张牌（此牌未造成伤害则你弃一张牌）' }]
    const hasCard = target.hand.length > 0 || Object.values(target.equip).some((e) => e != null)
    if (hasCard) {
        options.push({ action: 'moukui_jing_discard', label: `弃置【${getGeneralName(target)}】的一张牌（此牌未造成伤害则其摸一张牌）` })
        options.push({ action: 'moukui_jing_both', label: '背水：执行两项，若此牌未造成伤害你失去1点体力' })
    }
    options.push({ action: 'decline', label: '不发动' })
    return options
}


export function moukuiJingDescription(target: GeneralInstance): string {
    return `对【${getGeneralName(target)}】：摸一张牌 或 弃其一张牌；背水则两项都执行，若此牌未造成伤害你失去1点体力`
}


/**
 * 谋溃（界伏完）：使用任意牌指定一名其他角色为目标后逐目标询问。
 * 同一张牌重复走 handleTrickCard（和衷额外结算、舍宴恢复）时按目标去重，
 * 已有标记或已在队列中的询问都不再重复压入。
 */
export function triggerMoukuiJingOnUse(
    state: GameState,
    general: GeneralInstance,
    card: Card,
    recipientIndices: number[],
): void {
    if (!hasSkill(general, 'fuwan_jie_moukui')) return
    const selfIdx = state.generals.indexOf(general)
    const marks = (card.__moukuiJing as MoukuiJingMark[] | undefined) ?? []
    const queued = state.pendingResponseQueue
        .map(p => pendingCtx(p))
        .filter(ctx => ctx?.skillId === 'fuwan_jie_moukui'
            && (ctx.fuwan_moukui_jingCard as Card | undefined)?.id === card.id)
    const fresh = [...new Set(recipientIndices)]
        .filter(idx => idx !== selfIdx && state.generals[idx]?.alive
            && !marks.some(m => m.targetIdx === idx)
            && !queued.some(ctx => ctx.fuwan_moukui_jingTargetIndex === idx))
    for (let i = fresh.length - 1; i >= 0; i--) {
        const target = state.generals[fresh[i]]
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: selfIdx,
            context: {
                skillId: 'fuwan_jie_moukui',
                skillName: '谋溃',
                description: moukuiJingDescription(target),
                options: moukuiJingOptions(target),
                fuwan_moukui_jingTargetIndex: fresh[i],
                fuwan_moukui_jingCard: card,
            },
        })
    }
}


/** 谋溃（界伏完）使用牌的目标：群体锦囊在引擎内展开，其余取使用者选定的目标 */
export function moukuiJingUseTargets(
    state: GameState,
    general: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
    aoeExclude: number[],
): number[] {
    const selfIdx = state.generals.indexOf(general)
    const isAoe = card.name === TrickCardName.BARBARIANS || card.name === TrickCardName.ARROWS
        || card.name === TrickCardName.PEACH_GARDEN || card.name === TrickCardName.HARVEST
    if (isAoe) {
        return state.generals
            .map((g, idx) => ({ g, idx }))
            .filter(({ g, idx }) => g.alive && idx !== selfIdx && !aoeExclude.includes(idx))
            .map(({ idx }) => idx)
    }
    return targets
        .filter(t => t.alive && t !== general)
        .map(t => state.generals.indexOf(t))
}


/**
 * 谋溃（界伏完）的“此牌结算后”检查：排在本张牌所有目标响应之后执行。
 * 结算时若有任一目标造成过伤害则无事，否则按所选模式反噬。
 */
export function pushMoukuiJingSettle(state: GameState, general: GeneralInstance, card: Card): void {
    const queued = state.pendingResponseQueue
        .map(p => pendingCtx(p))
        .filter(ctx => ctx?.skillId === 'fuwan_jie_moukui'
            && (ctx.fuwan_moukui_jingCard as Card | undefined)?.id === card.id)
    const marks = (card.__moukuiJing as MoukuiJingMark[] | undefined) ?? []
    if (marks.length === 0 && queued.length === 0) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId: 'fuwan_jie_moukui_settle',
            autoExecute: true,
            fuwan_moukui_jingSettleCard: card,
        },
    })
}


/** 谋溃（界伏完）反噬：由伏完自己选择弃置的牌，而不是按价值自动弃 */
function askMoukuiJingBacklashDiscard(state: GameState, owner: GeneralInstance): void {
    if (!owner.alive) return
    const pool = [
        ...owner.hand.map(c => c.id),
        ...Object.values(owner.equip).filter((c): c is Card => !!c).map(c => c.id),
    ]
    if (pool.length === 0) return
    addLog(state, `【${getGeneralName(owner)}】【谋溃】的牌未造成伤害，须弃置一张牌`)
    askPickCard(state, owner, 'fuwan_jie_moukui', '谋溃',
        '此牌未造成伤害：弃置一张牌',
        { count: 1, mode: 'discard', candidateCardIds: pool })
}


/**
 * 谋溃（界伏完）结算：此牌对所有目标结算完毕时执行。
 * 造成过伤害则什么都不做；否则按模式反噬：
 *  - 摸一（draw）：伏完弃置一张牌
 *  - 弃其一（discard）：目标摸一张牌
 *  - 两项都选（both）：伏完失去1点体力（按“都选”覆盖前两项的自罚，只扣1点体力）
 */
export function resolveMoukuiJingAfter(state: GameState, card: Card): void {
    const marks = card.__moukuiJing as MoukuiJingMark[] | undefined
    if (!marks || marks.length === 0) return
    ;card.__moukuiJing = []
    if (card.didDamage === true) return
    for (const mark of marks) {
        const owner = state.generals[mark.ownerIdx]
        const target = state.generals[mark.targetIdx]
        if (!owner?.alive) continue
        const name = getGeneralName(owner)
        if (mark.mode === 'both') {
            // 两项都选：①的惩罚（你弃一张）与②的惩罚（其摸一张）都要结算，另加失去1点体力
            askMoukuiJingBacklashDiscard(state, owner)
            if (target?.alive) {
                const drawn = drawForGeneral(state, target, 1)
                target.hand.push(...drawn)
                addLog(state, `【${name}】【谋溃】的牌未造成伤害，【${getGeneralName(target)}】摸${drawn.length}张牌`)
            }
            addLog(state, `【${name}】【谋溃】两项都选且未造成伤害，失去1点体力`)
            loseHp(state, owner, 1)
            continue
        }
        if (mark.mode === 'draw') {
            askMoukuiJingBacklashDiscard(state, owner)
            continue
        }
        // mode === 'discard'：目标摸一张牌
        if (!target?.alive) continue
        const drawn = drawForGeneral(state, target, 1)
        target.hand.push(...drawn)
        addLog(state, `【${name}】【谋溃】的牌未造成伤害，【${getGeneralName(target)}】摸${drawn.length}张牌`)
    }
}


/**
 * 奋威（界甘宁 / 甘宁-竞）的选项表。
 *
 * 文本是「令此牌对其中任意名目标无效」，逐个目标点一次很容易漏掉某个队友
 * （seed 3241003642：界吕布没被豁免）。所以把「己方所有人」做成第一项，
 * 一次点完；想单独豁免敌方目标时再逐个点。
 */
export function fenweiOptions(
    state: GameState,
    owner: GeneralInstance,
    candidates: number[],
    closing = false,
): { action: string; label: string }[] {
    const friends = candidates.filter(i => state.generals[i]?.faction === owner.faction)
    const opts: { action: string; label: string }[] = []
    if (friends.length > 1) {
        opts.push({
            action: 'allFriendly',
            label: `令所有己方目标无效（${friends.map(i => getGeneralName(state.generals[i])).join('、')}）`,
        })
    }
    for (const i of candidates) {
        opts.push({ action: String(i), label: `令对【${getGeneralName(state.generals[i])}】无效` })
    }
    opts.push({ action: 'decline', label: closing ? '结束' : '不发动' })
    return opts
}


// ── 潜流（SP伏皇后） ──────────────────────────────────────────
// 与伏皇后距离1以内的角色成为【杀】的目标后：观看牌堆底四张，以任意顺序置于牌堆顶或牌堆底；
// 若这四张花色各不相同，可以展示并获得之。

/** 潜流（SP伏皇后）：一名角色成为【杀】的目标后询问距离1以内的伏皇后 */
export function triggerQianliu(state: GameState, attacker: GeneralInstance, target: GeneralInstance): void {
    for (const ql of state.generals) {
        if (!ql.alive) continue
        if (!hasSkill(ql, 'fuhuanghou_sp_qianliu')) continue
        if (!isWithinDistanceOne(state, ql, target)) continue
        if (state.deck.length === 0 && !ensureDeck(state)) continue
        askSkill(state, ql, 'fuhuanghou_sp_qianliu', '潜流',
            '观看牌堆底的四张牌，以任意顺序置于牌堆顶或牌堆底；若花色各不相同，可以展示并获得之',
            {}, false)
        addLog(state, `【${getGeneralName(ql)}】可发动【潜流】`)
    }
}



// ── 众信 / 天启（志张角） ────────────────────────────────────

/** 众信选项全集：①交牌 ②取记录牌名的牌 ③本回合受伤+1 ④强攻 */
const ZHONGXIN_ALL_OPTIONS = [1, 2, 3, 4]


export function zhongxinAvailableOf(owner: GeneralInstance): number[] {
    if (!owner.zhongxinAvailable) owner.zhongxinAvailable = [...ZHONGXIN_ALL_OPTIONS]
    return owner.zhongxinAvailable
}


/** 强攻：选项仅剩强攻和另一项时无法选择 */
function zhongxinQiangongUsable(owner: GeneralInstance): boolean {
    const avail = zhongxinAvailableOf(owner)
    return avail.includes(4) && avail.length > 2
}


/** 众信：使用非装备牌结算结束后，令一名其他角色获得此牌并选择一项 */
export function maybeZhongxin(state: GameState, general: GeneralInstance, card: Card): void {
    if (!general.alive || !hasSkill(general, 'zhangjiao_zhi_zhongxin')) return
    if (!card || card.category === CardCategory.EQUIPMENT) return
    // 此牌名进入“众信记录牌名”，选项②与天启都以此为准
    general.zhongxinNames = [...new Set([...(general.zhongxinNames ?? []), card.name])]
    const chosen = general.zhongxinChosenTurn ?? []
    const choices = zhongxinAvailableOf(general)
        .filter(o => o !== 4 || zhongxinQiangongUsable(general))
        .filter(o => !chosen.includes(o))
    if (choices.length === 0) return
    const others = state.generals.map((g, idx) => ({ g, idx }))
        .filter(({ g }) => g.alive && g !== general)
    if (others.length === 0) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'zhangjiao_zhi_zhongxin', skillName: '众信',
            description: `令一名其他角色获得${cardFullName(card)}并选择一项`,
            candidateIndices: others.map(({ idx }) => idx),
            zhangjiao_zhi_zhongxin_cardId: card.id,
            zhangjiao_zhi_zhongxin_cardName: card.name,
            zhangjiao_zhi_zhongxin_choices: choices,
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【众信】（${cardFullName(card)}）`)
}


/** 忠勇（周仓）：杀结算结束后，询问是否将此【杀】或目标使用的【闪】交给另一名角色 */
export function maybeZhongyong(
    state: GameState,
    attackerIdx: number | undefined,
    targetIdx: number,
    ctx: PendingContext,
): void {
    if (attackerIdx === undefined) return
    const attacker = state.generals[attackerIdx]
    if (!attacker?.alive) return
    const hasJie = hasSkill(attacker, 'zhoucang_jie_zhongyong')
    if (!hasJie && !hasSkill(attacker, 'zhoucang_zhongyong')) return
    if (attackerIdx === targetIdx) return

    // 界周仓：按整张牌结算完成后统一询问，这里只记录抵消此牌的牌（【闪】等）
    if (hasJie) {
        const attackCard = ctx.attackCard
            ? state.discard.find(c => c.id === ctx.attackCard!.id)
            : undefined
        if (!attackCard) return
        const blockIds = (ctx.dodgeCards ?? [])
            .filter(c => state.discard.some(d => d.id === c.id))
            .map(c => c.id)
        if (blockIds.length > 0) {
            attackCard.__zhongyongBlockCardIds = [
                ...new Set([...(attackCard.__zhongyongBlockCardIds ?? []), ...blockIds]),
            ]
        }
        return
    }

    if (!state.generals.some(g => g.alive && g !== attacker)) return

    const inDiscard = (c: Card) => state.discard.some(d => d.id === c.id)
    const attackCard = ctx.attackCard && inDiscard(ctx.attackCard) ? ctx.attackCard : undefined
    const dodgeCards = (ctx.dodgeCards ?? []).filter(inDiscard)
    if (!attackCard && dodgeCards.length === 0) return

    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ZHONGYONG_GIVE,
        targetGeneralIndex: attackerIdx,
        context: {
            skillId: 'zhoucang_zhongyong',
            skillName: '忠勇',
            zhoucang_zhongyong_allCards: false,
            attackCardId: attackCard?.id,
            attackCardLabel: attackCard ? cardFullName(attackCard) : undefined,
            dodgeCardIds: dodgeCards.map(c => c.id),
            dodgeCardLabel: dodgeCards.length > 0 ? cardFullName(dodgeCards[0]) : undefined,
        },
    })
}

/** 界周仓【忠勇】：红色伤害锦囊在所有目标/无懈结算完后，补入结算完成检查 */
export function pushZhongyongJieTrickSettle(state: GameState, general: GeneralInstance, card: Card): void {
    if (!general?.alive || !hasSkill(general, 'zhoucang_jie_zhongyong')) return
    if (card.category !== CardCategory.TRICK || card.trickType !== TrickType.INSTANT) return
    if (!isDamageCard(card)) return
    if (card.suit !== CardSuit.HEART && card.suit !== CardSuit.DIAMOND) return
    if (card.__zhongyongAsked) return
    if (!state.discard.some(c => c.id === card.id)) return
    const already = state.pendingResponseQueue.some(p => {
        const c = pendingCtx(p)
        return c.skillId === 'zhoucang_jie_zhongyong_settle'
            && c.zhoucang_jie_zhongyong_trickCardId === card.id
    })
    if (already) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'zhoucang_jie_zhongyong_settle',
            autoExecute: true,
            zhoucang_jie_zhongyong_trickCardId: card.id,
        },
    })
}

/** 界周仓【忠勇】：【杀】或红色伤害牌结算完成后的询问（整张牌只询问一次） */
export function maybeZhongyongJieAfterCard(state: GameState, cardOrId: Card | string): void {
    const card = typeof cardOrId === 'string'
        ? state.discard.find(c => c.id === cardOrId)
        : (state.discard.find(c => c.id === cardOrId.id) ?? cardOrId)
    if (!card || card.__zhongyongAsked) return
    const userIdx = card.__hejiUser ?? card.usedByIndex
    const user = userIdx === undefined ? undefined : state.generals[userIdx]
    if (!user?.alive || !hasSkill(user, 'zhoucang_jie_zhongyong')) return
    const isRedDamageTrick = card.category === CardCategory.TRICK
        && card.trickType === TrickType.INSTANT
        && isDamageCard(card)
        && (card.suit === CardSuit.HEART || card.suit === CardSuit.DIAMOND)
    if (!isSlashLikeCard(card) && !isRedDamageTrick) return
    const cardInDiscard = state.discard.find(c => c.id === card.id)
    if (!cardInDiscard) return
    const serial = state.turnSerial ?? 0
    const candidateIndices = state.generals
        .map((g, idx) => ({ g, idx }))
        .filter(({ g }) => g.alive && (g.zhongyongJieGainTurn ?? -1) !== serial)
        .map(({ idx }) => idx)
    if (candidateIndices.length === 0) return
    card.__zhongyongAsked = true
    const seen = new Set<string>()
    const blockCards = (card.__zhongyongBlockCardIds ?? [])
        .filter(id => !seen.has(id) && seen.add(id))
        .map(id => state.discard.find(c => c.id === id))
        .filter((c): c is Card => !!c)
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ZHONGYONG_GIVE,
        targetGeneralIndex: userIdx!,
        context: {
            skillId: 'zhoucang_jie_zhongyong',
            skillName: '忠勇',
            zhoucang_zhongyong_allCards: true,
            attackCardId: cardInDiscard.id,
            attackCardLabel: cardFullName(cardInDiscard),
            dodgeCardIds: blockCards.map(c => c.id),
            dodgeCardLabel: blockCards.length > 0 ? cardFullName(blockCards[0]) : undefined,
            candidateIndices,
        },
    })
    addLog(state, `【${getGeneralName(user)}】可发动【忠勇】`)
}

registerAutoExecute('zhoucang_jie_zhongyong_settle', (state, _general, _pending, ctx) => {
    const cardId = ctx.zhoucang_jie_zhongyong_trickCardId
    if (cardId) maybeZhongyongJieAfterCard(state, cardId)
})


/** 酒的加成绑定到本回合使用的下一张【杀】，用掉即清除，避免延续到后续的【杀】 */
export function consumeWineBonus(state: GameState, general: GeneralInstance): void {
    if (!general.wineDrunk) return
    // 长醉（严夫人）：本回合的【酒】对该回合内所有【杀】都生效，不清 wineDrunk
    if (isChangzuiWinePersist(general)) return
    general.wineDrunk = false
    // 序号用「本回合第几张【杀】」而不是 attackUsedThisTurn：「不计入次数限制」的
    // 【杀】不推进出杀次数，用它做序号会让酒的加成延续到下一张免次的【杀】
    general.wineBonusAttackNo = state.slashUsedThisTurn
}


/** 多目标牌的目标顺序：始终从「当前回合角色」开始按指定方向排座次 */
export function getTurnOrderedTargets(
    state: GameState,
    caster: GeneralInstance,
    direction: string,
    includeCaster: boolean
): GeneralInstance[] {
    const alive = state.generals.filter(g => g.alive && !g.wenjiShadow && !g.diaohuShadow)
    if (alive.length === 0) return []
    const active = getActiveGeneral(state)
    const anchor = active && alive.includes(active) ? active : caster
    const anchorIdx = alive.indexOf(anchor)
    const startIdx = anchorIdx >= 0 ? anchorIdx : Math.max(0, alive.indexOf(caster))
    const ccw = direction === 'counterclockwise'
    const step = ccw ? 1 : -1
    const n = alive.length
    const result: GeneralInstance[] = []
    for (let i = 0; i < n; i++) {
        const g = alive[((startIdx + step * i) % n + n) % n]
        if (!includeCaster && g === caster) continue
        result.push(g)
    }
    return result
}

/** 根据方向获取除发动者外的角色列表 */
export function getDirectionalTargets(
    state: GameState,
    caster: GeneralInstance,
    direction: string
): GeneralInstance[] {
    const alive = state.generals.filter(g => g.alive && !g.wenjiShadow && !g.diaohuShadow)
    const casterIdx = alive.indexOf(caster)
    if (casterIdx === -1) return alive.filter(g => g !== caster)

    const result: GeneralInstance[] = []
    const n = alive.length
    const ccw = direction === 'counterclockwise'
    // 座次表按逆时针排列（0→1→…），所以逆时针 = 下标递增、顺时针 = 下标递减；
    // 统率三军 / 欢乐成双 / 斗地主同一口径，不再按模式取反。
    const step = ccw ? 1 : -1
    for (let i = 1; i < n; i++) {
        result.push(alive[((casterIdx + step * i) % n + n) % n])
    }

    return result
}


/** 荐降（蒯良蒯越）：成为其他角色使用牌的目标后，令手牌数最少的一名角色摸一张牌 */
export function triggerJianjiang(state: GameState, target: GeneralInstance, source?: GeneralInstance): void {
    if (!target || !target.alive || target === source) return
    if (!hasSkill(target, 'kuailiang_jiandjiang')) return
    // 追加到队尾：目标结算完响应后再询问，避免与出闪等响应抢占
    askSkill(state, target, 'kuailiang_jiandjiang', '荐降', '令全场手牌数最少的一名角色摸一张牌', {}, false)
}


/**
 * 视为使用【杀】时可选的合法目标下标：不含自己、空城（无手牌）与智迟（锦囊/杀对其无效）。
 * 距离与次数由调用方另行判断（峻攻无距离限制，执义受距离限制）。
 */
export function virtualSlashTargetIndices(state: GameState, general: GeneralInstance): number[] {
    const selfIdx = indexOfGeneral(state, general)
    return state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== selfIdx)
        .filter(({ g }) => !(kongchengBlocksTarget(g)))
        .filter(({ g }) => !isZhichiImmune(state, g))
        .filter(({ g }) => g.jianEImmuneThisTurn !== true)
        .map(({ i }) => i)
}


/**
 * 视为使用【杀】时「真正打得到」的目标下标：在 virtualSlashTargetIndices 之上再按攻击范围过滤，
 * 并认【侻失】的无距离加成。
 *
 * 技能询问目标时必须用它，不能只按「活着且不是自己」出候选：候选里出现范围外的人，
 * AI 会一直挑那个最像目标的残血敌人，被引擎拒一次就重问一次（自对弈里表现为
 * 探锋 / 嚣翻 无限重试到超时）。
 */
export function slashTargetsInRange(state: GameState, general: GeneralInstance): number[] {
    const ids = virtualSlashTargetIndices(state, general)
    if (general.tuishiBuff) return ids
    return ids.filter(i => getAttackRange(general, state.generals[i], state.generals).inRange)
}


/** 视为使用一张【杀】 */
export function useVirtualSlash(
    state: GameState,
    source: GeneralInstance,
    targetIndex: number,
    opts: { noRange?: boolean; unavoidable?: boolean; label?: string; nature?: 'normal' | 'fire' | 'thunder'; liushi?: boolean; ignoreArmor?: boolean; noLimit?: boolean; requiredDodges?: number; suit?: CardSuit; onCreated?: (card: Card) => void } = {},
): { error: string } | void {
    const target = state.generals[targetIndex]
    const label = opts.label ?? ''
    if (!target || !target.alive) return { error: '目标无效' }
    if (target === source) return { error: '不能对自己使用【杀】' }
    if (!opts.noRange) {
        const ri = getAttackRange(source, target, state.generals)
        if (!ri.inRange) return { error: distanceTooFarText(getGeneralName(target), ri) }
    }
    const vc: Card = {
        id: `virtual_slash_${state.log.length}_${targetIndex}`,
        // 凭空“视为使用”的【杀】无色：仁王盾（只挡黑杀）、红颜（只改红牌）都不该管它
        suit: opts.suit ?? CardSuit.NONE,
        value: 1,
        category: CardCategory.BASIC,
        name: BasicCardName.ATTACK,
        nature: opts.nature ?? 'normal',
        virtual: true,
    }
    if (opts.unavoidable) vc.unavoidable = true
    if (opts.noRange) vc.noRange = true
    if (opts.ignoreArmor) vc.ignoreArmor = true
    // 不计入次数限制（峻攻等）
    if (opts.noLimit) vc.noAttackLimit = true
    // 透髓（成济）：需要等量张【闪】才能抵消
    if (opts.requiredDodges) vc.requiredDodges = opts.requiredDodges
    if (opts.onCreated) opts.onCreated(vc)
    if (virtualCardRegistry.size > 600) virtualCardRegistry.clear()
    virtualCardRegistry.set(vc.id, vc)
    if (opts.liushi) {
        // 流矢（曹性）：伤害成立时目标手牌上限-1，用虚拟牌 id 在 dealDamage 里挂钩
        ;vc.liushi = true
        ;vc.noAttackLimit = true
        source.liushiAttackId = vc.id
    }
    // 视为使用同样是“使用【杀】”，需受止息/屯储等限制
    const blocked = expansionCardUseBlocked(source, vc)
    if (blocked) {
        addLog(state, `【${getGeneralName(source)}】${label}${blocked}，无法对【${getGeneralName(target)}】使用【杀】`)
        return { error: blocked }
    }
    addLog(state, `【${getGeneralName(source)}】${label}视为对【${getGeneralName(target)}】使用一张【杀】`)
    markGoude(state, source, GOUDE_SLASH)
    // 见机（族王广）：视为使用【杀】同样计入“使用过牌 / 成为【杀】目标”
    source.usedCardTurnSerial = state.turnSerial
    target.targetedBySlashDuelTurn = state.turnSerial
    return handleBasicCard(state, source, vc, -1, [target])
}


// ═════════════════════════════════════════════════════════════
// 武将辅助工具
// ═════════════════════════════════════════════════════════════

/** 是否为会造成伤害的牌（【杀】与伤害类普通锦囊） */
export function isDamageCard(card: Card): boolean {
    if (isSlashLikeCard(card)) return true
    const damageTricks: string[] = [
        TrickCardName.DUEL, TrickCardName.BARBARIANS,
        TrickCardName.ARROWS, TrickCardName.FIRE_ATTACK,
    ]
    return damageTricks.includes(card.name)
}


/** 将一张牌置于某角色的武将牌上 */
export function pushToGeneralPile(
    state: GameState,
    owner: GeneralInstance,
    card: Card,
): void {
    owner.generalPile = [...(owner.generalPile ?? []), card]
    triggerLiangyin(state, 'out')
}



export function markBasicUsed(general: GeneralInstance, name: string): void {
    // 属性杀在“是否用过【杀】”类判定里与普通【杀】等价（活墨 / 克己），
    // 原始牌名另存一份供执义选用。
    const canonical = name === BasicCardName.FIRE_SLASH || name === BasicCardName.THUNDER_SLASH
        ? BasicCardName.ATTACK : name
    const used = general.basicUsedThisTurn ?? []
    if (!used.includes(canonical)) general.basicUsedThisTurn = [...used, canonical]
    const actual = general.basicUsedActualThisTurn ?? []
    if (!actual.includes(name)) general.basicUsedActualThisTurn = [...actual, name]
}


/** 吴景【流兵】/【合击】：读出【杀】在当前结算中的实际花色（流兵①可令其视为♦） */
export function slashSuitOf(card: Card): CardSuit {
    return (card.suitOverride as CardSuit | undefined) ?? card.suit
}


/** 杀的目标逐一结算完成（闪避 / 受伤 / 被抵消）。全部完成后进入结算结束钩子。 */
export function noteSlashTargetResolved(state: GameState, card: Card | undefined): void {
    if (!card) return
    // 忠义（关羽）：整张【杀】的所有目标都结算完后，把使用者的“忠义”牌置入弃牌堆
    if (card.zhongyiOwnerIndex !== undefined) {
        card.zhongyiPending = Math.max(1, card.zhongyiPending ?? 1) - 1
        if (card.zhongyiPending <= 0) {
            const zyOwner = state.generals[card.zhongyiOwnerIndex]
            delete card.zhongyiOwnerIndex
            delete card.zhongyiPending
            if (zyOwner?.alive && (zyOwner.zhongyiCards?.length ?? 0) > 0) {
                enterDiscardPile(state, ...zyOwner.zhongyiCards!)
                zyOwner.zhongyiCards = []
                addLog(state, `【${getGeneralName(zyOwner)}】【忠义】的【杀】结算完毕，“忠义”牌置入弃牌堆`)
            }
        }
    }
    // 同协（赵俨）：仅指定唯一目标的【杀】结算结束，其他同协角色可依次跟进
    maybeTongxieFollowup(state, card)
    // 选备（杨艳）：此【杀】结算结束，未对杨艳造成伤害摸一张，否则摸两张
    for (const g of state.generals) {
        if (g.xuanbeiSlashId !== card.id) continue
        const damaged = card.didDamage === true
        g.xuanbeiSlashId = undefined
        g.xuanbeiDamaged = damaged
        if (!g.alive) continue
        const drawn = drawForGeneral(state, g, damaged ? 2 : 1)
        g.hand.push(...drawn)
        addLog(state, `【${getGeneralName(g)}】【选备】的【杀】${damaged ? '造成' : '未造成'}伤害，摸${drawn.length}张牌`)
    }
    // 侵凌（界刘封）：视为使用的【杀】结算结束，按是否造成过伤害结算后续
    for (const g of state.generals) {
        if (g.qinlingCardId !== card.id) continue
        g.qinlingCardId = undefined
        const discardedId = g.qinlingDiscardId
        g.qinlingDiscardId = undefined
        if (card.didDamage) {
            const drawn = drawForGeneral(state, g, 1)
            g.hand.push(...drawn)
            if (drawn.length > 0) {
                addLog(state, `【${getGeneralName(g)}】【侵凌】的【杀】造成伤害，摸${drawn.length}张牌`)
            }
        } else if (discardedId) {
            const di = state.discard.findIndex((c) => c.id === discardedId)
            if (di >= 0) {
                pushToGeneralPile(state, g, state.discard.splice(di, 1)[0])
                addLog(state, `【${getGeneralName(g)}】【侵凌】的【杀】未造成伤害，弃置的牌置于武将牌上，称为“逆”`)
            }
        }
    }
    // 却敌：此【杀】对唯一目标的结算已结束（命中/被闪/被抵消），未用完的加伤标记作废
    for (const g of state.generals) {
        if (g.quediBonusCardId === card.id) g.quediBonusCardId = undefined
    }
    // 奋剑（族陈泰）：此【杀】结算结束，未造成伤害则清掉标记
    for (const g of state.generals) {
        if (g.fenjianCardId === card.id) g.fenjianCardId = undefined
    }
    // 探锋（族陆景）：未造成伤害则目标可反杀
    maybeTanfengMiss(state, card)
    // 绝围（族陆景）：结算结束后视为对另一目标再次使用
    maybeJueweiRepeat(state, card)
    // 振鞘（闪刘备）：武器栏中没有牌时，此【杀】的结算执行两次
    maybeZhenqiaoRepeat(state, card)
    const left = card.__ljPending as number | undefined
    if (left === undefined) {
        // 没有待结算计数（武圣转化等路径）：按“所有目标已结算”直接结算谋溃
        resolveMoukuiJingAfter(state, card)
        // 灭害（SP华佗）：刺【杀】结算完毕，流程中失去过牌的已受伤角色补牌回血
        maybeMiehaiSlashResolved(state, card)
        // 武圣②（SP关羽）：名额内的【杀】结算完毕摸一张牌
        maybeGuanyuSpWushengResolved(state, card)
        // 覆阵（SP文鸯）：按造成过伤害的目标数摸牌，秘密目标未受伤则再起一张
        maybeFuzhenResolved(state, card)
        // 竭逐（朱绩）：目标数与 X 相符且全部造成过伤害时摸牌
        maybeJiezhuResolved(state, card)
        maybeWuqianExpire(state, card)
        // 【杀】走 handleSlashUse，不经过 dispatchCardUse 的收尾，这里补一次「此牌被使用后」通知
        notifySlashSettled(state, card)
        return
    }
    const next = left - 1
    ;card.__ljPending = next
    if (next > 0) return
    // 誓仇（SP马超）：所有目标结算完毕，按累计伤害判定摸牌
    maybeShichouResolved(state, card)
    // 谋溃（界伏完）：此【杀】所有目标结算完毕，未造成过伤害时按模式反噬
    resolveMoukuiJingAfter(state, card)
    maybeMiehaiSlashResolved(state, card)
    maybeGuanyuSpWushengResolved(state, card)
    // 覆阵（SP文鸯）：所有目标结算完毕
    maybeFuzhenResolved(state, card)
    maybeJiezhuResolved(state, card)
    // 无前（神吕布）：此【杀】未造成伤害时，防具失效与☆无双一并结束
    maybeWuqianExpire(state, card)
    triggerWujingSlashResolved(state, card)
    notifySlashSettled(state, card)
}

/**
 * 【杀】全部目标结算完毕后，补一次「此牌被使用后」通知（长驱等“使用牌结算后”的技能要用）。
 * 使用者按结算时记下的座位回查：`__hejiUser` 在 handleSlashUse 里写过，武圣等转化路径同样会写。
 */
function notifySlashSettled(state: GameState, card: Card): void {
    runSlashSettledHooks(state, card)
    const userIdx = (card.__hejiUser as number | undefined) ?? card.usedByIndex
    const user = userIdx === undefined ? undefined : state.generals[userIdx]
    if (user?.alive) {
        const targetIdxs = card.resolvedTargetIndices ?? (card.__hejiTargets as number[] | undefined) ?? []
        const targets = targetIdxs.map(i => state.generals[i]).filter((g): g is GeneralInstance => !!g)
        runCardUsedHooks(state, user, card, targets)
    }
    maybeZhongyongJieAfterCard(state, card)
}


/** 杀结算结束：流兵②获得此牌、合击询问 */
function triggerWujingSlashResolved(state: GameState, card: Card): void {
    const userIdx = card.__hejiUser as number | undefined
    const targetIndices = (card.__hejiTargets as number[] | undefined) ?? []
    const suit = slashSuitOf(card)
    const red = suit === CardSuit.HEART || suit === CardSuit.DIAMOND
    const black = suit === CardSuit.SPADE || suit === CardSuit.CLUB
    const isSlash = isSlashLikeCard(card)

    // 流兵②：其他角色于其出牌阶段内使用非转化的黑色【杀】结算结束后，若此牌未造成过伤害，你获得之
    if (isSlash && black && !card.virtual && userIdx !== undefined
        && state.generals[userIdx] === getActiveGeneral(state)
        && state.turnPhase === TurnPhase.ACTION
        && !card.jiaozhaoOriginal
        && slashConvertSkill(state.generals[userIdx], card) === undefined
        && !card.didDamage) {
        for (const owner of state.generals) {
            if (!owner.alive || owner === state.generals[userIdx]) continue
            if (!hasSkill(owner, 'wujing_liubing')) continue
            const discardIdx = state.discard.findIndex(c => c.id === card.id)
            if (discardIdx < 0) break
            const gained = state.discard.splice(discardIdx, 1)[0]
            delete gained.suitOverride
            delete gained.noRange
            delete gained.noAttackLimit
            owner.hand.push(gained)
            addLog(state, `【${getGeneralName(owner)}】发动【流兵】，获得${cardFullName(gained)}`)
            break
        }
    }

    // 合击：同一张仅指定一个目标的【决斗】或红色【杀】结算结束后
    if ((isSlash && red) || card.name === TrickCardName.DUEL) {
        const hejiTargetIdx = targetIndices.length === 1 ? targetIndices[0] : undefined
        const hejiTarget = hejiTargetIdx === undefined ? undefined : state.generals[hejiTargetIdx]
        if (userIdx !== undefined && hejiTarget?.alive && hejiTargetIdx !== userIdx) {
            for (const owner of state.generals) {
                if (!owner.alive || !hasSkill(owner, 'wujing_heji')) continue
                if (hejiTargetIdx === state.generals.indexOf(owner)) continue
                const usable = owner.hand.filter(c => isCardUsableAsAttack(owner, c)
                    || c.name === TrickCardName.DUEL)
                if (usable.length === 0) continue
                askSkill(state, owner, 'wujing_heji', '合击',
                    `对【${getGeneralName(hejiTarget)}】使用一张无距离与次数限制的【杀】或【决斗】`,
                    { wujing_heji_targetIndex: hejiTargetIdx, wujing_heji_cardIds: usable.map(c => c.id) }, false)
            }
        }
    }

    delete card.suitOverride
    delete card.noRange
    delete card.noAttackLimit
    delete card.__hejiUser
    delete card.__hejiTargets
    delete card.__ljPending
}


/** 竭勇（界关平）：手牌里只剩这一张红色牌时，可当【杀】使用或打出 */
export function jieyongLastRed(general: GeneralInstance, card: Card): boolean {
    if (!hasSkill(general, 'guanping_jie_jieyong')) return false
    const isRed = (c: Card) => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND
    if (!isRed(card)) return false
    const redsInHand = general.hand.filter(isRed)
    return redsInHand.length === 1 && redsInHand[0].id === card.id
}

/** 八卦阵判定：装备八卦阵，或卧龙诸葛无防具时的【八阵】 */
export function isCardUsableAsAttack(general: GeneralInstance, card: Card): boolean {
    // 穆穆（孙鲁育）②：本阶段不能使用**或打出**【杀】。
    // 「使用」由 legal-actions / card-use 拦，「打出」全走本函数（响应南蛮、决斗等），
    // 所以这道闸门必须放这里，否则文本里的「打出」等于没实现。
    if (general.mumuNoSlashPhase) return false
    if (isSlashCard(card)) return true
    // 技能登记过的「当【杀】使用」转化，在响应侧同样是「当【杀】打出」
    // （斗阵阴面 / 武圣 / 龙胆 / 无谋等，转化本身由技能包登记在 legal-gates）
    if (slashConversionFor(general, card)) return true
    if (hasSkill(general, 'zhaoyun_longdan') && card.name === BasicCardName.DODGE) return true
    if ((hasSkill(general, 'guanyu_wusheng') || hasSkill(general, 'guanyu_jie_wusheng'))
        && (card.suit === CardSuit.HEART || card.suit === CardSuit.DIAMOND)) return true
    // 龙魂（神赵云）：♦牌可当火【杀】使用或打出
    if (hasSkill(general, 'zhaoyun_shen_longhun') && card.suit === CardSuit.DIAMOND) return true
    // SP关羽【武圣】：任意一张手牌都可当【杀】使用或打出
    if (hasSkill(general, 'guanyu_sp_wusheng')) return true
    // 威临（谋关羽）：目标角色本回合同色手牌视为【杀】
    if (general.weilinColor
        && (general.weilinColor === 'red') === (card.suit === CardSuit.HEART || card.suit === CardSuit.DIAMOND)) return true
    // 无谋（神吕布）：普通锦囊牌只能当【杀】使用或打出
    if (hasSkill(general, 'lvbu_shen_wumou')
        && isSkillOrdinaryTrickCard(card)) return true
    // 竭勇（界关平）：最后一张红色手牌可当【杀】使用或打出
    if (jieyongLastRed(general, card)) return true
    return false
}



// ── 鲁肃-竞 ───────────────────────────────────────────

/**
 * 交换两名角色的座次。座次变更不改变行动顺序，因此要把记录座次的下标
 * （当前行动角色、放权目标、本轮边锋顺序）同步跟随角色本身。
 */
export function swapSeats(state: GameState, a: GeneralInstance, b: GeneralInstance): void {
    const ai = state.generals.indexOf(a)
    const bi = state.generals.indexOf(b)
    if (ai < 0 || bi < 0 || ai === bi) return
    state.generals[ai] = b
    state.generals[bi] = a
    if (state.activeGeneralIndex === ai) state.activeGeneralIndex = bi
    else if (state.activeGeneralIndex === bi) state.activeGeneralIndex = ai
    const remap = (i: number) => (i === ai ? bi : i === bi ? ai : i)
    if (state.fangquanFor !== undefined) state.fangquanFor = remap(state.fangquanFor)
    for (const order of [state.roundState?.firstMoverFlankOrder, state.roundState?.secondMoverFlankOrder]) {
        if (!order) continue
        for (let i = 0; i < order.length; i++) order[i] = remap(order[i])
    }
    for (const p of state.pendingResponseQueue) p.targetGeneralIndex = remap(p.targetGeneralIndex)
}


/** 龙临（闪赵云）：其他角色于其出牌阶段内第一次使用【杀】指定目标后 */
export function triggerLonglin(state: GameState, user: GeneralInstance, card: Card): void {
    const owner = state.generals.find(g => g.alive && g !== user && hasSkill(g, 'zhaoyun_shan_longlin'))
    if (!owner) return
    // 必须是该角色自己的出牌阶段内使用的【杀】：借刀/南蛮/决斗等响应杀、回合外明策/苟得/
    // 跳过阶段的神速等时机都不满足「其出牌阶段内」（攻略：龙临时机）。
    if (state.turnPhase !== TurnPhase.ACTION
        || state.generals[state.activeGeneralIndex] !== user) return
    if (user.longlinUsedSerial === state.turnSerial) return
    // 代价是「弃置一张牌」，手牌与装备区的牌都可以支付
    if (owner.hand.length === 0 && equipCardsOf(owner).length === 0) return
    user.longlinUsedSerial = state.turnSerial
    askSkill(state, owner, 'zhaoyun_shan_longlin', '龙临',
        `弃置一张牌，令【${getGeneralName(user)}】的【杀】无效；然后其可以视为对你使用一张【决斗】`,
        { zhaoyun_shan_longlin_userIndex: state.generals.indexOf(user), attackCardId: card.id }, false)
    addLog(state, `【${getGeneralName(owner)}】可发动【龙临】`)
}


/** 慷忾（曹昂）：一名角色成为【杀】的目标后，若曹昂与其距离1以内可摸一并交给其一张牌（含曹昂自己） */
export function triggerKangkai(state: GameState, attacker: GeneralInstance, target: GeneralInstance): void {
    const targetIdx = state.generals.indexOf(target)
    for (const kk of state.generals) {
        if (!kk.alive) continue
        if (!hasSkill(kk, 'caoang_kangkai')) continue
        // 描述是「一名角色」，自己成为【杀】目标也满足距离 0 ≤ 1，正常询问
        if (!isWithinDistanceOne(state, kk, target)) continue
        askSkill(state, kk, 'caoang_kangkai', '慷忾',
            `摸一张牌，然后交给【${getGeneralName(target)}】一张牌并展示（若为装备牌其可使用）`,
            { caoang_kangkai_targetIndex: targetIdx })
        addLog(state, `【${getGeneralName(kk)}】可发动【慷忾】`)
    }
}


/** 谏征（秦宓）：其他角色使用【杀】指定目标时 */
export function triggerJianzheng(
    state: GameState, attacker: GeneralInstance, card: Card, targets: GeneralInstance[],
): void {
    for (const qm of state.generals) {
        if (!qm.alive || qm === attacker) continue
        if (!hasSkill(qm, 'qinmi_jianzheng')) continue
        if (targets.includes(qm)) continue
        if (qm.hand.length === 0) continue
        if (!getAttackRange(attacker, qm, state.generals).inRange) continue
        // 权威文本没有“每回合限一次”：同一回合每次其他角色用【杀】指定目标时都可以发动。
        const blackSlash = card.suit === CardSuit.SPADE || card.suit === CardSuit.CLUB
        askSkill(state, qm, 'qinmi_jianzheng', '谏征',
            '将一张手牌置于牌堆顶，取消此【杀】的所有目标'
            + (blackSlash ? '' : '，然后你成为此【杀】的目标'),
            { qinmi_jianzheng_attackerIndex: state.generals.indexOf(attacker), attackCardId: card.id, attackCard: card }, true)
        addLog(state, `【${getGeneralName(qm)}】可发动【谏征】`)
    }
}


/** 群体锦囊：目标由 handleTrickCard 各分支自行展开 */
export function isAoeTrickCard(card: Card): boolean {
    if (card.category !== CardCategory.TRICK) return false
    return card.name === TrickCardName.BARBARIANS || card.name === TrickCardName.ARROWS
        || card.name === TrickCardName.PEACH_GARDEN || card.name === TrickCardName.HARVEST
        || card.name === TrickCardName.YIYI_DAILAO
}


// ── 謇谔（陆凯·锁定技）：①其牌生效后目标本回合不能再抵消牌；②其抵消牌后本回合不能成为牌的目标
export function markJianETargets(
    state: GameState,
    general: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
): void {
    if (!hasSkill(general, 'lukai_jiane')) return
    for (const t of targets) {
        if (!t || t === general || !t.alive) continue
        t.jianEBlockNegateThisTurn = true
        t.jianEBlockExemptCardId = card.id
        addLog(state, `【${getGeneralName(general)}】【謇谔】：【${getGeneralName(t)}】本回合不能再抵消牌`)
    }
}


/** 謇谔②：抵消牌后本回合不能再成为所有角色使用牌的目标 */
// ── 耽意（郤正）：与此前使用的上一张牌有相同目标时，摸相同目标数张牌
export function maybeDanyi(state: GameState, general: GeneralInstance, targets: GeneralInstance[]): void {
    if (!hasSkill(general, 'xizheng_danyi')) return
    const now = [...new Set(targets.filter(t => t.alive).map(t => indexOfGeneral(state, t)))]
    const prev = general.danyiLastTargets ?? []
    general.danyiLastTargets = now
    const shared = now.filter(i => prev.includes(i)).length
    if (shared <= 0) return
    askSkill(state, general, 'xizheng_danyi', '耽意',
        `与此前使用的上一张牌有${shared}个相同目标，摸${shared}张牌`, { xizheng_danyi_drawCount: shared }, false)
    addLog(state, `【${getGeneralName(general)}】可发动【耽意】（${shared}个相同目标）`)
}


/** 探锋：此【杀】未造成伤害，目标可视为对使用者使用【杀】 */
function maybeTanfengMiss(state: GameState, card: Card | undefined): void {
    if (!card) return
    const ownerIdx = card.tanfengOwner as number | undefined
    const targetIdx = card.tanfengTarget as number | undefined
    if (ownerIdx === undefined || targetIdx === undefined || card.didDamage) return
    delete card.tanfengOwner
    delete card.tanfengTarget
    const owner = state.generals[ownerIdx]
    const target = state.generals[targetIdx]
    if (!owner?.alive || !target?.alive) return
    // 「否则其可以视为对你使用一张【杀】」：是否反杀由该目标自己决定
    askSkill(state, target, 'lujing_zu_tanfeng_miss', '探锋',
        `你可以视为对【${getGeneralName(owner)}】使用一张【杀】`, { lujing_zu_tanfeng_missOwner: ownerIdx })
}


/** 绝围：使用伤害牌指定目标后，重铸装备重复使用，或弃装备令此牌无效 */
export function maybeJuewei(state: GameState, owner: GeneralInstance, card: Card, targets: GeneralInstance[], incoming = false): void {
    if (!hasSkill(owner, 'lujing_zu_juewei') || owner.jueweiTurn === state.turnSerial) return
    if (!isDamageCard(card)) return
    if (!targets.some(t => t !== owner)) return
    if (equipCardsOf(owner).length === 0) return
    // 每回合限一次只在真正弃置装备牌时计次：先置标记会让「放弃发动」白白消耗本回合机会
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(owner),
        context: {
            skillId: 'lujing_zu_juewei', skillName: '绝围',
            description: '选择一项：1.重铸一张装备牌，此牌结算后视为对另一目标使用；2.弃置一张装备牌，令此牌无效',
            options: [
                { action: 'recast', label: '重铸一张装备牌，结算后再次使用此牌' },
                { action: 'void', label: '弃置一张装备牌，令此牌无效' },
                { action: 'decline', label: '不发动' },
            ],
            lujing_zu_juewei_cardId: card.id,
            lujing_zu_juewei_targetIndices: targets.filter(t => t !== owner).map(t => indexOfGeneral(state, t)),
            lujing_zu_juewei_incoming: incoming,
        },
    })
}


/** 绝围：成为伤害牌的目标后（由目标自身决定是否发动） */
export function maybeJueweiIncoming(state: GameState, user: GeneralInstance, card: Card, targets: GeneralInstance[]): void {
    if (!isDamageCard(card)) return
    for (const target of targets) {
        if (target === user) continue
        // 文本「其中一个除你以外的目标」：群体牌先给原牌的其他目标；单目标牌（如【杀】）没有
        // 其他目标时，沿用既有口径——视为对原牌使用者再次使用此牌
        const others = targets.filter(t => t !== target)
        maybeJuewei(state, target, card, others.length > 0 ? others : [user], true)
    }
}


/** 绝围：重铸装备后，此牌结算结束时由玩家从原目标中选一名再次使用此牌 */
function maybeJueweiRepeat(state: GameState, card: Card | undefined): void {
    if (!card) return
    const owner = state.generals.find(g => g.lujing_zu_juewei_repeatCardId === card.id)
    if (!owner) return
    owner.lujing_zu_juewei_repeatCardId = undefined
    const stored = owner.jueweiRepeatTargets ?? []
    owner.jueweiRepeatTargets = undefined
    if (!owner.alive) return
    const candidates = [...new Set(stored)]
        .filter(i => state.generals[i]?.alive && state.generals[i] !== owner)
    if (candidates.length === 0) {
        addLog(state, `【${getGeneralName(owner)}】【绝围】没有可以再次指定的目标`)
        return
    }
    if (candidates.length === 1) {
        resolveJueweiRepeat(state, owner, card, candidates[0])
        return
    }
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: state.generals.indexOf(owner),
        context: {
            skillId: 'lujing_zu_juewei_target', skillName: '绝围',
            description: `选择其中一个除你以外的目标，视为对其再次使用${cardFullName(card)}`,
            candidateIndices: candidates,
            lujing_zu_juewei_repeatCardId: card.id,
        },
    })
    addLog(state, `【${getGeneralName(owner)}】【绝围】此牌结算结束，可选择一名原目标再次使用`)
}


/** 绝围：对选定的原目标再次使用此牌（【杀】保留属性，单目标锦囊重新结算） */
export function resolveJueweiRepeat(state: GameState, owner: GeneralInstance, card: Card, targetIdx: number): void {
    const target = state.generals[targetIdx]
    if (!owner.alive || !target?.alive || target === owner) return
    if (isSlashLikeCard(card)) {
        const nature = card.name === BasicCardName.FIRE_SLASH ? 'fire'
            : card.name === BasicCardName.THUNDER_SLASH ? 'thunder' : 'normal'
        // 原文「视为对其中一个除你以外的目标使用此牌」，点名目标 ⇒ 无距离、不计次数
        const res = useVirtualSlash(state, owner, targetIdx, { label: '（绝围）', nature, noRange: true, noLimit: true })
        if (res && 'error' in res) {
            addLog(state, `【${getGeneralName(owner)}】【绝围】${res.error}`)
        }
        return
    }
    // 南蛮/万箭这类群体锦囊无法只对一名目标再次使用，不属于「其中一个目标」
    if (card.name !== TrickCardName.DUEL && card.name !== TrickCardName.FIRE_ATTACK) {
        addLog(state, `【${getGeneralName(owner)}】【绝围】${cardFullName(card)}无法只对单一目标再次使用`)
        return
    }
    const copy: Card = { ...card, id: `${card.id}#juewei`, virtual: true }
    virtualCardRegistry.set(copy.id, copy)
    addLog(state, `【${getGeneralName(owner)}】【绝围】视为对【${getGeneralName(target)}】再次使用${cardFullName(card)}`)
    const res = dispatchCardUse(state, owner, copy, -1, [target], { __jueweiRepeat: true })
    if (res && 'error' in res) {
        addLog(state, `【${getGeneralName(owner)}】【绝围】${res.error}`)
    }
    // 虚拟副本不入弃牌堆，避免复制出来的 id 污染摸牌堆与弃牌堆
    const di = state.discard.findIndex(c => c.id === copy.id)
    if (di >= 0) state.discard.splice(di, 1)
}


/** 求心：声明的牌对其结算结束后，视为使用另一类牌 */
export function maybeQiuxinResolve(
    state: GameState,
    general: GeneralInstance,
    card: Card,
    targetIndices: number[],
): void {
    if (!general.qiuxinDeclared || general.qiuxinTargetIndex === undefined) return
    const tIdx = general.qiuxinTargetIndex
    if (!targetIndices.includes(tIdx)) return
    const target = state.generals[tIdx]
    if (!target?.alive) {
        general.qiuxinDeclared = undefined
        general.qiuxinTargetIndex = undefined
        return
    }
    const declaredSlash = general.qiuxinDeclared === 'slash'
    const matched = declaredSlash
        ? (card.category === CardCategory.BASIC && isSlashLikeCard(card))
        : (card.category === CardCategory.TRICK && card.trickType === TrickType.INSTANT)
    if (!matched) return
    general.qiuxinDeclared = undefined
    general.qiuxinTargetIndex = undefined
    const QIUXIN_TRICK_OPTIONS = [
        { kind: 'dismantle', label: '过河拆桥' },
        { kind: 'duel', label: '决斗' },
        { kind: 'steal', label: '顺手牵羊' },
        { kind: 'fire_attack', label: '火攻' },
        { kind: 'iron_chain', label: '铁索连环' },
        { kind: 'barbarians', label: '南蛮入侵' },
        { kind: 'arrows', label: '万箭齐发' },
        { kind: 'peach_garden', label: '桃园结义' },
        { kind: 'harvest', label: '五谷丰登' },
        { kind: 'draw_two', label: '无中生有' },
    ]
    const options = declaredSlash
        ? QIUXIN_TRICK_OPTIONS.map(opt => ({
            action: `reward_trick:${opt.kind}`,
            label: `视为使用【${opt.label}】`,
        }))
        : [{ action: 'reward_slash', label: '视为使用【杀】' }]
    options.push({ action: 'decline', label: '不发动' })
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'wanglun_zu_qiuxin_reward',
            skillName: '求心',
            description: `对【${getGeneralName(target)}】视为使用${declaredSlash ? '一张普通锦囊牌' : '一张【杀】'}`,
            options,
            wanglun_zu_qiuxin_reward_targetIndex: tIdx,
        },
    })
    addLog(state, `【${getGeneralName(general)}】【求心】的下一张牌已结算，可视为对【${getGeneralName(target)}】使用${declaredSlash ? '普通锦囊牌' : '【杀】'}`)
}


// ─────────────────────────────────────────────────────────────
// 从势（陈珪）
// ─────────────────────────────────────────────────────────────

/** 从势：一名角色使用装备牌结算结束后，若其装备数为全场最多，陈珪摸一张牌 */
export function triggerCongshi(state: GameState, user: GeneralInstance): void {
    const countOf = (g: GeneralInstance): number =>
        Object.values(g.equip).filter(c => !!c).length
    const userCount = countOf(user)
    const maxCount = Math.max(...state.generals.filter(g => g.alive).map(countOf))
    if (userCount < maxCount) return
    for (const g of state.generals) {
        if (!g.alive || !hasSkill(g, 'chengui_congshi')) continue
        const drawn = drawForGeneral(state, g, 1)
        if (drawn.length === 0) continue
        g.hand.push(...drawn)
        addLog(state, `【${getGeneralName(g)}】【从势】摸一张牌`)
    }
}


// ── 赵俨-竞：抚宁 / 秉纪 ─────────────────────────────────────

/** 抚宁（赵俨-竞）：使用一张牌时，可摸两张牌并弃置X张（X为本回合发动次数） */
export function maybeFuning(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, 'zhaoyan_sp_funing')) return
    if (general.funingTurn !== state.turnSerial) {
        general.funingTurn = state.turnSerial
        general.funingCount = 0
    }
    if (state.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'zhaoyan_sp_funing'
        && p.targetGeneralIndex === indexOfGeneral(state, general))) return
    askSkill(state, general, 'zhaoyan_sp_funing', '抚宁',
        '摸两张牌，然后弃置X张牌（X为本回合发动次数）', {}, false)
}


/** 同协①：结算完后，其他“协”角色依次跟进一张无距离限制的【杀】 */
function maybeTongxieFollowup(state: GameState, card: Card): void {
    const targetIdx = card.__tongxieTarget
    if (targetIdx === undefined) return
    delete card.__tongxieTarget
    if (!isSlashLikeCard(card)) return
    const userIdx = card.usedByIndex
    if (userIdx === undefined) return
    const user = state.generals[userIdx]
    const target = state.generals[targetIdx]
    if (!user?.alive || !target?.alive || !tongxieMarkActive(state, user)) return
    const ownerIdx = user.tongxieBy
    if (ownerIdx === undefined) return
    const marked = state.generals
        .filter(g => g.alive && g !== user && g.tongxieBy === ownerIdx && tongxieMarkActive(state, g))
    if (marked.length === 0) return
    const active = getActiveGeneral(state) ?? user
    const candidates = seatOrderFrom(state, active, marked)
        .filter(g => virtualSlashTargetIndices(state, g).includes(targetIdx))
        .filter(g => g.hand.some(c => isCardUsableAsAttack(g, c)))
        // 同协①只说「无距离限制」，不说「不计次数」：若该角色正是当前回合角色，出杀次数用完就不能再跟进
        .filter(g => !(state.turnPhase === TurnPhase.ACTION
            && state.activeGeneralIndex === indexOfGeneral(state, g))
            || (state.attackUsedThisTurn ?? 0) < slashQuota(state, g))
        .map(g => state.generals.indexOf(g))
    if (candidates.length === 0) return
    addLog(state, `【${getGeneralName(user)}】的【杀】结算结束，其他“协”角色可依次跟进`)
    queueNextTongxieSlash(state, {
        zhaoyan_tongxie_candidates: candidates,
        zhaoyan_tongxie_candidatePos: 0,
        killTargetIndex: targetIdx,
        userIndex: userIdx,
    })
}


interface TongxieSlashQueue {
    zhaoyan_tongxie_candidates?: number[]
    zhaoyan_tongxie_candidatePos?: number
    killTargetIndex: number
    userIndex: number
}


/** 依次询问下一个“协”角色是否跟进【杀】；全部结束后不再跟进 */
export function queueNextTongxieSlash(state: GameState, ctx: TongxieSlashQueue): void {
    const candidates = ctx.zhaoyan_tongxie_candidates ?? []
    let pos = ctx.zhaoyan_tongxie_candidatePos ?? 0
    const targetIdx = ctx.killTargetIndex
    while (pos < candidates.length) {
        const i = candidates[pos]
        pos += 1
        const g = state.generals[i]
        const target = state.generals[targetIdx]
        if (!g?.alive || !target?.alive || !tongxieMarkActive(state, g)) continue
        if (!virtualSlashTargetIndices(state, g).includes(targetIdx)) continue
        if (!g.hand.some(c => isCardUsableAsAttack(g, c))) continue
        const tgQuotaApplies = state.turnPhase === TurnPhase.ACTION
            && state.activeGeneralIndex === indexOfGeneral(state, g)
        if (tgQuotaApplies && (state.attackUsedThisTurn ?? 0) >= slashQuota(state, g)) continue
        state.pendingResponseQueue.push({
            type: ResponseType.BORROW_SWORD_RESPONSE,
            targetGeneralIndex: i,
            context: {
                skillId: 'zhaoyan_tongxie_slash',
                zhaoyan_tongxie_candidates: candidates,
                zhaoyan_tongxie_candidatePos: pos,
                killTargetIndex: targetIdx,
                userIndex: ctx.userIndex,
            },
        })
        return
    }
}


// ── 彭羕：嚣翻 / 侻失 / 寸目 ─────────────────────────────────

/** 侻失②：点数为 A/J/Q/K */
function isLetterValue(value: number): boolean {
    return value === 1 || value >= 11
}


/** 嚣翻：记录本回合使用过牌的类别 */
export function noteXiaofanCategory(state: GameState, general: GeneralInstance, card: Card): void {
    if (!hasSkill(general, 'pengyang_xiaofan')) return
    if (general.xiaofanTurn !== state.turnSerial) {
        general.xiaofanTurn = state.turnSerial
        general.xiaofanCategories = []
    }
    if (!(general.xiaofanCategories ?? []).includes(card.category)) {
        general.xiaofanCategories = [...(general.xiaofanCategories ?? []), card.category]
    }
}


/** 侻失③：统计本回合“使用伤害牌未造成伤害”的次数 */
export function countTuishiFailures(state: GameState, general: GeneralInstance): number {
    let fails = 0
    for (const id of general.tuishiDmgCards ?? []) {
        const used = findCardAnywhere(state, id) ?? virtualCardRegistry.get(id)
        if (!used?.__tuishiHit) fails++
    }
    general.tuishiFailCount = fails
    general.tuishiFailTurn = state.turnSerial
    return fails
}


/** 侻失③：记录本次使用的伤害牌，第三次未造成伤害后本回合封印嚣翻 */
export function noteTuishiDamageCard(state: GameState, general: GeneralInstance, card: Card): void {
    if (!hasSkill(general, 'pengyang_tuishi') || !isDamageCard(card)) return
    if (general.tuishiFailTurn !== state.turnSerial) {
        general.tuishiFailTurn = state.turnSerial
        general.tuishiDmgCards = []
        general.tuishiFailCount = 0
    }
    if (countTuishiFailures(state, general) >= 3
        && general.xiaofanDisabledTurn !== state.turnSerial) {
        general.xiaofanDisabledTurn = state.turnSerial
        addLog(state, `【${getGeneralName(general)}】【侻失】本回合第三次使用伤害牌未造成伤害，【嚣翻】失效`)
    }
    card.__tuishiPending = true
    card.__tuishiHit = false
    general.tuishiDmgCards = [...(general.tuishiDmgCards ?? []).filter(id => id !== card.id), card.id]
}


/** 侻失②：彭羕使用点数为字母的牌时，令此牌无效并摸一张牌 */
export function maybeTuishiNullify(
    state: GameState,
    general: GeneralInstance,
    card: Card,
    cardIdx: number,
): boolean {
    if (!hasSkill(general, 'pengyang_tuishi') || !isLetterValue(card.value)) return false
    if (cardIdx >= 0) general.hand.splice(cardIdx, 1)
    if (!card.virtual) {
        card.usedTurnSerial = state.turnSerial
        card.usedByIndex = indexOfGeneral(state, general)
        enterDiscardPile(state, card)
    }
    general.cardsUsedThisTurn = (general.cardsUsedThisTurn ?? 0) + 1
    general.usedCardTurnSerial = state.turnSerial
    noteXiaofanCategory(state, general, card)
    noteTuishiDamageCard(state, general, card)
    const drawn = drawForGeneral(state, general, 1)
    general.hand.push(...drawn)
    general.tuishiBuff = true
    addLog(state, `【${getGeneralName(general)}】【侻失】${cardFullName(card)}点数为字母，此牌无效并摸${drawn.length}张牌`)
    return true
}

// 强易 / 丹争 / 反间 / 战决 / 毒武：主动技处理器在实现所在模块求值时自登记
registerSkillHandler('doudizhu_qiangyi', (state, general, data) =>
    runQiangyiSkill(state, general, getGeneralName(general), resolveTargets(state, data)))

registerSkillHandler('zhaoyun_shan_zhendan', (state, general, data) =>
    runZhendanSkill(state, general, data.cardIds ?? [], resolveTargets(state, data)))

registerSkillHandler('zhouyu_jie_fanjian', (state, general, data) =>
    runFanJianSkill(state, general, getGeneralName(general), data.cardIds ?? [], resolveTargets(state, data)))

registerSkillHandler('liuchen_zhanjue', (state, general, data) =>
    runZhanJueSkill(state, general, getGeneralName(general), resolveTargets(state, data)))

registerSkillHandler('zhugeke_duwu', (state, general, data) =>
    runDuwuSkill(state, general, getGeneralName(general), data.cardIds ?? [], resolveTargets(state, data)))

registerSkillHandler('zhugeke_jie_duwu', (state, general, data) =>
    runDuwuJieSkill(state, general, getGeneralName(general), data.cardIds ?? [], resolveTargets(state, data)))

registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'ganning_shen_poxi_pick', resolveGanningShenPoxiPick)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'xushu_jianyan_kind', confirmXushuJianyanKind)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'xushu_jianyan_target', respondXushuJianyanTarget)


