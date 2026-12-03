/**
 * 可用性查询与引擎实际结算的一致性检查。
 *
 * legal-actions 给出的「这张牌能不能打 / 打谁能过」必须与 handleUseCard 的接受度一致，
 * 否则界面照样会亮着按钮却打不出去（或者反过来，明明能打却点不动）。
 *
 * 对每个典型局面逐张牌做对照：查询说可用 → 真的调用 handleUseCard 必须被接受；
 * 查询说不可用 → 真的调用必须被拒绝。
 *
 *   node scripts/run-engine-checks.mjs checks/engine/_legal-check.ts
 */
import {
    BasicCardName, CardCategory, CardSuit, EquipmentCardName, EquipSlot, Faction,
    ResponseType, SeatRole, TrickCardName,
} from 'sgsoffline-shared'
import { createGeneralInstance } from '../../src/engine/game-state'
import { getGeneralById } from '../../src/engine/generals'
import { handleUseCard, handleUseSkill } from '../../src/engine/game-actions'
import { cardUseInfo } from '../../src/engine/legal-actions'
import {
    getSkillHandler, getSkillOption, getSkillResponse,
    registeredOptionSkillIds, registeredResponseKeys, registeredSkillIds,
} from '../../src/engine/skill-registry'
import { generalHasSkill, isSkillSuppressedByWansha, skillBlockedReason } from '../../src/engine/skill-state'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch, card, check, finishChecks } from '../harness'

/** 本片固定阵容，牌堆换成 20 张桃，便于验证「有牌可打」时的合法出牌路径 */
const build = (seed = 1) => {
    const state = buildMatch(['sunquan', 'liubei', 'huatuo'], ['caocao', 'guojia', 'zhenji'], seed)
    state.deck = Array.from({ length: 20 }, (_, i) =>
        card(`deck${i}`, BasicCardName.PEACH, CardSuit.HEART, 3))
    return state
}

/** 真正打一次，返回引擎的拒绝理由（成功为 null） */
function actualReject(state: ReturnType<typeof build>, cardId: string, targets: number[]): string | null {
    const result = handleUseCard(state, HUMAN_PLAYER_ID, { cardId, targetIndices: targets } as any)
    return result && 'error' in result ? result.error : null
}

/** 查询与引擎逐张牌对照：说可用就真打一次，说不可用也必须被拒 */
function assertAgrees(label: string, state: ReturnType<typeof build>, cardId: string): void {
    const active = state.generals[state.activeGeneralIndex]
    const info = cardUseInfo(state, active.playerId, cardId)
    const targets = info.targets.length > 0 ? [info.targets[0]] : []
    const rejected = actualReject(state, cardId, targets)
    if (info.usable) {
        check(`${label}：查询「可用」引擎也接受`, rejected === null, rejected ?? undefined)
    } else {
        check(`${label}：查询「不可用」引擎也拒绝`, rejected !== null, { info, rejected })
    }
}

console.log('[出牌可用性对照]')

{
    // 桃：满血不能吃，掉血可以
    const full = build(11)
    full.generals[3].hand = [card('p1', BasicCardName.PEACH, CardSuit.HEART, 3)]
    assertAgrees('桃（满血）', full, 'p1')

    const hurt = build(12)
    hurt.generals[3].hp = 2
    hurt.generals[3].hand = [card('p2', BasicCardName.PEACH, CardSuit.HEART, 3)]
    assertAgrees('桃（已受伤）', hurt, 'p2')
}

