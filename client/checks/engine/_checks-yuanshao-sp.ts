/**
 * 技能实现：SP袁绍 / 公孙瓒 / 袁术。
 *
 * 断言目标：每条技能至少一条「修复前会失败」的行为断言，而不是只查文本。
 * 运行：node scripts/run-engine-checks.mjs checks/engine/_checks-yuanshao-sp.ts
 */
import { BasicCardName, CardCategory, CardSuit, ResponseType, TrickCardName, TrickType, TurnPhase, type Card } from 'sgsoffline-shared'
import { card, check, buildMatch as build, findPending, finishChecks, queue } from '../harness'
import { BRAWL_POOL_IDS, getGeneralById } from '../../src/engine/generals'
import { dealDamage, dispatchCardUse, handleRespond } from '../../src/engine/game-actions'
import { drawForGeneral } from '../../src/engine/game-actions/damage'
import { recoverHp, slashQuota, virtualCardRegistry } from '../../src/engine/game-actions/base'
import { runCardUsedHooks } from '../../src/engine/game-actions/card-used-hooks'
import { HUIMENG, QINGDING, XIONGWANG, YICONG } from '../../src/engine/game-actions/yuanshao-sp-skills'

console.log('[SP袁绍 / 公孙瓒 / 袁术]')

{
    const ys = getGeneralById('yuanshao_sp')
    check('SP袁绍登记为 4 血群势力男性', !!ys && ys.maxHp === 4 && ys.kingdom === 'qun' && ys.gender === 'male',
        ys && `${ys.maxHp}/${ys.kingdom}/${ys.gender}`)
    check('SP袁绍原生技能为会盟/雄望',
        !!ys && [HUIMENG, XIONGWANG].every(id => ys.skills.some(s => s.id === id)),
        ys?.skills.map(s => s.id))
    const gsz = getGeneralById('gongsunzan')
    check('公孙瓒登记为 4 血群势力男性', !!gsz && gsz.maxHp === 4 && gsz.kingdom === 'qun' && gsz.gender === 'male',
        gsz && `${gsz.maxHp}/${gsz.kingdom}/${gsz.gender}`)
    check('公孙瓒原生技能为义从', !!gsz && gsz.skills.some(s => s.id === YICONG), gsz?.skills.map(s => s.id))
    const ysh = getGeneralById('yuanshu')
    check('袁术登记为 3 血群势力男性', !!ysh && ysh.maxHp === 3 && ysh.kingdom === 'qun' && ysh.gender === 'male',
        ysh && `${ysh.maxHp}/${ysh.kingdom}/${ysh.gender}`)
    check('袁术原生技能为倾鼎', !!ysh && ysh.skills.some(s => s.id === QINGDING), ysh?.skills.map(s => s.id))
    check('三名武将都在乱斗池',
        ['yuanshao_sp', 'gongsunzan', 'yuanshu'].every(id => BRAWL_POOL_IDS.includes(id)))
}

{
    // ── 雄望：使用基本牌与摸两张牌的次数相同 ⇒ 【杀】无次数限制 ──
    const s = build(['caocao', 'guojia', 'zhenji'], ['yuanshao_sp', 'huatuo', 'sunquan'], 3401)
    const ys = s.generals[0]
    check('雄望：0 == 0 时即放开【杀】次数', slashQuota(s, ys) >= 99, slashQuota(s, ys))
    ys.xiongwangBasic = 1
    check('雄望：计数不相等时【杀】回到 1 次', slashQuota(s, ys) === 1, slashQuota(s, ys))
    ys.xiongwangDrawTwo = 1
    check('雄望：重新相等后再次放开', slashQuota(s, ys) >= 99, slashQuota(s, ys))
}

