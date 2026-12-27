/**
 * 管辂 · 稽疑 / 观象（第三十一批，2026-12-15）。
 *
 * 覆盖：定义与池成员；出牌阶段发起稽疑（先问观象）；赢一轮后可换人继续；
 * 没赢直接进组合；组合「目标取一张牌、效果取另一张牌」的合法性交集；
 * 桃／五谷的目标组合结算；闪电判定 ♠2–9 造成 3 点雷电伤害、♥ 无伤害；
 * 观象空手牌也能拼点（牌堆顶接手）；受到 1 点伤害后的询问。
 */
import {
    BasicCardName, CardCategory, CardSuit, ResponseType, TrickCardName, TrickType, TurnPhase,
} from 'sgsoffline-shared'
import { dealDamage, handleRespond, handleUseSkill } from '../../src/engine/game-actions'
import { composeTargets, resolveJiyiJudge } from '../../src/engine/game-actions/guanlu-skills'
import { BRAWL_POOL_IDS, getGeneralById } from '../../src/engine/generals'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'

const slash = (id: string, suit: CardSuit = CardSuit.SPADE, value = 9) =>
    card(id, BasicCardName.ATTACK, suit, value)
const dodge = (id: string, suit: CardSuit = CardSuit.HEART, value = 3) =>
    card(id, BasicCardName.DODGE, suit, value)
const peach = (id: string, suit: CardSuit = CardSuit.HEART, value = 5) =>
    card(id, BasicCardName.PEACH, suit, value)
const harvest = (id: string, suit: CardSuit = CardSuit.DIAMOND, value = 4) =>
    card(id, TrickCardName.HARVEST, suit, value, CardCategory.TRICK, { trickType: TrickType.INSTANT })

/** 管辂在 generals[3]；对手 0~2，队友 4/5 */
const setup = (seed: number) => {
    const s = build(['guanlu', 'zhangfei', 'lvmeng_jie'], ['sunquan', 'machao', 'huatuo'], seed)
    s.pendingResponseQueue = []
    s.turnSerial = 31
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.generals[0].hand = [slash('foe-a', CardSuit.CLUB, 3)]
    s.generals[1].hand = [slash('foe-b', CardSuit.CLUB, 13)]
    s.generals[2].hand = []
    s.generals[4].hand = []
    s.generals[5].hand = []
    s.deck = Array.from({ length: 10 }, (_, i) => dodge(`gl-deck-${i}`, CardSuit.HEART, (i % 9) + 2))
    return { s, gl: s.generals[3], foe: s.generals[0], foe2: s.generals[1] }
}

// ── ①：定义与池成员 ────────────────────────────────────────
{
    const def = getGeneralById('guanlu')!
    check('管辂：体力上限3、势力魏', def?.maxHp === 3 && def?.kingdom === 'wei',
        `${def?.maxHp}/${def?.kingdom}`)
    check('管辂：稽疑 + 观象', def?.skills.map(s => s.id).join(',') === 'guanlu_jiyi,guanlu_guanxiang',
        def?.skills.map(s => s.id))
    check('管辂在乱斗池', BRAWL_POOL_IDS.includes('guanlu'))
}

