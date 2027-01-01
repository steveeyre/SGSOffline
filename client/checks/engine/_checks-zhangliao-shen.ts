/**
 * 神张辽【夺锐】【猝袭】与「跳过摸牌阶段」归因（种子 4171930799）。
 *
 * 修复前：
 * 1) 夺锐由引擎按 weapon→armor→+马→-马 的顺序自动废除，神张辽本人没有选栏的机会；
 * 2) 猝袭把被猝袭者的二选一简化成「一定跳过摸牌阶段」，从未问过对方；
 * 3) 摸牌阶段把 skipDrawNextTurn 一律写成「因【宽释】跳过摸牌阶段」，猝袭造成的跳过被误记到宽释。
 */
import { BasicCardName, CardCategory, CardSuit, EquipmentCardName, TrickCardName, TurnPhase } from 'sgsoffline-shared'
import { buildMatch as build, card, check, finishChecks } from '../harness'
import { dealDamage, handleRespond, handleUseCard } from '../../src/engine/game-actions'
import { triggerZhangliaoShenCuxi, maybeZhangliaoShenDuorui, zhangliaoShenZhitiDrawBonus } from '../../src/engine/game-actions/huanjie-skills'
import { runDrawPhase } from '../../src/engine/turn-phase-flow'
import { finishDiscardPhaseTail } from '../../src/engine/turn-discard-phase'
import { beginActionPhase } from '../../src/engine/turn-action-phase'
import { pendingCtx } from '../../src/engine/pending-context'
import { cardUseInfo } from '../../src/engine/legal-actions'
import { handleDeath } from '../../src/engine/game-actions/damage'
import { toClientView } from '../../src/engine/game-state'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'

const logText = (s: any) => s.log.map((l: any) => l.text ?? '').join('\n')

{
    // ── 夺锐：由神张辽自己选装备栏 ──
    const s = build(['zhangliao_shen', 'sunquan', 'zhenji'], ['zhoufei_jie', 'caocao', 'guojia'], 4171)
    const owner = s.generals[3]
    const victim = s.generals[0]
    s.activeGeneralIndex = 3
    victim.abolishedSlots = []
    dealDamage(s, owner, victim, 1)
    const ctx = pendingCtx(s.pendingResponseQueue[0])
    check('夺锐：造成伤害后先问神张辽废除哪个栏',
        s.pendingResponseQueue[0]?.targetGeneralIndex === 3
        && ctx?.skillId === 'zhangliao_shen_duorui'
        && ((ctx?.options as unknown[]) ?? []).length === 4, ctx)
    check('夺锐：选栏之前不自动废除', ((victim.abolishedSlots ?? []) as string[]).length === 0, victim.abolishedSlots)
    handleRespond(s, owner.playerId, { action: 'duorui:armor' } as any)
    check('夺锐：神张辽选防具栏后只废除防具栏',
        ((victim.abolishedSlots ?? []) as string[]).join(',') === 'armor', victim.abolishedSlots)
    check('夺锐：日志写清废除的是防具栏', logText(s).includes('废除【界周妃】的防具栏'), logText(s))
}

{
    // ── 夺锐：锁定技强制窗，收到放弃必须被引擎拒绝且询问保留 ──
    const s = build(['zhangliao_shen', 'sunquan', 'zhenji'], ['zhoufei_jie', 'caocao', 'guojia'], 4174)
    const owner = s.generals[3]
    const victim = s.generals[0]
    victim.abolishedSlots = []
    dealDamage(s, owner, victim, 1)
    const pending = s.pendingResponseQueue[0]
    const before = s.pendingResponseQueue.length
    check('夺锐：锁定技强制窗（不可放弃）', pendingCtx(pending).mandatory === true)
    const refused = handleRespond(s, owner.playerId, { action: 'decline' } as any) as any
    check('夺锐：放弃发动被引擎拒绝、询问保留',
        !!refused?.error && String(refused.error).includes('必须作出选择')
        && s.pendingResponseQueue.length === before && s.pendingResponseQueue[0] === pending,
        `${JSON.stringify(refused)} | ${before}→${s.pendingResponseQueue.length}`)
    check('夺锐：放弃后不废除任何装备栏', ((victim.abolishedSlots ?? []) as string[]).length === 0,
        victim.abolishedSlots)
    handleRespond(s, owner.playerId, { action: 'duorui:armor' } as any)
    check('夺锐：改选防具栏可正常废除', ((victim.abolishedSlots ?? []) as string[]).join(',') === 'armor',
        victim.abolishedSlots)
}

