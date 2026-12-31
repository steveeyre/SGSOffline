/**
 * AI 策略增强 Q：ai-respond-branches.ts 响应分支里残留的兜底选择修正。
 *
 * 单机引擎回归检查：npm run check --workspace=client
 * 全部用例使用固定随机种子与固定手牌/装备，失败时退出码非 0。
 * 夹具：0/1/2 为冷方（AI_PLAYER_ID，己方），3/4/5 为暖方（敌人），空牌堆、满体力。
 */
import {
    BasicCardName, CardCategory, CardSuit, EquipSlot, EquipmentCardName, ResponseType,
} from 'sgsoffline-shared'
import { buildMatch as mk, card, check, finishChecks } from '../harness'
import { respondSkillInteractions } from '../../src/engine/ai-respond-branches'
import { AI_PLAYER_ID } from '../../src/engine/local-match'

/** 3v3 夹具：清空手牌/装备/判定区，满体力。 */
const prep = (seed: number) => {
    const s: any = mk(['caocao', 'guojia', 'huatuo'], ['sunquan', 'zhenji', 'luzhi'], seed)
    s.activeGeneralIndex = 0
    for (const g of s.generals) {
        g.hp = g.maxHp; g.hand = []; g.equip = {} as any; g.judgeZone = []
    }
    return s
}

/** 直接调 respondSkillInteractions，返回 payload。 */
const interact = (s: any, type: ResponseType, ctx: Record<string, unknown>, targetIndex = 0): any => {
    const payload: any = {}
    respondSkillInteractions(s, AI_PLAYER_ID,
        { type, targetGeneralIndex: targetIndex } as any, ctx as any, targetIndex, payload, [], {})
    return payload
}

const slash = (id: string, suit: CardSuit, v: number) =>
    card(id, BasicCardName.ATTACK, suit, v)
const equip = (id: string, name: EquipmentCardName, slot: EquipSlot, extra: any = {}) =>
    card(id, name, CardSuit.SPADE, 5, CardCategory.EQUIPMENT, { equipSlot: slot, ...extra })

console.log('[策略增强 Q：点虎兜底——无存活敌方时放弃发动，不盲取候选首项]')
{
    // 有存活残血敌人：按评分挑残血空手的 3 号位。
    const s = prep(9801)
    s.generals[3].hp = 1
    s.generals[3].hand = []
    s.generals[4].hand = [slash('dh-f4', CardSuit.SPADE, 7)]
    const p = interact(s, ResponseType.SKILL_DIANHU_TARGET, { candidateIndices: [3, 4] })
    check('点虎：优先评分最高的残血空手敌人（3 号位）',
        p.targetIndex === 3, JSON.stringify(p))
}
{
    // 候选敌人全部阵亡：旧逻辑盲取 candidates[0]（已阵亡角色，引擎会整条拒掉）；
    // 新逻辑放弃发动（不写 targetIndex），不再落到死人身上。
    const s = prep(9802)
    s.generals[3].alive = false
    s.generals[4].alive = false
    const p = interact(s, ResponseType.SKILL_DIANHU_TARGET, { candidateIndices: [3, 4] })
    check('点虎：无存活敌方时放弃发动，不把标记给已阵亡角色',
        p.action === 'decline' && p.targetIndex === undefined, JSON.stringify(p))
}

console.log('[策略增强 Q：奇制兜底——无敌人且无联动队友时放弃，不白弃白板队友的牌]')
{
    // 敌人 3 空手空装，队友 1 是无失去牌联动技能的白板：旧兜底 discardable[0] 会白弃队友手牌；
    // 新逻辑放弃发动，不把牌差让给白板队友。
    const s = prep(9803)
    s.generals[1].hand = [slash('qz-ally', CardSuit.SPADE, 7)]
    s.generals[3].hand = []
    const p = interact(s, ResponseType.SKILL_QIZHI_TARGET, { candidateIndices: [1, 3] })
    check('奇制：无可拆敌人且队友无联动收益时放弃，不弃白板队友手牌',
        p.action === 'decline' && p.targetIndex === undefined, JSON.stringify(p))
}
{
    // 对照：敌人有装备时仍优先拆敌。
    const s = prep(9804)
    s.generals[1].hand = [slash('qz-ally2', CardSuit.SPADE, 7)]
    s.generals[3].equip = {
        [EquipSlot.WEAPON]: equip('qz-foe-sword', EquipmentCardName.QINGGANG_SWORD, EquipSlot.WEAPON, { attackRange: 2 }),
    }
    const p = interact(s, ResponseType.SKILL_QIZHI_TARGET, { candidateIndices: [1, 3] })
    check('奇制：敌人有装备时优先拆敌人（3 号位）',
        p.targetIndex === 3, JSON.stringify(p))
}

