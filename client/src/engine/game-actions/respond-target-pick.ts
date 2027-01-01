import { enterDiscardPile } from './card-loss-hooks'
/**
 * 技能询问的两条主干：选目标（respondSkillChooseTarget）与选牌（respondSkillPickCard）。
 *
 * 从 respond.ts 整块搬来：两者都是「按询问类型分发 + 逐分支校验」的长函数，
 * 与响应链的其他部分只有函数级调用关系。公共助手从 respond.ts 导入（循环引用两边都是声明，无顶层副作用），
 * respond.ts 保留同名 re-export，对外 API 不变。
 */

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
import { randomInt } from '../rng'
import { consumeSkillUse, skillUseBlocked } from '../skill-limit'
import { noteDeckDraws, noteSkillUsed } from '../combat-stats'
import '../general-metrics'
import { resolveTargets, resolveSkillResponse, registerSkillResponse, getSkillOption } from '../skill-registry'
import { skillBlockedReason } from '../skill-state'
import { pendingCtx, PendingContext } from '../pending-context'
import { applyJiaozhaoVirtualTarget } from './skill-resolve'
import { bulianshiAnxuCandidates } from './bulianshi-skills'
import { fangzhuChoiceOptions } from './fangzhu'
import '../legal-actions'
import { autoPindian, pindianPoolOf, resolvePindian } from './pindian'
import '../transient-marks'
import '../damage-opts'
import '../negate'
import { applySlashDodgedHooks } from '../rule-hooks'
import { continueTurnFromJudge, continueFromPrepPhase, finishTurn, beginActionPhase, advanceAfterTurn, resolveDufeng, swapQingzhongHands, resolveXiaoguo, continueAfterYanyu, continueAfterZhouxuan, finishJudgePhaseAndContinue, enterDiscardPhaseOrSkip, resumeShuomengPhase } from '../turn-manager'
import { GOUDE_DISCARD_HAND, applyFieldMove, changeMaxHp, discardCardsOf, cardCategoryLabel, cardKeepValue, checkTuntian, clearCentralMark, clearEquipSlot, currentPhaseKey, currentRound, detachCardFromHandOrEquip, equipCardsOf, findCardAnywhere, findCardInHandOrEquip, getCentralCards, hasSkill, indexOfGeneral, markGoude, movableFieldCards, noteFenjiActiveLoss, recoverHp, renjieMarksOf, spendRenjie, triggerLianying, triggerXiaoji, tryResetChain, pushReplacedEquip, virtualCardRegistry, clearZhenyuOnHandBasic, limuNoLimit, markZhenyuUsed, pickZhenyuChainTarget, xianzhenIgnoresArmor, zhenyuBlockedReason , hasWushuangSkill } from './base'
import { cardLegalTargets } from '../legal-actions'
import { askChooseTarget, askSkill, chainGeneral, checkMingzhe, dealDamage, drawForGeneral, loseHp, maybeWeishuDiscard, maybeZongxuan, removeCardFromHandOrEquip, resolvePangtongNiepan, triggerNishou } from './damage'
import { drawAfterLoss } from './shangshi-timing'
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
import { shefuNegateOnUseWithResume } from './shefu'
import './responses/slash'
import './responses/support'
import { respondSkillFankuiPick, applyQiaobianSkip, respondSkillGuanxingArrange, respondFireAttackShow, respondSkillTuxiChoose, respondJudgeIntervene, respondSkillMijiGive, respondSkillLuanwuResponse, respondSkillShuomengCard } from './respond-simple'
import { handleConfirmDecline, respondTrickTargetCardPick, respondPeachSaveAsk } from './respond-confirm'
// 爬塔模式专属锦囊的响应处理器：注册表是模块级副作用，import 即生效
import { handleNegateRespondImpl, tryAoeVirtualDodge, confirmCaseZhangliaoTuxi, confirmCaseDaqiaoLiuli, applyZhenshanResponse } from './respond-batch'
import { advanceTurnGuarded, applyKaigongSwap, cannotUseHandCards, continueXingxue, maybeShize, negateWindowTimeoutImpl, pushFenchengStep, resumeLuanwuIfIdle, syncCardState, triggerChongzhen, triggerFenji, triggerJianying, triggerLiangyin } from './skill-core'
import { countTuishiFailures, dispatchCardUse, gainCardByIdFrom, gainRandomCardFrom, handleBasicCard, handleEquipCard, handleSlashUse, handleTrickCard, isCardUsableAsAttack, markBasicUsed, maybeDoubleSwords, maybeZhongyong, noteSlashTargetResolved, pushToGeneralPile, resumeSheyanUse, slashConvertSkill, slashDamageOpts, useVirtualSlash } from './card-play'
import { executeVirtualTrick } from './respond-tail'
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
import {
    finishHongju,
    discardRandomHandCardOf,
    recastAllHand,
    useHuiyunCard,
    resolveZhuimingReveal,
    applyJianzhuanOption,
    zhaduoInheritedSkillIds,
    mituOwnerOf,
    mituAskOpponent,
    resumeMituPindian,
    finishMitu,
    zhongxinOptionLabel,
    applyTianqi,
    calcKillDamage,
    resolveQiangshiView,
    askGiveCards,
    pushJieQingxiChoice,
    resumeXuanqiuUse,
    pileCount,
    useVirtualDuel,
    qiaobianPhaseLabel,
    applyJieming,
    gainRandomRedCardFromDeck,
    putDelayedTrickAs,
    pushFieldMoveDest,
    pushFieldMoveCardPick,
    recastYanghuCard,
    resetSanchenPhase,
    handAndEquipOf,
    resolveXieshu,
} from './respond'

