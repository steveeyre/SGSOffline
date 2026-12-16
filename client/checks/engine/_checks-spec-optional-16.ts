/**
 * 「可选」维度补强第十六批（F-522）：冲阵（SP赵云）/ 拒战（阳，严颜）/ 援资（卫兹）/ 穆穆（孙鲁育）/ 放逐（神司马懿）的「点不发动」。
 */
import { BasicCardName, CardCategory, CardSuit, EquipSlot, EquipmentCardName, TurnPhase } from 'sgsoffline-shared'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'
import { dealDamage, handleRespond, handleUseCard } from '../../src/engine/game-actions'
import { triggerMumu } from '../../src/engine/game-actions/skill-hooks'
import { maybeWeiziYuanzi } from '../../src/engine/game-actions/weizi-skills'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../src/engine/local-match'

console.log('[可选：冲阵 / 拒战 / 援资 / 穆穆 / 放逐 点不发动后的副作用检查]')

// ── 冲阵（SP赵云）：龙胆当杀后放弃 → 不偷牌、无残留询问 ──
{
    const st: any = build(['zhaoyun_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2540)
    const zhao = st.generals[3]
    const foe = st.generals[2]
    zhao.hand = [card('op16-cz-dodge', BasicCardName.DODGE, CardSuit.HEART, 7), card('op16-cz-keep', BasicCardName.ATTACK, CardSuit.SPADE, 6)]
    foe.hand = [card('op16-cz-f1', BasicCardName.PEACH, CardSuit.DIAMOND, 3), card('op16-cz-f2', BasicCardName.DODGE, CardSuit.CLUB, 4)]
    st.deck = Array.from({ length: 6 }, (_, i) => card(`op16-czd${i}`, BasicCardName.ATTACK, CardSuit.CLUB, (i % 9) + 1))
    handleUseCard(st, HUMAN_PLAYER_ID, { cardId: 'op16-cz-dodge', targetIndices: [2] } as any)
    const ask = findPending(st, 'zhaoyun_sp_chongzhen')
    check('冲阵：龙胆当杀后挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        const ownBefore = zhao.hand.length
        const foeBefore = foe.hand.length
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('冲阵：点「不发动」→ 双方手牌不变、无残留询问',
            zhao.hand.length === ownBefore && foe.hand.length === foeBefore && !findPending(st, 'zhaoyun_sp_chongzhen'),
            `own=${zhao.hand.length} foe=${foe.hand.length} queue ${queue(st).join('|')}`)
    }
}

// ── 拒战（阳，严颜）：成为【杀】目标后放弃 → 双方不摸牌、无残留询问 ──
{
    const st: any = build(['yanyan', 'caocao', 'zhenji'], ['sunquan', 'huatuo', 'guojia'], 2541)
    st.pendingResponseQueue = []
    st.generals[3].juzhanYang = true
    st.generals[3].hand = []
    st.generals[2].hand = [card('op16-jz1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    st.deck = Array.from({ length: 8 }, (_, i) => card(`op16-jzd${i}`, BasicCardName.PEACH, CardSuit.HEART, 3))
    st.activeGeneralIndex = 2
    st.activePlayerFaction = st.generals[2].faction
    handleUseCard(st, AI_PLAYER_ID, { cardId: 'op16-jz1', targetIndices: [3] } as any)
    const ask = findPending(st, 'yanyan_juzhan')
    check('拒战：成为【杀】目标后挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        const attackerHand = st.generals[2].hand.length
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('拒战：点「不发动」→ 严颜不摸牌、来源手牌不增、无残留询问',
            st.generals[3].hand.length === 0 && st.generals[2].hand.length === attackerHand
            && !findPending(st, 'yanyan_juzhan'),
            `hand=${st.generals[3].hand.length} src=${st.generals[2].hand.length} queue ${queue(st).join('|')}`)
    }
}

// ── 援资（卫兹）：其他角色准备阶段放弃 → 手牌不交 ──
{
    const st: any = build(['weizi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2542)
    st.pendingResponseQueue = []
    st.turnSerial = 5
    const wz = st.generals[3]
    const active = st.generals[0]
    wz.hand = [
        card('op16-wz1', BasicCardName.ATTACK, CardSuit.CLUB, 7),
        card('op16-wz2', BasicCardName.DODGE, CardSuit.HEART, 8),
    ]
    const activeBefore = active.hand.length
    maybeWeiziYuanzi(st, active)
    const ask = findPending(st, 'weizi_yuanzi')
    check('援资：其他角色准备阶段挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('援资：点「不发动」→ 不交牌、无残留询问',
            wz.hand.length === 2 && active.hand.length === activeBefore && !findPending(st, 'weizi_yuanzi'),
            `wz=${wz.hand.length} active=${active.hand.length} queue ${queue(st).join('|')}`)
    }
}

// ── 穆穆（孙鲁育）：出牌阶段开始放弃 → 不弃装备、不进选目标 ──
{
    const st: any = build(['sunluyu', 'liubei', 'zhangfei'], [], 2543)
    const hm = st.generals[0]
    const lb = st.generals[1]
    st.pendingResponseQueue = []
    st.turnPhase = TurnPhase.ACTION
    st.activeGeneralIndex = 0
    st.discard = []
    lb.equip.weapon = card('op16-mm-weapon', EquipmentCardName.GUDING_BLADE, CardSuit.SPADE, 6, CardCategory.EQUIPMENT,
        { equipSlot: EquipSlot.WEAPON, attackRange: 2 })
    st.generals[2].equip.armor = card('op16-mm-armor2', '八卦阵' as any, CardSuit.CLUB, 2, CardCategory.EQUIPMENT,
        { equipSlot: EquipSlot.ARMOR })
    triggerMumu(st, hm)
    const ask = findPending(st, 'sunluyu_mumu')
    check('穆穆：出牌阶段开始时挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('穆穆：点「不发动」→ 装备留在原处、不进入选目标、无残留询问',
            lb.equip.weapon?.id === 'op16-mm-weapon' && !st.discard.some((c: any) => c.id === 'op16-mm-weapon')
            && !(st.pendingResponseQueue as any[]).some(p => p.context?.skillId === 'sunluyu_mumu'),
            `weapon=${lb.equip.weapon?.id} queue ${queue(st).join('|')}`)
    }
}

// ── 放逐（神司马懿）：受伤后放弃 → 不选目标、不翻面、不摸牌 ──
{
    const st: any = build(['sunquan', 'huatuo', 'caocao'], ['simayi_shen', 'guojia', 'zhenji'], 2544)
    const tgt = st.generals.find((g: any) => g.generalId === 'simayi_shen')!
    const atk = st.generals.find((g: any) => g.generalId === 'sunquan')!
    st.pendingResponseQueue = []
    tgt.acquiredSkills = ['simayi_shen_fangzhu']
    tgt.renjieMarks = 1
    tgt.maxHp = 4
    tgt.hp = 3
    const handBefore = tgt.hand.length
    dealDamage(st, atk, tgt, 1)
    const ask = findPending(st, 'simayi_shen_fangzhu')
    check('放逐：受伤后有“忍”时挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, AI_PLAYER_ID, { action: 'decline' } as any)
        check('放逐：点「不发动」→ 不选目标、自己手牌不变、无残留询问',
            tgt.hand.length === handBefore && !findPending(st, 'simayi_shen_fangzhu'),
            `hand=${tgt.hand.length} queue ${queue(st).join('|')}`)
    }
}

finishChecks('可选维度第十六批：冲阵 / 拒战 / 援资 / 穆穆 / 放逐 点不发动后的副作用检查')