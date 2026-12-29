/**
 * 乱斗池非族系第十四批·防御/团队保护主题（界蔡文姬 / 程昱 / 谋于禁）
 *
 * 攻略与权威文本依据：
 * - 界蔡文姬：悲歌“弃置一张牌”可取手牌或装备区；拥有【曲终】后所有悲歌判定的
 *   “其”与“伤害来源”互换（不只曲终那张【杀】）；AI 只在四种判定都利己时发动，
 *   残血不弃最后一张防御牌；断肠优先清空多牌击杀者，否则拆技能。
 * - 程昱：设伏牌名按团队处境选择（己方残血伏【杀】、敌方残血伏【闪】）；
 *   贲育弃牌反伤不把防御牌打空，只有能留牌或可击杀残血来源时才发动。
 * - 谋于禁：狭援不把最后两张手牌打空救队友；节钺交牌只交给队友并优先交低价值牌。
 */
import {
    BasicCardName, CardCategory, CardSuit, EquipmentCardName, ResponseType, TurnPhase,
} from 'sgsoffline-shared'
import { dealDamage, handleRespond } from '../../src/engine/game-actions'
import { pendingCtx } from '../../src/engine/pending-context'
import { respondSkillActivateConfirm } from '../../src/engine/ai-respond/skill-activate-confirm'
import { pickSkillOption } from '../../src/engine/ai-skill-option'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks } from '../harness'

console.log('[乱斗池非族系第十四批·防御/团队保护主题（界蔡文姬/程昱/谋于禁）]')

const equipCard = (id: string, name: EquipmentCardName, slot: 'weapon' | 'armor') => ({
    ...card(id, name, CardSuit.SPADE, 6, CardCategory.EQUIPMENT),
    equipSlot: slot,
}) as any

function teamState(seed: number) {
    const s = build(['caiwenji_jie', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], seed)
    s.turnSerial = seed
    s.roundSerial = 1
    s.pendingResponseQueue = []
    s.discard = []
    s.log = []
    return s
}

function findPending(s: any, skillId: string): any {
    return s.pendingResponseQueue.find((p: any) => pendingCtx(p).skillId === skillId)
}

// ── 曲终：持有时普通【杀】的悲歌也互换「其」与「伤害来源」──
{
    const s = teamState(9501)
    const owner = s.generals[3]
    const victim = s.generals[0] // 敌方
    const source = s.generals[4] // 己方队友
    owner.acquiredSkills = ['caiwenji_jie_qvzhong']
    owner.hand = [card('qz-own', BasicCardName.ATTACK, CardSuit.SPADE, 5)]
    victim.hp = victim.maxHp
    victim.hand = [
        card('qz-v1', BasicCardName.PEACH, CardSuit.CLUB, 2),
        card('qz-v2', BasicCardName.PEACH, CardSuit.CLUB, 3),
        card('qz-v3', BasicCardName.PEACH, CardSuit.CLUB, 4),
    ]
    source.hand = [card('qz-s1', BasicCardName.DODGE, CardSuit.HEART, 9)]
    s.deck = [card('qz-j', BasicCardName.DODGE, CardSuit.CLUB, 7)]
    dealDamage(s, source, victim, 1, 'slash-normal', { fromSlash: true })
    const ask = findPending(s, 'caiwenji_jie_beige')
    check('悲歌/曲终：持有曲终后普通【杀】的悲歌询问带互换标记',
        !!ask && pendingCtx(ask).caiwenji_jie_beige_qvzhong === true, ask ? pendingCtx(ask) : null)
    if (ask) {
        s.pendingResponseQueue = [ask]
        handleRespond(s, owner.playerId, { action: 'confirm' } as any)
        const pay = findPending(s, 'caiwenji_jie_beige_pay')
        if (pay) {
            s.pendingResponseQueue = [pay]
            handleRespond(s, owner.playerId, { cardIds: ['qz-own'] } as any)
        }
        const dis = findPending(s, 'caiwenji_jie_beige_discard')
        check('悲歌/曲终：互换后的梅花弃牌询问落到受伤角色身上',
            !!dis && (pendingCtx(dis).candidateCardIds ?? []).includes('qz-v1')
            && !(pendingCtx(dis).candidateCardIds ?? []).includes('qz-s1'),
            dis ? pendingCtx(dis) : s.pendingResponseQueue.map((p: any) => p.context?.skillId))
        if (dis) {
            s.pendingResponseQueue = [dis]
            handleRespond(s, victim.playerId, {
                cardIds: (pendingCtx(dis).candidateCardIds as string[]).slice(0, Number(pendingCtx(dis).count ?? 2)),
            } as any)
        }
    }
    check('悲歌/曲终：普通【杀】的♣ 互换后由受伤者弃两张、来源不掉牌',
        victim.hand.length === 1 && source.hand.length === 1,
        { victim: victim.hand.length, source: source.hand.length })
}

