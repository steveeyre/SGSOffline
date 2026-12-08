/**
 * 客户端视图的源码级检查：这些规则只在界面层生效，引擎测试跑不到，
 * 但写错了会直接误导玩家（弃牌张数、技能阴阳、武将悬停说明）。
 *
 * 只断言「用的是哪一份引擎口径」，不锁具体 JSX 结构。
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { check, finishChecks } from '../harness'

const gamePage = readFileSync(join(process.cwd(), 'src', 'pages', 'GamePage.tsx'), 'utf8')
const tooltip = readFileSync(join(process.cwd(), 'src', 'components', 'Tooltip.tsx'), 'utf8')

// 弃牌阶段的「还需弃 X 张」必须按 getHandLimit 算，不能按体力值：
// 结营（横置 +2）、巨贾、绝境、劫营这些加值都在 getHandLimit 里。
check('弃牌提示按手牌上限计算（不是按体力值）',
    gamePage.includes('getHandLimit(displayGeneral as unknown as GeneralInstance)')
    && !gamePage.includes('(displayGeneral.hand?.length ?? 0) - displayGeneral.hp'),
    'discardNeed')

// 转换技按钮与悬停说明都要带当前形态
check('主动技能按钮显示转换技阴阳',
    gamePage.includes('conversionTag(activeGeneral, skill.id)'), 'view-skills 按钮')
check('武将悬停说明拿到角色实例（可读阴阳）',
    gamePage.includes('generalTooltipById(g.generalId, g.acquiredSkills, g)')
    && tooltip.includes('conversionTag(general, s.id)'), 'Tooltip')

finishChecks('客户端视图口径检查')
