/**
 * 锦囊与装备的使用结算：`handleTrickCard`（含目标合法性、延时锦囊入判定区）与 `handleEquipCard`。
 */
import { GameState, GeneralInstance, Card, TurnPhase, GameMode, ResponseType, PendingResponse, BasicCardName, TrickCardName, TrickType, EquipSlot, CardSuit, Faction, IntentUseSkill, IntentRespond, CardCategory, EquipmentCardName, SkillType, SkillTrigger, isSpireVariant } from 'sgsoffline-shared'
import { addLog, getActiveGeneral, getAttackRange, isSlashLikeCard } from '../game-state'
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
import type { MoukuiJingMark } from '../transient-marks'
import type { DamageOpts } from '../damage-opts'
import { pushNegateCheck, isExtraTrickResolution, type DeferredTrickEffect } from '../negate'
import { applySlashPreHooks } from '../rule-hooks'
import { runEquipEnterHooks } from './equip-enter-hooks'
import { beginExtraActionPhase, enterDiscardPhaseOrSkip } from '../turn-manager'
import { discardCardsOf, cardCategoryLabel, cardKeepValue, checkTuntian, clearEquipSlot, currentPhaseKey, currentRound, equipCardsOf, expansionCardUseBlocked, generalAttackRange, findCardAnywhere, findCardInHandOrEquip, hasCardInArea, hasSkill, hasWeimu, indexOfGeneral, isHongyanHeart, isUniqueHandMax, isWithinDistanceOne, lowValueCard, markGoude, recoverHp, renjieMarksOf, sameClan, seatOrderFrom, slashQuota, spendRenjie, triggerXiaoji, pushReplacedEquip, virtualCardRegistry, zhanshenEffect, clearZhenyuOnHandBasic, limuNoLimit, slashIgnoresQuota, wenkanNoLimit, wineUsableThisTurn, xianzhenExtraTarget, xianzhenIgnoresArmor, xianzhenNoLimit } from './base'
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
import { maybeChendengZhouxuanOnCard, maybeDaqiaoMouLiuli, maybeWenpinShouyu } from './huanjie-skills'
import { maybeGuanyuMouDuoshouUse, maybeLiujinQixinUse, maybeZhongyuZhidui } from './liujinliupei-skills'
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
import { maybeQianxun, maybeQianya, dispatchCardUse, maybeHaoshiGuard, maybeSheyanDefer, TrickCaseArgs, resolveTrickDrawTwo, resolveTrickDismantle, resolveTrickSteal, resolveTrickCandle, resolveTrickNearFar, resolveTrickBinglin, resolveTrickChuyi, resolveTrickShushang, resolveTrickShuiyan, resolveTrickChenhuo, resolveTrickTuixin, resolveTrickMantian, resolveTrickHarvest, resolveTrickFireAttack, resolveTrickIronChain, resolveTrickBorrowSword, resolveTrickDiaohu, resolveTrickYiyi, yiyiTargetIndices, triggerMoukuiJingOnUse, moukuiJingUseTargets, pushMoukuiJingSettle, fenweiOptions, getDirectionalTargets, triggerJianjiang, markJianETargets, maybeDanyi, triggerCongshi } from './card-play'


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
        if (targets.length !== 1) return { error: '延时锦囊需要指定一个目标' }
        const target = targets[0]

        // 帷幕：贾诩不能被黑色锦囊指定
        if (hasWeimu(target) && (card.suit === CardSuit.SPADE || card.suit === CardSuit.CLUB)) {
            return { error: '目标发动【帷幕】，不能被黑色锦囊指定' }
        }

        // 雄乱（张绣）：判定区已废除
        if (target.abolishedJudgeZone) {
            return { error: `【${getGeneralName(target)}】的判定区已废除（雄乱），不能指定` }
        }

        // 闪电只能对自己使用（判定区由自己承担判定风险）
        if (card.name === TrickCardName.LIGHTNING && target !== general) {
            return { error: '【闪电】只能对自己使用' }
        }

        // 兵粮寸断距离限制：距离 ≤ 1（奇才/立牧无视距离限制）
        if (card.name === TrickCardName.SUPPLY_SHORTAGE) {
            if (!hasSkill(general, 'huangyueying_qicai') && !limuNoLimit(state, general, [target])
                && !wenkanNoLimit(state, general, [target])
                && !xianzhenNoLimit(state, general, [target])) {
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

    if (name === TrickCardName.DISMANTLE || name === TrickCardName.STEAL
        || name === TrickCardName.DUEL || name === TrickCardName.NEAR_FAR
        || name === TrickCardName.BINGLIN || name === TrickCardName.CHUYI
        || name === TrickCardName.SHUIYAN || name === TrickCardName.CHENHUO
        || name === TrickCardName.TUIXIN) {
        // 巧说（界简雍）：拼点赢后，单一目标锦囊可以增加一个目标，第二个目标在本牌结算后单独再结算一次
        const qiaoshuoExtra = hasSkill(general, 'jianyong_qiaoshuo') && general.qiaoshuoWin
            && targets.length === 2 ? targets[1] : undefined
        // 陷阵（界高顺）：拼点赢后，普通锦囊同样可以额外指定该角色为目标
        const xianzhenTrickExtra = xianzhenExtraTarget(state, general)
        const xianzhenExtra = xianzhenTrickExtra && targets.length === 2 && targets.includes(xianzhenTrickExtra)
            ? xianzhenTrickExtra : undefined
        // 祈禳（诸葛果）：本回合使用因祈禳获得的普通锦囊可多选择一个目标
        const qirangExtra = card.zhugeguoQirangExtraTarget && targets.length === 2 ? targets[1] : undefined
        // 谮毁（界孙鲁班）：选项2令另一名角色也成为此牌的目标
        const sunlubanExtra = card.sunlubanJieExtraTarget && targets.length === 2 ? targets[1] : undefined
        const extraTargetGeneral = qiaoshuoExtra ?? xianzhenExtra ?? qirangExtra ?? sunlubanExtra
        // 帼武③（吕玲绮）：本阶段使用普通锦囊牌可以多指定至多两个目标
        const guowuExtraCount = (general.lvlingqiGuowuExtraTargets ?? 0)
        const guowuExtras = !extraTargetGeneral && guowuExtraCount > 0 && targets.length > 1
            ? targets.slice(1, 1 + guowuExtraCount) : []
        if (targets.length !== 1 && !extraTargetGeneral && guowuExtras.length === 0) return { error: '需要指定一名目标' }
        if (extraTargetGeneral) {
            state.pendingResponseQueue.push({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: state.generals.indexOf(extraTargetGeneral),
                context: {
                    autoExecute: true,
                    skillId: 'extra_target_use',
                    skillName: qiaoshuoExtra ? '巧说' : xianzhenExtra ? '陷阵' : sunlubanExtra ? '谮毁' : '祈禳',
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
                || general.infiniteRangePhase === true
            if (!tuixinFree && getAttackRange(general, target, state.generals).distance > 1) {
                return { error: '【推心置腹】的目标距离太远（需距离1以内）' }
            }
        }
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
            && !general.infiniteRangePhase
            && !(general.huxiaoNoRangeTurn !== undefined && general.huxiaoNoRangeTurn === state.turnSerial)
            && !card.noRange
            && !extra?.__sheyanAdded) {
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
        state.discard.push(card)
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
            addLog(state, `【${getGeneralName(general)}】向【${getGeneralName(target)}】发起【决斗】`)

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
            let others = getDirectionalTargets(state, general, direction).filter(t => t.alive)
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
                if (t.equip.armor?.name === EquipmentCardName.VINE) {
                    addLog(state, `【${getGeneralName(t)}】的【藤甲】使【南蛮入侵】无效`)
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
                state.pendingResponseQueue.unshift({
                    type: ResponseType.AOE_ATTACK,
                    targetGeneralIndex: tIdx,
                    context: {
                        sourceGeneralIndex: gIdx,
                        sourceCardId: card.id,
                        needsNegate: true,
                        trickCardName: card.name,
                        trickTargetName: getGeneralName(others[i]),
                        quyi_fuqi_noRespond: fuqiBlocksResponse(state, gIdx, tIdx) || undefined,
                        unavoidable: card.unavoidable === true || undefined,
                    },
                })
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
            const allTargets = getDirectionalTargets(state, general, direction)
            const allWithSelf = [general, ...allTargets]
                .filter(t => !aoeExclude.includes(state.generals.indexOf(t)))
            const gIdx = state.generals.indexOf(general)
            // 谦雅按名义目标触发（满血/智迟也已成为目标）
            const qianyaTargets = allWithSelf.filter(t => t.alive)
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
                for (const t of qianyaTargets) maybeQianya(state, t)
                break
            }

            // 与南蛮/万箭保持一致：为每个目标入队 pending，逐目标开无懈窗口
            for (let i = healTargets.length - 1; i >= 0; i--) {
                const t = healTargets[i]
                const tIdx = state.generals.indexOf(t)
                state.pendingResponseQueue.unshift({
                    type: ResponseType.PEACH_GARDEN_HEAL,
                    targetGeneralIndex: tIdx,
                    context: {
                        sourceGeneralIndex: gIdx,
                        sourceCardId: card.id,
                        needsNegate: true,
                        trickCardName: card.name,
                        trickTargetName: getGeneralName(t),
                    },
                })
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

    general.hand.splice(cardIdx, 1)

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


