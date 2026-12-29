/**
 * 延时拼点 + SP蒋干（纵横 / 对辩）。
 *
 * 覆盖：延时拼点不立刻比较、拼点牌移出游戏、公开时按点数比较、回合结束作废；
 * 纵横的观看 / 展示获得 / 按类别花色点数拆牌；对辩的每回合首次伤害询问、防止伤害、
 * 放弃后伤害恢复、公开结果后没赢失去体力、每回合只问一次。
 */
import { BasicCardName, CardSuit, ResponseType } from 'sgsoffline-shared'
import { handleRespond } from '../../src/engine/game-actions'
import { BRAWL_POOL_IDS, getGeneralById } from '../../src/engine/generals'
import { dealDamage } from '../../src/engine/game-actions/damage'
import { expireDelayedPindians, revealDelayedPindian } from '../../src/engine/game-actions/delayed-pindian'
import { startDelayedPindian } from '../../src/engine/game-actions/delayed-pindian-start'
import { maybeJiangganSpZongheng } from '../../src/engine/game-actions/jianggan-sp-zongheng'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { pendingCtx } from '../../src/engine/pending-context'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'

const dodge = (id: string, suit: CardSuit = CardSuit.CLUB, value = 2) =>
    card(id, BasicCardName.DODGE, suit, value)
const slash = (id: string, suit: CardSuit = CardSuit.SPADE, value = 13) =>
    card(id, BasicCardName.ATTACK, suit, value)

// ── ①：定义与池成员 ────────────────────────────────────────
{
    const def = getGeneralById('jianggan_sp')!
    check('SP蒋干：体力上限3、势力魏', def?.maxHp === 3 && def?.kingdom === 'wei', `${def?.maxHp}/${def?.kingdom}`)
    check('SP蒋干：两个技能', def?.skills.map(s => s.id).join(',') === 'jianggan_sp_zongheng,jianggan_sp_duibian',
        def?.skills.map(s => s.id))
    check('SP蒋干在乱斗池', BRAWL_POOL_IDS.includes('jianggan_sp'))
}

