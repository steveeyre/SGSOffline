import { enterDiscardPile, flushCardEnterDiscardHooks } from './card-loss-hooks'
/**
 * 响应链共用的结算小件：闪判定与后续、求桃、无懈窗口、拼点续接、虚拟锦囊/杀的执行、各类技能的响应用牌。
 */
import { GameState, GeneralInstance, Card, TurnPhase, ResponseType, PendingResponse, BasicCardName, TrickCardName, TrickType, EquipSlot, CardSuit, IntentRespond, CardCategory, EquipmentCardName, SkillType } from 'sgsoffline-shared'
import { addFx, addLog, getActiveGeneral, getAttackRange, getHandLimit, maybeChunlaoPickup } from '../game-state'
import { drawCards, ensureDeck } from '../deck'
import { cardDisplayName, cardFullName, hasBaguaArmor, suitSymbol, SUIT_SYMBOL, valueName } from '../card-utils'
import '../card-name-length'
import { getGeneralById, getGeneralName, getSkillDefById, skillBaseId } from '../generals'
import { maybeXuyingFlipUp } from './simayi-sp-skills'
import { maybeJixiangHelp } from './zhenji-shan-skills'
import '../position-score'
import { rememberCards } from '../ai-memory'
import { noteDecline } from '../public-events'
import { randomInt } from '../rng'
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
import { noteTongshangSharedEffect, weaponEffectOf } from './tongshang-utils'
import { continueTurnFromJudge, continueFromPrepPhase, finishTurn, beginActionPhase, advanceAfterTurn, resolveDufeng, swapQingzhongHands, resolveXiaoguo, continueAfterYanyu, continueAfterZhouxuan, finishJudgePhaseAndContinue, enterDiscardPhaseOrSkip, resumeShuomengPhase } from '../turn-manager'
import { anranCardBlocked, GOUDE_DISCARD_HAND, applyFieldMove, changeMaxHp, discardCardsOf, cardCategoryLabel, cardKeepValue, checkTuntian, clearEquipSlot, currentPhaseKey, currentRound, detachCardFromHandOrEquip, equipCardsOf, findCardAnywhere, findCardInHandOrEquip, gezhiBlocksCategory, hasSkill, indexOfGeneral, markGoude, movableFieldCards, noteFenjiActiveLoss, recoverHp, renjieMarksOf, spendRenjie, triggerLianying, triggerXiaoji, tryResetChain, pushReplacedEquip, virtualCardRegistry, AOE_VIRTUAL_TRICKS, clearZhenyuOnHandBasic, limuNoLimit, markZhenyuUsed, pickZhenyuChainTarget, xianzhenIgnoresArmor, zhenyuBlockedReason } from './base'
import { askChooseTarget, askSkill, chainGeneral, checkMingzhe, dealDamage, drawForGeneral, loseHp, maybeWeishuDiscard, maybeZongxuan, removeCardFromHandOrEquip, resolvePangtongNiepan, triggerNishou } from './damage'
import { drawAfterLoss } from './shangshi-timing'
import './damage'
import './damage'
import './dying'
import { markDaili, noteExpansionCardUsed, settleJiewuShow, settleJiewuTop } from './expansion-cards'
import { handleDuelResponse } from './duel-response'
import { performSkillJudge, maybeTriggerLeiji } from './judge'
import { handleDodgeResponse, isCardUsableAsDodge, jianECannotNegate, markJianENegate } from './dodge-response'
import { AUTO_EXECUTE_HANDLERS, registerAutoExecute } from './auto-execute'
import { runCardPlayedHooks, runCardUsedHooks } from './card-used-hooks'
import { runCardUseUnavoidableHooks } from './card-use-unavoidable'
import './card-use'
import './skill-packs-load'
import '../turn-phase-flow'
import { wanshaSpAllowsSlash } from './jiaxu-sp-skills'
// 侧效应导入：SP蒋干的「对辩」把拦截钩子挂到 dealDamage 上
// 侧效应导入：卞玥的「庇族」主动技与「无胁」回合结束询问
// 侧效应导入：SP刘备「乘变」的响应处理与延时拼点扣置监听
import './delayed-pindian-start'
import { syncJinfanLing } from './xingganning-skills'
import { applyHuoshou } from './weizi-skills'
import { tianduTrickCandidates } from './guojia-mou-skills'
import './target-registry'
import { triggerChenqunSpFaen } from './sunquan-zhi-skills'
import './responses'
// 选项类技能的第二阶段处理器在 ./options；依赖由这个模块注入，保持 index → options 单向
import './options'
import './responses/card-advantage'
import './responses/control'
import { askPickCard, settleSankuang } from './responses/shared'
import { shefuNegateOnUseWithResume, type ShefuResume } from './shefu'
import './responses/slash'
import './responses/support'
import { respondSkillFankuiPick, applyQiaobianSkip, respondSkillGuanxingArrange, respondFireAttackShow, respondSkillTuxiChoose, respondJudgeIntervene, respondSkillMijiGive, respondSkillLuanwuResponse, respondSkillShuomengCard, resolveLuanwuSlashUse } from './respond-simple'
import { handleConfirmDecline, respondTrickTargetCardPick, respondPeachSaveAsk } from './respond-confirm'
// 爬塔模式专属锦囊的响应处理器：注册表是模块级副作用，import 即生效
import { handleNegateRespondImpl, tryAoeVirtualDodge, confirmCaseZhangliaoTuxi, confirmCaseDaqiaoLiuli, applyZhenshanResponse } from './respond-batch'
import { advanceTurnGuarded, applyKaigongSwap, cannotUseHandCards, continueXingxue, maybeShize, negateWindowTimeoutImpl, pushFenchengStep, resumeLuanwuIfIdle, syncCardState, triggerChongzhen, triggerFenji, triggerJianying, triggerLiangyin } from './skill-core'
import { countTuishiFailures, dispatchCardUse, gainRandomCardFrom, handleBasicCard, handleEquipCard, handleSlashUse, handleTrickCard, isCardUsableAsAttack, markBasicUsed, maybeDoubleSwords, maybeZhongyong, noteSlashTargetResolved, pushToGeneralPile, resumeSheyanUse, slashConvertSkill, slashDamageOpts, triggerUseCardResolvedHooks, useVirtualSlash } from './card-play'
import { runResponseCardUseHooks } from './response-card-use-hooks'
import { respondSkillChooseTarget, respondSkillPickCard } from './respond-target-pick'
import { noteRejectedAction, maybeLiyanDuliangFailure, handleRespondImpl } from './respond'
import { maybeYingshiFlip } from './simayi-shan-skills'

/** 赈赡（界全琮）：当前响应需要哪张基本牌 */
export function zhenshanRequiredBasic(pending: PendingResponse): BasicCardName | undefined {
    switch (pending.type) {
        case ResponseType.DODGE:
        case ResponseType.AOE_DODGE:
            return BasicCardName.DODGE
        case ResponseType.ATTACK_DUEL:
        case ResponseType.AOE_ATTACK:
            return BasicCardName.ATTACK
        case ResponseType.PEACH_SAVE_ASK:
            return BasicCardName.PEACH
        default:
            return undefined
    }
}

/**
 * 赈赡（界全琮）：与手牌数少于自己的一名角色交换手牌，视为使用或打出了所需基本牌。
 * 成功后会把一张虚拟基本牌写回 data.cardId，由原有响应分支继续结算。
 */
/**
 * 万箭齐发（AOE_DODGE）里「视为使用一张【闪】」的技能统一入口。
 *
 * 与【杀】的 DODGE 响应是同一组技能：卫境 / 活墨 / 傲才 / 饰非 / 赈赡。
 * 之前 AOE 分支只实现了八卦阵与娴婉，AI 发活墨这类报文时会带着牌落到出闪分支，
 * 被 isCardUsableAsDodge 判成「此牌不能当【闪】使用」，再靠放弃兜底才能继续，
 * 白白丢掉一次防御（自对弈 120 局 × 5 池出现 98 次）。
 */
/** 镇胆①（闪赵云）：将一张非基本手牌当所需基本牌打出（本轮用过的基本牌除外） */
export function applyZhendanRespond(
    state: GameState,
    general: GeneralInstance,
    cardId: string | undefined,
    need: BasicCardName,
): { error: string } | void {
    if (!hasSkill(general, 'zhaoyun_shan_zhendan')) return { error: '你没有【镇胆】' }
    // 镇胆的「本轮」一律用 roundSerial（与 runZhendanSkill / 失效标记同口径）
    const roundNo = state.roundSerial ?? 0
    const blocked = skillBlockedReason(general, 'zhaoyun_shan_zhendan', { roundNumber: roundNo })
    if (blocked) return { error: blocked }
    const usedNames = general.basicUsedRound === roundNo ? (general.basicUsedThisRound ?? []) : []
    if (usedNames.includes(need)) return { error: '本轮使用过的基本牌不能再用' }
    if (!cardId) return { error: '请选择一张非基本手牌' }
    const card = general.hand.find(c => c.id === cardId)
    if (!card) return { error: '只能使用手牌' }
    if (anranCardBlocked(state, card)) return { error: '【岸然】：这张牌本回合不能使用' }
    // 斩丹转化为基本牌结算，按使用后的基本牌类别校验革制封牌
    if (gezhiBlocksCategory(state, general, CardCategory.BASIC)) return { error: '【革制】：本回合只能使用指定类别的牌' }
    if (card.category === CardCategory.BASIC) return { error: '须使用一张非基本牌' }
    general.hand.splice(general.hand.indexOf(card), 1)
    enterDiscardPile(state, card)
    general.basicUsedRound = roundNo
    general.basicUsedThisRound = [...usedNames, need]
    const label = need === BasicCardName.DODGE ? '闪' : '杀'
    addLog(state, `【${getGeneralName(general)}】【镇胆】将${cardFullName(card)}当【${label}】打出`)
    return
}

