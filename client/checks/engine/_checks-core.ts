/**
 * 单机引擎回归检查：npm run check --workspace=client
 * 全部用例使用固定随机种子，失败时退出码非 0。
 */
import {
    Faction, TurnPhase, CardSuit, CardCategory, ActionUnitType,
    BasicCardName, TrickCardName, TrickType, EquipSlot, EquipmentCardName, ResponseType,
} from 'sgsoffline-shared'
import { pendingCtx } from '../../src/engine/pending-context'
import { getHandLimit, getAttackRange, toClientView, addLog, maybeChunlaoPickup } from '../../src/engine/game-state'
import { getGeneralById, getSkillDefById, BRAWL_POOL_IDS, BALANCE_POOL_IDS, BALANCE_EXT_POOL_IDS, CLASSIC_POOL_IDS, skillBaseId } from '../../src/engine/generals'
import { POSITION_ROLE_BY_ID, positionRoleOf } from '../../src/engine/position-roles'
import { GENERAL_ARCHETYPE_LIST } from '../../src/engine/general-archetypes'
import { GENERAL_TAGS } from '../../src/engine/general-tags'
import {
    dealDamage, handleRespond, handleUseCard, handleUseSkill, handleNegateRespond, negateWindowTimeout, processAutoExecutePending,
    triggerJiangJieDiscard, triggerQingzheng, triggerShuzhiChoose, loseHp, syncCardState, triggerGoude,
    markDaili, triggerDaili, maybeZhuri, kingdomOf, maybePingjian, performSkillJudge, maybeHongyuan,
    maybeZongxuan, triggerQiaojiChoose, tryResetChain, triggerKudu, triggerKuduDraw, triggerJueTu,
    triggerYuzhiRoundStart, triggerYuzhiRoundEnd, triggerJieliEnd,
    triggerJianjiTurnEnd, triggerJianyuanChenya, resolveLuoshenJudge,
    triggerCongshi, triggerLipanTurnEnd, triggerChumingTurnEnd,
    maybeBolanActionPhasePrompt, expireBolan, triggerKingdomChoose,
    maybeXiongjinActionStart, maybeXiongjinDiscardPhase, maybeJinjinReturn, maybeShijiEnd, maybeSilunPrep,
    maybeShanduanPhase, maybeHuaiyuanLosses, maybeHuaiyuanDeathTransfer, maybeWeishuDraw, maybeWeishuDiscard,
    askLuoying, maybeTianfengSijian, noteExpansionCardUsed, triggerLonglin, chainGeneral,
} from '../../src/engine/game-actions'
import { cardNameLength } from '../../src/engine/card-name-length'
import { runEndPhaseSkills } from '../../src/engine/turn-end-phase'
import { runDrawPhase } from '../../src/engine/turn-phase-flow'
import { trickTargetAllowed } from '../../src/engine/legal-actions'
import { runRangeFreeHooks } from '../../src/engine/game-actions/legal-target-hooks'
import { liubaOwnerIndex, liuzhuanAllowsTarget } from '../../src/engine/liuzhuan-predicates'
import { wumouBlocked, wumouPay } from '../../src/engine/fanxin-predicates'
import { drawForGeneral, checkMingzhe, removeCardFromHandOrEquip, triggerNishou } from '../../src/engine/game-actions/damage'
import { maybeJieQingxiOnUse } from '../../src/engine/game-actions/caoxiu-skills'
import { enterDyingState, resolveYanghuiyuQuanfengDeath } from '../../src/engine/game-actions/dying'
import { restoreOriginalCard } from '../../src/engine/game-actions/responses/shared'
import { beginMatchLog, captureSnapshot, detectKeyEvents } from '../../src/engine/match-log'
import { ensureBattleStats, noteDeckDraws } from '../../src/engine/combat-stats'
import { createLocalMatch, localDeployGenerals, HUMAN_PLAYER_ID, HUMAN2_PLAYER_ID, AI_PLAYER_ID } from '../../src/engine/local-match'
import { createPairMatch, pairPickGeneral } from '../../src/modes/HappyPair/pair-match'
import { createLandlordMatch, landlordPickGeneral } from '../../src/modes/FightTheLandlord/landlord-match'
import { skillUseBlocked } from '../../src/engine/skill-limit'
import {
    finishJudgePhaseAndContinue, handleEndTurn, finishTurn, chooseActionUnit, handleYieldChoice, handleDiscard,
    runTurnStart, enterDiscardPhaseOrSkip, beginActionPhase, startJudgePhase, judgeInterveneSkillName,
    continueEndPhase,
} from '../../src/engine/turn-manager'
import { generalHasSkill } from '../../src/engine/skill-state'
import { runSelfPlayGame } from '../../src/engine/selfplay'
import { aiAct, aiDraft, aiRespond, keepValueInContext, takePlayTrace } from '../../src/engine/local-ai'
import { classifyMistake } from './_mistakes'
import { atLeastOneChance, expectedSlashes, KEY_CARD_COUNTS } from '../../src/engine/deck-meta'
import { drawCards, ensureDeck } from '../../src/engine/deck'
import { bestGiftTarget, bestGiftTargetByNeed, cardFit, cardNeedScore, damageBackfire } from '../../src/engine/ai-synergy'
import { analyzeStrategy } from '../../src/engine/ai-strategy'
import { chainSplashValue, delayedSuccessChance, dodgeHoldValue, evaluateAoe, negateRisk, predictAoe, predictDuel, predictSlash, slashDamageAgainst, teamView } from '../../src/engine/ai-forecast'
import { judgeFavorable, planGuanxing } from '../../src/engine/ai-guanxing'
import { damageAppetite, damageSeverity, damageTriggerValue, effectiveDamage } from '../../src/engine/ai-damage'
import { duplicateKeepDelta, keepTieBreak, skillKeepDelta } from '../../src/engine/ai-keep'
import { loadPatchBank } from '../../src/engine/ai-variant'
import { estimateAction, presetPriority, turnValueOf } from '../../src/engine/ai-policy'
import { detectObjective } from '../../src/engine/ai-objective'
import {
    enemyPlans, guessHand, handDodgeChance, knownHand, poolView, predictEnemyTurn, rememberCards,
    teamResource,
} from '../../src/engine/ai-memory'
import {
    activeAbility, healthState, identityValue, passiveAbility, tauntPresetOf, tauntScore, tauntVector,
} from '../../src/engine/ai-taunt'
import { noteDecline } from '../../src/engine/public-events'
import { GENERAL_IMAGE } from '../../src/data/generalImages'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'
import { markCentralCard } from '../../src/engine/game-actions/base'

console.log('[乱斗池武将]')

const tableCardCount = (s: any): number => {
    let n = s.deck.length + s.discard.length + (s.harvestPool?.length ?? 0)
    for (const g of s.generals) {
        n += g.hand.length + g.judgeZone.length
        n += Object.values(g.equip ?? {}).filter(Boolean).length
        n += g.generalPile?.length ?? 0
    }
    return n
}

console.log('[乱斗池武将]')
{
    const ids = BRAWL_POOL_IDS
    const missing = ids.filter((id) => !getGeneralById(id))
    check('池内武将均有定义', missing.length === 0, missing)
    check('池内无重复', new Set(ids).size === ids.length)
    const unregistered = ids.filter((id) => positionRoleOf(id).source === 'fallback')
    check('池内武将均有定位来源', unregistered.length === 0, unregistered)
    check('界版已替换乱斗池旧版',
        ids.includes('jushou_jie') && ids.includes('lusu_jie') && ids.includes('guanyu_jie'))
    check('乱斗池使用界乐进 / 界诸葛恪',
        ids.includes('yuejin_jie') && ids.includes('zhugeke_jie')
        && !ids.includes('yuejin') && !ids.includes('zhugeke'))
    check('乱斗池只保留界王基',
        ids.includes('wangji_jie') && !ids.includes('wangji'))
}

console.log('[统率三军将池]')
{
    check('经典版为 32 人', CLASSIC_POOL_IDS.length === 32, CLASSIC_POOL_IDS.length)
    check('平衡版为 48 人', BALANCE_POOL_IDS.length === 48, BALANCE_POOL_IDS.length)
    check('平衡扩展版为 60 人', BALANCE_EXT_POOL_IDS.length === 60, BALANCE_EXT_POOL_IDS.length)
    // 2026-12-04 重排：人数断言之外再守一遍成员，名单回退时不会只剩「人数对得上」的假通过。
    const newBalanceMembers = ['sunqian', 'lingtong', 'xunyou', 'dengai', 'wangyi', 'chengpu', 'guanyu', 'xiahouyuan']
    check('平衡版含重排后新增的 8 人',
        newBalanceMembers.every((id) => BALANCE_POOL_IDS.includes(id)),
        newBalanceMembers.filter((id) => !BALANCE_POOL_IDS.includes(id)))
    check('平衡扩展版已移出李通 / 严颜（定义保留）',
        !BALANCE_EXT_POOL_IDS.includes('litong') && !BALANCE_EXT_POOL_IDS.includes('yanyan'))
    for (const [label, ids] of [['经典版', CLASSIC_POOL_IDS], ['平衡版', BALANCE_POOL_IDS], ['平衡扩展版', BALANCE_EXT_POOL_IDS]] as const) {
        check(`${label}无重复`, new Set(ids).size === ids.length)
        check(`${label}武将均有定义`, ids.every((id) => !!getGeneralById(id)),
            ids.filter((id) => !getGeneralById(id)))
        check(`${label}武将均有定位来源`, ids.every((id) => positionRoleOf(id).source !== 'fallback'),
            ids.filter((id) => positionRoleOf(id).source === 'fallback'))
    }
    // 第二十批：司马朗实装后进乱斗池，统率三军（平衡扩展）仍不收
    check('司马朗只进乱斗版', BRAWL_POOL_IDS.includes('simalang')
        && !BALANCE_EXT_POOL_IDS.includes('simalang'))
    check('蒋琬-竞已加入乱斗版', BRAWL_POOL_IDS.includes('jiangwan_jing'))
}


console.log('[武将档案：三张表的覆盖一致性]')
{
    // P2⑩ 第一步：先断言，后改表。三张表按 id 散落在 position-roles / general-archetypes /
    // general-tags，漏配一个武将不会 tsc 报错，只会让 AI 评分静默取兜底值。
    const archIds = new Set(GENERAL_ARCHETYPE_LIST.map(([id]) => id))
    const tagIds = Object.keys(GENERAL_TAGS)
    const posIds = Object.keys(POSITION_ROLE_BY_ID)
    // 池外标记：标签表里允许出现非武将的键（斗地主地主技）
    const NON_GENERAL_TAG_KEYS = new Set(['landlord'])

    check('定位表里的键都是武将', posIds.every((id) => !!getGeneralById(id)),
        posIds.filter((id) => !getGeneralById(id)))
    check('档案表里的键都是武将', [...archIds].every((id) => !!getGeneralById(id)),
        [...archIds].filter((id) => !getGeneralById(id)))
    check('标签表里的键都是武将（地主技标记除外）',
        tagIds.every((id) => !!getGeneralById(id) || NON_GENERAL_TAG_KEYS.has(id)),
        tagIds.filter((id) => !getGeneralById(id) && !NON_GENERAL_TAG_KEYS.has(id)))

    // 档案缺口：乱斗池里出场的武将，档案表（流派大类）必须有条目。
    // 基线是历史欠账（只进了将池没进档案），只许减少；当前全池已覆盖，基线 0。
    const ARCHETYPE_GAP_BASELINE: string[] = []
    const archGap = [...new Set([...BRAWL_POOL_IDS])]
        .filter((id) => !archIds.has(id)).sort()
    check(`档案表没有新的缺口（基线 ${ARCHETYPE_GAP_BASELINE.length} 个）`,
        archGap.every((id) => ARCHETYPE_GAP_BASELINE.includes(id)),
        archGap.filter((id) => !ARCHETYPE_GAP_BASELINE.includes(id)))
}

