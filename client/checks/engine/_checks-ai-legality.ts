/**
 * AI 出招合法性：报价的技能必须能过引擎的目标 / 次数校验。
 *
 * 这几条都是自对弈里被引擎拒掉过的候选——一次拒绝会让整条候选作废，高价候选还会把
 * 出牌阶段拉空，是「AI 明明能打却整回合空过」的主要来源。每条都配正对照：
 * 换掉触发条件后候选必须重新出现，避免用例空转。
 *
 *   node scripts/run-engine-checks.mjs checks/engine/_checks-ai-legality.ts
 */
import {
    BasicCardName, CardSuit, GamePhase, TrickCardName, TurnPhase,
} from 'sgsoffline-shared'
import { listPlayOptions } from '../../src/engine/local-ai'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks } from '../harness'

console.log('[AI 出招合法性]')

// ── AI 出招合法性：报价的技能必须能过引擎的目标 / 次数校验 ──
// 这四条都被自对弈的引擎拒绝过（一次拒绝会让整条候选作废，高价候选还会把出牌阶段拉空）。
// 每条都配一个正对照：换掉触发条件后候选必须重新出现，避免用例空转。
{
    const optionKeys = (state: any): string[] =>
        listPlayOptions(state, AI_PLAYER_ID).map((o) => o.key)

    /** 谋关羽作为行动方，手牌固定为一张【酒】（威临只对低价牌报价） */
    const weilinState = (usedSlashes: number): any => {
        const s: any = build(['sunquan', 'huatuo', 'caocao'], ['guanyu_mou', 'zhenji', 'guojia'], 501)
        s.phase = GamePhase.PLAYING
        s.activeGeneralIndex = 0
        s.turnPhase = TurnPhase.ACTION
        s.turnSerial = 51
        s.pendingResponseQueue = []
        s.attackUsedThisTurn = usedSlashes
        s.generals[0].hp = s.generals[0].maxHp
        s.generals[0].hand = [card('wl1', BasicCardName.WINE, CardSuit.SPADE, 2)]
        return s
    }
    check('威临：正对照（出杀次数还有）会报价',
        optionKeys(weilinState(0)).includes('skill:weilin'), optionKeys(weilinState(0)))
    check('威临：出杀次数用完时不报价',
        !optionKeys(weilinState(5)).includes('skill:weilin'), optionKeys(weilinState(5)))

    /** SP祝融，弃牌堆里只有一张本回合弃置的【火攻】 */
    const tanluanState = (enemyHand: number): any => {
        const s: any = build(['sunquan', 'huatuo', 'caocao'], ['zhurong_sp', 'zhenji', 'guojia'], 502)
        s.phase = GamePhase.PLAYING
        s.activeGeneralIndex = 0
        s.turnPhase = TurnPhase.ACTION
        s.turnSerial = 52
        s.pendingResponseQueue = []
        const zr = s.generals[0]
        zr.hand = []
        for (const g of s.generals) if (g !== zr) g.hand = []
        for (let i = 0; i < enemyHand; i++) s.generals[3].hand.push(card(`eh${i}`, BasicCardName.DODGE, CardSuit.HEART, 2 + i))
        const fire: any = card('tl_fire', TrickCardName.FIRE_ATTACK, CardSuit.HEART, 3)
        fire.discardTurn = s.turnSerial
        s.discard = [fire]
        return s
    }
    check('探乱：正对照（有带手牌的目标）会报价【火攻】',
        optionKeys(tanluanState(1)).includes('skill:tanluan'), optionKeys(tanluanState(1)))
    check('探乱：没有有手牌的目标时不报价【火攻】',
        !optionKeys(tanluanState(0)).includes('skill:tanluan'), optionKeys(tanluanState(0)))

    /** 谋朱然，唯一横置且有牌的角色由 holder 决定 */
    const jieluState = (holder: string): any => {
        const s: any = build([holder, 'zhenji', 'guojia'], ['zhuran_mou', 'sunquan', 'huatuo'], 503)
        s.phase = GamePhase.PLAYING
        s.activeGeneralIndex = 0
        s.turnPhase = TurnPhase.ACTION
        s.turnSerial = 53
        s.pendingResponseQueue = []
        s.generals[0].hand = []
        const tied = s.generals[3]
        tied.alive = true
        tied.chained = true
        tied.hand = [card('jl1', BasicCardName.DODGE, CardSuit.HEART, 2),
            card('jl2', BasicCardName.DODGE, CardSuit.HEART, 4)]
        for (const g of [s.generals[4], s.generals[5]]) {
            g.chained = false
            g.hand = []
        }
        return s
    }
    check('截路：正对照（可重置的横置目标）会报价',
        optionKeys(jieluState('sunquan')).includes('skill:jielu'), optionKeys(jieluState('sunquan')))
    check('截路：不会选结营（神刘备）当目标',
        !optionKeys(jieluState('liubei_shen')).includes('skill:jielu'), optionKeys(jieluState('liubei_shen')))

    /** 夏侯荣，只留一名敌人（帷幕贾诩 或 对照用的甄姬） */
    const fenjianState = (foe: string): any => {
        const s: any = build([foe, 'guojia', 'caocao'], ['xiahourong', 'sunquan', 'huatuo'], 504)
        s.phase = GamePhase.PLAYING
        s.activeGeneralIndex = 0
        s.turnPhase = TurnPhase.ACTION
        s.turnSerial = 54
        s.pendingResponseQueue = []
        const xr = s.generals[0]
        xr.hp = xr.maxHp
        xr.hand = []
        for (const g of [s.generals[4], s.generals[5]]) {
            g.alive = false
            g.hp = 0
        }
        s.generals[3].hand = [card('wf1', BasicCardName.DODGE, CardSuit.HEART, 6)]
        return s
    }
    check('奋剑：正对照（普通目标）会报价虚拟【决斗】',
        optionKeys(fenjianState('zhenji')).includes('xiahourong_fenjian'),
        optionKeys(fenjianState('zhenji')))
    check('奋剑：不会对帷幕（贾诩）使用黑色虚拟【决斗】',
        !optionKeys(fenjianState('jiaxu_jie')).includes('xiahourong_fenjian'),
        optionKeys(fenjianState('jiaxu_jie')))
}

    // 出杀次数：AI 与引擎必须同一口径（怀兵「改为」覆盖整段，曾让 AI 报价多出一张【杀】）
    {
        const slashState = (used: number): any => {
            const s: any = build(['sunquan', 'huatuo', 'caocao'], ['sunshangxiang_jie', 'zhenji', 'guojia'], 505)
            s.phase = GamePhase.PLAYING
            s.activeGeneralIndex = 0
            s.turnPhase = TurnPhase.ACTION
            s.turnSerial = 55
            s.pendingResponseQueue = []
            const ss = s.generals[0]
            ss.hand = [card('sl1', BasicCardName.THUNDER_SLASH, CardSuit.SPADE, 7)]
            ss.huaibingCount = 2 // 怀兵：次数改为 2，下面的 slashLimitDelta 不再叠加
            ss.slashLimitDelta = 2
            s.attackUsedThisTurn = used
            return s
        }
        const keys = (state: any): string[] => listPlayOptions(state, AI_PLAYER_ID).map((o) => o.key)
        check('出杀次数：正对照（只用了1张、怀兵允许2张）会报价【杀】',
            keys(slashState(1)).includes('slash'), keys(slashState(1)))
        check('出杀次数：怀兵封顶后不再多报价（AI 与引擎同一口径）',
            !keys(slashState(2)).includes('slash'), keys(slashState(2)))
    }

finishChecks('AI 出招合法性')
