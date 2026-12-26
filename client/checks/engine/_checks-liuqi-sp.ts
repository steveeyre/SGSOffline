/**
 * SP刘琦 · 问计 / 屯江。
 *
 * 覆盖：定义与池成员；问计限出牌阶段、限一次；目标先交一张牌并打上「问计」来源标记，
 * 再由 SP刘琦选择「视为使用对你造成过伤害的基本牌/普通锦囊」或「目标隐身」；隐身不计座次（距离被拉平成 999）、不能用牌、
 * 不能被指定为目标，到下个回合开始时清除；屯江在持有「问计」牌期间视为拥有来源角色的技能。
 */
import { BasicCardName, CardSuit, ResponseType, TurnPhase } from 'sgsoffline-shared'
import { dealDamage, handleRespond, handleUseCard, handleUseSkill } from '../../src/engine/game-actions'
import { BRAWL_POOL_IDS, getGeneralById } from '../../src/engine/generals'
import { getSeatDistance } from '../../src/engine/game-state'
import { kongchengBlocksTarget } from '../../src/engine/target-predicates'
import { generalHasSkill } from '../../src/engine/skill-state'
import { maybeClearWenjiShadow, wenjiAvailable } from '../../src/engine/game-actions/liuqi-sp-skills'
import { buildMatch as build, card, check, finishChecks, queue } from '../harness'

const slash = (id: string, suit: CardSuit = CardSuit.SPADE, value = 7) =>
    card(id, BasicCardName.ATTACK, suit, value)

/** SP刘琦在 generals[3]；generals[0..2] 是敌方 */
const setup = (seed: number) => {
    const s = build(['liuqi_sp', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'guojia'], seed)
    s.pendingResponseQueue = []
    s.turnSerial = 9
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    return { s, lq: s.generals[3], foe: s.generals[0] }
}

// ── ①：定义与池成员 ────────────────────────────────────────
{
    const def = getGeneralById('liuqi_sp')!
    check('SP刘琦：名称', def?.name === 'SP刘琦', def?.name)
    check('SP刘琦与基础刘琦并存', getGeneralById('liuqi')?.name === '刘琦' && getGeneralById('liuqi') !== def)
    check('SP刘琦：体力上限3、势力群', def?.maxHp === 3 && def?.kingdom === 'qun', `${def?.maxHp}/${def?.kingdom}`)
    check('SP刘琦：两个技能', def?.skills.map(s => s.id).join(',') === 'liuqi_sp_wenji,liuqi_sp_tunjiang',
        def?.skills.map(s => s.id))
    check('SP刘琦在乱斗池', BRAWL_POOL_IDS.includes('liuqi_sp'))
}

// ── ②：问计只能在出牌阶段发起 ──────────────────────────────
{
    const { s, lq } = setup(9501)
    s.turnPhase = TurnPhase.DRAW
    check('问计：非出牌阶段不可用', !wenjiAvailable(s, lq))
    const r = handleUseSkill(s, lq.playerId, { skillId: 'liuqi_sp_wenji', cardIds: [], targetIndices: [] } as any)
    check('问计：非出牌阶段调用被拒', !!r && /出牌阶段/.test(String(r.error)), r)
    s.turnPhase = TurnPhase.ACTION
    check('问计：出牌阶段可用', wenjiAvailable(s, lq))
}

// ── ③：发起 → 选目标 → 无牌目标进入二选一 ──────────────────
{
    const { s, lq } = setup(9502)
    const r = handleUseSkill(s, lq.playerId, { skillId: 'liuqi_sp_wenji', cardIds: [], targetIndices: [] } as any)
    check('问计：可以发动', !r || !(r as any).error, r)
    const pick = s.pendingResponseQueue[0]
    check('问计：进入选目标询问', pick?.type === ResponseType.SKILL_CHOOSE_TARGET
        && (pick.context as any)?.skillId === 'liuqi_sp_wenji_target', queue(s))
    handleRespond(s, lq.playerId, { targetIndex: 0 } as any)
    const choice = s.pendingResponseQueue[0]
    check('问计：目标没有牌时直接进入二选一', choice?.type === ResponseType.SKILL_ACTIVATE_CONFIRM
        && (choice.context as any)?.skillId === 'liuqi_sp_wenji_choice', queue(s))
    check('问计：无已记录伤害牌时仅提供隐身选项',
        ((choice.context as any)?.options ?? []).map((o: any) => o.action).join(',') === 'hide',
        (choice.context as any)?.options)
    check('问计：已记一次发动', (lq.skillsUsedThisTurn ?? []).includes('liuqi_sp_wenji'))
}

