/**
 * 谋马谡（呈策 / 心战）与谋黄月英（理贤 / 并才）检查。
 */
import {
    BasicCardName, CardCategory, CardSuit, Faction, ResponseType, TrickCardName, TrickType, TurnPhase,
} from 'sgsoffline-shared'
import { BRAWL_POOL_IDS, getGeneralById, getSkillDefById } from '../../src/engine/generals'
import { dealDamage, handleRespond, handleUseCard, negateWindowTimeout } from '../../src/engine/game-actions'
import { startNewRound } from '../../src/engine/turn-manager'
import { runTurnStart } from '../../src/engine/turn-start-phase'
import { runPhaseEndHooks } from '../../src/engine/game-actions/phase-end-hooks'
import { maybeHuangyueyingMouLixianPrep } from '../../src/engine/game-actions/lixian-prep'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'

console.log('[谋马谡：呈策 / 心战；谋黄月英：理贤 / 并才]')

const logText = (l: any) => String(l?.text ?? l)
const hasLog = (s: any, ...parts: string[]) => s.log.some((l: any) => parts.every((p) => logText(l).includes(p)))

function declineResponses(state: any): void {
    for (let guard = 0; guard < 10 && state.negateWindow; guard++) negateWindowTimeout(state)
    for (let guard = 0; guard < 40 && state.pendingResponseQueue.length > 0; guard++) {
        const p = state.pendingResponseQueue[0]
        if (p.type === ResponseType.DODGE || p.type === ResponseType.NEGATE) {
            const g = state.generals[p.targetGeneralIndex ?? 0]
            handleRespond(state, g?.playerId ?? HUMAN_PLAYER_ID, { action: 'decline' } as any)
            continue
        }
        break
    }
}

// ── 定义与文本 ──
{
    const ms = getGeneralById('masu_mou')!
    check('谋马谡 定义（蜀·3体力·男；呈策/心战）',
        !!ms && ms.name === '谋马谡' && ms.maxHp === 3 && ms.kingdom === 'shu' && ms.gender === 'male'
        && JSON.stringify(ms.skills.map((s) => s.name)) === JSON.stringify(['呈策', '心战'])
        && BRAWL_POOL_IDS.includes('masu_mou'),
        ms && { name: ms.name, maxHp: ms.maxHp, kingdom: ms.kingdom, skills: ms.skills.map((s) => s.name) })

    const hyy = getGeneralById('huangyueying_mou')!
    check('谋黄月英 定义（蜀·3体力·女；理贤/并才）',
        !!hyy && hyy.name === '谋黄月英' && hyy.maxHp === 3 && hyy.kingdom === 'shu' && hyy.gender === 'female'
        && JSON.stringify(hyy.skills.map((s) => s.name)) === JSON.stringify(['理贤', '并才'])
        && BRAWL_POOL_IDS.includes('huangyueying_mou'),
        hyy && { name: hyy.name, maxHp: hyy.maxHp, kingdom: hyy.kingdom, skills: hyy.skills.map((s) => s.name) })

    check('谋黄月英·并才 描述含三种牌名',
        !!getSkillDefById('huangyueying_mou_bingcai')?.description.includes('【顺手牵羊】；【过河拆桥】；【铁索连环】'),
        getSkillDefById('huangyueying_mou_bingcai')?.description)
}

function trick(id: string, name: TrickCardName, suit = CardSuit.SPADE, value = 6) {
    return card(id, name, suit, value, CardCategory.TRICK, { trickType: TrickType.INSTANT })
}

