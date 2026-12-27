/**
 * SP曹髦（潜龙 / 决讨 / 决进）与界曹丕（行殇 / 放逐）检查。
 *
 * 潜龙：获得牌 +1 / 受伤 +2 / 造成伤害 +3（每次事件只计一次，上限 20）；
 *       1 / 5 / 10 / 15 分别授予 清正 / 酒诗 / 放逐 / 决进（授予随“决”数双向同步，跌破即失去）；
 * 决讨：出牌阶段限一次，可失去任意个“决”，摸失去数量一半（向下取整）的牌。
 * 决进：限定技，把牌堆、弃牌堆、场上、所有角色的【闪】【桃】【酒】移出游戏。
 * 行殇：其他角色死亡时，获得其所有牌 或 回复 1 点体力。
 * 放逐：受到伤害后，令一名其他角色摸 X 张并翻面 或 弃 X 张并失去 1 点体力。
 */
import { BasicCardName, CardCategory, CardSuit, EquipSlot, GameMode, TrickCardName, TurnPhase } from 'sgsoffline-shared'
import { handleRespond, handleUseSkill } from '../../src/engine/game-actions'
import {
    JUE_CAP, addJue, initQianlongState, maybeCaopiXingshangOnDeath, maybeFangzhuAfterDamage,
    maybeQianlongDamage, syncQianlongCardGains,
} from '../../src/engine/game-actions/caomao-sp-skills'
import { dealDamage, drawCardsToHand } from '../../src/engine/game-actions/damage'
import { runTurnStart } from '../../src/engine/turn-start-phase'
import { BRAWL_POOL_IDS, getGeneralById } from '../../src/engine/generals'
import { generalHasSkill } from '../../src/engine/skill-state'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'

console.log('[SP曹髦：潜龙 / 决讨 / 决进；界曹丕：行殇 / 放逐]')

const dodgeOf = (id: string, value = 5) => card(id, BasicCardName.DODGE, CardSuit.HEART, value)

function setup() {
    // build(humanIds, aiIds)：暖方（人类）落在 generals[3..]
    const s: any = build(['caomao_sp', 'caopi_jie'], ['caocao', 'zhenji', 'guojia'])
    const cm = s.generals[3]
    const cp = s.generals[4]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 31
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 30 }, (_, i) => dodgeOf(`dk${i}`, (i % 9) + 1))
    return { s, cm, cp }
}

// ── ① 定义与入池
{
    const cmDef = getGeneralById('caomao_sp')!
    const cpDef = getGeneralById('caopi_jie')!
    check('SP曹髦 3 体力 / 魏 / 男',
        cmDef.maxHp === 3 && cmDef.kingdom === 'wei' && cmDef.gender === 'male',
        `${cmDef.maxHp}/${cmDef.kingdom}`)
    check('界曹丕 3 体力 / 魏 / 男',
        cpDef.maxHp === 3 && cpDef.kingdom === 'wei' && cpDef.gender === 'male',
        `${cpDef.maxHp}/${cpDef.kingdom}`)
    check('潜龙文本含四个门槛（清正为1个“决”）',
        ['1个，你获得技能“清正”', '5个，你获得技能“酒诗”',
            '10个，你获得技能“放逐”', '15个，你获得技能“决进”']
            .every(k => cmDef.skills[0].description.includes(k))
        && !cmDef.skills[0].description.includes('出牌阶段限一次'),
        cmDef.skills[0].description)
    const juetaoDef = cmDef.skills.find(sk => sk.id === 'caomao_sp_juetao')
    check('决讨为独立主动技能：出牌阶段限一次，失去任意个“决”摸一半',
        !!juetaoDef && juetaoDef.name === '决讨'
        && juetaoDef.description.includes('出牌阶段限一次')
        && juetaoDef.description.includes('失去任意个“决”')
        && juetaoDef.description.includes('向下取整'),
        juetaoDef?.description)
    check('潜龙授予四个技能',
        (cmDef.grantedSkills ?? []).length === 4
        && ['caocao_jie_qingzheng', 'caozhi_jie_jiushi', 'caopi_jie_fangzhu', 'caomao_sp_juejin']
            .every(id => (cmDef.grantedSkills ?? []).some(sk => sk.id === id)),
        (cmDef.grantedSkills ?? []).map(sk => sk.id))
    check('两名武将都在乱斗池',
        BRAWL_POOL_IDS.includes('caomao_sp') && BRAWL_POOL_IDS.includes('caopi_jie'), null)
}

