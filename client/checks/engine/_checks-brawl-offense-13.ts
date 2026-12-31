/**
 * 乱斗池非族系第三十六批（张任 / 谋张绣 / 张翼）
 * 覆盖：伏匿人工分配【影】/影弃置触发无距离不可响应/每轮清除；穿心人工选牌选目标与回血加伤 AI；
 * 谋张绣附袭 AI 选牌/确认、豪义逐张分配窗口与 AI；张翼暮锐 AI 造成伤害优先、鏖刃 AI 收回与计数。
 */
import { BasicCardName, CardCategory, CardSuit, EquipSlot, Faction, ResponseType, TurnPhase } from 'sgsoffline-shared'
import { handleRespond } from '../../src/engine/game-actions'
import { getAttackRange } from '../../src/engine/game-state'
import { discardCardsOf, markCentralCard, recoverHp } from '../../src/engine/game-actions/base'
import { gainShadowCards } from '../../src/engine/game-actions/shadow-cards'
import { runCardUseUnavoidableHooks } from '../../src/engine/game-actions/card-use-unavoidable'
import { runCardUsedHooks } from '../../src/engine/game-actions/card-used-hooks'
import { damageHooks } from '../../src/engine/game-actions/damage-hook-registry'
import {
    activateZhangrenFuniFromShadowDiscard, clearZhangrenFuniTurn, maybeZhangrenChuanxinEnd,
    maybeZhangrenFuniRoundStart, zhangrenRecoveredThisTurn,
} from '../../src/engine/game-actions/zhangren-caofang-skills'
import { maybeMouzhangxiuHaoyiEnd } from '../../src/engine/game-actions/brawl-passive-new-skills'
import { respondChooseTarget, respondSkillActivateConfirm, respondSkillPickCard } from '../../src/engine/ai-respond-branches'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks, findPending } from '../harness'

console.log('[乱斗池非族系第三十六批（张任/谋张绣/张翼）]')

function deckCards(n: number, prefix: string) {
    return Array.from({ length: n }, (_, i) => card(prefix + '-' + i, BasicCardName.ATTACK, CardSuit.CLUB, 2 + (i % 9)))
}

function prep(aiIds: string[], enemyIds: string[], seed: number) {
    const s = build(enemyIds, aiIds, seed)
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = seed
    s.roundSerial = 1
    s.pendingResponseQueue = []
    s.discard = []
    s.log = []
    s.attackUsedThisTurn = 0
    s.slashUsedThisTurn = 0
    for (const g of s.generals) {
        g.hp = g.maxHp; g.hand = []; g.erCards = []; g.equip = {} as any; g.judgeZone = []
        g.chained = false; g.usedLimitedSkills = []; g.acquiredSkills = []
        g.kingdomOverride = undefined
        g.skillsUsedThisTurn = []
    }
    return s
}

