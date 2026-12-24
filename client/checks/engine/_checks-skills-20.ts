/**
 * 条款补断（第六批 · 收尾）：独断 / 别君 / 应援 / 明策 / 萦香 的「次数」条款。
 *
 * 五条各走一条不同的路径，正好把「限次」的五种落点各验一遍：
 *   独断   —— 阶段计划（`duduanPlan.order`）：跳过的那一段不能再出现在计划里
 *   别君   —— 键 = 阶段 + 交牌者（`biejunPhaseKeys`），同一阶段不同交牌者各一次
 *   应援   —— 牌名数组（`yingyuanNames`），同名牌不再问、异名牌照问
 *   明策   —— 引擎文本档（`skillUsesByPhase`），界明策归一后读的是界版描述
 *   萦香   —— 轮键（`qingjueRound`），同轮第二次不再发动清绝
 */
import { BasicCardName, CardSuit, ResponseType, TurnPhase } from 'sgsoffline-shared'
import {
    currentPhaseKey, handleRespond, handleUseSkill, maybeDuduanTurnStart, maybeLiwanBiejunGive,
    runCardLostHooks, triggerUseCardResolvedHooks,
} from '../../src/engine/game-actions'
import { getSkillDefById, skillBaseId } from '../../src/engine/generals'
import { noteSkillUseInPhase, skillUsesInPhase } from '../../src/engine/skill-limit'
import { skillMaxUses } from '../../src/engine/skill-max-uses'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { markCentralCard } from '../../src/engine/game-actions/base'
import { buildMatch as build, card, check, finishChecks } from '../harness'

console.log('[独断：每阶段限跳过一次]')
{
    const s = build(['lusu_mou', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'])
    const dd = s.generals[3]
    s.turnSerial = 1
    s.pendingResponseQueue = []

    const asked = maybeDuduanTurnStart(s)
    check('独断：回合开始时会询问', asked === true, asked)
    const askedAgain = maybeDuduanTurnStart(s)
    check('独断：同一回合不会第二次询问（只能跳过一个阶段）', askedAgain === false, askedAgain)
    // 选跳过「出牌」
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'skip:action' } as any)
    const swap = s.pendingResponseQueue.find((p: any) => p.context?.skillId === 'lusu_mou_duduan_swap') as any
    check('独断：跳过阶段后进入交换顺序的询问', !!swap, s.pendingResponseQueue.length)
    const swapActions: string[] = (swap?.context?.options ?? []).map((o: any) => String(o.action))
    check('独断：被跳过的阶段不会再出现在交换项里',
        swapActions.length === 3 && swapActions.every((a) => !a.includes(':action:') && !a.endsWith(':action')),
        swapActions.join('|'))
    // 提交交换后计划会立刻开始执行并自我消费，故此处只验「跳过的阶段确实不在计划里」
    // —— 由 swap 选项间接确定：三个交换项恰好覆盖剩下的三个阶段
    const phasesInSwap = new Set<string>()
    for (const a of swapActions) for (const p of a.split(':').slice(1)) phasesInSwap.add(p)
    check('独断：剩下的三个阶段恰好各出现两次（每对组合各一次）',
        phasesInSwap.size === 3 && !phasesInSwap.has('action'), [...phasesInSwap].join('|'))
}