/** 杀被闪成功后的武器效果 */
/** 杀被闪成功后的武器效果（DODGE pending 已被移除） */
export function handleDodgeSucceededAfterRemoval(
    state: GameState,
    targetGeneral: GeneralInstance,
    ctx: PendingContext,
): void {
    const attacker = ctx.attackerGeneralIndex === undefined ? undefined : state.generals[ctx.attackerGeneralIndex]

    // 动虚（族陈泰）：此【杀】被抵消后，可发动【动虚】令其依然造成伤害
    // 阳形态需要装备区有牌且场上有其他角色；没有装备时不能发动（攻略口径）
    const attackerDongxuYang = attacker ? attacker.dongxuYang !== false : false
    if (attacker?.alive && hasSkill(attacker, 'chentai_zu_dongxu')
        && (!attackerDongxuYang
            || (equipCardsOf(attacker).length > 0 && state.generals.some(g => g.alive && g !== attacker)))) {
        askSkill(state, attacker, 'chentai_zu_dongxu_damage', '动虚',
            '发动【动虚】（执行当前形态的效果），令此【杀】依然造成伤害',
            {
                chentai_zu_dongxu_pierceTarget: state.generals.indexOf(targetGeneral),
                attackCard: ctx.attackCard,
                chentai_zu_dongxu_yang: attackerDongxuYang,
                chentai_zu_dongxu_fenjian: !!ctx.attackCard && attacker.fenjianCardId === ctx.attackCard.id,
            })
    }

    // 模式层：【杀】被【闪】成功抵消后的追加结算（爬塔战法：以杀止杀）
    applySlashDodgedHooks(state, attacker ?? null, targetGeneral, ctx.attackCard)

    // 忠勇（周仓）：杀结算结束后，可将此【杀】或目标使用的【闪】交给另一名角色
    // 必须先记下【闪】：界周仓的结算完成询问在 noteSlashTargetResolved 内统一触发
    maybeZhongyong(state, ctx.attackerGeneralIndex, state.generals.indexOf(targetGeneral), ctx)

    // 士则（族陈群 / 族陈泰）：于回合内使用牌首次被响应后
    maybeShize(state, attacker)

    // 吴景【流兵】/【合击】：此【杀】对该目标的结算结束
    noteSlashTargetResolved(state, ctx.attackCard)

    // 谋溃（伏完）：依次执行两项时，此【杀】被抵消则目标弃置伏完的一张牌
    if (ctx.fuwan_moukui_penalty && attacker?.alive) {
        const mkHasCard = attacker.hand.length > 0 || Object.values(attacker.equip).some(Boolean)
        if (mkHasCard) {
            addLog(state, `【${getGeneralName(targetGeneral)}】因【谋溃】须弃置【${getGeneralName(attacker)}】的一张牌`)
            state.pendingResponseQueue.push({
                type: ResponseType.TRICK_TARGET_CARD_PICK,
                targetGeneralIndex: state.generals.indexOf(targetGeneral),
                context: {
                    trickType: 'dismantle',
                    noJudge: true,
                    label: '谋溃',
                    targetIndex: state.generals.indexOf(attacker),
                },
            })
        }
    }

    // 咆哮②（界张飞）：【杀】被【闪】抵消后，本回合下一次【杀】造成伤害时此伤害+1
    if (attacker?.alive && hasSkill(attacker, 'zhangfei_jie_paoxiao')) {
        attacker.paoxiaoBonus = true
        addLog(state, `【${getGeneralName(attacker)}】【咆哮】：本回合下一次【杀】造成伤害时，此伤害+1`)
    }

    // 贯石斧：弃2张牌使杀仍然命中（同裳：共享伙伴的贯石斧）
    const axeWeapon = attacker ? weaponEffectOf(state, attacker, EquipmentCardName.STONE_AXE) : undefined
    if (axeWeapon && attacker && !skillUseBlocked(state, attacker, 'weapon:stone_axe')) {
        const totalCards = attacker.hand.length +
            Object.values(attacker.equip).filter(e => e != null && e !== attacker.equip.weapon).length
        if (totalCards >= 2) {
            consumeSkillUse(state, attacker, 'weapon:stone_axe')
            noteTongshangSharedEffect(state, attacker, axeWeapon.shared)
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: state.generals.indexOf(attacker),
                context: {
                    skillId: 'equip_stone_axe',
                    skillName: '贯石斧',
                    description: `弃2张牌（手牌），使【杀】仍然对【${getGeneralName(targetGeneral)}】造成伤害`,
                    targetIndex: state.generals.indexOf(targetGeneral),
                    attackCard: ctx.attackCard,
                },
            })
            return
        }
    }

    // 青龙偃月刀：使用【杀】被【闪】抵消时，可再对相同目标使用一张【杀】（同裳：共享伙伴的青龙偃月刀）
    const gdWeapon = attacker ? weaponEffectOf(state, attacker, EquipmentCardName.GREEN_DRAGON) : undefined
    if (gdWeapon && attacker) {
        if (consumeSkillUse(state, attacker, 'weapon:green_dragon')) {
            noteTongshangSharedEffect(state, attacker, gdWeapon.shared)
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: state.generals.indexOf(attacker),
                context: {
                    skillId: 'equip_green_dragon',
                    skillName: '青龙偃月刀',
                    description: `杀被闪抵消，是否对【${getGeneralName(targetGeneral)}】再出一张杀？（请先选择杀牌）`,
                    targetIndex: state.generals.indexOf(targetGeneral),
                },
            })
        }
    }
}

/** 忠勇：受牌者用一张【杀】指定攻击范围内的角色（界周仓为无距离限制且伤害+1） */
export function pushZhongyongSlash(
    state: GameState,
    recipientIdx: number,
    fromIdx: number,
    givenCard: Card,
    opts: { noRange?: boolean; damagePlus?: boolean } = {},
): void {
    const recipient = state.generals[recipientIdx]
    if (!recipient?.alive) return
    // 候选范围必须按受牌者算：SKILL_ZHONGYONG_SLASH 校验时用的也是 targetGeneral（受牌者）。
    // 按交牌者（fromIdx）算会产出校验必然拒绝的候选，AI 选中后整次响应被判非法。
    const candidateIndices = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== recipientIdx
            && (opts.noRange === true || getAttackRange(recipient, g, state.generals).inRange))
        .map(({ i }) => i)
    if (candidateIndices.length === 0) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ZHONGYONG_SLASH,
        targetGeneralIndex: recipientIdx,
        context: {
            candidateIndices,
            ...(opts.noRange ? { zhoucang_zhongyong_noRange: true } : {}),
            ...(opts.damagePlus ? { zhoucang_zhongyong_damagePlus: true } : {}),
        },
    })
}

/**
 * 计算杀伤害（含忠义/酒/古锭刀/义绝加成）。
 * preview=true 用于武器询问里的伤害预览：不消耗龙魂/咆哮/烈弓等一次性加成，也不写日志，
 * 真正结算时再以 preview=false 重算一次。
 */
export function calcKillDamage(state: GameState, attacker: GeneralInstance | null, target?: GeneralInstance | null, attackCard?: Card, preview = false): number {
    let dmg = 1
    const bonusLog = (text: string) => {
        if (!preview) addLog(state, text)
    }
    if (attacker) {
        // 忠义（关羽）：武将有“忠义”牌的角色使用【杀】伤害+1（用掉后由 noteSlashTargetResolved 弃置）
        if ((attacker.zhongyiCards?.length ?? 0) > 0) {
            dmg += 1
            bonusLog(`【忠义】加成！杀伤害+1`)
        }
        // 同一张【杀】的多个目标各自加成，但换成下一张【杀】时酒已耗尽
        if (attacker.wineDrunk
            || (attacker.wineBonusAttackNo !== undefined && attacker.wineBonusAttackNo === state.slashUsedThisTurn)) {
            dmg += 1
            bonusLog(`【酒】加成！杀伤害+1`)
        }
        // 忠勇（界周仓）：受牌者以此法使用的【杀】伤害+1
        if (attackCard?.zhongyongBonusDamage) {
            dmg += 1
            bonusLog('【忠勇】加成！杀伤害+1')
        }
        // 龙魂（神赵云）：两张红色牌转化的【杀】伤害+1；加成绑定该牌 id，
        // 多目标【杀】每个目标都享受，被闪避/无懈后也不会泄漏到下一张【杀】。
        const lhApplies = attacker.longhunBonus
            && (!attacker.longhunSlashCardId || attackCard?.id === attacker.longhunSlashCardId)
        if (lhApplies) {
            dmg += 1
            if (!preview && !attacker.longhunSlashCardId) attacker.longhunBonus = false
            bonusLog('【龙魂】加成！杀伤害+1')
        }
        const gdBlade = target && target.hand.length === 0
            ? weaponEffectOf(state, attacker, EquipmentCardName.GUDING_BLADE) : undefined
        if (gdBlade
            && (preview ? !skillUseBlocked(state, attacker, 'weapon:guding') : consumeSkillUse(state, attacker, 'weapon:guding'))) {
            dmg += 1
            bonusLog(`【古锭刀】加成！目标无手牌，杀伤害+1`)
            if (!preview) noteTongshangSharedEffect(state, attacker, gdBlade.shared)
        }
        if (attacker.luoyiActive) {
            dmg += 1
            bonusLog(`【裸衣】加成！杀伤害+1`)
        }
        // 剑道④（王越）：本局游戏偶数次造成伤害后，【杀】造成的伤害永久+1
        if (hasSkill(attacker, 'wangyue_jiandao') && (attacker.wangyueSlashDamageBonus ?? 0) > 0) {
            const bonus = attacker.wangyueSlashDamageBonus!
            dmg += bonus
            bonusLog(`【剑道】加成！杀伤害+${bonus}`)
        }
        // 义绝（界关羽）：对义绝目标使用♥【杀】伤害+1
        if (target && attackCard && attackCard.suit === CardSuit.HEART
            && attacker.yijueHeartBonusTurn !== undefined
            && attacker.yijueHeartBonusTurn === state.turnSerial
            && attacker.yijueHeartTarget !== undefined
            && state.generals.indexOf(target) === attacker.yijueHeartTarget) {
            dmg += 1
            bonusLog(`【义绝】加成！♥【杀】伤害+1`)
        }
        // 咆哮②（界张飞）：【杀】被【闪】抵消后，本回合下一次【杀】造成伤害时此伤害+1（结算一次）
        if (attacker.paoxiaoBonus) {
            dmg += 1
            if (!preview) attacker.paoxiaoBonus = false
            bonusLog(`【咆哮】加成！杀伤害+1`)
        }
        // 烈弓②（界黄忠）：此【杀】对指定目标造成的伤害+1（按目标记录，多目标逐个消耗）
        if (target) {
            const lgTargetIndex = state.generals.indexOf(target)
            if ((attacker.liegongBonusTargets ?? []).includes(lgTargetIndex)) {
                dmg += 1
                if (!preview) attacker.liegongBonusTargets = (attacker.liegongBonusTargets ?? []).filter((i) => i !== lgTargetIndex)
                bonusLog(`【烈弓】加成！杀伤害+1`)
            }
        }
        // 振锋（SP太史慈）：指定目标时其手牌数≤你，此【杀】对其伤害+1
        if (target && attackCard?.taishiciSpZhenfengBonusTargets?.includes(state.generals.indexOf(target))) {
            dmg += 1
            bonusLog(`【振锋】加成！对【${getGeneralName(target)}】的杀伤害+1`)
        }
        // 饮战（SP太史慈）：此阶段下一张杀伤害-1、下下张杀伤害+1
        if (attackCard?.taishiciSpYinzhanDelta) {
            dmg += attackCard.taishiciSpYinzhanDelta
            bonusLog(`【饮战】修正！杀伤害${attackCard.taishiciSpYinzhanDelta > 0 ? '+1' : '-1'}`)
        }
        // 精弓（黄祖）：此【杀】造成的伤害改为 X（计算与目标的距离，至多 3）
        if (attackCard?.huangzuJinggongDamage !== undefined) {
            dmg = attackCard.huangzuJinggongDamage
            bonusLog(`【精弓】此【杀】伤害改为${dmg}`)
        }
    }
    return Math.max(0, dmg)
}