// ── ②：出牌阶段发起 → 观象先问 → 赢后换人 → 没赢进组合 ─────
{
    const { s, gl, foe, foe2 } = setup(9901)
    gl.hp = 2
    gl.hand = [slash('gl-a', CardSuit.SPADE, 12), peach('gl-b', CardSuit.HEART, 5)]
    const use = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'guanlu_jiyi', targetIndices: [0] } as any)
    check('稽疑：出牌阶段可以发动', !use, use ?? queue(s))
    check('稽疑：选牌前先问【观象】', !!findPending(s, 'guanlu_guanxiang'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    const pick1 = findPending(s, 'pindian')
    check('稽疑：发起方先选拼点牌', pick1?.targetGeneralIndex === 3, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', cardIds: ['gl-a'] } as any)
    check('稽疑：对方接着选牌', findPending(s, 'pindian')?.targetGeneralIndex === 0, queue(s))
    handleRespond(s, AI_PLAYER_ID, { action: 'confirm', cardIds: ['foe-a'] } as any)
    check('稽疑：赢了之后问「继续 / 结束」', !!findPending(s, 'guanlu_jiyi_again'), queue(s))
    check('稽疑：本轮两张拼点牌都记进 guanluJiyiCards',
        (gl.guanluJiyiCards ?? []).length === 2, (gl.guanluJiyiCards ?? []).map(c => c.id))

    handleRespond(s, HUMAN_PLAYER_ID, { action: 'continue' } as any)
    const again = findPending(s, 'guanlu_jiyi_target')
    check('稽疑：继续时可以换人（目标候选取所有有手牌的其他角色）',
        !!again && JSON.stringify((again.context as any).candidateIndices) === '[1]', queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [1] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)   // 第二轮的观象
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', cardIds: ['gl-b'] } as any)
    handleRespond(s, AI_PLAYER_ID, { action: 'confirm', cardIds: ['foe-b'] } as any)
    const effectAsk = findPending(s, 'guanlu_jiyi_effect')
    check('稽疑：没赢就直接进组合（不再问继续）',
        !findPending(s, 'guanlu_jiyi_again') && !!effectAsk, queue(s))
    const effectOptions = ((effectAsk?.context as any)?.options ?? []).map((o: any) => o.action)
    check('稽疑：效果牌只给基本牌与普通锦囊（4 张拼点牌里排除不了「杀／桃／闪／五谷」）',
        effectOptions.length === 4, effectOptions)
    check('稽疑：四张拼点牌都进记录', (gl.guanluJiyiCards ?? []).length === 4,
        (gl.guanluJiyiCards ?? []).map(c => c.id))

    // 效果取【桃】、目标取【五谷丰登】→ 目标集合 = 五谷全集 ∩ 桃 {自己} = 自己
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'gl-b' } as any)
    const targetAsk = findPending(s, 'guanlu_jiyi_target_card')
    check('稽疑：接着问目标牌', !!targetAsk, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'foe-b' } as any)
    check('稽疑：组合出【桃】并按目标牌的五谷取目标（只回自己 1 点体力）',
        gl.hp === 3, gl.hp)
    // 判定：最后一轮赢家是马超（管辂没赢），由其组判定牌
    const suitAsk = findPending(s, 'guanlu_jiyi_judge_suit')
    check('稽疑：由最后一轮赢家组【闪电】判定牌', suitAsk?.targetGeneralIndex === 1, queue(s))
    handleRespond(s, AI_PLAYER_ID, { action: CardSuit.SPADE } as any)
    check('稽疑：选完花色再选点数', !!findPending(s, 'guanlu_jiyi_judge_value'), queue(s))
    handleRespond(s, AI_PLAYER_ID, { action: '12' } as any)
    check('稽疑：判定 ♠12 未命中，不掉血', gl.hp === 3, gl.hp)
    check('稽疑：结算完清空记录',
        !gl.guanluJiyiActive && (gl.guanluJiyiCards ?? []).length === 0,
        `${gl.guanluJiyiActive}/${(gl.guanluJiyiCards ?? []).length}`)
}

// ── ③：组合目标的合法性交集（五谷取目标 × 杀取效果）──────────
{
    const { s, gl } = setup(9902)
    const targets = composeTargets(s, gl, slash('c-eff'), harvest('c-tgt'))
    check('组合：五谷取目标 + 杀取效果 = 全场除自己',
        JSON.stringify(targets) === JSON.stringify([0, 1, 2, 4, 5]), targets)
    const selfOnly = composeTargets(s, gl, peach('c-peach'), harvest('c-tgt2'))
    check('组合：五谷取目标 + 桃取效果 = 只有自己', JSON.stringify(selfOnly) === '[3]', selfOnly)
    const empty = composeTargets(s, gl, peach('c-peach2'), dodge('c-dodge'))
    check('组合：闪既不是基本牌效果也没有目标模板 → 空集', empty.length === 0, empty)
}

// ── ④：闪电判定 ♠2–9 命中 / ♥ 不命中 ─────────────────────
{
    const { s, gl } = setup(9903)
    gl.maxHp = 8
    gl.hp = 8
    gl.guanluJiyiCards = [slash('j1', CardSuit.SPADE, 5)]
    resolveJiyiJudge(s, gl, CardSuit.SPADE, 5)
    check('稽疑：判定 ♠5 命中，受到 3 点雷电伤害', gl.hp === 5, gl.hp)

    const t2 = setup(9904)
    t2.gl.maxHp = 8
    t2.gl.hp = 8
    t2.gl.guanluJiyiCards = [peach('j2', CardSuit.HEART, 5)]
    resolveJiyiJudge(t2.s, t2.gl, CardSuit.HEART, 5)
    check('稽疑：判定 ♥5 未命中，不掉血', t2.gl.hp === 8, t2.gl.hp)
}

