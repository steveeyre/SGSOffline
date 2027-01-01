import { enterDiscardPile } from './card-loss-hooks'
/**
 * 锦囊与装备的使用结算：`handleTrickCard`（含目标合法性、延时锦囊入判定区）与 `handleEquipCard`。
 */
import { GameState, GeneralInstance, Card, TurnPhase, GameMode, ResponseType, PendingResponse, BasicCardName, TrickCardName, TrickType, EquipSlot, CardSuit, Faction, IntentUseSkill, IntentRespond, CardCategory, EquipmentCardName, SkillType, SkillTrigger, isSpireVariant } from 'sgsoffline-shared'
import { addLog, getActiveGeneral, getAttackRange, isSlashLikeCard, zhangteHasMostCategory } from '../game-state'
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
import { cardLegalTargets } from '../legal-actions'
import { pindianStart } from './pindian'
import type { MoukuiJingMark } from '../transient-marks'
import type { DamageOpts } from '../damage-opts'
import { pushNegateCheck, isExtraTrickResolution, type DeferredTrickEffect, type TrickEffectExtra } from '../negate'
import { luanzhanExtraTargetCount, maybeLuanzhanAfterTargetSpecified } from './tadun-skills'
import { enqueueDanlaoAoePrompt, maybeYanbaihuJiliTrick } from './yangxiu-yanbaihu-skills'
import { applySlashPreHooks } from '../rule-hooks'
import { runEquipEnterHooks } from './equip-enter-hooks'
import { beginExtraActionPhase, enterDiscardPhaseOrSkip } from '../turn-manager'
import { effectiveArmorOf, noteTongshangArmorEffect } from './tongshang-utils'
import { discardCardsOf, cardCategoryLabel, cardKeepValue, checkTuntian, clearCentralMark, clearEquipSlot, currentPhaseKey, currentRound, equipCardsOf, expansionCardUseBlocked, generalAttackRange, findCardAnywhere, findCardInHandOrEquip, hasCardInArea, hasSkill, hasWeimu, indexOfGeneral, isHongyanHeart, isUniqueHandMax, isWithinDistanceOne, judgeZoneAbolishedSkillLabel, lowValueCard, markCentralCard, markGoude, recoverHp, renjieMarksOf, sameClan, seatOrderFrom, slashQuota, spendRenjie, triggerXiaoji, pushReplacedEquip, virtualCardRegistry, zhanshenEffect, clearZhenyuOnHandBasic, limuNoLimit, slashIgnoresQuota, wenkanNoLimit, wineUsableThisTurn, wukuangMiddleNoLimit, xianzhenExtraTarget, xianzhenIgnoresArmor, xianzhenNoLimit, huanggaiZhaxiangFreeCard } from './base'
import { askChooseTarget, askSkill, chainGeneral, dealDamage, drawForGeneral, expireXushaoJiePassive, loseHp, maybePingjian, maybeShangshi, removeCardFromHandOrEquip, resolvePangtongNiepan, tongxieMarkActive, triggerNishou } from './damage'
import { askJizhiOnTrickUse, jizhiDrawOnce } from './damage'
import './damage'
import './dying'
import { noteExpansionCardUsed } from './expansion-cards'
import './duel-response'
import { maybeTriggerLeiji } from './judge'
import './dodge-response'
import './auto-execute'
import { handleUseCardImpl, initCardUse } from './card-use'
import { maybeCangzhuoNullify, maybeKuangbiUse, maybeMingjieExtraTarget, maybeQinlangSpHaochong, maybeSunjianShanJuelie, maybeZhujunShanFendi, maybeZhujunCuipo } from './wangyun-zu-skills'
import { maybeChendengZhouxuanOnCard, maybeWenpinShouyu } from './huanjie-skills'
import { maybeLiujinQixinUse, maybeZhongyuZhidui } from './liujinliupei-skills'
import { applyPindiChain, maybeCaoyingLingrenUse, noteYanyuSlashLost } from './caoying-skills'
import { applyQiangwuOnSlash, maybeMachaoSpZhuiji, maybeShichouResolved, maybeXujingEjian, maybeZhangliaoXingWeifeng, sweepXujingEjianLoss, noteShichouSlash } from './zhanghe-xing-skills'
import { maybeXujingShangyuPass, noteXujingSpCaixiaCardUsed } from './xujing-sp-skills'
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
import { noteCardTargets, noteTargetedCardRecord } from './target-registry'
import { applyChenqunShiFaenExtra, maybeChenqunShiFaen, maybeLiwanLiandui } from './sunquan-zhi-skills'
import { maybeWangyueDeferDuelRetarget, triggerWangyueCardResolved } from './wangyue-resolve'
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
import { fuyinVoidsCard, kongchengBlocksTarget, xiangzhenNamanImmune } from '../target-predicates'
import { maybeWuyiShibianExtraTrick } from './wuyi-skills'
import { maybeLechenEmpowerExtraTrick } from './lechen-zhanghu-skills'
import { noteDongzhaoYingjiaTrick } from './dongzhao-skills'
import { maybeQianxun, maybeQianya, dispatchCardUse, triggerMoukuiJingOnUse, moukuiJingUseTargets, pushMoukuiJingSettle, pushZhongyongJieTrickSettle, fenweiOptions, getDirectionalTargets, getTurnOrderedTargets, triggerJianjiang, markJianETargets, maybeDanyi, triggerCongshi } from './card-play'
import { runCardTargetsExpandedHooks } from './card-used-hooks'


import { maybeHanfuWeipoOnTargets } from './xiahouhui-guohuai-hanfu-skills'

