/**
 * 「无色」花色档断言片（CHANGELOG F-318）。
 *
 * 口径：凭空“视为使用”的虚拟牌（驳龙、矫诏、缮甲、善刀、攒和、赈赡……）没有实体来源，
 * 花色为 CardSuit.NONE —— 既不算黑也不算红，所以仁王盾（只挡黑杀）、红颜、帷幕、
 * 潜袭的颜色封锁都不能作用在它上面；由实体牌转化出来的虚拟牌（龙魂、义烈、镇胆、
 * 雄望、活墨）沿用原牌花色，照旧参与这些判定。
 *
 * 断言逐条对应一个根因，修复前都会红：
 *  - 枚举没有无色档 → 前三条编译即红；
 *  - 虚拟牌工厂写死 ♠ → 「视为使用的【杀】是无色」红；
 *  - 仁王盾按 `card.virtual` 放行 → 「由实体黑牌转化的虚拟【杀】仍被仁王盾抵消」红；
 *  - 潜袭按 (color === red) === isRed 二义判定 → 「无色牌不受潜袭封锁」红。
 */
import { BasicCardName, CardCategory, CardSuit, EquipmentCardName, EquipSlot, ResponseType } from 'sgsoffline-shared'
import { buildMatch, card, check, finishChecks, queue } from '../harness'
import { handleBasicCard, handleUseCard } from '../../src/engine/game-actions'
import { useVirtualSlash } from '../../src/engine/game-actions/card-play-tail'
import { blockedByQianxi, useVirtualDuel } from '../../src/engine/game-actions/respond-tail'
import { fenjianDuelCard } from '../../src/engine/game-actions/xiahourong-skills'
import { isBlackCard, isRedCard, suitSymbol } from '../../src/engine/card-utils'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'

const build = buildMatch

const armor = (id: string, name: EquipmentCardName) =>
    card(id, name, CardSuit.SPADE, 2, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })

// ── A. 花色档本身：无色既非黑也非红，符号为空 ──
check('无色花色符号为空串', suitSymbol(CardSuit.NONE) === '', suitSymbol(CardSuit.NONE))
check('无色不算黑色', isBlackCard({ suit: CardSuit.NONE }) === false)
check('无色不算红色', isRedCard({ suit: CardSuit.NONE }) === false)

// ── B. 虚拟牌工厂：凭空视为使用的【杀】是无色的 ──
{
    const st = build(['sunquan', 'huatuo', 'guanping_jie'], ['guojia', 'zhenji', 'xiahoudun'], 310)
    st.activeGeneralIndex = 3
    const made: any[] = []
    // 打相邻座位（3 → 4，距离 1），避免距离干扰
    useVirtualSlash(st, st.generals[3], 4, { onCreated: c => made.push(c) })
    check('视为使用的【杀】是无色虚拟牌', made[0]?.suit === CardSuit.NONE, made[0]?.suit)
}

// ── C. 无色【杀】穿过仁王盾：目标是黑桃仁王盾，仍要进入【闪】询问 ──
{
    const st = build(['sunquan', 'huatuo', 'guanping_jie'], ['guojia', 'zhenji', 'xiahoudun'], 311)
    st.generals[4].equip.armor = armor('cl-nioh', EquipmentCardName.NIOH_SHIELD)
    st.activeGeneralIndex = 3
    useVirtualSlash(st, st.generals[3], 4, {})
    const dodgeAsked = st.pendingResponseQueue.some((p: any) => p.type === ResponseType.DODGE)
    check('无色【杀】不被仁王盾抵消（仍要出闪）', dodgeAsked, queue(st))
    check('无色【杀】不写「仁王盾抵消」日志',
        !st.log.some((l: any) => String((l as any).text ?? l).includes('仁王盾抵消')), st.log.slice(-3))
}

// ── D. 回归：实体黑色【杀】照样被仁王盾抵消 ──
{
    const st = build(['sunquan', 'huatuo', 'guanping_jie'], ['guojia', 'zhenji', 'xiahoudun'], 312)
    st.generals[4].equip.armor = armor('cl-nioh2', EquipmentCardName.NIOH_SHIELD)
    st.generals[3].hand = [card('cl-black-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    st.activeGeneralIndex = 3
    handleUseCard(st, HUMAN_PLAYER_ID, { cardId: 'cl-black-slash', targetIndices: [4] } as any)
    check('实体黑色【杀】仍被仁王盾抵消',
        st.log.some((l: any) => String((l as any).text ?? l).includes('仁王盾抵消了黑色【杀】')), st.log.slice(-3))
}

// ── E. 由实体黑牌转化的虚拟【杀】不再自动绕过仁王盾（旧实现按 card.virtual 放行） ──
{
    const st = build(['sunquan', 'huatuo', 'guanping_jie'], ['guojia', 'zhenji', 'xiahoudun'], 313)
    st.generals[4].equip.armor = armor('cl-nioh3', EquipmentCardName.NIOH_SHIELD)
    st.activeGeneralIndex = 3
    const converted: any = {
        ...card('cl-conv', BasicCardName.ATTACK, CardSuit.CLUB, 9),
        virtual: true,
    }
    handleBasicCard(st, st.generals[3], converted, -1, [st.generals[4]])
    check('实体黑牌转化的虚拟【杀】仍被仁王盾抵消',
        st.log.some((l: any) => String((l as any).text ?? l).includes('仁王盾抵消了黑色【杀】')), st.log.slice(-3))
}

// ── F. 潜袭：无色牌不属于任何颜色，不能被「指定颜色」封住 ──
check('无色牌不受潜袭封锁（封黑）',
    blockedByQianxi({ qianxiColor: 'black' } as any, { suit: CardSuit.NONE } as any) === false)
check('黑色牌仍在潜袭封锁内',
    blockedByQianxi({ qianxiColor: 'black' } as any, { suit: CardSuit.SPADE } as any) === true)

// ── G. 奋剑：原文「你视为使用之」，凭空视为使用 ⇒ 无色【决斗】 ──
{
    const d = fenjianDuelCard(7, -1)
    check('奋剑虚拟【决斗】是无色', d.suit === CardSuit.NONE, d.suit)
}

// ── H. 通用虚拟【决斗】（翦灭 / 利驭等）：无色，帷幕贾诩也能指定 ──
{
    const st = build(['sunquan', 'huatuo', 'guanping_jie'], ['jiaxu', 'zhenji', 'xiahoudun'], 320)
    st.activeGeneralIndex = 3
    // 目标 0 是标版贾诩（帷幕：黑色锦囊不能指定）；黑桃的虚拟【决斗】在这里会被拒
    const r = useVirtualDuel(st, st.generals[3], 0, '【测试】')
    check('虚拟【决斗】是无色（帷幕角色也能指定）', !(r && 'error' in r), r)
}

finishChecks('无色花色档')
