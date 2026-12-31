/**
 * 新武将检查：刘伶（酾醉/啸野）、袁涣（取书/厉名）、傅佥（破降/绝勇）、杨芷（怀霜/婉嫕）。
 */
import { BasicCardName, CardCategory, CardSuit, EquipmentCardName, EquipSlot, Faction, ResponseType, TrickCardName, TurnPhase } from 'sgsoffline-shared'
import { handleRespond, handleUseCard, handleUseSkill } from '../../src/engine/game-actions'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks, queue } from '../harness'
import { pendingCtx } from '../../src/engine/pending-context'
import { getHandLimit } from '../../src/engine/game-state'
import { getGeneralById } from '../../src/engine/generals'
import { discardCardsOf } from '../../src/engine/game-actions/base'
import { yuanhuanQushuBlocksBasic } from '../../src/engine/game-actions/legal-gates'
import {
    maybeLiulingXiaoyeEndPhase, maybeYangzhiHuaishuangEndPhase, maybeYangzhiWanyiTurnEnd,
    maybeYuanhuanQushuActionStart, maybeYuanhuanQushuDiscardBasics,
    maybeFuqianJueyongEndPhase, clearYangzhiWanyiAtTurnStart, tryYangzhiWanyiDodge,
} from '../../src/engine/game-actions/liuling-yuanhuan-fuqian-yangzhi-skills'

const findPending = (s: any, skillId: string, type?: ResponseType) =>
    s.pendingResponseQueue.find((p: any) => pendingCtx(p).skillId === skillId && (!type || p.type === type))

function prep(warm: string[], cool: string[], seed: number): any {
    const s: any = build(warm, cool, seed)
    s.pendingResponseQueue = []
    s.turnSerial = 2000 + seed
    s.actionPhaseSerial = 0
    s.turnPhase = TurnPhase.ACTION
    s.activePlayerFaction = Faction.WARM
    s.activeGeneralIndex = 3
    s.deck = Array.from({ length: 30 }, (_, i) => card(`nx-${seed}-${i}`, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    return s
}
const idxOf = (s: any, id: string) => s.generals.findIndex((g: any) => g.generalId === id)

console.log('[新增武将数据]')
{
    const ll = getGeneralById('liuling')!
    const yh = getGeneralById('yuanhuan')!
    const fq = getGeneralById('fuqian')!
    const yz = getGeneralById('yangzhi')!
    check('刘伶 3 体力且含酾醉/啸野', ll.maxHp === 3 && ll.skills.some(s => s.id === 'liuling_shizui') && ll.skills.some(s => s.id === 'liuling_xiaoye'))
    check('袁涣 4 体力且含取书/厉名', yh.maxHp === 4 && yh.skills.some(s => s.id === 'yuanhuan_qushu') && yh.skills.some(s => s.id === 'yuanhuan_liming'))
    check('傅佥 4 体力且含破降/绝勇', fq.maxHp === 4 && fq.skills.some(s => s.id === 'fuqian_pojiang') && fq.skills.some(s => s.id === 'fuqian_jueyong'))
    check('杨芷含怀霜/婉嫕', yz.skills.some(s => s.id === 'yangzhi_huaishuang') && yz.skills.some(s => s.id === 'yangzhi_wanyi'))
}

console.log('[刘伶·酾醉：弃同花色牌令牌无效并视为使用酒]')
{
    const s = prep(['liuling', 'sunquan', 'huatuo'], ['caocao', 'machao', 'guojia'], 9101)
    const ll = s.generals[idxOf(s, 'liuling')]
    const sq = s.generals[idxOf(s, 'sunquan')]
    s.activeGeneralIndex = s.generals.indexOf(sq)
    sq.hand = [card('ll-sl', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    ll.hand = [
        card('ll-drop', BasicCardName.DODGE, CardSuit.SPADE, 2),
        card('ll-left', BasicCardName.DODGE, CardSuit.HEART, 3),
    ]
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'll-sl', targetIndices: [s.generals.indexOf(ll)] } as any)
    check('酾醉：成为目标后弹出是否发动', !!findPending(s, 'liuling_shizui', ResponseType.SKILL_ACTIVATE_CONFIRM), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('酾醉：确认后进入选弃牌', !!findPending(s, 'liuling_shizui', ResponseType.SKILL_PICK_CARD), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['ll-drop'] } as any)
    check('酾醉：同花色 ⇒ 此牌对刘伶无效并取消结算',
        !ll.hand.some((c: any) => c.id === 'll-drop') && s.discard.some((c: any) => c.id === 'll-sl') && ll.hp === ll.maxHp,
        { hand: ll.hand.map((c: any) => c.id), discard: s.discard.map((c: any) => c.id), hp: ll.hp })
    check('酾醉：视为使用过【酒】并记入本回合',
        ll.liulingShizuiTurn === s.turnSerial && ll.liulingWineTurn === s.turnSerial,
        { turn: ll.liulingShizuiTurn, wine: ll.liulingWineTurn })
}

console.log('[刘伶·酾醉：♣牌令牌无效并获得原牌]')
{
    const s = prep(['liuling', 'sunquan', 'huatuo'], ['caocao', 'machao', 'guojia'], 9102)
    const ll = s.generals[idxOf(s, 'liuling')]
    const sq = s.generals[idxOf(s, 'sunquan')]
    s.activeGeneralIndex = s.generals.indexOf(sq)
    sq.hand = [card('ll-club-sl', BasicCardName.ATTACK, CardSuit.CLUB, 6)]
    ll.hand = [card('ll-club', BasicCardName.DODGE, CardSuit.CLUB, 5)]
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'll-club-sl', targetIndices: [s.generals.indexOf(ll)] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['ll-club'] } as any)
    check('酾醉：弃♣牌 ⇒ 无效并获得原牌',
        ll.hand.some((c: any) => c.id === 'll-club-sl') && !sq.hand.some((c: any) => c.id === 'll-club-sl'),
        { ll: ll.hand.map((c: any) => c.id), sq: sq.hand.map((c: any) => c.id) })
}

