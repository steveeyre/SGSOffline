/**
 * 势魏延 · 壮誓 / 饮战 / 孤厉（第二十八批，2026-12-14）。
 *
 * 覆盖：定义与池成员；壮誓两步询问（弃牌换「无距离+不可响应」、失体力换「不计次数」）；
 * 额度在真正用牌时扣减；饮战体力不大于目标时伤害+1、牌数不大于目标时结算后弃其一张并「乘势」；
 * 孤厉杀人与濒死分别给【狂骨】/【困奋】并失去自身（濒死连【壮誓】一起失去）。
 */
import { BasicCardName, CardSuit, ResponseType, TurnPhase } from 'sgsoffline-shared'
import { handleRespond, handleUseCard } from '../../src/engine/game-actions'
import { dealDamage } from '../../src/engine/game-actions/damage'
import { BRAWL_POOL_IDS, getGeneralById } from '../../src/engine/generals'
import {
    maybeWeiyanGuli,
    maybeWeiyanZhuangshi,
} from '../../src/engine/game-actions/weiyan-shi-skills'
import { buildMatch as build, card, check, finishChecks, queue } from '../harness'

const slash = (id: string, suit: CardSuit = CardSuit.SPADE, value = 8) =>
    card(id, BasicCardName.ATTACK, suit, value)

/** 势魏延在 generals[3]，目标在 generals[0]（座次距离 3） */
const setup = (seed: number) => {
    const s = build(['weiyan_shi', 'huatuo', 'lvmeng_jie'], ['sunquan', 'machao', 'zhangfei'], seed)
    s.pendingResponseQueue = []
    s.turnSerial = 11
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    return { s, wy: s.generals[3], foe: s.generals[0] }
}

// ── ①：定义与池成员 ────────────────────────────────────────
{
    const def = getGeneralById('weiyan_shi')!
    check('势魏延：体力上限4、势力蜀', def?.maxHp === 4 && def?.kingdom === 'shu', `${def?.maxHp}/${def?.kingdom}`)
    check('势魏延：三个技能', def?.skills.map(s => s.id).join(',')
        === 'weiyan_shi_zhuangshi,weiyan_shi_yinzhan,weiyan_shi_guli', def?.skills.map(s => s.id))
    check('势魏延在乱斗池', BRAWL_POOL_IDS.includes('weiyan_shi'))
}

// ── ②：壮誓①弃牌 → 额度、牌进弃牌堆 ────────────────────────
{
    const { s, wy } = setup(9601)
    wy.hand = [slash('zs-a'), slash('zs-b'), slash('zs-c')]
    const discardBefore = s.discard.length
    maybeWeiyanZhuangshi(s, wy)
    const ask = s.pendingResponseQueue[0]
    check('壮誓：出牌阶段开始时询问', ask?.type === ResponseType.SKILL_ACTIVATE_CONFIRM
        && (ask.context as any)?.skillId === 'weiyan_shi_zhuangshi_discard', queue(s))
    handleRespond(s, wy.playerId, { action: 'execute' } as any)
    const pick = s.pendingResponseQueue[0]
    check('壮誓：进自选牌（0张起、不封顶）', pick?.type === ResponseType.SKILL_PICK_CARD
        && (pick.context as any)?.minCount === 0 && (pick.context as any)?.exactCount === false, queue(s))
    handleRespond(s, wy.playerId, { cardIds: ['zs-a', 'zs-b'] } as any)
    check('壮誓：弃牌进弃牌堆', s.discard.length === discardBefore + 2, s.discard.length - discardBefore)
    check('壮誓：得到 2 张「无距离且不可被响应」额度', wy.zhuangshiNoRange === 2, wy.zhuangshiNoRange)
    check('壮誓：弃完直接进第二步询问', (s.pendingResponseQueue[0]?.context as any)?.skillId === 'weiyan_shi_zhuangshi_hp',
        queue(s))
    const hpBefore = wy.hp
    handleRespond(s, wy.playerId, { action: 'lose1' } as any)
    check('壮誓：失去 1 点体力', wy.hp === hpBefore - 1, `${hpBefore}→${wy.hp}`)
    check('壮誓：得到 1 张「不计次数」额度', wy.zhuangshiNoLimit === 1, wy.zhuangshiNoLimit)
}