// ── 呈策：非伤害牌分支 ──
{
    const s = build(['masu_mou', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 3201)
    const owner = s.generals[3]
    const target = s.generals[4]
    owner.hand = [card('cc-h1', BasicCardName.PEACH, CardSuit.HEART, 3)]
    target.hand = []
    s.deck = [
        card('cc-t1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('cc-t2', BasicCardName.DODGE, CardSuit.DIAMOND, 2),
        card('cc-nd1', BasicCardName.PEACH, CardSuit.HEART, 4),
        card('cc-nd2', BasicCardName.DODGE, CardSuit.CLUB, 4),
        card('cc-nd3', BasicCardName.DODGE, CardSuit.SPADE, 4),
        card('cc-dm1', BasicCardName.ATTACK, CardSuit.SPADE, 5),
    ]
    s.roundSerial = 7
    startNewRound(s)
    const ask = findPending(s, 'masu_mou_chengce')
    check('呈策：每轮开始时可以发动', !!ask && ask.targetGeneralIndex === 3, ask?.context ?? queue(s))

    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    // 用一张手牌替换第一张
    const pick = findPending(s, 'masu_mou_chengce_pick')
    check('呈策：观看牌堆顶两张并可替换',
        !!pick && owner.mashuMouChengceTop?.length === 2
        && owner.mashuMouChengceTop[0].id === 'cc-t1',
        { top: owner.mashuMouChengceTop?.map((c) => c.id), pending: queue(s) })
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['cc-h1'] } as any)
    check('呈策：替换后手牌与牌堆顶交换',
        owner.mashuMouChengceTop?.[0]?.id === 'cc-h1' && owner.hand.some((c) => c.id === 'cc-t1'),
        { top: owner.mashuMouChengceTop?.map((c) => c.id), hand: owner.hand.map((c) => c.id) })
    // 第二张不替换
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)

    const chooseTarget = findPending(s, 'masu_mou_chengce_target')
    check('呈策：令其他角色选择一张获得',
        !!chooseTarget && s.deck[0]?.id === 'cc-h1' && s.deck[1]?.id === 'cc-t2',
        { pending: queue(s), deckTop: s.deck.slice(0, 2).map((c) => c.id) })
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [4] } as any)
    const choose = findPending(s, 'masu_mou_chengce_choose')
    check('呈策：目标获得选择的非伤害牌',
        !!choose && choose.targetGeneralIndex === 4,
        { pending: queue(s) })
    handleRespond(s, s.generals[4].playerId, { action: '0' } as any)
    check('呈策：目标获得所选牌，另一张未获得',
        target.hand.some((c) => c.id === 'cc-h1')
        && owner.hand.some((c) => c.id === 'cc-t1') && !s.deck.some((c) => c.id === 'cc-h1'),
        { targetHand: target.hand.map((c) => c.id), deckTop: s.deck[0]?.id, ownerHand: owner.hand.map((c) => c.id) })
    const gainedNonDamage = owner.hand.filter((c) => ['cc-t2', 'cc-nd1', 'cc-nd2', 'cc-nd3'].includes(c.id))
    check('呈策：获得非伤害牌分支获得三张非伤害牌',
        gainedNonDamage.length === 3 && gainedNonDamage.every((c) => !['attack', 'fire_slash', 'thunder_slash', 'ice_slash', 'assassinate'].includes(String(c.name))),
        owner.hand.map((c) => c.id))
    check('呈策：非伤害牌分支令目标获得心战',
        (target.tempSkills ?? []).includes('masu_mou_xinzhan') && target.mashuMouXinzhanRound === s.roundSerial,
        { temp: target.tempSkills, round: target.mashuMouXinzhanRound, cur: s.roundSerial })
    // 下一轮清理
    s.roundSerial = 8
    startNewRound(s)
    check('呈策：授予的心战在本轮结束后清除',
        !(target.tempSkills ?? []).includes('masu_mou_xinzhan'),
        { temp: target.tempSkills, queue: queue(s) })
}

// ── 呈策：伤害牌分支 ──
{
    const s = build(['masu_mou', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 3202)
    const owner = s.generals[3]
    const target = s.generals[4]
    owner.hand = []
    target.hand = [
        card('cc2-h1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('cc2-h2', BasicCardName.PEACH, CardSuit.DIAMOND, 3),
        card('cc2-h3', BasicCardName.DODGE, CardSuit.CLUB, 5),
        card('cc2-h4', BasicCardName.PEACH, CardSuit.SPADE, 7),
    ]
    s.deck = [
        card('cc2-t1', BasicCardName.ATTACK, CardSuit.SPADE, 8),
        card('cc2-t2', BasicCardName.DODGE, CardSuit.HEART, 9),
        card('cc2-dm1', BasicCardName.ATTACK, CardSuit.SPADE, 10),
        card('cc2-dm2', BasicCardName.FIRE_SLASH, CardSuit.HEART, 10),
        card('cc2-dm3', BasicCardName.ATTACK, CardSuit.CLUB, 10),
    ]
    s.roundSerial = 7
    startNewRound(s)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [4] } as any)
    handleRespond(s, s.generals[4].playerId, { action: '0' } as any)
    check('呈策：获得伤害牌分支获得三张伤害牌',
        ['cc2-dm1', 'cc2-dm2', 'cc2-dm3'].every((id) => owner.hand.some((c) => c.id === id))
        && target.hand.filter((c) => c.id.startsWith('cc2-dm')).length === 0,
        { ownerHand: owner.hand.map((c) => c.id), targetHand: target.hand.map((c) => c.id) })
    const marked = target.mashuMouSlashCardIds ?? []
    check('呈策：伤害牌分支令目标随机三张非伤害手牌视为杀',
        marked.length === 3 && marked.every((id) => target.hand.some((c) => c.id === id))
        && target.mashuMouSlashRound === s.roundSerial,
        { marked, round: target.mashuMouSlashRound })
}

