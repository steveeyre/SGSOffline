/**
 * 「可选」维度补强第三十七批（F-544）：行殇（界曹丕）/ 完杀（神司马懿）的「点不发动」。
 */
import { BasicCardName, CardSuit, ResponseType } from 'sgsoffline-shared'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'
import { handleRespond } from '../../src/engine/game-actions'
import { grantJilue } from '../../src/engine/game-actions/skill-side-effects'
import { maybeCaopiXingshangOnDeath } from '../../src/engine/game-actions/caomao-sp-skills'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'

console.log('[可选：行殇 / 完杀 点不发动后的副作用检查]')

// ── 行殇（界曹丕）：其他角色死亡时放弃 → 不获得其牌、不回复体力 ──
{
    const st: any = build(['caomao_sp', 'caopi_jie'], ['caocao', 'zhenji', 'guojia'], 2700)
    const cp = st.generals[4]
    const dead = st.generals[0]
    st.pendingResponseQueue = []
    st.activeGeneralIndex = 3
    cp.hp = cp.maxHp - 1
    cp.hand = []
    dead.hand = [
        card('op37-xs1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('op37-xs2', BasicCardName.DODGE, CardSuit.HEART, 4),
    ]
    const hpBefore = cp.hp
    maybeCaopiXingshangOnDeath(st, dead)
    const ask = st.pendingResponseQueue.find((p: any) => p.context?.skillId === 'caopi_jie_xingshang')
    check('行殇：其他角色死亡时挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('行殇：点「不发动」→ 不获得死亡角色牌、不回复体力、无残留询问',
            cp.hand.length === 0 && cp.hp === hpBefore && dead.hand.length === 2
            && !(st.pendingResponseQueue as any[]).some((p: any) => p.context?.skillId === 'caopi_jie_xingshang'),
            `cpHand=${cp.hand.length} hp=${cp.hp}/${hpBefore} dead=${dead.hand.length} queue ${(st.pendingResponseQueue as any[]).map((p: any) => p.context?.skillId ?? p.type).join('|')}`)
    }
}

// ── 完杀（神司马懿）：取消【桃】前放弃 → 不取消、不耗“忍”、【桃】正常结算 ──
{
    const st: any = build(['simayi_shen', 'caocao', 'guojia'], ['zhoufei_jie', 'sunquan', 'zhenji'], 2701)
    const owner = st.generals[3]
    grantJilue(st, owner)
    owner.renjieMarks = 3
    st.activeGeneralIndex = 3
    st.pendingResponseQueue = []
    const dying = st.generals[0]
    dying.hp = 0
    const rescuer = st.generals[4]
    rescuer.hand = [card('op37-p', BasicCardName.PEACH, CardSuit.HEART, 3)]
    st.pendingResponseQueue = [{
        type: ResponseType.PEACH_SAVE_ASK,
        targetGeneralIndex: 4,
        context: { dyingGeneralIndex: 0, attackerGeneralIndex: 3, remainingAskers: [], neededHp: 1 },
    }]
    handleRespond(st, rescuer.playerId, { action: 'peach', cardId: 'op37-p' } as any)
    const ask = st.pendingResponseQueue[0]?.context?.skillId === 'simayi_shen_wansha' ? st.pendingResponseQueue[0] : undefined
    check('完杀：非濒死角色在神司马懿回合用【桃】时先问是否取消（前置条件成立）', !!ask, queue(st))
    if (ask) {
        handleRespond(st, owner.playerId, { action: 'decline' } as any)
        check('完杀：点「不发动」→ 不取消、【桃】正常结算、不耗“忍”、无残留询问',
            dying.hp === 1 && owner.renjieMarks === 3
            && !(st.pendingResponseQueue as any[]).some((p: any) => p.context?.skillId === 'simayi_shen_wansha'),
            `hp=${dying.hp} marks=${owner.renjieMarks} queue ${(st.pendingResponseQueue as any[]).map((p: any) => p.context?.skillId ?? p.type).join('|')}`)
    }
}

finishChecks('可选维度第三十七批：行殇 / 完杀 点不发动后的副作用检查')