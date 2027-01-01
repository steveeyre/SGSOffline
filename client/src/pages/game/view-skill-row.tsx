/**
 * 视角武将下方的「主动技能」按钮行。
 *
 * 从 `GamePage` 搬来（84 行内联块）。价值在于把**技能为什么是灰的**收成一处：
 * 限定技已用 / 本回合已用 / 本大回合已用 / 次数用完 / 矫诏层数不够 / 引擎判定的失效 /
 * 詛咒没有可置的非基本牌——七条规则原来夹在 JSX 的 `title` 里，读的人得从按钮倒推。
 * 现在规则在 `skillButtonStateOf`（纯函数，输入状态、输出「能不能点 + 灰的原因 + 后缀」），
 * 渲染只负责画。
 *
 * 空间不够时**不滚动**：按 `tagPriorityOf` 的优先级从「最不要紧的」开始省略（已用完的限定技、
 * 已触发的觉醒技 → 锁定技 → 其它标签），省略的收进末尾的「…」，点开是一个浮层，
 * 主动技能按钮永远最后才省略。底边带高度固定，技能再多也不会把整条带子顶高。
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { CardCategory, CardSuit, ResponseType, SkillType, type GameStateClientView, type GeneralClientView, type PendingResponse } from 'sgsoffline-shared'
import { getGeneralById } from '../../engine/generals'
import { suitSymbol, valueName } from '../../engine/card-utils'
import { currentPhaseKey, wineUsableThisTurn } from '../../engine/game-actions/base'
import { huojunSkillBudget, huoyiUniqueNeeded } from '../../engine/game-actions/zaozhi-skills'
import { generalHasSkill, skillBlockedReason } from '../../engine/skill-state'
import { getLocalState } from '../../engine/local-dispatch'
import { conversionTag, conversionYangOf } from '../../engine/conversion-skill'
import type { SkillDef } from './skill-buttons'
import { skillTraitsOf, traitKindsOf, type SkillTraitKind, type SkillTraits } from './skill-traits'
import { BUTTON_PRIORITY, foldOrderOf, tagPriorityOf } from './skill-fold'
import { skillMaxUses } from '../../engine/skill-max-uses'
import { announceOverlayOpen } from '../../components/overlay'
import { skillAnnotationOf } from './skill-annotations'

export type SkillStateKind = 'ready' | 'used' | 'limited-used' | 'blocked'

export interface SkillButtonState {
    disabled: boolean
    /** 灰色按钮的 title 追加语（为什么不能点）；能点时为空串 */
    disabledNote: string
    /** 状态点：可用 / 本回合已用 / 限定技已用 / 被引擎禁用 */
    stateKind: SkillStateKind
    /** 按钮名字后面的后缀：`·失效` / `·已用` / `·1/2` */
    suffix: string
    /** 按钮内部的小角标：渐营显示上一张牌的花色点数 */
    badge?: string
    useCount: number
    /** null = 理论无限发动（不显示次数后缀，也不按次数灰按钮） */
    maxUses: number | null
}

export interface SkillButtonStateInput {
    skill: SkillDef
    /** 视角上的武将（引擎侧同一名武将的镜像，用于查技能状态与次数） */
    general: GeneralClientView
    generalIndex: number
    gameState: GameStateClientView
    /** 爬塔里「本大回合」的说法换成「本回合」 */
    rogueMode: boolean
}

