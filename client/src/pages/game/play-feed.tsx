/**
 * 常驻「最近行动」面板：把结构化动效事件（用牌 / 技能 / 响应 / 伤害 / 阵亡 / 觉醒）
 * 排成可读的动作流，作为右侧栏的主视图；原始文字日志退到备用标签页。
 *
 * 事件只保留尾部 40 条，所以这里在页面生命周期内增量累积成最多 80 条，
 * 新对局（matchId 变化）时重新开始。
 */
import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { CardCategory, type Faction, type FxEvent, type GeneralClientView, type LogEntry } from 'sgsoffline-shared'
import { getGeneralById, getSkillDefById } from '../../engine/generals'
import { GENERAL_NAMES, PlayingCard } from './display-parts'
import { GENERAL_IMAGE } from '../../data/generalImages'
import { cardNameOf, suitSymbol, valueName } from '../../engine/card-utils'
import {
    recentCardPlaysFromLog,
    toActionCardDisplay,
    type CenterActionCard,
    type CenterActionKind,
    type CenterCardPlay,
} from './center-card-plays'
import { generalNameOfSeat, recentActionRowsFromLog } from './action-log-feed'

export interface PlayFeedItem {
    id: number
    kind: FxEvent['kind']
    actor?: number
    targets: number[]
    cardName?: string
    skillName?: string
    amount?: number
    counter?: boolean
    recast?: boolean
    transformCardName?: string
    targetCardName?: string
    judgeName?: string
    judgeCardName?: string
    judgeOutcome?: FxEvent['judgeOutcome']
    phases?: FxEvent['phases']
    reason?: string
    statusChange?: FxEvent['statusChange']
    pindianValues?: FxEvent['pindianValues']
    pindianWon?: boolean
}

function toItem(ev: FxEvent): PlayFeedItem {
    return {
        id: ev.seq,
        kind: ev.kind,
        actor: ev.actor,
        targets: ev.targets ?? [],
        cardName: ev.cardName,
        skillName: ev.skillName,
        amount: ev.amount,
        counter: ev.counter,
        recast: ev.recast,
        transformCardName: ev.transformCardName,
        targetCardName: ev.targetCardName,
        judgeName: ev.judgeName,
        judgeCardName: ev.judgeCardName,
        judgeOutcome: ev.judgeOutcome,
        phases: ev.phases,
        reason: ev.reason,
        statusChange: ev.statusChange,
        pindianValues: ev.pindianValues,
        pindianWon: ev.pindianWon,
    }
}

/**
 * 「发动技能 + 紧接着使用/打出无懈可击」原本会拆成两张卡（如「发动【看破】」与「使用【无懈可击】」），
 * 这里把它们并成一张：保留后一条的用牌与目标，记下前置技能名，界面显示为「发动【看破】使用【无懈可击】」。
 * 只认这些确实把别的牌当无懈可击的技能，避免把不相关的技能卡与后续用牌误并。
 */
const NEGATE_VIA_SKILLS = new Set(['看破', '龙魂', '承启', '据守', '盟谟', '穷途', '奇策', '辟奇'])

function coalesceFeed(prev: PlayFeedItem[], incoming: PlayFeedItem[], limit: number): PlayFeedItem[] {
    const out = prev.slice()
    for (const it of incoming) {
        const last = out[out.length - 1]
        if (last) {
            // 同一次技能发动的两条日志（如奇策「发动【奇策】…」+「发动【奇策】，视为使用【顺手牵羊】」）
            // 合并成一张卡，保留转化出的牌名
            if (last.kind === 'skill' && it.kind === 'skill'
                && last.actor === it.actor && !!last.skillName && last.skillName === it.skillName
                && (it.transformCardName || last.transformCardName)) {
                out[out.length - 1] = {
                    ...last,
                    ...it,
                    targets: it.targets.length > 0 ? it.targets : last.targets,
                    transformCardName: it.transformCardName ?? last.transformCardName,
                }
                continue
            }
            if (last.kind === 'skill' && it.kind === 'use' && it.cardName === 'negate'
                && last.actor === it.actor && !!last.skillName && NEGATE_VIA_SKILLS.has(last.skillName)) {
                out[out.length - 1] = {
                    ...it,
                    skillName: last.skillName,
                    targets: it.targets.length > 0 ? it.targets : last.targets,
                }
                continue
            }
            if (it.kind === 'skill' && last.kind === 'use' && last.cardName === 'negate'
                && it.actor === last.actor && !!it.skillName && !last.skillName && NEGATE_VIA_SKILLS.has(it.skillName)) {
                out[out.length - 1] = {
                    ...last,
                    skillName: it.skillName,
                    targets: last.targets.length > 0 ? last.targets : it.targets,
                }
                continue
            }
        }
        out.push(it)
    }
    return out.slice(-limit)
}

