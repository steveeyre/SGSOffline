/**
 * 严夫人（保城 / 长醉）检查：npm run check --workspace=client
 *
 * 保城：距离 1 以内的角色每回合首次成为【杀】唯一目标后，可把它改成【兵临城下】；
 *   亮出♥时严夫人可令目标收下这些♥，然后追加亮出两倍数量的牌（可重复）。
 * 长醉：本回合的【酒】对该回合所有【杀】都生效；可以把装备牌当【酒】使用。
 */
import { BasicCardName, CardCategory, CardSuit, ResponseType } from 'sgsoffline-shared'
import { handleRespond, handleUseCard, handleUseSkill } from '../../src/engine/game-actions'
import { BRAWL_POOL_IDS, getGeneralById } from '../../src/engine/generals'
import { pendingCtx } from '../../src/engine/pending-context'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { listPlayOptions } from '../../src/engine/local-ai'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'

console.log('[严夫人：保城 / 长醉]')

const heartCard = (id: string, value = 3) => card(id, BasicCardName.DODGE, CardSuit.HEART, value)
const diamondCard = (id: string, value = 2) => card(id, BasicCardName.DODGE, CardSuit.DIAMOND, value)
const spadeSlash = (id: string, value = 7) => card(id, BasicCardName.ATTACK, CardSuit.SPADE, value)
const clubCard = (id: string, value = 5) => card(id, BasicCardName.DODGE, CardSuit.CLUB, value)
const equipCard = (id: string) => card(id, 'qinggang_sword', CardSuit.SPADE, 6, CardCategory.EQUIPMENT, {
    equipSlot: 'weapon',
})

// ── ①：定义与入池
{
    const def = getGeneralById('yanfuren')
    check('严夫人：体力上限 3', def?.maxHp === 3, def?.maxHp)
    check('严夫人：登记了保城与长醉',
        !!def?.skills.some(s => s.id === 'yanfuren_baocheng')
        && !!def?.skills.some(s => s.id === 'yanfuren_changzui'),
        def?.skills.map(s => s.id))
    check('严夫人：已进乱斗池', BRAWL_POOL_IDS.includes('yanfuren'))
}

/** 严夫人（3）身边是甄姬（2）与刘备（4）；孙权（5）离刘备 1 格，可以对他出杀 */
function baochengMatch() {
    const s: any = build(['yanfuren', 'liubei', 'sunquan'], ['caocao', 'guojia', 'zhenji'])
    const yf = s.generals[3]
    const sc = s.generals[5]
    const lb = s.generals[4]
    const zj = s.generals[2]
    s.turnSerial = 7
    // 展示区：♥3、杀、♣5、♦9；追加亮出的是 ♦2、♠3（都不是♥，链条到这就停）
    s.deck = [heartCard('d_h1'), spadeSlash('d_s1'), clubCard('d_c1'), diamondCard('d_d1', 9),
        diamondCard('d_d2'), clubCard('d_c2', 3), clubCard('d_c3', 4), clubCard('d_c4', 5)]
    sc.hand = [spadeSlash('sc_slash')]
    yf.hand = [clubCard('yf1')]
    lb.hand = []
    zj.hand = []
    return { s, yf, sc, lb, zj }
}

