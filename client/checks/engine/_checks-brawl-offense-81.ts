/**
 * 第一百零三批：神貂蝉【神魅/迷朦】、界孙鲁班【谮毁/骄矜】、卫瓘【忠允】、徐馨【育贤/愍善】攻略专用运行期 AI。
 */
import { BasicCardName, CardCategory, CardSuit, EquipSlot, Faction, TurnPhase } from 'sgsoffline-shared'
import { respondChooseTarget, respondSkillActivateConfirm, respondSkillPickCard } from '../../src/engine/ai-respond-branches'
import { maybeWeiguanZhongyun } from '../../src/engine/game-actions/zu-zhuge-misc-skills'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks } from '../harness'

console.log('[第一百零三批：神貂蝉 / 界孙鲁班 / 卫瓘 / 徐馨]')

function prep(seed: number, aiIds = ['diaochan_shen', 'sunluban_jie', 'xuxin']) {
    const s = build(['caocao', 'guojia', 'machao'], aiIds, seed)
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = seed
    s.roundSerial = 1
    s.pendingResponseQueue = []
    s.discard = []
    s.deck = []
    for (const g of s.generals) {
        g.hp = g.maxHp; g.hand = []; g.erCards = []; g.judgeZone = []
        g.equip = {} as any
        g.skillsUsedThisTurn = []
    }
    return s
}
const atk = (id: string, v = 7, suit = CardSuit.SPADE) => card(id, BasicCardName.ATTACK, suit, v)
const dodge = (id: string, v = 2, suit = CardSuit.HEART) => card(id, BasicCardName.DODGE, suit, v)
const equip = (id: string, name: any, slot: any) =>
    card(id, name, CardSuit.SPADE, 5, CardCategory.EQUIPMENT, { equipSlot: slot })

// 神貂蝉：神魅/迷朦决策
{
    const s = prep(143001)
    const p0: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'diaochan_shen_shenmei_confirm', diaochan_shen_shenmei_active: 3,
        options: [{ action: 'confirm', label: '发动' }, { action: 'decline', label: '不发动' }],
    } as any, 0, p0)
    check('神魅确认 AI：敌方出牌阶段开始时发动叠迷朦', p0.action === 'confirm', p0)

    const p1: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'diaochan_shen_shenmei_confirm', diaochan_shen_shenmei_active: 1,
        options: [{ action: 'confirm', label: '发动' }, { action: 'decline', label: '不发动' }],
    } as any, 0, p1)
    check('神魅确认 AI：队友出牌阶段不浪费每轮一次', p1.action === 'decline', p1)

    s.generals[0].hand = [
        atk('dc-h', 2, CardSuit.HEART), atk('dc-s', 3, CardSuit.SPADE), atk('dc-d', 4, CardSuit.DIAMOND),
    ]
    const p2: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'diaochan_shen_shenmei_my_pick', count: 3, candidateCardIds: ['dc-h', 'dc-s', 'dc-d'],
    } as any, 0, p2)
    check('神魅弃牌 AI：保留♥/♠条件并多弃低价值牌凑数量优势',
        Array.isArray(p2.cardIds) && p2.cardIds.length === 2
        && (p2.cardIds.includes('dc-h') || p2.cardIds.includes('dc-s')), p2)

    s.generals[3].hand = [atk('dh-1'), atk('dh-2'), atk('dh-3')]
    const p3: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'diaochan_shen_shenmei_his_pick', count: 3, candidateCardIds: ['dh-1', 'dh-2', 'dh-3'],
        diaochan_shen_shenmei_owner: 0, diaochan_shen_shenmei_mySuits: ['heart', 'spade'],
    } as any, 3, p3)
    check('神魅对方弃牌 AI：欠债对象为敌人时多弃一张避开数量条件',
        Array.isArray(p3.cardIds) && p3.cardIds.length === 3, p3)

    const p4: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'diaochan_shen_mimeng_confirm', diaochan_shen_mimeng_user: 3, __mimengCands: [0, 1, 3, 4],
        options: [{ action: 'confirm', label: '发动' }, { action: 'decline', label: '不发动' }],
    } as any, 0, p4)
    check('迷朦确认 AI：敌方用牌时发动改换目标', p4.action === 'confirm', p4)

    s.generals[4].hp = 1
    const p5: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'diaochan_shen_mimeng_target', candidateIndices: [1, 3, 4],
        diaochan_shen_mimeng_need: 1,
    } as any, 0, p5)
    check('迷朦选目标 AI：改到残血敌人', p5.targetIndex === 4, p5)
}

