/**
 * 士燮（避乱 / 礼下 / 修文）与新增主公技（刘协·坠庭、孙坚/界孙坚·破虏）检查。
 */
import {
    BasicCardName, CardCategory, CardSuit, ResponseType, SkillType, TrickCardName, TrickType, TurnPhase,
} from 'sgsoffline-shared'
import { handleNegateRespond, handleRespond, handleUseCard, handleUseSkill, negateWindowTimeout } from '../../src/engine/game-actions'
import { BRAWL_POOL_IDS, getGeneralById } from '../../src/engine/generals'
import { getAttackRange } from '../../src/engine/game-state'
import { canRespondNegate } from '../../src/engine/card-utils'
import { clearShixieBili } from '../../src/engine/game-actions/shixie-skills'
import { runDeathRecordedHooks } from '../../src/engine/game-actions/dying-hooks'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'

const slash = (id: string, suit: CardSuit = CardSuit.SPADE, value = 7) =>
    card(id, BasicCardName.ATTACK, suit, value)
const trick = (id: string, name: TrickCardName, suit: CardSuit = CardSuit.SPADE, value = 3) =>
    card(id, name, suit, value, CardCategory.TRICK, { trickType: TrickType.INSTANT })

// ── ① 定义与池成员
{
    const def = getGeneralById('shixie')!
    check('士燮：名称/体力/势力', def?.name === '士燮' && def?.maxHp === 3 && def?.kingdom === 'qun',
        `${def?.name}/${def?.maxHp}/${def?.kingdom}`)
    check('士燮：三个技能（避乱/礼下/修文）',
        def?.skills.map(s => s.id).join(',') === 'shixie_bili,shixie_lixia,shixie_xiuwen',
        def?.skills.map(s => s.id))
    check('士燮：避乱是锁定技，修文是主公技',
        def?.skills[0].type === SkillType.LOCKED && def?.skills[2].commanderOnly === true)
    check('士燮：避乱与修文技能 id 可直接定位',
        !!def?.skills.find(s => s.id === 'shixie_bili') && !!def?.skills.find(s => s.id === 'shixie_xiuwen'))
    check('士燮在乱斗池', BRAWL_POOL_IDS.includes('shixie'))

    const liuxie = getGeneralById('liuxie')!
    const zhuiting = liuxie.skills.find(s => s.id === 'liuxie_zhuiting')
    check('刘协：新增主公技坠庭', !!zhuiting && zhuiting.name === '坠庭' && zhuiting.commanderOnly === true
        && zhuiting.description.includes('颜色相同的手牌当【无懈可击】使用'), zhuiting )
    for (const sid of ['sunjian', 'sunjian_jie']) {
        const sj = getGeneralById(sid)!
        const polu = sj.skills.find(s => s.id === 'sunjian_polu')
        check(`${sj.name}：新增主公技破虏`, !!polu && polu.name === '破虏' && polu.commanderOnly === true
            && polu.description.includes('各摸X+1张牌'), polu)
    }
}

