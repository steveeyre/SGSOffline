import { enterDiscardPile } from './card-loss-hooks'
/**
 * 闪 / 杀响应（DODGE、AOE_DODGE 等）：出闪、八卦阵判定、各技能的替代响应，
 * 以及闪失败后的武器与伤害结算。
 *
 * 依赖方向：本文件不 import index；用到的 index 私有结算函数由 index.ts
 * 用 initDodgeResponse 注入，保持 index → dodge-response 单向。
 */
import { BasicCardName, IntentRespond, Card, CardCategory, CardSuit, EquipmentCardName, GameState, GeneralInstance, PendingResponse, ResponseType } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { cardFullName, hasBaguaArmor, isSlashCard, isStabSlash } from '../card-utils'
import { getGeneralName } from '../generals'
import { pendingCtx, type PendingContext } from '../pending-context'
import { noteDecline } from '../public-events'
import { consumeSkillUse, skillUseBlocked } from '../skill-limit'
import { anranCardBlocked, currentRound, detachCardFromHandOrEquip, findCardInHandOrEquip, gezhiBlocksCard, hasSkill, markZhenyuUsed, pickZhenyuChainTarget, xianzhenIgnoresArmor, zhenyuBlockedReason } from './base'
import { wanshaSpConvertsCard } from './jiaxu-sp-skills'
import { zhaoyunMouLongdanCan } from './zhaoyun-mou-skills'
import { armorDisabledByWuqian } from './lvbu-shen-skills'
import { yujinBlocks } from './luxun-shan-skills'
import { chainGeneral, checkMingzhe, dealDamage, drawForGeneral } from './damage'
import { noteExpansionCardUsed } from './expansion-cards'
import { maybeTriggerLeiji, performSkillJudge } from './judge'
import { takeShengmoCardForResponse } from './shengmo-utils'
import { beginLonghunDiscardPick, resolveLonghunPairCards } from './longhun-utils'
import { applyGuanhaiXiewanDodge } from './guanhai-response'
import { applyFutongDuanjuDodge } from './futong-zhugedan-skills'
import { askCaofangJingjuResponsePick } from './caofang-jingju-response'
import { huangzhongXingShidiBlocksResponse } from './xing-dongyun-huangzhong-zhangrang-skills'
import { tryYangzhiWanyiDodge } from './liuling-yuanhuan-fuqian-yangzhi-skills'
import { consumeYingyingRecastCard, yingyingRecastCardUsable } from './wangbi-skills'
import { effectiveArmorOf, noteTongshangArmorEffect, noteTongshangSharedEffect, weaponEffectOf } from './tongshang-utils'
import { applyYingyingDodge } from './zhangni-skills'

/** 闪响应用到的 index.ts 私有函数 */
export interface DodgeResponseDeps {
    applyXuanzhuResponse: (state: GameState, general: GeneralInstance, cardId: string | undefined, label: string) => { error: string } | void
    applyLingshuResponse: (state: GameState, general: GeneralInstance, data: IntentRespond, need: BasicCardName) => { error: string } | void
    applyDongxuDodge: (state: GameState, general: GeneralInstance, data: IntentRespond) => { error: string } | void
    applyZhendanRespond: (state: GameState, general: GeneralInstance, cardId: string | undefined, need: BasicCardName) => { error: string } | void
    blockedByQianxi: (general: GeneralInstance, card: Card) => boolean
    /** preview=true 只算伤害不消耗一次性加成：武器询问里用它做预览，结算时再真实计算 */
    calcKillDamage: (state: GameState, attacker: GeneralInstance | null, target?: GeneralInstance | null, attackCard?: Card, preview?: boolean) => number
    discardRandomHandCardOf: (state: GameState, picker: GeneralInstance, victim: GeneralInstance) => Card | undefined
    handleDodgeSucceededAfterRemoval: (state: GameState, general: GeneralInstance, ctx: PendingContext) => void
    markPlayedBasic: (general: GeneralInstance, card: Card, conversionOutput?: string, state?: GameState) => void
    maybeZhongyong: (state: GameState, attackerIdx: number, targetIdx: number, ctx: PendingContext) => void
    noteSlashTargetResolved: (state: GameState, card: Card | undefined) => void
    /** 刺【杀】没被抵消时的结算（无手牌可弃 / 弃牌失败共用一份） */
    applyStabSlashHit: (state: GameState, target: GeneralInstance, attackerIdx: number | undefined, card: Card | undefined) => void
    slashDamageOpts: (attacker: GeneralInstance | null, attackCard?: Card, enhanced?: boolean, state?: GameState) => any
    startXiaofanResponse: (state: GameState, general: GeneralInstance, pending: PendingResponse, kind: 'dodge' | 'slash' | 'peach') => { error: string } | void
    triggerChongzhen: (state: GameState, owner: GeneralInstance, card: Card, opponentIndex: number) => void
}

let deps: DodgeResponseDeps

/** index.ts 在模块末尾注入依赖；响应只在运行期被调用，晚于注入 */
export function initDodgeResponse(d: DodgeResponseDeps): void {
    deps = d
}

/**
 * “没出闪”的证据强度：能出闪却硬吃，通常是为了把闪留给更痛的一刀。
 * 诸葛连弩/咆哮下目标还有体力时留闪最合理，证据最弱；被逼出过一张闪后仍闪不了，证据最强。
 * 潜袭封色时手里可能有一张用不出的闪，一并压低。
 */
export function dodgeDeclineWeight(
    state: GameState,
    target: GeneralInstance,
    ctx: PendingContext,
): number {
    if (ctx.unavoidable) return 0
    if (target.qianxiColor) return 0.4
    if ((ctx.dodgesReceived ?? 0) > 0) return 0.95
    const attackerIndex = ctx.attackerGeneralIndex ?? -1
    const attacker = attackerIndex >= 0 ? state.generals[attackerIndex] : null
    const multiSlash = !!attacker && (
        !!weaponEffectOf(state, attacker, EquipmentCardName.CROSSBOW)
        || hasSkill(attacker, 'zhangfei_paoxiao')
        || hasSkill(attacker, 'zhangfei_mou_paoxiao'))
    if (multiSlash && target.hp >= 2) return 0.35
    return 0.85
}

/**
 * 傲才（诸葛恪 / 界诸葛恪）：翻开牌堆顶若干张，唤起类似观星的面板让玩家选择一张可用的【闪】。
 * 面板是插在响应链队首的 SKILL_GUANXING_ARRANGE（mode='aocai'），原响应留在其后等待结果。
 */
