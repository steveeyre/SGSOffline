/**
 * 第八十批：蔡夫人 / 界蔡夫人
 * - 标蔡夫人【窃听】AI 走选项表，不再 confirm 后固定摸牌；
 * - 界蔡夫人【窃听】对队友不拿装备，敌方优先拿进攻距离/防具，防御缺口大且只有低价值装备时摸牌；
 * - 多件装备逐张列为选项，保留人工选牌窗口；
 * - 【献州】不能把 X 件装备误当 X 点单体伤害；目标优先攻击范围大/自保强的队友；残局补刀优先、濒死回血。
 */
import { BasicCardName, CardSuit, CardCategory, EquipmentCardName, EquipSlot, Faction, TurnPhase } from 'sgsoffline-shared'
import { handleRespond } from '../../src/engine/game-actions'
import { handleEndTurn } from '../../src/engine/turn-manager'
import { respondSkillActivateConfirm } from '../../src/engine/ai-respond-branches'
import { pickSkillOption } from '../../src/engine/ai-skill-option'
import { listPlayOptions, runPlayOption } from '../../src/engine/local-ai'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks } from '../harness'

console.log('[第八十批：蔡夫人 / 界蔡夫人]')

function prep(aiIds: string[], humanIds: string[], seed: number) {
    const s = build(humanIds, aiIds, seed)
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = seed
    s.roundSerial = 1
    s.pendingResponseQueue = []
    s.deck = []
    for (const g of s.generals) { g.hp = g.maxHp; g.hand = []; g.equip = {} as any; g.judgeZone = [] }
    return s
}
const weapon = (id: string, range = 3) => card(id, EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6,
    CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: range })
const armor = (id: string) => card(id, EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2,
    CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
const treasure = (id: string) => card(id, 'wooden_ox', CardSuit.CLUB, 5,
    CardCategory.EQUIPMENT, { equipSlot: EquipSlot.TREASURE })
const dodge = (id: string) => card(id, BasicCardName.DODGE, CardSuit.HEART, 2)
const peach = (id: string) => card(id, BasicCardName.PEACH, CardSuit.HEART, 3)

// 1. 标蔡夫人窃听：AI 必须按 equip/draw 选项决策（修复前回 confirm，牌堆空时还直接放弃）
{
    const s = prep(['caifuren', 'liubei', 'sunquan'], ['caocao', 'zhenji', 'guojia'], 140001)
    s.generals[3].equip.weapon = weapon('eq_e1')
    const p: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'caifuren_qieting',
        options: [{ action: 'equip', label: '拿装备' }, { action: 'draw', label: '摸一张' }],
        caifuren_qieting_endingIndex: 3,
    } as any, 0, p)
    check('标蔡夫人窃听：牌堆为空但敌方有装备，仍应选 equip 而非 confirm/decline',
        p.action === 'equip', p)

    const s2 = prep(['caifuren', 'liubei', 'sunquan'], ['caocao', 'zhenji', 'guojia'], 140002)
    s2.deck = [peach('d1')]
    s2.generals[3].equip.weapon = weapon('eq_e2')
    const p2: any = {}
    respondSkillActivateConfirm(s2, AI_PLAYER_ID, {
        skillId: 'caifuren_qieting',
        options: [{ action: 'equip', label: '拿装备' }, { action: 'draw', label: '摸一张' }],
        caifuren_qieting_endingIndex: 3,
    } as any, 0, p2)
    check('标蔡夫人窃听：有牌堆也不回 confirm（confirm 会强制摸牌、不拿装备）',
        p2.action === 'equip', p2)
}

// 2. 界蔡夫人窃听：回合结束的是队友时不能把队友装备也拿走（修复前 has('both') 先手返回 both）
{
    const s = prep(['caifuren_jie', 'liubei', 'sunquan'], ['caocao', 'zhenji', 'guojia'], 140003)
    s.generals[1].equip.armor = armor('eq_ally')
    const got = pickSkillOption(s, s.generals[0] as any, AI_PLAYER_ID, 'caifuren_jie_qieting',
        [{ action: 'equip', label: '拿装备' }, { action: 'draw', label: '摸一张' }, { action: 'both', label: '执行上述两项' }],
        { caifuren_qieting_endingIndex: 1 })
    check('界蔡夫人窃听：队友回合结束只摸一张，不拿队友装备', got === 'draw', `实际 ${got}`)
}