// ─────────────────────────────────────────────────────────────
// 工具函数
// ─────────────────────────────────────────────────────────────

/** 潜袭（马岱）：该角色本回合不能使用/打出指定颜色的手牌（无色虚拟牌不受限） */
export function blockedByQianxi(general: GeneralInstance, card: Card): boolean {
    if (card.suit === CardSuit.NONE) return false
    const isRed = card.suit === CardSuit.HEART || card.suit === CardSuit.DIAMOND
    if (general.qianxiColor && (general.qianxiColor === 'red') === isRed) return true
    const sidi = (general as { caozhenSpSidiBanColor?: 'red' | 'black' }).caozhenSpSidiBanColor
    return sidi ? (sidi === 'red') === isRed : false
}

/** 询问选择一个目标 */
/**
 * 强识（界张松）：观看一名其他角色的手牌并展示其中一张，记录本阶段可摸牌的类别。
 * 调用方负责把发起询问的那条响应出队。
 */
export function resolveQiangshiView(state: GameState, general: GeneralInstance, victimIdx: number): void {
    const victim = state.generals[victimIdx]
    if (!victim?.alive || victim.hand.length === 0) return
    // 界张松：先观看手牌，再由张松选择展示其中一张
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId: 'zhangsong_qiangshi',
            skillName: '强识',
            description: `观看【${getGeneralName(victim)}】的手牌，选择其中一张展示`,
            zhangsong_qiangshi_victimIndex: victimIdx,
            candidateCardIds: victim.hand.map(c => c.id),
            watchHandCards: victim.hand.map(c => ({ ...c })),
            watchHandOwnerIndex: victimIdx,
        },
    })
    addLog(state, `【${getGeneralName(general)}】发动【强识】，观看【${getGeneralName(victim)}】的手牌`)
}

/** 询问把若干手牌交给某人 */
export function askGiveCards(
    state: GameState,
    general: GeneralInstance,
    toIndex: number,
    skillId: string,
    skillName: string,
    description: string,
    count: number,
): void {
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_GIVE_CARDS,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: { skillId, skillName, description, toIndex, count },
    })
}

/** 翻面：切换正/背面并触发设变、解围、法恩 */
export function flipGeneral(state: GameState, general: GeneralInstance, reason: string): void {
    if (!general.alive) return
    general.flipped = !general.flipped
    const nm = getGeneralName(general)
    addLog(state, `【${nm}】${general.flipped ? '翻面（背面朝上）' : '翻回正面'}${reason ? `（${reason}）` : ''}`)
    const flipSeat = state.generals.indexOf(general)
    if (flipSeat >= 0) {
        addFx(state, { kind: 'status', actor: flipSeat, statusChange: general.flipped ? 'flip' : 'unflip' })
    }
    // 酒诗③（界曹植·成章后）：翻面后（任意方向）随机获得一张锦囊牌
    maybeJiushiDrawOnFlip(state, general)
    // 法恩（SP陈群）：任意角色翻面或横置后（正反方向都算），可令其摸一张
    triggerChenqunSpFaen(state, general)
    // 鹰视（闪司马懿）：翻面时观看牌堆底三张并蓄谋
    maybeYingshiFlip(state, general)
    // 法恩（陈群）：任意角色翻面或横置后（正反方向都算），可令其摸一张
    for (const g of state.generals) {
        if (!g.alive) continue
        if (hasSkill(g, 'chenqun_faen')) {
            askSkill(state, g, 'chenqun_faen', '法恩', `令【${nm}】摸一张牌`, { chenqun_faen_targetIndex: indexOfGeneral(state, general) })
        }
    }
    if (general.flipped) {
        if (hasSkill(general, 'xiahouyuan_shebian')) {
            askSkill(state, general, 'xiahouyuan_shebian', '设变', '移动场上一张装备牌')
        }
        return
    }
    // 解围②（谋曹仁）：从背面翻至正面
    if (hasSkill(general, 'caoren_mou_jiewei')) {
        askSkill(state, general, 'caoren_mou_jiewei_front', '解围',
            `摸${general.armorPoints ?? 0}张牌（等同护甲值），可以弃置一张牌，然后移动场上的一张牌`)
    }
    // 蓄逆②（SP司马懿）：翻至正面时可获得蓄谋牌并令一名角色执行额外判定阶段
    maybeXuyingFlipUp(state, general)
}

/** 结营（神刘备）：场上是否有拥有【结营】的存活角色 */
export function jieyingOwnerAlive(state: GameState): boolean {
    return state.generals.some(g => g.alive && hasSkill(g, 'liubei_shen_jieying'))
}

/** 将一名角色的手牌摸至指定张数（不超过上限 cap） */
export function drawToHandSize(state: GameState, general: GeneralInstance, targetSize: number, cap = 99): number {
    const goal = Math.min(targetSize, cap)
    const need = Math.max(0, goal - general.hand.length)
    if (need === 0) return 0
    const drawn = drawForGeneral(state, general, need)
    general.hand.push(...drawn)
    return drawn.length
}

/** 倾袭（界曹休）：按次序询问下一个目标；全部结算完后弃置武器牌 */
export function pushJieQingxiChoice(
    state: GameState,
    attackerIdx: number,
    cardId: string,
    targetIndices: number[],
    pos: number,
    dropWeapon: boolean,
): void {
    let idx = pos
    while (idx < targetIndices.length && !state.generals[targetIndices[idx]]?.alive) idx++
    const attacker = state.generals[attackerIdx]
    if (idx >= targetIndices.length) {
        const weapon = attacker?.equip[EquipSlot.WEAPON]
        if (dropWeapon && attacker && weapon) {
            clearEquipSlot(state, attacker, EquipSlot.WEAPON)
            enterDiscardPile(state, weapon)
            triggerXiaoji(state, attacker)
            triggerNishou(state, attacker, weapon)
            addLog(state, `【${getGeneralName(attacker)}】【倾袭】弃置武器${cardFullName(weapon)}`)
        }
        return
    }
    const targetIdx = targetIndices[idx]
    const target = state.generals[targetIdx]
    if (!attacker || !target) return
    const range = Math.max(1, attacker.equip[EquipSlot.WEAPON]?.attackRange ?? 1)
    const totalCards = target.hand.length + Object.values(target.equip ?? {}).filter(Boolean).length
    const count = Math.min(range, totalCards)
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: targetIdx,
        context: {
            skillId: 'caoxiu_jie_qingxi',
            skillName: '倾袭',
            description: dropWeapon
                ? `倾袭：弃置${count}张牌，然后此【杀】对你伤害+1`
                : `倾袭：弃置${count}张牌，或令此【杀】对你伤害+1`,
            options: dropWeapon
                ? [{ action: 'both', label: `弃置${count}张牌并令伤害+1` }]
                : [
                    { action: 'discard', label: `弃置${count}张牌` },
                    { action: 'damage', label: '令此【杀】伤害+1' },
                ],
            caoxiu_jie_qingxi_jieAttackerIndex: attackerIdx,
            caoxiu_jie_qingxi_jieTargetIndex: targetIdx,
            caoxiu_jie_qingxi_count: count,
            caoxiu_jie_qingxi_cardId: cardId,
            caoxiu_jie_qingxi_targetIndices: targetIndices,
            caoxiu_jie_qingxi_pos: idx,
            caoxiu_jie_qingxi_dropWeapon: dropWeapon,
        },
    })
}

/** 求援结算（或放弃）后，按新的目标列表继续本次用牌 */
export function resumeXuanqiuUse(
    state: GameState,
    ctx: PendingContext,
    extraTargetIndex?: number,
): void {
    const user = state.generals[ctx.fuhuanghou_xuanqiu_userIndex as number]
    if (!user?.alive) return
    const cardIdx = user.hand.findIndex(c => c.id === ctx.fuhuanghou_xuanqiu_cardId)
    if (cardIdx === -1) return
    const card = user.hand[cardIdx]
    const baseIndices = [...((ctx.fuhuanghou_xuanqiu_targetIndices as number[]) ?? [])]
    const targetIndices = [...baseIndices]
    let added = false
    if (extraTargetIndex !== undefined && !targetIndices.includes(extraTargetIndex)) {
        targetIndices.push(extraTargetIndex)
        added = true
    }
    const targets = resolveTargets(state, { targetIndices })
    const extraSlashTarget = added && (card.name === BasicCardName.ATTACK || isCardUsableAsAttack(user, card))
    // 【杀】默认只能指定一名目标，求援追加的目标靠天义同款的目标额度过校验
    if (extraSlashTarget) {
        user.extraSlashTargets = (user.extraSlashTargets ?? 0) + 1
        user.xuanqiuForcedTarget = extraTargetIndex
        const outcome = dispatchCardUse(state, user, card, cardIdx, targets)
        delete user.xuanqiuForcedTarget
        user.extraSlashTargets = (user.extraSlashTargets ?? 0) - 1
        if (outcome && 'error' in outcome) {
            addLog(state, `【求援】${outcome.error}`)
            // 追加目标仍被拒（空城 / 智迟 / 謇谔之类）时退回原目标结算：
            // 否则这张牌留在手里，AI 会一次次重试同一次用牌，整局卡死（seed 6087）
            const base = resolveTargets(state, { targetIndices: baseIndices })
            const retry = dispatchCardUse(state, user, card, cardIdx, base)
            if (retry && 'error' in retry) addLog(state, `【求援】${retry.error}`)
        }
        return
    }
    // 决斗/火攻在引擎里是单目标锦囊：额外目标放到本次结算后单独结算一次，
    // 与舍宴的追加目标同路；直接塞进同一次结算会被目标数校验拒绝，牌留在手里反复重试。
    if (added && extraTargetIndex !== undefined
        && (card.name === TrickCardName.DUEL || card.name === TrickCardName.FIRE_ATTACK)) {
        const baseTargets = resolveTargets(state, { targetIndices: baseIndices })
        const outcome = dispatchCardUse(state, user, card, cardIdx, baseTargets)
        if (outcome && 'error' in outcome) {
            addLog(state, `【求援】${outcome.error}`)
            return
        }
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: extraTargetIndex,
            context: {
                autoExecute: true,
                skillId: 'fuhuanghou_xuanqiu_extra',
                fuhuanghou_xuanqiu_casterIndex: state.generals.indexOf(user),
                fuhuanghou_xuanqiu_extraTarget: extraTargetIndex,
                fuhuanghou_xuanqiu_cardId: card.id,
            },
        })
        return
    }
    const outcome = dispatchCardUse(state, user, card, cardIdx, targets)
    if (outcome && 'error' in outcome) addLog(state, `【求援】${outcome.error}`)
}

