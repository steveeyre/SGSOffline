/**
 * 单机引擎回归检查：清政（桓阶）——发动时 X 为 3，本回合使用当前手牌无次数限制。
 * 覆盖：手牌【杀】不计入出杀次数、【酒】可重复使用、跨回合失效、未发动时仍每回合一次。
 */
import {
    BasicCardName, CardCategory, CardSuit, EquipmentCardName, EquipSlot, Faction, TurnPhase,
} from 'sgsoffline-shared'
import { handleRespond, handleUseCard } from '../../src/engine/game-actions'
import { maybeHuanjieQingzheng } from '../../src/engine/game-actions/huanjie-skills'
import { drinkVirtualWine, qingzhengHandFreeThisTurn, wineUsableThisTurn } from '../../src/engine/game-actions/base'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'

console.log('[清政：X=3 时本回合使用当前手牌不限次数]')
{
    // X 为「体力值 / 手牌数 / 装备区牌数中为 1 的数量」：体力 1、手牌 1、装备 1 → X=3
    const setup = () => {
        const s = build(['huanjie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 4001)
        s.turnSerial = 1
        s.turnPhase = TurnPhase.ACTION
        s.activePlayerFaction = Faction.WARM
        s.activeGeneralIndex = 3
        const hj = s.generals[3]
        hj.hp = 1
        hj.hand = [card('hj-fill', BasicCardName.PEACH, CardSuit.HEART, 12)]
        hj.equip.plus_horse = card('hj-horse', EquipmentCardName.PLUS_HORSE, CardSuit.HEART, 5,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.PLUS_HORSE })
        s.deck = [
            card('hj-d1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
            card('hj-d2', BasicCardName.ATTACK, CardSuit.CLUB, 8),
            card('hj-d3', BasicCardName.WINE, CardSuit.DIAMOND, 9),
            ...Array.from({ length: 10 }, (_, i) =>
                card(`hj-x${i}`, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1)),
        ]
        s.pendingResponseQueue = []
        return { s, hj }
    }

    {
        const { s, hj } = setup()
        maybeHuanjieQingzheng(s, hj)
        check('清政：X=3 时询问选项', !!findPending(s, 'huanjie_qingzheng'), queue(s))
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'draw' } as any)
        check('清政：选择摸3张', hj.hand.length === 4, hj.hand.length)
        check('清政：记录本回合手牌免限', qingzhengHandFreeThisTurn(s, hj), hj.qingzhengFreeHandTurn)

        const first = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'hj-d1', targetIndices: [2] } as any)
        s.pendingResponseQueue = []
        check('清政：手牌【杀】可以使用', !(first && 'error' in first), first)
        check('清政：手牌【杀】不计入出杀次数', s.attackUsedThisTurn === 0, s.attackUsedThisTurn)
        const second = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'hj-d2', targetIndices: [2] } as any)
        s.pendingResponseQueue = []
        check('清政：第二张【杀】仍可以出', !(second && 'error' in second), second)
        check('清政：两张【杀】后出杀次数仍为 0', s.attackUsedThisTurn === 0, s.attackUsedThisTurn)

        hj.hand.push(card('hj-w2', BasicCardName.WINE, CardSuit.DIAMOND, 3))
        const wine1 = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'hj-d3', targetIndices: [] } as any)
        check('清政：第一口【酒】可以使用', !(wine1 && 'error' in wine1), wine1)
        check('清政：喝酒后进入醉酒', hj.wineDrunk === true, hj.wineDrunk)
        const wine2 = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'hj-w2', targetIndices: [] } as any)
        check('清政：第二口【酒】仍可以使用', !(wine2 && 'error' in wine2), wine2)

        // 免限只在发动的那一个回合
        s.turnSerial = 2
        check('清政：换回合后手牌免限失效', !qingzhengHandFreeThisTurn(s, hj), hj.qingzhengFreeHandTurn)
        // 【酒】按阶段计：换回合进入新阶段，酒状态由回合开始清掉，额度恢复一次；同阶段第二口仍被拒
        hj.wineDrunk = false
        check('清政：换回合后【酒】进入新阶段恢复一次额度', wineUsableThisTurn(s, hj), { key: hj.wineUsedPhaseKey, turn: s.turnSerial })
        hj.wineUsedPhaseKey = `${s.turnSerial ?? 0}:${s.turnPhase}:${s.actionPhaseSerial ?? 0}`
        check('清政：换回合后同阶段第二口【酒】被拒', !wineUsableThisTurn(s, hj), hj.wineUsedPhaseKey)
    }

    {
        // 对照：没有发动清政时，第二口【酒】仍被引擎拒绝
        const { s, hj } = setup()
        hj.hand = [
            card('n-w1', BasicCardName.WINE, CardSuit.DIAMOND, 9),
            card('n-w2', BasicCardName.WINE, CardSuit.DIAMOND, 3),
        ]
        const wine1 = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'n-w1', targetIndices: [] } as any)
        const wine2 = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'n-w2', targetIndices: [] } as any)
        check('对照：未发动清政时第二口【酒】被拒',
            !(wine1 && 'error' in wine1) && !!wine2 && 'error' in wine2, wine2)
    }
}

