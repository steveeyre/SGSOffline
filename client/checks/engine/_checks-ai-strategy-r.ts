/**
 * AI 策略增强 R（本批：盟谟换牌自适应门槛 / 留无懈保队友按手牌上限对齐）。
 * 归属源码：`client/src/engine/local-ai.ts`；全部用固定种子与固定手牌/装备，不依赖随机。
 * 夹具：0/1/2 为冷方（AI_PLAYER_ID，己方），3/4/5 为暖方（HUMAN_PLAYER_ID，敌方），空牌堆、满体力。
 */
import {
    BasicCardName, CardCategory, CardSuit, EquipSlot, EquipmentCardName, TrickCardName,
} from 'sgsoffline-shared'
import { buildMatch as mk, card, check, finishChecks } from '../harness'
import {
    bestMengmoPartner, mengmoPartnerGate, overindulgenceReserveWorthy,
} from '../../src/engine/local-ai'

/** 3v3 夹具：清空手牌/装备/判定区，满体力。 */
const prep = (seed: number) => {
    const s: any = mk(['lusu_sp', 'guojia', 'huatuo'], ['sunquan', 'zhenji', 'luzhi'], seed)
    for (const g of s.generals) { g.hp = g.maxHp; g.hand = []; g.equip = {} as any; g.judgeZone = [] }
    return s
}

const peach = (id: string) => card(id, BasicCardName.PEACH, CardSuit.HEART, 3)
const dodge = (id: string) => card(id, BasicCardName.DODGE, CardSuit.DIAMOND, 6)
const slash = (id: string) => card(id, BasicCardName.ATTACK, CardSuit.SPADE, 7)
const wine = (id: string) => card(id, BasicCardName.WINE, CardSuit.CLUB, 3)
const negate = (id: string) => card(id, TrickCardName.NEGATE, CardSuit.SPADE, 4, CardCategory.TRICK)
const armor = (id: string) => card(id, EquipmentCardName.NIOH_SHIELD, CardSuit.CLUB, 2,
    CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })

console.log('[策略增强 R：盟谟换牌门槛——按弃牌摩擦 / 核心牌泄漏自适应，不再固定 20]')
{
    // 等量交换、手里只有杀/酒（非核心保命牌）：门槛只留基线噪声边际。
    const s = prep(9901)
    const self = s.generals[0]
    const foe = s.generals[3]
    self.hand = [wine('r-a1'), slash('r-a2')]
    foe.hand = [wine('r-b1'), slash('r-b2')]
    const gate = mengmoPartnerGate(self, foe)
    check('等量小交换、无核心牌时门槛取基线（旧固定 20 一刀切）', gate === 12, `gate=${gate}`)
}
{
    // 自己 3 张、目标 1 张：要弃掉 2 张低价值牌永久进弃牌堆，摩擦随牌差抬高。
    const s = prep(9902)
    const self = s.generals[0]
    const foe = s.generals[3]
    self.hand = [wine('r-c1'), wine('r-c2'), slash('r-c3')]
    foe.hand = [slash('r-d1')]
    const gate = mengmoPartnerGate(self, foe)
    check('牌差越大（弃牌摩擦越多）门槛越高', gate === 12 + 2 * 6, `gate=${gate}`)
}
{
    // 手里的桃/无懈会随交换落到敌方手里：漏核心牌时门槛再加一档。
    const s = prep(9903)
    const self = s.generals[0]
    const foe = s.generals[3]
    self.hand = [peach('r-e1'), negate('r-e2')]
    foe.hand = [slash('r-f1'), slash('r-f2')]
    const gate = mengmoPartnerGate(self, foe)
    check('漏出桃/无懈等核心牌时门槛抬高', gate === 12 + 2 * 4, `gate=${gate}`)
}
{
    // 强正向交换：自己酒、目标桃，净价值明确占优 → 选目标。
    const s = prep(9904)
    const self = s.generals[0]
    const foe = s.generals[3]
    self.hand = [wine('r-g1')]
    foe.hand = [peach('r-h1')]
    const pick = bestMengmoPartner(s, 0)
    check('明显占优的换牌被选中', pick?.index === 3, JSON.stringify(pick))
}
{
    // 净价值为负：自己桃、目标杀，无论固定/自适应门槛都不换。
    const s = prep(9905)
    const self = s.generals[0]
    const foe = s.generals[3]
    self.hand = [peach('r-i1')]
    foe.hand = [slash('r-j1')]
    const pick = bestMengmoPartner(s, 0)
    check('净价值为负的换牌被拒绝', pick === undefined, JSON.stringify(pick))
}
{
    // 判定区负担仍计入净价值：目标判定区挂闪电（负担 45），即使手牌略好也不换。
    const s = prep(9906)
    const self = s.generals[0]
    const foe = s.generals[3]
    self.hand = [wine('r-k1')]
    foe.hand = [peach('r-l1')]
    foe.judgeZone = [card('r-lt', TrickCardName.LIGHTNING, CardSuit.SPADE, 1, CardCategory.TRICK)]
    const pick = bestMengmoPartner(s, 0)
    check('判定区延时牌负担计入净价值，负担方不被选为换牌对象', pick === undefined, JSON.stringify(pick))
}
{
    // 队友不进换牌名单：己方 1 号位即使牌更富也不被挑。
    const s = prep(9907)
    const self = s.generals[0]
    const mate = s.generals[1]
    const foe = s.generals[3]
    self.hand = [wine('r-m1')]
    mate.hand = [peach('r-n1')]
    foe.hand = [wine('r-o1')]
    const pick = bestMengmoPartner(s, 0)
    check('盟谟只挑敌方，不挑队友', pick?.index !== 1, JSON.stringify(pick))
}

console.log('[策略增强 R：留无懈挡乐——“手牌偏厚”对齐手牌上限，不再固定数 5]')
{
    // 手牌上限 3、手里 4 张且无武器/防具：旧固定口径 hand>=5 判不厚；对齐上限后算偏厚，值得留无懈。
    const s = prep(9908)
    const g = s.generals[3]
    g.hand = [slash('r-p1'), slash('r-p2'), slash('r-p3'), slash('r-p4')]
    const worthy = overindulgenceReserveWorthy(g, 3)
    check('上限 3 持 4 张（超上限 1、无装备）按偏厚处理', worthy === true, JSON.stringify(g.hand.length))
}
{
    // 手牌上限 3、手里 1 张空手近残：不厚，不留无懈。
    const s = prep(9909)
    const g = s.generals[3]
    g.hand = [slash('r-q1')]
    const worthy = overindulgenceReserveWorthy(g, 3)
    check('手牌单薄时不留无懈', worthy === false, JSON.stringify(g.hand.length))
}
{
    // 超上限 2 张：无论装备与否都算偏厚。
    const s = prep(9910)
    const g = s.generals[3]
    g.hand = [slash('r-r1'), slash('r-r2'), slash('r-r3'), slash('r-r4'), slash('r-r5')]
    const worthy = overindulgenceReserveWorthy(g, 3)
    check('超上限 2 张判为偏厚', worthy === true, JSON.stringify(g.hand.length))
}

finishChecks('AI 策略增强 R')