export function respondSkillChooseTarget(
    state: GameState,
    targetGeneral: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    const ctx = pendingCtx(pending)
    const skillId = ctx.skillId as string
    const candidates = (ctx.candidateIndices as number[]) ?? []
    const singleIdx = data.targetIndex as number | undefined
    const multiIdx = data.targetIndices as number[] | undefined

    if (data.action === 'decline') {
        // 扶摇的“视为使用锦囊”与后续重铸绑定：目标选择不能放弃，否则会吞掉整次询问
        if (skillId === 'zhugeguo_zu_fuyao_target' || skillId === 'zhugeguo_zu_fuyao_borrow_target') {
            return { error: '请选择合法目标' }
        }
        state.pendingResponseQueue.shift()
        if (skillId === 'dongyun_sheyan' && ctx.dongyun_sheyan_defer) {
            resumeSheyanUse(state, ctx)
            return
        }
        // 求援（界伏皇后）：放弃发动也要把被延迟的这张牌接着结算完，
        // 否则【杀】会凭空消失（不造成伤害、不进弃牌堆）
        if (skillId === 'fuhuanghou_xuanqiu' && ctx.fuhuanghou_xuanqiu_cardId) {
            addLog(state, `【${getGeneralName(targetGeneral)}】放弃发动【求援】`)
            resumeXuanqiuUse(state, ctx)
            return
        }
        if (skillId === 'lingtong_xuanfeng' && ctx.lingtong_xuanfeng_discardPhase
            && state.pendingResponseQueue.length === 0) {
            finishTurn(state)
        }
        // 好施（鲁肃 / 界鲁肃）：必须交牌，但界面仍可能放弃——不交也要把阶段推进下去
        if (skillId === 'lusu_haoshi' || skillId === 'lusu_jie_haoshi') {
            if (ctx.lusu_jie_haoshi_skipAction) {
                state.turnPhase = TurnPhase.DISCARD
                if (targetGeneral.hand.length <= targetGeneral.hp) finishTurn(state)
            } else {
                beginActionPhase(state, targetGeneral)
            }
        }
        if (skillId === 'guyong_jie_bingyi') {
            // 界秉壹可在任意阶段因弃置触发；弃牌阶段放弃后继续推进回合
            if (ctx.guyong_bingyi_discardPhase) finishTurn(state)
            return
        }
        if (skillId === 'guyong_bingyi' || skillId === 'yufan_zhiyan' || skillId === 'yufan_jie_zhiyan'
            || skillId === 'cenhun_jishe_end' || skillId === 'haozhao_zhengu') {
            advanceTurnGuarded(state)
        }
        if (skillId === 'xiahoushi_yanyu_end') {
            continueAfterYanyu(state)
        }
        // 结束阶段技能（平寇/兴学/罪论/绝策）放弃 → 继续推进回合
        if (ctx.endPhaseSkill) {
            advanceTurnGuarded(state)
        }
        // 密图（SP伏皇后）：放弃选人即整次放弃；指定拼点对象时放弃则直接收尾（无人拼点，不减上限）
        if (skillId === 'fuhuanghou_sp_mitu') {
            addLog(state, `【${getGeneralName(targetGeneral)}】放弃发动【密图】`)
            if (state.turnPhase === TurnPhase.TURN_START) continueFromPrepPhase(state)
        } else if (skillId === 'fuhuanghou_sp_mitu_opp') {
            const owner = mituOwnerOf(state) ?? targetGeneral
            finishMitu(state, owner)
        }
        return
    }

    // 晖云（胡班）：目标角色人工选择使用牌的目标（AI 由 ai-respond-targets 补选）
    if (skillId === 'huban_huiyun_use_target') {
        const hyTargetIdx = multiIdx?.[0] ?? singleIdx
        if (hyTargetIdx === undefined || !candidates.includes(hyTargetIdx)) {
            return { error: '请选择合法目标' }
        }
        state.pendingResponseQueue.shift()
        const hyOwner = state.generals[ctx.huban_huiyun_ownerIndex as number]
        const hyCardId = ctx.huban_huiyun_use_card as string | undefined
        const hyCard = hyCardId ? targetGeneral.hand.find(c => c.id === hyCardId) : undefined
        const hyChosen = state.generals[hyTargetIdx]
        if (hyCard && hyChosen?.alive) {
            const hi = targetGeneral.hand.findIndex(c => c.id === hyCard.id)
            const outcome = dispatchCardUse(state, targetGeneral, hyCard, hi, [hyChosen])
            if (!outcome || !('error' in outcome)) {
                addLog(state, `【${getGeneralName(targetGeneral)}】【晖云】使用了${cardFullName(hyCard)}`)
            }
        }
        finishHuiyunRecast(state, hyOwner, targetGeneral, ctx)
        return
    }

    // 良姻（界周妃）：由周妃挑人，摸牌/弃牌发生在被挑中的角色身上
    if (skillId === 'zhoufei_liangyin_out' || skillId === 'zhoufei_liangyin_in') {
        const lyPick = multiIdx?.[0] ?? singleIdx
        if (lyPick === undefined || !candidates.includes(lyPick)) {
            return { error: '请选择一名其他角色' }
        }
        state.pendingResponseQueue.shift()
        const lyOther = state.generals[lyPick]
        if (!lyOther?.alive) return
        if (skillId === 'zhoufei_liangyin_out') {
            const lyDrawn = drawCards(state, 1)
            lyOther.hand.push(...lyDrawn)
            addLog(state, `【${getGeneralName(targetGeneral)}】【良姻】令【${getGeneralName(lyOther)}】摸${lyDrawn.length}张牌`)
            targetGeneral.skillsUsedThisTurn.push(skillId)
        } else {
            // 令一名角色弃置一张牌：由该角色自己选择弃哪张，不再随机替其弃牌。
            if (lyOther.hand.length === 0) {
                targetGeneral.skillsUsedThisTurn.push(skillId)
                return
            }
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_PICK_CARD,
                targetGeneralIndex: lyPick,
                context: {
                    skillId: 'zhoufei_liangyin_discard',
                    skillName: '良姻',
                    mode: 'discard',
                    count: 1,
                    exactCount: true,
                    description: '弃置一张手牌',
                    candidateCardIds: lyOther.hand.map(c => c.id),
                    zhoufei_liangyin_ownerIndex: indexOfGeneral(state, targetGeneral),
                },
            })
        }
        return
    }

    // 坚白②（族陆郁生）：先选交给谁，再选给哪张牌
    if (skillId === 'luyusheng_zu_jianbai_end') {
        if (singleIdx === undefined || !candidates.includes(singleIdx)) {
            return { error: '请选择一名其他角色' }
        }
        state.pendingResponseQueue.shift()
        const jbRecipient = state.generals[singleIdx]
        if (!jbRecipient?.alive || targetGeneral.hand.length === 0) return
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_PICK_CARD,
            targetGeneralIndex: state.generals.indexOf(targetGeneral),
            context: {
                skillId: 'luyusheng_zu_jianbai_end_card',
                skillName: '坚白',
                description: `选择交给【${getGeneralName(jbRecipient)}】的一张牌`,
                luyusheng_zu_jianbai_recipientIndex: singleIdx,
                candidateCardIds: targetGeneral.hand.map((c) => c.id),
            },
        })
        return
    }

    // 清忠（鲁芝）：本阶段结束时选择手牌数最少的角色交换手牌
    if (skillId === 'luzhi_qingzhong') {
        if (singleIdx === undefined || !candidates.includes(singleIdx)) return { error: '请选择一名合法角色' }
        const qzPartner = state.generals[singleIdx]
        if (!qzPartner?.alive) return { error: '该角色已死亡' }
        state.pendingResponseQueue.shift()
        swapQingzhongHands(state, targetGeneral, qzPartner)
        enterDiscardPhaseOrSkip(state, targetGeneral)
        return
    }

    // 渐营②（界沮授）：视为使用的一张【杀】目标确定，结算后触发渐营①
    if (skillId === 'jushou_jie_jianying_target') {
        if (singleIdx === undefined || !candidates.includes(singleIdx)) {
            return { error: '请选择一名合法目标' }
        }
        state.pendingResponseQueue.shift()
        const jyNature = (ctx.jushou_jie_jianying_target_nature as 'normal' | 'fire' | 'thunder' | undefined) ?? 'normal'
        const jySuit = (ctx.jushou_jie_jianying_target_suit as CardSuit | undefined) ?? CardSuit.SPADE
        const jyValue = (ctx.jushou_jie_jianying_target_value as number | undefined) ?? 1
        const jySlashResult = useVirtualSlash(state, targetGeneral, singleIdx, {
            nature: jyNature,
            label: '（渐营）',
            onCreated: (vc) => { vc.suit = jySuit; vc.value = jyValue },
        })
        if (jySlashResult && 'error' in jySlashResult) {
            state.pendingResponseQueue.unshift(pending)
            return jySlashResult
        }
        triggerJianying(state, targetGeneral, {
            id: `jianying_${state.turnSerial}_${state.log.length}`,
            name: jyNature === 'fire' ? BasicCardName.FIRE_SLASH
                : jyNature === 'thunder' ? BasicCardName.THUNDER_SLASH : BasicCardName.ATTACK,
            suit: jySuit,
            value: jyValue,
            category: CardCategory.BASIC,
            nature: jyNature,
        } as Card)
        return
    }

    // 极略·放逐（神司马懿）：选择一名其他角色，移去1枚“忍”，由**其**在
    // 「摸X张牌并翻面 / 弃X张牌并失去1点体力」里选一项（与界曹丕的【放逐】同文案同结算）
    if (skillId === 'simayi_shen_fangzhu') {
        if (singleIdx === undefined || !candidates.includes(singleIdx)) {
            return { error: '请选择一名其他角色' }
        }
        // 询问入队后，目标可能已阵亡、“忍”可能已被同一时点的其它极略用掉。
        // 这属于「询问失效」而不是「应答非法」，必须把询问正常作废：
        // 原来先 shift 再返回错误，队列已空，AI 的放弃兜底无处可回，只能被强制跳过；
        // 而放逐的询问点位于伤害结算的续接链上，跳过它等于把后续结算一起断掉。
        const fzVictim = state.generals[singleIdx]
        if (!fzVictim?.alive || renjieMarksOf(targetGeneral) <= 0) {
            state.pendingResponseQueue.shift()
            addLog(state, `【${getGeneralName(targetGeneral)}】【极略·放逐】${fzVictim?.alive ? '没有“忍”标记' : '目标已阵亡'}，取消发动`)
            return
        }
        state.pendingResponseQueue.shift()
        spendRenjie(state, targetGeneral)
        const fzX = Math.max(1, (ctx.simayi_shen_fangzhu_drawCount as number) ?? 1)
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: singleIdx,
            context: {
                skillId: 'simayi_shen_fangzhu',
                skillName: '极略·放逐',
                description: `【${getGeneralName(targetGeneral)}】对你发动【极略·放逐】：选择一项`,
                // 牌不够 X 时只给「摸牌并翻面」，见 fangzhu.ts
                options: fangzhuChoiceOptions(fzVictim, fzX),
                simayi_shen_fangzhu_stage: 'choice',
                simayi_shen_fangzhu_lost: fzX,
                simayi_shen_fangzhu_ownerIndex: state.generals.indexOf(targetGeneral),
            },
        })
        addLog(state, `【${getGeneralName(targetGeneral)}】【极略·放逐】选择【${getGeneralName(fzVictim)}】`)
        return
    }

    // 渐专（谋曹爽）：第 1 项指定的弃牌目标
    if (skillId === 'caoshuang_mou_jianzhuan_target') {
        if (singleIdx === undefined || !candidates.includes(singleIdx)) {
            return { error: '请选择一名角色' }
        }
        state.pendingResponseQueue.shift()
        applyJianzhuanOption(state, targetGeneral, 1,
            (ctx.caoshuang_mou_jianzhuan_activateCount as number) ?? 1, singleIdx)
        return
    }

    // 星卜（谯周）：选择一名其他角色，令其下个回合按红牌数执行效果
    if (skillId === 'qiaozhou_xingbu_target') {
        if (singleIdx === undefined) return { error: '请选择一名其他角色' }
        const xbTarget = state.generals[singleIdx]
        if (!xbTarget?.alive || xbTarget === targetGeneral) return { error: '目标无效' }
        state.pendingResponseQueue.shift()
        xbTarget.qiaozhou_xingbu_mode = ctx.qiaozhou_xingbu_mode as 'three' | 'two' | 'low'
        addLog(state, `【${getGeneralName(targetGeneral)}】【星卜】令【${getGeneralName(xbTarget)}】下个回合执行对应的星卜效果`)
        advanceTurnGuarded(state)
        return
    }

    // 利驭（界吕布）：受伤角色指定另一名其他角色，视为吕布对其使用【决斗】
    if (skillId === 'lvbu_jie_liyu_duel') {
        if (singleIdx === undefined) return { error: '请选择一名其他角色' }
        const duelTarget = state.generals[singleIdx]
        if (!duelTarget?.alive || !candidates.includes(singleIdx)) {
            return { error: '目标无效' }
        }
        state.pendingResponseQueue.shift()
        const liyuUser = state.generals[ctx.lvbu_liyu_userIndex as number]
        if (liyuUser?.alive) {
            useVirtualDuel(state, liyuUser, singleIdx, '利驭')
        }
        return
    }

    // 界雷击②：判定黑色后选择一名角色结算花色效果
    if (skillId === 'zhangjiao_jie_leiji_after') {
        if (singleIdx === undefined || !candidates.includes(singleIdx)) return { error: '请选择一名角色' }
        const victim = state.generals[singleIdx]
        const judged = ctx.judgeCard as Card | undefined
        if (!victim?.alive || !judged) return { error: '目标无效' }
        state.pendingResponseQueue.shift()
        if (judged.suit === CardSuit.SPADE) {
            addLog(state, `【${getGeneralName(targetGeneral)}】【雷击】判定${cardFullName(judged)}，对【${getGeneralName(victim)}】造成2点雷电伤害`)
            dealDamage(state, targetGeneral, victim, 2, undefined, { nature: 'thunder' })
        } else if (judged.suit === CardSuit.CLUB) {
            addLog(state, `【${getGeneralName(targetGeneral)}】【雷击】判定${cardFullName(judged)}，回复1点体力并对【${getGeneralName(victim)}】造成1点雷电伤害`)
            if (targetGeneral.alive && targetGeneral.hp > 0 && targetGeneral.hp < targetGeneral.maxHp) {
                recoverHp(state, targetGeneral, 1)
            }
            dealDamage(state, targetGeneral, victim, 1, undefined, { nature: 'thunder' })
        }
        return
    }

    // 逐日（谋姜维）：选择拼点对象
    if (skillId === 'jiangwei_mou_zhuri') {
        if ((data as { action?: string }).action === 'decline') {
            state.pendingResponseQueue.shift()
            addLog(state, `【${getGeneralName(targetGeneral)}】【逐日】放弃拼点`)
            return
        }
        if (singleIdx === undefined || !candidates.includes(singleIdx)) return { error: '请选择一名其他角色' }
        const zrOpponent = state.generals[singleIdx]
        if (!zrOpponent?.alive || zrOpponent === targetGeneral) return { error: '目标无效' }
        state.pendingResponseQueue.shift()
        autoPindian(state, targetGeneral, zrOpponent, 'jiangwei_mou_zhuri', '逐日')
        return
    }

    // 舍宴（董允）：令此牌额外指定或取消一名目标
    if (skillId === 'dongyun_sheyan') {
        if (ctx.dongyun_sheyan_defer) {
            if (singleIdx !== undefined && !candidates.includes(singleIdx)) return { error: '目标无效' }
            state.pendingResponseQueue.shift()
            resumeSheyanUse(state, ctx, singleIdx)
            return
        }
        if (singleIdx === undefined) return { error: '请选择一名其他目标' }
        const sheyanChosen = state.generals[singleIdx]
        if (!sheyanChosen?.alive) return { error: '目标无效' }
        sheyanChosen.sheyanTrick = { name: ctx.dongyun_sheyan_cardName as string, turn: state.turnSerial ?? 0 }
        state.pendingResponseQueue.shift()
        addLog(state, `【${getGeneralName(targetGeneral)}】发动【舍宴】，【${getGeneralName(sheyanChosen)}】不受${cardDisplayName({ name: ctx.dongyun_sheyan_cardName ?? '' })}影响`)
        return
    }

    // ──  ──
    // 慎断（韩浩史涣）：目标判定区置入【兵粮寸断】
    if (skillId === 'hanhaoshihuan_shenduan') {
        if (singleIdx === undefined || !candidates.includes(singleIdx)) return { error: '请选择一名角色' }
        state.pendingResponseQueue.shift()
        const sdCard = getCentralCards(state).find(c => c.id === ctx.hanhaoshihuan_shenduan_cardId)
        const sdTarget = state.generals[singleIdx]
        if (!sdCard || !sdTarget) return
        state.discard.splice(state.discard.indexOf(sdCard), 1)
        clearCentralMark(sdCard)
        putDelayedTrickAs(state, sdTarget, sdCard, TrickCardName.SUPPLY_SHORTAGE,
            `【${getGeneralName(targetGeneral)}】发动【慎断】，将${cardFullName(sdCard)}当【兵粮寸断】置入【${getGeneralName(sdTarget)}】的判定区`)
        return
    }

    // 下书（阚泽）：所有手牌交给目标，目标展示任意张手牌
    if (skillId === 'kanze_xiashu') {
        if (singleIdx === undefined || !candidates.includes(singleIdx)) return { error: '请选择一名角色' }
        state.pendingResponseQueue.shift()
        const xsTarget = state.generals[singleIdx]
        if (!xsTarget?.alive) return
        const xsHand = [...targetGeneral.hand]
        targetGeneral.hand = []
        xsTarget.hand.push(...xsHand)
        addLog(state, `【${getGeneralName(targetGeneral)}】发动【下书】，将所有手牌交给【${getGeneralName(xsTarget)}】`)
        if (xsTarget.hand.length === 0) return
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_PICK_CARD,
            targetGeneralIndex: singleIdx,
            context: {
                skillId: 'kanze_xiashu_show', skillName: '下书',
                description: '展示任意张手牌（未选择的视为未展示）',
                count: xsTarget.hand.length,
                minCount: 0,
                mode: 'show',
                candidateCardIds: xsTarget.hand.map(c => c.id),
                kanze_xiashu_ownerIndex: state.generals.indexOf(targetGeneral),
                kanze_xiashu_targetIndex: singleIdx,
            },
        })
        return
    }

    // 宽释（阚泽）：指定被保护的角色
    if (skillId === 'kanze_kuanshi') {
        if (singleIdx === undefined || !candidates.includes(singleIdx)) return { error: '请选择一名角色' }
        state.pendingResponseQueue.shift()
        const ksTarget = state.generals[singleIdx]
        if (ksTarget) {
            ksTarget.kuanshiSourceIndex = state.generals.indexOf(targetGeneral)
            addLog(state, `【${getGeneralName(targetGeneral)}】发动【宽释】，选择【${getGeneralName(ksTarget)}】`)
        }
        advanceTurnGuarded(state)
        return
    }

    // 清正（界曹操）：选择观看手牌的角色
    if (skillId === 'caocao_jie_qingzheng') {
        if (singleIdx === undefined || !candidates.includes(singleIdx)) return { error: '请选择一名角色' }
        state.pendingResponseQueue.shift()
        const qzTarget = state.generals[singleIdx]
        if (!qzTarget?.alive) return
        const qzSuits = [...new Set(qzTarget.hand.map(c => c.suit))] as CardSuit[]
        const qzList = qzTarget.hand
            .map(c => `${SUIT_SYMBOL[c.suit] ?? ''}${c.value} ${cardDisplayName(c)}`).join('、')
        if (qzSuits.length === 0) {
            addLog(state, `【${getGeneralName(targetGeneral)}】发动【清正】，【${getGeneralName(qzTarget)}】没有手牌`)
            return
        }
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(targetGeneral),
            context: {
                skillId: 'caocao_jie_qingzheng_pick', skillName: '清正',
                description: `【${getGeneralName(qzTarget)}】的手牌：${qzList}。选择弃置其中一种花色的所有牌`,
                options: qzSuits.map(s => ({ action: s, label: `${SUIT_SYMBOL[s] ?? s} 全部弃置` })),
                caocao_jie_qingzheng_targetIndex: singleIdx,
                caocao_jie_qingzheng_suit: ctx.caocao_jie_qingzheng_suit,
                watchHandCards: qzTarget.hand.map(c => ({ ...c })),
                watchHandOwnerIndex: singleIdx,
            },
        })
        return
    }

    // 节钺（谋于禁）：选定获得护甲的角色，再由其决定是否交牌
    if (skillId === 'yujin_mou_jieyue') {
        if (singleIdx === undefined || !candidates.includes(singleIdx)) return { error: '请选择一名其他角色' }
        state.pendingResponseQueue.shift()
        const jyTarget = state.generals[singleIdx]
        if (!jyTarget?.alive) return
        jyTarget.armorPoints = (jyTarget.armorPoints ?? 0) + 1
        addLog(state, `【${getGeneralName(targetGeneral)}】发动【节钺】，令【${getGeneralName(jyTarget)}】获得1点护甲`)
        // 「其可以交给你一张牌」：交给哪张、交不交由该角色自己决定
        const jyGiveIds = [...jyTarget.hand.map(c => c.id), ...equipCardsOf(jyTarget).map(c => c.id)]
        if (jyGiveIds.length > 0) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: singleIdx,
                context: {
                    skillId: 'yujin_mou_jieyue_give', skillName: '节钺',
                    description: `【${getGeneralName(targetGeneral)}】发动了【节钺】：可以将一张牌交给其`,
                    options: [
                        ...jyTarget.hand.map(c => ({
                            action: `give:${c.id}`,
                            label: `交给【${getGeneralName(targetGeneral)}】${cardFullName(c)}`,
                        })),
                        ...equipCardsOf(jyTarget).map(c => ({
                            action: `give:${c.id}`,
                            label: `交给【${getGeneralName(targetGeneral)}】装备区的${cardFullName(c)}`,
                        })),
                        { action: 'decline', label: '不交牌' },
                    ],
                    yujin_mou_jieyue_ownerIndex: state.generals.indexOf(targetGeneral),
                    endPhaseSkill: true,
                },
            })
            return
        }
        finishTurn(state)
        return
    }

    // 好施（鲁肃 / 界鲁肃）：选定手牌最少的角色后，再选交给其的牌
    if (skillId === 'lusu_haoshi' || skillId === 'lusu_jie_haoshi') {
        if (singleIdx === undefined || !candidates.includes(singleIdx)) return { error: '请选择一名合法角色' }
        state.pendingResponseQueue.shift()
        const hsCount = Math.max(1, (ctx.lusu_haoshi_count as number) ?? 1)
        askPickCard(state, targetGeneral, 'lusu_haoshi_give', '好施',
            `交给【${getGeneralName(state.generals[singleIdx])}】${hsCount}张手牌`, {
                count: hsCount,
                mode: 'give',
                extra: {
                    lusu_jie_haoshi_receiverIndex: singleIdx,
                    lusu_jie_haoshi_skipAction: ctx.lusu_jie_haoshi_skipAction,
                    exactCount: true,
                },
            })
        return
    }

    // 节命（界荀彧）：指定一名角色，按其选择的模式结算
    if (skillId === 'xunyu_jieming') {
        if (singleIdx === undefined || !candidates.includes(singleIdx)) return { error: '请选择一名角色' }
        state.pendingResponseQueue.shift()
        const jmMode = (ctx.xunyu_jieming_mode as number | undefined) === 2 ? 2 : 1
        applyJieming(state, state.generals[singleIdx], jmMode, state.generals.indexOf(targetGeneral))
        return
    }

    // 励战（曹仁）：任意名已受伤的角色各摸一张牌
    if (skillId === 'caoren_lizhan') {
        state.pendingResponseQueue.shift()
        const lzPicks = (data.targetIndices as number[] | undefined) ?? []
        for (const i of lzPicks) {
            if (!candidates.includes(i)) continue
            const lzG = state.generals[i]
            if (!lzG?.alive) continue
            const lzDrawn = drawForGeneral(state, lzG, 1)
            lzG.hand.push(...lzDrawn)
            addLog(state, `【${getGeneralName(lzG)}】因【励战】摸${lzDrawn.length}张牌`)
        }
        advanceTurnGuarded(state)
        return
    }

    // 邀名（界全琮）：按其与目标的手牌数差结算，然后本回合【赈赡】无次数限制
    if (skillId === 'quancong_yaoming') {
        if (singleIdx === undefined || !candidates.includes(singleIdx)) return { error: '请选择一名角色' }
        state.pendingResponseQueue.shift()
        const qcOwner = targetGeneral
        const qcOther = state.generals[singleIdx]
        if (!qcOther?.alive) return
        qcOwner.zhenshanFreeSeat = singleIdx
        const qcDiff = qcOther.hand.length - qcOwner.hand.length
        if (qcDiff > 0) {
            const qcCard = discardRandomHandCardOf(state, qcOwner, qcOther)
            if (qcCard) {
                addLog(state, `【${getGeneralName(qcOwner)}】发动【邀名】，弃置【${getGeneralName(qcOther)}】的${cardFullName(qcCard)}`)
            }
        } else if (qcDiff < 0) {
            const qcDrawn = drawForGeneral(state, qcOther, 1)
            qcOther.hand.push(...qcDrawn)
            addLog(state, `【${getGeneralName(qcOwner)}】发动【邀名】，令【${getGeneralName(qcOther)}】摸${qcDrawn.length}张牌`)
        } else {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: state.generals.indexOf(qcOwner),
                context: {
                    skillId: 'quancong_yaoming_equal',
                    skillName: '邀名',
                    description: '双方手牌数相同：弃置其一张牌，或令其摸一张牌',
                    options: [
                        { action: 'discard', label: '弃置其一张牌' },
                        { action: 'draw', label: '令其摸一张牌' },
                    ],
                    quancong_yaoming_targetIndex: singleIdx,
                },
            })
            return
        }
        addLog(state, `【${getGeneralName(qcOwner)}】因【邀名】，【${getGeneralName(qcOther)}】的回合内发动【赈赡】无次数限制`)
        return
    }

    // 放权（刘禅）：选定获得额外回合的角色，再弃一张手牌
    if (skillId === 'liushan_jie_fangquan') {
        state.pendingResponseQueue.shift()
        if (singleIdx === undefined || !candidates.includes(singleIdx)) {
            addLog(state, '【放权】未选择角色，取消发动')
            return
        }
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_PICK_CARD,
            targetGeneralIndex: state.generals.indexOf(targetGeneral),
            context: {
                skillId: 'liushan_jie_fangquan', skillName: '放权', count: 1, mode: 'discard',
                description: '弃置一张手牌，令其执行额外回合',
                liushan_jie_fangquan_targetIndex: singleIdx,
            },
        })
        return
    }

    // 征荣（毌丘俭）：先选一名「手牌数不小于你」的目标角色，再由本人指定取走其哪一张牌
    if (skillId === 'guanqiujian_zhengrong') {
        if (singleIdx === undefined || !candidates.includes(singleIdx)) return { error: '请选择一名目标角色' }
        state.pendingResponseQueue.shift()
        const zrVictim = state.generals[singleIdx]
        if (!zrVictim) return
        state.pendingResponseQueue.unshift({
            type: ResponseType.TRICK_TARGET_CARD_PICK,
            targetGeneralIndex: state.generals.indexOf(targetGeneral),
            context: {
                skillId: 'guanqiujian_zhengrong',
                skillName: '征荣',
                trickType: 'zhengrong',
                noJudge: true,
                targetIndex: singleIdx,
                label: '征荣',
                guanqiujian_zhengrong_owner: state.generals.indexOf(targetGeneral),
                description: `选择【${getGeneralName(zrVictim)}】手牌或装备区的一张牌置于你的武将牌上`,
            },
        })
        return
    }

    // 清侧（毌丘俭）：弃置场上的一张牌
    if (skillId === 'guanqiujian_qingce') {
        if (singleIdx === undefined || !candidates.includes(singleIdx)) return { error: '请选择一名角色' }
        state.pendingResponseQueue.shift()
        state.pendingResponseQueue.unshift({
            type: ResponseType.TRICK_TARGET_CARD_PICK,
            targetGeneralIndex: state.generals.indexOf(targetGeneral),
            context: { trickType: 'dismantle', targetIndex: singleIdx, label: '清侧' },
        })
        return
    }

    // 再起（界孟获）：先选至多 X 名角色（可为 0 名），随后逐个由被选角色自己选择选项
    if (skillId === 'menghuo_jie_zaiqi_pick') {
        const picks = [...new Set((multiIdx ?? (singleIdx !== undefined ? [singleIdx] : []))
            .filter(idx => candidates.includes(idx)))]
        const maxPicks = Number(ctx.maxPicks ?? ctx.menghuo_jie_zaiqi_count ?? 0)
        if (picks.length > maxPicks) return { error: `最多选择 ${maxPicks} 名角色` }
        state.pendingResponseQueue.shift()
        if (picks.length === 0) {
            addLog(state, `【${getGeneralName(targetGeneral)}】【再起】未选择角色`)
            return
        }
        const ownerIdx = Number(ctx.menghuo_jie_zaiqi_owner ?? indexOfGeneral(state, targetGeneral))
        const [first, ...rest] = picks
        addLog(state, `【${getGeneralName(targetGeneral)}】【再起】选择${picks.map(i => `【${getGeneralName(state.generals[i])}】`).join('、')}`)
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: first,
            context: {
                skillId: 'menghuo_jie_zaiqi_choice',
                skillName: '再起',
                description: '选择一项：1.摸一张牌；2.令界孟获回复1点体力',
                options: [
                    { action: 'draw', label: '摸一张牌' },
                    { action: 'heal', label: '令界孟获回复1点体力' },
                ],
                menghuo_jie_zaiqi_owner: ownerIdx,
                menghuo_jie_zaiqi_targets: rest,
                menghuo_jie_zaiqi_count: ctx.menghuo_jie_zaiqi_count,
            },
        })
        return
    }

    if (skillId === 'gongsunyuan_jie_huaiyi') {
        const picks = [...new Set((multiIdx ?? (singleIdx !== undefined ? [singleIdx] : []))
            .filter(idx => candidates.includes(idx)))]
        if (picks.length === 0) return { error: '请选择至少一名角色' }
        const hyMax = (ctx.maxPicks as number) ?? picks.length
        if (picks.length > hyMax) return { error: `最多选择 ${hyMax} 名角色` }
        state.pendingResponseQueue.shift()
        let hyGained = 0
        for (const idx of picks) {
            const victim = state.generals[idx]
            if (!victim?.alive) continue
            if (gainRandomCardFrom(state, targetGeneral, victim)) hyGained++
        }
        addLog(state, `【${getGeneralName(targetGeneral)}】发动【怀异】，获得${hyGained}张牌`)
        if (hyGained > 2) {
            addLog(state, `【${getGeneralName(targetGeneral)}】【怀异】获得的牌大于两张，失去1点体力`)
            loseHp(state, targetGeneral, 1)
        }
        return
    }

    if (skillId === 'zhugejin_jie_hongyuan') {
        const picks = [...new Set((multiIdx ?? (singleIdx !== undefined ? [singleIdx] : []))
            .filter(idx => candidates.includes(idx)))]
        const maxPicks = Math.min(2, targetGeneral.hand.length)
        if (picks.length === 0) return { error: '请选择至少一名其他角色' }
        if (picks.length > maxPicks) return { error: `最多选择 ${maxPicks} 名其他角色` }
        state.pendingResponseQueue.shift()
        targetGeneral.hongyuanGiveQueue = picks
        askGiveCards(state, targetGeneral, picks[0], 'zhugejin_jie_hongyuan_give', '弘援',
            `选择一张手牌交给【${getGeneralName(state.generals[picks[0]])}】`, 1)
        return
    }

    if (skillId === 'guyong_bingyi' || skillId === 'guyong_jie_bingyi') {
        const picks = [...new Set((multiIdx ?? (singleIdx !== undefined ? [singleIdx] : []))
            .filter(idx => candidates.includes(idx)))]
        if (skillId === 'guyong_jie_bingyi') {
            // 界秉壹：你与至多X名角色各摸一张牌（可为 0 名），任意阶段因弃置触发
            const maxPicks = (ctx.maxPicks as number) ?? 0
            if (picks.length > maxPicks) return { error: '选择人数超出上限' }
            state.pendingResponseQueue.shift()
            const byOwner = targetGeneral
            byOwner.guyong_bingyi_phaseKey = (ctx.guyong_bingyi_phaseKey as string) ?? currentPhaseKey(state)
            if (state.deck.length > 0) {
                const ownDrawn = drawCards(state, 1)
                byOwner.hand.push(...ownDrawn)
            }
            for (const idx of picks) {
                const g = state.generals[idx]
                if (!g?.alive || state.deck.length === 0) continue
                const drawn = drawCards(state, 1)
                g.hand.push(...drawn)
            }
            addLog(state, `【${getGeneralName(byOwner)}】发动【秉壹】，你与${picks.length}名角色各摸一张牌`)
            if (ctx.guyong_bingyi_discardPhase) finishTurn(state)
            return
        }
        if (picks.length === 0) return { error: '请选择至少一名角色' }
        if (picks.length > ((ctx.maxPicks as number) ?? picks.length)) return { error: '选择人数超出上限' }
        state.pendingResponseQueue.shift()
        for (const idx of picks) {
            const g = state.generals[idx]
            if (!g?.alive) continue
            const drawn = drawCards(state, 1)
            g.hand.push(...drawn)
        }
        addLog(state, `【${getGeneralName(targetGeneral)}】发动【秉壹】，${picks.length} 名角色各摸一张牌`)
        advanceTurnGuarded(state)
        return
    }

    // 矫诏（司马懿-竞·修改二）：视为使用的牌选定目标后直接结算
    if (skillId === 'jiaozhao_virtual') {
        if (singleIdx === undefined || !candidates.includes(singleIdx)) {
            return { error: '请选择一名合法角色' }
        }
        const vTarget = state.generals[singleIdx]
        if (!vTarget?.alive) return { error: '目标已阵亡' }
        state.pendingResponseQueue.shift()
        applyJiaozhaoVirtualTarget(state, targetGeneral,
            ctx.simayi_jing_jiaozhao_virtualName as string, singleIdx)
        return
    }

    if (skillId === 'caifuren_xianzhou_damage') {
        const picks = [...new Set((multiIdx ?? (singleIdx !== undefined ? [singleIdx] : []))
            .filter(idx => candidates.includes(idx)))]
        if (picks.length === 0) return { error: '请选择至少一名角色' }
        const xzChooser = state.generals[ctx.caifuren_xianzhou_chooserIndex as number]
        state.pendingResponseQueue.shift()
        for (const idx of picks) {
            const victim = state.generals[idx]
            if (victim?.alive) dealDamage(state, xzChooser ?? null, victim, 1)
        }
        addLog(state, `【${getGeneralName(targetGeneral)}】因【献州】对${picks.length}名角色各造成1点伤害`)
        return
    }
    if (skillId === 'cenhun_jishe_end') {
        const picks = [...new Set((multiIdx ?? (singleIdx !== undefined ? [singleIdx] : []))
            .filter(idx => candidates.includes(idx)))]
        // 极奢是可选的：全场都已横置（或没有可取目标）时，放弃必须能正常结算。
        // 原来无脑返回 error，AI 的放弃兜底会撞上同一个错误，最后被强制跳过 ——
        // 队列虽然被弹掉，但结束阶段的续接（advanceTurnGuarded）再也不会执行。
        if (picks.length === 0) {
            state.pendingResponseQueue.shift()
            addLog(state, `【${getGeneralName(targetGeneral)}】放弃发动【极奢】`)
            advanceTurnGuarded(state)
            return
        }
        state.pendingResponseQueue.shift()
        for (const idx of picks) {
            const g = state.generals[idx]
            if (g?.alive) chainGeneral(state, g, '极奢')
        }
        addLog(state, `【${getGeneralName(targetGeneral)}】发动【极奢】，横置了${picks.length}名角色`)
        advanceTurnGuarded(state)
        return
    }
    if (skillId === 'haozhao_zhengu') {
        if (singleIdx === undefined || !candidates.includes(singleIdx)) return { error: '请选择一名合法角色' }
        const zgTarget = state.generals[singleIdx]
        if (!zgTarget?.alive) return { error: '目标已阵亡' }
        state.pendingResponseQueue.shift()
        zgTarget.zhenguBy = state.generals.indexOf(targetGeneral)
        addLog(state, `【${getGeneralName(targetGeneral)}】发动【镇骨】，选择【${getGeneralName(zgTarget)}】`)
        // 镇骨由郝昭本人决定目标摸牌还是弃牌（不是由被指定角色自选）
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(targetGeneral),
            context: {
                skillId: 'haozhao_zhengu',
                skillName: '镇骨',
                description: `【${getGeneralName(targetGeneral)}】的【镇骨】：令【${getGeneralName(zgTarget)}】将手牌摸至或弃置至与你相同`,
                options: [
                    { action: 'draw', label: '令其将手牌摸至与你相同（至多摸至五张）' },
                    { action: 'discard', label: '令其将手牌弃置至与你相同' },
                ],
                haozhao_zhengu_ownerIndex: state.generals.indexOf(targetGeneral),
                haozhao_zhengu_targetIndex: singleIdx,
            },
        })
        return
    }
    if (skillId === 'xiahoushi_yanyu_end') {
        if (singleIdx === undefined || !candidates.includes(singleIdx)) return { error: '请选择一名男性角色' }
        const yyTarget = state.generals[singleIdx]
        state.pendingResponseQueue.shift()
        const yyDrawn = drawCards(state, 2)
        yyTarget.hand.push(...yyDrawn)
        addLog(state, `【${getGeneralName(targetGeneral)}】发动【燕语】，【${getGeneralName(yyTarget)}】摸${yyDrawn.length}张牌`)
        continueAfterYanyu(state)
        return
    }
    // ── 选目标响应 ──
    // 平寇（朱桓）：对至多X名其他角色各造成1点伤害
    if (skillId === 'zhuhuan_pingkou') {
        const picks = [...new Set((multiIdx ?? (singleIdx !== undefined ? [singleIdx] : []))
            .filter(idx => candidates.includes(idx)))]
        state.pendingResponseQueue.shift()
        for (const idx of picks) {
            const victim = state.generals[idx]
            if (!victim?.alive) continue
            dealDamage(state, targetGeneral, victim, 1)
            if (targetGeneral.alive) {
                const pkouDraw = drawCards(state, 1)
                targetGeneral.hand.push(...pkouDraw)
                addLog(state, `【${getGeneralName(targetGeneral)}】因【平寇】摸 ${pkouDraw.length} 张牌`)
            }
        }
        if (picks.length > 0) {
            addLog(state, `【${getGeneralName(targetGeneral)}】发动【平寇】，对${picks.length}名角色各造成1点伤害`)
        }
        advanceTurnGuarded(state)
        return
    }
    // 兴学（孙休）：令至多X名角色依次摸一张牌并将一张牌置于牌堆顶
    if (skillId === 'sunxiu_xingxue') {
        const picks = [...new Set((multiIdx ?? (singleIdx !== undefined ? [singleIdx] : []))
            .filter(idx => candidates.includes(idx)))]
        state.pendingResponseQueue.shift()
        if (picks.length === 0) {
            advanceTurnGuarded(state)
            return
        }
        addLog(state, `【${getGeneralName(targetGeneral)}】发动【兴学】，令${picks.length}名角色依次摸牌并置牌于牌堆顶`)
        continueXingxue(state, state.generals.indexOf(targetGeneral), picks, 0)
        return
    }
    // 绝策（李儒）：对一名没有手牌的其他角色造成1点伤害
    if (skillId === 'liru_juece') {
        state.pendingResponseQueue.shift()
        const jcVictim = singleIdx !== undefined ? state.generals[singleIdx] : undefined
        if (jcVictim?.alive && candidates.includes(singleIdx!)) {
            addLog(state, `【${getGeneralName(targetGeneral)}】发动【绝策】，对【${getGeneralName(jcVictim)}】造成1点伤害`)
            dealDamage(state, targetGeneral, jcVictim, 1)
        }
        advanceTurnGuarded(state)
        return
    }
    // 罪论（诸葛瞻）：均不满足时，你与一名其他角色各失去1点体力
    if (skillId === 'zhugezhan_zuilun_hp') {
        state.pendingResponseQueue.shift()
        const zlOther = singleIdx !== undefined ? state.generals[singleIdx] : undefined
        if (zlOther?.alive && candidates.includes(singleIdx!)) {
            addLog(state, `【${getGeneralName(targetGeneral)}】【罪论】：与【${getGeneralName(zlOther)}】各失去1点体力`)
            loseHp(state, targetGeneral, 1)
            if (zlOther.alive) loseHp(state, zlOther, 1)
        }
        advanceTurnGuarded(state)
        return
    }
    // 从谏（张绣）：选择交给牌的其他目标角色
    if (skillId === 'zhangxiu_congjian') {
        state.pendingResponseQueue.shift()
        const cjReceiver = singleIdx !== undefined ? state.generals[singleIdx] : undefined
        if (!cjReceiver?.alive || !candidates.includes(singleIdx!)) return
        askPickCard(state, targetGeneral, 'zhangxiu_congjian_give', '从谏',
            '交给其一张牌：若为装备牌则你摸两张牌，否则摸一张牌',
            { count: 1, mode: 'give', extra: { zhangxiu_congjian_receiverIndex: singleIdx } })
        return
    }
    // 陷嗣（刘封）：将至多两名角色的各一张牌置于武将牌上
    // 诈夺（赵云）：选两名角色，各获得一张牌（由赵云人工选牌），再选其中一名承受【杀】
    if (skillId === 'zhaoyun_zhaduo') {
        const zdPicks = [...new Set((multiIdx ?? (singleIdx !== undefined ? [singleIdx] : []))
            .filter(idx => candidates.includes(idx)))]
        if (zdPicks.length !== 2) return { error: '请选择两名角色' }
        state.pendingResponseQueue.shift()
        const zdFirst = zdPicks[0]
        const zdVictim = state.generals[zdFirst]
        if (!zdVictim?.alive) return
        // 判定区的牌不属于该角色：「获得其一张牌」只含手牌 + 装备区
        const zdPool = [...zdVictim.hand, ...Object.values(zdVictim.equip).filter((c): c is Card => !!c)]
        if (zdPool.length === 0) return
        askPickCard(state, targetGeneral, 'zhaoyun_zhaduo_pick', '诈夺',
            `选择获得【${getGeneralName(zdVictim)}】的一张牌`, {
                count: 1, minCount: 1, mode: 'gain',
                candidateCardIds: zdPool.map(c => c.id),
                extra: {
                    zhaoyun_zhaduo_pick_target: zdFirst,
                    zhaoyun_zhaduo_pick_remaining: zdPicks.slice(1),
                    zhaoyun_zhaduo_pick_all: zdPicks,
                },
                immediate: true,
            })
        return
    }
    // 诈夺（赵云）：选定承受【杀】的角色，另一名的技能在结算期被你继承
    if (skillId === 'zhaoyun_zhaduo_slash') {
        const zhPool = (ctx.candidateIndices as number[]) ?? []
        if (singleIdx === undefined || !zhPool.includes(singleIdx)) return { error: '请选择一名合法角色' }
        state.pendingResponseQueue.shift()
        const zhSlashTarget = state.generals[singleIdx]
        const zhDuelIdx = zhPool.find(i => i !== singleIdx) ?? -1
        const zhDuelUser = zhDuelIdx >= 0 ? state.generals[zhDuelIdx] : undefined
        const zhInherit = zhaduoInheritedSkillIds(zhDuelUser)
        targetGeneral.tempSkills = zhInherit
        if (zhInherit.length > 0 && zhDuelUser && zhSlashTarget) {
            addLog(state, `【${getGeneralName(targetGeneral)}】【诈夺】在和【${getGeneralName(zhSlashTarget)}】的结算过程中视为拥有【${getGeneralName(zhDuelUser)}】的技能`)
        }
        const zhSlashRes = useVirtualSlash(state, targetGeneral, singleIdx, {
            // 原文「视为对其中一名角色使用一张【杀】」：无距离限制且不计入次数
            noRange: true, noLimit: true, label: '（诈夺）',
        })
        if (zhSlashRes && 'error' in zhSlashRes) {
            addLog(state, `【${getGeneralName(targetGeneral)}】【诈夺】的【杀】未能使用：${zhSlashRes.error}`)
        }
        // 【杀】结算完毕后再由另一名角色视为对赵云使用【决斗】
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(targetGeneral),
            context: {
                skillId: 'zhaoyun_zhaduo_duel',
                autoExecute: true,
                zhaoyun_zhaduo_ownerIndex: state.generals.indexOf(targetGeneral),
                zhaoyun_zhaduo_duel_userIndex: zhDuelIdx,
                zhaoyun_zhaduo_duel_inheritFrom: singleIdx,
            },
        })
        return
    }
    if (skillId === 'liufeng_xiansi') {
        const picks = [...new Set((multiIdx ?? (singleIdx !== undefined ? [singleIdx] : []))
            .filter(idx => candidates.includes(idx)))]
        if (picks.length === 0) return { error: '请选择至少一名角色' }
        if (picks.length > ((ctx.maxPicks as number) ?? 2)) return { error: '最多选择两名角色' }
        state.pendingResponseQueue.shift()
        for (const idx of picks) {
            const victim = state.generals[idx]
            if (!victim?.alive) continue
            const taken = gainRandomCardFrom(state, targetGeneral, victim)
            if (!taken) continue
            const handIdx = targetGeneral.hand.indexOf(taken)
            if (handIdx >= 0) targetGeneral.hand.splice(handIdx, 1)
            pushToGeneralPile(state, targetGeneral, taken)
            addLog(state, `【${getGeneralName(targetGeneral)}】因【陷嗣】将【${getGeneralName(victim)}】的一张牌置于武将牌上，称为“逆”（${pileCount(targetGeneral)}）`)
        }
        continueFromPrepPhase(state)
        return
    }
    // 巧变（张郃）：跳过摸牌阶段后，获得至多两名角色的各一张手牌
    if (skillId === 'zhanghe_qiaobian_draw') {
        const picks = [...new Set((multiIdx ?? (singleIdx !== undefined ? [singleIdx] : []))
            .filter(idx => candidates.includes(idx)))]
        if (picks.length > ((ctx.maxPicks as number) ?? 2)) return { error: '最多选择两名角色' }
        state.pendingResponseQueue.shift()
        for (const idx of picks) {
            const victim = state.generals[idx]
            if (!victim?.alive || victim.hand.length === 0) continue
            const got = victim.hand.splice(randomInt(victim.hand.length), 1)[0]
            targetGeneral.hand.push(got)
            addLog(state, `【${getGeneralName(targetGeneral)}】【巧变】获得【${getGeneralName(victim)}】的一张手牌`)
        }
        finishJudgePhaseAndContinue(state, targetGeneral, !!ctx.zhanghe_qiaobian_draw_skipAction, true)
        return
    }

    // 密图（SP伏皇后）：选定至多三名角色，各摸一张牌并展示之
    if (skillId === 'fuhuanghou_sp_mitu') {
        const picks = [...new Set((multiIdx ?? (singleIdx !== undefined ? [singleIdx] : []))
            .filter(idx => candidates.includes(idx)))]
        if (picks.length > 3) return { error: '最多选择三名角色' }
        if (picks.length === 0) return { error: '请选择至少一名角色' }
        state.pendingResponseQueue.shift()
        noteSkillUsed(state, targetGeneral, '密图', 'pick')
        targetGeneral.mituParticipants = picks
        targetGeneral.mituCursor = 0
        targetGeneral.mituSkips = 0
        targetGeneral.fuhuanghou_sp_mitu_opponentIndex = undefined
        for (const idx of picks) {
            const g = state.generals[idx]
            if (!g?.alive) continue
            const drawn = drawCards(state, 1)
            if (drawn.length === 0) continue
            g.hand.push(...drawn)
            addLog(state, `【${getGeneralName(targetGeneral)}】【密图】令【${getGeneralName(g)}】摸一张牌并展示：${drawn.map(c => cardFullName(c)).join('、')}`)
        }
        mituAskOpponent(state, targetGeneral)
        return
    }

    // 密图（SP伏皇后）：指定拼点对象后，依次询问被选中的角色
    if (skillId === 'fuhuanghou_sp_mitu_opp') {
        if (singleIdx === undefined || !candidates.includes(singleIdx)) {
            return { error: '请选择一名角色' }
        }
        const owner = state.generals[(ctx.fuhuanghou_sp_mitu_ask_ownerIndex as number) ?? -1] ?? mituOwnerOf(state)
        state.pendingResponseQueue.shift()
        if (!owner?.alive) return
        owner.fuhuanghou_sp_mitu_opponentIndex = singleIdx
        resumeMituPindian(state)
        return
    }
    // 众信（志张角）：选定获得此牌的其他角色，然后由其选择一项
    if (skillId === 'zhangjiao_zhi_zhongxin') {
        if (singleIdx === undefined || !candidates.includes(singleIdx)) {
            return { error: '请选择一名其他角色' }
        }
        state.pendingResponseQueue.shift()
        const zxRecipient = state.generals[singleIdx]
        const zxCardId = String(ctx.zhangjiao_zhi_zhongxin_cardId ?? '')
        if (!zxRecipient?.alive) return
        const zxAt = state.discard.findIndex(c => c.id === zxCardId)
        if (zxAt >= 0) {
            const [zxCard] = state.discard.splice(zxAt, 1)
            zxRecipient.hand.push(zxCard)
            addLog(state, `【${getGeneralName(targetGeneral)}】【众信】令【${getGeneralName(zxRecipient)}】获得${cardFullName(zxCard)}`)
        }
        const zxChoices = (ctx.zhangjiao_zhi_zhongxin_choices as number[] | undefined) ?? []
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: singleIdx,
            context: {
                skillId: 'zhangjiao_zhi_zhongxin', skillName: '众信',
                description: '选择本回合未选择过的一项',
                options: zxChoices.map(o => ({ action: String(o), label: zhongxinOptionLabel(o) })),
                zhangjiao_zhi_zhongxin_ownerIndex: indexOfGeneral(state, targetGeneral),
                zhangjiao_zhi_zhongxin_cardName: ctx.zhangjiao_zhi_zhongxin_cardName,
            },
        })
        return
    }

    // 天启（志张角）：把目标手里“本回合被使用过牌名”的牌扣置到其武将牌上
    if (skillId === 'zhangjiao_zhi_tianqi') {
        if (singleIdx === undefined || !candidates.includes(singleIdx)) {
            return { error: '请选择一名角色' }
        }
        state.pendingResponseQueue.shift()
        const tqTarget = state.generals[singleIdx]
        if (!tqTarget?.alive) return
        applyTianqi(state, targetGeneral, tqTarget)
        return
    }

    if (singleIdx === undefined || !candidates.includes(singleIdx)) return { error: '请选择一名合法角色' }
    const chosen = state.generals[singleIdx]
    if (!chosen?.alive) return { error: '目标已阵亡' }

    if (skillId === 'zumao_juedi_give') {
        state.pendingResponseQueue.shift()
        const pile = targetGeneral.generalPile ?? []
        targetGeneral.generalPile = []
        chosen.hand.push(...pile)
        if (chosen.hp < chosen.maxHp) recoverHp(state, chosen, 1)
        const drawn = drawCards(state, pile.length)
        chosen.hand.push(...drawn)
        addLog(state, `【${getGeneralName(targetGeneral)}】发动【绝地】，令【${getGeneralName(chosen)}】获得${pile.length}张“引兵”牌，回复1点体力并摸${drawn.length}张牌`)
        continueFromPrepPhase(state)
        return
    }

    if (skillId === 'liubei_jie_rende_slash') {
        state.pendingResponseQueue.shift()
        const rendeResult = useVirtualSlash(state, targetGeneral, singleIdx, {
            nature: (ctx.liubei_jie_rende_slash_nature as 'normal' | 'fire' | 'thunder' | undefined) ?? 'normal',
            label: '（仁德）',
        })
        if (rendeResult && 'error' in rendeResult) {
            // 失败原因（杀次数已满、止息等）只有 useVirtualSlash 内部知道；
            // 此时队列已被 shift，调用方改发的 decline 会撞上「当前没有待响应的事件」
            // 并被 AI 的兜底强制跳过。把 pending 放回队首，让放弃能正常生效。
            state.pendingResponseQueue.unshift(pending)
            return rendeResult
        }
        return
    }

    // 界刘备【仁德】新版本：视为使用【借刀杀人】（先选有武器的角色，再选其攻击范围内的角色）
    if (skillId === 'liubei_jie_rende_jiedao_first') {
        const holder = chosen
        if (!holder?.equip.weapon) return { error: '该角色没有武器牌' }
        const holderIdx = state.generals.indexOf(holder)
        const secondCandidates = state.generals
            .map((g, idx) => ({ g, idx }))
            .filter(({ g, idx }) => g.alive && idx !== holderIdx
                && getAttackRange(holder, g, state.generals).inRange)
            .map(({ idx }) => idx)
        if (secondCandidates.length === 0) return { error: '其攻击范围内没有合法目标' }
        state.pendingResponseQueue.shift()
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_CHOOSE_TARGET,
            targetGeneralIndex: state.generals.indexOf(targetGeneral),
            context: {
                skillId: 'liubei_jie_rende_jiedao_second',
                skillName: '仁德',
                description: '选择【借刀杀人】的【杀】目标（受其攻击范围限制）',
                candidateIndices: secondCandidates,
                liubei_jie_rende_jiedao_holder: holderIdx,
            },
        })
        return
    }
    if (skillId === 'liubei_jie_rende_jiedao_second') {
        const holderIdx = Number((ctx as any).liubei_jie_rende_jiedao_holder ?? -1)
        state.pendingResponseQueue.shift()
        addLog(state, `【${getGeneralName(targetGeneral)}】发动【仁德】，视为使用【借刀杀人】`)
        executeVirtualTrick(state, targetGeneral, TrickCardName.BORROW_SWORD, CardSuit.CLUB, 12,
            [holderIdx, singleIdx], false)
        return
    }

    // 谏计：目标用刚摸到的【杀】指定攻击范围内的角色
    if (skillId === 'huangquan_jianji') {
        const jjCardId = ctx.huangquan_jianji_cardId as string
        const jjIdx = targetGeneral.hand.findIndex(c => c.id === jjCardId)
        if (jjIdx === -1) return { error: '手牌中没有此牌' }
        const jjCard = targetGeneral.hand[jjIdx]
        if (!isCardUsableAsAttack(targetGeneral, jjCard)) return { error: '此牌不能当【杀】使用' }
        targetGeneral.hand.splice(jjIdx, 1)
        enterDiscardPile(state, jjCard)
        state.pendingResponseQueue.shift()
        addLog(state, `【${getGeneralName(targetGeneral)}】通过【谏计】对【${getGeneralName(chosen)}】使用【杀】`)
        state.pendingResponseQueue.unshift({
            type: ResponseType.DODGE,
            targetGeneralIndex: singleIdx,
            context: {
                attackerGeneralIndex: state.generals.indexOf(targetGeneral),
                requiredDodges: hasWushuangSkill(targetGeneral) ? 2 : 1,
                dodgesReceived: 0,
                attackCard: jjCard,
            },
        })
        return
    }

    if (skillId === 'yufan_zhiyan' || skillId === 'yufan_jie_zhiyan') {
        state.pendingResponseQueue.shift()
        const drawn = drawCards(state, 1)
        if (drawn.length > 0) {
            const c = drawn[0]
            addLog(state, `【${getGeneralName(targetGeneral)}】发动【直言】，【${getGeneralName(chosen)}】展示${cardFullName(c)}`)
            if (c.category === CardCategory.EQUIPMENT && c.equipSlot) {
                // “使用此牌”走正常装备替换：旧装备置入弃牌堆并触发枭姬等离场效果
                const oldEquip = chosen.equip[c.equipSlot]
                if (oldEquip) {
                    clearEquipSlot(state, chosen, c.equipSlot)
                    pushReplacedEquip(state, oldEquip)
                    triggerXiaoji(state, chosen)
                    triggerNishou(state, chosen, oldEquip)
                }
                chosen.equip[c.equipSlot] = c
                if (chosen.hp < chosen.maxHp) recoverHp(state, chosen, 1)
                addLog(state, `【${getGeneralName(chosen)}】使用装备并回复1点体力`)
            } else {
                chosen.hand.push(c)
                // 界虞翻：若其体力值不等于你，其失去1点体力
                if (skillId === 'yufan_jie_zhiyan' && chosen.hp !== targetGeneral.hp) {
                    loseHp(state, chosen, 1)
                    addLog(state, `【${getGeneralName(chosen)}】体力值与【${getGeneralName(targetGeneral)}】不同，失去1点体力（直言）`)
                }
            }
        }
        advanceTurnGuarded(state)
        return
    }

    if (skillId === 'luji_yili') {
        state.pendingResponseQueue.shift()
        chosen.orangeMarks = (chosen.orangeMarks ?? 0) + 1
        addLog(state, `【${getGeneralName(targetGeneral)}】发动【遗礼】，令【${getGeneralName(chosen)}】获得1个“橘”`)
        return
    }
    if (skillId === 'handang_gongqi') {
        state.pendingResponseQueue.shift()
        const gqTaken = gainRandomCardFrom(state, targetGeneral, chosen)
        if (gqTaken) {
            const gqIdx = targetGeneral.hand.indexOf(gqTaken)
            if (gqIdx >= 0) {
                targetGeneral.hand.splice(gqIdx, 1)
                enterDiscardPile(state, gqTaken)
            }
            addLog(state, `【${getGeneralName(targetGeneral)}】因【弓骑】弃置【${getGeneralName(chosen)}】的${cardFullName(gqTaken)}`)
        }
        return
    }

    if (skillId === 'zhongyao_zuoding') {
        state.pendingResponseQueue.shift()
        const zdDrawn = drawForGeneral(state, chosen, 1)
        chosen.hand.push(...zdDrawn)
        addLog(state, `【${getGeneralName(targetGeneral)}】发动【佐定】，【${getGeneralName(chosen)}】摸${zdDrawn.length}张牌`)
        return
    }
    if (skillId === 'sunqian_qianya') {
        state.pendingResponseQueue.shift()
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_GIVE_CARDS,
            targetGeneralIndex: state.generals.indexOf(targetGeneral),
            // 基础谦雅是「任意张手牌」，只能交手牌；界谦雅是「若干张牌」，手牌与装备区都可以交出去
            context: { skillId, skillName: '谦雅', toIndex: singleIdx, count: 0, allowEquip: ctx.allowEquip !== false },
        })
        return
    }
    if (skillId === 'lingtong_xuanfeng') {
        state.pendingResponseQueue.shift()
        state.pendingResponseQueue.unshift({
            type: ResponseType.TRICK_TARGET_CARD_PICK,
            targetGeneralIndex: state.generals.indexOf(targetGeneral),
            context: {
                trickType: 'dismantle',
                noJudge: true,
                targetIndex: singleIdx,
                label: '旋风',
                lingtong_xuanfeng_remaining: Math.max(1, (ctx.remaining as number) ?? 2),
                lingtong_xuanfeng_discardPhase: ctx.lingtong_xuanfeng_discardPhase,
            },
        })
        return
    }
    // ══ 选目标响应 ══
    // 强识（界张松）：观看一名其他角色的手牌并展示其中一张牌
    if (skillId === 'zhangsong_qiangshi') {
        if (singleIdx === undefined || !candidates.includes(singleIdx)) {
            return { error: '请选择一名合法角色' }
        }
        state.pendingResponseQueue.shift()
        resolveQiangshiView(state, targetGeneral, singleIdx)
        return
    }
    // 求援（界伏皇后）：被选中的角色交给其一张同类别不同名的牌，否则成为此牌的额外目标
    if (skillId === 'fuhuanghou_xuanqiu') {
        if (singleIdx === undefined || !candidates.includes(singleIdx)) {
            return { error: '请选择一名合法角色' }
        }
        const xqChosen = state.generals[singleIdx]
        if (!xqChosen?.alive) return { error: '目标已阵亡' }
        state.pendingResponseQueue.shift()
        const xqCategory = ctx.fuhuanghou_xuanqiu_cardCategory as string
        const xqName = ctx.fuhuanghou_xuanqiu_cardName as string
        const xqGiveable = xqChosen.hand
            .filter(c => c.category === xqCategory && c.name !== xqName)
            .map(c => c.id)
        if (xqGiveable.length === 0) {
            addLog(state, `【${getGeneralName(xqChosen)}】没有可交出的${cardCategoryLabel(xqCategory as CardCategory)}，成为此牌的额外目标（求援）`)
            resumeXuanqiuUse(state, ctx, singleIdx)
            return
        }
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_PICK_CARD,
            targetGeneralIndex: singleIdx,
            context: {
                skillId: 'fuhuanghou_xuanqiu_give',
                skillName: '求援',
                description: `交给【${getGeneralName(targetGeneral)}】一张${cardCategoryLabel(xqCategory as CardCategory)}（牌名不同），否则你成为此牌的额外目标`,
                count: 1,
                mode: 'give',
                candidateCardIds: xqGiveable,
                fuhuanghou_xuanqiu_resumeCtx: { ...ctx },
            },
        })
        return
    }
    // 恢拓（曹叡）：令一名角色判定
    if (skillId === 'caorui_huituo') {
        if (singleIdx === undefined || !candidates.includes(singleIdx)) {
            return { error: '请选择一名合法角色' }
        }
        const htTarget = state.generals[singleIdx]
        if (!htTarget?.alive) return { error: '目标已阵亡' }
        state.pendingResponseQueue.shift()
        addLog(state, `【${getGeneralName(targetGeneral)}】发动【恢拓】，令【${getGeneralName(htTarget)}】进行判定`)
        performSkillJudge(state, htTarget, 'huituo', '恢拓', {
            huituoOwnerIndex: singleIdx,
            caorui_huituo_amount: (ctx.caorui_huituo_amount as number) ?? 1,
        })
        return
    }
    // 巧变（张郃）：跳过出牌阶段后，移动场上的一张牌（来源 → 接受方 → 具体牌）
    if (skillId === 'zhanghe_qiaobian_move') {
        if (singleIdx === undefined || !candidates.includes(singleIdx)) {
            return { error: '请选择要移动谁的牌' }
        }
        const zbSource = state.generals[singleIdx]
        if (!zbSource?.alive) return { error: '目标已阵亡' }
        state.pendingResponseQueue.shift()
        if (!pushFieldMoveDest(state, targetGeneral, singleIdx, 'qiaobian')) {
            enterDiscardPhaseOrSkip(state, targetGeneral)
        }
        return
    }
    if (skillId === 'zhanghe_qiaobian_move_to') {
        if (singleIdx === undefined || !candidates.includes(singleIdx)) {
            return { error: '请选择一名合法角色' }
        }
        const srcIdx = ctx.zhanghe_jie_qiaobian_moveSource
        state.pendingResponseQueue.shift()
        if (srcIdx === undefined || !state.generals[srcIdx]?.alive
            || !state.generals[singleIdx]?.alive) {
            enterDiscardPhaseOrSkip(state, targetGeneral)
            return
        }
        pushFieldMoveCardPick(state, targetGeneral, srcIdx, singleIdx, 'qiaobian')
        return
    }
    // 驱虎（荀彧）：拼点赢后由发起者指定“让拼点对象去打谁”。
    // 这条询问此前只被创建、没有任何处理分支，于是落到函数末尾的“未知技能”：
    // AI 改发放弃后 pending 被强制弹出，拼点赢来的 1 点伤害静默丢失（不崩也不卡，只是白打）。
    if (skillId === 'xunyu_quhu_damage') {
        if (singleIdx === undefined || !candidates.includes(singleIdx)) {
            return { error: '请选择一名合法角色' }
        }
        state.pendingResponseQueue.shift()
        const qhSrc = state.generals[(ctx.xunyu_quhu_opponentIndex as number) ?? -1]
        const qhVictim = state.generals[singleIdx]
        if (qhSrc?.alive && qhVictim?.alive) {
            addLog(state, `【${getGeneralName(targetGeneral)}】发动【驱虎】，令【${getGeneralName(qhSrc)}】对【${getGeneralName(qhVictim)}】造成1点伤害`)
            dealDamage(state, qhSrc, qhVictim, 1)
        }
        return
    }
    // 承望（族诸葛瞻）：手牌数变为全场最多或最少后，令一名角色回复1点体力
    if (skillId === 'zhugezhan_zu_chengwang_heal') {
        if (singleIdx === undefined || !candidates.includes(singleIdx)) {
            return { error: '请选择一名角色' }
        }
        const healTarget = state.generals[singleIdx]
        if (!healTarget?.alive) return { error: '目标已阵亡' }
        state.pendingResponseQueue.shift()
        if (healTarget.hp < healTarget.maxHp) {
            recoverHp(state, healTarget, 1)
            addLog(state, `【${getGeneralName(targetGeneral)}】【承望】令【${getGeneralName(healTarget)}】回复1点体力`)
        }
        return
    }
    return { error: '未知技能' }
}

