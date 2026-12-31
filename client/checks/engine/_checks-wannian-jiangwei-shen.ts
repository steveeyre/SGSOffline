/**
 * 新武将检查：万年公主（枕戈 / 兴汉）、神姜维（天任 / 九伐 / 平襄）。
 */
import { BasicCardName, CardCategory, CardSuit, ResponseType, TrickType, TurnPhase } from 'sgsoffline-shared'
import { handleRespond, handleUseSkill } from '../../src/engine/game-actions'
import { buildMatch as build, card, check, finishChecks, queue } from '../harness'
import { pendingCtx } from '../../src/engine/pending-context'
import { BRAWL_POOL_IDS, getGeneralById } from '../../src/engine/generals'
import { getAttackRange, getHandLimit } from '../../src/engine/game-state'
import { discardCardsOf } from '../../src/engine/game-actions/base'
import { runCardUsedHooks, runSlashUsedHooks } from '../../src/engine/game-actions/card-used-hooks'
import { dealDamage } from '../../src/engine/game-actions'
import {
    JIUFA, PINGXIANG, TIANREN, WANNIAN_XINGHAN, WANNIAN_ZHENGE,
    maybeWannianZhengePrep, syncShenjiangweiTianren,
} from '../../src/engine/game-actions/wannian-jiangwei-shen-skills'

const idxOf = (s: any, id: string) => s.generals.findIndex((g: any) => g.generalId === id)
/** 目标无【闪】也需在 DODGE 询问里放弃，伤害才结算 */
function declineDodges(s: any): void {
    for (let guard = 0; guard < 20; guard++) {
        const p = s.pendingResponseQueue.find((q: any) => q.type === ResponseType.DODGE)
        if (!p) return
        handleRespond(s, s.generals[p.targetGeneralIndex].playerId, { action: 'decline' } as any)
    }
}
const pt = (s: any, id: string, type?: ResponseType) =>
    s.pendingResponseQueue.find((p: any) => pendingCtx(p).skillId === id && (!type || p.type === type))

