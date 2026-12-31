/**
 * 技能实现：改版武将。
 *
 * 当前落地：界周瑜【英姿】——弃牌阶段改为「手牌调整至三张」（不再按体力/体力上限计），
 * 摸牌阶段仍是多摸一张；【反间】的「至少两张」口径原本已符合，这里做回归断言。
 *
 * 运行：node scripts/run-engine-checks.mjs checks/engine/_checks-zhouyu-jie.ts
 */
import { BasicCardName, CardSuit, TurnPhase } from 'sgsoffline-shared'
import { card, check, buildMatch as build, finishChecks } from '../harness'
import { getGeneralById } from '../../src/engine/generals'
import { getHandLimit } from '../../src/engine/game-state'
import { hasYingziSkill } from '../../src/engine/turn-phase-flow'
import { handleUseSkill, handleRespond } from '../../src/engine/game-actions'
import { maybeHuatuoJiePuji, initHuatuoJieSkills } from '../../src/engine/game-actions/huatuo-jie-skills'
import { initGanningJieSkills } from '../../src/engine/game-actions/ganning-jie-skills'
import { drawForGeneral } from '../../src/engine/game-actions/damage'
import { askPickCard } from '../../src/engine/game-actions/responses/shared'

const ME = 3
const suits = [CardSuit.SPADE, CardSuit.HEART, CardSuit.CLUB, CardSuit.DIAMOND]

function yingziMatch() {
    const state = build(['zhouyu_jie', 'zhangfei', 'zhaoyun'], ['caocao', 'sunquan', 'liubei'])
    const me = state.generals[ME]
    me.hp = 2
    me.maxHp = 3
    state.turnPhase = TurnPhase.DISCARD
    state.activeGeneralIndex = ME
    state.deck = []
    return { state, me }
}

console.log('[界周瑜]')

{
    const { me } = yingziMatch()
    me.hand = [0, 1, 2, 3, 4].map((i) => card('c' + i, BasicCardName.DODGE, suits[i % 4], i + 1))
    check('英姿：弃牌阶段手牌上限固定为 3（不按体力 2 计）', getHandLimit(me) === 3, getHandLimit(me))
}

{
    const { me } = yingziMatch()
    me.hp = 3
    me.hand = [0, 1].map((i) => card('c' + i, BasicCardName.DODGE, suits[i], i + 1))
    check('英姿：手牌少于 3 张时上限仍是 3（不会缩到体力上限）', getHandLimit(me) === 3, getHandLimit(me))
}

{
    const { me } = yingziMatch()
    me.hp = 1
    me.hand = [0, 1, 2, 3, 4].map((i) => card('c' + i, BasicCardName.DODGE, suits[i % 4], i + 1))
    check('英姿：1 血时上限也是 3（旧口径会变成 1）', getHandLimit(me) === 3, getHandLimit(me))
}

{
    const { state, me } = yingziMatch()
    check('英姿：摸牌阶段多摸一张（hasYingziSkill 命中界周瑜）', hasYingziSkill(me) === true)
    check('英姿：其他武将不享受 +1 摸牌', hasYingziSkill(state.generals[ME + 1]) === false)
}

{
    // 对照组：普通武将仍按体力计上限
    const state = build(['caocao', 'zhangfei', 'zhaoyun'], ['zhouyu_jie', 'sunquan', 'liubei'])
    const zf = state.generals[4]
    zf.hp = 2
    zf.hand = []
    check('英姿：只在界周瑜身上生效，别的武将仍按体力计上限', getHandLimit(zf) === 2, getHandLimit(zf))
}

