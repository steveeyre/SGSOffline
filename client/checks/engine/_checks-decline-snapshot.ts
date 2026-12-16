/**
 * 通用「拒绝零副作用」快照 diff 检查器自检 + 真实上下文回归。
 *
 * 1) 正对照：快照 diff 能抓到任意业务字段变化（避免检查器本身永远返回空）。
 * 2) 真实夹具：守御（文聘）低体力角色成为【杀】唯一目标 → 点「不发动」，
 *    整份 GameState 快照除询问队列外必须一字不动（此前 F-556 修过「点不发动仍弃牌」）。
 */
import { BasicCardName, CardSuit, TurnPhase } from 'sgsoffline-shared'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'
import { maybeWenpinShouyu } from '../../src/engine/game-actions/huanjie-skills'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { captureStateSnapshot, declineWithSnapshot, diffStateSnapshots } from './_decline-snapshot'

console.log('[通用 decline 快照 diff 检查器]')

{
    // 正对照：人工改一个字段，diff 必须抓出来
    const st: any = build(['wenpin_jing', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 2740)
    const before = captureStateSnapshot(st)
    st.generals[0].hp -= 1
    const changed = diffStateSnapshots(before, captureStateSnapshot(st))
    check('快照 diff 正对照：任意武将字段变化都能被抓到',
        changed.some((line) => line.startsWith('g0.hp:')), changed.join(' | '))
}

{
    // 负对照：什么都不做，快照应完全一致
    const st: any = build(['wenpin_jing', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 2741)
    const before = captureStateSnapshot(st)
    const after = captureStateSnapshot(st)
    check('快照 diff 负对照：无变化时返回空', diffStateSnapshots(before, after).length === 0)
}

{
    // 真实上下文：守御点「不发动」→ 整份状态零副作用（除队列本身）
    const st: any = build(['wenpin_jing', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 2742)
    const wp = st.generals[3]
    const user = st.generals[0]
    const target = st.generals[2]
    st.pendingResponseQueue = []
    wp.hp = wp.maxHp
    user.hp = 4
    target.hp = 1
    wp.hand = [card('snap-sy1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    const slash = card('snap-sysl', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    st.turnPhase = TurnPhase.ACTION
    st.turnSerial = 1
    maybeWenpinShouyu(st, user, target, slash)
    const ask = findPending(st, 'wenpin_yushou')
    check('守御：低体力角色成为【杀】唯一目标时挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        const result = declineWithSnapshot(st, HUMAN_PLAYER_ID)
        check('守御：点「不发动」→ 整份 GameState 快照零副作用（不弃牌/不转移/不无效）',
            result.changed.length === 0,
            result.changed.slice(0, 6).join(' | ') + ` (总数 ${result.changed.length})`)
    }
}

finishChecks('通用 decline 快照 diff 检查器')