/**
 * 「可直接发起」第五批：确认后还要选目标/牌的漏网技能（27 个）。
 *
 * 口径：确认询问上声明可提前选择的目标/手牌；玩家一次提交后不再弹第二次询问。
 * 覆盖：通用选目标 12 个、通用选牌 8 个、专用口径 7 个（横槊 / 礼赂 / 苦肉① / 清约 / 缮甲 / 烈节 / 党伐）。
 */
import { BasicCardName, CardCategory, CardSuit, EquipmentCardName, ResponseType, TurnPhase } from 'sgsoffline-shared'
import { buildMatch as build, card, check, finishChecks } from '../harness'
import { handleRespond, handleUseSkill } from '../../src/engine/game-actions'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { toClientView } from '../../src/engine/game-state'
import { pendingCtx } from '../../src/engine/pending-context'
import { GENERALS } from '../../src/engine/generals'
import {
    ACTIVE_SKILL_SELECTION_PROMPTS, PRESELECT_CARD_SKILL_IDS, PRESELECT_TARGET_SKILL_IDS,
    PRESELECT_USE_CARD_SKILL_IDS, PRESELECT_USE_TARGET_SKILL_IDS,
} from '../../src/engine/activation-preselect'

const SIMPLE_TARGET = [
    'caoying_fujian', 'caozhen_zhendi', 'chengpu_shi_duzuo', 'ganfuren_shushen', 'hanfu_jieying',
    'heqi_shi_qizhou', 'lisu_kuizhu', 'wangrong_fusong', 'wanniangongzhu_zhenge', 'xiahouba_tuoxin',
    'zhangbu_chengxiong', 'zhouyu_shan_mieguo',
]
const SIMPLE_CARD = [
    'chendeng_sp_wangzu', 'chengyu_sp_shefu', 'guanping_jie_longyin', 'guanping_sp_longyin',
    'huangyueying_mou_bingcai', 'lejiu_cuijin', 'luxun_mou_junmou', 'yanliang_shuangxiong',
]

function ownerIdOf(skillId: string): string {
    for (const g of GENERALS as any[]) {
        if (g.skills?.some((s: any) => s.id === skillId)) return g.id
    }
    return 'sunquan'
}
const viewCtx = (s: any) => pendingCtx(toClientView(s, HUMAN_PLAYER_ID).pendingResponse as any)

function fixture(skillId: string, extra: Record<string, unknown> = {}) {
    const owner = ownerIdOf(skillId)
    const s = build([owner, 'liuqi_sp', 'sunquan'], ['zhenji', 'huatuo', 'guojia'], 5500 + skillId.length)
    const me = s.generals[3]
    me.hp = 2
    me.maxHp = 4
    me.hand = [
        card('t5-s', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('t5-d', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('t5-p', BasicCardName.PEACH, CardSuit.DIAMOND, 3),
    ]
    me.equip.weapon = card('t5-e', EquipmentCardName.CROSSBOW, CardSuit.CLUB, 1, CardCategory.EQUIPMENT)
    for (const i of [0, 1, 2, 4, 5]) {
        s.generals[i].hand = [card(`t5-x${i}`, BasicCardName.DODGE, CardSuit.HEART, 5)]
    }
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 3,
        context: { skillId, skillName: '测试', description: '', ...extra },
    }] as any
    return s
}

console.log('[清单注册]')
for (const id of SIMPLE_TARGET) {
    check(`第五批·选目标清单：${id}`, PRESELECT_TARGET_SKILL_IDS.has(id))
    check(`第五批·选目标候选：${id} 声明 targetSelectOnActivate`, viewCtx(fixture(id))?.targetSelectOnActivate === true)
}
for (const id of SIMPLE_CARD) {
    check(`第五批·选牌清单：${id}`, PRESELECT_CARD_SKILL_IDS.has(id))
    check(`第五批·选牌候选：${id} 声明 cardSelectOnActivate`, viewCtx(fixture(id))?.cardSelectOnActivate === true)
}
check('第五批·主动技选牌提示：精弓提示先选装备牌和目标',
    PRESELECT_USE_CARD_SKILL_IDS.has('huangzu_jinggong')
    && (ACTIVE_SKILL_SELECTION_PROMPTS.huangzu_jinggong ?? '').includes('装备牌'))
for (const id of [...PRESELECT_USE_CARD_SKILL_IDS, ...PRESELECT_USE_TARGET_SKILL_IDS]) {
    const p = ACTIVE_SKILL_SELECTION_PROMPTS[id] ?? ''
    check(`第五批·主动技操作提示精简：${id}`,
        /^(选择|弃置)/.test(p) && !p.includes('确定发动') && !p.startsWith('请'))
}

