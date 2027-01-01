/**
 * 单机引擎回归检查：npm run check --workspace=client
 * 全部用例使用固定随机种子，失败时退出码非 0。
 */
import { Faction, TurnPhase, CardSuit, CardCategory, BasicCardName, TrickCardName, TrickType, EquipSlot, EquipmentCardName, ResponseType } from 'sgsoffline-shared'
import { pendingCtx } from '../../src/engine/pending-context'
import { markCentralCard } from '../../src/engine/game-actions/base'
import { getHandLimit } from '../../src/engine/game-state'
import { getGeneralById, BRAWL_POOL_IDS } from '../../src/engine/generals'
import { cardUseInfo } from '../../src/engine/legal-actions'
import { positionRoleOf } from '../../src/engine/position-roles'
import { dealDamage, handleRespond, handleUseCard, handleUseSkill, negateWindowTimeout, processAutoExecutePending, syncCardState, maybeHongyuan, triggerChumingTurnEnd, maybeBolanActionPhasePrompt, expireBolan, maybeXiongjinActionStart, maybeXiongjinDiscardPhase, maybeJinjinReturn, maybeShijiEnd, maybeSilunPrep, maybeShanduanPhase, maybeHuaiyuanLosses, maybeHuaiyuanDeathTransfer, maybeWeishuDraw, maybeWeishuDiscard, askLuoying, maybeTianfengSijian, noteExpansionCardUsed, } from '../../src/engine/game-actions'
import { restoreOriginalCard } from '../../src/engine/game-actions/responses/shared'
import { resolveNegateWindow } from '../../src/engine/game-actions/skill-core'
import { HUMAN_PLAYER_ID, AI_PLAYER_ID } from '../../src/engine/local-match'
import { handleEndTurn, finishTurn, handleDiscard, runTurnStart, enterDiscardPhaseOrSkip, enterDiscardPhase } from '../../src/engine/turn-manager'
import { aiRespond } from '../../src/engine/local-ai'
import { GENERAL_IMAGE } from '../../src/data/generalImages'
import { GENERAL_ART_FALLBACK } from '../../src/data/generalArtFallbacks'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'

console.log('[成济：透髓]')
{
    // 两张牌置底，视为使用需两张闪的杀
    const s = build(['chengji', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 651)
    s.turnSerial = 1
    const cj = s.generals[3]
    const zj = s.generals[2]
    cj.hand = [
        card('ts-a', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('ts-b', BasicCardName.PEACH, CardSuit.HEART, 4),
    ]
    const res = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'chengji_tousui', cardIds: ['ts-a', 'ts-b'], targetIndices: [2] } as any)
    check('透髓：可视为使用杀', !(res && 'error' in res), res)
    check('透髓：所选牌按顺序置于牌堆底',
        s.deck.length === 2 && s.deck[0].id === 'ts-a' && s.deck[1].id === 'ts-b',
        s.deck.map((c) => c.id))
    check('透髓：牌子离开手牌', cj.hand.length === 0, cj.hand.map((c) => c.id))
    const dodge = s.pendingResponseQueue.find((p) => p.type === ResponseType.DODGE)
    check('透髓：需两张闪才能抵消', pendingCtx(dodge).requiredDodges === 2, dodge?.context)
    handleRespond(s, AI_PLAYER_ID, { action: 'decline' } as any)
    check('透髓：未出闪受到伤害，且非实体牌伤害触发畜鸣+1',
        zj.hp === zj.maxHp - 2, `${zj.hp}/${zj.maxHp}`)
}

{
    // 目标出两张闪完全抵消
    const s = build(['chengji', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 652)
    s.turnSerial = 1
    const cj = s.generals[3]
    const zj = s.generals[2]
    cj.hand = [
        card('ts2-a', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('ts2-b', BasicCardName.PEACH, CardSuit.HEART, 6),
    ]
    zj.hand = [
        card('ts2-d1', BasicCardName.DODGE, CardSuit.HEART, 5),
        card('ts2-d2', BasicCardName.DODGE, CardSuit.HEART, 9),
    ]
    handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'chengji_tousui', cardIds: ['ts2-a', 'ts2-b'], targetIndices: [2] } as any)
    handleRespond(s, AI_PLAYER_ID, { cardId: 'ts2-d1' } as any)
    const dodge2 = s.pendingResponseQueue.find((p) => p.type === ResponseType.DODGE)
    check('透髓：第一张闪后仍需一张闪',
        !!dodge2 && pendingCtx(dodge2).requiredDodges === 2 && pendingCtx(dodge2).dodgesReceived === 1,
        dodge2?.context)
    handleRespond(s, AI_PLAYER_ID, { cardId: 'ts2-d2' } as any)
    check('透髓：两张闪抵消后不受伤害', zj.hp === zj.maxHp, `${zj.hp}/${zj.maxHp}`)
    check('透髓：抵消后两张闪进入弃牌堆',
        s.discard.some((c) => c.id === 'ts2-d1') && s.discard.some((c) => c.id === 'ts2-d2'),
        s.discard.map((c) => c.id))
}

console.log('[成济：畜鸣]')
{
    // 实体牌造成伤害 → 回合结束时当【过河拆桥】对成济使用
    const s = build(['chengji', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 653)
    s.turnSerial = 1
    const cj = s.generals[3]
    const zj = s.generals[2]
    cj.hand = [
        card('cm-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('cm-hand', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    const res = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'cm-slash', targetIndices: [2] } as any)
    handleRespond(s, AI_PLAYER_ID, { action: 'decline' } as any)
    check('畜鸣：实体牌伤害不+1', zj.hp === zj.maxHp - 1, `${zj.hp}/${zj.maxHp}`)
    check('畜鸣：记录伤害牌债务',
        (zj.chumingDebts ?? []).some((d) => d.cardId === 'cm-slash' && d.sourceIndex === 3),
        zj.chumingDebts)
    triggerChumingTurnEnd(s)
    const pend = s.pendingResponseQueue.find((p) => pendingCtx(p).skillId === 'chengji_chuming_end')
    check('畜鸣：回合结束时询问当借刀杀人/拆桥使用', !!pend && pend.targetGeneralIndex === 2, queue(s))
    if (pend) {
        const r = handleRespond(s, AI_PLAYER_ID, { action: 'guohe' } as any)
        check('畜鸣：可当【过河拆桥】对成济使用', !(r && 'error' in r), r)
        negateWindowTimeout(s)
        const pick = s.pendingResponseQueue.find((p) => p.type === ResponseType.TRICK_TARGET_CARD_PICK)
        check('畜鸣：拆桥目标为成济', !!pick && pendingCtx(pick).targetIndex === 3, pick?.context)
        if (pick) {
            handleRespond(s, AI_PLAYER_ID, { action: 'hand' } as any)
            check('畜鸣：成济的手牌被弃置', cj.hand.length === 0, cj.hand.map((c) => c.id))
        }
    }
}

{
    // 持武器时可当【借刀杀人】令成济对其指定的角色出杀
    const s = build(['chengji', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 654)
    s.turnSerial = 1
    const cj = s.generals[3]
    const zj = s.generals[2]
    cj.equip.weapon = card('cm-w', EquipmentCardName.KYLIN_BOW, CardSuit.HEART, 5,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 5 })
    cj.hand = [card('cm2-slash', BasicCardName.ATTACK, CardSuit.SPADE, 8)]
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'cm2-slash', targetIndices: [2] } as any)
    handleRespond(s, AI_PLAYER_ID, { action: 'decline' } as any)
    triggerChumingTurnEnd(s)
    const pend = s.pendingResponseQueue.find((p) => pendingCtx(p).skillId === 'chengji_chuming_end')
    const options = (pendingCtx(pend).options as { action: string }[] | undefined) ?? []
    check('畜鸣：持武器时提供借刀杀人选项',
        options.some((o) => o.action.startsWith('jiedao:')), options.map((o) => o.action))
    if (pend) {
        const jiedao = options.find((o) => o.action.startsWith('jiedao:'))?.action
        const r = handleRespond(s, AI_PLAYER_ID, { action: jiedao } as any)
        check('畜鸣：可当【借刀杀人】使用', !(r && 'error' in r), r)
        negateWindowTimeout(s)
        const borrow = s.pendingResponseQueue.find((p) => p.type === ResponseType.BORROW_SWORD_RESPONSE)
        check('畜鸣：借刀杀人询问成济出杀', !!borrow && borrow.targetGeneralIndex === 3, queue(s))
    }
}

console.log('[杨艳：选备]')
{
    // 选牌 → 目标视为无距离限制地杀杨艳；未出闪受伤后杨艳摸两张
    const s = build(['yangyan', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 661)
    s.turnSerial = 1
    const yy = s.generals[3]
    const zj = s.generals[2]
    yy.hand = [card('xb-yy', BasicCardName.PEACH, CardSuit.HEART, 3)]
    zj.hand = [card('xb-c', BasicCardName.PEACH, CardSuit.HEART, 4)]
    s.deck = [
        card('xb-d1', BasicCardName.DODGE, CardSuit.HEART, 5),
        card('xb-d2', BasicCardName.DODGE, CardSuit.HEART, 6),
        card('xb-d3', BasicCardName.DODGE, CardSuit.HEART, 7),
    ]
    const res = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'yangyan_xuanbei', targetIndices: [2] } as any)
    check('选备：可发起选牌', !(res && 'error' in res), res)
    const pick = s.pendingResponseQueue.find((p) => p.type === ResponseType.TRICK_TARGET_CARD_PICK)
    check('选备：由杨艳选择目标区域内的牌',
        !!pick && pendingCtx(pick).trickType === 'xuanbei'
        && pendingCtx(pick).targetIndex === 2 && pick.targetGeneralIndex === 3, pick?.context)
    const again = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'yangyan_xuanbei', targetIndices: [2] } as any)
    check('选备：出牌阶段限一次', !!again && 'error' in again, again)
    if (pick) {
        const r = handleRespond(s, HUMAN_PLAYER_ID, { action: 'hand' } as any)
        check('选备：选牌后目标视为使用杀', !(r && 'error' in r), r)
        check('选备：所选牌离开目标区域', zj.hand.length === 0, zj.hand.map((c) => c.id))
        const dodge = s.pendingResponseQueue.find((p) => p.type === ResponseType.DODGE)
        check('选备：杨艳成为【杀】的目标',
            !!dodge && dodge.targetGeneralIndex === 3
            && pendingCtx(dodge).attackerGeneralIndex === 2, dodge?.context)
        check('选备：视为使用的杀不计入次数限制', s.attackUsedThisTurn === 0, s.attackUsedThisTurn)
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('选备：未出闪受伤后摸两张',
            yy.hp === yy.maxHp - 1 && yy.hand.length === 3, `${yy.hp}/${yy.maxHp} ${yy.hand.length}`)
        check('选备：结算后清理标记', yy.xuanbeiSlashId === undefined, yy.xuanbeiSlashId)
    }
}

{
    // 杨艳自己出闪 → 未受伤摸一张
    const s = build(['yangyan', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 662)
    s.turnSerial = 1
    const yy = s.generals[3]
    const zj = s.generals[2]
    yy.hand = [
        card('xb2-dodge', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('xb2-peach', BasicCardName.PEACH, CardSuit.HEART, 8),
    ]
    zj.hand = [card('xb2-c', BasicCardName.DODGE, CardSuit.DIAMOND, 9)]
    s.deck = [card('xb2-draw', BasicCardName.PEACH, CardSuit.HEART, 10)]
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'yangyan_xuanbei', targetIndices: [2] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'hand' } as any)
    const dodge = s.pendingResponseQueue.find((p) => p.type === ResponseType.DODGE)
    check('选备：目标以所选牌当杀', !!dodge && pendingCtx(dodge).attackCard?.suit === CardSuit.DIAMOND,
        dodge?.context)
    handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'xb2-dodge' } as any)
    check('选备：出闪未受伤摸一张', yy.hand.length === 2 && yy.hp === yy.maxHp,
        `${yy.hand.length} ${yy.hp}/${yy.maxHp}`)
}

console.log('[杨艳：娴婉]')
{
    // 横置时重置，视为使用杀
    const s = build(['yangyan', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 671)
    s.turnSerial = 1
    const yy = s.generals[3]
    const blocked = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'yangyan_xianwan', targetIndices: [2] } as any)
    check('娴婉：未横置不能发动', !!blocked && 'error' in blocked, blocked)
    yy.chained = true
    const res = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'yangyan_xianwan', targetIndices: [2] } as any)
    check('娴婉：横置时重置并视为使用杀', !(res && 'error' in res), res)
    check('娴婉：武将牌已重置', !yy.chained, yy.chained)
    check('娴婉：产生出闪询问',
        s.pendingResponseQueue[0]?.type === ResponseType.DODGE
        && s.pendingResponseQueue[0].targetGeneralIndex === 2, queue(s))
}

