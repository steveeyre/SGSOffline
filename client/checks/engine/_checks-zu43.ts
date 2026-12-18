/**
 * 乱斗池第四十三批（2026-12-18）：神庞统（鸾锁 / 凤燎 / 鹍浴）、乐就（催进）。
 */
import {
    BasicCardName, Card, CardCategory, CardSuit, ResponseType, TrickCardName, TurnPhase,
} from 'sgsoffline-shared'
import { BRAWL_POOL_IDS, getGeneralById } from '../../src/engine/generals'
import { discardRandomHandCardOf, handleRespond, handleUseCard, negateWindowTimeout } from '../../src/engine/game-actions'
import { handleDiscard } from '../../src/engine/turn-discard-phase'
import { cardUseInfo } from '../../src/engine/legal-actions'
import { dealDamage } from '../../src/engine/game-actions/damage'
import {
    changeMaxHp, luansuoSuitActive, syncLuansuoReleasedSuits,
} from '../../src/engine/game-actions/base'
import {
    maybePangtongShenFengliao, maybePangtongShenLuansuoTurnStart, notifyLejiuCuijinNullified,
    resolvePangtongShenKunyu,
} from '../../src/engine/game-actions/brawl-batch43-skills'
import { buildMatch as build, card, check, findPending, finishChecks } from '../harness'

function basic(id: string, name: any = BasicCardName.PEACH, suit: CardSuit = CardSuit.HEART): any {
    return card(id, name, suit, 3, CardCategory.BASIC)
}
function slash(id: string, suit: CardSuit = CardSuit.SPADE, name: any = BasicCardName.ATTACK): any {
    return card(id, name, suit, 7, CardCategory.BASIC)
}
function duel(id: string, suit: CardSuit = CardSuit.SPADE): any {
    return card(id, TrickCardName.DUEL, suit, 7, CardCategory.TRICK, { trickType: 'instant' })
}
function dodge(id: string, suit: CardSuit = CardSuit.HEART): any {
    return basic(id, BasicCardName.DODGE, suit)
}
function deckCards(n: number, prefix = 'deck'): Card[] {
    return Array.from({ length: n }, (_, i) => basic(`${prefix}-${i}`, BasicCardName.PEACH, CardSuit.DIAMOND) as Card)
}
function setup(stateGenerals: any, seed: number): any {
    const s = stateGenerals
    s.turnSerial = 1
    s.roundSerial = 1
    s.turnPhase = TurnPhase.ACTION
    s.attackUsedThisTurn = 0
    s.slashUsedThisTurn = 0
    s.deck = deckCards(80)
    return s
}
function declineDodge(state: any): void {
    for (let guard = 0; guard < 10 && state.negateWindow; guard++) negateWindowTimeout(state)
    for (let guard = 0; guard < 20 && state.pendingResponseQueue.length > 0; guard++) {
        const p = state.pendingResponseQueue[0]
        if (p.type === ResponseType.DODGE) {
            const g = state.generals[p.targetGeneralIndex ?? 0]
            handleRespond(state, g?.playerId ?? '', { action: 'decline' } as any)
            continue
        }
        break
    }
}

// ── 定义 / 乱斗池 ──
{
    const pt = getGeneralById('pangtong_shen')
    check('神庞统：定义为1体力且技能为鸾锁/凤燎/鹍浴', !!pt && pt.name === '神庞统' && pt.maxHp === 1
        && pt.skills.map(s => `${s.id}:${s.name}`).join(',') === 'pangtong_shen_luansuo:鸾锁,pangtong_shen_fengliao:凤燎,pangtong_shen_kunyu:鹍浴',
    pt?.skills.map(s => `${s.id}:${s.name}`))
    check('神庞统：已在乱斗池', BRAWL_POOL_IDS.includes('pangtong_shen'))
    const lj = getGeneralById('yuejiu')
    check('乐就：定义为4体力且技能为催进', !!lj && lj.name === '乐就' && lj.maxHp === 4
        && lj.skills.map(s => `${s.id}:${s.name}`).join(',') === 'lejiu_cuijin:催进', lj?.skills.map(s => `${s.id}:${s.name}`))
    check('乐就：已在乱斗池', BRAWL_POOL_IDS.includes('yuejiu'))
    check('神庞统：技能 id 字面量为鸾锁/凤燎/鹍浴', getGeneralById('pangtong_shen')!.skills.map(s => s.id).join(',')
        === ['pangtong_shen_luansuo', 'pangtong_shen_fengliao', 'pangtong_shen_kunyu'].join(','))
    check('乐就：技能 id 字面量为催进', getGeneralById('yuejiu')!.skills.map(s => s.id).join(',') === 'lejiu_cuijin')
}