export function usePlayFeed(fx: FxEvent[] | undefined, matchId: string | undefined, fxTick?: number): PlayFeedItem[] {
    const [items, setItems] = useState<PlayFeedItem[]>([])
    const lastSeq = useRef<number | null>(null)
    const matchKey = useRef<string>('')

    // 引擎的 state.fx 是原地 push 的数组，引用一直不变；靠 fxTick（最新事件 seq）触发重算。
    // 用 useLayoutEffect 在浏览器绘制前同步落成卡片，避免「日志已经出来、最近行动慢一拍」。
    useLayoutEffect(() => {
        const list = fx ?? []
        const newest = Math.max(fxTick ?? 0, list.length > 0 ? list[list.length - 1].seq : 0)
        const key = matchId ?? ''
        if (matchKey.current !== key || lastSeq.current === null) {
            matchKey.current = key
            lastSeq.current = newest
            setItems(coalesceFeed([], list.slice(-40).map(toItem), 40))
            return
        }
        if (newest <= lastSeq.current) return
        const fresh = list.filter((e) => e.seq > lastSeq.current!)
        if (fresh.length === 0) return
        lastSeq.current = newest
        setItems((prev) => coalesceFeed(prev, fresh.map(toItem), 80))
    }, [fx, matchId, fxTick])

    return items
}

function actorName(seat: number | undefined, generals: GeneralClientView[]): string {
    if (seat === undefined || seat < 0) return ''
    const g = generals[seat]
    if (!g) return ''
    return GENERAL_NAMES[g.generalId] ?? getGeneralById(g.generalId)?.name ?? g.generalId
}

function skillNameOf(id: string | undefined): string {
    if (!id) return '技能'
    return getSkillDefById(id)?.name ?? id
}

function cardLabel(name: string | undefined): string {
    if (!name) return '牌'
    return cardNameOf(name as never) || name
}

interface NormalizedRow {
    actor: string
    targets: string[]
    action: string
    tone: FxEvent['kind']
    portraitGeneralId?: string
    amount?: number
    isMine: boolean
}

