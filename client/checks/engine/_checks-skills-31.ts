/**
 * 条款补断（第十四批 · 触发/主动型）：谋孟获【再砺】、阮瑀【妙弦】。
 *
 * 再砺：「每回合限一次，当本回合弃牌堆中【杀】的数量等于你的已损体力值时，
 *        你可将这些【杀】交给一名角色，然后『击虚』视为未发动过」
 * 妙弦：「①当你使用最后一张红色手牌时，你摸一张牌；②每回合限一次，
 *        你可以将你的最后一张黑色手牌当任意一种普通锦囊牌使用」
 *
 * 本批抓到一处顺序错：再砺原来在**弹询问之前**就写了 `zailiTurn` 并把 `jixuTurn` 清空。
 * 玩家点「取消」不选目标时，本回合这次机会已经用掉、【击虚】的额度也已经还回去，
 * 但【杀】一张都没交出去。已把记次与重置都推到真正交牌之后。
 */
import { BasicCardName, CardSuit, TurnPhase } from 'sgsoffline-shared'
import { handleRespond, handleUseSkill } from '../../src/engine/game-actions'
import { ZAILI } from '../../src/engine/game-actions/generals-shared'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { markCentralCard } from '../../src/engine/game-actions/base'
import { buildMatch as build, card, check, finishChecks } from '../harness'

const pendings = (s: any, skillId: string): number =>
    s.pendingResponseQueue.filter((p: any) => p.context?.skillId === skillId).length

console.log('[谋孟获·再砺：条件 / 放弃不消耗 / 交付后才行]')
{
    const s: any = build(['menghuo_mou', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'])
    const owner = s.generals[3]
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 3
    s.activeGeneralIndex = 3
    s.pendingResponseQueue = []
    s.discard = [card('zl-s1', BasicCardName.ATTACK, CardSuit.SPADE, 6)]
    s.discard.forEach((c: any) => markCentralCard(s, c))
    s.turnDiscardBaseline = []
    owner.hp = 1
    owner.maxHp = 2
    owner.zailiTurn = undefined
    owner.jixuTurn = s.turnSerial

    const r1: any = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: ZAILI } as any)
    check('再砺：弃牌堆【杀】数 = 已损体力 → 询问交牌目标',
        !('error' in (r1 ?? {})) && pendings(s, `${ZAILI}_target`) === 1,
        `res=${JSON.stringify(r1)} pending=${pendings(s, `${ZAILI}_target`)}`)

    check('再砺：只弹询问、还没记次，也还没把【击虚】还回去',
        owner.zailiTurn === undefined && owner.jixuTurn === s.turnSerial,
        `zailiTurn=${owner.zailiTurn} jixuTurn=${owner.jixuTurn} turnSerial=${s.turnSerial}`)

    handleRespond(s, HUMAN_PLAYER_ID, {} as any)
    check('再砺：点取消 → 询问撤掉、【杀】留在弃牌堆、本回合机会没用掉、【击虚】仍是已发动',
        pendings(s, `${ZAILI}_target`) === 0 && s.discard.some((c: any) => c.id === 'zl-s1')
        && owner.zailiTurn === undefined && owner.jixuTurn === s.turnSerial,
        `pending=${pendings(s, `${ZAILI}_target`)} zailiTurn=${owner.zailiTurn} jixuTurn=${owner.jixuTurn}`)

    const again: any = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: ZAILI } as any)
    check('再砺：取消之后还能重新发动（没用掉本回合那一次）',
        !('error' in (again ?? {})) && pendings(s, `${ZAILI}_target`) === 1,
        `res=${JSON.stringify(again)}`)

    const targetIdx = s.generals.indexOf(s.generals[1])
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: targetIdx } as any)
    check('再砺：交出【杀】之后才记次，并把【击虚】重置为未发动',
        s.generals[1].hand.some((c: any) => c.id === 'zl-s1')
        && !s.discard.some((c: any) => c.id === 'zl-s1')
        && owner.zailiTurn === s.turnSerial && owner.jixuTurn === undefined,
        `targetHand=${s.generals[1].hand.length} zailiTurn=${owner.zailiTurn} jixuTurn=${owner.jixuTurn}`)

    const r2: any = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: ZAILI } as any)
    check('再砺：同回合第二次被拒（每回合限一次）',
        !!r2 && 'error' in r2 && String(r2.error).includes('本回合已发动过'),
        `res=${JSON.stringify(r2)}`)
}

console.log('[阮瑀·妙弦②：每回合限一次]')
{
    const s: any = build(['ruanyu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'])
    const owner = s.generals[3]
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.pendingResponseQueue = []
    s.discard = []
    s.turnDiscardBaseline = []
    owner.hand = [card('mx-b1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    owner.skillsUsedThisTurn = []

    const r1: any = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'ruanyu_miaoxian', cardIds: ['mx-b1'] } as any)
    check('妙弦：最后一张黑色手牌 → 当普通锦囊使用，牌进弃牌堆并弹出锦囊选择',
        !('error' in (r1 ?? {})) && s.discard.some((c: any) => c.id === 'mx-b1')
        && owner.skillsUsedThisTurn.includes('ruanyu_miaoxian'),
        `res=${JSON.stringify(r1)} used=${JSON.stringify(owner.skillsUsedThisTurn)}`)

    owner.hand = [card('mx-b2', BasicCardName.ATTACK, CardSuit.CLUB, 8)]
    const r2: any = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'ruanyu_miaoxian', cardIds: ['mx-b2'] } as any)
    check('妙弦：同回合第二次被拒（每回合限一次，跨出牌阶段共享）',
        !!r2 && 'error' in r2 && String(r2.error).includes('本回合已使用过'),
        `res=${JSON.stringify(r2)}`)

    // 换回合：skillsUsedThisTurn 由引擎在回合开始时清空
    owner.skillsUsedThisTurn = []
    const r3: any = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'ruanyu_miaoxian', cardIds: ['mx-b2'] } as any)
    check('妙弦：换回合后可以再用',
        !('error' in (r3 ?? {})), `res=${JSON.stringify(r3)}`)
}

finishChecks('条款补断第十四批（再砺 / 妙弦）')