// ── ②：队友成为【杀】唯一目标 → 询问保城，且排在出【闪】之前
{
    const { s, yf, sc, lb } = baochengMatch()
    s.activeGeneralIndex = 5
    const res: any = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'sc_slash', targetIndices: [4] } as any)
    check('保城：孙权对刘备出杀被接受', !res?.error, res?.error)
    const ask = findPending(s, 'yanfuren_baocheng')
    check('保城：距离 1 的目标被【杀】指定后询问', !!ask, queue(s))
    check('保城：询问排在出【闪】之前', s.pendingResponseQueue[0]?.context?.skillId === 'yanfuren_baocheng',
        queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('保城：原来的出【闪】询问被撤掉',
        !s.pendingResponseQueue.some((p: any) => p.type === ResponseType.DODGE), queue(s))
    const heartAsk = findPending(s, 'yanfuren_baocheng_gain')
    check('保城：亮出♥后询问是否让目标收下', !!heartAsk, queue(s))
    check('保城：牌堆顶四张已被亮出', s.deck.length === 4, s.deck.length)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('保城：目标获得那张♥', lb.hand.some((c: any) => c.id === 'd_h1'), lb.hand.map((c: any) => c.id))
    // ♦2、♠3 追加亮出后没有♥，链条停下，进入逐张使用【杀】的结算
    check('保城：追加亮出的牌也离堆', s.deck.length === 2, s.deck.length)
    // 兵临城下用亮出的♠7【杀】打刘备：他没手牌，放弃出闪后吃 1 点伤害
    check('保城：亮出的【杀】进入出【闪】询问',
        s.pendingResponseQueue.some((p: any) => p.type === ResponseType.DODGE), queue(s))
    // 刘备是暖方（人类侧），应答要用 HUMAN_PLAYER_ID
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('保城：亮出的【杀】打到了目标', lb.hp === 3, lb.hp)
    check('保城：严夫人本回合已用过保城', yf.baochengTurn === 7, yf.baochengTurn)
}

// ── ②b：严夫人自己成为【杀】的唯一目标，同样可以发动（距离1以内含自己）
{
    const { s, yf } = baochengMatch()
    const lb = s.generals[4]
    lb.hand = [spadeSlash('lb_slash')]
    s.activeGeneralIndex = 4
    const res: any = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'lb_slash', targetIndices: [3] } as any)
    check('保城：刘备对严夫人出杀被接受', !res?.error, res?.error)
    const ask = findPending(s, 'yanfuren_baocheng')
    check('保城：严夫人自己被【杀】指定也询问', !!ask, queue(s))
    check('保城：询问者就是严夫人本人', ask?.targetGeneralIndex === 3, ask?.targetGeneralIndex)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    // 牌堆顶第一张是♥3，兵临城下亮牌后先问「要不要收下这张♥」——说明它确实是冲着严夫人开的
    const selfGain = findPending(s, 'yanfuren_baocheng_gain')
    check('保城：自己成为兵临城下的目标', !!selfGain, queue(s))
    check('保城：♥牌归被指定的严夫人', selfGain?.context?.yanfuren_baocheng_targetIndex === 3,
        selfGain?.context?.yanfuren_baocheng_targetIndex)
    check('保城：自己那次也记入本回合', yf.baochengTurn === 7, yf.baochengTurn)
}

// ── ③：拒绝保城 → 【杀】照常结算
{
    const { s, sc, lb } = baochengMatch()
    s.activeGeneralIndex = 5
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'sc_slash', targetIndices: [4] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('保城：拒绝后保留出【闪】询问',
        s.pendingResponseQueue.some((p: any) => p.type === ResponseType.DODGE), queue(s))
    check('保城：拒绝后牌堆不变', s.deck.length === 8, s.deck.length)
    check('保城：拒绝后无♥询问', !findPending(s, 'yanfuren_baocheng_gain'), queue(s))
}

// ── ④：每回合首次——同一回合第二次不再询问
{
    const { s, sc } = baochengMatch()
    s.activeGeneralIndex = 5
    sc.hand = [spadeSlash('sc_a'), spadeSlash('sc_b')]
    s.attackUsedThisTurn = 0
    sc.slashLimitDelta = 5
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'sc_a', targetIndices: [4] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    // 先结算掉第一刀（放弃出闪），再出第二刀
    handleRespond(s, AI_PLAYER_ID, { action: 'decline' } as any)
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'sc_b', targetIndices: [4] } as any)
    check('保城：同一目标同回合只询问一次', !findPending(s, 'yanfuren_baocheng'), queue(s))
}

