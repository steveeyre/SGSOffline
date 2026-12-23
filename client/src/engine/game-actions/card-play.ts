/**
 * 使用卡牌：使用入口、基本牌 / 锦囊牌 / 装备牌结算，以及结算时点上的技能钩子。
 * 依赖 skill-core 与引擎下层模块，不反向引用 index.ts。
 */


import { GameState, GeneralInstance, Card, TurnPhase, GameMode, ResponseType, PendingResponse, BasicCardName, TrickCardName, TrickType, EquipSlot, CardSuit, Faction, IntentUseSkill, IntentRespond, CardCategory, EquipmentCardName, SkillType, SkillTrigger, isSpireVariant } from 'sgsoffline-shared'
import { addLog, getActiveGeneral, getAttackRange, isSlashLikeCard, noteArmorNullify } from '../game-state'
import { drawCards, ensureDeck } from '../deck'
import { cardDisplayName, cardFullName, isSlashCard, suitSymbol, valueName } from '../card-utils'
import '../card-name-length'
import { getGeneralById, getGeneralName, skillMatches } from '../generals'
import '../position-score'
import { rememberCards } from '../ai-memory'
import '../public-events'
import { randomInt } from '../rng'
import { consumeSkillUse, skillUseBlocked } from '../skill-limit'
import { noteDeckDraws } from '../combat-stats'
import '../general-metrics'
import { resolveTargets } from '../skill-registry'
import { generalHasSkill, skillBlockedReason } from '../skill-state'
import { pendingCtx, PendingContext } from '../pending-context'
import '../legal-actions'
import { pindianStart } from './pindian'
import { runCardUseInterceptHooks } from './card-use-intercept'
import type { MoukuiJingMark } from '../transient-marks'
import type { DamageOpts } from '../damage-opts'
import { pushNegateCheck, type DeferredTrickEffect, type TrickEffectExtra } from '../negate'
import { applyCardNullifiedHooks, applyCardTargetedHooks, applySlashPreHooks } from '../rule-hooks'
import { beginExtraActionPhase, enterDiscardPhaseOrSkip } from '../turn-manager'
import { discardCardsOf, cardCategoryLabel, cardKeepValue, checkTuntian, clearEquipSlot, currentPhaseKey, currentRound, equipCardsOf, expansionCardUseBlocked, generalAttackRange, findCardAnywhere, findCardInHandOrEquip, hasCardInArea, hasSkill, hasWeimu, indexOfGeneral, isHongyanHeart, isUniqueHandMax, isWithinDistanceOne, lowValueCard, markGoude, recoverHp, renjieMarksOf, sameClan, seatOrderFrom, slashQuota, spendRenjie, triggerXiaoji, pushReplacedEquip, virtualCardRegistry, zhanshenEffect, clearZhenyuOnHandBasic, limuNoLimit, slashIgnoresQuota, wenkanNoLimit, wineUsableThisTurn, xianzhenExtraTarget, xianzhenIgnoresArmor, xianzhenNoLimit , hasWushuangSkill, taoqianYixiangBlocksCard, markWineUsed } from './base'
import { fenshiExtraAllowed } from './fenshi-predicates'
import { askChooseTarget, askSkill, chainGeneral, dealDamage, drawForGeneral, expireXushaoJiePassive, loseHp, maybePingjian, maybeShangshi, removeCardFromHandOrEquip, resolvePangtongNiepan, tongxieMarkActive, triggerNishou } from './damage'
import { maybeJieQingxiOnUse } from './caoxiu-skills'
import { runCardUseUnavoidableHooks } from './card-use-unavoidable'
import { askJizhiOnTrickUse, jizhiDrawOnce } from './damage'
import './damage'
import './dying'
import { noteExpansionCardUsed } from './expansion-cards'
import './duel-response'
import { maybeTriggerLeiji } from './judge'
import './dodge-response'
import './auto-execute'
import { handleUseCardImpl, initCardUse } from './card-use'
import { maybeJianlouEquipUse } from './wangjun-shan-skills'
import { maybeCangzhuoNullify, maybeKuangbiUse, maybeMingjieExtraTarget, maybeQinlangSpHaochong, maybeSunjianShanJuelie, maybeZhujunShanFendi, maybeZhujunCuipo } from './wangyun-zu-skills'
import { maybeChendengZhouxuanOnCard, maybeDaqiaoMouLiuli, maybeWenpinShouyu } from './huanjie-skills'
import { askGuanpingSpLongyin } from './guanping-sp-skills'
import { maybeGuanyuMouDuoshouUse, maybeLiujinQixinUse, maybeZhongyuZhidui } from './liujinliupei-skills'
import { applyPindiChain, maybeCaoyingLingrenUse, noteYanyuSlashLost } from './caoying-skills'
import { applyQiangwuOnSlash, maybeMachaoSpZhuiji, maybeShichouResolved, maybeXujingEjian, maybeZhangliaoXingWeifeng, sweepXujingEjianLoss, noteShichouSlash } from './zhanghe-xing-skills'
import { maybeXujingShangyuPass, noteXujingSpCaixiaCardUsed } from './xujing-sp-skills'
import { armorDisabledByWuqian } from './lvbu-shen-skills'
import { maybeHanyong, maybeQiaoduiIncoming, maybeQiaoduiOnUse } from './wutugu-skills'
import { runCardDeclaredHooks, runCardUsedHooks, runSlashTargetsHooks } from './card-used-hooks'
import { noteCardUseTracked } from './card-use-tracker'
import { maybeMiaoxianRedDraw } from './ruanyu-skills'
import './skill-packs-load'
import '../turn-phase-flow'
import { maybeCongfeng, maybeDinganNameUsed } from './xunyu-zu-luxun-skills'
import { addPoisonMark } from './poison-skills'
// 侧效应导入：SP蒋干的「对辩」把拦截钩子挂到 dealDamage 上
// 侧效应导入：卞玥的「庇族」主动技与「无胁」回合结束询问
// 侧效应导入：SP刘备「乘变」的响应处理与延时拼点扣置监听
import './delayed-pindian-start'
import { guanyuSpSlashFree, maybeGuanyuSpWushengResolved } from './guanyu-sp-skills'
import { maybeFuzhenResolved } from './wenyang-sp-skills'
import { huanshiWineBlocked, maybeJiezhuResolved, noteHuanshiSlash } from './zhuji-skills'
import { noteCardTargets, noteTargetedCardRecord } from './target-registry'
import { findFangzongBlock } from './huaman-skills'
import { maybeCezhengUse } from './sunliang-jie-skills'
import { consumeZhuangshiForCard, zhuangshiNoLimitActive, zhuangshiNoRangeActive } from './weiyan-shi-skills'
import { wuyiShibianActive, wuyiShibianCovers } from './wuyi-skills'
import { isRedCard, lechenGonghuEmpowered, zhanghuTongyuanEmpowered } from './lechen-zhanghu-state'
import { maybeJiaodiSlash } from './gongsunzan-mou-skills'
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


/**
 * 检查是否触发雌雄双股剑，如是则 unshift 确认到 pendingResponseQueue。
 *
 * 标准版：对异性角色使用【杀】指定目标后触发。
 * 加强版：不限性别，但只认**非黑色**的【杀】（红桃 / 方块 / 无色）。
 */
export function maybeDoubleSwords(state: GameState, attackerIdx: number, targetIdx: number, card?: Card): void {
    const attacker = state.generals[attackerIdx]
    const target = state.generals[targetIdx]
    if (!attacker || !target) return
    if (attacker.equip.weapon?.name !== EquipmentCardName.DOUBLE_SWORDS) return
    // 武器效果受“限五次”规则约束
    if (skillUseBlocked(state, attacker, 'weapon:double_swords')) return
    const attackerDef = getGeneralById(attacker.generalId)
    const targetDef = getGeneralById(target.generalId)
    const enhanced = state.weaponEnhance === true
    // 加强版：黑色【杀】（♠/♣）不触发；其余不限性别
    if (enhanced && (card?.suit === CardSuit.SPADE || card?.suit === CardSuit.CLUB)) return
    const genderOk = enhanced
        || (attackerDef && targetDef && attackerDef.gender !== targetDef.gender)
    if (genderOk) {
        consumeSkillUse(state, attacker, 'weapon:double_swords')
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: attackerIdx,
            context: {
                skillId: 'equip_double_swords',
                skillName: '雌雄双股剑',
                description: enhanced
                    ? `对【${getGeneralName(target)}】使用的非黑色【杀】，令其弃1张手牌或你摸1张牌`
                    : `对异性【${getGeneralName(target)}】出杀，令其弃1牌或你摸1牌`,
                targetIndex: targetIdx,
            },
        })
    }
}




/** 某阵营存活角色数 */
function aliveFactionCount(state: GameState, faction: Faction): number {
    return state.generals.filter(g => g.alive && g.faction === faction).length
}


/** 敌方阵营 */
function enemyFactionOf(faction: Faction): Faction {
    return faction === Faction.WARM ? Faction.COOL : Faction.WARM
}


/** 武器牌加强：朱雀羽扇使用普通【杀】指定目标后，可令其横置 */
function maybeZhuqueChain(
    state: GameState,
    attacker: GeneralInstance,
    target: GeneralInstance,
    card: Card,
): void {
    if (state.weaponEnhance !== true) return
    if (attacker.equip.weapon?.name !== EquipmentCardName.ZHUQUE_FAN) return
    if ((card.nature ?? 'normal') !== 'normal') return
    if (!target.alive || target.chained) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(attacker),
        context: {
            skillId: 'equip_zhuque_chain',
            skillName: '朱雀羽扇',
            description: `令【${getGeneralName(target)}】横置`,
            zhuqueTargetIndex: state.generals.indexOf(target),
        },
    })
}


// ─────────────────────────────────────────────────────────────
// 平衡版新武将：被动技能工具
// ─────────────────────────────────────────────────────────────
/** 奇制（王基）：使用非装备牌指定目标后，弃非目标角色一张牌，然后其摸一张牌 */
function triggerQizhi(
    state: GameState,
    user: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
): void {
    if (!hasSkill(user, 'wangji_qizhi')) return
    // 界王基的奇制是另一套结算（双向弃置），不能在这里重复询问
    if (hasSkill(user, 'wangji_jie_qizhi')) return
    if (state.activeGeneralIndex !== state.generals.indexOf(user)) return
    if (card.category === CardCategory.EQUIPMENT) return
    const candidates = state.generals
        .map((g, idx) => ({ g, idx }))
        .filter(({ g }) => g.alive && g !== user && !targets.includes(g) &&
            (g.hand.length > 0 || Object.values(g.equip).some(Boolean)))
        .map(({ idx }) => idx)
    if (candidates.length === 0) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(user),
        context: {
            skillId: 'wangji_qizhi',
            skillName: '奇制',
            description: '弃置一名非目标角色的一张牌，然后其摸一张牌',
            wangji_qizhi_candidates: candidates,
        },
    })
    addLog(state, `【${getGeneralName(user)}】可发动【奇制】`)
}


/**
 * 征荣（毌丘俭）：当你使用伤害牌指定目标后，可将其中一名「手牌数不小于你」的目标角色的一张牌
 * 置于你的武将牌上，称为“荣”。
 *
 * 文本没有「出牌阶段」「限一次」「随机」，所以：伤害牌每一次指定目标都能问一次、由毌丘俭选牌。
 */
function triggerZhengrong(
    state: GameState,
    user: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
): void {
    if (!user.alive || !hasSkill(user, 'guanqiujian_zhengrong')) return
    // 伤害牌 = 【杀】类 + 伤害类普通锦囊（与 `isDamageCard` 同口径，本文件底部才导入该函数，故就地判）
    const damageCard = isSlashLikeCard(card) || [
        TrickCardName.DUEL, TrickCardName.BARBARIANS,
        TrickCardName.ARROWS, TrickCardName.FIRE_ATTACK,
    ].includes(card.name as TrickCardName)
    if (!damageCard) return
    const selfHand = user.hand.length
    const selfIdx = state.generals.indexOf(user)
    const candidates = targets
        .map(t => ({ t, i: state.generals.indexOf(t) }))
        .filter(({ t, i }) => t.alive && i !== selfIdx && t.hand.length >= selfHand && hasCardInArea(t))
        .map(({ i }) => i)
    if (candidates.length === 0) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: selfIdx,
        context: {
            skillId: 'guanqiujian_zhengrong',
            skillName: '征荣',
            description: '将一名手牌数不小于你的目标角色的一张牌置于你的武将牌上，称为“荣”',
            candidateIndices: candidates,
        },
    })
    addLog(state, `【${getGeneralName(user)}】可发动【征荣】`)
}


/** 图射（刘焉）：使用非装备牌指定目标后，若你没有基本牌，可摸X张牌（X为此牌目标数） */
function triggerTushe(
    state: GameState,
    user: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
): void {
    if (!user.alive || !hasSkill(user, 'liuyan_tushe')) return
    if (card.category === CardCategory.EQUIPMENT) return
    if (targets.length === 0) return
    if (user.hand.some(c => c.category === CardCategory.BASIC)) return
    const count = targets.filter(t => t.alive).length
    if (count <= 0) return
    askSkill(state, user, 'liuyan_tushe', '图射',
        `你没有基本牌：摸${count}张牌`, { liuyan_tushe_count: count })
    addLog(state, `【${getGeneralName(user)}】可发动【图射】`)
}


/** 良助（SP孙尚香）：一名角色于其出牌阶段回复体力后，可选择摸1或令其摸2 */
export function triggerLiangzhu(state: GameState, healer: GeneralInstance): void {
    if (state.turnPhase !== TurnPhase.ACTION) return
    if (state.activeGeneralIndex !== state.generals.indexOf(healer)) return
    for (const sp of state.generals) {
        if (!sp.alive) continue
        if (!hasSkill(sp, 'sp_sunshangxiang_liangzhu')) continue
        // 回复体力的就是 SP 孙尚香本人时同样发动，此时两项都是给自己摸牌
        const selfHeal = sp === healer
        const healerName = getGeneralName(healer)
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(sp),
            context: {
                skillId: 'sp_sunshangxiang_liangzhu',
                skillName: '良助',
                description: selfHeal
                    ? '选择一项：摸一张牌，或摸两张牌'
                    : `选择一项：自己摸一张牌，或令【${healerName}】摸两张牌`,
                sp_sunshangxiang_liangzhu_healerIndex: state.generals.indexOf(healer),
                options: [
                    { action: 'self', label: selfHeal ? '摸一张牌' : '自己摸一张牌' },
                    { action: 'target', label: selfHeal ? '摸两张牌' : `令【${healerName}】摸两张牌` },
                ],
            },
        })
        addLog(state, `【${getGeneralName(sp)}】可发动【良助】`)
    }
}


/** 谦逊（界陆逊）：成为唯一目标的普通锦囊时，可选择将所有手牌置于武将牌上 */
export function maybeQianxun(state: GameState, target: GeneralInstance): void {
    if (!hasSkill(target, 'luxun_jie_qianxun')) return
    if (target.hand.length === 0) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(target),
        context: {
            skillId: 'luxun_jie_qianxun',
            skillName: '谦逊',
            description: '将所有手牌置于武将牌上，于当前回合结束时获得',
        },
    })
    addLog(state, `【${getGeneralName(target)}】可发动【谦逊】`)
}


/** 谦雅（孙乾）：成为【杀】或锦囊牌目标后，可将任意张牌交给一名其他角色
 *  界版（sunqian_jie_qianya）文本只对锦囊，成为【杀】目标时不触发，故由 fromSlash 关掉。 */
export function maybeQianya(state: GameState, target: GeneralInstance, fromSlash = false): void {
    if (fromSlash && target.generalId === 'sunqian_jie') return
    if (!hasSkill(target, 'sunqian_qianya')) return
    if (target.hand.length === 0 && !Object.values(target.equip).some(Boolean)) return
    const candidates = state.generals
        .map((g, idx) => ({ g, idx }))
        .filter(({ g }) => g.alive && g !== target)
        .map(({ idx }) => idx)
    if (candidates.length === 0) return
    // 谦雅在锦囊结算之前询问，必须插到队首，否则拆牌/顺牌的选牌先结算
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(target),
        context: {
            skillId: 'sunqian_qianya',
            skillName: '谦雅',
            description: '将任意张牌交给一名其他角色',
            candidateIndices: candidates,
        },
    })
    addLog(state, `【${getGeneralName(target)}】可发动【谦雅】`)
}


/** 随机获得目标区域里的一张牌（制蛮 / 恩怨 / 邀名等） */
export function gainRandomCardFrom(
    state: GameState,
    picker: GeneralInstance,
    victim: GeneralInstance,
): Card | undefined {
    const options: { card: Card; take: () => void }[] = []
    for (const card of victim.hand) {
        options.push({ card, take: () => { const i = victim.hand.indexOf(card); if (i >= 0) victim.hand.splice(i, 1) } })
    }
    for (const slot of Object.values(EquipSlot)) {
        const card = victim.equip[slot]
        if (!card) continue
        options.push({ card, take: () => { clearEquipSlot(state, victim, slot); triggerXiaoji(state, victim) } })
    }
    if (victim.judgeZone.length > 0) {
        const card = victim.judgeZone[victim.judgeZone.length - 1]
        options.push({ card, take: () => { victim.judgeZone.splice(victim.judgeZone.lastIndexOf(card), 1) } })
    }
    if (options.length === 0) return undefined
    const pick = options[randomInt(options.length)]
    pick.take()
    checkTuntian(state, victim)
    picker.hand.push(pick.card)
    triggerFenji(state, victim, picker)
    return pick.card
}


/** 按 id 从目标区域拿走一张牌（督粮等“获得其一张牌”由发动者选择） */
export function gainCardByIdFrom(
    state: GameState,
    picker: GeneralInstance,
    victim: GeneralInstance,
    cardId: string,
): Card | undefined {
    const hi = victim.hand.findIndex(c => c.id === cardId)
    if (hi >= 0) {
        const card = victim.hand.splice(hi, 1)[0]
        checkTuntian(state, victim)
        picker.hand.push(card)
        triggerFenji(state, victim, picker)
        return card
    }
    for (const slot of Object.values(EquipSlot)) {
        if (victim.equip[slot]?.id === cardId) {
            const card = clearEquipSlot(state, victim, slot)!
            triggerXiaoji(state, victim)
            checkTuntian(state, victim)
            picker.hand.push(card)
            triggerFenji(state, victim, picker)
            return card
        }
    }
    const ji = victim.judgeZone.findIndex(c => c.id === cardId)
    if (ji >= 0) {
        const card = victim.judgeZone.splice(ji, 1)[0]
        picker.hand.push(card)
        triggerFenji(state, victim, picker)
        return card
    }
    return undefined
}


/**
 * 距离不足的提示：把距离拆成“基础 + 各项修正”，
 * 玩家能直接看出 -1 马生效了多少、又是哪一项把距离加了回来。
 */
export function distanceTooFarText(
    name: string,
    info: { distance: number; baseDistance: number; range: number; modifiers?: { label: string; value: number }[] },
): string {
    const mods = info.modifiers ?? []
    const detail = mods.length > 0
        ? `基础${info.baseDistance}，${mods.map(m => `${m.label}${m.value > 0 ? '+' : ''}${m.value}`).join('，')}`
        : `基础${info.baseDistance}`
    return `【${name}】距离太远（距离${info.distance}（${detail}），攻击范围${info.range}）`
}


/** 依据【杀】的牌面生成伤害参数（属性杀性质 / 藤甲 / 青釭剑） */
export function slashDamageOpts(attacker: GeneralInstance | null, attackCard?: Card, enhanced = false): DamageOpts {
    // 武器牌加强：朱雀羽扇将普通【杀】视为【火杀】
    const fanFire = enhanced && attacker?.equip.weapon?.name === EquipmentCardName.ZHUQUE_FAN
        && (attackCard?.name === BasicCardName.ATTACK || !attackCard)
    // 视为使用【杀】只写 nature、牌名仍是 attack，因此性质优先看 nature
    const nature: 'normal' | 'fire' | 'thunder' = fanFire ? 'fire'
        : attackCard?.nature === 'fire' || attackCard?.name === BasicCardName.FIRE_SLASH ? 'fire'
            : attackCard?.nature === 'thunder' || attackCard?.name === BasicCardName.THUNDER_SLASH ? 'thunder'
                : 'normal'
    const ignoresArmor = attacker?.equip.weapon?.name === EquipmentCardName.QINGGANG_SWORD
        || attackCard?.ignoreArmor === true
        // 忠义（关羽）：武将有“忠义”牌时使用【杀】无视目标防具
        || (attacker?.zhongyiCards?.length ?? 0) > 0
    return { nature, fromSlash: true, ignoresArmor, ...(attackCard?.noDamageSource ? { noDamageSource: true } : {}) }
}