export function startAocaiPanel(
    state: GameState,
    targetGeneral: GeneralInstance,
    pending: PendingResponse,
    source: 'dodge' | 'aoe',
): { error: string } | void {
    if (!hasSkill(targetGeneral, 'zhugeke_aocai')) return { error: '你没有此技能' }
    if (state.activeGeneralIndex === state.generals.indexOf(targetGeneral)) {
        return { error: '【傲才】只能在回合外发动' }
    }
    if (state.deck.length === 0) return { error: '牌堆为空' }
    const ctx = pendingCtx(pending)
    if (ctx.zhugeke_aocai_tried) return { error: '本次响应已使用过【傲才】' }
    ctx.zhugeke_aocai_tried = true
    // 界傲才：无手牌时改为观看四张
    const count = hasSkill(targetGeneral, 'zhugeke_jie_aocai') && targetGeneral.hand.length === 0 ? 4 : 2
    const top = state.deck.slice(0, Math.min(count, state.deck.length)).map(c => ({ ...c }))
    const usableIds = top
        .filter(c => isCardUsableAsDodge(targetGeneral, c) && !deps.blockedByQianxi(targetGeneral, c))
        .map(c => c.id)
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_GUANXING_ARRANGE,
        targetGeneralIndex: state.generals.indexOf(targetGeneral),
        context: {
            mode: 'aocai',
            skillId: 'zhugeke_aocai',
            skillName: '傲才',
            description: `观看牌堆顶 ${top.length} 张牌，选择一张可用的【闪】打出`,
            guanxingCards: top,
            zhugeke_aocai_usableIds: usableIds,
            zhugeke_aocai_source: source,
        },
    })
}