function normalizeRow(item: PlayFeedItem, generals: GeneralClientView[], myFaction: Faction | null | undefined): NormalizedRow {
    const actor = actorName(item.actor, generals)
    const targets = item.targets.map((t) => actorName(t, generals)).filter(Boolean)
    const mainSeat = item.kind === 'death' && item.targets.length > 0 ? item.targets[0] : item.actor
    const mainG = mainSeat !== undefined && mainSeat >= 0 ? generals[mainSeat] : undefined
    const mine = (seat: number | undefined) => seat !== undefined && seat >= 0 && !!myFaction && generals[seat]?.faction === myFaction
    const isMine = mine(item.actor) || item.targets.some((t) => mine(t))
    switch (item.kind) {
        case 'use': {
            // 与前置技能合并过的用牌（看破 → 无懈可击等）：技能名挂在 skillName 上
            const viaSkill = item.skillName
            // 无懈可击的目标是它抵消的锦囊，而不是被锦囊指定的角色
            const shownTargets = item.cardName === 'negate' && item.targetCardName
                ? [cardLabel(item.targetCardName)]
                : targets
            return {
                actor,
                targets: shownTargets,
                action: viaSkill
                    ? `发动【${skillNameOf(viaSkill)}】使用【${cardLabel(item.cardName)}】`
                    : item.recast ? `重铸【${cardLabel(item.cardName)}】` : `使用【${cardLabel(item.cardName)}】`,
                tone: viaSkill ? 'skill' : 'use',
                portraitGeneralId: mainG?.generalId,
                isMine,
            }
        }
        case 'skill':
            return {
                actor,
                targets,
                action: item.transformCardName
                    ? `发动【${skillNameOf(item.skillName)}】，转化【${cardLabel(item.transformCardName)}】`
                    : `发动【${skillNameOf(item.skillName)}】`,
                tone: 'skill',
                portraitGeneralId: mainG?.generalId,
                isMine,
            }
        case 'respond':
            return {
                actor,
                targets,
                action: `打出【${cardLabel(item.cardName)}】`,
                tone: 'respond',
                portraitGeneralId: mainG?.generalId,
                isMine,
            }
        case 'damage':
            return {
                actor,
                targets,
                action: `造成 ${item.amount ?? 1} 点伤害`,
                tone: 'damage',
                portraitGeneralId: mainG?.generalId,
                amount: item.amount ?? 1,
                isMine,
            }
        case 'death':
            return {
                actor,
                targets,
                action: '阵亡',
                tone: 'death',
                portraitGeneralId: mainG?.generalId,
                isMine,
            }
        case 'nullify':
            return {
                actor,
                targets,
                action: `被【${cardLabel(item.cardName)}】挡下`,
                tone: 'nullify',
                portraitGeneralId: mainG?.generalId,
                isMine,
            }
        case 'turn_end':
            return {
                actor,
                targets: [],
                action: '回合结束',
                tone: 'turn_end',
                portraitGeneralId: mainG?.generalId,
                isMine,
            }
        case 'awaken':
            return {
                actor,
                targets,
                action: item.skillName ? `觉醒【${skillNameOf(item.skillName)}】` : '觉醒',
                tone: 'awaken',
                portraitGeneralId: mainG?.generalId,
                isMine,
            }
        case 'judge': {
            const judgeName = item.judgeName ? cardLabel(item.judgeName) : undefined
            const face = item.judgeCardName ? ` ${item.judgeCardName}` : ''
            const head = `判定${judgeName ? `【${judgeName}】` : ''}${face}`
            let action = head
            switch (item.judgeOutcome) {
                case 'effect':
                    action = `${head}，生效，跳过${judgeName === '兵粮寸断' ? '摸牌' : '出牌'}阶段`
                    break
                case 'dismiss':
                    action = `${head}，解除`
                    break
                case 'hit':
                    action = `${head}，命中`
                    break
                case 'transfer':
                    action = `${head}，未生效，移至其判定区`
                    break
                case 'miss':
                    action = `${head}，未命中`
                    break
                case 'negated':
                    action = `【${judgeName ?? '延时锦囊'}】被无懈可击抵消`
                    break
            }
            return {
                actor,
                targets,
                action,
                tone: 'judge',
                portraitGeneralId: mainG?.generalId,
                isMine,
            }
        }
        case 'heal':
            return {
                actor,
                targets,
                action: `回复 ${item.amount ?? 1} 点体力`,
                tone: 'heal',
                portraitGeneralId: mainG?.generalId,
                isMine,
            }
        case 'lose_hp':
            return {
                actor,
                targets,
                action: `失去 ${item.amount ?? 1} 点体力`,
                tone: 'lose_hp',
                portraitGeneralId: mainG?.generalId,
                isMine,
            }
        case 'phase_skip': {
            const phases = item.phases ?? []
            const names = phases.map((p) => PHASE_LABEL[p]).filter(Boolean)
            const phaseText = phases.includes('turn')
                ? '回合'
                : (names.length > 0 ? `${names.join('、')}阶段` : '阶段')
            return {
                actor,
                targets: [],
                action: `${item.reason ? `因【${item.reason}】` : ''}跳过${phaseText}`,
                tone: 'phase_skip',
                portraitGeneralId: mainG?.generalId,
                isMine,
            }
        }
        case 'status':
            return {
                actor,
                targets: [],
                action: STATUS_ACTION[item.statusChange ?? ''] ?? '状态变化',
                tone: 'status',
                portraitGeneralId: mainG?.generalId,
                isMine,
            }
        case 'pindian': {
            const [left, right] = item.pindianValues ?? [0, 0]
            return {
                actor,
                targets,
                action: `拼点 ${pindianValueLabel(left)} vs ${pindianValueLabel(right)}，${item.pindianWon ? '赢' : '没赢'}`,
                tone: 'pindian',
                portraitGeneralId: mainG?.generalId,
                isMine,
            }
        }
        case 'dying':
            return {
                actor,
                targets: [],
                action: '进入濒死状态',
                tone: 'dying',
                portraitGeneralId: mainG?.generalId,
                isMine,
            }
        default:
            return { actor, targets, action: '行动', tone: item.kind, portraitGeneralId: mainG?.generalId, isMine }
    }
}

