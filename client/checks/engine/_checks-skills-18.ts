/**
 * 条款补断（第四批）：法恩的条件与次数、识预的每轮一次与「上限+1」。
 *
 * 法恩：`maybeChenqunShiFaen(state, user, prevUserIndex)`，条件「上一张牌的使用者为你」
 *       落在 `prevUserIndex === holderIdx` 这一句上，次数是 `faenShiUses` / `faenShiTurn`。
 * 识预：`maybeWangyuanjiShiyuTurnStart(state, active)`，次数是 `shiyuUsedCount`（换轮清零），
 *       上限是 `1 + shiyuBonus`（仅当 `shiyuBonusRound` 等于本轮才计入）。
 *
 * 后者这两条正好是一对：`每轮限一次` 与 `本轮此技能发动次数上限+1` 若有一边写错，
 * 表现为「上限加了但没生效」或「加了以后同轮直接翻倍」。
 */
import { BasicCardName, CardSuit } from 'sgsoffline-shared'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { handleRespond } from '../../src/engine/game-actions'
import {
    maybeChenqunShiFaen, maybeWangyuanjiShiyuTurnStart,
} from '../../src/engine/game-actions'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'

console.log('[法恩：上一张牌的使用者为你 + 每回合限两次]')
{
    const s = build(['chenqun_shi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'])
    const fsHolder = s.generals[3]
    const user = s.generals[0]
    s.turnSerial = 6
    fsHolder.faenShiTurn = 6
    fsHolder.faenShiUses = 0
    user.hand = [card('fe1', BasicCardName.PEACH, CardSuit.HEART, 3)]

    maybeChenqunShiFaen(s, user, 0)
    check('法恩：上一张牌的使用者不是自己时不询问', !findPending(s, 'chenqun_shi_faen'), queue(s))

    s.pendingResponseQueue = []
    maybeChenqunShiFaen(s, user, 3)
    check('法恩：上一张牌的使用者为自己时询问', !!findPending(s, 'chenqun_shi_faen'), queue(s))

    s.pendingResponseQueue = []
    fsHolder.faenShiUses = 1
    maybeChenqunShiFaen(s, user, 3)
    check('法恩：本回合只发动过一次时仍询问', !!findPending(s, 'chenqun_shi_faen'), queue(s))

    // 真实连发两次，再验「两次之后闭嘴」；只预置数字是测不到记次到底会不会发生的
    s.pendingResponseQueue = []
    fsHolder.faenShiUses = 0
    fsHolder.faenShiTurn = 6
    s.turnSerial = 6
    maybeChenqunShiFaen(s, user, 3)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'draw' } as any)
    s.pendingResponseQueue = []
    maybeChenqunShiFaen(s, user, 3)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'draw' } as any)
    check('法恩：真实连发两次后记满两次', fsHolder.faenShiUses === 2, fsHolder.faenShiUses)

    s.pendingResponseQueue = []
    // 真实确认可能把回合推走，先把回合号对齐到记次那一刻，再验「到上限要拦」
    s.turnSerial = fsHolder.faenShiTurn as number
    maybeChenqunShiFaen(s, user, 3)
    check('法恩：本回合已发动两次时不再询问', !findPending(s, 'chenqun_shi_faen'), queue(s))

    // 上面几条是「预置次数」只测了拦；这条真实走一次确认，测「记次」本身会不会发生
    s.pendingResponseQueue = []
    fsHolder.faenShiUses = 0
    fsHolder.faenShiTurn = 6
    s.turnSerial = 6
    maybeChenqunShiFaen(s, user, 3)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'draw' } as any)
    check('法恩：真实确认发动后记了一次', fsHolder.faenShiUses === 1, fsHolder.faenShiUses)
}

console.log('[识预：每轮限一次 / 本轮上限+1]')
{
    const setup = () => {
        const s = build(['wangyuanji', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'])
        s.roundSerial = 4
        s.turnSerial = 10
        return { s, owner: s.generals[3] }
    }
    // 真实走完三项猜测（会/会/会），记次由引擎在第三猜末尾写 shiyuUsedRound / shiyuUsedCount。
    // 第一个 active 猜完就被打上 shiyuOwnerIndex，之后对它的 return 与限次无关，
    // 所以「是否还问」一律换一个没被标记过的 active 去测。
    const runShiyu = (s: ReturnType<typeof setup>['s']) => {
        maybeWangyuanjiShiyuTurnStart(s, s.generals[0])
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'yes' } as any)
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'yes' } as any)
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'yes' } as any)
        s.pendingResponseQueue = []
    }

    {
        const { s, owner } = setup()
        maybeWangyuanjiShiyuTurnStart(s, s.generals[0])
        check('识预：本轮未发动过时询问', !!findPending(s, 'wangyuanji_shiyu_1'), queue(s))
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'yes' } as any)
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'yes' } as any)
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'yes' } as any)
        check('识预：真实猜完三项后记下本轮一次',
            owner.shiyuUsedRound === 4 && owner.shiyuUsedCount === 1,
            `${owner.shiyuUsedRound}/${owner.shiyuUsedCount}`)
        s.pendingResponseQueue = []
        maybeWangyuanjiShiyuTurnStart(s, s.generals[1])
        check('识预：本轮已发动过一次时不再询问', !findPending(s, 'wangyuanji_shiyu_1'), queue(s))
    }
    {
        // 「均猜对」的 +1 由回合结束结算写入，这里只预置加值本身；已用次数来自上面那次真实发动
        const { s, owner } = setup()
        runShiyu(s)
        owner.shiyuBonusRound = 4
        owner.shiyuBonus = 1
        maybeWangyuanjiShiyuTurnStart(s, s.generals[1])
        check('识预：本轮上限+1 后同轮仍可再发动一次', !!findPending(s, 'wangyuanji_shiyu_1'), queue(s))
    }
    {
        // 加值属于旧轮时不该被算进本轮上限
        const { s, owner } = setup()
        runShiyu(s)
        owner.shiyuBonusRound = 3
        owner.shiyuBonus = 1
        maybeWangyuanjiShiyuTurnStart(s, s.generals[1])
        check('识预：旧轮的加值不计入本轮上限', !findPending(s, 'wangyuanji_shiyu_1'), queue(s))
    }
    {
        const { s } = setup()
        runShiyu(s)
        s.roundSerial = 5
        maybeWangyuanjiShiyuTurnStart(s, s.generals[1])
        check('识预：换轮后计数清零、可再发动', !!findPending(s, 'wangyuanji_shiyu_1'), queue(s))
    }
}

finishChecks('条款补断：法恩 / 识预')
