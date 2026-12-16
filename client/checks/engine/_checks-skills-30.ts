/**
 * 条款补断（第十三批 · 触发型）：刘衿刘佩【纠思】、星诸葛瑾【弘雅】。
 *
 * 纠思：「每回合限一次，你可以翻面，视为使用一张基本牌」
 * 弘雅：「每回合限一次，当你成为其他角色使用牌的目标时，你可以重铸一张点数大于其的手牌，
 *        令此牌对你无效。若你重铸的牌点数大于你的其他手牌，你本次重铸时多摸X张牌
 *        （X为4减去你手牌中包含的花色数）」
 *
 * 本批抓到一处文本与实现不一致：弘雅原来按**轮**记次（`hongyaRound = state.roundSerial`），
 * 而文本写的是「每回合限一次」。一轮里只有一个角色回合能被弘雅挡下，其余角色回合全部漏挡。
 * 已把字段改成 `hongyaTurn` 并按 `turnSerial` 记次。
 */
import { BasicCardName, CardCategory, CardSuit } from 'sgsoffline-shared'
import { handleRespond } from '../../src/engine/game-actions'
import { maybeHongyaDefer } from '../../src/engine/game-actions/zhugeliang-sp-skills'
import { getSkillHandler } from '../../src/engine/skill-registry'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks } from '../harness'

const pendings = (s: any, skillId: string): number =>
    s.pendingResponseQueue.filter((p: any) => p.context?.skillId === skillId).length

console.log('[刘衿刘佩·纠思：每回合限一次]')
{
    const s: any = build(['liujinliupei', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'])
    const owner = s.generals[3]
    s.turnSerial = 5
    s.pendingResponseQueue = []
    owner.jiusiTurn = undefined
    owner.flipped = false
    owner.hp = owner.maxHp - 1
    const hpBefore = owner.hp

    const run = getSkillHandler('liujinliupei_jiusi') as any
    const r1: any = run(s, owner, {})
    check('纠思：没有目标 → 视为使用【桃】，回复 1 点体力并翻面',
        !('error' in (r1 ?? {})) && owner.flipped === true && owner.hp === hpBefore + 1,
        `res=${JSON.stringify(r1)} flipped=${owner.flipped} hp=${hpBefore}->${owner.hp}`)

    check('纠思：发动后本回合已记次', owner.jiusiTurn === 5, `jiusiTurn=${owner.jiusiTurn}`)

    const r2: any = run(s, owner, {})
    check('纠思：同回合再发动被拒（每回合限一次）',
        !!r2 && 'error' in r2 && String(r2.error).includes('本回合已发动过'),
        `res=${JSON.stringify(r2)}`)

    s.turnSerial = 6
    owner.flipped = false
    const r3: any = run(s, owner, {})
    check('纠思：换回合后可以再发动',
        !('error' in (r3 ?? {})) && owner.jiusiTurn === 6,
        `res=${JSON.stringify(r3)} jiusiTurn=${owner.jiusiTurn}`)
}

console.log('[星诸葛瑾·弘雅：每回合限一次（原实现按轮记次）]')
{
    const s: any = build(['zhugejin_xing', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'])
    const owner = s.generals[3]
    s.turnSerial = 7
    s.roundSerial = 3
    s.pendingResponseQueue = []
    s.discard = []
    // 弘雅重铸后若点数大于其余手牌会多摸 X 张，牌堆必须够深，否则会触发「洗回弃牌堆」把断言搅乱
    s.deck = ['hy-d1', 'hy-d2', 'hy-d3', 'hy-d4', 'hy-d5', 'hy-d6'].map((id, i) =>
        card(id, BasicCardName.DODGE, CardSuit.HEART, 2 + i))
    owner.hongyaTurn = undefined
    owner.hand = [card('hy-h1', BasicCardName.DODGE, CardSuit.SPADE, 10)]
    const user = s.generals[0]
    const small = card('hy-c1', BasicCardName.ATTACK, CardSuit.CLUB, 5)

    const defer1 = maybeHongyaDefer(s, user, small, [owner], undefined, [3])
    check('弘雅：成为目标且手牌点数更大 → 挂起并询问',
        defer1 === true && pendings(s, 'zhugejin_xing_hongya') === 1,
        `defer=${defer1} pending=${pendings(s, 'zhugejin_xing_hongya')}`)

    check('弘雅：询问时即按「回合」记次（hongyaTurn = turnSerial）',
        owner.hongyaTurn === 7, `hongyaTurn=${owner.hongyaTurn} turnSerial=${s.turnSerial}`)

    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('弘雅：点「不发动」→ 手牌不动，本回合不再追问',
        owner.hand.length === 1 && maybeHongyaDefer(s, user, small, [owner], undefined, [3]) === false,
        `hand=${owner.hand.length}`)

    // 换的是**下一回合**、同一轮：旧实现（按轮记次）在这里不再问，正是文本与实现不一致的地方
    s.turnSerial = 8
    s.roundSerial = 3
    s.pendingResponseQueue = []
    check('弘雅：同一轮的下一个回合仍可发动（文本是每回合，不是每轮）',
        maybeHongyaDefer(s, user, small, [owner], undefined, [3]) === true
        && pendings(s, 'zhugejin_xing_hongya') === 1,
        `pending=${pendings(s, 'zhugejin_xing_hongya')} hongyaTurn=${owner.hongyaTurn}`)

    const handBefore = owner.hand.length
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('弘雅：确认重铸 → 弹出「选一张点数更大的手牌」',
        pendings(s, 'zhugejin_xing_hongya_pick') === 1,
        `pick=${pendings(s, 'zhugejin_xing_hongya_pick')}`)

    handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'hy-h1' } as any)
    check('弘雅：选牌后该牌进弃牌堆、手牌补回（重铸 = 弃 1 摸 1，点数更大的额外多摸）',
        !owner.hand.some((c: any) => c.id === 'hy-h1')
        && s.discard.some((c: any) => c.id === 'hy-h1')
        && owner.hand.length >= handBefore,
        `hand=${handBefore}->${owner.hand.length} discard=${s.discard.map((c: any) => c.id).join(',')}`)
}

finishChecks('条款补断第十三批（纠思 / 弘雅）')