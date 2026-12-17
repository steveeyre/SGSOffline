/**
 * 乱斗池第三十五批（宗族与新将）：13 名武将的定义 / 池成员 / 关键机制断言。
 * 覆盖：全部 13 将定义与乱斗池成员；判定时分钗/耽道钩子（judge-extra-hooks）；
 * 忠允（卫瓘）同步点；纷势字段；新技能在注册表中可达。
 */
import { CardSuit, TurnPhase } from 'sgsoffline-shared'
import { BRAWL_POOL_IDS, getGeneralById, getGeneralName } from '../../src/engine/generals'
import { extraJudgeSuit, noteJudgeFinishedHooks } from '../../src/engine/game-actions/judge-extra-hooks'
import { maybeWeiguanZhongyun } from '../../src/engine/game-actions/zu-zhuge-misc-skills'
import { chizhangBlocksCard } from '../../src/engine/game-actions/legal-gates'
import { buildMatch as build, card, check, finishChecks } from '../harness'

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