console.log('[通用状态位：护甲/手牌上限/翻面]')
{
    // 护甲先抵扣伤害：完全吸收时体力不变
    const s = build(['sunquan', 'huatuo', 'caocao'], ['guojia', 'zhenji', 'xiahoudun'], 72)
    const armored = s.generals[1]
    armored.armorPoints = 2
    const hpBefore = armored.hp
    dealDamage(s, s.generals[0], armored, 1)
    check('护甲吸收伤害且不扣体力',
        armored.hp === hpBefore && armored.armorPoints === 1, `${armored.hp}/${armored.armorPoints}`)
    dealDamage(s, s.generals[0], armored, 2)
    check('护甲被打穿后剩余伤害扣体力',
        armored.hp === hpBefore - 1 && armored.armorPoints === 0, `${armored.hp}/${armored.armorPoints}`)
    dealDamage(s, s.generals[0], armored, 1)
    check('护甲清零后伤害正常结算', armored.hp === hpBefore - 2, armored.hp)
    armored.armorPoints = 3
    const view = toClientView(s, HUMAN_PLAYER_ID)
    check('护甲进入客户端视图', (view.generals[1] as any).armorPoints === 3,
        (view.generals[1] as any).armorPoints)

    // 手牌上限：永久修正与回合级修正叠加
    const h = build(['sunquan', 'huatuo', 'caocao'], ['guojia', 'zhenji', 'xiahoudun'], 73)
    const lim = h.generals[1]
    lim.hp = 4
    lim.maxHp = 4
    lim.handLimitDelta = 0
    check('无修正时上限等于体力值', getHandLimit(lim) === 4, getHandLimit(lim))
    lim.handLimitPenalty = 2
    check('永久上限修正生效', getHandLimit(lim) === 2, getHandLimit(lim))
    lim.handLimitDelta = 1
    check('回合级修正与永久修正叠加', getHandLimit(lim) === 3, getHandLimit(lim))
    lim.handLimitPenalty = 5
    check('上限不会被压到负数', getHandLimit(lim) === 0, getHandLimit(lim))

    // 翻面：背面朝上的角色在回合开始时翻回正面并跳过整个回合
    const f = build(['sunquan', 'huatuo', 'caocao'], ['guojia', 'zhenji', 'xiahoudun'], 74)
    const flipped = f.generals[1]
    flipped.flipped = true
    f.activeGeneralIndex = 1
    runTurnStart(f)
    const stillFlipped = flipped.flipped as boolean
    check('背面朝上跳过回合并翻回正面',
        stillFlipped === false && flipped.hasActed === true, `${stillFlipped}/${flipped.hasActed}`)

    // 狭援（谋于禁）：护甲被打穿后，弃两张手牌令目标重新获得护甲
    const y = build(['yujin_mou', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 75)
    const xiayuanOwner = y.generals[3]
    const xyAlly = y.generals[4]
    xiayuanOwner.hand = [
        card('yj1', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('yj2', BasicCardName.ATTACK, CardSuit.SPADE, 4),
        card('yj3', BasicCardName.DODGE, CardSuit.HEART, 5),
    ]
    xyAlly.armorPoints = 2
    const xyHp = xyAlly.hp
    dealDamage(y, y.generals[0], xyAlly, 3)
    check('护甲被打穿后询问狭援', !!findPending(y, 'yujin_mou_xiayuan'), queue(y))
    check('打穿护甲后剩余伤害照常扣体力', xyAlly.hp === xyHp - 1 && xyAlly.armorPoints === 0,
        `${xyAlly.hp}/${xyAlly.armorPoints}`)
    {
        const ask = findPending(y, 'yujin_mou_xiayuan')
        if (ask) {
            y.pendingResponseQueue = [ask]
            const handBefore = xiayuanOwner.hand.length
            handleRespond(y, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
            const costAsk = findPending(y, 'yujin_mou_xiayuan_cost')
            check('狭援：确认后弹出人工选牌，弃哪两张由于禁选择', !!costAsk, queue(y))
            handleRespond(y, HUMAN_PLAYER_ID, { cardIds: ['yj1', 'yj3'] } as any)
            check('狭援补回失去的护甲', xyAlly.armorPoints === 2, xyAlly.armorPoints)
            check('狭援弃置两张手牌', xiayuanOwner.hand.length === handBefore - 2
                && xiayuanOwner.hand.every((c: any) => c.id === 'yj2'),
                `${handBefore} -> ${xiayuanOwner.hand.length}/${xiayuanOwner.hand.map((c: any) => c.id).join(',')}`)
            check('狭援记录本轮已发动', xiayuanOwner.xiayuanRound === (y.roundSerial ?? 0),
                `${xiayuanOwner.xiayuanRound}/${y.roundSerial ?? 0}`)
        }
    }

    // 节钺（谋于禁）：结束阶段令其他角色获得护甲
    const jy = build(['yujin_mou', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 76)
    jy.generals[4].hp = 2
    jy.generals[4].hand = [card('jyg', BasicCardName.PEACH, CardSuit.HEART, 3)]
    jy.generals[4].equip = { [EquipSlot.ARMOR]: card('jyq', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.CLUB, 2) }
    handleEndTurn(jy, HUMAN_PLAYER_ID)
    check('结束阶段询问节钺', !!findPending(jy, 'yujin_mou_jieyue'), queue(jy))
    {
        const ask = findPending(jy, 'yujin_mou_jieyue')
        if (ask) {
            jy.pendingResponseQueue = [ask]
            handleRespond(jy, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
            check('节钺：获得护甲的角色由发动者选择', !!findPending(jy, 'yujin_mou_jieyue'), queue(jy))
            handleRespond(jy, HUMAN_PLAYER_ID, { targetIndex: 4 } as any)
            check('节钺令目标获得1点护甲', (jy.generals[4].armorPoints ?? 0) === 1,
                jy.generals[4].armorPoints)
            check('节钺由目标决定交不交牌', !!findPending(jy, 'yujin_mou_jieyue_give'), queue(jy))
            handleRespond(jy, HUMAN_PLAYER_ID, { action: 'give:jyq' } as any)
            check('节钺可以交出装备区的牌',
                jy.generals[3].hand.some((c: any) => c.id === 'jyq')
                && !jy.generals[4].equip[EquipSlot.ARMOR],
                jy.generals[3].hand.map((c: any) => c.id))
        }
    }

    // 流矢 / 斩腕（曹性）
    const cx = build(['caoxing', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 77)
    const caoxing = cx.generals[3]
    const lsVictim = cx.generals[0]
    caoxing.hand = [
        card('ls-heart', BasicCardName.DODGE, CardSuit.HEART, 5),
        card('ls-other', BasicCardName.ATTACK, CardSuit.SPADE, 6),
    ]
    cx.deck = [card('ls-top', BasicCardName.PEACH, CardSuit.CLUB, 3)]
    const lsRes = handleUseSkill(cx, HUMAN_PLAYER_ID, {
        skillId: 'caoxing_liushi', cardIds: ['ls-heart'], targetIndices: [0],
    } as any)
    check('流矢可以发动', !(lsRes && 'error' in lsRes), lsRes)
    check('流矢把♥牌置于牌堆顶', cx.deck[0]?.id === 'ls-heart', cx.deck.map((c: any) => c.id).slice(0, 2))
    check('流矢发动即令目标手牌上限-1（不看是否造成伤害）',
        lsVictim.handLimitPenalty === 1 && lsVictim.liushiPenalty === 1,
        `${lsVictim.handLimitPenalty}/${lsVictim.liushiPenalty}`)
    handleRespond(cx, AI_PLAYER_ID, {} as any)

    // 斩腕：目标弃牌阶段弃过牌 → 曹性摸等量牌并恢复上限
    cx.deck = Array.from({ length: 6 }, (_, i) => card('zwd' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    lsVictim.discardedHandThisPhase = 2
    cx.activeGeneralIndex = 0
    cx.activePlayerFaction = Faction.COOL
    cx.turnPhase = TurnPhase.DISCARD
    const cxHandBefore = caoxing.hand.length
    finishTurn(cx)
    check('斩腕令曹性摸等量牌', caoxing.hand.length === cxHandBefore + 2,
        `${cxHandBefore} -> ${caoxing.hand.length}`)
    check('斩腕恢复因流矢减少的上限',
        (lsVictim.handLimitPenalty ?? 0) === 0 && (lsVictim.liushiPenalty ?? 0) === 0,
        `${lsVictim.handLimitPenalty}/${lsVictim.liushiPenalty}`)

    // 斩腕：本阶段没弃牌 → 曹性摸一张，减少的上限不恢复
    const zwx = build(['caoxing', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 79)
    const zwxCx = zwx.generals[3]
    const zwxVictim = zwx.generals[0]
    zwxVictim.handLimitPenalty = 1
    zwxVictim.liushiPenalty = 1
    zwxVictim.discardedHandThisPhase = 0
    zwx.deck = Array.from({ length: 4 }, (_, i) => card('zxd' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    zwx.activeGeneralIndex = 0
    zwx.activePlayerFaction = Faction.COOL
    zwx.turnPhase = TurnPhase.DISCARD
    const zwxBefore = zwxCx.hand.length
    finishTurn(zwx)
    check('斩腕：本阶段未弃牌时曹性摸一张牌', zwxCx.hand.length === zwxBefore + 1,
        `${zwxBefore} -> ${zwxCx.hand.length}`)
    check('斩腕：未弃牌不恢复因流矢减少的上限',
        (zwxVictim.handLimitPenalty ?? 0) === 1 && (zwxVictim.liushiPenalty ?? 0) === 1,
        `${zwxVictim.handLimitPenalty}/${zwxVictim.liushiPenalty}`)

    // 魄袭（神甘宁）：目标手里凑齐四花色 → 自己一张没弃 → 减1点体力上限
    const px = build(['ganning_shen', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 78)
    const poxi = px.generals[3]
    const poxiVictim = px.generals[0]
    poxi.hand = [
        card('px1', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('px2', BasicCardName.DODGE, CardSuit.HEART, 4),
    ]
    poxiVictim.hand = [
        card('pv1', BasicCardName.ATTACK, CardSuit.SPADE, 5),
        card('pv2', BasicCardName.DODGE, CardSuit.CLUB, 6),
        card('pv3', BasicCardName.PEACH, CardSuit.DIAMOND, 7),
        card('pv4', BasicCardName.WINE, CardSuit.HEART, 8),
    ]
    const poxiMax = poxi.maxHp
    const poxiRes = handleUseSkill(px, HUMAN_PLAYER_ID, {
        skillId: 'ganning_shen_poxi', cardIds: [], targetIndices: [0],
    } as any)
    check('魄袭可以发动', !(poxiRes && 'error' in poxiRes), poxiRes)
    check('魄袭弃哪些牌由玩家选择', !!findPending(px, 'ganning_shen_poxi_pick'), queue(px))
    handleRespond(px, HUMAN_PLAYER_ID, { cardIds: ['pv1', 'pv2', 'pv3', 'pv4'] } as any)
    check('魄袭从目标手中凑齐四花色', poxiVictim.hand.length === 0, poxiVictim.hand.length)
    check('自己未被弃牌时减1点体力上限', poxi.maxHp === poxiMax - 1, `${poxiMax} -> ${poxi.maxHp}`)

    // 镇胆（闪赵云）：非基本手牌当【闪】打出（原先只有主动使用，没有打出途径）
    const zd = build(['zhaoyun_shan', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 88)
    const zdy = zd.generals[3]
    zd.pendingResponseQueue = [{
        type: ResponseType.DODGE,
        targetGeneralIndex: 3,
        context: {
            attackerGeneralIndex: 0, dodgesReceived: 0, requiredDodges: 1,
            attackCard: card('zd-atk', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        },
    }]
    zdy.hand = [card('zd-g', TrickCardName.DISMANTLE, CardSuit.CLUB, 4, CardCategory.TRICK, { trickType: 'instant' })]
    handleRespond(zd, HUMAN_PLAYER_ID, { action: 'zhendan', cardId: 'zd-g' } as any)
    check('镇胆：非基本手牌当【闪】打出',
        !zdy.hand.some(c => c.id === 'zd-g') && zd.discard.some(c => c.id === 'zd-g'),
        zdy.hand.map((c: any) => c.id))
    check('镇胆：本轮记录已使用【闪】',
        (zdy.basicUsedThisRound ?? []).includes(BasicCardName.DODGE), zdy.basicUsedThisRound)

    // 龙临（闪赵云）：「本阶段只能指定自己为目标」只在因这张【决斗】受到伤害后施加给受伤者
    const ll = build(['zhaoyun_shan', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 89)
    const llAtk = ll.generals[0]
    const llZy = ll.generals[3]
    ll.turnSerial = 60
    // 龙临只在使用者自己的出牌阶段内触发（见攻略内化：回合外响应/借刀等无效）
    ll.activeGeneralIndex = 0
    ll.turnPhase = TurnPhase.ACTION
    llAtk.hand = []
    llZy.hand = [
        card('ll-pay', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('ll-slash', BasicCardName.ATTACK, CardSuit.CLUB, 6),
    ]
    triggerLonglin(ll, llAtk, card('ll-atk', BasicCardName.ATTACK, CardSuit.SPADE, 5))
    const llAsk = findPending(ll, 'zhaoyun_shan_longlin')
    check('龙临：其他角色使用【杀】时可发动', !!llAsk, queue(ll))
    if (llAsk) {
        ll.pendingResponseQueue = [llAsk]
        handleRespond(ll, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        handleRespond(ll, HUMAN_PLAYER_ID, { cardIds: ['ll-pay'] } as any)
        check('龙临：弃置一张牌令此【杀】无效', !llZy.hand.some((c: any) => c.id === 'll-pay'),
            llZy.hand.map((c: any) => c.id))
        check('龙临：决斗尚未造成伤害时不限制使用者的目标',
            llAtk.onlySelfTargetPhase !== true, llAtk.onlySelfTargetPhase)
        // 决斗结算：这张【决斗】造成伤害后，受伤者本阶段只能指定自己为目标
        llAtk.longlinDuelCardId = 'll-duel'
        dealDamage(ll, llZy, llAtk, 1, 'll-duel', { fromDuel: true })
        check('龙临：因决斗受到伤害后本阶段只能指定自己为目标',
            llAtk.onlySelfTargetPhase === true && llAtk.longlinDuelCardId === undefined,
            `${llAtk.hp}/${llAtk.onlySelfTargetPhase}/${llAtk.longlinDuelCardId}`)
    }

    // 悲歌（界蔡文姬）：受到【杀】伤害后判定，♦令受伤者摸三张
    // 受害者用曹操：郭嘉有【天妒】会把判定牌也拿走，干扰断言
    const bg = build(['caiwenji_jie', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 79)
    const beigeOwner = bg.generals[3]
    const beigeVictim = bg.generals[0]
    beigeOwner.hand = [card('bg1', BasicCardName.ATTACK, CardSuit.SPADE, 3)]
    bg.deck = [
        card('bg-judge', BasicCardName.DODGE, CardSuit.DIAMOND, 5),
        card('bg-d1', BasicCardName.PEACH, CardSuit.CLUB, 1),
        card('bg-d2', BasicCardName.PEACH, CardSuit.CLUB, 2),
        card('bg-d3', BasicCardName.PEACH, CardSuit.CLUB, 3),
    ]
    dealDamage(bg, bg.generals[4], beigeVictim, 1, 'slash-x', { fromSlash: true })
    const beigeAsk = findPending(bg, 'caiwenji_jie_beige')
    check('受到杀伤害后询问悲歌', !!beigeAsk, queue(bg))
    if (beigeAsk) {
        bg.pendingResponseQueue = [beigeAsk]
        handleRespond(bg, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        // 弃一张牌的代价由蔡文姬自己点（她是这一侧的玩家）
        const beigePay = findPending(bg, 'caiwenji_jie_beige_pay')
        check('悲歌：弃哪张牌由本人自选', !!beigePay, queue(bg))
        if (beigePay) {
            bg.pendingResponseQueue = [beigePay]
            handleRespond(bg, HUMAN_PLAYER_ID, { cardIds: ['bg1'] } as any)
        }
        check('悲歌令受伤者摸三张（判定♦）', beigeVictim.hand.length === 3,
            beigeVictim.hand.map((c: any) => c.id))
        check('悲歌发动者弃置一张牌', beigeOwner.hand.length === 0,
            beigeOwner.hand.map((c: any) => c.id))
        check('悲歌：已判定过♦，记入花色进度', (beigeOwner.beigeSuits ?? []).includes(CardSuit.DIAMOND),
            beigeOwner.beigeSuits)
    }

    // 悲歌：四种花色各判过一次后获得【曲终】
    for (const [i, suit] of [CardSuit.HEART, CardSuit.DIAMOND, CardSuit.CLUB, CardSuit.SPADE].entries()) {
        beigeVictim.hp = beigeVictim.maxHp
        beigeOwner.hand = [card(`bgs${i}`, BasicCardName.ATTACK, CardSuit.SPADE, 5)]
        bg.deck = [card(`bgj${i}`, BasicCardName.DODGE, suit, 6)]
        dealDamage(bg, bg.generals[4], beigeVictim, 1, `slash-s${i}`, { fromSlash: true })
        const ask = findPending(bg, 'caiwenji_jie_beige')
        bg.pendingResponseQueue = ask ? [ask] : []
        if (ask) {
            handleRespond(bg, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
            const pay = findPending(bg, 'caiwenji_jie_beige_pay')
            if (pay) {
                bg.pendingResponseQueue = [pay]
                handleRespond(bg, HUMAN_PLAYER_ID, { cardIds: [`bgs${i}`] } as any)
            }
            // ♣ 还要由伤害来源自己弃两张（选牌询问落在 AI 一侧）
            const dis = findPending(bg, 'caiwenji_jie_beige_discard')
            if (dis) {
                bg.pendingResponseQueue = [dis]
                handleRespond(bg, HUMAN_PLAYER_ID,
                    { cardIds: (pendingCtx(dis).candidateCardIds as string[]).slice(0, Number(pendingCtx(dis).count ?? 2)) } as any)
            }
        }
    }
    check('悲歌：判定过四种花色后获得【曲终】',
        generalHasSkill(beigeOwner, 'caiwenji_jie_qvzhong'), beigeOwner.beigeSuits)

    // 曲终：拥有【曲终】后，所有悲歌判定的「其」与「伤害来源」互换（不限于曲终那张【杀】）
    {
        // 普通【杀】造成的伤害：持有曲终时 ♣ 也互换，由受伤角色弃两张、伤害来源不掉牌
        const normalVictim = bg.generals[0]
        normalVictim.hp = normalVictim.maxHp
        normalVictim.hand = [
            card('qzn1', BasicCardName.PEACH, CardSuit.CLUB, 2),
            card('qzn2', BasicCardName.PEACH, CardSuit.CLUB, 3),
            card('qzn3', BasicCardName.PEACH, CardSuit.CLUB, 4),
        ]
        bg.generals[4].hand = [card('qzs1', BasicCardName.DODGE, CardSuit.HEART, 9)]
        beigeOwner.hand = [card('qzc1', BasicCardName.ATTACK, CardSuit.SPADE, 5)]
        bg.deck = [card('qzj1', BasicCardName.DODGE, CardSuit.CLUB, 7)]
        dealDamage(bg, bg.generals[4], normalVictim, 1, 'slash-normal', { fromSlash: true })
        const nAsk = findPending(bg, 'caiwenji_jie_beige')
        check('曲终：持有曲终后普通【杀】的悲歌也带互换标记',
            !!nAsk && pendingCtx(nAsk).caiwenji_jie_beige_qvzhong === true, pendingCtx(nAsk))
        bg.pendingResponseQueue = nAsk ? [nAsk] : []
        if (nAsk) {
            handleRespond(bg, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
            const nPay = findPending(bg, 'caiwenji_jie_beige_pay')
            if (nPay) {
                bg.pendingResponseQueue = [nPay]
                handleRespond(bg, HUMAN_PLAYER_ID, { cardIds: ['qzc1'] } as any)
            }
            const nDis = findPending(bg, 'caiwenji_jie_beige_discard')
            if (nDis) {
                bg.pendingResponseQueue = [nDis]
                handleRespond(bg, normalVictim.playerId,
                    { cardIds: (pendingCtx(nDis).candidateCardIds as string[]).slice(0, Number(pendingCtx(nDis).count ?? 2)) } as any)
            }
        }
        check('曲终：拥有曲终时普通【杀】的♣ 也互换，由受伤者弃两张（伤害来源不掉牌）',
            normalVictim.hand.length === 1 && bg.generals[4].hand.length === 1,
            `victim=${normalVictim.hand.length} source=${bg.generals[4].hand.length}`)
    }

    // 曲终：结束阶段可以把本回合自己弃置的牌当【杀】使用；这张【杀】的伤害触发悲歌时互换
    {
        const qzOwnerIdx = 3
        bg.turnSerial = 321
        bg.turnPhase = TurnPhase.TURN_END
        bg.activeGeneralIndex = qzOwnerIdx
        bg.pendingResponseQueue = []
        const qzVictim = bg.generals[4]
        qzVictim.hp = qzVictim.maxHp
        // 受伤者手里没有【闪】，这一刀必中
        qzVictim.hand = [
            card('qzv1', BasicCardName.PEACH, CardSuit.CLUB, 2),
            card('qzv2', BasicCardName.PEACH, CardSuit.CLUB, 3),
            card('qzv3', BasicCardName.PEACH, CardSuit.CLUB, 4),
        ]
        // 悲歌要弃一张牌；给三张便于区分「只付判定费」与「再被弃两张」
        beigeOwner.hand = [
            card('qz-own1', BasicCardName.DODGE, CardSuit.HEART, 9),
            card('qz-own2', BasicCardName.DODGE, CardSuit.HEART, 10),
            card('qz-own3', BasicCardName.DODGE, CardSuit.HEART, 11),
        ]
        bg.deck = [card('qz-judge', BasicCardName.DODGE, CardSuit.CLUB, 7)]
        bg.discard = [{
            ...card('qz-used', BasicCardName.PEACH, CardSuit.CLUB, 8),
            discardTurn: bg.turnSerial, discardedByIndex: qzOwnerIdx,
        }]
        markCentralCard(bg, bg.discard[0])
        runEndPhaseSkills(bg, beigeOwner)
        const qzAsk = findPending(bg, 'caiwenji_jie_qvzhong')
        check('曲终：结束阶段询问是否把本回合弃置的牌当【杀】', !!qzAsk, queue(bg))
        if (qzAsk) {
            handleRespond(bg, HUMAN_PLAYER_ID, { action: 'use:qz-used' } as any)
            const qzTarget = findPending(bg, 'caiwenji_jie_qvzhong_target')
            check('曲终：选牌后进入【杀】目标选择', !!qzTarget, queue(bg))
            if (qzTarget) handleRespond(bg, HUMAN_PLAYER_ID, { targetIndex: 4 } as any)
            check('曲终：这张牌标记为本回合已使用',
                bg.discard.find(c => c.id === 'qz-used')?.usedTurnSerial === bg.turnSerial,
                bg.discard.find(c => c.id === 'qz-used'))
            // 目标不出【闪】，让这一刀落实
            if (bg.pendingResponseQueue.some(p => p.type === ResponseType.DODGE)) {
                handleRespond(bg, HUMAN_PLAYER_ID, { cardIds: [] } as any)
            }
            const qzBeige = findPending(bg, 'caiwenji_jie_beige')
            check('曲终：这张【杀】的伤害触发悲歌，并带互换标记',
                !!qzBeige && pendingCtx(qzBeige).caiwenji_jie_beige_qvzhong === true,
                { pending: queue(bg), ctx: qzBeige ? pendingCtx(qzBeige) : null })
            bg.pendingResponseQueue = qzBeige ? [qzBeige] : []
            if (qzBeige) {
                handleRespond(bg, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
                const qzPay = findPending(bg, 'caiwenji_jie_beige_pay')
                if (qzPay) {
                    bg.pendingResponseQueue = [qzPay]
                    handleRespond(bg, HUMAN_PLAYER_ID, { cardIds: ['qz-own1'] } as any)
                }
                const qzDis = findPending(bg, 'caiwenji_jie_beige_discard')
                if (qzDis) {
                    bg.pendingResponseQueue = [qzDis]
                    handleRespond(bg, HUMAN_PLAYER_ID,
                        { cardIds: (pendingCtx(qzDis).candidateCardIds as string[]).slice(0, Number(pendingCtx(qzDis).count ?? 2)) } as any)
                }
            }
            check('曲终：互换后♣ 由受伤角色弃两张、蔡文姬只付判定费',
                qzVictim.hand.length === 1 && beigeOwner.hand.length === 2,
                `victim=${qzVictim.hand.length} owner=${beigeOwner.hand.length}`)
        }
    }

    // 奋激（周泰）：他人失去手牌后，失去1点体力令其摸两张
    const fj = build(['sunquan', 'huatuo', 'zhoutai'], ['guojia', 'zhenji', 'xiahoudun'], 80)
    const zhoutai = fj.generals[5]
    const fjVictim = fj.generals[0]
    fjVictim.hand = []
    fj.deck = [
        card('fj-d1', BasicCardName.PEACH, CardSuit.CLUB, 1),
        card('fj-d2', BasicCardName.PEACH, CardSuit.CLUB, 2),
    ]
    const ztHp = zhoutai.hp
    fj.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 5,
        context: { skillId: 'zhoutai_fenji', skillName: '奋激', zhoutai_fenji_victimIndex: 0 },
    }]
    handleRespond(fj, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('奋激失去1点体力', zhoutai.hp === ztHp - 1, `${ztHp} -> ${zhoutai.hp}`)
    check('奋激令失去手牌的角色摸两张', fjVictim.hand.length === 2,
        fjVictim.hand.map((c: any) => c.id))

    // 诛害（界徐庶）：造成过伤害的角色结束阶段，界徐庶可对其使用一张【杀】
    const zh = build(['sunquan', 'huatuo', 'xushu'], ['guojia', 'zhenji', 'xiahoudun'], 81)
    zh.activeGeneralIndex = 0
    zh.activePlayerFaction = Faction.COOL
    zh.generals[0].damageDealtThisTurn = 1
    zh.turnPhase = TurnPhase.DISCARD
    zh.deck = [card('zh-d', BasicCardName.PEACH, CardSuit.CLUB, 1)]
    finishTurn(zh)
    check('造成伤害的角色结束阶段询问诛害', !!findPending(zh, 'xushu_zhuhai'), queue(zh))

    // 龙吟（关平）：其他角色使用【杀】时弃一张牌，令此【杀】不计入次数
    const ly = build(['sunquan', 'guanping_jie', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 82)
    const lyUser = ly.generals[3]
    const guanping = ly.generals[4]
    lyUser.hand = [card('ly-slash', BasicCardName.ATTACK, CardSuit.HEART, 7)]
    guanping.hand = [card('ly-cost', BasicCardName.ATTACK, CardSuit.SPADE, 3)]
    ly.deck = [card('ly-draw', BasicCardName.PEACH, CardSuit.CLUB, 1)]
    handleUseCard(ly, HUMAN_PLAYER_ID, { cardId: 'ly-slash', targetIndices: [2] } as any)
    check('使用【杀】时询问龙吟', !!findPending(ly, 'guanping_jie_longyin'), queue(ly))
    {
        const ask = findPending(ly, 'guanping_jie_longyin')
        if (ask) {
            ly.pendingResponseQueue = [ask]
            const usedBefore = ly.attackUsedThisTurn
            handleRespond(ly, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
            // 弃哪张由关平本人点（弃同色牌还能让使用者摸一张），引擎不再代选
            const lyPick = findPending(ly, 'guanping_jie_longyin_discard')
            check('龙吟的弃牌交给本人自选', !!lyPick, queue(ly))
            if (lyPick) {
                ly.pendingResponseQueue = [lyPick]
                handleRespond(ly, HUMAN_PLAYER_ID, { cardIds: ['ly-cost'] } as any)
            }
            check('龙吟让此【杀】不计入次数', ly.attackUsedThisTurn === usedBefore - 1,
                `${usedBefore} -> ${ly.attackUsedThisTurn}`)
            check('红色【杀】令关平摸一张', guanping.hand.some((c: any) => c.id === 'ly-draw'),
                guanping.hand.map((c: any) => c.id))
        }
    }

    // 承诏（董承）：本回合获得过两张牌，结束阶段拼点
    const cc = build(['dongcheng', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 83)
    const dongcheng = cc.generals[3]
    dongcheng.gainedCardsThisTurn = 2
    dongcheng.hand = [card('cc1', BasicCardName.ATTACK, CardSuit.SPADE, 9)]
    cc.generals[0].hand = [card('cc2', BasicCardName.DODGE, CardSuit.HEART, 3)]
    cc.turnPhase = TurnPhase.DISCARD
    finishTurn(cc)
    check('本回合获得两张牌时询问承诏', !!findPending(cc, 'dongcheng_chengzhao'), queue(cc))
    {
        const ask = findPending(cc, 'dongcheng_chengzhao')
        if (ask) {
            cc.pendingResponseQueue = [ask]
            handleRespond(cc, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
            check('承诏确认后进入拼点',
                queue(cc).some((q: string) => q.startsWith('skill_pick_card')), queue(cc))
        }
    }

    // 不屈（周泰）：濒死时翻出“创”，点数不重复则回复至1点体力；有“创”时手牌上限等于“创”数
    const bq = build(['sunquan', 'huatuo', 'zhoutai'], ['guojia', 'zhenji', 'xiahoudun'], 84)
    const buqu = bq.generals[5]
    buqu.hp = 1
    bq.deck = [
        card('bq1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('bq2', BasicCardName.PEACH, CardSuit.CLUB, 1),
    ]
    dealDamage(bq, bq.generals[0], buqu, 2)
    check('不屈翻出“创”并回复至1点体力',
        buqu.hp === 1 && (buqu.generalPile?.length ?? 0) === 1,
        `${buqu.hp}/${buqu.generalPile?.length}`)
    check('有“创”时手牌上限等于“创”数', getHandLimit(buqu) === 1, getHandLimit(buqu))

    // 劫营（神甘宁）：回合开始获得“营”，结束阶段交给其他角色
    const jy2 = build(['ganning_shen', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 86)
    const jieying = jy2.generals[3]
    jy2.activeGeneralIndex = 3
    jy2.deck = Array.from({ length: 10 }, (_, i) =>
        card('jy-d' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    runTurnStart(jy2)
    check('劫营回合开始获得“营”', jieying.yingMark === true, jieying.yingMark)
    jy2.pendingResponseQueue = []
    jy2.turnPhase = TurnPhase.DISCARD
    finishTurn(jy2)
    const jyAsk = jy2.pendingResponseQueue.find((p: any) =>
        pendingCtx(p).skillId === 'ganning_shen_jieying_give')
    check('劫营结束阶段询问是否交出“营”', !!jyAsk, queue(jy2))
    if (jyAsk) {
        jy2.pendingResponseQueue = [jyAsk]
        handleRespond(jy2, HUMAN_PLAYER_ID, { action: 'confirm', targetIndex: 0 } as any)
        check('劫营确认后把“营”交给选定的角色',
            !jieying.yingMark && !!jy2.generals[0].yingMark,
            jy2.generals.map((g: any) => `${g.generalId}:${!!g.yingMark}`))
    }

    // 克己（界吕蒙）：本回合未出杀则跳过弃牌阶段
    const lvNoSlash = build(['lvmeng_jie', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 87)
    const lvNo = lvNoSlash.generals[3]
    lvNo.hp = 3
    lvNo.hand = Array.from({ length: 6 }, (_, i) =>
        card('lv' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    lvNoSlash.attackUsedThisTurn = 0
    lvNoSlash.turnPhase = TurnPhase.ACTION
    enterDiscardPhaseOrSkip(lvNoSlash, lvNo)
    const lvNoPhase = lvNoSlash.turnPhase as TurnPhase
    check('克己在未出杀时跳过弃牌阶段', lvNoPhase !== TurnPhase.DISCARD, lvNoPhase)
    const lvSlash = build(['lvmeng_jie', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 87)
    const lvYes = lvSlash.generals[3]
    lvYes.hp = 3
    lvYes.hand = lvNo.hand.map((c: any) => ({ ...c }))
    lvSlash.attackUsedThisTurn = 1
    lvSlash.turnPhase = TurnPhase.ACTION
    enterDiscardPhaseOrSkip(lvSlash, lvYes)
    const lvSlashPhase = lvSlash.turnPhase as TurnPhase
    check('出过杀时不触发克己', lvSlashPhase === TurnPhase.DISCARD, lvSlashPhase)

    // 勤学（界吕蒙）：准备阶段或结束阶段手牌数减体力值≥2 → 减1点上限，选择摸两张或回复1点体力
    const qxPrep = build(['lvmeng_jie', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 88)
    const qxPrepMeng = qxPrep.generals[3]
    qxPrep.activeGeneralIndex = 3
    qxPrep.activePlayerFaction = Faction.WARM
    qxPrepMeng.hp = 2
    qxPrepMeng.maxHp = 4
    qxPrepMeng.hand = Array.from({ length: 5 }, (_, i) =>
        card('qxp' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    qxPrep.deck = Array.from({ length: 6 }, (_, i) =>
        card('qxp-d' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    runTurnStart(qxPrep)
    check('勤学在准备阶段也能觉醒', qxPrepMeng.maxHp === 3, `${qxPrepMeng.maxHp}`)
    check('勤学准备阶段觉醒后进入结算询问', !!findPending(qxPrep, 'lvmeng_jie_qinxue'), queue(qxPrep))

    const qx = build(['lvmeng_jie', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 88)
    const qxmeng = qx.generals[3]
    qxmeng.hp = 2
    qxmeng.maxHp = 4
    qxmeng.hand = Array.from({ length: 5 }, (_, i) =>
        card('qx' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    qx.deck = Array.from({ length: 6 }, (_, i) =>
        card('qxd' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    qx.turnPhase = TurnPhase.TURN_END
    finishTurn(qx)
    check('勤学觉醒减1点体力上限', qxmeng.maxHp === 3, `${qxmeng.maxHp}`)
    {
        const qxAsk = findPending(qx, 'lvmeng_jie_qinxue')
        check('勤学觉醒后进入结算询问', !!qxAsk, queue(qx))
        if (qxAsk) {
            qx.pendingResponseQueue = [qxAsk]
            handleRespond(qx, HUMAN_PLAYER_ID, { action: 'draw' } as any)
            check('勤学选择摸牌时摸两张', qxmeng.hand.length === 7, qxmeng.hand.length)
            check('勤学觉醒获得攻心',
                (qxmeng.acquiredSkills ?? []).includes('lvmeng_jie_gongxin'), qxmeng.acquiredSkills)
        }
    }

    // 勤学也可以选择回复1点体力：不摸牌，体力+1
    const qxRec = build(['lvmeng_jie', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 88)
    const qxRecMeng = qxRec.generals[3]
    qxRecMeng.hp = 2
    qxRecMeng.maxHp = 4
    qxRecMeng.hand = Array.from({ length: 5 }, (_, i) =>
        card('qxr' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    qxRec.deck = Array.from({ length: 6 }, (_, i) =>
        card('qxr-d' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    qxRec.turnPhase = TurnPhase.TURN_END
    finishTurn(qxRec)
    {
        const recAsk = findPending(qxRec, 'lvmeng_jie_qinxue')
        check('勤学觉醒时提供摸牌与回复两个选项',
            (pendingCtx(recAsk ?? {}) as any).options?.length === 2, queue(qxRec))
        if (recAsk) {
            qxRec.pendingResponseQueue = [recAsk]
            handleRespond(qxRec, HUMAN_PLAYER_ID, { action: 'recover' } as any)
            check('勤学选择回复时体力+1且不摸牌',
                qxRecMeng.hp === 3 && qxRecMeng.hand.length === 5,
                `${qxRecMeng.hp}/${qxRecMeng.hand.length}`)
            check('勤学选择回复同样获得攻心',
                (qxRecMeng.acquiredSkills ?? []).includes('lvmeng_jie_gongxin'), qxRecMeng.acquiredSkills)
        }
    }

    // 截輜（界徐晃）：其他角色跳过摸牌阶段后摸一张牌（锁定技，不问）
    const jz = build(['sunquan', 'huatuo', 'xuhuang_jie'], ['guojia', 'zhenji', 'xiahoudun'], 93)
    const jzVictim = jz.generals[0]
    const jzXu = jz.generals[5]
    jzVictim.skipDrawNextTurn = true
    jzVictim.hand = []
    jzXu.hand = []
    jz.deck = Array.from({ length: 10 }, (_, i) =>
        card('jz' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    finishJudgePhaseAndContinue(jz, jzVictim, false, false)
    check('其他角色因宽释跳过摸牌阶段时截輜摸一张', jzXu.hand.length === 1,
        jzXu.hand.map((c: any) => c.id))

    const jz2 = build(['sunquan', 'huatuo', 'xuhuang_jie'], ['guojia', 'zhenji', 'xiahoudun'], 94)
    const jz2Victim = jz2.generals[0]
    const jz2Xu = jz2.generals[5]
    jz2Xu.hand = []
    jz2.deck = Array.from({ length: 10 }, (_, i) =>
        card('jz2-' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    finishJudgePhaseAndContinue(jz2, jz2Victim, false, true)
    check('兵粮寸断令其他角色跳过摸牌阶段时截輜摸一张', jz2Xu.hand.length === 1,
        jz2Xu.hand.map((c: any) => c.id))

    // 闪电：未命中时移交给座次上下一个「可以接收」的角色（判定区已废除、已有闪电者跳过）
    const ld = build(['sunquan', 'huatuo', 'guanping_jie'], ['guojia', 'zhenji', 'xiahoudun'], 96)
    ld.generals[0].judgeZone = [
        card('ld-lightning', TrickCardName.LIGHTNING, CardSuit.SPADE, 1, CardCategory.TRICK, { trickType: 'delayed' }),
    ]
    ld.generals[1].abolishedJudgeZone = true
    ld.generals[2].judgeZone = [
        card('ld-dup', TrickCardName.LIGHTNING, CardSuit.SPADE, 5, CardCategory.TRICK, { trickType: 'delayed' }),
    ]
    ld.activeGeneralIndex = 0
    ld.activePlayerFaction = Faction.COOL
    ld.turnPhase = TurnPhase.JUDGE
    ld.deck = [
        card('ld-judge', BasicCardName.PEACH, CardSuit.HEART, 7),
        ...Array.from({ length: 30 }, (_, i) =>
            card('ld-d' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1)),
    ]
    startJudgePhase(ld)
    negateWindowTimeout(ld)
    check('闪电跳过判定区已废除的角色', !ld.generals[1].judgeZone.some((c: any) => c.name === TrickCardName.LIGHTNING),
        ld.generals.map((g: any) => g.judgeZone.map((c: any) => c.id)))
    check('闪电跳过已有闪电的角色', ld.generals[2].judgeZone.filter((c: any) => c.name === TrickCardName.LIGHTNING).length === 1,
        ld.generals[2].judgeZone.map((c: any) => c.id))
    check('闪电移交给下一个可以接收的角色', ld.generals[3].judgeZone.some((c: any) => c.name === TrickCardName.LIGHTNING),
        ld.generals.map((g: any) => g.judgeZone.map((c: any) => c.id)))

    const jz3 = build(['sunquan', 'huatuo', 'xuhuang_jie'], ['guojia', 'zhenji', 'xiahoudun'], 95)
    const jz3Xu = jz3.generals[5]
    jz3Xu.hand = []
    jz3.deck = Array.from({ length: 10 }, (_, i) =>
        card('jz3-' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    finishJudgePhaseAndContinue(jz3, jz3Xu, false, true)
    check('自己跳过摸牌阶段不触发截輜', jz3Xu.hand.length === 0,
        jz3Xu.hand.map((c: any) => c.id))

    // 攻心（界吕蒙·觉醒后）：观看手牌，展示其中一张♥，由发动者选弃置或置于牌堆顶
    const gx = build(['lvmeng_jie', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 89)
    const gxmeng = gx.generals[3]
    gxmeng.acquiredSkills = ['lvmeng_jie_gongxin']
    gx.generals[0].hand = [
        card('gxh', BasicCardName.DODGE, CardSuit.HEART, 5),
        card('gxs', BasicCardName.ATTACK, CardSuit.SPADE, 6),
    ]
    const gxRes = handleUseSkill(gx, HUMAN_PLAYER_ID, {
        skillId: 'lvmeng_jie_gongxin', cardIds: [], targetIndices: [0],
    } as any)
    check('攻心可以发动', !(gxRes && 'error' in gxRes), gxRes)
    {
        const gxAsk = findPending(gx, 'lvmeng_jie_gongxin_choice')
        check('攻心询问弃置或置于牌堆顶', !!gxAsk, queue(gx))
        if (gxAsk) {
            gx.pendingResponseQueue = [gxAsk]
            handleRespond(gx, HUMAN_PLAYER_ID, { action: 'discard' } as any)
            check('攻心弃置目标一张♥',
                !gx.generals[0].hand.some((c: any) => c.suit === CardSuit.HEART),
                gx.generals[0].hand.map((c: any) => c.id))
        }
    }

    // 攻心也可以把♥置于牌堆顶：目标手牌减少，牌堆顶就是那张牌
    const gxTop = build(['lvmeng_jie', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 89)
    const gxTopMeng = gxTop.generals[3]
    gxTopMeng.acquiredSkills = ['lvmeng_jie_gongxin']
    gxTop.generals[0].hand = [
        card('gxt-h', BasicCardName.DODGE, CardSuit.HEART, 7),
        card('gxt-s', BasicCardName.ATTACK, CardSuit.SPADE, 8),
    ]
    handleUseSkill(gxTop, HUMAN_PLAYER_ID, {
        skillId: 'lvmeng_jie_gongxin', cardIds: [], targetIndices: [0],
    } as any)
    {
        const gxTopAsk = findPending(gxTop, 'lvmeng_jie_gongxin_choice')
        if (gxTopAsk) {
            gxTop.pendingResponseQueue = [gxTopAsk]
            handleRespond(gxTop, HUMAN_PLAYER_ID, { action: 'top' } as any)
        }
        check('攻心可将♥置于牌堆顶',
            gxTop.deck[0]?.id === 'gxt-h'
            && !gxTop.generals[0].hand.some((c: any) => c.id === 'gxt-h')
            && !gxTop.discard.some((c: any) => c.id === 'gxt-h'),
            `deck=${gxTop.deck[0]?.id}/hand=${gxTop.generals[0].hand.map((c: any) => c.id)}`)
    }

    // 博图（界吕蒙）：本回合置入弃牌堆的牌包含四种花色，回合结束时执行一个额外回合
    const bt = build(['lvmeng_jie', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 90)
    const botumeng = bt.generals[3]
    bt.activeGeneralIndex = 3
    bt.activePlayerFaction = Faction.WARM
    bt.turnPhase = TurnPhase.TURN_END
    botumeng.discardBaseline = []
    bt.discard = [
        card('bt1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('bt2', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('bt3', BasicCardName.ATTACK, CardSuit.CLUB, 8),
        card('bt4', BasicCardName.DODGE, CardSuit.DIAMOND, 9),
    ]
    bt.discard.forEach(c => markCentralCard(bt, c))
    finishTurn(bt)
    check('凑齐四种花色时询问博图', !!findPending(bt, 'lvmeng_jie_botu'), queue(bt))
    {
        const ask = findPending(bt, 'lvmeng_jie_botu')
        if (ask) {
            bt.pendingResponseQueue = [ask]
            handleRespond(bt, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
            check('博图确认后由本人获得额外回合', bt.activeGeneralIndex === 3, bt.activeGeneralIndex)
            check('博图本轮发动次数+1', botumeng.botuUses === 1, botumeng.botuUses)
        }
    }
    const bt3 = build(['lvmeng_jie', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 91)
    const botumeng3 = bt3.generals[3]
    bt3.activeGeneralIndex = 3
    bt3.activePlayerFaction = Faction.WARM
    bt3.turnPhase = TurnPhase.TURN_END
    botumeng3.discardBaseline = []
    bt3.discard = [
        card('bt3-1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('bt3-2', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('bt3-3', BasicCardName.ATTACK, CardSuit.CLUB, 8),
    ]
    bt3.discard.forEach(c => markCentralCard(bt3, c))
    finishTurn(bt3)
    check('花色不足四种时不询问博图', !findPending(bt3, 'lvmeng_jie_botu'), queue(bt3))
    const bt4 = build(['lvmeng_jie', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 92)
    const botumeng4 = bt4.generals[3]
    bt4.activeGeneralIndex = 3
    bt4.activePlayerFaction = Faction.WARM
    bt4.turnPhase = TurnPhase.TURN_END
    botumeng4.discardBaseline = []
    // 博图的每轮限次按 roundSerial 记账（roundNumber 是行动单元大回合，粒度不同）
    botumeng4.botuRound = bt4.roundSerial ?? 0
    botumeng4.botuUses = 3
    bt4.discard = [
        card('bt4-1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('bt4-2', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('bt4-3', BasicCardName.ATTACK, CardSuit.CLUB, 8),
        card('bt4-4', BasicCardName.DODGE, CardSuit.DIAMOND, 9),
    ]
    bt4.discard.forEach(c => markCentralCard(bt4, c))
    finishTurn(bt4)
    check('本轮已达次数上限时不询问博图', !findPending(bt4, 'lvmeng_jie_botu'), queue(bt4))
}

console.log('[随机种子]')
{
    const a = createLocalMatch(Faction.WARM, 20251023)
    const b = createLocalMatch(Faction.WARM, 20251023)
    const c = createLocalMatch(Faction.WARM, 424242)
    const ids = (s: any) => s.pickState.pool.map((g: any) => g.id).join(',')
    check('同种子选将池一致', ids(a) === ids(b))
    check('不同种子选将池不同', ids(a) !== ids(c))
    check('种子写入对局日志', a.log.some((l) => l.text.includes('20251023')), a.log.slice(0, 2))
}

console.log('[铁索连环]')
{
    const s = build(['sunquan', 'huatuo', 'caocao'], ['guojia', 'zhenji', 'xiahoudun'])
    s.generals[3].hand = [card('ic1', TrickCardName.IRON_CHAIN, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: 'instant' })]
    const res = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'ic1', targetIndices: [] } as any)
    check('未选目标时拒绝使用', !!res && 'error' in res && res.error.includes('铁索连环'), res)
}

{
    const s = build(['sunquan', 'huatuo', 'caocao'], ['guojia', 'zhenji', 'xiahoudun'])
    s.generals[3].hand = [card('ic1', TrickCardName.IRON_CHAIN, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: 'instant' })]
    const res = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'ic1', targetIndices: [0] } as any)
    check('指定目标后可以使用', !(res && 'error' in res), res)
    negateWindowTimeout(s)
    processAutoExecutePending(s)
    check('目标被横置', s.generals[0].chained === true, s.log.slice(-3))
}

console.log('[横置触发法恩]')
{
    // 陈群（暖方）在其他角色被铁索连环横置时应被询问法恩
    const s = build(['chenqun', 'sunquan', 'huatuo'], ['daqiao_jie', 'mizhu', 'sunquan'], 91)
    const dq = s.generals[0]
    dq.hand = [card('ic-fa', TrickCardName.IRON_CHAIN, CardSuit.CLUB, 3, CardCategory.TRICK, { trickType: 'instant' })]
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    const res = handleUseCard(s, AI_PLAYER_ID, {
        cardId: 'ic-fa',
        targetIndices: [1, 4],
    } as any)
    check('铁索连环可以使用', !(res && 'error' in res), res)
    negateWindowTimeout(s)
    const faen = findPending(s, 'chenqun_faen')
    check('横置后询问陈群法恩', !!faen, queue(s))
    check('两名目标都已横置', s.generals[1].chained && s.generals[4].chained,
        s.generals.map((g) => `${g.generalId}:${g.chained}`))
}

console.log('[法恩：陈群自己横置]')
{
    // 「一名角色」包含自己：品第/挟术/保族 自己横置时也要问法恩
    const s = build(['chenqun', 'sunquan', 'huatuo'], ['daqiao_jie', 'mizhu', 'zhenji'], 92)
    const cq = s.generals[0]
    s.pendingResponseQueue = []
    chainGeneral(s, cq, '品第')
    check('陈群自己横置也询问法恩', !!findPending(s, 'chenqun_faen'), queue(s))
}

console.log('[献图代价]')
{
    const s = build(['sunquan', 'zhangsong_jie', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 92)
    const sq = s.generals[3]
    const zs = s.generals[4]
    s.turnSerial = 7
    sq.damageDealtThisTurn = 2
    zs.xiantuTurn = 7
    zs.zhangsong_xiantu_targetIndex = 3
    zs.xiantuCount = 2
    zs.xiantuDamageBaseline = 1
    zs.hp = 3
    handleEndTurn(s, HUMAN_PLAYER_ID)
    processAutoExecutePending(s)
    check('献图代价失去1点体力', zs.hp === 2, zs.hp)
    check('献图结算后结束出牌阶段', s.activeGeneralIndex !== 3 || s.turnPhase !== TurnPhase.ACTION,
        `active=${s.activeGeneralIndex} phase=${s.turnPhase}`)
}

console.log('[距离修正]')
{
    const minusHorse = () => card('mh-x', EquipmentCardName.MINUS_HORSE, CardSuit.HEART, 5,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.MINUS_HORSE })
    const plusHorse = () => card('ph-x', EquipmentCardName.PLUS_HORSE, CardSuit.SPADE, 5,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.PLUS_HORSE })
    const slashInHand = () => [card('sl-x', BasicCardName.ATTACK, CardSuit.SPADE, 7)]

    // 基础距离 3、-1马：距离 2，提示里要看得到 -1马
    {
        const s = build(['sunquan', 'huatuo', 'caocao'], ['daqiao_jie', 'zhenji', 'xiahoudun'], 93)
        const sq = s.generals[3]
        sq.equip.minus_horse = minusHorse()
        sq.hand = slashInHand()
        const res = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'sl-x', targetIndices: [0] } as any)
        check('提示包含基础距离与-1马',
            !!res && 'error' in res && res.error.includes('距离2（基础3，-1马-1）'), res)
    }

    // 用户报告的情况：基础距离 2、-1马 → 距离 1，可以出杀
    {
        const s = build(['sunquan', 'huatuo', 'caocao'], ['zhenji', 'daqiao_jie', 'xiahoudun'], 94)
        const sq = s.generals[3]
        sq.equip.minus_horse = minusHorse()
        sq.hand = slashInHand()
        const res = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'sl-x', targetIndices: [1] } as any)
        check('基础距离2经-1马后可以出杀', !(res && 'error' in res), res)
    }

    // 目标有 +1马：距离又被加回 2
    {
        const s = build(['sunquan', 'huatuo', 'caocao'], ['zhenji', 'daqiao_jie', 'xiahoudun'], 95)
        const sq = s.generals[3]
        sq.equip.minus_horse = minusHorse()
        sq.hand = slashInHand()
        s.generals[1].equip.plus_horse = plusHorse()
        const res = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'sl-x', targetIndices: [1] } as any)
        check('提示说明目标+1马把距离加了回来',
            !!res && 'error' in res && res.error.includes('-1马-1') && res.error.includes('目标+1马+1'), res)
    }

    // 目标方有文聘-竞（镇卫）：距离 +1
    {
        const s = build(['sunquan', 'huatuo', 'caocao'], ['wenpin_jing', 'daqiao_jie', 'xiahoudun'], 96)
        const sq = s.generals[3]
        sq.equip.minus_horse = minusHorse()
        sq.hand = slashInHand()
        const res = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'sl-x', targetIndices: [1] } as any)
        check('提示说明镇卫把距离加了回来',
            !!res && 'error' in res && res.error.includes('-1马-1') && res.error.includes('镇卫+1'), res)
    }
}

console.log('[渐营]')
{
    const state = build(['jushou', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'])
    const js = state.generals[3]
    js.hand = [
        card('w1', TrickCardName.DRAW_TWO, CardSuit.HEART, 7, CardCategory.TRICK, { trickType: 'instant' }),
        card('w2', TrickCardName.DRAW_TWO, CardSuit.HEART, 9, CardCategory.TRICK, { trickType: 'instant' }),
    ]
    state.deck = Array.from({ length: 12 }, (_, i) => card('d' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    handleUseCard(state, HUMAN_PLAYER_ID, { cardId: 'w1', targetIndices: [] } as any)
    negateWindowTimeout(state)
    state.pendingResponseQueue = []
    handleUseCard(state, HUMAN_PLAYER_ID, { cardId: 'w2', targetIndices: [] } as any)
    negateWindowTimeout(state)
    const prompt = findPending(state, 'jushou_jianying')
    check('同花色后询问发动', !!prompt, queue(state))
    if (prompt) {
        state.pendingResponseQueue = [prompt]
        const before = js.hand.length
        handleRespond(state, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        check('确认后摸一张牌', js.hand.length === before + 1, `${before} -> ${js.hand.length}`)
    }
}

console.log('[渐营②]')
{
    const state = build(['jushou_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'])
    const js = state.generals[3]
    js.hand = [
        card('jy1', TrickCardName.DRAW_TWO, CardSuit.HEART, 7, CardCategory.TRICK, { trickType: 'instant' }),
        card('jy2', BasicCardName.DODGE, CardSuit.SPADE, 2),
        card('jy3', BasicCardName.DODGE, CardSuit.SPADE, 3),
    ]
    state.deck = Array.from({ length: 12 }, (_, i) => card('jd' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    handleUseCard(state, HUMAN_PLAYER_ID, { cardId: 'jy1', targetIndices: [] } as any)
    negateWindowTimeout(state)
    state.pendingResponseQueue = []
    const useRes = handleUseSkill(state, HUMAN_PLAYER_ID, {
        skillId: 'jushou_jie_jianying', cardIds: ['jy2'],
    } as any)
    check('渐营②可发动', !(useRes && 'error' in useRes), useRes)
    const usePrompt = findPending(state, 'jushou_jie_jianying_use')
    check('渐营②询问基本牌用法', !!usePrompt, queue(state))
    if (usePrompt) {
        state.pendingResponseQueue = [usePrompt]
        handleRespond(state, HUMAN_PLAYER_ID, { action: 'attack' } as any)
        const targetPrompt = findPending(state, 'jushou_jie_jianying_target')
        check('渐营②视为【杀】后选目标', !!targetPrompt, queue(state))
        check('渐营②已把牌置入弃牌堆', state.discard.some(c => c.id === 'jy2'))
        if (targetPrompt) {
            state.pendingResponseQueue = [targetPrompt]
            handleRespond(state, HUMAN_PLAYER_ID, { targetIndex: 2 } as any)
            check('渐营②的【杀】计入次数', state.attackUsedThisTurn === 1, state.attackUsedThisTurn)
            check('渐营②沿用上一张牌的花色', js.lastUsedCard?.suit === CardSuit.HEART, js.lastUsedCard)
            check('渐营②视为使用的牌触发渐营①', !!findPending(state, 'jushou_jianying'), queue(state))
        }
    }
    const repeat = handleUseSkill(state, HUMAN_PLAYER_ID, {
        skillId: 'jushou_jie_jianying', cardIds: ['jy3'],
    } as any)
    check('渐营②出牌阶段限一次',
        !!repeat && 'error' in repeat && repeat.error.includes('本阶段已发动过'), repeat)
}

console.log('[奋威（界甘宁）]')
{
    // 桃园结义同样算“指定至少两个目标”；界奋威可令其中任意名（含敌方）无效
    const s = build(['ganning_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'])
    const gn = s.generals[3]
    gn.hand = [card('pw1', TrickCardName.PEACH_GARDEN, CardSuit.HEART, 1, CardCategory.TRICK, { trickType: 'instant' })]
    s.generals[0].hp -= 1
    s.generals[4].hp -= 1
    const res = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'pw1', targetIndices: [] } as any)
    check('桃园结义触发奋威', !(res && 'error' in res), res)
    const fw = findPending(s, 'ganning_jie_fenwei')
    check('界奋威询问任意名目标', !!fw, queue(s))
    if (fw) {
        handleRespond(s, HUMAN_PLAYER_ID, { action: '0' } as any)
        check('界奋威可选择敌方目标',
            !s.pendingResponseQueue.some((p: any) => p.type === ResponseType.PEACH_GARDEN_HEAL && p.targetGeneralIndex === 0),
            queue(s))
        check('界奋威只令选定目标无效',
            s.pendingResponseQueue.some((p: any) => p.type === ResponseType.PEACH_GARDEN_HEAL && p.targetGeneralIndex === 4),
            queue(s))
        check('界奋威限定技（已发动）', gn.fenweiUsed === true, String(gn.fenweiUsed))
        // 选定一个目标后引擎继续询问其余目标：全部结束，然后才补算「其余目标」
        for (let i = 0; i < 10; i++) {
            const rest = findPending(s, 'ganning_jie_fenwei')
            if (!rest) break
            handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        }
        check('界奋威：其余目标结算后再结算一次（入队 extra_target_use）',
            s.pendingResponseQueue.some((p: any) => p.context?.skillId === 'extra_target_use'
                && p.context?.extraTargetIndex === 4), queue(s))
    }
}

console.log('[奋威：一次豁免己方所有人]')
{
    // 逐个点目标容易漏掉队友（seed 3241003642 漏了吕布-竞），询问里要有一个「己方全体」选项
    const s = build(['ganning_jie', 'lvbu_jing', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 987002)
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    const gn = s.generals[3]
    const arrows = card('fw-arrows', TrickCardName.ARROWS, CardSuit.HEART, 1, CardCategory.TRICK, { trickType: 'instant' })
    gn.hand = [arrows]
    const res = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: arrows.id, targetIndices: [] } as any)
    check('万箭齐发触发界奋威', !(res && 'error' in res), res)
    const fwAsk = findPending(s, 'ganning_jie_fenwei')
    const fwActions = ((pendingCtx(fwAsk).options as { action: string }[] | undefined) ?? []).map(o => o.action)
    check('奋威询问提供「令所有己方目标无效」', fwActions.includes('allFriendly'), fwActions)
    if (fwAsk) {
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'allFriendly' } as any)
        const dodgeTargets = s.pendingResponseQueue
            .filter((p: any) => p.type === ResponseType.AOE_DODGE)
            .map((p: any) => p.targetGeneralIndex)
        check('奋威一次豁免己方所有人（含吕布-竞与华佗）',
            !dodgeTargets.includes(4) && !dodgeTargets.includes(5)
            && [0, 1, 2].every(i => dodgeTargets.includes(i)), dodgeTargets)
    }
}

console.log('[奋威：限定技整局一次]')
{
    const s = build(['ganning_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 987003)
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    const gn = s.generals[3]
    const makeArrows = (id: string) =>
        card(id, TrickCardName.ARROWS, CardSuit.HEART, 1, CardCategory.TRICK, { trickType: 'instant' })
    // 本轮第一次：放弃不算发动，可以再问
    gn.hand = [makeArrows('fw-a')]
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'fw-a', targetIndices: [] } as any)
    const firstAsk = findPending(s, 'ganning_jie_fenwei')
    check('界奋威本轮首次询问', !!firstAsk, queue(s))
    if (firstAsk) handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    gn.hand = [makeArrows('fw-b')]
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'fw-b', targetIndices: [] } as any)
    const secondAsk = findPending(s, 'ganning_jie_fenwei')
    check('界奋威放弃后同一轮仍可再问', !!secondAsk, queue(s))
    if (secondAsk) {
        handleRespond(s, HUMAN_PLAYER_ID, { action: '0' } as any)
        // 选完一个目标后引擎会继续询问剩余目标：全部放弃，清掉本轮的残留询问
        for (let i = 0; i < 10; i++) {
            if (!findPending(s, 'ganning_jie_fenwei')) break
            handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        }
    }
    check('界奋威发动后标记限定技已用', gn.fenweiUsed === true, String(gn.fenweiUsed))
    // 限定技：本轮第三次不再询问
    gn.hand = [makeArrows('fw-c')]
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'fw-c', targetIndices: [] } as any)
    check('界奋威限定技（整局只询问一次）', !findPending(s, 'ganning_jie_fenwei'), queue(s))
    // 限定技：下一轮也不恢复
    s.roundSerial = (s.roundSerial ?? 0) + 1
    gn.hand = [makeArrows('fw-d')]
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'fw-d', targetIndices: [] } as any)
    check('界奋威下一轮不再恢复（限定技）', !findPending(s, 'ganning_jie_fenwei'), queue(s))
}

console.log('[直言（虞翻）]')
{
    // 摸到的装备牌要按“使用装备”处理：旧装备进弃牌堆（触发枭姬等），不能直接覆盖
    const s = build(['yufan', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'])
    const yf = s.generals[3]
    yf.hand = []
    yf.hp = yf.maxHp - 1
    yf.equip.weapon = card('old-w', EquipmentCardName.ZHANGBA_SPEAR, CardSuit.SPADE, 12,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON })
    s.deck = [
        card('new-w', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 2 }),
        ...Array.from({ length: 10 }, (_, i) => card('zy-d' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1)),
    ]
    handleEndTurn(s, HUMAN_PLAYER_ID)
    const zy = findPending(s, 'yufan_zhiyan')
    check('结束阶段询问直言', !!zy, queue(s))
    if (zy) {
        s.pendingResponseQueue = [zy]
        handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 3 } as any)
        check('直言的新装备进入装备区', yf.equip.weapon?.id === 'new-w', yf.equip.weapon)
        check('直言替换的旧装备进入弃牌堆', s.discard.some(c => c.id === 'old-w'), s.discard.map(c => c.id))
        check('直言使用装备后回复1点体力', yf.hp === yf.maxHp, `${yf.hp}/${yf.maxHp}`)
    }
}

console.log('[窃听]')
{
    const state = build(['caifuren', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'])
    const cf = state.generals[3]
    cf.hand = []
    state.deck = [card('q1', BasicCardName.PEACH, CardSuit.HEART, 3), card('q2', BasicCardName.PEACH, CardSuit.HEART, 4)]
    state.activeGeneralIndex = 0
    state.activePlayerFaction = Faction.COOL
    handleEndTurn(state, AI_PLAYER_ID)
    const prompt = findPending(state, 'caifuren_qieting')
    check('他人回合结束询问发动', !!prompt, queue(state))
    if (prompt) {
        state.pendingResponseQueue = [prompt]
        handleRespond(state, HUMAN_PLAYER_ID, { action: 'draw' } as any)
        check('确认后摸一张牌', cf.hand.map((c: any) => c.id).join() === 'q1', cf.hand.map((c: any) => c.id))
    }
}

console.log('[骁果]')
{
    const state = build(['sunquan', 'huatuo', 'caocao'], ['yuejin', 'guojia', 'zhenji'])
    const yj = state.generals[0]
    yj.hand = [card('b1', BasicCardName.PEACH, CardSuit.HEART, 5)]
    const victim = state.generals[3]
    victim.hp = 2
    state.activeGeneralIndex = 3
    state.activePlayerFaction = Faction.WARM
    handleEndTurn(state, HUMAN_PLAYER_ID)
    const prompt = findPending(state, 'yuejin_xiaoguo')
    check('结束阶段询问发动', !!prompt, queue(state))
    if (prompt) {
        state.pendingResponseQueue = [prompt]
        handleRespond(state, AI_PLAYER_ID, { action: 'confirm' } as any)
        check('确认后进入选牌', queue(state).some((q: string) => q.startsWith('skill_pick_card')), queue(state))
        handleRespond(state, AI_PLAYER_ID, { cardIds: ['b1'] } as any)
        processAutoExecutePending(state)
        check('无装备时目标受 1 点伤害', victim.hp === 1, victim.hp)
    }
}

console.log('[出杀次数：只约束当前回合角色自己的出牌阶段]')
{
    // 借刀杀人：被要求出杀的武将不在自己的出牌阶段，这一刀既不占额度，也不该被额度挡住
    const state = build(['zhangfei', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3310)
    const active = state.generals[3]
    const holder = state.generals[0]
    holder.equip.weapon = card('w1', EquipmentCardName.CROSSBOW, CardSuit.SPADE, 1,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON })
    holder.hand = [card('sl1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    const victim = state.generals[1]
    victim.hand = []
    state.generals[4].hand = []
    active.hand = [
        card('bd1', TrickCardName.BORROW_SWORD, CardSuit.CLUB, 3, CardCategory.TRICK, { trickType: 'instant' }),
        card('sl2', BasicCardName.ATTACK, CardSuit.SPADE, 8),
    ]
    state.activeGeneralIndex = 3
    const borrow = handleUseCard(state, HUMAN_PLAYER_ID, { cardId: 'bd1', targetIndices: [0, 1] } as any)
    check('借刀杀人可以使用', !(borrow && 'error' in borrow), borrow)
    // 无懈可击窗口：无人响应后进入持刀者的出杀询问
    negateWindowTimeout(state)
    const ask = state.pendingResponseQueue.find((p: any) => p.type === ResponseType.BORROW_SWORD_RESPONSE)
    check('借刀杀人询问持刀者出杀', !!ask, queue(state))
    if (ask) {
        state.pendingResponseQueue = [ask]
        handleRespond(state, AI_PLAYER_ID, { cardId: 'sl1' } as any)
        check('借刀杀人出的杀不占出牌阶段额度', state.attackUsedThisTurn === 0, state.attackUsedThisTurn)
        check('借刀杀人的杀照常进入闪响应',
            state.pendingResponseQueue.some((p: any) => p.type === ResponseType.DODGE), queue(state))
        state.pendingResponseQueue = []
        const used = handleUseCard(state, HUMAN_PLAYER_ID, { cardId: 'sl2', targetIndices: [2] } as any)
        check('别人的杀不影响自己本阶段的出杀次数', !(used && 'error' in used), used)
        check('自己出牌阶段的杀照常计数', state.attackUsedThisTurn === 1, state.attackUsedThisTurn)
    }
}

console.log('[界董卓：酒色（手牌 / 女性装备区）、横征（摸牌阶段逐人取牌）]')
{
    const j = build(['dongzhuo', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3701)
    const dz = j.generals[3]
    check('界董卓：酒色 / 横征 / 崩坏 三技齐备',
        generalHasSkill(dz, 'dongzhuo_jiuse') && generalHasSkill(dz, 'dongzhuo_hengzheng')
        && generalHasSkill(dz, 'dongzhuo_banghuai'), '')
    check('界董卓：旧「酒池」「肉林」已下掉',
        !generalHasSkill(dz, 'dongzhuo_jiuchi') && !generalHasSkill(dz, 'dongzhuo_roulin'), '')

    // 酒色①：一张手牌当【酒】——牌离手、进入醉酒状态（不再有旧酒池的「无次数限制」）
    const wineSrc = card('dz-wine-1', BasicCardName.PEACH, CardSuit.HEART, 3)
    dz.hand = [wineSrc]
    const useWine = handleUseSkill(j, HUMAN_PLAYER_ID, { skillId: 'dongzhuo_jiuse', cardIds: [wineSrc.id] } as any)
    check('酒色：手牌当【酒】结算成功', !(useWine && 'error' in useWine), useWine)
    check('酒色：手牌离手并进入醉酒', dz.hand.length === 0 && dz.wineDrunk === true,
        `hand=${dz.hand.length} drunk=${dz.wineDrunk}`)

    // 酒色②：取一名女性角色装备区的牌当【酒】
    const jf = build(['dongzhuo', 'sunshangxiang', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3702)
    const dz2 = jf.generals[3]
    const female = jf.generals[4]
    check('酒色：陪练位是女性角色', getGeneralById(female.generalId)?.gender === 'female', female.generalId)
    const bow = card('dz-bow', EquipmentCardName.KYLIN_BOW, CardSuit.SPADE, 5, CardCategory.EQUIPMENT,
        { equipSlot: EquipSlot.WEAPON })
    female.equip.weapon = bow
    dz2.hand = []
    // 枭姬要摸两张，牌堆不能是空的
    jf.deck = [
        card('dz-deck-1', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('dz-deck-2', BasicCardName.DODGE, CardSuit.HEART, 6),
    ]
    const useEquipWine = handleUseSkill(jf, HUMAN_PLAYER_ID, { skillId: 'dongzhuo_jiuse', cardIds: [bow.id] } as any)
    check('酒色：女性角色装备区的牌当【酒】', !(useEquipWine && 'error' in useEquipWine), useEquipWine)
    check('酒色：这张装备已离开她的装备区', !female.equip.weapon && dz2.wineDrunk === true,
        `weapon=${female.equip.weapon} drunk=${dz2.wineDrunk}`)
    // 口径：失去装备区里的牌 → 枭姬照常触发
    check('酒色：被取牌的女性角色照常触发【枭姬】', !!findPending(jf, 'sunshangxiang_xiaoji'), queue(jf))
    // 口径：这张牌直接当【酒】用掉，没有「装备区里的牌进入弃牌堆」这一步 → 泥首不触发，
    // 弃牌堆里也只应该有一份（当【酒】结算留下的那份），dboule 入堆会变两份
    check('酒色：取牌时不先入弃牌堆（不触发【泥首】）',
        jf.discard.filter((c: any) => c.id === bow.id).length === 1,
        jf.discard.map((c: any) => c.id).join(','))

    // 横征：没有手牌 → 摸牌阶段先询问；确认后逐人取一张（每段一张，直到把人都问完）
    const jz = build(['dongzhuo', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3703)
    const dz3 = jz.generals[3]
    dz3.hand = []
    // 其他角色的区域里得有牌才有横征的目标（夹具默认不发牌）
    jz.generals.forEach((g: any, i: number) => {
        if (i !== 3) g.hand = [card(`dz-victim-${i}`, BasicCardName.PEACH, CardSuit.HEART, 7)]
    })
    jz.turnPhase = TurnPhase.JUDGE
    runDrawPhase(jz, dz3, false, false)
    const hzAsk = findPending(jz, 'dongzhuo_hengzheng')
    check('横征：没有手牌时摸牌阶段询问', !!hzAsk, queue(jz))
    handleRespond(jz, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    const areaAsk = findPending(jz, 'dongzhuo_hengzheng_pick')
    check('横征：确认后逐人弹出取牌询问', !!areaAsk, queue(jz))
    const areaTargetIdx = pendingCtx(areaAsk)?.dongzhuo_hengzheng_targetIndex as number
    const areaTarget = jz.generals[areaTargetIdx]
    // 手牌是暗信息：按界面同样的口径报「随机一张」，由引擎从该角色手牌里取
    const beforeHand = dz3.hand.length
    handleRespond(jz, HUMAN_PLAYER_ID, { cardId: '__random_hand__' } as any)
    check('横征：取到该角色一张牌并进自己手牌', dz3.hand.length === beforeHand + 1, dz3.hand.length)

    // 崩坏：结束阶段仍是二选一（失去体力 / 减上限），旧酒池的「本回合失效」已随之移除
    const jb = build(['dongzhuo', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3704)
    const dz4 = jb.generals[3]
    dz4.hp = dz4.maxHp = 8
    runEndPhaseSkills(jb, dz4)
    const bhAsk = findPending(jb, 'dongzhuo_banghuai')
    check('崩坏：不是全场最低体力时询问', !!bhAsk, queue(jb))
    check('崩坏：测试武将没有旧酒池的失效标记', (dz4 as any).banghuaiDisabledTurn === undefined,
        (dz4 as any).banghuaiDisabledTurn)

    // 横征口径①：「区域」含判定区 —— 只有判定区有牌的角色同样算可拿目标
    // 横征口径②：取哪一张由董卓自己选（询问落在董卓身上，不转给目标）
    const jg = build(['dongzhuo', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3705)
    const dz5 = jg.generals[3]
    dz5.hand = []
    jg.generals.forEach((g: any, i: number) => { if (i !== 3) g.hand = [] })
    jg.generals[0].judgeZone = [card('dz-judge-1', BasicCardName.ATTACK, CardSuit.SPADE, 9)]
    jg.turnPhase = TurnPhase.JUDGE
    runDrawPhase(jg, dz5, false, false)
    check('横征：对手只剩判定区有牌时照样可发动', !!findPending(jg, 'dongzhuo_hengzheng'), queue(jg))
    handleRespond(jg, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    const judgePick = findPending(jg, 'dongzhuo_hengzheng_pick')
    check('横征：逐人询问的响应者是董卓（由董卓选）',
        !!judgePick && judgePick.targetGeneralIndex === 3, judgePick && judgePick.targetGeneralIndex)
    check('横征：只剩判定区有牌的人也进询问',
        pendingCtx(judgePick)?.dongzhuo_hengzheng_targetIndex === 0,
        pendingCtx(judgePick)?.dongzhuo_hengzheng_targetIndex)
    handleRespond(jg, HUMAN_PLAYER_ID, { cardId: 'dz-judge-1' } as any)
    check('横征：判定区的牌被拿走并进董卓手牌',
        jg.generals[0].judgeZone.length === 0 && dz5.hand.some((c: any) => c.id === 'dz-judge-1'),
        `judge=${jg.generals[0].judgeZone.length} hand=${dz5.hand.map((c: any) => c.id).join(',')}`)
}

console.log('[受伤后收尾锚点：狂骨 / 智迟 各自仍生效]')
{
    // 狂骨（魏延）：对距离 1 以内的角色造成伤害后入队选择
    const s2 = build(['weiyan', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3602)
    const wy = s2.generals[3]
    const kVictim = s2.generals.find(g => g !== wy && !s2.generals.slice(3).includes(g)
        && getAttackRange(wy, g, s2.generals).distance <= 1)!
    check('狂骨：陪练位次在距离 1 以内', !!kVictim
        && getAttackRange(wy, kVictim, s2.generals).distance <= 1, kVictim?.generalId)
    dealDamage(s2, wy, kVictim, 1)
    check('狂骨：造成伤害后询问回血或摸牌',
        s2.pendingResponseQueue.some((p: any) => p.type === ResponseType.SKILL_KUANGGU_CHOICE), queue(s2))

    // 智迟（陈宫）：回合外受伤后置位；自己回合受伤不置位
    const s3 = build(['chengong', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3603)
    const cg = s3.generals[3]
    check('智迟：测试武将持有智迟', generalHasSkill(cg, 'chengong_zhichi'), cg.generalId)
    s3.activeGeneralIndex = 0
    dealDamage(s3, s3.generals[0], cg, 1)
    check('智迟：回合外受伤后本回合免伤', cg.zhichiImmuneTurn === 0, cg.zhichiImmuneTurn)
    const s4 = build(['chengong', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3604)
    const cg4 = s4.generals[3]
    s4.activeGeneralIndex = 3
    dealDamage(s4, s4.generals[0], cg4, 1)
    check('智迟：自己回合受伤不置位', cg4.zhichiImmuneTurn === undefined, cg4.zhichiImmuneTurn)
}

console.log('[造成或受到伤害后锚点：恩怨 / 权计 / 称象 / 恢拓 / 邀名]')
{
    // 恩怨（界法正）：受伤后伤害来源被问「交一张手牌，否则失去1点体力」
    const e1 = build(['fazheng_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3611)
    const fz = e1.generals[3]
    check('恩怨：测试武将持有恩怨', generalHasSkill(fz, 'fazheng_enyuan'), fz.generalId)
    e1.generals[0].hand = [card('enyuan-src', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    dealDamage(e1, e1.generals[0], fz, 1)
    check('恩怨：受伤后询问伤害来源交牌或失去体力',
        !!findPending(e1, 'fazheng_enyuan'), queue(e1))

    // 权计（界钟会）：造成伤害后自己也被问一次（来源与本人都持有该技能）
    const q1 = build(['zhonghui_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3612)
    const qjOwner = q1.generals[3]
    check('权计：测试武将持有权计', generalHasSkill(qjOwner, 'zhonghui_quanji'), qjOwner.generalId)
    dealDamage(q1, qjOwner, q1.generals[0], 1)
    check('权计：造成伤害后询问摸牌并置“权”',
        !!findPending(q1, 'zhonghui_quanji'), queue(q1))

    // 称象（界曹冲）：需要牌堆非空
    const c1 = build(['caochong_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3613)
    const cx = c1.generals[3]
    check('称象：测试武将持有称象', generalHasSkill(cx, 'caochong_chengxiang'), cx.generalId)
    c1.deck = [card('chengxiang-d0', BasicCardName.DODGE, CardSuit.HEART, 1)]
    dealDamage(c1, c1.generals[0], cx, 1)
    check('称象：受伤后询问亮牌堆顶并获得牌',
        !!findPending(c1, 'caochong_chengxiang'), queue(c1))

    // 恢拓（界曹叡）：需要牌堆非空
    const h1 = build(['caorui', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3614)
    const cr = h1.generals[3]
    check('恢拓：测试武将持有恢拓', generalHasSkill(cr, 'caorui_huituo'), cr.generalId)
    h1.deck = [card('huituo-d0', BasicCardName.DODGE, CardSuit.HEART, 1)]
    dealDamage(h1, h1.generals[0], cr, 1)
    check('恢拓：受伤后询问判定回血或摸牌',
        !!findPending(h1, 'caorui_huituo'), queue(h1))

    // 邀名（界全琮）：受伤后入队选目标；同一回合第二次受伤不再问
    const y1 = build(['quancong', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3615)
    const qc = y1.generals[3]
    // 夹具不带回合序号（undefined），会被 yaomingTurn === turnSerial 误判成“本回合已问过”，先给它一个序号
    y1.turnSerial = 1
    check('邀名：测试武将持有邀名', generalHasSkill(qc, 'quancong_yaoming'), qc.generalId)
    dealDamage(y1, y1.generals[0], qc, 1)
    check('邀名：受伤后询问选择一名角色',
        y1.pendingResponseQueue.some((p: any) => p.type === ResponseType.SKILL_CHOOSE_TARGET
            && pendingCtx(p).skillId === 'quancong_yaoming'), queue(y1))
    const yaomingBefore = y1.pendingResponseQueue.filter((p: any) =>
        pendingCtx(p).skillId === 'quancong_yaoming').length
    dealDamage(y1, y1.generals[0], qc, 1)
    const yaomingAfter = y1.pendingResponseQueue.filter((p: any) =>
        pendingCtx(p).skillId === 'quancong_yaoming').length
    check('邀名：同一回合第二次受伤不再询问', yaomingAfter === yaomingBefore,
        `${yaomingBefore}->${yaomingAfter}`)
}

console.log('[濒死入口锚点：赍志 / 还阴 / 完杀]')
{
    // 赍志（SP荀彧）：本回合首次进濒死回 1 点，回到 0 以上就直接中止濒死流程
    const s1 = build(['xunyu_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3621)
    s1.turnSerial = 3621
    const t1 = s1.generals[3]
    t1.hp = 0
    enterDyingState(s1, s1.generals[0], t1)
    check('赍志：本回合首次濒死回 1 点并中止后续求桃',
        t1.hp === 1 && t1.jizhiTurn === 3621
        && !s1.pendingResponseQueue.some((p: any) => p.type === ResponseType.PEACH_SAVE_ASK),
        `${t1.hp}/${t1.jizhiTurn} queue=${queue(s1)}`)

    // 赍志：没救活时求桃只问本人（其他角色不能对其使用【桃】）
    const s2 = build(['xunyu_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3622)
    s2.turnSerial = 3622
    const t2 = s2.generals[3]
    t2.hp = -1
    enterDyingState(s2, s2.generals[0], t2)
    const ask2 = s2.pendingResponseQueue.find((p: any) => p.type === ResponseType.PEACH_SAVE_ASK) as any
    check('赍志：求桃只问濒死者本人',
        !!ask2 && ask2.targetGeneralIndex === 3 && (pendingCtx(ask2).remainingAskers as number[]).length === 0,
        queue(s2))

    // 还阴（族荀采）：进濒死把手牌摸至四张
    const s3 = build(['xuncai_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3623)
    s3.turnSerial = 3623
    s3.deck = Array.from({ length: 6 }, (_, i) => card('hy' + i, BasicCardName.PEACH, CardSuit.HEART, 4))
    const t3 = s3.generals[3]
    t3.hand = []
    t3.hp = -1
    enterDyingState(s3, s3.generals[0], t3)
    check('还阴：进濒死将手牌摸至四张', t3.hand.length === 4, t3.hand.length)

    // 完杀（贾诩）：只留濒死者本人与完杀拥有者，其余角色不进询问队列
    const s4 = build(['jiaxu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3624)
    s4.turnSerial = 3624
    s4.activeGeneralIndex = 3
    const d4 = s4.generals[4]
    d4.hp = -1
    enterDyingState(s4, s4.generals[0], d4)
    const ask4 = s4.pendingResponseQueue.find((p: any) => p.type === ResponseType.PEACH_SAVE_ASK) as any
    const askers4 = ask4 ? (pendingCtx(ask4).remainingAskers as number[]) : []
    check('完杀：只保留濒死者本人与完杀拥有者',
        !!ask4 && ask4.targetGeneralIndex === 3 && askers4.length === 1 && askers4[0] === 4,
        `${queue(s4)} askers=${JSON.stringify(askers4)}`)

    // 极略·完杀（神司马懿，新版）：不再于濒死时自动发动，也不消耗“忍”
    const s5 = build(['simayi_shen', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3625)
    s5.turnSerial = 3625
    s5.activeGeneralIndex = 3
    const sm = s5.generals[3]
    // 完杀是【极略】的子技能，未觉醒的神司马懿没有，测试里按“已获得”挂上去
    sm.acquiredSkills = ['simayi_shen_wansha']
    sm.renjieMarks = 2
    const d5 = s5.generals[4]
    d5.hp = -1
    enterDyingState(s5, s5.generals[0], d5)
    check('极略·完杀：濒死不再自动移去“忍”', sm.renjieMarks === 2, sm.renjieMarks)

    // 仁心（界曹冲）：其他角色濒死且有装备牌时入队询问
    const s6 = build(['caocao', 'huatuo', 'caochong_jie'], ['liubei', 'guojia', 'zhenji'], 3626)
    s6.turnSerial = 3626
    const cc = s6.generals[5]
    const d6 = s6.generals[4]
    cc.equip.weapon = card('renxin-w', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    d6.hp = -1
    enterDyingState(s6, s6.generals[0], d6)
    const rxAsk = s6.pendingResponseQueue.find((p: any) => pendingCtx(p).skillId === 'caochong_renxin') as any
    check('仁心：其他角色濒死时询问翻面弃装备回血',
        !!rxAsk && rxAsk.targetGeneralIndex === 5
        && pendingCtx(rxAsk).caochong_renxin_targetIndex === 4, queue(s6))
}

console.log('[伤害后段锚点：抚蛮 / 御策 / 辟田 / 穿屋]')
{
    // 御策（界满宠）：afterDamageCardPost 里排第二（order 20），展示最便宜的一张手牌并让来源二选一
    const u1 = build(['manchong_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3631)
    const mc = u1.generals[3]
    check('御策：测试武将持有御策', generalHasSkill(mc, 'manchong_yuce'), mc.generalId)
    mc.hand = [card('yuce-h0', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    dealDamage(u1, u1.generals[0], mc, 1)
    const yuceOwnerAsk = u1.pendingResponseQueue.find((p: any) => pendingCtx(p).skillId === 'manchong_yuce') as any
    check('御策：受伤后先询问满宠本人是否发动',
        !!yuceOwnerAsk && yuceOwnerAsk.targetGeneralIndex === 3
        && pendingCtx(yuceOwnerAsk).manchong_yuce_ownerIndex === 3, queue(u1))
    if (yuceOwnerAsk) {
        u1.pendingResponseQueue = [yuceOwnerAsk]
        handleRespond(u1, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    }
    const yuceAsk = u1.pendingResponseQueue.find((p: any) => pendingCtx(p).skillId === 'manchong_yuce') as any
    check('御策：满宠确认后询问伤害来源弃不同类别牌或令其回血',
        !!yuceAsk && yuceAsk.targetGeneralIndex === 0
        && pendingCtx(yuceAsk).manchong_yuce_ownerIndex === 3, queue(u1))

    // 辟田（郑浑）：被评荐 / 死志 隔开，独立锚点 afterDamagePitian，手牌上限累计 +1
    const p1 = build(['zhenghun', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3632)
    const zh = p1.generals[3]
    check('辟田：测试武将持有辟田', generalHasSkill(zh, 'zhenghun_pitian'), zh.generalId)
    dealDamage(p1, p1.generals[0], zh, 1)
    check('辟田：受伤后手牌上限累计 +1', zh.pitianBonus === 1, zh.pitianBonus)

    // 穿屋（张华）：被酒诗隔开，独立锚点 afterDamageChuanwu，失去前 X 个技能并摸等量牌
    const w1 = build(['zhanghua', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3633)
    w1.turnSerial = 3633
    w1.deck = Array.from({ length: 4 }, (_, i) => card('cw' + i, BasicCardName.DODGE, CardSuit.HEART, 1))
    const cwOwner = w1.generals[3]
    check('穿屋：测试武将持有穿屋', generalHasSkill(cwOwner, 'zhanghua_chuanwu'), cwOwner.generalId)
    const cwHandBefore = cwOwner.hand.length
    dealDamage(w1, w1.generals[0], cwOwner, 1)
    check('穿屋：受伤后失去 1 个技能并摸 1 张牌',
        (cwOwner.chuanwuLost ?? []).length === 1
        && cwOwner.lostSkills?.includes((cwOwner.chuanwuLost ?? [])[0]) === true
        && cwOwner.chuanwuTurn === 3633
        && cwOwner.hand.length === cwHandBefore + 1,
        `lost=${JSON.stringify(cwOwner.chuanwuLost)} hand=${cwHandBefore}->${cwOwner.hand.length}`)

    // 抚蛮（马忠）：afterDamageCardPost 里排第一（order 10），只有【杀】造成伤害才给马忠补一张
    const f1 = build(['mazhong', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3634)
    f1.deck = Array.from({ length: 4 }, (_, i) => card('fm' + i, BasicCardName.DODGE, CardSuit.HEART, 1))
    const mz = f1.generals[3]
    check('抚蛮：测试武将持有抚蛮', generalHasSkill(mz, 'mazhong_fuman'), mz.generalId)
    const fmOwner = f1.generals[5]
    const fmHandBefore = fmOwner.hand.length
    mz.fumanDamageOwner = 5
    dealDamage(f1, mz, f1.generals[4], 1, undefined, { fromSlash: true })
    check('抚蛮：【杀】造成伤害后持有者摸 2 张并清空标记',
        fmOwner.hand.length === fmHandBefore + 2 && mz.fumanDamageOwner === undefined,
        `hand=${fmHandBefore}->${fmOwner.hand.length} owner=${mz.fumanDamageOwner}`)
}

console.log('[伤害后询问锚点：先著 / 利驭 / 奸雄]')
{
    // 先著（闪张郃）：xianzhuSlashId 与本次伤害牌一致时入队“是否使用弃置的那张牌”，并清两个标记
    const x1 = build(['zhanghe_shan', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3641)
    const zh2 = x1.generals[3]
    check('先著：测试武将持有先著', generalHasSkill(zh2, 'zhanghe_shan_xianzhu'), zh2.generalId)
    x1.discard = [card('xz-discard', BasicCardName.DODGE, CardSuit.HEART, 2)]
    zh2.xianzhuSlashId = 'xz-slash'
    zh2.xianzhuDiscardCardId = 'xz-discard'
    dealDamage(x1, zh2, x1.generals[4], 1, 'xz-slash')
    check('先著：伤害牌匹配时询问是否使用本次弃置的牌',
        !!findPending(x1, 'zhanghe_shan_xianzhu_use')
        && zh2.xianzhuSlashId === undefined && zh2.xianzhuDiscardCardId === undefined,
        `queue=${queue(x1)} slashId=${zh2.xianzhuSlashId}`)

    // 先著：伤害牌不匹配时不询问，标记保留
    const x2 = build(['zhanghe_shan', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3642)
    const zh3 = x2.generals[3]
    zh3.xianzhuSlashId = 'other-slash'
    zh3.xianzhuDiscardCardId = 'xz-discard'
    dealDamage(x2, zh3, x2.generals[4], 1, 'xz-slash')
    check('先著：伤害牌不匹配时不询问且保留标记',
        !findPending(x2, 'zhanghe_shan_xianzhu_use') && zh3.xianzhuSlashId === 'other-slash',
        `queue=${queue(x2)}`)

    // 利驭（界吕布）：以【杀】造成伤害且目标区域有牌时询问
    const l1 = build(['lvbu_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3643)
    const lb = l1.generals[3]
    check('利驭：测试武将持有利驭', generalHasSkill(lb, 'lvbu_jie_liyu'), lb.generalId)
    l1.generals[4].hand = [card('lvbu_liyu_triggered-h0', BasicCardName.DODGE, CardSuit.HEART, 1)]
    dealDamage(l1, lb, l1.generals[4], 1, undefined, { fromSlash: true })
    const liyuAsk = l1.pendingResponseQueue.find((p: any) => pendingCtx(p).skillId === 'lvbu_jie_liyu') as any
    check('利驭：【杀】造成伤害后询问获得其一张牌',
        !!liyuAsk && liyuAsk.targetGeneralIndex === 3 && pendingCtx(liyuAsk).lvbu_liyu_targetIndex === 4,
        queue(l1))

    // 利驭：非【杀】伤害不询问
    const l2 = build(['lvbu_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3644)
    l2.generals[4].hand = [card('lvbu_liyu_triggered-h0', BasicCardName.DODGE, CardSuit.HEART, 1)]
    dealDamage(l2, l2.generals[3], l2.generals[4], 1)
    check('利驭：非【杀】伤害不询问',
        !findPending(l2, 'lvbu_jie_liyu'), queue(l2))

    // 奸雄（曹操）：有伤害牌时询问；界曹操（无伤害牌也问，牌堆空时只摸牌）
    const j1 = build(['caocao', 'huatuo', 'sunquan'], ['guojia', 'sunquan', 'zhenji'], 3645)
    const cc1 = j1.generals[3]
    check('奸雄：测试武将持有奸雄', generalHasSkill(cc1, 'caocao_jianxiong'), cc1.generalId)
    dealDamage(j1, j1.generals[0], cc1, 1, 'jianxiong-card')
    check('奸雄：受伤后询问获得造成伤害的牌',
        !!findPending(j1, 'caocao_jianxiong'),
        queue(j1))

    const j2 = build(['caocao_jie', 'huatuo', 'sunquan'], ['guojia', 'sunquan', 'zhenji'], 3646)
    const cc2 = j2.generals[3]
    check('奸雄：界曹操持有界奸雄', generalHasSkill(cc2, 'caocao_jie_jianxiong'), cc2.generalId)
    dealDamage(j2, j2.generals[0], cc2, 1)
    check('奸雄：界曹操无伤害牌时仍询问（可获得牌并摸一张）',
        !!findPending(j2, 'caocao_jianxiong'), queue(j2))
}

console.log('[受伤后询问锚点：潜龙 / 刚烈]')
{
    // 潜龙（曹髦）：受伤后按已损失体力值询问；满血时不问
    const q1 = build(['caomao', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3651)
    const cm = q1.generals[3]
    check('潜龙：测试武将持有潜龙', generalHasSkill(cm, 'caomao_qianlong'), cm.generalId)
    q1.deck = Array.from({ length: 5 }, (_, i) => card('ql' + i, BasicCardName.ATTACK, CardSuit.SPADE, 7))
    dealDamage(q1, q1.generals[0], cm, 1)
    const qlAsk = q1.pendingResponseQueue.find((p: any) => pendingCtx(p).skillId === 'caomao_qianlong') as any
    check('潜龙：受伤后询问展示牌堆顶三张（上限=已损失体力值）',
        !!qlAsk && pendingCtx(qlAsk).caomao_qianlong_max === 1, queue(q1))

    const q2 = build(['caomao', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3652)
    q2.deck = Array.from({ length: 5 }, (_, i) => card('ql' + i, BasicCardName.ATTACK, CardSuit.SPADE, 7))
    dealDamage(q2, q2.generals[0], q2.generals[3], 0)
    check('潜龙：未受伤时不询问', !findPending(q2, 'caomao_qianlong'), queue(q2))

    // 刚烈（夏侯惇）：按点数逐次询问，每次带伤害来源座位
    const g1 = build(['xiahoudun', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3653)
    const xh = g1.generals[3]
    check('刚烈：测试武将持有刚烈', generalHasSkill(xh, 'xiahoudun_ganglie'), xh.generalId)
    g1.deck = Array.from({ length: 4 }, (_, i) => card('gl' + i, BasicCardName.ATTACK, CardSuit.SPADE, 7))
    dealDamage(g1, g1.generals[0], xh, 1)
    const glAsk = g1.pendingResponseQueue.find((p: any) => pendingCtx(p).skillId === 'xiahoudun_ganglie') as any
    check('刚烈：受伤后询问判定（来源座位已带）',
        !!glAsk && pendingCtx(glAsk).attackerGeneralIndex === 0, queue(g1))

    // 竞版刚烈不要求伤害来源：由夏侯惇自己选判定对象
    const g2 = build(['xiahoudun_jing', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3654)
    const xh2 = g2.generals[3]
    check('刚烈：竞版武将持有竞版刚烈', generalHasSkill(xh2, 'xiahoudun_jing_ganglie'), xh2.generalId)
    g2.deck = Array.from({ length: 4 }, (_, i) => card('gl' + i, BasicCardName.ATTACK, CardSuit.SPADE, 7))
    dealDamage(g2, null, xh2, 1)
    check('刚烈：竞版无伤害来源也能询问',
        !!findPending(g2, 'xiahoudun_jing_ganglie'), queue(g2))
}

console.log('[受伤后询问锚点：慨公 / 解围 / 矜谨]')
{
    // 慨公（骥李典）：受伤管线里两个方向各问一次，区间上下文带对面座位
    const k1 = build(['lidian_ji', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3661)
    const ld = k1.generals[3]
    check('慨公：测试武将持有慨公', generalHasSkill(ld, 'lidian_ji_kaigong'), ld.generalId)
    k1.deck = Array.from({ length: 6 }, (_, i) => card('kg' + i, BasicCardName.ATTACK, CardSuit.SPADE, 7))
    ld.hand = [card('kgh1', BasicCardName.ATTACK, CardSuit.HEART, 2), card('kgh2', BasicCardName.DODGE, CardSuit.DIAMOND, 2)]
    k1.generals[0].hand = [card('kgo1', BasicCardName.ATTACK, CardSuit.CLUB, 3)]
    dealDamage(k1, ld, k1.generals[0], 1)
    const kgAsk = k1.pendingResponseQueue.find((p: any) => pendingCtx(p).skillId === 'lidian_ji_kaigong') as any
    check('慨公：造成伤害后询问（对面座位=0，两项选项）',
        !!kgAsk && pendingCtx(kgAsk).lidian_ji_kaigong_otherIndex === 0
        && (pendingCtx(kgAsk).options as any[]).filter(o => o.action !== 'decline').length === 2, queue(k1))

    // 同回合限一次：已有询问在队列里时不再追加
    const kgCount = k1.pendingResponseQueue.filter((p: any) => pendingCtx(p).skillId === 'lidian_ji_kaigong').length
    check('慨公：同一次伤害不重复入队', kgCount === 1, String(kgCount))

    // 解围（谋曹仁）：背面朝上受伤后二选一；正面朝上不问
    const jw = build(['caoren_mou', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3662)
    const cr = jw.generals[3]
    check('解围：测试武将持有解围', generalHasSkill(cr, 'caoren_mou_jiewei'), cr.generalId)
    cr.flipped = true
    dealDamage(jw, jw.generals[0], cr, 1)
    const jwAsk = jw.pendingResponseQueue.find((p: any) => pendingCtx(p).skillId === 'caoren_mou_jiewei') as any
    check('解围：背面朝上受伤后询问（翻面 / 护甲两项）',
        !!jwAsk && (pendingCtx(jwAsk).options as any[]).filter(o => o.action !== 'decline').length === 2, queue(jw))

    const jw2 = build(['caoren_mou', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3663)
    dealDamage(jw2, jw2.generals[0], jw2.generals[3], 1)
    check('解围：正面朝上受伤后不询问', !findPending(jw2, 'caoren_mou_jiewei'), queue(jw2))

    // 矜谨（SP秦朗）：受伤者侧先问（锚点 afterDamageAliveJinjin），带来源座位与 X
    const jj = build(['qinlang_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3664)
    const ql = jj.generals[3]
    check('矜谨：测试武将持有矜谨', generalHasSkill(ql, 'qinlang_sp_jinjin'), ql.generalId)
    dealDamage(jj, jj.generals[0], ql, 1)
    const jjAsk = jj.pendingResponseQueue.find((p: any) => pendingCtx(p).skillId === 'qinlang_sp_jinjin') as any
    // 顺手收口：同一个 pendingCtx(...).qinlang_sp_jinjin_handLimitGap 连读两次，strict 下 TS 无法保留第一次的
    // `typeof === 'number'` 收窄，第二次读报「可能为 undefined」。取值提到 check 之前。
    const jjX = jjAsk ? (pendingCtx(jjAsk).qinlang_sp_jinjin_handLimitGap as number | undefined) : undefined
    check('矜谨：受伤后询问（来源座位=0，X≥1）',
        !!jjAsk && pendingCtx(jjAsk).qinlang_sp_jinjin_sourceIndex === 0
        && typeof jjX === 'number' && jjX >= 1, queue(jj))

    // 造成伤害侧：锚点 afterDamageAliveJinjinSource，来源座位是受伤者
    const jj2 = build(['qinlang_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3665)
    const ql2 = jj2.generals[3]
    dealDamage(jj2, ql2, jj2.generals[0], 1)
    const jjAsk2 = jj2.pendingResponseQueue.find((p: any) => pendingCtx(p).skillId === 'qinlang_sp_jinjin') as any
    check('矜谨：造成伤害后询问（来源座位=受伤者）',
        !!jjAsk2 && pendingCtx(jjAsk2).qinlang_sp_jinjin_sourceIndex === 0, queue(jj2))
}

console.log('[失去体力与受伤前锚点：矢北 / 诈降]')
{
    // 矢北（沮授）：本回合首次受伤回 1 点体力；非首次失去 1 点体力
    const sb = build(['jushou', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3671)
    const js = sb.generals[3]
    check('矢北：测试武将持有矢北', generalHasSkill(js, 'jushou_shibei'), js.generalId)
    js.maxHp = 4
    js.hp = 3
    dealDamage(sb, sb.generals[0], js, 1)
    check('矢北：本回合首次受伤回复1点（净不变）', js.hp === 3, `hp=${js.hp}`)

    // 界沮授：致命伤害（hp 1 → 0）也必须触发矢北回复，不能因为扣血后 hp 已为 0 被门槛跳过
    const sbj = build(['jushou_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3675)
    const jsj = sbj.generals[3]
    jsj.maxHp = 3
    jsj.hp = 1
    jsj.armorPoints = 0
    jsj.damageTakenThisTurn = 0
    const shibeiPeach = card('shibei-peach', BasicCardName.PEACH, CardSuit.HEART, 9)
    jsj.hand = [shibeiPeach]
    dealDamage(sbj, sbj.generals[0], jsj, 1)
    const jiePeach = sbj.pendingResponseQueue.filter((p: any) => p.type === ResponseType.PEACH_SAVE_ASK).length
    check('矢北（界沮授）：首次受到致命伤害先进入濒死询问救援',
        jiePeach > 0 && jsj.hp <= 0 && jsj.alive,
        `hp=${jsj.hp} alive=${jsj.alive} peach=${jiePeach} ${queue(sbj)}`)
    // 被桃救回 1 点后，伤害尾段的矢北再回复 1 点
    const shibeiAsker = sbj.generals[sbj.pendingResponseQueue[0].targetGeneralIndex]
    handleRespond(sbj, shibeiAsker.playerId, { action: 'peach', cardId: 'shibei-peach' } as any)
    check('矢北（界沮授）：濒死救活后回复1点体力',
        jsj.hp === 2 && jsj.alive,
        `hp=${jsj.hp} alive=${jsj.alive} ${queue(sbj)}`)

    const sb2 = build(['jushou', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3672)
    const js2 = sb2.generals[3]
    js2.maxHp = 4
    js2.hp = 4
    js2.damageTakenThisTurn = 1
    dealDamage(sb2, sb2.generals[0], js2, 1)
    check('矢北：本回合非首次受伤再失去1点（净-2）', js2.hp === 2, `hp=${js2.hp}`)

    // 失血致命时：濒死询问只入队一次（无重复）
    const sb3 = build(['jushou', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3673)
    const js3 = sb3.generals[3]
    js3.maxHp = 4
    js3.hp = 2
    js3.damageTakenThisTurn = 1
    dealDamage(sb3, sb3.generals[0], js3, 1)
    const peachAsks = sb3.pendingResponseQueue.filter((p: any) => p.type === ResponseType.PEACH_SAVE_ASK).length
    check('矢北：失血打进濒死不重复入队', peachAsks === 1, `peachAsks=${peachAsks} ` + queue(sb3))

    // 诈降（标黄盖 ☆诈降）：失去体力后摸三张
    const zx = build(['huanggai', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3674)
    const hg = zx.generals[3]
    hg.acquiredSkills.push('huanggai_jiangji_zhaxiang')
    check('诈降：测试武将持有☆诈降', generalHasSkill(hg, 'huanggai_jiangji_zhaxiang'), hg.generalId)
    zx.deck = Array.from({ length: 6 }, (_, i) => card('zx' + i, BasicCardName.ATTACK, CardSuit.SPADE, 7))
    const handBefore = hg.hand.length
    loseHp(zx, hg, 1)
    check('诈降：失去1点体力后摸三张', hg.hand.length === handBefore + 3, `hand=${hg.hand.length}`)

    // 失去体力把自己打进濒死：先濒死、摸牌排在其后（询问以自动执行的摸牌 pending 表示）
    const zx2 = build(['huanggai', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3675)
    const hg2 = zx2.generals[3]
    hg2.acquiredSkills.push('huanggai_jiangji_zhaxiang')
    hg2.hp = 1
    zx2.deck = Array.from({ length: 6 }, (_, i) => card('zx' + i, BasicCardName.ATTACK, CardSuit.SPADE, 7))
    loseHp(zx2, hg2, 1)
    check('诈降：濒死时摸牌以自动询问排在濒死之后',
        !!findPending(zx2, 'huanggai_zhaxiang_draw') && hg2.hand.length === 0,
        queue(zx2))
}

console.log('[擅专 / 分敌：存活段的中间锚点]')
{
    // 擅专（曹爽）：对他人造成伤害后询问，带目标座位；目标判定区已有牌时不问
    const cz = build(['caoshuang', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3681)
    const cs = cz.generals[3]
    check('擅专：测试武将持有擅专', generalHasSkill(cs, 'caoshuang_shanzhuan'), cs.generalId)
    cz.generals[0].hand = [card('czh1', BasicCardName.ATTACK, CardSuit.HEART, 3)]
    dealDamage(cz, cs, cz.generals[0], 1)
    const czAsk = cz.pendingResponseQueue.find((p: any) => pendingCtx(p).skillId === 'caoshuang_shanzhuan') as any
    check('擅专：造成伤害后询问（目标座位=0）',
        !!czAsk && (pendingCtx(czAsk) as any).caoshuang_shanzhuan_targetIndex === 0, queue(cz))

    const cz2 = build(['caoshuang', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3682)
    cz2.generals[0].hand = [card('czh2', BasicCardName.ATTACK, CardSuit.HEART, 3)]
    cz2.generals[0].judgeZone.push(card('czj', BasicCardName.ATTACK, CardSuit.SPADE, 9))
    dealDamage(cz2, cz2.generals[3], cz2.generals[0], 1)
    check('擅专：目标判定区已有牌时不问', !findPending(cz2, 'caoshuang_shanzhuan'), queue(cz2))

    // 分敌（闪朱儁）：本【杀】造成伤害后收回展示过的牌（手牌 → 弃牌堆两处都认）
    const fd = build(['zhujun_shan', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3683)
    const zj = fd.generals[3]
    check('分敌：测试武将持有分敌', generalHasSkill(zj, 'zhujun_shan_fendi'), zj.generalId)
    const fdHand = card('fdh1', BasicCardName.ATTACK, CardSuit.SPADE, 5)
    const fdDiscard = card('fdd1', BasicCardName.DODGE, CardSuit.DIAMOND, 6)
    fd.generals[0].hand = [fdHand]
    fd.discard = [fdDiscard]
    markCentralCard(fd, fdDiscard)
    zj.fendiSlashId = 'dmg-card-x'
    zj.zhujun_shan_fendi_targetIndex = 0
    zj.fendiCardIds = ['fdh1', 'fdd1']
    const fdHandBefore = zj.hand.length
    dealDamage(fd, zj, fd.generals[0], 1, 'dmg-card-x')
    check('分敌：造成伤害后收回展示过的手牌与弃牌堆牌',
        zj.hand.length === fdHandBefore + 2
        && fd.generals[0].hand.length === 0 && fd.discard.length === 0
        && zj.zhujun_shan_fendi_targetIndex === undefined,
        `hand=${zj.hand.length} targetHand=${fd.generals[0].hand.length} discard=${fd.discard.length}`)

    // 非本次【杀】（伤害牌 id 不匹配）时不结算
    const fd2 = build(['zhujun_shan', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3684)
    const zj2 = fd2.generals[3]
    fd2.generals[0].hand = [card('fdh2', BasicCardName.ATTACK, CardSuit.SPADE, 5)]
    zj2.fendiSlashId = 'other-slash'
    zj2.zhujun_shan_fendi_targetIndex = 0
    zj2.fendiCardIds = ['fdh2']
    const fd2Before = zj2.hand.length
    dealDamage(fd2, zj2, fd2.generals[0], 1, 'dmg-card-y')
    check('分敌：伤害牌 id 不匹配时不结算',
        zj2.hand.length === fd2Before && fd2.generals[0].hand.length === 1, `hand=${zj2.hand.length}`)
}

console.log('[获得牌后钩子与用牌询问：清俭 / 倾袭]')
{
    // 清俭（界夏侯惇）：摸牌阶段外、本人回合、有同伴时，摸到牌后询问交牌
    const qj = build(['xiahoudun_jing', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3691)
    const xh = qj.generals[3]
    check('清俭：测试武将持有清俭', generalHasSkill(xh, 'xiahoudun_qingjian'), xh.generalId)
    qj.activeGeneralIndex = 3
    qj.turnPhase = TurnPhase.ACTION
    xh.hand = [card('qjh1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    qj.deck = Array.from({ length: 6 }, (_, i) => card('qjd' + i, BasicCardName.ATTACK, CardSuit.SPADE, 7))
    drawForGeneral(qj, xh, 1)
    const qjAsk = qj.pendingResponseQueue.find((p: any) => pendingCtx(p).skillId === 'xiahoudun_qingjian') as any
    check('清俭：获得牌后询问交牌（目标为同伴）',
        !!qjAsk && (pendingCtx(qjAsk) as any).xiahoudun_qingjian_targetIndex !== undefined, queue(qj))

    // 摸牌阶段内不问（原内联条件）
    const qj2 = build(['xiahoudun_jing', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3692)
    const xh2 = qj2.generals[3]
    qj2.activeGeneralIndex = 3
    qj2.turnPhase = TurnPhase.DRAW
    xh2.hand = [card('qjh2', BasicCardName.DODGE, CardSuit.HEART, 2)]
    qj2.deck = Array.from({ length: 6 }, (_, i) => card('qjd' + i, BasicCardName.ATTACK, CardSuit.SPADE, 7))
    drawForGeneral(qj2, xh2, 1)
    check('清俭：摸牌阶段内不询问', !findPending(qj2, 'xiahoudun_qingjian'), queue(qj2))

    // 倾袭（界曹休）：使用【杀】时询问发动，带攻击者座位与目标座位
    const qx = build(['caoxiu_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3693)
    const cx = qx.generals[3]
    check('倾袭：测试武将持有倾袭', generalHasSkill(cx, 'caoxiu_jie_qingxi'), cx.generalId)
    const slashCard = card('qx1', BasicCardName.ATTACK, CardSuit.SPADE, 8)
    maybeJieQingxiOnUse(qx, cx, slashCard, [qx.generals[0]])
    const qxAsk = qx.pendingResponseQueue.find((p: any) => pendingCtx(p).skillId === 'caoxiu_jie_qingxi_use') as any
    check('倾袭：使用【杀】时询问（攻击者=3，目标=0）',
        !!qxAsk && (pendingCtx(qxAsk) as any).caoxiu_jie_qingxi_jieAttackerIndex === 3
        && ((pendingCtx(qxAsk) as any).caoxiu_jie_qingxi_targetIndices as number[])[0] === 0, queue(qx))

    // 无存活目标时不询问
    const qx2 = build(['caoxiu_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3694)
    const cx2 = qx2.generals[3]
    qx2.generals[0].alive = false
    maybeJieQingxiOnUse(qx2, cx2, card('qx2', BasicCardName.ATTACK, CardSuit.SPADE, 8), [qx2.generals[0]])
    check('倾袭：目标全部阵亡时不询问', !findPending(qx2, 'caoxiu_jie_qingxi_use'), queue(qx2))
}

console.log('[结算前段防止 / 改判：绝情 / 利熏 / 制蛮 / 倾袭（曹休）]')
{
    // 绝情（界张春华）：伤害照常结算（护甲照扣），结算后询问弃置来源与目标各一张牌
    const jq = build(['zhangchunhua_jie', 'guojia', 'zhenji'], ['sunquan', 'huatuo', 'caocao'], 3701)
    const jqAtk = jq.generals.find((g) => g.generalId === 'zhangchunhua_jie')!
    const jqTgt = jq.generals.find((g) => g.generalId === 'sunquan')!
    check('绝情：测试武将持有绝情', generalHasSkill(jqAtk, 'zhangchunhua_jueqing'), jqAtk.generalId)
    jqTgt.armorPoints = 1
    jqAtk.hand = [card('jq-h1', BasicCardName.DODGE, CardSuit.HEART, 3)]
    jqTgt.hand = [card('jq-h2', BasicCardName.PEACH, CardSuit.HEART, 4)]
    const jqHp = jqTgt.hp
    dealDamage(jq, jqAtk, jqTgt, 2)
    check('绝情：不再是“伤害视为失去体力”（护甲抵扣1点、体力-1）',
        jqTgt.hp === jqHp - 1 && jqTgt.armorPoints === 0,
        `hp=${jqTgt.hp} armor=${jqTgt.armorPoints}`)
    check('绝情：造成伤害后询问弃牌', !!findPending(jq, 'zhangchunhua_jueqing'), queue(jq))
    handleRespond(jq, jqAtk.playerId, { action: 'confirm' } as any)
    const jqPick1 = jq.pendingResponseQueue[0]
    check('绝情：确认后由张春华选择伤害来源的一张牌（不是引擎代弃）',
        jqPick1?.type === 'trick_target_card_pick' && (pendingCtx(jqPick1).label === '绝情'),
        queue(jq))
    handleRespond(jq, jqAtk.playerId, { action: 'hand' } as any)
    const jqPick2 = jq.pendingResponseQueue[0]
    check('绝情：选择完伤害来源后继续选择受伤害角色的一张牌',
        jqPick2?.type === 'trick_target_card_pick' && (pendingCtx(jqPick2).label === '绝情'),
        queue(jq))
    handleRespond(jq, jqAtk.playerId, { action: 'hand' } as any)
    check('绝情：伤害来源与受伤害角色各弃置一张牌',
        jqAtk.hand.length === 0 && jqTgt.hand.length === 0,
        `atkHand=${jqAtk.hand.length} tgtHand=${jqTgt.hand.length}`)

    // 绝情：判定区的牌不属于该角色 → 「各一张牌」只算手牌 / 装备区，不能弃判定区
    const jq2 = build(['zhangchunhua_jie', 'guojia', 'zhenji'], ['sunquan', 'huatuo', 'caocao'], 3711)
    const jq2Atk = jq2.generals.find((g) => g.generalId === 'zhangchunhua_jie')!
    const jq2Tgt = jq2.generals.find((g) => g.generalId === 'sunquan')!
    jq2Atk.hand = []
    jq2Atk.judgeZone = [card('jq2-a-judge', TrickCardName.OVERINDULGENCE, CardSuit.SPADE, 6, CardCategory.TRICK, { trickType: 'delayed' })]
    jq2Tgt.hand = []
    jq2Tgt.judgeZone = [card('jq2-t-judge', TrickCardName.SUPPLY_SHORTAGE, CardSuit.CLUB, 4, CardCategory.TRICK, { trickType: 'delayed' })]
    dealDamage(jq2, jq2Atk, jq2Tgt, 1)
    check('绝情：双方只有判定区有牌时不询问', !findPending(jq2, 'zhangchunhua_jueqing'), queue(jq2))

    const jq3 = build(['zhangchunhua_jie', 'guojia', 'zhenji'], ['sunquan', 'huatuo', 'caocao'], 3712)
    const jq3Atk = jq3.generals.find((g) => g.generalId === 'zhangchunhua_jie')!
    const jq3Tgt = jq3.generals.find((g) => g.generalId === 'sunquan')!
    jq3Atk.hand = [card('jq3-a-hand', BasicCardName.DODGE, CardSuit.HEART, 3)]
    jq3Atk.judgeZone = [card('jq3-a-judge', TrickCardName.OVERINDULGENCE, CardSuit.SPADE, 6, CardCategory.TRICK, { trickType: 'delayed' })]
    jq3Tgt.hand = []
    jq3Tgt.judgeZone = [card('jq3-t-judge', TrickCardName.SUPPLY_SHORTAGE, CardSuit.CLUB, 4, CardCategory.TRICK, { trickType: 'delayed' })]
    dealDamage(jq3, jq3Atk, jq3Tgt, 1)
    check('绝情：仅一方有牌可弃时仍询问', !!findPending(jq3, 'zhangchunhua_jueqing'), queue(jq3))
    handleRespond(jq3, jq3Atk.playerId, { action: 'confirm' } as any)
    const jq3Picks = jq3.pendingResponseQueue
        .filter((p) => p.type === 'trick_target_card_pick' && pendingCtx(p).label === '绝情')
    check('绝情：受伤害角色只有判定区牌时不生成对其的选牌询问（只问伤害来源）',
        jq3Picks.length === 1 && pendingCtx(jq3Picks[0]).targetIndex === jq3.generals.indexOf(jq3Atk),
        JSON.stringify(jq3Picks.map((p) => pendingCtx(p).targetIndex)))
    const jq3Reject = handleRespond(jq3, jq3Atk.playerId, { action: 'judge', cardId: 'jq3-a-judge' } as any)
    check('绝情：指定判定区牌会被拒绝（判定区牌与手牌都不动）',
        !!jq3Reject && 'error' in jq3Reject
        && jq3Atk.judgeZone.length === 1 && jq3Atk.hand.length === 1,
        `${JSON.stringify(jq3Reject)} hand=${jq3Atk.hand.length} judge=${jq3Atk.judgeZone.length}`)
    handleRespond(jq3, jq3Atk.playerId, { action: 'hand' } as any)
    check('绝情：改弃手牌可正常结算，判定区牌不动',
        jq3Atk.judgeZone.length === 1 && jq3Atk.hand.length === 0,
        `atkHand=${jq3Atk.hand.length} judge=${jq3Atk.judgeZone.length}`)

    // 利熏①（李肃）：受到的伤害被防止，换成等量的「珠」
    const lx = build(['lisu', 'guojia', 'zhenji'], ['sunquan', 'huatuo', 'caocao'], 3702)
    const lisu = lx.generals.find((g) => g.generalId === 'lisu')!
    const lxAtk = lx.generals.find((g) => g.generalId === 'sunquan')!
    const lxHp = lisu.hp
    dealDamage(lx, lxAtk, lisu, 2)
    check('利熏：防止伤害并获得 2 个“珠”',
        lisu.hp === lxHp && lisu.pearlMarks === 2, `hp=${lisu.hp} pearls=${lisu.pearlMarks}`)

    // 制蛮（界马谡）：造成伤害时询问「防止并获牌」，伤害先不入账
    const zm = build(['masu_jie', 'guojia', 'zhenji'], ['sunquan', 'huatuo', 'caocao'], 3703)
    const ma = zm.generals.find((g) => g.generalId === 'masu_jie')!
    const zmTgt = zm.generals.find((g) => g.generalId === 'sunquan')!
    check('制蛮：测试武将持有制蛮', generalHasSkill(ma, 'masu_zhiman'), ma.generalId)
    zmTgt.hand = [card('zm-h1', BasicCardName.DODGE, CardSuit.HEART, 3)]
    const zmHp = zmTgt.hp
    dealDamage(zm, ma, zmTgt, 1)
    check('制蛮：造成伤害时询问（伤害尚未入账）',
        !!findPending(zm, 'masu_zhiman') && zmTgt.hp === zmHp, queue(zm))

    // 倾袭（曹休基础版）：技能已无现实武将，用 tempSkills 挂上；询问时弃牌数取攻击范围
    const qx = build(['caoxiu_jie', 'guojia', 'zhenji'], ['sunquan', 'huatuo', 'caocao'], 3704)
    const qxAtk = qx.generals.find((g) => g.generalId === 'caoxiu_jie')!
    const qxTgt = qx.generals.find((g) => g.generalId === 'sunquan')!
    qxAtk.tempSkills = ['caoxiu_qingxi']
    qxAtk.equip.weapon = {
        ...card('qx-wpn', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6, CardCategory.EQUIPMENT),
        attackRange: 2,
        equipSlot: 'weapon',
    } as any
    qxTgt.hand = [
        card('qx-h1', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('qx-h2', BasicCardName.ATTACK, CardSuit.SPADE, 4),
    ]
    const qxHp = qxTgt.hp
    dealDamage(qx, qxAtk, qxTgt, 1, 'qx-dmg', { fromSlash: true })
    const qxAsk = qx.pendingResponseQueue.find((p: any) => pendingCtx(p).skillId === 'caoxiu_qingxi') as any
    check('倾袭（曹休）：使用【杀】造成伤害时询问，弃牌数=攻击范围（2）',
        !!qxAsk && (pendingCtx(qxAsk) as any).caoxiu_jie_qingxi_count === 2 && qxTgt.hp === qxHp, queue(qx))

    // 同一位置在没有武器时不询问（原内联条件）
    const qx2 = build(['caoxiu_jie', 'guojia', 'zhenji'], ['sunquan', 'huatuo', 'caocao'], 3705)
    const qx2Atk = qx2.generals.find((g) => g.generalId === 'caoxiu_jie')!
    const qx2Tgt = qx2.generals.find((g) => g.generalId === 'sunquan')!
    qx2Atk.tempSkills = ['caoxiu_qingxi']
    qx2Tgt.hand = [card('qx2-h1', BasicCardName.DODGE, CardSuit.HEART, 3)]
    dealDamage(qx2, qx2Atk, qx2Tgt, 1, 'qx2-dmg', { fromSlash: true })
    check('倾袭（曹休）：没有武器时不询问', !findPending(qx2, 'caoxiu_qingxi'), queue(qx2))
}

console.log('[伤害值修正：链祸 / 骄恣 / 畜鸣]')
{
    // 链祸（岑昏）：连环状态吃火焰伤害 +1
    const lh = build(['sunquan', 'huatuo', 'caocao'], ['cenhun', 'guojia', 'zhenji'], 3711)
    const ch = lh.generals.find((g) => g.generalId === 'cenhun')!
    const lhAtk = lh.generals.find((g) => g.generalId === 'sunquan')!
    ch.chained = true
    const lhHp = ch.hp
    dealDamage(lh, lhAtk, ch, 1, undefined, { nature: 'fire' })
    check('链祸：连环角色受到的火焰伤害 +1', ch.hp === lhHp - 2, `hp=${ch.hp}`)

    // 骄恣（麹义）：手牌全场唯一最多时，造成的伤害 +1
    const jz = build(['sunquan', 'huatuo', 'caocao'], ['quyi', 'guojia', 'zhenji'], 3712)
    const qu = jz.generals.find((g) => g.generalId === 'quyi')!
    const jzTgt = jz.generals.find((g) => g.generalId === 'sunquan')!
    jz.generals.forEach((g) => { g.hand = g === qu ? [] : [] })
    qu.hand = [
        card('jz1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('jz2', BasicCardName.DODGE, CardSuit.HEART, 8),
        card('jz3', BasicCardName.PEACH, CardSuit.DIAMOND, 9),
    ]
    const jzHp = jzTgt.hp
    dealDamage(jz, qu, jzTgt, 1)
    check('骄恣：手牌唯一最多时此伤害 +1', jzTgt.hp === jzHp - 2, `hp=${jzTgt.hp}`)

    // 畜鸣（成济）：虚拟牌造成的伤害 +1；实体牌则改为在回合结束记“须还一张”
    const cm = build(['sunquan', 'huatuo', 'caocao'], ['chengji', 'guojia', 'zhenji'], 3713)
    const cj = cm.generals.find((g) => g.generalId === 'chengji')!
    const cmTgt = cm.generals.find((g) => g.generalId === 'sunquan')!
    const cmHp1 = cmTgt.hp
    dealDamage(cm, cj, cmTgt, 1)
    check('畜鸣：非实体牌造成的伤害 +1 且不记账',
        cmTgt.hp === cmHp1 - 2 && (cmTgt.chumingDebts?.length ?? 0) === 0,
        `hp=${cmTgt.hp} debts=${cmTgt.chumingDebts?.length ?? 0}`)

    const cmSlash = card('cm-slash', BasicCardName.ATTACK, CardSuit.SPADE, 10)
    cj.hand = [cmSlash]
    const cmHp2 = cmTgt.hp
    dealDamage(cm, cj, cmTgt, 1, 'cm-slash', { fromSlash: true })
    check('畜鸣：实体牌伤害不 +1，改为记下欠债',
        cmTgt.hp === cmHp2 - 1 && (cmTgt.chumingDebts?.length ?? 0) === 1,
        `hp=${cmTgt.hp} debts=${cmTgt.chumingDebts?.length ?? 0}`)
}

console.log('[伤害防止：天香 / 别君 / 帷幕]')
{
    // 天香（界小乔）：手里有♥牌时询问，伤害先不入账
    const tx = build(['sunquan', 'huatuo', 'caocao'], ['xiaoqiao_jie', 'guojia', 'zhenji'], 3721)
    const xq = tx.generals.find((g) => g.generalId === 'xiaoqiao_jie')!
    const txAtk = tx.generals.find((g) => g.generalId === 'sunquan')!
    xq.hand = [card('tx-h1', BasicCardName.DODGE, CardSuit.HEART, 4)]
    const txHp = xq.hp
    dealDamage(tx, txAtk, xq, 1)
    check('天香：有♥牌时询问（伤害尚未入账）',
        !!findPending(tx, 'xiaoqiao_jie_tianxiang') && xq.hp === txHp, queue(tx))

    // 没有♥牌（♣不是红颜的♥）时不询问
    const tx2 = build(['sunquan', 'huatuo', 'caocao'], ['xiaoqiao', 'guojia', 'zhenji'], 3722)
    const xq2 = tx2.generals.find((g) => g.generalId === 'xiaoqiao')!
    const tx2Atk = tx2.generals.find((g) => g.generalId === 'sunquan')!
    xq2.hand = [card('tx2-h1', BasicCardName.DODGE, CardSuit.CLUB, 6)]
    const tx2Hp = xq2.hp
    dealDamage(tx2, tx2Atk, xq2, 1)
    check('天香：普通小乔手里没有♥牌时不询问（♣不算）',
        !findPending(tx2, 'xiaoqiao_tianxiang') && xq2.hp === tx2Hp - 1, queue(tx2))

    // 别君②（李婉）：本回合没收到过牌时，可翻面防止
    const bj = build(['sunquan', 'huatuo', 'caocao'], ['liwan', 'guojia', 'zhenji'], 3723)
    const lw = bj.generals.find((g) => g.generalId === 'liwan')!
    const bjAtk = bj.generals.find((g) => g.generalId === 'sunquan')!
    bj.turnSerial = 1
    const bjHp = lw.hp
    dealDamage(bj, bjAtk, lw, 1)
    check('别君②：可翻面防止（伤害尚未入账）',
        !!findPending(bj, 'liwan_biejun') && lw.hp === bjHp, queue(bj))

    // 帷幕②（界贾诩）：自己的回合内受到伤害 → 防止并摸伤害值两倍的牌
    const wm = build(['sunquan', 'huatuo', 'caocao'], ['jiaxu_jie', 'guojia', 'zhenji'], 3724)
    const jx = wm.generals.find((g) => g.generalId === 'jiaxu_jie')!
    const wmAtk = wm.generals.find((g) => g.generalId === 'sunquan')!
    wm.activeGeneralIndex = wm.generals.indexOf(jx)
    wm.deck = [
        card('wm-d1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('wm-d2', BasicCardName.DODGE, CardSuit.HEART, 8),
        card('wm-d3', BasicCardName.PEACH, CardSuit.DIAMOND, 9),
    ]
    const wmHp = jx.hp
    const wmHand = jx.hand.length
    dealDamage(wm, wmAtk, jx, 1)
    check('帷幕②：自己的回合内防止伤害并摸 2 张',
        jx.hp === wmHp && jx.hand.length === wmHand + 2,
        `hp=${jx.hp} hand=${jx.hand.length}`)

    // 非自己的回合不触发
    const wm2 = build(['sunquan', 'huatuo', 'caocao'], ['jiaxu_jie', 'guojia', 'zhenji'], 3725)
    const jx2 = wm2.generals.find((g) => g.generalId === 'jiaxu_jie')!
    const wm2Atk = wm2.generals.find((g) => g.generalId === 'sunquan')!
    wm2.activeGeneralIndex = wm2.generals.indexOf(wm2Atk)
    const wm2Hp = jx2.hp
    dealDamage(wm2, wm2Atk, jx2, 1)
    check('帷幕②：不是自己的回合不防止', jx2.hp === wm2Hp - 1, `hp=${jx2.hp}`)
}

console.log('[最前段：刚直 / 异合 / 进谏]')
{
    // 刚直（审配）：伤害视为失去体力——不吃护甲
    const gz = build(['sunquan', 'huatuo', 'caocao'], ['shenpei', 'guojia', 'zhenji'], 3731)
    const sp = gz.generals.find((g) => g.generalId === 'shenpei')!
    const gzTgt = gz.generals.find((g) => g.generalId === 'sunquan')!
    gzTgt.armorPoints = 1
    const gzHp = gzTgt.hp
    dealDamage(gz, sp, gzTgt, 2)
    check('刚直：视为失去体力（护甲不抵扣）',
        gzTgt.hp === gzHp - 2 && gzTgt.armorPoints === 1,
        `hp=${gzTgt.hp} armor=${gzTgt.armorPoints}`)

    // 异合（SP荀彧）：体力与手牌大小关系不同 → 此伤害 +1
    const yh = build(['sunquan', 'huatuo', 'caocao'], ['xunyu_sp', 'guojia', 'zhenji'], 3732)
    const yhAtk = yh.generals.find((g) => g.generalId === 'sunquan')!
    const yhTgt = yh.generals.find((g) => g.generalId === 'caocao')!
    yh.generals.forEach((g) => { g.hand = [] })
    yhTgt.hand = [
        card('yh-h1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('yh-h2', BasicCardName.DODGE, CardSuit.HEART, 8),
    ]
    const yhHp = yhTgt.hp
    dealDamage(yh, yhAtk, yhTgt, 1)
    check('异合：体力与手牌关系不同时此伤害 +1', yhTgt.hp === yhHp - 2, `hp=${yhTgt.hp}`)

    // 关系相同（都是满血、都是 0 张手牌）→ 双方各摸两张
    const yh2 = build(['sunquan', 'huatuo', 'caocao'], ['xunyu_sp', 'guojia', 'zhenji'], 3733)
    const yh2Atk = yh2.generals.find((g) => g.generalId === 'sunquan')!
    const yh2Tgt = yh2.generals.find((g) => g.generalId === 'caocao')!
    yh2.generals.forEach((g) => { g.hand = [] })
    yh2.deck = Array.from({ length: 8 }, (_, i) => card('yh2-d' + i, BasicCardName.ATTACK, CardSuit.SPADE, 5))
    dealDamage(yh2, yh2Atk, yh2Tgt, 1)
    check('异合：关系相同时双方各摸两张（伤害不变）',
        yh2Atk.hand.length === 2 && yh2Tgt.hand.length === 2,
        `atk=${yh2Atk.hand.length} tgt=${yh2Tgt.hand.length}`)

    // 进谏（骆统）：造成伤害时先询问，伤害尚未入账
    const jj = build(['sunquan', 'huatuo', 'caocao'], ['luotong', 'guojia', 'zhenji'], 3734)
    const lt = jj.generals.find((g) => g.generalId === 'luotong')!
    const jjTgt = jj.generals.find((g) => g.generalId === 'sunquan')!
    jj.turnSerial = 1
    const jjHp = jjTgt.hp
    dealDamage(jj, lt, jjTgt, 1)
    check('进谏：造成伤害时询问，伤害尚未入账',
        !!findPending(jj, 'luotong_jinjian_atk') && jjTgt.hp === jjHp, queue(jj))
}

console.log('[存活段早段：亢锐 / 失路 / 勤励 / 放逐]')
{
    // 亢锐（SP张翼）：其回合内首次受伤 → 询问张翼，target 记下本回合已触发
    const kr = build(['zhangyi_sp', 'huatuo', 'caocao'], ['guojia', 'zhenji', 'sunquan'], 3735)
    const krTgt = kr.generals.find((g) => g.generalId === 'zhangyi_sp')!
    const krAtk = kr.generals.find((g) => g.generalId === 'guojia')!
    kr.activeGeneralIndex = kr.generals.indexOf(krTgt)
    kr.turnSerial = 1
    dealDamage(kr, krAtk, krTgt, 1)
    check('亢锐：本回合首次受伤时询问（并记下已触发）',
        !!findPending(kr, 'zhangyi_sp_kangrui') && krTgt.kangruiTurn === 1, queue(kr))

    // 失路（王瓘）：受到伤害后摸体力值数张牌
    const sl = build(['sunquan', 'huatuo', 'caocao'], ['wangguan', 'guojia', 'zhenji'], 3736)
    const slTgt = sl.generals.find((g) => g.generalId === 'wangguan')!
    const slAtk = sl.generals.find((g) => g.generalId === 'sunquan')!
    slTgt.hand = []
    sl.deck = Array.from({ length: 10 }, (_, i) => card('sl-d' + i, BasicCardName.ATTACK, CardSuit.SPADE, 3))
    dealDamage(sl, slAtk, slTgt, 1)
    const slHp = slTgt.hp
    check('失路：受伤后摸体力值数张牌', slTgt.hand.length === slHp, `hand=${slTgt.hand.length} hp=${slHp}`)

    // 勤励（王皑）：受到 2 点伤害 → 摸 2 张并全部标记为“勤励”牌
    const ql = build(['sunquan', 'huatuo', 'caocao'], ['wangai', 'guojia', 'zhenji'], 3737)
    const qlTgt = ql.generals.find((g) => g.generalId === 'wangai')!
    const qlAtk = ql.generals.find((g) => g.generalId === 'sunquan')!
    qlTgt.hand = []
    ql.deck = Array.from({ length: 10 }, (_, i) => card('ql-d' + i, BasicCardName.DODGE, CardSuit.HEART, 4))
    dealDamage(ql, qlAtk, qlTgt, 2)
    check('勤励：受到 2 点伤害摸 2 张并全部记为“勤励”牌',
        qlTgt.hand.length === 2 && (qlTgt.qinliCardIds ?? []).length === 2,
        `hand=${qlTgt.hand.length} marks=${(qlTgt.qinliCardIds ?? []).length}`)

    // 放逐（神司马懿）：受到伤害后有“忍”则询问选目标
    // 放逐是【极略】授予的技能，不在武将原生技能表里，夹具要按 acquiredSkills 给
    const fz = build(['sunquan', 'huatuo', 'caocao'], ['simayi_shen', 'guojia', 'zhenji'], 3738)
    const fzTgt = fz.generals.find((g) => g.generalId === 'simayi_shen')!
    const fzAtk = fz.generals.find((g) => g.generalId === 'sunquan')!
    fzTgt.acquiredSkills = ['simayi_shen_fangzhu']
    fzTgt.renjieMarks = 1
    fzTgt.maxHp = 4
    fzTgt.hp = 3
    dealDamage(fz, fzAtk, fzTgt, 1)
    check('放逐：受到伤害后有“忍”时询问选目标',
        !!findPending(fz, 'simayi_shen_fangzhu'), queue(fz))
}

console.log('[扣血前中段：修好 / 公清 / 无双②]')
{
    // 修好（邓芝）：造成其他角色的伤害时可防止，询问挂在队列里、伤害尚未入账
    const xh = build(['dengzhi', 'huatuo', 'caocao'], ['sunquan', 'guojia', 'zhenji'], 3739)
    const xhAtk = xh.generals.find((g) => g.generalId === 'dengzhi')!
    const xhTgt = xh.generals.find((g) => g.generalId === 'sunquan')!
    xh.turnSerial = 1
    const xhHp = xhTgt.hp
    dealDamage(xh, xhAtk, xhTgt, 1)
    check('修好：造成其他角色伤害时询问，伤害尚未入账',
        !!findPending(xh, 'dengzhi_xiuhao') && xhTgt.hp === xhHp, queue(xh))

    // 公清（潘濬）：伤害来源攻击范围 < 3 → 伤害调整为 1
    const gq = build(['sunquan', 'huatuo', 'caocao'], ['panjun', 'guojia', 'zhenji'], 3740)
    const gqAtk = gq.generals.find((g) => g.generalId === 'sunquan')!
    const gqTgt = gq.generals.find((g) => g.generalId === 'panjun')!
    gqAtk.equip = {}
    const gqHp = gqTgt.hp
    dealDamage(gq, gqAtk, gqTgt, 2)
    check('公清：来源攻击范围 <3 时伤害调整为 1', gqTgt.hp === gqHp - 1, `hp=${gqTgt.hp}`)

    // 公清：来源攻击范围 = 3 → 不修正
    gqTgt.hp = gqHp
    gqAtk.equip.weapon = card('gq-w3', EquipmentCardName.KYLIN_BOW, CardSuit.HEART, 5,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 3 })
    dealDamage(gq, gqAtk, gqTgt, 2)
    check('公清：来源攻击范围 =3 时不修正', gqTgt.hp === gqHp - 2, `hp=${gqTgt.hp}`)

    // 公清：来源攻击范围 > 3 → 防止此伤害
    gqTgt.hp = gqHp
    gqAtk.equip.weapon = card('gq-w4', EquipmentCardName.KYLIN_BOW, CardSuit.HEART, 5,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 4 })
    const gqLogBefore = gq.log.length
    dealDamage(gq, gqAtk, gqTgt, 2)
    check('公清：来源攻击范围 >3 时防止此伤害',
        gqTgt.hp === gqHp && gq.log.slice(gqLogBefore).some((l) => l.text.includes('【公清】') && l.text.includes('防止此伤害')),
        `hp=${gqTgt.hp} log=${gq.log.slice(gqLogBefore).map((l) => l.text)}`)

    // 无双②（谋吕布）：使用【杀】造成伤害，本回合第一次 +1
    const ws = build(['lvbu_mou', 'huatuo', 'caocao'], ['sunquan', 'guojia', 'zhenji'], 3741)
    const wsAtk = ws.generals.find((g) => g.generalId === 'lvbu_mou')!
    const wsTgt = ws.generals.find((g) => g.generalId === 'sunquan')!
    ws.turnSerial = 1
    const wsHp = wsTgt.hp
    dealDamage(ws, wsAtk, wsTgt, 1, 'ws-slash', { fromSlash: true })
    check('无双②：使用【杀】的伤害 +1', wsTgt.hp === wsHp - 2, `hp=${wsTgt.hp}`)
}

console.log('[扣血中段询问型：恪守 / 竭缘]')
{
    // 恪守（陆抗）：手牌有两张同色牌 → 询问，伤害尚未入账
    const ks = build(['lukang', 'huatuo', 'caocao'], ['sunquan', 'guojia', 'zhenji'], 3742)
    const ksAtk = ks.generals.find((g) => g.generalId === 'lukang')!
    const ksTgt = ks.generals.find((g) => g.generalId === 'sunquan')!
    ksAtk.hand = [
        card('ks-h1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('ks-h2', BasicCardName.DODGE, CardSuit.CLUB, 8),
    ]
    const ksHp = ksTgt.hp
    dealDamage(ks, ksAtk, ksTgt, 1)
    check('恪守：有两张同色手牌时询问，伤害尚未入账',
        !!findPending(ks, 'lukang_keshou') && ksTgt.hp === ksHp, queue(ks))

    // 同色牌不足时不询问
    const ks2 = build(['lukang', 'huatuo', 'caocao'], ['sunquan', 'guojia', 'zhenji'], 3743)
    const ks2Atk = ks2.generals.find((g) => g.generalId === 'lukang')!
    ks2Atk.hand = [
        card('ks2-h1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('ks2-h2', BasicCardName.DODGE, CardSuit.HEART, 8),
    ]
    dealDamage(ks2, ks2Atk, ks2.generals.find((g) => g.generalId === 'sunquan')!, 1)
    check('恪守：同色牌不足时不询问', !findPending(ks2, 'lukang_keshou'), queue(ks2))

    // 竭缘（灵雎）：造成伤害时询问，选项里带「不发动」
    const jy = build(['lingju', 'huatuo', 'caocao'], ['sunquan', 'guojia', 'zhenji'], 3744)
    const jyAtk = jy.generals.find((g) => g.generalId === 'lingju')!
    const jyTgt = jy.generals.find((g) => g.generalId === 'sunquan')!
    jy.deck = [card('jy-d1', BasicCardName.ATTACK, CardSuit.SPADE, 9)]
    jyAtk.hand = [card('jy-h1', BasicCardName.ATTACK, CardSuit.CLUB, 4)]
    const jyHp = jyTgt.hp
    dealDamage(jy, jyAtk, jyTgt, 1)
    const jyAsk = findPending(jy, 'lingju_jieyuan_atk') as any
    check('竭缘：造成伤害时询问（带「不发动」），伤害尚未入账',
        !!jyAsk && jyTgt.hp === jyHp
        && (pendingCtx(jyAsk).options as any[]).some(o => o.action === 'decline'), queue(jy))
}

console.log('[扣血尾部记账：狞恶 / 覆斗]')
{
    // 狞恶（界典韦）：本回合第二次受伤后，典韦摸一张并弃受伤者的装备
    const ne = build(['dianwei_jie', 'huatuo', 'caocao'], ['sunquan', 'guojia', 'zhenji'], 3745)
    const neOwner = ne.generals.find((g) => g.generalId === 'dianwei_jie')!
    const neTgt = ne.generals.find((g) => g.generalId === 'sunquan')!
    neTgt.damageTimesThisTurn = 1
    neTgt.equip = { weapon: card('ne-w', BasicCardName.ATTACK, CardSuit.SPADE, 6) }
    ne.deck = [card('ne-d', BasicCardName.DODGE, CardSuit.HEART, 3)]
    const neHand = neOwner.hand.length
    dealDamage(ne, neOwner, neTgt, 1)
    // 「弃置其场上一张牌」由界典韦本人选：先挂在队列里，再按其选择弃置
    const nePick = findPending(ne, 'dianwei_jie_ninge_pick')
    check('狞恶：第二次受伤后典韦摸一张并进入选牌',
        neOwner.hand.length === neHand + 1 && !!nePick && !!neTgt.equip.weapon && neTgt.damageTimesThisTurn === 2,
        `hand=${neOwner.hand.length} equip=${!!neTgt.equip.weapon} pick=${!!nePick}`)
    if (nePick) {
        ne.pendingResponseQueue = [nePick]
        handleRespond(ne, HUMAN_PLAYER_ID, { cardIds: ['ne-w'] } as any)
    }
    check('狞恶：确认后弃置其选中的场上牌',
        !neTgt.equip.weapon, `equip=${!!neTgt.equip.weapon}`)

    // 覆斗（谋曹爽）：受到其他角色伤害后记录来源（覆斗由【返势】授予，夹具按 acquiredSkills 给）
    const fd = build(['sunquan', 'huatuo', 'caocao'], ['caoshuang_mou', 'guojia', 'zhenji'], 3746)
    const fdTgt = fd.generals.find((g) => g.generalId === 'caoshuang_mou')!
    const fdAtk = fd.generals.find((g) => g.generalId === 'sunquan')!
    fdTgt.acquiredSkills = ['caoshuang_mou_fudou']
    dealDamage(fd, fdAtk, fdTgt, 1)
    dealDamage(fd, fdAtk, fdTgt, 1)
    const atkIdx = fd.generals.indexOf(fdAtk)
    check('覆斗：受到伤害后记录来源（同名来源去重）',
        (fdTgt.fudouDamagedBy ?? []).filter(i => i === atkIdx).length === 1,
        `fudou=${JSON.stringify(fdTgt.fudouDamagedBy)}`)
}

console.log('[整函数下沉：明哲 / 泥首 / 评荐]')
{
    // 明哲（界诸葛瑾，锁定技）：出牌阶段外失去红牌，展示该牌并摸一张，不入队
    const mz = build(['sunquan', 'huatuo', 'caocao'], ['zhugejin_jie', 'guojia', 'zhenji'], 3747)
    const mzG = mz.generals.find((g) => g.generalId === 'zhugejin_jie')!
    const mzRed = card('mz-r', BasicCardName.DODGE, CardSuit.HEART, 4)
    mz.deck = [card('mz-d', BasicCardName.DODGE, CardSuit.HEART, 5)]
    const mzHand = mzG.hand.length
    checkMingzhe(mz, mzG, mzRed)
    check('明哲（界）：出牌阶段外失去红牌，直接摸一张',
        mzG.hand.length === mzHand + 1 && !findPending(mz, 'zhugejin_jie_mingzhe'),
        `hand=${mzG.hand.length} queue=${queue(mz)}`)

    // 明哲（诸葛瑾，可发动）：同一时机改为弹出询问
    const mq = build(['sunquan', 'huatuo', 'caocao'], ['zhugejin', 'guojia', 'zhenji'], 3748)
    const mqG = mq.generals.find((g) => g.generalId === 'zhugejin')!
    const mqHand = mqG.hand.length
    checkMingzhe(mq, mqG, card('mq-r', BasicCardName.DODGE, CardSuit.DIAMOND, 6))
    check('明哲（诸葛瑾）：可发动形态弹出询问，未直接摸牌',
        !!findPending(mq, 'zhugejin_mingzhe') && mqG.hand.length === mqHand,
        `queue=${queue(mq)} hand=${mqG.hand.length}`)

    // 泥首（屈晃）：装备区的牌进弃牌堆后，弹出「当闪电」/「交换手牌」二选一
    const ns = build(['quhuang', 'huatuo', 'caocao'], ['sunquan', 'guojia', 'zhenji'], 3749)
    const nsG = ns.generals.find((g) => g.generalId === 'quhuang')!
    const nsEquip = card('ns-e', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2, CardCategory.EQUIPMENT)
    ns.discard.push(nsEquip)
    nsG.equip.armor = nsEquip
    triggerNishou(ns, nsG, nsEquip)
    const nsAsk = findPending(ns, 'quhuang_nishou')
    check('泥首：装备牌进弃牌堆后弹出二选一询问',
        !!nsAsk && (pendingCtx(nsAsk).options as any[]).length === 2
        && (pendingCtx(nsAsk).options as any[]).some(o => o.action === 'lightning'),
        `queue=${queue(ns)}`)

    // 评荐（许劭）：行动阶段从将池抽三张入队；界许劭的同名【评鉴】不得混入
    const pj = build(['xushao', 'huatuo', 'caocao'], ['sunquan', 'guojia', 'zhenji'], 3750)
    const pjG = pj.generals.find((g) => g.generalId === 'xushao')!
    maybePingjian(pj, pjG, 'action')
    const pjAsk = findPending(pj, 'xushao_pingjian')
    const pjPicks = pjAsk
        ? (pendingCtx(pjAsk).options as any[]).filter(o => o.action !== 'decline').length : 0
    const jPj = build(['xushao_jie', 'huatuo', 'caocao'], ['sunquan', 'guojia', 'zhenji'], 3751)
    const jPjG = jPj.generals.find((g) => g.generalId === 'xushao_jie')!
    maybePingjian(jPj, jPjG, 'action')
    check('评荐：行动阶段抽三张入队，【评鉴】形态不触发',
        !!pjAsk && pjPicks === 3 && !findPending(jPj, 'xushao_pingjian'),
        `picks=${pjPicks} queue=${queue(pj)} / ${queue(jPj)}`)
}

console.log('[减伤记账与受伤后询问：仁政 / 死志]')
{
    // 仁政（骆统）：护甲吸收伤害后，骆统摸一张（靠 staticDone 的 `renzheng` 键去重）
    const rz = build(['sunquan', 'huatuo', 'caocao'], ['luotong', 'guojia', 'zhenji'], 3752)
    const rzOwner = rz.generals.find((g) => g.generalId === 'luotong')!
    const rzTgt = rz.generals.find((g) => g.generalId === 'sunquan')!
    const rzAtk = rz.generals.find((g) => g.generalId === 'caocao')!
    rzTgt.armorPoints = 2
    rz.deck = [card('rz-1', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('rz-2', BasicCardName.DODGE, CardSuit.DIAMOND, 4)]
    const rzHand = rzOwner.hand.length
    dealDamage(rz, rzAtk, rzTgt, 1)
    check('仁政：护甲吸收伤害后骆统摸一张，护甲归零',
        rzOwner.hand.length === rzHand + 1 && rzTgt.armorPoints === 1,
        `hand=${rzOwner.hand.length} armor=${rzTgt.armorPoints}`)

    // 死志（SP貂蝉）：受伤后的技能判在实现内，核心不再前置判断
    const sz = build(['sunquan', 'huatuo', 'caocao'], ['diaochan_sp', 'guojia', 'zhenji'], 3753)
    const szTgt = sz.generals.find((g) => g.generalId === 'diaochan_sp')!
    const szAtk = sz.generals.find((g) => g.generalId === 'caocao')!
    szTgt.hand = [card('sz-h', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    sz.generals.find((g) => g.generalId === 'sunquan')!.hand.push(
        card('sz-f', BasicCardName.DODGE, CardSuit.CLUB, 8))
    sz.deck = [card('sz-d', BasicCardName.DODGE, CardSuit.HEART, 5)]
    const szQueueBefore = sz.pendingResponseQueue.length
    dealDamage(sz, szAtk, szTgt, 1)
    check('死志：受伤后由实现内部判定并弹出询问',
        sz.pendingResponseQueue.length > szQueueBefore && !!findPending(sz, 'diaochan_sp_sizhi'),
        `queue=${queue(sz)}`)

    // 非持有者受伤时死志不询问（验证去掉前置判断后不会误触发）
    const szNo = build(['sunquan', 'huatuo', 'caocao'], ['guojia', 'zhenji', 'sunce'], 3754)
    const szNoTgt = szNo.generals.find((g) => g.generalId === 'guojia')!
    dealDamage(szNo, szNo.generals.find((g) => g.generalId === 'caocao')!, szNoTgt, 1)
    check('死志：非持有者受伤不询问', !findPending(szNo, 'diaochan_sp_sizhi'), `queue=${queue(szNo)}`)
}

console.log('[共用 helper：奇才② / 寸目 / 展骥]')
{
    // 奇才②（界黄月英）：其他角色弃置其防具时取消（active 是暖方，界黄月英在冷方）
    const qc = build(['sunquan', 'huatuo', 'caocao'], ['huangyueying_jie', 'guojia', 'zhenji'], 3755)
    const qcG = qc.generals.find((g) => g.generalId === 'huangyueying_jie')!
    const qcArmor = card('qc-a', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.CLUB, 2, CardCategory.EQUIPMENT)
    qcG.equip.armor = qcArmor
    const qcRes = removeCardFromHandOrEquip(qc, qcG, 'qc-a')
    check('奇才②：他人弃置其防具时被否决，防具仍在装备区',
        !!(qcRes as any).error && qcG.equip.armor?.id === 'qc-a',
        `res=${JSON.stringify((qcRes as any).error)} armor=${qcG.equip.armor?.id}`)

    // 自己回合内不否决：同一角色坐在 active 位时防具可正常被弃置
    const qc2 = build(['huangyueying_jie', 'huatuo', 'caocao'], ['sunquan', 'guojia', 'zhenji'], 3756)
    const qc2G = qc2.generals.find((g) => g.generalId === 'huangyueying_jie')!
    qc2G.equip.armor = card('qc2-a', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.CLUB, 2, CardCategory.EQUIPMENT)
    const qc2Res = removeCardFromHandOrEquip(qc2, qc2G, 'qc2-a')
    check('奇才②：自己回合内不否决', !(qc2Res as any).error && !qc2G.equip.armor,
        `res=${JSON.stringify((qc2Res as any).error)}`)

    // 寸目（许攸）：从牌堆底摸（drawCards 从 state.deck[0] 取，底是数组末尾）
    const cm = build(['sunquan', 'huatuo', 'caocao'], ['xuyou', 'guojia', 'zhenji'], 3757)
    const cmG = cm.generals.find((g) => g.generalId === 'xuyou')!
    cm.deck = [card('cm-top', BasicCardName.DODGE, CardSuit.HEART, 1),
        card('cm-bot', BasicCardName.DODGE, CardSuit.HEART, 2)]
    const cmDrawn = drawForGeneral(cm, cmG, 1)
    check('寸目：摸牌取自牌堆底',
        cmDrawn.length === 1 && cmDrawn[0].id === 'cm-bot' && cm.deck.length === 1
        && cm.deck[0].id === 'cm-top',
        `drawn=${cmDrawn.map(c => c.id).join(',')} deck=${cm.deck.map(c => c.id).join(',')}`)

    // 展骥（SP庞统）：出牌阶段内经 drawForGeneral 摸牌后追加一张（展骥由【送丧】授予）
    const zj = build(['sunquan', 'huatuo', 'caocao'], ['pangtong_sp', 'guojia', 'zhenji'], 3758)
    const zjG = zj.generals.find((g) => g.generalId === 'pangtong_sp')!
    zjG.acquiredSkills = ['pangtong_sp_zhanji']
    zjG.hand = []
    zj.deck = [card('zj-1', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('zj-2', BasicCardName.DODGE, CardSuit.DIAMOND, 4),
        card('zj-3', BasicCardName.DODGE, CardSuit.SPADE, 5)]
    const zjDrawn = drawForGeneral(zj, zjG, 1)
    check('展骥：出牌阶段内摸一张后追加一张',
        zjDrawn.length === 1 && zjDrawn[0].id === 'zj-1'
        && zjG.hand.length === 1 && zjG.hand[0].id === 'zj-2' && zj.deck.length === 1,
        `drawn=${zjDrawn.map(c => c.id).join(',')} hand=${zjG.hand.map(c => c.id).join(',')} deck=${zj.deck.length}`)
}

console.log('[合法目标守卫：空城 / 流转 / 奇才①]')
{
    // 空城（诸葛亮）：无手牌时不能成为【杀】的目标
    const kc = build(['sunquan', 'huatuo', 'caocao'], ['zhugeliang', 'guojia', 'zhenji'], 3759)
    const kcTgt = kc.generals.find((g) => g.generalId === 'zhugeliang')!
    const kcActive = kc.generals.find((g) => g.generalId === 'sunquan')!
    const kcSlash = card('kc-s', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    kcTgt.hand = []
    const kcIdx = kc.generals.indexOf(kcTgt)
    const kcBlocked = trickTargetAllowed(kc, kcActive, kcSlash, kcIdx)
    kcTgt.hand = [card('kc-h', BasicCardName.DODGE, CardSuit.HEART, 3)]
    const kcAllowed = trickTargetAllowed(kc, kcActive, kcSlash, kcIdx)
    check('空城：无手牌时不能被【杀】指定，有手牌后可以',
        !kcBlocked && kcAllowed, `empty=${kcBlocked} withHand=${kcAllowed}`)

    // 空城只挡【杀】/【决斗】：无手牌仍可被【顺手牵羊】指定
    kcTgt.hand = [card('kc-h2', BasicCardName.DODGE, CardSuit.HEART, 4)]
    const kcStealOk = trickTargetAllowed(kc, kcActive,
        card('kc-st', TrickCardName.STEAL, CardSuit.SPADE, 9, CardCategory.TRICK, { trickType: TrickType.INSTANT }),
        kcIdx)
    check('空城：不对【顺手牵羊】设限', kcStealOk, `steal=${kcStealOk}`)

    // 流转（刘巴）：本回合获得的牌不能对刘巴使用；未标记则放行
    const lb = build(['sunquan', 'huatuo', 'caocao'], ['liuba', 'guojia', 'zhenji'], 3760)
    const lbTgt = lb.generals.find((g) => g.generalId === 'liuba')!
    const lbActive = lb.generals.find((g) => g.generalId === 'sunquan')!
    const lbIdx = lb.generals.indexOf(lbTgt)
    const lbActiveIdx = lb.generals.indexOf(lbActive)
    const lbCard = card('lb-c', TrickCardName.DUEL, CardSuit.SPADE, 1, CardCategory.TRICK,
        { trickType: TrickType.INSTANT, liubaBlockTurn: lb.turnSerial }) as any
    const lbBlocked = trickTargetAllowed(lb, lbActive, lbCard, lbIdx)
    lbCard.liubaBlockTurn = (lb.turnSerial ?? 0) - 1
    const lbAllowed = trickTargetAllowed(lb, lbActive, lbCard, lbIdx)
    // 谓词同时给出「谁能用」与「谁不能被指定」，与候选层、结算层共用同一判据
    lbCard.liubaBlockTurn = lb.turnSerial
    const lbOwner = liubaOwnerIndex(lb)
    const lbThird = lb.generals.findIndex((g) => g.generalId === 'guojia')
    check('流转：本回合获得的牌不能指定刘巴，过回合后放行',
        !lbBlocked && lbAllowed, `blocked=${lbBlocked} later=${lbAllowed}`)
    check('流转：谓词与标记一致（他人目标放行、刘巴本人目标拦截）',
        lbOwner === lbIdx
        && liuzhuanAllowsTarget(lb, lbActiveIdx, lbCard, lbThird)
        && !liuzhuanAllowsTarget(lb, lbActiveIdx, lbCard, lbIdx),
        `owner=${lbOwner} idx=${lbIdx}`)

    // 奇才①（黄月英）：方程内启用 distance 豁免（顺手/兵粮距离检查走 `rangeFree` 表）
    const qcR = build(['huangyueying', 'huatuo', 'caocao'], ['sunquan', 'guojia', 'zhenji'], 3761)
    const qcRActive = qcR.generals.find((g) => g.generalId === 'huangyueying')!
    const qcROther = qcR.generals.find((g) => g.generalId === 'sunquan')!
    const noQc = build(['sunquan', 'huatuo', 'caocao'], ['huangyueying', 'guojia', 'zhenji'], 3762)
    check('奇才①：持有者获得距离豁免，未持有者没有',
        runRangeFreeHooks(qcR, qcRActive, qcR.generals.indexOf(qcROther))
        && !runRangeFreeHooks(noQc, noQc.generals.find((g) => g.generalId === 'sunquan')!, 1),
        'hook 未按持有者判定')
    // 旧版无谋（燔心授予）：非延时锦囊须弃 1 枚“暴怒”，没有则无效
    const wm = build(['sunquan', 'huatuo', 'caocao'], ['lvbu_shen', 'guojia', 'zhenji'], 3763)
    const wmG = wm.generals.find((g) => g.generalId === 'lvbu_shen')!
    wmG.acquiredSkills = ['shenlvbu_wumou']
    const wmTrick = card('wm-t', TrickCardName.DUEL, CardSuit.SPADE, 1, CardCategory.TRICK,
        { trickType: TrickType.INSTANT })
    const wmBasic = card('wm-b', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    wmG.fanxinBaoNu = 0
    const blockedAtZero = wumouBlocked(wmG, wmTrick)
    const basicUnaffected = wumouBlocked(wmG, wmBasic)
    const payNoMarks = wumouPay(wm, wmG, wmTrick)
    wmG.fanxinBaoNu = 1
    const payOk = wumouPay(wm, wmG, wmTrick)
    check('旧版无谋：无“暴怒”时非延时锦囊被拦，基本牌不受影响',
        blockedAtZero && !basicUnaffected && payNoMarks !== null,
        `blocked=${blockedAtZero} basic=${basicUnaffected} pay=${String(payNoMarks)}`)
    check('旧版无谋：有“暴怒”时支付 1 枚并放行',
        payOk === null && (wmG.fanxinBaoNu ?? 0) === 0,
        `pay=${String(payOk)} marks=${wmG.fanxinBaoNu}`)

    // 劝封①（羊徽瑜）：获得阵亡者的全部原生技能，但「自己已有的技能」不重复获得
    // —— 这里的拥有性判断是「按动态 id 查」，用 generalHasSkill 表达，核心不再出现 hasSkill 字面量
    const qf = build(['yanghuiyu', 'huatuo', 'caocao'], ['guanyu', 'guojia', 'zhenji'], 3764)
    const qfYh = qf.generals.find((g) => g.generalId === 'yanghuiyu')!
    const qfGy = qf.generals.find((g) => g.generalId === 'guanyu')!
    qfYh.acquiredSkills = ['guanyu_wusheng']
    qfYh.maxHp = 3
    qfYh.hp = 2
    resolveYanghuiyuQuanfengDeath(qf, qfYh, qfGy)
    const qfOwned = (qfYh.acquiredSkills ?? []).filter((id) => id === 'guanyu_wusheng').length
    const qfGainedZhongyi = (qfYh.acquiredSkills ?? []).includes('guanyu_zhongyi')
    check('劝封①：获得阵亡者技能、跳过自己已有的，体力上限+1 并回复',
        qfOwned === 1 && qfGainedZhongyi && qfYh.maxHp === 4 && qfYh.hp === 3,
        `owned=${qfOwned} zhongyi=${qfGainedZhongyi} hp=${qfYh.hp}/${qfYh.maxHp}`)
    check('劝封①：结算前失去自身【弘仪】',
        (qfYh.lostSkills ?? []).includes('yanghuiyu_hongyi'),
        `lost=${JSON.stringify(qfYh.lostSkills ?? [])}`)
}

finishChecks('检查')


