/**
 * 响应表汇总。
 *
 * 分文件的口径是「武将流派」（见 general-archetypes.ts），不按入库顺序分段：
 * 同一流派的武将响应放在一起，新增武将时只需改对应流派的文件。
 *
 * 表内没有严格的排列约定：条目既按技能追加，又随流派归口迁移过，同一技能的多个阶段
 * （是否发动 → 选目标 → 选牌）并不保证相邻。要找一个技能的全部阶段，搜 skillId 前段
 * （如 `yanghu_weishu`），不要依赖位置；`// ── 多摸牌 ──` 这类标题只是流派内的子类
 * 分组，覆盖不全，也不能当作条目的归属依据。
 *
 * 依赖方向：responses/* → ../index 只取结算函数（useVirtualSlash、handleUseCardImpl 等）。
 * 因此各表在模块顶层只能引用函数，不能读取 index 导出的 const/let——
 * 那时 index 尚未求值，读到的是暂时性死区。
 */
import type { ResponseHandler } from '../../skill-registry'
import { SPECIAL_RESPONSES } from './special'
import { SUPPORT_RESPONSES } from './support'
import { DIRECT_DAMAGE_RESPONSES } from './direct-damage'
import { CONTROL_RESPONSES } from './control'
import { CARD_ADVANTAGE_RESPONSES } from './card-advantage'
import { SLASH_RESPONSES } from './slash'
import { DEFENSE_RESPONSES } from './defense'

/**

 * 汇总各流派响应表。写成函数而不是常量：常量在本模块体求值，而 responses/* 之间存在循环引用

 * （例如 control 引用 card-play，card-play 又回到响应表），此时读到对方导出的表会是 undefined，

 * 并且会被永久捕获进数组。由 initGameActions 在运行时调用，见 docs/archive/log/2026-12-09-index-wiring.md §13。
 */

export function buildArchetypeResponseTables(): Array<Record<string, ResponseHandler>> {
    return [
        SPECIAL_RESPONSES,
        SUPPORT_RESPONSES,
        DIRECT_DAMAGE_RESPONSES,
        CONTROL_RESPONSES,
        CARD_ADVANTAGE_RESPONSES,
        SLASH_RESPONSES,
        DEFENSE_RESPONSES,
    ]
}
