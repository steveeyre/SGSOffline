import { useEffect, useRef, useState } from 'react'
import {
    Faction,
    SeatRole,
    Card,
    CardSuit,
    CardCategory,
    EquipmentCardName,
    EquipSlot,
    GeneralClientView,
} from 'sgsoffline-shared'
import { GENERAL_IMAGE } from '../../data/generalImages'
import { cardImageOf } from '../../data/cardImages'
import { CARD_TOOLTIP } from '../../data/tooltipData'
import { GENERALS } from '../../engine/generals'
import { cardNameOf, suitSymbol, valueName } from '../../engine/card-utils'
import { conversionStatesOf } from '../../engine/conversion-skill'
import type { HandCardConversion } from './selectors'
import './card-face.css'
/** 武将显示名统一取 generals.ts，避免同一武将在选将页与对战页显示不同名字 */
export const GENERAL_NAMES: Record<string, string> = Object.fromEntries(GENERALS.map((def) => [def.id, def.name]))
export const GENERAL_NAME_SET = new Set(Object.values(GENERAL_NAMES))

/** 三国杀OL互通版装备类型图标：替代“武器 / 防具 / +1 / -1 / 宝物”文字 */
export const EQUIP_TYPE_ICONS: Record<EquipSlot, string> = {
    [EquipSlot.WEAPON]: '/image/ui/sgsol/table/game__seat/new_equip_type_3_new.png',
    [EquipSlot.ARMOR]: '/image/ui/sgsol/table/game__seat/new_equip_type_4_new.png',
    [EquipSlot.PLUS_HORSE]: '/image/ui/sgsol/table/game__seat/new_equip_type_5_new.png',
    [EquipSlot.MINUS_HORSE]: '/image/ui/sgsol/table/game__seat/new_equip_type_6_new.png',
    [EquipSlot.TREASURE]: '/image/ui/sgsol/table/game__seat/new_equip_type_7_new.png',
}

/** 延时锦囊判定图标：乐 / 雷 / 兵 */
export const JUDGE_ICONS: Record<'le' | 'lei' | 'bing', string> = {
    le: '/image/ui/sgsol/table/game__seat/DecideLeBuSiShu_new.png',
    lei: '/image/ui/sgsol/table/game__seat/DecideShanDian_new.png',
    bing: '/image/ui/sgsol/table/game__seat/DecideBingLiangCunDuan_new.png',
}

/** 转换技当前的阴 / 阳徽章：坐在武将卡左下角（主视角卡贴在立绘左下） */
export function ConversionStateBadges({ general, tip, inFace = false }: {
    general: GeneralClientView
    tip?: (text: string) => React.HTMLAttributes<HTMLSpanElement>
    inFace?: boolean
}) {
    const states = conversionStatesOf(general)
    if (states.length === 0) return null
    return (
        <>
            {states.map(({ skillId, name, yang }) => {
                const label = `${name}（转换技）当前：${yang ? '阳' : '阴'}`
                const attrs = tip ? tip(label) : { title: label }
                return (
                    <span key={skillId}
                        className={`conversion-state-badge${inFace ? ' in-face' : ''} ${yang ? 'yang' : 'yin'}`}
                        role="img"
                        aria-label={label}
                        {...attrs}
                    >
                        <img
                            src={yang
                                ? '/image/ui/sgsol/table/game__seat/SeatSate_Yang.png'
                                : '/image/ui/sgsol/table/game__seat/SeatSate_Yin.png'}
                            alt=""
                            draggable={false}
                        />
                    </span>
                )
            })}
        </>
    )
}

/**
 * 【酒】的待消耗状态：使用【酒】后、下一张【杀】把加成消耗掉之前挂在武将卡上。
 * 长醉（严夫人）整回合不清 wineDrunk，所以徽章也会持续显示到回合结束。
 * 数据直接用引擎投影过来的 wineDrunk，不在界面层再推导一份消耗时机。
 */
export function WineStateBadge({ general, tip, inFace = false }: {
    general: GeneralClientView
    tip?: (text: string) => React.HTMLAttributes<HTMLSpanElement>
    inFace?: boolean
}) {
    if (!general.wineDrunk || !general.alive) return null
    const label = '酒：已使用【酒】，下一张【杀】伤害+1（尚未消耗）'
    const attrs = tip ? tip(label) : { title: label }
    return (
        <span
            className={`chain-badge mark-wine wine-state-badge${inFace ? ' in-face' : ''}`}
            role="img"
            aria-label={label}
            {...attrs}
        >
            <i className="mark-glyph" aria-hidden="true">酒</i>
        </span>
    )
}

/** 图形化标记令牌：圆珠字形 + 可选进度点 + 数量徽标，替代纯文字「珠3」 */
function MarkToken({ className, glyph, count, pips, attrs }: {
    className: string
    glyph: string
    count: number
    /** 有明确上限的小计数（如忍戒 4 枚）画出进度点 */
    pips?: number
    attrs?: Record<string, unknown>
}) {
    const total = pips ?? 0
    return (
        <span className={`chain-badge mark-token ${className}`} data-count={count} {...attrs}>
            <i className="mark-glyph" aria-hidden="true">{glyph}</i>
            {total > 0 && total <= 5 && (
                <span className="mark-pips" aria-hidden="true">
                    {Array.from({ length: total }, (_, i) => (
                        <i key={i} className={i < Math.min(count, total) ? 'on' : ''} />
                    ))}
                </span>
            )}
            <b className="mark-count">{count}</b>
        </span>
    )
}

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
    // 无色虚拟牌没有花色贴图，直接走 Unicode 兜底（pip 为空串，等于不显示）
    if (failed || !SUIT_ICON[suit]) return <span className={className}>{pip}</span>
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