export function handleTrickCard(
    state: GameState,
    general: GeneralInstance,
    card: Card,
    cardIdx: number,
    targets: GeneralInstance[],
    extra?: Record<string, unknown>
): { error: string } | void {
    const { name } = card
    // 群体锦囊要取消的目标（本次结算后立即失效）
    const aoeExclude = general.aoeExclude ?? []
    general.aoeExclude = undefined
    // 謇谔②（陆凯）：抵消牌后本回合不能再成为牌的目标。
    // 群体锦囊在展开目标时直接跳过该角色，单体牌则拒绝指定。
    for (const g of state.generals) {
        if (g === general || g.jianEImmuneThisTurn !== true) continue
        const idx = indexOfGeneral(state, g)
        if (!aoeExclude.includes(idx)) aoeExclude.push(idx)
        if (targets.includes(g)) {
            return { error: `【${getGeneralName(g)}】发动【謇谔】，本回合不能成为牌的目标` }
        }
    }
    // 问计 / 调虎离山：不能成为任何牌的目标
    for (const t of targets) {
        if (t === general) continue
        if (t.wenjiShadow || t.diaohuShadow) {
            return { error: `【${getGeneralName(t)}】当前不能成为牌的目标` }
        }
    }

    // 仪法（钟琰）：其他角色使用黑色普通锦囊牌指定你为目标后，其本回合手牌上限-1
    if ((card.suit === CardSuit.SPADE || card.suit === CardSuit.CLUB)
        && card.trickType !== TrickType.DELAYED) {
        for (const t of targets) {
            if (t === general || !t.alive || !hasSkill(t, 'zhongyan_yifa')) continue
            general.handLimitDelta = (general.handLimitDelta ?? 0) - 1
            addLog(state, `【${getGeneralName(t)}】【仪法】：【${getGeneralName(general)}】本回合手牌上限-1`)
        }
    }

    // 惴恐（界伏皇后）：拼点赢后，其本回合使用牌只能指定自己为目标（AOE 锦囊会波及其他角色）
    if (general.useOnlySelfTurn !== undefined && general.useOnlySelfTurn === state.turnSerial) {
        const aoeNames: string[] = [
            TrickCardName.BARBARIANS, TrickCardName.ARROWS,
            TrickCardName.PEACH_GARDEN, TrickCardName.HARVEST, TrickCardName.IRON_CHAIN,
            TrickCardName.YIYI_DAILAO,
        ]
        if (aoeNames.includes(name)) {
            return { error: `【${general.useOnlySelfSkillName ?? '惴恐'}】：本回合使用牌只能指定自己为目标` }
        }
    }

    // 黄月英集智：使用普通锦囊时立即摸 1 牌（在无懈可击询问之前，这样摸到无懈可击可以立即使用）
    const triggerJizhi = card.trickType === TrickType.INSTANT && hasSkill(general, 'huangyueying_jizhi')
        && !isExtraTrickResolution(extra) && !extra?.__jizhiSkip
        && (general.generalId !== 'huangyueying_jie' || !card.virtual)

    // 延时锦囊
    if (card.trickType === TrickType.DELAYED) {
        // 闪电默认对自己使用：调用方省略目标时在这里兜底（结算层其他入口也共用）
        if (card.name === TrickCardName.LIGHTNING && targets.length === 0) {
            targets = [general]
        }
        if (targets.length !== 1) return { error: '延时锦囊需要指定一个目标' }
        const target = targets[0]

        // 帷幕：贾诩不能被黑色锦囊指定
        if (hasWeimu(target) && (card.suit === CardSuit.SPADE || card.suit === CardSuit.CLUB)) {
            return { error: '目标发动【帷幕】，不能被黑色锦囊指定' }
        }

        // 雄乱（张绣）/ 烈誓（族荀采）：判定区已废除
        if (target.abolishedJudgeZone) {
            return { error: `【${getGeneralName(target)}】的判定区已废除（${judgeZoneAbolishedSkillLabel(target)}），不能指定` }
        }

        // 闪电只能对自己使用（判定区由自己承担判定风险）
        if (card.name === TrickCardName.LIGHTNING && target !== general) {
            return { error: '【闪电】只能对自己使用' }
        }

        // 兵粮寸断距离限制：距离 ≤ 1（奇才/立牧/联诛中间牌无视距离限制）
        if (card.name === TrickCardName.SUPPLY_SHORTAGE) {
            if (!hasSkill(general, 'huangyueying_qicai') && !limuNoLimit(state, general, [target])
                && !wenkanNoLimit(state, general, [target])
                && !xianzhenNoLimit(state, general, [target])
                && !wukuangMiddleNoLimit(state, general, card)
                && !huanggaiZhaxiangFreeCard(state, general)
                && !(hasSkill(general, 'xuyou_mou_mouyou') && general.xuyouMouMouyouNoRangeTurn === state.turnSerial)) {
                const rangeInfo = getAttackRange(general, target, state.generals)
                if (rangeInfo.distance > 1) return { error: '兵粮寸断目标距离太远（需距离1以内）' }
            }
        }

        if (target.judgeZone.some((c) => c.name === card.name)) {
            return { error: '目标判定区已有相同延时锦囊' }
        }
        // 谋溃（界伏完）：延时锦囊同样“指定目标”；惩罚在判定结算后检查
        triggerMoukuiJingOnUse(state, general, card, [state.generals.indexOf(target)])
        // 谦雅（孙乾）：延时锦囊同样算“成为锦囊牌的目标”
        maybeQianya(state, target)
        // 谦逊（界陆逊）：延时锦囊对你生效时同样可以发动
        maybeQianxun(state, target)
        general.hand.splice(cardIdx, 1)
        target.judgeZone.push(card)
        // 咏怀（阮籍）：延时锦囊以放置目标为「成为目标的牌」
        noteTargetedCardRecord(state, [target], card)
        addLog(state, `【${getGeneralName(general)}】对【${getGeneralName(target)}】放置${cardFullName(card)}`)
        if (card.name === TrickCardName.LIGHTNING && hasSkill(general, 'zhangjiao_jie_leiji')) {
            maybeTriggerLeiji(state, general)
        }
        return
    }

    // 无懈可击不能主动使用
    if (name === TrickCardName.NEGATE) return { error: '【无懈可击】只能在响应时使用' }

    // ── 目标合法性检查（必须在移除手牌之前，否则 return error 后牌已消失）──
    const isBlackCard = card.suit === CardSuit.SPADE || card.suit === CardSuit.CLUB

    // 智迟（陈宫）：回合外受伤后，普通锦囊牌对其无效（延时锦囊已在上方 return，不受影响）
    const zhichiTarget = targets.find(t => isZhichiImmune(state, t))
    if (zhichiTarget) {
        return { error: `【${getGeneralName(zhichiTarget)}】发动【智迟】，【${cardDisplayName(card)}】对其无效` }
    }

    // 寄篱（严白虎）：红色普通锦囊牌指定距离1的角色为目标时，严白虎也成为此牌的目标
    const jiliSingleTargetTrick = name === TrickCardName.DISMANTLE || name === TrickCardName.STEAL
        || name === TrickCardName.DUEL || name === TrickCardName.NEAR_FAR
        || name === TrickCardName.FAR_REACH
        || name === TrickCardName.BINGLIN || name === TrickCardName.CHUYI
        || name === TrickCardName.SHUIYAN || name === TrickCardName.CHENHUO
        || name === TrickCardName.TUIXIN || name === TrickCardName.FIRE_ATTACK
    maybeYanbaihuJiliTrick(state, general, card, targets, { singleTargetChannel: jiliSingleTargetTrick })

    // 奋威（界甘宁/甘宁-竞）：令多目标锦囊对任意个目标无效
    let fenweiPending: PendingResponse | undefined
    // 群体锦囊在各自结算里展开目标：南蛮/万箭不含自己，桃园/五谷/以逸待劳含自己
    const fenweiSelfIncluded = name === TrickCardName.PEACH_GARDEN || name === TrickCardName.HARVEST
        || name === TrickCardName.YIYI_DAILAO
    const fenweiIsAoe = fenweiSelfIncluded
        || name === TrickCardName.BARBARIANS || name === TrickCardName.ARROWS
    const fenweiRecipients = name === TrickCardName.YIYI_DAILAO
        ? yiyiTargetIndices(state, general, card, aoeExclude).map(i => state.generals[i])
        : fenweiIsAoe
            ? state.generals.filter(g => g.alive && (fenweiSelfIncluded || g !== general))
            : targets
    // 群体锦囊的目标由各结算分支自行展开，dispatchCardUse 拿不到这份名单，
    // 謇谔①与耽意要在这里补记一次
    if (fenweiIsAoe) {
        const aoeTargets = fenweiRecipients.filter(t => t !== general)
        markJianETargets(state, general, card, aoeTargets)
        maybeDanyi(state, general, aoeTargets)
        runCardTargetsExpandedHooks(state, general, card, fenweiRecipients)
        // 乱战②（蹋顿）：黑色普通锦囊牌（如【南蛮入侵】）指定目标后同样按实际目标数检查
        if (card.suit === CardSuit.SPADE || card.suit === CardSuit.CLUB) {
            maybeLuanzhanAfterTargetSpecified(state, general, card, fenweiRecipients)
        }
    }
    // 凌人（曹婴）：使用伤害类锦囊牌指定目标后，猜测其中一名目标的手牌类别
    maybeCaoyingLingrenUse(state, general, card, fenweiRecipients)
    maybeZhangliaoXingWeifeng(state, general, card, fenweiRecipients)
    maybeXujingEjian(state, general, card, fenweiRecipients)
    if (fenweiRecipients.length >= 2) {
        const fenwei = state.generals.find(g => g.alive && hasSkill(g, 'ganning_jie_fenwei')
            && !g.fenweiUsed)
        if (fenwei) {
            // 文本是“其中任意名目标角色”，不再限定己方；由玩家逐个选择
            const jieCandidates = fenweiRecipients.map(t => state.generals.indexOf(t))
            fenweiPending = {
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: state.generals.indexOf(fenwei),
                context: {
                    skillId: 'ganning_jie_fenwei',
                    skillName: '奋威',
                    description: `令【${cardDisplayName(card)}】对任意名目标无效，其余目标此牌结算后再结算一次（限定技）`,
                    options: fenweiOptions(state, fenwei, jieCandidates),
                    ganning_jie_fenwei_cardId: card.id,
                    ganning_jie_fenwei_trickName: card.name,
                    ganning_jie_fenwei_candidates: jieCandidates,
                    ganning_jie_fenwei_allIndices: jieCandidates,
                    ganning_jie_fenwei_negated: [],
                    ganning_jie_fenwei_sourceIndex: state.generals.indexOf(general),
                },
            }
            addLog(state, `【${getGeneralName(fenwei)}】可发动【奋威】`)
        }
    }

    // 缮垣（张特）：手牌中装备牌最多时，基本/普通锦囊牌可以指定攻击范围内所有角色为目标
    const shanyuanEquipMost = zhangteHasMostCategory(general, CardCategory.EQUIPMENT)

    if (name === TrickCardName.DISMANTLE || name === TrickCardName.STEAL
        || name === TrickCardName.DUEL || name === TrickCardName.NEAR_FAR
        || name === TrickCardName.FAR_REACH
        || name === TrickCardName.BINGLIN || name === TrickCardName.CHUYI
        || name === TrickCardName.SHUIYAN || name === TrickCardName.CHENHUO
        || name === TrickCardName.TUIXIN || name === TrickCardName.FIRE_ATTACK) {
        // 巧说（界简雍）：拼点赢后，单一目标锦囊可以增加一个目标，第二个目标在本牌结算后单独再结算一次
        const qiaoshuoExtra = hasSkill(general, 'jianyong_qiaoshuo') && general.qiaoshuoWin
            && card.trickType === TrickType.INSTANT && targets.length === 2 ? targets[1] : undefined
        // 陷阵（界高顺）：拼点赢后，普通锦囊同样可以额外指定该角色为目标
        const xianzhenTrickExtra = xianzhenExtraTarget(state, general)
        const xianzhenExtra = xianzhenTrickExtra && targets.length === 2 && targets.includes(xianzhenTrickExtra)
            ? xianzhenTrickExtra : undefined
        // 祈禳（诸葛果）：本回合使用因祈禳获得的普通锦囊可多选择一个目标
        const qirangExtra = card.zhugeguoQirangExtraTarget && targets.length === 2 ? targets[1] : undefined
        // 谮毁（界孙鲁班）：选项2令另一名角色也成为此牌的目标
        const sunlubanExtra = card.sunlubanJieExtraTarget && targets.length === 2 ? targets[1] : undefined
        // 节应（韩馥）：目标下回合使用仅指定一个目标的普通锦囊牌可多指定一个目标
        const hanfuExtra = general.hanfuJieyingActiveTurn !== undefined
            && general.hanfuJieyingActiveTurn === state.turnSerial
            && targets.length === 2 ? targets[1] : undefined
        // 举策 / 倨傲：被强制追加的施放者与原目标并列时，按 BUG 台账额外目标走同一条二次结算通道
        const forcedExtra = typeof card.forcedExtraTargetIndex === 'number' && targets.length > 1
            ? targets.find(t => state.generals.indexOf(t) === card.forcedExtraTargetIndex)
            : undefined
        const extraTargetGeneral = qiaoshuoExtra ?? xianzhenExtra ?? qirangExtra ?? sunlubanExtra ?? hanfuExtra ?? forcedExtra
        if (shanyuanEquipMost) {
            const legal = new Set(cardLegalTargets(state, general, card))
            if (!targets.every(t => legal.has(state.generals.indexOf(t)))) {
                return { error: '【缮垣】的目标须在攻击范围内' }
            }
        }
        // 帼武③（吕玲绮）：本阶段使用普通锦囊牌可以多指定至多两个目标
        const guowuExtraCount = (general.lvlingqiGuowuExtraTargets ?? 0)
        const guowuExtras = !extraTargetGeneral && guowuExtraCount > 0 && targets.length > 1
            ? targets.slice(1, 1 + guowuExtraCount) : []
        const shanyuanExtras = !extraTargetGeneral && guowuExtras.length === 0
            && shanyuanEquipMost && targets.length > 1 ? targets.slice(1) : []
        // 乱战（蹋顿）：使用黑色普通锦囊牌可额外选择 X 名角色为目标
        const luanzhanExtraCount = luanzhanExtraTargetCount(general, card)
        if (luanzhanExtraCount > 0 && targets.length > 1 + luanzhanExtraCount) {
            return { error: `【乱战】最多额外指定${luanzhanExtraCount}名目标` }
        }
        const luanzhanExtras = !extraTargetGeneral && guowuExtras.length === 0 && shanyuanExtras.length === 0
            && luanzhanExtraCount > 0 && targets.length > 1
            ? targets.slice(1, 1 + luanzhanExtraCount) : []
        if (targets.length !== 1 && !extraTargetGeneral && guowuExtras.length === 0 && shanyuanExtras.length === 0 && luanzhanExtras.length === 0) {
            return { error: '需要指定一名目标' }
        }
        if (extraTargetGeneral) {
            state.pendingResponseQueue.push({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: state.generals.indexOf(extraTargetGeneral),
                context: {
                    autoExecute: true,
                    skillId: 'extra_target_use',
                    skillName: qiaoshuoExtra ? '巧说' : xianzhenExtra ? '陷阵' : sunlubanExtra ? '谮毁' : hanfuExtra ? '节应' : forcedExtra ? '举策/倨傲' : '祈禳',
                    extraCardId: card.id,
                    extraSourceIndex: state.generals.indexOf(general),
                    extraTargetIndex: state.generals.indexOf(extraTargetGeneral),
                },
            })
            targets = [targets.find(t => t !== extraTargetGeneral) ?? targets[0]]
        } else if (guowuExtras.length > 0) {
            for (const et of guowuExtras) {
                state.pendingResponseQueue.push({
                    type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                    targetGeneralIndex: state.generals.indexOf(et),
                    context: {
                        autoExecute: true,
                        skillId: 'extra_target_use',
                        skillName: '帼武',
                        extraCardId: card.id,
                        extraSourceIndex: state.generals.indexOf(general),
                        extraTargetIndex: state.generals.indexOf(et),
                    },
                })
            }
            targets = [targets[0]]
        } else if (shanyuanExtras.length > 0) {
            for (const et of shanyuanExtras) {
                state.pendingResponseQueue.push({
                    type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                    targetGeneralIndex: state.generals.indexOf(et),
                    context: {
                        autoExecute: true,
                        skillId: 'extra_target_use',
                        skillName: '缮垣',
                        extraCardId: card.id,
                        extraSourceIndex: state.generals.indexOf(general),
                        extraTargetIndex: state.generals.indexOf(et),
                        zhangte_shanyuan_ignore_range: true,
                    },
                })
            }
            targets = [targets[0]]
        } else if (luanzhanExtras.length > 0) {
            for (const et of luanzhanExtras) {
                state.pendingResponseQueue.push({
                    type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                    targetGeneralIndex: state.generals.indexOf(et),
                    context: {
                        autoExecute: true,
                        skillId: 'extra_target_use',
                        skillName: '乱战',
                        extraCardId: card.id,
                        extraSourceIndex: state.generals.indexOf(general),
                        extraTargetIndex: state.generals.indexOf(et),
                    },
                })
            }
            targets = [targets[0]]
        }
        const target = targets[0]
        // 辞虑①（朱佩兰）：令此牌对其无效
        if (card.cilvInvalidTargets?.includes(state.generals.indexOf(target))) {
            addLog(state, `【${getGeneralName(target)}】【辞虑】令${cardFullName(card)}对其无效`)
            return
        }
        // 帷幕：不能被黑色锦囊指定
        if (hasWeimu(target) && isBlackCard) {
            return { error: '目标发动【帷幕】，不能被黑色锦囊指定' }
        }
        // 爬塔模式锦囊的目标条件：与 legal-actions 的 cardUseInfo 同一口径
        if (name === TrickCardName.SHUIYAN && !Object.values(target.equip).some(Boolean)) {
            return { error: '【水淹七军】的目标装备区里没有牌' }
        }
        if (name === TrickCardName.CHENHUO && target.hand.length === 0) {
            return { error: '【趁火打劫】的目标没有手牌' }
        }
        if (name === TrickCardName.TUIXIN) {
            if (!hasCardInArea(target)) return { error: '【推心置腹】的目标区域里没有牌' }
            const tuixinFree = hasSkill(general, 'huangyueying_qicai')
                || limuNoLimit(state, general, [target])
                || wenkanNoLimit(state, general, [target])
                || xianzhenNoLimit(state, general, [target])
                || wukuangMiddleNoLimit(state, general, card)
                || general.infiniteRangePhase === true
                || shanyuanEquipMost
                || huanggaiZhaxiangFreeCard(state, general)
                || !!extra?.__sheyanAdded
            if (!tuixinFree && (general.hanfuJieyingActiveTurn === undefined || general.hanfuJieyingActiveTurn !== state.turnSerial)
                && getAttackRange(general, target, state.generals).distance > 1) {
                return { error: '【推心置腹】的目标距离太远（需距离1以内）' }
            }
        }
        // 危迫（韩馥）：普通锦囊指定其为目标后（合法性校验通过后），先摸至体力上限
        maybeHanfuWeipoOnTargets(state, general, card,
            extraTargetGeneral ? [...targets, extraTargetGeneral] : targets)
    }
    // 借刀杀人是双目标锦囊：持武器者 + 被要求出杀者，两者都受帷幕约束
    if (name === TrickCardName.BORROW_SWORD) {
        if (targets.length !== 2) return { error: '借刀杀人需要指定两名目标' }
        if (targets.some((t) => hasWeimu(t) && isBlackCard)) {
            return { error: '目标发动【帷幕】，不能被黑色锦囊指定' }
        }
    }
    if (name === TrickCardName.STEAL) {
        if (targets[0] === general) return { error: '不能对自己使用【顺手牵羊】' }
        // 雄乱（张绣）：对其使用牌无距离限制
        const stealXiongluanFree = general.xiongluanTurn === state.turnSerial
            && general.xiongluanTarget === state.generals.indexOf(targets[0])
        if (!stealXiongluanFree && !hasSkill(general, 'huangyueying_qicai')
            && !limuNoLimit(state, general, [targets[0]])
            && !wenkanNoLimit(state, general, [targets[0]])
            && !xianzhenNoLimit(state, general, [targets[0]])
            && !wukuangMiddleNoLimit(state, general, card)
            && !general.infiniteRangePhase
            && !(general.huxiaoNoRangeTurn !== undefined && general.huxiaoNoRangeTurn === state.turnSerial)
            && !huanggaiZhaxiangFreeCard(state, general)
            && !card.noRange
            && !(hasSkill(general, 'xuyou_mou_mouyou') && general.xuyouMouMouyouNoRangeTurn === state.turnSerial)
            && (general.hanfuJieyingActiveTurn === undefined || general.hanfuJieyingActiveTurn !== state.turnSerial)
            && !extra?.__sheyanAdded
            && !shanyuanEquipMost) {
            const rangeInfo = getAttackRange(general, targets[0], state.generals)
            if (rangeInfo.distance > 1) return { error: '目标距离太远（需距离1以内）' }
        }
    }
    if (name === TrickCardName.DUEL) {
        const target = targets[0]
        if (target && kongchengBlocksTarget(target)) {
            return { error: '目标发动【空城】，不能被决斗指定' }
        }
    }
    // 火攻：允许打自己（自己也是「有手牌的角色」）。
    // 校验必须放在下面「先移除手牌」之前——否则报错时这张牌已经进了弃牌堆，
    // 界面上就是我们看到的「提示不能使用、牌却从手里消失」。
    // 打自己时本牌会先离手，手牌数按付完这张之后算：只剩这一张时不成立。
    if (name === TrickCardName.FIRE_ATTACK && targets.length === 1) {
        const fireTarget = targets[0]
        if (!fireTarget || !fireTarget.alive) return { error: '【火攻】的目标须为存活角色' }
        const handAfterPay = fireTarget === general && cardIdx >= 0
            ? general.hand.length - 1
            : fireTarget.hand.length
        if (handAfterPay <= 0) return { error: '【火攻】的目标须有手牌' }
        if (hasWeimu(fireTarget) && isBlackCard) {
            return { error: `【${getGeneralName(fireTarget)}】发动【帷幕】，不能被黑色锦囊指定` }
        }
    }

    // 调虎离山：目标合法性必须在移除手牌之前校验，避免报错时牌已从手里消失
    if (name === TrickCardName.DIAOHU_LISHAN) {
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
    }
    // 舍宴（董允）：成为普通锦囊牌的目标时，可令此牌额外指定或取消一名目标。
    // 目标在结算前即已确定，故这里先询问、整张牌延迟结算（与求援同一模式）
    if (card.trickType === TrickType.INSTANT && !extra?.__sheyanResume
        && maybeSheyanDefer(state, general, card, targets, extra)) return

    // 试锋②（王越）：其他角色使用【决斗】指定目标后，若目标不包含王越，可询问改目标
    if (card.trickType === TrickType.INSTANT
        && maybeWangyueDeferDuelRetarget(state, general, card, targets, extra)) return

    // 识变②（吴懿）：使用普通锦囊时，可额外指定「同伴攻击范围内」的一名角色
    if (card.trickType === TrickType.INSTANT && !extra?.__wuyiShibianExtra
        && maybeWuyiShibianExtraTrick(state, general, card, targets, extra)) return
    // 共护（乐綝）最终增益：红色普通锦囊可额外指定一个目标
    if (maybeLechenEmpowerExtraTrick(state, general, card, targets, extra)) return

    // 好施（界鲁肃）：受益者成为普通锦囊牌的目标后，可交给鲁肃一张手牌
    if (card.trickType === TrickType.INSTANT) {
        for (const t of targets) maybeHaoshiGuard(state, t)
    }

    // 即时锦囊：统一先移除手牌（虚拟牌 cardIdx = -1，不移除任何手牌）
    // 迎驾（董昭）：先记账本回合使用过的锦囊牌名，再动牌（虚拟牌的「视为使用」同样算）
    noteDongzhaoYingjiaTrick(state, general, card)
    // 咏怀（阮籍）：即时锦囊登记本牌的显式目标（虚拟牌直接走这里的路径也覆盖；群体锦囊在各自分支补记）
    noteTargetedCardRecord(state, targets, card)
    if (cardIdx >= 0) general.hand.splice(cardIdx, 1)
    // 额外结算不重复入弃牌堆（主结算已入过；否则同一张牌会在弃牌堆出现两次）
    if (!isExtraTrickResolution(extra)) {
        card.usedTurnSerial = state.turnSerial
        card.usedByIndex = indexOfGeneral(state, general)
        // 试锋②获得此牌：牌已在王越手中，不再重复进入弃牌堆/中央区
        if (!extra?.__wangyueObtainedCard) {
            enterDiscardPile(state, card)
            markCentralCard(state, card)
        }
    }

    // 黄月英集智：立即摸牌（在无懈可击之前，摸到无懈可击可以使用）
    if (triggerJizhi) jizhiDrawOnce(state, general)

    // 谦逊（界陆逊）：成为唯一目标的普通锦囊时触发
    if (card.trickType === TrickType.INSTANT && targets.length === 1 && targets[0] !== general) {
        maybeQianxun(state, targets[0])
    }
    // 谦雅（孙乾）：成为锦囊牌的目标后即可发动，包含自己与多目标。
    // 牌堆展开目标的四个群体锦囊在各自分支内按名义目标询问（这里拿不到展开后的名单）。
    if (card.trickType === TrickType.INSTANT
        && name !== TrickCardName.BARBARIANS && name !== TrickCardName.ARROWS
        && name !== TrickCardName.HARVEST && name !== TrickCardName.PEACH_GARDEN
        && name !== TrickCardName.YIYI_DAILAO) {
        for (const t of targets) maybeQianya(state, t)
    }

    // 从谏（张绣）：成为目标数大于1的普通锦囊牌的目标时触发
    if (card.trickType === TrickType.INSTANT) {
        maybeCongjian(state, general, targets)
    }

    // switch 里每个 case 都需要同一批入参；拼一次供所有分支复用
    const trickArgs: TrickCaseArgs = {
        state, general, card, targets, triggerJizhi, isBlackCard, aoeExclude, extra,
    }
    switch (name) {
        case TrickCardName.DRAW_TWO: {
            const err = resolveTrickDrawTwo(trickArgs)
            if (err) return err
            break
        }
        case TrickCardName.DISMANTLE: {
            const err = resolveTrickDismantle(trickArgs)
            if (err) return err
            break
        }
        case TrickCardName.STEAL: {
            const err = resolveTrickSteal(trickArgs)
            if (err) return err
            break
        }
        case TrickCardName.CANDLE: {
            const err = resolveTrickCandle(trickArgs)
            if (err) return err
            break
        }
        case TrickCardName.NEAR_FAR: {
            const err = resolveTrickNearFar(trickArgs)
            if (err) return err
            break
        }
        case TrickCardName.FAR_REACH: {
            const err = resolveTrickFarReach(trickArgs)
            if (err) return err
            break
        }
        case TrickCardName.BINGLIN: {
            const err = resolveTrickBinglin(trickArgs)
            if (err) return err
            break
        }
        case TrickCardName.CHUYI: {
            const err = resolveTrickChuyi(trickArgs)
            if (err) return err
            break
        }
        case TrickCardName.SHUSHANG: {
            const err = resolveTrickShushang(trickArgs)
            if (err) return err
            break
        }
        case TrickCardName.SHUIYAN: {
            const err = resolveTrickShuiyan(trickArgs)
            if (err) return err
            break
        }
        case TrickCardName.CHENHUO: {
            const err = resolveTrickChenhuo(trickArgs)
            if (err) return err
            break
        }
        case TrickCardName.TUIXIN: {
            const err = resolveTrickTuixin(trickArgs)
            if (err) return err
            break
        }
        case TrickCardName.MANTIAN_GUOHAI: {
            const err = resolveTrickMantian(trickArgs)
            if (err) return err
            break
        }
        case TrickCardName.DIAOHU_LISHAN: {
            const err = resolveTrickDiaohu(trickArgs)
            if (err) return err
            break
        }
        case TrickCardName.YIYI_DAILAO: {
            const err = resolveTrickYiyi(trickArgs)
            if (err) return err
            break
        }
        case TrickCardName.DUEL: {
            if (targets.length !== 1) return { error: '需要指定目标' }
            const target = targets[0]
            addLog(state, `【${getGeneralName(general)}】向【${getGeneralName(target)}】发起${cardFullName(card)}`)

            // 父荫（诸葛瞻）：锁定技，成为【决斗】的目标后，
            // 若其手牌数不大于使用者，此牌对其无效（判据在 target-predicates）
            if (fuyinVoidsCard(target, general)) {
                addLog(state, `【${getGeneralName(target)}】发动【父荫】，【决斗】对其无效`)
                break
            }

            // 激昂（使用时立即询问，不受无懈影响）
            askJiang(state, general)
            askJiang(state, target)

            const gIdx = state.generals.indexOf(general)
            const tIdx = state.generals.indexOf(target)
            const effect: DeferredTrickEffect = { type: 'duel', userIndex: gIdx, targetIndex: tIdx, triggerJizhi: false, extra: { duelCardId: card.id } }
            const deferred = pushNegateCheck(state, card.name, gIdx, tIdx, getGeneralName(target), effect, undefined, card.id, card.unavoidable === true)
            if (!deferred) {
                executeDeferredTrickEffect(state, effect)
            }
            break
        }
        case TrickCardName.BARBARIANS: {
            addLog(state, `【${getGeneralName(general)}】使用${cardFullName(card)}`)

            // 群体锦囊从使用者开始按逆时针结算；只有统率三军允许改选方向
            const fixedDirection = (state.mode !== undefined && state.mode !== GameMode.CLASSIC)
                || isSpireVariant(state.variant)
            const direction = fixedDirection
                ? 'counterclockwise'
                : ((extra?.direction as string) || 'counterclockwise')
            let others = getTurnOrderedTargets(state, general, direction, false).filter(t => t.alive)
            if (aoeExclude.length > 0) {
                others = others.filter(t => !aoeExclude.includes(state.generals.indexOf(t)))
            }
            const gIdx = state.generals.indexOf(general)

            // 帷幕：跳过不能被黑色锦囊指定的角色
            if (isBlackCard) {
                others = others.filter(t => {
                    if (hasWeimu(t)) {
                        addLog(state, `【${getGeneralName(t)}】发动【帷幕】，免疫黑色锦囊【南蛮入侵】`)
                        return false
                    }
                    return true
                })
            }
            // 谦雅按名义目标触发；巨象/藤甲/智迟只是令牌无效
            const qianyaTargets = others.slice()
            card.resolvedTargetIndices = qianyaTargets.map(t => indexOfGeneral(state, t))
            // 咏怀（阮籍）：【南蛮入侵】按名义目标记账
            noteTargetedCardRecord(state, qianyaTargets, card)

            // 巨象（界祝融）：【南蛮入侵】对其无效
            others = others.filter(t => {
                if (hasSkill(t, 'zhurong_juxiang')) {
                    addLog(state, `【${getGeneralName(t)}】发动【巨象】，【南蛮入侵】对其无效`)
                    return false
                }
                return true
            })

            // 祸首①（界孟获）：【南蛮入侵】对其无效
            others = others.filter(t => {
                if (hasSkill(t, 'menghuo_jie_huoshou')) {
                    addLog(state, `【${getGeneralName(t)}】发动【祸首】，【南蛮入侵】对其无效`)
                    return false
                }
                return true
            })

            // 藤甲：南蛮入侵（普通伤害）无效
            others = others.filter(t => {
                const tArmor = effectiveArmorOf(state, t)
                if (tArmor?.card.name === EquipmentCardName.VINE) {
                    addLog(state, `【${getGeneralName(t)}】的【藤甲】使【南蛮入侵】无效`)
                    noteTongshangArmorEffect(state, t, tArmor.shared)
                    return false
                }
                return true
            })

            // 智迟（陈宫）：普通锦囊牌对其无效
            others = others.filter(t => {
                if (isZhichiImmune(state, t)) {
                    addLog(state, `【${getGeneralName(t)}】的【智迟】使【南蛮入侵】对其无效`)
                    return false
                }
                return true
            })

            // 象阵①（花鬘）：【南蛮入侵】对其无效
            others = others.filter(t => {
                if (xiangzhenNamanImmune(t)) {
                    addLog(state, `【${getGeneralName(t)}】的【象阵】使【南蛮入侵】对其无效`)
                    return false
                }
                return true
            })

            for (let i = others.length - 1; i >= 0; i--) {
                const tIdx = state.generals.indexOf(others[i])
                triggerJianjiang(state, others[i], general)
                if (hasSkill(others[i], 'wangyi_zhenlie') || hasSkill(others[i], 'wangyi_jie_zhenlie')) {
                    const zhenlieJie = hasSkill(others[i], 'wangyi_jie_zhenlie')
                    state.pendingResponseQueue.unshift({
                        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                        targetGeneralIndex: tIdx,
                        context: {
                            skillId: zhenlieJie ? 'wangyi_jie_zhenlie' : 'wangyi_zhenlie',
                            skillName: '贞烈',
                            description: zhenlieJie
                                ? '失去1点体力，令【南蛮入侵】对你无效，然后获得其一张牌或于本回合结束阶段发动“秘计”'
                                : '失去1点体力，令【南蛮入侵】对你无效，然后弃置来源一张牌',
                            attackerIndex: gIdx,
                            wangyi_zhenlie_aoe: { responseType: ResponseType.AOE_ATTACK, sourceIndex: gIdx, cardId: card.id, cardName: cardDisplayName(card) },
                        },
                    })
                    continue
                }
                const aoeCtx = {
                    sourceGeneralIndex: gIdx,
                    sourceCardId: card.id,
                    needsNegate: true,
                    trickCardName: card.name,
                    trickTargetName: getGeneralName(others[i]),
                    quyi_fuqi_noRespond: fuqiBlocksResponse(state, gIdx, tIdx) || undefined,
                    unavoidable: card.unavoidable === true || undefined,
                }
                if (enqueueDanlaoAoePrompt(state, card, others[i], {
                    responseType: ResponseType.AOE_ATTACK,
                    sourceIndex: gIdx,
                    cardId: card.id,
                    cardName: cardDisplayName(card),
                    pendingContext: aoeCtx,
                })) continue
                state.pendingResponseQueue.unshift({
                    type: ResponseType.AOE_ATTACK,
                    targetGeneralIndex: tIdx,
                    context: aoeCtx,
                })
            }
            // 名义目标里被藤甲/智迟等判为无效、未进入上面循环的杨修，仍可发动【啖酪】
            for (const qt of qianyaTargets) {
                if (!others.includes(qt)) {
                    enqueueDanlaoAoePrompt(state, card, qt, {
                        responseType: ResponseType.AOE_ATTACK,
                        sourceIndex: gIdx,
                        cardId: card.id,
                        cardName: cardDisplayName(card),
                    })
                }
            }

            // 从谏（张绣）：成为多目标普通锦囊牌的目标时触发（unshift 到最前，优先于各目标响应）
            // 舍宴（董允）：成为普通锦囊牌的目标时，可令此牌对另一名目标无效
            for (const syT of others) {
                if (!hasSkill(syT, 'dongyun_sheyan')) continue
                const syOthers = others
                    .filter((o) => o !== syT && o.alive)
                    .map((o) => state.generals.indexOf(o))
                if (syOthers.length === 0) continue
                state.pendingResponseQueue.unshift({
                    type: ResponseType.SKILL_CHOOSE_TARGET,
                    targetGeneralIndex: state.generals.indexOf(syT),
                    context: {
                        skillId: 'dongyun_sheyan',
                        skillName: '舍宴',
                        description: '选择一名其他目标，令此牌对其无效',
                        candidateIndices: syOthers,
                        dongyun_sheyan_cardName: card.name,
                    },
                })
                addLog(state, `【${getGeneralName(syT)}】可发动【舍宴】`)
            }
            // 谦雅（孙乾）：成为【南蛮入侵】的目标后（入队顺序使其先于各目标响应）
            for (const t of qianyaTargets) maybeQianya(state, t)
            maybeCongjian(state, general, others)

            // 巨象②（界祝融）：其他角色使用的【南蛮入侵】结算后置入弃牌堆时，获得之
            for (const t of state.generals) {
                if (!t.alive || t === general || !hasSkill(t, 'zhurong_juxiang')) continue
                const jxIdx = state.discard.lastIndexOf(card)
                if (jxIdx < 0) break
                state.discard.splice(jxIdx, 1)
                clearCentralMark(card)
                t.hand.push(card)
                addLog(state, `【${getGeneralName(t)}】发动【巨象】，获得${cardFullName(card)}`)
                break
            }
            break
        }
        case TrickCardName.ARROWS: {
            const err = resolveTrickArrows(trickArgs)
            if (err) return err
            break
        }
        // NEGATE 已在 switch 前处理
        case TrickCardName.PEACH_GARDEN: {
            addLog(state, `【${getGeneralName(general)}】使用${cardFullName(card)}`)

            // 群体锦囊从使用者开始按逆时针结算；只有统率三军允许改选方向
            const fixedDirection = (state.mode !== undefined && state.mode !== GameMode.CLASSIC)
                || isSpireVariant(state.variant)
            const direction = fixedDirection
                ? 'counterclockwise'
                : ((extra?.direction as string) || 'counterclockwise')
            const allWithSelf = getTurnOrderedTargets(state, general, direction, true)
                .filter(t => !aoeExclude.includes(state.generals.indexOf(t)))
            const gIdx = state.generals.indexOf(general)
            // 谦雅按名义目标触发（满血/智迟也已成为目标）
            const qianyaTargets = allWithSelf.filter(t => t.alive)
            card.resolvedTargetIndices = qianyaTargets.map(t => indexOfGeneral(state, t))
            // 咏怀（阮籍）：【桃园结义】按名义目标记账
            noteTargetedCardRecord(state, qianyaTargets, card)

            // 满血角色无需结算，也不必为其询问无懈可击
            // 智迟（陈宫）：普通锦囊牌对其无效，不参与回复
            const healTargets = allWithSelf.filter(t => {
                if (isZhichiImmune(state, t)) {
                    addLog(state, `【${getGeneralName(t)}】的【智迟】使【桃园结义】对其无效`)
                    return false
                }
                return t.alive && t.hp < t.maxHp
            })
            if (healTargets.length === 0) {
                addLog(state, '所有角色均已满血，【桃园结义】没有产生效果')
                for (const t of qianyaTargets) {
                    maybeQianya(state, t)
                    enqueueDanlaoAoePrompt(state, card, t, {
                        responseType: ResponseType.PEACH_GARDEN_HEAL,
                        sourceIndex: gIdx,
                        cardId: card.id,
                        cardName: cardDisplayName(card),
                    })
                }
                break
            }

            // 与南蛮/万箭保持一致：为每个目标入队 pending，逐目标开无懈窗口
            for (let i = healTargets.length - 1; i >= 0; i--) {
                const t = healTargets[i]
                const tIdx = state.generals.indexOf(t)
                const healCtx = {
                    sourceGeneralIndex: gIdx,
                    sourceCardId: card.id,
                    needsNegate: true,
                    trickCardName: card.name,
                    trickTargetName: getGeneralName(t),
                }
                if (enqueueDanlaoAoePrompt(state, card, t, {
                    responseType: ResponseType.PEACH_GARDEN_HEAL,
                    sourceIndex: gIdx,
                    cardId: card.id,
                    cardName: cardDisplayName(card),
                    pendingContext: healCtx,
                })) continue
                state.pendingResponseQueue.unshift({
                    type: ResponseType.PEACH_GARDEN_HEAL,
                    targetGeneralIndex: tIdx,
                    context: healCtx,
                })
            }
            // 满血/未列入回复的杨修仍是此牌目标，可发动【啖酪】
            for (const t of qianyaTargets) {
                if (!healTargets.includes(t)) {
                    enqueueDanlaoAoePrompt(state, card, t, {
                        responseType: ResponseType.PEACH_GARDEN_HEAL,
                        sourceIndex: gIdx,
                        cardId: card.id,
                        cardName: cardDisplayName(card),
                    })
                }
            }
            // 谦雅（孙乾）：成为【桃园结义】的目标后
            for (const t of qianyaTargets) maybeQianya(state, t)
            break
        }
        case TrickCardName.HARVEST: {
            const err = resolveTrickHarvest(trickArgs)
            if (err) return err
            break
        }
        case TrickCardName.FIRE_ATTACK: {
            const err = resolveTrickFireAttack(trickArgs)
            if (err) return err
            break
        }
        case TrickCardName.IRON_CHAIN: {
            const err = resolveTrickIronChain(trickArgs)
            if (err) return err
            break
        }
        case TrickCardName.BORROW_SWORD: {
            const err = resolveTrickBorrowSword(trickArgs)
            if (err) return err
            break
        }
        default:
            return { error: `尚未实现该锦囊：${name}` }
    }

    // 奋威询问放在所有目标响应入队之后，确保先决定是否令己方目标无效
    if (fenweiPending) state.pendingResponseQueue.unshift(fenweiPending)

    // 谋溃（界伏完）：使用任意牌指定其他角色为目标后逐目标询问；
    // 结算标记由 pushMoukuiJingSettle 排在所有目标响应之后统一检查
    const moukuiJingTargets = moukuiJingUseTargets(state, general, card, targets, aoeExclude)
    if (moukuiJingTargets.length > 0) {
        triggerMoukuiJingOnUse(state, general, card, moukuiJingTargets)
        pushMoukuiJingSettle(state, general, card)
    }
    // 忠勇（界周仓）：红色伤害锦囊结算完成后的检查排在本张牌所有目标响应之后
    pushZhongyongJieTrickSettle(state, general, card)
}