export function skillButtonStateOf(input: SkillButtonStateInput): SkillButtonState {
    const { skill, general, generalIndex, gameState, rogueMode } = input
    const maxUses = skillMaxUses(skill.id, skill.desc)
    const usedIds = skill.usedWith ? [skill.id, ...skill.usedWith] : [skill.id]
    const useCount = general.skillsUsedThisTurn?.filter((id) => usedIds.includes(id)).length ?? 0

    // 技能“本回合/本轮失效/次数用完”统一走引擎判定（椎锋、峻攻、挟术、崩坏、镇胆、三陈…）
    const blockedReason = (() => {
        const st = getLocalState()
        if (!st) return undefined
        const eng = st.generals[generalIndex]
        if (!eng) return undefined
        const hasSkillForButton = generalHasSkill(eng, skill.id)
            || (skill.id === 'daqiao_jie_guose_discard' && generalHasSkill(eng, 'daqiao_jie_guose'))
        if (!hasSkillForButton) return undefined
        return skillBlockedReason(eng, skill.id, {
            turnSerial: st.turnSerial,
            // 技能里的「每轮限一次」都以 roundSerial 为基准，别传行动单元大回合 roundNumber
            roundNumber: st.roundSerial ?? 0,
            state: st,
            phaseKey: currentPhaseKey(st),
        })
    })()

    const usedThisTurn = skill.id === 'zhonghui_paiyi'
        ? (general.paiyiUsesPhase ?? 0) >= (general.paiyiLimitPhase ?? 1)
        : maxUses !== null && useCount >= maxUses
    const usedLimited = skill.id === 'doudizhu_qiangyi'
        // 强易按目标各限一次：所有其他角色都发过（或都没手牌）才变灰
        ? !gameState.generals.some((g) => g.alive && g !== general
            && (g.hand?.length ?? g.handCount ?? 0) > 0
            && !(general.qiangyiUsedSeats ?? []).includes(gameState.generals.indexOf(g)))
        // usedIds 含 usedWith：引擎按基础 id 记限定技已用时（界乱武记在 jiaxu_luanwu），变体按钮同样要变灰
        : general.usedLimitedSkills?.some((id) => usedIds.includes(id))
    const levelLocked = skill.jzLevel !== undefined
        && (general.jiaozhaoUpgrade ?? 0) < skill.jzLevel
    const usedThisRound = skill.roundField !== undefined
        && general[skill.roundField] !== undefined
        && general[skill.roundField] === (gameState.roundSerial ?? 0)
    const noYinbingCards = skill.id === 'zumao_yinbing'
        && !(general.hand ?? []).some((c) => c.category !== CardCategory.BASIC)
        && !Object.values(general.equip).some((c) => !!c && c.category !== CardCategory.BASIC)
    // 继锋的锁定转化只在最近两次牌名里恰好有一张「当前需要使用的牌」时有对象可选
    const huoyiBlocked = (() => {
        if (skill.id !== 'huoyi_jifeng') return false
        const st = getLocalState()
        const eng = st?.generals[generalIndex]
        if (!st || !eng || !generalHasSkill(eng, skill.id)) return false
        return huoyiUniqueNeeded(st, eng) === undefined
    })()
    const jiushiBlocked = (() => {
        if (skill.id !== 'caozhi_jie_jiushi') return false
        const st = getLocalState()
        const eng = st?.generals[generalIndex]
        if (!st || !eng || !generalHasSkill(eng, skill.id)) return false
        return eng.flipped === true || !wineUsableThisTurn(st, eng)
    })()
    const jiushiBlockedReason = (() => {
        if (!jiushiBlocked) return ''
        const eng = getLocalState()?.generals[generalIndex]
        return eng?.flipped === true ? '武将牌背面朝上' : '本阶段已饮过酒'
    })()
    // 竭御：每轮 0.5 次基础值 + 伺攻加成，预算不足 1 次时置灰
    const huojunBlocked = (() => {
        if (skill.id !== 'huojun_jieyu') return false
        const st = getLocalState()
        const eng = st?.generals[generalIndex]
        if (!st || !eng || !generalHasSkill(eng, skill.id)) return false
        return huojunSkillBudget(st, eng) + 1e-9 < 1
    })()

    // 伏剑（庞淯）：只有恰好一张手牌（最后一张手牌）时才能发动
    const fujianBlocked = skill.id === 'pangyu_fujian' && (general.hand ?? []).length !== 1
    const disabled = !!(usedThisTurn || usedLimited || levelLocked || usedThisRound || blockedReason || noYinbingCards || huoyiBlocked || huojunBlocked || jiushiBlocked || fujianBlocked)
    const disabledNote = disabled
        ? `（${usedLimited ? '限定技已使用'
            : blockedReason ?? (levelLocked ? `需“矫诏”修改至第${skill.jzLevel}层`
                : usedThisRound ? (rogueMode ? '本回合已使用' : '本大回合已使用')
                    : usedThisTurn ? '本回合已使用'
                        : noYinbingCards ? '没有可置于武将牌上的非基本牌'
                            : huoyiBlocked ? '当前没有唯一需要使用的牌名'
                                : jiushiBlocked ? jiushiBlockedReason
                                : huojunBlocked ? '本轮【竭御】次数不足'
                                : fujianBlocked ? '需要恰好一张手牌'
                            : '本回合已使用')}）`
        : ''
    // 无限发动的技能没有次数上限：用过后不显示 `·N/99` 这类伪计数
    const suffix = blockedReason ? '·失效' : (usedThisTurn || usedThisRound ? '·已用' : (maxUses !== null && useCount > 0 ? `·${useCount}/${maxUses}` : ''))

    const badge = (skill.id === 'jushou_jie_jianying' || skill.id === 'jushou_jianying') && general.lastUsedCard
        ? `${suitSymbol(general.lastUsedCard.suit as CardSuit)}${valueName(general.lastUsedCard.value)}`
        : undefined
    const stateKind: SkillStateKind = !disabled
        ? 'ready'
        : usedLimited
            ? 'limited-used'
            : (usedThisRound || usedThisTurn) ? 'used' : 'blocked'
    return { disabled, disabledNote, stateKind, suffix, badge, useCount, maxUses }
}