{
    // 反间：文本口径按作者版（同花色弃置「至少两张」），实现里同一回合限一次
    const zy = getGeneralById('zhouyu_jie')
    const fanjian = zy?.skills.find((s) => s.id === 'zhouyu_jie_fanjian')
    check('反间：文本含「至少两张」口径', !!fanjian && fanjian.description.includes('至少两张'),
        fanjian?.description)
}
{
    const zy = getGeneralById('zhouyu_jie')
    check('界周瑜仍是 3 血吴势力男性', !!zy && zy.maxHp === 3 && zy.kingdom === 'wu' && zy.gender === 'male',
        zy && `${zy.maxHp}/${zy.kingdom}/${zy.gender}`)
}

console.log('[界华佗 普济]')

initHuatuoJieSkills({ askPickCard, drawForGeneral })

{
    const ht = getGeneralById('huatuo_jie')
    check('界华佗登记普济', !!ht && ht.skills.some((s) => s.id === 'huatuo_jie_puji'),
        ht?.skills.map((s) => s.id))
}

{
    const state = build(['huatuo_jie', 'zhangfei', 'zhaoyun'], ['caocao', 'sunquan', 'liubei'])
    const healer = state.generals[ME]
    const healed = state.generals[4]
    healed.hand = [
        card('h-black', BasicCardName.DODGE, CardSuit.SPADE, 4),
        card('h-red', BasicCardName.DODGE, CardSuit.HEART, 6),
    ]
    healer.hand = []
    state.deck = [card('d-red1', BasicCardName.DODGE, CardSuit.DIAMOND, 9),
        card('d-red2', BasicCardName.DODGE, CardSuit.DIAMOND, 11)]
    maybeHuatuoJiePuji(state, healer, healed)
    const ask = state.pendingResponseQueue[0]
    check('普济：使用【桃】后弹出重铸询问（目标是被救者）',
        ask?.type === 'skill_activate_confirm' && (ask.context as any).skillId === 'huatuo_jie_puji_recast'
        && ask.targetGeneralIndex === 4,
        ask && JSON.stringify({ type: ask.type, ctx: (ask.context as any).skillId, idx: ask.targetGeneralIndex }))

    // 选「重铸」→ 进入选黑色牌
    handleRespond(state, healed.playerId!, { action: 'recast', targetIndex: 4 } as any)
    const pick = state.pendingResponseQueue[0]
    check('普济：选择重铸后弹出选牌（候选只剩黑色牌）',
        pick?.type === 'skill_pick_card'
        && ((pick.context as any).candidateCardIds ?? []).length === 1,
        pick && JSON.stringify({ type: pick.type, cands: (pick.context as any).candidateCardIds }))

    // 选黑色牌 → 弃置并摸一张（红色）
    handleRespond(state, healed.playerId!, { cardIds: ['h-black'] } as any)
    check('普济：重铸后黑色牌进弃牌堆', state.discard.some((c) => c.id === 'h-black'),
        state.discard.map((c) => c.id))
    check('普济：重铸后手牌数不变（弃一张摸一张）', healed.hand.length === 2, healed.hand.map((c) => c.id))

    const show = state.pendingResponseQueue[0]
    check('普济：重铸后进入「是否展示所有手牌」',
        show?.type === 'skill_activate_confirm' && (show.context as any).skillId === 'huatuo_jie_puji_show',
        show && (show.context as any).skillId)

    // 展示全部手牌（两张都是红色）→ 界华佗摸一张
    const before = healer.hand.length
    state.deck = [card('d-red3', BasicCardName.DODGE, CardSuit.HEART, 3)]
    handleRespond(state, healed.playerId!, { action: 'show' } as any)
    check('普济：目标手牌全红时界华佗摸一张', healer.hand.length === before + 1,
        `${before} -> ${healer.hand.length}`)
}