// ── ②：延时拼点核心（选完不比较、牌移出游戏、公开时才比较）──
{
    const s = build(['jianggan_sp', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 5101)
    const jg = s.generals[3]
    const foe = s.generals[0]
    s.turnSerial = 3
    jg.hand = [slash('dp1', CardSuit.SPADE, 13)]
    foe.hand = [dodge('dp2', CardSuit.CLUB, 9)]
    startDelayedPindian(s, jg, foe, 'test_delayed', '测试延时拼点')
    const pick1 = findPending(s, 'pindian')
    check('延时拼点：先由发起者选牌', pick1?.targetGeneralIndex === 3, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', cardIds: ['dp1'] } as any)
    handleRespond(s, AI_PLAYER_ID, { action: 'confirm', cardIds: ['dp2'] } as any)
    const list = s.delayedPindians ?? []
    check('延时拼点：选完只扣置，不公开结果',
        list.length === 1 && list[0].skillId === 'test_delayed'
        && list[0].initiatorCard.id === 'dp1' && list[0].opponentCard.id === 'dp2', list)
    check('延时拼点：拼点牌移出游戏（不在弃牌堆也不在手牌）',
        !s.discard.some(c => c.id === 'dp1' || c.id === 'dp2')
        && !jg.hand.some(c => c.id === 'dp1') && !foe.hand.some(c => c.id === 'dp2'),
        s.discard.map(c => c.id))
    const won = revealDelayedPindian(s, 'test_delayed', 0)
    check('延时拼点：公开时按点数比较（13 对 9 → 发起人赢）', won === true, won)
    check('延时拼点：公开后记录清空', (s.delayedPindians ?? []).length === 0, s.delayedPindians)
}
{
    // 回合结束仍未公开 → 拼点牌移回弃牌堆
    const s = build(['jianggan_sp', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 5102)
    const jg = s.generals[3]
    const foe = s.generals[0]
    jg.hand = [slash('ex1')]
    foe.hand = [dodge('ex2')]
    startDelayedPindian(s, jg, foe, 'test_delayed', '测试延时拼点')
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', cardIds: ['ex1'] } as any)
    handleRespond(s, AI_PLAYER_ID, { action: 'confirm', cardIds: ['ex2'] } as any)
    expireDelayedPindians(s)
    check('延时拼点：回合结束作废，拼点牌移回弃牌堆',
        (s.delayedPindians ?? []).length === 0
        && s.discard.some(c => c.id === 'ex1') && s.discard.some(c => c.id === 'ex2'),
        s.discard.map(c => c.id))
}

// ── ③：纵横（观看两名角色手牌 → 展示获得一张 → 拆另一人的牌）──
{
    const s = build(['jianggan_sp', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 5103)
    const jg = s.generals[3]
    s.activeGeneralIndex = 3
    s.turnSerial = 5
    s.generals[0].hand = [slash('zh-src', CardSuit.HEART, 5)]
    s.generals[1].hand = [
        dodge('zh-a', CardSuit.HEART, 8),   // 同花色
        slash('zh-b', CardSuit.CLUB, 7),    // 同类别（基本牌）
        dodge('zh-c', CardSuit.SPADE, 5),   // 同点数
        slash('zh-d', CardSuit.DIAMOND, 11), // 都不相同
    ]
    const otherBefore = s.generals[1].hand.length
    const fired = maybeJiangganSpZongheng(s, jg)
    check('纵横：准备阶段询问选两名角色', fired && !!findPending(s, 'jianggan_sp_zongheng'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [0, 1] } as any)
    check('纵横：选完两名角色后选择从谁手里拿牌', !!findPending(s, 'jianggan_sp_zongheng_gain'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [0] } as any)
    const gainAsk: any = s.pendingResponseQueue[0]
    check('纵横：选完角色后由蒋干本人挑要获得哪张手牌（不再随机拿）',
        gainAsk?.context?.skillId === 'jianggan_sp_zongheng_gain_card'
            && (gainAsk?.context?.candidateCardIds ?? []).includes('zh-src')
            && !jg.hand.some(c => c.id === 'zh-src'),
        { skill: gainAsk?.context?.skillId, hand: jg.hand.map(c => c.id) })
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['zh-src'] } as any)
    check('纵横：获得的牌进入蒋干手牌', jg.hand.some(c => c.id === 'zh-src'), jg.hand.map(c => c.id))
    // 弃置另一名角色哪张同类别 / 花色 / 点数的牌由蒋干本人依次选择（窗口允许空选）
    const discardCatAsk: any = s.pendingResponseQueue[0]
    check('纵横：获得后弹出弃置同类别手牌的窗口',
        discardCatAsk?.context?.skillId === 'jianggan_sp_zongheng_discard'
            && discardCatAsk?.context?.jianggan_sp_zongheng_attr === 'category'
            && (discardCatAsk?.context?.candidateCardIds ?? []).includes('zh-c'),
        discardCatAsk?.context ?? null)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['zh-c'] } as any)
    const discardSuitAsk: any = s.pendingResponseQueue[0]
    check('纵横：再弹出弃置同花色手牌的窗口',
        discardSuitAsk?.context?.skillId === 'jianggan_sp_zongheng_discard'
            && discardSuitAsk?.context?.jianggan_sp_zongheng_attr === 'suit'
            && (discardSuitAsk?.context?.candidateCardIds ?? []).includes('zh-a'),
        discardSuitAsk?.context ?? null)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['zh-a'] } as any)
    // 一项至多一张：同类别 / 同花色各弃一张，同点数牌已被处理，不自动弃其他牌
    check('纵横：另一名角色只被拆掉同类别/花色/点数的牌',
        s.generals[1].hand.length === otherBefore - 2
        && s.generals[1].hand.some(c => c.id === 'zh-b')
        && s.generals[1].hand.some(c => c.id === 'zh-d')
        && !s.generals[1].hand.some(c => ['zh-a', 'zh-c'].includes(c.id)),
        s.generals[1].hand.map(c => c.id))
    check('纵横：被拆的牌进入弃牌堆',
        ['zh-a', 'zh-c'].every(id => s.discard.some(c => c.id === id)),
        s.discard.map(c => c.id))
}