// ── 悲歌：弃牌代价允许装备区牌（旧实现 allowEquip:false，装备会白嫖判定）──
{
    const s = teamState(9502)
    const owner = s.generals[3]
    const victim = s.generals[4]
    const source = s.generals[0]
    owner.hand = []
    owner.equip.weapon = equipCard('bg-eq', EquipmentCardName.QINGGANG_SWORD, 'weapon')
    victim.hp = victim.maxHp - 1
    victim.hand = []
    s.deck = [card('bg2-j', BasicCardName.DODGE, CardSuit.HEART, 6)]
    dealDamage(s, source, victim, 1, 'slash-eq', { fromSlash: true })
    const ask = findPending(s, 'caiwenji_jie_beige')
    if (ask) {
        s.pendingResponseQueue = [ask]
        handleRespond(s, owner.playerId, { action: 'confirm' } as any)
    }
    const pay = findPending(s, 'caiwenji_jie_beige_pay')
    check('悲歌：仅装备区有牌时仍能支付代价，且候选包含装备牌',
        !!pay && (pendingCtx(pay).candidateCardIds ?? []).includes('bg-eq'),
        pay ? pendingCtx(pay) : s.pendingResponseQueue.map((p: any) => p.context?.skillId))
    if (pay) {
        s.pendingResponseQueue = [pay]
        handleRespond(s, owner.playerId, { cardIds: ['bg-eq'] } as any)
    }
    check('悲歌：弃置装备支付代价后装备移除，♥ 判定回复受伤角色体力',
        owner.equip.weapon === undefined && victim.hp === victim.maxHp - 1,
        { weapon: owner.equip.weapon?.id, hp: victim.hp })
}

// ── 悲歌：梅花要求伤害来源弃两张牌，也可以弃装备区牌 ──
{
    const s = teamState(9503)
    const owner = s.generals[3]
    const victim = s.generals[4]
    const source = s.generals[0] // 敌方伤害来源
    owner.hand = [card('bg3-own', BasicCardName.ATTACK, CardSuit.SPADE, 5)]
    victim.hp = victim.maxHp
    source.hand = []
    source.equip.armor = equipCard('bg3-eq', EquipmentCardName.EIGHT_TRIGRAMS, 'armor')
    s.deck = [card('bg3-j', BasicCardName.DODGE, CardSuit.CLUB, 7)]
    dealDamage(s, source, victim, 1, 'slash-club', { fromSlash: true })
    const ask = findPending(s, 'caiwenji_jie_beige')
    if (ask) {
        s.pendingResponseQueue = [ask]
        handleRespond(s, owner.playerId, { action: 'confirm' } as any)
    }
    const pay = findPending(s, 'caiwenji_jie_beige_pay')
    if (pay) {
        s.pendingResponseQueue = [pay]
        handleRespond(s, owner.playerId, { cardIds: ['bg3-own'] } as any)
    }
    const dis = findPending(s, 'caiwenji_jie_beige_discard')
    check('悲歌：梅花要求来源弃两张牌，装备区牌也在候选内',
        !!dis && (pendingCtx(dis).candidateCardIds ?? []).includes('bg3-eq'),
        dis ? pendingCtx(dis) : s.pendingResponseQueue.map((p: any) => p.context?.skillId))
    if (dis) {
        s.pendingResponseQueue = [dis]
        handleRespond(s, source.playerId, { cardIds: ['bg3-eq'] } as any)
    }
    check('悲歌：来源仅装备区有牌时仍须弃置该牌', source.equip.armor === undefined,
        source.equip.armor?.id)
}

