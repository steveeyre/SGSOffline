/**
 * 日志行：抽成独立组件只为了一件事——`memo` 生效。
 *
 * 原来日志行在 `GamePage` 里内联渲染，整页每重渲一次就要把最近 200 条
 * 重新做一遍文本高亮（正则切分 + 生成富文本节点）。抽出来之后，
 * 追加新日志时旧行 props 不变，React 直接跳过，只有新进来的那一两行要算。
 *
 * 点击回调由调用方传稳定引用（`useCallback`），否则 `memo` 每次都会被新函数戳穿。
 */
import { memo, type ReactElement, type ReactNode } from 'react'
import type { Faction, GeneralClientView, LogEntry } from 'sgsoffline-shared'
import { logReviewId } from '../../engine/match-log'
import { getGeneralById } from '../../engine/generals'
import { CARD_DISPLAY_NAMES } from '../../engine/card-utils'
import { highlightLogText } from './display-parts'

export type LogTone = 'damage' | 'heal' | 'judge' | 'skill' | 'use' | 'system'

/** 日志着色：按结构化事件优先，缺 meta 时退回关键字（伤害/回复/判定/技能） */
export function logToneOf(entry: LogEntry): LogTone {
    const text = entry.text
    const visual = entry.meta?.visual
    if (visual === 'damage' || /伤害|濒死|阵亡|失去体力|体力流失/.test(text)) return 'damage'
    if (/回复/.test(text)) return 'heal'
    if (/判定/.test(text)) return 'judge'
    if (visual === 'skill') return 'skill'
    if (visual === 'use') return 'use'
    return 'system'
}

/** 日志里提到的座位：结构化字段优先，缺 meta 时按【武将名】回查 */
function seatsOfEntry(entry: LogEntry, generals: GeneralClientView[]): number[] {
    const meta = entry.meta
    const seats = [
        ...(meta?.actorSeat !== undefined ? [meta.actorSeat] : []),
        ...(meta?.targetSeats ?? []),
    ]
    if (seats.length > 0) return seats
    const out: number[] = []
    generals.forEach((g, i) => {
        const name = getGeneralById(g.generalId)?.name ?? g.generalId
        if (name && entry.text.includes(`【${name}】`)) out.push(i)
    })
    return out
}

/** 「我方」：发起者或目标里有己方阵营的座位 */
export function isMyFactionLogEntry(
    entry: LogEntry,
    generals: GeneralClientView[],
    myFaction: Faction | null,
): boolean {
    if (!myFaction) return true
    const seats = seatsOfEntry(entry, generals)
    if (seats.length > 0) return seats.some((s) => generals[s]?.faction === myFaction)
    return false
}

/** 「敌方」：发起者或目标里有非己方阵营的座位 */
export function isEnemyLogEntry(
    entry: LogEntry,
    generals: GeneralClientView[],
    myFaction: Faction | null,
): boolean {
    if (!myFaction) return false
    const seats = seatsOfEntry(entry, generals)
    if (seats.length > 0) return seats.some((s) => generals[s] && generals[s].faction !== myFaction)
    return false
}

// ─── 精简：把同一张牌 / 同一个技能 / 同一段结算产生的连续日志并成一条 ───

interface EntryInfo {
    /** 一段新动作的起点（用牌 / 响应 / 摸弃 / 技能发动）：不进上一组 */
    root: boolean
    /** 回合、阶段、濒死、请选择这类边界行：永远独立成组 */
    boundary: boolean
    /** 发动类日志：同一角色连续发动同一技能（如【强易】获得+交给两段）可并在一起 */
    skillKey?: string
    /** 动作起点用的牌（用于判断后续「没出闪 / 受到伤害」是否属于它） */
    rootCardName?: string
    subjects: string[]
    /** 无牌名可对上时，是否仍属于上一段动作的结算：response=没出闪/杀；damage=受伤/传导等 */
    consequence?: 'response' | 'damage'
}

const RESPONSE_RE = /没有(?:出|使用|打出)/
const DAMAGE_CONSEQUENCE_RE = /(?:受到 \d+ 点伤害|失去\d+点体力|效果被.*?抵消|继续生效|横置（|重置（|传导至)/

