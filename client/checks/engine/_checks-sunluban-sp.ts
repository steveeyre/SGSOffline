/**
 * 新武将检查：SP孙鲁班（党伐 / 长袖）。
 */
import { BasicCardName, CardCategory, CardSuit, EquipSlot, ResponseType, SkillType, SkillTrigger, TurnPhase } from 'sgsoffline-shared'
import { handleRespond } from '../../src/engine/game-actions'
import { handleUseSkill } from '../../src/engine/game-actions/skill-use'
import { buildMatch as build, card, check, finishChecks, queue } from '../harness'
import { pendingCtx } from '../../src/engine/pending-context'
import { BRAWL_POOL_IDS, getGeneralById } from '../../src/engine/generals'
import { resolveSkillX } from '../../src/engine/game-actions/skill-x'
import { maybeShangshi } from '../../src/engine/game-actions/damage-triggers'
import { maybeRanshangEnd } from '../../src/engine/game-actions/wutugu-skills'
import {
    SUNLUBAN_SP_CHANGXIU, SUNLUBAN_SP_DANGFA,
    maybeSunlubanSpDangfaPhaseEnd, resolveSunlubanSpDangfaTurnEnd,
} from '../../src/engine/game-actions/sunluban-sp-skills'

const idxOf = (s: any, id: string) => s.generals.findIndex((g: any) => g.generalId === id)
const pt = (s: any, id: string, type?: ResponseType) =>
    s.pendingResponseQueue.find((p: any) => pendingCtx(p).skillId === id && (!type || p.type === type))
const ctxOf = (s: any, id: string, type?: ResponseType) => pendingCtx(pt(s, id, type)) as any

function equip(id: string, slot: EquipSlot): any {
    const c = card(id, 'qinggang_sword' as any, CardSuit.SPADE, 6)
    c.category = CardCategory.EQUIPMENT
    ;(c as any).equipSlot = slot
    return c
}