console.log('[策略增强 Q：阵亡奖励——仅濒死线回血，血线健康优先摸两张补牌差]')
{
    // 1 血：保命优先，回复 1 点体力。
    const s = prep(9805)
    s.generals[0].hp = 1
    s.generals[0].maxHp = 3
    const p = interact(s, ResponseType.LANDLORD_REWARD, { options: ['draw', 'recover'] })
    check('阵亡奖励：1 血优先回复 1 点体力保命',
        p.action === 'recover', JSON.stringify(p))
}
{
    // 2/3 血：旧口径一受伤就回血；新口径摸两张补牌差更赚。
    const s = prep(9806)
    s.generals[0].hp = 2
    s.generals[0].maxHp = 3
    const p = interact(s, ResponseType.LANDLORD_REWARD, { options: ['draw', 'recover'] })
    check('阵亡奖励：血线健康时摸两张，不再一律回血',
        p.action === 'draw', JSON.stringify(p))
}
{
    // 满体力：摸两张。
    const s = prep(9807)
    s.generals[0].hp = 3
    s.generals[0].maxHp = 3
    const p = interact(s, ResponseType.LANDLORD_REWARD, { options: ['draw', 'recover'] })
    check('阵亡奖励：满体力摸两张',
        p.action === 'draw', JSON.stringify(p))
}

console.log('[策略增强 Q：独锋废除栏位——优先空栏，已装备栏按装备价值挑最不值的]')
{
    // +1 马已装备、-1 马为空：旧静态顺位先废 +1 马（白丢掉一件装备）；
    // 新口径优先废空着的 -1 马栏。
    const s = prep(9808)
    const self = s.generals[0]
    self.hp = 3
    self.equip = {
        [EquipSlot.PLUS_HORSE]: equip('df-plus', EquipmentCardName.PLUS_HORSE, EquipSlot.PLUS_HORSE),
    }
    const p = interact(s, ResponseType.SKILL_DUFENG_CHOICE, {
        candidateSlots: [EquipSlot.PLUS_HORSE, EquipSlot.MINUS_HORSE],
        options: [{ action: 'loseHp' }, { action: 'abolish' }, { action: 'both' }],
    })
    check('独锋：优先废除空着的 -1 马栏，不白丢已装备的 +1 马',
        p.slot === EquipSlot.MINUS_HORSE, JSON.stringify(p))
}
{
    // 两栏都已装备：武器（范围 1，价值 48）比八卦阵（95）便宜，废武器栏。
    const s = prep(9809)
    const self = s.generals[0]
    self.hp = 3
    self.equip = {
        [EquipSlot.WEAPON]: equip('df-weapon', EquipmentCardName.QINGGANG_SWORD, EquipSlot.WEAPON, { attackRange: 1 }),
        [EquipSlot.ARMOR]: equip('df-armor', EquipmentCardName.EIGHT_TRIGRAMS, EquipSlot.ARMOR),
    }
    const p = interact(s, ResponseType.SKILL_DUFENG_CHOICE, {
        candidateSlots: [EquipSlot.WEAPON, EquipSlot.ARMOR],
        options: [{ action: 'loseHp' }, { action: 'abolish' }, { action: 'both' }],
    })
    check('独锋：两栏都装备时废除装备价值更低的武器栏',
        p.slot === EquipSlot.WEAPON, JSON.stringify(p))
}

console.log('[策略增强 Q：忠勇追加杀——挑可出的最不值钱的【杀】]')
{
    // 手里先放高价杀、再放低价杀：旧 find 取阵列首项（高价杀）；
    // 新口径与其它出杀分支一致，用 pickSlash 挑保留价值最低的杀。
    const s = prep(9810)
    s.generals[0].hand = [
        slash('zy-costly', CardSuit.HEART, 9),
        slash('zy-cheap', CardSuit.CLUB, 3),
    ]
    s.generals[3].alive = true
    const p = interact(s, ResponseType.SKILL_ZHONGYONG_SLASH, { candidateIndices: [3] })
    check('忠勇追加杀：交出保留价值最低的【杀】，不留高价杀',
        p.action === 'slash' && p.cardId === 'zy-cheap', JSON.stringify(p))
}

console.log('[策略增强 Q：秘计交牌——无队友可交时放弃，不把牌交给敌人]')
{
    const s = prep(9811)
    s.generals[0].hand = [slash('mj-a', CardSuit.SPADE, 3)]
    s.generals[1].hand = [slash('mj-b', CardSuit.HEART, 4)]
    s.generals[3].hand = [slash('mj-c', CardSuit.CLUB, 5)]
    const p = interact(s, ResponseType.SKILL_MIJI_GIVE, { phase: 'target', candidateIndices: [3, 4] })
    check('秘计：候选全是敌人时放弃交牌（不资敌）',
        p.action === 'decline' && p.targetIndex === undefined, JSON.stringify(p))
}
{
    const s = prep(9812)
    s.generals[0].hand = [slash('mj2-a', CardSuit.SPADE, 3)]
    s.generals[1].hand = [slash('mj2-b', CardSuit.HEART, 4)]
    s.generals[2].hand = [slash('mj2-c', CardSuit.CLUB, 5)]
    s.generals[3].hand = [slash('mj2-d', CardSuit.DIAMOND, 6)]
    const p = interact(s, ResponseType.SKILL_MIJI_GIVE, { phase: 'target', candidateIndices: [1, 2, 3] })
    check('秘计：有队友时仍优先手牌最少的队友',
        p.targetIndex === 1, JSON.stringify(p))
}

finishChecks('AI 策略增强 Q')