{
    // 闪 / 无懈：出牌阶段不可用
    const s = build(13)
    s.generals[3].hand = [
        card('d1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('n1', TrickCardName.NEGATE, CardSuit.SPADE, 2, CardCategory.TRICK, { trickType: 'instant' }),
    ]
    assertAgrees('闪', s, 'd1')
    assertAgrees('无懈可击', s, 'n1')
}

{
    // 无中生有：无目标，可直接用
    const s = build(14)
    s.generals[3].hand = [
        card('dt1', TrickCardName.DRAW_TWO, CardSuit.HEART, 7, CardCategory.TRICK, { trickType: 'instant' }),
    ]
    assertAgrees('无中生有', s, 'dt1')
}

{
    // 酒：未喝过可用；喝过之后不可用
    const s = build(15)
    s.generals[3].hand = [card('w1', BasicCardName.WINE, CardSuit.SPADE, 9)]
    assertAgrees('酒（未喝）', s, 'w1')

    const drunk = build(16)
    drunk.generals[3].hand = [card('w2', BasicCardName.WINE, CardSuit.SPADE, 9)]
    drunk.generals[3].wineDrunk = true
    assertAgrees('酒（已喝）', drunk, 'w2')
}

{
    // 装备：任何时候可用
    const s = build(17)
    s.generals[3].hand = [card('eq1', EquipmentCardName.CROSSBOW, CardSuit.CLUB, 1,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 1 })]
    assertAgrees('装备', s, 'eq1')
}

