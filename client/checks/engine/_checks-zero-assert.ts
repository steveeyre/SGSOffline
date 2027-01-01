/**
 * 零断言技能清零：`skill-assert-baseline.json` 的 zeroAssert 名单（81 个）。
 * 这些技能在 generals.ts 有文本，但 checks 里没有任何一条带技能名的断言，
 * 等于「文本说了什么、引擎有没有做」完全没人管。
 *
 * 本轮先做 4 个高频可见的：替身 / 自立 / 平寇 / 奋励。
 * 方式统一为「走到该技能的询问点 → 断言询问出现 → 应答 → 断言结算结果」。
 *
 * 运行：node scripts/run-engine-checks.mjs checks/engine/_checks-zero-assert.ts
 */
import { BasicCardName, CardCategory, CardSuit, EquipmentCardName, EquipSlot, TrickCardName, TrickType, ResponseType, TurnPhase } from 'sgsoffline-shared'
import { dealDamage, handleRespond, handleUseCard, handleUseSkill } from '../../src/engine/game-actions'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { generalHasSkill } from '../../src/engine/skill-state'
import { runTurnStart } from '../../src/engine/turn-start-phase'
import { beginActionPhase, handleEndTurn } from '../../src/engine/turn-manager'
import { runEndPhaseSkills } from '../../src/engine/turn-end-phase'
import { getAttackRange } from '../../src/engine/game-state'
import { triggerLizhan, triggerMeibu, triggerMumu, triggerShenduan, triggerYonglueQueue, triggerZhendu, triggerGuanwei } from '../../src/engine/game-actions/skill-hooks'
import { triggerExpansionDamageHooks, triggerLingjuFenxin, maybeXianyingDamage, triggerJuejing } from '../../src/engine/game-actions/damage-triggers'
import { noteExpansionCardUsed } from '../../src/engine/game-actions/expansion-cards'
import { handleBasicCard, isCardUsableAsAttack } from '../../src/engine/game-actions/card-play'
import { resolveYonglueAttack } from '../../src/engine/game-actions/respond-tail'
import { pindianStart, tianbianValue, resolvePindian } from '../../src/engine/game-actions/pindian'
import { fangzongActive, fangzongBlocksTarget, maybeFangzongEndPhase, maybeXizhanTurnStart, xiangzhenNamanImmune } from '../../src/engine/game-actions/huaman-skills'
import { canCardTarget } from '../../src/engine/legal-actions'
import { processAutoExecutePending, resolveNegateWindow, syncCardState, triggerLiangyin } from '../../src/engine/game-actions/skill-core'
import { handleDiscard } from '../../src/engine/turn-discard-phase'
import { maybeMingjieEndUse, maybeMingjieExtraTarget, maybeQinlangSpHaochong } from '../../src/engine/game-actions/wangyun-zu-skills'
import { maybeKuizhuPhaseEnd } from '../../src/engine/game-actions/sunliang-jie-skills'
import { maybeMingfangAction, maybeMingfangTurnStart } from '../../src/engine/game-actions/skill-hooks'
import { noteGainedHandCards } from '../../src/engine/game-actions/respond-batch'
import { flipGeneral } from '../../src/engine/game-actions/respond-tail'
import { maybeCaoyingFujianPrepare } from '../../src/engine/game-actions/caoying-skills'
import { applyCaorenMouJushouCards } from '../../src/engine/game-actions/skill-asks'
import { resolveFunan } from '../../src/engine/game-actions/respond-tail'
import { maybeChendengFengjiEnd, maybeChendengFengjiStart, triggerHuanjieShiGongmou, maybeClearGongmou } from '../../src/engine/game-actions/huanjie-skills'
import { maybeTongxie } from '../../src/engine/game-actions/skill-hooks'
import { queueNextTongxieSlash } from '../../src/engine/game-actions/card-play-tail'
import { getHandLimit } from '../../src/engine/game-state'
import { recoverHp, discardCardsOf, slashQuota, markCentralCard } from '../../src/engine/game-actions/base'
import { maybeBaojingExpire, maybeJiaodiSlash, maybeJiaodiDefer } from '../../src/engine/game-actions/gongsunzan-mou-skills'
import { recordZhuolinTurnStart } from '../../src/engine/game-actions/dengai-shan-skills'
import { runDrawPhaseEndSkills } from '../../src/engine/turn-phase-flow'
import { maybeZhenjunPrepare, maybeYizhongUnavoidable, settleZhenjunEndDraws } from '../../src/engine/game-actions/yujin-jie-skills'
import { drawForGeneral, loseHp } from '../../src/engine/game-actions/damage'
import { maybeBeizhuSwap, maybeBeizhuTurnEnd } from '../../src/engine/game-actions/sunjun-skills'
import { maybeCezhengUse } from '../../src/engine/game-actions/sunliang-jie-skills'
import { pendingCtx } from '../../src/engine/pending-context'
import { buildMatch as build, card, check, finishChecks, findPending, queue } from '../harness'

console.log('[替身：准备阶段回复至上限并按回复量摸牌]')
{
    const s = build(['zhangfei_jie', 'caocao', 'huatuo'], [], 8101)
    const zf = s.generals[0]
    s.turnSerial = 801
    s.activeGeneralIndex = 0
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 8 }, (_, i) => card('ts-d' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    zf.hp = 2
    const handBefore = zf.hand.length
    runTurnStart(s)
    check('替身：准备阶段体力不满时询问是否发动', !!findPending(s, 'zhangfei_tishen'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('替身：体力回到上限', zf.hp === zf.maxHp, zf.hp)
    check('替身：按「已回复的体力值」摸牌（2→4 回复 2 点，日志记摸 2 张）',
        s.log.some(l => (l as any).text.includes('【替身】') && (l as any).text.includes('摸2张牌')),
        s.log.slice(-4).map(l => (l as any).text))
    check('替身：限定技用掉后记录在 usedLimitedSkills',
        (zf.usedLimitedSkills ?? []).includes('zhangfei_tishen'), zf.usedLimitedSkills)
    zf.hp = 2
    s.pendingResponseQueue = []
    runTurnStart(s)
    check('替身：限定技本局只能用一次，再次受伤也不再询问',
        !findPending(s, 'zhangfei_tishen'), queue(s))
}

console.log('[自立：权不小于3则觉醒]')
{
    const s = build(['zhonghui_jie', 'caocao', 'huatuo'], [], 8102)
    const zh = s.generals[0]
    s.turnSerial = 802
    s.activeGeneralIndex = 0
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 8 }, (_, i) => card('zl-d' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    zh.generalPile = [card('zl-q1', BasicCardName.DODGE, CardSuit.SPADE, 3),
        card('zl-q2', BasicCardName.DODGE, CardSuit.SPADE, 4),
        card('zl-q3', BasicCardName.DODGE, CardSuit.SPADE, 5)]
    zh.hp = 3
    const maxBefore = zh.maxHp
    runTurnStart(s)
    check('自立：权不少于3 ⇒ 准备阶段觉醒并询问二选一', !!findPending(s, 'zhonghui_zili'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'heal' } as any)
    check('自立：减1点体力上限并获得「排异」',
        zh.maxHp === maxBefore - 1 && generalHasSkill(zh, 'zhonghui_paiyi'),
        { maxHp: maxBefore + '->' + zh.maxHp, skills: zh.acquiredSkills })
    check('自立：选「回复1点体力」⇒ 体力回到（降低后的）上限', zh.hp === zh.maxHp, `${zh.hp}/${zh.maxHp}`)
}

console.log('[平寇：按本回合跳过的阶段数造成伤害并摸牌]')
{
    const s = build(['zhuhuan', 'caocao', 'huatuo'], [], 8103)
    const zr = s.generals[0]
    s.turnSerial = 803
    s.activeGeneralIndex = 0
    s.pendingResponseQueue = []
    zr.fenliSkips = 2
    s.deck = Array.from({ length: 8 }, (_, i) => card('pk-d' + i, BasicCardName.DODGE, CardSuit.CLUB, (i % 9) + 1))
    runEndPhaseSkills(s, zr)
    const ask = findPending(s, 'zhuhuan_pingkou')
    check('平寇：回合结束时按跳过阶段数询问目标', !!ask, queue(s))
    const hp1 = s.generals[1].hp
    const hp2 = s.generals[2].hp
    const handBefore = zr.hand.length
    if (ask) {
        handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [1, 2] } as any)
        check('平寇：每名被选角色各受1点伤害', s.generals[1].hp === hp1 - 1 && s.generals[2].hp === hp2 - 1,
            { a: hp1 + '->' + s.generals[1].hp, b: hp2 + '->' + s.generals[2].hp })
        check('平寇：每造成1次伤害摸一张牌', zr.hand.length === handBefore + 2,
            handBefore + '->' + zr.hand.length)
    }
}

console.log('[奋励：体力为全场最多则可跳过出牌阶段]')
{
    const s = build(['zhuhuan', 'caocao', 'huatuo'], [], 8104)
    const zr = s.generals[0]
    s.turnSerial = 804
    s.activeGeneralIndex = 0
    s.pendingResponseQueue = []
    zr.hp = zr.maxHp
    for (const g of s.generals.slice(1)) g.hp = 1
    beginActionPhase(s, zr)
    const ask = findPending(s, 'zhuhuan_fenli_action')
    check('奋励：体力为全场最多时询问是否跳过出牌阶段', !!ask, queue(s))
    if (ask) {
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        check('奋励：确认跳过 ⇒ 计入跳过阶段数并离开出牌阶段',
            (zr.fenliSkips ?? 0) >= 1 && s.turnPhase !== 'action',
            { skips: zr.fenliSkips, phase: s.turnPhase })
    }
}

console.log('[千驹：每损失1点体力，距离-1]')
{
    const s = build(['caoxiu_jie', 'caocao', 'huatuo', 'sunquan', 'guojia', 'zhenji'], [], 8105)
    const cx = s.generals[0]
    const t = s.generals[3]
    cx.hp = cx.maxHp
    const d0 = getAttackRange(cx, t, s.generals).distance
    cx.hp = cx.maxHp - 2
    const d2 = getAttackRange(cx, t, s.generals).distance
    check('千驹：未受伤时距离不受影响', d0 === 3, d0)
    check('千驹：损失2点体力 ⇒ 距离减2', d2 === d0 - 2, d0 + '->' + d2)
}

console.log('[励战：结束阶段让已受伤角色各摸一张]')
{
    const s = build(['caoren_sp', 'caocao', 'huatuo'], [], 8106)
    const cr = s.generals[0]
    s.turnSerial = 805
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 8 }, (_, i) => card('lz-d' + i, BasicCardName.DODGE, CardSuit.CLUB, (i % 9) + 1))
    s.generals[1].hp = s.generals[1].maxHp - 1
    s.generals[2].hp = s.generals[2].maxHp
    triggerLizhan(s, cr)
    const ask = findPending(s, 'caoren_lizhan')
    const cands = (ask ? (pendingCtx(ask).candidateIndices ?? []) : []) as number[]
    check('励战：候选只含已受伤角色', ask?.type === 'skill-choose-target' as any || !!ask, queue(s))
    check('励战：候选排除未受伤角色与自己', cands.includes(1) && !cands.includes(0) && !cands.includes(2), cands)
    const handBefore = s.generals[1].hand.length
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [1] } as any)
    check('励战：被选角色各摸一张牌',
        s.log.some(l => (l as any).text.includes('因【励战】摸1张牌')),
        { log: s.log.slice(-3).map(l => (l as any).text), hand: handBefore + '->' + s.generals[1].hand.length })
}

console.log('[资援：交出点数和为13的牌，目标回复1点体力]')
{
    const s = build(['mizhu', 'caocao', 'huatuo'], [], 8107)
    const mz = s.generals[0]
    s.turnSerial = 806
    s.activeGeneralIndex = 0
    s.turnPhase = 'action' as any
    s.pendingResponseQueue = []
    mz.hand = [card('zy6', BasicCardName.DODGE, CardSuit.HEART, 6),
        card('zy7', BasicCardName.DODGE, CardSuit.HEART, 7)]
    const receiver = s.generals[1]
    receiver.hp = receiver.maxHp - 1
    const recvHp = receiver.hp
    const recvHand = receiver.hand.length
    const zyRet = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'mizhu_ziyuan', targetIndices: [1], cardIds: ['zy6', 'zy7'] } as any)
    check('资援：非法目标/点数不能凑 13 时应被拒（此处合法，返回不应带 error）',
        !zyRet || !('error' in (zyRet as any)), zyRet)
    check('资援：牌交给目标', receiver.hand.length === recvHand + 2 && mz.hand.length === 0,
        { recv: recvHand + '->' + receiver.hand.length, mine: mz.hand.length })
    check('资援：目标回复1点体力', receiver.hp === recvHp + 1, recvHp + '->' + receiver.hp)
}

console.log('[设变：翻面时询问移动装备]')
{
    const s = build(['xiahouyuan_jie', 'caocao', 'huatuo'], [], 8108)
    const xy = s.generals[0]
    s.turnSerial = 807
    s.pendingResponseQueue = []
    flipGeneral(s, xy, '测试翻面')
    check('设变：翻至背面时询问是否移动场上一张装备牌', !!findPending(s, 'xiahouyuan_shebian'), queue(s))
    s.pendingResponseQueue = []
    flipGeneral(s, xy, '翻回')
    check('设变：翻回正面不触发', !findPending(s, 'xiahouyuan_shebian'), queue(s))
}

console.log('[正朔：限定技，全场弃光手牌再各摸四张]')
{
    const s = build(['huanjie_shi', 'caocao', 'huatuo'], [], 8109)
    const hs = s.generals[0]
    s.turnSerial = 808
    s.activeGeneralIndex = 0
    s.turnPhase = 'action' as any
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 20 }, (_, i) => card('zs-d' + i, BasicCardName.DODGE, CardSuit.CLUB, (i % 9) + 1))
    s.discard = []
    for (const g of s.generals) g.hand = [card('zs-old-' + g.generalId, BasicCardName.PEACH, CardSuit.HEART, 3)]
    const discardBefore = s.discard.length
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'huanjie_shi_zhengshuo' } as any)
    check('正朔：所有角色手牌统一变成四张', s.generals.every(g => g.hand.length === 4),
        s.generals.map(g => g.hand.length))
    check('正朔：原手牌全部进弃牌堆', s.discard.length === discardBefore + 3, s.discard.length)
    check('正朔：限定技记录', (hs.usedLimitedSkills ?? []).includes('huanjie_shi_zhengshuo'), hs.usedLimitedSkills)
    const logBefore = s.log.length
    const again = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'huanjie_shi_zhengshuo' } as any)
    check('正朔：限定技不能发动第二次（不再产生任何结算日志）',
        s.log.length === logBefore && s.generals.every(g => g.hand.length === 4),
        { log: s.log.length - logBefore, again })
}

console.log('[伏间：准备阶段选择一名其他角色，观看 X 张手牌（X 为曹婴体力值）]')
{
    const s = build(['caoying', 'caocao', 'huatuo'], [], 8110)
    const cy = s.generals[0]
    s.turnSerial = 809
    s.pendingResponseQueue = []
    cy.hp = 3
    cy.hand = Array.from({ length: 5 }, (_, i) => card('fj-a' + i, BasicCardName.DODGE, CardSuit.HEART, 2))
    s.generals[1].hand = [card('fj-b1', BasicCardName.DODGE, CardSuit.SPADE, 3)]
    s.generals[2].hand = Array.from({ length: 3 }, (_, i) => card('fj-c' + i, BasicCardName.DODGE, CardSuit.CLUB, 4))
    const asked = maybeCaoyingFujianPrepare(s, cy)
    check('伏间：准备阶段进入发动询问', asked && s.pendingResponseQueue.some((p: any) => p.context?.skillId === 'caoying_fujian'), s.pendingResponseQueue.length)
    handleRespond(s, cy.playerId, { action: 'confirm' } as any)
    handleRespond(s, cy.playerId, { targetIndex: 1 } as any)
    check('伏间：选择手牌只有 1 张的目标 ⇒ 观看 1 张',
        (s.generals[1].revealedCardIds ?? []).length === 1,
        (s.generals[1].revealedCardIds ?? []).length)
    const s2 = build(['caoying', 'caocao', 'huatuo'], [], 8111)
    const cy2 = s2.generals[0]
    s2.turnSerial = 810
    cy2.hp = 2
    cy2.hand = Array.from({ length: 3 }, (_, i) => card('fj2-a' + i, BasicCardName.DODGE, CardSuit.HEART, 2))
    s2.generals[1].hand = Array.from({ length: 2 }, (_, i) => card('fj2-b' + i, BasicCardName.DODGE, CardSuit.SPADE, 3))
    s2.generals[2].hand = Array.from({ length: 4 }, (_, i) => card('fj2-c' + i, BasicCardName.DODGE, CardSuit.CLUB, 4))
    maybeCaoyingFujianPrepare(s2, cy2)
    handleRespond(s2, cy2.playerId, { action: 'confirm' } as any)
    handleRespond(s2, cy2.playerId, { targetIndex: 2 } as any)
    check('伏间：X 为曹婴体力值（2）且目标手牌足够 ⇒ 观看 2 张',
        (s2.generals[2].revealedCardIds ?? []).length === 2,
        (s2.generals[2].revealedCardIds ?? []).length)
}

console.log('[点虎：己方角色打“筹进”目标后摸牌，每回合两次]')
{
    const s = build(['huangquan', 'caocao', 'huatuo'], [], 8112)
    const hq = s.generals[0]
    const atk = s.generals[1]
    const tgt = s.generals[2]
    s.turnSerial = 900
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 10 }, (_, i) => card('dh-d' + i, BasicCardName.DODGE, CardSuit.CLUB, (i % 9) + 1))
    hq.dianhuTargetIndex = 2
    atk.faction = hq.faction
    tgt.hp = tgt.maxHp
    const before = hq.hand.length
    dealDamage(s, atk, tgt, 1)
    check('点虎：己方角色对“筹进”目标造成伤害后摸一张', hq.hand.length === before + 1,
        before + '->' + hq.hand.length)
    dealDamage(s, atk, tgt, 1)
    check('点虎：本回合第二次仍可摸', hq.hand.length === before + 2, before + '->' + hq.hand.length)
    dealDamage(s, atk, tgt, 1)
    check('点虎：每回合限两次，第三次不再摸', hq.hand.length === before + 2, before + '->' + hq.hand.length)
    s.turnSerial = 901
    tgt.hp = tgt.maxHp
    dealDamage(s, atk, tgt, 1)
    check('点虎：换回合后次数重置', hq.hand.length === before + 3, before + '->' + hq.hand.length)
}

console.log('[点虎：非己方造成伤害不触发]')
{
    const s = build(['huangquan', 'caocao', 'huatuo'], [], 8113)
    const hq = s.generals[0]
    const tgt = s.generals[2]
    s.turnSerial = 902
    s.deck = Array.from({ length: 6 }, (_, i) => card('dh2-d' + i, BasicCardName.DODGE, CardSuit.CLUB, (i % 9) + 1))
    hq.dianhuTargetIndex = 2
    const enemy = s.generals[1]
    enemy.faction = ((hq.faction as string) === 'WARM' ? 'COOL' : 'WARM') as any
    const before = hq.hand.length
    dealDamage(s, enemy, tgt, 1)
    check('点虎：敌方角色造成伤害不摸牌', hq.hand.length === before, before + '->' + hq.hand.length)
}

console.log('[据守：弃牌换护甲，装备牌改为使用]')
{
    const s = build(['caoren_mou', 'caocao', 'huatuo'], [], 8114)
    const cm = s.generals[0]
    s.turnSerial = 903
    s.activeGeneralIndex = 0
    s.turnPhase = 'action' as any
    s.pendingResponseQueue = []
    s.discard = []
    cm.hand = [
        card('js-basic', BasicCardName.DODGE, CardSuit.HEART, 4),
        card('js-equip', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2, CardCategory.EQUIPMENT,
            { equipSlot: EquipSlot.ARMOR }),
    ]
    applyCaorenMouJushouCards(s, cm, ['js-basic', 'js-equip'])
    check('据守：弃置基本牌进弃牌堆', s.discard.some(c => c.id === 'js-basic') && cm.hand.length === 0,
        { discard: s.discard.map(c => c.id), hand: cm.hand.length })
    check('据守：弃置的装备牌改为使用（进装备区而不是弃牌堆）',
        cm.equip.armor?.id === 'js-equip' && !s.discard.some(c => c.id === 'js-equip'),
        cm.equip.armor?.id)
    check('据守：弃几张就得几点护甲', (cm.armorPoints ?? 0) === 2, cm.armorPoints)
}

console.log('[据守：正面朝上才能发动，发动后翻面]')
{
    const s = build(['caoren_mou', 'caocao', 'huatuo'], [], 8115)
    const cm = s.generals[0]
    s.turnSerial = 904
    s.activeGeneralIndex = 0
    s.turnPhase = 'action' as any
    s.pendingResponseQueue = []
    cm.hand = [card('js2-a', BasicCardName.DODGE, CardSuit.HEART, 4)]
    cm.flipped = true
    const flippedRet = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'caoren_mou_jushou' } as any)
    check('据守：背面朝上时不能发动', !!(flippedRet as any)?.error, flippedRet)
    cm.flipped = false
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'caoren_mou_jushou' } as any)
    check('据守：发动后翻面并进入选牌询问',
        !!(cm as any).flipped && (!!findPending(s, 'caoren_mou_jushou') || queue(s).length > 0),
        { flipped: (cm as any).flipped, q: queue(s) })
}

console.log('[复难：交换牌，并把原牌封到本回合结束]')
{
    const s = build(['xuezong', 'caocao', 'huatuo'], [], 8116)
    const xz = s.generals[0]
    const other = s.generals[1]
    s.turnSerial = 905
    s.pendingResponseQueue = []
    const orig = card('fn-orig', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    const resp = card('fn-resp', BasicCardName.DODGE, CardSuit.HEART, 2)
    s.discard = [orig, resp]
    other.hand = []
    xz.hand = []
    xz.funanLastCard = orig
    xz.funanLastCardTurn = 905
    resolveFunan(s, xz, 1, 'fn-resp')
    check('复难：响应者获得薛综使用的牌', other.hand.some(c => c.id === 'fn-orig'), other.hand.map(c => c.id))
    check('复难：薛综获得响应牌', xz.hand.some(c => c.id === 'fn-resp'), xz.hand.map(c => c.id))
    check('复难：两张牌都离开弃牌堆', s.discard.length === 0, s.discard.map(c => c.id))
    check('复难：原牌被封，本回合不能使用或打出',
        !!(other.funanSealedCards ?? []).includes('fn-orig') && other.funanSealedTurn === 905, other.funanSealedCards)
    check('复难：结算后清空“最近使用”记录', !xz.funanLastCard)
    other.playerId = HUMAN_PLAYER_ID
    s.activeGeneralIndex = 1
    s.turnPhase = 'action' as any
    const blocked = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'fn-orig', targetIndices: [2] } as any)
    check('复难：被封的牌本回合确实用不出去',
        !!(blocked as any)?.error && String((blocked as any).error).includes('复难'), blocked)
}

console.log('[复难·强化版：可以只获得响应牌而不回赠原牌]')
{
    const s = build(['xuezong', 'caocao', 'huatuo'], [], 8119)
    const xz = s.generals[0]
    const other = s.generals[1]
    s.turnSerial = 908
    s.pendingResponseQueue = []
    const orig = card('fn2-orig', BasicCardName.ATTACK, CardSuit.SPADE, 8)
    const resp = card('fn2-resp', BasicCardName.DODGE, CardSuit.HEART, 3)
    s.discard = [orig, resp]
    other.hand = []
    xz.hand = []
    xz.funanLastCard = orig
    xz.funanLastCardTurn = 908
    xz.funanUpgraded = true
    resolveFunan(s, xz, 1, 'fn2-resp', false)
    check('复难强化版：薛综获得响应牌', xz.hand.some(c => c.id === 'fn2-resp'), xz.hand.map(c => c.id))
    check('复难强化版：不令对方获得原牌',
        !other.hand.some(c => c.id === 'fn2-orig') && s.discard.some(c => c.id === 'fn2-orig'),
        { hand: other.hand.map(c => c.id), discard: s.discard.map(c => c.id) })
}

console.log('[复难·强化版：先获得响应牌，再独立确认是否回赠原牌]')
{
    const s = build(['xuezong', 'caocao', 'huatuo'], [], 8120)
    const xz = s.generals[0]
    const other = s.generals[1]
    s.turnSerial = 909
    const orig = card('fn3-orig', BasicCardName.ATTACK, CardSuit.SPADE, 9)
    const resp = card('fn3-resp', BasicCardName.DODGE, CardSuit.HEART, 4)
    s.discard = [orig, resp]
    xz.hand = []
    other.hand = []
    xz.funanUpgraded = true
    xz.funanLastCard = orig
    xz.funanLastCardTurn = 909
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 0,
        context: {
            skillId: 'xuezong_funan', skillName: '复难',
            xuezong_funan_responderIndex: 1,
            xuezong_funan_responseCardId: 'fn3-resp',
            xuezong_funan_upgraded: true,
        },
    }]
    handleRespond(s, xz.playerId, { action: 'confirm' } as any)
    check('复难强化版：第一步确认后先获得响应牌，不直接回赠原牌',
        xz.hand.some(c => c.id === 'fn3-resp')
        && !other.hand.some(c => c.id === 'fn3-orig')
        && s.discard.some(c => c.id === 'fn3-orig'),
        { xz: xz.hand.map(c => c.id), other: other.hand.map(c => c.id), discard: s.discard.map(c => c.id) })
    check('复难强化版：弹出独立的“是否令其获得原牌”确认窗口',
        s.pendingResponseQueue.some(p => (p.context as any)?.skillId === 'xuezong_funan_give'),
        s.pendingResponseQueue.map(p => (p.context as any)?.skillId))
    handleRespond(s, xz.playerId, { action: 'decline' } as any)
    check('复难强化版：第二步放弃后对方不获得原牌，原牌留在弃牌堆',
        !other.hand.some(c => c.id === 'fn3-orig')
        && s.discard.some(c => c.id === 'fn3-orig')
        && !xz.funanLastCard,
        { other: other.hand.map(c => c.id), discard: s.discard.map(c => c.id) })

    const s2 = build(['xuezong', 'caocao', 'huatuo'], [], 8121)
    const xz2 = s2.generals[0]
    const other2 = s2.generals[1]
    s2.turnSerial = 910
    const orig2 = card('fn4-orig', BasicCardName.ATTACK, CardSuit.SPADE, 10)
    const resp2 = card('fn4-resp', BasicCardName.DODGE, CardSuit.HEART, 5)
    s2.discard = [orig2, resp2]
    xz2.hand = []
    other2.hand = []
    xz2.funanUpgraded = true
    xz2.funanLastCard = orig2
    xz2.funanLastCardTurn = 910
    s2.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 0,
        context: {
            skillId: 'xuezong_funan', skillName: '复难',
            xuezong_funan_responderIndex: 1,
            xuezong_funan_responseCardId: 'fn4-resp',
            xuezong_funan_upgraded: true,
        },
    }]
    handleRespond(s2, xz2.playerId, { action: 'confirm' } as any)
    handleRespond(s2, xz2.playerId, { action: 'confirm' } as any)
    check('复难强化版：第二步确认后对方获得原牌并被封到本回合结束',
        other2.hand.some(c => c.id === 'fn4-orig')
        && !s2.discard.some(c => c.id === 'fn4-orig')
        && (other2.funanSealedCards ?? []).includes('fn4-orig')
        && other2.funanSealedTurn === 910,
        { other: other2.hand.map(c => c.id), sealed: other2.funanSealedCards, turn: other2.funanSealedTurn })
}