/** 权计 / 陷嗣：武将牌上的“权”“逆”数量 */
export function pileCount(general: GeneralInstance): number {
    return general.generalPile?.length ?? 0
}

/** 视为使用一张【决斗】（翦灭等） */
export function useVirtualDuel(
    state: GameState,
    source: GeneralInstance,
    targetIndex: number,
    label: string,
    zhuifeng = false,
    longlin = false,
): { error: string } | void {
    const target = state.generals[targetIndex]
    if (!target?.alive || target === source) return { error: '目标无效' }
    const duelCard: Card = {
        id: `virtual_duel_${state.log.length}_${targetIndex}`,
        // 凭空视为使用：无色【决斗】，帷幕拦不住
        suit: CardSuit.NONE,
        value: 1,
        category: CardCategory.TRICK,
        name: TrickCardName.DUEL,
        trickType: TrickType.INSTANT,
        virtual: true,
    }
    addLog(state, `【${getGeneralName(source)}】${label ? `【${label}】` : ''}视为对【${getGeneralName(target)}】使用一张【决斗】`)
    if (zhuifeng) source.zhuifengDuelCardId = duelCard.id
    if (longlin) source.longlinDuelCardId = duelCard.id
    const result = handleTrickCard(state, source, duelCard, -1, [target])
    if (!(result && typeof result === 'object' && 'error' in result)) {
        runCardUsedHooks(state, source, duelCard, [target])
    }
    return result
}

/** 巧变：阶段名称 */
export function qiaobianPhaseLabel(phase: string): string {
    return phase === 'judge' ? '判定'
        : phase === 'draw' ? '摸牌'
            : phase === 'action' ? '出牌'
                : phase === 'discard' ? '弃牌' : ''
}

/** 巧变：按被跳过的阶段给后续收益并推进回合 */
/** 自动挑选一名装备牌最多的角色（优先敌方） */
function equipRichest(state: GameState, exclude?: GeneralInstance, preferEnemyOf?: GeneralInstance): GeneralInstance | undefined {
    const pool = state.generals.filter(g => g.alive && g !== exclude && Object.values(g.equip).some(Boolean))
    if (pool.length === 0) return undefined
    const enemy = preferEnemyOf ? pool.filter(g => g.faction !== preferEnemyOf.faction) : []
    const list = enemy.length > 0 ? enemy : pool
    return list.sort((a, b) => Object.values(b.equip).filter(Boolean).length - Object.values(a.equip).filter(Boolean).length)[0]
}

/** 自动移动一张装备牌到目标角色 */
export function autoMoveEquip(state: GameState, dest: GeneralInstance, preferEnemyOf?: GeneralInstance, skillName = '移动装备'): boolean {
    const source = equipRichest(state, dest, preferEnemyOf)
    if (!source) return false
    const slot = Object.values(EquipSlot).find(s => source.equip[s])!
    const card = source.equip[slot]!
    const old = dest.equip[slot]
    if (old) {
        clearEquipSlot(state, dest, slot)
        pushReplacedEquip(state, old)
        triggerXiaoji(state, dest)
        triggerNishou(state, dest, old)
    }
    clearEquipSlot(state, source, slot)
    triggerXiaoji(state, source)
    dest.equip[slot] = card
    addLog(state, `【${skillName}】将【${getGeneralName(source)}】的${cardFullName(card)}移动到【${getGeneralName(dest)}】的装备区`)
    return true
}

/** 记录“打出”的基本牌（执义：本回合使用或打出过的基本牌也能被复用） */
export function markPlayedBasic(general: GeneralInstance, card: Card, conversionOutput?: string, state?: GameState): void {
    if (card.category !== CardCategory.BASIC) return
    markBasicUsed(general, String(card.name))
    clearZhenyuOnHandBasic(general, String(card.name))
    runCardPlayedHooks(general, card, state, conversionOutput)
}

/** 节命（界荀彧）：令其摸X张（X为其体力上限，至多5），然后手牌弃置至X张 */
export function applyJieming(state: GameState, who: GeneralInstance, mode: 1 | 2 = 1, ownerIdx?: number): void {
    if (!who?.alive) return
    if (mode === 2) {
        const drawn = drawForGeneral(state, who, 2)
        who.hand.push(...drawn)
        addLog(state, `【${getGeneralName(who)}】因【节命】摸${drawn.length}张牌`)
        if (who.hand.length >= who.maxHp) return
        const owner = ownerIdx === undefined ? undefined : state.generals[ownerIdx]
        if (!owner?.alive) return
        askSkill(state, owner, 'xunyu_jieming_draw', '节命',
            `【${getGeneralName(who)}】手牌数小于其体力上限，你可以摸一张牌`)
        return
    }
    const x = Math.min(who.maxHp, 5)
    const drawn = drawForGeneral(state, who, x)
    who.hand.push(...drawn)
    addLog(state, `【${getGeneralName(who)}】因【节命】摸${drawn.length}张牌（X=${x}）`)
    const excess = who.hand.length - x
    if (excess <= 0) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: state.generals.indexOf(who),
        context: {
            skillId: 'xunyu_jieming', skillName: '节命', mode: 'discard',
            count: excess,
            description: `将手牌弃置至${x}张`,
        },
    })
}

/** 从牌堆随机获得一张红色牌（吴景【合击】） */
export function gainRandomRedCardFromDeck(state: GameState, general: GeneralInstance): Card | undefined {
    const reds = state.deck.filter(c => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND)
    if (reds.length === 0) return undefined
    const pick = reds[randomInt(reds.length)]
    const idx = state.deck.indexOf(pick)
    if (idx < 0) return undefined
    state.deck.splice(idx, 1)
    general.hand.push(pick)
    return pick
}

// ─────────────────────────────────────────────────────────────
// 对外入口：统一在动作结束后补一次“失去牌”检测
// ─────────────────────────────────────────────────────────────

export function handleNegateRespond(
    state: GameState,
    playerId: string,
    data: { cardId?: string; cardIds?: string[]; generalIndex: number; skillId?: string; targetIndex?: number },
): { error: string } | void {
    // 一次响应可能直接结束回合：失去牌仍属于动作开始时的回合角色
    const activeBefore = state.activeGeneralIndex
    const result = handleNegateRespondImpl(state, playerId, data)
    if (result && 'error' in result) noteRejectedAction('negate', result.error)
    syncCardState(state, activeBefore)
    return result
}

export function negateWindowTimeout(state: GameState): void {
    const activeBefore = state.activeGeneralIndex
    negateWindowTimeoutImpl(state)
    syncCardState(state, activeBefore)
}

/**
 * 发动技能时已一并选好目标/手牌：结算后紧接着弹出的仍是同一技能的选择询问时，
 * 直接用这些输入作答，省掉第二次询问。仅在询问同属该技能、且玩家就是响应者时生效。
 * 一条链上最多连带走三步（例如「选目标 → 选成本牌」），再往后就交回给玩家。
 */
function consumePreselectedInputs(
    state: GameState,
    playerId: string,
    ownerSkillId: string,
    initialTargets: number[],
    initialCards: string[],
): void {
    let targets = [...new Set(initialTargets)]
    let cards = [...new Set(initialCards)]
    if (targets.length === 0 && cards.length === 0) return
    for (let step = 0; step < 3; step += 1) {
        const next = state.pendingResponseQueue[0]
        if (!next) return
        const responder = state.generals[next.targetGeneralIndex]
        if (!responder || responder.playerId !== playerId) return
        const nextCtx = pendingCtx(next)
        const nextSkillId = nextCtx?.skillId as string | undefined
        // 秘计：确认后先摸牌，再进入 SKILL_MIJI_GIVE（target → cards）。
        // 这个询问不按 skillId 走通用同族判定：target 阶段没有 skillId，cards 阶段才补 wangyi_miji。
        if (ownerSkillId === 'wangyi_miji' && next.type === ResponseType.SKILL_MIJI_GIVE) {
            if (nextCtx?.phase === 'target') {
                if (targets.length === 0) return
                const candidates = (nextCtx.candidateIndices as number[] | undefined) ?? []
                const picks = targets.filter(i => candidates.includes(i))
                if (picks.length === 0) return
                targets = []
                const r = handleRespondImpl(state, playerId, {
                    action: 'confirm', targetIndex: picks[0], targetIndices: [picks[0]],
                })
                if (r && 'error' in r) return
                continue
            }
            if (nextCtx?.phase === 'cards') {
                if (cards.length === 0) return
                const count = Math.max(0, Number(nextCtx.count) || 0)
                const picks = cards.filter(id => responder.hand.some(c => c.id === id))
                const isJie = responder.generalId === 'wangyi_jie'
                // 基础王异须交足等量；界王异可交至多等量。张数不合就保留原询问，不替玩家作答
                if (picks.length === 0 || picks.length > count || (!isJie && picks.length !== count)) return
                cards = []
                const r = handleRespondImpl(state, playerId, { action: 'confirm', cardIds: picks })
                if (r && 'error' in r) return
                continue
            }
            return
        }
        if (!nextSkillId) return
        // 同族判定：`<技能>` / `<技能>_pick` / `<技能>_target`，变体技能再按基 id 归一一次
        const sameFamily = nextSkillId === ownerSkillId
            || nextSkillId.startsWith(ownerSkillId + '_')
            || skillBaseId(nextSkillId) === skillBaseId(ownerSkillId)
        if (!sameFamily) {
            // 烈刃：确认后进入的是通用拼点选牌（pindian_pick），不是 zhurong_lierend 族；
            // 把确认前点好的牌直接交给拼点发起方的选牌询问。
            if (ownerSkillId === 'zhurong_lierend' && next.type === ResponseType.SKILL_PICK_CARD
                && nextSkillId === 'pindian_pick' && state.pindian?.skillId === 'zhurong_lierend'
                && cards.length > 0) {
                const allowed = (nextCtx.candidateCardIds as string[] | undefined) ?? []
                const picks = cards.filter(id => allowed.length === 0 || allowed.includes(id)).slice(0, 1)
                if (picks.length === 0) return
                cards = []
                const r = handleRespondImpl(state, playerId, { action: 'confirm', cardIds: picks })
                if (r && 'error' in r) return
                continue
            }
            return
        }
        if (next.type === ResponseType.SKILL_CHOOSE_TARGET && targets.length > 0) {
            const candidates = (nextCtx.candidateIndices as number[] | undefined) ?? []
            const picks = targets.filter(i => candidates.includes(i))
            if (picks.length === 0) return
            targets = []
            handleRespondImpl(state, playerId, {
                action: 'confirm',
                ...(picks.length === 1 ? { targetIndex: picks[0] } : {}),
                targetIndices: picks,
            })
            continue
        }
        if (next.type === ResponseType.SKILL_PICK_CARD && cards.length > 0) {
            const allowed = nextCtx.candidateCardIds as string[] | undefined
            const picks = cards.filter(id => !allowed || allowed.includes(id))
            if (picks.length === 0) return
            // 张数不对就不要替玩家作答：留给原询问，避免把「选 2 张」答成 1 张
            const cap = (nextCtx.count as number | undefined) ?? picks.length
            if (cap > 0 && picks.length > Math.max(1, cap)) return
            cards = []
            handleRespondImpl(state, playerId, { action: 'confirm', cardIds: picks })
            continue
        }
        return
    }
}

