/**
 * 「可选」维度补强第二批（F-506）：新写运行时断言。
 *
 * 挑的是「放弃后容易留下脏状态 / 误消耗限定技或次数」的结束阶段与限定技：
 *   - 困奋（谋姜维）：点「不发动」→ 体力与手牌都不变；
 *   - 秘计（王异）：点「不发动」→ 不摸牌、不进交牌询问；
 *   - 整辎（界夏侯渊）：点「不发动」→ 不回体力、武将牌不复原；
 *   - 遗礼（陆绩）：点「不发动」→ 不失去体力、不转移「橘」；
 *   - 迎驾（董昭）：点「不发动」→ 不弃手牌、不记限定技已用；
 *   - 送丧（界庞统）：点「不发动」→ 体力与体力上限都不变、不消耗限定技、不获展骥。
 *
 * 座位：`build(humanIds, aiIds)` 的 AI 在前、人类在后（人类首位 → generals[aiIds.length]）。
 */
import { BasicCardName, CardCategory, CardSuit, TrickCardName, TrickType } from 'sgsoffline-shared'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'
import { handleRespond } from '../../src/engine/game-actions'
import { runEndPhaseSkills } from '../../src/engine/turn-end-phase'
import { beginActionPhase } from '../../src/engine/turn-action-phase'
import { maybeXiahouyuanJieZhengzi } from '../../src/engine/game-actions/xiahouyuan-jie-skills'
import { maybeDongzhaoYingjia, noteDongzhaoYingjiaTrick } from '../../src/engine/game-actions/dongzhao-skills'
import { dealDamage } from '../../src/engine/game-actions/damage'
import { HUMAN_PLAYER_ID, AI_PLAYER_ID } from '../../src/engine/local-match'

console.log('[可选：点不发动后的副作用检查]')

