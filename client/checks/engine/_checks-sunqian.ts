/**
 * 孙乾（谦雅 / 说盟）检查。
 *
 * 谦雅：成为【杀】或锦囊牌目标后，可将任意张牌（含装备）交给一名其他角色；
 *       每阶段限一次，交光手牌或交出的牌数 ≥ 体力值 → 可摸一张。
 * 说盟：每个阶段结束时，本阶段失去至少两张牌 → 可与一名角色拼点，
 *       赢 → 视为【无中生有】，没赢 → 其视为对你使用【过河拆桥】。
 */
import { BasicCardName, CardSuit, EquipmentCardName, TurnPhase } from 'sgsoffline-shared'
import { handleRespond, handleUseCard } from '../../src/engine/game-actions'
import { handleEndTurn } from '../../src/engine/turn-manager'
import { pendingCtx } from '../../src/engine/pending-context'
import { maybeShuomengPhaseEnd } from '../../src/engine/shuomeng'
import { getGeneralById } from '../../src/engine/generals'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'

console.log('[孙乾：谦雅 / 说盟]')

const slashOf = (id: string, value = 7) => card(id, BasicCardName.ATTACK, CardSuit.SPADE, value)
const dodgeOf = (id: string, value = 5) => card(id, BasicCardName.DODGE, CardSuit.HEART, value)

/** 孙乾坐 generals[3]、曹操坐 generals[0]；曹操手里有一张【杀】 */
function setup() {
    const s: any = build(['sunqian', 'liubei'], ['caocao', 'zhenji', 'guojia'])
    const sq = s.generals[3]
    const cc = s.generals[0]
    s.activeGeneralIndex = 0
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 7
    s.pendingResponseQueue = []
    s.attackUsedThisTurn = 0
    s.deck = Array.from({ length: 24 }, (_, i) => dodgeOf(`dk${i}`, (i % 9) + 1))
    // 座位 0 与座位 3 相距 2，曹操需要一把长武器才能杀到孙乾
    cc.equip.weapon = {
        ...card('cc-bow', EquipmentCardName.KYLIN_BOW, CardSuit.SPADE, 5),
        category: 'equipment', equipSlot: 'weapon', attackRange: 5,
    }
    cc.hand = [slashOf('cc-slash')]
    sq.hand = [dodgeOf('sq1', 5), dodgeOf('sq2', 9)]
    return { s, sq, cc }
}

/** 让曹操对孙乾出一张【杀】；先放弃闪（闪的询问排在谦雅前面），停在谦雅询问上 */
function slashSunqian(s: any): void {
    s.attackUsedThisTurn = 0
    s.activeGeneralIndex = 0
    s.generals[0].hand = [slashOf('cc-slash')]
    handleUseCard(s, AI_PLAYER_ID, { cardId: 'cc-slash', targetIndices: [3] } as any)
    const first = s.pendingResponseQueue[0]
    if (first && first.type === 'dodge') {
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    }
}

// ── ① 技能定义
{
    const def = getGeneralById('sunqian')!
    const qianya = def.skills.find(sk => sk.id === 'sunqian_qianya')!
    const shuomeng = def.skills.find(sk => sk.id === 'sunqian_shuomeng')!
    check('谦雅文本：【杀】或锦囊、任意张牌',
        qianya.description.includes('【杀】或锦囊牌') && qianya.description.includes('任意张牌'),
        qianya.description)
    check('说盟文本：每个阶段结束时、失去至少2张牌',
        shuomeng.description.includes('每个阶段结束时') && shuomeng.description.includes('至少2张牌'),
        shuomeng.description)
}

// ── ② 成为【杀】的目标后询问谦雅
{
    const { s } = setup()
    slashSunqian(s)
    check('成为【杀】的目标后询问谦雅', !!findPending(s, 'sunqian_qianya'), queue(s))
}

// ── ③ 任意张牌：装备区也能交出去
{
    const { s, sq } = setup()
    sq.equip.weapon = {
        ...card('sq-w', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6),
        category: 'equipment', equipSlot: 'weapon', attackRange: 2,
    }
    slashSunqian(s)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 1 } as any)
    const give = findPending(s, 'sunqian_qianya')
    check('交给阶段允许装备区（allowEquip）', !!give && pendingCtx(give).allowEquip === true, queue(s))
    const err: any = handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['sq-w'] } as any)
    check('装备区的牌可以交出去', !err, err)
    check('装备离手', sq.equip.weapon === undefined, !!sq.equip.weapon)
    check('接收方拿到这张装备', s.generals[1].hand.some((c: any) => c.id === 'sq-w'),
        s.generals[1].hand.map((c: any) => c.id))
    check('交出1张（未交光手牌、少于体力值）不询问摸牌',
        !findPending(s, 'sunqian_qianya_draw'), queue(s))
}

