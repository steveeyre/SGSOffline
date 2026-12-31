/**
 * 新武将检查：司马徽（荐才 / 隐士，以及荐才授予的基版【火计】【连环】）。
 */
import { BasicCardName, CardCategory, CardSuit, ResponseType, SkillType, TrickCardName, TrickType, TurnPhase } from 'sgsoffline-shared'
import { dealDamage, handleRespond, handleUseSkill } from '../../src/engine/game-actions'
import { buildMatch as build, card, check, finishChecks, queue } from '../harness'
import { pendingCtx } from '../../src/engine/pending-context'
import { BRAWL_POOL_IDS, getGeneralById } from '../../src/engine/generals'
import { hasSkill } from '../../src/engine/game-actions/base'
import {
    SIMA_HUI_HUOJI, SIMA_HUI_JIANCAI, SIMA_HUI_LIANHUAN, SIMA_HUI_YINSHI, SIMA_HUI_YINSHI_DISTRIBUTE,
    triggerSimaHuiJiancaiGameStart,
} from '../../src/engine/game-actions/sima-hui-skills'

const idxOf = (s: any, id: string) => s.generals.findIndex((g: any) => g.generalId === id)
const pt = (s: any, id: string, type?: ResponseType) =>
    s.pendingResponseQueue.find((p: any) => pendingCtx(p).skillId === id && (!type || p.type === type))

