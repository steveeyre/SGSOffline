/**
 * 询问操作带上的「现在在等我做什么」摘要。
 *
 * 与操作坞（ActionDock）放在同一条手牌工具行里、紧贴按钮左侧：
 * - 出牌阶段：选中手牌后说明下一步（「请点选目标 0/1」/「点『出牌』」），已选目标带序号可取消；
 * - 技能激活：显示「发动【技能名】」+ 已选牌 / 目标数，和右下角高亮闪烁的技能按钮对应；
 * - 响应询问：不再重复「等待你出【闪】」——该文案半透明叠在中央最近出牌的牌面上；
 * - 弃牌阶段：显示「弃牌阶段」+ 已选/需弃。
 *
 * 不编造倒计时：离线对局没有每步时限，进度感交给 CSS 的流光条。
 */
import { getGeneralById, getSkillDefById } from '../../engine/generals'
import type { DockCtx } from './dock/context'

export function AskBand({ ctx, onRemoveTarget, actionGuide, lockedTargets, onCancel }: {
    ctx: DockCtx
    onRemoveTarget?: (index: number) => void
    /**
     * 出牌阶段已选牌的引导（「请点选目标 0/1」「点『出牌』确认」）：
     * 三国杀 OL 的选牌/选目标阶段会在操作条上明说下一步，单靠按钮置灰与目标描边不够。
     * 文案由页面按引擎口径算好传入，这里只负责呈现；缺省时沿用原口径（不铺提示带）。
     */
    actionGuide?: { label: string; asking: boolean } | null
    /** 自动锁定的唯一目标：chip 只展示、不给 ×（再次点武将卡也不允许取消） */
    lockedTargets?: number[]
    /** 取消整次选牌（清空已选牌与目标）：等价于 Esc / 再点一次手牌，给一个看得见的入口 */
    onCancel?: () => void
}) {
    const { selectedTargets } = ctx
    const chips: string[] = []
    const lockedSet = new Set(lockedTargets ?? [])
    const targetChips = selectedTargets.map((idx, ord) => {
        const g = ctx.generals[idx]
        const name = g ? (getGeneralById(g.generalId)?.name ?? g.generalId) : `座位${idx + 1}`
        return { idx, ord: ord + 1, name }
    })
    let label = ''
    let asking = false

    if (ctx.gameState.negateWindow) {
        label = '无懈可击结算中…'
        asking = true
    } else if (ctx.myPendingResponse && ctx.pendingResponse) {
        // 响应询问的「等待你出【闪】」已半透明叠在中央最近出牌的牌面上（CenterPlayFeed），
        // 这里不再重复同一句文案；操作按钮仍由右侧 ActionDock 给出。
        return null
    } else if (ctx.activeSkillId) {
        // 技能已激活且已经点到目标：把已选目标按顺序摆在操作坞旁边，点序号 chip 直接取消该目标；
        // 没选目标时不铺提示带，避免和右下角高亮的技能按钮重复。
        if (selectedTargets.length === 0) return null
        const skillDef = getSkillDefById(ctx.activeSkillId)
        label = `发动【${skillDef?.name ?? ctx.activeSkillId}】`
    } else if (actionGuide) {
        // 出牌阶段：选牌后明确告诉玩家「还差什么」（点目标 / 点出牌），已选目标带序号与取消按钮
        label = actionGuide.label
        asking = actionGuide.asking
    } else {
        // 没选牌时不铺提示带：手牌工具行的胶囊已经说明当前手牌/上限
        return null
    }

    return (
        <span className={`ask-band${asking ? ' asking' : ''}`}
            title={actionGuide ? `${label}（Esc 或再点一次手牌可取消）` : label}>
            <span className="ask-band-led" aria-hidden="true" />
            <span className="ask-band-label">{label}</span>
            {chips.map((chip) => <span key={chip} className="ask-band-chip">{chip}</span>)}
            {targetChips.map((t) => lockedSet.has(t.idx)
                ? (
                    <span key={t.idx} className="ask-band-chip ask-target-chip locked" title={`已选目标 ${t.name}`}>
                        <b>{t.ord}</b>{t.name}
                    </span>
                )
                : (
                    <button
                        key={t.idx}
                        type="button"
                        className="ask-band-chip ask-target-chip"
                        title={`取消目标 ${t.name}（再次点击该武将卡或右键也可取消）`}
                        onClick={() => onRemoveTarget?.(t.idx)}
                    >
                        <b>{t.ord}</b>{t.name}<i aria-hidden="true">×</i>
                    </button>
                ))}
            {asking && <span className="ask-band-strip" aria-hidden="true" />}
            {/* 取消整次选牌：放在最右且 flex:none，标签被压缩时它也始终可见（溢出的是左边可省略的文案） */}
            {actionGuide && onCancel && (
                <button
                    type="button"
                    className="ask-band-cancel"
                    title="取消选牌（Esc）"
                    aria-label="取消选牌"
                    onClick={() => onCancel()}
                >×</button>
            )}
        </span>
    )
}