// ── 悲歌 AI：未拥有曲终只救己方；拥有曲终后按互换后的受益方向判断 ──
{
    const s = teamState(9504)
    const owner = s.generals[3]
    const allyVictim = s.generals[4]
    const foeVictim = s.generals[0]
    const foeSource = s.generals[1]
    const allySource = s.generals[4]
    owner.hand = [card('bg4-own', BasicCardName.ATTACK, CardSuit.SPADE, 5)]
    const run = (victimIdx: number, sourceIdx: number, qvzhong: boolean) => {
        owner.acquiredSkills = qvzhong ? ['caiwenji_jie_qvzhong'] : []
        const payload: any = {}
        respondSkillActivateConfirm(s, owner.playerId, {
            skillId: 'caiwenji_jie_beige',
            caiwenji_jie_beige_victimIndex: victimIdx,
            caiwenji_jie_beige_sourceIndex: sourceIdx,
        } as any, 3, payload)
        return payload.action
    }
    check('悲歌 AI：己方受伤、敌方来源时发动',
        run(s.generals.indexOf(allyVictim), s.generals.indexOf(foeSource), false) === 'confirm')
    check('悲歌 AI：敌方受伤、己方来源且无曲终时不帮敌方判定',
        run(s.generals.indexOf(foeVictim), s.generals.indexOf(allySource), false) === 'decline')
    check('悲歌 AI：拥有曲终后，敌方受伤、己方来源时发动（判定结果全部利己）',
        run(s.generals.indexOf(foeVictim), s.generals.indexOf(allySource), true) === 'confirm')
}