// ── 张任·伏匿：攻击范围恒为0；每轮开始逐个人工选目标发【影】 ──
{
    const s = prep(['zhangren', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9911)
    const zr = s.generals[0]
    check('伏匿：攻击范围恒为0，远处目标不在范围内',
        !getAttackRange(zr, s.generals[3], s.generals).inRange
        && getAttackRange(zr, s.generals[3], s.generals).range === 0,
        getAttackRange(zr, s.generals[3], s.generals))
    maybeZhangrenFuniRoundStart(s)
    check('伏匿：每轮开始弹出人工选目标窗口而非自动全场发影',
        !!findPending(s, 'zhangren_funi_target') && zr.hand.length === 0
        && s.generals[3].hand.length === 0,
        { pending: s.pendingResponseQueue.map((p: any) => p.context?.skillId), hand: zr.hand.length })
    handleRespond(s, zr.playerId, { targetIndex: 0 } as any)
    handleRespond(s, zr.playerId, { targetIndex: 0 } as any)
    check('伏匿：同一角色可重复获得多张【影】（剩余1张窗口仍在）',
        zr.hand.filter((c: any) => c.isShadow).length === 2 && !!findPending(s, 'zhangren_funi_target'),
        { shadows: zr.hand.filter((c: any) => c.isShadow).length, pending: s.pendingResponseQueue.length })
    handleRespond(s, zr.playerId, { targetIndex: 1 } as any)
    check('伏匿：共计 ceil(存活数/2)=3 张影按选择分配完毕',
        zr.hand.filter((c: any) => c.isShadow).length === 2
        && s.generals[1].hand.filter((c: any) => c.isShadow).length === 1
        && !findPending(s, 'zhangren_funi_target'),
        { zr: zr.hand.length, ally: s.generals[1].hand.length, pending: s.pendingResponseQueue.length })
}

// ── 张任·伏匿：影进入弃牌堆触发本回合无距离/不可响应；新回合清标记 ──
{
    const s = prep(['zhangren', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9912)
    const zr = s.generals[0]
    const shadow = gainShadowCards(s, zr, 1)[0]
    discardCardsOf(s, zr, [shadow])
    const range = getAttackRange(zr, s.generals[3], s.generals)
    check('伏匿：影进入弃牌堆后本回合使用牌无距离限制（攻击范围生效）',
        range.inRange && range.range === 999,
        range)
    const testCard = card('fn-unavoid', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    runCardUseUnavoidableHooks(s, zr, testCard, [s.generals[3]])
    check('伏匿：影进入弃牌堆后本回合使用的牌不能被响应', testCard.unavoidable === true, testCard)
    clearZhangrenFuniTurn(s)
    const resetRange = getAttackRange(zr, s.generals[3], s.generals)
    check('伏匿：新回合开始清除无距离标记并恢复攻击范围0',
        !resetRange.inRange && resetRange.range === 0 && (zr as any).funiRangeActive === false,
        resetRange)
}

// ── 张任·穿心：结束阶段确认→人工选牌→人工选目标，回血加伤 ──
{
    const s = prep(['zhangren', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9913)
    const zr = s.generals[0]
    const target = s.generals[3]
    target.hp = target.maxHp - 2
    recoverHp(s, target, 2)
    check('穿心：记录目标本回合回复过的体力值 X=2',
        zhangrenRecoveredThisTurn(s, target) === 2, zhangrenRecoveredThisTurn(s, target))
    const slashAmount = damageHooks.reduce((a, h) => h(s, zr, target, a, { cardId: 'chuanxin_slash_test' }), 1)
    check('穿心：伤害牌结算时按目标本回合回血量加伤（1+2=3）', slashAmount === 3, slashAmount)
    activateZhangrenFuniFromShadowDiscard(s)
    zr.hand = [
        card('cx-peach', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('cx-atk', BasicCardName.ATTACK, CardSuit.SPADE, 6),
    ] as any
    const showed = maybeZhangrenChuanxinEnd(s, s.generals[4])
    check('穿心：结束阶段弹出是否发动确认窗口',
        showed && !!findPending(s, 'zhangren_chuanxin_confirm'), s.pendingResponseQueue.map((p: any) => p.context?.skillId))
    handleRespond(s, zr.playerId, { action: 'yes' } as any)
    const pickAsk = findPending(s, 'zhangren_chuanxin_pick') as any
    check('穿心：确认后弹出人工选牌窗口（手牌/装备均可），尚未自动弃牌',
        !!pickAsk && pickAsk.context?.candidateCardIds?.length === 2 && zr.hand.length === 2,
        { ask: pickAsk?.context, hand: zr.hand.map((c: any) => c.id) })
    handleRespond(s, zr.playerId, { cardIds: ['cx-peach'] } as any)
    const targetAsk = findPending(s, 'zhangren_chuanxin_target') as any
    check('穿心：选牌后弹出人工选目标窗口，牌仍在手中',
        !!targetAsk && targetAsk.context?.candidateIndices?.includes(3)
        && zr.hand.some((c: any) => c.id === 'cx-peach'),
        { ask: targetAsk?.context, hand: zr.hand.map((c: any) => c.id) })
    handleRespond(s, zr.playerId, { targetIndex: 3 } as any)
    const logText = JSON.stringify(s.log)
    check('穿心：按所选牌与目标使用，日志记录伤害+回血值',
        !zr.hand.some((c: any) => c.id === 'cx-peach')
        && logText.includes('【穿心】') && logText.includes('伤害+2'),
        { hand: zr.hand.map((c: any) => c.id), log: logText.slice(-220) })
}

// ── 张任 AI：穿心确认/选牌/选目标；伏匿选目标 ──
{
    const s = prep(['zhangren', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9914)
    const zr = s.generals[0]
    activateZhangrenFuniFromShadowDiscard(s)
    zr.hand = [card('cx-ai-peach', BasicCardName.PEACH, CardSuit.HEART, 3), card('cx-ai-atk', BasicCardName.ATTACK, CardSuit.SPADE, 6)] as any
    const t3 = s.generals[3]
    t3.hp = t3.maxHp - 2
    recoverHp(s, t3, 2)
    const ctx = { skillId: 'zhangren_chuanxin_confirm', zhangren_chuanxin_actor: 0 } as any
    const yes: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, ctx, 0, yes)
    check('穿心 AI：合法敌方目标本回合回过血时确认发动', yes.action === 'yes', yes)
    // 仅剩 1 张手牌且目标健康未回血时放弃
    const s2 = prep(['zhangren', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9915)
    const zr2 = s2.generals[0]
    activateZhangrenFuniFromShadowDiscard(s2)
    zr2.hand = [card('cx-ai-only', BasicCardName.ATTACK, CardSuit.SPADE, 6)] as any
    const no: any = {}
    respondSkillActivateConfirm(s2, AI_PLAYER_ID, ctx, 0, no)
    check('穿心 AI：仅1张牌且敌方健康未回血时放弃', no.action !== 'yes', no)
    // 两张都是高价值牌（双桃）且目标健康未回血：不应把桃白折成一张可能被闪的杀
    const sExp = prep(['zhangren', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9916)
    const zrExp = sExp.generals[0]
    activateZhangrenFuniFromShadowDiscard(sExp)
    zrExp.hand = [
        card('cx-ai-p1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('cx-ai-p2', BasicCardName.PEACH, CardSuit.DIAMOND, 4),
    ] as any
    const noExp: any = {}
    respondSkillActivateConfirm(sExp, AI_PLAYER_ID, ctx, 0, noExp)
    check('穿心 AI：目标健康未回血且手里只有高价值牌时不硬折牌', noExp.action !== 'yes', noExp)
    const pickPayload: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'zhangren_chuanxin_pick', candidateCardIds: ['cx-ai-peach', 'cx-ai-atk'],
    } as any, 0, pickPayload)
    check('穿心 AI 选牌：弃置保留价值最低的杀而非桃',
        pickPayload.cardIds?.[0] === 'cx-ai-atk', pickPayload)
    const targetPayload: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'zhangren_chuanxin_target', candidateIndices: [3, 4, 5],
    } as any, 0, targetPayload)
    check('穿心 AI 目标：优先本回合回血最多的敌方（3号）', targetPayload.targetIndex === 3, targetPayload)
    const funiSelf: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'zhangren_funi_target', candidateIndices: [0, 1, 3],
    } as any, 0, funiSelf)
    check('伏匿 AI 选目标：优先给自己（可弃影触发无距离/不可响应）', funiSelf.targetIndex === 0, funiSelf)
    s.generals[1].hand = []
    s.generals[3].hand = deckCards(2, 'fn-foe') as any
    const funiAlly: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'zhangren_funi_target', candidateIndices: [1, 3],
    } as any, 0, funiAlly)
    check('伏匿 AI 选目标：自己不在候选时优先手牌最少的队友而非敌方',
        funiAlly.targetIndex === 1, funiAlly)
}

