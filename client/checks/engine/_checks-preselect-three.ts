/**
 * 「可直接发起」第三批：颂词（陈琳）、猝袭（神张辽）、天妒（谋郭嘉）。
 *
 * 口径：能提前选中目标和/或手牌，点一次确认就结算，不再被引擎追问第二次。
 * - 天妒（阳）：确认询问上带 2 张手牌前置（清单一度按通用口径只给 1 张，选 1 张确认会把
 *   弃两张的询问答坏），确认时一并提交两张 → 直接进锦囊面板；阴面确认即判定，不带前置。
 * - 猝袭：确认询问（选项就是确认键）带 1 张牌前置（手牌或装备区），确认时一并提交 →
 *   直接落到被猝袭者的二选一，不再弹 zhangliao_shen_cuxi_pay。
 * - 颂词：点技能后直接选目标（属「首问即选目标」一族）；目标是自己且手牌多于体力时
 *   并选两张要弃的手牌，确认后直接弃置，不再弹 chenlin_songci_discard。
 */
import {
    BasicCardName,
    CardCategory,
    CardSuit,
    EquipmentCardName,
    EquipSlot,
    ResponseType,
} from 'sgsoffline-shared'
import { buildMatch as build, card, check, finishChecks, queue } from '../harness'
import { handleRespond, handleUseSkill } from '../../src/engine/game-actions'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { toClientView } from '../../src/engine/game-state'
import { pendingCtx } from '../../src/engine/pending-context'
import { maybeGuojiaMouTiandu } from '../../src/engine/game-actions/guojia-mou-skills'
import { PRESELECT_USE_TARGET_SKILL_IDS } from '../../src/engine/activation-preselect'

const viewCtx = (s: any) => pendingCtx(toClientView(s, HUMAN_PLAYER_ID).pendingResponse)