/** 确认键结算后消费预先选好的输入（「确认后还要再点一次」的旧接口） */
function applyActivationInputs(
    state: GameState,
    playerId: string,
    data: IntentRespond,
    confirmSkillId: string,
): void {
    consumePreselectedInputs(
        state, playerId, confirmSkillId,
        (data.targetIndices as number[] | undefined) ?? [],
        (data.cardIds as string[] | undefined) ?? [],
    )
}

/**
 * 主动技「首问即选目标」的同样处理：玩家在技能栏先点好目标、再点发动，
 * 结算弹出的选目标/选牌询问直接用这些输入作答，不再要求第二次点击。
 * 只认同一支技能自己的询问；目标不在候选内、张数对不上时保留原询问，回落成两段式。
 * 一条链上最多连带走三步（如「选目标 → 选成本牌」），再多就交回给玩家。
 */
export function applySkillUseInputs(
    state: GameState,
    playerId: string,
    data: IntentRespond,
    skillId: string,
): void {
    consumePreselectedInputs(
        state, playerId, skillId,
        (data.targetIndices as number[] | undefined) ?? [],
        (data.cardIds as string[] | undefined) ?? [],
    )
}

/**
 * 复难（薛综）：其他角色使用/打出牌响应薛综使用的牌后，用户可以双方交换这两张牌，
 * 且响应者本回合不能使用/打出获得的原牌。是否发动由薛综本人决定。
 */
function maybeTriggerFunan(
    state: GameState,
    responderIndex: number | undefined,
    responseCardId: string | undefined,
): void {
    if (responderIndex === undefined || !responseCardId) return
    const responder = state.generals[responderIndex]
    if (!responder?.alive) return
    const xuezong = state.generals.find((g) => g.alive && g !== responder && hasSkill(g, 'xuezong_funan'))
    if (!xuezong?.funanLastCard || xuezong.funanLastCardTurn !== state.turnSerial) return
    const originalIndex = state.discard.findIndex((c) => c.id === xuezong.funanLastCard!.id)
    const responseIndex = state.discard.findIndex((c) => c.id === responseCardId)
    if (responseIndex < 0) return
    if (!xuezong.funanUpgraded && originalIndex < 0) return
    const original = originalIndex >= 0 ? state.discard[originalIndex] : xuezong.funanLastCard
    const response = state.discard[responseIndex]
    if (xuezong.funanUpgraded) {
        askSkill(state, xuezong, 'xuezong_funan', '复难',
            `你获得其响应的${cardFullName(response)}，并可令【${getGeneralName(responder)}】获得你使用的${cardFullName(original)}（本回合不能使用或打出）`,
            {
                xuezong_funan_responderIndex: responderIndex,
                xuezong_funan_responseCardId: responseCardId,
                xuezong_funan_upgraded: true,
            })
    } else {
        askSkill(state, xuezong, 'xuezong_funan', '复难',
            `令【${getGeneralName(responder)}】获得你使用的${cardFullName(original)}（本回合不能使用或打出），你获得其响应的${cardFullName(response)}`,
            { xuezong_funan_responderIndex: responderIndex, xuezong_funan_responseCardId: responseCardId })
    }
    addLog(state, `【${getGeneralName(xuezong)}】可发动【复难】`)
}

/** 复难·强化版第一步：只获得响应牌，保留“最近使用的牌”记录供第二步决定是否回赠 */
export function gainFunanResponseOnly(
    state: GameState,
    xuezong: GeneralInstance,
    responderIndex: number,
    responseCardId: string,
): boolean {
    const responder = state.generals[responderIndex]
    if (!responder?.alive || !xuezong.funanLastCard) return false
    const responseIndex = state.discard.findIndex((c) => c.id === responseCardId)
    if (responseIndex < 0) return false
    const responseRaw = state.discard[responseIndex]
    const response = state.discard.splice(responseIndex, 1)[0]
    xuezong.hand.push(response)
    addLog(state, `【${getGeneralName(xuezong)}】发动【复难】，获得其响应的${cardFullName(responseRaw)}`)
    return true
}

/** 复难·强化版第二步：确认令响应者获得原牌（本回合不能使用或打出）；放弃则只清空记录 */
export function finishFunanGiveOriginal(
    state: GameState,
    xuezong: GeneralInstance,
    responderIndex: number,
    originalCardId: string,
): void {
    const responder = state.generals[responderIndex]
    const lastCard = xuezong.funanLastCard
    xuezong.funanLastCard = undefined
    xuezong.funanLastCardTurn = undefined
    if (!responder?.alive) return
    const targetId = originalCardId || lastCard?.id || ''
    const originalIndex = state.discard.findIndex((c) => c.id === targetId)
    if (originalIndex < 0) return
    const original = state.discard.splice(originalIndex, 1)[0]
    responder.hand.push(original)
    responder.funanSealedCards = [original.id]
    responder.funanSealedTurn = state.turnSerial
    addLog(state, `【${getGeneralName(xuezong)}】发动【复难】，令【${getGeneralName(responder)}】获得${cardFullName(original)}（本回合不能使用或打出）`)
}

/** 复难确认后的结算：按 id 重新取牌，询问期间牌已被移走则整段作废；升级后可只拿响应牌不回赠 */
export function resolveFunan(
    state: GameState,
    xuezong: GeneralInstance,
    responderIndex: number,
    responseCardId: string,
    giveOriginal = true,
): void {
    const responder = state.generals[responderIndex]
    const lastCard = xuezong.funanLastCard
    xuezong.funanLastCard = undefined
    xuezong.funanLastCardTurn = undefined
    if (!responder?.alive || !lastCard) return
    const responseIndex = state.discard.findIndex((c) => c.id === responseCardId)
    if (responseIndex < 0) return
    const originalIndex = state.discard.findIndex((c) => c.id === lastCard.id)
    const responseRaw = state.discard[responseIndex]
    if (!giveOriginal || originalIndex < 0) {
        const response = state.discard.splice(responseIndex, 1)[0]
        xuezong.hand.push(response)
        addLog(state, `【${getGeneralName(xuezong)}】发动【复难】，获得其响应的${cardFullName(responseRaw)}`)
        return
    }
    const original = state.discard.splice(originalIndex, 1)[0]
    const response = state.discard.splice(responseIndex > originalIndex ? responseIndex - 1 : responseIndex, 1)[0]
    responder.hand.push(original)
    xuezong.hand.push(response)
    responder.funanSealedCards = [original.id]
    responder.funanSealedTurn = state.turnSerial
    addLog(state, `【${getGeneralName(xuezong)}】发动【复难】，令【${getGeneralName(responder)}】获得${cardFullName(original)}（本回合不能使用或打出），自己获得${cardFullName(response)}`)
}

/**
 * 响应阶段真正打出牌的动效：闪 / 决斗·南蛮·借刀杀人·挑衅·乱武里的杀 / 救人的桃。
 *
 * 这类牌不走 use_card，日志也不写成「使用」，界面原先只靠日志反查，
 * 于是出【闪】整片没有演出（闪的逐帧素材等于白放，手牌数一变就什么都没有）。
 * 这里补一条 respond 事件，界面在打出者（救人的桃落在被救者）面板上播该牌自己的帧。
 *
 * 门禁故意收得很紧：牌必须真的进了弃牌堆——义烈/龙魂这类「当某牌使用」的转化牌照样成立，
 * 放弃、交出武器、改弃牌这些没有 cardId 或牌不进弃牌堆，不会误播。
 */
const RESPOND_FX_CARD: Partial<Record<ResponseType, string>> = {
    [ResponseType.DODGE]: 'dodge',
    [ResponseType.AOE_DODGE]: 'dodge',
    [ResponseType.ARROWS_RESPONSE]: 'dodge',
    [ResponseType.ATTACK_DUEL]: 'attack',
    [ResponseType.AOE_ATTACK]: 'attack',
    [ResponseType.BARBARIANS_RESPONSE]: 'attack',
    [ResponseType.BORROW_SWORD_RESPONSE]: 'attack',
    [ResponseType.SKILL_TIAOXIN_RESPONSE]: 'attack',
    [ResponseType.SKILL_LUANWU_RESPONSE]: 'attack',
    [ResponseType.PEACH_SAVE_ASK]: 'peach',
}