/** 不会造成伤害的牌：它们后面紧跟的「受到伤害」是另一段结算，不能并进来 */
const NON_DAMAGE_CARDS = new Set([
    '闪', '桃', '酒', '无中生有', '五谷丰登', '桃园结义', '无懈可击',
    '乐不思蜀', '兵粮寸断', '闪电', '诸葛连弩', '青龙偃月刀', '丈八蛇矛',
    '方天画戟', '麒麟弓', '雌雄双股剑', '青釭剑', '寒冰剑', '贯石斧',
    '古锭刀', '朱雀羽扇', '八卦阵', '仁王盾', '藤甲', '白银狮子',
    '+1马', '-1马', '木牛流马', '玉玺', '定澜夜明珠', '六龙骖驾', '照骨镜',
])

function parseEntryInfo(entry: LogEntry): EntryInfo {
    const text = entry.text
    const meta = entry.meta
    const subjects = new Set<string>()

    // 技能名：明确发动 / 可发动 / 结算明细（meta.skillName 或【角色】【技能】…）
    const skillRoot = /^(?:【([^】]+)】)?(?:对(?:【[^】]+】[、，]?)+)?(?:可)?发动【([^】]+)】/.exec(text)
    if (meta?.skillName) subjects.add(`skill:${meta.skillName}`)
    if (skillRoot?.[2]) subjects.add(`skill:${skillRoot[2]}`)
    // 结算明细（【秦朗】【颂词】…）：第二个括号即使不属于本人技能，也按同一技能段归并
    const detailSkill = /^【[^】]+】【([^】]+)】/.exec(text)?.[1]
    if (detailSkill && !CARD_DISPLAY_NAMES.has(detailSkill)) subjects.add(`skill:${detailSkill}`)
    const skillKey = skillRoot ? `${skillRoot[1] ?? ''}|${skillRoot[2]}` : undefined

    // 牌名：优先取无懈询问括号里的被无懈牌，再从【牌名】与 meta 里补
    const queryCard = /^询问无懈可击\.\.\.（(.+?) →/.exec(text)?.[1]?.trim()
    if (queryCard) {
        subjects.add(`card:${queryCard}`)
    } else {
        for (const m of text.matchAll(/【([^】]+)】/g)) {
            if (CARD_DISPLAY_NAMES.has(m[1])) subjects.add(`card:${m[1]}`)
        }
        // 没加书名号的牌名（「五谷丰登翻出」「五谷丰登剩余」）：只认两字以上的牌名，避免单字误伤
        for (const n of CARD_DISPLAY_NAMES) {
            if (n.length >= 2 && text.includes(n)) subjects.add(`card:${n}`)
        }
        for (const f of meta?.flags ?? []) {
            if (f.startsWith('trick:')) subjects.add(`card:${f.slice(6)}`)
        }
        if (meta?.cardName) {
            for (const n of CARD_DISPLAY_NAMES) {
                if (meta.cardName.includes(n)) subjects.add(`card:${n}`)
            }
        }
    }

    // 边界行：回合 / 阶段 / 濒死 / 阵亡 / 求桃询问 / 系统行
    const boundary = /^(?:═══|随机种子|.*模式：|游戏结束)/.test(text)
        || /^(?:【[^】]+】)+(?:回合开始|回合结束)/.test(text)
        || /^(?:请【|【[^】]+】进入濒死状态|【[^】]+】阵亡)/.test(text)
        || /^【[^】]+】选定武将/.test(text)

    // 新动作起点：用牌 / 打出 / 重铸 / 装备 / 放置 / 摸牌 / 弃牌
    const afterActor = text.replace(/^【[^】]+】/, '')
    const actionRoot = !boundary && !meta?.skillDetail && (
        /^(?:对(?:【[^】]+】)+)?(?:使用了?|使用|打出了?|打出|重铸|装备了|放置|弃置了|摸了|摸\d)/.test(afterActor)
    )
    // 只有用牌 / 打出 / 重铸 / 装备 / 放置这类「指定了牌」的根动作才认 rootCardName
    const usesCard = actionRoot && !/^(?:弃置了|摸了|摸\d)/.test(afterActor)
    const rootCardName = usesCard ? [...subjects].find((s) => s.startsWith('card:'))?.slice(5) : undefined

    const root = !boundary && (!!skillRoot || actionRoot)
    const response = RESPONSE_RE.test(text)
        && !/^(?:【[^】]+】)?(?:使用了?|打出了?|使用了)/.test(text)
    const damageConsequence = DAMAGE_CONSEQUENCE_RE.test(text)
    const consequence = boundary ? undefined : response ? 'response' : damageConsequence ? 'damage' : undefined

    return { root, boundary, skillKey, rootCardName, subjects: [...subjects], consequence }
}