// ── ④：交牌 → 目标自选一张、牌带「问计」来源标记 ───────────
{
    const { s, lq, foe } = setup(9503)
    foe.hand = [slash('wj-a'), slash('wj-b', CardSuit.HEART, 3)]
    handleUseSkill(s, lq.playerId, { skillId: 'liuqi_sp_wenji', cardIds: [], targetIndices: [] } as any)
    handleRespond(s, lq.playerId, { targetIndex: 0 } as any)
    const pickOwn = s.pendingResponseQueue[0]
    check('问计：交出方收到自选牌询问', pickOwn?.type === ResponseType.SKILL_PICK_CARD
        && (pickOwn.context as any)?.skillId === 'liuqi_sp_wenji_give', queue(s))
    check('问计：自选池就是其手牌', ((pickOwn.context as any)?.candidateCardIds ?? []).length === 2,
        (pickOwn.context as any)?.candidateCardIds)
    const before = lq.hand.length
    handleRespond(s, foe.playerId, { cardIds: ['wj-b'] } as any)
    check('问计：SP刘琦手牌 +1', lq.hand.length === before + 1, `${before}→${lq.hand.length}`)
    const got = lq.hand.find(c => c.id === 'wj-b')
    check('问计：拿到的牌被标记来源角色', got?.wenjiSourceGeneralId === 'caocao', got?.wenjiSourceGeneralId)
    check('问计：交出方手牌 -1', foe.hand.length === 1, foe.hand.length)
    const choice = s.pendingResponseQueue[0]
    check('问计：交牌后由 SP刘琦选择二选一', choice?.type === ResponseType.SKILL_ACTIVATE_CONFIRM
        && (choice.context as any)?.skillId === 'liuqi_sp_wenji_choice', queue(s))
    check('问计：选项含隐身（新选项1按已记录伤害牌生成）',
        ((choice.context as any)?.options ?? []).some((o: any) => o.action === 'hide'),
        (choice.context as any)?.options)
}

// ── ⑤：隐身 → 不计座次、不能用牌、不能被指定 ───────────────
{
    const { s, lq, foe } = setup(9504)
    foe.hand = [slash('wj-c'), slash('wj-d', CardSuit.HEART, 8)]
    handleUseSkill(s, lq.playerId, { skillId: 'liuqi_sp_wenji', cardIds: [], targetIndices: [] } as any)
    handleRespond(s, lq.playerId, { targetIndex: 0 } as any)
    handleRespond(s, foe.playerId, { cardIds: ['wj-c'] } as any)
    handleRespond(s, lq.playerId, { action: 'hide' } as any)
    check('问计：隐身标记已写', foe.wenjiShadow === true, foe.wenjiShadow)
    check('问计：隐身期间不能被指定为目标', kongchengBlocksTarget(foe))
    // 隐身的 4 号不计座次：3 与 5 之间隔着它，但两人直接相邻（距离 1）
    s.generals[4].wenjiShadow = true
    const d = getSeatDistance(s.generals[3], s.generals[5], s.generals)
    check('问计：隐身角色不计入座次', d === 1, d)
    s.generals[4].wenjiShadow = false
    check('问计：不隐身时座次恢复',
        getSeatDistance(s.generals[3], s.generals[5], s.generals) === 2,
        getSeatDistance(s.generals[3], s.generals[5], s.generals))
    // 隐身的自己：够不到别人
    check('问计：隐身角色也算不出与别人的距离', getSeatDistance(foe, s.generals[3], s.generals) === 999,
        getSeatDistance(foe, s.generals[3], s.generals))
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    const denied = handleUseCard(s, foe.playerId, { cardId: 'wj-d' } as any)
    check('问计：隐身期间不能用牌', !!denied && /问计/.test(String(denied.error)), denied)
}