{
    // ── 夺锐：可选项只剩未废除的栏 ──
    const s = build(['zhangliao_shen', 'sunquan', 'zhenji'], ['zhoufei_jie', 'caocao', 'guojia'], 4172)
    const owner = s.generals[3]
    const victim = s.generals[0]
    victim.abolishedSlots = ['weapon', 'armor'] as any
    maybeZhangliaoShenDuorui(s, owner, victim)
    const ctx = pendingCtx(s.pendingResponseQueue[0])
    const acts = ((ctx?.options as { action: string }[]) ?? []).map(o => o.action)
    check('夺锐：已废除的栏不再作为选项',
        acts.join(',') === 'duorui:plus_horse,duorui:minus_horse', acts.join(','))
}

{
    // ── 猝袭：被猝袭者自己二选一，且选前不结算 ──
    const s = build(['zhangliao_shen', 'sunquan', 'zhenji'], ['zhoufei_jie', 'caocao', 'guojia'], 4173)
    const owner = s.generals[3]
    const victim = s.generals[0]
    s.activeGeneralIndex = 0
    s.turnSerial = 2
    owner.hand = [card('zl-1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.deck = [
        card('dk-1', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('dk-2', BasicCardName.PEACH, CardSuit.DIAMOND, 4),
        card('dk-3', BasicCardName.DODGE, CardSuit.CLUB, 5),
    ]
    victim.hand = []
    victim.skipDrawNextTurn = false
    const ownerHandBefore = owner.hand.length
    triggerZhangliaoShenCuxi(s, victim)
    const askCtx = pendingCtx(s.pendingResponseQueue[0])
    check('猝袭：回合开始先问是否发动', askCtx?.skillId === 'zhangliao_shen_cuxi', askCtx)
    handleRespond(s, owner.playerId, { action: 'confirm' } as any)
    const payCtx = pendingCtx(s.pendingResponseQueue[0])
    check('猝袭：弃哪张牌由神张辽自己选（先推自己的选牌询问）',
        payCtx?.skillId === 'zhangliao_shen_cuxi_pay'
        && s.pendingResponseQueue[0]?.targetGeneralIndex === 3
        && (((payCtx?.candidateCardIds as string[]) ?? []).length) === 1
        && (((payCtx?.candidateCardIds as string[]) ?? [])[0] === 'zl-1'), payCtx)
    check('猝袭：代价还没付之前不跳过、不摸牌',
        victim.skipDrawNextTurn === false && owner.hand.length === ownerHandBefore,
        `skip=${victim.skipDrawNextTurn} hand=${owner.hand.length}`)
    handleRespond(s, owner.playerId, { cardIds: ['zl-1'] } as any)
    const pickCtx = pendingCtx(s.pendingResponseQueue[0])
    check('猝袭：付完代价后把①②交给被猝袭的人自己选',
        pickCtx?.skillId === 'zhangliao_shen_cuxi_choice'
        && s.pendingResponseQueue[0]?.targetGeneralIndex === 0
        && ((pickCtx?.options as unknown[]) ?? []).length === 2, pickCtx)
    check('猝袭：对方还没选之前不跳过、不摸牌',
        victim.skipDrawNextTurn === false && owner.hand.length === ownerHandBefore - 1,
        `skip=${victim.skipDrawNextTurn} hand=${owner.hand.length}`)

    // ① 跳过摸牌：被猝袭者跳过，神张辽不再额外摸牌
    handleRespond(s, victim.playerId, { action: 'cuxi_skip' } as any)
    check('猝袭①：由被猝袭者选择后跳过其摸牌阶段并记下来源',
        Boolean(victim.skipDrawNextTurn) && victim.skipDrawReason === '猝袭', victim.skipDrawReason)
    check('猝袭①：神张辽不再因跳过摸牌额外摸两张牌', owner.hand.length === ownerHandBefore - 1,
        `${owner.hand.length} / ${owner.hand.map((c: any) => c.id)} q=${s.pendingResponseQueue.map((q: any) => q.type + ':' + (q.context?.skillId ?? ''))}`)
}

{
    // ── 猝袭：选②受伤 ──
    const s = build(['zhangliao_shen', 'sunquan', 'zhenji'], ['zhoufei_jie', 'caocao', 'guojia'], 4174)
    const owner = s.generals[3]
    const victim = s.generals[0]
    s.activeGeneralIndex = 0
    s.turnSerial = 2
    owner.hand = [card('zl-2', BasicCardName.ATTACK, CardSuit.SPADE, 8)]
    s.deck = [card('dk-4', BasicCardName.DODGE, CardSuit.HEART, 6)]
    victim.skipDrawNextTurn = false
    const hpBefore = victim.hp
    triggerZhangliaoShenCuxi(s, victim)
    handleRespond(s, owner.playerId, { action: 'confirm' } as any)
    handleRespond(s, owner.playerId, { cardIds: ['zl-2'] } as any)
    handleRespond(s, victim.playerId, { action: 'cuxi_damage' } as any)
    check('猝袭②：选受伤后掉1点体力且不跳过摸牌',
        victim.hp === hpBefore - 1 && victim.skipDrawNextTurn === false, `${victim.hp}/${victim.skipDrawNextTurn}`)
}

{
    // ── 日志归因：猝袭跳过不被写成宽释 ──
    const s = build(['zhangliao_shen', 'sunquan', 'zhenji'], ['zhoufei_jie', 'caocao', 'guojia'], 4175)
    const victim = s.generals[0]
    s.activeGeneralIndex = 0
    s.turnPhase = TurnPhase.DRAW
    victim.skipDrawNextTurn = true
    victim.skipDrawReason = '猝袭'
    runDrawPhase(s, victim, false, false)
    check('日志：因【猝袭】跳过摸牌阶段',
        logText(s).includes('【界周妃】因【猝袭】跳过摸牌阶段'), logText(s))

    const s2 = build(['kanze', 'sunquan', 'zhenji'], ['zhoufei_jie', 'caocao', 'guojia'], 4176)
    const v2 = s2.generals[0]
    s2.activeGeneralIndex = 0
    s2.turnPhase = TurnPhase.DRAW
    v2.skipDrawNextTurn = true
    v2.skipDrawReason = '宽释'
    runDrawPhase(s2, v2, false, false)
    check('日志：因【宽释】跳过摸牌阶段仍归因正确',
        logText(s2).includes('【界周妃】因【宽释】跳过摸牌阶段'), logText(s2))
}

{
    // ── 废除的装备栏不能上装备；栏里原有的装备进弃牌堆 ──
    const s = build(['zhangliao_shen', 'sunquan', 'zhenji'], ['zhoufei_jie', 'caocao', 'guojia'], 4177)
    const owner = s.generals[3]
    const victim = s.generals[0]
    const blade = card('eq-1', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6)
    victim.equip.weapon = blade
    victim.hand = []
    victim.abolishedSlots = []
    dealDamage(s, owner, victim, 1)
    handleRespond(s, owner.playerId, { action: 'duorui:weapon' } as any)
    check('夺锐：废除有装备的栏时装备进弃牌堆',
        !victim.equip.weapon && s.discard.some((c: any) => c.id === 'eq-1'), s.discard.map((c: any) => c.id))
    check('夺锐：装备栏确实被废除', ((victim.abolishedSlots ?? []) as string[]).includes('weapon'), victim.abolishedSlots)

    const s2 = build(['zhangliao_shen', 'sunquan', 'zhenji'], ['zhoufei_jie', 'caocao', 'guojia'], 4178)
    const v2 = s2.generals[0]
    v2.abolishedSlots = ['weapon'] as any
    v2.hand = [card('eq-2', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 9)]
    const info = cardUseInfo(s2, v2.playerId, 'eq-2')
    check('夺锐：废除的武器栏在候选层就不可用', info.usable === false, info)
    const refused = handleUseCard(s2, v2.playerId, { cardId: 'eq-2' } as any)
    check('夺锐：强行装备被引擎拒绝', !!refused && 'error' in refused, refused)
}

{
    // ── 致死伤害不再问夺锐；阵亡后废除栏消失、止啼不再计数 ──
    const s = build(['zhangliao_shen', 'sunquan', 'zhenji'], ['zhoufei_jie', 'caocao', 'guojia'], 4179)
    const owner = s.generals[3]
    const victim = s.generals[0]
    victim.hp = 1
    dealDamage(s, owner, victim, 1)
    const askLeft = s.pendingResponseQueue.some((p: any) => (p.context?.skillId ?? '') === 'zhangliao_shen_duorui')
    check('致死伤害：不再询问夺锐废除哪个栏', !askLeft,
        s.pendingResponseQueue.map((p: any) => p.context?.skillId))

    const s2 = build(['zhangliao_shen', 'sunquan', 'zhenji'], ['zhoufei_jie', 'caocao', 'guojia'], 4180)
    const o2 = s2.generals[3]
    const v2 = s2.generals[0]
    v2.alive = false
    v2.abolishedSlots = ['weapon', 'armor'] as any
    check('止啼：阵亡角色的废除栏不再提供摸牌加成', zhangliaoShenZhitiDrawBonus(s2) === 0,
        zhangliaoShenZhitiDrawBonus(s2))
    // 止啼①不再有“至多5”的上限：场上8个废除装备栏则8个全部计数
    const sCap = build(['zhangliao_shen', 'sunquan', 'zhenji'], ['zhoufei_jie', 'caocao', 'guojia'], 4184)
    sCap.generals[0].abolishedSlots = ['weapon', 'armor', 'plus_horse', 'minus_horse'] as any
    sCap.generals[1].abolishedSlots = ['weapon', 'armor', 'plus_horse', 'minus_horse'] as any
    check('止啼：废除装备栏超过5个时仍按实际数量加摸牌', zhangliaoShenZhitiDrawBonus(sCap) === 8,
        zhangliaoShenZhitiDrawBonus(sCap))
    v2.abolishedSlots = []
    const view = toClientView(s2, HUMAN_PLAYER_ID).generals[0] as any
    check('界面：废除栏通过客户端视图下发（座位卡据此画废除格）', Array.isArray(view.abolishedSlots), view.abolishedSlots)

    // 止啼②：目标区域只剩判定区牌时也能弃置（“区域内”含判定区）
    const sz = build(['zhangliao_shen', 'sunquan', 'zhenji'], ['zhoufei_jie', 'caocao', 'guojia'], 4183)
    const oz = sz.generals[3]
    const vz = sz.generals[0]
    sz.activeGeneralIndex = 0
    sz.turnSerial = 7
    sz.turnPhase = TurnPhase.DISCARD
    oz.zhitiTurn = undefined
    vz.abolishedSlots = ['weapon'] as any
    vz.hand = []
    vz.equip = {} as any
    vz.judgeZone = [card('zt-judge', TrickCardName.OVERINDULGENCE, CardSuit.HEART, 6, CardCategory.TRICK)]
    sz.pendingResponseQueue = []
    sz.deck = Array.from({ length: 6 }, (_, i) => card(`zt-deck-${i}`, BasicCardName.DODGE, CardSuit.HEART, i + 1))
    finishDiscardPhaseTail(sz)
    check('止啼：区域只剩判定区牌时也能弃置',
        vz.judgeZone.length === 0 && sz.discard.some((c: any) => c.id === 'zt-judge'),
        { judge: vz.judgeZone.map((c) => c.id), discard: sz.discard.map((c) => c.id) })

    // 止啼②：手牌按输出价值排序——先拆杀等下一轮输出牌，闪/桃等防御牌留下
    const sz2 = build(['zhangliao_shen', 'sunquan', 'zhenji'], ['zhoufei_jie', 'caocao', 'guojia'], 4185)
    const oz2 = sz2.generals[3]
    const vz2 = sz2.generals[0]
    sz2.activeGeneralIndex = 0
    sz2.turnSerial = 8
    sz2.turnPhase = TurnPhase.DISCARD
    oz2.zhitiTurn = undefined
    vz2.abolishedSlots = ['weapon'] as any
    vz2.equip = {} as any
    vz2.judgeZone = []
    const ztSlash = card('zt-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    const ztDodge = card('zt-dodge', BasicCardName.DODGE, CardSuit.HEART, 2)
    vz2.hand = [ztDodge, ztSlash]
    sz2.pendingResponseQueue = []
    finishDiscardPhaseTail(sz2)
    check('止啼②：优先拆敌方下一轮输出牌（杀），闪等防御牌留下',
        vz2.hand.length === 1 && vz2.hand[0].id === 'zt-dodge',
        { hand: vz2.hand.map((c) => c.id), slashId: ztSlash.id })

    // 阵亡时把挂在神张辽身上的夺锐询问一并撤掉，并清空废除栏
    const s3 = build(['zhangliao_shen', 'sunquan', 'zhenji'], ['zhoufei_jie', 'caocao', 'guojia'], 4181)
    const o3 = s3.generals[3]
    const v3 = s3.generals[0]
    v3.abolishedSlots = ['weapon'] as any
    s3.pendingResponseQueue = [{
        type: 'skill_activate_confirm' as any,
        targetGeneralIndex: 3,
        context: { skillId: 'zhangliao_shen_duorui', zhangliao_shen_duorui_targetIndex: 0, options: [{ action: 'duorui:weapon', label: '武器栏' }] },
    }]
    handleDeath(s3, o3, v3)
    check('阵亡：该角色的废除栏被清空', ((v3.abolishedSlots ?? []) as string[]).length === 0, v3.abolishedSlots)
    check('阵亡：挂在神张辽身上的夺锐选栏询问被撤掉',
        !s3.pendingResponseQueue.some((p: any) => (p.context?.skillId ?? '') === 'zhangliao_shen_duorui'),
        s3.pendingResponseQueue.map((p: any) => p.context?.skillId))
}

{
    // ── 夺锐：废除的装备栏在神张辽的下个出牌阶段开始时恢复 ──
    const s = build(['zhangliao_shen', 'sunquan', 'zhenji'], ['zhoufei_jie', 'caocao', 'guojia'], 4182)
    const owner = s.generals[3]
    const victim = s.generals[0]
    s.activeGeneralIndex = 3
    victim.abolishedSlots = []
    dealDamage(s, owner, victim, 1)
    handleRespond(s, owner.playerId, { action: 'duorui:weapon' } as any)
    check('夺锐：恢复前武器栏仍处于废除状态',
        ((victim.abolishedSlots ?? []) as string[]).includes('weapon'), victim.abolishedSlots)
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    beginActionPhase(s, owner)
    check('夺锐：神张辽的下个出牌阶段开始时自动恢复被废除的装备栏',
        !((victim.abolishedSlots ?? []) as string[]).includes('weapon'), victim.abolishedSlots)
    check('夺锐：恢复时写日志', logText(s).includes('【夺锐】恢复1个装备栏'), logText(s))
}

finishChecks('神张辽 夺锐/猝袭')