export function handleDodgeResponse(
    state: GameState,
    targetGeneral: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond
): { error: string } | void {
    const ctx = pendingCtx<Required<Pick<PendingContext, 'attackerGeneralIndex' | 'dodgesReceived' | 'requiredDodges'>>>(pending)
    const attacker = ctx.attackerGeneralIndex >= 0 ? state.generals[ctx.attackerGeneralIndex] : null
    const action = data.action as string | undefined
    // 岸然牌：本回合使用的下一张牌不能为「岸然」牌（含响应入口）
    if (data.cardId) {
        const handCard = targetGeneral.hand.find(c => c.id === data.cardId)
        if (handCard && anranCardBlocked(state, handCard)) {
            return { error: '【岸然】：这张牌本回合不能使用' }
        }
        if (handCard && gezhiBlocksCard(state, targetGeneral, handCard)) {
            return { error: '【革制】：本回合只能使用指定类别的牌' }
        }
    }
    for (const id of data.cardIds ?? []) {
        const handCard = targetGeneral.hand.find(c => c.id === id)
        if (handCard && gezhiBlocksCard(state, targetGeneral, handCard)) {
            return { error: '【革制】：本回合只能使用指定类别的牌' }
        }
    }
    // 「放弃」也是一种 action（AI 的回退负载就是 { action: 'decline' }）：它没有交牌、也不是响应，
    // 不算 hasCardPayload。否则「不能响应」类校验会把放弃一并拒掉（4914 两臂 势敌 6 次拒绝的第二条）
    const isDecline = action === 'decline'
    const hasCardPayload = !!(data.cardId || (action && !isDecline) || (data.cardIds ?? []).length)
    // 此【杀】不能被响应（伏骑/烈弓/诈降/天义）：只能放弃出【闪】
    if (ctx.unavoidable && hasCardPayload) {
        return { error: '此【杀】不能被【闪】响应' }
    }
    // 势敌②（星黄忠）：你的回合外，你不能响应对你使用的红色【杀】
    if (hasCardPayload && !ctx.unavoidable && huangzhongXingShidiBlocksResponse(targetGeneral, ctx.attackCard)) {
        return { error: '【势敌】：你的回合外不能响应对你使用的红色【杀】' }
    }
    // 謇谔①（陆凯）：被其牌生效的角色本回合不能再抵消牌（正在结算的这张牌除外）
    if (hasCardPayload && jianECannotNegate(targetGeneral, ctx.attackCard?.id)) {
        return { error: '【謇谔】：本回合不能再抵消牌' }
    }
    // 分敌（闪朱儁）：展示期间只能使用或打出示过的牌。
    // 「不能使用或打出手牌」约束的是手牌——八卦阵的判定、傲才/嚣翻读牌堆、卫境/镇御/娴婉
    // 这类不带手牌的「视为使用【闪】」都不受影响（作者口径 2026-12-04）。
    const fendiOwner = state.generals.find(g => g.alive && !!g.fendiSlashId
        && g.fendiSlashId === ctx.attackCard?.id
        && g.zhujun_shan_fendi_targetIndex === state.generals.indexOf(targetGeneral))
    if (fendiOwner) {
        // 「真放弃」= 什么牌也不交、也不选动作；只带 cardId 的响应仍然要过展示校验
        const giveUp = (!action || isDecline) && !data.cardId && (data.cardIds ?? []).length === 0
        const shown = fendiOwner.fendiCardIds ?? []
        if (!giveUp) {
            if (data.cardId) {
                if (!shown.includes(data.cardId)) return { error: '【分敌】：只能使用或打出展示过的牌' }
            } else if ((data.cardIds ?? []).length > 0) {
                // 义烈／龙魂双牌等一次交出多张手牌，必须都是展示过的
                if (!(data.cardIds ?? []).every(id => shown.includes(id))) {
                    return { error: '【分敌】：只能使用或打出展示过的牌' }
                }
            }
        }
    }

    // 婉嫕（杨芷）：目标角色于回合外可暗置杨芷的一张明置手牌视为使用【闪】
    if (data.cardId && tryYangzhiWanyiDodge(state, targetGeneral, data.cardId)) {
        ctx.dodgesReceived = (ctx.dodgesReceived || 0) + 1
        targetGeneral.wushuangRespondedKey = ctx.attackCard?.id ?? ctx.attackCardId ?? ''
        if (ctx.dodgesReceived >= ctx.requiredDodges) {
            addLog(state, `【${getGeneralName(targetGeneral)}】成功防御【杀】`)
            handleDodgeSucceeded(state, targetGeneral, ctx)
        }
        return
    }

    // ── 惊惧（曹芳）：移走其他角色判定区的一张牌，随后视为使用【闪】
    if (action === 'caofang_jingju') {
        return askCaofangJingjuResponsePick(state, targetGeneral, 'dodge')
    }

    // ── 炴营（王必）：使用本次被重铸、留在弃牌堆的牌当【闪】响应
    if (action === 'yingying_recast') {
        const id = String(data.cardId ?? '')
        if (!yingyingRecastCardUsable(state, targetGeneral, id)) {
            return { error: '只能使用本次【炴营】被重铸的牌响应' }
        }
        const di = state.discard.findIndex(c => c.id === id)
        if (di < 0) return { error: '该牌已不在弃牌堆' }
        const card = state.discard[di]
        if (!isCardUsableAsDodge(targetGeneral, card)) return { error: '此牌不能当【闪】使用' }
        state.discard.splice(di, 1)
        consumeYingyingRecastCard(targetGeneral, id)
        ctx.dodgesReceived = (ctx.dodgesReceived || 0) + 1
        targetGeneral.wushuangRespondedKey = ctx.attackCard?.id ?? ctx.attackCardId ?? ''
        addLog(state, `【${getGeneralName(targetGeneral)}】【炴营】使用被重铸的${cardFullName(card)}响应（${ctx.dodgesReceived}/${ctx.requiredDodges}）`)
        if (ctx.dodgesReceived >= ctx.requiredDodges) {
            addLog(state, `【${getGeneralName(targetGeneral)}】成功防御【杀】`)
            handleDodgeSucceeded(state, targetGeneral, ctx)
        }
        return
    }

    // ── 剩墨（族王明山）：需要使用基本牌时，从本回合弃牌堆取牌，视为使用【闪】
    if (action === 'shengmo') {
        const sm = takeShengmoCardForResponse(state, targetGeneral, data.cardId, BasicCardName.DODGE)
        if ('error' in sm) return sm
        if (!sm.usable) return
        ctx.dodgesReceived = (ctx.dodgesReceived || 0) + 1
        targetGeneral.wushuangRespondedKey = ctx.attackCard?.id ?? ctx.attackCardId ?? ''
        addLog(state, `【${getGeneralName(targetGeneral)}】【剩墨】视为使用【闪】（${ctx.dodgesReceived}/${ctx.requiredDodges}）`)
        if (ctx.dodgesReceived >= ctx.requiredDodges) {
            addLog(state, `【${getGeneralName(targetGeneral)}】成功防御【杀】`)
            handleDodgeSucceeded(state, targetGeneral, ctx)
        }
        return
    }

    // ── 镇胆①（闪赵云）：非基本手牌当【闪】打出
    if (action === 'zhendan') {
        const outcome = deps.applyZhendanRespond(state, targetGeneral, data.cardId, BasicCardName.DODGE)
        if (outcome) return outcome
        ctx.dodgesReceived = (ctx.dodgesReceived || 0) + 1
        targetGeneral.wushuangRespondedKey = ctx.attackCard?.id ?? ctx.attackCardId ?? ''
        if (ctx.dodgesReceived >= ctx.requiredDodges) {
            addLog(state, `【${getGeneralName(targetGeneral)}】成功防御【杀】`)
            handleDodgeSucceeded(state, targetGeneral, ctx)
        }
        return
    }

    // ── 玄注（陆凯·阳）：置一张牌，视为使用【闪】
    if (action === 'lukai_xuanzhu') {
        const outcome = deps.applyXuanzhuResponse(state, targetGeneral, data.cardId, '闪')
        if (outcome) return outcome
        ctx.dodgesReceived = (ctx.dodgesReceived || 0) + 1
        targetGeneral.wushuangRespondedKey = ctx.attackCard?.id ?? ctx.attackCardId ?? ''
        if (ctx.dodgesReceived >= ctx.requiredDodges) {
            addLog(state, `【${getGeneralName(targetGeneral)}】成功防御【杀】`)
            handleDodgeSucceeded(state, targetGeneral, ctx)
        }
        return
    }

    // ── 嚣翻（彭羕）：观看牌堆底，取一张【闪】响应
    if (action === 'xiaofan') return deps.startXiaofanResponse(state, targetGeneral, pending, 'dodge')

    // ── 领戍①（谋淳于琼）：非基本手牌当【闪】打出
    if (action === 'lingshu_dodge') {
        const outcome = deps.applyLingshuResponse(state, targetGeneral, data, BasicCardName.DODGE)
        if (outcome) return outcome
        ctx.dodgesReceived = (ctx.dodgesReceived || 0) + 1
        targetGeneral.wushuangRespondedKey = ctx.attackCard?.id ?? ctx.attackCardId ?? ''
        if (ctx.dodgesReceived >= ctx.requiredDodges) {
            addLog(state, `【${getGeneralName(targetGeneral)}】成功防御【杀】`)
            handleDodgeSucceeded(state, targetGeneral, ctx)
        }
        return
    }

    // ── 动虚（族陈泰）：执行阳/阴效果，然后视为使用一张【闪】
    if (action === 'dongxu_dodge') {
        const outcome = deps.applyDongxuDodge(state, targetGeneral, data)
        if (outcome) return outcome
        ctx.dodgesReceived = (ctx.dodgesReceived || 0) + 1
        targetGeneral.wushuangRespondedKey = ctx.attackCard?.id ?? ctx.attackCardId ?? ''
        if (ctx.dodgesReceived >= ctx.requiredDodges) {
            addLog(state, `【${getGeneralName(targetGeneral)}】成功防御【杀】`)
            handleDodgeSucceeded(state, targetGeneral, ctx)
        }
        return
    }

    // ── 营盈（马伦）：把手牌数调整为手牌上限，视为打出一张【闪】
    if (action === 'yingying_dodge') {
        const outcome = applyYingyingDodge(state, targetGeneral, data.cardIds)
        if (outcome) return outcome
        ctx.dodgesReceived = (ctx.dodgesReceived || 0) + 1
        targetGeneral.wushuangRespondedKey = ctx.attackCard?.id ?? ctx.attackCardId ?? ''
        if (ctx.dodgesReceived >= ctx.requiredDodges) {
            addLog(state, `【${getGeneralName(targetGeneral)}】成功防御【杀】`)
            handleDodgeSucceeded(state, targetGeneral, ctx)
        }
        return
    }

    // ── 断拒（傅肜）：每回合限一次，将所有手牌当作【闪】使用
    if (action === 'duanju_dodge') {
        const outcome = applyFutongDuanjuDodge(state, targetGeneral)
        if (outcome) return outcome
        ctx.dodgesReceived = (ctx.dodgesReceived || 0) + 1
        targetGeneral.wushuangRespondedKey = ctx.attackCard?.id ?? ctx.attackCardId ?? ''
        if (ctx.dodgesReceived >= ctx.requiredDodges) {
            addLog(state, `【${getGeneralName(targetGeneral)}】成功防御【杀】`)
            handleDodgeSucceeded(state, targetGeneral, ctx)
        }
        return
    }

    // ── 卫境（鲁芝）：每轮限一次，视为使用一张【闪】
    if (action === 'weijing_dodge') {
        if (!hasSkill(targetGeneral, 'luzhi_weijing')) return { error: '你没有此技能' }
        const roundNo = currentRound(state)
        if (targetGeneral.weijingRound !== undefined && targetGeneral.weijingRound === roundNo) {
            return { error: '本轮已发动过【卫境】' }
        }
        targetGeneral.weijingRound = roundNo
        ctx.dodgesReceived = (ctx.dodgesReceived || 0) + 1
        targetGeneral.wushuangRespondedKey = ctx.attackCard?.id ?? ctx.attackCardId ?? ''
        addLog(state, `【${getGeneralName(targetGeneral)}】发动【卫境】，视为使用一张【闪】（${ctx.dodgesReceived}/${ctx.requiredDodges}）`)
        if (ctx.dodgesReceived >= ctx.requiredDodges) {
            addLog(state, `【${getGeneralName(targetGeneral)}】成功防御【杀】`)
            handleDodgeSucceeded(state, targetGeneral, ctx)
        }
        return
    }

    // ── 镇御（谋朱然）：横置一名未横置的角色，视为使用一张【闪】
    if (action === 'zhenyu_dodge') {
        const zyReason = zhenyuBlockedReason(state, targetGeneral)
        if (zyReason) return { error: zyReason }
        const zyChain = pickZhenyuChainTarget(state, targetGeneral)
        if (!zyChain) return { error: '没有未横置的角色' }
        chainGeneral(state, zyChain, '镇御')
        markZhenyuUsed(state, targetGeneral, BasicCardName.DODGE)
        ctx.dodgesReceived = (ctx.dodgesReceived || 0) + 1
        targetGeneral.wushuangRespondedKey = ctx.attackCard?.id ?? ctx.attackCardId ?? ''
        addLog(state, `【${getGeneralName(targetGeneral)}】发动【镇御】，横置【${getGeneralName(zyChain)}】，视为使用一张【闪】（${ctx.dodgesReceived}/${ctx.requiredDodges}）`)
        if (ctx.dodgesReceived >= ctx.requiredDodges) {
            addLog(state, `【${getGeneralName(targetGeneral)}】成功防御【杀】`)
            handleDodgeSucceeded(state, targetGeneral, ctx)
        }
        return
    }

    // ── 娴婉（杨艳）：未横置时横置武将牌，视为使用一张【闪】
    if (action === 'xianwan_dodge') {
        if (!hasSkill(targetGeneral, 'yangyan_xianwan')) return { error: '你没有此技能' }
        if (targetGeneral.chained) return { error: '【娴婉】需未横置时发动' }
        chainGeneral(state, targetGeneral, '娴婉')
        ctx.dodgesReceived = (ctx.dodgesReceived || 0) + 1
        targetGeneral.wushuangRespondedKey = ctx.attackCard?.id ?? ctx.attackCardId ?? ''
        addLog(state, `【${getGeneralName(targetGeneral)}】发动【娴婉】，横置武将牌，视为使用一张【闪】（${ctx.dodgesReceived}/${ctx.requiredDodges}）`)
        maybeTriggerLeiji(state, targetGeneral)
        if (ctx.dodgesReceived >= ctx.requiredDodges) {
            addLog(state, `【${getGeneralName(targetGeneral)}】成功防御【杀】`)
            handleDodgeSucceeded(state, targetGeneral, ctx)
        }
        return
    }

    // ── 卸尾（管亥）：将两张手牌置于武将牌上称为“饵”，视为使用一张【闪】
    if (action === 'xiewan_dodge') {
        if (!hasSkill(targetGeneral, 'guanhai_xiewan')) return { error: '你没有此技能' }
        const outcome = applyGuanhaiXiewanDodge(state, targetGeneral, data.cardIds)
        if (outcome) return outcome
        ctx.dodgesReceived = (ctx.dodgesReceived || 0) + 1
        targetGeneral.wushuangRespondedKey = ctx.attackCard?.id ?? ctx.attackCardId ?? ''
        if (ctx.dodgesReceived >= ctx.requiredDodges) {
            addLog(state, `【${getGeneralName(targetGeneral)}】成功防御【杀】`)
            handleDodgeSucceeded(state, targetGeneral, ctx)
        }
        return
    }

    // ── 傲才（诸葛恪）：回合外观看牌堆顶两张，使用其中一张【闪】
    if (action === 'aocai') {
        if (!hasSkill(targetGeneral, 'zhugeke_aocai')) return { error: '你没有此技能' }
        if (state.activeGeneralIndex === state.generals.indexOf(targetGeneral)) {
            return { error: '【傲才】只能在回合外发动' }
        }
        return startAocaiPanel(state, targetGeneral, pending, 'dodge')
    }

    // ── 活墨（钟繇）：将一张黑色非基本牌置于牌堆顶，视为使用【闪】
    if (action === 'huomo') {
        if (!hasSkill(targetGeneral, 'zhongyao_huomo')) return { error: '你没有此技能' }
        if (!data.cardId) return { error: '请选择一张黑色非基本牌' }
        const hmCard = findCardInHandOrEquip(targetGeneral, data.cardId)
        if (!hmCard) return { error: '找不到该牌' }
        const isBlackCard = hmCard.suit === CardSuit.SPADE || hmCard.suit === CardSuit.CLUB
        if (hmCard.category === CardCategory.BASIC || !isBlackCard) {
            return { error: '【活墨】须将一张黑色非基本牌置于牌堆顶' }
        }
        const hmRemoved = detachCardFromHandOrEquip(state, targetGeneral, hmCard.id)
        if ('error' in hmRemoved) return hmRemoved
        state.deck.unshift(hmCard)
        ctx.dodgesReceived = (ctx.dodgesReceived || 0) + 1
        targetGeneral.wushuangRespondedKey = ctx.attackCard?.id ?? ctx.attackCardId ?? ''
        addLog(state, `【${getGeneralName(targetGeneral)}】发动【活墨】，将${cardFullName(hmCard)}置于牌堆顶，视为使用【闪】`)
        if (ctx.dodgesReceived >= ctx.requiredDodges) {
            addLog(state, `【${getGeneralName(targetGeneral)}】成功防御【杀】`)
            handleDodgeSucceeded(state, targetGeneral, ctx)
        }
        return
    }

    // ── 饰非（郭图逢纪）：令当前回合角色摸一张，然后弃手牌最多者一张牌，视为使用【闪】
    if (action === 'shifei') {
        if (!hasSkill(targetGeneral, 'guotu_shifei')) return { error: '你没有此技能' }
        const shifeiCtx = ctx
        if (shifeiCtx.guotu_jie_shifei_tried) return { error: '本次响应已使用过【饰非】' }
        const turnGeneral = state.generals[state.activeGeneralIndex]
        if (!turnGeneral) return { error: '没有当前回合角色' }
        shifeiCtx.guotu_jie_shifei_tried = true
        const sfDrawn = drawForGeneral(state, turnGeneral, 1)
        turnGeneral.hand.push(...sfDrawn)
        addLog(state, `【${getGeneralName(targetGeneral)}】发动【饰非】，【${getGeneralName(turnGeneral)}】摸${sfDrawn.length}张牌`)
        const othersMax = Math.max(0, ...state.generals
            .filter(g => g.alive && g !== turnGeneral)
            .map(g => g.hand.length))
        if (turnGeneral.hand.length <= othersMax) {
            const wealthiest = state.generals
                .filter(g => g.alive && g.hand.length > 0)
                .sort((a, b) => b.hand.length - a.hand.length)[0]
            if (wealthiest) deps.discardRandomHandCardOf(state, targetGeneral, wealthiest)
            ctx.dodgesReceived = (ctx.dodgesReceived || 0) + 1
        targetGeneral.wushuangRespondedKey = ctx.attackCard?.id ?? ctx.attackCardId ?? ''
            addLog(state, `【${getGeneralName(targetGeneral)}】因【饰非】视为使用【闪】`)
            if (ctx.dodgesReceived >= ctx.requiredDodges) {
                addLog(state, `【${getGeneralName(targetGeneral)}】成功防御【杀】`)
                handleDodgeSucceeded(state, targetGeneral, ctx)
            }
        }
        return
    }

    // ── 龙魂（神赵云）：两张♣当【闪】打出，弃置当前回合角色一张牌
    if (!action && !data.cardId && (data.cardIds ?? []).length === 2) {
        if (!hasSkill(targetGeneral, 'zhaoyun_shen_longhun')) return { error: '你没有此技能' }
        const pair = resolveLonghunPairCards(targetGeneral, data.cardIds, CardSuit.CLUB)
        if ('error' in pair) return pair
        for (const card of pair.cards) {
            if (!isCardUsableAsDodge(targetGeneral, card)) return { error: '此牌不能当【闪】使用' }
            if (anranCardBlocked(state, card)) return { error: '【岸然】：这张牌本回合不能使用' }
            if (gezhiBlocksCard(state, targetGeneral, card)) return { error: '【革制】：本回合只能使用指定类别的牌' }
            if (yujinBlocks(targetGeneral, state, card)) return { error: '【诱进】：本回合不能打出点数小于拼点牌的手牌' }
            if (wanshaSpConvertsCard(state, targetGeneral, card)) return { error: '【完杀】：红色基本牌视为【杀】，不能当【闪】使用' }
            if (deps.blockedByQianxi(targetGeneral, card)) return { error: targetGeneral.caozhenSpSidiBanColor ? '【司敌】：本阶段不能打出此颜色的牌' : '【潜袭】：不能打出该颜色的手牌' }
        }
        for (const card of pair.cards) {
            const idx = targetGeneral.hand.findIndex(c => c.id === card.id)
            if (idx >= 0) targetGeneral.hand.splice(idx, 1)
            enterDiscardPile(state, card)
            ctx.dodgeCards = [...(ctx.dodgeCards ?? []), card]
            checkMingzhe(state, targetGeneral, card)
            noteExpansionCardUsed(state, targetGeneral, card, [], undefined, false)
            deps.markPlayedBasic(targetGeneral, card, BasicCardName.DODGE, state)
            if (isSlashCard(card)) deps.triggerChongzhen(state, targetGeneral, card, ctx.attackerGeneralIndex)
        }
        ctx.dodgesReceived = (ctx.dodgesReceived || 0) + 1
        targetGeneral.wushuangRespondedKey = ctx.attackCard?.id ?? ctx.attackCardId ?? ''
        addLog(state, `【${getGeneralName(targetGeneral)}】发动【龙魂】，将${cardFullName(pair.cards[0])}、${cardFullName(pair.cards[1])}当【闪】打出（${ctx.dodgesReceived}/${ctx.requiredDodges}）`)
        if (ctx.dodgesReceived >= ctx.requiredDodges) {
            addLog(state, `【${getGeneralName(targetGeneral)}】成功防御【杀】`)
            handleDodgeSucceeded(state, targetGeneral, ctx)
        }
        // 双牌弃当前回合角色一张牌由神赵云人工选牌；放在当前闪响应出队之后，避免被 shift 误删
        beginLonghunDiscardPick(state, targetGeneral)
        maybeTriggerLeiji(state, targetGeneral)
        return
    }

    // ── 八卦阵判定 ──
    if (action === 'eight_trigrams') {
        const dgBagua = effectiveArmorOf(state, targetGeneral)
        if (dgBagua?.card.name !== EquipmentCardName.EIGHT_TRIGRAMS) return { error: '未装备八卦阵' }
        // 无前（神吕布）：该角色的防具牌失效
        if (armorDisabledByWuqian(state, targetGeneral)) return { error: '【无前】：防具牌失效，无法使用八卦阵' }
        // 青釭剑无视防具
        if (weaponEffectOf(state, attacker, EquipmentCardName.QINGGANG_SWORD)) return { error: '青釭剑无视防具，无法使用八卦阵' }
        // 陷阵（界高顺）：拼点赢后对其使用牌无视防具
        if (xianzhenIgnoresArmor(state, attacker, targetGeneral)) {
            return { error: '【陷阵】无视防具，无法使用八卦阵' }
        }
        if (ctx.eightTrigramsUsed && (ctx.eightTrigramsJudgedFor ?? -1) === (ctx.dodgesReceived ?? 0)) {
            return { error: '本次响应已使用过【八卦阵】' }
        }
        if (state.deck.length === 0) return { error: '牌堆为空' }
        ctx.eightTrigramsUsed = true
        // 记账「这次是用在第几张【闪】上」：判红后 dodgesReceived +1，多闪需求里还能再判一次
        ctx.eightTrigramsJudgedFor = ctx.dodgesReceived ?? 0
        noteTongshangArmorEffect(state, targetGeneral, dgBagua.shared)
        performSkillJudge(state, targetGeneral, 'eight_trigrams', '八卦阵', {})
        return
    }

    if (data.cardId) {
        const cardIdx = targetGeneral.hand.findIndex((c) => c.id === data.cardId)
        if (cardIdx === -1) return { error: '手牌中没有此牌' }
        const card = targetGeneral.hand[cardIdx]

        if (!isCardUsableAsDodge(targetGeneral, card)) return { error: '此牌不能当【闪】使用' }
        // 诱进（闪陆逊）：本回合不能打出点数小于拼点牌的手牌
        const yujinDodge = yujinBlocks(targetGeneral, state, card)
        if (yujinDodge) return { error: yujinDodge }
        // 完杀（SP贾诩）：其回合内其他角色的红色基本牌均视为【杀】，不能当【闪】打出
        if (wanshaSpConvertsCard(state, targetGeneral, card)) {
            return { error: '【完杀】：红色基本牌视为【杀】，不能当【闪】使用' }
        }
        if (deps.blockedByQianxi(targetGeneral, card)) return { error: targetGeneral.caozhenSpSidiBanColor ? '【司敌】：本阶段不能打出此颜色的牌' : '【潜袭】：不能打出该颜色的手牌' }

        targetGeneral.hand.splice(cardIdx, 1)
        enterDiscardPile(state, card)
        ctx.dodgeCards = [...(ctx.dodgeCards ?? []), card]
        checkMingzhe(state, targetGeneral, card)
        ctx.dodgesReceived = (ctx.dodgesReceived || 0) + 1
        targetGeneral.wushuangRespondedKey = ctx.attackCard?.id ?? ctx.attackCardId ?? ''
        if (card.name !== BasicCardName.DODGE && hasSkill(targetGeneral, 'zhaoyun_shen_longhun')) {
            addLog(state, `【${getGeneralName(targetGeneral)}】发动【龙魂】，将${cardFullName(card)}当【闪】打出（${ctx.dodgesReceived}/${ctx.requiredDodges}）`)
        } else if (card.name !== BasicCardName.DODGE && isSlashCard(card) && hasSkill(targetGeneral, 'zhaoyun_longdan')) {
            addLog(state, `【${getGeneralName(targetGeneral)}】发动【龙胆】，将${cardFullName(card)}当【闪】打出（${ctx.dodgesReceived}/${ctx.requiredDodges}）`)
        } else if (card.name !== BasicCardName.DODGE && hasSkill(targetGeneral, 'zhaoyun_mou_longdan')) {
            addLog(state, `【${getGeneralName(targetGeneral)}】发动【龙胆】，将${cardFullName(card)}当【闪】打出（${ctx.dodgesReceived}/${ctx.requiredDodges}）`)
        } else {
            addLog(state, `【${getGeneralName(targetGeneral)}】出了${cardFullName(card)}（${ctx.dodgesReceived}/${ctx.requiredDodges}）`)
        }

        if (ctx.dodgesReceived >= ctx.requiredDodges) {
            addLog(state, `【${getGeneralName(targetGeneral)}】成功防御【杀】`)
            handleDodgeSucceeded(state, targetGeneral, ctx)
        }
        // 蒺藜（沙摩柯）：打出【闪】同样计入“使用或打出”的张数
        // 规则：响应【杀】使用【闪】属于「使用」牌（不是打出）；只有响应【万箭齐发】/
        // 【南蛮入侵】的【闪】/【杀】才是「打出」。所以这里 playedByResponse 必须为 false。
        noteExpansionCardUsed(state, targetGeneral, card, [], undefined, false)
        deps.markPlayedBasic(targetGeneral, card, BasicCardName.DODGE, state)
        // 冲阵（SP赵云）：以【龙胆】将【杀】当【闪】打出后
        if (isSlashCard(card)) {
            deps.triggerChongzhen(state, targetGeneral, card, ctx.attackerGeneralIndex)
        }
        // 雷击（张角）：使用【闪】选择目标后
        maybeTriggerLeiji(state, targetGeneral)
    } else {
        // 放弃出闪
        noteDecline(state, state.generals.indexOf(targetGeneral), 'dodge',
            dodgeDeclineWeight(state, targetGeneral, ctx))
        addLog(state, `【${getGeneralName(targetGeneral)}】没有出【闪】`)
        handleDodgeFailed(state, targetGeneral, ctx)
    }
}

