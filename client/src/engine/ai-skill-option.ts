/**
 * 技能选项（询问里的 action 选择）的评分与兜底。
 *
 * 依赖方向单向：本模块不 import local-ai。引擎判定与评分函数
 * （isSlash / isDodge / isPeach / isRedCard / isEnemy / equippedCards /
 * equipCardValue）以及虚拟杀目标枚举 virtualSlashTargetIndices 由
 * initAiSkillOption 注入；trace 写入走 noteSkillTrace 回调，
 * 避免把 local-ai 的模块级可变状态搬出来。
 */
import {
    BasicCardName,
    Card,
    CardCategory,
    CardSuit,
    EquipmentCardName,
    EquipSlot,
    Faction,
    GameState,
    GeneralInstance,
    TrickCardName,
} from 'sgsoffline-shared'
import { decideUnregisteredSkill } from './ai-skill'
import { controlsGeneral, getAttackRange, getHandLimit } from './game-state'
import { getGeneralById } from './generals'
import { isBlackCard, isDodgeCard, isSlashCard, isSlashName } from './card-utils'
import { isWeak } from './ai-policy'
import { keepValue, staticKeepValue } from './ai-keep-context'
import { guessHand } from './ai-memory'
import { kingdomOf } from './game-actions/base'
import { generalHasSkillMaybe as knowsSkill } from './skill-state'
import { pickAnranMode, pickBanghuaiChoice, pickBolongChoice, pickDanshouChoice, pickDinganFollowUpChoice, pickFuningPlan, pickFushenMode, pickFuxunPlan, pickGaobianChoice, pickLieshiChoice } from './general-playbook'
import { fanceScores } from './ai-quote-rules'
import { fanceCandleFieldCard } from './game-actions/changxi-skills'
import { damageBackfire } from './ai-synergy'
import { beginDecision, endDecision } from './ai-audit'
import type { CandidateRecord } from './ai-audit'
import type { GeneralView } from './ai-respond-helpers'
import { deckTopGoesToFriend } from './ai-respond-helpers'

/** 临时获得/借用技能时的通用强度表（相谶、博览等共用；与具体武将无关） */
const BORROWED_SKILL_UTILITY: Record<string, number> = {
    sunquan_zhiheng: 95, zhangliao_tuxi: 92, liubei_rende: 90,
    ganning_qixi: 88, xunyu_quhu: 85, caorui_mingjian: 82,
    zhouyu_fanjian: 80, taishici_tianyi: 78, jiangwei_tiaoxin: 76,
    simayi_fankui: 74, guanyu_wusheng: 74, zhaoyun_longdan: 76,
    guojia_yiji: 72, xiahouyuan_ganglie: 70, sunshangxiang_xiaoji: 70,
    huangyueying_jizhi: 70, huanggai_kurou: 68, lvmeng_keji: 68,
    zhugeliang_guanxing: 66, machao_tieji: 62,
}
/** 需要主动消耗手牌才能产生收益的技能：手牌为空时大幅降权 */
const BORROWED_SKILL_NEEDS_HAND = new Set([
    'sunquan_zhiheng', 'liubei_rende', 'ganning_qixi', 'xunyu_quhu',
    'zhouyu_fanjian', 'taishici_tianyi', 'jiangwei_tiaoxin', 'guanyu_wusheng',
])

function borrowedSkillUtility(skillId: string, hasHand: boolean): number {
    const base = BORROWED_SKILL_UTILITY[skillId] ?? 40
    return !hasHand && BORROWED_SKILL_NEEDS_HAND.has(skillId) ? base - 35 : base
}

/** 与 local-ai 的 SkillTrace 结构一致（只写不读，无需共享类型） */
export interface SkillTraceLike {
    skillId: string
    options: string[]
    chosen: string
    hasOptions: boolean
}

export interface AiSkillOptionDeps {
    equipCardValue: (card: Card) => number
    equippedCards: (g: GeneralView | undefined) => Card[]
    isDodge: (card: Card) => boolean
    isEnemy: (state: GameState, g: { faction: Faction }, playerId: string) => boolean
    isPeach: (card: Card) => boolean
    isRedCard: (card: Card) => boolean
    isSlash: (card: Card) => boolean
    virtualSlashTargetIndices: (state: GameState, general: GeneralInstance) => number[]
    noteSkillTrace: (trace: SkillTraceLike) => void
}

let equipCardValue: AiSkillOptionDeps['equipCardValue']
let equippedCards: AiSkillOptionDeps['equippedCards']
let isDodge: AiSkillOptionDeps['isDodge']
let isEnemy: AiSkillOptionDeps['isEnemy']
let isPeach: AiSkillOptionDeps['isPeach']
let isRedCard: AiSkillOptionDeps['isRedCard']
let isSlash: AiSkillOptionDeps['isSlash']
let virtualSlashTargetIndices: AiSkillOptionDeps['virtualSlashTargetIndices']
let noteSkillTrace: AiSkillOptionDeps['noteSkillTrace']

export function initAiSkillOption(deps: AiSkillOptionDeps): void {
    equipCardValue = deps.equipCardValue
    equippedCards = deps.equippedCards
    isDodge = deps.isDodge
    isEnemy = deps.isEnemy
    isPeach = deps.isPeach
    isRedCard = deps.isRedCard
    isSlash = deps.isSlash
    virtualSlashTargetIndices = deps.virtualSlashTargetIndices
    noteSkillTrace = deps.noteSkillTrace
}

/** 由计算型分支回填的候选明细：选项顺序与标签由引擎给出，评分明细只有分支自己知道 */
let pendingSkillCandidates: CandidateRecord[] | null = null

export function pickSkillOption(
    state: GameState,
    self: GeneralView | undefined,
    playerId: string,
    skillId: string,
    options: { action: string; label: string }[],
    ctx: Record<string, any>,
): string {
    pendingSkillCandidates = null
    const chosen = pickSkillOptionRaw(state, self, playerId, skillId, options, ctx)
    const candidates = pendingSkillCandidates ?? options.map((option) => ({ ruleId: option.action }))
    pendingSkillCandidates = null
    // 走 pickSkillOption 的询问天然自带引擎选项表，故 hasOptions 恒为 true；
    // 为 false 的那一类只出现在 respondSkillActivateConfirm 的默认路径上。
    noteSkillTrace({ skillId, options: options.map((o) => o.action), chosen, hasOptions: true })
    const dc = beginDecision(state, playerId, 'skill')
    endDecision(dc, 'skill', `skill:${skillId}:${chosen}`, candidates, { skillId })
    return chosen
}

/**
 * 技能选项的兜底：能放弃就放弃。
 *
 * 选项顺序由引擎侧给出，AI 无从预知，旧实现直接取第一个 —— 遇到「把牌交给对手」
 * 「替敌方目标发动」这类排在第一位的选项就会主动送收益。放弃永远不会自伤，所以只在
 * 没有任何可放弃项时才退回第一个选项。
 */
function safeSkillFallback(
    options: { action: string; label: string; disabled?: boolean }[],
    fallback = 'decline',
): string {
    const decline = options.find((o) => o.action === 'decline' || o.action === 'cancel')
    if (decline) return decline.action
    const usable = options.find((o) => !o.disabled)
    return usable?.action ?? options[0]?.action ?? fallback
}

/** 窃听：从选项 action 解析“取哪一件装备”；equip:/both: 前缀明确指定槽位。 */
function qietingEquipOption(
    options: { action: string; label: string; disabled?: boolean }[],
    ending: GeneralInstance | undefined,
): { action: string; card: Card; isBoth: boolean } | undefined {
    if (!ending) return undefined
    let best: { action: string; card: Card; isBoth: boolean; score: number } | undefined
    for (const opt of options) {
        if (opt.disabled) continue
        const colon = opt.action.indexOf(':')
        const act = colon >= 0 ? opt.action.slice(0, colon) : opt.action
        if (act !== 'equip' && act !== 'both') continue
        const wantSlot = colon >= 0 ? opt.action.slice(colon + 1) as EquipSlot : undefined
        const slot = wantSlot
            ? (ending.equip[wantSlot] ? wantSlot : undefined)
            : (Object.values(EquipSlot) as EquipSlot[]).find((s) => !!ending.equip[s])
        const card = slot ? ending.equip[slot] : undefined
        if (!card) continue
        // 攻略：优先剥夺敌方进攻距离（武器）与防具，再考虑其他装备
        const cardScore = card.equipSlot === EquipSlot.WEAPON ? 130 + equipCardValue(card)
            : card.equipSlot === EquipSlot.ARMOR ? 120 + equipCardValue(card)
            : card.equipSlot === EquipSlot.PLUS_HORSE ? 105 + equipCardValue(card)
            : card.equipSlot === EquipSlot.MINUS_HORSE ? 65 + equipCardValue(card)
            : card.equipSlot === EquipSlot.TREASURE ? 55 + equipCardValue(card)
            : equipCardValue(card)
        const score = cardScore + (act === 'both' ? 2 : 0)
        if (!best || score > best.score) {
            best = { action: opt.action, card, isBoth: act === 'both', score }
        }
    }
    return best ? { action: best.action, card: best.card, isBoth: best.isBoth } : undefined
}

/**
 * 窃听选项：对敌方先拿进攻距离/防具；只有低价值装备且自己防御缺口大（残血或缺闪桃）时才改摸牌。
 * 回合结束的是队友则只摸一张，不拿队友装备。
 */
function pickQietingOption(
    state: GameState,
    self: GeneralView | undefined,
    playerId: string,
    ending: GeneralInstance | undefined,
    options: { action: string; label: string }[],
): string {
    const drawAction = options.find((o) => o.action === 'draw' && !(o as { disabled?: boolean }).disabled)?.action
    const equipOpt = qietingEquipOption(options, ending)
    if (equipOpt && ending && isEnemy(state, ending, playerId)) {
        const highGear = Object.values(ending.equip).some((c) => !!c && (
            c.equipSlot === EquipSlot.WEAPON
            || c.equipSlot === EquipSlot.ARMOR
            || c.equipSlot === EquipSlot.PLUS_HORSE
        ))
        const defenses = (self?.hand ?? []).filter((c) =>
            c.name === BasicCardName.DODGE || c.name === BasicCardName.PEACH).length
        const defensiveGap = (self?.hp ?? 99) <= 2 || defenses === 0
        if (!highGear && defensiveGap && drawAction) return drawAction
        return equipOpt.action
    }
    if (drawAction) return drawAction
    if (equipOpt) return equipOpt.action
    return safeSkillFallback(options)
}

/** 谋弈的估值尺度：两项差 15 分时，对方“挡更疼那项”的倾向约 73% */
const MOUYI_SCALE = 15

/** 摸两张对谋马超值多少：手牌越空越救命，残血时多两张防御更值钱 */
function mouyiDrawWorth(g: GeneralInstance | undefined): number {
    if (!g) return 0
    let worth = 80
    if (g.hand.length <= 0) worth += 35
    else if (g.hand.length === 1) worth += 20
    else if (g.hand.length >= 6) worth -= 10
    if (g.hp <= 1) worth += 25
    else if (g.hp === 2) worth += 10
    return worth
}

/** 诸葛连弩不按普通武器算：不管在手里还是挂在对面身上，拿到就是一波带走 */
function mouyiCardWorth(card: Card, fallback: (c: Card) => number): number {
    return card.name === EquipmentCardName.CROSSBOW ? 100 : fallback(card)
}

/** 公开信息下“直取能拿到的最好一张”值多少：亮过的牌与装备按实价，暗牌按剩余牌池密度折算 */
function mouyiStealWorth(state: GameState, observerId: string, victimIndex: number): number {
    const victim = state.generals[victimIndex]
    if (!victim) return 0
    const guess = guessHand(state, observerId, victimIndex)
    let best = 0
    for (const card of guess.known) best = Math.max(best, mouyiCardWorth(card, staticKeepValue))
    for (const card of equippedCards(victim)) best = Math.max(best, mouyiCardWorth(card, equipCardValue))
    if (guess.unknown > 0) {
        best = Math.max(
            best,
            100 * guess.atLeastOneKey('peach'),
            90 * guess.atLeastOneKey('dodge'),
            80 * guess.atLeastOneKey('slash'),
            60 * guess.atLeastOneKey('negate'),
            55 * guess.atLeastOneKey('wine'),
            45,
        )
    }
    // 残血角色少一张【闪】就是少一条命
    if (victim.hp <= 1) best *= 1.15
    return best
}

/** 自己手上最值钱的一张：牌在谁手里谁最清楚，目标方不吃“暗牌折价” */
function mouyiOwnLoss(victim: GeneralInstance): number {
    let best = 0
    for (const card of victim.hand) best = Math.max(best, mouyiCardWorth(card, staticKeepValue))
    for (const card of equippedCards(victim)) best = Math.max(best, mouyiCardWorth(card, equipCardValue))
    return victim.hp <= 1 ? best * 1.15 : best
}

/** 对方更疼哪项就挡哪项，差距按 MOUYI_SCALE 软化；返回“他选直取来挡”的概率 */
function mouyiBlockGain(stealWorth: number, drawWorth: number): number {
    return 1 / (1 + Math.exp(-(stealWorth - drawWorth) / MOUYI_SCALE))
}

/**
 * 谋弈：同选落空、异选生效的同时二选一，赔率全看对方怎么选。
 *
 * 发起方按公开信息估自己两项的收益，再按“对方会挡住更疼的那项”折算成功率取期望高者；
 * 目标方换位：用发起者能看到的公开信息重算一遍他的取舍，与他同选让他落空，
 * 而猜错时吃到的损失按自己真实手牌算 —— 两边的信息差正是谋弈的胜负来源。
 */
function decideMouyi(
    state: GameState,
    playerId: string,
    attackerIndex: number,
    victimIndex: number,
    asVictim: boolean,
): { action: string; candidates: CandidateRecord[] } | null {
    const attacker = state.generals[attackerIndex]
    const victim = state.generals[victimIndex]
    if (!attacker?.alive || !victim?.alive) return null
    const drawWorth = mouyiDrawWorth(attacker)
    if (!asVictim) {
        const steal = mouyiStealWorth(state, playerId, victimIndex)
        const blockGain = mouyiBlockGain(steal, drawWorth)
        const gainScore = steal * (1 - blockGain)
        const drawScore = drawWorth * blockGain
        const pickGain = gainScore >= drawScore
        return {
            action: pickGain ? 'mouyi_gain' : 'mouyi_draw',
            candidates: [
                { ruleId: 'mouyi_gain', score: gainScore, final: gainScore, chosen: pickGain },
                { ruleId: 'mouyi_draw', score: drawScore, final: drawScore, chosen: !pickGain },
            ],
        }
    }
    const foeId = state.generals.find((g) => g.playerId && g.faction !== victim.faction)?.playerId ?? ''
    const seenByFoe = mouyiStealWorth(state, foeId, victimIndex)
    const foeBlockGain = mouyiBlockGain(seenByFoe, drawWorth)
    const foeGain = seenByFoe * (1 - foeBlockGain)
    const foeDraw = drawWorth * foeBlockGain
    const qGain = foeGain + foeDraw > 0 ? foeGain / (foeGain + foeDraw) : 0.5
    const loseIfSteal = mouyiOwnLoss(victim)
    // 我选直取 → 只有他选摸牌才吃伤害；我选摸牌 → 只有他选直取才会被偷
    const loseIfDraw = drawWorth
    const pickGain = (1 - qGain) * loseIfDraw <= qGain * loseIfSteal
    return {
        action: pickGain ? 'mouyi_gain' : 'mouyi_draw',
        candidates: [
            { ruleId: 'mouyi_gain', score: -(1 - qGain) * loseIfDraw, final: -(1 - qGain) * loseIfDraw, chosen: pickGain },
            { ruleId: 'mouyi_draw', score: -qGain * loseIfSteal, final: -qGain * loseIfSteal, chosen: !pickGain },
        ],
    }
}