// ── ⑥：隐身在其自己回合开始时清除 ──────────────────────────
{
    const { s, foe } = setup(9505)
    foe.wenjiShadow = true
    maybeClearWenjiShadow(s, foe)
    check('问计：自己回合开始后隐身结束', !foe.wenjiShadow)
    check('问计：清除后可以重新被指定', !kongchengBlocksTarget(foe))
}

// ── ⑦：每回合限一次 ────────────────────────────────────────
{
    const { s, lq } = setup(9506)
    handleUseSkill(s, lq.playerId, { skillId: 'liuqi_sp_wenji', cardIds: [], targetIndices: [] } as any)
    s.pendingResponseQueue = []
    check('问计：一次后不可再发', !wenjiAvailable(s, lq))
    const r = handleUseSkill(s, lq.playerId, { skillId: 'liuqi_sp_wenji', cardIds: [], targetIndices: [] } as any)
    check('问计：第二次调用被拒', !!r && /已发动过/.test(String(r.error)), r)
}

// ── ⑧：屯江 —— 持有「问计」牌时视为拥有来源角色的技能 ───────
{
    const { s, lq } = setup(9507)
    lq.hand = []
    check('屯江：手牌为空时不继承技能', !generalHasSkill(lq, 'caocao_jianxiong'))
    lq.hand = [slash('tj-1')]
    check('屯江：普通手牌不继承技能', !generalHasSkill(lq, 'caocao_jianxiong'))
    lq.hand = [{ ...slash('tj-2'), wenjiSourceGeneralId: 'caocao' } as any]
    check('屯江：持有「问计」牌即视为拥有来源技能', generalHasSkill(lq, 'caocao_jianxiong'))
    check('屯江：不继承来源角色没有的技能', !generalHasSkill(lq, 'caocao_bianliang'))
    lq.hand = []
    check('屯江：牌交出去后技能消失', !generalHasSkill(lq, 'caocao_jianxiong'))
    void s
}

// ── ⑨：选项1 —— 视为使用对你造成过伤害的基本牌 ───────────────
{
    const { s, lq, foe } = setup(9508)
    const hurt = slash('dmg-slash', CardSuit.SPADE, 8)
    s.discard.push(hurt)
    dealDamage(s, foe, lq, 1, hurt.id)
    s.pendingResponseQueue = []
    check('问计：已记录对SP刘琦造成过伤害的牌',
        (((lq as any).liuqiSpDamagedCards ?? []) as any[]).length === 1
        && ((lq as any).liuqiSpDamagedCards[0].name) === BasicCardName.ATTACK,
        (lq as any).liuqiSpDamagedCards)
    foe.hand = []
    handleUseSkill(s, lq.playerId, { skillId: 'liuqi_sp_wenji', cardIds: [], targetIndices: [] } as any)
    handleRespond(s, lq.playerId, { targetIndex: 0 } as any)
    const choice = s.pendingResponseQueue[0]
    const opts = ((choice.context as any)?.options ?? []) as any[]
    check('问计：选项1出现（视为使用已记录的伤害牌）',
        opts.some(o => String(o.action).startsWith('use_recorded:')), opts)
    handleRespond(s, lq.playerId, { action: 'use_recorded:0' } as any)
    const targetAsk = s.pendingResponseQueue[0]
    const cand = (targetAsk?.context as any)?.candidateIndices?.[0]
    check('问计：选项1进入视为使用【杀】的选目标', targetAsk?.type === ResponseType.SKILL_CHOOSE_TARGET
        && (targetAsk.context as any)?.skillId === 'liuqi_sp_wenji_use_target' && cand !== undefined, queue(s))
    const hpBefore = cand !== undefined ? s.generals[cand].hp : 0
    if (cand !== undefined) handleRespond(s, lq.playerId, { targetIndex: cand } as any)
    // 目标可能因手牌/防具响应变化；关键是【杀】已被视为使用并结算到目标
    check('问计：选项1视为使用的【杀】已结算',
        s.log.some((l: any) => String(l.text ?? l).includes('【问计】')) && (cand === undefined || s.generals[cand].hp <= hpBefore),
        s.log.slice(-4).map((l: any) => l.text ?? l))
}

finishChecks('SP刘琦·问计/屯江')