export function handleDodgeSucceeded(
    state: GameState,
    targetGeneral: GeneralInstance,
    ctx: { attackerGeneralIndex: number; attackCard?: Card }
): void {
    // 先移除 DODGE pending（必须在 unshift 武器效果之前，否则 shift 会移错对象）
    state.pendingResponseQueue.shift()
    afterDodgeCancelled(state, targetGeneral, ctx)
}

/**
 * 「【闪】抵消成立」之后的公共后续，**入参里 DODGE pending 已出队**。
 *
 * 真手牌闪（`handleDodgeSucceeded`）与八卦阵判定成功（judge 侧 splice 掉 pending）
 * 必须走同一份：分敌清理、謇谔②、以及刺【杀】的「弃一张手牌，弃不出来则此【闪】无效」。
 * 以前八卦阵那条路直接跳去 `handleDodgeSucceededAfterRemoval`，刺【杀】的弃牌整个被绕过。
 */
export function afterDodgeCancelled(
    state: GameState,
    targetGeneral: GeneralInstance,
    ctx: { attackerGeneralIndex: number; attackCard?: Card }
): void {
    // 分敌（闪朱儁）：本【杀】结算结束，清除展示记录
    const fendiOwner = state.generals.find(g => !!g.fendiSlashId
        && g.fendiSlashId === ctx.attackCard?.id)
    if (fendiOwner) {
        fendiOwner.fendiSlashId = undefined
        fendiOwner.fendiCardIds = []
        fendiOwner.zhujun_shan_fendi_targetIndex = undefined
    }
    // 謇谔②（陆凯）：抵消牌后本回合不能再成为牌的目标
    markJianENegate(state, targetGeneral)
    // 刺【杀】（含刺杀牌）：被【闪】抵消后，须弃一张手牌。
    // 手里一张牌都没有 ⇒ 这张【闪】无效（刺【杀】照常造成伤害），且其不能再响应这张刺【杀】
    if (isStabSlash(ctx.attackCard)) {
        if (targetGeneral.hand.length > 0) {
            addLog(state, `【${getGeneralName(targetGeneral)}】须弃置一张手牌，否则刺【杀】依然造成伤害`)
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_PICK_CARD,
                targetGeneralIndex: state.generals.indexOf(targetGeneral),
                context: {
                    skillId: 'stab_discard', skillName: '刺【杀】',
                    description: '弃置一张手牌（刺【杀】被【闪】抵消后的代价）',
                    count: 1, mode: 'discard',
                    candidateCardIds: targetGeneral.hand.map(c => c.id),
                    stab_discard_attackerIndex: ctx.attackerGeneralIndex,
                    attackCard: ctx.attackCard,
                },
            })
            return
        }
        // 不能响应：标记「此牌不能被【闪】响应」，requiredDodges 之类多闪需求也不再回头询问
        if (ctx.attackCard) ctx.attackCard.unavoidable = true
        addLog(state, `【${getGeneralName(targetGeneral)}】没有手牌可弃，此【闪】无效，刺【杀】依然造成伤害`)
        deps.applyStabSlashHit(state, targetGeneral, ctx.attackerGeneralIndex, ctx.attackCard)
        return
    }
    deps.handleDodgeSucceededAfterRemoval(state, targetGeneral, ctx)
}

