/**
 * 乱斗池第三十七批（2026-12-17）：枣祗 / 徐夫人 / 马钧 / 霍弋 / 霍峻。
 * 覆盖定义、乱斗池成员，以及积粟 / 至柔 / 动刚 / 巧思 / 继锋 / 竭御 / 伺攻的核心判据。
 */
import { BasicCardName, CardSuit, TrickCardName, TurnPhase } from 'sgsoffline-shared'
import { BRAWL_POOL_IDS, getGeneralById } from '../../src/engine/generals'
import {
    doubleHuojunSkill, huojunSkillBudget, huoyiLastNames, huoyiNameNeededNow, huoyiUniqueNeeded,
    applyQiaosiConversion, qiaosiSideOf, qiaosiSides, qiaosiSoloName,
    xufurenSkillUsable, zaozhiPreview, zaozhiX, XUFUREN_ZHIRU_NAMES, XUFUREN_ZHIRU, XUFUREN_DONGGANG,
} from '../../src/engine/game-actions/zaozhi-skills'
import { buildMatch as build, card, check, finishChecks } from '../harness'

const NEW_GENERALS: Array<[string, string, number, string, string[]]> = [
    ['zaozhi', '枣祗', 4, 'wei', ['zaozhi_jisu']],
    ['xufuren', '徐夫人', 3, 'wu', ['xufuren_zhiro', 'xufuren_donggang']],
    ['majun', '马钧', 4, 'wei', ['majun_qiaosi']],
    ['huoyi', '霍弋', 4, 'shu', ['huoyi_jifeng']],
    ['huojun', '霍峻', 4, 'shu', ['huojun_jieyu', 'huojun_sigong']],
]

for (const [id, name, hp, kingdom, skills] of NEW_GENERALS) {
    const def = getGeneralById(id)
    check(`${name}：定义（${hp} 体力 · ${kingdom}）`, def?.name === name && def.maxHp === hp && def.kingdom === kingdom,
        { name: def?.name, hp: def?.maxHp, kingdom: def?.kingdom })
    check(`${name}：技能 id 与顺序`, def?.skills.map(s => s.id).join(',') === skills.join(','), def?.skills.map(s => s.id))
    check(`${name}：已在乱斗池`, BRAWL_POOL_IDS.includes(id))
}