// ── ② 避乱：其他角色对你使用牌后距离 +1，且不在当前回合角色攻击范围时摸一张
{
    // 人类席 3=士燮、4=攻击者（相邻）；AI 席 0..2
    const s: any = build(['shixie', 'caocao'], ['zhouyu', 'sunquan', 'zhenji'])
    s.deck = Array.from({ length: 10 }, (_, i) => card(`dk-bili-${i}`, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 4
    s.turnSerial = 21
    const shixie = s.generals[3]
    const attacker = s.generals[4]
    shixie.hand = [card('shx-dodge', BasicCardName.DODGE, CardSuit.HEART, 2)]
    attacker.hand = [trick('shx-dismantle', TrickCardName.DISMANTLE, CardSuit.SPADE, 3), card('shx-dummy', BasicCardName.DODGE, CardSuit.HEART, 1)]
    check('避乱：使用前攻击者与士燮距离为1且在范围内',
        getAttackRange(attacker, shixie, s.generals).inRange === true)
    const beforeHand = shixie.hand.length
    const r = handleUseCard(s, attacker.playerId, { cardId: 'shx-dismantle', targetIndices: [3] } as any)
    check('避乱：过河拆桥使用成功', !r || !(r as any).error, r)
    for (let i = 0; i < 4 && s.negateWindow; i++) negateWindowTimeout(s)
    check('避乱：触发后本回合其他角色计算与士燮距离 +1', shixie.shixieBiliActive === true
        && getAttackRange(attacker, shixie, s.generals).distance === 2
        && getAttackRange(attacker, shixie, s.generals).inRange === false,
        getAttackRange(attacker, shixie, s.generals))
    check('避乱：不在当前回合角色攻击范围内 → 摸一张牌', shixie.hand.length === beforeHand + 1,
        `${beforeHand}→${shixie.hand.length}`)
    check('避乱：日志记录摸牌', s.log.some((l: any) => String(l.text ?? l).includes('【避乱】')
        && String(l.text ?? l).includes('摸1张牌')), s.log.slice(-3).map((l: any) => l.text ?? l))
    clearShixieBili(s)
    check('避乱：新回合清除标记', shixie.shixieBiliActive === false
        && getAttackRange(attacker, shixie, s.generals).distance === 1)
}

// ── ③ 礼下：增加目标，被增加目标下次使用同类别牌时二选一
{
    const s: any = build(['shixie', 'caocao'], ['zhouyu', 'sunquan', 'zhenji'])
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.turnSerial = 22
    const shixie = s.generals[3]
    const baseTarget = s.generals[4]
    const addIdx = 2 // 与士燮相邻、且在攻击范围内
    shixie.hand = [slash('lx-slash'), slash('lx-slash2')]
    shixie.chengfanStartZhi = undefined
    const atkRange = getAttackRange(shixie, s.generals[addIdx], s.generals).inRange
    check('礼下：候选目标（席2）在士燮攻击范围内', atkRange)
    const r = handleUseCard(s, shixie.playerId, { cardId: 'lx-slash', targetIndices: [4] } as any)
    check('礼下：使用【杀】先进入礼下询问', (!r || !(r as any).error)
        && !!findPending(s, 'shixie_lixia'), r ?? queue(s))
    const ask = findPending(s, 'shixie_lixia')
    const addSet: number[] = (ask?.context as any)?.shixie_lixia_addIndices ?? []
    check('礼下：可增加目标候选包含席2', addSet.includes(addIdx), addSet)
    handleRespond(s, shixie.playerId, { targetIndex: addIdx } as any)
    check('礼下：增加目标后为对应角色记下“礼下”债务',
        ((s.generals[addIdx] as any).shixieLixiaDebts ?? []).some((d: any) => d.ownerIdx === 3 && d.category === 'basic'),
        (s.generals[addIdx] as any).shixieLixiaDebts)
    check('礼下：日志记录增加目标', s.log.some((l: any) => String(l.text ?? l).includes('【礼下】')
        && String(l.text ?? l).includes('增加目标')))

    // 被增加目标席2 下次使用【杀】指定席1时：应询问二选一（即使之前的结算询问尚未处理完）
    s.pendingResponseQueue = []
    s.activeGeneralIndex = addIdx
    s.turnSerial = 23
    const debtor = s.generals[addIdx]
    debtor.hand = [slash('debt-slash')]
    const hpShixieBefore = shixie.hp
    const r2 = handleUseCard(s, debtor.playerId, { cardId: 'debt-slash', targetIndices: [1] } as any)
    const debtAsk = s.pendingResponseQueue.find((p: any) => p.context?.skillId === 'shixie_lixia_debt')
    check('礼下：对应角色下次使用同类别牌时进入二选一', (!r2 || !(r2 as any).error) && !!debtAsk, r2 ?? queue(s))
    const actions = ((debtAsk?.context as any)?.options ?? []).map((o: any) => o.action)
    check('礼下：二选一包含调整花色数与增加士燮为目标',
        actions.includes('adjust') && actions.includes('add_owner'), actions)
    handleRespond(s, debtor.playerId, { action: 'add_owner' } as any)
    check('礼下：选择增加士燮为目标后日志记录', s.log.some((l: any) => String(l.text ?? l).includes('礼下')
        && String(l.text ?? l).includes('成为此牌目标')), s.log.slice(-4).map((l: any) => l.text ?? l))
    void hpShixieBefore
}

// ── ③b 礼下：减少目标
{
    const s: any = build(['shixie', 'caocao'], ['zhouyu', 'sunquan', 'zhenji'])
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.turnSerial = 27
    const shixie = s.generals[3]
    shixie.hand = [slash('lx-red-slash')]
    const r = handleUseCard(s, shixie.playerId, { cardId: 'lx-red-slash', targetIndices: [4, 2] } as any)
    const ask = findPending(s, 'shixie_lixia')
    const removeSet: number[] = (ask?.context as any)?.shixie_lixia_removeIndices ?? []
    check('礼下：多目标时可减少目标', (!r || !(r as any).error) && !!ask && removeSet.includes(4), r ?? removeSet)
    handleRespond(s, shixie.playerId, { targetIndex: 4 } as any)
    check('礼下：被减少目标的角色记下债务', ((s.generals[4] as any).shixieLixiaDebts ?? [])
        .some((d: any) => d.ownerIdx === 3 && d.category === 'basic'), (s.generals[4] as any).shixieLixiaDebts)
    check('礼下：日志记录减少目标', s.log.some((l: any) => String(l.text ?? l).includes('【礼下】')
        && String(l.text ?? l).includes('减少目标')))
}

// ── ③c 礼下：二选一之“调整手牌花色数”
{
    const s: any = build(['shixie', 'caocao'], ['zhouyu', 'sunquan', 'zhenji'])
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 2
    s.turnSerial = 28
    const shixie = s.generals[3]
    const debtor = s.generals[2]
    shixie.hand = [
        card('shx-h', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('shx-s', BasicCardName.DODGE, CardSuit.SPADE, 3),
    ]
    debtor.hand = [
        slash('debt-slash2', CardSuit.SPADE, 6),
        card('d-h', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('d-s', BasicCardName.DODGE, CardSuit.SPADE, 3),
        card('d-d', BasicCardName.DODGE, CardSuit.DIAMOND, 4),
        card('d-c', BasicCardName.DODGE, CardSuit.CLUB, 5),
    ]
    ;(debtor as any).shixieLixiaDebts = [{ ownerIdx: 3, category: 'basic' }]
    const r = handleUseCard(s, debtor.playerId, { cardId: 'debt-slash2', targetIndices: [1] } as any)
    const debtAsk = s.pendingResponseQueue.find((p: any) => p.context?.skillId === 'shixie_lixia_debt')
    check('礼下：调整花色数前进入债务二选一', (!r || !(r as any).error) && !!debtAsk, r ?? queue(s))
    handleRespond(s, debtor.playerId, { action: 'adjust' } as any)
    const suitCount = new Set(debtor.hand.map((c: any) => c.suit).filter((x: any) => x !== CardSuit.NONE)).size
    const ownerSuits = new Set(shixie.hand.map((c: any) => c.suit).filter((x: any) => x !== CardSuit.NONE)).size
    check('礼下：调整后手牌花色数与士燮相同', suitCount === ownerSuits, `${suitCount}/${ownerSuits} hand=${debtor.hand.map((c: any) => `${c.id}:${c.suit}`).join(',')} log=${s.log.slice(-3).map((l: any) => l.text ?? l).join(' | ')}`)
}

// ── ④ 修文：士燮自己使用牌指定自己也能触发避乱
{
    const s: any = build(['shixie', 'caocao'], ['zhouyu', 'sunquan', 'zhenji'])
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.turnSerial = 24
    const shixie = s.generals[3]
    shixie.hp = shixie.maxHp - 1 // 受伤，桃可对自己使用
    const peach = card('shx-peach', BasicCardName.PEACH, CardSuit.HEART, 3)
    shixie.hand = [peach]
    const r = handleUseCard(s, shixie.playerId, { cardId: 'shx-peach', targetIndices: [3] } as any)
    check('修文：士燮对自己使用【桃】可触发避乱（任意角色对你使用牌）',
        (!r || !(r as any).error) && shixie.shixieBiliActive === true, r ?? shixie.shixieBiliActive)
}

// ── ⑤ 坠庭：锦囊对刘协生效前，其他群势力角色可用同色手牌当【无懈可击】
{
    // AI 席 0..2；人类席 3=刘协、4=华佗（群）
    const s: any = build(['liuxie', 'huatuo'], ['caocao', 'sunquan', 'zhouyu'])
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    s.turnSerial = 25
    const enemy = s.generals[0]
    const liuxie = s.generals[3]
    const ally = s.generals[4]
    liuxie.hand = [card('lx-keep', BasicCardName.DODGE, CardSuit.HEART, 2)]
    ally.hand = [card('ally-black', BasicCardName.DODGE, CardSuit.SPADE, 2)]
    enemy.hand = [trick('enemy-red', TrickCardName.DISMANTLE, CardSuit.HEART, 4)]
    const r = handleUseCard(s, enemy.playerId, { cardId: 'enemy-red', targetIndices: [3] } as any)
    check('坠庭：对刘协使用的红色锦囊开启无懈窗口', (!r || !(r as any).error) && !!s.negateWindow
        && s.negateWindow.trickCardColor === 'red', r ?? s.negateWindow)
    check('坠庭：只有黑色手牌的群势力角色不可用',
        !canRespondNegate(s, ally))
    ally.hand.push(card('ally-red', BasicCardName.DODGE, CardSuit.DIAMOND, 5))
    check('坠庭：有红色手牌的群势力角色可作为无懈响应者', canRespondNegate(s, ally))
    const res = handleNegateRespond(s, ally.playerId, { cardId: 'ally-red', generalIndex: 4 } as any)
    check('坠庭：可用同色手牌当【无懈可击】使用', !res || !(res as any).error, res)
    check('坠庭：日志记录坠庭与无懈生效', s.log.some((l: any) => String(l.text ?? l).includes('【坠庭】')),
        s.log.slice(-5).map((l: any) => l.text ?? l))
    for (let i = 0; i < 4 && s.negateWindow; i++) negateWindowTimeout(s)
    check('坠庭：无懈生效后过河拆桥不生效（刘协手牌保留）',
        liuxie.hand.some((c: any) => c.id === 'lx-keep'), liuxie.hand.map((c: any) => c.id))
}

// ── ⑥ 破虏：吴势力角色杀死一名角色或死亡后，主公令任意名角色各摸 X+1 张
{
    // AI 席 0..2；人类席 3=孙坚（主公技持有者）、4=曹丕? 用非吴角色占位
    const s: any = build(['sunjian', 'caocao'], ['sunquan', 'zhouyu', 'zhenji'])
    s.deck = Array.from({ length: 10 }, (_, i) => card(`dk-polu-${i}`, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.turnSerial = 26
    const lord = s.generals[3]
    const deadWu = s.generals[0] // 孙坚? no, generals[0] = sunquan (吴)
    deadWu.alive = false
    deadWu.hp = 0
    lord.poluCount = undefined
    for (const g of s.generals) { g.hand = [] }
    runDeathRecordedHooks(s, deadWu, null)
    const ask = s.pendingResponseQueue.find((p: any) => p.context?.skillId === 'sunjian_polu')
    check('破虏：吴势力角色死亡后进入任意名角色摸牌询问', !!ask, queue(s))
    handleRespond(s, lord.playerId, { targetIndices: [3, 4] } as any)
    check('破虏：首次发动 X=0 → 被选角色各摸1张',
        lord.hand.length === 1 && s.generals[4].hand.length === 1,
        `${lord.hand.length}/${s.generals[4].hand.length}`)
    check('破虏：记录此前发动次数', lord.poluCount === 1, lord.poluCount)
    const deadWu2 = s.generals[1] // zhouyu 吴
    deadWu2.alive = false
    deadWu2.hp = 0
    for (const g of s.generals) { g.hand = [] }
    runDeathRecordedHooks(s, deadWu2, null)
    handleRespond(s, lord.playerId, { targetIndices: [4] } as any)
    check('破虏：第二次发动 X=1 → 各摸2张', s.generals[4].hand.length === 2 && lord.hand.length === 0,
        `${lord.hand.length}/${s.generals[4].hand.length}`)
}

finishChecks('士燮与新增主公技')