console.log('[复难：只保留薛综最近使用的一张牌]')
{
    const s = build(['xuezong', 'caocao', 'huatuo'], [], 8117)
    const xz = s.generals[0]
    const other = s.generals[1]
    s.turnSerial = 906
    s.turnPhase = 'action' as any
    s.activeGeneralIndex = 0
    s.pendingResponseQueue = []
    s.discard = []
    xz.hand = [card('fn-use', BasicCardName.ATTACK, CardSuit.SPADE, 9)]
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'fn-use', targetIndices: [1] } as any)
    check('复难：自己使用牌后记为“最近使用的牌”',
        xz.funanLastCard?.id === 'fn-use' && xz.funanLastCardTurn === 906,
        { card: xz.funanLastCard?.id, turn: xz.funanLastCardTurn })
    s.pendingResponseQueue = []
    s.activeGeneralIndex = 1
    other.hand = [card('fn-other', BasicCardName.ATTACK, CardSuit.CLUB, 3)]
    handleUseCard(s, other.playerId, { cardId: 'fn-other', targetIndices: [2] } as any)
    check('复难：其他角色使用牌后，旧的“最近使用”记录被清掉', !xz.funanLastCard, xz.funanLastCard?.id)
}

console.log('[极奢①：摸一张牌，本回合手牌上限 -1]')
{
    const s = build(['cenhun', 'caocao', 'huatuo'], [], 8118)
    const ch = s.generals[0]
    s.turnSerial = 907
    s.turnPhase = 'action' as any
    s.activeGeneralIndex = 0
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 8 }, (_, i) => card('js-d' + i, BasicCardName.DODGE, CardSuit.CLUB, (i % 9) + 1))
    ch.hand = [card('js-h1', BasicCardName.PEACH, CardSuit.HEART, 3)]
    const limitBefore = getHandLimit(ch)
    const drew = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'cenhun_jishe' } as any)
    check('极奢：发动后摸一张牌', !(drew as any)?.error && ch.hand.length === 2, { err: (drew as any)?.error, hand: ch.hand.length })
    check('极奢：本回合手牌上限 -1', getHandLimit(ch) === limitBefore - 1, limitBefore + '->' + getHandLimit(ch))
    check('极奢：记录发动次数', ch.jisheCount === 1, ch.jisheCount)
    ch.handLimitDelta = -(ch.maxHp + 5)
    const denied = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'cenhun_jishe' } as any)
    check('极奢：手牌上限不大于 0 时不能发动',
        !!(denied as any)?.error && String((denied as any).error).includes('手牌上限'), denied)
}

console.log('[极奢②：结束阶段没有手牌时横置至多 X 名角色]')
{
    const s = build(['cenhun', 'caocao', 'huatuo'], [], 8119)
    const ch = s.generals[0]
    s.turnSerial = 908
    s.pendingResponseQueue = []
    ch.hand = []
    ch.hp = 2
    runEndPhaseSkills(s, ch)
    const ask = findPending(s, 'cenhun_jishe_end')
    check('极奢②：没有手牌时结束阶段询问横置目标', !!ask, queue(s))
    check('极奢②：可选人数取体力值与候选的较小者',
        ((ask?.context as any)?.maxPicks ?? -1) === 2, (ask?.context as any)?.maxPicks)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', targetIndices: [1, 2] } as any)
    check('极奢②：选中的角色被横置', s.generals[1].chained === true && s.generals[2].chained === true,
        [s.generals[1].chained, s.generals[2].chained])
}

console.log('[极奢②：有手牌时不询问]')
{
    const s = build(['cenhun', 'caocao', 'huatuo'], [], 8120)
    const ch = s.generals[0]
    s.turnSerial = 909
    s.pendingResponseQueue = []
    ch.hand = [card('js2-h', BasicCardName.PEACH, CardSuit.HEART, 3)]
    runEndPhaseSkills(s, ch)
    check('极奢②：手里还有牌则不询问', !findPending(s, 'cenhun_jishe_end'), queue(s))
}

console.log('[丰积：手牌数不少于上回合结束就摸两张、手牌上限等于体力上限]')
{
    const s = build(['chendeng', 'caocao', 'huatuo'], [], 8121)
    const cd = s.generals[0]
    s.turnSerial = 910
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 8 }, (_, i) => card('fj-d' + i, BasicCardName.DODGE, CardSuit.CLUB, (i % 9) + 1))
    cd.fengjiHandCount = 2
    cd.hand = [
        card('fj-a', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('fj-b', BasicCardName.PEACH, CardSuit.HEART, 4),
    ]
    cd.handLimitOverride = undefined
    maybeChendengFengjiStart(s, cd)
    check('丰积：手牌数达标摸两张', cd.hand.length === 4, cd.hand.length)
    check('丰积：本回合手牌上限等于体力上限', cd.handLimitOverride === cd.maxHp, cd.handLimitOverride)
    const s2 = build(['chendeng', 'caocao', 'huatuo'], [], 8122)
    const cd2 = s2.generals[0]
    s2.turnSerial = 911
    s2.deck = Array.from({ length: 8 }, (_, i) => card('fj2-d' + i, BasicCardName.DODGE, CardSuit.CLUB, (i % 9) + 1))
    cd2.fengjiHandCount = 5
    cd2.hand = [card('fj-c', BasicCardName.PEACH, CardSuit.HEART, 3)]
    maybeChendengFengjiStart(s2, cd2)
    check('丰积：手牌数少于上回合结束时（1<5）不摸牌', cd2.hand.length === 1, cd2.hand.length)
    cd2.hand = [1, 2, 3].map(i => card('fj-e' + i, BasicCardName.PEACH, CardSuit.HEART, i))
    maybeChendengFengjiEnd(s2, cd2)
    check('丰积：结束阶段记下当时的手牌数', cd2.fengjiHandCount === 3, cd2.fengjiHandCount)
}

console.log('[贲育①：手牌少于伤害来源时摸至 X 张，至多五张]')
{
    const s = build(['chengyu', 'caocao', 'huatuo'], [], 8123)
    const cy = s.generals[0]
    const atk = s.generals[1]
    s.turnSerial = 912
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 10 }, (_, i) => card('by-d' + i, BasicCardName.DODGE, CardSuit.CLUB, (i % 9) + 1))
    atk.hand = Array.from({ length: 7 }, (_, i) => card('by-a' + i, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    cy.hand = [card('by-c', BasicCardName.PEACH, CardSuit.HEART, 2)]
    cy.hp = cy.maxHp
    check('贲育：程昱拥有贲育技能', generalHasSkill(cy, 'chengyu_benyu'))
    dealDamage(s, atk, cy, 1)
    const ask = findPending(s, 'chengyu_benyu_draw')
    check('贲育：手牌数小于伤害来源时询问摸牌', !!ask, queue(s))
    check('贲育：X 取伤害来源的手牌数',
        (ask?.context as any)?.chengyu_benyu_attackerHandCount === 7, (ask?.context as any)?.chengyu_benyu_attackerHandCount)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('贲育：摸牌至多摸至 5 张（1→5）', cy.hand.length === 5, cy.hand.length)
}

console.log('[贲育②：手牌多于伤害来源时将手牌数调整至 X（弃 X+1 张中的差额）并造成 1 点伤害]')
{
    const s = build(['chengyu', 'caocao', 'huatuo'], [], 8124)
    const cy = s.generals[0]
    const atk = s.generals[1]
    s.turnSerial = 913
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 10 }, (_, i) => card('by2-d' + i, BasicCardName.DODGE, CardSuit.CLUB, (i % 9) + 1))
    atk.hand = [card('by2-a', BasicCardName.DODGE, CardSuit.HEART, 1)]
    cy.hand = Array.from({ length: 4 }, (_, i) => card('by2-h' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    cy.hp = cy.maxHp
    atk.hp = atk.maxHp
    dealDamage(s, atk, cy, 1)
    check('贲育：手牌数大于伤害来源时询问弃牌', !!findPending(s, 'chengyu_benyu_discard'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    const pick = (s.pendingResponseQueue as any[]).find(p => String(p.type).includes('pick_card')) as any
    check('贲育：需弃置手牌数-X 张（4-1=3）', (pick?.context as any)?.count === 3,
        JSON.stringify(pick?.context ?? s.pendingResponseQueue))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['by2-h0'] } as any)
    check('贲育：弃不够差额不结算、也不造成伤害',
        cy.hand.length === 4 && atk.hp === atk.maxHp, { hand: cy.hand.length, hp: atk.hp })
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['by2-h0', 'by2-h1', 'by2-h2'] } as any)
    check('贲育：弃够差额后手牌数调至 X 并对伤害来源造成 1 点伤害',
        cy.hand.length === 1 && atk.hp === atk.maxHp - 1, { hand: cy.hand.length, hp: atk.hp })
}

console.log('[慎断：黑色非锦囊牌被弃置后可当兵粮寸断]')
{
    const s = build(['hanhaoshihuan', 'caocao', 'huatuo'], [], 8125)
    const hh = s.generals[0]
    s.turnSerial = 914
    s.pendingResponseQueue = []
    const black = card('sd-black', BasicCardName.DODGE, CardSuit.SPADE, 5)
    s.discard = [black]
    markCentralCard(s, black)
    triggerShenduan(s, hh, [black])
    check('慎断：黑色基本牌被弃置后询问', !!findPending(s, 'hanhaoshihuan_shenduan'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('慎断：确认后进入选目标', !!findPending(s, 'hanhaoshihuan_shenduan'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 1 } as any)
    const placed = s.generals[1].judgeZone.find(c => c.id === 'sd-black')
    check('慎断：牌离开弃牌堆并进入目标判定区',
        !s.discard.some(c => c.id === 'sd-black') && !!placed,
        { discard: s.discard.map(c => c.id), judge: s.generals[1].judgeZone.map(c => c.id) })
    check('慎断：判定区里的牌被视为【兵粮寸断】', placed?.name === TrickCardName.SUPPLY_SHORTAGE, placed?.name)
    const red = card('sd-red', BasicCardName.DODGE, CardSuit.HEART, 6)
    s.pendingResponseQueue = []
    triggerShenduan(s, hh, [red])
    check('慎断：红色牌不询问', !findPending(s, 'hanhaoshihuan_shenduan'), queue(s))
    const trick = card('sd-trick', TrickCardName.DUEL, CardSuit.CLUB, 7, CardCategory.TRICK)
    triggerShenduan(s, hh, [trick])
    check('慎断：黑色锦囊牌不询问', !findPending(s, 'hanhaoshihuan_shenduan'), queue(s))
}

console.log('[勇略：判定区有牌才问，范围内摸牌、范围外视为出杀]')
{
    const s = build(['hanhaoshihuan', 'caocao', 'huatuo', 'guanyu', 'zhangfei'], [], 8126)
    const hh = s.generals[0]
    const near = s.generals[1]
    const far = s.generals[3]
    s.turnSerial = 915
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 10 }, (_, i) => card('yl-d' + i, BasicCardName.DODGE, CardSuit.CLUB, (i % 9) + 1))
    check('勇略：目标判定区为空不询问', triggerYonglueQueue(s, near) === false, queue(s))
    near.judgeZone = [card('yl-a', BasicCardName.DODGE, CardSuit.SPADE, 3)]
    check('勇略：判定区有牌才询问',
        triggerYonglueQueue(s, near) === true && !!findPending(s, 'hanhaoshihuan_yonglue'), queue(s))
    s.pendingResponseQueue = []
    const h0 = hh.hand.length
    resolveYonglueAttack(s, 0, 1)
    check('勇略：目标在攻击范围内则摸一张', hh.hand.length === h0 + 1, h0 + '->' + hh.hand.length)
    check('勇略：先把判定区那张牌弃置掉',
        near.judgeZone.length === 0 && s.discard.some(c => c.id === 'yl-a'),
        { judge: near.judgeZone.length, discard: s.discard.map(c => c.id) })
    far.judgeZone = [card('yl-b', BasicCardName.DODGE, CardSuit.SPADE, 4)]
    s.pendingResponseQueue = []
    const h1 = hh.hand.length
    resolveYonglueAttack(s, 0, 3)
    check('勇略：不在攻击范围内则不摸牌', hh.hand.length === h1, h1 + '->' + hh.hand.length)
    check('勇略：不在攻击范围内则视为对其使用一张【杀】',
        (s.pendingResponseQueue as any[]).some(p => String(p.type).toLowerCase().includes('dodge')), queue(s))
}

console.log('[惴恐①：拼点赢 → 对方本回合只能指定自己为目标]')
{
    const s = build(['fuhuanghou_jie', 'caocao', 'huatuo'], [], 8127)
    const fh = s.generals[0]
    const opp = s.generals[1]
    s.turnSerial = 916
    s.activeGeneralIndex = 1
    s.pendingResponseQueue = []
    s.discard = []
    fh.hand = [card('zk-a', BasicCardName.DODGE, CardSuit.SPADE, 12)]
    opp.hand = [
        card('zk-b', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('zk-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ]
    pindianStart(s, fh, opp, 'fuhuanghou_zhuikong', '惴恐')
    check('惴恐：确认后进入拼点选牌', !!findPending(s, 'pindian'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['zk-a'] } as any)
    handleRespond(s, opp.playerId, { cardIds: ['zk-b'] } as any)
    check('惴恐：赢了 → 对方本回合使用牌只能指定自己',
        opp.useOnlySelfTurn === s.turnSerial, opp.useOnlySelfTurn)
    check('惴恐：两张拼点牌都进弃牌堆', s.discard.length === 2, s.discard.map(c => c.id))
    opp.playerId = HUMAN_PLAYER_ID
    s.activeGeneralIndex = 1
    s.turnPhase = 'action' as any
    const denied = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'zk-slash', targetIndices: [0] } as any)
    check('惴恐：对方指向他人的牌被整张拒绝',
        !!(denied as any)?.error && String((denied as any).error).includes('惴恐'), denied)
}

console.log('[惴恐②：拼点没赢 → 获得对方的拼点牌，不产生【杀】]')
{
    const s = build(['fuhuanghou_jie', 'caocao', 'huatuo'], [], 8128)
    const fh = s.generals[0]
    const opp = s.generals[1]
    s.turnSerial = 917
    s.activeGeneralIndex = 1
    s.pendingResponseQueue = []
    s.discard = []
    fh.hand = [
        card('zk2-a', BasicCardName.DODGE, CardSuit.CLUB, 2),
        card('zk2-keep', BasicCardName.PEACH, CardSuit.HEART, 8),
    ]
    opp.hand = [card('zk2-b', BasicCardName.DODGE, CardSuit.HEART, 13)]
    opp.hp = opp.maxHp
    pindianStart(s, fh, opp, 'fuhuanghou_zhuikong', '惴恐')
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['zk2-a'] } as any)
    handleRespond(s, opp.playerId, { cardIds: ['zk2-b'] } as any)
    check('惴恐：没赢 → 获得对方拼点的牌', fh.hand.some(c => c.id === 'zk2-b'), fh.hand.map(c => c.id))
    check('惴恐：获得的牌不再留在弃牌堆', !s.discard.some(c => c.id === 'zk2-b'), s.discard.map(c => c.id))
    check('惴恐：没赢时不加“只能指定自己”的限制', opp.useOnlySelfTurn !== s.turnSerial, opp.useOnlySelfTurn)
    check('惴恐：没赢时不视为使用【杀】',
        !(s.pendingResponseQueue as any[]).some(p => String(p.type).toLowerCase().includes('dodge')), queue(s))
}

console.log('[盗书：花色相同则造成伤害且视为未发动过]')
{
    const s = build(['jianggan', 'caocao', 'huatuo'], [], 8129)
    const jg = s.generals[0]
    const t = s.generals[1]
    s.turnSerial = 918
    s.turnPhase = 'action' as any
    s.activeGeneralIndex = 0
    s.pendingResponseQueue = []
    s.discard = []
    jg.hand = [card('ds-a', BasicCardName.PEACH, CardSuit.HEART, 5)]
    t.hand = [card('ds-b', BasicCardName.PEACH, CardSuit.SPADE, 6)]
    t.hp = t.maxHp
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'jianggan_daoshu' } as any)
    check('盗书：先询问花色',
        (s.pendingResponseQueue as any[]).some(p => p.context?.skillId === 'jianggan_daoshu_suit'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: String(CardSuit.SPADE) } as any)
    check('盗书：选完花色进入选目标',
        (s.pendingResponseQueue as any[]).some(p => String(p.type).includes('choose_target')), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 1 } as any)
    check('盗书：获得目标的一张手牌', jg.hand.some(c => c.id === 'ds-b') && t.hand.length === 0,
        { jg: jg.hand.map(c => c.id), t: t.hand.length })
    check('盗书：花色相同 → 对其造成 1 点伤害', t.hp === t.maxHp - 1, t.hp)
    t.hand.push(card('ds-b2', BasicCardName.DODGE, CardSuit.CLUB, 8))
    const again = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'jianggan_daoshu' } as any)
    check('盗书：花色相同视为未发动过，本阶段还能再发动', !(again as any)?.error, again)
}

console.log('[盗书：花色不同则要交给对方一张其他花色的手牌]')
{
    const s = build(['jianggan', 'caocao', 'huatuo'], [], 8130)
    const jg = s.generals[0]
    const t = s.generals[1]
    s.turnSerial = 922
    s.turnPhase = 'action' as any
    s.activeGeneralIndex = 0
    s.pendingResponseQueue = []
    s.discard = []
    jg.hand = [
        card('ds2-mine', BasicCardName.PEACH, CardSuit.HEART, 5),
        card('ds2-give', BasicCardName.DODGE, CardSuit.DIAMOND, 7),
    ]
    t.hand = [card('ds2-their', BasicCardName.PEACH, CardSuit.CLUB, 6)]
    t.hp = t.maxHp
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'jianggan_daoshu' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: String(CardSuit.SPADE) } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 1 } as any)
    check('盗书：花色不同不造成伤害', t.hp === t.maxHp, t.hp)
    check('盗书：花色不同 → 进入交牌询问', !!findPending(s, 'jianggan_daoshu_give'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['ds2-give'] } as any)
    check('盗书：交给对方一张其他花色的手牌', t.hand.some(c => c.id === 'ds2-give'), t.hand.map(c => c.id))
    const again = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'jianggan_daoshu' } as any)
    check('盗书：花色不同时已记为本阶段发动过',
        !!(again as any)?.error && String((again as any).error).includes('已发动过'), again)
}

console.log('[伪诚：手牌被他人获得后，手牌数小于体力值可摸一张]')
{
    const s = build(['jianggan', 'caocao', 'huatuo'], [], 8131)
    const jg = s.generals[0]
    const other = s.generals[1]
    s.turnSerial = 923
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 8 }, (_, i) => card('wc-d' + i, BasicCardName.DODGE, CardSuit.CLUB, (i % 9) + 1))
    jg.hp = 4
    jg.hand = [
        card('wc-a', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('wc-b', BasicCardName.PEACH, CardSuit.HEART, 4),
    ]
    other.hand = []
    noteGainedHandCards(s)
    const moved = jg.hand.pop()!
    other.hand.push(moved)
    noteGainedHandCards(s)
    check('伪诚：手牌被其他角色获得后询问', !!findPending(s, 'jianggan_weicheng'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('伪诚：确认后摸一张', jg.hand.length === 2, jg.hand.length)
    const s2 = build(['jianggan', 'caocao', 'huatuo'], [], 8132)
    const jg2 = s2.generals[0]
    const other2 = s2.generals[1]
    s2.turnSerial = 924
    s2.pendingResponseQueue = []
    s2.deck = Array.from({ length: 8 }, (_, i) => card('wc2-d' + i, BasicCardName.DODGE, CardSuit.CLUB, (i % 9) + 1))
    jg2.hp = 2
    jg2.hand = [
        card('wc2-a', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('wc2-b', BasicCardName.PEACH, CardSuit.HEART, 4),
        card('wc2-c', BasicCardName.PEACH, CardSuit.HEART, 5),
    ]
    other2.hand = []
    noteGainedHandCards(s2)
    other2.hand.push(jg2.hand.pop()!)
    noteGainedHandCards(s2)
    check('伪诚：手牌数不小于体力值时不询问', !findPending(s2, 'jianggan_weicheng'), queue(s2))
}

console.log('[急辩：拼点时摸至多三张，每摸一张点数 -1]')
{
    const s = build(['jianggan_mou', 'caocao', 'huatuo'], [], 8133)
    const jg = s.generals[0]
    const opp = s.generals[1]
    s.turnSerial = 925
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 8 }, (_, i) => card('jb-d' + i, BasicCardName.DODGE, CardSuit.CLUB, (i % 9) + 1))
    jg.hand = [card('jb-a', BasicCardName.DODGE, CardSuit.SPADE, 9)]
    opp.hand = [card('jb-b', BasicCardName.DODGE, CardSuit.HEART, 7)]
    pindianStart(s, jg, opp, 'check_jibian', '急辩校验')
    const ask = (s.pendingResponseQueue as any[]).find(p => p.context?.skillId === 'jianggan_mou_jibian') as any
    check('急辩：拼点开始时询问', !!ask, queue(s))
    check('急辩：选项为摸 1~3 张',
        (ask?.context?.options ?? []).filter((o: any) => o.action !== 'decline').length === 3,
        ask?.context?.options?.length)
    const handBefore = jg.hand.length
    handleRespond(s, HUMAN_PLAYER_ID, { action: '3' } as any)
    check('急辩：摸三张', jg.hand.length === handBefore + 3, handBefore + '->' + jg.hand.length)
    check('急辩：本次拼点减值记为 3', (s.pindian?.extra as any)?.jibianReduceInitiator === 3,
        (s.pindian?.extra as any)?.jibianReduceInitiator)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['jb-a'] } as any)
    handleRespond(s, opp.playerId, { cardIds: ['jb-b'] } as any)
    check('急辩：9 点减 3 后比不过 7 点',
        s.log.some((l: any) => l.text.includes('6 vs 7')), s.log.slice(-3).map((l: any) => l.text))
}

console.log('[明访①：展示的手牌仍在手牌中时，其受到的伤害 +1]')
{
    const s = build(['jianggan_mou', 'caocao', 'huatuo'], [], 8134)
    const jg = s.generals[0]
    const t = s.generals[1]
    s.turnSerial = 926
    s.pendingResponseQueue = []
    jg.hand = [card('mf-a', BasicCardName.DODGE, CardSuit.HEART, 8)]
    t.hand = [card('mf-show', BasicCardName.PEACH, CardSuit.SPADE, 4)]
    t.hp = t.maxHp
    check('明访①：回合开始询问展示者', maybeMingfangTurnStart(s, jg) === true, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 1 } as any)
    handleRespond(s, t.playerId, { cardIds: ['mf-show'] } as any)
    check('明访①：记录被展示的牌', ((t as any).mingfangCardIds ?? []).includes('mf-show'),
        (t as any).mingfangCardIds)
    const hpBefore = t.hp
    dealDamage(s, jg, t, 1)
    check('明访①：展示牌还在手牌里 → 伤害 +1（1 点打 2 点）', t.hp === hpBefore - 2, hpBefore + '->' + t.hp)
}

console.log('[明访②：拼点赢则造成 1 点伤害并可在结束阶段再拼一次]')
{
    const s = build(['jianggan_mou', 'caocao', 'huatuo'], [], 8135)
    const jg = s.generals[0]
    const opp = s.generals[1]
    s.turnSerial = 927
    s.pendingResponseQueue = []
    jg.hand = [card('mf2-a', BasicCardName.DODGE, CardSuit.SPADE, 11)]
    opp.hand = [card('mf2-b', BasicCardName.DODGE, CardSuit.HEART, 5)]
    opp.hp = opp.maxHp
    check('明访②：出牌阶段开始询问拼点对象', maybeMingfangAction(s, jg) === true, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 1 } as any)
    if (findPending(s, 'jianggan_mou_jibian')) handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['mf2-a'] } as any)
    handleRespond(s, opp.playerId, { cardIds: ['mf2-b'] } as any)
    check('明访②：拼点赢 → 对其造成 1 点伤害', opp.hp === opp.maxHp - 1, opp.hp)
    check('明访②：赢后记下“结束阶段可再次拼点”', (jg as any).mingfangExtraPindian === true,
        (jg as any).mingfangExtraPindian)
}

console.log('[谏征：取消此【杀】的所有目标，非黑色则自己顶上]')
{
    const s = build(['qinmi', 'caocao', 'huatuo'], [], 8140)
    const qm = s.generals[0]
    const atk = s.generals[1]
    const t = s.generals[2]
    s.pendingResponseQueue = []
    s.turnSerial = 940
    s.deck = []
    s.activeGeneralIndex = 1
    s.turnPhase = TurnPhase.ACTION
    qm.hand = [card('jz-a', BasicCardName.PEACH, CardSuit.HEART, 5)]
    atk.hand = [card('jz-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'jz-slash', targetIndices: [2] } as any)
    check('谏征：其他角色用【杀】指定目标时询问',
        (s.pendingResponseQueue as any[]).some(p => p.context?.skillId === 'qinmi_jianzheng'), queue(s))
    check('谏征：此时目标还在等着出【闪】',
        (s.pendingResponseQueue as any[]).some(p => p.type === ResponseType.DODGE && p.targetGeneralIndex === 2), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('谏征：确认后进入「置于牌堆顶」选牌',
        (s.pendingResponseQueue as any[]).some(p => p.context?.skillId === 'qinmi_jianzheng'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['jz-a'] } as any)
    check('谏征：手牌被置于牌堆顶', s.deck[0]?.id === 'jz-a',
        { top2: s.deck.slice(0, 2).map(c => c.id), hand: qm.hand.map(c => c.id), log: s.log.slice(-6).map((l: any) => l.text) })
    check('谏征：取消此【杀】的所有目标（闪询问没了）',
        !(s.pendingResponseQueue as any[]).some(p => p.type === ResponseType.DODGE && p.targetGeneralIndex === 2), queue(s))
    check('谏征：黑色【杀】不回流到秦宓（没人需要出闪）',
        !(s.pendingResponseQueue as any[]).some(p => p.type === ResponseType.DODGE && p.targetGeneralIndex === 0), queue(s))
    atk.hand.push(card('jz-slash2', BasicCardName.ATTACK, CardSuit.CLUB, 8))
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'jz-slash2', targetIndices: [2] } as any)
    check('谏征：同一回合只问一次',
        !(s.pendingResponseQueue as any[]).some(p => p.context?.skillId === 'qinmi_jianzheng'), queue(s))
    void t
}

console.log('[谏征：红色【杀】被取消目标后，秦宓自己成为目标]')
{
    const s = build(['qinmi', 'caocao', 'huatuo'], [], 8141)
    const qm = s.generals[0]
    const atk = s.generals[1]
    s.pendingResponseQueue = []
    s.turnSerial = 941
    s.deck = []
    s.activeGeneralIndex = 1
    s.turnPhase = TurnPhase.ACTION
    qm.hand = [card('jz2-a', BasicCardName.PEACH, CardSuit.HEART, 5)]
    atk.hand = [card('jz2-slash', BasicCardName.ATTACK, CardSuit.HEART, 9)]
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'jz2-slash', targetIndices: [2] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['jz2-a'] } as any)
    check('谏征：红色【杀】改为指定秦宓（出现对秦宓的闪询问）',
        (s.pendingResponseQueue as any[]).some(p => p.type === ResponseType.DODGE && p.targetGeneralIndex === 0), queue(s))
    check('谏征：原目标不再需要出【闪】',
        !(s.pendingResponseQueue as any[]).some(p => p.type === ResponseType.DODGE && p.targetGeneralIndex === 2), queue(s))
}