function noteRespondCardFx(state: GameState, pending: PendingResponse | undefined, data: IntentRespond): void {
    if (!pending || !data.cardId) return
    const mapped = RESPOND_FX_CARD[pending.type]
    if (!mapped) return
    const played = state.discard.find((c) => c.id === data.cardId)
    if (!played) return
    // 自救喝的【酒】当桃用：播酒自己的帧，别播成桃
    const cardName = mapped === 'peach' && played.name === BasicCardName.WINE ? 'wine' : mapped
    const actor = pending.targetGeneralIndex
    if (actor === undefined || actor < 0) return
    const benefit = pending.type === ResponseType.PEACH_SAVE_ASK
        ? pendingCtx(pending).dyingGeneralIndex as number | undefined
        : undefined
    addFx(state, {
        kind: 'respond',
        actor,
        targets: typeof benefit === 'number' && benefit >= 0 ? [benefit] : [],
        cardName,
    })
}

const RESPONSE_CARD_USE_TYPES = new Set<ResponseType>([
    ResponseType.DODGE,
    ResponseType.PEACH_SAVE,
    ResponseType.PEACH_SAVE_ASK,
    ResponseType.BORROW_SWORD_RESPONSE,
    ResponseType.SKILL_TIAOXIN_RESPONSE,
    ResponseType.SKILL_LUANWU_RESPONSE,
])

/** 百出等「使用牌后」技能：响应牌是否算使用按响应类型区分（决斗拼杀、南蛮万箭响应的杀闪不算） */
function noteResponseCardUsed(
    state: GameState,
    pending: PendingResponse | undefined,
    data: IntentRespond,
): void {
    if (!pending || !data.cardId) return
    if (!RESPONSE_CARD_USE_TYPES.has(pending.type)) return
    const actor = pending.targetGeneralIndex
    const general = actor !== undefined ? state.generals[actor] : undefined
    if (!general?.alive) return
    const played = state.discard.find((c) => c.id === data.cardId)
    if (!played) return
    runResponseCardUseHooks(state, general, played)
}

export function handleRespond(
    state: GameState,
    playerId: string,
    data: IntentRespond
): { error: string } | void {
    // 【济乡】：被询问者要放弃响应时，先给有【济乡】的角色一次代打机会
    if (maybeJixiangHelp(state, playerId, data as any)) return
    const head = state.pendingResponseQueue[0]
    const confirmSkillId = head?.type === ResponseType.SKILL_ACTIVATE_CONFIRM
        ? pendingCtx(head).skillId as string | undefined
        : undefined
    const activeBefore = state.activeGeneralIndex
    const result = handleRespondImpl(state, playerId, data)
    if (!result) {
        syncJinfanLing(state)
        noteRespondCardFx(state, head, data)
        noteResponseCardUsed(state, head, data)
    }
    if (result && 'error' in result) noteRejectedAction('respond', result.error)
    if (!result && confirmSkillId) applyActivationInputs(state, playerId, data, confirmSkillId)
    if (!result) maybeTriggerFunan(state, head?.targetGeneralIndex, data.cardId)
    maybeLiyanDuliangFailure(state)
    syncCardState(state, activeBefore)
    if (!result) resumeLuanwuIfIdle(state)
    if (!result) flushCardEnterDiscardHooks(state)
    return result
}

/**
 * 借刀杀人的“出【杀】”结算。
 * 设伏询问插在上面时牌还留在手里；放弃后由 shefu_resume 的 autoExecute 调用这里续接。
 */
export function resolveBorrowSwordSlashUse(
    state: GameState,
    userIdx: number,
    cardId: string,
    bladeUserIdx: number,
    killTargetIdx: number,
): void {
    const targetGeneral = state.generals[userIdx]
    const cardIdx = targetGeneral?.hand.findIndex(c => c.id === cardId) ?? -1
    if (!targetGeneral?.alive || cardIdx < 0) return
    const card = targetGeneral.hand[cardIdx]
    const user = state.generals[bladeUserIdx]
    const killTarget = state.generals[killTargetIdx]
    targetGeneral.hand.splice(cardIdx, 1)
    enterDiscardPile(state, card)
    addLog(state, `【${getGeneralName(targetGeneral)}】借刀杀人中对【${getGeneralName(killTarget)}】出了${cardFullName(card)}`)
    // 士则（族陈群 / 族陈泰）：使用牌被响应
    maybeShize(state, user)
    // 目标需要出闪
    if (killTarget?.alive) {
        state.pendingResponseQueue.unshift({
            type: ResponseType.DODGE,
            targetGeneralIndex: killTargetIdx,
            context: {
                attackerGeneralIndex: userIdx,
                attackCard: card,
                requiredDodges: 1,
                dodgesReceived: 0,
            },
        })
        // 借刀杀人属于回合外出的杀，同样应触发雌雄双股剑
        maybeDoubleSwords(state, userIdx, killTargetIdx, card)
    }
}

/** 取走判定区内的一张牌（默认第一张） */
function takeJudgeCardOf(state: GameState, owner: GeneralInstance, cardId?: string): Card | undefined {
    const idx = cardId ? owner.judgeZone.findIndex(c => c.id === cardId) : 0
    if (idx < 0 || !owner.judgeZone[idx]) return undefined
    const [card] = owner.judgeZone.splice(idx, 1)
    enterDiscardPile(state, card)
    return card
}

/** 把一张牌当延时锦囊放入目标判定区 */
export function putDelayedTrickAs(
    state: GameState, target: GeneralInstance, card: Card, name: TrickCardName, text: string,
): void {
    const converted = {
        ...card,
        name,
        category: CardCategory.TRICK,
        trickType: TrickType.DELAYED,
        originalName: card.name,
        originalCategory: card.category,
        originalTrickType: card.trickType,
    } as unknown as Card
    target.judgeZone.push(converted)
    addLog(state, text)
}

/** 勇略：弃置判定牌后视为使用【杀】 */
export function resolveYonglueAttack(state: GameState, ownerIdx: number, targetIdx: number): void {
    const owner = state.generals[ownerIdx]
    const target = state.generals[targetIdx]
    if (!owner?.alive || !target?.alive) return
    const removed = takeJudgeCardOf(state, target)
    if (removed) {
        addLog(state, `【${getGeneralName(owner)}】发动【勇略】，弃置【${getGeneralName(target)}】判定区的${cardFullName(removed)}`)
    }
    if (getAttackRange(owner, target, state.generals).inRange) {
        const drawn = drawForGeneral(state, owner, 1)
        owner.hand.push(...drawn)
        addLog(state, `【${getGeneralName(owner)}】【勇略】：【${getGeneralName(target)}】在其攻击范围内，摸${drawn.length}张牌`)
        return
    }
    owner.yonglueWatchIndex = targetIdx
    owner.yonglueTurn = state.turnSerial
    const res = useVirtualSlash(state, owner, targetIdx, { noRange: true, noLimit: true, label: '【勇略】' })
    if (res && 'error' in res) {
        owner.yonglueWatchIndex = undefined
        owner.yonglueTurn = undefined
    }
}

export function settleXuanzhu(state: GameState, general: GeneralInstance): void {
    if (!general.alive) return
    const pile = general.generalPile ?? []
    const placed = pile[pile.length - 1]
    if (!placed) return
    if (placed.category === CardCategory.EQUIPMENT) {
        const removed = pile.splice(0, pile.length)
        enterDiscardPile(state, ...removed)
        const drawn = drawForGeneral(state, general, removed.length)
        general.hand.push(...drawn)
        addLog(state, `【${getGeneralName(general)}】【玄注】移去${removed.length}张“玄注”牌，摸${drawn.length}张牌`)
        return
    }
    const ownIds = [
        ...general.hand.map(c => c.id),
        ...Object.values(general.equip).filter((c): c is Card => !!c).map(c => c.id),
    ]
    if (ownIds.length === 0) return
    askPickCard(state, general, 'lukai_xuanzhu_discard', '玄注',
        '弃置一张牌（本次置于武将牌上的牌不是装备牌）',
        { count: 1, mode: 'discard', candidateCardIds: ownIds })
}

/** 謇谔①：本回合不能抵消牌；正在结算的这张牌本身不受限制 */
/**
 * 玄注（陆凯·响应窗口）：把一张牌置于武将牌上，视为使用响应所需的基本牌。
 * 阴形态的锦囊没有响应时机，因此只有阳能在这里发动。
 */
export function applyXuanzhuResponse(
    state: GameState,
    general: GeneralInstance,
    cardId: string | undefined,
    label: string,
): { error: string } | void {
    if (!hasSkill(general, 'lukai_xuanzhu')) return { error: '你没有【玄注】' }
    if (general.xuanzhuYang === false) return { error: '【玄注】阴形态无法在响应时使用' }
    if (general.xuanzhuTurn !== undefined && general.xuanzhuTurn === state.turnSerial) {
        return { error: '本回合已发动过【玄注】' }
    }
    if (!cardId) return { error: '请选择一张牌置于武将牌上' }
    const xzCard = findCardInHandOrEquip(general, cardId)
    if (xzCard && anranCardBlocked(state, xzCard)) return { error: '【岸然】：这张牌本回合不能使用' }
    // 玄注视为使用基本牌，按使用后的基本牌类别校验革制封牌
    if (gezhiBlocksCategory(state, general, CardCategory.BASIC)) return { error: '【革制】：本回合只能使用指定类别的牌' }
    const detached = detachCardFromHandOrEquip(state, general, cardId)
    if ('error' in detached) return detached
    const pile = general.generalPile ?? (general.generalPile = [])
    pile.push(detached)
    general.xuanzhuTurn = state.turnSerial
    general.skillsUsedThisTurn.push('lukai_xuanzhu')
    // 转换技：本次发动后切到阴形态
    general.xuanzhuYang = false
    addLog(state, `【${getGeneralName(general)}】发动【玄注】，将${cardFullName(detached)}置于武将牌上，视为使用一张【${label}】`)
    settleXuanzhu(state, general)
}

/** 尊嫡/巧变：选完来源后，列出接受方（至少有一张牌能合法移过去） */
export function pushFieldMoveDest(
    state: GameState,
    mover: GeneralInstance,
    srcIdx: number,
    kind: 'zundi' | 'qiaobian',
): boolean {
    const src = state.generals[srcIdx]
    if (!src) return false
    const dest = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== srcIdx && movableFieldCards(src, g).length > 0)
        .map(({ i }) => i)
    if (dest.length === 0) return false
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, mover),
        context: {
            skillId: kind === 'zundi' ? 'cuiyan_zundi_move_dst' : 'zhanghe_qiaobian_move_to',
            skillName: kind === 'zundi' ? '尊嫡' : '巧变',
            description: `选择【${getGeneralName(src)}】场上一张牌的获得者`,
            candidateIndices: dest,
            ...(kind === 'zundi'
                ? { cuiyan_zundi_moveSource: srcIdx }
                : { zhanghe_jie_qiaobian_moveSource: srcIdx }),
        },
    })
    return true
}

