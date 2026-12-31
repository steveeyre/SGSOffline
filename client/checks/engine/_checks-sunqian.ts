/**
 * 孙乾（平衡版 / 平衡扩展版）：谦雅 / 说盟检查。
 *
 * 谦雅：成为锦囊牌目标后，可将任意张手牌交给一名其他角色（只能交手牌，无摸牌项）。
 * 说盟：出牌阶段结束时，可与一名角色拼点；赢 → 视为使用【无中生有】，否则其视为对你使用【过河拆桥】。
 *
 * 界孙乾（乱斗版）的谦雅（杀或锦囊、若干张牌、每阶段限一次摸牌）与说盟（每阶段失去≥2）另有检查覆盖。
 */
import { BasicCardName, CardCategory, CardSuit, EquipmentCardName, TrickCardName, TurnPhase } from 'sgsoffline-shared'
import { handleRespond, handleUseCard, processAutoExecutePending } from '../../src/engine/game-actions'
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

/** 让曹操对孙乾使用一张延时锦囊（乐不思蜀），停在谦雅询问上 */
function trickSunqian(s: any): void {
    s.activeGeneralIndex = 0
    s.generals[0].hand = [card('cc-le', TrickCardName.OVERINDULGENCE, CardSuit.SPADE, 6,
        CardCategory.TRICK, { trickType: 'delayed' })]
    handleUseCard(s, AI_PLAYER_ID, { cardId: 'cc-le', targetIndices: [3] } as any)
}

// ── ① 技能定义
{
    const def = getGeneralById('sunqian')!
    const qianya = def.skills.find(sk => sk.id === 'sunqian_qianya')!
    const shuomeng = def.skills.find(sk => sk.id === 'sunqian_shuomeng')!
    check('谦雅文本：只对锦囊、任意张手牌',
        qianya.description.includes('锦囊牌的目标后')
        && !qianya.description.includes('【杀】')
        && qianya.description.includes('任意张手牌'),
        qianya.description)
    check('说盟文本：出牌阶段结束时、否则视为过河拆桥',
        shuomeng.description.includes('出牌阶段结束时')
        && shuomeng.description.includes('否则其视为对你使用一张【过河拆桥】'),
        shuomeng.description)
}

// ── ② 成为【杀】的目标后不询问谦雅
{
    const { s } = setup()
    slashSunqian(s)
    check('成为【杀】的目标后不询问谦雅', !findPending(s, 'sunqian_qianya'), queue(s))
}

// ── ③ 成为锦囊目标后询问谦雅；只能交手牌
{
    const { s, sq } = setup()
    sq.equip.weapon = {
        ...card('sq-w', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6),
        category: 'equipment', equipSlot: 'weapon', attackRange: 2,
    }
    trickSunqian(s)
    check('成为锦囊牌的目标后询问谦雅', !!findPending(s, 'sunqian_qianya'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 1 } as any)
    const give = findPending(s, 'sunqian_qianya')
    check('谦雅：只能交手牌（allowEquip=false）', !!give && pendingCtx(give).allowEquip === false, queue(s))
    const bad = handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['sq-w'] } as any)
    check('谦雅：装备区的牌不能交出',
        !!bad && 'error' in bad && sq.equip.weapon?.id === 'sq-w' && sq.hand.length === 2,
        `${JSON.stringify(bad)}/${sq.equip.weapon?.id}/${sq.hand.length}`)
    const ok = handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['sq1'] } as any)
    check('谦雅：手牌可以交出',
        !ok && sq.hand.length === 1 && s.generals[1].hand.some((c: any) => c.id === 'sq1'),
        `${JSON.stringify(ok)}/${sq.hand.map((c: any) => c.id)}`)
    check('谦雅：基础版没有摸牌项', !findPending(s, 'sunqian_qianya_draw'), queue(s))
}