console.log('[谏征：秦宓本身是目标、或不在攻击范围内时不询问]')
{
    const s = build(['qinmi', 'caocao', 'huatuo'], [], 8147)
    const qm = s.generals[0]
    const atk = s.generals[1]
    s.pendingResponseQueue = []
    s.turnSerial = 947
    s.deck = []
    s.activeGeneralIndex = 1
    s.turnPhase = TurnPhase.ACTION
    qm.hand = [card('jz3-a', BasicCardName.PEACH, CardSuit.HEART, 5)]
    atk.hand = [card('jz3-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'jz3-slash', targetIndices: [0] } as any)
    check('谏征：秦宓本身是此【杀】的目标时不询问',
        !(s.pendingResponseQueue as any[]).some(p => p.context?.skillId === 'qinmi_jianzheng'), queue(s))
    // 5 人环：秦宓(0) 与曹操(2) 距离 2，超出默认攻击范围
    const s2 = build(['qinmi', 'sunquan', 'caocao', 'huatuo', 'zhenji'], [], 8148)
    const qm2 = s2.generals[0]
    const atk2 = s2.generals[2]
    s2.pendingResponseQueue = []
    s2.turnSerial = 948
    s2.deck = []
    s2.activeGeneralIndex = 2
    s2.turnPhase = TurnPhase.ACTION
    qm2.hand = [card('jz4-a', BasicCardName.PEACH, CardSuit.HEART, 5)]
    atk2.hand = [card('jz4-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    handleUseCard(s2, HUMAN_PLAYER_ID, { cardId: 'jz4-slash', targetIndices: [3] } as any)
    check('谏征：不在其攻击范围内时不询问',
        !(s2.pendingResponseQueue as any[]).some(p => p.context?.skillId === 'qinmi_jianzheng'), queue(s2))
    void getAttackRange
}

console.log('[天辩①：拼点时可以选择改用牌堆顶的一张牌]')
{
    const s = build(['qinmi', 'caocao', 'huatuo'], [], 8142)
    const qm = s.generals[0]
    const op = s.generals[1]
    s.pendingResponseQueue = []
    s.turnSerial = 942
    s.deck = Array.from({ length: 6 }, (_, i) => card('tb-d' + i, BasicCardName.DODGE, CardSuit.CLUB, (i % 9) + 1))
    qm.hand = [card('tb-a', BasicCardName.PEACH, CardSuit.HEART, 3)]
    op.hand = [card('tb-b', BasicCardName.PEACH, CardSuit.SPADE, 9)]
    const deckLen = s.deck.length
    pindianStart(s, qm, op, 'check_tianbian', '天辩校验')
    check('天辩①：拼点开始时询问',
        (s.pendingResponseQueue as any[]).some(p => p.context?.skillId === 'qinmi_tianbian'), queue(s))
    check('天辩①：问的时候还没动牌堆', s.deck.length === deckLen, s.deck.length)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('天辩①：放弃后回到手牌选牌',
        (s.pendingResponseQueue as any[]).some(p => p.context?.skillId === 'pindian'), queue(s))
    check('天辩①：放弃后牌堆没被消耗', s.deck.length === deckLen, s.deck.length)
}

console.log('[天辩①：确认后直接用牌堆顶当拼点牌]')
{
    const s = build(['qinmi', 'caocao', 'huatuo'], [], 8143)
    const qm = s.generals[0]
    const op = s.generals[1]
    s.pendingResponseQueue = []
    s.turnSerial = 943
    s.deck = Array.from({ length: 6 }, (_, i) => card('tb2-d' + i, BasicCardName.DODGE, CardSuit.CLUB, (i % 9) + 1))
    qm.hand = [card('tb2-a', BasicCardName.PEACH, CardSuit.HEART, 3)]
    op.hand = [card('tb2-b', BasicCardName.PEACH, CardSuit.SPADE, 9)]
    const deckLen = s.deck.length
    const topId = s.deck[0].id
    pindianStart(s, qm, op, 'check_tianbian2', '天辩校验')
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('天辩①：确认后消耗一张牌堆顶', s.deck.length === deckLen - 1, s.deck.length)
    check('天辩①：拼点牌就是那张牌堆顶牌', (s.pindian as any)?.sunqian_shuomeng_firstCard?.id === topId,
        (s.pindian as any)?.sunqian_shuomeng_firstCard?.id)
    check('天辩①：跳过发起方选牌，直接轮到对方',
        (s.pendingResponseQueue as any[]).some(p => p.context?.pindianStage === 'opponent'), queue(s))
}

console.log('[天辩②：拼点牌为♥时点数视为K]')
{
    const s = build(['qinmi', 'caocao', 'huatuo'], [], 8144)
    const qm = s.generals[0]
    const op = s.generals[1]
    check('天辩②：秦宓的♥5 视为 13 点',
        tianbianValue(qm, card('tb-h', BasicCardName.PEACH, CardSuit.HEART, 5)) === 13,
        tianbianValue(qm, card('tb-h', BasicCardName.PEACH, CardSuit.HEART, 5)))
    check('天辩②：非♥牌仍按原点数',
        tianbianValue(qm, card('tb-s', BasicCardName.PEACH, CardSuit.SPADE, 5)) === 5)
    check('天辩②：没有天辩的角色按原点数',
        tianbianValue(op, card('tb-h2', BasicCardName.PEACH, CardSuit.HEART, 5)) === 5)
    s.pendingResponseQueue = []
    s.turnSerial = 944
    s.deck = []
    qm.hand = [card('tb-h3', BasicCardName.PEACH, CardSuit.HEART, 5)]
    op.hand = [card('tb-q', BasicCardName.DODGE, CardSuit.SPADE, 12)]
    pindianStart(s, qm, op, 'check_tianbian3', '天辩点数')
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['tb-h3'] } as any)
    handleRespond(s, op.playerId, { cardIds: ['tb-q'] } as any)
    check('天辩②：♥5 按 13 点算（K），压过 12 点（Q）',
        s.log.some((l: any) => l.text.includes('K vs Q，赢')),
        s.log.slice(-3).map((l: any) => l.text))
}

console.log('[专对①：秦宓用【杀】指定目标后拼点，赢了对方不能出【闪】]')
{
    const s = build(['qinmi', 'caocao', 'huatuo'], [], 8145)
    const qm = s.generals[0]
    const op = s.generals[1]
    s.pendingResponseQueue = []
    s.turnSerial = 945
    s.deck = []
    s.activeGeneralIndex = 0
    s.turnPhase = TurnPhase.ACTION
    qm.hand = [
        card('qz-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('qz-big', BasicCardName.PEACH, CardSuit.HEART, 10),
    ]
    op.hand = [card('qz-small', BasicCardName.DODGE, CardSuit.CLUB, 3)]
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'qz-slash', targetIndices: [1] } as any)
    check('专对①：用【杀】指定目标后询问',
        (s.pendingResponseQueue as any[]).some(p => p.context?.skillId === 'qinmi_zhuandui_atk'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('专对①：确认后真的开始拼点',
        !!s.pindian && (s.pendingResponseQueue as any[]).some(p => p.context?.skillId === 'pindian'), queue(s))
    if ((s.pendingResponseQueue as any[]).some(p => p.context?.skillId === 'qinmi_tianbian')) {
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    }
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['qz-big'] } as any)
    const qzPickErr = handleRespond(s, op.playerId, { cardIds: ['qz-small'] } as any)
    check('专对①：曹操选拼点牌无错', !(qzPickErr as any)?.error,
        { err: qzPickErr, log: s.log.slice(-10).map((l: any) => l.text) })
    check('专对①：赢了 → 日志记为不能出【闪】',
        s.log.some((l: any) => l.text.includes('不能使用【闪】响应')), s.log.slice(-4).map((l: any) => l.text))
    check('专对①：曹操的闪询问被撤掉',
        !(s.pendingResponseQueue as any[]).some(p => p.type === ResponseType.DODGE && p.targetGeneralIndex === 1), queue(s))
}

console.log('[专对②：秦宓被【杀】指定后拼点，赢了此【杀】对其无效]')
{
    const s = build(['qinmi', 'caocao', 'huatuo'], [], 8146)
    const qm = s.generals[0]
    const atk = s.generals[1]
    s.pendingResponseQueue = []
    s.turnSerial = 946
    s.deck = []
    s.activeGeneralIndex = 1
    s.turnPhase = TurnPhase.ACTION
    qm.hand = [card('qz2-big', BasicCardName.PEACH, CardSuit.HEART, 10)]
    atk.hand = [
        card('qz2-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('qz2-small', BasicCardName.DODGE, CardSuit.CLUB, 3),
    ]
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'qz2-slash', targetIndices: [0] } as any)
    check('专对②：成为【杀】目标后询问',
        (s.pendingResponseQueue as any[]).some(p => p.context?.skillId === 'qinmi_zhuandui_def'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    if ((s.pendingResponseQueue as any[]).some(p => p.context?.skillId === 'qinmi_tianbian')) {
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    }
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['qz2-big'] } as any)
    handleRespond(s, atk.playerId, { cardIds: ['qz2-small'] } as any)
    check('专对②：赢了 → 日志记为此【杀】对其无效',
        s.log.some((l: any) => l.text.includes('此【杀】对其无效')), s.log.slice(-4).map((l: any) => l.text))
    check('专对②：秦宓自己的闪询问被撤掉',
        !(s.pendingResponseQueue as any[]).some(p => p.type === ResponseType.DODGE && p.targetGeneralIndex === 0), queue(s))
}

console.log('[芳踪：两个方向的伤害类牌限制 + 结束阶段摸到存活人数]')
{
    const s = build(['huaman', 'caocao', 'huatuo'], [], 8151)
    const hm = s.generals[0]
    const atk = s.generals[1]
    s.turnSerial = 951
    s.pendingResponseQueue = []
    const slash = card('fz-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    check('芳踪①：花鬘不能对自己攻击范围内的角色用伤害类牌',
        !!fangzongBlocksTarget(s, hm, slash, 1), fangzongBlocksTarget(s, hm, slash, 1))
    check('芳踪②：攻击范围内含花鬘的角色不能对她用伤害类牌',
        !!fangzongBlocksTarget(s, atk, slash, 0), fangzongBlocksTarget(s, atk, slash, 0))
    check('芳踪①：canCardTarget 同步拦截（候选层同口径）', !canCardTarget(s, hm, slash, 1))
    check('芳踪②：canCardTarget 同步拦截攻方指定花鬘', !canCardTarget(s, atk, slash, 0))
    const equipCard = card('fz-eq', EquipmentCardName.CROSSBOW, CardSuit.SPADE, 1, CardCategory.EQUIPMENT, { slot: EquipSlot.WEAPON })
    check('芳踪：装备牌不算伤害类牌，不受限制',
        fangzongBlocksTarget(s, hm, equipCard, 1) === undefined, fangzongBlocksTarget(s, hm, equipCard, 1))
    check('芳踪：芳踪此刻有效', fangzongActive(hm, s.turnSerial) === true)
    hm.fangzongOffTurn = s.turnSerial
    check('芳踪：被嬉战关掉后本回合失效', fangzongActive(hm, s.turnSerial) === false)
    check('芳踪：失效后不再拦目标',
        fangzongBlocksTarget(s, hm, slash, 1) === undefined, fangzongBlocksTarget(s, hm, slash, 1))
    hm.fangzongOffTurn = undefined
    // ③ 结束阶段摸到存活人数
    s.deck = Array.from({ length: 8 }, (_, i) => card('fz-d' + i, BasicCardName.DODGE, CardSuit.CLUB, (i % 9) + 1))
    hm.hand = [card('fz-a', BasicCardName.PEACH, CardSuit.HEART, 5)]
    maybeFangzongEndPhase(s, hm)
    check('芳踪③：结束阶段把手牌摸至存活人数', hm.hand.length === 3, hm.hand.length)
    maybeFangzongEndPhase(s, hm)
    check('芳踪③：手牌已够则不摸', hm.hand.length === 3, hm.hand.length)
}

console.log('[雄乱：废除判定区后任何延时锦囊都不能指定（含闪电贴自己）]')
{
    const s = build(['zhangxiu', 'caocao'], [], 8153)
    const zx = s.generals[0]
    zx.abolishedJudgeZone = true
    const over = card('zx-over', TrickCardName.OVERINDULGENCE, CardSuit.SPADE, 6, CardCategory.TRICK, { trickType: TrickType.DELAYED })
    const lightning = card('zx-lt', TrickCardName.LIGHTNING, CardSuit.SPADE, 1, CardCategory.TRICK, { trickType: TrickType.DELAYED })
    check('雄乱：canCardTarget 拦截乐不思蜀', !canCardTarget(s, zx, over, 0))
    check('雄乱：canCardTarget 拦截闪电贴自己', !canCardTarget(s, zx, lightning, 0))
}

console.log('[芳踪：距离 2 时两侧都不受限制]')
{
    const s = build(['huaman', 'sunquan', 'caocao', 'huatuo', 'zhenji'], [], 8152)
    const hm = s.generals[0]
    const far = s.generals[2]
    s.turnSerial = 952
    const slash = card('fz2-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    check('芳踪①：攻击范围外的角色可以指定',
        fangzongBlocksTarget(s, hm, slash, 2) === undefined, fangzongBlocksTarget(s, hm, slash, 2))
    check('芳踪②：不在其攻击范围内则可被指定',
        fangzongBlocksTarget(s, far, slash, 0) === undefined, fangzongBlocksTarget(s, far, slash, 0))
}

console.log('[象阵：【南蛮入侵】无效，且造成过伤害后双方各摸一张]')
{
    const s = build(['huaman', 'caocao', 'huatuo'], [], 8153)
    const hm = s.generals[0]
    const atk = s.generals[1]
    s.pendingResponseQueue = []
    s.turnSerial = 953
    s.discard = [card('xz-naman', TrickCardName.BARBARIANS, CardSuit.SPADE, 7)]
    s.deck = Array.from({ length: 10 }, (_, i) => card('xz-d' + i, BasicCardName.DODGE, CardSuit.CLUB, (i % 9) + 1))
    hm.hp = hm.maxHp
    hm.hand = []
    atk.hand = []
    check('象阵①：【南蛮入侵】对花鬘无效', xiangzhenNamanImmune(hm) === true)
    check('象阵①：对没有象阵的角色不生效', xiangzhenNamanImmune(atk) === false)
    dealDamage(s, atk, hm, 1, 'xz-naman')
    check('象阵②：【南蛮入侵】造成伤害后挂上结算',
        (s.pendingResponseQueue as any[]).some(p => p.context?.skillId === 'huaman_xiangzhen_settle'), queue(s))
    processAutoExecutePending(s)
    check('象阵②：花鬘摸一张', hm.hand.length === 1, hm.hand.length)
    check('象阵②：伤害来源也摸一张', atk.hand.length === 1, atk.hand.length)
    hm.hp = hm.maxHp
    dealDamage(s, atk, hm, 1, 'xz-naman')
    check('象阵②：同一张【南蛮入侵】只结算一次',
        !(s.pendingResponseQueue as any[]).some(p => p.context?.skillId === 'huaman_xiangzhen_settle'), queue(s))
}

console.log('[嬉战：其他角色回合开始时二选一，弃牌花色决定后续]')
{
    const s = build(['huaman', 'caocao', 'huatuo'], [], 8154)
    const hm = s.generals[0]
    const atk = s.generals[1]
    s.pendingResponseQueue = []
    s.turnSerial = 954
    s.deck = Array.from({ length: 10 }, (_, i) => card('xzt-d' + i, BasicCardName.DODGE, CardSuit.CLUB, (i % 9) + 1))
    hm.hp = hm.maxHp
    hm.hand = [card('xzt-heart', BasicCardName.PEACH, CardSuit.HEART, 5)]
    maybeXizhanTurnStart(s, 1)
    const ask = (s.pendingResponseQueue as any[]).find(p => p.context?.skillId === 'huaman_xizhan_ask') as any
    check('嬉战：其他角色回合开始时询问', !!ask, queue(s))
    check('嬉战：两个选项（弃牌 / 失去体力）', (ask?.context?.options ?? []).length === 2, ask?.context?.options?.length)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'losehp' } as any)
    check('嬉战：选失去体力则掉 1 点', hm.hp === hm.maxHp - 1, hm.hp)
    check('嬉战：没弃牌，芳踪仍然有效', fangzongActive(hm, s.turnSerial) === true)
    check('嬉战：同一回合不重复询问', (() => {
        maybeXizhanTurnStart(s, 1)
        return !(s.pendingResponseQueue as any[]).some(p => p.context?.skillId === 'huaman_xizhan_ask')
    })(), queue(s))
    void atk
}

console.log('[嬉战：弃一张♥ → 芳踪失效并视为使用【无中生有】]')
{
    const s = build(['huaman', 'caocao', 'huatuo'], [], 8155)
    const hm = s.generals[0]
    s.pendingResponseQueue = []
    s.turnSerial = 955
    s.deck = Array.from({ length: 10 }, (_, i) => card('xz2-d' + i, BasicCardName.DODGE, CardSuit.CLUB, (i % 9) + 1))
    s.discard = []
    hm.hp = hm.maxHp
    hm.hand = [card('xz2-heart', BasicCardName.PEACH, CardSuit.HEART, 5)]
    maybeXizhanTurnStart(s, 1)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'discard' } as any)
    check('嬉战：选弃牌后进入选牌', !!findPending(s, 'huaman_xizhan_pick'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['xz2-heart'] } as any)
    check('嬉战：弃掉的牌离开手牌', !hm.hand.some(c => c.id === 'xz2-heart'), hm.hand.map(c => c.id))
    check('嬉战：弃牌后本回合芳踪失效', fangzongActive(hm, s.turnSerial) === false)
    check('嬉战：♥牌先开无懈可击窗口', !!(s as any).negateWindow,
        { negateWindow: (s as any).negateWindow?.trickCardName, queue: queue(s) })
    resolveNegateWindow(s)
    check('嬉战：♥牌视为使用【无中生有】（摸两张）', hm.hand.length === 2,
        { hand: hm.hand.length, queue: queue(s), log: s.log.slice(-6).map((l: any) => l.text) })
    check('嬉战：日志记了无中生有',
        s.log.some((l: any) => l.text.includes('视为使用一张【无中生有】')), s.log.slice(-4).map((l: any) => l.text))
}

console.log('[魅步：其他角色出牌阶段开始时弃一张牌，令其本阶段视为拥有【止息】]')
{
    const s = build(['sunluyu', 'liubei', 'zhangfei', 'caocao', 'zhenji', 'machao'], [], 8161)
    const hm = s.generals[0]
    const cc = s.generals[3]
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.deck = Array.from({ length: 10 }, (_, i) => card('mb-d' + i, BasicCardName.DODGE, CardSuit.CLUB, (i % 9) + 1))
    s.discard = []
    hm.hand = [card('mb-peach', BasicCardName.PEACH, CardSuit.HEART, 5)]
    cc.equip.weapon = card('mb-w', EquipmentCardName.GUDING_BLADE, CardSuit.SPADE, 6, CardCategory.EQUIPMENT,
        { equipSlot: EquipSlot.WEAPON, attackRange: 3 })
    check('魅步：6 人环上曹操与孙鲁育原本距离 3', getAttackRange(cc, hm, s.generals).distance === 3,
        getAttackRange(cc, hm, s.generals).distance)

    triggerMeibu(s, cc)
    check('魅步：其他角色出牌阶段开始时询问（孙鲁育在其攻击范围内）',
        !!findPending(s, 'sunluyu_meibu'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    const mbPick = (s.pendingResponseQueue as any[]).find(p => p.context?.skillId === 'sunluyu_meibu')
    check('魅步：确认后进入选牌', !!mbPick && mbPick.type === ResponseType.SKILL_PICK_CARD, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['mb-peach'] } as any)
    check('魅步：曹操本阶段视为拥有【止息】', cc.meibuZhixi === true)
    const mbRange = getAttackRange(cc, hm, s.generals)
    check('魅步：弃的非【杀】/黑锦囊 → 曹操与孙鲁育计算距离视为 1', mbRange.distance === 1, mbRange.distance)
    check('魅步：距离修正记在 modifiers 里（可给玩家看账）',
        (mbRange.modifiers ?? []).some((m: any) => m.label === '魅步'), mbRange.modifiers)
    check('魅步：弃掉的牌进了弃牌堆', s.discard.some(c => c.id === 'mb-peach'), s.discard.map(c => c.id))
}

console.log('[魅步：攻击范围外不询问 / 弃黑色锦囊不缩距离]')
{
    const s = build(['sunluyu', 'liubei', 'zhangfei', 'caocao', 'zhenji', 'machao'], [], 8162)
    const hm = s.generals[0]
    const cc = s.generals[3]
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    hm.hand = [card('mb2-peach', BasicCardName.PEACH, CardSuit.HEART, 5)]
    cc.equip.weapon = card('mb2-w', EquipmentCardName.GUDING_BLADE, CardSuit.SPADE, 6, CardCategory.EQUIPMENT,
        { equipSlot: EquipSlot.WEAPON, attackRange: 2 })
    triggerMeibu(s, cc)
    check('魅步：孙鲁育不在其攻击范围内（距离 3 > 范围 2）时不询问',
        !findPending(s, 'sunluyu_meibu'), queue(s))
}
{
    const s = build(['sunluyu', 'liubei', 'zhangfei', 'caocao', 'zhenji', 'machao'], [], 8163)
    const hm = s.generals[0]
    const cc = s.generals[3]
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.deck = []
    s.discard = []
    hm.hand = [card('mb3-draw', TrickCardName.DRAW_TWO, CardSuit.SPADE, 8, CardCategory.TRICK)]
    cc.equip.weapon = card('mb3-w', EquipmentCardName.GUDING_BLADE, CardSuit.SPADE, 6, CardCategory.EQUIPMENT,
        { equipSlot: EquipSlot.WEAPON, attackRange: 3 })
    triggerMeibu(s, cc)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['mb3-draw'] } as any)
    check('魅步：弃黑色锦囊同样授予【止息】', cc.meibuZhixi === true)
    check('魅步：弃黑色锦囊不缩距离（仍为 3）',
        getAttackRange(cc, hm, s.generals).distance === 3, getAttackRange(cc, hm, s.generals).distance)
}

console.log('[止息：第 X 张牌后或锦囊结算后，本阶段不能再使用牌]')
{
    const s = build(['sunluyu', 'liubei', 'zhangfei'], [], 8164)
    const hm = s.generals[0]
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    hm.hp = 3
    hm.zhixiPhase = false
    hm.cardsUsedPhaseCount = 0
    for (let i = 0; i < 2; i++) {
        noteExpansionCardUsed(s, hm, card('zx-b' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    }
    check('止息：用满 X-1（=2）张基本牌还不锁', hm.zhixiPhase === false, hm.cardsUsedPhaseCount)
    noteExpansionCardUsed(s, hm, card('zx-b2', BasicCardName.PEACH, CardSuit.HEART, 4))
    check('止息：第 X 张牌（X=体力值 3）后本阶段不能再使用牌', (hm as any).zhixiPhase === true)
}
{
    const s = build(['sunluyu', 'liubei', 'zhangfei'], [], 8165)
    const hm = s.generals[0]
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    hm.zhixiPhase = false
    hm.cardsUsedPhaseCount = 0
    noteExpansionCardUsed(s, hm, card('zx-trick', TrickCardName.DRAW_TWO, CardSuit.HEART, 8, CardCategory.TRICK))
    check('止息：第 1 张就是锦囊 → 结算后立即锁', (hm as any).zhixiPhase === true)
}
{
    const s = build(['sunluyu', 'liubei', 'zhangfei'], [], 8166)
    const hm = s.generals[0]
    const cc = s.generals[1]
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 1
    cc.meibuZhixi = true
    cc.zhixiPhase = false
    cc.cardsUsedPhaseCount = 0
    cc.hp = cc.maxHp
    noteExpansionCardUsed(s, cc, card('zx-mb-basic', BasicCardName.PEACH, CardSuit.HEART, 3))
    check('止息：魅步授予的止息，基本牌未满 X 张不锁', cc.zhixiPhase === false, cc.cardsUsedPhaseCount)
    noteExpansionCardUsed(s, cc, card('zx-mb-trick', TrickCardName.DRAW_TWO, CardSuit.CLUB, 8, CardCategory.TRICK))
    check('止息：魅步授予的止息，用锦囊后立即锁', (cc as any).zhixiPhase === true)
}

console.log('[穆穆：出牌阶段开始时弃装备 / 获得防具]')
{
    const s = build(['sunluyu', 'liubei', 'zhangfei'], [], 8167)
    const hm = s.generals[0]
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    triggerMumu(s, hm)
    check('穆穆：场上没有任何装备牌时不询问', !findPending(s, 'sunluyu_mumu'), queue(s))
}
{
    const s = build(['sunluyu', 'liubei', 'zhangfei'], [], 8168)
    const hm = s.generals[0]
    const lb = s.generals[1]
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    s.discard = []
    lb.equip.weapon = card('mm-weapon', EquipmentCardName.GUDING_BLADE, CardSuit.SPADE, 6, CardCategory.EQUIPMENT,
        { equipSlot: EquipSlot.WEAPON, attackRange: 2 })
    s.generals[2].equip.armor = card('mm-armor2', '八卦阵' as any, CardSuit.CLUB, 2, CardCategory.EQUIPMENT,
        { equipSlot: EquipSlot.ARMOR })
    triggerMumu(s, hm)
    const ask = findPending(s, 'sunluyu_mumu')
    check('穆穆：出牌阶段开始时询问', !!ask, queue(s))
    check('穆穆：两个选项（弃装备 / 获得防具）',
        (ask?.context?.options ?? []).filter((o: any) => o.action !== 'decline').length === 2,
        ask?.context?.options)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'discard' } as any)
    check('穆穆：选弃置后进入选角色',
        (s.pendingResponseQueue as any[]).some(p => p.type === ResponseType.SKILL_CHOOSE_TARGET
            && p.context?.skillId === 'sunluyu_mumu'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 1 } as any)
    check('穆穆：选到有装备的角色后进入选牌',
        (s.pendingResponseQueue as any[]).some(p => p.type === ResponseType.SKILL_PICK_CARD
            && p.context?.skillId === 'sunluyu_mumu'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['mm-weapon'] } as any)
    check('穆穆：弃置的装备进了弃牌堆', s.discard.some(c => c.id === 'mm-weapon'), s.discard.map(c => c.id))
    check('穆穆：只弃装备不加「不能用【杀】」', !hm.mumuNoSlashPhase)
}
{
    const s = build(['sunluyu', 'liubei', 'zhangfei'], [], 8170)
    const hm = s.generals[0]
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    s.generals[1].equip.weapon = card('mm-w2', EquipmentCardName.GUDING_BLADE, CardSuit.SPADE, 6, CardCategory.EQUIPMENT,
        { equipSlot: EquipSlot.WEAPON, attackRange: 2 })
    triggerMumu(s, hm)
    const ask4 = findPending(s, 'sunluyu_mumu')
    check('穆穆：场上只有武器、没有防具时不给「获得防具」这一项',
        (ask4?.context?.options ?? []).filter((o: any) => o.action !== 'decline').length === 1
            && (ask4?.context?.options ?? []).find((o: any) => o.action !== 'decline')?.action === 'discard',
        ask4?.context?.options)
}
{
    const s = build(['sunluyu', 'liubei', 'zhangfei'], [], 8169)
    const hm = s.generals[0]
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    s.generals[2].equip.armor = card('mm-armor3', '八卦阵' as any, CardSuit.CLUB, 2, CardCategory.EQUIPMENT,
        { equipSlot: EquipSlot.ARMOR })
    triggerMumu(s, hm)
    const ask3 = findPending(s, 'sunluyu_mumu')
    check('穆穆：只有一件防具时两项都成立（防具本身也是装备牌）',
        (ask3?.context?.options ?? []).filter((o: any) => o.action !== 'decline').length === 2,
        ask3?.context?.options)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'gainArmor' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 2 } as any)
    check('穆穆：防具进了孙鲁育手牌', hm.hand.some(c => c.id === 'mm-armor3'), hm.hand.map(c => c.id))
    check('穆穆：获得防具后本阶段不能使用或打出【杀】', hm.mumuNoSlashPhase === true)
    check('穆穆：此时【杀】连「当【杀】打出」的资格都没有（响应南蛮/决斗也拦）',
        isCardUsableAsAttack(hm, card('mm-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)) === false)
}

// 穆穆：属性【杀】（火杀 / 雷杀 / 冰杀 / 刺杀）同样被本阶段封杀
{
    const s = build(['sunluyu', 'liubei', 'zhangfei'], [], 8173)
    const hm = s.generals[0]
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    hm.mumuNoSlashPhase = true
    const fireSlash = card('mm-fire-slash', BasicCardName.FIRE_SLASH, CardSuit.HEART, 7)
    hm.hand = [fireSlash]
    const res = handleBasicCard(s, hm, fireSlash, 0, [s.generals[1]])
    check('穆穆：属性【杀】同样被本阶段封杀拦截',
        !!res && 'error' in res && /穆穆/.test(res.error) && hm.hand.some(c => c.id === fireSlash.id),
        JSON.stringify(res))
}

{
    const su = build(['liubei', 'guanyu', 'zhangfei'], [], 8172)
    const gen = su.generals[0]
    check('杀系可用性：火杀/雷杀/冰杀/刺杀都可作为【杀】使用或打出',
        [BasicCardName.FIRE_SLASH, BasicCardName.THUNDER_SLASH,
            BasicCardName.ICE_SLASH, BasicCardName.ASSASSINATE].every((nm, i) =>
            isCardUsableAsAttack(gen, card(`ua-${i}`, nm, CardSuit.SPADE, 7, CardCategory.BASIC))))
}

console.log('[筹策：受到1点伤害后判定，黑弃牌 / 红摸牌（先辅双摸）]')
{
    const s = build(['xizhicai', 'liubei', 'zhangfei'], [], 8171)
    const xz = s.generals[0]
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 1
    s.discard = []
    s.deck = [card('cc-black', BasicCardName.DODGE, CardSuit.SPADE, 5),
        card('cc-f1', BasicCardName.DODGE, CardSuit.CLUB, 2),
        card('cc-f2', BasicCardName.DODGE, CardSuit.CLUB, 3)]
    s.generals[1].hand = [card('cc-lb', BasicCardName.PEACH, CardSuit.HEART, 3)]
    s.generals[2].hand = [card('cc-zf', BasicCardName.PEACH, CardSuit.HEART, 4)]
    xz.hp = xz.maxHp - 1
    triggerExpansionDamageHooks(s, s.generals[1], xz, 1, undefined, 'normal', false)
    check('筹策：受到1点伤害后询问', !!findPending(s, 'xizhicai_chouce'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    // 判定牌入手会先触发【天妒】的询问，先把它放过
    let ccGuard = 0
    while (ccGuard++ < 4
        && (s.pendingResponseQueue as any[])[0]?.context?.skillId !== 'xizhicai_chouce_black') {
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    }
    check('筹策：判定黑色 → 进入选目标（弃置区域里的一张牌）',
        (s.pendingResponseQueue as any[])[0]?.context?.skillId === 'xizhicai_chouce_black',
        queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 1 } as any)
    check('筹策：黑色选完目标 → 进入选牌弃置',
        (s.pendingResponseQueue as any[]).some(p => p.type === ResponseType.TRICK_TARGET_CARD_PICK),
        queue(s))
}
{
    const s = build(['xizhicai', 'liubei', 'zhangfei'], [], 8172)
    const xz = s.generals[0]
    const lb = s.generals[1]
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 1
    s.deck = [card('cc-red', BasicCardName.PEACH, CardSuit.HEART, 7),
        card('cc-f3', BasicCardName.DODGE, CardSuit.CLUB, 2)]
    lb.hand = []
    xz.hp = xz.maxHp - 1
    triggerExpansionDamageHooks(s, s.generals[2], xz, 1, undefined, 'normal', false)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('筹策：判定红色 → 进入选目标（令其摸牌）',
        (s.pendingResponseQueue as any[]).some(p => p.context?.skillId === 'xizhicai_chouce_red'),
        queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 1 } as any)
    check('筹策：红色且非先辅对象 → 摸 1 张', lb.hand.length === 1, lb.hand.length)
}
{
    const s = build(['xizhicai', 'liubei', 'zhangfei'], [], 8173)
    const xz = s.generals[0]
    const lb = s.generals[1]
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 1
    s.deck = [card('cc-red2', BasicCardName.PEACH, CardSuit.DIAMOND, 9),
        card('cc-f4', BasicCardName.DODGE, CardSuit.CLUB, 2),
        card('cc-f5', BasicCardName.DODGE, CardSuit.CLUB, 3)]
    lb.hand = []
    xz.hp = xz.maxHp - 1
    xz.xianfuIndex = 1
    triggerExpansionDamageHooks(s, s.generals[2], xz, 1, undefined, 'normal', false)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 1 } as any)
    check('筹策：红色且目标是先辅角色 → 改摸 2 张', lb.hand.length === 2, lb.hand.length)
}

