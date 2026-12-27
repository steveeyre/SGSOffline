/**
 * 「出闪」类响应的 AI 取值：自己/队友要不要出闪、出哪一张，以及看破、黠慧这类替代响应怎么选。
 *
 * 依赖从 `./deps` 取（见该文件里的活绑定），本文件不自己 import 结算层。
 */
import { zhenyuReady } from './shared'
import { isEnemy, lixunWillPrevent, xiaofanResponseCandidates, xiaofanResponseWorth } from './deps'
import { chainSplashValue, dodgeHoldValue, doomedFlankInfo, slashDamageAgainst, slashNature } from '../ai-forecast'
import { damageSeverity } from '../ai-damage'
import { keepValue } from '../ai-keep-context'
import { aoeSourceCard, canWeijing, fendiDodgeLimit, holdsLastHandForAoe, intentionalDamageDecline, pickDodge, pickGuijiePair, pickYiliePair, pickZhenshanPartner, takeAoeDamageByChoice } from '../ai-respond-helpers'
import { xianzhenIgnoresArmor } from '../game-actions/base'
import { pickShengmoResponseCard, shengmoCanPrintBasic } from '../game-actions/shengmo-utils'
import { armorIgnoredByHook } from '../game-actions/damage-hooks'
import type { PendingContext } from '../pending-context'
import { generalHasSkillMaybe as knowsSkill } from '../skill-state'
import { BasicCardName, CardCategory, CardSuit, EquipmentCardName, ResponseType } from 'sgsoffline-shared'
import type { Card, GameState, PendingResponse } from 'sgsoffline-shared'