// ── ④ 任意张手牌：允许交 0 张；交光手牌也不询问摸牌
{
    const { s, sq } = setup()
    trickSunqian(s)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 1 } as any)
    const zero = handleRespond(s, HUMAN_PLAYER_ID, { cardIds: [] } as any)
    check('谦雅：任意张手牌允许交 0 张',
        !zero && sq.hand.length === 2 && !findPending(s, 'sunqian_qianya'), `${JSON.stringify(zero)}/${sq.hand.length}`)
}
{
    const { s, sq } = setup()
    sq.hand = [dodgeOf('sq1', 5)]
    trickSunqian(s)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 1 } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['sq1'] } as any)
    check('交光手牌后不询问摸牌',
        !findPending(s, 'sunqian_qianya_draw') && sq.hand.length === 0, queue(s))
}

// ── ⑤ 说盟：出牌阶段结束即可询问，不要求失去牌
{
    const { s, sq } = setup()
    sq.hand = [dodgeOf('sq1', 5)]
    s.generals[0].hand = [dodgeOf('opp', 2)]
    const asked = maybeShuomengPhaseEnd(s, 'action')
    check('说盟：没有失去牌也能在出牌阶段结束时发动', asked && !!findPending(s, 'sunqian_shuomeng'), queue(s))
    check('说盟询问带阶段续接标签',
        pendingCtx(findPending(s, 'sunqian_shuomeng'))?.sunqian_shuomeng_resume === 'action',
        pendingCtx(findPending(s, 'sunqian_shuomeng'))?.sunqian_shuomeng_resume)
}
{
    const { s, sq } = setup()
    sq.hand = [dodgeOf('sq1', 5)]
    s.generals[0].hand = [dodgeOf('opp', 2)]
    const asked = maybeShuomengPhaseEnd(s, 'draw')
    check('说盟：非出牌阶段结束时不询问', !asked && !findPending(s, 'sunqian_shuomeng'), queue(s))
}

// ── ⑥ 说盟：拼点赢 → 视为【无中生有】
{
    const { s, sq } = setup()
    sq.hand = [card('big', BasicCardName.ATTACK, CardSuit.SPADE, 12)]
    s.generals[0].hand = [card('small', BasicCardName.DODGE, CardSuit.HEART, 2)]
    maybeShuomengPhaseEnd(s, 'action')
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'big' } as any)
    handleRespond(s, AI_PLAYER_ID, { cardId: 'small' } as any)
    const wuzhong = findPending(s, 'sunqian_shuomeng_wuzhong')
    check('说盟：拼点赢 → 视为使用【无中生有】', !!wuzhong, queue(s))
    // 无中生有指定自己时触发基础谦雅，先放弃；再由自动执行结算无中生有
    const qy = findPending(s, 'sunqian_qianya')
    if (qy) handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    const before = sq.hand.length
    processAutoExecutePending(s)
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
    maybeShuomengPhaseEnd(s, 'action')
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'low' } as any)
    handleRespond(s, AI_PLAYER_ID, { cardId: 'high' } as any)
    // 过河拆桥指定孙乾时也会触发基础谦雅；放弃后停在拆牌的选牌询问
    const qy = findPending(s, 'sunqian_qianya')
    if (qy) handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('说盟：拼点没赢 → 拆牌的选牌询问',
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
    sq.hand = [dodgeOf('r1', 5)]
    handleEndTurn(s, HUMAN_PLAYER_ID)
    const ask = findPending(s, 'sunqian_shuomeng')
    check('走真实出牌阶段结束时询问说盟（无需失去牌）', !!ask, queue(s))
    check('真实流程里的续接标签是 action',
        !!ask && pendingCtx(ask).sunqian_shuomeng_resume === 'action',
        ask ? pendingCtx(ask).sunqian_shuomeng_resume : null)
    if (ask) handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('放弃说盟后流程继续（队列清空）', s.pendingResponseQueue.length === 0, queue(s))
}

finishChecks('孙乾检查')
