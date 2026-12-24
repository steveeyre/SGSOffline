/**
 * 条款补断（第五批）：偏宠 / 谦雅 / 慨公 / 乘变 的「条件 · 时机 · 数值」条款。
 *
 * 四条都不是纯次数：
 *   偏宠①「每回合限一次」+ ②「每阶段结束时」→ 检查点闸门（pianchongTurn / pianchongPhaseKey）
 *   谦雅②「交给其他角色的手牌数大于等于你的体力值，则可摸一张」→ respond.ts 的交牌完成分支
 *   慨公②「至少包含三种花色」→ applyKaigongSwap 的花色基数（取牌堆底 n 张）
 *   乘变②「拼点牌点数 +X，X = 当前轮数且至多 4」→ liubei_sp_chengbian_bonus 纯函数
 */
import { BasicCardName, CardSuit, ResponseType } from 'sgsoffline-shared'
import { applyKaigongSwap, handleRespond, liubei_sp_chengbian_bonus } from '../../src/engine/game-actions'
import { maybePianchongPhaseEnd } from '../../src/engine/pianchong'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { markCentralCard } from '../../src/engine/game-actions/base'
import { buildMatch as build, card, check, finishChecks } from '../harness'

/** 本阶段失去一张牌 + 弃牌堆新进一张红牌：满足偏宠的发动条件 */
function armPianchong(s: any, holder: any): void {
    holder.pianchongPhaseIds = ['gone-1']
    holder.pianchongDiscardIds = []
    s.discard = [card('pc-red', BasicCardName.PEACH, CardSuit.HEART, 3)]
    s.discard.forEach((c: any) => markCentralCard(s, c))
}

console.log('[偏宠：每回合限一次 / 每阶段结束时]')
{
    const s = build(['guozhao_shan', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'])
    const pc = s.generals[3]
    s.turnSerial = 1
    s.pendingResponseQueue = []

    armPianchong(s, pc)
    const first = maybePianchongPhaseEnd(s, 'action', { phaseKey: 'P:action' })
    check('偏宠：出牌阶段结束时会询问', first === true, first)
    check('偏宠：询问落在偏宠的确认项上',
        s.pendingResponseQueue.some((p: any) => p.context?.skillId === 'guozhao_shan_pianchong'),
        s.pendingResponseQueue.length)

    armPianchong(s, pc)
    const again = maybePianchongPhaseEnd(s, 'action', { phaseKey: 'P:action' })
    check('偏宠：同一阶段结束只问一次', again === false, again)

    armPianchong(s, pc)
    const nextPhase = maybePianchongPhaseEnd(s, 'draw', { phaseKey: 'P:draw' })
    check('偏宠：换到下一个阶段仍会询问', nextPhase === true, nextPhase)

    armPianchong(s, pc)
    s.deck = [
        card('pc-d1', BasicCardName.PEACH, CardSuit.HEART, 4),
        card('pc-d2', BasicCardName.ATTACK, CardSuit.SPADE, 5),
        card('pc-d3', BasicCardName.DODGE, CardSuit.DIAMOND, 6),
    ]
    check('偏宠：本回合未发动过时仍会询问',
        maybePianchongPhaseEnd(s, 'end', { phaseKey: 'P:end' }) === true, s.pendingResponseQueue.length)
    // 真实点「发动」：记次在确认 handler 里，手设 pianchongTurn 测不到这条
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'yes' } as any)
    check('偏宠：真实发动后记下本回合', pc.pianchongTurn === s.turnSerial, pc.pianchongTurn)

    s.pendingResponseQueue = []
    armPianchong(s, pc)
    const capped = maybePianchongPhaseEnd(s, 'end', { phaseKey: 'P:end' })
    check('偏宠：本回合已发动过时不再询问', capped === false, capped)
}

