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
    BasicCardName, CardCategory, CardSuit, GamePhase, TrickCardName, TurnPhase,
} from 'sgsoffline-shared'
import { listPlayOptions } from '../../src/engine/local-ai'
import { currentPhaseKey } from '../../src/engine/game-actions/base'
import { respondSkillActivateConfirm } from '../../src/engine/ai-respond-branches'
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

    // 技能实现：四条出牌阶段主动技的报价与引擎校验同口径。
    // 力激的次数上限、连诛的黑牌成本、击虚的「伤害牌」门槛、叛探的每阶段一次，
    // 都是 AI 侧按引擎同一口径自行复算的——复算写错就会变成「报价了但引擎拒绝」。
    {
        const hasSkillOption = (state: any, id: string): boolean =>
            listPlayOptions(state, AI_PLAYER_ID).map((o) => o.key)
                .some((k) => k === id || k === `skill:${id}`)

        /** 留赞在出牌阶段，手里一张【闪】；discards 控制本回合进弃牌堆的张数 */
        const lijiState = (discards: number): any => {
            const s: any = build(['sunquan', 'huatuo', 'caocao'], ['liuzan', 'zhenji', 'guojia'], 506)
            s.phase = GamePhase.PLAYING
            s.activeGeneralIndex = 0
            s.turnPhase = TurnPhase.ACTION
            s.turnSerial = 56
            s.pendingResponseQueue = []
            s.turnDiscardBaseline = []
            s.generals[0].hand = [card('lj1', BasicCardName.DODGE, CardSuit.HEART, 4)]
            s.discard = []
            for (let i = 0; i < discards; i += 1) {
                s.discard.push(card(`ljd${i}`, BasicCardName.ATTACK, CardSuit.SPADE, 7))
            }
            return s
        }
        check('力激：弃牌堆攒够 8 张会报价', hasSkillOption(lijiState(8), 'liuzan_liji'))
        check('力激：弃牌堆不够时（上限 0 次）不报价', !hasSkillOption(lijiState(0), 'liuzan_liji'))

        /** 谋孟获在出牌阶段；hand 决定有没有可用的伤害牌 */
        const jixuState = (handCards: any[]): any => {
            const s: any = build(['sunquan', 'huatuo', 'caocao'], ['menghuo_mou', 'zhenji', 'guojia'], 507)
            s.phase = GamePhase.PLAYING
            s.activeGeneralIndex = 0
            s.turnPhase = TurnPhase.ACTION
            s.turnSerial = 57
            s.pendingResponseQueue = []
            s.generals[0].hand = handCards
            return s
        }
        check('击虚：手里有【决斗】这类伤害牌会报价',
            hasSkillOption(jixuState([card('jx1', TrickCardName.DUEL, CardSuit.CLUB, 1)]), 'menghuo_mou_jixu'))
        check('击虚：手里没有伤害牌时不报价',
            !hasSkillOption(jixuState([card('jx2', BasicCardName.DODGE, CardSuit.HEART, 2)]), 'menghuo_mou_jixu'))

        /** 董白在出牌阶段；black 控制手里的是黑牌还是红牌 */
        const lianzhuState = (black: boolean): any => {
            const s: any = build(['sunquan', 'huatuo', 'caocao'], ['dongbai', 'zhenji', 'guojia'], 508)
            s.phase = GamePhase.PLAYING
            s.activeGeneralIndex = 0
            s.turnPhase = TurnPhase.ACTION
            s.turnSerial = 58
            s.pendingResponseQueue = []
            s.generals[0].hand = [card('lz1', BasicCardName.WINE, black ? CardSuit.SPADE : CardSuit.HEART, 3)]
            return s
        }
        check('连诛：手里有黑牌会报价', hasSkillOption(lianzhuState(true), 'dongbai_lianzhu'))
        check('连诛：只有红牌时不报价（黑牌是硬成本）', !hasSkillOption(lianzhuState(false), 'dongbai_lianzhu'))

        /** 高定在出牌阶段；stageUsed 控制本阶段是否已经发过叛探 */
        const pantanState = (stageUsed: boolean): any => {
            const s: any = build(['sunquan', 'huatuo', 'caocao'], ['gaoding', 'zhenji', 'guojia'], 509)
            s.phase = GamePhase.PLAYING
            s.activeGeneralIndex = 0
            s.turnPhase = TurnPhase.ACTION
            s.turnSerial = 59
            s.pendingResponseQueue = []
            s.generals[0].hand = [card('pt1', BasicCardName.DODGE, CardSuit.HEART, 5)]
            if (stageUsed) s.generals[0].pantanPhaseKey = currentPhaseKey(s)
            return s
        }
        check('叛探：手里有牌会报价', hasSkillOption(pantanState(false), 'gaoding_pantan'))
        check('叛探：本阶段已发过（阶段键一致）不再报价',
            !hasSkillOption(pantanState(true), 'gaoding_pantan'))

        // 技能确认（SKILL_ACTIVATE_CONFIRM）：焰靖要自跳 X 个阶段、奋钺阴面要交一张牌，
        // 都属「先付代价」，AI 必须看条件再点头——默认放弃，条件满足才发动。
        const yanjingConfirm = (enemyHp: number): any => {
            const s: any = build(['sunquan', 'huatuo', 'caocao'], ['huangfusong', 'zhenji', 'guojia'], 510)
            s.phase = GamePhase.PLAYING
            s.activeGeneralIndex = 0
            s.turnPhase = TurnPhase.ACTION
            s.generals[3].hp = enemyHp
            const payload: any = {}
            respondSkillActivateConfirm(s, AI_PLAYER_ID,
                { skillId: 'huangfusong_yanjing', yanjingCands: [3, 4, 5] } as any, 0, payload)
            return payload
        }
        check('焰靖：目标能打到 2 血以下才确认',
            yanjingConfirm(2).action === 'yanjing', JSON.stringify(yanjingConfirm(2)))
        check('焰靖：目标满血时不确认（避免自跳摸牌＋出牌阶段）',
            yanjingConfirm(4).action !== 'yanjing', JSON.stringify(yanjingConfirm(4)))

        const fenyueConfirm = (form: string, handCards: any[]): any => {
            const s: any = build(['sunquan', 'huatuo', 'caocao'], ['huangfusong', 'zhenji', 'guojia'], 511)
            s.phase = GamePhase.PLAYING
            s.activeGeneralIndex = 0
            s.turnPhase = TurnPhase.ACTION
            s.generals[0].hand = handCards
            const payload: any = {}
            respondSkillActivateConfirm(s, AI_PLAYER_ID,
                { skillId: 'huangfusong_fenyue', fenyueForm: form } as any, 0, payload)
            return payload
        }
        check('奋钺：阳面（白摸两张）一律确认', fenyueConfirm('yang', []).action === 'fenyue')
        check('奋钺：阴面无牌可交时不确认',
            fenyueConfirm('yin', []).action !== 'fenyue')

        // 青龙偃月刀：追杀用的那张【杀】若被黠慧锁住，报价必然被结算层拒（一次拒就让整条候选作废）
        const greenDragonConfirm = (slashCard: any): any => {
            const s: any = build(['sunquan', 'huatuo', 'caocao'], ['dongbai', 'zhenji', 'guojia'], 512)
            s.phase = GamePhase.PLAYING
            s.activeGeneralIndex = 0
            s.turnPhase = TurnPhase.ACTION
            s.generals[0].hp = 3
            s.generals[0].hand = [slashCard]
            const payload: any = {}
            respondSkillActivateConfirm(s, AI_PLAYER_ID,
                { skillId: 'equip_green_dragon' } as any, 0, payload)
            return payload
        }
        const xiahuiSlash = card('gd-locked', BasicCardName.ATTACK, CardSuit.SPADE, 7, CardCategory.BASIC, {
            xiahuiTagged: true, xiahuiHp: 3,
        })
        check('青龙刀：黠慧锁住的杀不作为追杀牌',
            greenDragonConfirm(xiahuiSlash).cardId === undefined,
            greenDragonConfirm(xiahuiSlash).cardId)
        check('青龙刀：普通杀照常追杀',
            typeof greenDragonConfirm(card('gd-plain', BasicCardName.ATTACK, CardSuit.SPADE, 8)).cardId === 'string')
    }

finishChecks('AI 出招合法性')
