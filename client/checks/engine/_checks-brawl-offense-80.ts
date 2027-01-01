/**
 * 第一百零二批：屈晃【切谏/泥首】、士燮【礼下】、司马昭【谦吞/挟征/昭凶/威肆】攻略专用 AI；
 * 神庞统三技能均为锁定技，核对确认无需选项/目标决策 AI。
 */
import { BasicCardName, CardCategory, CardSuit, EquipSlot, Faction, SkillType, TrickCardName, TurnPhase } from 'sgsoffline-shared'
import { respondChooseTarget, respondSkillActivateConfirm, respondSkillPickCard } from '../../src/engine/ai-respond-branches'
import { listPlayOptions } from '../../src/engine/local-ai'
import { getGeneralById } from '../../src/engine/generals'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks } from '../harness'

console.log('[第一百零二批：屈晃 / 士燮 / 司马昭 / 神庞统]')

function prep(seed: number, aiIds = ['simazhao', 'quhuang', 'shixie']) {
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
    s.generals[0].hp = 3
    s.generals[1].hp = 3
    s.generals[2].hp = 3
    return s
}
const atk = (id: string, v = 7) => card(id, BasicCardName.ATTACK, CardSuit.SPADE, v)
const dodge = (id: string, v = 2) => card(id, BasicCardName.DODGE, CardSuit.HEART, v)
const peach = (id: string, v = 6) => card(id, BasicCardName.PEACH, CardSuit.HEART, v)
const equip = (id: string, name: any, slot: any) =>
    card(id, name, CardSuit.SPADE, 5, CardCategory.EQUIPMENT, { equipSlot: slot })

// 屈晃：切谏确认/选项/拆牌对象/选牌；泥首低手牌换牌
{
    const s = prep(142001)
    const qh = s.generals[1]
    const p0: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'quhuang_qiejian', options: [{ action: 'confirm', label: '确认' }, { action: 'decline', label: '不发动' }],
    } as any, 1, p0)
    check('切谏 AI：有人失去最后手牌时默认发动', p0.action === 'confirm', p0)

    s.generals[3].equip = { weapon: equip('qa-equip', 'crossbow', EquipSlot.WEAPON) } as any
    const p1: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'quhuang_qiejian_choice', quhuang_qiejian_targetIndex: 3,
        options: [{ action: 'discard', label: '拆' }, { action: 'forbid', label: '本轮不发动' }],
    } as any, 1, p1)
    check('切谏选择 AI：敌人有关键装备时选择拆牌', p1.action === 'discard', p1)

    const p2: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'quhuang_qiejian_holder', quhuang_qiejian_targetIndex: 3, candidateIndices: [1, 3],
    } as any, 1, p2)
    check('切谏拆牌对象 AI：优先拆敌人的装备', p2.targetIndex === 3, p2)

    s.generals[3].hand = [dodge('qe-d'), atk('qe-a')]
    const p3: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'quhuang_qiejian_pick', count: 1, areaOwnerIndex: 3,
        candidateCardIds: ['qa-equip', 'qe-d', 'qe-a'],
    } as any, 1, p3)
    check('切谏选牌 AI：优先拆敌人装备牌', JSON.stringify(p3.cardIds) === JSON.stringify(['qa-equip']), p3)

    const s2 = prep(142002)
    s2.generals[1].hand = [dodge('qn-1')]
    for (const gi of [0, 2, 3, 4, 5]) {
        s2.generals[gi].hand = [atk(`qn-e-${gi}-1`), atk(`qn-e-${gi}-2`)]
    }
    const p4: any = {}
    respondSkillActivateConfirm(s2, AI_PLAYER_ID, {
        skillId: 'quhuang_nishou',
        options: [{ action: 'lightning', label: '闪电' }, { action: 'swap', label: '换手牌' }],
    } as any, 1, p4)
    check('泥首 AI：自己手牌比最少的其他角色还少时选择交换', p4.action === 'swap', p4)
}