// ── 心战：猜对（目标不响应【杀】） ──
{
    const s = build(['masu_mou', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 3203)
    const owner = s.generals[3]
    const target = s.generals[2]
    owner.hand = [card('xz-atk', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    target.hand = [
        card('xz-t1', BasicCardName.PEACH, CardSuit.HEART, 4),
        card('xz-t2', BasicCardName.DODGE, CardSuit.DIAMOND, 5),
    ]
    s.turnSerial = 41
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'xz-atk', targetIndices: [2] } as any)
    const ask = findPending(s, 'masu_mou_xinzhan')
    const opts = ((ask?.context as any)?.options ?? []).map((o: any) => o.action)
    check('心战：每回合首次杀或首次唯一目标普通锦囊触发', !!ask, queue(s))
    check('心战：猜测此牌是否会被响应',
        opts.includes('guess_yes') && opts.includes('guess_no') && opts.includes('decline'), opts)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'guess_no' } as any)
    const gain = findPending(s, 'masu_mou_xinzhan_gain')
    check('心战：猜对观看目标手牌并获得一张',
        !!gain && (gain.context as any).watchHandCards?.length === 2,
        { pending: queue(s), hand: owner.hand.map((c) => c.id) })
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['xz-t1'] } as any)
    check('心战：猜对后获得目标一张手牌',
        owner.hand.some((c) => c.id === 'xz-t1') && target.hand.some((c) => c.id === 'xz-t2')
        && !target.hand.some((c) => c.id === 'xz-t1'),
        { ownerHand: owner.hand.map((c) => c.id), targetHand: target.hand.map((c) => c.id) })
}

// ── 心战：猜错（目标不响应但猜会响应） ──
{
    const s = build(['masu_mou', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 3204)
    const owner = s.generals[3]
    const target = s.generals[2]
    owner.hand = [card('xz2-atk', BasicCardName.ATTACK, CardSuit.SPADE, 8)]
    target.hand = []
    target.hp = 3
    s.turnSerial = 42
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'xz2-atk', targetIndices: [2] } as any)
    check('心战：猜错时先有猜测询问', !!findPending(s, 'masu_mou_xinzhan'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'guess_yes' } as any)
    check('心战：猜错目标视为使用决斗',
        hasLog(s, '心战', '决斗', '谋马谡'),
        { hp: owner.hp, log: s.log.filter((l: any) => logText(l).includes('心战') || logText(l).includes('决斗')).map(logText), queue: queue(s) })
}

// ── 心战：每回合首次限制 ──
{
    const s = build(['masu_mou', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 3205)
    const owner = s.generals[3]
    const target = s.generals[2]
    owner.hand = [
        card('xz3-a1', BasicCardName.ATTACK, CardSuit.SPADE, 8),
        card('xz3-a2', BasicCardName.ATTACK, CardSuit.SPADE, 9),
        card('xz3-d1', BasicCardName.ATTACK, CardSuit.CLUB, 10),
        card('xz3-d2', BasicCardName.ATTACK, CardSuit.HEART, 10),
    ]
    target.hand = []
    target.hp = 4
    s.turnSerial = 43
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'xz3-a1', targetIndices: [2] } as any)
    check('心战：首次杀触发询问', !!findPending(s, 'masu_mou_xinzhan'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'xz3-a2', targetIndices: [2] } as any)
    check('心战：同回合第二次杀不重复触发',
        !findPending(s, 'masu_mou_xinzhan'),
        { queue: queue(s) })
}

