/**
 * 手牌区：整理按钮与手牌牌面 / 紧凑清单。
 *
 * 从 `GamePage` 整块搬来（原 90 行工具条 + 70 行牌面 + 装备区片段）。这一块没有自己的 state
 * （宽度测量、排序快照、压缩度量都在页面里），所以它是个**纯展示组件**：给什么画什么，
 * 交互全部经回调抛回页面。这样「手牌为什么变窄」「为什么这张牌点不动」只在两处找：
 * 度量与规则在 `selectors.ts`，绘制与点击在这里。
 *
 * 「技能或响应时可选装备区的牌」已经不在这里：那排临时牌搬到了左下角的 `EquipDock`，
 * 同一个情境下装备栏自己亮起来，不必再从手牌区里长出一排。
 */
import type { PointerEvent as ReactPointerEvent, ReactNode, Ref } from 'react'
import { CardSuit, type Card, type GeneralClientView } from 'sgsoffline-shared'
import { cardNameOf, suitSymbol, valueName } from '../../engine/card-utils'
import { PlayingCard } from './display-parts'
import { cardTooltipContent, useTooltip } from '../../components/Tooltip'
import { HAND_SORT_MODE_LABEL, nextHandSortMode, type HandCardConversion, type HandCardMetrics, type HandSortMode } from './selectors'

type TooltipHandlers = Pick<ReturnType<typeof useTooltip>, 'onEnter' | 'onMove' | 'onLeave'>

function conversionTooltipItem(conv: HandCardConversion): { name: string; desc: string } {
    return {
        name: conv.inEffect ? '转化为' : '可转化',
        desc: `${conv.skillName}：此牌${conv.inEffect ? '视为' : '可经发动转化为'}【${conv.name}】${conv.inEffect ? '' : '（尚未进入转化模式）'}`,
    }
}

export type HandAreaProps = {
    /** 正在查看的武将（决定手牌内容与「已明置」标记）；未选定武将时不画牌 */
    general: GeneralClientView | null | undefined
    /** 是否在看自己的武将：别人的手牌不展示内容 */
    visible: boolean
    /** 已按整理快照排序好的手牌 */
    cards: Card[]
    metrics: HandCardMetrics
    /** 手牌压到极限、改用紧凑清单 */
    listMode: boolean
    /** 玩家强制切到牌面视图（拖动出牌需要牌面） */
    forceCardRow: boolean
    onToggleForceCardRow: () => void
    onArrange: () => void
    /** 当前排序方式：类别 / 花色 / 点数（按钮上显示） */
    sortMode: HandSortMode
    /** 整理手牌不可用时的原因（联诛 / 非己方手牌） */
    arrangeDisabled?: boolean
    arrangeDisabledText?: string
    /** 当前手牌上限与弃牌阶段信息：贴在工具行右端（手牌正上方） */
    handLimit: number
    discardNeed: number
    discardStage: boolean
    /** 牌面状态：可用 / 不可用 / 可经技能转化，用于光效与置灰分级 */
    cardVisual?: (card: Card) => 'usable' | 'unusable' | 'convertible' | undefined
    /** 花色受限的弃牌询问（火攻）：异花色手牌需要明显置灰，与普通“暂不可用”区分 */
    suitLocked?: boolean
    /** 牌被技能「视为」另一张牌时的标注（龙怒/武圣等）；没转化时为 undefined */
    cardConversion?: (card: Card) => HandCardConversion | undefined
    /** 手牌区 DOM，用于量宽度 */
    handRef: Ref<HTMLDivElement>
    /** 当前是否允许选牌 */
    selectable: boolean
    activeSkillId: string | null
    /** 明策只能交装备牌或【杀】 */
    isMingceCard: (card: Card) => boolean
    selectedIds: string[]
    /** 该牌是否压暗（表示这次选牌不收它） */
    dimmed: (card: Card) => boolean
    onClickCard: (cardId: string) => void
    draggingCardId: string | undefined
    onDragStart: (e: ReactPointerEvent<HTMLDivElement>, card: Card) => void
    /** 询问 / 操作坞：由页面传进来，和「整理手牌」并排放在工具行右端。
        以前它浮在手牌区上方（`bottom:190px`），会压住下排武将卡的装备栏；放进工具行后
        它只占一条本就空着的横带，不再盖牌桌。 */
    dock?: ReactNode
    tooltip: TooltipHandlers
}

