/**
 * SP陈宫（狭策）检查：npm run check --workspace=client
 *
 * 狭策：准备阶段令一名角色于其下个出牌阶段仅能使用一张手牌，且该牌额外结算两次。
 * 这里验证「准备阶段询问 → 选人 → 目标回合开始时装上限制 → 出牌阶段只能出一张手牌
 * → 这一张牌额外结算两次」。
 */
import { BasicCardName, CardCategory, CardSuit, TrickCardName, TurnPhase } from 'sgsoffline-shared'
import { handleRespond, handleUseCard } from '../../src/engine/game-actions'
import {
    chengongSpMangfuTurnEnd, maybeChengongSpMangfu,
} from '../../src/engine/game-actions/chengong-sp-skills'
import { runTurnStart } from '../../src/engine/turn-manager'
import { pendingCtx } from '../../src/engine/pending-context'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks } from '../harness'

console.log('[SP陈宫：狭策]')

const deckOf = (n: number, tag: string) => Array.from({ length: n }, (_, i) =>
    card(`${tag}${i}`, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))

// ── 准备阶段：询问 + 选人
{
    const s: any = build(['chengong_sp'], ['caocao', 'liubei'])
    const cg = s.generals[2]
    s.activeGeneralIndex = 2
    s.turnPhase = TurnPhase.TURN_START
    s.turnSerial = 6
    s.deck = deckOf(12, 'pp')
    runTurnStart(s)
    const ask = findPending(s, 'chengong_sp_xiace')
    check('狭策：准备阶段询问', !!ask, s.log.slice(-3))
    const cands = (pendingCtx(ask).candidateIndices as number[]) ?? []
    check('狭策：候选是任意存活角色（含自己）',
        cands.length === 3 && cands.includes(2), cands)

    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 2 } as any)
    check('狭策：选自己后本回合立即生效',
        cg.xiaceTurn === s.turnSerial && cg.xiaceAwait !== true,
        `${cg.xiaceTurn}/${s.turnSerial}/${cg.xiaceAwait}`)
}

// ── 不发动也能正常继续
{
    const s: any = build(['chengong_sp'], ['caocao', 'liubei'])
    const cg = s.generals[2]
    s.activeGeneralIndex = 2
    s.turnPhase = TurnPhase.TURN_START
    s.turnSerial = 7
    s.deck = deckOf(12, 'dq')
    runTurnStart(s)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('狭策：不发动时不挂标记',
        !findPending(s, 'chengong_sp_xiace') && cg.xiaceAwait !== true,
        `${cg.xiaceAwait}/${s.pendingResponseQueue.length}`)
}

// ── 目标回合开始时装上限制
{
    const s: any = build(['caocao'], ['liubei', 'chengong_sp'])
    const cc = s.generals[2]
    cc.xiaceAwait = true
    s.activeGeneralIndex = 2
    s.turnPhase = TurnPhase.TURN_START
    s.turnSerial = 8
    s.deck = deckOf(12, 'tx')
    runTurnStart(s)
    check('狭策：目标下个回合开始时装上限制',
        cc.xiaceTurn === s.turnSerial && cc.xiaceAwait === false,
        `${cc.xiaceTurn}/${s.turnSerial}/${cc.xiaceAwait}`)
    check('狭策：装上时清空已用牌记录', cc.xiaceCardId === undefined, cc.xiaceCardId)
}

// ── 出牌阶段：只能用一张手牌
{
    const s: any = build(['chengong_sp'], ['caocao', 'liubei'])
    const cg = s.generals[2]
    s.turnSerial = 3
    cg.xiaceTurn = s.turnSerial
    cg.hand = [
        card('sl1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('wz1', TrickCardName.DRAW_TWO, CardSuit.HEART, 4, CardCategory.TRICK),
    ]
    s.deck = deckOf(20, 'ck')
    s.activeGeneralIndex = 2
    s.turnPhase = TurnPhase.ACTION
    const first = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'sl1', targetIndices: [0] } as any)
    check('狭策：第一张手牌可以正常使用', !(first && 'error' in first), first)
    const second = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'wz1', targetIndices: [2] } as any)
    check('狭策：第二张手牌被挡下',
        !!(second && 'error' in second && String(second.error).includes('狭策')), second)
}