// ── 理贤：受伤后发动并当【无中生有】使用 ──
{
    const s = build(['huangyueying_mou', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 3301)
    const owner = s.generals[3]
    const attacker = s.generals[0]
    owner.hand = [card('lx-core', BasicCardName.PEACH, CardSuit.HEART, 5)]
    s.deck = [
        card('lx-d1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('lx-d2', BasicCardName.DODGE, CardSuit.DIAMOND, 3),
    ]
    s.turnSerial = 51
    dealDamage(s, attacker, owner, 1)
    const ask = findPending(s, 'huangyueying_mou_lixian')
    check('理贤：受到伤害后可以发动', !!ask, { queue: queue(s), hp: owner.hp })
    handleRespond(s, HUMAN_PLAYER_ID, { action: `use_${String(TrickCardName.DRAW_TWO)}` } as any)
    const pick = findPending(s, 'huangyueying_mou_lixian_pick')
    check('理贤：选择一张牌当无中生有使用', !!pick, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['lx-core'] } as any)
    negateWindowTimeout(s)
    check('理贤：将一张牌当无中生有使用',
        owner.hand.length === 2 && s.discard.some((c) => c.id === 'lx-core')
        && (owner.huangyueyingMouLixianUsedNames ?? []).includes(String(TrickCardName.DRAW_TWO))
        && hasLog(s, '理贤', '无中生有'),
        { hand: owner.hand.map((c) => c.id), discard: s.discard.map((c) => c.id), used: owner.huangyueyingMouLixianUsedNames, queue: queue(s) })
}

// ── 理贤：三种牌名与结束阶段 ──
{
    const s = build(['huangyueying_mou', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 3302)
    const owner = s.generals[3]
    s.activeGeneralIndex = 3
    owner.hand = [card('lx2-core', BasicCardName.DODGE, CardSuit.HEART, 6)]
    s.deck = [
        card('lx2-d1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('lx2-d2', BasicCardName.PEACH, CardSuit.DIAMOND, 3),
    ]
    owner.huangyueyingMouLixianUsedNames = [
        TrickCardName.STEAL, TrickCardName.DISMANTLE,
    ]
    s.turnSerial = 52
    // 先用一次理贤补满三种牌名
    dealDamage(s, s.generals[0], owner, 1)
    check('理贤：第二种牌名后可再次由受伤询问', !!findPending(s, 'huangyueying_mou_lixian'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: `use_${String(TrickCardName.DRAW_TWO)}` } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['lx2-core'] } as any)
    negateWindowTimeout(s)
    check('理贤：以此法使用三种不同牌名',
        new Set(owner.huangyueyingMouLixianUsedNames ?? []).size === 3,
        { used: owner.huangyueyingMouLixianUsedNames, queue: queue(s) })
    owner.huangyueyingMouLixianEndTurn = undefined
    s.pendingResponseQueue = []
    owner.hand = [card('lx2-end', BasicCardName.DODGE, CardSuit.DIAMOND, 7)]
    runPhaseEndHooks(s)
    const ask = findPending(s, 'huangyueying_mou_lixian')
    check('理贤：结束阶段发动', !!ask, { queue: queue(s) })
}

// ── 并才：第一张基本牌重铸与额外结算 ──
{
    const s = build(['huangyueying_mou', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 3303)
    const owner = s.generals[3]
    const target = s.generals[2]
    owner.hand = [
        card('bc-a1', BasicCardName.ATTACK, CardSuit.SPADE, 8),
        card('bc-r1', BasicCardName.ATTACK, CardSuit.CLUB, 9),
    ]
    target.hand = []
    target.hp = 4
    s.turnSerial = 61
    s.deck = [card('bc-draw1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'bc-a1', targetIndices: [2] } as any)
    const ask = findPending(s, 'huangyueying_mou_bingcai')
    check('并才：每回合第一张基本牌被使用时触发', !!ask, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    const pick = findPending(s, 'huangyueying_mou_bingcai_pick')
    check('并才：可以重铸一张牌', !!pick, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['bc-r1'] } as any)
    declineResponses(s)
    check('并才：重铸后摸一张牌',
        s.discard.some((c) => c.id === 'bc-r1') && owner.hand.some((c) => c.id === 'bc-draw1'),
        { hand: owner.hand.map((c) => c.id), discard: s.discard.map((c) => c.id), deck: s.deck.map((c) => c.id), pending: queue(s), log: s.log.map(logText) })
    check('并才：两张牌同类才有额外结算', target.hp === 2 && hasLog(s, '再结算一次'),
        { hp: target.hp, log: s.log.filter((l: any) => logText(l).includes('并才')).map(logText) })
    check('并才：第一张基本牌再结算一次',
        hasLog(s, '【并才】', '再结算一次'),
        s.log.filter((l: any) => logText(l).includes('并才')).map(logText))
    // 再次使用基本牌不应重复触发（同回合仅第一张）
    owner.hand.push(card('bc-a2', BasicCardName.ATTACK, CardSuit.SPADE, 10))
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'bc-a2', targetIndices: [2] } as any)
    check('并才：同回合第二张基本牌不再触发',
        !findPending(s, 'huangyueying_mou_bingcai'), queue(s))
}

// ── 并才：重铸锦囊为理贤添加牌名 ──
{
    const s = build(['huangyueying_mou', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 3304)
    const owner = s.generals[3]
    const target = s.generals[2]
    owner.hand = [
        card('bc2-a1', BasicCardName.ATTACK, CardSuit.SPADE, 8),
        trick('bc2-t1', TrickCardName.DISMANTLE, CardSuit.HEART, 4),
    ]
    target.hand = []
    target.hp = 4
    s.turnSerial = 62
    s.deck = [card('bc2-draw1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'bc2-a1', targetIndices: [2] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['bc2-t1'] } as any)
    const addAsk = findPending(s, 'huangyueying_mou_lixian_add')
    check('并才：重铸锦囊为理贤添加牌名', !!addAsk, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: String(TrickCardName.STEAL) } as any)
    check('并才：重铸锦囊后为理贤添加对应牌名',
        (owner.huangyueyingMouLixianNames ?? []).includes(TrickCardName.STEAL),
        owner.huangyueyingMouLixianNames)
}

// ── 并才：三种牌名齐后准备阶段发动理贤 ──
{
    const s = build(['huangyueying_mou', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 3305)
    const owner = s.generals[3]
    owner.huangyueyingMouLixianNames = [
        TrickCardName.STEAL, TrickCardName.DISMANTLE, TrickCardName.IRON_CHAIN,
    ]
    owner.hand = [card('bc3-h1', BasicCardName.DODGE, CardSuit.HEART, 3)]
    s.activeGeneralIndex = 3
    s.turnSerial = 63
    s.turnPhase = TurnPhase.TURN_START
    maybeHuangyueyingMouLixianPrep(s, owner)
    check('并才：三种牌名齐后准备阶段发动理贤',
        !!findPending(s, 'huangyueying_mou_lixian'), queue(s))
    // 顺带验证回合开始链路的接入
    s.pendingResponseQueue = []
    owner.huangyueyingMouLixianPrepTurn = undefined
    s.generals.forEach((g) => {
        g.hand = g === owner ? [card('bc3-h2', BasicCardName.DODGE, CardSuit.HEART, 3)] : []
        g.alive = true
        g.hp = g.maxHp
    })
    runTurnStart(s)
    check('并才：准备阶段理贤经回合开始链路可询问',
        !!findPending(s, 'huangyueying_mou_lixian'), queue(s))
}

console.log('[统率三军：首轮不触发每轮结束钩子]')
{
    const s = build(['zhaoyun_shan', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 3306)
    s.roundState = { roundNumber: 0, firstMover: Faction.WARM, currentActionStep: 0 }
    s.roundSerial = 3
    s.pendingResponseQueue = []
    startNewRound(s)
    check('首轮开始不误触发镇胆的“每轮结束”',
        !findPending(s, 'zhaoyun_shan_zhendan_draw') && s.roundState.roundNumber === 1,
        { roundNumber: s.roundState.roundNumber, queue: queue(s) })
    startNewRound(s)
    check('第二轮开始前正常触发镇胆',
        !!findPending(s, 'zhaoyun_shan_zhendan_draw') && s.roundState.roundNumber === 2,
        { roundNumber: s.roundState.roundNumber, queue: queue(s) })
}

finishChecks('谋马谡 / 谋黄月英检查')