/** 技能类型角标：统一 14px 线性/剪影风格；锁与阴/阳沿用已保留的 OL 素材 */
function SkillTraitIcon({ kind, convYang }: { kind: SkillTraitKind; convYang?: boolean }) {
    if (kind === 'locked') {
        return (
            <img
                className="skill-trait-icon skill-trait-img trait-locked"
                src="/image/ui/sgsol/table/game__gamewindow/skill2025_option_lock.png"
                alt=""
                aria-hidden="true"
                draggable={false}
            />
        )
    }
    if (kind === 'conversion') {
        const yang = convYang !== false
        return (
            <img
                className={`skill-trait-icon skill-trait-img trait-conversion ${yang ? 'yang' : 'yin'}`}
                src={yang
                    ? '/image/ui/sgsol/table/game__seat/SeatSate_Yang.png'
                    : '/image/ui/sgsol/table/game__seat/SeatSate_Yin.png'}
                alt=""
                aria-hidden="true"
                draggable={false}
            />
        )
    }
    const title = kind === 'awakened' ? '觉醒技'
        : kind === 'limited' ? '限定技'
            : kind === 'lord' ? '主公技'
                : kind === 'mission' ? '使命技' : '技能'
    return (
        <span className={`skill-trait-icon skill-trait-svg trait-${kind}`} title={title} aria-hidden="true">
            {kind === 'awakened' && (
                <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round">
                    <circle cx="8" cy="9.2" r="2.4" fill="currentColor" stroke="none" />
                    <path d="M8 1.6v1.8M3.3 3.8l1.25 1.25M12.7 3.8l-1.25 1.25M1.8 8.2h1.7M12.5 8.2h1.7M3.2 13.2h9.6" />
                </svg>
            )}
            {kind === 'limited' && (
                <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M4.2 2.2h7.6M4.2 13.8h7.6M5.1 2.2c0 3 2.4 3.4 2.4 4.9S5.1 9.5 5.1 13.8M10.9 2.2c0 3-2.4 3.4-2.4 4.9s2.4 3.4 2.4 6.7" />
                    <path d="M6.3 5.6c.6.6 1.1.8 1.7.8s1.1-.2 1.7-.8" opacity=".65" />
                </svg>
            )}
            {kind === 'lord' && (
                <svg viewBox="0 0 16 16" fill="currentColor">
                    <path d="M2 12.4h12l-.9-7.3-3 2.3L8 2.6 5.9 7.4l-3-2.3z" />
                    <rect x="3" y="13.2" width="10" height="1.1" rx=".4" opacity=".75" />
                </svg>
            )}
            {kind === 'mission' && (
                <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M3.6 14V2.2" />
                    <path d="M3.8 3.1h8.4L10 6.1l2.2 3H3.8" fill="currentColor" fillOpacity=".25" />
                    <circle cx="3.6" cy="14" r=".9" fill="currentColor" stroke="none" />
                </svg>
            )}
        </span>
    )
}

