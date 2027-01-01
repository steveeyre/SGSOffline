import { enterDiscardPile } from './card-loss-hooks'
/**
 * 使用牌的统一入口：前置合法性校验（禁手牌 / 止息 / 屯储 / 次数与目标限制）、
 * 技能转化渠道分流（武圣 / 龙胆 / 奇策等）、以及普通牌/锦囊/杀的分发。
 *
 * 依赖方向：本文件不 import index；下游分发函数由 index.ts 用 initCardUse 注入，
 * 保持 index → card-use 单向。
 */
import {
    BasicCardName, IntentUseCard, Card, CardCategory, CardSuit, EquipmentCardName,
    GameState, GeneralInstance, ResponseType, TrickCardName, TrickType, TurnPhase,
} from 'sgsoffline-shared'
import { addLog, getActiveGeneral, getHandLimit, isSlashLikeCard } from '../game-state'
import { drawCards } from '../deck'
import { noteDeckDraws } from '../combat-stats'
import { cardDisplayName, cardFullName, longnuConvertedSlash } from '../card-utils'
import { getGeneralName } from '../generals'
import { SKILL_USE_LIMIT, consumeSkillUse, skillUseBlocked } from '../skill-limit'
import { resolveTargets } from '../skill-registry'
import { expansionCardUseBlocked, gezhiBlocksCard, hasSkill, markCentralCard, noteFenjiActiveLoss } from './base'
import { maybeHuangzuXiaojun } from './huangzu-skills'
import { askSkill, drawForGeneral } from './damage'
import { drawAfterLoss } from './shangshi-timing'
import { noteXujingSpCaixiaCardUsed } from './xujing-sp-skills'
import { asWumouSlash, wumouConvertsToSlash } from './lvbu-shen-skills'
import { jieyongLastRed } from './card-play-tail'
import { yujinBlocks } from './luxun-shan-skills'
import { maybeWangchenZhongliu } from './wangchen-zu-skills'
import { noteXiaceHandCardUsed, xiaceHandCardBlocked } from './chengong-sp-skills'
import { maybeYiyingTaxDefer } from './brawl-hand-skills'
import { noteTongshangSharedEffect, weaponEffectOf } from './tongshang-utils'
import { maybeWangrongFengziDefer } from './wangrong-skills'
import {
    grantWuyiSkills, maybeDangchenExtra, maybeHongyaDefer, maybeYihunDraw, noteGuquUsed,
    noteWuyiBasic, noteZhenyiUsedName, quHandCardBlocked,
} from './zhugeliang-sp-skills'
import { liubaOwnerIndex } from '../liuzhuan-predicates'
import { wumouPay } from '../fanxin-predicates'
import { maybeDouzhenIntercept, useDouzhenCard } from './liyixiejing-skills'
import { isDamageCard } from './generals-shared'
import { notifyRecast } from './recast-hooks'
import { xiahuiBlocksCard } from './dongbai-skills'
import { caozhenSpSidiBlocksCard, jileiLocksCard, pangjiBiguoBlocksCard, xiaojueRestrictsCard, yuanhuanQushuBlocksBasic, zhangbaoLocksCard } from './legal-gates'
import {
    maybeLiulingShizuiDefer, resolveFuqianJueyongIntercept,
} from './liuling-yuanhuan-fuqian-yangzhi-skills'
import { zhendiBlocks } from './caozhen-skills'
import { juntunBlocks } from './dengai-sp-skills'
import { maybeGuanyuMouWeishiDefer, maybeLuotongMouJuceDefer } from './five-new-generals-skills'

/** 用牌入口用到的 index.ts 私有分发函数（签名由调用处约束，这里只保证可调用） */
export interface CardUseDeps {
    cannotUseHandCards: (...args: any[]) => any
    consumeTuishiBuff: (...args: any[]) => any
    dispatchCardUse: (...args: any[]) => any
    shefuNegateApplies: (...args: any[]) => any
    handleBasicCard: (...args: any[]) => any
    handleTrickCard: (...args: any[]) => any
    handleUseSkillImpl: (...args: any[]) => any
    handleWushengAttack: (...args: any[]) => any
    isCardUsableAsAttack: (...args: any[]) => any
    maybeJuewei: (...args: any[]) => any
    maybeXuanqiu: (...args: any[]) => any
    maybeYidianDefer: (...args: any[]) => any
    maybeXingwenchouLianzhanDefer: (...args: any[]) => any
    maybeKuangaoDefer: (...args: any[]) => any
    maybeJiaodiDefer: (...args: any[]) => any
    maybeChengxiangSpDefer: (...args: any[]) => any
    maybePangtongLianhuanDefer: (...args: any[]) => any
    maybeShixieLixiaDefer: (...args: any[]) => any
    triggerJianying: (...args: any[]) => any
}

let deps: CardUseDeps

/** index.ts 在模块末尾注入依赖；用牌只在运行期触发，晚于注入 */
export function initCardUse(d: CardUseDeps): void {
    deps = d
}