/** 尊嫡/巧变：选完接受方后，让发动者明确选择要移动哪一张牌 */
export function pushFieldMoveCardPick(
    state: GameState,
    mover: GeneralInstance,
    srcIdx: number,
    destIdx: number,
    kind: 'zundi' | 'qiaobian',
): void {
    const src = state.generals[srcIdx]
    const dest = state.generals[destIdx]
    if (!src?.alive || !dest?.alive) return
    const cards = movableFieldCards(src, dest)
    if (cards.length === 0) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: indexOfGeneral(state, mover),
        context: {
            skillId: kind === 'zundi' ? 'cuiyan_zundi_move_card' : 'zhanghe_qiaobian_move_card',
            skillName: kind === 'zundi' ? '尊嫡' : '巧变',
            description: `选择要移动到【${getGeneralName(dest)}】的一张牌`,
            count: 1,
            candidateCardIds: cards.map(c => c.id),
            areaOwnerIndex: srcIdx,
            ...(kind === 'zundi'
                ? { cuiyan_zundi_moveSource: srcIdx, cuiyan_zundi_moveDest: destIdx }
                : { zhanghe_jie_qiaobian_moveSource: srcIdx, zhanghe_jie_qiaobian_moveDest: destIdx }),
        },
    })
}

// ─────────────────────────────────────────────────────────────
// 周处：善断 / 义烈
// ─────────────────────────────────────────────────────────────

/** 颜色是否相同（红：♥♦；黑：♠♣） */
export function sameCardColor(a: Card, b: Card): boolean {
    const isRed = (s: CardSuit) => s === CardSuit.HEART || s === CardSuit.DIAMOND
    return isRed(a.suit) === isRed(b.suit)
}

/** 义烈：某牌名本轮是否还可使用 */
export function yilieNameFree(state: GameState, general: GeneralInstance, name: string): boolean {
    // 「每轮限一次」的“轮”= 每名存活角色各行动一次，基准是 roundSerial。
    // 不能取 roundState.roundNumber：那是行动单元大回合编号（turn-manager.ts 里自增），
    // 涨得比「每人各行动一次」快，会让同一轮内的额度被提前重置。
    const round = state.roundSerial ?? 0
    if (general.yilieRound !== round) return true
    return !(general.yilieNames ?? []).includes(name)
}

export function markYilieUsed(state: GameState, general: GeneralInstance, name: string): void {
    const round = state.roundSerial ?? 0
    if (general.yilieRound !== round) {
        general.yilieRound = round
        general.yilieNames = []
    }
    if (!general.yilieNames!.includes(name)) general.yilieNames!.push(name)
}

/**
 * 义烈（周处）：响应时把两张同色手牌当作所需基本牌。
 * 与赈赡相同，注入一张虚拟牌并改写 data，交给原有响应分支继续结算。
 */
export function applyYilieResponse(
    state: GameState,
    general: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    if (!hasSkill(general, 'zhouchu_yilie')) return { error: '你没有此技能' }
    const required = zhenshanRequiredBasic(pending)
    if (!required) return { error: '当前不是需要使用或打出基本牌的时机' }
    const nameKey = required === BasicCardName.DODGE ? 'dodge'
        : required === BasicCardName.ATTACK ? 'sha' : 'peach'
    if (!yilieNameFree(state, general, nameKey)) return { error: '本轮已用【义烈】使用过此牌' }
    if (pendingCtx(pending).unavoidable) return { error: '此【杀】不能被响应' }
    const ids = data.cardIds ?? []
    if (ids.length !== 2) return { error: '请选择两张颜色相同的手牌' }
    const cards = ids.map(id => general.hand.find(c => c.id === id))
    if (cards.some(c => !c) || !sameCardColor(cards[0]!, cards[1]!)) {
        return { error: '须选择颜色相同的两张手牌' }
    }
    if (cards.some(c => blockedByQianxi(general, c!))) {
        return { error: '【潜袭】：不能打出该颜色的手牌' }
    }
    for (const id of ids) {
        const removed = removeCardFromHandOrEquip(state, general, id)
        if ('error' in removed) return removed
    }
    markYilieUsed(state, general, nameKey)
    const virtualId = `yilie_${state.turnSerial}_${indexOfGeneral(state, general)}_${state.log.length}`
    general.hand.push({
        id: virtualId,
        name: required,
        suit: cards[0]!.suit,
        value: cards[0]!.value,
        category: CardCategory.BASIC,
        virtual: true,
    } as Card)
    ;data.cardId = virtualId
    data.action = pending.type === ResponseType.PEACH_SAVE_ASK ? 'peach' : undefined
    addLog(state, `【${getGeneralName(general)}】发动【义烈】，将两张同色手牌当【${
        required === BasicCardName.DODGE ? '闪' : required === BasicCardName.ATTACK ? '杀' : '桃'}】${pending.type === ResponseType.PEACH_SAVE_ASK ? '使用' : '打出'}`)
}

/**
 * 瑰杰（田丰）：弃置两张同色手牌，然后摸一张牌，视为使用或打出一张【闪】。
 * 与【义烈】同一条通道（`applyYilieResponse` 的简化版）：只服务【闪】，且额外摸一张。
 */
export function applyGuijieResponse(
    state: GameState,
    general: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    if (!hasSkill(general, 'tianfeng_guijie')) return { error: '你没有此技能' }
    const required = zhenshanRequiredBasic(pending)
    if (required !== BasicCardName.DODGE) return { error: '【瑰杰】只能视为使用或打出【闪】' }
    if (pendingCtx(pending).unavoidable) return { error: '此【杀】不能被响应' }
    const ids = data.cardIds ?? []
    if (ids.length !== 2) return { error: '请选择两张颜色相同的手牌' }
    const cards = ids.map(id => general.hand.find(c => c.id === id))
    if (cards.some(c => !c) || !sameCardColor(cards[0]!, cards[1]!)) {
        return { error: '须选择颜色相同的两张手牌' }
    }
    if (cards.some(c => blockedByQianxi(general, c!))) {
        return { error: '【潜袭】：不能打出该颜色的手牌' }
    }
    for (const id of ids) {
        const removed = removeCardFromHandOrEquip(state, general, id)
        if ('error' in removed) return removed
    }
    const virtualId = `guijie_${state.turnSerial}_${indexOfGeneral(state, general)}_${state.log.length}`
    general.hand.push({
        id: virtualId,
        name: BasicCardName.DODGE,
        suit: cards[0]!.suit,
        value: cards[0]!.value,
        category: CardCategory.BASIC,
        virtual: true,
    } as Card)
    ;data.cardId = virtualId
    const guijieLog = `【${getGeneralName(general)}】发动【瑰杰】，弃两张同色牌摸{n}张，视为${pending.type === ResponseType.PEACH_SAVE_ASK ? '使用' : '打出'}一张【闪】`
    if (!drawAfterLoss(state, general, 1, { mode: 'general', log: guijieLog })) {
        const drawn = drawForGeneral(state, general, 1)
        general.hand.push(...drawn)
        addLog(state, guijieLog.replace('{n}', String(drawn.length)))
    }
}

/** 重铸一张牌：置入弃牌堆后摸一张 */
export function recastYanghuCard(state: GameState, owner: GeneralInstance, cardId: string): boolean {
    const detached = detachCardFromHandOrEquip(state, owner, cardId)
    if ('error' in detached) return false
    enterDiscardPile(state, detached)
    maybeWeishuDiscard(state, owner)
    if (drawAfterLoss(state, owner, 1, {
        mode: 'general',
        log: `【${getGeneralName(owner)}】【崇信】重铸${cardFullName(detached)}，摸了{n}张牌`,
    })) return true
    const drawn = drawForGeneral(state, owner, 1)
    owner.hand.push(...drawn)
    addLog(state, `【${getGeneralName(owner)}】【崇信】重铸${cardFullName(detached)}，摸了${drawn.length}张牌`)
    return true
}

/** 酒诗③（成章后）：从牌堆随机获得一张普通锦囊牌或延时锦囊牌 */
export function gainRandomTrickCard(state: GameState, owner: GeneralInstance, reason: string): Card | undefined {
    const trickIdx: number[] = []
    for (let i = 0; i < state.deck.length; i++) {
        if (state.deck[i].category === CardCategory.TRICK) trickIdx.push(i)
    }
    if (trickIdx.length === 0) return undefined
    const card = state.deck.splice(trickIdx[randomInt(trickIdx.length)], 1)[0]
    noteDeckDraws(state, [card])
    owner.hand.push(card)
    addLog(state, `【${getGeneralName(owner)}】【${reason}】从牌堆随机获得${cardFullName(card)}`)
    return card
}

/** 酒诗③：翻面后随机获得一张锦囊牌 */
function maybeJiushiDrawOnFlip(state: GameState, owner: GeneralInstance): void {
    if (!owner.alive || !owner.jiushiModified) return
    if (!hasSkill(owner, 'caozhi_jie_jiushi')) return
    gainRandomTrickCard(state, owner, '酒诗')
}

// ─────────────────────────────────────────────────────────────
// 杜预：三陈 / 昭讨 / 破竹
// ─────────────────────────────────────────────────────────────

/** 三陈：阶段变化时重置本阶段的次数、额外上限与禁选目标 */
export function resetSanchenPhase(state: GameState, owner: GeneralInstance): void {
    const key = currentPhaseKey(state)
    if (owner.sanchenPhaseKey === key) return
    owner.sanchenPhaseKey = key
    owner.sanchenUsed = 0
    owner.sanchenBonus = 0
    owner.sanchenForbidden = []
}

export function handAndEquipOf(general: GeneralInstance): Card[] {
    return [...general.hand, ...Object.values(general.equip).filter((c): c is Card => !!c)]
}

/** 绝途第二步：由族杨众选择令谁弃置一张手牌 */
export function askJueTuTarget(state: GameState, general: GeneralInstance): void {
    const ownerIdx = state.generals.indexOf(general)
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && g.hand.length > 0)
        .map(({ i }) => i)
    if (candidates.length === 0) {
        addLog(state, `【${getGeneralName(general)}】【绝途】没有弃置手牌的角色`)
        enterDiscardPhaseOrSkip(state, general)
        return
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: ownerIdx,
        context: {
            skillId: 'yangzhong_zu_juetu_target',
            skillName: '绝途',
            description: '令一名角色弃置一张手牌',
            candidateIndices: candidates,
            yangzhong_zu_juetu_ownerIndex: ownerIdx,
        },
    })
}

