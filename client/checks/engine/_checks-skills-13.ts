/**
 * 曹纯【缮甲】的 X 口径检查。
 *
 * 文本：`generals.ts` 的【缮甲】「摸三张牌，然后弃置X张牌（X为3减去你失去过装备牌的数量，
 * 使用装备牌除外）」。所以这里钉两件事：
 *   ① 失去装备区里的牌 → 累计数 +1，X 相应变小（0 为止）；
 *   ② 「使用装备牌」把旧装备顶掉不算 —— 否则反复换装就能免费把 X 刷到 0。
 */
import { BasicCardName, CardCategory, CardSuit, EquipSlot, EquipmentCardName, TurnPhase } from 'sgsoffline-shared'
import { clearEquipSlot, handleUseCard } from '../../src/engine/game-actions'
import { triggerShanjia } from '../../src/engine/game-actions/skill-hooks'
import { pendingCtx } from '../../src/engine/pending-context'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks } from '../harness'

console.log('[曹纯：缮甲]')

const equipCard = (id: string, name: any, suit: CardSuit, value: number) =>
    card(id, name, suit, value, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON })

{
    const s: any = build(['caochun', 'sunquan'], ['caocao', 'guojia'], 1301)
    s.turnSerial = 41
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 2
    const cc = s.generals[2]

    // 没失去过装备：X = 3
    cc.shanjiaLostEquip = undefined
    s.pendingResponseQueue = []
    triggerShanjia(s, cc)
    const ask0 = findPending(s, 'caochun_shanjia')
    check('缮甲：没有失去过装备时 X = 3',
        pendingCtx(ask0).caochun_shanjia_discardCount === 3,
        String(pendingCtx(ask0).caochun_shanjia_discardCount))

    // 被拆掉一张装备（非使用）→ 累计 1，X = 2
    cc.equip[EquipSlot.WEAPON] = equipCard('cc-w1', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6)
    clearEquipSlot(s, cc, EquipSlot.WEAPON)
    check('缮甲：失去装备区的牌累计 1 张', cc.shanjiaLostEquip === 1, String(cc.shanjiaLostEquip))
    s.pendingResponseQueue = []
    triggerShanjia(s, cc)
    check('缮甲：失去 1 张装备后 X = 2',
        pendingCtx(findPending(s, 'caochun_shanjia')).caochun_shanjia_discardCount === 2,
        String(pendingCtx(findPending(s, 'caochun_shanjia')).caochun_shanjia_discardCount))

    // 自己的回合用一张新装备把旧装备顶掉 → 属于「使用装备牌」，不计
    cc.equip[EquipSlot.WEAPON] = equipCard('cc-w2', EquipmentCardName.QINGGANG_SWORD, CardSuit.CLUB, 6)
    cc.hand = [equipCard('cc-w3', EquipmentCardName.QINGGANG_SWORD, CardSuit.HEART, 6),
        card('cc-h1', BasicCardName.ATTACK, CardSuit.SPADE, 3)]
    s.pendingResponseQueue = []
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'cc-w3', targetIndices: [] } as any)
    check('缮甲：使用装备牌顶掉旧装备不计入累计',
        cc.shanjiaLostEquip === 1 && s.discard.some((c: any) => c.id === 'cc-w2'),
        `lost=${cc.shanjiaLostEquip} discard=${s.discard.map((c: any) => c.id).join(',')}`)

    // 再被拆两张 → 累计 3，X 归 0（不会变负）
    clearEquipSlot(s, cc, EquipSlot.WEAPON)
    cc.equip[EquipSlot.WEAPON] = equipCard('cc-w4', EquipmentCardName.QINGGANG_SWORD, CardSuit.DIAMOND, 6)
    clearEquipSlot(s, cc, EquipSlot.WEAPON)
    s.pendingResponseQueue = []
    triggerShanjia(s, cc)
    check('缮甲：累计 3 张后 X = 0（不为负）',
        cc.shanjiaLostEquip === 3
        && pendingCtx(findPending(s, 'caochun_shanjia')).caochun_shanjia_discardCount === 0,
        `${cc.shanjiaLostEquip}/${pendingCtx(findPending(s, 'caochun_shanjia')).caochun_shanjia_discardCount}`)
}

finishChecks('曹纯缮甲检查')