{
    // 未横置时响应【杀】：横置武将牌，视为出闪
    const s = build(['yangyan', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 672)
    s.turnSerial = 1
    const zj = s.generals[2]
    const yy = s.generals[3]
    zj.hand = [card('xw-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.activeGeneralIndex = 2
    s.activePlayerFaction = Faction.COOL
    handleUseCard(s, AI_PLAYER_ID, { cardId: 'xw-slash', targetIndices: [3] } as any)
    const dodge = s.pendingResponseQueue.find((p) => p.type === ResponseType.DODGE)
    check('娴婉：成为杀的目标', !!dodge && dodge.targetGeneralIndex === 3, queue(s))
    const res = handleRespond(s, HUMAN_PLAYER_ID, { action: 'xianwan_dodge' } as any)
    check('娴婉：未横置时横置视为出闪', !(res && 'error' in res), res)
    check('娴婉：武将被横置且未受伤', yy.chained === true && yy.hp === yy.maxHp,
        `${yy.chained} ${yy.hp}/${yy.maxHp}`)

    // 已横置时不能再次视为出闪
    zj.hand = [card('xw-slash2', BasicCardName.ATTACK, CardSuit.SPADE, 8)]
    handleUseCard(s, AI_PLAYER_ID, { cardId: 'xw-slash2', targetIndices: [3] } as any)
    const res2 = handleRespond(s, HUMAN_PLAYER_ID, { action: 'xianwan_dodge' } as any)
    check('娴婉：横置时不能再视为出闪', !!res2 && 'error' in res2, res2)
}

{
    // 南蛮入侵：横置时重置武将牌视为出杀
    const s = build(['yangyan', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 673)
    s.turnSerial = 1
    const yy = s.generals[3]
    yy.chained = true
    s.pendingResponseQueue = [{
        type: ResponseType.AOE_ATTACK,
        targetGeneralIndex: 3,
        context: { sourceGeneralIndex: 2, trickCardName: TrickCardName.BARBARIANS },
    }]
    const res = handleRespond(s, HUMAN_PLAYER_ID, { action: 'xianwan_slash' } as any)
    check('娴婉：横置时重置视为出杀', !(res && 'error' in res) && !yy.chained, res)
    check('娴婉：南蛮入侵未受伤',
        yy.hp === yy.maxHp && s.pendingResponseQueue.length === 0, `${yy.hp}/${yy.maxHp} ${queue(s)}`)
}

console.log('[钟琰：博览]')
{
    // 自己的出牌阶段：不觉醒失去体力，钟琰随机抽三个技能三选一，阶段结束收回
    const s = build(['zhongyan', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 681)
    s.turnSerial = 1
    s.turnPhase = TurnPhase.ACTION
    const zy = s.generals[3]
    maybeBolanActionPhasePrompt(s, zy)
    const ask = findPending(s, 'zhongyan_bolan')
    check('博览：出牌阶段开始时询问', !!ask && ask.targetGeneralIndex === 3, queue(s))
    if (ask) {
        const r = handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        check('博览：确认后进入三选一', !(r && 'error' in r), r)
        check('博览：自己发动不失去体力', zy.hp === zy.maxHp, `${zy.hp}/${zy.maxHp}`)
        const pick = findPending(s, 'zhongyan_bolan_pick')
        const cands = pick ? ((pendingCtx(pick).zhongyan_bolan_candidates as string[] | undefined) ?? []) : []
        check('博览：随机抽取三个技能', !!pick && pick.targetGeneralIndex === 3 && cands.length === 3, cands)
        if (pick) {
            const chosen = cands[1]
            handleRespond(s, HUMAN_PLAYER_ID, { action: chosen } as any)
            check('博览：本阶段视为拥有所选技能',
                zy.bolanGranted === chosen && (zy.acquiredSkills ?? []).includes(chosen), zy.acquiredSkills)
            expireBolan(s)
            check('博览：阶段结束收回技能',
                zy.bolanGranted === undefined && !(zy.acquiredSkills ?? []).includes(chosen), zy.acquiredSkills)
        }
        maybeBolanActionPhasePrompt(s, zy)
        check('博览：同一出牌阶段只询问一次', !findPending(s, 'zhongyan_bolan'), queue(s))
    }
}

{
    // 其他角色的出牌阶段：当前回合角色失去1点体力，由钟琰选择技能
    const s = build(['zhongyan', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 682)
    s.turnSerial = 2
    s.turnPhase = TurnPhase.ACTION
    const cc = s.generals[2]
    maybeBolanActionPhasePrompt(s, cc)
    const ask = findPending(s, 'zhongyan_bolan')
    check('博览：其他角色出牌阶段同样询问', !!ask && ask.targetGeneralIndex === 2, queue(s))
    if (ask) {
        handleRespond(s, AI_PLAYER_ID, { action: 'confirm' } as any)
        check('博览：非持有者失去1点体力', cc.hp === cc.maxHp - 1, `${cc.hp}/${cc.maxHp}`)
        const pick = findPending(s, 'zhongyan_bolan_pick')
        check('博览：由钟琰选择授予的技能', !!pick && pick.targetGeneralIndex === 3, queue(s))
        if (pick) {
            const cands = (pendingCtx(pick).zhongyan_bolan_candidates as string[] | undefined) ?? []
            handleRespond(s, HUMAN_PLAYER_ID, { action: cands[0] } as any)
            check('博览：技能授予当前回合角色',
                !!cc.bolanGranted && (cc.acquiredSkills ?? []).includes(cc.bolanGranted), cc.acquiredSkills)
        }
    }
}

console.log('[钟琰：仪法]')
{
    // 其他角色用【杀】或黑色普通锦囊指定钟琰为目标后，其本回合手牌上限-1
    const s = build(['zhongyan', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 691)
    s.turnSerial = 1
    s.turnPhase = TurnPhase.ACTION
    const zy = s.generals[3]
    const cc = s.generals[2]
    cc.hand = [card('yf-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.activeGeneralIndex = 2
    s.activePlayerFaction = Faction.COOL
    handleUseCard(s, AI_PLAYER_ID, { cardId: 'yf-slash', targetIndices: [3] } as any)
    check('仪法：被杀指定后使用者手牌上限-1', cc.handLimitDelta === -1, cc.handLimitDelta)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)

    cc.hand = [card('yf-dm', TrickCardName.DISMANTLE, CardSuit.CLUB, 3, CardCategory.TRICK, { trickType: 'instant' })]
    zy.hand = [card('yf-peach', BasicCardName.PEACH, CardSuit.HEART, 3)]
    s.attackUsedThisTurn = 0
    handleUseCard(s, AI_PLAYER_ID, { cardId: 'yf-dm', targetIndices: [3] } as any)
    check('仪法：黑色普通锦囊指定后再-1', cc.handLimitDelta === -2, cc.handLimitDelta)
}

{
    // 红色普通锦囊不触发；锦囊不能指定自己（视为不满足“其他角色”）
    const s = build(['zhongyan', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 692)
    s.turnSerial = 1
    s.turnPhase = TurnPhase.ACTION
    const cc = s.generals[2]
    cc.hand = [card('yf2-duel', TrickCardName.DUEL, CardSuit.HEART, 1, CardCategory.TRICK, { trickType: 'instant' })]
    s.activeGeneralIndex = 2
    s.activePlayerFaction = Faction.COOL
    handleUseCard(s, AI_PLAYER_ID, { cardId: 'yf2-duel', targetIndices: [3] } as any)
    check('仪法：红色普通锦囊不触发',
        cc.handLimitDelta === undefined || cc.handLimitDelta === 0, cc.handLimitDelta)
}

console.log('[武将原画映射]')
{
    // 界伏完补了自己的图之后要从共用表里摘掉；两条必须同时成立，否则会出现
    // 「映射指向自己、但共用表还留着一行」的半更新状态（_images-check 的失效条目断言也会红）。
    check('界伏完指向自己的原画且不在共用表', GENERAL_IMAGE['fuwan_jie'] === '/generals/fuwan_jie.webp'
        && GENERAL_ART_FALLBACK['fuwan_jie'] === undefined,
        `${GENERAL_IMAGE['fuwan_jie']} / fallback=${GENERAL_ART_FALLBACK['fuwan_jie']}`)
}

console.log('[星董卓 / 谋戏志才 / 周不疑：定义与乱斗池]')
{
    const dong = getGeneralById('dongzhuo_xing')!
    check('星董卓3/4群势力，雄进+镇边+暴袭',
        dong.maxHp === 4 && dong.startingHp === 3 && dong.kingdom === 'qun'
        && dong.skills.length === 3
        && dong.skills.some(s => s.id === 'dongzhuo_xing_xiongjin')
        && dong.skills.some(s => s.id === 'dongzhuo_xing_zhenbian')
        && dong.skills.some(s => s.id === 'dongzhuo_xing_baoxi'))
    const xz = getGeneralById('xizhicai_mou')!
    check('谋戏志才3血魏势力，薪传+金烬',
        xz.maxHp === 3 && xz.kingdom === 'wei' && xz.skills.length === 2
        && xz.skills.some(s => s.id === 'xizhicai_mou_xinchuan')
        && xz.skills.some(s => s.id === 'xizhicai_mou_jinjin'))
    const zby = getGeneralById('zhoubuyi')!
    check('周不疑3血魏势力，十计+四论',
        zby.maxHp === 3 && zby.kingdom === 'wei' && zby.skills.length === 2
        && zby.skills.some(s => s.id === 'zhoubuyi_shiji')
        && zby.skills.some(s => s.id === 'zhoubuyi_silun'))
    check('乱斗池含三名新武将',
        ['dongzhuo_xing', 'xizhicai_mou', 'zhoubuyi'].every(id => BRAWL_POOL_IDS.includes(id)))
    // 定位可以来自覆盖表，也可以由流派派生；这里守「有定位」，不守「覆盖表里有键」
    check('三名新武将均有定位',
        ['dongzhuo_xing', 'xizhicai_mou', 'zhoubuyi'].every(id => positionRoleOf(id).source !== 'fallback'))
}

console.log('[星董卓：雄进 / 镇边 / 暴袭]')
{
    // 雄进①：自己回合开始时摸已损失体力值张牌，弃牌阶段弃置所有非基本牌
    const s = build(['dongzhuo_xing', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 801)
    s.turnSerial = 1
    s.activeGeneralIndex = 3
    const dong = s.generals[3]
    dong.hp = 2
    s.deck = [1, 2, 3].map(n => card(`xj-${n}`, BasicCardName.DODGE, CardSuit.HEART, n))
    const xjBefore = dong.hand.length
    maybeXiongjinActionStart(s, dong)
    check('雄进①：出牌阶段开始询问', !!findPending(s, 'dongzhuo_xing_xiongjin_self'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('雄进①：摸已损失体力值张牌', dong.hand.length === xjBefore + 2, dong.hand.length - xjBefore)
    dong.hand = [
        card('xj-b', BasicCardName.ATTACK, CardSuit.SPADE, 1),
        card('xj-t', TrickCardName.DISMANTLE, CardSuit.CLUB, 2, CardCategory.TRICK, { trickType: 'instant' }),
        card('xj-e', 'qinggang_sword', CardSuit.SPADE, 6, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON }),
    ]
    const xjDiscarded = maybeXiongjinDiscardPhase(s, dong)
    check('雄进①：弃牌阶段弃置所有非基本牌',
        xjDiscarded && dong.hand.length === 1 && dong.hand[0].name === BasicCardName.ATTACK,
        dong.hand.map(c => c.name))
    maybeXiongjinActionStart(s, dong)
    check('雄进①：每轮仅限一次', !findPending(s, 'dongzhuo_xing_xiongjin_self'), queue(s))
}

{
    // 雄进②：其他角色出牌阶段开始时令其摸牌，其弃牌阶段弃置所有基本牌
    const s = build(['dongzhuo_xing', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 802)
    s.turnSerial = 2
    const dong = s.generals[3]
    const huatuo = s.generals[4]
    dong.hp = 4
    s.deck = [1, 2, 3].map(n => card(`xj2-${n}`, BasicCardName.DODGE, CardSuit.CLUB, n))
    const xj2Before = huatuo.hand.length
    maybeXiongjinActionStart(s, huatuo)
    const xj2Pending = findPending(s, 'dongzhuo_xing_xiongjin_other')
    check('雄进②：其他角色出牌阶段开始询问',
        !!xj2Pending && xj2Pending.targetGeneralIndex === 3, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('雄进②：令其摸已损失体力值张牌', huatuo.hand.length === xj2Before + 1, huatuo.hand.length - xj2Before)
    huatuo.hand = [
        card('xj2-b', BasicCardName.DODGE, CardSuit.HEART, 1),
        card('xj2-t', TrickCardName.DUEL, CardSuit.SPADE, 2, CardCategory.TRICK, { trickType: 'instant' }),
    ]
    const xj2Discarded = maybeXiongjinDiscardPhase(s, huatuo)
    check('雄进②：其弃牌阶段弃置所有基本牌',
        xj2Discarded && huatuo.hand.length === 1 && huatuo.hand[0].category === CardCategory.TRICK,
        huatuo.hand.map(c => c.name))
}

{
    // 镇边：手牌上限取体力上限；不因使用进入弃牌堆的牌集齐四花色后上限+1
    const s = build(['dongzhuo_xing', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 803)
    s.turnSerial = 1
    const dong = s.generals[3]
    dong.hp = 2
    dong.hand = []
    check('镇边①：手牌上限等于体力上限', getHandLimit(dong) === dong.maxHp,
        { limit: getHandLimit(dong), maxHp: dong.maxHp })
    syncCardState(s)
    const zbSuits = [CardSuit.SPADE, CardSuit.HEART, CardSuit.CLUB, CardSuit.DIAMOND]
    for (let i = 0; i < 4; i++) {
        s.discard.push(card(`zb-${i}`, TrickCardName.DISMANTLE, zbSuits[i], i + 2,
            CardCategory.TRICK, { trickType: 'instant' }))
    }
    const zbMaxBefore = dong.maxHp
    syncCardState(s)
    check('镇边②：集齐四花色后清除记录并加1点体力上限',
        dong.maxHp === zbMaxBefore + 1 && (dong.zhenbianSuits ?? []).length === 0,
        { maxHp: dong.maxHp, suits: dong.zhenbianSuits })
}

{
    // 暴袭①：两张基本牌同时进入弃牌堆后，减上限将手牌当【决斗】
    const s = build(['dongzhuo_xing', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 804)
    s.turnSerial = 1
    s.activeGeneralIndex = 3
    const dong = s.generals[3]
    dong.hand = [card('bx-h', BasicCardName.DODGE, CardSuit.HEART, 5)]
    syncCardState(s)
    s.discard.push(
        card('bx-1', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('bx-2', BasicCardName.DODGE, CardSuit.HEART, 4))
    syncCardState(s)
    const bxPending = findPending(s, 'dongzhuo_xing_baoxi')
    check('暴袭①：两张基本牌进入弃牌堆后询问',
        !!bxPending && pendingCtx(bxPending).dongzhuo_xing_baoxi_mode === 'duel', queue(s))
    if (bxPending) {
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        check('暴袭①：确认后选择一张手牌', !!findPending(s, 'dongzhuo_xing_baoxi_pick'), queue(s))
        handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['bx-h'] } as any)
        check('暴袭①：选牌后选择【决斗】目标', !!findPending(s, 'dongzhuo_xing_baoxi_target'), queue(s))
        const bxMaxBefore = dong.maxHp
        handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
        check('暴袭①：减1点体力上限并视为使用【决斗】', dong.maxHp === bxMaxBefore - 1,
            { maxHp: dong.maxHp, hand: dong.hand.length })
    }
}

console.log('[谋戏志才：薪传 / 金烬]')
{
    // 薪传：自己使用的锦囊进入弃牌堆后，令一名角色依次摸/弃缺失花色数张牌
    const s = build(['xizhicai_mou', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 805)
    s.turnSerial = 1
    s.activeGeneralIndex = 3
    syncCardState(s)
    const xcCard = card('xc-1', TrickCardName.DISMANTLE, CardSuit.SPADE, 7,
        CardCategory.TRICK, { trickType: 'instant' })
    xcCard.usedTurnSerial = 1
    xcCard.usedByIndex = 3
    s.discard.push(xcCard)
    syncCardState(s)
    const xcPending = findPending(s, 'xizhicai_mou_xinchuan')
    check('薪传：使用的锦囊进入弃牌堆后询问',
        !!xcPending && xcPending.targetGeneralIndex === 3, queue(s))
    if (xcPending) {
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        check('薪传：确认后选择先摸牌的角色',
            !!findPending(s, 'xizhicai_mou_xinchuan_target'), queue(s))
    }
}

{
    // 金烬：移出本回合弃牌堆中不同花色的牌，失去技能并视为使用普通锦囊
    const s = build(['xizhicai_mou', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 806)
    s.turnSerial = 2
    s.activeGeneralIndex = 3
    const xz = s.generals[3]
    const jj1 = card('jj-1', BasicCardName.DODGE, CardSuit.HEART, 2)
    const jj2 = card('jj-2', TrickCardName.DUEL, CardSuit.SPADE, 1,
        CardCategory.TRICK, { trickType: 'instant' })
    jj1.discardTurn = 2
    jj2.discardTurn = 2
    s.discard = [jj1, jj2]
    markCentralCard(s, jj1)
    markCentralCard(s, jj2)
    const jjOut = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'xizhicai_mou_jinjin' } as any)
    check('金烬：出牌阶段可发起', !jjOut || !('error' in jjOut), jjOut)
    check('金烬：询问声明锦囊牌名', !!findPending(s, 'xizhicai_mou_jinjin_name'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: TrickCardName.DRAW_TWO } as any)
    const jjPick = findPending(s, 'xizhicai_mou_jinjin_pick')
    check('金烬：选择本回合弃牌堆中不同花色的牌',
        !!jjPick && pendingCtx(jjPick).maxPicks === 2 && Number(pendingCtx(jjPick).count) === 2, queue(s))
    if (jjPick) {
        handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['jj-1', 'jj-2'] } as any)
        check('金烬：移出牌并失去技能',
            (xz.lostSkills ?? []).includes('xizhicai_mou_jinjin')
            && (xz.jinjinCards?.length ?? 0) === 2
            && !s.discard.some(c => c.id === 'jj-1' || c.id === 'jj-2'),
            { lost: xz.lostSkills, cards: xz.jinjinCards?.map(c => c.id) })
    }
}

{
    // 金烬归还：受伤回合结束时令一名角色获得移出的牌与技能
    const s = build(['xizhicai_mou', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 807)
    s.turnSerial = 3
    const xz = s.generals[3]
    xz.jinjinCards = [card('jj-r', BasicCardName.PEACH, CardSuit.HEART, 3)]
    xz.jinjinReturnArmed = 3
    xz.lostSkills = ['xizhicai_mou_jinjin']
    maybeJinjinReturn(s)
    const jjReturn = findPending(s, 'xizhicai_mou_jinjin_return')
    check('金烬：受伤回合结束询问归还',
        !!jjReturn && jjReturn.targetGeneralIndex === 3, queue(s))
    const jjHandBefore = xz.hand.length
    if (jjReturn) handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 3 } as any)
    check('金烬：归还移出牌并重新获得技能',
        xz.hand.length === jjHandBefore + 1
        && !(xz.lostSkills ?? []).includes('xizhicai_mou_jinjin')
        && (xz.acquiredSkills ?? []).includes('xizhicai_mou_jinjin'),
        { hand: xz.hand.length - jjHandBefore, lost: xz.lostSkills, acquired: xz.acquiredSkills })
}

console.log('[周不疑：十计 / 四论]')
{
    // 十计：结束阶段未造成伤害的角色可被声明牌名，再由其将一张牌当该锦囊使用
    const s = build(['zhoubuyi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 808)
    s.turnSerial = 4
    s.activeGeneralIndex = 3
    const zby = s.generals[3]
    const ending = s.generals[4]
    ending.hand = [card('sj-e', BasicCardName.ATTACK, CardSuit.SPADE, 8)]
    s.generals[0].hand = [card('sj-t1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    zby.hand = [card('sj-o', BasicCardName.DODGE, CardSuit.CLUB, 4)]
    maybeShijiEnd(s, ending)
    const sjPending = findPending(s, 'zhoubuyi_shiji')
    check('十计：结束阶段未造成伤害时询问',
        !!sjPending && sjPending.targetGeneralIndex === 3, queue(s))
    if (sjPending) {
        const sjOptions = (pendingCtx(sjPending).options as { action: string; label: string }[]) ?? []
        const sjChoice = sjOptions.find(o => o.action === TrickCardName.DUEL)
            ?? sjOptions.find(o => o.action !== 'decline')
        check('十计：可选牌名不含默认目标为自己的牌',
            sjOptions.every(o => o.action !== TrickCardName.DRAW_TWO), sjOptions.map(o => o.action))
        handleRespond(s, HUMAN_PLAYER_ID, { action: sjChoice!.action } as any)
        const sjUse = findPending(s, 'zhoubuyi_shiji_use')
        check('十计：声明后由结束回合的角色选牌',
            !!sjUse && sjUse.targetGeneralIndex === 4, queue(s))
        if (sjUse) {
            handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['sj-e'] } as any)
            check('十计：记录已声明的牌名',
                (zby.shijiNames ?? []).includes(sjChoice!.action), zby.shijiNames)
            check('十计：视为使用后询问目标',
                !!findPending(s, 'zhoubuyi_shiji_target')
                || !!findPending(s, 'zhoubuyi_shiji_finish'), queue(s))
        }
        s.turnSerial = 5
        maybeShijiEnd(s, s.generals[5])
        const sjAgain = findPending(s, 'zhoubuyi_shiji')
        const sjAgainOptions = sjAgain
            ? ((pendingCtx(sjAgain).options as { action: string }[]) ?? []) : []
        check('十计：每种牌名每轮限一次',
            !sjAgainOptions.some(o => o.action === sjChoice!.action), sjAgainOptions.map(o => o.action))
    }
}

{
    // 四论：准备阶段摸四张，依次将四张牌置于场上/牌堆顶/牌堆底
    const s = build(['zhoubuyi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 809)
    s.turnSerial = 6
    s.turnPhase = TurnPhase.TURN_START
    s.activeGeneralIndex = 3
    const zby = s.generals[3]
    const slDeckBefore = 8
    s.deck = Array.from({ length: slDeckBefore }, (_, i) =>
        card(`sl-${i}`, BasicCardName.DODGE, CardSuit.HEART, (i % 13) + 1))
    const slHandBefore = zby.hand.length
    const slAsked = maybeSilunPrep(s, zby)
    check('四论：准备阶段询问', slAsked && !!findPending(s, 'zhoubuyi_silun'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('四论：摸四张牌',
        zby.hand.length === slHandBefore + 4 && zby.zhoubuyi_silun_remaining === 4,
        { hand: zby.hand.length, remaining: zby.zhoubuyi_silun_remaining })
    const slPick = findPending(s, 'zhoubuyi_silun_pick')
    check('四论：依次选择放置的牌', !!slPick, queue(s))
    if (slPick) {
        handleRespond(s, HUMAN_PLAYER_ID, { cardIds: [zby.hand[0].id] } as any)
        check('四论：选择放置位置', !!findPending(s, 'zhoubuyi_silun_place'), queue(s))
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'bottom' } as any)
        check('四论：置于牌堆底并减少剩余次数',
            s.deck.length === slDeckBefore - 4 + 1 && zby.zhoubuyi_silun_remaining === 3,
            { deck: s.deck.length, remaining: zby.zhoubuyi_silun_remaining })
    }
}

console.log('[周处：善断 / 义烈]')
{
    // 善断②：出牌阶段开始依次为攻击范围、杀次数分配数值
    const s = build(['zhouchu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 822)
    s.turnSerial = 16
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.deck = Array.from({ length: 6 }, (_, i) =>
        card(`sd-${i}`, BasicCardName.DODGE, CardSuit.HEART, (i % 13) + 1))
    const zc = s.generals[3]
    const asked = maybeShanduanPhase(s, zc, 'action')
    const rangeAsk = findPending(s, 'zhouchu_shanduan_range')
    check('善断：出牌阶段开始询问且不可放弃',
        asked && !!rangeAsk && pendingCtx(rangeAsk).mandatory === true, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'v3' } as any)
    check('善断：攻击范围取所选数值', zc.shanduanRange === 4, zc.shanduanRange)
    const shaAsk = findPending(s, 'zhouchu_shanduan_sha')
    check('善断：再为【杀】次数上限分配', !!shaAsk, queue(s))
    if (shaAsk) handleRespond(s, HUMAN_PLAYER_ID, { action: 'v2' } as any)
    check('善断：【杀】次数上限加值',
        zc.shanduanShaValue === 3 && (zc.slashLimitDelta ?? 0) === 2,
        { value: zc.shanduanShaValue, delta: zc.slashLimitDelta })
}

{
    // 善断①：回合外受到伤害后，可选数值中最小的+1
    const s = build(['zhouchu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 821)
    s.turnSerial = 15
    s.activeGeneralIndex = 0
    const zc = s.generals[3]
    zc.shanduanValues = [2, 2, 4, 4]
    zc.hp = zc.maxHp
    dealDamage(s, null, zc, 1)
    check('善断：回合外受伤最小数值+1',
        (zc.shanduanValues ?? []).join(',') === '3,2,4,4', zc.shanduanValues)
}

{
    // 义烈①：出牌阶段两张同色手牌当【杀】使用
    const s = build(['zhouchu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 810)
    s.turnSerial = 2
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.deck = [card('yl-d1', BasicCardName.DODGE, CardSuit.DIAMOND, 5)]
    const zc = s.generals[3]
    zc.hand = [
        card('yl-r1', BasicCardName.ATTACK, CardSuit.HEART, 7),
        card('yl-r2', BasicCardName.DODGE, CardSuit.DIAMOND, 9),
        card('yl-b1', BasicCardName.ATTACK, CardSuit.SPADE, 8),
    ]
    const bad = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'zhouchu_yilie', cardIds: ['yl-r1', 'yl-b1'], targetIndices: [4] } as any)
    check('义烈：不同颜色被拒绝', !!bad && 'error' in bad, bad)
    const use = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'zhouchu_yilie', cardIds: ['yl-r1', 'yl-r2'], targetIndices: [4] } as any)
    check('义烈：两张同色进入牌名选择', !use || !('error' in use), use)
    const pick = findPending(s, 'zhouchu_yilie_pick')
    const pickOptions = pick ? ((pendingCtx(pick).options as { action: string }[]) ?? []) : []
    check('义烈：可选当【杀】使用', pickOptions.some(o => o.action === 'sha'), pickOptions)
    if (pick) handleRespond(s, HUMAN_PLAYER_ID, { action: 'sha' } as any)
    check('义烈：移去两张手牌并记录本轮已用',
        !zc.hand.some(c => c.id === 'yl-r1' || c.id === 'yl-r2')
        && (zc.yilieNames ?? []).includes('sha'),
        { hand: zc.hand.map(c => c.id), names: zc.yilieNames })
    const dodge = s.pendingResponseQueue.find((p: any) =>
        p.type === ResponseType.DODGE && p.targetGeneralIndex === 4)
    check('义烈：当【杀】后目标需出闪', !!dodge, queue(s))
    if (dodge) {
        const hpBefore = s.generals[4].hp
        handleRespond(s, HUMAN_PLAYER_ID, {} as any)
        check('义烈：目标未出闪则受到伤害', s.generals[4].hp === hpBefore - 1,
            `${hpBefore} -> ${s.generals[4].hp}`)
    }
}

{
    // 义烈②：响应时两张同色手牌当【闪】打出
    const s = build(['zhouchu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 820)
    s.turnSerial = 14
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 2
    s.activePlayerFaction = Faction.COOL
    s.generals[2].hand = [card('yr-sl', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    const zc = s.generals[3]
    zc.hand = [
        card('yr-1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('yr-2', BasicCardName.PEACH, CardSuit.DIAMOND, 3),
    ]
    handleUseCard(s, AI_PLAYER_ID, { cardId: 'yr-sl', targetIndices: [3] } as any)
    const dodge = s.pendingResponseQueue.find((p: any) =>
        p.type === ResponseType.DODGE && p.targetGeneralIndex === 3)
    check('义烈：被杀时可用两张同色手牌当闪', !!dodge, queue(s))
    if (dodge) {
        const hpBefore = zc.hp
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'yilie', cardIds: ['yr-1', 'yr-2'] } as any)
        check('义烈：响应后两张牌移出且记录当闪',
            zc.hand.length === 0 && (zc.yilieNames ?? []).includes('dodge') && zc.hp === hpBefore,
            { hand: zc.hand.map(c => c.id), names: zc.yilieNames, hp: zc.hp })
    }
}

console.log('[羊祜：怀远 / 崇信 / 德彰 / 卫戍]')
{
    // 怀远①：失去“绥”后令一名角色手牌上限+1
    const s = build(['yanghu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 811)
    s.turnSerial = 3
    const yh = s.generals[3]
    yh.hand = [card('hy-2', BasicCardName.DODGE, CardSuit.HEART, 2)]
    yh.huaiyuanSui = ['hy-1']
    maybeHuaiyuanLosses(s)
    const targetAsk = findPending(s, 'yanghu_huaiyuan_target')
    check('怀远：失去“绥”后选择角色', !!targetAsk, queue(s))
    if (targetAsk) {
        handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 4 } as any)
        const optionAsk = findPending(s, 'yanghu_huaiyuan_option')
        check('怀远：选择执行项', !!optionAsk, queue(s))
        if (optionAsk) handleRespond(s, HUMAN_PLAYER_ID, { action: 'limit' } as any)
    }
    check('怀远：令目标手牌上限+1', s.generals[4].huaiyuanHandLimit === 1,
        s.generals[4].huaiyuanHandLimit)
    check('怀远：“绥”清空', (yh.huaiyuanSui ?? []).length === 0, yh.huaiyuanSui)
}

{
    // 怀远②：死亡时把加值交给一名其他角色
    const s = build(['yanghu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 823)
    s.turnSerial = 17
    const yh = s.generals[3]
    yh.huaiyuanHandLimit = 1
    yh.huaiyuanRange = 1
    yh.alive = false
    maybeHuaiyuanDeathTransfer(s, yh)
    const dieAsk = findPending(s, 'yanghu_huaiyuan_die')
    check('怀远：死亡时询问转交', !!dieAsk, queue(s))
    if (dieAsk) handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 4 } as any)
    check('怀远：加值转交目标',
        s.generals[4].huaiyuanHandLimit === 1 && s.generals[4].huaiyuanRange === 1
        && (yh.huaiyuanHandLimit ?? 0) === 0,
        { target: s.generals[4].huaiyuanHandLimit, dead: yh.huaiyuanHandLimit })
}

{
    // 德彰：准备阶段没有“绥”觉醒，减体力上限并获得卫戍
    const s = build(['yanghu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 813)
    s.turnSerial = 13
    s.turnPhase = TurnPhase.TURN_START
    s.activeGeneralIndex = 3
    s.deck = Array.from({ length: 6 }, (_, i) =>
        card(`dz-${i}`, BasicCardName.DODGE, CardSuit.HEART, (i % 13) + 1))
    const yh = s.generals[3]
    const maxHpBefore = yh.maxHp
    runTurnStart(s)
    check('德彰：没有“绥”时觉醒',
        yh.awakened && yh.maxHp === maxHpBefore - 1
        && (yh.acquiredSkills ?? []).includes('yanghu_weishu'),
        { awakened: yh.awakened, maxHp: yh.maxHp, acquired: yh.acquiredSkills })
}

{
    // 崇信：出牌阶段限一次，双方各重铸一张牌
    const s = build(['yanghu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 812)
    s.turnSerial = 5
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.deck = Array.from({ length: 4 }, (_, i) =>
        card(`cx-d${i}`, BasicCardName.DODGE, CardSuit.HEART, (i % 13) + 1))
    const yh = s.generals[3]
    const ally = s.generals[4]
    yh.hand = [card('cx-a', BasicCardName.ATTACK, CardSuit.CLUB, 6)]
    ally.hand = [card('cx-b', BasicCardName.DODGE, CardSuit.HEART, 4)]
    const cx = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'yanghu_chongxin', targetIndices: [4], cardIds: ['cx-a'] } as any)
    check('崇信：出牌阶段可发动', !cx || !('error' in cx), cx)
    check('崇信：羊祜重铸后摸一张',
        yh.hand.length === 1 && !yh.hand.some(c => c.id === 'cx-a'), yh.hand.map(c => c.id))
    const recast = findPending(s, 'yanghu_chongxin_recast')
    check('崇信：目标需重铸一张', !!recast && recast.targetGeneralIndex === 4, queue(s))
    if (recast) handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['cx-b'] } as any)
    check('崇信：目标重铸后摸回一张',
        ally.hand.length === 1 && !ally.hand.some(c => c.id === 'cx-b'), ally.hand.map(c => c.id))
    const again = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'yanghu_chongxin', targetIndices: [4], cardIds: [yh.hand[0].id] } as any)
    check('崇信：本阶段不可再次发动', !!again && 'error' in again, again)
}

{
    // 卫戍①：摸牌阶段外摸牌后令一名角色摸一张
    const s = build(['yanghu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 814)
    s.turnSerial = 6
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.deck = Array.from({ length: 4 }, (_, i) =>
        card(`ws-d${i}`, BasicCardName.DODGE, CardSuit.HEART, (i % 13) + 1))
    const yh = s.generals[3]
    yh.acquiredSkills = [...(yh.acquiredSkills ?? []), 'yanghu_weishu']
    const handBefore = s.generals[4].hand.length
    maybeWeishuDraw(s, yh, new Set(['ws-d0']))
    const drawAsk = findPending(s, 'yanghu_weishu_draw')
    check('卫戍：非摸牌阶段摸牌后询问', !!drawAsk, queue(s))
    if (drawAsk) handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 4 } as any)
    check('卫戍：令目标摸一张', s.generals[4].hand.length === handBefore + 1,
        `${handBefore} -> ${s.generals[4].hand.length}`)
}

{
    // 卫戍②：弃牌阶段外弃牌后弃置一名其他角色一张牌
    const s = build(['yanghu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 815)
    s.turnSerial = 7
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    const yh = s.generals[3]
    yh.acquiredSkills = [...(yh.acquiredSkills ?? []), 'yanghu_weishu']
    s.generals[0].hand = [card('ws-victim', BasicCardName.DODGE, CardSuit.HEART, 2)]
    maybeWeishuDiscard(s, yh)
    const discardAsk = findPending(s, 'yanghu_weishu_discard')
    check('卫戍：弃牌后询问弃置目标', !!discardAsk, queue(s))
    if (discardAsk) handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    const pick = s.pendingResponseQueue.find((p: any) =>
        p.type === ResponseType.TRICK_TARGET_CARD_PICK)
    check('卫戍：进入拆牌选择', !!pick, queue(s))
    if (pick) handleRespond(s, HUMAN_PLAYER_ID, {} as any)
    check('卫戍：弃置目标一张牌', !s.generals[0].hand.some(c => c.id === 'ws-victim'),
        s.generals[0].hand.map(c => c.id))
}

console.log('[界曹植：落英 / 酒诗 / 成章]')
{
    // 落英：其他角色的牌置入弃牌堆后可获得
    const s = build(['caozhi_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 826)
    s.turnSerial = 20
    const lyCard = card('ly-card', BasicCardName.ATTACK, CardSuit.SPADE, 8)
    s.discard = [lyCard]
    markCentralCard(s, lyCard)
    askLuoying(s, [lyCard], s.generals[0])
    const lyAsk = findPending(s, 'caozhi_jie_luoying')
    check('落英：其他角色弃牌后询问', !!lyAsk && lyAsk.targetGeneralIndex === 3, queue(s))
    if (lyAsk) handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('落英：获得弃牌堆中的牌',
        s.generals[3].hand.some(c => c.id === 'ly-card') && !s.discard.includes(lyCard),
        s.generals[3].hand.map(c => c.id))
}

{
    // 酒诗②：背面受伤后翻面，成章前翻面时获得随机锦囊
    const s = build(['caozhi_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 824)
    s.turnSerial = 18
    s.activeGeneralIndex = 0
    const cz = s.generals[3]
    cz.flipped = true
    cz.hp = cz.maxHp
    s.deck = [card('js-trick', TrickCardName.DUEL, CardSuit.SPADE, 1,
        CardCategory.TRICK, { trickType: 'instant' })]
    dealDamage(s, s.generals[0], cz, 1)
    const flipAsk = findPending(s, 'caozhi_jie_jiushi_flip')
    check('酒诗：背面朝上受伤后询问翻面', !!flipAsk, queue(s))
    if (flipAsk) handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('酒诗：翻回正面并获得随机锦囊',
        !cz.flipped && cz.hand.some(c => c.id === 'js-trick'),
        { flipped: cz.flipped, hand: cz.hand.map(c => c.id) })
}

{
    // 成章：造成与受到伤害之和≥7 时觉醒并修改酒诗
    const s = build(['caozhi_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 825)
    s.turnSerial = 19
    s.turnPhase = TurnPhase.TURN_START
    s.activeGeneralIndex = 3
    s.deck = Array.from({ length: 6 }, (_, i) =>
        card(`cz-d${i}`, BasicCardName.DODGE, CardSuit.HEART, (i % 13) + 1))
    const cz = s.generals[3]
    cz.damageDealtTotal = 4
    cz.damageTakenTotal = 3
    cz.hp = cz.maxHp - 1
    const hpBefore = cz.hp
    const handBefore = cz.hand.length
    runTurnStart(s)
    check('成章：伤害和达标时觉醒',
        cz.awakened && !!cz.jiushiModified && cz.hp === hpBefore + 1
        && cz.hand.length >= handBefore + 1,
        { awakened: cz.awakened, hp: cz.hp, hand: cz.hand.length })
}

console.log('[势田丰：刚鲠 / 死谏]')
{
    // 刚鲠：交出两张牌，回合结束时目标手牌为全场最多则摸一张
    const s = build(['tianfeng_shi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 816)
    s.turnSerial = 9
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.deck = Array.from({ length: 4 }, (_, i) =>
        card(`gg-d${i}`, BasicCardName.DODGE, CardSuit.HEART, (i % 13) + 1))
    const tf = s.generals[3]
    tf.hand = [
        card('gg-1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('gg-2', BasicCardName.DODGE, CardSuit.HEART, 5),
        card('gg-3', BasicCardName.PEACH, CardSuit.CLUB, 9),
    ]
    const tgt = s.generals[4]
    tgt.hand = [
        card('gg-t1', BasicCardName.DODGE, CardSuit.DIAMOND, 2),
        card('gg-t2', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('gg-t3', BasicCardName.DODGE, CardSuit.CLUB, 4),
    ]
    const gg = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'tianfeng_shi_ganggeng', targetIndices: [4], cardIds: ['gg-1', 'gg-2'] } as any)
    check('刚鲠：交出至少两张手牌',
        (!gg || !('error' in gg)) && tf.hand.length === 1 && tgt.hand.length === 5,
        { self: tf.hand.length, target: tgt.hand.length })
    const selfBefore = tf.hand.length
    finishTurn(s)
    check('刚鲠：目标手牌为全场最多时摸一张',
        tf.hand.length === selfBefore + 1 && tf.ganggengTargetIndex === undefined,
        { hand: tf.hand.length, targetIndex: tf.ganggengTargetIndex })
}

{
    // 刚鲠：目标手牌不为全场最多则弃置其区域里的一张牌
    const s = build(['tianfeng_shi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 817)
    s.turnSerial = 10
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    const tf = s.generals[3]
    tf.hand = [
        card('gg2-1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('gg2-2', BasicCardName.DODGE, CardSuit.HEART, 5),
    ]
    const tgt = s.generals[4]
    tgt.hand = [card('gg2-t1', BasicCardName.DODGE, CardSuit.DIAMOND, 2)]
    s.generals[5].hand = Array.from({ length: 5 }, (_, i) =>
        card(`gg2-x${i}`, BasicCardName.DODGE, CardSuit.CLUB, (i % 13) + 1))
    handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'tianfeng_shi_ganggeng', targetIndices: [4], cardIds: ['gg2-1', 'gg2-2'] } as any)
    finishTurn(s)
    const ggPick = s.pendingResponseQueue.find((p: any) =>
        p.type === ResponseType.TRICK_TARGET_CARD_PICK && pendingCtx(p).label === '刚鲠')
    check('刚鲠：目标手牌不为最多时拆牌', !!ggPick, queue(s))
    if (ggPick) {
        handleRespond(s, HUMAN_PLAYER_ID, {} as any)
        check('刚鲠：弃置目标一张牌', tgt.hand.length === 2, tgt.hand.length)
    }
}

{
    // 死谏：失去最后一张手牌后选项 1 标记目标；背水同时执行并失去体力
    const s = build(['tianfeng_shi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 818)
    s.turnSerial = 8
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.deck = Array.from({ length: 4 }, (_, i) =>
        card(`sj-d${i}`, BasicCardName.DODGE, CardSuit.HEART, (i % 13) + 1))
    const tf = s.generals[3]
    tf.hand = []
    s.generals[0].hand = [card('sj-m', BasicCardName.DODGE, CardSuit.CLUB, 4)]
    maybeTianfengSijian(s, tf)
    const sjAsk = findPending(s, 'tianfeng_shi_sijian')
    const sjOptions = sjAsk ? ((pendingCtx(sjAsk).options as { action: string }[]) ?? []) : []
    check('死谏：失去最后手牌后询问', !!sjAsk, queue(s))
    check('死谏：濒死外可选择背水',
        sjOptions.some(o => o.action === 'beishui') && pendingCtx(sjAsk).tianfeng_shi_sijian_canBeishui === true,
        sjOptions)
    if (sjAsk) handleRespond(s, HUMAN_PLAYER_ID, { action: 'opt1' } as any)
    const sjTarget = findPending(s, 'tianfeng_shi_sijian_target')
    check('死谏：选项1选择标记目标', !!sjTarget, queue(s))
    if (sjTarget) handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    check('死谏：目标被标记', s.generals[0].sijianMarked === true, s.generals[0].sijianMarked)
    const marked = s.generals[0]
    noteExpansionCardUsed(s, marked, marked.hand[0])
    const sjDiscard = findPending(s, 'tianfeng_shi_sijian_discard')
    check('死谏：被标记角色用牌后须弃牌', !!sjDiscard, queue(s))
    if (sjDiscard) handleRespond(s, AI_PLAYER_ID, { cardId: 'sj-m' } as any)
    check('死谏：弃置标记角色一张牌', !marked.hand.some(c => c.id === 'sj-m'),
        marked.hand.map(c => c.id))
    maybeTianfengSijian(s, tf)
    const beishuiAsk = findPending(s, 'tianfeng_shi_sijian')
    check('死谏：每回合第二次可发动', !!beishuiAsk, queue(s))
    if (beishuiAsk) {
        const hpBefore = tf.hp
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'beishui' } as any)
        check('死谏：背水同时执行两项，失去的体力为此前背水次数（首次为 0）',
            tf.hp === hpBefore && (tf.sijianBeishuiCount ?? 0) === 1
            && tf.hand.length === 2 && !!findPending(s, 'tianfeng_shi_sijian_target'),
            { hp: tf.hp, count: tf.sijianBeishuiCount, hand: tf.hand.length })
    }
    maybeTianfengSijian(s, tf)
    check('死谏：每回合限两次', !findPending(s, 'tianfeng_shi_sijian'), queue(s))
}

{
    // 死谏：已有角色处于濒死状态时不提供背水——濒死结算中不是发动技能的时机
    const s = build(['tianfeng_shi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 819)
    s.turnSerial = 9
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    const tf = s.generals[3]
    tf.hand = []
    s.generals[0].hp = 0 // 仍存活、但 hp 已归零：正是「有角色濒死」的窗口
    maybeTianfengSijian(s, tf)
    const bsAsk = findPending(s, 'tianfeng_shi_sijian')
    check('死谏：有角色濒死时不提供背水',
        !!bsAsk && !((pendingCtx(bsAsk!).options ?? []) as { action: string }[])
            .some((o) => o.action === 'beishui'),
        { targetHp: s.generals[0].hp, alive: s.generals[0].alive, queue: queue(s) })
}

console.log('[杜预：三陈 / 昭讨 / 破竹]')
{
    // 三陈：摸三弃三，类别均不同则目标摸一张、本阶段上限+1且禁选该目标
    const s = build(['duyu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 827)
    s.turnSerial = 21
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.deck = Array.from({ length: 6 }, (_, i) =>
        card(`sc-d${i}`, BasicCardName.DODGE, CardSuit.HEART, (i % 13) + 1))
    const dy = s.generals[3]
    const tgt = s.generals[4]
    tgt.hand = [
        card('sc-h1', BasicCardName.ATTACK, CardSuit.SPADE, 5),
        card('sc-h2', TrickCardName.DUEL, CardSuit.CLUB, 9,
            CardCategory.TRICK, { trickType: 'instant' }),
        card('sc-h3', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 2 }),
    ]
    const sc = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'duyu_sanchen', targetIndices: [4] } as any)
    check('三陈：出牌阶段可发动', !sc || !('error' in sc), sc)
    const scPick = findPending(s, 'duyu_sanchen_discard')
    check('三陈：目标摸三张后弃三张',
        !!scPick && tgt.hand.length === 6, { pending: !!scPick, hand: tgt.hand.length })
    if (scPick) {
        handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['sc-h1', 'sc-h2', 'sc-h3'] } as any)
    check('三陈：类别均不同则摸一张并视为未发动',
        tgt.hand.length === 4 && (dy.sanchenUsed ?? 0) === 0
        && (dy.sanchenForbidden ?? []).includes(4),
        { hand: tgt.hand.length, used: dy.sanchenUsed, forbidden: dy.sanchenForbidden })
    }
    const forbidden = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'duyu_sanchen', targetIndices: [4] } as any)
    check('三陈：本阶段不能再选择该目标', !!forbidden && 'error' in forbidden, forbidden)
    const second = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'duyu_sanchen', targetIndices: [5] } as any)
    check('三陈：成功后本阶段可再次发动', !second || !('error' in second), second)
}

{
    // 昭讨：发动过至少3次三陈，准备阶段觉醒并获得破竹
    const s = build(['duyu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 828)
    s.turnSerial = 22
    s.turnPhase = TurnPhase.TURN_START
    s.activeGeneralIndex = 3
    s.deck = Array.from({ length: 6 }, (_, i) =>
        card(`zt-d${i}`, BasicCardName.DODGE, CardSuit.HEART, (i % 13) + 1))
    const dy = s.generals[3]
    dy.sanchenTotal = 3
    const maxHpBefore = dy.maxHp
    runTurnStart(s)
    check('昭讨：三陈达到3次时觉醒',
        dy.awakened && dy.maxHp === maxHpBefore - 1
        && (dy.acquiredSkills ?? []).includes('duyu_pozhou'),
        { awakened: dy.awakened, maxHp: dy.maxHp, acquired: dy.acquiredSkills })
}

{
    // 破竹：花色不同造成伤害；花色相同则本回合失效
    const s = build(['duyu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 829)
    s.turnSerial = 23
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    const dy = s.generals[3]
    dy.acquiredSkills = [...(dy.acquiredSkills ?? []), 'duyu_pozhou']
    dy.hand = [card('pz-own', BasicCardName.ATTACK, CardSuit.SPADE, 9)]
    const tgt = s.generals[2]
    tgt.hand = [card('pz-t1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    const hpBefore = tgt.hp
    handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'duyu_pozhou', targetIndices: [2], cardIds: ['pz-own'] } as any)
    check('破竹：花色不同造成1点伤害',
        tgt.hp === hpBefore - 1 && dy.pozhouDisabledTurn === undefined,
        { hp: tgt.hp, disabled: dy.pozhouDisabledTurn })
}

{
    // 破竹：花色相同未造成伤害，本回合失效
    const s = build(['duyu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 830)
    s.turnSerial = 24
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    const dy = s.generals[3]
    dy.acquiredSkills = [...(dy.acquiredSkills ?? []), 'duyu_pozhou']
    dy.hand = [
        card('pz-same', BasicCardName.ATTACK, CardSuit.HEART, 9),
        card('pz-extra', BasicCardName.DODGE, CardSuit.SPADE, 3),
    ]
    const tgt = s.generals[2]
    tgt.hand = [card('pz-same-t', BasicCardName.DODGE, CardSuit.HEART, 2)]
    const hpBefore = tgt.hp
    handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'duyu_pozhou', targetIndices: [2], cardIds: ['pz-same'] } as any)
    check('破竹：花色相同则本回合失效',
        tgt.hp === hpBefore && dy.pozhouDisabledTurn === 24,
        { hp: tgt.hp, disabled: dy.pozhouDisabledTurn })
    const again = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'duyu_pozhou', targetIndices: [2], cardIds: ['pz-extra'] } as any)
    check('破竹：失效后不可再发动', !!again && 'error' in again, again)
}

console.log('[新增武将：陆凯 / 郤正]')
{
    // 玄注（陆凯）：阳形态视为使用基本牌，非装备牌结算后须弃一张牌，转换技切换为阴
    const s = build(['lukai', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 901)
    s.turnSerial = 40
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    const lk = s.generals[3]
    lk.hp = 2
    lk.hand = [
        card('xz-cost', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('xz-junk', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    s.deck = Array.from({ length: 6 }, (_, i) =>
        card('xz-deck' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    const res = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'lukai_xuanzhu' } as any)
    check('玄注：可以发动', !(res && 'error' in res), res)
    check('玄注：先选置于武将牌上的牌', !!findPending(s, 'lukai_xuanzhu_place'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['xz-cost'] } as any)
    const namePend = findPending(s, 'lukai_xuanzhu_name')
    const yangOpts = ((namePend ? pendingCtx(namePend).options : []) ?? []) as { action: string }[]
    check('玄注（阳）：只给基本牌',
        yangOpts.some(o => o.action === BasicCardName.ATTACK)
        && yangOpts.some(o => o.action === BasicCardName.PEACH)
        && !yangOpts.some(o => o.action === TrickCardName.DUEL),
        yangOpts.map(o => o.action))
    check('玄注：置入的牌离开手牌、进入武将牌上',
        !lk.hand.some(c => c.id === 'xz-cost') && (lk.generalPile?.length ?? 0) === 1,
        { hand: lk.hand.map(c => c.id), pile: lk.generalPile?.length })
    check('玄注：发动后切换为阴形态', lk.xuanzhuYang === false, lk.xuanzhuYang)
    handleRespond(s, HUMAN_PLAYER_ID, { action: BasicCardName.WINE } as any)
    check('玄注：视为使用【酒】', lk.wineDrunk === true, lk.wineDrunk)
    processAutoExecutePending(s)
    check('玄注：非装备牌须弃一张牌', !!findPending(s, 'lukai_xuanzhu_discard'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['xz-junk'] } as any)
    check('玄注：弃置后手牌减少', !lk.hand.some(c => c.id === 'xz-junk'), lk.hand.map(c => c.id))
    const again = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'lukai_xuanzhu' } as any)
    check('玄注：每回合限一次', !!again && 'error' in again, again)
}

{
    // 玄注（陆凯·阴）：置入装备牌后移去所有“玄注”牌并摸等量的牌
    const s = build(['lukai', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 902)
    s.turnSerial = 41
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    const lk = s.generals[3]
    lk.xuanzhuYang = false
    lk.generalPile = [card('xz-old', BasicCardName.DODGE, CardSuit.CLUB, 4)]
    lk.hand = [card('xz-bow', EquipmentCardName.KYLIN_BOW, CardSuit.SPADE, 5,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 5 })]
    s.deck = [
        card('xz-d1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('xz-d2', BasicCardName.DODGE, CardSuit.DIAMOND, 4),
        card('xz-d3', BasicCardName.DODGE, CardSuit.CLUB, 5),
    ]
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'lukai_xuanzhu' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['xz-bow'] } as any)
    const yinPend = findPending(s, 'lukai_xuanzhu_name')
    const yinOpts = ((yinPend ? pendingCtx(yinPend).options : []) ?? []) as { action: string }[]
    check('玄注（阴）：只给单目标普通锦囊',
        yinOpts.some(o => o.action === TrickCardName.DRAW_TWO)
        && !yinOpts.some(o => o.action === TrickCardName.NEGATE)
        && !yinOpts.some(o => o.action === TrickCardName.ARROWS), yinOpts.map(o => o.action))
    handleRespond(s, HUMAN_PLAYER_ID, { action: TrickCardName.DRAW_TWO } as any)
    if (s.negateWindow) negateWindowTimeout(s)
    processAutoExecutePending(s)
    check('玄注：装备牌移去所有“玄注”并摸等量的牌',
        (lk.generalPile?.length ?? 0) === 0 && lk.hand.length === 4,
        { pile: lk.generalPile?.length, hand: lk.hand.length })
}

{
    // 耽意（郤正）：与上一张牌有相同目标时摸相同目标数张牌
    const s = build(['xizheng', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 903)
    s.turnSerial = 42
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    const xz = s.generals[3]
    xz.hand = [
        card('dy-1', TrickCardName.DRAW_TWO, CardSuit.SPADE, 3, CardCategory.TRICK),
        card('dy-2', TrickCardName.DRAW_TWO, CardSuit.CLUB, 8, CardCategory.TRICK),
    ]
    s.generals[3].hand.length = 2
    s.deck = Array.from({ length: 10 }, (_, i) =>
        card('dy-deck' + i, BasicCardName.DODGE, CardSuit.CLUB, (i % 9) + 1))
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'dy-1', targetIndices: [3] } as any)
    if (s.negateWindow) negateWindowTimeout(s)
    processAutoExecutePending(s)
    check('耽意：第一张牌不触发', !findPending(s, 'xizheng_danyi'), queue(s))
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'dy-2', targetIndices: [3] } as any)
    if (s.negateWindow) negateWindowTimeout(s)
    processAutoExecutePending(s)
    const danyi = findPending(s, 'xizheng_danyi')
    check('耽意：与上一张牌有相同目标时可摸牌',
        !!danyi && pendingCtx(danyi).xizheng_danyi_drawCount === 1,
        danyi ? pendingCtx(danyi).xizheng_danyi_drawCount : queue(s))
    const handBefore = xz.hand.length
    const danyiRes = handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('耽意：摸相同目标数的牌', xz.hand.length === handBefore + 1,
        { diff: xz.hand.length - handBefore, res: danyiRes, queue: queue(s) })
}

{
    // 文灿（郤正）：令至多两名体力值不同的其他角色依次选择弃牌或放行
    const s = build(['xizheng', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 904)
    s.turnSerial = 43
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    const xz = s.generals[3]
    s.generals[0].hp = 2
    s.generals[1].hp = 2
    s.generals[2].hp = 3
    s.generals[0].hand = [
        card('wk-a1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('wk-a2', BasicCardName.ATTACK, CardSuit.SPADE, 5),
    ]
    s.generals[2].hand = [card('wk-c1', BasicCardName.DODGE, CardSuit.CLUB, 3)] // 只有一种花色
    const res = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'xizheng_wenkan' } as any)
    check('文灿：可以发动', !(res && 'error' in res), res)
    check('文灿：先选至多两名角色', !!findPending(s, 'xizheng_wenkan_targets'), queue(s))
    const sameHp = handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [0, 1] } as any)
    check('文灿：体力值相同的角色不能同时选', !!sameHp && 'error' in sameHp, sameHp)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [0, 2] } as any)
    const choice0 = findPending(s, 'xizheng_wenkan')
    check('文灿：目标按座次依次选择', !!choice0 && choice0.targetGeneralIndex === 0, queue(s))
    handleRespond(s, AI_PLAYER_ID, { action: 'discard' } as any)
    const pick = findPending(s, 'xizheng_wenkan_discard')
    check('文灿：弃两张花色不同的牌', !!pick, queue(s))
    const badPick = handleRespond(s, AI_PLAYER_ID, { cardIds: ['wk-a1', 'wk-a2'] } as any)
    check('文灿：弃置后失去这两张牌',
        !(badPick && 'error' in badPick)
        && !s.generals[0].hand.some(c => c.id === 'wk-a1' || c.id === 'wk-a2'),
        badPick ?? s.generals[0].hand.map(c => c.id))
    const choice1 = findPending(s, 'xizheng_wenkan')
    check('文灿：第二个目标继续选择', !!choice1 && choice1.targetGeneralIndex === 2, queue(s))
    const wkOpts = ((pendingCtx(choice1 as any).options as any[]) ?? [])
    const wkDiscard = wkOpts.find((o: any) => o.action === 'discard')
    check('文灿：凑不出两张异花色时「弃置」仍列出但置灰',
        !!wkDiscard?.disabled && !!wkDiscard?.disabledReason,
        wkOpts.map((o: any) => `${o.action}${o.disabled ? '(灰)' : ''}`))
    handleRespond(s, AI_PLAYER_ID, { action: 'allow' } as any)
    check('文灿：放行的目标获得无距离与次数限制',
        (xz.wenkanTargets ?? []).includes(2) && xz.wenkanTurn === 43,
        { targets: xz.wenkanTargets, turn: xz.wenkanTurn })
    const again = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'xizheng_wenkan' } as any)
    check('文灿：本阶段限一次', !!again && 'error' in again, again)
}

{
    // 謇谔①（陆凯）：被其牌生效的角色本回合不能再抵消牌，正在结算的这张牌除外
    const s = build(['lukai', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 905)
    s.turnSerial = 44
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.generals[3].hand = [card('je-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    const tgt = s.generals[4]
    tgt.hand = [
        card('je-d1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('je-d2', BasicCardName.DODGE, CardSuit.HEART, 3),
    ]
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'je-slash', targetIndices: [4] } as any)
    check('謇谔①：被其牌指定后标记不能再抵消牌',
        tgt.jianEBlockNegateThisTurn === true, tgt.jianEBlockNegateThisTurn)
    const cur = handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'je-d1' } as any)
    check('謇谔①：正在结算的这张牌仍可抵消', !(cur && 'error' in cur), cur)
    s.pendingResponseQueue.unshift({
        type: ResponseType.DODGE,
        targetGeneralIndex: 4,
        context: {
            attackerGeneralIndex: 1, requiredDodges: 1, dodgesReceived: 0,
            attackCard: card('je-other', BasicCardName.ATTACK, CardSuit.SPADE, 9),
        },
    })
    const later = handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'je-d2' } as any)
    check('謇谔①：之后本回合不能再抵消牌', !!later && 'error' in later, later)
}

{
    // 謇谔②（陆凯）：抵消牌后本回合不能再成为牌的目标
    const s = build(['lukai', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 906)
    s.turnSerial = 45
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 2
    const ai = s.generals[2]
    const lk = s.generals[3]
    lk.hand = [card('je2-dodge', BasicCardName.DODGE, CardSuit.HEART, 2)]
    ai.hand = [card('je2-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    handleUseCard(s, AI_PLAYER_ID, { cardId: 'je2-slash', targetIndices: [3] } as any)
    const dodge = handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'je2-dodge' } as any)
    check('謇谔②：抵消牌后本回合不能再成为牌的目标',
        !(dodge && 'error' in dodge) && lk.jianEImmuneThisTurn === true,
        dodge ?? lk.jianEImmuneThisTurn)
    s.attackUsedThisTurn = 0
    ai.hand = [card('je2-slash2', BasicCardName.ATTACK, CardSuit.SPADE, 8)]
    const again = handleUseCard(s, AI_PLAYER_ID, { cardId: 'je2-slash2', targetIndices: [3] } as any)
    check('謇谔②：之后的【杀】不能再指定陆凯', !!again && 'error' in again, again)
}

{
    // 玄注（陆凯·阳）：他人回合的响应窗口——置一张牌，视为使用【闪】
    const s = build(['sunquan', 'huatuo', 'caocao'], ['lukai', 'zhenji', 'guojia'], 910)
    s.turnSerial = 50
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    const lk = s.generals[0]
    lk.hand = [
        card('xz-r1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('xz-r2', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    const hpBefore = lk.hp
    s.pendingResponseQueue = [{
        type: ResponseType.DODGE,
        targetGeneralIndex: 0,
        context: {
            attackerGeneralIndex: 3, requiredDodges: 1, dodgesReceived: 0,
            attackCard: card('xz-atk', BasicCardName.ATTACK, CardSuit.SPADE, 9),
        },
    }]
    const res = handleRespond(s, AI_PLAYER_ID, { action: 'lukai_xuanzhu', cardId: 'xz-r2' } as any)
    check('玄注响应：他人回合可置牌当【闪】', !(res && 'error' in res), res)
    check('玄注响应：牌进入武将牌上并转为阴形态',
        (lk.generalPile?.length ?? 0) === 1 && lk.xuanzhuYang === false,
        { pile: lk.generalPile?.length, yang: lk.xuanzhuYang })
    check('玄注响应：视为【闪】后未受伤', lk.hp === hpBefore, lk.hp)
    s.pendingResponseQueue.unshift({
        type: ResponseType.DODGE,
        targetGeneralIndex: 0,
        context: {
            attackerGeneralIndex: 3, requiredDodges: 1, dodgesReceived: 0,
            attackCard: card('xz-atk2', BasicCardName.ATTACK, CardSuit.CLUB, 8),
        },
    })
    const again = handleRespond(s, AI_PLAYER_ID, { action: 'lukai_xuanzhu', cardId: 'xz-r1' } as any)
    check('玄注响应：阴形态不能再响应', !!again && 'error' in again, again)
}

{
    // 玄注（陆凯·阳）：濒死求【桃】窗口
    const s = build(['sunquan', 'huatuo', 'caocao'], ['lukai', 'zhenji', 'guojia'], 911)
    s.turnSerial = 51
    s.activeGeneralIndex = 3
    const lk = s.generals[0]
    lk.hand = [card('xz-p1', BasicCardName.ATTACK, CardSuit.CLUB, 4)]
    const dying = s.generals[1]
    dying.hp = 0
    s.pendingResponseQueue = [{
        type: ResponseType.PEACH_SAVE_ASK,
        targetGeneralIndex: 0,
        context: {
            attackerGeneralIndex: 3, dyingGeneralIndex: 1,
            remainingAskers: [0], neededHp: 1,
        },
    }]
    const res = handleRespond(s, AI_PLAYER_ID, { action: 'lukai_xuanzhu', cardId: 'xz-p1' } as any)
    check('玄注响应：他人回合视为【桃】救回濒死角色',
        !(res && 'error' in res) && dying.hp === 1, res ?? dying.hp)
}

{
    // 玄注（陆凯·阳）：只能在“使用”基本牌时发动；决斗要求“打出”【杀】，不能发动
    const s = build(['sunquan', 'huatuo', 'caocao'], ['lukai', 'zhenji', 'guojia'], 912)
    s.turnSerial = 52
    s.activeGeneralIndex = 3
    const lk = s.generals[0]
    lk.hand = [card('xz-d1', BasicCardName.DODGE, CardSuit.DIAMOND, 6)]
    s.pendingResponseQueue = [{
        type: ResponseType.ATTACK_DUEL,
        targetGeneralIndex: 0,
        context: {
            initiatorGeneralIndex: 3, duelTargetIndex: 0,
            requiredAttacks: 1, attacksReceived: 0,
            duelCardId: 'xz-duel',
        },
    }]
    const res: any = handleRespond(s, AI_PLAYER_ID, { action: 'lukai_xuanzhu', cardId: 'xz-d1' } as any)
    check('玄注响应：决斗要求“打出”【杀】时不能发动玄注（只能“使用”基本牌）',
        !!res && 'error' in res
        && lk.hand.some((c: any) => c.id === 'xz-d1') && (lk.generalPile ?? []).length === 0,
        res)
}

{
    // AI 接口：玄注的“选牌 → 选牌名 → 选目标”三段都能自动应答
    const s = build(['sunquan', 'huatuo', 'caocao'], ['lukai', 'xizheng', 'zhenji'], 907)
    s.turnSerial = 46
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    const lk = s.generals[0]
    lk.hp = 2
    lk.hand = [
        card('ai-xz-1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('ai-xz-2', BasicCardName.DODGE, CardSuit.HEART, 3),
    ]
    s.deck = Array.from({ length: 6 }, (_, i) =>
        card('ai-xz-deck' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    handleUseSkill(s, AI_PLAYER_ID, { skillId: 'lukai_xuanzhu' } as any)
    check('AI 玄注：进入选牌询问', !!findPending(s, 'lukai_xuanzhu_place'), queue(s))
    aiRespond(s, AI_PLAYER_ID)
    check('AI 玄注：选牌后进入牌名询问', !!findPending(s, 'lukai_xuanzhu_name'), queue(s))
    aiRespond(s, AI_PLAYER_ID)
    check('AI 玄注：选【杀】后进入选目标询问',
        !!findPending(s, 'lukai_xuanzhu_slash_target'), queue(s))
}

{
    // AI 接口：文灿的选人与两名目标的依次选择都能自动应答
    const s = build(['sunquan', 'huatuo', 'caocao'], ['xizheng', 'zhenji', 'guojia'], 908)
    s.turnSerial = 47
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    const xz = s.generals[0]
    handleUseSkill(s, AI_PLAYER_ID, { skillId: 'xizheng_wenkan' } as any)
    check('AI 文灿：进入选目标询问', !!findPending(s, 'xizheng_wenkan_targets'), queue(s))
    aiRespond(s, AI_PLAYER_ID)
    const aiChoice = findPending(s, 'xizheng_wenkan')
    check('AI 文灿：选两名敌人后进入目标选择',
        !!aiChoice && aiChoice.targetGeneralIndex === 3, queue(s))
    aiRespond(s, HUMAN_PLAYER_ID)
    aiRespond(s, HUMAN_PLAYER_ID)
    check('AI 文灿：两名目标都放行后获得无距离与次数限制',
        (xz.wenkanTargets ?? []).length === 2 && xz.wenkanTurn === 47,
        { targets: xz.wenkanTargets, queue: queue(s) })
}

{
    // AI 接口：耽意自动确认并摸牌
    const s = build(['sunquan', 'huatuo', 'caocao'], ['xizheng', 'zhenji', 'guojia'], 909)
    s.turnSerial = 48
    const xz = s.generals[0]
    s.deck = Array.from({ length: 6 }, (_, i) =>
        card('ai-dy-deck' + i, BasicCardName.DODGE, CardSuit.CLUB, (i % 9) + 1))
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 0,
        context: { skillId: 'xizheng_danyi', skillName: '耽意', xizheng_danyi_drawCount: 2 },
    }]
    const before = xz.hand.length
    aiRespond(s, AI_PLAYER_ID)
    check('AI 耽意：自动确认并摸相应张数', xz.hand.length === before + 2,
        xz.hand.length - before)
}

console.log('[技能实现：连营 / 品第 / 断发 / 移荣 / 审时 / 拒战 / 密诏]')
{
    // 连营（界陆逊）：失去最后的手牌后，令至多 X 名角色各摸一张牌（X 为此次失去的手牌数）
    const s = build(['luxun_jie', 'caocao', 'zhenji'], ['sunquan', 'zhangfei', 'lvbu'], 811)
    const lx = s.generals[3]
    lx.hand = [card('ly1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    lx.handLimitPenalty = 3
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.DISCARD
    s.deck = Array.from({ length: 8 }, (_, i) =>
        card('lyd' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    const lyOther = s.generals[0]
    const lyOtherBefore = lyOther.hand.length
    handleDiscard(s, HUMAN_PLAYER_ID, ['ly1'])
    const lyAsk = findPending(s, 'luxun_jie_lianying')
    check('连营询问至多 X 名角色各摸一张', !!lyAsk && pendingCtx(lyAsk).luxun_jie_lianying_max === 1, queue(s))
    if (lyAsk) {
        s.pendingResponseQueue = [lyAsk]
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', targetIndices: [0] } as any)
        check('连营可指定其他角色摸牌（不再只给自己摸）',
            lyOther.hand.length === lyOtherBefore + 1 && lx.hand.length === 0,
            `other ${lyOtherBefore}->${lyOther.hand.length}, self ${lx.hand.length}`)
    }
}

{
    // 品第（陈群）：弃置玩家指定的牌；由自己横置；摸/弃由玩家选择
    const s = build(['chenqun', 'caocao', 'zhenji'], ['sunquan', 'zhangfei', 'lvbu'], 812)
    const cq = s.generals[3]
    cq.hand = [card('pd1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s.deck = [card('pd-draw', BasicCardName.PEACH, CardSuit.HEART, 3)]
    const pdVictim = s.generals[0]
    pdVictim.hp = pdVictim.maxHp - 1
    const pdRes = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'chenqun_pindi', cardIds: ['pd1'], targetIndices: [0] } as any)
    check('品第弃置玩家指定的牌',
        !(pdRes && 'error' in pdRes) && s.discard.some((c: any) => c.id === 'pd1'), pdRes)
    check('品第由陈群自己横置，而不是横置目标',
        cq.chained === true && !pdVictim.chained, `${cq.chained}/${pdVictim.chained}`)
    const pdAsk = findPending(s, 'chenqun_pindi_effect')
    check('品第询问“摸 X 张或弃 X 张”', !!pdAsk, queue(s))
    if (pdAsk) {
        const before = pdVictim.hand.length
        s.pendingResponseQueue = [pdAsk]
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'draw' } as any)
        check('品第选择摸牌后目标摸 X 张', pdVictim.hand.length === before + 1,
            `${before} -> ${pdVictim.hand.length}`)
    }
}

{
    // 断发（周鲂）：总数上限取体力上限，而非当前体力值
    const s = build(['zhoufang', 'caocao', 'zhenji'], ['sunquan', 'zhangfei', 'lvbu'], 813)
    const zf = s.generals[3]
    zf.hp = 2
    zf.maxHp = 4
    zf.hand = [
        card('df1', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('df2', BasicCardName.ATTACK, CardSuit.CLUB, 4),
        card('df3', BasicCardName.ATTACK, CardSuit.SPADE, 5),
    ]
    s.deck = Array.from({ length: 8 }, (_, i) =>
        card('dfd' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    const dfRes = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'zhoufang_duanfa', cardIds: ['df1', 'df2', 'df3'] } as any)
    check('断发上限取体力上限（2 体力 / 4 上限可弃 3 张）',
        !(dfRes && 'error' in dfRes) && zf.duanfaCount === 3, `${zf.duanfaCount} ${JSON.stringify(dfRes)}`)
}

{
    // 移荣（族吴苋）：出牌阶段限两次的计数随回合重置
    const s = build(['wuxian_zu', 'caocao', 'zhenji'], ['sunquan', 'zhangfei', 'lvbu'], 814)
    const wy = s.generals[3]
    wy.yirongUsesPhase = 2
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    runTurnStart(s)
    check('移荣计数随新回合重置', wy.yirongUsesPhase === 0, wy.yirongUsesPhase)
}

{
    // 审时（蒯良蒯越）：阳面让所选角色摸至 5-X 张；阴面各弃一张后打手牌唯一最多者
    const s = build(['kuailiangkuaiyue', 'caocao', 'zhenji'], ['sunquan', 'zhangfei', 'lvbu'], 815)
    const kl = s.generals[3]
    kl.hand = [
        card('ss1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('ss2', BasicCardName.DODGE, CardSuit.HEART, 3),
    ]
    s.generals[0].hand = [card('ssm1', BasicCardName.ATTACK, CardSuit.SPADE, 2)]
    s.generals[1].hand = [
        card('ssl1', BasicCardName.ATTACK, CardSuit.SPADE, 5),
        card('ssl2', BasicCardName.ATTACK, CardSuit.SPADE, 6),
        card('ssl3', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ]
    s.deck = Array.from({ length: 10 }, (_, i) =>
        card('ssd' + i, BasicCardName.DODGE, CardSuit.DIAMOND, (i % 9) + 1))
    const ssRes = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'kuailiang_shenshi' } as any)
    check('审时发动后进入选目标（阳面）',
        !(ssRes && 'error' in ssRes) && !!findPending(s, 'kuailiang_shenshi_choose'), `${ssRes} ${queue(s)}`)
    // 阳：选自己与一名只有 1 张手牌的对手 → 各摸至 5-2=3 张
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [3, 0] } as any)
    check('审时阳面让所选角色摸至 5-X 张',
        s.generals[0].hand.length === 3 && kl.hand.length === 3,
        `${s.generals[0].hand.length}/${kl.hand.length}`)
    check('审时阳面发动后转为阴', kl.shenshiYin === true, kl.shenshiYin)
    check('审时本阶段只能发动一次',
        !!handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'kuailiang_shenshi' } as any),
        '同阶段重复发动未被拒绝')
    // 阴：换一个阶段再发动，选两名有手牌的敌人 → 各弃一张，手牌唯一最多者受伤
    kl.shenshiPhaseKey = undefined
    s.generals[1].hand.push(card('ssl4', BasicCardName.ATTACK, CardSuit.SPADE, 8))
    const hpBefore = s.generals[1].hp
    const ssRes2 = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'kuailiang_shenshi' } as any)
    check('审时阴面可再次发动', !(ssRes2 && 'error' in ssRes2), ssRes2)
    const oneCount = s.generals[0].hand.length
    const twoCount = s.generals[1].hand.length
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [0, 1] } as any)
    check('审时阴面所选角色各弃置一张牌',
        s.generals[0].hand.length === oneCount - 1 && s.generals[1].hand.length === twoCount - 1,
        `${s.generals[0].hand.length}/${s.generals[1].hand.length}`)
    check('审时阴面对手牌唯一最多者造成1点伤害', s.generals[1].hp === hpBefore - 1,
        `${s.generals[1].hp}/${hpBefore}`)
}

{
    // 拒战（严颜·阳）：“其本回合不能再对你使用牌”记在来源身上
    const s = build(['yanyan', 'caocao', 'zhenji'], ['sunquan', 'huatuo', 'guojia'], 816)
    const yy = s.generals[3]
    yy.hand = []
    s.generals[2].hand = [
        card('jz1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('jz2', BasicCardName.ATTACK, CardSuit.CLUB, 8),
    ]
    s.activeGeneralIndex = 2
    s.activePlayerFaction = Faction.COOL
    handleUseCard(s, AI_PLAYER_ID, { cardId: 'jz1', targetIndices: [3] } as any)
    const jzAsk = findPending(s, 'yanyan_juzhan')
    check('拒战阳面询问', !!jzAsk, queue(s))
    if (jzAsk) {
        s.pendingResponseQueue = [jzAsk]
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        check('拒战阳面把限制记在来源身上',
            s.generals[2].forbiddenTargetIndices?.includes(3) === true && s.generals[2].forbiddenTargetTurn === 2,
            `${s.generals[2].forbiddenTargetIndices}/${s.generals[2].forbiddenTargetTurn}`)
        check('拒战阳面不再把限制记在严颜自己身上',
            yy.forbiddenTargetIndices === undefined && yy.forbiddenTargetTurn === undefined,
            `${yy.forbiddenTargetIndices}/${yy.forbiddenTargetTurn}`)
        const jzBlocked = handleUseCard(s, AI_PLAYER_ID, { cardId: 'jz2', targetIndices: [3] } as any)
        check('拒战阳面后来源不能再对严颜使用牌', !!jzBlocked && 'error' in jzBlocked, jzBlocked)
    }
}

{
    // 密诏（刘协）：拼点没赢时由对手视为对受牌者使用【杀】
    const s = build(['liuxie', 'lvbu', 'sunquan'], ['zhaoyun_jing', 'guojia', 'zhenji'], 817)
    s.generals[3].hand = [card('mz1', BasicCardName.ATTACK, CardSuit.SPADE, 13)]
    s.generals[4].hand = [card('mz2', BasicCardName.ATTACK, CardSuit.HEART, 12)]
    s.generals[0].hand = [card('mz3', BasicCardName.DODGE, CardSuit.DIAMOND, 13)]
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'liuxie_mizhao', targetIndices: [4, 0] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['mz2'] } as any)
    handleRespond(s, AI_PLAYER_ID, { cardIds: ['mz3'] } as any)
    const mzText = s.log.map((l: any) => l.text).join('\n')
    check('密诏拼点没赢时对手视为对受牌者使用【杀】',
        mzText.includes('视为对【吕布】使用一张【杀】')
        && queue(s).some((q: string) => q.startsWith('dodge/')),
        mzText + ' || ' + queue(s))
}

console.log('[技能实现：突袭 / 独锋 / 清忠 / 推锋 / 强识 / 弘援]')
{
    // 突袭（张辽）：可以获取同阵营角色的手牌
    const s = build(['zhangliao', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 820)
    const zl = s.generals[3]
    const zlAlly = s.generals[4]
    s.generals[0].hand = []
    zlAlly.hand = [card('txa1', BasicCardName.PEACH, CardSuit.HEART, 5)]
    const zlBefore = zl.hand.length
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 3,
        context: { skillId: 'zhangliao_tuxi', skillName: '突袭' },
    }]
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', targetIndices: [4] } as any)
    check('突袭可以获取同阵营角色的手牌',
        zl.hand.some((c: any) => c.id === 'txa1'), zl.hand.map((c: any) => c.id))
    check('基础张辽放弃摸牌不再补摸', zl.hand.length === zlBefore + 1, zl.hand.length)
}

{
    // 突袭（界张辽）：少摸任意张牌，按差额补摸
    const s = build(['zhangliao_jie', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 821)
    const zlj = s.generals[3]
    s.generals[0].hand = [card('txj1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s.deck = [card('txjd1', BasicCardName.PEACH, CardSuit.CLUB, 3), card('txjd2', BasicCardName.PEACH, CardSuit.CLUB, 4)]
    const zljBefore = zlj.hand.length
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 3,
        context: { skillId: 'zhangliao_tuxi', skillName: '突袭' },
    }]
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', targetIndices: [0] } as any)
    check('界张辽少摸一张后补摸一张', zlj.hand.length === zljBefore + 2, zlj.hand.length)
    check('界张辽确实拿到对方手牌', zlj.hand.some((c: any) => c.id === 'txj1'), zlj.hand.map((c: any) => c.id))
}

{
    // 独锋（凌操）：两项都执行
    const s = build(['lingcao', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 823)
    const lc = s.generals[3]
    lc.maxHp = 4
    lc.hp = 4
    lc.abolishedSlots = []
    lc.hand = [card('df1', BasicCardName.PEACH, CardSuit.HEART, 2)]
    s.deck = [
        card('dfd1', BasicCardName.PEACH, CardSuit.CLUB, 3),
        card('dfd2', BasicCardName.PEACH, CardSuit.CLUB, 4),
    ]
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_DUFENG_CHOICE,
        targetGeneralIndex: 3,
        context: { candidateSlots: ['weapon', 'armor', 'plus_horse', 'minus_horse'] },
    }]
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'both', slot: 'armor' } as any)
    check('独锋可以两项都执行',
        lc.hp === 3 && (lc.abolishedSlots ?? []).includes(EquipSlot.ARMOR),
        `${lc.hp}/${(lc.abolishedSlots ?? []).join(',')}`)
    check('独锋X按已损失体力与已废除栏数计算', lc.dufengBonus === 1, lc.dufengBonus)
}

{
    // 推锋（李通）：每 1 点伤害询问一次
    const s = build(['litong', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 824)
    const lt = s.generals[3]
    lt.hand = [
        card('tfA', BasicCardName.PEACH, CardSuit.HEART, 2),
        card('tfB', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('tfC', BasicCardName.PEACH, CardSuit.HEART, 4),
    ]
    dealDamage(s, s.generals[0], lt, 2)
    const tfAsks = s.pendingResponseQueue.filter(p => pendingCtx(p).skillId === 'litong_tuifeng')
    check('推锋按每 1 点伤害各询问一次', tfAsks.length === 2, tfAsks.length)
}

{
    // 清忠（鲁芝）：唯一最少者时自动交换
    const s = build(['luzhi', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 825)
    const lz = s.generals[3]
    lz.qingzhongActive = true
    lz.hand = [
        card('qz1', BasicCardName.PEACH, CardSuit.HEART, 2),
        card('qz2', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('qz3', BasicCardName.PEACH, CardSuit.HEART, 4),
    ]
    s.generals[0].hand = [card('qzA', BasicCardName.PEACH, CardSuit.CLUB, 5)]
    s.generals[1].hand = [
        card('qzB1', BasicCardName.PEACH, CardSuit.CLUB, 6),
        card('qzB2', BasicCardName.PEACH, CardSuit.CLUB, 7),
    ]
    s.generals[2].hand = [
        card('qzC1', BasicCardName.PEACH, CardSuit.CLUB, 8),
        card('qzC2', BasicCardName.PEACH, CardSuit.CLUB, 9),
    ]
    s.generals[4].hand = [
        card('qzD1', BasicCardName.PEACH, CardSuit.SPADE, 2),
        card('qzD2', BasicCardName.PEACH, CardSuit.SPADE, 3),
        card('qzD3', BasicCardName.PEACH, CardSuit.SPADE, 4),
    ]
    s.generals[5].hand = [
        card('qzE1', BasicCardName.PEACH, CardSuit.SPADE, 5),
        card('qzE2', BasicCardName.PEACH, CardSuit.SPADE, 6),
        card('qzE3', BasicCardName.PEACH, CardSuit.SPADE, 7),
    ]
    enterDiscardPhaseOrSkip(s, lz)
    check('清忠在唯一最少者时自动交换',
        lz.hand.length === 1 && s.generals[0].hand.length === 3,
        `鲁芝 ${lz.hand.length} / 最少者 ${s.generals[0].hand.length}`)
}

{
    // 清忠（鲁芝）：并列最少时由玩家选择
    const s = build(['luzhi', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 826)
    const lz = s.generals[3]
    lz.qingzhongActive = true
    lz.hand = [
        card('qzt1', BasicCardName.PEACH, CardSuit.HEART, 2),
        card('qzt2', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('qzt3', BasicCardName.PEACH, CardSuit.HEART, 4),
    ]
    s.generals[0].hand = [card('qztA', BasicCardName.PEACH, CardSuit.CLUB, 5)]
    s.generals[1].hand = [card('qztB', BasicCardName.PEACH, CardSuit.CLUB, 6)]
    s.generals[2].hand = [
        card('qztC1', BasicCardName.PEACH, CardSuit.CLUB, 7),
        card('qztC2', BasicCardName.PEACH, CardSuit.CLUB, 8),
    ]
    s.generals[4].hand = [
        card('qztD1', BasicCardName.PEACH, CardSuit.SPADE, 2),
        card('qztD2', BasicCardName.PEACH, CardSuit.SPADE, 3),
        card('qztD3', BasicCardName.PEACH, CardSuit.SPADE, 4),
    ]
    s.generals[5].hand = [
        card('qztE1', BasicCardName.PEACH, CardSuit.SPADE, 5),
        card('qztE2', BasicCardName.PEACH, CardSuit.SPADE, 6),
        card('qztE3', BasicCardName.PEACH, CardSuit.SPADE, 7),
    ]
    enterDiscardPhaseOrSkip(s, lz)
    const qzAsk = s.pendingResponseQueue.find(p => pendingCtx(p).skillId === 'luzhi_qingzhong')
    check('清忠并列最少时询问选择',
        qzAsk?.type === ResponseType.SKILL_CHOOSE_TARGET
        && ((qzAsk.context as any)?.candidateIndices ?? []).length === 2,
        queue(s))
    if (qzAsk) {
        s.pendingResponseQueue = [qzAsk]
        handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 1 } as any)
        check('清忠按选择的角色交换手牌', lz.hand.length === 1, lz.hand.length)
    }
}

{
    // 清忠（鲁芝）：自己就是唯一最少者时无变化
    const s = build(['luzhi', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 827)
    const lz = s.generals[3]
    lz.qingzhongActive = true
    lz.hand = [card('qzs1', BasicCardName.PEACH, CardSuit.HEART, 2)]
    s.generals[0].hand = [
        card('qzsA1', BasicCardName.PEACH, CardSuit.CLUB, 5),
        card('qzsA2', BasicCardName.PEACH, CardSuit.CLUB, 6),
    ]
    s.generals[1].hand = [
        card('qzsB1', BasicCardName.PEACH, CardSuit.CLUB, 7),
        card('qzsB2', BasicCardName.PEACH, CardSuit.CLUB, 8),
    ]
    enterDiscardPhaseOrSkip(s, lz)
    check('清忠自己最少时不做交换',
        lz.hand.length === 1 && lz.hand[0]?.id === 'qzs1' && s.generals[0].hand.length === 2,
        `${lz.hand.length}/${s.generals[0].hand.length}`)
}

{
    // 弘援（诸葛瑾：竞版不触发基础版的“获得至少两张牌后转交”
    const sJing = build(['zhugejin', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 828)
    maybeHongyuan(sJing, sJing.generals[3], 2)
    check('竞版弘援不触发基础版弘援',
        !sJing.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'zhugejin_jie_hongyuan'),
        queue(sJing))
    const sBase = build(['zhugejin_jie', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 829)
    sBase.generals[3].hand = [card('hyb1', BasicCardName.PEACH, CardSuit.HEART, 2)]
    maybeHongyuan(sBase, sBase.generals[3], 2)
    check('基础弘援仍按获得两张牌触发',
        sBase.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'zhugejin_jie_hongyuan'),
        queue(sBase))
}

{
    // 明哲（诸葛瑾）：决斗中打出红色【杀】属于“回合外打出红色牌”，必须询问
    const mkDuel = (seed: number, responseCard: any) => {
        const s = build(['zhugejin', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], seed)
        const gj = s.generals[0]
        const zj = s.generals[3]
        s.activeGeneralIndex = 0
        s.activePlayerFaction = Faction.COOL
        s.turnPhase = TurnPhase.ACTION
        gj.hand = [card('mz-duel' + seed, TrickCardName.DUEL, CardSuit.CLUB, 1,
            CardCategory.TRICK, { trickType: 'instant' })]
        zj.hand = [responseCard]
        s.deck = Array.from({ length: 10 }, (_, i) => card('mzd' + seed + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
        const used = handleUseCard(s, AI_PLAYER_ID, { cardId: 'mz-duel' + seed, targetIndices: [3] } as any)
        negateWindowTimeout(s)
        const resp = handleRespond(s, HUMAN_PLAYER_ID, { cardId: responseCard.id } as any)
        return { s, zj, used, resp }
    }

    const red = mkDuel(833, card('mz-red', BasicCardName.ATTACK, CardSuit.HEART, 7))
    check('明哲：红【杀】在决斗中打出成功',
        !(red.used && 'error' in red.used) && !(red.resp && 'error' in red.resp),
        { used: red.used, resp: red.resp, queue: queue(red.s) })
    const mingzheAsk = red.s.pendingResponseQueue.find((p: any) =>
        pendingCtx(p).skillId === 'zhugejin_mingzhe')
    check('明哲：决斗中打出红【杀】询问是否发动明哲',
        !!mingzheAsk && mingzheAsk.targetGeneralIndex === 3,
        queue(red.s))

    // 对照：同样的决斗流程，换成黑色【杀】不该询问（排除“决斗里出杀一律询问”）
    const black = mkDuel(834, card('mz-black', BasicCardName.ATTACK, CardSuit.SPADE, 8))
    check('明哲：决斗中打出黑【杀】不询问',
        !black.s.pendingResponseQueue.some((p: any) => pendingCtx(p).skillId === 'zhugejin_mingzhe'),
        queue(black.s))

    // 对照：红【杀】打出的牌确实离手（排除牌还在手上、询问只是错挂）
    check('明哲：红【杀】已进入弃牌堆',
        !red.zj.hand.some((c: any) => c.id === 'mz-red')
        && red.s.discard.some((c: any) => c.id === 'mz-red'),
        { hand: red.zj.hand.map((c: any) => c.id), discard: red.s.discard.map((c: any) => c.id) })
}

{
    // 谦逊（界陆逊）：延时锦囊同样触发
    const s = build(['luxun_jie', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 830)
    s.generals[3].hand = [card('qx1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s.generals[0].hand = [card('qxly', TrickCardName.OVERINDULGENCE, CardSuit.HEART, 6,
        CardCategory.TRICK, { trickType: 'delayed' })]
    s.activeGeneralIndex = 0
    s.turnPhase = TurnPhase.ACTION
    const qxUse = handleUseCard(s, AI_PLAYER_ID, { cardId: 'qxly', targetIndices: [3] } as any)
    check('谦逊对延时锦囊也触发',
        s.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'luxun_jie_qianxun'),
        { use: qxUse, queue: queue(s) })
}

{
    // 默识（SP蔡文姬）：延时锦囊不算「普通锦囊」，不能记录成可用牌名
    const s = build(['caiwenji_sp', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 831)
    const cwj = s.generals[3]
    cwj.moshiCards = []
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    noteExpansionCardUsed(s, cwj, card('ms_le', TrickCardName.OVERINDULGENCE, CardSuit.HEART, 6,
        CardCategory.TRICK, { trickType: TrickType.DELAYED }), [0])
    check('默识不记录延时锦囊', (cwj.moshiCards ?? []).length === 0,
        JSON.stringify(cwj.moshiCards))
    noteExpansionCardUsed(s, cwj, card('ms_wz', TrickCardName.DRAW_TWO, CardSuit.HEART, 7,
        CardCategory.TRICK, { trickType: TrickType.INSTANT }), [])
    check('默识仍记录普通锦囊', (cwj.moshiCards ?? []).length === 1,
        JSON.stringify(cwj.moshiCards))
}

{
    // 默识（SP蔡文姬）：弃牌阶段开始询问；可用手牌或装备区牌当本回合用过的第一/第二张牌使用
    const s = build(['caiwenji_sp', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 832)
    const cwj = s.generals[3]
    cwj.hp = 1
    cwj.hand = [card('ms_p1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    cwj.equip[EquipSlot.WEAPON] = card('ms_eq', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6, CardCategory.EQUIPMENT)
    cwj.moshiCards = [
        { name: TrickCardName.DRAW_TWO, category: CardCategory.TRICK },
        { name: BasicCardName.PEACH, category: CardCategory.BASIC },
    ]
    s.deck = [
        card('ms_d1', BasicCardName.DODGE, CardSuit.DIAMOND, 3),
        card('ms_d2', BasicCardName.DODGE, CardSuit.CLUB, 4),
    ]
    enterDiscardPhase(s, cwj)
    check('默识：弃牌阶段开始挂出询问', !!findPending(s, 'caiwenji_sp_moshi'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    const msPick = s.pendingResponseQueue.find(p => p.type === ResponseType.SKILL_PICK_CARD && pendingCtx(p).skillId === 'caiwenji_sp_moshi')
    check('默识：选牌候选包含装备区的牌且允许装备区',
        !!msPick && (pendingCtx(msPick).candidateCardIds ?? []).includes('ms_eq')
        && pendingCtx(msPick).allowEquip === true,
        msPick?.context)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['ms_eq'] } as any)
    if (s.negateWindow) resolveNegateWindow(s)
    check('默识：装备区牌可当第一张普通锦囊使用并正常结算',
        !cwj.equip[EquipSlot.WEAPON] && cwj.hand.length === 3
        && cwj.hand.some(c => c.id === 'ms_p1')
        && cwj.hand.some(c => c.id === 'ms_d1') && cwj.hand.some(c => c.id === 'ms_d2'),
        `hand=${cwj.hand.map(c => c.id).join('|')} equip=${JSON.stringify(cwj.equip)}`)
    const msStage1 = s.pendingResponseQueue.find(p => p.type === ResponseType.SKILL_ACTIVATE_CONFIRM && pendingCtx(p).skillId === 'caiwenji_sp_moshi')
    check('默识：第一张结算后询问第二张', pendingCtx(msStage1).caiwenji_sp_moshi_stage === 1, msStage1?.context)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['ms_p1'] } as any)
    check('默识：第二张可当基本牌使用并回复体力',
        cwj.hp === 2 && !cwj.hand.some(c => c.id === 'ms_p1')
        && s.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'caiwenji_sp_discard_resume'),
        `hp=${cwj.hp} hand=${cwj.hand.map(c => c.id).join('|')} queue=${queue(s)}`)
}

{
    // 玲珑（SP蔡文姬）：交给一名其他角色一张牌，由目标选择令其回复 1 点体力或摸两张牌
    const s = build(['caiwenji_sp', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 833)
    const cwj = s.generals[3]
    const ally = s.generals[4]
    cwj.hp = 2
    cwj.hand = [card('ll_hand', BasicCardName.DODGE, CardSuit.HEART, 2)]
    cwj.equip[EquipSlot.WEAPON] = card('ll_eq', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6, CardCategory.EQUIPMENT)
    const ll1 = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'caiwenji_sp_linglong', targetIndices: [4], cardIds: ['ll_hand'] } as any)
    check('玲珑：主动技可交给其他角色一张手牌', !(ll1 && 'error' in ll1), ll1)
    check('玲珑：目标获得交出的牌并选择回血或摸牌',
        ally.hand.some(c => c.id === 'll_hand')
        && s.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'caiwenji_sp_linglong'
            && pendingCtx(p).options?.some(o => o.action === 'heal')
            && pendingCtx(p).options?.some(o => o.action === 'draw')),
        queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'heal' } as any)
    check('玲珑：目标选择令其回复 1 点体力', cwj.hp === 3, `${cwj.hp}/${cwj.maxHp}`)
    const llAgain = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'caiwenji_sp_linglong', targetIndices: [4], cardIds: ['ll_eq'] } as any)
    check('玲珑：出牌阶段限一次', !!llAgain && 'error' in llAgain, llAgain)

    const s2 = build(['caiwenji_sp', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 834)
    const cwj2 = s2.generals[3]
    const ally2 = s2.generals[4]
    cwj2.hand = []
    cwj2.equip[EquipSlot.WEAPON] = card('ll_eq2', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6, CardCategory.EQUIPMENT)
    s2.deck = [
        card('ll_d1', BasicCardName.DODGE, CardSuit.DIAMOND, 3),
        card('ll_d2', BasicCardName.DODGE, CardSuit.CLUB, 4),
    ]
    const ll2 = handleUseSkill(s2, HUMAN_PLAYER_ID, { skillId: 'caiwenji_sp_linglong' } as any)
    check('玲珑：未预选时先询问目标', !(ll2 && 'error' in ll2)
        && s2.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'caiwenji_sp_linglong_target'), queue(s2))
    handleRespond(s2, HUMAN_PLAYER_ID, { targetIndex: 4 } as any)
    check('玲珑：选定目标后可选择装备区牌',
        s2.pendingResponseQueue.some(p => p.type === ResponseType.SKILL_PICK_CARD
            && pendingCtx(p).skillId === 'caiwenji_sp_linglong_pick'
            && (pendingCtx(p).candidateCardIds ?? []).includes('ll_eq2')), queue(s2))
    const llPick2 = handleRespond(s2, HUMAN_PLAYER_ID, { cardIds: ['ll_eq2'] } as any)
    check('玲珑：装备区牌可交给目标', !cwj2.equip[EquipSlot.WEAPON] && ally2.hand.some(c => c.id === 'll_eq2'),
        `equip=${JSON.stringify(cwj2.equip)} ally=${ally2.hand.map(c => c.id).join('|')} res=${JSON.stringify(llPick2)}`)
    handleRespond(s2, HUMAN_PLAYER_ID, { action: 'draw' } as any)
    check('玲珑：目标选择令其摸两张牌', cwj2.hand.length === 2
        && cwj2.hand.some(c => c.id === 'll_d1') && cwj2.hand.some(c => c.id === 'll_d2'),
        cwj2.hand.map(c => c.id).join('|'))
}

{
    // 立牧（刘焉）用真正的【乐不思蜀】当素材：离开判定区后必须仍是延时锦囊
    const converted = {
        id: 'le_src', suit: CardSuit.SPADE, value: 6, name: TrickCardName.OVERINDULGENCE,
        category: CardCategory.TRICK, trickType: TrickType.DELAYED,
        originalName: TrickCardName.OVERINDULGENCE,
        originalCategory: CardCategory.TRICK,
        originalTrickType: TrickType.DELAYED,
    } as any
    restoreOriginalCard(converted)
    check('转换牌还原后保留原延时锦囊类型',
        converted.name === TrickCardName.OVERINDULGENCE && converted.trickType === TrickType.DELAYED,
        `name=${converted.name} trickType=${converted.trickType}`)
    const ordinary = {
        id: 'dw_src', suit: CardSuit.HEART, value: 7, name: TrickCardName.DRAW_TWO,
        category: CardCategory.TRICK, trickType: TrickType.INSTANT,
        originalName: TrickCardName.DRAW_TWO,
        originalCategory: CardCategory.TRICK,
        originalTrickType: TrickType.INSTANT,
    } as any
    restoreOriginalCard(ordinary)
    check('转换牌还原普通锦囊不残留延时标记', ordinary.trickType === TrickType.INSTANT,
        `trickType=${ordinary.trickType}`)
}

{
    // 结姻（界孙尚香）：只弃一张手牌即可发动（此前被归一成基础版，要求 2 张）
    const s = build(['sunshangxiang_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 832)
    const jy = s.generals[3]
    const jyMale = s.generals[4]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 71
    jy.hp = 3
    jy.hand = [card('jy1', BasicCardName.DODGE, CardSuit.HEART, 4)]
    jyMale.hp = 2
    jyMale.maxHp = 4
    s.deck = Array.from({ length: 8 }, (_, i) => card('jyd' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    const jyRes = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'sunshangxiang_jie_jieyin', targetIndices: [4], cardIds: ['jy1'] } as any)
    check('界孙尚香结姻弃一张牌即可发动',
        !(jyRes && 'error' in jyRes), JSON.stringify(jyRes))
    check('界孙尚香结姻：体力低者回复1点',
        jyMale.hp === 3, `${jyMale.hp}/${jyMale.maxHp}`)
}

{
    // 龙怒（神刘备·阳）：红色手牌均视为火【杀】，【桃】不能按原牌回血，装备也不能按原牌穿戴
    const s = build(['liubei_shen', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 833)
    const lb = s.generals[3]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 72
    s.attackUsedThisTurn = 0
    lb.longnuFirePhase = true
    lb.longnuThunderPhase = false
    lb.hp = 2
    lb.hand = [card('ln_peach', BasicCardName.PEACH, CardSuit.HEART, 3)]
    const lnSelf = handleUseCard(s, HUMAN_PLAYER_ID,
        { cardId: 'ln_peach', targetIndices: [3] } as any)
    check('龙怒阳形态【桃】视为火【杀】，不能对自己使用回血',
        !!lnSelf && lb.hp === 2, `${JSON.stringify(lnSelf)} hp=${lb.hp}`)
    const lnPeachSlash = handleUseCard(s, HUMAN_PLAYER_ID,
        { cardId: 'ln_peach', targetIndices: [0] } as any)
    check('龙怒阳形态红色【桃】可当火【杀】对敌人使用',
        !(lnPeachSlash && 'error' in lnPeachSlash) && lb.hp === 2
        && !lb.hand.some((c: any) => c.id === 'ln_peach')
        && s.pendingResponseQueue.some((p: any) => p.type === ResponseType.DODGE),
        lnPeachSlash ?? `hp=${lb.hp}/${queue(s)}`)
}

{
    // 龙怒（神刘备·阳）：红色装备（诸葛连弩）视为火【杀】，目标查询应给出敌方目标而非直接装备
    const s = build(['liubei_shen', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 835)
    const lb = s.generals[3]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 74
    s.attackUsedThisTurn = 0
    lb.longnuFirePhase = true
    lb.longnuThunderPhase = false
    lb.hand = [card('ln_equip', EquipmentCardName.CROSSBOW as any, CardSuit.DIAMOND, 1,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 1 })]
    const info = cardUseInfo(s, lb.playerId, 'ln_equip')
    check('龙怒阳形态红色装备按火【杀】给出合法目标',
        info.usable && info.targets.length > 0 && info.targets.every(i => i !== 3),
        JSON.stringify(info))
    const lnEquip = handleUseCard(s, HUMAN_PLAYER_ID,
        { cardId: 'ln_equip', targetIndices: [0] } as any)
    check('龙怒阳形态红色装备当火【杀】结算而非穿戴',
        !(lnEquip && 'error' in lnEquip) && !lb.equip.weapon
        && !lb.hand.some((c: any) => c.id === 'ln_equip')
        && s.pendingResponseQueue.some((p: any) => p.type === ResponseType.DODGE),
        lnEquip ?? `weapon=${lb.equip.weapon?.id}/${queue(s)}`)
}

{
    // 青囊（界华佗）：上一回合的治疗名单不该拦住本回合的首次发动
    const s = build(['huatuo_jie', 'sunquan', 'guojia'], ['caocao', 'zhenji', 'machao'], 834)
    const ht = s.generals[3]
    const patient = s.generals[4]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 73
    s.pendingResponseQueue = []
    ht.hand = [card('qn1', BasicCardName.ATTACK, CardSuit.SPADE, 5)]
    patient.hp = 2
    ht.qingnangTurn = 60
    ht.qingnangTargets = [4]
    const qnRes = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'huatuo_qingnang', targetIndices: [4], cardIds: ['qn1'] } as any)
    check('界华佗青囊换回合后不再被旧名单拦截',
        !(qnRes && 'error' in qnRes) && patient.hp === 3, JSON.stringify(qnRes))
}

{
    // 国色（界大乔）：出牌阶段每项限一次——①♦牌当乐不思蜀后摸一张；②弃♦牌拆场上乐后摸一张
    const s = build(['daqiao_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 835)
    const dq = s.generals[3]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 74
    s.pendingResponseQueue = []
    dq.hand = [card('gs_d', BasicCardName.DODGE, CardSuit.DIAMOND, 4)]
    s.deck = Array.from({ length: 8 }, (_, i) => card('gsd' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    const gsRes = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'daqiao_jie_guose', targetIndices: [0], cardIds: ['gs_d'] } as any)
    check('界大乔国色①放置乐不思蜀后摸一张牌',
        !(gsRes && 'error' in gsRes)
        && s.generals[0].judgeZone.some(c => c.name === TrickCardName.OVERINDULGENCE)
        && dq.hand.length === 1,
        `${JSON.stringify(gsRes)} hand=${dq.hand.length}`)
    dq.hand = [card('gs_d2', BasicCardName.DODGE, CardSuit.DIAMOND, 5)]
    const gsAgain = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'daqiao_jie_guose', targetIndices: [1], cardIds: ['gs_d2'] } as any)
    check('界大乔国色①本阶段限一次', !!gsAgain && 'error' in gsAgain, JSON.stringify(gsAgain))
    dq.hand = [card('gs_d3', BasicCardName.DODGE, CardSuit.DIAMOND, 6)]
    const gsDiscard = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'daqiao_jie_guose_discard', targetIndices: [0], cardIds: ['gs_d3'] } as any)
    check('界大乔国色②本阶段独立限一次（①用过后仍可用，拆乐并摸一张）',
        !(gsDiscard && 'error' in gsDiscard)
        && !s.generals[0].judgeZone.some(c => c.name === TrickCardName.OVERINDULGENCE)
        && dq.hand.length === 1,
        `${JSON.stringify(gsDiscard)} hand=${dq.hand.length}`)
    dq.hand = [card('gs_d4', BasicCardName.DODGE, CardSuit.DIAMOND, 7)]
    const gsDiscardAgain = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'daqiao_jie_guose_discard', targetIndices: [0], cardIds: ['gs_d4'] } as any)
    check('界大乔国色②本阶段限一次',
        !!gsDiscardAgain && 'error' in gsDiscardAgain,
        JSON.stringify(gsDiscardAgain))
}

console.log('[诸葛恪：黩武的失效只看本次伤害]')
{
    // 正常伤害把目标打到濒死 → 本阶段黩武失效
    const s = build(['zhugeke', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 836)
    const zg = s.generals[3]
    const target = s.generals[0]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 75
    s.attackUsedThisTurn = 0
    s.pendingResponseQueue = []
    zg.equip.weapon = card('dw-w', EquipmentCardName.KYLIN_BOW, CardSuit.HEART, 5,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 5 })
    zg.hand = [card('dw-a', BasicCardName.PEACH, CardSuit.HEART, 3)]
    target.hp = 1
    const res = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'zhugeke_duwu', cardIds: ['dw-a'], targetIndices: [0] } as any)
    check('黩武：伤害导致濒死时本阶段失效',
        !(res && 'error' in res) && target.hp <= 0 && zg.duwuLockedThisPhase === true,
        { res, hp: target.hp, locked: zg.duwuLockedThisPhase })
}
{
    // 绝情不再把伤害改写为失去体力 → 濒死就是黩武伤害造成的，照常触发本阶段失效
    const s = build(['zhugeke', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 837)
    const zg = s.generals[3]
    const target = s.generals[0]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 76
    s.attackUsedThisTurn = 0
    s.pendingResponseQueue = []
    zg.acquiredSkills = ['zhangchunhua_jueqing']
    zg.equip.weapon = card('dw-w2', EquipmentCardName.KYLIN_BOW, CardSuit.HEART, 5,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 5 })
    zg.hand = [card('dw-b', BasicCardName.PEACH, CardSuit.HEART, 3)]
    target.hp = 1
    const res = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'zhugeke_duwu', cardIds: ['dw-b'], targetIndices: [0] } as any)
    check('黩武：绝情不再改写伤害，伤害导致濒死时本阶段失效',
        !(res && 'error' in res) && target.hp <= 0 && zg.duwuLockedThisPhase === true,
        { res, hp: target.hp, locked: zg.duwuLockedThisPhase })
}
{
    // 界诸葛恪黩武：因本次伤害进入濒死，濒死结算结束后目标存活，才失去1点体力且本回合失效
    const s = build(['zhugeke_jie', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 8361)
    const zg = s.generals[3]
    const target = s.generals[0]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 751
    s.attackUsedThisTurn = 0
    s.pendingResponseQueue = []
    zg.equip.weapon = card('dwj-w', EquipmentCardName.KYLIN_BOW, CardSuit.HEART, 5,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 5 })
    zg.hand = [
        card('dwj-a', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('dwj-b', BasicCardName.DODGE, CardSuit.DIAMOND, 4),
    ]
    target.hp = 1
    s.deck = [card('dwj-d1', BasicCardName.DODGE, CardSuit.CLUB, 2)]
    const res = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'zhugeke_jie_duwu', cardIds: ['dwj-b'], targetIndices: [0] } as any)
    check('界黩武：目标进入濒死时等待求桃，暂未失去体力/失效',
        !(res && 'error' in res) && target.hp === 0 && target.alive
            && zg.duwuLockedThisPhase !== true && zg.hp === zg.maxHp
            && !!s.pendingResponseQueue.some((p) => p.type === ResponseType.PEACH_SAVE_ASK),
        { res, hp: target.hp, alive: target.alive, locked: zg.duwuLockedThisPhase, ownerHp: zg.hp, q: queue(s) })
    const ask = s.pendingResponseQueue.find((p) => p.type === ResponseType.PEACH_SAVE_ASK)!
    const asker = s.generals[ask.targetGeneralIndex]
    handleRespond(s, asker.playerId, { action: 'peach', cardId: 'dwj-a' } as any)
    check('界黩武：濒死结算后目标存活，诸葛恪失去1点体力且本回合失效',
        target.hp === 1 && target.alive && zg.duwuLockedThisPhase === true && zg.hp === zg.maxHp - 1,
        { hp: target.hp, alive: target.alive, locked: zg.duwuLockedThisPhase, ownerHp: zg.hp, q: queue(s) })
}
{
    // 界诸葛恪黩武：目标濒死结算后阵亡，不失去体力、不锁技能；未濒死也不触发
    const s = build(['zhugeke_jie', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 8362)
    const zg = s.generals[3]
    const target = s.generals[0]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 752
    s.attackUsedThisTurn = 0
    s.pendingResponseQueue = []
    zg.equip.weapon = card('dwj2-w', EquipmentCardName.KYLIN_BOW, CardSuit.HEART, 5,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 5 })
    zg.hand = [card('dwj2-a', BasicCardName.DODGE, CardSuit.DIAMOND, 4)]
    target.hp = 1
    const res = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'zhugeke_jie_duwu', cardIds: ['dwj2-a'], targetIndices: [0] } as any)
    let guard = 0
    while (s.pendingResponseQueue.some((p) => p.type === ResponseType.PEACH_SAVE_ASK) && guard++ < 12) {
        const ask = s.pendingResponseQueue.find((p) => p.type === ResponseType.PEACH_SAVE_ASK)!
        const asker = s.generals[ask.targetGeneralIndex]
        handleRespond(s, asker.playerId, { action: 'decline' } as any)
    }
    check('界黩武：目标濒死结算后阵亡，诸葛恪不失去体力且技能不失效',
        !(res && 'error' in res) && !target.alive && zg.duwuLockedThisPhase !== true && zg.hp === zg.maxHp,
        { res, alive: target.alive, locked: zg.duwuLockedThisPhase, ownerHp: zg.hp, q: queue(s) })
}
{
    // 界诸葛恪黩武：目标未进入濒死，不失去体力、不锁技能
    const s = build(['zhugeke_jie', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 8363)
    const zg = s.generals[3]
    const target = s.generals[0]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 753
    s.attackUsedThisTurn = 0
    s.pendingResponseQueue = []
    zg.equip.weapon = card('dwj3-w', EquipmentCardName.KYLIN_BOW, CardSuit.HEART, 5,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 5 })
    zg.hand = [
        card('dwj3-a', BasicCardName.DODGE, CardSuit.DIAMOND, 4),
        card('dwj3-b', BasicCardName.DODGE, CardSuit.CLUB, 5),
    ]
    target.hp = 2
    const res = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'zhugeke_jie_duwu', cardIds: ['dwj3-a', 'dwj3-b'], targetIndices: [0] } as any)
    check('界黩武：目标未濒死时不失去体力且技能不失效',
        !(res && 'error' in res) && target.hp === 1 && target.alive
            && zg.duwuLockedThisPhase !== true && zg.hp === zg.maxHp,
        { res, hp: target.hp, locked: zg.duwuLockedThisPhase, ownerHp: zg.hp })
}

console.log('[曹性：流矢与红颜]')
{
    // 红颜让♠视为♥，流矢的选牌与校验必须吃到这次花色转换
    const s = build(['caoxing', 'xiaoqiao', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 838)
    const cx = s.generals[3]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 77
    s.attackUsedThisTurn = 0
    s.pendingResponseQueue = []
    cx.acquiredSkills = ['xiaoqiao_hongyan']
    cx.hand = [card('ls-spade', BasicCardName.PEACH, CardSuit.SPADE, 9)]
    const res = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'caoxing_liushi', cardIds: ['ls-spade'], targetIndices: [0] } as any)
    check('流矢：红颜让♠牌也能当♥发动',
        !(res && 'error' in res) && s.deck[0]?.id === 'ls-spade',
        { res, deckTop: s.deck[0]?.id })
}