// ── ③：两项都放弃 → 什么都不变 ─────────────────────────────
{
    const { s, wy } = setup(9602)
    wy.hand = [slash('zs-d'), slash('zs-e')]
    const hp = wy.hp
    maybeWeiyanZhuangshi(s, wy)
    handleRespond(s, wy.playerId, { action: 'decline' } as any)
    check('壮誓：放弃①仍会问②', (s.pendingResponseQueue[0]?.context as any)?.skillId === 'weiyan_shi_zhuangshi_hp',
        queue(s))
    handleRespond(s, wy.playerId, { action: 'lose0' } as any)
    check('壮誓：全放弃后无任何额度',
        !wy.zhuangshiNoRange && !wy.zhuangshiNoLimit, `${wy.zhuangshiNoRange}/${wy.zhuangshiNoLimit}`)
    check('壮誓：全放弃不扣体力与手牌', wy.hp === hp && wy.hand.length === 2, `${wy.hp}/${wy.hand.length}`)
}

// ── ③b：壮誓①「弃置任意张手牌」= 至少 0 张，选 0 张合法 ─────
{
    const { s, wy } = setup(9606)
    wy.hand = [slash('zs-z1'), slash('zs-z2')]
    const hp = wy.hp
    maybeWeiyanZhuangshi(s, wy)
    handleRespond(s, wy.playerId, { action: 'execute' } as any)
    const zero = handleRespond(s, wy.playerId, { cardIds: [] } as any)
    check('壮誓：任意张≥0，选 0 张弃牌合法', zero === undefined, JSON.stringify(zero))
    check('壮誓：选 0 张不弃牌、额度为 0', wy.hand.length === 2 && !wy.zhuangshiNoRange,
        `${wy.hand.length}/${wy.zhuangshiNoRange}`)
    check('壮誓：选 0 张后仍进入第二步询问',
        (s.pendingResponseQueue[0]?.context as any)?.skillId === 'weiyan_shi_zhuangshi_hp', queue(s))
    handleRespond(s, wy.playerId, { action: 'lose0' } as any)
    check('壮誓：选 0 张并放弃②后体力与额度不变', wy.hp === hp && !wy.zhuangshiNoLimit,
        `${wy.hp}/${wy.zhuangshiNoLimit}`)
}

// ── ④：额度生效 —— 超距【杀】能打、不可被响应、额度递减 ─────
{
    const { s, wy, foe } = setup(9603)
    wy.hand = [slash('zs-f')]
    wy.zhuangshiNoRange = 1
    foe.hand = []
    check('壮誓：默认距离 3 超出攻击范围', (s.generals.indexOf(foe) - 3 + 6) % 6 === 3)
    const r = handleUseCard(s, wy.playerId, { cardId: 'zs-f', targetIndices: [0] } as any)
    check('壮誓：有额度时超距【杀】可以用出', !r || !(r as any).error, r)
    check('壮誓：额度用掉后清零', !wy.zhuangshiNoRange, wy.zhuangshiNoRange)
    check('壮誓：这张【杀】被标成不可响应',
        s.discard.some(c => c.id === 'zs-f' && c.unavoidable === true),
        s.discard.map(c => `${c.id}:${c.unavoidable}`))
    const dodgeAsk = s.pendingResponseQueue.find(q => q.type === ResponseType.DODGE)
    check('壮誓：这张【杀】对目标不可被响应',
        (dodgeAsk?.context as any)?.unavoidable === true, queue(s))
    handleRespond(s, foe.playerId, {} as any)
    check('壮誓：目标照常掉血', foe.hp < foe.maxHp,
        foe.hp + ' | queue=' + queue(s) + ' | last=' + String((s.log[s.log.length - 1] as any)?.message ?? ''))
}

// ── ⑤：饮战 —— 体力不大于目标 → 伤害 +1 ────────────────────
{
    const { s, wy, foe } = setup(9604)
    wy.hp = 2
    foe.hp = 4
    foe.hand = []
    const before = foe.hp
    wy.hand = [slash('yz-a')]
    wy.yinzhanCardId = 'yz-a'
    dealDamage(s, wy, foe, 1, 'yz-a', { fromSlash: true } as any)
    check('饮战：体力不大于目标时伤害+1', foe.hp === before - 2, `${before}→${foe.hp}`)
}

// ── ⑥：饮战 —— 牌数不大于目标 → 弃其一张并「乘势」────────────
{
    const { s, wy, foe } = setup(9605)
    wy.hp = 3
    wy.hand = []
    foe.hp = 4
    foe.hand = [slash('yz-b')]
    wy.yinzhanCardId = 'yz-c'
    dealDamage(s, wy, foe, 1, 'yz-c', { fromSlash: true } as any)
    const ask = s.pendingResponseQueue.find(p => (p.context as any)?.skillId === 'weiyan_shi_yinzhan_discard')
    check('饮战：牌数不大于目标时给出弃牌询问', !!ask, queue(s))
    const foeCards = foe.hand.length
    handleRespond(s, wy.playerId, { cardIds: ['yz-b'] } as any)
    check('饮战：目标的手牌被弃置', foe.hand.length === foeCards - 1, `${foeCards}→${foe.hand.length}`)
    check('饮战：乘势回复 1 点体力', wy.hp === 4, wy.hp)
    check('饮战：乘势获得被弃置的牌', wy.hand.some(c => c.id === 'yz-b'), wy.hand.map(c => c.id))
}

