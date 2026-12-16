/**
 * SP 邓艾 · 军屯（第三十二批，2026-12-16）。
 *
 * 覆盖：定义与池成员；达到阈值 X=上限−摸牌数 触发（摸牌数调为 X、上限 +1、体力不变、
 * 本回合封牌）；未达阈值不触发；判定区移出不计入；每回合至多一次；新回合计数与封牌解除；
 * 默认额定摸牌数与阈值口径。
 */
import { BasicCardName, CardSuit, TurnPhase } from 'sgsoffline-shared'
import { BRAWL_POOL_IDS, getGeneralById } from '../../src/engine/generals'
import {
    juntunBaseDraw, juntunBlocks, juntunThreshold, maybeJuntun,
} from '../../src/engine/game-actions/dengai-sp-skills'
import { buildMatch as build, card, check, finishChecks } from '../harness'

const mk = (id: string) => card(id, BasicCardName.ATTACK, CardSuit.SPADE, 9)

/** 邓艾在 generals[3]；对手 0~2，队友 4/5 */
const setup = (seed: number) => {
    const s = build(['dengai_sp', 'sunquan', 'machao'], ['zhangfei', 'lvmeng_jie', 'huatuo'], seed)
    s.pendingResponseQueue = []
    s.turnSerial = 31
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    const g = s.generals[3]
    g.hand = []
    g.judgeZone = []
    return { s, g }
}

// ── ①：定义与池成员 ──────────────────────────────────────────
{
    const def = getGeneralById('dengai_sp')!
    check('SP邓艾：6 体力 · 魏 · 男',
        def?.maxHp === 6 && def.kingdom === 'wei' && def.gender === 'male',
        `${def?.maxHp}/${def?.kingdom}/${def?.gender}`)
    check('SP邓艾：军屯', def?.skills.map(s => s.id).join(',') === 'dengai_sp_juntun',
        def?.skills.map(s => s.id))
    check('SP邓艾在乱斗池', BRAWL_POOL_IDS.includes('dengai_sp'))
    const { g } = setup(6001)
    check('默认额定摸牌数为 2', juntunBaseDraw(g) === 2, juntunBaseDraw(g))
    check('默认阈值 X = 6 − 2 = 4', juntunThreshold(g) === 4, juntunThreshold(g))
}

// ── ②：达到阈值触发：摸牌数调为 X、上限 +1、体力不变、本回合封牌 ──
{
    const { s, g } = setup(6002)
    g.hand = [mk('a'), mk('b'), mk('c'), mk('d')]
    maybeJuntun(s) // 记基线
    g.hand.splice(0, 4)
    maybeJuntun(s)
    check('军屯：失去 4 张达到 X=4，触发', g.juntunTriggeredTurn === 31, g.juntunTriggeredTurn)
    check('军屯：额定摸牌数调整为 4', g.juntunDrawCount === 4, g.juntunDrawCount)
    check('军屯：体力上限 6→7，当前体力不变', g.maxHp === 7 && g.hp === 6, `${g.maxHp}/${g.hp}`)
    check('军屯：本回合不能使用牌', juntunBlocks(s, g))
    check('军屯：触发后阈值 = 7 − 4 = 3', juntunThreshold(g) === 3, juntunThreshold(g))
}

// ── ③：未达阈值不触发 ───────────────────────────────────────
{
    const t = setup(6003)
    t.g.hand = [mk('e'), mk('f'), mk('g'), mk('h')]
    maybeJuntun(t.s)
    t.g.hand.splice(0, 3)
    maybeJuntun(t.s)
    check('军屯：只失去 3 张（<X=4）不触发',
        t.g.juntunTriggeredTurn === undefined && t.g.maxHp === 6,
        `${t.g.juntunTriggeredTurn}/${t.g.maxHp}`)
}

// ── ④：判定区移出不计入失去牌 ────────────────────────────────
{
    const u = setup(6004)
    u.g.hand = [mk('i'), mk('j'), mk('k'), mk('l')]
    u.g.judgeZone = [mk('j1')]
    maybeJuntun(u.s)
    u.g.judgeZone.splice(0, 1)
    maybeJuntun(u.s)
    check('军屯：判定区的牌移出不计入失去牌', (u.g.juntunLostCount ?? 0) === 0, u.g.juntunLostCount)
    u.g.hand.splice(0, 4)
    maybeJuntun(u.s)
    check('军屯：手牌失去 4 张后触发', u.g.juntunTriggeredTurn === 31, u.g.juntunTriggeredTurn)
}

// ── ⑤：本回合至多触发一次 ──────────────────────────────────
{
    const v = setup(6005)
    v.g.hand = [mk('m'), mk('n'), mk('o'), mk('p'), mk('q')]
    maybeJuntun(v.s)
    v.g.hand.splice(0, 4)
    maybeJuntun(v.s)
    const maxHpOnce = v.g.maxHp
    v.g.hand.splice(0, 1)
    maybeJuntun(v.s)
    check('军屯：触发后再失去牌不再重复结算',
        v.g.maxHp === maxHpOnce && v.g.juntunDrawCount === 4,
        `${v.g.maxHp}/${v.g.juntunDrawCount}`)
}

// ── ⑥：新回合计数重置、封牌解除 ────────────────────────────
{
    const w = setup(6006)
    w.g.hand = [mk('r'), mk('s'), mk('t'), mk('u')]
    maybeJuntun(w.s)
    w.g.hand.splice(0, 4)
    maybeJuntun(w.s)
    w.s.turnSerial = 32
    maybeJuntun(w.s)
    check('军屯：新回合计数重置、本回合未触发',
        w.g.juntunTurn === 32 && (w.g.juntunLostCount ?? 0) === 0 && w.g.juntunTriggeredTurn === undefined,
        `${w.g.juntunTurn}/${w.g.juntunLostCount}/${w.g.juntunTriggeredTurn}`)
    check('军屯：新回合封牌解除', !juntunBlocks(w.s, w.g))
}

finishChecks('SP邓艾 · 军屯')