// ─── 装备牌 ──────────────────────────────────────────────────

export function handleEquipCard(
    state: GameState,
    general: GeneralInstance,
    card: Card,
    cardIdx: number
): { error: string } | void {
    const slot = card.equipSlot
    if (!slot) return { error: '装备牌槽位未定义' }
    // 废除的装备栏不能上装备（夺锐 / 雄乱 / 维律）
    if ((general.abolishedSlots ?? []).includes(slot)) {
        return { error: '该装备栏已被废除，不能装备' }
    }

    // cardIdx < 0 表示牌不来自手牌（从弃牌堆/装备区取出后直接使用），此时不能误删最后一张手牌。
    if (cardIdx >= 0) general.hand.splice(cardIdx, 1)

    // 孙尚香枭姬：失去装备区牌时摸 2 张
    const oldEquip = general.equip[slot]
    if (oldEquip) {
        clearEquipSlot(state, general, slot, { byUse: true })
        pushReplacedEquip(state, oldEquip)
        triggerXiaoji(state, general)
        triggerNishou(state, general, oldEquip)
    }

    general.equip[slot] = card
    if (slot === EquipSlot.WEAPON) general.weaponEquipTurn = state.turnSerial ?? 0
    addLog(state, `【${getGeneralName(general)}】装备了${cardFullName(card)}`)
    triggerCongshi(state, general)
    runEquipEnterHooks(state, general, card)
}

