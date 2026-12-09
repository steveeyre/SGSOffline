import { useEffect, useRef, useState } from 'react'
import {
    Faction,
    SeatRole,
    Card,
    CardSuit,
    CardCategory,
    EquipmentCardName,
    GeneralClientView,
} from 'sgsoffline-shared'
import { GENERAL_IMAGE } from '../../data/generalImages'
import { cardImageOf } from '../../data/cardImages'
import { CARD_TOOLTIP } from '../../data/tooltipData'
import { GENERALS } from '../../engine/generals'
import { cardNameOf, suitSymbol, valueName } from '../../engine/card-utils'
import './card-face.css'
/** 武将显示名统一取 generals.ts，避免同一武将在选将页与对战页显示不同名字 */
export const GENERAL_NAMES: Record<string, string> = Object.fromEntries(GENERALS.map((def) => [def.id, def.name]))
export const GENERAL_NAME_SET = new Set(Object.values(GENERAL_NAMES))

export function isRedSuit(suit: string) {
    return suit === CardSuit.HEART || suit === CardSuit.DIAMOND
}

/** 花色图标：只用于牌面；日志、气泡等纯文本角落继续用 suitSymbol */
const SUIT_ICON: Record<string, string> = {
    [CardSuit.SPADE]: '/image/system/cardsuit/spade.png',
    [CardSuit.HEART]: '/image/system/cardsuit/heart.png',
    [CardSuit.CLUB]: '/image/system/cardsuit/club.png',
    [CardSuit.DIAMOND]: '/image/system/cardsuit/diamond.png',
}

/** 贴图缺失（单文件版 / 未拷素材）时退回 Unicode 花色，避免出现破图 */
function SuitGlyph({ suit, pip, className }: { suit: string; pip: string; className: string }) {
    const [failed, setFailed] = useState(false)
    if (failed) return <span className={className}>{pip}</span>
    return (
        <img className={className} src={SUIT_ICON[suit]} alt=""
            draggable={false} onError={() => setFailed(true)} />
    )
}

/** 装备区只露类型图标 + 双字简称（青龙偃月刀 → 青龙），其余信息走悬停 */
export function equipShortName(name: string): string {
    if (name === EquipmentCardName.PLUS_HORSE) return '+1'
    if (name === EquipmentCardName.MINUS_HORSE) return '-1'
    return cardNameOf(name).slice(0, 2)
}

/** 装备悬停气泡：花色点数 + 效果说明（武器说明里已含攻击范围） */
export function equipTooltipContent(card: Card) {
    const full = cardNameOf(card.name)
    const detail = CARD_TOOLTIP[card.name]?.desc ?? ''
    const range = card.attackRange && !detail.startsWith('攻击范围') ? `攻击范围${card.attackRange}。` : ''
    return {
        title: full,
        items: [{ name: `${suitSymbol(card.suit as CardSuit)}${valueName(card.value as number)}`, desc: `${range}${detail}` }],
    }
}

export function HpGems({ hp, maxHp }: { hp: number; maxHp: number }) {
    // 首帧不播动画：只在体力变化时让变动的那颗血珠闪一下
    const mounted = useRef(false)
    useEffect(() => { mounted.current = true }, [])
    return (
        <div className="hp-gems" title={`${hp}/${maxHp}`}>
            {Array.from({ length: Math.max(0, maxHp) }, (_, i) => {
                const on = i < hp
                const anim = mounted.current ? (on ? ' charging' : ' breaking') : ''
                return (
                    <span key={`${i}-${on ? 'on' : 'off'}`}
                        className={`hp-gem ${on ? 'on' : 'off'}${anim}`} />
                )
            })}
        </div>
    )
}