console.log('[天妒（谋郭嘉）]')
{
    const s = build(['guojia_mou', 'sunquan', 'huatuo'], ['zhenji', 'caocao', 'guojia'])
    const me = s.generals[3]
    me.hand = [
        card('td-a', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('td-b', BasicCardName.ATTACK, CardSuit.CLUB, 8),
        card('td-c', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    me.tianduYang = true
    s.turnSerial = 1
    check('天妒（阳）：出牌阶段开始时挂出确认询问', maybeGuojiaMouTiandu(s, me) === true, queue(s))
    const ctx = viewCtx(s)
    check('天妒（阳）：确认询问要求先点 2 张手牌',
        ctx?.cardSelectOnActivate === true && ctx?.minCards === 2 && ctx?.maxCards === 2
        && ((ctx?.candidateCardIds as string[] | undefined) ?? []).length === 3,
        { minCards: ctx?.minCards, maxCards: ctx?.maxCards, cand: ctx?.candidateCardIds })
    const r = handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', cardIds: ['td-a', 'td-b'] } as never)
    check('天妒（阳）：确认时一并提交两张牌即结算（不再弹选牌询问）',
        !r && !!queue(s).find((q: string) => q === 'skill_qice_pick/guojia_mou_tiandu')
        && !queue(s).find((q: string) => q.startsWith('skill_pick_card')),
        queue(s))
    check('天妒（阳）：提交的两张手牌已弃置',
        me.hand.map((c) => c.id).join(',') === 'td-c'
        && s.discard.map((c) => c.id).sort().join(',') === 'td-a,td-b',
        { hand: me.hand.map((c) => c.id), discard: s.discard.map((c) => c.id) })
}
{
    const s = build(['guojia_mou', 'sunquan', 'huatuo'], ['zhenji', 'caocao', 'guojia'])
    const me = s.generals[3]
    me.tianduYang = false
    s.turnSerial = 1
    s.deck = [card('td-j', BasicCardName.ATTACK, CardSuit.SPADE, 9)]
    maybeGuojiaMouTiandu(s, me)
    const ctx = viewCtx(s)
    check('天妒（阴）：确认询问不带选牌前置',
        ctx?.skillId === 'guojia_mou_tiandu' && !ctx?.cardSelectOnActivate && !ctx?.targetSelectOnActivate,
        { cardSelectOnActivate: ctx?.cardSelectOnActivate })
    const r = handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as never)
    check('天妒（阴）：确认即判定并结算', !r && queue(s).length === 0, queue(s))
}

console.log('[猝袭（神张辽）]')
{
    const s = build(['zhangliao_shen', 'sunquan', 'huatuo'], ['zhenji', 'caocao', 'guojia'])
    const me = s.generals[3]
    const sword = card('cx-eq', EquipmentCardName.CROSSBOW, CardSuit.CLUB, 1, CardCategory.EQUIPMENT)
    me.hand = [card('cx-a', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    me.equip[EquipSlot.WEAPON] = sword
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 3,
        context: {
            skillId: 'zhangliao_shen_cuxi', skillName: '猝袭',
            options: [{ action: 'confirm', label: '发动【猝袭】' }, { action: 'decline', label: '不发动' }],
            zhangliao_shen_cuxi_targetIndex: 0,
        },
    } as never]
    const ctx = viewCtx(s)
    check('猝袭：确认询问要求先点 1 张牌，且候选含装备区的牌',
        ctx?.cardSelectOnActivate === true && ctx?.minCards === 1 && ctx?.maxCards === 1
        && (ctx?.optionCardCounts as Record<string, number> | undefined)?.confirm === 1
        && ((ctx?.candidateCardIds as string[] | undefined) ?? []).includes('cx-eq'),
        { cand: ctx?.candidateCardIds, optionCardCounts: ctx?.optionCardCounts })
    const r = handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', cardIds: ['cx-eq'] } as never)
    check('猝袭：确认时一并提交代价牌即落到对方二选一（不再弹自己的选牌询问）',
        !r && queue(s)[0] === 'skill_activate_confirm/zhangliao_shen_cuxi_choice'
        && !queue(s).find((q: string) => q.startsWith('skill_pick_card')),
        queue(s))
    check('猝袭：提交的装备区牌已进弃牌堆',
        !me.equip[EquipSlot.WEAPON] && s.discard.some((c) => c.id === 'cx-eq'),
        { equip: Object.keys(me.equip), discard: s.discard.map((c) => c.id) })
}
{
    const s = build(['zhangliao_shen', 'sunquan', 'huatuo'], ['zhenji', 'caocao', 'guojia'])
    const me = s.generals[3]
    me.hand = [
        card('cx-a', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('cx-b', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 3,
        context: {
            skillId: 'zhangliao_shen_cuxi', skillName: '猝袭',
            options: [{ action: 'confirm', label: '发动【猝袭】' }, { action: 'decline', label: '不发动' }],
            zhangliao_shen_cuxi_targetIndex: 0,
        },
    } as never]
    const r = handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', cardIds: ['cx-b'] } as never)
    check('猝袭：手牌作代价同样一步结算',
        !r && me.hand.map((c) => c.id).join(',') === 'cx-a'
        && queue(s)[0] === 'skill_activate_confirm/zhangliao_shen_cuxi_choice',
        { hand: me.hand.map((c) => c.id), queue: queue(s) })
}

console.log('[颂词（陈琳）]')
{
    check('颂词：列入「首问即选目标」一族（点技能后直接提示选目标）',
        PRESELECT_USE_TARGET_SKILL_IDS.has('chenlin_songci'))
    const s = build(['chenlin', 'sunquan', 'huatuo'], ['zhenji', 'caocao', 'guojia'])
    const me = s.generals[3]
    me.hp = 2
    me.maxHp = 3
    me.hand = [
        card('sc-a', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('sc-b', BasicCardName.ATTACK, CardSuit.CLUB, 8),
        card('sc-c', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    const r = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'chenlin_songci', targetIndices: [3], cardIds: ['sc-a', 'sc-b'],
    })
    check('颂词：目标选自己并预选两张牌，确认即弃置两张',
        !r && me.hand.map((c) => c.id).join(',') === 'sc-c'
        && s.discard.map((c) => c.id).sort().join(',') === 'sc-a,sc-b' && queue(s).length === 0,
        { hand: me.hand.map((c) => c.id), discard: s.discard.map((c) => c.id), queue: queue(s) })
}
{
    const s = build(['chenlin', 'sunquan', 'huatuo'], ['zhenji', 'caocao', 'guojia'])
    const target = s.generals[4]
    target.hp = 1
    target.maxHp = 3
    target.hand = [
        card('sc-x', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('sc-y', BasicCardName.ATTACK, CardSuit.CLUB, 8),
        card('sc-z', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    const r = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'chenlin_songci', targetIndices: [4] })
    check('颂词：目标为他人时仍由目标自己决定弃哪两张（不替对方作答）',
        !r && queue(s)[0] === 'skill_pick_card/chenlin_songci_discard' && target.hand.length === 3,
        queue(s))
}

finishChecks('可直接发起第三批（颂词 / 猝袭 / 天妒）')