/** 勾玉素材：编号即颜色档位（0 空 / 1 朱 / 2 橙 / 3 黄 / 4 浅绿 / 5 绿） */
const MAGATAMA_DIR = '/image/system/magatamas'
const magatamaSrc = (level: number) => `${MAGATAMA_DIR}/${Math.max(0, Math.min(5, level))}.png`

/**
 * 当前体力对应的勾玉颜色档位——按**比例**取，不按绝对点数：
 * 满血绿；≥3/4 浅绿（3/4、4/5）；≥3/5 黄（2/3、3/5）；≥2/5 橙（2/4、2/5）；更少朱（1/3、1/4、1/5）。
 * 按绝对点数会让 4 血将剩 3 点就变浅绿、5 血将剩 3 点才黄，同一个 3/5 在不同将身上读法不一致。
 */
export function magatamaLevelOf(hp: number, maxHp: number): number {
    if (maxHp <= 0 || hp <= 0) return 0
    const ratio = hp / maxHp
    if (hp >= maxHp) return 5
    if (ratio >= 0.75) return 4
    if (ratio >= 0.6) return 3
    if (ratio >= 0.4) return 2
    return 1
}

export function HpGems({ hp, maxHp, layout = 'row' }: {
    hp: number
    maxHp: number
    layout?: 'row' | 'column'
}) {
    // 首帧不播动画：只在体力变化时让变动的那颗血珠闪一下
    const mounted = useRef(false)
    useEffect(() => { mounted.current = true }, [])
    // 剩余的勾玉按「当前体力 / 上限」的比例取色，和实体牌的勾玉读法一致
    const litSrc = magatamaSrc(magatamaLevelOf(hp, maxHp))
    // 体力上限超过 5 才折成「勾玉 logo × 数量」：1~5 点仍是一颗一点的原呈现，
    // 6 点以上（界董卓 8、兀突骨 15 等）逐颗排会撑出 15px×15 的行宽，必须收成标志 + 数量
    const compact = maxHp > 5
    if (compact) {
        return (
            <div className={`hp-gems compact${layout === 'column' ? ' vertical' : ''}`} title={`体力 ${hp}/${maxHp}`}>
                <img className={`hp-gem ${hp > 0 ? 'on' : 'off'}`} src={litSrc} alt="" draggable={false} />
                <span className="hp-count">{hp >= maxHp ? `×${maxHp}` : `×${hp}/${maxHp}`}</span>
            </div>
        )
    }
    return (
        <div className={`hp-gems${layout === 'column' ? ' vertical' : ''}`} title={`${hp}/${maxHp}`}>
            {Array.from({ length: Math.max(0, maxHp) }, (_, i) => {
                const on = i < hp
                const anim = mounted.current ? (on ? ' charging' : ' breaking') : ''
                return (
                    <img key={`${i}-${on ? 'on' : 'off'}`}
                        className={`hp-gem ${on ? 'on' : 'off'}${anim}`}
                        src={on ? litSrc : magatamaSrc(0)}
                        alt="" draggable={false} />
                )
            })}
        </div>
    )
}

/**
 * 手牌摞：座位卡左侧那一列小牌。
 *
 * 手牌数写在上面，下面一张牌背 = 一张手牌（不叠压，数得出来）；明置的那几张（会盟 / 义从 / 亮出的手牌）
 * 翻到正面，看得出是花色点数与牌名。一列摆满 5 张就换到左边再起一列，最多摆 10 张（两列），
 * 再多折成「+N」——斗地主的地主开局二十张，全摆出来会顶到邻卡。
 * 位置在卡左外侧，绝对定位，不参与行内布局，座位间距不随之变化。
 */
export function HandPeek({ cards, revealedIds, count, absolute = true }: {
    cards: Card[]
    revealedIds: Set<string>
    /** 手牌总数（对手的 `cards` 只投影明牌，数量得单独传） */
    count: number
    /** 绝对定位贴在卡左侧（默认；否则参与行内布局） */
    absolute?: boolean
}) {
    if (count <= 0) return null
    const nameOf = (c: Card) => cardNameOf(c.name)
    // 一列 5 张（与 CSS 的 max-height 对齐），最多两列；再多的折成「+N」
    const MAX_SHOWN = 10
    const shownCount = Math.min(count, MAX_SHOWN)
    const faceUp = cards.filter((c) => revealedIds.has(c.id)).slice(0, shownCount)
    const backCount = Math.max(0, shownCount - faceUp.length)
    const rest = count - shownCount
    const tip = cards.length > 0
        ? cards.map((c) => `${nameOf(c)}${revealedIds.has(c.id) ? '（已公开）' : ''}`).join('、')
        : `手牌 ${count} 张`
    return (
        <div className={`hand-peek${absolute ? ' peek-absolute' : ''}`} title={tip}>
            <span className="peek-count">手牌 {count}</span>
            <div className="peek-stack">
                {faceUp.map((c) => (
                    <span key={c.id} className="peek-card peek-revealed" title={`${nameOf(c)}（已公开）`}>
                        <em className="peek-pip">
                            <SuitGlyph suit={c.suit} pip={suitSymbol(c.suit)} className="peek-suit" />
                            <b className="peek-value">{valueName(c.value)}</b>
                        </em>
                        <i className="peek-name">{nameOf(c)}</i>
                    </span>
                ))}
                {Array.from({ length: backCount }, (_, i) => (
                    <span key={`back-${i}`} className="peek-card peek-back" />
                ))}
            </div>
            {rest > 0 && <span className="peek-more">+{rest}</span>}
        </div>
    )
}

