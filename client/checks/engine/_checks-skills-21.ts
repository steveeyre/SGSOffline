/**
 * 口径隔离：萦香补发的「清绝」与清绝本体的限次是**两套独立字段**。
 *
 * 文本上的周期不同 ——
 *   清绝②：「当你每回合体力值首次变化后」→ 回合级，实现记 `qingjueHpTurn`（= turnSerial）
 *   萦香 ：「若“萦香”不因使用而失去，你发动一次“清绝”（每轮限一次）」→ 轮级，实现记 `qingjueRound`
 * 两个字段都以 `qingjue` 开头，很容易被后来者当成同一个计数器合并掉；一旦合并，
 * 清绝本回合发过之后萦香在同一轮里就再也发不出来（反之亦然），而这种偏差只会在
 * 「一回合内既掉血又丢萦香牌」的具体对局里露出来，靠打局几乎碰不到。
 *
 * 这里做的就是把这条隔离钉死：两条路径各自占自己的字段，互不吞并。
 */
import { BasicCardName, CardSuit } from 'sgsoffline-shared'
import { notifyHpChanged, runCardLostHooks } from '../../src/engine/game-actions'
import { buildMatch as build, card, check, finishChecks } from '../harness'

/** 清绝被问到时一定会在日志里留一行「【清绝】${reason}」 */
const qingjueLogs = (s: any): string[] =>
    s.log.map((l: any) => String(l.text ?? '')).filter((t: string) => t.includes('【清绝】'))

console.log('[萦香 × 清绝：回合级与轮级两套限次互不干扰]')
{
    const s = build(['xunshi_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'])
    const ys = s.generals[3]
    s.pendingResponseQueue = []
    s.log = []
    s.turnSerial = 10
    ;(s as any).roundSerial = 4
    // 清绝要弃的是「手牌中该花色数量不为一」的牌：两张红桃即可
    ys.hand = [
        card('ys-h1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('ys-h2', BasicCardName.PEACH, CardSuit.HEART, 4),
    ]

    const loseYingxiang = (id: string) => {
        const c = card(id, BasicCardName.PEACH, CardSuit.HEART, 5)
        c.yingxiangOwnerIndex = 3
        runCardLostHooks(s, ys, [c])
    }

    // ① 清绝本回合已经因体力变化发过 → 萦香在同一轮里仍要能补发（轮键未被占）
    ys.qingjueHpTurn = s.turnSerial
    s.log = []
    loseYingxiang('ys-a')
    check('萦香：清绝本回合已发过时仍能补发清绝',
        qingjueLogs(s).some((t) => t.includes('萦香')), qingjueLogs(s).join('|'))
    check('萦香：补发记的是轮键', ys.qingjueRound === 4, ys.qingjueRound)
    check('萦香：补发没有动清绝的回合键', ys.qingjueHpTurn === s.turnSerial, ys.qingjueHpTurn)

    // ② 反过来：萦香本轮已经补发过 → 清绝本体在别的回合里照常按「每回合首次」发
    //    同一轮的下一个回合（turnSerial 变了、轮序号不变）
    s.pendingResponseQueue = []
    s.log = []
    s.turnSerial = 11
    const before = ys.hp
    ys.hp = before - 1
    notifyHpChanged(s, ys, before)
    check('清绝：萦香本轮已补发时，体力变化仍能发动清绝',
        qingjueLogs(s).some((t) => t.includes('体力变化')), qingjueLogs(s).join('|'))
    check('清绝：发动后记的是回合键', ys.qingjueHpTurn === s.turnSerial, ys.qingjueHpTurn)
    check('清绝：发动没有动萦香的轮键', ys.qingjueRound === 4, ys.qingjueRound)

    // ③ 同一回合内体力再次变化 → 被「每回合首次」挡住（这是文本要求的）
    s.pendingResponseQueue = []
    s.log = []
    const before2 = ys.hp
    ys.hp = before2 - 1
    notifyHpChanged(s, ys, before2)
    check('清绝：同一回合第二次体力变化不再发动',
        qingjueLogs(s).length === 0, qingjueLogs(s).join('|'))
}

finishChecks('口径隔离：萦香补发 × 清绝本体的限次')