export function HandArea(props: HandAreaProps) {
    const {
        general, visible, cards, metrics, listMode, forceCardRow, onToggleForceCardRow,
        onArrange, sortMode, arrangeDisabled, arrangeDisabledText, handRef, selectable, activeSkillId, isMingceCard,
        selectedIds, dimmed, onClickCard, draggingCardId, onDragStart, tooltip, dock,
        cardVisual, cardConversion, suitLocked,
        handLimit, discardNeed, discardStage,
    } = props
    const revealedIds = new Set((general?.revealedCards ?? []).map((rc) => rc.id))
    const handCount = general?.hand?.length ?? general?.handCount ?? 0
    const overLimit = visible && handCount > handLimit
    const limitPct = handLimit > 0 ? Math.min(100, Math.round((handCount / handLimit) * 100)) : 100
    const discardPct = discardNeed > 0 ? Math.min(100, Math.round((selectedIds.length / discardNeed) * 100)) : 100
    const handCardsClass = `hand-cards ${metrics.edge ? 'show-edge' : ''} ${metrics.band ? 'show-band' : ''} ${listMode ? 'list-mode' : ''}${overLimit ? ' over-limit' : ''}${discardStage ? ' discard-stage' : ''}${suitLocked ? ' suit-locked' : ''}`
    const sortLabel = HAND_SORT_MODE_LABEL[sortMode]
    const nextSortLabel = HAND_SORT_MODE_LABEL[nextHandSortMode(sortMode)]
    const sortRuleText = sortMode === 'category'
        ? '类别：基本牌（【闪】【桃】【酒】【杀】优先）→ 锦囊牌 → 装备牌'
        : sortMode === 'suit'
            ? '花色：♠ → ♥ → ♣ → ♦，同花色内点数从小到大'
            : '点数：A → K 从小到大'

    return (
        <div className="hand-main">
            <div className="hand-tools">
                {visible && general && (
                    <>
                        <span className={`hand-limit-pill${overLimit ? ' over' : ''}`}
                            title={`手牌 ${handCount} 张，上限 ${handLimit} 张${overLimit ? `，需弃 ${handCount - handLimit} 张` : ''}`}>
                            <span className="hand-pill-text">手牌 <b>{handCount}</b>/{handLimit}</span>
                            <span className="hand-pill-meter" aria-hidden="true"><i style={{ width: `${limitPct}%` }} /></span>
                        </span>
                        {discardStage && (
                            <span className={`hand-discard-pill${selectedIds.length >= discardNeed ? ' ready' : ''}`}
                                title="弃牌阶段：点选手牌直到达到需弃张数，再按「确认弃牌」">
                                <span className="hand-pill-text">需弃 <b>{discardNeed}</b> · 已选 <b>{selectedIds.length}</b></span>
                                <span className="hand-pill-meter" aria-hidden="true"><i style={{ width: `${discardPct}%` }} /></span>
                            </span>
                        )}
                    </>
                )}
                {metrics.listMode && (
                    <button className="btn btn-tool"
                        onMouseEnter={(e) => tooltip.onEnter(e, { title: '', items: [{ name: '', desc: '手牌太多，牌面已压到只剩一条边：在清单视图与牌面视图之间切换（清单里点牌一样能出牌/弃牌）' }] })}
                        onMouseMove={tooltip.onMove}
                        onMouseLeave={tooltip.onLeave}
                        onClick={onToggleForceCardRow}>
                        {forceCardRow ? '清单视图' : '牌面视图'}
                    </button>
                )}
                {/* 询问 / 操作坞：和手牌条同一条横带，右端对齐 */}
                {dock && <div className="hand-tools-dock">{dock}</div>}
            </div>
            <div className="hand-cards-row">
                <div className={handCardsClass}
                    ref={handRef} style={metrics.style}>
                    {general && visible ? (
                        <>
                            {listMode ? (
                                /* 手牌多到窄条信息列也放不下：紧凑清单兜底（不常驻，仅此时出现） */
                                <div className="hand-chip-grid">
                                    {cards.map((card) => {
                                        const chipRed = card.suit === CardSuit.HEART || card.suit === CardSuit.DIAMOND
                                        const visual = cardVisual?.(card)
                                        const conv = cardConversion?.(card)
                                        const chipDisabled = !selectable
                                            || ((activeSkillId === 'chengong_mingce' || activeSkillId === 'chengong_jie_mingce') && !isMingceCard(card))
                                        const chipSelected = selectedIds.includes(card.id)
                                        return (
                                            <button key={card.id} type="button"
                                                className={`hand-chip ${chipRed ? 'red' : 'black'} ${chipSelected ? 'selected' : ''} ${dimmed(card) ? 'dimmed' : ''} ${revealedIds.has(card.id) ? 'revealed' : ''}${visual ? ` card-visual-${visual}` : ''}${discardStage ? ' discard-candidate' : ''}${discardStage && chipSelected ? ' discard-mark' : ''}`}
                                                disabled={chipDisabled}
                                                onClick={() => onClickCard(card.id)}
                                                onMouseEnter={(e) => {
                                                    const c = cardTooltipContent(card.name)
                                                    const extra = revealedIds.has(card.id) ? '已明置：对所有角色可见' : ''
                                                    const extras: { name: string; desc: string }[] = []
                                                    if (conv) extras.push(conversionTooltipItem(conv))
                                                    if (extra) extras.push({ name: '', desc: extra })
                                                    if (c) tooltip.onEnter(e, { title: c.title, items: extras.length ? [...c.items, ...extras] : c.items })
                                                    else if (extras.length) tooltip.onEnter(e, { title: '', items: extras })
                                                }}
                                                onMouseMove={tooltip.onMove}
                                                onMouseLeave={tooltip.onLeave}>
                                                <b>{valueName(card.value)}{suitSymbol(card.suit)}</b>
                                                <span>{cardNameOf(card.name)}</span>
                                                {conv
                                                    ? <em className={`chip-conv${conv.inEffect ? ' active' : ''}`}
                                                        title={`${conv.skillName}：${conv.inEffect ? '视为' : '可转化当'}【${conv.name}】`}>{conv.name}</em>
                                                    : visual === 'convertible' && <em className="chip-conv" title="可经主动技能转化">转</em>}
                                                {discardStage && chipSelected && <em className="chip-discard">弃</em>}
                                            </button>
                                        )
                                    })}
                                </div>
                            ) : cards.length === 0 ? (
                                /* 空手牌也要给个落点：整条黑带什么都不画时，玩家会以为手牌显示坏了 */
                                <div className="hand-empty-hint" role="status">手牌已空</div>
                            ) : (
                                cards.map((card) => {
                                    const conv = cardConversion?.(card)
                                    return (
                                        <PlayingCard
                                            key={card.id} card={card}
                                            selected={selectedIds.includes(card.id)}
                                            dragging={draggingCardId === card.id}
                                            onClick={() => onClickCard(card.id)}
                                            onPointerDown={(e) => onDragStart(e, card)}
                                            dimmed={dimmed(card)}
                                            visual={cardVisual?.(card)}
                                            conversion={conv}
                                            revealed={revealedIds.has(card.id)}
                                            discardCandidate={discardStage}
                                            discardMark={discardStage && selectedIds.includes(card.id)}
                                            onTooltipEnter={(e) => {
                                                const c = cardTooltipContent(card.name)
                                                const extras: { name: string; desc: string }[] = []
                                                if (conv) extras.push(conversionTooltipItem(conv))
                                                if (revealedIds.has(card.id)) extras.push({ name: '', desc: '已明置：对所有角色可见' })
                                                if (c) tooltip.onEnter(e, { title: c.title, items: extras.length ? [...c.items, ...extras] : c.items })
                                                else if (extras.length) tooltip.onEnter(e, { title: '', items: extras })
                                            }}
                                            onTooltipMove={tooltip.onMove}
                                            onTooltipLeave={tooltip.onLeave}
                                        />
                                    )
                                })
                            )}
                        </>
                    ) : null}
                </div>
                {/* 三国杀 OL 式入口：贴在牌列最右端的小按钮「整理」，手牌≥4 时出现，点一次即自动排好 */}
                {visible && general && handCount >= 4 && (
                    <div className="hand-side-actions">
                        <button type="button"
                            className="hand-arrange-btn"
                            aria-label={`整理手牌（当前：${sortLabel}）`}
                            disabled={arrangeDisabled}
                            title={arrangeDisabled ? (arrangeDisabledText ?? '当前无法整理手牌') : undefined}
                            onMouseEnter={(e) => tooltip.onEnter(e, { title: '', items: [{
                                name: '',
                                desc: arrangeDisabled
                                    ? (arrangeDisabledText ?? '当前无法整理手牌')
                                    : `整理手牌：当前按${sortLabel}整理（${sortRuleText}）；再点一次切换为${nextSortLabel}。也可直接拖动牌面调整手牌顺序（两者都会同步到本回合「最中间的牌」）；数字键 1–0 可直接点选对应手牌，Esc 取消当前选牌`,
                            }] })}
                            onMouseMove={tooltip.onMove}
                            onMouseLeave={tooltip.onLeave}
                            onClick={onArrange}>
                            整理·{sortLabel}
                        </button>
                    </div>
                )}
            </div>
        </div>
    )
}
