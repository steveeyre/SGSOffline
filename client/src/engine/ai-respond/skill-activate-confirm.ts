/**
 * 技能发动确认的 AI 取值：这个技能要不要发动、要付哪几张牌作代价。按技能 id 分节，是 AI 响应侧最大的一块。
 *
 * 依赖从 `./deps` 取（见该文件里的活绑定），本文件不自己 import 结算层。
 */
import { zhimengTarget, pickShuomengPindianCard } from './shared'
import { aliveEnemies, equippedCards, equipCardValue, isDodge, isEnemy, isPeach, isSlash, lowestValueCardsWithEquip, myGenerals } from './deps'
import { keepValue, staticKeepValue } from '../ai-keep-context'
import { guessHand, knownHand } from '../ai-memory'
import { effectiveDamage, damageSeverity, damageTriggerValue } from '../ai-damage'
import { slashNature } from '../ai-forecast'
import { isWeak } from '../ai-policy'
import { damageBackfire } from '../ai-synergy'
import { aiHasArmor, aiWeaponCard } from '../ai-equip'
import { focusMargin, tauntPresetOf } from '../ai-taunt'
import { chooseDongxuYangMove, hongyuanPicks, hongyuanShouldActivate, jijiangOwnerChoice, jijiangVictimChoice, pickDimengPair, pickFankuiTransferCardId, planTuxi, zhaduoDuelDanger } from '../ai-respond-helpers'
import { findRennengLord, kongchengGiftBlocked, pickDinganFollowUpChoice, pickFuningPlan, pickTianxiangTarget, rennengSlotRanking, stealableEquipSlots } from '../general-playbook'
import { pickSkillOption } from '../ai-skill-option'
import { skillScoreOf } from '../local-ai'
import { handleReferenceVariantConfirm } from '../ai-reference-variants'
import { xiahuiLocksCard } from '../game-actions/legal-gates'
import { currentPhaseKey, getCentralCards, getDiscardPileCards, kingdomOf, slashQuota } from '../game-actions/base'
import { isLordRole } from '../lord-role'
import { chengxiangAiPlan } from '../game-actions/caochong-sp-skills'
import { pokerCategory } from '../game-actions/calc-puzzle'
import { getAttackRange, getHandLimit } from '../game-state'
import { getGeneralById } from '../generals'
import { isDamageCard } from '../game-actions/generals-shared'
import { cardNameLengthOf } from '../card-name-length'
import type { PendingContext } from '../pending-context'
import { generalHasSkillMaybe as knowsSkill } from '../skill-state'
import { BasicCardName, CardCategory, CardSuit, EQUIP_SLOT_ORDER, EquipmentCardName, EquipSlot, SeatRole, SkillTrigger, SkillType, TrickCardName, TrickType, TurnPhase } from 'sgsoffline-shared'
import type { Card, GameState, GeneralInstance } from 'sgsoffline-shared'

/** 劝封①：明显废技（纯负面/纯信息/只改摸牌位置）即使挂着也不值得拿 */
export const QUANFENG_WEAK_SKILL_IDS = new Set<string>([
    'pengyang_cunmu', 'wangchen_zu_zhongliu', 'wangyun_zu_zhongliu', 'cenhun_lianhuo',
    'caoying_fujian', 'zhanghua_bihun', 'sunluyu_zhixi', 'xuyou_cunmu',
    'dongzhuo_banghuai', 'caocao_jie_shuzhi', 'wuban_zu_muyin', 'zhongyao_sp_huihao',
])

/** 劝封①候选：排除限定/觉醒与明显废技，保留可用技能数供粗略收益判断 */
export function quanfengUsefulSkills<T extends { id?: string; skillId?: string; type?: SkillType }>(skills: T[]): T[] {
    return skills.filter(s => {
        if (s.type === SkillType.LIMITED || s.type === SkillType.AWAKENED) return false
        const sid = String(s.skillId ?? s.id ?? '')
        return !QUANFENG_WEAK_SKILL_IDS.has(sid)
    })
}

/** 技能询问（SKILL_ACTIVATE_CONFIRM）：按 skillId 逐条给出 confirm/decline 与附带参数 */
export function respondSkillActivateConfirm(
    state: GameState,
    playerId: string,
    ctx: PendingContext,
    targetIndex: number,
    payload: any,
): void {
    const self = state.generals[targetIndex]
    const skillId = (ctx.skillId as string) ?? ''
    // 默认放弃；下列分支只在确有收益时改为 confirm
    payload.action = 'decline'
    // 伏间（曹婴）：准备阶段观看一名其他角色的手牌，无代价信息收益，一律发动
    if (skillId === 'caoying_fujian') {
        payload.action = 'confirm'
        return
    }
    // 凌人（曹婴）：逐项猜目标手牌类别。无法看牌时按基础概率猜：基本牌最常见，有 1 张就猜“有”；
    // 锦囊/装备较低频，手牌达到 3/4 张（至少一张的期望过半）才猜“有”。
    if (skillId === 'caoying_lingren_1' || skillId === 'caoying_lingren_2' || skillId === 'caoying_lingren_3') {
        const lrOpts = (((ctx.options as any[]) ?? []).map(o => String(o?.action ?? '')))
        const lrStep = Number(String(skillId).slice(-1)) - 1
        const lrTarget = state.generals[Number((ctx as Record<string, unknown>).caoying_lingren_targetIndex ?? -1)]
        const lrRev = lrTarget?.hand.filter(c => (lrTarget.revealedCardIds ?? []).includes(c.id)) ?? []
        const lrHand = lrTarget?.hand.length ?? 0
        const lrAllSeen = lrRev.length > 0 && lrRev.length >= lrHand
        let lrYes: boolean
        if (lrStep === 0) {
            if (lrRev.some(c => c.category === CardCategory.BASIC)) lrYes = true
            else if (lrAllSeen) lrYes = false
            else lrYes = lrHand >= 1
        } else if (lrStep === 1) {
            if (lrRev.some(c => c.category === CardCategory.TRICK)) lrYes = true
            else if (lrAllSeen) lrYes = false
            else lrYes = lrHand >= 3
        } else {
            if (lrRev.some(c => c.category === CardCategory.EQUIPMENT)) lrYes = true
            else if (lrAllSeen) lrYes = false
            else lrYes = lrHand >= 4
        }
        if (lrYes && lrOpts.includes('yes')) payload.action = 'yes'
        else if (!lrYes && lrOpts.includes('no')) payload.action = 'no'
        else if (lrOpts.includes('yes')) payload.action = 'yes'
        return
    }
    // 问锋（夏侯尚）：被问锋指定的角色猜测其手牌中是否有【杀】；按手牌数粗判，手牌越多越可能是“是”
    if (skillId === 'xiahoushang_wenfeng_guess') {
        const opts = (((ctx.options as any[]) ?? []).map(o => String(o?.action ?? '')))
        if (!opts.includes('yes')) { payload.action = 'no'; return }
        if (!opts.includes('no')) { payload.action = 'yes'; return }
        const owner = state.generals[Number(ctx.xiahoushang_wenfeng_owner ?? -1)]
        const guessYes = !!owner?.alive && owner.hand.length >= 2
        payload.action = guessYes ? 'yes' : 'no'
        return
    }
    // 乱斗池“可参照补齐”变体武将的确认/选项策略
    if (handleReferenceVariantConfirm(state, playerId, ctx, self, targetIndex, payload)) return
    // 镇舷（志孙权）：失去 1 个“志”把刚重铸的牌再用出去。志是承帆滚动的资源，
    // 只有志余量足（≥2），或重铸牌是杀/进攻锦囊且场上有敌可打时才耗；志=1 的废牌不发动。
    if (skillId === 'sunquan_zhi_zhenxian_use') {
        if (!self?.alive) return
        const zxZhi = self.zhiMarks ?? 0
        if (zxZhi <= 0) return
        const zxCard = state.discard.find(c => c.id === String(ctx.sunquan_zhi_zhenxian_cardId ?? ''))
        if (!zxCard) return
        const zxHasFoe = aliveEnemies(state, playerId).length > 0
        const zxOffensive = isSlash(zxCard) || (zxCard.category === CardCategory.TRICK
            && [String(TrickCardName.DUEL), String(TrickCardName.FIRE_ATTACK), String(TrickCardName.DISMANTLE),
                String(TrickCardName.STEAL), String(TrickCardName.ARROWS), String(TrickCardName.BARBARIANS),
                String(TrickCardName.IRON_CHAIN)].includes(String(zxCard.name)))
        if ((zxOffensive && zxHasFoe) || zxZhi >= 2) payload.action = 'confirm'
        return
    }
    // 醉锋（谋周瑜）：目标把展示牌当酒喝。酒通常配杀加伤：手里有杀且有敌方目标时才交，
    // 空手或无可打目标时留牌，不硬喝酒。
    if (skillId === 'zhouyu_mou_zuifeng_wine') {
        if (!self?.alive) return
        const zfHasSlash = self.hand.some(isSlash)
        const zfHasFoe = state.generals.some(g => g.alive && g !== self && isEnemy(state, g, playerId))
        if (zfHasSlash && zfHasFoe) payload.action = 'confirm'
        return
    }
    // 贤膺（秦朗）：摸二弃任意张本身有牌差，但发动三次以后偏负收益；残血无桃时也止损不硬卖血。
    if (skillId === 'qinlang_xianying') {
        if (!self?.alive) return
        const xyUses = (self.qinlang_xianying_discardCounts?.length ?? 0)
        const xyWounded = self.hp <= 1 && !self.hand.some(isPeach)
        if (xyUses < 3 && !xyWounded) payload.action = 'confirm'
        return
    }
    // 倾势（SP杜预）：对敌方目标确认造成 1 点伤害；多名目标中误落到队友时放弃
if (skillId === 'duyu_sp_qingshi_confirm') {
const qsTarget = state.generals[Number((ctx as Record<string, unknown>).duyu_sp_qingshi_target ?? -1)]
if (self?.alive && qsTarget?.alive && isEnemy(state, qsTarget, playerId)) payload.action = 'confirm'
return
}
// 诳城（张特）：致命/高额伤害时发动；伤害来源为敌方且能给异类别牌时选择“给牌”以继续造成伤害
if (skillId === 'zhangte_kuangcheng') {
const kcStage = String((ctx as Record<string, unknown>).zhangte_kuangcheng_stage ?? '')
if (kcStage === 'source_choice') {
const kcOpts = (((ctx as Record<string, unknown>).options as any[]) ?? []).map(o => String(o?.action ?? ''))
const kcOwner = state.generals[Number((ctx as Record<string, unknown>).zhangte_kuangcheng_owner ?? -1)]
const kcShownCats = new Set(((ctx as Record<string, unknown>).zhangte_kuangcheng_shownCats as string[] | undefined) ?? [])
if (self?.alive && kcOwner?.alive && isEnemy(state, kcOwner, playerId) && kcOpts.includes('give')
    && self.hand.some(c => !kcShownCats.has(String(c.category)))) {
payload.action = 'give'
return
}
if (kcOpts.includes('gain')) payload.action = 'gain'
return
}
const kcAmount = Number((ctx as Record<string, unknown>).zhangte_kuangcheng_count ?? 1)
if (self?.alive && self.hand.length > 0 && (kcAmount >= self.hp || kcAmount >= 2)) payload.action = 'confirm'
return
}
// 蠹害（星张让）：成为其他角色使用牌的目标后选择花色——优先选择该角色尚未拥有蠹标记的花色，扩大标记覆盖
if (skillId === 'zhangrang_xing_duhai_suit') {
const dhOpts = (((ctx as Record<string, unknown>).options as any[]) ?? []).map(o => String(o?.action ?? '')).filter(a => a.length > 0)
const dhOwner = state.generals[Number((ctx as Record<string, unknown>).zhangrang_xing_duhai_owner ?? targetIndex)]
const dhUserIdx = Number((ctx as Record<string, unknown>).zhangrang_xing_duhai_user ?? -1)
const dhMarked = new Set((dhOwner?.zhangrangXingDuhaiSuitsByOwner ?? {})[String(dhUserIdx)] ?? [])
const dhPick = dhOpts.find(a => !dhMarked.has(a)) ?? dhOpts[0]
if (dhPick) payload.action = dhPick
return
}
// 穆穆（孙鲁育）：出牌阶段开始二选一——手牌无杀或可升级防具时优先获得场上防具；否则弃置敌方装备
if (skillId === 'sunluyu_mumu') {
const mmOpts = (((ctx as Record<string, unknown>).options as any[]) ?? []).map(o => String(o?.action ?? ''))
const mmSelfIdx = state.generals.indexOf(self)
const mmArmorOwners = state.generals.filter((g, i) => g.alive && i !== mmSelfIdx && !!g.equip?.[EquipSlot.ARMOR])
const mmEquipOwners = state.generals.filter((g, i) => g.alive && i !== mmSelfIdx && Object.values(g.equip ?? {}).some(Boolean))
const mmOwnArmorVal = self?.equip?.[EquipSlot.ARMOR] ? equipCardValue(self.equip[EquipSlot.ARMOR]!) : 0
const mmBestArmorVal = mmArmorOwners.reduce((m, g) => Math.max(m, equipCardValue(g.equip[EquipSlot.ARMOR]!)), 0)
const mmHasSlash = !!self && self.hand.some(c => isSlash(c))
const mmGainOk = mmOpts.includes('gainArmor') && mmArmorOwners.length > 0 && mmBestArmorVal > mmOwnArmorVal
const mmDiscardOk = mmOpts.includes('discard') && mmEquipOwners.length > 0
if (mmGainOk && !mmHasSlash) payload.action = 'gainArmor'
else if (mmDiscardOk && mmEquipOwners.some(g => isEnemy(state, g, playerId))) payload.action = 'discard'
else if (mmGainOk) payload.action = 'gainArmor'
else if (mmDiscardOk) payload.action = 'discard'
return
}
// 魅步（孙鲁育）：其他角色出牌阶段开始时——若敌方在攻击范围内则弃一张牌令其中“止息”；队友则不发动
if (skillId === 'sunluyu_meibu') {
const mbTarget = state.generals[Number((ctx as Record<string, unknown>).sunluyu_meibu_targetIndex ?? -1)]
if (self?.alive && mbTarget?.alive && isEnemy(state, mbTarget, playerId)
    && (self.hand.length + Object.values(self.equip ?? {}).filter(Boolean).length) > 0) {
payload.action = 'confirm'
}
return
}
// 辟田（郑浑）：结束阶段手牌不足上限时摸至上限（至多 5 张），无代价必确认
if (skillId === 'zhenghun_pitian') {
if (self?.alive && self.hand.length < getHandLimit(self, state.generals)) payload.action = 'confirm'
return
}
// 揭江（SP吕蒙）：体力上限大于 1 时确认减 1 上限，令克己/博图计数提升
if (skillId === 'lvmeng_sp_jiejiang_use') {
const jjOpts = (((ctx as Record<string, unknown>).options as any[]) ?? []).map(o => String(o?.action ?? ''))
if (self?.alive && self.maxHp > 1 && jjOpts.includes('jiejiang_yes')) payload.action = 'jiejiang_yes'
return
}
// 绝情（SP张春华）：失去等量体力令伤害翻倍——能斩杀敌人时确认；高额伤害且自身体力充裕时也确认，绝不把自己送入濒死
if (skillId === 'zhangchunhua_sp_jueqing') {
const jqTarget = state.generals[Number((ctx as Record<string, unknown>).zhangchunhua_sp_jueqing_target ?? -1)]
const jqAmount = Number((ctx as Record<string, unknown>).zhangchunhua_sp_jueqing_amount ?? 1)
if (self?.alive && jqTarget?.alive && isEnemy(state, jqTarget, playerId) && jqAmount > 0 && self.hp > jqAmount) {
if ((jqTarget.hp > jqAmount && jqTarget.hp <= jqAmount * 2) || (jqAmount >= 2 && self.hp - jqAmount >= 2)) {
payload.action = 'confirm'
}
}
return
}
// 屯江（刘琦）：结束阶段未造成伤害时摸全场势力数张牌，无代价必发动
if (skillId === 'liuqi_tunjiang') {
if (self?.alive && Number((ctx as Record<string, unknown>).liuqi_tunjiang_x ?? 0) > 0) payload.action = 'confirm'
return
}
// 纫霜（宛城）：体力变为 1 时复原武将牌并视为使用【无中生有】，可发动就确认
if (skillId === 'renwan_renshuang_confirm') {
if (self?.alive) payload.action = 'confirm'
return
}
// 思泣（SP薛灵芸）：牌堆底亮出的红牌可选择性使用——优先桃/无中生有/装备；桃给失血最多的己方，装备优先补空槽/升级
if (skillId === 'xuelingyun_sp_siqi_use') {
const sqOpts = (ctx.options as { action: string; label: string }[] | undefined) ?? []
const sqUsable = sqOpts
.filter(o => o.action.startsWith('use:'))
.map(o => ({ action: o.action, card: state.deck.find(c => c.id === o.action.slice(4)) }))
.filter((x): x is { action: string; card: Card } => !!x.card)
const sqScore = (c: Card): number => c.name === BasicCardName.PEACH ? 90 : c.name === TrickCardName.DRAW_TWO ? 80 : 60
sqUsable.sort((a, b) => sqScore(b.card) - sqScore(a.card))
payload.action = sqUsable[0]?.action ?? 'done'
return
}
if (skillId === 'xuelingyun_sp_siqi_target') {
const sqOpts = (ctx.options as { action: string; label: string }[] | undefined) ?? []
const sqCardId = String(ctx.xuelingyun_sp_siqi_card_id ?? '')
const sqCard = state.deck.find(c => c.id === sqCardId) ?? state.discard.find(c => c.id === sqCardId)
if (!self?.alive || !sqCard) return
const sqOwnerIdx = state.generals.indexOf(self)
const sqCands = sqOpts
.filter(o => o.action === 'self' || o.action.startsWith('target:'))
.map(o => {
const idx = o.action === 'self' ? sqOwnerIdx : Number(o.action.slice(7))
return { action: o.action, idx, g: state.generals[idx] }
})
.filter((x): x is { action: string; idx: number; g: NonNullable<typeof x.g> } => !!x.g?.alive)
if (sqCard.name === BasicCardName.PEACH) {
const heal = sqCands
.filter(x => x.g.hp < x.g.maxHp && (x.idx === sqOwnerIdx || !isEnemy(state, x.g, playerId)))
.sort((a, b) => (b.g.maxHp - b.g.hp) - (a.g.maxHp - a.g.hp) || a.g.hp - b.g.hp || a.idx - b.idx)[0]
payload.action = heal?.action ?? 'self'
return
}
if (sqCard.category === CardCategory.EQUIPMENT) {
const slot = sqCard.equipSlot ?? EquipSlot.WEAPON
const selfOld = self.equip?.[slot]
if (!selfOld || equipCardValue(selfOld) <= equipCardValue(sqCard)) {
payload.action = 'self'
return
}
const ally = sqCands
.filter(x => x.idx !== sqOwnerIdx && !isEnemy(state, x.g, playerId))
.map(x => ({ ...x, old: x.g.equip?.[slot] }))
.filter(x => !x.old || equipCardValue(x.old) <= equipCardValue(sqCard))
.sort((a, b) => equipCardValue(a.old ?? sqCard) - equipCardValue(b.old ?? sqCard))[0]
payload.action = ally?.action ?? 'self'
return
}
payload.action = 'self'
return
}
// 克己（SP吕蒙）：放弃弃牌阶段并改为摸牌阶段；手牌溢出或有两张以上手牌可弃一摸二时发动
if (skillId === 'lvmeng_sp_keji_use') {
const kjNeed = 1 + Number(self?.jiejiangBoost ?? 0)
const kjPool = (self?.hand.length ?? 0) + Object.values(self?.equip ?? {}).filter(Boolean).length
if (self?.alive && kjPool >= kjNeed) {
const kjLimit = getHandLimit(self, state.generals)
if (self.hand.length > kjLimit || self.hand.length >= 2) payload.action = 'keji_yes'
}
return
}
// 博图（SP吕蒙）：独立于界吕蒙的确认入口；额外回合纯收益，能行动（手牌/装备或牌堆有牌）时确认
if (skillId === 'lvmeng_sp_botu') {
const spBtPool = (self?.hand.length ?? 0) + Object.values(self?.equip ?? {}).filter(Boolean).length
if (self?.alive && (spBtPool > 0 || state.deck.length > 0)) payload.action = 'confirm'
return
}
// 牙镰（谋祝融）：只有合格候选里有敌人时才确认（避免火杀烧到队友）；目标由选目标分支只挑敌人
if (skillId === 'zhurong_mou_yalian') {
const yaCands = ((ctx.candidateIndices as number[] | undefined) ?? [])
const yaHasEnemy = yaCands.some(i => {
const g = state.generals[i]
return !!g?.alive && isEnemy(state, g, playerId)
})
if (self?.alive && yaHasEnemy) payload.action = 'confirm'
return
}
// 荡异（司马昭）：只对敌方目标确认加伤（伤害结算前询问，确认后由响应端恢复结算并 +1）
if (skillId === 'simazhao_dangyi_confirm') {
const dyAttacker = state.generals[Number((ctx.simazhao_dangyi_attackerIndex as number | undefined) ?? -1)]
const dyTarget = state.generals[Number((ctx.simazhao_dangyi_targetIndex as number | undefined) ?? -1)]
if (dyAttacker?.alive && (dyAttacker.dangyiLeft ?? 0) > 0 && dyTarget?.alive
&& dyAttacker !== dyTarget && isEnemy(state, dyTarget, playerId)) {
payload.action = 'confirm'
}
return
}
// 冲阵（SP赵云）：敌方只剩一张手牌时选获得（触发其失去最后手牌摸两张）；能打入濒死或一般情况优先伤害
if (skillId === 'zhaoyun_sp_chongzhen') {
const czOpts = (ctx.options as { action: string; label: string }[] | undefined) ?? []
const czOpponent = state.generals[(ctx.zhaoyun_sp_chongzhen_opponentIndex as number | undefined) ?? -1]
const czSteal = czOpts.find(o => o.action === 'steal')
const czDamage = czOpts.find(o => o.action === 'damage')
if (czSteal && czOpponent?.alive && czOpponent.hand.length === 1 && czOpponent.hp > 1) payload.action = 'steal'
else if (czDamage) payload.action = 'damage'
else if (czSteal) payload.action = 'steal'
return
}
// 佐定（SP钟繇）：队友成为黑桃牌目标时发动令其摸牌；展示时黑牌取消目标、红牌不展示以免自己弃牌
if (skillId === 'zhongyao_sp_zuoding') {
const zdRemaining = (ctx.zhongyao_sp_zuoding_remaining as number[] | undefined) ?? []
const zdTarget = state.generals[zdRemaining[0] ?? -1]
if (self?.alive && zdTarget?.alive && !isEnemy(state, zdTarget, playerId)) payload.action = 'activate'
return
}
if (skillId === 'zhongyao_sp_zuoding_reveal') {
const zdTarget = state.generals[(ctx.zhongyao_sp_zuoding_targetIndex as number | undefined) ?? -1]
const zdSuit = ctx.zhongyao_sp_zuoding_revealedSuit as CardSuit | undefined
const zdBlack = zdSuit === CardSuit.SPADE || zdSuit === CardSuit.CLUB
const zdFriendly = !!zdTarget?.alive && !isEnemy(state, zdTarget, playerId)
if (zdFriendly && zdBlack) payload.action = 'reveal'
else payload.action = 'hide'
return
}
// 益烈（傅肜）：全手牌当杀结算后，若减上限后能补到更多牌则愿意支付 1 点体力上限
if (skillId === 'furong_yilie_followup') {
if (self?.alive && self.maxHp >= 2 && self.maxHp - 1 > self.hand.length) payload.action = 'confirm'
return
}
// 隐士（司马徽）：属性连环伤害起点必发动；分配牌堆顶牌时优先给缺牌的己方，关键防御牌留给自己
    if (skillId === 'sima_hui_yinshi') {
        if (self?.alive) payload.action = 'confirm'
        return
    }
    if (skillId === 'sima_hui_yinshi_distribute') {
        if (!self?.alive) return
        const ysOpts = (((ctx.options as { action?: string }[] | undefined) ?? [])
            .map(o => String(o.action ?? '')))
            .filter(a => a.startsWith('to_'))
            .map(a => ({ action: a, idx: Number(a.slice(3)) }))
            .filter(o => Number.isInteger(o.idx) && !!state.generals[o.idx]?.alive)
        if (ysOpts.length === 0) return
        const ysCard = (self.simaHuiPendingCards ?? [])[0]
        const ysFriends = ysOpts.filter(o => !isEnemy(state, state.generals[o.idx], playerId))
        const ysPool = ysFriends.length > 0 ? ysFriends : ysOpts
        const ysScore = (o: { idx: number }) => {
            const g = state.generals[o.idx]
            let score = -g.hand.length * 2
            if (o.idx === targetIndex) score += 3
            if (ysCard && (ysCard.category === CardCategory.EQUIPMENT || isDodge(ysCard) || isPeach(ysCard))) {
                if (o.idx === targetIndex) score += 30
            } else if (o.idx !== targetIndex) {
                score += 4
            }
            return score
        }
        const ysPick = [...ysPool].sort((a, b) => ysScore(b) - ysScore(a) || a.idx - b.idx)[0]
        payload.action = ysPick.action
        return
    }

    // 泄机（唐周）第 3 项：优先对敌方明置【杀】选获得并造伤；全是己方牌时尽量选高体力队友弃置
    if (skillId === 'tangzhou_xieji_slash') {
        const txOpts = ((ctx.options as { action?: string }[] | undefined) ?? [])
            .map(o => ({ action: String(o.action ?? '') }))
            .filter(o => {
                const parts = o.action.split('|')
                return parts.length >= 3 && (parts[0] === 'gain' || parts[0] === 'discard')
            })
        if (txOpts.length === 0) return
        const txScore = (action: string): number => {
            const [mode, rawIdx] = action.split('|')
            const idx = Number(rawIdx)
            const owner = state.generals[idx]
            if (!owner) return -1000
            if (idx === targetIndex) return -200
            if (isEnemy(state, owner, playerId)) {
                return 100 + (owner.hand.length === 1 ? 15 : 0) + (mode === 'gain' ? 10 : 0)
            }
            return -50 + owner.hp * 5 - (mode === 'gain' ? 5 : 0)
        }
        const pick = [...txOpts].sort((a, b) => txScore(b.action) - txScore(a.action))[0]
        payload.action = pick.action
        return
    }

    // 去惑（族杨修/族杨众/族杨赐/族杨彪）：在合法同族受伤角色里优先救缺体力最多的（含自己），
    // 没有受伤角色可回时放弃，不把回复浪费在满血角色上
    if (skillId.endsWith('_quhuo')) {
        if (!self?.alive) return
        const quhuoOpts = ((ctx.options as { action?: string }[] | undefined) ?? [])
            .map(o => ({ action: String(o.action ?? ''), idx: Number(String(o.action ?? '').replace('quhuo_', '')) }))
            .filter(o => o.action.startsWith('quhuo_') && Number.isInteger(o.idx))
        const injuredAll = quhuoOpts
            .map(o => ({ ...o, g: state.generals[o.idx] }))
            .filter(o => !!o.g?.alive && o.g.hp < o.g.maxHp)
        // 优先救己方同族；只有敌方同族受伤时不把回复送给敌人
        const injuredSide = injuredAll.filter(o => !isEnemy(state, o.g, playerId))
        const injured = injuredSide
            .sort((a, b) => (b.g.maxHp - b.g.hp) - (a.g.maxHp - a.g.hp)
                || a.g.hp - b.g.hp || a.idx - b.idx)[0]
        if (injured) payload.action = injured.action
        return
    }
    // 精舟（蔡瑁）：受伤后选至多体力值名角色——未横置的敌方连上铁索配合属性传导，已横置的己方解除连环；
    // 不给敌方解除连环、不把未横置己方连上；没有可取目标时放弃
    if (skillId === 'caimao_jingzhou') {
        if (!self?.alive) return
        const jzMax = Math.max(0, Number((ctx as Record<string, unknown>).caimao_jingzhou_max ?? self.hp ?? 0))
        if (jzMax <= 0) return
        const jzFoes: number[] = []
        const jzAllyChained: number[] = []
        state.generals.forEach((g, i) => {
            if (!g.alive) return
            if (isEnemy(state, g, playerId)) {
                if (!g.chained) jzFoes.push(i)
            } else if (g.chained) {
                jzAllyChained.push(i)
            }
        })
        const jzPicks = [...jzFoes, ...jzAllyChained].slice(0, jzMax)
        if (jzPicks.length === 0) return
        payload.action = 'confirm'
        payload.targetIndices = jzPicks
        return
    }
    // 铸币（刘巴）：把【无中生有】置于牌堆顶，下一名摸牌的若是自己/队友就发动，若是敌人则放弃
    if (skillId === 'liuba_zhubi') {
        if (!self?.alive) return
        const n = state.generals.length
        let nextIdx = -1
        for (let step = 1; step <= n; step++) {
            const j = ((state.activeGeneralIndex + step) % n + n) % n
            if (state.generals[j]?.alive) { nextIdx = j; break }
        }
        const next = nextIdx >= 0 ? state.generals[nextIdx] : undefined
        if (!next || !isEnemy(state, next, playerId)) payload.action = 'confirm'
        return
    }    // 断津（骥李典）：只拆敌方本回合用牌角色的牌；无敌方目标就放弃
    if (skillId === 'lidian_ji_duanjin') {
        if (!self?.alive) return
        const djCands = (((ctx as any).lidian_ji_duanjin_candidateIndices as number[] | undefined) ?? [])
        const djOk = djCands.some(i => {
            const g = state.generals[i]
            return !!g?.alive && isEnemy(state, g, playerId)
                && (g.hand.length > 0 || Object.values(g.equip ?? {}).some(Boolean))
        })
        if (djOk) payload.action = 'confirm'
        return
    }
    // 慨公（骥李典）：优先换敌方手牌（拆其牌）；敌方无手牌可换时，自己手牌有低价值牌才换自己的；关键牌不换
    if (skillId === 'lidian_ji_kaigong') {
        if (!self?.alive) return
        const kgOther = state.generals[Number((ctx as any).lidian_ji_kaigong_otherIndex ?? -1)]
        if (kgOther?.alive && isEnemy(state, kgOther, playerId) && kgOther.hand.length > 0) {
            payload.action = 'other'
            return
        }
        if (self.hand.length > 0) {
            const worst = Math.min(...self.hand.map(c => keepValue(c, self)))
            if (worst <= 88) payload.action = 'self'
        }
        return
    }
    // 慨公②（骥李典）：交换后可使用其中一张（不计次数），优先出【杀】或伤害牌
    if (skillId === 'lidian_ji_kaigong_use') {
        if (!self?.alive) return
        const kgOpts = (((ctx as any).options as { action?: string }[] | undefined) ?? [])
            .map(o => String(o.action ?? ''))
            .filter(a => a.startsWith('use:'))
        if (kgOpts.length === 0) return
        const scoreOf = (a: string): number => {
            const c = self.hand.find(h => h.id === a.slice(4))
            if (!c) return -1
            if (isSlash(c) || isDamageCard(c)) return 100
            if (c.category === CardCategory.EQUIPMENT) return 50
            return 40
        }
        const best = [...kgOpts].sort((a, b) => scoreOf(b) - scoreOf(a))[0]
        if (scoreOf(best) > 0) payload.action = best
        return
    }
    // 集军 / 方统（张梁）：集军判定纯收益一律发动；判定牌默认置为“方”攒点，残血单防御牌才收回手牌；
    // 方统结束阶段可稳定把一张手牌变成 1 点雷伤，必发动；移去“方”时优先凑 36 点打 3 伤，凑不到就只移 1 张最低点数。
    if (skillId === 'zhangliang_jijun') {
        if (self?.alive) payload.action = 'yes'
        return
    }
    if (skillId === 'zhangliang_jijun_place') {
        if (!self?.alive) return
        const zlCard = state.discard.find(c => c.id === ctx.zhangliang_jijun_placeId)
        const keepForDefense = self.hand.length <= 1 && !!zlCard && (isDodge(zlCard) || isPeach(zlCard))
        payload.action = keepForDefense ? 'gain' : 'fang'
        return
    }
    if (skillId === 'zhangliang_fangtong') {
        if (self?.alive && self.hand.length > 0) payload.action = 'yes'
        return
    }
    if (skillId === 'zhangliang_fangtong_remove') {
        if (!self?.alive) return
        const zlFang = self.zhangliangFang ?? []
        const zlSum = Number(ctx.zhangliang_fangtong_removedSum ?? 0)
        const zlCount = Number(ctx.zhangliang_fangtong_removedCount ?? 0)
        const zlOpts = (((ctx as any).options as { action?: string }[] | undefined) ?? []).map(o => String(o.action ?? ''))
        const zlCardOpts = zlOpts.filter(a => a.startsWith('card:'))
        if (zlSum >= 36) { payload.action = 'stop'; return }
        const zlNeed = 36 - zlSum
        // 子集和：找能恰好凑到 36 的剩余“方”组合（点数 1~13，数量不多，直接 DFS 带剪枝）
        const zlCandidates = zlFang.filter(c => zlCardOpts.includes(`card:${c.id}`))
        let zlSubset: Card[] | null = null
        const zlDfs = (i: number, left: number, acc: Card[]) => {
            if (left === 0) { zlSubset = [...acc]; return true }
            if (i >= zlCandidates.length || left < 0 || zlSubset) return false
            if (zlDfs(i + 1, left - zlCandidates[i].value, [...acc, zlCandidates[i]])) return true
            return zlDfs(i + 1, left, acc)
        }
        zlDfs(0, zlNeed, [])
        const zlFound = zlSubset as Card[] | null
        if (zlFound && zlFound.length > 0) {
            payload.action = `card:${zlFound[0].id}`
        } else if (zlCount === 0 && zlCandidates.length > 0) {
            const cheapest = [...zlCandidates].sort((a, b) => a.value - b.value)[0]
            payload.action = `card:${cheapest.id}`
        } else {
            payload.action = 'stop'
        }
        return
    }
    // 同礼 / 奢葬（张璇）：触发条件已由引擎判定（已用牌数=手牌花色数 / 濒死每轮一次），收益纯正，一律发动
    if (skillId === 'zhangxuan_tongli_confirm' || skillId === 'zhangxuan_tongli'
        || skillId === 'zhangxuan_shezang_confirm' || skillId === 'zhangxuan_shezang') {
        if (self?.alive) payload.action = 'confirm'
        return
    }
    // 激峭（孙翊）：血量≥2 才发动（颜色不均时会失去体力，1 血不冒险）；凶疑（孙翊）濒死限定技必发动保命
    if (skillId === 'sunyi_jiqiao') {
        if (self?.alive && self.hp >= 2) payload.action = 'confirm'
        return
    }
    if (skillId === 'sunyi_xiongyi') {
        if (self?.alive) payload.action = 'confirm'
        return
    }
    // 魅步（SP孙鲁育）：对敌方行动者发动【止息】消耗其手牌；自己至少有一张可弃的牌
    if (skillId === 'sunluyu_sp_meibu') {
        if (!self?.alive) return
        const mbTarget = state.generals[Number((ctx as any).sunluyu_sp_meibu_targetIndex ?? -1)]
        const selfCards = self.hand.length + Object.values(self.equip ?? {}).filter(Boolean).length
        if (mbTarget?.alive && isEnemy(state, mbTarget, playerId) && selfCards > 0) payload.action = 'confirm'
        return
    }
    // 穆穆（SP孙鲁育）：有敌方装备且自己手牌够时弃其装备（本阶段杀次数+1）；否则缺防具时拿防具；都没有就放弃
    if (skillId === 'sunluyu_sp_mumu') {
        if (!self?.alive) return
        const mmOpts = (((ctx as any).options as any[]) ?? []).map(o => String(o.action ?? ''))
        const mmOthers = state.generals.filter(g => g.alive && g !== self)
        const mmEnemyEquips = mmOthers.filter(g => isEnemy(state, g, playerId) && Object.values(g.equip ?? {}).some(Boolean))
        const mmArmorHolder = mmOthers.find(g => !!g.equip?.armor)
        const mmHasSlash = self.hand.some(c => isSlash(c))
        if (mmOpts.includes('discard') && mmEnemyEquips.length > 0
            && (self.hand.length >= 2 || mmHasSlash)) {
            payload.action = 'discard'
        } else if (mmOpts.includes('gain') && !self.equip?.armor && mmArmorHolder) {
            payload.action = 'gain'
        } else if (mmOpts.includes('discard') && mmEnemyEquips.length > 0) {
            payload.action = 'discard'
        }
        return
    }
    // 匡弼（界孙登）：有可配合的队友（有手牌、且不是残血关键单牌）就发动，用于和队友刷牌
    if (skillId === 'sundeng_jie_kuangbi') {
        if (self?.alive && state.generals.some(g => g.alive && g !== self && g.faction === self.faction
            && g.hand.length > 0 && !(g.hp <= 2 && g.hand.length === 1))) {
            payload.action = 'use'
        }
        return
    }
    // 荡尘（星丁奉）：有能交牌的其他角色就发动（攻略：选本回合要集火的敌人，先拿一张再弃1张把 X 压到1）
    if (skillId === 'dingfeng_xing_dangchen') {
        if (self?.alive && state.generals.some(g => g.alive && g !== self && g.hand.length > 0)) {
            payload.action = 'confirm'
        }
        return
    }
    // 忠允手牌项（卫瓘）：手牌充足且敌方有关键牌可拆时选择弃牌；否则或缺牌时摸一张
    if (skillId === 'weiguan_zhongyun_hand_choice') {
        if (!self?.alive) return
        const wyOpts = (((ctx as any).options as any[]) ?? []).map((o) => String(o.action ?? ''))
        const hasFoeCards = state.generals.some((g) =>
            g.alive && g !== self && g.faction !== self.faction
            && (g.hand.length > 0 || Object.values(g.equip ?? {}).some(Boolean)))
        if (wyOpts.includes('discard') && self.hand.length >= 2 && hasFoeCards) payload.action = 'discard'
        else if (wyOpts.includes('draw')) payload.action = 'draw'
        else if (wyOpts.includes('discard')) payload.action = 'discard'
        return
    }
    // 阑干（闪诸葛诞）：残血优先回血保命，血线安全摸两张补牌
    if (skillId === 'zhugedan_shan_langan_choose') {
        if (!self?.alive) return
        const lgOpts = (((ctx as any).options as any[]) ?? []).map((o) => String(o.action ?? ''))
        if (self.hp <= 2 && self.hp < self.maxHp && lgOpts.includes('recover')) payload.action = 'recover'
        else if (lgOpts.includes('draw')) payload.action = 'draw'
        return
    }
    // 祈禳（诸葛果）：装备进区有锦囊可拿，默认发动
    if (skillId === 'zhugeguo_qirang_ask') {
        if (self?.alive) payload.action = 'confirm'
        return
    }
    // 厚德（谋诸葛瑾）：首次被红杀/黑锦囊指定且双方有牌可弃时发动
    if (skillId === 'zhugejin_mou_houde') {
        if (!self?.alive) return
        const hdUser = state.generals[Number((ctx as any).zhugejin_mou_houde_userIndex ?? -1)]
        const selfCards = self.hand.length + Object.values(self.equip ?? {}).filter(Boolean).length
        const userCards = hdUser ? hdUser.hand.length + Object.values(hdUser.equip ?? {}).filter(Boolean).length : 0
        if (selfCards + userCards > 0) payload.action = 'confirm'
        return
    }
    // 讨州选数（谋诸葛瑾）：对敌方选大数套加伤/自矜，对队友选小数保证双方各摸一张
    if (skillId === 'zhugejin_mou_taozhou_num') {
        if (!self?.alive) return
        const tzOpts = (((ctx as any).options as any[]) ?? []).map((o) => String(o.action ?? ''))
        const tzTarget = state.generals[Number((self as any).taozhouTargetIndex ?? -1)]
        const vsEnemy = !!tzTarget?.alive && tzTarget.faction !== self.faction
        if (vsEnemy && tzOpts.includes('num3')) payload.action = 'num3'
        else if (!vsEnemy && tzOpts.includes('num1')) payload.action = 'num1'
        else if (tzOpts.length > 0) payload.action = tzOpts[0]
        return
    }
    // 沉勇（陈泰）：结束阶段摸本回合使用类别数张牌，默认发动
    if (skillId === 'chentai_chenyong') {
        if (self?.alive) payload.action = 'confirm'
        return
    }
    // 诱言（杨婉）：回合内弃牌触发，能从牌堆补其他花色，默认发动
    if (skillId === 'yangwan_youyan') {
        if (self?.alive) payload.action = 'confirm'
        return
    }
    // 追还（杨婉）：挂给最残的队友或自己反打，不挂敌方
    if (skillId === 'yangwan_zhuihuan') {
        if (!self?.alive) return
        const zwCands = ((ctx.targetCandidates as number[] | undefined) ?? [])
        const zwAll = zwCands.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const zwAllies = zwAll.filter(({ g }) => g!.faction === self.faction)
        const zwPool = zwAllies.length > 0 ? zwAllies : [{ i: targetIndex, g: self }]
        const zwPick = [...zwPool].sort((a, b) => a.g!.hp - b.g!.hp || b.g!.hand.length - a.g!.hand.length || a.i - b.i)[0]
        if (zwPick) {
            payload.action = 'confirm'
            payload.targetIndex = zwPick.i
            payload.targetIndices = [zwPick.i]
        }
        return
    }
    // 暝眩选择（谋杨婉）：己方对谋杨婉交牌反哺；敌方有杀则出杀反打，否则交牌
    if (skillId === 'yangwan_mou_mingxuan' && String((ctx as any).mode ?? '') === 'mingxuan_choose') {
        const mxOwner = state.generals[Number((ctx as any).count ?? -1)]
        const mxOpts = (((ctx as any).options as any[]) ?? []).map((o) => String(o.action ?? ''))
        const mxFoeOfOwner = !!mxOwner?.alive && self?.alive && self.faction !== mxOwner.faction
        if (mxFoeOfOwner && mxOpts.includes('slash')) payload.action = 'slash'
        else if (mxOpts.includes('give')) payload.action = 'give'
        else if (mxOpts.includes('slash')) payload.action = 'slash'
        return
    }
    // 陷仇（谋杨婉）：优先挑有杀/输出能力的队友借刀；被借刀的队友愿意弃牌换摸牌与回血，敌方不配合
    if (skillId === 'yangwan_mou_xianchou') {
        if (!self?.alive) return
        const xcMode = String((ctx as any).mode ?? '')
        if (xcMode === 'xianchou_pick') {
            const xcCands = ((ctx.targetCandidates as number[] | undefined) ?? [])
            const xcAll = xcCands.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
            const xcAllies = xcAll.filter(({ g }) => g!.faction === self.faction)
            const xcPool = xcAllies.length > 0 ? xcAllies : xcAll
            const hasSlash = (g: any) => g.hand.some((c: any) => c.name === '杀' || c.name === 'attack' || c.isAttack)
            const xcPick = [...xcPool].sort((a, b) =>
                Number(hasSlash(b.g)) - Number(hasSlash(a.g)) || b.g!.hand.length - a.g!.hand.length || a.i - b.i)[0]
            if (xcPick) {
                payload.action = 'confirm'
                payload.targetIndex = xcPick.i
                payload.targetIndices = [xcPick.i]
            }
            return
        }
        if (xcMode === 'xianchou_choose') {
            const xcOwner = state.generals[Number((ctx as any).count ?? -1)]
            const xcOpts = (((ctx as any).options as any[]) ?? []).map((o) => String(o.action ?? ''))
            const allyOfOwner = !!xcOwner?.alive && self?.alive && self.faction === xcOwner.faction
            const canDiscard = self.hand.length > 0 || Object.values(self.equip ?? {}).some(Boolean)
            if (allyOfOwner && xcOpts.includes('discard') && canDiscard && self.hp > 1) payload.action = 'discard'
            else if (!xcOpts.includes('no_discard')) payload.action = 'discard'
            else payload.action = 'no_discard'
            return
        }
    }
    // 矜名（谋袁术）：选择当前最容易达成且可持续的选项，避免选项被移除
    if (skillId === 'yuanshu_mou_jinming_choice') {
        if (!self?.alive) return
        const jmOpts = (((ctx as any).options as any[]) ?? []).map((o) => String(o.action ?? ''))
        if (jmOpts.length === 0) return
        if (self.hp < self.maxHp && jmOpts.includes('1')) payload.action = '1'
        else if (self.hand.length >= 2 && jmOpts.includes('2')) payload.action = '2'
        else if (jmOpts.includes('1')) payload.action = '1'
        else payload.action = jmOpts[0]
        return
    }
    // 枭噬（谋袁术）：有额外合法目标时发动多指，扩收益
    if (skillId === 'yuanshu_mou_xiaoshi_confirm') {
        if (!self?.alive) return
        const xsCands = ((ctx.yuanshu_mou_xiaoshi_targets as number[] | undefined) ?? [])
        if (xsCands.length > 0) payload.action = 'confirm'
        return
    }
    // 枭噬结算（谋袁术）：有队友目标且记录值>0则令队友摸牌，否则失体力（避免资敌）
    if (skillId === 'yuanshu_mou_xiaoshi_settle') {
        if (!self?.alive) return
        const xsTargets = (((ctx as any).__xiaoshiTargetIdxs as number[] | undefined) ?? [])
        const xsRecord = Number((self as any).jinmingRecord ?? 0)
        const xsAllies = xsTargets.map((i) => state.generals[i])
            .filter((g) => !!g?.alive && g.faction === self.faction)
        if (xsRecord > 0 && self.hp > 1 && xsAllies.length > 0) payload.action = 'draw'
        else if (xsRecord > 0 && self.hp <= 1) payload.action = 'draw'
        else payload.action = 'losehp'
        return
    }
    // 神魅（神貂蝉）：优先对敌方核心发动叠迷朦层数；对队友不浪费每轮一次
    if (skillId === 'diaochan_shen_shenmei_confirm') {
        if (!self?.alive) return
        const dcActive = state.generals[Number((ctx as any).diaochan_shen_shenmei_active ?? -1)]
        if (dcActive?.alive && dcActive.faction !== self.faction) payload.action = 'confirm'
        else payload.action = 'decline'
        return
    }
    // 迷朦（神貂蝉）：敌方用牌时改换目标，通常发动并选定更有利目标；队友用牌不拦截
    if (skillId === 'diaochan_shen_mimeng_confirm') {
        if (!self?.alive) return
        const dmUser = state.generals[Number((ctx as any).diaochan_shen_mimeng_user ?? -1)]
        const dmCands = ((ctx as any).__mimengCands as number[] | undefined) ?? []
        if (dmUser?.alive && dmUser.faction !== self.faction && dmCands.length > 0) payload.action = 'confirm'
        else payload.action = 'decline'
        return
    }
    // 谮毁选项（界孙鲁班）：选中的角色有我方牌可交时选择交牌转交使用者；无牌则成为额外目标
    if (skillId === 'sunluban_jie_zengling_choice') {
        const slChooser = state.generals[Number((ctx as any).sunluban_jie_zengling_chooserIndex ?? -1)]
        const slOpts = (((ctx as any).options as any[]) ?? []).map((o) => String(o.action ?? ''))
        if (slChooser?.alive && (slChooser.hand.length > 0 || Object.values(slChooser.equip).some(Boolean))
            && slOpts.includes('give')) payload.action = 'give'
        else payload.action = 'join'
        return
    }
    // 骄矜（界孙鲁班）：有装备可弃且自身血线需要保/装备充足时发动，留一件装备兜底；无装备不发动
    if (skillId === 'sunluban_jie_jiaojin') {
        if (!self?.alive) return
        const equipN = Object.values(self.equip).filter(Boolean).length
        if (equipN >= 1 && (self.hp <= 2 || equipN >= 2)) payload.action = 'confirm'
        else payload.action = 'decline'
        return
    }
    // 育贤触发（徐馨）：记录花色对位成功时发动，双方各摸一张
    if (skillId === 'xuxin_yuxian_trigger') {
        if (self?.alive) payload.action = 'confirm'
        return
    }
    // 愍善（徐馨）：受伤后发动并优先给手牌最少的队友补两张
    if (skillId === 'xuxin_minshan') {
        if (!self?.alive) return
        const msCands = ((ctx.targetCandidates as number[] | undefined) ?? [])
        const msAll = msCands.map((i) => ({ i, g: state.generals[i] })).filter(({ g }) => !!g?.alive)
        const msAllies = msAll.filter(({ g }) => !isEnemy(state, g!, playerId))
        const msPool = msAllies.length > 0 ? msAllies : msAll
        const msPick = [...msPool].sort((a, b) => a.g!.hand.length - b.g!.hand.length || a.i - b.i)[0]
        if (msPick) {
            payload.action = 'confirm'
            payload.targetIndex = msPick.i
            payload.targetIndices = [msPick.i]
        }
        return
    }
    // 切谏（屈晃）：与失去最后手牌的角色各摸一张，通常发动
    if (skillId === 'quhuang_qiejian') {
        if (self?.alive) payload.action = 'confirm'
        return
    }
    // 切谏选择：敌人有装备/判定牌时拆敌；否则有己方废装备拆己；都没有则本轮对该目标封存避免空转
    if (skillId === 'quhuang_qiejian_choice') {
        const qjVictim = state.generals[Number((ctx as any).quhuang_qiejian_targetIndex ?? -1)]
        const eqCount = (g: any) => Object.values(g?.equip ?? {}).filter(Boolean).length
            + (g?.judgeZone?.length ?? 0)
        if (qjVictim?.alive && isEnemy(state, qjVictim, playerId) && eqCount(qjVictim) > 0) payload.action = 'discard'
        else if (self?.alive && eqCount(self) > 0) payload.action = 'discard'
        else payload.action = 'forbid'
        return
    }
    // 泥首（屈晃）：与手牌最少的角色交换，只有自己手牌更少时换牌才赚；否则把装备当闪电
    if (skillId === 'quhuang_nishou') {
        if (!self?.alive) return
        const alive = state.generals.filter((g) => g.alive)
        const minOther = Math.min(...alive.filter((g) => g !== self).map((g) => g.hand.length), Infinity)
        const nOpts = (((ctx as any).options as any[]) ?? []).map((o) => String(o.action ?? ''))
        if (self.hand.length < minOther && nOpts.includes('swap')) payload.action = 'swap'
        else if (nOpts.includes('lightning')) payload.action = 'lightning'
        else if (nOpts.includes('swap')) payload.action = 'swap'
        return
    }
    // 礼下欠债：欠债对象是敌人 → 调花色，不把士燮挂进敌人的牌；是队友 → 当前牌有益（桃）则共享给
    // 士燮（令其成目标），当前牌是进攻牌（杀/伤害锦囊）则调花色，不把士燮送进队友的攻击牌。
    if (skillId === 'shixie_lixia_debt') {
        const lxOwner = state.generals[Number((ctx as any).shixie_lixia_debt_owner ?? -1)]
        const lxOpts = (((ctx as any).options as any[]) ?? []).map((o) => String(o.action ?? ''))
        const lxCardId = String((ctx as any).shixie_lixia_debt_cardId ?? '')
        const lxCard = self?.hand.find(c => c.id === lxCardId)
        const lxHostileTrickNames = [TrickCardName.DUEL, TrickCardName.BARBARIANS, TrickCardName.ARROWS,
            TrickCardName.FIRE_ATTACK, TrickCardName.DISMANTLE, TrickCardName.STEAL, TrickCardName.BORROW_SWORD]
        const lxBeneficial = !!lxCard && isPeach(lxCard)
        const lxHostile = !!lxCard && (isSlash(lxCard)
            || (lxCard.category === CardCategory.TRICK && lxHostileTrickNames.includes(String(lxCard.name) as TrickCardName)))
        if (lxOwner?.alive && isEnemy(state, lxOwner, playerId)) {
            if (lxOpts.includes('adjust')) payload.action = 'adjust'
        } else if (lxBeneficial) {
            payload.action = lxOpts.includes('add_owner') ? 'add_owner' : 'adjust'
        } else if (lxHostile) {
            if (lxOpts.includes('adjust')) payload.action = 'adjust'
        } else if (lxOpts.includes('add_owner')) {
            payload.action = 'add_owner'
        } else if (lxOpts.includes('adjust')) {
            payload.action = 'adjust'
        }
        return
    }
    // 挟征（司马昭）：结束阶段有敌人可压时发动；自己残血时不为赌伤害白掉血
    if (skillId === 'simazhao_xiezheng_confirm') {
        if (!self?.alive) return
        const szOpts = (((ctx as any).options as any[]) ?? []).map((o) => String(o.action ?? ''))
        const hasFoe = state.generals.some((g) => g.alive && g !== self && isEnemy(state, g, playerId))
        if (hasFoe && self.hp >= 2 && szOpts.includes('yes')) payload.action = 'yes'
        else if (szOpts.includes('decline')) payload.action = 'decline'
        return
    }
    // 昭凶（司马昭）：限定技，满足条件即尽快转型并获取威肆/荡异
    if (skillId === 'simazhao_zhaoxiong') {
        if (self?.alive) payload.action = 'activate'
        return
    }
    // 呈策（谋马谡）：每轮先用牌堆顶两张控顶换牌，默认发动
    if (skillId === 'masu_mou_chengce') {
        if (self?.alive) payload.action = 'confirm'
        return
    }
    // 心战（谋马谡）：残血不盲猜；目标有对应响应牌才猜会被响应，否则猜不会被响应
    if (skillId === 'masu_mou_xinzhan') {
        if (!self?.alive) return
        const xzOpts = (((ctx as any).options as any[]) ?? []).map((o) => String(o.action ?? ''))
        if (self.hp <= 1) { if (xzOpts.includes('decline')) payload.action = 'decline'; return }
        const xzCardId = String((ctx as any).masu_mou_xinzhan_cardId ?? '')
        const xzCard = self.hand.find((c) => c.id === xzCardId)
        const xzTargetIdx = Number((ctx as any).masu_mou_xinzhan_targetIndex ?? -1)
        const xzTarget = state.generals[xzTargetIdx]
        if (!xzCard || !xzTarget?.alive) return
        const hasResp = xzCard.category === CardCategory.BASIC
            ? xzTarget.hand.some((c) => isDodge(c))
            : xzTarget.hand.some((c) => String(c.name) === String(TrickCardName.NEGATE))
        if (hasResp && xzOpts.includes('guess_yes')) payload.action = 'guess_yes'
        else if (xzOpts.includes('guess_no')) payload.action = 'guess_no'
        return
    }
    // 苟得（孟达）：逐项按当前场面打分，取最高分项执行（不固定顺序）。
    //  - 视为使用【杀】：引擎自动挑「不同势力优先、体力最低」的目标；能补刀残血敌方最值，
    //    敌方手牌多（更可能有【闪】）打折，无敌方目标则无意义；
    //  - 摸一张牌：稳定 +1 牌，手牌少时价值更高；
    //  - 弃置一名角色手牌：引擎实际挑「除自己外手牌最多者」随机弃一张，若最多的是队友则很低；
    //  - 变更势力：引擎按 wei→shu→wu→qun 固定循环取下一个势力，只有改成与更多队友同势力
    //    （后续同势力角色执行项时自己能再蹭到苟得）才值得，否则只是兜底。
    if (skillId === 'mengda_goude') {
        if (!self?.alive) return
        const gdOpts = (((ctx as any).options as any[]) ?? []).map((o) => String(o.action ?? ''))
        if (gdOpts.length === 0) return
        const gdOthers = state.generals.filter((g) => g.alive && g !== self)
        const gdTeammates = myGenerals(state, playerId).filter(({ g }) => g.alive && g !== self).map(({ g }) => g)
        const gdKingdomOf = (g: { kingdom?: string; kingdomOverride?: string }): string =>
            String(g.kingdomOverride ?? g.kingdom ?? '')
        const gdScore: Record<string, number> = {}

        if (gdOpts.includes('4')) {
            const gdTargets = [...gdOthers].sort((a, b) => {
                const ea = a.faction === self.faction ? 1 : 0
                const eb = b.faction === self.faction ? 1 : 0
                return ea - eb || a.hp - b.hp
            })
            const gdT = gdTargets[0]
            let s4 = 0
            if (gdT && gdT.faction !== self.faction) {
                s4 = 28
                if (gdT.hp <= 1) s4 += 22
                else if (gdT.hp === 2) s4 += 8
                if (gdT.hand.length >= 2) s4 -= 10
                else if (gdT.hand.length === 0) s4 += 8
            }
            gdScore['4'] = s4
        }
        if (gdOpts.includes('1')) gdScore['1'] = self.hand.length <= 2 ? 36 : 30
        if (gdOpts.includes('2')) {
            const gdVictim = [...gdOthers].sort((a, b) => b.hand.length - a.hand.length)[0]
            let s2 = 0
            if (gdVictim && gdVictim.hand.length > 0) {
                s2 = gdVictim.faction === self.faction
                    ? 6
                    : 26 + Math.min(6, (gdVictim.hand.length - 1) * 2)
            }
            gdScore['2'] = s2
        }
        if (gdOpts.includes('8')) {
            const gdCycle: Record<string, string> = { wei: 'shu', shu: 'wu', wu: 'qun', qun: 'wei' }
            const gdCur = gdKingdomOf(self)
            const gdNxt = gdCycle[gdCur] ?? 'wei'
            const gdNowMatch = gdTeammates.filter((g) => gdKingdomOf(g) === gdCur).length
            const gdNextMatch = gdTeammates.filter((g) => gdKingdomOf(g) === gdNxt).length
            gdScore['8'] = gdNextMatch > gdNowMatch ? 24 + (gdNextMatch - gdNowMatch) * 4 : 5
        }
        let gdBest = gdOpts[0]
        let gdBestScore = gdScore[gdBest] ?? 0
        for (const a of gdOpts) {
            const sc = gdScore[a] ?? 0
            if (sc > gdBestScore) { gdBest = a; gdBestScore = sc }
        }
        payload.action = gdBest
        return
    }
    // 寅谋（谋庞统）：开局按场面选阴阳；回合结束满足条件时发动看三给一；对局中按当前阴阳状态选择选项
    if (skillId === 'pangtong_mou_yinmou') {
        if (!self?.alive) return
        const ptStage = String((ctx as any).pangtong_mou_yinmou_stage ?? '')
        if (ptStage === 'game_start') {
            // 阳牌给队友：其失去后摸体力值张牌，优先补残血/缺牌队友；阴牌给敌方：其失去后弃体力值张手牌，
            // 优先拆手牌厚的敌方核心。己方有残血/缺牌队友时先开阳补己；队友都不缺牌且敌方手牌明显更厚时开阴骚扰；兜底阳。
            const ptAllies = myGenerals(state, playerId).filter(({ g }) => g.alive && g !== self)
            const ptFoes = aliveEnemies(state, playerId)
            const ptAllyNeed = ptAllies.filter(({ g }) => g.hp <= 2 || g.hand.length <= 1).length
            const ptFoeRich = ptFoes.filter(({ g }) => g.hand.length >= 3).length
            payload.action = (ptAllyNeed === 0 && ptFoeRich > 0) ? 'yin' : 'yang'
        } else if (ptStage === 'turn_end_confirm') {
            payload.action = 'confirm'
        }
        return
    }
    // 宏策（谋庞统）：选定一项永久生效；三选一看手牌与敌人——缺牌选摸三，手牌足且有敌选杀，否则选锦囊
    if (skillId === 'pangtong_mou_hongce') {
        if (!self?.alive) return
        const hcStage = String((ctx as any).pangtong_mou_hongce_stage ?? '')
        const hcActorIdx = Number((ctx as any).pangtong_mou_hongce_actor ?? targetIndex)
        const hcActor = state.generals[hcActorIdx] ?? self
        if (hcStage === 'option_choose') {
            const hcOpts = (((ctx as any).options as any[]) ?? []).map((o) => String(o.action ?? ''))
            if (hcActor.hand.length <= 2 && hcOpts.includes('option3')) payload.action = 'option3'
            else if (hcActor.hand.length >= 4 && hcOpts.includes('option1')) payload.action = 'option1'
            else if (hcOpts.includes('option2')) payload.action = 'option2'
            else if (hcOpts.includes('option1')) payload.action = 'option1'
            else if (hcOpts.includes('option3')) payload.action = 'option3'
            return
        }
        if (hcStage === 'pick_trick') {
            const hcOpts = (((ctx as any).options as any[]) ?? []).map((o) => String(o.action ?? ''))
            const pref = [`trick:${TrickCardName.DISMANTLE}`, `trick:${TrickCardName.STEAL}`,
                `trick:${TrickCardName.DUEL}`, `trick:${TrickCardName.FIRE_ATTACK}`]
            const pick = pref.find((p) => hcOpts.includes(p)) ?? hcOpts.find((a) => a.startsWith('trick:'))
            if (pick) payload.action = pick
            return
        }
        return
    }
    // 擎北（陈式）：封花色按牌型价值加权——方块首选（多为闪/无懈，回合内难用），红桃次之，
    // 黑桃/梅花一般不封；只从手里实际有的花色里挑，优先封 1 种，手牌充足（≥4）再封第二种。
    if (skillId === 'chenshi_qingbei_suit') {
        if (!self?.alive) return
        const qbValue: Record<string, number> = {
            [CardSuit.DIAMOND]: 0, [CardSuit.HEART]: 1,
            [CardSuit.SPADE]: 2, [CardSuit.CLUB]: 3,
        }
        const qbPresent = new Set(self.hand.map(c => String(c.suit)))
        const qbSuits = ([CardSuit.DIAMOND, CardSuit.HEART, CardSuit.SPADE, CardSuit.CLUB] as string[])
            .filter(s => qbPresent.has(s))
            .sort((a, b) => qbValue[a] - qbValue[b])
        if (qbSuits.length === 0) return
        const qbPicked = self.hand.length >= 4 ? qbSuits.slice(0, 2) : qbSuits.slice(0, 1)
        payload.action = qbPicked[0]
        payload.actions = qbPicked
        return
    }
    // 泽光（董予安）：首次受到伤害牌目标时发动重铸，手牌/装备有可换牌时净赚
    if (skillId === 'dongyuan_zeguang') {
        if (self?.alive) payload.action = 'confirm'
        return
    }
    // 泽光分牌：优先留给自己（摸三张）；队友残血且自己安全时再给队友
    if (skillId === 'dongyuan_zeguang_give') {
        if (!self?.alive) return
        const zgs = ((ctx.targetCandidates as number[] | undefined) ?? [])
        const zgAllies = zgs && zgs.length ? zgs.filter((i) => {
            const g = state.generals[i]
            return g?.alive && !isEnemy(state, g, playerId)
        }) : []
        const zgSelf = state.generals.indexOf(self)
        const zgWoundedAlly = zgAllies.filter((i) => i !== zgSelf)
            .map((i) => state.generals[i])
            .find((g) => g.hp < g.maxHp && g.hand.length <= 1)
        const zgTarget = zgWoundedAlly ? state.generals.indexOf(zgWoundedAlly) : zgSelf
        payload.action = 'confirm'
        if (zgs.length > 0) { payload.targetIndex = zgTarget; payload.targetIndices = [zgTarget] }
        return
    }
    // 承恩（董予安）：有手牌可拼点且自己血量安全时发动，优先找敌人拼点
    if (skillId === 'dongyuan_chengen') {
        if (!self?.alive || self.hand.length === 0) return
        const cgCands = ((ctx.targetCandidates as number[] | undefined) ?? [])
        const cgFoes = cgCands.map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && isEnemy(state, g, playerId))
            .sort((a, b) => a.g.hand.length - b.g.hand.length || a.i - b.i)
        if (cgFoes.length > 0 || self.hp >= 3) {
            payload.action = 'confirm'
            if (cgFoes[0]) { payload.targetIndex = cgFoes[0].i; payload.targetIndices = [cgFoes[0].i] }
        }
        return
    }
    // 承恩拼点没赢：只有对方是敌人才出杀；队友则不出
    if (skillId === 'dongyuan_chengen_slash') {
        const cgInit = state.generals[Number((ctx as any).dongyuan_chengen_initiatorIndex ?? -1)]
        if (cgInit && isEnemy(state, cgInit, playerId)) payload.action = 'confirm'
        return
    }
    // 承恩拼点赢后使用拼点牌：有可用进攻/装备牌就用，没用的牌则放弃
    if (skillId === 'dongyuan_chengen_use') {
        const cgIds = ((ctx.dongyuan_chengen_cardIds as string[] | undefined) ?? [])
        for (const id of cgIds) {
            const c = state.discard.find((x) => x.id === id)
            if (!c) continue
            if (c.category === CardCategory.EQUIPMENT || isSlash(c)
                || c.category === CardCategory.TRICK) {
                payload.action = `use:${id}`
                return
            }
        }
        payload.action = 'decline'
        return
    }
    // 理贤（谋黄月英）：优先无中生有摸牌，否则选择能用的进攻/控制锦囊，不空过
    if (skillId === 'huangyueying_mou_lixian') {
        if (!self?.alive) return
        const hyOpts = (((ctx as any).options as any[]) ?? [])
        const hyUse = hyOpts.find((o) => String(o.action ?? '') === `use_${TrickCardName.DRAW_TWO}`)
            ?? hyOpts.find((o) => String(o.action ?? '').startsWith('use_'))
        if (hyUse) payload.action = hyUse.action
        else payload.action = 'decline'
        return
    }
    // 并才（谋黄月英）：每回合第一张基本牌可重铸一张牌，优先把低价值牌换掉
    if (skillId === 'huangyueying_mou_bingcai') {
        if (self?.alive && self.hand.length > 0) payload.action = 'confirm'
        return
    }
    // 带砺（罗宪）：已翻面时再翻一次是翻回正面并摸三张，没有跳回合代价，必翻；
    // 正面状态下只在残血（≤2）或手牌枯竭（≤2）时翻面补牌，状态健康不无脑翻面跳回合
    if (skillId === 'luoxian_daili') {
        if (!self?.alive) return
        if (self.flipped) {
            payload.action = 'flip'
            return
        }
        if (self.hp <= 2 || self.hand.length <= 2) payload.action = 'flip'
        return
    }
    // 守玺（界曹节）：手里有可弃的伤害牌才反伤；只有一张关键伤害牌时不为 1 点小伤害硬弃
    if (skillId === 'caojie_jie_shouxi') {
        if (!self?.alive) return
        const dmgCards = self.hand.filter((c) => isDamageCard(c))
        if (dmgCards.length === 0) return
        if (dmgCards.length >= 2) payload.action = 'confirm'
        return
    }
    // 惠民（界曹节）：尽量选满所有合法目标（自己由结算补充），先摸牌再抬手牌上限
    if (skillId === 'caojie_jie_huimin') {
        if (!self?.alive) return
        payload.action = 'confirm'
        const hmCands = ((ctx.targetCandidates as number[] | undefined) ?? [])
        if (hmCands.length > 0) payload.targetIndices = hmCands
        return
    }
    // 暴喝（SP张飞）：多个敌人成为目标或能打到空手/残血目标时才弃两牌发动；不把关键防御当素材硬开
    if (skillId === 'zhangfei_sp_baohe_confirm') {
        if (!self?.alive) return
        const bhFoes = ((ctx.zhangfei_sp_baohe_targets as number[] | undefined) ?? [])
            .map((i) => state.generals[i])
            .filter((g) => !!g?.alive && isEnemy(state, g, playerId))
        const bhCheap = bhFoes.some((g) => g.hp <= 1 || g.hand.length <= 1)
        if (bhFoes.length >= 2 || (bhFoes.length >= 1 && bhCheap)) payload.action = 'yes'
        return
    }    // 基础分支之后、默认放弃之前：覆阵（SP文鸯）——
    // 准备阶段失 1 血换多目标雷杀；3 血以上安全，2 血须有桃兜底，残血不要硬开
    if (skillId === 'wenyang_sp_fuzhen') {
        if (!self?.alive) return
        const hasPeach = self.hand.some(c => isPeach(c))
        if (self.hp >= 3 || (self.hp === 2 && hasPeach)) payload.action = 'confirm'
        return
    }
    // 合击（吴景）：只对敌人接刀（队友被单目标红杀/决斗指定时不追刀），自身手牌有可用杀/决斗才发动
    if (skillId === 'wujing_heji') {
        if (!self?.alive) return
        const hjTarget = state.generals[Number(ctx.wujing_heji_targetIndex ?? -1)]
        const hjIds = (ctx.wujing_heji_cardIds as string[] | undefined) ?? []
        if (hjTarget?.alive && isEnemy(state, hjTarget, playerId) && hjIds.length > 0) payload.action = 'confirm'
        return
    }
    if (skillId === 'zhangren_chuanxin_confirm') {
        if (!self?.alive) return
        const zrPool = [...self.hand, ...equippedCards(self)]
        if (zrPool.length === 0) return
        const zrLegal = state.generals.filter((g) =>
            g.alive && g !== self && getAttackRange(self, g, state.generals).inRange)
        const zrFoes = zrLegal.filter((g) => isEnemy(state, g, playerId))
        if (zrFoes.length === 0) return
        const zrCheapest = Math.min(...zrPool.map((c) => keepValue(c, self)))
        const zrSlashLike = zrPool.some((c) => isSlash(c))
        const zrTargetWorth = zrFoes.some((g) => {
            const healed = (g as any).zhangrenHealTurn === state.turnSerial ? ((g as any).zhangrenHealAmount ?? 0) : 0
            return healed > 0 || g.hp <= 1
        })
        // 目标回血（伤害+X）/残血/空手时值得打；否则只在手里有可当【杀】的牌或便宜牌、
        // 且不止一张牌时补这一刀，不能把桃/关键装备白白折成一张很可能被闪的【杀】。
        if (zrTargetWorth || (zrPool.length > 1 && (zrSlashLike || zrCheapest <= 40))) {
            payload.action = 'yes'
        }
        return
    }
    if (skillId === 'zhangyi_aoren') {
        const opts = (ctx.options as { action?: string }[] | undefined) ?? []
        if (self?.alive && opts.some(o => o.action === 'aoren_take')) payload.action = 'aoren_take'
        return
    }
    // 知否（曹宪）：优先让手牌厚的敌人弃两张；其次令敌人失去1体力；最后才用置入“翼”补牌
    if (skillId === 'caoxian_zhifou_trigger') {
        if (!self?.alive) return
        const cxActions = ((ctx.options as { action?: string }[] | undefined) ?? [])
            .map(o => String(o.action ?? '')).filter(a => ['1', '2', '3'].includes(a))
        const cxCands = ((ctx.targetCandidates as number[] | undefined) ?? [])
            .map(i => ({ i, g: state.generals[i] }))
            .filter((x): x is { i: number; g: NonNullable<typeof x.g> } => !!x.g?.alive)
        if (cxActions.length === 0 || cxCands.length === 0) return
        const cxCardCount = (g: NonNullable<typeof cxCands[number]['g']>) =>
            g.hand.length + Object.values(g.equip).filter(Boolean).length
        const cxFoes = cxCands.filter(({ g }) => isEnemy(state, g, playerId))
        const cxRichFoe = cxFoes
            .filter(({ g }) => cxCardCount(g) >= 2)
            .sort((a, b) => cxCardCount(b.g) - cxCardCount(a.g) || a.g.hp - b.g.hp || a.i - b.i)[0]
        if (cxActions.includes('2') && cxRichFoe) {
            payload.action = '2'
            payload.targetIndices = [cxRichFoe.i]
            return
        }
        const cxWeakFoe = [...cxFoes]
            .sort((a, b) => a.g.hp - b.g.hp || cxCardCount(a.g) - cxCardCount(b.g) || a.i - b.i)[0]
        if (cxActions.includes('3') && cxWeakFoe) {
            payload.action = '3'
            payload.targetIndices = [cxWeakFoe.i]
            return
        }
        if (cxActions.includes('1')) {
            const cxHandFoe = cxFoes.find(({ g }) => g.hand.length > 0)
            const cxSelf = cxCands.find(({ g }) => g === self)
            const cxPick = cxHandFoe ?? (self.hand.length > 0 ? cxSelf : undefined)
            if (cxPick) {
                payload.action = '1'
                payload.targetIndices = [cxPick.i]
            }
        }
        return
    }
    if (skillId === 'mouzhangxiu_fuxi') {
        if (!self?.alive) return
        const target = state.generals[Number(ctx.mouzhangxiu_fuxi_target ?? -1)]
        if (!target?.alive) return
        const ownCards = self.hand.length + equippedCards(self).length
        if (isEnemy(state, target, playerId)) payload.action = 'discard'
        else if (ownCards > 0) payload.action = 'give'
        return
    }
    if (skillId === 'mouzhangxiu_haoyi') {
        if (self?.alive) payload.action = 'confirm'
        return
    }
    if (skillId === 'mouzhangxiu_haoyi_give') {
        if (!self?.alive) return
        const ids = (ctx.mouzhangxiu_haoyi_giveIds as string[] | undefined) ?? []
        const step = Number(ctx.mouzhangxiu_haoyi_giveStep ?? 0)
        const opts = (ctx.options as { action?: string }[] | undefined) ?? []
        const ally = opts
            .map(o => String(o.action ?? ''))
            .filter(a => a.startsWith('give_'))
            .map(a => ({ a, i: Number(a.slice(5)), g: state.generals[Number(a.slice(5))] }))
            .filter(({ i, g }) => !!g?.alive && i !== targetIndex && !isEnemy(state, g, playerId))
            .sort((x, y) => {
                const score = (g: typeof x.g) => g!.hand.filter(c => isSlash(c)).length * 4
                    + (g!.equip?.weapon ? 6 : 0) + g!.hp
                return score(y.g) - score(x.g) || x.i - y.i
            })[0]
        if (!ids[step] || !ally) payload.action = 'keep'
        else payload.action = ally.a
        return
    }    // 周旋分配（陈登）：牌优先留给自己（手牌未到上限时）；自己手牌满/溢出时给手牌最少的己方队友，不给敌人
    if (skillId === 'chendeng_zhouxuan_distribute') {
        if (!self?.alive) return
        const opts = ((ctx.options as { action?: string }[] | undefined) ?? []).map(o => String(o.action ?? ''))
        const toSelf = `to_${targetIndex}`
        const limit = getHandLimit(self, state.generals)
        if (self.hand.length < limit && opts.includes(toSelf)) {
            payload.action = toSelf
            return
        }
        const ally = opts
            .filter(a => a.startsWith('to_'))
            .map(a => ({ a, i: Number(a.slice(3)), g: state.generals[Number(a.slice(3))] }))
            .filter(({ g }) => !!g?.alive && !isEnemy(state, g, playerId))
            .sort((x, y) => x.g!.hand.length - y.g!.hand.length || (x.i === targetIndex ? -1 : 1) - (y.i === targetIndex ? -1 : 1) || x.i - y.i)[0]
        if (ally) payload.action = ally.a
        else if (opts.includes(toSelf)) payload.action = toSelf
        return
    }    // 星文丑连战等分支之前：忠锷（伍孚）
    // 自己选：对敌方选「对爆」（2），对队友选「摸牌」（1）；
    // 对方选：跟随伍孚的选择（相同项不会触发伍孚额外执行；敌方更不会用相反选项把伍孚的杀翻倍）
    if (skillId === 'wufu_zhonge_self') {
        if (!self?.alive) return
        const zt = state.generals[Number(ctx.wufu_zhonge_target ?? -1)]
        payload.action = zt?.alive && isEnemy(state, zt, playerId) ? '2' : '1'
        return
    }
    if (skillId === 'wufu_zhonge_other') {
        const selfChoice = String(ctx.wufu_zhonge_selfChoice ?? '1')
        payload.action = selfChoice === '2' ? '2' : '1'
        return
    }
    // 襄戌（阎柔）：限定技不要为小伤早交——伤害≥2 或己方有濒死线（1 血）且己方有人受伤才发动
    if (skillId === 'yanrou_xiangxu') {
        if (!self?.alive) return
        const xxX = Math.min(5, Number((self as any).yanrouDamage ?? 0))
        const xxWoundedOwn = state.generals.filter(g => g.alive && !isEnemy(state, g, playerId)
            && g.hp < g.maxHp)
        if (xxX > 0 && xxWoundedOwn.length > 0 && (xxX >= 2 || xxWoundedOwn.some(g => g.hp <= 1))) {
            payload.action = 'confirm'
        }
        return
    }
    // 仇讨（阎柔）：自己出杀时有可弃的备用牌就确认（强命 + 不计次数）；
    // 成为敌方【杀】目标时，手里没闪/残血躲不开才弃其一张牌反制
    if (skillId === 'yanrou_choutao') {
        if (!self?.alive) return
        const ctUser = state.generals[Number(ctx.yanrou_choutao_user ?? -1)]
        const ctCardId = String(ctx.yanrou_choutao_cardId ?? '')
        if (ctx.yanrou_choutao_self) {
            const ctSpare = [...self.hand.filter(c => c.id !== ctCardId), ...equippedCards(self)]
            if (ctSpare.length === 0) return
            const ctMin = Math.min(...ctSpare.map(c => keepValue(c)))
            if (ctSpare.length >= 2 || ctMin <= 60) payload.action = 'confirm'
            return
        }
        if (!ctUser?.alive || !isEnemy(state, ctUser, playerId)) return
        const ctSpare = [...ctUser.hand.filter(c => c.id !== ctCardId), ...equippedCards(ctUser)]
        if (ctSpare.length === 0) return
        const ctHasDodge = self.hand.some(c => isDodge(c))
        if (!ctHasDodge || self.hp <= 1) payload.action = 'confirm'
        return
    }
    // 协击（谋张飞）：协力亮牌阶段——队友尽量亮出全部牌凑高协力点数和；敌方只亮一张最低价值的牌
    // （牌不离开手牌，亮全部是纯收益）；目标选择阶段只额外选敌方残血目标
    if (skillId === 'zhangfei_mou_xieji') {
        const xjMode = String(ctx.mode ?? '')
        if (xjMode === 'xieji_reveal') {
            if (!self?.alive) return
            const xjOwner = state.generals[Number(ctx.count ?? -1)]
            const xjIds = (ctx.candidateCardIds as string[] | undefined) ?? []
            if (!xjOwner || xjIds.length === 0) return
            if (isEnemy(state, xjOwner, playerId)) {
                const xjCards = xjIds
                    .map(id => self.hand.find(c => c.id === id))
                    .filter((c): c is NonNullable<typeof c> => !!c)
                const xjCheap = xjCards.sort((a, b) => keepValue(a) - keepValue(b))[0]
                payload.cardIds = [xjCheap ? xjCheap.id : xjIds[0]]
            } else {
                payload.cardIds = [...xjIds]
            }
            payload.action = 'confirm'
            return
        }
        if (xjMode === 'xieji_targets') {
            const xjMax = Math.max(1, Number(ctx.maxTargets ?? 1))
            const xjCands = ((ctx.targetCandidates as number[] | undefined) ?? [])
                .map(i => ({ i, g: state.generals[i] }))
                .filter(({ g }) => !!g?.alive && isEnemy(state, g, playerId))
                .sort((a, b) => a.g.hp - b.g.hp || a.g.hand.length - b.g.hand.length || a.i - b.i)
                .slice(0, xjMax)
                .map(({ i }) => i)
            payload.action = 'confirm'
            if (xjCands.length > 0) payload.targetIndices = xjCands
            return
        }
        return
    }
    // 连战（星文丑）：用伤害牌指定唯一目标时二选一——
    // 集火单一目标选「额外结算一次」；需要同时压两名敌人时给第二目标分叉；
    // 目标手牌多、可能全落空被反打同名牌时放弃
    if (skillId === 'wenchou_xing_lianzhan') {
        if (!self?.alive) return
        const lzBaseIdx = Number(ctx.wenchou_xing_lianzhan_base_target ?? -1)
        const lzBase = state.generals[lzBaseIdx]
        if (!lzBase?.alive) return
        const lzCard = [...self.hand, ...state.discard]
            .find(c => c.id === ctx.wenchou_xing_lianzhan_card_id)
        const lzSlashLike = !!lzCard && isSlash(lzCard)
        const lzExtras = state.generals
            .map((g, idx) => ({ g, idx }))
            .filter(({ g, idx }) => g.alive && idx !== targetIndex && idx !== lzBaseIdx
                && isEnemy(state, g, playerId)
                && (!lzSlashLike || getAttackRange(self, g, state.generals).inRange))
            .sort((a, b) => a.g.hp - b.g.hp || a.g.hand.length - b.g.hand.length || a.idx - b.idx)
        const lzExtra = lzExtras[0]
        const lzBaseWeak = lzBase.hand.length === 0 || lzBase.hp <= 2
        const lzExtraWeak = !!lzExtra && (lzExtra.g.hp <= 2 || lzExtra.g.hand.length === 0)
        // 分叉压第二名敌人：集火目标一时打不死（血线/手牌尚可）且另有脆弱敌人
        if (lzExtra && lzExtraWeak && !(lzBase.hp <= 2 && lzExtra.g.hp >= lzBase.hp)) {
            payload.action = `target:${lzExtra.idx}`
            return
        }
        // 集火单一目标：目标空手或残血，额外结算一次更易直接击杀/拿两次伤害奖励
        if (lzBaseWeak) {
            payload.action = 'resolve'
            return
        }
        // 目标手牌不多且自己有闪兜底时可赌额外结算；否则不冒险
        if (self.hp > 1 && lzBase.hand.length <= 1 && self.hand.some(c => isDodge(c))) {
            payload.action = 'resolve'
        }
        return
    }
    // 犷骜（文钦）：成为他人【杀】的额外目标——手牌为偶数时确认可摸牌并令目标无效（含保护自己/队友）；奇数时无收益且要挨打
    if (skillId === 'wenqin_kuangao_join') {
        if (self?.alive && self.hand.length % 2 === 0) payload.action = 'confirm'
        return
    }
    // 胆卫（SP朱绩）：每回合首次成为牌目标，摸目标数张牌，无代价必发
    if (skillId === 'zhuji_sp_danwei_confirm') {
        if (self?.alive) payload.action = 'confirm'
        return
    }
    // 款塞（牵招）：owner 阶段只要目标手里有牌或自己已受伤就有收益；
    // target 阶段（自己是目标）：敌方只肯交最差的牌，没牌才被迫回血；队友优先让牵招回血，满血则交牌。
    if (skillId === 'qianzhao_kuansai') {
        const ksOwner = state.generals[ctx.qianzhao_kuansai_ownerIndex as number]
        if (ctx.qianzhao_kuansai_stage === 'owner') {
            const ksCandidates = ((ctx.qianzhao_kuansai_candidates as number[] | undefined)
                ?? [ctx.qianzhao_kuansai_targetIndex as number])
                .map((idx) => state.generals[idx])
                .filter((g): g is NonNullable<typeof g> => !!g?.alive && g !== self)
            const ksBenefit = ksCandidates.some((g) => g.hand.length > 0)
                || (!!self && self.hp < self.maxHp && ksCandidates.length > 0)
            if (self?.alive && ksBenefit) payload.action = 'confirm'
        } else if (self?.alive && ksOwner?.alive) {
            const ksOwnerIsFoe = isEnemy(state, ksOwner, playerId)
            if (ksOwnerIsFoe) {
                if (self.hand.length > 0) payload.action = 'give'
                else if (ksOwner.hp < ksOwner.maxHp) payload.action = 'heal'
            } else if (ksOwner.hp < ksOwner.maxHp) {
                payload.action = 'heal'
            } else if (self.hand.length > 0) {
                payload.action = 'give'
            }
        }
        return
    }
    // 事尊（SP朱绩）：他人使用的牌未以自己为目标时——
    // 目标全是敌人：弃一件装备令其额外结算一次（无装备则体力≥2时失去1点体力复制此牌）；
    // 目标全是队友：体力≥2时回复1点体力把目标改向自己，替队友扛下此牌；混合目标或残血放弃。
    if (skillId === 'zhuji_sp_shizun_choose') {
        if (!self?.alive) return
        const szTargets = ((ctx.zhuji_sp_shizun_targets as number[] | undefined) ?? [])
            .map((i) => state.generals[i]).filter((g): g is NonNullable<typeof g> => !!g?.alive)
        const szHasFoe = szTargets.some((g) => isEnemy(state, g, playerId))
        const szHasAlly = szTargets.some((g) => !isEnemy(state, g, playerId))
        const szHasEquip = self.hand.some((c) => c.category === CardCategory.EQUIPMENT)
            || equippedCards(self).length > 0
        if (szTargets.length === 0 || (szHasFoe && szHasAlly)) return
        if (szHasFoe) {
            if (szHasEquip) payload.action = 'extra'
            else if (self.hp >= 2) payload.action = 'selfUse'
        } else if (self.hp >= 2) {
            payload.action = 'redirect'
        }
        return
    }
// 勤励（王皑）：回合结束时只砸敌方当前回合角色；自己或队友的回合不发动
    if (skillId === 'wangai_qinli_end') {
        const qinOwner = state.generals[Number(ctx.wangai_qinli_end_owner ?? targetIndex)]
        const qinCurrent = state.generals[state.activeGeneralIndex]
        if (qinOwner?.alive && qinCurrent?.alive && qinCurrent !== qinOwner
            && isEnemy(state, qinCurrent, playerId)) payload.action = 'confirm'
        return
    }
    // 润微（陆郁生）：已受伤角色弃牌阶段开始，令其摸一张（上限-1）或弃一张（上限+1）。
    // 只帮己方/自己：手牌溢出（≥当前体力）时选弃牌保上限，手牌吃紧时选摸牌。
    if (skillId === 'luyusheng_runwei') {
        if (!self?.alive) return
        const rwTarget = state.generals[Number(ctx.luyusheng_runwei_targetIndex ?? -1)]
        if (!rwTarget?.alive || isEnemy(state, rwTarget, playerId)) return
        payload.action = rwTarget.hand.length >= Math.max(1, rwTarget.hp) ? 'discard' : 'draw'
        return
    }
    // 揖让（陶谦）：只把非基本牌交给体力上限比自己高的队友来加上限并回血；没有合格队友就不发动
    if (skillId === 'taoqian_yirang') {
        if (!self?.alive || !self.hand.some((c) => c.category !== CardCategory.BASIC)) return
        const cands = ((ctx as any).targetCandidates as number[] | undefined) ?? []
        const eligible = cands.map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && g !== self && !isEnemy(state, g, playerId)
                && g.maxHp > self.maxHp)
            .sort((a, b) => a.g.hand.length - b.g.hand.length || b.g.maxHp - a.g.maxHp || a.i - b.i)
        const pick = eligible[0]
        if (pick) {
            payload.action = 'confirm'
            payload.targetIndices = [pick.i]
        }
        return
    }
    // 先谋（SP郭嘉）：阳看牌堆顶并获得（牌堆非空即可），阴需要有手牌的敌人供弃牌
    if (skillId === 'guojia_sp_xianmou') {
        if (!self?.alive) return
        if (ctx.guojia_sp_xianmou_form === 'yin') {
            const hasFoeHand = state.generals.some((g) => g.alive && g !== self
                && isEnemy(state, g, playerId) && g.hand.length > 0)
            payload.action = hasFoeHand ? 'confirm' : 'decline'
        } else {
            payload.action = state.deck.length > 0 ? 'confirm' : 'decline'
        }
        return
    }

    // 张昌蒲·严教：给自己人分牌；没有队友时不给敌方送牌
    if (skillId === 'zhangchangpu_yanjiao') {
        if (!self?.alive) return
        const cands = ((ctx as any).targetCandidates as number[] | undefined) ?? []
        const allies = cands.filter((i) => {
            const g = state.generals[i]
            return !!g?.alive && g !== self && !isEnemy(state, g, playerId)
        })
        const pick = allies.sort((a, b) => state.generals[a].hand.length - state.generals[b].hand.length)[0]
        if (pick !== undefined) {
            payload.action = 'confirm'
            payload.targetIndices = [pick]
        }
        return
    }

    // 谋陆逊
    if (skillId === 'luxun_mou_junmou') {
        if (self?.alive && self.hand.length > 0
            && state.generals.some((g) => g.alive && g !== self)) payload.action = 'confirm'
        return
    }
    if (skillId === 'luxun_mou_junmou_option') {
        if (!self?.alive) return
        payload.action = self.hand.length <= 2 ? 'draw2' : 'draw1'
        return
    }
    if (skillId === 'luxun_mou_junmou_targets') {
        if (!self?.alive) return
        const cands = ((ctx as any).targetCandidates as number[] | undefined) ?? []
        const pool = cands.map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && g !== self && !g.chained)
        const foes = pool.filter(({ g }) => isEnemy(state, g!, playerId))
        const pick = (foes.length > 0 ? foes : pool)
            .sort((a, b) => a.g.hp - b.g.hp || a.i - b.i)[0]
        if (pick) {
            payload.action = 'confirm'
            payload.targetIndices = [pick.i]
        }
        return
    }
    if (skillId === 'luxun_mou_zhanyan_target') {
        if (!self?.alive) return
        const cands = ((ctx as any).targetCandidates as number[] | undefined) ?? []
        const foes = cands.filter((i) => {
            const g = state.generals[i]
            return !!g?.alive && isEnemy(state, g, playerId)
        })
        const picks = foes.length > 0 ? foes : cands.slice(0, 1)
        if (picks.length > 0) {
            payload.action = 'confirm'
            payload.targetIndices = picks
        }
        return
    }
    if (skillId === 'luxun_mou_zhanyan_pick') {
        if (!self?.alive) return
        const cands = ((ctx as any).candidateCardIds as string[] | undefined) ?? []
        payload.action = 'confirm'
        payload.cardIds = cands.filter((id) => self.hand.some((c) => c.id === id))
        return
    }

    // 新五将（乱斗池）
    if (skillId === 'chenlin_mou_zhuanwen') {
        const opts = ((ctx as any).options as Array<{ action?: string }> | undefined) ?? []
        const pick = opts.find((o) => o.action && o.action !== 'decline')
        if (self?.alive && pick) payload.action = pick.action!
        return
    }
    if (skillId === 'hejin_zhaobing_ask') {
        // 诏兵：手牌够多、血量安全且对方有没有杀可交的人时发动；残血时不把防御全打光
        const hjFoes = self ? aliveEnemies(state, playerId) : []
        const hjNoSlash = hjFoes.some(({ g }) => !g.hand.some((c) => isSlash(c)))
        if (self && self.hp > 1 && self.hand.length >= 2 && hjFoes.length > 0
            && (hjNoSlash || self.hand.length >= 3)) payload.action = 'confirm'
        return
    }
    if (skillId === 'hejin_zhuhuan_ask') {
        // 诛宦：自己血量不健康时发动（用掉手牌里的杀换回血/摸牌或直伤）
        if (self && self.hp < self.maxHp && aliveEnemies(state, playerId).length > 0) payload.action = 'confirm'
        return
    }
    if (skillId === 'hejin_zhaobing_choice') {
        // 作为被诏兵者：有击杀风险或血量不高时交杀保命；己方何进则尽量交杀省血
        const hjOpts = ((ctx as any).options as Array<{ action?: string }> | undefined) ?? []
        const hjCanSlash = hjOpts.some((o) => o.action === 'slash')
        const hjCanLose = hjOpts.some((o) => o.action === 'losehp')
        const hjOwner = state.generals[(ctx as any).hejin_zhaobing_owner ?? -1]
        const hjOwnerAlly = !!hjOwner && !isEnemy(state, hjOwner, playerId)
        if (hjCanSlash && self && (hjOwnerAlly || self.hp <= 2)) payload.action = 'slash'
        else if (hjCanLose && self && self.hp >= 3) payload.action = 'losehp'
        else if (hjCanSlash) payload.action = 'slash'
        else if (hjCanLose) payload.action = 'losehp'
        return
    }
    if (skillId === 'hejin_zhuhuan_choice') {
        // 诛宦二选一：己方何进选回血摸牌；敌方何进低血自保选回血，否则打伤害并弃牌
        const hjZOwner = state.generals[(ctx as any).hejin_zhuhuan_owner ?? -1]
        const hjZOwnerAlly = !!hjZOwner && !isEnemy(state, hjZOwner, playerId)
        if (hjZOwnerAlly || (self && self.hp <= 1)) payload.action = 'heal'
        else payload.action = 'damage'
        return
    }
    if (skillId === 'chenzhi_quanshi') {
        const qs = (ctx.chenzhi_quanshi_use as { yang?: boolean; x?: number; cardId?: string } | undefined)
        if (!self?.alive || !qs) return
        const qsCard = self.hand.find((c) => c.id === qs.cardId)
        if (!qsCard) return
        const qsDamage = isSlash(qsCard) || qsCard.name === TrickCardName.DUEL
            || qsCard.name === TrickCardName.FIRE_ATTACK
            || qsCard.name === TrickCardName.BARBARIANS || qsCard.name === TrickCardName.ARROWS
        if (qs.yang) {
            // 攻略：阳面优先配能打到人的伤害牌；非伤害牌不开阳，避免白亏一轮
            if (qsDamage) payload.action = 'activate'
        } else {
            // 攻略：阴面优先用非伤害牌（锦囊/装备）；伤害牌不开阴，避免造成伤害后技能失效
            const enough = self.hand.length + Object.values(self.equip ?? {}).filter(Boolean).length > (qs.x ?? 1) + 1
            if (enough && !qsDamage) payload.action = 'activate'
        }
        return
    }
    if (skillId === 'chenzhi_chouxi') {
        const opts = ((ctx as any).options as Array<{ action?: string }> | undefined) ?? []
        const pick = opts.find((o) => (o.action ?? '').startsWith('use:'))
        if (self?.alive && pick) payload.action = pick.action!
        return
    }
    if (skillId === 'guanyu_mou_weishi') {
        const w = ctx.guanyu_mou_weishi_use as { kind?: string; ownerIndex?: number; userIndex?: number } | undefined
        if (!self?.alive || !w) return
        if (w.kind === 'invalidate') {
            // 威势①：手牌太少或半数都是桃/闪/无懈等关键响应牌时不弃，避免为无关轻锦囊把防御掏空
            const count = Math.ceil(self.hand.length / 2)
            const junk = self.hand.filter((c) => !isPeach(c) && !isDodge(c)
                && String(c.name) !== '无懈可击').length
            if (self.hand.length >= 3 && junk >= count) payload.action = 'confirm'
            return
        }
        const wy = w as { ownerIndex?: number; userIndex?: number }
        const target = state.generals[wy.userIndex ?? -1]
        if (target?.alive) payload.action = 'confirm'
        return
    }
    if (skillId === 'guanyu_mou_juao') {
        if (!self?.alive) return
        const opts = ((ctx as any).options as Array<{ action?: string }> | undefined) ?? []
        const hasOpt = (a: string) => opts.some((o) => o.action === a)
        const selfIdx = state.generals.indexOf(self)
        const rangeFoes = state.generals
            .map((g, i) => ({ g, i }))
            .filter(({ g, i }) => g.alive && i !== selfIdx && isEnemy(state, g, playerId)
                && getAttackRange(self, g, state.generals).inRange)
        if (rangeFoes.length === 0) {
            if (hasOpt('decline')) payload.action = 'decline'
            return
        }
        // 倨傲：优先把废牌转成即时压制——残血/空手敌人多时选【杀】或【南蛮】；
        // 单敌手厚选【决斗】、有装备/关键牌选【过河】/【顺手】；无中生有、桃园等按局势兜底
        const lowHp = rangeFoes.filter(({ g }) => g.hp <= 1).length
        const emptyHand = rangeFoes.filter(({ g }) => g.hand.length === 0).length
        const hasCards = rangeFoes.filter(({ g }) => g.hand.length > 0
            || Object.values(g.equip ?? {}).some(Boolean)).length
        if (lowHp > 0 && hasOpt('slash')) {
            payload.action = 'slash'
        } else if (rangeFoes.length >= 2 && emptyHand > 0 && hasOpt('trick:barbarians')) {
            payload.action = 'trick:barbarians'
        } else if (emptyHand > 0 && hasOpt('trick:duel')) {
            payload.action = 'trick:duel'
        } else if (hasCards > 0 && hasOpt('trick:steal')) {
            payload.action = 'trick:steal'
        } else if (hasCards > 0 && hasOpt('trick:dismantle')) {
            payload.action = 'trick:dismantle'
        } else if (hasOpt('slash')) {
            payload.action = 'slash'
        } else {
            const pick = opts.find((o) => (o.action ?? '').startsWith('trick:'))
            if (pick?.action) payload.action = pick.action
        }
        return
    }
    // 焚心（灵雎）：击杀后能拿到的非限定/觉醒/主公技能直接拿，没有负收益
    if (skillId === 'lingju_fenxin') {
        if (self?.alive && state.generals[(ctx.lingju_fenxin_deadIndex as number) ?? -1]) {
            payload.action = 'confirm'
        }
        return
    }
    // 枕戈（万年公主）：准备阶段给己方角色攻击范围+1（优先有击杀收益的自己/带武器队友）；
    // 全图索敌后「令其视为使用杀」只在被加成者是己方时发动，不给敌人白送一刀
    if (skillId === 'wanniangongzhu_zhenge') {
        if (!self?.alive) return
        const cands = ((ctx as any).wannian_zhenge_candidates as number[] | undefined) ?? []
        if (cands.some(i => state.generals[i]?.alive && !isEnemy(state, state.generals[i], playerId))) {
            payload.action = 'confirm'
        }
        return
    }
    if (skillId === 'wanniangongzhu_zhenge_slash_ask') {
        if (!self?.alive) return
        const chosen = state.generals[((ctx as any).wannian_zhenge_chosen as number) ?? -1]
        if (chosen?.alive && !isEnemy(state, chosen, playerId)) payload.action = 'confirm'
        return
    }    // 克坚（卢植）：有敌方共同目标才弃牌（可拿其中【杀】）；溃蟒摸两张无代价必发动
    if (skillId === 'luzhi_lu_kejian') {
        if (!self?.alive) return
        const shared = (ctx.luzhi_lu_kejian_sharedIndices as number[] | undefined) ?? []
        if (shared.some(i => state.generals[i]?.alive && isEnemy(state, state.generals[i], playerId))) {
            payload.action = 'confirm'
        }
        return
    }
    if (skillId === 'luzhi_lu_kuimang') {
        if (self?.alive) payload.action = 'confirm'
        return
    }    // 咒缚（张宝）：只对敌方伤害来源发动，弃置其手牌张数最多的花色（同张数优先高价值牌多者）
    if (skillId === 'zhangbao_zhoufu') {
        if (!self?.alive) return
        const src = state.generals[Number((ctx as any).zhangbao_zhoufu_attackerIndex ?? -1)]
        if (!src?.alive || !isEnemy(state, src, playerId) || src.hand.length === 0) return
        const bySuit = new Map<string, { count: number; value: number }>()
        for (const c of src.hand) {
            if (!c.suit) continue
            const cur = bySuit.get(c.suit) ?? { count: 0, value: 0 }
            cur.count += 1
            cur.value += keepValue(c, self)
            bySuit.set(c.suit, cur)
        }
        const best = [...bySuit.entries()].sort((a, b) =>
            b[1].count - a[1].count || b[1].value - a[1].value)[0]
        if (best) payload.action = best[0]
        return
    }    // 精策（SP郭淮）：白赚额外阶段，能同时执行摸牌+出牌就选 both；
    // 只能选其一则手里有可主动使用的牌（非闪桃）选出牌阶段，否则选摸牌阶段
    if (skillId === 'guohuai_sp_jingce') {
        if (!self?.alive) return
        const acts = ((ctx.options as any[] | undefined) ?? []).map(o => String(o?.action ?? ''))
        if (acts.includes('both')) payload.action = 'both'
        else if (acts.includes('action') && self.hand.some(c => !isDodge(c) && !isPeach(c))) payload.action = 'action'
        else if (acts.includes('draw')) payload.action = 'draw'
        else if (acts.includes('action')) payload.action = 'action'
        return
    }
    // 节应（韩馥）：只给己方其他角色（给敌人等于送增益），有己方候选就发动
    if (skillId === 'hanfu_jieying') {
        if (!self?.alive) return
        if (state.generals.some(g => g && g.alive && g !== self && !isEnemy(state, g, playerId))) {
            payload.action = 'confirm'
        }
        return
    }    // 狼灭（段煨）：出牌阶段结束的摸牌必发动；结束阶段对敌方弃一张牌打1点伤害（对队友不发动）
    if (skillId === 'duanwei_langmie') {
        if (!self?.alive) return
        const kind = String((ctx as any).duanwei_langmie_kind ?? '')
        if (kind === 'action') {
            payload.action = 'confirm'
        } else if (kind === 'end') {
            const target = state.generals[Number((ctx as any).duanwei_langmie_target ?? -1)]
            if (target?.alive && isEnemy(state, target, playerId)) payload.action = 'confirm'
        }
        return
    }    // 托心（夏侯霸）：有敌方有牌可交才发动，拿敌方牌（对队友不发动）
    if (skillId === 'xiahouba_tuoxin') {
        if (!self?.alive) return
        if (state.generals.some(g => g && g.alive && g !== self && isEnemy(state, g, playerId)
            && (g.hand.length > 0 || Object.values(g.equip ?? {}).some(Boolean)))) {
            payload.action = 'confirm'
        }
        return
    }    // 溃诛（界孙亮）：白赚收益必发动；能打伤害且有敌方就选伤害（至多等量，打不到敌人会停手），否则选摸牌
    if (skillId === 'sunliang_jie_kuizhu_ask') {
        if (self?.alive && Number((ctx as any).sunliang_jie_kuizhu_count ?? 0) > 0) payload.action = 'accept'
        return
    }
    if (skillId === 'sunliang_jie_kuizhu_mode') {
        if (!self?.alive) return
        if (state.generals.some(g => g && g.alive && isEnemy(state, g, playerId))) payload.action = 'damage'
        else payload.action = 'draw'
        return
    }    // 空城（势诸葛亮）：成为伤害类牌目标时必发动（对方无论选无效还是硬吃都吃亏）；
    // 使用者二选一：敌方对我方诸葛亮选不无效（尽量打2+伤害），己方误指则选此牌无效保护
    if (skillId === 'zhugeliang_shi_kongcheng') {
        if (self?.alive) payload.action = 'activate'
        return
    }
    if (skillId === 'zhugeliang_shi_kongcheng_choice') {
        if (!self?.alive) return
        const zgl = state.generals[Number((ctx as any).zhugeliang_shi_kongcheng_targetIndex ?? -1)]
        if (zgl?.alive) payload.action = isEnemy(state, zgl, playerId) ? 'accept' : 'negate'
        return
    }    // 取书（袁涣）：本回合弃置的基本牌可依次使用，白赚牌效必确认
    if (skillId === 'yuanhuan_qushu') {
        if (self?.alive && ((ctx as any).yuanhuan_qushu_use_ids as string[] | undefined)?.length) {
            payload.action = 'confirm'
        }
        return
    }
    // 厉名（袁涣）：手里同名基本牌≥2 时豁免该牌名（抵掉多张手牌上限），否则抽一张基本牌补牌
    if (skillId === 'yuanhuan_liming') {
        if (!self?.alive) return
        const acts = ((ctx.options as any[] | undefined) ?? []).map(o => String(o?.action ?? ''))
        const nameByAction: Record<string, string> = {
            'basic:attack': BasicCardName.ATTACK,
            'basic:fire_slash': BasicCardName.FIRE_SLASH,
            'basic:thunder_slash': BasicCardName.THUNDER_SLASH,
            'basic:dodge': BasicCardName.DODGE,
            'basic:peach': BasicCardName.PEACH,
            'basic:wine': BasicCardName.WINE,
        }
        let bestAction = ''
        let bestCount = 1
        for (const action of Object.keys(nameByAction)) {
            if (!acts.includes(action)) continue
            const n = self.hand.filter(c => c.name === nameByAction[action]).length
            if (n > bestCount) { bestCount = n; bestAction = action }
        }
        if (bestAction) payload.action = bestAction
        else if (acts.includes('draw_basic')) payload.action = 'draw_basic'
        return
    }    if (skillId === 'luxun_lianying') {
    // 连营：有手牌敌人可选【火攻】，否则放弃（【无懈可击】当前实现仅记日志）
    const foe = state.generals.find(g => g?.alive && g !== self && isEnemy(state, g, playerId) && g.hand.length > 0)
    payload.action = foe ? 'fireAttack' : 'decline'
    return
}if (skillId === 'zhugeshan_chizhen_follow') {
    // 驰阵后续限制：保留“三张牌/最后一张手牌”两种转化方式的自由，只改为下次转化另一种牌名
    payload.action = 'name'
    return
}if (skillId === 'liuling_shizui') {
    // 酾醉：弃一牌视为用【酒】，同时可触发后续【啸野】；有牌可弃就发动
    payload.action = (self && self.hand.length + Object.values(self.equip ?? {}).filter(Boolean).length > 0) ? 'confirm' : 'decline'
    return
}
if (skillId === 'liuling_xiaoye') {
    // 啸野：从本回合使用过的【杀】/普通锦囊里选收益最高的一张
    const names = ((ctx as any).liuling_xiaoye_names as string[] | undefined) ?? []
    const foes = state.generals.filter(g => g?.alive && g !== self && isEnemy(state, g, playerId))
    const allyHurt = state.generals.some(g => g?.alive && g !== self && !isEnemy(state, g, playerId) && g.hp < g.maxHp)
    const score = (n: string): number => {
        if (n === '无中生有') return 100
        if (n === '五谷丰登') return 95
        if (n === '南蛮入侵' || n === '万箭齐发') return 90
        if (n === '杀' || n === '火杀' || n === '雷杀') return 85
        if (n === '过河拆桥' || n === '顺手牵羊') return 80
        if (n === '决斗' || n === '火攻' || n === '借刀杀人') return 75
        if (n === '铁索连环') return 60
        if (n === '桃园结义') return allyHurt ? 55 : 10
        if (n === '乐不思蜀' || n === '兵粮寸断' || n === '闪电') return foes.length > 0 ? 50 : 5
        return foes.length > 0 ? 45 : 5
    }
    const best = [...names].sort((a, b) => score(b) - score(a))[0]
    payload.action = best && score(best) > 10 ? `use:${best}` : 'decline'
    return
}if (skillId === 'jiangwei_shen_jiufa') {
    // 九伐：亮出九张并拿走重复点数牌，剩余进弃牌堆还能累计天任，发就比不发好
    payload.action = 'confirm'
    return
}if (skillId === 'liuhong_yujue') {
    // 鬻爵废除装备栏：优先废除空栏；若只剩最后一栏且体力很低，避免触发图兴失去4点体力上限
    const opts = (((ctx as any).options as { action?: string }[] | undefined) ?? [])
        .map(o => String(o.action ?? '')).filter(a => a && a !== 'decline')
    if (opts.length === 0) return
    const equipMap = (self.equip ?? {}) as Record<string, any>
    const empties = opts.filter(s => !equipMap[s])
    if (opts.length === 1 && self.hp <= 4 && (self.abolishedSlots?.length ?? 0) >= 4) {
        payload.action = 'decline'
        return
    }
    if (empties.length > 0) {
        payload.action = empties[0]
        return
    }
    const worst = opts.map(s => ({ s, v: equipMap[s] ? keepValue(equipMap[s], self) : 0 }))
        .sort((a, b) => a.v - b.v)[0]
    if (worst) payload.action = worst.s
    return
}if (skillId === 'ruanji_yonghuai') {
    // 咏怀：从可选虚拟牌名里选收益最高的一张；群体牌优先能帮己方的，伤害/控制牌选敌方
    const opts = (((ctx as any).options as { action?: string }[] | undefined) ?? [])
        .map(o => String(o.action ?? '')).filter(a => a.startsWith('use:'))
    const names = opts.map(a => a.slice(4))
    const hasFoe = state.generals.some(g => g?.alive && g !== self && isEnemy(state, g, playerId))
    const allyHurt = state.generals.some(g => g?.alive && g !== self && !isEnemy(state, g, playerId) && g.hp < g.maxHp)
    const score = (n: string): number => {
        if (n === '无中生有') return 100
        if (n === '五谷丰登') return 92
        if (n === '桃') return self && self.hp < self.maxHp ? 95 : 15
        if (n === '酒') return 70
        if (n === '杀' || n === '火杀' || n === '雷杀') return hasFoe ? 88 : 10
        if (n === '南蛮入侵' || n === '万箭齐发') return hasFoe ? 90 : 10
        if (n === '过河拆桥' || n === '顺手牵羊') return hasFoe ? 82 : 10
        if (n === '决斗' || n === '火攻' || n === '借刀杀人') return hasFoe ? 78 : 10
        if (n === '桃园结义') return allyHurt ? 85 : 12
        if (n === '铁索连环') return hasFoe ? 55 : 10
        if (n === '无懈可击') return 20
        return hasFoe ? 50 : 10
    }
    const best = [...names].sort((a, b) => score(b) - score(a))[0]
    payload.action = best && score(best) > 15 ? `use:${best}` : 'decline'
    return
}if (skillId === 'zuoci_jie_yihun_choose') {
    // 役魂选花色：选手牌里最多的花色，便于当场使用/打出触发摸牌；并列优先红桃
    const suits = [CardSuit.HEART, CardSuit.DIAMOND, CardSuit.SPADE, CardSuit.CLUB]
    const count = (s: string) => (self?.hand ?? []).filter(c => c.suit === s).length
    const best = [...suits].sort((a, b) => count(b) - count(a))[0]
    if (best) payload.action = String(best)
    return
}
if (skillId === 'zuoci_jie_xinsheng') {
    // 新生：从三选一里挑本地 AI 评分最高的技能
    const ids = ((ctx as any).zuoci_jie_xinsheng_skillIds as string[] | undefined) ?? []
    const best = [...ids].sort((a, b) => skillScoreOf(b) - skillScoreOf(a))[0]
    if (best) payload.action = best
    return
}        if (skillId === 'chengui_yingtu') {
            // 营图：从相邻敌人偷牌再交牌是净收益；若获牌者是队友则偷队友牌通常亏，放弃
            const ytGainer = state.generals[Number(ctx.chengui_yingtu_gainerIndex ?? -1)]
            const ytRecipient = state.generals[Number(ctx.chengui_yingtu_recipientIndex ?? -1)]
            if (ytGainer?.alive && ytRecipient?.alive && isEnemy(state, ytGainer, playerId)) payload.action = 'confirm'
            return
        }        if (skillId === 'hetaihou_zhendu') {
            // 鸩毒：对自己是纯视为【酒】不受伤，可发动；对敌人只在能直接斩杀（1 血）时发动，
            // 给满血/健康敌人喂酒会令其本回合【杀】伤害+1反打，不发动。
            const zdTarget = state.generals[Number(ctx.hetaihou_zhendu_targetIndex ?? -1)]
            if (zdTarget?.alive && self.hand.length > 0
                && (zdTarget === self || (isEnemy(state, zdTarget, playerId) && zdTarget.hp <= 1))) {
                payload.action = 'confirm'
            }
            return
        }        if (skillId === 'huangquan_mou_qiaodui') {
            // 巧对：无效敌方来袭牌或令自己牌额外结算一次，交牌后推诚会等量回流，有手牌可交即发动
            if (self?.alive && self.hand.length > 0) payload.action = 'confirm'
            return
        }        if (skillId === 'dongzhao_miaolue') {
            // 妙略②：缺牌/低血优先摸2保防御；手牌充裕时定向拿能续迎驾的同名锦囊，或拆敌方关键装备
            const mlOpts = (((ctx.options as { action?: string }[] | undefined) ?? []).map(o => String(o.action ?? '')))
            const mlPool = [...state.deck, ...state.discard]
            const mlHas = (name: string) => mlPool.some(c => c.name === name)
            const mlUsed = (name: string) => Number((self.dongzhaoTrickUses ?? {})[name] ?? 0) > 0
            const mlEnemyThreat = state.generals.some(g => g.alive && isEnemy(state, g, playerId)
                && (Object.values(g.equip ?? {}).some(Boolean) || (g.judgeZone?.length ?? 0) > 0))
            let mlPick = 'draw2'
            if (self.hand.length >= 4 && self.hp >= 2) {
                for (const name of ['draw_two', 'negate', 'dismantle']) {
                    if (mlOpts.includes(name) && mlHas(name) && mlUsed(name)) { mlPick = name; break }
                }
                if (mlPick === 'draw2' && mlEnemyThreat && mlOpts.includes('dismantle') && mlHas('dismantle')) mlPick = 'dismantle'
                if (mlPick === 'draw2' && self.hand.length >= 5 && mlOpts.includes('draw_two') && mlHas('draw_two')) mlPick = 'draw_two'
            }
            payload.action = mlPick
            return
        }        if (skillId === 'huangzu_xiaojun') {
            // 骁隽：只对敌方唯一目标发动，弃其一半手牌；自己手牌的一半作为可能代价，
            // 手牌少（m=0）或敌方手牌不比自己少时更值得，己方目标不弃
            const hxTarget = state.generals[Number(ctx.huangzu_xiaojun_targetIndex ?? -1)]
            if (self?.alive && hxTarget?.alive && isEnemy(state, hxTarget, playerId)
                && Math.floor(hxTarget.hand.length / 2) > 0) {
                const hxUsedId = String(ctx.huangzu_xiaojun_cardId ?? '')
                const hxSelfHand = self.hand.filter(c => c.id !== hxUsedId).length
                const hxM = Math.floor(hxSelfHand / 2)
                if (hxM === 0 || hxTarget.hand.length >= hxSelfHand || hxM <= 1) payload.action = 'confirm'
            }
            return
        }        if (skillId === 'zhugeliang_sp_bingqu') {
            // 并驱（SP诸葛亮）：手牌至少 2 张才值得双方各用半数手牌转化
            if (self.hand.length >= 2 && state.generals.some(g => g.alive && g !== self)) payload.action = 'confirm'
            return
        }
        if (skillId === 'zhugeliang_sp_fanxin') {
            // 燔心：给敌人挂狂暴/无谋并回收暴怒摸牌，有可选目标即发动
            const fxCands = (ctx.zhugeliang_sp_fanxin_candidates as number[] | undefined) ?? state.generals.map((g, i) => ({ g, i })).filter(x => x.g.alive && x.g !== self).map(x => x.i)
            if (fxCands.length > 0) payload.action = 'confirm'
            return
        }
        if (skillId === 'zhugeliang_sp_fanxin_take') {
            // 燔心：移去目标至多 5 枚暴怒并摸等量牌，纯收益
            const fxV = state.generals[Number(ctx.zhugeliang_sp_fanxin_victimIndex ?? -1)]
            if (fxV?.alive && (fxV.fanxinBaoNu ?? 0) > 0) payload.action = 'confirm'
            return
        }// 伺攻（霍峻）：造成伤害后翻倍【竭御】或【伺攻】的描述数值；竭御 0.5→1.0 直接多出一次整次转化最赚，
    // 优先选竭御，否则翻倍伺攻，都不划算才放弃
    if (skillId === 'huojun_sigong_double') {
        if (!self?.alive) return
        const opts = ((ctx.options as { action?: string }[] | undefined) ?? []).map(o => String(o.action ?? ''))
        if (opts.includes('jieyu')) payload.action = 'jieyu'
        else if (opts.includes('sigong')) payload.action = 'sigong'
        return
    }    // 雄进（星董卓）：自己出牌阶段开始摸X张，代价是弃牌阶段弃光所有非基本牌。
    // 手里基本没有非基本牌（<=1）时纯赚；已损失体力>=2（X>=2）时收益够大也发动；x=1且握着多张非基本牌会亏牌不发动。
    if (skillId === 'dongzhuo_xing_xiongjin_self') {
        if (!self?.alive) return
        const x = Math.min(3, Math.max(1, self.maxHp - self.hp))
        const nonBasic = self.hand.filter(c => c.category !== CardCategory.BASIC).length
        if (nonBasic <= 1 || x >= 2) payload.action = 'confirm'
        return
    }
    // 雄进（星董卓）：对敌方发动逼其在弃牌阶段弃光基本牌（拆掉闪桃杀防御）；
    // 敌方当前没有基本牌可弃则只是白送摸牌，不发动；对队友使用会拆掉队友基本牌防御，也不发动。
    if (skillId === 'dongzhuo_xing_xiongjin_other') {
        if (!self?.alive) return
        const tgt = state.generals[(ctx.dongzhuo_xing_xiongjin_drawTargetIndex as number) ?? -1]
        if (!tgt?.alive || !isEnemy(state, tgt, playerId)) return
        if (tgt.hand.some(c => c.category === CardCategory.BASIC)) payload.action = 'confirm'
        return
    }    // 昊宠（SP秦朗）：手牌超过上限时弃至上限并抬上限（弃废牌+上限+1），不足上限时摸至上限并降上限
    //（摸牌至多五张，补回合外防御）；正好等于上限时两项都不赚，放弃
    if (skillId === 'qinlang_sp_haochong') {
        if (!self?.alive) return
        const opts = ((ctx.options as { action?: string; disabled?: boolean }[] | undefined) ?? [])
            .filter(o => !o.disabled)
            .map(o => String(o.action ?? ''))
        const limit = getHandLimit(self, state.generals)
        if (self.hand.length > limit && opts.includes('discard')) payload.action = 'discard'
        else if (self.hand.length < limit && opts.includes('draw')) payload.action = 'draw'
        return
    }    // 举策（谋骆统）：额外目标优先选敌方；候选里没有敌方（只能补队友，其下回合首牌会反弹到自己）时放弃
    if (skillId === 'luotong_mou_juce') {
        if (!self?.alive) return
        const juse = ctx.luotong_mou_juce_use as { candidates?: number[] } | undefined
        const cands = (juse?.candidates ?? []).filter(i => !!state.generals[i]?.alive)
        if (cands.some(i => isEnemy(state, state.generals[i], playerId))) payload.action = 'confirm'
        return
    }
    // 抗明（谋骆统）：被指定后先摸一张；敌方残血且手里有反打牌时选展示反打收人头，
    // 否则选摸两张保命（代价是本技能失效到回合开始/结束）
    if (skillId === 'luotong_mou_kangming') {
        if (!self?.alive) return
        const opts = ((ctx as any).options as Array<{ action?: string }> | undefined) ?? []
        const canShow = opts.some((o) => o.action === 'show')
        const kmUse = ctx.luotong_mou_kangming_use as { userIndex?: number } | undefined
        const attacker = kmUse?.userIndex !== undefined ? state.generals[kmUse.userIndex] : undefined
        if (canShow && attacker?.alive && isEnemy(state, attacker, playerId) && attacker.hp <= 2) {
            payload.action = 'show'
        } else if (opts.some((o) => o.action === 'draw2')) {
            payload.action = 'draw2'
        } else if (canShow) payload.action = 'show'
        return
    }
    // 邀作：被询问的其他角色——队友就交牌，敌方不交
    if (skillId === 'chenlin_mou_yaozuo') {
        const yzOwner = state.generals[(ctx.chenlin_mou_yaozuo_ownerIndex as number | undefined) ?? -1]
        const hasCard = !!self && (self.hand.length > 0 || Object.values(self.equip ?? {}).some(Boolean))
        if (self?.alive && yzOwner?.alive && !isEnemy(state, yzOwner, playerId) && hasCard) payload.action = 'confirm'
        return
    }

    // 问卦（徐氏）：己方角色（含徐氏本人）有牌就交给徐氏；敌方角色不给。
    if (skillId === 'xushi_wengua') {
        if (!self?.alive) return
        const wgHolder = state.generals[(ctx.xushi_holder_index as number) ?? -1]
        const wgHasCard = self.hand.length > 0 || Object.values(self.equip ?? {}).some(Boolean)
        if (wgHolder?.alive && !isEnemy(state, wgHolder, playerId) && wgHasCard) payload.action = 'confirm'
        return
    }
    // 问卦置顶/置底：默认置底，避免把牌立刻送回牌堆顶给下一手摸走。
    if (skillId === 'xushi_wengua_place') {
        if (self?.alive) payload.action = 'bottom'
        return
    }
    // 伏诛（徐氏）：对敌方男性角色结束阶段依次用牌堆中的【杀】，纯收益。
    if (skillId === 'xushi_fuzhu') {
        if (!self?.alive) return
        const fzTarget = state.generals[(ctx.xushi_fuzhu_target as number) ?? -1]
        if (fzTarget?.alive && isEnemy(state, fzTarget, playerId)) payload.action = 'confirm'
        return
    }
    // 惩凶（张布）：有牌数不小于 X 的其他角色就发动。
    if (skillId === 'zhangbu_chengxiong') {
        if (!self?.alive) return
        const cxX = Number(ctx.zhangbu_chengxiong_x ?? 1)
        const cxHasTarget = state.generals.some((g) => g.alive && g !== self
            && g.hand.length + Object.values(g.equip ?? {}).filter(Boolean).length >= cxX)
        if (cxHasTarget) payload.action = 'confirm'
        return
    }
    if (skillId === 'zhangbu_chengxiong_discard') {
        if (!self?.alive) return
        const cxTarget = state.generals[(ctx.zhangbu_chengxiong_target as number) ?? -1]
        if (cxTarget?.alive && (cxTarget.hand.length > 0 || Object.values(cxTarget.equip ?? {}).some(Boolean))) {
            payload.action = 'confirm'
        }
        return
    }
    // 妄专（张布）：伤害来源/受伤角色为张布时摸一张并令当前回合角色本回合非锁定技失效；
    // 当前回合角色是己方且不是张布时会误伤队友，放弃。
    if (skillId === 'zhangbu_wangzhuan') {
        if (!self?.alive) return
        const wzCurrent = state.generals[state.activeGeneralIndex]
        if (!wzCurrent || wzCurrent === self || isEnemy(state, wzCurrent, playerId)) payload.action = 'confirm'
        return
    }
    // 奉贽（SP朱治）：对敌人优先令其弃两张牌（不足两张则交一张牌）；对己方只让其交一张牌。
    if (skillId === 'zhuzhi_sp_fengzhi') {
        if (!self?.alive) return
        const ejOpts = (ctx.options as { action: string }[] | undefined) ?? []
        const ejTarget = state.generals[(ctx.zhuzhi_sp_fengzhi_target as number) ?? -1]
        const ejEnemy = !!ejTarget?.alive && isEnemy(state, ejTarget, playerId)
        if (ejEnemy && ejOpts.some((o) => o.action === 'discard')) payload.action = 'discard'
        else if (ejOpts.some((o) => o.action === 'take')) payload.action = 'take'
        else if (ejOpts.length > 0) payload.action = ejOpts[0].action
        return
    }

    // 抑挫（仓慈）：对敌人获得其一张牌（2 牌差）；对己方不发动。
    if (skillId === 'cangci_yicuo') {
        if (!self?.alive) return
        const ycOpts = ((ctx.options as { action: string }[] | undefined) ?? []).map(o => o.action)
        const ycTarget = state.generals[(ctx.cangci_yicuo_target as number) ?? -1]
        if (ycTarget?.alive && isEnemy(state, ycTarget, playerId)) {
            if (ycOpts.includes('take')) payload.action = 'take'
            else if (ycOpts.includes('discard')) payload.action = 'discard'
        }
        return
    }
    // 清约（仓慈）：能发动时已满足弃 2 条件，防止伤害一律发动。
    if (skillId === 'cangci_qingyue') {
        if (self?.alive) payload.action = 'confirm'
        return
    }
    // 抑盈（董和）：对敌人挂用牌税，对己方将手牌调整至体力上限。
    if (skillId === 'donghe_yiying') {
        if (!self?.alive) return
        const yyOpts = ((ctx.options as { action: string }[] | undefined) ?? []).map(o => o.action)
        const yyTarget = state.generals[(ctx.donghe_yiying_target as number) ?? -1]
        if (yyTarget?.alive && isEnemy(state, yyTarget, playerId)) {
            payload.action = yyOpts.includes('tax') ? 'tax' : (yyOpts[0] ?? 'adjust')
        } else {
            payload.action = yyOpts.includes('adjust') ? 'adjust' : (yyOpts[0] ?? 'tax')
        }
        return
    }
    // 抚恤（董和）：回合结束角色为己方（含自己）就发动；给牌阶段默认给己方，敌方不给。
    if (skillId === 'donghe_fuxu') {
        if (!self?.alive) return
        const fxTarget = state.generals[(ctx.donghe_fuxu_target as number) ?? -1]
        const fxStage = String(ctx.donghe_fuxu_stage ?? 'ask')
        const fxAlly = !!fxTarget?.alive && !isEnemy(state, fxTarget, playerId)
        if (fxStage === 'give') {
            const fxHasCard = self.hand.length > 0 || Object.values(self.equip ?? {}).some(Boolean)
            if (fxAlly && fxTarget !== self && fxHasCard) payload.action = 'confirm'
            return
        }
        if (fxAlly) payload.action = 'confirm'
        return
    }

    // 佛宗（笮融）：其他角色选择获得笮融一张牌并令其回血（队友），或令其失去体力（敌人）
    if (skillId === 'zerong_fozong_choose') {
        const zfOwner = state.generals[Number(ctx.zerong_fozong_owner ?? -1)]
        if (zfOwner?.alive) {
            const zfAlly = !isEnemy(state, zfOwner, playerId)
            const zfOpts = ((ctx.options as { action: string }[] | undefined) ?? []).map((o) => o.action)
            if (zfAlly && zfOpts.includes('gain')) payload.action = 'gain'
            else if (!zfAlly && zfOpts.includes('loseHp')) payload.action = 'loseHp'
            else if (zfOpts.includes('gain')) payload.action = 'gain'
            else if (zfOpts.includes('loseHp')) payload.action = 'loseHp'
        }
        return
    }
    // 绮胄（势贺齐）：标记“应机”牌并累积后续摸牌，有目标就发动
    if (skillId === 'heqi_shi_qizhou') {
        if (self?.alive) payload.action = 'confirm'
        return
    }
    // 督佐（势程普）：不因此技能获得牌后可令一名角色获得火【杀】，一律发动
    if (skillId === 'chengpu_shi_duzuo') {
        if (self?.alive) payload.action = 'confirm'
        return
    }
    // 蔽扦（势程普）：保队友优先；敌方高牌量屯牌时才扒牌，否则保留伤害或自己不弃
    if (skillId === 'chengpu_shi_biqian') {
        if (!self?.alive) return
        const bqOpts = ((ctx.options as { action: string }[] | undefined) ?? []).map(o => o.action)
        const bqTarget = state.generals[(ctx.chengpu_shi_biqian_target as number) ?? -1]
        const bqAmount = Number(ctx.chengpu_shi_biqian_amount ?? 1)
        const bqTargetEnemy = !!bqTarget?.alive && isEnemy(state, bqTarget, playerId)
        const bqTargetAlly = !!bqTarget?.alive && !bqTargetEnemy
        const canSelf = bqOpts.includes('self') && self.hand.length > self.hp
        const canTarget = bqOpts.includes('target') && !!bqTarget?.alive && bqTarget.hand.length > bqTarget.hp
        if (bqTargetAlly) {
            // 队友/自己受伤：优先减伤；自己手牌更富余时替队友弃牌，保住队友的防御牌
            if (canSelf && (!canTarget || self.hand.length - self.hp >= bqTarget.hand.length - bqTarget.hp)) {
                payload.action = 'self'
            } else if (canTarget) {
                payload.action = 'target'
            } else if (bqOpts.includes('confirm')) {
                payload.action = 'confirm'
            }
            return
        }
        if (bqTargetEnemy) {
            // 敌人受伤：仅在敌方手牌明显溢出且伤害不危及击杀时，用1点伤害换扒掉多张牌
            const targetExcess = canTarget ? bqTarget.hand.length - bqTarget.hp : 0
            if (canTarget && targetExcess >= 2 && bqAmount < bqTarget.hp) payload.action = 'target'
            else if (bqOpts.includes('decline')) payload.action = 'decline'
            return
        }
        if (canSelf) payload.action = 'self'
        else if (canTarget) payload.action = 'target'
        else if (bqOpts.includes('confirm')) payload.action = 'confirm'
        return
    }

    // 催进（乐就）：弃一张牌令【杀】/【决斗】伤害+1。队友用牌时优先用非防御牌跟加伤；
    // 只有防御牌时不轻易交；敌方用牌时仅在打自己且手里有闪、能用废牌换「被闪抵消」补偿时发动
    if (skillId === 'lejiu_cuijin' && self?.alive) {
        const ljOwnerIdx = Number(ctx.lejiu_cuijin_ownerIndex ?? targetIndex)
        const ljUserIdx = Number(ctx.lejiu_cuijin_userIndex ?? -1)
        const ljUser = state.generals[ljUserIdx]
        const ljCardId = String(ctx.lejiu_cuijin_cardId ?? '')
        const ljPool = [...self.hand, ...Object.values(self.equip ?? {}).filter((c): c is Card => !!c)]
            .filter(c => !(ljOwnerIdx === ljUserIdx && c.id === ljCardId))
        const ljNonDef = ljPool.filter(c => !isPeach(c) && !isDodge(c) && c.name !== TrickCardName.NEGATE)
        if (ljPool.length > 0 && ljUser?.alive) {
            if (!isEnemy(state, ljUser, playerId)) {
                const ljTargets = (ctx.lejiu_cuijin_targetIndices as number[] | undefined) ?? []
                const ljLethal = ljTargets.some(i => {
                    const t = state.generals[i]
                    return t?.alive && isEnemy(state, t, playerId) && t.hp <= 1
                })
                if (ljNonDef.length > 0 || (ljLethal && ljPool.length >= 2)) payload.action = 'confirm'
            } else {
                const ljSelfIdx = state.generals.indexOf(self)
                const ljTargets = (ctx.lejiu_cuijin_targetIndices as number[] | undefined) ?? []
                const ljHitsSelf = ljTargets.includes(ljSelfIdx)
                const ljCanDodge = self.hand.some(c => isDodge(c))
                if (ljHitsSelf && ljCanDodge && ljNonDef.length > 0) payload.action = 'confirm'
            }
        }
        return
    }

    // 赋绘（徐妏）：先定牌类别再定牌名；两个选项都只看引擎 ctx.options（已按剩余牌名过滤）。
    if (skillId === 'xuwen_fuhui_category') {
        const catOpts = ((ctx.options as { action: string }[] | undefined) ?? [])
        const catPick = catOpts.find(o => o.action === 'trick') ?? catOpts[0]
        if (catPick) payload.action = catPick.action
        return
    }
    if (skillId === 'xuwen_fuhui_name' && self?.alive) {
        const nameOpts = ((ctx.options as { action: string }[] | undefined) ?? []).map(o => o.action)
        const hasFoeInRange = state.generals.some(g => g.alive && g !== self
            && isEnemy(state, g, playerId) && getAttackRange(self, g, state.generals).inRange)
        const namePick = (self.hp < self.maxHp ? nameOpts.find(a => a === 'peach') : undefined)
            ?? (hasFoeInRange ? nameOpts.find(a => a === 'attack') : undefined)
            ?? nameOpts.find(a => a === 'dismantle' || a === 'duel' || a === 'steal' || a === 'fire_attack')
            ?? nameOpts.find(a => a === 'draw_two' || a === 'peach_garden' || a === 'barbarians' || a === 'arrows' || a === 'iron_chain')
            ?? nameOpts[0]
        if (namePick) payload.action = namePick
        return
    }
    if (skillId === 'xuwen_fuhui_draw') {
        payload.action = 'confirm'
        return
    }

    // 指誓（吉平）：回合结束时纯收益（摸牌并获得“指”/摸剩余次数张牌），永远发动
    if (skillId === 'jiping_zhishi') {
        if (self?.alive) payload.action = 'confirm'
        return
    }
    // 吉占（王荣）：摸牌阶段改为翻牌累加点数；替代正常摸 2 张，通常值得发动
    if (skillId === 'wangrong_jizhan_draw') {
        if (self?.alive) payload.action = 'confirm'
        return
    }
    // 吉占续翻：点数和 ≤ 16 时继续（再翻一张爆 21 的风险低），否则见好就收
    if (skillId === 'wangrong_jizhan_choice') {
        if (self?.alive) {
            const zs = self.wangrongJizhanSum ?? 0
            payload.action = zs <= 16 ? 'continue' : 'stop'
        }
        return
    }
    // 吉占点数和 = 21：对敌人造成 1 点伤害是纯收益
    if (skillId === 'wangrong_jizhan_damage') {
        if (self?.alive) payload.action = 'confirm'
        return
    }
    // 分敌（闪朱儁）：只对敌人展示并封其手牌；队友目标不展示其防御牌
    if (skillId === 'zhujun_shan_fendi') {
        const fjTarget = state.generals[Number(ctx.zhujun_shan_fendi_targetIndex ?? -1)]
        if (self?.alive && fjTarget?.alive && isEnemy(state, fjTarget, playerId)
            && fjTarget.hand.length > 0) payload.action = 'confirm'
        return
    }
// 传舆（胡烈）：给出容易用出去的牌；无可用牌或没有队友时不发动，避免把牌断在敌人手里
    if (skillId === 'hulie_chuanyu_start') {
        if (!self?.alive || self.hand.length === 0) return
        const hlUsable = self.hand.some((c) => isSlash(c)
            || (c.category === CardCategory.TRICK && c.name !== TrickCardName.NEGATE
                && c.trickType === TrickType.INSTANT))
        const hlAlly = state.generals.some((g) => g.alive && g !== self && g.faction === self.faction)
        if (hlUsable && hlAlly) payload.action = 'confirm'
        return
    }
    if (skillId === 'hulie_chuanyu_move') {
        if (!self?.alive) return
        if (state.generals.some((g) => g.alive && g !== self && g.faction === self.faction)) payload.action = 'confirm'
        return
    }
    if (skillId === 'hulie_chuanyu_end') {
        const hlRecipients = (ctx.hulie_chuanyu_recipients as number[]) ?? []
        const hlFoe = state.generals.some((g) => g.alive && self && g.faction !== self.faction)
        if (self?.alive && hlRecipients.length > 0 && hlFoe) payload.action = 'confirm'
        return
    }
    // 倚投（胡烈）：只把手牌交给己方核心/菜刀，不交给敌人；自己 1 血且对方无爆发时不裸奔
    if (skillId === 'hulie_yitou') {
        const hlActive = state.generals[state.activeGeneralIndex ?? -1]
        const hlBurst = !!hlActive && hlActive.hand.some((c) => isSlash(c)
            || c.name === TrickCardName.DUEL || c.name === TrickCardName.FIRE_ATTACK)
        if (self?.alive && self.hand.length > 0 && hlActive?.alive && hlActive !== self
            && hlActive.faction === self.faction && (self.hp >= 2 || hlBurst)) {
            payload.action = 'confirm'
        }
        return
    }
// 助势（SP曹髦/曹髦）：回复体力的魏将决定是否让主公摸牌——只给己方主公发动，不资敌
    if (skillId === 'caomao_zhushi') {
        const zsLord = state.generals[Number(ctx.caomao_zhushi_lord_index ?? -1)]
        const zsTarget = state.generals[Number(ctx.caomao_zhushi_target_index ?? targetIndex)]
        if (zsLord?.alive && zsTarget && zsLord.faction === zsTarget.faction) payload.action = 'confirm'
        return
    }
    // 兴衰（界曹叡）：濒死时发动；其他魏势力角色只给己方主公/队友付血，不资敌
    if (skillId === 'caorui_xingshuai') {
        const xsStage = String(ctx.caorui_xingshuai_stage ?? 'activate')
        if (xsStage === 'due') {
            payload.action = 'confirm'
            return
        }
        if (!self?.alive) return
        if (xsStage === 'payer') {
            const xsOwner = state.generals[Number(ctx.caorui_xingshuai_owner_index ?? -1)]
            if (xsOwner?.alive && !isEnemy(state, xsOwner, playerId)) payload.action = 'pay'
            return
        }
        const xsWei = (ctx.caorui_xingshuai_wei as number[] | undefined) ?? []
        const xsHelpful = xsWei.some((i) => {
            const g = state.generals[i]
            return !!g?.alive && !isEnemy(state, g, playerId)
        })
        if (xsHelpful) payload.action = 'confirm'
        return
    }
    // 勤王（界刘谌）：其他蜀势力角色只给己方主公打【杀】；目标/决斗对手须为敌人
    if (skillId === 'liuchen_qinwang') {
        const qwOwner = state.generals[Number(ctx.liuchen_qinwang_owner_index ?? -1)]
        if (!self?.alive || !qwOwner?.alive || isEnemy(state, qwOwner, playerId)
            || !self.hand.some((c) => isSlash(c))) return
        const qwStage = String(ctx.liuchen_qinwang_stage ?? 'use')
        if (qwStage === 'use') {
            const qwTarget = state.generals[Number(ctx.liuchen_qinwang_target_index ?? -1)]
            if (qwTarget?.alive && isEnemy(state, qwTarget, playerId)) payload.action = 'play'
            return
        }
        if (qwStage === 'duel') {
            const qwOpp = state.generals[Number(ctx.liuchen_qinwang_opponent_index ?? -1)]
            if (qwOpp?.alive && isEnemy(state, qwOpp, playerId)) payload.action = 'play'
        }
        return
    }
    // 黄天（界张角）：其他群势力角色把【闪电】/【闪】交给己方主公；优先给价值最低的一张
    if (skillId === 'zhangjiao_jie_huangtian') {
        const htLord = state.generals[Number(ctx.zhangjiao_jie_huangtian_lord_index ?? -1)]
        if (!self?.alive || !htLord?.alive || isEnemy(state, htLord, playerId)) return
        const htOptions = ((ctx.options as { action: string }[] | undefined) ?? [])
            .map((o) => o.action)
            .filter((a) => a.startsWith('card:'))
        let htBest: string | undefined
        let htBestValue = Number.POSITIVE_INFINITY
        for (const act of htOptions) {
            const card = self.hand.find((c) => c.id === act.slice('card:'.length))
            if (!card) continue
            const value = keepValue(card)
            if (value < htBestValue) {
                htBestValue = value
                htBest = act
            }
        }
        if (htBest) payload.action = htBest
        return
    }
    // 暴虐（界董卓）：己方主公受伤时进行判定，♠️ 回复 1 点体力；不为满血或敌方主公白判
    if (skillId === 'dongzhuo_baonue') {
        const bnLord = state.generals[Number(ctx.dongzhuo_baonue_lord_index ?? -1)]
        if (self?.alive && bnLord?.alive && !isEnemy(state, bnLord, playerId)
            && bnLord.hp < bnLord.maxHp) {
            payload.action = 'confirm'
        }
        return
    }
    // 危坠（曹芳）：敌方曹芳可拆牌；己方曹芳只在能拆掉其判定区延时锦囊时发动
    if (skillId === 'caofang_weizhui') {
        const wzHost = state.generals[Number(ctx.caofang_weizhui_host_index ?? -1)]
        if (!self?.alive || !wzHost?.alive || wzHost === self || kingdomOf(self) !== 'wei') return
        const wzBlack = self.hand.filter((c) => c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB)
        if (wzBlack.length === 0) return
        const wzHostHasCard = wzHost.hand.length > 0
            || Object.values(wzHost.equip).some(Boolean)
            || wzHost.judgeZone.length > 0
        if (!wzHostHasCard) return
        if (!isEnemy(state, wzHost, playerId)) {
            const harmfulJudge = wzHost.judgeZone.some((c) =>
                c.name === TrickCardName.OVERINDULGENCE
                || c.name === TrickCardName.SUPPLY_SHORTAGE
                || c.name === TrickCardName.LIGHTNING)
            if (harmfulJudge) payload.action = 'confirm'
            return
        }
        const wzSafeCard = wzBlack.some((c) =>
            !isPeach(c) && !isDodge(c) && c.name !== TrickCardName.NEGATE)
        if (wzSafeCard) payload.action = 'confirm'
        return
    }
// 丰姿（王荣）：弃一张同类牌换额外结算——优先用在收益最高的杀、AOE、无中、双顺拆；
// 闪/无懈不可作为对象；只有关键防御牌可弃时不为低收益牌浪费，斩杀杀可破例。
    if (skillId === 'wangrong_fengzi') {
        if (!self?.alive) return
        const fzUse = state.pendingWangrongFengziUse
        if (!fzUse) return
        const fzCard = [...self.hand, ...equippedCards(self)].find((c) => c.id === fzUse.cardId)
        const fzCat = fzUse.category ?? fzCard?.category
        if (!fzCard || !fzCat) return
        const fzCands = self.hand.filter((c) => c.id !== fzUse.cardId && c.category === fzCat
            && (fzCat !== CardCategory.TRICK || c.trickType === TrickType.INSTANT))
        if (fzCands.length === 0) return
        const fzSafe = fzCands.filter((c) => !isPeach(c) && !isDodge(c)
            && c.name !== TrickCardName.NEGATE)
        const fzTargets = (fzUse.baseTargets ?? []).map((i) => state.generals[i]).filter((g) => !!g?.alive)
        const fzLethal = fzTargets.some((g) => g.hp <= 1)
        let fzScore = 25
        if (isSlash(fzCard)) fzScore = 76 + (fzLethal ? 26 : 0)
        else if (fzCard.name === TrickCardName.BARBARIANS || fzCard.name === TrickCardName.ARROWS) fzScore = 80
        else if (fzCard.name === TrickCardName.DRAW_TWO) fzScore = 72
        else if (fzCard.name === TrickCardName.STEAL || fzCard.name === TrickCardName.DISMANTLE) {
            const fzArea = fzTargets.reduce((sum, g) => sum + g.hand.length + equippedCards(g).length, 0)
            fzScore = fzArea >= 2 ? 66 : 50
        } else if (fzCard.name === TrickCardName.DUEL || fzCard.name === TrickCardName.FIRE_ATTACK) fzScore = 64
        else if (isPeach(fzCard)) fzScore = self.hp < self.maxHp ? 44 + (self.hp <= 1 ? 18 : 0) : 10
        else if (fzCard.name === BasicCardName.WINE) fzScore = 15
        else if (fzCat === CardCategory.TRICK) fzScore = 45
        const fzCanPay = fzSafe.length > 0 || (fzLethal && isSlash(fzCard) && self.hand.length > 2)
        if (fzScore >= 44 && fzCanPay) payload.action = 'confirm'
        return
    }
    // 赋颂（王荣）：死亡时只把技能传给体力上限更大的己方队友；没有队友候选就放弃，不资敌
    if (skillId === 'wangrong_fusong') {
        const fsAlly = state.generals.some((g) => g.alive && g !== self
            && g.maxHp > (self?.maxHp ?? 0) && !isEnemy(state, g, playerId))
        if (self?.alive === false && fsAlly) payload.action = 'confirm'
        return
    }
    if (skillId === 'wangrong_fusong_choice') {
        if (!self?.alive) return
        const wrBurst = self.hand.filter((c) => isSlash(c) || c.name === TrickCardName.DUEL
            || c.name === TrickCardName.FIRE_ATTACK || c.name === TrickCardName.BARBARIANS
            || c.name === TrickCardName.ARROWS).length + (self.equip.weapon ? 1 : 0)
        payload.action = wrBurst >= 2 ? 'fengzi' : 'jizhan'
        return
    }
    // 屯储（李丰）：有非防御牌可存粮才发动；只有防御牌时手牌溢出才存多余牌，保留桃闪
    if (skillId === 'lifeng_tunchu') {
        if (!self?.alive || self.hand.length === 0) return
        const lfStorable = self.hand.some((c) => !isPeach(c) && !isDodge(c)
            && c.name !== TrickCardName.NEGATE)
        const lfExcess = self.hand.length - getHandLimit(self, state.generals)
        if (lfStorable || (lfExcess > 0 && self.hand.length > 1)) payload.action = 'confirm'
        return
    }
    // 输粮①（李丰）：摸牌阶段把摸牌改为获得粮——只补给己方且数量不少于正常摸 2 张
    if (skillId === 'lifeng_shuliang_draw') {
        const lfDrawTarget = state.generals[Number(ctx.lifeng_shuliang_drawTarget ?? -1)]
        const lfGain = Math.min(self?.hp ?? 0, 5, self?.liangCards?.length ?? 0)
        if (lfDrawTarget?.alive && !isEnemy(state, lfDrawTarget, playerId) && lfGain >= 2) {
            payload.action = 'confirm'
        }
        return
    }
    // 输粮②（李丰）：结束阶段低手牌目标补两张——只补给己方，不资敌
    if (skillId === 'lifeng_shuliang') {
        const lfEndTarget = state.generals[Number(ctx.lifeng_shuliang_targetIndex ?? -1)]
        if (lfEndTarget?.alive && !isEnemy(state, lfEndTarget, playerId)
            && (self?.liangCards?.length ?? 0) > 0) {
            payload.action = 'confirm'
        }
        return
    }
    // 秘备（王凌）：对方选择收回/换“密”——手里有牌就收回重扣（避免被对方按明牌压点）
    if (skillId === 'wangling_mibei_target_choice' || skillId === 'wangling_mibei_owner_choice') {
        if (!self?.alive) return
        const opts = ((ctx.options as { action: string }[] | undefined) ?? []).map(o => o.action)
        payload.action = self.hand.length > 0 && opts.includes('reclaim') ? 'reclaim' : 'replace'
        return
    }
    // 才鉴（辛宪英）：按候选顺序逐次猜（错了引擎会再问下一轮），保证最终猜中
    if (skillId === 'xinxianying_caijian_owner_guess') {
        const opts = ((ctx.options as { action: string }[] | undefined) ?? []).map(o => o.action)
        if (opts.length > 0) {
            const t = Number(ctx.xinxianying_caijian_try ?? 0)
            payload.action = opts[t % opts.length]
        }
        return
    }
    // 诫节（辛宪英）：给敌人选“造成伤害后弃牌”（压其爆发），给自己/队友选“受伤后摸牌”
    if (skillId === 'xinxianying_jieji_mode') {
        if (!self?.alive) return
        const jjTarget = state.generals[Number((ctx as any).xinxianying_jieji_target ?? -1)]
        payload.action = jjTarget?.alive && isEnemy(state, jjTarget, playerId) ? 'deal' : 'take'
        return
    }

    // 称象（SP曹冲）：摸一张已经到手（不可拒绝），要不要再弃牌换「取消目标」。
    // 只在能凑出算式、且代价不超过两张小牌时才弃；算式与具体牌一起提交。
    if (skillId === 'caochong_shu_chengxiang') {
        const cxValue = Number(ctx.caochong_shu_chengxiang_value ?? 0)
        const cxPlan = cxValue > 0 && self?.alive ? chengxiangAiPlan(self, cxValue) : null
        if (!cxPlan) return
        if (cxPlan.cardIds.length > 2) return
        payload.action = 'calc'
        payload.expr = cxPlan.expr
        payload.cardIds = cxPlan.cardIds
        return
    }

    // 刚烈（夏侯惇 标/界）：受到伤害后的判定反击——不耗牌、不耗血，判定不为红桃就让来源
    // 「弃两张牌或受 1 点伤害」。发动永远不亏，落进默认 decline 就是白放一次伤害：
    // 100 局探针里 178 次询问放弃 38 次（21.3%），没有一条能给出代价解释。
    // 例外：标刚烈逼的是「伤害来源」，来源可能是被【万箭齐发】波及的队友——逼队友弃牌
    // 等于自损，按来源阵营分流（`_skill-confirm-policy` 的「伤害来源是队友，不逼队友弃牌」）。
    // 界刚烈的判定对象是自己选的（ctx 里没有来源），照旧永远发动。
    if (skillId === 'xiahoudun_ganglie' || skillId === 'xiahoudun_jing_ganglie') {
        if (!self?.alive) return
        if (skillId === 'xiahoudun_ganglie') {
            const glAttacker = state.generals[Number(ctx.attackerGeneralIndex ?? -1)]
            if (glAttacker?.alive && !isEnemy(state, glAttacker, playerId)) return
        }
        payload.action = 'confirm'
        return
    }

    // 殷鉴（界程普）：有 ≥2 张牌不因使用或打出一次进弃牌堆，摸一张是纯收益，永远发动
    if (skillId === 'chengpu_jie_yinjian') {
        if (self?.alive) payload.action = 'accept'
        return
    }

    // 自守（刘表）：摸牌堆里同花色点数的牌一次全拿，代价是本回合不能对其他角色用牌。
    // n≥2 稳赚；n=1 只在手里已没牌可打时才换。
    if (skillId === 'liubiao_zishou') {
        if (!self?.alive) return
        const zsSuit = ctx.liubiao_zishou_suit as CardSuit | undefined
        const zsValue = Number(ctx.liubiao_zishou_value ?? 0)
        const zsCount = zsSuit === undefined
            ? 0
            : state.deck.filter(c => c.suit === zsSuit && c.value === zsValue).length
        if (zsCount >= 2 || (zsCount === 1 && self.hand.length <= 1)) payload.action = 'confirm'
        return
    }

    // 宗室（刘表）：本回合自己的伤害被防止，换判定/弃牌两阶段重铸（顺带不按上限弃牌）。
    // 只在残血或手牌溢出（本来就要弃牌）时发动——别为两次重铸丢掉整回合的输出。
    if (skillId === 'liubiao_zongshi') {
        if (!self?.alive) return
        if (self.hp <= 2 || self.hand.length > self.hp) payload.action = 'confirm'
        return
    }

    // 筑围（陆抗）：判定牌生效后获得此牌，纯收益；后续的 lukang_zhuwei_buff 是给当前回合角色
    // 加杀上限与手牌上限：给己方/自己就确认，给敌方回合角色则放弃。
    if (skillId === 'lukang_zhuwei') {
        if (self?.alive) payload.action = 'confirm'
        return
    }
    if (skillId === 'lukang_zhuwei_buff') {
        const zwActive = state.generals[state.activeGeneralIndex]
        if (self?.alive && zwActive?.alive && !isEnemy(state, zwActive, playerId)) payload.action = 'confirm'
        return
    }
    // 恪守（陆抗）：弃两张同色手牌换 ±1；仅致命/斩杀线才值得，优先不拆桃/闪/无懈成对的关键牌
    if (skillId === 'lukang_keshou') {
        if (!self?.alive) return
        const ksSide = String(ctx.lukang_keshou_side ?? 'def')
        const ksAmount = Number(ctx.lukang_keshou_amount ?? 1)
        const ksTarget = state.generals[(ctx.lukang_keshou_targetIndex as number) ?? -1]
        const ksLethalDef = ksSide === 'def' && self.hp <= ksAmount
        const ksLethalAtk = ksSide === 'atk' && !!ksTarget && ksTarget.hp <= ksAmount + 1
        const ksWorth = ksSide === 'atk'
            ? ksLethalAtk
            : (ksLethalDef || (ksAmount >= 2 && self.hp <= ksAmount + 1))
        if (!ksWorth) return
        const ksKey = (c: Card) => (isPeach(c) || isDodge(c) || c.name === TrickCardName.NEGATE) ? 1 : 0
        const ksRed = (c: Card) => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND
        const ksPairs: Array<{ ids: [string, string]; key: number; score: number }> = []
        for (let i = 0; i < self.hand.length; i++) {
            for (let j = i + 1; j < self.hand.length; j++) {
                const a = self.hand[i], b = self.hand[j]
                if (ksRed(a) !== ksRed(b)) continue
                ksPairs.push({
                    ids: [a.id, b.id],
                    key: ksKey(a) + ksKey(b),
                    score: keepValue(a, self) + keepValue(b, self),
                })
            }
        }
        if (ksPairs.length === 0) return
        ksPairs.sort((a, b) => a.key - b.key || a.score - b.score)
        const ksBest = ksPairs[0]
        if (ksBest.key > 0 && !(ksLethalDef || ksLethalAtk)) return
        payload.action = 'confirm'
        payload.cardIds = ksBest.ids
        return
    }

    // 修好（邓芝）：每回合限一次，可防止这次伤害，换「伤害来源摸两张」——收益归**伤害来源**，
    // 不是归自己。所以只在伤害来源属于自方时放行；敌方打我，只有这一下会让我倒下才值得拿两张牌换命。
    if (skillId === 'dengzhi_xiuhao') {
        const xhAttacker = state.generals[(ctx.dengzhi_xiuhao_attackerIndex as number) ?? -1]
        const xhTarget = state.generals[(ctx.dengzhi_xiuhao_targetIndex as number) ?? -1]
        const xhAmount = (ctx.dengzhi_xiuhao_amount as number) || 1
        if (!self?.alive || !xhAttacker || !xhTarget) return
        const xhFriendly = xhAttacker.faction === self.faction
        const xhLethal = xhTarget.hp - xhAmount <= 0
        // 自方造成或自方承受：两张牌补给自方是正收益，唯一例外是这笔伤害本来能打死敌方。
        if (xhFriendly && !(xhTarget.faction !== self.faction && xhLethal)) {
            payload.action = 'confirm'
            return
        }
        // 敌方造成且会让我倒下：这时防住比让敌方摸两张更值。
        if (!xhFriendly && xhTarget.faction === self.faction && xhLethal) payload.action = 'confirm'
        return
    }

    // 行殇（曹婴）：其他角色死亡时获得其所有牌。纯收益，目标由引擎的 ctx 给出，不需要 AI 附参。
    if (skillId === 'caoying_xingshang') {
        if (self?.alive) payload.action = 'confirm'
        return
    }

    // 绝情（界张春华）：弃置伤害来源与受伤害角色各一张——只有能弃到敌方的牌时才值得发动
    if (skillId === 'zhangchunhua_jueqing') {
        const jqSrcIdx = ctx.zhangchunhua_jueqing_sourceIndex as number | undefined
        const jqVictimIdx = ctx.zhangchunhua_jueqing_victimIndex as number | undefined
        const jqSrc = jqSrcIdx === undefined ? undefined : state.generals[jqSrcIdx]
        const jqVictim = jqVictimIdx === undefined ? undefined : state.generals[jqVictimIdx]
        const jqEnemyOther = [jqSrc, jqVictim].find((g) => !!g && g !== self && g.faction !== self.faction)
        const jqEnemyHasCard = !!jqEnemyOther
            && (jqEnemyOther.hand.length > 0 || Object.values(jqEnemyOther.equip).some(Boolean))
        if (jqEnemyHasCard) payload.action = 'confirm'
        return
    }
    // 契心（刘瑾刘佩）：不因此技能使用基本牌或一次摸两张时，可再摸两张。handler 直接 draw 2。
    if (skillId === 'liujinliupei_qixin') {
        if (self?.alive) payload.action = 'confirm'
        return
    }
    // 契心②（刘衿刘佩）：一次性摸两张后可使用一张基本牌，无代价必确认
    if (skillId === 'liujinliupei_qixin_use') {
        if (self?.alive) payload.action = 'confirm'
        return
    }

    // 天妒（郭嘉 / 界郭嘉 / 戏志才）：判定牌生效后获得此牌，纯收益、无代价，
    // 手牌溢出也只是「多一张可选再弃」，放弃这张等于白丢。12 局自对弈里 7 次询问全部 decline。
    if (skillId === 'guojia_tiandu' || skillId === 'guojia_jie_tiandu' || skillId === 'xizhicai_tiandu') {
        if (self?.alive) payload.action = 'confirm'
        return
    }

    // 兴作（阮瑀）：手里有牌、牌堆够三张就发（看牌堆底换牌；本回合结束阶段还多一次全手牌替换）
    if (skillId === 'ruanyu_xingzuo') {
        if (self?.alive && state.deck.length >= 3 && self.hand.length > 0) payload.action = 'confirm'
        return
    }

    // 弘雅（星诸葛瑾）：敌方的牌指向自己时发动（令其无效）；队友的牌不拦
    if (skillId === 'zhugejin_xing_hongya') {
        const hu = ctx.zhugejin_xing_hongya_use as { playerId: string } | undefined
        const huUser = hu ? state.generals.find((g) => g.playerId === hu.playerId) : undefined
        if (self?.alive && huUser && isEnemy(state, huUser, playerId)) payload.action = 'confirm'
        return
    }
    // 笔心（张芝）：声明还没用过的类别里「手牌代价最小」的一项。
    // 声明后会摸三张并把该类别手牌都折成一张基本牌，若该类别手里没有牌就是零成本白摸三张；
    // 不能固定按 基本→锦囊→装备 的顺序，否则会把手里最要紧的一整类牌折掉。
    if (skillId === 'zhangzhi_bixin' && self?.alive) {
        const bxOptions = (ctx.options as { action: string }[] | undefined) ?? []
        const bxCounts = (self.bixinDeclaredCounts ?? {}) as Record<string, number>
        const bxLimit = (self.zhangzhi_bixin_stage ?? 0) >= 3 ? 3 : 1
        const categoryOf = (action: string) => action === 'basic' ? CardCategory.BASIC
            : action === 'trick' ? CardCategory.TRICK
                : action === 'equip' ? CardCategory.EQUIPMENT : undefined
        const bxCandidates = bxOptions
            .map(o => ({ action: o.action, cat: categoryOf(o.action) }))
            .filter((o): o is { action: string; cat: CardCategory } => !!o.cat && (bxCounts[String(o.cat)] ?? 0) < bxLimit)
            .map((o) => {
                const cards = self.hand.filter(c => c.category === o.cat)
                const cost = cards.reduce((sum, c) => sum + keepValue(c), 0)
                // 张数优先（每张至少占一个转化位），同张数再比保留价值
                return { action: o.action, score: -(cards.length * 1000 + cost) }
            })
            .sort((a, b) => b.score - a.score)
        if (bxCandidates[0]) payload.action = bxCandidates[0].action
        else if (bxOptions[0]) payload.action = bxOptions[0].action
        return
    }
    // 笔心：转化目标——受伤补【桃】；否则有攻击范围内敌人就打【杀】，
    // 打不到敌人时改选【酒】续下一张【杀】或保留【桃】，不白折一整类手牌。
    if (skillId === 'zhangzhi_bixin_basic' && self?.alive) {
        const bxOptions = (ctx.options as { action: string }[] | undefined) ?? []
        const bxHas = (action: string) => bxOptions.some(o => o.action === action)
        const selfIdx = state.generals.indexOf(self)
        const bxSlashTarget = state.generals.some((g, i) =>
            i !== selfIdx && g.alive && isEnemy(state, g, playerId)
            && getAttackRange(self, g, state.generals).inRange)
        if (self.hp < self.maxHp && bxHas('peach')) payload.action = 'peach'
        else if (bxSlashTarget && bxHas('slash')) payload.action = 'slash'
        else if (bxHas('wine')) payload.action = 'wine'
        else if (bxHas('slash')) payload.action = 'slash'
        else if (bxHas('peach')) payload.action = 'peach'
        else payload.action = bxOptions[0]?.action ?? 'decline'
        return
    }

    // 踏浪（王浚）：与「手牌比你多 1 张」的角色交换手牌，可重复。每换一次净增一张，
    // 但代价是把自己这手牌交给对方——所以优先换队友；只在手牌平均价值很低（全是废牌）
    // 时才愿意跟敌人换，避免白送桃/闪/无懈。
    if (skillId === 'wangjun_talang_use') {
        if (!self?.alive) return
        const myIdx = state.generals.indexOf(self)
        const tlPool = state.generals.filter((g, i) =>
            g.alive && i !== myIdx && g.hand.length === self.hand.length + 1)
        if (tlPool.length === 0) return
        const tlAlly = tlPool.some((g) => !isEnemy(state, g, playerId))
        const tlAvg = self.hand.length === 0
            ? 0
            : self.hand.reduce((sum, c) => sum + keepValue(c), 0) / self.hand.length
        if (tlAlly || tlAvg <= 55) payload.action = 'talang_yes'
        return
    }

    // 乘流（王濬）：弃牌阶段用「把自己的整手牌交给手牌更少的角色、换回对方的小手牌」来避免弃牌。
    // 只有交给队友才是正收益（等于把溢出手牌转给缺牌队友）；交给敌人是白送整手牌，不如正常弃牌。
    if (skillId === 'wangjun_chengliu_use') {
        if (!self?.alive) return
        const clLimit = getHandLimit(self, state.generals)
        if (self.hand.length <= clLimit) return
        const clAlly = state.generals.some((g) =>
            g.alive && g !== self && g.hand.length < self.hand.length && !isEnemy(state, g, playerId))
        if (clAlly) payload.action = 'chengliu_yes'
        return
    }

    // 悲歌（界蔡文姬）：判定的四种效果（回血 / 摸两张 / 弃两张 / 翻面）全部落在受伤角色身上，
    // 己方受伤一律发动（收益很高）；敌方受伤等于替对面回血，不发动。
    // 例外：拥有【曲终】后「其」与伤害来源互换，收益方换到另一方——敌人受伤也可以发动。
    if (skillId === 'caiwenji_jie_beige') {
        if (!self?.alive) return
        if (self.hand.length === 0 && equippedCards(self).length === 0) return
        const bgVictim = state.generals[Number(ctx.caiwenji_jie_beige_victimIndex ?? -1)]
        if (!bgVictim?.alive) return
        const bgSwapped = knowsSkill(self, 'caiwenji_jie_qvzhong')
        if (!isEnemy(state, bgVictim, playerId) || bgSwapped) payload.action = 'confirm'
        return
    }

    // 烈刃（界祝融）：使用【杀】指定目标后与其拼点。赢则获得其一张牌，没赢只是交换拼点的牌，
    // 牌数不亏，所以有手牌就发动。
    if (skillId === 'zhurong_lierend') {
        if (self?.alive && self.hand.length > 0) payload.action = 'confirm'
        return
    }

    // 济乡（闪甄姬）：替队友视为一张基本牌，自己弃一摸一、还给【称贤】加次数——净赚。
    // 替敌人挡刀没有意义，所以只在被帮助者不是敌人时发动。
    if (skillId === 'zhenji_shan_jixiang_ask') {
        const jxTarget = state.generals[Number(ctx.zhenji_shan_jixiang_target ?? -1)]
        if (self?.alive && jxTarget?.alive && !isEnemy(state, jxTarget, playerId)) payload.action = 'accept'
        return
    }
    // 辞虑（朱佩兰）：成为普通锦囊目标后先摸牌；手牌超上限时危急选无效/防伤，平时优先获得该锦囊
    if (skillId === 'zhupeilan_cilv_ask') {
        if (self?.alive) payload.action = 'confirm'
        return
    }
    if (skillId === 'zhupeilan_cilv_choice') {
        const acts = (((ctx.options as { action?: string }[] | undefined) ?? []).map(o => String(o.action ?? '')))
        const prefer = (self?.hp ?? 1) <= 1 ? ['opt:1', 'opt:2', 'opt:3'] : ['opt:3', 'opt:1', 'opt:2']
        for (const a of prefer) if (acts.includes(a)) { payload.action = a; return }
        return
    }
    // 称贤（闪甄姬）：把多余手牌转成锦囊；优先无中生有，其次团队/控制收益高的锦囊
    if (skillId === 'zhenji_shan_chengxian_name') {
        const acts = (((ctx.options as { action?: string }[] | undefined) ?? []).map(o => String(o.action ?? '')))
        const woundedAlly = state.generals.some(g => g.alive && !isEnemy(state, g, playerId) && g.hp < g.maxHp)
        const plan = [
            'cx:draw_two',
            ...(woundedAlly ? ['cx:peach_garden'] : []),
            'cx:harvest', 'cx:steal', 'cx:dismantle', 'cx:duel', 'cx:fire_attack',
            'cx:peach_garden', 'cx:barbarians', 'cx:arrows', 'cx:borrow_sword', 'cx:iron_chain', 'cx:supply_shortage',
        ]
        for (const a of plan) if (acts.includes(a)) { payload.action = a; return }
        return
    }

    // 带选项的技能不在 switch 之外提前收口：焰靖 / 勤慎 这类「既给 options、又在 switch 里有专属分支」
    // 的技能，一旦在这里先 return，下面 900 行的专属分支就永远执行不到（实测两者零触发）。
    // 现在顺序反过来——switch 里登记过的技能由分支决定，只有走到 default 的才回落到选项打分。

    // 清忠（鲁芝）：白摸两张，代价是本阶段结束时要和手牌最少的人换手牌。
    // 自己就是（并列）手牌最少的人时不换，纯赚；否则只在「最少的人是队友」时发，
    // 等于把牌送给队友，而不是喂给敌人。
    if (skillId === 'luzhi_qingzhong') {
        const qzOthers = state.generals.filter((g) => g.alive && g !== self)
        if (self?.alive && qzOthers.length > 0) {
            const qzMin = Math.min(...qzOthers.map((g) => g.hand.length))
            const qzAllyAtMin = qzOthers.some((g) => g.hand.length === qzMin && !isEnemy(state, g, playerId))
            if (self.hand.length <= qzMin || qzAllyAtMin) payload.action = 'confirm'
        }
        return
    }
    // 锦帆（星甘宁）：弃牌阶段把多余花色置“铃”，有手牌就发
    if (skillId === 'xingganning_jinfan') {
        if (self?.alive && self.hand.length > 0) payload.action = 'confirm'
        return
    }
    // 观星（诸葛亮）：看牌堆顶并调整顺序，牌堆有牌就发
    if (skillId === 'zhugeliang_guanxing') {
        if (self?.alive && state.deck.length > 0) payload.action = 'confirm'
        return
    }
    // 领戍（谋淳于琼）：白拿一张本回合进弃牌堆的牌
    if (skillId === 'chunyuqiong_mou_lingshu') {
        if (self?.alive && getCentralCards(state).length > 0) payload.action = 'confirm'
        return
    }
    // 擅专（曹爽）：①白压一张牌进判定区；②白摸一张，都发
    if (skillId === 'caoshuang_shanzhuan' || skillId === 'caoshuang_shanzhuan_end') {
        if (self?.alive) payload.action = 'confirm'
        return
    }
    // 藏拙（界卧龙诸葛）：敌方使用记录牌名时的运行期确认窗口。
    // 关键锦囊（顺手/过河/无懈/无中/桃园/五谷/决斗/火攻/群攻）与打向己方的伤害牌必反制；
    // 普通【杀】/【闪】等若同一牌名还有富余记录再反制，否则留给更关键的一张。
    if (skillId === 'wolong_jie_cangzhuo_ask') {
        if (!self?.alive) return
        const czName = String(ctx.wolong_jie_cangzhuo_cardName ?? '')
        const czTargetIdxs = (ctx.wolong_jie_cangzhuo_targetIndices as number[] | undefined) ?? []
        const czHitsAlly = czTargetIdxs.some((i) => {
            const tg = state.generals[i]
            return !!tg?.alive && !isEnemy(state, tg, playerId)
        })
        const czKeyNames = new Set<string>([
            TrickCardName.STEAL, TrickCardName.DISMANTLE, TrickCardName.NEGATE, TrickCardName.DRAW_TWO,
            TrickCardName.PEACH_GARDEN, TrickCardName.HARVEST, TrickCardName.DUEL, TrickCardName.FIRE_ATTACK,
            TrickCardName.BARBARIANS, TrickCardName.ARROWS,
            BasicCardName.PEACH,
        ])
        const czRecordCount = (self.cangzhuoNames ?? []).filter(n => n === czName).length
        if (czKeyNames.has(czName)) { payload.action = 'confirm'; return }
        if (czHitsAlly && (czName === BasicCardName.ATTACK || czName === TrickCardName.DUEL
            || czName === TrickCardName.FIRE_ATTACK || czName === TrickCardName.BARBARIANS
            || czName === TrickCardName.ARROWS)) { payload.action = 'confirm'; return }
        if (czRecordCount >= 2) { payload.action = 'confirm'; return }
        return
    }
    // 藏拙（界卧龙诸葛）：开局记录牌名按攻略优先级选场上常见牌；
// 可重复记录同名牌，记满 X 个后结束，不把记录浪费在冷门牌上
    if (skillId === 'wolong_jie_cangzhuo') {
        const czMax = Number(ctx.wolong_jie_cangzhuo_max ?? 1)
        const czRecorded = (self?.cangzhuoNames ?? []).length
        const czActions = (((ctx.options as { action?: string }[] | undefined) ?? [])
            .map(o => String(o.action ?? '')))
        if (!self?.alive || czRecorded >= czMax) {
            if (czActions.includes('done')) payload.action = 'done'
            return
        }
        const czPlan = ['attack', 'peach', 'negate', 'attack', 'steal', 'dismantle', 'dodge', 'draw_two']
        for (let i = czRecorded; i < czPlan.length; i++) {
            if (czActions.includes(czPlan[i])) { payload.action = czPlan[i]; return }
        }
        for (const a of czPlan) if (czActions.includes(a)) { payload.action = a; return }
        if (czActions.includes('done')) payload.action = 'done'
        return
    }
    // 托孤（曹爽）：其他角色死亡时拿其一个技能。优先挑输出/防御/卖血类强技；
    // 尸体只剩明显废技或无可拿技能时放弃；已持上次托孤技时，新技评分不高于旧技不替换。
    if (skillId === 'caoshuang_tuogu') {
        const tgVictimIdx = Number(ctx.caoshuang_tuogu_victimIndex ?? -1)
        const tgVictim = state.generals[tgVictimIdx]
        if (!self?.alive || !tgVictim) return
        const tgVictimDef = getGeneralById(tgVictim.generalId)
        const tgOptions = ((ctx.options as { action?: string }[] | undefined) ?? [])
            .map(o => String(o?.action ?? ''))
            .filter(Boolean)
        const tgEligible = (tgVictimDef?.skills ?? [])
            .filter(s => s.type !== SkillType.LIMITED && s.type !== SkillType.AWAKENED)
            .map(s => s.id)
        const tgRanked = tgOptions
            .filter(id => tgEligible.includes(id) || !tgVictimDef)
            .map(id => ({ id, score: skillScoreOf(id) }))
            .sort((a, b) => b.score - a.score || tgOptions.indexOf(a.id) - tgOptions.indexOf(b.id))
        if (tgRanked.length === 0) return
        const tgBest = tgRanked[0]
        if (QUANFENG_WEAK_SKILL_IDS.has(tgBest.id)) return
        const tgOld = String((self as any).tuoguSkillId ?? '')
        if (tgOld && skillScoreOf(tgBest.id) <= skillScoreOf(tgOld)) return
        payload.action = tgBest.id
        return
    }
    // 劝封①（羊徽瑜）：其他角色死亡时，失去弘仪换其技能并回血；
    // 自己血线不安全时保留限定技用于濒死自救（②回4），弱技能尸体也不交
    if (skillId === 'yanghuiyu_quanfeng_death') {
        const victimIdx = (ctx.yanghuiyu_quanfeng_death_victimIndex as number | undefined) ?? -1
        const victim = state.generals[victimIdx]
        if (!self?.alive || !victim) return
        if ((self.hp ?? 0) <= 2) return
        const victimDef = getGeneralById(victim.generalId)
        const coreSkills = quanfengUsefulSkills(victimDef?.skills ?? [])
        if (coreSkills.length >= 2) payload.action = 'confirm'
        return
    }
    // 横征（界董卓）：放弃摸两张，换每名其他角色区域内各一张 —— 能拿两队（≥2 人）才划算
    if (skillId === 'dongzhuo_hengzheng') {
        const hzPickable = state.generals.filter((g) => g.alive && g !== self
            && (g.hand.length > 0 || equippedCards(g).length > 0 || g.judgeZone.length > 0))
        const hzFoeGain = hzPickable.filter((g) => isEnemy(state, g, playerId)).length
        // 只拿自己人凑数不如直接摸两张；至少能拿 2 张且其中有敌方区域牌才放弃摸牌
        if (self?.alive && hzPickable.length >= 2 && hzFoeGain >= 1) payload.action = 'confirm'
        return
    }
    // 突袭（界张辽）：摸牌阶段结束时弃废牌换敌人手里的牌，手牌富余且有敌人持牌才发动
    if (skillId === 'zhangliao_jie_tuxi') {
        const txFoes = state.generals.filter((g) => g.alive && g !== self
            && isEnemy(state, g, playerId) && g.hand.length > 0)
        if (self?.alive && self.hand.length >= 2 && txFoes.length > 0) payload.action = 'confirm'
        return
    }
    // 流矢②（曹性）：受伤后令当前回合角色本回合手牌上限-1，只对敌人有利
    if (skillId === 'caoxing_liushi_penalty') {
        const lsCurrent = state.generals[state.activeGeneralIndex]
        if (self?.alive && lsCurrent?.alive && isEnemy(state, lsCurrent, playerId)
            && lsCurrent.hand.length >= getHandLimit(lsCurrent, state.generals)) payload.action = 'confirm'
        return
    }
    // 拒降（闪朱儁）：弃掉摸牌阶段外拿到的废牌，给己方当前回合角色换【杀】次数
    if (skillId === 'zhujun_shan_jujiang') {
        const jjCurrent = state.generals[state.activeGeneralIndex]
        const jjIds = (ctx.zhujun_shan_jujiang_cardIds as string[] | undefined) ?? []
        if (!self?.alive || !jjCurrent?.alive || jjIds.length === 0) return
        if (isEnemy(state, jjCurrent, playerId)) return
        const jjCards = jjIds.map(id => self.hand.find(c => c.id === id)).filter((c): c is Card => !!c)
        if (jjCards.length === 0) return
        if (jjCards.every(c => keepValue(c) <= 60)) payload.action = 'confirm'
        return
    }
    // 进谏（骆统）：造成伤害时+1，只在目标是敌方时值得；受伤害时的-1留给残血自救
    if (skillId === 'luotong_jinjian_atk') {
        const ljVictim = state.generals[(ctx.luotong_jinjian_targetIndex as number) ?? -1]
        if (self?.alive && ljVictim?.alive && isEnemy(state, ljVictim, playerId)) payload.action = 'confirm'
        return
    }
    if (skillId === 'luotong_jinjian_def') {
        const ljHp = self?.hp ?? 0
        const ljAmount = Math.max(1, Number(ctx.luotong_jinjian_amount ?? 1) || 1)
        // 默认几乎总是发动：第一次 -1 并触发【仁政】摸 1，即使下一次受伤 +1 也基本是净赚。
        // 只有自己与队友同时横置、可能把下一次 +1 传导成高额连锁伤害时才收敛；
        // 本次伤害本身已到体力线（不减就濒死）时仍优先保命。
        const ljAllyChained = !!self?.chained && !!self && state.generals.some(g =>
            g.alive && g !== self && !isEnemy(state, g, playerId) && !!g.chained)
        if (self?.alive && (!ljAllyChained || ljAmount >= ljHp)) payload.action = 'confirm'
        return
    }
    // 矜谨（SP秦朗）：让敌方伤害来源弃牌才值得发动
    if (skillId === 'qinlang_sp_jinjin') {
        const jjSrc = state.generals[(ctx.qinlang_sp_jinjin_sourceIndex as number) ?? -1]
        if (self?.alive && jjSrc?.alive && isEnemy(state, jjSrc, playerId)) payload.action = 'confirm'
        return
    }
    // 举才（界曹丕）：其他魏势力角色跳过阶段/回合时，令己方主公摸一张牌；帮敌方曹丕摸牌不发动
    if (skillId === 'caopi_jie_jucai') {
        const jcLord = state.generals[Number(ctx.caopi_jie_jucai_lord_index ?? -1)]
        if (self?.alive && jcLord?.alive && !isEnemy(state, jcLord, playerId)) payload.action = 'confirm'
        return
    }
    // 激将（刘备 / 界刘备）：主公选有【杀】且出杀收益最大的蜀势力忠臣；忠臣再对收益最高的敌方目标出杀
    if (skillId === 'liubei_jijiang') {
        const jjOptions = ((ctx.options as { action: string }[] | undefined) ?? []).map(o => o.action)
        const jjStage = String(ctx.liubei_jijiang_stage ?? '')
        if (jjStage === 'owner') {
            const pickIdx = jijiangOwnerChoice(state, targetIndex)
            const pick = pickIdx === undefined ? undefined : `target:${pickIdx}`
            if (pick && jjOptions.includes(pick)) payload.action = pick
            return
        }
        if (jjStage === 'ally_use') {
            const ownerIdx = Number(ctx.liubei_jijiang_owner_index ?? -1)
            const slashId = typeof ctx.liubei_jijiang_slash_card_id === 'string'
                ? ctx.liubei_jijiang_slash_card_id : undefined
            const victimIdx = jijiangVictimChoice(state, targetIndex, ownerIdx, slashId)
            const pick = victimIdx === undefined ? undefined : `slash:${victimIdx}`
            if (pick && jjOptions.includes(pick)) payload.action = pick
            else if (jjOptions.includes('skip')) payload.action = 'skip'
            return
        }
        return
    }
    // 血途（杨奉·使命成功）：有己方受伤角色先回复，否则摸两张
    if (skillId === 'yangfeng_xuetu_option') {
        const xtOptions = ((ctx.options as { action: string }[] | undefined) ?? []).map(o => o.action)
        const xtNeedHeal = state.generals.some(g => g.alive && !isEnemy(state, g, playerId) && g.hp < g.maxHp)
        const xtChoice = xtNeedHeal ? 'heal' : 'draw'
        if (xtOptions.includes(xtChoice)) payload.action = xtChoice
        else if (xtOptions.length > 0) payload.action = xtOptions[0]
        return
    }
    // 横槊（曹操 / 界曹操）：手里有【杀】时，有敌方魏势力角色或卖血魏队友即可发动。
    // 卖血魏队友用技能定义 trigger 通用判定：受到伤害后 / 体力值变化后触发的魏势力技能
    // （奸雄、遗计、反馈、刚烈、节命等），不再写死四技能名单。
    if (skillId === 'caocao_hengshuo') {
        const hasSlash = self?.alive && self.hand.some(c => isSlash(c))
        const hasFoeWei = !!self && state.generals.some(g => g.alive && g !== self
            && kingdomOf(g) === 'wei' && isEnemy(state, g, playerId))
        const hasSellBloodWeiAlly = !!self && state.generals.some(g => {
            if (!g.alive || g === self || kingdomOf(g) !== 'wei' || isEnemy(state, g, playerId)) return false
            const def = getGeneralById(g.generalId)
            return (def?.skills ?? []).some(sk => sk.trigger === SkillTrigger.ON_DAMAGE_RECEIVED
                || sk.trigger === SkillTrigger.ON_HP_CHANGED)
        })
        if (hasSlash && (hasFoeWei || hasSellBloodWeiAlly)) payload.action = 'confirm'
        return
    }
    // 舰楼（闪王濬）①：使用装备牌时可选摸一张牌，无代价纯收益 → 确认发动
    if (skillId === 'wangjun_shan_jianlou_equip_confirm') {
        if (self?.alive) payload.action = 'confirm'
        return
    }
    // 舰楼（闪王濬）②：每回合每个副类别可把进入弃牌堆的装备牌收回；首张无代价直接拿。
    // 非首次需弃一张手牌：空装备栏可立刻使用（仍值得拿）或该装备保留价值不低于最差手牌时才确认。
    if (skillId === 'wangjun_shan_jianlou_gain_confirm') {
        if (!self?.alive) return
        const jlCtx = ctx as Record<string, unknown>
        const jlCardId = String(jlCtx.wangjun_shan_jianlou_cardId ?? '')
        const jlSlot = String(jlCtx.wangjun_shan_jianlou_slot ?? '')
        const jlFirst = Boolean(jlCtx.wangjun_shan_jianlou_first)
        const jlCard = state.discard.find(c => c.id === jlCardId)
            ?? getCentralCards(state).find(c => c.id === jlCardId)
        if (!jlCard) return
        if (jlFirst) {
            payload.action = 'confirm'
            return
        }
        const jlOthers = self.hand.filter(c => c.id !== jlCard.id)
        if (jlOthers.length === 0) {
            payload.action = 'confirm'
            return
        }
        const jlMin = Math.min(...jlOthers.map(c => keepValue(c, self)))
        const jlSlotEmpty = !!jlSlot && !(self.equip as Record<string, unknown>)[jlSlot]
        if (jlSlotEmpty || keepValue(jlCard, self) >= jlMin) payload.action = 'confirm'
        return
    }
    // 纵适（界简雍）：赢则获得较小拼点牌、没赢则收回自己的拼点牌，均为无代价纯收益，确认发动
    if (skillId === 'jianyong_zongshi_confirm') {
        payload.action = 'confirm'
        return
    }
    // 省身（张昌蒲）：受到伤害后可摸牌并累计下次严教加牌，无代价纯收益，确认发动
    if (skillId === 'zhangchangpu_shenshen_confirm') {
        payload.action = 'confirm'
        return
    }
    // 立军（孙策 / 界孙策）：吴势力队友把已结算的杀交给同阵营孙策并摸一张牌；敌方孙策不交
    if (skillId === 'sunce_lijun') {
        const ljLord = state.generals[Number(ctx.sunce_lijun_lord_index ?? -1)]
        if (self?.alive && ljLord?.alive && !isEnemy(state, ljLord, playerId)) payload.action = 'give'
        return
    }
    // 魂姿（界孙策觉醒）：二选一必须作答；避免卖血猝死，优先回复体力，安全且队里有桃才摸牌
    if (skillId === 'sunce_jie_hunzi') {
        if (!self?.alive) return
        const teamPeach = myGenerals(state, playerId).some(({ g }) => g.alive && g.hand.some(isPeach))
        const safeDraw = self.hp > 1 || (teamPeach && self.hand.some(isDodge))
        payload.action = safeDraw ? 'draw' : 'recover'
        return
    }
    // 激昂②（界孙策）：失去1点体力获得弃牌堆的红杀/决斗；体力安全或有桃兜底才发动，避免猝死
    if (skillId === 'sunce_jiang_jie') {
        if (!self?.alive) return
        const jjCard = state.discard.find(c => c.id === ctx.sunce_jiang_jieCardId)
        if (!jjCard) return
        if (self.hp >= 3) payload.action = 'confirm'
        else if (self.hp >= 2 && myGenerals(state, playerId).some(({ g }) => g.alive && g.hand.some(isPeach))) {
            payload.action = 'confirm'
        }
        return
    }
    // 任能（孙权系列）：把装备交给同阵营主公；玩装备的忠臣优先送装备，其他忠臣传关键装备或给主公补手牌
    if (skillId === 'sunquan_renneng') {
        const rnOptions = ((ctx.options as { action: string }[] | undefined) ?? []).map(o => o.action)
        const rnLordIdx = Number(ctx.sunquan_renneng_lord_index ?? -1)
        const rnLord = state.generals[rnLordIdx]?.alive ? state.generals[rnLordIdx] : findRennengLord(state, targetIndex)
        const rnLordIndex = rnLord ? state.generals.indexOf(rnLord) : -1
        if (self?.alive && rnLord?.alive && !isEnemy(state, rnLord, playerId) && rnLordIndex >= 0) {
            const rnRank = rennengSlotRanking(state, targetIndex, rnLordIndex)
            const rnPick = rnRank.find(r => rnOptions.includes(`slot:${r.slot}`))
            if (rnPick) payload.action = `slot:${rnPick.slot}`
        }
        return
    }
    // 清俭（谋夏侯惇）：被弃者收回牌、自己摸一张，纯收益
    if (skillId === 'xiahoudun_mou_qingjian') {
        // 清俭：令被弃牌的角色拿回这张牌，然后自己摸一张。牌是从敌人手里掉的时，
        // 等于替对面把关键牌捡回去（自己虽摸一张，但把牌还给了敌人），只在队友身上发动。
        const qjDiscarder = state.generals[(ctx.xiahoudun_mou_qingjian_discarderIndex as number) ?? -1]
        if (qjDiscarder?.alive && !isEnemy(state, qjDiscarder, playerId)) payload.action = 'confirm'
        return
    }
    // 潜流（SP伏皇后）：观看牌堆底四张，纯收益（可能直接获得四张）
    if (skillId === 'fuhuanghou_sp_qianliu' || skillId === 'fuhuanghou_sp_qianliu_gain') {
        payload.action = 'confirm'
        return
    }
    // 集智（黄月英）：使用普通锦囊 / 打出无懈可击时摸一张，纯收益；
    // 集智②（界黄月英）弃基本牌换本回合手牌上限+1，只有本来就超上限才值得。
    if (skillId === 'huangyueying_jizhi') {
        if (ctx.huangyueying_jizhi_prompt || ctx.huangyueying_jizhi_drawAsk) {
            if (self?.alive && state.deck.length > 0) payload.action = 'confirm'
            return
        }
        if (ctx.huangyueying_jizhi_cardId && self?.alive && self.hand.length > getHandLimit(self, state.generals)) {
            payload.action = 'confirm'
        }
        return
    }
    // 定安（族荀彧）：后续二选一（必选）——敌人按收益选伤害/拆同名牌；队友尽量拆牌，无牌可拆才打伤害
    if (skillId === 'xunyu_zu_dingan_2') {
        const daVictim = state.generals[(ctx.xunyu_zu_dingan_targetIndex as number) ?? -1]
        if (!self?.alive || !daVictim?.alive) return
        const rawOptions = (ctx.options as { action: string; disabled?: boolean }[] | undefined) ?? []
        const canDiscard = daVictim.hand.length > 0
            && (rawOptions.length === 0 || rawOptions.some((o) => o.action === 'discard' && !o.disabled))
        if (!isEnemy(state, daVictim, playerId)) {
            payload.action = canDiscard ? 'discard' : 'damage'
        } else {
            const pick = pickDinganFollowUpChoice(daVictim, rawOptions.length > 0
                ? rawOptions
                : [{ action: 'damage' }, { action: 'discard', disabled: !canDiscard }])
            payload.action = pick ?? 'damage'
        }
        return
    }
    // 抚宁（族荀彧）：交牌换回血／调整到上限／转给队友，按 pickFuningPlan 统一判断
    if (skillId === 'xunyu_zu_funing') {
        const fnIdx = self ? state.generals.indexOf(self) : -1
        if (self?.alive && fnIdx >= 0 && pickFuningPlan(state, fnIdx)) payload.action = 'confirm'
        return
    }
    // 伤神（族荀粲）：可选【闪电】判定，收益是给受伤角色补至四张。
    // 分钗已锁定红桃时无风险；否则 1 血不赌，2 血以上且缺口≥2 或目标为友方才发动。
    if (skillId === 'xuncan_zu_shangshen') {
        const ssTarget = state.generals[(ctx.xuncan_zu_shangshen_targetIndex as number) ?? -1]
        if (!self?.alive || !ssTarget?.alive) return
        const ssDeficit = 4 - ssTarget.hand.length
        if (ssDeficit <= 0) return
        const ssFirst = self.fenchaiFirst !== undefined ? state.generals[self.fenchaiFirst] : undefined
        const ssSafeHeart = self.fenchaiSeen === true && ssFirst?.alive === true
        const ssFriendly = !isEnemy(state, ssTarget, playerId)
        if (ssSafeHeart || (self.hp >= 2 && (ssDeficit >= 2 || ssFriendly))) {
            payload.action = 'confirm'
        }
        return
    }
    // 清绝（族荀莳）：只弃 1 张时的二选一——队友手牌吃紧就交牌，否则优先补自己缺的花色
    if (skillId === 'xunshi_zu_qingjue_one_effect') {
        if (!self?.alive) return
        const missing = [CardSuit.SPADE, CardSuit.HEART, CardSuit.CLUB, CardSuit.DIAMOND]
            .filter(suit => !self.hand.some(c => c.suit === suit) && state.deck.some(c => c.suit === suit))
        const allyNeeds = state.generals.some(g => g.alive && g !== self
            && !isEnemy(state, g, playerId) && g.hand.length <= Math.max(1, g.hp - 1))
        payload.action = (!allyNeeds && missing.length > 0) ? 'gain' : 'give'
        return
    }
    // 从风（SP陆逊）：①纯赚；②只在牌的使用者是对手且其有牌时拆
    if (skillId === 'luxun_sp_congfeng') {
        const cfUser = state.generals[(ctx.luxun_sp_congfeng_userId as number) ?? -1]
        if (ctx.luxun_sp_congfeng_yang !== false) {
            // ①「与使用者各摸一张」：使用者是敌人时等于替对面补一张，只在非敌方（自己/队友）时发
            if (cfUser?.alive && !isEnemy(state, cfUser, playerId)) payload.action = 'confirm'
            return
        }
        if (cfUser?.alive && isEnemy(state, cfUser, playerId) && cfUser.hand.length > 0) payload.action = 'confirm'
        return
    }
    // 天启（志张角）：把牌摸至体力上限——只给队友补
    if (skillId === 'zhangjiao_zhi_tianqi_draw') {
        const tqVictim = state.generals[(ctx.zhangjiao_zhi_tianqi_targetIndex as number) ?? -1]
        if (tqVictim?.alive && !isEnemy(state, tqVictim, playerId)) payload.action = 'confirm'
        return
    }
    // 密图（SP伏皇后）：与指定角色拼点，赢的一方视为对另一方使用【杀】
    if (skillId === 'fuhuanghou_sp_mitu_ask') {
        const mtOwner = state.generals[(ctx.fuhuanghou_sp_mitu_ask_ownerIndex as number) ?? -1]
        const mtOpp = state.generals[(ctx.fuhuanghou_sp_mitu_opponentIndex as number) ?? -1]
        const mtBest = self?.hand.reduce((m, c) => Math.max(m, c.value ?? 0), 0) ?? 0
        if (self?.alive && mtOwner && mtOpp?.alive && !isEnemy(state, mtOwner, playerId)
            && mtBest >= 9) {
            payload.action = 'confirm'
        }
        return
    }
    // 诈夺（赵云）：优先选两个敌人，且至少留一个低决斗风险者当【决斗】发起者；
    // 没有两个可拿牌的敌人、或全是无双/卖血反伤时，宁可放弃也不白挨【决斗】
    if (skillId === 'zhaoyun_zhaduo') {
        const zdOthers = state.generals.filter((g) => g.alive && g !== self
            && (g.hand.length > 0 || Object.values(g.equip).some(Boolean)))
        const zdFoes = zdOthers.filter((g) => isEnemy(state, g, playerId))
        const zdSafeDuel = zdFoes.some((g) => zhaduoDuelDanger(g) <= 2)
        if (self?.alive && zdFoes.length >= 2 && zdSafeDuel
            && (self.hp >= 3 || self.hand.length >= 2)) {
            payload.action = 'confirm'
        }
        return
    }
    // 佯北（曹仁）：背面朝上时翻回正面等于把「跳过下回合」变成正常回合，必定发动；
    // 正面朝上时翻面要跳一个回合，不换。目标一侧只有曹仁背面朝上、自己手牌很少时才拆。
    if (skillId === 'caoren_bangbei') {
        const bbOwnerIdx = ctx.caoren_bangbei_declineOwner as number | undefined
        if (bbOwnerIdx !== undefined) {
            const bbOwner = state.generals[bbOwnerIdx]
            if (self?.alive && self.hand.length > 0 && self.hand.length <= 2 && bbOwner?.flipped) {
                payload.action = 'confirm'
            }
            return
        }
        if (self?.flipped) payload.action = 'confirm'
        return
    }
    // 保城（严夫人）：把队友的【杀】改成【兵临城下】，亮出的♥还能让队友收下——只在目标是队友时发动
    if (skillId === 'yanfuren_baocheng') {
        const bcTarget = state.generals[(ctx.yanfuren_baocheng_targetIndex as number) ?? -1]
        if (bcTarget?.alive && !isEnemy(state, bcTarget, playerId)) payload.action = 'confirm'
        return
    }
    // 保城♡：亮出的♥给谁收——队友就收，敌人就不收
    if (skillId === 'yanfuren_baocheng_gain') {
        const bcHeartTarget = state.generals[(ctx.yanfuren_baocheng_targetIndex as number) ?? -1]
        if (bcHeartTarget?.alive && !isEnemy(state, bcHeartTarget, playerId)) payload.action = 'confirm'
        return
    }
    // 联对（李婉）：双向摸两张牌，纯收益
    if (skillId === 'liwan_liandui') {
        // 联对①：令上一张牌的使用者摸两张。使用者是敌人时等于给对手送两张，
        // 只在队友（或自己受益的那一段）身上发动。
        const ldPrev = state.generals[(ctx.liwan_liandui_targetIndex as number) ?? -1]
        if (ldPrev?.alive && !isEnemy(state, ldPrev, playerId)) payload.action = 'confirm'
        return
    }
    // 奇制（界王基）：拉一名非目标角色一起弃一再摸一，优先挑手牌最多的敌方
    if (skillId === 'wangji_jie_qizhi') {
        const qzCands = ((ctx.wangji_qizhi_jieCandidates as number[] | undefined) ?? [])
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && g.hand.length > 0)
        const qzPick = qzCands.filter(({ g }) => isEnemy(state, g, playerId))
            .sort((a, b) => b.g.hand.length - a.g.hand.length)[0]
            ?? qzCands.sort((a, b) => a.g.hand.length - b.g.hand.length)[0]
        if (qzPick) {
            payload.action = 'confirm'
            payload.targetIndex = qzPick.i
        }
        return
    }
    // 请君（吕伯奢）：额外回合交给最弱的敌方——参与者各摸两张并设伏，
    // 未于该回合受伤的设伏角色还会对其使用一张【杀】；没有敌方时不发动，免得砍自己人
    if (skillId === 'lvboshe_qingjun') {
        const qjPick = state.generals
            .map((g, i) => ({ g, i }))
            .filter(({ g, i }) => g.alive && i !== targetIndex && isEnemy(state, g, playerId))
            .sort((a, b) => (a.g.hp - b.g.hp) || (a.g.hand.length - b.g.hand.length))[0]
        if (qjPick) {
            payload.action = 'confirm'
            payload.targetIndex = qjPick.i
        }
        return
    }
    // 设伏（吕伯奢 / SP陈宫 / SP程昱）：扣置伏兵是纯收益，有牌就扣
    if (skillId === 'lvboshe_shefu' || skillId === 'chengong_sp_shefu' || skillId === 'chengyu_sp_shefu') {
        const total = (self?.hand.length ?? 0)
            + Object.values(self?.equip ?? {}).filter(Boolean).length
        if (total > 0) payload.action = 'confirm'
        return
    }
    // 设伏·令此牌无效：只封敌方用牌
    if (skillId === 'lvboshe_shefu_negate' || skillId === 'chengong_sp_shefu_negate'
        || skillId === 'chengyu_shefu_negate' || skillId === 'chengyu_sp_shefu_negate') {
        const user = state.generals[(ctx.shefuUserIndex as number) ?? -1]
        if (user?.alive && isEnemy(state, user, playerId)) payload.action = 'confirm'
        return
    }
    // 贲育（程昱 / SP程昱）：手牌数大于 X 时可弃牌调至 X 并对伤害来源造成 1 点伤害
    if (skillId === 'chengyu_benyu_discard' || skillId === 'chengyu_sp_benyu_discard') {
        const src = state.generals[(ctx.chengyu_benyu_sourceIndex as number) ?? -1]
        const byX = (ctx.chengyu_benyu_attackerHandCount as number) ?? 0
        if (src?.alive && self && isEnemy(state, src, playerId) && self.hand.length > byX) {
            const keepAfter = byX
            // 不为了 1 点反伤把防御牌打空；只有能留牌或可击杀残血来源时才发动
            if (keepAfter >= 1 || src.hp <= 1) payload.action = 'confirm'
        }
        return
    }
    // 贲育（SP程昱）：手牌数等于 X 时令伤害来源所有技能无效直至本回合结束，只对敌方发动
    if (skillId === 'chengyu_sp_benyu_seal') {
        const src = state.generals[(ctx.chengyu_benyu_sourceIndex as number) ?? -1]
        if (src?.alive && isEnemy(state, src, playerId)) payload.action = 'confirm'
        return
    }
    // 法恩（界陈群 / SP陈群）：令翻面/横置的角色摸一张牌，纯收益
    if (skillId === 'chenqun_sp_faen' || skillId === 'chenqun_faen') {
        // 法恩：令刚翻面/横置的角色摸一张。被翻面、横置的多半是敌人（被打控制），
        // 给对面补一张等于抵消控制收益，只在自己或队友身上发动。
        const feTarget = state.generals[(ctx[(skillId === 'chenqun_faen' ? 'chenqun_faen_targetIndex' : 'chenqun_faen_spTargetIndex')] as number) ?? -1]
        if (feTarget?.alive && !isEnemy(state, feTarget, playerId)) payload.action = 'confirm'
        return
    }
    // 别君（李婉）：①交给李婉一张手牌（队友才给）；②翻面防止伤害。
    // 翻面代价是跳过自己下个回合：这一下直接致死、或残血且团队无回复时翻面保命；
    // 血线安全且手里/队友有桃、自己有闪兜底时不吃这个代价；手牌薄、跳过回合贡献不大时翻面免伤。
    if (skillId === 'liwan_biejun') {
        if (ctx.liwan_biejun_prevent) {
            if (!self?.alive) return
            const bjAmount = (ctx.liwan_biejun_amount as number) ?? 1
            const bjHasPeach = self.hand.some(isPeach)
            const bjAllyPeach = myGenerals(state, playerId)
                .some(({ g }) => g.alive && g !== self && g.hand.some(isPeach))
            const bjHasDodge = self.hand.some(isDodge)
            // 不翻面就进濒死/阵亡：翻面保命
            if (self.hp - bjAmount <= 0) { payload.action = 'confirm'; return }
            // 残血且团队无回复（自己与队友手里都没桃）：翻面保住性命
            if (self.hp <= 1 && !bjHasPeach && !bjAllyPeach) { payload.action = 'confirm'; return }
            // 血线安全且有兜底：不翻面，保留自己回合行动权
            if (self.hp >= 2 && (bjHasPeach || bjAllyPeach || bjHasDodge)) { payload.action = 'decline'; return }
            // 其余：伤害较大，或手牌薄、跳过回合代价小 → 翻面免伤
            if (bjAmount >= 2 || self.hand.length <= 1) payload.action = 'confirm'
            return
        }
        const bjOwner = state.generals[(ctx.liwan_biejun_ownerIndex as number) ?? -1]
        if (self?.alive && self.hand.length > 0 && bjOwner?.alive
            && !isEnemy(state, bjOwner, playerId)) {
            payload.action = 'confirm'
        }
        return
    }
    // 补益（界吴国太）：濒死的是自己或队友、且其手牌中存在非基本牌时才值得交（基本牌展示无效）
    if (skillId === 'wuguotai_jie_buyi') {
        const byDying = state.generals[(ctx.wuguotai_jie_buyi_dyingIndex as number) ?? -1]
        if (byDying?.alive && byDying.hand.some(c => c.category !== CardCategory.BASIC)
            && (byDying === self || !isEnemy(state, byDying, playerId))) {
            payload.action = 'confirm'
        }
        return
    }
    // 威风（星张辽）：阳面只给敌方目标加伤（目标全是队友时不开）；阴面只挑有牌的敌人偷一张
    if (skillId === 'zhangliao_xing_weifeng') {
        if (ctx.zhangliao_xing_weifeng_yang as boolean) {
            const wfYangCands = ((ctx.zhangliao_xing_weifeng_targets as number[]) ?? [])
                .filter((i) => state.generals[i]?.alive && isEnemy(state, state.generals[i], playerId))
            if (wfYangCands.length > 0) payload.action = 'confirm'
            return
        }
        const wfCands = ((ctx.zhangliao_xing_weifeng_targets as number[]) ?? [])
            .filter((i) => state.generals[i]?.alive && isEnemy(state, state.generals[i], playerId)
                && state.generals[i].hand.length + equippedCards(state.generals[i]).length > 0)
        if (wfCands.length > 0) payload.action = 'confirm'
        return
    }
    // 龙吟（SP关平）：只帮自己/队友的【杀】补次数；红杀可回合结束摸牌，弃牌选非关键小牌；
    // 黑杀只有当前回合方还留有后续【杀】且未装连弩时才值得弃牌返还次数
    if (skillId === 'guanping_sp_longyin') {
        const ylSelf = state.generals[targetIndex]
        const ylUserIndex = Number(ctx.guanping_sp_longyin_userIndex ?? -1)
        const ylUser = state.generals[ylUserIndex]
        if (!ylSelf?.alive || !ylUser?.alive) return
        if (isEnemy(state, ylUser, playerId)) return
        const ylAll = [...ylSelf.hand, ...equippedCards(ylSelf)]
        const ylSafe = ylAll.filter((c) => !isPeach(c) && !isDodge(c) && c.name !== TrickCardName.NEGATE)
        if (ylSafe.length === 0 || ylAll.length < 2) return
        const ylRedSlash = !!ctx.guanping_sp_longyin_red
        if (ylRedSlash) {
            payload.action = 'confirm'
            return
        }
        const ylCrossbow = ylUser.equip?.weapon?.name === EquipmentCardName.CROSSBOW
        const ylExtraSlash = ylUser.hand.some((c) => isSlash(c)
            || (knowsSkill(ylUser, 'guanping_sp_yiji')
                && (c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND)))
        if (ylUserIndex === state.activeGeneralIndex && !ylCrossbow && ylExtraSlash) {
            payload.action = 'confirm'
        }
        return
    }
    // 动虚（族陈泰）：没有被闪抵消的【杀】依然造成伤害；阳形态需先选装备与移装目标，阴形态直接确认
    if (skillId === 'chentai_zu_dongxu_damage') {
        if (!self?.alive) return
        const dxYang = ctx.chentai_zu_dongxu_yang !== undefined
            ? ctx.chentai_zu_dongxu_yang !== false
            : self.dongxuYang !== false
        if (dxYang) {
            const move = chooseDongxuYangMove(state, targetIndex, playerId)
            if (!move) return
            payload.action = 'confirm'
            payload.cardIds = [move.cardId]
            payload.targetIndices = [move.targetIndex]
            return
        }
        payload.action = 'confirm'
        return
    }
    // 族陈群受伤后同机的【明典】/【革制】先后选择：优先用能触发“重铸本回合使用过牌名”的明典先找牌，
    // 否则先革制拿牌再一起明典
    if (skillId === 'chenqun_zu_damage_order') {
        if (!self?.alive) return
        const used = self.usedCardNamesThisTurn ?? []
        const mdCands = (self.hand ?? []).filter(c => c.category === CardCategory.BASIC
            && used.includes(String(c.name)))
        payload.action = mdCands.length > 0 ? 'mingdian_first' : 'gezhi_first'
        return
    }
    // 恩怨①（法正）：获得队友牌后令其摸一张是白赚；牌来自敌人则不发动
    if (skillId === 'fazheng_enyuan_gain') {
        const eyDonor = state.generals[(ctx.fazheng_jie_enyuan_donorIndex as number) ?? -1]
        if (eyDonor?.alive && !isEnemy(state, eyDonor, playerId)) payload.action = 'confirm'
        return
    }
    // 叛侵（SP孟获）：弃牌数不大于目标数时还能执行蛮王最后一项，有牌就发动
    // 高视（族杨修）：纯摸牌收益，能发动就发动
    if (skillId === 'yangbiao_zu_jiannan_opt4') {
        // 间难选项四：有锦囊优先置顶（避免失去体力）；没有锦囊只能失去体力
        const opts = (ctx.options as { action?: string }[] | undefined) ?? []
        if (opts.some((o) => o.action === 'trick_top')) payload.action = 'trick_top'
        else payload.action = 'lose_hp'
        return
    }
    if (skillId === 'yangxiu_zu_gaoshi') {
        payload.action = 'confirm'
        return
    }
    // 连破（神司马懿）：额外回合是纯收益
    if (skillId === 'simayi_shen_lianpo') {
        payload.action = 'confirm'
        return
    }
    if (skillId === 'menghuo_sp_panqin') {
        if (((ctx.menghuo_panqin_count as number) ?? 0) > 0) payload.action = 'confirm'
        return
    }
    // 突围（闪张辽）：攻击范围内有能拿牌的敌人时发动
    if (skillId === 'zhangliao_shan_tuwei') {
        const twSelf = state.generals[targetIndex]
        const twFoe = !!twSelf && state.generals.some((g, i) => g.alive && i !== targetIndex
            && isEnemy(state, g, playerId)
            && getAttackRange(twSelf, g, state.generals).inRange
            && (g.hand.length > 0 || equippedCards(g).length > 0))
        if (twFoe) payload.action = 'confirm'
        return
    }
    // 博览（钟琰）：自己发动不付体力，否则代价 1 点体力换本阶段一个随机主动技
    if (skillId === 'zhongyan_bolan') {
        const blHolder = state.generals.find((g) => g.alive && knowsSkill(g, 'zhongyan_bolan'))
        const blFree = blHolder === self
        if ((blFree || (self?.hp ?? 0) >= 2) && (self?.hand.length ?? 0) > 0) payload.action = 'confirm'
        return
    }
    // 先著（闪张郃）：弃置牌造成伤害后，能主动使用就接回来
    if (skillId === 'zhanghe_shan_xianzhu_use') {
        const xzId = ctx.zhanghe_shan_xianzhu_use_cardId as string | undefined
        const xzCard = xzId ? state.discard.find((c) => c.id === xzId) : undefined
        if (xzCard && xzCard.name !== BasicCardName.DODGE && xzCard.name !== TrickCardName.NEGATE
            && !(xzCard.name === BasicCardName.PEACH && (self?.hp ?? 0) >= (self?.maxHp ?? 0))) {
            payload.action = 'confirm'
        }
        return
    }

    // 龙胆（谋赵云）：参与协力亮出四张牌后，优先给转化后框补【桃】（回合外印桃救人），其次补【酒】/转化前框
    if (skillId === 'zhaoyun_mou_longdan') {
        if (!self?.alive) return
        const ldOpts = ((ctx.options as { action?: string }[] | undefined) ?? [])
            .map((o) => String(o.action ?? ''))
        for (const pref of ['out:peach', 'out:wine', 'in:peach', 'in:wine']) {
            if (ldOpts.includes(pref)) { payload.action = pref; return }
        }
        const ldAny = ldOpts.find((a) => a && a !== 'decline')
        if (ldAny) payload.action = ldAny
        return
    }
    // 积著（谋赵云）：协力对象亮牌 / 大于3牌伤害目标 / 置为积著牌的牌名
    if (skillId === 'zhaoyun_mou_jizhu') {
        if (!self?.alive) return
        const jzMode = String(ctx.mode ?? '')
        if (jzMode === 'jizhu_reveal') {
            const ownerIdx = Number(ctx.count ?? -1)
            const owner = state.generals[ownerIdx]
            const ids = (ctx.candidateCardIds as string[] | undefined) ?? []
            if (!owner?.alive || ids.length === 0) return
            if (isEnemy(state, owner, playerId)) {
                const partnerPile = ((self as any).zhaoyunMouJizhuCards as Card[] | undefined) ?? []
                const cardPool = [...self.hand, ...partnerPile]
                const cheapest = ids.map((id) => cardPool.find((c) => c.id === id))
                    .filter((c): c is Card => !!c)
                    .sort((a, b) => keepValue(a) - keepValue(b))[0]
                payload.cardIds = [cheapest ? cheapest.id : ids[0]]
            } else {
                // 队友发起：亮全部，尽量凑 >3 触发伤害，并推动双方龙胆蓄力
                payload.cardIds = [...ids]
            }
            payload.action = 'confirm'
            return
        }
        if (jzMode === 'jizhu_damage') {
            const cand = ((ctx.targetCandidates as number[] | undefined) ?? [])
                .map((i) => ({ i, g: state.generals[i] }))
                .filter(({ g }) => !!g?.alive && isEnemy(state, g, playerId))
                .sort((a, b) => a.g.hp - b.g.hp || a.g.hand.length - b.g.hand.length || a.i - b.i)[0]
            if (cand) {
                payload.action = 'confirm'
                payload.targetIndices = [cand.i]
            } else payload.action = 'decline'
            return
        }
        if (jzMode === 'jizhu_name') {
            const opts = ((ctx.options as { action?: string }[] | undefined) ?? [])
                .map((o) => String(o.action ?? ''))
                .filter((a) => a.startsWith('name:'))
            const partnerIdx = ((ctx.targetIndices as number[] | undefined) ?? [])[0]
            const partner = partnerIdx !== undefined ? state.generals[partnerIdx] : undefined
            if (!partner?.alive || opts.length === 0) return
            const revealIds = (ctx.zhaoyun_mou_jizhu_revealIds as string[] | undefined) ?? []
            const partnerCards = [...partner.hand, ...(((partner as any).zhaoyunMouJizhuCards as Card[] | undefined) ?? [])]
            const revealed = revealIds.map((id) => partnerCards.find((c) => c.id === id)).filter((c): c is Card => !!c)
            const pileNames = new Set((((self as any).zhaoyunMouJizhuCards as Card[] | undefined) ?? [])
                .map((c) => String(c.name)))
            const partnerEnemy = isEnemy(state, partner, playerId)
            const best = opts.map((action) => {
                const name = action.slice(5)
                const hit = revealed.filter((c) => String(c.name) === name)
                const totalValue = hit.reduce((sum, c) => sum + keepValue(c), 0)
                const newName = pileNames.has(name) ? 0 : 1
                return { action, newName, value: partnerEnemy ? totalValue : -totalValue, count: hit.length }
            }).sort((a, b) => b.newName - a.newName || b.value - a.value
                || b.count - a.count || a.action.localeCompare(b.action))[0]
            if (best) payload.action = best.action
            return
        }
        return
    }
    // 抚宁（SP赵俨）：能用现有手牌直接秉纪就先不摸牌打散同花色；前两次净赚牌，
    // 第三次起只在手牌卡同一花色且超过本次弃牌数时过牌换花色
    if (skillId === 'zhaoyan_sp_funing') {
        if (!self?.alive) return
        const used = self.funingTurn === state.turnSerial ? (self.funingCount ?? 0) : 0
        const phaseKey = currentPhaseKey(state)
        const hand = self.hand
        const mono = hand.length > 0 && hand.every((c) => String(c.suit) === String(hand[0].suit))
        const usedSuits = self.bingjiPhaseKey === phaseKey ? (self.bingjiSuits ?? []) : []
        const suitReady = mono && !usedSuits.some((s) => String(s) === String(hand[0].suit))
        const canSlash = suitReady && state.generals.some((g) => g.alive && g !== self
            && isEnemy(state, g, playerId) && getAttackRange(self, g, state.generals).inRange)
        const canPeach = suitReady && state.generals.some((g) => g.alive && g !== self
            && !isEnemy(state, g, playerId) && g.hp < g.maxHp)
        if (canSlash || canPeach) return
        const nextX = used + 1
        if (used < 2) {
            payload.action = 'confirm'
            return
        }
        // 第三次（X=3）：卡死单花色且手牌多于弃牌数时，用抚宁过滤找新花色；之后不再白亏牌
        if (used === 2 && mono && hand.length > nextX) payload.action = 'confirm'
        return
    }
    // 同协②（赵俨）：只替己方挡下可能致命或残血的伤害
    if (skillId === 'zhaoyan_tongxie_damage') {
        const txTarget = state.generals[(ctx.zhaoyan_tongxie_damage_targetIndex as number) ?? -1]
        const txAmount = (ctx.zhaoyan_tongxie_damage_amount as number) ?? 1
        if (txTarget?.alive && !isEnemy(state, txTarget, playerId)
            && (txTarget.hp - txAmount <= 0 || txTarget.hp <= 2)) {
            payload.action = 'confirm'
        }
        return
    }

    // 王越·试锋：只对敌方伤害牌反击；改目标仅在敌方使用且自己能承受决斗时接受
    if (skillId === 'wangyue_shifeng') {
        const stage = ctx.wangyue_shifeng_stage
        const wyCaster = state.generals[(ctx.wangyue_shifeng_caster_index as number) ?? -1]
        if (!self?.alive || !wyCaster?.alive) return
        if (!isEnemy(state, wyCaster, playerId)) return
        if (stage === 'back_duel') {
            payload.action = 'confirm'
        } else if (stage === 'retarget') {
            if ((self.hp ?? 0) > 1 || self.hand.some(isSlash)) payload.action = 'confirm'
        }
        return
    }
    // 王越·剑道③：目标有基本牌且能响应（手里有【闪】）或濒死时才弃基本牌换响应资格
    if (skillId === 'wangyue_jiandao') {
        if (ctx.wangyue_jiandao_stage !== 'slash_choice' || !self?.alive) return
        const hasBasic = self.hand.some(c => c.category === CardCategory.BASIC)
        const hasDodge = self.hand.some(isDodge)
        if (hasBasic && (hasDodge || self.hp <= 1)) payload.action = 'discard_basic'
        else payload.action = 'no_dodge'
        return
    }

    // 陈情（SP蔡文姬）：每轮限一次；己方濒死必救，敌方濒死仍可当队友四牌制衡，但必须有可指定的己方队友
    if (skillId === 'caiwenji_sp_chenqing') {
        if (!self?.alive) return
        if (self.chenqingRound !== undefined && self.chenqingRound === (state.roundSerial ?? 0)) return
        const cqDying = state.generals[(ctx.caiwenji_sp_chenqing_dyingIndex as number) ?? -1]
        if (!cqDying) return
        const cqAllyTarget = state.generals.some(g => g.alive && g !== self && g !== cqDying
            && !isEnemy(state, g, playerId))
        if (cqAllyTarget) payload.action = 'confirm'
        return
    }
    // 默识（SP蔡文姬）：高效牌优先复制；残血/只握防御牌时不为普通杀打空防御
    if (skillId === 'caiwenji_sp_moshi') {
        if (!self?.alive) return
        const msList = self.moshiCards ?? []
        const msStage = (ctx.caiwenji_sp_moshi_stage as number) ?? 0
        const msEntry = msList[msStage]
        if (!msEntry) return
        const msHasCard = self.hand.length > 0 || equippedCards(self).length > 0
        if (!msHasCard) return
        const msKey = new Set<string>([
            TrickCardName.DRAW_TWO, TrickCardName.STEAL, TrickCardName.DISMANTLE,
            TrickCardName.NEGATE, TrickCardName.PEACH_GARDEN, TrickCardName.HARVEST,
        ])
        if (msKey.has(String(msEntry.name))) { payload.action = 'confirm'; return }
        const msDefensive = self.hand.filter(c => isDodge(c) || isPeach(c)).length
        const msSpare = self.hand.length - msDefensive + equippedCards(self).length
        if (msSpare === 0 && (self.hp <= 1 || self.hand.length <= 2)) return
        payload.action = 'confirm'
        return
    }
    // 缮甲（曹纯）：有装备或废牌可弃时发动；全是关键牌且无装备可弃时跳过
    if (skillId === 'caochun_shanjia') {
        if (!self?.alive) return
        const szX = Number(ctx.caochun_shanjia_discardCount ?? 0) || 0
        if (szX <= 0) { payload.action = 'confirm'; return }
        const szHasEquip = self.hand.some(c => c.category === CardCategory.EQUIPMENT)
        const szAllKey = self.hand.length > 0 && self.hand.every(c => keepValue(c, self) >= 7)
        if (!szHasEquip && szAllKey && self.hand.length <= 2) return
        payload.action = 'confirm'
        return
    }

    // 蜜饴（曹轶）：能击杀 1 血敌人时先伤害（死亡后结束阶段不再回血）；否则给受伤队友回血，结束伤害仍可承受
    if (skillId === 'caoyi_miyi') {
        if (!self?.alive) return
        const myCands = ((ctx.targetCandidates as number[] | undefined) ?? (ctx.candidateIndices as number[] | undefined) ?? [])
            .filter(i => state.generals[i]?.alive)
        const myOpts = ((ctx.options as { action?: string }[] | undefined) ?? []).map(o => o.action)
        const miyiKill = myCands.filter(i => isEnemy(state, state.generals[i], playerId) && state.generals[i].hp <= 1)
        if (myOpts.includes('miyi_damage') && miyiKill.length > 0) {
            payload.action = 'miyi_damage'
            payload.targetIndices = miyiKill
            return
        }
        const miyiHeal = myCands.filter(i => !isEnemy(state, state.generals[i], playerId)
            && state.generals[i].hp < state.generals[i].maxHp && state.generals[i].hp > 1)
        if (myOpts.includes('miyi_heal') && miyiHeal.length > 0) {
            payload.action = 'miyi_heal'
            payload.targetIndices = miyiHeal
            return
        }
        return
    }
    // 寅君（曹轶）：只对敌方目标追加无来源杀；残血时别把次数浪费在硬目标上
    if (skillId === 'caoyi_yinjun') {
        if (!self?.alive) return
        const yjOwner = state.generals[(ctx.caoyi_yinjun_owner as number) ?? targetIndex] ?? self
        const yjTarget = state.generals[(ctx.caoyi_yinjun_target as number) ?? -1]
        if (!yjOwner?.alive || !yjTarget?.alive || !isEnemy(state, yjTarget, playerId)) return
        if (yjOwner.hp <= 1 && yjTarget.hp > 2 && yjTarget.hand.length > 0) return
        payload.action = 'confirm'
        return
    }
    // 放权（界刘禅）：队友有行动空间时跳过出牌阶段换额外回合；自己手牌全无输出也可放心跳过
    if (skillId === 'liushan_jie_fangquan_skip') {
        if (!self?.alive) return
        const lsqAllies = state.generals.filter(g => g.alive && g !== self
            && !isEnemy(state, g, playerId))
        const lsqHasOffense = self.hand.some(c => isSlash(c) || c.category === CardCategory.TRICK)
        if (lsqAllies.length > 0 && (!lsqHasOffense || self.hp <= 2)) payload.action = 'confirm'
        return
    }
    // 遁世（管宁）：按缺口选基本牌——残血/低血优先桃，缺输出且攻击范围内有敌人转杀，
// 否则补闪/酒；牌名删除由后续防伤选项决定
    if (skillId === 'guanning_dunshi') {
        if (!self?.alive) return
        const gnOpts = ((ctx.options as { action?: string }[] | undefined) ?? []).map(o => String(o.action ?? ''))
        const gnHas = (n: string) => gnOpts.includes(n)
        const gnEnemyInRange = state.generals.some(g => g.alive && isEnemy(state, g, playerId)
            && getAttackRange(self, g, state.generals).inRange)
        if (self.hp < self.maxHp && self.hp <= 2 && gnHas('桃')) payload.action = '桃'
        else if (gnHas('杀') && gnEnemyInRange) payload.action = '杀'
        else if (self.hp < self.maxHp && gnHas('桃')) payload.action = '桃'
        else if (gnHas('闪') && !self.hand.some(isDodge)) payload.action = '闪'
        else if (gnHas('酒')) payload.action = '酒'
        else if (gnHas('闪')) payload.action = '闪'
        else if (gnHas('桃')) payload.action = '桃'
        return
    }
    // 遁世防伤选项（管宁）：队友/自己将受伤优先防止；敌方目标不防止（选 23），
    // 残血时避开减体力上限选项；删牌名尽量不删桃/杀等关键基本牌
    if (skillId === 'guanning_dunshi_damage') {
        if (!self?.alive) return
        const gdOpts = ((ctx.options as { action?: string }[] | undefined) ?? []).map(o => String(o.action ?? ''))
        const gdHas = (a: string) => gdOpts.includes(a)
        const gdTarget = state.generals[Number(ctx.guanning_dunshi_target ?? -1)]
        const gdAttacker = state.generals[Number(ctx.guanning_dunshi_attacker ?? -1)]
        const gdTargetFriend = !!gdTarget?.alive && !isEnemy(state, gdTarget, playerId)
        const gdAttackerFriend = !!gdAttacker?.alive && !isEnemy(state, gdAttacker, playerId)
        const gdCardName = String(ctx.guanning_dunshi_card_name ?? '')
        const gdKeyName = gdCardName === '桃' || gdCardName === '杀'
        let gdPref: string
        if (gdTargetFriend) {
            if (gdAttackerFriend && self.maxHp >= 3) gdPref = '12'
            else if (gdKeyName && self.maxHp >= 3) gdPref = '12'
            else gdPref = '13'
        } else {
            gdPref = self.maxHp >= 3 ? '23' : '13'
        }
        if (gdHas(gdPref)) payload.action = gdPref
        else if (gdHas('13')) payload.action = '13'
        else if (gdHas('12')) payload.action = '12'
        else if (gdHas('23')) payload.action = '23'
        return
    }
    // 遁世技能三选一（管宁）：由管宁本人选择令目标获得的技能——给队友挑强发动/防御技，
    // 给敌方挑收益最低的技能，不让敌方拿到集智/智迟这类关键技能
    if (skillId === 'guanning_dunshi_grant_skill') {
        if (!self?.alive) return
        const gsAttacker = state.generals[Number(ctx.guanning_dunshi_attacker ?? -1)]
        const gsOpts = ((ctx.options as { action?: string }[] | undefined) ?? [])
            .map(o => String(o.action ?? ''))
            .filter(a => a.startsWith('skill:'))
        if (gsOpts.length === 0) return
        const gsAlly = !!gsAttacker?.alive && !isEnemy(state, gsAttacker, playerId)
        const gsRank: Record<string, number> = {
            huangyueying_jizhi: 100, huangyueying_jie_jizhi: 98, lusu_jing_zhimeng: 90,
            xunyou_zhiyu: 88, xunyou_jie_zhiyu: 86, guanyu_jie_yijue: 84, guanyu_zhongyi: 82,
            taishici_tianyi: 80, liubei_jie_rende: 78, yanghu_chongxin: 74, zhangjiao_zhi_zhongxin: 72,
            chengong_zhichi: 70, chengong_jie_zhichi: 68, gongsunzan_yicong: 64,
            caochong_shu_renxin: 62, caochong_renxin: 60, luotong_renzheng: 20,
            zhangxuan_tongli: 22, caosong_lilu: 24, taoqian_yixiang: 30,
            ganfuren_zhijie: 32, zhongyu_zhidui: 34, jiangqin_shangyi: 36,
            mouzhangxiu_haoyi: 38, zhouchu_yilie: 40, liuzhang_mou_renshan: 42,
        }
        const gsScore = (a: string) => gsRank[a.slice('skill:'.length)] ?? 10
        const gsPick = [...gsOpts].sort((a, b) => gsAlly
            ? gsScore(b) - gsScore(a) || a.localeCompare(b)
            : gsScore(a) - gsScore(b) || a.localeCompare(b))[0]
        payload.action = gsPick
        return
    }
    // 观微（潘濬）：只给队友补牌与额外出牌阶段，敌方回合不发动；弃牌只交废牌/冗余，
    // 不拆桃/闪/无懈与关键装备，手牌紧张宁可不发动
    if (skillId === 'panjun_guanwei') {
        if (!self?.alive) return
        const gwTarget = state.generals[Number(ctx.panjun_guanwei_targetIndex ?? -1)]
        if (!gwTarget?.alive || isEnemy(state, gwTarget, playerId)) return
        const gwPool = [...self.hand, ...equippedCards(self)]
        const gwSafe = gwPool.filter(c => !isPeach(c) && !isDodge(c) && c.name !== TrickCardName.NEGATE
            && (c.category !== CardCategory.EQUIPMENT || keepValue(c) <= 45))
        if (gwSafe.length > 0) payload.action = 'confirm'
        return
    }
    // 界周妃：箜声（扣置当前回合角色牌）与良姻两段都要挑对阵营，不能见触发就确认。
    if (skillId === 'zhoufei_kongsheng') {
        const ksHolder = state.generals[Number(ctx.zhoufei_kongsheng_holderIndex ?? -1)]
        if (self?.alive && ksHolder?.alive && (ksHolder.hand.length > 0 || equippedCards(ksHolder).length > 0)) {
            payload.action = 'confirm'
        }
        return
    }
    // 双雄（界颜良文丑）：手里两种颜色都有才弃一色、留另一色当【决斗】；同色/单张时机不好可放弃
    if (skillId === 'yanliang_shuangxiong') {
        const sxHand = self?.hand ?? []
        const sxReds = sxHand.filter((c) => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND).length
        const sxBlacks = sxHand.length - sxReds
        if (self?.alive && sxReds > 0 && sxBlacks > 0) payload.action = 'confirm'
        else payload.action = 'decline'
        return
    }
    if (skillId === 'zhoufei_kongsheng_end') {
        const ksHolder = state.generals[Number(ctx.zhoufei_kongsheng_holderIndex ?? -1)]
        if (self?.alive && (ksHolder?.kongshengCardIds?.length ?? 0) > 0) payload.action = 'confirm'
        return
    }
    if (skillId === 'zhoufei_liangyin_out') {
        if (!self?.alive) return
        const hasAlly = state.generals.some(g => g.alive && g !== self && !isEnemy(state, g, playerId)
            && g.hand.length > self.hand.length)
        if (hasAlly) payload.action = 'confirm'
        return
    }
    if (skillId === 'zhoufei_liangyin_in') {
        if (!self?.alive) return
        const hasFoe = state.generals.some(g => g.alive && g !== self && isEnemy(state, g, playerId)
            && g.hand.length < self.hand.length)
        if (hasFoe) payload.action = 'confirm'
        return
    }
    // 新批次：谟猷选一种花色弃置（选当前手牌最少/最不值钱的花色）
    if (skillId === 'xuyou_mou_mouyou') {
        if (!self?.alive) return
        const moOpts = ((ctx.options as { action?: string; disabled?: boolean }[] | undefined) ?? [])
            .map(o => String(o.action ?? ''))
            .filter(a => ['♠', '♣', '♥', '♦'].includes(a))
        if (moOpts.length > 0) {
            const moScore = (suit: string) => {
                const cards = self.hand.filter((c) => c.suit === suit)
                if (cards.length === 0) return 1e9
                const cost = cards.reduce((sum, c) => sum + keepValue(c, self), 0)
                return -cards.length * 1000 - cost
            }
            const best = [...moOpts].sort((a, b) => moScore(b) - moScore(a))[0]
            if (best) payload.action = best
        }
        return
    }
    // 顺机：摸 1/2 张并交给目标等量张；目标为敌人且手牌名可掏空时选 2，否则 1
    if (skillId === 'dongzhao_mou_shunji') {
        if (!self?.alive) return
        const sjOpts = ((ctx.options as { action?: string }[] | undefined) ?? [])
            .map(o => String(o.action ?? ''))
        const sjTarget = state.generals[Number(ctx.dongzhao_mou_shunji_target ?? -1)]
        if (!sjTarget?.alive) return
        if (sjOpts.includes('2') && self.hand.length >= 2 && isEnemy(state, sjTarget, playerId)) payload.action = '2'
        else if (sjOpts.includes('1')) payload.action = '1'
        return
    }
    // 愎果：摸牌阶段结束时弃一牌换三类别牌，手牌与牌堆都允许时发动
    if (skillId === 'pangji_biguo') {
        if (self?.alive && self.hand.length > 0 && state.deck.length > 0) payload.action = 'confirm'
        return
    }
    // 愎果②：成为牌目标后的迸点询问，手牌可用时发动
    if (skillId === 'pangji_biguo_pindian_ask') {
        if (self?.alive && self.hand.length > 0) payload.action = 'confirm'
        return
    }
    // 斗誉：比较双方拼点牌，自己的牌更小才交换（交换后更大才可能赢）
    if (skillId === 'pangji_douyu') {
        if (!self?.alive || !state.pindian) return
        const pin = state.pindian
        const side = String(ctx.pangji_douyu_side ?? '')
        const mine = side === 'initiator'
            ? pin.extra?.douyuInitiatorCard
            : pin.extra?.douyuOpponentCard
        const other = side === 'initiator'
            ? pin.extra?.douyuOpponentCard
            : pin.extra?.douyuInitiatorCard
        if (mine && other && Number((mine as Card).value ?? 0) < Number((other as Card).value ?? 0)) {
            payload.action = 'confirm'
        }
        return
    }
    // 效竭：令此【杀】对自己不可响应；手里没有【闪】时无额外损失，直接发动
    if (skillId === 'tianfeng_mou_xiaojie') {
        if (!self?.alive) return
        if (!self.hand.some(isDodge) || self.hp >= 2) payload.action = 'confirm'
        return
    }
    // 效竭结算：有上一张普通锦囊且属进攻类时视为使用，否则摸一张牌
    if (skillId === 'tianfeng_mou_xiaojie_resolve') {
        if (!self?.alive) return
        const xjLast = String(ctx.tianfeng_mou_xiaojie_last ?? '')
        const xjOffensive = ['决斗', '火攻', '过河拆桥', '顺手牵羊', '借刀杀人', '铁索连环', '无中生有', '南蛮入侵', '万箭齐发']
        const xjOpts = ((ctx.options as { action?: string }[] | undefined) ?? []).map(o => String(o.action ?? ''))
        if (xjLast && xjOpts.includes('trick') && xjOffensive.includes(xjLast)) payload.action = 'trick'
        else if (xjOpts.includes('draw')) payload.action = 'draw'
        else if (xjOpts.includes('trick')) payload.action = 'trick'
        return
    }
    // 乱斗版扩展（二）：无额外代价、只有收益的时机技直接确认
    // 注意：带 options 的技能不要放进来（xunyu_jieming / zhangzhao_guzheng / sunluyu_mumu /
    // simayi_shen_jizhi 会由默认分支走 pickSkillOption；硬报 confirm 会落成无效选项并放弃）
    const aiAutoConfirm = new Set([
        'xunyu_jieming_draw', 'caoren_jiewei_front', 'xiahouyuan_shebian',
        'wujing_heji',
        'xunyu_quhu', 'taishici_tianyi', 'gaoshun_xianzhen', 'zhurong_lierend',
        'lusu_haoshi', 'zhoufei_kongsheng', 'caoren_jushou',
        'xiahoudun_qingjian',
        'zhoufei_liangyin_out', 'zhoufei_liangyin_in',
        'sunshangxiang_jie_xiaoji', 'taishici_hanzhan_gain',
        'guanqiujian_hongju',
        // 乱斗版扩展（九）：纯收益时机技
        'hetaihou_qiluan',
        'chengyu_benyu_draw', 'chengyu_sp_benyu_draw', 'xizhicai_chouce',
        'liuxie_tianming', 'liuxie_tianming_other', 'shamoke_jili', 'chenlin_bifa',
        // 乱斗扩充：拒战两段都是纯收益；周旋把牌置于武将牌上换后续摸牌
        'yanyan_jie_juzhan', 'zhanghe_sp_zhouxuan',
        // 族王氏：沉雅 / 简远只花重铸换牌，直接发动
        'wanghun_zu_chenya', 'wanglun_zu_jianyuan',
        // 新增武将：调度 / 调度给牌后使用 / 典财 / 弼政 / 澜疆都是纯收益
        'lvfan_diaodu', 'lvfan_diaodu_use', 'lvfan_diancai',
        'sunshao_bizheng', 'wuyan_lanjiang',
        // 周不疑：四论摸四再放回四张，只有收益
        'zhoubuyi_silun',
        // 界曹植：落英白拿判定/弃置牌；酒诗翻面回正面并摸锦囊（濒死那一问是保命）
        'caozhi_jie_luoying', 'caozhi_jie_jiushi_flip', 'caozhi_jie_jiushi_wine',
        // 贤膺结束阶段视为使用（印牌）白拿；贤膺发动本身已由上方分支按血线/次数止损
        'qinlang_xianying_end', 'jianggan_weicheng', 'zhaoyan_tongxie',
        // 新增武将：耽意按相同目标补牌，纯收益
        'xizheng_danyi',
        // 界步练师：死亡时对结束阶段指定的角色再次发动追忆，纯收益
        'bulianshi_zhuiyi_die',
        // 羊徽瑜：劝封②是濒死时的保命手段（加2体力上限并回复4点），能发就发
        'yanghuiyu_quanfeng',
        // 李丰 / 李严：辅汉是限定技纯收益（输粮两段改由各自分支按目标是否己方判定）
        'liyan_fuhan',
        // 谋郭嘉：遗计②每轮首次濒死摸两张并可再分牌，没有代价，一律发动
        'guojia_mou_yiji_dying',
        // 界夏侯渊：整辎回 1 点体力并复原武将牌，没有代价，一律发动
        'xiahouyuan_zhengzi',
        // SP关羽：武圣②展示目标手牌换本阶段无距离/不计次数的【杀】，净赚
        'guanyu_sp_wusheng',
        // 卫兹：烈节弃至多三张重摸并拆伤害来源，净赚
        'weizi_liejie',
        // 界孟获：再起令至多 X 名角色摸牌或回复体力，团队收益
        'menghuo_jie_zaiqi',
    ])
    // 绝烈（闪孙坚）：目标空手/空装备时 1 张废牌即必加伤；否则优先选能凑成较高牌型且代价低的牌组，
    // 不为了小牌型弃光手牌（除非目标已到斩杀线）。
    if (skillId === 'sunjian_shan_juelie') {
        const jlMax = Math.max(1, Math.min(5, Number(ctx.sunjian_shan_juelie_max ?? 5)))
        const jlPool = [...(self?.hand ?? []), ...equippedCards(self)]
        if (!self?.alive || jlPool.length === 0) return
        const jlTargets = ((ctx.sunjian_shan_juelie_targetIndices as number[] | undefined) ?? [])
            .map((i) => state.generals[i])
            .filter((g) => !!g?.alive && g !== self)
        const jlAreaCount = (g: NonNullable<typeof self>) => g.hand.length + equippedCards(g).length
        const jlCheapest = [...jlPool].sort((a, b) => keepValue(a, self) - keepValue(b, self))[0]
        if (jlTargets.some((g) => jlAreaCount(g) === 0)) {
            payload.action = 'confirm'
            payload.cardIds = [jlCheapest.id]
            return
        }
        const jlMinTargetPool = jlTargets.length > 0
            ? Math.min(...jlTargets.map((g) => jlAreaCount(g))) : 1
        const jlCap = Math.max(1, Math.min(jlMax, jlPool.length, Math.max(1, jlMinTargetPool)))
        const jlLethal = jlTargets.some((g) => g.hp <= 1)
        let jlBest: Card[] = [jlCheapest]
        let jlBestScore = 55 - keepValue(jlCheapest, self) * 0.15
        const jlWalk = (start: number, picked: Card[]): void => {
            if (picked.length > 0) {
                const cost = picked.reduce((sum, c) => sum + keepValue(c, self), 0)
                const keyPenalty = picked.filter((c) => isPeach(c) || isDodge(c)
                    || c.name === TrickCardName.NEGATE).length * 30
                let score = picked.length === 1
                    ? 55 - cost * 0.15
                    : pokerCategory(picked) * 150 - cost * 0.2 - (picked.length - 1) * 8 - keyPenalty
                if (picked.length === jlPool.length && !jlLethal) score -= 25
                if (score > jlBestScore) {
                    jlBestScore = score
                    jlBest = [...picked]
                }
            }
            if (picked.length >= jlCap) return
            for (let i = start; i < jlPool.length; i++) {
                picked.push(jlPool[i])
                jlWalk(i + 1, picked)
                picked.pop()
            }
        }
        jlWalk(0, [])
        payload.action = 'confirm'
        payload.cardIds = jlBest.map((c) => c.id)
        return
    }
    // 荐降（蒯良蒯越）：手牌最少的并列候选里有己方就发动，只有敌方手牌最少时不给对面补牌
    if (skillId === 'kuailiang_jiandjiang') {
        const jjAlive = state.generals.filter(g => g.alive)
        if (jjAlive.length > 0) {
            const jjMin = Math.min(...jjAlive.map(g => g.hand.length))
            const jjMinPool = jjAlive.filter(g => g.hand.length === jjMin)
            payload.action = jjMinPool.some(g => !isEnemy(state, g, playerId)) ? 'confirm' : 'decline'
        }
        return
    }
    if (aiAutoConfirm.has(skillId)) {
        payload.action = 'confirm'
        return
    }
    // 涅槃（界庞统）：限定技，濒死时弃置全部区域牌换 3 点体力与【覆火】—— 手里还有【桃】就先吃桃，留住限定技
    if (skillId === 'pangtong_jie_niepan') {
        if (!(self?.hand ?? []).some(isPeach)) payload.action = 'confirm'
        return
    }
    // 命定（张裕）：限定技，濒死时接管并清空技能——手里还有【桃】就先吃桃，留住限定技
    if (skillId === 'zhangyu_mingding') {
        if (!(self?.hand ?? []).some(isPeach)) payload.action = 'confirm'
        return
    }
    // 覆火（界庞统）：改为火焰伤害能触发自己的摸牌，目标是敌方就改
    if (skillId === 'pangtong_jie_fuhuo_convert') {
        const fuhuoVictim = state.generals[(ctx.pangtong_jie_fuhuo_targetIndex as number) ?? -1]
        if (fuhuoVictim?.alive && isEnemy(state, fuhuoVictim, playerId)) payload.action = 'confirm'
        return
    }
    // 连环（界庞统）：只给伤害类牌增加连环状态的敌方目标
    if (skillId === 'pangtong_jie_lianhuan') {
        const lianhuanCands = (ctx.candidateIndices as number[] | undefined) ?? []
        const lianhuanFoes = lianhuanCands.filter(i => isEnemy(state, state.generals[i], playerId))
        if (lianhuanFoes.length > 0) {
            payload.action = 'confirm'
            payload.targetIndices = lianhuanFoes
        }
        return
    }
    // 激昂（孙策 / 界孙策）：没有额外代价，发动
    if (skillId === 'sunce_jiang' || skillId === 'sunce_jie_jiang') {
        payload.action = 'confirm'
        return
    }
    // 复难（薛综）：第一步拿响应牌总是发动；强化版第二步是否回赠原牌按敌我判断
    if (skillId === 'xuezong_funan') {
        payload.action = 'confirm'
        return
    }
    if (skillId === 'xuezong_funan_give') {
        const responderIdx = (ctx.xuezong_funan_responderIndex as number) ?? -1
        const responder = state.generals[responderIdx]
        payload.action = responder && !isEnemy(state, responder, playerId) ? 'confirm' : 'decline'
        return
    }
    // 鸡肋（杨修）：声明伤害来源手牌中数量最多的一类，限制其下回合行动；来源是队友则放弃
    if (skillId === 'yangxiu_jilei') {
        const sourceIdx = (ctx.attackerGeneralIndex as number | undefined) ?? -1
        const source = state.generals[sourceIdx]
        if (!source?.alive || !isEnemy(state, source, playerId) || source.hand.length === 0) {
            payload.action = 'decline'
            return
        }
        const counts: Record<string, number> = { basic: 0, trick: 0, equipment: 0 }
        for (const c of source.hand) {
            if (c.category === CardCategory.BASIC) counts.basic++
            else if (c.category === CardCategory.TRICK) counts.trick++
            else if (c.category === CardCategory.EQUIPMENT) counts.equipment++
        }
        const order: Array<'basic' | 'trick' | 'equipment'> = ['basic', 'trick', 'equipment']
        const best = order.sort((a, b) => counts[b] - counts[a])[0]
        payload.action = counts[best] > 0 ? best : 'decline'
        return
    }
    // 王粲：散文 / 七哀无代价纯收益；登楼初始确认发动（后续选牌/借刀目标走选项 AI）
    if (skillId === 'wangcan_sanwen' || skillId === 'wangcan_qiai') {
        payload.action = 'confirm'
        return
    }
    if (skillId === 'wangcan_denglou') {
        const stage = String(ctx.wangcan_denglou_stage ?? 'initial')
        if (stage === 'initial') {
            payload.action = 'confirm'
        } else if (ctx.wangcan_denglou_borrowPairs && Array.isArray(ctx.wangcan_denglou_borrowPairs)) {
            const first = ctx.wangcan_denglou_borrowPairs[0]
            if (Array.isArray(first) && first.length >= 2) payload.action = `pair:${first[0]}:${first[1]}`
        } else if (Array.isArray(ctx.wangcan_denglou_remaining)) {
            const first = (ctx.wangcan_denglou_remaining as { id?: string }[])[0]
            if (first?.id) payload.action = `use:${first.id}`
        }
        return
    }
    // 澜疆（吾彦）：自己或队友受益才响应
    if (skillId === 'wuyan_lanjiang_ask') {
        const ljOwner = state.generals[(ctx.wuyan_lanjiang_ownerIndex as number) ?? -1]
        if (ljOwner?.alive && !isEnemy(state, ljOwner, playerId)) payload.action = 'confirm'
        return
    }
    // 帼武（吕玲绮）：展示手牌按类别数获得效果，无代价必发（含从弃牌堆拿回【杀】）
    if (skillId === 'lvlingqi_guowu') {
        if (self?.alive) payload.action = 'confirm'
        return
    }
    // 图射（刘焉）/ 星卜（谯周）：无额外代价的纯收益
    if (skillId === 'liuyan_tuyi' || skillId === 'qiaozhou_xingbu') {
        payload.action = 'confirm'
        return
    }
    // 新增武将：等力（体力相等摸一张）/ 尊嫡的移动装备，都是纯收益
    if (skillId === 'gaolan_dengli' || skillId === 'cuiyan_zundi_move') {
        payload.action = 'confirm'
        return
    }
    // 革制（族陈群）：伤害来源是敌人、且自己有牌可弃时发动
    if (skillId === 'chenqun_zu_gezhi') {
        const gzSource = state.generals[(ctx.chenqun_zu_gezhi_sourceIndex as number) ?? -1]
        if (gzSource?.alive && isEnemy(state, gzSource, playerId)
            && (self?.hand.length ?? 0) + equippedCards(self).length >= 1) {
            payload.action = 'confirm'
        }
        return
    }
    // 明典（族陈群）：有可重铸基本牌就确认（实际候选由引擎按每轮每个牌名限一次筛过）
    if (skillId === 'chenqun_zu_mingdian') {
        if ((self?.hand ?? []).some(c => c.category === CardCategory.BASIC)) {
            payload.action = 'confirm'
        }
        return
    }
    // 雅俊②（崔琰）：手牌不至于打空时拼点
    if (skillId === 'cuiyan_yajun') {
        if ((self?.hand.length ?? 0) >= 2) payload.action = 'confirm'
        return
    }
    // 利驭（界吕布）：目标有非装备牌时拿牌不触发决斗；只有装备牌时不值得冒险
    if (skillId === 'lvbu_jie_liyu') {
        const liyuVictim = state.generals[(ctx.lvbu_liyu_targetIndex as number) ?? -1]
        const safe = !!liyuVictim && (liyuVictim.judgeZone.length > 0
            || liyuVictim.hand.some(c => c.category !== CardCategory.EQUIPMENT))
        if (safe) payload.action = 'confirm'
        return
    }
    if (skillId === 'lusu_jing_zhimeng') {
        // 智盟：优先与敌人换牌，把废牌塞过去（见 zhimengTarget）
        const zmPick = zhimengTarget(state, playerId, targetIndex, (ctx.candidateIndices as number[]) ?? [])
        if (zmPick !== undefined) payload.action = 'confirm'
        return
    }
    // 馈珠（李肃）：选定任意其他角色把手牌补至其手牌数（至多五张），然后移珠或令其造成伤害
    if (skillId === 'lisu_kuizhu') {
        const kzSelf = state.generals[targetIndex]
        const kzTarget = ((ctx.candidateIndices as number[]) ?? [])
            .map((i) => state.generals[i])
            .filter((g) => g?.alive)
            .sort((a, b) => {
                const aAlly = !isEnemy(state, a, playerId) ? 1 : 0
                const bAlly = !isEnemy(state, b, playerId) ? 1 : 0
                return bAlly - aAlly || b.hand.length - a.hand.length
            })[0]
        if (kzSelf && kzTarget) {
            const cap = Math.min(5, kzTarget.hand.length)
            const drawGain = Math.max(0, cap - kzSelf.hand.length)
            const canDamage = state.generals.some((g) => g.alive && g !== kzTarget
                && isEnemy(state, g, playerId) && getAttackRange(kzTarget, g, state.generals).inRange)
            if (drawGain > 0 || (kzSelf.pearlMarks ?? 0) > 0 || canDamage) payload.action = 'confirm'
        }
        return
    }
    if (skillId === 'doudizhu_feiyang' || skillId === 'huanle_feiyang') {
        // 飞扬：用两张最废的手牌换掉一张判定牌；濒死时不能把最后一张桃当废牌弃掉
        const fySelf = self
        if (fySelf && fySelf.judgeZone.length > 0 && fySelf.hand.length >= 2) {
            const junk = [...fySelf.hand].sort((a, b) => keepValue(a) - keepValue(b))
            const peaches = fySelf.hand.filter(isPeach).length
            const overflow = fySelf.hand.length - getHandLimit(fySelf, state.generals)
            const wouldDiscardPeach = junk.slice(0, 2).some(isPeach)
            if (!isWeak(fySelf) || !wouldDiscardPeach || peaches > 1 || overflow > 1) {
                payload.action = 'confirm'
            }
        }
        return
    }
    // 乱斗版扩展（七）：新增武将的发动决策
    if (skillId === 'hanhaoshihuan_shenduan') {
        // 慎断：至少要有可合法放置【兵粮寸断】的敌方目标且其判定区未有同名兵粮，才转化黑色牌
        const sdFoes = state.generals.filter(g => g.alive && g !== self && isEnemy(state, g, playerId)
            && !(g.judgeZone ?? []).some(c => c.name === TrickCardName.SUPPLY_SHORTAGE))
        if (sdFoes.length > 0) payload.action = 'confirm'
        return
    }
    if (skillId === 'zhaoyun_shan_zhendan_draw' || skillId === 'caoang_kangkai'
        || skillId === 'caoang_kangkai_use' || skillId === 'zhangjiao_jie_leiji') {
        payload.action = 'confirm'
        return
    }
    if (skillId === 'ganning_sp_fenwei') {
        // 奋威（SP甘宁）：结束阶段可用本回合进弃牌堆的【杀】，有敌人就确认，由目标 AI 选敌人
        const fwFoes = state.generals.filter(g => g.alive && isEnemy(state, g, playerId))
        if (fwFoes.length > 0) payload.action = 'confirm'
        return
    }
    if (skillId === 'hanhaoshihuan_yonglue') {
        // 勇略：先判敌我，再按目标是否在自己攻击范围内决定结算走向：
        // 队友（范围内拆延时+摸1 保人；范围外会变杀打队友，放弃）
        // 敌方（范围内只摸1还替对方拆了延时，放弃；范围外视为免费【杀】，确认压制）
        const ylOwner = self
        const ylJudging = state.generals[ctx.hanhaoshihuan_yonglue_targetIndex as number]
        if (!ylOwner?.alive || !ylJudging?.alive) return
        const ylInRange = getAttackRange(ylOwner, ylJudging, state.generals).inRange
        if (!isEnemy(state, ylJudging, playerId)) {
            if (ylInRange) payload.action = 'confirm'
            return
        }
        if (ylInRange) return
        // 空城等禁止成为【杀】目标的敌人不白弃延时牌
        if (ylJudging.hand.length === 0 && knowsSkill(ylJudging, 'zhugeliang_kongcheng')) return
        payload.action = 'confirm'
        return
    }
    if (skillId === 'zhaoyun_shan_longlin') {
        // 龙临：只有对手杀自己（或队友）时才值得弃牌；手牌或装备牌均可支付，按总牌数判断
        const llAttacker = state.generals[ctx.zhaoyun_shan_longlin_userIndex as number]
        const llPayable = self ? self.hand.length + equippedCards(self).length : 0
        if (llAttacker?.alive && isEnemy(state, llAttacker, playerId) && llPayable > 1) {
            payload.action = 'confirm'
        }
        return
    }
    if (skillId === 'zhaoyun_shan_longlin_duel') {
        // 龙临：对方主动拼决斗多半亏，手牌多时再上
        if ((self?.hand.length ?? 0) >= 3) payload.action = 'confirm'
        return
    }
    if (skillId === 'qinmi_jianzheng') {
        const jzAtk = state.generals[ctx.qinmi_jianzheng_attackerIndex as number]
        const jzSlash = ctx.attackCard as any
        const jzBlack = jzSlash?.suit === CardSuit.SPADE || jzSlash?.suit === CardSuit.CLUB
        const jzSelfHp = self?.hp ?? 0
        const jzHasDodge = (self?.hand ?? []).some(c => c.name === BasicCardName.DODGE)
        if (jzAtk && isEnemy(state, jzAtk, playerId)) {
            // 黑色【杀】谏征后自己不成为目标，纯保护；红色【杀】会转给自己，残血且无闪时不硬接。
            if (jzBlack) payload.action = 'confirm'
            else if (jzSelfHp >= 2 && (jzHasDodge || jzSelfHp >= 3)) payload.action = 'confirm'
        }
        return
    }
    if (skillId === 'qinmi_tianbian') {
        // 天辩：牌堆顶对 AI 不可见，手里没有大牌时才赌牌堆顶
        const tbBest = Math.max(0, ...(self?.hand ?? []).map(c => c.value ?? 0))
        if (tbBest < 10) payload.action = 'confirm'
        return
    }
    if (skillId === 'qinmi_zhuandui_atk' || skillId === 'qinmi_zhuandui_def') {
        if ((self?.hand.length ?? 0) >= 2) payload.action = 'confirm'
        return
    }
    if (skillId === 'kanze_xiashu') {
        // 下书：手牌少时才值得交出去换牌
        if ((self?.hand.length ?? 0) <= 2) payload.action = 'confirm'
        return
    }
    // 乱斗版扩展（四）：新增武将的发动决策
    if (skillId === 'guohuai_jingce' || skillId === 'zhuhuan_fenli_discard') {
        payload.action = 'confirm'
        return
    }
    // 矫节（族诸葛诞）：每次使用牌后可获得其他角色各一张牌；按首张牌类型估算差异牌数。
    // 无差异或能安全付出血量时发动；低血时走转吴分支（转吴后不再被后续差异牌扣血）。
    if (skillId === 'zhugedan_zu_jiaojie') {
        if (!self?.alive || kingdomOf(self) !== 'wei') return
        const first = String(ctx.zhugedan_zu_jiaojie_firstType ?? '')
        const targets = state.generals.filter((g, i) => i !== targetIndex && g.alive
            && (g.hand.length > 0 || equippedCards(g).length > 0))
        if (targets.length === 0) return
        let mismatches = 0
        for (const t of targets) {
            const pick = t.hand.length > 0
                ? [...t.hand].sort((a, b) => a.value - b.value)[0]
                : [...equippedCards(t)].sort((a, b) => a.value - b.value)[0]
            if (pick && first && String(pick.category) !== first) mismatches += 1
        }
        // 低血且存在差异时只能靠转吴保命，仍值得拿牌；血线健康时可承受少量差异
        if (mismatches === 0 || self.hp > 1 || mismatches >= self.hp || targets.length >= 2) {
            payload.action = 'jiaojie'
        }
        return
    }
    if (skillId === 'zhugedan_zu_jiaojie_choice') {
        if (!self?.alive) return
        const remaining = Number(ctx.zhugedan_zu_jiaojie_remaining ?? 1)
        // 失去体力后仍不会濒死则保持魏势力（保住后续矫节）；否则变更势力至吴避免阵亡
        payload.action = self.hp <= remaining ? 'toWu' : 'loseHp'
        return
    }
    // 抚驭（族诸葛诞）：已损失体力 X>0 且有牌可交给目标时发动。
    // 对敌方：获得 X 张（至少换 1 张，X≥2 血赚）；对友方：花色/类别能对上时换牌并回血或摸牌。
    if (skillId === 'zhugedan_zu_fuyu') {
        if (!self?.alive) return
        const x = Math.max(0, self.maxHp - self.hp)
        const own = [...self.hand, ...equippedCards(self)]
        if (x <= 0 || own.length === 0) return
        const cands = ((ctx.zhugedan_zu_fuyu_candidates as number[]) ?? [])
            .filter(i => i !== targetIndex)
            .map(i => state.generals[i])
            .filter((g): g is typeof self => !!g?.alive)
        if (cands.length === 0) return
        const cheapest = [...own].sort((a, b) => keepValue(a, self) - keepValue(b, self))[0]
        const worth = cands.some((g) => {
            const pool = [...g.hand, ...equippedCards(g)]
            if (pool.length === 0) return false
            const need = Math.min(x, pool.length)
            if (isEnemy(state, g, playerId)) {
                // 对敌方：至少换回 1 张；若 X≥2 则净赚牌差，即使 X=1 也可用废牌换关键牌
                return need >= 2 || keepValue(cheapest, self) < 45
            }
            // 对友方：拿到与交出牌同类别的牌，触发回血或摸牌
            return pool.filter(c => c.category === cheapest.category).length >= need
        })
        if (worth) payload.action = 'fuyu'
        return
    }
    if (skillId === 'zhugedan_zu_fuyu_choice') {
        if (!self?.alive) return
        const ft = state.generals[Number(ctx.zhugedan_zu_fuyu_targetIndex ?? -1)]
        if (self.hp < self.maxHp) payload.action = 'recover'
        else payload.action = ft && isEnemy(state, ft, playerId) ? 'recover' : 'draw'
        return
    }
    // 承望（族诸葛瞻）：每轮首次使用某花色后，在体力安全时自伤换牌；阳需弃牌堆有牌且血量健康，
    // 阴需手里有同花色牌。体力 ≤1 且无桃时不为发动而自伤。
    if (skillId === 'zhugezhan_zu_chengwang') {
        if (!self?.alive || self.hp <= 0) return
        const suit = String(ctx.zhugezhan_zu_chengwang_suit ?? '')
        if (!suit) return
        const safe = self.hp > 1 || self.hand.some(c => isPeach(c))
        if (!safe) return
        const xAfter = Math.max(0, self.maxHp - self.hp + 3)
        if (self.chengwangYang !== false) {
            const suits = new Set(getDiscardPileCards(state)
                .filter(c => c.suit !== CardSuit.NONE)
                .map(c => c.suit))
            if (Math.min(xAfter, suits.size) <= 0) return
            payload.action = 'activate'
        } else {
            if (!self.hand.some(c => String(c.suit) === suit)) return
            payload.action = 'activate'
        }
        return
    }
    // 扶摇（族诸葛果）：选择当前最值得视为使用的锦囊
    if (skillId === 'zhugeguo_zu_fuyao') {
        const opts = ((ctx.options as { action?: string }[] | undefined) ?? [])
            .map(o => String(o.action ?? ''))
            .filter(a => a.startsWith('use:'))
        const order = [
            TrickCardName.DRAW_TWO, TrickCardName.STEAL, TrickCardName.DISMANTLE,
            TrickCardName.BORROW_SWORD, TrickCardName.DUEL, TrickCardName.FIRE_ATTACK,
        ].map(n => `use:${n}`)
        const pick = order.find(a => opts.includes(a)) ?? opts[0]
        if (pick) payload.action = pick
        return
    }
    if (skillId === 'zhugezhan_zuilun') {
        // 罪论：有满足的选项才发动（否则要与一名角色各失去1点体力）
        if (((ctx.zhugezhan_zuilun_met as string[]) ?? []).length > 0) payload.action = 'confirm'
        return
    }
    if (skillId === 'zhangxiu_congjian') {
        if ((self?.hand.length ?? 0) > 1) payload.action = 'confirm'
        return
    }
    // 迂志（族钟会）：体力高于1时宁吃1点雷电伤害，留住保族
    if (skillId === 'zhonghui_zu_yuzhi') {
        const yzOptions = ((ctx.options as { action: string }[] | undefined) ?? [])
            .map((o) => o.action)
        if (self && self.hp <= 1 && yzOptions.includes('lose_baozu')) payload.action = 'lose_baozu'
        else if (yzOptions.includes('thunder')) payload.action = 'thunder'
        else payload.action = yzOptions[0]
        return
    }
    // 观骨（族钟琰）：选看几张——优先选自己手里“最容易凑出啸咏首用”的字数（1/2/4字），否则看满
    if (skillId === 'zhongyan_zu_guangu_count') {
        const opts = (ctx.options as { action?: string; amount?: number }[] | undefined) ?? []
        const lens = new Set((self?.hand ?? []).map(c => cardNameLengthOf(String(c.name))).filter(n => n > 0))
        const pref = [1, 2, 4, 3].find(n => lens.has(n) && opts.some(o => o.amount === n))
        const chosen = opts.find(o => o.amount === pref)
            ?? [...opts].sort((a, b) => (b.amount ?? 0) - (a.amount ?? 0))[0]
        if (chosen?.action) payload.action = chosen.action
        return
    }
    // 挟术（族钟会）：已受伤、且手牌/装备够付代价时换牌
    if (skillId === 'zhonghui_zu_xieshu') {
        const xsDiscard = (ctx.zhonghui_zu_xieshu_discardCount as number) ?? 99
        const xsTotal = (self?.hand.length ?? 0) + (self ? equippedCards(self).length : 0)
        if (self && (self.maxHp - self.hp) >= 1 && xsTotal >= xsDiscard) {
            payload.action = 'confirm'
        }
        return
    }
    // 惶汗（族钟毓）：摸得多才赚；残血摸1弃2这类亏本买卖手牌不充裕时不做，能刷新保族除外
    if (skillId === 'zhongyu_zu_huanghan') {
        const hhDraw = (ctx.zhongyu_zu_huanghan_drawCount as number) ?? 0
        const hhDiscard = (ctx.zhongyu_zu_huanghan_discard as number) ?? 0
        const hhTotal = (self?.hand.length ?? 0) + (self ? equippedCards(self).length : 0)
        const hhRefresh = !!self && self.usedLimitedSkills.includes('zhongyu_zu_baozu')
        if (hhDraw >= hhDiscard || hhTotal >= hhDiscard + 2 || (hhRefresh && hhTotal >= hhDiscard)) {
            payload.action = 'confirm'
        }
        return
    }
    // 保族：同族濒死必救（限定技）
    if (skillId === 'zhonghui_zu_baozu' || skillId === 'zhongyu_zu_baozu'
        || skillId === 'zhongyao_zu_baozu' || skillId === 'zhongyan_zu_baozu') {
        const bzTarget = state.generals[(ctx.baozuTargetIndex as number) ?? -1]
        if (bzTarget && !isEnemy(state, bzTarget, playerId)) payload.action = 'confirm'
        return
    }
    // 诫厉（族钟繇）：看自己或队友的手牌再换牌
    if (skillId === 'zhongyao_zu_jieli') {
        if (((ctx.zhongyao_zu_jieli_candidateIndices as number[]) ?? []).length > 0) payload.action = 'confirm'
        return
    }
    // 承启（族钟繇）：牌名字数等于 X 时能额外摸一张，优先挑字数恰好等于 X 的牌名，再按常规优先级
    if (skillId === 'zhongyao_zu_chengqi') {
        const cqOptions = ((ctx.options as { action: string }[] | undefined) ?? [])
            .map((o) => o.action)
        const cqX = (ctx.zhongyao_zu_chengqi_nameLength as number) ?? 0
        const cqExact = cqOptions.filter(a => cardNameLengthOf(a) === cqX)
        const cqPrefer = ['peach', 'draw_two', 'duel', 'steal', 'dismantle',
            'fire_attack', 'attack', 'arrows', 'harvest', 'wine']
        const cqPool = cqExact.length > 0 ? cqExact : cqOptions
        payload.action = cqPrefer.find((a) => cqPool.includes(a)) ?? cqPool[0]
        return
    }
    // 化萍（来莺儿）：其他角色阵亡时，拿到有实际作用的技能才收（会失去绡舞）
    if (skillId === 'laiyinger_huaping_ask') {
        if (!self?.alive) return
        const hpDead = state.generals[Number(ctx.laiyinger_huaping_dead ?? -1)]
        if (!hpDead) return
        const hpDef = getGeneralById(hpDead.generalId)
        const hpSkills = [
            ...(hpDef?.skills ?? []).map(s => s.id),
            ...(hpDead.acquiredSkills ?? []),
            ...(hpDead.tempSkills ?? []),
        ].filter(id => id !== 'laiyinger_huaping' && id !== 'laiyinger_xiaowu' && id !== 'laiyinger_shawu')
        if (hpSkills.length > 0 && (self.hp >= 2 || hpSkills.length >= 2)) payload.action = 'take'
        return
    }
    // 沙舞（来莺儿）：优先移“沙”换伤害+摸2；无沙时只收口才弃两张手牌，避开桃/闪/无懈
    if (skillId === 'laiyinger_shawu_ask') {
        if (!self?.alive) return
        const swOpts = ((ctx.options as { action: string }[] | undefined) ?? []).map(o => o.action)
        const swTarget = state.generals[Number(ctx.laiyinger_shawu_target ?? -1)]
        if (swOpts.includes('mark')) {
            payload.action = 'mark'
        } else if (swOpts.includes('cards') && swTarget?.alive && isEnemy(state, swTarget, playerId)) {
            const swNonDef = self.hand.filter(c => !isPeach(c) && !isDodge(c)
                && c.name !== TrickCardName.NEGATE).length
            if (swNonDef >= 2 && (swTarget.hp <= 1 || (swTarget.hp <= 2 && self.hand.length >= 4))) {
                payload.action = 'cards'
            } else {
                payload.action = 'decline'
            }
        } else {
            payload.action = 'decline'
        }
        return
    }
    // 礼赂（曹嵩）：能补牌或能靠给出更多牌涨上限/回血时发动；没有其他角色或纯亏牌时放弃
    if (skillId === 'caosong_lilu') {
        if (!self?.alive) return
        const llOthers = state.generals.some(g => g.alive && g !== self)
        const llCap = Math.min(5, self.maxHp)
        if (llOthers && (self.hand.length < llCap || self.hand.length > (self.caosongLiluLastGiven ?? 0))) {
            payload.action = 'confirm'
        }
        return
    }
    // 翊正（曹嵩）：绑定己方体力上限低于自己、输出最强的队友；没有合适队友则保留
    if (skillId === 'caosong_yizheng') {
        if (!self?.alive) return
        const yzCands = (ctx.targetCandidates as number[] | undefined) ?? []
        const yzAllies = yzCands.map(i => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && g !== self && !isEnemy(state, g, playerId)
                && g.maxHp < self.maxHp)
        const yzPick = [...yzAllies].sort((a, b) => {
            const sa = a.g!.hand.length + a.g!.hp * 0.5
                + a.g!.hand.filter(c => c.category === CardCategory.BASIC && isSlash(c)).length * 2
            const sb = b.g!.hand.length + b.g!.hp * 0.5
                + b.g!.hand.filter(c => c.category === CardCategory.BASIC && isSlash(c)).length * 2
            return sb - sa || a.i - b.i
        })[0]
        if (yzPick) {
            payload.action = 'confirm'
            payload.targetIndex = yzPick.i
            payload.targetIndices = [yzPick.i]
        }
        return
    }
    // 吴懿【奔袭】/【识变】：奔袭每轮都有正收益（选范围最大的角色，由目标选择分支挑人）；
    // 识变先摸一张再决定是否视为使用原牌，摸牌本身必赚。视为使用前确认目标合法性：
    // 只复制打向敌人的牌，若目标全是队友（或首选目标为队友）则不复制。
    if (skillId === 'wuyi_benxi_ask') {
        payload.action = 'execute'
        return
    }
    if (skillId === 'wuyi_shibian_copy') {
        payload.action = 'confirm'
        return
    }
    if (skillId === 'wuyi_shibian_copy_use') {
        const copyCard = state.discard.find(c => c.id === String(ctx.wuyi_shibian_cardId ?? ''))
        if (!self?.alive || !copyCard) return
        const copyTargets = ((ctx.wuyi_shibian_targetIndices as number[] | undefined) ?? [])
            .map(i => state.generals[i])
            .filter((g): g is NonNullable<typeof g> => !!g && g.alive && g !== self)
        const isSlashCopy = copyCard.category === CardCategory.BASIC
            && (copyCard.name === BasicCardName.ATTACK || copyCard.name === 'fire_slash' || copyCard.name === 'thunder_slash')
        if (isSlashCopy) {
            const t = copyTargets[0] ?? state.generals.find(g => g.alive && g !== self)
            if (t && isEnemy(state, t, playerId)) payload.action = 'confirm'
            return
        }
        const foes = copyTargets.filter(g => isEnemy(state, g, playerId)).length
        const friends = copyTargets.length - foes
        if (foes > 0 && foes >= friends) payload.action = 'confirm'
        return
    }
    // 伺锋（势曹真）：结束阶段把三张牌集中扣给一名敌人——优先压手牌厚、回合内用牌多的核心，
    // 集火一人三张全放同一人；回合结束剩余伺锋：己方目标收牌，敌方残血优先打1点伤害，自己缺牌时回收过牌。
    if (skillId === 'caozhen_shi_sifeng') {
        if (!self?.alive || state.deck.length === 0) return
        const sfCands = ((ctx.targetCandidates as number[] | undefined) ?? [])
            .map((i) => state.generals[i])
            .filter((g): g is NonNullable<typeof g> => !!g && g.alive && g !== self && isEnemy(state, g, playerId))
            .sort((a, b) => b.hand.length - a.hand.length || b.hp - a.hp || a.maxHp - b.maxHp)
        if (sfCands.length > 0) {
            payload.action = 'confirm'
            payload.targetIndices = [state.generals.indexOf(sfCands[0])]
        }
        return
    }
    if (skillId === 'caozhen_shi_sifeng_turnend') {
        const sfOwner = state.generals[Number(ctx.caozhen_shi_sifeng_owner ?? targetIndex)]
        const sfTarget = state.generals[Number(ctx.caozhen_shi_sifeng_target ?? -1)]
        if (!sfOwner?.alive || !sfTarget?.alive) return
        const sfStack = sfTarget.caozhenShiSifeng?.length ?? 0
        if (sfStack === 0) return
        if (!isEnemy(state, sfTarget, playerId)) {
            payload.action = 'gain'
            return
        }
        if (sfTarget.hp <= 1) {
            payload.action = 'damage'
        } else if (sfOwner.hand.length <= 2) {
            payload.action = 'gain'
        } else if (sfTarget.hp <= 2) {
            payload.action = 'damage'
        } else if (sfStack >= 2 && sfOwner.hand.length <= 3) {
            payload.action = 'gain'
        } else {
            payload.action = 'damage'
        }
        return
    }
    switch (skillId) {
        case 'caocao_jianxiong': {
            // 奸雄：收回造成伤害的牌，无额外代价；界奸雄无伤害牌时也能拿本回合弃牌堆的牌
            const jxJie = self ? knowsSkill(self, 'caocao_jie_jianxiong') : false
            const jxPool = jxJie && getCentralCards(state).some(c => c.id !== ctx.damageCardId)
            if (typeof ctx.damageCardId === 'string' || jxPool) payload.action = 'confirm'
            break
        }
        case 'sunchen_zuowei': {
            // 作威：手牌数 >X 那档引擎直接令此牌不可响应、<X 那档直接摸两张，都不询问；
            // 只有「手牌数 == X」这一档会问「对一名其他角色造成1点伤害」——无代价，
            // 结算层（direct-damage.ts 的 SKILL_ACTIVATE_CONFIRM|sunchen_zuowei）自己挑最低血的敌方。
            if (self && state.generals.some((g) => g.alive && g !== self && g.faction !== self.faction)) {
                payload.action = 'confirm'
            }
            break
        }
        case 'simayi_fankui': {
            // 反馈/藏器：敌方来源有牌就拿；队友来源只在能传递所需牌（缺闪/酒、杀多缺连弩）时发动。
            const sourceIndex = ctx.sourceGeneralIndex ?? -1
            const source = state.generals[sourceIndex]
            const hasSourceCards = !!source
                && (source.hand.length > 0 || equippedCards(source).length > 0)
            if (!source || !hasSourceCards) break
            if (isEnemy(state, source, playerId)) {
                payload.action = 'confirm'
            } else if (pickFankuiTransferCardId(state, targetIndex, sourceIndex)) {
                payload.action = 'confirm'
            }
            break
        }
        case 'guojia_yiji':
        case 'guojia_jie_yiji': {
            // 遗计：摸2张并分配给任意角色（含自己）
            if (state.deck.length > 0) payload.action = 'confirm'
            break
        }
        case 'xiahoudun_ganglie': {
            // 刚烈：判定非♥则伤害来源弃2牌或受1伤。判定本身无代价，但收益只对着敌方，
            // 队友误伤（万箭、借刀杀人）时发动等于逼队友弃牌，所以按来源敌对与否放行。
            const attacker = state.generals[ctx.attackerGeneralIndex ?? -1]
            if (state.deck.length > 0 && attacker?.alive && isEnemy(state, attacker, playerId)) {
                payload.action = 'confirm'
            }
            break
        }
        case 'machao_tieqi':
        case 'machao_jie_tieqi': {
            // 铁骑：判定成功则目标不能出闪，只对敌方有利；被借刀杀人逼着砍队友时不应发动
            const tieqiTarget = state.generals[ctx.machao_tieqi_targetIndex ?? -1]
            if (state.deck.length > 0 && tieqiTarget?.alive && isEnemy(state, tieqiTarget, playerId)) {
                payload.action = 'confirm'
            }
            break
        }
        case 'machao_mou_tieqi': {
            // 谋马超铁骑：对敌人必定发动（封闪 + 非锁定技失效）；对队友仅在其血量健康时
            // 允许发动（双方均红可摸两张，不偷队友牌），残血队友不强压其非锁定技。
            const tieqiTarget = state.generals[ctx.machao_tieqi_targetIndex ?? -1]
            if (!tieqiTarget?.alive) break
            if (isEnemy(state, tieqiTarget, playerId) || tieqiTarget.hp >= 2) {
                payload.action = 'confirm'
            }
            break
        }
        case 'huangquan_jianji': {
            // 谏计：目标自己决定是否用掉刚摸到的牌
            payload.action = 'confirm'
            break
        }
        case 'xiahouyuan_shensu_1':
        case 'xiahouyuan_shensu_2': {
            // 神速：①跳过判定+摸牌、②弃一张装备牌，各换一张无距离限制的【杀】。
            // 手里有【杀】时这是拿摸牌阶段换 1 点额外伤害，只有能补刀（敌方残血）才划算；
            // 手里没【杀】时等于用摸牌阶段摸到一张杀，值得。②还要先有装备可弃。
            const ssSelf = state.generals[targetIndex]
            if (!ssSelf || state.deck.length === 0) break
            const ssHasSlash = ssSelf.hand.some(isSlash)
            const ssLethal = aliveEnemies(state, playerId).some(({ g }) => g.hp <= 1)
            const ssCanPayEquip = skillId !== 'xiahouyuan_shensu_2'
                || equippedCards(ssSelf).length > 0
                || ssSelf.hand.some((c) => c.category === CardCategory.EQUIPMENT)
            if (ssCanPayEquip && (!ssHasSlash || ssLethal)) payload.action = 'confirm'
            break
        }
        case 'huanggai_kurou_draw': {
            payload.action = 'confirm'
            break
        }
        case 'zhenji_luoshen': {
            // 判定只消耗牌堆顶一张牌，黑色直接进手牌，值得发动
            if (state.deck.length > 0) payload.action = 'confirm'
            break
        }
        case 'zhenji_luoshen_continue': {
            if (state.deck.length > 0) payload.action = 'confirm'
            break
        }
        case 'jiangwei_zhiji_choice': {
            // 志继：已受伤优先回 1 点体力补血线；满血时回不上去，改摸两张补牌
            payload.action = self && self.hp < self.maxHp ? 'heal' : 'draw'
            break
        }
        case 'zhangliao_shen_cuxi': {
            // 猝袭：其他角色回合开始时弃1张牌。只对敌人发动；目标1血时对方优先跳摸牌，
            // 否则换1点伤害，需确认不触发对方卖血且自己有余牌可弃。
            if (!self?.alive) break
            const cuxiTarget = state.generals[Number(ctx.zhangliao_shen_cuxi_targetIndex ?? -1)]
            if (!cuxiTarget?.alive || !isEnemy(state, cuxiTarget, playerId)) break
            const cuxiPool = [...self.hand, ...equippedCards(self)]
            if (cuxiPool.length === 0) break
            if (cuxiTarget.hp <= 1) {
                payload.action = 'confirm'
                break
            }
            const cuxiDmg = damageSeverity(cuxiTarget, { state, source: self, amount: 1 })
            if (damageBackfire(cuxiTarget) > 0 || cuxiDmg < 8) break
            const cuxiLowHand = [...self.hand].sort((a, b) => staticKeepValue(a) - staticKeepValue(b))[0]
            if (self.hand.length >= 2 && cuxiLowHand && staticKeepValue(cuxiLowHand) <= 80) {
                payload.action = 'confirm'
            }
            break
        }
        case 'zhangliao_shen_duorui': {
            // 夺锐是锁定技：从可选装备栏里挑对目标最疼的一栏；已有装备按拆掉的收益，
            // 空栏按封锁未来装备的基准收益计算（诸葛连弩单独加权）。
            if (!self?.alive) break
            const duoruiTarget = state.generals[Number(ctx.zhangliao_shen_duorui_targetIndex ?? -1)]
            const duoruiOpts = ((ctx.options as Array<{ action?: string; disabled?: boolean }> | undefined) ?? [])
                .filter((o) => !o.disabled && typeof o.action === 'string' && o.action.startsWith('duorui:'))
            if (!duoruiTarget?.alive || duoruiOpts.length === 0) break
            const duoruiBase: Record<string, number> = {
                [EquipSlot.WEAPON]: 40,
                [EquipSlot.ARMOR]: 30,
                [EquipSlot.PLUS_HORSE]: 20,
                [EquipSlot.MINUS_HORSE]: 18,
            }
            let duoruiPick = ''
            let duoruiBest = -Infinity
            for (const opt of duoruiOpts) {
                const slot = String(opt.action).slice('duorui:'.length)
                const equip = duoruiTarget.equip[slot as EquipSlot]
                const value = (equip
                    ? (equip.name === EquipmentCardName.CROSSBOW ? 100 : equipCardValue(equip))
                    : 0) + (duoruiBase[slot] ?? 0)
                if (value > duoruiBest) {
                    duoruiBest = value
                    duoruiPick = String(opt.action)
                }
            }
            if (duoruiPick) payload.action = duoruiPick
            break
        }
        case 'guojia_mou_tiandu': {
            // 天妒（谋郭嘉）：阳面至少两张非保命牌才弃；阴面低血且有自伤花色风险时不硬判
            if (!self?.alive) break
            if (self.tianduYang === false) {
                const yinRisk = (self.tianduDiscardedSuits?.length ?? 0) > 0
                if (self.hp <= 1 && yinRisk && !self.hand.some(c => isPeach(c))) break
                payload.action = 'confirm'
                break
            }
            const tdDefensive = (c: Card) => c.name === BasicCardName.PEACH
                || c.name === BasicCardName.DODGE || c.name === TrickCardName.NEGATE
            if (self.hand.filter((c) => !tdDefensive(c)).length >= 2) {
                payload.action = 'confirm'
            }
            break
        }
        case 'diaochan_sp_sizhi': {
            // 死志（SP貂蝉）：3 血脆皮，2 血以上才主动发动；手里有红大点或牌量足才拼，
            // 1 血/牌差时宁可不摸这两张，避免连续没赢在结束阶段扣血崩盘。
            if (!self?.alive || self.hp < 2) break
            const szRedBig = self.hand.some(c => (c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND) && c.value >= 9)
            if (szRedBig || self.hand.length >= 2) payload.action = 'confirm'
            break
        }
        case 'zhugejin_hongyuan': {
            // 己方 3 人以上发动；仅 2 人时，另一名队友用牌能力强于自己才发动
            if (hongyuanShouldActivate(state, playerId, targetIndex)) payload.action = 'confirm'
            break
        }
        case 'zhugejin_mingzhe': {
            payload.action = 'confirm'
            break
        }
        case 'zhugejin_jie_hongyuan': {
            const hyCandidates = (ctx.zhugejin_hongyuan_candidates as number[]) ?? []
            if (hongyuanPicks(state, playerId, hyCandidates, true).length > 0) payload.action = 'confirm'
            break
        }
        case 'zhangliao_tuxi': {
            const tuxiMax = Number(ctx.zhangliao_tuxi_cap ?? ctx.maxTargets ?? 2) || 2
            let plan = planTuxi(state, playerId, targetIndex, { maxPicks: tuxiMax })
            // 袭爵（张虎乐綝）：花“爵”抢牌只在抢敌人时划算；没有“爵”/没有敌方目标不发动
            if ((ctx as any).xijueCost) {
                if ((self?.jueMarks ?? 0) <= 0) break
                plan = plan.filter((p) => {
                    const g = state.generals[p.targetIndex]
                    return !!g?.alive && isEnemy(state, g, playerId)
                })
            }
            if (plan.length > 0) {
                payload.action = 'confirm'
                payload.targetIndices = plan.map((p) => p.targetIndex)
                const ids = plan.map((p) => p.cardId ?? '')
                if (ids.some(Boolean)) payload.cardIds = ids
            }
            break
        }
        case 'zhangliao_mou_tuxi': {
            // 突袭（谋张辽）：把刚得的牌换成敌方手牌，没有成本；敌方都没手牌才放弃
            if (aliveEnemies(state, playerId).some(({ g }) => g.hand.length > 0)) {
                payload.action = 'confirm'
            }
            break
        }
        case 'bulianshi_zhuiyi': {
            // 追忆：给最需要补牌/回血的己方，没有己方时给已损失体力最多的人
            const zyPool = state.generals
                .map((g, i) => ({ g, i }))
                .filter(({ g }) => g.alive && g !== self)
            if (zyPool.length === 0) break
            const zyNeed = (e: (typeof zyPool)[number]) => (e.g.maxHp - e.g.hp) * 10 - e.g.hand.length
            const zyMate = zyPool
                .filter(({ g }) => !isEnemy(state, g, playerId))
                .sort((a, b) => zyNeed(b) - zyNeed(a))[0]
            const zyPick = zyMate ?? [...zyPool].sort((a, b) => zyNeed(b) - zyNeed(a))[0]
            if (zyPick) {
                payload.action = 'confirm'
                payload.targetIndex = zyPick.i
            }
            break
        }
        case 'zhoufang_youdi': {
            // 诱敌：优先挑手牌最多的敌方；敌方都没牌时退到任意一名其他角色
            const ydPool = state.generals
                .map((g, i) => ({ g, i }))
                .filter(({ g }) => g.alive && g !== self)
            const ydFoe = ydPool
                .filter(({ g }) => isEnemy(state, g, playerId) && g.hand.length > 0)
                .sort((a, b) => b.g.hand.length - a.g.hand.length)[0]
            const ydPick = ydFoe ?? ydPool.sort((a, b) => b.g.hand.length - a.g.hand.length)[0]
            if (ydPick) {
                payload.action = 'confirm'
                payload.targetIndex = ydPick.i
            }
            break
        }
        case 'yangzhong_zu_kudu': {
            // 苦渡：限定技，重铸两牌铺连续摸牌与额外回合。
            // 素材优先挑非防御牌（闪/桃留下兜底），尽量凑大点差（X 接近 5，避免同点开不出额外回合），
            // 装备/酒优先（重铸可顺带触发去惑回血）；目标给己方菜刀/强势核心，缺牌残血需要回合发力者优先。
            const kdHand = self ? [...self.hand] : []
            const kdDefensive = (c: Card) => isDodge(c) || isPeach(c)
            const kdJunk = kdHand.filter((c) => !kdDefensive(c))
            const kdPool = kdJunk.length >= 2 ? kdJunk : kdHand
            let kdBest: { a: Card; b: Card; score: number } | null = null
            for (let ki = 0; ki < kdPool.length; ki++) {
                for (let kj = ki + 1; kj < kdPool.length; kj++) {
                    const ka = kdPool[ki]; const kb = kdPool[kj]
                    const kdDiff = Math.min(5, Math.abs(ka.value - kb.value))
                    const kdEquipBonus = (ka.category === CardCategory.EQUIPMENT || kb.category === CardCategory.EQUIPMENT) ? 2 : 0
                    const kdScore = kdDiff * 3 + kdEquipBonus - keepValue(ka) - keepValue(kb)
                    if (!kdBest || kdScore > kdBest.score) kdBest = { a: ka, b: kb, score: kdScore }
                }
            }
            const kdCards = kdBest ? [kdBest.a.id, kdBest.b.id] : []
            // 文本是「令一名角色」，可以选自己（额外回合给自己也很强）：候选含自己，按菜刀/手牌强度排序。
            const kdTargetPool = state.generals
                .map((g, i) => ({ g, i }))
                .filter(({ g }) => g.alive)
            const kdAlly = kdTargetPool.filter(({ g }) => g === self || !isEnemy(state, g, playerId))
            const kdRank = (g: GeneralInstance) => {
                // 额外回合只对「当场就能出杀」的角色有意义：武器（攻击范围/特效）权重最高，其次手里的【杀】
                const kdWeapon = g.equip?.weapon ? 3 : 0
                const kdSlash = g.hand.filter(isSlash).length
                return kdWeapon + kdSlash * 2 + g.hand.length * 0.1
            }
            const kdPick = kdAlly.sort((a, b) => kdRank(b.g) - kdRank(a.g) || b.g.hand.length - a.g.hand.length)[0]
                ?? kdTargetPool[0]
            if (kdCards.length === 2 && kdPick) {
                payload.action = 'confirm'
                payload.cardIds = kdCards
                payload.targetIndex = kdPick.i
            }
            break
        }
        case 'xuezong_jiexun': {
            // 诫训：场上♦牌数（仅装备区与判定区）必须多于此前发动次数才值得发动，否则放弃以免次数白涨；
            // 首次发动给己方补牌（优先手牌少的队友），之后次数越高弃牌压力越大，改给手牌最多的敌方
            const jxUses = Number((ctx as any).xuezong_jiexun_uses ?? self?.jiexunUses ?? 0)
            const jxDiamonds = (ctx as any).xuezong_jiexun_diamondCount as number | undefined
            if (jxDiamonds !== undefined && jxDiamonds <= jxUses) break
            const jxPool = state.generals
                .map((g, i) => ({ g, i }))
                .filter(({ g }) => g.alive && g !== self)
            const jxWanted = jxPool.filter(({ g }) => jxUses === 0
                ? !isEnemy(state, g, playerId)
                : isEnemy(state, g, playerId))
            const jxPick = (jxWanted.length > 0 ? jxWanted : jxPool)
                .sort((a, b) => jxUses === 0
                    ? a.g.hand.length - b.g.hand.length
                    : b.g.hand.length - a.g.hand.length)[0]
            if (jxPick) {
                payload.action = 'confirm'
                payload.targetIndex = jxPick.i
            }
            break
        }
        case 'yangzhong_zu_juetu_keep': {
            // 绝途：每种花色保留价值最高的一张，其余弃掉
            const juetuSuits = new Set<string>()
            const juetuKeep: string[] = []
            for (const c of [...(self?.hand ?? [])].sort((a, b) => keepValue(b) - keepValue(a))) {
                const s = String(c.suit)
                if (juetuSuits.has(s)) continue
                juetuSuits.add(s)
                juetuKeep.push(c.id)
            }
            if (juetuKeep.length > 0) {
                payload.action = 'confirm'
                payload.cardIds = juetuKeep
            }
            break
        }
        case 'sp_sunshangxiang_liangzhu': {
            const healer = state.generals[ctx.sp_sunshangxiang_liangzhu_healerIndex as number]
            payload.action = healer && !isEnemy(state, healer, playerId) ? 'target' : 'confirm'
            break
        }
        case 'luxun_jie_qianxun': {
            if (self && self.hand.length > 0) payload.action = 'confirm'
            break
        }
        case 'sunqian_qianya': {
            const candidates = (ctx.candidateIndices as number[]) ?? []
            const jie = !!self && knowsSkill(self, 'sunqian_jie_qianya')
            const hasCard = !!self && (self.hand.length > 0
                || (jie && Object.values(self.equip ?? {}).some(Boolean)))
            if (hasCard && candidates.length > 0) payload.action = 'confirm'
            break
        }
        case 'sunqian_jie_qianya_draw':
        case 'sunqian_qianya_draw': {
            if (state.deck.length > 0) payload.action = 'confirm'
            break
        }
        case 'lidian_wangxi':
        case 'lidian_jie_wangxi': {
            // 忘隙：与伤害的另一方各摸一张（界版是自己摸两张再交其一张）。
            // 两种形态都是「自己 +1、对方 +1」，对方是敌人时等于白递一张，只有队友才赚。
            const wxOther = state.generals[ctx.otherIndex as number]
            if (state.deck.length > 0 && wxOther && !isEnemy(state, wxOther, playerId)) {
                payload.action = 'confirm'
            }
            break
        }
        case 'xunyou_zhiyu':
        case 'xunyou_jie_zhiyu': {
            if (state.deck.length > 0) payload.action = 'confirm'
            break
        }
        case 'litong_tuifeng':
        case 'litong_jie_tuifeng': {
            if (self && self.hand.length > 1) payload.action = 'confirm'
            break
        }
        case 'yanyan_juzhan': {
            // 拒战：阴面是自己出杀拿目标一张牌，只对有牌的敌方发动；阳面是成为杀目标后
            // 与攻击者各摸一张并封其再指自己，只对敌方的攻击者发动
            const jzPhase = String(ctx.yanyan_juzhan_phase ?? '')
            const jzSource = state.generals[Number(ctx.slashSourceIndex ?? -1)]
            const jzTarget = state.generals[Number(ctx.slashTargetIndex ?? -1)]
            if (jzPhase === 'yin') {
                const jzVictimCards = (jzTarget?.hand.length ?? 0)
                    + Object.values(jzTarget?.equip ?? {}).filter(Boolean).length
                if (jzTarget?.alive && isEnemy(state, jzTarget, playerId) && jzVictimCards > 0) {
                    payload.action = 'confirm'
                }
            } else if (jzSource?.alive && isEnemy(state, jzSource, playerId)) {
                payload.action = 'confirm'
            }
            break
        }
        case 'madai_qianxi': {
            // 潜袭（界马岱）：手牌里有能打伤害的牌（杀/万箭/南蛮/决斗）才开，断杀断牌时不白开
            const qianxiTargets = (ctx.madai_qianxi_candidates as number[]) ?? []
            const qianxiHand = self?.hand ?? []
            const qianxiHasDamage = qianxiHand.some((c) =>
                isSlash(c) || c.name === TrickCardName.ARROWS || c.name === TrickCardName.BARBARIANS
                || c.name === TrickCardName.DUEL)
            if (qianxiTargets.length > 0 && qianxiHasDamage) payload.action = 'confirm'
            break
        }
        case 'lvbu_mou_liyu': {
            // 利驭（谋吕布）：优先拿装备（拿纯手牌会让对面白摸一张，除非能直接击杀）；有装备区牌才发动
            const liyuVictim = state.generals[Number(ctx.lvbu_liyu_targetIndex ?? -1)]
            if (!liyuVictim?.alive) break
            const liyuHasEquip = equippedCards(liyuVictim).length > 0
            const liyuLethal = liyuVictim.hp <= 1
            if (liyuHasEquip || liyuLethal) payload.action = 'confirm'
            break
        }
        case 'lidian_xunxun': {
            if (state.deck.length >= 2) payload.action = 'confirm'
            break
        }
        case 'lingtong_xuanfeng': {
            const xfTargets = (ctx.lingtong_xuanfeng_candidates as number[]) ?? []
            if (xfTargets.length > 0) payload.action = 'confirm'
            break
        }
        case 'caifuren_qieting': {
            // 窃听带 equip/draw 选项：必须按选项表走 pickSkillOption，直接回 confirm 会被
            // 确认处理器当成“摸一张”，既不会拿装备，牌堆空时还会误判成放弃
            const qtOptions = ctx.options as { action: string; label: string }[] | undefined
            if (qtOptions && qtOptions.length > 0) {
                payload.action = pickSkillOption(state, self, playerId, 'caifuren_qieting', qtOptions, ctx)
            } else if (state.deck.length > 0) {
                payload.action = 'confirm'
            }
            break
        }
        case 'taishici_hanzhan': {
            // 酣战①：对手改为随机出牌，只有在对手是敌方且手牌≥2（随机才可能打乱其大牌选择）时划算
            const pinOpp = state.pindian
                ? state.generals[state.pindian.opponentIndex]
                : undefined
            if (pinOpp && pinOpp.hand.length >= 2 && isEnemy(state, pinOpp, playerId)) payload.action = 'confirm'
            break
        }
        case 'zhangfei_tishen': {
            // 替身：限定技，损失2点体力以上或濒死时才用
            if (self && (self.maxHp - self.hp >= 2 || self.hp <= 1)) payload.action = 'confirm'
            break
        }
        case 'wangyi_zhenlie':
        case 'wangyi_jie_zhenlie': {
            // 贞烈：失去1点体力令对方使用的牌无效，只对敌方的牌发动
            const zlSourceIdx = ctx.attackerIndex
            const zlSource = typeof zlSourceIdx === 'number' ? state.generals[zlSourceIdx] : undefined
            if (self && self.hp > 1 && zlSource && isEnemy(state, zlSource, playerId)) {
                payload.action = 'confirm'
            }
            break
        }
        case 'jushou_jianying': {
            if (state.deck.length > 0) payload.action = 'confirm'
            break
        }
        case 'yujin_mou_xiayuan': {
            // 狭援：弃两张手牌补回队友护甲，只在目标是友方且自己手牌/血线撑得住时发动；
            // 只剩两张手牌且自己已残血时不把防御牌打空。
            const xyTarget = state.generals[ctx.yujin_mou_xiayuan_targetIndex as number]
            if (xyTarget && self?.alive && !isEnemy(state, xyTarget, playerId)
                && self.hand.length >= 2
                && (self.hand.length > 2 || self.hp >= 2)) {
                payload.action = 'confirm'
            }
            break
        }
        case 'yujin_mou_jieyue': {
            // 节钺：结束阶段白送队友1点护甲并可能收回一张牌
            payload.action = 'confirm'
            break
        }
        case 'caopi_jie_fangzhu':
        case 'simayi_shen_fangzhu': {
            // 极略·放逐（神司马懿）复用同一段结算，只是阶段键与文案不同
            const fzStage = ctx.caopi_jie_fangzhu_stage ?? ctx.simayi_shen_fangzhu_stage
            if (fzStage === 'choice') {
                // 被放逐者的二选一：手牌够弃、且血线吃紧时宁可翻面
                const lost = Math.max(0,
                    ((ctx.caopi_jie_fangzhu_lost ?? ctx.simayi_shen_fangzhu_lost) as number) ?? 0)
                const own = self ? self.hand.length + equippedCards(self).length : 0
                // 选项里「弃置」可能被引擎标成 disabled（牌不够 X）——置灰项一律不报
                const fzOpts = (ctx.options ?? []) as { action: string; disabled?: boolean }[]
                const fzDisabled = (a: string) => !!fzOpts.find(o => o.action === a)?.disabled
                payload.action = (!self || self.hp <= 1 || own < lost || own < lost + 2 || fzDisabled('discard'))
                    ? 'draw' : 'discard'
                break
            }
            if (skillId === 'simayi_shen_fangzhu') break
            // 发动者：场上有敌人就发
            const fzCands = (ctx.candidateIndices as number[]) ?? []
            if (fzCands.some(i => state.generals[i] && isEnemy(state, state.generals[i], playerId))) {
                payload.action = 'confirm'
            }
            break
        }
        case 'caopi_jie_xingshang': {
            // 行殇：能拿牌就拿牌，没牌可拿才回体力
            const xsOptions = (ctx.options as Array<{ action?: string }> | undefined) ?? []
            payload.action = xsOptions.some(o => o.action === 'take') ? 'take' : 'heal'
            break
        }
        case 'zhoutai_fenji': {
            // 奋激：失去1点体力令一名角色摸两张牌；只给队友（含自己）补牌，给敌人等于白送两
            const fenjiVictim = state.generals[(ctx.zhoutai_fenji_victimIndex as number) ?? -1]
            if (self && self.hp > 1 && fenjiVictim?.alive && !isEnemy(state, fenjiVictim, playerId)) {
                payload.action = 'confirm'
            }
            break
        }
        case 'xushu_zhuhai': {
            // 诛害：只对敌方补刀
            const zhTarget = state.generals[ctx.xushu_zhuhai_targetIndex as number]
            if (zhTarget?.alive && isEnemy(state, zhTarget, playerId)) payload.action = 'confirm'
            break
        }
        case 'xushu_zhuhai_choice': {
            // 诛害：残血敌人优先当【杀】；健康卖血将、防御充足打不进去、有关键装备/明牌时优先当【过河拆桥】
            const zhIdx = ctx.xushu_zhuhai_targetIndex as number
            const zhTarget = state.generals[zhIdx]
            if (!zhTarget?.alive) {
                payload.action = 'dismantle'
                break
            }
            const zhLowHp = zhTarget.hp <= 2
            const zhSellBlood = damageBackfire(zhTarget) > 0
            const zhDefense = zhTarget.hand.filter(c => isDodge(c) || isPeach(c)).length
                + (zhTarget.equip?.armor ? 1 : 0)
            const zhTough = zhDefense >= 2 || zhTarget.hand.length >= 4
            const zhEquips = Object.values(zhTarget.equip ?? {}).filter(Boolean).length
            const zhKnown = knownHand(state, zhIdx).length > 0
            const zhPreferSlash = zhLowHp || (!zhSellBlood && !zhTough && zhEquips === 0 && !zhKnown)
            payload.action = zhPreferSlash ? 'slash' : 'dismantle'
            break
        }
        case 'guanping_jie_longyin': {
            // 龙吟：黑杀无过牌尽量少开（只弃废牌）；红杀可弃废牌换一张。两类都要保留
            // 手里最后一张红牌给竭勇，也不交桃/闪/无懈
            if (!self || (self.hand.length === 0 && equippedCards(self).length === 0)) break
            const lyRedSlash = !!ctx.guanping_jie_longyin_red
            const lyRedCards = [...self.hand, ...equippedCards(self)]
                .filter(c => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND)
            const lyLastRed = lyRedCards.length === 1 ? lyRedCards[0] : undefined
            const lyCost = [...self.hand, ...equippedCards(self)]
                .filter(c => c.id !== lyLastRed?.id)
                .filter(c => !isPeach(c) && !isDodge(c) && c.name !== TrickCardName.NEGATE)
                .sort((a: any, b: any) => keepValue(a) - keepValue(b))[0]
            const lyLimit = lyRedSlash ? 95 : 58
            if (lyCost && keepValue(lyCost) <= lyLimit) payload.action = 'confirm'
            break
        }
        case 'linglie_ningzhun_option': {
            // 凝准：场上有值得搬的牌时优先“移动场上的一张牌”（拆敌方防具/武器、移走己方判定牌），
            // 否则选“攻击范围+1”帮助把狩虎目标重新纳入攻击范围（进而刷新狩虎）
            if (!self?.alive) break
            const lzOpts = ((ctx.options as { action?: string }[] | undefined) ?? []).map(o => String(o.action ?? ''))
            const lzFieldWorth = state.generals.some(g => {
                if (!g.alive) return false
                const ally = !isEnemy(state, g, playerId)
                if (ally && g.judgeZone.length > 0) return true
                if (!ally && (g.equip?.armor || g.equip?.weapon || g.equip?.plus_horse
                    || g.equip?.minus_horse || g.equip?.treasure || g.judgeZone.length > 0)) return true
                return false
            })
            if (lzOpts.includes('3') && lzFieldWorth) payload.action = '3'
            else if (lzOpts.includes('2')) payload.action = '2'
            else if (lzOpts.includes('3')) payload.action = '3'
            else if (lzOpts.includes('1')) payload.action = '1'
            break
        }
        case 'lechen_porui': {
            // 破锐：目标选本回合失去牌最多的敌人，失牌越多杀越多；交牌代价（X 张手牌）过大时保守放弃
            if (!self?.alive) break
            const lcCands = ((ctx as any).lechen_porui_candidates as number[] | undefined) ?? []
            const lcFoes = lcCands
                .map(i => ({ i, g: state.generals[i] }))
                .filter(({ g }) => !!g?.alive && isEnemy(state, g, playerId))
            if (lcFoes.length === 0) break
            const lcBest = lcFoes.sort((a, b) => (b.g.cardLossCount ?? 0) - (a.g.cardLossCount ?? 0))[0]
            const lcX = Math.min(5, lcBest.g.cardLossCount ?? 0)
            const lcNoGive = !!(self as any).lechenGonghuDamageDone
            const lcCost = 1
            if (lcNoGive || self.hp <= 1 && lcBest.g.hp <= 1) { payload.action = 'confirm'; break }
            const lcLeft = self.hand.length - lcCost
            if (lcLeft >= lcX || lcBest.g.hp <= lcX + 1 || lcX >= 2) payload.action = 'confirm'
            break
        }
        case 'dongcheng_chengzhao': {
            // 拼点要耗一张手牌，自己手牌少时不强行拼（至少留一张防御/后手）
            if (self?.alive && self.hand.length >= 2) payload.action = 'confirm'
            break
        }
        case 'jiangwei_mou_ranji': {
            // 燃己：阶段数=体力值时可同时获得困奋+诈降；满血满牌觉醒只补牌，收益低，保留限定技
            const rjOptions = ((ctx.options as { action: string }[] | undefined) ?? []).map(o => o.action)
            // 满血满牌觉醒只把资源推到上限、还背上不回血 debuff，保留限定技
            if (self && self.hp >= self.maxHp && self.hand.length >= self.maxHp) payload.action = 'decline'
            else if (rjOptions.includes('both')) payload.action = 'both'
            else if (rjOptions.includes('zhaoxiang')) payload.action = 'zhaoxiang'
            else if (rjOptions.includes('kunfen')) payload.action = 'kunfen'
            break
        }
        case 'jiangwei_mou_zhuri_lose': {
            // 逐日没赢：低血线宁可失去技能直到回合结束，也不继续失血
            if (self) payload.action = self.hp <= 2 ? 'loseSkill' : 'loseHp'
            break
        }
        case 'jiangwei_mou_zhuri_use': {
            // 逐日拼赢：有可使用的拼点牌就用掉（计入本回合用过牌的阶段数）
            const zrUse = ((ctx.options as { action: string }[] | undefined) ?? [])
                .find(o => o.action.startsWith('use:'))
            if (zrUse) payload.action = zrUse.action
            break
        }
        case 'huzun_zhantao': {
            // 斩涛：无代价判定反击，确认
            if (self?.alive) payload.action = 'confirm'
            break
        }
        case 'huzun_anjing': {
            // 安境：只给己方受伤角色补牌回血，优先体力最低者；全是敌人受伤则放弃
            if (!self?.alive) break
            const hjx = Math.max(1, Number(ctx.huzun_anjing_x ?? 1))
            const hjCands = ((ctx.targetCandidates as number[] | undefined) ?? [])
                .filter(i => state.generals[i]?.alive && state.generals[i].hp < state.generals[i].maxHp)
            const hjPick = hjCands
                .map(i => ({ i, g: state.generals[i] }))
                .filter(({ g }) => !isEnemy(state, g, playerId))
                .sort((a, b) => a.g.hp - b.g.hp || a.i - b.i)
                .slice(0, hjx)
                .map(({ i }) => i)
            if (hjPick.length > 0) {
                payload.action = 'confirm'
                payload.targetIndices = hjPick
            }
            break
        }
        case 'jiangwei_mou_ranji_adjust': {
            // 燃己：缺血补血，否则补手牌
            payload.action = self && self.hp <= self.maxHp - 2 ? 'hp' : 'hand'
            break
        }
        case 'jiangwei_mou_kunfen': {
            // 困奋：1点体力换两张牌，受伤前才发动
            if (self && self.hp > 1) payload.action = 'loseHp'
            break
        }
        case 'setup_kingdom': {
            // 开局势力：优先保持武将牌上的固有势力，其余取第一个可选项
            const kdOptions = ((ctx.options as { action: string }[] | undefined) ?? []).map((o) => o.action)
            const kdNative = self ? getGeneralById(self.generalId)?.kingdom : undefined
            payload.action = kdNative && kdOptions.includes(kdNative) ? kdNative : kdOptions[0]
            break
        }
        case 'xiaoqiao_jie_hongyan': {
            // 红颜：男性角色的含花色技能，优先选能摸牌/回复这类纯收益的，其次取第一个
            const hy2Options = ((ctx.options as { action: string; desc?: string }[] | undefined) ?? [])
            const hy2Rank = (o: { desc?: string }) => {
                const d = o.desc ?? ''
                if (/摸|回复|回复体力/.test(d)) return 0
                if (/弃置|伤害/.test(d)) return 2
                return 1
            }
            const hy2Pick = [...hy2Options].sort((a, b) => hy2Rank(a) - hy2Rank(b))[0]
            if (hy2Pick) payload.action = hy2Pick.action
            break
        }
        case 'huban_huiyun': {
            // 晖云：对队友优先让其使用展示牌/手牌再重铸（帮其汰换或找杀）；对敌方只取摸一张保底
            const hyOptions = ((ctx.options as { action: string }[] | undefined) ?? [])
                .map((o) => o.action)
            const hyTarget = state.generals[Number(ctx.huban_huiyun_targetIndex ?? -1)]
            const hyShownId = String(ctx.huban_huiyun_shownCardId ?? '')
            const hyUsable = (c: Card | undefined) => !!c && !(
                (c.category === CardCategory.BASIC && c.name === BasicCardName.DODGE)
                || (c.category === CardCategory.TRICK && c.name === TrickCardName.NEGATE))
            if (hyTarget?.alive && !isEnemy(state, hyTarget, playerId)) {
                const hyShownCard = hyTarget.hand.find(c => c.id === hyShownId)
                if (hyUsable(hyShownCard) && hyOptions.includes('shown')) payload.action = 'shown'
                else if (hyTarget.hand.some(c => hyUsable(c)) && hyOptions.includes('hand')) payload.action = 'hand'
                else if (hyOptions.includes('draw')) payload.action = 'draw'
                else if (hyOptions.length > 0) payload.action = hyOptions[0]
            } else {
                payload.action = hyOptions.includes('draw') ? 'draw'
                    : hyOptions.includes('hand') ? 'hand'
                        : hyOptions[0]
            }
            break
        }
        case 'xushao_pingjian': {
            // 评荐：随机三个技能，按将池技能评分取最强的；旧实现只在手写短名单里挑、否则兜底第一项
            const pjOptions = ((ctx.options as { action: string }[] | undefined) ?? [])
                .map((o) => o.action)
            const pjPick = [...pjOptions]
                .sort((a, b) => skillScoreOf(b) - skillScoreOf(a)
                    || pjOptions.indexOf(a) - pjOptions.indexOf(b))[0]
            if (pjPick) payload.action = pjPick
            break
        }
        case 'lvmeng_jie_botu': {
            // 博图（界吕蒙 / SP吕蒙）：额外回合本是纯收益；两手空空、无装备且牌堆也空时额外回合打不出牌，放弃；否则确认
            const btPool = (self?.hand.length ?? 0) + Object.values(self?.equip ?? {}).filter(Boolean).length
            if (btPool > 0 || state.deck.length > 0) payload.action = 'confirm'
            break
        }
        case 'caomao_juetao': {
            // 决讨：体力为1时依次使用牌堆底的牌，选体力最低的敌方为目标
            const jtCandidates = (ctx.caomao_juetao_candidates as number[]) ?? []
            const jtEnemies = jtCandidates.filter((idx) =>
                state.generals[idx]?.alive && isEnemy(state, state.generals[idx], playerId))
            const jtPool = jtEnemies.length > 0 ? jtEnemies : jtCandidates
            if (jtPool.length === 0) break
            payload.action = 'confirm'
            payload.targetIndex = [...jtPool]
                .sort((a, b) => state.generals[a].hp - state.generals[b].hp)[0]
            break
        }
        case 'caomao_qianlong': {
            // 潜龙：牌堆有牌且已损失体力值>0 才确认；拿不拿/拿几张在观星选牌分支按保留价值筛
            if (state.deck.length > 0 && (ctx.caomao_qianlong_max ?? 0) > 0) payload.action = 'confirm'
            break
        }
        case 'caiwenji_jie_duanchang': {
            // 断肠：被迫失去一个技能，优先放弃将池评分最低（最不关键）的；旧实现固定取列表最后一项
            const dcOptions = (ctx.options as { action: string }[] | undefined) ?? []
            const dcPick = [...dcOptions]
                .sort((a, b) => skillScoreOf(a.action) - skillScoreOf(b.action)
                    || dcOptions.indexOf(a) - dcOptions.indexOf(b))[0]
            if (dcPick) payload.action = dcPick.action
            break
        }
        case 'caiwenji_jie_duanchang_option': {
            // 断肠（新版二选一）：击杀者牌多（≥2 张）时优先清空其所有牌；
            // 否则优先拆掉其一个技能；击杀者空城时只能拆技能。
            const dcPickOptions = (ctx.options as { action: string }[] | undefined) ?? []
            const dcKiller = state.generals[(ctx.caiwenji_jie_duanchang_killerIndex as number) ?? -1]
            const dcKillerCards = dcKiller && dcKiller.alive
                ? dcKiller.hand.length + equippedCards(dcKiller).length : 0
            const hasDcDiscard = dcPickOptions.some(o => o.action === 'discard')
            const hasDcLose = dcPickOptions.some(o => o.action === 'lose')
            if (hasDcDiscard && dcKillerCards >= 2) payload.action = 'discard'
            else if (hasDcLose) payload.action = 'lose'
            else if (dcPickOptions.length > 0) payload.action = dcPickOptions[0].action
            break
        }
        case 'caiwenji_jie_qvzhong': {
            // 曲终：把本回合弃置的牌当【杀】，只在攻击范围内有敌人时发动；候选里全是队友就不用
            const qzOptions = (ctx.options as { action: string }[] | undefined) ?? []
            const qvTargets = (ctx.caiwenji_jie_qvzhong_targets as number[] | undefined) ?? []
            const qvFoe = qvTargets.some((i) => {
                const qvG = state.generals[i]
                return !!qvG?.alive && isEnemy(state, qvG, playerId)
            })
            if (qvFoe && qzOptions.length > 0) payload.action = qzOptions[0].action
            break
        }
                case 'pangtong_sp_guolun_swap': {
            // 过论：用最不值钱的牌交换，净赚对方一张牌
            const glMine = self
                ? [...self.hand].sort((a, b) => keepValue(a) - keepValue(b))[0]
                : undefined
            if (glMine) {
                payload.action = 'confirm'
                payload.cardId = glMine.id
            }
            break
        }
        case 'lusu_jie_haoshi_guard': {
            // 好施（界鲁肃）：把一张牌交给己方鲁肃，团队内部转移，直接交
            const hgOwner = state.generals[ctx.lusu_jie_haoshi_guardOwnerIndex as number]
            if (hgOwner && !isEnemy(state, hgOwner, playerId)) payload.action = 'confirm'
            break
        }
        case 'feiyi_hezhong': {
            // 和衷（费祎）：展示并摸一张，纯赚
            payload.action = 'confirm'
            break
        }
        case 'liyan_duliang_choice': {
            // 督粮（李严）：牌堆还有牌就翻牌堆顶（基本牌交给目标），否则让其多摸一张
            payload.action = state.deck.length >= 2 ? 'peek' : 'draw'
            break
        }
        case 'feiyi_hezhong_mode': {
            // 和衷（费祎）：只算普通锦囊（延时锦囊不触发额外结算），并优先可命中数量更多的方向
            const hzShown = (ctx.feiyi_hezhong_mode_shown as number) ?? 0
            const hzTricks = self
                ? self.hand.filter((c) => c.category === CardCategory.TRICK && c.trickType === TrickType.INSTANT)
                : []
            const hzOptions = ((ctx.options as { action: string }[] | undefined) ?? [])
                .map((o) => o.action)
            const hzGreater = hzTricks.filter((c) => c.value > hzShown).length
            const hzLess = hzTricks.filter((c) => c.value < hzShown).length
            if (hzOptions.includes('greater') && hzGreater > 0 && hzGreater >= hzLess) {
                payload.action = 'greater'
            } else if (hzOptions.includes('less') && hzLess > 0) {
                payload.action = 'less'
            } else if (hzOptions.includes('greater') && hzGreater > 0) {
                payload.action = 'greater'
            } else {
                payload.action = 'skip'
            }
            break
        }
        case 'yuejin_xiaoguo': {
            // 骁果：弃一张手牌，令该角色选「弃装备且你摸一张」或「受1点伤害」。
            // 这是压对方的手段，用在队友身上等于逼队友弃装备或挨打——只对敌方发动。
            const xgTarget = state.generals[ctx.yuejin_xiaoguo_targetIndex as number]
            if ((ctx as any).xijueCost) {
                // 袭爵（张虎乐綝）：需要移去“爵”并弃一张基本牌；任一付不出就不喊发动
                const xgBasicIds = (ctx.candidateCardIds as string[] | undefined) ?? []
                const hasBasic = (self?.hand ?? []).some(c => c.category === CardCategory.BASIC
                    && (xgBasicIds.length === 0 || xgBasicIds.includes(c.id)))
                if ((self?.jueMarks ?? 0) <= 0 || !hasBasic) break
            }
            if (xgTarget?.alive && isEnemy(state, xgTarget, playerId)
                && (self?.hand.length ?? 0) > 0) payload.action = 'confirm'
            break
        }
        case 'diaochan_biyue': {
            // 闭月通常发；只有摸这一张会破坏队友的换牌配合时才放弃：
            // - 缔盟：队友（鲁肃）会把貂蝉当换牌对象，摸的牌会直接送给敌人；
            // - 清忠：本来最少手牌的是队友，摸一张后最少变成敌人，鲁肃会把牌送给敌人。
            const biyueParts = state.generals
                .map((g, index) => ({ index, g }))
                .filter(({ g }) => g.alive)
            const alliesForCoop = biyueParts.filter(({ g }) => !isEnemy(state, g, playerId))
            const enemiesForCoop = biyueParts.filter(({ g }) => isEnemy(state, g, playerId))
            const biyueHarmful = self ? biyueParts.some(({ index: mateIndex, g: mate }) => {
                if (mateIndex === targetIndex || isEnemy(state, mate, playerId)) return false
                if ((knowsSkill(mate, 'lusu_dimeng') || knowsSkill(mate, 'lusu_jie_dimeng'))
                    && mate.hand.length >= 2) {
                    const preview = biyueParts.map(({ index, g }) => ({
                        index,
                        g: { hand: index === targetIndex ? [...g.hand, { id: '__biyue_preview__' }] : g.hand },
                    }))
                    const pair = pickDimengPair(
                        preview.filter(({ index }) => alliesForCoop.some((a) => a.index === index)),
                        preview.filter(({ index }) => enemiesForCoop.some((e) => e.index === index)),
                        mateIndex,
                        mate.hand.length,
                    )
                    if (pair?.ally === targetIndex) return true
                }
                if (knowsSkill(mate, 'luzhi_qingzhong')) {
                    const others = biyueParts.filter(({ index }) => index !== mateIndex)
                    const minInfo = (selfHand: number) => {
                        const counts = others.map(({ index, g }) => ({
                            index, g, count: index === targetIndex ? selfHand : g.hand.length,
                        }))
                        const min = Math.min(...counts.map((entry) => entry.count))
                        const atMin = counts.filter((entry) => entry.count === min)
                        return { hasAllyMin: atMin.some(({ g }) => !isEnemy(state, g, playerId)) }
                    }
                    if (minInfo(self.hand.length).hasAllyMin && !minInfo(self.hand.length + 1).hasAllyMin) {
                        return true
                    }
                }
                return false
            }) : false
            if (!biyueHarmful && state.deck.length > 0) payload.action = 'confirm'
            break
        }
        case 'zumao_yinbing': {
            // 引兵：把非基本牌置于武将牌上，受伤后移去一张并摸一张。
            // 只动手牌——把已装备的武器/防具也存进去等于自废装备，换来的只是受伤后摸一张，净亏。
            if (self && self.hand.some((c) => c.category !== CardCategory.BASIC)) payload.action = 'confirm'
            break
        }
        case 'daqiao_liuli': {
            // 流离：弃1牌，把这张杀转给攻击范围内的另一角色。
            // 优先转给攻击范围内的敌人；若大乔是被集火目标且范围内没有敌人，
            // 才考虑把伤害转给卖血队友（不卖血的队友挨刀纯亏）。
            const attacker = state.generals[ctx.attackerIndex ?? -1]
            if (!self) break
            const needed = Number(ctx.requiredDodges ?? 1)
            // 弃掉武器后攻击范围会变为 1，需按弃牌后的范围判断能否转移
            const inRangeAfter = (card: Card, g: GameState['generals'][number]) => {
                // 同裳共享：自己没武器时攻击范围也来自伙伴的武器；弃掉自己的武器才回落到 1
                const effWeapon = aiWeaponCard(state, self)
                const range = effWeapon?.id === card.id ? 1 : (effWeapon?.attackRange ?? 1)
                return getAttackRange(self, g, state.generals).distance <= range
            }
            const enemyTargetsFor = (card: Card) => state.generals.filter(
                (g) => g.alive && g !== self && g !== attacker && isEnemy(state, g, playerId) && inRangeAfter(card, g))
            const allyBackfire = (g: GameState['generals'][number]) =>
                damageBackfire(g) + ((aiHasArmor(state, g, EquipmentCardName.NIOH_SHIELD)
                    || aiHasArmor(state, g, EquipmentCardName.VINE)) ? 3 : 0)
            // 攻略：优先转给敌方核心/卖血队友（郭嘉、曹操）或仁王盾/藤甲队友；不把伤害丢给残血或普通队友
            const sellBloodTargetsFor = (card: Card) => state.generals.filter(
                (g) => g.alive && g !== self && g !== attacker
                    && !isEnemy(state, g, playerId) && g.hp > 1
                    && allyBackfire(g) > 0 && inRangeAfter(card, g))
            const cards = [...self.hand, ...equippedCards(self)]
                .sort((a, b) => keepValue(a) - keepValue(b))
            const payEnemy = cards.find((card) => enemyTargetsFor(card).length > 0)
            const payAlly = cards.find((card) => sellBloodTargetsFor(card).length > 0)
            if (!payEnemy && !payAlly) break
            const dodge = [...self.hand].filter(isDodge).sort((a, b) => keepValue(a) - keepValue(b))[0]
            // 不用闪就得全额吃伤害；用闪则每张按 needed 张计（方天画戟等多段杀）。
            const dodgeCost = dodge ? keepValue(dodge) * Math.max(1, needed) : Number.POSITIVE_INFINITY
            let chosen: Card | undefined
            let chosenCost = Number.POSITIVE_INFINITY
            if (payEnemy) {
                const cost = keepValue(payEnemy)
                if (cost <= dodgeCost) {
                    chosen = payEnemy
                    chosenCost = cost
                }
            }
            if (payAlly) {
                const backfire = Math.max(...sellBloodTargetsFor(payAlly).map(allyBackfire))
                // 卖血队友把这一刀变成收益，折算后成本更低才值得牺牲队友体力。
                const cost = keepValue(payAlly) - backfire * 2
                if (cost <= dodgeCost && cost < chosenCost) {
                    chosen = payAlly
                    chosenCost = cost
                }
            }
            if (chosen) {
                payload.action = 'confirm'
                payload.cardId = chosen.id
            }
            break
        }
        case 'xiaoqiao_tianxiang':
        case 'xiaoqiao_jie_tianxiang': {
            // 天香：弃♥牌把伤害转出去。没有正收益目标且自己不会死时宁可自己吃伤害。
            if (!self) break
            const jie = skillId === 'xiaoqiao_jie_tianxiang'
            const isHeartLike = (c: Card) =>
                c.suit === CardSuit.HEART ||
                (c.suit === CardSuit.SPADE && knowsSkill(self, 'xiaoqiao_hongyan'))
            const hearts = (jie ? [...self.hand, ...equippedCards(self)] : self.hand).filter(isHeartLike)
            if (hearts.length === 0) break
            const cheapest = [...hearts].sort((a, b) => keepValue(a) - keepValue(b))[0]
            const amount = (ctx.damageAmount as number) || 1
            const targetChoice = pickTianxiangTarget(state, targetIndex, {
                attackerIndex: ctx.attackerIndex as number | undefined,
                damageAmount: amount,
                jie,
                discardedCard: jie ? cheapest : undefined,
            })
            if (!targetChoice) break
            // 用户口径：小乔只要有天香牌通常会转移伤害保住自己的血线。
            // 目标由 pickTianxiangTarget 挑：优先敌人（避开卖血收益高的敌人，能击杀/普通敌人更优）。
            payload.action = 'confirm'
            if (!jie) payload.cardId = cheapest.id
            break
        }
        case 'equip_stone_axe': {
            // 贯石斧：弃2张牌让杀命中，只在能斩杀或打主帅时值得
            const axeTarget = state.generals[ctx.targetIndex ?? -1]
            if (!self || !axeTarget?.alive) break
            const worthIt = axeTarget.hp <= 2 || isLordRole(axeTarget.seatRole)
            if (!worthIt) break
            const axeId = self.equip.weapon?.id
            const cardIds = lowestValueCardsWithEquip(self, 2, axeId ? [axeId] : [])
            if (cardIds.length === 2) {
                payload.action = 'confirm'
                payload.cardIds = cardIds
            }
            break
        }
        case 'equip_green_dragon': {
            // 青龙偃月刀：再出一张杀追杀（黠慧锁定的杀拿不出去）
            const slash = self?.hand.find((c) => isSlash(c) && !xiahuiLocksCard(self, c))
            if (slash) {
                payload.action = 'confirm'
                payload.cardId = slash.id
            }
            break
        }
        case 'equip_ice_sword': {
            // 寒冰剑：弃目标2张牌代替伤害。只在两种情形发动：
            //   1) 这一刀是敌人卖血收益（不希望造成伤害）；
            //   2) 能拆到明的高价值牌（关键装备、已知手牌中的桃/酒等）。
            // 其余情况直接造成伤害；只能拆1张牌或足以击杀时一律不发动。
            const iceTarget = state.generals[ctx.targetIndex ?? -1]
            if (!self || !iceTarget?.alive) break
            const iceAttack = ctx.attackCard as Card | undefined
            const iceNature = iceAttack ? slashNature(iceAttack) : 'normal'
            const iceDamageCtx = {
                state,
                source: self,
                amount: (ctx.killDamage as number) ?? 1,
                nature: iceNature,
                ignoresArmor: iceAttack?.ignoreArmor === true || (self.zhongyiCards?.length ?? 0) > 0,
            }
            const iceDamage = effectiveDamage(iceTarget, iceDamageCtx)
            if (iceTarget.hp <= iceDamage) break
            const stealableEquip = stealableEquipSlots(iceTarget)
            if (iceTarget.hand.length + stealableEquip.length < 2) break
            const isFoe = isEnemy(state, iceTarget, playerId)
            const sellBlood = isFoe && (damageBackfire(iceTarget) > 0
                || damageTriggerValue(iceTarget, iceDamageCtx) >= 8)
            const keyEquip = isFoe && stealableEquip.some((slot) => {
                const equip = iceTarget.equip[slot]
                return !!equip && (equip.name === EquipmentCardName.CROSSBOW
                    || equipCardValue(equip) >= 68)
            })
            const knownKeyHand = isFoe && knownHand(state, ctx.targetIndex!).some((c) =>
                c.name === BasicCardName.PEACH || c.name === BasicCardName.WINE
                || keepValue(c, iceTarget) >= 90)
            // 敌人是用牌能力强（嘲讽表 hand 系数高）且缺牌、血量健康的武将：
            // 弃掉两张未知手牌比打 1 点血更能打乱其后续回合。
            const strongLowHand = isFoe
                && iceTarget.hand.length > 0 && iceTarget.hand.length <= 2
                && iceTarget.hp >= 3 && iceTarget.hp > iceTarget.maxHp / 2
                && tauntPresetOf(iceTarget.generalId).hand >= 6
            if (sellBlood || keyEquip || knownKeyHand || strongLowHand) payload.action = 'confirm'
            break
        }
        case 'equip_kylin_bow': {
            // 麒麟弓：目标有马才发动（放弃同样造成伤害）。
            // 注意：confirm 后的 EQUIP_KYLIN_BOW_CHOICE 会先造伤再弹出自身 pending，
            // 若本次伤害直接打死目标，濒死询问会被误弹出导致卡死，因此致死的伤害一律放弃。
            const bowTarget = state.generals[ctx.targetIndex ?? -1]
            const bowDamage = (ctx.killDamage as number) ?? 1
            const bowNature = (ctx.attackCard as Card | undefined)?.nature
            const chainRisk = !!bowTarget?.chained && (bowNature === 'fire' || bowNature === 'thunder')
            if (bowTarget?.alive &&
                (bowTarget.equip.plus_horse || bowTarget.equip.minus_horse) &&
                bowTarget.hp > bowDamage &&
                !chainRisk) {
                payload.action = 'confirm'
            }
            break
        }
        case 'equip_kylin_bow_auto': {
            // 只有一匹马：auto 分支会先移除自身再结算，安全；同样避开致死与铁索传导
            const bowTarget = state.generals[ctx.targetIndex ?? -1]
            const bowDamage = (ctx.killDamage as number) ?? 1
            const bowNature = (ctx.attackCard as Card | undefined)?.nature
            const chainRisk = !!bowTarget?.chained && (bowNature === 'fire' || bowNature === 'thunder')
            if (bowTarget?.alive && bowTarget.hp > bowDamage && !chainRisk) payload.action = 'confirm'
            break
        }
        case 'equip_double_swords': {
            // 雌雄双股剑：有手牌才能逼对方弃牌，否则等于白送对方一张牌
            if ((self?.hand.length ?? 0) > 0) payload.action = 'confirm'
            break
        }
        case 'chengong_mingce': {
            // 明策：受牌者的选择 —— 能对敌方出杀就出杀，否则摸一张牌
            const mingceIdx = ctx.chengong_mingce_slashTargetIndex as number
            const mingceTarget = typeof mingceIdx === 'number' && mingceIdx >= 0
                ? state.generals[mingceIdx] : undefined
            payload.action = mingceTarget?.alive && isEnemy(state, mingceTarget, playerId)
                ? 'mingce_slash'
                : 'mingce_draw'
            break
        }
        case 'fuwan_moukui': {
            // 谋溃：摸一 / 弃一；无论选哪项，杀被闪抵消时都要还一张，故优先拆敌方关键牌
            const moukuiTarget = state.generals[ctx.fuwan_moukui_targetIndex ?? -1]
            const moukuiHasCard = !!moukuiTarget && moukuiTarget.alive &&
                (moukuiTarget.hand.length > 0 || equippedCards(moukuiTarget).length > 0)
            if (moukuiHasCard && isEnemy(state, moukuiTarget, playerId)) {
                payload.action = 'moukui_discard'
            } else {
                payload.action = 'moukui_draw'
            }
            break
        }
        case 'fuwan_jie_moukui': {
            // 谋溃（界伏完）：摸一 / 弃其一 / 都选；都选未造成伤害会失去1点体力，血量吃紧时不选
            const mkTarget = state.generals[ctx.fuwan_moukui_jingTargetIndex ?? -1]
            const mkSelf = state.generals[targetIndex]
            const mkOptions = (ctx.options as { action: string }[] | undefined) ?? []
            const mkHas = (a: string) => mkOptions.some((o) => o.action === a)
            if (mkTarget?.alive && isEnemy(state, mkTarget, playerId) && mkHas('moukui_jing_discard')) {
                const mkBoth = mkHas('moukui_jing_both') && (mkSelf?.hp ?? 3) > 2
                    && mkTarget.hand.length >= 2 && (mkSelf?.hand.length ?? 0) <= 2
                payload.action = mkBoth ? 'moukui_jing_both' : 'moukui_jing_discard'
            } else {
                payload.action = 'moukui_jing_draw'
            }
            break
        }
        case 'huanggai_jiangji': {
            // 将计：体力健康且缺牌时取【苦肉】换牌，否则取【诈降】打爆发
            const jjSelf = state.generals[targetIndex]
            payload.action = jjSelf && jjSelf.hand.length <= 2 && jjSelf.hp >= 3 ? 'zhaxiang' : 'kurou'
            break
        }
        case 'huanggai_jie_kurou': {
            const jkSelf = state.generals[targetIndex]
            const jkCards = jkSelf
                ? jkSelf.hand.length + Object.values(jkSelf.equip).filter(Boolean).length
                : 0
            if (jkSelf && jkSelf.hp >= 2 && jkCards > 0
                && state.generals.some(g => g.alive && g !== jkSelf)) {
                payload.action = 'confirm'
            } else {
                payload.action = 'decline'
            }
            break
        }
        case 'diaochan_jie_qiaoji': {
            // 巧计：手牌吃紧时取【离魂】换牌，否则取【离间】做控制
            const qjSelf = state.generals[targetIndex]
            payload.action = (qjSelf?.hand.length ?? 0) <= 2 ? 'lihun' : 'lijian'
            break
        }
        case 'xuchu_jie_luoyi': {
            // 裸衣：亮出牌堆顶 X 张（X=空白装备栏数），获得其中基本牌/武器牌/【决斗】并放弃摸牌。
            // 按实际牌堆顶看：没有空栏位/拿不到 2 张/没有攻击组件/打不到敌人时，不如正常摸 2。
            const luoyiSelf = state.generals[targetIndex]
            const luoyiEmpty = luoyiSelf
                ? EQUIP_SLOT_ORDER.filter((slot) => !luoyiSelf.equip[slot]).length
                : 0
            if (luoyiSelf && luoyiEmpty > 0) {
                const top = state.deck.slice(0, Math.min(luoyiEmpty, state.deck.length))
                const gained = top.filter((c) => c.category === CardCategory.BASIC
                    || (c.category === CardCategory.EQUIPMENT && c.equipSlot === EquipSlot.WEAPON)
                    || c.name === TrickCardName.DUEL)
                const topAttack = gained.some((c) => isSlash(c) || c.name === BasicCardName.WINE
                    || c.name === TrickCardName.DUEL
                    || (c.category === CardCategory.EQUIPMENT && c.equipSlot === EquipSlot.WEAPON))
                const handAttack = luoyiSelf.hand.some((c) => isSlash(c) || c.name === TrickCardName.DUEL)
                const reachable = state.generals.some((g) => g.alive
                    && isEnemy(state, g, playerId)
                    && getAttackRange(luoyiSelf, g, state.generals).inRange)
                if (gained.length >= 2 && (topAttack || handAttack) && reachable) payload.action = 'confirm'
            }
            break
        }
        case 'caifuren_xianzhou': {
            // 献州：对方在「令蔡夫人回复」与「对其攻击范围内至多 X 名角色各造成 1 点伤害」中二选一，
            // 必须回合法选项而非 confirm（confirm 会让该选项按放弃处理）
            const xzOptions = ctx.options as { action: string; label: string }[] | undefined
            if (xzOptions && xzOptions.length > 0) {
                payload.action = pickSkillOption(state, self, playerId, skillId, xzOptions, ctx)
            }
            break
        }
        case 'wangping_feijun': {
            // 飞军：敌方王平且自己有装备时交装备，避免其摸两张
            const feijunUser = state.generals[ctx.wangping_feijun_userIndex ?? -1]
            const feijunSelf = state.generals[targetIndex]
            if (feijunUser && feijunSelf && isEnemy(state, feijunUser, playerId)
                && equippedCards(feijunSelf).length > 0) {
                payload.action = 'confirm'
            }
            break
        }
        case 'xiahoudun_jing_ganglie': {
            // 刚烈（竞）：先选一名其他角色再判定，红色1点伤害、黑色弃其一张牌，牌堆非空且有其他角色就发动
            const ganglieJingSelf = state.generals[targetIndex]
            const ganglieJingOther = state.generals.some((g) => g.alive && g !== ganglieJingSelf)
            if (state.deck.length > 0 && ganglieJingSelf?.alive && ganglieJingOther) {
                payload.action = 'confirm'
            }
            break
        }
        case 'wangyi_miji': {
            // 秘计：已受伤时摸 X 张，总是发动
            const mijiSelf = state.generals[targetIndex]
            if (mijiSelf && mijiSelf.hp < mijiSelf.maxHp) payload.action = 'confirm'
            break
        }
        case 'wangyi_miji_give': {
            // 秘计交牌：只在有可交的队友时确认；无队友（或盟友全被空城拦截）时 decline，不资敌。
            // 候选口径与 respondSkillInteractions 的 SKILL_MIJI_GIVE 分支一致。
            const giver = state.generals[targetIndex]
            const hasAlly = !!giver && myGenerals(state, playerId).some(({ g, index }) =>
                g.alive && g !== giver && !kongchengGiftBlocked(state, index))
            if (hasAlly) payload.action = 'confirm'
            break
        }
        case 'sunqian_shuomeng': {
            // 说盟：双方各出一张手牌拼点，牌差本来就是 0——不是「必然损一张」。
            // 赢 = 视为【无中生有】（净 +1）；没赢 = 被【过河拆桥】拆一张（净 -1）。
            // 选牌口径与出牌层一致：用 shared.ts 的 pickShuomengPindianCard 取实际会出的那张，
            // 确认层按这张牌估胜算，不再按「固定最大点数」另算一套。
            const speaker = state.generals[targetIndex]
            if (!speaker || speaker.hand.length === 0 || state.deck.length === 0) break
            const played = pickShuomengPindianCard(speaker.hand, speaker)
            if (!played) break
            // ① 自己有 Q/K：基本稳赢，直接换【无中生有】
            if (played.value >= 12) {
                payload.action = 'confirm'
                break
            }
            // ② 对方手牌全是明牌且都比这张小：可以确保赢
            const smSureWin = aliveEnemies(state, playerId).some(({ index }) => {
                const foe = state.generals[index]
                if (!foe || foe.hand.length === 0) return false
                const known = knownHand(state, index)
                return foe.hand.every((c) => c.value < played.value && known.some((k) => k.id === c.id))
            })
            if (smSureWin) {
                payload.action = 'confirm'
                break
            }
            // ③ 自己不是被集火对象（体力健康）且手里还有 ≥2 张：全是小牌大概率拼输，但拼点本身能消耗
            //    对手一张牌，结果牌再传给队友；输了也只亏一张，可以试。残血被集火时留牌保命，不赌。
            if (speaker.hp >= speaker.maxHp - 1 && speaker.hand.length >= 2) {
                payload.action = 'confirm'
            }
            break
        }
        case 'dingfeng_jie_duanbing': {
            // 短兵：重合目标里只要有自己的敌人就发动
            const overlap = (ctx.dingfeng_duanbing_overlapIndices as number[]) ?? []
            const foeIdx = new Set(aliveEnemies(state, playerId).map(({ index }) => index))
            if (overlap.some(i => foeIdx.has(i))) payload.action = 'confirm'
            break
        }
        case 'wangji_qizhi': {
            const candidates = (ctx.wangji_qizhi_candidates as number[]) ?? []
            if (candidates.length > 0) payload.action = 'confirm'
            break
        }
        case 'wangji_jinqu': {
            // 进趋：结束阶段摸两张，然后弃至 X 张（X = 本回合【奇制】次数）。
            // 攻略口径：摸牌后最多弃 3 张可接受，再多回合外防御不足；残血要留 ≥2 张兜底。
            // X=0 时摸完再全弃，等于白扔一轮手牌，不发动。
            const jqLimit = Math.max(0, ctx.wangji_jinqu_qizhiLimit ?? 0)
            const jqHand = self?.hand.length ?? 0
            if (jqLimit <= 0) break
            const jqDiscard = Math.max(0, jqHand + 2 - jqLimit)
            const jqFloor = (self?.hp ?? 1) <= 1 ? 2 : 1
            if (jqDiscard <= 3 && jqLimit >= jqFloor) payload.action = 'confirm'
            break
        }
        case 'luxun_jie_lianying': {
            // 连营：令至多 X 名角色各摸一张。结算读 payload.targetIndices，不给就只有自己摸一张，
            // 等于白白浪费 X-1 个名额——按「自己 + 手牌最少的队友」补齐。
            if (state.deck.length > 0) {
                payload.action = 'confirm'
                const lyMax = Math.max(1, (ctx.luxun_jie_lianying_max as number) ?? 1)
                const lyMates = state.generals
                    .map((g, i) => ({ g, i }))
                    .filter(({ g, i }) => g.alive && i !== targetIndex && !isEnemy(state, g, playerId))
                    .sort((a, b) => a.g.hand.length - b.g.hand.length)
                payload.targetIndices = [targetIndex, ...lyMates.map((m) => m.i)].slice(0, lyMax)
            }
            break
        }
        case 'sunshangxiang_xiaoji': {
            if (state.deck.length > 0) payload.action = 'confirm'
            break
        }
        case 'dengai_tuntian': {
            if (state.deck.length > 0) payload.action = 'confirm'
            break
        }
        case 'pangde_jianchu': {
            // 鞬出：弃杀的目标一张牌，非基本牌则其不能闪；基本牌则其获得此【杀】。
            // 目标可能是被【借刀杀人】逼着砍的队友，那等于替对方拆牌，所以按敌我分流。
            const jcTarget = state.generals[ctx.pangde_jianchu_targetIndex as number]
            if (jcTarget && isEnemy(state, jcTarget, playerId)
                && (jcTarget.hand.length > 0 || equippedCards(jcTarget).length > 0)) {
                payload.action = 'confirm'
            }
            break
        }
        case 'xuyou_shicai': {
            if (state.deck.length > 0 || state.discard.length > 0) payload.action = 'confirm'
            break
        }
        case 'guotu_jigong': {
            if (self && self.hand.length <= 2) payload.action = 'confirm'
            break
        }
        case 'luji_zhenglun': {
            if (self && self.hand.length >= 2) payload.action = 'confirm'
            break
        }
        case 'fazheng_jie_xuanhuo': {
            // 界法正眩惑：手牌够两张、场上有两名其他角色时才发动
            const xhSelf = state.generals[targetIndex]
            const xhOthers = state.generals.filter(g => g.alive && g !== xhSelf).length
            if (xhSelf && xhSelf.hand.length >= 2 && xhOthers >= 2) payload.action = 'confirm'
            break
        }
        case 'xiahoushi_qiaoshi': {
            // 樵拾：与当前回合角色各摸一张，然后手牌数不相等则本技能本轮失效。
            // 当前回合角色是敌人时，等于替对面补一张还把自己的技能搭进去，只在队友/自己回合发动。
            const qsPartner = state.generals[(ctx.xiahoushi_qiaoshi_partnerIndex as number) ?? -1]
            if (qsPartner?.alive && !isEnemy(state, qsPartner, playerId)) payload.action = 'confirm'
            break
        }
        case 'masu_zhiman': {
            const zhimanVictim = state.generals[ctx.masu_zhiman_targetIndex as number]
            if (zhimanVictim && isEnemy(state, zhimanVictim, playerId)
                && (zhimanVictim.hand.length > 0 || equippedCards(zhimanVictim).length > 0)) {
                payload.action = 'confirm'
            }
            break
        }
        // ══ 乱斗版扩展（五）：新增武将（确认类） ══
        case 'zhonghui_quanji': {
            // 权计：摸一张牌并把一张手牌变成“权”，只有收益
            if (state.deck.length > 0) payload.action = 'confirm'
            break
        }
        case 'zhangchunhua_shangshi': {
            // 伤逝：手牌补至已损体力，无代价
            if (state.deck.length > 0) payload.action = 'confirm'
            break
        }
        case 'zhangsong_qiangshi': {
            // 强识：有人有手牌就观看
            if (state.generals.some((g) => g.alive && g.hand.length > 0 && g !== self)) {
                payload.action = 'confirm'
            }
            break
        }
        case 'fuhuanghou_zhuikong': {
            // 惴恐：赢则封锁对方本回合的目标；输则给一张牌并挨一刀。
            // 大点牌占优才拼；低血线（1血）拼输会被视为吃杀，只在稳赢时拼。
            const ckFoe = state.generals[ctx.fuhuanghou_zhuikong_opponentIndex as number]
            const ckCards = self?.hand ?? []
            const ckFoeCards = ckFoe?.hand ?? []
            if (ckFoe && ckCards.length > 0 && ckFoeCards.length > 0) {
                const myBig = Math.max(...ckCards.map((c) => c.value))
                const foeBig = Math.max(...ckFoeCards.map((c) => c.value))
                const selfHp = self?.hp ?? 3
                if (myBig > foeBig || (myBig >= foeBig - 1 && selfHp >= 2)) payload.action = 'confirm'
            }
            break
        }
        case 'caochong_renxin':
        case 'caochong_shu_renxin': {
            // 仁心：翻面+弃装备牌救濒死队友；队友能靠自己的桃/酒或别的队友救下时不盲目翻面；
            // SP曹冲（数曹冲）同机制，濒死的是敌人时不救。
            const rxTarget = state.generals[Number(ctx.caochong_renxin_targetIndex ?? ctx.caochong_shu_renxin_targetIndex ?? -1)]
            const rxSelf = state.generals[targetIndex]
            const rxHasEquip = !!rxSelf && (equippedCards(rxSelf).length > 0
                || rxSelf.hand.some((c) => c.category === CardCategory.EQUIPMENT))
            if (rxTarget && rxHasEquip && !isEnemy(state, rxTarget, playerId)) {
                const needHeal = Math.max(1, 1 - rxTarget.hp)
                const savesFrom = (g: typeof rxTarget) => g.hand.filter((c) =>
                    c.name === BasicCardName.PEACH || c.name === BasicCardName.WINE).length
                const ownSaves = savesFrom(rxTarget)
                const teammateSaves = state.generals
                    .filter((g) => g.alive && g !== rxTarget && g !== rxSelf
                        && !isEnemy(state, g, playerId))
                    .reduce((sum, g) => sum + savesFrom(g), 0)
                // 已经翻面时仁心反而把武将翻回正面，没有“跳过下回合”的额外代价
                const alreadyFlipped = rxSelf.flipped === true
                if (alreadyFlipped || ownSaves + teammateSaves < needHeal) {
                    payload.action = 'confirm'
                }
            }
            break
        }
        case 'chunyuqiong_mou_wankang': {
            // 顽抗：手里没有【杀】时不要硬开（“抗”消不掉会在回合结束阵亡）
            if (self && self.hand.some((c) => isSlash(c))) payload.action = 'confirm'
            break
        }
        case 'huangquan_mou_tuicheng': {
            // 推诚：收到牌后选择交回或让给予者摸等量。
            // 友方给牌：选摸牌（双方都补牌）；敌方给牌：能交回就交回，避免让敌方额外过牌；不能交回时只能令其摸牌。
            const tcGiver = state.generals[Number(ctx.huangquan_mou_tuicheng_giverIndex ?? -1)]
            const tcCount = Math.max(0, Number(ctx.huangquan_mou_tuicheng_count ?? 0))
            const tcActions = ((ctx.options as { action?: string }[] | undefined) ?? []).map(o => String(o.action ?? ''))
            if (!self || !tcGiver?.alive || tcCount <= 0) break
            const tcCanReturn = tcActions.includes('return')
            const tcCanDraw = tcActions.includes('draw')
            const tcFriendly = !isEnemy(state, tcGiver, playerId)
            if (tcFriendly && tcCanDraw) payload.action = 'draw'
            else if (!tcFriendly && tcCanReturn) payload.action = 'return'
            else if (tcCanDraw) payload.action = 'draw'
            else if (tcCanReturn) payload.action = 'return'
            break
        }
        case 'jiangqin_jianyi': {
            // 俭衣：从本回合弃置入弃牌堆的防具中挑保留值最高的一张获得
            const jyIds = new Set(((ctx.jiangqin_jianyi_cardIds as string[] | undefined) ?? []))
            const jyCards = [...getCentralCards(state), ...state.discard].filter(c => jyIds.has(c.id))
            const jyBest = jyCards.sort((a, b) => equipCardValue(b) - equipCardValue(a))[0]
            if (jyBest) payload.action = `take:${jyBest.id}`
            break
        }
        case 'huaman_xizhan_ask': {
            // 嬉战：平时弃牌打回合外收益；残血或没牌可弃时失去体力；
            // 芳踪②只在该敌人攻击范围包含花鬘时挡住其伤害牌；若敌人根本打不到花鬘，保芳踪无防守收益，直接弃牌拿花色效果。
            // 防守价值读取公开明牌 + guessHand 预测其手牌里的伤害牌（杀/决斗/火攻/万箭；南蛮对花鬘无效不计）。
            if (!self) break
            const xzIdx = Number(ctx.huaman_xizhan_target ?? -1)
            const xzActive = state.generals[xzIdx]
            const hasAreaCard = self.hand.length > 0 || equippedCards(self).length > 0
            if (!hasAreaCard) {
                payload.action = 'losehp'
                break
            }
            const xzInRange = !!xzActive?.alive
                && getAttackRange(xzActive, self, state.generals).inRange
            const xzKnownDamage = xzActive?.alive
                && knownHand(state, xzIdx).some(c => isDamageCard(c))
            let xzDamageOdds = xzKnownDamage ? 1 : 0
            if (xzActive?.alive && xzDamageOdds < 1) {
                const xzGuess = guessHand(state, playerId, xzIdx)
                xzDamageOdds = Math.min(1,
                    xzGuess.atLeastOneKey('slash')
                    + xzGuess.atLeastOneKey('duel') * 0.8
                    + xzGuess.atLeastOneKey('fire_attack') * 0.7
                    + xzGuess.atLeastOneKey('arrows') * 0.6)
            }
            const xzThreat = xzInRange && isEnemy(state, xzActive, playerId)
                && xzDamageOdds >= 0.45
                && (xzKnownDamage || xzActive.hand.length >= 2)
            if (xzThreat && self.hp >= 3) payload.action = 'losehp'
            else payload.action = 'discard'
            break
        }
        case 'caochong_chengxiang': {
            // 称象：亮牌后获得点数之和≤13的任意张，纯收益
            if (state.deck.length > 0) payload.action = 'confirm'
            break
        }
        case 'caorui_huituo': {
            // 恢拓：令一名角色判定（红回血/黑摸牌），总有收益
            if (state.deck.length > 0) payload.action = 'confirm'
            break
        }
        case 'liufeng_xiansi': {
            // 陷嗣①：取其他角色各一张牌变成“逆”；至少要有敌方目标可拿才发动
            if (state.generals.some((g) => g.alive && g !== self && isEnemy(state, g, playerId)
                && (g.hand.length > 0 || equippedCards(g).length > 0))) {
                payload.action = 'confirm'
            }
            break
        }
        case 'liufeng_xiansi_use': {
            // 陷嗣②：移去两张“逆”，视为对刘封使用【杀】
            const xsOwner = state.generals[ctx.liufeng_xiansi_ownerIndex as number]
            if (xsOwner && xsOwner.alive && isEnemy(state, xsOwner, playerId)) {
                payload.action = 'confirm'
            }
            break
        }
        case 'zhanghe_qiaobian': {
            // 巧变：弃一张手牌跳过本阶段，按阶段判断收益
            if (!self || self.hand.length === 0) break
            const zbPhase = (ctx.zhanghe_qiaobian_phase as string) ?? ''
            const zbJunk = self.hand.filter((c) => !isSlash(c) && !isDodge(c) && !isPeach(c) && c.name !== TrickCardName.NEGATE).length
            if (zbPhase === 'judge') {
                // 判定阶段：判定区有自己的延时锦囊时跳过等于躲开
                if (self.judgeZone.length > 0) payload.action = 'confirm'
                break
            }
            if (zbPhase === 'draw') {
                // 摸牌阶段：换成两次偷手牌，手牌够付代价才做
                const zbVictims = state.generals.filter((g) => g.alive
                    && isEnemy(state, g, playerId) && g.hand.length > 0).length
                if (zbVictims > 0 && self.hand.length >= 2) payload.action = 'confirm'
                break
            }
            if (zbPhase === 'action') {
                // 出牌阶段：敌方有高价值装备可搬，或己方判定区有延时锦囊可移给敌人时跳过
                const zbFoeEquip = state.generals.some((g) => g.alive
                    && isEnemy(state, g, playerId) && equippedCards(g).length > 0)
                const zbAllyJudge = state.generals.some((g) => g.alive
                    && !isEnemy(state, g, playerId) && g !== self && g.judgeZone.length > 0)
                if ((zbFoeEquip || zbAllyJudge) && zbJunk > 0) payload.action = 'confirm'
                break
            }
            if (zbPhase === 'discard') {
                // 弃牌阶段：反正要弃，不如弃一张直接跳过整个弃牌阶段
                if (self.hand.length > self.hp) payload.action = 'confirm'
                break
            }
            break
        }
        case 'huangfusong_yanjing': {
            // 焰靖：先付代价后收收益——跳过的是自己的下 X 个阶段，X 取目标杀伤后的体力值。
            // 只有能把目标打到 2 血及以下（X ≤ 2，代价可接）且有敌人在候选里才发动。
            const yjCands = ctx.huangfusong_yanjing_cands ?? []
            const yjValid = yjCands.some((i) => {
                const g = state.generals[i]
                return !!g?.alive && isEnemy(state, g, playerId) && g.hp <= 2
            })
            if (self?.alive && yjValid) payload.action = 'yanjing'
            break
        }
        case 'huangfusong_fenyue': {
            // 奋钺：阳面白摸两张；阴面白用一张手牌，手牌不为空才发
            if (!self?.alive) break
            const fyForm = ctx.huangfusong_fenyue_form ?? 'yang'
            if (fyForm === 'yang' || self.hand.length > 0) payload.action = 'fenyue'
            break
        }
        case 'dongbai_lianzhu': {
            // 连诛的目标侧二选一：给董白两张（＝我们摸两张）还是自己弃两张。
            // 董白是队友就送她摸牌；是敌人时手里够多、弃得起两张才弃，
            // 否则宁可她摸两张也不把自己的牌搭进去（弃牌的挑牌权在引擎手里，可能弃掉好牌）。
            const lzOwner = state.generals[ctx.dongbai_lianzhu_ownerIndex ?? -1]
            if (!self?.alive) break
            const lzAllyOwner = !!lzOwner && !isEnemy(state, lzOwner, playerId)
            payload.action = (!lzAllyOwner && self.hand.length >= 4) ? 'discard' : 'draw'
            break
        }
        case 'dongbai_lianzhu_free': {
            // 黠慧②：手里有黑牌才有代价，付得起就发（本回合限一次，条件已由引擎把关）
            const hasBlack = self?.hand.some((c) => c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB)
            if (self?.alive && hasBlack) payload.action = 'lianzhu_free'
            break
        }
        case 'madai_xing_yinfeng': {
            // 隐锋（星马岱）：自己受伤且血线低（≤2）选②回收伤害牌并减上限，避免选①把自己和来源
            // 一起锁死回复导致救不回；其余情况（敌方目标/自己血线健康）选①封一回合回复，
            // 确信打进濒死时尤其能封死桃酒。锁定技窗口必须在两者中明确给出动作。
            if (!self?.alive) break
            const yfTargetIdx = ctx.madai_xing_yinfeng_targetIndex ?? -1
            const yfOwnerIdx = state.generals.indexOf(self)
            const yfOwnerIsTarget = yfTargetIdx === yfOwnerIdx
            payload.action = (yfOwnerIsTarget && self.hp <= 2 && self.maxHp > 1) ? 'maxHp' : 'noHeal'
            break
        }        case 'menghuo_mou_jixu_duel': {
            // 击虚后半：伤害已成立，把手里剩下的牌当【决斗】再来一刀（无距离、不耗次数）
            const jxFoe = state.generals.some((g) => g.alive && isEnemy(state, g, playerId))
            if (self?.alive && self.hand.length > 0 && jxFoe) payload.action = 'jixu_duel'
            break
        }
        case 'gaoding_manyi': {
            // 蛮异三选一：能打敌人就「伤害＋摸牌」两手抓（背水只是封住换势力，通常无碍），
            // 打不到敌人（候选里只有队友）就退成只摸两张。
            if (!self?.alive) break
            const myOptions = (ctx.options as { action: string }[] | undefined) ?? []
            const dmCands = ctx.gaoding_manyi_damageCands ?? []
            const drCands = ctx.gaoding_manyi_drawCands ?? []
            const myFoeHit = dmCands.some((i) => {
                const g = state.generals[i]
                return !!g?.alive && isEnemy(state, g, playerId)
            })
            if (myFoeHit && myOptions.some((o) => o.action === 'both')) payload.action = 'both'
            else if (myFoeHit) payload.action = 'damage'
            else if (drCands.length > 0 && myOptions.some((o) => o.action === 'draw')) payload.action = 'draw'
            break
        }
        case 'sunziliufang_qinshen': {
            // 勤慎：白摸 X 张（X 为本回合没进过弃牌堆的花色数），弹窗即代表 X ≥ 1，一律发
            if (self?.alive) payload.action = 'qinshen'
            break
        }
        case 'sunziliufang_weidang_use': {
            // 伪谠：沉底换上来的是自己用得出去的牌就接着用（相当于白赚一张的节奏）
            if (self?.alive) payload.action = 'weidang_use'
            break
        }
        case 'liuzhang_mou_jutu': {
            // 据土①：弃一张红牌换免伤。只在「这一下会进濒死」或「伤害≥2、自己手牌富裕」时换，
            // 手牌数＞体力才走得到这里，所以拿一张红牌不会把手牌打薄到别处吃亏。
            if (!self?.alive) break
            const jtAmount = (ctx.liuzhang_mou_jutu_amount as number) || 1
            if (self.hp - jtAmount <= 0) payload.action = 'confirm'
            else if (jtAmount >= 2 && self.hp - jtAmount <= 1) payload.action = 'confirm'
            break
        }
        case 'liuzhang_mou_jutu_draw': {
            // 据土②：白摸两张，纯收益
            if (self?.alive) payload.action = 'confirm'
            break
        }
        case 'yangfeng_mou_qijue': {
            // 歧抉：限定技，救自己或队友时发；救敌人等于给对面回两血，不发。
            if (!self?.alive) break
            const qjDying = state.generals[(ctx.yangfeng_mou_qijue_dyingIndex as number) ?? -1]
            if (qjDying && !isEnemy(state, qjDying, playerId)) payload.action = 'confirm'
            break
        }
        case 'yangfeng_mou_xieshi': {
            // 挟势：从本回合进弃牌堆的牌里挑一张最值当的。候选只在 option 的 `use:<cardId>` 里，
            // 牌面从弃牌堆按 id 找回（引擎结算时也是这么取的）。
            if (!self?.alive) break
            const xsOptions = ((ctx.options as { action: string }[] | undefined) ?? [])
                .map((o) => o.action)
                .filter((a) => a.startsWith('use:'))
            const xsCardOf = (action: string) => state.discard.find((c) => c.id === action.slice(4))
            const xsFoes = state.generals.filter((g) => g.alive && isEnemy(state, g, playerId))
            const xsPeach = xsOptions.find((a) => isPeach(xsCardOf(a) ?? ({} as Card)))
            if (xsPeach && self.hp < self.maxHp) {
                payload.action = xsPeach
                break
            }
            const xsSlash = xsOptions.find((a) => {
                const c = xsCardOf(a)
                if (!c || !isSlash(c)) return false
                return xsFoes.some((g) => getAttackRange(self, g, state.generals).inRange)
            })
            if (xsSlash) {
                payload.action = xsSlash
                break
            }
            // 拆/顺要有牌可拿，决斗/火攻/南蛮/万箭要有敌人，否则这一发是空转
            const xsDismantle = xsOptions.find((a) => {
                const c = xsCardOf(a)
                return !!c && (c.name === TrickCardName.DISMANTLE || c.name === TrickCardName.STEAL
                    || c.name === TrickCardName.TUIXIN)
                    && xsFoes.some((g) => g.hand.length > 0 || equippedCards(g).length > 0)
            })
            if (xsDismantle) {
                payload.action = xsDismantle
                break
            }
            const xsOffense = xsOptions.find((a) => {
                const c = xsCardOf(a)
                return !!c && (c.name === TrickCardName.DUEL || c.name === TrickCardName.FIRE_ATTACK
                    || c.name === TrickCardName.BARBARIANS || c.name === TrickCardName.ARROWS)
                    && xsFoes.length > 0
            })
            if (xsOffense) payload.action = xsOffense
            break
        }
        case 'laiyinger_xiaowu_dir': {
            // 绡舞：比较两侧首位存活参与者的敌我——首邻是敌人的一侧优先（敌方更可能自摸，
            // 进入直伤分支）；并列默认下家
            const xwN = state.generals.length
            const xwFirstAlive = (step: 1 | -1): number => {
                for (let k = 1; k < xwN; k++) {
                    const i = (targetIndex + step * k + xwN * 2) % xwN
                    if (state.generals[i]?.alive && i !== targetIndex) return i
                }
                return -1
            }
            const xwNext = xwFirstAlive(1)
            const xwPrev = xwFirstAlive(-1)
            const xwNextFoe = xwNext >= 0 && isEnemy(state, state.generals[xwNext], playerId)
            const xwPrevFoe = xwPrev >= 0 && isEnemy(state, state.generals[xwPrev], playerId)
            payload.action = xwPrevFoe && !xwNextFoe ? 'prev' : 'next'
            break
        }
        case 'laiyinger_xiaowu_pick': {
            // 绡舞：每名被选中的角色为自己选择；同阵营让来莺儿摸，敌方自己摸（体力>1 时）
            if (!self?.alive) break
            const xwOwner = state.generals[Number(ctx.laiyinger_xiaowu_owner ?? -1)]
            const xwSameSide = !!xwOwner && (xwOwner.faction === self.faction || xwOwner.playerId === self.playerId)
            payload.action = xwSameSide ? 'you' : (self.hp > 1 ? 'self' : 'you')
            break
        }
        case 'yuanshao_jie_luanji_skip': {
            payload.action = 'full'
            break
        }
        case 'zhaoang_zhongjie': {
            // 忠节：因失去体力进入濒死的自己或队友才救
            if (!self?.alive) break
            const zjDying = state.generals[(ctx.zhaoang_zhongjie_dyingIndex as number) ?? -1]
            if (zjDying?.alive && zjDying.hp <= 0 && (zjDying === self || !isEnemy(state, zjDying, playerId))) {
                payload.action = 'confirm'
            }
            break
        }
        case 'zhaoang_sushou': {
            // 夙守：残血不冒险；自己回合已损失体力时摸牌有净收益；敌方手牌唯一最多时换其手牌
            if (!self?.alive) break
            const zsActiveIdx = Number(ctx.zhaoang_sushou_active ?? -1)
            const zsActive = state.generals[zsActiveIdx]
            const zsSelfIdx = state.generals.indexOf(self)
            const zsLost = Math.max(0, self.maxHp - self.hp)
            const zsOtherTurn = zsActiveIdx !== zsSelfIdx
            if (self.hp > 1 && zsActive?.alive
                && (zsOtherTurn
                    ? (zsActive.hand.length >= 2 && isEnemy(state, zsActive, playerId))
                    : zsLost >= 1)) {
                payload.action = 'confirm'
            }
            break
        }
        case 'ganfuren_zhijie': {
            // 智诫：展示当前出牌阶段角色一张手牌，之后其使用同类别牌会摸一弃X；只对己方发动
            if (!self?.alive) break
            const zjTarget = state.generals[(ctx.ganfuren_zhijie_target as number) ?? -1]
            if (zjTarget?.alive && zjTarget.hand.length > 0 && !isEnemy(state, zjTarget, playerId)) {
                payload.action = 'confirm'
            }
            break
        }
        case 'ganfuren_shushen': {
            // 淑慎：回复后让队友摸两张 / 一次获得至少两张后让受伤队友回血
            if (!self?.alive) break
            const ssKind = String(ctx.ganfuren_shushen_kind ?? 'heal')
            const ssCands = (ctx.ganfuren_shushen_candidates as number[] | undefined) ?? []
            if (ssKind === 'gain') {
                if (ssCands.some((i) => {
                    const g = state.generals[i]
                    return !!g?.alive && !isEnemy(state, g, playerId) && g.hp < g.maxHp
                })) payload.action = 'confirm'
            } else if (ssCands.some((i) => {
                const g = state.generals[i]
                return !!g?.alive && !isEnemy(state, g, playerId)
            })) {
                payload.action = 'confirm'
            }
            break
        }
        case 'taishici_sp_zhenfeng': {
            // 振锋：对敌人优先获得其一张手牌，其次弃置其区域一张牌；对自己人放弃
            if (!self?.alive) break
            const zfTarget = state.generals[(ctx.taishici_sp_zhenfeng_target as number) ?? -1]
            if (!zfTarget?.alive || !isEnemy(state, zfTarget, playerId)) break
            if (ctx.taishici_sp_zhenfeng_canGain && zfTarget.hand.length > 0) {
                payload.action = 'gain'
            } else if (ctx.taishici_sp_zhenfeng_canDiscard) {
                payload.action = 'discard'
            }
            break
        }
        case 'jiangwei_sp_youfu_ask': {
            payload.action = 'confirm'
            break
        }
        case 'jiangwei_sp_youfu_tiaoxin': {
            if (!self?.alive) break
            // 引擎只下发目标做得到的选项；按 options 选，避免在无牌可弃时报出会被拒的 discard
            const txOpts = ((ctx.options as { action?: string }[] | undefined) ?? []).map((o) => o.action)
            if (txOpts.includes('slash') && self.hand.some((c) => isSlash(c))) payload.action = 'slash'
            else if (txOpts.includes('discard')) payload.action = 'discard'
            break
        }
        case 'heyan_yaichai_choice': {
            if (!self?.alive) break
            payload.action = self.hand.length >= 3 ? 'forbid' : 'discard'
            break
        }
        case 'heyan_qingtan_suit': {
            const qtOwner = state.generals[Number(ctx.heyan_qingtan_owner ?? -1)]
            const qtCounts = new Map<string, number>()
            for (const sel of qtOwner?.heyanQingtanSelections ?? []) {
                const c = state.generals[sel.index]?.hand.find((h) => h.id === sel.cardId)
                if (c) qtCounts.set(String(c.suit), (qtCounts.get(String(c.suit)) ?? 0) + 1)
            }
            const qtBest = [...qtCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0]
            if (qtBest) payload.action = qtBest
            break
        }
        case 'wufu_zhonge_self':
        case 'wufu_zhonge_other': {
            payload.action = '1'
            break
        }
        case 'huangchengyan_zecai_ask': {
            payload.action = 'confirm'
            break
        }
        case 'yanfuren_sp_channi_duel': {
            const cfOwner = state.generals[Number((ctx as any).yanfuren_sp_channi_owner ?? -1)]
            // 队友给的谗逆才转化决斗；敌方严夫人塞牌时拒绝，避免替对方打自己的队友
            if (cfOwner?.alive && !isEnemy(state, cfOwner, playerId) && self && self.hand.length > 0) {
                payload.action = 'use'
            } else {
                payload.action = 'decline'
            }
            break
        }
        case 'pangdegong_heqia_ask': {
            payload.action = self && self.hand.length > 0 ? 'give' : 'decline'
            break
        }
        case 'pangdegong_heqia_use': {
            if (!self?.alive || self.hand.length === 0) break
            if (self.hp < self.maxHp) payload.action = 'peach'
            else if (aliveEnemies(state, playerId).length > 0) payload.action = 'attack'
            else if (((ctx.options as { action?: string }[] | undefined) ?? []).some((o) => o.action === 'wine')) payload.action = 'wine'
            break
        }
        case 'zhangmancheng_luecheng_end': {
            const lcOwner = state.generals[Number(ctx.zhangmancheng_luecheng_owner ?? -1)]
            if (self?.alive && lcOwner?.alive && isEnemy(state, lcOwner, playerId)
                && self.hand.some((c) => isSlash(c))) payload.action = 'use'
            break
        }
        case 'zhangmancheng_zhongji_ask': {
            if (self?.alive) {
                const zjCount = self.zhangmanchengZhongjiTurn === state.turnSerial
                    ? (self.zhangmanchengZhongjiCount ?? 0) + 1 : 1
                const zjGain = Math.max(0, self.maxHp - self.hand.length)
                if (zjGain > zjCount) payload.action = 'confirm'
            }
            break
        }
        case 'weifeng_huozhong_choice': {
            if (!self?.alive) break
            const wfOwner = state.generals[Number(ctx.weifeng_huozhong_owner ?? -1)]
            if (self.hand.length > 0) payload.action = 'give'
            else {
                const donor = state.generals.find((g) => g.alive && g !== self && g !== wfOwner
                    && (g.hand.length > 0 || Object.values(g.equip).some(Boolean)))
                payload.action = donor ? 'gain' : 'give'
            }
            break
        }
        case 'chendeng_sp_wangzu': {
            if (!self?.alive || self.hand.length === 0) break
            const wzAmount = Number(ctx.chendeng_sp_wangzu_amount ?? 0)
            if (wzAmount >= self.hp || wzAmount >= 2) payload.action = 'confirm'
            break
        }
        case 'chendeng_sp_fuyuan': {
            if (!self?.alive) break
            const fyTarget = state.generals[Number(ctx.chendeng_sp_fuyuan_target ?? -1)]
            if (fyTarget?.alive && !isEnemy(state, fyTarget, playerId)) payload.action = 'confirm'
            break
        }
        case 'chendeng_sp_yingshuo_option': {
            if (!self?.alive) break
            if (self.hand.length >= 2 && (self.hp <= 1 || (self.hp <= 2 && self.hand.length >= 4))) payload.action = 'give'
            else payload.action = 'damage'
            break
        }        case 'lusu_jie_haoshi': {
            // 好施（界鲁肃）：摸2后若手牌仍≤5无代价直接发；否则看全场手牌最少者，若是敌人就别白送一半，若是队友可接受
            if (!self?.alive) break
            if (self.hand.length + 2 <= 5) { payload.action = 'confirm'; break }
            const others = state.generals.filter(g => g.alive && g !== self)
            if (others.length === 0) { payload.action = 'confirm'; break }
            const minHand = Math.min(...others.map(g => g.hand.length))
            const mins = others.filter(g => g.hand.length === minHand)
            const allEnemy = mins.every(g => isEnemy(state, g, playerId))
            if (!allEnemy) payload.action = 'confirm'
            break
        }        case 'manchong_junxing_choice': {
            if (!self?.alive) break
            const jxCtxCount = Number(ctx.manchong_junxing_count ?? 1)
            const jxOwnPool = self.hand.length + Object.values(self.equip ?? {}).filter(Boolean).length
            if (self.hp <= 2 || jxOwnPool < jxCtxCount) payload.action = 'flip'
            else payload.action = 'discard'
            break
        }
        case 'manchong_yuce': {
            if (!self?.alive) break
            const ycStage = String(ctx.manchong_yuce_stage ?? 'owner')
            const ycOwner = state.generals[Number(ctx.manchong_yuce_ownerIndex ?? -1)]
            if (ycStage === 'owner') {
                const ycAttacker = state.generals[Number(ctx.manchong_yuce_attackerIndex ?? -1)]
                if (self.hand.length > 0 && (self.hp < self.maxHp || (ycAttacker && isEnemy(state, ycAttacker, playerId)))) {
                    payload.action = 'confirm'
                }
            } else {
                if (!ycOwner?.alive) break
                if (!isEnemy(state, ycOwner, playerId)) {
                    payload.action = ycOwner.hp < ycOwner.maxHp ? 'heal' : 'discard'
                } else {
                    const ycCat = ctx.manchong_yuce_category
                    const ycDiff = self.hand.filter(c => c.category !== ycCat)
                    if (ycDiff.length > 0 && Math.min(...ycDiff.map(c => keepValue(c, self))) <= 90) payload.action = 'discard'
                    else payload.action = 'heal'
                }
            }
            break
        }        case 'zhugejin_mou_ziqing_choice': {
            // 自矜：手牌紧张时失体力止损，留牌保下一轮输出；濒危血线宁可弃牌保血
            if (!self?.alive) break
            if (self.hp <= 1) payload.action = 'discard'
            else if (self.hand.length <= 1) payload.action = 'lose'
            else payload.action = 'discard'
            break
        }
        case 'lu_zu_zelie':
        case 'lutan_zu_zelie': {
            // 泽烈（本回合有效）：按「本回合触发难易」给收益打分，而不是只看当前谁手牌少/多。
            // 摸牌侧：缺牌越严重越优先；当前回合角色若马上要摸牌（准备/判定/摸牌阶段）、
            //   手里有无中生有、或族陆康【孤城】尚可用且能拼点摸牌，则更容易在本回合触发。
            // 弃牌侧：手牌越多越值得逼弃；当前回合敌人已在出牌阶段且手牌超上限、或已在弃牌阶段更易触发；
            //   己方族陆康【孤城】尚可用来弃置其牌时，敌方额外弃牌的触发也更稳。
            if (!self?.alive) break
            const zlOpts = ((ctx.options as { action?: string }[] | undefined) ?? []).map((o) => String(o?.action ?? ''))
            const zlPhase = state.turnPhase
            const zlActiveIdx = state.activeGeneralIndex ?? -1
            const zlActive = state.generals[zlActiveIdx]
            const zlPreDrawPhase = zlPhase === TurnPhase.TURN_START || zlPhase === TurnPhase.JUDGE || zlPhase === TurnPhase.DRAW
            const zlActiveGucheng = (g: any, i: number) => i === zlActiveIdx && zlPhase === TurnPhase.ACTION
                && knowsSkill(g, 'lukang_zu_gucheng')
                && g.guchengPhaseKey !== currentPhaseKey(state)
                && g.hand.length > 0
                && state.generals.some(o => o.alive && isEnemy(state, o, playerId) && o.hand.length > 0)
            const zlActiveAllyGuchengDiscard = !!zlActive?.alive && !isEnemy(state, zlActive, playerId)
                && zlActiveGucheng(zlActive, zlActiveIdx)
            let zlBest: string | undefined
            let zlBestScore = 0
            for (let i = 0; i < state.generals.length; i++) {
                const g = state.generals[i]
                if (!g?.alive) continue
                if (!isEnemy(state, g, playerId)) {
                    const act = `zelie_${i}_draw`
                    if (!zlOpts.includes(act)) continue
                    const need = Math.min(2, Math.max(0, g.hp - g.hand.length))
                    let score = need * 2
                    if (i === zlActiveIdx) {
                        if (zlPreDrawPhase) score += 4
                        if (zlActiveGucheng(g, i)) score += 4
                        if (g.hand.some(c => c.name === TrickCardName.DRAW_TWO)) score += 2
                    }
                    if (score > zlBestScore) { zlBest = act; zlBestScore = score }
                } else {
                    const act = `zelie_${i}_discard`
                    if (!zlOpts.includes(act)) continue
                    if (g.hand.length < 2) continue
                    let score = Math.min(5, g.hand.length)
                    if (i === zlActiveIdx) {
                        if (zlPhase === TurnPhase.DISCARD) score += 4
                        else if (zlPhase === TurnPhase.ACTION && g.hand.length > g.hp) score += 3
                    }
                    if (zlActiveAllyGuchengDiscard && g.hand.length > 0) score += 2
                    if (score > zlBestScore) { zlBest = act; zlBestScore = score }
                }
            }
            if (zlBest) payload.action = zlBest
            break
        }
        case 'taoqian_yixiang': {
            // 义襄：无代价从牌堆获得一张自己没有的基本牌，纯收益，能发就发
            const tyOpts = ((ctx.options as { action?: string }[] | undefined) ?? []).map(o => String(o?.action ?? ''))
            if (self?.alive && tyOpts.includes('confirm')) payload.action = 'confirm'
            else if (tyOpts.includes('decline')) payload.action = 'decline'
            break
        }
        case 'guozhao_shan_pianchong': {
            // 偏宠：判定红色摸红牌数、黑色摸黑牌数。双色都有计数时必定摸牌；
            // 只有单色时有 50% 概率摸牌，计数≥2 才值得一赌，单张不赌。
            const pcOpts = ((ctx.options as { action?: string }[] | undefined) ?? []).map(o => String(o?.action ?? ''))
            const pcRed = Number((self as any)?.pianchongRed ?? 0)
            const pcBlack = Number((self as any)?.pianchongBlack ?? 0)
            const pcWorth = (pcRed > 0 && pcBlack > 0) || Math.max(pcRed, pcBlack) >= 2
            if (pcWorth && pcOpts.includes('yes')) payload.action = 'yes'
            else if (pcOpts.includes('no')) payload.action = 'no'
            break
        }
        case 'menghuo_jie_zaiqi_choice': {
            // 再起：被选角色自己选「摸一张」或「令界孟获回复1点体力」。
            // 只有界孟获是己方、已受伤且体力偏低时才选回复；其余（含敌方）都摸一张，绝不白给孟获回血。
            const zqOwner = state.generals[Number(ctx.menghuo_jie_zaiqi_owner ?? -1)]
            const zqOpts = ((ctx.options as { action?: string }[] | undefined) ?? []).map(o => String(o?.action ?? ''))
            const zqFriendly = !!zqOwner?.alive && !isEnemy(state, zqOwner, playerId)
            if (zqFriendly && zqOwner.hp < zqOwner.maxHp && zqOwner.hp <= 2
                && (self === zqOwner || (self?.hand.length ?? 0) >= 2) && zqOpts.includes('heal')) {
                payload.action = 'heal'
            } else if (zqOpts.includes('draw')) {
                payload.action = 'draw'
            } else if (zqOpts.includes('heal')) {
                payload.action = 'heal'
            }
            break
        }
        case 'zhongyu_zhidui': {
            // 智对：均相同二选一。已经到达出杀次数上限且手里还有【杀】时才要“不计入次数”续杀，
            // 否则摸两张补牌更稳；【酒】等其它牌一律摸牌
            if (!self?.alive) break
            const zdOpts = ((ctx.options as { action?: string }[] | undefined) ?? []).map(o => String(o?.action ?? ''))
            const zdCardId = ctx.zhongyu_zhidui_card_id
            const zdUsed = zdCardId
                ? (getCentralCards(state).find(c => c.id === zdCardId) ?? getDiscardPileCards(state).find(c => c.id === zdCardId))
                : undefined
            const zdMoreSlash = self.hand.some(c => isSlash(c) && c.id !== zdCardId)
            const zdAtQuota = (state.attackUsedThisTurn ?? 0) >= slashQuota(state, self)
            if (zdUsed && isSlash(zdUsed) && zdMoreSlash && zdAtQuota && zdOpts.includes('nocount')) {
                payload.action = 'nocount'
            } else if (zdOpts.includes('draw2')) {
                payload.action = 'draw2'
            } else if (zdOpts.includes('nocount')) {
                payload.action = 'nocount'
            }
            break
        }
        case 'xufuren_zhiro_disable': {
            // 至柔选项窗口：按窗口出的技能/口径选项选择，不选取消项；有「之前」项优先，否则第一项
            const zrOpts = ((ctx.options as { action?: string }[] | undefined) ?? []).map(o => String(o?.action ?? ''))
            const zrReal = zrOpts.filter(a => a && a !== 'cancel')
            if (zrReal.length > 0) payload.action = zrReal.find(a => a.endsWith('|before')) ?? zrReal[0]
            else if (zrOpts.includes('cancel')) payload.action = 'cancel'
            break
        }
        case 'majun_qiaosi_name': {
            // 巧思选项窗口：选择第一个实际牌名，不选取消项
            const qsOpts = ((ctx.options as { action?: string }[] | undefined) ?? []).map(o => String(o?.action ?? ''))
            const qsReal = qsOpts.filter(a => a && a !== 'cancel')
            if (qsReal.length > 0) payload.action = qsReal[0]
            else if (qsOpts.includes('cancel')) payload.action = 'cancel'
            break
        }
        case 'xuwen_mohua': {
            // 摹画：复现牌视为原角色使用——配合队友回合结束后的同名牌重复施压；敌方回合结束复现等于替对方出力，放弃
            if (!self?.alive) break
            const mhActor = state.generals[Number(ctx.xuwen_mohua_actor ?? -1)]
            const mhCards = (ctx.xuwen_mohua_cards ?? []) as unknown[]
            if (!mhActor?.alive || mhCards.length === 0) break
            if (!isEnemy(state, mhActor, playerId)) payload.action = 'confirm'
            break
        }
        default: {
            // 没有专属分支的选项型技能：交给选项打分（能判出正收益才发动）
            const aiOptions = ctx.options as { action: string; label: string }[] | undefined
            if (aiOptions && aiOptions.length > 0) {
                payload.action = pickSkillOption(state, self, playerId, skillId, aiOptions, ctx)
            }
            break
        }
    }
    return
}


