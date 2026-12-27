import type { FxPhase, GameState, GeneralInstance, LogMeta } from 'sgsoffline-shared'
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

/** 判定翻牌日志 → 「最近行动」的判定事件（只认纯翻牌行，避免同一次判定被结果行重复记录） */
export function parseJudgeLogFx(state: GameState, text: string): {
    actorSeat?: number
    judgeName?: string
    judgeCardName?: string
} | null {
    const face = '([♠♥♣♦])\\s*(10|[AKQJ]|[2-9])(?:【([^】]+)】)?'
    // 「【A】的♠6【乐不思蜀】判定：♠7【杀】」/「【A】的【铁骑】判定：♠7【杀】」
    const byCard = new RegExp(
        `^【([^】]+)】的(?:[♠♥♣♦]\\s*(?:10|[AKQJ]|[2-9]))?【([^】]+)】判定[：:]\\s*${face}(?:（[红黑]色）)?$`,
    ).exec(text)
    if (byCard) {
        // 延时锦囊的翻牌与生效/解除由 resolveJudge 合并成一条「判定结果」事件，
        // 这里不再另发一条纯翻牌事件。
        if (['乐不思蜀', '兵粮寸断', '闪电'].includes(byCard[2])) return null
        const seat = seatByName(state, byCard[1])
        const [, , , suit, value, cardName] = byCard
        return {
            actorSeat: seat,
            judgeName: byCard[2],
            judgeCardName: `${suit}${value}${cardName ? `【${cardName}】` : ''}`,
        }
    }
    // 「【A】【洛神】判定：♠7【杀】」等技能自己的纯翻牌日志
    const bySkill = new RegExp(
        `^【([^】]+)】【([^】]+)】判定[：:]\\s*${face}(?:（[红黑]色）)?$`,
    ).exec(text)
    if (bySkill) {
        const seat = seatByName(state, bySkill[1])
        const [, , , suit, value, cardName] = bySkill
        return {
            actorSeat: seat,
            judgeName: bySkill[2],
            judgeCardName: `${suit}${value}${cardName ? `【${cardName}】` : ''}`,
        }
    }
    return null
}

const PHASE_LABELS: Record<string, FxPhase> = {
    判定: 'judge',
    摸牌: 'draw',
    出牌: 'action',
    弃牌: 'discard',
}

/** 实际跳过阶段的日志 → 阶段事件；询问文案（可发动 / 选择跳过 / 将来时）不记录 */
export function parsePhaseSkipLog(state: GameState, text: string): {
    actorSeat?: number
    phases: FxPhase[]
    reason?: string
} | null {
    if (text.includes('可发动') || text.includes('选择跳过') || text.includes('？') || text.includes('?')) return null
    if (text.includes('跳过本回合下')) return null
    // 乐不思蜀 / 兵粮寸断的生效已由判定事件完整记录，避免重复一行「跳过阶段」
    if (/乐不思蜀生效|兵粮寸断生效/.test(text)) return null
    if (/跳过(?:本|整个|此|该|其)?回合/.test(text)) {
        const seat = seatByName(state, /^【([^】]+)】/.exec(text)?.[1])
        return seat === undefined ? null : { actorSeat: seat, phases: ['turn'] }
    }
    const skipClause = /跳过([^。；]*阶段)/.exec(text)?.[1]
    if (!skipClause) return null
    const matched = [...skipClause.matchAll(/(判定|摸牌|出牌|弃牌)(?=阶段|和|、|及|与)/g)].map(m => PHASE_LABELS[m[1]])
    if (matched.length === 0) return null
    const seatName = /^【([^】]+)】/.exec(text)?.[1]
    const actorSeat = seatByName(state, seatName)
    if (actorSeat === undefined) return null
    const phases = [...new Set(matched)]
    // 原因：角色名之后出现的技能/来源名（「【神速】」「因【祸首】」「的【星卜】」）
    const skipAt = text.indexOf('跳过')
    const headText = skipAt >= 0 ? text.slice(0, skipAt) : text
    // 原因：只认角色名之后带「发动/因/的」的技能来源，或紧贴角色名的「】【技能】」；
    // 避免把「令【B】跳过出牌阶段」的被令者误认成原因。
    const reasonFromMark = [...headText.matchAll(/(?:发动|因|的)【([^】]+)】/g)].map(m => m[1]).at(-1)
    const directBracket = /^【[^】]+】【([^】]+)】/.exec(headText)?.[1]
    const reason = reasonFromMark ?? directBracket
    return { actorSeat, phases, ...(reason ? { reason } : {}) }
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
