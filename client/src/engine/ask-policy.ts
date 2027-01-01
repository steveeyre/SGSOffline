/**
 * 询问窗口的「能否取消」统一口径（方案 A）。
 *
 * 两类窗口：
 * - 主动窗：玩家主动发起的步骤，第一步可以取消，取消即整段回滚（不记次、不扣牌、不推进）；
 * - 被动 / 强制窗：响应他人、被要求选牌 / 交牌 / 拼点、以及「选择一项」这类没有放弃语义的窗口，
 *   不提供取消——`mandatory` 为真时界面不渲染放弃 / 取消按钮。
 *
 * 判定顺序：
 * 1. 上下文显式写了 `mandatory: true` ⇒ 不可取消；
 * 2. 上下文给了 `options` 且里面**没有任何放弃类选项** ⇒ 视为强制选择，不可取消
 *    （界面若仍渲染「放弃」，点下去会被当作 decline 走掉，表现为技能白费或流程跳步）；
 * 3. 其余（无选项的「是否发动」确认、或选项里带 decline / 取消 / 不发动等）⇒ 可取消。
 *
 * 同一口径三处共用：界面（是否渲染放弃按钮）、引擎（`handleRespondImpl` 拒绝强制窗的 decline）、
 * AI（不向强制窗发送 decline，改为生成一个合法的强制应答）。三处必须同源，否则会出现
 * 「界面点了放弃被拒」「AI 放弃被拒后强制跳过丢掉结算」这类分叉。
 */
import { pendingCtx, type PendingContext } from './pending-context'

/** 视为「放弃 / 取消」的选项 action 或 label 关键词（只看开头，避免「不可…」之类误伤） */
const DECLINE_RE = /^(decline|cancel|no|skip|give_up|放弃|取消|不发动|不使用|不交|不弃|不出|不拿|不摸|不选|不执行|不再|不展示|不回复|跳过)/i

/** 明确的放弃动作（响应负载里的 action 或 payload.cardId） */
const DECLINE_ACTIONS = new Set(['decline', 'cancel', 'skip', 'pass', 'no'])

/** 选项是不是放弃类选项 */
export function isDeclineOption(opt: { action?: unknown; label?: unknown } | null | undefined): boolean {
    if (!opt) return false
    const action = String(opt.action ?? '')
    const label = String(opt.label ?? '')
    return DECLINE_RE.test(action) || DECLINE_RE.test(label)
}

/** 该询问窗口是否强制（界面不显示取消 / 放弃） */
export function pendingIsMandatory(ctx: Partial<PendingContext> | null | undefined): boolean {
    if (!ctx) return false
    if (ctx.mandatory === true) return true
    const opts = (ctx as { options?: unknown }).options
    if (!Array.isArray(opts) || opts.length === 0) return false
    return !opts.some((o) => isDeclineOption(o as { action?: unknown; label?: unknown }))
}

/** 该询问窗口是否允许取消（界面的「放弃 / 取消」按钮开关） */
export function pendingCanDecline(pending: { context?: unknown } | null | undefined): boolean {
    if (!pending) return false
    return !pendingIsMandatory(pendingCtx(pending as never))
}

/** 同 `pendingCanDecline`，但入参是已经取好的上下文（组件里已有 `pendingCtx(pending)` 时用） */
export function contextCanDecline(ctx: Partial<PendingContext> | null | undefined): boolean {
    return !pendingIsMandatory(ctx)
}

/**
 * 响应负载是不是「放弃 / 取消」语义：
 * - `{ action: 'decline' | 'cancel' | 'skip' | ... }`（含界面「放弃 / 取消 / 不发动」按钮）；
 * - `{ cardId: 'decline' }`（潜袭等历史写法）；
 * - 没有任何实质选择字段的空负载 —— 仅在「确认窗」（SKILL_ACTIVATE_CONFIRM，缺少 action 即表示
 *   不发动）上视同放弃；选牌 / 选目标等窗口的空负载表示「没得选、安静跳过」（如目标区域被打空），
 *   不算放弃，交回各处理器判定。
 *
 * `action: 'skip_all'` 是流程卡死时的系统脱身口令（advance.ts），不是玩家放弃，永远不算。
 */
const CONFIRM_WINDOW_TYPE = 'skill_activate_confirm'

export function isDeclineResponseData(data: unknown, pendingType?: string): boolean {
    const emptyIsDecline = !pendingType || pendingType === CONFIRM_WINDOW_TYPE
    if (data === undefined || data === null) return emptyIsDecline
    if (typeof data !== 'object') return false
    const d = data as Record<string, unknown>
    if (d.action === 'skip_all') return false
    if (typeof d.action === 'string' && DECLINE_ACTIONS.has(d.action.trim().toLowerCase())) return true
    if (d.cardId === 'decline') return true
    // 有明确动作（非放弃）⇒ 不是放弃
    if (typeof d.action === 'string' && d.action.trim().length > 0) return false
    // 没有任何实质选择字段 ⇒ 确认窗上视同放弃，其它窗口不算
    for (const [key, value] of Object.entries(d)) {
        if (value === undefined || value === null || value === '') continue
        if (Array.isArray(value) && value.length === 0) continue
        if (key === 'action') continue
        return false
    }
    return emptyIsDecline
}