{
    // 杀：目标集合必须与射程一致；没有目标时不可用
    const s = build(18)
    s.generals[3].hand = [card('s1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    const info = cardUseInfo(s, HUMAN_PLAYER_ID, 's1')
    check('杀：目标都是射程内的其他角色', info.targets.every((i) => i !== 3), info)
    if (info.targets.length > 0) {
        assertAgrees('杀（有目标）', s, 's1')
    } else {
        check('杀（无目标）不可用', !info.usable, info)
    }

    // 次数用完：即使有目标也不可用
    const spent = build(19)
    spent.generals[3].hand = [card('s2', BasicCardName.ATTACK, CardSuit.SPADE, 8)]
    spent.attackUsedThisTurn = 1
    const spentInfo = cardUseInfo(spent, HUMAN_PLAYER_ID, 's2')
    check('杀：本回合次数用完时不可用', !spentInfo.usable && /次数/.test(spentInfo.reason ?? ''), spentInfo)
    check('杀：次数用完时引擎同样拒绝',
        actualReject(spent, 's2', spentInfo.targets.length > 0 ? [spentInfo.targets[0]] : []) !== null)
}

{
    // 顺手牵羊：只对距离 1 以内的角色可用
    const s = build(20)
    s.generals[3].hand = [card('st1', TrickCardName.STEAL, CardSuit.DIAMOND, 3, CardCategory.TRICK, { trickType: 'instant' })]
    assertAgrees('顺手牵羊', s, 'st1')
}

{
    // 决斗：对手无手牌且有空城时不可指定（与目标筛选一致）
    const s = build(21)
    s.generals[3].hand = [card('du1', TrickCardName.DUEL, CardSuit.SPADE, 1, CardCategory.TRICK, { trickType: 'instant' })]
    assertAgrees('决斗', s, 'du1')
}

{
    // 帷幕：黑色锦囊不能指定贾诩
    const s = build(22)
    s.generals[0] = createGeneralInstance(getGeneralById('jiaxu')!, AI_PLAYER_ID, Faction.COOL, SeatRole.FLANK_A as any)
    s.generals[3].hand = [card('dm1', TrickCardName.DISMANTLE, CardSuit.SPADE, 4, CardCategory.TRICK, { trickType: 'instant' })]
    const info = cardUseInfo(s, HUMAN_PLAYER_ID, 'dm1')
    check('帷幕：贾诩不在目标里', !info.targets.includes(0), info)
}

// ── 技能失效判定对照 ────────────────────────────────────────
// generals.ts 里描述为「失效」的机制必须都能被 skillBlockedReason 识别：
// 漏一处就表现成 AI 反复报一个必被拒的技能、界面亮着点不动的按钮。
console.log('[技能失效判定对照]')

function loneGeneral(id: string) {
    return createGeneralInstance(getGeneralById(id)!, HUMAN_PLAYER_ID, Faction.WARM, SeatRole.FLANK_A)
}

{
    // 黩武：只有本阶段因目标濒死被锁定时才失效
    const zgk = loneGeneral('zhugeke')
    check('黩武：未锁定时可发动', skillBlockedReason(zgk, 'zhugeke_duwu', { turnSerial: 1 }) === undefined)
    zgk.duwuLockedThisPhase = true
    check('黩武：本阶段锁定后失效',
        skillBlockedReason(zgk, 'zhugeke_duwu', { turnSerial: 1 }) === '本阶段【黩武】已失效')
}

{
    // 战绝：本阶段以此法摸满三张后失效
    const lc = loneGeneral('liuchen')
    lc.zhanjueDrawnThisPhase = 2
    check('战绝：摸两张时仍可发动', skillBlockedReason(lc, 'liuchen_zhanjue', { turnSerial: 1 }) === undefined)
    lc.zhanjueDrawnThisPhase = 3
    check('战绝：摸三张后失效',
        skillBlockedReason(lc, 'liuchen_zhanjue', { turnSerial: 1 }) === '本阶段【战绝】已失效')
}

{
    // 巧说：拼点没赢后本回合失效
    const jy = loneGeneral('jianyong')
    check('巧说：未失效时可发动', skillBlockedReason(jy, 'jianyong_qiaoshuo', { turnSerial: 5 }) === undefined)
    jy.cannotUseTrickTurn = 5
    check('巧说：拼点没赢后失效',
        skillBlockedReason(jy, 'jianyong_qiaoshuo', { turnSerial: 5 }) === '本回合【巧说】已失效')
}

{
    // 义绝 / 反间 / 铁骑共用的「令其本回合非锁定技失效」：只压非锁定技
    const mch = loneGeneral('machao_mou')
    mch.yijueNoSkillTurn = 3
    check('非锁定技失效：压住铁骑', !generalHasSkill(mch, 'machao_mou_tieqi'))
    check('非锁定技失效：锁定技仍然生效', generalHasSkill(mch, 'machao_mashu'))
}

{
    // 完杀（界贾诩）：濒死结算期间其他角色的非锁定技失效
    const s = build(31)
    const owner = createGeneralInstance(getGeneralById('jiaxu_jie')!, AI_PLAYER_ID, Faction.COOL,
        SeatRole.COMMANDER as any)
    const bystander = createGeneralInstance(getGeneralById('zhouyu_jie')!, AI_PLAYER_ID, Faction.COOL,
        SeatRole.FLANK_A as any)
    const dying = s.generals[2]
    s.generals[0] = owner
    s.generals[1] = bystander
    s.activeGeneralIndex = 0
    check('完杀：无濒死结算时不压制', !isSkillSuppressedByWansha(s, bystander))
    s.pendingResponseQueue = [{
        type: ResponseType.PEACH_SAVE_ASK,
        targetGeneralIndex: 1,
        context: { dyingGeneralIndex: 2 },
    } as any]
    check('完杀：濒死结算期间压制其他角色', isSkillSuppressedByWansha(s, bystander))
    check('完杀：濒死者本人不受压制', !isSkillSuppressedByWansha(s, dying))
    check('完杀：拥有者本人不受压制', !isSkillSuppressedByWansha(s, owner))
    check('完杀：旁观者的非锁定技被标为失效',
        skillBlockedReason(bystander, 'zhouyu_jie_fanjian', { state: s }) === '完杀：濒死结算期间非锁定技失效')
    check('完杀：旁观者的锁定技不受影响',
        skillBlockedReason(bystander, 'zhouyu_jie_yingzi', { state: s }) === undefined)
}

{
    // 已迁入注册表的技能：id 在表内，且 handleUseSkill 走注册表能过目标校验
    const ids = registeredSkillIds()
    for (const id of ['doudizhu_qiangyi', 'shanzhaoyun_zhendan',
        'zhouyu_jie_fanjian', 'liuchen_zhanjue', 'zhugeke_duwu']) {
        check(`注册表含 ${id}`, ids.includes(id))
    }
    check('注册表可查到黩武处理器', !!getSkillHandler('zhugeke_duwu'))
    const s = build(32)
    s.generals[3] = loneGeneral('zhugeke')
    s.activeGeneralIndex = 3
    const routed = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhugeke_duwu', targetIndices: [0] } as any)
    check('黩武：注册表路径已通过目标校验',
        !!routed && 'error' in routed && !routed.error.includes('请选择1名其他角色'), routed)
}

{
    // 各批次 / 族分组的分派已逐个迁入注册表。少注册一个 id 不会报错，只会让该技能
    // 静默变成「未知技能」，所以这里逐个确认能查到处理器，并各抽一个走完整链路。
    const migrated = [
        'liuyan_limu', 'chenlin_songci', 'lusu_jing_tamo', 'lusu_jing_dingzhou',
        'sunchen_shi_nigu', 'peixiu_juezhi', 'baoxin_taotao', 'liuxie_mizhao',
        'manchong_junxing', 'mazhong_fuman', 'zhanghua_jianhe', 'sunchen_zigu',
        'zhenghun_qiangzhi', 'wuxian_zu_yirong', 'qianzhao_weifu',
        'tianchou_shandao', 'gaolan_jungong', 'cuiyan_zundi',
        'lukai_xuanzhu', 'xizheng_wenkan',
        'chenqun_zu_mingdian', 'chentai_zu_fenjian',
        'luyusheng_zu_shixi', 'lujing_zu_tanfeng', 'lukang_zu_gucheng',
        'yangxiu_zu_jiewu', 'wangling_zu_bolong', 'zhongyao_zu_chengqi',
        'wanghun_zu_fuxun', 'wanglun_zu_qiuxin', 'wangguang_zu_lilun',
        'xuncai_zu_lieshi',
        'jushou_mou_zuojun', 'xuyou_cheng_qingxi', 'xuyou_cheng_jinmie',
        'xizhicai_mou_jinjin',
    ]
    const ids = registeredSkillIds()
    const missing = migrated.filter(id => !getSkillHandler(id))
    check(`主动技全部可查（${migrated.length} 个）`, missing.length === 0 && ids.length >= migrated.length, missing)

    const probes: [string, string, Record<string, unknown>, string][] = [
        ['tianchou', 'tianchou_shandao', { targetIndices: [] }, '请选择至少一名手牌或装备区有牌的角色'],
        ['manchong_jie', 'manchong_junxing', { targetIndices: [0] }, '你没有可弃置的手牌'],
        ['liuyan', 'liuyan_limu', { cardIds: [] }, '请选择一张牌'],
        ['luyusheng_zu', 'luyusheng_zu_shixi', {}, '还没有记录任何牌'],
        ['chenqun_zu', 'chenqun_zu_mingdian', {}, '请选择要重铸的基本牌'],
        ['chentai_zu', 'chentai_zu_fenjian', {}, '请选择1名目标'],
        ['zhongyao_zu', 'zhongyao_zu_chengqi', {}, '【承启】需要至少两张手牌'],
        ['xuyou_cheng', 'xuyou_cheng_qingxi', {}, '【轻袭】仅在群势力时可用'],
        ['xizhicai_mou', 'xizhicai_mou_jinjin', {}, '本回合弃牌堆里没有牌'],
        ['lukai', 'lukai_xuanzhu', {}, '【玄注】需要先将一张牌置于武将牌上'],
    ]
    for (const [generalId, skillId, payload, expect] of probes) {
        const s = build(33)
        s.generals[3] = loneGeneral(generalId)
        s.generals[3].hand = []
        s.activeGeneralIndex = 3
        const out = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId, ...payload } as any)
        check(`${skillId}：走注册表处理器（非「未知技能」）`,
            !!out && 'error' in out && out.error === expect && !out.error.includes('未知技能'), out)
    }
}

