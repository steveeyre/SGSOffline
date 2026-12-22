/**
 * SP贾诩（完杀 / 帷幕 / 乱武）检查：npm run check --workspace=client
 *
 * 完杀是「改写别人手里的牌」，所以用最贴近真实结算的入口验证：
 * 直接压一条 DODGE / ATTACK_DUEL 待响应，再走 handleRespond。
 */
import { BasicCardName, CardCategory, CardSuit, EquipmentCardName, ResponseType, TrickCardName } from 'sgsoffline-shared'
import { BRAWL_POOL_IDS, getGeneralById } from '../../src/engine/generals'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { handleRespond, handleUseCard } from '../../src/engine/game-actions'
import { buildMatch as build, card, check, finishChecks } from '../harness'

const deckOf = (n: number, tag = 'wd') => Array.from({ length: n }, (_, i) =>
    card(`${tag}${i}`, BasicCardName.ATTACK, CardSuit.SPADE, (i % 9) + 1))

/** 贾诩坐暖方第一位（generals[3]）并处于自己的回合 */
const jxTurn = (seed: number) => {
    const s = build(['jiaxu_sp', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], seed)
    s.turnSerial = 1
    s.roundSerial = 1
    s.deck = deckOf(30)
    s.activeGeneralIndex = 3
    return s
}

const dodgePending = (attacker: number, target: number) => ({
    type: ResponseType.DODGE,
    targetGeneralIndex: target,
    context: {
        attackerGeneralIndex: attacker,
        requiredDodges: 1,
        dodgesReceived: 0,
        attackCard: card(`atk-${target}`, BasicCardName.ATTACK, CardSuit.SPADE, 7),
    },
})

const duelPending = (initiator: number, target: number) => ({
    type: ResponseType.ATTACK_DUEL,
    targetGeneralIndex: target,
    context: {
        initiatorGeneralIndex: initiator,
        duelTargetIndex: initiator,
        requiredAttacks: 1,
        attacksReceived: 0,
    },
})

console.log('[SP贾诩：池与定义]')
{
    check('乱斗池包含 SP贾诩', BRAWL_POOL_IDS.includes('jiaxu_sp'))
    const def = getGeneralById('jiaxu_sp')
    check('SP贾诩有完杀 / 帷幕 / 乱武',
        !!def && ['jiaxu_sp_wansha', 'jiaxu_sp_weimu', 'jiaxu_luanwu']
            .every(id => def.skills.some(s => s.id === id)),
        def?.skills.map(s => s.id).join(','))
    check('乱武沿用经典版技能 id（与贾诩共用结算）',
        !!def && def.skills.some(s => s.id === 'jiaxu_luanwu' && s.name === '乱武'))
}