{
    // ── 雄望：锦囊视为【无中生有】 ──
    const s = build(['caocao', 'guojia', 'zhenji'], ['yuanshao_sp', 'huatuo', 'sunquan'], 3402)
    s.pendingResponseQueue = []
    const ys = s.generals[0]
    s.deck = [
        card('xw-d1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('xw-d2', BasicCardName.DODGE, CardSuit.CLUB, 9),
    ]
    const duel = card('xw-duel', TrickCardName.DUEL, CardSuit.SPADE, 6, CardCategory.TRICK, { trickType: TrickType.INSTANT })
    ys.hand = [duel]
    dispatchCardUse(s, ys, duel, 0, [s.generals[3]])
    check('雄望：锦囊被当作【无中生有】使用（原牌进弃牌堆）',
        s.discard.some(c => c.id === 'xw-duel'), s.discard.map(c => c.id))
    check('雄望：确实按【无中生有】结算（日志可见）',
        s.log.some((x: any) => String(x.text).includes('无中生有')), s.log.map((x: any) => x.text))
    const virtual = [...virtualCardRegistry.values()].find(c => c.name === TrickCardName.DRAW_TWO)
    check('雄望：虚拟牌是【无中生有】', !!virtual && virtual.virtual === true, virtual?.name)
    // 摸两张牌的计数（直接走摸牌入口）
    const drawn = drawForGeneral(s, ys, 2)
    if (drawn.length > 0) ys.hand.push(...drawn)
    check('雄望：摸两张牌计入次数', (ys.xiongwangDrawTwo ?? 0) === 1, ys.xiongwangDrawTwo)
}

{
    // ── 雄望：延时锦囊与视为使用的锦囊牌同样视为【无中生有】 ──
    const s = build(['caocao', 'guojia', 'zhenji'], ['yuanshao_sp', 'huatuo', 'sunquan'], 3404)
    s.pendingResponseQueue = []
    const ys = s.generals[0]
    s.deck = [
        card('xw2-d1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('xw2-d2', BasicCardName.DODGE, CardSuit.CLUB, 9),
        card('xw2-d3', BasicCardName.ATTACK, CardSuit.SPADE, 4),
        card('xw2-d4', BasicCardName.PEACH, CardSuit.DIAMOND, 6),
    ]
    const lebu = card('xw-lebu', TrickCardName.LIGHTNING, CardSuit.SPADE, 1, CardCategory.TRICK, { trickType: TrickType.DELAYED })
    ys.hand = [lebu]
    dispatchCardUse(s, ys, lebu, 0, [ys])
    check('雄望：延时锦囊也被当作【无中生有】（原牌进弃牌堆、未置入判定区）',
        s.discard.some(c => c.id === 'xw-lebu') && !s.generals.some(g => (g.judgeZone ?? []).some(c => c.id === 'xw-lebu')),
        s.discard.map(c => c.id))

    // 视为使用的锦囊牌（无实体手牌）：同样转化为虚拟【无中生有】
    const vTrick: Card = {
        id: 'xw-vtrick', suit: CardSuit.CLUB, value: 7, category: CardCategory.TRICK,
        name: TrickCardName.DISMANTLE, trickType: TrickType.INSTANT, virtual: true,
    }
    virtualCardRegistry.set(vTrick.id, vTrick)
    const handBefore = ys.hand.length
    const beforeVirt = [...virtualCardRegistry.keys()].length
    dispatchCardUse(s, ys, vTrick, -1, [s.generals[3]])
    check('雄望：视为使用的锦囊牌也被当作【无中生有】使用',
        [...virtualCardRegistry.values()].slice(beforeVirt - 1).some(c => c.virtual && c.name === TrickCardName.DRAW_TWO)
            || s.log.some((x: any) => String(x.text).includes('视为【无中生有】')),
        s.log.slice(-5).map((x: any) => x.text))
    check('雄望：视为锦囊转化不消耗额外手牌', ys.hand.length === handBefore, `${handBefore}->${ys.hand.length}`)
}

{
    // ── 会盟：成为唯一目标时接管用牌，SP袁绍不发动 → 原目标继续 ──
    // AI 席 0–2：SP袁绍 / 华佗 / 孙权；人类席 3–5：曹操 / 郭嘉 / 甄姬
    // 华佗（1）与SP袁绍（0）相邻，可以在攻击范围内出【杀】
    const s = build(['caocao', 'guojia', 'zhenji'], ['yuanshao_sp', 'huatuo', 'sunquan'], 3403)
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 1
    const ys = s.generals[0]
    const user = s.generals[1]
    const slash = card('hm-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    user.hand = [slash]
    ys.hand = [card('hm-a', BasicCardName.DODGE, CardSuit.SPADE, 4)]
    dispatchCardUse(s, user, slash, 0, [ys])
    const ask = s.pendingResponseQueue[0]
    check('会盟：用牌被接管，弹出会盟询问',
        (ask?.context as any)?.skillId === HUIMENG, (ask?.context as any)?.skillId)
    check('会盟：被接管时牌还在使用者手里（尚未结算）',
        user.hand.some(c => c.id === 'hm-slash'), user.hand.map(c => c.id))
    handleRespond(s, ys.playerId, { action: 'decline' } as any)
    const dodge = s.pendingResponseQueue.find(q => q.type === ResponseType.DODGE)
    check('会盟：不发动后这张【杀】回到原目标', dodge?.targetGeneralIndex === 0, dodge?.targetGeneralIndex)
}

{
    // ── 会盟：使用者是电脑也走同一询问，不再由引擎代选 ──
    const s = build(['caocao', 'guojia', 'zhenji'], ['yuanshao_sp', 'huatuo', 'sunquan'], 3404)
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 1
    const ys = s.generals[0]
    const user = s.generals[1]
    const slash = card('hm2-slash', BasicCardName.ATTACK, CardSuit.SPADE, 8)
    user.hand = [slash, card('hm2-u2', BasicCardName.DODGE, CardSuit.CLUB, 2)]
    ys.hand = [
        card('hm2-s1', BasicCardName.DODGE, CardSuit.SPADE, 5),
        card('hm2-s2', BasicCardName.PEACH, CardSuit.SPADE, 3),
    ]
    dispatchCardUse(s, user, slash, 0, [ys])
    handleRespond(s, ys.playerId, { action: 'activate' } as any)
    const selfPick = s.pendingResponseQueue[0]
    check('会盟：SP袁绍确认后询问明置哪张牌',
        (selfPick?.context as any)?.skillId === HUIMENG
        && ((selfPick?.context as any)?.candidateCardIds ?? []).includes('hm2-s1'),
        (selfPick?.context as any)?.candidateCardIds)
    check('会盟：若干张可多选（count=手牌数、minCount=1）',
        (selfPick?.context as any)?.count === ys.hand.length && (selfPick?.context as any)?.minCount === 1,
        { count: (selfPick?.context as any)?.count, min: (selfPick?.context as any)?.minCount, hand: ys.hand.length })
    const hmZero = handleRespond(s, ys.playerId, { cardIds: [] } as any)
    check('会盟：明置 0 张被拒绝且询问保留',
        !!hmZero && 'error' in hmZero && !!findPending(s, HUIMENG), { res: hmZero, q: queue(s) })
    handleRespond(s, ys.playerId, { cardIds: ['hm2-s1', 'hm2-s2'] } as any)
    check('会盟：SP袁绍明置多张手牌',
        ['hm2-s1', 'hm2-s2'].every(id => (ys.revealedCardIds ?? []).includes(id)), ys.revealedCardIds)
    const userPick = s.pendingResponseQueue[0]
    check('会盟：电脑使用者也必须自己选明置牌（不是引擎代选）',
        (userPick?.context as any)?.skillId === `${HUIMENG}_user`
        && userPick?.targetGeneralIndex === 1,
        s.pendingResponseQueue.map(q => `${q.type}:${(q.context as any)?.skillId}`))
    handleRespond(s, user.playerId, { cardId: 'hm2-u2' } as any)
    const dodge0 = s.pendingResponseQueue.find(q => q.type === ResponseType.DODGE)
    check('会盟：电脑使用者明置不同花色时不匹配，【杀】仍打原目标',
        dodge0?.targetGeneralIndex === 0, s.pendingResponseQueue.map(q => `${q.type}:${q.targetGeneralIndex}`))
    check('会盟：电脑使用者明置的是它自己选的牌', (user.revealedCardIds ?? []).includes('hm2-u2'), user.revealedCardIds)
}

{
    // ── 会盟：人类使用者明置同花色 → 转移目标 ──
    const s = build(['caocao', 'guojia', 'zhenji'], ['yuanshao_sp', 'huatuo', 'sunquan'], 3405)
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 5
    const ys = s.generals[0]
    const user = s.generals[5]
    const slash = card('hm3-slash', BasicCardName.ATTACK, CardSuit.SPADE, 8)
    user.hand = [slash]
    ys.hand = [card('hm3-s1', BasicCardName.DODGE, CardSuit.SPADE, 5)]
    dispatchCardUse(s, user, slash, 0, [ys])
    handleRespond(s, ys.playerId, { action: 'activate' } as any)
    handleRespond(s, ys.playerId, { cardId: 'hm3-s1' } as any)
    const userPick = s.pendingResponseQueue[0]
    check('会盟：使用者是人类时也要问明置哪张牌',
        (userPick?.context as any)?.skillId === `${HUIMENG}_user`
        && userPick?.targetGeneralIndex === 5,
        (userPick?.context as any)?.skillId)
    handleRespond(s, user.playerId, { cardId: 'hm3-slash' } as any)
    const choice = s.pendingResponseQueue[0]
    check('会盟：花色相同后给出“重铸 / 转移”',
        (choice?.context as any)?.skillId === `${HUIMENG}_choice`, (choice?.context as any)?.skillId)
    handleRespond(s, ys.playerId, { action: 'transfer' } as any)
    const targetAsk = s.pendingResponseQueue[0]
    check('会盟：转移需要选新目标',
        (targetAsk?.context as any)?.skillId === `${HUIMENG}_target`, (targetAsk?.context as any)?.skillId)
    handleRespond(s, ys.playerId, { targetIndex: 4 } as any)
    const dodge2 = s.pendingResponseQueue.find(q => q.type === ResponseType.DODGE)
    check('会盟：转移后【杀】的目标变成新目标', dodge2?.targetGeneralIndex === 4, dodge2?.targetGeneralIndex)
    check('会盟：原目标不再需要出【闪】',
        !s.pendingResponseQueue.some(q => q.type === ResponseType.DODGE && q.targetGeneralIndex === 0),
        s.pendingResponseQueue.map(q => `${q.type}:${q.targetGeneralIndex}`))
}

{
    // ── 会盟：重铸所有明置牌 ──
    const s = build(['caocao', 'guojia', 'zhenji'], ['yuanshao_sp', 'huatuo', 'sunquan'], 3406)
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 5
    const ys = s.generals[0]
    const user = s.generals[5]
    const slash = card('hm4-slash', BasicCardName.ATTACK, CardSuit.SPADE, 9)
    user.hand = [slash]
    ys.hand = [card('hm4-s1', BasicCardName.ATTACK, CardSuit.SPADE, 6)]
    s.deck = [card('hm4-d1', BasicCardName.PEACH, CardSuit.HEART, 1)]
    dispatchCardUse(s, user, slash, 0, [ys])
    handleRespond(s, ys.playerId, { action: 'activate' } as any)
    handleRespond(s, ys.playerId, { cardId: 'hm4-s1' } as any)
    handleRespond(s, user.playerId, { cardId: 'hm4-slash' } as any)
    handleRespond(s, ys.playerId, { action: 'recast' } as any)
    check('会盟：重铸把明置牌置入弃牌堆并摸一张',
        s.discard.some(c => c.id === 'hm4-s1') && ys.hand.some(c => c.id === 'hm4-d1')
        && !ys.revealedCardIds,
        { discard: s.discard.map(c => c.id), hand: ys.hand.map(c => c.id), revealed: ys.revealedCardIds })
    const dodge3 = s.pendingResponseQueue.find(q => q.type === ResponseType.DODGE)
    check('会盟：重铸后这张【杀】仍打原目标', dodge3?.targetGeneralIndex === 0, dodge3?.targetGeneralIndex)
}

{
    // ── 义从：首个可执行项 + 数值累计 ──
    const s = build(['gongsunzan', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3407)
    s.pendingResponseQueue = []
    const gsz = s.generals[3]
    gsz.hand = [
        card('yc-a', BasicCardName.ATTACK, CardSuit.SPADE, 5),
        card('yc-b', BasicCardName.DODGE, CardSuit.CLUB, 6),
        card('yc-c', BasicCardName.DODGE, CardSuit.HEART, 7),
        card('yc-d', BasicCardName.PEACH, CardSuit.DIAMOND, 8),
    ]
    runCardUsedHooks(s, gsz, gsz.hand[0])
    check('义从：0 张明置基本牌不可重铸 → 第2项明置1张',
        (gsz.revealedCardIds ?? []).length === 1 && gsz.yicongB === 2,
        { revealed: gsz.revealedCardIds, b: gsz.yicongB })
    runCardUsedHooks(s, gsz, gsz.hand[1])
    check('义从：明置数值推进到 3（一次明置2张）',
        (gsz.revealedCardIds ?? []).length === 3 && gsz.yicongB === 3,
        { revealed: gsz.revealedCardIds, b: gsz.yicongB })
}

{
    // ── 义从：重铸明置基本牌（数值到位后的第 1 项） ──
    const s = build(['gongsunzan', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3408)
    s.pendingResponseQueue = []
    const gsz = s.generals[3]
    gsz.hand = [
        card('yc2-a', BasicCardName.ATTACK, CardSuit.SPADE, 5),
        card('yc2-b', BasicCardName.ATTACK, CardSuit.CLUB, 6),
        card('yc2-c', BasicCardName.DODGE, CardSuit.HEART, 7),
    ]
    gsz.yicongA = 2
    gsz.revealedCardIds = ['yc2-a', 'yc2-b']
    s.deck = [
        card('yc2-d1', BasicCardName.PEACH, CardSuit.HEART, 1),
        card('yc2-d2', BasicCardName.PEACH, CardSuit.HEART, 2),
    ]
    runCardUsedHooks(s, gsz, gsz.hand[2])
    check('义从：重铸2张明置基本牌后摸2张',
        gsz.hand.length === 3 && s.discard.some(c => c.id === 'yc2-a') && s.discard.some(c => c.id === 'yc2-b'),
        { hand: gsz.hand.map(c => c.id), discard: s.discard.map(c => c.id) })
    check('义从：第1项数值 +1', gsz.yicongA === 3, gsz.yicongA)
    check('义从：重铸掉的牌不再是明置', !gsz.revealedCardIds, gsz.revealedCardIds)
}

{
    // ── 倾鼎：本轮已执行1项 → 多执行一次；已执行另两项 → 取消之 ──
    const s = build(['yuanshu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3409)
    s.pendingResponseQueue = []
    const ysh = s.generals[3]
    ysh.hp = 1
    s.deck = [
        card('qd-1', BasicCardName.PEACH, CardSuit.HEART, 1),
        card('qd-2', BasicCardName.PEACH, CardSuit.HEART, 2),
    ]
    s.turnSerial = 0
    const first = drawForGeneral(s, ysh, 2)
    check('倾鼎：第一项（摸牌）正常执行', first.length === 2, first.map(c => c.id))
    s.turnSerial = 1
    const healed = recoverHp(s, ysh, 1)
    check('倾鼎：已执行1项后回复体力多执行一次', healed === 2 && ysh.hp === 3, { healed, hp: ysh.hp })
    // 下一回合：本回合的“多执行一次”还没用，第三项会被“另两项，取消之”
    s.turnSerial = 2
    const target = s.generals[1]
    const hpBefore = target.hp
    dealDamage(s, ysh, target, 1)
    check('倾鼎：已执行另两项时造成伤害被取消', target.hp === hpBefore,
        { hp: target.hp, before: hpBefore })
}

{
    // ── 倾鼎：本回合限一次用完后，第三项正常执行 → 之后“删除本行” ──
    const s = build(['yuanshu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3410)
    s.pendingResponseQueue = []
    const ysh = s.generals[3]
    ysh.hp = 1
    s.deck = [
        card('qd2-1', BasicCardName.PEACH, CardSuit.HEART, 1),
        card('qd2-2', BasicCardName.PEACH, CardSuit.HEART, 2),
    ]
    drawForGeneral(s, ysh, 2)
    const healed2 = recoverHp(s, ysh, 1)
    check('倾鼎：本轮“多执行一次”只给一次（回复翻倍）', healed2 === 2 && ysh.hp === 3, { healed2, hp: ysh.hp })
    drawForGeneral(s, ysh, 2)
    recoverHp(s, ysh, 1)
    const target = s.generals[1]
    // 本回合的“多执行一次”已经在回复时用完：第三项正常执行，并把三项凑齐
    const hp1 = target.hp
    dealDamage(s, ysh, target, 1)
    check('倾鼎：限一次耗尽后第三项正常执行（不取消）', target.hp === hp1 - 1,
        { hp: target.hp, before: hp1 })
    check('倾鼎：第三项记入本轮已执行', (ysh.qingdingItems ?? []).length === 3, ysh.qingdingItems)
    const hp2 = target.hp
    dealDamage(s, ysh, target, 1)
    check('倾鼎：三项齐后“删除本行”并多执行一次', target.hp === hp2 - 2 && ysh.qingdingDeleted === true,
        { hp: target.hp, before: hp2, deleted: ysh.qingdingDeleted })
    const hp3 = target.hp
    dealDamage(s, ysh, target, 1)
    check('倾鼎：删除本行之后一直是多执行一次', target.hp === hp3 - 2, target.hp)
}

{
    // ── 明置：牌离手后不再算明置 ──
    const s = build(['yuanshao_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3411)
    s.pendingResponseQueue = []
    const ys = s.generals[3]
    const c1 = card('rv-1', BasicCardName.PEACH, CardSuit.HEART, 4)
    ys.hp = 1
    ys.hand = [c1]
    ys.revealedCardIds = ['rv-1']
    dispatchCardUse(s, ys, c1, 0, [ys])
    check('明置：牌离手后 revealedCardIds 不再包含它',
        !(ys.revealedCardIds ?? []).includes('rv-1'),
        ys.revealedCardIds)
}

finishChecks('SP袁绍 / 公孙瓒 / 袁术检查')