export function respondSkillPickCard(
    state: GameState,
    targetGeneral: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    const ctx = pendingCtx(pending)
    const action = data.action as string | undefined
    const ids = [...new Set((data.cardIds as string[] | undefined)
        ?? (data.cardId ? [data.cardId as string] : []))]
    // 诈夺（赵云）：人工选牌获得目标区域里的一张牌，再进入下一名目标的选牌/选杀目标
    if (ctx.skillId === 'zhaoyun_zhaduo_pick') {
        const zdPickTargetIdx = Number(ctx.zhaoyun_zhaduo_pick_target ?? -1)
        const zdPickVictim = state.generals[zdPickTargetIdx]
        const zdCardId = ids[0] ?? ''
        if (!zdPickVictim?.alive || !zdCardId) return { error: '请选择获得其一张牌' }
        const zdPoolAll = [...zdPickVictim.hand, ...Object.values(zdPickVictim.equip).filter((c): c is Card => !!c)]
        if (!zdPoolAll.some(c => c.id === zdCardId)) return { error: '选择的牌不在其手牌或装备区' }
        state.pendingResponseQueue.shift()
        const zdGot = gainCardByIdFrom(state, targetGeneral, zdPickVictim, zdCardId)
        if (!zdGot) return { error: '选择牌已不在其区域内' }
        addLog(state, `【${getGeneralName(targetGeneral)}】【诈夺】获得【${getGeneralName(zdPickVictim)}】的${cardFullName(zdGot)}`)
        const zdRemaining = (ctx.zhaoyun_zhaduo_pick_remaining as number[] | undefined) ?? []
        const zdAll = (ctx.zhaoyun_zhaduo_pick_all as number[] | undefined) ?? [zdPickTargetIdx]
        const zdNextIdx = zdRemaining.find((i) => {
            const v = state.generals[i]
            return !!v?.alive && (v.hand.length > 0 || Object.values(v.equip).some(Boolean))
        })
        if (zdNextIdx !== undefined) {
            const zdNextVictim = state.generals[zdNextIdx]
            const zdNextPool = [...zdNextVictim.hand, ...Object.values(zdNextVictim.equip).filter((c): c is Card => !!c)]
            askPickCard(state, targetGeneral, 'zhaoyun_zhaduo_pick', '诈夺',
                `选择获得【${getGeneralName(zdNextVictim)}】的一张牌`, {
                    count: 1, minCount: 1, mode: 'gain',
                    candidateCardIds: zdNextPool.map(c => c.id),
                    extra: {
                        zhaoyun_zhaduo_pick_target: zdNextIdx,
                        zhaoyun_zhaduo_pick_remaining: zdRemaining.filter((i) => i !== zdNextIdx),
                        zhaoyun_zhaduo_pick_all: zdAll,
                    },
                    immediate: true,
                })
            return
        }
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_CHOOSE_TARGET,
            targetGeneralIndex: state.generals.indexOf(targetGeneral),
            context: {
                skillId: 'zhaoyun_zhaduo_slash', skillName: '诈夺',
                description: '选择一名角色：视为对其使用一张【杀】，另一名角色视为对你使用一张【决斗】',
                candidateIndices: zdAll,
                maxPicks: 1,
            },
        })
        return
    }
    // 界马超【铁骑】：目标自行决定是否弃置同花色牌，弃了才能用【闪】
    if (ctx.skillId === 'machao_jie_tieqi_keep') {
        state.pendingResponseQueue.shift()
        const machao_jie_tieqi_keep_suit = ctx.machao_jie_tieqi_keep_suit as CardSuit
        const keepCard = action === 'decline'
            ? undefined
            : targetGeneral.hand.find((c) => c.id === ids[0] && c.suit === machao_jie_tieqi_keep_suit)
        if (keepCard) {
            targetGeneral.hand.splice(targetGeneral.hand.indexOf(keepCard), 1)
            enterDiscardPile(state, keepCard)
            maybeZongxuan(state, targetGeneral, [keepCard])
            addLog(state, `【${getGeneralName(targetGeneral)}】弃置${cardFullName(keepCard)}，抵消【铁骑】`)
            return
        }
        const tieqiDodgeIdx = state.pendingResponseQueue.findIndex(
            (p) => p.type === ResponseType.DODGE
                && p.targetGeneralIndex === state.generals.indexOf(targetGeneral))
        if (tieqiDodgeIdx >= 0) state.pendingResponseQueue.splice(tieqiDodgeIdx, 1)
        addLog(state, `【${getGeneralName(targetGeneral)}】未弃置${suitSymbol(machao_jie_tieqi_keep_suit)}牌，不能使用【闪】`)
        const tieqiAttacker = state.generals[(ctx.attackerGeneralIndex as number) ?? -1]
        if (tieqiAttacker) {
            const tieqiDmg = calcKillDamage(state, tieqiAttacker, targetGeneral)
            dealDamage(state, tieqiAttacker, targetGeneral, tieqiDmg, ctx.attackCardId as string,
                slashDamageOpts(tieqiAttacker, undefined, false, state))
        }
        return
    }
    // 强识（界张松）：从观看的手牌中展示一张（不属于失去牌，不记入奋激）
    if (ctx.skillId === 'zhangsong_qiangshi') {
        state.pendingResponseQueue.shift()
        const qsVictim = state.generals[(ctx.zhangsong_qiangshi_victimIndex as number) ?? -1]
        if (!qsVictim?.alive || qsVictim.hand.length === 0) return
        const qsShown = qsVictim.hand.find(c => c.id === ids[0])
            ?? qsVictim.hand[randomInt(qsVictim.hand.length)]
        targetGeneral.qiangshiCategory = qsShown.category
        markDaili(state, qsVictim, [qsShown])
        addLog(state, `【${getGeneralName(targetGeneral)}】【强识】观看【${getGeneralName(qsVictim)}】的手牌并展示${cardFullName(qsShown)}，本阶段使用${cardCategoryLabel(qsShown.category)}后摸一张牌`)
        return
    }
    // 雪恨（关银屏）：展示的牌只能当不计入次数限制的【杀】使用或打出
    if (ctx.skillId === 'guanyinping_xuehen') {
        state.pendingResponseQueue.shift()
        if (action === 'decline' || ids.length === 0) return
        const xhMax = Math.max(1, (ctx.count as number) ?? 1)
        const xhPicked = ids
            .filter(id => targetGeneral.hand.some(c => c.id === id))
            .slice(0, xhMax)
        if (xhPicked.length === 0) return
        const xhShown: Card[] = []
        for (const id of xhPicked) {
            const c = targetGeneral.hand.find(x => x.id === id)
            if (!c) continue
            if (!c.originalName) {
                c.originalName = c.name
                c.originalCategory = c.category
                c.originalTrickType = c.trickType
            }
            c.name = BasicCardName.ATTACK
            c.category = CardCategory.BASIC
            c.trickType = undefined
            c.noAttackLimit = true
            xhShown.push(c)
        }
        targetGeneral.xuehenCardIds = xhShown.map(c => c.id)
        addLog(state, `【${getGeneralName(targetGeneral)}】【雪恨】展示${xhShown.map(c => cardFullName(c)).join('、')}，这些牌只能当不计入次数限制的【杀】使用或打出`)
        return
    }

    // 享乐（界刘禅）：使用者选择弃置一张基本牌，或令此【杀】对其无效
    if (ctx.skillId === 'liushan_jie_xiangle_discard') {
        const xlTarget = state.generals[(ctx.liushan_jie_targetIndex as number) ?? -1]
        if (!xlTarget) { state.pendingResponseQueue.shift(); return }
        if (action !== 'decline') {
            const xlPick = targetGeneral.hand.find(c => ids.includes(c.id) && c.category === CardCategory.BASIC)
            if (!xlPick) return { error: '请选择一张基本牌' }
            state.pendingResponseQueue.shift()
            const xlRemoved = removeCardFromHandOrEquip(state, targetGeneral, xlPick.id)
            if (xlRemoved && 'error' in xlRemoved) return xlRemoved
            addLog(state, `【${getGeneralName(xlTarget)}】【享乐】：【${getGeneralName(targetGeneral)}】弃置${cardFullName(xlPick)}`)
            return
        }
        state.pendingResponseQueue.shift()
        const xlCard = (ctx.attackCard as Card | undefined)
            ?? state.discard.find(c => c.id === String(ctx.attackCardId ?? ''))
        // 令此【杀】对刘禅无效：撤掉该目标的出【闪】询问并结束其结算
        const xlDodgeIdx = state.pendingResponseQueue.findIndex(p => p.type === ResponseType.DODGE
            && p.targetGeneralIndex === (ctx.liushan_jie_targetIndex as number)
            && ((pendingCtx(p).attackCard as Card | undefined)?.id ?? pendingCtx(p).attackCardId) === xlCard?.id)
        if (xlDodgeIdx >= 0) state.pendingResponseQueue.splice(xlDodgeIdx, 1)
        addLog(state, `【${getGeneralName(xlTarget)}】【享乐】：【${getGeneralName(targetGeneral)}】令此【杀】对其无效`)
        if (xlCard) noteSlashTargetResolved(state, xlCard)
        return
    }

    // 由该角色自己选牌弃置/交出：属于主动失去手牌，奋激不触发
    if (ids.length > 0) noteFenjiActiveLoss(state, targetGeneral, ids.length)

    // 坚白②（族陆郁生）：把选中的牌交给已指定的角色，然后摸X张（X为该牌本回合被保留的次数）
    if (ctx.skillId === 'luyusheng_zu_jianbai_end_card') {
        state.pendingResponseQueue.shift()
        const jbRecipient = state.generals[(ctx.luyusheng_zu_jianbai_recipientIndex as number) ?? -1]
        // 坚白的交付是锁定项：没选牌（放弃/负载缺失）时按保留次数优先、价值最低的顺序补一张
        const jbPickedId = ids[0] ?? [...targetGeneral.hand]
            .sort((a, b) => ((targetGeneral.jianbaiKept?.[b.id] ?? 0) - (targetGeneral.jianbaiKept?.[a.id] ?? 0))
                || (cardKeepValue(a) - cardKeepValue(b)))[0]?.id
        const jbGift = targetGeneral.hand.find((c) => c.id === jbPickedId)
        if (!jbRecipient?.alive || !jbGift) return
        // X 为此牌本回合被保留的次数：从未保留过就是 0，不能按 1 保底
        const jbTimes = (targetGeneral.jianbaiKept ?? {})[jbGift.id] ?? 0
        targetGeneral.hand.splice(targetGeneral.hand.indexOf(jbGift), 1)
        jbRecipient.hand.push(jbGift)
        const jbDrawn = jbTimes > 0 ? drawForGeneral(state, targetGeneral, jbTimes) : []
        targetGeneral.hand.push(...jbDrawn)
        addLog(state, `【${getGeneralName(targetGeneral)}】【坚白】将${cardFullName(jbGift)}交给【${getGeneralName(jbRecipient)}】，摸${jbDrawn.length}张牌`)
        return
    }

    // 捷悟（族杨修）：展示目标的一张手牌（展示哪张由玩家选）
    if (ctx.skillId === 'yangxiu_zu_jiewu_show') {
        state.pendingResponseQueue.shift()
        settleJiewuShow(state, targetGeneral, (ctx.yangxiu_zu_jiewu_victimIndex as number) ?? -1,
            ids[0] ?? '', ctx.yangxiu_zu_jiewu_cardSuit as string | undefined)
        return
    }

    // 捷悟②（族杨修）：把选中的牌置于牌堆顶
    if (ctx.skillId === 'yangxiu_zu_jiewu_top') {
        state.pendingResponseQueue.shift()
        settleJiewuTop(state, targetGeneral, (ctx.yangxiu_zu_jiewu_top_richIndex as number) ?? -1, ids[0] ?? '')
        return
    }

    // 崇信（羊祜）：目标重铸一张牌
    if (ctx.skillId === 'yanghu_chongxin_recast') {
        state.pendingResponseQueue.shift()
        if (action === 'decline' || ids.length === 0) return
        if (!findCardInHandOrEquip(targetGeneral, ids[0])) return { error: '找不到该牌' }
        recastYanghuCard(state, targetGeneral, ids[0])
        return
    }

    // 死谏（势田丰）：使用下一张牌后须弃置一张牌
    if (ctx.skillId === 'tianfeng_shi_sijian_discard') {
        state.pendingResponseQueue.shift()
        if (action === 'decline' || ids.length === 0) return
        const sjPicked = findCardInHandOrEquip(targetGeneral, ids[0])
        if (!sjPicked) return { error: '找不到该牌' }
        const sjRemoved = removeCardFromHandOrEquip(state, targetGeneral, sjPicked.id)
        if ('error' in sjRemoved) return sjRemoved
        addLog(state, `【${getGeneralName(targetGeneral)}】【死谏】弃置${cardFullName(sjPicked)}`)
        return
    }

    // 三陈（杜预）：目标弃置三张手牌，类别均不同则摸一张并令杜预本阶段次数上限+1
    if (ctx.skillId === 'duyu_sanchen_discard') {
        const scOwner = state.generals[(ctx.duyu_sanchen_ownerIndex as number) ?? -1]
        state.pendingResponseQueue.shift()
        const picked: Card[] = []
        if (action !== 'decline') {
            for (const id of ids) {
                if (picked.length >= 3) break
                if (!findCardInHandOrEquip(targetGeneral, id)) continue
                const removed = removeCardFromHandOrEquip(state, targetGeneral, id)
                if ('error' in removed) continue
                picked.push(removed)
            }
        }
        // 弃置是强制项：放弃或选择不足时，按保留价值从手牌/装备区自动补足
        if (picked.length < 3) {
            const rest = handAndEquipOf(targetGeneral)
                .filter(c => !picked.some(p => p.id === c.id))
                .sort((a, b) => cardKeepValue(a) - cardKeepValue(b))
            for (const c of rest) {
                if (picked.length >= 3) break
                const removed = removeCardFromHandOrEquip(state, targetGeneral, c.id)
                if ('error' in removed) continue
                picked.push(removed)
            }
        }
        if (picked.length === 0) return
        const scName = getGeneralName(targetGeneral)
        addLog(state, `【${scName}】【三陈】弃置${picked.map(c => cardFullName(c)).join('、')}`)
        const distinct = new Set(picked.map(c => c.category)).size === picked.length
        if (!distinct || !scOwner?.alive) return
        const scDrawn = drawForGeneral(state, targetGeneral, 1)
        targetGeneral.hand.push(...scDrawn)
        resetSanchenPhase(state, scOwner)
        // “本技能视为未发动”：把这次发动退回去（上限仍是本阶段一次），而不是加上限
        scOwner.sanchenUsed = Math.max(0, (scOwner.sanchenUsed ?? 0) - 1)
        scOwner.sanchenBonus = 0
        const scTargetIdx = state.generals.indexOf(targetGeneral)
        scOwner.sanchenForbidden = [...(scOwner.sanchenForbidden ?? []), scTargetIdx]
        addLog(state, `【${scName}】弃置的牌类别均不同，摸${scDrawn.length}张牌；【${getGeneralName(scOwner)}】【三陈】视为未发动且本阶段不能再选择【${scName}】`)
        return
    }

    // 追命（转马超）：目标弃置一张牌后展示其一张牌
    if (ctx.skillId === 'machao_shan_zhuiming_discard') {
        const zmVictim = state.generals[(ctx.machao_shan_zhuiming_targetIndex as number) ?? -1]
        const zmOwner = state.generals[(ctx.machao_shan_zhuiming_ownerIndex as number) ?? -1]
        const zmCard = zmVictim?.alive && ids.length > 0
            ? findCardInHandOrEquip(zmVictim, ids[0])
            : undefined
        if (zmVictim?.alive && ids.length > 0 && !zmCard) return { error: '找不到该牌' }
        // shift 必须先于弃牌：弃掉最后一张手牌会经 triggerLianying 触发【死谏】
        // 之类的询问并 unshift 到队首，此时再 shift 删掉的是那条新询问，
        // 本 pending 留在队首，同一个响应会被反复执行。
        state.pendingResponseQueue.shift()
        if (zmCard && zmVictim) {
            // removeCardFromHandOrEquip 已经把这张牌放进弃牌堆，不能再 push 一次：
            // 同一个 id 在弃牌堆出现两次后，任何“从弃牌堆取回该牌”的技能都会
            // 造出重复手牌，弃牌时被判非法而卡死。
            const zmRemoved = removeCardFromHandOrEquip(state, zmVictim, zmCard.id)
            if ('error' in zmRemoved) return zmRemoved
            addLog(state, `【${getGeneralName(zmVictim)}】【追命】弃置${cardFullName(zmCard)}`)
        }
        if (zmVictim?.alive) {
            resolveZhuimingReveal(state, zmOwner, zmVictim, {
                machao_shan_zhuiming_targetIndex: ctx.machao_shan_zhuiming_targetIndex as number,
                machao_shan_zhuiming_cardId: ctx.machao_shan_zhuiming_cardId as string,
                machao_shan_zhuiming_color: ctx.machao_shan_zhuiming_color as string,
            })
        }
        return
    }

    // 却敌（文鸯）：弃置一张基本牌，令此牌造成的伤害+1
    if (ctx.skillId === 'wenyang_quedi_discard') {
        state.pendingResponseQueue.shift()
        if (action === 'decline') {
            addLog(state, `【${getGeneralName(targetGeneral)}】放弃弃置基本牌，【却敌】的伤害加成未生效`)
            return
        }
        const picked = targetGeneral.hand.find(c => c.id === ids[0]
            && c.category === CardCategory.BASIC)
        if (!picked) return { error: '请选择一张基本牌' }
        targetGeneral.hand.splice(targetGeneral.hand.indexOf(picked), 1)
        enterDiscardPile(state, picked)
        targetGeneral.quediBonusCardId = ctx.wenyang_quedi_cardId as string
        addLog(state, `【${getGeneralName(targetGeneral)}】发动【却敌】，弃置${cardFullName(picked)}，令此牌造成的伤害+1`)
        if (ctx.wenyang_quedi_both) {
            targetGeneral.maxHp = Math.max(0, targetGeneral.maxHp - 1)
            if (targetGeneral.hp > targetGeneral.maxHp) targetGeneral.hp = targetGeneral.maxHp
            addLog(state, `【${getGeneralName(targetGeneral)}】因【却敌】减1点体力上限（体力上限 ${targetGeneral.maxHp}）`)
        }
        return
    }

    // 矜谨（SP秦朗）：伤害来源自己决定弃几张（0..X），弃完由秦朗摸剩余张数
    if (ctx.skillId === 'qinlang_sp_jinjin_pick') {
        state.pendingResponseQueue.shift()
        const jjOwner = state.generals[(ctx.jinjinPickOwnerIndex as number) ?? -1]
        const jjMax = Math.max(0, Number(ctx.qinlang_sp_jinjin_handLimitGap ?? 0))
        let jjDiscarded = 0
        if (action !== 'decline') {
            for (const id of ids) {
                if (jjDiscarded >= jjMax) break
                const removed = removeCardFromHandOrEquip(state, targetGeneral, id)
                if ('error' in removed) return removed
                // 移除函数已入弃牌堆，重复 push 会让同一张牌在牌堆里出现两份
                jjDiscarded++
            }
        }
        const jjY = Math.max(0, jjMax - jjDiscarded)
        if (jjOwner?.alive && jjY > 0) {
            const jjDrawn = drawForGeneral(state, jjOwner, jjY)
            jjOwner.hand.push(...jjDrawn)
        }
        addLog(state, `【${getGeneralName(targetGeneral)}】【矜谨】弃置${jjDiscarded}张牌，【${getGeneralName(jjOwner ?? targetGeneral)}】摸${jjY}张牌`)
        return
    }

    // 生息（蒋琬-竞）：弃置目标X张牌，然后其回复1点体力
    if (ctx.skillId === 'jiangwan_jing_shengxi') {
        state.pendingResponseQueue.shift()
        const victim = state.generals[(ctx.jiangwan_jing_shengxi_targetIndex as number) ?? -1]
        const need = (ctx.count as number) ?? 0
        if (!victim?.alive || need <= 0) {
            advanceTurnGuarded(state)
            return
        }
        const picked: Card[] = []
        for (const id of ids) {
            if (picked.length >= need) break
            if (!findCardInHandOrEquip(victim, id)) return { error: '选择的牌不在目标区域内' }
            const removed = detachCardFromHandOrEquip(state, victim, id)
            if ('error' in removed) return removed
            picked.push(removed)
        }
        if (picked.length !== need) return { error: `请选择${need}张牌` }
        enterDiscardPile(state, ...picked)
        recoverHp(state, victim, 1)
        addLog(state, `【${getGeneralName(targetGeneral)}】发动【生息】，弃置【${getGeneralName(victim)}】${picked.length}张牌，其回复1点体力`)
        advanceTurnGuarded(state)
        return
    }

    // 拼点：发起者与对方各自选择拼点牌（修备生效时须用装备区的牌）
    if (ctx.skillId === 'pindian_pick') {
        const pin = state.pindian
        if (!pin) {
            state.pendingResponseQueue.shift()
            return
        }
        const pickCard = action === 'decline'
            ? undefined
            : (ids.length > 0 ? findCardInHandOrEquip(targetGeneral, ids[0]) : undefined)
        if (!pickCard) return { error: '请选择一张牌拼点' }
        const pickEquips = equipCardsOf(targetGeneral)
        if (pin.extra?.xiubei === true && pickEquips.length > 0
            && !pickEquips.some(c => c.id === pickCard.id)) {
            return { error: '【修备】：须用装备区的牌拼点' }
        }
        // 拼点牌必须离开手牌/装备区：resolvePindian 会把它放进弃牌堆，
        // 若仍留在手里，同一个 id 会同时存在于手牌与弃牌堆，
        // 之后任何“从弃牌堆取回该牌”的技能都会造出重复手牌，弃牌时被判非法而卡死。
        // shift 必须先于 detach：拿走最后一张手牌会经 triggerLianying 触发
        // 【死谏】之类的询问并 unshift 到队首，此时再 shift 删掉的是那条新询问，
        // 本 pending 留在队首被反复执行。
        state.pendingResponseQueue.shift()
        const detached = detachCardFromHandOrEquip(state, targetGeneral, pickCard.id)
        if ('error' in detached) return { error: detached.error }
        const pinCard = detached
        if (pin.stage === 'initiator') {
            pin.stage = 'opponent'
            pin.sunqian_shuomeng_firstCard = pinCard
            const pinOpp = state.generals[pin.opponentIndex]
            const oppPool = pinOpp?.alive ? pindianPoolOf(state, pinOpp) : []
            if (!pinOpp?.alive || oppPool.length === 0) {
                resolvePindian(state, pinCard, undefined)
                return
            }
            const oppUseEquip = pin.extra?.xiubei === true && equipCardsOf(pinOpp).length > 0
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_PICK_CARD,
                targetGeneralIndex: pin.opponentIndex,
                context: {
                    skillId: 'pindian_pick', skillName: pin.skillName,
                    mode: 'show', count: 1,
                    description: `选择一张${oppUseEquip ? '装备区的牌' : '手牌'}拼点（${pin.skillName}）`,
                    candidateCardIds: oppPool.map(c => c.id),
                },
            })
            return
        }
        resolvePindian(state, pin.sunqian_shuomeng_firstCard ?? pinCard, pinCard)
        return
    }

    // 晖云（胡班）：目标自行决定是否使用展示牌/一张手牌
    if (ctx.skillId === 'huban_huiyun_use') {
        state.pendingResponseQueue.shift()
        const hyOwner = state.generals[ctx.huban_huiyun_ownerIndex as number]
        const hyPicked = action === 'decline'
            ? undefined
            : targetGeneral.hand.find(c => c.id === ids[0])
        if (hyPicked) {
            if (huiyunCardNeedsTarget(hyPicked)) {
                const hyLegal = cardLegalTargets(state, targetGeneral, hyPicked)
                    .filter(i => !!state.generals[i]?.alive)
                if (hyLegal.length > 0) {
                    // 需要选目标的牌：交给使用者本人的人工选目标窗口，选完后再使用并重铸
                    state.pendingResponseQueue.unshift({
                        type: ResponseType.SKILL_CHOOSE_TARGET,
                        targetGeneralIndex: indexOfGeneral(state, targetGeneral),
                        context: {
                            skillId: 'huban_huiyun_use_target', skillName: '晖云',
                            description: `【晖云】选择${cardFullName(hyPicked)}的目标`,
                            candidateIndices: hyLegal,
                            huban_huiyun_use_card: hyPicked.id,
                            huban_huiyun_ownerIndex: ctx.huban_huiyun_ownerIndex,
                            huban_huiyun_shownCardId: ctx.huban_huiyun_shownCardId,
                            huban_huiyun_use_recastShown: ctx.huban_huiyun_use_recastShown,
                            huban_huiyun_recastAll: ctx.huban_huiyun_recastAll,
                        },
                    })
                    return
                }
            } else {
                const hyOrders = huiyunAutoTargetOrders(state, targetGeneral, hyPicked)
                for (const hyTargets of hyOrders) {
                    const hi = targetGeneral.hand.findIndex(c => c.id === hyPicked.id)
                    if (hi < 0) break
                    const outcome = dispatchCardUse(state, targetGeneral, hyPicked, hi, hyTargets)
                    if (!outcome || !('error' in outcome)) {
                        addLog(state, `【${getGeneralName(targetGeneral)}】【晖云】使用了${cardFullName(hyPicked)}`)
                        break
                    }
                }
            }
        }
        finishHuiyunRecast(state, hyOwner, targetGeneral, ctx)
        return
    }

    // 慨公（骥李典）：选中手牌与牌堆底等量张牌交换
    if (ctx.skillId === 'lidian_ji_kaigong_pick') {
        state.pendingResponseQueue.shift()
        if (action === 'decline') return
        const kgPicked = ids
            .map(id => targetGeneral.hand.find(c => c.id === id))
            .filter((c): c is Card => !!c)
            .slice(0, 2)
        if (kgPicked.length === 0) return
        markDaili(state, targetGeneral, kgPicked)
        applyKaigongSwap(state, targetGeneral, targetGeneral, kgPicked, true)
        return
    }

    // 良姻②（界周妃）：被指定的角色自行选择弃置一张手牌
    if (ctx.skillId === 'zhoufei_liangyin_discard') {
        const ownerIdx = ctx.zhoufei_liangyin_ownerIndex as number | undefined
        const owner = ownerIdx === undefined ? undefined : state.generals[ownerIdx]
        const id = ids[0]
        if (!id) return { error: '请选择一张手牌弃置' }
        state.pendingResponseQueue.shift()
        const detached = detachCardFromHandOrEquip(state, targetGeneral, id)
        if ('error' in detached) return detached
        discardCardsOf(state, targetGeneral, [detached])
        addLog(state, `【${getGeneralName(owner ?? targetGeneral)}】【良姻】令【${getGeneralName(targetGeneral)}】弃置${cardFullName(detached)}`)
        owner?.skillsUsedThisTurn.push('zhoufei_liangyin_in')
        return
    }

    // 箜声（界周妃）：将「当前回合角色」（zhoufei_kongsheng_holderIndex）的若干张牌扣置于其武将牌上
    if (ctx.skillId === 'zhoufei_kongsheng') {
        if (action !== 'decline' && ids.length === 0) return { error: '【箜声】请至少选择一张牌扣置' }
        state.pendingResponseQueue.shift()
        const pickerIdx = indexOfGeneral(state, targetGeneral)
        const holderIdx = (ctx.zhoufei_kongsheng_holderIndex as number | undefined) ?? pickerIdx
        const holder = state.generals[holderIdx]
        const resume = (ctx.zhoufei_kongsheng_resume as string | undefined) ?? 'prep'
        const cands = (ctx.candidateCardIds as string[] | undefined) ?? []
        const placed: Card[] = []
        if (action !== 'decline' && holder) {
            for (const id of ids) {
                if (cands.length > 0 && !cands.includes(id)) continue
                const r = detachCardFromHandOrEquip(state, holder, id)
                if (!('error' in r)) placed.push(r)
            }
        }
        if (placed.length > 0 && holder) {
            holder.generalPile = [...(holder.generalPile ?? []), ...placed]
            holder.kongshengCardIds = [...(holder.kongshengCardIds ?? []), ...placed.map(c => c.id)]
            holder.kongshengOwnerIndex = pickerIdx
            holder.kongshengActive = true
            triggerLiangyin(state, 'out')
            addLog(state, `【${getGeneralName(targetGeneral)}】发动【箜声】，将【${getGeneralName(holder)}】的${placed.length}张牌扣置于其武将牌上`)
        } else {
            addLog(state, `【${getGeneralName(targetGeneral)}】放弃发动【箜声】`)
        }
        if (resume === 'prep') continueFromPrepPhase(state)
        return
    }

    // 纵玄（界虞翻）：把因弃置进入弃牌堆的牌置于牌堆顶
    if (ctx.skillId === 'yufan_zongxuan' || ctx.skillId === 'yufan_jie_zongxuan') {
        if (action !== 'decline' && ids.length === 0) return { error: '【纵玄】请至少选择一张牌置于牌堆顶' }
        state.pendingResponseQueue.shift()
        const toTop: Card[] = []
        const centralIds = new Set(getCentralCards(state).map((c) => c.id))
        if (action !== 'decline') {
            for (const id of ids) {
                const di = state.discard.findIndex((c) => c.id === id && centralIds.has(c.id))
                if (di < 0) continue
                const moved = state.discard.splice(di, 1)[0]
                clearCentralMark(moved)
                toTop.push(moved)
            }
        }
        if (toTop.length > 0) {
            // 先选的牌放在牌堆最上方
            for (const c of [...toTop].reverse()) state.deck.unshift(c)
            addLog(state, `【${getGeneralName(targetGeneral)}】发动【纵玄】，将${toTop.length}张牌置于牌堆顶`)
        } else {
            addLog(state, `【${getGeneralName(targetGeneral)}】放弃发动【纵玄】`)
        }
        // 弃牌阶段的回合在纵玄询问处停住，结算完在这里收尾
        if (state.turnPhase === TurnPhase.DISCARD && state.pendingResponseQueue.length === 0) {
            const discarder = getActiveGeneral(state)
            if (discarder && discarder.hand.length <= getHandLimit(discarder, state.generals)) finishTurn(state)
        }
        return
    }

    // 安恤（界步练师）：逐人从候选区域人工选一张牌（不含判定区；自己仅装备区）
    if (ctx.skillId === 'bulianshi_anxu_pick') {
        const axTargets = (ctx.bulianshi_anxu_pick_targets as number[] | undefined) ?? []
        const axStage = Number(ctx.bulianshi_anxu_pick_stage ?? 0)
        const axVictimIdx = axTargets[axStage]
        const axVictim = axVictimIdx !== undefined ? state.generals[axVictimIdx] : undefined
        const axCandidates = axVictim && axVictim.alive ? bulianshiAnxuCandidates(targetGeneral, axVictim) : []
        const axPickId = ids[0]
        if (!axVictim || !axPickId || !axCandidates.some(c => c.id === axPickId)) {
            return { error: '请选择目标区域内的一张合法牌' }
        }
        state.pendingResponseQueue.shift()
        let axCard: Card | undefined
        const axHi = axVictim.hand.findIndex(c => c.id === axPickId)
        if (axHi >= 0 && axVictim !== targetGeneral) {
            axCard = axVictim.hand.splice(axHi, 1)[0]
        } else {
            for (const slot of Object.values(EquipSlot)) {
                if (axVictim.equip[slot]?.id === axPickId) {
                    axCard = clearEquipSlot(state, axVictim, slot)
                    break
                }
            }
        }
        if (!axCard) return { error: '目标区域没有此牌' }
        targetGeneral.hand.push(axCard)
        const axGained = [...((ctx.bulianshi_anxu_pick_gained as string[] | undefined) ?? []), axCard.id]
        addLog(state, `【${getGeneralName(targetGeneral)}】【安恤】获得【${getGeneralName(axVictim)}】的${cardFullName(axCard)}`)
        if (axStage === 0) {
            const axNextIdx = axTargets[1]
            const axNext = axNextIdx !== undefined ? state.generals[axNextIdx] : undefined
            const axNextPool = axNext?.alive ? bulianshiAnxuCandidates(targetGeneral, axNext) : []
            if (!axNext || axNextPool.length === 0) {
                // 第二目标已无可获得牌：按实际拿到的牌继续结算交给
                const axPoolLeft = axTargets.map((i) => state.generals[i]).filter((g): g is GeneralInstance => !!g?.alive)
                const axReceiver = [...axPoolLeft].sort((a, b) => a.hand.length - b.hand.length)[0]
                if (!axReceiver) return
                state.pendingResponseQueue.push({
                    type: ResponseType.SKILL_PICK_CARD,
                    targetGeneralIndex: state.generals.indexOf(targetGeneral),
                    context: {
                        skillId: 'bulianshi_anxu_give', skillName: '安恤',
                        description: `展示一张牌交给【${getGeneralName(axReceiver)}】`,
                        count: 1, exactCount: true, mandatory: true,
                        candidateCardIds: axGained,
                        bulianshi_anxu_receiverIndex: state.generals.indexOf(axReceiver),
                    },
                })
                return
            }
            state.pendingResponseQueue.push({
                type: ResponseType.SKILL_PICK_CARD,
                targetGeneralIndex: state.generals.indexOf(targetGeneral),
                context: {
                    skillId: 'bulianshi_anxu_pick', skillName: '安恤',
                    description: `选择获得【${getGeneralName(axNext)}】的一张牌`,
                    count: 1, exactCount: true, mandatory: true,
                    candidateCardIds: axNextPool.map(c => c.id),
                    bulianshi_anxu_pick_targets: axTargets,
                    bulianshi_anxu_pick_stage: 1,
                    bulianshi_anxu_pick_gained: axGained,
                },
            })
            return
        }
        const axPoolLeft = axTargets.map((i) => state.generals[i]).filter((g): g is GeneralInstance => !!g?.alive)
        if (axPoolLeft.length < 2) return
        const axReceiver = [...axPoolLeft].sort((a, b) => a.hand.length - b.hand.length)[0]
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_PICK_CARD,
            targetGeneralIndex: state.generals.indexOf(targetGeneral),
            context: {
                skillId: 'bulianshi_anxu_give', skillName: '安恤',
                description: `展示一张牌交给【${getGeneralName(axReceiver)}】`,
                count: 1, exactCount: true, mandatory: true,
                candidateCardIds: axGained,
                bulianshi_anxu_receiverIndex: state.generals.indexOf(axReceiver),
            },
        })
        return
    }

    // 安恤（界步练师）：展示获得的一张牌交给手牌较少者；非黑桃则再摸一张
    if (ctx.skillId === 'bulianshi_anxu_give') {
        state.pendingResponseQueue.shift()
        if (action === 'decline') return
        const axGive = targetGeneral.hand.find((c) => c.id === ids[0])
        if (!axGive) return { error: '请选择一张获得的牌' }
        targetGeneral.hand.splice(targetGeneral.hand.indexOf(axGive), 1)
        const axReceiver = state.generals[(ctx.bulianshi_anxu_receiverIndex as number) ?? -1]
        if (!axReceiver?.alive) {
            enterDiscardPile(state, axGive)
            return
        }
        axReceiver.hand.push(axGive)
        addLog(state, `【${getGeneralName(targetGeneral)}】【安恤】展示${cardFullName(axGive)}，交给【${getGeneralName(axReceiver)}】`)
        if (axGive.suit !== CardSuit.SPADE) {
            const axDrawn = drawForGeneral(state, targetGeneral, 1)
            targetGeneral.hand.push(...axDrawn)
            if (axDrawn.length > 0) {
                addLog(state, `【${getGeneralName(targetGeneral)}】【安恤】摸${axDrawn.length}张牌`)
            }
        }
        return
    }

    // 节命（界荀彧）：将手牌弃置至 X 张
    // 智愚（荀攸 / 界荀攸）：伤害来源弃置一张手牌；界版若荀攸手牌颜色均相同，荀攸获得该牌且奇策次数上限+1
    if (ctx.skillId === 'xunyou_zhiyu' || ctx.skillId === 'xunyou_jie_zhiyu') {
        state.pendingResponseQueue.shift()
        if (action === 'decline' || ids.length === 0) return
        const zyPick = targetGeneral.hand.find((c) => c.id === ids[0])
        if (!zyPick) return { error: '手牌中没有此牌' }
        targetGeneral.hand.splice(targetGeneral.hand.indexOf(zyPick), 1)
        const zyOwner = state.generals[ctx.xunyou_zhiyu_ownerIndex as number]
        if (ctx.skillId === 'xunyou_jie_zhiyu' && ctx.xunyou_jie_zhiyu_allSame && zyOwner?.alive) {
            zyOwner.hand.push(zyPick)
            zyOwner.qiceBonusThisTurn = (zyOwner.qiceBonusThisTurn ?? 0) + 1
            addLog(state, `【${getGeneralName(zyOwner)}】【智愚】获得${cardFullName(zyPick)}，本回合【奇策】发动次数上限+1`)
        } else {
            enterDiscardPile(state, zyPick)
            addLog(state, `【${getGeneralName(targetGeneral)}】因【智愚】弃置${cardFullName(zyPick)}`)
        }
        return
    }

    // 好施（鲁肃）：把选定的牌交给手牌最少的角色，然后继续阶段
    if (ctx.skillId === 'lusu_haoshi_give') {
        state.pendingResponseQueue.shift()
        const hsReceiver = state.generals[ctx.lusu_jie_haoshi_receiverIndex as number]
        const hsNeed = Math.max(1, (ctx.count as number) ?? 1)
        const hsPicked = ids
            .filter(id => targetGeneral.hand.some(c => c.id === id))
            .slice(0, hsNeed)
        if (hsReceiver?.alive && hsPicked.length > 0) {
            for (const id of hsPicked) {
                const hi = targetGeneral.hand.findIndex(c => c.id === id)
                if (hi < 0) continue
                hsReceiver.hand.push(targetGeneral.hand.splice(hi, 1)[0])
            }
            addLog(state, `【${getGeneralName(targetGeneral)}】【好施】将${hsPicked.length}张牌交给【${getGeneralName(hsReceiver)}】`)
            // 界鲁肃：直到你的下个回合开始，其成为【杀】或普通锦囊牌的目标后可交给你一张手牌
            if (hasSkill(targetGeneral, 'lusu_jie_haoshi')) {
                targetGeneral.haoshiGuardReceiver = ctx.lusu_jie_haoshi_receiverIndex as number
            }
        }
        if (ctx.lusu_jie_haoshi_skipAction) {
            state.turnPhase = TurnPhase.DISCARD
            if (targetGeneral.hand.length <= targetGeneral.hp) finishTurn(state)
        } else {
            beginActionPhase(state, targetGeneral)
        }
        return
    }

    // 三恇（族荀谌）：交出的牌由目标自己挑选，选少了按保留价值补足下限
    if (ctx.skillId === 'xunchen_zu_sankuang_give') {
        const skOwner = state.generals[(ctx.xunchen_zu_sankuang_ownerIndex as number) ?? -1]
        const skTarget = state.generals[(ctx.xunchen_zu_sankuang_targetIndex as number) ?? -1]
        state.pendingResponseQueue.shift()
        if (!skOwner?.alive || !skTarget?.alive) return
        const skMin = Math.max(0, (ctx.xunchen_zu_sankuang_min as number) ?? 0)
        const skGiven: Card[] = []
        for (const id of ids) {
            const skCard = skTarget.hand.find(c => c.id === id)
            if (skCard && !skGiven.includes(skCard)) skGiven.push(skCard)
        }
        if (skGiven.length < skMin) {
            for (const c of [...skTarget.hand].sort((a, b) => cardKeepValue(a) - cardKeepValue(b))) {
                if (skGiven.length >= skMin) break
                if (!skGiven.includes(c)) skGiven.push(c)
            }
        }
        settleSankuang(state, skOwner, skTarget, skGiven, {
            x: (ctx.xunchen_zu_sankuang_givenCardCount as number) ?? skMin,
            cardId: ctx.xunchen_zu_sankuang_cardId as string | undefined,
            preHand: (ctx.xunchen_zu_sankuang_preHandCount as number) ?? skTarget.hand.length,
        })
        return
    }

    // 晏如（费祎）：弃置至少半数手牌；偶数形态在这里接着摸三张
    if (ctx.skillId === 'feiyi_yanru_discard') {
        const feiyi_yanru_min = Math.max(1, (ctx.feiyi_yanru_min as number) ?? 1)
        const yanruPicked = action === 'decline'
            ? []
            : ids.filter(id => targetGeneral.hand.some(c => c.id === id))
        if (yanruPicked.length < feiyi_yanru_min) return { error: `请至少弃置 ${feiyi_yanru_min} 张手牌` }
        state.pendingResponseQueue.shift()
        for (const id of yanruPicked) {
            const removed = removeCardFromHandOrEquip(state, targetGeneral, id)
            if ('error' in removed) return removed
        }
        addLog(state, `【${getGeneralName(targetGeneral)}】【晏如】弃置${yanruPicked.length}张手牌`)
        if (ctx.feiyi_yanru_drawAfter) {
            const drawn = drawCards(state, 3)
            targetGeneral.hand.push(...drawn)
            addLog(state, `【${getGeneralName(targetGeneral)}】【晏如】摸了${drawn.length}张牌`)
        }
        return
    }

    // 合击（吴景）：选择一张【杀】或【决斗】对原目标使用
    if (ctx.skillId === 'wujing_heji') {
        if (action === 'decline' || ids.length === 0) {
            state.pendingResponseQueue.shift()
            addLog(state, `【${getGeneralName(targetGeneral)}】放弃发动【合击】`)
            return
        }
        const hjTargetIdx = ctx.wujing_heji_targetIndex as number
        const hjTarget = state.generals[hjTargetIdx]
        if (!hjTarget?.alive) {
            state.pendingResponseQueue.shift()
            return
        }
        const hjCardIdx = targetGeneral.hand.findIndex(c => c.id === ids[0])
        if (hjCardIdx < 0) return { error: '找不到该牌' }
        const hjCard = targetGeneral.hand[hjCardIdx]
        if (!isCardUsableAsAttack(targetGeneral, hjCard) && !wanshaSpAllowsSlash(state, targetGeneral, hjCard) && hjCard.name !== TrickCardName.DUEL) {
            return { error: '请选择一张【杀】或【决斗】' }
        }
        state.pendingResponseQueue.shift()
        if (hjCard.name === TrickCardName.DUEL) {
            const hjOutcome = handleTrickCard(state, targetGeneral, hjCard, hjCardIdx, [hjTarget])
            if (hjOutcome && 'error' in hjOutcome) addLog(state, `【合击】${hjOutcome.error}`)
            return
        }
        ;hjCard.noRange = true
        ;hjCard.noAttackLimit = true
        const hjOutcome = handleBasicCard(state, targetGeneral, hjCard, hjCardIdx, [hjTarget])
        if (hjOutcome && 'error' in hjOutcome) {
            delete hjCard.noRange
            delete hjCard.noAttackLimit
            addLog(state, `【合击】${hjOutcome.error}`)
            return
        }
        // 若使用的牌不为转化牌，随机获得一张红色牌
        if (slashConvertSkill(targetGeneral, hjCard) === undefined) {
            const hjGained = gainRandomRedCardFromDeck(state, targetGeneral)
            if (hjGained) {
                addLog(state, `【${getGeneralName(targetGeneral)}】【合击】随机获得红色牌${cardFullName(hjGained)}`)
            }
        }
        return
    }

    if (ctx.skillId === 'xunyu_jieming') {
        // X 为目标角色的体力上限，至多 5
        const jmX = Math.min(targetGeneral.maxHp, 5)
        state.pendingResponseQueue.shift()
        const need = targetGeneral.hand.length - jmX
        if (action === 'decline' || need <= 0) return
        const picked = ids.filter(id => targetGeneral.hand.some(c => c.id === id))
        if (picked.length !== need) return { error: `请选择 ${need} 张手牌弃置` }
        for (const id of picked) {
            const removed = removeCardFromHandOrEquip(state, targetGeneral, id)
            if ('error' in removed) return removed
        }
        addLog(state, `【${getGeneralName(targetGeneral)}】因【节命】弃置${picked.length}张手牌`)
        return
    }

    // 慷忾（曹昂）：交给目标一张牌并展示
    if (ctx.skillId === 'caoang_kangkai' && action !== 'decline') {
        if (ids.length !== 1) return { error: '请选择一张牌' }
        const kkGift = findCardInHandOrEquip(targetGeneral, ids[0])
        if (!kkGift) return { error: '找不到该牌' }
        const kkTo = state.generals[ctx.caoang_kangkai_targetIndex as number]
        if (!kkTo?.alive) {
            // 慷忾是在【杀】指定目标后入队的，等到选牌时目标可能已经阵亡。
            // 这不是玩家选错牌，不该回 error：调用方补发的 decline 会多记一条
            // “强制跳过”告警，把真正的引擎缺陷淹掉。这里直接按取消结算。
            state.pendingResponseQueue.shift()
            addLog(state, `【${getGeneralName(targetGeneral)}】的【慷忾】因目标已阵亡而取消`)
            return
        }
        state.pendingResponseQueue.shift()
        const kkDetached = detachCardFromHandOrEquip(state, targetGeneral, kkGift.id)
        if ('error' in kkDetached) return kkDetached
        kkTo.hand.push(kkGift)
        addLog(state, `【${getGeneralName(targetGeneral)}】发动【慷忾】，将${cardFullName(kkGift)}交给【${getGeneralName(kkTo)}】并展示`)
        if (kkGift.category === CardCategory.EQUIPMENT) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: state.generals.indexOf(kkTo),
                context: {
                    skillId: 'caoang_kangkai_use', skillName: '慷忾',
                    description: `使用刚获得的${cardFullName(kkGift)}`,
                    caoang_kangkai_equipId: kkGift.id,
                },
            })
        }
        return
    }

    // 谏征（秦宓）：将一张手牌置于牌堆顶，取消此【杀】的所有目标
    if (ctx.skillId === 'qinmi_jianzheng' && action !== 'decline') {
        if (ids.length !== 1) return { error: '请选择一张手牌' }
        const jzCard = targetGeneral.hand.find(c => c.id === ids[0])
        if (!jzCard) return { error: '只能选择手牌' }
        state.pendingResponseQueue.shift()
        targetGeneral.hand.splice(targetGeneral.hand.indexOf(jzCard), 1)
        state.deck.unshift(jzCard)
        addLog(state, `【${getGeneralName(targetGeneral)}】发动【谏征】，将一张手牌置于牌堆顶，取消此【杀】的所有目标`)
        const jzAttackId = ctx.attackCardId as string
        state.pendingResponseQueue = state.pendingResponseQueue.filter(p => !(
            p.type === ResponseType.DODGE && pendingCtx(p).attackCard?.id === jzAttackId))
        const jzSlash = ctx.attackCard as Card | undefined
        const jzBlack = jzSlash?.suit === CardSuit.SPADE || jzSlash?.suit === CardSuit.CLUB
        const jzAtk = state.generals[ctx.qinmi_jianzheng_attackerIndex as number]
        if (jzSlash && !jzBlack && jzAtk?.alive) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.DODGE,
                targetGeneralIndex: state.generals.indexOf(targetGeneral),
                context: {
                    attackerGeneralIndex: state.generals.indexOf(jzAtk),
                    requiredDodges: 1, dodgesReceived: 0, attackCard: jzSlash,
                },
            })
            addLog(state, `【${getGeneralName(targetGeneral)}】因【谏征】成为此【杀】的目标`)
        }
        return
    }

    // 龙临（闪赵云）：弃一张牌令此【杀】无效，并可被对方视为【决斗】
    if (ctx.skillId === 'zhaoyun_shan_longlin' && action !== 'decline') {
        if (ids.length !== 1) return { error: '请选择一张牌' }
        const llCard = findCardInHandOrEquip(targetGeneral, ids[0])
        if (!llCard) return { error: '找不到该牌' }
        state.pendingResponseQueue.shift()
        const llDetached = detachCardFromHandOrEquip(state, targetGeneral, llCard.id)
        if ('error' in llDetached) return llDetached
        enterDiscardPile(state, llCard)
        addLog(state, `【${getGeneralName(targetGeneral)}】发动【龙临】，弃置${cardFullName(llCard)}令此【杀】无效`)
        const llAttackId = ctx.attackCardId as string
        state.pendingResponseQueue = state.pendingResponseQueue.filter(p => !(
            p.type === ResponseType.DODGE && pendingCtx(p).attackCard?.id === llAttackId))
        const llUser = state.generals[ctx.zhaoyun_shan_longlin_userIndex as number]
        if (llUser?.alive) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: state.generals.indexOf(llUser),
                context: {
                    skillId: 'zhaoyun_shan_longlin_duel', skillName: '龙临',
                    description: `视为对【${getGeneralName(targetGeneral)}】使用一张【决斗】`,
                    zhaoyun_shan_longlin_userIndex: state.generals.indexOf(llUser),
                },
            })
        }
        return
    }

    // 下书（阚泽）：目标展示任意张手牌
    if (ctx.skillId === 'kanze_xiashu_show') {
        const xsOwner = state.generals[ctx.kanze_xiashu_ownerIndex as number]
        const xsSelfIdx = state.generals.indexOf(targetGeneral)
        state.pendingResponseQueue.shift()
        const xsShown = action === 'decline'
            ? []
            : ids.filter(id => ((ctx.candidateCardIds as string[]) ?? []).includes(id))
        targetGeneral.kanze_xiashu_gain_shownIds = xsShown
        markDaili(state, targetGeneral, targetGeneral.hand.filter(c => xsShown.includes(c.id)))
        addLog(state, action === 'decline'
            ? `【${getGeneralName(targetGeneral)}】不展示手牌（下书）`
            : `【${getGeneralName(targetGeneral)}】展示了${xsShown.length}张手牌（下书）`)
        if (!xsOwner?.alive) return
        const xsRemaining = targetGeneral.hand.length
        const xsShowCount = xsShown.length
        const xsOptions = [
            ...(xsShowCount > 0 ? [{ action: 'shown', label: `获得其展示的${xsShowCount}张牌` }] : []),
            ...(xsRemaining > xsShowCount ? [{ action: 'hidden', label: `获得其未展示的${xsRemaining - xsShowCount}张牌` }] : []),
        ]
        if (xsOptions.length === 0) return
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(xsOwner),
            context: {
                skillId: 'kanze_xiashu_gain', skillName: '下书',
                description: '选择获得其展示的或未展示的手牌',
                options: xsOptions,
                kanze_xiashu_ownerIndex: state.generals.indexOf(xsOwner),
                kanze_xiashu_targetIndex: xsSelfIdx,
                kanze_xiashu_gain_shownIds: xsShown,
            },
        })
        return
    }

    // 飞扬（斗地主地主技）：弃2张手牌后，弃置判定区第一张牌
    if (ctx.skillId === 'doudizhu_feiyang') {
        // 放弃发动是合法结果：询问入队时手牌够两张，轮到响应时可能已被前面
        // 的结算用掉。若不在这里接住 decline，放弃负载会落到下面通用的
        // "须选择2张手牌" 校验上被拒，AI 只能强制跳过 pending 才能继续。
        if (action === 'decline' || ids.length === 0) {
            targetGeneral.skillsUsedThisTurn.push('doudizhu_feiyang')
            state.pendingResponseQueue.shift()
            addLog(state, `【${getGeneralName(targetGeneral)}】放弃发动【飞扬】`)
            continueTurnFromJudge(state, false, false, false)
            return
        }
        if (ids.length !== 2) return { error: '须选择2张手牌' }
        if (ids.some((id) => !targetGeneral.hand.some((c) => c.id === id))) {
            return { error: '只能弃置手牌' }
        }
        // shift 必须在弃牌之前：弃掉最后一张手牌会经 triggerLianying 触发
        // 【死谏】等询问并 unshift 到队首，此时再 shift 删掉的是那条新询问，
        // 飞扬自己的 pending 留在队首，下一轮重复同样流程就无限空转。
        state.pendingResponseQueue.shift()
        const fyRemoved: Card[] = []
        for (const id of ids) {
            const removed = removeCardFromHandOrEquip(state, targetGeneral, id)
            if ('error' in removed) return removed
            fyRemoved.push(removed)
        }
        const judgeCard = targetGeneral.judgeZone[0]
        if (judgeCard) {
            targetGeneral.judgeZone = targetGeneral.judgeZone.filter((c) => c.id !== judgeCard.id)
            enterDiscardPile(state, judgeCard)
        }
        targetGeneral.skillsUsedThisTurn.push('doudizhu_feiyang')
        addLog(state, `【${getGeneralName(targetGeneral)}】发动【飞扬】，弃置2张手牌`
            + (judgeCard ? `，并弃置判定区的${cardFullName(judgeCard)}` : ''))
        continueTurnFromJudge(state, false, false, false)
        return
    }
    // 飞扬（欢乐成双 4 号位限定技）：准备阶段，弃2张手牌后，弃置判定区第一张牌
    if (ctx.skillId === 'huanle_feiyang') {
        if (action === 'decline' || ids.length === 0) {
            state.pendingResponseQueue.shift()
            addLog(state, `【${getGeneralName(targetGeneral)}】放弃发动【飞扬】`)
            continueFromPrepPhase(state)
            return
        }
        if (ids.length !== 2) return { error: '须选择2张手牌' }
        if (ids.some((id) => !targetGeneral.hand.some((c) => c.id === id))) {
            return { error: '只能弃置手牌' }
        }
        // 与斗地主【飞扬】相同：先 shift 再弃牌，避免弃最后一张手牌触发连营等 unshift 后误删新询问
        state.pendingResponseQueue.shift()
        for (const id of ids) {
            const removed = removeCardFromHandOrEquip(state, targetGeneral, id)
            if ('error' in removed) return removed
        }
        const judgeCard = targetGeneral.judgeZone[0]
        if (judgeCard) {
            targetGeneral.judgeZone = targetGeneral.judgeZone.filter((c) => c.id !== judgeCard.id)
            enterDiscardPile(state, judgeCard)
        }
        targetGeneral.usedLimitedSkills.push('huanle_feiyang')
        addLog(state, `【${getGeneralName(targetGeneral)}】发动【飞扬】，弃置2张手牌`
            + (judgeCard ? `，并弃置判定区的${cardFullName(judgeCard)}` : ''))
        continueFromPrepPhase(state)
        return
    }
    // 鸿举（毌丘俭）：放弃替换也要直接觉醒（不再重复 startHongju 摸牌）
    if (action === 'decline' && ctx.skillId === 'guanqiujian_hongju') {
        state.pendingResponseQueue.shift()
        finishHongju(state, targetGeneral, [])
        return
    }
    // 清侧（毌丘俭）：放弃弃置场上的牌
    if (action === 'decline' && ctx.skillId === 'guanqiujian_qingce') {
        state.pendingResponseQueue.shift()
        addLog(state, `【${getGeneralName(targetGeneral)}】【清侧】未弃置场上的牌`)
        return
    }
    if (action === 'decline') {
        addLog(state, `【${getGeneralName(targetGeneral)}】放弃发动【${ctx.skillName}】`)
        state.pendingResponseQueue.shift()
        // 倾袭（界曹休）：弃牌是强制项，放弃选择时按“不弃牌”继续结算伤害
        if (ctx.skillId === 'caoxiu_jie_qingxi') {
            pushJieQingxiChoice(state, ctx.caoxiu_jie_qingxi_jieAttackerIndex as number,
                ctx.caoxiu_jie_qingxi_cardId as string,
                (ctx.caoxiu_jie_qingxi_targetIndices as number[]) ?? [ctx.caoxiu_jie_qingxi_jieTargetIndex as number],
                ((ctx.caoxiu_jie_qingxi_pos as number) ?? 0) + 1, !!ctx.caoxiu_jie_qingxi_dropWeapon)
            return
        }
        if (ctx.endPhase) advanceTurnGuarded(state)
        // 求援（界伏皇后）：拒绝交牌 → 其成为此牌的额外目标
        if (ctx.skillId === 'fuhuanghou_xuanqiu_give' && ctx.fuhuanghou_xuanqiu_resumeCtx) {
            addLog(state, `【${getGeneralName(targetGeneral)}】拒绝交牌，成为此牌的额外目标（求援）`)
            resumeXuanqiuUse(state, ctx.fuhuanghou_xuanqiu_resumeCtx, state.generals.indexOf(targetGeneral))
        }
        return
    }
    // 鸿举（毌丘俭）：替换手牌与“荣”（若干张 = 至少 1 张；不替换走 action=decline）
    if (ctx.skillId === 'guanqiujian_hongju') {
        const hjMax = (ctx.count as number) ?? 0
        if (ids.length === 0) return { error: '请选择至少一张手牌替换（不替换请选择放弃）' }
        if (ids.length > hjMax) return { error: `最多替换 ${hjMax} 张牌` }
        if (ids.some(id => !targetGeneral.hand.some(c => c.id === id))) {
            return { error: '手牌中没有指定的牌' }
        }
        state.pendingResponseQueue.shift()
        finishHongju(state, targetGeneral, ids)
        return
    }
    // ── 选牌响应 ──
    // 焚城（李儒）：须弃置至少 X 张牌，下家的 X 为其弃置数+1
    if (ctx.skillId === 'liru_fencheng_discard') {
        const fcNeed = Math.max(1, (ctx.liru_fencheng_need as number) ?? 1)
        if (ids.length < fcNeed) return { error: `须弃置至少 ${fcNeed} 张牌` }
        // shift 先于弃牌：弃掉最后一张手牌会经 triggerLianying 触发【死谏】
        // 之类的询问并 unshift 到队首，此时再 shift 删掉的是那条新询问。
        state.pendingResponseQueue.shift()
        const fcRemoved: Card[] = []
        for (const id of ids) {
            const detached = detachCardFromHandOrEquip(state, targetGeneral, id)
            if ('error' in detached) return detached
            fcRemoved.push(detached)
        }
        enterDiscardPile(state, ...fcRemoved)
        addLog(state, `【${getGeneralName(targetGeneral)}】【焚城】弃置了${fcRemoved.length}张牌`)
        pushFenchengStep(state, (ctx.liru_fencheng_order as number[]) ?? [],
            (ctx.liru_fencheng_pos as number) ?? 0, fcRemoved.length + 1,
            ctx.liru_fencheng_userIndex as number)
        return
    }
    // 兴学（孙休）：将一张牌置于牌堆顶
    if (ctx.skillId === 'sunxiu_xingxue') {
        const xxCard = targetGeneral.hand.find(c => ids.includes(c.id))
        if (!xxCard) return { error: '请选择一张手牌' }
        targetGeneral.hand.splice(targetGeneral.hand.indexOf(xxCard), 1)
        state.deck.unshift(xxCard)
        state.pendingResponseQueue.shift()
        addLog(state, `【${getGeneralName(targetGeneral)}】因【兴学】将${cardFullName(xxCard)}置于牌堆顶`)
        continueXingxue(state, ctx.sunxiu_xingxue_ownerIndex as number,
            (ctx.sunxiu_xingxue_picks as number[]) ?? [], (ctx.sunxiu_xingxue_pos as number) ?? 0)
        return
    }
    // 从谏（张绣）：交给一名其他目标角色一张牌，然后摸牌
    if (ctx.skillId === 'zhangxiu_congjian_give') {
        const cjReceiver = state.generals[ctx.zhangxiu_congjian_receiverIndex as number]
        const cjCard = targetGeneral.hand.find(c => ids.includes(c.id))
        if (!cjCard) {
            // 询问入队时还有手牌，轮到响应时已被前面的结算用掉：交不出牌是合法结果
            if (targetGeneral.hand.length > 0) return { error: '请选择一张手牌' }
            state.pendingResponseQueue.shift()
            addLog(state, `【${getGeneralName(targetGeneral)}】没有手牌，【从谏】无法交出牌`)
            return
        }
        if (!cjReceiver?.alive) return { error: '目标已阵亡' }
        targetGeneral.hand.splice(targetGeneral.hand.indexOf(cjCard), 1)
        cjReceiver.hand.push(cjCard)
        state.pendingResponseQueue.shift()
        const cjDraw = cjCard.category === CardCategory.EQUIPMENT ? 2 : 1
        const cjDrawn = drawForGeneral(state, targetGeneral, cjDraw)
        targetGeneral.hand.push(...cjDrawn)
        addLog(state, `【${getGeneralName(targetGeneral)}】发动【从谏】，将${cardFullName(cjCard)}交给【${getGeneralName(cjReceiver)}】，摸了${cjDrawn.length}张牌`)
        return
    }
    // ── 选牌响应 ──
    // 权计（界钟会）：当前回合角色将一张手牌置于钟会的武将牌上
    if (ctx.skillId === 'zhonghui_quanji') {
        const qjOwner = state.generals[ctx.zhonghui_quanji_ownerIndex as number]
        const qjCard = targetGeneral.hand.find(c => ids.includes(c.id))
        if (!qjCard) {
            // 询问入队时还有手牌，轮到响应时已被前面的结算用掉：放不出“权”是合法结果
            if (targetGeneral.hand.length > 0) return { error: '请选择一张手牌' }
            state.pendingResponseQueue.shift()
            addLog(state, `【${getGeneralName(targetGeneral)}】没有手牌，【权计】无法放置“权”`)
            return
        }
        if (!qjOwner) {
            state.pendingResponseQueue.shift()
            return
        }
        targetGeneral.hand.splice(targetGeneral.hand.indexOf(qjCard), 1)
        state.pendingResponseQueue.shift()
        pushToGeneralPile(state, qjOwner, qjCard)
        addLog(state, `【${getGeneralName(targetGeneral)}】因【权计】将一张手牌置于【${getGeneralName(qjOwner)}】的武将牌上，称为“权”（${pileCount(qjOwner)}）`)
        return
    }
    // 献图（界张松）：交给目标等量的牌
    if (ctx.skillId === 'zhangsong_xiantu_give') {
        const xtTo = state.generals[ctx.zhangsong_xiantu_giveToIndex as number]
        const xtNeed = (ctx.zhangsong_xiantu_giveCount as number) ?? 1
        if (!xtTo?.alive) {
            state.pendingResponseQueue.shift()
            return
        }
        const xtCards = ids
            .map(id => targetGeneral.hand.find(c => c.id === id))
            .filter((c): c is Card => !!c)
        if (xtCards.length !== xtNeed) return { error: `须选择 ${xtNeed} 张手牌` }
        for (const c of xtCards) {
            targetGeneral.hand.splice(targetGeneral.hand.indexOf(c), 1)
            xtTo.hand.push(c)
        }
        targetGeneral.zhangsong_xiantu_targetIndex = state.generals.indexOf(xtTo)
        targetGeneral.xiantuCount = xtCards.length
        targetGeneral.xiantuTurn = state.turnSerial
        targetGeneral.xiantuDamageBaseline = xtTo.damageDealtThisTurn ?? 0
        state.pendingResponseQueue.shift()
        addLog(state, `【${getGeneralName(targetGeneral)}】发动【献图】，将${xtCards.length}张牌交给【${getGeneralName(xtTo)}】`)
        return
    }
    // 资援（糜竺）：交给一名其他角色若干张点数之和为13的牌
    if (ctx.skillId === 'mizhu_ziyuan') {
        const zyTo = state.generals[ctx.mizhu_ziyuan_targetIndex as number]
        if (!zyTo?.alive) {
            state.pendingResponseQueue.shift()
            return
        }
        const zyCards = ids
            .map(id => targetGeneral.hand.find(c => c.id === id))
            .filter((c): c is Card => !!c)
        if (zyCards.length === 0) return { error: '请选择点数之和为13的牌' }
        const zySum = zyCards.reduce((acc, c) => acc + c.value, 0)
        if (zySum !== 13) return { error: `所选牌的点数之和须为13（当前${zySum}）` }
        for (const c of zyCards) {
            targetGeneral.hand.splice(targetGeneral.hand.indexOf(c), 1)
            zyTo.hand.push(c)
        }
        state.pendingResponseQueue.shift()
        addLog(state, `【${getGeneralName(targetGeneral)}】发动【资援】，将${zyCards.length}张牌交给【${getGeneralName(zyTo)}】`)
        if (zyTo.hp < zyTo.maxHp) {
            recoverHp(state, zyTo, 1)
            addLog(state, `【${getGeneralName(zyTo)}】因【资援】回复1点体力（${zyTo.hp}/${zyTo.maxHp}）`)
        }
        return
    }
    // 巧变（张郃）：弃置一张手牌并跳过对应阶段
    if (ctx.skillId === 'zhanghe_qiaobian') {
        const zbCard = targetGeneral.hand.find(c => ids.includes(c.id))
        if (!zbCard) return { error: '请选择一张手牌' }
        targetGeneral.hand.splice(targetGeneral.hand.indexOf(zbCard), 1)
        enterDiscardPile(state, zbCard)
        maybeChunlaoPickup(state, targetGeneral, [zbCard])
        state.pendingResponseQueue.shift()
        const zbPhase = ctx.zhanghe_qiaobian_phase as string
        addLog(state, `【${getGeneralName(targetGeneral)}】发动【巧变】，弃置${cardFullName(zbCard)}并跳过${qiaobianPhaseLabel(zbPhase)}阶段`)
        applyQiaobianSkip(state, targetGeneral, zbPhase, !!ctx.zhanghe_qiaobian_draw_skipAction)
        return
    }
    // 求援（界伏皇后）：交给其一张同类别不同名的牌，避免成为额外目标
    if (ctx.skillId === 'fuhuanghou_xuanqiu_give') {
        const xqCtx = ctx.fuhuanghou_xuanqiu_resumeCtx
        const xqOwner = state.generals[(xqCtx?.fuhuanghou_xuanqiu_ownerIndex as number)]
        const xqCard = targetGeneral.hand.find(c => ids.includes(c.id))
        if (!xqCard) return { error: '请选择一张手牌' }
        if (!xqOwner?.alive) {
            state.pendingResponseQueue.shift()
            return
        }
        targetGeneral.hand.splice(targetGeneral.hand.indexOf(xqCard), 1)
        xqOwner.hand.push(xqCard)
        state.pendingResponseQueue.shift()
        addLog(state, `【${getGeneralName(targetGeneral)}】因【求援】将${cardFullName(xqCard)}交给【${getGeneralName(xqOwner)}】，不再成为此牌的目标`)
        resumeXuanqiuUse(state, xqCtx ?? {})
        return
    }
    // 仁心（界曹冲 / SP曹冲）：弃置一张装备牌，令濒死角色将体力回复至 1 点
    if (ctx.skillId === 'caochong_renxin' || ctx.skillId === 'caochong_shu_renxin') {
        const rxIdx = Number(ctx.caochong_renxin_targetIndex ?? ctx.caochong_shu_renxin_targetIndex ?? -1)
        state.pendingResponseQueue.shift()
        // 弃置装备牌是发动代价。之前只把体力改回 1 点、从不真正弃牌，
        // 界曹冲的装备永远留着，就能无限次发动【仁心】把濒死角色反复救回，
        // 对局永远结束不了（欢乐成双 seed 7456 跑满 60000 步仍停在同一回合）。
        const rxPicked = ids.length > 0 ? findCardInHandOrEquip(targetGeneral, ids[0]) : undefined
        const rxCard = rxPicked ?? [
            ...Object.values(targetGeneral.equip).filter((c): c is Card => !!c),
            ...targetGeneral.hand.filter(c => c.category === CardCategory.EQUIPMENT),
        ][0]
        if (!rxCard) {
            addLog(state, `【${getGeneralName(targetGeneral)}】【仁心】没有装备牌可弃置，发动取消`)
            return
        }
        removeCardFromHandOrEquip(state, targetGeneral, rxCard.id)
        addLog(state, `【${getGeneralName(targetGeneral)}】【仁心】弃置${cardFullName(rxCard)}`)
        for (let qi = state.pendingResponseQueue.length - 1; qi >= 0; qi--) {
            const rp = state.pendingResponseQueue[qi]
            if (rp.type === ResponseType.PEACH_SAVE_ASK
                && pendingCtx(rp).dyingGeneralIndex === rxIdx) {
                state.pendingResponseQueue.splice(qi, 1)
            }
        }
        const rxT = state.generals[rxIdx]
        if (rxT?.alive) {
            // 界/SP 同一口径：把体力回复至 1 点（濒死时体力可能为负，回 1 点不足以脱离濒死）
            rxT.hp = 1
            addLog(state, `【${getGeneralName(targetGeneral)}】发动【仁心】，【${getGeneralName(rxT)}】将体力回复至1点（${rxT.hp}/${rxT.maxHp}）`)
        }
        return
    }
    // 拼点：双方各选一张牌（修备生效时须用装备区的牌），比点数
    if (ctx.mode === 'pindian') {
        const pin = state.pindian
        if (!pin) {
            state.pendingResponseQueue.shift()
            return
        }
        const pinCard = ids.length > 0 ? findCardInHandOrEquip(targetGeneral, ids[0]) : undefined
        if (!pinCard) return { error: '请选择一张牌拼点' }
        const ownEquips = equipCardsOf(targetGeneral)
        if (pin.extra?.xiubei === true && ownEquips.length > 0
            && !ownEquips.some(c => c.id === pinCard.id)) {
            return { error: '【修备】：须用装备区的牌拼点' }
        }
        const detached = detachCardFromHandOrEquip(state, targetGeneral, pinCard.id)
        if ('error' in detached) return { error: detached.error }
        const usedCard = detached
        state.pendingResponseQueue.shift()
        if (pin.stage === 'initiator') {
            pin.stage = 'opponent'
            pin.sunqian_shuomeng_firstCard = usedCard
            addLog(state, `【${getGeneralName(targetGeneral)}】【${pin.skillName}】拼点打出${cardFullName(usedCard)}`)
            const pinOpp = state.generals[pin.opponentIndex]
            if (!pinOpp?.alive) {
                resolvePindian(state, usedCard, undefined)
                return
            }
            const oppPool = pindianPoolOf(state, pinOpp)
            if (oppPool.length === 0) {
                resolvePindian(state, usedCard, undefined)
                return
            }
            // 酣战①（界太史慈）：对方改为用随机的牌拼点
            if (pin.extra?.hanzhanRandom) {
                const rndPick = oppPool[randomInt(oppPool.length)]
                const rndDetached = detachCardFromHandOrEquip(state, pinOpp, rndPick.id)
                if ('error' in rndDetached) {
                    resolvePindian(state, usedCard, undefined)
                    return
                }
                addLog(state, `【${getGeneralName(pinOpp)}】【酣战】随机打出${cardFullName(rndDetached)}`)
                resolvePindian(state, usedCard, rndDetached)
                return
            }
            const oppUseEquip = pin.extra?.xiubei === true && equipCardsOf(pinOpp).length > 0
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_PICK_CARD,
                targetGeneralIndex: pin.opponentIndex,
                context: {
                    skillId: 'pindian', skillName: pin.skillName, count: 1, mode: 'pindian',
                    description: `与【${getGeneralName(targetGeneral)}】拼点：选择一张${oppUseEquip ? '装备区的牌' : '手牌'}`,
                    pindianStage: 'opponent',
                    candidateCardIds: oppPool.map(c => c.id),
                },
            })
            return
        }
        if (!pin.sunqian_shuomeng_firstCard) {
            enterDiscardPile(state, usedCard)
            state.pindian = undefined
            return
        }
        resolvePindian(state, pin.sunqian_shuomeng_firstCard, usedCard)
        return
    }
    // 灭计（李儒）：交给其一张锦囊牌
    // 伪溃（SP曹仁）：由曹仁从目标手牌中选一张弃置
    // 挟术（族钟会）：玩家选定要弃置的牌后结算
    if (ctx.skillId === 'zhonghui_zu_xieshu_pick') {
        state.pendingResponseQueue.shift()
        const xsDraw2 = (ctx.zhonghui_zu_xieshu_drawCount as number) ?? 0
        resolveXieshu(state, targetGeneral, 0, xsDraw2, ids)
        return
    }

    if (ctx.skillId === 'caoren_weikui_pick') {
        const wkIdx = ctx.caoren_weikui_targetIndex as number
        const wkTarget = state.generals[wkIdx]
        const wkPick = ids.length > 0 ? wkTarget?.hand.find(c => c.id === ids[0]) : undefined
        if (!wkTarget || !wkPick) return { error: '请选择其一张手牌' }
        state.pendingResponseQueue.shift()
        wkTarget.hand.splice(wkTarget.hand.indexOf(wkPick), 1)
        targetGeneral.hand.push(wkPick)
        addLog(state, `【${getGeneralName(targetGeneral)}】发动【伪溃】，观看并获得了【${getGeneralName(wkTarget)}】的${cardFullName(wkPick)}`)
        // 然后视为对其使用一张不计入次数限制的【杀】（原文点名目标 ⇒ 无距离）
        useVirtualSlash(state, targetGeneral, wkIdx, {
            label: '【伪溃】', noRange: true, noLimit: true,
        })
        return
    }

    if (ctx.skillId === 'sunshao_bizheng_pick') {
        const szIds = ids ?? []
        if (szIds.length !== 2 || new Set(szIds).size !== 2) return { error: '请选择两张牌' }
        const szTargetIdx = ctx.sunshao_bizheng_targetIndex as number | undefined
        const szTarget = szTargetIdx !== undefined ? state.generals[szTargetIdx] : undefined
        if (!szTarget?.alive) {
            state.pendingResponseQueue.shift()
            return
        }
        const szCards: Card[] = []
        for (const id of szIds) {
            const hit = state.discard.find(c => c.id === id)
            if (!hit) return { error: '弃牌堆里没有这张牌' }
            if (!(hit.category === CardCategory.EQUIPMENT
                || (hit.category === CardCategory.TRICK && hit.trickType === TrickType.INSTANT))) {
                return { error: '只能选择普通锦囊牌或装备牌' }
            }
            szCards.push(hit)
        }
        state.pendingResponseQueue.shift()
        for (const card of szCards) {
            const di = state.discard.findIndex(c => c.id === card.id)
            if (di >= 0) state.discard.splice(di, 1)
            szTarget.hand.push(card)
        }
        addLog(state, `【${getGeneralName(targetGeneral)}】发动【弼政】，令【${getGeneralName(szTarget)}】从弃牌堆获得${szCards.map(c => cardFullName(c)).join('、')}`)
        return
    }

    if (ctx.skillId === 'liru_mieji_give') {
        const mjOwner2 = state.generals[ctx.liru_mieji_ownerIndex as number]
        const giveCard = ids.length > 0 ? findCardInHandOrEquip(targetGeneral, ids[0]) : undefined
        if (!giveCard) return { error: '请选择一张锦囊牌' }
        if (giveCard.category !== CardCategory.TRICK) return { error: '须为锦囊牌' }
        state.pendingResponseQueue.shift()
        const removedGive = detachCardFromHandOrEquip(state, targetGeneral, giveCard.id)
        if (!('error' in removedGive) && mjOwner2?.alive) mjOwner2.hand.push(removedGive)
        addLog(state, `【${getGeneralName(targetGeneral)}】【灭计】将${cardFullName(giveCard)}交给【${getGeneralName(mjOwner2)}】`)
        return
    }
    const candidateCardIds = (ctx.candidateCardIds as string[] | undefined) ?? []
    // 候选牌可能在这次询问入队与真正响应之间被前面的结算用掉（濒死出桃、被拆、弃牌等）。
    // 仍按入队时的张数要求满额，这个询问就永远无法完成——只能放弃，整条技能白丢。
    // 只对「候选来自手牌/装备区」的技能收缩：纵玄之类从弃牌堆取牌的候选本来就不在该角色身上。
    // 「候选来自手牌/装备区」不能靠 some() 反推：候选取自手牌/装备区而恰好全部离手时，
    // some() 返回 false，反而被当成「候选在弃牌堆」而走满额校验，于是 0 张必被拒。
    // 胆守（界朱然）就是这样：询问发出后先摸牌/受伤导致支付牌耗尽，AI 只能发空数组，
    // 放弃也被同一条校验拒掉，最后强制跳过（brawl 300 局里 34 次）。
    // allowEquip 是询问构造方明确声明的「候选含装备区」，用它判定来源。
    const fromHandEquip = ctx.allowEquip === true
        || candidateCardIds.some(id => !!findCardInHandOrEquip(targetGeneral, id))
    const availableCount = fromHandEquip
        ? candidateCardIds.filter(id => !!findCardInHandOrEquip(targetGeneral, id)).length
        : candidateCardIds.length
    const maxCount = fromHandEquip
        ? Math.max(1, Math.min((ctx.count as number) ?? 1, availableCount))
        : Math.max(1, (ctx.count as number) ?? 1)
    // 一张都拿不出来时按 0 张通过，后面照常结算；否则严格按张数校验
    if (availableCount > 0) {
        if (ids.length === 0) return { error: '请选择至少一张牌' }
        if (ids.length > maxCount) return { error: `最多选择 ${maxCount} 张牌` }
        if (ctx.exactCount && ids.length !== maxCount) return { error: `须选择 ${maxCount} 张牌` }
    }
    const cards: Card[] = []
    for (const id of ids) {
        if (candidateCardIds.length > 0 && !candidateCardIds.includes(id)) return { error: '该牌不可选' }
        const c = findCardInHandOrEquip(targetGeneral, id)
        if (!c) return { error: '找不到该牌' }
        cards.push(c)
    }
    if (ctx.mode === 'pile') {
        for (const card of cards) {
            const handIdx = targetGeneral.hand.indexOf(card)
            if (handIdx >= 0) {
                targetGeneral.hand.splice(handIdx, 1)
            } else {
                for (const slot of Object.values(EquipSlot)) {
                    if (targetGeneral.equip[slot]?.id === card.id) {
                        clearEquipSlot(state, targetGeneral, slot)
                        triggerXiaoji(state, targetGeneral)
                    }
                }
            }
            targetGeneral.generalPile!.push(card)
        }
        addLog(state, `【${getGeneralName(targetGeneral)}】发动【${ctx.skillName}】，将 ${cards.length} 张牌置于武将牌上`)
        // 周旋（SP张郃）：记录“旋”的归属回合，避免当回合就收回
        if (ctx.zhanghe_sp_zhouxuan_resume) {
            targetGeneral.zhouxuanTurn = state.turnSerial
        }
    } else {
        for (const card of cards) {
            const removed = removeCardFromHandOrEquip(state, targetGeneral, card.id)
            if ('error' in removed) return { error: removed.error }
            addLog(state, `【${getGeneralName(targetGeneral)}】因【${ctx.skillName}】弃置了${cardFullName(card)}`)
        }
    }
    // 成略（许攸）：记录弃置牌的花色，本回合这些花色无距离与次数限制
    if (ctx.skillId === 'xuyou_chenglue') {
        const suits = cards.map(c => c.suit)
        targetGeneral.chenglueSuits = [...(targetGeneral.chenglueSuits ?? []), ...suits]
        addLog(state, `【${getGeneralName(targetGeneral)}】【成略】弃置${suits.map(s => suitSymbol(s)).join('')}，本回合这些花色无距离与次数限制`)
    }
    // 倾袭（曹休）：弃牌后其弃置武器，并恢复伤害结算
    if (ctx.skillId === 'caoxiu_qingxi') {
        const qxAttacker = state.generals[ctx.caoxiu_jie_qingxi_attackerIndex as number]
        if (qxAttacker?.equip[EquipSlot.WEAPON]) {
            const qxWeapon = qxAttacker.equip[EquipSlot.WEAPON]!
            clearEquipSlot(state, qxAttacker, EquipSlot.WEAPON)
            enterDiscardPile(state, qxWeapon)
            triggerXiaoji(state, qxAttacker)
            triggerNishou(state, qxAttacker, qxWeapon)
            addLog(state, `【${getGeneralName(qxAttacker)}】【倾袭】弃置武器${cardFullName(qxWeapon)}`)
        }
        state.pendingResponseQueue.shift()
        if (qxAttacker) {
            dealDamage(state, qxAttacker, targetGeneral, ctx.caoxiu_jie_qingxi_amount as number,
                ctx.caoxiu_jie_qingxi_cardId, { ...(ctx.caoxiu_jie_qingxi_resumeOpts ?? {}), skipQingxi: true })
        }
        return
    }
    // 倾袭（界曹休）：目标弃牌后其弃置武器并恢复伤害结算
    // 倾袭（界曹休）：目标弃牌后继续询问下一个目标，全部完成后弃置武器
    if (ctx.skillId === 'caoxiu_jie_qingxi') {
        state.pendingResponseQueue.shift()
        pushJieQingxiChoice(state, ctx.caoxiu_jie_qingxi_jieAttackerIndex as number,
            ctx.caoxiu_jie_qingxi_cardId as string,
            (ctx.caoxiu_jie_qingxi_targetIndices as number[]) ?? [ctx.caoxiu_jie_qingxi_jieTargetIndex as number],
            ((ctx.caoxiu_jie_qingxi_pos as number) ?? 0) + 1, !!ctx.caoxiu_jie_qingxi_dropWeapon)
        return
    }
    // 灭计（李儒）：依次弃置两张非锦囊牌，不足则只弃一张
    if (ctx.skillId === 'liru_mieji') {
        state.pendingResponseQueue.shift()
        if (!ctx.liru_mieji_second) {
            const mjRest = [
                ...targetGeneral.hand.filter(c => c.category !== CardCategory.TRICK).map(c => c.id),
                ...Object.values(targetGeneral.equip).filter(Boolean).map(c => c!.id),
            ]
            if (mjRest.length > 0) {
                addLog(state, `【${getGeneralName(targetGeneral)}】【灭计】须再弃置一张非锦囊牌`)
                askPickCard(state, targetGeneral, 'liru_mieji', '灭计', '弃置第二张非锦囊牌',
                    { count: 1, mode: 'discard', candidateCardIds: mjRest,
                        extra: { liru_mieji_second: true, liru_mieji_ownerIndex: ctx.liru_mieji_ownerIndex } })
            }
        }
        return
    }
    // 放权（刘禅）：记下额外回合的角色，回合结束阶段交给 advanceAfterTurn
    if (ctx.skillId === 'liushan_jie_fangquan' && typeof ctx.liushan_jie_fangquan_targetIndex === 'number') {
        state.fangquanFor = ctx.liushan_jie_fangquan_targetIndex
        state.turnPhase = TurnPhase.TURN_END
        addLog(state, `【${getGeneralName(targetGeneral)}】【放权】令【${getGeneralName(state.generals[ctx.liushan_jie_fangquan_targetIndex])}】执行额外回合`)
    }
    // 宴诛（界孙休）：弃置一张牌后获得“诛”
    if (ctx.skillId === 'sunxiu_yanzhu') {
        targetGeneral.yanzhuMarked = true
        addLog(state, `【${getGeneralName(targetGeneral)}】【宴诛】获得“诛”直到其下个回合开始`)
    }
    state.pendingResponseQueue.shift()
    if (typeof ctx.yuejin_xiaoguo_targetIndex === 'number') {
        const xiaoguoTarget = state.generals[ctx.yuejin_xiaoguo_targetIndex]
        if (xiaoguoTarget?.alive) resolveXiaoguo(state, targetGeneral, xiaoguoTarget, !ctx.yuejin_xiaoguo_areaPick)
    }
    if (ctx.endPhase) enterDiscardPhaseOrSkip(state, targetGeneral)
    if (ctx.zhanghe_sp_zhouxuan_resume) continueAfterZhouxuan(state)
    return
}