console.log('[完杀：红色基本牌视为【杀】]')
{
    // 红色【闪】不能再当【闪】
    const s = jxTurn(9601)
    s.generals[0].hand = [card('ws-red-dodge', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s.pendingResponseQueue = [dodgePending(3, 0)] as any
    const r = handleRespond(s, AI_PLAYER_ID, { cardId: 'ws-red-dodge' } as any)
    check('完杀：其他角色的红色【闪】不能当【闪】',
        !!r && 'error' in r && r.error.includes('完杀'), r)

    // 黑色【闪】照常
    const s2 = jxTurn(9602)
    s2.generals[0].hand = [card('ws-black-dodge', BasicCardName.DODGE, CardSuit.SPADE, 2)]
    s2.pendingResponseQueue = [dodgePending(3, 0)] as any
    const r2 = handleRespond(s2, AI_PLAYER_ID, { cardId: 'ws-black-dodge' } as any)
    check('完杀：黑色【闪】不受影响', !r2 || !('error' in r2), r2)

    // 贾诩自己不受限
    const s3 = jxTurn(9603)
    s3.generals[3].hand = [card('ws-self-dodge', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s3.pendingResponseQueue = [dodgePending(0, 3)] as any
    const r3 = handleRespond(s3, HUMAN_PLAYER_ID, { cardId: 'ws-self-dodge' } as any)
    check('完杀：贾诩本人不受限制', !r3 || !('error' in r3), r3)

    // 濒死角色除外
    const s4 = jxTurn(9604)
    s4.generals[0].hp = 0
    s4.generals[0].hand = [card('ws-dying-dodge', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s4.pendingResponseQueue = [dodgePending(3, 0)] as any
    const r4 = handleRespond(s4, AI_PLAYER_ID, { cardId: 'ws-dying-dodge' } as any)
    check('完杀：濒死角色除外',
        !r4 || !('error' in r4) || !r4.error.includes('完杀'), r4)
}

console.log('[完杀：红色基本牌可当【杀】响应，贾诩摸两张]')
{
    const s = jxTurn(9605)
    const jx = s.generals[3]
    const cc = s.generals[0]
    cc.hand = [card('wd-peach', BasicCardName.PEACH, CardSuit.HEART, 3)]
    s.pendingResponseQueue = [duelPending(3, 0)] as any
    const before = jx.hand.length
    const r = handleRespond(s, AI_PLAYER_ID, { cardId: 'wd-peach' } as any)
    check('完杀：红色【桃】可当【杀】响应决斗', !r || !('error' in r), r)
    check('完杀：其他角色使用红色基本牌后贾诩摸两张',
        jx.hand.length === before + 2, `${before} -> ${jx.hand.length}`)
    check('完杀：日志记录摸两张',
        s.log.some(l => l.text.includes('完杀') && l.text.includes('摸两张')),
        s.log.slice(-3).map(l => l.text).join(' | '))
}

console.log('[帷幕：黑色锦囊牌无效 + 黑色非锦囊牌当【借刀杀人】]')
{
    const s = build(['jiaxu_sp', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 9606)
    s.turnSerial = 1
    s.deck = deckOf(30)
    s.activeGeneralIndex = 0
    s.generals[0].hand = [card('wm-dismantle', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK)]
    const r = handleUseCard(s, AI_PLAYER_ID, { cardId: 'wm-dismantle', targetIndices: [3] } as any)
    check('帷幕：黑色锦囊牌不能指定 SP贾诩',
        !!r && 'error' in r && r.error.includes('帷幕'), r)

    // 转【借刀杀人】：曹操持武器，令其杀郭嘉
    const s2 = build(['jiaxu_sp', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 9607)
    s2.turnSerial = 1
    s2.deck = deckOf(30)
    s2.activeGeneralIndex = 3
    s2.generals[0].equip.weapon = card('wm-weapon', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6,
        CardCategory.EQUIPMENT, { equipSlot: 'equip' })
    s2.generals[3].hand = [card('wm-black-basic', BasicCardName.ATTACK, CardSuit.SPADE, 5)]
    const r2 = handleUseCard(s2, HUMAN_PLAYER_ID,
        { cardId: 'wm-black-basic', targetIndices: [0, 1], extra: { weimu: true } } as any)
    check('帷幕：黑色手牌当【借刀杀人】使用', !r2 || !('error' in r2), r2)
    check('帷幕：日志记录【借刀杀人】',
        s2.log.some(l => l.text.includes('帷幕') && l.text.includes('借刀杀人')),
        s2.log.slice(-4).map(l => l.text).join(' | '))

    // 红色牌 / 锦囊牌不能走帷幕
    const s3 = build(['jiaxu_sp', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 9608)
    s3.turnSerial = 1
    s3.deck = deckOf(30)
    s3.activeGeneralIndex = 3
    s3.generals[3].hand = [card('wm-red-basic', BasicCardName.ATTACK, CardSuit.HEART, 5)]
    const r3 = handleUseCard(s3, HUMAN_PLAYER_ID,
        { cardId: 'wm-red-basic', targetIndices: [0, 1], extra: { weimu: true } } as any)
    check('帷幕：红色牌不能当【借刀杀人】', !!r3 && 'error' in r3, r3)
}

finishChecks('SP贾诩检查')
