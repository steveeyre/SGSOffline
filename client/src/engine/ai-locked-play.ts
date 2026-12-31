/**
 * 锁定技的行动选择层 AI（出牌阶段后处理）。
 *
 * 锁定技没有“是否发动”的自由，但玩家仍可通过是否行动、行动顺序、选牌、选目标、
 * 选项来影响其触发 / 规避。这里集中处理那些“纯自动结算”之外、需要出牌排序的锁定技；
 * 不改变 engine 的锁定技结算，只调整已生成候选 option 的分数。
 */
import { EquipSlot, type Card, type GameState, type GeneralInstance } from 'sgsoffline-shared'
import { currentRound } from './game-actions/base'
import { getAttackRange, getHandLimit } from './game-state'
import { juntunThreshold } from './game-actions/dengai-sp-skills'
import { zaozhiPreview } from './game-actions/zaozhi-skills'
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

/** 枣祗【积粟】：锁定技的触发取决于“置牌后 X 未增加”；优先打能触发积粟的手牌（不弃牌还摸牌），
 *  尤其摸牌数更多的牌；当手里有可触发牌时，避免先打不触发的高点数牌打乱手牌数。 */
/** 祖逖【积谷】：出牌阶段未使用【杀】则跳过弃牌并让之后每阶段出杀次数+1。
 *  手里明显溢出（弃牌阶段会弃至少2张）且当前【杀】不能斩杀时，优先保留不出杀的积谷收益；
 *  手牌不溢出时正常出杀。 */