// ─── 锦囊牌结算实现（自 card-play.ts 纯搬迁）──────────────────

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


/** 远交近攻：对一名与你势力不同的角色使用，其摸一张牌，然后你摸三张牌 */
export function resolveTrickFarReach(a: TrickCaseArgs): { error: string } | void {
    const { state, general, card, targets } = a
    if (targets.length !== 1) return { error: '需要指定一名与你势力不同的角色' }
    const target = targets[0]
    if (target === general) return { error: '不能对自己使用【远交近攻】' }
    if (target.faction === general.faction) return { error: '【远交近攻】只能指定势力不同的角色' }
    const gIdx = state.generals.indexOf(general)
    const tIdx = state.generals.indexOf(target)
    addLog(state, `【${getGeneralName(general)}】对【${getGeneralName(target)}】使用${cardFullName(card)}`)
    const effect: DeferredTrickEffect = {
        type: 'far_reach', userIndex: gIdx, targetIndex: tIdx, triggerJizhi: false,
        extra: { effectLabel: TrickCardName.FAR_REACH },
    }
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


const binglinFinishCallbacks = new Map<string, () => void>()
let binglinFinishSeq = 0

/** 兵临城下：展示牌堆顶四张牌，逐张使用其中的【杀】，其余按原顺序放回牌堆顶 */
export function startBinglin(state: GameState, caster: GeneralInstance, targetIdx: number, onFinish?: () => void): void {
    const revealed = state.deck.splice(0, Math.min(4, state.deck.length))
    if (revealed.length === 0) {
        addLog(state, `【${getGeneralName(caster)}】【兵临城下】牌堆为空，无事发生`)
        onFinish?.()
        return
    }
    addLog(state, `【${getGeneralName(caster)}】【兵临城下】展示牌堆顶${revealed.length}张牌：${revealed.map(c => cardFullName(c)).join('、')}`)
    binglinStep(state, caster, targetIdx, revealed, 0, [], onFinish)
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
    onFinish?: () => void,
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
            const finishToken = onFinish ? `binglin_finish_${++binglinFinishSeq}` : undefined
            if (finishToken && onFinish) binglinFinishCallbacks.set(finishToken, onFinish)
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
                    ...(finishToken ? { rogue_binglin_next_finishToken: finishToken } : {}),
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
    onFinish?.()
}


/** 兵临城下的自动执行续跑入口（auto-execute 表回调） */
export function binglinResume(state: GameState, caster: GeneralInstance, ctx: PendingContext): void {
    const targetIdx = (ctx.rogue_binglin_next_targetIndex as number) ?? -1
    const revealed = (ctx.rogue_binglin_next_cards as Card[]) ?? []
    const from = (ctx.rogue_binglin_next_index as number) ?? 0
    const usedIds = (ctx.rogue_binglin_next_usedIds as string[]) ?? []
    const token = ctx.rogue_binglin_next_finishToken as string | undefined
    const onFinish = token ? binglinFinishCallbacks.get(token) : undefined
    if (token) binglinFinishCallbacks.delete(token)
    binglinStep(state, caster, targetIdx, revealed, from, usedIds, onFinish)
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
    const allWithSelf = getTurnOrderedTargets(state, general, direction, true)
        .filter(t => !aoeExclude.includes(state.generals.indexOf(t)))
    // 谦雅按名义目标触发（智迟只是令牌无效，角色仍已成为目标）
    const qianyaTargets = allWithSelf.filter(t => t.alive)
    card.resolvedTargetIndices = qianyaTargets.map(t => indexOfGeneral(state, t))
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
        const harvestCtx = {
            sourceGeneralIndex: gIdx,
            sourceCardId: card.id,
            needsNegate: true,
            trickCardName: card.name,
            trickTargetName: getGeneralName(alive[i]),
        }
        if (enqueueDanlaoAoePrompt(state, card, alive[i], {
            responseType: ResponseType.HARVEST_PICK,
            sourceIndex: gIdx,
            cardId: card.id,
            cardName: cardDisplayName(card),
            pendingContext: harvestCtx,
        })) continue
        state.pendingResponseQueue.unshift({
                    type: ResponseType.HARVEST_PICK,
                    targetGeneralIndex: tIdx,
                    context: harvestCtx,
                })
    }
    // 智迟等未进入正式结算的杨修仍是【五谷丰登】目标，可发动【啖酪】放弃取牌
    for (const t of qianyaTargets) {
        if (!alive.includes(t)) {
            enqueueDanlaoAoePrompt(state, card, t, {
                responseType: ResponseType.HARVEST_PICK,
                sourceIndex: gIdx,
                cardId: card.id,
                cardName: cardDisplayName(card),
            })
        }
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
    // 【铁索连环】常规最多两名目标；乱战（蹋顿）黑色铁索可额外选择 X 名目标；爬塔“锁江连舟”战法会放开上限
    const lhMaxTargets = general.ironChainAnyTargets ? 99 : 2 + luanzhanExtraTargetCount(general, card) + (card.yanbaihuJiliTargets?.length ?? 0)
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
    if (targets.length === 0 || targets.length > 2 + (card.yanbaihuJiliTargets?.length ?? 0)) {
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
    const ordered = getTurnOrderedTargets(state, general, direction, true)
    const named = ordered.filter(t => t.alive && t.faction === general.faction
        && !aoeExclude.includes(state.generals.indexOf(t))
        && !t.wenjiShadow && !t.diaohuShadow
        && (t === general || t.jianEImmuneThisTurn !== true)
        && !(t !== general && (card.suit === CardSuit.SPADE || card.suit === CardSuit.CLUB) && hasWeimu(t)))
    if (named.length === 0) {
        addLog(state, `【${getGeneralName(general)}】使用${cardFullName(card)}，没有目标`)
        return
    }
    // 寄篱（严白虎）：红色普通锦囊指定距离1的角色时，严白虎也成为【以逸待劳】目标
    maybeYanbaihuJiliTrick(state, general, card, named)
    card.resolvedTargetIndices = named.map(t => state.generals.indexOf(t))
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


/**
 * 试锋②（王越）询问续接：同意时把【决斗】从使用者手牌交给王越并把目标改为王越，
 * 再按原使用者重新启动这张【决斗】的结算；拒绝时按原目标正常结算。
 */
export function resumeWangyueDuelUse(
    state: GameState,
    casterIndex: number,
    cardId: string,
    targetIndices: number[],
    accept: boolean,
): void {
    const caster = state.generals[casterIndex]
    if (!caster?.alive) return
    const handIdx = caster.hand.findIndex(c => c.id === cardId)
    if (handIdx < 0) return
    const card = caster.hand[handIdx]
    if (!accept) {
        const originalTargets = targetIndices
            .map(i => state.generals[i])
            .filter((g): g is GeneralInstance => !!g?.alive)
        if (originalTargets.length === 0) return
        handleTrickCard(state, caster, card, handIdx, originalTargets, { __wangyueRetargetResume: true })
        return
    }
    const owner = state.generals.find(g => g.alive && g !== caster && hasSkill(g, 'wangyue_shifeng'))
    if (!owner) {
        const originalTargets = targetIndices
            .map(i => state.generals[i])
            .filter((g): g is GeneralInstance => !!g?.alive)
        if (originalTargets.length > 0) handleTrickCard(state, caster, card, handIdx, originalTargets, { __wangyueRetargetResume: true })
        return
    }
    caster.hand.splice(handIdx, 1)
    owner.hand.push(card)
    owner.wangyueShifengRetargetTurn = state.turnSerial
    addLog(state, `【${getGeneralName(owner)}】发动【试锋】，获得【${getGeneralName(caster)}】使用的${cardFullName(card)}，并将目标改为自己`)
    const res = handleTrickCard(state, caster, card, -1, [owner], {
        __wangyueRetargetResume: true,
        __wangyueObtainedCard: true,
    })
    if (!(res && typeof res === 'object' && 'error' in res)) {
        triggerWangyueCardResolved(state, caster, card, [owner])
    }
}