const TONE_PRIORITY: Record<LogTone, number> = { damage: 5, heal: 4, judge: 3, skill: 2, use: 1, system: 0 }

/**
 * 精简日志：把高度相关、中间没有插入别的结算的连续条目并成一行。
 * 不丢条目：合并行文本就是原日志文本用「；」串起来，点开仍按第一条（动作起点）定位复盘。
 */
export function condenseLogEntries(entries: LogEntry[]): LogEntry[] {
    interface Group {
        entries: LogEntry[]
        subjects: Set<string>
        skillKey?: string
        rootKind: 'skill' | 'card' | 'other'
        rootCard?: string
        lastInfo: EntryInfo
    }
    const groups: Group[] = []
    for (const entry of entries) {
        const info = parseEntryInfo(entry)
        const cur = groups[groups.length - 1]
        let merge = false
        // 边界行既是独立组，也不允许后面的行并进来（回合开始后的判定等另起一组）
        if (cur && !cur.lastInfo.boundary && !info.boundary) {
            if (info.skillKey) {
                // 同一角色同一技能紧接着的下一段（强易交牌 / 可发动+发动）：并进上一组
                merge = cur.lastInfo.skillKey === info.skillKey
            } else if (info.root) {
                merge = false
            } else if (info.subjects.some((s) => cur.subjects.has(s))) {
                merge = true
            } else if (info.consequence === 'response') {
                // 没出闪 / 没出杀：只跟随能引出响应的牌或技能，不并到【桃】这类牌后面
                merge = cur.rootKind === 'skill' || (!!cur.rootCard && cur.rootKind === 'card')
            } else if (info.consequence === 'damage') {
                // 受伤 / 传导 / 失去体力：只跟随可能造成伤害的技能或用牌（或上一段已经并入过同类结算）
                merge = cur.rootKind === 'skill'
                    || (cur.rootKind === 'card' && !!cur.rootCard && !NON_DAMAGE_CARDS.has(cur.rootCard))
                    || cur.subjects.has('card:铁索连环')
                    || cur.entries.some((e) => /失去\d+点体力|受到 \d+ 点伤害/.test(e.text))
            }
        }
        if (merge && cur) {
            cur.entries.push(entry)
            for (const s of info.subjects) cur.subjects.add(s)
            cur.lastInfo = info
            continue
        }
        const rootKind: Group['rootKind'] = info.skillKey ? 'skill' : info.root ? 'card' : 'other'
        groups.push({
            entries: [entry],
            // 边界行不挂任何主题，避免被后续行误认成同段结算
            subjects: new Set(info.boundary ? [] : info.subjects),
            skillKey: info.skillKey,
            rootKind,
            rootCard: info.rootCardName,
            lastInfo: info,
        })
    }
    return groups.map((g) => {
        if (g.entries.length === 1) return g.entries[0]
        const first = g.entries[0]
        let tone: LogTone = logToneOf(first)
        let best = TONE_PRIORITY[tone]
        for (const e of g.entries.slice(1)) {
            const t = logToneOf(e)
            if (TONE_PRIORITY[t] > best) {
                best = TONE_PRIORITY[t]
                tone = t
            }
        }
        const merged: LogEntry = {
            ...first,
            text: g.entries.map((e) => e.text).join('；'),
            // 保留首条的定位信息；把合并后的色调记在 meta 之外由 LogRow 传入
        }
        ;(merged as LogEntry & { condensedTone?: LogTone }).condensedTone = tone
        return merged
    })
}

interface LogRowProps {
    entry: LogEntry
    onClick: (entry: LogEntry) => void
}

const TURN_END_RE = /^(?:【[^】]+】)+回合结束$/

export const LogRow = memo(function LogRow({ entry, onClick }: LogRowProps): ReactElement {
    // 角色回合结束：在日志里单独画一条分隔线，而不是普通日志行
    if (TURN_END_RE.test(entry.text.trim())) {
        return <div className="log-turn-sep" role="separator">{entry.text}</div>
    }
    const reviewId: string | null = logReviewId(entry)
    const body: ReactNode = highlightLogText(entry.text)
    const tone = (entry as LogEntry & { condensedTone?: LogTone }).condensedTone ?? logToneOf(entry)
    return (
        <div
            className={`log-entry log-entry-clickable log-tone-${tone}`}
            title={reviewId ?? '这条日志没有本机复盘 ID'}
            onClick={() => onClick(entry)}
        >
            {body}
        </div>
    )
})