/** 武将卡左下角的“自己的”标记与武将牌上的牌（含转换技阴阳、酒）。主视角卡与场上卡共用。 */
export function GeneralMarkTokens({ general, tip, showStates = true }: {
    general: GeneralClientView
    tip?: (text: string) => React.HTMLAttributes<HTMLSpanElement>
    /** 主视角卡已单独渲染贴脸阴阳/酒徽章；此处跳过，避免重复 */
    showStates?: boolean
}) {
    const tipOf = (text: string): Record<string, unknown> =>
        tip ? (tip(text) as unknown as Record<string, unknown>) : { title: text }
    return (
        <>
            {showStates && <ConversionStateBadges general={general} tip={tip} />}
            {showStates && <WineStateBadge general={general} tip={tip} />}
            {general.flipped && (
                <span className="chain-badge mark-flip mark-status"
                    {...tipOf('翻面：下次回合开始时翻回正面并跳过该回合')}>
                    <i className="mark-glyph" aria-hidden="true">↻</i>翻面
                </span>
            )}
            {general.generalId === 'lisu' && (general.pearlMarks ?? 0) > 0 && (
                <MarkToken className="mark-pearl" glyph="珠" count={general.pearlMarks!}
                    attrs={tipOf(`利熏：持有 ${general.pearlMarks} 个“珠”（出牌阶段开始时判定，点数小于“珠”数则弃置至多“珠”数张手牌并失去差额体力；馈珠获得多于一张牌时可移去1个）`)} />
            )}
            {(general.orangeMarks ?? 0) > 0 && (
                <MarkToken className="mark-orange" glyph="橘" count={general.orangeMarks!}
                    attrs={tipOf(`怀橘：持有 ${general.orangeMarks} 个“橘”，受伤时防止伤害并移去1个`)} />
            )}
            {/* SP曹髦的“决”与袭爵的“爵”共用 jueMarks 这一个计数位，标记名必须按武将分开 */}
            {(general.jueMarks ?? 0) > 0 && (general.generalId === 'caomao_sp' ? (
                <MarkToken className="mark-jue" glyph="决" count={general.jueMarks!}
                    attrs={tipOf(`潜龙：持有 ${general.jueMarks} 个“决”（获得牌后 +1 / 受到伤害后 +2 / 造成伤害后 +3，一次获得多张牌或受到多点伤害均只计一次，至多 20 个；达 1/5/10/15 个时获得（或失去）清正 / 酒诗 / 放逐 / 决进）`)} />
            ) : (
                <MarkToken className="mark-jue" glyph="爵" count={general.jueMarks!}
                    attrs={tipOf(`袭爵：持有 ${general.jueMarks} 个“爵”，可移去1个发动【突袭】或【骁果】`)} />
            ))}
            {/* 忍戒（神司马懿）：受伤与弃牌阶段攒“忍”，极略每发动一次移去一枚，拜印觉醒要四枚 */}
            {(general.renjieMarks ?? 0) > 0 && (
                <MarkToken className="mark-renjie" glyph="忍" count={general.renjieMarks!} pips={4}
                    attrs={tipOf(`忍戒：持有 ${general.renjieMarks} 枚“忍”（【极略】每发动 1 次移去 1 枚；【拜印】觉醒需不少于 4 枚）`)} />
            )}
            {/* 毒（加强版牌堆）：每个回合结束时弃置全部“毒”并失去等量体力 */}
            {(general.poisonMarks ?? 0) > 0 && (
                <MarkToken className="mark-poison" glyph="毒" count={general.poisonMarks!}
                    attrs={tipOf(`毒：持有 ${general.poisonMarks} 枚“毒”（每个回合结束时弃置全部“毒”并失去等量的体力）`)} />
            )}
            {(general.zhiMarks ?? 0) > 0 && (
                <MarkToken className="mark-zhi" glyph="志" count={general.zhiMarks!}
                    attrs={tipOf(`承帆 / 镇舷：持有 ${general.zhiMarks} 个“志”（至多 8 个；摸牌阶段改为从牌堆或弃牌堆获得 X 张点数在 6 到 5+X 之间的牌，X 为“志”的数量）`)} />
            )}
            {(general.wankangMarks ?? 0) > 0 && (
                <MarkToken className="mark-kang" glyph="抗" count={general.wankangMarks!}
                    attrs={tipOf(`顽抗：持有 ${general.wankangMarks} 个“抗”（本回合结束时每使用一张【杀】移去一个，停止使用后仍有“抗”则阵亡）`)} />
            )}
            {(general.ranshangMarks ?? 0) > 0 && (
                <MarkToken className="mark-ran" glyph="燃" count={general.ranshangMarks!}
                    attrs={tipOf(`燃殇：持有 ${general.ranshangMarks} 个“燃”（结束阶段失去等量体力；若大于 2 再减 2 点体力上限并摸两张牌）`)} />
            )}
            {(general.luanzhanMarks ?? 0) > 0 && (
                <MarkToken className="mark-luanzhan" glyph="乱" count={general.luanzhanMarks!}
                    attrs={tipOf(`乱战：持有 ${general.luanzhanMarks} 个“乱战”标记（使用【杀】或黑色普通锦囊牌可额外选择等量角色为目标；目标数小于标记数时移去一半向下取整）`)} />
            )}
            {(general.fanxinBaoNu ?? 0) > 0 && (
                <MarkToken className="mark-baonu" glyph="怒" count={general.fanxinBaoNu!}
                    attrs={tipOf(`暴怒：持有 ${general.fanxinBaoNu} 个“暴怒”标记（无前移去 2 个、神愤移去 6 个）`)} />
            )}
            {(general.xiahoujieLieMarks ?? 0) > 0 && (
                <MarkToken className="mark-lie-x" glyph="裂" count={general.xiahoujieLieMarks!}
                    attrs={tipOf(`裂胆：持有 ${general.xiahoujieLieMarks} 个“裂”（准备阶段若不少于 5 个则死亡）`)} />
            )}
            {(general.laiyingerSha ?? 0) > 0 && (
                <MarkToken className="mark-sha" glyph="沙" count={general.laiyingerSha!}
                    attrs={tipOf(`沙：持有 ${general.laiyingerSha} 个“沙”标记（沙舞可移去 1 个，对杀的目标造成 1 点伤害并摸两张牌）`)} />
            )}
            {(general.mimengCount ?? 0) > 0 && (
                <MarkToken className="mark-mimeng" glyph="朦" count={general.mimengCount!}
                    attrs={tipOf(`迷朦：可发动 ${general.mimengCount} 次（大于 2 次时所有非锁定技失效）`)} />
            )}
            {general.yingMark && (
                <MarkToken className="mark-ying" glyph="营" count={1}
                    attrs={tipOf('劫营：持有“营”标记（摸牌阶段多摸一张牌、使用【杀】次数上限+1、手牌上限+1）')} />
            )}
            {general.tongxieMarked && (
                <MarkToken className="mark-xie" glyph="协" count={1}
                    attrs={tipOf('同协：持有“协”标记（可跟进【杀】或替其他同协角色防止伤害）')} />
            )}
            {general.yanzhuMarked && (
                <MarkToken className="mark-zhu" glyph="诛" count={1}
                    attrs={tipOf('宴诛：持有“诛”标记（受到伤害时移去“诛”，此伤害+1）')} />
            )}
            {(general.huaiyuanSuiMarks ?? 0) > 0 && (
                <MarkToken className="mark-sui" glyph="绥" count={general.huaiyuanSuiMarks!}
                    attrs={tipOf(`怀远：手牌中仍有 ${general.huaiyuanSuiMarks} 张初始牌“绥”（失去时令一名角色执行一项加成）`)} />
            )}
            {(general.yingmenVisitors ?? 0) > 0 && (
                <MarkToken className="mark-visitor" glyph="访" count={general.yingmenVisitors!}
                    attrs={tipOf(`盈门：武将牌上有 ${general.yingmenVisitors} 张“访客”武将牌（可发动其中一张访客的一个技能）`)} />
            )}
            {general.choujinMarked && (
                <MarkToken className="mark-choujin" glyph="筹" count={1}
                    attrs={tipOf('筹进：己方角色对你造成伤害后摸一张牌（每回合限两次）')} />
            )}
            {(general.juelieMarks ?? 0) > 0 && (
                <MarkToken className="mark-juelie" glyph="决" count={general.juelieMarks!}
                    attrs={tipOf(`决裂：持有 ${general.juelieMarks} 个“决裂”标记（受到丁夫人或“抚悼”角色造成的伤害+1；黑色牌指定丁夫人后本回合不能再使用牌）`)} />
            )}
            {(general.duhaiMarks ?? 0) > 0 && (
                <MarkToken className="mark-duhai" glyph="蠹" count={general.duhaiMarks!}
                    attrs={tipOf(`蠹害：持有 ${general.duhaiMarks} 种花色的“蠹”标记（回合结束时按同花色失去体力）`)} />
            )}
            {(general.fubingCount ?? 0) > 0 && (
                <MarkToken className="mark-fubing" glyph="伏" count={general.fubingCount!}
                    attrs={tipOf(`设伏：武将牌上有 ${general.fubingCount} 张“伏兵”（可移去令颜色和类别均相同的牌无效）`)} />
            )}
            {(general.shifengCards ?? 0) > 0 && (
                <MarkToken className="mark-shifeng" glyph="锋" count={general.shifengCards!}
                    attrs={tipOf(`伺锋：武将牌上扣置了 ${general.shifengCards} 张“伺锋”牌`)} />
            )}
            {(general.jiqiaoCards ?? 0) > 0 && (
                <MarkToken className="mark-jiqiao" glyph="峭" count={general.jiqiaoCards!}
                    attrs={tipOf(`激峭：武将牌上有 ${general.jiqiaoCards} 张“激峭”牌（使用牌后可获得其中一张）`)} />
            )}
            {(general.yiCards ?? 0) > 0 && (
                <MarkToken className="mark-yi" glyph="翼" count={general.yiCards!}
                    attrs={tipOf(`灵犀：武将牌上有 ${general.yiCards} 张“翼”牌`)} />
            )}
            {(general.fozongCards ?? 0) > 0 && (
                <MarkToken className="mark-fozong" glyph="佛" count={general.fozongCards!}
                    attrs={tipOf(`佛宗：武将牌上有 ${general.fozongCards} 张“佛”牌`)} />
            )}
            {general.jiaozhaoAs && (
                <span className="chain-badge mark-jiaozhao"
                    {...tipOf(`矫诏：本回合可将展示的牌当【${cardNameOf(general.jiaozhaoAs)}】使用`)}>
                    诏
                </span>
            )}
            {general.zhichiImmune && (
                <span className="chain-badge mark-zhichi mark-status" {...tipOf('智迟：本回合【杀】和普通锦囊牌对此武将无效')}>
                    <i className="mark-glyph" aria-hidden="true">盾</i>智迟
                </span>
            )}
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
                                                : general.generalId === 'zumao' ? '引'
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
                                                : pileLabel === '引'
                                                    ? `引兵：武将牌上有 ${pileCards.length} 张“引兵”——${pileNames}（受到【杀】或【决斗】伤害后可移去一张摸一张牌）`
                                                    : `武将牌上有 ${pileCards.length} 张牌——${pileNames}`
                return (
                    <MarkToken key={pileLabel} className="mark-pile" glyph={pileLabel} count={pileCards.length}
                        attrs={tipOf(pileTip)} />
                )
            })()}
            {(general.liangCards ?? 0) > 0 && (
                <MarkToken className="mark-liang" glyph="粮" count={general.liangCards!}
                    attrs={tipOf(`屯储：武将牌上有 ${general.liangCards} 张“粮”（可用于发动【输粮】）`)} />
            )}
            {(general.zhishiMarks ?? 0) > 0 && (
                <MarkToken className="mark-zhishi" glyph="指" count={general.zhishiMarks!}
                    attrs={tipOf(`指誓：持有 ${general.zhishiMarks} 个“指”（出牌阶段使用【杀】的次数上限 +${general.zhishiMarks}）`)} />
            )}
            {(general.zhangliangFang?.length ?? 0) > 0 && (() => {
                const fangCards = general.zhangliangFang!
                const fangNames = fangCards.map((c) => `${suitSymbol(c.suit)}${valueName(c.value)}${cardNameOf(c.name)}`).join('、')
                return (
                    <MarkToken key={fangCards.length} className="mark-fang" glyph="方" count={fangCards.length}
                        attrs={tipOf(`集军：武将牌上有 ${fangCards.length} 张“方”——${fangNames}（方统可移去造成雷电伤害）`)} />
                )
            })()}
        </>
    )
}

