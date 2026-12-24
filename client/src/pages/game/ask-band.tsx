/**
 * 询问操作带上的「现在在等我做什么」摘要。
 *
 * 与操作坞（ActionDock）放在同一条手牌工具行里、紧贴按钮左侧：
 * - 出牌阶段：显示「出牌阶段」+ 已选牌/目标数；
 * - 技能激活：显示「发动【技能名】」+ 已选牌 / 目标数，和右下角高亮闪烁的技能按钮对应；
 * - 响应询问：复用中央横幅的同一句文案；
 * - 弃牌阶段：显示「弃牌阶段」+ 已选/需弃。
 *
 * 不编造倒计时：离线对局没有每步时限，进度感交给 CSS 的流光条。
 */
import { getGeneralById, getSkillDefById } from '../../engine/generals'
import type { DockCtx } from './dock/context'
import { pendingResponseDescOf } from './respond-desc'

export function AskBand({ ctx, onRemoveTarget }: { ctx: DockCtx; onRemoveTarget?: (index: number) => void }) {
    const { selectedTargets } = ctx
    const chips: string[] = []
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
        label = pendingResponseDescOf({
            pendingResponse: ctx.pendingResponse,
            generals: ctx.generals,
            myFaction: ctx.myFaction,
            isPair: ctx.isPair,
            jianmiePromptOwner: ctx.jianmiePromptOwner ?? null,
        })
        asking = true
    } else if (ctx.activeSkillId) {
        // 技能已激活且已经点到目标：把已选目标按顺序摆在操作坞旁边，点序号 chip 直接取消该目标；
        // 没选目标时不铺提示带，避免和右下角高亮的技能按钮重复。
        if (selectedTargets.length === 0) return null
        const skillDef = getSkillDefById(ctx.activeSkillId)
        label = `发动【${skillDef?.name ?? ctx.activeSkillId}】`
    } else {
        // 出牌阶段选牌、弃牌阶段进度等基础状态已由手牌工具行的胶囊呈现，
        // 这里不再重复铺一条提示带
        return null
    }

    return (
        <span className={`ask-band${asking ? ' asking' : ''}`} title={label}>
            <span className="ask-band-led" aria-hidden="true" />
            <span className="ask-band-label">{label}</span>
            {chips.map((chip) => <span key={chip} className="ask-band-chip">{chip}</span>)}
            {targetChips.map((t) => (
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
        </span>
    )
}