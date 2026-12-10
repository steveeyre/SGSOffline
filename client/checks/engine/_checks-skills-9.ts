/**
 * 志张角（众信 / 天启）检查：npm run check --workspace=client
 *
 * 众信是「用牌结算结束后，把此牌交给一名其他角色，并让其从本回合未选过的选项里选一项」，
 * 选项 ④强攻 会先记录基本牌名，再顺带结算其余选项，最后必须删掉强攻以外的一项。
 * 这里按引擎真实的询问顺序驱动队列。
 */
import { BasicCardName, CardCategory, CardSuit, ResponseType, TurnPhase } from 'sgsoffline-shared'
import { dealDamage, handleRespond, handleUseSkill, maybeZhongxin } from '../../src/engine/game-actions'
import { pendingCtx } from '../../src/engine/pending-context'
import { BRAWL_POOL_IDS } from '../../src/engine/generals'
import { aiRespond } from '../../src/engine/local-ai'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks } from '../harness'

console.log('[志张角：众信]')

const slash = (id: string, value = 7, suit = CardSuit.SPADE) =>
    card(id, BasicCardName.ATTACK, suit, value)

// ── 选项③：本回合受到的伤害+1 ───────────────────────
{
    const s: any = build(['zhangjiao_zhi', 'caocao'], ['sunquan', 'liubei'])
    s.turnSerial = 5
    const owner = s.generals[2]
    const victim = s.generals[0]
    const used = slash('u1')
    s.discard = [used]
    victim.hand = [slash('v1', 3), card('v2', BasicCardName.DODGE, CardSuit.HEART, 4)]

    maybeZhongxin(s, owner, used)
    const ask = findPending(s, 'zhangjiao_zhi_zhongxin')
    check('众信：用牌结算后询问交给谁', !!ask)
    check('众信：记录了此牌牌名', (owner.zhongxinNames ?? []).includes(BasicCardName.ATTACK),
        owner.zhongxinNames)

    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    check('众信：此牌离开弃牌堆交给对方',
        !s.discard.some((c: any) => c.id === 'u1') && victim.hand.some((c: any) => c.id === 'u1'))
    const optAsk = s.pendingResponseQueue[0]
    check('众信：由接收者选择一项', pendingCtx(optAsk).skillId === 'zhangjiao_zhi_zhongxin'
        && (pendingCtx(optAsk).options ?? []).length === 4, pendingCtx(optAsk).options)

    handleRespond(s, s.generals[0].playerId, { action: '3' } as any)
    check('众信③：标记本回合受伤+1', victim.zhongxinDamageTurn === 5, victim.zhongxinDamageTurn)
    const hpBefore = victim.hp
    dealDamage(s, s.generals[2], victim, 1)
    check('众信③：本次伤害实际为 2 点', victim.hp === hpBefore - 2,
        `${hpBefore} → ${victim.hp}`)
    check('众信：该选项本回合已选过', (owner.zhongxinChosenTurn ?? []).includes(3),
        owner.zhongxinChosenTurn)
}

// ── 选项②：张角获得对方手里记录牌名的牌 ─────────────
{
    const s: any = build(['zhangjiao_zhi', 'caocao'], ['sunquan', 'liubei'])
    const owner = s.generals[2]
    const victim = s.generals[3]
    const used = card('u2', BasicCardName.DODGE, CardSuit.HEART, 5)
    s.discard = [used]
    victim.hand = [slash('w1'), slash('w2'), card('w3', BasicCardName.PEACH, CardSuit.HEART, 3)]
    owner.zhongxinNames = [BasicCardName.ATTACK]

    maybeZhongxin(s, owner, used)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 3 } as any)
    const ownerHandBefore = owner.hand.length
    handleRespond(s, HUMAN_PLAYER_ID, { action: '2' } as any)
    // 记录牌名含【杀】与【闪】：对方手里两张【杀】和刚获得的【闪】都会被拿走
    check('众信②：获得所有记录牌名的手牌', owner.hand.length === ownerHandBefore + 3
        && !victim.hand.some((c: any) => c.name === BasicCardName.ATTACK
            || c.name === BasicCardName.DODGE),
        `owner+${owner.hand.length - ownerHandBefore}`)
    check('众信②：不碰其他牌名的牌',
        victim.hand.some((c: any) => c.id === 'w3'))
}

