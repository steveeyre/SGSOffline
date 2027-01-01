/**
 * 底边带右端、紧贴主视角卡的装备栏：当前视角武将的五件装备，一行一件。
 *
 * 以前装备挂在每张座位卡的信息条里（3 行两列的小格子），要拿装备区的牌当手牌用时，
 * 手牌区会临时多出一排「装备区：」的选择牌。两处都不好点：格子只有 15px 高，
 * 而且和手牌不在一起。现在对齐三国杀 OL 的摆法——装备单独成栏，贴在右下主视角卡左侧，
 * 技能/响应允许拿装备时，这一栏的牌自己亮起来、直接点选（走的是同一条选牌通道）。
 *
 * 栏头不写字：原来那句「装备区 + 武将名」已去掉（主视角卡就在旁边），五槽均分栏高、与手牌区齐平。
 * 谁点谁翻：这一栏永远画「正在查看的那名武将」的装备，点自己的座位卡即可切换。
 */
import { EquipSlot, type Card, type GeneralClientView } from 'sgsoffline-shared'
import { cardNameOf, suitSymbol, valueName } from '../../engine/card-utils'
import { EQUIP_TYPE_ICONS, equipTooltipContent } from './display-parts'

export interface EquipDockProps {
    /** 当前视角武将；为 null 时整栏留空位 */
    general: GeneralClientView | null
    /** 哪些装备牌此刻能当手牌选中；null 表示本情境不能选（只看不点） */
    selectable: ((card: Card) => boolean) | null
    selectedIds: string[]
    onClickCard: (cardId: string) => void
    onEquipTooltip?: (e: React.MouseEvent, card: Card) => void
    onTooltipMove?: (e: React.MouseEvent) => void
    onTooltipLeave?: () => void
}

/** 展示顺序与座位卡一致：武器 / 防具 / +1 马 / -1 马 / 宝物（+1 马在左，-1 马在右） */
const SLOTS: { slot: EquipSlot; label: string }[] = [
    { slot: EquipSlot.WEAPON, label: '武器' },
    { slot: EquipSlot.ARMOR, label: '防具' },
    { slot: EquipSlot.PLUS_HORSE, label: '+1' },
    { slot: EquipSlot.MINUS_HORSE, label: '-1' },
    { slot: EquipSlot.TREASURE, label: '宝物' },
]

export function EquipDock({
    general, selectable, selectedIds, onClickCard, onEquipTooltip, onTooltipMove, onTooltipLeave,
}: EquipDockProps) {
    // 有牌真的能点时整栏抬一次底色：`selectable` 非空只说明"处在选牌情境"，
    // 手上那件装备未必在这个技能的过滤条件里（比如只收黑桃）
    const anyPickable = SLOTS.some(({ slot }) => {
        const card = general?.equip?.[slot]
        return !!(card && selectable && selectable(card))
    })
    return (
        <div className={`equip-dock${anyPickable ? ' picking' : ''}`} aria-label="装备区">
            <div className="equip-dock-list">
                {SLOTS.map(({ slot, label }) => {
                    const card = general?.equip?.[slot] ?? null
                    const abolished = !!general?.abolishedSlots?.includes(slot)
                    // 规则的唯一来源在 selectors.equipSelectFilterOf：这里只按它的判定上色
                    const pickable = !!(card && selectable && selectable(card))
                    const selected = !!card && selectedIds.includes(card.id)
                    const dimmed = !!card && !!selectable && !pickable
                    // 空槽也写栏位名（武器 / 防具 / +1 / -1 / 宝物）：只画图标时五个空槽长得一样，
                    // 分不清是「马」还是「宝物」；名字走 .empty 的低对比色，不抢已装备的牌名
                    const text = card
                        ? cardNameOf(card.name)
                        : abolished ? '已废除' : label
                    return (
                        <div
                            key={slot}
                            className={`equip-slot${card ? '' : ' empty'}${abolished ? ' abolished' : ''}${pickable ? ' pickable' : ''}${selected ? ' selected' : ''}${dimmed ? ' dimmed' : ''}`}
                            role={pickable ? 'button' : undefined}
                            tabIndex={pickable ? 0 : undefined}
                            title={card
                                ? `${equipTooltipContent(card).title}${pickable ? '（点选：这次可以拿装备区的牌）' : ''}`
                                : abolished ? `${label}栏：已废除` : `${label}位：空`}
                            onClick={pickable ? () => onClickCard(card!.id) : undefined}
                            onKeyDown={pickable ? (e) => {
                                if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClickCard(card!.id) }
                            } : undefined}
                            onMouseEnter={card && onEquipTooltip ? (e) => onEquipTooltip(e, card) : undefined}
                            onMouseMove={card ? onTooltipMove : undefined}
                            onMouseLeave={card ? onTooltipLeave : undefined}
                        >
                            <span className="equip-slot-label">
                                <img
                                    className={`equip-type-icon${slot === EquipSlot.MINUS_HORSE ? ' minus-horse' : ''}`}
                                    src={EQUIP_TYPE_ICONS[slot]}
                                    alt={label}
                                    draggable={false}
                                />
                            </span>
                            {text && <span className={`equip-slot-name${card || abolished ? '' : ' equip-slot-hint'}`}>{text}</span>}
                            {card && (
                                <span className="equip-slot-meta">{suitSymbol(card.suit)}{valueName(card.value)}</span>
                            )}
                        </div>
                    )
                })}
            </div>
        </div>
    )
}
