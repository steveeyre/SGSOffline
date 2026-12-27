/**
 * 族王氏 8 组攻略内化检查（第二批）。
 *
 * 夹具：buildMatch(humanIds, aiIds) 里 human 坐暖方 generals[3..5]，ai 坐冷方 generals[0..2]。
 * 覆盖：中流（同族手牌不触发 / 装备·弃牌堆·虚拟牌触发、刷新字段口径）、开济（装备牌可用、不重复入弃牌堆）、
 * 岸然（每次受伤都询问、用出非岸然牌解除标记）、告变（使用弃牌堆的实体【杀】保留属性）、
 * 离论（手牌+装备同名重铸）、抚循（先调手牌差再转化、动态合法选项）、驳龙（合法选项、选项二牌数校验与酒落点）、
 * 求心（扩展奖励锦囊）、解悬（装备牌发动、距离/帷幕校验、失败不耗）、铭戒（额外目标合法性校验、②复用弃牌堆实体牌）、
 * 以及族王氏 AI 攻略 helper。
 */
import {
    BasicCardName, CardCategory, CardSuit, EquipSlot, EquipmentCardName, ResponseType, TrickCardName, TrickType, TurnPhase,
} from 'sgsoffline-shared'
import { pendingCtx } from '../../src/engine/pending-context'
import { handleRespond, handleUseCard, handleUseSkill, negateWindowTimeout } from '../../src/engine/game-actions'
import {
    maybeWangchenAnranDamage, maybeWangchenGaobian, maybeWangchenZhongliu,
} from '../../src/engine/game-actions/wangchen-zu-skills'
import { kaijiCardUsableNow } from '../../src/engine/game-actions/wang-yang-zu-skills'
import { resolveLilunRecast } from '../../src/engine/game-actions/skill-resolve'
import { offerFuxunConvert } from '../../src/engine/game-actions/wanghun-zu-skills'
import { maybeQiuxinResolve } from '../../src/engine/game-actions/card-play-tail'
import { maybeMingjieEndUse, maybeMingjieExtraTarget } from '../../src/engine/game-actions/wangyun-zu-skills'
import {
    pickAnranMode, pickAnranTargets, pickBolongChoice, pickBolongTarget, pickFuxunPlan,
} from '../../src/engine/general-playbook'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks } from '../harness'

function equipCard(id: string, name: EquipmentCardName, suit: CardSuit, rank: number, slot = EquipSlot.WEAPON, range = 1) {
    return card(id, name, suit, rank, CardCategory.EQUIPMENT, { equipSlot: slot, attackRange: range })
}