// ── 谋张绣·附袭 AI：敌方拆牌、友方交牌；AI 选牌策略 ──
{
    const s = prep(['zhangxiu_mou', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9916)
    const owner = s.generals[0]
    owner.hand = [card('fx-ai-peach', BasicCardName.PEACH, CardSuit.HEART, 3), card('fx-ai-atk', BasicCardName.ATTACK, CardSuit.SPADE, 6)] as any
    s.generals[3].hand = [card('fx-ai-foe-peach', BasicCardName.PEACH, CardSuit.HEART, 2), card('fx-ai-foe-atk', BasicCardName.ATTACK, CardSuit.SPADE, 7)] as any
    const enemyPayload: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'mouzhangxiu_fuxi', mouzhangxiu_fuxi_owner: 0, mouzhangxiu_fuxi_target: 3,
    } as any, 0, enemyPayload)
    check('附袭 AI：目标为手牌最多的敌人时选弃置并视为杀', enemyPayload.action === 'discard', enemyPayload)
    const allyPayload: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'mouzhangxiu_fuxi', mouzhangxiu_fuxi_owner: 0, mouzhangxiu_fuxi_target: 1,
    } as any, 0, allyPayload)
    check('附袭 AI：目标为队友时选交牌摸二', allyPayload.action === 'give', allyPayload)
    const givePick: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'mouzhangxiu_fuxi_give', candidateCardIds: ['fx-ai-peach', 'fx-ai-atk'],
    } as any, 0, givePick)
    check('附袭 AI 选牌：交给队友保留价值最低的杀',
        givePick.cardIds?.[0] === 'fx-ai-atk', givePick)
    const foePick: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'mouzhangxiu_fuxi_discard', mouzhangxiu_fuxi_target: 3,
        candidateCardIds: ['fx-ai-foe-peach', 'fx-ai-foe-atk'],
    } as any, 0, foePick)
    check('附袭 AI 选牌：弃置敌方时拆掉保留价值最高的桃',
        foePick.cardIds?.[0] === 'fx-ai-foe-peach', foePick)
    s.generals[1].hand = [
        card('fx-ai-ally-peach', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('fx-ai-ally-atk', BasicCardName.ATTACK, CardSuit.SPADE, 6),
    ] as any
    const allyPick: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'mouzhangxiu_fuxi_discard', mouzhangxiu_fuxi_target: 1,
        candidateCardIds: ['fx-ai-ally-peach', 'fx-ai-ally-atk'],
    } as any, 0, allyPick)
    check('附袭 AI 选牌：若需弃置友方则选其保留价值最低的牌',
        allyPick.cardIds?.[0] === 'fx-ai-ally-atk', allyPick)
}

