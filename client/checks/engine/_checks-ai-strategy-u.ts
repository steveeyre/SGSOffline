/**
 * AI 策略增强 U：技能选牌里残留的「固定首项 / 不区分敌我 / 复用己方最低价值口径」分支。
 *
 * 单机引擎回归检查：npm run check --workspace=client
 * 全部用例固定随机种子与固定手牌/装备，失败时退出码非 0。
 * 夹具：0/1/2 冷方（AI_PLAYER_ID，己方），3/4/5 暖方（敌人），空牌堆、满体力。
 */
import {
    BasicCardName, CardCategory, CardSuit, EquipSlot, EquipmentCardName,
} from 'sgsoffline-shared'
import { buildMatch as mk, card, check, finishChecks } from '../harness'
import { respondSkillPickCard } from '../../src/engine/ai-respond-skill-pick'
import { AI_PLAYER_ID } from '../../src/engine/local-match'

const slash = (id: string, suit: CardSuit, v: number) =>
    card(id, BasicCardName.ATTACK, suit, v)
const peach = (id: string, suit: CardSuit, v: number) =>
    card(id, BasicCardName.PEACH, suit, v)
const equip = (id: string, name: EquipmentCardName, suit: CardSuit, slot: EquipSlot, range?: number) =>
    card(id, name, suit, 3, CardCategory.EQUIPMENT, { equipSlot: slot, attackRange: range })

function pick(payload: any, s: any, holderIndex: number, ids: string[]): any {
    const out: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'quhuang_qiejian_pick',
        count: 1,
        candidateCardIds: ids,
        quhuang_qiejian_targetIndex: holderIndex,
        areaOwnerIndex: holderIndex,
    }, holderIndex, out)
    return out
}

console.log('[AI 策略增强 U：切谏（屈晃）拆敌方优先高价值装备/手牌]')
{
    // 切谏：拆敌人优先装备/判定牌，再按牌价值取最高；旧口径装备只取列表第一张，
    // 无装备时兜底又复用己方的“最低价值”口径。
    // 目标 3：手牌里两把装备——连弩（48，数组在前）与八卦（95），旧 find 取连弩，新口径应取八卦。
    const s = mk(['liubei', 'zhangfei', 'zhenji'], ['caocao', 'guojia', 'sunquan'], 9704)
    s.generals[3].hand = [
        equip('qj3-crossbow', EquipmentCardName.CROSSBOW, CardSuit.CLUB, EquipSlot.WEAPON, 1),
        equip('qj3-armor', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, EquipSlot.ARMOR),
        slash('qj3-slash', CardSuit.SPADE, 7),
    ]
    const payload = pick(null, s, 3, s.generals[3].hand.map((c: any) => c.id))
    check('切谏：拆敌方装备优先高价值八卦（不取列表第一张连弩）',
        payload.cardIds?.[0] === 'qj3-armor', payload.cardIds)

    // 对照：敌方手里只有桃（100）与杀（80），无装备时应取最高价值的桃，而不是兜底取杀。
    const s2 = mk(['liubei', 'zhangfei', 'zhenji'], ['caocao', 'guojia', 'sunquan'], 9705)
    s2.generals[3].hand = [
        peach('qj3-peach', CardSuit.HEART, 3),
        slash('qj3-slash2', CardSuit.SPADE, 7),
    ]
    const payload2 = pick(null, s2, 3, s2.generals[3].hand.map((c: any) => c.id))
    check('切谏：敌方无装备时取最高价值手牌（桃），不兜底取杀',
        payload2.cardIds?.[0] === 'qj3-peach', payload2.cardIds)

    // 回归守卫：目标是己方时维持原口径，只弃最低价值的一张（杀），不碰桃。
    const s3 = mk(['liubei', 'zhangfei', 'zhenji'], ['caocao', 'guojia', 'sunquan'], 9706)
    s3.generals[1].hand = [
        peach('qj1-peach', CardSuit.HEART, 3),
        slash('qj1-slash', CardSuit.SPADE, 7),
    ]
    const payload3 = pick(null, s3, 1, s3.generals[1].hand.map((c: any) => c.id))
    check('切谏：拆己方仍取最低价值手牌（杀），保留桃',
        payload3.cardIds?.[0] === 'qj1-slash', payload3.cardIds)
}

finishChecks('AI 策略增强 U')
