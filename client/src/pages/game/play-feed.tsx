/**
 * 常驻「最近行动」面板：把结构化动效事件（用牌 / 技能 / 响应 / 伤害 / 阵亡 / 觉醒）
 * 排成可读的动作流，作为右侧栏的主视图；原始文字日志退到备用标签页。
 *
 * 事件只保留尾部 40 条，所以这里在页面生命周期内增量累积成最多 80 条，
 * 新对局（matchId 变化）时重新开始。
 */
import { useLayoutEffect, useRef, useState } from 'react'
import type { Faction, FxEvent, GeneralClientView } from 'sgsoffline-shared'
import { getGeneralById, getSkillDefById } from '../../engine/generals'
import { GENERAL_NAMES } from './display-parts'
import { GENERAL_IMAGE } from '../../data/generalImages'
import { cardNameOf } from '../../engine/card-utils'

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
        default:
            return { actor, targets, action: '行动', tone: item.kind, portraitGeneralId: mainG?.generalId, isMine }
    }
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
}

export function PlayFeedList({ items, generals, myFaction, onLocateSeat }: {
    items: PlayFeedItem[]
    generals: GeneralClientView[]
    myFaction: Faction | null | undefined
    /** 点事件里的角色名 / 整行：短促高亮对应座位，帮助把行动和牌桌对上 */
    onLocateSeat?: (seat: number) => void
}) {
    if (items.length === 0) {
        return <div className="log-empty play-feed-empty">还没有行动记录。<br />用牌、发动技能、受到伤害都会按顺序记在这里。</div>
    }
    return (
        <div className="play-feed" aria-label="最近行动">
            {[...items].reverse().map((item) => {
                const row = normalizeRow(item, generals, myFaction)
                if (item.kind === 'turn_end') {
                    return (
                        <div key={item.id} className="play-feed-turn-sep" role="separator">
                            <span>{row.actor ? `【${row.actor}】` : ''}回合结束</span>
                        </div>
                    )
                }
                const img = row.portraitGeneralId ? GENERAL_IMAGE[row.portraitGeneralId] : undefined
                const locateActor = item.kind === 'death' && item.targets.length > 0 ? item.targets[0] : item.actor
                const validActor = locateActor !== undefined && locateActor >= 0 && !!generals[locateActor]
                const toneLabel = TONE_LABEL[row.tone] ?? '事件'
                return (
                    <div key={item.id}
                        className={`play-feed-item tone-${row.tone}${row.isMine ? ' mine' : ''}${validActor ? ' locatable' : ''}`}
                        onClick={() => { if (validActor) onLocateSeat?.(locateActor) }}>
                        <div className="pf-portrait" aria-hidden="true">
                            {img
                                ? <img src={img} alt="" loading="lazy" decoding="async" onError={(e) => { e.currentTarget.style.display = 'none' }} />
                                : <span>{row.actor.slice(0, 1) || '牌'}</span>}
                        </div>
                        <div className="pf-line">
                            <span className={`pf-tone-dot tone-${row.tone}`} title={toneLabel} aria-label={toneLabel} />
                            {row.actor && (
                                <button type="button" className="pf-actor pf-link" disabled={!validActor}
                                    onClick={(e) => { e.stopPropagation(); if (validActor) onLocateSeat?.(locateActor) }}>
                                    {row.actor}
                                </button>
                            )}
                            <span className="pf-action">{row.action}</span>
                            {row.targets.length > 0 && (
                                <span className="pf-target">
                                    <i aria-hidden="true">→</i>
                                    {row.targets.map((name, idx) => {
                                        const seat = item.targets[idx]
                                        const canLocate = seat !== undefined && seat >= 0 && !!generals[seat]
                                        return (
                                            <button key={`${item.id}-t-${idx}`} type="button"
                                                className="pf-target-link pf-link" disabled={!canLocate}
                                                onClick={(e) => { e.stopPropagation(); if (canLocate) onLocateSeat?.(seat) }}>
                                                {name}
                                            </button>
                                        )
                                    })}
                                </span>
                            )}
                            {row.amount !== undefined && <span className="pf-dmg">-{row.amount}</span>}
                        </div>
                    </div>
                )
            })}
        </div>
    )
}