{
    // 响应处理器：键是「响应类型|skillId」。类型不符、id 未注册都不能命中，
    // 否则一个 pending 会被错的技能抢掉，或者静静无人处理。
    const keys = registeredResponseKeys()
    const want: [ResponseType, string][] = [
        [ResponseType.SKILL_PICK_CARD, 'manchong_junxing'],
        [ResponseType.SKILL_ACTIVATE_CONFIRM, 'manchong_junxing_choice'],
        [ResponseType.SKILL_CHOOSE_TARGET, 'mazhong_fuman_use'],
        [ResponseType.SKILL_ACTIVATE_CONFIRM, 'cuiyan_yajun'],
        [ResponseType.SKILL_PICK_CARD, 'gaolan_jungong_discard'],
        [ResponseType.SKILL_ACTIVATE_CONFIRM, 'chenqun_zu_gezhi'],
        [ResponseType.SKILL_PICK_CARD, 'chenqun_zu_gezhi_self'],
        [ResponseType.SKILL_CHOOSE_TARGET, 'xuncai_zu_lieshi_target'],
        [ResponseType.SKILL_PICK_CARD, 'wanghun_zu_chenya_pick'],
        [ResponseType.SKILL_CHOOSE_TARGET, 'wuxian_zu_muyin_target'],
        [ResponseType.SKILL_ACTIVATE_CONFIRM, 'chengui_yingtu'],
        [ResponseType.SKILL_PICK_CARD, 'chengui_yingtu_give'],
        [ResponseType.SKILL_ACTIVATE_CONFIRM, 'jushou_mou_zuojun_choose'],
        [ResponseType.SKILL_CHOOSE_TARGET, 'jushou_mou_zuojun'],
        [ResponseType.SKILL_ACTIVATE_CONFIRM, 'xuyou_cheng_lipan'],
        [ResponseType.SKILL_PICK_CARD, 'xuyou_cheng_lipan_backfire'],
        [ResponseType.SKILL_CHOOSE_TARGET, 'xuyou_cheng_qingxi'],
        [ResponseType.SKILL_CHOOSE_TARGET, 'xuyou_cheng_jinmie'],
        [ResponseType.SKILL_ACTIVATE_CONFIRM, 'dongzhuo_xing_xiongjin_self'],
        [ResponseType.SKILL_ACTIVATE_CONFIRM, 'dongzhuo_xing_xiongjin_other'],
        [ResponseType.SKILL_ACTIVATE_CONFIRM, 'dongzhuo_xing_baoxi'],
        [ResponseType.SKILL_PICK_CARD, 'dongzhuo_xing_baoxi_pick'],
        [ResponseType.SKILL_CHOOSE_TARGET, 'dongzhuo_xing_baoxi_target'],
        [ResponseType.SKILL_ACTIVATE_CONFIRM, 'xizhicai_mou_xinchuan'],
        [ResponseType.SKILL_CHOOSE_TARGET, 'xizhicai_mou_xinchuan_target'],
        [ResponseType.SKILL_PICK_CARD, 'xizhicai_mou_xinchuan_discard'],
        [ResponseType.SKILL_ACTIVATE_CONFIRM, 'xizhicai_mou_jinjin_name'],
        [ResponseType.SKILL_PICK_CARD, 'xizhicai_mou_jinjin_pick'],
        [ResponseType.SKILL_CHOOSE_TARGET, 'xizhicai_mou_jinjin_target'],
        [ResponseType.SKILL_CHOOSE_TARGET, 'xizhicai_mou_jinjin_holder'],
        [ResponseType.SKILL_CHOOSE_TARGET, 'xizhicai_mou_jinjin_return'],
        [ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhoubuyi_shiji'],
        [ResponseType.SKILL_PICK_CARD, 'zhoubuyi_shiji_use'],
        [ResponseType.SKILL_CHOOSE_TARGET, 'zhoubuyi_shiji_target'],
        [ResponseType.SKILL_CHOOSE_TARGET, 'zhoubuyi_shiji_holder'],
        [ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhoubuyi_silun'],
        [ResponseType.SKILL_PICK_CARD, 'zhoubuyi_silun_pick'],
        [ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhoubuyi_silun_place'],
        [ResponseType.SKILL_CHOOSE_TARGET, 'zhoubuyi_silun_field'],
        [ResponseType.SKILL_PICK_CARD, 'stab_discard'],
        [ResponseType.SKILL_PICK_CARD, 'lukai_xuanzhu_place'],
        [ResponseType.SKILL_ACTIVATE_CONFIRM, 'lukai_xuanzhu_name'],
        [ResponseType.SKILL_CHOOSE_TARGET, 'lukai_xuanzhu_slash_target'],
        [ResponseType.SKILL_CHOOSE_TARGET, 'lukai_xuanzhu_trick_target'],
        [ResponseType.SKILL_CHOOSE_TARGET, 'lukai_xuanzhu_holder'],
        [ResponseType.SKILL_CHOOSE_TARGET, 'lukai_xuanzhu_victim'],
        [ResponseType.SKILL_PICK_CARD, 'lukai_xuanzhu_discard'],
        [ResponseType.SKILL_ACTIVATE_CONFIRM, 'xizheng_danyi'],
        [ResponseType.SKILL_CHOOSE_TARGET, 'xizheng_wenkan_targets'],
        [ResponseType.SKILL_ACTIVATE_CONFIRM, 'xizheng_wenkan'],
        [ResponseType.SKILL_PICK_CARD, 'xizheng_wenkan_discard'],
    ]
    const miss = want
        .filter(([type, id]) => !keys.includes(`${type}|${id}`))
        .map(([type, id]) => `${type}|${id}`)
    check(`响应处理器全部可查（${want.length} 个 / 共 ${keys.length}）`,
        miss.length === 0 && keys.length >= 80, miss)
    check('响应路由：类型不符不命中',
        !getSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'manchong_junxing')
        && !!getSkillResponse(ResponseType.SKILL_PICK_CARD, 'manchong_junxing'))
    check('响应路由：未注册的 skillId 返回空',
        !getSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'no_such_skill'))
    check('响应路由：没有 skillId 时返回空',
        !getSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, undefined))
}