console.log('[安恤：获得两人各一张牌，展示一张交给手牌较少者]')
{
    const s = build(['bulianshi_jie', 'liubei', 'zhangfei'], [], 8174)
    const ax = s.generals[0]
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    s.deck = [card('ax-d1', BasicCardName.DODGE, CardSuit.CLUB, 2),
        card('ax-d2', BasicCardName.DODGE, CardSuit.CLUB, 3)]
    ax.hand = []
    s.generals[1].hand = [card('ax-a', BasicCardName.PEACH, CardSuit.HEART, 3)]
    s.generals[2].hand = [card('ax-b', BasicCardName.PEACH, CardSuit.SPADE, 4),
        card('ax-b2', BasicCardName.PEACH, CardSuit.DIAMOND, 5)]
    const ret = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'bulianshi_anxu', targetIndices: [1, 2] } as any)
    check('安恤：发动成功', !(ret as any)?.error, ret)
    // 安恤：逐人人工选牌（先选 1 号、再选 2 号）
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['ax-a'] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['ax-b2'] } as any)
    check('安恤：获得两名角色各一张牌', ax.hand.length === 2, ax.hand.map(c => c.id))
    const give = (s.pendingResponseQueue as any[]).find(p => p.context?.skillId === 'bulianshi_anxu_give')
    check('安恤：进入「展示一张交给手牌较少者」', !!give, queue(s))
    check('安恤：这一步不可放弃（文本没说「可以」）', give?.context?.mandatory === true, give?.context)
    check('安恤：接收者是手牌较少的角色（1 号）', give?.context?.bulianshi_anxu_receiverIndex === 1,
        give?.context?.bulianshi_anxu_receiverIndex)
    const redCard = ax.hand.find(c => c.suit === CardSuit.HEART)!
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: [redCard.id] } as any)
    check('安恤：交出去的牌进了接收者手牌', s.generals[1].hand.some(c => c.id === redCard.id),
        s.generals[1].hand.map(c => c.id))
    check('安恤：展示的牌不为♠ → 自己摸一张', ax.hand.length === 2, ax.hand.length)
    const again = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'bulianshi_anxu', targetIndices: [1, 2] } as any)
    check('安恤：出牌阶段限一次，第二次被拒', !!(again as any)?.error, again)
}
{
    const s = build(['bulianshi_jie', 'liubei', 'zhangfei'], [], 8175)
    const ax = s.generals[0]
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    s.deck = []
    ax.hand = []
    s.generals[1].hand = [card('ax2-a', BasicCardName.PEACH, CardSuit.HEART, 3)]
    s.generals[2].hand = [card('ax2-b', BasicCardName.PEACH, CardSuit.HEART, 4)]
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'bulianshi_anxu', targetIndices: [1, 2] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['ax2-a'] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['ax2-b'] } as any)
    const spadeGain = ax.hand[0]
    check('安恤：「不为♠才摸」这条要有牌可测：先构造一张♠',
        (() => { spadeGain.suit = CardSuit.SPADE; return spadeGain.suit === CardSuit.SPADE })(), spadeGain.suit)
    const before = ax.hand.length
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: [spadeGain.id] } as any)
    check('安恤：展示♠ → 自己不摸牌', ax.hand.length === before - 1, ax.hand.length)
}

{
    const s = build(['hetaihou', 'liubei', 'zhangfei'], [], 8178)
    const hth = s.generals[0]
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 1
    hth.hand = [card('zd3-h', BasicCardName.PEACH, CardSuit.HEART, 3)]
    hth.equip.weapon = card('zd3-w', EquipmentCardName.GUDING_BLADE, CardSuit.SPADE, 6, CardCategory.EQUIPMENT,
        { equipSlot: EquipSlot.WEAPON, attackRange: 2 })
    triggerZhendu(s, s.generals[1])
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    const eqRet = handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['zd3-w'] } as any)
    check('鸩毒：提交装备区的牌被拒（文本是「弃置一张手牌」）', !!(eqRet as any)?.error, eqRet)
    check('鸩毒：装备没被拿走', !!hth.equip.weapon, Object.keys(hth.equip))
}
console.log('[鸩毒：出牌阶段开始弃一张手牌，令其视为【酒】并造成1点伤害]')
{
    const s = build(['hetaihou', 'liubei', 'zhangfei'], [], 8176)
    const hth = s.generals[0]
    const lb = s.generals[1]
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 1
    hth.hand = [card('zd-h', BasicCardName.PEACH, CardSuit.HEART, 3)]
    hth.equip.weapon = card('zd-w', EquipmentCardName.GUDING_BLADE, CardSuit.SPADE, 6, CardCategory.EQUIPMENT,
        { equipSlot: EquipSlot.WEAPON, attackRange: 2 })
    lb.hp = lb.maxHp
    lb.wineDrunk = false
    triggerZhendu(s, lb)
    check('鸩毒：其他角色出牌阶段开始时询问', !!findPending(s, 'hetaihou_zhendu'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    const zdPick = (s.pendingResponseQueue as any[]).find(p => p.context?.skillId === 'hetaihou_zhendu')
    check('鸩毒：确认后进入选牌', !!zdPick && zdPick.type === ResponseType.SKILL_PICK_CARD, queue(s))
    check('鸩毒：选牌候选只有手牌（文本写的是手牌）',
        (zdPick?.context?.candidateCardIds ?? []).length === 1
            && zdPick!.context.candidateCardIds[0] === 'zd-h', zdPick?.context?.candidateCardIds)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['zd-h'] } as any)
    check('鸩毒：目标视为使用一张【酒】（wineDrunk 置位）', (lb as any).wineDrunk === true)
    check('鸩毒：对目标造成 1 点伤害', lb.hp === lb.maxHp - 1, lb.hp)
}
{
    const s = build(['hetaihou', 'liubei', 'zhangfei'], [], 8177)
    const hth = s.generals[0]
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    hth.hand = [card('zd2-h', BasicCardName.PEACH, CardSuit.HEART, 3)]
    hth.hp = hth.maxHp
    hth.wineDrunk = false
    triggerZhendu(s, hth)
    check('鸩毒：自己出牌阶段开始时也问（文本是「一名角色」）', !!findPending(s, 'hetaihou_zhendu'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['zd2-h'] } as any)
    check('鸩毒：自己是目标时视为使用【酒】', (hth as any).wineDrunk === true)
    check('鸩毒：自己是目标时不受伤', hth.hp === hth.maxHp, hth.hp)
}

console.log('[禁酒：你的【酒】均视为点数K的【杀】；你的回合内其他角色不能使用【酒】]')
{
    const s = build(['gaoshun_jie', 'liubei', 'zhangfei'], [], 8301)
    const gs = s.generals[0]
    const lb = s.generals[1]
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    s.deck = []
    gs.hand = [card('jj-w', BasicCardName.WINE, CardSuit.SPADE, 5)]
    lb.hand = []
    lb.hp = lb.maxHp
    const noTarget = handleBasicCard(s, gs, gs.hand[0], 0, [])
    check('禁酒：酒当【杀】用必须选目标', !!(noTarget as any)?.error, noTarget)
    const jjUse = handleBasicCard(s, gs, gs.hand[0], 0, [lb])
    check('禁酒：酒当【杀】使用不报错', !(jjUse as any)?.error, jjUse)
    check('禁酒：点数据此改为 K（日志写 ♠K【杀】）',
        s.log.some(l => (l as any).text.includes('K【杀】')), s.log.slice(-2).map(l => (l as any).text))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('禁酒：视为【杀】对目标造成 1 点伤害', lb.hp === lb.maxHp - 1, lb.hp)
    check('禁酒：当杀用的酒不会让使用者进入醉酒', (gs as any).wineDrunk !== true, gs.wineDrunk)
}
{
    const s = build(['gaoshun_jie', 'liubei', 'zhangfei'], [], 8302)
    const gs = s.generals[0]
    const other = s.generals[1]
    const target = s.generals[2]
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    s.deck = []
    other.hand = [card('jj2-w', BasicCardName.WINE, CardSuit.HEART, 4)]
    const blocked = handleBasicCard(s, other, other.hand[0], 0, [])
    check('禁酒：高顺的回合内，其他角色不能使用【酒】',
        !!(blocked as any)?.error && String((blocked as any).error).includes('禁酒'), blocked)
    check('禁酒：被拦下的酒还在手里', other.hand.length === 1, other.hand.map(c => c.id))
    // 「你的【酒】均视为【杀】」没有回合限定：回合外也成立
    s.activeGeneralIndex = 1
    gs.hand = [card('jj3-w', BasicCardName.WINE, CardSuit.SPADE, 6)]
    target.hand = []
    target.hp = target.maxHp
    handleBasicCard(s, gs, gs.hand[0], 0, [target])
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('禁酒：回合外自己的【酒】照样是【杀】', target.hp === target.maxHp - 1, target.hp)
}

console.log('[精策：出牌阶段结束摸类别数张牌；回合内每种花色第一张牌后手牌上限+1]')
{
    const s = build(['guohuai_jie', 'liubei'], [], 8303)
    const gc = s.generals[0]
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    s.deck = [card('jc-d1', BasicCardName.PEACH, CardSuit.HEART, 1),
        card('jc-d2', BasicCardName.PEACH, CardSuit.HEART, 2),
        card('jc-d3', BasicCardName.PEACH, CardSuit.HEART, 3)]
    gc.jinceCategories = [CardCategory.BASIC, CardCategory.TRICK]
    gc.hand = []
    handleEndTurn(s, HUMAN_PLAYER_ID)
    const ask = findPending(s, 'guohuai_jingce')
    check('精策：出牌阶段结束时询问摸牌', !!ask, queue(s))
    check('精策：摸牌数=本回合使用过的牌的类别数', ask?.context?.guohuai_jingce_count === 2, ask?.context)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('精策：确认后摸 2 张', gc.hand.length === 2, gc.hand.map(c => c.id))
}
{
    const s = build(['guohuai_jie', 'liubei'], [], 8304)
    const gc = s.generals[0]
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    s.deck = []
    gc.hp = gc.maxHp - 4
    gc.hand = [card('jc-h1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('jc-h2', BasicCardName.PEACH, CardSuit.HEART, 4),
        card('jc-s1', BasicCardName.PEACH, CardSuit.SPADE, 5)]
    const hpBefore = gc.hp
    const limitBefore = getHandLimit(gc)
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'jc-h1' } as any)
    check('精策：回合内用出♥后手牌上限+1', (gc as any).permanentHandLimit === 1, gc.permanentHandLimit)
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'jc-h2' } as any)
    check('精策：同花色第二张不再加', (gc as any).permanentHandLimit === 1, gc.permanentHandLimit)
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'jc-s1' } as any)
    check('精策：换成♠再+1', (gc as any).permanentHandLimit === 2, gc.permanentHandLimit)
    // 体力被【桃】改过，先还原，否则「手牌上限=体力值」会混进差值
    gc.hp = hpBefore
    check('精策：手牌上限真的抬高 2 点', getHandLimit(gc) === limitBefore + 2, getHandLimit(gc) - limitBefore)
}

console.log('[断津：使用基本牌结算完毕后，弃置一名本回合用过牌的其他角色的一张牌]')
{
    const s = build(['lidian_ji', 'liubei', 'zhangfei'], [], 8305)
    const ld = s.generals[0]
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    s.deck = []
    ld.hp = ld.maxHp - 1
    ld.hand = [card('dj-p', BasicCardName.PEACH, CardSuit.HEART, 3)]
    s.generals[1].hand = []
    s.generals[1].cardsUsedThisTurn = 0
    s.generals[2].hand = [card('dj-x', BasicCardName.PEACH, CardSuit.SPADE, 5),
        card('dj-y', BasicCardName.DODGE, CardSuit.CLUB, 6)]
    s.generals[2].cardsUsedThisTurn = 1
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'dj-p' } as any)
    check('断津：使用基本牌结算完毕后询问', !!findPending(s, 'lidian_ji_duanjin'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    const targetAsk = (s.pendingResponseQueue as any[]).find(p =>
        p.context?.skillId === 'lidian_ji_duanjin' && p.type === ResponseType.SKILL_CHOOSE_TARGET)
    check('断津：确认后由发动者选人（不再自动取第一个候选）', !!targetAsk, queue(s))
    check('断津：候选只含本回合用过牌的角色',
        JSON.stringify(targetAsk?.context?.candidateIndices) === '[2]', targetAsk?.context?.candidateIndices)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 2 } as any)
    const cardAsk = (s.pendingResponseQueue as any[]).find(p =>
        p.context?.skillId === 'lidian_ji_duanjin' && p.type === ResponseType.SKILL_PICK_CARD)
    check('断津：选人后进入选牌', !!cardAsk, queue(s))
    check('断津：候选是那名角色的两张手牌',
        (cardAsk?.context?.candidateCardIds ?? []).length === 2, cardAsk?.context?.candidateCardIds)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['dj-y'] } as any)
    check('断津：弃掉的是玩家选的那张',
        !s.generals[2].hand.some(c => c.id === 'dj-y') && s.discard.some(c => c.id === 'dj-y'),
        s.generals[2].hand.map(c => c.id))
    check('断津：另一张牌没被动', s.generals[2].hand.some(c => c.id === 'dj-x'),
        s.generals[2].hand.map(c => c.id))
}

console.log('[焚心：杀死一名角色后，可获得其武将牌上的所有技能]')
{
    const s = build(['lingju', 'liru', 'liubei'], [], 8311)
    const lj = s.generals[0]
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    const dead1 = s.generals[1]
    dead1.alive = false
    triggerLingjuFenxin(s, lj, dead1)
    check('焚心：杀死角色后询问是否获得其技能', !!findPending(s, 'lingju_fenxin'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('焚心：获得阵亡角色的普通技能（绝策）',
        (lj.acquiredSkills ?? []).includes('liru_juece'), lj.acquiredSkills)
    check('焚心：限定技不在可获得范围内',
        !(lj.acquiredSkills ?? []).includes('liru_fencheng'), lj.acquiredSkills)
    const dead2 = s.generals[2]
    dead2.alive = false
    triggerLingjuFenxin(s, lj, dead2)
    check('焚心：文本没有「限一次」，再杀一人仍可发动', !!findPending(s, 'lingju_fenxin'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('焚心：第二次获得的技能也生效',
        (lj.acquiredSkills ?? []).includes('liubei_rende'), lj.acquiredSkills)
}

console.log('[焚城：所有其他角色依次弃置至少X张牌，或受到2点火焰伤害]')
{
    const s = build(['liru', 'liubei', 'zhangfei'], [], 8312)
    const lr = s.generals[0]
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    s.deck = []
    lr.hand = [card('fc-h', BasicCardName.PEACH, CardSuit.HEART, 3)]
    for (const idx of [1, 2]) {
        const g = s.generals[idx]
        g.hand = []
        g.hp = g.maxHp
        g.equip.weapon = card('fc-w' + idx, EquipmentCardName.GUDING_BLADE, CardSuit.SPADE, 6,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 2 })
    }
    const ret = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'liru_fencheng' } as any)
    check('焚城：发动成功', !(ret as any)?.error, ret)
    const first = (s.pendingResponseQueue as any[])[0]
    check('焚城：从使用者下家开始依次询问',
        typeof first?.targetGeneralIndex === 'number' && first.targetGeneralIndex !== 0, first?.targetGeneralIndex)
    const firstIdx = first?.targetGeneralIndex as number
    const firstDiscard = (first?.context?.options ?? []).find((o: any) => o.action === 'discard')
    check('焚城：只有装备没有手牌时也能选「弃置至少1张牌」',
        !!firstDiscard && firstDiscard.disabled !== true, firstDiscard)
    const firstEquipId = s.generals[firstIdx].equip.weapon!.id
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'discard' } as any)
    const pick = (s.pendingResponseQueue as any[]).find(p => p.context?.skillId === 'liru_fencheng_discard')
    check('焚城：选牌候选包含装备区的牌',
        (pick?.context?.candidateCardIds ?? []).includes(firstEquipId), pick?.context?.candidateCardIds)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: [firstEquipId] } as any)
    check('焚城：装备被弃置（槽位清空且进弃牌堆）',
        !s.generals[firstIdx].equip.weapon && s.discard.some(c => c.id === firstEquipId),
        Object.keys(s.generals[firstIdx].equip))
    const second = (s.pendingResponseQueue as any[])[0]
    check('焚城：下一人的 X = 上一人弃置的牌数 + 1',
        second?.context?.liru_fencheng_need === 2, second?.context?.liru_fencheng_need)
    const secondDiscard = (second?.context?.options ?? []).find((o: any) => o.action === 'discard')
    check('焚城：付不出时「弃置」置灰并写明差几张',
        secondDiscard?.disabled === true && String(secondDiscard?.disabledReason).includes('2'), secondDiscard)
    const secondIdx = second?.targetGeneralIndex as number
    const hpBefore = s.generals[secondIdx].hp
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'damage' } as any)
    check('焚城：选挨伤害则受到 2 点火焰伤害', s.generals[secondIdx].hp === hpBefore - 2, s.generals[secondIdx].hp)
    check('焚城：流程走完', !(s.pendingResponseQueue as any[]).some(p => p.context?.skillId === 'liru_fencheng'), queue(s))
    const again = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'liru_fencheng' } as any)
    check('焚城：限定技一局一次，第二次被拒', !!(again as any)?.error, again)
}

console.log('[自书：其他角色结束阶段弃掉马良本回合获得的牌；马良回合内获得牌则摸一张]')
{
    const s = build(['maliang', 'liubei', 'zhangfei'], [], 8313)
    const ml = s.generals[0]
    const other = s.generals[1]
    s.pendingResponseQueue = []
    s.deck = []
    ml.hand = [card('zs-a', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('zs-b', BasicCardName.PEACH, CardSuit.HEART, 4)]
    ml.equip.weapon = card('zs-w', EquipmentCardName.GUDING_BLADE, CardSuit.SPADE, 6,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 2 })
    ml.gainedCardIdsThisTurn = ['zs-a', 'zs-b', 'zs-w']
    other.hand = [card('zs-o', BasicCardName.PEACH, CardSuit.SPADE, 5)]
    other.gainedCardIdsThisTurn = ['zs-o']
    runEndPhaseSkills(s, other)
    check('自书：马良本回合获得的牌置入弃牌堆',
        !ml.hand.some(c => c.id === 'zs-a') && !ml.hand.some(c => c.id === 'zs-b')
        && s.discard.some(c => c.id === 'zs-a'), ml.hand.map(c => c.id))
    check('自书：本回合获得后已装备的牌同样置入弃牌堆',
        !ml.equip.weapon && s.discard.some(c => c.id === 'zs-w'), Object.keys(ml.equip))
    check('自书：被结束回合的角色自己的牌不受影响（主语是马良）',
        other.hand.some(c => c.id === 'zs-o'), other.hand.map(c => c.id))
    check('自书：处理过的获得记录被清空', (ml.gainedCardIdsThisTurn ?? []).length === 0,
        ml.gainedCardIdsThisTurn)
}
{
    const s = build(['maliang', 'liubei'], [], 8314)
    const ml = s.generals[0]
    s.pendingResponseQueue = []
    s.activeGeneralIndex = 0
    s.turnPhase = TurnPhase.ACTION
    s.deck = [card('zs-d1', BasicCardName.PEACH, CardSuit.HEART, 1),
        card('zs-d2', BasicCardName.PEACH, CardSuit.HEART, 2)]
    ml.hand = []
    noteGainedHandCards(s)
    ml.hand.push(card('zs-gain', BasicCardName.PEACH, CardSuit.SPADE, 7))
    const before = ml.hand.length
    noteGainedHandCards(s)
    check('自书：自己回合内（非因自书）获得牌后摸一张', ml.hand.length === before + 1, ml.hand.length)
}

console.log('[巨贾：手牌上限+X，游戏开始时多摸X张（X=体力上限）]')
{
    const s = build(['mizhu', 'liubei'], [], 8321)
    const mz = s.generals[0]
    s.pendingResponseQueue = []
    mz.hp = mz.maxHp - 1
    check('巨贾：手牌上限=体力值+体力上限',
        getHandLimit(mz) === mz.hp + mz.maxHp, `${getHandLimit(mz)} vs ${mz.hp}+${mz.maxHp}`)
}

console.log('[观微：一名角色出牌阶段结束时，若用过至少两张同花色牌，可弃一张令其摸两张并额外出牌阶段]')
{
    const s = build(['panjun', 'liubei', 'zhangfei'], [], 8322)
    const pj = s.generals[0]
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    s.deck = []
    pj.hp = pj.maxHp - 1
    pj.hand = [card('gw-p', BasicCardName.PEACH, CardSuit.HEART, 3)]
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'gw-p' } as any)
    check('观微：使用牌时记录花色（原先 guanweiSuits 没有任何写入点）',
        (pj.guanweiSuits ?? []).includes(CardSuit.HEART), pj.guanweiSuits)
}
{
    const s = build(['panjun', 'liubei', 'zhangfei'], [], 8323)
    const pj = s.generals[0]
    const lb = s.generals[1]
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 1
    s.turnSerial = 8323
    s.deck = [card('gw-d1', BasicCardName.PEACH, CardSuit.HEART, 1),
        card('gw-d2', BasicCardName.PEACH, CardSuit.HEART, 2)]
    lb.guanweiSuits = [CardSuit.HEART, CardSuit.HEART]
    lb.hand = []
    pj.guanweiTurn = undefined
    pj.hand = []
    pj.equip.weapon = card('gw-w', EquipmentCardName.GUDING_BLADE, CardSuit.SPADE, 6,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 2 })
    triggerGuanwei(s, lb)
    check('观微：用过两张同花色牌后询问潘濬', !!findPending(s, 'panjun_guanwei'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    const gwPick = (s.pendingResponseQueue as any[]).find(p =>
        p.context?.skillId === 'panjun_guanwei' && p.type === ResponseType.SKILL_PICK_CARD)
    check('观微：只有装备时也能弃（候选含装备区的牌）',
        (gwPick?.context?.candidateCardIds ?? []).includes('gw-w'), gwPick?.context?.candidateCardIds)
    const handBefore = lb.hand.length
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['gw-w'] } as any)
    check('观微：目标摸两张牌', lb.hand.length === handBefore + 2, lb.hand.length)
    check('观微：目标获得一个额外的出牌阶段', (lb as any).extraActionPhase === true, lb.extraActionPhase)
    check('观微：每回合限一次记在发动者身上', pj.guanweiTurn === s.turnSerial, pj.guanweiTurn)
    s.pendingResponseQueue = []
    triggerGuanwei(s, lb)
    check('观微：同一回合不会问第二次', !findPending(s, 'panjun_guanwei'), queue(s))
}
{
    const s = build(['panjun', 'liubei'], [], 8324)
    s.pendingResponseQueue = []
    s.generals[1].guanweiSuits = [CardSuit.HEART, CardSuit.SPADE]
    triggerGuanwei(s, s.generals[1])
    check('观微：花色不一致不触发', !findPending(s, 'panjun_guanwei'), queue(s))
}
{
    const s = build(['panjun', 'liubei'], [], 8325)
    const pj = s.generals[0]
    s.pendingResponseQueue = []
    s.turnSerial = 8325
    pj.guanweiTurn = undefined
    pj.guanweiSuits = [CardSuit.HEART, CardSuit.HEART]
    pj.hand = [card('gw2-h', BasicCardName.PEACH, CardSuit.SPADE, 4)]
    pj.hp = pj.maxHp
    triggerGuanwei(s, pj)
    check('观微：潘濬自己的出牌阶段结束也能发动（文本是「一名角色」）',
        !!findPending(s, 'panjun_guanwei'), queue(s))
}

