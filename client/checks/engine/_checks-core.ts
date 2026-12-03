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
import { POSITION_ROLE_BY_ID } from '../../src/engine/position-roles'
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
    const unregistered = ids.filter((id) => !POSITION_ROLE_BY_ID[id])
    check('池内武将均有定位', unregistered.length === 0, unregistered)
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
    check('平衡版为 40 人', BALANCE_POOL_IDS.length === 40, BALANCE_POOL_IDS.length)
    check('平衡扩展版为 60 人', BALANCE_EXT_POOL_IDS.length === 60, BALANCE_EXT_POOL_IDS.length)
    for (const [label, ids] of [['平衡版', BALANCE_POOL_IDS], ['平衡扩展版', BALANCE_EXT_POOL_IDS]] as const) {
        check(`${label}无重复`, new Set(ids).size === ids.length)
        check(`${label}武将均有定义`, ids.every((id) => !!getGeneralById(id)),
            ids.filter((id) => !getGeneralById(id)))
        check(`${label}武将均有定位`, ids.every((id) => !!POSITION_ROLE_BY_ID[id]),
            ids.filter((id) => !POSITION_ROLE_BY_ID[id]))
    }
    check('司马朗已移出将池', !BALANCE_EXT_POOL_IDS.includes('simalang')
        && !BRAWL_POOL_IDS.includes('simalang'))
    check('蒋琬-竞已加入乱斗版', BRAWL_POOL_IDS.includes('jiangwan_jing'))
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
            check('狭援补回失去的护甲', xyAlly.armorPoints === 2, xyAlly.armorPoints)
            check('狭援弃置两张手牌', xiayuanOwner.hand.length === handBefore - 2,
                `${handBefore} -> ${xiayuanOwner.hand.length}`)
            check('狭援记录本轮已发动', xiayuanOwner.xiayuanRound === y.roundState?.roundNumber,
                `${xiayuanOwner.xiayuanRound}/${y.roundState?.roundNumber}`)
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
    handleRespond(cx, AI_PLAYER_ID, {} as any)
    check('流矢造成伤害后目标手牌上限-1', lsVictim.handLimitPenalty === 1, lsVictim.handLimitPenalty)
    check('曹性记录流矢上限惩罚', lsVictim.liushiPenalty === 1, lsVictim.liushiPenalty)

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
    const zd = build(['shanzhaoyun', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 88)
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
    const ll = build(['shanzhaoyun', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 89)
    const llAtk = ll.generals[0]
    const llZy = ll.generals[3]
    ll.turnSerial = 60
    llAtk.hand = []
    llZy.hand = [
        card('ll-pay', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('ll-slash', BasicCardName.ATTACK, CardSuit.CLUB, 6),
    ]
    triggerLonglin(ll, llAtk, card('ll-atk', BasicCardName.ATTACK, CardSuit.SPADE, 5))
    const llAsk = findPending(ll, 'shanzhaoyun_longlin')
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

    // 悲歌（界蔡文姬）：受到【杀】伤害后判定，♦令受伤者摸两张
    // 受害者用曹操：郭嘉有【天妒】会把判定牌也拿走，干扰断言
    const bg = build(['caiwenji_jie', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 79)
    const beigeOwner = bg.generals[3]
    const beigeVictim = bg.generals[0]
    beigeOwner.hand = [card('bg1', BasicCardName.ATTACK, CardSuit.SPADE, 3)]
    bg.deck = [
        card('bg-judge', BasicCardName.DODGE, CardSuit.DIAMOND, 5),
        card('bg-d1', BasicCardName.PEACH, CardSuit.CLUB, 1),
        card('bg-d2', BasicCardName.PEACH, CardSuit.CLUB, 2),
    ]
    dealDamage(bg, bg.generals[4], beigeVictim, 1, 'slash-x', { fromSlash: true })
    const beigeAsk = findPending(bg, 'caiwenji_jie_beige')
    check('受到杀伤害后询问悲歌', !!beigeAsk, queue(bg))
    if (beigeAsk) {
        bg.pendingResponseQueue = [beigeAsk]
        handleRespond(bg, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        check('悲歌令受伤者摸两张（判定♦）', beigeVictim.hand.length === 2,
            beigeVictim.hand.map((c: any) => c.id))
        check('悲歌发动者弃置一张牌', beigeOwner.hand.length === 0,
            beigeOwner.hand.map((c: any) => c.id))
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
        context: { skillId: 'zhoutai_fenji', skillName: '奋激', fenjiVictimIndex: 0 },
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
    const ly = build(['sunquan', 'guanping', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 82)
    const lyUser = ly.generals[3]
    const guanping = ly.generals[4]
    lyUser.hand = [card('ly-slash', BasicCardName.ATTACK, CardSuit.HEART, 7)]
    guanping.hand = [card('ly-cost', BasicCardName.ATTACK, CardSuit.SPADE, 3)]
    ly.deck = [card('ly-draw', BasicCardName.PEACH, CardSuit.CLUB, 1)]
    handleUseCard(ly, HUMAN_PLAYER_ID, { cardId: 'ly-slash', targetIndices: [2] } as any)
    check('使用【杀】时询问龙吟', !!findPending(ly, 'guanping_longyin'), queue(ly))
    {
        const ask = findPending(ly, 'guanping_longyin')
        if (ask) {
            ly.pendingResponseQueue = [ask]
            const usedBefore = ly.attackUsedThisTurn
            handleRespond(ly, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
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
    const ld = build(['sunquan', 'huatuo', 'guanping'], ['guojia', 'zhenji', 'xiahoudun'], 96)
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
    finishTurn(bt3)
    check('花色不足四种时不询问博图', !findPending(bt3, 'lvmeng_jie_botu'), queue(bt3))
    const bt4 = build(['lvmeng_jie', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 92)
    const botumeng4 = bt4.generals[3]
    bt4.activeGeneralIndex = 3
    bt4.activePlayerFaction = Faction.WARM
    bt4.turnPhase = TurnPhase.TURN_END
    botumeng4.discardBaseline = []
    botumeng4.botuRound = bt4.roundState?.roundNumber
    botumeng4.botuUses = 3
    bt4.discard = [
        card('bt4-1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('bt4-2', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('bt4-3', BasicCardName.ATTACK, CardSuit.CLUB, 8),
        card('bt4-4', BasicCardName.DODGE, CardSuit.DIAMOND, 9),
    ]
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
    zs.xiantuTargetIndex = 3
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
        check('界奋威每轮限一次（已记录本轮）',
            gn.fenweiRound !== undefined && gn.fenweiRound === (s.roundSerial ?? 0),
            `${gn.fenweiRound} vs ${s.roundSerial}`)
        const rest = findPending(s, 'ganning_jie_fenwei')
        if (rest) handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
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

console.log('[奋威：每轮限一次]')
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
    check('界奋威发动后记录本轮', gn.fenweiRound === (s.roundSerial ?? 0),
        `${gn.fenweiRound} vs ${s.roundSerial}`)
    // 本轮已发动：第三次不再询问
    gn.hand = [makeArrows('fw-c')]
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'fw-c', targetIndices: [] } as any)
    check('界奋威每轮限一次（本轮已发动不再询问）', !findPending(s, 'ganning_jie_fenwei'), queue(s))
    // 进入下一轮：重新可用
    s.roundSerial = (s.roundSerial ?? 0) + 1
    gn.hand = [makeArrows('fw-d')]
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'fw-d', targetIndices: [] } as any)
    check('界奋威下一轮重新可用', !!findPending(s, 'ganning_jie_fenwei'), queue(s))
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

finishChecks('检查')
