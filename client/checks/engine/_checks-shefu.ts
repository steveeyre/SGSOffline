/**
 * 设伏检查：npm run check --workspace=client
 *
 * 两版设伏共用 shefu.ts 的骨架，差异只有三处（见该文件头注释）：
 *   - 程昱：扣【手牌】+ 记录牌名；按牌名匹配；令无效后摸一张牌；伏兵至多 5 张。
 *   - ☆设伏（吕伯奢 / SP陈宫）：扣手牌或装备、不记录牌名；按颜色+类别匹配；
 *     只响应对【手牌】的使用；不摸牌。
 */
import { BasicCardName, CardCategory, CardSuit, ResponseType, TrickCardName } from 'sgsoffline-shared'
import { handleRespond, processAutoExecutePending, triggerShefu } from '../../src/engine/game-actions'
import { shefuNegateOnUse, shefuNegateOnUseWithResume } from '../../src/engine/game-actions/shefu'
import { pendingCtx } from '../../src/engine/pending-context'
import { HUMAN_PLAYER_ID, AI_PLAYER_ID } from '../../src/engine/local-match'
import { toClientView } from '../../src/engine/game-state'
import { buildMatch as build, card, check, findPending, finishChecks } from '../harness'

console.log('[设伏：程昱版 / ☆设伏]')

const deckOf = (n: number, tag: string) => Array.from({ length: n }, (_, i) =>
    card(`${tag}${i}`, BasicCardName.ATTACK, CardSuit.SPADE, (i % 9) + 1))