console.log('[行图：此牌是上一张的约数则摸一张；是倍数则不计次数]')
{
    const s = build(['peixiu', 'liubei', 'zhangfei'], [], 8326)
    const px = s.generals[0]
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    s.deck = [card('xt-d1', BasicCardName.PEACH, CardSuit.HEART, 1)]
    px.hp = px.maxHp - 2
    px.hand = [card('xt-a', BasicCardName.PEACH, CardSuit.HEART, 6),
        card('xt-b', BasicCardName.PEACH, CardSuit.HEART, 3)]
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'xt-a' } as any)
    check('行图：记录上一张牌的点数', (px as any).xingtuLastPoint === 6, px.xingtuLastPoint)
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'xt-b' } as any)
    check('行图：点数是上一张的约数 → 摸一张',
        s.log.some(l => (l as any).text.includes('约数') && (l as any).text.includes('摸1张牌')),
        s.log.slice(-3).map(l => (l as any).text))
}
{
    const s = build(['peixiu', 'liubei', 'zhangfei'], [], 8327)
    const px = s.generals[0]
    const lb = s.generals[1]
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    s.deck = []
    s.attackUsedThisTurn = 0
    px.hand = [card('xt-c', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('xt-d', BasicCardName.ATTACK, CardSuit.SPADE, 6)]
    lb.hand = []
    lb.hp = lb.maxHp
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'xt-c', targetIndices: [1] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('行图：第一张【杀】正常计入次数', s.attackUsedThisTurn === 1, s.attackUsedThisTurn)
    const second = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'xt-d', targetIndices: [1] } as any)
    check('行图：点数为上一张的倍数 → 这张【杀】不计入次数（旧实现会报「最多使用1张」）',
        !(second as any)?.error && s.attackUsedThisTurn === 1,
        { error: (second as any)?.error, used: s.attackUsedThisTurn })
}

console.log('[贤膺：准备阶段或受伤后摸两张、弃任意张（张数不能重复），牌名全同则回合结束视为使用]')
{
    const s = build(['qinlang', 'liubei', 'zhangfei'], [], 8334)
    const ql = s.generals[0]
    s.pendingResponseQueue = []
    s.turnSerial = 8334
    s.roundSerial = 7
    s.deck = [card('xy-d1', BasicCardName.ATTACK, CardSuit.HEART, 7),
        card('xy-d2', BasicCardName.ATTACK, CardSuit.HEART, 8),
        card('xy-d3', BasicCardName.DODGE, CardSuit.CLUB, 9),
        card('xy-d4', BasicCardName.DODGE, CardSuit.CLUB, 10)]
    ql.hand = []
    ql.equip.weapon = card('xy-w', EquipmentCardName.GUDING_BLADE, CardSuit.SPADE, 6,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 2 })
    ql.xianyingRound = undefined
    ql.qinlang_xianying_discardCounts = undefined
    ql.xianyingEndCards = undefined
    ql.xianyingEndTurn = undefined
    maybeXianyingDamage(s, ql)
    check('贤膺：受到伤害后询问', !!findPending(s, 'qinlang_xianying'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('贤膺：先摸两张牌', ql.hand.length === 2, ql.hand.map(c => c.id))
    const xyPick = (s.pendingResponseQueue as any[]).find(p => p.context?.skillId === 'qinlang_xianying_discard')
    check('贤膺：有装备没手牌时也能弃（上限按手牌+装备算）',
        (xyPick?.context?.count ?? 0) === 3, xyPick?.context?.count)
    const xyFirst = [ql.hand[0].id, ql.hand[1].id]
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: xyFirst } as any)
    check('贤膺：弃置两张同名牌 → 记入回合结束可视为使用',
        (ql.xianyingEndCards ?? []).length === 1 && ql.xianyingEndTurn === s.turnSerial,
        { cards: ql.xianyingEndCards, turn: ql.xianyingEndTurn })
    check('贤膺：本轮弃置过的张数被记下',
        ((ql.qinlang_xianying_discardCounts ?? []) as number[]).includes(2),
        ql.qinlang_xianying_discardCounts)
    check('贤膺：询问允许弃装备', xyPick?.context?.allowEquip === true, xyPick?.context)
    // 同一轮再发动，仍弃 2 张应被拒
    maybeXianyingDamage(s, ql)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    const dupIds = ql.hand.slice(0, 2).map(c => c.id)
    const dup = handleRespond(s, HUMAN_PLAYER_ID, { cardIds: dupIds } as any)
    check('贤膺：不能重复弃「本轮已弃过」的张数', !!(dup as any)?.error, dup)
}

console.log('[去疾：弃两张牌，含黑色则失去1体力，然后令至多X名角色各回复1点]')
{
    const s = build(['simalang', 'liubei', 'zhangfei'], [], 8331)
    const sl = s.generals[0]
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    s.turnSerial = 8331
    s.deck = []
    sl.hp = sl.maxHp
    sl.qujiPhaseKey = undefined
    sl.hand = [card('qj-b', BasicCardName.ATTACK, CardSuit.SPADE, 5),
        card('qj-r', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('qj-r2', BasicCardName.PEACH, CardSuit.HEART, 4)]
    s.generals[1].hp = s.generals[1].maxHp - 1
    const qjRet = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'simalang_quji' } as any)
    check('去疾：发动成功', !(qjRet as any)?.error, qjRet)
    const qjPay = (s.pendingResponseQueue as any[])[0]
    check('去疾：必须正好弃两张牌', qjPay?.context?.exactCount === true, qjPay?.context)
    const qjHpBefore = sl.hp
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['qj-b', 'qj-r'] } as any)
    check('去疾：弃置的牌含黑色 → 自己失去1点体力', sl.hp === qjHpBefore - 1, sl.hp)
    const qjHeal = (s.pendingResponseQueue as any[])[0]
    check('去疾：X 按失去体力之后的体力值算',
        qjHeal?.context?.simalang_quji_x === sl.hp, { x: qjHeal?.context?.simalang_quji_x, hp: sl.hp })
    const qjCands = (qjHeal?.context?.candidateIndices as number[] | undefined) ?? []
    check('去疾：候选只含已受伤的角色',
        qjCands.length > 0 && qjCands.every(i => s.generals[i].hp < s.generals[i].maxHp), qjCands)
    const qjTargetHp = s.generals[1].hp
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 1 } as any)
    check('去疾：所选角色回复1点体力', s.generals[1].hp === qjTargetHp + 1, s.generals[1].hp)
    s.pendingResponseQueue = []
    const qjAgain = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'simalang_quji' } as any)
    check('去疾：出牌阶段限一次', !!(qjAgain as any)?.error, qjAgain)
}
{
    const s = build(['simalang', 'liubei'], [], 8332)
    const sl = s.generals[0]
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    s.turnSerial = 8332
    s.deck = []
    sl.hp = sl.maxHp
    sl.qujiPhaseKey = undefined
    sl.hand = [card('qj2-r1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('qj2-r2', BasicCardName.PEACH, CardSuit.DIAMOND, 4)]
    s.generals[1].hp = s.generals[1].maxHp - 1
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'simalang_quji' } as any)
    const hpBefore2 = sl.hp
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['qj2-r1', 'qj2-r2'] } as any)
    check('去疾：全是红牌则不失去体力', sl.hp === hpBefore2, sl.hp)
}

console.log('[切谏：角色失去最后手牌后，与其各摸一张，然后弃一张或本轮禁发]')
{
    const s = build(['quhuang', 'liubei', 'zhangfei'], [], 8333)
    const qh = s.generals[0]
    const lb = s.generals[1]
    s.pendingResponseQueue = []
    s.turnSerial = 8333
    s.roundSerial = 5
    s.deck = [card('qj-d1', BasicCardName.PEACH, CardSuit.HEART, 1),
        card('qj-d2', BasicCardName.PEACH, CardSuit.HEART, 2)]
    lb.hand = [card('qj-last', BasicCardName.PEACH, CardSuit.HEART, 3)]
    qh.qiejianForbidden = undefined
    qh.qiejianRound = undefined
    syncCardState(s)
    lb.hand = []
    syncCardState(s)
    check('切谏：角色失去最后的手牌后询问屈晃', !!findPending(s, 'quhuang_qiejian'), queue(s))
    const qhBefore = qh.hand.length
    const lbBefore = lb.hand.length
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('切谏：与其各摸一张牌',
        qh.hand.length === qhBefore + 1 && lb.hand.length === lbBefore + 1,
        { qh: qh.hand.length, lb: lb.hand.length })
    check('切谏：然后选择一项',
        (s.pendingResponseQueue as any[])[0]?.context?.skillId === 'quhuang_qiejian_choice',
        queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'discard' } as any)
    const holderAsk = (s.pendingResponseQueue as any[])[0]
    check('切谏：弃谁由屈晃选（不再自动挑低价值牌）',
        holderAsk?.context?.skillId === 'quhuang_qiejian_holder', queue(s))
    check('切谏：候选是屈晃与该角色',
        JSON.stringify(holderAsk?.context?.candidateIndices) === '[0,1]', holderAsk?.context?.candidateIndices)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 1 } as any)
    const qjCardAsk = (s.pendingResponseQueue as any[])[0]
    check('切谏：选牌候选是该角色的牌',
        ((qjCardAsk?.context?.candidateCardIds as string[] | undefined) ?? []).length === 1,
        qjCardAsk?.context?.candidateCardIds)
    const dropId = (qjCardAsk?.context?.candidateCardIds as string[])[0]
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: [dropId] } as any)
    check('切谏：被选的牌进弃牌堆', s.discard.some(c => c.id === dropId), s.discard.map(c => c.id))
}

{
    const s = build(['quhuang', 'liubei'], [], 8335)
    const qh = s.generals[0]
    const lb = s.generals[1]
    s.pendingResponseQueue = []
    s.turnSerial = 8335
    s.roundSerial = 6
    s.deck = [card('qj3-d1', BasicCardName.PEACH, CardSuit.HEART, 1),
        card('qj3-d2', BasicCardName.PEACH, CardSuit.HEART, 2)]
    qh.qiejianForbidden = undefined
    qh.qiejianRound = undefined
    lb.hand = [card('qj3-last', BasicCardName.PEACH, CardSuit.HEART, 3)]
    syncCardState(s)
    lb.hand = []
    syncCardState(s)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'forbid' } as any)
    check('切谏：选禁发则记下该角色与轮次',
        ((qh.qiejianForbidden ?? []) as number[]).includes(1) && qh.qiejianRound === 6,
        { forbidden: qh.qiejianForbidden, round: qh.qiejianRound })
    s.pendingResponseQueue = []
    lb.hand = [card('qj3-last2', BasicCardName.PEACH, CardSuit.HEART, 4)]
    syncCardState(s)
    lb.hand = []
    syncCardState(s)
    check('切谏：本轮内不再对该角色询问', !findPending(s, 'quhuang_qiejian'), queue(s))
}

console.log('[兴化：回复与摸牌互为另一项，且不因本技能循环]')
{
    const s = build(['simalang', 'liubei'], [], 8341)
    const sm = s.generals[0]
    s.pendingResponseQueue = []
    s.deck = [card('xh-d1', BasicCardName.PEACH, CardSuit.HEART, 1),
        card('xh-d2', BasicCardName.PEACH, CardSuit.HEART, 2),
        card('xh-d3', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('xh-d4', BasicCardName.PEACH, CardSuit.HEART, 4)]
    sm.hand = []
    sm.hp = sm.maxHp - 2
    const hp0 = sm.hp
    recoverHp(s, sm, 1)
    check('兴化：回复体力后执行另一项（摸两张牌）', sm.hand.length === 2, sm.hand.length)
    check('兴化：因此技能摸的牌不再回头触发回复（互触发锁）', sm.hp === hp0 + 1, sm.hp)

    s.pendingResponseQueue = []
    sm.hand = []
    sm.hp = sm.maxHp - 2
    const drawn = drawForGeneral(s, sm, 2)
    sm.hand.push(...drawn)
    check('兴化：摸两张牌后执行另一项（回复 1 点体力）', sm.hp === sm.maxHp - 1, sm.hp)
    check('兴化：回复后不再追加摸牌（互触发锁）', sm.hand.length === 2, sm.hand.length)

    s.pendingResponseQueue = []
    sm.hand = []
    sm.hp = sm.maxHp - 2
    const one = drawForGeneral(s, sm, 1)
    sm.hand.push(...one)
    check('兴化：一次只摸 1 张不算「摸两张牌」', sm.hp === sm.maxHp - 2, sm.hp)
}

console.log('[备诛：回合开始可交换相邻选项 / 回合结束执行相邻项并令他人执行另一项]')
{
    const s = build(['sunjun', 'liubei', 'zhangfei'], [], 8342)
    const sj = s.generals[0]
    s.pendingResponseQueue = []
    s.turnSerial = 8342
    sj.beizhuPlan = undefined
    sj.beizhuSwapTurn = undefined
    maybeBeizhuSwap(s, sj)
    check('备诛：回合开始时询问是否交换两个相邻选项', !!findPending(s, 'sunjun_beizhu_swap'), queue(s))
    const swapStr = JSON.stringify(s.pendingResponseQueue[0])
    check('备诛：交换询问给出 swap01 / swap12 / decline 三个动作',
        swapStr.includes('swap01') && swapStr.includes('swap12') && swapStr.includes('decline'), swapStr.slice(0, 160))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'swap01' } as any)
    check('备诛：交换第 1、2 项后顺序变为「弃置牌 / 受到伤害 / 摸牌」',
        JSON.stringify(sj.beizhuPlan) === '[1,0,2]', sj.beizhuPlan)
}
{
    const s = build(['sunjun', 'liubei', 'zhangfei'], [], 8343)
    const sj = s.generals[0]
    const zf = s.generals[2]
    s.pendingResponseQueue = []
    s.turnSerial = 8343
    s.deck = [card('bz-d1', BasicCardName.PEACH, CardSuit.HEART, 1),
        card('bz-d2', BasicCardName.PEACH, CardSuit.HEART, 2),
        card('bz-d3', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('bz-d4', BasicCardName.PEACH, CardSuit.HEART, 4)]
    sj.beizhuPlan = [0, 1, 2]
    sj.beizhuTurn = 8343
    sj.beizhuDamage = 1
    sj.beizhuDiscarded = 0
    sj.beizhuDrawn = 0
    sj.hand = [card('bz-h1', BasicCardName.PEACH, CardSuit.HEART, 5),
        card('bz-h2', BasicCardName.PEACH, CardSuit.HEART, 6),
        card('bz-h3', BasicCardName.PEACH, CardSuit.HEART, 7)]
    zf.hand = []
    const fired = maybeBeizhuTurnEnd(s, sj)
    check('备诛：本回合满足至少一项则回合结束时询问', fired && !!findPending(s, 'sunjun_beizhu_ask'), queue(s))
    const askStr = JSON.stringify(s.pendingResponseQueue[0])
    check('备诛：候选是与已满足项相邻的第 2、3 项（不含已满足的第 1 项）',
        askStr.includes('exec:1') && askStr.includes('exec:2') && !askStr.includes('exec:0'), askStr.slice(0, 240))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'exec:1' } as any)
    check('备诛：执行第 2 项需弃 X=2 张（X 取该项序号）',
        !!findPending(s, 'sunjun_beizhu_discard')
        && Number((s.pendingResponseQueue[0] as any)?.context?.sunjun_beizhu_count) === 2,
        { queue: queue(s), ctx: (s.pendingResponseQueue[0] as any)?.context?.sunjun_beizhu_count })
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['bz-h1', 'bz-h2'] } as any)
    check('备诛：随后令一名角色执行剩余的另一项', !!findPending(s, 'sunjun_beizhu_other'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 2 } as any)
    check('备诛：被指定者执行第 3 项（摸 X=3 张牌）', zf.hand.length === 3, zf.hand.length)
}

console.log('[掣政：对攻击范围不含己的角色用牌弃牌 / 非实体牌伤害后弃其一张牌]')
{
    const s = build(['sunliang_jie', 'liubei', 'zhangfei', 'caocao'], [], 8344)
    const sl = s.generals[0]
    const zf = s.generals[2]
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    s.turnSerial = 8344
    sl.hand = [card('cz-c', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK),
        card('cz-x', BasicCardName.PEACH, CardSuit.HEART, 4)]
    zf.hand = [card('cz-z1', BasicCardName.PEACH, CardSuit.HEART, 5)]
    zf.equip.weapon = undefined
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'cz-c', targetIndices: [2] } as any)
    check('掣政：对攻击范围不含你的角色使用牌时须弃置一张牌',
        !!findPending(s, 'sunliang_jie_chezheng_discard'), queue(s))
}
{
    const s = build(['sunliang_jie', 'liubei', 'zhangfei', 'caocao'], [], 8347)
    const sl = s.generals[0]
    const zf = s.generals[2]
    s.pendingResponseQueue = []
    s.turnSerial = 8347
    sl.hand = [card('cz-x2', BasicCardName.PEACH, CardSuit.HEART, 4)]
    maybeCezhengUse(s, sl, card('cz-p', TrickCardName.DISMANTLE, CardSuit.CLUB, 6, CardCategory.TRICK), [zf])
    check('掣政：弃置询问的候选是自己的一张牌',
        !!findPending(s, 'sunliang_jie_chezheng_discard')
        && JSON.stringify((s.pendingResponseQueue[0] as any)?.context?.candidateCardIds ?? []).includes('cz-x2'),
        (s.pendingResponseQueue[0] as any)?.context?.candidateCardIds)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['cz-x2'] } as any)
    check('掣政：选定后该牌离手并进弃牌堆',
        !sl.hand.some((c) => c.id === 'cz-x2') && s.discard.some((c) => c.id === 'cz-x2'),
        { hand: sl.hand.map((c) => c.id), discard: s.discard.map((c) => c.id) })
}
{
    const s = build(['sunliang_jie', 'liubei', 'zhangfei'], [], 8345)
    const lb = s.generals[1]
    s.pendingResponseQueue = []
    s.turnSerial = 8345
    lb.hp = lb.maxHp
    lb.hand = [card('czv-1', BasicCardName.PEACH, CardSuit.HEART, 6)]
    dealDamage(s, s.generals[2], lb, 1, undefined)
    check('掣政：非实体牌造成的伤害后，可弃置受伤者一张牌',
        !!findPending(s, 'sunliang_jie_chezheng_victim'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['czv-1'] } as any)
    check('掣政：受伤者的牌被弃置', !lb.hand.some((c) => c.id === 'czv-1'), lb.hand.map((c) => c.id))
}
{
    const s = build(['sunliang_jie', 'liubei'], [], 8346)
    const lb = s.generals[1]
    s.pendingResponseQueue = []
    s.turnSerial = 8346
    lb.hp = lb.maxHp
    s.discard.push(card('czr-1', BasicCardName.ATTACK, CardSuit.SPADE, 7))
    dealDamage(s, s.generals[0], lb, 1, 'czr-1')
    check('掣政：实体牌造成的伤害不触发（文本限定非实体牌）',
        !findPending(s, 'sunliang_jie_chezheng_victim'), queue(s))
}

console.log('[剑合：重铸同名牌/装备牌 → 目标二选一；每名角色每出牌阶段限一次]')
{
    const s = build(['zhanghua', 'liubei', 'zhangfei'], [], 8351)
    const zh = s.generals[0]
    const lb = s.generals[1]
    s.pendingResponseQueue = []
    s.turnSerial = 8351
    s.turnPhase = TurnPhase.ACTION
    s.actionPhaseSerial = 0
    s.activeGeneralIndex = 0
    s.deck = [card('jh-d1', BasicCardName.PEACH, CardSuit.HEART, 1),
        card('jh-d2', BasicCardName.PEACH, CardSuit.HEART, 2),
        card('jh-d3', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('jh-d4', BasicCardName.PEACH, CardSuit.HEART, 4)]
    zh.hand = [card('jh-a', BasicCardName.ATTACK, CardSuit.SPADE, 5),
        card('jh-b', BasicCardName.ATTACK, CardSuit.CLUB, 6)]
    zh.jianhePhaseKey = undefined
    zh.jianheTargetsPhase = undefined
    lb.hand = [card('jh-l1', BasicCardName.PEACH, CardSuit.HEART, 7)]
    lb.hp = lb.maxHp
    const hp0 = lb.hp
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhanghua_jianhe', targetIndices: [1], cardIds: ['jh-a', 'jh-b'] } as any)
    check('剑合：重铸两张同名牌后摸等量张', zh.hand.length === 2 && !zh.hand.some((c) => c.id === 'jh-a'),
        zh.hand.map((c) => c.id))
    check('剑合：令目标在「重铸 / 雷伤」中二选一', !!findPending(s, 'zhanghua_jianhe_choice'), queue(s))
    handleRespond(s, lb.playerId, { action: 'damage' } as any)
    check('剑合：目标选伤害则受 1 点雷电伤害', lb.hp === hp0 - 1, lb.hp)

    zh.hand = [card('jh-c', BasicCardName.ATTACK, CardSuit.SPADE, 8),
        card('jh-d', BasicCardName.ATTACK, CardSuit.CLUB, 9)]
    const again = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhanghua_jianhe', targetIndices: [1], cardIds: ['jh-c', 'jh-d'] } as any)
    check('剑合：同一出牌阶段对同一角色限一次', !!again && !!(again as any).error, again)

    s.actionPhaseSerial = 1
    const nextPhase = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhanghua_jianhe', targetIndices: [1], cardIds: ['jh-c', 'jh-d'] } as any)
    check('剑合：额外出牌阶段重新计数（修复：名单按阶段键重置）',
        !nextPhase || !(nextPhase as any).error, nextPhase)
    s.pendingResponseQueue = []
}

console.log('[谬焰：黑牌当【火攻】；阳造成伤害收回展示牌，阴没造成伤害则本轮失效]')
{
    const s = build(['wangguan', 'liubei'], [], 8352)
    const wg = s.generals[0]
    const lb = s.generals[1]
    s.pendingResponseQueue = []
    s.turnSerial = 8352
    s.roundSerial = 12
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    s.deck = []
    wg.hand = [card('my-black', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('my-same', BasicCardName.PEACH, CardSuit.SPADE, 8)]
    wg.miaoyanYang = true
    wg.miaoyanDisabledRound = undefined
    wg.miaoyanAwaitCardId = undefined
    wg.miaoyanShownIds = []
    lb.hand = [card('my-show', BasicCardName.DODGE, CardSuit.SPADE, 9),
        card('my-x', BasicCardName.PEACH, CardSuit.HEART, 2)]
    lb.hp = lb.maxHp
    const hp0 = lb.hp
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'wangguan_miaoyan', targetIndices: [1], cardIds: ['my-black'] } as any)
    if (s.negateWindow) resolveNegateWindow(s)
    check('谬焰：黑色牌当【火攻】，询问目标展示手牌',
        (s.pendingResponseQueue as any[]).some((p) => p.type === ResponseType.FIRE_ATTACK_SHOW), queue(s))
    handleRespond(s, lb.playerId, { cardId: 'my-show' } as any)
    handleRespond(s, wg.playerId, { cardId: 'my-same' } as any)
    check('谬焰：火攻造成 1 点伤害', lb.hp === hp0 - 1, lb.hp)
    check('谬焰：阳项收回本阶段展示过的手牌', wg.hand.some((c) => c.id === 'my-show'), wg.hand.map((c) => c.id))
    check('谬焰：造成伤害后转换态转为阴', (wg as any).miaoyanYang === false, (wg as any).miaoyanYang)
}
{
    const s = build(['wangguan', 'liubei'], [], 8353)
    const wg = s.generals[0]
    const lb = s.generals[1]
    s.pendingResponseQueue = []
    s.turnSerial = 8353
    s.roundSerial = 13
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    s.deck = []
    wg.hand = [card('my2-black', BasicCardName.ATTACK, CardSuit.CLUB, 4)]
    wg.miaoyanYang = false
    wg.miaoyanDisabledRound = undefined
    wg.miaoyanAwaitCardId = undefined
    lb.hand = [card('my2-show', BasicCardName.DODGE, CardSuit.HEART, 6)]
    lb.hp = lb.maxHp
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'wangguan_miaoyan', targetIndices: [1], cardIds: ['my2-black'] } as any)
    if (s.negateWindow) resolveNegateWindow(s)
    handleRespond(s, lb.playerId, { cardId: 'my2-show' } as any)
    // 没有同花色手牌时仍需使用者确认放弃（同三国杀 OL），不能再静默自动取消
    handleRespond(s, wg.playerId, {} as any)
    check('谬焰：阴态且没造成伤害 → 本轮此技能失效', wg.miaoyanDisabledRound === 13, wg.miaoyanDisabledRound)
    check('谬焰：失效后转换态回到阳', (wg as any).miaoyanYang === true, (wg as any).miaoyanYang)
}

console.log('[去惑：每回合第一次不因使用/打出/弃置失去【酒】或装备后令同族回复 1 点]')
{
    const s = build(['yangxiu_zu', 'liubei'], [], 8354)
    const yx = s.generals[0]
    s.pendingResponseQueue = []
    s.turnSerial = 8354
    s.roundSerial = 14
    s.deck = []
    yx.hand = [card('qh-wine', BasicCardName.WINE, CardSuit.SPADE, 9),
        card('qh-e', BasicCardName.PEACH, CardSuit.HEART, 3)]
    yx.quhuoTurn = undefined
    syncCardState(s)
    yx.hp = yx.maxHp - 1
    const wi = yx.hand.findIndex((c) => c.id === 'qh-wine')
    yx.hand.splice(wi, 1)
    syncCardState(s)
    check('去惑：失去【酒】且不因使用/弃置 → 询问同族角色回复', !!findPending(s, 'yang_zu_quhuo'), queue(s))
    const quhuoStr = JSON.stringify(s.pendingResponseQueue[0])
    check('去惑：候选为同族角色', quhuoStr.includes('quhuo_0') && !quhuoStr.includes('quhuo_1'), quhuoStr.slice(0, 180))
    handleRespond(s, yx.playerId, { action: 'quhuo_0' } as any)
    check('去惑：所选角色回复 1 点体力', yx.hp === yx.maxHp, yx.hp)
}
{
    const s = build(['yangxiu_zu', 'liubei'], [], 8355)
    const yx = s.generals[0]
    s.pendingResponseQueue = []
    s.turnSerial = 8355
    s.roundSerial = 15
    yx.hand = [card('qh-eq', EquipmentCardName.GUDING_BLADE, CardSuit.SPADE, 5, CardCategory.EQUIPMENT,
        { equipSlot: EquipSlot.WEAPON, attackRange: 2 })]
    yx.quhuoTurn = undefined
    syncCardState(s)
    const ei = yx.hand.findIndex((c) => c.id === 'qh-eq')
    const [eq] = yx.hand.splice(ei, 1)
    yx.equip.weapon = eq
    syncCardState(s)
    check('去惑：使用装备牌（进装备区）不算「不因使用而失去」',
        !findPending(s, 'yang_zu_quhuo'), queue(s))
}