/**
 * 麒麟弓（加强）：你使用【杀】对其造成伤害后，可弃1张手牌，
 * 弃置其装备区里与弃牌**花色相同**的一张牌。
 *
 * 与标准版的分工：标准版在命中前弃坐骑（上面那段），加强版不再有那一步，
 * 只留这条伤害后的拆装备。弃牌与花色匹配都在 EQUIP_KYLIN_BOW_CHOICE 结算。
 */
function maybeKylinBowAfterDamage(
    state: GameState,
    attacker: GeneralInstance | null | undefined,
    target: GeneralInstance,
    attackCard: Card | undefined,
    hpBefore: number,
): void {
    if (state.weaponEnhance !== true) return
    if (!attacker?.alive) return
    const kbWeapon = weaponEffectOf(state, attacker, EquipmentCardName.KYLIN_BOW)
    if (!kbWeapon) return
    // 伤害被防止（藤甲 / 智迟等）时没有「造成伤害后」
    if (target.hp >= hpBefore) return
    if (!target.alive) return
    if (skillUseBlocked(state, attacker, 'weapon:kylin_bow')) return
    // 奇才（界黄月英）：其他角色不能弃置其防具牌
    const armorLocked = target.generalId === 'huangyueying_jie' && hasSkill(target, 'huangyueying_qicai')
    const slots = (['weapon', 'armor', 'plus_horse', 'minus_horse', 'treasure'] as const)
        .filter((s) => {
            if (s === 'armor' && armorLocked) return false
            const equipCard = target.equip[s]
            if (!equipCard) return false
            return attacker.hand.some((c) => c.suit === equipCard.suit)
        })
    if (slots.length === 0) return
    noteTongshangSharedEffect(state, attacker, kbWeapon.shared)
    state.pendingResponseQueue.push({
        type: ResponseType.EQUIP_KYLIN_BOW_CHOICE,
        targetGeneralIndex: state.generals.indexOf(attacker),
        context: {
            skillId: 'equip_kylin_bow',
            skillName: '麒麟弓',
            description: `弃1张手牌，弃置【${getGeneralName(target)}】装备区里同花色的一张牌`,
            equip_kylin_bow_afterDamage: true,
            targetIndex: state.generals.indexOf(target),
            attackCard,
            equipSlots: [...slots],
        },
    })
}

