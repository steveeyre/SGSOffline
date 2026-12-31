/**
 * 技能实现：兀突骨 / 谋黄权 / 族荀莳。
 *
 * 断言目标：每条技能至少一条「修复前会失败」的行为断言，而不是只查文本。
 * 运行：node scripts/run-engine-checks.mjs checks/engine/_checks-wutugu.ts
 */
import { BasicCardName, CardCategory, CardSuit, EquipSlot, TrickCardName, TurnPhase } from 'sgsoffline-shared'
import { card, check, buildMatch as build, findPending, finishChecks, queue } from '../harness'
import { BRAWL_POOL_IDS, getGeneralById } from '../../src/engine/generals'
import { dealDamage, dispatchCardUse, handleRespond } from '../../src/engine/game-actions'
import { getSkillOption } from '../../src/engine/skill-registry'
import { getHandLimit } from '../../src/engine/game-state'
import { runEndPhaseSkills } from '../../src/engine/turn-end-phase'
import {
    HANYONG, QIAODUI, QIAODUI_PICK, QINGJUE, TUICHENG, XUNSHI_DAOJIE,
    maybeHanyong, maybeQiaoduiOnUse, triggerQingjueDiscard,
} from '../../src/engine/game-actions/wutugu-skills'
import { runGiveCardsHooks } from '../../src/engine/game-actions/give-hooks'
import { runCardUsedHooks } from '../../src/engine/game-actions/card-used-hooks'
import { noteGainedHandCards } from '../../src/engine/game-actions/respond-batch'
import { syncCardState } from '../../src/engine/game-actions/skill-core'

console.log('[兀突骨 / 谋黄权 / 族荀莳]')

{
    const wg = getGeneralById('wutugu')
    check('兀突骨登记为 15 血群势力', !!wg && wg.maxHp === 15 && wg.kingdom === 'qun',
        wg && `${wg.maxHp}/${wg.kingdom}`)
    check('兀突骨原生技能为燃殇/悍勇',
        !!wg && ['wutugu_ranshang', 'wutugu_hanyong'].every(id => wg.skills.some(s => s.id === id)),
        wg?.skills.map(s => s.id))
    const hq = getGeneralById('huangquan_mou')
    check('谋黄权登记为 3 血蜀势力', !!hq && hq.maxHp === 3 && hq.kingdom === 'shu',
        hq && `${hq.maxHp}/${hq.kingdom}`)
    check('谋黄权原生技能为巧对/推诚',
        !!hq && ['huangquan_mou_qiaodui', 'huangquan_mou_tuicheng'].every(id => hq.skills.some(s => s.id === id)))
    const xs = getGeneralById('xunshi_zu')
    check('族荀莳登记为 3 血魏势力女性', !!xs && xs.maxHp === 3 && xs.kingdom === 'wei' && xs.gender === 'female',
        xs && `${xs.maxHp}/${xs.kingdom}/${xs.gender}`)
    check('族荀莳原生技能为清绝/萦香/蹈节',
        !!xs && ['xunshi_zu_qingjue', 'xunshi_zu_yingxiang', 'xunshi_zu_daojie']
            .every(id => xs.skills.some(s => s.id === id)))
    check('三名武将都在乱斗池',
        ['wutugu', 'huangquan_mou', 'xunshi_zu'].every(id => BRAWL_POOL_IDS.includes(id)))
    check('蹈节：族荀莳的第二阶段处理器可查', !!getSkillOption(XUNSHI_DAOJIE), getSkillOption(XUNSHI_DAOJIE))
}