function fresh(seed: number, turnPhase = TurnPhase.ACTION): any {
    const s: any = build(['wanniangongzhu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], seed)
    s.pendingResponseQueue = []
    s.turnSerial = 3000 + seed
    s.actionPhaseSerial = 0
    s.turnPhase = turnPhase
    const wnIdx = idxOf(s, 'wanniangongzhu')
    s.activePlayerFaction = s.generals[wnIdx].faction
    s.activeGeneralIndex = wnIdx
    s.deck = Array.from({ length: 30 }, (_, i) => card(`wj-${seed}-${i}`, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    return s
}

console.log('[万年公主 / 神姜维 数据]')
{
    const wn = getGeneralById('wanniangongzhu')!
    const jw = getGeneralById('jiangwei_shen')!
    check('万年公主 3 体力且含枕戈/兴汉',
        wn.maxHp === 3 && wn.skills.some(s => s.id === 'wanniangongzhu_zhenge')
        && wn.skills.some(s => s.id === 'wanniangongzhu_xinghan'))
    check('神姜维 4 体力且含天任/九伐/平襄',
        jw.maxHp === 4 && jw.skills.some(s => s.id === 'jiangwei_shen_tianren')
        && jw.skills.some(s => s.id === 'jiangwei_shen_jiufa')
        && jw.skills.some(s => s.id === 'jiangwei_shen_pingxiang'))
    check('两名武将都在乱斗池', ['wanniangongzhu', 'jiangwei_shen'].every(id => BRAWL_POOL_IDS.includes(id)))
}

console.log('[万年公主·枕戈：攻击范围+1、上限+5、满范围可令其视为出杀]')
{
    const s = fresh(9301, TurnPhase.ACTION)
    const wn = s.generals[idxOf(s, 'wanniangongzhu')]
    const target = s.generals[idxOf(s, 'sunquan')]
    const foe = s.generals[idxOf(s, 'caocao')]
    const before = getAttackRange(target, foe, s.generals).range
    maybeWannianZhengePrep(s, wn)
    check('枕戈：准备阶段弹出询问', !!pt(s, WANNIAN_ZHENGE, ResponseType.SKILL_ACTIVATE_CONFIRM), queue(s))
    handleRespond(s, wn.playerId, { action: 'confirm' } as any)
    check('枕戈：确认后进入选角色', !!pt(s, `${WANNIAN_ZHENGE}_choose`, ResponseType.SKILL_CHOOSE_TARGET), queue(s))
    handleRespond(s, wn.playerId, { targetIndex: s.generals.indexOf(target) } as any)
    check('枕戈：目标攻击范围 +1', target.wannianZhengeRange === 1
        && getAttackRange(target, foe, s.generals).range === before + 1,
        { z: target.wannianZhengeRange, before, after: getAttackRange(target, foe, s.generals).range })
    // 每名角色至多 +5
    target.wannianZhengeRange = 5
    s.pendingResponseQueue = []
    maybeWannianZhengePrep(s, wn)
    const cands = (pendingCtx(s.pendingResponseQueue[0]) as any).wannian_zhenge_candidates as number[]
    check('枕戈：已达 +5 的角色不再成为候选', !cands.includes(s.generals.indexOf(target)), cands)
}
{
    // 只剩己方与一名敌人：范围 1 覆盖所有其他角色，可视为对该敌人使用【杀】
    const s = fresh(9302, TurnPhase.ACTION)
    const wn = s.generals[idxOf(s, 'wanniangongzhu')]
    const target = s.generals[idxOf(s, 'sunquan')]
    const foe = s.generals[idxOf(s, 'zhenji')]
    for (const g of s.generals) if (g !== wn && g !== target && g !== foe) g.alive = false
    // 取相邻座位：把敌人放到邻座，保证在攻击范围内
    s.activeGeneralIndex = s.generals.indexOf(wn)
    maybeWannianZhengePrep(s, wn)
    handleRespond(s, wn.playerId, { action: 'confirm' } as any)
    handleRespond(s, wn.playerId, { targetIndex: s.generals.indexOf(wn) } as any)
    const ask = pt(s, `${WANNIAN_ZHENGE}_slash_ask`, ResponseType.SKILL_ACTIVATE_CONFIRM)
    check('枕戈：所有其他角色都在范围内 → 弹出视为出杀', !!ask, queue(s))
    handleRespond(s, wn.playerId, { action: 'confirm' } as any)
    check('枕戈：选择另一名角色作为【杀】目标',
        !!pt(s, `${WANNIAN_ZHENGE}_slash_target`, ResponseType.SKILL_CHOOSE_TARGET), queue(s))
    const hpBefore = foe.hp
    handleRespond(s, wn.playerId, { targetIndex: s.generals.indexOf(foe) } as any)
    declineDodges(s)
    check('枕戈：视为使用【杀】造成伤害', foe.hp === hpBefore - 1, { before: hpBefore, after: foe.hp, queue: queue(s) })
}

console.log('[万年公主·兴汉：枕戈角色本回合第一张杀造成伤害后摸牌]')
{
    const s = fresh(9303, TurnPhase.ACTION)
    const wn = s.generals[idxOf(s, 'wanniangongzhu')]
    const chosen = s.generals[idxOf(s, 'sunquan')]
    const foe = s.generals[idxOf(s, 'caocao')]
    chosen.wannianZhengeRange = 1
    wn.hand = [card('xh-wn-1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    chosen.hand = [card('xh-ch-1', BasicCardName.DODGE, CardSuit.HEART, 3), card('xh-ch-2', BasicCardName.DODGE, CardSuit.HEART, 4)]
    s.deck = Array.from({ length: 10 }, (_, i) => card(`xh-d${i}`, BasicCardName.PEACH, CardSuit.HEART, 5))
    const slash = card('xh-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    runSlashUsedHooks(s, chosen, slash)
    const before = wn.hand.length
    const range = getAttackRange(chosen, foe, s.generals).range
    dealDamage(s, chosen, foe, 1, slash.id, { fromSlash: true })
    const expect = Math.min(5, Math.max(1, range))
    check('兴汉：非全场唯一最多手牌 → 摸攻击范围张（至多5）', wn.hand.length === before + expect,
        { before, after: wn.hand.length, range })
    // 第二张杀不再是本回合第一张
    const slash2 = card('xh-slash-2', BasicCardName.ATTACK, CardSuit.SPADE, 8)
    runSlashUsedHooks(s, chosen, slash2)
    const before2 = wn.hand.length
    dealDamage(s, chosen, foe, 1, slash2.id, { fromSlash: true })
    check('兴汉：本回合第二张【杀】不触发', wn.hand.length === before2, { before2, after: wn.hand.length })
}
{
    const s = fresh(9304, TurnPhase.ACTION)
    const wn = s.generals[idxOf(s, 'wanniangongzhu')]
    const chosen = s.generals[idxOf(s, 'sunquan')]
    const foe = s.generals[idxOf(s, 'caocao')]
    chosen.wannianZhengeRange = 2
    wn.hand = [5, 6, 7, 8, 9].map((v, i) => card(`xh-u${i}`, BasicCardName.DODGE, CardSuit.HEART, v))
    for (const g of s.generals) if (g !== wn) g.hand = []
    s.deck = Array.from({ length: 10 }, (_, i) => card(`xh-u${i}`, BasicCardName.PEACH, CardSuit.HEART, 5))
    const slash = card('xh-uniq', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    runSlashUsedHooks(s, chosen, slash)
    const before = wn.hand.length
    dealDamage(s, chosen, foe, 1, slash.id, { fromSlash: true })
    check('兴汉：手牌数为全场唯一最多 → 只摸 1 张', wn.hand.length === before + 1, { before, after: wn.hand.length })
}

console.log('[神姜维·天任：非使用进弃牌堆攒标记，满上限加体力上限并摸两张]')
{
    // 用真实神姜维武将重建一局
    const st: any = build(['jiangwei_shen', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 9305)
    st.pendingResponseQueue = []
    st.turnSerial = 9305
    st.turnPhase = TurnPhase.ACTION
    st.deck = Array.from({ length: 10 }, (_, i) => card(`tr-d${i}`, BasicCardName.PEACH, CardSuit.HEART, 5))
    const god = st.generals[idxOf(st, 'jiangwei_shen')]
    god.maxHp = 4
    god.hp = 4
    god.tianrenMarks = 3
    god.hand = []
    const basic = card('tr-basic', BasicCardName.DODGE, CardSuit.HEART, 2)
    discardCardsOf(st, st.generals[idxOf(st, 'sunquan')], [basic])
    check('天任：基本牌因弃置进弃牌堆 → 标记满 4 移除、体力上限 +1 并摸两张',
        god.maxHp === 5 && god.tianrenMarks === 0 && god.hand.length === 2,
        { maxHp: god.maxHp, marks: god.tianrenMarks, hand: god.hand.length })
    // 装备不计数
    const equip = card('tr-equip', 'qinggang_sword' as any, CardSuit.SPADE, 6)
    equip.category = CardCategory.EQUIPMENT
    discardCardsOf(st, st.generals[idxOf(st, 'sunquan')], [equip])
    check('天任：装备牌不获得标记', (god.tianrenMarks ?? 0) === 0, god.tianrenMarks)
    // 因使用进入弃牌堆不计数
    const usedBasic = card('tr-used', BasicCardName.PEACH, CardSuit.HEART, 2)
    usedBasic.usedTurnSerial = st.turnSerial
    st.discard.push(usedBasic)
    syncShenjiangweiTianren(st)
    check('天任：本回合因使用进入弃牌堆的牌不计数', (god.tianrenMarks ?? 0) === 0, god.tianrenMarks)
    // 延时锦囊不计数，普通锦囊计数
    const delayed = card('tr-delayed', 'supply_shortage' as any, CardSuit.CLUB, 3)
    delayed.category = CardCategory.TRICK
    delayed.trickType = TrickType.DELAYED
    discardCardsOf(st, st.generals[idxOf(st, 'sunquan')], [delayed])
    check('天任：延时锦囊不获得标记', (god.tianrenMarks ?? 0) === 0, god.tianrenMarks)
    const trick = card('tr-trick', 'dismantle' as any, CardSuit.CLUB, 3)
    trick.category = CardCategory.TRICK
    trick.trickType = TrickType.INSTANT
    discardCardsOf(st, st.generals[idxOf(st, 'sunquan')], [trick])
    check('天任：普通锦囊因弃置进弃牌堆 → 标记 +1', god.tianrenMarks === 1, god.tianrenMarks)
}

console.log('[神姜维·九伐：使用九张不同牌名后亮出九张，选择重复点数牌各一张]')
{
    // 重建完整状态（神姜维在一号位）
    const st: any = build(['jiangwei_shen', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 9306)
    st.pendingResponseQueue = []
    st.turnSerial = 9306
    st.turnPhase = TurnPhase.ACTION
    st.log = []
    const jw = st.generals[idxOf(st, 'jiangwei_shen')]
    jw.hand = []
    const values = [1, 1, 2, 2, 3, 4, 5, 6, 7]
    st.deck = values.map((v, i) => card(`jf-c${i}`, BasicCardName.DODGE, CardSuit.HEART, v))
    const names = ['attack', 'dodge', 'peach', 'wine', 'duel', 'dismantle', 'steal', 'fire_attack', 'negate']
    for (const name of names) {
        runCardUsedHooks(st, jw, { id: `jf-${name}`, name, category: CardCategory.BASIC, suit: CardSuit.HEART, value: 1 } as any)
    }
    check('九伐：使用九张不同牌名后弹出确认', !!pt(st, JIUFA, ResponseType.SKILL_ACTIVATE_CONFIRM), queue(st))
    handleRespond(st, jw.playerId, { action: 'confirm' } as any)
    const pick = pt(st, JIUFA, ResponseType.SKILL_PICK_CARD)
    check('九伐：确认后进入选牌（重复点数 1、2 各一张）', !!pick, queue(st))
    const bad = handleRespond(st, jw.playerId, { cardIds: ['jf-c0', 'jf-c1'] } as any)
    check('九伐：不能都选同一点数', !!bad && 'error' in bad, bad)
    const handBefore = jw.hand.length
    const res = handleRespond(st, jw.playerId, { cardIds: ['jf-c0', 'jf-c2'] } as any)
    check('九伐：选择合法结算成功', !(res && 'error' in res), res)
    check('九伐：获得所选的重复点数牌各一张，其余置入弃牌堆',
        jw.hand.length >= handBefore + 2 && jw.hand.some((c: any) => c.id === 'jf-c0')
        && jw.hand.some((c: any) => c.id === 'jf-c2')
        && st.discard.filter((c: any) => String(c.id).startsWith('jf-c')).length === 7,
        { hand: jw.hand.map((c: any) => c.id), discard: st.discard.map((c: any) => c.id) })
    // 其余 7 张基本牌置入弃牌堆，会触发天任标记
    check('九伐：置入弃牌堆的牌触发天任（7 张基本牌 → 上限+1 后余 3 标记）',
        jw.maxHp === 5 && (jw.tianrenMarks ?? 0) === 3,
        { maxHp: jw.maxHp, marks: jw.tianrenMarks })
}

console.log('[神姜维·平襄：减 9 点体力上限、视为火杀、失去九伐且手牌上限改为体力上限]')
{
    const s: any = build(['jiangwei_shen', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 9307)
    s.pendingResponseQueue = []
    s.turnSerial = 9307
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = idxOf(s, 'jiangwei_shen')
    s.activePlayerFaction = s.generals[idxOf(s, 'jiangwei_shen')].faction
    const jw = s.generals[idxOf(s, 'jiangwei_shen')]
    const foe = s.generals[idxOf(s, 'zhenji')]
    jw.maxHp = 10
    jw.hp = 10
    jw.hand = []
    foe.hand = []
    const bad = handleUseSkill(s, jw.playerId, { skillId: PINGXIANG } as any)
    check('平襄：可发动（体力上限 10）', !bad, bad)
    const ask = pt(s, PINGXIANG, ResponseType.SKILL_CHOOSE_TARGET)
    check('平襄：减 9 点体力上限后进入至多九名角色选择', !!ask && jw.maxHp === 1, { maxHp: jw.maxHp, queue: queue(s) })
    const hpBefore = foe.hp
    const res = handleRespond(s, jw.playerId, { targetIndices: [s.generals.indexOf(foe)] } as any)
    check('平襄：选择目标结算成功', !(res && 'error' in res), res)
    declineDodges(s)
    check('平襄：视为使用火【杀】造成伤害', foe.hp === hpBefore - 1, { before: hpBefore, after: foe.hp, queue: queue(s) })
    check('平襄：失去九伐', (jw.lostSkills ?? []).includes(JIUFA), jw.lostSkills)
    jw.hand = [1, 2, 3].map((v) => card(`px-h${v}`, BasicCardName.DODGE, CardSuit.HEART, v))
    check('平襄：本局手牌上限改为体力上限', getHandLimit(jw, s.generals) === jw.maxHp,
        { limit: getHandLimit(jw, s.generals), maxHp: jw.maxHp })
    const again = handleUseSkill(s, jw.playerId, { skillId: PINGXIANG } as any)
    check('平襄：限定技已使用', !!again && 'error' in again, again)
}
{
    const s: any = build(['jiangwei_shen', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 9308)
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = idxOf(s, 'jiangwei_shen')
    const jw = s.generals[idxOf(s, 'jiangwei_shen')]
    jw.maxHp = 9
    jw.hp = 9
    const res = handleUseSkill(s, jw.playerId, { skillId: PINGXIANG } as any)
    check('平襄：体力上限不足 10 点时不能发动（避免减至 0 直接死亡）', !!res && 'error' in res, res)
}

finishChecks('万年公主 / 神姜维')