const PHASE_LABEL: Record<string, string> = {
    judge: '判定',
    draw: '摸牌',
    action: '出牌',
    discard: '弃牌',
    turn: '回合',
}

const STATUS_ACTION: Record<string, string> = {
    flip: '翻面（背面朝上）',
    unflip: '翻回正面',
    chain: '横置',
    unchain: '重置',
}

function pindianValueLabel(n: number): string {
    if (n <= 0) return '无牌'
    if (n === 1) return 'A'
    if (n === 11) return 'J'
    if (n === 12) return 'Q'
    if (n === 13) return 'K'
    return String(n)
}

const TONE_LABEL: Record<string, string> = {
    use: '用牌',
    skill: '技能',
    respond: '响应',
    damage: '伤害',
    death: '阵亡',
    nullify: '无效',
    awaken: '觉醒',
    turn_end: '回合',
    judge: '判定',
    heal: '回复',
    lose_hp: '失去体力',
    phase_skip: '阶段',
    status: '状态',
    pindian: '拼点',
    dying: '濒死',
    discard: '弃置',
    gain: '获得',
    info: '行动',
}

const DELAYED_CENTER_CARDS = new Set(['overindulgence', 'supply_shortage', 'lightning'])

function centerCardSkin(card: CenterActionCard): 'basic' | 'trick' | 'equip' | 'delayed' {
    if (card.category === CardCategory.BASIC) return 'basic'
    if (card.category === CardCategory.EQUIPMENT) return 'equip'
    if (DELAYED_CENTER_CARDS.has(card.cardId)) return 'delayed'
    return 'trick'
}

function actionCardLabel(card: CenterActionCard): string {
    if (card.physical && card.suit !== undefined && card.value !== undefined) {
        return `${suitSymbol(card.suit)}${valueName(card.value)}【${card.cardName}】`
    }
    return `【${card.cardName}】`
}

/** 虚拟牌（视为使用、无实体花色点数）：保留牌名与牌框，不伪造花色和点数 */
function CenterVirtualFace({ card }: { card: CenterActionCard }) {
    return (
        <div className={`playing-card cf cf-${centerCardSkin(card)} center-play-virtual`}
            style={{ '--cf-name-len': card.cardName.length } as React.CSSProperties}>
            <div className="cf-frame" />
            <div className="cf-gloss" />
            <div className="cf-name">{card.cardName}</div>
        </div>
    )
}

/** 一次翻/弃/展示多张牌时的「卡片集合」：同一个动作只占一个牌位，
 *  用真实牌面自左向右依次叠压（每张露出左侧花色点数/首字，最右一张完整展示），
 *  和手牌叠压时用的是同一套牌面与窄条信息列。 */
const COLLECTION_VISIBLE_LIMIT = 5
function CenterCardCollection({ play, cards, index }: { play: CenterCardPlay; cards: CenterActionCard[]; index: number }) {
    const shown = cards.slice(0, COLLECTION_VISIBLE_LIMIT)
    return (
        <div className="center-card-stack">
            {shown.map((card, i) => (
                <div key={`${card.cardId}-${card.suit ?? ''}-${card.value ?? ''}-${i}`}
                    className={`center-stack-card${i < shown.length - 1 ? ' covered' : ''}`}
                    style={{ '--stack-i': i, zIndex: i + 1 } as React.CSSProperties}>
                    {card.physical
                        ? <PlayingCard card={toActionCardDisplay(play, card, index * 10 + i)} selected={false} />
                        : <CenterVirtualFace card={card} />}
                </div>
            ))}
            <span className="center-collection-count">{cards.length}张</span>
        </div>
    )
}

const ACTION_CAPTION: Record<CenterActionKind, string> = {
    play: '',
    discard: '弃置',
    gain: '获得',
    judge: '判定',
    show: '展示',
}