// ── 额外结算两次（用【桃】看回复量：1 → 4，即额外两次）
{
    const s: any = build(['chengong_sp'], ['caocao', 'liubei'])
    const cg = s.generals[2]
    s.turnSerial = 3
    cg.xiaceTurn = s.turnSerial
    cg.maxHp = 5
    cg.hp = 1
    cg.hand = [card('pch1', BasicCardName.PEACH, CardSuit.HEART, 5)]
    s.deck = deckOf(20, 'wz')
    s.activeGeneralIndex = 2
    s.turnPhase = TurnPhase.ACTION
    const res = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'pch1', targetIndices: [] } as any)
    check('狭策：唯一那张牌可以正常使用', !(res && 'error' in res), res)
    check('狭策：这张牌额外结算两次（1 → 4 血）', cg.hp === 4, cg.hp)
}

// ── 未命中的牌不额外结算；酒没有可重复的结算
{
    const s: any = build(['chengong_sp'], ['caocao', 'liubei'])
    const cg = s.generals[2]
    s.turnSerial = 3
    cg.xiaceTurn = s.turnSerial
    cg.hand = [
        card('jl1', BasicCardName.WINE, CardSuit.SPADE, 3),
        card('sl2', BasicCardName.ATTACK, CardSuit.CLUB, 8),
    ]
    s.deck = deckOf(20, 'jl')
    s.activeGeneralIndex = 2
    s.turnPhase = TurnPhase.ACTION
    const res = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'jl1', targetIndices: [] } as any)
    check('狭策：酒可以正常使用', !(res && 'error' in res), res)
    const blocked = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'sl2', targetIndices: [0] } as any)
    check('狭策：酒占掉了本阶段唯一的一次用牌',
        !!(blocked && 'error' in blocked && String(blocked.error).includes('狭策')), blocked)
}

// ── 杀的三次结算：目标三次都闪不掉就是 3 点伤害
{
    const s: any = build(['chengong_sp'], ['caocao', 'liubei'])
    const cg = s.generals[2]
    const cc = s.generals[0]
    s.turnSerial = 3
    cg.xiaceTurn = s.turnSerial
    cg.hand = [card('sl3', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.activeGeneralIndex = 2
    s.turnPhase = TurnPhase.ACTION
    const hpBefore = cc.hp
    const res = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'sl3', targetIndices: [0] } as any)
    check('狭策：杀可以正常使用', !(res && 'error' in res), res)
    const dodges = s.pendingResponseQueue.filter((p: any) => p.type === 'dodge').length
    check('狭策：杀额外结算两次（共 3 次闪的询问）', dodges === 3, dodges)
    // 闪的询问与曹操自己的技能询问都指向 AI 方：闪给空响应（不出闪），技能一律放弃
    let guard = 0
    while (s.pendingResponseQueue.length > 0 && guard < 16) {
        const head = s.pendingResponseQueue[0]
        const payload = head.type === 'dodge' ? {} : { action: 'decline' }
        handleRespond(s, AI_PLAYER_ID, payload as any)
        guard += 1
    }
    check('狭策：三次结算共造成 3 点伤害', cc.hp === hpBefore - 3, `${hpBefore} -> ${cc.hp}`)
}