// 3. 窃听优先拿敌方进攻距离/防具：多件装备选项里选武器，并优先 both（可与摸牌叠加）
{
    const s = prep(['caifuren_jie', 'liubei', 'sunquan'], ['caocao', 'zhenji', 'guojia'], 140004)
    s.generals[3].equip.weapon = weapon('eq_enemy_w')
    s.generals[3].equip.treasure = treasure('eq_enemy_t')
    const got = pickSkillOption(s, s.generals[0] as any, AI_PLAYER_ID, 'caifuren_jie_qieting',
        [
            { action: 'equip:weapon', label: '拿武器' },
            { action: 'equip:treasure', label: '拿宝物' },
            { action: 'draw', label: '摸一张' },
            { action: 'both:weapon', label: '拿武器并摸一张' },
            { action: 'both:treasure', label: '拿宝物并摸一张' },
        ],
        { caifuren_qieting_endingIndex: 3 })
    check('窃听多件装备：优先选敌方武器并执行 both:weapon', got === 'both:weapon', `实际 ${got}`)
}

// 4. 窃听：敌方只有低价值装备且自己残血/缺闪桃时改摸牌补防御；有武器则仍优先拆距离
{
    const s = prep(['caifuren', 'liubei', 'sunquan'], ['caocao', 'zhenji', 'guojia'], 140005)
    s.generals[0].hp = 2
    s.generals[0].hand = []
    s.generals[3].equip.treasure = treasure('eq_low')
    const got = pickSkillOption(s, s.generals[0] as any, AI_PLAYER_ID, 'caifuren_qieting',
        [{ action: 'equip', label: '拿装备' }, { action: 'draw', label: '摸一张' }],
        { caifuren_qieting_endingIndex: 3 })
    check('窃听：只有低价值装备且自己防御缺口大时改摸牌', got === 'draw', `实际 ${got}`)

    const s2 = prep(['caifuren', 'liubei', 'sunquan'], ['caocao', 'zhenji', 'guojia'], 140006)
    s2.generals[0].hp = 2
    s2.generals[0].hand = []
    s2.generals[3].equip.weapon = weapon('eq_key')
    const got2 = pickSkillOption(s2, s2.generals[0] as any, AI_PLAYER_ID, 'caifuren_qieting',
        [{ action: 'equip', label: '拿装备' }, { action: 'draw', label: '摸一张' }],
        { caifuren_qieting_endingIndex: 3 })
    check('窃听：敌方有武器时残血也优先拆进攻距离', got2 === 'equip', `实际 ${got2}`)
}

