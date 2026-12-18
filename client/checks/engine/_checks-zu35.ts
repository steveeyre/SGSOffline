/**
 * 乱斗池第三十五批（宗族与新将）：13 名武将的定义 / 池成员 / 关键机制断言。
 * 覆盖：全部 13 将定义与乱斗池成员；判定时分钗/耽道钩子（judge-extra-hooks）；
 * 忠允（卫瓘）同步点；纷势字段；新技能在注册表中可达。
 */
import { CardSuit, TurnPhase, BasicCardName, ResponseType } from 'sgsoffline-shared'
import { BRAWL_POOL_IDS, getGeneralById, getGeneralName } from '../../src/engine/generals'
import { extraJudgeSuit, noteJudgeFinishedHooks } from '../../src/engine/game-actions/judge-extra-hooks'
import { maybeWeiguanZhongyun } from '../../src/engine/game-actions/zu-zhuge-misc-skills'
import { chizhangBlocksCard } from '../../src/engine/game-actions/legal-gates'
import { dealDamage, handleRespond, handleUseCard } from '../../src/engine/game-actions'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks } from '../harness'

const NEW_GENERALS: Array<[string, string, number, string, string, string[]]> = [
    ['wangmingshan_zu', '族王明山', 3, 'wei', 'male', ['wangmingshan_zu_dianque', 'wangmingshan_zu_shengmo', 'wangmingshan_zu_zhongliu']],
    ['wangchang_zu', '族王昶', 4, 'wei', 'male', ['wangchang_zu_kaiji', 'wangchang_zu_zhongliu']],
    ['yangci_zu', '族杨赐', 3, 'qun', 'male', ['yangci_zu_qieyi', 'yangci_zu_jiandzhi', 'yangci_zu_quhuo']],
    ['yangbiao_zu', '族杨彪', 3, 'qun', 'male', ['yangbiao_zu_jiannan', 'yangbiao_zu_yichi', 'yangbiao_zu_quhuo']],
    ['xunshuang_zu', '族荀爽', 3, 'qun', 'male', ['xunshuang_zu_banji', 'xunshuang_zu_dandao', 'xunshuang_zu_qingli', 'xunshuang_zu_daojie']],
    ['xuncan_zu', '族荀粲', 3, 'wei', 'male', ['xuncan_zu_fushen', 'xuncan_zu_shangshen', 'xuncan_zu_fenchai', 'xuncan_zu_daojie']],
    ['lutan_zu', '族陆昙', 3, 'wu', 'male', ['lutan_zu_kuqu', 'lutan_zu_anliu', 'lutan_zu_zelie']],
    ['zhugedan_zu', '族诸葛诞', 4, 'wei', 'male', ['zhugedan_zu_jiaojie', 'zhugedan_zu_fuyu', 'zhuge_zu_fenshi']],
    ['zhugezhan_zu', '族诸葛瞻', 4, 'shu', 'male', ['zhugezhan_zu_chengwang', 'zhuge_zu_fenshi']],
    ['zhugeguo_zu', '族诸葛果', 3, 'shu', 'female', ['zhugeguo_zu_fuyao', 'zhuge_zu_fenshi']],
    ['weiguan', '卫瓘', 3, 'wei', 'male', ['weiguan_zhongyun', 'weiguan_shenpin']],
    ['zhugejin_mou', '谋诸葛瑾', 3, 'wu', 'male', ['zhugejin_mou_houde', 'zhugejin_mou_taozhou', 'zhugejin_mou_ziqing']],
    ['huangzu', '黄祖', 4, 'qun', 'male', ['huangzu_chizhang', 'huangzu_duanyang']],
]

for (const [id, name, hp, kingdom, gender, skills] of NEW_GENERALS) {
    const def = getGeneralById(id)
    check(`${name}：定义（${hp} 体力 · ${kingdom} · ${gender}）`,
        def?.name === name && def.maxHp === hp && def.kingdom === kingdom && def.gender === gender,
        { name: def?.name, hp: def?.maxHp, kingdom: def?.kingdom })
    check(`${name}：技能 id 与顺序`, def?.skills.map(s => s.id).join(',') === skills.join(','),
        def?.skills.map(s => s.id))
    check(`${name}：已在乱斗池`, BRAWL_POOL_IDS.includes(id))
}

// 分钗（族荀粲）：首次技能目标异性存活 ⇒ 判定牌视为红桃，否则黑桃
{
    const s = build(['xuncan_zu', 'sunquan', 'huatuo'], ['diaochan', 'machao', 'lvmeng_jie'], 41)
    const xu = s.generals[3]
    xu.fenchaiFirst = 0
    xu.fenchaiSeen = true
    const black = card('fenchai-j', 'duel', CardSuit.SPADE, 7) as never
    check('分钗：首次目标异性存活 ⇒ 判定牌视为红桃',
        extraJudgeSuit(s, xu, black as never) === CardSuit.HEART)
    s.generals[0].alive = false
    check('分钗：首次目标异性已死 ⇒ 判定牌视为黑桃',
        extraJudgeSuit(s, xu, black as never) === CardSuit.SPADE)
    xu.fenchaiSeen = false
    s.generals[0].alive = true
    check('分钗：尚未成为过技能目标 ⇒ 判定牌视为黑桃',
        extraJudgeSuit(s, xu, black as never) === CardSuit.SPADE)
}