{
    // 技能第二阶段处理器：键是 skillId，一个技能一条
    const optIds = registeredOptionSkillIds()
    const want = [
        'wenyang_quedi', 'xunyu_jieming', 'jiangwan_jing_shengxi', 'zumao_juedi',
        'liubei_jie_rende_use', 'caochong_chengxiang', 'fuwan_moukui',
        'diaochan_jie_qiaoji', 'xunyou_zu_daojie', 'xuncai_zu_daojie', 'xunchen_zu_daojie',
    ]
    const miss = want.filter(id => !getSkillOption(id))
    check(`第二阶段处理器全部可查（${want.length} 个 / 共 ${optIds.length}）`,
        miss.length === 0 && optIds.length >= 60, miss)
    check('第二阶段路由：未注册的 skillId 返回空', !getSkillOption('no_such_skill'))
    check('第二阶段路由：没有 skillId 时返回空', !getSkillOption(undefined))
}

// ── 狭策（SP陈宫）：本阶段唯一的一张手牌用掉后，第二张查询与引擎必须同步拒绝
{
    const s = buildMatch(['chengong_sp', 'liubei', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 3)
    const cg = s.generals[s.activeGeneralIndex]
    s.turnSerial = 1
    cg.xiaceTurn = 1
    cg.hand = [
        card('xc1', BasicCardName.WINE, CardSuit.SPADE, 7),
        card('xc2', TrickCardName.DRAW_TWO, CardSuit.HEART, 5, CardCategory.TRICK),
    ]
    const before = cardUseInfo(s, HUMAN_PLAYER_ID, 'xc1')
    check('狭策：第一张手牌查询为可用', before.usable, before.reason)
    const use1 = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'xc1', targetIndices: [] } as any)
    check('狭策：第一张手牌引擎接受', !(use1 && 'error' in use1), use1)
    const after = cardUseInfo(s, HUMAN_PLAYER_ID, 'xc2')
    check('狭策：第二张手牌查询为不可用',
        !after.usable && String(after.reason).includes('狭策'), after.reason)
    const use2 = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'xc2', targetIndices: [] } as any)
    check('狭策：第二张手牌引擎拒绝', !!(use2 && 'error' in use2), use2)
}

finishChecks('出牌可用性对照')