console.log('[主动技首问即选牌：精弓]')
{
    const s = build(['huangzu', 'liuqi_sp', 'sunquan'], ['zhenji', 'huatuo', 'guojia'], 5601)
    const hz = s.generals[3]
    hz.hand = []
    hz.equip = {} as any
    hz.equip.weapon = card('t5-jg-e', EquipmentCardName.CROSSBOW, CardSuit.CLUB, 1, CardCategory.EQUIPMENT)
    s.generals[0].hand = []
    s.pendingResponseQueue = []
    const r = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'huangzu_jinggong', cardIds: ['t5-jg-e'], targetIndices: [0] } as never)
    check('精弓：点技能前先选装备牌与目标，确认时一次提交并由装备牌直接当【杀】使用（不再弹选牌/选目标询问）',
        !r && !s.pendingResponseQueue.some((p: any) => ['huangzu_jinggong_pick', 'huangzu_jinggong_target'].includes((p.context as any)?.skillId))
        && (s.discard.some((c: any) => c.id === 't5-jg-e') || (s as any).processingCards?.some?.((c: any) => c.id === 't5-jg-e') || !!s.pendingResponseQueue.length),
        { err: r, queue: s.pendingResponseQueue.map((p: any) => `${p.type}/${(p.context as any)?.skillId ?? ''}`) })
}