/** 牌面下方标注：用牌仍是「使用者对目标」（无其他目标只写使用者）；其他动作用「使用者+动作」 */
function centerCaptionOf(play: CenterCardPlay): string {
    const otherTargetNames = play.targetSeats
        .map((seat, i) => ({ seat, name: play.targetNames[i] }))
        .filter(({ seat, name }) => !!name
            && (play.actorSeat !== undefined ? seat !== play.actorSeat : name !== play.actorName))
        .map(({ name }) => name)
    if (play.actionKind === 'play') {
        return otherTargetNames.length > 0
            ? `${play.actorName}对${otherTargetNames.join('、')}`
            : play.actorName
    }
    const verb = ACTION_CAPTION[play.actionKind]
    if (otherTargetNames.length > 0) {
        return `${play.actorName}${verb}${otherTargetNames.join('、')}`
    }
    return `${play.actorName}${verb}${play.cards.length > 1 ? ` ${play.cards.length}张` : ''}`
}

/** 中央牌桌空白区的「最近行动」：仿三国杀 OL，用牌一张张摆出牌面；
 *  弃置 / 判定 / 展示等用同一套牌面或一张卡片集合呈现，牌面下方标注使用者与动作/目标。
 *  `prompt` 是当前询问（等待你出【闪】等）：半透明居中叠在最近行动的牌面上，不再另铺一条横幅，
 *  也不再在手牌区重复同一句文案；还没有最近行动时退回原横幅样式。 */
function CenterPromptBanner({ prompt, alert }: { prompt: string; alert?: boolean }) {
    return <div className={`pending-response-banner${alert ? ' dying-alert' : ''}`}>{prompt}</div>
}

/** 短询问（等待你出【闪】等）叠在牌面上；超过这个字数的长说明仍走独立横幅，避免小牌面被文字挤爆 */
const PROMPT_OVERLAY_MAX_CHARS = 14

export function CenterPlayFeed({ log, generals, myFaction, onLocateSeat, prompt, promptAlert }: {
    log: LogEntry[] | undefined
    generals: GeneralClientView[]
    myFaction: Faction | null | undefined
    onLocateSeat?: (seat: number) => void
    prompt?: string | null
    promptAlert?: boolean
}) {
    const recent = recentCardPlaysFromLog(log ?? [], generals, 4)
    if (recent.length === 0) {
        if (!prompt) return null
        return (
            <section className="center-play-feed" aria-label="最近行动">
                <CenterPromptBanner prompt={prompt} alert={promptAlert} />
            </section>
        )
    }
    const overlayPrompt = prompt && prompt.length <= PROMPT_OVERLAY_MAX_CHARS ? prompt : null
    const bannerPrompt = prompt && !overlayPrompt ? prompt : null
    return (
        <section className="center-play-feed" aria-label="最近行动">
            <div className="center-play-cards">
                {recent.map((play, idx) => {
                    const latest = idx === recent.length - 1
                    const validActor = play.actorSeat !== undefined && play.actorSeat >= 0 && !!generals[play.actorSeat]
                    const mine = !!myFaction && play.actorSeat !== undefined && play.actorSeat >= 0
                        && generals[play.actorSeat]?.faction === myFaction
                    const caption = centerCaptionOf(play)
                    const firstCard = play.cards[0]
                    const isCollection = play.cards.length > 1
                    const stackCount = Math.min(play.cards.length, COLLECTION_VISIBLE_LIMIT)
                    const allCardsLabel = play.cards.map(actionCardLabel).join('、')
                    return (
                        <div key={play.id}
                            className={`center-play-card${latest ? ' latest' : ''}${mine ? ' mine' : ''}${isCollection ? ' center-play-collection' : ''}`}
                            style={isCollection ? { '--stack-n': stackCount } as React.CSSProperties : undefined}>
                            <div className="center-play-face"
                                role={validActor ? 'button' : undefined}
                                title={`${caption}${play.action ? ` · ${play.action}` : ''}${play.skillName ? ` · 发动【${play.skillName}】` : ''}${isCollection ? ` · ${allCardsLabel}` : ''}`}
                                onClick={() => { if (validActor) onLocateSeat?.(play.actorSeat!) }}>
                                {isCollection ? (
                                    <CenterCardCollection play={play} cards={play.cards} index={idx} />
                                ) : firstCard ? (
                                    firstCard.physical
                                        ? <PlayingCard card={toActionCardDisplay(play, firstCard, idx)} selected={false} />
                                        : <CenterVirtualFace card={firstCard} />
                                ) : null}
                            </div>
                            <div className="center-play-caption"
                                title={`${caption}${play.action ? ` · ${play.action}` : ''}${isCollection ? ` · ${allCardsLabel}` : ''}`}>
                                {caption}
                            </div>
                        </div>
                    )
                })}
                {/* 短询问居中叠在整排最近行动的牌面上（不是贴在某一张牌的角落） */}
                {overlayPrompt && (
                    <div className={`center-play-prompt${promptAlert ? ' dying-alert' : ''}`} role="status">
                        {overlayPrompt}
                    </div>
                )}
            </div>
            {bannerPrompt && <CenterPromptBanner prompt={bannerPrompt} alert={promptAlert} />}
        </section>
    )
}