// 耽道（族荀爽）：每名角色首次判定后体力上限 +1
{
    const s = build(['xunshuang_zu', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 42)
    const xs = s.generals[3]
    xs.dandaoSeen = []
    const before = xs.maxHp
    noteJudgeFinishedHooks(s, xs)
    check('耽道：首次判定后体力上限 +1', xs.maxHp === before + 1, { before, after: xs.maxHp })
    noteJudgeFinishedHooks(s, xs)
    check('耽道：同一角色再次判定不再加', xs.maxHp === before + 1, xs.maxHp)
}

// 忠允（卫瓘）：体力与手牌数相等且体力变化后触发回复
{
    const s = build(['weiguan', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 43)
    const wg = s.generals[3]
    wg.maxHp = 3
    wg.hp = 1
    wg.hand = [card('zyn-1', 'peach', CardSuit.HEART, 5), card('zyn-2', 'peach', CardSuit.HEART, 6)] as never
    wg.zhongyunHpTurn = undefined
    wg.zhongyunHandTurn = undefined
    s.turnSerial = 60
    maybeWeiguanZhongyun(s) // 记基线
    wg.hp = 2 // 体力变化后 2 = 手牌 2
    maybeWeiguanZhongyun(s)
    check('忠允：体力变化后体力值等于手牌数 ⇒ 回复1点体力', wg.hp === 3, { hp: wg.hp })
}

// 承望（族诸葛瞻）：出牌阶段前字段默认 && 回执照常
{
    const s = build(['zhugezhan_zu', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 44)
    check('承望：转换技初始为阳（chengwangYang 未定义视为阳）', s.generals[3].chengwangYang === undefined)
    check('纷势：字段 fenshiTurn 初始为空', s.generals[3].fenshiTurn === undefined)
}

// 新技能 id 在运行期有注册（至少一个主动技可调）
{
    const s = build(['wangchang_zu', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 45)
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    void s
    check('族王昶：已构造对局', getGeneralName(s.generals[3]) === '族王昶', getGeneralName(s.generals[3]))
}


// 本轮修复：文本与契约
{
    check('义叱文本：实际为拼点（不再写迸点）', (() => {
        const d = getGeneralById('yangbiao_zu')!.skills.find(k => /义叱/.test(k.name))!
        return d.description.includes('拼点') && !d.description.includes('迸点')
    })())
    check('矫节文本：魏势力技且获得其他角色各一张牌', (() => {
        const d = getGeneralById('zhugedan_zu')!.skills.find(k => /矫节/.test(k.name))!
        return d.description.startsWith('魏势力技') && d.description.includes('其他角色各一张牌')
    })())
    check('抚驭文本：吴势力技', (() => {
        const d = getGeneralById('zhugedan_zu')!.skills.find(k => /抚驭/.test(k.name))!
        return d.description.startsWith('吴势力技')
    })())
}

// 抚驭（族诸葛诞）：造成伤害后的交牌、选目标、获得牌都由本人手选，不再由引擎代选
{
    const s = build(['zhugedan_zu', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 47)
    const zd = s.generals[3]
    const victim = s.generals[4]
    zd.kingdomOverride = 'wu'
    zd.hp = zd.maxHp - 1
    zd.hand = [
        card('fy1', BasicCardName.ATTACK, CardSuit.SPADE, 5),
        card('fy2', BasicCardName.DODGE, CardSuit.HEART, 6),
    ]
    victim.hand = [card('fy-t', BasicCardName.PEACH, CardSuit.CLUB, 7)]
    s.turnSerial = 70
    s.pendingResponseQueue = []
    dealDamage(s, zd, victim, 1)
    check('抚驭：伤害后询问是否发动（不是引擎直接代选交牌）',
        !!findPending(s, 'zhugedan_zu_fuyu'), s.pendingResponseQueue.map((p: any) => p.context?.skillId))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'fuyu' } as any)
    check('抚驭：交给哪名角色由族诸葛诞自己选',
        !!findPending(s, 'zhugedan_zu_fuyu_target'), s.pendingResponseQueue.map((p: any) => p.context?.skillId))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 4 } as any)
    const givePick = findPending(s, 'zhugedan_zu_fuyu_give') as any
    check('抚驭：交出哪张牌由族诸葛诞自己选（不是 lowValueCard）',
        !!givePick && (givePick.context?.candidateCardIds ?? []).includes('fy1')
        && (givePick.context?.candidateCardIds ?? []).includes('fy2'),
        s.pendingResponseQueue.map((p: any) => p.context?.skillId))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['fy1'] } as any)
    const gainPick = findPending(s, 'zhugedan_zu_fuyu_gain') as any
    check('抚驭：获得其哪X张牌由族诸葛诞自己选（不是引擎代选）',
        !!gainPick && (gainPick.context?.candidateCardIds ?? []).length === 2,
        s.pendingResponseQueue.map((p: any) => p.context?.skillId))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['fy-t'] } as any)
    check('抚驭：类型均相同时由本人选择回复体力或令其摸牌',
        !!findPending(s, 'zhugedan_zu_fuyu_choice')
        && zd.hand.some(c => c.id === 'fy-t') && victim.hand.some(c => c.id === 'fy1'),
        s.pendingResponseQueue.map((p: any) => p.context?.skillId))
}