{
    // 目标手牌并非全红时不摸牌
    const state = build(['huatuo_jie', 'zhangfei', 'zhaoyun'], ['caocao', 'sunquan', 'liubei'])
    const healer = state.generals[ME]
    const healed = state.generals[4]
    healed.hand = [card('n-black', BasicCardName.DODGE, CardSuit.CLUB, 2)]
    healer.hand = []
    state.deck = []
    maybeHuatuoJiePuji(state, healer, healed)
    // 没有黑色牌之外的选择：直接走到展示步骤
    state.pendingResponseQueue = []
    state.pendingResponseQueue.push({
        type: 'skill_activate_confirm' as any,
        targetGeneralIndex: 4,
        context: { skillId: 'huatuo_jie_puji_show', skillName: '普济', options: [] },
    })
    const before = healer.hand.length
    handleRespond(state, healed.playerId!, { action: 'show' } as any)
    check('普济：目标手牌不是全红时界华佗不摸牌', healer.hand.length === before,
        `${before} -> ${healer.hand.length}`)
}

console.log('[谋马超 铁骑]')

{
    const mc = getGeneralById('machao_mou')
    const tieqi = mc?.skills.find((s) => s.id === 'machao_mou_tieqi')
    check('铁骑：文本改为「同时展示一张手牌」判色', !!tieqi && tieqi.description.includes('同时展示一张手牌'),
        tieqi?.description)
}

{
    const state = build(['machao_mou', 'zhangfei', 'zhaoyun'], ['caocao', 'sunquan', 'liubei'])
    const me = state.generals[ME]
    const victim = state.generals[0]
    me.hand = [card('mc-red', BasicCardName.DODGE, CardSuit.HEART, 8)]
    victim.hand = [card('v-red', BasicCardName.DODGE, CardSuit.DIAMOND, 6)]
    state.deck = [card('dd1', BasicCardName.DODGE, CardSuit.CLUB, 3),
        card('dd2', BasicCardName.DODGE, CardSuit.CLUB, 4)]
    state.pendingResponseQueue = [{
        type: 'skill_activate_confirm' as any,
        targetGeneralIndex: ME,
        context: {
            skillId: 'machao_mou_tieqi',
            skillName: '铁骑',
            machao_tieqi_targetIndex: 0,
        },
    }]
    handleRespond(state, me.playerId!, { action: 'confirm' } as any)
    const selfPick = state.pendingResponseQueue[0]
    check('铁骑：确认后先请马超展示一张手牌',
        selfPick?.type === 'skill_pick_card' && (selfPick.context as any).skillId === 'machao_mou_tieqi_self',
        selfPick && `${selfPick.type}/${(selfPick.context as any).skillId}`)
    check('铁骑：确认后目标非锁定技失效（yijueNoSkillTurn 已记）',
        victim.yijueNoSkillTurn === state.turnSerial, String(victim.yijueNoSkillTurn))

    handleRespond(state, me.playerId!, { cardIds: ['mc-red'] } as any)
    const foePick = state.pendingResponseQueue[0]
    check('铁骑：马超展示后轮到目标展示',
        foePick?.type === 'skill_pick_card' && (foePick.context as any).skillId === 'machao_mou_tieqi_opp',
        foePick && `${foePick.type}/${(foePick.context as any).skillId}`)

    const before = me.hand.length
    handleRespond(state, victim.playerId!, { cardIds: ['v-red'] } as any)
    check('铁骑：双方均为红时马超摸两张（展示牌仍留在手里）',
        me.hand.length === before + 2, `${before} -> ${me.hand.length}`)
}

