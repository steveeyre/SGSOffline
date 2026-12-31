/**
 * 新武将检查：唐周（泄机）。
 */
import { BasicCardName, CardSuit, ResponseType, SkillType, SkillTrigger } from 'sgsoffline-shared'
import { handleRespond } from '../../src/engine/game-actions'
import { buildMatch as build, card, check, finishChecks, queue } from '../harness'
import { pendingCtx } from '../../src/engine/pending-context'
import { BRAWL_POOL_IDS, getGeneralById } from '../../src/engine/generals'
import {
    ASK_XIEJI_REVEAL, ASK_XIEJI_SLASH, TANGZHOU_XIEJI, initTangzhouSkills, maybeTangzhouXieji,
} from '../../src/engine/game-actions/tangzhou-skills'

// 单元断言直接检查 pending/额外回合排队，不让响应处理器继续推进整段回合
initTangzhouSkills({ advanceTurnGuarded: () => {} })

const idxOf = (s: any, id: string) => s.generals.findIndex((g: any) => g.generalId === id)
const pt = (s: any, id: string, type?: ResponseType) =>
    s.pendingResponseQueue.find((p: any) => pendingCtx(p).skillId === id && (!type || p.type === type))

function fresh(seed: number): any {
    const s: any = build(['tang_zhou', 'caocao', 'guojia'], ['sunce', 'zhouyu', 'zhangliao'], seed)
    s.pendingResponseQueue = []
    s.turnSerial = 8000 + seed
    s.actionPhaseSerial = 0
    s.deck = Array.from({ length: 20 }, (_, i) => card(`tz-deck-${seed}-${i}`, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    return s
}

console.log('[唐周 数据]')
{
    const def = getGeneralById('tang_zhou')!
    check('唐周 4体力、群、男性、含锁定技泄机',
        def.maxHp === 4 && def.kingdom === 'qun' && def.gender === 'male'
        && def.skills.some(s => s.id === TANGZHOU_XIEJI && s.name === '泄机'
            && s.type === SkillType.LOCKED && s.trigger === SkillTrigger.ON_TURN_END),
        { maxHp: def.maxHp, skills: def.skills.map(s => [s.id, s.name, s.type, s.trigger]) })
    check('唐周在乱斗池', BRAWL_POOL_IDS.includes('tang_zhou'))
    check('唐周技能 id 固定：泄机', TANGZHOU_XIEJI === 'tangzhou_xieji')
}

console.log('[唐周 泄机：前两个可完全执行项]')
{
    // 1) 四项全可执行：只执行第 1、2 项，停在第 3 项前，不触发额外回合
    const s = fresh(101)
    const tz = s.generals[idxOf(s, 'tang_zhou')]
    const cc = s.generals[idxOf(s, 'caocao')]
    const tzKeep = card('tz-keep', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    const tzDodge = card('tz-dodge', BasicCardName.DODGE, CardSuit.HEART, 2)
    const ccSlash = card('tz-cc-slash', BasicCardName.ATTACK, CardSuit.CLUB, 8)
    const ccDodge = card('tz-cc-dodge', BasicCardName.DODGE, CardSuit.DIAMOND, 3)
    tz.hand = [tzKeep, tzDodge]
    cc.hand = [ccSlash, ccDodge]
    const started = maybeTangzhouXieji(s)
    const revealPending = pt(s, ASK_XIEJI_REVEAL, ResponseType.SKILL_CHOOSE_TARGET)
    check('泄机：四项均可执行时先询问第1项明置另一角色', started === true && !!revealPending, queue(s))
    const ccIdx = idxOf(s, 'caocao')
    handleRespond(s, tz.playerId, { targetIndex: ccIdx } as any)
    const tzRevealed = new Set(tz.revealedCardIds ?? [])
    const ccRevealed = new Set(cc.revealedCardIds ?? [])
    check('泄机：第1项明置自己与目标的所有手牌',
        tz.hand.every((c: any) => tzRevealed.has(c.id)) && cc.hand.every((c: any) => ccRevealed.has(c.id)),
        { tz: tz.revealedCardIds, cc: cc.revealedCardIds })
    check('泄机：第2项弃置全场所有【闪】',
        !s.generals.some((g: any) => g.alive && g.hand.some((c: any) => c.name === BasicCardName.DODGE))
        && s.discard.some((c: any) => c.id === tzDodge.id)
        && s.discard.some((c: any) => c.id === ccDodge.id),
        { discard: s.discard.map((c: any) => c.id), hands: s.generals.map((g: any) => g.hand.map((c: any) => c.id)) })
    check('泄机：执行满两项后停止，不处理第3项且不触发额外回合',
        s.pendingResponseQueue.length === 0
        && s.tangzhouXiejiExtraFor === undefined
        && cc.hand.some((c: any) => c.id === ccSlash.id)
        && !s.log.some((l: any) => String(l.text ?? l).includes('第3项') || String(l.text ?? l).includes('第4项')),
        { pending: queue(s), extra: s.tangzhouXiejiExtraFor, log: s.log.slice(-4) })
    check('泄机：同一回合结束后不会重复触发',
        maybeTangzhouXieji(s) === false && s.pendingResponseQueue.length === 0
        && tz.tangzhouXiejiLastTurn === s.turnSerial,
        { lastTurn: tz.tangzhouXiejiLastTurn, turn: s.turnSerial, pending: queue(s), extra: s.tangzhouXiejiExtraFor })
}

{
    // 2) 全场无暗置手牌（第1项不可执行）→ 执行第2、3项；获得明置杀并对其主人造伤
    const s = fresh(102)
    const tz = s.generals[idxOf(s, 'tang_zhou')]
    const cc = s.generals[idxOf(s, 'caocao')]
    const tzDodge = card('tz2-dodge', BasicCardName.DODGE, CardSuit.HEART, 4)
    const ccDodge = card('tz2-cc-dodge', BasicCardName.DODGE, CardSuit.DIAMOND, 5)
    const ccSlash = card('tz2-cc-slash', BasicCardName.ATTACK, CardSuit.SPADE, 9)
    tz.hand = [tzDodge]
    tz.revealedCardIds = [tzDodge.id]
    cc.hand = [ccDodge, ccSlash]
    cc.revealedCardIds = [ccDodge.id, ccSlash.id]
    for (const g of s.generals) {
        if (g === tz || g === cc) continue
        g.hand = []
    }
    const started = maybeTangzhouXieji(s)
    const slashPending = pt(s, ASK_XIEJI_SLASH, ResponseType.SKILL_ACTIVATE_CONFIRM)
    check('泄机：第1项无暗置手牌时跳过，依次执行第2项并询问第3项',
        started === true && !!slashPending
        && !s.log.some((l: any) => String(l.text ?? l).includes('第1项'))
        && s.log.some((l: any) => String(l.text ?? l).includes('第2项')),
        { pending: queue(s), log: s.log.slice(-4) })
    const hpBefore = cc.hp
    handleRespond(s, tz.playerId, { action: `gain|${idxOf(s, 'caocao')}|${ccSlash.id}` } as any)
    check('泄机：第3项获得明置【杀】并对其所有者造成1点伤害',
        tz.hand.some((c: any) => c.id === ccSlash.id)
        && !cc.hand.some((c: any) => c.id === ccSlash.id)
        && cc.hp === hpBefore - 1
        && s.tangzhouXiejiExtraFor === undefined,
        { tzHand: tz.hand.map((c: any) => c.id), ccHp: cc.hp, log: s.log.slice(-5) })
}

{
    // 3) 第1项可执行而第2/3项不可执行 → 第1项 + 第4项，排队额外回合
    const s = fresh(103)
    const tz = s.generals[idxOf(s, 'tang_zhou')]
    const cc = s.generals[idxOf(s, 'caocao')]
    const tzPeach = card('tz3-peach', BasicCardName.PEACH, CardSuit.HEART, 6)
    const ccAnaleptic = card('tz3-ana', BasicCardName.WINE, CardSuit.SPADE, 7)
    tz.hand = [tzPeach]
    cc.hand = [ccAnaleptic]
    for (const g of s.generals) {
        if (g === tz || g === cc) continue
        g.hand = []
    }
    check('泄机：第1项询问前其他角色均无可明置手牌也允许单独明置自己',
        maybeTangzhouXieji(s) === true && !!pt(s, ASK_XIEJI_REVEAL, ResponseType.SKILL_CHOOSE_TARGET), queue(s))
    handleRespond(s, tz.playerId, { targetIndex: idxOf(s, 'caocao') } as any)
    check('泄机：第1、4项为前两个可执行项时排队额外回合',
        s.tangzhouXiejiExtraFor === idxOf(s, 'tang_zhou')
        && tz.hand.every((c: any) => (tz.revealedCardIds ?? []).includes(c.id))
        && cc.hand.every((c: any) => (cc.revealedCardIds ?? []).includes(c.id))
        && s.log.some((l: any) => String(l.text ?? l).includes('第4项')),
        { extra: s.tangzhouXiejiExtraFor, tz: tz.revealedCardIds, cc: cc.revealedCardIds, log: s.log.slice(-4) })
}

{
    // 4) 只有第4项可执行（全场无暗置手牌、无闪、无明置杀）→ 也单独执行第4项
    const s = fresh(104)
    const tz = s.generals[idxOf(s, 'tang_zhou')]
    for (const g of s.generals) { g.hand = []; g.revealedCardIds = undefined }
    const started = maybeTangzhouXieji(s)
    check('泄机：仅第4项可执行时仍执行额外回合',
        started === false && s.pendingResponseQueue.length === 0
        && s.tangzhouXiejiExtraFor === idxOf(s, 'tang_zhou')
        && s.log.some((l: any) => String(l.text ?? l).includes('第4项')),
        { started, pending: queue(s), extra: s.tangzhouXiejiExtraFor, log: s.log.slice(-3) })
}

{
    // 5) 自己的明置【杀】只能弃置（不能获得自己的牌），并对自身造成1点伤害；第2项先执行使总项数停在2
    const s = fresh(105)
    const tz = s.generals[idxOf(s, 'tang_zhou')]
    const cc = s.generals[idxOf(s, 'caocao')]
    const ownSlash = card('tz5-own-slash', BasicCardName.ATTACK, CardSuit.HEART, 10)
    const ccDodge = card('tz5-cc-dodge', BasicCardName.DODGE, CardSuit.CLUB, 2)
    tz.hand = [ownSlash]
    tz.revealedCardIds = [ownSlash.id]
    cc.hand = [ccDodge]
    cc.revealedCardIds = [ccDodge.id]
    for (const g of s.generals) {
        g.hand = g === tz ? tz.hand : g === cc ? cc.hand : []
        if (g !== tz && g !== cc) g.revealedCardIds = undefined
    }
    maybeTangzhouXieji(s)
    const slashPending = pt(s, ASK_XIEJI_SLASH, ResponseType.SKILL_ACTIVATE_CONFIRM)
    const opts = ((slashPending ? pendingCtx(slashPending).options : []) as Array<{ action: string; label: string }>) ?? []
    check('泄机：第3项自己的明置【杀】只提供弃置选项',
        !!slashPending && opts.length === 1 && opts[0].action === `discard|${idxOf(s, 'tang_zhou')}|${ownSlash.id}`,
        { pending: queue(s), opts })
    const hpBefore = tz.hp
    handleRespond(s, tz.playerId, { action: `discard|${idxOf(s, 'tang_zhou')}|${ownSlash.id}` } as any)
    check('泄机：第3项弃置自己的明置【杀】并对自己造成1点伤害',
        tz.hp === hpBefore - 1
        && s.discard.some((c: any) => c.id === ownSlash.id)
        && s.tangzhouXiejiExtraFor === undefined,
        { hp: tz.hp, log: s.log.slice(-4) })
}

finishChecks('唐周')

