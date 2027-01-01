/**
 * 谋刘璋（据土 / 仁善）、谋杨奉（逐波 / 挟势 / 歧抉）检查。
 *
 * 五个技能全部走手写接线：据土① / 逐波 是伤害拦截钩子（放弃时要把这次伤害原样结算回去），
 * 据土② / 挟势 挂在结束阶段，歧抉挂在濒死队列。这里逐条钉住「会不会问」「放弃后伤害有没有丢」
 * 「次数与条件是否按文本判」三类最容易写错的地方。
 */
import { BasicCardName, CardCategory, CardSuit, TrickCardName, TurnPhase } from 'sgsoffline-shared'
import { dealDamage, handleRespond, handleUseSkill } from '../../src/engine/game-actions'
import { maybeLiuzhangMouJutuEnd } from '../../src/engine/game-actions/liuzhang-mou-skills'
import { maybeYangfengMouXieshi } from '../../src/engine/game-actions/yangfeng-mou-skills'
import { pendingCtx } from '../../src/engine/pending-context'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { markCentralCard } from '../../src/engine/game-actions/base'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'

console.log('[谋刘璋：据土 / 仁善]')
{
    const s: any = build(['liuzhang_mou', 'sunquan'], ['caocao', 'guojia'], 1201)
    s.turnSerial = 11
    s.roundSerial = 1
    const lz = s.generals[2]
    const ally = s.generals[3]
    const foe = s.generals[0]

    // ── 据土①：手牌数＞体力值，弃一张红牌防止伤害 ──
    lz.hp = 3
    lz.hand = [
        card('jt-red', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('jt-black', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('jt-red2', BasicCardName.DODGE, CardSuit.DIAMOND, 9),
        card('jt-black2', BasicCardName.ATTACK, CardSuit.CLUB, 5),
    ]
    const hpBeforeJutu = lz.hp
    dealDamage(s, foe, lz, 1)
    const jtAsk = findPending(s, 'liuzhang_mou_jutu')
    check('据土①：手牌数大于体力值且受到伤害时询问', !!jtAsk, queue(s))
    check('据土①：询问交给受伤者自己', (jtAsk as any)?.targetGeneralIndex === 2,
        (jtAsk as any)?.targetGeneralIndex)
    check('据土①：伤害尚未结算', lz.hp === hpBeforeJutu, `${hpBeforeJutu}->${lz.hp}`)

    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    const jtPick = findPending(s, 'liuzhang_mou_jutu_pick')
    check('据土①：确认后只让挑红色牌', !!jtPick
        && ((pendingCtx(jtPick).candidateCardIds as string[]) ?? []).every((id) =>
            lz.hand.find((c: any) => c.id === id)?.suit === CardSuit.HEART
            || lz.hand.find((c: any) => c.id === id)?.suit === CardSuit.DIAMOND),
        JSON.stringify(pendingCtx(jtPick).candidateCardIds))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['jt-red'] } as any)
    check('据土①：弃红牌后伤害被防止、体力不变', lz.hp === hpBeforeJutu, `${hpBeforeJutu}->${lz.hp}`)
    check('据土①：弃掉的牌进了弃牌堆', s.discard.some((c: any) => c.id === 'jt-red'),
        s.discard.map((c: any) => c.id).join(','))

    // 放弃 → 伤害照原样结算（不能把这次伤害丢掉）
    s.pendingResponseQueue = []
    lz.hand = [
        card('jt-red3', BasicCardName.PEACH, CardSuit.HEART, 6),
        card('jt-black3', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('jt-red4', BasicCardName.DODGE, CardSuit.DIAMOND, 7),
        card('jt-black4', BasicCardName.ATTACK, CardSuit.CLUB, 8),
    ]
    const hpBeforeDecline = lz.hp
    dealDamage(s, foe, lz, 1)
    check('据土①：再次受到伤害仍会询问', !!findPending(s, 'liuzhang_mou_jutu'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('据土①：放弃后伤害正常结算', lz.hp === hpBeforeDecline - 1, `${hpBeforeDecline}->${lz.hp}`)

    // 手牌数不大于体力值 → 不询问
    s.pendingResponseQueue = []
    lz.hp = 3
    lz.hand = [card('jt-low', BasicCardName.ATTACK, CardSuit.SPADE, 3)]
    const hpBeforeNoAsk = lz.hp
    dealDamage(s, foe, lz, 1)
    check('据土①：手牌数不大于体力值时不询问', !findPending(s, 'liuzhang_mou_jutu')
        && lz.hp === hpBeforeNoAsk - 1, `${queue(s)} hp=${lz.hp}`)

    // ── 据土②：每回合结束时，未受伤且手牌数≤体力值 → 摸两张 ──
    s.pendingResponseQueue = []
    s.turnSerial = 12
    lz.hp = 3
    lz.hand = [card('jt-end', BasicCardName.ATTACK, CardSuit.SPADE, 4)]
    lz.damageTakenThisTurn = 0
    s.deck = [
        card('jt-d1', BasicCardName.ATTACK, CardSuit.HEART, 6),
        card('jt-d2', BasicCardName.DODGE, CardSuit.DIAMOND, 8),
    ]
    maybeLiuzhangMouJutuEnd(s)
    const jtDraw = findPending(s, 'liuzhang_mou_jutu_draw')
    check('据土②：回合结束时询问摸两张', !!jtDraw, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('据土②：确认后摸两张', lz.hand.length === 3, lz.hand.length)
    // 同一回合再调一次不再询问
    s.pendingResponseQueue = []
    maybeLiuzhangMouJutuEnd(s)
    check('据土②：同一回合只问一次', !findPending(s, 'liuzhang_mou_jutu_draw'), queue(s))
    // 本回合受过伤 → 不询问
    s.pendingResponseQueue = []
    s.turnSerial = 13
    lz.hand = []
    lz.damageTakenThisTurn = 1
    maybeLiuzhangMouJutuEnd(s)
    check('据土②：本回合受过伤则不询问', !findPending(s, 'liuzhang_mou_jutu_draw'), queue(s))

    // ── 仁善：交给手牌数不大于自己的其他角色一张牌，每回合 X 次（X＝体力值）──
    s.pendingResponseQueue = []
    s.turnSerial = 20
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 2
    lz.hp = 3
    lz.hand = [
        card('rs1', BasicCardName.ATTACK, CardSuit.SPADE, 6),
        card('rs2', BasicCardName.DODGE, CardSuit.HEART, 4),
    ]
    ally.hand = [card('rs-a1', BasicCardName.PEACH, CardSuit.HEART, 2)]
    const allyHandBefore = ally.hand.length
    const rsUse = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'liuzhang_mou_renshan', targetIndices: [3], cardIds: ['rs1'],
    } as any)
    check('仁善：合法目标可以交牌', !(rsUse as any)?.error, JSON.stringify(rsUse))
    check('仁善：牌到了目标手里', ally.hand.length === allyHandBefore + 1
        && ally.hand.some((c: any) => c.id === 'rs1'), ally.hand.map((c: any) => c.id).join(','))
    check('仁善：本回合次数 +1', lz.renshanCount === 1 && lz.renshanTurn === 20,
        `${lz.renshanCount}/${lz.renshanTurn}`)

    // 目标手牌比自己多 → 拒绝
    ally.hand = [
        card('rs-b1', BasicCardName.PEACH, CardSuit.HEART, 2),
        card('rs-b2', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('rs-b3', BasicCardName.PEACH, CardSuit.HEART, 4),
    ]
    const rsReject = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'liuzhang_mou_renshan', targetIndices: [3], cardIds: ['rs2'],
    } as any)
    check('仁善：目标手牌数大于自己时拒绝', !!(rsReject as any)?.error, JSON.stringify(rsReject))

    // 次数上限 X＝体力值：体力值降到 1 后，本回合已用 1 次即到顶
    lz.hp = 1
    lz.renshanCount = 1
    ally.hand = []
    const rsLimit = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'liuzhang_mou_renshan', targetIndices: [3], cardIds: ['rs2'],
    } as any)
    check('仁善：达到体力值次数后拒绝', !!(rsLimit as any)?.error, JSON.stringify(rsLimit))
}