// ── ⑤：观象——空手牌也能拼点，牌堆顶的牌接手 ────────────────
{
    const { s, gl, foe } = setup(9905)
    gl.hand = []
    const top = s.deck[0]
    const use = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'guanlu_jiyi', targetIndices: [0] } as any)
    check('观象：没有手牌也能发动稽疑', !use, use ?? queue(s))
    check('观象：先问是否用牌堆顶的牌', !!findPending(s, 'guanlu_guanxiang'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('观象：确认后消耗牌堆顶一张', s.deck[0]?.id !== top.id && s.deck.length === 9, s.deck.length)
    check('观象：改为由对方选牌', findPending(s, 'pindian')?.targetGeneralIndex === 0, queue(s))
    handleRespond(s, AI_PLAYER_ID, { action: 'confirm', cardIds: ['foe-a'] } as any)
    check('观象：牌堆顶的点数参与比较（有话术记录）',
        JSON.stringify(s.log).includes('观象'), JSON.stringify(s.log).slice(-200))
    check('观象：对方的牌也进了拼点记录', (gl.guanluJiyiCards ?? []).length === 2,
        (gl.guanluJiyiCards ?? []).map(c => c.id))
}

// ── ⑥：受到 1 点伤害后询问 ────────────────────────────────
{
    const { s, gl } = setup(9906)
    gl.hand = [slash('dm1')]
    dealDamage(s, null, gl, 1)
    const ask = findPending(s, 'guanlu_jiyi_damage')
    check('稽疑：受到 1 点伤害后问是否拼点', !!ask, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('稽疑：确认后进入选拼点对象', !!findPending(s, 'guanlu_jiyi_target'), queue(s))
}

// ── ⑦：群伤中受伤 → 稽疑整条询问链排在下一个目标响应之前 ─────
// 复现：界祝融【南蛮入侵】→ 管辂未出【杀】受伤 → 全队还剩族吴苋待响应。
// 改前稽疑的确认（push 入队）排在族吴苋的 AOE_ATTACK 之后，后续选目标/拼点也同样被压后，
// 表现为族吴苋先响应南蛮；改后整条稽疑链都在队首结算完。
{
    const { s, gl } = setup(9907)
    gl.hand = [slash('dm2', CardSuit.HEART, 9)]
    // 先压一条「下一个目标待响应」的占位，模拟群伤半途的队列
    s.pendingResponseQueue.push({
        type: ResponseType.AOE_ATTACK,
        targetGeneralIndex: 0,
        context: {
            sourceGeneralIndex: 1, sourceCardId: 'naman', needsNegate: true,
            trickCardName: TrickCardName.BARBARIANS, trickTargetName: '族吴苋',
        },
    } as any)
    const sentinel = s.pendingResponseQueue[0]
    dealDamage(s, s.generals[1], gl, 1)
    check('稽疑：群伤中受伤后，询问插在下一个目标响应之前',
        (s.pendingResponseQueue[0]?.context as any)?.skillId === 'guanlu_jiyi_damage'
            && s.pendingResponseQueue[s.pendingResponseQueue.length - 1] === sentinel,
        queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('稽疑：确认后选拼点目标仍排在队首（不落到下一个目标之后）',
        (s.pendingResponseQueue[0]?.context as any)?.skillId === 'guanlu_jiyi_target'
            && s.pendingResponseQueue[s.pendingResponseQueue.length - 1] === sentinel,
        queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [0] } as any)
    check('稽疑：拼点前的观象询问也排在队首',
        (s.pendingResponseQueue[0]?.context as any)?.skillId === 'guanlu_guanxiang'
            && s.pendingResponseQueue[s.pendingResponseQueue.length - 1] === sentinel,
        queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('稽疑：选拼点牌排在下一个目标响应之前',
        s.pendingResponseQueue[0]?.targetGeneralIndex === 3
            && s.pendingResponseQueue[s.pendingResponseQueue.length - 1] === sentinel,
        queue(s))
}

finishChecks('管辂')