// ── ② 开局没有“决”，上限 20
{
    const { s, cm } = setup()
    initQianlongState(s)
    check('开局没有“决”', (cm.jueMarks ?? 0) === 0, cm.jueMarks)
    check('没有“决”时没有任何授予技能',
        !generalHasSkill(cm, 'caocao_jie_qingzheng') && !generalHasSkill(cm, 'caomao_sp_juejin'), null)
    addJue(s, cm, 100, '测试')
    check('“决”不超过上限 20', cm.jueMarks === JUE_CAP, cm.jueMarks)
}

// ── ③ 门槛授予：1 / 5 / 10 / 15
{
    const { s, cm } = setup()
    initQianlongState(s)
    addJue(s, cm, 1, '测试') // 0 → 1
    check('1 个“决”获得清正', generalHasSkill(cm, 'caocao_jie_qingzheng'), cm.jueMarks)
    addJue(s, cm, 4, '测试') // 1 → 5
    check('5 个“决”获得酒诗（并置为已修改，翻面得锦囊）',
        generalHasSkill(cm, 'caozhi_jie_jiushi') && cm.jiushiModified === true, cm.jiushiModified)
    addJue(s, cm, 5, '测试') // 5 → 10
    check('10 个“决”获得放逐', generalHasSkill(cm, 'caopi_jie_fangzhu'), cm.jueMarks)
    check('10 个“决”还没有决进', !generalHasSkill(cm, 'caomao_sp_juejin'), null)
    addJue(s, cm, 5, '测试') // 10 → 15
    check('15 个“决”获得决进', generalHasSkill(cm, 'caomao_sp_juejin'), cm.jueMarks)
}

// ── ④ 造成 / 受到伤害得“决”（一次多点伤害只计一次）
{
    const { s, cm } = setup()
    initQianlongState(s)
    const other = s.generals[0]
    cm.hp = 5
    cm.maxHp = 5
    const before = cm.jueMarks ?? 0
    maybeQianlongDamage(s, other, cm, 1)
    check('受到1点伤害获得2个“决”', (cm.jueMarks ?? 0) === before + 2, cm.jueMarks)
    const before2 = cm.jueMarks ?? 0
    maybeQianlongDamage(s, other, cm, 2)
    check('一次受到2点伤害也只计一次，获得2个“决”', (cm.jueMarks ?? 0) === before2 + 2, cm.jueMarks)
    const before3 = cm.jueMarks ?? 0
    maybeQianlongDamage(s, cm, other, 2)
    check('一次造成2点伤害也只计一次，获得3个“决”',
        (cm.jueMarks ?? 0) === Math.min(JUE_CAP, before3 + 3), cm.jueMarks)
}

// ── ⑤ 获得牌得“决”（一次获得多张只计一次）
{
    const { s, cm } = setup()
    initQianlongState(s)
    cm.hand = []
    syncQianlongCardGains(s) // 建基线
    const before = cm.jueMarks ?? 0
    cm.hand.push(dodgeOf('g1'), dodgeOf('g2'))
    syncQianlongCardGains(s)
    check('一次获得2张牌只获得1个“决”', (cm.jueMarks ?? 0) === before + 1, cm.jueMarks)
    cm.hand.push(dodgeOf('g3'))
    syncQianlongCardGains(s)
    check('再一次获得1张再+1个“决”', (cm.jueMarks ?? 0) === before + 2, cm.jueMarks)
}