{
    // ── 燃殇：火焰伤害攒“燃”，结束阶段按标记数失去体力 ──
    const s = build(['wutugu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3101)
    s.pendingResponseQueue = []
    s.turnSerial = 5
    s.turnPhase = TurnPhase.TURN_END
    s.activeGeneralIndex = 3
    const wg = s.generals[3]
    wg.hp = wg.maxHp
    dealDamage(s, s.generals[0], wg, 1, undefined, { nature: 'fire' })
    check('燃殇：受到火焰伤害后获得1枚“燃”', wg.ranshangMarks === 1, wg.ranshangMarks)
    dealDamage(s, s.generals[0], wg, 1, undefined, { nature: 'normal' })
    check('燃殇：普通伤害不加“燃”', wg.ranshangMarks === 1, wg.ranshangMarks)
    const hpBefore = wg.hp
    runEndPhaseSkills(s, wg)
    check('燃殇：结束阶段失去 X 点体力', wg.hp === hpBefore - 1, { before: hpBefore, after: wg.hp })
}

{
    // ── 悍勇：未受伤也能用火【杀】指定目标后三选一，选“伤害+1”真的加伤 ──
    const s = build(['wutugu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3102)
    s.pendingResponseQueue = []
    const wg = s.generals[3]
    wg.hp = wg.maxHp
    const slash = card('hy-slash', BasicCardName.FIRE_SLASH, CardSuit.HEART, 7)
    s.discard = [slash]
    maybeHanyong(s, wg, slash, [s.generals[0]])
    const ask = findPending(s, HANYONG)
    check('悍勇：未受伤用火【杀】也排上询问', !!ask, s.pendingResponseQueue.map(q => (q.context as any)?.skillId))
    check('悍勇：三选一（摸两张 / 伤害+1 / 背水）',
        ((ask?.context as any)?.options ?? []).length === 3, (ask?.context as any)?.options)
    const res = handleRespond(s, wg.playerId, { action: 'damage' } as any)
    check('悍勇：选“伤害+1”结算成功', !(res && 'error' in res), res)
    check('悍勇：牌面记下加伤次数', (slash.hanyongBonus ?? 0) === 1, slash.hanyongBonus)
    const target = s.generals[0]
    const targetHp = target.hp
    dealDamage(s, wg, target, 1, slash.id, { fromSlash: true })
    check('悍勇：此牌伤害 +1', target.hp === targetHp - 2, { before: targetHp, after: target.hp })
    check('悍勇：加伤次数用尽', (slash.hanyongBonus ?? 0) === 0, slash.hanyongBonus)
}

{
    // ── 悍勇：背水 = 两项都执行（摸两张 + 加伤），且额外获得 1 枚“燃” ──
    const s = build(['wutugu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3104)
    s.pendingResponseQueue = []
    const wg = s.generals[3]
    wg.hp = wg.maxHp - 1
    wg.ranshangMarks = 0
    wg.hand = []
    s.deck = Array.from({ length: 10 }, (_, i) =>
        card('hy-d' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    const slash = card('hy-bs-slash', BasicCardName.ATTACK, CardSuit.HEART, 9)
    s.discard = [slash]
    maybeHanyong(s, wg, slash, [s.generals[0]])
    handleRespond(s, wg.playerId, { action: 'beishui' } as any)
    check('悍勇：背水获得 1 枚“燃”', wg.ranshangMarks === 1, wg.ranshangMarks)
    check('悍勇：背水同时记下加伤', (slash.hanyongBonus ?? 0) === 1, slash.hanyongBonus)
    check('悍勇：背水同时摸两张牌', wg.hand.length === 2, wg.hand.map(c => c.id))
}

{
    // ── 巧对：自己用牌指定其他角色为目标后排上询问（每回合一次） ──
    const s = build(['huangquan_mou', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3103)
    s.pendingResponseQueue = []
    s.turnSerial = 7
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    const hq = s.generals[3]
    hq.hand = [card('qd-a', BasicCardName.DODGE, CardSuit.HEART, 2)]
    const used = card('qd-card', BasicCardName.ATTACK, CardSuit.SPADE, 8)
    maybeQiaoduiOnUse(s, hq, used, [s.generals[0]])
    check('巧对：自己用牌指定目标后排上询问', !!findPending(s, QIAODUI),
        s.pendingResponseQueue.map(q => (q.context as any)?.skillId))
    s.pendingResponseQueue = []
    hq.qiaoduiTurn = s.turnSerial
    maybeQiaoduiOnUse(s, hq, used, [s.generals[0]])
    check('巧对：每回合限一次', !findPending(s, QIAODUI))
}

{
    // ── 推诚：交给牌后接收者二选一，选“令其摸”真的摸到牌 ──
    const s = build(['huangquan_mou', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3104)
    s.pendingResponseQueue = []
    s.turnSerial = 8
    const hq = s.generals[3]
    const receiver = s.generals[0]
    receiver.hand = []
    s.deck = [
        card('tc-d1', BasicCardName.DODGE, CardSuit.CLUB, 3),
        card('tc-d2', BasicCardName.DODGE, CardSuit.CLUB, 4),
    ]
    const gift = card('tc-gift', BasicCardName.PEACH, CardSuit.HEART, 5)
    runGiveCardsHooks(s, hq, receiver, [gift], 'test')
    const ask = findPending(s, TUICHENG)
    check('推诚：交给牌后接收者收到询问', !!ask, s.pendingResponseQueue.map(q => (q.context as any)?.skillId))
    check('推诚：询问发给接收者', ask?.targetGeneralIndex === s.generals.indexOf(receiver), ask?.targetGeneralIndex)
    check('推诚：选项包含“令其摸牌”',
        ((ask?.context as any)?.options ?? []).some((o: any) => o.action === 'draw'),
        (ask?.context as any)?.options)
    const handBefore = hq.hand.length
    const res = handleRespond(s, receiver.playerId, { action: 'draw' } as any)
    check('推诚：选择“令其摸”结算成功', !(res && 'error' in res), res)
    check('推诚：发送者按给出张数摸牌', hq.hand.length === handBefore + 1,
        { before: handBefore, now: hq.hand.length })
}

{
    // ── 清绝①：单花色只有一张的牌不计入手牌上限 ──
    const s = build(['xunshi_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3105)
    s.pendingResponseQueue = []
    const xs = s.generals[3]
    xs.hp = 3
    xs.hand = [
        card('qj-s', BasicCardName.ATTACK, CardSuit.SPADE, 6),
        card('qj-h', BasicCardName.ATTACK, CardSuit.HEART, 6),
        card('qj-c', BasicCardName.ATTACK, CardSuit.CLUB, 6),
        card('qj-d', BasicCardName.ATTACK, CardSuit.DIAMOND, 6),
    ]
    check('清绝①：四种花色各一张时手牌上限 = 体力 + 4',
        getHandLimit(xs) === xs.hp + 4, { limit: getHandLimit(xs), hp: xs.hp })
    xs.hand.push(card('qj-h2', BasicCardName.DODGE, CardSuit.HEART, 2))
    check('清绝①：同花色各两张时只剩另三种花色各一张的减免',
        getHandLimit(xs) === xs.hp + 3, { limit: getHandLimit(xs), hp: xs.hp })

    // ── 清绝②：体力变化后按“花色数量不为一”排上任意张弃置询问 ──
    xs.hand = [
        card('qj-a1', BasicCardName.ATTACK, CardSuit.HEART, 6),
        card('qj-a2', BasicCardName.DODGE, CardSuit.HEART, 4),
        card('qj-b1', BasicCardName.PEACH, CardSuit.CLUB, 3),
    ]
    triggerQingjueDiscard(s, xs)
    const ask = findPending(s, QINGJUE)
    check('清绝②：排上弃置询问', !!ask, s.pendingResponseQueue.map(q => (q.context as any)?.skillId))
    check('清绝②：候选只含花色数量不为一的两张♥',
        JSON.stringify(((ask?.context as any)?.candidateCardIds ?? []).sort()) === JSON.stringify(['qj-a1', 'qj-a2']),
        (ask?.context as any)?.candidateCardIds)
    check('清绝②：若干张≥1（询问 minCount=1 且强制选牌）',
        (ask?.context as any)?.minCount === 1 && (ask?.context as any)?.mandatory === true,
        { minCount: (ask?.context as any)?.minCount, mandatory: (ask?.context as any)?.mandatory })
    const qjZero = handleRespond(s, xs.playerId, { cardIds: [] } as any)
    check('清绝②：0 张被拒绝且询问保留', !!qjZero && 'error' in qjZero && !!findPending(s, QINGJUE),
        { res: qjZero, q: queue(s) })
}

{
    // 清绝②单牌二选一：只弃 1 张时可在「交给其他角色」与「获得缺花色牌」之间选择
    const s = build(['xunshi_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3107)
    s.pendingResponseQueue = []
    const xs = s.generals[3]
    xs.hand = [
        card('qj1-h1', BasicCardName.ATTACK, CardSuit.HEART, 6),
        card('qj1-h2', BasicCardName.DODGE, CardSuit.HEART, 4),
        card('qj1-s1', BasicCardName.ATTACK, CardSuit.SPADE, 6),
        card('qj1-c1', BasicCardName.PEACH, CardSuit.CLUB, 3),
    ]
    s.deck = [card('qj1-d', BasicCardName.PEACH, CardSuit.DIAMOND, 5)]
    triggerQingjueDiscard(s, xs)
    handleRespond(s, xs.playerId, { cardIds: ['qj1-h1'] } as any)
    const fxAsk = findPending(s, 'xunshi_zu_qingjue_one_effect')
    const fxOpts = ((fxAsk?.context as any)?.options ?? []).map((o: any) => o.action)
    check('清绝②：只弃1张时弹出二选一（交牌/补缺花色）',
        !!fxAsk && fxOpts.includes('give') && fxOpts.includes('gain'), `${queue(s)} ${fxOpts}`)
    handleRespond(s, xs.playerId, { action: 'gain' } as any)
    check('清绝②：选补缺花色后弃置所选牌并获得缺花色牌',
        !xs.hand.some(c => c.id === 'qj1-h1') && xs.hand.some(c => c.id === 'qj1-d'),
        xs.hand.map(c => c.id))
}

{
    // ── 萦香：给出的牌打标记，被使用后双方各摸一张 ──
    const s = build(['xunshi_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3106)
    s.pendingResponseQueue = []
    const xs = s.generals[3]
    const other = s.generals[0]
    const yx = card('yx-card', BasicCardName.PEACH, CardSuit.HEART, 9)
    s.deck = [
        card('yx-d1', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('yx-d2', BasicCardName.ATTACK, CardSuit.SPADE, 3),
    ]
    s.discard = []
    runGiveCardsHooks(s, xs, other, [yx], 'test')
    check('萦香：给出的牌打上原持有者标记', yx.yingxiangOwnerIndex === s.generals.indexOf(xs),
        yx.yingxiangOwnerIndex)
    const xsHand = xs.hand.length
    const otherHand = other.hand.length
    runCardUsedHooks(s, other, yx)
    check('萦香：被使用后双方各摸一张',
        xs.hand.length === xsHand + 1 && other.hand.length === otherHand + 1,
        { owner: xs.hand.length - xsHand, user: other.hand.length - otherHand })
    check('萦香：摸牌后标记清空', yx.yingxiangOwnerIndex === undefined, yx.yingxiangOwnerIndex)
}

{
    // ── 萦香：交给之外的获得路径（顺手牵羊 / 装备区被拿走）也要登记 ──
    const s = build(['xunshi_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3107)
    s.pendingResponseQueue = []
    const xs = s.generals[3]
    const thief = s.generals[0]
    // 先落一次基线：noteGainedHandCards 用「上一次快照」对比出谁获得了什么牌
    noteGainedHandCards(s)
    const stolen = card('yx-steal', BasicCardName.DODGE, CardSuit.CLUB, 6)
    xs.hand.push(stolen)
    const equipped = card('yx-equip', BasicCardName.PEACH, CardSuit.DIAMOND, 4)
    xs.equip[EquipSlot.ARMOR] = equipped
    noteGainedHandCards(s)
    check('萦香：基线内的牌不算获得', stolen.yingxiangOwnerIndex === undefined && equipped.yingxiangOwnerIndex === undefined,
        { stolen: stolen.yingxiangOwnerIndex, equipped: equipped.yingxiangOwnerIndex })

    // 顺手牵羊：从族荀莳手牌拿走一张
    const hi = xs.hand.indexOf(stolen)
    xs.hand.splice(hi, 1)
    thief.hand.push(stolen)
    syncCardState(s)
    check('萦香：顺手牵羊获得的手牌打上标记', stolen.yingxiangOwnerIndex === s.generals.indexOf(xs),
        stolen.yingxiangOwnerIndex)

    // 装备区被拿走：装进接收者手牌（引擎里获得装备牌也进手牌）
    xs.equip[EquipSlot.ARMOR] = undefined
    thief.hand.push(equipped)
    syncCardState(s)
    check('萦香：装备区被拿走也打上标记', equipped.yingxiangOwnerIndex === s.generals.indexOf(xs),
        equipped.yingxiangOwnerIndex)

    // 已标记的牌再被转手不重复登记，也不改原持有者
    const before = stolen.yingxiangOwnerIndex
    thief.hand.splice(thief.hand.indexOf(stolen), 1)
    s.generals[1].hand.push(stolen)
    syncCardState(s)
    check('萦香：已标记的牌不重复登记', stolen.yingxiangOwnerIndex === before, stolen.yingxiangOwnerIndex)

    // 判定区的牌不属于该角色：从判定区拿走不该触发“萦香”
    const judgeCard = card('yx-judge', BasicCardName.DODGE, CardSuit.SPADE, 8)
    xs.judgeZone.push(judgeCard)
    noteGainedHandCards(s)
    xs.judgeZone.splice(xs.judgeZone.indexOf(judgeCard), 1)
    thief.hand.push(judgeCard)
    syncCardState(s)
    check('萦香：判定区的牌不算“你的牌”', judgeCard.yingxiangOwnerIndex === undefined,
        judgeCard.yingxiangOwnerIndex)
}

{
    // ── 巧对②：非伤害锦囊【过河拆桥】指定谋黄权为目标 ⇒ 结算前询问，发动并交牌后整张牌无效 ──
    const s = build(['huangquan_mou', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 4701)
    s.pendingResponseQueue = []
    const hq = s.generals[3]
    const healer = s.generals[4]
    const receiver = s.generals[5]
    hq.hand = [card('qd-a', BasicCardName.ATTACK, CardSuit.SPADE, 5), card('qd-b', BasicCardName.DODGE, CardSuit.HEART, 6)]
    const dismantle = card('qd-dism', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK)
    healer.hand = [dismantle]
    dispatchCardUse(s, healer, dismantle, 0, [hq])
    const ask = findPending(s, QIAODUI)
    check('巧对②：非伤害锦囊指定谋黄权为目标时先询问是否发动',
        !!ask && (ask.context as any)?.huangquan_mou_qiaodui_kind === 'voidPre',
        JSON.stringify((ask?.context as any)?.huangquan_mou_qiaodui_kind ?? null))
    handleRespond(s, hq.playerId, { action: 'activate' } as any)
    const choose = findPending(s, QIAODUI)
    check('巧对②：发动后进入选交牌对象窗口', !!choose,
        s.pendingResponseQueue.map(q => `${q.type}:${(q.context as any)?.skillId}`))
    handleRespond(s, hq.playerId, { targetIndex: 5 } as any)
    const pick = findPending(s, QIAODUI_PICK)
    check('巧对②：选完对象进入交牌询问', !!pick,
        s.pendingResponseQueue.map(q => `${q.type}:${(q.context as any)?.skillId}`))
    handleRespond(s, hq.playerId, { cardIds: ['qd-a'] } as any)
    check('巧对②：交牌后【过河拆桥】整张无效（谋黄权手牌未被拆）', hq.hand.length === 1 && hq.hand[0].id === 'qd-b',
        hq.hand.map(c => c.id))
    check('巧对②：无效的牌进入弃牌堆', s.discard.some(c => c.id === 'qd-dism'), s.discard.map(c => c.id))
    check('巧对②：接收者拿到交出的牌', receiver.hand.some(c => c.id === 'qd-a'), receiver.hand.map(c => c.id))
    check('巧对②：日志记录令此牌无效',
        JSON.stringify(s.log ?? []).includes('无效'), JSON.stringify(s.log ?? []).slice(-200))

    // 放弃发动 ⇒ 原牌照常结算（过河拆桥开始处理谋黄权的手牌）
    const s2 = build(['huangquan_mou', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 4702)
    s2.pendingResponseQueue = []
    const hq2 = s2.generals[3]
    const healer2 = s2.generals[4]
    hq2.hand = [card('qd2-a', BasicCardName.ATTACK, CardSuit.SPADE, 5), card('qd2-b', BasicCardName.DODGE, CardSuit.HEART, 6)]
    const dismantle2 = card('qd2-dism', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK)
    healer2.hand = [dismantle2]
    dispatchCardUse(s2, healer2, dismantle2, 0, [hq2])
    check('巧对②：放弃前先看到询问', !!findPending(s2, QIAODUI))
    handleRespond(s2, hq2.playerId, { action: 'decline' } as any)
    check('巧对②：放弃发动后原牌照常结算（牌已离开手牌并进入用牌流程）',
        !healer2.hand.some(c => c.id === 'qd2-dism')
            && JSON.stringify(s2.log ?? []).includes('对【谋黄权】使用'),
        `healer=${healer2.hand.map(c => c.id)} log=${JSON.stringify(s2.log ?? []).slice(-300)}`)
    // 伤害牌同样整张无效：其他角色使用【杀】指定谋黄权 ⇒ 发动交牌后【杀】直接进弃牌堆、不进入出闪/伤害
    const s3 = build(['huangquan_mou', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 4703)
    s3.pendingResponseQueue = []
    const hq3 = s3.generals[3]
    const attacker3 = s3.generals[4]
    hq3.hand = [card('qd3-a', BasicCardName.ATTACK, CardSuit.SPADE, 5)]
    const slash3 = card('qd3-slash', BasicCardName.ATTACK, CardSuit.SPADE, 8)
    attacker3.hand = [slash3]
    const hp3 = hq3.hp
    dispatchCardUse(s3, attacker3, slash3, 0, [hq3])
    check('巧对②：伤害牌【杀】指定谋黄权时同样先询问无效',
        !!findPending(s3, QIAODUI) && (findPending(s3, QIAODUI)!.context as any)?.huangquan_mou_qiaodui_kind === 'voidPre')
    handleRespond(s3, hq3.playerId, { action: 'activate' } as any)
    handleRespond(s3, hq3.playerId, { targetIndex: 5 } as any)
    handleRespond(s3, hq3.playerId, { cardIds: ['qd3-a'] } as any)
    check('巧对②：【杀】整张无效后谋黄权不受伤、不进入出闪询问',
        hq3.hp === hp3 && s3.pendingResponseQueue.every(q => (q.context as any)?.skillId === 'huangquan_mou_tuicheng'),
        `hp=${hq3.hp}/${hq3.maxHp} pending=${s3.pendingResponseQueue.map(q => (q.context as any)?.skillId ?? q.type)}`)
    check('巧对②：无效的【杀】进入弃牌堆', s3.discard.some(c => c.id === 'qd3-slash'),
        s3.discard.map(c => c.id))
}

finishChecks('兀突骨 / 谋黄权 / 族荀莳检查')




