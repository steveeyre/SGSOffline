/**
 * 裴秀【爵制】的报价与交牌口径（S3 覆盖率收口第一条）。
 *
 * 修复前有两处不对称：
 * 1) 报价条件要求「手牌超上限 2 张 + 两张 keepValue<60 的废牌」，两条件相乘实战几乎撞不上，
 *    18 将 ×4 局的探针里它是唯一一条 0 触发的主动技；
 * 2) 应答侧自己按代价表挑两张最便宜的牌，与报价时设想的点数无关——点数决定换到哪一档，
 *    挑错两张就让引擎记一句「牌堆中没有点数为X的牌」，两张牌白扔。
 *
 * 现在两侧共用 planJuezhi：同一对牌、同一个点数、同一档牌堆卡。
 */
import { BasicCardName, CardCategory, CardSuit, TrickCardName, Faction } from 'sgsoffline-shared'
import { buildMatch as build, card, check, finishChecks } from '../harness'
import { runPeixiuJuezhi } from '../../src/engine/game-actions/skill-resolve'
import { aiRespond, aiPlayOne } from '../../src/engine/local-ai'
import { aiState } from '../../src/engine/local-ai-state'
import { AI_PLAYER_ID } from '../../src/engine/local-match'

const logText = (s: any) => s.log.map((l: any) => l.text ?? '').join('\n')

/** 上一次 `aiPlayOne` 收下的候选 key（收完即清，避免串到下个局面） */
function optionKeys(): string[] {
    const collected = (aiState.collectedPlayOptions ?? []) as Array<{ key?: unknown }>
    return collected.map((o) => String(o.key))
}

/**
 * 裴秀坐 AI 侧（generals[0]），手牌贵贱刻意排成「借刀杀人 < 铁索 < 桃园 < 闪」：
 * 借刀杀人(8) / 铁索(5) / 桃园(3) / 闪(2)。
 * 牌堆只留一张点数为 11 的【桃】：能落到它的组合是「桃园+借刀杀人」(3+8)。
 * 而按代价表挑最便宜的两张是「借刀杀人+铁索」(8+5=13) —— 牌堆里没有 13，两张牌就白扔了。
 * 于是这手牌同时能验两件事：报价该报，交牌该交「桃园+借刀杀人」这一对。
 */
function board(seed: number, deck: any[]) {
    const s = build(['caocao', 'sunquan', 'zhenji'], ['peixiu', 'guojia', 'machao'], seed)
    const owner = s.generals[0]
    // 各家手牌清空，把「会不会挨打」「队友要不要救」从变量里摘掉
    s.generals.forEach((g: any) => { g.hand = [] })
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    owner.maxHp = 4
    owner.hp = 4
    owner.hand = [
        card('jz-borrow', TrickCardName.BORROW_SWORD, CardSuit.SPADE, 8, CardCategory.TRICK),
        card('jz-iron', TrickCardName.IRON_CHAIN, CardSuit.CLUB, 5, CardCategory.TRICK),
        card('jz-garden', TrickCardName.PEACH_GARDEN, CardSuit.HEART, 3, CardCategory.TRICK),
        card('jz-dodge', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    s.deck = deck
    return s
}

{
    // ── 报价：手牌 4 张、上限 4，换到一张桃就值一个牌位 ──
    const s = board(5191, [card('jz-peach11', BasicCardName.PEACH, CardSuit.DIAMOND, 11)])
    aiPlayOne(s, AI_PLAYER_ID, true)
    const keys = optionKeys()
    check('爵制：净值够（拿两张废锦囊换一张桃）就进候选表，修复前报价门槛过窄、这一手不报',
        keys.includes('peixiu_juezhi'), keys)

    // 手牌只剩 2 张时不做：净亏一张后手里只剩 1 张，等于把人打空
    const s2 = board(5192, [card('jz-peach11b', BasicCardName.PEACH, CardSuit.DIAMOND, 11)])
    s2.generals[0].hand = s2.generals[0].hand.filter((c: any) => c.id === 'jz-borrow' || c.id === 'jz-garden')
    aiPlayOne(s2, AI_PLAYER_ID, true)
    const keys2 = optionKeys()
    check('爵制：手牌只有 2 张时不报（净亏一张会把手里打空）',
        !keys2.includes('peixiu_juezhi'), keys2)

    // 净值不够时也不报：这一手只能换到牌堆里的【酒】，补不回一个牌位
    const s3 = board(5193, [card('jz-wine11', BasicCardName.WINE, CardSuit.SPADE, 11)])
    aiPlayOne(s3, AI_PLAYER_ID, true)
    const keys3 = optionKeys()
    check('爵制：换进来的牌补不回一个牌位时不报（只落到一张酒）',
        !keys3.includes('peixiu_juezhi'), keys3)

    // 超上限（5 张 / 上限 4）：本来就要弃一张，弃掉较差的那张、把较好的升级成桃，就该报
    const s4 = board(5194, [card('jz-peach11d', BasicCardName.PEACH, CardSuit.DIAMOND, 11)])
    s4.generals[0].hand.push(card('jz-slash', BasicCardName.ATTACK, CardSuit.SPADE, 4))
    aiPlayOne(s4, AI_PLAYER_ID, true)
    const keys4 = optionKeys()
    check('爵制：手牌超上限时照报（交出去的两张本来就要弃一张）',
        keys4.includes('peixiu_juezhi'), keys4)

    // 超上限但落到桃的那一对里含【杀】：等于拿杀去换桃，不划算
    const s5 = board(5195, [card('jz-peach7', BasicCardName.PEACH, CardSuit.DIAMOND, 7)])
    s5.generals[0].hand.push(card('jz-slash2', BasicCardName.ATTACK, CardSuit.SPADE, 4))
    aiPlayOne(s5, AI_PLAYER_ID, true)
    const keys5 = optionKeys()
    check('爵制：为了换桃要把【杀】交出去时不报',
        !keys5.includes('peixiu_juezhi'), keys5)
}

{
    // ── 应答：交哪两张必须与「点数能落到牌堆」一致 ──
    const s = board(5194, [card('jz-peach11c', BasicCardName.PEACH, CardSuit.DIAMOND, 11)])
    const owner = s.generals[0]
    runPeixiuJuezhi(s, owner, {} as any)
    check('爵制：发动技能后先问弃哪两张',
        s.pendingResponseQueue[0]?.context?.skillId === 'peixiu_juezhi',
        s.pendingResponseQueue.map((p: any) => p.context?.skillId))
    aiRespond(s, AI_PLAYER_ID)
    check('爵制：按「点数之和 11」交出桃园与借刀杀人，换到牌堆里那张点数为 11 的桃',
        logText(s).includes('获得点数为11的') && owner.hand.some((c: any) => c.id === 'jz-peach11c'),
        logText(s))
    check('爵制：交出去的正好是这一对（最便宜的两张是借刀杀人+铁索，点数 13 落空）',
        !owner.hand.some((c: any) => c.id === 'jz-garden' || c.id === 'jz-borrow')
        && owner.hand.some((c: any) => c.id === 'jz-iron')
        && owner.hand.some((c: any) => c.id === 'jz-dodge'),
        owner.hand.map((c: any) => c.id))
}

finishChecks('裴秀 爵制')