// ── 选项④强攻：记录牌名 → 顺带执行其余选项 → 删除一项 ─
{
    const s: any = build(['zhangjiao_zhi', 'caocao'], ['sunquan', 'liubei'])
    s.turnSerial = 2
    const owner = s.generals[2]
    const victim = s.generals[3]
    const used = card('u3', BasicCardName.DODGE, CardSuit.CLUB, 9)
    s.discard = [used]
    victim.hand = [slash('x1'), card('x2', BasicCardName.PEACH, CardSuit.HEART, 4)]

    maybeZhongxin(s, owner, used)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 3 } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: '4' } as any)
    const nameAsk = s.pendingResponseQueue[0]
    check('众信④：先选择要记录的基本牌名',
        pendingCtx(nameAsk).skillId === 'zhangjiao_zhi_zhongxin_name', pendingCtx(nameAsk).skillId)
    handleRespond(s, HUMAN_PLAYER_ID, { action: BasicCardName.PEACH } as any)
    check('众信④：基本牌名进入记录', (owner.zhongxinNames ?? []).includes(BasicCardName.PEACH),
        owner.zhongxinNames)
    check('众信④：顺带令其本回合受伤+1', victim.zhongxinDamageTurn === 2, victim.zhongxinDamageTurn)

    // 顺带结算①（交一张牌名不同的手牌）
    const giveAsk = s.pendingResponseQueue[0]
    check('众信④：顺带执行①交牌',
        pendingCtx(giveAsk).skillId === 'zhangjiao_zhi_zhongxin_pick', pendingCtx(giveAsk).skillId)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['x1'] } as any)
    check('众信④：①的牌交给张角', owner.hand.some((c: any) => c.id === 'x1'))

    const delAsk = s.pendingResponseQueue[0]
    check('众信④：结算完须删除一项',
        pendingCtx(delAsk).skillId === 'zhangjiao_zhi_zhongxin_remove', pendingCtx(delAsk).skillId)
    handleRespond(s, HUMAN_PLAYER_ID, { action: '1' } as any)
    check('众信④：选项①被删除', !(owner.zhongxinAvailable ?? []).includes(1),
        owner.zhongxinAvailable)
}

// ── 强攻在只剩两项时不可选 ──────────────────────────
{
    const s: any = build(['zhangjiao_zhi', 'caocao'], ['sunquan', 'liubei'])
    const owner = s.generals[2]
    owner.zhongxinAvailable = [3, 4]
    owner.zhongxinChosenTurn = []
    const used = card('u4', BasicCardName.DODGE, CardSuit.CLUB, 9)
    s.discard = [used]
    maybeZhongxin(s, owner, used)
    const ask = s.pendingResponseQueue[0]
    check('众信：只剩强攻与另一项时不再提供强攻',
        (pendingCtx(ask).zhangjiao_zhi_zhongxin_choices ?? []).every((o: number) => o !== 4),
        pendingCtx(ask).zhangjiao_zhi_zhongxin_choices)
}

console.log('[志张角：天启]')

// ── 天启：扣置本回合被使用过牌名的牌，受伤后取回 ────
{
    const s: any = build(['zhangjiao_zhi', 'caocao'], ['sunquan', 'liubei'])
    s.turnPhase = TurnPhase.ACTION
    const owner = s.generals[2]
    const target = s.generals[0]
    s.usedCardNamesThisTurn = [BasicCardName.ATTACK]
    owner.zhongxinNames = [BasicCardName.ATTACK]
    s.deck = Array.from({ length: 8 }, (_, i) =>
        card('dk' + i, BasicCardName.ATTACK, CardSuit.CLUB, (i % 9) + 1))
    target.hand = [slash('t1'), slash('t2'), card('t3', BasicCardName.DODGE, CardSuit.HEART, 2)]
    target.hp = 2
    target.maxHp = 4

    const res = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhangjiao_zhi_tianqi' } as any)
    check('天启：发动成功', !res, res)
    check('天启：选择一名角色', !!findPending(s, 'zhangjiao_zhi_tianqi'))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    check('天启：被使用过牌名的手牌置于武将牌上',
        (target.tianqiCards ?? []).length === 2 && target.hand.length === 1,
        `${(target.tianqiCards ?? []).length}/${target.hand.length}`)
    check('天启：因此放置了记录牌名的牌，可令其摸至体力上限',
        !!findPending(s, 'zhangjiao_zhi_tianqi_draw'))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('天启：手牌补至体力上限', target.hand.length === 4, target.hand.length)

    dealDamage(s, s.generals[1], target, 1)
    check('天启：受伤后武将牌上的牌回到手牌',
        (target.tianqiCards ?? []).length === 0 && target.hand.length === 6,
        `${(target.tianqiCards ?? []).length}/${target.hand.length}`)
}

// ── 天启：出牌阶段限一次 ────────────────────────────
{
    const s: any = build(['zhangjiao_zhi', 'caocao'], ['sunquan', 'liubei'])
    s.turnPhase = TurnPhase.ACTION
    s.generals[0].hand = [slash('y1')]
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhangjiao_zhi_tianqi' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    const again = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhangjiao_zhi_tianqi' } as any)
    check('天启：同一回合不能发动第二次', !!again && 'error' in again, again)
}

console.log('[志张角：AI 路径]')
{
    const s: any = build(['sunquan', 'liubei'], ['zhangjiao_zhi', 'caocao'])
    const owner = s.generals[0]
    owner.hand = [slash('a1'), slash('a2')]
    s.discard = [slash('a3')]
    maybeZhongxin(s, owner, s.discard[0])
    check('众信·AI：询问交给谁', !!findPending(s, 'zhangjiao_zhi_zhongxin'))
    aiRespond(s, AI_PLAYER_ID)
    const nextAsk = s.pendingResponseQueue[0]
    check('众信·AI：选敌人作为接收者，并由其选择选项',
        pendingCtx(nextAsk).skillId === 'zhangjiao_zhi_zhongxin'
        && nextAsk.targetGeneralIndex !== 0
        && (pendingCtx(nextAsk).options ?? []).length === 4,
        `${pendingCtx(nextAsk).skillId}@${nextAsk.targetGeneralIndex}`)
}

check('志张角在乱斗池', BRAWL_POOL_IDS.includes('zhangjiao_zhi'))

finishChecks('志张角检查')