// ── ④：对辩（每回合首次受伤：延时拼点并防止伤害）──────────
{
    const s = build(['caocao', 'guojia', 'zhenji'], ['sunquan', 'jianggan_sp', 'huatuo'], 5104)
    const jg = s.generals[1]   // build(humanIds, aiIds)：generals[0..2] 是第二个参数的三个武将
    const atk = s.generals[3]
    s.turnSerial = 7
    jg.hand = [slash('db1', CardSuit.SPADE, 13)]
    atk.hand = [dodge('db2', CardSuit.CLUB, 9), dodge('db3', CardSuit.HEART, 2)]
    const hpBefore = jg.hp
    dealDamage(s, atk, jg, 1)
    const ask = findPending(s, 'jianggan_sp_duibian')
    check('对辩：每回合首次受伤时询问', !!ask, queue(s))
    check('对辩：询问期间不结算伤害', jg.hp === hpBefore, `${hpBefore} -> ${jg.hp}`)
    // 放弃 → 伤害恢复结算
    handleRespond(s, AI_PLAYER_ID, { action: 'decline' } as any)
    check('对辩：放弃后伤害照常结算', jg.hp === hpBefore - 1, `${hpBefore} -> ${jg.hp}`)
    check('对辩：每回合只问一次',
        !findPending(s, 'jianggan_sp_duibian') && (jg.hp === hpBefore - 1), queue(s))
    dealDamage(s, atk, jg, 1)
    check('对辩：同一回合第二次受伤不再询问', !findPending(s, 'jianggan_sp_duibian'), queue(s))
}
{
    // 确认发动：伤害被防止，双方进延时拼点；来源公开结果且赢了 → 蒋干失去1点体力
    const s = build(['caocao', 'guojia', 'zhenji'], ['sunquan', 'jianggan_sp', 'huatuo'], 5105)
    const jg = s.generals[1]   // build(humanIds, aiIds)：generals[0..2] 是第二个参数的三个武将
    const atk = s.generals[3]
    s.turnSerial = 9
    jg.hand = [slash('dv1', CardSuit.SPADE, 3)]
    atk.hand = [dodge('dv2', CardSuit.CLUB, 10), dodge('dv3', CardSuit.HEART, 6)]
    const hpBefore = jg.hp
    dealDamage(s, atk, jg, 1)
    handleRespond(s, AI_PLAYER_ID, { action: 'confirm' } as any)
    check('对辩：确认后伤害被防止', jg.hp === hpBefore, `${hpBefore} -> ${jg.hp}`)
    // 延时拼点：蒋干先选，来源后选
    const pick1 = findPending(s, 'pindian')
    check('对辩：进入延时拼点的选牌', pick1?.targetGeneralIndex === 1, queue(s))
    handleRespond(s, AI_PLAYER_ID, { action: 'confirm', cardIds: ['dv1'] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', cardIds: ['dv2'] } as any)
    check('对辩：拼点牌扣置、不公开', (s.delayedPindians ?? []).length === 1, s.delayedPindians)
    const revealAsk = findPending(s, 'jianggan_sp_duibian_reveal')
    check('对辩：来源可选择令其弃牌并公开结果', !!revealAsk && revealAsk.targetGeneralIndex === 3, queue(s))
    const atkHandBefore = atk.hand.length
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    const duibianPick = findPending(s, 'jianggan_sp_duibian_pick')
    check('对辩：弃来源哪张牌由蒋干自己选（不是引擎代选）',
        !!duibianPick && ((pendingCtx(duibianPick).candidateCardIds as string[]) ?? []).length === atkHandBefore,
        queue(s))
    const discardId = atk.hand[0]?.id
    handleRespond(s, AI_PLAYER_ID, { cardId: discardId } as any)
    check('对辩：公开前来源被弃置一张牌', atk.hand.length === atkHandBefore - 1, atk.hand.length)
    check('对辩：公开结果为来源赢（10 对 3）→ 蒋干失去1点体力',
        jg.hp === hpBefore - 1, `${hpBefore} -> ${jg.hp}`)
    check('对辩：公开后记录清空', (s.delayedPindians ?? []).length === 0, s.delayedPindians)
}

finishChecks('延时拼点 / SP蒋干')