// 界孙鲁班：谮毁目标/选项/给牌与骄矜确认/弃装备
{
    const s = prep(143002)
    s.generals[3].hand = [atk('sl-e3-1')]
    s.generals[4].hand = [atk('sl-e4-1'), atk('sl-e4-2'), atk('sl-e4-3')]
    const p0: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'sunluban_jie_zengling_target', candidateIndices: [0, 3, 4],
    } as any, 1, p0)
    check('谮毁目标 AI：选敌方手牌最多者施压', p0.targetIndex === 4, p0)

    const p1: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'sunluban_jie_zengling_choice', sunluban_jie_zengling_chooserIndex: 3,
        options: [{ action: 'give', label: '交牌' }, { action: 'join', label: '成为目标' }],
    } as any, 3, p1)
    check('谮毁选择 AI：有牌可交时取低损失交牌转交使用者', p1.action === 'give', p1)

    s.generals[3].hand = [dodge('sl-g-low', 2), atk('sl-g-high', 13)]
    const p2: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'sunluban_jie_zengling_give', count: 1, candidateCardIds: ['sl-g-low', 'sl-g-high'],
    } as any, 3, p2)
    check('谮毁交牌 AI：优先交出进攻牌而非防御闪', JSON.stringify(p2.cardIds) === JSON.stringify(['sl-g-high']), p2)

    s.generals[1].equip = { weapon: equip('sl-eq', 'crossbow', EquipSlot.WEAPON) } as any
    s.generals[1].hp = 3
    const p3: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'sunluban_jie_jiaojin',
        options: [{ action: 'confirm', label: '发动' }, { action: 'decline', label: '不发动' }],
    } as any, 1, p3)
    check('骄矜确认 AI：健康且只有一件装备时保留兜底', p3.action === 'decline', p3)

    s.generals[1].hp = 2
    const p4: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'sunluban_jie_jiaojin',
        options: [{ action: 'confirm', label: '发动' }, { action: 'decline', label: '不发动' }],
    } as any, 1, p4)
    check('骄矜确认 AI：血线压力下弃装备令牌无效', p4.action === 'confirm', p4)

    s.generals[1].equip = {
        weapon: equip('sl-w', 'crossbow', EquipSlot.WEAPON),
        armor: equip('sl-a', 'eightDiagram', EquipSlot.ARMOR),
    } as any
    const p5: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'sunluban_jie_jiaojin_pick', count: 1, candidateCardIds: ['sl-w', 'sl-a'],
    } as any, 1, p5)
    check('骄矜弃装备 AI：弃一件装备且避免空装备', Array.isArray(p5.cardIds) && p5.cardIds.length === 1, p5)
}

// 卫瓘：忠允自动伤害应优先敌人而非队友
{
    const s = prep(143003, ['weiguan', 'caocao', 'guojia'])
    const wg = s.generals[0]
    wg.maxHp = 3
    wg.hp = 2
    wg.hand = []
    for (const g of s.generals) if (g !== wg) g.hp = g.maxHp
    maybeWeiguanZhongyun(s)
    wg.hp = 3
    wg.hand = [atk('wg-1', 2), atk('wg-2', 3), atk('wg-3', 4)]
    const allyHp = s.generals[1].hp
    const foeHp = s.generals[5].hp
    maybeWeiguanZhongyun(s)
    check('忠允自动伤害：优先选择攻击范围内的敌人，不误伤队友',
        s.generals[1].hp === allyHp && s.generals[5].hp < foeHp,
        { ally: s.generals[1].hp, foe: s.generals[5].hp })
}

// 徐馨：育贤选牌/触发与愍善补牌
{
    const s = prep(143004)
    s.generals[2].hand = [
        atk('xx-h1', 2, CardSuit.HEART), atk('xx-h2', 4, CardSuit.HEART),
        atk('xx-s', 3, CardSuit.SPADE), atk('xx-d', 5, CardSuit.DIAMOND), atk('xx-c', 6, CardSuit.CLUB),
    ]
    const p0: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'xuxin_yuxian', count: 4,
        candidateCardIds: ['xx-h1', 'xx-h2', 'xx-s', 'xx-d', 'xx-c'],
    } as any, 2, p0)
    check('育贤选牌 AI：覆盖四种花色并每色留低价值牌展示',
        Array.isArray(p0.cardIds) && p0.cardIds.length === 4
        && ['xx-h1', 'xx-s', 'xx-d', 'xx-c'].every((id) => p0.cardIds.includes(id)), p0)

    const p1: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'xuxin_yuxian_trigger',
        options: [{ action: 'confirm', label: '发动' }, { action: 'decline', label: '不发动' }],
    } as any, 2, p1)
    check('育贤触发 AI：花色对位成功即发动双方摸牌', p1.action === 'confirm', p1)

    s.generals[1].hand = [dodge('xx-ally')]
    s.generals[4].hand = []
    const p2: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'xuxin_minshan', targetCandidates: [1, 4],
        options: [{ action: 'confirm', label: '发动' }, { action: 'decline', label: '不发动' }],
    } as any, 2, p2)
    check('愍善 AI：发动并优先给手牌最少的队友补牌', p2.action === 'confirm' && p2.targetIndex === 1, p2)
}

finishChecks('神貂蝉 / 界孙鲁班 / 卫瓘 / 徐馨 AI 检查')


