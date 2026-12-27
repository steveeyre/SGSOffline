/**
 * 从日志里还原「最近行动」的牌面，供中央空白区按 OL 的方式摆出来。
 *
 * 不只是「使用的牌」：弃置的牌、判定翻出的牌、展示/亮出的牌也会还原。
 * 一次动作翻/弃多张牌时（如弃牌阶段一次弃 3 张、五谷丰登展示 4 张），
 * 它们属于同一个动作，返回一条 `CenterCardPlay`，由界面渲染成一张卡片集合，
 * 而不是拆成多条「最近出牌」把更早的行动挤掉。
 *
 * 日志写入边界保留了完整的牌面文本（如「♠7【杀】」）与结构化座位信息；
 * 这里只做展示层解析，不反过来依赖引擎内部状态。找不到具体花色点数的虚拟牌
 * 仍会保留牌名，用无点数的虚拟牌面展示。
 */
import { CardCategory, CardSuit, type Card, type GeneralClientView, type LogEntry } from 'sgsoffline-shared'
import { cardIdOfDisplayName } from '../../fx/effect-clips'
import { cardNameOf } from '../../engine/card-utils'
import { getGeneralById } from '../../engine/generals'

/** 中央牌面动作大类：用牌保持原有「使用者对目标」标注；其余动作用动作名标注 */
export type CenterActionKind = 'play' | 'discard' | 'gain' | 'judge' | 'show'

export interface CenterActionCard {
    cardId: string
    cardName: string
    suit?: CardSuit
    value?: number
    category: CardCategory
    /** 实体牌：有花色点数可直接渲染完整牌面 */
    physical: boolean
}

export interface CenterCardPlay {
    id: string
    actorSeat?: number
    actorName: string
    targetSeats: number[]
    targetNames: string[]
    actionKind: CenterActionKind
    /** 使用 / 打出 / 装备 / 重铸 / 弃置 / 获得 / 判定 / 展示 */
    action: string
    skillName?: string
    /** 本次动作涉及的牌；一次动作有多个牌面时由界面合成一张卡片集合 */
    cards: CenterActionCard[]
}

const SUIT_BY_SYMBOL: Record<string, CardSuit> = {
    '♠': CardSuit.SPADE,
    '♥': CardSuit.HEART,
    '♣': CardSuit.CLUB,
    '♦': CardSuit.DIAMOND,
}

const EXTRA_DISPLAY_TO_ID: Record<string, string> = {
    毒: 'poison', 影: 'shadow',
    木牛流马: 'muniu_liuma', 玉玺: 'yuxi', 定澜夜明珠: 'dinglan_pearl',
    六龙骖驾: 'liulong_canjia', 照骨镜: 'zhaogu_mirror',
    瞒天过海: 'mantian_guohai', 调虎离山: 'diaohu_lishan', 以逸待劳: 'yiyi_dailao',
    '+1马': 'plus_horse', '-1马': 'minus_horse',
}

const BASIC_IDS = new Set([
    'attack', 'fire_slash', 'thunder_slash', 'ice_slash', 'assassinate',
    'dodge', 'peach', 'wine', 'poison', 'shadow',
])
const EQUIP_IDS = new Set([
    'crossbow', 'double_swords', 'qinggang_sword', 'ice_sword', 'zhangba_spear',
    'green_dragon', 'stone_axe', 'fangtian_halberd', 'kylin_bow', 'guding_blade',
    'zhuque_fan', 'eight_trigrams', 'nioh_shield', 'vine', 'silver_lion',
    'plus_horse', 'minus_horse', 'muniu_liuma', 'yuxi', 'dinglan_pearl',
    'liulong_canjia', 'zhaogu_mirror',
])

function resolveCardId(displayName: string): string | undefined {
    const clean = displayName.replace(/[【】\s]/g, '')
    if (!clean) return undefined
    return cardIdOfDisplayName(clean) ?? EXTRA_DISPLAY_TO_ID[clean]
}

