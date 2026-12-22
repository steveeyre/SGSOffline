/**
 * SP刘封（怀兵）检查：npm run check --workspace=client
 *
 * 怀兵：准备阶段，获得两名其他角色各一张手牌，然后展示手牌，
 * 令其中体力值较少的角色下个回合的摸牌数 / 【杀】使用次数 / 手牌上限
 * 改为展示手牌中红色牌的数量（三个数值都是「改为」，不是加值）。
 */
import { BasicCardName, CardCategory, CardSuit, TurnPhase } from 'sgsoffline-shared'
import { handleRespond, slashQuotaThisTurn } from '../../src/engine/game-actions'
import { maybeHuaibingPrep, clearHuaibing } from '../../src/engine/game-actions/liufeng-sp-skills'
import { getHandLimit } from '../../src/engine/game-state'
import { runTurnStart } from '../../src/engine/turn-manager'
import { aiRespond } from '../../src/engine/local-ai'
import { drawForTurn } from '../../src/engine/turn-phase-flow'
import { BRAWL_POOL_IDS, getGeneralById } from '../../src/engine/generals'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch, card, check, findPending, finishChecks, queue } from '../harness'

console.log('[SP刘封：怀兵]')

const heart = (id: string) => card(id, BasicCardName.DODGE, CardSuit.HEART, 7)
const spade = (id: string) => card(id, BasicCardName.DODGE, CardSuit.SPADE, 7)
const diamond = (id: string) => card(id, BasicCardName.DODGE, CardSuit.DIAMOND, 7)
const deckOf = (n: number) => Array.from({ length: n }, (_, i) =>
    card(`lf${i}`, BasicCardName.DODGE, CardSuit.CLUB, (i % 9) + 2))

// ── ①：定义与入池
{
    const def = getGeneralById('liufeng_sp')
    check('SP刘封：体力上限 4', def?.maxHp === 4, def?.maxHp)
    check('SP刘封：登记了怀兵', !!def?.skills.some(s => s.id === 'liufeng_sp_huaibing'),
        def?.skills.map(s => s.id))
    check('SP刘封：已进乱斗池', BRAWL_POOL_IDS.includes('liufeng_sp'))
}

/** 摆一个「刘封手里 3 张红牌 + 两名目标各一张牌」的局面 */
function setup() {
    const s: any = buildMatch(['liufeng_sp', 'liubei', 'sunquan'], ['zhenji', 'guojia', 'xiahoudun'])
    const lf = s.generals[3]
    const zj = s.generals[0]
    const gj = s.generals[1]
    s.activeGeneralIndex = 3
    s.turnSerial = 1
    s.deck = deckOf(30)
    lf.hand = [heart('lfh1'), heart('lfh2'), diamond('lfh3')]
    // 目标各一张：甄姬黑桃（不是红牌）、郭嘉红桃（是红牌）
    zj.hand = [spade('zj1')]
    gj.hand = [heart('gj1')]
    s.generals[2].hand = [spade('sc1')]
    s.generals[4].hand = [spade('xd1')]
    return { s, lf, zj, gj }
}

// ── ②：准备阶段询问
{
    const { s, lf } = setup()
    const offered = maybeHuaibingPrep(s, lf)
    check('怀兵：准备阶段询问', offered && !!findPending(s, 'liufeng_sp_huaibing'), queue(s))
    const pending: any = findPending(s, 'liufeng_sp_huaibing')
    check('怀兵：多选两名角色', pending?.context?.multi === true && pending?.context?.maxPicks === 2,
        pending?.context)
    check('怀兵：候选排除自己', !(pending?.context?.candidateIndices ?? []).includes(3),
        pending?.context?.candidateIndices)
    check('怀兵：同回合不重复询问', maybeHuaibingPrep(s, lf) === false)
}

// ── ③：凑不齐两名有手牌的角色时不询问
{
    const { s, lf } = setup()
    for (const g of s.generals) if (g !== lf) g.hand = []
    check('怀兵：不足两名候选不询问', maybeHuaibingPrep(s, lf) === false, queue(s))
}

// ── ④：发动后各取一张，体力较少者拿到「改为」
{
    const { s, lf, zj, gj } = setup()
    zj.hp = 3
    gj.hp = 4
    maybeHuaibingPrep(s, lf)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [0, 1] } as any)
    check('怀兵：刘封获得两张牌', lf.hand.length === 5, lf.hand.length)
    check('怀兵：两名目标各失去一张手牌', zj.hand.length === 0 && gj.hand.length === 0,
        { zj: zj.hand.length, gj: gj.hand.length })
    // 刘封原本 3 张红牌（♥♥♦）+ 甄姬黑桃 + 郭嘉红桃 = 4
    check('怀兵：体力较少者（甄姬）拿到红色牌数量', zj.huaibingCount === 4, zj.huaibingCount)
    check('怀兵：体力较多者（郭嘉）不受影响', gj.huaibingCount === undefined, gj.huaibingCount)
    // 三个「改为」都生效
    check('怀兵：手牌上限改为红色牌数量', getHandLimit(zj) === 4, getHandLimit(zj))
    check('怀兵：出杀次数改为红色牌数量', slashQuotaThisTurn(s, zj) === 4, slashQuotaThisTurn(s, zj))
    s.attackUsedThisTurn = 0
    const drawn = drawForTurn(s, zj, 2)
    check('怀兵：摸牌数改为红色牌数量', drawn.length === 4, drawn.length)
}

