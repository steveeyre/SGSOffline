/**
 * 右侧「最近行动」的事件行：直接读完整日志，保留牌面花色点数、目标角色与技能效果等
 * 关键细节，不再只展示 fx 事件里的简化摘要。过滤询问/规则文案，控制条数上限，
 * 避免变成第二个原始日志页；牌面/角色在界面层再做高亮与点击定位。
 */
import type { Faction, GeneralClientView, LogEntry } from 'sgsoffline-shared'
import { GENERALS } from '../../engine/generals'

const GENERAL_NAMES: Record<string, string> = Object.fromEntries(GENERALS.map((def) => [def.id, def.name]))

const FEED_NOISE_RE = /可发动|是否|能否|请选择|请弃置|请交给|选择要|选择一|？|\?|不能使用|不能打出|无法使用|未使用|未打出|没有出|无牌可|没有可/
const TURN_END_ONLY_RE = /^(?:的)?回合结束[。]?$/

export interface ActionLogRow {
    id: string
    kind: string
    actorSeat?: number
    targetSeats: number[]
    actorName: string
    body: string
    isMine: boolean
    turnEnd?: boolean
}

export function generalNameOfSeat(seat: number, generals: GeneralClientView[]): string {
    const g = generals[seat]
    if (!g) return ''
    return GENERAL_NAMES[g.generalId] ?? g.generalId
}

function feedToneOf(text: string, visual?: string, flags?: string[]): string {
    if (flags?.includes('death') || /阵亡/.test(text)) return 'death'
    if (flags?.includes('awaken') || /觉醒[！!：:]/.test(text)) return 'awaken'
    if (/判定/.test(text)) return 'judge'
    if (/造成.*伤害|受到.*伤害/.test(text)) return 'damage'
    if (/回复.*体力|回复至/.test(text)) return 'heal'
    if (/失去.*体力/.test(text)) return 'lose_hp'
    if (/跳过.*阶段/.test(text)) return 'phase_skip'
    if (/翻面|横置|重置/.test(text)) return 'status'
    if (/拼点/.test(text)) return 'pindian'
    if (/濒死/.test(text)) return 'dying'
    if (/抵消|无效/.test(text)) return 'nullify'
    if (visual === 'skill' || /发动【/.test(text)) return 'skill'
    if (/打出/.test(text)) return 'respond'
    if (/弃置|弃了|弃牌/.test(text)) return 'discard'
    if (/获得|拿到|拿了|拿走|拿取|得到/.test(text)) return 'gain'
    if (visual === 'use' || /使用了?|装备了?|重铸/.test(text)) return 'use'
    return 'info'
}

export function recentActionRowsFromLog(
    log: LogEntry[] | undefined,
    generals: GeneralClientView[],
    myFaction: Faction | null | undefined,
    limit = 80,
): ActionLogRow[] {
    const names = generals.map((_, i) => generalNameOfSeat(i, generals))
    const rows: ActionLogRow[] = []
    const list = log ?? []
    // 最新在上：从日志尾部倒序扫描，凑满 limit 条即停
    for (let i = list.length - 1; i >= 0 && rows.length < limit; i--) {
        const entry = list[i]
        const text = entry.text?.trim()
        if (!text || FEED_NOISE_RE.test(text)) continue
        let actorSeat = entry.meta?.actorSeat
        if (actorSeat === undefined || actorSeat < 0 || actorSeat >= generals.length) {
            const lead = /^【([^】]+)】/.exec(text)?.[1]
            const found = lead ? names.findIndex((name) => name === lead) : -1
            actorSeat = found >= 0 ? found : undefined
        }
        if (actorSeat === undefined) continue
        const actor = names[actorSeat]
        if (!actor) continue
        const actorTag = `【${actor}】`
        const body = (text.startsWith(actorTag) ? text.slice(actorTag.length) : text)
            .replace(/^[：:]\s*/, '')
        if (!body) continue
        const targetSet = new Set<number>()
        for (const seat of entry.meta?.targetSeats ?? []) {
            if (seat >= 0 && seat < generals.length && seat !== actorSeat) targetSet.add(seat)
        }
        for (let seat = 0; seat < names.length; seat++) {
            const name = names[seat]
            if (seat !== actorSeat && name && text.includes(`【${name}】`)) targetSet.add(seat)
        }
        const targetSeats = [...targetSet]
        const mine = !!myFaction && (generals[actorSeat]?.faction === myFaction
            || targetSeats.some((seat) => generals[seat]?.faction === myFaction))
        const turnEnd = TURN_END_ONLY_RE.test(body)
        rows.push({
            id: `feed-${entry.seq ?? i}`,
            kind: turnEnd ? 'turn_end' : feedToneOf(text, entry.meta?.visual, entry.meta?.flags),
            actorSeat,
            targetSeats,
            actorName: actor,
            body,
            isMine: mine,
            turnEnd,
        })
    }
    return rows
}