function SkillTraitIcons({ traits, convYang }: { traits: SkillTraits; convYang?: boolean }) {
    // 只显示一个主要类型图标：如主公觉醒技同时带觉醒/主公两个类型时不再并排两个 icon
    const kinds = traitKindsOf(traits).slice(0, 1)
    if (kinds.length === 0) return null
    return (
        <span className="skill-trait-icons">
            {kinds.map((kind) => <SkillTraitIcon key={kind} kind={kind} convYang={convYang} />)}
        </span>
    )
}

/**
 * 折叠优先级：数值越大越先被「…」省略。已迁到 `skill-fold.ts`，那里是纯函数、检查里可断言。
 */
export { BUTTON_PRIORITY, tagPriorityOf } from './skill-fold'

interface RowItem {
    key: string
    /** 折叠优先级，见 `tagPriorityOf`；按钮固定 0 */
    priority: number
    kind: 'button' | 'tag'
    skill?: SkillDef
    tag?: SkillDef
    disabled?: boolean
    /** 状态点：ready 可用 / used 本回合已用 / limited-used 限定技已用 / blocked 被禁 */
    state?: SkillStateKind
    title?: string
    suffix?: string
    badge?: string
    /** 技能标注：标签/按钮上的短标注与悬停完整说明（如点盏已用花色） */
    note?: string
    noteFull?: string
    label?: string
    /** 技能标签上的状态点：限定技未用 / 已用、觉醒技未满足 / 已发动 */
    tagState?: 'limited-unused' | 'limited-used' | 'awaken' | 'awaken-used'
    /** 装备主动入口（丈八蛇矛 / 木牛流马）：点了之后走各自的伪技能 id */
    equipAction?: 'zhangba' | 'muniu'
    /** 按钮类别：统用于同一技能区的视觉分组（武将 / 装备 / 限定 / 觉醒） */
    category?: 'general' | 'equip' | 'limited' | 'awaken'
}

export type ViewSkillRowProps = Omit<SkillButtonStateInput, 'skill'> & {    /** 已过滤好的可点技能（含 requireAcquired 判定） */
    skills: SkillDef[]
    /** 只读技能标签：锁定 / 觉醒 / 限定 / 被动，以及被授予的非主动技 */
    tags: SkillDef[]
    /** 现在能不能点（出牌阶段 + 轮到自己 + 看的是自己）：不能点时按钮画成灰的，但仍要看得到 */
    interactive: boolean
    /** 点某个技能：页面负责清空选牌，经典黄盖【苦肉】则直接结算 */
    onSkillClick: (skill: SkillDef) => void
    /** 当前正在发动的主动技能（含装备主动入口的伪技能 id）：对应的按钮高亮闪烁，提示已进入技能发动环节 */
    activatingSkillId?: string | null
    /** 发动环节已选的牌数 / 目标数：显示在闪烁的技能按钮里 */
    activatingPickCounts?: { cards: number; targets: number }
    /** 装备丈八蛇矛时多出来的「两张手牌当杀」入口 */
    onZhangbaClick: () => void
    /** 装备木牛流马时多出来的「扣置 / 移交 / 取回」入口 */
    onMuniuClick: () => void
}