// ── ⑤a 同一动作内多次独立获得牌：跋扈摸1 + 摸牌阶段摸2 各计一次
{
    const { s, cm } = setup()
    s.mode = GameMode.DOUDIZHU
    cm.acquiredSkills = [...(cm.acquiredSkills ?? []), 'doudizhu_bahu']
    cm.hand = []
    s.deck = Array.from({ length: 30 }, (_, i) => dodgeOf(`bd${i}`, (i % 9) + 1))
    initQianlongState(s)
    runTurnStart(s)
    syncQianlongCardGains(s)
    const log = s.log.map((l: any) => typeof l === 'string' ? l : (l?.text ?? '')).join('\n')
    check('跋扈摸牌与摸牌阶段摸牌分别计一次潜龙（共2个决）',
        cm.jueMarks === 2 && cm.hand.length === 3
        && log.includes('发动【跋扈】，摸1张牌')
        && log.includes('摸了 2 张牌'),
        `jue=${cm.jueMarks} hand=${cm.hand.length}\n${log}`)
}
{
    const { s, cm } = setup()
    initQianlongState(s)
    cm.hand = []
    s.deck = Array.from({ length: 30 }, (_, i) => dodgeOf(`wd${i}`, (i % 9) + 1))
    drawCardsToHand(s, cm, 2)
    syncQianlongCardGains(s)
    check('摸牌事件已即时记决，动作末快照不重复计数',
        cm.jueMarks === 1 && cm.hand.length === 2,
        `jue=${cm.jueMarks} hand=${cm.hand.length}`)
}

// ── ⑤b 延时锦囊进入判定区不算“获得牌”（判定区的牌不属于角色）
{
    const { s, cm } = setup()
    initQianlongState(s)
    cm.hand = []
    cm.equip = {}
    cm.judgeZone = []
    syncQianlongCardGains(s)
    const before = cm.jueMarks ?? 0
    cm.judgeZone.push(card('cm-delayed', TrickCardName.OVERINDULGENCE, CardSuit.SPADE, 6,
        CardCategory.TRICK, { trickType: 'delayed' }))
    syncQianlongCardGains(s)
    check('延时锦囊进入判定区不算获得牌（不加“决”）',
        (cm.jueMarks ?? 0) === before, `jue=${cm.jueMarks} before=${before}`)
    cm.judgeZone = []
    syncQianlongCardGains(s)
    check('判定区的牌离开也不算失去牌（不触发潜龙）',
        (cm.jueMarks ?? 0) === before, `jue=${cm.jueMarks} before=${before}`)
}

// ── ⑤c 决讨：出牌阶段限一次，失去任意个“决”，摸失去数量一半（向下取整）的牌
{
    const { s, cm } = setup()
    initQianlongState(s)
    addJue(s, cm, 7, '测试') // 7 决：已拿清正(1) 与 酒诗(5)
    cm.hand = []
    s.deck = Array.from({ length: 30 }, (_, i) => dodgeOf(`jd${i}`, (i % 9) + 1))
    const oldActive: any = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'caomao_sp_qianlong' } as any)
    check('潜龙已移除主动弃决摸牌入口', !!oldActive && 'error' in oldActive, oldActive)
    const err = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'caomao_sp_juetao' } as any)
    check('决讨可以主动发动', !err, err)
    check('发动后询问要失去几个“决”', !!findPending(s, 'caomao_sp_juetao'), queue(s))
    const bad = handleRespond(s, HUMAN_PLAYER_ID, { amount: 8 } as any)
    check('超过持有的“决”被拒', !!bad && 'error' in bad, bad)
    handleRespond(s, HUMAN_PLAYER_ID, { amount: 5 } as any)
    // 失去 5 个，摸 2 张；这 2 张是「获得一次」，只 +1 个“决”
    check('失去5个“决”摸2张牌（这一次获得只+1个“决”）',
        cm.jueMarks === 7 - 5 + 1 && cm.hand.length === 2,
        `${cm.jueMarks}/${cm.hand.length}`)
    check('技能非永久：跌破5个失去酒诗，仍够1个保留清正',
        !generalHasSkill(cm, 'caozhi_jie_jiushi') && generalHasSkill(cm, 'caocao_jie_qingzheng'),
        cm.acquiredSkills)
    check('酒诗的修改标记一并复位', cm.jiushiModified !== true, cm.jiushiModified)
    addJue(s, cm, 2, '测试') // 3 → 5，回到酒诗门槛
    check('“决”回升到门槛后重新拿回酒诗',
        generalHasSkill(cm, 'caozhi_jie_jiushi') && cm.jiushiModified === true, cm.jueMarks)
    const twice: any = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'caomao_sp_juetao' } as any)
    check('决讨出牌阶段限一次（第二次被拒）',
        !!twice && twice.error.includes('已发动过'), twice)
}