console.log('[刘伶·啸野：本回合使用过酒则回收本回合用过的杀/普通锦囊]')
{
    const s = prep(['liuling', 'sunquan', 'huatuo'], ['caocao', 'machao', 'guojia'], 9103)
    const ll = s.generals[idxOf(s, 'liuling')]
    const active = s.generals[idxOf(s, 'sunquan')]
    s.activeGeneralIndex = s.generals.indexOf(active)
    ll.liulingWineTurn = s.turnSerial
    s.usedCardNamesThisTurn = [String(TrickCardName.DISMANTLE), String(BasicCardName.DODGE)]
    s.generals[idxOf(s, 'caocao')].hand = [card('ll-c-target', BasicCardName.DODGE, CardSuit.HEART, 2)]
    check('啸野：结束阶段弹出选择本回合用过的牌',
        maybeLiulingXiaoyeEndPhase(s, active) && !!findPending(s, 'liuling_xiaoye', ResponseType.SKILL_ACTIVATE_CONFIRM),
        queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: `use:${TrickCardName.DISMANTLE}` } as any)
    check('啸野：需要目标的普通锦囊先选目标', !!findPending(s, 'liuling_xiaoye_target', ResponseType.SKILL_CHOOSE_TARGET), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: idxOf(s, 'caocao') } as any)
    check('啸野：视为使用过河拆桥并进入拆牌流程',
        s.log.some((l: any) => String(l.text ?? l).includes('啸野')),
        s.log.slice(-4).map((l: any) => l.text ?? l))
}

