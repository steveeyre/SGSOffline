/**
 * AI 策略增强 T：响应辅助选牌 / 选人里残留的「固定取首张 / 忽略牌价」口径补强。
 *
 * 归属源码：client/src/engine/ai-respond-helpers.ts
 * 本批修：
 *  1. 求桃酒自救：多张【酒】旧按手牌首张取，改为按保留价值取最便宜的一张（与桃/活墨/急救
 *     等其余出牌分支同口径），把高价值酒留作酒杀窗口。
 *  2. 激将内部候选【杀】：旧按手牌首张取，改为按保留价值取最便宜（对齐 pickSlash 口径），
 *     只用于内部打分；实际打出的杀由引擎 askJijiangAllySlash 解析（不在本批写边界）。
 *  3. 惊惧（曹芳）同分区同阵营多牌：旧按牌 id 字典序 tie-break，改为按保留价值降序取最高，
 *     同价再 id 兜底。
 *  4. 赈赡（界全琮）选人：旧队友无条件优先、敌方纯兜底，改为按换牌净收益评估
 *     （队友近中性即可，敌方须净赚过线且压过队友）；新口径断言见 _checks-ai-strategy-ae.ts。
 *
 * 全部固定种子/固定手牌，不依赖随机。直接调用 helpers，夹具由 harness.buildMatch 构造。
 */
import { BasicCardName, CardSuit, Faction } from 'sgsoffline-shared'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import {
    bestSaveMethod, pickZhenshanPartner, jijiangOwnerChoice, jijiangVictimChoice,
    pickCaofangJingjuResponseCard,
} from '../../src/engine/ai-respond-helpers'
import { buildMatch as mk, card, check, finishChecks } from '../harness'

// ── 求桃酒自救：多张酒取最便宜的一张 ────────────────────────────────────────
console.log('[策略增强 T：酒自救取牌]')

{
    // 3 号暖方敌对阵营；0 号冷方自救。两张酒：黑桃 3（保留价值略高）与梅花 9（最便宜）。
    const s = mk(['caocao', 'guojia', 'huatuo'], ['zhangxiu', 'guanyu', 'machao'], 61)
    const me = s.generals[0]
    me.hand = [
        card('wine-spade3', BasicCardName.WINE, CardSuit.SPADE, 3),
        card('wine-club9', BasicCardName.WINE, CardSuit.CLUB, 9),
    ]
    me.hp = 1
    const method = bestSaveMethod(s, 0, 0, AI_PLAYER_ID)
    check('酒自救：多张酒取保留价值最便宜的一张（梅花 9）',
        method?.action === 'peach' && method.cardId === 'wine-club9', method)
}

{
    // 只有一张酒时保持原行为（回归守卫）。
    const s = mk(['caocao', 'guojia', 'huatuo'], ['zhangxiu', 'guanyu', 'machao'], 62)
    const me = s.generals[0]
    me.hand = [card('wine-only', BasicCardName.WINE, CardSuit.SPADE, 3)]
    me.hp = 1
    const method = bestSaveMethod(s, 0, 0, AI_PLAYER_ID)
    check('酒自救：单张酒仍可被选中',
        method?.action === 'peach' && method.cardId === 'wine-only', method)
}

// ── 激将：选忠臣 / 选目标回归守卫（内部杀取最便宜口径不改变可达选择） ──────────
console.log('[策略增强 T：激将选人]')

{
    // 0 主公刘备，1 关羽、2 张飞（冷方）；3 曹操残血空手（暖方，2 号相邻可达）。
    const s = mk(['caocao', 'zhenji', 'machao'], ['liubei', 'guanyu', 'zhangfei'], 41)
    s.generals[1].hand = [card('jj1', BasicCardName.ATTACK, CardSuit.CLUB, 9)]
    s.generals[2].hand = [card('jj2', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.generals[3].hp = 1; s.generals[3].hand = []
    s.generals[4].hand = [card('h4', BasicCardName.DODGE, CardSuit.HEART, 2)]
    check('激将：主公选可达残血敌人的忠臣（2 号张飞）',
        jijiangOwnerChoice(s, 0) === 2, jijiangOwnerChoice(s, 0))
    check('激将：2 号忠臣的目标是 3 号残血敌人',
        jijiangVictimChoice(s, 2, 0) === 3, jijiangVictimChoice(s, 2, 0))
    check('激将：1 号关羽范围内无合法目标，不回报',
        jijiangVictimChoice(s, 1, 0) === undefined, jijiangVictimChoice(s, 1, 0))
}

// ── 赈赡：按换牌净收益选人（队友近中性即可，敌方须净赚过线） ──────────────────
console.log('[策略增强 T：赈赡选人]')

{
    // 自己 2 张酒（低价）；1 号队友 1 张桃（牌质略高、手牌更少，近中性）；3 号敌方 1 张酒（换了净亏）。
    // 新口径：队友近中性即可选，敌方净亏不碰，回退队友 1 号。
    const s = mk(['liubei', 'sunquan', 'zhenji'], ['quancong', 'guanyu', 'zhangfei'], 51)
    const me = s.generals[0]
    s.turnSerial = 1; me.zhenshanUseTurn = -1
    me.hand = [
        card('w1', BasicCardName.WINE, CardSuit.SPADE, 3),
        card('w2', BasicCardName.WINE, CardSuit.CLUB, 9),
    ]
    s.generals[1].hand = [card('a1', BasicCardName.PEACH, CardSuit.HEART, 5)]
    s.generals[2].hand = [card('a2', BasicCardName.ATTACK, CardSuit.CLUB, 4)]
    s.generals[3].hand = [card('e1', BasicCardName.WINE, CardSuit.SPADE, 3)]
    check('赈赡：队友手牌更少且近中性时优先队友（不挑净亏的敌人）',
        pickZhenshanPartner(s, 0, AI_PLAYER_ID) === 1, pickZhenshanPartner(s, 0, AI_PLAYER_ID))
}

// ── 惊惧：同分区同阵营多牌时按保留价值取最高，不再按牌 id 字典序 ──────────────
console.log('[策略增强 T：惊惧选牌同分tie-break]')

{
    const s = mk(['sunquan', 'zhenji', 'luzhi'], ['caofang', 'guojia', 'huatuo'], 73)
    const foe = s.generals[3]
    // 敌方蓄谋区：梅花 2 闪（低价）在前、红桃 5 桃（高价）在后；id 字典序会先挑前者
    foe.xumouCards = [
        card('cj-a', BasicCardName.DODGE, CardSuit.CLUB, 2),
        card('cj-b', BasicCardName.PEACH, CardSuit.HEART, 5),
    ]
    const pick = pickCaofangJingjuResponseCard(s, 0, AI_PLAYER_ID, 'dodge', ['cj-a', 'cj-b'])
    check('惊惧：敌方蓄谋牌同分按保留价值取最高（红桃 5 桃）',
        pick?.cardId === 'cj-b', pick)
}

finishChecks('AI 策略增强 T')
