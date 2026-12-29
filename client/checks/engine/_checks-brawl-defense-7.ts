/**
 * 乱斗池非族系第十八批·防御/肉盾主题（界张春华 / 界钟会 / 周不疑）
 * 攻略规则见 docs/handbook/annotations/groups/{zhangchunhua_jie,zhonghui_jie,zhoubuyi}.json。
 */
import { TrickCardName } from 'sgsoffline-shared'
import { SHIJI_TRICK_NAMES } from '../../src/engine/game-actions/skill-asks-branches'
import { check, finishChecks } from '../harness'

console.log('[乱斗池非族系第十八批·防御/肉盾主题（界张春华/界钟会/周不疑）]')

// 十计：权威文本要求「没有目标角色与默认目标为自己的牌除外」且其不能指定自己为目标；
// 五谷丰登 / 桃园结义默认目标包含自己，不能作为声明牌名（攻略明确列为不可声明）。
check('十计：可声明牌名不包含桃园结义/五谷丰登（默认目标含自己）',
    !SHIJI_TRICK_NAMES.includes(TrickCardName.PEACH_GARDEN)
    && !SHIJI_TRICK_NAMES.includes(TrickCardName.HARVEST),
    SHIJI_TRICK_NAMES.map(n => String(n)))
check('十计：可声明牌名仍包含合法普通锦囊（决斗/南蛮/万箭/顺手/拆桥）',
    [TrickCardName.DUEL, TrickCardName.BARBARIANS, TrickCardName.ARROWS,
        TrickCardName.STEAL, TrickCardName.DISMANTLE]
        .every(n => SHIJI_TRICK_NAMES.includes(n)),
    SHIJI_TRICK_NAMES.map(n => String(n)))

finishChecks('乱斗池非族系第十八批·防御/肉盾主题（界张春华/界钟会/周不疑）')