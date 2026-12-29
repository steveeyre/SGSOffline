/**
 * 单机引擎回归检查：虚拟牌的距离 / 次数口径（npm run check --workspace=client）
 *
 * 口径：技能效果里点名了这张牌的目标角色、且没写“无距离/不计入次数”之类标注，
 * 使用者对其使用此牌就不受距离与次数限制；否则（包括转化出来的实体牌）照常受距离、
 * 照常计入次数上限（出牌阶段一张【杀】、每回合一张【酒】）。
 */
import { BasicCardName, CardSuit, ResponseType, TurnPhase } from 'sgsoffline-shared'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'
import { handleRespond, handleUseSkill } from '../../src/engine/game-actions'
import { chooseBingjiCard } from '../../src/engine/game-actions/skill-asks-branches'
import { performChengqiUse } from '../../src/engine/game-actions/skill-resolve'
import { getAttackRange } from '../../src/engine/game-state'
import { HUMAN_PLAYER_ID, AI_PLAYER_ID } from '../../src/engine/local-match'

// buildMatch(人类阵容, AI 阵容) 的座位是 AI 0-2 / 人类 3-5，两边相隔 3 格
const ME = 3
const FOE = 0

console.log('[虚拟牌次数口径：点名目标 ⇒ 无距离、不计次数；未点名 ⇒ 照常受限]')

{
    // 抚蛮（马忠）：原文只写「其将此牌视为【杀】使用」，没点名目标 ⇒ 仍有距离限制。
    const s = build(['mazhong', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1401)
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 1
    s.activeGeneralIndex = ME
    const mz = s.generals[ME]
    mz.hand = [card('fm-1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    const recipient = s.generals[FOE]
    const receiverHandBefore = recipient.hand.length

    handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'mazhong_fuman', targetIndices: [FOE], cardIds: ['fm-1'],
    } as any)
    const ask = findPending(s, 'mazhong_fuman_use')
    check('抚蛮：给牌后由受牌者选择【杀】的目标', !!ask && ask.type === ResponseType.SKILL_CHOOSE_TARGET)

    const far = getAttackRange(recipient, mz, s.generals)
    const slashBefore = s.attackUsedThisTurn
    handleRespond(s, AI_PLAYER_ID, { targetIndex: ME } as any)
    const log = s.log.map((l: any) => l.text).join('\n')
    check('抚蛮：目标在攻击范围外（距离 3）时这张【杀】用不出来',
        !far.inRange && log.includes('无法使用【杀】'), `${far.distance}/${far.inRange}`)
    check('抚蛮：用不出来的牌退回受牌者手里',
        recipient.hand.some((c: any) => c.id === 'fm-1'), recipient.hand.map((c: any) => c.id))
    check('抚蛮：这张【杀】没成立，也就不占出杀次数，且未进入【闪】的响应',
        s.attackUsedThisTurn === slashBefore && !s.pendingResponseQueue.some((q: any) => q.type === ResponseType.DODGE),
        `${slashBefore} -> ${s.attackUsedThisTurn}`)
}

{
    // 伪溃（SP曹仁）：失去 1 点体力并观看目标手牌，获得其中一张，然后视为对其使用一张不计次数【杀】
    const s = build(['caoren_sp', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1402)
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 1
    s.activeGeneralIndex = ME
    s.generals[ME].hand = []
    s.generals[FOE].hand = [
        card('wk-dodge', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('wk-atk', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ]
    const before = s.attackUsedThisTurn
    const wkUse = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'caoren_weikui', targetIndices: [FOE] } as any)
    check('伪溃：发动后先进入获得目标手牌的询问',
        !(wkUse && 'error' in wkUse) && !!findPending(s, 'caoren_weikui_pick'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['wk-atk'] } as any)
    check('伪溃：获得目标的一张手牌', s.generals[ME].hand.some(c => c.id === 'wk-atk')
        && !s.generals[FOE].hand.some(c => c.id === 'wk-atk'),
        s.generals[ME].hand.map(c => c.id))
    check('伪溃：随后视为使用【杀】，目标收到【闪】的询问',
        s.pendingResponseQueue.some((q: any) => q.type === ResponseType.DODGE), queue(s))
    check('伪溃：这张【杀】不计入出杀次数', s.attackUsedThisTurn === before,
        `${before} -> ${s.attackUsedThisTurn}`)
}

{
    // 秉纪（SP赵俨）：原文点名目标 ⇒ 候选不再按攻击范围过滤，且远距离出杀能进入结算
    const s = build(['zhaoyan_sp', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1403)
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 1
    s.activeGeneralIndex = ME
    const me = s.generals[ME]
    const target = s.generals[FOE]
    const before = s.attackUsedThisTurn
    const pending = {
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: ME,
        context: { skillId: 'zhaoyan_sp_bingji_choice' },
    } as any
    chooseBingjiCard(s, me, pending, { action: 'slash', targetIndices: [FOE] } as any)
    const far = getAttackRange(me, target, s.generals)
    const log = s.log.map((l: any) => l.text).join('\n')
    check('秉纪：远距离目标也能被视为【杀】的目标',
        !far.inRange && !log.includes('距离太远'), `${far.distance}/${far.inRange}`)
    check('秉纪：这张【杀】不计入出杀次数', s.attackUsedThisTurn === before,
        `${before} -> ${s.attackUsedThisTurn}`)
}

{
    // 视为使用【酒】：不指定目标 ⇒ 每回合一张，且计入次数上限（承启为例）
    const s = build(['zhongyao_zu', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1404)
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 1
    s.activeGeneralIndex = ME
    const owner = s.generals[ME]
    performChengqiUse(s, owner, BasicCardName.WINE, ME)
    check('承启：第一次视为【酒】生效', owner.wineDrunk === true, String(owner.wineDrunk))
    check('承启：这次【酒】被记进本回合的基本牌使用',
        (owner.basicUsedThisTurn ?? []).includes(BasicCardName.WINE), owner.basicUsedThisTurn)
    // 酒的加伤被下一张【杀】消耗掉以后，本回合仍然不能再喝第二口
    owner.wineDrunk = false
    const logBefore = s.log.length
    performChengqiUse(s, owner, BasicCardName.WINE, ME)
    const tail = s.log.slice(logBefore).map((l: any) => l.text).join('\n')
    check('承启：加伤被消耗后本回合仍不能再视为使用【酒】', tail.includes('已使用过【酒】'), tail)
    check('承启：第二次没有真的把酒喝上', owner.wineDrunk === false, String(owner.wineDrunk))
}

finishChecks('虚拟牌距离与次数检查')