// 士燮：礼下选目标——有益牌给队友；杀只打破绽敌人；欠债按牌的益害分流
{
    const s = prep(142003)
    const p1: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'shixie_lixia', candidateIndices: [0, 1, 3, 4],
        shixie_lixia_addIndices: [3, 4], shixie_lixia_removeIndices: [0],
    } as any, 2, p1)
    check('礼下目标 AI：进攻牌优先增加敌人目标', [3, 4].includes(p1.targetIndex), p1)

    // 桃：追加队友（席0），不把敌人（席3）加进来白回血
    s.generals[2].hand = [peach('lx-peach')]
    const p1b: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'shixie_lixia', candidateIndices: [0, 3],
        shixie_lixia_addIndices: [0, 3], shixie_lixia_removeIndices: [],
        shixie_lixia_cardId: 'lx-peach',
    } as any, 2, p1b)
    check('礼下目标 AI：桃追加队友而不是敌人', p1b.targetIndex === 0, p1b)

    // 杀：敌人都满血满手牌（防得稳）→ 不开礼下，不无脑加目标
    const s2 = prep(142006)
    s2.generals[2].hand = [atk('lx-slash')]
    s2.generals[3].hand = [dodge('lx-d1'), dodge('lx-d2'), dodge('lx-d3')]
    s2.generals[4].hand = [dodge('lx-d4'), dodge('lx-d5'), dodge('lx-d6')]
    const p2: any = {}
    respondChooseTarget(s2, AI_PLAYER_ID, {
        skillId: 'shixie_lixia', candidateIndices: [3, 4],
        shixie_lixia_addIndices: [3, 4], shixie_lixia_removeIndices: [],
        shixie_lixia_cardId: 'lx-slash',
    } as any, 2, p2)
    check('礼下目标 AI：杀打不动防稳的敌人时跳过', p2.action === 'decline', p2)

    // 杀：有残血破绽敌人 → 追加该敌人
    const s3 = prep(142007)
    s3.generals[2].hand = [atk('lx-slash2')]
    s3.generals[3].hp = 1; s3.generals[3].hand = []
    s3.generals[4].hand = [dodge('lx-d7'), dodge('lx-d8'), dodge('lx-d9')]
    const p3: any = {}
    respondChooseTarget(s3, AI_PLAYER_ID, {
        skillId: 'shixie_lixia', candidateIndices: [3, 4],
        shixie_lixia_addIndices: [3, 4], shixie_lixia_removeIndices: [],
        shixie_lixia_cardId: 'lx-slash2',
    } as any, 2, p3)
    check('礼下目标 AI：杀优先追加残血破绽敌人', p3.targetIndex === 3, p3)

    const p4: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'shixie_lixia_debt', shixie_lixia_debt_owner: 3,
        options: [{ action: 'adjust', label: '调花色' }, { action: 'add_owner', label: '令其成目标' }],
    } as any, 2, p4)
    check('礼下欠债 AI：欠债对象是敌人时调整自己花色', p4.action === 'adjust', p4)

    const p5: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'shixie_lixia_debt', shixie_lixia_debt_owner: 0,
        options: [{ action: 'adjust', label: '调花色' }, { action: 'add_owner', label: '令其成目标' }],
    } as any, 2, p5)
    check('礼下欠债 AI：未知牌时队友令其成为目标', p5.action === 'add_owner', p5)

    // 队友欠债、当前牌是桃 → 共享给士燮（成目标）
    const s4 = prep(142008)
    s4.generals[2].hand = [peach('lx-debt-peach')]
    const p6: any = {}
    respondSkillActivateConfirm(s4, AI_PLAYER_ID, {
        skillId: 'shixie_lixia_debt', shixie_lixia_debt_owner: 0,
        shixie_lixia_debt_cardId: 'lx-debt-peach',
        options: [{ action: 'adjust', label: '调花色' }, { action: 'add_owner', label: '令其成目标' }],
    } as any, 2, p6)
    check('礼下欠债 AI：队友的桃共享给士燮', p6.action === 'add_owner', p6)

    // 队友欠债、当前牌是杀 → 调花色，不把士燮送进队友的杀
    const s5 = prep(142009)
    s5.generals[2].hand = [atk('lx-debt-slash')]
    const p7: any = {}
    respondSkillActivateConfirm(s5, AI_PLAYER_ID, {
        skillId: 'shixie_lixia_debt', shixie_lixia_debt_owner: 0,
        shixie_lixia_debt_cardId: 'lx-debt-slash',
        options: [{ action: 'adjust', label: '调花色' }, { action: 'add_owner', label: '令其成目标' }],
    } as any, 2, p7)
    check('礼下欠债 AI：队友的杀不挂士燮，调花色', p7.action === 'adjust', p7)
}

