/**
 * 乱斗池第三十六批（2026-12-17）：吕岱 / SP公孙瓒 / 诸葛尚。
 * 覆盖定义、乱斗池成员，以及勤国 / 趫猛 / 驰阵 / 死地 / 捐生的核心判据与结算。
 */
import { CardSuit, TurnPhase } from 'sgsoffline-shared'
import { BRAWL_POOL_IDS, getGeneralById, getGeneralName } from '../../src/engine/generals'
import { drawForGeneral } from '../../src/engine/game-actions/damage'
import { runDyingEntryHooks } from '../../src/engine/game-actions/dying-hooks'
import {
    advanceQiaomengRemaining, chizhenAllows, maybeLvdaiQinguo, resolveLvdaiQinguo, resolveZhugeshanJunsheng,
} from '../../src/engine/game-actions/lvdai-zhugeshan-skills'
import { qiaomengBlockReason } from '../../src/engine/game-actions/qiaomeng-predicates'
import { buildMatch as build, card, check, finishChecks } from '../harness'

const NEW_GENERALS: Array<[string, string, number, string, string[]]> = [
    ['lvdai', '吕岱', 4, 'wu', ['lvdai_qinguo']],
    ['gongsunzan_sp', 'SP公孙瓒', 4, 'qun', ['gongsunzan_sp_qiaomeng']],
    ['zhugeshan', '诸葛尚', 3, 'shu', ['zhugeshan_chizhen', 'zhugeshan_sidi', 'zhugeshan_junsheng']],
]

for (const [id, name, hp, kingdom, skills] of NEW_GENERALS) {
    const def = getGeneralById(id)
    check(`${name}：定义（${hp} 体力 · ${kingdom}）`, def?.name === name && def.maxHp === hp && def.kingdom === kingdom,
        { name: def?.name, hp: def?.maxHp, kingdom: def?.kingdom })
    check(`${name}：技能 id 与顺序`, def?.skills.map(s => s.id).join(',') === skills.join(','), def?.skills.map(s => s.id))
    check(`${name}：已在乱斗池`, BRAWL_POOL_IDS.includes(id))
}