// ── 莽伏：其他角色准备阶段拿两张手牌，当场布伏，回合结束付体力
{
    const s: any = build(['caocao'], ['chengong_sp', 'liubei'])
    const cg = s.generals[0]
    const cc = s.generals[2]
    cc.hand = [
        card('mf1', BasicCardName.ATTACK, CardSuit.SPADE, 1),
        card('mf2', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('mf3', BasicCardName.PEACH, CardSuit.DIAMOND, 3),
    ]
    s.activeGeneralIndex = 2
    s.turnSerial = 4
    check('莽伏：其他角色准备阶段询问', maybeChengongSpMangfu(s, cc) === true
        && !!findPending(s, 'chengong_sp_mangfu'), s.log.slice(-2))
    const mfAsk = findPending(s, 'chengong_sp_mangfu')
    const mfActions = ((pendingCtx(mfAsk).options as { action: string }[] | undefined) ?? [])
        .map(o => o.action)
    check('莽伏：询问里带 take1 / take2 选项',
        mfActions.includes('take1') && mfActions.includes('take2'), mfActions)

    handleRespond(s, AI_PLAYER_ID, { action: 'take2' } as any)
    check('莽伏：获得至多两张手牌', cg.hand.length === 2 && cc.hand.length === 1,
        `${cg.hand.length}/${cc.hand.length}`)
    check('莽伏：记下发动所在的回合', cg.chengongMangfuTurn === 4, cg.chengongMangfuTurn)
    check('莽伏：接着发动等量次设伏',
        pendingCtx(s.pendingResponseQueue[0]).skillId === 'chengong_sp_shefu',
        pendingCtx(s.pendingResponseQueue[0]).skillId)

    // 两次设伏：各自「确认 + 选牌」
    handleRespond(s, AI_PLAYER_ID, { action: 'confirm' } as any)
    handleRespond(s, AI_PLAYER_ID, { cardIds: [cg.hand[0].id] } as any)
    handleRespond(s, AI_PLAYER_ID, { action: 'confirm' } as any)
    handleRespond(s, AI_PLAYER_ID, { cardIds: [cg.hand[0].id] } as any)
    check('莽伏：两次设伏扣置两张伏兵', (cg.fubing ?? []).length === 2, cg.fubing?.length)

    const hpBefore = cg.hp
    chengongSpMangfuTurnEnd(s)
    check('莽伏：回合结束移去剩余伏兵', (cg.fubing ?? []).length === 0, cg.fubing?.length)
    check('莽伏：按剩余伏兵数失去体力', cg.hp === hpBefore - 2, `${hpBefore} -> ${cg.hp}`)
}
{
    const s: any = build(['caocao'], ['chengong_sp', 'liubei'])
    const cg = s.generals[0]
    const cc = s.generals[2]
    cc.hand = [card('mf4', BasicCardName.ATTACK, CardSuit.SPADE, 4)]
    s.activeGeneralIndex = 2
    s.turnSerial = 5
    maybeChengongSpMangfu(s, cc)
    handleRespond(s, AI_PLAYER_ID, { action: 'decline' } as any)
    check('莽伏：不发动则不获得手牌', cg.hand.length === 0 && cc.hand.length === 1,
        `${cg.hand.length}/${cc.hand.length}`)
}
{
    // 只拿一张：设伏也只发动一次
    const s: any = build(['caocao'], ['chengong_sp', 'liubei'])
    const cg = s.generals[0]
    const cc = s.generals[2]
    cc.hand = [
        card('mf7', BasicCardName.ATTACK, CardSuit.SPADE, 5),
        card('mf8', BasicCardName.DODGE, CardSuit.HEART, 6),
    ]
    s.activeGeneralIndex = 2
    s.turnSerial = 6
    maybeChengongSpMangfu(s, cc)
    handleRespond(s, AI_PLAYER_ID, { action: 'take1' } as any)
    check('莽伏：选一张只获得一张手牌', cg.hand.length === 1 && cc.hand.length === 1,
        `${cg.hand.length}/${cc.hand.length}`)
    const nextShefu = s.pendingResponseQueue[0]
    check('莽伏：选一张只发动一次设伏',
        pendingCtx(nextShefu).skillId === 'chengong_sp_shefu'
        && (pendingCtx(nextShefu).fubingCount as number) === 1,
        `${pendingCtx(nextShefu).skillId}/${pendingCtx(nextShefu).fubingCount}`)
}

// ── 莽伏：走完整条准备阶段链（询问 → 设伏 → 回到判定/摸牌/出牌）
{
    const s: any = build(['caocao'], ['chengong_sp', 'liubei'])
    const cg = s.generals[0]
    const cc = s.generals[2]
    cc.hand = [
        card('mf5', BasicCardName.ATTACK, CardSuit.SPADE, 1),
        card('mf6', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    s.activeGeneralIndex = 2
    s.turnPhase = TurnPhase.TURN_START
    s.turnSerial = 10
    s.deck = deckOf(12, 'mq')
    runTurnStart(s)
    check('莽伏：准备阶段链上询问', !!findPending(s, 'chengong_sp_mangfu'), s.log.slice(-3))

    handleRespond(s, AI_PLAYER_ID, { action: 'take2' } as any)
    for (let i = 0; i < 2; i += 1) {
        handleRespond(s, AI_PLAYER_ID, { action: 'confirm' } as any)
        handleRespond(s, AI_PLAYER_ID, { cardIds: [cg.hand[0].id] } as any)
    }
    check('莽伏：扣置完后准备阶段继续推进（进入出牌阶段）',
        s.turnPhase === TurnPhase.ACTION, s.turnPhase)
}

finishChecks('SP陈宫检查')
