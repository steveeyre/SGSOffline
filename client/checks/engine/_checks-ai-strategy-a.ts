/**
 * AI 策略增强 A：技能专属选目标分支的场面化启发式。
 *
 * 单机引擎回归检查：npm run check --workspace=client
 * 全部用例使用固定随机种子与固定手牌，失败时退出码非 0。
 */
import {
    BasicCardName, CardCategory, CardSuit, EquipmentCardName,
} from 'sgsoffline-shared'
import { buildMatch as mk, card, check, finishChecks } from '../harness'
import { respondChooseTarget } from '../../src/engine/ai-respond-branches'
import { AI_PLAYER_ID } from '../../src/engine/local-match'

/** 3v3 夹具：0/1/2 为冷方（AI 队友），3/4/5 为暖方（敌人），空牌堆、满体力。 */
const prep = (seed: number) => {
    const s = mk(['caocao', 'guojia', 'huatuo'], ['sunquan', 'zhenji', 'luzhi'], seed)
    s.activeGeneralIndex = 0
    for (const g of s.generals) { g.hp = g.maxHp; g.hand = [] }
    return s
}

const handOf = (n: number, prefix: string) =>
    Array.from({ length: n }, (_, i) =>
        card(`${prefix}-${i}`, BasicCardName.ATTACK, CardSuit.SPADE, 2 + i)) as any

const weaponOf = (id: string) =>
    card(id, EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6, CardCategory.EQUIPMENT)

const pick = (s: any, skillId: string, candidates: number[], ctx: Record<string, unknown> = {}): any => {
    const payload: any = {}
    respondChooseTarget(s, AI_PLAYER_ID,
        { skillId, candidateIndices: candidates, ...ctx } as any, 0, payload)
    return payload
}

console.log('[策略增强：借刀持刀者对齐通用口径]')
{
    // 嚣翻（彭羕）：借刀持刀者原策略优先队友持刀；按通用借刀口径应优先敌方持武器者，
    // 队友持刀仅在没有敌人持武器时兜底。
    const s = prep(9401)
    s.generals[1].equip.weapon = weaponOf('py-ally-w')
    s.generals[3].equip.weapon = weaponOf('py-foe-w')
    const payload = pick(s, 'pengyang_xiaofan_holder', [1, 3])
    check('嚣翻 AI：借刀持刀者优先选敌方持武器者而非队友',
        payload.targetIndex === 3, JSON.stringify(payload))
}

{
    // 金烬（戏志才谋）/ 十计（周不疑）：借刀持刀者原按座次取第一个敌人，
    // 不看是否持有武器；对齐通用 borrowHolder：无武器者降权，敌人持武器优先于队友。
    const s = prep(9402)
    s.generals[1].equip.weapon = weaponOf('jj-ally-w')
    // 3 号敌人未持武器，4 号敌人持武器
    s.generals[3].equip.weapon = undefined as any
    s.generals[4].equip.weapon = weaponOf('jj-foe-w')
    const payload = pick(s, 'xizhicai_mou_jinjin_holder', [3, 4, 1])
    check('金烬 AI：借刀持刀者跳过无武器敌人，选持武器敌人',
        payload.targetIndex === 4, JSON.stringify(payload))

    const s2 = prep(9403)
    s2.generals[1].equip.weapon = weaponOf('sj-ally-w')
    // 3 号敌人未持武器，4 号敌人持武器
    s2.generals[3].equip.weapon = undefined as any
    s2.generals[4].equip.weapon = weaponOf('sj-foe-w')
    const payload2 = pick(s2, 'zhoubuyi_shiji_holder', [3, 4, 1])
    check('十计 AI：借刀持刀者跳过无武器敌人，选持武器敌人',
        payload2.targetIndex === 4, JSON.stringify(payload2))
}

console.log('[策略增强：幽复按手牌厚度挑挑衅对象]')
{
    // 幽复（SP姜维）：令两名角色互相挑衅。原策略按座次取第一个敌人；
    // 改为优先挑手牌更厚的敌人（被迫出杀/弃牌的损失更大），第二名再排除第一名。
    const s = prep(9404)
    s.generals[1].hand = handOf(2, 'yf-ally')
    s.generals[3].hand = handOf(1, 'yf-foe3')
    s.generals[4].hand = handOf(5, 'yf-foe4')
    const first = pick(s, 'jiangwei_sp_youfu_first', [1, 3, 4])
    check('幽复 AI：第一名优先挑手牌更厚的敌人',
        first.targetIndex === 4, JSON.stringify(first))

    const second = pick(s, 'jiangwei_sp_youfu_second', [1, 3, 4],
        { jiangwei_sp_youfu_actor: 4 })
    check('幽复 AI：第二名排除第一名后再挑其余敌人',
        second.targetIndex === 3, JSON.stringify(second))
}

console.log('[策略增强：燕语摸牌优先补缺牌队友]')
{
    // 燕语（界夏侯氏）：结束阶段令一名男性角色摸两张牌。原策略按座次取第一个队友；
    // 改为优先补手牌最少的队友。
    const s = prep(9405)
    s.generals[1].hand = handOf(5, 'yy-rich')
    s.generals[2].hand = handOf(1, 'yy-needy')
    const payload = pick(s, 'xiahoushi_yanyu_end', [1, 2])
    check('燕语 AI：摸牌优先给手牌最少的队友',
        payload.targetIndex === 2, JSON.stringify(payload))
}

finishChecks('AI 策略增强 A')
