/**
 * 锁定技的行动选择层 AI（出牌阶段后处理）。
 *
 * 锁定技没有“是否发动”的自由，但玩家仍可通过是否行动、行动顺序、选牌、选目标、
 * 选项来影响其触发 / 规避。这里集中处理那些“纯自动结算”之外、需要出牌排序的锁定技；
 * 不改变 engine 的锁定技结算，只调整已生成候选 option 的分数。
 */
import type { Card, GameState, GeneralInstance } from 'sgsoffline-shared'
import { currentRound } from './game-actions/base'
import { juntunThreshold } from './game-actions/dengai-sp-skills'
import { isSlashCard } from './card-utils'
import { generalHasSkillMaybe as knowsSkill } from './skill-state'

interface LockedPlayOption {
    key: string
    score: number
    value?: { immediate: number; strategic: number }
    act?: { kind?: string; cardId?: string; targetIndices?: number[] }
}

const isBlackCard = (card: Pick<Card, 'suit'>): boolean => card.suit === 'spade' || card.suit === 'club'

const DAMAGE_KEYS = new Set(['slash', 'duel', 'fire_attack', 'barbarians', 'arrows', 'slash_conduit'])
const DRAW_KEYS = new Set(['draw_two', 'harvest', 'iron_chain_recast'])
const HEAL_KEYS = new Set(['peach', 'peach_garden'])

function addScore(option: LockedPlayOption, delta: number): void {
    if (!delta) return
    option.score += delta
    if (option.value) {
        option.value = {
            ...option.value,
            immediate: option.value.immediate + delta,
            strategic: option.value.strategic + delta,
        }
    }
}

function isEnemyIndex(state: GameState, index: number, activeIndex: number): boolean {
    const self = state.generals[activeIndex]
    const target = state.generals[index]
    if (!self || !target || index === activeIndex) return false
    return target.faction !== self.faction
}

/** 袁术【倾鼎】当前候选动作对应的“项” */
function qingdingKindOf(key: string): 'draw' | 'heal' | 'damage' | undefined {
    if (DRAW_KEYS.has(key)) return 'draw'
    if (HEAL_KEYS.has(key)) return 'heal'
    if (DAMAGE_KEYS.has(key)) return 'damage'
    return undefined
}

/** 袁术【倾鼎】：一项已执行时优先做另一个项拿双倍；已两项且本回合未用额外时规避会被取消的第三项 */
function adjustQingdingOption(state: GameState, active: GeneralInstance, option: LockedPlayOption): void {
    if (!knowsSkill(active, 'yuanshu_qingding')) return
    if (active.qingdingDeleted) return
    const kind = qingdingKindOf(option.key)
    if (!kind) return
    const round = currentRound(state)
    const items = active.qingdingRound === round ? (active.qingdingItems ?? []) : []
    if (items.length === 0) return
    const usedExtraThisTurn = (active.qingdingTurn ?? -1) === (state.turnSerial ?? 0)
    if (items.length === 1 && !usedExtraThisTurn) {
        if (kind !== items[0]) addScore(option, 45) // 第二项：多执行一次（伤害翻倍 / 双摸 / 双回）
        return
    }
    if (items.length === 2 && !usedExtraThisTurn) {
        const missing = (['draw', 'heal', 'damage'] as const).find((k) => !items.includes(k))
        if (missing && kind === missing) addScore(option, -999) // 第三项：本回合会被取消，不能主动撞
        return
    }
    if (items.length >= 3) addScore(option, 45) // 三项已齐，下一项删除本行并多执行一次
}

/** 界张飞【咆哮②】：杀被闪抵消后本回合下一次杀伤害 +1，应趁加伤窗口先出杀而不是先摸牌/上装备 */
function adjustPaoxiaoOption(active: GeneralInstance, option: LockedPlayOption): void {
    if (!knowsSkill(active, 'zhangfei_jie_paoxiao')) return
    if (!active.paoxiaoBonus) return
    if (option.key === 'slash') addScore(option, 50)
    if (DRAW_KEYS.has(option.key)) addScore(option, -150)
}

/**
 * 崩坏（界董卓 / 觉醒诸葛诞）：结束阶段必掉血/减上限，会越打越弱。
 * 当自己不是全场最低体力时，应在崩坏落地前把伤害牌打出去，避免拖到后期被拖死。
 */
function adjustBanghuaiOption(state: GameState, active: GeneralInstance, option: LockedPlayOption): void {
    if (!knowsSkill(active, 'dongzhuo_banghuai') && !knowsSkill(active, 'zhugedan_benghuai')) return
    const minHp = Math.min(...state.generals.filter(g => g.alive).map(g => g.hp))
    if (active.hp <= minHp) return // 已是全场最低，本次结束阶段不触发崩坏
    if (DRAW_KEYS.has(option.key)) addScore(option, -150)
    else if (DAMAGE_KEYS.has(option.key)) addScore(option, 20)
}

/** 闪刘备【振鞘②】：武器栏无牌时【杀】结算两次，应保留空武器栏先出杀，不急着上武器 */
function adjustZhenqiaoOption(active: GeneralInstance, option: LockedPlayOption): void {
    if (!knowsSkill(active, 'liubei_shan_zhenqiao')) return
    if (active.equip.weapon) return
    if (option.key === 'slash') addScore(option, 30)
    if (option.key === 'equip_weapon' && active.hand.some(isSlashCard)) addScore(option, -150)
}