export function GeneralPanel({
    general, index, isActive, isTarget, isDragAllowed, onSelect, isViewing, fx, showSeatRole = true,
    onTooltipEnter, onTooltipMove, onTooltipLeave, onEquipTooltip,
}: {
    general: GeneralClientView
    index: number
    isActive: boolean
    isTarget: boolean
    isDragAllowed?: boolean
    onSelect?: (i: number) => void
    isViewing?: boolean
    fx?: 'hit' | 'pointer' | 'cast' | null
    /** 是否显示主帅/前锋标记（欢乐成双没有这两种身份） */
    showSeatRole?: boolean
    onTooltipEnter?: (e: React.MouseEvent) => void
    onTooltipMove?: (e: React.MouseEvent) => void
    onTooltipLeave?: () => void
    /** 悬停装备牌：花色、点数、攻击范围等细节 */
    onEquipTooltip?: (e: React.MouseEvent, card: Card) => void
}) {
    const factionCls = general.faction === Faction.WARM ? 'warm' : 'cool'
    const imgSrc = GENERAL_IMAGE[general.generalId]
    const name = GENERAL_NAMES[general.generalId] ?? general.generalId
    return (
        <div
            data-general-index={index}
            className={`general-panel faction-${factionCls} ${isActive ? 'active' : ''} ${isTarget ? 'target' : ''} ${isDragAllowed ? 'drag-allowed' : ''} ${!general.alive ? 'dead' : ''} ${isViewing ? 'viewing' : ''} ${general.chained ? 'chained' : ''} ${fx ? `fx-${fx}` : ''}`}
            onClick={() => onSelect?.(index)}
            onMouseEnter={onTooltipEnter}
            onMouseMove={onTooltipMove}
            onMouseLeave={onTooltipLeave}
        >
            <div className="general-card-img">
                <span className="general-portrait-placeholder">{name[0]}</span>
                {imgSrc && (
                    <img src={imgSrc} alt={name} className="general-portrait" decoding="async"
                        onError={(e) => { e.currentTarget.style.display = 'none' }} />
                )}
                <span className="hp-badge" title={`体力 ${general.hp}/${general.maxHp}${(general.armorPoints ?? 0) > 0 ? `，护甲 ${general.armorPoints}` : ''}`}>
                    {general.hp}/{general.maxHp}
                    {(general.armorPoints ?? 0) > 0 && <em className="armor-tag">+{general.armorPoints}</em>}
                </span>
                {showSeatRole && general.seatRole === SeatRole.COMMANDER && <span className="commander-badge">帅</span>}
                {showSeatRole && general.seatRole !== SeatRole.COMMANDER && <span className="flank-badge">锋</span>}
            </div>
            {general.chained && <div className="chain-overlay" title="横置：受到火焰或雷电伤害时会传导" />}
            {general.flipped && (
                <span className="chain-badge"
                    style={{ left: '-4px', right: 'auto', color: '#c9b3ff', borderColor: '#7a63b8', boxShadow: '0 0 8px rgba(150,120,220,0.45)' }}
                    title="翻面：下次回合开始时翻回正面并跳过该回合">
                    背
                </span>
            )}
            {(general.lieMarks ?? 0) > 0 && (
                <span className="chain-badge"
                    style={{ left: 'auto', right: '-4px', top: '36px', color: '#ff9c6b', borderColor: '#b85c2c', boxShadow: '0 0 8px rgba(220,110,50,0.45)' }}
                    title={`烈：受到伤害时防止此伤害并移去1个“烈”（剩余 ${general.lieMarks}）`}>
                    烈{general.lieMarks}
                </span>
            )}
            {general.generalId === 'yanyan' && (
                <span className="chain-badge"
                    style={{ left: 'auto', right: '-4px', color: '#cfd8e3', borderColor: '#8b9bb0', boxShadow: '0 0 8px rgba(140,170,200,0.35)' }}
                    title={`拒战当前状态：${general.juzhanYang === false ? '阴（使用杀可获得目标一张牌）' : '阳（成为杀的目标可各摸一张）'}`}>
                    {general.juzhanYang === false ? '阴' : '阳'}
                </span>
            )}
            {general.generalId === 'lisu' && (general.pearlMarks ?? 0) > 0 && (
                <span className="chain-badge"
                    style={{ left: 'auto', right: '-4px', top: '18px', color: '#e8d9ff', borderColor: '#8f74c9', boxShadow: '0 0 8px rgba(150,120,220,0.4)' }}
                    title={`利熏：持有 ${general.pearlMarks} 个“珠”（出牌阶段开始时判定，点数小于“珠”数则弃置至多“珠”数张手牌并失去差额体力；馈珠获得多于一张牌时可移去1个）`}>
                    珠{general.pearlMarks}
                </span>
            )}
            {(general.orangeMarks ?? 0) > 0 && (
                <span className="chain-badge"
                    style={{ left: 'auto', right: '-4px', top: '18px', color: '#ffcf6b', borderColor: '#c99a3c', boxShadow: '0 0 8px rgba(220,170,60,0.4)' }}
                    title={`怀橘：持有 ${general.orangeMarks} 个“橘”，受伤时防止伤害并移去1个`}>
                    橘{general.orangeMarks}
                </span>
            )}
            {(general.jueMarks ?? 0) > 0 && (
                <span className="chain-badge"
                    style={{ left: '-4px', right: 'auto', top: '54px', color: '#ffd9a0', borderColor: '#b0822f', boxShadow: '0 0 8px rgba(200,150,60,0.45)' }}
                    title={`袭爵：持有 ${general.jueMarks} 个“爵”，可移去1个发动【突袭】或【骁果】`}>
                    爵{general.jueMarks}
                </span>
            )}
            {general.jiaozhaoAs && (
                <span className="chain-badge"
                    style={{ left: '-4px', right: 'auto', top: '18px', color: '#ffe9a8', borderColor: '#b08a3a', fontSize: '10px' }}
                    title={`矫诏：本回合可将展示的牌当【${cardNameOf(general.jiaozhaoAs)}】使用`}>
                    诏
                </span>
            )}
            {general.zhichiImmune && (
                <span className="chain-badge" style={{ left: 'auto', right: '-4px', color: '#ffd27f', borderColor: '#d0a057', boxShadow: '0 0 8px rgba(220,170,80,0.45)' }}
                    title="智迟：本回合【杀】和普通锦囊牌对此武将无效">免</span>
            )}
            {general.abolishedJudgeZone && (
                <span className="chain-badge"
                    style={{ left: '-4px', right: 'auto', top: '36px', color: '#d0b8ff', borderColor: '#7a63b8' }}
                    title="雄乱：判定区已废除">
                    废判
                </span>
            )}
            {(general.zhongyiCards?.length ?? 0) > 0 && (() => {
                const zyCards = general.zhongyiCards!
                const zyNames = zyCards.map((c) => `${suitSymbol(c.suit)}${valueName(c.value)}${cardNameOf(c.name)}`).join('、')
                return (
                    <span className="chain-badge"
                        style={{ left: '-4px', right: 'auto', top: '72px', color: '#ffd0d0', borderColor: '#a85050', boxShadow: '0 0 8px rgba(200,90,90,0.45)' }}
                        title={`忠义：武将牌上有 ${zyCards.length} 张“忠义”牌——${zyNames}（使用【杀】无视防具且伤害+1，该【杀】结算完毕后置入弃牌堆）`}>
                        忠义{zyCards.length}
                    </span>
                )
            })()}
            {(general.generalPile?.length ?? 0) > 0 && (() => {
                const pileCards = general.generalPile!
                const pileNames = pileCards.map((c) => `${suitSymbol(c.suit)}${valueName(c.value)}${cardNameOf(c.name)}`).join('、')
                const kongsheng = !!general.kongshengActive
                const pileLabel = kongsheng ? '箜'
                    : general.generalId === 'liufeng_jie' ? '逆'
                        : (general.generalId === 'chengpu' || general.generalId === 'chengpu_jie') ? '醇'
                            : general.generalId === 'guanqiujian' ? '荣'
                                    : general.generalId === 'dengai' ? '田'
                                        : general.generalId === 'zhonghui_jie' ? '权'
                                            : general.generalId === 'lukai' ? '玄'
                                                : general.generalId === 'zhanghe_sp' ? '旋'
                                                    : '牌'
                const pileTip = kongsheng
                    ? `箜声：武将牌上有 ${pileCards.length} 张牌——${pileNames}（本回合结束阶段使用其中的装备牌，并获得其余的牌）`
                    : pileLabel === '逆'
                        ? `陷嗣：武将牌上有 ${pileCards.length} 张“逆”——${pileNames}（其他角色可移去两张视为对你使用【杀】）`
                        : pileLabel === '醇'
                            ? `醇醪：武将牌上有 ${pileCards.length} 张“醇”——${pileNames}（濒死时当【酒】使用）`
                            : pileLabel === '荣'
                                    ? `征荣：武将牌上有 ${pileCards.length} 张“荣”——${pileNames}（鸿举觉醒用）`
                                    : pileLabel === '田'
                                        ? `屯田：武将牌上有 ${pileCards.length} 张“田”——${pileNames}（可当【顺手牵羊】使用）`
                                        : pileLabel === '权'
                                            ? `权计：武将牌上有 ${pileCards.length} 个“权”——${pileNames}（手牌上限+${pileCards.length}）`
                                            : pileLabel === '玄'
                                                ? `玄注：武将牌上有 ${pileCards.length} 张“玄注”——${pileNames}（再置入装备牌时移去它们并摸等量的牌）`
                                                : pileLabel === '旋'
                                                    ? `周旋：武将牌上有 ${pileCards.length} 张“旋”——${pileNames}（使用牌后可摸等量的牌并移去一张“旋”，弃牌阶段开始时收回）`
                                                    : `武将牌上有 ${pileCards.length} 张牌——${pileNames}`
                return (
                    <span className="chain-badge"
                        style={{ left: '-4px', right: 'auto', top: '54px', color: '#6b3f00', borderColor: '#a8802f', boxShadow: '0 0 8px rgba(210,170,80,0.45)' }}
                        title={pileTip}>
                        {pileLabel}{pileCards.length}
                    </span>
                )
            })()}
            {(general.liangCards ?? 0) > 0 && (
                <span className="chain-badge"
                    style={{ left: 'auto', right: '-4px', top: '72px', color: '#d8f0b0', borderColor: '#6f9a3c', boxShadow: '0 0 8px rgba(140,190,80,0.4)' }}
                    title={`屯储：武将牌上有 ${general.liangCards} 张“粮”（可用于发动【输粮】）`}>
                    粮{general.liangCards}
                </span>
            )}
            <div className="general-info">
                <div className="general-name">
                    <span>{name}</span>
                </div>
                <HpGems hp={general.hp} maxHp={general.maxHp} />
                <div className="general-hand-count">手牌 {general.handCount}</div>
                {(general.revealedCards?.length ?? 0) > 0 && (
                    <div className="general-known-hand" title="已公开亮出的手牌（火攻等）">
                        {general.revealedCards!.map((c) => (
                            <span key={c.id} className="known-hand-chip">
                                {suitSymbol(c.suit)}{valueName(c.value)}{cardNameOf(c.name)}
                            </span>
                        ))}
                    </div>
                )}
                {/* 装备区：类型图标 + 双字简称，第二行补花色点数（花色决定【顺手牵羊】等判定，不能只靠悬停） */}
                {(general.equip.weapon || general.equip.armor || general.equip.plus_horse || general.equip.minus_horse) && (
                    <div className="general-equip-zone">
                        {([
                            [general.equip.weapon, '⚔', 'equip-weapon'],
                            [general.equip.armor, '🛡', 'equip-armor'],
                            [general.equip.minus_horse, '🐎', 'equip-horse'],
                            [general.equip.plus_horse, '🐎', 'equip-horse'],
                        ] as [Card | undefined, string, string][]).map(([card, icon, cls]) => card && (
                            <div
                                key={cls + card.id}
                                className={`equip-item ${cls}`}
                                title={equipTooltipContent(card).title}
                                onMouseEnter={onEquipTooltip ? (e) => onEquipTooltip(e, card) : undefined}
                                onMouseMove={onEquipTooltip ? onTooltipMove : undefined}
                                onMouseLeave={onEquipTooltip ? onTooltipLeave : undefined}
                            >
                                <span className="equip-name">{icon}{equipShortName(card.name)}</span>
                                <span className="equip-meta">{suitSymbol(card.suit)}{valueName(card.value)}</span>
                            </div>
                        ))}
                    </div>
                )}
                {/* 判定区 */}
                {general.judgeZone && general.judgeZone.length > 0 && (
                    <div className="general-judge-zone">
                        {general.judgeZone.map((card) => {
                            const meta = card.name === 'overindulgence'
                                ? { cls: 'judge-le', icon: '乐', label: '乐不思蜀' }
                                : card.name === 'lightning'
                                    ? { cls: 'judge-lei', icon: '雷', label: '闪电' }
                                    : { cls: 'judge-bing', icon: '兵', label: '兵粮寸断' }
                            return (
                                <div key={card.id}
                                    className={`judge-item ${meta.cls}`}
                                    title={`${meta.label} ${suitSymbol(card.suit)}${valueName(card.value)}`}>
                                    <span className="judge-icon">{meta.icon}</span>
                                    <span className="judge-meta">{suitSymbol(card.suit)}{valueName(card.value)}</span>
                                </div>
                            )
                        })}
                    </div>
                )}
            </div>
            {!general.alive && <div className="general-dead-overlay">阵亡</div>}
            {general.alive && general.hasActed && <div className="general-acted-badge">已行动</div>}
            {/* 选中目标：四角准星 + 卡内红晕，比一道细边框显眼 */}
            {isTarget && (
                <span className="target-lock" aria-hidden="true">
                    <span className="tl-veil" />
                    <span className="tl-shine" />
                    <i className="tl-corner tl-tl" />
                    <i className="tl-corner tl-tr" />
                    <i className="tl-corner tl-bl" />
                    <i className="tl-corner tl-br" />
                </span>
            )}
        </div>
    )
}

