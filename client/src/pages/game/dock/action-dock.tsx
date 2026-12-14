/**
 * 操作坞（`.action-dock`）的**响应块注册表**。
 *
 * 以前这里是 `GamePage` 里 59 个并列的 `{cond && (...)}`，混着出牌按钮、技能询问面板和兜底按钮；
 * 一个技能要加/改，得先在 4,300 行里找到它的块，再确认“兜底块”的排除清单也加了它，
 * 否则会出现两层按钮同时亮。现在：
 *
 * - **一块一文件**，文件名的前半段就是它面向的 `ResponseType`（`respond-skill-tianxiang-choose.tsx`）；
 * - 每块自己判「当前适不适用」，不适用返回 null，页面只写一次 `<ActionDock ctx={dockCtx} />`；
 * - 顺序即 `RESPOND_BLOCKS` 的顺序 = 原来的 DOM 顺序（兜底块依赖这个顺序，必须排在最后）。
 *
 * 加一个新 `ResponseType` 的界面只需：新建一个文件 → 在 `respond/index.ts` 的对应位置登记 →
 * 兜底块自动不再接管（它现在按注册表算“已接管的类型”，不再维护 48 行排除清单）。
 */
import type { DockCtx } from './context'
import { RESPOND_BLOCKS } from './respond'

export function ActionDock({ ctx }: { ctx: DockCtx }) {
    return (
        <>
            {RESPOND_BLOCKS.map((Block, index) => (
                <Block key={index} ctx={ctx} />
            ))}
        </>
    )
}