export function ViewSkillRow(props: ViewSkillRowProps) {
    const { skills, tags, interactive, general, generalIndex, gameState, rogueMode, onSkillClick, onZhangbaClick, onMuniuClick, activatingSkillId } = props
    // 势力技全部列出：当前势力的正常显示，不满足势力要求的保留并置灰（不再直接隐藏）
    const visibleSkills = useMemo(() => skills
        .filter((skill) => !skill.requireAcquired
            || (general.acquiredSkills ?? []).includes(skill.id)), [skills, general.acquiredSkills])
    const visibleTags = useMemo(() => tags, [tags])

    // 同裳（向宠）：本轮与伙伴共享装备效果——自己没有装在槽位里时借用伙伴的
    // （与引擎 effectiveWeaponOf / effectiveTreasureOf 同口径：自己的优先，没有才借）
    const tsPartner = useMemo(() => {
        if (general.tongshangPartner !== undefined) {
            const p = gameState.generals[general.tongshangPartner]
            return p?.alive ? p : undefined
        }
        const idx = generalIndex
        return gameState.generals.find((g, i) => i !== idx && g.alive && g.tongshangPartner === idx)
    }, [general, generalIndex, gameState.generals])

    const items = useMemo<RowItem[]>(() => {
        const out: RowItem[] = []
        for (const skill of visibleSkills) {
            const st = skillButtonStateOf({ skill, general, generalIndex, gameState, rogueMode })
            const traits = skillTraitsOf(skill, general)
            const disabled = st.disabled || !interactive || traits.kingdomMismatch
            const reason = traits.kingdomMismatch
                ? `当前势力不符${traits.kingdom ? `（仅${traits.kingdom === 'wei' ? '魏' : traits.kingdom === 'shu' ? '蜀' : traits.kingdom === 'wu' ? '吴' : '群'}势力可用）` : ''}`
                : st.disabledNote.replace(/^（|）$/g, '')
            const annotation = skillAnnotationOf(skill.id, general, gameState)
            const baseTitle = traits.kingdomMismatch
                ? `${skill.desc}\n不可用：${reason}`
                : interactive
                    ? (st.disabled ? `${skill.desc}\n不可用：${reason}` : `${skill.desc}${conversionTag(general, skill.id)}`)
                    : `${skill.desc}\n（现在不是你出牌阶段，或正在结算中）`
            out.push({
                key: `b:${skill.id}`,
                priority: BUTTON_PRIORITY,
                kind: 'button',
                skill,
                disabled,
                state: st.stateKind,
                title: annotation ? `${baseTitle}\n${annotation.full}` : baseTitle,
                suffix: interactive ? st.suffix : '',
                badge: st.badge ?? annotation?.short,
                label: skill.name,
                category: skill.type === SkillType.LIMITED ? 'limited'
                    : skill.type === SkillType.AWAKENED ? 'awaken' : 'general',
            })
        }
        const effWeapon = general.equip.weapon ?? tsPartner?.equip.weapon
        const effTreasure = general.equip.treasure ?? tsPartner?.equip.treasure
        if (effWeapon?.name === 'zhangba_spear') {
            out.push({
                key: 'b:zhangba',
                priority: BUTTON_PRIORITY,
                kind: 'button',
                disabled: !interactive,
                state: 'ready',
                title: interactive ? '选2张手牌+1个目标，弃牌当杀使用' : '选2张手牌+1个目标，弃牌当杀使用（现在不是你出牌阶段）',
                suffix: '',
                label: '丈八蛇矛',
                equipAction: 'zhangba',
                category: 'equip',
            })
        }
        // 木牛流马：扣置一张手牌 / 连同其下的牌移交给没有宝物的人 / 不选牌则为取回
        if (effTreasure?.name === 'muniu_liuma') {
            const under = (effTreasure as { underCards?: unknown[] }).underCards?.length ?? 0
            out.push({
                key: 'b:muniu',
                priority: BUTTON_PRIORITY,
                kind: 'button',
                disabled: !interactive,
                state: 'ready',
                title: interactive
                    ? `选1张手牌扣置到【木牛流马】下（可选一名没有宝物的角色一并移交）；不选牌直接确定 = 取回扣置的${under}张牌`
                    : '木牛流马（现在不是你出牌阶段）',
                suffix: under > 0 ? `·${under}` : '',
                label: '木牛流马',
                equipAction: 'muniu',
                category: 'equip',
            })
        }
        for (const tag of visibleTags) {
            const usedIds = tag.usedWith ? [tag.id, ...tag.usedWith] : [tag.id]
            const tagState = tag.type === SkillType.LIMITED
                ? ((general.usedLimitedSkills ?? []).some((id) => usedIds.includes(id)) ? 'limited-used' : 'limited-unused')
                : tag.type === SkillType.AWAKENED
                    ? (general.awakened ? 'awaken-used' : 'awaken')
                    : undefined
            const annotation = skillAnnotationOf(tag.id, general, gameState)
            out.push({
                key: `t:${tag.id}`, priority: tagPriorityOf(tag, general), kind: 'tag', tag, tagState,
                note: annotation?.short, noteFull: annotation?.full,
            })
        }
        return out
    }, [visibleSkills, visibleTags, general, generalIndex, gameState, rogueMode, interactive, tsPartner])

    // 折叠：按优先级从后往前收，直到放得下；主动技能按钮 priority 0，排在最后才被收
    const itemsKey = items.map((item) => item.key).join('|')
    const foldOrder = useMemo(() => foldOrderOf(items), [items])
    const [folded, setFolded] = useState(0)
    const [openPanel, setOpenPanel] = useState(false)
    const [anchor, setAnchor] = useState<{ left: number; top: number; above: boolean } | null>(null)
    const rowRef = useRef<HTMLDivElement>(null)
    const chipRef = useRef<HTMLButtonElement>(null)
    const itemsKeyRef = useRef('')

    // 每次渲染后都量一次：技能列表换了就先清零重收；按钮后缀从 `·1/2` 变 `·已用` 时宽度变了、
    // `itemsKey` 却没变，只挂依赖的话会「悄悄裁掉半个字却不给『…』」。收窄到放得下就停，不会来回抖。
    useLayoutEffect(() => {
        const box = rowRef.current
        if (!box) return
        if (itemsKeyRef.current !== itemsKey) {
            itemsKeyRef.current = itemsKey
            setOpenPanel(false)
            // 已经收过一批就归零重收（归零后自然会再渲染一次来重量），否则就地在这一次里收
            if (folded !== 0) { setFolded(0); return }
        }
        if (box.scrollHeight <= box.clientHeight + 1) return
        setFolded((prev) => (prev < items.length ? prev + 1 : prev))
    })

    // 窗口变大后给回空间：重置再重新收一遍
    useEffect(() => {
        const onResize = () => setFolded(0)
        window.addEventListener('resize', onResize)
        return () => window.removeEventListener('resize', onResize)
    }, [])

    useEffect(() => {
        if (!openPanel) return
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpenPanel(false) }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
    }, [openPanel])

    const hiddenKeys = new Set(foldOrder.slice(0, folded))
    const shown = items.filter((item) => !hiddenKeys.has(item.key))
    const hiddenItems = items.filter((item) => hiddenKeys.has(item.key))
    const shownButtons = shown.filter((item) => item.kind === 'button')
    const shownTags = shown.filter((item) => item.kind === 'tag')

    const openFold = () => {
        const rect = chipRef.current?.getBoundingClientRect()
        if (!rect) return
        if (!openPanel) announceOverlayOpen()
        const width = 196
        const above = rect.top > 200
        setAnchor({
            left: Math.max(8, Math.min(window.innerWidth - width - 8, rect.right - width)),
            top: above ? rect.top - 6 : rect.bottom + 6,
            above,
        })
        setOpenPanel((open) => !open)
    }

    const renderButton = (item: RowItem, inPanel = false) => {
        const skill = item.skill
        // 技能发动环节：玩家点了技能、还需要选目标 / 代价（手牌、装备）或点「确定」，
        // 原按钮在激活期是置灰态，单靠置灰看不出「正在等谁」，这里高亮闪烁提示当前环节
        const activating = !!activatingSkillId && (
            (skill?.id === activatingSkillId)
            || (item.equipAction === 'zhangba' && activatingSkillId === 'equip_zhangba_spear')
            || (item.equipAction === 'muniu' && activatingSkillId === 'equip_muniu_liuma')
        )
        const dotClass = activating
            ? 'skill-dot-activating'
            : !interactive
                ? 'skill-dot-idle'
                : item.state === 'ready'
                    ? 'skill-dot-ready'
                    : item.state === 'used'
                        ? 'skill-dot-used'
                        : item.state === 'limited-used'
                            ? 'skill-dot-limited'
                            : 'skill-dot-blocked'
        const cat = item.category ?? 'general'
        const convYang = skill ? conversionYangOf(general, skill.id) : undefined
        const traits: SkillTraits = skill
            ? skillTraitsOf(skill, general)
            : { awakened: false, limited: cat === 'limited', lord: false, locked: false, conversion: false, mission: false, kingdomMismatch: false }
        const kingdomBlocked = traits.kingdomMismatch
        const disabled = !!item.disabled || kingdomBlocked
        const spent = item.state === 'limited-used' || item.state === 'used'
        return (
            <button
                key={item.key}
                className={`btn btn-skill skill-kind-active skill-cat-${cat} ${disabled ? 'btn-disabled' : ''} ${spent ? 'skill-spent' : ''} ${kingdomBlocked ? 'skill-kingdom-locked' : ''} ${activating ? 'btn-skill-activating' : ''}`}
                disabled={disabled}
                aria-pressed={activating || undefined}
                aria-label={`${item.label ?? ''}${item.suffix ?? ''}${disabled ? `（${kingdomBlocked ? '势力不符' : item.title?.split('不可用：')[1] ?? '不可用'}）` : ''}`}
                data-skill-state={item.state ?? 'idle'}
                onClick={() => {
                    if (inPanel) setOpenPanel(false)
                    if (skill) onSkillClick(skill)
                    else if (item.equipAction === 'muniu') onMuniuClick()
                    else onZhangbaClick()
                }}
                title={item.title}
            >
                {!item.equipAction && <span className={`skill-state-dot ${dotClass}`} aria-hidden="true" />}
                <SkillTraitIcons traits={traits} convYang={convYang} />
                <span className="skill-btn-label">{item.label}</span>
                {item.badge ? <span className="skill-badge">{item.badge}</span> : null}
                {item.suffix ? <span className="skill-use">{item.suffix}</span> : null}
            </button>
        )
    }

    const renderTag = (item: RowItem) => {
        const tag = item.tag!
        const traits = skillTraitsOf(tag, general)
        const convYang = conversionYangOf(general, tag.id)
        const spent = item.tagState === 'limited-used' || item.tagState === 'awaken-used'
        const kingdomBlocked = traits.kingdomMismatch
        const stateNote = item.tagState === 'limited-unused' ? '\n限定技：尚未使用'
            : item.tagState === 'limited-used' ? '\n限定技：已使用（置灰）'
                : item.tagState === 'awaken-used' ? '\n觉醒技：已觉醒'
                    : item.tagState === 'awaken' ? '\n觉醒技：满足条件后觉醒（被动触发）'
                        : ''
        const kingdomNote = kingdomBlocked ? '\n势力不符：当前势力不可用' : ''
        const tagCat = traits.awakened ? 'awaken'
            : traits.limited ? 'limited'
                : traits.locked ? 'locked'
                    : traits.lord ? 'lord'
                        : traits.mission ? 'mission'
                            : traits.conversion ? 'conversion' : 'passive'
        return (
            <span
                key={item.key}
                className={`view-skill-tag skill-kind-passive tag-cat-${tagCat} ${spent ? 'is-spent' : ''} ${kingdomBlocked ? 'skill-kingdom-locked' : ''}`}
                title={`${tag.desc}${conversionTag(general, tag.id)}${stateNote}${kingdomNote}${item.noteFull ? `\n${item.noteFull}` : ''}`}
            >
                {item.tagState && (
                    <span
                        className={`skill-tag-state tag-state-${item.tagState}`}
                        aria-hidden="true"
                    />
                )}
                <SkillTraitIcons traits={traits} convYang={convYang} />
                {tag.name}
                {item.note ? <span className="skill-note">{item.note}</span> : null}
            </span>
        )
    }

    return (
        <div className="view-skills" ref={rowRef}>
            {shownButtons.map((item) => renderButton(item))}
            {(shownTags.length > 0 || hiddenItems.length > 0) && (
                <div className="view-skill-tags">
                    {shownTags.map((item) => renderTag(item))}
                    {hiddenItems.length > 0 && (
                        <button
                            ref={chipRef}
                            className={`view-skill-more ${openPanel ? 'open' : ''}`}
                            onClick={openFold}
                            title={`还有 ${hiddenItems.length} 个技能：${hiddenItems.map((item) => item.label ?? item.tag?.name ?? '').join('、')}`}
                        >
                            …
                        </button>
                    )}
                </div>
            )}
            {openPanel && anchor && createPortal(
                <>
                    <div className="view-skill-more-overlay" onClick={() => setOpenPanel(false)} />
                    <div
                        className={`view-skill-more-panel ${anchor.above ? 'above' : 'below'}`}
                        style={{ left: anchor.left, top: anchor.top }}
                        role="dialog"
                    >
                        <div className="view-skill-more-title">其余技能（{hiddenItems.length}）</div>
                        {hiddenItems.filter((item) => item.kind === 'button').map((item) => renderButton(item, true))}
                        {hiddenItems.some((item) => item.kind === 'tag') && (
                            <div className="view-skill-tags">
                                {hiddenItems.filter((item) => item.kind === 'tag').map((item) => renderTag(item))}
                            </div>
                        )}
                    </div>
                </>,
                document.body,
            )}
        </div>
    )
}