console.log('[谦雅：交给其他角色的手牌数大于等于你的体力值]')
{
    const giveAway = (picks: number, hp: number) => {
        const s = build(['sunqian_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'])
        const qy = s.generals[3]
        qy.hp = hp
        qy.maxHp = hp
        qy.hand = Array.from({ length: 5 }, (_, i) =>
            card('qy' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
        const before = qy.hand.length
        s.pendingResponseQueue = [{
            type: ResponseType.SKILL_GIVE_CARDS,
            targetGeneralIndex: 3,
            context: { skillId: 'sunqian_qianya', skillName: '谦雅', toIndex: 0, count: 0 },
        } as any]
        handleRespond(s, HUMAN_PLAYER_ID, { cardIds: qy.hand.slice(0, picks).map((c: any) => c.id) } as any)
        const draw = s.pendingResponseQueue.find((p: any) => String(p.context?.skillId ?? '').startsWith('sunqian_')
            && String(p.context?.skillId ?? '').endsWith('qianya_draw')) as any
        return {
            asked: !!draw,
            drawId: draw?.context?.skillId as string | undefined,
            gave: before - qy.hand.length,
        }
    }

    // 同时看手牌差值：交牌分支没跑起来时 asked 也会是 false，只断言 asked 会假绿
    const one = giveAway(1, 4)
    const four = giveAway(4, 4)
    const all = giveAway(5, 3)
    check('谦雅：交出的张数少于体力值时不问摸牌', one.asked === false && one.gave === 1, `${one.gave}张/${one.asked}`)
    check('谦雅：交出的张数不小于体力值时询问摸牌', four.asked === true && four.gave === 4, `${four.gave}张/${four.asked}`)
    check('谦雅：交出的张数不少于体力值时，界版走界版摸牌分支',
        four.drawId === 'sunqian_jie_qianya_draw', String(four.drawId))
    check('谦雅：交出的张数超过体力值同样询问', all.asked === true && all.gave === 5, `${all.gave}张/${all.asked}`)
}

console.log('[慨公：交换的牌至少包含三种花色]')
{
    const swap = (suits: CardSuit[], deckSuits: CardSuit[]) => {
        const s = build(['lidian_ji', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'])
        const kg = s.generals[3]
        kg.hand = suits.map((su, i) => card('kg' + i, BasicCardName.PEACH, su, 3))
        s.deck = deckSuits.map((su, i) => card('dk' + i, BasicCardName.PEACH, su, 3))
        applyKaigongSwap(s, kg, kg, [...kg.hand], true)
        return s.pendingResponseQueue.some((p: any) => p.context?.skillId === 'lidian_ji_kaigong_use')
    }

    check('慨公：牌堆底三张覆盖三种花色时可使用其中一张',
        swap([CardSuit.HEART, CardSuit.DIAMOND, CardSuit.CLUB],
            [CardSuit.HEART, CardSuit.DIAMOND, CardSuit.CLUB]) === true, '3 花色')
    check('慨公：牌堆底只覆盖两种花色时不给使用机会',
        swap([CardSuit.HEART, CardSuit.DIAMOND, CardSuit.HEART],
            [CardSuit.HEART, CardSuit.DIAMOND, CardSuit.HEART]) === false, '2 花色')
}

console.log('[乘变：拼点牌点数 +X，X = 当前轮数且至多 4]')
{
    const bonusAt = (roundNo: number) => {
        const s = build(['liubei_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'])
        // 大回合号故意与轮号错开：实现若取回 roundNumber，这里的 97 会直接把它打红
        ;(s as any).roundState = { roundNumber: 97 }
        // 轮号从 0 起算（第一轮尚未自增），所以「第 N 轮」= roundSerial N-1
        s.roundSerial = roundNo - 1
        return liubei_sp_chengbian_bonus(s)
    }

    check('乘变：第 1 轮加成为 1', bonusAt(1) === 1, bonusAt(1))
    check('乘变：第 3 轮加成为 3', bonusAt(3) === 3, bonusAt(3))
    check('乘变：加成封顶为 4', bonusAt(7) === 4, bonusAt(7))
}

finishChecks('条款补断：偏宠 / 谦雅 / 慨公 / 乘变')