{
    // 双黑：目标把一张牌交给马超
    const state = build(['machao_mou', 'zhangfei', 'zhaoyun'], ['caocao', 'sunquan', 'liubei'])
    const me = state.generals[ME]
    const victim = state.generals[0]
    me.hand = [card('mc-black', BasicCardName.DODGE, CardSuit.SPADE, 8)]
    victim.hand = [card('v-black', BasicCardName.DODGE, CardSuit.CLUB, 6),
        card('v-other', BasicCardName.DODGE, CardSuit.HEART, 2)]
    state.deck = []
    state.pendingResponseQueue = [{
        type: 'skill_activate_confirm' as any,
        targetGeneralIndex: ME,
        context: { skillId: 'machao_mou_tieqi', skillName: '铁骑', machao_tieqi_targetIndex: 0 },
    }]
    handleRespond(state, me.playerId!, { action: 'confirm' } as any)
    handleRespond(state, me.playerId!, { cardIds: ['mc-black'] } as any)
    handleRespond(state, victim.playerId!, { cardIds: ['v-black'] } as any)
    const gain = state.pendingResponseQueue[0]
    check('铁骑：双黑时进入「马超挑牌」询问（问的是发动者）',
        gain?.type === 'skill_pick_card' && (gain.context as any).skillId === 'machao_mou_tieqi_gain'
        && gain.targetGeneralIndex === ME,
        gain && `${gain.type}/${(gain.context as any).skillId}`)
    check('铁骑：挑牌询问随带目标的完整手牌供界面展示',
        Array.isArray((gain?.context as any)?.watchHandCards)
        && ((gain?.context as any)?.watchHandCards as any[]).length === 2
        && (gain?.context as any)?.watchHandOwnerIndex === 0,
        JSON.stringify({ watch: ((gain?.context as any)?.watchHandCards ?? []).length, owner: (gain?.context as any)?.watchHandOwnerIndex }))
    const before = me.hand.length
    handleRespond(state, me.playerId!, { cardIds: ['v-other'] } as any)
    check('铁骑：马超获得自己挑中的一张牌', me.hand.length === before + 1
        && me.hand.some((c) => c.id === 'v-other'), me.hand.map((c) => c.id).join(','))
    check('铁骑：被挑走的牌离开目标手牌', !victim.hand.some((c) => c.id === 'v-other'),
        victim.hand.map((c) => c.id).join(','))
}

console.log('[界甘宁 奇袭]')

initGanningJieSkills({ askPickCard })

{
    const gn = getGeneralById('ganning_jie')
    const qixi = gn?.skills.find((s) => s.id === 'ganning_jie_qixi')
    check('界甘宁登记奇袭（限一次版）', !!qixi && qixi.description.includes('复原此技能'), qixi?.description)
    check('界甘宁不再挂基础甘宁的转化奇袭',
        !!gn && !gn.skills.some((s) => s.id === 'ganning_qixi'), gn?.skills.map((s) => s.id))
}