// ── ⑤：与严夫人距离 2 的角色成为目标时不询问
{
    const { s, sc } = baochengMatch()
    s.activeGeneralIndex = 5
    // 孙权（5）打曹操（0）：距离 1，但曹操与严夫人（3）相隔 3 格
    sc.hand = [spadeSlash('sc_far')]
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'sc_far', targetIndices: [0] } as any)
    check('保城：距离 2 以外的目标不询问', !findPending(s, 'yanfuren_baocheng'), queue(s))
}

// ── ⑥：长醉①——酒对本回合所有【杀】生效
{
    const s: any = build(['yanfuren', 'liubei', 'sunquan'], ['caocao', 'guojia', 'zhenji'])
    const yf = s.generals[3]
    s.turnSerial = 2
    s.activeGeneralIndex = 3
    s.attackUsedThisTurn = 0
    yf.slashLimitDelta = 5
    yf.wineDrunk = true
    yf.hand = [spadeSlash('yf_a'), spadeSlash('yf_b')]
    // 严夫人在 3 号位，甄姬（2）与刘备（4）都在攻击范围 1 内
    s.generals[2].hand = []
    s.generals[4].hand = []
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'yf_a', targetIndices: [2] } as any)
    check('长醉：第一刀后酒还在', yf.wineDrunk === true, yf.wineDrunk)
    handleRespond(s, AI_PLAYER_ID, { action: 'decline' } as any)
    check('长醉：第一刀吃到酒（1+1=2）', s.generals[2].hp === 1, s.generals[2].hp)
    const second: any = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'yf_b', targetIndices: [4] } as any)
    check('长醉：第二刀被接受', !second?.error, second?.error)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('长醉：第二刀也吃酒（1+1=2）', s.generals[4].hp === 2, s.generals[4].hp)
}

// ── ⑦：长醉②——装备牌当【酒】
{
    const s: any = build(['yanfuren', 'liubei', 'sunquan'], ['caocao', 'guojia', 'zhenji'])
    const yf = s.generals[3]
    s.turnSerial = 3
    s.activeGeneralIndex = 3
    yf.hand = [equipCard('eq1'), clubCard('c1')]
    const res: any = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'yanfuren_changzui', cardIds: ['eq1'], targetIndices: [],
    } as any)
    check('长醉：装备牌当【酒】被接受', !res?.error, res?.error)
    check('长醉：喝完进入醉酒', yf.wineDrunk === true, yf.wineDrunk)
    check('长醉：装备牌进入弃牌堆', s.discard.some((c: any) => c.id === 'eq1'),
        s.discard.map((c: any) => c.id))
    check('长醉：手牌少一张', yf.hand.length === 1, yf.hand.length)
}

// ── ⑧：非装备牌不能当【酒】
{
    const s: any = build(['yanfuren', 'liubei', 'sunquan'], ['caocao', 'guojia', 'zhenji'])
    const yf = s.generals[3]
    s.turnSerial = 4
    s.activeGeneralIndex = 3
    yf.hand = [clubCard('plain1')]
    const res: any = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'yanfuren_changzui', cardIds: ['plain1'], targetIndices: [],
    } as any)
    check('长醉：普通手牌当【酒】被拒绝', !!res?.error, res?.error)
    check('长醉：被拒绝后不醉酒', !yf.wineDrunk, yf.wineDrunk)
}

// ── ⑨：AI 侧会给长醉报价（手里有装备牌 + 能出杀 + 敌人值得）
{
    const s: any = build(['liubei', 'sunquan', 'huatuo'], ['yanfuren', 'zhenji', 'guojia'])
    s.turnSerial = 1
    s.activeGeneralIndex = 0
    const yf = s.generals[0]
    yf.hand = [equipCard('ai_eq'), spadeSlash('ai_slash')]
    s.generals[1].hp = 2
    const keys = listPlayOptions(s, AI_PLAYER_ID).map(o => o.key)
    check('长醉：AI 会报价把装备牌当【酒】', keys.includes('yanfuren_changzui'), keys)
}

finishChecks('严夫人·保城/长醉检查')