// ── 程昱①：结束阶段扣置手牌并记录牌名
{
    const s: any = build(['chengyu'], ['caocao', 'liubei'])
    const cy = s.generals[2]
    cy.hand = [card('cy1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    triggerShefu(s, cy)
    const ask = findPending(s, 'chengyu_shefu')
    check('程昱：结束阶段询问扣置伏兵', !!ask, s.log.slice(-2))
    check('程昱：先选要记录的牌名', (pendingCtx(ask).options ?? []).length === 16,
        (pendingCtx(ask).options ?? []).length)

    handleRespond(s, HUMAN_PLAYER_ID, { action: 'attack' } as any)
    const pick = s.pendingResponseQueue[0]
    check('程昱：选完牌名再扣置一张手牌',
        pendingCtx(pick).skillId === 'chengyu_shefu' && pick.type === ResponseType.SKILL_PICK_CARD,
        currentQueue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['cy1'] } as any)
    check('程昱：伏兵记录的是牌名', cy.fubing?.length === 1 && cy.fubing[0].name === 'attack',
        cy.fubing)
    check('程昱：扣置后手牌减少', cy.hand.length === 0, cy.hand.length)
    const ownerLog = toClientView(s, HUMAN_PLAYER_ID).log.map(e => e.text).join('\n')
    const otherLog = toClientView(s, AI_PLAYER_ID).log.map(e => e.text).join('\n')
    check('程昱：设伏扣置牌与牌名只对程昱可见', ownerLog.includes('记录牌名') && !otherLog.includes('记录牌名'),
        { ownerLog: ownerLog.slice(-80), otherLog: otherLog.slice(-80) })
}

// ── 程昱②：按牌名令此牌无效，并摸一张牌
{
    const s: any = build(['chengyu'], ['caocao', 'liubei'])
    const cy = s.generals[2]
    cy.hand = []
    cy.fubing = [{ card: card('fb1', BasicCardName.DODGE, CardSuit.HEART, 2), name: 'attack' }]
    s.deck = deckOf(4, 'd')
    const user = s.generals[0]
    const slash = card('u1', BasicCardName.ATTACK, CardSuit.CLUB, 7)
    user.hand = [slash]

    s.activeGeneralIndex = 2
    check('设伏：自己的回合内不响应', shefuNegateOnUse(s, user, slash, {} as any) === false)
    s.activeGeneralIndex = 1
    check('程昱：同名牌可响应', shefuNegateOnUse(s, user, slash, {} as any) === true)
    check('程昱：询问 id 带 negate 后缀', !!findPending(s, 'chengyu_shefu_negate'), currentQueue(s))

    const handBefore = cy.hand.length
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('程昱：移去伏兵', (cy.fubing ?? []).length === 0, cy.fubing)
    check('程昱：令此牌无效并摸一张牌', cy.hand.length === handBefore + 1, cy.hand.length)
    check('程昱：被无效的牌进入弃牌堆', s.discard.some((c: any) => c.id === 'u1'),
        s.discard.map((c: any) => c.id))
}

// ── 程昱②：牌名不同不响应
{
    const s: any = build(['chengyu'], ['caocao', 'liubei'])
    const cy = s.generals[2]
    cy.fubing = [{ card: card('fb2', BasicCardName.DODGE, CardSuit.HEART, 2), name: 'dodge' }]
    s.activeGeneralIndex = 1
    const user = s.generals[0]
    const slash = card('u2', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    user.hand = [slash]
    check('程昱：牌名不同不响应', shefuNegateOnUse(s, user, slash, {} as any) === false)
}

// ── ☆设伏①：扣置任意一张牌（含装备），不记录牌名
{
    const s: any = build(['lvboshe'], ['caocao', 'liubei'])
    const lb = s.generals[2]
    lb.hand = [card('eq1', 'zhuge_crossbow', CardSuit.CLUB, 1, CardCategory.EQUIPMENT)]
    triggerShefu(s, lb)
    const ask = findPending(s, 'lvboshe_shefu')
    check('☆设伏：结束阶段询问扣置', !!ask, s.log.slice(-2))
    check('☆设伏：不需要先选牌名', (pendingCtx(ask).options ?? []).length === 0,
        pendingCtx(ask).options)

    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('☆设伏：确认后直接选一张牌',
        pendingCtx(s.pendingResponseQueue[0]).skillId === 'lvboshe_shefu', currentQueue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['eq1'] } as any)
    check('☆设伏：可以扣置装备牌', lb.fubing?.length === 1 && lb.fubing[0].card.id === 'eq1',
        lb.fubing)
    check('☆设伏：不记录牌名', lb.fubing?.[0]?.name === '', lb.fubing)
}

// ── ☆设伏②：颜色与类别均相同才响应
{
    const s: any = build(['lvboshe'], ['caocao', 'liubei'])
    const lb = s.generals[2]
    // 伏兵：黑色基本牌
    lb.fubing = [{ card: card('fb3', BasicCardName.DODGE, CardSuit.SPADE, 2), name: '' }]
    s.activeGeneralIndex = 1
    const user = s.generals[0]
    s.deck = deckOf(4, 'e')

    const blackSlash = card('b1', BasicCardName.ATTACK, CardSuit.CLUB, 7)
    user.hand = [blackSlash]
    check('☆设伏：黑色基本牌可令无效', shefuNegateOnUse(s, user, blackSlash, {} as any) === true)
    check('☆设伏：询问挂在队列里', !!findPending(s, 'lvboshe_shefu_negate'), currentQueue(s))

    const handBefore = lb.hand.length
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('☆设伏：移去伏兵', (lb.fubing ?? []).length === 0, lb.fubing)
    check('☆设伏：令无效但不摸牌', lb.hand.length === handBefore, lb.hand.length)
    check('☆设伏：被无效的牌进入弃牌堆', s.discard.some((c: any) => c.id === 'b1'),
        s.discard.map((c: any) => c.id))
}
{
    const s: any = build(['lvboshe'], ['caocao', 'liubei'])
    const lb = s.generals[2]
    lb.fubing = [{ card: card('fb4', BasicCardName.DODGE, CardSuit.SPADE, 2), name: '' }]
    s.activeGeneralIndex = 1
    const user = s.generals[0]

    const redSlash = card('r1', BasicCardName.ATTACK, CardSuit.HEART, 8)
    user.hand = [redSlash]
    check('☆设伏：颜色不同不响应', shefuNegateOnUse(s, user, redSlash, {} as any) === false)

    const blackTrick = card('t1', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK)
    user.hand = [blackTrick]
    check('☆设伏：类别不同不响应', shefuNegateOnUse(s, user, blackTrick, {} as any) === false)

    // 非手牌使用（这里不在手牌里）不响应：伏兵换成同色同类的装备牌来验证
    lb.fubing = [{ card: card('fb5', 'zhuge_crossbow', CardSuit.SPADE, 1, CardCategory.EQUIPMENT), name: '' }]
    const equipNotInHand = card('e9', 'zhuge_crossbow', CardSuit.CLUB, 1, CardCategory.EQUIPMENT)
    user.hand = []
    check('☆设伏：非手牌使用不响应',
        shefuNegateOnUse(s, user, equipNotInHand, {} as any) === false)
    user.hand = [equipNotInHand]
    check('☆设伏：同样是装备牌、在手牌里则响应',
        shefuNegateOnUse(s, user, equipNotInHand, {} as any) === true)
}

// ── 两版分工：程昱版不看颜色类别，☆设伏不看牌名
{
    const s: any = build(['chengyu'], ['caocao', 'liubei'])
    const cy = s.generals[2]
    // 伏兵记录的是【闪】，用的是红色【杀】：名字不同 → 程昱不响应（对比 ☆设伏只看颜色类别）
    cy.fubing = [{ card: card('fb6', BasicCardName.DODGE, CardSuit.HEART, 2), name: 'dodge' }]
    s.activeGeneralIndex = 1
    const user = s.generals[0]
    const redSlash = card('r2', BasicCardName.ATTACK, CardSuit.HEART, 9)
    user.hand = [redSlash]
    check('程昱：只按牌名匹配，颜色类别相同也不响应',
        shefuNegateOnUse(s, user, redSlash, {} as any) === false)
}

// ── 设伏覆盖乱武／借刀杀人：回合外「使用【杀】」也要询问，放弃/无效后原流程续接
// build 的第一个数组是暖色方（后 2 个座位），用 4 将阵容保证双方主帅都在场，
// 否则乱武续接会先被判成胜负已分
{
    const s: any = build(['caocao', 'chengyu'], ['liubei', 'sunquan'])
    const cy = s.generals[3]
    cy.fubing = [{ card: card('fb7', BasicCardName.DODGE, CardSuit.HEART, 2), name: 'attack' }]
    s.activeGeneralIndex = 0
    s.deck = deckOf(4, 'lw')
    const user = s.generals[2]
    const slash = card('lw1', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    user.hand = [slash]
    const asked = shefuNegateOnUseWithResume(s, user, slash, {
        kind: 'luanwu_slash', userIndex: 2, cardId: 'lw1', jiaxu_luanwu_userIndex: 0, jiaxu_luanwu_remainingIndices: [], jiaxu_luanwu_nearestIndices: [1],
    })
    check('设伏：乱武中出杀同样询问程昱', asked && !!findPending(s, 'chengyu_shefu_negate'), currentQueue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    processAutoExecutePending(s)
    check('设伏：放弃后乱武出杀照常结算',
        user.hand.length === 0 && s.discard.some((c: any) => c.id === 'lw1'), user.hand.map((c: any) => c.id))
    check('设伏：放弃后续接乱武，距离唯一直接出闪',
        s.pendingLuanwu?.jiaxu_luanwu_userIndex === 0
        && s.pendingResponseQueue.some((p: any) => p.type === ResponseType.DODGE), currentQueue(s))
}
{
    const s: any = build(['caocao', 'chengyu'], ['liubei', 'sunquan'])
    const cy = s.generals[3]
    cy.fubing = [{ card: card('fb8', BasicCardName.DODGE, CardSuit.HEART, 2), name: 'attack' }]
    s.activeGeneralIndex = 0
    s.deck = deckOf(4, 'lw2')
    const user = s.generals[2]
    const slash = card('lw2', BasicCardName.ATTACK, CardSuit.SPADE, 8)
    user.hand = [slash]
    shefuNegateOnUseWithResume(s, user, slash, {
        kind: 'luanwu_slash', userIndex: 2, cardId: 'lw2', jiaxu_luanwu_userIndex: 0, jiaxu_luanwu_remainingIndices: [1], jiaxu_luanwu_nearestIndices: [1],
    })
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    processAutoExecutePending(s)
    check('设伏：无效后乱武出杀不再结算',
        user.hand.length === 0 && !s.pendingResponseQueue.some((p: any) => p.type === ResponseType.DODGE),
        currentQueue(s))
    check('设伏：无效后乱武继续询问下一名角色',
        (cy.fubing ?? []).length === 0
        && s.pendingResponseQueue[0]?.type === ResponseType.SKILL_LUANWU_RESPONSE
        && s.pendingResponseQueue[0]?.targetGeneralIndex === 1, currentQueue(s))
}

function currentQueue(state: any): string {
    return state.pendingResponseQueue
        .map((p: any) => `${p.type}/${p.context?.skillId ?? ''}`)
        .join(', ')
}

finishChecks('设伏检查')