// ── ⑥b：饮战 —— 只有牌数成立、体力不成立 → 弃牌但**不**乘势 ──
{
    const { s, wy, foe } = setup(9609)
    wy.hp = 4          // 体力高于目标 → 不满足「体力不大于其」
    foe.hp = 3
    wy.hand = []       // 牌数 0 ≤ 目标的 1 张 → 弃牌条件成立
    foe.hand = [slash('yz-x')]
    wy.yinzhanCardId = 'yz-y'
    dealDamage(s, wy, foe, 1, 'yz-y', { fromSlash: true } as any)
    check('饮战：牌数成立但体力不成立时仍给出弃牌询问',
        !!s.pendingResponseQueue.find(p => (p.context as any)?.skillId === 'weiyan_shi_yinzhan_discard'), queue(s))
    const hpBefore = wy.hp
    handleRespond(s, wy.playerId, { cardIds: ['yz-x'] } as any)
    check('饮战：目标的手牌被弃置', foe.hand.length === 0, foe.hand.map(c => c.id))
    check('饮战：两个条件没同时成立不回复体力（乘势不触发）', wy.hp === hpBefore, `${hpBefore}→${wy.hp}`)
    check('饮战：两个条件没同时成立不获得被弃置的牌', !wy.hand.some(c => c.id === 'yz-x'), wy.hand.map(c => c.id))
}

// ── ⑥c：饮战 —— 询问入队后目标阵亡/无牌 → 结算结束后安静跳过，不拒绝动作 ──
{
    const { s, wy, foe } = setup(9610)
    wy.hp = 3
    wy.hand = []
    foe.hp = 4
    foe.hand = [slash('yz-dead')]
    wy.yinzhanCardId = 'yz-k'
    dealDamage(s, wy, foe, 1, 'yz-k', { fromSlash: true } as any)
    const ask = s.pendingResponseQueue.find(p => (p.context as any)?.skillId === 'weiyan_shi_yinzhan_discard')
    check('饮战：目标阵亡/区域清空后结算结束询问被安静跳过', !!ask && (() => {
        foe.hand = []
        foe.equip = {} as any
        const res = handleRespond(s, wy.playerId, {} as any)
        return (!res || !(res as any).error)
            && !s.pendingResponseQueue.some(p => (p.context as any)?.skillId === 'weiyan_shi_yinzhan_discard')
    })(), queue(s))
}

// ── ⑦：饮战 —— 条件都不满足 → 不加伤也不弃牌 ───────────────
{
    const { s, wy, foe } = setup(9606)
    wy.hp = 4
    wy.hand = [slash('yz-d'), slash('yz-e'), slash('yz-f')]
    foe.hp = 2
    foe.hand = []
    const before = foe.hp
    wy.yinzhanCardId = 'yz-g'
    dealDamage(s, wy, foe, 1, 'yz-g', { fromSlash: true } as any)
    check('饮战：体力高于目标时不加伤', foe.hp === before - 1, `${before}→${foe.hp}`)
    check('饮战：牌数高于目标时不弃牌',
        !s.pendingResponseQueue.some(p => (p.context as any)?.skillId === 'weiyan_shi_yinzhan_discard'), queue(s))
}

// ── ⑧：孤厉 —— 杀死角色 → 狂骨、失去孤厉 ───────────────────
{
    const { s, wy } = setup(9607)
    maybeWeiyanGuli(s, wy, 'kill')
    check('孤厉：杀死角色后获得狂骨', (wy.acquiredSkills ?? []).includes('kuanggu'), wy.acquiredSkills)
    check('孤厉：杀死角色后失去孤厉', (wy.lostSkills ?? []).includes('weiyan_shi_guli'), wy.lostSkills)
    check('孤厉：杀死角色不失去壮誓', !(wy.lostSkills ?? []).includes('weiyan_shi_zhuangshi'), wy.lostSkills)
}

// ── ⑨：孤厉 —— 进入濒死 → 困奋、失去孤厉与壮誓 ─────────────
{
    const { s, wy } = setup(9608)
    maybeWeiyanGuli(s, wy, 'dying')
    check('孤厉：濒死后获得困奋', (wy.acquiredSkills ?? []).includes('kunfen'), wy.acquiredSkills)
    check('孤厉：濒死后失去孤厉与壮誓',
        (wy.lostSkills ?? []).includes('weiyan_shi_guli')
        && (wy.lostSkills ?? []).includes('weiyan_shi_zhuangshi'), wy.lostSkills)
}

finishChecks('势魏延·壮誓/饮战/孤厉')