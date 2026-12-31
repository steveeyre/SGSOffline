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
    BasicCardName, CardCategory, CardSuit, EquipmentCardName, Faction, GamePhase, TrickCardName, TurnPhase,
} from 'sgsoffline-shared'
import { listPlayOptions } from '../../src/engine/local-ai'
import { currentPhaseKey } from '../../src/engine/game-actions/base'
import { respondSkillActivateConfirm } from '../../src/engine/ai-respond-branches'
import { pickSkillOption } from '../../src/engine/ai-skill-option'
import { isEnemy } from '../../src/engine/local-ai'
import { respondChooseTarget, respondSkillPickCard } from '../../src/engine/ai-respond-targets'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { mengmoChainBlocked } from '../../src/engine/local-ai'
import { markCentralCard } from '../../src/engine/game-actions/base'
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
    const juaoKeys = (s: any): string[] => optionKeys(s)
        .filter(k => k === 'guanyu_mou_juao' || k === 'skill:guanyu_mou_juao')
    check('倨傲：正对照（有可弃的牌且在攻击范围内）会报价',
        juaoKeys(weilinState(0)).length > 0, optionKeys(weilinState(0)))
    const juaoEmpty = weilinState(0)
    juaoEmpty.generals[0].hand = []
    check('倨傲：没有可弃的牌时不报价',
        juaoKeys(juaoEmpty).length === 0, optionKeys(juaoEmpty))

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
        markCentralCard(s, fire)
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
    // 奋剑原文是「你视为使用之」——无色虚拟【决斗】，不是黑色锦囊，帷幕拦不住（F-319 口径变更）
    check('奋剑：对帷幕（贾诩）也能报价无色虚拟【决斗】',
        optionKeys(fenjianState('jiaxu_jie')).includes('xiahourong_fenjian'),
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
                const c = card(`ljd${i}`, BasicCardName.ATTACK, CardSuit.SPADE, 7)
                s.discard.push(c)
                markCentralCard(s, c)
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
        // 伤害牌含群体锦囊：南蛮 / 万箭没有射程门槛，不该被「杀要够得着」那条条件挡掉
        check('击虚：南蛮入侵也算伤害牌，会报价',
            hasSkillOption(jixuState([card('jx3', TrickCardName.BARBARIANS, CardSuit.SPADE, 7, CardCategory.TRICK)]),
                'menghuo_mou_jixu'))
        check('击虚：万箭齐发也算伤害牌，会报价',
            hasSkillOption(jixuState([card('jx4', TrickCardName.ARROWS, CardSuit.HEART, 1, CardCategory.TRICK)]),
                'menghuo_mou_jixu'))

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
        {
            // 决策标尺 brawl-1016-77：董白手里 3 张黑牌，连诛可连续点名换人重复，却只报 46 分输给普通【杀】。
            const s: any = build(['sunquan', 'huatuo', 'caocao'], ['dongbai', 'zhenji', 'guojia'], 510)
            s.phase = GamePhase.PLAYING
            s.activeGeneralIndex = 0
            s.turnPhase = TurnPhase.ACTION
            s.turnSerial = 60
            s.pendingResponseQueue = []
            s.generals[0].hand = [
                card('lzp-attack', BasicCardName.ATTACK, CardSuit.DIAMOND, 3),
                card('lzp-wine', BasicCardName.WINE, CardSuit.SPADE, 9),
                card('lzp-dismantle', TrickCardName.DISMANTLE, CardSuit.CLUB, 3, CardCategory.TRICK),
                card('lzp-steal', TrickCardName.STEAL, CardSuit.SPADE, 4, CardCategory.TRICK),
            ]
            const opts = listPlayOptions(s, AI_PLAYER_ID)
            const lz = opts.find((o) => o.key === 'dongbai_lianzhu')
            const sl = opts.find((o) => o.key === 'slash')
            check('连诛：多张黑牌且可重复点名时，连诛优先于普通【杀】',
                !!lz && !!sl && lz.score > sl.score,
                { keys: opts.map((o) => `${o.key}:${o.score}`) })
        }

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
                { skillId: 'huangfusong_yanjing', huangfusong_yanjing_cands: [3, 4, 5] } as any, 0, payload)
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
                { skillId: 'huangfusong_fenyue', huangfusong_fenyue_form: form } as any, 0, payload)
            return payload
        }
        check('奋钺：阳面（白摸两张）一律确认', fenyueConfirm('yang', []).action === 'fenyue')
        check('奋钺：阴面无牌可交时不确认',
            fenyueConfirm('yin', []).action !== 'fenyue')

        // 真 pending 的 ctx 一定带 `options`（引擎把可选项一起塞进 context）。
        // 旧实现把「有 options 就交给通用选项打分」放在技能分支表之前，于是「既给 options、
        // 又在分支表里登记过」的技能永远走不到专属分支：焰靖 / 勤慎 因此在 4 局探针里零触发。
        // 这两条断言专门守「带 options 时仍以专属分支为准」。
        check('焰靖：pending 带 options 时仍走专属分支（不被选项打分吞掉）', (() => {
            const s: any = build(['sunquan', 'huatuo', 'caocao'], ['huangfusong', 'zhenji', 'guojia'], 513)
            s.phase = GamePhase.PLAYING
            s.activeGeneralIndex = 0
            s.turnPhase = TurnPhase.ACTION
            s.generals[3].hp = 2
            const payload: any = {}
            respondSkillActivateConfirm(s, AI_PLAYER_ID, {
                skillId: 'huangfusong_yanjing',
                huangfusong_yanjing_cands: [3, 4, 5],
                options: [{ action: 'yanjing', label: '发动【焰靖】' }],
            } as any, 0, payload)
            return payload.action === 'yanjing'
        })())

        check('勤慎：pending 带 options 时仍判定发动（白摸 X 张）', (() => {
            const s: any = build(['sunquan', 'huatuo', 'caocao'], ['sunziliufang', 'zhenji', 'guojia'], 514)
            s.phase = GamePhase.PLAYING
            s.activeGeneralIndex = 0
            s.turnPhase = TurnPhase.TURN_END
            const payload: any = {}
            respondSkillActivateConfirm(s, AI_PLAYER_ID, {
                skillId: 'sunziliufang_qinshen',
                qinshenCount: 2,
                options: [{ action: 'qinshen', label: '摸2张牌' }],
            } as any, 0, payload)
            return payload.action === 'qinshen'
        })())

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