/** 司马朗【兴化】：回复1后摸2 / 摸至少2后回复1；血量不满时优先能触发另一端的回复与过牌 */
function adjustXinghuaOption(active: GeneralInstance, option: LockedPlayOption): void {
    if (!knowsSkill(active, 'simalang_xinghua')) return
    if (active.hp >= active.maxHp) return
    if (option.key === 'peach') addScore(option, 20)
    else if (DRAW_KEYS.has(option.key)) addScore(option, 10)
}

/** 花鬘【象阵】 / 界孟获【祸首】：【南蛮入侵】对自身无效（且能转为收益），应更愿意主动开南蛮 */
function adjustNanmanOwnerOption(active: GeneralInstance, option: LockedPlayOption): void {
    if (option.key !== 'barbarians') return
    if (knowsSkill(active, 'huaman_xiangzhen') || knowsSkill(active, 'menghuo_jie_huoshou')) addScore(option, 15)
}

/**
 * 全场光环：SP曹髦发动【决进】后，牌堆/弃牌堆/场上/所有角色的【闪】【桃】【酒】都已移出游戏。
 * 此后所有角色都应按“无闪可避、无桃可救”的新规则打：伤害牌更值钱，防具（八阵图等）相对更重要。
 */
function adjustJuejinGlobalOption(state: GameState, option: LockedPlayOption): void {
    const juejinDone = state.generals.some(g => (g.usedLimitedSkills ?? []).includes('caomao_sp_juejin'))
    if (!juejinDone) return
    if (DAMAGE_KEYS.has(option.key) || option.key === 'equip_armor') addScore(option, 12)
}

/** 界丁奉【短兵】：两张牌目标有重合但不完全相同 → 重合目标各受 1 点伤害 */
function duanbingOverlapCount(state: GameState, activeIndex: number, prev: number[], option: LockedPlayOption): number {
    const act = option.act
    if (!act || act.kind !== 'card') return 0
    const raw = act.targetIndices
    if (!raw || raw.length === 0) return 0
    const targets = [...new Set(raw)].filter((i) => i >= 0 && i !== activeIndex)
    if (targets.length === 0) return 0
    const same = targets.length === prev.length && targets.every((i) => prev.includes(i))
    if (same) return 0
    return targets.filter((i) => prev.includes(i) && isEnemyIndex(state, i, activeIndex)).length
}

/** SP邓艾【军屯】：距阈值只差 1 张时，先出即时生效的进攻/控制牌触发军屯，别先把抽牌锦囊打掉 */
function adjustJuntunOption(active: GeneralInstance, option: LockedPlayOption): void {
    if (!knowsSkill(active, 'dengai_sp_juntun')) return
    if (active.juntunTriggeredTurn !== undefined) return // 本回合已触发过：候选由引擎封牌过滤
    const threshold = juntunThreshold(active)
    if (threshold <= 0) return
    const lost = active.juntunLostCount ?? 0
    if (lost < threshold - 1) return
    if (DRAW_KEYS.has(option.key)) addScore(option, -150)
    else if (DAMAGE_KEYS.has(option.key) || option.key === 'dismantle' || option.key === 'steal'
        || option.key === 'overindulgence' || option.key === 'supply_shortage' || option.key === 'borrow_sword') {
        addScore(option, 20)
    }
}

export function applyLockedSkillPlayAdjustments(
    state: GameState,
    active: GeneralInstance,
    options: LockedPlayOption[],
): void {
    const activeIndex = state.generals.indexOf(active)
    const duanbingPrev = activeIndex >= 0
        && knowsSkill(active, 'dingfeng_jie_duanbing')
        && active.duanbingPrevTurn === state.turnSerial
        && active.duanbingPrevTargets && active.duanbingPrevTargets.length > 0
        ? active.duanbingPrevTargets : null
    const duanbingTriggerable = !!duanbingPrev && options.some((option) =>
        duanbingOverlapCount(state, activeIndex, duanbingPrev, option) > 0)
    for (const option of options) {
        adjustJuntunOption(active, option)
        adjustPaoxiaoOption(active, option)
        adjustQingdingOption(state, active, option)
        adjustBanghuaiOption(state, active, option)
        adjustZhenqiaoOption(active, option)
        adjustXinghuaOption(active, option)
        adjustNanmanOwnerOption(active, option)
        adjustJuejinGlobalOption(state, option)
        if (duanbingTriggerable && duanbingPrev) {
            const overlap = duanbingOverlapCount(state, activeIndex, duanbingPrev, option)
            if (overlap > 0) addScore(option, Math.min(70, 35 * overlap))
            else if (DRAW_KEYS.has(option.key)) addScore(option, -150) // 有可触发的短兵牌时，摸牌锦囊让位
        }
    }
}

/** 备战：判断某张杀是否该因星黄忠【势敌】黑杀不可响应而优先 */
export function shidiBlackSlashBonus(active: GeneralInstance, card: Card | undefined): number {
    if (!card || !knowsSkill(active, 'huangzhong_xing_shidi')) return 0
    return isBlackCard(card) ? 18 : 0
}