// ── 断肠 AI：击杀者牌多优先清空所有牌，空城/牌少优先拆技能 ──
{
    const s = teamState(9505)
    const killer = s.generals[0]
    const opts = [
        { action: 'lose', label: '失去一个技能' },
        { action: 'discard', label: '弃置所有牌' },
    ]
    const pick = () => {
        const payload: any = {}
        respondSkillActivateConfirm(s, s.generals[3].playerId, {
            skillId: 'caiwenji_jie_duanchang_option',
            caiwenji_jie_duanchang_killerIndex: 0,
            options: opts,
        } as any, 3, payload)
        return payload.action
    }
    killer.hand = [
        card('dc-k1', BasicCardName.ATTACK, CardSuit.SPADE, 6),
        card('dc-k2', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    check('断肠 AI：击杀者手牌≥2 时选择令其弃置所有牌',
        pick() === 'discard', killer.hand.length)
    killer.hand = [card('dc-k3', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    check('断肠 AI：击杀者只有 1 张牌时改拆其技能',
        pick() === 'lose', killer.hand.length)
}

// ── 谋于禁·狭援 AI：不把最后两张手牌打空；手牌富余/血线健康才补甲 ──
{
    const s = build(['sunquan', 'huatuo', 'lvmeng_jie'], ['yujin_mou', 'zhangfei', 'machao'], 9506)
    const yj = s.generals[0]
    const ally = s.generals[1]
    const ctx = {
        skillId: 'yujin_mou_xiayuan',
        yujin_mou_xiayuan_targetIndex: 1,
        yujin_mou_xiayuan_armor: 2,
    }
    yj.hp = 1
    yj.hand = [
        card('xy-1', BasicCardName.ATTACK, CardSuit.SPADE, 5),
        card('xy-2', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    const low: any = {}
    respondSkillActivateConfirm(s, yj.playerId, ctx as any, 0, low)
    check('狭援 AI：残血且只有两张手牌时不弃光手牌救队友',
        low.action === 'decline', { action: low.action, hp: yj.hp, hand: yj.hand.length })
    yj.hand.push(card('xy-3', BasicCardName.PEACH, CardSuit.HEART, 3))
    const rich: any = {}
    respondSkillActivateConfirm(s, yj.playerId, ctx as any, 0, rich)
    check('狭援 AI：手牌有富余时发动，为队友补回护甲',
        rich.action === 'confirm', { action: rich.action, hand: yj.hand.length, ally: ally.hp })
}

// ── 谋于禁·狭援：确认后必须弹出人工选牌，弃哪两张由于禁本人决定（不按点数代选） ──
{
    const s = build(['sunquan', 'huatuo', 'lvmeng_jie'], ['yujin_mou', 'zhangfei', 'machao'], 9510)
    const yj = s.generals[0]
    const ally = s.generals[1]
    ally.armorPoints = 0
    yj.hand = [
        card('xy-c1', BasicCardName.ATTACK, CardSuit.SPADE, 1),
        card('xy-c2', BasicCardName.ATTACK, CardSuit.SPADE, 5),
        card('xy-c3', BasicCardName.PEACH, CardSuit.HEART, 9),
    ]
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 0,
        context: {
            skillId: 'yujin_mou_xiayuan', skillName: '狭援', description: '',
            yujin_mou_xiayuan_targetIndex: 1, yujin_mou_xiayuan_armor: 2,
        },
    }]
    const res = handleRespond(s, AI_PLAYER_ID, { action: 'confirm' } as any)
    const ask = s.pendingResponseQueue.find((p: any) =>
        pendingCtx(p).skillId === 'yujin_mou_xiayuan_cost')
    check('狭援：确认后弹出人工选牌，候选包含三张手牌且尚未自动弃牌',
        !(res && 'error' in res) && !!ask && ask.targetGeneralIndex === 0
        && (pendingCtx(ask).candidateCardIds ?? []).length === 3
        && yj.hand.length === 3 && ally.armorPoints === 0,
        { res, ask: ask ? pendingCtx(ask) : null, hand: yj.hand.map(c => c.id), armor: ally.armorPoints })
    if (ask) handleRespond(s, AI_PLAYER_ID, { cardIds: ['xy-c1', 'xy-c3'] } as any)
    check('狭援：按人工选择弃置两张手牌（不是自动取低点数），目标恢复护甲',
        ally.armorPoints === 2 && yj.hand.length === 1 && yj.hand[0].id === 'xy-c2'
        && s.discard.some(c => c.id === 'xy-c1') && s.discard.some(c => c.id === 'xy-c3')
        && !s.discard.some(c => c.id === 'xy-c2'),
        { armor: ally.armorPoints, hand: yj.hand.map(c => c.id), discard: s.discard.map(c => c.id) })
}

// ── 谋于禁·节钺交牌 AI：只交给队友，优先交保留价值最低的牌；于禁是敌人时拒绝 ──
{
    const s = build(['sunquan', 'huatuo', 'lvmeng_jie'], ['yujin_mou', 'zhangfei', 'machao'], 9507)
    const target = s.generals[1]
    target.hand = [
        card('jy-high', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('jy-low', BasicCardName.ATTACK, CardSuit.SPADE, 6),
    ]
    const opts = [
        { action: 'give:jy-high', label: '交给于禁桃' },
        { action: 'give:jy-low', label: '交给于禁杀' },
        { action: 'decline', label: '不交牌' },
    ]
    const toAlly = pickSkillOption(s, target as any, AI_PLAYER_ID, 'yujin_mou_jieyue_give',
        opts, { yujin_mou_jieyue_ownerIndex: 0 })
    check('节钺交牌 AI：于禁是队友时交牌，且优先交出低保留价值的牌',
        toAlly === 'give:jy-low', toAlly)
    const toFoe = pickSkillOption(s, target as any, AI_PLAYER_ID, 'yujin_mou_jieyue_give',
        opts, { yujin_mou_jieyue_ownerIndex: 3 })
    check('节钺交牌 AI：于禁是敌人时选择不交牌',
        toFoe === 'decline', toFoe)
}

// ── 程昱·设伏牌名 AI：己方残血先伏【杀】，敌方残血改伏【闪】 ──
{
    const s = build(['zhangfei', 'machao', 'lvmeng_jie'], ['chengyu', 'sunquan', 'huatuo'], 9508)
    const cy = s.generals[0]
    const opts = ['attack', 'dodge', 'peach', 'negate', 'duel', 'draw_two', 'steal', 'dismantle']
        .map(a => ({ action: a, label: a }))
    cy.hp = 2
    const defend = pickSkillOption(s, cy as any, AI_PLAYER_ID, 'chengyu_shefu', opts, {})
    check('设伏 AI：己方体力告急时优先伏【杀】保核',
        defend === 'attack', defend)
    cy.hp = 3
    s.generals[3].hp = 1
    const finish = pickSkillOption(s, cy as any, AI_PLAYER_ID, 'chengyu_shefu', opts, {})
    check('设伏 AI：敌方进入残血斩杀线时优先伏【闪】助己方强命',
        finish === 'dodge', finish)
}

// ── 程昱·贲育弃牌反伤 AI：不把防御牌打空，只有能留牌或可击杀残血来源时才发动 ──
{
    const s = build(['zhangfei', 'machao', 'lvmeng_jie'], ['chengyu', 'sunquan', 'huatuo'], 9509)
    const cy = s.generals[0]
    const src = s.generals[3]
    src.hp = 3
    cy.hand = [
        card('by-1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('by-2', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    const ctx = {
        skillId: 'chengyu_benyu_discard',
        chengyu_benyu_sourceIndex: 3,
        chengyu_benyu_attackerHandCount: 0,
    }
    const no: any = {}
    respondSkillActivateConfirm(s, cy.playerId, ctx as any, 0, no)
    check('贲育 AI：手牌需全部弃光且不能击杀来源时不发动反伤',
        no.action === 'decline', no.action)
    src.hp = 1
    const kill: any = {}
    respondSkillActivateConfirm(s, cy.playerId, ctx as any, 0, kill)
    check('贲育 AI：弃光手牌可击杀残血来源时发动反伤',
        kill.action === 'confirm', kill.action)
}

finishChecks('乱斗池非族系第十四批·防御/团队保护主题（界蔡文姬/程昱/谋于禁）')