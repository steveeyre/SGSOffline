/**
 * 界王基（奇制 / 进趋）检查：npm run check --workspace=client
 *
 * 奇制是“使用牌指定目标后”的双向弃置；进趋依赖“谁弃置了什么”的归属统计，
 * 归属由 syncWangjiJieDiscardOwners 用手牌 + 装备区快照差集补到 Card 上。
 */
import { BasicCardName, CardCategory, CardSuit, ResponseType, TrickCardName } from 'sgsoffline-shared'
import { handleRespond, handleUseCard } from '../../src/engine/game-actions'
import {
    maybeWangjiJieJinquEnd, syncWangjiJieDiscardOwners,
} from '../../src/engine/game-actions/wangji-jie-skills'
import { pendingCtx } from '../../src/engine/pending-context'
import { markCentralCard } from '../../src/engine/game-actions/base'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { BRAWL_POOL_IDS } from '../../src/engine/generals'
import { buildMatch as build, card, check, findPending, finishChecks } from '../harness'

console.log('[界王基：奇制 / 进趋]')

const deckOf = (n: number, tag = 'wj') => Array.from({ length: n }, (_, i) =>
    card(`${tag}${i}`, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 2))

// ── ①：奇制在指定目标后询问，候选是非目标的其他角色
{
    const s: any = build(['wangji_jie'], ['caocao', 'liubei'])
    const wj = s.generals[2]
    s.deck = deckOf(20)
    s.turnSerial = 1
    const slash = card('wj_slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    wj.hand = [slash, card('wj1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s.generals[1].hand = [card('lb1', BasicCardName.DODGE, CardSuit.HEART, 3)]

    const use: any = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'wj_slash', targetIndices: [1] } as any)
    check('奇制：使用【杀】被接受', !use?.error, use?.error)
    const ask = findPending(s, 'wangji_jie_qizhi')
    check('奇制：指定目标后询问', !!ask,
        s.pendingResponseQueue.map((p: any) => pendingCtx(p).skillId))
    const cands = pendingCtx(ask!).wangji_qizhi_jieCandidates as number[]
    check('奇制：候选排除目标与使用者', !cands.includes(1) && !cands.includes(2), cands)
}

// ── ②：确认后双方依次弃置一张牌，然后各摸一张牌
{
    const s: any = build(['wangji_jie'], ['caocao', 'liubei'])
    const wj = s.generals[2]
    s.deck = deckOf(20)
    s.turnSerial = 1
    wj.hand = [
        card('wj_slash2', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('wj2', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    s.generals[0].hand = [card('cc1', BasicCardName.DODGE, CardSuit.CLUB, 4)]
    s.generals[1].hand = [card('lb2', BasicCardName.DODGE, CardSuit.HEART, 3)]
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'wj_slash2', targetIndices: [1] } as any)
    check('奇制：先询问是否发动', !!findPending(s, 'wangji_jie_qizhi'),
        s.pendingResponseQueue.map((p: any) => pendingCtx(p).skillId))
    check('奇制：旧版奇制不重复询问', !findPending(s, 'wangji_qizhi'),
        s.pendingResponseQueue.map((p: any) => pendingCtx(p).skillId))

    const ccBefore = s.generals[0].hand.length
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', targetIndex: 0 } as any)
    check('奇制：发起者选牌阶段', !!findPending(s, 'wangji_jie_qizhi_pick'),
        s.pendingResponseQueue.map((p: any) => pendingCtx(p).skillId))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['wj2'] } as any)
    const opp = findPending(s, 'wangji_jie_qizhi_opp')
    check('奇制：轮到搭档弃牌', !!opp, s.pendingResponseQueue.map((p: any) => pendingCtx(p).skillId))
    handleRespond(s, AI_PLAYER_ID, { cardIds: ['cc1'] } as any)
    check('奇制：搭档弃置后双方各摸一张',
        s.generals[0].hand.length === ccBefore - 1 + 1, s.generals[0].hand.length)
    check('奇制：弃置的牌进入弃牌堆',
        s.discard.some((c: any) => c.id === 'wj2') && s.discard.some((c: any) => c.id === 'cc1'),
        s.discard.map((c: any) => c.id))
}