/** 延时锦囊：牌面走另一套贴图（紫墨雷纹），与普通锦囊区分 */
const DELAYED_TRICK_NAMES = new Set(['overindulgence', 'supply_shortage', 'lightning'])

/** 牌面类别 → 牌框贴图 */
function cardSkin(card: Card): 'basic' | 'trick' | 'equip' | 'delayed' {
    if (card.category === CardCategory.BASIC) return 'basic'
    if (card.category === CardCategory.EQUIPMENT) return 'equip'
    if (DELAYED_TRICK_NAMES.has(card.name)) return 'delayed'
    return 'trick'
}

/** 牌名字号由 CSS 按字数收（--cf-name-len）：竖排只占一列，字数多的牌自动缩字号 */

export function PlayingCard({ card, selected, dragging, onClick, dimmed, revealed, onTooltipEnter, onTooltipMove, onTooltipLeave, onPointerDown }: {
    card: Card; selected: boolean; dragging?: boolean; onClick?: () => void; dimmed?: boolean;
    /** 该手牌已被技能“明置”（会盟 / 义从）：对所有角色可见 */
    revealed?: boolean;
    onTooltipEnter?: (e: React.MouseEvent) => void;
    onTooltipMove?: (e: React.MouseEvent) => void;
    onTooltipLeave?: () => void;
    onPointerDown?: (e: React.PointerEvent<HTMLDivElement>) => void;
}) {
    const red = isRedSuit(card.suit)
    const label = cardNameOf(card.name)
    const skin = cardSkin(card)
    // 素材缺失时不再渲染插画层，牌名回到常显状态
    const [artFailed, setArtFailed] = useState(false)
    const art = artFailed ? undefined : cardImageOf(card.name, card.suit, card.value)
    const pip = suitSymbol(card.suit)
    const value = valueName(card.value)
    return (
        <div data-card-id={card.id}
            className={`playing-card cf cf-${skin} ${art ? 'cf-has-art' : ''} ${selected ? 'selected' : ''} ${dragging ? 'dragging-source' : ''} ${red ? 'red' : 'black'} ${dimmed ? 'dimmed' : ''} ${revealed ? 'revealed' : ''}`}
            style={{ '--cf-name-len': label.length } as React.CSSProperties}
            onClick={onClick}
            onPointerDown={onPointerDown}
            onMouseEnter={onTooltipEnter}
            onMouseMove={onTooltipMove}
            onMouseLeave={onTooltipLeave}
        >
            <div className="cf-frame" />
            {art && (
                <div className="cf-art">
                    <img src={art} alt="" loading="lazy" decoding="async" draggable={false}
                        onError={() => setArtFailed(true)} />
                </div>
            )}
            <div className="cf-gloss" />
            <div className="cf-corner top">
                <span className="cf-num">{value}</span>
                <SuitGlyph suit={card.suit} pip={pip} className="cf-pip" />
            </div>
            <div className="cf-name">{label}</div>
            {/* 手牌叠压到只露左侧一条时的窄条信息列：花色点数 + 牌名首字 */}
            <span className="cf-edge" aria-hidden="true">
                <SuitGlyph suit={card.suit} pip={pip} className="cf-edge-pip" />
                <span className="cf-edge-num">{value}</span>
                <span className="cf-edge-name">{label.slice(0, 1)}</span>
            </span>
            <div className="cf-corner bottom">
                <span className="cf-num">{value}</span>
                <SuitGlyph suit={card.suit} pip={pip} className="cf-pip" />
            </div>
            {revealed && <span className="cf-revealed-tag" title="已明置：对所有角色可见">明置</span>}
        </div>
    )
}

/** 日志文本高亮：武将名加粗去括号，技能名紫色，伤害红色 */
/** 响应倒计时：自带计时，只让这一小块每秒重渲染，不拖整页 */
export function highlightLogText(text: string) {
    // 匹配【xxx】
    const parts = text.split(/(【[^】]+】)/g)
    return parts.map((part, i) => {
        if (part.startsWith('【') && part.endsWith('】')) {
            const inner = part.slice(1, -1)
            // 武将名不套括号，改用加粗，一行里不再堆满【】
            if (GENERAL_NAME_SET.has(inner)) {
                return <b key={i} className="log-general">{inner}</b>
            }
            // 伤害相关
            if (part.includes('伤害') || part.includes('濒死') || part.includes('阵亡')) {
                return <span key={i} className="log-damage">{part}</span>
            }
            return <span key={i} className="log-skill">{part}</span>
        }
        // 高亮伤害数字
        if (part.includes('伤害')) {
            return <span key={i} className="log-damage">{part}</span>
        }
        return part
    })
}