console.log('[【酒】的次数按出牌阶段计：每阶段限一次，同回合的额外出牌阶段重新给额度]')
{
    const s = build(['huanjie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 4002)
    s.turnSerial = 1
    s.turnPhase = TurnPhase.ACTION
    s.activePlayerFaction = Faction.WARM
    s.activeGeneralIndex = 3
    const hj = s.generals[3]
    hj.hand = [
        card('ph-w1', BasicCardName.WINE, CardSuit.DIAMOND, 9),
        card('ph-w2', BasicCardName.WINE, CardSuit.DIAMOND, 3),
    ]
    s.pendingResponseQueue = []
    const w1 = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'ph-w1', targetIndices: [] } as any)
    check('酒：本阶段第一口可以使用', !(w1 && 'error' in w1), w1)
    const w1b = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'ph-w2', targetIndices: [] } as any)
    check('酒：同阶段第二口被拒', !!w1b && 'error' in w1b, w1b)
    hj.wineDrunk = false // 模拟【酒】的增益已被本回合下一张【杀】消耗
    check('酒：同阶段增益被消耗后仍不能再喝', !wineUsableThisTurn(s, hj), { key: hj.wineUsedPhaseKey, serial: s.actionPhaseSerial })
    s.actionPhaseSerial = (s.actionPhaseSerial ?? 0) + 1 // 进入同一回合的第二个出牌阶段（殿军/贵相/观微）
    check('酒：同回合的第二个出牌阶段重新给一次额度', wineUsableThisTurn(s, hj), { key: hj.wineUsedPhaseKey, serial: s.actionPhaseSerial })
    const w2 = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'ph-w2', targetIndices: [] } as any)
    check('酒：额外出牌阶段可以再喝一口', !(w2 && 'error' in w2), w2)
    hj.wineDrunk = false
    check('酒：新阶段喝过之后再次受限', !wineUsableThisTurn(s, hj), { key: hj.wineUsedPhaseKey, serial: s.actionPhaseSerial })
    // 「每阶段限一次」不限于出牌阶段：结束阶段（如 SP 蔡文姬【默识】在结束阶段使用【酒】）同样是新作用域
    hj.wineDrunk = true // 出牌阶段的酒增益尚未被【杀】消耗，也不影响新阶段的额度
    s.turnPhase = TurnPhase.TURN_END
    check('酒：结束阶段重新给一次额度（不受上一阶段酒状态影响）', wineUsableThisTurn(s, hj), { key: hj.wineUsedPhaseKey, phase: s.turnPhase })
    const wEnd = drinkVirtualWine(s, hj)
    check('酒：结束阶段视为使用【酒】成立', wEnd && hj.wineDrunk === true, { wEnd, drunk: hj.wineDrunk, key: hj.wineUsedPhaseKey })
    check('酒：结束阶段用过之后同阶段再次受限', !wineUsableThisTurn(s, hj), { key: hj.wineUsedPhaseKey, phase: s.turnPhase })
    s.turnPhase = TurnPhase.TURN_START
    check('酒：进入下一个阶段（下回合开始）又恢复额度', wineUsableThisTurn(s, hj), s.turnPhase)
}
finishChecks('清政检查')