// 勤国：体力变化触发询问；改为另一项后删除该项，原项数值 +1
{
    const s = build(['lvdai', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 51)
    const lv = s.generals[3]
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.turnSerial = 5
    lv.maxHp = 4
    lv.hp = 3
    lv.hand = [card('qg-1', 'attack', CardSuit.SPADE, 7)] as never
    maybeLvdaiQinguo(s) // 初始化快照
    check('勤国：初始化快照不询问', s.pendingResponseQueue.length === 0, s.pendingResponseQueue.length)
    lv.hp = 2 // 体力值变化
    maybeLvdaiQinguo(s)
    const ask = s.pendingResponseQueue.find(p => (p.context as Record<string, unknown> | undefined)?.skillId === 'lvdai_qinguo_choose')
    check('勤国：四项之一变化时压入询问', !!ask)
    s.pendingResponseQueue.length = 0
    resolveLvdaiQinguo(s, lv, 'hp', 'hand')
    check('勤国：改为手牌并删除该项，原项体力 +1', lv.hp === 3 && (lv.qinguoRemaining ?? []).join(',') === 'hp,range,quota',
        { hp: lv.hp, remaining: lv.qinguoRemaining })
}

// 趫猛：剩余项推进与合法性门禁
{
    const blackSlash = card('qm-1', 'attack', CardSuit.SPADE, 7)
    check('趫猛：黑杀同时满足三项 ⇒ 归零后置为明置牌',
        advanceQiaomengRemaining(blackSlash, ['basic', 'black', 'damage']).join(',') === 'revealed')
    const redDodge = card('qm-2', 'dodge', CardSuit.HEART, 2)
    check('趫猛：红闪只满足基本牌 ⇒ 剩余黑/伤害',
        advanceQiaomengRemaining(redDodge, ['basic', 'black', 'damage']).join(',') === 'black,damage')
    const s = build(['gongsunzan_sp', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 52)
    const gs = s.generals[3]
    gs.qiaomengTurn = s.turnSerial
    gs.qiaomengRemaining = ['black']
    check('趫猛：剩余黑色牌 ⇒ 红牌被禁', !!qiaomengBlockReason(s, gs, redDodge))
    check('趫猛：剩余黑色牌 ⇒ 黑牌放行', !qiaomengBlockReason(s, gs, blackSlash))
    gs.qiaomengRevealedIds = ['qm-3']
    gs.qiaomengRemaining = ['revealed']
    check('趫猛：明置牌要求只能使用已明置的牌',
        !qiaomengBlockReason(s, gs, card('qm-3', 'dodge', CardSuit.DIAMOND, 3))
        && !!qiaomengBlockReason(s, gs, redDodge))
}

// 驰阵：后续限制
{
    const s = build(['zhugeshan', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 53)
    const zs = s.generals[3]
    check('驰阵：无限制时杀/决斗均可用', chizhenAllows(zs, 'three', 'slash') && chizhenAllows(zs, 'last', 'duel'))
    zs.chizhenForbidName = 'slash'
    check('驰阵：上次选“另一种牌名” ⇒ 下次不能再次转化【杀】', !chizhenAllows(zs, 'three', 'slash') && chizhenAllows(zs, 'three', 'duel'))
    zs.chizhenForbidName = undefined
    zs.chizhenForbidMode = 'three'
    check('驰阵：上次选“另一种方式” ⇒ 下次不能再用三张牌', !chizhenAllows(zs, 'three', 'duel') && chizhenAllows(zs, 'last', 'duel'))
}

// 死地：进入濒死时摸至体力上限、横置两名角色并回复 1 点体力
{
    const s = build(['zhugeshan', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 54)
    const zs = s.generals[3]
    zs.hp = 0
    zs.hand = []
    s.deck = [card('sd-1', 'attack', CardSuit.SPADE, 3), card('sd-2', 'dodge', CardSuit.HEART, 4), card('sd-3', 'peach', CardSuit.DIAMOND, 5)] as never
    const resolved = runDyingEntryHooks({ state: s, dying: zs, drawForGeneral })
    check('死地：摸至体力上限（3 张）并回复 1 点体力', zs.hand.length === 3 && zs.hp === 1 && resolved,
        { hand: zs.hand.length, hp: zs.hp })
    check('死地：横置两名角色（含自己）', s.generals.filter(g => g.chained).length === 2,
        s.generals.filter(g => g.chained).length)
}

// 捐生：限定技，无手牌时自伤 1 点火焰伤害并获得本回合进入弃牌堆的牌
{
    const s = build(['zhugeshan', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 55)
    const zs = s.generals[3]
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    zs.hp = 3
    zs.hand = []
    s.turnDiscardBaseline = []
    s.discard = [card('js-1', 'attack', CardSuit.HEART, 8)] as never
    const before = zs.hp
    resolveZhugeshanJunsheng(s, zs)
    check('捐生：对自己造成 1 点火焰伤害', zs.hp === before - 1, { before, after: zs.hp })
    check('捐生：获得本回合进入弃牌堆的牌', zs.hand.length === 1 && zs.hand[0].id === 'js-1', zs.hand.map(c => c.id))
    check('捐生：已记入限定技使用记录', zs.usedLimitedSkills.includes('zhugeshan_junsheng'))
    const again = resolveZhugeshanJunsheng(s, zs)
    check('捐生：限定技不可再次发动', !!again && 'error' in again)
}

// 技能注册可达性
{
    const s = build(['zhugeshan', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 56)
    check('诸葛尚：已构造对局', getGeneralName(s.generals[3]) === '诸葛尚')
}

finishChecks('第三十六批 3 将')