/**
 * 响应期才出现的「赈赡」按钮：只在「需要使用/打出基本牌」时可用（全谯-纵）。
 *
 * 它是**响应侧的技能**，和上面出牌阶段的按钮不是一类，所以单独一个组件：
 * 适用性判断在 `zhenshanReadyOf`，页面只负责把 `pendingResponse` 与已选目标递进来。
 */
const ZHENSHAN_BASIC_ASKS: ResponseType[] = [
    ResponseType.DODGE,
    ResponseType.AOE_DODGE,
    ResponseType.ATTACK_DUEL,
    ResponseType.AOE_ATTACK,
    ResponseType.PEACH_SAVE_ASK,
]

export function zhenshanReadyOf(
    general: GeneralClientView,
    pendingResponse: PendingResponse | null | undefined,
): boolean {
    if (!pendingResponse) return false
    const hasZhenshan = (getGeneralById(general.generalId)?.skills
        .some((s) => s.id === 'quancong_zhenshan') ?? false)
        || (general.acquiredSkills ?? []).includes('quancong_zhenshan')
    return hasZhenshan && ZHENSHAN_BASIC_ASKS.includes(pendingResponse.type)
}

export interface ZhenshanRowProps {
    general: GeneralClientView
    pendingResponse: PendingResponse | null | undefined
    /** 已选中的角色位；未选时按钮置灰并提示先选人 */
    targetIndex: number | undefined
    onUse: (targetIndex: number) => void
}

export function ZhenshanRow({ general, pendingResponse, targetIndex, onUse }: ZhenshanRowProps) {
    if (!zhenshanReadyOf(general, pendingResponse)) return null
    const ready = typeof targetIndex === 'number'
    return (
        <div className="view-skills">
            <button className="btn btn-skill" disabled={!ready}
                title="与一名手牌数少于你的角色交换手牌，视为使用或打出所需的基本牌"
                onClick={() => onUse(targetIndex!)}>
                赈赡{ready ? '' : '（先点选一名手牌少于你的角色）'}
            </button>
        </div>
    )
}
