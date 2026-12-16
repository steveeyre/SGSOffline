/**
 * 条款补断（第三批）：称贤 / 突袭 / 谦雅 的「次数」条款。
 *
 * 三者都是自有字段记账：称贤 `chengxianCount` + `chengxianPhaseKey`、突袭 `tuxiMouUses`
 * + `tuxiMouTurn`、谦雅 `qianyaDrawPhase`。前两个走公共入口，谦雅②的摸牌确认直接摆
 * pending 调响应处理器（它的闸门只在这一层）。
 */
import { BasicCardName, CardSuit, ResponseType, TurnPhase } from 'sgsoffline-shared'
import { handleRespond, handleUseSkill, maybeZhangliaoMouTuxi } from '../../src/engine/game-actions'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'

console.log('[称贤：出牌阶段限两次]')
{
    const s = build(['zhenji_shan', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'])
    const cx = s.generals[3]
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    cx.hand = [
        card('cx1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('cx2', BasicCardName.PEACH, CardSuit.HEART, 5),
        card('cx3', BasicCardName.PEACH, CardSuit.HEART, 7),
    ]

    const used = (id: string) => {
        s.pendingResponseQueue = []
        const res = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhenji_shan_chengxian' } as any)
        if (res && 'error' in res) return res
        handleRespond(s, HUMAN_PLAYER_ID, { cardIds: [id] } as any)
        return null
    }

    check('称贤：第 1 次可发动', !used('cx1'))
    check('称贤：第 2 次可发动', !used('cx2'))
    const third = used('cx3')
    check('称贤：出牌阶段第 3 次被拒',
        !!third && 'error' in third && String((third as any).error).includes('次数已用完'), third)
    const phaseUses = Object.values(cx.skillUsesByPhase ?? {}).reduce((a, b) => a + b, 0)
    check('称贤：本阶段记账为两次', phaseUses === 2, phaseUses)
}

console.log('[突袭：你的回合内限两次]')
{
    const s = build(['zhangliao_mou', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'])
    const zl = s.generals[3]
    s.turnSerial = 13
    s.activeGeneralIndex = 3
    zl.hand = [card('tx1', BasicCardName.PEACH, CardSuit.HEART, 4)]
    // 需要有手牌的其他角色可拿牌
    s.generals[0].hand = [card('tx2', BasicCardName.PEACH, CardSuit.HEART, 6)]

    zl.tuxiMouTurn = 13
    zl.tuxiMouUses = 0
    maybeZhangliaoMouTuxi(s, zl, ['tx1'])
    check('突袭：本回合未发动过时询问', !!findPending(s, 'zhangliao_mou_tuxi'), queue(s))
    // 真实走一遍：确认 → 选牌弃置，记次在 pickTuxi 末尾
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'ok' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['tx1'] } as any)
    check('突袭：真实发动一次后记一次', zl.tuxiMouUses === 1, zl.tuxiMouUses)

    s.pendingResponseQueue = []
    zl.hand.push(card('tx3', BasicCardName.PEACH, CardSuit.HEART, 8))
    s.generals[0].hand = [card('tx4', BasicCardName.PEACH, CardSuit.HEART, 9)]
    maybeZhangliaoMouTuxi(s, zl, ['tx3'])
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'ok' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['tx3'] } as any)
    check('突袭：真实发动两次后记满两次', zl.tuxiMouUses === 2, zl.tuxiMouUses)

    s.pendingResponseQueue = []
    zl.hand.push(card('tx5', BasicCardName.PEACH, CardSuit.HEART, 10))
    s.generals[0].hand = [card('tx6', BasicCardName.PEACH, CardSuit.HEART, 11)]
    maybeZhangliaoMouTuxi(s, zl, ['tx5'])
    check('突袭：本回合已发动两次时不再询问', !findPending(s, 'zhangliao_mou_tuxi'), queue(s))
}

console.log('[谦雅：每阶段限一次]')
{
    const s = build(['sunqian_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'])
    const qy = s.generals[3]
    s.turnPhase = TurnPhase.ACTION
    s.deck = Array.from({ length: 12 }, (_, i) => card('qy' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    const before = qy.hand.length

    const drawPending = () => ({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 3,
        context: { skillId: 'sunqian_jie_qianya_draw', skillName: '谦雅' },
    })

    s.pendingResponseQueue = [drawPending() as any]
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('谦雅：本阶段首次确认可摸一张', qy.hand.length === before + 1, qy.hand.length)

    s.pendingResponseQueue = [drawPending() as any]
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('谦雅：同一阶段第二次确认不再摸牌', qy.hand.length === before + 1, qy.hand.length)
    check('谦雅：记下本阶段已摸过', typeof qy.qianyaDrawPhase === 'string', qy.qianyaDrawPhase)
}

finishChecks('条款补断：称贤 / 突袭 / 谦雅')