function adjustJiguOption(state: GameState, active: GeneralInstance, option: LockedPlayOption): void {
    if (!knowsSkill(active, 'zuti_jigu')) return
    if (active.zutiJiguSlashTurn === state.turnSerial) return
    const act = option.act
    if (!act || act.kind !== 'card' || !act.cardId) return
    const card = active.hand.find(c => c.id === act.cardId)
    if (!card || !isSlashCard(card)) return
    const activeIdx = state.generals.indexOf(active)
    const canKill = (act.targetIndices ?? []).some((i) => {
        const tgt = state.generals[i]
        return !!tgt && tgt.alive && isEnemyIndex(state, i, activeIdx) && tgt.hp <= 1
    })
    if (canKill) {
        addScore(option, 20)
        return
    }
    const excess = active.hand.length - getHandLimit(active, state.generals)
    if (excess >= 2) addScore(option, -35)
    else if (excess <= 0) addScore(option, 8)
}
function adjustKejiOption(state: GameState, active: GeneralInstance, option: LockedPlayOption): void {
  // 克己（界吕蒙）：本回合未使用或打出过【杀】则跳过弃牌阶段。
  // 手牌溢出时优先不主动出【杀】以保留克己；可斩杀时仍出【杀】。
  if (!knowsSkill(active, 'lvmeng_jie_keji')) return
  if (state.attackUsedThisTurn !== 0 || (active.basicUsedThisTurn ?? []).includes('attack')) return
  if (option.act?.kind !== 'card' || !option.act.cardId) return
  const card = active.hand.find(c => c.id === option.act!.cardId)
  if (!card || !isSlashCard(card)) return
  const targets = option.act.targetIndices ?? []
  const activeIdx = state.generals.indexOf(active)
  const canKill = targets.some(i => {
    const g = state.generals[i]
    return !!g && g.alive && isEnemyIndex(state, i, activeIdx) && g.hp <= 1
  })
  if (canKill) { addScore(option, 20); return }
  const excess = active.hand.length - getHandLimit(active, state.generals)
  if (excess >= 2) addScore(option, -35)
  else if (excess <= 0) addScore(option, 8)
}
function adjustQuyiOption(state: GameState, active: GeneralInstance, option: LockedPlayOption): void {
  // 麹义：伏骑（距离 1 的目标不能响应【杀】/普通锦囊）+ 骄恣（手牌唯一最多时伤害 +1）
  if (!knowsSkill(active, 'quyi_fuqi') && !knowsSkill(active, 'quyi_jiaozi')) return
  if (option.act?.kind !== 'card' || !option.act.cardId) return
  const card = active.hand.find(c => c.id === option.act!.cardId)
  if (!card) return
  const activeIdx = state.generals.indexOf(active)
  if (knowsSkill(active, 'quyi_fuqi') && (card.equipSlot === EquipSlot.PLUS_HORSE || card.name === 'plus_horse')) {
    // 攻略：不要上 +1 坐骑让身边距离 1 的敌人脱离伏骑封锁范围
    const adjacentEnemies = state.generals.some((g, i) =>
      g.alive && i !== activeIdx && isEnemyIndex(state, i, activeIdx)
      && getAttackRange(active, g, state.generals).distance === 1)
    if (adjacentEnemies) addScore(option, -30)
  }
  if (knowsSkill(active, 'quyi_jiaozi') && isSlashCard(card)) {
    const maxOtherHand = Math.max(0, ...state.generals.filter((g, i) => g.alive && i !== activeIdx).map(g => g.hand.length))
    const uniqueMax = active.hand.length > maxOtherHand
    if (uniqueMax) {
      const targets = option.act.targetIndices ?? []
      const hitsAdjacentEnemy = targets.some(i => state.generals[i]?.alive && isEnemyIndex(state, i, activeIdx)
        && getAttackRange(active, state.generals[i], state.generals).distance === 1)
      if (hitsAdjacentEnemy) addScore(option, 18)
      else if (targets.some(i => state.generals[i]?.alive && isEnemyIndex(state, i, activeIdx))) addScore(option, 12)
    }
  }
}
function adjustFengliaoOption(state: GameState, active: GeneralInstance, option: LockedPlayOption): void {
  // 神庞统【凤燎】：转换技，使用牌指定唯一目标后，阳令其摸 1，阴对其造成 1 点火焰伤害。
  if (!knowsSkill(active, 'pangtong_shen_fengliao')) return
  if (option.act?.kind !== 'card' || !option.act.cardId) return
  const card = active.hand.find(c => c.id === option.act!.cardId)
  if (!card || card.category === 'equipment') return
  const targets = option.act.targetIndices ?? []
  if (targets.length !== 1) return
  const activeIdx = state.generals.indexOf(active)
  const ti = targets[0]
  const target = state.generals[ti]
  if (!target?.alive || ti === activeIdx) return
  const yang = active.pangtongShenFengliaoYang !== false
  const enemy = isEnemyIndex(state, ti, activeIdx)
  if (yang) {
    // 阳：给队友补牌，不要把摸牌送给敌人
    addScore(option, enemy ? -20 : 15)
  } else {
    // 阴：火伤打敌人（横置传导更佳），不要烧队友
    if (enemy) addScore(option, target.chained ? 22 : 15)
    else addScore(option, -25)
  }
}
function adjustWangaiOption(state: GameState, active: GeneralInstance, option: LockedPlayOption): void {
  // 王皑【勤励】：回合结束时弃光“勤励”牌，手牌为空时伤害等于弃牌数（否则固定 1）。
  // 自己回合优先用掉非“勤励”牌，保留“勤励”牌蓄爆；仅有“勤励”牌时非斩杀不轻易消耗。
  if (!knowsSkill(active, 'wangai_qinli')) return
  const markIds = active.qinliCardIds ?? []
  if (markIds.length === 0) return
  if (option.act?.kind !== 'card' || !option.act.cardId) return
  const card = active.hand.find(c => c.id === option.act!.cardId)
  if (!card) return
  const isMarked = markIds.includes(card.id)
  if (!isMarked) {
    addScore(option, 18)
    return
  }
  const activeIdx = state.generals.indexOf(active)
  const targets = option.act.targetIndices ?? []
  const canKill = targets.some(i => {
    const g = state.generals[i]
    return !!g && g.alive && isEnemyIndex(state, i, activeIdx) && g.hp <= 1
  })
  if (canKill) addScore(option, 10)
  else addScore(option, -15)
}
function adjustXiongjinOption(state: GameState, active: GeneralInstance, option: LockedPlayOption): void {
  // 星董卓【雄进】：自己发动后本回合弃牌阶段弃光非基本牌。
  // 出牌阶段应先用掉非基本牌（否则白弃），并保留基本牌用于回合外防御。
  if (!knowsSkill(active, 'dongzhuo_xing_xiongjin')) return
  if (active.xiongjinDiscardKind !== 'nonbasic' || active.xiongjinDiscardTurn !== state.turnSerial) return
  if (option.act?.kind !== 'card' || !option.act.cardId) return
  const card = active.hand.find(c => c.id === option.act!.cardId)
  if (!card) return
  addScore(option, card.category === 'basic' ? -5 : 15)
}
function adjustJisuOption(active: GeneralInstance, option: LockedPlayOption): void {
    if (!knowsSkill(active, 'zaozhi_jisu')) return
    const act = option.act
    if (!act || act.kind !== 'card' || !act.cardId) return
    const card = active.hand.find(c => c.id === act.cardId)
    if (!card) return
    const pv = zaozhiPreview(active, card)
    if (pv.allowed) {
        addScore(option, 25 + pv.drawCount * 15)
        return
    }
    // 手里存在可触发积粟的牌时，不触发的高价值牌先让位
    const hasTriggerable = active.hand.some(c => zaozhiPreview(active, c).allowed)
    if (hasTriggerable) addScore(option, -20)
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
        adjustJisuOption(active, option)
        adjustJiguOption(state, active, option)
  adjustKejiOption(state, active, option)
  adjustQuyiOption(state, active, option)
  adjustFengliaoOption(state, active, option)
  adjustWangaiOption(state, active, option)
  adjustXiongjinOption(state, active, option)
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
