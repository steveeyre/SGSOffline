/**
 * 技能标注：把「已经用过哪些」这类必须记在脑子里的状态，直接贴在技能标签 / 按钮上。
 *
 * 例：族荀采【点盏】每轮首次使用一种花色，光看技能名不知道本轮还剩哪些花色没触发；
 * 这里只负责把已用状态翻成短标注（visible）和完整说明（tooltip），状态字段由投影提供。
 */
import { BasicCardName, CardCategory, CardSuit, type GameStateClientView, type GeneralClientView } from 'sgsoffline-shared'
import { cardNameOf } from '../../engine/card-utils'

export interface SkillAnnotation {
    /** 挂在技能标签 / 按钮上的短标注（如「♥♣」） */
    short: string
    /** 悬停提示里的完整说明 */
    full: string
}

const SUIT_SYMBOL: Record<string, string> = {
    [CardSuit.SPADE]: '♠',
    [CardSuit.HEART]: '♥',
    [CardSuit.CLUB]: '♣',
    [CardSuit.DIAMOND]: '♦',
}
const SUIT_ORDER: string[] = [CardSuit.SPADE, CardSuit.HEART, CardSuit.CLUB, CardSuit.DIAMOND]

const CATEGORY_LABEL: Record<string, string> = {
    [CardCategory.BASIC]: '基本牌',
    [CardCategory.TRICK]: '锦囊牌',
    [CardCategory.EQUIPMENT]: '装备牌',
}
const CATEGORY_SHORT: Record<string, string> = {
    [CardCategory.BASIC]: '基',
    [CardCategory.TRICK]: '锦',
    [CardCategory.EQUIPMENT]: '装',
}
const CATEGORY_ORDER: string[] = [CardCategory.BASIC, CardCategory.TRICK, CardCategory.EQUIPMENT]

const BASIC_LABEL: Record<string, string> = {
    [BasicCardName.ATTACK]: '杀',
    [BasicCardName.FIRE_SLASH]: '火杀',
    [BasicCardName.THUNDER_SLASH]: '雷杀',
    [BasicCardName.ICE_SLASH]: '冰杀',
    [BasicCardName.DODGE]: '闪',
    [BasicCardName.PEACH]: '桃',
    [BasicCardName.WINE]: '酒',
}

const FENJIAN_FULL: Record<string, string> = {
    lt: '攻击范围小于你',
    eq: '攻击范围等于你',
    gt: '攻击范围大于你',
}
const FENJIAN_ORDER: string[] = ['lt', 'eq', 'gt']
const FENJIAN_SHORT: Record<string, string> = { lt: '＜', eq: '＝', gt: '＞' }

function sortByOrder<T extends string>(list: readonly T[], order: readonly T[]): T[] {
    return [...new Set(list)].sort((a, b) => order.indexOf(a) - order.indexOf(b))
}

function sortNumbers(list: readonly number[]): number[] {
    return [...new Set(list)].sort((a, b) => a - b)
}

function displayNames(list: readonly string[]): string[] {
    return [...new Set(list)].map((n) => cardNameOf(String(n))).filter(Boolean)
}

const DANSHOU_LABEL: Record<number, string> = {
    1: '弃置目标一张牌',
    2: '获得目标一张牌',
    3: '对目标造成1点伤害',
    4: '与目标各摸两张牌',
}

const JIANZHUAN_LABEL: Record<number, string> = {
    1: '令一名角色弃置X张牌',
    2: '摸X张牌',
    3: '重铸X张牌',
    4: '弃置X张牌',
}

const XIANGFU_LABEL: Record<number, string> = {
    1: '相思（杀）',
    2: '相逢（酒）',
    3: '相失（闪）',
    4: '相守（桃）',
}
const XIANGFU_SHORT: Record<number, string> = { 1: '杀', 2: '酒', 3: '闪', 4: '桃' }

const JIANLOU_LABEL: Record<string, string> = {
    weapon: '武器',
    armor: '防具',
    plus_horse: '+1马',
    minus_horse: '-1马',
    treasure: '宝物',
}
const JIANLOU_SHORT: Record<string, string> = {
    weapon: '武',
    armor: '防',
    plus_horse: '+1',
    minus_horse: '-1',
    treasure: '宝',
}
const JIANLOU_ORDER: string[] = ['weapon', 'armor', 'plus_horse', 'minus_horse', 'treasure']