function handleDodgeFailed(
    state: GameState,
    targetGeneral: GeneralInstance,
    ctx: {
        attackerGeneralIndex: number
        attackCard?: Card
        mingceJieOwnerIndex?: number
    }
): void {
    const attacker = ctx.attackerGeneralIndex >= 0 ? state.generals[ctx.attackerGeneralIndex] : null

    // 刚谏（田丰）：这张【杀】真的打中了 —— 撤掉使用者「本回合不能使用锦囊牌」的标记
    if (ctx.attackCard?.gangjianOwnerIndex !== undefined) {
        const gjOwner = state.generals[ctx.attackCard.gangjianOwnerIndex]
        if (gjOwner) {
            gjOwner.gangjianNoTrickTurn = undefined
            addLog(state, `【${getGeneralName(gjOwner)}】的【刚谏】造成了伤害，本回合仍可使用锦囊牌`)
        }
    }

    // 冰杀：造成的伤害改为弃置目标两张牌（目标无牌时按普通【杀】结算）
    if (attacker && ctx.attackCard?.name === BasicCardName.ICE_SLASH) {
        const iceTotal = targetGeneral.hand.length +
            Object.values(targetGeneral.equip).filter(e => e != null).length
        if (iceTotal > 0) {
            state.pendingResponseQueue.shift()
            state.pendingResponseQueue.unshift({
                type: ResponseType.EQUIP_ICE_SWORD_PICK,
                targetGeneralIndex: ctx.attackerGeneralIndex,
                context: {
                    iceTargetIndex: state.generals.indexOf(targetGeneral),
                    remainingPicks: 2,
                    iceLabel: '冰杀',
                },
            })
            addLog(state, `【${getGeneralName(targetGeneral)}】未出【闪】，【冰杀】改为弃置其两张牌`)
            deps.noteSlashTargetResolved(state, ctx.attackCard)
            return
        }
    }

    // 寒冰剑：弃目标2牌不造伤
    const iceWeapon = attacker ? weaponEffectOf(state, attacker, EquipmentCardName.ICE_SWORD) : undefined
    if (iceWeapon && attacker && !skillUseBlocked(state, attacker, 'weapon:ice_sword')) {
        const targetTotalCards = targetGeneral.hand.length +
            Object.values(targetGeneral.equip).filter(e => e != null).length
        if (targetTotalCards > 0) {
            consumeSkillUse(state, attacker, 'weapon:ice_sword')
            noteTongshangSharedEffect(state, attacker, iceWeapon.shared)
            state.pendingResponseQueue.shift()
            // 只做预览：放弃寒冰剑时的真实伤害在结算时重算，避免消耗一次性加成
            const killDamage = deps.calcKillDamage(state, attacker, targetGeneral, ctx.attackCard, true)
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: state.generals.indexOf(attacker),
                context: {
                    skillId: 'equip_ice_sword',
                    skillName: '寒冰剑',
                    description: `弃【${getGeneralName(targetGeneral)}】2张牌，不造成伤害`,
                    targetIndex: state.generals.indexOf(targetGeneral),
                    attackCard: ctx.attackCard,
                    killDamage,
                },
            })
            return
        }
    }

    // 麒麟弓：标准版在命中前弃目标坐骑；加强版改为「造成伤害后弃1张手牌、拆其同花色装备」，
    // 由 maybeKylinBowAfterDamage 在伤害结算之后询问，这里不再询问（见该函数）
    const kbStd = attacker ? weaponEffectOf(state, attacker, EquipmentCardName.KYLIN_BOW) : undefined
    if (state.weaponEnhance !== true && kbStd && attacker
        && !skillUseBlocked(state, attacker, 'weapon:kylin_bow')) {
        const hasPlus = !!targetGeneral.equip.plus_horse
        const hasMinus = !!targetGeneral.equip.minus_horse
        if (hasPlus || hasMinus) {
            consumeSkillUse(state, attacker, 'weapon:kylin_bow')
            noteTongshangSharedEffect(state, attacker, kbStd.shared)
            state.pendingResponseQueue.shift()
            // 只做预览：真正伤害在弃马 / 放弃后结算时重算，避免询问期就消耗一次性加成
            const killDamage = deps.calcKillDamage(state, attacker, targetGeneral, ctx.attackCard, true)
            if (hasPlus && hasMinus) {
                // 两匹马，需要选择
                state.pendingResponseQueue.unshift({
                    type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                    targetGeneralIndex: state.generals.indexOf(attacker),
                    context: {
                        skillId: 'equip_kylin_bow',
                        skillName: '麒麟弓',
                        description: `是否弃【${getGeneralName(targetGeneral)}】一匹坐骑？`,
                        targetIndex: state.generals.indexOf(targetGeneral),
                        killDamage,
                        attackCard: ctx.attackCard,
                    },
                })
            } else {
                // 只有一匹马，询问是否发动
                state.pendingResponseQueue.unshift({
                    type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                    targetGeneralIndex: state.generals.indexOf(attacker),
                    context: {
                        skillId: 'equip_kylin_bow_auto',
                        skillName: '麒麟弓',
                        description: `是否弃【${getGeneralName(targetGeneral)}】的坐骑？`,
                        targetIndex: state.generals.indexOf(targetGeneral),
                        killDamage,
                        attackCard: ctx.attackCard,
                        equip_kylin_bow_auto_horseType: hasPlus ? 'plus' : 'minus',
                    },
                })
            }
            return
        }
    }

    // 计算伤害（含忠义加成）
    const killDamage = deps.calcKillDamage(state, attacker, targetGeneral, ctx.attackCard)
    const mingceJieOwnerIdx = ctx.mingceJieOwnerIndex as number | undefined
    const mingceHpBefore = targetGeneral.hp
    // 先移除 DODGE 响应，再造成伤害（dealDamage 可能 unshift 被动技能到队列头部）
    state.pendingResponseQueue.shift()
    // 忠勇：先入队，随后 dealDamage 的濒死/伤害技能会排在它前面
    deps.maybeZhongyong(state, ctx.attackerGeneralIndex, state.generals.indexOf(targetGeneral), ctx)
    dealDamage(state, attacker, targetGeneral, killDamage, ctx.attackCard?.id, deps.slashDamageOpts(attacker, ctx.attackCard, state.weaponEnhance === true, state))
    // 麒麟弓（加强）：造成伤害后，可弃1张手牌拆其同花色装备
    maybeKylinBowAfterDamage(state, attacker, targetGeneral, ctx.attackCard, mingceHpBefore)
    // 明策②（界陈宫）：此【杀】造成伤害后，陈宫与使用者各摸一张
    if (mingceJieOwnerIdx !== undefined && mingceJieOwnerIdx >= 0 && targetGeneral.hp < mingceHpBefore) {
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: mingceJieOwnerIdx,
            context: {
                skillId: 'chengong_mingce_draw',
                autoExecute: true,
                chengong_mingce_draw_otherIndex: state.generals.indexOf(targetGeneral),
            },
        })
    }
    deps.noteSlashTargetResolved(state, ctx.attackCard)
}