function fresh(seed: number, phase = TurnPhase.ACTION): any {
    const s: any = build(['sima_hui', 'sunce', 'zhouyu'], ['caocao', 'guojia', 'zhangliao'], seed)
    s.pendingResponseQueue = []
    s.turnSerial = 5000 + seed
    s.actionPhaseSerial = 0
    s.turnPhase = phase
    const oIdx = idxOf(s, 'sima_hui')
    s.activeGeneralIndex = oIdx
    s.activePlayerFaction = s.generals[oIdx].faction
    s.deck = Array.from({ length: 40 }, (_, i) => card(`sima-hui-${seed}-${i}`, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    return s
}

console.log('[司马徽 数据]')
{
    const def = getGeneralById('sima_hui')!
    check('司马徽 3体力、群、男性，含荐才/隐士',
        def.maxHp === 3 && def.kingdom === 'qun' && def.gender === 'male'
        && def.skills.some(s => s.id === SIMA_HUI_JIANCAI && s.name === '荐才')
        && def.skills.some(s => s.id === SIMA_HUI_YINSHI && s.name === '隐士' && s.type === SkillType.LOCKED),
        { maxHp: def.maxHp, skills: def.skills.map(s => [s.id, s.type]) })
    check('司马徽在乱斗池', BRAWL_POOL_IDS.includes('sima_hui'))
    check('荐才/隐士 skill_id 字面量登记对齐',
        def.skills.some(s => s.id === 'sima_hui_jiancai')
        && def.skills.some(s => s.id === 'sima_hui_yinshi')
        && SIMA_HUI_JIANCAI === 'sima_hui_jiancai' && SIMA_HUI_YINSHI === 'sima_hui_yinshi')
    check('荐才授予技能定义存在且为主动技',
        !!def.grantedSkills?.some(s => s.id === SIMA_HUI_HUOJI && s.name === '火计' && s.type === SkillType.ACTIVE)
        && !!def.grantedSkills?.some(s => s.id === SIMA_HUI_LIANHUAN && s.name === '连环' && s.type === SkillType.ACTIVE))
}

console.log('[荐才：游戏开始时依次令一名角色获得火计（一回合限2次）与连环（一回合限2次）]')
{
    const s = fresh(9601, TurnPhase.TURN_START)
    const owner = s.generals[idxOf(s, 'sima_hui')]
    const first = s.generals[idxOf(s, 'sunce')]
    const second = s.generals[idxOf(s, 'zhouyu')]
    triggerSimaHuiJiancaiGameStart(s)
    check('荐才：开局弹出选择火计目标的询问',
        !!pt(s, SIMA_HUI_JIANCAI, ResponseType.SKILL_CHOOSE_TARGET)
        && Number(pendingCtx(pt(s, SIMA_HUI_JIANCAI)).sima_hui_jiancai_stage) === 1, queue(s))
    const r1 = handleRespond(s, owner.playerId, { targetIndex: s.generals.indexOf(first) } as any)
    check('荐才：火计目标获得火计并继续询问连环目标',
        !(r1 && 'error' in r1) && hasSkill(first, SIMA_HUI_HUOJI)
        && !!pt(s, SIMA_HUI_JIANCAI, ResponseType.SKILL_CHOOSE_TARGET)
        && Number(pendingCtx(pt(s, SIMA_HUI_JIANCAI)).sima_hui_jiancai_stage) === 2,
        { acquired: first.acquiredSkills, queue: queue(s) })
    const r2 = handleRespond(s, owner.playerId, { targetIndex: s.generals.indexOf(second) } as any)
    check('荐才：连环目标获得连环且流程结束',
        !(r2 && 'error' in r2) && hasSkill(second, SIMA_HUI_LIANHUAN)
        && !pt(s, SIMA_HUI_JIANCAI, ResponseType.SKILL_CHOOSE_TARGET),
        { acquired2: second.acquiredSkills, queue: queue(s) })
    triggerSimaHuiJiancaiGameStart(s)
    check('荐才：开局钩子重复调用不重复询问', !pt(s, SIMA_HUI_JIANCAI, ResponseType.SKILL_CHOOSE_TARGET))
    // 可把两个技能给予同一名角色
    const s2 = fresh(9602, TurnPhase.TURN_START)
    const o2 = s2.generals[idxOf(s2, 'sima_hui')]
    const same = s2.generals[idxOf(s2, 'sunce')]
    triggerSimaHuiJiancaiGameStart(s2)
    handleRespond(s2, o2.playerId, { targetIndex: s2.generals.indexOf(same) } as any)
    handleRespond(s2, o2.playerId, { targetIndex: s2.generals.indexOf(same) } as any)
    check('荐才：同一名角色可依次获得火计与连环',
        hasSkill(same, SIMA_HUI_HUOJI) && hasSkill(same, SIMA_HUI_LIANHUAN))
}

console.log('[火计 / 连环：基础主动技每回合限2次与重铸]')
{
    const s = fresh(9603)
    const owner = s.generals[idxOf(s, 'sima_hui')]
    owner.acquiredSkills = [...owner.acquiredSkills, SIMA_HUI_HUOJI, SIMA_HUI_LIANHUAN]
    const target = s.generals[idxOf(s, 'caocao')]
    target.hand = [card('hj-target', BasicCardName.DODGE, CardSuit.HEART, 2)]
    const red = card('hj-red', BasicCardName.PEACH, CardSuit.HEART, 3)
    owner.hand = [red]
    owner.skillUseCountsThisTurn = { [SIMA_HUI_HUOJI]: 2 }
    const hErr = handleUseSkill(s, owner.playerId, { skillId: SIMA_HUI_HUOJI, targetIndices: [s.generals.indexOf(target)], cardIds: [red.id] } as any)
    check('荐才：火计一回合使用2次后第3次被拒', !!hErr && 'error' in hErr, hErr)

    // 连环重铸2次后第3次被拒
    const s2 = fresh(9604)
    const o2 = s2.generals[idxOf(s2, 'sima_hui')]
    o2.acquiredSkills = [...o2.acquiredSkills, SIMA_HUI_LIANHUAN]
    const c1 = card('lh-1', BasicCardName.DODGE, CardSuit.CLUB, 2)
    const c2 = card('lh-2', BasicCardName.DODGE, CardSuit.CLUB, 3)
    const c3 = card('lh-3', BasicCardName.DODGE, CardSuit.CLUB, 4)
    o2.hand = [c1, c2, c3]
    const deckBefore = s2.deck.length
    const l1 = handleUseSkill(s2, o2.playerId, { skillId: SIMA_HUI_LIANHUAN, cardIds: [c1.id] } as any)
    const l2 = handleUseSkill(s2, o2.playerId, { skillId: SIMA_HUI_LIANHUAN, cardIds: [c2.id] } as any)
    const l3 = handleUseSkill(s2, o2.playerId, { skillId: SIMA_HUI_LIANHUAN, cardIds: [c3.id] } as any)
    check('荐才：连环无目标确认按重铸结算，前两次成功、第三次被拒',
        !(l1 instanceof Object && 'error' in l1) && !(l2 instanceof Object && 'error' in l2)
        && !!l3 && 'error' in l3 && o2.hand.some((c: any) => c.id === c3.id)
        && s2.deck.length === deckBefore - 2,
        { l1, l2, l3, hand: o2.hand.map((c: any) => c.id), deck: s2.deck.length, counts: o2.skillUseCountsThisTurn })
}

console.log('[隐士②：防止属性伤害与锦囊牌伤害，拥有火计和连环后不再防止]')
{
    const s = fresh(9605, TurnPhase.TURN_START)
    const owner = s.generals[idxOf(s, 'sima_hui')]
    const enemy = s.generals[idxOf(s, 'caocao')]
    owner.hp = 3
    dealDamage(s, enemy, owner, 1, undefined, { nature: 'fire' } as any)
    check('隐士②：未拥有火计/连环时防止属性伤害', owner.hp === 3, { hp: owner.hp })
    const trick = card('trick-dmg', TrickCardName.FIRE_ATTACK, CardSuit.HEART, 5)
    trick.category = CardCategory.TRICK
    trick.trickType = TrickType.INSTANT
    s.discard.push(trick)
    dealDamage(s, enemy, owner, 1, trick.id, { nature: 'normal' } as any)
    check('隐士②：未拥有火计/连环时防止锦囊牌伤害', owner.hp === 3, { hp: owner.hp })
    const slash = card('slash-dmg', BasicCardName.ATTACK, CardSuit.SPADE, 6)
    s.discard.push(slash)
    dealDamage(s, enemy, owner, 1, slash.id, { nature: 'normal' } as any)
    check('隐士②：普通【杀】伤害不防止', owner.hp === 2, { hp: owner.hp })
    owner.acquiredSkills = [...owner.acquiredSkills, SIMA_HUI_HUOJI, SIMA_HUI_LIANHUAN]
    dealDamage(s, enemy, owner, 1, undefined, { nature: 'thunder' } as any)
    check('隐士②：同时拥有火计和连环后不再防止属性伤害', owner.hp === 1, { hp: owner.hp })
}

console.log('[隐士①：连环属性伤害起点观看牌堆顶X张并分配给任意角色]')
{
    const s = fresh(9606, TurnPhase.TURN_START)
    const owner = s.generals[idxOf(s, 'sima_hui')]
    const target = s.generals[idxOf(s, 'sunce')]
    const extra = s.generals[idxOf(s, 'zhouyu')]
    const enemy = s.generals[idxOf(s, 'caocao')]
    target.hp = 4
    extra.hp = 3
    target.chained = true
    extra.chained = true
    const x = s.generals.filter((g: any) => g.alive && g.chained).length
    const top: string[] = s.deck.slice(-x).map((c: any) => c.id).reverse()
    dealDamage(s, enemy, target, 1, undefined, { nature: 'fire' } as any)
    const ask = pt(s, SIMA_HUI_YINSHI, ResponseType.SKILL_ACTIVATE_CONFIRM)
    check('隐士①：连环属性伤害起点弹出观看分配询问',
        !!ask && Number(pendingCtx(ask).sima_hui_yinshi_x) === x, { x, queue: queue(s) })
    handleRespond(s, owner.playerId, { action: 'confirm' } as any)
    const dist = pt(s, SIMA_HUI_YINSHI_DISTRIBUTE, ResponseType.SKILL_ACTIVATE_CONFIRM)
    const distOpts = dist ? ((pendingCtx(dist)?.options as string[] | undefined) ?? []) : []
    check('隐士①：确认后进入逐张分配询问', !!dist && distOpts.length > 0, queue(s))
    handleRespond(s, owner.playerId, { action: `to_${s.generals.indexOf(owner)}` } as any)
    handleRespond(s, owner.playerId, { action: `to_${s.generals.indexOf(extra)}` } as any)
    const gotOwner = top.slice(0, Math.min(top.length, 1)).every(id => owner.hand.some((c: any) => c.id === id))
    const gotExtra = top.slice(1).every(id => extra.hand.some((c: any) => c.id === id))
    check('隐士①：牌堆顶X张按选择分配给对应角色', gotOwner && gotExtra,
        { top, ownerHand: owner.hand.map((c: any) => c.id), extraHand: extra.hand.map((c: any) => c.id) })
}

finishChecks('新增司马徽（荐才/隐士）')
