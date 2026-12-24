/**
 * 技能实现：SP诸葛亮 / 谋周瑜 / 界左慈 / SP甘宁 /
 * 星丁奉 / 星诸葛瑾 / 势赵云，共 14 个技能。
 *
 * 断言只锁「接线是否通、口径是否唯一」：
 *   - 7 名武将确实进了乱斗池，两个授予技能（狂暴 / 无谋）有定义；
 *   - 醉锋的「唯一花色」判据、奇袭的次数口径、振翼 / 尊谏的取牌与弃牌路径；
 *   - 燔心→狂暴/无谋的授予链与「对象死亡后改指」；
 *   - 役魂回到手牌 / 出牌即摸、武翊的四档阈值、翦羽与弘雅的触发条件；
 *   - 无谋在没有“暴怒”时确实让锦囊无效（这是它唯一的拒绝点）。
 */
import {
    BasicCardName, CardCategory, CardSuit, EquipmentCardName, EquipSlot, TrickCardName, TurnPhase,
} from 'sgsoffline-shared'
import { BRAWL_POOL_IDS, getSkillDefById } from '../../src/engine/generals'
import { handleRespond, handleUseCard, handleUseSkill } from '../../src/engine/game-actions'
import { clearEquipSlot, markCentralCard } from '../../src/engine/game-actions/base'
import {
    FANXIN_SKILLS, gainYihunCard, grantWuyiSkills, maybeBingquPrep, maybeDangchenActionStart,
    maybeFanxinGameStart, maybeFanxinTargetDied, maybeFanxinTurnStart, maybeFenweiEnd, maybeHongyaDefer,
    maybeYihunChoose, maybeYihunDraw, noteWuyiBasic, noteZhenyiUsedName, qixiQuota, quHandCardBlocked,
} from '../../src/engine/game-actions/zhugeliang-sp-skills'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { skillScoreOf } from '../../src/engine/local-ai'
import { respondSkillPickCard } from '../../src/engine/ai-respond-targets'
import { pendingCtx } from '../../src/engine/pending-context'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'

console.log('[技能实现：接入与技能口径]')
{
    for (const id of ['zhugeliang_sp', 'zhouyu_mou', 'zuoci_jie', 'ganning_sp',
        'dingfeng_xing', 'zhugejin_xing', 'zhaoyun_shi']) {
        check(`${id} 在乱斗池`, BRAWL_POOL_IDS.includes(id))
    }
    for (const id of FANXIN_SKILLS) {
        check(`授予技能 ${id} 有定义`, !!getSkillDefById(id))
    }
}