console.log('[曹性：流矢②受伤后令当前回合角色手牌上限-1]')
{
    const s = build(['caocao', 'huatuo', 'sunquan'], ['caoxing', 'zhenji', 'xiahoudun'], 840)
    s.turnSerial = 79
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    const cur = s.generals[3]
    const cx = s.generals[0]
    const before = getHandLimit(cur)
    dealDamage(s, cur, cx, 1)
    const pr = findPending(s, 'caoxing_liushi_penalty')
    check('流矢②：曹性受伤后询问是否令当前回合角色手牌上限-1', !!pr, queue(s))
    if (pr) {
        handleRespond(s, AI_PLAYER_ID, { action: 'confirm' } as any)
        check('流矢②：确认后当前回合角色本回合手牌上限-1',
            (cur.liushiTurnPenalty ?? 0) === 1 && getHandLimit(cur) === before - 1,
            `${cur.liushiTurnPenalty} / ${before} -> ${getHandLimit(cur)}`)
        s.turnPhase = TurnPhase.DISCARD
        finishTurn(s)
        check('流矢②：本回合结束后手牌上限恢复',
            cur.liushiTurnPenalty === undefined && getHandLimit(cur) === before,
            `${cur.liushiTurnPenalty} / ${getHandLimit(cur)}`)
    }
}