function pickSkillOptionRaw(
    state: GameState,
    self: GeneralView | undefined,
    playerId: string,
    skillId: string,
    options: { action: string; label: string }[],
    ctx: Record<string, any>,
): string {
    const has = (a: string) => options.some((o) => o.action === a && !(o as { disabled?: boolean }).disabled)
    const lowValue = (c: Card) => (c.name === BasicCardName.PEACH ? 100
        : c.name === BasicCardName.DODGE ? 80
        : c.category === CardCategory.BASIC ? 70
        : c.category === CardCategory.TRICK ? 60 : 50)
    // 尊位（闪郭照）：目标选定后按「回体力 > 搬装备（敌方优先）> 摸牌差」挑收益最高项
    if (skillId === 'guozhao_shan_zunwei_opt') {
        if (!self?.alive) return safeSkillFallback(options)
        const zwTargetIdx = Number((ctx as any).guozhao_shan_zunwei_target ?? -1)
        const zwTarget = state.generals[zwTargetIdx]
        if (!zwTarget?.alive) return safeSkillFallback(options)
        const zwEq = (g: { equip?: any }) => Object.values(g.equip ?? {}).filter(Boolean).length
        const zwScores: Record<string, number> = {}
        if (has('opt1')) {
            const gain = Math.min(5, zwTarget.hand.length - self.hand.length)
            zwScores.opt1 = gain > 0 ? gain * 7 : -1
        }
        if (has('opt2')) {
            const diff = zwEq(zwTarget) - zwEq(self)
            zwScores.opt2 = diff > 0 ? diff * (isEnemy(state, zwTarget, self.playerId) ? 10 : 5) : -1
        }
        if (has('opt3')) {
            const delta = Math.min(self.maxHp - self.hp, zwTarget.hp - self.hp)
            zwScores.opt3 = delta > 0 ? delta * 12 + (self.hp <= 2 ? 4 : 0) : -1
        }
        const best = Object.entries(zwScores).sort((a, b) => b[1] - a[1])[0]
        if (best && best[1] > 0) return best[0]
        return safeSkillFallback(options)
    }
    // 震泽（公孙度）：弃牌阶段开始时按手牌数与体力值的大小关系选流失/回复。
    // 关系不同者受流失：只算敌方收益，误伤同关系不同的队友给高负分；自己残血时更谨慎。
    // 关系相同者回血：己方（含自己）受伤越多越值得，给同关系敌人回血记为负分。
    if (skillId === 'gongsundu_zhenze') {
        if (!self?.alive) return safeSkillFallback(options)
        const zhenzeRel = (g: { hand: unknown[]; hp: number }) =>
            g.hand.length > g.hp ? 1 : g.hand.length < g.hp ? -1 : 0
        const mineRel = zhenzeRel(self as any)
        let zDamage = 0
        let zHeal = 0
        for (const g of state.generals) {
            if (!g.alive) continue
            const ally = !isEnemy(state, g, self.playerId)
            const rel = zhenzeRel(g)
            if (rel !== mineRel) {
                if (ally) zDamage -= g.hp <= 1 ? 10 : (g.hp === 2 ? 4 : 2)
                else zDamage += g.hp <= 1 ? 6 : (g.hp === 2 ? 3 : 2)
            } else if (ally) {
                if (g.hp < g.maxHp) zHeal += (g === self ? 3 : 2) + (g.hp <= 1 ? 2 : 0)
            } else if (g.hp < g.maxHp) {
                zHeal -= g.hp <= 1 ? 4 : 2
            }
        }
        if (self.hp <= 1) zDamage -= 2
        if (zHeal > 0 && zHeal >= zDamage && has('heal')) return 'heal'
        if (zDamage > 0 && has('damage')) return 'damage'
        return has('decline') ? 'decline' : safeSkillFallback(options)
    }
    // 宵袭（牛辅）：减 2 点体力上限换 X=2（能减到 1 时 X 仍按实际减少数计）
    if (skillId === 'niufu_xiaoxi') {
        if (has('reduce2')) return 'reduce2'
        return has('reduce1') ? 'reduce1' : safeSkillFallback(options)
    }
    // 宵袭效果：目标牌多且不是残血敌人时拿牌，否则视为使用【杀】
    if (skillId === 'niufu_xiaoxi_effect') {
        const nxTarget = state.generals[Number(ctx.niufu_xiaoxi_target ?? -1)]
        const nxX = Math.max(1, Number(ctx.niufu_xiaoxi_x ?? 1))
        const nxEnemy = !!nxTarget && !!self && isEnemy(state, nxTarget, self.playerId)
        const nxCards = nxTarget
            ? nxTarget.hand.length + Object.values(nxTarget.equip ?? {}).filter(Boolean).length
            : 0
        if (has('gain') && nxCards > 0 && !(nxEnemy && nxTarget!.hp <= nxX)) return 'gain'
        return has('slash') ? 'slash' : safeSkillFallback(options)
    }
    // 熊扰（牛辅）：限定技，场上有其他角色时发动换上限与摸牌并封印技能
    if (skillId === 'niufu_xiong_rao') {
        if (has('confirm') && state.generals.filter((g) => g.alive).length > 1) return 'confirm'
        return has('decline') ? 'decline' : safeSkillFallback(options)
    }
    // 党伐（SP孙鲁班）：有敌人带牌可弃时发动；否则放弃，等下个阶段结束再看
    if (skillId === 'sunluban_sp_dangfa') {
        if (has('confirm') && self?.alive
            && state.generals.some((g) => g.alive && g !== self && isEnemy(state, g, self.playerId)
                && (g.hand.length > 0 || Object.values(g.equip ?? {}).some(Boolean)))) {
            return 'confirm'
        }
        return has('decline') ? 'decline' : safeSkillFallback(options)
    }
    // 党伐：手牌和已满 X 后，仅在敌方 0 手牌角色还有装备/判定牌可弃时继续选，否则结束
    if (skillId === 'sunluban_sp_dangfa_continue') {
        const zeroEnemy = self?.alive && state.generals.some((g) => g.alive && g !== self
            && g.hand.length === 0 && isEnemy(state, g, self.playerId)
            && (Object.values(g.equip ?? {}).some(Boolean)))
        if (zeroEnemy && has('add_zero')) return 'add_zero'
        return has('finish') ? 'finish' : safeSkillFallback(options)
    }    // 间难（族杨彪）：摸两张 > 令敌方弃两张 > 令敌方失去体力 > 重铸敌方装备
    if (skillId === 'yangbiao_zu_jiannan_trigger') {
        for (const a of ['jn2', 'jn1', 'jn4', 'jn3']) {
            if (has(a)) return a
        }
        return safeSkillFallback(options)
    }
    // 猝袭（神张辽）：被猝袭的一方二选一。残血先保命跳过摸牌；空手时跳过摸牌等于继续空
    // 手，宁可吃 1 点伤害；血线安全且手牌还在则吃伤害，不跳过后续摸牌。
    if (skillId === 'zhangliao_shen_cuxi_choice') {
        if ((self?.hp ?? 3) <= 1 && has('cuxi_skip')) return 'cuxi_skip'
        if ((self?.hand.length ?? 0) === 0 && has('cuxi_damage')) return 'cuxi_damage'
        return has('cuxi_damage') ? 'cuxi_damage' : safeSkillFallback(options)
    }
    // 完杀（神司马懿·极略）：敌方在神司马懿回合里救人的【桃】一律取消，队友的不拦
    if (skillId === 'simayi_shen_wansha') {
        const rescuer = state.generals[(ctx.wanshaUserIndex as number) ?? -1]
        if (rescuer && self && rescuer !== self && isEnemy(state, rescuer, self.playerId) && has('cancel')) {
            return 'cancel'
        }
        return 'decline'
    }
    // 将驰（曹彰）：含自己时的「摸三张 / 使用一张【杀】」二选一。
    // 手里还有第二张基本牌时先用【杀】：准备阶段翻一次、出牌阶段再用一张基本牌就翻回来，
    // 等于白打一刀还不留背面；只剩这一张基本牌就摸三张，别把自己翻在背面过夜。
    if (skillId === 'caozhang_jiangchi_mode') {
        const basics = self ? self.hand.filter(c => c.category === CardCategory.BASIC).length : 0
        if (has('slash') && basics >= 2) return 'slash'
        return has('draw') ? 'draw' : safeSkillFallback(options)
    }
    // 疑城（徐盛）已随技能删除
    // 刚谏（田丰）：逼对方打自己一刀，换「其本回合不能用锦囊」——血够、自己躲得掉、对方手牌多（很可能是锦囊流）时才发
    if (skillId === 'tianfeng_gangjian') {
        const gjActive = state.generals[(ctx.tianfeng_gangjian_activeIndex as number) ?? -1]
        const selfCanDodge = !!self
            && (self.hand.some(c => c.name === BasicCardName.DODGE) || knowsSkill(self, 'tianfeng_guijie'))
        if (has('confirm') && self && self.hp >= 2 && selfCanDodge
            && gjActive?.alive && gjActive.hand.length >= 2) return 'confirm'
        return has('decline') ? 'decline' : safeSkillFallback(options)
    }
    // 镇敌（曹真）：封一名角色的出牌——敌方还有人能动作（手牌够）时才发，否则白送一张牌
    if (skillId === 'caozhen_zhendi') {
        const zhendiFoe = state.generals.some(g => g.alive
            && isEnemy(state, g, self?.playerId ?? '') && g.hand.length > 0)
        if (has('confirm') && self && zhendiFoe) return 'confirm'
        return has('decline') ? 'decline' : safeSkillFallback(options)
    }
    // 厉行②（SP于禁）：取消此牌对「判定区有同色牌」的角色的效果——只有挨打的己方能救，敌方的牌不拦
    if (skillId === 'yujin_sp_lixing') {
        const voidIdx = (ctx.yujin_sp_lixing_voidIndices as number[]) ?? []
        const friendly = voidIdx.some(i => {
            const g = state.generals[i]
            return !!g?.alive && !isEnemy(state, g, self?.playerId ?? '')
        })
        if (has('confirm') && friendly) return 'confirm'
        return has('decline') ? 'decline' : safeSkillFallback(options)
    }
    // 贪生（SP于禁）：有人跳摸牌阶段，自己白摸一张、对方也补一张——牌堆还有牌就发
    if (skillId === 'yujin_sp_tansheng') {
        if (has('confirm') && self && state.deck.length > 0) return 'confirm'
        return has('decline') ? 'decline' : safeSkillFallback(options)
    }
    // 射却（星甘宁）：敌方有装备时白嫖一刀（无视防具），直接发
    if (skillId === 'xingganning_sheque') {
        const sqTarget = state.generals[(ctx.xingganning_sheque_victimIndex as number) ?? -1]
        if (has('confirm') && sqTarget?.alive && isEnemy(state, sqTarget, self?.playerId ?? '')) return 'confirm'
        return has('decline') ? 'decline' : safeSkillFallback(options)
    }
    // 奋剑（夏侯荣）：濒死救援的【桃】——救己方，不救敌人
    if (skillId === 'xiahourong_fenjian') {
        const fjDying = state.generals[(ctx.xiahourong_fenjian_dyingIndex as number) ?? -1]
        if (has('confirm') && fjDying?.alive && !isEnemy(state, fjDying, self?.playerId ?? '')) return 'confirm'
        return has('decline') ? 'decline' : safeSkillFallback(options)
    }
    // 谋刚烈（谋夏侯惇）的询问自带两个选项、没有放弃项，走的是 pickSkillOption 这条路。
    // 「对来源造成 1 点伤害」严格优于「弃置一张牌」，所以直接选后者（option2）。
    // 标/界刚烈的询问不带选项表，判在 ai-respond/skill-activate-confirm.ts 里。
    if (skillId === 'xiahoudun_mou_ganglie') {
        if (has('ganglie_mou_option2')) return 'ganglie_mou_option2'
        return has('ganglie_mou_option1') ? 'ganglie_mou_option1' : safeSkillFallback(options)
    }
    // 迎驾（董昭）：弃一张手牌换「一名角色执行额外回合 + 该回合开始摸两张」，只要付得出牌就是净赚。
    // 没有这个分支时会落到语义打分，「发动 / 不发动」判不出正收益 ⇒ 整局只问不发
    // （探针对局里 45 条【迎驾】日志全是「可发动」没有一条「令…执行」，限定技等于没接上）。
    if (skillId === 'dongzhao_yingjia') {
        if (has('confirm') && self && self.hand.length >= 1) return 'confirm'
        return has('decline') ? 'decline' : safeSkillFallback(options)
    }
    // ── 管辂（稽疑 / 观象）─────────────────────────────────────
    // 观象：只有手牌空到「不借牌堆顶就拼不了点」时才用；有手牌时不赌未知点数。
    if (skillId === 'guanlu_guanxiang') {
        if ((self?.hand.length ?? 0) === 0 && has('confirm')) return 'confirm'
        return safeSkillFallback(options)
    }
    // 稽疑·继续：每继续一轮要再花自己一张牌。手里还有两张以上余量就继续
    // （赢下来的拼点牌都是组合阶段的素材），只剩一张就别再赌。
    if (skillId === 'guanlu_jiyi_again') {
        if ((self?.hand.length ?? 0) >= 2 && has('continue')) return 'continue'
        return has('stop') ? 'stop' : safeSkillFallback(options, 'stop')
    }
    // 稽疑·效果：优先【杀】打人，其次普通锦囊，再桃、酒；【闪】没有可结算的效果，不选。
    if (skillId === 'guanlu_jiyi_effect') {
        const pool = self?.guanluJiyiCards ?? []
        const effectWorth = (c: Card): number => {
            if (isSlash(c)) return 100
            if (c.category === CardCategory.TRICK && c.name !== TrickCardName.NEGATE) return 90
            if (isPeach(c)) return 80
            if (c.name === BasicCardName.WINE) return 50
            return 0
        }
        let bestEffect: string | undefined
        let bestEffectWorth = 0
        for (const opt of options) {
            const c = pool.find((x) => x.id === opt.action)
            if (!c) continue
            const worth = effectWorth(c)
            if (worth > bestEffectWorth) {
                bestEffectWorth = worth
                bestEffect = opt.action
            }
        }
        return bestEffect ?? safeSkillFallback(options)
    }
    // 稽疑·目标：按目标牌自己的范围估个数，取覆盖面最大的那张
    // （配合【杀】取效果时，五谷这类全场牌能把「全场除自己」撑满）。
    if (skillId === 'guanlu_jiyi_target_card') {
        const pool = self?.guanluJiyiCards ?? []
        const aliveCount = state.generals.filter((g) => g.alive).length
        const reachWorth = (c: Card): number => {
            if (isSlash(c)) return aliveCount - 1
            if (c.category === CardCategory.TRICK) {
                if (c.name === TrickCardName.HARVEST || c.name === TrickCardName.PEACH_GARDEN
                    || c.name === TrickCardName.ARROWS || c.name === TrickCardName.BARBARIANS) return aliveCount
                if (c.name === TrickCardName.DRAW_TWO || c.name === TrickCardName.NEGATE) return 1
                return 2
            }
            if (isPeach(c) || c.name === BasicCardName.WINE) return 1
            return 0
        }
        let bestTarget: string | undefined
        let bestReach = -1
        for (const opt of options) {
            const c = pool.find((x) => x.id === opt.action)
            if (!c) continue
            const reach = reachWorth(c)
            if (reach > bestReach) {
                bestReach = reach
                bestTarget = opt.action
            }
        }
        return bestTarget ?? safeSkillFallback(options)
    }
    // 稽疑·闪电判定：判定给管辂。组判定牌的是最后一轮拼点的赢家——
    // 赢家是敌人就凑 ♠2–9 打他，赢家是自己（或队友）就避开 ♠2–9。
    if (skillId === 'guanlu_jiyi_judge_suit' || skillId === 'guanlu_jiyi_judge_value') {
        const ownerIdx = (ctx.guanlu_jiyi_owner as number | undefined) ?? -1
        const owner = state.generals[ownerIdx]
        const wantHit = !!owner && owner.alive && !!self && isEnemy(state, owner, playerId)
        if (skillId === 'guanlu_jiyi_judge_suit') {
            if (wantHit && has(CardSuit.SPADE)) return CardSuit.SPADE
            const nonSpade = options.find((o) => o.action !== CardSuit.SPADE && o.action !== CardSuit.NONE)
            if (!wantHit && nonSpade) return nonSpade.action
            return has(CardSuit.SPADE) ? CardSuit.SPADE : safeSkillFallback(options)
        }
        const values = options
            .map((o) => ({ action: o.action, value: Number(o.action) }))
            .filter((o) => Number.isFinite(o.value))
        const hitValue = values.find((o) => o.value >= 2 && o.value <= 9)
        const safeValue = values.find((o) => o.value < 2 || o.value > 9)
        if (wantHit) return hitValue?.action ?? values[0]?.action ?? safeSkillFallback(options)
        return safeValue?.action ?? values[0]?.action ?? safeSkillFallback(options)
    }
    // 稽疑·受伤后：手里还有牌、场上还有人能拼点就发（拼点牌最后都会进组合素材）
    if (skillId === 'guanlu_jiyi_damage') {
        if (has('confirm') && self && self.hand.length >= 1
            && state.generals.some((g, i) => g.alive && i !== state.generals.indexOf(self) && g.hand.length > 0)) {
            return 'confirm'
        }
        return has('decline') ? 'decline' : safeSkillFallback(options)
    }
    // 破军（徐盛）：已改为出牌阶段主动技，发动与否由 local-ai 的权重表决定
    // 援资（卫兹）：只把全部手牌交给己方——交给敌方等于送牌
    if (skillId === 'weizi_yuanzi') {
        const yzTarget = state.generals[ctx.weizi_yuanzi_targetIndex ?? -1]
        if (!yzTarget?.alive || !self || self.hand.length === 0) return 'decline'
        return isEnemy(state, yzTarget, self.playerId) ? 'decline' : 'activate'
    }
    // 联诛（吴匡）：把「手牌数」调到 1/3/5。只有比自己手牌大的那一档是纯白摸（如 2 张调 3/5）；
    // 比手牌小的档等于白丢牌，宁可放弃。取满足条件的最小档，别一上来就丢到 1。
    if (skillId === 'wukuang_lianzhu') {
        const ljHand = self?.hand.length ?? 0
        const ljSizes = ['1', '3', '5'].filter((a) => has(a)).map(Number).sort((a, b) => a - b)
        const ljPick = ljSizes.find((n) => n > ljHand)
        if (ljPick !== undefined) return String(ljPick)
        return has('decline') ? 'decline' : safeSkillFallback(options)
    }
    // 乘流（闪王濬）三段链：只答第一段、剩下两段走通用兜底的话，流程会停在中途
    // ——徐母【嚣獚】那次卡到 8000 步的老坑就是「报了价、询问侧没对上」。这里三段全接。
    //
    // ① 是否发动：只能打「装备区牌数比自己少」的角色，候选由引擎给出；里面只要还有敌人就发。
    if (skillId === 'wangjun_shan_chengliu_ask') {
        const clCands = (ctx.wangjun_shan_chengliu_cands as number[] | undefined) ?? []
        const clEnemy = clCands.some((i) => {
            const g = state.generals[i]
            return !!g?.alive && isEnemy(state, g, playerId)
        })
        if (has('accept') && clEnemy) return 'accept'
        return has('decline') ? 'decline' : safeSkillFallback(options)
    }
    // ② 造成 1 点伤害还是视为使用火【杀】：伤害不可闪避，默认选伤害；
    //    只有对方穿藤甲（火焰伤害 +1）时才改用火杀，那一刀比 1 点伤害值。
    if (skillId === 'wangjun_shan_chengliu_mode') {
        const clTarget = state.generals[Number(ctx.wangjun_shan_chengliu_target ?? -1)]
        if (has('fire_slash') && clTarget?.equip?.armor?.name === EquipmentCardName.VINE) return 'fire_slash'
        return has('damage') ? 'damage' : safeSkillFallback(options)
    }
    // ③ 要不要再弃一张装备、打第二轮：代价是永久的装备栏。还剩敌人可打、装备不止一件、
    //    且最便宜的那件不是八卦/仁王这类核心防具时才继续（用保留值判，不用使用值）。
    if (skillId === 'wangjun_shan_chengliu_discardAsk') {
        const clSelf = state.generals[Number(ctx.wangjun_shan_chengliu_self ?? -1)]
        const clRemain = ((ctx.wangjun_shan_chengliu_remaining as number[] | undefined) ?? [])
            .filter((i) => {
                const g = state.generals[i]
                return !!g?.alive && isEnemy(state, g, playerId)
            })
        const clEquips = clSelf ? Object.values(clSelf.equip).filter((c): c is Card => !!c) : []
        const clCheapest = [...clEquips].sort((a, b) => keepValue(a) - keepValue(b))[0]
        // 八卦/仁王/藤甲这类核心防具不拿去换伤害；普通武器与马匹（保留值 ≤80）可以
        const clCore = !!clCheapest && (clCheapest.name === EquipmentCardName.EIGHT_TRIGRAMS
            || clCheapest.name === EquipmentCardName.NIOH_SHIELD
            || clCheapest.name === EquipmentCardName.VINE)
        const clWorth = !!clCheapest && clEquips.length >= 2 && !clCore && keepValue(clCheapest) <= 80
        if (has('yes') && clRemain.length > 0 && clWorth) return 'yes'
        return has('no') ? 'no' : safeSkillFallback(options)
    }
    // 活墨（SP钟繇）：残血且手里没桃就换成桃；否则优先【杀】，其次黑色实体普通锦囊
    // （过河/顺手/决斗等指向敌人、无中生有补牌），最后才是【酒】。
    if (skillId === 'zhongyao_sp_huomo_use') {
        const lowHp = (self?.hp ?? 99) <= 2
        const hasPeach = self?.hand.some((c) => c.name === BasicCardName.PEACH) ?? false
        if (lowHp && !hasPeach && has('peach')) return 'peach'
        if (has('attack')) return 'attack'
        if (has('wine')) return 'wine'
        for (const t of ['dismantle', 'steal', 'duel', 'draw_two', 'borrow_sword', 'barbarians', 'arrows']) {
            if (has(t)) return t
        }
        return has('decline') ? 'decline' : safeSkillFallback(options)
    }
    // 制衡（SP孙权）：把手牌数抹平到「本回合弃牌堆张数」。
    // 手牌比它少 ⇒ 纯白摸（只赚）；手牌比它多 ⇒ 纯丢牌，交给外层报价判断，这里一律放弃。
    if (skillId === 'sunquan_sp_zhiheng_use') {
        if (has('zhiheng_up')) return 'zhiheng_up'
        return has('decline') ? 'decline' : safeSkillFallback(options)
    }
    // 武圣②（SP关羽）：只用于对敌人展示手牌发动，没有敌方候选时不空发
    if (skillId === 'guanyu_sp_wusheng') {
        const wsCands = (ctx.guanyu_sp_wusheng_candidates as number[] | undefined) ?? []
        const hasFoe = wsCands.some((i) => {
            const g = state.generals[i]
            return !!g?.alive && isEnemy(state, g, playerId)
        })
        return hasFoe ? 'activate' : 'decline'
    }
    // 天妒（谋郭嘉）：阳面至少两张非保命牌才换锦囊；阴面低血量且有自伤花色风险时不硬判
    if (skillId === 'guojia_mou_tiandu') {
        if (!self) return 'decline'
        if (self.tianduYang !== false) {
            const nonDef = self.hand.filter(c => c.name !== BasicCardName.PEACH
                && c.name !== BasicCardName.DODGE && c.name !== TrickCardName.NEGATE).length
            return nonDef >= 2 ? 'activate' : 'decline'
        }
        const yinRisk = (self.tianduDiscardedSuits?.length ?? 0) > 0
        if (self.hp <= 1 && yinRisk && !self.hand.some(c => c.name === BasicCardName.PEACH)) return 'decline'
        return 'activate'
    }
    // 遗计②（谋郭嘉）：濒死补牌没有代价，一律发动
    if (skillId === 'guojia_mou_yiji_dying') return 'activate'
    // 整辎（界夏侯渊）：白回 1 点体力并复原，一律发动
    if (skillId === 'xiahouyuan_zhengzi') return 'activate'
    // 兼虑（朱绩）：击杀后还有敌方存活就选“再造成1点伤害”，只剩队友/自己时重置计数
    if (skillId === 'zhuji_jianlv_death') {
        const foeAlive = state.generals.some((g) => g.alive && g !== self && isEnemy(state, g, playerId))
        if (has('again') && foeAlive) return 'again'
        return has('reset') ? 'reset' : safeSkillFallback(options)
    }
    // 覆阵（SP文鸯）：一次多目标雷【杀】+ 按伤害摸牌；3 血以上安全，2 血需手里有桃兜底，残血不开
    if (skillId === 'wenyang_sp_fuzhen') {
        const hp = self?.hp ?? 0
        const hasPeach = self?.hand.some((c) => isPeach(c) || c.name === BasicCardName.PEACH) ?? false
        return hp >= 3 || (hp === 2 && hasPeach) ? 'activate' : 'decline'
    }
    // 义绝（SP关羽）：手牌富余时交给关羽（换来本回合首次【杀】伤害豁免）
    if (skillId === 'guanyu_sp_yijue_give') {
        return (self?.hand.length ?? 0) >= 3 ? 'activate' : 'decline'
    }
    // 岸然（族王沈）：按 X 与己方存活人数决定自摸 X 张还是拆给队友各一张
    if (skillId === 'wangchen_zu_anran') {
        const selfIdx = self ? state.generals.indexOf(self as never) : -1
        const mode = pickAnranMode(state, selfIdx >= 0 ? selfIdx : state.generals.findIndex(g => g.playerId === self?.playerId))
        if (has(mode)) return mode
        return has('anran_self') ? 'anran_self' : (has('anran_team') ? 'anran_team' : safeSkillFallback(options))
    }
    // 告变（族王沈）：受害者按自己阵营判断吃杀还是掉血
    if (skillId === 'wangchen_zu_gaobian') {
        const victimIdx = self ? state.generals.indexOf(self as never) : -1
        const want = pickGaobianChoice(state, victimIdx >= 0 ? victimIdx : state.generals.findIndex(g => g.playerId === self?.playerId), ctx.wangchen_zu_gaobian_slashId as string | undefined)
        if (has(want)) return want
        return has('gaobian_slash') ? 'gaobian_slash' : (has('gaobian_lose_hp') ? 'gaobian_lose_hp' : safeSkillFallback(options))
    }
    // 抚循（族王浑）：能凑成「双方手牌相同且只因此法变化」就按那条路线选获得/交给
    if (skillId === 'wanghun_zu_fuxun') {
        const selfIdx = self ? state.generals.indexOf(self as never) : -1
        const plan = pickFuxunPlan(state, selfIdx >= 0 ? selfIdx : state.generals.findIndex(g => g.playerId === self?.playerId))
        if (plan) {
            const want = plan.mode === 'gain' ? 'fuxun_gain' : 'fuxun_give'
            if (has(want)) return want
            const other = plan.mode === 'gain' ? 'fuxun_give' : 'fuxun_gain'
            if (has(other)) return other
        }
        if (has('fuxun_gain')) return 'fuxun_gain'
        return has('fuxun_give') ? 'fuxun_give' : safeSkillFallback(options)
    }
    // 抚循·转基本牌：残血先桃，其次能杀到敌人的杀，再次配杀的酒
    if (skillId === 'wanghun_zu_fuxun_convert') {
        const selfInst = self ? state.generals.find(g => g.playerId === self.playerId && g.generalId === self.generalId) : undefined
        const pid = self?.playerId ?? playerId
        const hasSlashInHand = !!selfInst && selfInst.hand.some(c => isSlash(c))
        const hasFoeInRange = !!selfInst && state.generals.some(g => g.alive && g !== selfInst
            && isEnemy(state, g, pid) && getAttackRange(selfInst, g, state.generals).inRange)
        if (has('peach') && (self?.hp ?? 9) <= 2) return 'peach'
        if (has('slash') && hasFoeInRange) return 'slash'
        if (has('peach') && (self?.hp ?? 9) < (self as any)?.maxHp) return 'peach'
        if (has('wine') && hasSlashInHand && hasFoeInRange) return 'wine'
        return has('decline') ? 'decline' : safeSkillFallback(options)
    }
    // 驳龙·目标二选一：按自己场面决定交牌喂酒还是吃雷杀
    if (skillId === 'wangling_zu_bolong_choice') {
        const targetIdx = self ? state.generals.indexOf(self as never) : -1
        const ownerIdx = (ctx.wangling_zu_bolong_ownerIndex as number | undefined) ?? -1
        const want = pickBolongChoice(state, targetIdx, ownerIdx)
        if (has(want)) return want
        const other = want === 'pay' ? 'give' : 'pay'
        return has(other) ? other : safeSkillFallback(options)
    }
    // 铭戒（族王允）：给敌人挂①（追加目标），给队友挂②（回合结束复用弃牌）
    if (skillId === 'wangyun_zu_mingjie_choice') {
        const tIdx = (ctx.wangyun_zu_mingjie_targetIndex as number | undefined) ?? -1
        const target = state.generals[tIdx]
        if (target && self && isEnemy(state, target, self.playerId)) return has('extra') ? 'extra' : 'reuse'
        return has('reuse') ? 'reuse' : 'extra'
    }
    // 开济：重铸后的牌已经校验过可用，直接使用（使用后摸 1 张）
    if (skillId === 'wangchang_zu_kaiji_use') {
        return has('use') ? 'use' : (has('decline') ? 'decline' : safeSkillFallback(options))
    }
    // 见机（族王广）：能杀到敌人时优先接一刀，摸牌看与回合角色的关系
    if (skillId === 'wangguang_zu_jianji') {
        const selfInst = self ? state.generals.find(g => g.playerId === self.playerId && g.generalId === self.generalId) : undefined
        const pid = self?.playerId ?? playerId
        const turnIdx = (ctx.wangguang_zu_jianji_turnIndex as number | undefined) ?? -1
        const turnG = state.generals[turnIdx]
        const canSlashFoe = !!selfInst && state.generals.some(g => g.alive && g !== selfInst
            && isEnemy(state, g, pid) && getAttackRange(selfInst, g, state.generals).inRange)
        const drawGood = !!turnG && (turnG === selfInst || turnG.faction === selfInst?.faction
            || (selfInst?.hand.length ?? 0) < turnG.hand.length)
        if (canSlashFoe && drawGood) return has('both') ? 'both' : has('slash') ? 'slash' : 'draw'
        if (canSlashFoe) return has('slash') ? 'slash' : (has('both') ? 'both' : 'decline')
        if (drawGood) return has('draw') ? 'draw' : safeSkillFallback(options)
        return has('decline') ? 'decline' : safeSkillFallback(options)
    }
    // 离论：从重铸出的两张里挑一张当前真能用的，否则不使用
    if (skillId === 'wangguang_zu_lilun_use') {
        const selfInst = self ? state.generals.find(g => g.playerId === self.playerId && g.generalId === self.generalId) : undefined
        const pid = self?.playerId ?? playerId
        const scoreCard = (c: Card): number => {
            if (!selfInst) return 0
            if (isDodge(c)) return -10
            if (isSlash(c)) {
                const hit = state.generals.some(g => g.alive && g !== selfInst && isEnemy(state, g, pid)
                    && getAttackRange(selfInst, g, state.generals).inRange)
                return hit ? 80 : -10
            }
            if (isPeach(c)) return selfInst.hp < selfInst.maxHp ? 85 : -10
            if (c.name === BasicCardName.WINE) return selfInst.hand.some(x => isSlash(x)) ? 55 : -5
            if (c.category === CardCategory.EQUIPMENT) {
                const slot = (c as Card & { equipSlot?: EquipSlot }).equipSlot
                return slot && !selfInst.equip[slot] ? 78 : 50
            }
            if (c.category === CardCategory.TRICK) {
                if (c.name === TrickCardName.NEGATE) return -5
                return 62
            }
            return 20
        }
        let bestAction = has('decline') ? 'decline' : safeSkillFallback(options)
        let bestScore = 0
        for (const o of options) {
            if (!o.action.startsWith('use:') || (o as { disabled?: boolean }).disabled) continue
            const id = o.action.slice(4)
            const card = state.discard.find(c => c.id === id)
            if (!card) continue
            const s = scoreCard(card)
            if (s > bestScore) { bestScore = s; bestAction = o.action }
        }
        return bestAction
    }
    // 简远 / 沉雅：只重铸低价值牌，全是好牌就放弃
    if (skillId === 'wanglun_zu_jianyuan_confirm' || skillId === 'wanghun_zu_chenya_confirm') {
        return has('confirm') ? 'confirm' : (has('decline') ? 'decline' : safeSkillFallback(options))
    }
    // 求心·目标选类型：敌方王沦专挑他手里没有的牌类让他空过；己方选他能打的
    if (skillId === 'wanglun_zu_qiuxin_choice') {
        const owner = state.generals[(ctx.wanglun_zu_qiuxin_ownerIndex as number) ?? -1]
        const ownerHasSlash = !!owner && owner.hand.some(c => isSlash(c))
        const ownerHasTrick = !!owner && owner.hand.some(c => c.category === CardCategory.TRICK
            && c.name !== TrickCardName.NEGATE && (c as any).trickType === 'instant')
        const hostile = !!(owner && self && isEnemy(state, owner, self.playerId))
        if (hostile) {
            if (!ownerHasSlash) return has('qiuxin_slash') ? 'qiuxin_slash' : 'qiuxin_trick'
            if (!ownerHasTrick) return has('qiuxin_trick') ? 'qiuxin_trick' : 'qiuxin_slash'
            const selfHasDodge = !!self && self.hand.some(c => isDodge(c))
            if (selfHasDodge && has('qiuxin_slash')) return 'qiuxin_slash'
            return has('qiuxin_trick') ? 'qiuxin_trick' : 'qiuxin_slash'
        }
        if (ownerHasSlash && !ownerHasTrick && has('qiuxin_slash')) return 'qiuxin_slash'
        if (ownerHasTrick && !ownerHasSlash && has('qiuxin_trick')) return 'qiuxin_trick'
        if (ownerHasSlash && has('qiuxin_slash')) return 'qiuxin_slash'
        return has('qiuxin_trick') ? 'qiuxin_trick' : safeSkillFallback(options)
    }
    // 求心·奖励：能补刀先补刀，其次无中/桃园/拆顺，AOE 看双方血量
    if (skillId === 'wanglun_zu_qiuxin_reward') {
        const tIdx = (ctx.wanglun_zu_qiuxin_reward_targetIndex as number | undefined) ?? -1
        const target = state.generals[tIdx]
        const selfInst = self ? state.generals.find(g => g.playerId === self.playerId && g.generalId === self.generalId) : undefined
        if (!target?.alive) return has('decline') ? 'decline' : safeSkillFallback(options)
        const foe = !!self && isEnemy(state, target, self.playerId)
        const scoreAction = (action: string): number => {
            if (action === 'reward_slash') {
                if (!foe) return 5
                return target.hand.some(c => isDodge(c)) ? 45 : 82 - (target.hp <= 1 ? 15 : 0)
            }
            if (!action.startsWith('reward_trick:')) return -1
            const kind = action.slice('reward_trick:'.length)
            if (kind === 'draw_two') return 78
            if (!foe) {
                if (kind === 'peach_garden') return state.generals.some(g => g.alive && g !== selfInst && g.faction === selfInst?.faction && g.hp < g.maxHp) ? 72 : 20
                return kind === 'iron_chain' ? 25 : 10
            }
            if (kind === 'dismantle') return target.hand.length + Object.values(target.equip).filter(Boolean).length + target.judgeZone.length > 0 ? 58 : 5
            if (kind === 'steal') return selfInst && getAttackRange(selfInst, target, state.generals).distance <= 1 && target.hand.length > 0 ? 64 : 8
            if (kind === 'duel') return target.hand.length === 0 ? 86 : 48
            if (kind === 'fire_attack') return target.hand.length > 0 ? 52 : 5
            if (kind === 'barbarians' || kind === 'arrows') {
                const allyHurt = state.generals.some(g => g.alive && g !== selfInst && g.faction === selfInst?.faction && g.hp <= 2)
                return allyHurt ? 25 : 44 + (target.hp <= 1 ? 18 : 0)
            }
            if (kind === 'peach_garden') return state.generals.some(g => g.alive && g !== selfInst && g.faction === selfInst?.faction && g.hp < g.maxHp) ? 60 : 12
            if (kind === 'harvest') return 30
            if (kind === 'iron_chain') return 18
            return 20
        }
        let bestAction = has('decline') ? 'decline' : safeSkillFallback(options)
        let bestScore = 0
        for (const o of options) {
            if (o.action === 'decline' || (o as { disabled?: boolean }).disabled) continue
            const s = scoreAction(o.action)
            if (s > bestScore) { bestScore = s; bestAction = o.action }
        }
        return bestAction
    }
    // 剩墨·显牌：残血先桃，其次打杀，再次配杀酒
    if (skillId === 'wangmingshan_zu_shengmo_use') {
        const selfInst = self ? state.generals.find(g => g.playerId === self.playerId && g.generalId === self.generalId) : undefined
        const pid = self?.playerId ?? playerId
        if (has('use:peach') && (self?.hp ?? 9) <= 2) return 'use:peach'
        if (has('use:attack') && !!selfInst && state.generals.some(g => g.alive && g !== selfInst && isEnemy(state, g, pid))) return 'use:attack'
        if (has('use:peach')) return 'use:peach'
        if (has('use:wine') && !!selfInst && selfInst.hand.some(c => isSlash(c))) return 'use:wine'
        if (has('use:attack')) return 'use:attack'
        return has('decline') ? 'decline' : safeSkillFallback(options)
    }
    // 竭战（界赵云）：摸一张换对方一刀，血量够就当白嫖一刀的压力测试；1 血时不发
    if (skillId === 'zhaoyun_jie_jiezhan') {
        return (self?.hp ?? 0) >= 2 ? 'activate' : 'decline'
    }
    // 相谶（张裕）：三个随机技能里按通用强度表挑（有手牌优先换牌/偷牌/伤害主动技，空手优先被动保命）
    if (skillId === 'zhangyu_xiangchen_pick') {
        const zyOptions = ((ctx.options as { action: string }[] | undefined) ?? []).map((o) => o.action)
            .filter((a) => a && a !== 'decline')
        if (zyOptions.length === 0) return 'decline'
        const zyHasHand = ((self?.hand.length ?? 0) + equippedCards(self).length) > 0
        let zyPick = zyOptions[0]
        let zyScore = -Infinity
        for (const action of zyOptions) {
            const sc = borrowedSkillUtility(action, zyHasHand)
            if (sc > zyScore) { zyPick = action; zyScore = sc }
        }
        return zyPick
    }
    // 诱进（闪陆逊）：点数下限对自己也生效，手牌太少别开
    if (skillId === 'luxun_shan_yujin') {
        return (self?.hand.length ?? 0) >= 2 ? 'activate' : 'decline'
    }
    // 烈节（卫兹）：弃三张重摸并拆源，净赚，受伤后一律发动
    if (skillId === 'weizi_liejie') return 'activate'
    // 再起（界孟获）：补牌与回复都是团队收益，一律发动
    if (skillId === 'menghuo_jie_zaiqi') return 'activate'
    // 乘变（SP刘备）：手牌够多就发动（摸一张 + 延时拼点 + 视为【决斗】）
    if (skillId === 'liubei_sp_chengbian') {
        if (has('confirm') && self && self.hand.length >= 2) return 'confirm'
        return has('decline') ? 'decline' : safeSkillFallback(options)
    }
    // 谄谀（SP陆逊）：赢家只要有净收益就交换——按双方各颜色/类别手牌的保留价值差挑
    if (skillId === 'luxun_sp_chanju') {
        const cjWinner = state.generals[(ctx.luxun_sp_chanju_winnerIndex as number) ?? -1]
        const cjLoser = state.generals[(ctx.luxun_sp_chanju_loserIndex as number) ?? -1]
        if (!cjWinner?.alive || !cjLoser?.alive) return safeSkillFallback(options)
        const hit = (c: Card, action: string) => {
            if (action === 'red') return c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND
            if (action === 'black') return c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB
            if (action === 'basic') return c.category === CardCategory.BASIC
            if (action === 'trick') return c.category === CardCategory.TRICK
            if (action === 'equip') return c.category === CardCategory.EQUIPMENT
            return false
        }
        const netGain = (action: string) => {
            const gain = cjLoser.hand.filter((c) => hit(c, action))
                .reduce((n, c) => n + keepValue(c), 0)
            const loss = cjWinner.hand.filter((c) => hit(c, action))
                .reduce((n, c) => n + keepValue(c), 0)
            return gain - loss
        }
        const best = options.filter((o) => o.action !== 'decline' && netGain(o.action) > 0)
            .sort((a, b) => netGain(b.action) - netGain(a.action))[0]
        return best?.action ?? safeSkillFallback(options)
    }
    // 进趋（界王基）：候选里有敌方就用牌砸，否则摸牌
    if (skillId === 'wangji_jie_jinqu') {
        const jqCands = ((ctx.wangji_jinqu_candidates as number[] | undefined) ?? [])
            .map((i) => state.generals[i])
            .filter((g) => !!g?.alive)
        if (has('use') && jqCands.some((g) => isEnemy(state, g, playerId))) return 'use'
        return has('draw') ? 'draw' : safeSkillFallback(options)
    }
    // 秘会（SP貂蝉）：
    //  - 选敌方：自己拿摸牌/出牌/结束，把准备/判定/弃牌丢给敌人（卡其行动）；
    //  - 选队友：把摸牌/出牌/弃牌交给队友补牌输出，自己拿准备/判定/结束。
    if (skillId === 'diaochan_sp_mihui') {
        const mhPartner = state.generals[(ctx.diaochan_sp_mihui_partnerIndex as number) ?? -1]
        const mhAlly = !!mhPartner && !isEnemy(state, mhPartner, playerId)
        if (mhAlly) {
            if (has('take:prep,judge,end')) return 'take:prep,judge,end'
        } else if (has('take:draw,action,end')) {
            return 'take:draw,action,end'
        }
        return safeSkillFallback(options)
    }
    // 众信（志张角）：三项对“选择者”都是代价，挑代价最小的
    if (skillId === 'zhangjiao_zhi_zhongxin') {
        const zxOwner = state.generals[(ctx.zhangjiao_zhi_zhongxin_ownerIndex as number) ?? -1]
        const recorded = new Set(zxOwner?.zhongxinNames ?? [])
        const recordedCount = self ? self.hand.filter((c) => recorded.has(c.name)).length : 0
        if (recordedCount === 0 && has('2')) return '2'
        if (has('1') && self) {
            const usedName = String(ctx.zhangjiao_zhi_zhongxin_cardName ?? '')
            const junk = self.hand.filter((c) => c.name !== usedName)
                .sort((a, b) => lowValue(a) - lowValue(b))[0]
            if (junk && lowValue(junk) <= 50) return '1'
        }
        if (has('3')) return '3'
        return safeSkillFallback(options)
    }
    // 众信·强攻：记录的基本牌名对张角有利，挑自己手里最少的
    if (skillId === 'zhangjiao_zhi_zhongxin_name') {
        const ranked = [...options].sort((a, b) =>
            (self ? self.hand.filter((c) => c.name === a.action).length : 0)
            - (self ? self.hand.filter((c) => c.name === b.action).length : 0))
        return ranked[0]?.action ?? safeSkillFallback(options)
    }
    // 众信·删除选项：①交牌是三者里最弱的一项
    if (skillId === 'zhangjiao_zhi_zhongxin_remove') {
        return has('1') ? '1' : safeSkillFallback(options)
    }
    // 承帆（志孙权）：移除全部“志”摸等量牌，纯收益
    if (skillId === 'sunquan_zhi_chengfan_start') {
        const best = options.reduce((a, b) => (Number(b.action) > Number(a.action) ? b : a), options[0])
        return best?.action ?? safeSkillFallback(options)
    }
    // 法恩（势陈群）：令使用者摸一张或弃一张——队友摸牌，敌人弃牌
    if (skillId === 'chenqun_shi_faen') {
        const fsUser = state.generals[(ctx.chenqun_shi_faen_shiUserIndex as number) ?? -1]
        const friendly = !!fsUser && !isEnemy(state, fsUser, playerId)
        if (friendly) return has('draw') ? 'draw' : safeSkillFallback(options)
        return has('discard') ? 'discard' : safeSkillFallback(options)
    }
    // 谋弈（谋马超铁骑）：按已知手牌信息估两项收益，再推对方会挡哪项，见 decideMouyi
    if (skillId === 'machao_mou_tieqi_mouyi') {
        const decision = decideMouyi(
            state,
            playerId,
            (ctx.machao_mou_tieqi_mouyi_attackerIndex as number) ?? -1,
            (ctx.machao_mou_tieqi_mouyi_victimIndex as number) ?? -1,
            ctx.machao_mou_tieqi_mouyi_side === 'other',
        )
        if (decision && has(decision.action)) {
            pendingSkillCandidates = decision.candidates
            return decision.action
        }
        return safeSkillFallback(options)
    }
    // 竭缘（灵雎）：弃同色牌换伤害修正，手牌不够就从牌堆补一张同色牌；背水会永久砍掉另一个时机，AI 不选。
    // 攻略：加伤只在目标体力不大于自己（或斩杀线）时做，减伤只在会濒死或来袭敌人不虚时做；优先弃无用同色牌，保留桃/闪/无懈。
    if (skillId === 'lingju_jieyuan_atk' || skillId === 'lingju_jieyuan_def') {
        const ljAtk = skillId === 'lingju_jieyuan_atk'
        const ljOther = state.generals[Number((ljAtk
            ? ctx.lingju_jieyuan_targetIndex
            : ctx.lingju_jieyuan_attackerIndex) ?? -1)]
        const ljAmount = Number(ctx.lingju_jieyuan_amount ?? 1)
        const ljSelfHp = self?.hp ?? 0
        const ljColor = (self?.hand ?? []).filter((c) => ljAtk
            ? isBlackCard(c)
            : (c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND))
        const ljSafe = ljColor.filter((c) => !isDodge(c) && !isPeach(c)
            && String(c.name) !== '无懈可击')
        const ljWorth = ljAtk
            ? (!!ljOther && (ljOther.hp <= ljSelfHp || ljOther.hp <= ljAmount + 1))
            : (ljSelfHp - ljAmount <= 1 || (!!ljOther && ljOther.hp >= ljSelfHp))
        if (has('discard') && ljSafe.length > 0 && ljWorth) return 'discard'
        if (has('gain')) return 'gain'
        if (has('discard') && ljSafe.length > 0) return 'discard'
        return safeSkillFallback(options)
    }
    // 攻心（界吕蒙）：对敌方亮出的♥牌，置顶后由下家摸到——
    // 下家是己方就置顶（等于把敌方这张♥挪给自己人）；下家是敌人就弃置（既不还给目标，也不白送敌方摸到）
    if (skillId === 'lvmeng_jie_gongxin_choice') {
        const gxTarget = state.generals[(ctx.lvmeng_jie_gongxin_targetIndex as number) ?? -1]
        if (gxTarget?.alive && isEnemy(state, gxTarget, playerId)) {
            const gxSelfIdx = self ? state.generals.indexOf(self) : -1
            const gxTopToFriend = gxSelfIdx >= 0 && deckTopGoesToFriend(state, gxSelfIdx, playerId)
            if (gxTopToFriend && has('top')) return 'top'
            return has('discard') ? 'discard' : 'top'
        }
        return has('discard') ? 'discard' : 'top'
    }
    // 维律（向宠）：废除一个装备栏，令队友拿对应装备并回 1 血。
    // 选栏原则：牌堆里真有这类装备、自己那个栏空着（不浪费已穿的）、别挑已经废除的。
    if (skillId === 'xiangchong_weilv') {
        const slotOk = options.find((option) => {
            const raw = option.action as string | undefined
            if (!raw || raw === 'decline') return false
            const slot = raw as EquipSlot
            const deckHas = state.deck.some((c) => c.category === CardCategory.EQUIPMENT && c.equipSlot === slot)
            const mineEmpty = !self?.equip?.[slot]
            return deckHas && mineEmpty
        })
        return slotOk ? slotOk.action : safeSkillFallback(options)
    }
    // 清政（桓阶）：残血体力 1 优先回复，手牌 1 优先摸牌，装备区空先补装备；
    // X=3 时三前提全中，按同等优先级选收益最高项（技能会刷新并解锁本回合手牌不限次数）。
    if (skillId === 'huanjie_qingzheng') {
        const qx = Math.max(1, Number(ctx.huanjie_qingzheng_x ?? 1))
        const qHp = self?.hp ?? 0
        const qMax = self?.maxHp ?? qHp
        const qEquip = self ? Object.values(self.equip ?? {}).filter(Boolean).length : 0
        const qWounded = qHp < qMax
        if (has('heal') && qHp <= 1 && qWounded) return 'heal'
        if (has('draw') && (self?.hand.length ?? 0) <= 1) return 'draw'
        if (has('equip') && qEquip === 0) return 'equip'
        const qScore: Record<string, number> = {
            heal: qWounded ? 72 + qx * 4 : 0,
            draw: 58 + qx * 5,
            equip: qEquip === 0 ? 64 : 30 + qx * 2,
        }
        const qBest = options.filter((o) => o.action in qScore)
            .sort((a, b) => (qScore[b.action] ?? 0) - (qScore[a.action] ?? 0))[0]
        if (qBest) return qBest.action
        return safeSkillFallback(options)
    }
    // 谏立（桓阶）：受牌者只在射程内有敌人时才值得出这张【杀】——结算里 victim 取
    // 「距离内最低血」，射程里只剩自己人时这一刀会砍向队友；不用则要对发起者造成 1 点伤害，
    // 发起者是敌人时白赚，是队友时只能两害取轻。
    if (skillId === 'huanjie_jianli_use') {
        const use = options.find((option) => {
            if (!option.action.startsWith('use:')) return false
            const chosen = self?.hand.find((card) => card.id === option.action.slice(4))
            if (!chosen) return false
            return state.generals.some((g) => g && g.alive && isEnemy(state, g, playerId)
                && !!self && getAttackRange(self, g, state.generals).inRange)
        })
        if (use) return use.action
        return has('give_up') ? 'give_up' : safeSkillFallback(options)
    }
    // 平讨（闪孙坚）的二选一：给一张牌（引擎自动交点数最小的手牌），或让对方视为对我们使用一张【杀】。
    // 对方是敌人时先给废牌；没有废牌、有闪且体力够，就宁可接这一刀。队友发动的则给牌——
    // 让他下一张【杀】多一个目标，比我们白挨一刀划算。
    if (skillId === 'sunjian_shan_pingtao_choice') {
        const ptOwner = state.generals[(ctx.sunjian_shan_pingtao_ownerIndex as number) ?? -1]
        const ownerIsEnemy = !!ptOwner?.alive && isEnemy(state, ptOwner, playerId)
        const hasDodge = (self?.hand ?? []).some((c) => isDodge(c))
        const hasJunk = (self?.hand ?? []).some((c) => keepValue(c) <= 64)
        if (ownerIsEnemy) {
            if (hasJunk) return 'give'
            if (hasDodge && (self?.hp ?? 1) >= 2) return 'slash'
            return has('give') ? 'give' : 'slash'
        }
        return has('give') ? 'give' : 'slash'
    }
    // 定叛（步骘）的二选一：被丢两张牌，或收回全部装备并吃 1 点伤害。
    // 引擎丢牌是「手牌优先、不足才动手牌区」，且按点数从低到高挑，所以真实代价 = 手牌+装备里最低的两张。
    if (skillId === 'buzhi_dingpan_choice') {
        const equips = Object.values(self?.equip ?? {}).filter((c): c is Card => !!c)
        const discardCost = [...(self?.hand ?? []), ...equips]
            .sort((a, b) => keepValue(a) - keepValue(b))
            .slice(0, 2)
            .reduce((sum, c) => sum + keepValue(c), 0)
        const equipCost = equips.reduce((sum, c) => sum + keepValue(c), 0)
        // 1 点伤害大约折一张高价值牌；只剩 1 血时不能拿命换，宁可丢牌。
        const hpCost = (self?.hp ?? 1) <= 1 ? 120 : 60
        return equipCost + hpCost <= discardCost ? 'dingpan_recall' : 'dingpan_discard'
    }
    // 奋剑（族陈泰）：三个比较项按「射程关系」列出，正常只会剩一个可用项，直接选它。
    if (skillId === 'chentai_zu_fenjian_choice') {
        const fj = options.find((o) => o.action !== 'cancel' && o.action !== 'decline')
        return fj?.action ?? safeSkillFallback(options)
    }
    // 急攻（界郭图逢纪）：有输出空间就摸三张，否则少摸降低弃牌与不回血风险
    if (skillId === 'guotu_jie_jigong') {
        if (!has('draw3')) return safeSkillFallback(options)
        const canDeal = !!self && state.generals.some(g => g?.alive
            && isEnemy(state, g, playerId)
            && getAttackRange(self, g, state.generals).inRange)
        return canDeal ? 'draw3' : 'draw1'
    }
    // 馈珠（李肃）：优先移去“珠”泄压；只有能补刀残血敌人时才选伤害
    if (skillId === 'lisu_kuizhu_option') {
        const victims = (ctx.lisu_kuizhu_option_victims as number[]) ?? []
        const lethalEnemy = victims.some((i) => {
            const g = state.generals[i]
            return !!g?.alive && isEnemy(state, g, playerId) && g.hp <= 1
        })
        if (lethalEnemy && has('damage')) return 'damage'
        if (has('pearl')) return 'pearl'
        return has('damage') ? 'damage' : safeSkillFallback(options)
    }
    // 高视（族杨修）：引擎只会为能用的亮出牌发问（桃不满血、无中生有、装备），用了就是净赚
    if (skillId === 'yangxiu_zu_gaoshi_use') {
        return has('use') ? 'use' : safeSkillFallback(options)
    }
    // 帝力（神孙权）：尽量多失去技能（引擎优先失去驭衡的临时技能），换取圣质/权道/持纲
    if (skillId === 'sunquan_shen_dianli') {
        for (const pick of ['dianli_3', 'dianli_2', 'dianli_1']) {
            if (has(pick)) return pick
        }
        return 'dianli_0'
    }
    // 见机（族王广）：两项效果都是纯收益，能全拿就全拿
    if (skillId === 'wangguang_zu_jianji') {
        if (has('both')) return 'both'
        if (has('slash')) return 'slash'
        return 'draw'
    }
    // 十计（周不疑）：优先声明伤害类锦囊，其余按收益排序
    if (skillId === 'zhoubuyi_shiji') {
        for (const name of [
            TrickCardName.BARBARIANS, TrickCardName.ARROWS, TrickCardName.DUEL,
            TrickCardName.FIRE_ATTACK, TrickCardName.BORROW_SWORD, TrickCardName.DISMANTLE,
            TrickCardName.STEAL, TrickCardName.IRON_CHAIN,
        ]) {
            if (has(name)) return name
        }
        return 'decline'
    }
    // 四论（周不疑）：能置于场上就置于场上，否则沉底避免资敌
    if (skillId === 'zhoubuyi_silun_place') {
        if (has('field')) return 'field'
        if (has('bottom')) return 'bottom'
        return has('top') ? 'top' : safeSkillFallback(options)
    }
    // 水淹七军（爬塔锦囊）：血见底就弃装备保命，装备值钱时宁可吃这 1 点伤害
    if (skillId === 'rogue_shuiyan') {
        if (!self) return safeSkillFallback(options)
        const syEquips = equippedCards(self)
        const syWorth = syEquips.reduce((sum, c) => sum + equipCardValue(c), 0)
        if (self.hp <= 2) return has('discard_equips') ? 'discard_equips' : 'take_damage'
        if (syEquips.length >= 2 || syWorth >= 90) return has('take_damage') ? 'take_damage' : 'discard_equips'
        return has('discard_equips') ? 'discard_equips' : 'take_damage'
    }
    // 趁火打劫（爬塔锦囊）：血见底或亮出来的是废牌就交牌，否则吃 1 点伤害
    if (skillId === 'rogue_chenhuo') {
        if (!self) return safeSkillFallback(options)
        const chShown = self.hand.find((c) => c.id === String(ctx.rogue_chenhuo_cardId ?? ''))
        if (self.hp <= 1) return has('give') ? 'give' : 'take_damage'
        if (chShown && keepValue(chShown) <= 55) return has('give') ? 'give' : 'take_damage'
        return has('take_damage') ? 'take_damage' : 'give'
    }
    // 坚白（族陆郁生）：保留总价值最高的那个花色，其余手牌重铸
    if (skillId === 'luyusheng_zu_jianbai') {
        const jbHand = self?.hand ?? []
        let jbBest = options[0]?.action ?? 'decline'
        let jbBestScore = -Infinity
        for (const opt of options) {
            const suit = opt.action.startsWith('keep:') ? opt.action.slice(5) : ''
            const score = jbHand
                .filter((c) => String(c.suit) === suit)
                .reduce((sum, c) => sum + keepValue(c), 0)
            if (score > jbBestScore) {
                jbBestScore = score
                jbBest = opt.action
            }
        }
        return jbBest
    }
    // 拾昔（族陆郁生）：优先把高价值单目标锦囊（无中生有/顺手牵羊/决斗…）印出来；
    // 代价是该花色全部手牌，张数越多越亏，太贵就放弃。
    if (skillId === 'luyusheng_zu_shixi') {
        const sxOrder = ['draw_two', 'steal', 'duel', 'fire_attack', 'dismantle', 'borrow_sword']
        const sxRecs = self?.shixiRecords ?? []
        let sxBest = ''
        let sxBestScore = -Infinity
        for (const opt of options) {
            if (!opt.action.startsWith('shixi_')) continue
            const suit = opt.action.slice(6)
            const rec = sxRecs.find((r) => r.suit === suit)
            if (!rec) continue
            const rank = sxOrder.indexOf(rec.name)
            if (rank < 0) continue
            const cost = self ? self.hand.filter((c) => String(c.suit) === suit).length : 1
            const score = (6 - rank) * 10 - cost * 12
            if (score > sxBestScore) {
                sxBestScore = score
                sxBest = opt.action
            }
        }
        if (sxBest && sxBestScore > 0) return sxBest
        return has('decline') ? 'decline' : (sxBest || options[0]?.action || 'decline')
    }
    // 绝围（族陆景）：成为伤害牌目标且残血时弃装备自保（令此牌无效）；自己用伤害牌则重铸装备追加输出
    if (skillId === 'lujing_zu_juewei') {
        const jwIncoming = ctx.lujing_zu_juewei_incoming === true
        if (jwIncoming && self && self.hp <= 2 && has('void')) return 'void'
        if (has('recast')) return 'recast'
        if (has('void')) return 'void'
        return has('decline') ? 'decline' : (options[0]?.action ?? 'decline')
    }
    // 款曲（族陆昙）：挑能让自己「手牌数＝体力值」拿到偷牌＋转嫁剩余项的项组合；
    // 残血避免吃伤害项，满血时引擎已隐藏回血项。评分取正才发动，否则放弃。
    if (skillId === 'lutan_zu_kuqu') {
        if (!self) return safeSkillFallback(options)
        const qkHand = self.hand.length
        const qkHp = self.hp
        const qkMax = self.maxHp
        let qkBest = 'decline'
        let qkBestScore = 0
        for (const opt of options) {
            const act = opt.action
            if (act === 'decline') continue
            const items = [...new Set(act.split('').map(Number).filter((n) => n >= 1 && n <= 3))]
            if (items.length === 0 || items.length > 2) continue
            let hp = qkHp
            let score = 0
            // 项按 1→2→3 顺序执行
            if (items.includes(2)) {
                hp -= 1
                score -= qkHp <= 2 ? 30 : 8
            }
            if (items.includes(3)) {
                if (hp < qkMax) { hp += 1; score += 12 } else score -= 50
            }
            if (hp <= 0) continue
            let reachable = false
            if (items.includes(1)) {
                for (let d = 0; d <= Math.min(2, qkHand); d += 1) {
                    if (qkHand - d === hp) reachable = true
                }
            } else {
                reachable = qkHand === hp
            }
            if (reachable) {
                score += 60
                const remain = [1, 2, 3].filter((i) => !items.includes(i))
                if (remain.includes(2)) score += 14
                if (remain.includes(1)) score += 6
                if (remain.includes(3)) score -= 4
            }
            if (score > qkBestScore) {
                qkBestScore = score
                qkBest = act
            }
        }
        return qkBest
    }
    // 离叛（承许攸）：变更到同势力角色最多的势力，摸牌数与后续反噬人数都由它决定
    if (skillId === 'xuyou_cheng_lipan') {
        let best = 'decline'
        let bestCount = -1
        for (const opt of options) {
            if (opt.action === 'decline') continue
            const count = state.generals.filter(g => g.alive && kingdomOf(g) === opt.action).length
            if (count > bestCount) {
                bestCount = count
                best = opt.action
            }
        }
        return best
    }
    // 玄注（陆凯）：优先伤害与控制，其次补牌，最后才是回复手段
    if (skillId === 'lukai_xuanzhu_name') {
        if (self && self.hp <= 1 && has(BasicCardName.PEACH)) return BasicCardName.PEACH
        const order: string[] = [
            BasicCardName.ATTACK, TrickCardName.DUEL, TrickCardName.STEAL, TrickCardName.DISMANTLE,
            TrickCardName.FIRE_ATTACK, TrickCardName.DRAW_TWO, TrickCardName.BORROW_SWORD,
            BasicCardName.FIRE_SLASH, BasicCardName.THUNDER_SLASH, BasicCardName.PEACH, BasicCardName.WINE,
        ]
        for (const name of order) {
            if (has(name)) return name
        }
        return safeSkillFallback(options)
    }
    // 文灿（郤正）：被点名者手牌富余时弃两张，否则直接放行（只让郤正打得更远）
    if (skillId === 'xizheng_wenkan') {
        const spare = (self?.hand.length ?? 0) - (self?.hp ?? 0)
        if (has('discard') && spare >= 2) return 'discard'
        if (has('allow')) return 'allow'
        return safeSkillFallback(options)
    }
    // 佐军（谋沮授）：体力充裕时失去1点体力强行用牌，否则标记蓄牌
    if (skillId === 'jushou_mou_zuojun_choose') {
        return self && self.hp >= 3 ? 'use' : 'tag'
    }
    if (skillId === 'lvbu_jing_zhanshen') {
        // 战神：优先伤害与多目标，其次多摸牌，最后才是多出一杀
        for (const pick of ['2', '3', '4', '1']) {
            if (has(pick)) return pick
        }
        return 'decline'
    }
    if (skillId === 'ganning_jie_fenwei') {
        // 伤害锦囊保住己方；桃园/五谷让敌方拿不到增益；其余多目标锦囊也按保护己方处理
        const fenweiTrick = ctx.ganning_jie_fenwei_trickName as string | undefined
        const beneficial = fenweiTrick === TrickCardName.PEACH_GARDEN || fenweiTrick === TrickCardName.HARVEST
        // 先看有没有「一次豁免己方所有人」：逐个点最容易漏人，能一次点完就一次点完
        if (!beneficial && options.some((opt) => opt.action === 'allFriendly')) return 'allFriendly'
        for (const opt of options) {
            if (opt.action === 'decline' || opt.action === 'allFriendly') continue
            const g = state.generals[Number(opt.action)]
            if (!g) continue
            const friendly = !isEnemy(state, g, playerId)
            if (beneficial ? !friendly : friendly) return opt.action
        }
        return 'decline'
    }
    // 善刀（田畴）：取牌时优先搬走目标的关键装备，没有再随机取手牌
    if (skillId === 'tianchou_shandao_pick') {
        const sdTarget = state.generals[((ctx.tianchou_shandao_pick_queue as number[] | undefined)?.[0]) ?? -1]
        if (sdTarget) {
            const sdEquips = options
                .filter((o) => o.action.startsWith('equip:'))
                .map((o) => ({ o, card: Object.values(sdTarget.equip).find((c) => c?.id === o.action.slice(6)) }))
                .filter((x): x is { o: { action: string; label: string }; card: Card } => !!x.card)
                .sort((a, b) => equipCardValue(b.card) - equipCardValue(a.card))
            if (sdEquips.length > 0) return sdEquips[0].o.action
        }
        return has('hand') ? 'hand' : options[0]?.action ?? 'decline'
    }
    // 讽言（丁夫人）：优先交牌模式（稳定偷一手牌），无合法选项时再出杀；不选取消
    if (skillId === 'dingfuren_fengyan_mode') {
        if (has('hand')) return 'hand'
        if (has('slash')) return 'slash'
        return 'decline'
    }
    // 秉正（董允）：目标手牌多于体力就让他弃一张（推回体力值自己还能白摸一张），否则让他摸
    if (skillId === 'dongyun_bingzheng') {
        const bzTarget = state.generals[(ctx.dongyun_bingzheng_targetIndex as number) ?? -1]
        if (bzTarget && bzTarget.hand.length > bzTarget.hp) return 'discard'
        return has('draw') ? 'draw' : safeSkillFallback(options)
    }
    // 周旋（陈登）：自己手里还留着【杀】就记录【闪】，这个出牌阶段就能逼对方出闪换牌
    if (skillId === 'chendeng_zhouxuan_record') {
        const zxNames = self?.hand.map((c) => String(c.name)) ?? []
        if (zxNames.includes(String(BasicCardName.ATTACK))) return 'dodge'
        if (zxNames.includes(String(BasicCardName.DODGE)) || zxNames.includes(String(BasicCardName.PEACH))) return 'dodge'
        return has('trick') ? 'trick' : safeSkillFallback(options)
    }
    // 荐言（界徐庶）：按「牌堆第一张符合条件的牌」估值，而不是按类别平均价值拍脑袋
    if (skillId === 'xushu_jianyan_kind') {
        const jyValue = (action: string): number => {
            const first = state.deck.find((c) => {
                if (action === 'red' || action === 'black') {
                    const red = c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND
                    return red === (action === 'red')
                }
                if (action === 'basic') return c.category === CardCategory.BASIC
                if (action === 'trick') return c.category === CardCategory.TRICK
                if (action === 'equipment') return c.category === CardCategory.EQUIPMENT
                return false
            })
            return first ? staticKeepValue(first) : -1
        }
        let jyBest: string | undefined
        let jyBestValue = -1
        for (const opt of options) {
            if (opt.action === 'decline') continue
            const v = jyValue(opt.action)
            if (v > jyBestValue) { jyBestValue = v; jyBest = opt.action }
        }
        return jyBest ?? 'decline'
    }
    // 莽伏（SP陈宫）：被敌人取牌时体力够 3 就多给一张（自己能拿到的牌也更多），否则只给一张
    if (skillId === 'chengong_sp_mangfu') {
        const mfUser = state.generals[state.activeGeneralIndex]
        if (!mfUser || !isEnemy(state, mfUser, playerId)) return 'decline'
        if ((self?.hp ?? 0) >= 3) return has('take2') ? 'take2' : has('take1') ? 'take1' : 'decline'
        return has('take1') ? 'take1' : 'decline'
    }
    const slack = options.length > 0 && options[options.length - 1].action === 'draw'
    // 渐专（谋曹爽）：能拆到牌就先拆敌人，否则摸牌
    if (skillId === 'caoshuang_mou_jianzhuan') {
        const jzX = Math.max(1, (ctx.caoshuang_mou_jianzhuan_activateCount as number) ?? 1)
        const richestFoe = state.generals
            .filter(g => g?.alive && isEnemy(state, g, playerId))
            .sort((a, b) => b.hand.length - a.hand.length)[0]
        if (has('jianzhuan_1') && richestFoe && richestFoe.hand.length >= jzX) return 'jianzhuan_1'
        if (has('jianzhuan_2')) return 'jianzhuan_2'
        if (has('jianzhuan_3')) return 'jianzhuan_3'
        if (has('jianzhuan_4')) return 'jianzhuan_4'
        return 'decline'
    }
    // 覆斗（谋曹爽）：摸牌项直接发动；失去体力项只在体力充足时做
    if (skillId === 'caoshuang_mou_fudou') {
        if (!has('confirm')) return safeSkillFallback(options)
        if ((ctx.caoshuang_mou_fudou_mode as string) === 'loseHp' && self && self.hp <= 1) return 'decline'
        return 'confirm'
    }
    // 百出（族荀攸）：受伤时回复体力，否则摸一张
    if (skillId === 'xunyou_zu_baichu_choice') {
        if (has('heal') && self && self.hp < self.maxHp) return 'heal'
        return has('draw') ? 'draw' : safeSkillFallback(options)
    }
    // 蹈节（族荀攸 / 族荀采 / 族荀谌）：高血线先崩血保住【蹈节】；1-2 血时优先失去【蹈节】，避免丢掉主技能
    if (skillId === 'xunyou_zu_daojie' || skillId === 'xunyu_zu_daojie' || skillId === 'xuncai_zu_daojie' || skillId === 'xunchen_zu_daojie'
        || skillId === 'xunshi_zu_daojie' || skillId === 'xunshu_zu_daojie' || skillId === 'xunguan_zu_daojie'
        || skillId === 'xunshuang_zu_daojie' || skillId === 'xuncan_zu_daojie') {
        // 族荀粲：场上已无异性能挂【分钗】时，分钗会让所有判定变黑桃，优先借蹈节丢掉分钗
        if (self && skillId === 'xuncan_zu_daojie' && has('loseSkill:xuncan_zu_fenchai')) {
            const selfDef = getGeneralById(self.generalId)
            const hasOppositeAlive = state.generals.some((g) => g.alive && g !== self
                && !!selfDef && getGeneralById(g.generalId)?.gender !== selfDef.gender)
            if (!hasOppositeAlive) return 'loseSkill:xuncan_zu_fenchai'
        }
        if (self && self.hp <= 2 && has('loseSkill')) return 'loseSkill'
        if (has('loseHp')) return 'loseHp'
        return safeSkillFallback(options)
    }
    // 烈誓（族荀采）：优先执行没有损失的项；都不免费时按掉血/弃牌成本选最小损失
    if (skillId === 'xuncai_zu_lieshi' || skillId === 'xuncai_zu_lieshi_choice') {
        if (self) {
            const lieshiChoice = pickLieshiChoice(self, options as { action: string; disabled?: boolean }[])
            if (lieshiChoice) return lieshiChoice
        }
        return safeSkillFallback(options)
    }
    // 佯疾（族荀爽）：手里有能安全打出的牌就发动；引擎对无目标牌会选第一个其他角色，
    // 如果他是队友，则避开【杀】与单体锦囊，避免为多出一张牌误伤队友。
    if (skillId === 'xunshuang_zu_banji') {
        if (!has('confirm')) return safeSkillFallback(options)
        const curSelf = self
        if (!curSelf) return 'decline'
        const firstOther = state.generals.find((g) => g.alive && g !== curSelf)
        const canTarget = !!firstOther && isEnemy(state, firstOther, playerId)
        const safeToUse = curSelf.hand.some((c) => c.category === CardCategory.EQUIPMENT
            || c.name === BasicCardName.PEACH
            || c.name === BasicCardName.WINE
            || c.name === TrickCardName.DRAW_TWO
            || c.name === TrickCardName.BARBARIANS
            || c.name === TrickCardName.ARROWS
            || c.name === TrickCardName.PEACH_GARDEN
            || (canTarget && (isSlash(c) || c.category === CardCategory.TRICK)))
        return safeToUse ? 'confirm' : 'decline'
    }
    // 佯疾贴乐：只有当前回合角色是敌方时才贴；否则会把乐贴到自己头上。
    if (skillId === 'xunshuang_zu_banji_le') {
        if (!has('confirm')) return safeSkillFallback(options)
        const cur = state.generals[state.activeGeneralIndex ?? -1]
        return cur?.alive && isEnemy(state, cur, playerId) ? 'confirm' : 'decline'
    }
    // 定安（族荀彧）后续：残血斩杀打伤害；对方同名牌多时令其弃同名牌。
    if (skillId === 'xunyu_zu_dingan_2') {
        const victim = state.generals[(ctx.xunyu_zu_dingan_targetIndex as number) ?? -1]
        // 受害者是队友时：能弃同名牌就不打伤害；只有打伤害时才不得已执行
        if (self && victim && victim.faction === self.faction && has('discard')) return 'discard'
        const pick = pickDinganFollowUpChoice(victim, options as { action: string; disabled?: boolean }[])
        return pick ?? safeSkillFallback(options)
    }
    // 抚宁（族荀彧）：能同色回血、凑够补牌阈值或转给队友时都发动；每轮只触发一次，放弃就没了。
    if (skillId === 'xunyu_zu_funing') {
        if (!has('confirm')) return safeSkillFallback(options)
        const selfIdx = self ? state.generals.indexOf(self) : -1
        const plan = selfIdx >= 0 ? pickFuningPlan(state, selfIdx) : null
        return plan ? 'confirm' : 'decline'
    }
    // 熨身（族荀粲）：队友回血后让队友冰杀自己触伤神；对敌人则冰杀敌人。
    if (skillId === 'xuncan_zu_fushen_mode') {
        const selfIdx = self ? state.generals.indexOf(self) : -1
        const targetIdx = self?.fushenTarget ?? -1
        if (selfIdx >= 0 && targetIdx >= 0) {
            const mode = pickFushenMode(state, selfIdx, targetIdx)
            if (mode && has(mode)) return mode
        }
        return safeSkillFallback(options)
    }
    // 悍勇（兀突骨）：已受伤时使用南蛮/万箭/普杀，二选一（背水要额外吃燃标记，不主动开）。
    // 残血/缺牌先摸两张保命；体力健康且敌方有残血（≤2）时加伤收割。
    if (skillId === 'wutugu_hanyong') {
        const hySelf = self
        const hyHp = hySelf?.hp ?? 0
        const hyHand = hySelf?.hand.length ?? 0
        const hyFoes = state.generals.filter(g => g.alive && isEnemy(state, g, hySelf?.playerId ?? ''))
        const hyCanFinish = hyFoes.some(g => g.hp <= 2)
        const hyWantDraw = hyHp <= 2 || hyHand <= 1 || !hyCanFinish
        if (hyWantDraw && has('draw')) return 'draw'
        if (hyCanFinish && has('damage')) return 'damage'
        if (has('draw')) return 'draw'
        if (has('damage')) return 'damage'
        return safeSkillFallback(options)
    }
    // 刚烈（谋夏侯惇）：有牌可拆就先拆（黑色还能追加1点伤害），没牌可拆就直接打1点
    if (skillId === 'xiahoudun_mou_ganglie') {
        const gmSource = state.generals[(ctx.xiahoudun_ganglie_mouSourceIndex as number) ?? -1]
        const gmOwner = state.generals[(ctx.xiahoudun_ganglie_mouOwnerIndex as number) ?? -1]
        // 判定区的牌不属于该角色：「一张牌」只算手牌 + 装备区
        const gmHasCards = (g: typeof gmSource): boolean => !!g && (g.hand.length > 0
            || Object.values(g.equip).some(Boolean))
        if (has('ganglie_mou_option1') && (gmHasCards(gmSource) || gmHasCards(gmOwner))) {
            return 'ganglie_mou_option1'
        }
        if (has('ganglie_mou_option2')) return 'ganglie_mou_option2'
        return safeSkillFallback(options)
    }
    // 解围（谋曹仁）：需要翻回过牌/血线吃紧时选翻面；护甲充足时继续叠甲
    if (skillId === 'caoren_mou_jiewei') {
        const jwArmor = self?.armorPoints ?? 0
        if (jwArmor >= 2 && has('armor')) return 'armor'
        if (has('flip') && (self?.hp ?? 1) <= 2) return 'flip'
        if (has('flip') && (self?.hand.length ?? 0) <= 1) return 'flip'
        if (has('flip') && jwArmor >= 1) return 'flip'
        if (has('armor')) return 'armor'
        if (has('flip')) return 'flip'
        return safeSkillFallback(options)
    }
    // 追命（转马超）：二选一声明颜色，默认声明红色（引擎按展示牌颜色判定是否命中）
    if (skillId === 'machao_shan_zhuiming') {
        if (has('red')) return 'red'
        if (has('black')) return 'black'
        return 'decline'
    }
    // 却敌（文鸯）：能打伤害时优先加伤；两项都选只在体力上限充足时做
    if (skillId === 'wenyang_quedi') {
        const qdTarget = state.generals[(ctx.wenyang_quedi_targetIndex as number) ?? -1]
        if (!qdTarget?.alive) return 'decline'
        const basics = self?.hand.filter(c => c.category === CardCategory.BASIC).length ?? 0
        if (has('both') && (self?.maxHp ?? 0) > 3 && basics > 0) return 'both'
        if (has('bonus') && basics > 0 && (qdTarget.hp <= 2 || qdTarget.hand.length <= 1)) return 'bonus'
        if (has('gain')) return 'gain'
        if (has('bonus')) return 'bonus'
        return 'decline'
    }
    // 义绝（界关羽）：令目标回复体力是代价，只对己方发动
    if (skillId === 'guanyu_jie_yijue_heal') {
        const yjHeal = state.generals[(ctx.guanyu_jie_yijue_healIndex as number) ?? -1]
        if (yjHeal?.alive && !isEnemy(state, yjHeal, playerId)) return 'heal'
        return 'decline'
    }
    // 素俭（邓芝）：超出手牌上限时才把本回合未获得的牌分给队友
    if (skillId === 'dengzhi_sujian') {
        if (!self) return 'decline'
        const sjEligible = (ctx.dengzhi_sujian_eligibleIds as string[]) ?? []
        const overLimit = self.hand.length > self.hp
        const hasAlly = state.generals.some(g => g.alive && g !== self && !isEnemy(state, g, playerId))
        return sjEligible.length > 0 && overLimit && hasAlly ? 'sujian_give' : 'decline'
    }
    // 极略·集智（神司马懿）：1 枚“忍”换一张牌，直接选
    if (skillId === 'simayi_shen_jizhi') {
        return has('jizhi') ? 'jizhi' : 'decline'
    }
    // 评鉴（界许劭）：优先拿锁定技（自动生效），实在没有就选第一个访客技能
    if (skillId === 'xushao_jie_pingjian') {
        const pjjWanted = ['zhangfei_paoxiao', 'lvbu_wushuang', 'machao_mashu', 'pangde_mashu',
            'jiaxu_weimu', 'zhugeliang_kongcheng', 'caocao_jianxiong', 'zhaoyun_longdan']
        for (const want of pjjWanted) {
            const hit = options.find((o) => o.action.endsWith(`:${want}`))
            if (hit) return hit.action
        }
        return safeSkillFallback(options)
    }
    // 评鉴（界许劭）：移去该访客还能顺手摸一张，默认选它
    if (skillId === 'xushao_jie_pingjian_remove') {
        return has('removeSelf') ? 'removeSelf' : safeSkillFallback(options)
    }
    // 乱斗版扩展（九）：新增武将的选项决策
    if (skillId === 'sunluyu_mumu') {
        if (has('discard') && self
            && state.generals.some(g => g.alive && g !== self && isEnemy(state, g, playerId) && equippedCards(g).length > 0)) {
            return 'discard'
        }
        if (has('gainArmor') && self && self.hand.filter(c => isSlash(c)).length <= 1) return 'gainArmor'
        return 'decline'
    }
    if (skillId === 'baoxin_yimou') {
        // 毅谋：队友受伤选递牌+摸牌（便于团队传递关键牌）；自己受伤选补杀续募讨；
        // 敌人受伤不白送牌：只有其外已无其他敌人（只能把牌交给我方）时才逼其递牌。
        const byTargetIdx = Number(ctx.baoxin_yimou_targetIndex ?? -1)
        const byTarget = state.generals[byTargetIdx]
        const byIsSelf = !!byTarget && byTarget === self
        const byIsEnemy = !!byTarget && !byIsSelf && isEnemy(state, byTarget, playerId)
        const byCanGive = !!byTarget && byTarget.alive && byTarget.hand.length > 0
        const byDeckHasSlash = state.deck.some(c => isSlashName(String(c.name)))
        const byHasGiveRecipient = state.generals.some(g => g.alive && g !== byTarget && !isEnemy(state, g, playerId))
        const byOtherEnemyAlive = state.generals.some(g => g.alive && g !== byTarget
            && g !== self && isEnemy(state, g, playerId))
        if (byIsSelf) {
            if (has('gainSlash')) return 'gainSlash'
            if (has('giveDraw') && byCanGive && byHasGiveRecipient) return 'giveDraw'
        } else if (byIsEnemy) {
            if (has('giveDraw') && byCanGive && !byOtherEnemyAlive) return 'giveDraw'
            if (has('decline')) return 'decline'
        } else if (has('giveDraw') && byCanGive && byHasGiveRecipient) {
            return 'giveDraw'
        }
        if (has('gainSlash') && byDeckHasSlash) return 'gainSlash'
        if (has('decline')) return 'decline'
        return safeSkillFallback(options)
    }
    if (skillId === 'yujin_mou_jieyue_give') {
        // 节钺：目标可以交一张牌给于禁——只交给友方，且优先交保留价值最低的牌；
        // 于禁是敌人时直接拒绝，绝不把牌送给对面。
        const jyOwner = state.generals[Number(ctx.yujin_mou_jieyue_ownerIndex ?? -1)]
        if (!self || !jyOwner?.alive || isEnemy(state, jyOwner, playerId)) {
            return has('decline') ? 'decline' : safeSkillFallback(options)
        }
        const jyCards = self
            ? [...self.hand, ...Object.values(self.equip).filter((c): c is Card => !!c)]
            : []
        const jyGive = options
            .filter(o => o.action.startsWith('give:'))
            .map(o => ({ o, c: jyCards.find(c => c.id === o.action.slice(5)) }))
            .filter((x): x is { o: { action: string; label: string }; c: Card } => !!x.c)
            .sort((a, b) => keepValue(a.c) - keepValue(b.c))
        if (jyGive.length > 0) return jyGive[0].o.action
        return has('decline') ? 'decline' : safeSkillFallback(options)
    }
    if (skillId === 'chengyu_shefu') {
        // 设伏牌名：己方核心被压（队友残血）先伏【杀】保核；
        // 敌方已成残血收割线则伏【闪】帮己方强命；其余默认伏【杀】。
        const cyFoes = state.generals.filter(g => g.alive && isEnemy(state, g, self?.playerId ?? '') && g !== self)
        const cyMates = state.generals.filter(g => g.alive && !isEnemy(state, g, self?.playerId ?? '') && g !== self)
        const mateDanger = !!self && (self.hp <= 2 || cyMates.some(g => g.hp <= 2))
        const foeLow = cyFoes.some(g => g.hp <= 2)
        const order = mateDanger
            ? ['attack', 'dodge', 'peach', 'negate', 'duel', 'draw_two', 'steal', 'dismantle']
            : foeLow
                ? ['dodge', 'attack', 'peach', 'negate', 'duel', 'draw_two', 'steal', 'dismantle']
                : ['attack', 'dodge', 'peach', 'negate', 'duel', 'draw_two', 'steal', 'dismantle']
        for (const nm of order) {
            if (has(nm)) return nm
        }
        return safeSkillFallback(options)
    }
    if (skillId === 'lusu_jing_tamo') {
        if (has('decline')) return 'decline'
        return safeSkillFallback(options)
    }
    if (skillId === 'sunchen_shi_nigu_give') {
        if ((self?.hand.length ?? 0) <= 2 && has('decline')) return 'decline'
        return has('give') ? 'give' : 'decline'
    }
    if (skillId === 'xunyu_jieming') {
        // 节命：
        // 选项1收益 = 手牌少的己方补到 X，或手牌超多的敌方被弃到 X（X=min(体力上限,5)）；
        // 选项2收益 = 己方摸两张 + 目标摸完后手牌仍小于体力上限时自己再摸一张。
        const jmCands = ((ctx.xunyu_jieming_candidates as number[]) ?? [])
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => g?.alive)
        let jmBest1 = 0
        let jmBest2 = 0
        for (const { i, g } of jmCands) {
            const friendly = g === self || !isEnemy(state, g, playerId)
            const x = Math.min(g.maxHp, 5)
            if (friendly) {
                jmBest1 = Math.max(jmBest1, x - g.hand.length)
                jmBest2 = Math.max(jmBest2, 2 + (g.hand.length + 2 < g.maxHp ? 1 : 0))
            } else {
                jmBest1 = Math.max(jmBest1, g.hand.length - x)
            }
        }
        if (jmBest1 > 0 && jmBest1 >= jmBest2 && has('mode1')) return 'mode1'
        if (has('mode2')) return 'mode2'
        if (has('mode1')) return 'mode1'
        return safeSkillFallback(options)
    }
    if (skillId === 'chengyu_shefu_negate' || skillId === 'chengyu_sp_shefu_negate') {
        return has('confirm') ? 'confirm' : 'decline'
    }
    // 急辩（谋蒋干）：手牌点数小才多摸；点数已经很大时只摸一张少减点
    if (skillId === 'jianggan_mou_jibian') {
        const maxVal = (self?.hand ?? []).reduce((m, c) => Math.max(m, c.value), 0)
        const pick = maxVal <= 5 ? '3' : maxVal <= 9 ? '2' : '1'
        return has(pick) ? pick : options[0]?.action ?? 'decline'
    }
    // 盗书（蒋干）：优先选其他角色明牌中最多花色的那张，猜中直接造成伤害
    if (skillId === 'jianggan_daoshu_suit') {
        const counts = new Map<string, number>()
        for (const idx of ((ctx.jianggan_daoshu_candidates as number[]) ?? [])) {
            const g = state.generals[idx]
            if (!g?.alive) continue
            for (const c of g.hand) {
                if (!(g.revealedCardIds ?? []).includes(c.id)) continue
                counts.set(String(c.suit), (counts.get(String(c.suit)) ?? 0) + 1)
            }
        }
        let bestSuit = ''
        let bestCount = 0
        for (const [suit, n] of counts) {
            if (n > bestCount) { bestCount = n; bestSuit = suit }
        }
        if (bestSuit && has(bestSuit)) return bestSuit
        return options.find((o) => o.action === String(CardSuit.SPADE))?.action
            ?? options[0]?.action ?? 'decline'
    }
    // 才瑕（SP许靖）：摸 2 张换 2 次用牌，比摸 5 张把自己锁成白板更划算
    if (skillId === 'xujing_sp_caixia') {
        const max = Math.max(1, (ctx.caixiaMax as number) ?? 1)
        const n = Math.min(2, max)
        return has(String(n)) ? String(n) : safeSkillFallback(options)
    }
    // 秉纪（SP赵俨）：有敌人可杀就选【杀】，否则治疗受伤队友
    if (skillId === 'zhaoyan_sp_bingji_choose') {
        const foeInRange = !!self && virtualSlashTargetIndices(state, self)
            .some((i) => isEnemy(state, state.generals[i], playerId)
                && getAttackRange(self, state.generals[i], state.generals).inRange)
        if (foeInRange && has('slash')) return 'slash'
        const hurtAlly = state.generals.some((g) => g.alive && g !== self
            && !isEnemy(state, g, playerId) && g.hp < g.maxHp)
        if (hurtAlly && has('peach')) return 'peach'
        return safeSkillFallback(options)
    }
    // 嚣翻（彭羕）：X≤1 时只有弃判定区/无惩罚，选价值最高的一张；之后代价过大直接放弃
    if (skillId === 'pengyang_xiaofan_choose') {
        const x = (ctx.pengyang_xiaofan_lostCategoryCount as number) ?? 0
        if (x > 1) return has('decline') ? 'decline' : safeSkillFallback(options)
        let best = 'decline'
        let bestScore = -1
        for (const opt of options) {
            if (opt.action === 'decline') continue
            const card = state.deck.find((c) => c.id === opt.action)
            if (!card) continue
            const score = keepValue(card)
            if (score > bestScore) { bestScore = score; best = opt.action }
        }
        return best
    }
    // 嚣翻（彭羕）响应：选项都已通过响应可用性筛选，挑价值最低的一张，保住更贵的牌
    if (skillId === 'pengyang_xiaofan_respond') {
        const ids = ((ctx.pengyang_xiaofan_cardIds as string[]) ?? []).filter(id => has(id))
        if (ids.length === 0) return has('decline') ? 'decline' : safeSkillFallback(options)
        let best = ids[0]
        let bestScore = Infinity
        for (const id of ids) {
            const card = state.deck.find(c => c.id === id)
            const score = card ? keepValue(card) : 0
            if (score < bestScore) { bestScore = score; best = id }
        }
        return best
    }
    switch (skillId) {
        // 离叛（SP许攸）：变更势力 → 摸 X 张（X 为场上同势力的其他角色数）+ 一个额外出牌阶段；
        // 代价是该阶段结束时，所有同势力角色可以各把一张牌当【决斗】打过来。
        // 同势力的盟友不会真砍自己（对方的 AI 也会放弃），所以按「盟友多、敌人少」挑势力：
        // 每名盟友 ≈ 一张白摸，每名同势力敌人 ≈ 一张白摸换一张【决斗】。额外出牌阶段本身净赚，
        // 只有「挑哪个势力都是净亏」时才放弃。群势力额外加分：轻袭（群势力技）要靠它才开得出来。
        case 'xuyou_sp_lipan': {
            const lipanKingdoms = options
                .map((o) => o.action)
                .filter((a) => a === 'wei' || a === 'shu' || a === 'wu' || a === 'qun')
            if (lipanKingdoms.length === 0) return safeSkillFallback(options)
            const qingxiReady = !!self && knowsSkill(self, 'xuyou_sp_qingxi')
                && state.generals.some((g) => g.alive && g !== self
                    && isEnemy(state, g, playerId) && g.hand.length < self.hand.length)
            const scoreOf = (kingdom: string): number => {
                let ally = 0
                let foe = 0
                for (const g of state.generals) {
                    if (!g.alive || g === self || kingdomOf(g) !== kingdom) continue
                    if (isEnemy(state, g, playerId)) foe++
                    else ally++
                }
                // 额外出牌阶段 ≈ 15；盟友各一张白摸 +10；同势力敌人各一张摸牌 +6、一张【决斗】−16
                return ally * 10 + 15 + foe * 6 - foe * 16 + (kingdom === 'qun' && qingxiReady ? 8 : 0)
            }
            const lipanPick = [...lipanKingdoms].sort((a, b) => scoreOf(b) - scoreOf(a))[0]
            if (lipanPick && scoreOf(lipanPick) > 0) return lipanPick
            return has('decline') ? 'decline' : safeSkillFallback(options)
        }
        // 金烬（谋戏志才）：声明一张普通锦囊。牌是从来本回合弃牌堆里捡的，代价是永久失去技能，
        // 所以按「直接改变局面」优先：决斗（伤害）→ 过河拆桥 / 顺手牵羊（拆牌）→ 无中生有（净摸两张）。
        // 群体锦囊不选：同样会打到己方，一换一不值。
        case 'xizhicai_mou_jinjin_name': {
            const jinjinOrder = [
                TrickCardName.DUEL,
                TrickCardName.DISMANTLE,
                TrickCardName.STEAL,
                TrickCardName.DRAW_TWO,
            ]
            for (const name of jinjinOrder) {
                if (has(name)) return name
            }
            return has('decline') ? 'decline' : safeSkillFallback(options)
        }
        // 灭计（李儒）：能交锦囊牌就交锦囊牌，否则弃两张
        case 'liru_mieji': {
            // 目标视角：只有一张非锦囊时弃一张更划算；否则优先交出一张非无懈锦囊
            const mjSelfNonTrick = self
                ? self.hand.filter((c) => c.category !== CardCategory.TRICK).length
                    + Object.values(self.equip ?? {}).filter(Boolean).length
                : 0
            if (has('discard_two') && mjSelfNonTrick <= 1) return 'discard_two'
            if (has('give_trick') && self) {
                const cheapTrick = self.hand.find((c) => c.category === CardCategory.TRICK
                    && c.name !== TrickCardName.NEGATE)
                if (cheapTrick) return 'give_trick'
            }
            if (has('discard_two')) return 'discard_two'
            return safeSkillFallback(options)
        }
        // 镇胆（闪赵云）：优先当【杀】，其次【桃】、【酒】
        case 'zhaoyun_shan_zhendan_declare': {
            if (has('attack')) {
                const foeInRange = state.generals.some((g) =>
                    g.alive && g !== self && isEnemy(state, g, playerId)
                    && self && getAttackRange(self, g, state.generals).inRange)
                if (foeInRange) return 'attack'
            }
            if (has('peach') && self && self.hp < self.maxHp) return 'peach'
            return safeSkillFallback(options, 'attack')
        }
        // 述志（界曹操）：手牌够多且场上有可观看的目标时改【清正】，否则保留【奸雄】
        case 'caocao_jie_shuzhi': {
            const qzReady = !!self && self.hand.length >= 2
                && state.generals.some(g => g.alive && g !== self && g.hand.length > 0)
            if (has('qingzheng') && qzReady) return 'qingzheng'
            return has('jianxiong') ? 'jianxiong' : safeSkillFallback(options, 'jianxiong')
        }
        // 清正（界曹操）：弃自己最多的花色
        case 'caocao_jie_qingzheng': {
            if (!self) return safeSkillFallback(options)
            let best = safeSkillFallback(options)
            let bestCount = -1
            for (const o of options) {
                const count = self.hand.filter(c => c.suit === o.action).length
                if (count > bestCount) { bestCount = count; best = o.action }
            }
            return best
        }
        // 清正：弃对手最多的花色
        case 'caocao_jie_qingzheng_pick': {
            const qzOther = state.generals[(ctx.caocao_jie_qingzheng_targetIndex as number) ?? -1]
            if (!qzOther) return safeSkillFallback(options)
            let best = safeSkillFallback(options)
            let bestCount = -1
            for (const o of options) {
                const count = qzOther.hand.filter(c => c.suit === o.action).length
                if (count > bestCount) { bestCount = count; best = o.action }
            }
            return best
        }
        // 下书（阚泽）：拿更多的一张
        case 'kanze_xiashu_gain': {
            const xsTarget = state.generals[(ctx.kanze_xiashu_targetIndex as number) ?? -1]
            if (!xsTarget) return safeSkillFallback(options)
            const shown = new Set((ctx.kanze_xiashu_gain_shownIds as string[]) ?? [])
            const shownCount = xsTarget.hand.filter(c => shown.has(c.id)).length
            const hiddenCount = xsTarget.hand.length - shownCount
            if (has('hidden') && hiddenCount > shownCount) return 'hidden'
            return has('shown') ? 'shown' : safeSkillFallback(options)
        }
        case 'caoxiu_qingxi': {
            const need = Math.max(1, (ctx.caoxiu_jie_qingxi_count as number) ?? 1)
            const junk = self ? self.hand.filter((c) => !isSlash(c) && !isDodge(c) && !isPeach(c)).length : 0
            if (has('discard') && junk >= need) return 'discard'
            return has('damage') ? 'damage' : 'discard'
        }
        case 'fazheng_enyuan': {
            if (has('give') && self && self.hand.length > 0) return 'give'
            return has('loseHp') ? 'loseHp' : 'give'
        }
        case 'quancong_yaoming_equal': {
            const equalTarget = state.generals[(ctx.quancong_yaoming_targetIndex as number) ?? -1]
            if (has('discard') && equalTarget && isEnemy(state, equalTarget, playerId)) return 'discard'
            return has('draw') ? 'draw' : 'discard'
        }
        case 'quancong_yaoming_free':
            return has('yaoming') ? 'yaoming' : safeSkillFallback(options)
        case 'luji_yili': {
            // 遗礼：给队友发“橘”。攻略：优先失去体力保住自己的“橘”（防伤+摸牌），
            // 自己残血（hp≤2）时才改移橘，避免掉进濒死。
            const yiliHp = self?.hp ?? 0
            if (has('loseHp') && yiliHp >= 3) return 'loseHp'
            if (has('orange')) return 'orange'
            return has('loseHp') ? 'loseHp' : 'orange'
        }
        case 'luji_huaiyu': {
            // 怀橘：移去 1 个“橘”换掉这次伤害。只在“橘”本来就不止一个、
            // 或者这一下会把自己打残（hp-伤害<=1）时才发；只剩最后一个橘且伤害不致命时留着保命更值。
            const hyMarks = self?.orangeMarks ?? 0
            const hyAmount = (ctx.huaiyu_amount as number) ?? 1
            const hyHp = self?.hp ?? 0
            if (has('confirm') && (hyMarks > 1 || hyHp - hyAmount <= 1)) return 'confirm'
            return 'decline'
        }
        case 'luji_zhenglun': {
            // 整论：跳摸牌换 1 个“橘”+ 手牌摸至 X（X=橘数，很小）。
            // 手牌本来就少（≤ 橘数+1）时几乎白赚；否则等于拿 2~3 张牌换 1 个橘，
            // 只在快满橘（差 1 个到上限）且手牌不紧张（≥4）时才值。
            const zlMarks = self?.orangeMarks ?? 0
            const zlX = zlMarks + 1
            const zlHand = self?.hand.length ?? 0
            if (!has('confirm')) return 'decline'
            if (zlHand <= zlX) return 'confirm'
            if (zlMarks + 1 === (self?.maxHp ?? 0) && zlHand >= 4) return 'confirm'
            return 'decline'
        }
        case 'handang_jiefan': {
            const target = state.generals[(ctx.handang_jiefan_targetIndex as number) ?? -1]
            const enemy = !!target && isEnemy(state, target, playerId)
            if (has('discard') && enemy && target?.equip?.weapon) return 'discard'
            return has('draw') ? 'draw' : 'discard'
        }
        case 'haozhao_zhengu': {
            // 镇骨由郝昭本人选摸/弃：对敌方压弃牌（不让其摸牌），对己方选摸牌补牌
            const owner = state.generals[(ctx.haozhao_zhengu_ownerIndex as number) ?? -1] ?? self
            const zgTarget = state.generals[(ctx.haozhao_zhengu_targetIndex as number) ?? -1] ?? self
            if (!self || !owner || !zgTarget) return has('draw') ? 'draw' : 'discard'
            if (isEnemy(state, zgTarget, self.playerId)) {
                return has('discard') ? 'discard' : (has('draw') ? 'draw' : safeSkillFallback(options))
            }
            return has('draw') ? 'draw' : safeSkillFallback(options)
        }
        case 'haozhao_zhengbei': {
            // 整备：①失去1体力摸两张（掉血进斩杀线，3血以下/残血谨慎）；②弃两张、已受伤才回血
            const zbSelf = self
            const zbHp = zbSelf?.hp ?? 0
            const zbInjured = !!zbSelf && zbSelf.hp < zbSelf.maxHp
            const zbHand = zbSelf?.hand ?? []
            if (!zbSelf) return has('decline') ? 'decline' : safeSkillFallback(options)
            if (zbInjured && has('discard') && zbHand.length >= 2) return 'discard'
            if (has('lose') && zbHp >= 3) return 'lose'
            if (zbInjured && has('discard') && zbHand.length >= 2) return 'discard'
            return 'decline'
        }
        // 惊惧（曹芳）响应链：闪响应直接用视为【闪】；濒死自救优先【桃】，
        // 自己濒死且手里没【杀】（酒暂时用不上）时可选择视为【酒】。
        case 'caofang_jingju_response_use': {
            if (ctx.caofang_jingju_response_mode === 'peach') {
                if (ctx.caofang_jingju_response_selfDying && has('wine')
                    && !(self?.hand.some((c) => isSlash(c)))) return 'wine'
                if (has('peach')) return 'peach'
                return safeSkillFallback(options)
            }
            if (has('dodge')) return 'dodge'
            return safeSkillFallback(options)
        }
        // 惊惧（曹芳）：能杀敌人优先出杀；无敌人可打且自己受伤出桃；否则有杀可配酒才饮酒
        case 'caofang_jingju_use': {
            const cjFoeInRange = !!self && state.generals.some((g) =>
                g.alive && isEnemy(state, g, playerId)
                && getAttackRange(self, g, state.generals).inRange)
            if (has('attack') && cjFoeInRange) return 'attack'
            if (has('peach') && self && self.hp < self.maxHp) return 'peach'
            if (has('wine') && self && self.hand.some((c) => isSlash(c))) return 'wine'
            return has('decline') ? 'decline' : safeSkillFallback(options)
        }
        case 'liubei_jie_rende_use': {
            const foeInRange = !!self && state.generals.some((g) =>
                g.alive && isEnemy(state, g, playerId)
                && getAttackRange(self, g, state.generals).inRange)
            if (has('peach') && self && self.hp < self.maxHp) return 'peach'
            if (has('attack') && foeInRange) return 'attack'
            if (has('wine') && self && self.hand.some((c) => isSlash(c))) return 'wine'
            return has('decline') ? 'decline' : safeSkillFallback(options)
        }
        case 'jushou_jie_jianying_use': {
            const jyFoeInRange = !!self && state.generals.some((g) =>
                g.alive && isEnemy(state, g, playerId)
                && getAttackRange(self, g, state.generals).inRange)
            const jyChainedFoe = !!self && state.generals.some((g) => g.alive && g.chained
                && isEnemy(state, g, playerId)
                && getAttackRange(self, g, state.generals).inRange)
            const jyVineFoe = !!self && state.generals.some((g) => g.alive && isEnemy(state, g, playerId)
                && g.equip?.armor?.name === EquipmentCardName.VINE
                && getAttackRange(self, g, state.generals).inRange)
            if (has('fire_slash') && (jyChainedFoe || jyVineFoe)) return 'fire_slash'
            if (has('thunder_slash') && jyChainedFoe) return 'thunder_slash'
            if (has('attack') && jyFoeInRange) return 'attack'
            if (has('peach') && self && self.hp <= 2) return 'peach'
            if (has('wine') && self && self.hand.some((c) => isSlash(c))) return 'wine'
            return has('decline') ? 'decline' : safeSkillFallback(options)
        }
        case 'zhangliao_mou_dengfeng': {
            // 选项1 拆敌方装备最值；选项2 只在牌堆有【杀】时白拿一张；背水多失 1 点体力，不选
            const dfFoeEquip = state.generals.some(g => g.alive && isEnemy(state, g, playerId)
                && equippedCards(g).length > 0)
            if (dfFoeEquip && has('equip')) return 'equip'
            if (state.deck.some(c => isSlash(c)) && has('slash')) return 'slash'
            return has('decline') ? 'decline' : safeSkillFallback(options)
        }
        case 'zumao_juedi': {
            return has('draw') ? 'draw' : safeSkillFallback(options, 'draw')
        }
        case 'jiangwan_jing_shengxi': {
            const sxTarget = state.generals[(ctx.jiangwan_jing_shengxi_targetIndex as number) ?? -1]
            const sxLost = (ctx.jiangwan_jing_shengxi_count as number) ?? 0
            if (sxTarget?.alive && !isEnemy(state, sxTarget, playerId)
                && (sxTarget.hp <= 2 || sxLost <= 2)) return 'confirm'
            return 'decline'
        }
        case 'jiangwan_jing_shoucheng': {
            const scTarget = state.generals[(ctx.jiangwan_jing_shoucheng_targetIndex as number) ?? -1]
            return scTarget?.alive && !isEnemy(state, scTarget, playerId) ? 'confirm' : 'decline'
        }

        case 'jiaozhao_declare': {
            const owner = state.generals[(ctx.simayi_jing_jiaozhao_ownerIndex as number) ?? -1]
            const friendly = !!owner && !isEnemy(state, owner, playerId)
            // 矫诏·修改二：由自己声明，按手牌与场面挑最合用的牌名
            if (owner && owner === self) {
                const hpLost = owner.maxHp - owner.hp
                const foeInRange = state.generals.some((g) =>
                    g.alive && isEnemy(state, g, playerId)
                    && getAttackRange(owner, g, state.generals).inRange)
                const chainedFoe = state.generals.some(g => g.alive && g.chained
                    && isEnemy(state, g, playerId))
                const vineFoe = state.generals.some(g => g.alive && isEnemy(state, g, playerId)
                    && g.equip?.armor?.name === EquipmentCardName.VINE)
                if (hpLost > 0 && has('peach') && !owner.hand.some(isPeach)) return 'peach'
                if (has('fire_slash') && (vineFoe || chainedFoe)) return 'fire_slash'
                if (has('thunder_slash') && chainedFoe) return 'thunder_slash'
                if (foeInRange && has('attack')) return 'attack'
                if (has('draw_two')) return 'draw_two'
                if (foeInRange && has('dismantle')) return 'dismantle'
                if (has('wine') && owner.hand.some(isSlash)) return 'wine'
                if (hpLost > 0 && has('peach')) return 'peach'
                if (foeInRange && has('duel')) return 'duel'
                return has('decline') ? 'decline' : (options[0]?.action ?? 'attack')
            }
            if (friendly) {
                if (has('dodge')) return 'dodge'
                if (has('peach')) return 'peach'
            }
            if (has('wine')) return 'wine'
            return options[0]?.action ?? 'dodge'
        }
        case 'caoxiu_jie_qingxi_use': {
            const qxIdx = (ctx.caoxiu_jie_qingxi_targetIndices as number[]) ?? []
            const qxFoes = qxIdx.map(i => state.generals[i]).filter(g => g?.alive && isEnemy(state, g, playerId))
            if (qxFoes.length === 0) return 'decline'
            if (!ctx.caoxiu_jie_qingxi_hasWeapon) return 'activate'
            // 有武器：两项都执行，代价是弃置武器
            const weapon = self?.equip?.weapon
            const weakWeapon = !weapon || keepValue(weapon) <= 60
            const lethal = qxFoes.some(g => g.hp <= 1)
            return weakWeapon || lethal ? 'activate' : 'decline'
        }
        case 'caoxiu_jie_qingxi': {
            const qxTarget = state.generals[(ctx.caoxiu_jie_qingxi_jieTargetIndex as number) ?? -1]
            if (has('both')) return 'both'
            const need = Math.max(1, (ctx.caoxiu_jie_qingxi_count as number) ?? 1)
            const canDiscard = !!qxTarget && (qxTarget.hand.length + equippedCards(qxTarget).length) >= need
            const lethal = !!qxTarget && qxTarget.hp <= 1
            // 攻略：能拆牌先拆厚手牌/防具目标，残血目标优先令伤害+1追斩杀
            if (has('damage') && (lethal || !canDiscard)) return 'damage'
            return has('discard') ? 'discard' : 'damage'
        }
        case 'caifuren_jie_qieting': {
            const jqEnding = state.generals[(ctx.caifuren_qieting_endingIndex as number) ?? -1]
            return pickQietingOption(state, self, playerId, jqEnding, options)
        }
        case 'wangyi_jie_zhenlie_choice': {
            const zlSrc = state.generals[(ctx.wangyi_jie_zhenlie_choice_sourceIndex as number) ?? -1]
            const canGain = !!zlSrc && isEnemy(state, zlSrc, playerId)
                && (zlSrc.hand.length > 0 || equippedCards(zlSrc).length > 0)
            if (has('gain') && canGain) return 'gain'
            return has('miji') ? 'miji' : 'gain'
        }
        case 'gongsunyuan_jie_huaiyi': {
            const red = (ctx.gongsunyuan_jie_huaiyi_redCount as number) ?? 0
            const black = (ctx.gongsunyuan_jie_huaiyi_blackCount as number) ?? 0
            if (red === 0 && has('black')) return 'black'
            if (black === 0 && has('red')) return 'red'
            if (red === 1 && has('red')) return 'red'
            if (black === 1 && has('black')) return 'black'
            return red <= black ? 'red' : 'black'
        }
        case 'caifuren_qieting': {
            const ending = state.generals[(ctx.caifuren_qieting_endingIndex as number) ?? -1]
            // 拿装备只对敌方做；回合结束的是队友时改摸一张
            return pickQietingOption(state, self, playerId, ending, options)
        }
        case 'caifuren_xianzhou': {
            const chooser = state.generals[(ctx.caifuren_xianzhou_chooserIndex as number) ?? -1]
            const xzUser = state.generals[(ctx.caifuren_xianzhou_userIndex as number) ?? -1]
            const xzCount = (ctx.caifuren_xianzhou_count as number) ?? 1
            const enemiesInRange = chooser
                ? state.generals.filter((g) =>
                    g.alive && isEnemy(state, g, playerId)
                    && getAttackRange(chooser, g, state.generals).inRange)
                : []
            // 攻略：残局补刀优先（伤害 1 点可斩杀）；否则蔡夫人濒死/队伍需要回血时先回血
            if (has('damage') && enemiesInRange.some((g) => g.hp <= 1)) return 'damage'
            if (has('heal') && xzUser?.alive && xzUser.hp < xzUser.maxHp && xzUser.hp <= xzCount) return 'heal'
            if (has('damage') && enemiesInRange.length > 0) return 'damage'
            return has('heal') ? 'heal' : 'damage'
        }
        case 'xiahouyuan_shensu_jie': {
            if (has('all') && !self?.equip?.armor) return 'one_two'
            if (has('one')) return 'one'
            return safeSkillFallback(options)
        }
        case 'dongzhuo_banghuai': {
            const next = self ? pickBanghuaiChoice(self.hp, self.maxHp) : 'loseHp'
            return has(next) ? next : safeSkillFallback(options)
        }
        case 'sunxiu_yanzhu': {
            // 宴诛：优先弃一张手牌，没有手牌时才交出装备区
            if (has('discard') && (self?.hand.length ?? 0) > 0) return 'discard'
            return has('equip') ? 'equip' : safeSkillFallback(options)
        }
        case 'zhuzhi_anguo': {
            // 安国：目标为敌人时优先出杀；对己方先补缺的（缺闪先补闪，缺杀先补杀），
            // 不缺杀闪时从 1 起走可使用【杀】/补杀→装备流程，而不是固定跳 3 丢掉 1/2 项
            const agT = state.generals[(ctx.zhuzhi_anguo_targetIndex as number) ?? -1]
            if (has('1') && agT && isEnemy(state, agT, playerId)) return '1'
            if (agT) {
                const agHasSlash = agT.hand.some((c) => isSlashCard(c))
                const agHasDodge = agT.hand.some((c) => isDodgeCard(c))
                if (!agHasDodge && has('3')) return '3'
                if (!agHasSlash && has('1')) return '1'
            }
            if (has('1')) return '1'
            if (has('2')) return '2'
            if (has('3')) return '3'
            if (has('4')) return '4'
            return safeSkillFallback(options)
        }
        case 'zhuzhi_anguo_slash': {
            // 安国出杀：优先残血/手牌少的敌人，而不是选项第一个敌人
            const agVictims = options
                .filter((o) => o.action.startsWith('slash:'))
                .map((o) => ({ action: o.action, g: state.generals[Number(o.action.slice(6))] }))
                .filter((x): x is { action: string; g: NonNullable<typeof x.g> } =>
                    !!x.g && !!self && isEnemy(state, x.g, self.playerId))
                .sort((a, b) => a.g.hp - b.g.hp || a.g.hand.length - b.g.hand.length || String(a.action).localeCompare(String(b.action)))
            if (agVictims.length > 0) return agVictims[0].action
            return has('skip') ? 'skip' : safeSkillFallback(options)
        }
        case 'huangzhong_liegong': {
            return has('liegong') ? 'liegong' : safeSkillFallback(options)
        }
        case 'sp_sunshangxiang_liangzhu': {
            // 良助：回复者是己方就让它摸两张，否则自己摸一张
            const lzHealer = state.generals[(ctx.sp_sunshangxiang_liangzhu_healerIndex as number) ?? -1]
            return lzHealer && !isEnemy(state, lzHealer, playerId)
                ? (has('target') ? 'target' : 'self')
                : (has('self') ? 'self' : 'target')
        }
        case 'liru_fencheng': {
            // 牌（手牌+装备）够付时按血量取舍：2 血以下保命弃牌，否则手牌富余才弃
            const need = Math.max(1, (ctx.liru_fencheng_need as number) ?? 1)
            const avail = (self?.hand.length ?? 0) + Object.values(self?.equip ?? {}).filter(Boolean).length
            if (has('discard') && (avail > need || (self && self.hp <= 2 && avail >= need))) return 'discard'
            return has('damage') ? 'damage' : safeSkillFallback(options)
        }
        case 'xiahouyuan_shensu_jie_placeholder': return 'decline'
        // ══ 乱斗版扩展（五）：新增武将选项 ══
        case 'zhonghui_zili': {
            // 自立（觉醒技）：血有缺就回复，否则摸两张牌
            if (has('heal') && self && self.hp < self.maxHp) return 'heal'
            return has('draw') ? 'draw' : (has('heal') ? 'heal' : 'decline')
        }
        case 'lvmeng_jie_qinxue': {
            // 勤学（觉醒技）：不再固定按低血阈值——按局面取向：有立即斩杀/多伤害牌的爆发机会就摸两张追求上限；
            // 否则血线告急时回复求稳；血线健康或满血（回复溢出）时摸两张蓄爆。
            if (!self) return has('draw') ? 'draw' : (has('recover') ? 'recover' : safeSkillFallback(options))
            const qxCanRecover = has('recover') && self.hp < self.maxHp
            if (!qxCanRecover) return has('draw') ? 'draw' : 'recover'
            if (!has('draw')) return 'recover'
            const qxDamageKinds = self.hand.filter(c => isSlashCard(c)
                || c.name === TrickCardName.DUEL || c.name === TrickCardName.FIRE_ATTACK
                || c.name === TrickCardName.BARBARIANS || c.name === TrickCardName.ARROWS).length
            const qxFoes = state.generals.filter(g => g.alive && isEnemy(state, g, playerId))
            const qxLethal = qxDamageKinds > 0 && qxFoes.some(g => g.hp <= 1)
            const qxPressure = qxDamageKinds >= 2 && qxFoes.some(g => g.hp <= 2)
            if (qxLethal || qxPressure) return 'draw'
            if (self.hp <= 2) return 'recover'
            return 'draw'
        }
        case 'zhangsong_xiantu': {
            // 献图：只给己方；先估其本阶段能否打出足够伤害，队友手牌饱和/无伤害能力/自己残血时不硬给
            const xtTo = state.generals[(ctx.zhangsong_xiantu_targetIndex as number) ?? -1]
            if (!xtTo || !xtTo.alive || isEnemy(state, xtTo, playerId) || !self) return 'decline'
            if ((self.hp ?? 3) <= 1) return 'decline'
            if (xtTo.hand.length >= 6) return 'decline'
            const xtMyDamageCards = self.hand.filter((c) => isSlash(c)
                || c.name === TrickCardName.DUEL || c.name === TrickCardName.FIRE_ATTACK
                || c.name === TrickCardName.BARBARIANS || c.name === TrickCardName.ARROWS).length
            const xtToDamageCards = xtTo.hand.filter((c) => isSlash(c)
                || c.name === TrickCardName.DUEL || c.name === TrickCardName.FIRE_ATTACK
                || c.name === TrickCardName.BARBARIANS || c.name === TrickCardName.ARROWS).length
            const xtPotential = xtToDamageCards + Math.min(2, self.hand.length >= 2 ? xtMyDamageCards : 0)
            if (xtPotential >= 2 && has('two') && (self.hp ?? 3) >= 3 && xtTo.hand.length <= 4) return 'two'
            if (xtPotential >= 1 && has('one') && (self.hp ?? 3) >= 2 && xtTo.hand.length <= 5) return 'one'
            return 'decline'
        }
        case 'zhuran_danshou': {
            const dsT = state.generals[(ctx.zhuran_danshou_targetIndex as number) ?? -1]
            return pickDanshouChoice(
                options,
                !!dsT && isEnemy(state, dsT, playerId),
                dsT?.hp ?? 0,
                (self?.hand.length ?? 0) + equippedCards(self).length,
            )
        }
        case 'zhangchunhua_jianmie': {
            const jmRed = self ? self.hand.filter(isRedCard).length : 0
            const jmBlack = self ? self.hand.filter(isBlackCard).length : 0
            const jmMore = jmRed >= jmBlack ? 'red' : 'black'
            const jmFewer = jmRed <= jmBlack ? 'red' : 'black'
            // 弃牌多的一方发起【决斗】：只有弃掉该颜色后手里还留得住【杀】才配主动弃多，
            // 否则等于把自己的【杀】全丢掉再发起必输的决斗。
            const jmSlashAfter = (color: string) => (self?.hand ?? []).some((c) =>
                isSlash(c) && (color === 'red' ? !isRedCard(c) : !isBlackCard(c)))
            if (jmSlashAfter(jmMore)) return jmMore
            if (jmSlashAfter(jmFewer)) return jmFewer
            return jmFewer
        }
        case 'zhangchunhua_jianmie_opp': {
            // 同时选色：看不到张春华选了什么，只按自己手牌决定弃多还是弃少（同样要留得住【杀】）
            const jmMyRed = self ? self.hand.filter(isRedCard).length : 0
            const jmMyBlack = self ? self.hand.filter(isBlackCard).length : 0
            const jmMyMore = jmMyRed >= jmMyBlack ? 'red' : 'black'
            const jmMyFewer = jmMyRed <= jmMyBlack ? 'red' : 'black'
            const jmMySlashAfter = (color: string) => (self?.hand ?? []).some((c) =>
                isSlash(c) && (color === 'red' ? !isRedCard(c) : !isBlackCard(c)))
            if (jmMySlashAfter(jmMyMore)) return jmMyMore
            if (jmMySlashAfter(jmMyFewer)) return jmMyFewer
            return jmMyFewer
        }
        case 'zhonghui_paiyi': {
            const pyT = state.generals[(ctx.zhonghui_paiyi_targetIndex as number) ?? -1]
            if (pyT && isEnemy(state, pyT, playerId)) return has('damage') ? 'damage' : 'draw'
            return has('draw') ? 'draw' : 'damage'
        }
        case 'zhangzhao_guzheng': {
            // 固政：队友弃牌时把最高价值/点数的一张还给他，敌人弃牌时只还最低点数的牌、留好牌给自己
            const gzGiver = state.generals[(ctx.zhangzhao_guzheng_giverIndex as number) ?? -1]
            const gzAlly = !!gzGiver && !isEnemy(state, gzGiver, playerId)
            const gzOrder = (ctx.zhangzhao_guzheng_orderedIds as string[]) ?? []
            const gzTry = gzAlly ? [...gzOrder].reverse() : gzOrder
            for (const id of gzTry) {
                const gzHit = options.find((o) => o.action === `return:${id}`)
                if (gzHit) return gzHit.action
            }
            return safeSkillFallback(options)
        }
        // ══ 新增武将（田畴 / 高览 / 崔琰 / 张翼）══
        case 'gaolan_jungong': {
            // 峻攻：手里废牌多于代价 +2 时弃牌，否则体力充足就失去体力
            const jgCost = (ctx.gaolan_jungong_cost as number) ?? 1
            const jgPool = self ? [...self.hand, ...equippedCards(self)] : []
            if (has('discard') && jgPool.length > jgCost + 2) return 'discard'
            if (has('loseHp') && (self?.hp ?? 0) - jgCost >= 2) return 'loseHp'
            if (has('discard')) return 'discard'
            return has('loseHp') ? 'loseHp' : 'decline'
        }
        case 'cuiyan_yajun_place': {
            // 雅俊：置顶的牌由下家摸到——下家是己方就给两张拼点牌里价值最高的一张，
            // 下家是敌人就把价值最低的那张（废牌）塞过去
            const yeSelfIdx = self ? state.generals.indexOf(self) : -1
            const yeFriend = yeSelfIdx >= 0 && deckTopGoesToFriend(state, yeSelfIdx, playerId)
            let bestAction: string | undefined
            let bestValue = yeFriend ? -Infinity : Infinity
            for (const opt of options) {
                if (!opt.action.startsWith('place:')) continue
                const card = state.discard.find((c) => c.id === opt.action.slice(6))
                if (!card) continue
                const pv = keepValue(card, self)
                if (yeFriend ? pv > bestValue : pv < bestValue) {
                    bestAction = opt.action
                    bestValue = pv
                }
            }
            return bestAction ?? (has('decline') ? 'decline' : safeSkillFallback(options))
        }
        // ══ 族陈群 / 族陈泰 ══
        case 'chenqun_zu_gezhi_give': {
            // 革制分配：手牌没超上限就留给自己，否则给手牌最少的队友
            const ownIdx = self ? state.generals.findIndex((g) => g.generalId === self.generalId) : -1
            const gzAllies = state.generals
                .map((g, idx) => ({ g, idx }))
                .filter(({ g, idx }) => g.alive && controlsGeneral(state, playerId, g) && idx !== ownIdx)
                .sort((a, b) => a.g.hand.length - b.g.hand.length)
            if (ownIdx >= 0 && has(`give_${ownIdx}`)
                && (self?.hand.length ?? 0) < (self?.hp ?? 3)) return `give_${ownIdx}`
            const gzPick = gzAllies.find(({ idx }) => has(`give_${idx}`))
            if (gzPick) return `give_${gzPick.idx}`
            return has('give_none') ? 'give_none' : safeSkillFallback(options)
        }
        case 'chen_zu_shize': {
            // 士则：加成持续到目标下次受伤，优先给正在输出且不易立刻挨打的同族队友；没有队友再给自己。
            const szOwn = self ? state.generals.findIndex((g) => g.generalId === self.generalId) : -1
            const szAllies = options
                .map((o) => ({ o, idx: Number(o.action.replace('shize_', '')) }))
                .filter(({ idx }) => Number.isInteger(idx) && state.generals[idx]?.alive
                    && controlsGeneral(state, playerId, state.generals[idx]))
            let szBest: { o: { action: string }; idx: number; score: number } | null = null
            for (const entry of szAllies) {
                const g = state.generals[entry.idx]
                const isSelf = entry.idx === szOwn
                const slash = (g.hand ?? []).some((c) => isSlash(c))
                const hpRatio = g.maxHp > 0 ? g.hp / g.maxHp : 0
                let score = (slash ? 6 : 0) + hpRatio * 6 + (g.hp >= 2 ? 2 : 0)
                if (!isSelf) score += 4
                else score += 2
                if (g.hp <= 1) score -= 5
                if (!szBest || score > szBest.score) szBest = { ...entry, score }
            }
            if (szBest) return szBest.o.action
            return has('decline') ? 'decline' : safeSkillFallback(options)
        }
        case 'buzhi_hongde': {
            // 弘德：白拿一张牌，除非没人可选
            return has('activate') ? 'activate' : safeSkillFallback(options)
        }
        case 'buzhi_dingpan_choice': {
            // 定叛：装备值钱且血量够时收回装备挨一下；否则宁可丢装备
            const eq = Object.values(self?.equip ?? {}).filter((c) => !!c) as { value?: number }[]
            const bestEq = eq.length > 0 ? Math.max(...eq.map((c) => c.value ?? 0)) : 0
            if ((self?.hp ?? 0) >= 2 && bestEq >= 8 && has('dingpan_recall')) return 'dingpan_recall'
            return has('dingpan_discard') ? 'dingpan_discard' : safeSkillFallback(options)
        }
        case 'shenpei_beizhan': {
            // 备战：体力 2 以上、牌堆有牌、且确实有人手牌低于体力上限时才发动
            const anyNeed = state.generals.some((g) => g.alive
                && g.hand.length < Math.min(5, g.maxHp))
            if ((self?.hp ?? 0) >= 2 && state.deck.length > 0 && anyNeed) return 'confirm'
            return 'decline'
        }
        case 'chunyuqiong_mou_lingshu_pick': {
            // 领戍：能直接出【杀】就出，否则受伤时当【桃】，最后才当【酒】
            if (has('sha') && ((ctx.chunyuqiong_mou_lingshu_targetIndices as number[] | undefined) ?? []).length > 0) return 'sha'
            if (has('peach') && self && self.hp < self.maxHp) return 'peach'
            return has('wine') ? 'wine' : safeSkillFallback(options)
        }
        case 'chunyuqiong_mou_wankang_slash': {
            // 顽抗：不把“抗”消尽会阵亡，有目标就必须继续出【杀】
            const wankangSlash = options.find((o) => o.action.startsWith('wankang_'))
            return wankangSlash?.action ?? safeSkillFallback(options)
        }
        // ══ 乱斗池：张翼-竞 / 成济 / 钟琰 ══
        case 'zhangyi_sp_kangrui': {
            // 亢锐：己方（含自己）受伤就回复，敌人受伤只赚一张牌时宁可放弃
            const krTarget = state.generals[(ctx.zhangyi_sp_kangrui_targetIndex as number) ?? -1]
            if (!krTarget?.alive) return 'decline'
            if (isEnemy(state, krTarget, playerId)) return 'decline'
            if (krTarget.hp < krTarget.maxHp && has('heal')) return 'heal'
            return has('bonus') ? 'bonus' : 'decline'
        }
        case 'chengji_chuming_end': {
            // 畜鸣：优先当过河拆桥拆掉伤害来源的牌，避免把【杀】送回去
            return has('guohe') ? 'guohe' : safeSkillFallback(options)
        }
        case 'zhongyan_bolan_pick': {
            // 博览：由钟琰为“当前回合角色”三选一——敌方回合挑最弱的（优先未登记强度的技能），
            // 己方回合才优先能直接变现的强技能，不能不分敌我把主动强技送给敌人。
            const blCurrent = state.generals[(ctx.zhongyan_bolan_turnIndex as number) ?? -1]
            const blActions = options.map((o) => o.action).filter((a) => a && a !== 'decline')
            if (blActions.length === 0) return 'decline'
            const blHasHand = !blCurrent
                || ((blCurrent.hand.length + equippedCards(blCurrent).length) > 0)
            const blFriendly = !blCurrent || !isEnemy(state, blCurrent, playerId)
            let blPick = blActions[0]
            let blScore = blFriendly ? -Infinity : Infinity
            for (const a of blActions) {
                const sc = borrowedSkillUtility(a, blHasHand)
                if (blFriendly ? sc > blScore : sc < blScore) { blPick = a; blScore = sc }
            }
            return blPick
        }
        // ══ 乱斗池：周处 / 羊祜 / 势田丰 ══
        case 'zhouchu_shanduan_draw':
        case 'zhouchu_shanduan_range':
        case 'zhouchu_shanduan_sha':
        case 'zhouchu_shanduan_limit': {
            // 善断：把可用数值（每回合每个数值只能用一次）分配给摸牌数/攻击范围/杀次数/手牌上限。
            // 不再一律取最大值：攻击范围已够得着敌人时选最小值，把大数值留给【杀】次数或手牌上限；
            // 【杀】次数只取“够本回合手里的【杀】打出”的最小值（没杀就取最小），弃牌阶段才取最大。
            const sd = self
            const sdChoices = (ctx.zhouchu_shanduan_choices as number[] | undefined) ?? []
            const sdCands = options.map((o, idx) => {
                const m = /^v(\d+)$/.exec(o.action)
                const amount = sdChoices[m ? Number(m[1]) : idx]
                return { action: o.action, amount: Number.isFinite(Number(amount)) ? Number(amount) : NaN }
            }).filter((o) => Number.isFinite(o.amount))
            if (sdCands.length === 0 || !sd) return safeSkillFallback(options)
            const sdAsc = [...sdCands].sort((a, b) => a.amount - b.amount)
            const sdMax = sdAsc[sdAsc.length - 1]
            if (skillId === 'zhouchu_shanduan_draw') return sdMax.action
            if (skillId === 'zhouchu_shanduan_limit') return sdMax.action
            const sdMyIdx = state.generals.indexOf(sd)
            const sdFoes = state.generals.filter((g, i) => i !== sdMyIdx && g.alive && isEnemy(state, g, playerId))
            if (skillId === 'zhouchu_shanduan_range') {
                if (sdFoes.length === 0) return sdAsc[0].action
                const sdCovered = sdFoes.some((g) => getAttackRange(sd, g, state.generals).inRange)
                if (sdCovered) return sdAsc[0].action
                const sdNeed = Math.min(...sdFoes.map((g) => getAttackRange(sd, g, state.generals).distance))
                const sdCurrent = Math.max(...sdFoes.map((g) => getAttackRange(sd, g, state.generals).range))
                const sdHit = sdAsc.find((o) => Math.max(sdCurrent, o.amount) >= sdNeed)
                return (sdHit ?? sdMax).action
            }
            // 按当前手牌里的【杀】数决定次数上限所需数值；洗牌/抽牌前留余地取至少 1
            const sdSlashCount = sd.hand.filter((c) => isSlashCard(c)).length
            if (sdSlashCount <= 0) return sdAsc[0].action
            const sdSlashPick = sdAsc.find((o) => o.amount >= sdSlashCount)
            return (sdSlashPick ?? sdMax).action
        }
        case 'zhouchu_yilie_pick': {
            // 义烈：受伤先当【桃】，其次当【杀】，最后才当【酒】
            if (self && self.hp < self.maxHp && has('peach')) return 'peach'
            if (has('sha')) return 'sha'
            return has('wine') ? 'wine' : safeSkillFallback(options)
        }
        case 'yanghu_huaiyuan_option': {
            // 怀远：目标手牌已经很多时加手牌上限，否则直接摸一张
            const hyTarget = state.generals[(ctx.yanghu_huaiyuan_option_targetIndex as number) ?? -1]
            if (has('limit') && hyTarget?.alive && hyTarget.hand.length >= 5) return 'limit'
            if (has('draw')) return 'draw'
            return safeSkillFallback(options, 'limit')
        }
        case 'fazheng_jie_xuanhuo_choice': {
            // 眩惑：能视为使用伤害牌优先（火杀/雷杀 > 普通杀 > 决斗），否则交出所有手牌
            if (has('fire_slash')) return 'fire_slash'
            if (has('thunder_slash')) return 'thunder_slash'
            if (has('attack')) return 'attack'
            if (has('duel')) return 'duel'
            return has('giveAll') ? 'giveAll' : safeSkillFallback(options)
        }
        case 'tianfeng_shi_sijian': {
            // 死谏：己方回合摸两张；敌方回合给敌人挂“用牌后弃牌”的标记。
            // “背水”要失去体力且只在无濒死角色时可选，AI 不选。
            const current = state.generals[state.activeGeneralIndex]
            const friendlyTurn = !!current && !isEnemy(state, current, playerId)
            if (friendlyTurn) return has('opt2') ? 'opt2' : safeSkillFallback(options)
            const markable = state.generals.some((g) => g.alive && isEnemy(state, g, playerId))
            if (has('opt1') && markable) return 'opt1'
            return has('opt2') ? 'opt2' : safeSkillFallback(options)
        }
        case 'lusu_mou_duduan': {
            // 独断：跳过阶段。判定区有延时锦囊时最该跳判定；手牌超标时跳弃牌留住手牌
            const ddSelf = state.generals[state.activeGeneralIndex]
            if (!ddSelf) return safeSkillFallback(options)
            if (ddSelf.judgeZone.length > 0 && has('skip:judge')) return 'skip:judge'
            if (has('skip:discard') && ddSelf.hand.length > ddSelf.hp) return 'skip:discard'
            if (has('skip:action') && ddSelf.hand.length < 2) return 'skip:action'
            return has('skip:draw') ? 'skip:draw' : safeSkillFallback(options)
        }
        case 'lusu_mou_duduan_swap': {
            // 交换阶段顺序：优先把出牌阶段提到摸牌之前（先用牌再补牌，弃牌时手牌更充裕）
            const swapDrawAction = options.find((o) => o.action === 'swap:draw:action')
            if (swapDrawAction) return swapDrawAction.action
            return options[0]?.action ?? 'decline'
        }
        case 'caoying_lingren_1': {
            // 凌人：有伏间看过的明牌时按已知牌判断；否则手牌多的目标更可能有基本牌
            const lrBasic = state.generals[(ctx.caoying_lingren_targetIndex as number) ?? -1]
            const lrRev = lrBasic?.hand.filter(c => (lrBasic.revealedCardIds ?? []).includes(c.id)) ?? []
            if (lrRev.some(c => c.category === CardCategory.BASIC)) return 'yes'
            if (lrRev.length > 0 && lrRev.length >= (lrBasic?.hand.length ?? 0)) return 'no'
            return (lrBasic?.hand.length ?? 0) >= 1 ? 'yes' : 'no'
        }
        case 'caoying_lingren_2': {
            // 锦囊牌比基本牌稀有：明牌里没有且手牌全明则判无；否则手牌 3 张以上才押“有”
            const lrTrick = state.generals[(ctx.caoying_lingren_targetIndex as number) ?? -1]
            const lrRev = lrTrick?.hand.filter(c => (lrTrick.revealedCardIds ?? []).includes(c.id)) ?? []
            if (lrRev.some(c => c.category === CardCategory.TRICK)) return 'yes'
            if (lrRev.length > 0 && lrRev.length >= (lrTrick?.hand.length ?? 0)) return 'no'
            return (lrTrick?.hand.length ?? 0) >= 3 ? 'yes' : 'no'
        }
        case 'caoying_lingren_3': {
            // 装备牌基本不会留在手里；伏间看到明牌时按已知装备牌修正
            const lrEquip = state.generals[(ctx.caoying_lingren_targetIndex as number) ?? -1]
            const lrRev = lrEquip?.hand.filter(c => (lrEquip.revealedCardIds ?? []).includes(c.id)) ?? []
            return lrRev.some(c => c.category === CardCategory.EQUIPMENT) ? 'yes' : 'no'
        }
        case 'wangyuanji_shiyu_1': {
            // 基本牌：目标手里一张基本牌都没有时，本回合基本无从打出，猜“无”；
            // 手里有基本牌才按先验猜“有”（基本牌出场率最高）。
            const syBasic = state.generals[(ctx.wangyuanji_shiyu_targetIndex as number) ?? -1]
            const syBasicHand = syBasic?.hand ?? []
            if (syBasicHand.length === 0) return 'yes'
            return syBasicHand.some((c) => c.category === CardCategory.BASIC) ? 'yes' : 'no'
        }
        case 'wangyuanji_shiyu_2': {
            // 锦囊牌：手里真有锦囊就猜“有”；一张锦囊都没有且手牌薄时猜“无”，
            // 其余按先验（手牌 3 张以上才押有）。
            const syTrick = state.generals[(ctx.wangyuanji_shiyu_targetIndex as number) ?? -1]
            const syTrickHand = syTrick?.hand ?? []
            if (syTrickHand.some((c) => c.category === CardCategory.TRICK)) return 'yes'
            if (syTrickHand.length === 0) return 'no'
            return syTrickHand.length >= 3 ? 'yes' : 'no'
        }
        case 'wangyuanji_shiyu_3': {
            // 装备牌：手里还压着未装备的装备牌，回合内很可能装上，猜“有”；否则猜“无”。
            const syEquip = state.generals[(ctx.wangyuanji_shiyu_targetIndex as number) ?? -1]
            const syHasEquip = (syEquip?.hand ?? []).some((c) => c.category === CardCategory.EQUIPMENT)
            return syHasEquip ? 'yes' : 'no'
        }
        case 'wangyuanji_shiyu_pick': {
            // 盲选：位置虽被打乱，但状态里可读牌面，优先挑保留价值最高的那张；读不到牌面再退回第一张。
            const syVictim = state.generals[(ctx.wangyuanji_shiyu_victimIndex as number) ?? -1]
            const syBlind = (ctx.wangyuanji_shiyu_blindIds as string[] | undefined) ?? []
            let syBest: string | undefined
            let syBestWorth = -1
            for (const opt of options) {
                const syMatch = /^pick:(\d+)$/.exec(opt.action)
                if (!syMatch) continue
                const syCardId = syBlind[Number(syMatch[1])]
                const syCard = syVictim?.hand.find((c) => c.id === syCardId)
                if (!syCard) continue
                const syWorth = keepValue(syCard)
                if (syWorth > syBestWorth) { syBestWorth = syWorth; syBest = opt.action }
            }
            return syBest ?? options[0]?.action ?? 'pick:0'
        }
        case 'wangyuanji_shuaijian': {
            // 率俭：手牌是主要资源，有手牌区可选就压手牌区（换来自己摸牌）
            if (options.some((o) => o.action === 'hand')) return 'hand'
            if (options.some((o) => o.action === 'equip')) return 'equip'
            return 'decline'
        }
        case 'malun_yingying_use': {
            // 营盈：把手牌数调到上限，视为使用【杀】。引擎的【杀】目标固定是「第一个其他存活角色」，
            // 那个位置是队友时这一刀等于自伤——先确认目标位是敌人再谈收益。
            const yySelf = self
            if (!yySelf) return safeSkillFallback(options)
            const yyMyIdx = state.generals.indexOf(yySelf)
            // 与引擎同一口径：目标取「第一个不是自己队友的存活角色」
            const yyFoe = state.generals.find((g, i) => g.alive && i !== yyMyIdx && isEnemy(state, g, playerId))
            if (!yyFoe) {
                return options.some((o) => o.action === 'decline') ? 'decline' : safeSkillFallback(options)
            }
            const yyLimit = getHandLimit(yySelf, state.generals)
            if (has('yingying_up')) {
                // 摸到上限是纯赚：补「上限 − 手牌」张牌，再白送一刀
                return 'yingying_up'
            }
            if (has('yingying_down')) {
                // 弃到上限：丢的是手牌末尾那几张，全是废牌才换这一刀
                const yyExcess = yySelf.hand.length - yyLimit
                const yyTail = yySelf.hand.slice(-Math.max(1, yyExcess))
                const yyAvg = yyTail.reduce((sum, c) => sum + keepValue(c), 0) / Math.max(1, yyTail.length)
                if (yyAvg <= 60) return 'yingying_down'
            }
            return options.some((o) => o.action === 'decline') ? 'decline' : safeSkillFallback(options)
        }
        case 'malun_bianmei_win': {
            // 辩眉：拼点赢了二选一。对方那张拼点牌值钱（≥58）就拿「摸 1」把他这张扣在弃牌堆；
            // 值钱不到这份上就选「摸 2」——多摸一张，代价是把他的废牌还回去。
            const bmCardId = ctx.malun_bianmei_opponentCardId
            const bmCard = bmCardId ? state.discard.find((c) => c.id === bmCardId) : undefined
            if (bmCard && keepValue(bmCard) >= 58 && has('bianmei_draw1')) return 'bianmei_draw1'
            if (has('bianmei_draw2')) return 'bianmei_draw2'
            return safeSkillFallback(options)
        }
        case 'xunguan_zu_yunying': {
            // 云影：两项均满足时自选顺序；先杀可先消耗黑色手牌再按弃牌堆补牌，通常更优
            if (has('slash_first')) return 'slash_first'
            if (has('draw_first')) return 'draw_first'
            return safeSkillFallback(options)
        }
        case 'xunshu_zu_shenjun_use': {
            // 神君：一次性把手里所有“神君”牌折成一张已记录牌。牌名按可结算的强度排序；
            // 需要目标的牌在没有敌人时不选——那种情况牌会先被丢进弃牌堆再报“没有目标”。
            const sjSelf = self
            const sjMarked = (sjSelf?.hand ?? []).filter((c) => (sjSelf?.shenjunCards ?? []).includes(c.id))
            const sjNames = ctx.xunshu_zu_shenjun_names ?? []
            const sjHasFoe = state.generals.some((g) => g.alive && isEnemy(state, g, playerId))
            const sjWorth = (name: string): number => {
                if (name === TrickCardName.DRAW_TWO) return 80
                if (name === TrickCardName.PEACH_GARDEN) return 70
                if (name === TrickCardName.BARBARIANS || name === TrickCardName.ARROWS) return sjHasFoe ? 66 : 0
                if (name === TrickCardName.STEAL || name === TrickCardName.DISMANTLE) return sjHasFoe ? 62 : 0
                if (name === TrickCardName.DUEL || name === TrickCardName.FIRE_ATTACK) return sjHasFoe ? 58 : 0
                if (name === TrickCardName.IRON_CHAIN) return sjHasFoe ? 56 : 18
                if (name === TrickCardName.HARVEST) return 64
                if (name === TrickCardName.BORROW_SWORD) return sjHasFoe ? 40 : 0
                if (name === BasicCardName.ATTACK) return sjHasFoe ? 54 : 0
                if (name === BasicCardName.WINE) return sjHasFoe ? 40 : 0
                if (name === BasicCardName.PEACH) return (sjSelf?.hp ?? 0) < (sjSelf?.maxHp ?? 3) ? 50 : 0
                return 0
            }
            // 八龙联动：折掉的是基本/装备时，转成锦囊用出去能把手里锦囊抬成最大一类
            // （八龙在体力变化时按「锦囊最多」才摸牌），同分下优先选锦囊出口。
            const sjBalongBonus = (name: string): number => {
                if (!sjSelf || !knowsSkill(sjSelf, 'xunshu_zu_balong')) return 0
                if (!sjMarked.every((c) => c.category !== CardCategory.TRICK)) return 0
                const sjIsTrick = (Object.values(TrickCardName) as string[]).includes(name)
                return sjIsTrick ? 8 : 0
            }
            let sjBestScore = 0
            let sjBestAction = ''
            for (let i = 0; i < sjNames.length; i++) {
                const action = `shenjun_${i}`
                if (!has(action)) continue
                // 多张同名牌要一起折掉，超出一张的部分按废牌折价
                const score = sjWorth(sjNames[i]) + sjBalongBonus(sjNames[i])
                    - Math.max(0, sjMarked.length - 1) * 22
                if (score > sjBestScore) {
                    sjBestScore = score
                    sjBestAction = action
                }
            }
            if (sjBestAction && sjBestScore > 0) return sjBestAction
            return safeSkillFallback(options)
        }
        case 'changxi_fance_use': {
            // 反侧：三项里挑一项，评分与报价共用 ai-quote-rules 的同一套公式，
            // 两边一旦不同就会出现「报价 → 放弃」的空转（引擎仍算一次成功动作）。
            // 用响应者本人（self），不能按 playerId 找：一名玩家操控三名武将，playerId 相同，
            // find 会拿到同队第一名武将的体力/手牌 → 报价说能用、面板却放弃，出牌阶段空转（seed 6180）。
            const zrSelf = self
            if (!zrSelf) return safeSkillFallback(options)
            const zrWounded = state.generals
                .filter((g) => g.alive && !isEnemy(state, g, playerId) && g.hp < g.maxHp).length
            const zrFoes = state.generals.filter((g) => g.alive && isEnemy(state, g, playerId))
            const { candle, peach, chuyi } = fanceScores(
                zrSelf, zrWounded, zrFoes, getHandLimit(zrSelf, state.generals),
                fanceCandleFieldCard(state, zrSelf))
            // 三项都按同一套收益分比较，不能因为 peach/chuyi 先判就压掉更划算的洞烛先机。
            const zrCandidates: Array<[string, number]> = [
                ['fance_candle', candle],
                ['fance_peach', peach],
                ['fance_chuyi', chuyi],
                ['fance_far', zrFoes.some(f => f.faction !== zrSelf.faction) ? 55 : 0],
                ['fance_borrow', 0],
            ]
            if (has('fance_exchange')) zrCandidates.push(['fance_exchange', 1])
            const zrBest = zrCandidates
                .filter(([action, score]) => has(action) && score > 0)
                .sort((a, b) => b[1] - a[1])[0]
            if (zrBest) return zrBest[0]
            return safeSkillFallback(options)
        }
        case 'changxi_fance_perm': {
            const pref = options.find(o => o.action === 'perm:0,1,2') ?? options.find(o => o.action.startsWith('perm:'))
            return pref?.action ?? safeSkillFallback(options)
        }
        case 'zhangyi_murui': {
            // 暮锐：白捡一次用牌。只在自己手里真有「现在打出去就赚」的牌时发动：
            // 带伤且有【桃】、有能指向敌人的【杀】、白嫖的摸牌/群体锦囊、或能补装备位。
            const mrSelf = self
            const mrHand = mrSelf?.hand ?? []
            if (!has('murui_use') || mrHand.length === 0) return safeSkillFallback(options)
            const mrFoes = state.generals.filter((g) => g.alive && isEnemy(state, g, playerId))
            const mrWounded = (mrSelf?.hp ?? 0) < (mrSelf?.maxHp ?? 3)
            const mrPeach = mrWounded && mrHand.some((c) => isPeach(c))
            const mrSlash = mrFoes.length > 0 && mrHand.some((c) => isSlash(c))
            const mrDraw = mrHand.some((c) => c.name === TrickCardName.DRAW_TWO
                || c.name === TrickCardName.PEACH_GARDEN || c.name === TrickCardName.HARVEST)
            const mrAoe = mrFoes.length > 0 && mrHand.some((c) => c.name === TrickCardName.BARBARIANS
                || c.name === TrickCardName.ARROWS)
            const mrEquip = mrHand.some((c) => c.category === CardCategory.EQUIPMENT)
            if (mrPeach || mrSlash || mrDraw || mrAoe || mrEquip) return 'murui_use'
            return safeSkillFallback(options)
        }
        case 'ganning_jie_qixi_recover': {
            // 奇袭复原：弃一张黑手牌换本阶段再拆一次。有黑牌且还有值得拆的目标就换。
            const gqSelf = self
            const hasBlack = !!gqSelf?.hand.some((c) => c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB)
            const leaveCard = gqSelf ? gqSelf.hand.length > 1 : false
            if (has('qixi_recover') && hasBlack && leaveCard) return 'qixi_recover'
            return safeSkillFallback(options)
        }
        case 'huatuo_jie_puji_recast': {
            // 普济①：重铸是「弃一张黑的、摸一张」，等价换牌。手里有黑色牌就换（有牌可换才发）。
            const pjSelf = self
            const hasBlack = !!pjSelf?.hand.some((c) => c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB)
            if (has('puji_recast') && hasBlack) return 'puji_recast'
            if (has('puji_show')) return 'puji_show'
            return safeSkillFallback(options)
        }
        case 'yangyi_xiaan': {
            // 狷狭：结束阶段纯白用锦囊（欠账是下个结束阶段才还）。
            // 默认找敌人；没有敌人时，只有「队友吃这一刀能卖血」（受伤有收益且满血）才发。
            const xaCands: number[] = ctx.yangyi_xiaan_cands ?? []
            const xaPool = xaCands.map((i) => state.generals[i]).filter((g) => !!g?.alive)
            const xaFoe = xaPool.some((g) => isEnemy(state, g, playerId))
            const xaBloodBag = xaPool.some((g) => damageBackfire(g) >= 8 && g.hp >= g.maxHp)
            if (has('xiaan') && (xaFoe || xaBloodBag)) return 'xiaan'
            return 'decline'
        }
        case 'yangyi_xiaan_pick': {
            // 狷狭选牌名：掉血（决斗）> 拆牌 > 顺牌 > 火攻；选满三张或没得挑就收手
            const xpOrder = ['trick:duel', 'trick:dismantle', 'trick:steal', 'trick:fire_attack']
            const xpPick = xpOrder.find((a) => has(a))
            return xpPick ?? (has('finish') ? 'finish' : safeSkillFallback(options))
        }
        case 'yangyi_xiaan_slash': {
            // 狷狭欠账：视为出【杀】打杨仪，债主是敌人就还账
            const xsOwner = state.generals[ctx.yangyi_xiaan_ownerIndex ?? -1]
            if (has('xiaan_slash') && xsOwner?.alive && isEnemy(state, xsOwner, playerId)) return 'xiaan_slash'
            return 'decline'
        }
        case 'yangyi_dingcuo': {
            // 定措：摸两张是纯收益（颜色不同再弃一张也净赚），一律发
            if (has('dingcuo')) return 'dingcuo'
            return safeSkillFallback(options)
        }
        case 'huangzhong_shan_cuifeng': {
            // 摧锋：三张里挑一张。目标手牌见底时【决斗】必掉血（无【杀】可出）；
            // 否则用【杀】（无距离无次数，目标得有【闪】）。【火攻】要自己再弃同花色，成本最高，放最后。
            const cfCands = ((ctx.huangzhong_shan_cuifeng_cands as number[] | undefined) ?? [])
                .map((i) => state.generals[i]).filter((g) => !!g?.alive)
            const cfThin = cfCands
                .filter((g) => isEnemy(state, g, playerId))
                .sort((a, b) => a.hand.length - b.hand.length)[0]
            if (cfThin && cfThin.hand.length <= 1 && has('cuifeng:duel')) return 'cuifeng:duel'
            if (has('cuifeng:attack')) return 'cuifeng:attack'
            if (has('cuifeng:duel')) return 'cuifeng:duel'
            if (has('cuifeng:fire_attack')) return 'cuifeng:fire_attack'
            return 'decline'
        }
        case 'huangzhong_shan_dennan': {
            // 登难：白嫖一张非伤害锦囊。无中生有纯赚；其次拆/顺（拆到关键牌的期望最高）；
            // 桃园结义会一起给敌人回血，只在自家更亏血时才考虑；五谷垫底（给敌人也发牌）。
            const dnOrder = ['dennan:draw_two', 'dennan:dismantle', 'dennan:steal']
            const dnPick = dnOrder.find((a) => has(a))
            if (dnPick) return dnPick
            if (has('dennan:peach_garden')) return 'dennan:peach_garden'
            if (has('dennan:harvest')) return 'dennan:harvest'
            return 'decline'
        }
        case 'liubei_shan_jishan': {
            // 积善：替队友挡刀（失去 1 体力 + 双方各摸一张），不给敌人挡。
            // 自己 1 血时不发动，避免把自己打进濒死；队友致命伤一定挡；
            // 非致命伤只在高伤害/队友残血且自己血线安全时挡，把防伤留给关键伤害。
            const jsTarget = state.generals[ctx.liubei_shan_jishan_targetIndex ?? -1]
            const jsAmount = ctx.liubei_shan_jishan_amount ?? 1
            const jsSelfHp = self?.hp ?? 0
            if (!jsTarget || isEnemy(state, jsTarget, playerId) || jsSelfHp <= 1) return 'decline'
            const jsLethal = jsTarget.hp - jsAmount <= 0
            if (has('confirm') && jsLethal) return 'confirm'
            if (has('confirm') && jsSelfHp >= 3 && (jsAmount >= 2 || jsTarget.hp <= 2)) return 'confirm'
            return 'decline'
        }
        case 'zhangjiao_shan_xiangru': {
            // 相濡：只在救队友或救自己时发；救敌人等于白送一张牌/两张弃牌。
            // 算清本回合第几次发动：第二次要弃两张，手牌紧张时不为救队友打空手牌。
            const xrTarget = state.generals[ctx.zhangjiao_shan_xiangru_targetIndex ?? -1]
            const xrPayer = state.generals[ctx.zhangjiao_shan_xiangru_payerIndex ?? -1]
            if (!xrTarget || !xrPayer) return 'decline'
            const xrSelf = !!self && xrTarget === self
            if (!xrSelf && isEnemy(state, xrTarget, playerId)) return 'decline'
            const xrAwakened = !!self?.xiangruAwakened
            const xrFirst = !self || self.xiangruCountTurn !== state.turnSerial
            const xrNeed = xrAwakened ? 2 : (xrFirst ? 1 : 2)
            if (xrPayer.hand.length < xrNeed) return 'decline'
            if (!xrSelf && xrPayer.hand.length <= xrNeed) return 'decline'
            if (has('confirm')) return 'confirm'
            return 'decline'
        }
        case 'zhangjiao_shan_jinglei': {
            // 惊雷：白嫖的雷电伤害，只要场上还有敌人就发
            const jlCands = ((ctx.zhangjiao_shan_jinglei_cands as number[] | undefined) ?? [])
                .map((i) => state.generals[i]).filter((g) => !!g?.alive)
            if (has('confirm') && jlCands.some((g) => isEnemy(state, g, playerId))) return 'confirm'
            return 'decline'
        }
        case 'lukang_shan_zhuwei_ask': {
            // 筑围后半段：只有候选（攻击范围内角色数为 0）里有敌人时才发
            const zwCands = ((ctx.lukang_shan_zhuwei_cands as number[] | undefined) ?? [])
                .map((i) => state.generals[i]).filter((g) => !!g?.alive)
            if (has('confirm') && zwCands.some((g) => isEnemy(state, g, playerId))) return 'confirm'
            return 'decline'
        }
        case 'lukang_shan_zhuwei_multi': {
            // 筑围前半段：别人打出群牌时顺手移一张装备，多半是为后半段铺垫
            if (has('confirm')) return 'confirm'
            return 'decline'
        }
        case 'lukang_shan_kuangjian_name': {
            // 匡谏：有敌人就转【杀】打出去；否则残血转【桃】，不然转【酒】留着加伤
            if (has(`kj:${BasicCardName.ATTACK}`) && state.generals.some((g) => g.alive && isEnemy(state, g, playerId))) {
                return `kj:${BasicCardName.ATTACK}`
            }
            if (has(`kj:${BasicCardName.PEACH}`) && (self?.hp ?? 4) < (self?.maxHp ?? 4)) {
                return `kj:${BasicCardName.PEACH}`
            }
            if (has(`kj:${BasicCardName.WINE}`)) return `kj:${BasicCardName.WINE}`
            return safeSkillFallback(options)
        }
        case 'simayi_shan_tuigu': {
            // 蜕骨：翻面跳过本回合 + 摸 X 张（X=存活势力数）+ 回合结束补一个额外回合，
            // 等于拿一次「本回合的空过」换一整个额外回合和 X 张牌，长期净赚；
            // 但若自己已经残血（≤1）就先不翻，免得把手牌上限的加成都浪费在挨打上。
            if (has('confirm') && (self?.hp ?? 0) >= 2) return 'confirm'
            return 'decline'
        }
        case 'yangfeng_mou_zhuobo': {
            // 逐波：歧抉前要失去 1 点体力，「其」是造成伤害的人；歧抉后（zhuoboFree / 受改）不再付体力。
            const zbFree = !!(self as any)?.zhuoboFree
            const zbTarget = state.generals[(ctx.yangfeng_mou_zhuobo_targetIndex as number) ?? -1]
            const zbAmount = (ctx.yangfeng_mou_zhuobo_amount as number) || 1
            const zbSelfIdx = state.generals.indexOf(self as any)
            if (!zbTarget) return 'decline'
            const zbHitsSelf = state.generals.indexOf(zbTarget) === zbSelfIdx
            const zbFoe = zbTarget.alive && isEnemy(state, zbTarget, playerId)
            // 自己挨打：加伤只会更疼；free 时白摸两张，否则不值得再掉一血
            if (zbHitsSelf) {
                if (zbFree && has('zhuobo_draw')) return 'zhuobo_draw'
                return 'decline'
            }
            if (zbFoe) {
                // 这一下就能打死：加伤直接收走（free 时白赚）
                if (zbTarget.hp - zbAmount <= 0 && has('zhuobo_boost')) return 'zhuobo_boost'
                if (zbFree) return has('zhuobo_boost') ? 'zhuobo_boost' : 'decline'
                // 非 free：血量够厚才用 1 点体力换 1 点伤害
                if ((self?.hp ?? 0) >= 3 && has('zhuobo_boost')) return 'zhuobo_boost'
                return 'decline'
            }
            // 打在队友身上：双方各摸两张是纯赚；free 时也可以改成加伤（避免给对面送牌），但队友更缺牌
            if (has('zhuobo_draw')) return 'zhuobo_draw'
            return 'decline'
        }
        case 'zhangni_juanwang_pay': {
            // 捐往：拼点没赢时由输家付代价。「用拼点牌打出去」既是一刀，又能继续拼点，
            // 比掉 1 点体力值钱得多；只有手里没有伤害牌可打时才认掉血。
            if (has('juanwang_card')) return 'juanwang_card'
            if (has('juanwang_hp')) return 'juanwang_hp'
            return safeSkillFallback(options)
        }
        case 'huatuo_jie_puji_show': {
            // 普济②：只有全红才让主人摸一张，否则展示纯属泄底
            const pjSelf2 = self
            const allRed = !!pjSelf2 && pjSelf2.hand.length > 0
                && pjSelf2.hand.every((c) => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND)
            if (has('puji_show') && allRed) return 'puji_show'
            return safeSkillFallback(options)
        }
        case 'luoxian_sp_guoyi': {
            // 果毅：结束阶段按本回合失去过的牌类型数依次「卜算3 / 摸2 / 伤害1」，
            // 三项都不亏牌（卜算只是看牌再摆回去），只要有一项就发。
            const gyKinds = Number(ctx.luoxian_sp_guoyi_kinds ?? 0)
            if (has('guoyi_yes') && gyKinds > 0) return 'guoyi_yes'
            return has('decline') ? 'decline' : safeSkillFallback(options)
        }
        case 'liubian_xiaming': {
            // 辖命：把一张手牌交给队友。虚尊让「出牌阶段用牌就摸两张」，手牌只会越滚越多，
            // 交出去等于把溢出的一张换成队友的防御牌；但回合结束若已不超上限，给牌是纯亏。
            const xmHand = self?.hand.length ?? 0
            const xmAlly = !!self && state.generals.some((g) => g.alive && g !== self
                && !isEnemy(state, g, playerId))
            const xmAt = String(ctx.liubian_xiaming_at ?? 'start')
            const xmGiveUp = has('decline') ? 'decline' : safeSkillFallback(options)
            if (!xmAlly || xmHand < 2) return xmGiveUp
            if (xmAt === 'end' && xmHand <= (self?.maxHp ?? 0)) return xmGiveUp
            if (has('xiaming_yes')) return 'xiaming_yes'
            return has('confirm') ? 'confirm' : xmGiveUp
        }
        case 'yujin_jie_zhenjun_ask': {
            // 镇军：准备阶段优先拆敌人区域内的牌；没有敌人可拆时不空发
            const zjFoes = state.generals.filter(g => g.alive && isEnemy(state, g, playerId)
                && g.hand.length + equippedCards(g).length > 0)
            if (zjFoes.length > 0 && has('accept')) return 'accept'
            return has('decline') ? 'decline' : safeSkillFallback(options)
        }
        case 'yujin_jie_zhenjun_mode': {
            // 镇军选项：拆敌人时自己弃牌阻止其摸牌（代价小则弃，否则宁可让其摸）；
            // 拆队友/自己时选结束阶段摸牌补回来
            const zjTarget = state.generals[Number(ctx.yujin_jie_zhenjun_target ?? -1)]
            const zjNonEquip = Number(ctx.yujin_jie_zhenjun_nonEquip ?? 0)
            const zjEnemy = !!zjTarget?.alive && isEnemy(state, zjTarget, playerId)
            if (zjEnemy) {
                const zjSelfPool = self ? self.hand.length + equippedCards(self).length : 0
                if (has('selfDiscard') && (zjNonEquip <= 1 || zjSelfPool > zjNonEquip + 1)) return 'selfDiscard'
                if (has('endDraw')) return 'endDraw'
                return has('selfDiscard') ? 'selfDiscard' : safeSkillFallback(options)
            }
            if (has('endDraw')) return 'endDraw'
            if (has('selfDiscard')) return 'selfDiscard'
            return safeSkillFallback(options)
        }
        case 'sunjun_beizhu_swap': {
            // 备诛交换：条件门槛跟着位置走，把「摸牌」往前挪等于把门槛从 3 降到 1/2，
            // 更容易达成；挪到不能再前就不交换。
            const bzPlan0 = (ctx.sunjun_beizhu_plan as number[] | undefined) ?? [0, 1, 2]
            let bzBest = 'decline'
            let bzPos = bzPlan0.indexOf(2)
            for (const [act, a, b] of [['swap01', 0, 1], ['swap12', 1, 2]] as Array<[string, number, number]>) {
                const np = [...bzPlan0]
                const tmp = np[a]
                np[a] = np[b]
                np[b] = tmp
                if (np.indexOf(2) < bzPos) {
                    bzPos = np.indexOf(2)
                    bzBest = act
                }
            }
            return has(bzBest) ? bzBest : 'decline'
        }
        case 'sunjun_beizhu_ask': {
            // 备诛：满足的条件项越多收益越高。优先自己执行「摸牌」项（纯赚），
            // 没有摸牌项就执行弃牌项（拆对手），把伤害项留给指定的一名角色。
            const bzPlan = (ctx.sunjun_beizhu_plan as number[] | undefined) ?? []
            for (let p = 0; p < bzPlan.length; p++) {
                if (bzPlan[p] === 2 && has(`exec:${p}`)) return `exec:${p}`
            }
            for (let p = 0; p < bzPlan.length; p++) {
                if (bzPlan[p] === 1 && has(`exec:${p}`)) return `exec:${p}`
            }
            for (let p = 0; p < bzPlan.length; p++) {
                if (has(`exec:${p}`)) return `exec:${p}`
            }
            return 'decline'
        }
        case 'xiahouyuan_sp_shensu_ask': {
            // 神速：额外回合 + 无距离限制，代价是回合结束翻面（下个回合被跳过）。
            // 血量太低时额外回合容易被一波带走，所以 2 血以上才抢，残局（敌方 2 人以内）也抢。
            const ssHp = self?.hp ?? 0
            const ssEnemies = state.generals.filter((g) => g.alive && self && isEnemy(state, g, playerId)).length
            if (has('accept') && (ssHp >= 2 || ssEnemies <= 2)) return 'accept'
            return has('decline') ? 'decline' : safeSkillFallback(options)
        }
        case 'weiyan_shi_zhuangshi_discard': {
            // 壮誓①（势魏延）：牌多且有两张以上非桃/闪/无懈的废牌可弃时才付出，手牌≤2留着打输出
            const zsHand = self?.hand ?? []
            const zsSafe = zsHand.filter((c) => !isDodge(c) && !isPeach(c)
                && c.name !== TrickCardName.NEGATE).length
            if (has('execute') && zsHand.length >= 3 && zsSafe >= 2) return 'execute'
            return has('decline') ? 'decline' : safeSkillFallback(options)
        }
        case 'weiyan_shi_zhuangshi_hp': {
            // 壮誓②：手里至少两张可用进攻牌（才需要补出杀次数）且血线≥3 时，才拿 1 点体力换「不计次数」
            const zsHp = self?.hp ?? 0
            const zsAttacks = (self?.hand ?? []).filter((c) => isSlash(c)
                || c.name === TrickCardName.DUEL).length
            if (zsHp >= 3 && zsAttacks >= 2 && has('lose1')) return 'lose1'
            return has('lose0') ? 'lose0' : safeSkillFallback(options)
        }
        case 'liuqi_sp_wenji_choice': {
            // 问计（SP刘琦）：牌少的角色（尤其被集火的一血）宁可隐身——不交牌、还不能被打；
            // 手牌充裕就交一张最便宜的，隐身并不妨碍对手继续打别人。
            const wjHp = self?.hp ?? 0
            const wjHand = self?.hand?.length ?? 0
            const wjThreatened = state.generals.filter((g) => g.alive && self && isEnemy(state, g, playerId)).length >= 2
            if (wjHand === 0) return has('hide') ? 'hide' : safeSkillFallback(options)
            if (has('hide') && (wjHp <= 1 || (wjHand <= 1 && wjThreatened))) return 'hide'
            return has('give') ? 'give' : safeSkillFallback(options)
        }
        case 'gongsunzan_mou_baojing_mode': {
            // 保京：按实际选中的那名角色决定方向——对敌人压低攻击范围（压到不大于自己的体力值，触发剿狄加伤/拿牌），
    // 对队友加攻击范围；若敌人范围已是 1 无可再压则改为 +1。
            const bjTarget = state.generals[Number(ctx.gongsunzan_mou_baojing_target ?? -1)]
            const bjIsEnemy = !!bjTarget?.alive && isEnemy(state, bjTarget, playerId)
            if (bjIsEnemy) {
                const bjRange = self ? getAttackRange(bjTarget, self, state.generals).range : 1
                if (has('minus') && bjRange > 1) return 'minus'
                if (has('plus')) return 'plus'
                if (has('minus')) return 'minus'
                return safeSkillFallback(options)
            }
            if (has('plus')) return 'plus'
            return safeSkillFallback(options)
        }
        // 当先（廖化）：优先不相邻阶段避免失血；3 血以上再用相邻的摸牌+出牌换过牌与行动
        case 'liaohua_dangxian': {
            const dxHp = self?.hp ?? 4
            const first = dxHp >= 3 ? 'pair:draw:action' : 'pair:judge:action'
            if (has(first)) return first
            return safeSkillFallback(options)
        }
        // 伏枥（廖化）：准备阶段换【闪】、结束阶段换【杀】；只在换完后自己牌更少（可决斗对方）时发动
        case 'liaohua_fuxi_prep':
        case 'liaohua_fuxi_end': {
            const fxName = skillId === 'liaohua_fuxi_prep' ? String(BasicCardName.DODGE) : String(BasicCardName.ATTACK)
            const fxHand = self?.hand ?? []
            const fxMine = fxHand.filter(c => String(c.name) === fxName).length
            if (fxMine <= 0) return has('decline') ? 'decline' : safeSkillFallback(options)
            let fxBest = ''
            let fxBestScore = 0
            const fxOwner = self
            for (const opt of options) {
                if (!opt.action.startsWith('t:')) continue
                const fxTarget = state.generals[Number(opt.action.slice(2))]
                if (!fxTarget?.alive) continue
                const fxTheirs = fxTarget.hand.filter(c => String(c.name) === fxName).length
                const myAfter = fxHand.length - fxMine + fxTheirs
                const tgtAfter = fxTarget.hand.length - fxTheirs + fxMine
                const targetEnemy = !!fxOwner && isEnemy(state, fxTarget, fxOwner.playerId)
                let score = (fxTheirs - fxMine) * 20
                    + (fxTarget.hand.length - fxHand.length) * 2
                if (myAfter < tgtAfter) score += targetEnemy ? 70 : -70
                else if (myAfter > tgtAfter) score += targetEnemy ? -40 : 20
                // 没换到更多杀/闪时不做纯亏牌交换（除非换完能对敌人发起决斗）
                if (fxTheirs <= fxMine && score <= 0) continue
                if (score > fxBestScore) {
                    fxBestScore = score
                    fxBest = opt.action
                }
            }
            if (fxBest) return fxBest
            return has('decline') ? 'decline' : safeSkillFallback(options)
        }
        // 伏枥决斗：手里有【杀】才接，否则容易反伤自己
        case 'liaohua_fuxi_duel': {
            if (!has('confirm')) return safeSkillFallback(options)
            const fxDuelHand = self?.hand ?? []
            const fxHasSlash = fxDuelHand.some(c =>
                String(c.name) === BasicCardName.ATTACK || String(c.name).includes('slash'))
            if (fxHasSlash) return 'confirm'
            return has('decline') ? 'decline' : 'confirm'
        }
        case 'caiwenji_sp_linglong': {
            const owner = state.generals[(ctx.caiwenji_sp_linglong_ownerIndex as number) ?? -1]
            if (!owner) return safeSkillFallback(options)
            const ownerIsEnemy = !!self && isEnemy(state, owner, self.playerId)
            if (ownerIsEnemy) {
                // 对敌方而言两种都是收益：优先给收益较小的一项（满血时回血无效，否则给牌）
                if (has('heal') && owner.hp >= owner.maxHp) return 'heal'
                return has('draw') ? 'draw' : safeSkillFallback(options)
            }
            if (has('heal') && owner.hp < owner.maxHp && owner.hp <= 1) return 'heal'
            return has('draw') ? 'draw' : (has('heal') ? 'heal' : safeSkillFallback(options))
        }
        case 'wangcan_sanwen': {
            return has('confirm') ? 'confirm' : safeSkillFallback(options)
        }
        case 'wangcan_qiai': {
            return has('confirm') ? 'confirm' : safeSkillFallback(options)
        }
        case 'wangcan_denglou': {
            const stage = String(ctx.wangcan_denglou_stage ?? 'initial')
            if (stage === 'choose' || stage === 'borrow') {
                const opt = options.find(o => !(o as { disabled?: boolean }).disabled && o.action !== 'decline' && o.action !== 'cancel')
                return opt ? opt.action : safeSkillFallback(options)
            }
            return has('confirm') ? 'confirm' : safeSkillFallback(options)
        }
        default: {
            // 未登记选项：按语义打分。能判出正收益就发动，判不出才放弃；
            // 旧实现一律放弃，等于让没写分支的技能整局打不出去。
            const decision = decideUnregisteredSkill(options, {
                hp: self?.hp ?? 3,
                maxHp: self?.maxHp ?? 3,
            })
            return decision.option
        }
    }
}