function categoryOfCardId(id: string): CardCategory {
    if (BASIC_IDS.has(id)) return CardCategory.BASIC
    if (EQUIP_IDS.has(id)) return CardCategory.EQUIPMENT
    return CardCategory.TRICK
}

function valueOfRank(rank: string): number {
    if (rank === 'A') return 1
    if (rank === 'J') return 11
    if (rank === 'Q') return 12
    if (rank === 'K') return 13
    return Number(rank)
}

const PHYSICAL_CARD_RE = /([♠♥♣♦])(10|A|J|Q|K|[2-9])【([^】]+)】/
const PHYSICAL_CARD_GLOBAL_RE = /([♠♥♣♦])(10|A|J|Q|K|[2-9])【([^】]+)】/g

function parsePhysicalMatch(m: RegExpMatchArray | RegExpExecArray): CenterActionCard | undefined {
    const suit = SUIT_BY_SYMBOL[m[1]]
    const value = valueOfRank(m[2])
    const cardName = m[3]
    const cardId = resolveCardId(cardName)
    if (!cardId || !suit || !Number.isFinite(value)) return undefined
    return {
        cardId,
        cardName: cardId === cardName ? cardNameOf(cardId) : cardName,
        suit,
        value,
        category: categoryOfCardId(cardId),
        physical: true,
    }
}

/** 取文本里的全部实体牌面（按出现顺序，去重同花色点数同名） */
function physicalCardsIn(text: string): CenterActionCard[] {
    const cards: CenterActionCard[] = []
    const seen = new Set<string>()
    for (const m of text.matchAll(PHYSICAL_CARD_GLOBAL_RE)) {
        const card = parsePhysicalMatch(m)
        if (!card) continue
        const key = `${card.suit}-${card.value}-${card.cardId}`
        if (seen.has(key)) continue
        seen.add(key)
        cards.push(card)
    }
    return cards
}

function virtualCardOf(name: string): CenterActionCard | undefined {
    const cardId = resolveCardId(name)
    if (!cardId) return undefined
    return {
        cardId,
        cardName: name,
        category: categoryOfCardId(cardId),
        physical: false,
    }
}

function parsePlayedCard(text: string): CenterActionCard | undefined {
    // 优先取动作词正后方的牌面：避免把「弃置/转化来源/目标区域」里的另一张牌当成今回打出的牌
    const direct = /(?:使用了?|出了|打出了?|装备了|重铸了|视为使用|放置了?)\s*([♠♥♣♦](?:10|A|J|Q|K|[2-9])【[^】]+】)/.exec(text)
    if (direct) {
        const m = PHYSICAL_CARD_RE.exec(direct[1])
        if (m) {
            const card = parsePhysicalMatch(m)
            if (card) return card
        }
    }
    const actionPos = text.search(/(?:使用了?|出了|打出了?|装备了?|重铸了?|视为使用|放置了?|当【[^】]+】使用)/)
    if (actionPos >= 0) {
        const after = physicalCardsIn(text.slice(actionPos))
        if (after.length > 0) return after[0]
    }
    const firstPhysical = PHYSICAL_CARD_RE.exec(text)
    if (firstPhysical) {
        const card = parsePhysicalMatch(firstPhysical)
        if (card) return card
    }
    // 虚拟牌 / 无花色点数：从动作词后的【牌名】取一张已知牌
    const virtual = /(?:视为使用|使用了?|出了|打出了?|装备了|重铸了|放置了?)\s*【([^】]+)】/.exec(text)
    if (virtual) return virtualCardOf(virtual[1])
    // 兜底：全文里找第一个能识别为牌的【…】（跳过角色名与技能名）
    for (const m of text.matchAll(/【([^】]+)】/g)) {
        const card = virtualCardOf(m[1])
        if (card) return card
    }
    return undefined
}

function generalName(general: GeneralClientView | undefined): string {
    if (!general) return ''
    return getGeneralById(general.generalId)?.name ?? general.generalId
}