// ── 困奋：结束阶段放弃不失去体力、不摸牌 ──
{
    const st = build(['jiangwei_mou', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2410)
    st.pendingResponseQueue = []
    st.turnSerial = 1
    const jw = st.generals[3]
    jw.acquiredSkills = [...(jw.acquiredSkills ?? []), 'jiangwei_mou_kunfen']
    jw.hp = jw.maxHp - 1
    for (let i = 0; i < 4; i++) st.deck.push(card(`op2-kf-${i}`, BasicCardName.DODGE, CardSuit.HEART, i + 2))
    runEndPhaseSkills(st, jw)
    const ask = findPending(st, 'jiangwei_mou_kunfen')
    check('困奋：结束阶段挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        const hpBefore = jw.hp
        const handBefore = jw.hand.length
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('困奋：点「不发动」→ 体力与手牌都不变',
            jw.hp === hpBefore && jw.hand.length === handBefore,
            `hp ${hpBefore}→${jw.hp} | hand ${handBefore}→${jw.hand.length}`)
    }
}

// ── 秘计：结束阶段放弃不摸牌、不进交牌询问 ──
{
    const st = build(['wangyi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2411)
    st.pendingResponseQueue = []
    const wy = st.generals[3]
    wy.hp = wy.maxHp - 1
    for (let i = 0; i < 4; i++) st.deck.push(card(`op2-mj-${i}`, BasicCardName.DODGE, CardSuit.CLUB, i + 2))
    runEndPhaseSkills(st, wy)
    const ask = findPending(st, 'wangyi_miji')
    check('秘计：结束阶段挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        const handBefore = wy.hand.length
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('秘计：点「不发动」→ 不摸牌、不进交牌询问',
            wy.hand.length === handBefore && !findPending(st, 'wangyi_miji_give'),
            `hand ${handBefore}→${wy.hand.length} | queue ${queue(st).join('|')}`)
    }
}

// ── 整辎：放弃不回体力、不复原武将牌 ──
{
    const st = build(['xiahouyuan_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2412)
    st.pendingResponseQueue = []
    const xy = st.generals[3]
    xy.hp = 3
    xy.flipped = true
    xy.damageDealtThisTurn = 3
    maybeXiahouyuanJieZhengzi(st, xy)
    const ask = findPending(st, 'xiahouyuan_zhengzi')
    check('整辎：伤害达标时挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('整辎：点「不发动」→ 体力与翻面状态都不变',
            xy.hp === 3 && xy.flipped === true,
            `hp=${xy.hp} | flipped=${xy.flipped}`)
    }
}

// ── 遗礼：出牌阶段开始放弃不失去体力、不转「橘」 ──
{
    const st = build(['luji', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2413)
    st.pendingResponseQueue = []
    const lj = st.generals[3]
    lj.hp = lj.maxHp - 1
    const before = lj.hp
    const othersOrange = st.generals.map(g => g.orangeMarks ?? 0)
    beginActionPhase(st, lj)
    const ask = findPending(st, 'luji_yili')
    check('遗礼：出牌阶段开始挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('遗礼：点「不发动」→ 体力不变、没有角色获得「橘」',
            lj.hp === before && st.generals.every((g, i) => (g.orangeMarks ?? 0) === othersOrange[i]),
            `hp ${before}→${lj.hp} | orange ${othersOrange.join(',')}→${st.generals.map(g => g.orangeMarks ?? 0).join(',')}`)
    }
}

// ── 迎驾：放弃不弃手牌、不记限定技已用 ──
{
    const st = build(['dongzhao', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2414)
    st.pendingResponseQueue = []
    st.turnSerial = 21
    const dz = st.generals[3]
    dz.hand = [card('op2-yj-h', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    const trick = (id: string) => card(id, TrickCardName.DISMANTLE, CardSuit.SPADE, 3,
        CardCategory.TRICK, { trickType: TrickType.INSTANT })
    noteDongzhaoYingjiaTrick(st, dz, trick('op2-yj-t1'))
    noteDongzhaoYingjiaTrick(st, dz, trick('op2-yj-t2'))
    maybeDongzhaoYingjia(st)
    const ask = findPending(st, 'dongzhao_yingjia')
    check('迎驾：同名锦囊达到两张时挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('迎驾：点「不发动」→ 手牌不动、不记限定技已用',
            dz.hand.length === 1 && !dz.yingjiaUsed && !findPending(st, 'dongzhao_yingjia_cost'),
            `hand=${dz.hand.length} | yingjiaUsed=${dz.yingjiaUsed} | queue ${queue(st).join('|')}`)
    }
}

// ── 送丧：放弃不加体力上限、不消耗限定技、不获展骥 ──
{
    const st = build(['pangtong_sp', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 2415)
    st.pendingResponseQueue = []
    const pt = st.generals[3]
    pt.hp = pt.maxHp
    const maxBefore = pt.maxHp
    const hpBefore = pt.hp
    const victim = st.generals[0]
    victim.hp = 1
    dealDamage(st, st.generals[1], victim, 1)
    for (let i = 0; i < 12 && st.pendingResponseQueue.length > 0; i++) {
        const head = st.pendingResponseQueue[0]
        if ((head.context as any)?.skillId === 'pangtong_sp_songsang') break
        handleRespond(st, head.targetGeneralIndex >= 3 ? HUMAN_PLAYER_ID : AI_PLAYER_ID, { action: 'decline' } as any)
    }
    const ask = findPending(st, 'pangtong_sp_songsang')
    check('送丧：其他角色死亡时挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('送丧：点「不发动」→ 体力与上限不变、不消耗限定技、不获展骥',
            pt.maxHp === maxBefore && pt.hp === hpBefore
            && !pt.usedLimitedSkills.includes('pangtong_sp_songsang')
            && !(pt.acquiredSkills ?? []).includes('pangtong_sp_zhanji'),
            `hp ${hpBefore}→${pt.hp} | maxHp ${maxBefore}→${pt.maxHp} | limited ${pt.usedLimitedSkills.join(',')} | acquired ${(pt.acquiredSkills ?? []).join(',')}`)
    }
}

finishChecks('可选维度第二批：点不发动后的副作用检查')