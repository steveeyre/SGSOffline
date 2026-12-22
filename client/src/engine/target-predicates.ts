/**
 * 目标层面的技能谓词（空城 / 父荫）。
 *
 * 空城的判据原本内联在解析层、候选层、结算层与各技能包里共二十余处，写法互相等价但不一致
 * （有的先判手牌、有的先判技能，有的取反后再包一层）。
 * 收敛到一个函数：只换调用，不改逻辑，避免守卫表与结算层两份实现以后漂移。
 *
 * 注意它和 AI 侧的 `knowsSkill` 不是一回事：AI 用的是「玩家是否知道这个技能」，
 * 这里用的是「引擎里这名角色是否真的持有」。
 */
import type { GeneralInstance } from 'sgsoffline-shared'
import { hasSkill } from './game-actions/base'

/** 空城（诸葛亮）：没有手牌时不是【杀】/【决斗】的合法目标 */
export function kongchengBlocksTarget(g: GeneralInstance): boolean {
    // 问计（SP刘琦）②的隐身与调虎离山：不能成为任何牌的目标（与空城共用「不是合法目标」这条通道）
    if (g.wenjiShadow || g.diaohuShadow) return true
    return g.hand.length === 0 && hasSkill(g, 'zhugeliang_kongcheng')
}

/**
 * 父荫（诸葛瞻）：成为【杀】/【决斗】的目标后，若手牌数不大于使用者，此牌对其无效。
 *
 * 判据放在这里而不是写在 card-play 的目标循环里：卡牌流程不该为某名武将多一处
 * 「如果他有这个技能」，这也是依赖方向守卫要守的那条线（新技能按目标谓词/钩子接回）。
 */
export function fuyinVoidsCard(target: GeneralInstance, user: GeneralInstance): boolean {
    if (!hasSkill(target, 'zhugezhan_fuyin')) return false
    return target.hand.length <= user.hand.length
}

/** 象阵（花鬘）：【南蛮入侵】对其无效 */
export function xiangzhenNamanImmune(general: GeneralInstance): boolean {
    return general.alive && hasSkill(general, 'huaman_xiangzhen')
}