function seatOfName(name: string, generals: GeneralClientView[]): number {
    return generals.findIndex((g) => generalName(g) === name)
}

function seatsInText(text: string | undefined, generals: GeneralClientView[]): number[] {
    if (!text) return []
    const seats: number[] = []
    for (const m of text.matchAll(/【([^】]+)】/g)) {
        const seat = seatOfName(m[1], generals)
        if (seat >= 0 && !seats.includes(seat)) seats.push(seat)
    }
    return seats
}

function actionOf(text: string): string {
    const as = /当(【[^】]+】)(使用|打出)/.exec(text)
    if (as) return `当${as[1]}${as[2]}`
    if (text.includes('视为使用')) return '视为使用'
    if (/装备了?/.test(text)) return '装备'
    if (/重铸/.test(text)) return '重铸'
    if (/放置了?/.test(text)) return '放置'
    if (/打出了?|出了/.test(text)) return '打出'
    return '使用'
}

/** 询问 / 选择 / 规则描述类文本不是已经发生过的动作，不进中央回放 */
const PROMPT_TEXT_RE = /可发动|可弃置|是否|能否|请选择|选择弃置|选择要弃置|须弃置|否则|没有可弃置|无牌可弃|不能弃置|？|\?/

function isCardPlayText(text: string): boolean {
    if (/可发动|是否发动|成功防御|没有出|未打出|未使用|不能使用|不能打出|弃置|判定|展示|亮出/.test(text)) return false
    return /(?:使用了?|出了|打出了?|装备了?|重铸了?|视为使用|放置了?|当【[^】]+】(?:使用|打出))/.test(text)
}

function targetSeatsOf(text: string, metaTargets: number[], generals: GeneralClientView[]): number[] {
    if (metaTargets.length > 0) return metaTargets
    // 常见日志：对【A】、【B】使用/使用了…、对【A】使用…对【B】使用…
    const afterDui: string[] = []
    for (const m of text.matchAll(/对((?:【[^】]+】[、，,]?)+)/g)) afterDui.push(m[1])
    for (const part of afterDui) {
        const seats = seatsInText(part, generals)
        if (seats.length > 0) return seats
    }
    // 兜底：日志尾部的「目标：A、B」或「使用…：A、B」
    const tail = /[：:]\s*([^。；;]+)$/.exec(text)?.[1]
    if (tail) {
        const tokens = tail.trim().split(/[、，,\s]+/).filter(Boolean)
        const seats = tokens.map((token) => seatOfName(token.replace(/[【】]/g, ''), generals))
        if (tokens.length > 0 && seats.every((seat) => seat >= 0)) return seats as number[]
    }
    return []
}

function actorSeatOf(entry: LogEntry, text: string, generals: GeneralClientView[]): number | undefined {
    const metaSeat = entry.meta?.actorSeat
    if (metaSeat !== undefined && metaSeat >= 0 && metaSeat < generals.length) return metaSeat
    const first = /^【([^】]+)】/.exec(text)?.[1]
    if (!first) return undefined
    const seat = seatOfName(first, generals)
    return seat >= 0 ? seat : undefined
}

/** 判定来源：延时锦囊 / 技能名（「乐不思蜀」「洛神」「闪电」…），用于提示与动作文字 */
function judgeSourceOf(text: string, judgeAt: number): string | undefined {
    const head = text.slice(0, judgeAt)
    const actor = /^【([^】]+)】/.exec(text)?.[1]
    const marks = [...head.matchAll(/【([^】]+)】/g)].map((m) => m[1])
    const sources = marks.filter((name, idx) => !(idx === 0 && name === actor))
    if (sources.length > 0) return sources[sources.length - 1]
    return head.replace(/^【[^】]+】/, '').replace(/[♠♥♣♦](?:10|A|J|Q|K|[2-9])/g, '').replace(/的/g, '').trim() || undefined
}