// ── 谋张绣·豪义：确认获得后逐张人工分配窗口；AI 选择给队友 ──
{
    const s = prep(['zhangxiu_mou', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9917)
    const owner = s.generals[0]
    const good = card('hy-ai-good', BasicCardName.ATTACK, CardSuit.SPADE, 5, CardCategory.BASIC, { discardTurn: 9917 })
    s.discard = [good]
    markCentralCard(s, good)
    maybeMouzhangxiuHaoyiEnd(s, owner)
    check('豪义：结束阶段有未造成伤害的伤害牌时弹出确认窗口', !!findPending(s, 'mouzhangxiu_haoyi'),
        s.pendingResponseQueue.map((p: any) => p.context?.skillId))
    const confirmPayload: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, { skillId: 'mouzhangxiu_haoyi', mouzhangxiu_haoyi_owner: 0 } as any, 0, confirmPayload)
    check('豪义 AI：确认获得弃牌堆里的伤害牌', confirmPayload.action === 'confirm', confirmPayload)
    handleRespond(s, owner.playerId, { action: 'confirm' } as any)
    const giveAsk = findPending(s, 'mouzhangxiu_haoyi_give') as any
    check('豪义：获得后弹出逐张人工分配窗口，牌先留在手里',
        !!giveAsk && owner.hand.length === 1 && owner.hand[0].id === 'hy-ai-good',
        { pending: s.pendingResponseQueue.map((p: any) => p.context?.skillId), hand: owner.hand.map((c: any) => c.id) })
    const givePayload: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, giveAsk.context, 0, givePayload)
    check('豪义 AI 分配：优先把伤害牌交给队友而非留在手里',
        String(givePayload.action).startsWith('give_'), givePayload)
    handleRespond(s, owner.playerId, { action: givePayload.action } as any)
    check('豪义：分配后所选队友获得此牌且分配窗口结束',
        s.generals[1].hand.some((c: any) => c.id === 'hy-ai-good') && !owner.hand.some((c: any) => c.id === 'hy-ai-good')
        && !findPending(s, 'mouzhangxiu_haoyi_give'),
        { ally: s.generals[1].hand.map((c: any) => c.id), owner: owner.hand.map((c: any) => c.id) })
}