export function isCardUsableAsDodge(general: GeneralInstance, card: Card): boolean {
    if (card.name === BasicCardName.DODGE) return true
    if (hasSkill(general, 'zhaoyun_longdan') && isSlashCard(card)) return true
    if (zhaoyunMouLongdanCan(general, card, BasicCardName.DODGE)) return true
    if (hasSkill(general, 'zhenji_qingguo') && (card.suit === CardSuit.SPADE || card.suit === CardSuit.CLUB)) return true
    if (hasSkill(general, 'zhaoyun_shen_longhun') && card.suit === CardSuit.CLUB) return true
    return false
}

export function jianECannotNegate(general: GeneralInstance, cardId?: string): boolean {
    if (general.jianEBlockNegateThisTurn !== true) return false
    return !cardId || general.jianEBlockExemptCardId !== cardId
}

export function markJianENegate(state: GameState, general: GeneralInstance): void {
    if (!hasSkill(general, 'lukai_jiane') || general.jianEImmuneThisTurn === true) return
    general.jianEImmuneThisTurn = true
    addLog(state, `【${getGeneralName(general)}】发动【謇谔】，本回合不能再成为所有角色使用牌的目标`)
}

/**
 * 剑道③（王越）：目标选择“不能响应此【杀】”时，把其【闪】响应直接按未闪中结算。
 * 需先把对应【闪】询问移到队首，handleDodgeFailed 内部会自行 shift 掉它。
 */
export function resolveWangyueSlashNoDodge(
    state: GameState,
    targetGeneral: GeneralInstance,
    attackerIndex: number,
    card: Card,
): boolean {
    const targetIdx = state.generals.indexOf(targetGeneral)
    const idx = state.pendingResponseQueue.findIndex(p =>
        p.type === ResponseType.DODGE
        && p.targetGeneralIndex === targetIdx
        && pendingCtx(p).attackCard?.id === card.id,
    )
    if (idx < 0) return false
    const [pending] = state.pendingResponseQueue.splice(idx, 1)
    state.pendingResponseQueue.unshift(pending)
    handleDodgeFailed(state, targetGeneral, {
        attackerGeneralIndex: attackerIndex,
        attackCard: card,
    })
    return true
}
