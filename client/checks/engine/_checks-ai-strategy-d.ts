/**
 * AI 策略增强 D：识预（王元姬）三类猜测与盲选取牌的手牌/场面启发式。
 *
 * 与 _checks-ai-b.ts 同口径：固定种子、固定手牌，不依赖随机。
 * 运行：node scripts/run-engine-checks.mjs checks/engine/_checks-ai-strategy-d.ts
 */
import {
    BasicCardName, CardCategory, CardSuit, EquipmentCardName, TrickCardName,
} from 'sgsoffline-shared'
import { pickSkillOption } from '../../src/engine/ai-skill-option'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as mk, card, check, finishChecks } from '../harness'

const yesNo = [
    { action: 'yes', label: '有' },
    { action: 'no', label: '无' },
    { action: 'decline', label: '不发动' },
]

console.log('[策略增强 D：识预猜测与盲选]')

// ── 识预·基本牌：目标手里一张基本牌都没有时猜“无”；手里有基本牌才按先验猜“有” ──
{
    // 手里只有锦囊 + 装备：本回合基本牌无从打出
    const sNo = mk(['liubei', 'zhangfei', 'zhenji'], ['caocao', 'guojia', 'sunquan'], 7101)
    sNo.generals[3].hand = [
        card('sy1-trick', TrickCardName.DRAW_TWO, CardSuit.HEART, 8, CardCategory.TRICK),
        card('sy1-equip', EquipmentCardName.CROSSBOW, CardSuit.CLUB, 2, CardCategory.EQUIPMENT),
    ] as any
    const guessNo = pickSkillOption(sNo, sNo.generals[0], AI_PLAYER_ID, 'wangyuanji_shiyu_1',
        yesNo, { wangyuanji_shiyu_targetIndex: 3 })
    check('识预基本：目标无基本牌时猜“无”，不再一律押“有”', guessNo === 'no', guessNo)

    // 手里有【杀】：基本牌大概率会打出去
    const sYes = mk(['liubei', 'zhangfei', 'zhenji'], ['caocao', 'guojia', 'sunquan'], 7102)
    sYes.generals[3].hand = [card('sy1-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)] as any
    const guessYes = pickSkillOption(sYes, sYes.generals[0], AI_PLAYER_ID, 'wangyuanji_shiyu_1',
        yesNo, { wangyuanji_shiyu_targetIndex: 3 })
    check('识预基本：目标手里有基本牌时猜“有”', guessYes === 'yes', guessYes)
}

// ── 识预·锦囊：手里真有锦囊就猜“有”；一张锦囊都没有且手牌薄时猜“无” ──
{
    // 手里压着一张锦囊：本回合很可能打出来
    const sHasTrick = mk(['liubei', 'zhangfei', 'zhenji'], ['caocao', 'guojia', 'sunquan'], 7103)
    sHasTrick.generals[3].hand = [
        card('sy2-trick', TrickCardName.DRAW_TWO, CardSuit.HEART, 8, CardCategory.TRICK),
    ] as any
    const guessHas = pickSkillOption(sHasTrick, sHasTrick.generals[0], AI_PLAYER_ID, 'wangyuanji_shiyu_2',
        yesNo, { wangyuanji_shiyu_targetIndex: 3 })
    check('识预锦囊：目标手里有锦囊时猜“有”，不再只按手牌数押', guessHas === 'yes', guessHas)

    // 手里只有两张杀、没有锦囊：手牌薄时猜“无”
    const sNoTrick = mk(['liubei', 'zhangfei', 'zhenji'], ['caocao', 'guojia', 'sunquan'], 7104)
    sNoTrick.generals[3].hand = [
        card('sy2-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('sy2-dodge', BasicCardName.DODGE, CardSuit.HEART, 3),
    ] as any
    const guessNo = pickSkillOption(sNoTrick, sNoTrick.generals[0], AI_PLAYER_ID, 'wangyuanji_shiyu_2',
        yesNo, { wangyuanji_shiyu_targetIndex: 3 })
    check('识预锦囊：目标手里无锦囊且手牌薄时猜“无”', guessNo === 'no', guessNo)
}

// ── 识预·装备：手里还压着未装备的装备牌时猜“有”；否则猜“无” ──
{
    const sHasEquip = mk(['liubei', 'zhangfei', 'zhenji'], ['caocao', 'guojia', 'sunquan'], 7105)
    sHasEquip.generals[3].hand = [
        card('sy3-equip', EquipmentCardName.CROSSBOW, CardSuit.CLUB, 2, CardCategory.EQUIPMENT),
    ] as any
    const guessHas = pickSkillOption(sHasEquip, sHasEquip.generals[0], AI_PLAYER_ID, 'wangyuanji_shiyu_3',
        yesNo, { wangyuanji_shiyu_targetIndex: 3 })
    check('识预装备：目标手里有未装备的装备牌时猜“有”，不再一律猜“无”', guessHas === 'yes', guessHas)

    const sNoEquip = mk(['liubei', 'zhangfei', 'zhenji'], ['caocao', 'guojia', 'sunquan'], 7106)
    sNoEquip.generals[3].hand = [card('sy3-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)] as any
    const guessNo = pickSkillOption(sNoEquip, sNoEquip.generals[0], AI_PLAYER_ID, 'wangyuanji_shiyu_3',
        yesNo, { wangyuanji_shiyu_targetIndex: 3 })
    check('识预装备：目标手里无装备牌时猜“无”', guessNo === 'no', guessNo)
}

// ── 识预·盲选：状态里可读牌面，优先挑保留价值最高的那张，不再盲选第一张 ──
{
    const sPick = mk(['liubei', 'zhangfei', 'zhenji'], ['caocao', 'guojia', 'sunquan'], 7107)
    // 第 0 张是闪（底价 0），第 1 张是无中生有（底价 90）
    sPick.generals[3].hand = [
        card('sp-dodge', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('sp-draw', TrickCardName.DRAW_TWO, CardSuit.HEART, 8, CardCategory.TRICK),
    ] as any
    const pickOpts = [
        { action: 'pick:0', label: '第 1 张（未知）' },
        { action: 'pick:1', label: '第 2 张（未知）' },
    ]
    const picked = pickSkillOption(sPick, sPick.generals[0], AI_PLAYER_ID, 'wangyuanji_shiyu_pick',
        pickOpts, {
            wangyuanji_shiyu_victimIndex: 3,
            wangyuanji_shiyu_blindIds: ['sp-dodge', 'sp-draw'],
        })
    check('识预盲选：优先取保留价值最高的牌，而不是固定第一张', picked === 'pick:1', picked)
}

finishChecks('AI 策略增强 D')