// ── 神庞统：鸾锁 ──
{
    const s = setup(build(['pangtong_shen', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 4301), 4301)
    const pt = s.generals[3]
    const sun = s.generals[4]
    s.activeGeneralIndex = 4
    maybePangtongShenLuansuoTurnStart(s, pt)
    check('鸾锁：回合开始记录本回合生效', pt.luanSuoActiveTurn === 1 && (pt.luanSuoReleasedSuits ?? []).length === 0,
        { turn: pt.luanSuoActiveTurn, released: pt.luanSuoReleasedSuits })
    sun.hand = [basic('ls-heart', BasicCardName.PEACH, CardSuit.HEART)] as never
    const info = cardUseInfo(s, sun.playerId, 'ls-heart')
    check('鸾锁：手牌视为【铁索连环】可选全场目标', info.usable && info.targets.includes(0) && info.targets.includes(3) && info.targets.length === 6,
        info)
    handleUseCard(s, sun.playerId, { cardId: 'ls-heart', targetIndices: [0, 3] } as any)
    for (let i = 0; i < 6 && s.negateWindow; i++) negateWindowTimeout(s)
    check('鸾锁：视为【铁索连环】使用并横置目标', s.generals[0].chained === true && s.generals[3].chained === true,
        { pt: s.generals[3].chained, zf: s.generals[0].chained, log: s.log.slice(-3).map((x: any) => x.text ?? x) })
    syncLuansuoReleasedSuits(s)
    check('鸾锁：同花色牌进入弃牌堆后该花色不再视为铁索连环', luansuoSuitActive(s, CardSuit.HEART) === false
        && luansuoSuitActive(s, CardSuit.SPADE) === true,
    { released: pt.luanSuoReleasedSuits, heart: luansuoSuitActive(s, CardSuit.HEART), spade: luansuoSuitActive(s, CardSuit.SPADE) })
}
{
    const s = setup(build(['pangtong_shen', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 4302), 4302)
    const pt = s.generals[3]
    const sun = s.generals[4]
    s.activeGeneralIndex = 4
    maybePangtongShenLuansuoTurnStart(s, pt)
    sun.hand = [
        basic('ld-1', BasicCardName.PEACH, CardSuit.HEART), basic('ld-2', BasicCardName.PEACH, CardSuit.HEART),
        basic('ld-3', BasicCardName.PEACH, CardSuit.HEART), basic('ld-4', BasicCardName.PEACH, CardSuit.HEART),
        basic('ld-5', BasicCardName.PEACH, CardSuit.HEART),
    ] as never
    s.turnPhase = TurnPhase.DISCARD
    check('鸾锁：随机弃置手牌也被阻止', discardRandomHandCardOf(s, s.generals[0], sun) === undefined)
    handleDiscard(s, sun.playerId, ['ld-1', 'ld-2'])
    check('鸾锁：不能弃置手牌，弃牌阶段无法弃牌', sun.hand.length === 5, sun.hand.length)
}

// ── 神庞统：凤燎 ──
{
    const s = setup(build(['pangtong_shen', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 4303), 4303)
    const pt = s.generals[3]
    const target = s.generals[4]
    s.activeGeneralIndex = 3
    pt.hand = [slash('fl-s')] as never
    target.hand = [] as never
    const h0 = target.hand.length
    handleUseCard(s, pt.playerId, { cardId: 'fl-s', targetIndices: [4] } as any)
    declineDodge(s)
    check('凤燎：阳令唯一目标摸一张牌并翻转为阴', target.hand.length === h0 + 1 && pt.pangtongShenFengliaoYang === false && target.hp === 3,
        { hand: target.hand.length, yang: pt.pangtongShenFengliaoYang, hp: target.hp })
    // 阴：直接以转换后状态触发，对唯一目标造成1点火焰伤害
    const hpBefore = target.hp
    pt.pangtongShenFengliaoYang = false
    maybePangtongShenFengliao(s, pt, duel('fl-d'), [target])
    check('凤燎：阴对唯一目标造成1点火焰伤害并翻转为阳', target.hp === hpBefore - 1 && pt.pangtongShenFengliaoYang === true,
        { hp: target.hp, before: hpBefore, yang: pt.pangtongShenFengliaoYang })
}

// ── 神庞统：鹍浴 ──
{
    const s = setup(build(['pangtong_shen', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 4304), 4304)
    const pt = s.generals[3]
    changeMaxHp(s, pt, 2)
    check('鹍浴：体力上限始终为1', pt.maxHp === 1, pt.maxHp)
    s.deck.unshift(slash('ky-fire', CardSuit.HEART, BasicCardName.FIRE_SLASH) as any)
    pt.hp = 1
    dealDamage(s, s.generals[0], pt, 1)
    const ask = s.pendingResponseQueue.find((p: any) => p.type === ResponseType.PEACH_SAVE_ASK)
    check('鹍浴：濒死求桃时进入询问', !!ask)
    if (ask) handleRespond(s, s.generals[ask.targetGeneralIndex].playerId, { action: 'skip_all' } as any)
    check('鹍浴：求桃结束未脱离濒死则移出火属性伤害牌并回复至1', pt.alive && pt.hp === 1
        && !s.deck.some((c: any) => c.id === 'ky-fire') && !s.discard.some((c: any) => c.id === 'ky-fire')
        && s.log.some((l: any) => String(l.text ?? '').includes('鹍浴')),
    { alive: pt.alive, hp: pt.hp, log: s.log.slice(-3).map((x: any) => x.text ?? x) })
    pt.hp = 0
    const ok = resolvePangtongShenKunyu(s, pt)
    check('鹍浴：无火属性伤害牌时仍将体力调整至1', ok && pt.hp === 1, pt.hp)
}

// ── 乐就：催进 ──
{
    const s = setup(build(['yuejiu', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 4305), 4305)
    const lj = s.generals[3]
    const user = s.generals[4]
    const victim = s.generals[5]
    s.activeGeneralIndex = 4
    lj.hand = [basic('cj-cost')] as never
    user.hand = [slash('cj-s')] as never
    victim.hand = [] as never
    victim.hp = 4
    handleUseCard(s, user.playerId, { cardId: 'cj-s', targetIndices: [5] } as any)
    check('催进：攻击范围内的角色使用【杀】时询问', !!findPending(s, 'lejiu_cuijin'),
        s.pendingResponseQueue.map((p: any) => (p.context as any)?.skillId))
    handleRespond(s, lj.playerId, { action: 'confirm' } as any)
    check('催进：确认后选择弃置一张牌', !!findPending(s, 'lejiu_cuijin_pick'),
        s.pendingResponseQueue.map((p: any) => (p.context as any)?.skillId))
    handleRespond(s, lj.playerId, { cardIds: ['cj-cost'] } as any)
    declineDodge(s)
    check('催进：弃置一张牌令此牌伤害+1', victim.hp === 2 && lj.hand.length === 0 && s.discard.some((c: any) => c.id === 'cj-cost'),
        { hp: victim.hp, hand: lj.hand.length, discard: s.discard.map((c: any) => c.id) })
}
{
    const s = setup(build(['yuejiu', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 4306), 4306)
    const lj = s.generals[3]
    const user = s.generals[4]
    const victim = s.generals[5]
    s.activeGeneralIndex = 4
    lj.hand = [basic('cj2-cost')] as never
    user.hand = [slash('cj2-s')] as never
    victim.hand = [dodge('cj2-d')] as never
    victim.hp = 4
    handleUseCard(s, user.playerId, { cardId: 'cj2-s', targetIndices: [5] } as any)
    handleRespond(s, lj.playerId, { action: 'confirm' } as any)
    handleRespond(s, lj.playerId, { cardIds: ['cj2-cost'] } as any)
    const dodgePending = s.pendingResponseQueue.find((p: any) => p.type === ResponseType.DODGE)
    check('催进：加伤后的【杀】进入【闪】询问', !!dodgePending)
    if (dodgePending) handleRespond(s, victim.playerId, { cardId: 'cj2-d' } as any)
    check('催进：【杀】被【闪】抵消后摸两张并对使用者造成1点伤害',
        lj.hand.length === 2 && user.hp === 3 && victim.hp === 4,
        { ljHand: lj.hand.length, userHp: user.hp, victimHp: victim.hp, log: s.log.slice(-4).map((x: any) => x.text ?? x) })
}
{
    // 每名目标限一次：重复通知同一目标只结算一次
    const s = setup(build(['yuejiu', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 4307), 4307)
    const lj = s.generals[3]
    const user = s.generals[4]
    lj.lejiuCuijinMarks = [{ cardId: 'cj3-s', userIndex: 4, targetIndices: [5], penalized: [] }]
    lj.hand = [] as never
    user.hp = 4
    notifyLejiuCuijinNullified(s, 'cj3-s', 5)
    notifyLejiuCuijinNullified(s, 'cj3-s', 5)
    check('催进：每名目标限一次（被无效/抵消补偿不重复）', lj.hand.length === 2 && user.hp === 3,
        { hand: lj.hand.length, userHp: user.hp })
}

finishChecks('乱斗池第四十三批全部通过')