// 司马昭：谦吞/威肆报价；目标与选牌；挟征/昭凶确认
{
    const s = prep(142004)
    s.generals[0].hand = [atk('sz-own', 10)]
    s.generals[3].hand = [dodge('e1'), dodge('e2'), dodge('e3')]
    s.generals[4].hand = [atk('e4')]
    const keys = listPlayOptions(s, AI_PLAYER_ID).map((o: any) => String(o.key ?? ''))
    check('谦吞/威肆 AI：出牌阶段可获得主动报价',
        keys.some((k) => k.includes('simazhao_qiantun'))
        || keys.some((k) => k.includes('simazhao_weisi')), keys)

    const p1: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'simazhao_qiantun', candidateIndices: [1, 2, 3, 4, 5],
    } as any, 0, p1)
    check('谦吞目标 AI：选敌方手牌最多的核心', p1.targetIndex === 3, p1)

    s.generals[3].hand = [dodge('p-low', 2), peach('p-high', 12), atk('p-mid', 7)]
    const p2: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'simazhao_qiantun_reveal', count: 1, candidateCardIds: ['p-low', 'p-high', 'p-mid'],
    } as any, 3, p2)
    check('谦吞展示 AI：只亮一张低保留价值牌（不亮桃/闪）',
        JSON.stringify(p2.cardIds) === JSON.stringify(['p-mid']), p2)

    s.generals[0].hand = [atk('own-low', 3), atk('own-high', 13)]
    const p3: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'simazhao_qiantun_own', count: 1, candidateCardIds: ['own-low', 'own-high'],
    } as any, 0, p3)
    check('谦吞拼点 AI：主动方出点数最大的牌', JSON.stringify(p3.cardIds) === JSON.stringify(['own-high']), p3)

    const p4: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'simazhao_qiantun_target_pick', count: 1, candidateCardIds: ['p-low', 'p-high', 'p-mid'],
    } as any, 3, p4)
    check('谦吞拼点 AI：目标从展示牌中选点数最大的牌', JSON.stringify(p4.cardIds) === JSON.stringify(['p-high']), p4)

    const p5: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'simazhao_xiezheng_confirm', options: [{ action: 'yes', label: '发动' }, { action: 'decline', label: '不发动' }],
    } as any, 0, p5)
    check('挟征 AI：血量安全且有敌人时发动', p5.action === 'yes', p5)

    const p6: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'simazhao_zhaoxiong', options: [{ action: 'activate', label: '发动' }, { action: 'decline', label: '不发动' }],
    } as any, 0, p6)
    check('昭凶 AI：限定技满足条件即发动转型', p6.action === 'activate', p6)

    s.generals[3].hp = 1
    const p7: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'simazhao_weisi', candidateIndices: [1, 2, 3, 4, 5],
    } as any, 0, p7)
    check('威肆目标 AI：优先残血敌人', p7.targetIndex === 3, p7)

    s.generals[3].hand = [peach('ws-p'), dodge('ws-d'), atk('ws-a')]
    const p8: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'simazhao_weisi_pick', candidateCardIds: ['ws-p', 'ws-d', 'ws-a'],
    } as any, 3, p8)
    check('威肆扣置 AI：目标保留杀，扣出其他手牌防被夺',
        Array.isArray(p8.cardIds) && p8.cardIds.includes('ws-p') && p8.cardIds.includes('ws-d')
        && !p8.cardIds.includes('ws-a'), p8)
}

// 神庞统：三技能全锁定，无待补的选项/目标 AI
{
    const pt = getGeneralById('pangtong_shen')!
    check('神庞统：鸾锁/凤燎/鹍浴均为锁定技，无需选项 AI',
        pt.skills.every((sk) => sk.type === SkillType.LOCKED), pt.skills.map((sk) => `${sk.id}:${sk.type}`))
}

finishChecks('屈晃 / 士燮 / 司马昭 / 神庞统 AI 检查')