// ── 张翼·暮锐 AI：优先能造成伤害的牌，规避攻击范围外的杀（修复前按掉血先吃桃/盲选杀） ──
{
    const s = prep(['zhangyi', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9918)
    const zy = s.generals[0]
    zy.hp = zy.maxHp - 1
    zy.hand = [card('mr-ai-peach', BasicCardName.PEACH, CardSuit.HEART, 3), card('mr-ai-atk', BasicCardName.ATTACK, CardSuit.SPADE, 7)] as any
    const payload: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'zhangyi_murui', candidateCardIds: ['mr-ai-peach', 'mr-ai-atk'],
    } as any, 0, payload)
    check('暮锐 AI 选牌：有合法攻击范围杀时优先出杀而非先吃桃（修复前掉血会选桃）',
        payload.cardIds?.[0] === 'mr-ai-atk', payload)
}
{
    const s = prep(['zhangyi', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9919)
    const zy = s.generals[0]
    // 三名敌人均装备 +1 马，确保全部在张翼(攻击范围1)的攻击范围之外
    for (const idx of [3, 4, 5]) {
        s.generals[idx].equip[EquipSlot.PLUS_HORSE] = card('mr-horse-' + idx, 'hualiu', CardSuit.CLUB, 13, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.PLUS_HORSE })
    }
    zy.hand = [
        card('mr-out-atk', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('mr-out-eq', '八卦阵', CardSuit.SPADE, 2, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR }),
    ] as any
    const payload: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'zhangyi_murui', candidateCardIds: ['mr-out-atk', 'mr-out-eq'],
    } as any, 0, payload)
    check('暮锐 AI 选牌：杀不在攻击范围内时不空选杀，改选装备/兜底牌',
        payload.cardIds?.[0] === 'mr-out-eq', payload)
}

// ── 张翼·鏖刃 AI：基本牌结算后确认优先收回（修复前无分支默认 decline） ──
{
    const s = prep(['zhangyi', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9920)
    const zy = s.generals[0]
    s.roundSerial = 5
    zy.muruiDeleted = [1]
    zy.aorenRound = 5
    zy.aorenCount = 0
    const used = card('ay-atk', BasicCardName.ATTACK, CardSuit.SPADE, 9)
    s.discard = [used]
    runCardUsedHooks(s, zy, used)
    const ask = findPending(s, 'zhangyi_aoren') as any
    check('鏖刃：使用基本牌结算后弹出收回询问', !!ask, s.pendingResponseQueue.map((p: any) => p.context?.skillId))
    const payload: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, ask?.context ?? { skillId: 'zhangyi_aoren', options: [] }, 0, payload)
    check('鏖刃 AI：确认收回基本牌（修复前无 AI 分支默认放弃）', payload.action === 'aoren_take', payload)
    handleRespond(s, zy.playerId, { action: payload.action } as any)
    check('鏖刃：收回后牌回到手牌并计数+1',
        zy.hand.some((c: any) => c.id === 'ay-atk') && zy.aorenCount === 1 && !s.discard.some((c: any) => c.id === 'ay-atk'),
        { hand: zy.hand.map((c: any) => c.id), count: zy.aorenCount, discard: s.discard.map((c: any) => c.id) })
}

// ── 张翼·暮锐：造成伤害后摸2并删除对应选项（解锁鏖刃次数上限） ──
{
    const s = prep(['zhangyi', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9921)
    const zy = s.generals[0]
    s.deck = deckCards(2, 'mr-draw') as any
    zy.muruiCardId = 'mr-used'
    zy.muruiSlot = 1
    zy.muruiDamaged = false
    zy.muruiDeleted = []
    damageHooks.reduce((a, h) => h(s, zy, s.generals[3], a, { cardId: 'mr-used' }), 1)
    check('暮锐：造成伤害后摸2张并删除对应选项',
        zy.hand.length === 2 && (zy as any).muruiDamaged === true && (zy.muruiDeleted ?? []).includes(1),
        { hand: zy.hand.length, damaged: (zy as any).muruiDamaged, deleted: zy.muruiDeleted })
}

finishChecks('乱斗池第三十六批')