// ── ⑥ 决进：把【闪】【桃】【酒】移出游戏
{
    const { s, cm } = setup()
    initQianlongState(s)
    addJue(s, cm, 20, '测试')
    s.discard = [
        card('d1', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('d2', BasicCardName.PEACH, CardSuit.HEART, 4),
        card('d3', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ]
    s.generals[0].hand = [
        card('h1', BasicCardName.WINE, CardSuit.SPADE, 9),
        card('h2', BasicCardName.ATTACK, CardSuit.SPADE, 8),
    ]
    cm.hand = [dodgeOf('cm1', 6)]
    const err = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'caomao_sp_juejin' } as any)
    check('决进可以发动', !err, err)
    check('牌堆里的【闪】被移出', !s.deck.some((c: any) => c.name === BasicCardName.DODGE), s.deck.length)
    check('弃牌堆的【闪】【桃】被移出、【杀】保留',
        !s.discard.some((c: any) => c.name !== BasicCardName.ATTACK)
        && s.discard.some((c: any) => c.name === BasicCardName.ATTACK),
        s.discard.map((c: any) => c.name))
    check('别人手里的【酒】被移出、【杀】保留',
        !s.generals[0].hand.some((c: any) => c.name === BasicCardName.WINE)
        && s.generals[0].hand.some((c: any) => c.name === BasicCardName.ATTACK),
        s.generals[0].hand.map((c: any) => c.name))
    check('自己的【闪】也被移出', cm.hand.length === 0, cm.hand.length)
    const again: any = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'caomao_sp_juejin' } as any)
    check('决进是本局限定技（第二次被拒）',
        !!again && again.error.includes('已发动过'), again)
}

// ── ⑥b 真实伤害流程：受伤得“决”，跨过 15 时当场拿到放逐并询问
{
    const { s, cm } = setup()
    initQianlongState(s)
    cm.jueMarks = 14
    cm.hp = 5
    cm.maxHp = 5
    const attacker = s.generals[0]
    attacker.hand = [dodgeOf('atk1')]
    dealDamage(s, attacker, cm, 1)
    check('真实伤害结算后“决”+2', (cm.jueMarks ?? 0) === 16, cm.jueMarks)
    check('跨过 15 当场获得决进', generalHasSkill(cm, 'caomao_sp_juejin'), null)
    check('跨过 10 的放逐也一并授予', generalHasSkill(cm, 'caopi_jie_fangzhu'), null)
}

// ── ⑥c 真实一次受到2点伤害：只触发一次“受到伤害”，获得2个“决”
{
    const { s, cm } = setup()
    initQianlongState(s)
    cm.hp = 5
    cm.maxHp = 5
    const attacker = s.generals[0]
    dealDamage(s, attacker, cm, 2)
    check('真实一次受到2点伤害也只获得2个“决”', (cm.jueMarks ?? 0) === 2, cm.jueMarks)
}