console.log('[泽烈：同族角色失去场上最后一张牌 → 令其下次摸牌后额外摸 / 下次弃牌后额外弃]')
{
    const s = build(['luyusheng_zu', 'lujing_zu', 'liubei'], [], 8361)
    const ly = s.generals[0]
    const lj = s.generals[1]
    s.pendingResponseQueue = []
    s.turnSerial = 8361
    s.roundSerial = 21
    lj.hand = [card('zl-1', BasicCardName.PEACH, CardSuit.HEART, 1),
        card('zl-2', BasicCardName.PEACH, CardSuit.HEART, 2),
        card('zl-3', BasicCardName.PEACH, CardSuit.HEART, 3)]
    lj.zelieTurn = undefined
    lj.zeliePenaltyTurn = undefined
    lj.equip.weapon = card('zl-w', EquipmentCardName.GUDING_BLADE, CardSuit.SPADE, 6, CardCategory.EQUIPMENT,
        { equipSlot: EquipSlot.WEAPON, attackRange: 2 })
    syncCardState(s)
    lj.equip.weapon = undefined
    syncCardState(s)
    check('泽烈：同族角色失去场上最后一张牌后询问', !!findPending(s, 'lu_zu_zelie'), queue(s))
    const zlStr = JSON.stringify(s.pendingResponseQueue[0])
    check('泽烈：给出「下次摸牌额外摸一张」与「下次弃牌额外弃一张」两种选项',
        zlStr.includes('zelie_1_draw') && zlStr.includes('zelie_1_discard'), zlStr.slice(0, 260))
    handleRespond(s, ly.playerId, { action: 'zelie_1_discard' } as any)
    check('泽烈：选弃牌分支则记在这次弃牌上', lj.zeliePenaltyTurn === 8361, lj.zeliePenaltyTurn)
    const handBefore = lj.hand.length
    const [zlDrop] = lj.hand.splice(0, 1)
    discardCardsOf(s, lj, [zlDrop])
    const extraPick = findPending(s, 'zelie_extra_discard')
    check('泽烈：额外弃置哪张牌由本人选择（不是引擎代选）', !!extraPick, queue(s))
    if (extraPick && lj.hand.length > 0) {
        handleRespond(s, lj.playerId, { cardIds: [lj.hand[0].id] } as any)
    }
    check('泽烈：那一次弃牌后额外再弃一张', lj.hand.length === handBefore - 2, lj.hand.length)
}

console.log('[势斩：出牌阶段限两次，令一名其他角色视为对你使用一张【决斗】]')
{
    const s = build(['huaxiong_jie', 'liubei', 'zhangfei'], [], 8362)
    const hx = s.generals[0]
    s.pendingResponseQueue = []
    s.turnSerial = 8362
    s.turnPhase = TurnPhase.ACTION
    s.actionPhaseSerial = 0
    s.activeGeneralIndex = 0
    hx.shizhanPhaseKey = undefined
    hx.shizhanCount = 0
    hx.hand = []
    const szArgs = { skillId: 'huaxiong_shizhan', targetIndices: [1] } as any
    handleUseSkill(s, HUMAN_PLAYER_ID, szArgs)
    check('势斩：令目标视为对华雄使用【决斗】',
        s.log.some((l: any) => String(l.text ?? '').includes('【势斩】')), s.log.slice(-3).map((l: any) => l.text))
    s.pendingResponseQueue = []
    s.negateWindow = undefined
    handleUseSkill(s, HUMAN_PLAYER_ID, szArgs)
    s.pendingResponseQueue = []
    s.negateWindow = undefined
    check('势斩：本阶段已用两次', hx.shizhanCount === 2, hx.shizhanCount)
    const third = handleUseSkill(s, HUMAN_PLAYER_ID, szArgs)
    check('势斩：第三次被拒（出牌阶段限两次）', !!third && !!(third as any).error, third)
    s.pendingResponseQueue = []
    s.actionPhaseSerial = 1
    const nextPhase = handleUseSkill(s, HUMAN_PLAYER_ID, szArgs)
    check('势斩：额外出牌阶段重新给两次（修复：按阶段键计数）',
        !nextPhase || !(nextPhase as any).error, nextPhase)
    s.pendingResponseQueue = []
    s.negateWindow = undefined
}

