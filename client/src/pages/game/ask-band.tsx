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
import { cardNameOf } from '../../engine/card-utils'
import type { DockCtx } from './dock/context'
import { pendingResponseDescOf } from './respond-desc'

function skillNameOf(ctx: DockCtx, id: string): string {
    const def = ctx.activeSkillDefs.find((s) => s.id === id)
    if (def) return def.name
    if (id === 'equip_zhangba_spear') return '丈八蛇矛'
    if (id === 'equip_muniu_liuma') return '木牛流马'
    return id
}

export function AskBand({ ctx }: { ctx: DockCtx }) {
    const { selectedCardIds, selectedTargets, selectedCard } = ctx
    const chips: string[] = []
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
        const name = skillNameOf(ctx, ctx.activeSkillId)
        label = `发动【${name}】`
        asking = true
        if (ctx.activationCardSelect && ctx.activationMaxCards > 0) {
            chips.push(`选牌 ${selectedCardIds.length}/${ctx.activationMaxCards}`)
        } else if (selectedCardIds.length > 0) {
            chips.push(`已选牌 ${selectedCardIds.length}`)
        }
        if (ctx.activationTargetSelect && ctx.activationMaxTargets > 0) {
            chips.push(`目标 ${selectedTargets.length}/${ctx.activationMaxTargets}`)
        } else if (selectedTargets.length > 0) {
            chips.push(`已选目标 ${selectedTargets.length}`)
        }
        if (chips.length === 0) chips.push('请选择目标或代价')
    } else if (ctx.isDiscardPhase && ctx.isMyTurn && ctx.isViewingActive) {
        label = '弃牌阶段'
        asking = ctx.discardNeed > 0
        chips.push(`已选 ${selectedCardIds.length} / 需弃 ${ctx.discardNeed}`)
    } else if (ctx.isActionPhase && ctx.isMyTurn && ctx.isViewingActive) {
        if (selectedCard) {
            label = `准备使用【${cardNameOf(selectedCard.name)}】`
            asking = true
            if (selectedTargets.length > 0) chips.push(`已选目标 ${selectedTargets.length}`)
        } else {
            label = '出牌阶段'
            if (selectedCardIds.length > 0) chips.push(`已选牌 ${selectedCardIds.length}`)
            if (selectedTargets.length > 0) chips.push(`已选目标 ${selectedTargets.length}`)
        }
    } else {
        return null
    }

    return (
        <span className={`ask-band${asking ? ' asking' : ''}`} title={label}>
            <span className="ask-band-led" aria-hidden="true" />
            <span className="ask-band-label">{label}</span>
            {chips.map((chip) => <span key={chip} className="ask-band-chip">{chip}</span>)}
            {asking && <span className="ask-band-strip" aria-hidden="true" />}
        </span>
    )
}