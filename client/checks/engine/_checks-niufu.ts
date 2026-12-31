/**
 * 新武将检查：牛辅（宵袭 / 熊扰）。
 */
import { BasicCardName, CardCategory, CardSuit, EquipSlot, ResponseType, SkillType, TurnPhase } from 'sgsoffline-shared'
import { handleRespond } from '../../src/engine/game-actions'
import { buildMatch as build, card, check, finishChecks, queue } from '../harness'
import { pendingCtx } from '../../src/engine/pending-context'
import { BRAWL_POOL_IDS, getGeneralById } from '../../src/engine/generals'
import { hasSkill } from '../../src/engine/game-actions/base'
import { finishTurnMeta } from '../../src/engine/turn-finish'
import { beginActionPhase } from '../../src/engine/turn-action-phase'
import { runTurnStart } from '../../src/engine/turn-start-phase'
import {
    NIUFU_XIAOXI, NIUFU_XIONG_RAO, maybeNiufuXiaoxiActionStart, maybeNiufuXiongRaoPrep,
} from '../../src/engine/game-actions/niufu-skills'

const idxOf = (s: any, id: string) => s.generals.findIndex((g: any) => g.generalId === id)
function declineDodges(s: any): void {
    for (let guard = 0; guard < 20; guard++) {
        const p = s.pendingResponseQueue.find((q: any) => q.type === ResponseType.DODGE)
        if (!p) return
        handleRespond(s, s.generals[p.targetGeneralIndex].playerId, { action: 'decline' } as any)
    }
}
const pt = (s: any, id: string, type?: ResponseType) =>
    s.pendingResponseQueue.find((p: any) => pendingCtx(p).skillId === id && (!type || p.type === type))