// ── ③：弃置归属：手牌 → 弃牌堆的牌记下弃置者
{
    const s: any = build(['wangji_jie'], ['caocao', 'liubei'])
    s.turnSerial = 5
    s.generals[0].hand = [card('cc_disc', BasicCardName.DODGE, CardSuit.CLUB, 4)]
    syncWangjiJieDiscardOwners(s)
    const moved = s.generals[0].hand.pop()
    moved.discardTurn = 5
    s.discard.push(moved)
    markCentralCard(s, moved)
    syncWangjiJieDiscardOwners(s)
    check('进趋：本回合弃置的牌记下弃置者', moved.discardedByIndex === 0, moved.discardedByIndex)
}

// ── ④：进趋：本回合弃置过非伤害牌的角色成为候选，摸牌分支生效
{
    const s: any = build(['wangji_jie'], ['caocao', 'liubei'])
    const wj = s.generals[2]
    s.turnSerial = 7
    s.roundState = { roundNumber: 1, firstMover: 'warm', currentActionStep: 3 }
    s.deck = deckOf(20)
    wj.hand = []
    const nonDamage = card('nd1', BasicCardName.DODGE, CardSuit.HEART, 5)
    nonDamage.discardTurn = 7
    nonDamage.discardedByIndex = 0
    const damage = card('dm1', BasicCardName.ATTACK, CardSuit.SPADE, 6)
    damage.discardTurn = 7
    damage.discardedByIndex = 1
    s.discard = [nonDamage, damage]
    markCentralCard(s, nonDamage)
    markCentralCard(s, damage)

    maybeWangjiJieJinquEnd(s, wj)
    const ask = findPending(s, 'wangji_jie_jinqu')
    check('进趋：结束阶段询问', !!ask, s.pendingResponseQueue.map((p: any) => pendingCtx(p).skillId))
    const opts = (pendingCtx(ask!).options ?? []).map((o: any) => o.action)
    check('进趋：给出使用 / 摸牌两项', opts.includes('use') && opts.includes('draw'), opts)
    const cands = pendingCtx(ask!).wangji_jinqu_candidates as number[]
    check('进趋：只有弃置过非伤害牌的角色可选', cands.includes(0) && !cands.includes(1), cands)

    const before = wj.hand.length
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'draw' } as any)
    check('进趋：摸牌分支摸伤害牌数张', wj.hand.length === before + 1, wj.hand.length)
}

// ── ⑤：进趋使用分支：把弃牌堆里的伤害牌用向目标
{
    const s: any = build(['wangji_jie'], ['caocao', 'liubei'])
    const wj = s.generals[2]
    s.turnSerial = 9
    s.deck = deckOf(20)
    wj.hand = []
    const nonDamage = card('nd2', BasicCardName.DODGE, CardSuit.HEART, 5)
    nonDamage.discardTurn = 9
    nonDamage.discardedByIndex = 0
    const damage = card('dm2', BasicCardName.ATTACK, CardSuit.SPADE, 6)
    damage.discardTurn = 9
    damage.discardedByIndex = 1
    s.discard = [nonDamage, damage]
    markCentralCard(s, nonDamage)
    markCentralCard(s, damage)
    s.generals[0].hand = [card('dodge_x', BasicCardName.DODGE, CardSuit.HEART, 9)]

    maybeWangjiJieJinquEnd(s, wj)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'use' } as any)
    const pick = findPending(s, 'wangji_jie_jinqu_target')
    check('进趋：使用分支先选目标', !!pick,
        s.pendingResponseQueue.map((p: any) => pendingCtx(p).skillId))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    check('进趋：伤害牌离开弃牌堆', !s.discard.some((c: any) => c.id === 'dm2'),
        s.discard.map((c: any) => c.id))
    check('进趋：产生【杀】的结算询问',
        s.pendingResponseQueue.length > 0, s.pendingResponseQueue.length)
}

// ── ⑥：名将在乱斗池
{
    check('界王基在乱斗池', BRAWL_POOL_IDS.includes('wangji_jie'))
}

finishChecks('界王基·奇制/进趋')