// ── ⑤：「改为」覆盖诸葛连弩等加值
{
    const { s, lf, zj, gj } = setup()
    zj.hp = 3
    gj.hp = 4
    maybeHuaibingPrep(s, lf)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [0, 1] } as any)
    zj.equip = { ...zj.equip, weapon: card('xbow', 'crossbow', CardSuit.SPADE, 1, CardCategory.EQUIPMENT) }
    check('怀兵：诸葛连弩也被改写', slashQuotaThisTurn(s, zj) === 4, slashQuotaThisTurn(s, zj))
}

// ── ⑥：体力并列时由刘封再选一次
{
    const { s, lf, zj, gj } = setup()
    zj.hp = 3
    gj.hp = 3
    maybeHuaibingPrep(s, lf)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [0, 1] } as any)
    const tie: any = findPending(s, 'liufeng_sp_huaibing_choose')
    check('怀兵：体力并列时二次询问', !!tie, queue(s))
    check('怀兵：并列候选是这两人', JSON.stringify(tie?.context?.candidateIndices) === '[0,1]',
        tie?.context?.candidateIndices)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 1 } as any)
    check('怀兵：并列时选中的一方拿标记', gj.huaibingCount === 4 && zj.huaibingCount === undefined,
        { gj: gj.huaibingCount, zj: zj.huaibingCount })
}

// ── ⑦：放弃发动不改任何东西
{
    const { s, lf, zj } = setup()
    maybeHuaibingPrep(s, lf)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('怀兵：放弃后不摸牌', lf.hand.length === 3, lf.hand.length)
    check('怀兵：放弃后不挂标记', zj.huaibingCount === undefined, zj.huaibingCount)
    check('怀兵：放弃后队列清空', queue(s).length === 0, queue(s))
}

// ── ⑧：只作用于一个回合，回合结束解除
{
    const { s, lf, zj } = setup()
    zj.hp = 3
    maybeHuaibingPrep(s, lf)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [0, 1] } as any)
    clearHuaibing(s, zj)
    check('怀兵：回合结束解除标记', zj.huaibingCount === undefined, zj.huaibingCount)
    check('怀兵：解除后手牌上限恢复为体力值', getHandLimit(zj) === 3, getHandLimit(zj))
    check('怀兵：解除后出杀次数恢复为 1', slashQuotaThisTurn(s, zj) === 1, slashQuotaThisTurn(s, zj))
}

// ── ⑨：没发动的角色不受影响（界刘封不同技能）
{
    const s: any = buildMatch(['liufeng_jie', 'liubei', 'sunquan'], ['zhenji', 'guojia', 'xiahoudun'])
    const lj = s.generals[3]
    check('SP刘封：界刘封没有怀兵', maybeHuaibingPrep(s, lj) === false, queue(s))
    lj.hp = 2
    check('SP刘封：界刘封手牌上限不受影响', getHandLimit(lj) === 2, getHandLimit(lj))
}

// ── ⑩：真实准备阶段链 + AI 应答（刘封当 AI 方的阵容完整走一遍）
{
    const s: any = buildMatch(['liubei', 'sunquan', 'huatuo'], ['liufeng_sp', 'zhenji', 'guojia'])
    const lf = s.generals[0]
    s.turnPhase = TurnPhase.TURN_START
    s.activeGeneralIndex = 0
    s.turnSerial = 4
    s.deck = deckOf(30)
    lf.hand = [heart('lfh1'), heart('lfh2'), diamond('lfh3')]
    for (const g of s.generals) if (g !== lf) g.hand = [spade(`h${g.generalId}`)]
    runTurnStart(s)
    check('怀兵：真实准备阶段链会询问', !!findPending(s, 'liufeng_sp_huaibing'), queue(s))
    aiRespond(s, AI_PLAYER_ID)
    // 双方体力可能并列，并列时还会追问一次
    if (findPending(s, 'liufeng_sp_huaibing_choose')) aiRespond(s, AI_PLAYER_ID)
    check('怀兵：AI 应答后队列走完', queue(s).length === 0, queue(s))
    const flagged = s.generals.filter((g: any) => g.huaibingCount !== undefined)
    const red = lf.hand.filter((c: any) => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND).length
    check('怀兵：只有一名角色被改写', flagged.length === 1, flagged.map((g: any) => g.generalId))
    check('怀兵：改写值等于刘封的红牌数', flagged[0]?.huaibingCount === red,
        { got: flagged[0]?.huaibingCount, red })
    // 应答结束后准备阶段会接着走判定 / 摸牌，所以只看被取牌的两人是否各少一张
    const emptied = s.generals.filter((g: any) => g !== lf && g.hand.length === 0)
    check('怀兵：AI 各拿走一张手牌', emptied.length === 2, emptied.map((g: any) => g.generalId))
}

finishChecks('SP刘封·怀兵检查')