// 5. 人工选牌窗口：目标装备区多张牌必须逐张列出，不能自动替人选第一件
{
    const state = build(['caifuren', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 140007)
    const cf = state.generals[3]
    cf.hand = []
    state.deck = []
    state.generals[0].equip.weapon = weapon('manual_w')
    state.generals[0].equip.armor = armor('manual_a')
    state.generals[0].cardsUsedOnOthersThisTurn = 0
    state.activeGeneralIndex = 0
    state.activePlayerFaction = Faction.COOL
    handleEndTurn(state, AI_PLAYER_ID)
    const prompt: any = findPending(state, 'caifuren_qieting')
    const opts: any[] = prompt?.context?.options ?? []
    const acts = opts.map(o => o.action)
    check('窃听人工选牌：敌方两件装备逐张给出 equip:weapon / equip:armor 选项',
        !!prompt && acts.includes('equip:weapon') && acts.includes('equip:armor'), acts)
    if (prompt) {
        state.pendingResponseQueue = [prompt]
        handleRespond(state, HUMAN_PLAYER_ID, { action: 'equip:armor' } as any)
        check('窃听人工选牌：选择 equip:armor 只拿防具，武器留在原主装备区',
            cf.equip.armor?.id === 'manual_a' && state.generals[0].equip.weapon?.id === 'manual_w'
            && !state.generals[0].equip.armor,
            { cfArmor: cf.equip.armor?.id, enemyWeapon: state.generals[0].equip.weapon?.id })
    }
}

// 6. 献州：2 件装备不能当成对 2 血敌人造成 2 点伤害（修复前 hp <= 装备数 误判可斩杀）
{
    const s = prep(['caifuren', 'sunquan', 'liubei'], ['caocao', 'zhenji', 'guojia'], 140008)
    s.generals[0].equip.weapon = weapon('xz_w')
    s.generals[0].equip.armor = armor('xz_a')
    s.generals[3].hp = 2
    const opts = listPlayOptions(s, AI_PLAYER_ID)
    check('献州 AI：2 件装备 + 2 血敌人不误判为可斩杀（每名目标只受 1 点伤害）',
        !opts.some((o: any) => String(o.key ?? o.id ?? '').includes('xianzhou')),
        opts.map((o: any) => o.key ?? o.id))
}

// 7. 献州：给牌目标按攻击范围/自保能力选己方核心（不是手牌最少的残血队友），残局补刀可开
{
    const s = prep(['caifuren', 'sunquan', 'liubei'], ['caocao', 'zhenji', 'guojia'], 140009)
    s.generals[0].equip.weapon = weapon('xz_w2')
    s.generals[0].equip.armor = armor('xz_a2')
    s.generals[1].equip.weapon = weapon('ally_w', 5)
    s.generals[1].hand = [dodge('ally_d'), peach('ally_p')]
    s.generals[2].hp = 1
    s.generals[2].hand = []
    s.generals[3].hp = 1
    const opts = listPlayOptions(s, AI_PLAYER_ID)
    const opt = opts.find((o: any) => String(o.key ?? o.id ?? '').includes('xianzhou'))
    check('献州 AI：残局敌方 1 血时可发动献州', !!opt, opts.map((o: any) => o.key ?? o.id))
    if (opt) {
        runPlayOption(s, AI_PLAYER_ID, opt.id)
        const xzPending: any = findPending(s, 'caifuren_xianzhou')
        check('献州 AI：优先交给攻击范围大、自保强的己方核心队友',
            xzPending?.targetGeneralIndex === 1 && s.generals[1].hand.some((c: any) => c.id === 'xz_w2'),
            { target: xzPending?.targetGeneralIndex, allyHand: s.generals[1].hand.map((c: any) => c.id) })
    }
}

// 8. 献州选择方 AI：残局补刀优先；蔡夫人濒死且无击杀机会时先回血
{
    const s = prep(['caifuren', 'sunquan', 'liubei'], ['caocao', 'zhenji', 'guojia'], 140010)
    s.generals[0].hp = 1
    s.generals[1].equip.weapon = weapon('chooser_w', 5)
    s.generals[3].hp = 2
    const p: any = {}
    respondSkillActivateConfirm(s, s.generals[1].playerId, {
        skillId: 'caifuren_xianzhou',
        options: [{ action: 'heal', label: '令蔡夫人回复 1 点体力' }, { action: 'damage', label: '造成 1 点伤害' }],
        caifuren_xianzhou_userIndex: 0,
        caifuren_xianzhou_count: 1,
        caifuren_xianzhou_chooserIndex: 1,
    } as any, 1, p)
    check('献州选择方 AI：蔡夫人濒死且打不出击杀时先回血', p.action === 'heal', p)

    const s2 = prep(['caifuren', 'sunquan', 'liubei'], ['caocao', 'zhenji', 'guojia'], 140011)
    s2.generals[0].hp = 1
    s2.generals[1].equip.weapon = weapon('chooser_w2', 5)
    s2.generals[3].hp = 1
    const p2: any = {}
    respondSkillActivateConfirm(s2, s2.generals[1].playerId, {
        skillId: 'caifuren_xianzhou',
        options: [{ action: 'heal', label: '令蔡夫人回复 1 点体力' }, { action: 'damage', label: '造成 1 点伤害' }],
        caifuren_xianzhou_userIndex: 0,
        caifuren_xianzhou_count: 1,
        caifuren_xianzhou_chooserIndex: 1,
    } as any, 1, p2)
    check('献州选择方 AI：敌方残血可补刀时选伤害', p2.action === 'damage', p2)
}

finishChecks('brawl-offense-58')