export function GeneralPanel({
    general, index, isActive, isTarget, isDragAllowed, onSelect, isViewing, fx, seatBadge = 'role', identityLabel, showEquip = true,
    hideIdentity = false,
    isCandidate = false, isUnreachable = false, isUntargetable = false, targetOrder, ping = false, onRightClick, thinking = false,
    activePhaseLabel,
    onTooltipEnter, onTooltipMove, onTooltipLeave, onEquipTooltip, onTextTooltip,
}: {
    general: GeneralClientView
    index: number
    isActive: boolean
    /** AI 深度搜索 / 较长时间没有新动静：把「行动中」改写成「思考中」 */
    thinking?: boolean
    /** 当前阶段名（出牌阶段 / 弃牌阶段…）：行动者徽标照三国杀 OL 写成具体阶段，缺省仍写「行动中」 */
    activePhaseLabel?: string
    isTarget: boolean
    isDragAllowed?: boolean
    onSelect?: (i: number) => void
    isViewing?: boolean
    fx?: 'hit' | 'pointer' | 'cast' | null
    /**
     * 左上角那枚座位角标写什么：
     * - 'role'：统率三军的主帅/前锋（帅 / 锋）
     * - 'faction'：斗地主与欢乐成双只分阵营，写暖 / 冷（写帅/锋是错的——这两个模式没有主将）
     * - 'four'：4v4 标出阵营、座位序号与主公（暖1主 / 冷5）
     * - 'none'：肉鸽或分屏里不显示
     */
    seatBadge?: 'role' | 'faction' | 'none' | 'four' | 'ddz'
    /** 身份文案（地主 / 农民、暖色方 / 冷色方…）：座位角标与阵亡印章共用，保证每张卡都能一眼认出阵营 */
    identityLabel?: string
    /**
     * 座位卡上是否画装备区。己方席位不画：装备统一挪到桌面左下角的装备栏，
     * 点哪个己方武将，那一栏就换谁的装备（同一时刻只展示当前视角的那一副）。
     */
    showEquip?: boolean
    /**
     * 不画信息条（名条 + 装备区）。只在「己方仅一名武将」时开：名字 / 体力 / 手牌上限已由右下主视角卡
     * 完整展示，座位卡再画一遍就是同一份信息在同一屏上出现两次；省掉后己方座位卡只剩立绘、判定区与标记，
     * 高度从 ~224 降到 ~130，中央出牌区也不再压住它。
     */
    hideIdentity?: boolean
    /** 本卡是当前询问的可选目标：点亮描边、点卡即选（选目标不再在询问条里列按钮） */
    isCandidate?: boolean
    /** 手里正选着距离受限的牌（杀 / 顺手牵羊 / 兵粮寸断）却够不到这张卡：整张半透明 */
    isUnreachable?: boolean
    /** 已选中的牌正在选目标，这张卡不在合法目标里：去饱和压暗（与 isCandidate 互补） */
    isUntargetable?: boolean
    /** 已选目标顺序（1 起）：多目标选择时按点选次序标号，再次点击 / 右键可取消 */
    targetOrder?: number
    /** 最近行动面板点选定位时的短促脉冲高亮 */
    ping?: boolean
    onRightClick?: (index: number) => void
    onTooltipEnter?: (e: React.MouseEvent) => void
    onTooltipMove?: (e: React.MouseEvent) => void
    onTooltipLeave?: () => void
    /** 悬停装备牌：花色、点数、攻击范围等细节 */
    onEquipTooltip?: (e: React.MouseEvent, card: Card) => void
    /** 悬停标记徽章 / 判定牌 / 空装备槽：改走页面统一的自绘 TooltipBubble（不再写原生 title），拦截冒泡避免被整卡技能气泡顶掉 */
    onTextTooltip?: (e: React.MouseEvent, text: string) => void
}) {
    const factionCls = general.faction === Faction.WARM ? 'warm' : 'cool'
    const imgSrc = GENERAL_IMAGE[general.generalId]
    const name = GENERAL_NAMES[general.generalId] ?? general.generalId
    // 卡左侧的卡牌简表：能看到的牌按名列出（己方是整手牌，对手只有公开亮出的那几张，
    // 客户端视图里对手的 hand 本来就只投影明牌）。已公开的那几张在简表里单独描出来。
    const peekCards = general.hand ?? []
    const revealedIds = new Set((general.revealedCards ?? []).map((c) => c.id))
    const tip = (text: string) => onTextTooltip ? {
        onMouseEnter: (e: React.MouseEvent) => { e.stopPropagation(); onTextTooltip(e, text) },
        onMouseMove: onTooltipMove,
        onMouseLeave: onTooltipLeave,
    } : {}
    return (
        <div
            data-general-index={index}
            className={`general-panel faction-${factionCls} ${isActive ? 'active' : ''} ${isTarget ? 'target' : ''} ${isCandidate ? 'targetable' : ''} ${isUntargetable ? 'untargetable' : ''} ${isDragAllowed ? 'drag-allowed' : ''} ${!general.alive ? 'dead' : ''} ${isViewing ? 'viewing' : ''} ${general.chained ? 'chained' : ''} ${isUnreachable ? 'unreachable' : ''} ${fx ? `fx-${fx}` : ''} ${ping ? 'seat-ping' : ''}`}
            onClick={() => onSelect?.(index)}
            onContextMenu={(e) => {
                if (!onRightClick) return
                e.preventDefault()
                onRightClick(index)
            }}
            onMouseEnter={onTooltipEnter}
            onMouseMove={onTooltipMove}
            onMouseLeave={onTooltipLeave}
        >
                        {/* 已选目标序号：与操作条里的 chip 序号一一对应。
                            单目标同样显示「1」，让「已选上」在卡片上也有落点（金框之外的第二重反馈） */}
            {targetOrder != null && (
                <span className="target-order-badge" aria-label={`第 ${targetOrder} 个目标`}>{targetOrder}</span>
            )}
            {/* 手牌摞挂在卡左外侧（绝对定位，不参与行内布局，不改变座位间距） */}
            <HandPeek cards={peekCards} revealedIds={revealedIds}
                count={general.handCount ?? peekCards.length} />
            <div className="general-card-img">
                <div className="general-marks">
                    <GeneralMarkTokens general={general} tip={tip} />
                </div>
                {/* 别人挂上来的标记（武烈的“烈”、关羽“忠义”交出的牌）：胶囊形、贴在右下，
                    与左下角自己攒的方角标记分开——"这是我的" 与 "这是别人给我的" 必须一眼分得开 */}
                <div className="general-marks general-marks-given">
                {(general.lieMarks ?? 0) > 0 && (
                    <MarkToken className="mark-lie" glyph="烈" count={general.lieMarks!}
                        attrs={tip(`烈：受到伤害时防止此伤害并移去1个“烈”（剩余 ${general.lieMarks}）`)} />
                )}
                {(general.zhongyiCards?.length ?? 0) > 0 && (() => {
                    const zyCards = general.zhongyiCards!
                    const zyNames = zyCards.map((c) => `${suitSymbol(c.suit)}${valueName(c.value)}${cardNameOf(c.name)}`).join('、')
                    return (
                        <MarkToken key={zyCards.length} className="mark-zhongyi" glyph="忠" count={zyCards.length}
                            attrs={tip(`忠义：武将牌上有 ${zyCards.length} 张“忠义”牌——${zyNames}（使用【杀】无视防具且伤害+1，该【杀】结算完毕后置入弃牌堆）`)} />
                    )
                })()}
                </div>
                <span className="general-portrait-placeholder">{name[0]}</span>
                {imgSrc && (
                    <img src={imgSrc} alt={name} className="general-portrait" decoding="async"
                        onError={(e) => { e.currentTarget.style.display = 'none' }} />
                )}
                {/* 体力只用勾玉表达（名字旁边那一排）：右上角再写「4/4」是同一个数说两遍。
                    护甲不是体力的一部分，仍然单独标出来 */}
                {(general.armorPoints ?? 0) > 0 && (
                    <span className="hp-badge armor-only"
                        {...tip(`体力 ${general.hp}/${general.maxHp}，护甲 ${general.armorPoints}`)}>
                        <span className="armor-icon" aria-label={`护甲 ${general.armorPoints}`}>
                            <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                                <path d="M12 2.2 20 5.4v6.1c0 5.2-3.4 8.7-8 11.3-4.6-2.6-8-6.1-8-11.3V5.4L12 2.2Z" />
                            </svg>
                            <b>{general.armorPoints}</b>
                        </span>
                    </span>
                )}
                {seatBadge === 'role' && general.seatRole === SeatRole.COMMANDER && <span className="commander-badge">帅</span>}
                {seatBadge === 'role' && general.seatRole !== SeatRole.COMMANDER && <span className="flank-badge">锋</span>}
                {seatBadge === 'faction' && (
                    <span className={general.faction === Faction.WARM ? 'commander-badge' : 'flank-badge'}>
                        {general.faction === Faction.WARM ? '暖' : '冷'}
                    </span>
                )}
                {seatBadge === 'four' && (
                    <span className={`four-seat-badge ${general.faction === Faction.WARM ? 'warm' : 'cool'} ${general.seatRole === SeatRole.FOUR_LORD ? 'lord' : ''}`}>
                        {general.faction === Faction.WARM ? '暖' : '冷'}{index + 1}{general.seatRole === SeatRole.FOUR_LORD ? '主' : ''}
                    </span>
                )}
                {seatBadge === 'ddz' && (
                    <span className={`ddz-role-badge ${general.faction === Faction.WARM ? 'landlord' : 'farmer'}`}>
                        {identityLabel ?? (general.faction === Faction.WARM ? '地主' : '农民')}
                    </span>
                )}
                {/* 横置的视觉只靠斜挂铁链（由 .general-card-img 裁剪），不旋转牌面、不覆膜 */}
                {general.chained && (
                    <div className="chain-overlay" {...tip('横置：受到火焰或雷电伤害时会传导给其他横置角色')} />
                )}
                {/* 挂在立绘右下：装备栏常驻后，信息条底部已经没有空位放它。
                    当前行动者写「行动中」（所有模式都标）；「已行动」只有统率三军有行动单元概念，别的模式不挂；
                    AI 长时间没有新动作（深度搜索）时，「行动中」原地改写成「思考中」 */}
                {general.alive && isActive && (
                    <div className={`general-active-badge${thinking ? ' thinking' : ''}`}
                        {...tip(thinking ? '对方正在搜索最佳行动' : `当前行动者${activePhaseLabel ? ` · ${activePhaseLabel}` : ''}`)}>
                        {thinking ? '思考中' : (activePhaseLabel ?? '行动中')}
                    </div>
                )}
                {general.alive && isActive && (
                    <div className="general-turn-bar" aria-hidden="true">
                        <span className="general-turn-bar-fill" />
                    </div>
                )}
                {general.alive && !isActive && seatBadge === 'role' && general.hasActed && <div className="general-acted-badge">已行动</div>}
                {/* 判定区压在立绘顶沿：判定牌是压在身上、下个判定阶段就会响的东西，比装备高一级。
                    没有判定牌时整块不渲染，完全不占位、也不留任何痕迹；
                    但判定区被废除（雄乱）时必须画出来——那不是"还没有判定牌"，是"这里已经没了"，
                    用一块内凹的虚线空洞表示，比任何标记文字都直接。 */}
                {general.alive && ((general.judgeZone?.length ?? 0) > 0 || general.abolishedJudgeZone) && (
                    <div className={`general-judge-zone${(general.judgeZone?.length ?? 0) >= 3 ? ' judge-many' : ''}`}>
                        {general.abolishedJudgeZone && (general.judgeZone?.length ?? 0) === 0 && (
                            <div className="judge-void" {...tip(`判定区已废除（${general.abolishedJudgeZoneSource ?? '雄乱等'}）：延时锦囊不能再置入`)} />
                        )}
                        {general.judgeZone?.map((card) => {
                            const meta = card.name === 'overindulgence'
                                ? { cls: 'judge-le', icon: JUDGE_ICONS.le, label: '乐不思蜀' }
                                : card.name === 'lightning'
                                    ? { cls: 'judge-lei', icon: JUDGE_ICONS.lei, label: '闪电' }
                                    : { cls: 'judge-bing', icon: JUDGE_ICONS.bing, label: '兵粮寸断' }
                            return (
                                <div key={card.id}
                                    className={`judge-item ${meta.cls}`}
                                    {...tip(`${meta.label} ${suitSymbol(card.suit)}${valueName(card.value)}`)}>
                                    <img className="judge-icon" src={meta.icon} alt={meta.label} draggable={false} />
                                    <span className="judge-meta">{suitSymbol(card.suit)}{valueName(card.value)}</span>
                                </div>
                            )
                        })}
                    </div>
                )}
            </div>
            {!hideIdentity && (
            <div className="general-info">
                {/* 武将名与勾玉同一排：名字本来只占左半条，勾玉单独一行会白吃一行高度 */}
                <div className="general-name-row">
                    <span className="general-name">{name}</span>
                    <HpGems hp={general.hp} maxHp={general.maxHp} />
                </div>
                {/* 「手牌 N」不再占这里一行：数字与牌摞一起挂在卡左侧 */}
                {/* 已公开亮出的手牌不再挂在武将卡上：座位卡本来就窄，多一行会把装备区顶掉，
                    展示口径统一收到卡左侧的卡牌简表（`hand-peek`）里，用金色描出那几张 */}
                {/* 装备区：固定 3 行槽位（武器 / 防具 / 两马并排），空槽也占位。
                    以前是"有几件画几行"，座位卡高度会随出装一直变，桌面会被顶得忽高忽低。
                    己方席位由 showEquip 关掉：这一副装备画在底边带左侧的装备栏里。 */}
                {showEquip && (
                <div className="general-equip-zone">
                    {([
                        { card: general.equip.weapon, label: '武器', cls: 'equip-weapon', badge: '', slot: EquipSlot.WEAPON },
                        { card: general.equip.armor, label: '防具', cls: 'equip-armor', badge: '', slot: EquipSlot.ARMOR },
                        // 马只报距离修正，不报马名：名字长（爪黄飞电）且对距离无信息量，悬停气泡里有全名。
                        // 约定俗成的顺序：+1 马在左（防守距离），-1 马在右（进攻距离）
                        { card: general.equip.plus_horse, label: '+1', cls: 'equip-horse', badge: '+1', slot: EquipSlot.PLUS_HORSE },
                        { card: general.equip.minus_horse, label: '-1', cls: 'equip-horse', badge: '-1', slot: EquipSlot.MINUS_HORSE },
                        { card: general.equip.treasure, label: '宝物', cls: 'equip-treasure', badge: '', slot: EquipSlot.TREASURE },
                    ]).map(({ card, label, cls, badge, slot }) => {
                        // 废除的栏与"暂时空着"是两件事：一个是被挖掉的口子（独锋 / 夺锐 / 维律 / 雄乱），
                        // 一个是还没穿。废除必须看得见，否则玩家以为还能往这儿上装备。
                        const abolished = (general.abolishedSlots ?? []).includes(slot)
                        return (
                            <div
                                key={cls}
                                className={`equip-item ${cls}${card ? '' : ' empty'}${abolished ? ' abolished' : ''}`}
                                {...(card ? {} : tip(abolished ? `${label}栏：已废除` : `${label}位：空`))}
                                onMouseEnter={card && onEquipTooltip ? (e) => onEquipTooltip(e, card) : undefined}
                                onMouseMove={card ? onTooltipMove : undefined}
                                onMouseLeave={card ? onTooltipLeave : undefined}
                            >
                                <img
                                    className={`equip-type-icon${slot === EquipSlot.MINUS_HORSE ? ' minus-horse' : ''}`}
                                    src={EQUIP_TYPE_ICONS[slot]}
                                    alt={label}
                                    draggable={false}
                                />
                                {abolished && <span className="equip-abolished-mark">废</span>}
                                {card && !badge && <span className="equip-name">{equipShortName(card.name)}</span>}
                                {card && <span className="equip-meta">{suitSymbol(card.suit)}{valueName(card.value)}</span>}
                            </div>
                        )
                    })}
                </div>
                )}
            </div>
            )}
            {!general.alive && (
                <div className="general-dead-overlay">
                    <img className="dead-stamp" src="/image/ui/sgsol/table/game__seatDead/Seat_Dead_0.png" alt="阵亡" draggable={false} />
                    {identityLabel && <span className="dead-role">{identityLabel}</span>}
                </div>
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

export function PlayingCard({ card, selected, dragging, onClick, dimmed, revealed, visual, conversion, discardCandidate, discardMark, onTooltipEnter, onTooltipMove, onTooltipLeave, onPointerDown }: {
    card: Card; selected: boolean; dragging?: boolean; onClick?: () => void; dimmed?: boolean;
    /** 该手牌已被技能“明置”（会盟 / 义从）：对所有角色可见 */
    revealed?: boolean;
    /** 出牌阶段牌面状态：可用 / 不可用 / 可经技能转化（光效与置灰分级） */
    visual?: 'usable' | 'unusable' | 'convertible';
    /** 被技能视为另一张牌时的牌面标注（龙怒→火杀、武圣→杀 等） */
    conversion?: HandCardConversion;
    /** 弃牌阶段：这张牌可被点选弃置 */
    discardCandidate?: boolean;
    /** 弃牌阶段：这张牌已被选中，将随确认一起弃置 */
    discardMark?: boolean;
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
            className={`playing-card cf cf-${skin} ${art ? 'cf-has-art' : ''} ${selected ? 'selected' : ''} ${dragging ? 'dragging-source' : ''} ${red ? 'red' : 'black'} ${dimmed ? 'dimmed' : ''} ${revealed ? 'revealed' : ''} ${conversion ? `has-conversion${conversion.inEffect ? '' : ' conversion-pending'}` : ''} ${visual ? `card-visual-${visual}` : ''} ${discardCandidate ? 'discard-candidate' : ''} ${discardMark ? 'discard-mark' : ''}`}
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
                {conversion && <span className={`cf-edge-conv${conversion.inEffect ? ' active' : ''}`}>{conversion.name.slice(0, 1)}</span>}
            </span>
            <div className="cf-corner bottom">
                <span className="cf-num">{value}</span>
                <SuitGlyph suit={card.suit} pip={pip} className="cf-pip" />
            </div>
            {revealed && <span className="cf-revealed-tag" title="已明置：对所有角色可见">明置</span>}
            {conversion && (
                <span className={`cf-conversion-tag${conversion.inEffect ? ' active' : ''}`}
                    title={`${conversion.skillName}：${conversion.inEffect ? '视为' : '可转化当'}【${conversion.name}】`}>
                    <b>{conversion.name}</b>
                    <small>{conversion.skillName}</small>
                </span>
            )}
            {visual === 'convertible' && !conversion && <span className="cf-state-tag convertible" title="自身不能直接使用，但可经主动技能转化">转化</span>}
            {visual === 'usable' && <span className="cf-state-glow" aria-hidden="true" />}
            {discardMark && <span className="cf-discard-tag" title="已选入本次弃牌">弃</span>}
        </div>
    )
}

/** 日志文本高亮：武将名加粗去括号，技能名紫色，伤害红色 */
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

