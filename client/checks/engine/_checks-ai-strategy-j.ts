/**
 * AI 策略增强 J：local-ai.ts 主决策/报价流程里残留的“固定取低/忽略手牌体力”选择修正。
 * 全部用固定种子与固定手牌构造，不依赖随机。
 */
import {
    BasicCardName, CardCategory, CardSuit, CardSuit as Suit, EquipSlot, EquipmentCardName, Faction,
    SeatRole, TrickCardName,
} from 'sgsoffline-shared'
import { createGeneralInstance } from '../../src/engine/game-state'
import { getGeneralById } from '../../src/engine/generals'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import {
    enemySlashAttempts, KILL_OFFER_KEYS, surplusCardIds, xianzhuCandidateCard,
} from '../../src/engine/local-ai'
import { buildMatch as build, card, check, finishChecks } from '../harness'

console.log('[AI 策略增强 J]')

function holder(generalId: string, slashes: number) {
    const g = createGeneralInstance(
        getGeneralById(generalId)!, AI_PLAYER_ID, Faction.WARM, SeatRole.FLANK_A)
    g.hand = Array.from({ length: slashes }, (_, i) =>
        card(`j-slash-${i}`, BasicCardName.ATTACK, CardSuit.SPADE, i + 1) as any)
    return g
}

// ── 无限杀来源识别：咆哮（谋张飞）/ 雄望（平衡态）/ 武翊标记，AI 的防御估算必须按“可突破一张”计 ──
{
    const mou = holder('zhangfei_mou', 6)
    const mouAttempts = enemySlashAttempts(mou)
    check('谋张飞【咆哮】被识别为不限杀次数（防御估算 ≥2）', mouAttempts >= 2, mouAttempts)

    const xiongwang = holder('yuanshao_sp', 6)
    ;(xiongwang as any).xiongwangBasic = 2
    ;(xiongwang as any).xiongwangDrawTwo = 2
    const xiongwangAttempts = enemySlashAttempts(xiongwang)
    check('SP袁绍【雄望】平衡态被识别为不限杀次数（防御估算 ≥2）', xiongwangAttempts >= 2, xiongwangAttempts)

    const wuyi = holder('caocao', 6)
    ;(wuyi as any).wuyiNoLimit = true
    const wuyiAttempts = enemySlashAttempts(wuyi)
    check('武翊无限标记被识别为不限杀次数（防御估算 ≥2）', wuyiAttempts >= 2, wuyiAttempts)

    const plain = holder('caocao', 6)
    const plainAttempts = enemySlashAttempts(plain)
    check('普通武将按手牌期望出杀（防御估算 <2）', plainAttempts < 2, plainAttempts)
}

// ── 先著：弃置的牌造成伤害后可收回再用，装备牌不能收回且丢栏位；手牌应优先于装备区 ──
{
    const s = build(['zhanghe_shan', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 9581)
    const zh = s.generals[0]
    const handTrick = card('jz-hand', TrickCardName.BORROW_SWORD, CardSuit.SPADE, 5, CardCategory.TRICK) as any
    const gear = card('jz-gear', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 2, CardCategory.EQUIPMENT,
        { equipSlot: EquipSlot.WEAPON, attackRange: 1 }) as any
    zh.hand = [handTrick]
    zh.equip = { weapon: gear }
    const pick = xianzhuCandidateCard(zh)
    check('先著：手牌非伤害牌优先，不弃装备区牌', pick?.id === 'jz-hand', pick?.id ?? null)

    // 手牌只剩伤害牌时，装备区兜底（沿用既有口径）
    zh.hand = [card('jz-slash', BasicCardName.ATTACK, Suit.SPADE, 7) as any]
    const fallback = xianzhuCandidateCard(zh)
    check('先著：手牌全是伤害牌时可从装备区兜底', fallback?.id === 'jz-gear', fallback?.id ?? null)
}

// ── 冗余重复牌：酒同样有重复衰减，第二张以上的酒应计入可换牌冗余 ──
{
    const hand = [
        card('j-wine-1', BasicCardName.WINE, CardSuit.SPADE, 1) as any,
        card('j-wine-2', BasicCardName.WINE, CardSuit.CLUB, 2) as any,
        card('j-peach', BasicCardName.PEACH, CardSuit.HEART, 3) as any,
        card('j-slash', BasicCardName.ATTACK, CardSuit.DIAMOND, 4) as any,
    ]
    const ids = surplusCardIds(hand)
    const wineIds = ids.filter((id) => id === 'j-wine-1' || id === 'j-wine-2')
    check('冗余：第二张酒计入冗余，桃/杀不计入',
        wineIds.length === 1 && !ids.includes('j-peach') && !ids.includes('j-slash'), ids)
}

// ── 斩杀窗口报价：义继（红牌当杀）与武圣/龙胆同属转化杀爆发，应进斩杀加分名单 ──
{
    check('斩杀窗口：义继转化杀键在杀伤报价名单内', KILL_OFFER_KEYS.has('yiji'), [...KILL_OFFER_KEYS])
}

finishChecks('AI 策略增强 J')