/** 却敌（文鸯）：使用【杀】或【决斗】指定唯一目标后，询问是否获得手牌 / 弃基本牌加伤 */
export function maybeWenyangQuedi(
    state: GameState,
    general: GeneralInstance,
    cardId: string | undefined,
    target: GeneralInstance | undefined,
    kind: 'slash' | 'duel',
): void {
    if (!hasSkill(general, 'wenyang_quedi')) return
    if (!target || target === general || !target.alive) return
    if (general.quediTurn !== state.turnSerial) {
        general.quediTurn = state.turnSerial
        general.quediCount = 0
        general.quediExtra = 0
    }
    const limit = 1 + (general.quediExtra ?? 0)
    if ((general.quediCount ?? 0) >= limit) return
    const canGain = target.hand.length > 0
    const canBonus = !!cardId && general.hand.some(c => c.category === CardCategory.BASIC)
    if (!canGain && !canBonus) return
    const options = [
        ...(canGain ? [{ action: 'gain', label: '获得其一张手牌' }] : []),
        ...(canBonus ? [{ action: 'bonus', label: '弃一张基本牌，令此牌伤害+1' }] : []),
        ...(canGain && canBonus
            ? [{ action: 'both', label: '背水：执行两项，减1点体力上限' }]
            : []),
    ]
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'wenyang_quedi',
            skillName: '却敌',
            description: `${kind === 'duel' ? '【决斗】' : '【杀】'}的目标为【${getGeneralName(target)}】`,
            options,
            wenyang_quedi_targetIndex: indexOfGeneral(state, target),
            wenyang_quedi_cardId: cardId,
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【却敌】`)
}


/**
 * 周旋（SP张郃）：当你使用牌后，若你有“旋”，摸 X 张牌并移去一张“旋”。
 * X 为“旋”的数量；若你的手牌数为全场唯一最多，X 改为 1。
 */
function maybeZhouxuanDraw(state: GameState, general: GeneralInstance): void {
    if (!hasSkill(general, 'zhanghe_sp_zhouxuan')) return
    const pile = general.generalPile?.length ?? 0
    if (pile <= 0) return
    const x = isUniqueHandMax(state, general) ? 1 : pile
    const drawn = drawForGeneral(state, general, x)
    general.hand.push(...drawn)
    const removed = general.generalPile!.shift()!
    state.discard.push(removed)
    addLog(state, `【${getGeneralName(general)}】发动【周旋】，摸${drawn.length}张牌，移去一张“旋”（剩${general.generalPile!.length}张）`)
}


/** 百出可记录的普通锦囊牌名池 */
const BAICHU_TRICK_NAMES: string[] = [
    TrickCardName.DRAW_TWO, TrickCardName.DISMANTLE, TrickCardName.STEAL, TrickCardName.DUEL,
    TrickCardName.BARBARIANS, TrickCardName.ARROWS, TrickCardName.PEACH_GARDEN, TrickCardName.HARVEST,
    TrickCardName.BORROW_SWORD, TrickCardName.OVERINDULGENCE, TrickCardName.SUPPLY_SHORTAGE,
    TrickCardName.FIRE_ATTACK, TrickCardName.IRON_CHAIN,
]


/** 蹈节不覆盖的“伤害类”普通锦囊 */
const DAOJIE_DAMAGE_TRICKS: string[] = [
    TrickCardName.DUEL, TrickCardName.BARBARIANS, TrickCardName.ARROWS, TrickCardName.FIRE_ATTACK,
]


/**
 * 百出（族荀攸）：锁定技。记录“花色+类别”组合并顺带记录一张普通锦囊牌名；
 * 组合重复时本轮视为拥有【奇策】；若使用的牌正是已记录的牌名，可摸一张或回复1点体力。
 */
function maybeBaichu(state: GameState, general: GeneralInstance, card: Card): void {
    if (!hasSkill(general, 'xunyou_zu_baichu')) return
    // 本轮结束：清掉百出授予的【奇策】
    if (general.baichuQiceRound !== undefined && general.baichuQiceRound !== currentRound(state)) {
        general.acquiredSkills = (general.acquiredSkills ?? []).filter(s => s !== 'xunyou_zu_qice')
        general.baichuQiceRound = undefined
    }
    const combos = general.baichuCombos ?? []
    const comboKey = `${card.suit}:${card.category}`
    if (!combos.includes(comboKey)) {
        general.baichuCombos = [...combos, comboKey]
        const names = general.baichuNames ?? []
        const pool = BAICHU_TRICK_NAMES.filter(n => !names.includes(n))
        if (pool.length > 0) {
            // 记录顺序按“现用现记”：先记手里已有的锦囊，其次无中生有/顺手等核心牌
            const inHand = pool.filter(n => general.hand.some(c => String(c.name) === n))
            const priority: string[] = [
                TrickCardName.DRAW_TWO, TrickCardName.STEAL, TrickCardName.DISMANTLE,
                TrickCardName.IRON_CHAIN, TrickCardName.PEACH_GARDEN, TrickCardName.HARVEST,
                TrickCardName.BORROW_SWORD, TrickCardName.SUPPLY_SHORTAGE,
                TrickCardName.OVERINDULGENCE, TrickCardName.DUEL,
                TrickCardName.BARBARIANS, TrickCardName.ARROWS, TrickCardName.FIRE_ATTACK,
            ]
            const ordered = [
                ...inHand,
                ...priority.filter(n => pool.includes(n) && !inHand.includes(n)),
            ]
            const picked = ordered[0] ?? pool[0]
            general.baichuNames = [...names, picked]
            addLog(state, `【${getGeneralName(general)}】【百出】记录“${suitSymbol(card.suit)}${cardCategoryLabel(card.category)}”，并记录锦囊牌名${cardDisplayName({ name: picked } as Card)}`)
        }
    } else if (!(general.acquiredSkills ?? []).includes('xunyou_zu_qice')) {
        general.acquiredSkills = [...(general.acquiredSkills ?? []), 'xunyou_zu_qice']
        general.baichuQiceRound = currentRound(state)
        addLog(state, `【${getGeneralName(general)}】【百出】本轮视为拥有【奇策】`)
    }
    if (!(general.baichuNames ?? []).includes(String(card.name))) return
    // 锁定技的收益项：摸一张牌或回复1点体力（二选一，由玩家/AI 决定）
    askSkill(state, general, 'xunyou_zu_baichu_choice', '百出',
        '摸一张牌或回复1点体力',
        {
            options: [
                { action: 'draw', label: '摸一张牌' },
                { action: 'heal', label: '回复1点体力' },
            ],
        },
        false)
}


/**
 * 蹈节（族荀攸 / 族荀采 / 族荀谌）：锁定技，每回合第一次使用非伤害普通锦囊牌结算结束后，
 * 选择失去1点体力或失去一个锁定技，然后令一名同族角色获得此牌。
 */
function maybeDaojie(state: GameState, general: GeneralInstance, card: Card): void {
    const daoJieSkill = (getGeneralById(general.generalId)?.skills ?? [])
        .find(s => s.id.endsWith('_daojie') && hasSkill(general, s.id))
    if (!daoJieSkill) return
    if (card.category !== CardCategory.TRICK || card.trickType !== TrickType.INSTANT) return
    if (DAOJIE_DAMAGE_TRICKS.includes(String(card.name))) return
    if (general.daojieTurn === state.turnSerial) return
    general.daojieTurn = state.turnSerial
    const lockedSkills = (getGeneralById(general.generalId)?.skills ?? [])
        .filter(s => s.type === SkillType.LOCKED
            && !(general.lostSkills ?? []).some(id => skillMatches(general.generalId, id, s.id)))
    // 蹈节是宗族技：优先放弃【蹈节】自身，而不是【百出】这类核心锁定技
    const daoJieSelf = lockedSkills.find(s => s.id === daoJieSkill.id)
    const otherLocked = lockedSkills.filter(s => s.id !== daoJieSkill.id)
    const loseSkillTarget = daoJieSelf ?? otherLocked[0]
    const options = [{ action: 'loseHp', label: '失去1点体力' }]
    if (loseSkillTarget) {
        options.push({ action: 'loseSkill', label: `失去锁定技【${loseSkillTarget.name}】` })
    }
    askSkill(state, general, daoJieSkill.id, daoJieSkill.name,
        '选择一项（通常放弃【蹈节】或失去1点体力），然后令一名同族角色获得此牌',
        { options, mandatory: true, daojieCardId: card.id, daojieLockedSkillId: loseSkillTarget?.id },
        false)
}


/** 点盏（族荀采）：每轮首次使用一种花色的牌后，横置其唯一目标并重铸该花色手牌 */
function maybeDianzhan(state: GameState, general: GeneralInstance, card: Card, targetIndices: number[]): void {
    if (!hasSkill(general, 'xuncai_zu_dianzhan')) return
    if (!card.suit) return
    const round = currentRound(state)
    if (general.dianzhanRound !== round) {
        general.dianzhanRound = round
        general.dianzhanSuits = []
    }
    const suits = general.dianzhanSuits ?? []
    if (suits.includes(card.suit)) return
    general.dianzhanSuits = [...suits, card.suit]
    const name = getGeneralName(general)
    // ①横置此牌的唯一目标（没有唯一目标时该项无法执行，后续也不额外摸牌）
    let chainedTarget = false
    if (targetIndices.length === 1) {
        const only = state.generals[targetIndices[0]]
        if (only?.alive) {
            chainedTarget = true
            chainGeneral(state, only, '点盏')
        }
    }
    // ②重铸此花色的所有手牌
    const recast = general.hand.filter(c => c.suit === card.suit)
    if (recast.length > 0) {
        general.hand = general.hand.filter(c => c.suit !== card.suit)
        discardCardsOf(state, general, recast)
        const drawn = drawForGeneral(state, general, recast.length)
        general.hand.push(...drawn)
    }
    addLog(state, `【${name}】【点盏】本轮首次使用${suitSymbol(card.suit)}花色牌，` +
        `${chainedTarget ? '横置其唯一目标' : '无唯一目标'}，重铸${recast.length}张手牌`)
    // ③两项均执行后摸一张
    if (chainedTarget) {
        const bonus = drawForGeneral(state, general, 1)
        general.hand.push(...bonus)
        addLog(state, `【${name}】【点盏】执行完所有项，摸${bonus.length}张牌`)
    }
}


/** 三恇（族荀谌）：每轮首次使用一种类别的牌后，令一名其他角色交牌并获得此牌 */
function maybeSankuang(state: GameState, general: GeneralInstance, card: Card): void {
    if (!hasSkill(general, 'xunchen_zu_sankuang')) return
    const round = currentRound(state)
    if (general.sankuangRound !== round) {
        general.sankuangRound = round
        general.sankuangCategories = []
    }
    const cats = general.sankuangCategories ?? []
    if (cats.includes(card.category)) return
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && g !== general)
        .map(({ i }) => i)
    if (candidates.length === 0) return
    general.sankuangCategories = [...cats, card.category]
    askChooseTarget(state, general, 'xunchen_zu_sankuang_target', '三恇',
        `选择一名其他角色：其交给你至少X张牌（X为其满足的条件数），并获得你使用的${cardCategoryLabel(card.category)}`,
        candidates, { xunchen_zu_sankuang_cardId: card.id })
    addLog(state, `【${getGeneralName(general)}】【三恇】本轮首次使用${cardCategoryLabel(card.category)}，令一名其他角色交牌`)
}


// ── 渐专 / 返势 / 覆斗（谋曹爽）────────────────────────────────

/** 渐专四个选项的文案（下标即为选项编号） */
export const JIANZHUAN_LABELS: Record<number, string> = {
    1: '令一名角色弃置X张牌',
    2: '摸X张牌',
    3: '重铸X张牌',
    4: '弃置X张牌',
}


/** 渐专（谋曹爽）：本阶段还可选择的选项（1~4，已用/已删除的不再列出） */
export function jianzhuanAvailableOptions(general: GeneralInstance): number[] {
    const removed = general.jianzhuanRemovedOptions ?? []
    const used = general.jianzhuanUsedOptions ?? []
    return [1, 2, 3, 4].filter(o => !removed.includes(o) && !used.includes(o))
}


/**
 * 渐专（谋曹爽）：锁定技，出牌阶段每项各限一次，当你使用牌时选择一项执行，
 * X 为本阶段发动次数（第一次为 1，依次递增）。
 */
function maybeJianzhuan(state: GameState, general: GeneralInstance): void {
    if (!hasSkill(general, 'caoshuang_mou_jianzhuan')) return
    if (state.turnPhase !== TurnPhase.ACTION) return
    if (state.activeGeneralIndex !== indexOfGeneral(state, general)) return
    const phaseKey = currentPhaseKey(state)
    if (general.jianzhuanPhaseKey !== phaseKey) {
        general.jianzhuanPhaseKey = phaseKey
        general.jianzhuanCount = 0
        general.jianzhuanUsedOptions = []
    }
    const available = jianzhuanAvailableOptions(general)
    if (available.length === 0) return
    const x = (general.jianzhuanCount ?? 0) + 1
    askSkill(state, general, 'caoshuang_mou_jianzhuan', '渐专',
        `本阶段第${x}次发动：选择一项执行（X=${x}）`,
        {
            mandatory: true,
            options: available.map(o => ({
                action: `jianzhuan_${o}`,
                label: `${JIANZHUAN_LABELS[o]}（X=${x}）`,
            })),
            caoshuang_mou_jianzhuan_activateCount: x,
        },
        false)
}


/**
 * 覆斗（谋曹爽）：当你使用黑色/红色牌指定其他角色为唯一目标后，
 * 若其已对你造成过伤害 / 未对你造成过伤害，你可以与其各失去 1 点体力 / 各摸一张牌。
 */
function maybeFudou(
    state: GameState,
    general: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
): void {
    if (!hasSkill(general, 'caoshuang_mou_fudou')) return
    if (targets.length !== 1) return
    const target = targets[0]
    if (!target || target === general || !target.alive) return
    // 只认红/黑：无花色的虚拟牌不触发
    const suit = card.suit
    if (suit !== CardSuit.HEART && suit !== CardSuit.DIAMOND
        && suit !== CardSuit.SPADE && suit !== CardSuit.CLUB) return
    const isRed = suit === CardSuit.HEART || suit === CardSuit.DIAMOND
    const damaged = (general.fudouDamagedBy ?? []).includes(indexOfGeneral(state, target))
    // 红色 + 未伤害过 → 各摸一张；黑色 + 已伤害过 → 各失去1点体力；其余情况不触发
    if (isRed === damaged) return
    askSkill(state, general, 'caoshuang_mou_fudou', '覆斗',
        isRed
            ? `【${getGeneralName(target)}】未对你造成过伤害：你与其各摸一张牌`
            : `【${getGeneralName(target)}】已对你造成过伤害：你与其各失去1点体力`,
        {
            options: [{ action: 'confirm', label: '发动【覆斗】' }],
            caoshuang_mou_fudou_targetIndex: indexOfGeneral(state, target),
            caoshuang_mou_fudou_mode: isRed ? 'draw' : 'loseHp',
        })
}


/** 极略·集智（神司马懿）：使用非转化的锦囊牌结算结束后，可移去 1 枚“忍”摸一张牌 */
function maybeJilueJizhi(state: GameState, general: GeneralInstance, card: Card): void {
    if (!hasSkill(general, 'simayi_shen_jizhi')) return
    if (card.category !== CardCategory.TRICK) return
    if (card.virtual) return
    if (renjieMarksOf(general) <= 0) return
    askSkill(state, general, 'simayi_shen_jizhi', '极略·集智',
        '移去1枚“忍”，摸一张牌',
        { options: [{ action: 'jizhi', label: '移去1枚“忍”并摸一张牌' }] }, false)
}


/**
 * 等力（高览）：使用【杀】指定目标时 / 成为其他角色【杀】的目标时，
 * 若双方体力值相等，可摸一张牌。两个时机逐目标询问。
 */
function maybeDengliTriggers(
    state: GameState,
    attacker: GeneralInstance,
    targets: GeneralInstance[],
): void {
    const attackerIdx = indexOfGeneral(state, attacker)
    for (const target of targets) {
        if (!target || target === attacker || !target.alive) continue
        if (target.hp !== attacker.hp) continue
        const targetIdx = indexOfGeneral(state, target)
        // 使用【杀】的一方
        if (hasSkill(attacker, 'gaolan_dengli')) {
            askSkill(state, attacker, 'gaolan_dengli', '等力',
                `你与【${getGeneralName(target)}】体力值相等（${attacker.hp}）：摸一张牌`,
                { dengliTargetIndex: targetIdx, dengliFromSlash: true })
        }
        // 成为【杀】目标的一方
        if (hasSkill(target, 'gaolan_dengli')) {
            askSkill(state, target, 'gaolan_dengli', '等力',
                `你成为【${getGeneralName(attacker)}】的【杀】目标，双方体力值相等（${target.hp}）：摸一张牌`,
                { dengliTargetIndex: attackerIdx, dengliAsTarget: true })
        }
    }
}


// ─────────────────────────────────────────────────────────────
// 使用卡牌
// ─────────────────────────────────────────────────────────────

/**
 * 使用牌的结算派发（抽出：求援等“指定目标后”技能会延迟到这里）
 */
/**
 * 狭策（SP陈宫）：本阶段唯一的那张手牌额外结算两次。
 *
 * 额外结算是“同一张牌再结算”，不能再走一次用牌校验（杀次数 / 距离 / 手牌移除），
 * 所以用 cardIdx = -1，杀走 skipAttackLimit 的复用入口。
 * 普通用牌由 dispatchCardUse 调用；武圣 / 龙怒 / 朱雀羽扇这类转化牌的分支直接调
 * handleBasicCard，由 initCardUse 传进去的包装函数补一次。
 */
export function maybeXiaceExtraResolve(
    state: GameState,
    general: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
    extra?: Record<string, unknown>,
): void {
    const times = xiaceExtraTimes(state, general, card, extra)
    if (times <= 0) return
    addLog(state, `【${getGeneralName(general)}】【狭策】：${cardDisplayName(card)}额外结算${times}次`)
    const repeat = { ...(extra ?? {}), __xiaceRepeat: true }
    const slash = card.category === CardCategory.BASIC && isSlashLikeCard(card)
    for (let i = 0; i < times; i += 1) {
        if (slash) {
            handleSlashUse(state, general, card, -1, targets, false, { skipAttackLimit: true })
        } else if (card.category === CardCategory.BASIC) {
            handleBasicCard(state, general, card, -1, targets)
        } else {
            handleTrickCard(state, general, card, -1, targets, repeat)
        }
    }
}


export function dispatchCardUse(
    state: GameState,
    general: GeneralInstance,
    card: Card,
    cardIdx: number,
    targets: GeneralInstance[],
    extra?: Record<string, unknown>,
): { error: string } | void {
    // 会盟 / 雄望：在一切结算与手牌移除之前接管（接管方负责带标记重新进入本函数）
    if (runCardUseInterceptHooks(state, general, card, cardIdx, targets, extra)) return
    // 集智（黄月英）：使用普通锦囊时先问是否摸一张。
    // 询问压在所有「使用牌时」触发之前并直接返回，答完重新进入本函数：
    // 这样前置触发不会跑第二遍，摸牌也仍在本次锦囊的无懈窗口之前。
    if (!extra?.__jizhiResume && cardIdx >= 0 && card.trickType === TrickType.INSTANT
        && hasSkill(general, 'huangyueying_jizhi')
        && (general.generalId !== 'huangyueying_jie' || !card.virtual)
        && state.deck.length > 0) {
        askJizhiOnTrickUse(state, general, card, targets, extra)
        return
    }
    // 侻失（彭羕）：使用点数为字母的牌时，令此牌无效并摸一张牌
    if (maybeTuishiNullify(state, general, card, cardIdx)) return
    // 结算前队列长度：卡片自身产生的询问都排在它之后，
    // “指定目标后”的技能（佐定）要插回这里，先于牌的结算询问
    const queueBase = state.pendingResponseQueue.length
    // 蒺藜（沙摩柯）按“使用这张牌时”的攻击范围判断第 X 张：装备牌结算后武器已经换掉，
    // 若那时再取范围，装备麒麟弓（范围5）这类牌会把自己这次触发算到新范围上
    const attackRangeBeforeUse = generalAttackRange(state, general)
    // 中流（族王凌）：「此牌不为同族角色的手牌」指的是这次用牌没有消耗同族角色的手牌，
    // 驳龙等视为使用的虚拟牌不满足，因此在这里按实体牌是否还在同族手牌里判定
    const usedFromClanHand = state.generals.some((g) => g.alive && sameClan(g, general)
        && g.hand.some((c) => c.id === card.id))
    // 藏拙（界卧龙诸葛）：其他角色使用记录的牌名时，令此牌无效
    if (maybeCangzhuoNullify(state, general, card)) return
    // 摧破 / 分敌：使用牌时（伤害结算前）
    maybeZhujunCuipo(state, general, card)
    maybeChendengZhouxuanOnCard(state, general, card)
    maybeGuanyuMouDuoshouUse(state, general, card)
    maybeLiujinQixinUse(state, general, card)
    maybeZhongyuZhidui(state, general, card)
    // 铭戒（族王允）：使用牌可以额外选择被标记的角色为目标
    maybeMingjieExtraTarget(state, general, targets)
    // 芳踪（花鬘）：伤害类牌不能指定攻击范围内（含己）的角色，结算层与候选层同一判据
    const fangzongBlock = findFangzongBlock(state, general, card, targets)
    if (fangzongBlock) return { error: fangzongBlock }
    // 毅重②（界于禁）/ 问计（刘琦）：使此牌不能被响应的判定由技能包登记在钩子里
    runCardUseUnavoidableHooks(state, general, card, targets)
    // 共护（乐綝）/ 同援（张虎）最终增益：红色基本牌 / 红色普通锦囊不能被响应
    if (isRedCard(card)) {
        if (card.category === CardCategory.BASIC && lechenGonghuEmpowered(general)) {
            card.unavoidable = true
            addLog(state, `【${getGeneralName(general)}】【共护】此红色基本牌不能被响应`)
        } else if (card.category === CardCategory.TRICK && card.trickType === TrickType.INSTANT
            && zhanghuTongyuanEmpowered(general)) {
            card.unavoidable = true
            addLog(state, `【${getGeneralName(general)}】【同援】此红色普通锦囊不能被响应`)
        }
    }
    // 剿狄②（谋公孙瓒）：【杀】唯一目标时按双方攻击范围比较
    maybeJiaodiSlash(state, general, card, targets, extra)
    // 掣政①（界孙亮）：对攻击范围不含自己的角色使用牌时弃一张
    maybeCezhengUse(state, general, card, targets)
    // 行图（裴秀）：必须在【杀】的次数校验（handleBasicCard → handleSlashUse）之前判定，
    // 否则「此牌不计入次数限制」永远来不及生效（原实现只写日志、从不给 xingtuFreeCardId 赋值）
    if (hasSkill(general, 'peixiu_xingtu') && card.value > 0) {
        const xingtuPrev = general.xingtuLastPoint
        if (xingtuPrev !== undefined && xingtuPrev > 0) {
            const xingtuDivisor = xingtuPrev % card.value === 0
            const xingtuMultiple = card.value % xingtuPrev === 0
            if (!xingtuDivisor && xingtuMultiple) general.xingtuFreeCardId = card.id
        }
    }
    let outcome: { error: string } | void
    // 义襄②（陶谦）：其他角色本阶段使用的第二张黑色牌对陶谦无效
    if (targets.some(t => taoqianYixiangBlocksCard(state, general, card, t))) {
        const filtered = targets.filter(t => !taoqianYixiangBlocksCard(state, general, card, t))
        for (const t of targets) {
            if (filtered.includes(t)) continue
            addLog(state, `【${getGeneralName(t)}】【义襄】使${cardFullName(card)}对其无效`)
        }
        targets = filtered
        if (targets.length === 0) {
            // 所有目标都被【义襄】判为无效：这张牌仍算「已使用」，只是不对任何人结算。
            // 必须把离手 / 进弃牌堆 / 本阶段用牌数（noteExpansionCardUsed 里 cardsUsedPhaseCount +1）都走完：
            // 以前只加 cardsUsedThisTurn 就 return，手牌没离手、阶段计数不涨，
            // 「本阶段第二张黑牌」的判据永远成立 → 同一张黑牌被无限重打（种子 2797 卡死）。
            if (cardIdx >= 0) general.hand.splice(cardIdx, 1)
            if (!card.virtual) {
                card.usedTurnSerial = state.turnSerial
                card.usedByIndex = indexOfGeneral(state, general)
                state.discard.push(card)
            }
            general.cardsUsedThisTurn = (general.cardsUsedThisTurn ?? 0) + 1
            general.usedCardTurnSerial = state.turnSerial
            noteExpansionCardUsed(state, general, card, [], attackRangeBeforeUse, false, usedFromClanHand)
            return
        }
    }
    card.resolvedTargetIndices = targets.map(t => indexOfGeneral(state, t))
    card.usedFromHand = cardIdx >= 0
    if (card.category === CardCategory.BASIC) {
        outcome = handleBasicCard(state, general, card, cardIdx, targets)
        // 分敌（闪朱儁）：必须排在目标的【闪】询问之前（展示后才决定能否用【闪】），
        // 因此放在用牌结算之后入队，靠 unshift 挤到最前
        if (!(outcome && 'error' in outcome)) maybeZhujunShanFendi(state, general, card, targets)
        // 绝烈（闪孙坚）：同为「使用【杀】指定目标后」，但【杀】自身的【闪】询问是 unshift 入队的，
        // 若在 handleBasicCard 之前询问，会被【闪】询问挤到后面（先结算【杀】再问【绝烈】）。
        // 因此同样放在结算之后入队，靠 unshift 排在【闪】询问之前。
        if (!(outcome && 'error' in outcome)) maybeSunjianShanJuelie(state, general, card, targets)
    } else if (card.category === CardCategory.TRICK) {
        outcome = handleTrickCard(state, general, card, cardIdx, targets, extra)
    } else if (card.category === CardCategory.EQUIPMENT) {
        outcome = handleEquipCard(state, general, card, cardIdx)
    } else {
        return
    }

    // 使用失败（校验报错）不计入“上一张使用的牌”
    if (outcome && 'error' in outcome) return outcome
    // 舰楼①（闪王濬）：使用装备牌时摸一张
    if (card.category === CardCategory.EQUIPMENT) maybeJianlouEquipUse(state, general)
    // 妙弦①（阮瑀）：使用最后一张红色手牌后摸一张
    maybeMiaoxianRedDraw(state, general, card, cardIdx)
    // ── 上一张牌的使用者（李婉【联对】/ 势陈群【法恩】）
    const prevCardUserIndex = state.lastCardUserIndex
    state.lastCardUserIndex = indexOfGeneral(state, general)
    // 刘繇【狭局】：记下「上一名使用回复牌 / 伤害牌的角色」
    noteCardUseTracked(state, general, card)
    // 法恩（势陈群）：本回合下一张牌被使用时，使用者额外执行另一项
    applyChenqunShiFaenExtra(state, general)
    maybeLiwanLiandui(state, general, prevCardUserIndex)
    maybeChenqunShiFaen(state, general, prevCardUserIndex)
    // 群体锦囊的目标要在 handleTrickCard 里展开，由那里补记，避免这里用空目标集覆盖“上一张牌”
    if (!isAoeTrickCard(card)) {
        // 謇谔①（陆凯）：被其牌生效的角色本回合不能再抵消牌
        markJianETargets(state, general, card, targets)
        // 耽意（郤正）：与此前使用的上一张牌有相同目标时摸牌
        maybeDanyi(state, general, targets)
    }
    general.cardsUsedThisTurn = (general.cardsUsedThisTurn ?? 0) + 1
    // 才瑕（SP许靖）：累计使用牌后恢复
    noteXujingSpCaixiaCardUsed(general)
    // 见机（族王广）：记录本回合使用过牌 / 成为【杀】或【决斗】目标的角色
    general.usedCardTurnSerial = state.turnSerial
    // 嚣翻（彭羕）：记录本回合使用过牌的类别；侻失：记录伤害牌是否造成伤害
    noteXiaofanCategory(state, general, card)
    noteTuishiDamageCard(state, general, card)
    const slashOrDuel = (card.category === CardCategory.BASIC && isSlashLikeCard(card))
        || (card.category === CardCategory.TRICK && card.name === TrickCardName.DUEL)
    if (slashOrDuel) {
        for (const t of targets) {
            if (t?.alive) t.targetedBySlashDuelTurn = state.turnSerial
        }
    }
    // 同协（赵俨）：记录“仅指定唯一目标”的【杀】，结算结束后其他同协角色可跟进
    if (card.category === CardCategory.BASIC && isSlashLikeCard(card) && tongxieMarkActive(state, general)) {
        const aliveTargets = targets.filter(t => t?.alive)
        if (aliveTargets.length === 1) card.__tongxieTarget = state.generals.indexOf(aliveTargets[0])
    }
    // 竊听（蔡夫人）：记录“对其他角色使用过的牌”
    if (targets.some(t => t !== general && t.alive)) {
        general.cardsUsedOnOthersThisTurn = (general.cardsUsedOnOthersThisTurn ?? 0) + 1
    }
    // 本回合使用过的牌的类别集合：定叛（步骘）的可用次数 = 这个集合的大小，
    // 恃才（许攸）的「与已用类别都不同」也读它。此前只在恃才分支里记录，
    // 导致步骘的 usedCardCategories 恒为空、【定叛】可用次数恒为 0（永远发不动）。
    const newCategory = !(general.usedCardCategories ?? []).includes(card.category)
    if (newCategory) {
        general.usedCardCategories = [...(general.usedCardCategories ?? []), card.category]
    }
    // 恃才（许攸）：使用牌结算结束后，若此牌类别与本回合用过的均不同，可将其置于牌堆顶并摸一张
    if (hasSkill(general, 'xuyou_shicai') && newCategory) {
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(general),
            context: {
                skillId: 'xuyou_shicai',
                skillName: '恃才',
                description: '将此牌置于牌堆顶，然后摸一张牌',
                xuyou_shicai_cardId: card.id,
            },
        })
        addLog(state, `【${getGeneralName(general)}】可发动【恃才】（${cardFullName(card)}）`)
    }
    // 佐定（钟繇）：其他角色于出牌阶段使用黑桃牌指定目标后，本阶段无人受伤则可令一名目标摸一张
    if (card.suit === CardSuit.SPADE && (state.damageThisActionPhase ?? 0) === 0) {
        for (const zy of state.generals) {
            if (!zy.alive || zy === general) continue
            if (!hasSkill(zy, 'zhongyao_zuoding')) continue
            // 佐定可选任意一名目标角色，包括钟繇自己
            const zuodingTargets = targets
                .filter(t => t.alive)
                .map(t => state.generals.indexOf(t))
            if (zuodingTargets.length === 0) continue
            state.pendingResponseQueue.splice(Math.min(queueBase, state.pendingResponseQueue.length), 0, {
                type: ResponseType.SKILL_CHOOSE_TARGET,
                targetGeneralIndex: state.generals.indexOf(zy),
                context: {
                    skillId: 'zhongyao_zuoding',
                    skillName: '佐定',
                    description: '令其中一名目标角色摸一张牌',
                    candidateIndices: zuodingTargets,
                },
            })
            addLog(state, `【${getGeneralName(zy)}】可发动【佐定】`)
        }
    }
    // 佯北（曹仁）：使用【杀】或普通锦囊指定唯一目标后，目标可弃光手牌令其本回合失效
    maybeCaorenBangbeiTargetAsk(state, general, card, targets, queueBase)
    // 奇制（王基）：使用非装备牌指定目标后，弃非目标角色一张牌，然后其摸一张牌
    triggerQizhi(state, general, card, targets)    // 奇制（界王基）：令自己与一名非目标角色依次弃置一张牌，然后各摸一张牌
    triggerQizhiJie(state, general, card, targets)
    // 从风（SP陆逊）：使用牌指定目标 / 成为牌的目标后，转换技①各摸一张 / ②弃置使用者两张
    maybeCongfeng(state, general, card, targets)
    applyCardTargetedHooks(state, general, card, targets)
    // 彗企 / 偕举（文钦）：登记本回合成为过牌的目标的角色
    noteCardTargets(state, targets)
    // 咏怀（阮籍）：登记本回合以各角色为目标的牌名（群体锦囊在各自分支里补记）
    noteTargetedCardRecord(state, targets, card)
    // 悍勇（兀突骨）：使用【南蛮】【万箭】或普通【杀】指定目标后
    maybeHanyong(state, general, card, targets)
    // 巧对（谋黄权）：自己用牌指定目标 / 成为其他角色用牌的目标
    maybeQiaoduiOnUse(state, general, card, targets)
    maybeQiaoduiIncoming(state, general, card, targets)
    // 破军（徐盛）已改为出牌阶段主动技，不再挂在【杀】指定目标后
    // 征荣（毌丘俭）：使用伤害牌指定目标后，可将一名目标的一张牌置于武将牌上
    triggerZhengrong(state, general, card, targets)
    // 图射（刘焉）：使用非装备牌指定目标后，若没有基本牌，可摸X张牌
    triggerTushe(state, general, card, targets)
    // 渐专（谋曹爽）：出牌阶段使用牌时，选择一项执行
    maybeJianzhuan(state, general)
    // 覆斗（谋曹爽）：指定唯一目标后，按颜色与其是否伤害过你结算
    maybeFudou(state, general, card, targets)
    // 渐营（沮授）：使用与上一张同花色/点数的牌时摸一张
    triggerJianying(state, general, card)
    // 行图 / 蒺藜 / 止息 / 戮连 / 默识
    noteExpansionCardUsed(state, general, card, targets.map(t => state.generals.indexOf(t)), attackRangeBeforeUse, false, usedFromClanHand)
    // 惩凶（张布）：使用锦囊牌仅指定其他角色为目标后（阶段用牌数已含此牌）
    runCardDeclaredHooks(state, general, card, targets)
    // 和衷（费祎）：本回合使用下一张点数大于/小于展示牌的普通锦囊牌时额外结算一次
    if (general.hezhongValue !== undefined && general.hezhongMode
        && card.category === CardCategory.TRICK && card.trickType === TrickType.INSTANT
        && !extra?.__hezhongSecond) {
        const feiyi_hezhong_mode_shown = general.hezhongValue
        const hezhongHit = general.hezhongMode === 'greater'
            ? card.value > feiyi_hezhong_mode_shown
            : card.value < feiyi_hezhong_mode_shown
        if (hezhongHit) {
            general.hezhongValue = undefined
            general.hezhongMode = undefined
            addLog(state, `【${getGeneralName(general)}】【和衷】：${cardDisplayName(card)}额外结算一次`)
            handleTrickCard(state, general, card, -1, targets, { ...(extra ?? {}), __hezhongSecond: true })
        }
    }
    // 纷势（族诸葛诞 / 族诸葛瞻 / 族诸葛果）：每回合限一次，若有同族角色手牌数等于势力数，锦囊牌额外结算一次
    if (card.category === CardCategory.TRICK && card.trickType === TrickType.INSTANT
        && !extra?.__fenshiSecond && fenshiExtraAllowed(state, general)) {
        general.fenshiTurn = state.turnSerial
        addLog(state, `【${getGeneralName(general)}】【纷势】：${cardDisplayName(card)}额外结算一次`)
        handleTrickCard(state, general, card, -1, targets, { ...(extra ?? {}), __fenshiSecond: true })
    }
    // 狭策（SP陈宫）：本阶段唯一的那张手牌额外结算两次
    maybeXiaceExtraResolve(state, general, card, targets, extra)
    // 丰姿（王荣）：使用基本牌或普通锦囊牌时，弃一张同类型手牌令此牌额外结算一次
    if (extra?.__fengziExtra && !extra?.__fengziSecond
        && (card.category === CardCategory.BASIC
            || (card.category === CardCategory.TRICK && card.trickType === TrickType.INSTANT))) {
        const fzRepeat = { ...(extra ?? {}), __fengziSecond: true }
        if (card.category === CardCategory.BASIC && isSlashLikeCard(card)) {
            handleSlashUse(state, general, card, -1, targets, false, { skipAttackLimit: true })
        } else if (card.category === CardCategory.BASIC) {
            handleBasicCard(state, general, card, -1, targets)
        } else {
            handleTrickCard(state, general, card, -1, targets, fzRepeat)
        }
    }
    // 巧说（界简雍）：增加目标的效果只作用于“下一张”牌
    if (general.qiaoshuoWin && (card.category === CardCategory.BASIC || card.category === CardCategory.TRICK)) {
        general.qiaoshuoWin = false
    }
    // 祈禳（诸葛果）：多选目标的效果只作用于这一张牌
    if (card.zhugeguoQirangExtraTarget) card.zhugeguoQirangExtraTarget = false
    // 使用牌结算结束后的技能触发
    triggerUseCardResolvedHooks(state, general, card, targets.map(t => state.generals.indexOf(t)))
    // 飏驹（闪马超）：本回合每对其他角色使用一张牌，与其他角色的距离 -1
    noteYangjuCardUse(state, general, targets)
    // 筑围（闪陆抗）：其他角色使用牌指定多个目标后，可移动场上一张装备牌
    maybeZhuweiMultiTarget(state, general, targets.length)
    // 摧破（朱儁）：加成只作用于触发它的这一张牌
    if (general.cuipoBonus?.cardId === card.id) general.cuipoBonus = undefined
    // 赏誉②（SP许靖）：标记的【杀】结算后进入弃牌堆
    maybeXujingShangyuPass(state)
    // 「此牌被使用后」通知（萦香等）：结算完成后再触发
    runCardUsedHooks(state, general, card, targets)
    return outcome
}


/** 权道（神孙权）：手牌保留价值，弃置时优先丢低价值牌 */
function quandaoKeepValue(card: Card): number {
    if (card.name === BasicCardName.PEACH) return 100
    if (card.name === BasicCardName.DODGE) return 80
    if (isSlashLikeCard(card)) return 70
    if (card.name === BasicCardName.WINE) return 55
    if (card.name === TrickCardName.DRAW_TWO || card.name === TrickCardName.DISMANTLE
        || card.name === TrickCardName.STEAL) return 75
    if (card.category === CardCategory.EQUIPMENT) return 50
    return 30
}


/**
 * 权道（神孙权）：使用【杀】或普通锦囊牌时，将手牌中的【杀】与普通锦囊数量弃至相同，然后摸一张牌。
 */
function maybeQuandao(state: GameState, general: GeneralInstance, card: Card): void {
    if (!hasSkill(general, 'sunquan_shen_quandao')) return
    const isSlash = isSlashLikeCard(card)
    const isNormalTrick = card.category === CardCategory.TRICK && card.trickType !== TrickType.DELAYED
    if (!isSlash && !isNormalTrick) return
    const isNormalTrickCard = (c: Card) =>
        c.category === CardCategory.TRICK && c.trickType !== TrickType.DELAYED
    const slashes = general.hand.filter(isSlashLikeCard)
    const tricks = general.hand.filter(isNormalTrickCard)
    const larger = slashes.length > tricks.length ? slashes : tricks
    const diff = Math.abs(slashes.length - tricks.length)
    const discarded: Card[] = []
    for (const c of [...larger].sort((a, b) => quandaoKeepValue(a) - quandaoKeepValue(b)).slice(0, diff)) {
        const removed = removeCardFromHandOrEquip(state, general, c.id)
        if (!('error' in removed)) discarded.push(removed)
    }
    const drawn = drawForGeneral(state, general, 1)
    general.hand.push(...drawn)
    addLog(state, `【${getGeneralName(general)}】【权道】`
        + (discarded.length > 0 ? `弃置${discarded.map(c => cardFullName(c)).join('、')}，` : '')
        + `摸${drawn.length}张牌`)
}


/**
 * 短兵（界丁奉）：当你使用牌结算后，若此牌目标与你本回合使用的上一张牌目标不完全相同，
 * 你可以对两张牌的重合目标各造成1点伤害。
 */
export function maybeDuanbingSplash(
    state: GameState,
    general: GeneralInstance,
    card: Card,
    targetIndices: number[],
): void {
    if (!hasSkill(general, 'dingfeng_jie_duanbing')) return
    const cur = [...new Set(targetIndices)].sort((x, y) => x - y)
    const prev = general.duanbingPrevTargets
    const prevTurn = general.duanbingPrevTurn
    general.duanbingPrevTargets = cur
    general.duanbingPrevTurn = state.turnSerial
    if (!prev || prevTurn !== state.turnSerial) return
    // 目标完全相同则没有新目标，不触发
    if (prev.length === cur.length && prev.every((v, i) => v === cur[i])) return
    const selfIdx = state.generals.indexOf(general)
    const overlap = cur
        .filter(i => i !== selfIdx && prev.includes(i))
        .filter(i => state.generals[i]?.alive)
    if (overlap.length === 0) return
    // 锁定技的附带效果：直接入队，不占「每回合技能发动次数」的额度
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: selfIdx,
        context: {
            skillId: 'dingfeng_jie_duanbing',
            skillName: '短兵',
            // 文本「你可以对…各造成1点伤害」：锁定技的附带效果但允许不发动，显式声明可放弃
            mandatory: false,
            description: `对${overlap.map(i => `【${getGeneralName(state.generals[i])}】`).join('')}各造成1点伤害`,
            dingfeng_duanbing_overlapIndices: overlap,
        },
    })
}


/**
 * 使用牌结算结束后的通用触发（）
 * - 精策（界郭淮）：记录类别 / 每种花色第一张牌使手牌上限+1
 * - 誉虚（许靖）：摸一张牌，然后下一次用牌须弃一张牌
 * - 实荐（许靖）：其他角色出牌阶段第二次用牌结算结束后，可弃牌令其获得【誉虚】
 */
export function triggerUseCardResolvedHooks(
    state: GameState,
    general: GeneralInstance,
    card: Card,
    targetIndices: number[] = [],
): void {
    const selfIdx = state.generals.indexOf(general)
    const isActive = state.activeGeneralIndex === selfIdx

    // 天启（志张角）：“本回合被使用过牌名”的全局记录
    if (card?.name) {
        state.usedCardNamesThisTurn = [...new Set([...(state.usedCardNamesThisTurn ?? []), card.name])]
    }
    // 定安（族荀彧）：一个牌名每回合第二次被使用后触发
    if (card?.name) maybeDinganNameUsed(state, card, targetIndices)
    // 短兵（界丁奉）：目标与本回合上一张牌不完全相同时，可对重合目标各造成1点伤害
    maybeDuanbingSplash(state, general, card, targetIndices)
    // 众信（志张角）：使用非装备牌结算结束后，令一名其他角色获得此牌并选择一项
    maybeZhongxin(state, general, card)

    // 求心（族王沦）：对其使用的下一张声明牌结算结束后，视为执行另一项
    maybeQiuxinResolve(state, general, card, targetIndices)

    // 威抚（牵招）：本回合的加成只作用于下一张同类别的牌
    if (general.weifuTurn === state.turnSerial && general.weifuCategory === card.category) {
        general.weifuCategory = undefined
        general.weifuTurn = undefined
    }

    // 观微（潘濬）：记录本阶段使用过的牌的花色，供「至少两张且花色均相同」判定
    // 原来 guanweiSuits 全仓只有「出牌阶段开始时清空」和「触发处读取」，没有任何写入点，
    // 等于观微永远不触发
    if (hasSkill(general, 'panjun_guanwei')) {
        general.guanweiSuits = [...(general.guanweiSuits ?? []), card.suit]
    }

    // 精策（界郭淮）：①记录“本回合”使用过的牌的类别（含回合外的响应牌）
    if (hasSkill(general, 'guohuai_jingce')) {
        const jinceCats = general.jinceCategories ?? []
        if (!jinceCats.includes(card.category)) {
            general.jinceCategories = [...jinceCats, card.category]
        }
    }

    // 精策（界郭淮）：②回合内使用每种花色的第一张牌结算结束后，手牌上限+1
    // 文本没有「直到回合结束」，这是永久加值，不能写进每回合清零的 handLimitDelta
    if (isActive && hasSkill(general, 'guohuai_jingce')) {
        const jinceSuits = general.jinceSuits ?? []
        if (!jinceSuits.includes(card.suit)) {
            general.jinceSuits = [...jinceSuits, card.suit]
            general.permanentHandLimit = (general.permanentHandLimit ?? 0) + 1
            addLog(state, `【${getGeneralName(general)}】发动【精策】，手牌上限+1（${general.permanentHandLimit}）`)
        }
    }

    // 周旋（SP张郃）：当你使用牌后，有“旋”就摸牌并移去一张（回合内外都触发）
    maybeZhouxuanDraw(state, general)
    // 百出 / 蹈节（族荀攸 / 族荀采 / 族荀谌）：使用牌结算结束后
    maybeBaichu(state, general, card)
    maybeDaojie(state, general, card)
    // 点盏（族荀采）/ 三恇（族荀谌）：每轮首次使用一种花色 / 类别的牌后
    maybeDianzhan(state, general, card, targetIndices)
    maybeSankuang(state, general, card)
    // 极略·集智（神司马懿）：使用非转化锦囊牌后可移去1枚“忍”摸一张牌
    maybeJilueJizhi(state, general, card)
    // 权道（神孙权）：使用【杀】或普通锦囊牌时，将手牌中两者数量弃至相同并摸一张牌
    maybeQuandao(state, general, card)
    // 抚宁（赵俨-竞）：使用一张牌时，可摸两张牌并弃置X张（X为本回合发动次数）
    maybeFuning(state, general)
    // 评鉴（界许劭）：从“访客”获得的用牌时机技能，本次用牌后失效
    expireXushaoJiePassive(state, general, SkillTrigger.ON_USE_CARD)

    if (state.turnPhase !== TurnPhase.ACTION) return

    // 断津（骥李典）：使用基本牌结算完毕后，可弃置一名本回合使用过牌的其他角色的一张牌
    if (hasSkill(general, 'lidian_ji_duanjin') && card.category === CardCategory.BASIC) {
        const duanjinCandidates = state.generals
            .map((g, idx) => ({ g, idx }))
            .filter(({ g, idx }) => g.alive && idx !== selfIdx
                && (g.cardsUsedThisTurn ?? 0) > 0 && hasCardInArea(g))
            .map(({ idx }) => idx)
        if (duanjinCandidates.length > 0) {
            askSkill(state, general, 'lidian_ji_duanjin', '断津',
                '弃置一名本回合使用过牌的其他角色的一张牌',
                { lidian_ji_duanjin_candidateIndices: duanjinCandidates }, false)
        }
    }

    // 应援（马良）：使用牌结算结束置入弃牌堆后，可将此牌交给一名其他角色（每种牌名每回合限一次）
    if (isActive && hasSkill(general, 'maliang_yingyuan')) {
        const yyName = String(card.name)
        const yyUsed = general.yingyuanNames ?? []
        const yyInDiscard = state.discard.some(c => c.id === card.id)
        if (!yyUsed.includes(yyName) && yyInDiscard) {
            const yyCandidates = state.generals
                .map((g, idx) => ({ g, idx }))
                .filter(({ g, idx }) => g.alive && idx !== selfIdx)
                .map(({ idx }) => idx)
            if (yyCandidates.length > 0) {
                general.yingyuanNames = [...yyUsed, yyName]
                state.pendingResponseQueue.push({
                    type: ResponseType.SKILL_CHOOSE_TARGET,
                    targetGeneralIndex: selfIdx,
                    context: {
                        skillId: 'maliang_yingyuan', skillName: '应援',
                        description: `将${cardFullName(card)}交给一名其他角色`,
                        candidateIndices: yyCandidates,
                        maliang_yingyuan_cardId: card.id,
                    },
                })
                addLog(state, `【${getGeneralName(general)}】可发动【应援】`)
            }
        }
    }

    // 强识（界张松）：本阶段使用与展示牌同类别的牌后摸一张
    if (isActive && general.qiangshiCategory && card.category === general.qiangshiCategory) {
        const qsDrawn = drawForGeneral(state, general, 1)
        if (qsDrawn.length > 0) {
            general.hand.push(...qsDrawn)
            addLog(state, `【${getGeneralName(general)}】【强识】使用了${cardCategoryLabel(card.category)}，摸${qsDrawn.length}张牌`)
        }
    }

    // 伤逝（界张春华）：使用牌后用牌结算结束，手牌不足可以补至已损失的体力值
    maybeShangshi(state, general)

    // 昊宠（SP秦朗）：使用一张牌后，可摸至/弃至手牌上限并调整手牌上限
    maybeQinlangSpHaochong(state, general)
    // 匡弼（界孙登）：使用牌时结算置于武将牌上的“匡弼”牌
    maybeKuangbiUse(state, general, card)
    // 恶荐（许靖）：用牌离开手牌后检查是否失去最后一张以此法获得的牌
    sweepXujingEjianLoss(state)
}


/** 这张牌是被哪个技能转化成的【杀】（日志用；本来就是【杀】时返回 undefined） */
export function slashConvertSkill(general: GeneralInstance, card: Card): string | undefined {
    if (isSlashLikeCard(card)) return undefined
    if (hasSkill(general, 'zhaoyun_longdan') && card.name === BasicCardName.DODGE) return '龙胆'
    if ((hasSkill(general, 'guanyu_wusheng') || hasSkill(general, 'guanyu_jie_wusheng'))
        && (card.suit === CardSuit.HEART || card.suit === CardSuit.DIAMOND)) return '武圣'
    if (hasSkill(general, 'zhaoyun_shen_longhun') && card.suit === CardSuit.DIAMOND) return '龙魂'
    return undefined
}


/**
 * 本回合【杀】的次数上限（不含成略 / 雄乱这类“对特定目标不计次数”的豁免）。
 * 生成「视为使用【杀】」选项时要先用它预判，否则选到的选项会被 handleBasicCard 拒掉。
 */
export function slashQuotaThisTurn(state: GameState, general: GeneralInstance): number {
    // 唯一实现在 base.ts：AI 报价（legal-actions）与引擎结算共用同一份
    return slashQuota(state, general)
}


/**
 * 本张【杀】的目标数上限。
 * 佚典（孙邵）要额外指定目标时也用它判断能否加得进去 —— 否则会给出一个
 * 引擎必然拒绝的选项，用牌被拒后牌留在手里被反复重试（自对弈里表现为
 * 同一张【杀】无限触发【佚典】，seed 10482 跑满 2 万步仍在同一回合）。
 */
export function slashMaxTargets(state: GameState, general: GeneralInstance, card: Card): number {
    const isLastCard = general.hand.length === 1
    const hasFangtian = general.equip.weapon?.name === EquipmentCardName.FANGTIAN_HALBERD
        && !skillUseBlocked(state, general, 'weapon:fangtian')
    const fangtianExtra = hasFangtian && (state.weaponEnhance === true
        ? aliveFactionCount(state, general.faction) < aliveFactionCount(state, enemyFactionOf(general.faction))
        : isLastCard)
    let maxTargets = fangtianExtra ? 3 : 1
    // 目标数覆盖（无谋：锦囊当【杀】用，目标数等于原锦囊的目标数）
    if (card.slashMaxTargetsOverride !== undefined) {
        maxTargets = Math.max(maxTargets, card.slashMaxTargetsOverride)
    }
    // 巧说（界简雍）：拼点赢后本回合下一张基本牌可以增加一个目标
    if (general.qiaoshuoWin) maxTargets += 1
    const hasDuanbing = hasSkill(general, 'dingfeng_duanbing')
    if (hasDuanbing) maxTargets = Math.max(maxTargets, 2)
    if (zhanshenEffect(general, 3)) maxTargets += 1
    // 识变②（吴懿）：本轮内可以把「同伴攻击范围内」的一名角色当作额外目标
    if (wuyiShibianActive(state, general)) maxTargets += 1
    // 同援（张虎）最终增益：使用的红色基本牌可以额外指定一个目标
    if (zhanghuTongyuanEmpowered(general) && card.category === CardCategory.BASIC && isRedCard(card)) {
        maxTargets += 1
    }
    if (hasSkill(general, 'wenqin_kuangao') || general.kuangaoExtraAllowed) maxTargets += 1
    // 剿狄（谋公孙瓒）：挂起恢复时带回的追加目标要临时放行（原目标仍是唯一目标）
    if (general.jiaodiExtraAllowed) maxTargets += 1
    // 疠火①（程普）：使用火【杀】时可多选择一个目标
    if (hasSkill(general, 'chengpu_lihuo') && card.nature === 'fire') {
        maxTargets = Math.max(maxTargets, 2)
    }
    // 天义（太史慈）：目标数上限+1
    maxTargets += (general.extraSlashTargets ?? 0)
    // 誓仇（SP马超）：可多指定X名角色（X为已损失体力值）
    if (hasSkill(general, 'machao_sp_shicou')) {
        maxTargets += Math.max(0, general.maxHp - general.hp)
    }
    // 威抚（牵招）：本回合下一张与判定牌类别相同的牌可多指定一个目标
    if (general.weifuTurn === state.turnSerial && general.weifuCategory === card.category) {
        maxTargets += 1
    }
    // 连环（谋庞统）：以此技能额外增加的目标不计入常规上限
    maxTargets += card.lianhuanExtraTargets?.length ?? 0
    // 陷阵（界高顺）：拼点赢后可额外指定该角色为目标
    if (xianzhenExtraTarget(state, general)) maxTargets += 1
    // 谮毁（界孙鲁班）：选项2令另一名角色也成为此牌的目标
    if (card.sunlubanJieExtraTarget) maxTargets += 1
    // 覆阵（SP文鸯）：视为使用的【杀】自带目标列表（至多3个）
    if (card.fuzhenTargets) maxTargets = Math.max(maxTargets, card.fuzhenTargets.length)
    // 帼武③（吕玲绮）：本阶段使用【杀】可多指定至多两个目标
    if ((general.lvlingqiGuowuExtraTargets ?? 0) > 0) maxTargets += general.lvlingqiGuowuExtraTargets!
    return maxTargets
}


/**
 * 【杀】的完整结算：次数与目标数校验、距离校验、逐目标压入响应队列，
 * 最后集中触发「指定目标后」的一串技能。
 * 从 handleBasicCard 的分支里提取 —— 它自己占该函数九成篇幅，
 * 混在「酒/桃/闪」的短分支里很难定位。
 */
/**
 * 【杀】的次数限制只约束「当前回合角色在自己的出牌阶段里使用【杀】」：
 * - 回合外使用的【杀】（借刀杀人的响应、乱武、安国等）不占额度，也不该被额度挡住；
 * - 非出牌阶段（判定 / 摸牌 / 弃牌 / 结束阶段）由技能视为使用的【杀】同理；
 * - 额度按「每个出牌阶段」重置：额外出牌阶段（殿军 / 贵相 / 观微 / 整兵 / 离叛）
 *   走 beginExtraActionPhase → resetActionPhaseQuota，各自一份。
 */
function slashQuotaApplies(state: GameState, general: GeneralInstance): boolean {
    return state.turnPhase === TurnPhase.ACTION
        && state.activeGeneralIndex === indexOfGeneral(state, general)
}


export function handleSlashUse(
    state: GameState,
    general: GeneralInstance,
    card: Card,
    cardIdx: number,
    targets: GeneralInstance[],
    nativePlayable: boolean,
    opts: { skipAttackLimit?: boolean } = {},
): { error: string } | void {
    const maxAttacks = slashQuotaThisTurn(state, general)

    if (general.cannotSlashTurn) return { error: '【天义】：本回合不能使用【杀】' }
    // 成略（许攸）：与弃置牌同花色的牌不计入次数限制
    const chenglueFree = hasSkill(general, 'xuyou_chenglue')
        && (general.chenglueSuits ?? []).includes(card.suit)
    // 雄乱（张绣）：对本回合指定的角色使用牌无距离和次数限制
    const xiongluanFree = general.xiongluanTurn !== undefined
        && general.xiongluanTurn === state.turnSerial
        && general.xiongluanTarget !== undefined
        && targets.some(t => state.generals.indexOf(t) === general.xiongluanTarget)
    // 立牧（刘焉）：判定区有牌时，对攻击范围内的其他角色用牌无距离和次数限制
    // 文灿（郤正）：本回合可对被选择则无距离与次数限制的角色同样处理
    const limuFree = limuNoLimit(state, general, targets)
        || wenkanNoLimit(state, general, targets)
    // 官方规则已把「无次数限制」并入「不计入次数限制」：这类【杀】既不占次数也不受
    // 上限约束（成略 / 弓骑 / 行图 / 掠城 / 雄乱 / 立牧 / 文灿 / 陇骁 / 承帆 / 枪舞，
    // 以及牌面自带 noAttackLimit 的虚拟【杀】）
    const ignoresQuota = slashIgnoresQuota(state, general, card, targets)
    // 壮誓②（势魏延）：本阶段前 N 张牌不计入次数
    if (!opts.skipAttackLimit && slashQuotaApplies(state, general) && !ignoresQuota
        && !zhuangshiNoLimitActive(general) && state.attackUsedThisTurn >= maxAttacks) {
        return { error: `每回合最多使用 ${maxAttacks} 张【杀】` }
    }

    // 方天画戟：最后一张手牌为杀时可额外指定最多2个目标；短兵可额外指定一名距离1的角色
    const hasFangtian = general.equip.weapon?.name === EquipmentCardName.FANGTIAN_HALBERD
        && !skillUseBlocked(state, general, 'weapon:fangtian')
    const hasDuanbing = hasSkill(general, 'dingfeng_duanbing')
    const maxTargets = slashMaxTargets(state, general, card)
    if (targets.length < 1 || targets.length > maxTargets) {
        return { error: (maxTargets > 1 ? `最多指定${maxTargets}个目标` : '【杀】需要指定一个目标') }
    }
    // 陷阵（界高顺）只给拼点对手 +1：超出常规上限的那一名必须是他
    const xianzhenExtra = xianzhenExtraTarget(state, general)
    if (xianzhenExtra && targets.length > maxTargets - 1 && !targets.includes(xianzhenExtra)) {
        return { error: `【陷阵】的额外目标只能是【${getGeneralName(xianzhenExtra)}】` }
    }
    if (hasFangtian && targets.length > 1) consumeSkillUse(state, general, 'weapon:fangtian')
    if (hasDuanbing && targets.length > 1) {
        const extra = targets[targets.length - 1]
        // 求援（界伏皇后）追加的目标由伏皇后指定，不是丁奉自选的额外目标，不受这条距离约束
        if (general.xuanqiuForcedTarget !== state.generals.indexOf(extra)
            && getAttackRange(general, extra, state.generals).distance > 1) {
            return { error: '【短兵】额外目标须在距离1以内' }
        }
    }

    // 不能杀自己
    if (targets.some(t => t === general)) {
        return { error: '不能对自己使用【杀】' }
    }

    // 空城：诸葛亮无手牌时不能被杀指定
    for (const t of targets) {
        if (kongchengBlocksTarget(t)) {
            return { error: `【${getGeneralName(t)}】发动【空城】，不能被【杀】指定` }
        }
    }

    // 謇谔②（陆凯）：抵消牌后本回合不能再成为牌的目标
    for (const t of targets) {
        if (t !== general && t.jianEImmuneThisTurn === true) {
            return { error: `【${getGeneralName(t)}】发动【謇谔】，本回合不能成为牌的目标` }
        }
    }

    // 陷阵（界高顺）拼点没赢：本回合不能对该角色使用【杀】（跨回合不生效）
    if (general.xianzhenTurn === state.turnSerial && general.xianzhenLoseIndex !== undefined
        && targets.some(t => state.generals.indexOf(t) === general.xianzhenLoseIndex)) {
        const xzTarget = state.generals[general.xianzhenLoseIndex]
        return { error: `【陷阵】：本回合不能对【${getGeneralName(xzTarget)}】使用【杀】` }
    }
    // 长标（祝融）：本张【杀】造成过伤害后需摸牌，由技能上下文记录

    // 冲阵（SP赵云）：以【龙胆】将【闪】当【杀】使用后
    if (card.name === BasicCardName.DODGE) {
        triggerChongzhen(state, general, card, state.generals.indexOf(targets[0]))
    }

    // 枪舞（张星彩）：点数≤/≥弃置牌的【杀】分别无距离、不可响应、不计次数
    // 放在距离校验之前：它只改牌面标记（noRange 等），是「这张杀能不能打」的一部分。
    applyQiangwuOnSlash(state, general, card)

    // 攻击距离检查（成略：同花色牌无距离限制；天义/诈降：本回合【杀】无距离限制；虚视为牌可自带无距离）
    // 必须在「指定目标后」的技能钩子之前算完：追击（SP马超）会拆掉目标同花色的牌，
    // 而它自己的距离加成又取决于「目标体力值不大于你」；钩子先跑会把体力/装备改掉，
    // 用改后的状态再判范围，就会出现候选层（声明时）说在范围内、结算层说超距。
    const attackIsRed = card.suit === CardSuit.HEART || card.suit === CardSuit.DIAMOND
    // 诈降（界黄盖）：仅红色【杀】无距离限制
    const zhaxiangRedFree = !!general.slashRedRangeTurn && attackIsRed
    // 武圣（关羽）：使用方块【杀】无距离限制
    const wushengDiamondFree = hasSkill(general, 'guanyu_wusheng')
        && slashSuitOf(card) === CardSuit.DIAMOND
    const huxiaoNoRange = general.huxiaoNoRangeTurn !== undefined
        && general.huxiaoNoRangeTurn === state.turnSerial
    // 威抚（牵招）：本回合下一张与判定牌同类别、且属于【杀】类的牌无距离限制。
    // 必须算在距离校验里——card-use.ts 里的同名标记发生在「指定目标后」，
    // 到那时目标表已经定完，第二目标会被这里拦掉。
    const weifuNoRange = general.weifuTurn === state.turnSerial
        && general.weifuCategory === card.category
        && isSlashLikeCard(card)
    if (!chenglueFree && !xiongluanFree && !general.slashNoRangeTurn && !zhaxiangRedFree
        && !limuFree && !huxiaoNoRange && !wushengDiamondFree && !weifuNoRange
        && !hasSkill(general, 'guanyu_jie_wusheng') && !card.noRange
        && !zhuangshiNoRangeActive(general)) {
        // 短兵：额外指定的距离1目标不受攻击范围限制
        const duanbingExtra = (hasDuanbing && targets.length > 1) ? targets[targets.length - 1] : undefined
        // 谮毁（界孙鲁班）：选项2追加的目标不受原使用者攻击范围限制
        const sunlubanExtra = card.sunlubanJieExtraTarget && targets.length > 1
            ? targets[targets.length - 1] : undefined
        for (const t of targets) {
            // 联诛（吴匡）：「最中间的牌」无距离限制
            if (general.wukuangMiddleId === card.id) continue
            // 连环（谋庞统）：额外增加的目标不受距离限制
            if ((card.lianhuanExtraTargets ?? []).includes(state.generals.indexOf(t))) continue
            // 谮毁（界孙鲁班）：选项2追加的目标不受攻击范围限制
            if (t === sunlubanExtra) continue
            // 陷阵（界高顺）：拼点赢后对其使用牌无距离限制；额外指定的目标同样不受距离限制
            if (xianzhenNoLimit(state, general, [t]) || t === xianzhenExtraTarget(state, general)) continue
            // 识变①（吴懿）：同伴攻击范围内的角色视为在你的攻击范围内
            if (wuyiShibianCovers(state, general, t)) continue
            // 求援（界伏皇后）追加的目标由伏皇后指定，不是使用者挑的，不受攻击范围限制（seed 6087）
            if (t !== general && state.generals.indexOf(t) === general.xuanqiuForcedTarget) continue
            const rangeInfo = getAttackRange(general, t, state.generals)
            if (rangeInfo.inRange) continue
            if (t === duanbingExtra && rangeInfo.distance <= 1) continue
            // 烈弓①（界黄忠）：距离不大于【杀】的点数的其他角色无距离限制
            if (hasSkill(general, 'huangzhong_liegong') && t !== general
                && rangeInfo.distance <= card.value) continue
            return { error: distanceTooFarText(getGeneralName(t), rangeInfo) }
        }
    }

    // 追击（SP马超）：使用【杀】指定目标后，弃置目标所有与此牌花色相同的牌
    maybeMachaoSpZhuiji(state, general, card, targets)
    // 誓仇（SP马超）：记录本张【杀】，结算结束后按累计伤害判定摸牌
    noteShichouSlash(state, general, card)
    // 威风（星张辽）：使用伤害牌指定目标后
    maybeZhangliaoXingWeifeng(state, general, card, targets)

    // 帷幕：贾诩不能被黑色锦囊指定（杀不是锦囊，不受影响）

    // 模式层可在支付代价前取消整张【杀】（爬塔战法：疑兵之计）
    if (!applySlashPreHooks(state, general, targets, card)) {
        addLog(state, `【${getGeneralName(general)}】的${cardFullName(card)}被取消`)
        return
    }

    if (cardIdx >= 0) general.hand.splice(cardIdx, 1)
    // 还施①（朱绩）：本回合第一张【杀】伤害 +1
    noteHuanshiSlash(state, general, card)
    if (!card.virtual) {
        card.usedTurnSerial = state.turnSerial
        card.usedByIndex = indexOfGeneral(state, general)
        state.discard.push(card)
        // 燕语（界夏侯氏）：使用【杀】也计入本阶段失去的【杀】
        noteYanyuSlashLost(state, general, card)
    }
    // 壮誓（势魏延）：这张牌用掉一份额度——①剩余则「不可被响应」，②剩余则「不计入次数」。
    // 是否占次数要在扣额度之前判，扣完再判会永远为假。
    const zsNoLimit = zhuangshiNoLimitActive(general)
    consumeZhuangshiForCard(state, general, card)
    // 饮战（势魏延）：记下这张【杀】，伤害结算时判加伤与弃牌
    if (general.generalId === 'weiyan_shi'
        || (general.acquiredSkills ?? []).includes('weiyan_shi_yinzhan')) {
        general.yinzhanCardId = card.id
    }
    // 回合外响应出的【杀】（挑衅等）不计入出牌阶段的【杀】次数
    // 「不计入次数限制」的【杀】同样不占次数：先出这种杀不会再吃掉常规的那一次
    state.slashUsedThisTurn = (state.slashUsedThisTurn ?? 0) + 1
    const slashCountedForLimit = !opts.skipAttackLimit && slashQuotaApplies(state, general)
        && !ignoresQuota && !zsNoLimit && general.wukuangMiddleId !== card.id
    if (slashCountedForLimit) state.attackUsedThisTurn++
    card.attackCountedThisTurn = slashCountedForLimit
    markBasicUsed(general, String(card.name))
    if (!card.virtual) clearZhenyuOnHandBasic(general, String(card.name))
    // 流兵①（吴景）：出牌阶段使用的第一张非虚拟【杀】花色视为♦
    if (hasSkill(general, 'wujing_liubing') && !card.virtual
        && state.turnPhase === TurnPhase.ACTION
        && state.activeGeneralIndex === indexOfGeneral(state, general)
        && general.liubingTurn !== state.turnSerial) {
        ;general.liubingTurn = state.turnSerial
        ;card.suitOverride = CardSuit.DIAMOND
        addLog(state, `【${getGeneralName(general)}】发动【流兵】，此【杀】花色视为♦`)
    }
    ;card.__hejiUser = indexOfGeneral(state, general)
    ;card.__hejiTargets = targets.map(t => indexOfGeneral(state, t))
    ;card.__ljPending = targets.length
    // 忠义（关羽）：这张【杀】享受“无视防具 + 伤害+1”，整张杀结算完后弃置使用者的“忠义”牌
    if ((general.zhongyiCards?.length ?? 0) > 0) {
        card.zhongyiOwnerIndex = indexOfGeneral(state, general)
        card.zhongyiPending = targets.length
        addLog(state, `【${getGeneralName(general)}】的${cardFullName(card)}受【忠义】加成：无视防具、伤害+1`)
    }
    const attackSuit = slashSuitOf(card)
    // 龙吟（界关平）：一名角色于其出牌阶段内使用【杀】时（含关平自己），可弃一张牌令此【杀】不计入次数；
    // 红【杀】关平摸一张。界版已不再有「弃同色牌让使用者摸牌」那一条。
    // 龙吟（SP关平）：使用【杀】时（不限阶段）可弃一张牌令此【杀】不计入次数，收益在回合结束时结算，
    // 见 guanping-sp-skills.ts（这里只负责询问）。
    const lyRed = attackSuit === CardSuit.HEART || attackSuit === CardSuit.DIAMOND
    const inActionPhase = state.turnPhase === TurnPhase.ACTION
    for (const gp of state.generals) {
        if (!gp.alive) continue
        if (gp.hand.length === 0 && !Object.values(gp.equip).some(Boolean)) continue
        const jieLongyin = hasSkill(gp, 'guanping_jie_longyin') && inActionPhase
        const spLongyin = hasSkill(gp, 'guanping_sp_longyin')
        if (jieLongyin) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: state.generals.indexOf(gp),
                context: {
                    skillId: 'guanping_jie_longyin',
                    skillName: '龙吟',
                    description: `弃置一张牌，令此【杀】不计入此阶段使用次数${lyRed ? '，并摸一张牌' : ''}`,
                    guanping_jie_longyin_red: lyRed,
                },
            })
            addLog(state, `【${getGeneralName(gp)}】可发动【龙吟】`)
        }
        if (spLongyin) {
            askGuanpingSpLongyin(state, gp, card, indexOfGeneral(state, general))
        }
    }
    consumeWineBonus(state, general)

    const targetNames = targets.map(t => `【${getGeneralName(t)}】`).join('、')
    const jzFrom = card.jiaozhaoOriginal as Card | undefined
    const slashConvert = jzFrom ? undefined : slashConvertSkill(general, card)
    addLog(state, slashConvert
        ? `【${getGeneralName(general)}】对${targetNames}发动【${slashConvert}】，将${cardFullName(card)}当【杀】使用`
        : `【${getGeneralName(general)}】对${targetNames}使用了${cardFullName(card)}${jzFrom ? `（【矫诏】由${cardFullName(jzFrom)}转化）` : ''}${hasFangtian && targets.length > 1 ? '（方天画戟）' : ''}`,
    {
        // 座位在这里是已知的：写成结构化字段，战略层不必再从名字反查
        // （同名武将反查会归错人，而这行是“谁在打谁”的主要来源）
        visual: 'use',
        actorSeat: indexOfGeneral(state, general),
        targetSeats: targets.map(t => indexOfGeneral(state, t)),
        cardName: String(card.name),
    })

    // 激昂（孙策 / 界孙策）：使用红色【杀】指定目标后，使用者与各目标分别决定是否摸牌
    const isRedKill = attackSuit === CardSuit.HEART || attackSuit === CardSuit.DIAMOND
    if (isRedKill) {
        askJiang(state, general)
        for (const t of targets) askJiang(state, t)
    }

    const attackerIdx = state.generals.indexOf(general)
    const attackerDef = getGeneralById(general.generalId)

    // 对每个目标逐一处理（反向入队使第一个目标先处理）
    for (let i = targets.length - 1; i >= 0; i--) {
        const target = targets[i]
        const targetIdx = state.generals.indexOf(target)

        // 仪法（钟琰）：其他角色使用【杀】指定你为目标后，其本回合手牌上限-1
        if (target !== general && target.alive && hasSkill(target, 'zhongyan_yifa')) {
            general.handLimitDelta = (general.handLimitDelta ?? 0) - 1
            addLog(state, `【${getGeneralName(target)}】【仪法】：【${getGeneralName(general)}】本回合手牌上限-1`)
        }

        // 智迟（陈宫）：本回合受到伤害后，【杀】对其无效
        if (isZhichiImmune(state, target)) {
            addLog(state, `【${getGeneralName(target)}】的【智迟】使【杀】对其无效`)
            noteSlashTargetResolved(state, card)
            continue
        }

        // 父荫（诸葛瞻）：锁定技，成为【杀】的目标后，
        // 若其手牌数不大于使用者，此牌对其无效（判据在 target-predicates）
        if (fuyinVoidsCard(target, general)) {
            addLog(state, `【${getGeneralName(target)}】发动【父荫】，${cardFullName(card)}对其无效`)
            noteSlashTargetResolved(state, card)
            continue
        }

        // 天命（刘协）：成为【杀】的目标后，可弃置两张牌并摸两张牌
        if (hasSkill(target, 'liuxie_tianming') && hasAnyCardInAreas(target)
            && !state.pendingResponseQueue.some(q => pendingCtx(q).skillId === 'liuxie_tianming'
                && q.targetGeneralIndex === targetIdx)) {
            state.pendingResponseQueue.push({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: targetIdx,
                context: {
                    skillId: 'liuxie_tianming', skillName: '天命',
                    description: '弃置两张牌（不足则全弃）并摸两张牌',
                },
            })
            addLog(state, `【${getGeneralName(target)}】可发动【天命】`)
        }

        // 谦雅（孙乾）：成为【杀】的目标后，可将任意张牌交给一名其他角色（界版只对锦囊，内部会跳过）
        maybeQianya(state, target, true)

        // 伏骑（麹义）：锁定技，与你距离为1的其他角色不能响应此牌
        const fuqiSlash = hasSkill(general, 'quyi_fuqi')
            && getAttackRange(general, target, state.generals).distance === 1
        if (fuqiSlash) {
            addLog(state, `【${getGeneralName(general)}】发动【伏骑】，【${getGeneralName(target)}】不能响应${cardFullName(card)}`)
        }

        // 马超铁骑：需手动触发（在 DODGE 之前插入确认）
        let tieqiPending = false
        if (hasSkill(general, 'machao_tieqi') && state.deck.length > 0) {
            tieqiPending = true
        }

        // 藤甲：普通【杀】对其无效——不该要求出【闪】，也不触发命中类武器（寒冰剑等）。
        // 火杀/雷杀照常结算；青釭剑、忠义、陷阵无视防具时照常。
        const vineOpts = slashDamageOpts(general, card, state.weaponEnhance === true)
        if (target.equip.armor?.name === EquipmentCardName.VINE
            && vineOpts.nature === 'normal'
            && !vineOpts.ignoresArmor
            && !armorDisabledByWuqian(state, target)
            && !xianzhenIgnoresArmor(state, general, target)) {
            addLog(state, `【${getGeneralName(target)}】的【藤甲】使普通【杀】无效`)
            noteArmorNullify(state, targetIdx, EquipmentCardName.VINE)
            applyCardNullifiedHooks(state, card.id, targetIdx)
            noteSlashTargetResolved(state, card)
            continue
        }

        // 仁王盾：黑色杀无效。无色虚拟【杀】（驳龙、矫诏等）不属于黑色，自然穿过
        if (target.equip.armor?.name === EquipmentCardName.NIOH_SHIELD
            && !armorDisabledByWuqian(state, target)
            && !xianzhenIgnoresArmor(state, general, target)) {
            // 青釭剑无视防具
            if (general.equip.weapon?.name !== EquipmentCardName.QINGGANG_SWORD) {
                if (attackSuit === CardSuit.SPADE || attackSuit === CardSuit.CLUB) {
                    addLog(state, `【${getGeneralName(target)}】的仁王盾抵消了黑色【杀】`)
                    noteArmorNullify(state, targetIdx, EquipmentCardName.NIOH_SHIELD)
                    applyCardNullifiedHooks(state, card.id, targetIdx)
                    noteSlashTargetResolved(state, card)
                    continue
                }
            }
        }

        // 吕布无双：需要 2 张闪；短兵：距离1的目标需 2 张闪
        let requiredDodges = hasWushuangSkill(general) ? 2 : 1
        if (hasSkill(general, 'dingfeng_duanbing')
            && getAttackRange(general, target, state.generals).distance <= 1) {
            const beforeDuanbing = requiredDodges
            requiredDodges = Math.max(requiredDodges, 2)
            if (requiredDodges > beforeDuanbing) {
                addLog(state, `【${getGeneralName(general)}】发动【短兵】，【${getGeneralName(target)}】需使用两张【闪】才能抵消`)
            }
        }
        // 透髓（成济）：需要与置于牌堆底牌数相同的【闪】才能抵消
        if (card.requiredDodges && card.requiredDodges > requiredDodges) {
            requiredDodges = card.requiredDodges
        }

        // 忠勇（周仓）在【杀】结算结束后触发（见 maybeZhongyong）

        // 享乐（刘禅）：成为【杀】的目标后，使用者弃一张基本牌，否则此【杀】对其无效
        if (hasSkill(target, 'liushan_jie_xiangle')) {
            const xlBasic = general.hand.find(c => c.category === CardCategory.BASIC)
            if (xlBasic) {
                removeCardFromHandOrEquip(state, general, xlBasic.id)
                addLog(state, `【${getGeneralName(target)}】【享乐】：【${getGeneralName(general)}】弃置${cardFullName(xlBasic)}`)
            } else {
                addLog(state, `【${getGeneralName(target)}】【享乐】：【${getGeneralName(general)}】没有基本牌可弃，此【杀】对其无效`)
                noteSlashTargetResolved(state, card)
                continue
            }
        }

        triggerJianjiang(state, target, general)

        // 贞烈（王异/界王异）：失去1点体力令此【杀】无效，并弃置来源一张牌
        if (hasSkill(target, 'wangyi_zhenlie') || hasSkill(target, 'wangyi_jie_zhenlie')) {
            const zhenlieJie = hasSkill(target, 'wangyi_jie_zhenlie')
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: targetIdx,
                context: {
                    skillId: zhenlieJie ? 'wangyi_jie_zhenlie' : 'wangyi_zhenlie',
                    skillName: '贞烈',
                    description: zhenlieJie
                        ? '失去1点体力，令此【杀】对你无效，然后获得其一张牌或于本回合结束阶段发动“秘计”'
                        : '失去1点体力，令此【杀】对你无效，然后弃置来源一张牌',
                    attackerIndex: attackerIdx,
                    attackCard: card,
                    requiredDodges,
                },
            })
            noteSlashTargetResolved(state, card)
            continue
        }

        // 流离（谋大乔）：每回合限一次，弃一牌转移目标
        if (maybeDaqiaoMouLiuli(state, target, general, card, requiredDodges)) {
            noteSlashTargetResolved(state, card)
            continue
        }
        // 流离（大乔）：被杀时可弃1牌转移目标
        if (hasSkill(target, 'daqiao_liuli') && (target.hand.length > 0 || target.equip.weapon || target.equip.armor || target.equip.plus_horse || target.equip.minus_horse)) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: targetIdx,
                context: {
                    skillId: 'daqiao_liuli',
                    skillName: '流离',
                    description: '弃1张牌，将此杀转移给攻击范围内另一角色',
                    attackerIndex: attackerIdx,
                    attackCard: card,
                    requiredDodges,
                },
            })
            continue
        }

        // 推 DODGE 响应
        state.pendingResponseQueue.unshift({
            type: ResponseType.DODGE,
            targetGeneralIndex: targetIdx,
            context: {
                attackerGeneralIndex: attackerIdx,
                requiredDodges,
                dodgesReceived: 0,
                attackCard: card,
                // 诈降/天义：红色【杀】不能被【闪】响应；伏骑：距离1的角色不能响应
                unavoidable: card.unavoidable === true || fuqiSlash
                    || (general.slashUnavoidableTurn && (attackSuit === CardSuit.HEART || attackSuit === CardSuit.DIAMOND)),
            },
        })
        // 冲阵（SP赵云）：以【龙胆】把【闪】当【杀】使用后，冲阵必须先结算（拿牌 / 造成伤害），
        // 再去问目标出不【闪】。DODGE 是 unshift 进队的，会把先前 push 进来的冲阵压到后面，这里提到队首。
        const czPos = state.pendingResponseQueue.findIndex(p =>
            p.targetGeneralIndex === attackerIdx && pendingCtx(p).skillId === 'zhaoyun_sp_chongzhen')
        if (czPos > 0) {
            const [cz] = state.pendingResponseQueue.splice(czPos, 1)
            state.pendingResponseQueue.unshift(cz)
        }

        // 守御（文聘 / 文聘-竞）：唯一目标体力值低于文聘时可弃牌转移或令此牌无效
        if (targets.length === 1) maybeWenpinShouyu(state, general, target, card)
        // 保城（严夫人）：距离 1 以内的角色成为【杀】唯一目标后，可改为【兵临城下】
        if (targets.length === 1) maybeYanfurenBaocheng(state, general, target, card, attackerIdx)

        // 朱雀羽扇（加强）：指定目标后可令其横置（先于出【闪】询问）
        maybeZhuqueChain(state, general, target, card)

        // 天命是“成为【杀】的目标后”触发，必须先于出【闪】询问；
        // 之前排在 DODGE 之后，出闪结算完这条询问就再没机会展示了。
        const tmPos = state.pendingResponseQueue.findIndex(p =>
            p.targetGeneralIndex === targetIdx && pendingCtx(p).skillId === 'liuxie_tianming')
        if (tmPos > 0) {
            const [tm] = state.pendingResponseQueue.splice(tmPos, 1)
            state.pendingResponseQueue.unshift(tm)
        }

        // 慷忾（曹昂）：一名角色成为【杀】目标后，距离1以内的曹昂可摸一并交牌
        triggerKangkai(state, general, target)

        // 潜流（SP伏皇后）：一名角色成为【杀】目标后，距离1以内的伏皇后可观看牌堆底四张
        triggerQianliu(state, general, target)

        // 好施（界鲁肃）：受益者成为【杀】的目标后，可交给鲁肃一张手牌
        maybeHaoshiGuard(state, target)

        // 专对（秦宓）：使用【杀】指定目标后可与其拼点，赢则其不能使用【闪】响应
        if (hasSkill(general, 'qinmi_zhuandui') && target.hand.length > 0 && general.hand.length > 0) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: attackerIdx,
                context: {
                    skillId: 'qinmi_zhuandui_atk', skillName: '专对',
                    description: `与【${getGeneralName(target)}】拼点：若你赢，其不能使用【闪】响应此【杀】`,
                    qinmi_zhuandui_duiTargetIndex: targetIdx,
                    attackCardId: card.id,
                },
            })
        }

        // 专对（秦宓）：成为【杀】目标后，可与其拼点，赢则此【杀】对你无效
        if (hasSkill(target, 'qinmi_zhuandui') && target.hand.length > 0 && general.hand.length > 0) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: targetIdx,
                context: {
                    skillId: 'qinmi_zhuandui_def', skillName: '专对',
                    description: `与【${getGeneralName(general)}】拼点：若你赢，此【杀】对你无效`,
                    qinmi_zhuandui_duiAttackerIndex: attackerIdx,
                    qinmi_zhuandui_duiTargetIndex: targetIdx,
                    attackCardId: card.id,
                },
            })
        }

        // 烈弓②（界黄忠）：使用【杀】指定目标后，可执行符合条件的项
        if (hasSkill(general, 'huangzhong_liegong')) {
            const lgNoDodge = general.hand.length >= target.hand.length
            const lgBonus = general.hp <= target.hp
            if (lgNoDodge || lgBonus) {
                const lgOptions: { action: string; label: string }[] = []
                lgOptions.push({
                    action: 'liegong',
                    label: [
                        lgNoDodge ? '其不能使用【闪】响应此【杀】' : '',
                        lgBonus ? '此【杀】对其伤害+1' : '',
                    ].filter(Boolean).join('；'),
                })
                state.pendingResponseQueue.unshift({
                    type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                    targetGeneralIndex: attackerIdx,
                    context: {
                        skillId: 'huangzhong_liegong',
                        skillName: '烈弓',
                        description: `对【${getGeneralName(target)}】发动【烈弓】`,
                        options: lgOptions,
                        huangzhong_liegong_targetIndex: targetIdx,
                        huangzhong_liegong_noDodge: lgNoDodge,
                        huangzhong_liegong_bonus: lgBonus,
                    },
                })
            }
        }

        // 拒战（严颜）：阴 → 获得目标一张牌；阳 → 与其各摸一张牌（均由玩家选择发动）
        // 必须在【闪】之前询问：阳的效果是“成为杀的目标后”立刻各摸一张
        if (hasSkill(general, 'yanyan_juzhan') && general.juzhanYang === false) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: state.generals.indexOf(general),
                context: {
                    skillId: 'yanyan_juzhan',
                    skillName: '拒战',
                    description: '（阴）获得其一张牌，本回合不能再对其使用牌',
                    yanyan_juzhan_phase: 'yin',
                    slashTargetIndex: targetIdx,
                    slashSourceIndex: attackerIdx,
                },
            })
            addLog(state, `【${getGeneralName(general)}】可发动【拒战】（阴）`)
        } else if (hasSkill(target, 'yanyan_juzhan') && target.juzhanYang !== false) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: state.generals.indexOf(target),
                context: {
                    skillId: 'yanyan_juzhan',
                    skillName: '拒战',
                    description: '（阳）与其各摸一张牌，其本回合不能再对你使用牌',
                    yanyan_juzhan_phase: 'yang',
                    slashTargetIndex: targetIdx,
                    slashSourceIndex: attackerIdx,
                },
            })
            addLog(state, `【${getGeneralName(target)}】可发动【拒战】（阳）`)
        }

        // 拒战（界严颜）：①成为其他角色【杀】的目标后与其各摸一张；②使用【杀】指定目标后获得其一张牌
        // 两段都必须在【闪】之前询问（旧严颜是“阳/阴”二选一，界严颜两段常驻）
        if (hasSkill(target, 'yanyan_jie_juzhan') && target !== general) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: targetIdx,
                context: {
                    skillId: 'yanyan_jie_juzhan',
                    skillName: '拒战',
                    description: '与你各摸一张牌，然后其本回合不能再对你使用牌',
                    yanyan_juzhan_phase: 'yang',
                    slashTargetIndex: targetIdx,
                    slashSourceIndex: attackerIdx,
                },
            })
            addLog(state, `【${getGeneralName(target)}】可发动【拒战】`)
        }
        if (hasSkill(general, 'yanyan_jie_juzhan') && target !== general) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: attackerIdx,
                context: {
                    skillId: 'yanyan_jie_juzhan',
                    skillName: '拒战',
                    description: `获得【${getGeneralName(target)}】一张牌，然后你本回合不能再对其使用牌`,
                    yanyan_juzhan_phase: 'yin',
                    slashTargetIndex: targetIdx,
                    slashSourceIndex: attackerIdx,
                },
            })
            addLog(state, `【${getGeneralName(general)}】可发动【拒战】`)
        }

        // 追命（转马超）：使用【杀】指定唯一目标后声明颜色（放在【闪】之前询问）
        if (targets.length === 1 && hasSkill(general, 'machao_shan_zhuiming') && target !== general) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: attackerIdx,
                context: {
                    skillId: 'machao_shan_zhuiming',
                    skillName: '追命',
                    description: `声明一种颜色，令【${getGeneralName(target)}】弃置一张牌并展示其一张牌`,
                    options: [
                        { action: 'red', label: '声明红色' },
                        { action: 'black', label: '声明黑色' },
                    ],
                    machao_shan_zhuiming_targetIndex: targetIdx,
                    machao_shan_zhuiming_cardId: card.id,
                },
            })
            addLog(state, `【${getGeneralName(general)}】可发动【追命】`)
        }

        // 烈刃（界祝融）：使用【杀】指定目标后，可与其拼点
        // 赢则获得其一张牌；没赢则与其交换拼点的牌（拼点牌此时在弃牌堆，由 pindian.ts 取回）
        if (hasSkill(general, 'zhurong_lierend') && target !== general && target.alive
            && general.hand.length > 0 && target.hand.length > 0) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: attackerIdx,
                context: {
                    skillId: 'zhurong_lierend',
                    skillName: '烈刃',
                    description: `与【${getGeneralName(target)}】拼点：赢则获得其一张牌，没赢则与其交换拼点的牌`,
                    zhurong_lierend_targetIndex: targetIdx,
                    attackCardId: card.id,
                },
            })
            addLog(state, `【${getGeneralName(general)}】可发动【烈刃】`)
        }

        // 振鞘（闪刘备）：武器栏中没有牌时，此【杀】对同一目标的结算执行两次
        markZhenqiaoRepeat(state, card, general, targetIdx)
        // 铁骑确认：在 DODGE 之前插入（界马超：判定；谋马超：封闪 + 非锁定技失效，然后谋弈）
        if (hasSkill(general, 'machao_jie_tieqi') && state.deck.length > 0) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: attackerIdx,
                context: {
                    skillId: 'machao_jie_tieqi',
                    skillName: '铁骑',
                    description: `对【${getGeneralName(target)}】发动铁骑？判定后其须弃同花色牌，否则不能出闪`,
                    machao_tieqi_targetIndex: targetIdx,
                    attackCardId: card.id,
                },
            })
        } else if (hasSkill(general, 'machao_mou_tieqi')) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: attackerIdx,
                context: {
                    skillId: 'machao_mou_tieqi',
                    skillName: '铁骑',
                    description: `对【${getGeneralName(target)}】发动铁骑？其不能使用【闪】响应此【杀】且非锁定技失效，然后谋弈`,
                    machao_tieqi_targetIndex: targetIdx,
                    attackCardId: card.id,
                },
            })
        } else if (tieqiPending) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: attackerIdx,
                context: {
                    skillId: 'machao_tieqi',
                    skillName: '铁骑',
                    description: `对【${getGeneralName(target)}】发动铁骑？判定红色则目标不能出闪`,
                    machao_tieqi_targetIndex: targetIdx,
                    attackCardId: card.id,
                },
            })
        }

        // 谋溃（伏完）：摸一 / 弃一 / 两项都选；只有两项都选才在杀被抵消时反噬
        // 界伏完的谋溃是另一套结算，用 !hasSkill(..., 'fuwan_jie_moukui') 与旧伏完隔离
        if (hasSkill(general, 'fuwan_moukui') && !hasSkill(general, 'fuwan_jie_moukui')) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: attackerIdx,
                context: {
                    skillId: 'fuwan_moukui',
                    skillName: '谋溃',
                    description: moukuiDescription(target),
                    options: moukuiOptions(target),
                    fuwan_moukui_targetIndex: targetIdx,
                    attackerIndex: attackerIdx,
                    attackCard: card,
                    requiredDodges,
                },
            })
        }

        // 谋溃（界伏完）：使用【杀】指定其他角色为目标后，摸一张 / 弃其一张 / 两项都选
        // 结算后若此【杀】未造成过伤害，按所选模式反噬（见 resolveMoukuiJingAfter）
        if (hasSkill(general, 'fuwan_jie_moukui')) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: attackerIdx,
                context: {
                    skillId: 'fuwan_jie_moukui',
                    skillName: '谋溃',
                    description: moukuiJingDescription(target),
                    options: moukuiJingOptions(target),
                    fuwan_moukui_jingTargetIndex: targetIdx,
                    fuwan_moukui_jingCard: card,
                },
            })
        }

        // 鞬出（庞德）：杀指定目标后，可弃其一张牌
        if (hasSkill(general, 'pangde_jianchu')
            && (target.hand.length > 0 || Object.values(target.equip).some(Boolean))) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: attackerIdx,
                context: {
                    skillId: 'pangde_jianchu',
                    skillName: '鞬出',
                    description: `弃【${getGeneralName(target)}】一张牌：若此牌不为基本牌则其不能出闪，否则其获得此【杀】`,
                    pangde_jianchu_targetIndex: targetIdx,
                    attackCardId: card.id,
                    attackCard: card,
                },
            })
        }

        // 雌雄双股剑：标准版杀异性目标、加强版非黑色杀时可触发
        maybeDoubleSwords(state, attackerIdx, targetIdx, card)

        // 夺荆（谋吕蒙）：使用【杀】指定目标时，可失去护甲无视防具并获得其一张手牌
        maybeDuojingSlash(state, general, target, card)
    }

    // 倾袭（界曹休）：使用【杀】时，由所有目标依次选择弃牌或伤害+1
    maybeJieQingxiOnUse(state, general, card, targets)
    // 凌人（曹婴）：使用【杀】指定目标后，猜测其中一名目标的手牌类别
    maybeCaoyingLingrenUse(state, general, card, targets)
    // 却敌（文鸯）：使用【杀】指定唯一目标后（放在 DODGE 之前询问）
    if (targets.length === 1) maybeWenyangQuedi(state, general, card.id, targets[0], 'slash')
    // 等力（高览）：使用【杀】指定目标时，体力值相等可摸一张牌
    maybeDengliTriggers(state, general, targets)
    // 绝围（族陆景）：成为伤害牌的目标后
    maybeJueweiIncoming(state, general, card, targets)

    // 谏征（秦宓）/ 龙临（闪赵云）：须先于【闪】结算，故在整个目标循环之后入队
    triggerJianzheng(state, general, card, targets)
    triggerLonglin(state, general, card)
    // 指定目标时的常驻通知（如 SP太史慈【振锋】）：最后入队，保证先于【闪】询问结算
    runSlashTargetsHooks(state, general, card, targets)
    return
}


export function handleBasicCard(
    state: GameState,
    general: GeneralInstance,
    card: Card,
    cardIdx: number,
    targets: GeneralInstance[]
): { error: string } | void {
    const { name } = card
    if (name === BasicCardName.SHADOW || card.isShadow) return { error: '【影】没有效果，不能使用' }

    // 桃与酒自带主动用途（回复 / 醉酒）：武圣这类“当杀使用”的转换只应作用于没有主动用途的牌，
    // 否则红色桃会进到杀分支并被“不能对自己使用【杀】”拒掉。显式当杀使用走 handleUseCardImpl 的 wusheng 分支。
    const nativePlayable = name === BasicCardName.PEACH || name === BasicCardName.WINE
        || name === BasicCardName.POISON
    if (name === BasicCardName.ATTACK || isSlashCard(card) || (!nativePlayable && isCardUsableAsAttack(general, card))) {
        return handleSlashUse(state, general, card, cardIdx, targets, nativePlayable)
    }

    // 毒（加强版牌堆）：出牌阶段，对你使用，你获得一枚“毒”
    if (name === BasicCardName.POISON) {
        if (cardIdx >= 0) general.hand.splice(cardIdx, 1)
        if (!card.virtual) {
            card.usedTurnSerial = state.turnSerial
            card.usedByIndex = indexOfGeneral(state, general)
            state.discard.push(card)
        }
        addLog(state, `【${getGeneralName(general)}】使用${cardFullName(card)}，获得一枚“毒”`)
        addPoisonMark(state, general, 1, '毒')
        noteTargetedCardRecord(state, [general], card)
        return
    }

    if (name === BasicCardName.WINE) {
        // 禁酒（界高顺）：自己的【酒】均视为点数为K的【杀】；其回合内其他角色不能使用【酒】
        if (hasSkill(general, 'gaoshun_jinjiu')) {
            if (targets.length === 0) return { error: '请选择【杀】的目标' }
            const jjSlash: Card = { ...card, name: BasicCardName.ATTACK, value: 13, nature: undefined }
            return handleBasicCard(state, general, jjSlash, cardIdx, targets)
        }
        const jinjiuOwner = getActiveGeneral(state)
        if (jinjiuOwner && jinjiuOwner !== general && jinjiuOwner.alive && hasSkill(jinjiuOwner, 'gaoshun_jinjiu')) {
            return { error: '【禁酒】：本回合其他角色不能使用【酒】' }
        }
        // 还施②（朱绩）：使命成功前，非濒死阶段不能使用【酒】
        if (huanshiWineBlocked(general)) return { error: '【还施】：只能在濒死时使用【酒】' }
        // 酒的次数：默认每回合一次；酒池（界董卓）、承帆（志孙权）区间外的【酒】、
        // 清政（桓阶）X=3 的手牌免限都不限次数
        if (!wineUsableThisTurn(state, general, card)) return { error: '本阶段已饮过酒' }
        if (cardIdx >= 0) general.hand.splice(cardIdx, 1)
        if (!card.virtual) {
            card.usedTurnSerial = state.turnSerial
            card.usedByIndex = indexOfGeneral(state, general)
            state.discard.push(card)
        }
        markWineUsed(state, general)
        if (!card.virtual) clearZhenyuOnHandBasic(general, String(card.name))
        // 咏怀（阮籍）：【酒】只以自己为目标
        noteTargetedCardRecord(state, [general], card)
        addLog(state, `【${getGeneralName(general)}】饮【酒】，下一张【杀】伤害+1`)
        return
    }

    if (name === BasicCardName.PEACH) {
        // 桃只能在非濒死时对自己使用，不需要指定目标
        if (general.noRecoverUntilKill) return { error: '【燃己】：杀死角色前不能回复体力' }
        // 藏锋敛锐（爬塔战法）：满体力时可用桃，改为获得 1 点护甲
        const toArmor = general.peachToArmor === true && general.hp >= general.maxHp
        if (general.hp >= general.maxHp && !toArmor) return { error: '你已满血，不能使用【桃】' }
        if (cardIdx >= 0) general.hand.splice(cardIdx, 1)
        if (!card.virtual) {
            card.usedTurnSerial = state.turnSerial
            card.usedByIndex = indexOfGeneral(state, general)
            state.discard.push(card)
        }
        if (toArmor) {
            general.armorPoints = (general.armorPoints ?? 0) + 1
            addLog(state, `【${getGeneralName(general)}】使用${cardFullName(card)}，化为护甲（护甲 ${general.armorPoints}）`)
        } else {
            recoverHp(state, general, 1)
            addLog(state, `【${getGeneralName(general)}】使用${cardFullName(card)}，回复至 ${general.hp}/${general.maxHp}`)
        }
        markBasicUsed(general, BasicCardName.PEACH)
        if (!card.virtual) clearZhenyuOnHandBasic(general, String(card.name))
        // 咏怀（阮籍）：【桃】只以自己为目标
        noteTargetedCardRecord(state, [general], card)
        triggerLiangzhu(state, general)
        return
    }

    if (name === BasicCardName.DODGE) {
        return { error: '【闪】不能主动使用' }
    }
}


/** 武圣（关羽）：将红色牌当杀使用，走完整杀逻辑（含武器效果） */
export function handleWushengAttack(
    state: GameState,
    general: GeneralInstance,
    card: Card,
    cardIdx: number,
    targets: GeneralInstance[]
): { error: string } | void {
    // 杀次数限制：与 handleSlashUse / AI 报价共用 base.slashQuota 这一份口径。
    // 之前这里自算一份，漏了 cannotSlashTurn / huaibingCount / yingMark，武圣杀的次数和
    // 其他路径的报价对不上。
    const maxAttacks = slashQuotaThisTurn(state, general)
    // 「不计入次数限制」的【杀】既不占次数也不受上限约束，与 handleSlashUse 同一判据
    const ignoresQuota = slashIgnoresQuota(state, general, card, targets)
    if (slashQuotaApplies(state, general) && !ignoresQuota
        && state.attackUsedThisTurn >= maxAttacks) return { error: `每回合最多使用 ${maxAttacks} 张【杀】` }

    // 方天画戟：强化后敌众我寡时可额外指定最多2个目标；其余加成统一走 slashMaxTargets
    const isLastCard = general.hand.length === 1
    const hasFangtian = general.equip.weapon?.name === EquipmentCardName.FANGTIAN_HALBERD
        && !skillUseBlocked(state, general, 'weapon:fangtian')
    const maxTargets = slashMaxTargets(state, general, card)
    if (targets.length < 1 || targets.length > maxTargets) {
        return { error: maxTargets > 1 ? `【杀】最多指定${maxTargets}个目标` : '【杀】需要指定一个目标' }
    }
    if (hasFangtian && targets.length > 1) consumeSkillUse(state, general, 'weapon:fangtian')

    if (targets.some(t => t === general)) return { error: '不能对自己使用【杀】' }
    for (const t of targets) {
        if (kongchengBlocksTarget(t)) {
            return { error: `【${getGeneralName(t)}】发动【空城】，不能被【杀】指定` }
        }
    }
    for (const t of targets) {
        // 武圣②（界关羽）：使用【杀】无距离限制
        if (hasSkill(general, 'guanyu_jie_wusheng')) break
        // 武圣②（SP关羽）：本阶段对指定目标的前 X 张【杀】无距离限制
        if (guanyuSpSlashFree(state, general, t)) continue
        const rangeInfo = getAttackRange(general, t, state.generals)
        if (!rangeInfo.inRange) {
            return { error: distanceTooFarText(getGeneralName(t), rangeInfo) }
        }
    }

    general.hand.splice(cardIdx, 1)
    state.discard.push(card)
    // 武圣②（SP关羽）：记下这张【杀】属于谁，结算完毕时据此摸牌
    if (hasSkill(general, 'guanyu_sp_wusheng')
        && targets.some(t => guanyuSpSlashFree(state, general, t))) {
        ;(card as { __guanyuSpOwner?: number }).__guanyuSpOwner = state.generals.indexOf(general)
    }
    state.slashUsedThisTurn = (state.slashUsedThisTurn ?? 0) + 1
    const wushengCountedForLimit = slashQuotaApplies(state, general) && !ignoresQuota
    if (wushengCountedForLimit) state.attackUsedThisTurn++
    card.attackCountedThisTurn = wushengCountedForLimit
    markBasicUsed(general, BasicCardName.ATTACK)
    consumeWineBonus(state, general)

    const targetNames = targets.map(t => `【${getGeneralName(t)}】`).join('、')
    const convertLabel = hasSkill(general, 'guanping_sp_yiji') && !hasSkill(general, 'guanyu_wusheng')
        && !hasSkill(general, 'guanyu_jie_wusheng') ? '义继' : '武圣'
    addLog(state, `【${getGeneralName(general)}】发动【${convertLabel}】，将${suitSymbol(card.suit)}${valueName(card.value)}当杀对${targetNames}使用${hasFangtian && targets.length > 1 ? '（方天画戟）' : ''}`)

    // 激昂（孙策 / 界孙策）：武圣转化的【杀】必为红色，使用者与各目标分别决定是否摸牌
    askJiang(state, general)
    for (const t of targets) askJiang(state, t)

    const attackerIdx = state.generals.indexOf(general)
    const attackerDef = getGeneralById(general.generalId)

    for (let i = targets.length - 1; i >= 0; i--) {
        const target = targets[i]
        const targetIdx = state.generals.indexOf(target)

        // 仪法（钟琰）：其他角色使用【杀】指定你为目标后，其本回合手牌上限-1
        if (target !== general && target.alive && hasSkill(target, 'zhongyan_yifa')) {
            general.handLimitDelta = (general.handLimitDelta ?? 0) - 1
            addLog(state, `【${getGeneralName(target)}】【仪法】：【${getGeneralName(general)}】本回合手牌上限-1`)
        }

        // 智迟（陈宫）：本回合受到伤害后，【杀】对其无效
        if (isZhichiImmune(state, target)) {
            addLog(state, `【${getGeneralName(target)}】的【智迟】使【杀】对其无效`)
            continue
        }

        let tieqiPending = false
        if (hasSkill(general, 'machao_tieqi') && state.deck.length > 0) {
            tieqiPending = true
        }

        // 仁王盾：黑色杀无效（武圣杀一定是红色，不会触发）
        const requiredDodges = hasWushuangSkill(general) ? 2 : 1

        // 流离（谋大乔）：每回合限一次，弃一牌转移目标
        if (maybeDaqiaoMouLiuli(state, target, general, card, requiredDodges)) {
            continue
        }

        if (hasSkill(target, 'daqiao_liuli') && (target.hand.length > 0 || target.equip.weapon || target.equip.armor || target.equip.plus_horse || target.equip.minus_horse)) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: targetIdx,
                context: {
                    skillId: 'daqiao_liuli',
                    skillName: '流离',
                    description: '弃1张牌，将此杀转移给攻击范围内另一角色',
                    attackerIndex: attackerIdx,
                    attackCard: card,
                    requiredDodges,
                },
            })
            continue
        }

        state.pendingResponseQueue.unshift({
            type: ResponseType.DODGE,
            targetGeneralIndex: targetIdx,
            context: {
                attackerGeneralIndex: attackerIdx,
                requiredDodges,
                dodgesReceived: 0,
                attackCard: card,
            },
        })

        maybeZhuqueChain(state, general, target, card)
        // 守御（文聘 / 文聘-竞）：唯一目标体力值低于文聘时可弃牌转移或令此牌无效
        if (targets.length === 1) maybeWenpinShouyu(state, general, target, card)
        // 保城（严夫人）：距离 1 以内的角色成为【杀】唯一目标后，可改为【兵临城下】
        if (targets.length === 1) maybeYanfurenBaocheng(state, general, target, card, attackerIdx)

        // 同上面的单向分支：冲阵排在目标出【闪】之前
        const czPos2 = state.pendingResponseQueue.findIndex(p =>
            p.targetGeneralIndex === attackerIdx && pendingCtx(p).skillId === 'zhaoyun_sp_chongzhen')
        if (czPos2 > 0) {
            const [cz2] = state.pendingResponseQueue.splice(czPos2, 1)
            state.pendingResponseQueue.unshift(cz2)
        }

        if (hasSkill(general, 'machao_jie_tieqi') && state.deck.length > 0) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: attackerIdx,
                context: {
                    skillId: 'machao_jie_tieqi',
                    skillName: '铁骑',
                    description: `对【${getGeneralName(target)}】发动铁骑？判定后其须弃同花色牌，否则不能出闪`,
                    machao_tieqi_targetIndex: targetIdx,
                    attackCardId: card.id,
                },
            })
        } else if (hasSkill(general, 'machao_mou_tieqi')) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: attackerIdx,
                context: {
                    skillId: 'machao_mou_tieqi',
                    skillName: '铁骑',
                    description: `对【${getGeneralName(target)}】发动铁骑？其不能使用【闪】响应此【杀】且非锁定技失效，然后谋弈`,
                    machao_tieqi_targetIndex: targetIdx,
                    attackCardId: card.id,
                },
            })
        } else if (tieqiPending) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: attackerIdx,
                context: {
                    skillId: 'machao_tieqi',
                    skillName: '铁骑',
                    description: `对【${getGeneralName(target)}】发动铁骑？判定红色则目标不能出闪`,
                    machao_tieqi_targetIndex: targetIdx,
                    attackCardId: card.id,
                },
            })
        }


        // 谋溃（伏完）：摸一 / 弃一 / 两项都选；只有两项都选才在杀被抵消时反噬
        // 界伏完的谋溃是另一套结算，用 !hasSkill(..., 'fuwan_jie_moukui') 与旧伏完隔离
        if (hasSkill(general, 'fuwan_moukui') && !hasSkill(general, 'fuwan_jie_moukui')) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: attackerIdx,
                context: {
                    skillId: 'fuwan_moukui',
                    skillName: '谋溃',
                    description: moukuiDescription(target),
                    options: moukuiOptions(target),
                    fuwan_moukui_targetIndex: targetIdx,
                    attackerIndex: attackerIdx,
                    attackCard: card,
                    requiredDodges,
                },
            })
        }

        // 谋溃（界伏完）：使用【杀】指定其他角色为目标后，摸一张 / 弃其一张 / 两项都选
        if (hasSkill(general, 'fuwan_jie_moukui')) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: attackerIdx,
                context: {
                    skillId: 'fuwan_jie_moukui',
                    skillName: '谋溃',
                    description: moukuiJingDescription(target),
                    options: moukuiJingOptions(target),
                    fuwan_moukui_jingTargetIndex: targetIdx,
                    fuwan_moukui_jingCard: card,
                },
            })
        }

        maybeDoubleSwords(state, attackerIdx, targetIdx, card)
    }

    // 倾袭（界曹休）：使用【杀】时，由所有目标依次选择弃牌或伤害+1
    maybeJieQingxiOnUse(state, general, card, targets)
    // 凌人（曹婴）：使用【杀】指定目标后，猜测其中一名目标的手牌类别
    maybeCaoyingLingrenUse(state, general, card, targets)
    // 却敌（文鸯）：使用【杀】指定唯一目标后（放在 DODGE 之前询问）
    if (targets.length === 1) maybeWenyangQuedi(state, general, card.id, targets[0], 'slash')
    // 等力（高览）：使用【杀】指定目标时，体力值相等可摸一张牌
    maybeDengliTriggers(state, general, targets)
    // 绝围（族陆景）：成为伤害牌的目标后
    maybeJueweiIncoming(state, general, card, targets)
    // 指定目标时的常驻通知（如 SP太史慈【振锋】）：在整个目标循环后入队，保证先于【闪】询问结算
    runSlashTargetsHooks(state, general, card, targets)
    return
}


// ─── 锦囊牌 ──────────────────────────────────────────────────

/**
 * 好施（界鲁肃）：受益者获得牌后，直到鲁肃下个回合开始，
 * 其成为【杀】或普通锦囊牌的目标后可以交给鲁肃一张手牌。
 */
export function maybeHaoshiGuard(state: GameState, target: GeneralInstance): void {
    if (!target.alive) return
    const targetIdx = state.generals.indexOf(target)
    for (const owner of state.generals) {
        if (!owner.alive || !hasSkill(owner, 'lusu_jie_haoshi')) continue
        const recvIdx = owner.haoshiGuardReceiver
        if (recvIdx === undefined || recvIdx !== targetIdx) continue
        const recv = state.generals[recvIdx]
        if (!recv?.alive || recv.hand.length === 0) continue
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: recvIdx,
            context: {
                skillId: 'lusu_jie_haoshi_guard',
                skillName: '好施',
                description: `交给【${getGeneralName(owner)}】一张手牌`,
                lusu_jie_haoshi_guardOwnerIndex: state.generals.indexOf(owner),
            },
        })
        addLog(state, `【${getGeneralName(recv)}】可因【好施】交给【${getGeneralName(owner)}】一张手牌`)
        return
    }
}


/**
 * 舍宴（董允）：当你成为普通锦囊牌的目标时，可以令此牌额外指定或取消一名目标。
 * 目标在结算前即已确定，故这里压入询问并延迟整张牌的结算（与求援同一模式）。
 * 返回 true 表示本次用牌已延迟。
 */
export function maybeSheyanDefer(
    state: GameState,
    caster: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
    extra?: Record<string, unknown>,
): boolean {
    // 群体/全场锦囊在各自分支里另行询问（目标由引擎内部展开），这里不接管
    const selfExpandNames: string[] = [
        TrickCardName.BARBARIANS, TrickCardName.ARROWS,
        TrickCardName.PEACH_GARDEN, TrickCardName.HARVEST,
    ]
    if (selfExpandNames.includes(card.name)) return false
    const owner = targets.find(t => t.alive && t !== caster && hasSkill(t, 'dongyun_sheyan'))
    if (!owner) return false
    const ownerIdx = state.generals.indexOf(owner)
    const casterIdx = state.generals.indexOf(caster)
    const baseIndices = targets.map(t => state.generals.indexOf(t))
    const isBlack = card.suit === CardSuit.SPADE || card.suit === CardSuit.CLUB
    const candidates = state.generals
        .map((g, idx) => ({ g, idx }))
        .filter(({ g, idx }) => {
            if (!g.alive || idx === ownerIdx || idx === casterIdx) return false
            // 已是目标：可以选择令此牌对其无效
            if (baseIndices.includes(idx)) return true
            if (hasWeimu(g) && isBlack) return false
            if (isZhichiImmune(state, g)) return false
            if (card.name === TrickCardName.DUEL
                && kongchengBlocksTarget(g)) return false
            if (card.name === TrickCardName.FIRE_ATTACK && g.hand.length === 0) return false
            return true
        })
        .map(({ idx }) => idx)
    if (candidates.length === 0) return false
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: ownerIdx,
        context: {
            skillId: 'dongyun_sheyan',
            skillName: '舍宴',
            description: '令此牌额外指定一名目标；若选择已是目标的角色，则此牌对其无效',
            candidateIndices: candidates,
            dongyun_sheyan_cardName: card.name,
            dongyun_sheyan_defer: true,
            dongyun_sheyan_ownerIndex: ownerIdx,
            dongyun_sheyan_casterIndex: casterIdx,
            dongyun_sheyan_cardId: card.id,
            dongyun_sheyan_baseTargets: baseIndices,
            dongyun_sheyan_extra: extra ?? {},
        },
    })
    addLog(state, `【${getGeneralName(owner)}】可发动【舍宴】`)
    return true
}


/** 舍宴结算（或放弃）后，按新的目标列表继续本次用牌 */
export function resumeSheyanUse(state: GameState, ctx: PendingContext, chosenIndex?: number): void {
    const owner = state.generals[(ctx.dongyun_sheyan_ownerIndex as number)]
    const caster = state.generals[(ctx.dongyun_sheyan_casterIndex as number)]
    if (!caster?.alive) return
    const cardIdx = caster.hand.findIndex(c => c.id === ctx.dongyun_sheyan_cardId)
    if (cardIdx === -1) return
    const card = caster.hand[cardIdx]
    const baseIndices = [...((ctx.dongyun_sheyan_baseTargets as number[]) ?? [])]
    const baseTargets = resolveTargets(state, { targetIndices: baseIndices })
    if (baseTargets.length === 0) return
    const resumeExtra = {
        ...((ctx.dongyun_sheyan_extra as Record<string, unknown>) ?? {}),
        __sheyanResume: true,
    }
    const chosen = chosenIndex === undefined ? undefined : state.generals[chosenIndex]
    if (!chosen?.alive) {
        handleTrickCard(state, caster, card, cardIdx, baseTargets, resumeExtra)
        return
    }
    if (baseIndices.includes(chosenIndex as number)) {
        // 已是目标：令此牌对其无效（铁索连环的目标是显式列表，直接移除更贴合“取消目标”）
        if (card.name === TrickCardName.IRON_CHAIN && baseTargets.length > 1) {
            const kept = baseTargets.filter(t => t !== chosen)
            addLog(state, `【${getGeneralName(owner)}】发动【舍宴】，【${getGeneralName(chosen)}】不再是${cardDisplayName(card)}的目标`)
            handleTrickCard(state, caster, card, cardIdx, kept, resumeExtra)
            return
        }
        chosen.sheyanTrick = { name: card.name, turn: state.turnSerial ?? 0 }
        addLog(state, `【${getGeneralName(owner)}】发动【舍宴】，${cardDisplayName(card)}对【${getGeneralName(chosen)}】无效`)
        handleTrickCard(state, caster, card, cardIdx, baseTargets, resumeExtra)
        return
    }
    addLog(state, `【${getGeneralName(owner)}】发动【舍宴】，${cardDisplayName(card)}对【${getGeneralName(chosen)}】也生效`)
    const first = handleTrickCard(state, caster, card, cardIdx, baseTargets, resumeExtra)
    if (first && 'error' in first) {
        addLog(state, `【舍宴】${first.error}`)
        return
    }
    // 非目标角色成为额外目标：排在本次结算之后单独生效（各自有无懈窗口）
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: chosenIndex as number,
        context: {
            autoExecute: true,
            skillId: 'dongyun_sheyan_extra',
            dongyun_sheyan_casterIndex: ctx.dongyun_sheyan_casterIndex,
            dongyun_sheyan_extraTarget: chosenIndex,
            dongyun_sheyan_cardId: card.id,
            dongyun_sheyan_extra: ctx.dongyun_sheyan_extra ?? {},
        },
    })
}


/** 舍宴的额外目标：在本次结算完成后单独生效一次 */
export function resumeSheyanExtra(state: GameState, ctx: PendingContext): void {
    const caster = state.generals[(ctx.dongyun_sheyan_casterIndex as number)]
    const target = state.generals[(ctx.dongyun_sheyan_extraTarget as number)]
    if (!caster?.alive || !target?.alive) return
    const card = state.discard.find(c => c.id === ctx.dongyun_sheyan_cardId)
        ?? caster.hand.find(c => c.id === ctx.dongyun_sheyan_cardId)
    if (!card) return
    const outcome = handleTrickCard(state, caster, card, -1, [target], {
        ...((ctx.dongyun_sheyan_extra as Record<string, unknown>) ?? {}),
        __sheyanResume: true,
        __sheyanSecond: true,
        __sheyanAdded: true,
    })
    if (outcome && 'error' in outcome) addLog(state, `【舍宴】${outcome.error}`)
}


/** 锦囊 case 的公共入参：switch 之前已就绪的局部量与参数 */
export interface TrickCaseArgs {
    state: GameState
    general: GeneralInstance
    card: Card
    targets: GeneralInstance[]
    triggerJizhi: boolean
    isBlackCard: boolean
    aoeExclude: number[]
    extra: Record<string, unknown> | undefined
}


/** DRAW_TWO 的结算（自 handleTrickCard 的 switch 提取） */
export function resolveTrickDrawTwo(a: TrickCaseArgs): { error: string } | void {
    const { state, general, card, targets, triggerJizhi, isBlackCard, aoeExclude, extra } = a
    addLog(state, `【${getGeneralName(general)}】使用${cardFullName(card)}`)

    const gIdx = state.generals.indexOf(general)
    const effect: DeferredTrickEffect = { type: 'draw_two', userIndex: gIdx, targetIndex: -1, triggerJizhi: false }
    const deferred = pushNegateCheck(state, card.name, gIdx, -1, getGeneralName(general), effect, undefined, card.id, card.unavoidable === true)
    if (!deferred) {
        executeDeferredTrickEffect(state, effect)
    }
}


/** DISMANTLE 的结算（自 handleTrickCard 的 switch 提取） */
export function resolveTrickDismantle(a: TrickCaseArgs): { error: string } | void {
    const { state, general, card, targets, triggerJizhi, isBlackCard, aoeExclude, extra } = a
    if (targets.length !== 1) return { error: '需要指定目标' }
    const target = targets[0]
    addLog(state, `【${getGeneralName(general)}】对【${getGeneralName(target)}】使用${cardFullName(card)}`)

    const gIdx = state.generals.indexOf(general)
    const tIdx = state.generals.indexOf(target)
    const effect: DeferredTrickEffect = { type: 'dismantle', userIndex: gIdx, targetIndex: tIdx, triggerJizhi: false }
    const deferred = pushNegateCheck(state, card.name, gIdx, tIdx, getGeneralName(target), effect, undefined, card.id, card.unavoidable === true)
    if (!deferred) {
        executeDeferredTrickEffect(state, effect)
    }
}


/** STEAL 的结算（自 handleTrickCard 的 switch 提取） */
export function resolveTrickSteal(a: TrickCaseArgs): { error: string } | void {
    const { state, general, card, targets, triggerJizhi, isBlackCard, aoeExclude, extra } = a
    if (targets.length !== 1) return { error: '需要指定目标' }
    const target = targets[0]
    addLog(state, `【${getGeneralName(general)}】对【${getGeneralName(target)}】使用${cardFullName(card)}`)

    const gIdx = state.generals.indexOf(general)
    const tIdx = state.generals.indexOf(target)
    const effect: DeferredTrickEffect = { type: 'steal', userIndex: gIdx, targetIndex: tIdx, triggerJizhi: false }
    const deferred = pushNegateCheck(state, card.name, gIdx, tIdx, getGeneralName(target), effect, undefined, card.id, card.unavoidable === true)
    if (!deferred) {
        executeDeferredTrickEffect(state, effect)
    }
}


/** 洞烛先机：卜算 2，然后摸 2 张 */
export function resolveTrickCandle(a: TrickCaseArgs): { error: string } | void {
    const { state, general, card } = a
    addLog(state, `【${getGeneralName(general)}】使用${cardFullName(card)}`)

    const gIdx = state.generals.indexOf(general)
    const effect: DeferredTrickEffect = {
        type: 'candle', userIndex: gIdx, targetIndex: -1, triggerJizhi: false,
        extra: { effectLabel: TrickCardName.CANDLE },
    }
    const deferred = pushNegateCheck(state, card.name, gIdx, -1, getGeneralName(general), effect, undefined, card.id, card.unavoidable === true)
    if (!deferred) {
        executeDeferredTrickEffect(state, effect)
    }
}


/** 逐近弃远：与目标距离大于 1 则弃置其一张牌，距离等于 1 则获得其一张牌 */
export function resolveTrickNearFar(a: TrickCaseArgs): { error: string } | void {
    const { state, general, card, targets } = a
    if (targets.length !== 1) return { error: '需要指定目标' }
    const target = targets[0]
    const gIdx = state.generals.indexOf(general)
    const tIdx = state.generals.indexOf(target)
    const distance = getAttackRange(general, target, state.generals).distance
    const stealRange = distance <= 1
    addLog(state, `【${getGeneralName(general)}】对【${getGeneralName(target)}】使用${cardFullName(card)}（距离${distance}，${stealRange ? '获得' : '弃置'}其一张牌）`)

    const effect: DeferredTrickEffect = {
        type: stealRange ? 'steal' : 'dismantle',
        userIndex: gIdx, targetIndex: tIdx, triggerJizhi: false,
        extra: { effectLabel: TrickCardName.NEAR_FAR },
    }
    const deferred = pushNegateCheck(state, card.name, gIdx, tIdx, getGeneralName(target), effect, undefined, card.id, card.unavoidable === true)
    if (!deferred) {
        executeDeferredTrickEffect(state, effect)
    }
}


/** ARROWS 的结算（自 handleTrickCard 的 switch 提取） */
/** 爬塔模式单体锦囊：统一走「无懈可击 → 延迟效果」两步 */
function resolveRogueSingleTarget(
    a: TrickCaseArgs,
    type: string,
    extra: TrickEffectExtra,
): { error: string } | void {
    const { state, general, card, targets } = a
    if (targets.length !== 1) return { error: '需要指定目标' }
    const target = targets[0]
    if (target === general) return { error: '不能对自己使用这张牌' }
    addLog(state, `【${getGeneralName(general)}】对【${getGeneralName(target)}】使用${cardFullName(card)}`)
    const gIdx = state.generals.indexOf(general)
    const tIdx = state.generals.indexOf(target)
    const effect: DeferredTrickEffect = { type, userIndex: gIdx, targetIndex: tIdx, triggerJizhi: false, extra }
    const deferred = pushNegateCheck(state, card.name, gIdx, tIdx, getGeneralName(target), effect, undefined, card.id, card.unavoidable === true)
    if (!deferred) executeDeferredTrickEffect(state, effect)
}


/** 兵临城下：展示牌堆顶四张牌，依次对目标使用其中的【杀】，其余按原顺序放回牌堆顶 */
export function resolveTrickBinglin(a: TrickCaseArgs): { error: string } | void {
    return resolveRogueSingleTarget(a, 'binglin', { effectLabel: TrickCardName.BINGLIN })
}


/** 出其不意：展示目标一张手牌，花色与这张牌不同则其受到 1 点伤害 */
export function resolveTrickChuyi(a: TrickCaseArgs): { error: string } | void {
    return resolveRogueSingleTarget(a, 'chuyi', {
        effectLabel: TrickCardName.CHUYI, trickSuit: a.card.suit,
    })
}


/** 树上开花：弃置至多两张牌，摸等量的牌（弃置装备牌则额外多摸一张） */
export function resolveTrickShushang(a: TrickCaseArgs): { error: string } | void {
    const { state, general, card } = a
    addLog(state, `【${getGeneralName(general)}】使用${cardFullName(card)}`)
    const gIdx = state.generals.indexOf(general)
    // 对自己使用：与洞烛先机一样不带目标下标，避免把目标侧的技能（贞烈 / 舍宴等）引到自己身上
    const effect: DeferredTrickEffect = {
        type: 'shushang', userIndex: gIdx, targetIndex: -1, triggerJizhi: false,
        extra: { effectLabel: TrickCardName.SHUSHANG },
    }
    const deferred = pushNegateCheck(state, card.name, gIdx, -1, getGeneralName(general), effect, undefined, card.id, card.unavoidable === true)
    if (!deferred) executeDeferredTrickEffect(state, effect)
}


/** 水淹七军：目标弃置装备区所有牌，或受到 1 点伤害 */
export function resolveTrickShuiyan(a: TrickCaseArgs): { error: string } | void {
    return resolveRogueSingleTarget(a, 'shuiyan', {
        effectLabel: TrickCardName.SHUIYAN, sourceCardId: a.card.id,
    })
}


/** 趁火打劫：展示目标一张手牌，其交给你或受到你造成的 1 点伤害 */
export function resolveTrickChenhuo(a: TrickCaseArgs): { error: string } | void {
    return resolveRogueSingleTarget(a, 'chenhuo', {
        effectLabel: TrickCardName.CHENHUO, sourceCardId: a.card.id,
    })
}


/** 推心置腹：获得目标区域内至多两张牌，然后交给其等量的手牌 */
export function resolveTrickTuixin(a: TrickCaseArgs): { error: string } | void {
    return resolveRogueSingleTarget(a, 'tuixin', { effectLabel: TrickCardName.TUIXIN })
}


/**
 * 瞒天过海：对一至两名区域内有牌的其他角色，依次获得其一张牌，然后交给其一张牌。
 *
 * 无懈可击按「一张牌一次」处理：只在第一个目标前开一次窗口；第二个目标在
 * `dongzhao-skills` 的取牌→交牌链里续跑（`executeDeferredMantian`）。
 */
export function resolveTrickMantian(a: TrickCaseArgs): { error: string } | void {
    const { state, general, card, targets } = a
    if (targets.length === 0 || targets.length > 2) {
        return { error: '【瞒天过海】需要指定一至两名目标' }
    }
    const targetIndices: number[] = []
    for (const t of targets) {
        if (t === general) return { error: '【瞒天过海】不能对自己使用' }
        if (!t.alive) return { error: '【瞒天过海】的目标须为存活角色' }
        const areaCount = t.hand.length + t.judgeZone.length
            + Object.values(t.equip).filter(Boolean).length
        if (areaCount === 0) return { error: '【瞒天过海】的目标区域里没有牌' }
        targetIndices.push(state.generals.indexOf(t))
    }
    addLog(state, `【${getGeneralName(general)}】使用${cardFullName(card)}对${targets
        .map(t => `【${getGeneralName(t)}】`).join('、')}`)
    const gIdx = state.generals.indexOf(general)
    const effect: DeferredTrickEffect = {
        type: 'mantian',
        userIndex: gIdx,
        targetIndex: targetIndices[0],
        triggerJizhi: false,
        extra: {
            effectLabel: TrickCardName.MANTIAN_GUOHAI,
            mantianRest: targetIndices.slice(1),
        },
    }
    const deferred = pushNegateCheck(state, card.name, gIdx, targetIndices[0],
        getGeneralName(targets[0]), effect, undefined, card.id, card.unavoidable === true)
    if (!deferred) executeDeferredTrickEffect(state, effect)
}


/** 兵临城下：展示牌堆顶四张牌，逐张使用其中的【杀】，其余按原顺序放回牌堆顶 */
export function startBinglin(state: GameState, caster: GeneralInstance, targetIdx: number): void {
    const revealed = state.deck.splice(0, Math.min(4, state.deck.length))
    if (revealed.length === 0) {
        addLog(state, `【${getGeneralName(caster)}】【兵临城下】牌堆为空，无事发生`)
        return
    }
    addLog(state, `【${getGeneralName(caster)}】【兵临城下】展示牌堆顶${revealed.length}张牌：${revealed.map(c => cardFullName(c)).join('、')}`)
    binglinStep(state, caster, targetIdx, revealed, 0, [])
}


/**
 * 兵临城下的续跑：从 `from` 起找下一张【杀】并对目标使用。
 * 每张【杀】可能引出【闪】等询问，队列非空时把剩余工作挂成自动执行询问，等队列清空再继续。
 */
export function binglinStep(
    state: GameState,
    caster: GeneralInstance,
    targetIdx: number,
    revealed: Card[],
    from: number,
    usedIds: string[],
): void {
    const target = state.generals[targetIdx]
    let nextIndex = from
    for (let i = from; i < revealed.length; i++) {
        nextIndex = i + 1
        const card = revealed[i]
        if (!isSlashCard(card)) continue
        if (!caster.alive || !target?.alive) break
        // 牌从展示区进入手牌再使用：走完整【杀】结算（防具、闪、加伤）
        // 距离不限：这是【兵临城下】的效果在用牌，不是使用者在按自己的攻击范围出杀
        caster.hand.push(card)
        const handIdx = caster.hand.length - 1
        const slashUsedBefore = state.attackUsedThisTurn
        const slashLimitBefore = caster.slashLimitDelta ?? 0
        caster.slashLimitDelta = slashLimitBefore + 1
        card.noRange = true
        const outcome = dispatchCardUse(state, caster, card, handIdx, [target])
        delete card.noRange
        caster.slashLimitDelta = slashLimitBefore
        if (outcome && 'error' in outcome) {
            // 不能用（例如目标已不能被指定）：牌退回展示区，稍后按原顺序放回牌堆顶
            const backIdx = caster.hand.findIndex(c => c.id === card.id)
            if (backIdx >= 0) caster.hand.splice(backIdx, 1)
            addLog(state, `【${getGeneralName(caster)}】【兵临城下】的${cardFullName(card)}不能使用（${outcome.error}）`)
            continue
        }
        usedIds.push(card.id)
        state.attackUsedThisTurn = Math.min(state.attackUsedThisTurn, slashUsedBefore)
        addLog(state, `【${getGeneralName(caster)}】【兵临城下】对【${getGeneralName(target)}】使用${cardFullName(card)}`)
        if (state.pendingResponseQueue.length > 0) {
            state.pendingResponseQueue.push({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: state.generals.indexOf(caster),
                context: {
                    autoExecute: true,
                    skillId: 'rogue_binglin_next',
                    rogue_binglin_next_casterIndex: state.generals.indexOf(caster),
                    rogue_binglin_next_targetIndex: targetIdx,
                    rogue_binglin_next_cards: revealed,
                    rogue_binglin_next_index: nextIndex,
                    rogue_binglin_next_usedIds: usedIds,
                },
            })
            return
        }
    }
    // 剩余（未被使用的）牌按原顺序放回牌堆顶
    const unused = revealed.filter(c => !usedIds.includes(c.id))
    if (unused.length > 0) {
        state.deck.unshift(...unused)
        addLog(state, `【兵临城下】未使用的${unused.map(c => cardFullName(c)).join('、')}按原顺序放回牌堆顶`)
    }
}


/** 兵临城下的自动执行续跑入口（auto-execute 表回调） */
export function binglinResume(state: GameState, caster: GeneralInstance, ctx: PendingContext): void {
    const targetIdx = (ctx.rogue_binglin_next_targetIndex as number) ?? -1
    const revealed = (ctx.rogue_binglin_next_cards as Card[]) ?? []
    const from = (ctx.rogue_binglin_next_index as number) ?? 0
    const usedIds = (ctx.rogue_binglin_next_usedIds as string[]) ?? []
    binglinStep(state, caster, targetIdx, revealed, from, usedIds)
}


/** HARVEST 的结算（自 handleTrickCard 的 switch 提取） */
export function resolveTrickHarvest(a: TrickCaseArgs): { error: string } | void {
    const { state, general, card, targets, triggerJizhi, isBlackCard, aoeExclude, extra } = a
    addLog(state, `【${getGeneralName(general)}】使用${cardFullName(card)}`)

    // 群体锦囊从使用者开始按逆时针结算；只有统率三军允许人类改选方向
    const fixedDirection = (state.mode !== undefined && state.mode !== GameMode.CLASSIC)
        || isSpireVariant(state.variant)
    const direction = fixedDirection
        ? 'counterclockwise'
        : ((extra?.direction as string) || 'counterclockwise')
    const allTargets = getDirectionalTargets(state, general, direction)
    const allWithSelf = [general, ...allTargets]
        .filter(t => !aoeExclude.includes(state.generals.indexOf(t)))
    // 谦雅按名义目标触发（智迟只是令牌无效，角色仍已成为目标）
    const qianyaTargets = allWithSelf.filter(t => t.alive)
    // 咏怀（阮籍）：群体锦囊按名义目标记账
    noteTargetedCardRecord(state, qianyaTargets, card)
    // 智迟（陈宫）：普通锦囊牌对其无效
    const alive = allWithSelf.filter(g => {
        if (isZhichiImmune(state, g)) {
            addLog(state, `【${getGeneralName(g)}】的【智迟】使【五谷丰登】对其无效`)
            return false
        }
        return g.alive
    })
    const gIdx = state.generals.indexOf(general)

    const harvestCards = drawCards(state, alive.length)
    noteDeckDraws(state, harvestCards, { cause: 'card' })
    addLog(state, `五谷丰登翻出 ${harvestCards.length} 张牌：${harvestCards.map(c => cardFullName(c)).join('、')}`)
    state.harvestPool = harvestCards

    for (let i = alive.length - 1; i >= 0; i--) {
        const tIdx = state.generals.indexOf(alive[i])
        state.pendingResponseQueue.unshift({
                    type: ResponseType.HARVEST_PICK,
                    targetGeneralIndex: tIdx,
                    context: {
                        sourceGeneralIndex: gIdx,
                        sourceCardId: card.id,
                        needsNegate: true,
                        trickCardName: card.name,
                        trickTargetName: getGeneralName(alive[i]),
                    },
                })
    }
    // 谦雅（孙乾）：成为【五谷丰登】的目标后
    for (const t of qianyaTargets) maybeQianya(state, t)
}


/** FIRE_ATTACK 的结算（自 handleTrickCard 的 switch 提取） */
export function resolveTrickFireAttack(a: TrickCaseArgs): { error: string } | void {
    const { state, general, card, targets, triggerJizhi, isBlackCard, aoeExclude, extra } = a
    if (targets.length !== 1) return { error: '【火攻】需要指定一个目标' }
    // 火攻可以打自己：目标合法性（存活 / 有手牌 / 帷幕）已在 handleTrickCard 移除手牌之前校验过，
    // 这里只做兜底，不再排除自己。
    const fireTarget = targets[0]
    if (!fireTarget.alive) return { error: '【火攻】的目标须为存活角色' }
    if (fireTarget.hand.length === 0) return { error: '【火攻】的目标须有手牌' }
    if (hasWeimu(fireTarget) && isBlackCard) {
        return { error: `【${getGeneralName(fireTarget)}】发动【帷幕】，不能被黑色锦囊指定` }
    }
    const faGIdx = state.generals.indexOf(general)
    const faTIdx = state.generals.indexOf(fireTarget)
    addLog(state, `【${getGeneralName(general)}】对【${getGeneralName(fireTarget)}】使用${cardFullName(card)}`)
    const faEffect: DeferredTrickEffect = {
        type: 'fire_attack', userIndex: faGIdx, targetIndex: faTIdx, triggerJizhi: false,
        extra: { fireAttackCardId: card.id },
    }
    const faDeferred = pushNegateCheck(state, card.name, faGIdx, faTIdx, getGeneralName(fireTarget), faEffect, undefined, card.id, card.unavoidable === true)
    if (!faDeferred) executeDeferredTrickEffect(state, faEffect)
}


/** IRON_CHAIN 的结算（自 handleTrickCard 的 switch 提取） */
export function resolveTrickIronChain(a: TrickCaseArgs): { error: string } | void {
    const { state, general, card, targets, triggerJizhi, isBlackCard, aoeExclude, extra } = a
    // 【铁索连环】常规最多两名目标；爬塔“锁江连舟”战法会放开上限
    const lhMaxTargets = general.ironChainAnyTargets ? 99 : 2
    if (targets.length < 1 || targets.length > lhMaxTargets) {
        return { error: lhMaxTargets > 2 ? '【铁索连环】需要指定至少1个目标' : '【铁索连环】需要指定 1-2 个目标' }
    }
    for (const t of targets) {
        if (hasWeimu(t) && isBlackCard) {
            return { error: `【${getGeneralName(t)}】发动【帷幕】，不能被黑色锦囊指定` }
        }
    }
    const gIdx = state.generals.indexOf(general)
    const tIdxs = targets.map(t => state.generals.indexOf(t))
    addLog(state, `【${getGeneralName(general)}】使用${cardFullName(card)}：${targets.map(t => getGeneralName(t)).join('、')}`)
    const effect: DeferredTrickEffect = {
        type: 'iron_chain', userIndex: gIdx, targetIndex: tIdxs[0], triggerJizhi: false,
        extra: { targetIndices: tIdxs },
    }
    const deferred = pushNegateCheck(state, card.name, gIdx, tIdxs[0], getGeneralName(targets[0]), effect, undefined, card.id, card.unavoidable === true)
    if (!deferred) executeDeferredTrickEffect(state, effect)
}


/**
 * 【以逸待劳】的己方目标集合：自己 + 同阵营其他存活角色。
 * 排除已被【謇谔②】/【问计】/【调虎离山】屏蔽的角色、智迟免疫者，
 * 以及黑色锦囊下的【帷幕】角色（♣Q 的以逸待劳是黑色普通锦囊）。
 */
export function yiyiTargetIndices(
    state: GameState,
    general: GeneralInstance,
    card: Card,
    aoeExclude: readonly number[] = [],
): number[] {
    const isBlack = card.suit === CardSuit.SPADE || card.suit === CardSuit.CLUB
    const result: number[] = []
    for (let idx = 0; idx < state.generals.length; idx++) {
        const g = state.generals[idx]
        if (!g.alive || g.faction !== general.faction) continue
        if (aoeExclude.includes(idx)) continue
        if (g.wenjiShadow || g.diaohuShadow) continue
        if (g !== general && g.jianEImmuneThisTurn === true) continue
        if (g !== general && isBlack && hasWeimu(g)) continue
        result.push(idx)
    }
    return result
}


/** 调虎离山：令一至两名其他角色暂时离场（不计距离与座次、不能用牌、不能成为牌的目标），然后摸一张牌 */
export function resolveTrickDiaohu(a: TrickCaseArgs): { error: string } | void {
    const { state, general, card, targets, isBlackCard } = a
    if (targets.length === 0 || targets.length > 2) {
        return { error: '【调虎离山】需要指定一至两名其他角色' }
    }
    if (new Set(targets).size !== targets.length) {
        return { error: '【调虎离山】的目标不能重复' }
    }
    for (const t of targets) {
        if (t === general) return { error: '【调虎离山】不能对自己使用' }
        if (!t.alive) return { error: '【调虎离山】的目标须为存活角色' }
        if (t.wenjiShadow || t.diaohuShadow) {
            return { error: `【${getGeneralName(t)}】当前不能成为牌的目标` }
        }
        if (hasWeimu(t) && isBlackCard) {
            return { error: `【${getGeneralName(t)}】发动【帷幕】，不能被黑色锦囊指定` }
        }
    }
    const gIdx = state.generals.indexOf(general)
    const targetIndices = targets.map(t => state.generals.indexOf(t))
    addLog(state, `【${getGeneralName(general)}】对${targets
        .map(t => `【${getGeneralName(t)}】`).join('、')}使用${cardFullName(card)}`)
    const effect: DeferredTrickEffect = {
        type: 'diaohu',
        userIndex: gIdx,
        targetIndex: targetIndices[0],
        triggerJizhi: false,
        extra: {
            effectLabel: TrickCardName.DIAOHU_LISHAN,
            targetIndices,
            sourceCardId: card.id,
        },
    }
    const deferred = pushNegateCheck(state, card.name, gIdx, targetIndices[0],
        getGeneralName(targets[0]), effect, undefined, card.id, card.unavoidable === true)
    if (!deferred) executeDeferredTrickEffect(state, effect)
}

/** 以逸待劳：己方所有角色各摸两张牌，然后各弃置两张牌 */
export function resolveTrickYiyi(a: TrickCaseArgs): { error: string } | void {
    const { state, general, card, aoeExclude, extra } = a
    const gIdx = state.generals.indexOf(general)
    const fixedDirection = (state.mode !== undefined && state.mode !== GameMode.CLASSIC)
        || isSpireVariant(state.variant)
    const direction = fixedDirection
        ? 'counterclockwise'
        : ((extra?.direction as string) || 'counterclockwise')
    const ordered = [general, ...getDirectionalTargets(state, general, direction)]
    const named = ordered.filter(t => t.alive && t.faction === general.faction
        && !aoeExclude.includes(state.generals.indexOf(t))
        && !t.wenjiShadow && !t.diaohuShadow
        && (t === general || t.jianEImmuneThisTurn !== true)
        && !(t !== general && (card.suit === CardSuit.SPADE || card.suit === CardSuit.CLUB) && hasWeimu(t)))
    if (named.length === 0) {
        addLog(state, `【${getGeneralName(general)}】使用${cardFullName(card)}，没有目标`)
        return
    }
    // 谦雅按名义目标触发；咏怀（阮籍）按名义目标记账
    noteTargetedCardRecord(state, named, card)
    for (const t of named) maybeQianya(state, t)

    const effective = named.filter(t => {
        if (isZhichiImmune(state, t)) {
            addLog(state, `【${getGeneralName(t)}】的【智迟】使【以逸待劳】对其无效`)
            return false
        }
        return true
    })
    if (effective.length === 0) {
        addLog(state, `【以逸待劳】对${named.map(t => `【${getGeneralName(t)}】`).join('、')}无效`)
        return
    }
    const targetIndices = effective.map(t => state.generals.indexOf(t))
    addLog(state, `【${getGeneralName(general)}】使用${cardFullName(card)}，目标：${effective
        .map(t => `【${getGeneralName(t)}】`).join('、')}`)
    const effect: DeferredTrickEffect = {
        type: 'yiyi',
        userIndex: gIdx,
        targetIndex: targetIndices[0],
        triggerJizhi: false,
        extra: {
            effectLabel: TrickCardName.YIYI_DAILAO,
            targetIndices,
        },
    }
    const deferred = pushNegateCheck(state, card.name, gIdx, targetIndices[0],
        getGeneralName(effective[0]), effect, undefined, card.id, card.unavoidable === true)
    if (!deferred) executeDeferredTrickEffect(state, effect)
}


/** BORROW_SWORD 的结算（自 handleTrickCard 的 switch 提取） */
export function resolveTrickBorrowSword(a: TrickCaseArgs): { error: string } | void {
    const { state, general, card, targets, triggerJizhi, isBlackCard, aoeExclude, extra } = a
    // targets[0] = 持有武器的角色（被命令者），targets[1] = 杀的目标
    if (targets.length < 2) return { error: '借刀杀人需要指定两个目标' }
    const weaponHolder = targets[0]
    const killTarget = targets[1]
    if (!weaponHolder.equip.weapon) return { error: '第一个目标必须有武器' }
    if (weaponHolder === killTarget) return { error: '两个目标不能相同' }

    addLog(state, `【${getGeneralName(general)}】对【${getGeneralName(weaponHolder)}】使用${cardFullName(card)}，要求对【${getGeneralName(killTarget)}】出杀`)

    const gIdx = state.generals.indexOf(general)
    const tIdx = state.generals.indexOf(weaponHolder)
    const killIdx = state.generals.indexOf(killTarget)
    const effect: DeferredTrickEffect = {
        type: 'borrow_sword', userIndex: gIdx, targetIndex: tIdx, triggerJizhi: false,
        extra: { killTargetIndex: killIdx }
    }
    const deferred = pushNegateCheck(state, card.name, gIdx, tIdx, getGeneralName(weaponHolder), effect, undefined, card.id, card.unavoidable === true)
    if (!deferred) {
        executeDeferredTrickEffect(state, effect)
    }
}

import { handleTrickCard, handleEquipCard } from './card-play-tricks'
import { fuyinVoidsCard, kongchengBlocksTarget } from '../target-predicates'
import { markZhenqiaoRepeat } from './liubei-shan-skills'
import { noteYangjuCardUse } from './machao-shan-skills'
import { maybeZhuweiMultiTarget } from './lukang-shan-skills'
export { handleTrickCard, handleEquipCard } from './card-play-tricks'

import { moukuiOptions, moukuiDescription, moukuiJingOptions, moukuiJingDescription, resolveMoukuiJingAfter, triggerQianliu, maybeZhongxin, maybeZhongyong, consumeWineBonus, getDirectionalTargets, triggerJianjiang, markBasicUsed, slashSuitOf, noteSlashTargetResolved, isCardUsableAsAttack, triggerLonglin, triggerKangkai, triggerJianzheng, isAoeTrickCard, markJianETargets, maybeDanyi, maybeJueweiIncoming, maybeQiuxinResolve, maybeFuning, noteXiaofanCategory, noteTuishiDamageCard, maybeTuishiNullify, maybeDuojingSlash } from './card-play-tail'
export type { SkillUseCaseArgs } from './card-play-tail'
export { runZhendanSkill, runQiangyiSkill, runFanJianSkill, runZhanJueSkill, runDuwuSkill, useCaseZhaoyunShenLonghun, useCaseGuanyinpingHuxiao, useCaseGuanyinpingWuji, useCaseJiangwanJincui, useCaseChenqunPindi, useCaseXunyuQuhu, useCaseTaishiciTianyi, useCaseGaoshunXianzhen, useCaseZhurongChangbiao, useCaseGanningShenPoxi, resolveGanningShenPoxiPick, useCaseLvmengJieGongxin, useCaseCaoxingLiushi, useCaseZhangzhaoZhijian, useCaseLusuDimeng, useCaseLusuJieDimeng, useCaseFeiyiYanru, useCaseLiyanDuliang, useCaseXuhuangXingZhiyan, useCasePangtongSpGuolun, useCaseXushuJianyan, confirmXushuJianyanKind, respondXushuJianyanTarget, useCaseJianyongQiaoshuo, useCaseBulianshiAnxu, useCaseZhoufangDuanfa, useCaseDongzhuoJiuse, useCaseWolongHuoji, useCaseHubanHuiyun, useCaseXushaoPingjian, useCaseSimayiShenZhiheng, useCasePangtongLianhuan, useCasePangtongNiepan, useCaseYanliangShuangxiong, moukuiOptions, moukuiDescription, moukuiJingOptions, moukuiJingDescription, triggerMoukuiJingOnUse, moukuiJingUseTargets, pushMoukuiJingSettle, resolveMoukuiJingAfter, fenweiOptions, triggerQianliu, zhongxinAvailableOf, maybeZhongxin, maybeZhongyong, consumeWineBonus, getDirectionalTargets, triggerJianjiang, virtualSlashTargetIndices, slashTargetsInRange, useVirtualSlash, isDamageCard, pushToGeneralPile, markBasicUsed, slashSuitOf, noteSlashTargetResolved, isCardUsableAsAttack, swapSeats, triggerLonglin, triggerKangkai, triggerJianzheng, isAoeTrickCard, markJianETargets, maybeDanyi, maybeJuewei, maybeJueweiIncoming, resolveJueweiRepeat, maybeQiuxinResolve, triggerCongshi, maybeFuning, queueNextTongxieSlash, noteXiaofanCategory, countTuishiFailures, noteTuishiDamageCard, maybeTuishiNullify, maybeDuojingSlash } from './card-play-tail'