export function handleUseCardImpl(
    state: GameState, // x
    playerId: string,
    data: IntentUseCard
): { error: string } | void {
    const general = getActiveGeneral(state)
    if (!general || general.playerId !== playerId) {
        return { error: '不是你的出牌阶段' }
    }
    if (state.turnPhase !== TurnPhase.ACTION) {
        return { error: '当前不是出牌阶段' }
    }

    const cardIdx = general.hand.findIndex((c) => c.id === data.cardId)
    if (cardIdx === -1) {
        return { error: '手牌中没有此牌' }
    }

    let card = general.hand[cardIdx]
    // 剑道①（王越）：伤害类锦囊牌均视为【决斗】
    if (hasSkill(general, 'wangyue_jiandao') && card.category === CardCategory.TRICK
        && card.trickType !== TrickType.DELAYED && isDamageCard(card)
        && card.name !== TrickCardName.DUEL) {
        const originalName = card.name
        card = { ...card, name: TrickCardName.DUEL, trickType: TrickType.INSTANT }
        addLog(state, `【${getGeneralName(general)}】【剑道】将${cardFullName(general.hand[cardIdx])}视为【决斗】使用`)
        void originalName
    }
    // 宜室（夏侯徽）：以此法摸到的黑牌本回合无距离和次数限制
    if (card.xiahouhuiYishiFreeTurn === state.turnSerial) {
        card.noRange = true
        card.noAttackLimit = true
    }
    // 节应（韩馥）：目标造成伤害后，本回合无法再使用牌
    if (general.hanfuJieyingNoUseTurn !== undefined && general.hanfuJieyingNoUseTurn === state.turnSerial) {
        return { error: '【节应】：本回合造成伤害后不能再使用牌' }
    }
    // 佐军（谋沮授）：被标记的牌直到其下个回合结束前不能使用
    if (card.zuojunTagged) return { error: '【佐军】：这些牌暂时不能使用' }
    // 革制（族陈群）：本回合只能使用指定类别的牌
    if (gezhiBlocksCard(state, general, card)) {
        return { error: '【革制】：本回合只能使用指定类别的牌' }
    }
    // 圣质（神孙权）：发动非锁定技后的下一张牌无距离和次数限制
    if (general.shengzhiNext) {
        general.shengzhiNext = undefined
        ;card.noRange = true
        ;card.noAttackLimit = true
        addLog(state, `【${getGeneralName(general)}】【圣质】${cardFullName(card)}无距离和次数限制`)
    }
    // 燃己（谋姜维）：记录本回合使用过牌的阶段，供结束阶段比较阶段数
    if (state.activeGeneralIndex === state.generals.indexOf(general)) {
        const usedPhase = String(state.turnPhase)
        const phases = general.usedCardPhases ?? []
        if (!phases.includes(usedPhase)) general.usedCardPhases = [...phases, usedPhase]
    }
    // 主动使用牌：奋激不把这次失去算作被动
    noteFenjiActiveLoss(state, general)
    // 复难：只保留“当前这张”作为薛综最近使用的牌；其他角色使用牌时清掉旧记录
    for (const g of state.generals) {
        if (g !== general) {
            g.funanLastCard = undefined
            g.funanLastCardTurn = undefined
        }
    }
    if (hasSkill(general, 'xuezong_funan')) {
        general.funanLastCard = card
        general.funanLastCardTurn = state.turnSerial
    }
    if (general.funanSealedTurn === state.turnSerial
        && general.funanSealedCards?.includes(card.id)) {
        return { error: '【复难】：本回合不能使用或打出此牌' }
    }
    const targets = resolveTargets(state, data)
    // 举策 / 倨傲：目标下次使用【杀】或普通锦囊牌时须额外指定施放者为目标
    let forcedExtraTarget = false
    let forcedExtraTargetIndex: number | undefined
    if (card.category === CardCategory.BASIC
        || (card.category === CardCategory.TRICK && card.trickType !== TrickType.DELAYED)) {
        const juceTurn = general.luotongMouJuceTurnSerial
        if (juceTurn !== undefined && (state.turnSerial ?? 0) === juceTurn && general.luotongMouJuceOwner !== undefined) {
            const juceOwner = state.generals[general.luotongMouJuceOwner]
            if (juceOwner?.alive && !targets.includes(juceOwner)) {
                targets.push(juceOwner)
                forcedExtraTarget = true
                forcedExtraTargetIndex = state.generals.indexOf(juceOwner)
                addLog(state, `【举策】${cardFullName(card)}须额外指定【${getGeneralName(juceOwner)}】为目标`)
            }
            general.luotongMouJuceOwner = undefined
            general.luotongMouJuceTurnSerial = undefined
        } else if (juceTurn !== undefined && (state.turnSerial ?? 0) > juceTurn) {
            general.luotongMouJuceOwner = undefined
            general.luotongMouJuceTurnSerial = undefined
        }
        if (general.guanyuMouJuaoOwner !== undefined) {
            const juaoOwner = state.generals[general.guanyuMouJuaoOwner]
            if (juaoOwner?.alive && !targets.includes(juaoOwner)) {
                targets.push(juaoOwner)
                forcedExtraTarget = true
                forcedExtraTargetIndex = state.generals.indexOf(juaoOwner)
                addLog(state, `【倨傲】${cardFullName(card)}须额外指定【${getGeneralName(juaoOwner)}】为目标`)
            }
            general.guanyuMouJuaoOwner = undefined
            card.noAttackLimit = true
        }
    }
    // 技能强制追加的目标不占用【杀】的常规目标上限（否则必被「需要指定一个目标」误拒）
    if (forcedExtraTarget) {
        card.slashMaxTargetsOverride = Math.max(card.slashMaxTargetsOverride ?? 1, targets.length)
        // 单目标普通锦囊同样需要识别这笔额外目标，否则 card-play-tricks 按「只能指定一名目标」拒牌
        if (forcedExtraTargetIndex !== undefined) card.forcedExtraTargetIndex = forcedExtraTargetIndex
    }
    // 举策 / 威势①：用牌前询问（问完带 resume 标记重新进入）
    if (!data.extra?.__luotongMouJuceResume
        && maybeLuotongMouJuceDefer(state, general, card, targets, data.extra, data.targetIndices ?? [])) return
    if (!data.extra?.__weishiResume
        && maybeGuanyuMouWeishiDefer(state, general, card, targets, data.extra, data.targetIndices ?? [])) return
    // 通绝（刘焉）：以此法交给牌的其他群势力角色本回合不能成为刘焉使用牌的目标
    if (general.liuyanTongjueLockTurn === state.turnSerial) {
        const locked = general.liuyanTongjueLocked ?? []
        if (targets.some(t => locked.includes(state.generals.indexOf(t)))) {
            return { error: '【通绝】：本回合不能选择这些角色为你使用牌的目标' }
        }
    }
    // 黠慧（董白）：其他角色拿到“黠慧”牌后，体力值减少前不能使用
    if (xiahuiBlocksCard(general, card)) {
        return { error: '【黠慧】：这张牌在你的体力值减少前不能使用' }
    }
    // 鸡肋（杨修）：被声明的此类手牌不能使用
    if (jileiLocksCard(general, card)) {
        return { error: '【鸡肋】：本回合不能使用此类手牌' }
    }
    // 授符（张宝）：有“箓”的角色不能使用与“箓”同类型的牌
    if (zhangbaoLocksCard(general, card)) {
        return { error: '【授符】：不能使用与“箓”同类型的牌' }
    }
    if (pangjiBiguoBlocksCard(general, card, state)) {
        return { error: '【愎果】：本回合不能使用此类牌' }
    }
    if (xiaojueRestrictsCard(state, general, card)) {
        return { error: '【骁决】：本回合只能使用或打出重铸获得的牌' }
    }
    // 取书（袁涣）：本阶段内不能使用基本牌
    if (hasSkill(general, 'yuanhuan_qushu') && yuanhuanQushuBlocksBasic(general, card, state)) {
        return { error: '【取书】：本阶段内不能使用基本牌' }
    }
    // 斗阵（李异谢旌）：自己的回合内，黑色基本牌只能当【决斗】、红色基本牌只能当【杀】
    if (maybeDouzhenIntercept(state, general, card)) {
        return useDouzhenCard(state, general, card, data)
    }
    // 岸然（族王沈）：以「岸然」摸到的牌本回合不能使用
    if (card.anranBlockTurn !== undefined && card.anranBlockTurn === state.turnSerial) {
        return { error: '【岸然】：这张牌本回合不能使用' }
    }
    // 中流（族王沈）：使用非同族角色的手牌后，武将牌上的技能视为未发动过
    maybeWangchenZhongliu(state, general, card)
    // 流转（刘巴）：其他角色本回合于摸牌阶段外获得的牌，无法对刘巴使用（判据见 liuzhuan-predicates）
    if (card.liubaBlockTurn !== undefined && card.liubaBlockTurn === state.turnSerial) {
        const liubaIdx = liubaOwnerIndex(state)
        if (liubaIdx >= 0 && targets.some(t => state.generals.indexOf(t) === liubaIdx)) {
            for (let i = targets.length - 1; i >= 0; i--) {
                if (state.generals.indexOf(targets[i]) === liubaIdx) targets.splice(i, 1)
            }
            if (targets.length === 0) return { error: '【流转】：这些牌本回合无法对刘巴使用' }
            addLog(state, `【流转】${cardFullName(card)}不能指定刘巴为目标，已剔除`)
        }
    }
    // 陷阵（界高顺）拼点没赢：本回合使用的下一张牌被取消，唯一目标摸两张牌
    if (general.xianzhenCancelTurn !== undefined && general.xianzhenCancelTurn === state.turnSerial) {
        general.xianzhenCancelTurn = undefined
        general.hand.splice(cardIdx, 1)
        if (!card.virtual) {
            enterDiscardPile(state, card)
            markCentralCard(state, card)
        }
        addLog(state, `【${getGeneralName(general)}】【陷阵】${cardFullName(card)}被取消`)
        if (targets.length === 1 && targets[0].alive) {
            const only = targets[0]
            const drawn = drawForGeneral(state, only, 2)
            only.hand.push(...drawn)
            addLog(state, `【${getGeneralName(only)}】因【陷阵】摸${drawn.length}张牌`)
        }
        return
    }
    // 侻失（彭羕）：对手牌数小于你的角色使用的下一张牌无距离与次数限制
    deps.consumeTuishiBuff(state, general, card, targets)
    // 礼下（士燮）：使用基本牌/普通锦囊指定目标后，可增加或减少一个目标；曾受影响角色下次同类别用牌时二选一
    if (deps.maybeShixieLixiaDefer(state, general, card, targets, data.extra)) return
    // 佚典（孙邵）：使用基本牌或普通锦囊指定目标后，若弃牌堆没有同名牌，可额外选择一个目标
    if (!data.extra?.__yidianResume
        && deps.maybeYidianDefer(state, general, card, targets, data.extra)) return
    // 连战（星文丑）：使用伤害牌指定唯一目标时，可额外选择一个目标或令此牌额外结算一次
    if (!data.extra?.__lianzhanResume
        && deps.maybeXingwenchouLianzhanDefer(state, general, card, targets, data.extra)) return
    // 犷骜（文钦）：用【杀】前先确认是否追加目标、以及令其对哪些目标无效
    if (!data.extra?.__kuangaoResume
        && deps.maybeKuangaoDefer(state, general, card, targets, data.extra, data.targetIndices ?? [])) return
    // 丰姿（王荣）：使用基本牌或普通锦囊牌时，可弃一张同类型手牌令此牌额外结算一次
    if (maybeWangrongFengziDefer(state, general, card, targets, data.extra)) return
    // 称象（SP曹冲）：成为他人用牌的目标时，挂起这次用牌，问「弃牌 + 取消哪些目标」
    if (!data.extra?.__chengxiangSpResume
        && deps.maybeChengxiangSpDefer(state, general, card, targets, data.extra)) return
    // 称象：被取消的目标从本次结算中剔除（在逐目标结算之前）
    const chengxiangInvalid = (data.extra?.__chengxiangSpInvalid as number[] | undefined) ?? []
    if (chengxiangInvalid.length > 0) {
        for (let i = targets.length - 1; i >= 0; i--) {
            if (chengxiangInvalid.includes(state.generals.indexOf(targets[i]))) targets.splice(i, 1)
        }
        addLog(state, `【称象】${chengxiangInvalid.length}名目标被取消`)
        // 全部目标被取消：这张牌已经使用出去，只是不产生效果。
        // 必须在这里把牌收走，否则手牌仍在、AI 会拿同一张牌重新使用，重新触发称象 → 死循环。
        if (targets.length === 0) {
            general.hand.splice(cardIdx, 1)
            if (!card.virtual) {
                enterDiscardPile(state, card)
                markCentralCard(state, card)
            }
            addLog(state, `【称象】目标全部被取消，${cardFullName(card)}不产生效果`)
            return
        }
    }
    // 犷骜：被宣布无效的目标从本次结算中剔除（在逐目标结算之前）
    const kuangaoInvalid = (data.extra?.__kuangaoInvalid as number[] | undefined) ?? []
    if (kuangaoInvalid.length > 0) {
        for (let i = targets.length - 1; i >= 0; i--) {
            if (kuangaoInvalid.includes(state.generals.indexOf(targets[i]))) targets.splice(i, 1)
        }
        addLog(state, `【${getGeneralName(general)}】【犷骜】${kuangaoInvalid.length}名目标对此【杀】无效`)
    }
    // 弘雅：挂起恢复后把已被无效的目标剔除（在逐目标结算之前）
    const hongyaInvalid = (data.extra?.__hongyaInvalid as number[] | undefined) ?? []
    if (hongyaInvalid.length > 0) {
        for (let i = targets.length - 1; i >= 0; i--) {
            if (hongyaInvalid.includes(state.generals.indexOf(targets[i]))) targets.splice(i, 1)
        }
        addLog(state, `【弘雅】${hongyaInvalid.length}名目标对此牌无效`)
    }
    // 威势①：挂起恢复后把已被无效的目标剔除
    const weishiInvalid = (data.extra?.__weishiInvalid as number[] | undefined) ?? []
    if (weishiInvalid.length > 0) {
        for (let i = targets.length - 1; i >= 0; i--) {
            if (weishiInvalid.includes(state.generals.indexOf(targets[i]))) targets.splice(i, 1)
        }
        addLog(state, `【威势】${weishiInvalid.length}名目标对此牌无效`)
        if (targets.length === 0) {
            general.hand.splice(cardIdx, 1)
            if (!card.virtual) {
                enterDiscardPile(state, card)
                markCentralCard(state, card)
            }
            addLog(state, `【威势】目标全部被取消，${cardFullName(card)}不产生效果`)
            return
        }
    }
    // 酾醉（刘伶）：挂起恢复后把被无效的目标剔除
    const shizuiInvalid = (data.extra?.__liulingShizuiInvalid as number[] | undefined) ?? []
    if (shizuiInvalid.length > 0) {
        for (let i = targets.length - 1; i >= 0; i--) {
            if (shizuiInvalid.includes(state.generals.indexOf(targets[i]))) targets.splice(i, 1)
        }
        addLog(state, `【酾醉】${shizuiInvalid.length}名目标对此牌无效`)
        if (targets.length === 0) {
            general.hand.splice(cardIdx, 1)
            if (!card.virtual) {
                enterDiscardPile(state, card)
                markCentralCard(state, card)
            }
            addLog(state, `【酾醉】目标全部被取消，${cardFullName(card)}不产生效果`)
            return
        }
    }
    // 绝勇（傅佥）：成为唯一目标的非转换非虚拟牌时取消并置于武将牌上
    if (resolveFuqianJueyongIntercept(state, general, card, targets)) return
    // 连环（界庞统）：首次对连环状态的目标使用牌时，可增加任意名连环状态的目标
    if (!data.extra?.__lianhuanResume
        && deps.maybePangtongLianhuanDefer(state, general, card, targets, data.extra)) return
    // 剿狄（谋公孙瓒）：唯一的【杀】目标攻击范围不大于自己时，额外指定一名角色为目标
    if (!data.extra?.__jiaodiResume
        && deps.maybeJiaodiDefer(state, general, card, targets, data.extra)) return
    // 绝围（族陆景）：使用伤害牌指定目标后
    deps.maybeJuewei(state, general, card, targets)

    // 威抚（牵招）：本回合下一张与判定牌类别相同的【杀】无距离限制
    if (general.weifuTurn === state.turnSerial && general.weifuCategory === card.category
        && isSlashLikeCard(card)) {
        card.noRange = true
    }

    // 弼昏（张华）：使用牌指定其他角色为目标时，若手牌数大于手牌上限，取消之
    if (hasSkill(general, 'zhanghua_bihun')
        && targets.some(t => t !== general)
        && general.hand.length > getHandLimit(general, state.generals)) {
        const onlyTarget = targets.length === 1 ? targets[0] : undefined
        general.hand.splice(cardIdx, 1)
        if (onlyTarget && onlyTarget !== general) {
            onlyTarget.hand.push(card)
            addLog(state, `【${getGeneralName(general)}】【弼昏】取消${cardFullName(card)}，【${getGeneralName(onlyTarget)}】获得之`)
        } else {
            enterDiscardPile(state, card)
            markCentralCard(state, card)
            addLog(state, `【${getGeneralName(general)}】【弼昏】手牌数大于上限，取消${cardFullName(card)}`)
        }
        return
    }

    // 款塞（牵招）：使用牌指定目标后，若目标数不小于牵招体力值，可令一名目标交牌或令其回复1点
    for (const kuansaiOwner of state.generals) {
        if (!kuansaiOwner.alive || !hasSkill(kuansaiOwner, 'qianzhao_kuansai')) continue
        if (kuansaiOwner.kuansaiTurn === state.turnSerial) continue
        if (targets.length === 0 || targets.length < kuansaiOwner.hp) continue
        const kuansaiCandidates = [...new Set(targets
            .filter(t => t?.alive)
            .map(t => state.generals.indexOf(t))
            .filter(idx => idx >= 0))]
        const kuansaiTarget = targets.find(t => t !== kuansaiOwner && t !== general) ?? targets[0]
        if (!kuansaiTarget || kuansaiCandidates.length === 0) continue
        // 文本「你可以令其中一名目标角色选择一项」：先由牵招决定是否发动，再令目标二选一
        kuansaiOwner.kuansaiTurn = state.turnSerial
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(kuansaiOwner),
            context: {
                skillId: 'qianzhao_kuansai',
                skillName: '款塞',
                description: '令一名目标角色选择：交给你一张牌，或令你回复1点体力',
                options: [
                    { action: 'confirm', label: '发动' },
                    { action: 'decline', label: '不发动' },
                ],
                qianzhao_kuansai_ownerIndex: state.generals.indexOf(kuansaiOwner),
                qianzhao_kuansai_targetIndex: state.generals.indexOf(kuansaiTarget),
                qianzhao_kuansai_candidates: kuansaiCandidates,
                qianzhao_kuansai_stage: 'owner',
            },
        })
        addLog(state, `【${getGeneralName(kuansaiOwner)}】可发动【款塞】`)
    }

    // 作威（势孙綝）：回合内使用牌时按手牌数与装备数 X 结算
    if (hasSkill(general, 'sunchen_zuowei')
        && state.activeGeneralIndex === state.generals.indexOf(general)) {
        const zuoweiX = Math.max(1, Object.values(general.equip).filter(Boolean).length)
        // 「使用牌时」此牌已离开手牌：这里的 card 还在 general.hand 里（本函数末尾才 dispatch），
        // 直接取 hand.length 会把自己这张算进去，导致手牌数 == X 被误判成大于 X
        const zuoweiHand = general.hand.length - 1
        if (zuoweiHand > zuoweiX) {
            card.unavoidable = true
            addLog(state, `【${getGeneralName(general)}】【作威】手牌数大于${zuoweiX}，此牌不能被响应`)
        } else if (zuoweiHand === zuoweiX) {
            askSkill(state, general, 'sunchen_zuowei', '作威',
                '对一名其他角色造成1点伤害', { zuoweiDamage: true }, false)
        } else if (general.zuoweiDrawTurn !== state.turnSerial) {
            general.zuoweiDrawTurn = state.turnSerial
            const zuoweiDrawn = drawForGeneral(state, general, 2)
            general.hand.push(...zuoweiDrawn)
            addLog(state, `【${getGeneralName(general)}】【作威】手牌数小于${zuoweiX}，摸${zuoweiDrawn.length}张牌`)
        }
    }

    // 群体锦囊可以取消指定目标（巧说等技能用）
    const aoeExcludeRaw = data.extra?.excludeTargetIndices
    general.aoeExclude = Array.isArray(aoeExcludeRaw) ? (aoeExcludeRaw as number[]) : undefined

    // 设伏（程昱）：其他角色于你的回合外使用牌时，可移去“伏兵”令此牌无效
    if (!data.extra?.shefuChecked && deps.shefuNegateApplies(state, general, card, data)) return

    // 止息（孙鲁育）/ 屯储（李丰）：本阶段不能使用牌
    const expBlocked = expansionCardUseBlocked(general, card)
    if (expBlocked) return { error: expBlocked }

    // 镇敌（曹真）：被令摸牌的角色本回合不能使用牌（体力改变或回合结束解除）
    if (zhendiBlocks(state, general)) {
        return { error: '【镇敌】：本回合不能使用和打出牌' }
    }

    // 军屯（SP邓艾）：触发后本回合不能使用牌
    if (juntunBlocks(state, general)) {
        return { error: '【军屯】：本回合不能使用牌' }
    }

    // 问计（SP刘琦）②的隐身 / 调虎离山：不能使用牌
    if (general.wenjiShadow) {
        return { error: '【问计】：隐身上榜期间不能使用牌' }
    }
    if (general.diaohuShadow) {
        return { error: '【调虎离山】：受到影响的角色当前不能使用牌' }
    }

    // 穆穆（孙鲁育）：本阶段不能使用【杀】
    if (general.mumuNoSlashPhase && isSlashLikeCard(card)) {
        return { error: '【穆穆】：本阶段不能使用或打出【杀】' }
    }

    // 决裂（丁夫人·抚悼）：使用黑色牌指定丁夫人为目标后本回合不能再使用牌
    if (general.fudaoNoCardsTurn !== undefined && general.fudaoNoCardsTurn === state.turnSerial) {
        return { error: '【决裂】：本回合不能再使用牌' }
    }

    // 巧说（界简雍）：拼点没赢后本回合不能使用锦囊牌
    if (general.cannotUseTrickTurn !== undefined
        && general.cannotUseTrickTurn === state.turnSerial
        && card.category === CardCategory.TRICK) {
        return { error: '【巧说】：本回合不能使用锦囊牌' }
    }

    // 刚谏（田丰）：被令视为使用【杀】且未造成伤害，本回合不能使用锦囊牌
    if (general.gangjianNoTrickTurn !== undefined
        && general.gangjianNoTrickTurn === state.turnSerial
        && card.category === CardCategory.TRICK) {
        return { error: '【刚谏】：本回合不能使用锦囊牌' }
    }

    // 劝谏（黄权）：本回合不能使用手牌
    if (general.cannotUseHandTurn === state.activeGeneralIndex) {
        return { error: '【劝谏】结算：本回合不能使用手牌' }
    }

    // 雄乱（张绣）：本回合不能使用或打出手牌
    if (deps.cannotUseHandCards(state, general)) {
        return { error: '【雄乱】：本回合不能使用或打出手牌' }
    }

    // 诱进（闪陆逊）：本回合不能使用点数小于拼点牌的手牌
    const yujinBlocked = yujinBlocks(general, state, card)
    if (yujinBlocked) return { error: yujinBlocked }

    // 狭策（SP陈宫）：本阶段只能使用一张手牌
    const xiaceBlocked = xiaceHandCardBlocked(state, general, card)
    if (xiaceBlocked) return { error: xiaceBlocked }

    // 潜袭（马岱）：不能使用指定颜色的手牌（无色虚拟牌不属于任何颜色）
    if (general.qianxiColor && card.suit !== CardSuit.NONE) {
        const isRed = card.suit === CardSuit.HEART || card.suit === CardSuit.DIAMOND
        if ((general.qianxiColor === 'red') === isRed) {
            return { error: `【潜袭】：本回合不能使用${isRed ? '红' : '黑'}色手牌` }
        }
    }

    if (caozhenSpSidiBlocksCard(general, card)) {
        const color = general.caozhenSpSidiBanColor === 'red' ? '红' : '黑'
        return { error: `【司敌】：本阶段不能使用${color}色牌` }
    }

    // 拒战（严颜）：本回合不能对指定角色使用牌（可同时有多个：同一回合多次发动累加）
    if (general.forbiddenTargetTurn === state.activeGeneralIndex
        && general.forbiddenTargetIndices?.some((idx) => targets.some((t) => state.generals.indexOf(t) === idx))) {
        return { error: '【拒战】：本回合不能对该角色使用牌' }
    }

    // 惴恐（界伏皇后）/ 龙临（闪赵云）/ 自守（刘表）：本回合（阶段）使用牌只能指定自己为目标
    if (general.useOnlySelfTurn !== undefined && general.useOnlySelfTurn === state.turnSerial
        && targets.some(t => t !== general)) {
        return { error: `【${general.useOnlySelfSkillName ?? '惴恐'}】：本回合使用牌只能指定自己为目标` }
    }
    if (general.onlySelfTargetPhase && targets.some(t => t !== general)) {
        return { error: '【龙临】：本阶段使用牌只能指定自己为目标' }
    }

    // 抑盈（董和）：本回合每使用一张牌后须弃置一张手牌，否则此牌无效
    if (maybeYiyingTaxDefer(state, general, card, data.targetIndices ?? [], data.extra)) return

    // 狭策（SP陈宫）：这一张就是本阶段唯一的一次用牌（技能转化同样算“使用手牌”）
    noteXiaceHandCardUsed(state, general, card)

    // 无谋（神吕布）：普通锦囊牌只能当作普通【杀】使用。
    // 放在技能转化与锦囊钩子之前：既然这张牌已经按【杀】结算，就不该再走弘雅 / 求援 /
    // 旧版无谋这些「使用锦囊」的钩子。
    // 重铸不算「使用」，无谋管不到它，必须放过去（否则铁索连环会带着空目标撞进【杀】的距离判定）。
    if (!data.extra?.recast && wumouConvertsToSlash(general, card)) {
        const wmSlash = asWumouSlash(card)
        // 无谋：目标数等于转化前锦囊指定的目标数（借刀杀人 2 个），不能被【杀】默认 1 个的上限卡住
        wmSlash.slashMaxTargetsOverride = Math.max(1, targets.length)
        const wmOutcome = deps.handleBasicCard(state, general, wmSlash, cardIdx, targets)
        if (wmOutcome && 'error' in wmOutcome) return wmOutcome
        // 不走 dispatchCardUse，这里补记「使用过的牌」与才瑕
        general.cardsUsedThisTurn = (general.cardsUsedThisTurn ?? 0) + 1
        noteXujingSpCaixiaCardUsed(general)
        noteZhenyiUsedName(general, card)
        addLog(state, `【${getGeneralName(general)}】【无谋】将${cardFullName(card)}当普通【杀】使用`)
        return wmOutcome
    }

    // 呈策（谋马谡）：令目标随机三张非伤害手牌视为【杀】
    if (!data.extra?.recast && card.category !== CardCategory.BASIC
        && (general.mashuMouSlashCardIds ?? []).includes(card.id)) {
        const bcSlash: Card = {
            ...card,
            name: BasicCardName.ATTACK,
            category: CardCategory.BASIC,
            trickType: undefined,
            nature: undefined,
        }
        const bcOutcome = deps.handleBasicCard(state, general, bcSlash, cardIdx, targets)
        if (bcOutcome && 'error' in bcOutcome) return bcOutcome
        general.cardsUsedThisTurn = (general.cardsUsedThisTurn ?? 0) + 1
        noteXujingSpCaixiaCardUsed(general)
        noteZhenyiUsedName(general, card)
        addLog(state, `【${getGeneralName(general)}】【呈策】将${cardFullName(card)}视为【杀】使用`)
        return bcOutcome
    }

    // 竭勇（界关平）：手牌中最后一张红色牌当【杀】使用（由客户端 / AI 用 extra.jieyong 声明，
    // 非锁定技，不能自动把最后一张红桃【桃】抢成【杀】）
    if (data.extra?.jieyong && jieyongLastRed(general, card)) {
        const jyOutcome = deps.handleBasicCard(state, general,
            { ...card, name: BasicCardName.ATTACK } as Card, cardIdx, targets)
        if (jyOutcome && 'error' in jyOutcome) return jyOutcome
        general.cardsUsedThisTurn = (general.cardsUsedThisTurn ?? 0) + 1
        noteZhenyiUsedName(general, card)
        addLog(state, `【${getGeneralName(general)}】【竭勇】将最后一张红色牌${cardFullName(card)}当【杀】使用`)
        return jyOutcome
    }

    // asSkill 转换：将牌转换为技能使用（奇袭/断粮/国色等）
    if (data.asSkill) {
        const asSkillOutcome = deps.handleUseSkillImpl(state, playerId, {
            skillId: data.asSkill,
            cardIds: [data.cardId],
            targetIndices: data.targetIndices,
        })
        // 技能没发动成功就不算用掉这次机会
        if (asSkillOutcome && 'error' in asSkillOutcome && general.xiaceCardId === card.id) {
            general.xiaceCardId = undefined
        }
        return asSkillOutcome
    }

    // 武圣（关羽）：客户端激活武圣模式后，红色牌当杀使用
    if (data.extra?.wusheng && (hasSkill(general, 'guanyu_wusheng')
        || hasSkill(general, 'guanyu_jie_wusheng') || hasSkill(general, 'guanyu_sp_wusheng'))) {
        const isSpWusheng = hasSkill(general, 'guanyu_sp_wusheng')
        const isRedCard = card.suit === CardSuit.HEART || card.suit === CardSuit.DIAMOND
        if (!isSpWusheng && !isRedCard) return { error: '武圣须使用红色牌' }
        const wushengOutcome = deps.handleWushengAttack(state, general, card, cardIdx, targets)
        if (wushengOutcome && 'error' in wushengOutcome) return wushengOutcome
        deps.triggerJianying(state, general, card)
        return wushengOutcome
    }

    // 义继（SP关平）：客户端激活义继模式后，红色牌当【杀】使用（与武圣同一条杀逻辑）
    if (data.extra?.yiji && hasSkill(general, 'guanping_sp_yiji')) {
        const isRedYiji = card.suit === CardSuit.HEART || card.suit === CardSuit.DIAMOND
        if (!isRedYiji) return { error: '义继须使用红色牌' }
        const yijiOutcome = deps.handleWushengAttack(state, general, card, cardIdx, targets)
        if (yijiOutcome && 'error' in yijiOutcome) return yijiOutcome
        deps.triggerJianying(state, general, card)
        return yijiOutcome
    }

    // 龙怒（神刘备·锁定技，不需要玩家选择发动）：阳形态红色手牌均视为火【杀】且无距离限制；
    // 阴形态锦囊牌均视为雷【杀】且不计入次数限制。
    // 这是锁定转化，不因原牌是装备/桃/无中生有而保留原用途；无目标提交的【杀】由结算层拒绝。
    const longnuCard = longnuConvertedSlash(general, card)
    if (longnuCard) {
        const lnOutcome = deps.handleBasicCard(state, general, longnuCard, cardIdx, targets)
        if (lnOutcome && 'error' in lnOutcome) return lnOutcome
        deps.triggerJianying(state, general, card)
        return lnOutcome
    }

    // 朱雀羽扇：可以将一张♦手牌当【火杀】使用（同裳：共享伙伴的朱雀羽扇）
    const zhuqueWeapon = data.extra?.zhuque
        ? weaponEffectOf(state, general, EquipmentCardName.ZHUQUE_FAN)
        : undefined
    if (zhuqueWeapon) {
        if (skillUseBlocked(state, general, 'weapon:zhuque')) {
            return { error: `【朱雀羽扇】本回合发动次数已达上限（${SKILL_USE_LIMIT} 次）` }
        }
        if (card.suit !== CardSuit.DIAMOND) return { error: '朱雀羽扇须使用♦牌' }
        consumeSkillUse(state, general, 'weapon:zhuque')
        noteTongshangSharedEffect(state, general, zhuqueWeapon.shared)
        const zhuqueOutcome = deps.handleBasicCard(state, general, { ...card, name: BasicCardName.FIRE_SLASH, nature: 'fire' }, cardIdx, targets)
        if (zhuqueOutcome && 'error' in zhuqueOutcome) return zhuqueOutcome
        deps.triggerJianying(state, general, card)
        return zhuqueOutcome
    }

    // 重铸（铁索连环）：弃置此牌并摸一张牌。
    // 这是牌自己的效果，不是武将能力——统计里不计入「过牌」（技能的重铸才算）。
    if (data.extra?.recast && card.name === TrickCardName.IRON_CHAIN) {
        general.hand.splice(cardIdx, 1)
        enterDiscardPile(state, card)
        markCentralCard(state, card)
        // 重铸是“先失去手牌、再摸一张”：失去手牌后要先给伤逝等时机留出询问，
        // 不能先摸牌把手牌数补回来（否则伤逝检测时已不满足手牌数小于 X）。
        if (!drawAfterLoss(state, general, 1, {
            mode: 'raw',
            cause: 'card',
            log: `【${getGeneralName(general)}】重铸${cardFullName(card)}，摸了 1 张牌`,
        })) {
            const drawn = drawCards(state, 1)
            noteDeckDraws(state, drawn, { cause: 'card' })
            general.hand.push(...drawn)
            addLog(state, `【${getGeneralName(general)}】重铸${cardFullName(card)}，摸了 1 张牌`)
        }
        notifyRecast(state, general, card)
        return
    }

    // 疠火②（程普）：将【杀】改为火【杀】使用（界程普已改为【殷鉴】，不再有此支）
    if (data.extra?.lihuo && hasSkill(general, 'chengpu_lihuo') && deps.isCardUsableAsAttack(general, card)) {
        if (card.name !== BasicCardName.ATTACK) {
            return { error: '【疠火】只能将普通【杀】改为火【杀】' }
        }
        const lihuoCard: Card = { ...card, name: BasicCardName.FIRE_SLASH, nature: 'fire' }
        general.lihuoFirePhase = true
        general.lihuoDamaged = false
        const lihuoOutcome = deps.handleBasicCard(state, general, lihuoCard, cardIdx, targets)
        if (lihuoOutcome && 'error' in lihuoOutcome) {
            general.lihuoFirePhase = false
            return lihuoOutcome
        }
        general.cardsUsedThisTurn = (general.cardsUsedThisTurn ?? 0) + 1
        noteXujingSpCaixiaCardUsed(general)
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(general),
            context: {
                skillId: 'chengpu_lihuo_cost',
                skillName: '疠火',
                description: '【杀】结算结束后若造成过伤害，失去1点体力',
                autoExecute: true,
            },
        })
        deps.triggerJianying(state, general, card)
        return
    }

    // 矫诏（司马懿-竞）：将展示的牌当作本回合声明的牌使用
    if (general.jiaozhaoCardId === card.id && general.jiaozhaoAs) {
        const jzName = general.jiaozhaoAs
        if (targets.some(t => t === general)) return { error: '【矫诏】不能指定自己为目标' }
        const jzBasic = [BasicCardName.ATTACK, BasicCardName.FIRE_SLASH, BasicCardName.THUNDER_SLASH, BasicCardName.PEACH, BasicCardName.WINE]
        const jzTrick = (general.jiaozhaoUpgrade ?? 0) >= 1
            ? [TrickCardName.DRAW_TWO, TrickCardName.DISMANTLE, TrickCardName.STEAL, TrickCardName.DUEL]
            : []
        const jzNames: Record<string, string> = {
            attack: '杀', fire_slash: '火杀', thunder_slash: '雷杀', peach: '桃', wine: '酒',
            draw_two: '无中生有', dismantle: '过河拆桥', steal: '顺手牵羊', duel: '决斗',
        }
        general.jiaozhaoCardId = undefined
        general.jiaozhaoAs = undefined
        if (jzBasic.includes(jzName as BasicCardName)) {
            const converted: Card = {
                ...card,
                name: jzName as BasicCardName,
                category: CardCategory.BASIC,
                isShadow: false,
                nature: jzName === BasicCardName.ATTACK ? 'normal'
                    : jzName === BasicCardName.FIRE_SLASH ? 'fire'
                        : jzName === BasicCardName.THUNDER_SLASH ? 'thunder' : undefined,
            }
            ;converted.jiaozhaoOriginal = card
            const jzOutcome = deps.handleBasicCard(state, general, converted, cardIdx, targets)
            if (jzOutcome && 'error' in jzOutcome) return jzOutcome
            general.cardsUsedThisTurn = (general.cardsUsedThisTurn ?? 0) + 1
            noteXujingSpCaixiaCardUsed(general)
            return jzOutcome
        }
        if (jzTrick.includes(jzName as TrickCardName)) {
            const converted: Card = {
                ...card,
                name: jzName as TrickCardName,
                category: CardCategory.TRICK,
                trickType: TrickType.INSTANT,
                isShadow: false,
            }
            const jzOutcome = deps.handleTrickCard(state, general, converted, cardIdx, targets, data.extra)
            if (jzOutcome && 'error' in jzOutcome) return jzOutcome
            addLog(state, `【${getGeneralName(general)}】【矫诏】将${cardFullName(card)}当【${jzNames[jzName] ?? jzName}】使用`)
            general.cardsUsedThisTurn = (general.cardsUsedThisTurn ?? 0) + 1
            noteXujingSpCaixiaCardUsed(general)
            return jzOutcome
        }
        return { error: '【矫诏】声明的牌当前无法使用' }
    }

    // 帷幕（SP贾诩）：将一张黑色非锦囊牌当【借刀杀人】使用
    if (data.extra?.weimu) {
        if (!hasSkill(general, 'jiaxu_sp_weimu')) return { error: '你没有【帷幕】' }
        const wmBlack = card.suit === CardSuit.SPADE || card.suit === CardSuit.CLUB
        if (!wmBlack || card.category === CardCategory.TRICK) {
            return { error: '【帷幕】须将一张黑色非锦囊牌当【借刀杀人】使用' }
        }
        const wmConverted: Card = {
            ...card,
            name: TrickCardName.BORROW_SWORD,
            category: CardCategory.TRICK,
            trickType: TrickType.INSTANT,
            nature: undefined,
        }
        const wmOutcome = deps.handleTrickCard(state, general, wmConverted, cardIdx, targets, data.extra)
        if (wmOutcome && 'error' in wmOutcome) return wmOutcome
        addLog(state, `【${getGeneralName(general)}】发动【帷幕】，将${cardFullName(card)}当【借刀杀人】使用`)
        general.cardsUsedThisTurn = (general.cardsUsedThisTurn ?? 0) + 1
        noteXujingSpCaixiaCardUsed(general)
        return wmOutcome
    }

    // 活墨（钟繇）：将一张黑色非基本牌置于牌堆顶，视为使用一张基本牌
    const huomoAs = data.extra?.huomo as string | undefined
    if (huomoAs) {
        if (!hasSkill(general, 'zhongyao_huomo')) return { error: '你没有【活墨】' }
        const hmBlack = card.suit === CardSuit.SPADE || card.suit === CardSuit.CLUB
        if (card.category === CardCategory.BASIC || !hmBlack) {
            return { error: '【活墨】须将一张黑色非基本牌置于牌堆顶' }
        }
        const hmName = huomoAs === 'attack' ? BasicCardName.ATTACK
            : huomoAs === 'peach' ? BasicCardName.PEACH
                : huomoAs === 'wine' ? BasicCardName.WINE : undefined
        if (!hmName) return { error: '【活墨】选择的牌名无效' }
        if ((general.basicUsedThisTurn ?? []).includes(hmName)) {
            return { error: `【活墨】本回合已经使用过【${cardDisplayName({ name: hmName })}】` }
        }
        const hmTargets = hmName === BasicCardName.ATTACK ? targets : [general]
        const converted: Card = {
            ...card,
            name: hmName,
            category: CardCategory.BASIC,
            nature: undefined,
            trickType: undefined,
        }
        const hmOutcome = deps.handleBasicCard(state, general, converted, cardIdx, hmTargets)
        if (hmOutcome && 'error' in hmOutcome) return hmOutcome
        // 转化的实体牌置于牌堆顶，替代进入弃牌堆
        const dumpedIdx = state.discard.indexOf(converted)
        if (dumpedIdx >= 0) state.discard.splice(dumpedIdx, 1)
        state.deck.unshift(card)
        addLog(state, `【${getGeneralName(general)}】发动【活墨】，将${cardFullName(card)}置于牌堆顶，视为使用【${cardDisplayName({ name: hmName })}】`)
        general.cardsUsedThisTurn = (general.cardsUsedThisTurn ?? 0) + 1
        noteXujingSpCaixiaCardUsed(general)
        if (hmName === BasicCardName.ATTACK && hmTargets.some(t => t !== general && t.alive)) {
            general.cardsUsedOnOthersThisTurn = (general.cardsUsedOnOthersThisTurn ?? 0) + 1
        }
        return
    }

    // 求援（界伏皇后）：成为其他角色使用伤害牌的目标时，可能追加目标（延迟本次结算）
    if (deps.maybeXuanqiu(state, general, card, targets)) return

    // 弘雅（星诸葛瑾）：成为其他角色使用牌的目标时，询问是否重铸一张点数更大的牌令此牌无效。
    // 挂起点放在无谋 / 顾曲 / 役魂这些「会改状态」的钩子之前，恢复时才只跑一次。
    if (!data.extra?.__hongyaResume
        && maybeHongyaDefer(state, general, card, targets, data.extra, data.targetIndices ?? [])) return
    // 酾醉（刘伶）：成为基本牌或普通锦囊牌的目标后，可弃一张牌并视为使用【酒】
    if (!data.extra?.__liulingShizuiResume
        && maybeLiulingShizuiDefer(state, general, card, targets, data.extra, data.targetIndices ?? [])) return

    // 无谋（燔心授予的技能）：使用非延时锦囊须弃1枚“暴怒”，否则此牌无效（判据见 fanxin-predicates）
    const wumouErr = wumouPay(state, general, card)
    if (wumouErr) return { error: wumouErr }

    // 顾曲（谋周瑜）：手牌中有“阙”的其他角色只能使用“阙”
    const guquBlocked = quHandCardBlocked(state, general, card)
    if (guquBlocked) return { error: guquBlocked }

    // 武翊（势赵云）：记录从手牌使用过的基本牌牌名，并按阈值授予【龙胆】【龙魂】等
    if (hasSkill(general, 'zhaoyun_shi_wuyi') && card.category === CardCategory.BASIC) {
        noteWuyiBasic(general, card)
        grantWuyiSkills(state, general)
        noteZhenyiUsedName(general, card)
    }

    // 役魂（界左慈）：使用指定花色的牌时摸一张
    maybeYihunDraw(state, general, card)

    // 【闪电】默认对自己使用：客户端/技能调用可以不给目标，结算前补上自己，
    // 让后续目标钩子与结算都按「目标为使用者」处理（龙怒等转化分支已在上方 return）。
    if (card.name === TrickCardName.LIGHTNING && card.trickType === TrickType.DELAYED && targets.length === 0) {
        targets.push(general)
    }

    // 灭虢（闪周瑜）：额外回合内不能对指定角色使用牌
    if (general.zhouyuShanMieguoForbidden && general.zhouyuShanMieguoForbidden.length > 0) {
        for (const t of targets) {
            const ti = state.generals.indexOf(t)
            if (ti >= 0 && general.zhouyuShanMieguoForbidden.includes(ti)) {
                return { error: `【灭虢】：本回合不能对【${getGeneralName(t)}】使用牌` }
            }
        }
    }

    // 骁隽（黄祖）：使用牌指定唯一目标后，可弃置目标一半手牌并向自己同类弃牌
    maybeHuangzuXiaojun(state, general, card, targets)

    const dispatched = deps.dispatchCardUse(state, general, card, cardIdx, targets, data.extra)
    if (!(dispatched && 'error' in dispatched)) {
        // 顾曲：有“阙”被使用后，谋周瑜摸两张牌
        noteGuquUsed(state, card)
        // 振翼：本局从手牌使用过的牌名
        noteZhenyiUsedName(general, card)
        // 荡尘：本阶段对指定角色使用【杀】/普通锦囊牌后，可判定额外结算一次
        maybeDangchenExtra(state, general, card, targets)
    }
    return dispatched
}