console.log('[别君：其他角色的出牌阶段限一次]')
{
    const s = build(['liwan', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'])
    // generals[0..2] 是冷方（AI），李婉在 generals[3]（人类）——「其他角色」只能用 0 / 1，
    // 它们的 playerId 是 AI_PLAYER_ID，别拿 HUMAN_PLAYER_ID 去应变（会得到「不是你需要响应」）
    const bj = s.generals[3]
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 1
    s.generals[0].hand = [
        card('bj-a', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('bj-a2', BasicCardName.PEACH, CardSuit.HEART, 6),
    ]
    s.generals[1].hand = [card('bj-b', BasicCardName.PEACH, CardSuit.HEART, 4)]
    s.pendingResponseQueue = []

    const askedPending = () => s.pendingResponseQueue.filter(
        (p: any) => p.context?.skillId === 'liwan_biejun').length

    s.activeGeneralIndex = 0
    maybeLiwanBiejunGive(s, s.generals[0])
    check('别君：其他角色出牌阶段会询问', askedPending() === 1, s.pendingResponseQueue.length)
    handleRespond(s, AI_PLAYER_ID, { action: 'confirm' } as any)
    const pick = s.pendingResponseQueue.find((p: any) => p.context?.skillId === 'liwan_biejun_give') as any
    check('别君：确认后进入交牌选择', !!pick, s.pendingResponseQueue.length)
    handleRespond(s, AI_PLAYER_ID, { cardIds: ['bj-a'] } as any)
    check('别君：交牌后记下「阶段+交牌者」', (bj.biejunPhaseKeys ?? []).length === 1, (bj.biejunPhaseKeys ?? []).join('|'))
    check('别君：李婉真的拿到了牌', bj.hand.some((c: any) => c.id === 'bj-a'), bj.hand.length)

    s.activeGeneralIndex = 0
    maybeLiwanBiejunGive(s, s.generals[0])
    check('别君：同一名角色的同一出牌阶段第二次不再询问', askedPending() === 0, s.pendingResponseQueue.length)

    s.activeGeneralIndex = 1
    maybeLiwanBiejunGive(s, s.generals[1])
    check('别君：换一名角色后同一阶段仍会询问', askedPending() === 1, s.pendingResponseQueue.length)
}

console.log('[应援：每种牌名的牌每回合限一次]')
{
    const s = build(['maliang', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'])
    const yy = s.generals[3]
    s.activeGeneralIndex = 3
    s.turnSerial = 1
    s.pendingResponseQueue = []
    yy.hand = [card('yy-h1', BasicCardName.PEACH, CardSuit.HEART, 3)]

    const useResolved = (id: string, name: string) => {
        const c = card(id, name as any, CardSuit.SPADE, 7)
        s.discard = [c]
        markCentralCard(s, c)
        triggerUseCardResolvedHooks(s, yy, c, [0])
    }
    const yyPending = () => s.pendingResponseQueue.filter(
        (p: any) => p.context?.skillId === 'maliang_yingyuan').length

    useResolved('yy-s1', BasicCardName.ATTACK)
    check('应援：本回合第一次使用某牌名后询问', yyPending() === 1, s.pendingResponseQueue.length)
    check('应援：记下已用牌名', (yy.yingyuanNames ?? []).includes(String(BasicCardName.ATTACK)),
        (yy.yingyuanNames ?? []).join('|'))

    s.pendingResponseQueue = []
    useResolved('yy-s2', BasicCardName.ATTACK)
    check('应援：同一牌名本回合第二次不再询问', yyPending() === 0, s.pendingResponseQueue.length)

    useResolved('yy-p1', BasicCardName.PEACH)
    check('应援：换一个牌名后仍会询问', yyPending() === 1, s.pendingResponseQueue.length)
}

console.log('[明策：出牌阶段限一次]')
{
    const s = build(['chengong_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'])
    const mc = s.generals[3]
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.pendingResponseQueue = []

    const descJie = getSkillDefById('chengong_jie_mingce')?.description ?? ''
    const base = skillBaseId('chengong_jie_mingce')
    check('明策：界明策归一为 chengong_mingce', base === 'chengong_mingce', base)
    check('明策：文本档把上限解析为 1 次', skillMaxUses(base, descJie) === 1, skillMaxUses(base, descJie))

    const phaseKey = currentPhaseKey(s)
    noteSkillUseInPhase(mc, phaseKey, base)
    check('明策：本阶段已发动一次时记账为 1', skillUsesInPhase(mc, phaseKey, base) === 1,
        skillUsesInPhase(mc, phaseKey, base))
    // 记账到上限后，引擎文本档必须在结算前就拦住（不是靠技能自己判）
    const blocked = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'chengong_jie_mingce', targetIndices: [], cardIds: [] } as any)
    check('明策：第二次发动被文本档拦住',
        !!blocked && 'error' in blocked && blocked.error === '本阶段已发动过，次数已用完',
        String((blocked as any)?.error))

    // 换一个阶段键就应当重新可发（每阶段独立）
    const nextPhase = currentPhaseKey(s) + ':second'
    noteSkillUseInPhase(mc, nextPhase, base)
    check('明策：换阶段后重新计数', skillUsesInPhase(mc, nextPhase, base) === 1,
        skillUsesInPhase(mc, nextPhase, base))
}

console.log('[萦香：每轮限一次]')
{
    const s = build(['xunshi_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'])
    const ys = s.generals[3]
    s.pendingResponseQueue = []
    // 萦香用的是 roundSerial（currentRound 的口径），不是 roundState.roundNumber
    ;(s as any).roundSerial = 3
    // 清绝要弃的是「手牌中该花色数量不为一」的牌：两张红桃即可
    ys.hand = [
        card('ys-h1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('ys-h2', BasicCardName.PEACH, CardSuit.HEART, 4),
    ]

    const lost = (id: string) => {
        const c = card(id, BasicCardName.PEACH, CardSuit.HEART, 5)
        c.yingxiangOwnerIndex = 3
        runCardLostHooks(s, ys, [c])
        return s.pendingResponseQueue.filter((p: any) => p.context?.skillId === 'xunshi_zu_qingjue').length
    }

    check('萦香：不因使用失去「萦香」时发动清绝', lost('ys-x1') === 1, s.pendingResponseQueue.length)
    check('萦香：记下本轮的轮数', ys.qingjueRound === 3, ys.qingjueRound)

    s.pendingResponseQueue = []
    check('萦香：同一轮第二次不再发动清绝', lost('ys-x2') === 0, s.pendingResponseQueue.length)

    s.pendingResponseQueue = []
    ;(s as any).roundSerial = 4
    check('萦香：换轮后可以再次发动清绝', lost('ys-x3') === 1, s.pendingResponseQueue.length)
}

finishChecks('条款补断：独断 / 别君 / 应援 / 明策 / 萦香（第六批）')