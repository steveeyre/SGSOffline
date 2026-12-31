/**
 * 新武将检查：庞淯（伏剑 / 感义）与夏侯尚（问锋）。
 */
import { BasicCardName, CardCategory, CardSuit, ResponseType, SkillType, TrickCardName, TrickType, TurnPhase } from 'sgsoffline-shared'
import { handleRespond, handleUseCard, handleUseSkill } from '../../src/engine/game-actions'
import { buildMatch as build, card, check, finishChecks, queue } from '../harness'
import { pendingCtx } from '../../src/engine/pending-context'
import { BRAWL_POOL_IDS, getGeneralById } from '../../src/engine/generals'
import { drawForTurn } from '../../src/engine/turn-phase-flow'
import {
    ASK_WENFENG_DISCARD, ASK_WENFENG_GUESS, PANGYU_FUJIAN, PANGYU_GANYI, XIAHOUSHANG_WENFENG,
} from '../../src/engine/game-actions/pangyu-xiahoushang-skills'

const idxOf = (s: any, id: string) => s.generals.findIndex((g: any) => g.generalId === id)
const pt = (s: any, id: string, type?: ResponseType) =>
    s.pendingResponseQueue.find((p: any) => pendingCtx(p).skillId === id && (!type || p.type === type))

function fresh(ids: string[], others: string[], seed: number, phase = TurnPhase.ACTION): any {
    const s: any = build(ids, others, seed)
    s.pendingResponseQueue = []
    s.turnSerial = 7000 + seed
    s.actionPhaseSerial = 0
    s.turnPhase = phase
    s.deck = Array.from({ length: 30 }, (_, i) => card(`px-${seed}-${i}`, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    return s
}

function setActive(s: any, id: string): any {
    const idx = idxOf(s, id)
    s.activeGeneralIndex = idx
    s.activePlayerFaction = s.generals[idx].faction
    return s.generals[idx]
}

console.log('[庞淯 / 夏侯尚 数据]')
{
    const py = getGeneralById('pang_yu')!
    check('庞淯 3体力、魏、男性，含伏剑/感义',
        py.maxHp === 3 && py.kingdom === 'wei' && py.gender === 'male'
        && py.skills.some(s => s.id === PANGYU_FUJIAN && s.name === '伏剑' && s.type === SkillType.ACTIVE)
        && py.skills.some(s => s.id === PANGYU_GANYI && s.name === '感义' && s.type === SkillType.LOCKED),
        { maxHp: py.maxHp, skills: py.skills.map(s => [s.id, s.type]) })
    check('庞淯在乱斗池', BRAWL_POOL_IDS.includes('pang_yu'))
    const xhs = getGeneralById('xiahou_shang')!
    check('夏侯尚 4体力、魏、男性，含问锋',
        xhs.maxHp === 4 && xhs.kingdom === 'wei' && xhs.gender === 'male'
        && xhs.skills.some(s => s.id === XIAHOUSHANG_WENFENG && s.name === '问锋' && s.type === SkillType.ACTIVE),
        { maxHp: xhs.maxHp, skills: xhs.skills.map(s => [s.id, s.type]) })
    check('夏侯尚在乱斗池', BRAWL_POOL_IDS.includes('xiahou_shang'))
    check('庞淯/夏侯尚技能 id 固定：伏剑、感义、问锋',
        [PANGYU_FUJIAN, PANGYU_GANYI, XIAHOUSHANG_WENFENG].join(',')
        === ['pangyu_fujian', 'pangyu_ganyi', 'xiahoushang_wenfeng'].join(','))
}

console.log('[庞淯 伏剑：最后一张手牌当无中生有]')
{
    const s = fresh(['pang_yu', 'sunce', 'zhouyu'], ['caocao', 'guojia', 'zhangliao'], 9711)
    const owner = setActive(s, 'pang_yu')
    const last = card('fj-last', BasicCardName.DODGE, CardSuit.SPADE, 7)
    owner.hand = [last]
    const deckBefore = s.deck.length
    const res = handleUseSkill(s, owner.playerId, { skillId: PANGYU_FUJIAN } as any)
    check('伏剑：手牌恰好一张时可发动，弃置原牌并直接结算无中生有摸两张牌（不可无懈）',
        !(res instanceof Object && 'error' in res)
        && owner.hand.length === 2
        && s.discard.some((c: any) => c.id === last.id)
        && s.log.some((l: any) => String(l.text ?? l).includes('伏剑') && String(l.text ?? l).includes('无中生有'))
        && s.log.some((l: any) => String(l.text ?? l).includes('不能被响应'))
        && !s.log.some((l: any) => String(l.text ?? l).includes('询问无懈可击')),
        { res, hand: owner.hand.map((c: any) => c.id), discard: s.discard.map((c: any) => c.id), log: s.log.slice(-4) })

    const s2 = fresh(['pang_yu', 'sunce', 'zhouyu'], ['caocao', 'guojia', 'zhangliao'], 9712)
    const o2 = setActive(s2, 'pang_yu')
    o2.hand = [card('fj-a', BasicCardName.DODGE, CardSuit.HEART, 2), card('fj-b', BasicCardName.PEACH, CardSuit.HEART, 3)]
    const err2 = handleUseSkill(s2, o2.playerId, { skillId: PANGYU_FUJIAN } as any)
    check('伏剑：手牌不是恰好一张时被拒绝', !!err2 && 'error' in err2 && o2.hand.length === 2, err2)

    const s3 = fresh(['pang_yu', 'sunce', 'zhouyu'], ['caocao', 'guojia', 'zhangliao'], 9713)
    const o3 = setActive(s3, 'pang_yu')
    o3.hand = []
    const err3 = handleUseSkill(s3, o3.playerId, { skillId: PANGYU_FUJIAN } as any)
    check('伏剑：没有手牌时被拒绝', !!err3 && 'error' in err3, err3)

    // 新效果：庞淯于出牌阶段使用的普通锦囊牌不能被响应（无懈窗口直接跳过）
    const s4 = fresh(['pang_yu', 'sunce', 'zhouyu'], ['caocao', 'guojia', 'zhangliao'], 9715)
    const o4 = setActive(s4, 'pang_yu')
    const trick = card('fj-trick', TrickCardName.DRAW_TWO, CardSuit.HEART, 3, CardCategory.TRICK, { trickType: TrickType.INSTANT })
    o4.hand = [trick]
    const res4 = handleUseCard(s4, o4.playerId, { cardId: trick.id, targetIndices: [idxOf(s4, 'pang_yu')] } as any)
    check('伏剑：出牌阶段使用的普通锦囊牌不能被响应并正常结算',
        !(res4 instanceof Object && 'error' in res4)
        && o4.hand.length === 2
        && !!s4.discard.find((c: any) => c.id === trick.id && c.unavoidable === true)
        && s4.log.some((l: any) => String(l.text ?? l).includes('不能被响应'))
        && !s4.log.some((l: any) => String(l.text ?? l).includes('询问无懈可击')),
        { res4, hand: o4.hand.length, log: s4.log.slice(-4), discard: s4.discard.slice(-3).map((c: any) => [c.id, c.unavoidable]) })
}

console.log('[庞淯 感义：所有角色摸牌阶段改为摸一张，然后上家与下家各摸一张]')
{
    const s = fresh(['pang_yu', 'sunce', 'zhouyu'], ['caocao', 'guojia', 'zhangliao'], 9714, TurnPhase.DRAW)
    const owner = s.generals[idxOf(s, 'pang_yu')]
    const drawer = s.generals[idxOf(s, 'sunce')]
    const prev = s.generals[idxOf(s, 'pang_yu')]
    const next = s.generals[idxOf(s, 'zhouyu')]
    for (const g of s.generals) g.hand = []
    const drawn = drawForTurn(s, drawer, 3)
    check('感义：摸牌阶段改为只摸1张，上家与下家各摸1张',
        drawn.length === 1 && drawer.hand.length === 0
        && prev.hand.length === 1 && next.hand.length === 1
        && s.deck.length === 27
        && s.log.some((l: any) => String(l.text ?? l).includes('感义')),
        { drawn: drawn.length, prev: prev.hand.length, next: next.hand.length, deck: s.deck.length })

    // 自己摸牌阶段同样生效：自己摸1张，上下家各摸1张（庞淯的上家为张辽、下家为孙策）
    const sunce = s.generals[idxOf(s, 'sunce')]
    const zhangliao = s.generals[idxOf(s, 'zhangliao')]
    const beforeOwner = owner.hand.length
    const beforeSunce = sunce.hand.length
    const beforeZhangliao = zhangliao.hand.length
    const drawn2 = drawForTurn(s, owner, 4)
    check('感义：庞淯自己的摸牌阶段也改为摸1张并令上下家各摸1张',
        drawn2.length === 1 && sunce.hand.length === beforeSunce + 1
        && zhangliao.hand.length === beforeZhangliao + 1 && owner.hand.length === beforeOwner,
        { drawn: drawn2.length, sunce: sunce.hand.length, zhangliao: zhangliao.hand.length })
}

console.log('[夏侯尚 问锋：有【杀】时猜“否”的角色成为本阶段【杀】的额外目标]')
{
    const s = fresh(['xiahou_shang', 'sunce', 'zhouyu'], ['caocao', 'guojia', 'zhangliao'], 9721)
    const owner = setActive(s, 'xiahou_shang')
    const slash = card('wf-slash', BasicCardName.ATTACK, CardSuit.SPADE, 8)
    owner.hand = [slash, card('wf-other', BasicCardName.DODGE, CardSuit.HEART, 4)]
    const caocao = s.generals[idxOf(s, 'caocao')]
    const guojia = s.generals[idxOf(s, 'guojia')]
    caocao.hand = [card('wf-cc', BasicCardName.DODGE, CardSuit.DIAMOND, 2)]
    guojia.hand = [card('wf-gj', BasicCardName.DODGE, CardSuit.DIAMOND, 3)]
    const res = handleUseSkill(s, owner.playerId, {
        skillId: XIAHOUSHANG_WENFENG, targetIndices: [idxOf(s, 'caocao'), idxOf(s, 'guojia')],
    } as any)
    check('问锋：发动后逐个向目标弹出猜测询问',
        !(res instanceof Object && 'error' in res)
        && !!pt(s, ASK_WENFENG_GUESS, ResponseType.SKILL_ACTIVATE_CONFIRM)
        && s.pendingResponseQueue.filter((p: any) => pendingCtx(p).skillId === ASK_WENFENG_GUESS).length === 1,
        { res, queue: queue(s) })
    const g1 = handleRespond(s, caocao.playerId, { action: 'no' } as any)
    check('问锋：第一名目标猜“否”后继续询问下一名目标',
        !(g1 instanceof Object && 'error' in g1)
        && s.pendingResponseQueue.filter((p: any) => pendingCtx(p).skillId === ASK_WENFENG_GUESS).length === 1
        && Number(pendingCtx(pt(s, ASK_WENFENG_GUESS)).xiahoushang_wenfeng_index) === 2,
        { g1, queue: queue(s) })
    const handBefore = owner.hand.length
    const g2 = handleRespond(s, guojia.playerId, { action: 'yes' } as any)
    check('问锋：全部猜完展示手牌并记下猜“否”角色，猜错1名摸1张',
        !(g2 instanceof Object && 'error' in g2)
        && owner.hand.length === handBefore + 1
        && (owner.xiahoushangWenfengNoTargets ?? []).includes(idxOf(s, 'caocao'))
        && s.log.some((l: any) => String(l.text ?? l).includes('展示手牌')),
        { g2, hand: owner.hand.length, no: owner.xiahoushangWenfengNoTargets, log: s.log.slice(-4) })

    // 对孙策（相邻，合法原目标）使用【杀】，曹操虽在攻击范围外也应成为额外目标
    const slashIdx = owner.hand.findIndex((c: any) => c.id === slash.id)
    owner.hand[slashIdx] = slash
    const useRes = handleUseCard(s, owner.playerId, {
        cardId: slash.id, targetIndices: [idxOf(s, 'sunce')],
    } as any)
    const used = s.discard.find((c: any) => c.id === slash.id) ?? slash
    check('问锋：本阶段使用【杀】时，猜“否”的曹操强制也成为此【杀】目标',
        !(useRes instanceof Object && 'error' in useRes)
        && Array.isArray(used.resolvedTargetIndices)
        && used.resolvedTargetIndices.includes(idxOf(s, 'caocao'))
        && used.resolvedTargetIndices.includes(idxOf(s, 'sunce'))
        && s.log.some((l: any) => String(l.text ?? l).includes('问锋') && String(l.text ?? l).includes('曹操')),
        { useRes, resolved: used.resolvedTargetIndices, queue: queue(s), log: s.log.slice(-5) })
}

console.log('[夏侯尚 问锋：没有【杀】时弃置猜“是”角色各一张牌并摸猜错数]')
{
    const s = fresh(['xiahou_shang', 'sunce', 'zhouyu'], ['caocao', 'guojia', 'zhangliao'], 9722)
    const owner = setActive(s, 'xiahou_shang')
    owner.hand = [card('wf2-a', BasicCardName.DODGE, CardSuit.HEART, 2), card('wf2-b', BasicCardName.PEACH, CardSuit.HEART, 5)]
    const caocao = s.generals[idxOf(s, 'caocao')]
    const guojia = s.generals[idxOf(s, 'guojia')]
    const ccCard = card('wf2-cc-1', BasicCardName.PEACH, CardSuit.HEART, 6)
    caocao.hand = [ccCard, card('wf2-cc-2', BasicCardName.DODGE, CardSuit.DIAMOND, 7)]
    guojia.hand = [card('wf2-gj-1', BasicCardName.DODGE, CardSuit.CLUB, 8)]
    const res = handleUseSkill(s, owner.playerId, {
        skillId: XIAHOUSHANG_WENFENG, targetIndices: [idxOf(s, 'caocao'), idxOf(s, 'guojia')],
    } as any)
    handleRespond(s, caocao.playerId, { action: 'yes' } as any)
    handleRespond(s, guojia.playerId, { action: 'no' } as any)
    const pick = pt(s, ASK_WENFENG_DISCARD, ResponseType.SKILL_PICK_CARD)
    check('问锋：无【杀】且无人猜错时先弹出弃置猜“是”角色一张牌的人工选牌窗口',
        !(res instanceof Object && 'error' in res) && !!pick
        && caocao.hand.length === 2
        && Array.isArray(pendingCtx(pick).candidateCardIds)
        && (pendingCtx(pick).candidateCardIds as string[]).includes(ccCard.id),
        { res, queue: queue(s), ctx: pick ? pendingCtx(pick) : null })
    const handBefore = owner.hand.length
    const pickRes = handleRespond(s, owner.playerId, { cardIds: [ccCard.id] } as any)
    check('问锋：弃置选定牌后猜错1名摸1张，流程结束',
        !(pickRes instanceof Object && 'error' in pickRes)
        && caocao.hand.length === 1
        && s.discard.some((c: any) => c.id === ccCard.id)
        && owner.hand.length === handBefore + 1
        && !pt(s, ASK_WENFENG_DISCARD, ResponseType.SKILL_PICK_CARD)
        && s.log.some((l: any) => String(l.text ?? l).includes('猜错的角色有1名')),
        { pickRes, hand: owner.hand.length, discard: s.discard.map((c: any) => c.id), queue: queue(s) })

    // 再测两名都猜“是”：先各弃一张，再摸2张
    const s2 = fresh(['xiahou_shang', 'sunce', 'zhouyu'], ['caocao', 'guojia', 'zhangliao'], 9723)
    const o2 = setActive(s2, 'xiahou_shang')
    o2.hand = [card('wf3-a', BasicCardName.DODGE, CardSuit.HEART, 2)]
    const cc2 = s2.generals[idxOf(s2, 'caocao')]
    const gj2 = s2.generals[idxOf(s2, 'guojia')]
    const cc2Card = card('wf3-cc', BasicCardName.PEACH, CardSuit.HEART, 6)
    const gj2Card = card('wf3-gj', BasicCardName.DODGE, CardSuit.CLUB, 8)
    cc2.hand = [cc2Card]
    gj2.hand = [gj2Card]
    handleUseSkill(s2, o2.playerId, {
        skillId: XIAHOUSHANG_WENFENG, targetIndices: [idxOf(s2, 'caocao'), idxOf(s2, 'guojia')],
    } as any)
    handleRespond(s2, cc2.playerId, { action: 'yes' } as any)
    handleRespond(s2, gj2.playerId, { action: 'yes' } as any)
    handleRespond(s2, o2.playerId, { cardIds: [cc2Card.id] } as any)
    handleRespond(s2, o2.playerId, { cardIds: [gj2Card.id] } as any)
    check('问锋：无【杀】时依次弃置所有猜“是”角色各一张牌，再摸猜错数（2张）',
        cc2.hand.length === 0 && gj2.hand.length === 0 && o2.hand.length === 3
        && s2.log.some((l: any) => String(l.text ?? l).includes('猜错的角色有2名')),
        { hand: o2.hand.length, cc: cc2.hand.length, gj: gj2.hand.length, queue: queue(s2), log: s2.log.slice(-4) })

    // 出牌阶段限一次
    const again = handleUseSkill(s2, o2.playerId, {
        skillId: XIAHOUSHANG_WENFENG, targetIndices: [idxOf(s2, 'caocao')],
    } as any)
    check('问锋：同一出牌阶段第二次发动被拒绝', !!again && 'error' in again, again)
}

finishChecks('庞淯 / 夏侯尚')