function fresh(seed: number, phase = TurnPhase.ACTION): any {
    const s: any = build(['niufu', 'sunquan', 'huatuo'], ['jiaxu', 'ganning_jie', 'guojia'], seed)
    s.pendingResponseQueue = []
    s.turnSerial = 4000 + seed
    s.actionPhaseSerial = 0
    s.turnPhase = phase
    const nIdx = idxOf(s, 'niufu')
    s.activeGeneralIndex = nIdx
    s.activePlayerFaction = s.generals[nIdx].faction
    s.deck = Array.from({ length: 40 }, (_, i) => card(`niufu-${seed}-${i}`, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    return s
}

console.log('[牛辅 数据]')
{
    const def = getGeneralById('niufu')!
    check('牛辅 6体力上限/4初始体力且含宵袭/熊扰',
        def.maxHp === 6 && def.startingHp === 4
        && def.skills.some(s => s.id === 'niufu_xiaoxi' && s.name === '宵袭' && s.type === SkillType.LOCKED)
        && def.skills.some(s => s.id === 'niufu_xiong_rao' && s.name === '熊扰' && s.type === SkillType.LIMITED),
        { maxHp: def.maxHp, startingHp: def.startingHp, skills: def.skills.map(s => [s.id, s.type]) })
    check('牛辅在乱斗池', BRAWL_POOL_IDS.includes('niufu'))
    const s = fresh(9400)
    const n = s.generals[idxOf(s, 'niufu')]
    check('牛辅对局初始为 4/6 体力', n.hp === 4 && n.maxHp === 6, { hp: n.hp, maxHp: n.maxHp })
}

console.log('[宵袭：减2点体力上限、选择攻击范围内目标、获得其2张牌]')
{
    const s = fresh(9401)
    const n = s.generals[idxOf(s, 'niufu')]
    const target = s.generals[idxOf(s, 'sunquan')]
    target.hand = [
        card('nx-h1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('nx-h2', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('nx-h3', BasicCardName.ATTACK, CardSuit.SPADE, 4),
    ]
    const weapon = card('nx-eq', 'qinggang_sword' as any, CardSuit.SPADE, 6)
    weapon.category = CardCategory.EQUIPMENT
    ;(weapon as any).equipSlot = EquipSlot.WEAPON
    target.equip.weapon = weapon

    check('宵袭：出牌阶段开始时弹出减上限询问', maybeNiufuXiaoxiActionStart(s, n)
        && !!pt(s, NIUFU_XIAOXI, ResponseType.SKILL_ACTIVATE_CONFIRM), queue(s))
    const bad = handleRespond(s, n.playerId, { action: 'bogus' } as any)
    check('宵袭：非法选项被拒', !!bad && 'error' in bad, bad)
    const res = handleRespond(s, n.playerId, { action: 'reduce2' } as any)
    check('宵袭：减 2 点体力上限并进入选目标',
        !(res && 'error' in res) && n.maxHp === 4 && n.hp === 4
        && !!pt(s, `${NIUFU_XIAOXI}_target`, ResponseType.SKILL_CHOOSE_TARGET),
        { maxHp: n.maxHp, hp: n.hp, queue: queue(s) })
    handleRespond(s, n.playerId, { targetIndex: s.generals.indexOf(target) } as any)
    check('宵袭：选择目标后弹出获得牌/使用【杀】选项',
        !!pt(s, `${NIUFU_XIAOXI}_effect`, ResponseType.SKILL_ACTIVATE_CONFIRM), queue(s))
    const handBefore = n.hand.length
    const pickRes = handleRespond(s, n.playerId, { action: 'gain' } as any)
    check('宵袭：获得牌进入选牌询问', !(pickRes && 'error' in pickRes)
        && !!pt(s, `${NIUFU_XIAOXI}_gain`, ResponseType.SKILL_PICK_CARD), queue(s))
    const badPick = handleRespond(s, n.playerId, { cardIds: ['nx-h1'] } as any)
    check('宵袭：少选牌被拒', !!badPick && 'error' in badPick, badPick)
    const ok = handleRespond(s, n.playerId, { cardIds: ['nx-h1', 'nx-eq'] } as any)
    check('宵袭：获得其2张牌（手牌+装备）',
        !(ok && 'error' in ok) && n.hand.length === handBefore + 2
        && n.hand.some((c: any) => c.id === 'nx-h1') && n.hand.some((c: any) => c.id === 'nx-eq')
        && target.hand.length === 2 && !target.equip.weapon,
        { hand: n.hand.map((c: any) => c.id), targetHand: target.hand.map((c: any) => c.id), equip: target.equip })
}

console.log('[宵袭：视为对其使用 X 张【杀】]')
{
    const s = fresh(9402)
    const n = s.generals[idxOf(s, 'niufu')]
    const target = s.generals[idxOf(s, 'sunquan')]
    target.hp = 5
    target.maxHp = 5
    target.hand = []
    maybeNiufuXiaoxiActionStart(s, n)
    handleRespond(s, n.playerId, { action: 'reduce2' } as any)
    handleRespond(s, n.playerId, { targetIndex: s.generals.indexOf(target) } as any)
    handleRespond(s, n.playerId, { action: 'slash' } as any)
    declineDodges(s)
    check('宵袭：视为使用2张【杀】，各造成1点伤害',
        target.hp === 3 && n.maxHp === 4,
        { targetHp: target.hp, maxHp: n.maxHp, queue: queue(s) })
}

console.log('[宵袭：体力上限减至 1 封顶，X 为实际减少数]')
{
    const s = fresh(9403)
    const n = s.generals[idxOf(s, 'niufu')]
    const target = s.generals[idxOf(s, 'sunquan')]
    n.maxHp = 2
    n.hp = 2
    target.hand = [
        card('nx-cap1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('nx-cap2', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    maybeNiufuXiaoxiActionStart(s, n)
    handleRespond(s, n.playerId, { action: 'reduce2' } as any)
    check('宵袭：体力上限至多减至1，实际 X=1',
        n.maxHp === 1 && n.hp === 1
        && Number((pendingCtx(pt(s, `${NIUFU_XIAOXI}_target`, ResponseType.SKILL_CHOOSE_TARGET)) as any)?.niufu_xiaoxi_x) === 1,
        { maxHp: n.maxHp, hp: n.hp, queue: queue(s) })
    handleRespond(s, n.playerId, { targetIndex: s.generals.indexOf(target) } as any)
    const effect = pt(s, `${NIUFU_XIAOXI}_effect`, ResponseType.SKILL_ACTIVATE_CONFIRM)
    check('宵袭：效果选项按 X=1 展示', !!effect
        && (pendingCtx(effect) as any).options?.[0]?.label === '获得其1张牌', effect)
    handleRespond(s, n.playerId, { action: 'gain' } as any)
    handleRespond(s, n.playerId, { cardIds: ['nx-cap1'] } as any)
    check('宵袭：X=1 只获得1张牌', n.hand.length === 1 && target.hand.length === 1,
        { hand: n.hand.length, targetHand: target.hand.length })
    // 上限已为 1：不再触发减上限询问
    s.pendingResponseQueue = []
    check('宵袭：体力上限为1时无法再减，不再触发', maybeNiufuXiaoxiActionStart(s, n) === false && s.pendingResponseQueue.length === 0)
}

console.log('[熊扰：准备阶段限定技，封印其他角色非锁定/非限定技能并回上限摸牌]')
{
    const s = fresh(9404)
    const n = s.generals[idxOf(s, 'niufu')]
    const ally = s.generals[idxOf(s, 'sunquan')]
    const locked = s.generals[idxOf(s, 'jiaxu')]
    const limited = s.generals[idxOf(s, 'ganning_jie')]
    const passive = s.generals[idxOf(s, 'guojia')]
    n.maxHp = 3
    n.hp = 3
    n.hand = []
    check('熊扰：准备阶段弹出询问', maybeNiufuXiongRaoPrep(s, n)
        && !!pt(s, NIUFU_XIONG_RAO, ResponseType.SKILL_ACTIVATE_CONFIRM), queue(s))
    const res = handleRespond(s, n.playerId, { action: 'confirm' } as any)
    check('熊扰：确认结算成功', !(res && 'error' in res), res)
    check('熊扰：所有其他角色被标记技能失效',
        s.generals.filter((g: any) => g.alive && g !== n).every((g: any) => g.xiongRaoBan === true))
    check('熊扰：非锁定主动/被动技能失效',
        !hasSkill(ally, 'sunquan_zhiheng') && !hasSkill(passive, 'guojia_yiji')
        && !hasSkill(limited, 'ganning_jie_qixi'),
        { ally: hasSkill(ally, 'sunquan_zhiheng'), passive: hasSkill(passive, 'guojia_yiji') })
    check('熊扰：锁定技、限定技不失效',
        hasSkill(locked, 'jiaxu_wansha') && hasSkill(limited, 'ganning_jie_fenwei'),
        { locked: hasSkill(locked, 'jiaxu_wansha'), limited: hasSkill(limited, 'ganning_jie_fenwei') })
    check('熊扰：体力上限增至6点并摸增加上限数（3）张牌',
        n.maxHp === 6 && n.hand.length === 3, { maxHp: n.maxHp, hand: n.hand.length })
    check('熊扰：标记限定技已发动', n.usedLimitedSkills.includes(NIUFU_XIONG_RAO))
    check('熊扰：每局限一次，再次调用不询问', maybeNiufuXiongRaoPrep(s, n) === false)
    finishTurnMeta(s)
    check('熊扰：本回合结束清理标记，技能恢复',
        s.generals.every((g: any) => !g.xiongRaoBan) && hasSkill(ally, 'sunquan_zhiheng')
        && hasSkill(passive, 'guojia_yiji'))
}

console.log('[熊扰：不发动则无消耗]')
{
    const s = fresh(9405)
    const n = s.generals[idxOf(s, 'niufu')]
    const ally = s.generals[idxOf(s, 'sunquan')]
    n.hand = []
    maybeNiufuXiongRaoPrep(s, n)
    handleRespond(s, n.playerId, { action: 'decline' } as any)
    check('熊扰：放弃发动不消耗限定技、不回上限、不封印技能',
        !n.usedLimitedSkills.includes(NIUFU_XIONG_RAO) && n.maxHp === 6 && n.hand.length === 0
        && s.generals.every((g: any) => !g.xiongRaoBan) && hasSkill(ally, 'sunquan_zhiheng'))
}

console.log('[阶段接入]')
{
    const s = fresh(9406)
    const n = s.generals[idxOf(s, 'niufu')]
    s.turnPhase = TurnPhase.JUDGE
    beginActionPhase(s, n)
    check('宵袭：beginActionPhase 钩子自动触发', !!pt(s, NIUFU_XIAOXI, ResponseType.SKILL_ACTIVATE_CONFIRM), queue(s))
}
{
    const s = fresh(9407)
    const n = s.generals[idxOf(s, 'niufu')]
    s.turnPhase = TurnPhase.TURN_START
    runTurnStart(s)
    check('熊扰：runTurnStart 准备阶段钩子自动触发', !!pt(s, NIUFU_XIONG_RAO, ResponseType.SKILL_ACTIVATE_CONFIRM), queue(s))
}
finishChecks('牛辅')