console.log('[SP诸葛亮：并驱 / 燔心]')
{
    const s = build(['zhugeliang_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2801)
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.TURN_START
    const zl = s.generals[3]
    zl.hand = [
        card('bq1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('bq2', BasicCardName.DODGE, CardSuit.HEART, 4),
    ]
    check('并驱：准备阶段排上询问', maybeBingquPrep(s, zl) === true && !!findPending(s, 'zhugeliang_sp_bingqu'))
    check('并驱：空手牌不询问', (() => {
        zl.hand = []
        const s2 = build(['zhugeliang_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2802)
        s2.pendingResponseQueue = []
        return maybeBingquPrep(s2, s2.generals[3]) === false
    })())

    // 燔心：授予「狂暴」「无谋」
    const s3 = build(['zhugeliang_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2803)
    s3.pendingResponseQueue = []
    check('燔心：游戏开始时排上询问', maybeFanxinGameStart(s3) === true && !!findPending(s3, 'zhugeliang_sp_fanxin'))
    const zl3 = s3.generals[3]
    handleRespond(s3, HUMAN_PLAYER_ID, { action: 'confirm' })
    check('燔心：进入选人', !!findPending(s3, 'zhugeliang_sp_fanxin_target'))
    handleRespond(s3, HUMAN_PLAYER_ID, { targetIndex: 0 })
    const victim = s3.generals[0]
    check('燔心：目标获得两个技能',
        FANXIN_SKILLS.every((id) => (victim.acquiredSkills ?? []).includes(id)),
        victim.acquiredSkills)
    check('燔心：目标获得 2 枚“暴怒”', victim.fanxinBaoNu === 2, victim.fanxinBaoNu)
    check('燔心：同一角色不被重复指定', maybeFanxinGameStart(s3) === false)
    check('燔心：目标回合开始时排上移去询问',
        maybeFanxinTurnStart(s3, victim) === true && !!findPending(s3, 'zhugeliang_sp_fanxin_take'))
    s3.pendingResponseQueue = []
    maybeFanxinTargetDied(s3, victim)
    check('燔心：对象死亡后可改指他人', !!findPending(s3, 'zhugeliang_sp_fanxin'))
}

console.log('[谋周瑜：醉锋 / 顾曲]')
{
    const s = build(['zhouyu_mou', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2804)
    s.pendingResponseQueue = []
    s.turnSerial = 1
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.deck = [card('zf-d1', BasicCardName.DODGE, CardSuit.CLUB, 9)]
    const zy = s.generals[3]
    zy.hand = [
        card('zf-h1', BasicCardName.ATTACK, CardSuit.HEART, 7),
        card('zf-h2', BasicCardName.DODGE, CardSuit.HEART, 8),
    ]
    zy.maxHp = 4
    const target = s.generals[0]
    target.hand = [
        card('zf-t1', BasicCardName.PEACH, CardSuit.SPADE, 6),
        card('zf-t2', BasicCardName.DODGE, CardSuit.DIAMOND, 3),
    ]
    const dup = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'zhouyu_mou_zuifeng', targetIndices: [0], cardIds: ['zf-h1'],
    } as any)
    check('醉锋：同花色有两张时拒绝', !!dup && !!dup.error, dup)
    zy.hand = [card('zf-h3', BasicCardName.ATTACK, CardSuit.SPADE, 5), card('zf-h4', BasicCardName.PEACH, CardSuit.HEART, 6)]
    const use = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'zhouyu_mou_zuifeng', targetIndices: [0], cardIds: ['zf-h3'],
    } as any)
    check('醉锋：弃牌后排上亮牌询问', !use && !!findPending(s, 'zhouyu_mou_zuifeng_pick'), use)
    check('醉锋：已弃置该牌', zy.hand.length === 1, zy.hand.length)
    const hpBefore = target.hp
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', cardIds: ['zf-t1'] })
    check('醉锋：花色相同造成 1 点火焰伤害', target.hp === hpBefore - 1, target.hp)
    check('顾曲：被展示的牌记为“阙”', (zy.quCardIds ?? []).includes('zf-t1'), zy.quCardIds)
    check('顾曲：该牌成为目标唯一可用牌',
        !!quHandCardBlocked(s, target, target.hand.find((c) => c.id === 'zf-t2')!),
        quHandCardBlocked(s, target, target.hand.find((c) => c.id === 'zf-t2')!))
    check('顾曲：阙本身不受限',
        !quHandCardBlocked(s, target, target.hand.find((c) => c.id === 'zf-t1')!))
}

console.log('[醉锋：无效选牌不吞询问 + AI 从目标手牌里挑牌]')
{
    const s = build(['zhouyu_mou', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2818)
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.turnSerial = 1
    const zy = s.generals[3]
    zy.maxHp = 4
    zy.hand = [card('zf2-h1', BasicCardName.ATTACK, CardSuit.SPADE, 5),
        card('zf2-h2', BasicCardName.PEACH, CardSuit.HEART, 6)]
    const tgt = s.generals[0]
    tgt.hand = [card('zf2-t1', BasicCardName.PEACH, CardSuit.SPADE, 6),
        card('zf2-t2', BasicCardName.DODGE, CardSuit.DIAMOND, 3)]
    handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'zhouyu_mou_zuifeng', targetIndices: [0], cardIds: ['zf2-h1'],
    } as any)
    check('醉锋：亮牌询问已入队', !!findPending(s, 'zhouyu_mou_zuifeng_pick'))
    const bad = handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', cardIds: ['nope'] }) as any
    check('醉锋：无效牌返回错误但不吞掉询问',
        !!bad && !!bad.error && !!findPending(s, 'zhouyu_mou_zuifeng_pick'), JSON.stringify(bad))
    // AI 侧：候选牌在目标手里，通用池（自己手牌 ∩ 候选）是空的，必须走专属分支
    const pend = findPending(s, 'zhouyu_mou_zuifeng_pick')!
    const payload: any = {}
    respondSkillPickCard(s, HUMAN_PLAYER_ID, pendingCtx(pend) as any, 3, payload)
    check('醉锋：AI 从目标手牌里挑出合法牌',
        Array.isArray(payload.cardIds) && payload.cardIds.length === 1
        && tgt.hand.some((c) => c.id === payload.cardIds[0]), JSON.stringify(payload))
}

console.log('[SP甘宁：奇袭 / 奋威]')
{
    const s = build(['ganning_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2805)
    s.pendingResponseQueue = []
    s.discard = []
    s.turnSerial = 1
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    const gn = s.generals[3]
    gn.hand = [
        card('qx1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('qx2', BasicCardName.PEACH, CardSuit.HEART, 6),
    ]
    s.generals[0].hand = [card('qx-t1', BasicCardName.DODGE, CardSuit.CLUB, 5)]
    s.deck = [card('qx-d1', BasicCardName.DODGE, CardSuit.HEART, 8)]
    check('奇袭：起始额度为 1', qixiQuota(s, gn) === 1, qixiQuota(s, gn))
    const red = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'ganning_sp_qixi', targetIndices: [0], cardIds: ['qx2'],
    } as any)
    check('奇袭：任意一张牌都能当【过河拆桥】', red === undefined, red)
    check('奇袭：额度用掉一次', gn.qixiUsedThisTurn === 1, gn.qixiUsedThisTurn)

    const s2 = build(['ganning_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2806)
    s2.pendingResponseQueue = []
    s2.turnPhase = TurnPhase.TURN_END
    s2.activeGeneralIndex = 3
    s2.turnSerial = 2
    s2.generals[3].qixiBaseline = 0
    s2.discard = [
        card('fw1', BasicCardName.ATTACK, CardSuit.CLUB, 4, CardCategory.BASIC, { discardTurn: 2 }),
        card('fw2', BasicCardName.ATTACK, CardSuit.HEART, 9, CardCategory.BASIC, { discardTurn: 2 }),
    ]
    s2.discard.forEach((c) => markCentralCard(s2, c))
    s2.generals[0].hand = [card('fw-t', BasicCardName.DODGE, CardSuit.HEART, 3)]
    check('奋威：弃牌堆有本回合的【杀】时排上询问',
        maybeFenweiEnd(s2, s2.generals[3]) === true && !!findPending(s2, 'ganning_sp_fenwei'))
}

console.log('[星丁奉：荡尘 / 翦羽]')
{
    const s = build(['dingfeng_xing', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2807)
    s.pendingResponseQueue = []
    s.turnSerial = 3
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    const df = s.generals[3]
    df.hand = [card('dc-h', BasicCardName.ATTACK, CardSuit.SPADE, 3)]
    s.generals[0].hand = [card('dc-t', BasicCardName.PEACH, CardSuit.HEART, 4)]
    check('荡尘：出牌阶段开始时排上询问',
        maybeDangchenActionStart(s, df) === true && !!findPending(s, 'dingfeng_xing_dangchen'))

    // 翦羽：星丁奉的回合内，其他角色失去装备区的牌后摸一张
    const s2 = build(['dingfeng_xing', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2808)
    s2.pendingResponseQueue = []
    s2.activeGeneralIndex = 3
    s2.deck = [card('jy-d', BasicCardName.DODGE, CardSuit.HEART, 5)]
    const jianyuOwner = s2.generals[3]
    jianyuOwner.hand = []
    const other = s2.generals[0]
    other.equip[EquipSlot.WEAPON] = card('jy-e', EquipmentCardName.CROSSBOW, CardSuit.CLUB, 1,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 1 })
    clearEquipSlot(s2, other, EquipSlot.WEAPON)
    check('翦羽：其他角色失去装备后摸一张', jianyuOwner.hand.length === 1, jianyuOwner.hand.length)
}

console.log('[星诸葛瑾：尊谏 / 弘雅]')
{
    const s = build(['zhugejin_xing', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2809)
    s.pendingResponseQueue = []
    s.turnSerial = 4
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.deck = Array.from({ length: 8 }, (_, k) =>
        card(`zj-d${k}`, BasicCardName.DODGE, CardSuit.CLUB, (k % 9) + 2))
    const zj = s.generals[3]
    zj.hand = [
        card('zj-h1', BasicCardName.ATTACK, CardSuit.HEART, 7),
        card('zj-h2', BasicCardName.DODGE, CardSuit.HEART, 8),
        card('zj-h3', BasicCardName.PEACH, CardSuit.SPADE, 3),
    ]
    const ally = s.generals[4]
    ally.hand = []
    const before = ally.hand.length
    const use = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'zhugejin_xing_zunjian', targetIndices: [4], cardIds: ['zj-h1'],
    } as any)
    check('尊谏：弃一整个花色后排上结算', !use, use)
    check('尊谏：该花色全部弃置', zj.hand.length === 1, zj.hand.length)
    check('尊谏：令目标摸牌', ally.hand.length > before, ally.hand.length)
    const again = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'zhugejin_xing_zunjian', targetIndices: [4], cardIds: ['zj-h1'],
    } as any)
    check('尊谏：同花色本阶段不能再用', !!again && !!again.error, again)

    // 弘雅：成为其他角色牌的目标时询问是否重铸，确认后挑一张点数更大的手牌
    const s2 = build(['zhugejin_xing', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2810)
    s2.pendingResponseQueue = []
    s2.roundSerial = 5
    s2.deck = Array.from({ length: 8 }, (_, k) =>
        card(`hy-d${k}`, BasicCardName.DODGE, CardSuit.HEART, (k % 9) + 2))
    const hy = s2.generals[3]
    hy.hand = [
        card('hy1', BasicCardName.ATTACK, CardSuit.SPADE, 10),
        card('hy2', BasicCardName.DODGE, CardSuit.CLUB, 2),
    ]
    const attacker = s2.generals[0]
    attacker.hand = [card('hy-s', BasicCardName.ATTACK, CardSuit.SPADE, 5)]
    s2.turnPhase = TurnPhase.ACTION
    s2.activeGeneralIndex = 0
    const useHy = handleUseCard(s2, AI_PLAYER_ID, { cardId: 'hy-s', targetIndices: [3] } as any)
    check('弘雅：成为目标时挂起询问', !useHy && !!findPending(s2, 'zhugejin_xing_hongya'), useHy)
    check('弘雅：询问带确认/放弃两个选项',
        (findPending(s2, 'zhugejin_xing_hongya')?.context.options as unknown[] | undefined)?.length === 2)
    handleRespond(s2, HUMAN_PLAYER_ID, { action: 'confirm' })
    const hyPick = findPending(s2, 'zhugejin_xing_hongya_pick')
    check('弘雅：确认后进入挑牌', !!hyPick, !!hyPick)
    check('弘雅：候选只含点数更大的手牌',
        (hyPick?.context.candidateCardIds as string[] | undefined)?.join() === 'hy1',
        (hyPick?.context.candidateCardIds as string[] | undefined)?.join())
    handleRespond(s2, HUMAN_PLAYER_ID, { cardIds: ['hy1'] })
    check('弘雅：挑牌后询问清空且目标被剔除',
        s2.pendingResponseQueue.length === 0 && !attacker.hand.some(c => c.id === 'hy-s'),
        s2.pendingResponseQueue.length)
    check('弘雅：无其他目标时整张牌取消', s2.discard.some(c => c.id === 'hy-s'))
    check('弘雅：一轮只问一次',
        maybeHongyaDefer(s2, attacker, card('hy-s2', BasicCardName.ATTACK, CardSuit.SPADE, 5),
            [hy], {}, [3]) === false)

    // AOE（南蛮入侵）也对每个目标分别问：目标下标由 targetIndices 给出
    const s3 = build(['zhugejin_xing', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2813)
    s3.pendingResponseQueue = []
    s3.roundSerial = 6
    s3.turnPhase = TurnPhase.ACTION
    s3.activeGeneralIndex = 0
    s3.deck = Array.from({ length: 8 }, (_, k) =>
        card(`hy-aoe-d${k}`, BasicCardName.DODGE, CardSuit.CLUB, (k % 9) + 2))
    const hy3 = s3.generals[3]
    hy3.hand = [card('hy3a', BasicCardName.ATTACK, CardSuit.HEART, 12)]
    s3.generals[0].hand = [card('hy3-s', TrickCardName.BARBARIANS, CardSuit.SPADE, 4,
        CardCategory.TRICK, { trickType: 'instant' })]
    const useAoe = handleUseCard(s3, AI_PLAYER_ID, { cardId: 'hy3-s', targetIndices: [3, 4, 5] } as any)
    check('弘雅：AOE 逐个目标询问', !useAoe && !!findPending(s3, 'zhugejin_xing_hongya'), useAoe)
    handleRespond(s3, HUMAN_PLAYER_ID, { action: 'confirm' })
    check('弘雅：AOE 确认后进入挑牌',
        !!findPending(s3, 'zhugejin_xing_hongya_pick'))
    handleRespond(s3, HUMAN_PLAYER_ID, { cardIds: ['hy3a'] })
    check('弘雅：AOE 挑牌后不再挂弘雅询问',
        !findPending(s3, 'zhugejin_xing_hongya') && !findPending(s3, 'zhugejin_xing_hongya_pick'))
}

console.log('[界左慈：役魂 / 新生]')
{
    const s = build(['zuoci_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2811)
    s.pendingResponseQueue = []
    s.deck = [
        card('yh-d1', BasicCardName.PEACH, CardSuit.HEART, 4),
        card('yh-d2', BasicCardName.DODGE, CardSuit.HEART, 6),
    ]
    check('役魂：游戏开始时排上花色选择', maybeYihunChoose(s) === true && !!findPending(s, 'zuoci_jie_yihun_choose'))
    const zc = s.generals[3]
    handleRespond(s, HUMAN_PLAYER_ID, { action: String(CardSuit.HEART) })
    check('役魂：记录花色', zc.yihunSuit === CardSuit.HEART, zc.yihunSuit)
    check('役魂：获得一张该花色的牌', zc.hand.length === 1 && zc.hand[0].suit === CardSuit.HEART, zc.hand.map((c) => c.id))
    const n = zc.hand.length
    maybeYihunDraw(s, zc, card('yh-used', BasicCardName.ATTACK, CardSuit.HEART, 3))
    check('役魂：使用/打出该花色摸一张', zc.hand.length === n + 1, zc.hand.length)
    gainYihunCard(s, zc, '测试')
    check('役魂：同花色牌源用尽后不报错', zc.hand.length >= n + 1, zc.hand.length)
    // 新生：授予的技能发动一次后失去（用制衡这条最普通的主动技验证）
    const xsCard = zc.hand[0]
    zc.xinshengGranted = ['sunquan_zhiheng']
    zc.acquiredSkills = ['sunquan_zhiheng']
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    const xsUse = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'sunquan_zhiheng', cardIds: [xsCard.id],
    } as any)
    check('新生：可用授予的主动技', !xsUse, xsUse)
    check('新生：发动后失去该技能',
        !(zc.acquiredSkills ?? []).includes('sunquan_zhiheng')
        && !(zc.xinshengGranted ?? []).includes('sunquan_zhiheng'),
        (zc.acquiredSkills ?? []).join())
    check('新生：失去后不能再发动',
        !!handleUseSkill(s, HUMAN_PLAYER_ID, {
            skillId: 'sunquan_zhiheng', cardIds: [xsCard.id],
        } as any))
}

console.log('[势赵云：武翊 / 振翼]')
{
    const s = build(['zhaoyun_shi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2812)
    s.pendingResponseQueue = []
    s.turnSerial = 6
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    const zy = s.generals[3]
    noteWuyiBasic(zy, card('wy1', BasicCardName.ATTACK, CardSuit.SPADE, 3))
    grantWuyiSkills(s, zy)
    check('武翊：1 个基本牌名解锁【龙胆】', (zy.acquiredSkills ?? []).includes('zhaoyun_longdan'), zy.acquiredSkills)
    noteWuyiBasic(zy, card('wy2', BasicCardName.DODGE, CardSuit.HEART, 4))
    grantWuyiSkills(s, zy)
    check('武翊：2 个基本牌名解除【杀】的次数限制', zy.wuyiNoLimit === true)
    noteWuyiBasic(zy, card('wy3', BasicCardName.PEACH, CardSuit.HEART, 5))
    grantWuyiSkills(s, zy)
    check('武翊：3 个基本牌名解锁【龙魂】', (zy.acquiredSkills ?? []).includes('zhaoyun_shen_longhun'), zy.acquiredSkills)
    noteWuyiBasic(zy, card('wy4', BasicCardName.WINE, CardSuit.SPADE, 9))
    grantWuyiSkills(s, zy)
    check('武翊：4 个基本牌名手牌上限固定为 4', zy.handLimitOverride === 4, zy.handLimitOverride)
    noteWuyiBasic(zy, card('wy5', BasicCardName.ATTACK, CardSuit.CLUB, 8))
    check('武翊：同名基本牌不重复计数', (zy.wuyiBasicNames ?? []).length === 4, zy.wuyiBasicNames)

    // 振翼：弃一张牌，从牌堆 / 弃牌堆取一张牌名不同的非装备牌
    const s2 = build(['zhaoyun_shi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2813)
    s2.pendingResponseQueue = []
    s2.turnSerial = 7
    s2.turnPhase = TurnPhase.ACTION
    s2.activeGeneralIndex = 3
    const zy2 = s2.generals[3]
    zy2.hand = [card('zy-h1', BasicCardName.DODGE, CardSuit.CLUB, 2)]
    s2.deck = [card('zy-d1', BasicCardName.PEACH, CardSuit.HEART, 6)]
    const use = handleUseSkill(s2, HUMAN_PLAYER_ID, {
        skillId: 'zhaoyun_shi_zhenyi', cardIds: ['zy-h1'],
    } as any)
    check('振翼：弃牌后排上取牌询问', !use && !!findPending(s2, 'zhaoyun_shi_zhenyi_pick'), use)
    // AI 侧的取牌负载：振翼的候选在牌堆 / 弃牌堆，不在自己手里。通用池（self.hand ∩ 候选）
    // 必为空，AI 以前发不出 cardIds → 引擎以「请选择一张牌」驳回并弹掉 pending，自对弈里
    // 表现为成对的「请选择一张牌 / 当前没有待响应的事件」。这条断言锁住「AI 真能发负载」。
    {
        const zyAiPayload: Record<string, unknown> = {}
        respondSkillPickCard(
            s2, HUMAN_PLAYER_ID,
            { skillId: 'zhaoyun_shi_zhenyi_pick', candidateCardIds: ['zy-d1'], count: 1 } as any,
            3, zyAiPayload,
        )
        check('振翼：AI 从牌堆发出取牌负载',
            Array.isArray(zyAiPayload.cardIds) && zyAiPayload.cardIds[0] === 'zy-d1', zyAiPayload)
    }
    // 只有「使用或打出」的牌名计入；弃置的代价不算
    noteZhenyiUsedName(zy2, card('zy-u1', BasicCardName.DODGE, CardSuit.HEART, 4))
    check('振翼：使用/打出过的牌名记入已用', (zy2.zhanyiUsedNames ?? []).includes(BasicCardName.DODGE), zy2.zhanyiUsedNames)
    handleRespond(s2, HUMAN_PLAYER_ID, { action: 'confirm', cardIds: ['zy-d1'] })
    check('振翼：获得所选的牌', zy2.hand.some((c) => c.id === 'zy-d1'), zy2.hand.map((c) => c.id))
    const again = handleUseSkill(s2, HUMAN_PLAYER_ID, {
        skillId: 'zhaoyun_shi_zhenyi', cardIds: ['zy-d1'],
    } as any)
    check('振翼：出牌阶段限一次（第二次被拒）', !!again && 'error' in again, again)

    // 只能获取基本牌或普通锦囊牌：延时锦囊与装备牌都不可选，且没有合法候选时不能先扣弃牌
    const s3 = build(['zhaoyun_shi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2815)
    s3.pendingResponseQueue = []
    s3.turnSerial = 9
    s3.turnPhase = TurnPhase.ACTION
    s3.activeGeneralIndex = 3
    const zy3 = s3.generals[3]
    zy3.hand = [card('zy3-h1', BasicCardName.DODGE, CardSuit.CLUB, 2)]
    s3.deck = [card('zy3-le', TrickCardName.OVERINDULGENCE, CardSuit.HEART, 6, CardCategory.TRICK)]
    s3.discard = [card('zy3-eq', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6, CardCategory.EQUIPMENT)]
    const noCand = handleUseSkill(s3, HUMAN_PLAYER_ID, {
        skillId: 'zhaoyun_shi_zhenyi', cardIds: ['zy3-h1'],
    } as any)
    check('振翼：只能获取基本牌或普通锦囊牌',
        !!noCand && 'error' in noCand && zy3.hand.some((c: any) => c.id === 'zy3-h1') && !zy3.zhenyiUsesPhase,
        { noCand, hand: zy3.hand.map((c: any) => c.id), used: zy3.zhenyiUsesPhase })
    s3.deck = [card('zy3-duel', TrickCardName.DUEL, CardSuit.SPADE, 7, CardCategory.TRICK)]
    const use3 = handleUseSkill(s3, HUMAN_PLAYER_ID, {
        skillId: 'zhaoyun_shi_zhenyi', cardIds: ['zy3-h1'],
    } as any)
    const pick3 = findPending(s3, 'zhaoyun_shi_zhenyi_pick')
    check('振翼：普通锦囊牌可以获取，装备牌被排除',
        !use3 && !!pick3 && (pendingCtx(pick3).candidateCardIds as string[]).includes('zy3-duel')
        && !(pendingCtx(pick3).candidateCardIds as string[]).includes('zy3-eq'), { use3, queue: queue(s3) })
    // 弃置装备区的牌同样满足「弃置一张牌」
    const s4 = build(['zhaoyun_shi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2816)
    s4.pendingResponseQueue = []
    s4.turnSerial = 10
    s4.turnPhase = TurnPhase.ACTION
    s4.activeGeneralIndex = 3
    const zy4 = s4.generals[3]
    zy4.hand = []
    zy4.equip.weapon = card('zy4-w', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6, CardCategory.EQUIPMENT)
    s4.deck = [card('zy4-peach', BasicCardName.PEACH, CardSuit.HEART, 6)]
    const use4 = handleUseSkill(s4, HUMAN_PLAYER_ID, {
        skillId: 'zhaoyun_shi_zhenyi', cardIds: ['zy4-w'],
    } as any)
    check('振翼：可以弃置装备区里的牌',
        !use4 && !zy4.equip.weapon && !!findPending(s4, 'zhaoyun_shi_zhenyi_pick'), { use4, queue: queue(s4) })
}

console.log('[无谋：没有“暴怒”时锦囊无效]')
{
    const s = build(['caocao', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'machao'], 2814)
    s.pendingResponseQueue = []
    s.turnSerial = 8
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    const cc = s.generals[3]
    cc.acquiredSkills = ['shenlvbu_wumou']
    cc.hand = [card('wm-1', TrickCardName.DISMANTLE, CardSuit.SPADE, 4, CardCategory.TRICK)]
    s.generals[4].hand = [card('wm-t', BasicCardName.DODGE, CardSuit.HEART, 3)]
    const noMark = handleUseCard(s, HUMAN_PLAYER_ID, {
        cardId: 'wm-1', targetIndices: [4],
    } as any)
    check('无谋：无“暴怒”时此牌无效', !!noMark && String(noMark.error ?? '').includes('无谋'), noMark)
    cc.fanxinBaoNu = 1
    const withMark = handleUseCard(s, HUMAN_PLAYER_ID, {
        cardId: 'wm-1', targetIndices: [4],
    } as any)
    check('无谋：有“暴怒”时消耗 1 枚', !withMark, withMark)
    check('无谋：标记已扣减', cc.fanxinBaoNu === 0, cc.fanxinBaoNu)
}

console.log('[AI：主动技都进了报价表]')
{
    // skillScoreOf 只认显式登记，缺一条就会退到默认 6 分，选将时白拿一个技能
    check('SP甘宁奇袭/奋威有评分', skillScoreOf('ganning_sp_qixi') > 6 && skillScoreOf('ganning_sp_fenwei') > 6)
    check('谋周瑜醉锋/顾曲有评分', skillScoreOf('zhouyu_mou_zuifeng') > 6 && skillScoreOf('zhouyu_mou_guqu') > 6)
}

finishChecks('SP诸葛亮等 7 名武将检查')