// 积粟：X 为点数大于手牌数的武将牌上牌数；预览模拟置牌+摸至X后 X 是否增加
{
    const s = build(['zaozhi', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 71)
    const zz = s.generals[0]
    zz.hand = [card('js-1', 'dodge', CardSuit.HEART, 2), card('js-2', 'dodge', CardSuit.DIAMOND, 2)] as never
    zz.generalPile = [
        card('js-3', 'attack', CardSuit.SPADE, 5), card('js-4', 'dodge', CardSuit.CLUB, 1), card('js-5', 'peach', CardSuit.HEART, 7),
    ] as never
    check('积粟：X 只数点数大于手牌数的武将牌上牌（5/7 共 2 张）', zaozhiX(zz) === 2, zaozhiX(zz))
    const pv = zaozhiPreview(zz, card('js-6', 'attack', CardSuit.SPADE, 3))
    check('积粟：置牌后摸 2 张、X 未增加则允许', pv.xBefore === 2 && pv.drawCount === 2 && pv.xAfterDraw === 2 && pv.allowed,
        pv)
}

// 至柔：合法牌名与技能封禁
{
    check('至柔：牌名包含杀/闪/桃/酒与普通锦囊，排除无懈可击',
        XUFUREN_ZHIRU_NAMES.includes(BasicCardName.ATTACK)
        && XUFUREN_ZHIRU_NAMES.includes(BasicCardName.DODGE)
        && XUFUREN_ZHIRU_NAMES.includes(TrickCardName.DRAW_TWO)
        && !XUFUREN_ZHIRU_NAMES.includes(TrickCardName.NEGATE),
        XUFUREN_ZHIRU_NAMES.length)
    const s = build(['xufuren', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 72)
    const xf = s.generals[0]
    check('至柔：未封禁时技能可用', xufurenSkillUsable(xf, XUFUREN_ZHIRU) && xufurenSkillUsable(xf, XUFUREN_DONGGANG))
    xf.xufurenDisableSkill = XUFUREN_DONGGANG
    xf.xufurenDisableRemaining = 2
    check('至柔：被封禁技能不可用，另一个仍可用',
        !xufurenSkillUsable(xf, XUFUREN_DONGGANG) && xufurenSkillUsable(xf, XUFUREN_ZHIRU))
    xf.xufurenDisableRemaining = 0
    check('至柔：剩余张数归零后恢复可用', xufurenSkillUsable(xf, XUFUREN_DONGGANG))
}

// 巧思：两侧默认牌名、转化后移至同侧、唯一牌名光环
{
    const s = build(['majun', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 73)
    const mj = s.generals[0]
    const sides = qiaosiSides(mj)
    check('巧思：默认左右各 3 个牌名',
        sides.left.length === 3 && sides.right.length === 3
        && qiaosiSideOf(sides, BasicCardName.ATTACK) === 'left'
        && qiaosiSideOf(sides, BasicCardName.DODGE) === 'right')
    check('巧思：同侧不能转化', !applyQiaosiConversion(mj, BasicCardName.ATTACK, BasicCardName.WINE))
    check('巧思：对侧转化成功', applyQiaosiConversion(mj, BasicCardName.ATTACK, BasicCardName.DODGE))
    const after = qiaosiSides(mj)
    check('巧思：源与目标移至目标侧',
        qiaosiSideOf(after, BasicCardName.ATTACK) === 'right' && after.left.length === 2 && after.right.length === 4,
        after)
    check('巧思：本身有两项时无唯一牌名', qiaosiSoloName(mj) === undefined)
    applyQiaosiConversion(mj, BasicCardName.WINE, BasicCardName.PEACH)
    check('巧思：任一侧只剩唯一牌名', qiaosiSoloName(mj) === TrickCardName.IRON_CHAIN, qiaosiSides(mj))
}

// 继锋：只记录最近两次基本牌/普通锦囊；出牌阶段唯一「需要使用的牌」
{
    const s = build(['huoyi', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 74)
    const hy = s.generals[0]
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    hy.huoyiLastNames = [BasicCardName.DODGE, TrickCardName.DISMANTLE, TrickCardName.NEGATE]
    check('继锋：记录过滤无懈可击并保留最近两次',
        huoyiLastNames(hy).join(',') === [BasicCardName.DODGE, TrickCardName.DISMANTLE].join(','), huoyiLastNames(hy))
    check('继锋：出牌阶段闪不需要、过河拆桥需要，唯一为过河拆桥',
        !huoyiNameNeededNow(s, hy, BasicCardName.DODGE)
        && huoyiNameNeededNow(s, hy, TrickCardName.DISMANTLE)
        && huoyiUniqueNeeded(s, hy) === TrickCardName.DISMANTLE, huoyiUniqueNeeded(s, hy))
    hy.huoyiLastNames = [BasicCardName.DODGE, BasicCardName.DODGE]
    check('继锋：两次同名不构成唯一牌名', huoyiUniqueNeeded(s, hy) === undefined)
}

// 竭御/伺攻：0.5 次预算、伺攻累计 +0.1、翻倍只看描述基础值
{
    const s = build(['huojun', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 75)
    const hj = s.generals[0]
    check('竭御：初始每轮预算 0.5 次', huojunSkillBudget(s, hj) === 0.5, huojunSkillBudget(s, hj))
    hj.huojunBonus = 0.5
    check('伺攻：累计加值计入技能预算（0.5+0.5=1）', huojunSkillBudget(s, hj) === 1, huojunSkillBudget(s, hj))
    doubleHuojunSkill(hj, 'jieyu')
    check('伺攻：翻倍竭御基础值 0.5→1（不翻累计加值）',
        hj.huojunJieyuValue === 1 && hj.huojunBonus === 0.5 && huojunSkillBudget(s, hj) === 1.5,
        { jieyu: hj.huojunJieyuValue, bonus: hj.huojunBonus, budget: huojunSkillBudget(s, hj) })
    doubleHuojunSkill(hj, 'sigong')
    doubleHuojunSkill(hj, 'sigong')
    check('伺攻：连续翻倍 0.1→0.4',
        hj.huojunSigongValue === 0.4, hj.huojunSigongValue)
}

finishChecks('第三十七批 5 将')