// ── ④ 交光手牌 → 每阶段限一次摸一张
{
    const { s, sq } = setup()
    sq.hand = [dodgeOf('sq1', 5)]
    slashSunqian(s)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 1 } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['sq1'] } as any)
    check('交光手牌后询问摸一张', !!findPending(s, 'sunqian_qianya_draw'), queue(s))
    const before = sq.hand.length
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('确认后摸一张', sq.hand.length === before + 1, `${before}→${sq.hand.length}`)

    // 同一阶段再触发一次：条件仍然满足，但每阶段限一次
    const { s: s2, sq: sq2 } = setup()
    sq2.hand = [dodgeOf('sq1', 5)]
    slashSunqian(s2)
    handleRespond(s2, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    handleRespond(s2, HUMAN_PLAYER_ID, { targetIndex: 1 } as any)
    handleRespond(s2, HUMAN_PLAYER_ID, { cardIds: ['sq1'] } as any)
    handleRespond(s2, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    sq2.hand = [dodgeOf('sq3', 4)]
    slashSunqian(s2)
    const again = findPending(s2, 'sunqian_qianya')
    if (again) {
        handleRespond(s2, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        handleRespond(s2, HUMAN_PLAYER_ID, { targetIndex: 1 } as any)
        handleRespond(s2, HUMAN_PLAYER_ID, { cardIds: ['sq3'] } as any)
    }
    check('同一阶段第二次交光手牌不再询问摸牌',
        !findPending(s2, 'sunqian_qianya_draw'), queue(s2))
}

// ── ⑤ 说盟：本阶段失去至少两张牌才询问
{
    const { s, sq } = setup()
    sq.hand = [dodgeOf('sq3', 4)]
    sq.shuomengPhaseIds = ['gone1', 'gone2', 'sq3']
    sq.shuomengSnapshotPhase = 'prev'
    const asked = maybeShuomengPhaseEnd(s, 'action')
    check('失去两张牌 → 询问说盟', asked && !!findPending(s, 'sunqian_shuomeng'), queue(s))
    check('说盟询问带阶段续接标签',
        pendingCtx(findPending(s, 'sunqian_shuomeng'))?.sunqian_shuomeng_resume === 'action',
        pendingCtx(findPending(s, 'sunqian_shuomeng'))?.sunqian_shuomeng_resume)
}
{
    const { s, sq } = setup()
    sq.hand = [dodgeOf('sq1', 5), dodgeOf('sq3', 4)]
    sq.shuomengPhaseIds = ['gone1', 'sq1', 'sq3']
    sq.shuomengSnapshotPhase = 'prev'
    const asked = maybeShuomengPhaseEnd(s, 'action')
    check('只失去一张牌 → 不询问说盟', !asked && !findPending(s, 'sunqian_shuomeng'), queue(s))
}

// ── ⑥ 说盟：拼点赢 → 视为【无中生有】
{
    const { s, sq } = setup()
    sq.hand = [card('big', BasicCardName.ATTACK, CardSuit.SPADE, 12)]
    s.generals[0].hand = [card('small', BasicCardName.DODGE, CardSuit.HEART, 2)]
    sq.shuomengPhaseIds = ['goneA', 'goneB', 'big']
    sq.shuomengSnapshotPhase = 'prev'
    maybeShuomengPhaseEnd(s, 'action')
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'big' } as any)
    handleRespond(s, AI_PLAYER_ID, { cardId: 'small' } as any)
    const wuzhong = findPending(s, 'sunqian_shuomeng_wuzhong')
    check('拼点赢 → 视为使用【无中生有】', !!wuzhong, queue(s))
    const before = sq.hand.length
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('【无中生有】摸牌', sq.hand.length >= before + 2, `${before}→${sq.hand.length}`)
    check('结算完回到出牌阶段结束流程（回合推进、队列清空）',
        s.pendingResponseQueue.length === 0
        && (s.turnPhase !== TurnPhase.ACTION || s.turnSerial !== 9),
        `${s.turnPhase}/${s.turnSerial}`)
}

// ── ⑦ 说盟：没赢 → 其视为对你使用【过河拆桥】
{
    const { s, sq } = setup()
    sq.hand = [card('low', BasicCardName.DODGE, CardSuit.HEART, 2), dodgeOf('sq-keep', 6)]
    s.generals[0].hand = [card('high', BasicCardName.DODGE, CardSuit.HEART, 13)]
    sq.hand[0].value = 1
    sq.shuomengPhaseIds = ['goneA', 'goneB', 'low']
    sq.shuomengSnapshotPhase = 'prev'
    maybeShuomengPhaseEnd(s, 'action')
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'low' } as any)
    handleRespond(s, AI_PLAYER_ID, { cardId: 'high' } as any)
    check('拼点没赢 → 拆牌的选牌询问',
        s.pendingResponseQueue.some((p: any) => p.type === 'trick_target_card_pick'), queue(s))
}

// ── ⑧ 真实流程：出牌阶段结束的检查点
{
    const s: any = build(['sunqian', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'])
    const sq = s.generals[3]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 21
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 12 }, (_, i) => dodgeOf(`dk${i}`, (i % 9) + 1))
    s.generals[0].hand = [dodgeOf('opp-hand', 3)] // 拼点目标要有手牌
    sq.hand = [dodgeOf('r1', 5), dodgeOf('r2', 6), dodgeOf('r3', 7)]
    // 上个阶段结束时的快照（阶段键要是上一个阶段）→ 本阶段这就是初始手牌
    s.turnPhase = TurnPhase.TURN_START
    maybeShuomengPhaseEnd(s, 'prep')
    s.turnPhase = TurnPhase.ACTION
    sq.hand = [dodgeOf('r3', 7)] // 本阶段用掉两张
    handleEndTurn(s, HUMAN_PLAYER_ID)
    const ask = findPending(s, 'sunqian_shuomeng')
    check('走真实出牌阶段结束时询问说盟（本阶段失去2张）', !!ask, queue(s))
    check('真实流程里的续接标签是 action',
        !!ask && pendingCtx(ask).sunqian_shuomeng_resume === 'action',
        ask ? pendingCtx(ask).sunqian_shuomeng_resume : null)
    if (ask) handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('放弃说盟后流程继续（队列清空）', s.pendingResponseQueue.length === 0, queue(s))
}

finishChecks('孙乾检查')