/**
 * 苦渡：结束阶段重铸两张牌，令一名角色在其回合结束时摸牌，直到获得X张。
 * picks / target 由发动者在询问里选；未传（AI 未指定）时退回「最不值钱的两张 + 手牌最多者」。
 */
export function triggerKudu(
    state: GameState,
    general: GeneralInstance,
    picks?: Card[],
    target?: GeneralInstance,
): void {
    if (!general.alive || !hasSkill(general, 'yangzhong_zu_kudu') || general.kuduUsed) return
    if (general.hand.length < 2) return
    const chosen = picks && picks.length === 2 && picks.every(c => general.hand.includes(c))
        ? picks
        : [...general.hand].sort((a, b) => cardKeepValue(a) - cardKeepValue(b)).slice(0, 2)
    general.kuduUsed = true
    for (const c of chosen) {
        const idx = general.hand.indexOf(c)
        if (idx >= 0) general.hand.splice(idx, 1)
    }
    enterDiscardPile(state, ...chosen)
    const drawn = drawForGeneral(state, general, 2)
    general.hand.push(...drawn)
    const diff = Math.min(5, Math.abs((chosen[0]?.value ?? 0) - (chosen[1]?.value ?? 0)))
    const kdTarget = target?.alive
        ? target
        : ([...state.generals].filter(g => g.alive).sort((a, b) => b.hand.length - a.hand.length)[0] ?? general)
    general.kuduTargetIndex = state.generals.indexOf(kdTarget)
    general.kuduRemaining = Math.max(1, diff)
    addLog(state, `【${getGeneralName(general)}】【苦渡】重铸${chosen.map(c => cardFullName(c)).join('、')}，令【${getGeneralName(kdTarget)}】在其回合结束时摸牌，共${general.kuduRemaining}次`)
}

// ── 捷谏（族钟毓）──────────────────────────────────────────────

/** 挟术结算：横置自己，弃置 X 张牌（自动挑价值最低的），摸已损失体力值数张牌 */
export function resolveXieshu(state: GameState, owner: GeneralInstance, x: number, draw: number, pickedIds?: string[]): void {
    if (!owner.alive) return
    chainGeneral(state, owner, '挟术')
    // 「弃置伤害牌名字数张牌」不限区域：手牌与装备区合计取低价值的若干张
    // 有玩家选定的牌就按选定弃置；否则退回「手牌与装备区取低价值」的自动挑选
    const pool = pickedIds && pickedIds.length > 0
        ? pickedIds
            .map(id => findCardInHandOrEquip(owner, id))
            .filter((c): c is Card => !!c)
        : [...owner.hand, ...equipCardsOf(owner)]
            .sort((a, b) => cardKeepValue(a) - cardKeepValue(b))
            .slice(0, Math.max(0, x))
    for (const card of pool) {
        const removed = detachCardFromHandOrEquip(state, owner, card.id)
        if ('error' in removed) continue
        enterDiscardPile(state, removed)
    }
    const drawn = drawForGeneral(state, owner, Math.max(0, draw))
    owner.hand.push(...drawn)
    owner.xieshuUsedTurn = state.turnSerial
    addLog(state, `【${getGeneralName(owner)}】【挟术】弃置${pool.length}张牌，摸${drawn.length}张牌`)
}

// ═════════════════════════════════════════════════════════════
// 陈珪 / 谋沮授 / SP许攸
// ═════════════════════════════════════════════════════════════

/** 圣质（神孙权）：发动非锁定技后，本回合下一张牌无距离和次数限制 */
export function maybeShengzhiAfterSkill(
    state: GameState,
    general: GeneralInstance,
    skillId: string | undefined,
): void {
    if (!general.alive || !skillId) return
    if (!hasSkill(general, 'sunquan_shen_shengzhi')) return
    if (general.shengzhiNext) return
    const def = getSkillDefById(skillBaseId(skillId))
    if (!def || def.type === SkillType.LOCKED) return
    general.shengzhiNext = true
    addLog(state, `【${getGeneralName(general)}】【圣质】本回合下一张牌无距离和次数限制`)
}

// ── 金烬 ────────────────────────────────────────────────────

/** 定义已下移到 base.ts（纯常量，候选计算也要用）；此处保留同名导出，调用点不变 */
export { AOE_VIRTUAL_TRICKS, VIRTUAL_TRICK_NAMES } from './base'

/**
 * 视为使用一张普通锦囊：负责 AOE 无目标分支与虚拟牌入弃牌堆。
 * @returns 是否已直接结算（无需再询问目标）
 */
export function executeVirtualTrick(
    state: GameState,
    user: GeneralInstance,
    name: TrickCardName,
    suit: CardSuit,
    value: number,
    targetIndices: number[],
    noSelf: boolean,
    linkedCardIds?: string[],
): void {
    let targets = targetIndices
        .map(i => state.generals[i])
        .filter((g): g is GeneralInstance => !!g?.alive)
    if (AOE_VIRTUAL_TRICKS.includes(name)) {
        targets = []
        user.aoeExclude = noSelf ? [indexOfGeneral(state, user)] : []
    }
    const aoeExcludeBeforeResolve = [...(user.aoeExclude ?? [])]
    const card: Card = {
        id: `virtual_trick_${name}_${state.log.length}_${indexOfGeneral(state, user)}`,
        suit,
        value,
        category: CardCategory.TRICK,
        name,
        trickType: TrickType.INSTANT,
        virtual: true,
        ...(linkedCardIds?.length ? { linkedCardIds } : {}),
    }
    if (virtualCardRegistry.size > 600) virtualCardRegistry.clear()
    virtualCardRegistry.set(card.id, card)
    // 视为使用的牌同样要跑「此牌不能被响应」钩子（例如伏剑转化的无中生有）
    runCardUseUnavoidableHooks(state, user, card, targets)
    const err = handleTrickCard(state, user, card, -1, targets)
    if (err) {
        addLog(state, `【${getGeneralName(user)}】的${cardDisplayName(card)}无法使用：${err.error}`)
        return
    }
    // 视为使用普通锦囊同样属于「使用牌」：补跑使用牌结算结束后的技能钩子（百出 / 蹈节 / 点盏等）
    triggerUseCardResolvedHooks(state, user, card, targets.map(t => indexOfGeneral(state, t)), aoeExcludeBeforeResolve)
}

/** 嚣翻：本回合使用过牌的类别数 X */
export function xiaofanCategoryCount(state: GameState, general: GeneralInstance): number {
    if (general.xiaofanTurn !== state.turnSerial) return 0
    return general.xiaofanCategories?.length ?? 0
}

export type XiaofanResponseKind = 'dodge' | 'slash' | 'peach'

/** 嚣翻：牌堆底 X+1 张里当前响应可用的牌 */
export function xiaofanResponseCandidates(
    state: GameState,
    general: GeneralInstance,
    kind: XiaofanResponseKind,
    dyingGeneral?: GeneralInstance,
): Card[] {
    if (!hasSkill(general, 'pengyang_xiaofan')) return []
    if (general.xiaofanDisabledTurn === state.turnSerial) return []
    if (countTuishiFailures(state, general) >= 3) return []
    if (!ensureDeck(state) || state.deck.length === 0) return []
    const viewCount = Math.min(xiaofanCategoryCount(state, general) + 1, state.deck.length)
    return state.deck.slice(-viewCount).filter((card) => {
        if (blockedByQianxi(general, card)) return false
        if (kind === 'dodge') return isCardUsableAsDodge(general, card)
        if (kind === 'slash') return isCardUsableAsAttack(general, card)
        return card.name === BasicCardName.PEACH
            || (card.name === BasicCardName.WINE && general === dyingGeneral)
    })
}

/** 嚣翻响应：观看牌堆底并询问用哪张牌响应 */
export function startXiaofanResponse(
    state: GameState,
    general: GeneralInstance,
    pending: PendingResponse,
    kind: XiaofanResponseKind,
): { error: string } | void {
    const ctx = pendingCtx(pending)
    if (kind === 'dodge' && ctx.unavoidable) return { error: '此【杀】不能被【闪】响应' }
    if (pending.type === ResponseType.SKILL_TIAOXIN_RESPONSE && ctx.jiangwei_tiaoxin_canSlash === false) {
        return { error: '你不在其攻击范围内，不能对其使用【杀】' }
    }
    const dying = typeof ctx.dyingGeneralIndex === 'number' ? state.generals[ctx.dyingGeneralIndex] : undefined
    const usable = xiaofanResponseCandidates(state, general, kind, dying)
    if (usable.length === 0) return { error: '牌堆底没有可用于响应的牌' }
    const x = xiaofanCategoryCount(state, general)
    const viewCount = Math.min(x + 1, state.deck.length)
    addLog(state, `【${getGeneralName(general)}】发动【嚣翻】，观看牌堆底${viewCount}张牌`)
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'pengyang_xiaofan_respond',
            skillName: '嚣翻',
            description: `观看牌堆底${viewCount}张牌（X=${x}），选择一张用于响应`,
            options: [
                ...usable.map(c => ({ action: c.id, label: `使用${cardFullName(c)}` })),
                { action: 'decline', label: '不发动' },
            ],
            pengyang_xiaofan_cardIds: usable.map(c => c.id),
            pengyang_xiaofan_lostCategoryCount: x,
        },
    })
}

// 玄注（陆凯）：自动执行的收尾结算
registerAutoExecute('lukai_xuanzhu_settle', (state, general) => settleXuanzhu(state, general))

// 设伏之后续接乱武 / 借刀杀人：放弃则按原流程执行，无效则只推进收尾
registerAutoExecute('shefu_resume', (state, _general, _pending, ctx) => {
    const resume = ctx.shefuResume as ShefuResume | undefined
    if (!resume) return
    const negated = !!ctx.shefuNegated
    if (resume.kind === 'luanwu_slash') {
        if (negated) {
            state.pendingLuanwu = {
                jiaxu_luanwu_userIndex: resume.jiaxu_luanwu_userIndex,
                jiaxu_luanwu_remainingIndices: resume.jiaxu_luanwu_remainingIndices,
            }
            return
        }
        resolveLuanwuSlashUse(state, resume.userIndex, resume.cardId,
            resume.jiaxu_luanwu_userIndex, resume.jiaxu_luanwu_remainingIndices, resume.jiaxu_luanwu_nearestIndices)
    } else if (resume.kind === 'borrow_slash') {
        if (negated) return
        resolveBorrowSwordSlashUse(state, resume.userIndex, resume.cardId,
            resume.bladeUserIndex, resume.killTargetIndex)
    }
})


