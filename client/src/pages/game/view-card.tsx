/**
 * 牌桌右下角的「主视角」卡：立绘、身份（地主/农民、暖冷方、主将/前锋）、竖排勾玉与手牌数。
 *
 * 从 `GamePage` 搬来（32 行 IIFE）。原来它是「视角武将 + 主动技能行 + 赈赡行」三段的壳，
 * 现在只负责**身份文案与数值展示**，技能行由页面当 children 传进来——
 * 卡片不知道自己下面挂了几个按钮，按钮也不需要知道自己被哪张卡包着。
 *
 * 排布对齐三国杀 OL：主视角武将钉在右下角，勾玉沿立绘右侧竖着码，
 * 旁边一行小字「手牌数/手牌上限」（2/3 读作"现在两张、上限三张"）——
 * 这两个数字原来只出现在左侧手牌工具的「（2）」和弃牌提示里，一眼看不全。
 */
import type { ReactNode } from 'react'
import { Faction, SeatRole, type GeneralClientView } from 'sgsoffline-shared'
import { GENERAL_IMAGE } from '../../data/generalImages'
import { KingdomSeal } from '../../components/KingdomSeal'
import { HpGems, GENERAL_NAMES, ConversionStateBadges, WineStateBadge, GeneralMarkTokens } from './display-parts'

export interface ViewCardProps {
    /** 当前视角武将；为 null 时只显示 children（如观战/无视角） */
    general: GeneralClientView | null
    /** 正在行动的那名武将，用于给头像加 `acting` 高亮 */
    activeGeneral: GeneralClientView | null
    isDdz: boolean
    isPair: boolean
    isFour: boolean
    rogueMode: boolean
    /** 当前手牌上限（由页面按 getHandLimit 算好，含结营/巨贾等加成） */
    handLimit: number
    children?: ReactNode
}

/** 同一名武将在不同模式下叫法不同：地主/农民 → 暖色方/冷色方 → 我方上阵/敌方 → 主将/前锋 */
export function roleLabelOf(general: GeneralClientView, mode: { isDdz: boolean; isPair: boolean; isFour: boolean; rogueMode: boolean }): string {
    if (mode.isDdz) return general.faction === Faction.WARM ? '地主' : '农民'
    if (mode.isPair) return general.faction === Faction.WARM ? '暖色方' : '冷色方'
    if (mode.isFour) {
        if (general.seatRole === SeatRole.BLOODY_FIGHTER) return general.faction === Faction.WARM ? '暖色方' : '冷色方'
        const side = general.faction === Faction.WARM ? '暖方' : '冷方'
        return general.seatRole === SeatRole.FOUR_LORD ? `${side}主公` : `${side}忠臣`
    }
    if (mode.rogueMode) return general.faction === Faction.WARM ? '我方上阵' : '敌方'
    return general.seatRole === SeatRole.COMMANDER ? '主将' : '前锋'
}

export function ViewCard({ general, activeGeneral, isDdz, isPair, isFour, rogueMode, handLimit, children }: ViewCardProps) {
    if (!general) return <>{children}</>
    const name = GENERAL_NAMES[general.generalId] ?? general.generalId
    const image = GENERAL_IMAGE[general.generalId]
    const isActing = general === activeGeneral
    const roleLabel = roleLabelOf(general, { isDdz, isPair, isFour, rogueMode })
    const handCount = general.hand?.length ?? general.handCount ?? 0
    return (
        <>
            <div className="view-main">
                {/* 左列：立绘 + 名字/身份。名字原来在立绘右侧那一列，把勾玉和技能都往下推；
                    搬到立绘底下正好填掉那块空白，右列从第一行就能排技能 */}
                <div className="view-left">
                    <div className={`view-face ${isActing ? 'acting' : ''}${general.flipped ? ' flipped' : ''}`}>
                        <KingdomSeal kingdom={general.kingdom} />
                        <div className="general-marks general-marks-main">
                            <GeneralMarkTokens general={general} showStates={false} />
                        </div>
                        <ConversionStateBadges general={general} inFace />
                        <WineStateBadge general={general} inFace />
                        {image
                            ? <img src={image} alt={name} onError={(e) => { e.currentTarget.style.display = 'none' }} />
                            : <span className="view-face-fallback">{name[0]}</span>}
                    </div>
                    <div className="view-title">
                        <div className="view-name">{name}</div>
                        {/* 身份与护甲同一行：护甲不常驻，放这里就不会把立绘挤到第二行 */}
                        <div className="view-sub">
                            {roleLabel}
                            {(general.armorPoints ?? 0) > 0 && <span className="view-armor">护甲 {general.armorPoints}</span>}
                        </div>
                    </div>
                </div>
                {/* 勾玉竖排 + 小字手牌数：OL 里这两个读数是贴在立绘右侧的一列，顶上与立绘齐平 */}
                <div className="view-gauge">
                    <HpGems hp={general.hp} maxHp={general.maxHp} layout="column" />
                    <div className="view-hand-limit" title={`手牌 ${handCount} 张，上限 ${handLimit} 张`}>
                        {handCount}/{handLimit}
                    </div>
                </div>
                <div className="view-info">
                    {/* 技能行（主动技按钮 + 只读标签）落在立绘右侧这一列：
                        立绘下方那条横带只有 24px 高，技能一多就被折叠成「…」；
                        右列本身有整张卡的高度，按钮竖着排得下，也就不用折叠 */}
                    {children}
                </div>
            </div>
        </>
    )
}