function huiyunCardNeedsTarget(card: Card): boolean {
    if (card.category === CardCategory.BASIC) {
        return [BasicCardName.ATTACK, BasicCardName.FIRE_SLASH, BasicCardName.THUNDER_SLASH,
            BasicCardName.ICE_SLASH, BasicCardName.ASSASSINATE].includes(card.name as any)
    }
    if (card.category === CardCategory.TRICK) {
        return ([
            TrickCardName.DISMANTLE, TrickCardName.STEAL, TrickCardName.DUEL,
            TrickCardName.FIRE_ATTACK, TrickCardName.BORROW_SWORD, TrickCardName.OVERINDULGENCE,
            TrickCardName.SUPPLY_SHORTAGE, TrickCardName.NEAR_FAR, TrickCardName.BINGLIN,
            TrickCardName.CHUYI, TrickCardName.SHUIYAN, TrickCardName.CHENHUO,
            TrickCardName.TUIXIN, TrickCardName.MANTIAN_GUOHAI, TrickCardName.DIAOHU_LISHAN,
        ] as string[]).includes(card.name)
    }
    return false
}

function huiyunAutoTargetOrders(state: GameState, user: GeneralInstance, card: Card): GeneralInstance[][] {
    if (card.category === CardCategory.BASIC) {
        if (card.name === BasicCardName.PEACH || card.name === BasicCardName.WINE) return [[user]]
        return [[]]
    }
    if (card.category === CardCategory.EQUIPMENT) return [[]]
    if (card.category === CardCategory.TRICK) return [[], [user]]
    return [[]]
}

function finishHuiyunRecast(state: GameState, owner: GeneralInstance | undefined,
    user: GeneralInstance, ctx: PendingContext): void {
    if (!owner?.alive) return
    if (ctx.huban_huiyun_recastAll) {
        recastAllHand(state, owner)
    } else if (ctx.huban_huiyun_use_recastShown) {
        const hyShownId = ctx.huban_huiyun_shownCardId as string | undefined
        const si = hyShownId ? user.hand.findIndex(c => c.id === hyShownId) : -1
        if (si >= 0) {
            const hyRecast = user.hand.splice(si, 1)[0]
            enterDiscardPile(state, hyRecast)
            if (!drawAfterLoss(state, user, 1, {
                mode: 'general',
                log: `【${getGeneralName(user)}】【晖云】重铸${cardFullName(hyRecast)}`,
            })) {
                const hyDrawn = drawForGeneral(state, user, 1)
                user.hand.push(...hyDrawn)
                addLog(state, `【${getGeneralName(user)}】【晖云】重铸${cardFullName(hyRecast)}`)
            }
        }
    }
}