export function skillAnnotationOf(
    skillId: string,
    general: GeneralClientView,
    _gameState?: GameStateClientView,
): SkillAnnotation | undefined {
    if (skillId === 'xuncai_zu_dianzhan') {
        const suits = sortByOrder(general.dianzhanSuits ?? [], SUIT_ORDER)
        if (suits.length === 0) return undefined
        const symbols = suits.map((s) => SUIT_SYMBOL[s] ?? '').filter(Boolean)
        return {
            short: symbols.join(''),
            full: `【点盏】本轮已使用过的花色：${symbols.join('、')}（每轮首次使用一种花色后触发）`,
        }
    }
    if (skillId === 'xunchen_zu_sankuang') {
        const cats = sortByOrder(general.sankuangCategories ?? [], CATEGORY_ORDER)
        if (cats.length === 0) return undefined
        return {
            short: cats.map((c) => CATEGORY_SHORT[c] ?? '').filter(Boolean).join('·'),
            full: `【三恇】本轮已使用过的牌的类别：${cats.map((c) => CATEGORY_LABEL[c] ?? c).join('、')}`,
        }
    }
    if (skillId === 'chentai_zu_fenjian') {
        const used = sortByOrder(general.fenjianUsed ?? [], FENJIAN_ORDER)
        if (used.length === 0) return undefined
        return {
            short: used.map((u) => FENJIAN_SHORT[u] ?? '').filter(Boolean).join('·'),
            full: `【奋剑】本阶段已使用过的比较项：${used.map((u) => FENJIAN_FULL[u] ?? u).join('、')}`,
        }
    }
    if (skillId === 'zhanghe_shan_xianzhu') {
        const cats = sortByOrder(general.xianzhuCategories ?? [], CATEGORY_ORDER)
        if (cats.length === 0) return undefined
        return {
            short: cats.map((c) => CATEGORY_SHORT[c] ?? '').filter(Boolean).join('·'),
            full: `【先著】本阶段已使用过的牌的类型：${cats.map((c) => CATEGORY_LABEL[c] ?? c).join('、')}`,
        }
    }
    if (skillId === 'zhaoyun_shan_zhendan') {
        const names = [...new Set(general.basicUsedThisRound ?? [])]
            .map((n) => BASIC_LABEL[n] ?? n)
            .filter(Boolean)
        if (names.length === 0) return undefined
        return {
            short: names.join('·'),
            full: `【镇胆】本轮已使用过的基本牌（不能再以此法转化）：${names.join('、')}`,
        }
    }
    if (skillId === 'chenqun_zu_gezhi') {
        const cats = sortByOrder(general.gezhiLockCategories ?? [], CATEGORY_ORDER)
        if (cats.length === 0) return undefined
        return {
            short: `限${cats.map((c) => CATEGORY_SHORT[c] ?? '').filter(Boolean).join('·')}`,
            full: `【革制】本回合你只能使用以下类别的牌：${cats.map((c) => CATEGORY_LABEL[c] ?? c).join('、')}`,
        }
    }
    if (skillId === 'xuyou_shicai') {
        const cats = sortByOrder(general.usedCardCategories ?? [], CATEGORY_ORDER)
        if (cats.length === 0) return undefined
        const labels = cats.map((c) => CATEGORY_LABEL[c] ?? c)
        return {
            short: cats.map((c) => CATEGORY_SHORT[c] ?? '').filter(Boolean).join('·'),
            full: `【恃才】本回合已使用过的牌的类别：${labels.join('、')}（仅当此牌类别本回合首次出现时可选发动）`,
        }
    }
    if (skillId === 'buzhi_dingpan') {
        const cats = sortByOrder(general.usedCardCategories ?? [], CATEGORY_ORDER)
        const labels = cats.map((c) => CATEGORY_LABEL[c] ?? c)
        return {
            short: `${cats.length}次`,
            full: `【定叛】本回合已使用过的牌的类别：${labels.length ? labels.join('、') : '无'}；本阶段可发动 ${cats.length} 次`,
        }
    }
    if (skillId === 'zhangrang_taoluan') {
        const suits = sortByOrder(general.taoluanSuitsThisTurn ?? [], SUIT_ORDER)
        const names = displayNames(general.taoluanNames ?? [])
        if (suits.length === 0 && names.length === 0) return undefined
        const symbols = suits.map((s) => SUIT_SYMBOL[s] ?? '').filter(Boolean)
        return {
            short: symbols.length ? symbols.join('') : `已${names.length}名`,
            full: `【滔乱】本回合已用花色：${symbols.length ? symbols.join('、') : '无'}；本局已声明牌名：${names.length ? names.join('、') : '无'}`,
        }
    }
    if (skillId === 'luyusheng_zu_shixi') {
        const records = [...(general.shixiRecords ?? [])]
            .sort((a, b) => SUIT_ORDER.indexOf(a.suit) - SUIT_ORDER.indexOf(b.suit))
        if (records.length === 0) return undefined
        const symbols = records.map((r) => SUIT_SYMBOL[r.suit] ?? '').filter(Boolean)
        return {
            short: symbols.join(''),
            full: `【拾昔】本局已记录的花色与牌名：${records.map((r) => `${SUIT_SYMBOL[r.suit] ?? r.suit}【${cardNameOf(r.name)}】`).join('、')}（每局每个花色限一次）`,
        }
    }
    if (skillId === 'chenqun_zu_mingdian') {
        const names = displayNames(general.mingdianNamesThisRound ?? [])
        if (names.length === 0) return undefined
        return {
            short: names.join('·'),
            full: `【明典】本轮已重铸过的牌名：${names.join('、')}（每轮每个牌名限一次）`,
        }
    }
    if (skillId === 'zhugejin_xing_zunjian') {
        const suits = sortByOrder(general.zunjianSuitsThisPhase ?? [], SUIT_ORDER)
        if (suits.length === 0) return undefined
        const symbols = suits.map((s) => SUIT_SYMBOL[s] ?? '').filter(Boolean)
        return {
            short: symbols.join(''),
            full: `【尊谏】本阶段已使用过的花色：${symbols.join('、')}（出牌阶段每种花色限一次）`,
        }
    }
    if (skillId === 'caoshuang_mou_jianzhuan') {
        const used = sortNumbers(general.jianzhuanUsedOptions ?? [])
        const removed = sortNumbers(general.jianzhuanRemovedOptions ?? [])
        if (used.length === 0 && removed.length === 0) return undefined
        const remaining = [1, 2, 3, 4].filter((o) => !used.includes(o) && !removed.includes(o))
        const labelOf = (o: number) => `${o}.${JIANZHUAN_LABEL[o] ?? ''}`
        return {
            short: used.length ? `已${used.join('·')}` : `删${removed.join('·')}`,
            full: `【渐专】本阶段已执行：${used.length ? used.map(labelOf).join('；') : '无'}；`
                + `已删除：${removed.length ? removed.map(labelOf).join('；') : '无'}；`
                + `剩余可选项：${remaining.length ? remaining.join('、') : '无'}`,
        }
    }
    if (skillId === 'zhuran_danshou') {
        const items = sortNumbers(general.danshouItems ?? [])
        if (items.length === 0) return undefined
        return {
            short: `已${items.join('·')}`,
            full: `【胆守】本阶段已执行过的选项：${items.map((i) => `${i}.${DANSHOU_LABEL[i] ?? ''}`).join('；')}（每项限一次）`,
        }
    }
    if (skillId === 'weiguan_zhongyun') {
        const parts: string[] = []
        const fullParts: string[] = []
        if (general.zhongyunHpUsed) {
            parts.push('体')
            fullParts.push('体力值变化项（回复体力或造成伤害）')
        }
        if (general.zhongyunHandUsed) {
            parts.push('手')
            fullParts.push('手牌数变化项（摸牌或弃置他人牌）')
        }
        if (parts.length === 0) return undefined
        return {
            short: `已${parts.join('·')}`,
            full: `【忠允】本回合已触发的项：${fullParts.join('、')}（每回合每项限一次）`,
        }
    }
    if (skillId === 'zhenji_shan_jixiang') {
        const names = displayNames(general.jixiangNamesThisTurn ?? [])
        if (names.length === 0) return undefined
        return {
            short: names.join('·'),
            full: `【济乡】本回合已使用过的牌名：${names.join('、')}（回合内每种牌名限一次）`,
        }
    }
    if (skillId === 'zhugeliang_shi_yuanlv') {
        const names = displayNames(general.yuanlvNamesThisRound ?? [])
        if (names.length === 0) return undefined
        return {
            short: names.join('·'),
            full: `【远虑】本轮已获得过的牌名：${names.join('、')}（每轮每种牌名限一次）`,
        }
    }
    if (skillId === 'zhoubuyi_shiji') {
        const names = displayNames(general.shijiNamesThisRound ?? [])
        if (names.length === 0) return undefined
        return {
            short: names.join('·'),
            full: `【十计】本轮已声明过的牌名：${names.join('、')}（每轮每种牌名限一次）`,
        }
    }
    if (skillId === 'liulanzhi_xiangfu') {
        const items = sortNumbers(general.xiangfuUsedThisTurn ?? [])
        if (items.length === 0) return undefined
        return {
            short: `已${items.map((i) => XIANGFU_SHORT[i] ?? '').filter(Boolean).join('·')}`,
            full: `【相赴】本回合已发动过的项：${items.map((i) => `${i}.${XIANGFU_LABEL[i] ?? ''}`).join('；')}（每回合每项限一次）`,
        }
    }
    if (skillId === 'wangjun_shan_jianlou') {
        const subs = sortByOrder(general.jianlouSubtypesThisTurn ?? [], JIANLOU_ORDER)
        if (subs.length === 0) return undefined
        return {
            short: `获${subs.map((s) => JIANLOU_SHORT[s] ?? '').filter(Boolean).join('·')}`,
            full: `【舰楼】本回合已获得过的装备副类别：${subs.map((s) => JIANLOU_LABEL[s] ?? s).join('、')}（每回合每个副类别限一次）`,
        }
    }
    if (skillId === 'zhangzhi_bixin') {
        const counts = general.bixinDeclaredCounts ?? {}
        const limit = (general.bixinStage ?? 0) >= 3 ? 3 : 1
        const cats = CATEGORY_ORDER.filter((c) => (counts[c] ?? 0) > 0)
        if (cats.length === 0) return undefined
        return {
            short: cats.map((c) => `${CATEGORY_SHORT[c] ?? ''}${counts[c] ?? 0}`).filter(Boolean).join('·'),
            full: `【笔心】整局已声明次数：${cats.map((c) => `${CATEGORY_LABEL[c] ?? c}${counts[c] ?? 0}次`).join('、')}（每种类别限声明${limit}次）`,
        }
    }
    return undefined
}