interface ClassifiedAction {
    actionKind: CenterActionKind
    action: string
    cards: CenterActionCard[]
    /** 动作词在日志里的位置：目标座位从动作词之后找，避免把技能/来源里的角色当成目标 */
    actionIndex: number
}

/** 动作词之后出现的牌面：优先实体牌（带花色点数），没有再用已知牌名的虚拟牌面兜底 */
function cardsAfterAction(text: string, actionIndex: number): CenterActionCard[] {
    const after = text.slice(actionIndex)
    const physical = physicalCardsIn(after)
    if (physical.length > 0) return physical
    const virtualCards: CenterActionCard[] = []
    for (const m of after.matchAll(/【([^】]+)】/g)) {
        const card = virtualCardOf(m[1])
        if (card) virtualCards.push(card)
    }
    return virtualCards
}

function classifyCardAction(text: string): ClassifiedAction | null {
    if (PROMPT_TEXT_RE.test(text)) return null

    // 1) 判定牌：只取「判定」之后的判定结果牌（前面那张是延时锦囊/判定来源）
    const judge = /判定\s*(?:[：:]|[♠♥♣♦])/.exec(text)
    if (judge) {
        const afterJudge = text.slice(judge.index + '判定'.length)
        const cards = physicalCardsIn(afterJudge).slice(0, 1)
        if (cards.length > 0) {
            const source = judgeSourceOf(text, judge.index)
            return {
                actionKind: 'judge',
                action: source ? `判定【${source}】` : '判定',
                cards,
                actionIndex: judge.index,
            }
        }
    }

    // 2) 弃置：一次弃多张时整条日志就是一组牌面，合成一张卡片集合；
    //    也覆盖【过河拆桥】等结算日志的「弃了【目标】的手牌♠9【闪】」，
    //    让被拆掉的牌本身也作为牌面进入最近行动。
    const discardAt = text.search(/弃置|弃牌|弃了/)
    if (discardAt >= 0) {
        const cards = cardsAfterAction(text, discardAt)
        if (cards.length > 0) {
            return {
                actionKind: 'discard',
                action: '弃置',
                cards,
                actionIndex: discardAt,
            }
        }
    }

    // 2.5) 重铸：一次重铸多张时与弃置一样合成一张卡片集合（如族荀采【点盏】重铸同花色手牌）
    const recastAt = text.search(/重铸/)
    if (recastAt >= 0) {
        const cards = cardsAfterAction(text, recastAt)
        if (cards.length > 0) {
            return {
                actionKind: 'play',
                action: '重铸',
                cards,
                actionIndex: recastAt,
            }
        }
    }

    // 3) 获得：强易 / 顺手牵羊 / 突袭等把他人牌拿走的结算日志同样带上具体牌面
    //    （「获得【郭嘉】的♥3【桃】」「从【郭嘉】处拿了一张手牌♠7【杀】」）。
    const gain = /获得|拿到|拿了|拿走|拿取/.exec(text)
    if (gain) {
        const cards = cardsAfterAction(text, gain.index)
        if (cards.length > 0) {
            return {
                actionKind: 'gain',
                action: '获得',
                cards,
                actionIndex: gain.index,
            }
        }
    }

    // 4) 展示 / 亮出：五谷丰登、亮牌等动作同样把牌面放进中央回放
    const show = /展示了?|亮出了?/.exec(text)
    if (show) {
        const cards = cardsAfterAction(text, show.index)
        if (cards.length > 0) {
            return {
                actionKind: 'show',
                action: '展示',
                cards,
                actionIndex: show.index,
            }
        }
    }

    // 5) 用牌 / 打出 / 装备 / 重铸 / 视为使用 / 放置
    if (isCardPlayText(text)) {
        const card = parsePlayedCard(text)
        if (card) {
            return {
                actionKind: 'play',
                action: actionOf(text),
                cards: [card],
                actionIndex: 0,
            }
        }
    }
    return null
}