// ── ⑦ 放逐：令对方二选一
{
    const { s, cp } = setup()
    cp.hp = 2 // 已损失 1 点 → X = 1
    const target = s.generals[0]
    maybeFangzhuAfterDamage(s, cp)
    check('受伤后询问放逐', !!findPending(s, 'caopi_jie_fangzhu'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('确认后进入选目标', s.pendingResponseQueue[0]?.type === 'skill_choose_target', queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    check('被选中的角色获得二选一询问',
        s.pendingResponseQueue[0]?.context?.caopi_jie_fangzhu_stage === 'choice', queue(s))
    const handBefore = target.hand.length
    handleRespond(s, AI_PLAYER_ID, { action: 'draw' } as any)
    check('选“摸牌并翻面”：摸 X 张并翻面',
        target.hand.length === handBefore + 1 && target.flipped === true,
        `${handBefore}→${target.hand.length}/${target.flipped}`)
}
{
    const { s, cp } = setup()
    cp.hp = 1 // X = 2
    const target = s.generals[0]
    target.hand = [dodgeOf('t1'), dodgeOf('t2'), dodgeOf('t3')]
    maybeFangzhuAfterDamage(s, cp)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    const hpBefore = target.hp
    handleRespond(s, AI_PLAYER_ID, { action: 'discard' } as any)
    const pick = s.pendingResponseQueue[0]
    const pctx: any = pick?.context ?? {}
    check('选“弃牌失血”后转入自选弃牌（弃哪几张由本人点）',
        pick?.type === 'skill_pick_card'
        && pctx.skillId === 'caopi_jie_fangzhu_discard'
        && pctx.count === 2 && pctx.exactCount === true
        && pctx.allowEquip === true && pctx.mandatory === true
        && (pctx.candidateCardIds as string[]).length === 3,
        queue(s))
    // 故意不按「最低价值优先」挑，验证落地的就是玩家点的这两张
    handleRespond(s, AI_PLAYER_ID, { cardIds: [target.hand[2].id, target.hand[1].id] } as any)
    check('选“弃牌失血”：弃 X 张并失去 1 点体力',
        target.hand.length === 1 && target.hand[0].id === 't1' && target.hp === hpBefore - 1,
        `${target.hand.map((c: any) => c.id).join('/')} / ${hpBefore}→${target.hp}`)
}

{
    // 放逐的选项条件：目标牌数不足 X 时，「弃置」照样列出来但置灰（不再整项藏掉）
    const { s, cp } = setup()
    cp.hp = 1 // X = 2
    const target = s.generals[0]
    target.hand = [dodgeOf('g1')]
    target.equip = {}
    maybeFangzhuAfterDamage(s, cp)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    const opts = ((s.pendingResponseQueue[0]?.context?.options ?? []) as Array<{ action: string; disabled?: boolean; disabledReason?: string }>)
    const gDiscard = opts.find((o) => o.action === 'discard')
    check('放逐：目标只有 1 张牌时（X=2）「弃置」仍列出但置灰',
        opts.some((o) => o.action === 'draw') && !!gDiscard?.disabled && !!gDiscard?.disabledReason,
        gDiscard)
}

{
    // 回归（随机种子 3280522102）：0 血入队 → 被【桃】救回 1 血 → 作答时 X 现算为 3（不再沿用入队时的 4）
    const { s, cp } = setup()
    cp.maxHp = 4
    cp.hp = 0
    const target = s.generals[0]
    target.hand = [dodgeOf('z1'), dodgeOf('z2')]
    target.equip = {
        weapon: card('z-w', BasicCardName.ATTACK, CardSuit.SPADE, 6,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON }),
    } as any
    maybeFangzhuAfterDamage(s, cp)
    cp.hp = 1 // 濒死被救回
    // 确认询问上已经点好目标（大厅 → 弹窗里直接点角色），不该再追问一次「选目标」
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', targetIndices: [0] } as any)
    const first: any = s.pendingResponseQueue[0]
    check('确认时已点好目标 → 直接进二选一，不再多推一条选目标',
        first?.type === 'skill_activate_confirm' && first?.context?.caopi_jie_fangzhu_stage === 'choice',
        queue(s))
    check('救回 1 血后作答：X 现算为 3（不是入队时按 0 血算的 4）',
        first?.context?.caopi_jie_fangzhu_lost === 3
        && ((first?.context?.options ?? []) as any[]).some((o) => o.action === 'draw' && o.label.includes('3')),
        first?.context)
    handleRespond(s, AI_PLAYER_ID, { action: 'discard' } as any)
    const pick: any = s.pendingResponseQueue[0]
    check('弃牌候选含装备区（手牌 2 张 + 装备 1 张）',
        pick?.context?.skillId === 'caopi_jie_fangzhu_discard'
        && pick?.context?.count === 3
        && (pick?.context?.candidateCardIds as string[]).length === 3
        && (pick?.context?.candidateCardIds as string[]).includes('z-w'),
        pick?.context)
}

// ── ⑧ 行殇：获得所有牌 或 回复1点体力
// （阵亡流程会先把牌推进弃牌堆，询问结算在其后 —— 这里按真实顺序验证）
{
    const { s, cp } = setup()
    const dead = s.generals[0]
    dead.hand = [dodgeOf('x1'), dodgeOf('x2')]
    maybeCaopiXingshangOnDeath(s, dead)
    const ask = s.pendingResponseQueue.find((p: any) => p.context?.skillId === 'caopi_jie_xingshang')
    check('其他角色死亡时询问行殇', !!ask, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'take' } as any)
    check('选“获得所有牌”：牌进了界曹丕手里',
        dead.hand.length === 0 && cp.hand.filter((c: any) => c.id.startsWith('x')).length === 2,
        cp.hand.map((c: any) => c.id))
}
{
    // 真实顺序：询问入队后，阵亡流程把牌推进弃牌堆，之后才结算行殇
    const { s, cp } = setup()
    const dead = s.generals[0]
    dead.hand = [dodgeOf('y1'), dodgeOf('y2')]
    maybeCaopiXingshangOnDeath(s, dead)
    s.discard.push(...dead.hand.splice(0))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'take' } as any)
    check('阵亡牌已进弃牌堆时，行殇仍能拿回来',
        cp.hand.filter((c: any) => c.id.startsWith('y')).length === 2
        && !s.discard.some((c: any) => c.id.startsWith('y')),
        `${cp.hand.map((c: any) => c.id)}/${s.discard.length}`)
}
{
    const { s, cp } = setup()
    cp.hp = 2
    const dead = s.generals[0]
    dead.hand = []
    maybeCaopiXingshangOnDeath(s, dead)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'heal' } as any)
    check('选“回复1点体力”：没有牌可拿时回血', cp.hp === 3, cp.hp)
}

// ── 酒诗主动发动（5 个“决”授予后，出牌阶段点按钮翻面视为使用【酒】）
{
    const { s, cm } = setup()
    addJue(s, cm, 5, '测试')
    cm.hand = [dodgeOf('j1'), dodgeOf('j2')]
    const beforeHand = cm.hand.length
    const err = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'caozhi_jie_jiushi' } as any)
    check('酒诗：达到 5 决授予后可在出牌阶段主动发动', !err, err)
    check('酒诗：发动后翻面并视为使用一张【酒】', cm.flipped === true && cm.wineDrunk === true,
        `flipped=${cm.flipped} drunk=${cm.wineDrunk}`)
    check('酒诗：发动不消耗手牌', cm.hand.length === beforeHand, `${cm.hand.length}/${beforeHand}`)
    const again: any = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'caozhi_jie_jiushi' } as any)
    check('酒诗：背面朝上时再次点击被拒', !!again && 'error' in again, again)
}
finishChecks('SP曹髦 / 界曹丕检查')