console.log('[专用口径]')
{
    const s = fixture('caocao_hengshuo')
    const ctx = viewCtx(s)
    check('横槊：候选只含手牌【杀】与魏势力角色',
        ctx?.targetSelectOnActivate === true && ctx?.cardSelectOnActivate === true
        && JSON.stringify(ctx?.candidateCardIds) === JSON.stringify(['t5-s'])
        && ((ctx?.targetCandidates as number[] | undefined) ?? []).every(i => [0, 2].includes(i)),
        { cards: ctx?.candidateCardIds, targets: ctx?.targetCandidates })
    s.generals[0].hand = [card('t5-dodge', BasicCardName.DODGE, CardSuit.HEART, 8)]
    const r = handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', cardIds: ['t5-s'], targetIndices: [0] } as never)
    check('横槊：确认时一并提交【杀】与魏目标，直接进入用【杀】结算',
        !r && !s.pendingResponseQueue.some((p: any) => ['caocao_hengshuo_pick', 'caocao_hengshuo_target'].includes((p.context as any)?.skillId))
        && s.generals[3].hand.length === 2,
        { err: r, queue: s.pendingResponseQueue.map((p: any) => `${p.type}/${(p.context as any)?.skillId ?? ''}`), hand: s.generals[3].hand.map(c => c.id) })
}
{
    const s = fixture('caosong_lilu')
    const ctx = viewCtx(s)
    check('礼赂：可预选其他角色与现有手牌',
        ctx?.targetSelectOnActivate === true && ctx?.cardSelectOnActivate === true
        && ctx?.minCards === 0 && ((ctx?.targetCandidates as number[]) ?? []).includes(4),
        { targets: ctx?.targetCandidates, cards: ctx?.candidateCardIds })
}
{
    const s = fixture('huanggai_jie_kurou')
    const ctx = viewCtx(s)
    check('苦肉①：可同时预选其他角色与 1 张手牌/装备',
        ctx?.targetSelectOnActivate === true && ctx?.cardSelectOnActivate === true
        && ctx?.minCards === 1 && ((ctx?.candidateCardIds as string[]) ?? []).includes('t5-e'),
        { targets: ctx?.targetCandidates, cards: ctx?.candidateCardIds })
    const hpBefore = s.generals[3].hp
    const r = handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', targetIndices: [4], cardIds: ['t5-e'] } as never)
    check('苦肉①：确认提交目标与装备牌即交牌并失去体力，不再弹二次询问',
        !r && s.generals[4].hand.some(c => c.id === 't5-e') && s.generals[3].hp === hpBefore - 1
        && s.pendingResponseQueue.length === 0,
        { err: r, hp: s.generals[3].hp, to: s.generals[4].hand.map(c => c.id), queue: s.pendingResponseQueue.map((p: any) => p.type) })
}
{
    const s = fixture('cangci_qingyue', {
        options: [{ action: 'confirm', label: '摸一张牌并弃置两张牌，防止此伤害' }, { action: 'decline', label: '不发动' }],
        cangci_qingyue_amount: 1,
        cangci_qingyue_attacker: 0,
    })
    for (let i = 0; i < 2; i++) s.deck.push(card(`t5-cd${i}`, BasicCardName.DODGE, CardSuit.CLUB, 4 + i))
    const ctx = viewCtx(s)
    check('清约：选项确认前可预选两张牌（手牌/装备），选项张数为 2',
        ctx?.cardSelectOnActivate === true && ctx?.minCards === 2 && ctx?.maxCards === 2
        && (ctx?.optionCardCounts as any)?.confirm === 2,
        { cards: ctx?.candidateCardIds, min: ctx?.minCards, max: ctx?.maxCards, optionCardCounts: ctx?.optionCardCounts })
    const r = handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', cardIds: ['t5-d', 't5-e'] } as never)
    check('清约：点选项时一并提交两张牌，直接弃置防伤（不再弹清约选牌）',
        !r && s.generals[3].hand.every(c => !['t5-d', 't5-e'].includes(c.id))
        && !s.pendingResponseQueue.some((p: any) => (p.context as any)?.skillId === 'cangci_qingyue_discard'),
        { err: r, hand: s.generals[3].hand.map(c => c.id), queue: s.pendingResponseQueue.map((p: any) => `${p.type}/${(p.context as any)?.skillId ?? ''}`) })
}
{
    const s = fixture('caochun_shanjia', { caochun_shanjia_discardCount: 2 })
    for (let i = 0; i < 3; i++) s.deck.push(card(`t5-sd${i}`, BasicCardName.DODGE, CardSuit.CLUB, 4 + i))
    const ctx = viewCtx(s)
    check('缮甲：可预选当前手牌（最多 X 张，不含装备区）',
        ctx?.cardSelectOnActivate === true && ctx?.minCards === 1 && ctx?.maxCards === 2
        && ((ctx?.candidateCardIds as string[]) ?? []).every(id => id !== 't5-e'),
        { cards: ctx?.candidateCardIds, max: ctx?.maxCards })
    const r = handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', cardIds: ['t5-d', 't5-p'] } as never)
    check('缮甲：确认时提交要弃的牌，摸 3 后直接弃牌',
        !r && !s.pendingResponseQueue.some((p: any) => p.type === ResponseType.SKILL_PICK_CARD && (p.context as any)?.skillId === 'caochun_shanjia')
        && s.generals[3].hand.every(c => !['t5-d', 't5-p'].includes(c.id)),
        { err: r, hand: s.generals[3].hand.map(c => c.id), queue: s.pendingResponseQueue.map((p: any) => `${p.type}/${(p.context as any)?.skillId ?? ''}`) })
}
{
    const s = fixture('weizi_liejie', { weizi_liejie_attackerIndex: 0 })
    const ctx = viewCtx(s)
    check('烈节：可预选至多 3 张自己的牌（手牌/装备）',
        ctx?.cardSelectOnActivate === true && ctx?.minCards === 1 && ctx?.maxCards === 3
        && ((ctx?.candidateCardIds as string[]) ?? []).includes('t5-e'),
        { cards: ctx?.candidateCardIds, max: ctx?.maxCards })
    const r = handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', cardIds: ['t5-d'] } as never)
    check('烈节：确认提交要弃的牌即直接结算选牌（不再弹烈节选牌）',
        !r && !s.pendingResponseQueue.some((p: any) => (p.context as any)?.skillId === 'weizi_liejie_pick')
        && s.pendingResponseQueue.some((p: any) => (p.context as any)?.skillId === 'weizi_liejie_attacker'),
        { err: r, hand: s.generals[3].hand.map(c => c.id), queue: s.pendingResponseQueue.map((p: any) => `${p.type}/${(p.context as any)?.skillId ?? ''}`) })
}
{
    const s = fixture('sunluban_sp_dangfa', {
        options: [{ action: 'confirm', label: '发动【党伐】' }, { action: 'decline', label: '不发动' }],
    })
    // 6 名存活角色（X=6）：让 1 号、2 号各 3 张手牌，合计正好为 6
    s.generals[1].hand = [card('t5-a', BasicCardName.DODGE, CardSuit.HEART, 2), card('t5-b', BasicCardName.DODGE, CardSuit.HEART, 3), card('t5-c', BasicCardName.DODGE, CardSuit.HEART, 4)]
    s.generals[2].hand = [card('t5-d1', BasicCardName.DODGE, CardSuit.HEART, 2), card('t5-d2', BasicCardName.DODGE, CardSuit.HEART, 3), card('t5-d3', BasicCardName.DODGE, CardSuit.HEART, 4)]
    const ctx = viewCtx(s)
    check('党伐：选项确认前可多选目标，目标手牌数之和须为 X=6',
        ctx?.targetSelectOnActivate === true && (ctx?.optionTargetMulti as any)?.confirm === true
        && (ctx?.optionTargetSum as any)?.confirm === 6 && ctx?.maxTargets === 6,
        { max: ctx?.maxTargets, multi: ctx?.optionTargetMulti, sum: ctx?.optionTargetSum })
    const bad = handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', targetIndices: [1] } as never)
    check('党伐：预选目标和不为 X 时拒绝且保留原询问',
        !!bad && s.pendingResponseQueue[0]?.type === ResponseType.SKILL_ACTIVATE_CONFIRM,
        { err: bad, queue: s.pendingResponseQueue.map((p: any) => p.type) })
    const r = handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', targetIndices: [1, 2] } as never)
    check('党伐：确认时一并提交目标组合即直接弃牌结算（不再进入逐名选目标）',
        !r && s.generals[1].hand.length === 0 && s.generals[2].hand.length === 0
        && !s.pendingResponseQueue.some((p: any) => (p.context as any)?.skillId === 'sunluban_sp_dangfa_pick'),
        { err: r, q: s.pendingResponseQueue.map((p: any) => `${p.type}/${(p.context as any)?.skillId ?? ''}`) })
}

finishChecks('可直接发起第五批（27 个漏网技能与提示语口径）')
