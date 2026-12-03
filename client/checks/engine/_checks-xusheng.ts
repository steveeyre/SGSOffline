/**
 * 徐盛 · 疑城 / 破军。
 *
 * 覆盖：定义与池成员；疑城对「己方角色被敌方【杀】指定」的判定、摸一张 + 弃一张、
 * 弃到装备牌时改为装备之；破军把目标至多体力值张牌置于其武将牌上、回合结束归还。
 */
import { BasicCardName, CardCategory, CardSuit, EquipSlot, ResponseType } from 'sgsoffline-shared'
import { handleRespond } from '../../src/engine/game-actions'
import { BRAWL_POOL_IDS, getGeneralById } from '../../src/engine/generals'
import { maybeXushengPojun, maybeXushengYicheng, returnPojunCards } from '../../src/engine/game-actions/xusheng-skills'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'

const dodge = (id: string, suit: CardSuit = CardSuit.CLUB, value = 2) =>
    card(id, BasicCardName.DODGE, suit, value)
const slash = (id: string, suit: CardSuit = CardSuit.SPADE, value = 9) =>
    card(id, BasicCardName.ATTACK, suit, value)
const weapon = (id: string) => card(id, 'qinggang_sword', CardSuit.SPADE, 6,
    CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON })

/** 以当前队首询问的响应者身份作答 */
function respondHead(s: any, data: any): void {
    const head = s.pendingResponseQueue[0]
    if (!head) return
    handleRespond(s, s.generals[head.targetGeneralIndex].playerId, data)
}

// build(humanIds, aiIds)：generals[0..2] 是第二个参数（敌方），[3..5] 是第一个参数（己方）
const setup = (seed: number) => {
    const s = build(['sunquan', 'huatuo', 'guojia'], ['caocao', 'zhenji', 'xusheng'], seed)
    return { s, xs: s.generals[2], friend: s.generals[0], enemy: s.generals[3] }
}

// ── ①：定义与池成员 ────────────────────────────────────────
{
    const def = getGeneralById('xusheng')!
    check('徐盛：体力上限4、势力吴', def?.maxHp === 4 && def?.kingdom === 'wu', `${def?.maxHp}/${def?.kingdom}`)
    check('徐盛：两个技能', def?.skills.map(s => s.id).join(',') === 'xusheng_yicheng,xusheng_pojun',
        def?.skills.map(s => s.id))
    check('徐盛在乱斗池', BRAWL_POOL_IDS.includes('xusheng'))
}

// ── ②：疑城（己方角色被敌方【杀】指定）────────────────────
{
    const { s, friend, enemy } = setup(9101)
    s.turnSerial = 3
    s.deck = Array.from({ length: 6 }, (_, i) => dodge(`yc-d${i}`, CardSuit.HEART, (i % 9) + 1))
    friend.hand = [dodge('yc-a'), dodge('yc-b')]
    const discardBefore = s.discard.length
    maybeXushengYicheng(s, enemy, friend, slash('yc-slash'))
    check('疑城：己方角色被敌方【杀】指定时询问', !!findPending(s, 'xusheng_yicheng'), queue(s))
    respondHead(s, { action: 'confirm' })
    check('疑城：摸一张再弃一张，手牌数不变', friend.hand.length === 2, friend.hand.length)
    check('疑城：确实弃置了一张手牌', s.discard.length === discardBefore + 1, s.discard.length)
}
{
    // 弃到装备牌 → 改为装备之
    const { s, friend, enemy } = setup(9102)
    s.turnSerial = 4
    s.deck = [dodge('yc2-d', CardSuit.HEART, 3)]
    friend.hand = [weapon('yc2-w')]
    maybeXushengYicheng(s, enemy, friend, slash('yc2-slash'))
    respondHead(s, { action: 'confirm' })
    check('疑城：弃置到装备牌时改为装备之', friend.equip[EquipSlot.WEAPON]?.id === 'yc2-w',
        friend.equip[EquipSlot.WEAPON]?.id)
}
{
    // 同阵营角色互相用【杀】时不触发（必须「敌方角色使用」）
    const { s } = setup(9103)
    const user = s.generals[1]
    const target = s.generals[0]
    target.hand = [dodge('yc3-a')]
    maybeXushengYicheng(s, user, target, slash('yc3-slash'))
    check('疑城：同阵营的【杀】不询问', !findPending(s, 'xusheng_yicheng'), queue(s))
}

// ── ③：破军（置牌上武将牌，回合结束归还）──────────────────
{
    const { s, xs } = setup(9104)
    const target = s.generals[3]
    s.turnSerial = 5
    target.hp = 2
    target.hand = [dodge('pj-1'), dodge('pj-2'), slash('pj-3')]
    target.equip[EquipSlot.WEAPON] = weapon('pj-w')
    maybeXushengPojun(s, xs, target, slash('pj-slash'))
    check('破军：使用【杀】指定目标后询问', !!findPending(s, 'xusheng_pojun'), queue(s))
    respondHead(s, { action: 'confirm' })
    check('破军：至多体力值张牌被置于武将牌上', (target.pojunCards ?? []).length === 2,
        (target.pojunCards ?? []).length)
    check('破军：被置的牌离开原区域',
        (target.pojunCards ?? []).some(c => c.id === 'pj-w') && target.equip[EquipSlot.WEAPON] === undefined,
        target.pojunCards?.map(c => c.id))
    returnPojunCards(s)
    check('破军：回合结束归还武将牌上的牌',
        (target.pojunCards ?? []).length === 0 && target.hand.some(c => c.id === 'pj-w'),
        target.hand.map(c => c.id))
}

finishChecks('徐盛·疑城/破军')