function fresh(seed: number): any {
    const s: any = build(['sunluban_sp', 'sunquan', 'huatuo'], ['guojia', 'zhouyu', 'xiahouyuan'], seed)
    s.pendingResponseQueue = []
    s.turnSerial = 5000 + seed
    s.actionPhaseSerial = 0
    s.turnPhase = TurnPhase.ACTION
    const owner = idxOf(s, 'sunluban_sp')
    s.activeGeneralIndex = owner
    s.activePlayerFaction = s.generals[owner].faction
    s.deck = Array.from({ length: 80 }, (_, i) => card(`sunluban-${seed}-${i}`, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    return s
}

console.log('[SP孙鲁班 数据]')
{
    const def = getGeneralById('sunluban_sp')!
    check('SP孙鲁班 3体力/吴/女且含党伐/长袖',
        def.maxHp === 3 && def.kingdom === 'wu' && def.gender === 'female'
        && def.skills.some(s => s.id === SUNLUBAN_SP_DANGFA && s.name === '党伐' && s.type === SkillType.PASSIVE)
        && def.skills.some(s => s.id === SUNLUBAN_SP_CHANGXIU && s.name === '长袖'
            && s.type === SkillType.LIMITED && s.trigger === SkillTrigger.ACTIVE),
        { maxHp: def.maxHp, kingdom: def.kingdom, gender: def.gender, skills: def.skills.map(s => [s.id, s.type, s.trigger]) })
    check('SP孙鲁班在乱斗池', BRAWL_POOL_IDS.includes('sunluban_sp'))
    check('SP孙鲁班技能 id 字面量登记：sunluban_sp_dangfa / sunluban_sp_changxiu',
        def.skills.some(s => s.id === 'sunluban_sp_dangfa')
        && def.skills.some(s => s.id === 'sunluban_sp_changxiu'))
}

console.log('[党伐：阶段结束询问、按 X 选手牌数之和、弃置所有区域牌]')
{
    const s = fresh(9501)
    const owner = s.generals[idxOf(s, 'sunluban_sp')]
    const ally = s.generals[idxOf(s, 'sunquan')]
    const zeroAlly = s.generals[idxOf(s, 'huatuo')]
    const enemy3 = s.generals[idxOf(s, 'guojia')]
    const enemy1 = s.generals[idxOf(s, 'zhouyu')]
    const zeroEnemy = s.generals[idxOf(s, 'xiahouyuan')]
    owner.hand = [card('df-own1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    ally.hand = [card('df-ally1', BasicCardName.DODGE, CardSuit.HEART, 3), card('df-ally2', BasicCardName.PEACH, CardSuit.HEART, 4)]
    ally.equip.weapon = equip('df-ally-eq', EquipSlot.WEAPON)
    zeroAlly.hand = []
    enemy3.hand = [
        card('df-e1', BasicCardName.DODGE, CardSuit.CLUB, 5),
        card('df-e2', BasicCardName.PEACH, CardSuit.HEART, 6),
        card('df-e3', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ]
    enemy1.hand = [card('df-f1', BasicCardName.DODGE, CardSuit.DIAMOND, 8)]
    zeroEnemy.hand = []
    zeroEnemy.judgeZone = [card('df-judge', BasicCardName.DODGE, CardSuit.SPADE, 9)]
    // 场上 6 人存活：X=6；可选子集：ally(2)+enemy3(3)+enemy1(1)=6
    check('党伐：阶段结束弹出询问，X=存活角色数=6',
        maybeSunlubanSpDangfaPhaseEnd(s, 'prep') === true
        && !!pt(s, SUNLUBAN_SP_DANGFA, ResponseType.SKILL_ACTIVATE_CONFIRM)
        && String(ctxOf(s, SUNLUBAN_SP_DANGFA)?.description).includes('X=6'),
        { queue: queue(s), ctx: ctxOf(s, SUNLUBAN_SP_DANGFA) })

    handleRespond(s, owner.playerId, { action: 'confirm' } as any)
    const pick1 = pt(s, 'sunluban_sp_dangfa_pick', ResponseType.SKILL_CHOOSE_TARGET)
    const cands1 = ctxOf(s, 'sunluban_sp_dangfa_pick', ResponseType.SKILL_CHOOSE_TARGET)?.candidateIndices ?? []
    check('党伐：确认后进入选目标，候选不含 0 手牌角色且保持子集和可行',
        !!pick1 && owner.dangfaTurn === s.turnSerial
        && cands1.includes(s.generals.indexOf(ally))
        && cands1.includes(s.generals.indexOf(enemy3))
        && cands1.includes(s.generals.indexOf(enemy1))
        && !cands1.includes(s.generals.indexOf(zeroAlly))
        && !cands1.includes(s.generals.indexOf(zeroEnemy)),
        { cands: cands1, all: s.generals.map((g: any) => g.hand.length) })

    const bad = handleRespond(s, owner.playerId, { targetIndex: s.generals.indexOf(zeroAlly) } as any)
    check('党伐：选择不在候选内的角色被拒且队列不丢', !!bad && 'error' in bad && !!pt(s, 'sunluban_sp_dangfa_pick'), bad)

    handleRespond(s, owner.playerId, { targetIndex: s.generals.indexOf(enemy3) } as any)
    handleRespond(s, owner.playerId, { targetIndex: s.generals.indexOf(ally) } as any)
    handleRespond(s, owner.playerId, { targetIndex: s.generals.indexOf(enemy1) } as any)
    const cont = pt(s, 'sunluban_sp_dangfa_continue', ResponseType.SKILL_ACTIVATE_CONFIRM)
    check('党伐：达到 X 后若还存在 0 手牌角色，询问继续或结束', !!cont,
        { queue: queue(s), selected: owner.dangfaSelected, remaining: owner.dangfaRemaining })
    const finRes = handleRespond(s, owner.playerId, { action: 'finish' } as any)
    const allGone = (g: any) => g.hand.length === 0 && Object.values(g.equip).every((v: any) => !v)
        && (g.judgeZone?.length ?? 0) === 0
    check('党伐：结束选择后弃置所选角色所有牌（手牌+装备区+判定区）',
        !(finRes && 'error' in finRes) && allGone(enemy3) && allGone(ally) && allGone(enemy1)
        && owner.hand.some((c: any) => c.id === 'df-own1') && zeroAlly.hand.length === 0 && zeroEnemy.judgeZone?.length === 1,
        {
            res: finRes,
            ownerHand: owner.hand.map((c: any) => c.id),
            enemy3: { hand: enemy3.hand.length, equip: enemy3.equip },
            ally: { hand: ally.hand.length, equip: ally.equip },
            enemy1: { hand: enemy1.hand.length },
            zeroEnemyJudge: zeroEnemy.judgeZone?.length,
        })
    check('党伐：按实际弃置张数记录延迟摸牌（含装备）',
        ally.dangfaMarkTurn === s.turnSerial && ally.dangfaMarkCount === 3
        && enemy3.dangfaMarkCount === 3 && enemy1.dangfaMarkCount === 1,
        { ally: [ally.dangfaMarkTurn, ally.dangfaMarkCount], enemy3: enemy3.dangfaMarkCount, enemy1: enemy1.dangfaMarkCount })

    // 延迟摸牌：未受伤者摸 2 倍弃牌数，受伤者不摸
    enemy3.damageTakenThisTurn = 1
    const allyBefore = ally.hand.length
    const enemy1Before = enemy1.hand.length
    const enemy3Before = enemy3.hand.length
    resolveSunlubanSpDangfaTurnEnd(s)
    check('党伐：回合结束时未受伤者摸两倍弃牌数，受伤者不摸且标记清空',
        ally.hand.length === allyBefore + 6
        && enemy1.hand.length === enemy1Before + 2
        && enemy3.hand.length === enemy3Before
        && ally.dangfaMarkTurn === undefined && enemy1.dangfaMarkTurn === undefined && enemy3.dangfaMarkTurn === undefined,
        { ally: ally.hand.length - allyBefore, enemy1: enemy1.hand.length - enemy1Before, enemy3: enemy3.hand.length - enemy3Before })
}

console.log('[党伐：放弃不消耗本回合次数]')
{
    const s = fresh(9502)
    const owner = s.generals[idxOf(s, 'sunluban_sp')]
    for (const g of s.generals) g.hand = g === owner ? [card('df-dec', BasicCardName.DODGE, CardSuit.HEART, 2)] : []
    // X=6 凑不出，先给其他角色补到可行
    s.generals[idxOf(s, 'guojia')].hand = Array.from({ length: 5 }, (_, i) => card(`df-dec-e${i}`, BasicCardName.DODGE, CardSuit.HEART, i + 1))
    check('党伐：可询问时弹出确认', maybeSunlubanSpDangfaPhaseEnd(s, 'prep') === true)
    const res = handleRespond(s, owner.playerId, { action: 'decline' } as any)
    check('党伐：放弃后不记本回合已用，流程继续到下个检查点',
        !(res && 'error' in res) && owner.dangfaTurn === undefined,
        { res, turn: owner.dangfaTurn, queue: queue(s), resumeKey: owner.dangfaResumeKey })
}

console.log('[党伐：本回合限一次]')
{
    const s = fresh(9503)
    const owner = s.generals[idxOf(s, 'sunluban_sp')]
    for (const g of s.generals) if (g !== owner) g.hand = []
    // 6 人存活 X=6；只给 owner 6 张手牌，可选自己
    owner.hand = Array.from({ length: 6 }, (_, i) => card(`df-once-${i}`, BasicCardName.DODGE, CardSuit.HEART, i + 1))
    check('党伐：首次阶段结束可询问', maybeSunlubanSpDangfaPhaseEnd(s, 'prep') === true)
    handleRespond(s, owner.playerId, { action: 'confirm' } as any)
    handleRespond(s, owner.playerId, { targetIndex: s.generals.indexOf(owner) } as any)
    const cont = pt(s, 'sunluban_sp_dangfa_continue', ResponseType.SKILL_ACTIVATE_CONFIRM)
    if (cont) handleRespond(s, owner.playerId, { action: 'finish' } as any)
    s.pendingResponseQueue = []
    check('党伐：本回合发动过后，其他阶段结束不再询问',
        maybeSunlubanSpDangfaPhaseEnd(s, 'action') === false && s.pendingResponseQueue.length === 0)
}

console.log('[长袖：限定技固定所有角色当前的 X，之后不随死亡变化]')
{
    const s = fresh(9504)
    const owner = s.generals[idxOf(s, 'sunluban_sp')]
    const enemy = s.generals[idxOf(s, 'guojia')]
    const res = handleUseSkill(s, owner.playerId, {
        skillId: SUNLUBAN_SP_CHANGXIU, targetIndices: [], cardIds: [],
    } as any)
    check('长袖：出牌阶段可发动并记入限定技已用',
        !(res && 'error' in res) && owner.usedLimitedSkills.includes(SUNLUBAN_SP_CHANGXIU)
        && owner.fixedSkillX?.[`${SUNLUBAN_SP_DANGFA}:x`] === 6,
        { res, used: owner.usedLimitedSkills, fixed: owner.fixedSkillX })
    const res2 = handleUseSkill(s, owner.playerId, {
        skillId: SUNLUBAN_SP_CHANGXIU, targetIndices: [], cardIds: [],
    } as any)
    check('长袖：限定技每局限一次', !!res2 && 'error' in res2, res2)

    // 一名角色死亡后存活数变为 5，但党伐 X 仍为固定值 6
    enemy.alive = false
    enemy.hp = 0
    check('长袖：其他角色当前 X 按发动时长袖快照取值（仍为6）',
        resolveSkillX(s, owner, SUNLUBAN_SP_DANGFA, 'x', 5) === 6,
        { resolved: resolveSkillX(s, owner, SUNLUBAN_SP_DANGFA, 'x', 5), fixed: owner.fixedSkillX })
    // 让党伐可被询问：当前 5 人存活，手牌总和凑固定值 6
    for (const g of s.generals) if (g.alive && g !== owner) g.hand = []
    owner.hand = Array.from({ length: 6 }, (_, i) => card(`df-fixed-${i}`, BasicCardName.DODGE, CardSuit.HEART, i + 1))
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    check('长袖：固定后党伐仍按固定值 6 询问而不是当前存活数 5',
        maybeSunlubanSpDangfaPhaseEnd(s, 'prep') === true
        && String(ctxOf(s, SUNLUBAN_SP_DANGFA)?.description).includes('X=6'),
        { queue: queue(s), ctx: ctxOf(s, SUNLUBAN_SP_DANGFA) })
}

console.log('[长袖：同时固定其他武将的 X（观星）]')
{
    const s: any = build(['sunluban_sp', 'zhugeliang', 'huatuo'], ['guojia', 'zhouyu', 'xiahouyuan'], 9506)
    s.pendingResponseQueue = []
    s.turnSerial = 9506
    s.actionPhaseSerial = 0
    s.turnPhase = TurnPhase.ACTION
    const owner = s.generals[idxOf(s, 'sunluban_sp')]
    const zhuge = s.generals[idxOf(s, 'zhugeliang')]
    s.activeGeneralIndex = idxOf(s, 'sunluban_sp')
    s.activePlayerFaction = owner.faction
    s.deck = Array.from({ length: 80 }, (_, i) => card(`sunluban-gx-${i}`, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    const res = handleUseSkill(s, owner.playerId, {
        skillId: SUNLUBAN_SP_CHANGXIU, targetIndices: [], cardIds: [],
    } as any)
    check('长袖：六人存活时观星 X 固定为 min(存活数,5)=5，之后即使只剩三人仍取 5',
        !(res && 'error' in res)
        && zhuge.fixedSkillX?.['zhugeliang_guanxing:x'] === 5
        && resolveSkillX(s, zhuge, 'zhugeliang_guanxing', 'x', 3) === 5,
        { res, fixed: zhuge.fixedSkillX, resolved: resolveSkillX(s, zhuge, 'zhugeliang_guanxing', 'x', 3) })
}

console.log('[党伐：未发动长袖时 X 随存活人数动态变化]')
{
    const s = fresh(9505)
    const owner = s.generals[idxOf(s, 'sunluban_sp')]
    const enemy = s.generals[idxOf(s, 'guojia')]
    enemy.alive = false
    enemy.hp = 0
    for (const g of s.generals) if (g.alive && g !== owner) g.hand = []
    owner.hand = Array.from({ length: 5 }, (_, i) => card(`df-dyn-${i}`, BasicCardName.DODGE, CardSuit.HEART, i + 1))
    check('党伐：无长袖快照时 X=当前存活数=5',
        maybeSunlubanSpDangfaPhaseEnd(s, 'prep') === true
        && String(ctxOf(s, SUNLUBAN_SP_DANGFA)?.description).includes('X=5'),
        { queue: queue(s), ctx: ctxOf(s, SUNLUBAN_SP_DANGFA) })
}

console.log('[长袖：批量固定其他武将的当前状态型 X]')
{
    const s: any = build(['sunluban_sp', 'wangyi', 'wutugu'], ['zhangchunhua_jie', 'huangzhong_xing', 'liuzhang_mou'], 9507)
    s.pendingResponseQueue = []
    s.turnSerial = 9507
    s.actionPhaseSerial = 0
    s.turnPhase = TurnPhase.ACTION
    s.deck = Array.from({ length: 80 }, (_, i) => card(`sunluban-x-${i}`, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    const owner = s.generals[idxOf(s, 'sunluban_sp')]
    s.activeGeneralIndex = idxOf(s, 'sunluban_sp')
    s.activePlayerFaction = owner.faction
    const wangyi = s.generals[idxOf(s, 'wangyi')]
    const wutugu = s.generals[idxOf(s, 'wutugu')]
    const chunhua = s.generals[idxOf(s, 'zhangchunhua_jie')]
    const huangzhong = s.generals[idxOf(s, 'huangzhong_xing')]
    const liuzhang = s.generals[idxOf(s, 'liuzhang_mou')]
    wangyi.hp = 1
    chunhua.hp = 1
    wutugu.ranshangMarks = 2
    huangzhong.equip.weapon = equip('x-qishe-eq', EquipSlot.WEAPON)
    liuzhang.hp = liuzhang.maxHp
    const res = handleUseSkill(s, owner.playerId, {
        skillId: SUNLUBAN_SP_CHANGXIU, targetIndices: [], cardIds: [],
    } as any)
    check('长袖：批量接入的 X 技能均按发动时局面写入快照',
        !(res && 'error' in res)
        && wangyi.fixedSkillX?.['wangyi_miji:x'] === 2
        && chunhua.fixedSkillX?.['zhangchunhua_shangshi:x'] === 2
        && wutugu.fixedSkillX?.['wutugu_ranshang:x'] === 2
        && huangzhong.fixedSkillX?.['huangzhong_xing_qishe:x'] === 1
        && liuzhang.fixedSkillX?.['liuzhang_mou_renshan:x'] === liuzhang.maxHp,
        { fixed: [wangyi.fixedSkillX, chunhua.fixedSkillX, wutugu.fixedSkillX, huangzhong.fixedSkillX, liuzhang.fixedSkillX] })

    // 局面变化后，读取仍取固定常数
    wangyi.hp = wangyi.maxHp
    chunhua.hp = chunhua.maxHp
    wutugu.ranshangMarks = 0
    huangzhong.equip.weapon = undefined as any
    liuzhang.hp = 1
    check('长袖：快照后 X 不再随失去体力/标记/装备/体力变化',
        resolveSkillX(s, wangyi, 'wangyi_miji', 'x', 0) === 2
        && resolveSkillX(s, chunhua, 'zhangchunhua_shangshi', 'x', 0) === 2
        && resolveSkillX(s, wutugu, 'wutugu_ranshang', 'x', 0) === 2
        && resolveSkillX(s, huangzhong, 'huangzhong_xing_qishe', 'x', 0) === 1
        && resolveSkillX(s, liuzhang, 'liuzhang_mou_renshan', 'x', 1) === liuzhang.maxHp)

    // 伤逝：当前已回满血（动态已损失=0），仍按固定 X=2 询问摸至 2 张
    chunhua.hand = []
    s.pendingResponseQueue = []
    const shangshiQueued = maybeShangshi(s, chunhua)
    check('长袖：伤逝按固定 X=2 触发（即使当前已回满血）',
        shangshiQueued === true
        && pt(s, 'zhangchunhua_shangshi', ResponseType.SKILL_ACTIVATE_CONFIRM)?.context.zhangchunhua_shangshi_target === 2,
        { queue: queue(s), ctx: ctxOf(s, 'zhangchunhua_shangshi') })

    // 燃殇：当前“燃”已为 0，仍按固定 X=2 失去体力
    wutugu.hp = wutugu.maxHp
    const hpBefore = wutugu.hp
    maybeRanshangEnd(s, wutugu)
    check('长袖：燃殇按固定 X=2 失去体力（即使当前“燃”为 0）',
        wutugu.hp === hpBefore - 2,
        { hpBefore, hpAfter: wutugu.hp, fixed: wutugu.fixedSkillX })
}

finishChecks('SP孙鲁班')
