/**
 * 技能实现：陈武（原 SP袁绍） / 公孙瓒 / 袁术。
 *
 * 断言目标：每条技能至少一条「修复前会失败」的行为断言，而不是只查文本。
 * 运行：node scripts/run-engine-checks.mjs checks/engine/_checks-chenwu.ts
 */
import { BasicCardName, CardCategory, CardSuit, TrickCardName, TrickType, type Card } from 'sgsoffline-shared'
import { card, check, buildMatch as build, finishChecks } from '../harness'
import { BRAWL_POOL_IDS, getGeneralById } from '../../src/engine/generals'
import { dealDamage, dispatchCardUse } from '../../src/engine/game-actions'
import { drawForGeneral } from '../../src/engine/game-actions/damage'
import { recoverHp, slashQuota, virtualCardRegistry } from '../../src/engine/game-actions/base'
import { runCardUsedHooks } from '../../src/engine/game-actions/card-used-hooks'
import { QINGDING, YILIE, YICONG } from '../../src/engine/game-actions/yuanshao-sp-skills'

console.log('[陈武 / 公孙瓒 / 袁术]')

{
    const cw = getGeneralById('chenwu')
    check('陈武登记为 4 血吴势力男性', !!cw && cw.maxHp === 4 && cw.kingdom === 'wu' && cw.gender === 'male',
        cw && `${cw.maxHp}/${cw.kingdom}/${cw.gender}`)
    check('陈武原生技能只有毅烈',
        !!cw && cw.skills.length === 1 && cw.skills[0].id === YILIE && cw.skills[0].name === '毅烈'
            && YILIE === 'chenwu_yilie',
        cw?.skills.map(s => `${s.id}/${s.name}`))
    check('旧 SP袁绍 定义与会盟/雄望已删除', !getGeneralById('yuanshao_sp') && !cw?.skills.some(s => s.name === '会盟' || s.name === '雄望'))
    const gsz = getGeneralById('gongsunzan')
    check('公孙瓒登记为 4 血群势力男性', !!gsz && gsz.maxHp === 4 && gsz.kingdom === 'qun' && gsz.gender === 'male',
        gsz && `${gsz.maxHp}/${gsz.kingdom}/${gsz.gender}`)
    check('公孙瓒原生技能为义从', !!gsz && gsz.skills.some(s => s.id === YICONG), gsz?.skills.map(s => s.id))
    const ysh = getGeneralById('yuanshu')
    check('袁术登记为 3 血群势力男性', !!ysh && ysh.maxHp === 3 && ysh.kingdom === 'qun' && ysh.gender === 'male',
        ysh && `${ysh.maxHp}/${ysh.kingdom}/${ysh.gender}`)
    check('袁术原生技能为倾鼎', !!ysh && ysh.skills.some(s => s.id === QINGDING), ysh?.skills.map(s => s.id))
    check('三名武将都在乱斗池',
        ['chenwu', 'gongsunzan', 'yuanshu'].every(id => BRAWL_POOL_IDS.includes(id)))
}

{
    // ── 毅烈：使用基本牌与摸两张牌的次数相同 ⇒ 【杀】无次数限制 ──
    const s = build(['caocao', 'guojia', 'zhenji'], ['chenwu', 'huatuo', 'sunquan'], 3401)
    const cw = s.generals[0]
    check('毅烈：0 == 0 时即放开【杀】次数', slashQuota(s, cw) >= 99, slashQuota(s, cw))
    cw.xiongwangBasic = 1
    check('毅烈：计数不相等时【杀】回到 1 次', slashQuota(s, cw) === 1, slashQuota(s, cw))
    cw.xiongwangDrawTwo = 1
    check('毅烈：重新相等后再次放开', slashQuota(s, cw) >= 99, slashQuota(s, cw))
}

{
    // ── 毅烈：锦囊视为【无中生有】 ──
    const s = build(['caocao', 'guojia', 'zhenji'], ['chenwu', 'huatuo', 'sunquan'], 3402)
    s.pendingResponseQueue = []
    const cw = s.generals[0]
    s.deck = [
        card('xw-d1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('xw-d2', BasicCardName.DODGE, CardSuit.CLUB, 9),
    ]
    const duel = card('xw-duel', TrickCardName.DUEL, CardSuit.SPADE, 6, CardCategory.TRICK, { trickType: TrickType.INSTANT })
    cw.hand = [duel]
    dispatchCardUse(s, cw, duel, 0, [s.generals[3]])
    check('毅烈：锦囊被当作【无中生有】使用（原牌进弃牌堆）',
        s.discard.some(c => c.id === 'xw-duel'), s.discard.map(c => c.id))
    check('毅烈：确实按【无中生有】结算（日志可见）',
        s.log.some((x: any) => String(x.text).includes('无中生有')), s.log.map((x: any) => x.text))
    const virtual = [...virtualCardRegistry.values()].find(c => c.name === TrickCardName.DRAW_TWO)
    check('毅烈：虚拟牌是【无中生有】', !!virtual && virtual.virtual === true, virtual?.name)
    const drawn = drawForGeneral(s, cw, 2)
    if (drawn.length > 0) cw.hand.push(...drawn)
    check('毅烈：摸两张牌计入次数', (cw.xiongwangDrawTwo ?? 0) === 1, cw.xiongwangDrawTwo)
}

{
    // ── 毅烈：延时锦囊与视为使用的锦囊牌同样视为【无中生有】 ──
    const s = build(['caocao', 'guojia', 'zhenji'], ['chenwu', 'huatuo', 'sunquan'], 3404)
    s.pendingResponseQueue = []
    const cw = s.generals[0]
    s.deck = [
        card('xw2-d1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('xw2-d2', BasicCardName.DODGE, CardSuit.CLUB, 9),
        card('xw2-d3', BasicCardName.ATTACK, CardSuit.SPADE, 4),
        card('xw2-d4', BasicCardName.PEACH, CardSuit.DIAMOND, 6),
    ]
    const lebu = card('xw-lebu', TrickCardName.LIGHTNING, CardSuit.SPADE, 1, CardCategory.TRICK, { trickType: TrickType.DELAYED })
    cw.hand = [lebu]
    dispatchCardUse(s, cw, lebu, 0, [cw])
    check('毅烈：延时锦囊也被当作【无中生有】（原牌进弃牌堆、未置入判定区）',
        s.discard.some(c => c.id === 'xw-lebu') && !s.generals.some(g => (g.judgeZone ?? []).some(c => c.id === 'xw-lebu')),
        s.discard.map(c => c.id))

    const vTrick: Card = {
        id: 'xw-vtrick', suit: CardSuit.CLUB, value: 7, category: CardCategory.TRICK,
        name: TrickCardName.DISMANTLE, trickType: TrickType.INSTANT, virtual: true,
    }
    virtualCardRegistry.set(vTrick.id, vTrick)
    const handBefore = cw.hand.length
    const beforeVirt = [...virtualCardRegistry.keys()].length
    dispatchCardUse(s, cw, vTrick, -1, [s.generals[3]])
    check('毅烈：视为使用的锦囊牌也被当作【无中生有】使用',
        [...virtualCardRegistry.values()].slice(beforeVirt - 1).some(c => c.virtual && c.name === TrickCardName.DRAW_TWO)
            || s.log.some((x: any) => String(x.text).includes('视为【无中生有】')),
        s.log.slice(-5).map((x: any) => x.text))
    check('毅烈：视为锦囊转化不消耗额外手牌', cw.hand.length === handBefore, `${handBefore}->${cw.hand.length}`)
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

finishChecks('陈武 / 公孙瓒 / 袁术检查')
