/**
 * 客户端视图的源码级检查：这些规则只在界面层生效，引擎测试跑不到，
 * 但写错了会直接误导玩家（弃牌张数、技能阴阳、武将悬停说明）。
 *
 * 只断言「用的是哪一份引擎口径」，不锁具体 JSX 结构——所以规则搬到新文件时，
 * 这里也要跟着改**读哪个文件**（P2⑪ 把弃牌缺口搬进 `selectors.ts`、技能按钮搬进
 * `view-skill-row.tsx` 之后，前两版断言就指错了地方）。
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { check, finishChecks } from '../harness'

const read = (...parts: string[]) => readFileSync(join(process.cwd(), 'src', ...parts), 'utf8')
const gamePage = read('pages', 'GamePage.tsx')
const tooltip = read('components', 'Tooltip.tsx')
const selectors = read('pages', 'game', 'selectors.ts')
const viewSkillRow = read('pages', 'game', 'view-skill-row.tsx')
const viewCard = read('pages', 'game', 'view-card.tsx')

// 弃牌阶段的「还需弃 X 张」必须按 getHandLimit 算，不能按体力值：
// 结营（横置 +2）、巨贾、绝境、劫营这些加值都在 getHandLimit 里。
check('弃牌提示按手牌上限计算（不是按体力值）',
    selectors.includes('getHandLimit(')
    && !selectors.includes('(general.hand?.length ?? 0) - general.hp')
    && !gamePage.includes('(displayGeneral.hand?.length ?? 0) - displayGeneral.hp'),
    'selectors.ts 的 discardNeedOf')

// 转换技按钮与悬停说明都要带当前形态
check('主动技能按钮显示转换技阴阳',
    viewSkillRow.includes('conversionTag(general, skill.id)'), 'view-skill-row 按钮')
check('武将悬停说明拿到角色实例（可读阴阳）',
    gamePage.includes('generalTooltipById(g.generalId, g.acquiredSkills, g)')
    && tooltip.includes('conversionTag(general, s.id)'), 'Tooltip')

// 视角卡的身份文案按模式取（地主/农民 → 暖冷方 → 我方/敌方 → 主将/前锋），别在页面里再写一份
check('视角卡身份文案集中在 view-card',
    viewCard.includes('function roleLabelOf(') && !gamePage.includes("? '暖色方'"),
    'view-card.tsx 的 roleLabelOf')

// 单目标牌只剩一个合法目标时自动选中：必须问引擎的 targets，不能只按牌名猜
check('唯一合法目标自动选中走引擎 cardUseInfo',
    gamePage.includes('const soleLegalTargetFor =')
    && gamePage.includes('info.targets.length !== 1')
    && gamePage.includes('autoTargetIndexFor(card) ?? soleLegalTargetFor(card)')
    && gamePage.includes('card.name === TrickCardName.BORROW_SWORD'),
    'GamePage.tsx 的 soleLegalTargetFor')

finishChecks('客户端视图口径检查')