console.log('[孙权：制衡弃杀触发屯田]')
{
    const s = build(['sunquan', 'xiaoqiao', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 839)
    const sq = s.generals[3]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 78
    s.pendingResponseQueue = []
    sq.acquiredSkills = ['dengai_tuntian']
    sq.hand = [card('zh-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.deck = [
        card('zh-d1', BasicCardName.PEACH, CardSuit.CLUB, 3),
        card('zh-d2', BasicCardName.PEACH, CardSuit.CLUB, 4),
    ]
    const res = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'sunquan_zhiheng', cardIds: ['zh-slash'] } as any)
    check('制衡弃置【杀】可触发屯田',
        !(res && 'error' in res)
        && s.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'dengai_tuntian'),
        { res, queue: queue(s) })
}

console.log('[谋淳于琼 / 界荀攸奇策]')
{
    // 领戍①：非基本手牌当【杀】使用；②首次伤害后获得本回合弃牌堆的牌
    const s = build(['chunyuqiong_mou', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 982)
    const cyq = s.generals[3]
    const foe = s.generals[0]
    s.turnSerial = 8
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.deck = Array.from({ length: 10 }, (_, i) => card('cyd' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    cyq.hand = [card('ls1', TrickCardName.DISMANTLE, CardSuit.SPADE, 4, CardCategory.TRICK)]
    handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'chunyuqiong_mou_lingshu', cardIds: ['ls1'], targetIndices: [4] } as any)
    const lsAsk = findPending(s, 'chunyuqiong_mou_lingshu_pick')
    check('领戍：可选择当作的基本牌',
        !!lsAsk && (pendingCtx(lsAsk).options as any[]).some((o) => o.action === 'sha'), queue(s))
    const lsRes = handleRespond(s, HUMAN_PLAYER_ID, { action: 'sha' } as any)
    check('领戍：非基本牌当【杀】进入响应',
        !(lsRes && 'error' in lsRes)
        && s.pendingResponseQueue.some((p) => p.type === ResponseType.DODGE), { res: lsRes, queue: queue(s) })
    check('领戍：当作【杀】的牌离开手牌', !cyq.hand.some((c) => c.id === 'ls1'), cyq.hand.map((c) => c.id))
    s.pendingResponseQueue = []
    s.discard.push({ ...card('ls2', TrickCardName.STEAL, CardSuit.CLUB, 6, CardCategory.TRICK), discardTurn: 8 } as any)
    const lsBefore = cyq.hand.length
    dealDamage(s, cyq, foe, 1)
    check('领戍：首次伤害后先询问是否发动', !!findPending(s, 'chunyuqiong_mou_lingshu'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('领戍：确认后获得本回合弃牌堆的牌', cyq.hand.length === lsBefore + 1,
        `${lsBefore} -> ${cyq.hand.length}`)
}
{
    // 顽抗：进入濒死时回复 1 点体力、获得“抗”并摸两张牌
    const s = build(['chunyuqiong_mou', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 983)
    const cyq = s.generals[3]
    s.turnSerial = 9
    s.deck = Array.from({ length: 10 }, (_, i) => card('wkd' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    cyq.hp = 1
    cyq.hand = []
    dealDamage(s, s.generals[0], cyq, 1)
    check('顽抗：进入濒死时询问', !!findPending(s, 'chunyuqiong_mou_wankang'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('顽抗：回复 1 点体力并获得一个“抗”', cyq.hp === 1 && cyq.wankangMarks === 1,
        `${cyq.hp}/${cyq.wankangMarks}`)
    check('顽抗：摸两张牌', cyq.hand.length === 2, cyq.hand.length)
}
{
    // 奇策（界荀攸）：所有手牌当任意一张普通锦囊使用
    const s = build(['xunyou_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 984)
    const xy = s.generals[3]
    s.turnSerial = 10
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.deck = Array.from({ length: 10 }, (_, i) => card('qcd' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    xy.hand = [
        card('qc1', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK),
        card('qc2', BasicCardName.ATTACK, CardSuit.CLUB, 7),
    ]
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'xunyou_qice' } as any)
    const qcPick = s.pendingResponseQueue.find((p) => p.type === ResponseType.SKILL_QICE_PICK)
    check('奇策：询问当作哪张普通锦囊', !!qcPick, queue(s))
    if (qcPick) {
        handleRespond(s, HUMAN_PLAYER_ID, { action: TrickCardName.DRAW_TWO } as any)
        negateWindowTimeout(s)
        check('奇策：所有手牌当【无中生有】使用', xy.hand.length === 2, xy.hand.map((c) => c.id))
        check('奇策：原手牌离开手牌', !xy.hand.some((c) => c.id === 'qc1' || c.id === 'qc2'),
            xy.hand.map((c) => c.id))
    }
}
{
    // 智愚（荀攸）：手牌颜色不同时只摸牌，不让伤害来源弃牌
    const s = build(['xunyou', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 990)
    const xy = s.generals[3]
    const src = s.generals[0]
    src.hand = [card('zy-a', BasicCardName.DODGE, CardSuit.CLUB, 2)]
    xy.hand = [card('zy-b', BasicCardName.PEACH, CardSuit.HEART, 3)]
    s.deck = [card('zy-d', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    dealDamage(s, src, xy, 1)
    const zyAsk = findPending(s, 'xunyou_zhiyu')
    check('荀攸：受伤后询问智愚', !!zyAsk, queue(s))
    if (zyAsk) handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('荀攸：颜色不同时不让伤害来源弃牌',
        !s.pendingResponseQueue.some(p => p.type === ResponseType.SKILL_PICK_CARD), queue(s))
}
{
    // 智愚（界荀攸）：无论颜色都令伤害来源弃一张手牌
    const s = build(['xunyou_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 991)
    const xy = s.generals[3]
    const src = s.generals[0]
    src.hand = [card('zy2-a', BasicCardName.DODGE, CardSuit.CLUB, 4)]
    xy.hand = [card('zy2-b', BasicCardName.PEACH, CardSuit.HEART, 5)]
    s.deck = [card('zy2-d', BasicCardName.ATTACK, CardSuit.SPADE, 8)]
    dealDamage(s, src, xy, 1)
    const zyAsk = findPending(s, 'xunyou_jie_zhiyu')
    check('界荀攸：受伤后按界智愚询问', !!zyAsk, queue(s))
    if (zyAsk) handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    const zyPick = s.pendingResponseQueue.find(p => p.type === ResponseType.SKILL_PICK_CARD)
    check('界荀攸：颜色不同也令伤害来源弃牌',
        !!zyPick && pendingCtx(zyPick).skillId === 'xunyou_jie_zhiyu'
        && pendingCtx(zyPick).xunyou_jie_zhiyu_allSame === false,
        zyPick ? {
            skillId: pendingCtx(zyPick).skillId,
            allSame: pendingCtx(zyPick).xunyou_jie_zhiyu_allSame,
            queue: queue(s),
        } : queue(s))
    if (zyPick) {
        const handAfterDraw = xy.hand.length
        handleRespond(s, AI_PLAYER_ID, { cardId: 'zy2-a' } as any)
        check('界荀攸：颜色不同时荀攸不获得弃置的牌',
            src.hand.length === 0 && xy.hand.length === handAfterDraw,
            `src=${src.hand.length} xy=${xy.hand.length}`)
    }
}

console.log('[界吴国太 / 谋朱然 / 界郭图逢纪]')
{
    // 甘露：两名角色交换装备区；差值大于已损体力时弃两张手牌
    const s = build(['wuguotai_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 985)
    const wgt = s.generals[3]
    const foe = s.generals[0]
    const ally = s.generals[4]
    s.turnSerial = 11
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    wgt.hp = 2
    wgt.hand = [
        card('gl1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('gl2', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('gl3', BasicCardName.PEACH, CardSuit.HEART, 4),
    ]
    foe.equip = {
        weapon: card('glw', EquipmentCardName.CROSSBOW, CardSuit.CLUB, 5, CardCategory.EQUIPMENT),
        armor: card('gla', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 6, CardCategory.EQUIPMENT),
        plus_horse: undefined, minus_horse: undefined,
    } as any
    ally.equip = { weapon: undefined, armor: undefined, plus_horse: undefined, minus_horse: undefined } as any
    const glRes = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'wuguotai_jie_ganlu', targetIndices: [0, 4] } as any)
    check('甘露：交换两名角色的装备区',
        !(glRes && 'error' in glRes)
        && ally.equip.weapon?.id === 'glw' && ally.equip.armor?.id === 'gla'
        && !foe.equip.weapon && !foe.equip.armor, { res: glRes, a: ally.equip, f: foe.equip })
    check('甘露：装备差大于已损失体力时弃两张手牌', wgt.hand.length === 1, wgt.hand.map((c) => c.id))
}
{
    // 补益：濒死时展示一张非基本牌，弃置后回复1点，弃到最后一张再摸一张
    const s = build(['wuguotai_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 986)
    const wgt = s.generals[3]
    const ally = s.generals[4]
    s.deck = Array.from({ length: 5 }, (_, i) => card('byd' + i, BasicCardName.ATTACK, CardSuit.SPADE, 3))
    ally.hp = 1
    ally.hand = [card('by1', TrickCardName.DISMANTLE, CardSuit.CLUB, 4, CardCategory.TRICK)]
    dealDamage(s, s.generals[0], ally, 1)
    const byAsk = findPending(s, 'wuguotai_jie_buyi')
    check('补益：角色进入濒死时询问持有者', !!byAsk && byAsk.targetGeneralIndex === 3, queue(s))
    if (byAsk) {
        s.pendingResponseQueue = [byAsk]
        const byRes = handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        check('补益：弃置非基本牌并回复1点体力',
            !(byRes && 'error' in byRes) && ally.hp === 1, { res: byRes, hp: ally.hp })
        check('补益：弃置最后一张手牌后摸一张', ally.hand.length === 1 && !ally.hand.some((c) => c.id === 'by1'),
            ally.hand.map((c) => c.id))
    }
    check('补益：发动后作废本次濒死求桃', !findPending(s, 'wuguotai_jie_buyi'), queue(s))
}
{
    // 截路：重置并弃牌，本回合下一张进弃牌堆的牌点数更大则造成1点伤害
    const s = build(['zhuran_mou', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 987)
    const zr = s.generals[3]
    const foe = s.generals[0]
    s.turnSerial = 12
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    foe.chained = true
    foe.hand = [card('jl1', BasicCardName.ATTACK, CardSuit.SPADE, 5)]
    foe.equip = { weapon: undefined, armor: undefined, plus_horse: undefined, minus_horse: undefined } as any
    const foeHpBefore = foe.hp
    const jlRes = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhuran_mou_jielu', targetIndices: [0] } as any)
    check('截路：重置已横置角色并弃置其一张牌',
        !(jlRes && 'error' in jlRes) && !foe.chained && foe.hand.length === 0,
        { res: jlRes, chained: foe.chained, hand: foe.hand.length })
    check('截路：记录待观察的弃牌点数', zr.jieluTurn === 12 && zr.jieluValue === 5,
        `${zr.jieluTurn}/${zr.jieluValue}`)
    s.discard.push(card('jl2', BasicCardName.ATTACK, CardSuit.HEART, 9))
    syncCardState(s)
    check('截路：下一张弃牌点数更大时造成1点伤害', foe.hp === foeHpBefore - 1,
        `${foeHpBefore}→${foe.hp}`)
}
{
    // 急攻：摸至多三张；阶段结束时伤害值不小于摸牌数则回复1点体力
    const s = build(['guotu_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 988)
    const gt = s.generals[3]
    s.turnSerial = 13
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.deck = Array.from({ length: 10 }, (_, i) => card('jgd' + i, BasicCardName.ATTACK, CardSuit.SPADE, 3))
    gt.hand = []
    gt.hp = 2
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 3,
        context: {
            skillId: 'guotu_jie_jigong', skillName: '急攻',
            options: [
                { action: 'draw1', label: '摸1张牌' },
                { action: 'draw2', label: '摸2张牌' },
                { action: 'draw3', label: '摸3张牌' },
                { action: 'decline', label: '不发动' },
            ],
        },
    }]
    const jgRes = handleRespond(s, HUMAN_PLAYER_ID, { action: 'draw3' } as any)
    check('急攻：摸三张并记录摸牌数',
        !(jgRes && 'error' in jgRes) && gt.hand.length === 3 && gt.jigongDrawn === 3 && gt.jigongActive === true,
        { res: jgRes, hand: gt.hand.length, drawn: gt.jigongDrawn })
    gt.damageDealtThisTurn = 3
    check('急攻：手牌上限等于本阶段造成的伤害', getHandLimit(gt) === 3, getHandLimit(gt))
    handleEndTurn(s, HUMAN_PLAYER_ID)
    check('急攻：阶段结束时伤害值不小于摸牌数，回复1点体力',
        gt.hp === 3 && gt.jigongDrawn === undefined,
        `${gt.hp}/${gt.jigongDrawn}`)
}
{
    // 镇御：横置未横置角色视为使用【闪】；本轮失效，使用同名牌后恢复
    const s = build(['zhuran_mou', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 989)
    const zr = s.generals[3]
    s.turnSerial = 14
    s.roundState = { roundNumber: 2 } as any
    s.activeGeneralIndex = 0
    const attackCard = card('zyatk', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    s.pendingResponseQueue = [{
        type: ResponseType.DODGE, targetGeneralIndex: 3,
        context: { attackerGeneralIndex: 0, requiredDodges: 1, dodgesReceived: 0, attackCard },
    }]
    const zyRes = handleRespond(s, HUMAN_PLAYER_ID, { action: 'zhenyu_dodge' } as any)
    check('镇御：横置未横置角色视为使用【闪】',
        !(zyRes && 'error' in zyRes) && zr.zhenyuUsedName === BasicCardName.DODGE
        && s.generals.filter((g) => g.chained).length === 1,
        { res: zyRes, used: zr.zhenyuUsedName, chained: s.generals.map((g) => g.chained) })
    const chainTarget = s.generals.find((g) => g.chained)
    if (chainTarget) chainTarget.chained = false
    s.pendingResponseQueue = [{
        type: ResponseType.DODGE, targetGeneralIndex: 3,
        context: { attackerGeneralIndex: 0, requiredDodges: 1, dodgesReceived: 0, attackCard },
    }]
    const zyAgain = handleRespond(s, HUMAN_PLAYER_ID, { action: 'zhenyu_dodge' } as any)
    check('镇御：本轮失效后不能再次发动', !!zyAgain && 'error' in zyAgain, zyAgain)
    zr.hand = [card('zys', BasicCardName.DODGE, CardSuit.HEART, 2)]
    handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'zys' } as any)
    check('镇御：使用手牌中的同名牌后恢复', zr.zhenyuUsedName === undefined, zr.zhenyuUsedName)
    const zyDying = s.generals[4]
    zyDying.hp = 0
    s.pendingResponseQueue = [{
        type: ResponseType.PEACH_SAVE_ASK, targetGeneralIndex: 3,
        context: {
            dyingGeneralIndex: 4, attackerGeneralIndex: 0, remainingAskers: [],
            neededHp: 1, dyingFromDamage: false,
        },
    }]
    const zyPeach = handleRespond(s, HUMAN_PLAYER_ID, { action: 'zhenyu_peach' } as any)
    check('镇御：求桃窗口横置角色视为使用【桃】',
        !(zyPeach && 'error' in zyPeach) && zyDying.hp === 1 && zr.zhenyuUsedName === BasicCardName.PEACH,
        { res: zyPeach, hp: zyDying.hp, used: zr.zhenyuUsedName })
}

{
    // 结姻（授予）：博览 / 评荐把界结姻授予非孙尚香角色后，仍应按界版（弃 1 张）结算。
    // 版本原先按 generalId 判断，这类角色会误走基础版要求弃 2 张（seed 20261298 的拒绝）。
    const s = build(['wujing', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 8321)
    const wj = s.generals[3]
    const wjMale = s.generals[4]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 72
    wj.hp = 2
    wj.hand = [
        card('jy-acq1', BasicCardName.DODGE, CardSuit.HEART, 4),
        card('jy-acq2', BasicCardName.DODGE, CardSuit.CLUB, 5),
    ]
    wj.acquiredSkills = ['sunshangxiang_jie_jieyin']
    wjMale.hp = 2
    s.deck = Array.from({ length: 8 }, (_, i) => card(`jyacq${i}`, BasicCardName.PEACH, CardSuit.CLUB, 3))
    const acqRes = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'sunshangxiang_jie_jieyin', targetIndices: [4], cardIds: ['jy-acq1'] } as any)
    check('授予的界结姻按界版结算：弃一张牌即可发动',
        !(acqRes && 'error' in acqRes) && !wj.hand.some(c => c.id === 'jy-acq1'),
        `${JSON.stringify(acqRes)} hand=${wj.hand.map(c => c.id)}`)
}

{
    // 对照：基础孙尚香仍走基础版（弃 2 张），不能被「有界结姻」的分派条件误判
    const s = build(['sunshangxiang', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 8322)
    const ss = s.generals[3]
    const ssMale = s.generals[4]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 73
    ss.hp = 2
    ss.hand = [
        card('jy-b1', BasicCardName.DODGE, CardSuit.HEART, 4),
        card('jy-b2', BasicCardName.DODGE, CardSuit.CLUB, 5),
    ]
    ssMale.hp = 2
    const one = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'sunshangxiang_jieyin', targetIndices: [4], cardIds: ['jy-b1'] } as any)
    check('基础结姻仍需弃2张手牌', !!one && 'error' in one, one)
    const two = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'sunshangxiang_jieyin', targetIndices: [4], cardIds: ['jy-b1', 'jy-b2'] } as any)
    check('基础结姻弃2张后正常结算',
        !(two && 'error' in two) && !ss.hand.some(c => c.id === 'jy-b1'),
        `${JSON.stringify(two)} hand=${ss.hand.map(c => c.id)}`)
}

console.log('[蹋顿：乱战]')
{
    // 造成/受到伤害后各获得 1 个“乱战”标记
    const s = build(['tadun', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 9101)
    const td = s.generals[3]
    const foe = s.generals[0]
    check('乱战：初始没有标记',
        (td.luanzhanMarks ?? 0) === 0
        && !!getGeneralById('tadun')?.skills.some(s => s.id === 'tadun_luanzhan'), td.luanzhanMarks)
    dealDamage(s, td, foe, 1)
    check('乱战：造成伤害后获得1个标记', td.luanzhanMarks === 1, td.luanzhanMarks)
    dealDamage(s, foe, td, 1)
    check('乱战：受到伤害后获得1个标记', td.luanzhanMarks === 2, td.luanzhanMarks)
}
{
    // 【杀】可额外选择 X 名角色为目标；目标数不小于 X 时不移去标记
    const s = build(['tadun', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 9102)
    const td = s.generals[3]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 1
    td.luanzhanMarks = 2
    td.infiniteRangePhase = true
    td.hand = [card('td-sl1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    const res = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'td-sl1', targetIndices: [0, 1, 4] } as any)
    check('乱战：X为标记数时【杀】可额外选择目标',
        !(res && 'error' in res) && !td.hand.some(c => c.id === 'td-sl1') && td.luanzhanMarks === 2,
        { res, hand: td.hand.map(c => c.id), marks: td.luanzhanMarks })
}
{
    // 【杀】超出标记数允许的额外目标上限时拒绝
    const s = build(['tadun', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 9103)
    const td = s.generals[3]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 1
    td.luanzhanMarks = 2
    td.infiniteRangePhase = true
    td.hand = [card('td-sl2', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    const res = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'td-sl2', targetIndices: [0, 1, 2, 4] } as any)
    check('乱战：【杀】不能超过标记数允许的额外目标',
        !!res && 'error' in res && td.hand.some(c => c.id === 'td-sl2') && td.luanzhanMarks === 2,
        { res, hand: td.hand.map(c => c.id), marks: td.luanzhanMarks })
}
{
    // 黑色普通锦囊可额外选择目标；红色普通锦囊仍为单目标
    const s = build(['tadun', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 9104)
    const td = s.generals[3]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 1
    td.luanzhanMarks = 2
    for (const g of s.generals) { if (g !== td) g.hand = [card(`td-h-${s.generals.indexOf(g)}`, BasicCardName.DODGE, CardSuit.HEART, 2)] }
    td.hand = [card('td-dm-b', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: TrickType.INSTANT })]
    const res = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'td-dm-b', targetIndices: [0, 1] } as any)
    const extra = findPending(s, 'extra_target_use')
    check('乱战：黑色普通锦囊可额外选择目标',
        !(res && 'error' in res) && !!extra && pendingCtx(extra).extraTargetIndex === 1,
        { res, extra: extra ? pendingCtx(extra) : null, queue: queue(s) })
}
{
    const s = build(['tadun', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 9105)
    const td = s.generals[3]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 1
    td.luanzhanMarks = 2
    td.hand = [card('td-dm-r', TrickCardName.DISMANTLE, CardSuit.HEART, 3, CardCategory.TRICK, { trickType: TrickType.INSTANT })]
    const res = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'td-dm-r', targetIndices: [0, 1] } as any)
    check('乱战：红色普通锦囊不能额外选择目标',
        !!res && 'error' in res && td.hand.some(c => c.id === 'td-dm-r'),
        { res, hand: td.hand.map(c => c.id) })
}
{
    // 使用【杀】指定目标后，目标角色数小于 X 时移去一半（向下取整）标记
    const s = build(['tadun', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 9106)
    const td = s.generals[3]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 1
    td.luanzhanMarks = 4
    td.hand = [card('td-sl3', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    const res = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'td-sl3', targetIndices: [2] } as any)
    check('乱战：目标数小于标记数时移去一半标记',
        !(res && 'error' in res) && td.luanzhanMarks === 2,
        { res, marks: td.luanzhanMarks })
}

{
    // 黑色群体普通锦囊同样在指定目标后检查目标数
    const s = build(['tadun', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 9107)
    const td = s.generals[3]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 1
    td.luanzhanMarks = 6
    td.hand = [card('td-nm', TrickCardName.BARBARIANS, CardSuit.SPADE, 7, CardCategory.TRICK, { trickType: TrickType.INSTANT })]
    const res = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'td-nm' } as any)
    check('乱战：黑色群体锦囊目标数小于标记数也移去一半标记',
        !(res && 'error' in res) && td.luanzhanMarks === 3,
        { res, marks: td.luanzhanMarks, queue: queue(s) })
}

console.log('[杨修：啖酪 / 鸡肋]')
{
    // 啖酪：多目标【杀】成为目标后摸一张并令此【杀】对其无效
    const s = build(['yangxiu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 9201)
    const yx = s.generals[3]
    const zj = s.generals[2]
    s.activeGeneralIndex = 2
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 31
    s.deck = Array.from({ length: 6 }, (_, i) => card(`dl-d${i}`, BasicCardName.DODGE, CardSuit.HEART, 3))
    yx.hand = []
    const sl = card('dl-sl', BasicCardName.ATTACK, CardSuit.HEART, 7)
    sl.slashMaxTargetsOverride = 2
    zj.hand = [sl]
    zj.infiniteRangePhase = true
    const dlUse = handleUseCard(s, AI_PLAYER_ID, { cardId: 'dl-sl', targetIndices: [3, 4] } as any)
    const dlAsk = findPending(s, 'yangxiu_danlao')
    check('啖酪：成为多目标【杀】的目标后询问是否发动', !(dlUse && 'error' in dlUse) && !!dlAsk && dlAsk.targetGeneralIndex === 3,
        { use: dlUse, queue: queue(s) })
    const dlRes = handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('啖酪：发动后摸一张且此【杀】对杨修无效',
        !(dlRes && 'error' in dlRes) && yx.hand.length === 1
        && !s.pendingResponseQueue.some(p => p.type === ResponseType.DODGE && p.targetGeneralIndex === 3)
        && s.pendingResponseQueue.some(p => p.type === ResponseType.DODGE && p.targetGeneralIndex === 4),
        { res: dlRes, hand: yx.hand.length, queue: queue(s) })
}
{
    // 啖酪：唯一目标时不能发动
    const s = build(['yangxiu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 9202)
    const yx = s.generals[3]
    const zj = s.generals[2]
    s.activeGeneralIndex = 2
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 32
    s.deck = Array.from({ length: 4 }, (_, i) => card(`dl2-d${i}`, BasicCardName.DODGE, CardSuit.HEART, 3))
    yx.hand = []
    zj.hand = [card('dl-single', BasicCardName.ATTACK, CardSuit.HEART, 8)]
    handleUseCard(s, AI_PLAYER_ID, { cardId: 'dl-single', targetIndices: [3] } as any)
    check('啖酪：【杀】只有杨修一个目标时不询问',
        !findPending(s, 'yangxiu_danlao')
        && s.pendingResponseQueue.some(p => p.type === ResponseType.DODGE && p.targetGeneralIndex === 3),
        queue(s))
}
{
    // 啖酪：群体锦囊【桃园结义】中令此牌对杨修无效（不回复），其余目标正常回复
    const s = build(['yangxiu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 9203)
    const yx = s.generals[3]
    const healer = s.generals[0]
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 33
    s.deck = Array.from({ length: 5 }, (_, i) => card(`dl3-d${i}`, BasicCardName.DODGE, CardSuit.HEART, 3))
    yx.hp = 2
    s.generals[1].hp = 2
    healer.hand = [card('dl-peachg', TrickCardName.PEACH_GARDEN, CardSuit.HEART, 1, CardCategory.TRICK, { trickType: TrickType.INSTANT })]
    handleUseCard(s, AI_PLAYER_ID, { cardId: 'dl-peachg' } as any)
    const ask = findPending(s, 'yangxiu_danlao')
    check('啖酪：【桃园结义】多目标时杨修可发动', !!ask && ask.targetGeneralIndex === 3, queue(s))
    if (ask) {
        s.pendingResponseQueue = [ask]
        const res = handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        check('啖酪：【桃园结义】对杨修无效，杨修摸一张且不回复体力',
            !(res && 'error' in res) && yx.hand.length === 1 && yx.hp === 2,
            { res, hand: yx.hand.length, hp: yx.hp })
    }
}
{
    // 鸡肋：受伤后声明基本牌，伤害来源不能使用该类手牌；其他类别仍可用
    const s = build(['yangxiu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 9211)
    const yx = s.generals[3]
    const src = s.generals[0]
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 34
    src.infiniteRangePhase = true
    src.hand = [
        card('jl-basic', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('jl-trick', TrickCardName.DISMANTLE, CardSuit.HEART, 4, CardCategory.TRICK, { trickType: TrickType.INSTANT }),
    ]
    yx.hand = [card('jl-yx', BasicCardName.DODGE, CardSuit.HEART, 2)]
    dealDamage(s, src, yx, 1)
    const ask = findPending(s, 'yangxiu_jilei')
    check('鸡肋：受到伤害后可声明牌的类别', !!ask && ask.targetGeneralIndex === 3, queue(s))
    if (ask) {
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'basic' } as any)
        check('鸡肋：伤害来源记录被声明的类别', src.jileiCategory === CardCategory.BASIC, src.jileiCategory)
        const blocked = handleUseCard(s, AI_PLAYER_ID, { cardId: 'jl-basic', targetIndices: [3] } as any)
        check('鸡肋：伤害来源不能使用被声明类别的手牌', !!blocked && 'error' in blocked && src.hand.some(c => c.id === 'jl-basic'), blocked)
        const allowed = handleUseCard(s, AI_PLAYER_ID, { cardId: 'jl-trick', targetIndices: [3] } as any)
        check('鸡肋：其他类别手牌仍可正常使用', !(allowed && 'error' in allowed), allowed)
    }
}
{
    // 鸡肋：来源自己的下个回合开始清空封锁
    const s = build(['yangxiu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 9212)
    const src = s.generals[0]
    src.jileiCategory = CardCategory.BASIC
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.TURN_START
    runTurnStart(s)
    check('鸡肋：来源自己的回合开始后解除封锁', src.jileiCategory === undefined, src.jileiCategory)
}

console.log('[严白虎：雉盗 / 寄篱]')
{
    // 雉盗：出牌阶段第一次造成伤害后，获得目标手牌/装备/判定区各一张；同一阶段再造成伤害不重复发动
    const s = build(['yanbaihu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 9301)
    const yb = s.generals[3]
    const foe = s.generals[0]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 35
    yb.hand = []
    foe.hand = [card('zd-hand', BasicCardName.ATTACK, CardSuit.SPADE, 9)]
    foe.equip.weapon = card('zd-eq', EquipmentCardName.CROSSBOW, CardSuit.CLUB, 1, CardCategory.EQUIPMENT)
    foe.judgeZone = [card('zd-judge', TrickCardName.OVERINDULGENCE, CardSuit.HEART, 6, CardCategory.TRICK, { trickType: TrickType.DELAYED })]
    dealDamage(s, yb, foe, 1)
    check('雉盗：首次造成伤害后获得目标每个区域各一张牌',
        yb.hand.length === 3 && foe.hand.length === 0 && !foe.equip.weapon && foe.judgeZone.length === 0
        && ['zd-hand', 'zd-eq', 'zd-judge'].every(id => yb.hand.some(c => c.id === id)),
        { yb: yb.hand.map(c => c.id), hand: foe.hand.length, eq: !!foe.equip.weapon, judge: foe.judgeZone.length })
    foe.hand = [card('zd-hand2', BasicCardName.ATTACK, CardSuit.CLUB, 5)]
    dealDamage(s, yb, foe, 1)
    check('雉盗：同一出牌阶段再次造成伤害不重复获得', yb.hand.length === 3 && foe.hand.length === 1,
        { yb: yb.hand.length, foe: foe.hand.length })
}
{
    // 雉盗：装备区多张牌时由严白虎选择其中一张
    const s = build(['yanbaihu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 9302)
    const yb = s.generals[3]
    const foe = s.generals[0]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 36
    yb.hand = []
    foe.hand = []
    foe.judgeZone = []
    foe.equip.weapon = card('zd-w1', EquipmentCardName.CROSSBOW, CardSuit.CLUB, 1, CardCategory.EQUIPMENT)
    foe.equip.armor = card('zd-a1', EquipmentCardName.VINE, CardSuit.HEART, 2, CardCategory.EQUIPMENT)
    dealDamage(s, yb, foe, 1)
    const ask = findPending(s, 'yanbaihu_zhidao')
    check('雉盗：多个装备时询问选择一张', !!ask, queue(s))
    if (ask) {
        handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'zd-w1' } as any)
        check('雉盗：获得所选装备牌', yb.hand.some(c => c.id === 'zd-w1') && !yb.hand.some(c => c.id === 'zd-a1')
            && !!foe.equip.armor && !foe.equip.weapon,
            { yb: yb.hand.map(c => c.id), w: !!foe.equip.weapon, a: !!foe.equip.armor })
    }
}
{
    // 雉盗：不是严白虎自己的出牌阶段不触发
    const s = build(['yanbaihu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 9303)
    const yb = s.generals[3]
    const foe = s.generals[0]
    s.activeGeneralIndex = 1
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 37
    yb.hand = []
    foe.hand = [card('zd-other-turn', BasicCardName.DODGE, CardSuit.HEART, 2)]
    foe.judgeZone = []
    dealDamage(s, yb, foe, 1)
    check('雉盗：不是自己的出牌阶段不触发',
        !findPending(s, 'yanbaihu_zhidao') && foe.hand.length === 1 && yb.hand.length === 0,
        { queue: queue(s), foe: foe.hand.length, yb: yb.hand.length })
}
{
    // 寄篱：红色【杀】指定与严白虎距离1的角色为目标时，严白虎也成为目标；黑色【杀】不触发
    const s = build(['yanbaihu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 9311)
    const yb = s.generals[3]
    const user = s.generals[1]
    s.activeGeneralIndex = 1
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 37
    s.deck = Array.from({ length: 6 }, (_, i) => card(`jl-d${i}`, BasicCardName.DODGE, CardSuit.HEART, 3))
    for (const g of s.generals) g.hand = []
    user.hand = [card('jl-red-slash', BasicCardName.ATTACK, CardSuit.HEART, 7)]
    const redUse = handleUseCard(s, AI_PLAYER_ID, { cardId: 'jl-red-slash', targetIndices: [2] } as any)
    check('寄篱：红色【杀】指定邻近角色时严白虎成为目标',
        !(redUse && 'error' in redUse)
        && !!getGeneralById('yanbaihu')?.skills.some(s => s.id === 'yanbaihu_jili')
        && s.pendingResponseQueue.some(p => p.type === ResponseType.DODGE && p.targetGeneralIndex === 3),
        { use: redUse, queue: queue(s) })
}
{
    // 寄篱：黑色【杀】不触发
    const s = build(['yanbaihu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 9311)
    const user = s.generals[1]
    s.activeGeneralIndex = 1
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 38
    for (const g of s.generals) g.hand = []
    user.hand = [card('jl-black-slash', BasicCardName.ATTACK, CardSuit.SPADE, 8)]
    const blackUse = handleUseCard(s, AI_PLAYER_ID, { cardId: 'jl-black-slash', targetIndices: [2] } as any)
    check('寄篱：黑色【杀】不触发',
        !(blackUse && 'error' in blackUse)
        && !s.pendingResponseQueue.some(p => p.type === ResponseType.DODGE && p.targetGeneralIndex === 3),
        { use: blackUse, queue: queue(s) })
}
{
    // 寄篱：红色普通锦囊指定与严白虎距离1的角色为目标时，严白虎作为额外目标结算
    const s = build(['yanbaihu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 9312)
    const yb = s.generals[3]
    const user = s.generals[1]
    const first = s.generals[2]
    s.activeGeneralIndex = 1
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 38
    s.deck = Array.from({ length: 4 }, (_, i) => card(`jl2-d${i}`, BasicCardName.DODGE, CardSuit.HEART, 3))
    user.hand = [card('jl-red-dm', TrickCardName.DISMANTLE, CardSuit.HEART, 3, CardCategory.TRICK, { trickType: TrickType.INSTANT })]
    first.hand = [card('jl-first-card', BasicCardName.DODGE, CardSuit.HEART, 2)]
    yb.hand = [card('jl-yb-card', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    const res = handleUseCard(s, AI_PLAYER_ID, { cardId: 'jl-red-dm', targetIndices: [2] } as any)
    const extra = findPending(s, 'extra_target_use')
    check('寄篱：红色普通锦囊使严白虎成为额外目标',
        !(res && 'error' in res) && !!extra && pendingCtx(extra).extraTargetIndex === 3,
        { res, extra: extra ? pendingCtx(extra) : null, queue: queue(s) })
}

finishChecks('检查')