{
    const state = build(['ganning_jie', 'zhangfei', 'zhaoyun'], ['caocao', 'sunquan', 'liubei'])
    const me = state.generals[ME]
    const victim = state.generals[0]
    state.turnPhase = TurnPhase.ACTION
    state.activeGeneralIndex = ME
    victim.hand = [card('v1', BasicCardName.DODGE, CardSuit.HEART, 5), card('v2', BasicCardName.DODGE, CardSuit.CLUB, 7)]
    me.hand = [card('m-black', BasicCardName.DODGE, CardSuit.SPADE, 9)]
    state.deck = []

    const use = handleUseSkill(state, me.playerId!, { skillId: 'ganning_jie_qixi', targetIndices: [0] })
    check('奇袭：发动后进入「选区域」的拆牌通道', !(use && 'error' in use),
        use && 'error' in use ? use.error : 'ok')
    const pick = state.pendingResponseQueue[0]
    check('奇袭：拆牌询问指向发动者、目标是所选角色',
        pick?.type === 'trick_target_card_pick' && (pick.context as any).targetIndex === 0,
        pick && `${pick.type}/${(pick.context as any).trickType}`)
    check('奇袭：拆牌之后排着「是否复原」的询问',
        state.pendingResponseQueue[1]?.type === 'skill_activate_confirm'
        && (state.pendingResponseQueue[1].context as any).skillId === 'ganning_jie_qixi_recover',
        state.pendingResponseQueue[1] && (state.pendingResponseQueue[1].context as any).skillId)

    // 同一阶段第二次发动被拒
    const again = handleUseSkill(state, me.playerId!, { skillId: 'ganning_jie_qixi', targetIndices: [0] })
    check('奇袭：本阶段第二次发动被拒绝', !!(again && 'error' in again),
        again && 'error' in again ? again.error : 'no error')

    // 拆掉目标一张手牌
    handleRespond(state, me.playerId!, { action: 'hand' } as any)
    check('奇袭：目标失去一张手牌', victim.hand.length === 1, victim.hand.map((c) => c.id).join(','))

    const askRecover = state.pendingResponseQueue[0]
    check('奇袭：拆牌结算后询问是否弃黑牌复原',
        askRecover?.type === 'skill_activate_confirm'
        && (askRecover.context as any).skillId === 'ganning_jie_qixi_recover',
        askRecover && (askRecover.context as any).skillId)

    // 弃一张黑色牌 → 复原
    handleRespond(state, me.playerId!, { action: 'recover' } as any)
    const pickBlack = state.pendingResponseQueue[0]
    check('奇袭：复原需要选一张黑色牌',
        pickBlack?.type === 'skill_pick_card' && ((pickBlack.context as any).candidateCardIds ?? []).length === 1,
        pickBlack && `${pickBlack.type}`)
    handleRespond(state, me.playerId!, { cardIds: ['m-black'] } as any)
    check('奇袭：黑色牌进弃牌堆', state.discard.some((c) => c.id === 'm-black'),
        state.discard.map((c) => c.id).join(','))
    check('奇袭：复原后本阶段标记被清空', me.ganningJieQixiPhase === undefined, String(me.ganningJieQixiPhase))

    // 复原后可以再次发动
    const third = handleUseSkill(state, me.playerId!, { skillId: 'ganning_jie_qixi', targetIndices: [0] })
    check('奇袭：复原后可以再次发动', !(third && 'error' in third),
        third && 'error' in third ? third.error : 'ok')
}

console.log('[界甘宁 奇袭：复原可弃装备区黑色牌]')
{
    const state = build(['ganning_jie', 'zhangfei', 'zhaoyun'], ['caocao', 'sunquan', 'liubei'])
    const me = state.generals[ME]
    const victim = state.generals[0]
    state.turnPhase = TurnPhase.ACTION
    state.activeGeneralIndex = ME
    victim.hand = [card('v-e1', BasicCardName.DODGE, CardSuit.HEART, 5)]
    me.hand = [card('m-red-only', BasicCardName.DODGE, CardSuit.HEART, 9)]
    ;(me.equip as any).weapon = card('eq-black', BasicCardName.ATTACK, CardSuit.CLUB, 7)
    state.deck = []
    const use = handleUseSkill(state, me.playerId!, { skillId: 'ganning_jie_qixi', targetIndices: [0] })
    check('奇袭装备复原：首次发动成功', !(use && 'error' in use), use && 'error' in use ? use.error : 'ok')
    handleRespond(state, me.playerId!, { action: 'hand' } as any)
    handleRespond(state, me.playerId!, { action: 'recover' } as any)
    const pickBlack = state.pendingResponseQueue[0]
    check('奇袭装备复原：候选包含装备区黑色牌',
        pickBlack?.type === 'skill_pick_card' && ((pickBlack.context as any).candidateCardIds ?? []).includes('eq-black'),
        pickBlack && (pickBlack.context as any).candidateCardIds)
    handleRespond(state, me.playerId!, { cardIds: ['eq-black'] } as any)
    check('奇袭装备复原：装备区黑色牌被弃置并复原技能',
        !(me.equip as any).weapon && state.discard.some((c) => c.id === 'eq-black')
        && me.ganningJieQixiPhase === undefined,
        { weapon: (me.equip as any).weapon, discard: state.discard.map((c) => c.id), phase: me.ganningJieQixiPhase })
}
finishChecks('界周瑜改版检查')