console.log('[双雄：摸牌阶段结束弃牌定颜色 / 结束阶段获得造成伤害的牌]')
{
    const s = build(['yanliangwenchou_jie', 'liubei'], [], 8363)
    const yl = s.generals[0]
    s.pendingResponseQueue = []
    s.turnSerial = 8363
    s.roundSerial = 22
    s.deck = [card('sx-d1', BasicCardName.PEACH, CardSuit.HEART, 4),
        card('sx-d2', BasicCardName.PEACH, CardSuit.HEART, 5)]
    yl.hand = [card('sx-a', BasicCardName.PEACH, CardSuit.HEART, 6),
        card('sx-b', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    yl.shuangxiongColor = undefined
    const fired = runDrawPhaseEndSkills(s, yl, true)
    check('双雄：摸牌阶段结束时询问是否弃一张牌', fired && !!findPending(s, 'yanliang_shuangxiong'), queue(s))
    handleRespond(s, yl.playerId, { action: 'confirm' } as any)
    check('双雄：确认后由本人挑要弃的牌', !!findPending(s, 'yanliang_shuangxiong_discard'), queue(s))
    handleRespond(s, yl.playerId, { cardIds: ['sx-a'] } as any)
    check('双雄：弃红牌后本回合黑牌可当【决斗】', yl.shuangxiongColor === 'black', yl.shuangxiongColor)
}
{
    const s = build(['yanliangwenchou_jie', 'liubei'], [], 8364)
    const yl = s.generals[0]
    s.pendingResponseQueue = []
    s.turnSerial = 8364
    s.discard.push(card('sx-dmg', BasicCardName.ATTACK, CardSuit.SPADE, 8))
    yl.damagedCardIds = ['sx-dmg']
    yl.hand = []
    runEndPhaseSkills(s, yl)
    check('双雄：结束阶段获得本回合对你造成伤害的牌',
        yl.hand.some((c) => c.id === 'sx-dmg'), yl.hand.map((c) => c.id))
}

console.log('[绝境：锁定技，手牌上限+2；进入 / 脱离濒死各摸一张]')
{
    const s = build(['zhaoyun_shen', 'liubei'], [], 8371)
    const zy = s.generals[0]
    s.pendingResponseQueue = []
    s.turnSerial = 8371
    s.deck = [card('jj-1', BasicCardName.PEACH, CardSuit.HEART, 1),
        card('jj-2', BasicCardName.PEACH, CardSuit.HEART, 2),
        card('jj-3', BasicCardName.PEACH, CardSuit.HEART, 3)]
    zy.hp = 2
    zy.hand = []
    zy.juejingDying = undefined
    check('绝境：手牌上限 = 体力值 + 2', getHandLimit(zy) === zy.hp + 2, getHandLimit(zy))
    triggerJuejing(s, zy, 'enter')
    check('绝境：进入濒死摸一张牌', zy.hand.length === 1, zy.hand.length)
    triggerJuejing(s, zy, 'enter')
    check('绝境：同一次濒死不重复摸', zy.hand.length === 1, zy.hand.length)
    triggerJuejing(s, zy, 'leave')
    check('绝境：脱离濒死再摸一张牌', zy.hand.length === 2, zy.hand.length)
    triggerJuejing(s, zy, 'leave')
    check('绝境：没进入过就不算脱离', zy.hand.length === 2, zy.hand.length)
}

console.log('[镇军：准备阶段弃一名角色 X 张牌，然后二选一]')
{
    const s = build(['yujin_jie', 'liubei', 'zhangfei'], [], 8372)
    const yj = s.generals[0]
    const lb = s.generals[1]
    s.pendingResponseQueue = []
    s.turnSerial = 8372
    s.deck = [card('zj-d1', BasicCardName.PEACH, CardSuit.HEART, 1),
        card('zj-d2', BasicCardName.PEACH, CardSuit.HEART, 2)]
    yj.hand = [card('zj-y1', BasicCardName.PEACH, CardSuit.HEART, 3)]
    lb.hp = 3
    lb.hand = [card('zj-a', BasicCardName.PEACH, CardSuit.HEART, 4),
        card('zj-b', BasicCardName.PEACH, CardSuit.HEART, 5),
        card('zj-c', BasicCardName.PEACH, CardSuit.HEART, 6),
        card('zj-d', BasicCardName.PEACH, CardSuit.HEART, 7),
        card('zj-e', BasicCardName.PEACH, CardSuit.HEART, 8)]
    lb.equip.weapon = undefined
    lb.equip.armor = undefined
    lb.zhenjunEndDraws = undefined
    maybeZhenjunPrepare(s, yj)
    check('镇军：准备阶段询问是否发动', !!findPending(s, 'yujin_jie_zhenjun_ask'), queue(s))
    handleRespond(s, yj.playerId, { action: 'accept' } as any)
    check('镇军：选择一名有牌的角色', !!findPending(s, 'yujin_jie_zhenjun_target'), queue(s))
    handleRespond(s, yj.playerId, { targetIndices: [1] } as any)
    const zjDiscard = findPending(s, 'yujin_jie_zhenjun_discard')
    check('镇军：X = 手牌数 - 体力值（5-3=2），由发动者选 2 张牌弃置',
        !!zjDiscard && Number((zjDiscard.context as any).count) === 2
        && ((zjDiscard.context as any).candidateCardIds as string[]).length === 5, queue(s))
    if (zjDiscard) handleRespond(s, yj.playerId, { cardIds: ['zj-b', 'zj-e'] } as any)
    check('镇军：弃置发动者所选的 2 张目标手牌',
        lb.hand.length === 3 && !lb.hand.some(c => c.id === 'zj-b' || c.id === 'zj-e'),
        { hand: lb.hand.map(c => c.id), queue: queue(s) })
    check('镇军：无装备牌时随后二选一', !!findPending(s, 'yujin_jie_zhenjun_mode'), queue(s))
    const modeStr = JSON.stringify(s.pendingResponseQueue[0])
    check('镇军：选项二按 X 计算为 2 张', modeStr.includes('"yujin_jie_zhenjun_x":2'), modeStr.slice(0, 300))
    handleRespond(s, yj.playerId, { action: 'endDraw' } as any)
    check('镇军：选第二项立即摸 X 张牌', lb.hand.length === 5, lb.hand.length)
}
console.log('[毅重：体力不小于你的角色对你用黑【杀】→ 无效；你用黑【杀】指定手牌不多于你的角色 → 不能响应]')
{
    const s = build(['yujin_jie', 'liubei'], [], 8373)
    const yj = s.generals[0]
    const lb = s.generals[1]
    s.pendingResponseQueue = []
    s.turnSerial = 8373
    yj.hp = 3
    lb.hp = 4
    s.discard.push(card('yz-black', BasicCardName.ATTACK, CardSuit.SPADE, 5))
    const hpBefore = yj.hp
    dealDamage(s, lb, yj, 1, 'yz-black')
    check('毅重①：体力不小于你的角色用黑色【杀】→ 伤害无效', yj.hp === hpBefore, yj.hp)

    s.pendingResponseQueue = []
    s.discard.push(card('yz-red', BasicCardName.ATTACK, CardSuit.HEART, 4))
    const hp2 = yj.hp
    dealDamage(s, lb, yj, 1, 'yz-red')
    check('毅重①：红色【杀】照常造成伤害', yj.hp === hp2 - 1, yj.hp)
}
{
    const s = build(['yujin_jie', 'liubei', 'zhangfei'], [], 8374)
    const yj = s.generals[0]
    const lb = s.generals[1]
    s.pendingResponseQueue = []
    s.turnSerial = 8374
    yj.hand = [card('yz-y1', BasicCardName.PEACH, CardSuit.HEART, 1)]
    lb.hand = [card('yz-l1', BasicCardName.PEACH, CardSuit.HEART, 2)]
    const blackSlash = card('yz-s1', BasicCardName.ATTACK, CardSuit.SPADE, 6)
    maybeYizhongUnavoidable(s, yj, blackSlash, [lb])
    check('毅重②：黑【杀】指定手牌数不大于你的角色 → 此牌不能被响应',
        (blackSlash as any).unavoidable === true, (blackSlash as any).unavoidable)

    lb.hand = [card('yz-l2', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('yz-l3', BasicCardName.PEACH, CardSuit.HEART, 4)]
    const blackSlash2 = card('yz-s2', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    maybeYizhongUnavoidable(s, yj, blackSlash2, [lb])
    check('毅重②：目标手牌数更多则不生效', (blackSlash2 as any).unavoidable !== true, (blackSlash2 as any).unavoidable)

    const redSlash = card('yz-s3', BasicCardName.ATTACK, CardSuit.HEART, 8)
    lb.hand = [card('yz-l4', BasicCardName.PEACH, CardSuit.HEART, 5)]
    maybeYizhongUnavoidable(s, yj, redSlash, [lb])
    check('毅重②：红色【杀】不生效', (redSlash as any).unavoidable !== true, (redSlash as any).unavoidable)
}

console.log('[固政：每阶段限一次，其他角色弃置至少两张牌后交还其一、获得其余]')
{
    const s = build(['zhangzhaozhanghong_jie', 'liubei', 'zhangfei'], [], 8381)
    const zz = s.generals[0]
    const lb = s.generals[1]
    s.pendingResponseQueue = []
    s.turnSerial = 8381
    s.turnPhase = TurnPhase.DISCARD
    s.activeGeneralIndex = 1
    s.actionPhaseSerial = 0
    zz.guzhengPhaseKey = undefined
    zz.hand = []
    lb.hp = 1
    lb.hand = [card('gz-a', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('gz-b', BasicCardName.PEACH, CardSuit.HEART, 8),
        card('gz-x', BasicCardName.PEACH, CardSuit.HEART, 9)]
    handleDiscard(s, lb.playerId, ['gz-a', 'gz-b'])
    check('固政：其他角色弃置至少两张牌后询问', !!findPending(s, 'zhangzhao_guzheng'), queue(s))
    const gzStr = s.pendingResponseQueue[0] ? JSON.stringify(s.pendingResponseQueue[0]) : ''
    check('固政：选项是其中每一张牌（交给该角色）',
        gzStr.includes('return:gz-a') && gzStr.includes('return:gz-b'), gzStr.slice(0, 220))
    handleRespond(s, zz.playerId, { action: 'return:gz-a' } as any)
    check('固政：交还一张给弃牌的角色', lb.hand.some((c) => c.id === 'gz-a'), lb.hand.map((c) => c.id))
    check('固政：其余牌归自己', zz.hand.some((c) => c.id === 'gz-b'), zz.hand.map((c) => c.id))

    // 同一阶段再来一次：不应再询问
    s.pendingResponseQueue = []
    lb.hand = [card('gz-c', BasicCardName.PEACH, CardSuit.HEART, 4),
        card('gz-d', BasicCardName.PEACH, CardSuit.HEART, 5),
        card('gz-y', BasicCardName.PEACH, CardSuit.HEART, 10)]
    handleDiscard(s, lb.playerId, ['gz-c', 'gz-d'])
    check('固政：同一阶段限一次', !findPending(s, 'zhangzhao_guzheng'), queue(s))

    // 新的一个弃牌阶段（下一回合）：应重新可发动
    s.pendingResponseQueue = []
    s.turnSerial = 8382
    s.turnPhase = TurnPhase.DISCARD
    s.activeGeneralIndex = 1
    lb.hand = [card('gz-e', BasicCardName.PEACH, CardSuit.HEART, 6),
        card('gz-f', BasicCardName.PEACH, CardSuit.HEART, 7),
        card('gz-z', BasicCardName.PEACH, CardSuit.HEART, 11)]
    handleDiscard(s, lb.playerId, ['gz-e', 'gz-f'])
    check('固政：进入新的阶段后可再发动（按阶段键计数，非回合级残留）',
        !!findPending(s, 'zhangzhao_guzheng'), queue(s))
    s.pendingResponseQueue = []
}

console.log('[良姻：有牌移出游戏 / 游戏外的牌进入手牌区，由周妃选一名角色摸或弃]')
{
    const s = build(['zhoufei_jie', 'liubei', 'zhangfei'], [], 8382)
    const zf = s.generals[0]
    const lb = s.generals[1]
    s.pendingResponseQueue = []
    s.turnSerial = 8382
    s.deck = [card('ly-d1', BasicCardName.PEACH, CardSuit.HEART, 1),
        card('ly-d2', BasicCardName.PEACH, CardSuit.HEART, 2)]
    zf.hand = [card('ly-z1', BasicCardName.PEACH, CardSuit.HEART, 3)]
    zf.skillsUsedThisTurn = []
    lb.hand = [card('ly-l1', BasicCardName.PEACH, CardSuit.HEART, 4),
        card('ly-l2', BasicCardName.PEACH, CardSuit.HEART, 5),
        card('ly-l3', BasicCardName.PEACH, CardSuit.HEART, 6)]
    triggerLiangyin(s, 'out')
    check('良姻①：有牌移出游戏时询问', !!findPending(s, 'zhoufei_liangyin_out'), queue(s))
    const lyOut = JSON.stringify(s.pendingResponseQueue[0])
    check('良姻①：候选只含手牌数大于周妃的其他角色',
        lyOut.includes('"candidateIndices":[1]'), lyOut.slice(0, 240))
    const lbBefore = lb.hand.length
    handleRespond(s, zf.playerId, { targetIndex: 1 } as any)
    check('良姻①：被选中的角色摸一张牌', lb.hand.length === lbBefore + 1, lb.hand.length)

    s.pendingResponseQueue = []
    zf.skillsUsedThisTurn = []
    zf.hand = [card('ly-z2', BasicCardName.PEACH, CardSuit.HEART, 7),
        card('ly-z3', BasicCardName.PEACH, CardSuit.HEART, 8)]
    lb.hand = [card('ly-l4', BasicCardName.PEACH, CardSuit.HEART, 9)]
    s.generals[2].hand = [card('ly-h1', BasicCardName.PEACH, CardSuit.HEART, 10),
        card('ly-h2', BasicCardName.PEACH, CardSuit.HEART, 11),
        card('ly-h3', BasicCardName.PEACH, CardSuit.HEART, 12)]
    triggerLiangyin(s, 'in')
    check('良姻②：游戏外的牌进入手牌区时询问', !!findPending(s, 'zhoufei_liangyin_in'), queue(s))
    const lyIn = JSON.stringify(s.pendingResponseQueue[0])
    check('良姻②：候选只含手牌数小于周妃的其他角色',
        lyIn.includes('"candidateIndices":[1]'), lyIn.slice(0, 240))
    handleRespond(s, zf.playerId, { targetIndex: 1 } as any)
    const lyDiscard = findPending(s, 'zhoufei_liangyin_discard')
    check('良姻②：选定弃牌角色后由其自己选择弃置一张手牌',
        !!lyDiscard && lyDiscard.targetGeneralIndex === 1, queue(s))
    handleRespond(s, lb.playerId, { cardIds: ['ly-l4'] } as any)
    check('良姻②：被选中的角色弃置一张牌', lb.hand.length === 0 && s.discard.some(c => c.id === 'ly-l4'),
        JSON.stringify({ hand: lb.hand.map(c => c.id), disc: s.discard.map(c => c.id) }))
}

console.log('[酣战：拼点开始时令对方随机拼点 / 拼点结束获得点数最大的【杀】]')
{
    const s = build(['taishici_jie', 'liubei', 'zhangfei'], [], 8383)
    const ts = s.generals[0]
    const lb = s.generals[1]
    s.pendingResponseQueue = []
    s.pindian = undefined
    ts.hand = [card('hz-s1', BasicCardName.ATTACK, CardSuit.SPADE, 5)]
    lb.hand = [card('hz-l1', BasicCardName.ATTACK, CardSuit.HEART, 9),
        card('hz-l2', BasicCardName.PEACH, CardSuit.HEART, 2)]
    const hzStarted = pindianStart(s, ts, lb, 'test_pindian', '拼点')
    check('酣战①：拼点开始时询问', hzStarted && !!findPending(s, 'taishici_hanzhan'), queue(s))
    handleRespond(s, ts.playerId, { action: 'confirm' } as any)
    check('酣战①：确认后对方改为随机的一张手牌拼点',
        (s.pindian as any)?.extra?.hanzhanRandom === true, JSON.stringify((s.pindian as any)?.extra))
    s.pendingResponseQueue = []
    s.pindian = undefined
}
{
    const s = build(['taishici_jie', 'liubei', 'zhangfei'], [], 8384)
    const ts = s.generals[0]
    const lb = s.generals[1]
    s.pendingResponseQueue = []
    s.discard = []
    ts.hand = []
    const hzSmall = card('hz-i', BasicCardName.ATTACK, CardSuit.SPADE, 5)
    const hzBig = card('hz-o', BasicCardName.ATTACK, CardSuit.HEART, 9)
    s.pindian = {
        initiatorIndex: 0, opponentIndex: 1, skillId: 'test_pindian', skillName: '拼点',
        stage: 'resolve', extra: {},
    } as any
    resolvePindian(s, hzSmall, hzBig)
    check('酣战②：拼点结束后询问（点数最大的【杀】）',
        !!findPending(s, 'taishici_hanzhan_gain'), queue(s))
    const hzCtx = s.pendingResponseQueue[0] ? JSON.stringify(s.pendingResponseQueue[0]) : ''
    check('酣战②：只给点数最大的那张【杀】', hzCtx.includes('hz-o'), hzCtx.slice(0, 200))
    handleRespond(s, ts.playerId, { action: 'confirm' } as any)
    check('酣战②：确认后获得该【杀】', ts.hand.some((c) => c.id === 'hz-o'), ts.hand.map((c) => c.id))
    s.pendingResponseQueue = []
}

console.log('[解悬：阳红牌当【顺手牵羊】/ 阴黑牌当【过河拆桥】，限定技只能一次]')
{
    const s = build(['wangyun_zu', 'liubei', 'zhangfei'], [], 8385)
    const wy = s.generals[0]
    const lb = s.generals[1]
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    wy.jiexuanYang = true
    wy.usedLimitedSkills = []
    wy.hand = [card('jx-red', BasicCardName.PEACH, CardSuit.HEART, 4),
        card('jx-black', BasicCardName.PEACH, CardSuit.SPADE, 5)]
    lb.hand = [card('jx-l1', BasicCardName.PEACH, CardSuit.HEART, 6),
        card('jx-l2', BasicCardName.PEACH, CardSuit.HEART, 7)]
    const jxWrongColor = handleUseSkill(s, wy.playerId, {
        skillId: 'wangyun_zu_jiexuan', cardIds: ['jx-black'], targetIndices: [1],
    } as any)
    check('解悬阳：黑色牌不能发动（需要红色牌）',
        !!(jxWrongColor && 'error' in jxWrongColor), JSON.stringify(jxWrongColor))
    const jxYang = handleUseSkill(s, wy.playerId, {
        skillId: 'wangyun_zu_jiexuan', cardIds: ['jx-red'], targetIndices: [1],
    } as any)
    check('解悬阳：红色牌当【顺手牵羊】可以使用', !(jxYang && 'error' in jxYang), JSON.stringify(jxYang))
    if (s.negateWindow) resolveNegateWindow(s)
    check('解悬：发动后翻转为阴', (wy as any).jiexuanYang === false, String((wy as any).jiexuanYang))
    check('解悬：限定技已记入已用', wy.usedLimitedSkills.includes('wangyun_zu_jiexuan'), wy.usedLimitedSkills.join(','))
    const jxAgain = handleUseSkill(s, wy.playerId, {
        skillId: 'wangyun_zu_jiexuan', cardIds: ['jx-black'], targetIndices: [1],
    } as any)
    check('解悬：限定技只能用一次', !!(jxAgain && 'error' in jxAgain), JSON.stringify(jxAgain))
    s.pendingResponseQueue = []
}
{
    // 阴形态：黑牌当【过河拆桥】，红牌不再可用
    const s = build(['wangyun_zu', 'liubei', 'zhangfei'], [], 8386)
    const wy = s.generals[0]
    const lb = s.generals[1]
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    wy.jiexuanYang = false
    wy.usedLimitedSkills = []
    wy.hand = [card('jx2-red', BasicCardName.PEACH, CardSuit.HEART, 4),
        card('jx2-black', BasicCardName.PEACH, CardSuit.CLUB, 5)]
    lb.hand = [card('jx2-l1', BasicCardName.PEACH, CardSuit.HEART, 6)]
    const jx2Wrong = handleUseSkill(s, wy.playerId, {
        skillId: 'wangyun_zu_jiexuan', cardIds: ['jx2-red'], targetIndices: [1],
    } as any)
    check('解悬阴：红色牌不能发动（需要黑色牌）',
        !!(jx2Wrong && 'error' in jx2Wrong), JSON.stringify(jx2Wrong))
    const jx2Yin = handleUseSkill(s, wy.playerId, {
        skillId: 'wangyun_zu_jiexuan', cardIds: ['jx2-black'], targetIndices: [1],
    } as any)
    check('解悬阴：黑色牌当【过河拆桥】可以使用', !(jx2Yin && 'error' in jx2Yin), JSON.stringify(jx2Yin))
    if (s.negateWindow) resolveNegateWindow(s)
    check('解悬：拆牌落在目标的弃置询问上',
        s.pendingResponseQueue.length > 0
        && JSON.stringify(s.pendingResponseQueue[0]).includes('"trickType":"dismantle"'),
        s.pendingResponseQueue[0] ? JSON.stringify(s.pendingResponseQueue[0]).slice(0, 200) : '空队列')
    s.pendingResponseQueue = []
}

console.log('[铭戒：选人后二选一，①额外目标到其下个回合结束失效]')
{
    const s = build(['wangyun_zu', 'liubei', 'zhangfei'], [], 8387)
    const wy = s.generals[0]
    const lb = s.generals[1]
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    wy.usedLimitedSkills = []
    wy.mingjieExtraIndex = undefined
    wy.mingjieTargetIndex = undefined
    const mjUse = handleUseSkill(s, wy.playerId, {
        skillId: 'wangyun_zu_mingjie', targetIndices: [1],
    } as any)
    check('铭戒：发动后弹出二选一', !(mjUse && 'error' in mjUse) && !!findPending(s, 'wangyun_zu_mingjie_choice'), queue(s))
    const mjOpts = s.pendingResponseQueue[0] ? JSON.stringify(s.pendingResponseQueue[0]) : ''
    check('铭戒：两项分别是额外目标 / 复用弃牌', mjOpts.includes('"extra"') && mjOpts.includes('"reuse"'), mjOpts.slice(0, 240))
    handleRespond(s, wy.playerId, { action: 'extra' } as any)
    check('铭戒①：记下被标记角色', (wy as any).mingjieExtraIndex === 1, String((wy as any).mingjieExtraIndex))
    // ①使用单目标牌时可额外选中被标记角色
    const mjTargets = [s.generals[2]]
    maybeMingjieExtraTarget(s, wy, mjTargets)
    check('铭戒①：单目标牌额外选择该角色为目标',
        mjTargets.length === 2 && mjTargets[1] === s.generals[1], mjTargets.map((g) => g.generalId).join(','))
    // 被标记角色的回合结束 → ①失效
    maybeMingjieEndUse(s, lb)
    check('铭戒①：其下个回合结束后失效（修复：原先永久有效）',
        (wy as any).mingjieExtraIndex === undefined, String((wy as any).mingjieExtraIndex))
    s.pendingResponseQueue = []
}
{
    // ②复用：被标记角色回合结束时可以从弃牌堆使用一张本回合的牌
    const s = build(['wangyun_zu', 'liubei', 'zhangfei'], [], 8388)
    const wy = s.generals[0]
    const lb = s.generals[1]
    s.pendingResponseQueue = []
    s.turnSerial = 8388
    wy.usedLimitedSkills = []
    wy.mingjieExtraIndex = undefined
    wy.mingjieTargetIndex = undefined
    handleUseSkill(s, wy.playerId, { skillId: 'wangyun_zu_mingjie', targetIndices: [1] } as any)
    handleRespond(s, wy.playerId, { action: 'reuse' } as any)
    check('铭戒②：记下被标记角色', (wy as any).mingjieTargetIndex === 1, String((wy as any).mingjieTargetIndex))
    s.discard = [card('mj-d1', TrickCardName.DRAW_TWO, CardSuit.HEART, 8, CardCategory.TRICK, { discardTurn: 8388, trickType: TrickType.INSTANT })]
    s.discard.forEach((c) => markCentralCard(s, c))
    maybeMingjieEndUse(s, lb)
    check('铭戒②：其下个回合结束时询问复用弃牌', !!findPending(s, 'wangyun_zu_mingjie_reuse'), queue(s))
    s.pendingResponseQueue = []
}

console.log('[溃诛：每阶段结束有非使用的牌进弃牌堆，摸等量或对至多等量名角色各 1 点]')
{
    const s = build(['sunliang_jie', 'liubei', 'zhangfei'], [], 8389)
    const sl = s.generals[0]
    const lb = s.generals[1]
    s.pendingResponseQueue = []
    s.turnSerial = 8389
    s.activeGeneralIndex = 0
    sl.hand = []
    sl.kuizhuLostCount = 0
    sl.kuizhuCheckedCount = 0
    s.deck = [card('kz-d1', BasicCardName.PEACH, CardSuit.HEART, 1),
        card('kz-d2', BasicCardName.PEACH, CardSuit.HEART, 2),
        card('kz-d3', BasicCardName.PEACH, CardSuit.HEART, 3)]
    check('溃诛：本阶段没有牌进弃牌堆则不询问', !maybeKuizhuPhaseEnd(s, sl), queue(s))
    sl.kuizhuLostCount = 2
    check('溃诛：本阶段有 2 张不因使用进弃牌堆则询问', maybeKuizhuPhaseEnd(s, sl) && !!findPending(s, 'sunliang_jie_kuizhu_ask'), queue(s))
    handleRespond(s, sl.playerId, { action: 'accept' } as any)
    check('溃诛：发动后二选一', !!findPending(s, 'sunliang_jie_kuizhu_mode'), queue(s))
    handleRespond(s, sl.playerId, { action: 'draw' } as any)
    const kzDrawQ = JSON.stringify(s.pendingResponseQueue[0] ?? {})
    check('溃诛：摸牌分支选一名角色', kzDrawQ.includes('sunliang_jie_kuizhu_draw'), kzDrawQ.slice(0, 200))
    const kzBefore = lb.hand.length
    handleRespond(s, sl.playerId, { targetIndex: 1 } as any)
    check('溃诛：摸等量（2 张）', lb.hand.length === kzBefore + 2, lb.hand.length - kzBefore)
    check('溃诛：同一阶段只问一次', !maybeKuizhuPhaseEnd(s, sl), queue(s))
    s.pendingResponseQueue = []
}
{
    const s = build(['sunliang_jie', 'liubei', 'zhangfei'], [], 8390)
    const sl = s.generals[0]
    const lb = s.generals[1]
    const zf = s.generals[2]
    s.pendingResponseQueue = []
    s.turnSerial = 8390
    s.activeGeneralIndex = 0
    sl.kuizhuLostCount = 2
    sl.kuizhuCheckedCount = 0
    maybeKuizhuPhaseEnd(s, sl)
    handleRespond(s, sl.playerId, { action: 'accept' } as any)
    handleRespond(s, sl.playerId, { action: 'damage' } as any)
    const lbHp = lb.hp
    handleRespond(s, sl.playerId, { targetIndex: 1 } as any)
    check('溃诛：伤害分支造成 1 点', lb.hp === lbHp - 1, lb.hp - lbHp)
    const kzRest = s.pendingResponseQueue[0] ? JSON.stringify(s.pendingResponseQueue[0]) : ''
    check('溃诛：第二次伤害的候选不含已点过的角色（修复：原先可连点同一人）',
        !kzRest.includes('"candidateIndices":[1,2]') && kzRest.includes('"candidateIndices":[0,2]'), kzRest.slice(0, 220))
    const zfHp = zf.hp
    handleRespond(s, sl.playerId, { targetIndex: 2 } as any)
    check('溃诛：对另一名角色各造成 1 点', zf.hp === zfHp - 1, zf.hp - zfHp)
    s.pendingResponseQueue = []
}

console.log('[昊宠：使用牌后摸至/弃至手牌上限，并令手牌上限 -1/+1]')
{
    const s = build(['qinlang_sp', 'liubei', 'zhangfei'], [], 8391)
    const ql = s.generals[0]
    s.pendingResponseQueue = []
    ql.hp = 4
    ql.maxHp = 4
    ql.handLimitDelta = 0
    ql.hand = [card('hc-1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('hc-2', BasicCardName.PEACH, CardSuit.HEART, 4)]
    s.deck = [card('hc-d1', BasicCardName.PEACH, CardSuit.HEART, 5),
        card('hc-d2', BasicCardName.PEACH, CardSuit.HEART, 6),
        card('hc-d3', BasicCardName.PEACH, CardSuit.HEART, 7)]
    maybeQinlangSpHaochong(s, ql)
    check('昊宠：使用牌后询问', !!findPending(s, 'qinlang_sp_haochong'), queue(s))
    const hcOpts = s.pendingResponseQueue[0] ? JSON.stringify(s.pendingResponseQueue[0]) : ''
    check('昊宠：给出摸至 / 弃至两项与不发动',
        hcOpts.includes('"draw"') && hcOpts.includes('"discard"') && hcOpts.includes('"decline"'), hcOpts.slice(0, 260))
    handleRespond(s, ql.playerId, { action: 'draw' } as any)
    check('昊宠：选摸牌后手牌摸至上限（4 张）', ql.hand.length === 4, ql.hand.length)
    check('昊宠：摸牌分支令手牌上限 -1', (ql as any).handLimitDelta === -1, String((ql as any).handLimitDelta))
    s.pendingResponseQueue = []
}
{
    // 手牌多于上限：弃至上限并令上限 +1；选「不发动」什么都不改
    const s = build(['qinlang_sp', 'liubei', 'zhangfei'], [], 8392)
    const ql = s.generals[0]
    s.pendingResponseQueue = []
    ql.hp = 2
    ql.maxHp = 4
    ql.handLimitDelta = 0
    ql.hand = [card('hc2-1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('hc2-2', BasicCardName.PEACH, CardSuit.HEART, 4),
        card('hc2-3', BasicCardName.PEACH, CardSuit.HEART, 5),
        card('hc2-4', BasicCardName.PEACH, CardSuit.HEART, 6)]
    maybeQinlangSpHaochong(s, ql)
    handleRespond(s, ql.playerId, { action: 'decline' } as any)
    check('昊宠：不发动则手牌与上限都不变',
        ql.hand.length === 4 && (ql as any).handLimitDelta === 0,
        `${ql.hand.length}/${String((ql as any).handLimitDelta)}`)
    s.pendingResponseQueue = []
    maybeQinlangSpHaochong(s, ql)
    handleRespond(s, ql.playerId, { action: 'discard' } as any)
    check('昊宠：选弃牌后手牌弃至上限（2 张）', ql.hand.length === 2, ql.hand.length)
    check('昊宠：弃牌分支令手牌上限 +1', (ql as any).handLimitDelta === 1, String((ql as any).handLimitDelta))
    s.pendingResponseQueue = []
}

console.log('[榻谟：限定技，失去 1 点体力后重排座次]')
{
    const s = build(['lusu_shen', 'liubei', 'zhangfei'], [], 8393)
    const ls = s.generals[0]
    const lb = s.generals[1]
    const zf = s.generals[2]
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    ls.usedLimitedSkills = []
    const lsHp = ls.hp
    const tmUse = handleUseSkill(s, ls.playerId, { skillId: 'lusu_jing_tamo' } as any)
    check('榻谟：发动成功', !(tmUse && 'error' in tmUse), JSON.stringify(tmUse))
    check('榻谟：失去 1 点体力', ls.hp === lsHp - 1, ls.hp - lsHp)
    check('榻谟：询问第一名要换位的角色', !!findPending(s, 'lusu_jing_tamo'), queue(s))
    const idxLb = s.generals.indexOf(lb)
    const idxZf = s.generals.indexOf(zf)
    handleRespond(s, ls.playerId, { targetIndex: idxLb } as any)
    check('榻谟：再问与谁换位', s.pendingResponseQueue.length > 0
        && JSON.stringify(s.pendingResponseQueue[0]).includes('lusu_jing_tamo_stage":2'),
        s.pendingResponseQueue[0] ? JSON.stringify(s.pendingResponseQueue[0]).slice(0, 200) : '空')
    handleRespond(s, ls.playerId, { targetIndex: idxZf } as any)
    check('榻谟：两人的座次真的交换',
        s.generals.indexOf(lb) === idxZf && s.generals.indexOf(zf) === idxLb,
        `${s.generals.indexOf(lb)}/${s.generals.indexOf(zf)}`)
    check('榻谟：换位后可继续或结束', s.pendingResponseQueue.length > 0
        && JSON.stringify(s.pendingResponseQueue[0]).includes('"continue"'),
        s.pendingResponseQueue[0] ? JSON.stringify(s.pendingResponseQueue[0]).slice(0, 200) : '空')
    const tmAgain = handleUseSkill(s, ls.playerId, { skillId: 'lusu_jing_tamo' } as any)
    check('榻谟：限定技只能用一次', !!(tmAgain && 'error' in tmAgain), JSON.stringify(tmAgain))
    s.pendingResponseQueue = []
}

console.log('[享乐：成为【杀】的目标后，使用者弃一张基本牌，否则此【杀】无效]')
{
    const s = build(['liushan_jie', 'liubei', 'zhangfei'], [], 8394)
    const ls = s.generals[0]
    const lb = s.generals[1]
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 1
    ls.hp = 4
    ls.maxHp = 4
    ls.hand = []
    lb.hand = [card('xl-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('xl-peach', BasicCardName.PEACH, CardSuit.HEART, 8),
        card('xl-dodge', BasicCardName.DODGE, CardSuit.DIAMOND, 2)]
    handleUseCard(s, lb.playerId, { cardId: 'xl-slash', targetIndices: [0] } as any)
    const xlAsk = s.pendingResponseQueue[0]
    check('享乐：由使用者选择弃置哪张基本牌（不自动挑牌）',
        xlAsk?.type === ResponseType.SKILL_PICK_CARD
        && pendingCtx(xlAsk).skillId === 'liushan_jie_xiangle_discard'
        && JSON.stringify(pendingCtx(xlAsk).candidateCardIds) === JSON.stringify(['xl-peach', 'xl-dodge'])
        && lb.hand.length === 2,
        `${JSON.stringify(queue(s))} hand=${lb.hand.map((c) => c.id).join(',')}`)
    handleRespond(s, lb.playerId, { cardIds: ['xl-dodge'] } as any)
    check('享乐：使用者弃置自己选择的基本牌', !lb.hand.some((c) => c.id === 'xl-dodge')
        && lb.hand.some((c) => c.id === 'xl-peach'), lb.hand.map((c) => c.id).join(','))
    if (s.pendingResponseQueue.length > 0) {
        // 弃了基本牌后【杀】正常结算：刘禅需要出【闪】
        check('享乐：弃牌后【杀】继续结算', JSON.stringify(s.pendingResponseQueue[0]).includes('dodge'),
            JSON.stringify(s.pendingResponseQueue[0]).slice(0, 200))
    }
    s.pendingResponseQueue = []
}
{
    const s = build(['liushan_jie', 'liubei', 'zhangfei'], [], 8395)
    const ls = s.generals[0]
    const lb = s.generals[1]
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 1
    ls.hp = 4
    ls.maxHp = 4
    ls.hand = []
    lb.hand = [card('xl2-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('xl2-trick', TrickCardName.DRAW_TWO, CardSuit.HEART, 8, CardCategory.TRICK)]
    handleUseCard(s, lb.playerId, { cardId: 'xl2-slash', targetIndices: [0] } as any)
    check('享乐：使用者没有基本牌则此【杀】对刘禅无效',
        ls.hp === 4 && !s.pendingResponseQueue.some(p => p.type === ResponseType.DODGE), ls.hp)
    s.pendingResponseQueue = []
}
{
    // 享乐选项 2：使用者有基本牌但选择令此【杀】无效，不应再询问出【闪】、不应受到伤害
    const s = build(['liushan_jie', 'liubei', 'zhangfei'], [], 8396)
    const ls = s.generals[0]
    const lb = s.generals[1]
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 1
    ls.hp = 4
    ls.maxHp = 4
    ls.hand = []
    lb.hand = [card('xl3-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('xl3-peach', BasicCardName.PEACH, CardSuit.HEART, 8)]
    handleUseCard(s, lb.playerId, { cardId: 'xl3-slash', targetIndices: [0] } as any)
    const xlDeclineAsk = s.pendingResponseQueue[0]
    check('享乐：有基本牌时询问使用者弃牌或令杀无效',
        xlDeclineAsk?.type === ResponseType.SKILL_PICK_CARD
        && pendingCtx(xlDeclineAsk).skillId === 'liushan_jie_xiangle_discard'
        && pendingCtx(xlDeclineAsk).mandatory === false,
        JSON.stringify(queue(s)))
    handleRespond(s, lb.playerId, { action: 'decline' } as any)
    check('享乐：使用者选择令此【杀】无效 → 不再询问出【闪】且不受伤',
        ls.hp === 4 && !s.pendingResponseQueue.some(p => p.type === ResponseType.DODGE)
        && lb.hand.some(c => c.id === 'xl3-peach'),
        `hp=${ls.hp} hand=${lb.hand.map(c => c.id).join(',')} queue=${JSON.stringify(queue(s))}`)
    s.pendingResponseQueue = []
}

console.log('[保京：出牌阶段限一次，令一名其他角色攻击范围 ±1 直到下个出牌阶段开始]')
{
    const s = build(['gongsunzan_mou', 'liubei', 'zhangfei'], [], 8401)
    const gs = s.generals[0]
    const lb = s.generals[1]
    const zf = s.generals[2]
    s.pendingResponseQueue = []
    s.turnSerial = 8401
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    s.actionPhaseSerial = 0
    gs.baojingPhaseKey = undefined
    const bjBefore = getAttackRange(lb, zf, s.generals).range
    const bjUse = handleUseSkill(s, gs.playerId, { skillId: 'gongsunzan_mou_baojing' } as any)
    check('保京：出牌阶段发动后选择一名其他角色',
        !(bjUse && 'error' in bjUse) && !!findPending(s, 'gongsunzan_mou_baojing_target'), queue(s))
    handleRespond(s, gs.playerId, { targetIndex: 1 } as any)
    const bjModeQ = s.pendingResponseQueue[0] ? JSON.stringify(s.pendingResponseQueue[0]) : ''
    check('保京：选完角色后询问 +1 还是 -1',
        bjModeQ.includes('gongsunzan_mou_baojing_mode') && bjModeQ.includes('"plus"') && bjModeQ.includes('"minus"'),
        bjModeQ.slice(0, 220))
    handleRespond(s, gs.playerId, { action: 'plus' } as any)
    check('保京：+1 后目标攻击范围 +1', getAttackRange(lb, zf, s.generals).range === bjBefore + 1,
        `${bjBefore} -> ${getAttackRange(lb, zf, s.generals).range}`)
    const bjAgain = handleUseSkill(s, gs.playerId, { skillId: 'gongsunzan_mou_baojing' } as any)
    check('保京：出牌阶段限一次', !!(bjAgain && 'error' in bjAgain), JSON.stringify(bjAgain))
    maybeBaojingExpire(s, gs)
    check('保京：施放者进入下个出牌阶段时效果结束',
        (lb as any).baojingMod === undefined && getAttackRange(lb, zf, s.generals).range === bjBefore,
        String((lb as any).baojingMod))
    s.pendingResponseQueue = []
}
{
    // -1 分支：目标装备范围 3 的武器 → 3 - 1 = 2
    const s = build(['gongsunzan_mou', 'liubei', 'zhangfei'], [], 8402)
    const gs = s.generals[0]
    const lb = s.generals[1]
    const zf = s.generals[2]
    s.pendingResponseQueue = []
    s.turnSerial = 8402
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    s.actionPhaseSerial = 0
    gs.baojingPhaseKey = undefined
    lb.equip.weapon = card('bj-wp', EquipmentCardName.GREEN_DRAGON, CardSuit.SPADE, 5, CardCategory.EQUIPMENT,
        { equipSlot: EquipSlot.WEAPON, attackRange: 3 })
    const bjBefore2 = getAttackRange(lb, zf, s.generals).range
    handleUseSkill(s, gs.playerId, { skillId: 'gongsunzan_mou_baojing' } as any)
    handleRespond(s, gs.playerId, { targetIndex: 1 } as any)
    handleRespond(s, gs.playerId, { action: 'minus' } as any)
    check('保京：-1 后目标攻击范围 -1', getAttackRange(lb, zf, s.generals).range === bjBefore2 - 1,
        `${bjBefore2} -> ${getAttackRange(lb, zf, s.generals).range}`)
    s.pendingResponseQueue = []
}

console.log('[骤临：回合开始时不在受伤角色攻击范围内，则【杀】伤害+1]')
{
    const s = build(['dengai_shan', 'zhangfei'], ['liubei', 'caocao'], 8403)
    const de = s.generals[2]
    const lb = s.generals[0]
    s.pendingResponseQueue = []
    s.turnSerial = 8403
    de.zhuolinTurn = undefined
    de.zhuolinInRange = undefined
    recordZhuolinTurnStart(s)
    check('骤临：回合开始记录快照（距离 2 的刘备够不到邓艾）',
        !((de.zhuolinInRange as any) ?? []).includes(0), JSON.stringify(de.zhuolinInRange))
    s.discard = [card('zl-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    const hpBefore = lb.hp
    dealDamage(s, de, lb, 1, 'zl-slash')
    check('骤临：回合开始时邓艾不在其攻击范围内 ⇒ 此伤害+1', lb.hp === hpBefore - 2, lb.hp - hpBefore)
    s.pendingResponseQueue = []
}
{
    // 回合开始时邓艾已在刘备攻击范围内（装了范围 3 的武器）→ 不加伤
    const s = build(['dengai_shan', 'zhangfei'], ['liubei', 'caocao'], 8404)
    const de = s.generals[2]
    const lb = s.generals[0]
    s.pendingResponseQueue = []
    s.turnSerial = 8404
    lb.equip.weapon = card('zl-wp', EquipmentCardName.GREEN_DRAGON, CardSuit.SPADE, 5, CardCategory.EQUIPMENT,
        { equipSlot: EquipSlot.WEAPON, attackRange: 3 })
    de.zhuolinTurn = undefined
    de.zhuolinInRange = undefined
    recordZhuolinTurnStart(s)
    check('骤临：刘备装上范围 3 武器后邓艾已在其攻击范围内',
        ((de.zhuolinInRange as any) ?? []).includes(0), JSON.stringify(de.zhuolinInRange))
    s.discard = [card('zl2-slash', BasicCardName.ATTACK, CardSuit.SPADE, 8)]
    const hpBefore = lb.hp
    dealDamage(s, de, lb, 1, 'zl2-slash')
    check('骤临：本回合开始时已在攻击范围内 ⇒ 伤害不+1', lb.hp === hpBefore - 1, lb.hp - hpBefore)
    s.pendingResponseQueue = []
}

console.log('[虓雄：边锋身份时战神多出第四项——出牌阶段多使用一张【杀】]')
{
    const s = build(['lvbu_jing', 'liubei', 'zhangfei'], [], 8406)
    const lv = s.generals[0]
    s.pendingResponseQueue = []
    s.turnSerial = 8406
    s.activeGeneralIndex = 0
    s.deck = Array.from({ length: 6 }, (_, i) => card('xx-d' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    lv.zhanshenEffects = []
    const xxQuotaBefore = slashQuota(s, lv)
    runTurnStart(s)
    const xxQ = s.pendingResponseQueue.find((p: any) => pendingCtx(p).skillId === 'lvbu_jing_zhanshen')
    const xxText = xxQ ? JSON.stringify(xxQ) : ''
    check('虓雄：边锋身份时战神可选第四项', xxText.includes('"4"'), xxText.slice(0, 300))
    handleRespond(s, lv.playerId, { action: '4' } as any)
    check('虓雄：选了第四项后记入战神效果', (lv.zhanshenEffects ?? []).includes(4), JSON.stringify(lv.zhanshenEffects))
    check('虓雄：出牌阶段可多使用一张【杀】（配额 +1）',
        slashQuota(s, lv) === xxQuotaBefore + 1, `${xxQuotaBefore} -> ${slashQuota(s, lv)}`)
    s.pendingResponseQueue = []
}
{
    // 身份为主公（统帅位）时不出现第四项
    const s = build(['liubei', 'lvbu_jing', 'zhangfei'], [], 8407)
    const lv = s.generals[1]
    s.pendingResponseQueue = []
    s.turnSerial = 8407
    s.activeGeneralIndex = 1
    s.deck = Array.from({ length: 6 }, (_, i) => card('xx2-d' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    lv.zhanshenEffects = []
    runTurnStart(s)
    const xxQ2 = s.pendingResponseQueue.find((p: any) => pendingCtx(p).skillId === 'lvbu_jing_zhanshen')
    const xxText2 = xxQ2 ? JSON.stringify(xxQ2) : ''
    check('虓雄：不是边锋（主公位）就没有第四项', !xxText2.includes('"4"'), xxText2.slice(0, 300))
    s.pendingResponseQueue = []
}

console.log('[剿狄：攻击范围为体力值数；【杀】唯一目标时按双方攻击范围比较]')
{
    const s = build(['gongsunzan_mou', 'liubei', 'zhangfei'], [], 8411)
    const gs = s.generals[0]
    const lb = s.generals[1]
    gs.hp = 2
    check('剿狄①：攻击范围为体力值数', getAttackRange(gs, lb, s.generals).range === 2,
        getAttackRange(gs, lb, s.generals).range)
    gs.hp = 4
    check('剿狄①：体力变化后攻击范围跟着变', getAttackRange(gs, lb, s.generals).range === 4,
        getAttackRange(gs, lb, s.generals).range)
}
{
    // 目标攻击范围（3）小于自身（4）：只走「不大于」分支 → 伤害 +1
    const s = build(['gongsunzan_mou', 'liubei', 'zhangfei'], [], 8412)
    const gs = s.generals[0]
    const lb = s.generals[1]
    gs.hp = 4
    lb.equip.weapon = card('jd-wp1', EquipmentCardName.GREEN_DRAGON, CardSuit.SPADE, 5, CardCategory.EQUIPMENT,
        { equipSlot: EquipSlot.WEAPON, attackRange: 3 })
    s.pendingResponseQueue = []
    s.turnSerial = 8412
    const sl = card('jd-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    gs.hand = [sl]
    maybeJiaodiSlash(s, gs, sl, [lb])
    check('剿狄②：目标攻击范围不大于你 ⇒ 此【杀】伤害+1（记入待加伤列表）',
        (gs.jiaodiSlashIds ?? []).includes(sl.id) && gs.jiaodiOriginalIndex === 1,
        JSON.stringify({ ids: gs.jiaodiSlashIds, orig: gs.jiaodiOriginalIndex }))
    check('剿狄②：不大于时不会触发弃牌询问',
        !queue(s).some((q: string) => q.includes('gongsunzan_mou_jiaodi_discard')), queue(s))
    const hpBefore = lb.hp
    dealDamage(s, gs, lb, 1, sl.id)
    check('剿狄②：对唯一目标造成的伤害 +1', lb.hp === hpBefore - 2, lb.hp - hpBefore)
    s.pendingResponseQueue = []
}
{
    // 双方攻击范围相等（3=3）：两条都走 → 既加伤也弃牌
    const s = build(['gongsunzan_mou', 'liubei', 'zhangfei'], [], 8413)
    const gs = s.generals[0]
    const lb = s.generals[1]
    gs.hp = 3
    lb.hp = 3
    lb.equip.weapon = card('jd-wp2', EquipmentCardName.GREEN_DRAGON, CardSuit.SPADE, 5, CardCategory.EQUIPMENT,
        { equipSlot: EquipSlot.WEAPON, attackRange: 3 })
    lb.hand = [card('jd-h1', BasicCardName.PEACH, CardSuit.HEART, 5), card('jd-h2', BasicCardName.DODGE, CardSuit.CLUB, 2)]
    s.pendingResponseQueue = []
    s.turnSerial = 8413
    const sl = card('jd-slash2', BasicCardName.ATTACK, CardSuit.SPADE, 8)
    maybeJiaodiSlash(s, gs, sl, [lb])
    check('剿狄②：攻击范围不小于你 ⇒ 弃置其区域内一张牌（发起选牌）',
        queue(s).some((q: string) => q.includes('gongsunzan_mou_jiaodi_discard')), queue(s))
    check('剿狄②：范围相等时加伤照常记录', (gs.jiaodiSlashIds ?? []).includes(sl.id),
        JSON.stringify(gs.jiaodiSlashIds))
    handleRespond(s, gs.playerId, { cardIds: ['jd-h1'] } as any)
    check('剿狄②：范围相等时先按不大于分支获得其一张手牌',
        gs.hand.some(c => c.id === 'jd-h1') && !lb.hand.some(c => c.id === 'jd-h1'),
        JSON.stringify({ gs: gs.hand.map(c => c.id), lb: lb.hand.map(c => c.id) }))
    check('剿狄②：随后仍按不小于分支询问弃置其区域内一张牌',
        queue(s).some((q: string) => q.includes('gongsunzan_mou_jiaodi_discard')), queue(s))
    handleRespond(s, gs.playerId, { cardIds: ['jd-h2'] } as any)
    check('剿狄②：弃置后其区域内该牌进入弃牌堆',
        s.discard.some(c => c.id === 'jd-h2') && !lb.hand.some(c => c.id === 'jd-h2'),
        JSON.stringify({ disc: s.discard.map(c => c.id), lb: lb.hand.map(c => c.id) }))
    s.pendingResponseQueue = []
}
{
    // 目标攻击范围（3）不大于自身（3）→ 要额外指定目标（挂起）；不小于分支只弃牌不加伤
    const s = build(['gongsunzan_mou', 'liubei', 'zhangfei'], [], 8414)
    const gs = s.generals[0]
    const lb = s.generals[1]
    const zf = s.generals[2]
    gs.hp = 3
    zf.hp = 4
    lb.equip.weapon = card('jd-wp3', EquipmentCardName.GREEN_DRAGON, CardSuit.SPADE, 5, CardCategory.EQUIPMENT,
        { equipSlot: EquipSlot.WEAPON, attackRange: 3 })
    const sl = card('jd-slash3', BasicCardName.ATTACK, CardSuit.SPADE, 9)
    gs.hand = [sl]
    s.pendingResponseQueue = []
    s.turnSerial = 8414
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    s.log = []
    const deferred = maybeJiaodiDefer(s, gs, sl, [lb])
    check('剿狄②：目标攻击范围不大于你 ⇒ 额外指定一名角色为目标（发起询问）',
        deferred === true && queue(s).some((q: string) => q.includes('gongsunzan_mou_jiaodi_extra')), queue(s))
    handleRespond(s, gs.playerId, { targetIndex: 2 } as any)
    check('剿狄②：选定额外目标后【杀】带着两个目标继续结算',
        s.log.some((l: any) => String(l?.text ?? l).includes('额外指定【张飞】为目标')),
        JSON.stringify(s.log.slice(-6)))
    s.pendingResponseQueue = []
}

console.log('[刃掣：出牌阶段限X次，弃X张牌令至多X名其他角色各弃一张]')
{
    // X=2（本回合弃牌堆两张【杀】），手里只有 1 张牌 → 不能发动
    const s = build(['zhurong_mou', 'liubei', 'zhangfei'], [], 8420)
    const zr = s.generals[0]
    const lb = s.generals[1]
    s.pendingResponseQueue = []
    s.turnSerial = 8420
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    s.actionPhaseSerial = 0
    const d1 = card('rc-d1', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    const d2 = card('rc-d2', BasicCardName.ATTACK, CardSuit.CLUB, 6)
    d1.discardTurn = 8420
    d2.discardTurn = 8420
    s.discard = [d1, d2]
    markCentralCard(s, d1)
    markCentralCard(s, d2)
    zr.hand = [card('rc-h1', BasicCardName.PEACH, CardSuit.HEART, 3)]
    lb.hand = [card('rc-lb1', BasicCardName.PEACH, CardSuit.HEART, 4)]
    const poor = handleUseSkill(s, zr.playerId, { skillId: 'zhurong_mou_renche', cardIds: ['rc-h1'], targetIndices: [1] } as any)
    check('刃掣：X=2 时必须弃得出 2 张牌才能发动（不足则报错）',
        !!(poor && 'error' in poor) && zr.hand.some(c => c.id === 'rc-h1'), JSON.stringify(poor))
    s.pendingResponseQueue = []
}
{
    // 正常发动：X=2，选 2 张自己弃，选 1 名目标（至多 X）→ 其弃非【杀】牌则摸 1 张
    const s = build(['zhurong_mou', 'liubei', 'zhangfei'], [], 8421)
    const zr = s.generals[0]
    const lb = s.generals[1]
    const zf = s.generals[2]
    s.pendingResponseQueue = []
    s.turnSerial = 8421
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    s.actionPhaseSerial = 0
    const d1 = card('rc2-d1', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    const d2 = card('rc2-d2', BasicCardName.ATTACK, CardSuit.CLUB, 6)
    d1.discardTurn = 8421
    d2.discardTurn = 8421
    s.discard = [d1, d2]
    markCentralCard(s, d1)
    markCentralCard(s, d2)
    zr.hand = [
        card('rc2-h1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('rc2-h2', BasicCardName.DODGE, CardSuit.DIAMOND, 4),
        card('rc2-h3', BasicCardName.ATTACK, CardSuit.SPADE, 9),
    ]
    lb.hand = [card('rc2-lb1', BasicCardName.ATTACK, CardSuit.DIAMOND, 8), card('rc2-lb2', BasicCardName.PEACH, CardSuit.HEART, 2)]
    zf.judgeZone = [card('rc2-zf-j', BasicCardName.DODGE, CardSuit.SPADE, 3)]
    s.deck = [card('rc2-draw1', BasicCardName.PEACH, CardSuit.HEART, 1), card('rc2-draw2', BasicCardName.PEACH, CardSuit.HEART, 5)]
    handleUseSkill(s, zr.playerId, { skillId: 'zhurong_mou_renche', cardIds: ['rc2-h1', 'rc2-h2'], targetIndices: [1] } as any)
    check('刃掣：自己弃置 X 张牌',
        !zr.hand.some(c => c.id === 'rc2-h1' || c.id === 'rc2-h2') && s.discard.some(c => c.id === 'rc2-h1'),
        JSON.stringify({ hand: zr.hand.map(c => c.id), disc: s.discard.map(c => c.id) }))
    check('刃掣：令目标弃置一张牌（挑点数最小的那张）',
        lb.hand.length === 1 && s.discard.some(c => c.id === 'rc2-lb2'), JSON.stringify(lb.hand.map(c => c.id)))
    check('刃掣：目标弃置的牌不为【杀】⇒ 自己摸一张',
        zr.hand.some(c => c.id === 'rc2-draw1') && zr.hand.length === 2,
        JSON.stringify(zr.hand.map(c => c.id)))
    // 不传目标：不再自动挑人
    zr.hand.push(card('rc2-h4', BasicCardName.PEACH, CardSuit.HEART, 5), card('rc2-h5', BasicCardName.PEACH, CardSuit.HEART, 6))
    const lbHandBefore = lb.hand.length
    const deckLen = s.deck.length
    handleUseSkill(s, zr.playerId, { skillId: 'zhurong_mou_renche', cardIds: ['rc2-h4', 'rc2-h5'], targetIndices: [] } as any)
    check('刃掣：没选目标就不会自动替你挑人',
        lb.hand.length === lbHandBefore && (lb.equip as any).weapon === undefined && zr.hand.length === 2,
        JSON.stringify({ lb: lb.hand.map(c => c.id), zr: zr.hand.map(c => c.id) }))
    // 只带判定区牌的武将不在候选里，传了也无效
    zr.hand.push(card('rc2-h6', BasicCardName.PEACH, CardSuit.HEART, 7), card('rc2-h7', BasicCardName.PEACH, CardSuit.HEART, 8))
    handleUseSkill(s, zr.playerId, { skillId: 'zhurong_mou_renche', cardIds: ['rc2-h6', 'rc2-h7'], targetIndices: [2] } as any)
    check('刃掣：只有判定区牌的武将不会被选中（判定区牌不动）',
        (zf.judgeZone ?? []).length === 1 && (zf.judgeZone ?? [])[0]?.id === 'rc2-zf-j',
        JSON.stringify(zf.judgeZone?.map(c => c.id)))
    s.pendingResponseQueue = []
}
{
    // 限 X 次且按出牌阶段独立计
    const s = build(['zhurong_mou', 'liubei', 'zhangfei'], [], 8422)
    const zr = s.generals[0]
    const lb = s.generals[1]
    s.pendingResponseQueue = []
    s.turnSerial = 8422
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    s.actionPhaseSerial = 0
    const d1 = card('rc3-d1', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    d1.discardTurn = 8422
    s.discard = [d1]
    markCentralCard(s, d1)
    lb.hand = [card('rc3-lb1', BasicCardName.ATTACK, CardSuit.DIAMOND, 8)]
    for (let i = 0; i < 6; i++) zr.hand.push(card('rc3-h' + i, BasicCardName.PEACH, CardSuit.HEART, i + 1))
    s.deck = []
    const use = (i: number) => handleUseSkill(s, zr.playerId,
        { skillId: 'zhurong_mou_renche', cardIds: ['rc3-h' + i], targetIndices: [] } as any)
    const r1 = use(0)
    const r2 = use(1)
    check('刃掣：出牌阶段限 X 次（X=1 时第二次被拒）',
        !(r1 && 'error' in r1) && !!(r2 && 'error' in r2), JSON.stringify(r2))
    s.actionPhaseSerial = 1
    const r3 = use(2)
    check('刃掣：同一回合的第二个出牌阶段重新计数（可再发动）',
        !(r3 && 'error' in r3), JSON.stringify(r3))
    s.pendingResponseQueue = []
}

console.log('[共谋：准备阶段与一名其他角色交换手牌，你获得奇策、其获得看破直到本回合结束]')
{
    const s = build(['huanjie_shi', 'liubei', 'zhangfei'], [], 8430)
    const hj = s.generals[0]
    const lb = s.generals[1]
    s.pendingResponseQueue = []
    s.turnSerial = 8430
    hj.hand = [card('gm-a', BasicCardName.PEACH, CardSuit.HEART, 3)]
    lb.hand = [card('gm-b', BasicCardName.DODGE, CardSuit.SPADE, 4), card('gm-c', BasicCardName.ATTACK, CardSuit.CLUB, 5)]
    triggerHuanjieShiGongmou(s, hj)
    check('共谋：准备阶段询问选择交换手牌的角色',
        queue(s).some((q: string) => q.includes('huanjie_shi_gongmou')), queue(s))
    handleRespond(s, hj.playerId, { targetIndex: 1 } as any)
    check('共谋：与所选角色交换手牌',
        hj.hand.length === 2 && hj.hand.some(c => c.id === 'gm-b') && hj.hand.some(c => c.id === 'gm-c')
        && lb.hand.length === 1 && lb.hand[0]?.id === 'gm-a',
        JSON.stringify({ hj: hj.hand.map(c => c.id), lb: lb.hand.map(c => c.id) }))
    check('共谋：你获得“奇策”、其获得“看破”',
        (hj.acquiredSkills ?? []).includes('xunyou_qice') && (lb.acquiredSkills ?? []).includes('wolong_kanpo'),
        JSON.stringify({ hj: hj.acquiredSkills, lb: lb.acquiredSkills }))
    maybeClearGongmou(s, hj)
    check('共谋：回合结束时双方都收回临时技能',
        !(hj.acquiredSkills ?? []).includes('xunyou_qice') && !(lb.acquiredSkills ?? []).includes('wolong_kanpo'),
        JSON.stringify({ hj: hj.acquiredSkills, lb: lb.acquiredSkills }))
    s.pendingResponseQueue = []
}

console.log('[同协：出牌阶段开始时令你与至多两名其他角色获得“协”标记，其中手牌唯一最少者摸一张]')
{
    const s = build(['zhaoyan', 'liubei', 'zhangfei'], [], 8440)
    const zy = s.generals[0]
    const lb = s.generals[1]
    const zf = s.generals[2]
    s.pendingResponseQueue = []
    s.turnSerial = 8440
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    s.actionPhaseSerial = 0
    s.deck = [card('tx-d1', BasicCardName.PEACH, CardSuit.HEART, 1)]
    zy.hand = [card('tx-h1', BasicCardName.PEACH, CardSuit.HEART, 3), card('tx-h2', BasicCardName.DODGE, CardSuit.DIAMOND, 4)]
    lb.hand = [card('tx-lb1', BasicCardName.ATTACK, CardSuit.CLUB, 8)]
    zf.hand = [card('tx-zf1', BasicCardName.PEACH, CardSuit.HEART, 5),
        card('tx-zf2', BasicCardName.PEACH, CardSuit.HEART, 6), card('tx-zf3', BasicCardName.PEACH, CardSuit.HEART, 7)]
    maybeTongxie(s, zy)
    check('同协：出牌阶段开始时询问是否发动',
        queue(s).some((q: string) => q.includes('zhaoyan_tongxie')), queue(s))
    handleRespond(s, zy.playerId, { action: 'confirm' } as any)
    check('同协：确认后选择至多两名其他角色',
        queue(s).some((q: string) => q.includes('zhaoyan_tongxie_targets')), queue(s))
    handleRespond(s, zy.playerId, { targetIndices: [1, 2] } as any)
    check('同协：你与所选角色获得“协”标记',
        zy.tongxieBy === 0 && lb.tongxieBy === 0 && zf.tongxieBy === 0,
        JSON.stringify({ zy: zy.tongxieBy, lb: lb.tongxieBy, zf: zf.tongxieBy }))
    check('同协：其中手牌唯一最少者摸一张牌',
        lb.hand.length === 2 && lb.hand.some(c => c.id === 'tx-d1'),
        JSON.stringify({ lb: lb.hand.map(c => c.id), zy: zy.hand.length, zf: zf.hand.length }))
    s.pendingResponseQueue = []
}

console.log('[同协②：协角色受伤时，本回合未失去过体力的其他协角色可防止并失去1点体力]')
{
    const s = build(['zhaoyan', 'liubei', 'zhangfei'], [], 8441)
    const zy = s.generals[0]
    const lb = s.generals[1]
    const zf = s.generals[2]
    s.pendingResponseQueue = []
    s.turnSerial = 8441
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    for (const g of s.generals) { g.tongxieBy = 0; g.tongxieLostHpTurn = undefined; g.hpLostTurn = undefined }
    const zfHp = zf.hp
    const zyHp = zy.hp
    dealDamage(s, lb, zf, 1)
    check('同协②：有“协”标记的角色受到伤害时询问其他协角色',
        queue(s).some((q: string) => q.includes('zhaoyan_tongxie_damage')), queue(s))
    check('同协②：先问座次靠前的其他协角色（赵俨）',
        (s.pendingResponseQueue[0] as any)?.targetGeneralIndex === 0, queue(s))
    handleRespond(s, zy.playerId, { action: 'confirm' } as any)
    check('同协②：确认后防止此伤害', zf.hp === zfHp, `${zfHp} -> ${zf.hp}`)
    check('同协②：改为失去1点体力', zy.hp === zyHp - 1, `${zyHp} -> ${zy.hp}`)
    const lbHp = lb.hp
    dealDamage(s, zy, lb, 1)
    const ask2 = s.pendingResponseQueue.find((p: any) => p.context?.skillId === 'zhaoyan_tongxie_damage' || p.context?.skillId === 'zhaoyan_tongxie_damage')
    check('同协②：本回合已失去过体力的协角色（赵俨）不再被询问',
        !(ask2 && ask2.targetGeneralIndex === 0), JSON.stringify(s.pendingResponseQueue.map((p: any) => [p.type, p.targetGeneralIndex])))
    handleRespond(s, zf.playerId, { action: 'decline' } as any)
    check('同协②：无人防止时伤害照常结算', lb.hp === lbHp - 1, `${lbHp} -> ${lb.hp}`)
    s.pendingResponseQueue = []
}

console.log('[同协①：仅指定唯一目标的【杀】结算结束后，其他协角色可依次跟进一张无距离限制的【杀】]')
{
    const s = build(['zhaoyan', 'liubei', 'zhangfei'], [], 8442)
    const zy = s.generals[0]
    const lb = s.generals[1]
    const zf = s.generals[2]
    s.pendingResponseQueue = []
    s.turnSerial = 8442
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    s.actionPhaseSerial = 0
    s.attackUsedThisTurn = 0
    s.slashUsedThisTurn = 0
    s.deck = []
    for (const g of s.generals) { g.tongxieBy = 0; g.tongxieLostHpTurn = undefined; g.hpLostTurn = undefined }
    zy.hand = [card('tx2-sl', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    lb.hand = [card('tx2-lb', BasicCardName.ATTACK, CardSuit.CLUB, 8)]
    zf.hand = [card('tx2-zf', BasicCardName.DODGE, CardSuit.HEART, 2)]
    handleUseCard(s, zy.playerId, { cardId: 'tx2-sl', targetIndices: [2] } as any)
    check('同协①：先正常结算这张【杀】（目标询问【闪】）',
        s.pendingResponseQueue.some((p: any) => p.type === ResponseType.DODGE && p.targetGeneralIndex === 2), queue(s))
    handleRespond(s, zf.playerId, { cardId: 'tx2-zf' } as any)
    check('同协①：结算结束后其他协角色可跟进【杀】',
        queue(s).some((q: string) => q.includes('zhaoyan_tongxie_slash')), queue(s))
    handleRespond(s, lb.playerId, { cardId: 'tx2-lb' } as any)
    check('同协①：跟进者打出其手牌里的【杀】',
        !lb.hand.some(c => c.id === 'tx2-lb') && s.discard.some(c => c.id === 'tx2-lb'),
        JSON.stringify({ lb: lb.hand.map(c => c.id), disc: s.discard.map(c => c.id) }))
    s.pendingResponseQueue = []
    // 出杀次数用完的当前回合角色不能再跟进
    zy.hand = [card('tx2-sl2', BasicCardName.ATTACK, CardSuit.SPADE, 9)]
    s.attackUsedThisTurn = 1
    queueNextTongxieSlash(s, {
        zhaoyan_tongxie_candidates: [0],
        zhaoyan_tongxie_candidatePos: 0,
        killTargetIndex: 2,
        userIndex: 1,
    })
    check('同协①：出杀次数已用完的当前回合角色不能跟进',
        !queue(s).some((q: string) => q.includes('zhaoyan_tongxie_slash')), queue(s))
    s.pendingResponseQueue = []
}

console.log('[箜声①：准备阶段将当前回合角色的手牌与装备牌扣置于其武将牌上]')
{
    const s = build(['zhoufei_jie', 'caocao', 'liubei'], [], 8450)
    const zf = s.generals[0]
    s.turnSerial = 8450
    s.activeGeneralIndex = 0
    s.pendingResponseQueue = []
    s.deck = []
    for (const g of s.generals) g.hand = []
    zf.hand = [card('ks-h1', BasicCardName.DODGE, CardSuit.HEART, 2), card('ks-h2', BasicCardName.PEACH, CardSuit.HEART, 3)]
    zf.equip.weapon = card('ks-w1', EquipmentCardName.GREEN_DRAGON, CardSuit.SPADE, 5, CardCategory.EQUIPMENT,
        { equipSlot: EquipSlot.WEAPON, attackRange: 3 })
    runTurnStart(s)
    check('箜声①：准备阶段询问是否发动箜声', !!findPending(s, 'zhoufei_kongsheng'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    const ask = findPending(s, 'zhoufei_kongsheng')
    const cands = ((ask?.context as any)?.candidateCardIds ?? []) as string[]
    check('箜声①：候选含手牌与装备区的牌（若干张，共 3 张）',
        !!ask && cands.length === 3 && cands.includes('ks-w1') && cands.includes('ks-h1') && cands.includes('ks-h2'),
        JSON.stringify(cands))
    check('箜声①：选牌下限为 1 张（若干张）', (ask?.context as any)?.minCount === 1,
        JSON.stringify((ask?.context as any)?.minCount ?? null))
    const ksZero = handleRespond(s, HUMAN_PLAYER_ID, { cardIds: [] } as any)
    check('箜声①：若干张≥1，确认后选 0 张被拒绝且保留询问',
        !!ksZero && 'error' in ksZero && !!findPending(s, 'zhoufei_kongsheng'),
        JSON.stringify({ res: ksZero, q: queue(s) }))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['ks-w1', 'ks-h1'] } as any)
    check('箜声①：选中的装备牌与手牌扣置于其武将牌上',
        (zf.generalPile ?? []).some(c => c.id === 'ks-w1') && (zf.generalPile ?? []).some(c => c.id === 'ks-h1')
        && !zf.hand.some(c => c.id === 'ks-h1') && !zf.equip.weapon,
        JSON.stringify({ pile: (zf.generalPile ?? []).map(c => c.id), hand: zf.hand.map(c => c.id), weapon: zf.equip.weapon?.id }))
    check('箜声①：记录声牌与发动者（界周妃）',
        (zf.kongshengCardIds ?? []).length === 2 && zf.kongshengOwnerIndex === 0
        && (zf as any).kongshengActive === true,
        JSON.stringify({ ids: zf.kongshengCardIds, owner: zf.kongshengOwnerIndex, active: zf.kongshengActive }))
    s.pendingResponseQueue = []
}

console.log('[箜声②：界周妃失去体力时，可将当前回合角色（他人）的牌扣置于其武将牌上]')
{
    const s = build(['zhoufei_jie', 'caocao', 'liubei'], [], 8451)
    const zf = s.generals[0]
    const cc = s.generals[1]
    s.turnSerial = 8451
    s.activeGeneralIndex = 1
    s.pendingResponseQueue = []
    s.deck = []
    for (const g of s.generals) g.hand = []
    zf.hp = 2
    cc.hand = [card('ks-c1', BasicCardName.DODGE, CardSuit.CLUB, 4)]
    loseHp(s, zf, 1)
    const loseAsk = findPending(s, 'zhoufei_kongsheng')
    check('箜声②：失去体力时询问是否发动，指向当前回合角色（曹操）',
        !!loseAsk && (loseAsk.context as any).zhoufei_kongsheng_holderIndex === 1 && zf.hp === 1,
        JSON.stringify({ queue: queue(s), holder: (loseAsk?.context as any)?.zhoufei_kongsheng_holderIndex, hp: zf.hp }))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    const ask2 = findPending(s, 'zhoufei_kongsheng')
    check('箜声②：候选是当前回合角色的牌而非界周妃自己的牌',
        JSON.stringify(((ask2?.context as any)?.candidateCardIds ?? [])) === JSON.stringify(['ks-c1']),
        JSON.stringify((ask2?.context as any)?.candidateCardIds))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['ks-c1'] } as any)
    check('箜声②：牌扣置在当前回合角色的武将牌上',
        (cc.generalPile ?? []).some(c => c.id === 'ks-c1') && (cc.kongshengCardIds ?? []).includes('ks-c1')
        && cc.kongshengOwnerIndex === 0 && zf.hand.length === 0 && !(zf.generalPile ?? []).some(c => c.id === 'ks-c1'),
        JSON.stringify({ ccPile: (cc.generalPile ?? []).map(c => c.id), zfPile: (zf.generalPile ?? []).map(c => c.id) }))
    s.pendingResponseQueue = []
}

console.log('[箜声③：界周妃回复体力时同样可发动]')
{
    const s = build(['zhoufei_jie', 'caocao', 'liubei'], [], 8452)
    const zf = s.generals[0]
    const cc = s.generals[1]
    s.turnSerial = 8452
    s.activeGeneralIndex = 1
    s.pendingResponseQueue = []
    s.deck = []
    for (const g of s.generals) g.hand = []
    zf.hp = 1
    cc.hand = [card('ks-c2', BasicCardName.DODGE, CardSuit.HEART, 6)]
    recoverHp(s, zf, 1)
    const healAsk = findPending(s, 'zhoufei_kongsheng')
    check('箜声③：回复体力时询问是否发动', !!healAsk && zf.hp === 2 && (healAsk.context as any).zhoufei_kongsheng_holderIndex === 1,
        JSON.stringify({ queue: queue(s), hp: zf.hp }))
    s.pendingResponseQueue = []
}

console.log('[箜声④：该角色的结束阶段，界周妃可使用其中一张（装备），其余由其获得]')
{
    const s = build(['zhoufei_jie', 'caocao', 'liubei'], [], 8453)
    const zf = s.generals[0]
    const cc = s.generals[1]
    s.turnSerial = 8453
    s.activeGeneralIndex = 1
    s.pendingResponseQueue = []
    s.deck = []
    for (const g of s.generals) g.hand = []
    const eq = card('ks-eq', EquipmentCardName.GREEN_DRAGON, CardSuit.SPADE, 5, CardCategory.EQUIPMENT,
        { equipSlot: EquipSlot.WEAPON, attackRange: 3 })
    const dg = card('ks-dg', BasicCardName.DODGE, CardSuit.HEART, 7)
    cc.generalPile = [eq, dg]
    cc.kongshengCardIds = ['ks-eq', 'ks-dg']
    cc.kongshengActive = true
    cc.kongshengOwnerIndex = 0
    runEndPhaseSkills(s, cc)
    const endAsk = findPending(s, 'zhoufei_kongsheng_end')
    check('箜声④：该角色的结束阶段询问界周妃（发动者）是否使用其中一张',
        !!endAsk && endAsk.targetGeneralIndex === 0, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    const pick = findPending(s, 'zhoufei_kongsheng_use')
    const useCands = ((pick?.context as any)?.candidateCardIds ?? []) as string[]
    check('箜声④：只列出可使用的牌（装备牌可列，【闪】不可主动使用不列）',
        !!pick && useCands.length === 1 && useCands[0] === 'ks-eq', JSON.stringify(useCands))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['ks-eq'] } as any)
    check('箜声④：使用的装备牌由界周妃装备', zf.equip.weapon?.id === 'ks-eq',
        JSON.stringify({ weapon: zf.equip.weapon?.id, hand: zf.hand.map(c => c.id) }))
    check('箜声④：其余牌由该角色获得，声清空且不再留在武将牌上',
        cc.hand.some(c => c.id === 'ks-dg') && !(cc as any).kongshengActive
        && (cc.kongshengCardIds ?? []).length === 0 && !(cc.generalPile ?? []).some(c => c.id === 'ks-eq' || c.id === 'ks-dg'),
        JSON.stringify({ hand: cc.hand.map(c => c.id), pile: (cc.generalPile ?? []).map(c => c.id), ids: cc.kongshengCardIds }))
    s.pendingResponseQueue = []
}

console.log('[箜声⑤：结束阶段界周妃可选择不使用，声留在武将牌上]')
{
    const s = build(['zhoufei_jie', 'caocao', 'liubei'], [], 8454)
    const zf = s.generals[0]
    const cc = s.generals[1]
    s.turnSerial = 8454
    s.activeGeneralIndex = 1
    s.pendingResponseQueue = []
    s.deck = []
    for (const g of s.generals) g.hand = []
    const eq = card('ks-eq2', EquipmentCardName.GREEN_DRAGON, CardSuit.SPADE, 5, CardCategory.EQUIPMENT,
        { equipSlot: EquipSlot.WEAPON, attackRange: 3 })
    cc.generalPile = [eq]
    cc.kongshengCardIds = ['ks-eq2']
    cc.kongshengActive = true
    cc.kongshengOwnerIndex = 0
    runEndPhaseSkills(s, cc)
    check('箜声⑤：结束阶段询问是否使用', !!findPending(s, 'zhoufei_kongsheng_end'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('箜声⑤：选择不使用 ⇒ 声留在武将牌上、界周妃不装备',
        (cc as any).kongshengActive === true && (cc.generalPile ?? []).some(c => c.id === 'ks-eq2')
        && (cc.kongshengCardIds ?? []).includes('ks-eq2') && !zf.equip.weapon,
        JSON.stringify({ active: cc.kongshengActive, pile: (cc.generalPile ?? []).map(c => c.id), weapon: zf.equip.weapon?.id }))
    s.pendingResponseQueue = []
}console.log('[诛害：由界徐庶本人选牌名与手牌，不再自动挑牌]')
{
    const s = build(['xushu', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 8460)
    const xs = s.generals[3]
    const foe = s.generals[0]
    xs.hand = [
        card('zh-a', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('zh-b', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    foe.hand = []
    foe.hp = 1
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 3,
        context: { skillId: 'xushu_zhuhai', skillName: '诛害', xushu_zhuhai_targetIndex: 0 },
    }]
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    const choice = findPending(s, 'xushu_zhuhai_choice')
    check('诛害：确认后先问当【杀】还是当【过河拆桥】',
        !!choice && Array.isArray(pendingCtx(choice).options)
        && (pendingCtx(choice).options as any[]).some(o => o.action === 'slash')
        && (pendingCtx(choice).options as any[]).some(o => o.action === 'dismantle'),
        queue(s))
    if (choice) {
        s.pendingResponseQueue = [choice]
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'slash' } as any)
        const pick = findPending(s, 'xushu_zhuhai_pick')
        check('诛害：选定牌名后打开选牌窗口（两张手牌都可选）',
            !!pick && ((pendingCtx(pick).candidateCardIds as string[]) ?? []).includes('zh-a')
            && ((pendingCtx(pick).candidateCardIds as string[]) ?? []).includes('zh-b'),
            JSON.stringify({ queue: queue(s), pick: pick ? pendingCtx(pick) : null }))
        if (pick) {
            s.pendingResponseQueue = [pick]
            handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['zh-a'] } as any)
            check('诛害：选牌后该手牌被当【杀】使用（不再按是否有杀自动分支）',
                !xs.hand.some(c => c.id === 'zh-a') && s.log.some(l => (l as any).text.includes('【诛害】') && (l as any).text.includes('当【杀】')),
                JSON.stringify({ hand: xs.hand.map(c => c.id), logTail: s.log.slice(-3).map(l => (l as any).text) }))
        }
    }
}
{
    const s = build(['xushu', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 8461)
    const xs = s.generals[3]
    const foe = s.generals[0]
    xs.hand = [card('zh-c', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    foe.hand = [card('zh-f', BasicCardName.DODGE, CardSuit.DIAMOND, 6)]
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 3,
        context: { skillId: 'xushu_zhuhai', skillName: '诛害', xushu_zhuhai_targetIndex: 0 },
    }]
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    const choice = findPending(s, 'xushu_zhuhai_choice')
    if (choice) {
        s.pendingResponseQueue = [choice]
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'dismantle' } as any)
        const pick = findPending(s, 'xushu_zhuhai_pick')
        if (pick) {
            s.pendingResponseQueue = [pick]
            handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['zh-c'] } as any)
        }
    }
    check('诛害：即便手里是【杀】也可由玩家选择当【过河拆桥】使用',
        !xs.hand.some(c => c.id === 'zh-c') && s.log.some(l => (l as any).text.includes('【诛害】') && (l as any).text.includes('当【过河拆桥】')),
        JSON.stringify({ hand: xs.hand.map(c => c.id), logTail: s.log.slice(-3).map(l => (l as any).text) }))
}

finishChecks('零断言技能（替身 / 自立 / 平寇 / 奋励 / 千驹 / 励战 / 资援 / 设变 / 正朔 / 伏间 / 点虎 / 据守 / 复难 / 极奢 / 丰积 / 贲育 / 慎断 / 勇略 / 惴恐 / 盗书 / 伪诚 / 急辩 / 明访 / 谏征 / 天辩 / 专对 / 芳踪 / 象阵 / 嬉战 / 魅步 / 穆穆 / ☆止息 / 筹策 / 安恤 / 鸩毒 / 禁酒 / 精策 / 断津 / 焚心 / 焚城 / 自书 / 巨贾 / 观微 / 行图 / 贤膺 / 去疾 / 切谏 / 兴化 / 备诛 / 掣政 / 剑合 / 谬焰 / 去惑 / 泽烈 / 势斩 / 双雄 / 绝境 / 镇军 / 毅重 / 固政 / 良姻 / 酣战 / 解悬 / 铭戒 / 溃诛 / 昊宠 / 榻谟 / 享乐 / 保京 / 骤临 / 夺首 / 虓雄 / 剿狄 / 刃掣 / 共谋 / 同协 / 箜声）')