console.log('[谋杨奉：逐波 / 挟势 / 歧抉]')
{
    const s: any = build(['yangfeng_mou', 'sunquan'], ['caocao', 'guojia'], 1202)
    s.turnSerial = 31
    s.roundSerial = 1
    const yf = s.generals[2]
    const ally = s.generals[3]
    const foe = s.generals[0]

    // ── 逐波：回合外造成伤害时询问 ──
    // 曹操在自己的出牌阶段内 → 不触发
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    const hpNoAsk = ally.hp
    dealDamage(s, foe, ally, 1)
    check('逐波：伤害来源在自己的出牌阶段内时不询问', !findPending(s, 'yangfeng_mou_zhuobo'),
        queue(s))
    check('逐波：该伤害照常结算', ally.hp === hpNoAsk - 1, `${hpNoAsk}->${ally.hp}`)

    // 换到杨奉的出牌阶段：曹操成了「回合外造成伤害」
    s.pendingResponseQueue = []
    s.turnSerial = 32
    s.activeGeneralIndex = 2
    const hpBeforeZb = ally.hp
    dealDamage(s, foe, ally, 1)
    const zbAsk = findPending(s, 'yangfeng_mou_zhuobo')
    check('逐波：回合外造成伤害时询问', !!zbAsk, queue(s))
    const zbOptions = ((pendingCtx(zbAsk).options as { action: string }[]) ?? []).map((o) => o.action)
    check('逐波：两个选项＋放弃', zbOptions.includes('zhuobo_draw')
        && zbOptions.includes('zhuobo_boost') && zbOptions.includes('decline'), zbOptions.join(','))
    check('逐波：询问期间伤害尚未结算', ally.hp === hpBeforeZb, `${hpBeforeZb}->${ally.hp}`)

    // 放弃 → 伤害照常
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('逐波：放弃后伤害正常结算', ally.hp === hpBeforeZb - 1, `${hpBeforeZb}->${ally.hp}`)

    // 加伤 → 失去 1 点体力，伤害 +1
    s.pendingResponseQueue = []
    s.turnSerial = 33
    const yfHpBefore = yf.hp
    const allyHpBefore = ally.hp
    dealDamage(s, foe, ally, 1)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'zhuobo_boost' } as any)
    check('逐波：加伤分支伤害 +1', ally.hp === allyHpBefore - 2, `${allyHpBefore}->${ally.hp}`)
    check('逐波：加伤分支自己失去 1 点体力', yf.hp === yfHpBefore - 1, `${yfHpBefore}->${yf.hp}`)

    // 每回合限一次：同回合第二次伤害不再询问
    s.pendingResponseQueue = []
    const hpThird = ally.hp
    dealDamage(s, foe, ally, 1)
    check('逐波：同一回合只问一次', !findPending(s, 'yangfeng_mou_zhuobo') && ally.hp === hpThird - 1,
        `${queue(s)} hp=${ally.hp}`)

    // ── 挟势：其他角色的结束阶段，手牌数与本回合开始时不同 ──
    s.pendingResponseQueue = []
    s.turnSerial = 40
    yf.hand = [
        card('xs1', BasicCardName.ATTACK, CardSuit.SPADE, 8),
        card('xs2', BasicCardName.DODGE, CardSuit.HEART, 5),
    ]
    yf.xieshiHandStart = 1
    yf.xieshiAskedTurn = undefined
    s.discard = [
        card('xs-discard-slash', BasicCardName.ATTACK, CardSuit.CLUB, 9),
        card('xs-discard-dodge', BasicCardName.DODGE, CardSuit.DIAMOND, 4),
    ]
    s.discard.forEach((c: any) => markCentralCard(s, c))
    s.turnDiscardBaseline = []
    maybeYangfengMouXieshi(s, foe)
    const xsAsk = findPending(s, 'yangfeng_mou_xieshi')
    check('挟势：其他角色结束阶段、手牌数变化时询问', !!xsAsk, queue(s))
    const xsActions = ((pendingCtx(xsAsk).options as { action: string }[]) ?? []).map((o) => o.action)
    check('挟势：候选只给「本回合进弃牌堆的牌」，【闪】不能当挟势用',
        xsActions.some((a) => a === 'use:xs-discard-slash')
        && !xsActions.some((a) => a === 'use:xs-discard-dodge'),
        xsActions.join(','))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'use:xs-discard-slash' } as any)
    check('挟势：选择当做使用的牌后再选一张自己的牌', !!findPending(s, 'yangfeng_mou_xieshi_cost'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['xs1'] } as any)
    const xsTargetAsk = findPending(s, 'yangfeng_mou_xieshi_target')
    check('挟势：需要目标的牌会再问目标', !!xsTargetAsk, queue(s))
    if (xsTargetAsk) {
        const tCands = pendingCtx(xsTargetAsk).candidateIndices ?? []
        check('挟势：目标候选来自合法目标且不含自己', tCands.length > 0 && !tCands.includes(2), tCands)
        handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: tCands[0] } as any)
        check('挟势：手牌变化数不小于目标时此牌不可被响应',
            s.log.some((l: any) => String(l.text ?? l).includes('挟势') && String(l.text ?? l).includes('不可被响应')),
            s.log.slice(-4))
    }

    // 手牌数没变 → 不问
    s.pendingResponseQueue = []
    s.turnSerial = 41
    yf.xieshiHandStart = yf.hand.length
    yf.xieshiAskedTurn = undefined
    maybeYangfengMouXieshi(s, foe)
    check('挟势：手牌数与本回合开始时相同则不询问', !findPending(s, 'yangfeng_mou_xieshi'), queue(s))

    // ── 歧抉：一名角色进入濒死 → 回复两点并摸两张，然后改写逐波 ──
    s.pendingResponseQueue = []
    s.turnSerial = 50
    ally.hp = 1
    ally.hand = []
    s.deck = [
        card('qj1', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('qj2', BasicCardName.ATTACK, CardSuit.HEART, 3),
    ]
    dealDamage(s, foe, ally, 2)
    // 逐波也是伤害拦截：先问逐波，放弃后伤害才落地、才可能进濒死
    const zbBeforeQj = findPending(s, 'yangfeng_mou_zhuobo')
    if (zbBeforeQj) handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    const qjAsk = findPending(s, 'yangfeng_mou_qijue')
    check('歧抉：一名角色进入濒死时询问', !!qjAsk, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('歧抉：回复两点体力并摸两张', ally.hp === 1 && ally.hand.length === 2,
        `hp=${ally.hp} hand=${ally.hand.length}`)
    check('歧抉：逐波改为「受到伤害时」', yf.zhuoboMode === 'taken', yf.zhuoboMode)
    check('歧抉：限定技记入已发动', (yf.usedLimitedSkills ?? []).includes('yangfeng_mou_qijue'),
        (yf.usedLimitedSkills ?? []).join(','))
    check('歧抉：救援结束后离开濒死', ally.hp > 0, ally.hp)
}

finishChecks('谋刘璋 / 谋杨奉检查')
