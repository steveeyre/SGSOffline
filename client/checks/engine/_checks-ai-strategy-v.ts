/**
 * AI 策略增强 V：候选层（`local-ai-play-candidates.ts`）残留的「固定首项 / 继承集火顺位首项 / 死阈值」分支。
 *
 * 单机引擎回归检查：npm run check --workspace=client
 * 全部用例固定手牌/装备，失败时退出码非 0。
 * 夹具：纯函数夹具，直接构造目标角色，不跑整局。
 */
import {
    BasicCardName, CardCategory, CardSuit, EquipSlot, EquipmentCardName, TrickCardName,
} from 'sgsoffline-shared'
import type { GeneralInstance } from 'sgsoffline-shared'
import { card, check, finishChecks } from '../harness'
import {
    yanzhuTargetIndex,
    changbiaoJunkCard,
} from '../../src/engine/local-ai-play-candidates'

/** 构造一个简易目标角色夹具 */
function foe(
  index: number,
  opts: { hand?: number; equip?: number; hp?: number; alive?: boolean },
): { g: GeneralInstance; index: number } {
  const equipCard = card(`f-${index}-eq`, EquipmentCardName.KYLIN_BOW, CardSuit.HEART, 4,
    CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 1 })
  const g = {
    alive: opts.alive ?? true,
    hp: opts.hp ?? 4,
    hand: Array.from({ length: opts.hand ?? 0 }, (_, i) =>
      card(`f-${index}-h-${i}`, BasicCardName.PEACH, CardSuit.HEART, 3)),
    equip: opts.equip
      ? { [EquipSlot.WEAPON]: equipCard } as unknown as GeneralInstance['equip']
      : {} as unknown as GeneralInstance['equip'],
  } as unknown as GeneralInstance
  return { g, index }
}

console.log('[AI 策略增强 V：宴诛（界孙休）改后按收益挑目标，长标废牌闸门可达]')
{
    // ── 宴诛（sunxiu_yanzhu）：修改后的宴诛无代价直接贴“诛”，旧口径取集火顺位首项。
    // 修改版应与未修改版同口径：装备多 → 手牌多 → 体力低 → 座次。
    // 目标 0：空手、无装备、满血（穷）；目标 1：两件装备、三手牌、两血（富）。
    // 旧实现会取顺位首项目标 0；新口径应取富裕目标 1。
    const modified = [foe(0, { hand: 1, equip: 0, hp: 4 }), foe(1, { hand: 3, equip: 2, hp: 2 })]
    check('宴诛·修改版优先装备/手牌富裕的敌人（不继承集火顺位首项）',
        yanzhuTargetIndex(modified, true) === 1,
        yanzhuTargetIndex(modified, true))

    // 未修改版：空手无装备的目标不合格；有手牌的目标入选。
    const raw = [foe(2, { hand: 0, equip: 0, hp: 3 }), foe(3, { hand: 2, equip: 0, hp: 2 })]
    check('宴诛·原版跳过空手无装备目标',
        yanzhuTargetIndex(raw, false) === 3,
        yanzhuTargetIndex(raw, false))

    // 装备/手牌都相同时，体力低者优先（诛标记更容易在后续伤害里兑现）。
    const tied = [foe(4, { hand: 2, equip: 1, hp: 3 }), foe(5, { hand: 2, equip: 1, hp: 1 })]
    check('宴诛：富裕度相同时优先残血敌人',
        yanzhuTargetIndex(tied, true) === 5,
        yanzhuTargetIndex(tied, true))

    // ── 长标（zhurong_changbiao）：废牌闸门。旧闸门 keepValue <= 3 在静态底价下不可达
    // （杀 80 / 闪 90 / 桃 100 / 酒 55 / 毒 45 / 装备≥48 / 锦囊≥56），整个分支永远拿不到材料。
    // 新口径与同技能另一分支一致：70 分以下的非核心牌作材料；杀/闪/桃仍是核心牌不交。
    const ironChain = card('cb-chain', TrickCardName.IRON_CHAIN, CardSuit.SPADE, 6, CardCategory.TRICK)
    const slash = card('cb-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    const peach = card('cb-peach', BasicCardName.PEACH, CardSuit.HEART, 3)
    const junk = changbiaoJunkCard([slash, peach, ironChain])
    check('长标：70 分以下锦囊可作长标材料（旧 <=3 死阈值下不可达）',
        junk?.id === 'cb-chain', junk?.id)

    const allCore = changbiaoJunkCard([slash, peach, card('cb-dodge', BasicCardName.DODGE, CardSuit.CLUB, 9)])
    check('长标：杀/闪/桃不作长标材料，空手可弃料时不报价',
        allCore === undefined, allCore?.id)
}

finishChecks('AI 策略增强 V')
