/**
 * 曹仁（佯北 / 阴锋）检查：npm run check --workspace=client
 *
 * 佯北：准备阶段与结束阶段翻面摸三张；对手可在被指定为唯一目标时弃光手牌拆掉它。
 * 阴锋：每回合首次造成伤害后压体力上限并挂标记，被标记者的伤害结算改为失去体力，
 * 直到曹仁下个回合开始。
 */
import { BasicCardName, CardSuit, ResponseType } from 'sgsoffline-shared'
import { handleRespond, handleUseCard } from '../../src/engine/game-actions'
import { dealDamage } from '../../src/engine/game-actions/damage'
import {
    clearCaorenYinfengMarks, maybeCaorenBangbeiEnd, maybeCaorenBangbeiPrep,
} from '../../src/engine/game-actions/caoren-skills'
import { getGeneralById, BRAWL_POOL_IDS } from '../../src/engine/generals'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'

console.log('[曹仁：佯北 / 阴锋]')

const deckOf = (n: number, tag = 'cr') => Array.from({ length: n }, (_, i) =>
    card(`${tag}${i}`, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 2))

// ── ①：定义与入池
{
    const def = getGeneralById('caoren')
    check('曹仁：体力上限 4', def?.maxHp === 4, def?.maxHp)
    check('曹仁：登记了佯北与阴锋',
        !!def?.skills.some(s => s.id === 'caoren_bangbei') && !!def?.skills.some(s => s.id === 'caoren_yinfeng'),
        def?.skills.map(s => s.id))
    check('曹仁：已进乱斗池', BRAWL_POOL_IDS.includes('caoren'))
}

// ── ②：准备阶段翻面摸三张
{
    const s: any = build(['caoren', 'liubei', 'sunquan'], ['zhenji', 'guojia', 'xiahoudun'])
    const cr = s.generals[3]
    s.deck = deckOf(20)
    s.turnSerial = 1
    cr.hand = []
    maybeCaorenBangbeiPrep(s, cr)
    check('佯北：准备阶段询问', !!findPending(s, 'caoren_bangbei'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('佯北：翻面', cr.flipped === true, cr.flipped)
    check('佯北：摸三张牌', cr.hand.length === 3, cr.hand.length)
}

// ── ③：结束阶段同样可以发动
{
    const s: any = build(['caoren', 'liubei', 'sunquan'], ['zhenji', 'guojia', 'xiahoudun'])
    const cr = s.generals[3]
    s.deck = deckOf(20)
    s.turnSerial = 2
    cr.hand = []
    maybeCaorenBangbeiEnd(s, cr)
    check('佯北：结束阶段询问', !!findPending(s, 'caoren_bangbei'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('佯北：结束阶段翻面并摸三张', cr.flipped === true && cr.hand.length === 3, {
        flipped: cr.flipped, hand: cr.hand.length,
    })
}

// ── ④：使用【杀】指定唯一目标后，目标可弃光手牌令佯北本回合失效
{
    const s: any = build(['caoren', 'liubei', 'sunquan'], ['zhenji', 'guojia', 'xiahoudun'])
    const cr = s.generals[3]
    const target = s.generals[4]
    s.deck = deckOf(20)
    s.turnSerial = 3
    cr.hand = [card('bb_slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    target.hand = [
        card('bb1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('bb2', BasicCardName.PEACH, CardSuit.DIAMOND, 3),
    ]
    const res: any = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'bb_slash', targetIndices: [4] } as any)
    check('佯北：使用【杀】被接受', !res?.error, res?.error)
    const ask = findPending(s, 'caoren_bangbei')
    check('佯北：唯一目标收到拆解询问', !!ask, queue(s))
    check('佯北：拆解询问排在出【闪】之前',
        s.pendingResponseQueue[0]?.context?.skillId === 'caoren_bangbei', queue(s))
    check('佯北：出【闪】询问仍在', s.pendingResponseQueue.some((p: any) => p.type === ResponseType.DODGE), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('佯北：目标弃光手牌', target.hand.length === 0, target.hand.length)
    check('佯北：曹仁本回合失效', cr.bangbeiDisabledTurn === 3, cr.bangbeiDisabledTurn)
    maybeCaorenBangbeiEnd(s, cr)
    check('佯北：失效后结束阶段不再询问', !findPending(s, 'caoren_bangbei'), queue(s))
}

// ── ⑤：阴锋压体力上限、挂标记，被标记者的伤害改为失去体力
{
    const s: any = build(['caoren', 'liubei', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'])
    const cr = s.generals[3]
    const gj = s.generals[0]
    const zj = s.generals[1]
    s.deck = deckOf(30)
    s.turnSerial = 5
    gj.maxHp = 4
    gj.hp = 4

    dealDamage(s, cr, gj, 1)
    check('阴锋：受伤角色掉 1 点体力', gj.hp === 3, gj.hp)
    check('阴锋：体力上限减至其体力值', gj.maxHp === 3, gj.maxHp)
    check('阴锋：挂上「伤害视为失去体力」', gj.yinfengOwnerIndex === 3, gj.yinfengOwnerIndex)
    // 这次伤害本身仍是伤害，清掉遗计等询问，只看后续
    s.pendingResponseQueue = []

    dealDamage(s, zj, gj, 1)
    check('阴锋：被标记者受到的伤害视为失去体力', gj.hp === 2, gj.hp)
    check('阴锋：失去体力不触发受伤类技能', !findPending(s, 'guojia_yiji'), queue(s))

    clearCaorenYinfengMarks(s, cr)
    check('阴锋：下个回合开始清除标记', gj.yinfengOwnerIndex === undefined, gj.yinfengOwnerIndex)
    s.pendingResponseQueue = []
    dealDamage(s, zj, gj, 1)
    check('阴锋：标记清除后恢复为正常伤害', gj.hp === 1, gj.hp)
    check('阴锋：正常伤害重新触发遗计', !!findPending(s, 'guojia_yiji'), queue(s))
}

// ── ⑥：每回合只有首次造成的伤害触发阴锋
{
    const s: any = build(['caoren', 'liubei', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'])
    const cr = s.generals[3]
    const gj = s.generals[0]
    const zj = s.generals[1]
    s.deck = deckOf(30)
    s.turnSerial = 9
    gj.maxHp = 4
    gj.hp = 4
    zj.maxHp = 4
    zj.hp = 4
    dealDamage(s, cr, gj, 1)
    check('阴锋：首次伤害压上限', gj.maxHp === 3, gj.maxHp)
    s.pendingResponseQueue = []
    dealDamage(s, cr, zj, 1)
    check('阴锋：同回合第二次伤害不压上限', zj.maxHp === 4, zj.maxHp)
    check('阴锋：同回合第二次伤害不挂标记', zj.yinfengOwnerIndex === undefined, zj.yinfengOwnerIndex)
}

finishChecks('曹仁·佯北/阴锋检查')