console.log('[杨仪：狷狭 / 定措的 AI 报价]')
{
    // 狷狭：候选里有敌人就发（纯白用锦囊）
    const xiaanConfirm = (cands: number[]): any => {
        const s: any = build(['sunquan', 'huatuo', 'caocao'], ['yangyi', 'zhenji', 'guojia'], 513)
        const payload: any = {}
        respondSkillActivateConfirm(s, AI_PLAYER_ID, {
            skillId: 'yangyi_xiaan',
            yangyi_xiaan_cands: cands,
            options: [{ action: 'xiaan', label: '选择一名其他角色并开始视为使用普通锦囊' }],
        } as any, 0, payload)
        return payload
    }
    check('狷狭：候选里有敌人时发动', xiaanConfirm([3]).action === 'xiaan')
    check('狷狭：候选只有普通队友时不发动', xiaanConfirm([1]).action !== 'xiaan')
    // 队友默认不碰；只有「满血的卖血将」才值得把三张锦囊和欠账的刀送给他
    // 夹具：state.generals 顺序 = 第一参数（WARM，3..5）、第二参数（COOL，0..2），AI 在 0..2
    const xiaanAllyConfirm = (aiIds: [string, string, string]): any => {
        const s: any = build(['sunquan', 'huatuo', 'caocao'], aiIds, 516)
        const payload: any = {}
        respondSkillActivateConfirm(s, AI_PLAYER_ID, {
            skillId: 'yangyi_xiaan',
            yangyi_xiaan_cands: [0, 1],
            options: [{ action: 'xiaan', label: '选择一名其他角色并开始视为使用普通锦囊' }],
        } as any, 0, payload)
        return payload
    }
    check('狷狭：满血卖血队友可以作为目标（郭嘉遗计）',
        xiaanAllyConfirm(['guojia', 'zhenji', 'yangyi']).action === 'xiaan')
    check('狷狭：不会为了牌差去打普通队友（甄姬/孙权）',
        xiaanAllyConfirm(['zhenji', 'sunquan', 'yangyi']).action !== 'xiaan')

    // 选目标：敌人优先；没有敌人时才落到卖血队友
    const xiaanTarget = (cands: number[]): any => {
        const s: any = build(['sunquan', 'huatuo', 'caocao'], ['guojia', 'zhenji', 'yangyi'], 517)
        const payload: any = {}
        respondChooseTarget(s, AI_PLAYER_ID, { skillId: 'yangyi_xiaan_target', candidateIndices: cands } as any, 0, payload)
        return payload
    }
    check('狷狭：选目标优先敌人，不挑队友', xiaanTarget([2, 4]).targetIndex === 4)
    check('狷狭：只剩卖血队友时打他（让他卖血）', xiaanTarget([0, 1]).targetIndex === 0)

    // 选牌名：有【决斗】就先挑它（掉血 > 拆牌 > 顺牌 > 火攻）
    const pickName = (actions: string[]): any => {
        const s: any = build(['sunquan', 'huatuo', 'caocao'], ['yangyi', 'zhenji', 'guojia'], 514)
        const payload: any = {}
        respondSkillActivateConfirm(s, AI_PLAYER_ID,
            { skillId: 'yangyi_xiaan_pick', options: actions.map((a) => ({ action: a, label: a })) } as any, 0, payload)
        return payload
    }
    check('狷狭：有决斗优先挑决斗', pickName(['trick:dismantle', 'trick:duel', 'finish']).action === 'trick:duel',
        JSON.stringify(pickName(['trick:dismantle', 'trick:duel', 'finish']).action))
    check('狷狭：只剩结束选项时收手', pickName(['finish']).action === 'finish')

    // 定措：白摸两张一律确认
    const dingcuoPayload: any = {}
    const ds: any = build(['sunquan', 'huatuo', 'caocao'], ['yangyi', 'zhenji', 'guojia'], 515)
    respondSkillActivateConfirm(ds, AI_PLAYER_ID, {
        skillId: 'yangyi_dingcuo',
        options: [{ action: 'dingcuo', label: '摸两张牌（颜色不同再弃一张手牌）' }],
    } as any, 0, dingcuoPayload)
    check('定措：摸两张一律确认', dingcuoPayload.action === 'dingcuo')
    // 轻袭（SP许攸）：靠【离叛】把势力变更成「群」才开得出来，而 SP许攸初始是魏。
    // 变更势力按「盟友多、敌人少」算账，群势力要额外加分——否则平手时会挑到别的势力，
    // 轻袭整条线白断（自对弈里 4 局 0 次的根因）。
    {
        const lipanPick = (enemyHand: number, withQingxi: boolean): string => {
            const s: any = build(['xuyou_sp', 'huatuo', 'caocao'], ['zhenji', 'guojia', 'sunquan'], 517)
            const meIdx = s.generals.findIndex((g: any) => g.generalId === 'xuyou_sp')
            const me = s.generals[meIdx]
            const mates = s.generals
                .map((g: any, i: number) => ({ g, i }))
                .filter(({ g, i }: { g: any; i: number }) => i !== meIdx && !isEnemy(s, g, AI_PLAYER_ID))
            const foes = s.generals
                .map((g: any, i: number) => ({ g, i }))
                .filter(({ g, i }: { g: any; i: number }) => i !== meIdx && isEnemy(s, g, AI_PLAYER_ID))
            me.hand = [1, 2, 3, 4, 5].map((i) => card(`lp${i}`, BasicCardName.DODGE, CardSuit.HEART, i))
            me.kingdomOverride = 'wei'
            mates[0].g.kingdomOverride = 'qun'
            mates[1].g.kingdomOverride = 'shu'
            foes[0].g.kingdomOverride = 'wei'
            foes[0].g.hand = Array.from({ length: enemyHand },
                (_, i) => card(`lpe${i}`, BasicCardName.ATTACK, CardSuit.SPADE, i + 1))
            if (!withQingxi) me.lostSkills = ['xuyou_sp_qingxi']
            return pickSkillOption(s, me, AI_PLAYER_ID, 'xuyou_sp_lipan',
                ['shu', 'wu', 'qun', 'decline'].map((a) => ({ action: a, label: a })), {})
        }
        check('离叛：轻袭能开时优先变群（同分靠加分打破）', lipanPick(2, true) === 'qun', lipanPick(2, true))
        check('离叛：没有轻袭时不额外偏向群', lipanPick(6, false) !== 'qun', lipanPick(6, false))
    }

    // 金烬（谋戏志才）：本回合弃牌堆有牌才报价；牌名只声明「改变局面」的四张；
    // 移出的牌在弃牌堆里而不是手牌里，选牌必须走弃牌堆（否则候选池为空 → 放弃 → 整条报价空转）。
    {
        const jinjinState = (discards: number): any => {
            const s: any = build(['sunquan', 'huatuo', 'caocao'], ['xizhicai_mou', 'zhenji', 'guojia'], 516)
            s.phase = GamePhase.PLAYING
            s.activeGeneralIndex = 0
            s.turnPhase = TurnPhase.ACTION
            s.turnSerial = 516
            s.pendingResponseQueue = []
            s.turnDiscardBaseline = []
            s.generals[0].hand = [card('jj_h', BasicCardName.DODGE, CardSuit.HEART, 4)]
            s.discard = []
            for (let i = 0; i < discards; i += 1) {
                const c = card(`jj_d${i}`, BasicCardName.ATTACK, i % 2 ? CardSuit.SPADE : CardSuit.CLUB, 3 + i)
                s.discard.push(c)
                markCentralCard(s, c)
            }
            return s
        }
        const hasJinjin = (s: any): boolean => listPlayOptions(s, AI_PLAYER_ID)
            .map((o) => o.key).some((k) => k === 'xizhicai_mou_jinjin' || k === 'skill:xizhicai_mou_jinjin')
        check('金烬：本回合弃牌堆有牌会报价', hasJinjin(jinjinState(2)), JSON.stringify(listPlayOptions(jinjinState(2), AI_PLAYER_ID).map((o) => o.key)))
        check('金烬：弃牌堆空时不报价', !hasJinjin(jinjinState(0)))

        const jinjinName = (actions: string[]): any => {
            const s: any = jinjinState(2)
            const payload: any = {}
            respondSkillActivateConfirm(s, AI_PLAYER_ID,
                { skillId: 'xizhicai_mou_jinjin_name', options: actions.map((a) => ({ action: a, label: `【${a}】` })) } as any,
                0, payload)
            return payload
        }
        check('金烬：声明牌名优先【决斗】',
            jinjinName(['draw_two', 'dismantle', 'steal', 'duel', 'decline']).action === 'duel',
            JSON.stringify(jinjinName(['draw_two', 'dismantle', 'steal', 'duel', 'decline']).action))
        // 群体锦囊同样会打到己方，一换一不值 → 只剩它们时收手
        check('金烬：只剩群体锦囊时收手', jinjinName(['barbarians', 'arrows', 'decline']).action === 'decline',
            JSON.stringify(jinjinName(['barbarians', 'arrows', 'decline']).action))

        const jinjinPick = (): any => {
            const s: any = jinjinState(2)
            const payload: any = {}
            respondSkillPickCard(s, AI_PLAYER_ID, {
                skillId: 'xizhicai_mou_jinjin_pick', count: 1, maxPicks: 2,
                candidateCardIds: s.discard.map((c: any) => c.id),
            } as any, 0, payload)
            return payload
        }
        const jjPicked: string[] = jinjinPick().cardIds ?? []
        check('金烬：移出的牌从弃牌堆里选（手牌池里没有）', jjPicked.length > 0 && jjPicked.every((id) => id.startsWith('jj_d')),
            JSON.stringify(jjPicked))
        check('金烬：按花色各取一张，不超过 maxPicks',
            jjPicked.length === 2 && new Set(jjPicked).size === 2, JSON.stringify(jjPicked))
    }
    // 盟谟（SP鲁肃）的连锁：两边各有一名 SP鲁肃时，一方用【盟谟】顶无懈，另一方也会想用
    // ——换完的牌堆正好让对方「换过来更值钱」重新成立。引擎每次用完会清 `passedPlayerIds` 重开一问，
    // 于是两边来回换牌、窗口永不了结（实测自对弈 4/4 局 8000 步打满、盟谟日志 12.7 万条）。
    {
        // 判定本身（不跑对局）：窗口记的上一条无懈是谁、用什么打的。
        // 整局口径的证据在 CHANGELOG F-314：探针 4 局从「4/4 打满 8000 步、盟谟 12.7 万条」变成
        // 「0 失败、平均 220 步、盟谟 16 条」；这里只钉判定，避免每次 check 都跑整局。
        const chainState = (lastIdx: number | undefined, bySkill: boolean): any => {
            const s: any = build(['lusu_sp', 'huatuo', 'caocao'], ['zhenji', 'guojia', 'sunquan'], 518)
            s.negateWindow = lastIdx === undefined ? undefined : {
                trickCardName: 'duel', trickUserIndex: 0, trickTargetIndex: 3, trickTargetName: 'x',
                isCurrentlyNegated: false, hasFollowUpResponse: false, passedPlayerIds: [],
                startedAt: 0, anyoneHasNegate: true, lastNegateByIdx: lastIdx, lastNegateBySkill: bySkill,
            }
            return s
        }
        const lusuIdx = chainState(0, true).generals.findIndex((g: any) => g.generalId === 'lusu_sp')
        check('盟谟链：上一条无懈也是盟谟 → 不再跟',
            mengmoChainBlocked(chainState(lusuIdx, true)) === true)
        check('盟谟链：上一条是实体【无懈可击】→ 仍可跟',
            mengmoChainBlocked(chainState(lusuIdx, false)) === false)
        check('盟谟链：没有无懈窗口 → 不阻断', mengmoChainBlocked(chainState(undefined, true)) === false)
    }

    // ── 迎驾（董昭）：限定技，AI 必须真的发出去，且额外回合不能送给敌人 ──
    // 修复前探针 3 局里【迎驾】共 45 条日志，全是「可发动」没有一条「令…执行」，限定技整局空转。
    {
        const yjState = (handSize: number): any => {
            const s: any = build(['dongzhao', 'huatuo', 'caocao'], ['zhenji', 'guojia', 'sunquan'], 519)
            s.pendingResponseQueue = []
            s.generals[0].hand = []
            for (let i = 0; i < handSize; i++) {
                s.generals[0].hand.push(card(`yj${i}`, BasicCardName.DODGE, CardSuit.HEART, 2 + i))
            }
            return s
        }
        const askPayload = (handSize: number): any => {
            const s = yjState(handSize)
            const payload: any = {}
            respondSkillActivateConfirm(s, AI_PLAYER_ID, {
                skillId: 'dongzhao_yingjia',
                options: [{ action: 'confirm', label: '发动' }, { action: 'decline', label: '不发动' }],
                dongzhao_yingjia_candidates: [0, 1, 2, 3, 4, 5],
            } as any, 0, payload)
            return payload
        }
        check('迎驾：手上有牌可付就发动', askPayload(1).action === 'confirm', JSON.stringify(askPayload(1)))
        check('迎驾：一张手牌都没有时放弃（付不出代价）', askPayload(0).action === 'decline', JSON.stringify(askPayload(0)))
        // 选人：额外回合先摸两张再多打一轮，自家最划算；通用兜底的「第一个敌人」在这里是错的
        const yjTarget = (cands: number[]): any => {
            const s = yjState(2)
            const payload: any = {}
            respondChooseTarget(s, AI_PLAYER_ID,
                { skillId: 'dongzhao_yingjia_target', candidateIndices: cands } as any, 0, payload)
            return payload
        }
        check('迎驾：额外回合给自己（不按“第一个敌人”兜底）', yjTarget([0, 3, 4, 5]).targetIndex === 0,
            JSON.stringify(yjTarget([0, 3, 4, 5])))
        check('迎驾：自己不在候选里时给手牌最多的队友', (() => {
            const s = yjState(2)
            s.generals[1].hand = [card('a1', BasicCardName.DODGE, CardSuit.HEART, 2)]
            s.generals[2].hand = [
                card('b1', BasicCardName.DODGE, CardSuit.HEART, 2),
                card('b2', BasicCardName.DODGE, CardSuit.HEART, 3),
            ]
            const payload: any = {}
            respondChooseTarget(s, AI_PLAYER_ID,
                { skillId: 'dongzhao_yingjia_target', candidateIndices: [1, 2, 3] } as any, 0, payload)
            return payload.targetIndex === 2
        })())
    }

    // ── 选项型技能询问：AI 必须回答 options 之一，不能一律报 confirm ──
    // 这几项会被 aiAutoConfirm 的提前返回罩住：日志落成「收到无效选项『confirm』，按放弃处理」。
    {
        const ask = (s: any, skillId: string, ctx: Record<string, unknown>): any => {
            const payload: any = {}
            respondSkillActivateConfirm(s, AI_PLAYER_ID, { skillId, ...ctx } as any, 0, payload)
            return payload
        }

        // 节命（界荀彧）：受伤后应在 mode1 / mode2 中选，并给手牌少的队友补牌
        const jmState = (): any => {
            const s: any = build(['caocao', 'guojia', 'zhenji'], ['xunyu', 'ganning_shen', 'huatuo'], 520)
            s.pendingResponseQueue = []
            s.generals[1].hand = [
                card('jm1', BasicCardName.DODGE, CardSuit.HEART, 2),
                card('jm2', BasicCardName.DODGE, CardSuit.HEART, 5),
            ]
            s.generals[2].hand = [
                card('jm3', BasicCardName.DODGE, CardSuit.HEART, 8),
                card('jm4', BasicCardName.DODGE, CardSuit.HEART, 9),
                card('jm5', BasicCardName.DODGE, CardSuit.HEART, 10),
            ]
            const z = s.generals[0]
            z.hand = [card('zx1', BasicCardName.DODGE, CardSuit.HEART, 3), card('zx2', BasicCardName.DODGE, CardSuit.HEART, 4),
                card('zx3', BasicCardName.DODGE, CardSuit.HEART, 6), card('zx4', BasicCardName.DODGE, CardSuit.HEART, 7)]
            return s
        }
        const jmOpts = [
            { action: 'mode1', label: '选项1：摸X张，然后弃至X张' },
            { action: 'mode2', label: '选项2：摸两张，然后可能摸一张' },
        ]
        const jmPayload = ask(jmState(), 'xunyu_jieming', {
            xunyu_jieming_candidates: [0, 1, 2, 3, 4, 5], options: jmOpts,
        })
        check('节命：AI 报出合法选项 mode1（不是无效的 confirm）',
            jmPayload.action === 'mode1', JSON.stringify(jmPayload))
        const jmTgtState = jmState()
        const jmTgtPayload: any = {}
        respondChooseTarget(jmTgtState, AI_PLAYER_ID,
            { skillId: 'xunyu_jieming', candidateIndices: [0, 1, 2, 3, 4, 5] } as any, 0, jmTgtPayload)
        check('节命：补牌目标选到手牌更少的队友神甘宁',
            jmTgtPayload.targetIndex === 1, JSON.stringify(jmTgtPayload))

        // 极略·集智（神司马懿）：只有 jizhi 一个合法动作
        const jizhiPayload = ask(build(['caocao', 'guojia', 'zhenji'], ['simayi_shen', 'huatuo', 'sunquan'], 521),
            'simayi_shen_jizhi', { options: [{ action: 'jizhi', label: '移去1枚“忍”并摸一张牌' }] })
        check('极略·集智：AI 报出 jizhi（不是无效的 confirm）',
            jizhiPayload.action === 'jizhi', JSON.stringify(jizhiPayload))

        // 穆穆（孙鲁育）：无敌人装备且自己缺【杀】时选择获得防具
        const mumuState: any = build(['caocao', 'guojia', 'zhenji'], ['sunluyu', 'huatuo', 'sunquan'], 522)
        mumuState.pendingResponseQueue = []
        mumuState.generals[0].hand = [card('mm1', BasicCardName.DODGE, CardSuit.HEART, 2)]
        // 场上有防具牌（放在队友装备区，敌人无装备）时，缺【杀】的孙鲁育应选择获得防具
        mumuState.generals[4].equip.armor = card('mm-armor', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2, CardCategory.EQUIPMENT)
        const mumuPayload = ask(mumuState, 'sunluyu_mumu', {
            options: [{ action: 'discard', label: '弃置场上的一张装备牌' },
                { action: 'gainArmor', label: '获得场上的一张防具牌' }],
        })
        check('穆穆：AI 报出合法选项 gainArmor（不是无效的 confirm）',
            mumuPayload.action === 'gainArmor', JSON.stringify(mumuPayload))

        // 固政（界张昭张纮）：从弃牌中留好牌，把点数最低的一张交还
        const gzState: any = build(['caocao', 'guojia', 'zhenji'], ['zhangzhaozhanghong_jie', 'huatuo', 'sunquan'], 523)
        gzState.pendingResponseQueue = []
        const gzPayload = ask(gzState, 'zhangzhao_guzheng', {
            zhangzhao_guzheng_orderedIds: ['gz_low', 'gz_high'],
            options: [{ action: 'return:gz_low', label: '交还低点牌' },
                { action: 'return:gz_high', label: '交还高点牌' }],
        })
        check('固政：AI 报出合法选项 return:gz_low（不是无效的 confirm）',
            gzPayload.action === 'return:gz_low', JSON.stringify(gzPayload))

        // 献州（蔡夫人）：二选项 heal / damage，不能回无效的 confirm
        const xzState: any = build(['caocao', 'guojia', 'zhenji'], ['sunquan', 'caifuren', 'huatuo'], 524)
        xzState.pendingResponseQueue = []
        xzState.generals[0].hand = [card('xz-foe', BasicCardName.DODGE, CardSuit.HEART, 2)]
        // 0 号是 chooser，6 人桌 5 号是距离 1 的敌方，因此选择 damage 合法
        const xzPayload = ask(xzState, 'caifuren_xianzhou', {
            caifuren_xianzhou_userIndex: 1,
            caifuren_xianzhou_count: 2,
            caifuren_xianzhou_chooserIndex: 0,
            options: [
                { action: 'heal', label: '令蔡夫人回复2点体力' },
                { action: 'damage', label: '对其攻击范围内的至多2名角色各造成1点伤害' },
            ],
        })
        check('献州：AI 报出合法选项 damage（不是无效的 confirm）',
            xzPayload.action === 'damage', JSON.stringify(xzPayload))
    }
}

finishChecks('AI 出招合法性')