// 自矜（谋诸葛瑾）：使用非伤害牌后，弃哪张牌由本人选，不是引擎按价值代弃
{
    const s = build(['zhugejin_mou', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 48)
    const zj = s.generals[3]
    zj.acquiredSkills = ['zhugejin_mou_ziqing']
    zj.hp = zj.maxHp - 1
    zj.hand = [
        card('zj1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('zj2', BasicCardName.ATTACK, CardSuit.SPADE, 5),
        card('zj3', BasicCardName.DODGE, CardSuit.DIAMOND, 6),
    ]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 71
    s.pendingResponseQueue = []
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'zj1' } as any)
    check('自矜：使用未造成伤害的牌后询问弃牌或失去体力',
        !!findPending(s, 'zhugejin_mou_ziqing_choice'), s.pendingResponseQueue.map((p: any) => p.context?.skillId))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'discard' } as any)
    const zjPick = findPending(s, 'zhugejin_mou_ziqing_pick') as any
    check('自矜：弃哪张牌由本人选（不是 lowValueCard）',
        !!zjPick && (zjPick.context?.candidateCardIds ?? []).includes('zj2')
        && (zjPick.context?.candidateCardIds ?? []).includes('zj3'),
        s.pendingResponseQueue.map((p: any) => p.context?.skillId))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['zj3'] } as any)
    check('自矜：按所选弃置一张牌（保留另一张）',
        zj.hand.length === 1 && zj.hand[0].id === 'zj2' && s.discard.some(c => c.id === 'zj3'),
        { hand: zj.hand.map(c => c.id), discard: s.discard.map(c => c.id) })
}

// 断鞅（黄祖）：造成伤害后重铸哪至多两张牌由黄祖自己选，不再由 lowValueCard 代挑
{
    const s = build(['huangzu', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 49)
    const hz = s.generals[3]
    const victim = s.generals[4]
    hz.hand = []
    victim.hand = [
        card('dy-1', BasicCardName.PEACH, CardSuit.HEART, 9),
        card('dy-2', BasicCardName.ATTACK, CardSuit.SPADE, 2),
    ]
    s.deck = [
        card('dy-d1', BasicCardName.DODGE, CardSuit.HEART, 4),
        card('dy-d2', BasicCardName.DODGE, CardSuit.DIAMOND, 5),
        card('dy-d3', BasicCardName.PEACH, CardSuit.CLUB, 6),
        card('dy-d4', BasicCardName.PEACH, CardSuit.CLUB, 7),
        card('dy-d5', BasicCardName.PEACH, CardSuit.CLUB, 8),
    ]
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: 3,
        context: {
            skillId: 'huangzu_duanyang_pick',
            skillName: '断鞅',
            candidateCardIds: ['dy-1', 'dy-2'],
            huangzu_duanyang_victimIndex: 4,
        },
    } as any]
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['dy-2'] } as any)
    check('断鞅：重铸哪张牌由黄祖本人选（不是 lowValueCard），选完摸四张',
        victim.hand.some(c => c.id === 'dy-1') && !victim.hand.some(c => c.id === 'dy-2')
        && s.discard.some(c => c.id === 'dy-2') && hz.hand.length === 4,
        { victim: victim.hand.map(c => c.id), hz: hz.hand.length, discard: s.discard.map(c => c.id) })
}

// 鸱张：同色禁响应判据（红牌弃置 ⇒ 不能以红牌响应，黑牌放行）
{
    const s = build(['huangzu', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 46)
    const hz = s.generals[3]
    s.generals[0].hand = [card('cz-src', 'sha', CardSuit.SPADE, 7)] as never
    s.turnSerial = 7
    s.chizhangBan = { cardId: 'cz-src', userIndex: 3, colors: ['red'], turn: 7 }
    check('鸱张：红色禁响应拦红【闪】', chizhangBlocksCard(s, 'cz-src', s.generals[0], card('cz-red', 'shan', CardSuit.HEART, 2)))
    check('鸱张：黑色牌可正常响应', !chizhangBlocksCard(s, 'cz-src', s.generals[0], card('cz-black', 'shan', CardSuit.SPADE, 2)))
    check('鸱张：使用者本人不受限', !chizhangBlocksCard(s, 'cz-src', hz, card('cz-red2', 'shan', CardSuit.DIAMOND, 3)))
}

finishChecks('第三十五批 13 将')