console.log('[袁涣·取书：弃牌堆获非基本牌并封基本牌，弃牌阶段结束使用本阶段弃置基本牌]')
{
    const s = prep(['yuanhuan', 'sunquan', 'huatuo'], ['caocao', 'machao', 'guojia'], 9104)
    const yh = s.generals[idxOf(s, 'yuanhuan')]
    s.activeGeneralIndex = s.generals.indexOf(yh)
    s.discard = [
        card('yh-trick', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK),
        card('yh-basic-discard', BasicCardName.PEACH, CardSuit.HEART, 2),
    ]
    check('取书：出牌阶段开始弹出选牌', maybeYuanhuanQushuActionStart(s, yh) && !!findPending(s, 'yuanhuan_qushu', ResponseType.SKILL_PICK_CARD), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['yh-trick'] } as any)
    check('取书：获得非基本牌', yh.hand.some((c: any) => c.id === 'yh-trick') && !s.discard.some((c: any) => c.id === 'yh-trick'))
    check('取书：本阶段不能用基本牌', yuanhuanQushuBlocksBasic(yh, card('yh-b', BasicCardName.DODGE, CardSuit.HEART, 2), s))
    yh.hp = 2
    yh.hand.push(card('yh-peach', BasicCardName.PEACH, CardSuit.HEART, 3))
    const discardedPeach = yh.hand.find((c: any) => c.id === 'yh-peach')
    discardCardsOf(s, yh, [discardedPeach])
    s.turnPhase = TurnPhase.DISCARD
    check('取书：弃牌阶段结束询问使用本阶段弃置基本牌',
        maybeYuanhuanQushuDiscardBasics(s, yh) && !!findPending(s, 'yuanhuan_qushu', ResponseType.SKILL_ACTIVATE_CONFIRM), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('取书：使用弃置的【桃】回复体力', yh.hp === 3, yh.hp)
}

console.log('[袁涣·厉名：使用锦囊后手牌上限-1并选择基本牌名豁免]')
{
    const s = prep(['yuanhuan', 'sunquan', 'huatuo'], ['caocao', 'machao', 'guojia'], 9105)
    const yh = s.generals[idxOf(s, 'yuanhuan')]
    s.activeGeneralIndex = s.generals.indexOf(yh)
    yh.hand = [card('yh-eq', EquipmentCardName.CROSSBOW, CardSuit.CLUB, 1, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON })]
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'yh-eq', targetIndices: [] } as any)
    check('厉名：使用装备后弹出二选一', !!findPending(s, 'yuanhuan_liming', ResponseType.SKILL_ACTIVATE_CONFIRM), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'basic:dodge' } as any)
    check('厉名：选择【闪】豁免后记录牌名', (yh.yuanhuanLimingExemptNames ?? []).includes(String(BasicCardName.DODGE)), { names: yh.yuanhuanLimingExemptNames, queue: queue(s) })
    yh.hand = [
        card('yh-h1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('yh-h2', BasicCardName.DODGE, CardSuit.SPADE, 3),
        card('yh-h3', BasicCardName.ATTACK, CardSuit.CLUB, 4),
    ]
    check('厉名：本回合手牌上限-1且【闪】不计入手牌上限', yh.yuanhuanLimingPenalty === 1 && getHandLimit(yh) === yh.hp + 1, { hp: yh.hp, limit: getHandLimit(yh), p: yh.yuanhuanLimingPenalty })
}

console.log('[傅佥·绝勇：唯一目标牌被取消并置于武将牌上，结束阶段依次结算]')
{
    const s = prep(['fuqian', 'sunquan', 'huatuo'], ['caocao', 'machao', 'guojia'], 9106)
    const fq = s.generals[idxOf(s, 'fuqian')]
    const sq = s.generals[idxOf(s, 'sunquan')]
    s.activeGeneralIndex = s.generals.indexOf(sq)
    sq.hand = [card('fq-sl', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    fq.hand = []
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'fq-sl', targetIndices: [s.generals.indexOf(fq)] } as any)
    check('绝勇：取消并置于武将牌上成为“绝”',
        !sq.hand.some((c: any) => c.id === 'fq-sl') && (fq.fuqianJueCards ?? []).length === 1 && fq.hp === fq.maxHp,
        { jue: fq.fuqianJueCards?.length, hp: fq.hp, queue: queue(s) })
    fq.fuqianJueCards![0].noRange = true
    maybeFuqianJueyongEndPhase(s, fq)
    check('绝勇：结束阶段依次结算“绝”并清空',
        (fq.fuqianJueCards ?? []).length === 0 && (s.discard.some((c: any) => c.id === 'fq-sl')),
        { jue: fq.fuqianJueCards?.length, hp: fq.hp, queue: queue(s), discard: s.discard.map((c: any) => c.id) })
}

