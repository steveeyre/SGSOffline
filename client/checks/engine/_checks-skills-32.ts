/**
 * 条款补断（第十五批）：周处【义烈】、势田丰【死谏】、谋大乔【流离】。
 *
 * 义烈：「当你需要使用基本牌时（**每种基本牌每轮限一次**），你可以将两张颜色相同的手牌当此牌使用」
 * 死谏：「每回合限两次，当你失去最后一张手牌后，或者当你进入濒死状态时……」
 * 流离：「每回合限一次，当你成为其他角色使用【杀】的目标时，你可以弃置一张牌，
 *        将此【杀】转移给你攻击范围内的另一名其他角色」
 *
 * 本批抓到两处：
 *  1. 义烈拿 `state.roundState.roundNumber` 当「轮」——那是斗地主 / 欢乐成双 / 塔防模式的大回合编号，
 *     身份局里从来不自增（恒为 1），于是 `yilieNames` 永不清空：每种基本牌**整局只能用一次**。
 *     已改为 `state.roundSerial`（每名存活角色各行动一次 +1，和其它「每轮限」技能同口径）。
 *  2. 流离在「攻击范围内没有可转移对象」时仍然允许弃牌：玩家白掉一张牌、本回合限次被用掉，
 *     然后只打一行「没有合格的转移目标」。已在询问前与确认后各加一道判断。
 */
import { BasicCardName, CardSuit, TurnPhase } from 'sgsoffline-shared'
import { handleRespond } from '../../src/engine/game-actions'
import { maybeTianfengSijian } from '../../src/engine/game-actions/base'
import { maybeDaqiaoMouLiuli } from '../../src/engine/game-actions/huanjie-skills'
import { markYilieUsed, yilieNameFree } from '../../src/engine/game-actions/respond-tail'
import { getSkillOption } from '../../src/engine/skill-registry'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks } from '../harness'

const pendings = (s: any, skillId: string): number =>
    s.pendingResponseQueue.filter((p: any) => p.context?.skillId === skillId).length

console.log('[周处·义烈：每种基本牌每轮限一次]')
{
    const s: any = build(['zhouchu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'])
    const owner = s.generals[3]
    s.turnSerial = 1
    s.roundSerial = 4
    owner.yilieRound = undefined
    owner.yilieNames = undefined

    markYilieUsed(s, owner, 'sha')
    check('义烈：本轮用过【杀】之后，本轮不能再当【杀】',
        yilieNameFree(s, owner, 'sha') === false, `names=${JSON.stringify(owner.yilieNames)}`)

    check('义烈：同轮仍可当【桃】【酒】（限次是按牌名分的，不是总次数）',
        yilieNameFree(s, owner, 'peach') === true && yilieNameFree(s, owner, 'wine') === true,
        `names=${JSON.stringify(owner.yilieNames)}`)

    s.roundSerial = 5
    check('义烈：换一轮后【杀】恢复可用（旧实现取 roundNumber —— 那是行动单元大回合，粒度不对）',
        yilieNameFree(s, owner, 'sha') === true,
        `roundSerial=${s.roundSerial} yilieRound=${owner.yilieRound} names=${JSON.stringify(owner.yilieNames)}`)
}

console.log('[势田丰·死谏：每回合限两次]')
{
    const s: any = build(['tianfeng_shi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'])
    const owner = s.generals[3]
    s.turnSerial = 3
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 12 }, (_, i) => card(`sj-d${i}`, BasicCardName.DODGE, CardSuit.HEART, (i % 13) + 1))
    owner.sijianTurn = undefined
    owner.sijianUsed = undefined
    owner.hand = []

    maybeTianfengSijian(s, owner)
    check('死谏：触发条件满足 → 弹出选项询问', pendings(s, 'tianfeng_shi_sijian') === 1,
        `pending=${pendings(s, 'tianfeng_shi_sijian')}`)

    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('死谏：点「不发动」不消耗次数', (owner.sijianUsed ?? 0) === 0,
        `sijianUsed=${owner.sijianUsed}`)

    const opt = getSkillOption('tianfeng_shi_sijian')
    check('死谏：选项已注册到选项表', !!opt, opt ? '' : 'getSkillOption 拿不到 handler')
    maybeTianfengSijian(s, owner)
    const pendingNow = s.pendingResponseQueue.find((p: any) => p.context?.skillId === 'tianfeng_shi_sijian')
    opt!(s, owner, pendingNow, 'opt2', {} as any)
    check('死谏：选一项后计 1 次', owner.sijianUsed === 1, `sijianUsed=${owner.sijianUsed}`)
}

console.log('[谋大乔·流离：没有可转移目标时不该白弃牌]')
{
    // 场上除自己外只有【杀】的使用者：攻击范围内没有「另一名其他角色」
    const s: any = build(['daqiao_mou'], ['caocao'])
    const self = s.generals[1]
    const attacker = s.generals[0]
    s.turnSerial = 2
    s.pendingResponseQueue = []
    self.daqiaoMouLiuliTurn = undefined
    self.liuliMarkSeat = undefined
    self.hand = [card('ll-h1', BasicCardName.DODGE, CardSuit.HEART, 3)]

    const asked = maybeDaqiaoMouLiuli(s, self, attacker, card('ll-s1', BasicCardName.ATTACK, CardSuit.SPADE, 7))
    check('流离：攻击范围内没有可转移对象 → 不询问（否则问了也只能白弃一张牌）',
        asked === false && pendings(s, 'daqiao_mou_liuli') === 0,
        `asked=${asked} pending=${pendings(s, 'daqiao_mou_liuli')}`)

    // 多一个可转移对象后恢复询问
    const s2: any = build(['daqiao_mou', 'huatuo'], ['caocao'])
    const self2 = s2.generals[1]
    const attacker2 = s2.generals[0]
    s2.turnSerial = 2
    s2.pendingResponseQueue = []
    self2.daqiaoMouLiuliTurn = undefined
    self2.liuliMarkSeat = undefined
    self2.hand = [card('ll-h2', BasicCardName.DODGE, CardSuit.HEART, 4)]

    const asked2 = maybeDaqiaoMouLiuli(s2, self2, attacker2, card('ll-s2', BasicCardName.ATTACK, CardSuit.SPADE, 8))
    check('流离：攻击范围内有另一名其他角色 → 正常询问',
        asked2 === true && pendings(s2, 'daqiao_mou_liuli') === 1,
        `asked=${asked2} pending=${pendings(s2, 'daqiao_mou_liuli')}`)

    handleRespond(s2, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('流离：点「不发动」不记次、牌不动',
        self2.daqiaoMouLiuliTurn === undefined && self2.hand.length === 1,
        `turn=${self2.daqiaoMouLiuliTurn} hand=${self2.hand.length}`)
}

finishChecks('条款补断第十五批（义烈 / 死谏 / 流离）')