/** 闪响应（DODGE / AOE_DODGE）：留闪判断、八卦、转化闪与各技能的替代响应 */
export function respondDodgeOrAoe(
    state: GameState,
    playerId: string,
    pending: PendingResponse,
    ctx: PendingContext,
    targetIndex: number,
    payload: any,
    traceCandidates: Array<{
        key: string
        score: number
        note?: string
        act?: { payload: Record<string, unknown> }
    }>,
    traceMeta: Record<string, unknown>,
): void {
    const declineKey = `${pending.type}:decline`
    // 利熏①（李肃）：受到的伤害会被锁定技防止，直接放弃响应
    if (lixunWillPrevent(state, targetIndex)) {
        traceCandidates.push({ key: declineKey, score: 84, note: '利熏可免伤，保留手牌' })
        return
    }
    // 卖血将血量安全时宁可吃下这 1 点，换遗计/奸雄等收益
    if (pending.type === ResponseType.AOE_DODGE
        && takeAoeDamageByChoice(state, targetIndex, ctx)) {
        traceCandidates.push({ key: declineKey, score: 78, note: '卖血收益高于 1 点体力' })
        return
    }
    // 不可被响应的【杀】（伏骑/烈弓/诈降等）：直接放弃
    if (pending.type === ResponseType.DODGE && ctx.unavoidable) {
        traceMeta.unavoidable = true
        traceCandidates.push({ key: declineKey, score: 100, note: '不可闪避' })
        return
    }
    // 謇谔（陆凯）①：本回合不能再抵消牌（正在结算的这张牌除外）
    {
        const jianESelf = state.generals[targetIndex]
        const jianECardId = pending.type === ResponseType.DODGE
            ? (ctx.attackCard as Card | undefined)?.id
            : (ctx.sourceCardId as string | undefined)
        if (jianESelf?.jianEBlockNegateThisTurn === true
            && (!jianECardId || jianESelf.jianEBlockExemptCardId !== jianECardId)) {
            traceCandidates.push({ key: declineKey, score: 100, note: '謇谔：本回合不能再抵消牌' })
            return
        }
    }
    const armor = state.generals[targetIndex]?.equip.armor
    const attacker = (ctx.attackerGeneralIndex ?? -1) >= 0 ? state.generals[ctx.attackerGeneralIndex ?? -1] : undefined
    const qinggang = attacker?.equip.weapon?.name === EquipmentCardName.QINGGANG_SWORD
    // 陷阵（界高顺）拼点赢后本回合对其用牌无视防具：八卦阵同样不能判，候选层就得跟着不提
    // 无前（神吕布）等技能把防具整张作废时同理——统一走 damage-hooks 的防具失效钩子（seed 6038/6152 的拒绝动作）
    const armorIgnored = qinggang || xianzhenIgnoresArmor(state, attacker, state.generals[targetIndex])
        || armorIgnoredByHook(state, state.generals[targetIndex])
    // 分敌（闪朱儁）：展示期间「只能使用或打出示过的牌」——约束的是手牌，
    // 八卦阵不消耗手牌，照样可以先判（作者口径 2026-12-04）
    const fendiLimited = fendiDodgeLimit(state, targetIndex, (ctx.attackCard as Card | undefined)?.id)
    // 八卦阵不消耗手牌：先判定，失败后仍可再出【闪】，没有理由先用闪
    const hasBagua = armor
        ? armor.name === EquipmentCardName.EIGHT_TRIGRAMS
        : knowsSkill(state.generals[targetIndex], 'wolong_bazhen')
    // 八卦阵记账：八阵「本次需求是否已经判过」——多闪需求判红后再判一次是允许的
    const baguaAlreadyJudged = !!ctx.eightTrigramsUsed
        && (ctx.eightTrigramsJudgedFor ?? -1) === (ctx.dodgesReceived ?? 0)
    if (hasBagua && !armorIgnored && state.deck.length > 0
        && !baguaAlreadyJudged) {
        traceMeta.eightTrigrams = true
        traceCandidates.push({ key: `${pending.type}:eight_trigrams`, score: 88 })
        traceCandidates.push({ key: declineKey, score: 20 })
        payload.action = 'eight_trigrams'
        return
    }
    const chizhangSourceCardId = pending.type === ResponseType.DODGE
        ? (ctx.attackCard as Card | undefined)?.id
        : (ctx.sourceCardId as string | undefined)
    const cardId = pickDodge(state, targetIndex, fendiLimited, chizhangSourceCardId)
    // 卖血主动放弃响应：奸雄拿高价值牌 / 刚烈反伤，在体力安全时吃下这一下
    if (cardId && !ctx.unavoidable) {
        const incSourceIndex = (pending.type === ResponseType.DODGE
            ? ctx.attackerGeneralIndex : ctx.sourceGeneralIndex) ?? -1
        const incCard = pending.type === ResponseType.DODGE
            ? ctx.attackCard as Card | undefined
            : aoeSourceCard(state, ctx)
        if (intentionalDamageDecline(state, targetIndex, incSourceIndex, incCard)) {
            traceMeta.intentionalDamage = true
            traceCandidates.push({ key: declineKey, score: 86, note: '卖血收益：主动吃伤害发动技能' })
            return
        }
    }
    // 留闪：之后大概率吃到酒杀等更痛的一刀时，宁可硬吃这一下
    const hold = cardId && pending.type === ResponseType.DODGE
        ? dodgeHoldValue(state, playerId, targetIndex, ctx.attackerGeneralIndex ?? -1)
        : null
    // 队友主动用属性杀触发铁索传导：不闪，吃下伤害让铁索把同点数伤害传给敌人（藤甲或健康队友均可）。
    if (pending.type === ResponseType.DODGE && cardId && !ctx.unavoidable) {
        const attackCard = ctx.attackCard
        const attackerIndex = ctx.attackerGeneralIndex ?? -1
        const allyAttacker = attackerIndex >= 0 ? state.generals[attackerIndex] : undefined
        const self = state.generals[targetIndex]
        const attackNature = attackCard ? slashNature(attackCard) : 'normal'
        if (attackCard && allyAttacker && self?.alive && self.chained
            && attackerIndex !== targetIndex
            && !isEnemy(state, allyAttacker, playerId)
            && attackNature !== 'normal') {
            const incoming = slashDamageAgainst(state, allyAttacker, self, attackCard)
            const chainGain = chainSplashValue(state, allyAttacker, targetIndex, incoming, attackNature)
            const allyCost = damageSeverity(self, {
                state, source: allyAttacker, amount: incoming, nature: attackNature,
            })
            if (incoming > 0 && self.hp > incoming && chainGain > allyCost) {
                traceCandidates.push({
                    key: `${pending.type}:card`, score: 35,
                    note: '队友用属性杀触发铁索传导，硬吃伤害',
                })
                traceCandidates.push({
                    key: declineKey, score: 92,
                    note: '铁索传导：不闪队友的属性杀',
                })
                return
            }
        }
    }
    // 统率三军：队友收掉必死己方边锋——不闪，吃下这一刀让队友拿击杀奖励（摸 2 张），
    // 避免敌方收掉后摸牌。边锋必须已判定为下次行动前必死且这一刀足以打进濒死。
    if (pending.type === ResponseType.DODGE && !ctx.unavoidable && ctx.attackCard) {
        const attackerIndex = ctx.attackerGeneralIndex ?? -1
        const self = state.generals[targetIndex]
        const flank = doomedFlankInfo(state, playerId, targetIndex)
        if (attacker && attacker.alive && attackerIndex >= 0 && attackerIndex !== targetIndex
            && self?.alive && !isEnemy(state, attacker, playerId) && flank?.doomed
            && slashDamageAgainst(state, attacker, self, ctx.attackCard) >= self.hp) {
            traceMeta.flankSacrifice = true
            traceCandidates.push({
                key: `${pending.type}:card`, score: 35,
                note: '队友收掉必死边锋，不闪',
            })
            traceCandidates.push({
                key: declineKey, score: 92,
                note: '让队友收掉必死边锋',
            })
            return
        }
    }
    traceMeta.dodgeAvailable = !!cardId
    traceMeta.hp = state.generals[targetIndex]?.hp ?? 0
    if (hold) {
        traceMeta.hold = hold
        traceMeta.currentDamage = hold.currentDamage
        traceMeta.futureDamage = hold.futureDamage
        traceMeta.futureRisk = hold.futureRisk
    }
    // 只有一张关键防御牌时，为一张 AOE 交光手牌不划算
    if (pending.type === ResponseType.AOE_DODGE && cardId
        && holdsLastHandForAoe(state, targetIndex, cardId)) {
        traceCandidates.push({ key: declineKey, score: 72, note: '保留最后一张关键牌' })
        return
    }
    if (cardId) {
        traceCandidates.push({
            key: `${pending.type}:card`,
            score: hold?.hold ? 35 : 88,
            note: hold?.hold ? `留闪：${hold.reason}` : '出闪',
            act: { payload: { cardId } },
        })
        traceCandidates.push({
            key: declineKey,
            score: hold?.hold ? 80 : 12,
            note: hold?.hold ? hold.reason : '硬吃伤害',
        })
        if (!hold?.hold) payload.cardId = cardId
        // 留闪时也必须就此结束：继续往下走会让活墨/饰非/傲才/卫境/赈赡
        // 这些比闪更贵的资源替这一刀埋单，比直接出闪亏得更多。
        return
    }
    // 玄注（陆凯·阳）：没有【闪】时置一张牌换【闪】，代价是手里最没用的那张
    {
        const xzSelf = state.generals[targetIndex]
        const xzUsable = (xzSelf?.hand.length ?? 0) > 0
            && knowsSkill(xzSelf, 'lukai_xuanzhu')
            && xzSelf?.xuanzhuYang !== false
            && xzSelf?.xuanzhuTurn !== state.turnSerial
        if (xzUsable) {
            const junk = [...(xzSelf?.hand ?? [])].sort((a, b) => keepValue(a) - keepValue(b))[0]
            if (junk) {
                traceCandidates.push({ key: `${pending.type}:lukai_xuanzhu`, score: 70 })
                traceCandidates.push({ key: declineKey, score: 45 })
                payload.action = 'lukai_xuanzhu'
                payload.cardId = junk.id
                return
            }
        }
    }
    // 嚣翻（彭羕）：手牌无【闪】时从牌堆底取一张，回合外无后续代价
    const xfDodgeSelf = state.generals[targetIndex]
    if (knowsSkill(xfDodgeSelf, 'pengyang_xiaofan')
        && xiaofanResponseCandidates(state, xfDodgeSelf!, 'dodge').length > 0
        && xiaofanResponseWorth(state, xfDodgeSelf!)) {
        traceCandidates.push({ key: `${pending.type}:xiaofan`, score: 72 })
        traceCandidates.push({ key: declineKey, score: 45 })
        payload.action = 'xiaofan'
        return
    }
    // 瑰杰（田丰）：弃两张同色手牌 + 摸一张，视为打出【闪】—— 摸牌补回半张成本，优先于义烈
    // 剩墨（族王明山）：需要使用基本牌时从本回合弃牌堆取牌，视为使用【闪】
    {
        const smSelf = state.generals[targetIndex]
        if (smSelf && shengmoCanPrintBasic(state, smSelf, BasicCardName.DODGE)) {
            const smCard = pickShengmoResponseCard(state, smSelf)
            if (smCard) {
                traceCandidates.push({ key: `${pending.type}:shengmo`, score: 74 })
                traceCandidates.push({ key: declineKey, score: 45 })
                payload.action = 'shengmo'
                payload.cardId = smCard
                return
            }
        }
    }
    // 瑰杰（田丰）：弃两张同色手牌 + 摸一张，视为打出【闪】—— 摸牌补回半张成本，优先于义烈
    const gjDodgeSelf = state.generals[targetIndex]
    const gjDodgePair = pickGuijiePair(gjDodgeSelf, state)
    if (gjDodgePair) {
        const gjCost = keepValue(gjDodgePair[0]) + keepValue(gjDodgePair[1])
        if ((gjDodgeSelf?.hp ?? 0) <= 2 || gjCost <= 60) {
            traceCandidates.push({ key: `${pending.type}:guijie`, score: 68 })
            traceCandidates.push({ key: declineKey, score: 45 })
            payload.action = 'guijie'
            payload.cardIds = gjDodgePair.map((c) => c.id)
            return
        }
    }
    // 义烈（周处）：没有【闪】时两张同色手牌当【闪】，只在危险或代价不高时用
    const ylDodgeSelf = state.generals[targetIndex]
    const ylDodgePair = pickYiliePair(state, ylDodgeSelf, 'dodge')
    if (ylDodgePair) {
        const ylDodgeCost = keepValue(ylDodgePair[0]) + keepValue(ylDodgePair[1])
        if ((ylDodgeSelf?.hp ?? 0) <= 2 || ylDodgeCost <= 70) {
            traceCandidates.push({ key: `${pending.type}:yilie`, score: 66 })
            traceCandidates.push({ key: declineKey, score: 45 })
            payload.action = 'yilie'
            payload.cardIds = ylDodgePair.map((c) => c.id)
            return
        }
    }
    // 活墨（钟繇）：无【闪】时可将黑色非基本牌置于牌堆顶顶替
    const huomoGeneral = state.generals[targetIndex]
    const huomoCard = huomoGeneral?.hand.find((c) =>
        c.category !== CardCategory.BASIC
        && (c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB))
    if (knowsSkill(huomoGeneral, 'zhongyao_huomo') && huomoCard) {
        traceCandidates.push({ key: `${pending.type}:huomo`, score: 55 })
        traceCandidates.push({ key: declineKey, score: 45 })
        payload.action = 'huomo'
        payload.cardId = huomoCard.id
        return
    }
    // 饰非（郭图逢纪）：无【闪】时视为使用一张【闪】
    if (knowsSkill(huomoGeneral, 'guotu_shifei') && !ctx.guotu_jie_shifei_tried) {
        traceCandidates.push({ key: `${pending.type}:shifei`, score: 62 })
        traceCandidates.push({ key: declineKey, score: 45 })
        payload.action = 'shifei'
        return
    }
    // 傲才（诸葛恪）：回合外无【闪】时尝试牌堆顶两张
    const dodgeGeneral = state.generals[targetIndex]
    if (knowsSkill(dodgeGeneral, 'zhugeke_aocai')
        && state.activeGeneralIndex !== targetIndex
        && state.deck.length > 0
        && !ctx.zhugeke_aocai_tried) {
        traceCandidates.push({ key: `${pending.type}:aocai`, score: 58 })
        traceCandidates.push({ key: declineKey, score: 45 })
        payload.action = 'aocai'
        return
    }
    // 动虚（族陈泰）：无【闪】时执行当前形态并视为使用【闪】
    {
        const dxSelf = state.generals[targetIndex]
        if (knowsSkill(dxSelf, 'chentai_zu_dongxu') && dxSelf) {
            const dxYang = dxSelf.dongxuYang !== false
            const dxEquips = Object.values(dxSelf.equip).filter((c): c is Card => !!c)
            const dxTarget = state.generals.findIndex((g, i) => g.alive && i !== targetIndex)
            if ((!dxYang || dxEquips.length > 0) && (dxYang || dxTarget >= 0)) {
                traceCandidates.push({ key: `${pending.type}:dongxu_dodge`, score: 64 })
                traceCandidates.push({ key: declineKey, score: 45 })
                payload.action = 'dongxu_dodge'
                if (dxYang) {
                    payload.cardId = [...dxEquips].sort((a, b) => keepValue(a) - keepValue(b))[0]?.id
                    payload.targetIndex = dxTarget
                }
                return
            }
        }
    }
    // 领戍（谋淳于琼）：本回合未受伤时把非基本手牌当【闪】
    {
        const lsSelf = state.generals[targetIndex]
        const lsCard = lsSelf?.hand
            .filter((c) => c.category !== CardCategory.BASIC)
            .sort((a, b) => keepValue(a) - keepValue(b))[0]
        if (knowsSkill(lsSelf, 'chunyuqiong_mou_lingshu') && lsSelf && lsCard
            && (lsSelf.damageDealtThisTurn ?? 0) === 0 && (lsSelf.damageTakenThisTurn ?? 0) === 0) {
            traceCandidates.push({ key: `${pending.type}:lingshu_dodge`, score: 63 })
            traceCandidates.push({ key: declineKey, score: 45 })
            payload.action = 'lingshu_dodge'
            payload.cardId = lsCard.id
            return
        }
    }
    // 镇御（谋朱然）：横置未横置角色换一张免费【闪】
    {
        const zySelf = state.generals[targetIndex]
        if (zhenyuReady(state, zySelf)) {
            traceCandidates.push({ key: `${pending.type}:zhenyu_dodge`, score: 79 })
            traceCandidates.push({ key: declineKey, score: 45 })
            payload.action = 'zhenyu_dodge'
            return
        }
    }
    // 卫境（鲁芝）：每轮限一次的免费【闪】，优于需要交换手牌的赈赡
    if (canWeijing(state.generals[targetIndex], state)) {
        traceCandidates.push({ key: `${pending.type}:weijing_dodge`, score: 78 })
        traceCandidates.push({ key: declineKey, score: 45 })
        payload.action = 'weijing_dodge'
        return
    }
    // 娴婉（杨艳）：未横置时横置武将牌换一张【闪】
    if (knowsSkill(state.generals[targetIndex], 'yangyan_xianwan')
        && !state.generals[targetIndex]?.chained) {
        traceCandidates.push({ key: `${pending.type}:xianwan_dodge`, score: 76 })
        traceCandidates.push({ key: declineKey, score: 45 })
        payload.action = 'xianwan_dodge'
        return
    }
    // 赈赡（界全琮）：无【闪】时交换手牌视为使用【闪】
    const zsDodgePartner = pickZhenshanPartner(state, targetIndex, playerId)
    if (zsDodgePartner !== undefined) {
        traceCandidates.push({ key: `${pending.type}:zhenshan`, score: 50 })
        traceCandidates.push({ key: declineKey, score: 45 })
        payload.action = 'zhenshan'
        payload.targetIndex = zsDodgePartner
    } else {
        traceCandidates.push({ key: declineKey, score: 60, note: '无闪可用' })
    }
    return
}
