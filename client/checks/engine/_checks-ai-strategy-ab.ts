/**
 * AI 策略增强 AB：local-ai.ts 固定启发式分支逐项审计。
 *
 * 本批落地的根因：
 *  - 嚣翻响应价值（xiaofanResponseWorth）：旧口径 X≥1 时一律只在残血（hp≤2）发动，
 *    忽略了「后一步要弃的区域本来就空」时该步代价为零。新口径按本回合类别数 X 对照
 *    判定区 / 装备区 / 手牌是否为空估代价，区域全空时不等到残血也发动；区域有牌时维持残血口径。
 *
 * 其余候选（enemySlashAttempts / guanxingDrawValue / discardContextDelta）经核对保留，
 * 理由与基线见批次回报，不在本切片写断言。
 *
 * 全部固定种子 / 固定手牌，不依赖随机。夹具由 harness.buildMatch 构造。
 */
import {
    BasicCardName, Card, CardCategory, CardSuit, EquipSlot, EquipmentCardName, Faction, SeatRole,
    TrickCardName, type EquipZone,
} from 'sgsoffline-shared'
import { createGeneralInstance } from '../../src/engine/game-state'
import { getGeneralById } from '../../src/engine/generals'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { xiaofanResponseWorth } from '../../src/engine/local-ai'
import { buildMatch as mk, card, check, finishChecks } from '../harness'

const TURN = 1

/** 造一个彭羕实例：X=本回合已使用牌类别数；judge/equip/hand 按夹具填入。 */
const mkXiaofan = (
    state: any, hp: number, x: number,
    opts: { judge?: Card[]; equip?: EquipZone; hand?: Card[] } = {},
) => {
    const g = createGeneralInstance(
        getGeneralById('pengyang')!, AI_PLAYER_ID, Faction.COOL, SeatRole.COMMANDER)
    g.hp = hp
    g.maxHp = 3
    g.xiaofanTurn = TURN
    state.turnSerial = TURN
    g.xiaofanCategories = x === 0
        ? []
        : [CardCategory.BASIC, CardCategory.EQUIPMENT, CardCategory.TRICK].slice(0, x)
    g.judgeZone = opts.judge ?? []
    g.equip = opts.equip ?? {}
    g.hand = opts.hand ?? []
    return g
}

const judgeOverindulgence = (id: string) =>
    card(id, TrickCardName.OVERINDULGENCE, CardSuit.HEART, 3, CardCategory.TRICK)
const weapon = (id: string) =>
    card(id, EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 2, CardCategory.EQUIPMENT,
        { equipSlot: EquipSlot.WEAPON, attackRange: 1 })
const handSlash = (id: string) =>
    card(id, BasicCardName.ATTACK, CardSuit.SPADE, 7)

console.log('[策略增强 AB：嚣翻响应价值按待弃区域是否为空估代价]')

{
    // X=0：本回合还没用过牌，后续无弃置步骤，任何体力都值得发动（旧口径本就成立，回归守卫）。
    const s: any = mk(['sunquan', 'zhenji', 'luzhi'], ['caocao', 'guojia', 'sunshangxiang'], 9901)
    const g = mkXiaofan(s, 3, 0)
    check('嚣翻 X=0：无后续弃置，满血也值得发动',
        xiaofanResponseWorth(s, g), JSON.stringify({ hp: g.hp, x: 0 }))
}

{
    // X=1：第 1 步只弃判定区；判定区为空时这一步无代价，满血不必等残血。
    // 旧口径：hp>2 一律放弃 → 旧判 false；新口径：判定区空 → true。
    const s: any = mk(['sunquan', 'zhenji', 'luzhi'], ['caocao', 'guojia', 'sunshangxiang'], 9902)
    const g = mkXiaofan(s, 3, 1, { judge: [] })
    check('嚣翻 X=1：判定区为空时满血发动（代价≈0）',
        xiaofanResponseWorth(s, g), JSON.stringify({ hp: g.hp, x: 1, judge: g.judgeZone.length }))
}

{
    // X=1：判定区挂着乐不思蜀，第 1 步要弃掉它，仍按残血口径，满血放弃。
    const s: any = mk(['sunquan', 'zhenji', 'luzhi'], ['caocao', 'guojia', 'sunshangxiang'], 9903)
    const g = mkXiaofan(s, 3, 1, { judge: [judgeOverindulgence('xf-j1')] })
    check('嚣翻 X=1：判定区有延时锦囊时满血不发动',
        !xiaofanResponseWorth(s, g), JSON.stringify({ hp: g.hp, x: 1, judge: g.judgeZone.length }))
}

{
    // X=2：第 1、2 步弃判定区 + 装备区；两区都空时无代价，满血不必等残血。
    // 旧口径：hp>2 一律放弃 → 旧判 false；新口径：两区空 → true。
    const s: any = mk(['sunquan', 'zhenji', 'luzhi'], ['caocao', 'guojia', 'sunshangxiang'], 9904)
    const g = mkXiaofan(s, 3, 2, { judge: [], equip: {} })
    check('嚣翻 X=2：判定区与装备区都空时满血发动',
        xiaofanResponseWorth(s, g), JSON.stringify({ hp: g.hp, x: 2, equip: 0 }))
}

{
    // X=2：装备区有武器，第 2 步要弃装备，仍按残血口径，满血放弃。
    const s: any = mk(['sunquan', 'zhenji', 'luzhi'], ['caocao', 'guojia', 'sunshangxiang'], 9905)
    const g = mkXiaofan(s, 3, 2, { judge: [], equip: { [EquipSlot.WEAPON]: weapon('xf-w1') } })
    check('嚣翻 X=2：装备区有牌时满血不发动',
        !xiaofanResponseWorth(s, g), JSON.stringify({ hp: g.hp, x: 2, equip: 1 }))
}

{
    // X=2：判定区有延时锦囊（即便装备区空），第 1 步就有弃置代价，满血放弃。
    const s: any = mk(['sunquan', 'zhenji', 'luzhi'], ['caocao', 'guojia', 'sunshangxiang'], 9906)
    const g = mkXiaofan(s, 3, 2, { judge: [judgeOverindulgence('xf-j2')], equip: {} })
    check('嚣翻 X=2：判定区有牌时满血不发动',
        !xiaofanResponseWorth(s, g), JSON.stringify({ hp: g.hp, x: 2, judge: 1 }))
}

{
    // X=3：第 3 步要弃全部手牌，手牌不为空就是硬代价，维持残血口径，满血放弃。
    const s: any = mk(['sunquan', 'zhenji', 'luzhi'], ['caocao', 'guojia', 'sunshangxiang'], 9907)
    const g = mkXiaofan(s, 3, 3, { hand: [handSlash('xf-h1')] })
    check('嚣翻 X=3：手牌非空时满血不发动',
        !xiaofanResponseWorth(s, g), JSON.stringify({ hp: g.hp, x: 3, hand: g.hand.length }))
}

{
    // 回归守卫：X=1 判定区有牌但已残血（1 血），旧口径残血搏命成立，新口径仍应发动。
    const s: any = mk(['sunquan', 'zhenji', 'luzhi'], ['caocao', 'guojia', 'sunshangxiang'], 9908)
    const g = mkXiaofan(s, 1, 1, { judge: [judgeOverindulgence('xf-j3')] })
    check('嚣翻 X=1：判定区有牌但残血时仍发动（搏命口径保留）',
        xiaofanResponseWorth(s, g), JSON.stringify({ hp: g.hp, x: 1, judge: 1 }))
}

finishChecks('AI 策略增强 AB')