/** 取最近若干条牌面动作（旧→新），最新的在行尾；一次弃多张 / 展示多张仍算一条 */
export function recentCardPlaysFromLog(
    log: LogEntry[],
    generals: GeneralClientView[],
    limit = 4,
): CenterCardPlay[] {
    const out: CenterCardPlay[] = []
    for (let i = log.length - 1; i >= 0 && out.length < limit; i--) {
        const entry = log[i]
        const text = entry.text
        if (!text) continue
        const classified = classifyCardAction(text)
        if (!classified) continue
        const actorSeat = actorSeatOf(entry, text, generals)
        const fallbackActorName = /^【([^】]+)】/.exec(text)?.[1]
        const actorName = actorSeat !== undefined
            ? generalName(generals[actorSeat])
            : (fallbackActorName ?? '')
        if (!actorName) continue

        let targetSeats: number[] = []
        if (classified.actionKind === 'play') {
            targetSeats = targetSeatsOf(text, entry.meta?.targetSeats ?? [], generals)
        } else if (classified.actionKind !== 'judge') {
            // 弃置 / 获得 / 展示他人区域的牌：优先从动作词之后找目标；
            // 顺手牵羊写作「从【郭嘉】处拿…」，目标在动作词之前，回退到整条日志
            // 并排除动作者自己（强易等技能日志里「发动【强易】」也不会被当成人名）。
            const afterAction = text.slice(classified.actionIndex + 2)
            let seats = seatsInText(afterAction, generals).filter((seat) => seat !== actorSeat)
            if (seats.length === 0) {
                seats = seatsInText(text, generals).filter((seat) => seat !== actorSeat)
            }
            targetSeats = seats
            if (targetSeats.length === 0 && (entry.meta?.targetSeats?.length ?? 0) > 0) {
                targetSeats = entry.meta!.targetSeats!.filter((seat) => seat !== actorSeat)
            }
        }
        const targetPairs = targetSeats
            .map((seat) => ({ seat, name: generalName(generals[seat]) }))
            .filter((pair) => !!pair.name)
        targetSeats = targetPairs.map((pair) => pair.seat)
        const targetNames = targetPairs.map((pair) => pair.name)

        const item: CenterCardPlay = {
            id: `cp-${entry.seq ?? i}`,
            actorSeat,
            actorName,
            targetSeats,
            targetNames,
            actionKind: classified.actionKind,
            action: classified.action,
            skillName: /发动【([^】]+)】/.exec(text)?.[1],
            cards: classified.cards,
        }

        // 同一条出牌的「技能视为使用」与「实际使用」相邻日志只保留最新一条牌面
        const nextNewer = out[out.length - 1]
        const first = item.cards[0]
        const nextFirst = nextNewer?.cards[0]
        if (item.actionKind === 'play' && nextNewer?.actionKind === 'play'
            && nextNewer.actorSeat === item.actorSeat && nextFirst?.cardId === first?.cardId
            && nextNewer.targetSeats.join(',') === item.targetSeats.join(',')) {
            continue
        }
        out.push(item)
    }
    return out.reverse()
}

/** 把解析出来的实体牌转成 PlayingCard 需要的 Card 形状 */
export function toDisplayCard(play: CenterCardPlay, index: number): Card {
    const card = play.cards[0]
    return {
        id: `center-${play.id}-${index}`,
        name: (card?.cardId ?? 'attack') as Card['name'],
        category: card?.category ?? CardCategory.BASIC,
        suit: card?.suit ?? CardSuit.NONE,
        value: card?.value ?? 0,
    }
}

/** 卡片集合里的一张小牌面转成可渲染的数据（不依赖 Card 实体） */
export function toActionCardDisplay(play: CenterCardPlay, card: CenterActionCard, index: number): Card {
    return {
        id: `center-${play.id}-${index}`,
        name: card.cardId as Card['name'],
        category: card.category,
        suit: card.suit ?? CardSuit.NONE,
        value: card.value ?? 0,
    }
}