console.log('[族王氏：中流 / 开济 / 岸然 / 告变]')
{
    // 中流：同族（含自己）手牌不触发；装备区/弃牌堆/虚拟牌触发，且保留 kaijiTargetsRound / lilunNames
    const s = build(['wangchen_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3101)
    s.pendingResponseQueue = []
    s.turnSerial = 5
    const wc = s.generals[3]
    const own = card('zl-own', BasicCardName.ATTACK, CardSuit.SPADE, 3)
    const eq = equipCard('zl-eq', EquipmentCardName.CROSSBOW, CardSuit.CLUB, 1)
    wc.hand = [own]
    wc.skillsUsedThisTurn = ['wangchen_zu_anran']
    wc.anranPhaseKey = 'anran-5-start'
    wc.dianqueTurn = 5
    wc.shengmoRound = 2
    wc.lilunPhaseKey = 'lilun-5'
    wc.bolongPhaseKey = 'bolong-5'
    wc.kaijiTargetsRound = { '1': 1 }
    wc.lilunNames = ['attack']
    maybeWangchenZhongliu(s, wc, own)
    check('中流：使用同族（自己）手牌中的牌不触发刷新', wc.skillsUsedThisTurn.length === 1)
    maybeWangchenZhongliu(s, wc, eq)
    check('中流：使用装备区/弃牌堆的牌触发刷新（清空本回合技能记录与阶段键）',
        wc.skillsUsedThisTurn.length === 0 && wc.dianqueTurn === undefined && wc.shengmoRound === undefined
        && wc.lilunPhaseKey === undefined && wc.bolongPhaseKey === undefined,
        [wc.skillsUsedThisTurn, wc.dianqueTurn, wc.shengmoRound])
    check('中流：不清每名角色每轮限一次的 kaijiTargetsRound，也不清每种牌名每回合限一次的 lilunNames',
        wc.kaijiTargetsRound?.['1'] === 1 && wc.lilunNames?.[0] === 'attack')

    // 开济：装备牌（在手牌里被弃出）也可使用，且使用后不在弃牌堆里重复
    const s2 = build(['wangchang_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3102)
    s2.pendingResponseQueue = []
    s2.turnSerial = 2
    s2.turnPhase = TurnPhase.ACTION
    s2.activeGeneralIndex = 3
    s2.deck = [card('kj-d1', BasicCardName.DODGE, CardSuit.HEART, 2), card('kj-d2', BasicCardName.DODGE, CardSuit.DIAMOND, 3)]
    const wc2 = s2.generals[3]
    const kjEq = equipCard('kj-eq', EquipmentCardName.CROSSBOW, CardSuit.CLUB, 1)
    wc2.hand = [kjEq]
    check('开济：满血时的【桃】不可用', !kaijiCardUsableNow(s2, wc2, card('kj-peach', BasicCardName.PEACH, CardSuit.HEART, 5)))
    check('开济：装备牌在当前局面可用', kaijiCardUsableNow(s2, wc2, kjEq))
    handleUseSkill(s2, HUMAN_PLAYER_ID, { skillId: 'wangchang_zu_kaiji' } as any)
    check('开济：排上选目标询问', !!findPending(s2, 'wangchang_zu_kaiji_target'), s2.pendingResponseQueue.length)
    handleRespond(s2, HUMAN_PLAYER_ID, { targetIndex: 3 } as any)
    check('开济：排上弃置手牌询问', !!s2.pendingResponseQueue.find(p => String((p as any).context?.skillId ?? '').includes('wangchang_zu_kaiji')), s2.pendingResponseQueue.length)
    handleRespond(s2, HUMAN_PLAYER_ID, { action: 'hand', cardId: 'kj-eq', cardIds: ['kj-eq'] } as any)
    check('开济：弃出装备牌后询问是否使用', !!findPending(s2, 'wangchang_zu_kaiji_use'))
    handleRespond(s2, HUMAN_PLAYER_ID, { action: 'use' } as any)
    check('开济：使用装备牌后进入装备区并摸 1 张，弃牌堆不重复',
        wc2.equip.weapon?.id === 'kj-eq' && wc2.hand.length === 1 && s2.discard.filter(c => c.id === 'kj-eq').length === 0,
        [wc2.equip.weapon?.id, wc2.hand.length, s2.discard.map(c => c.id)])

    // 岸然：用出非岸然牌后解除标记（先测试出牌阶段主动使用）
    const s3 = build(['wangchen_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3103)
    s3.pendingResponseQueue = []
    s3.turnSerial = 7
    s3.turnPhase = TurnPhase.ACTION
    s3.activeGeneralIndex = 3
    s3.deck = [card('ar1', BasicCardName.ATTACK, CardSuit.SPADE, 4), card('ar2', BasicCardName.DODGE, CardSuit.HEART, 5)]
    const wc3 = s3.generals[3]
    const arNormal = equipCard('ar-normal', EquipmentCardName.CROSSBOW, CardSuit.CLUB, 1)
    const arBlocked = card('ar-blocked', BasicCardName.DODGE, CardSuit.HEART, 8)
    arBlocked.anranBlockTurn = 7
    wc3.hand = [arNormal, arBlocked]
    const blockedUse = handleUseCard(s3, HUMAN_PLAYER_ID, { cardId: 'ar-blocked', targetIndices: [] } as any)
    check('岸然：以岸然摸到的牌本回合不能使用', !!(blockedUse as any)?.error, blockedUse)
    handleUseCard(s3, HUMAN_PLAYER_ID, { cardId: 'ar-normal', targetIndices: [] } as any)
    check('岸然：用出非岸然牌后解除其余手牌的岸然标记', arBlocked.anranBlockTurn !== 7, arBlocked.anranBlockTurn)
    // 岸然：受伤后每次都询问（去掉 damage 阶段键去重）
    s3.pendingResponseQueue = []
    wc3.anranPhaseKey = `anran-${s3.turnSerial ?? 0}-start`
    maybeWangchenAnranDamage(s3, wc3)
    check('岸然：同一回合第二次受伤仍会询问（不再按 damage 键去重）', !!findPending(s3, 'wangchen_zu_anran'))
    s3.pendingResponseQueue = []

    // 告变：使用弃牌堆的实体火【杀】保留属性（藤甲受火焰伤害 +1）
    const s4 = build(['wangchen_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3104)
    s4.pendingResponseQueue = []
    s4.turnSerial = 9
    s4.turnPhase = TurnPhase.ACTION
    const wc4 = s4.generals[3]
    const victim = s4.generals[0]
    const slashTarget = s4.generals[1]
    victim.damageTakenThisTurn = 1
    slashTarget.equip.armor = card('gb-armor', EquipmentCardName.VINE, CardSuit.SPADE, 2, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
    const fireSlash = card('gb-fire', BasicCardName.FIRE_SLASH, CardSuit.HEART, 4)
    s4.discard = [fireSlash]
    fireSlash.centralTurn = 9
    maybeWangchenGaobian(s4, victim)
    check('告变：仅一名角色受伤后询问', !!findPending(s4, 'wangchen_zu_gaobian'), s4.pendingResponseQueue.length)
    handleRespond(s4, AI_PLAYER_ID, { action: 'gaobian_slash' } as any)
    check('告变：选择使用弃牌堆【杀】后选目标', !!findPending(s4, 'wangchen_zu_gaobian_target'))
    const hp4 = slashTarget.hp
    handleRespond(s4, AI_PLAYER_ID, { targetIndex: 1 } as any)
    // 王凌的【杀】结算会先询问目标是否出【闪】；无牌可出则放弃
    if (s4.pendingResponseQueue[0]?.type === ResponseType.DODGE) handleRespond(s4, AI_PLAYER_ID, {} as any)
    check('告变：使用实体火【杀】命中藤甲造成 2 点伤害（不是普通虚拟【杀】）', slashTarget.hp === hp4 - 2, [hp4, slashTarget.hp, s4.pendingResponseQueue.map(p => (p as any).type)])
}

console.log('[族王氏：离论 / 抚循 / 驳龙 / 求心]')
{
    // 离论：手牌+装备区同名两张可重铸
    const s = build(['wangguang_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3111)
    s.pendingResponseQueue = []
    s.turnSerial = 3
    s.deck = [card('ll-d1', BasicCardName.ATTACK, CardSuit.SPADE, 2), card('ll-d2', BasicCardName.DODGE, CardSuit.HEART, 3)]
    const wg = s.generals[3]
    const w1 = equipCard('ll-w1', EquipmentCardName.CROSSBOW, CardSuit.CLUB, 1)
    const w2 = equipCard('ll-w2', EquipmentCardName.CROSSBOW, CardSuit.CLUB, 2)
    wg.hand = [w1]
    wg.equip.weapon = w2
    const hand0 = wg.hand.length
    const out = resolveLilunRecast(s, wg, ['ll-w1', 'll-w2'])
    check('离论：手牌+装备区两张同名装备可重铸并各摸 1 张',
        !(out && 'error' in out) && wg.equip.weapon === undefined && wg.hand.length === hand0 - 1 + 2
        && s.discard.some(c => c.id === 'll-w1') && s.discard.some(c => c.id === 'll-w2'),
        [out, wg.hand.length, s.discard.map(c => c.id)])

    // 抚循：先调手牌差到相等，再走转化（即使本人手牌数相对阶段开始已变化）
    const s2 = build(['wanghun_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3112)
    s2.pendingResponseQueue = []
    s2.turnSerial = 4
    s2.turnPhase = TurnPhase.ACTION
    s2.activeGeneralIndex = 3
    const wh = s2.generals[3]
    const foe = s2.generals[0]
    wh.hand = [card('fx1', BasicCardName.ATTACK, CardSuit.SPADE, 1), card('fx2', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('fx3', BasicCardName.DODGE, CardSuit.DIAMOND, 3), card('fx4', BasicCardName.ATTACK, CardSuit.CLUB, 4)]
    wh.phaseStartHandCount = 6
    foe.hand = [card('fx5', BasicCardName.ATTACK, CardSuit.SPADE, 5), card('fx6', BasicCardName.DODGE, CardSuit.HEART, 6)]
    foe.phaseStartHandCount = 2
    handleUseSkill(s2, HUMAN_PLAYER_ID, { skillId: 'wanghun_zu_fuxun' } as any)
    check('抚循：排上获得/交给选项', !!findPending(s2, 'wanghun_zu_fuxun'), s2.pendingResponseQueue.length)
    handleRespond(s2, HUMAN_PLAYER_ID, { action: 'fuxun_give' } as any)
    check('抚循：排上选目标询问', !!findPending(s2, 'wanghun_zu_fuxun_target'), s2.pendingResponseQueue.map(p => (p as any).context?.skillId))
    handleRespond(s2, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    check('抚循：调平手牌数后询问是否转化', !!findPending(s2, 'wanghun_zu_fuxun_convert') || s2.pendingResponseQueue.some(p => String((p as any).context?.skillId ?? '').includes('wanghun_zu_fuxun')),
        s2.pendingResponseQueue.map(p => (p as any).context?.skillId))

    // 抚循：满血且无可用牌时转化选项只含 decline
    const s2b = build(['wanghun_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3113)
    s2b.pendingResponseQueue = []
    s2b.turnPhase = TurnPhase.ACTION
    s2b.activeGeneralIndex = 3
    const wh2 = s2b.generals[3]
    const foe2 = s2b.generals[0]
    wh2.hand = [card('fxc1', BasicCardName.ATTACK, CardSuit.SPADE, 1)]
    foe2.hand = [card('fxc2', BasicCardName.DODGE, CardSuit.HEART, 2)]
    foe2.phaseStartHandCount = 0
    offerFuxunConvert(s2b, wh2, foe2, 'give')
    const fxCtx = pendingCtx(s2b.pendingResponseQueue[0] as any) as any
    const fxOpts = (fxCtx?.options ?? []).map((o: any) => o.action ?? o.value)
    check('抚循：转化选项按当前局面动态生成（满血不含桃，且始终含放弃）',
        !fxOpts.includes('peach') && fxOpts.includes('decline') && fxOpts.includes('slash'), fxOpts)

    // 驳龙：目标无牌时只给「令其给予一张牌」；选项二按 X 张选牌并令王凌酒醉
    const s3 = build(['wangling_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3114)
    s3.pendingResponseQueue = []
    s3.turnSerial = 6
    s3.turnPhase = TurnPhase.ACTION
    s3.activeGeneralIndex = 3
    const wl = s3.generals[3]
    const tgt = s3.generals[0]
    wl.hand = [card('bl1', BasicCardName.ATTACK, CardSuit.SPADE, 2)]
    tgt.hand = []
    handleUseSkill(s3, HUMAN_PLAYER_ID, { skillId: 'wangling_zu_bolong' } as any)
    check('驳龙：排上选目标询问', !!findPending(s3, 'wangling_zu_bolong_target'), s3.pendingResponseQueue.length)
    handleRespond(s3, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    const blChoice = s3.pendingResponseQueue.find(p => (p as any).context?.skillId === 'wangling_zu_bolong_choice')
    const blActions = ((blChoice as any)?.context?.options ?? []).map((o: any) => o.action ?? o.value)
    check('驳龙：目标掏不出牌时只提供「给牌」选项', blActions.length === 1 && String(blActions[0]).includes('give'), blActions)
    s3.pendingResponseQueue = []

    const s3b = build(['wangling_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3115)
    s3b.pendingResponseQueue = []
    s3b.turnSerial = 6
    s3b.turnPhase = TurnPhase.ACTION
    s3b.activeGeneralIndex = 3
    const wl2 = s3b.generals[3]
    const tgt2 = s3b.generals[0]
    wl2.hand = [card('bl2', BasicCardName.ATTACK, CardSuit.SPADE, 2)]
    tgt2.hand = [card('bl3', BasicCardName.DODGE, CardSuit.HEART, 3)]
    handleUseSkill(s3b, HUMAN_PLAYER_ID, { skillId: 'wangling_zu_bolong' } as any)
    handleRespond(s3b, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    const payOpt = ((s3b.pendingResponseQueue.find(p => (p as any).context?.skillId === 'wangling_zu_bolong_choice') as any)?.context?.options ?? [])
        .find((o: any) => String(o.action ?? o.value).includes('pay'))
    check('驳龙：目标有牌时提供「交给 X 张牌」选项', !!payOpt)
    handleRespond(s3b, AI_PLAYER_ID, { action: 'pay' } as any)
    check('驳龙：选项二改为选择 X 张牌', !!findPending(s3b, 'wangling_zu_bolong_pay'), s3b.pendingResponseQueue.map(p => (p as any).context?.skillId))
    handleRespond(s3b, AI_PLAYER_ID, { cardId: 'bl3', cardIds: ['bl3'] } as any)
    check('驳龙：选项二交出 X 张牌并令王凌视为酒醉',
        tgt2.hand.length === 0 && wl2.hand.some(c => c.id === 'bl3') && wl2.wineDrunk === true,
        [tgt2.hand.map(c => c.id), wl2.hand.map(c => c.id), wl2.wineDrunk])

    // 求心：奖励选项含通用虚拟锦囊（如【摸两张牌】）
    const s4 = build(['wanglun_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3116)
    s4.pendingResponseQueue = []
    s4.turnSerial = 8
    s4.turnPhase = TurnPhase.ACTION
    s4.activeGeneralIndex = 3
    s4.deck = [card('qx1', BasicCardName.DODGE, CardSuit.HEART, 2), card('qx2', BasicCardName.DODGE, CardSuit.DIAMOND, 3)]
    const wlun = s4.generals[3]
    const slashQ = card('qx-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    wlun.hand = [slashQ]
    wlun.qiuxinDeclared = 'slash'
    wlun.qiuxinTargetIndex = 0
    maybeQiuxinResolve(s4, wlun, slashQ, [0])
    const qPick = s4.pendingResponseQueue.find(p => (p as any).context?.skillId === 'wanglun_zu_qiuxin_reward')
    const qRewards = ((qPick as any)?.context?.options ?? []).map((o: any) => String(o.action ?? o.value))
    check('求心：奖励选项含扩展的即时普通锦囊且始终含放弃',
        qRewards.some((a: any) => a.includes('draw_two')) && qRewards.some((a: any) => a.includes('decline')), qRewards)
    const handQ = wlun.hand.length
    handleRespond(s4, HUMAN_PLAYER_ID, { action: 'reward_trick:draw_two' } as any)
    negateWindowTimeout(s4)
    check('求心：选择「摸两张牌」奖励后摸 2 张', wlun.hand.length === handQ + 2, [handQ, wlun.hand.length, s4.pendingResponseQueue.map(p => (p as any).type)])
}

console.log('[族王氏：解悬 / 铭戒 / AI helper]')
{
    // 解悬：装备区的黑色牌可作为过河拆桥来源发动，成功后消耗限定次数
    const s = build(['wangyun_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3121)
    s.pendingResponseQueue = []
    s.turnSerial = 5
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    const wy = s.generals[3]
    const enemy = s.generals[0]
    enemy.hand = [card('jx-h1', BasicCardName.ATTACK, CardSuit.SPADE, 2)]
    const eqBlack = equipCard('jx-eq', EquipmentCardName.CROSSBOW, CardSuit.CLUB, 1)
    wy.equip.weapon = eqBlack
    wy.jiexuanYang = false
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'wangyun_zu_jiexuan', cardIds: ['jx-eq'], targetIndices: [0] } as any)
    negateWindowTimeout(s)
    // 过河拆桥由使用者从目标区域选一张牌弃置
    const dissPick = s.pendingResponseQueue[0]
    if (dissPick?.type === ResponseType.TRICK_TARGET_CARD_PICK) {
        handleRespond(s, s.generals[dissPick.targetGeneralIndex].playerId, { action: 'hand' } as any)
    }
    check('解悬：装备区黑色牌可作为过河拆桥来源发动',
        wy.equip.weapon === undefined && enemy.hand.length === 0 && !!wy.usedLimitedSkills?.includes('wangyun_zu_jiexuan'),
        [wy.equip.weapon?.id, enemy.hand.length, wy.usedLimitedSkills, s.pendingResponseQueue.map(p => (p as any).type)])

    // 解悬：距离校验，不合法不扣限定次数
    const s2 = build(['wangyun_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3122)
    s2.pendingResponseQueue = []
    s2.turnSerial = 5
    s2.turnPhase = TurnPhase.ACTION
    s2.activeGeneralIndex = 3
    const wy2 = s2.generals[3]
    const far = s2.generals[1]
    far.hand = [card('jx-h2', BasicCardName.ATTACK, CardSuit.SPADE, 3)]
    const eqRed = equipCard('jx-eq2', EquipmentCardName.CROSSBOW, CardSuit.HEART, 1)
    wy2.equip.weapon = eqRed
    wy2.jiexuanYang = true
    handleUseSkill(s2, HUMAN_PLAYER_ID, { skillId: 'wangyun_zu_jiexuan', cardIds: ['jx-eq2'], targetIndices: [1] } as any)
    check('解悬：顺手距离 1 校验（不合法不发动、不扣限定次数、装备保留）',
        wy2.equip.weapon?.id === 'jx-eq2' && !wy2.usedLimitedSkills?.includes('wangyun_zu_jiexuan') && far.hand.length === 1,
        [wy2.equip.weapon?.id, wy2.usedLimitedSkills])

    // 铭戒①：额外目标合法性校验（超出攻击范围的【杀】不追加、合法目标可追加）
    const s3 = build(['wangyun_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3123)
    s3.pendingResponseQueue = []
    s3.turnSerial = 6
    const wy3 = s3.generals[3]
    const slashM = card('mj-slash', BasicCardName.ATTACK, CardSuit.SPADE, 9)
    wy3.mingjieExtraIndex = 1 // 距 3 为 2，超攻击范围 1
    const targets = [s3.generals[4]]
    maybeMingjieExtraTarget(s3, wy3, targets as any, slashM)
    check('铭戒①：超出攻击范围的额外目标不加', targets.length === 1, targets.length)
    wy3.mingjieExtraIndex = 0 // 相邻敌人且区域有牌
    s3.generals[0].hand = [card('mj-h', BasicCardName.ATTACK, CardSuit.SPADE, 2)]
    maybeMingjieExtraTarget(s3, wy3, targets as any, card('mj-dismantle', TrickCardName.DISMANTLE, CardSuit.SPADE, 3))
    check('铭戒①：合法额外目标（有牌可拆）追加', targets.length === 2, targets.length)

    // 铭戒②：弃牌堆中本回合使用过的装备牌可被再次使用（实体牌）
    const s4 = build(['wangyun_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3124)
    s4.pendingResponseQueue = []
    s4.turnSerial = 10
    s4.turnPhase = TurnPhase.ACTION
    s4.activeGeneralIndex = 0
    const wy4 = s4.generals[3]
    const turnOwner = s4.generals[0]
    wy4.mingjieTargetIndex = 0
    const reuseEq = equipCard('mj-reuse-eq', EquipmentCardName.CROSSBOW, CardSuit.CLUB, 1)
    reuseEq.centralTurn = 10
    s4.discard = [reuseEq]
    maybeMingjieEndUse(s4, turnOwner)
    const mjPick = s4.pendingResponseQueue.find(p => (p as any).context?.skillId === 'wangyun_zu_mingjie_reuse')
    const mjCtx: any = mjPick ? ((mjPick as any).context ?? {}) : {}
    const mjIds: string[] = mjCtx.candidateCardIds ?? mjCtx.cardIds ?? []
    check('铭戒②：弃牌堆本回合使用过的装备牌进入复用候选', !!mjPick && mjIds.includes('mj-reuse-eq'),
        [mjPick && (mjPick as any).context?.skillId, mjIds, s4.pendingResponseQueue.map(p => (p as any).context?.skillId)])

    // AI 攻略 helper：岸然、告变、驳龙、抚循
    const sa = build(['wangchen_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3131)
    check('AI 岸然：同一阵营 ≥2 且 X≤2 时选团队摸牌', pickAnranMode(sa, 3) === 'anran_team', pickAnranMode(sa, 3))
    sa.generals[5].hand = [card('ai1', BasicCardName.ATTACK, CardSuit.SPADE, 1)]
    const anranPicks = pickAnranTargets(sa, 3, [0, 1, 2, 3, 4, 5], 2)
    check('AI 岸然：只选己方手牌最少的角色且不选敌人',
        anranPicks.length === 2 && anranPicks.every(i => i >= 3), anranPicks)
    const sb = build(['wangling_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3132)
    const boss = sb.generals[3]
    boss.hand = [card('ai2', BasicCardName.ATTACK, CardSuit.SPADE, 2)]
    sb.generals[0].hand = []
    sb.generals[1].hand = [card('ai2b', BasicCardName.ATTACK, CardSuit.SPADE, 2)]
    sb.generals[2].hand = [card('ai2c', BasicCardName.ATTACK, CardSuit.SPADE, 2), card('ai2d', BasicCardName.DODGE, CardSuit.HEART, 3)]
    const bolongPick = pickBolongTarget(sb, 3, [0, 1, 2, 4, 5])
    check('AI 驳龙：优先低手牌/低血的敌人', bolongPick === 0, bolongPick)
    const sc = build(['wangling_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3133)
    sc.generals[3].hand = [card('ai3', BasicCardName.ATTACK, CardSuit.SPADE, 2), card('ai4', BasicCardName.ATTACK, CardSuit.CLUB, 3)]
    sc.generals[0].hand = [card('ai5', BasicCardName.DODGE, CardSuit.HEART, 4)]
    check('AI 驳龙：交不起 X 张牌只能吃雷杀（give）', pickBolongChoice(sc, 0, 3) === 'give', pickBolongChoice(sc, 0, 3))
    const sd = build(['wanghun_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3134)
    sd.generals[3].hand = [card('ai6', BasicCardName.ATTACK, CardSuit.SPADE, 1), card('ai7', BasicCardName.ATTACK, CardSuit.CLUB, 2),
        card('ai8', BasicCardName.DODGE, CardSuit.HEART, 3), card('ai9', BasicCardName.DODGE, CardSuit.DIAMOND, 4)]
    sd.generals[0].hand = [card('ai10', BasicCardName.ATTACK, CardSuit.SPADE, 5), card('ai11', BasicCardName.ATTACK, CardSuit.CLUB, 6)]
    sd.generals[0].phaseStartHandCount = 2
    const fxPlan = pickFuxunPlan(sd, 3)
    check('AI 抚循：优先找到能让双方手牌相等的给牌转化目标',
        fxPlan?.mode === 'give' && fxPlan.targetIndex === 0 && fxPlan.convert === true, fxPlan)
}

console.log('[族王氏：作者确认口径（铭戒②多张 / 剩墨响应 / 岸然响应）]')
{
    // 铭戒②：被标记角色回合结束时，可依次使用弃牌堆中多张本回合用过的牌
    const mj = build(['wangyun_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3141)
    mj.pendingResponseQueue = []
    mj.turnSerial = 20
    mj.turnPhase = TurnPhase.ACTION
    mj.activeGeneralIndex = 3
    const mjWy = mj.generals[3]
    mjWy.mingjieTargetIndex = 0
    const mjEq1 = equipCard('mj-seq-eq1', EquipmentCardName.CROSSBOW, CardSuit.CLUB, 1)
    const mjEq2 = equipCard('mj-seq-eq2', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2, EquipSlot.ARMOR)
    for (const c of [mjEq1, mjEq2]) c.centralTurn = 20
    mj.discard = [mjEq1, mjEq2]
    maybeMingjieEndUse(mj, mj.generals[0])
    check('铭戒②：回合结束先提供弃牌堆复用候选', !!findPending(mj, 'wangyun_zu_mingjie_reuse'))
    handleRespond(mj, HUMAN_PLAYER_ID, { cardIds: ['mj-seq-eq1'] } as any)
    check('铭戒②：使用第一张后仍可继续使用第二张',
        !!findPending(mj, 'wangyun_zu_mingjie_reuse') && mjWy.equip.weapon?.id === 'mj-seq-eq1'
        && !((findPending(mj, 'wangyun_zu_mingjie_reuse')?.context as any)?.candidateCardIds ?? []).includes('mj-seq-eq1'),
        [mjWy.equip.weapon?.id, findPending(mj, 'wangyun_zu_mingjie_reuse')?.context])
    handleRespond(mj, HUMAN_PLAYER_ID, { cardIds: ['mj-seq-eq2'] } as any)
    check('铭戒②：第二张也可使用且用完后不再重复询问',
        mjWy.equip.armor?.id === 'mj-seq-eq2' && !findPending(mj, 'wangyun_zu_mingjie_reuse'),
        [mjWy.equip.armor?.id, mj.pendingResponseQueue.map(p => (p as any).context?.skillId)])

    // 剩墨：响应【杀】时从本回合弃牌堆取非极值点数牌，视为使用【闪】
    const sm = build(['wangmingshan_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3142)
    sm.pendingResponseQueue = []
    sm.turnSerial = 30
    sm.roundSerial = 30
    sm.turnPhase = TurnPhase.ACTION
    sm.activeGeneralIndex = 2
    const smWm = sm.generals[3]
    smWm.hand = []
    const smMin = card('sm-min', BasicCardName.ATTACK, CardSuit.SPADE, 1)
    const smMid = card('sm-mid', BasicCardName.DODGE, CardSuit.HEART, 6)
    const smMax = card('sm-max', BasicCardName.ATTACK, CardSuit.CLUB, 13)
    for (const c of [smMin, smMid, smMax]) c.centralTurn = 30
    sm.discard = [smMin, smMid, smMax]
    const smSlash = card('sm-enemy-slash', BasicCardName.ATTACK, CardSuit.SPADE, 4)
    sm.generals[2].hand = [smSlash]
    handleUseCard(sm, AI_PLAYER_ID, { cardId: smSlash.id, targetIndices: [3] } as any)
    const smDodgeAsk = sm.pendingResponseQueue.find(p => p.type === ResponseType.DODGE && p.targetGeneralIndex === 3)
    check('剩墨：闪响应前出现出闪询问', !!smDodgeAsk, sm.pendingResponseQueue.map(p => p.type))
    const smDodgeRes = handleRespond(sm, HUMAN_PLAYER_ID, { action: 'shengmo', cardId: 'sm-mid' } as any)
    check('剩墨：响应【闪】可从本回合弃牌堆取牌并视为使用【闪】',
        !(smDodgeRes as any)?.error && smWm.hp === smWm.maxHp
        && smWm.shengmoRound === 30 && (smWm.shengmoUsedBasics ?? []).includes(BasicCardName.DODGE)
        && smWm.hand.some(c => c.id === 'sm-mid') && !sm.discard.some(c => c.id === 'sm-mid'),
        [smDodgeRes, smWm.hp, smWm.shengmoRound, smWm.shengmoUsedBasics, smWm.hand.map(c => c.id)])

    // 剩墨：响应【杀】（决斗）时同样可从本回合弃牌堆取牌，视为使用【杀】
    const smd = build(['wangmingshan_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3143)
    smd.pendingResponseQueue = []
    smd.turnSerial = 31
    smd.roundSerial = 31
    smd.turnPhase = TurnPhase.ACTION
    smd.activeGeneralIndex = 2
    const smdWm = smd.generals[3]
    smdWm.hand = []
    const smdMin = card('smd-min', BasicCardName.ATTACK, CardSuit.SPADE, 2)
    const smdMid = card('smd-mid', BasicCardName.ATTACK, CardSuit.HEART, 7)
    const smdMax = card('smd-max', BasicCardName.ATTACK, CardSuit.CLUB, 13)
    for (const c of [smdMin, smdMid, smdMax]) c.centralTurn = 31
    smd.discard = [smdMin, smdMid, smdMax]
    const duelCard = card('smd-duel', TrickCardName.DUEL, CardSuit.SPADE, 1, CardCategory.TRICK, { trickType: TrickType.INSTANT })
    smd.generals[2].hand = [duelCard]
    handleUseCard(smd, AI_PLAYER_ID, { cardId: duelCard.id, targetIndices: [3] } as any)
    if (smd.negateWindow) negateWindowTimeout(smd)
    const smdDuelAsk = smd.pendingResponseQueue.find(p => p.type === ResponseType.ATTACK_DUEL && p.targetGeneralIndex === 3)
    check('剩墨：决斗出杀询问已建立', !!smdDuelAsk, smd.pendingResponseQueue.map(p => (p as any).type))
    const smdRes = handleRespond(smd, HUMAN_PLAYER_ID, { action: 'shengmo', cardId: 'smd-mid' } as any)
    check('剩墨：响应【杀】可从本回合弃牌堆取牌并视为使用【杀】',
        !(smdRes as any)?.error && (smdWm.shengmoUsedBasics ?? []).includes(BasicCardName.ATTACK)
        && smd.pendingResponseQueue[0]?.type === ResponseType.ATTACK_DUEL
        && smd.pendingResponseQueue[0]?.targetGeneralIndex === 2,
        [smdRes, smdWm.shengmoUsedBasics, smd.pendingResponseQueue.map(p => [p.type, p.targetGeneralIndex])])

    // 岸然：响应【闪】与濒死【桃】时，岸然牌同样不能使用；用出非岸然牌后解除标记
    const ar = build(['wangchen_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3144)
    ar.pendingResponseQueue = []
    ar.turnSerial = 40
    ar.turnPhase = TurnPhase.ACTION
    ar.activeGeneralIndex = 2
    const arWc = ar.generals[3]
    const arBlockedDodge = card('ar-resp-dodge', BasicCardName.DODGE, CardSuit.HEART, 8)
    arBlockedDodge.anranBlockTurn = 40
    const arNormalDodge = card('ar-resp-dodge2', BasicCardName.DODGE, CardSuit.DIAMOND, 9)
    const arStillBlocked = card('ar-resp-dodge3', BasicCardName.DODGE, CardSuit.CLUB, 10)
    arStillBlocked.anranBlockTurn = 40
    arWc.hand = [arBlockedDodge, arNormalDodge, arStillBlocked]
    const arSlash = card('ar-enemy-slash', BasicCardName.ATTACK, CardSuit.SPADE, 5)
    ar.generals[2].hand = [arSlash]
    handleUseCard(ar, AI_PLAYER_ID, { cardId: arSlash.id, targetIndices: [3] } as any)
    const arDodgeAsk = ar.pendingResponseQueue.find(p => p.type === ResponseType.DODGE && p.targetGeneralIndex === 3)
    const arBlockedRes = arDodgeAsk
        ? handleRespond(ar, HUMAN_PLAYER_ID, { cardId: arBlockedDodge.id } as any)
        : undefined
    check('岸然：响应出【闪】的岸然牌被拦截且留在手中',
        !!(arBlockedRes as any)?.error && /岸然/.test(String((arBlockedRes as any)?.error))
        && arWc.hand.some(c => c.id === arBlockedDodge.id) && arWc.hp === arWc.maxHp,
        [arBlockedRes, arWc.hand.map(c => c.id), arWc.hp])
    if (arDodgeAsk) handleRespond(ar, HUMAN_PLAYER_ID, { cardId: arNormalDodge.id } as any)
    check('岸然：响应中使用非岸然牌后解除其余岸然标记',
        arStillBlocked.anranBlockTurn !== 40,
        [arStillBlocked.anranBlockTurn, ar.pendingResponseQueue.map(p => p.type)])
    arWc.hand.push(card('ar-save-peach', BasicCardName.PEACH, CardSuit.HEART, 3))
    const arBlockedPeach = arWc.hand[arWc.hand.length - 1]
    arBlockedPeach.anranBlockTurn = 40
    arWc.hp = 0
    ar.pendingResponseQueue = [{
        type: ResponseType.PEACH_SAVE_ASK,
        targetGeneralIndex: 3,
        context: {
            dyingGeneralIndex: 3, attackerGeneralIndex: 2, remainingAskers: [], neededHp: 1,
            dyingFromDamage: true,
        },
    } as any]
    const arPeachRes = handleRespond(ar, HUMAN_PLAYER_ID, { action: 'peach', cardId: arBlockedPeach.id } as any)
    check('岸然：濒死求桃的岸然牌同样不能使用',
        !!(arPeachRes as any)?.error && /岸然/.test(String((arPeachRes as any)?.error))
        && arWc.hp === 0 && arWc.hand.some(c => c.id === arBlockedPeach.id),
        [arPeachRes, arWc.hp, arWc.hand.map(c => c.id)])
}

finishChecks('族王氏 8 组攻略内化')