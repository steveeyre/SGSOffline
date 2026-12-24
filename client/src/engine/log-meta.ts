import type { GameState, GeneralInstance, LogMeta } from 'sgsoffline-shared'
import { getGeneralById, getSkillDefById } from './generals'

/**
 * 日志写入边界的结构化适配层。
 *
 * 引擎内部仍有大量手写的 display 文案（“【甲】发动【乙】……”），
 * 这里把它们一次性转成 LogMeta：界面动效、复盘标记与赛后统计只读结构化字段，
 * 新增文案或改文案不会让别处悄悄失效。
 */

const KEY_TRICKS = ['桃园结义', '五谷丰登', '万箭齐发', '南蛮入侵', '决斗', '借刀杀人', '铁索连环', '无懈可击', '火攻']

function seatByName(state: GameState, name: string | undefined): number | undefined {
    if (!name) return undefined
    const seat = state.generals.findIndex((g) => (getGeneralById(g.generalId)?.name ?? g.generalId) === name)
    return seat >= 0 ? seat : undefined
}

function seatsIn(state: GameState, text: string | undefined): number[] {
    if (!text) return []
    const seats: number[] = []
    for (const m of text.matchAll(/【(.+?)】/g)) {
        const seat = seatByName(state, m[1])
        if (seat !== undefined && !seats.includes(seat)) seats.push(seat)
    }
    return seats
}

/** 卡面文本：去掉书名号，只取第一段（花色点数 + 牌名） */
function cardLabel(raw: string): string {
    return raw.replace(/[【】]/g, '').split('，')[0].replace(/^发动【[^】]*】/, '').trim()
}

/** 一条日志上的复盘关键事件标签（与具体展示文案解耦的语义标记） */
function flagsOf(text: string): string[] {
    const flags: string[] = []
    if (/阵亡|死亡/.test(text)) flags.push('death')
    if (/濒死|求桃/.test(text)) flags.push('dying')
    if (/主帅/.test(text) && /受到|濒死|阵亡/.test(text)) flags.push('commander_hit')
    if (text.includes('无懈可击')) flags.push('negate')
    for (const trick of KEY_TRICKS) {
        if (text.includes(trick)) {
            flags.push(`trick:${trick}`)
            break
        }
    }
    if (text.includes('觉醒')) flags.push('awaken')
    if (text.includes('限定技')) flags.push('limited_skill')
    if (text.includes('判定')) flags.push('judge')
    if (text.includes('闪电')) flags.push('lightning')
    for (const m of text.matchAll(/摸[了得]?\s*(\d+)\s*张/g)) {
        if (Number(m[1]) >= 3) {
            flags.push('big_draw')
            break
        }
    }
    return flags
}

/** 该角色是否拥有名为 name 的技能（含觉醒/奇技等额外获得的技能） */
function ownsSkillNamed(general: GeneralInstance, name: string): boolean {
    const def = getGeneralById(general.generalId)
    if (def?.skills.some((s) => s.name === name)) return true
    for (const id of general.acquiredSkills ?? []) {
        if ((getSkillDefById(id)?.name ?? id) === name) return true
    }
    return false
}

export function inferLogMeta(state: GameState, text: string): LogMeta | undefined {
    const meta: LogMeta = {}
    const flags = flagsOf(text)
    if (flags.length > 0) meta.flags = flags

    // 技能发动（含转化技）：先取技能名与发动者，供赛后统计使用
    const skill = /^【([^】]+)】(对(?:【[^】]+】[、，]?)+)?发动【([^】]+)】/.exec(text)
    if (skill) {
        meta.actorSeat = seatByName(state, skill[1])
        meta.skillName = skill[3]
        if (skill[2]) meta.targetSeats = seatsIn(state, skill[2])
        // 技能转化出的牌名（如「发动【奇策】，视为使用【顺手牵羊】」）
        const conv = /发动【[^】]+】[，,]?(?:视为使用|转化)(?:【([^】]+)】)/.exec(text)
        if (conv) meta.transformCardName = conv[1]
    } else {
        // 结算明细“【角色】【技能】…”：只认角色自己拥有的技能名，
        // 避免把牌名、装备名或他人技能的效果日志算成发动
        const detail = /^【([^】]+)】【([^】]+)】/.exec(text)
        if (detail) {
            const seat = seatByName(state, detail[1])
            const owner = seat !== undefined ? state.generals[seat] : undefined
            if (owner && ownsSkillNamed(owner, detail[2])) {
                meta.actorSeat = seat
                meta.skillName = detail[2]
                meta.skillDetail = true
            }
        }
    }

    // 「最近行动」的技能卡要能看出目标：文案里「发动【技能】」之后点到的其他角色
    // （如「发动【强易】，获得【某某】的手牌」「令【某某】摸一张牌」）都算作目标。
    if (meta.skillName && !meta.skillDetail) {
        const seat = meta.actorSeat
        if (seat !== undefined && (meta.targetSeats?.length ?? 0) === 0) {
            const skillMark = `发动【${meta.skillName}】`
            const at = text.indexOf(skillMark)
            if (at >= 0) {
                const rest = seatsIn(state, text.slice(at + skillMark.length)).filter((s) => s !== seat)
                if (rest.length > 0) meta.targetSeats = rest
            }
        }
    }

    // 觉醒技：日志形如「【角色】发动【技能】觉醒！」，带上技能名供界面播放觉醒动画
    if (flags.includes('awaken') && !meta.visual) {
        const awaken = /^【([^】]+)】(?:发动)?(?:【([^】]+)】)?/.exec(text)
        if (awaken) {
            meta.visual = 'skill'
            meta.actorSeat = meta.actorSeat ?? seatByName(state, awaken[1])
            if (awaken[2]) meta.skillName = meta.skillName ?? awaken[2]
        }
    }

    // 动效：只覆盖界面此前就会根据日志播放的几类，保持观感不变
    const targeted = /^【(.+?)】对(.+?)使用了?(.+)$/.exec(text)
    if (targeted) {
        meta.visual = 'use'
        meta.actorSeat = seatByName(state, targeted[1])
        meta.targetSeats = seatsIn(state, targeted[2])
        meta.cardName = cardLabel(targeted[3])
    } else if (!meta.visual) {
        const skillCast = /^【(.+?)】发动【(.+?)】，.*?对(.+?)使用/.exec(text)
        if (skillCast) {
            meta.visual = 'skill'
            meta.actorSeat = seatByName(state, skillCast[1])
            meta.skillName = meta.skillName ?? skillCast[2]
            if ((meta.targetSeats?.length ?? 0) === 0) meta.targetSeats = seatsIn(state, skillCast[3])
        } else {
            const selfUse = /^【(.+?)】(使用|装备|饮)(?:了)?(.+)$/.exec(text)
            if (selfUse) {
                meta.visual = 'use'
                meta.actorSeat = seatByName(state, selfUse[1])
                meta.targetSeats = []
                meta.cardName = cardLabel(selfUse[3])
            } else {
                const hit = /^【(.+?)】受到 (\d+) 点/.exec(text)
                if (hit) {
                    meta.visual = 'damage'
                    meta.targetSeats = seatsIn(state, `【${hit[1]}】`)
                }
            }
        }
    }

    return Object.keys(meta).length > 0 ? meta : undefined
}