console.log('[傅佥·破降：交牌摸三张、移去绝并失去体力]')
{
    const s = prep(['fuqian', 'sunquan', 'huatuo'], ['caocao', 'machao', 'guojia'], 9107)
    const fq = s.generals[idxOf(s, 'fuqian')]
    s.activeGeneralIndex = s.generals.indexOf(fq)
    fq.hand = [card('fq-give', BasicCardName.DODGE, CardSuit.HEART, 2)]
    fq.hp = 4
    const target = s.generals[idxOf(s, 'sunquan')]
    target.hand = []
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'fuqian_pojiang' } as any)
    check('破降：先选择一名其他角色', !!findPending(s, 'fuqian_pojiang_target', ResponseType.SKILL_CHOOSE_TARGET), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: s.generals.indexOf(target) } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['fq-give'] } as any)
    check('破降：交牌摸三张并失去 1 点体力',
        target.hand.some((c: any) => c.id === 'fq-give') && fq.hand.length === 3 && fq.hp === 3 && (fq.fuqianPojianDrawIds ?? []).length === 3,
        { target: target.hand.length, hand: fq.hand.length, hp: fq.hp })
}

console.log('[杨芷·怀霜：结束阶段获得桃并失去体力]')
{
    const s = prep(['yangzhi', 'sunquan', 'huatuo'], ['caocao', 'machao', 'guojia'], 9108)
    const yz = s.generals[idxOf(s, 'yangzhi')]
    s.activeGeneralIndex = s.generals.indexOf(yz)
    s.deck.unshift(card('yz-peach', BasicCardName.PEACH, CardSuit.HEART, 3))
    yz.hp = 3
    maybeYangzhiHuaishuangEndPhase(s, yz)
    check('怀霜：获得牌堆中的桃并失去 1 点体力',
        yz.hand.some((c: any) => c.id === 'yz-peach') && yz.hp === 2,
        { hp: yz.hp, hand: yz.hand.map((c: any) => c.id) })
}

console.log('[杨芷·婉嫕：展示手牌、队友代用闪、明置手牌减少摸牌、下回合开始清空]')
{
    const s = prep(['yangzhi', 'sunquan', 'huatuo'], ['caocao', 'machao', 'guojia'], 9109)
    const yz = s.generals[idxOf(s, 'yangzhi')]
    const sq = s.generals[idxOf(s, 'sunquan')]
    s.activeGeneralIndex = s.generals.indexOf(yz)
    yz.hand = [
        card('yz-rev', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('yz-keep', BasicCardName.DODGE, CardSuit.CLUB, 6),
    ]
    check('婉嫕：回合结束选择其他角色', maybeYangzhiWanyiTurnEnd(s, yz) && !!findPending(s, 'yangzhi_wanyi_target', ResponseType.SKILL_CHOOSE_TARGET), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: s.generals.indexOf(sq) } as any)
    check('婉嫕：展示所有手牌并标记目标', yz.yangzhiWanyiActive && yz.yangzhiWanyiTargetIndex === s.generals.indexOf(sq) && (yz.yangzhiRevealedCardIds ?? []).includes('yz-rev'), yz.yangzhiRevealedCardIds)
    s.activeGeneralIndex = s.generals.indexOf(s.generals[idxOf(s, 'caocao')])
    check('婉嫕：回合外目标可暗置杨芷明置的【闪】视为使用',
        tryYangzhiWanyiDodge(s, sq, 'yz-rev') && !yz.hand.some((c: any) => c.id === 'yz-rev'),
        { hand: yz.hand.map((c: any) => c.id), queue: queue(s) })
    check('婉嫕：明置手牌减少后弹出令手牌更少角色摸牌',
        !!findPending(s, 'yangzhi_wanyi_draw', ResponseType.SKILL_CHOOSE_TARGET), queue(s))
    clearYangzhiWanyiAtTurnStart(s, yz)
    check('婉嫕：下回合开始清空展示状态', !yz.yangzhiWanyiActive && (yz.yangzhiRevealedCardIds ?? []).length === 0)
}

console.log('[曹婴·伏间：准备阶段询问与旧结束阶段提示移除]')
{
    const cy = getGeneralById('caoying')!
    const fj = cy.skills.find(s => s.id === 'caoying_fujian')!
    check('伏间文本改为准备阶段观看一名其他角色 X 张手牌',
        fj.description === '准备阶段，你可以观看一名其他角色的X张手牌（X为你的体力值）。' && String(fj.type) !== 'locked',
        fj)
}

finishChecks('新武将刘伶/袁涣/傅佥/杨芷与曹婴伏间')