function ActionLogBody({ text, generals, onLocateSeat }: {
    text: string
    generals: GeneralClientView[]
    onLocateSeat?: (seat: number) => void
}) {
    const names = generals.map((_, i) => generalNameOfSeat(i, generals))
    const parts: ReactNode[] = []
    const re = /([♠♥♣♦](?:10|[AKQJ2-9]))?【([^】]+)】/g
    let last = 0
    let key = 0
    for (const m of text.matchAll(re)) {
        const at = m.index ?? 0
        if (at > last) parts.push(text.slice(last, at))
        const full = m[0]
        const suitRank = m[1]
        const inner = m[2]
        const seat = names.indexOf(inner)
        if (seat >= 0) {
            const canLocate = !!generals[seat] && !!onLocateSeat
            parts.push(
                <button key={key++} type="button" className="pf-inline-link pf-link" disabled={!canLocate}
                    onClick={(e) => { e.stopPropagation(); if (canLocate) onLocateSeat?.(seat) }}>
                    {inner}
                </button>,
            )
        } else {
            const red = !!suitRank && /[♥♦]/.test(suitRank)
            parts.push(
                <span key={key++} className={`pf-token${suitRank ? ' pf-card-token' : ''}${red ? ' red' : ''}`}>
                    {full}
                </span>,
            )
        }
        last = at + full.length
    }
    if (last < text.length) parts.push(text.slice(last))
    return <>{parts}</>
}

export function PlayFeedList({ log, generals, myFaction, onLocateSeat }: {
    log: LogEntry[] | undefined
    generals: GeneralClientView[]
    myFaction: Faction | null | undefined
    /** 点事件里的角色名 / 整行：短促高亮对应座位，帮助把行动和牌桌对上 */
    onLocateSeat?: (seat: number) => void
}) {
    const rows = useMemo(
        () => recentActionRowsFromLog(log, generals, myFaction, 80),
        [log, generals, myFaction],
    )
    if (rows.length === 0) {
        return <div className="log-empty play-feed-empty">还没有行动记录。<br />用牌、发动技能、判定与伤害都会按顺序记在这里。</div>
    }
    return (
        <div className="play-feed" aria-label="最近行动">
            {rows.map((row) => {
                if (row.turnEnd) {
                    return (
                        <div key={row.id} className="play-feed-turn-sep" role="separator">
                            <span>【{row.actorName}】回合结束</span>
                        </div>
                    )
                }
                const img = row.actorSeat !== undefined ? GENERAL_IMAGE[generals[row.actorSeat]?.generalId] : undefined
                const validActor = row.actorSeat !== undefined && row.actorSeat >= 0 && !!generals[row.actorSeat]
                return (
                    <div key={row.id}
                        className={`play-feed-item tone-${row.kind}${row.isMine ? ' mine' : ''}${validActor ? ' locatable' : ''}`}
                        onClick={() => { if (validActor) onLocateSeat?.(row.actorSeat!) }}>
                        <div className="pf-portrait" aria-hidden="true">
                            {img
                                ? <img src={img} alt="" loading="lazy" decoding="async" onError={(e) => { e.currentTarget.style.display = 'none' }} />
                                : <span>{row.actorName.slice(0, 1) || '牌'}</span>}
                        </div>
                        <div className="pf-line">
                            <span className={`pf-tone-dot tone-${row.kind}`} title={TONE_LABEL[row.kind] ?? '行动'} aria-label={TONE_LABEL[row.kind] ?? '行动'} />
                            <button type="button" className="pf-actor pf-link" disabled={!validActor}
                                onClick={(e) => { e.stopPropagation(); if (validActor) onLocateSeat?.(row.actorSeat!) }}>
                                {row.actorName}
                            </button>
                            <span className="pf-body">
                                <ActionLogBody text={row.body} generals={generals} onLocateSeat={onLocateSeat} />
                            </span>
                        </div>
                    </div>
                )
            })}
        </div>
    )
}