/**
 * aiRespond 的两个超大分支体（技能确认 / 技能选目标）。
 *
 * 从 local-ai.ts 的 `switch (pending.type)` 里整块搬出，块内 `break` 已逐条
 * 改成 `return`（嵌套 switch 与循环内的 break 原样保留），语义与搬迁前一致：
 * 只写 payload，不碰 trace 与响应候选。
 *
 * 依赖方向单向：需要读引擎判定的八个函数由 initAiRespondBranches 注入。
 */
import {
    BasicCardName,
    CardCategory,
    CardSuit,
    EquipmentCardName,
    ResponseType,
    SeatRole,
    TrickCardName,
} from 'sgsoffline-shared'
import type { Card, Faction, GameState, GeneralInstance, PendingResponse } from 'sgsoffline-shared'
import { getAttackRange, getHandLimit } from './game-state'
import { getGeneralById } from './generals'
import { isWeak } from './ai-policy'
import { keepValue } from './ai-keep-context'
import { generalHasSkillMaybe as knowsSkill } from './skill-state'
import { currentPhaseKey, currentRound, xianzhenIgnoresArmor } from './game-actions/base'
import { armorIgnoredByHook } from './game-actions/damage-hooks'
import { cardNameLength } from './card-name-length'
import { isPeachCard as isPeachPindian } from './card-utils'
import { xiahuiLocksCard } from './game-actions/legal-gates'
import {
    canWeijing,
    fendiDodgeLimit,
    holdsLastHandForAoe,
    hongyuanDrawWorth,
    hongyuanPicks,
    pickDodge,
    pickSlash,
    pickYiliePair,
    pickZhenshanPartner,
    planPeachSave,
    takeAoeDamageByChoice,
} from './ai-respond-helpers'
import type { GeneralView } from './ai-respond-helpers'
import { pickSkillOption } from './ai-skill-option'
import { dodgeHoldValue, teamView } from './ai-forecast'
import { EQUIP_SLOTS, firstFilledSlot, firstHandEquipCard, otherAliveIndex, pickHarvestCard, pickYijiReceiverByNeed, rankEnemies } from './ai-respond-helpers'
import { stealSlotOf } from './ai-sim'
import { planGuanxing } from './ai-guanxing'
import { randomInt } from './rng'
import { isBlackCard } from './card-utils'
import { lossBenefit } from './ai-synergy'
import { experimentOn, noteExperiment } from './ai-variant'
import { rememberDeckTop } from './ai-memory'
import { pickYijiReceiver } from './general-playbook'
import { stealableEquipSlots } from './general-playbook'
import { EquipSlot } from 'sgsoffline-shared'
import type { PendingContext } from './pending-context'

export interface AiRespondBranchDeps {
    aliveEnemies: (state: GameState, playerId: string) => Array<{ g: GeneralView; index: number }>
    myGenerals: (state: GameState, playerId: string) => Array<{ g: GeneralView; index: number }>
    equippedCards: (g: GeneralView | undefined) => Card[]
    isDodge: (card: Card) => boolean
    isEnemy: (state: GameState, g: { faction: Faction }, playerId: string) => boolean
    isPeach: (card: Card) => boolean
    isSlash: (card: Card) => boolean
    lowestValueCardsWithEquip: (g: GeneralView | undefined, count: number, excludeIds?: string[]) => string[]
    lowestValueCards: (hand: Card[], count: number) => string[]
    equipCardValue: (card: Card) => number
    lixunWillPrevent: (state: GameState, targetIndex: number) => boolean
    xiaofanResponseCandidates: (
        state: GameState, general: GeneralInstance, kind: 'dodge' | 'slash' | 'peach', dying?: GeneralInstance,
    ) => Card[]
    xiaofanResponseWorth: (state: GameState, general: GeneralInstance) => boolean
    guanxingDrawValue: (state: GameState, selfIndex: number, card: Card) => number
    getRolloutDepth: () => number
    isRedCard: (card: Card) => boolean
    isDelayedTrickInJudgeZone: (card: Card) => boolean
}

let aliveEnemies: AiRespondBranchDeps['aliveEnemies']
let myGenerals: AiRespondBranchDeps['myGenerals']
export let equippedCards: AiRespondBranchDeps['equippedCards']
export let isDodge: AiRespondBranchDeps['isDodge']
export let isEnemy: AiRespondBranchDeps['isEnemy']
export let isPeach: AiRespondBranchDeps['isPeach']
export let isSlash: AiRespondBranchDeps['isSlash']
let lowestValueCardsWithEquip: AiRespondBranchDeps['lowestValueCardsWithEquip']
export let lowestValueCards: AiRespondBranchDeps['lowestValueCards']
export let equipCardValue: AiRespondBranchDeps['equipCardValue']
let lixunWillPrevent: AiRespondBranchDeps['lixunWillPrevent']
let xiaofanResponseCandidates: AiRespondBranchDeps['xiaofanResponseCandidates']
let xiaofanResponseWorth: AiRespondBranchDeps['xiaofanResponseWorth']
let guanxingDrawValue: AiRespondBranchDeps['guanxingDrawValue']
let getRolloutDepth: AiRespondBranchDeps['getRolloutDepth']
let isRedCard: AiRespondBranchDeps['isRedCard']
let isDelayedTrickInJudgeZone: AiRespondBranchDeps['isDelayedTrickInJudgeZone']

export function initAiRespondBranches(deps: AiRespondBranchDeps): void {
    aliveEnemies = deps.aliveEnemies
    myGenerals = deps.myGenerals
    equippedCards = deps.equippedCards
    isDodge = deps.isDodge
    isEnemy = deps.isEnemy
    isPeach = deps.isPeach
    isSlash = deps.isSlash
    lowestValueCardsWithEquip = deps.lowestValueCardsWithEquip
    lowestValueCards = deps.lowestValueCards
    equipCardValue = deps.equipCardValue
    lixunWillPrevent = deps.lixunWillPrevent
    xiaofanResponseCandidates = deps.xiaofanResponseCandidates
    xiaofanResponseWorth = deps.xiaofanResponseWorth
    guanxingDrawValue = deps.guanxingDrawValue
    getRolloutDepth = deps.getRolloutDepth
    isRedCard = deps.isRedCard
    isDelayedTrickInJudgeZone = deps.isDelayedTrickInJudgeZone
}

/** 镇御（谋朱然）：本轮未用过同名牌，且场上还有未横置角色 */
function zhenyuReady(state: GameState, g: GeneralInstance | undefined): boolean {
    if (!g?.alive || !knowsSkill(g, 'zhuran_mou_zhenyu')) return false
    if (g.zhenyuUsedName && g.zhenyuUsedRound === currentRound(state)) return false
    return state.generals.some(x => x.alive && !x.chained)
}

/**
 * 智盟（鲁肃-竞）：整手牌互换，目标手牌数不能超过自己+1。
 * 只和敌人换：对方的牌在我手上更值钱，我这一手交过去对他更不划算时，
 * 才既有换回好牌的收益，又能把废牌塞给敌人。
 */
export function zhimengTarget(
    state: GameState,
    playerId: string,
    selfIndex: number,
    candidates: number[],
): number | undefined {
    const self = state.generals[selfIndex]
    if (!self) return undefined
    const ownValue = self.hand.reduce((sum, c) => sum + keepValue(c, self), 0)
    let best: number | undefined
    let bestScore = 0
    for (const idx of candidates) {
        const g = state.generals[idx]
        if (!g?.alive || idx === selfIndex || !isEnemy(state, g, playerId)) continue
        const theirValueForMe = g.hand.reduce((sum, c) => sum + keepValue(c, self), 0)
        const theirOwnValue = g.hand.reduce((sum, c) => sum + keepValue(c, g), 0)
        const ourValueForThem = self.hand.reduce((sum, c) => sum + keepValue(c, g), 0)
        const score = (theirValueForMe - ownValue) + (theirOwnValue - ourValueForThem)
        if (score > bestScore) {
            bestScore = score
            best = idx
        }
    }
    return best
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

    // 兴作（阮瑀）：手里有牌、牌堆够三张就发（看牌堆底换牌；本回合结束阶段还多一次全手牌替换）
    if (skillId === 'ruanyu_xingzuo') {
        if (self?.alive && state.deck.length >= 3 && self.hand.length > 0) payload.action = 'confirm'
        return
    }

    // 弘雅（星诸葛瑾）：敌方的牌指向自己时发动（令其无效）；队友的牌不拦
    if (skillId === 'zhugejin_xing_hongya') {
        const hu = (ctx as any).hongyaUse as { playerId: string } | undefined
        const huUser = hu ? state.generals.find((g) => g.playerId === hu.playerId) : undefined
        if (self?.alive && huUser && isEnemy(state, huUser, playerId)) payload.action = 'confirm'
        return
    }
    // 笔心（张芝）：声明还没用过的类别（基本牌优先，杀/桃/酒是最容易用出去的转化出口）
    if (skillId === 'zhangzhi_bixin' && self?.alive) {
        const bxOptions = (ctx.options as { action: string }[] | undefined) ?? []
        const declared = self.bixinDeclared ?? []
        const order = ['basic', 'trick', 'equip']
        const free = order
            .map(a => bxOptions.find(o => o.action === a))
            .find(o => !!o && !declared.includes(
                o.action === 'basic' ? CardCategory.BASIC
                    : o.action === 'trick' ? CardCategory.TRICK : CardCategory.EQUIPMENT))
        if (free) payload.action = free.action
        return
    }
    // 笔心：转化目标——受伤补【桃】，否则打【杀】；【酒】不主动选（浪费整类手牌）
    if (skillId === 'zhangzhi_bixin_basic' && self?.alive) {
        payload.action = self.hp < self.maxHp ? 'peach' : 'slash'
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

    // 神君（族荀淑）：把手里同名的手牌记为“神君”——这一步不花牌，只是登记一个转化出口。
    // 登记本身零成本：牌留在手里，只有真去发动【神君】时才一起折掉，而发动与否由出牌阶段的
    // 报价与选项评分把关。所以这里一律登记（好牌也登记：牌名本身就是个好出口），
    // 不再用「平均 ≤62 才登记」把好牌挡在外面——那样整条技能长期没牌可折。
    if (skillId === 'xunshu_zu_shenjun') {
        if (!self?.alive) return
        const sjIds = ((ctx as Record<string, unknown>).shenjunIds as string[] | undefined) ?? []
        const sjCards = sjIds
            .map((id) => self.hand.find((c) => c.id === id))
            .filter((c): c is Card => !!c)
        if (sjCards.length === 0) return
        payload.action = 'confirm'
        return
    }

    // 带选项的技能：直接选择收益最高的选项
    const aiOptions = ctx.options as { action: string; label: string }[] | undefined
    if (aiOptions && aiOptions.length > 0) {
        payload.action = pickSkillOption(state, self, playerId, skillId, aiOptions, ctx)
        return
    }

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
        if (self?.alive && state.discard.some(c => c.discardTurn === state.turnSerial)) payload.action = 'confirm'
        return
    }
    // 擅专（曹爽）：①白压一张牌进判定区；②白摸一张，都发
    if (skillId === 'caoshuang_shanzhuan' || skillId === 'caoshuang_shanzhuan_end') {
        if (self?.alive) payload.action = 'confirm'
        return
    }
    // 劝封（羊徽瑜）：其他角色死亡时白拿技能并回血，发
    if (skillId === 'yanghuiyu_quanfeng_death') {
        if (self?.alive) payload.action = 'confirm'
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
        if (self?.alive && lsCurrent?.alive && isEnemy(state, lsCurrent, playerId)) payload.action = 'confirm'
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
        if (self?.alive && (self.hp ?? 0) <= 2) payload.action = 'confirm'
        return
    }
    // 矜谨（SP秦朗）：让敌方伤害来源弃牌才值得发动
    if (skillId === 'qinlang_sp_jinjin') {
        const jjSrc = state.generals[(ctx.qinlang_sp_jinjin_sourceIndex as number) ?? -1]
        if (self?.alive && jjSrc?.alive && isEnemy(state, jjSrc, playerId)) payload.action = 'confirm'
        return
    }
    // 激将（界刘备）：主帅已选好目标，边锋出一张【杀】来视为其使用；目标残血或自己牌多时才出
    if (skillId === 'liubei_jie_jijiang') {
        const jjOwner = state.generals[(ctx.jijiangOwnerIndex as number) ?? -1]
        const jjTarget = state.generals[(ctx.jijiangTargetIndex as number) ?? -1]
        const jjSlash = self?.hand.find((c) => isSlash(c) && !xiahuiLocksCard(self, c))
        if (!self?.alive || !jjOwner?.alive || !jjTarget?.alive || !jjSlash) return
        const worthIt = jjTarget.hp <= 2 || self.hand.length >= 3
            || jjTarget.seatRole === SeatRole.COMMANDER
        if (!worthIt) return
        payload.cardId = jjSlash.id
        payload.action = 'confirm'
        return
    }
    // 清俭（谋夏侯惇）：被弃者收回牌、自己摸一张，纯收益
    if (skillId === 'xiahoudun_mou_qingjian') {
        payload.action = 'confirm'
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
        if (ctx.huangyueying_jizhi_cardId && self?.alive && self.hand.length > getHandLimit(self)) {
            payload.action = 'confirm'
        }
        return
    }
    // 定安（族荀彧）：后续二选一——目标是对手时造成伤害，是队友就让掉这一问
    if (skillId === 'xunyu_zu_dingan_2') {
        const daVictim = state.generals[(ctx.xunyu_zu_dingan_targetIndex as number) ?? -1]
        if (daVictim?.alive && isEnemy(state, daVictim, playerId)) payload.action = 'damage'
        return
    }
    // 抚宁（族荀彧）：交牌换回血／把手牌调整到体力上限，手牌明显富余时才发动
    if (skillId === 'xunyu_zu_funing') {
        const fnMin = (ctx.xunyu_zu_funing_min as number) ?? 0
        if (self?.alive && fnMin > 0 && self.hand.length >= fnMin + 2) payload.action = 'confirm'
        return
    }
    // 从风（SP陆逊）：①纯赚；②只在牌的使用者是对手且其有牌时拆
    if (skillId === 'luxun_sp_congfeng') {
        if (ctx.luxun_sp_congfeng_yang !== false) {
            payload.action = 'confirm'
            return
        }
        const cfUser = state.generals[(ctx.luxun_sp_congfeng_userId as number) ?? -1]
        if (cfUser?.alive && isEnemy(state, cfUser, playerId) && cfUser.hand.length > 0) payload.action = 'confirm'
        return
    }
    // 天启（志张角）：把牌摸至体力上限——只给队友补
    if (skillId === 'zhangjiao_zhi_tianqi_draw') {
        const tqVictim = state.generals[(ctx.tianqiTargetIndex as number) ?? -1]
        if (tqVictim?.alive && !isEnemy(state, tqVictim, playerId)) payload.action = 'confirm'
        return
    }
    // 密图（SP伏皇后）：与指定角色拼点，赢的一方视为对另一方使用【杀】
    if (skillId === 'fuhuanghou_sp_mitu_ask') {
        const mtOwner = state.generals[(ctx.mituOwnerIndex as number) ?? -1]
        const mtOpp = state.generals[(ctx.fuhuanghou_sp_mitu_opponentIndex as number) ?? -1]
        const mtBest = self?.hand.reduce((m, c) => Math.max(m, c.value ?? 0), 0) ?? 0
        if (self?.alive && mtOwner && mtOpp?.alive && !isEnemy(state, mtOwner, playerId)
            && mtBest >= 9) {
            payload.action = 'confirm'
        }
        return
    }
    // 诈夺（赵云）：能取到两张牌且扛得住【决斗】时发动
    if (skillId === 'zhaoyun_zhaduo') {
        const zdOthers = state.generals.filter((g) => g.alive && g !== self
            && (g.hand.length > 0 || Object.values(g.equip).some(Boolean) || g.judgeZone.length > 0))
        if (self?.alive && zdOthers.length >= 2 && (self.hp >= 3 || self.hand.length >= 2)) {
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
        payload.action = 'confirm'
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
    // 设伏（吕伯奢 / SP陈宫）：扣置伏兵是纯收益，有牌就扣
    if (skillId === 'lvboshe_shefu' || skillId === 'chengong_sp_shefu') {
        const total = (self?.hand.length ?? 0)
            + Object.values(self?.equip ?? {}).filter(Boolean).length
        if (total > 0) payload.action = 'confirm'
        return
    }
    // 设伏·令此牌无效：只封敌方用牌
    if (skillId === 'lvboshe_shefu_negate' || skillId === 'chengong_sp_shefu_negate'
        || skillId === 'chengyu_shefu_negate') {
        const user = state.generals[(ctx.shefuUserIndex as number) ?? -1]
        if (user?.alive && isEnemy(state, user, playerId)) payload.action = 'confirm'
        return
    }
    // 法恩（SP陈群）：令翻面/横置的角色摸一张牌，纯收益
    if (skillId === 'chenqun_sp_faen') {
        payload.action = 'confirm'
        return
    }
    // 别君（李婉）：①交给李婉一张手牌（队友才给）；②翻面防止伤害（伤害较大或残血时）
    if (skillId === 'liwan_biejun') {
        if (ctx.liwan_biejun_prevent) {
            const bjAmount = (ctx.liwan_biejun_amount as number) ?? 1
            if (self?.alive && (bjAmount >= 2 || self.hp <= 2)) payload.action = 'confirm'
            return
        }
        const bjOwner = state.generals[(ctx.liwan_biejun_ownerIndex as number) ?? -1]
        if (self?.alive && self.hand.length > 0 && bjOwner?.alive
            && !isEnemy(state, bjOwner, playerId)) {
            payload.action = 'confirm'
        }
        return
    }
    // 补益（界吴国太）：濒死的是自己或队友且其有手牌时尝试一次
    if (skillId === 'wuguotai_jie_buyi') {
        const byDying = state.generals[(ctx.wuguotai_jie_buyi_dyingIndex as number) ?? -1]
        if (byDying?.alive && byDying.hand.length > 0
            && (byDying === self || !isEnemy(state, byDying, playerId))) {
            payload.action = 'confirm'
        }
        return
    }
    // 夺荆（谋吕蒙）：护甲富裕、目标手牌不少时顺手拆一张并追加【杀】次数
    if (skillId === 'lvmeng_mou_duojing') {
        const djSelf = state.generals[targetIndex]
        const djTarget = state.generals[(ctx.lvmeng_mou_duojing_targetIndex as number) ?? -1]
        if ((djSelf?.armorPoints ?? 0) >= 1 && djTarget?.alive && djTarget.hand.length > 0) {
            payload.action = 'confirm'
        }
        return
    }
    // 威风（星张辽）：阳面加伤白赚；阴面只挑有牌的敌人偷一张
    if (skillId === 'zhangliao_xing_weifeng') {
        if (ctx.zhangliao_xing_weifeng_yang as boolean) {
            payload.action = 'confirm'
            return
        }
        const wfCands = ((ctx.zhangliao_xing_weifeng_targets as number[]) ?? [])
            .filter((i) => state.generals[i]?.alive && isEnemy(state, state.generals[i], playerId)
                && state.generals[i].hand.length + equippedCards(state.generals[i]).length > 0)
        if (wfCands.length > 0) payload.action = 'confirm'
        return
    }
    // 动虚（族陈泰）：没有被闪抵消的【杀】依然造成伤害，直接确认
    if (skillId === 'chentai_zu_dongxu_damage') {
        payload.action = 'confirm'
        return
    }
    // 恩怨①（法正）：获得队友牌后令其摸一张是白赚；牌来自敌人则不发动
    if (skillId === 'fazheng_enyuan_gain') {
        const eyDonor = state.generals[(ctx.enyuanDonorIndex as number) ?? -1]
        if (eyDonor?.alive && !isEnemy(state, eyDonor, playerId)) payload.action = 'confirm'
        return
    }
    // 叛侵（SP孟获）：弃牌数不大于目标数时还能执行蛮王最后一项，有牌就发动
    // 高视（族杨修）：纯摸牌收益，能发动就发动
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
            && (g.hand.length > 0 || equippedCards(g).length > 0 || g.judgeZone.length > 0))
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
        const xzId = ctx.xianzhuCardId as string | undefined
        const xzCard = xzId ? state.discard.find((c) => c.id === xzId) : undefined
        if (xzCard && xzCard.name !== BasicCardName.DODGE && xzCard.name !== TrickCardName.NEGATE
            && !(xzCard.name === BasicCardName.PEACH && (self?.hp ?? 0) >= (self?.maxHp ?? 0))) {
            payload.action = 'confirm'
        }
        return
    }

    // 抚宁（SP赵俨）：前两次发动是净赚牌（摸二弃一 / 摸二弃二），之后停手
    if (skillId === 'zhaoyan_sp_funing') {
        const used = self && self.funingTurn === state.turnSerial ? (self.funingCount ?? 0) : 0
        if (used < 2) payload.action = 'confirm'
        return
    }
    // 同协②（赵俨）：只替己方挡下可能致命或残血的伤害
    if (skillId === 'zhaoyan_tongxie_damage') {
        const txTarget = state.generals[(ctx.tongxieTargetIndex as number) ?? -1]
        const txAmount = (ctx.tongxieAmount as number) ?? 1
        if (txTarget?.alive && !isEnemy(state, txTarget, playerId)
            && (txTarget.hp - txAmount <= 0 || txTarget.hp <= 2)) {
            payload.action = 'confirm'
        }
        return
    }

    // 乱斗版扩展（二）：无额外代价、只有收益的时机技直接确认
    const aiAutoConfirm = new Set([
        'xunyu_jieming', 'xunyu_jieming_draw', 'chenqun_faen', 'caoren_jiewei_front', 'xiahouyuan_shebian',
        'wujing_heji',
        'xunyu_quhu', 'taishici_tianyi', 'gaoshun_xianzhen', 'zhurong_lierend',
        'yanliang_shuangxiong',
        'lusu_haoshi', 'zhoufei_kongsheng', 'caoren_jushou',
        'xiahoudun_qingjian', 'kuailiang_jiandjiang', 'zhangzhao_guzheng',
        'zhoufei_liangyin_out', 'zhoufei_liangyin_in',
        'sunshangxiang_jie_xiaoji', 'taishici_hanzhan_gain',
        'guanqiujian_hongju',
        // 乱斗版扩展（九）：纯收益时机技
        'hetaihou_qiluan', 'sunluyu_mumu', 'caochun_shanjia', 'caiwenji_sp_moshi',
        'chengyu_benyu_draw', 'lifeng_tunchu', 'panjun_guanwei', 'xizhicai_chouce',
        'liuxie_tianming', 'liuxie_tianming_other', 'shamoke_jili', 'chenlin_bifa',
        // 乱斗扩充：拒战两段都是纯收益；周旋把牌置于武将牌上换后续摸牌
        'yanyan_jie_juzhan', 'zhanghe_sp_zhouxuan',
        // 乱斗扩充 技能实现：极略·集智只花 1 枚“忍”换一张牌
        'simayi_shen_jizhi',
        // 族王氏：沉雅 / 简远只花重铸换牌，直接发动
        'wanghun_zu_chenya', 'wanglun_zu_jianyuan',
        // 新增武将：调度 / 调度给牌后使用 / 典财 / 弼政 / 澜疆都是纯收益
        'lvfan_diaodu', 'lvfan_diaodu_use', 'lvfan_diancai',
        'sunshao_bizheng', 'wuyan_lanjiang',
        // 陈珪：营图抢一张再交出一张，整体是净收益，且给装备还能触发从势
        'chengui_yingtu',
        // 周不疑：四论摸四再放回四张，只有收益
        'zhoubuyi_silun',
        // 界曹植：落英白拿判定/弃置牌；酒诗翻面回正面并摸锦囊（濒死那一问是保命）
        'caozhi_jie_luoying', 'caozhi_jie_jiushi_flip', 'caozhi_jie_jiushi_wine',
        // 贤膺摸二弃任意张、伪诚白摸一张、同协只赚不亏
        'qinlang_xianying', 'qinlang_xianying_end', 'jianggan_weicheng', 'zhaoyan_tongxie',
        // 新增武将：耽意按相同目标补牌，纯收益
        'xizheng_danyi',
        // 界步练师：死亡时对结束阶段指定的角色再次发动追忆，纯收益
        'bulianshi_zhuiyi_die',
        // 羊徽瑜：劝封②是濒死时的保命手段（加2体力上限并回复4点），能发就发
        'yanghuiyu_quanfeng',
        // 李丰 / 李严：输粮①把摸牌换成等量“粮”是净赚（粮来自武将牌），辅汉是限定技纯收益
        'lifeng_shuliang_draw', 'liyan_fuhan',
    ])
    if (aiAutoConfirm.has(skillId)) {
        payload.action = 'confirm'
        return
    }
    // 涅槃（谋庞统）：限定技，濒死时弃置全部区域牌换 3 点体力与【覆火】—— 手里还有【桃】就先吃桃，留住限定技
    if (skillId === 'pangtong_niepan') {
        if (!(self?.hand ?? []).some(isPeach)) payload.action = 'confirm'
        return
    }
    // 命定（张裕）：限定技，濒死时接管并清空技能——手里还有【桃】就先吃桃，留住限定技
    if (skillId === 'zhangyu_mingding') {
        if (!(self?.hand ?? []).some(isPeach)) payload.action = 'confirm'
        return
    }
    // 覆火（谋庞统）：改为火焰伤害能触发自己的摸牌，目标是敌方就改
    if (skillId === 'pangtong_fuhuo_convert') {
        const fuhuoVictim = state.generals[(ctx.pangtong_fuhuo_targetIndex as number) ?? -1]
        if (fuhuoVictim?.alive && isEnemy(state, fuhuoVictim, playerId)) payload.action = 'confirm'
        return
    }
    // 连环（谋庞统）：只给伤害类牌增加连环状态的敌方目标
    if (skillId === 'pangtong_lianhuan') {
        const lianhuanCands = (ctx.candidateIndices as number[] | undefined) ?? []
        const lianhuanFoes = lianhuanCands.filter(i => isEnemy(state, state.generals[i], playerId))
        if (lianhuanFoes.length > 0) {
            payload.action = 'confirm'
            payload.targetIndices = lianhuanFoes
        }
        return
    }
    // 激昂（孙策 / 界孙策）/ 复难（薛综）：没有额外代价，发动
    if (skillId === 'sunce_jiang' || skillId === 'sunce_jie_jiang' || skillId === 'xuezong_funan') {
        payload.action = 'confirm'
        return
    }
    // 澜疆（吾彦）：自己或队友受益才响应
    if (skillId === 'wuyan_lanjiang_ask') {
        const ljOwner = state.generals[(ctx.lanjiangOwnerIndex as number) ?? -1]
        if (ljOwner?.alive && !isEnemy(state, ljOwner, playerId)) payload.action = 'confirm'
        return
    }
    // 图射（刘焉）/ 星卜（谯周）：无额外代价的纯收益
    if (skillId === 'liuyan_tushe' || skillId === 'qiaozhou_xingbu') {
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
            && (self?.hand.length ?? 0) + equippedCards(self).length >= 2) {
            payload.action = 'confirm'
        }
        return
    }
    // 明典（族陈群）：手里有基本牌就重铸换牌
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
    // 馈珠（李肃）：目标体力值最大且是队友，能补牌或手里有废牌时发动
    if (skillId === 'lisu_kuizhu') {
        const kzSelf = state.generals[targetIndex]
        const kzAlly = ((ctx.candidateIndices as number[]) ?? [])
            .map((i) => state.generals[i])
            .filter((g) => g?.alive && !isEnemy(state, g, playerId))
            .sort((a, b) => b.hand.length - a.hand.length)[0]
        if (kzSelf && kzAlly) {
            const cap = Math.min(5, kzAlly.hand.length)
            const drawGain = Math.max(0, cap - kzSelf.hand.length)
            const junk = kzSelf.hand.filter((c) => keepValue(c, kzSelf) < 55).length
            if (drawGain > 0 || junk > 0) payload.action = 'confirm'
        }
        return
    }
    if (skillId === 'doudizhu_feiyang') {
        // 飞扬：用两张最废的手牌换掉一张判定牌；濒死时不能把最后一张桃当废牌弃掉
        const fySelf = self
        if (fySelf && fySelf.judgeZone.length > 0 && fySelf.hand.length >= 2) {
            const junk = [...fySelf.hand].sort((a, b) => keepValue(a) - keepValue(b))
            const peaches = fySelf.hand.filter(isPeach).length
            const overflow = fySelf.hand.length - getHandLimit(fySelf)
            const wouldDiscardPeach = junk.slice(0, 2).some(isPeach)
            if (!isWeak(fySelf) || !wouldDiscardPeach || peaches > 1 || overflow > 1) {
                payload.action = 'confirm'
            }
        }
        return
    }
    // 乱斗版扩展（七）：新增武将的发动决策
    if (skillId === 'hanhaoshihuan_shenduan' || skillId === 'zhaoyun_shan_zhendan_draw'
        || skillId === 'caoang_kangkai' || skillId === 'caoang_kangkai_use'
        || skillId === 'zhangjiao_jie_leiji') {
        payload.action = 'confirm'
        return
    }
    if (skillId === 'hanhaoshihuan_yonglue') {
        // 勇略：弃置敌方判定区的牌并视为使用【杀】
        const ylJudging = state.generals[ctx.hanhaoshihuan_yonglue_targetIndex as number]
        if (ylJudging?.alive && isEnemy(state, ylJudging, playerId)) payload.action = 'confirm'
        return
    }
    if (skillId === 'zhaoyun_shan_longlin') {
        // 龙临：只有对手杀自己（或队友）时才值得弃牌
        const llAttacker = state.generals[ctx.zhaoyun_shan_longlin_userIndex as number]
        if (llAttacker?.alive && isEnemy(state, llAttacker, playerId)
            && (self?.hand.length ?? 0) > 1) payload.action = 'confirm'
        return
    }
    if (skillId === 'zhaoyun_shan_longlin_duel') {
        // 龙临：对方主动拼决斗多半亏，手牌多时再上
        if ((self?.hand.length ?? 0) >= 3) payload.action = 'confirm'
        return
    }
    if (skillId === 'qinmi_jianzheng') {
        const jzAtk = state.generals[ctx.qinmi_jianzheng_attackerIndex as number]
        if (jzAtk && isEnemy(state, jzAtk, playerId)) payload.action = 'confirm'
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
    // 挟术（族钟会）：已受伤、且手牌够付代价时换牌
    if (skillId === 'zhonghui_zu_xieshu') {
        if (self && (self.maxHp - self.hp) >= 1
            && self.hand.length >= ((ctx.zhonghui_zu_xieshu_discardCount as number) ?? 99)) {
            payload.action = 'confirm'
        }
        return
    }
    // 惶汗（族钟毓）：白赚摸牌，直接发动
    if (skillId === 'zhongyu_zu_huanghan') {
        payload.action = 'confirm'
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
    // 承启（族钟繇）：按牌名字数上限挑一张最实用的牌名
    if (skillId === 'zhongyao_zu_chengqi') {
        const cqOptions = ((ctx.options as { action: string }[] | undefined) ?? [])
            .map((o) => o.action)
        const cqPrefer = ['peach', 'draw_two', 'duel', 'steal', 'dismantle',
            'fire_attack', 'attack', 'arrows', 'harvest', 'wine']
        payload.action = cqPrefer.find((a) => cqOptions.includes(a)) ?? cqOptions[0]
        return
    }
    switch (skillId) {
        case 'caocao_jianxiong': {
            // 奸雄：收回造成伤害的牌，无额外代价
            if (typeof ctx.damageCardId === 'string') payload.action = 'confirm'
            break
        }
        case 'simayi_fankui': {
            // 反馈：获取伤害来源一张牌，需要对方有牌
            const source = state.generals[ctx.sourceGeneralIndex ?? -1]
            if (source && (source.hand.length > 0 || equippedCards(source).length > 0)) {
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
            // 刚烈：判定非♥则伤害来源弃2牌或受1伤
            const attacker = state.generals[ctx.attackerGeneralIndex ?? -1]
            if (state.deck.length > 0 && attacker?.alive) payload.action = 'confirm'
            break
        }
        case 'machao_tieqi':
        case 'machao_jie_tieqi': {
            // 铁骑：判定成功则目标不能出闪，只对敌方有利；被借刀杀人逼着砍队友时不应发动
            const tieqiTarget = state.generals[ctx.tieqiTargetIndex ?? -1]
            if (state.deck.length > 0 && tieqiTarget?.alive && isEnemy(state, tieqiTarget, playerId)) {
                payload.action = 'confirm'
            }
            break
        }
        case 'machao_mou_tieqi': {
            // 谋马超铁骑：封闪 + 非锁定技失效 + 谋弈，只对敌方有利
            const tieqiTarget = state.generals[ctx.tieqiTargetIndex ?? -1]
            if (tieqiTarget?.alive && isEnemy(state, tieqiTarget, playerId)) {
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
            // 神速：判定成功即可视为出杀/弃牌，牌堆还有牌就发动
            if (state.deck.length > 0) payload.action = 'confirm'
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
            payload.action = 'confirm'
            break
        }
        case 'zhugejin_hongyuan': {
            // 少摸一张换两名队友各摸一张才净赚；只有一名受益者时宁可不发动
            if (hongyuanDrawWorth(state, playerId, targetIndex) >= 2) payload.action = 'confirm'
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
            // 突袭：改成摸敌方手牌，敌方有手牌才划算
            if (aliveEnemies(state, playerId).some(({ g }) => g.hand.length > 0)) {
                payload.action = 'confirm'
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
            // 苦渡：重铸最废的两张，把后续摸牌与额外回合交给己方
            const kdCards = self
                ? [...self.hand].sort((a, b) => keepValue(a) - keepValue(b)).slice(0, 2).map((c) => c.id)
                : []
            const kdPool = state.generals
                .map((g, i) => ({ g, i }))
                .filter(({ g }) => g.alive && g !== self)
            const kdAlly = kdPool
                .filter(({ g }) => !isEnemy(state, g, playerId))
                .sort((a, b) => b.g.hand.length - a.g.hand.length)[0]
            const kdPick = kdAlly ?? kdPool[0]
            if (kdCards.length === 2 && kdPick) {
                payload.action = 'confirm'
                payload.cardIds = kdCards
                payload.targetIndex = kdPick.i
            }
            break
        }
        case 'xuezong_jiexun': {
            // 诫训：首次发动给己方补牌；次数越多目标要弃的牌越多，之后改给手牌最多的敌方
            const jxUses = self?.jiexunUses ?? 0
            const jxPool = state.generals
                .map((g, i) => ({ g, i }))
                .filter(({ g }) => g.alive && g !== self)
            const jxWanted = jxPool.filter(({ g }) => jxUses === 0
                ? !isEnemy(state, g, playerId)
                : isEnemy(state, g, playerId))
            const jxPick = (jxWanted.length > 0 ? jxWanted : jxPool)
                .sort((a, b) => b.g.hand.length - a.g.hand.length)[0]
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
            const healer = state.generals[ctx.healerIndex as number]
            payload.action = healer && !isEnemy(state, healer, playerId) ? 'target' : 'confirm'
            break
        }
        case 'luxun_jie_qianxun': {
            if (self && self.hand.length > 0) payload.action = 'confirm'
            break
        }
        case 'sunqian_qianya': {
            const candidates = (ctx.candidateIndices as number[]) ?? []
            const hasCard = !!self && (self.hand.length > 0
                || Object.values(self.equip ?? {}).some(Boolean))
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
            if (state.deck.length > 0) payload.action = 'confirm'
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
            payload.action = 'confirm'
            break
        }
        case 'madai_qianxi': {
            const qianxiTargets = (ctx.qianxiCandidates as number[]) ?? []
            if (state.deck.length > 0 && qianxiTargets.length > 0) payload.action = 'confirm'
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
            if (state.deck.length > 0) payload.action = 'confirm'
            break
        }
        case 'taishici_hanzhan': {
            // 酣战①：对手改为随机出牌，只有在对手是敌方时才划算
            const pinOpp = state.pindian
                ? state.generals[state.pindian.opponentIndex]
                : undefined
            if (pinOpp && isEnemy(state, pinOpp, playerId)) payload.action = 'confirm'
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
            // 狭援：弃两张手牌补回队友护甲，只在目标是友方时值得
            const xyTarget = state.generals[ctx.yujin_mou_xiayuan_targetIndex as number]
            if (xyTarget && !isEnemy(state, xyTarget, playerId)) payload.action = 'confirm'
            break
        }
        case 'yujin_mou_jieyue': {
            // 节钺：结束阶段白送队友1点护甲并可能收回一张牌
            payload.action = 'confirm'
            break
        }
        case 'caopi_jie_fangzhu': {
            if (ctx.caopi_jie_fangzhu_stage === 'choice') {
                // 被放逐者的二选一：手牌够弃、且血线吃紧时宁可翻面
                const lost = Math.max(0, (ctx.caopi_jie_fangzhu_lost as number) ?? 0)
                const own = self ? self.hand.length + equippedCards(self).length : 0
                payload.action = (self && self.hp <= 1) || own < lost + 2 ? 'draw' : 'discard'
                break
            }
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
        case 'caiwenji_jie_beige': {
            // 悲歌：有牌就发，判定花色不论正反都有收益
            if (self && (self.hand.length > 0 || equippedCards(self).length > 0)) {
                payload.action = 'confirm'
            }
            break
        }
        case 'zhoutai_fenji': {
            // 奋激：1点体力换队友两张牌
            if (self && self.hp > 1) payload.action = 'confirm'
            break
        }
        case 'xushu_zhuhai': {
            // 诛害：只对敌方补刀
            const zhTarget = state.generals[ctx.xushu_zhuhai_targetIndex as number]
            if (zhTarget?.alive && isEnemy(state, zhTarget, playerId)) payload.action = 'confirm'
            break
        }
        case 'guanping_longyin': {
            // 龙吟：弃一张牌换回出杀次数，红色还能摸一张
            if (self && (self.hand.length > 0 || equippedCards(self).length > 0)) {
                payload.action = 'confirm'
            }
            break
        }
        case 'dongcheng_chengzhao': {
            payload.action = 'confirm'
            break
        }
        case 'jiangwei_mou_ranji': {
            // 燃己：优先拿【诈降】的摸牌收益，两选项都能选时也偏向诈降
            const rjOptions = (ctx.options as { action: string }[] | undefined) ?? []
            const rjPick = rjOptions.find((o) => o.action === 'zhaoxiang') ?? rjOptions[0]
            if (rjPick) payload.action = rjPick.action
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
        case 'huban_huiyun': {
            // 晖云：优先让目标摸牌，其次手牌选项，最后展示牌重铸
            const hyOptions = ((ctx.options as { action: string }[] | undefined) ?? [])
                .map((o) => o.action)
            payload.action = hyOptions.includes('draw') ? 'draw'
                : hyOptions.includes('hand') ? 'hand'
                    : hyOptions[0]
            break
        }
        case 'xushao_pingjian': {
            // 评荐：随机三个技能，优先选已经实现且纯被动收益的
            const pjOptions = ((ctx.options as { action: string }[] | undefined) ?? [])
                .map((o) => o.action)
            const pjWanted = ['caocao_jianxiong', 'guojia_yiji', 'simayi_fankui',
                'sunce_jiang', 'sunce_jie_jiang', 'machao_tieqi', 'zhangfei_paoxiao']
            payload.action = pjOptions.find((a) => pjWanted.includes(a)) ?? pjOptions[0]
            break
        }
        case 'lvmeng_jie_botu': {
            // 博图：额外回合是纯收益，有次数就直接发动
            payload.action = 'confirm'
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
            // 潜龙：已损失体力值换牌，牌堆有牌就是净赚
            if (state.deck.length > 0) payload.action = 'confirm'
            break
        }
        case 'caiwenji_jie_duanchang': {
            // 断肠：被迫失去一个技能，优先失去列表最后（通常是最不关键的）
            const dcOptions = (ctx.options as { action: string }[] | undefined) ?? []
            if (dcOptions.length > 0) payload.action = dcOptions[dcOptions.length - 1].action
            break
        }
        case 'pangtong_sp_songsang': {
            // 送丧：限定技，回复体力/加上限并获得展骥，纯收益
            payload.action = 'confirm'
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
            // 和衷（费祎）：挑手里普通锦囊更容易对上的方向，都没有就不选
            const hzShown = (ctx.hezhongShown as number) ?? 0
            const hzTricks = self ? self.hand.filter((c) => c.category === CardCategory.TRICK) : []
            const hzOptions = ((ctx.options as { action: string }[] | undefined) ?? [])
                .map((o) => o.action)
            if (hzOptions.includes('greater') && hzTricks.some((c) => c.value > hzShown)) {
                payload.action = 'greater'
            } else if (hzOptions.includes('less') && hzTricks.some((c) => c.value < hzShown)) {
                payload.action = 'less'
            } else {
                payload.action = 'skip'
            }
            break
        }
        case 'yuejin_xiaoguo': {
            if (self && (self.hand.length > 0 || equippedCards(self).length > 0)) payload.action = 'confirm'
            break
        }
        case 'diaochan_biyue': {
            if (state.deck.length > 0) payload.action = 'confirm'
            break
        }
        case 'zumao_yinbing': {
            if (self && (self.hand.some((c) => c.category !== CardCategory.BASIC)
                || equippedCards(self).some((c) => c.category !== CardCategory.BASIC))) payload.action = 'confirm'
            break
        }
        case 'daqiao_liuli': {
            // 流离：手里有闪就直接闪，没必要弃牌
            const attacker = state.generals[ctx.attackerIndex ?? -1]
            if (!self || self.hand.some(isDodge)) break
            // 弃掉武器后攻击范围会变为 1，需按弃牌后的范围判断能否转移
            const canTransfer = (card: Card) => {
                const range = self.equip.weapon?.id === card.id ? 1 : (self.equip.weapon?.attackRange ?? 1)
                return state.generals.some(
                    (g) => g.alive && g !== self && g !== attacker &&
                        getAttackRange(self, g, state.generals).distance <= range
                )
            }
            const liuliCard = [...self.hand, ...equippedCards(self)]
                .sort((a, b) => keepValue(a) - keepValue(b))
                .find(canTransfer)
            if (liuliCard) {
                payload.action = 'confirm'
                payload.cardId = liuliCard.id
            }
            break
        }
        case 'xiaoqiao_tianxiang': {
            // 天香：弃♥牌把伤害转给敌方（红颜使♠也可弃）
            if (!self) break
            const isHeartLike = (c: Card) =>
                c.suit === CardSuit.HEART ||
                (c.suit === CardSuit.SPADE && knowsSkill(self, 'xiaoqiao_hongyan'))
            const heart = [...self.hand].filter(isHeartLike).sort((a, b) => keepValue(a) - keepValue(b))[0]
            const hasEnemy = aliveEnemies(state, playerId).some(({ index }) => index !== targetIndex)
            if (heart && hasEnemy) {
                payload.action = 'confirm'
                payload.cardId = heart.id
            }
            break
        }
        case 'xiaoqiao_jie_tianxiang': {
            // 界小乔天香：确认后再选弃牌（可含装备区），与普通版共用后续选目标流程
            if (!self) break
            const isHeartLike = (c: Card) =>
                c.suit === CardSuit.HEART ||
                (c.suit === CardSuit.SPADE && knowsSkill(self, 'xiaoqiao_hongyan'))
            const hearts = [...self.hand, ...equippedCards(self)].filter(isHeartLike)
            const hasEnemy = aliveEnemies(state, playerId).some(({ index }) => index !== targetIndex)
            if (hearts.length > 0 && hasEnemy) payload.action = 'confirm'
            break
        }
        case 'equip_stone_axe': {
            // 贯石斧：弃2张牌让杀命中，只在能斩杀或打主帅时值得
            const axeTarget = state.generals[ctx.targetIndex ?? -1]
            if (!self || !axeTarget?.alive) break
            const worthIt = axeTarget.hp <= 2 || axeTarget.seatRole === SeatRole.COMMANDER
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
            // 寒冰剑：弃目标2张牌代替伤害
            const iceTarget = state.generals[ctx.targetIndex ?? -1]
            if (iceTarget?.alive && (iceTarget.hand.length > 0 || equippedCards(iceTarget).length > 0)) {
                payload.action = 'confirm'
            }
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
        case 'diaochan_jie_qiaoji': {
            // 巧计：手牌吃紧时取【离魂】换牌，否则取【离间】做控制
            const qjSelf = state.generals[targetIndex]
            payload.action = (qjSelf?.hand.length ?? 0) <= 2 ? 'lihun' : 'lijian'
            break
        }
        case 'xuchu_jie_luoyi': {
            // 裸衣：亮三张换基本牌/武器/【决斗】，手里有杀或牌太少时都值得
            const luoyiSelf = state.generals[targetIndex]
            if (luoyiSelf && (luoyiSelf.hand.some(c => isSlash(c) || c.name === TrickCardName.DUEL) ||
                luoyiSelf.hand.length <= 2)) {
                payload.action = 'confirm'
            }
            break
        }
        case 'caifuren_xianzhou': {
            // 献州：己方蔡夫人则回血，敌方则令其造成伤害
            const xianzhouUser = state.generals[ctx.caifuren_xianzhou_userIndex ?? -1]
            if (xianzhouUser && !isEnemy(state, xianzhouUser, playerId)) payload.action = 'confirm'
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
            // 秘计交牌：有队友就交
            const giver = state.generals[targetIndex]
            if (giver && myGenerals(state, playerId).some(({ g }) => g.alive && g !== giver)) {
                payload.action = 'confirm'
            }
            break
        }
        case 'sunqian_shuomeng': {
            const speaker = state.generals[targetIndex]
            if (speaker && speaker.hand.length > 0) payload.action = 'confirm'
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
            payload.action = 'confirm'
            break
        }
        case 'luxun_jie_lianying': {
            if (state.deck.length > 0) payload.action = 'confirm'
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
            const jcTarget = state.generals[ctx.pangde_jianchu_targetIndex as number]
            if (jcTarget && (jcTarget.hand.length > 0 || equippedCards(jcTarget).length > 0)) {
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
            payload.action = 'confirm'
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
            // 惴恐：赢则封锁对方本回合的目标；输则给一张牌并挨一刀
            const ckFoe = state.generals[ctx.chuikongOpponentIndex as number]
            const ckCards = self?.hand ?? []
            const ckFoeCards = ckFoe?.hand ?? []
            if (ckFoe && ckCards.length > 0 && ckFoeCards.length > 0) {
                const myBig = Math.max(...ckCards.map((c) => c.value))
                const foeBig = Math.max(...ckFoeCards.map((c) => c.value))
                // 己方血少时更值得赌；对方可能有大牌时收敛
                if (myBig >= foeBig - 2 || (self?.hp ?? 3) <= 1) payload.action = 'confirm'
            }
            break
        }
        case 'caochong_renxin': {
            // 仁心：翻面+弃装备牌救濒死队友
            const rxTarget = state.generals[ctx.caochong_renxin_targetIndex as number]
            const rxSelf = state.generals[targetIndex]
            const rxHasEquip = !!rxSelf && (equippedCards(rxSelf).length > 0
                || rxSelf.hand.some((c) => c.category === CardCategory.EQUIPMENT))
            if (rxTarget && rxHasEquip && !isEnemy(state, rxTarget, playerId)) {
                payload.action = 'confirm'
            }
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
            // 陷嗣①：取其他角色各一张牌变成“逆”
            if (state.generals.some((g) => g.alive && g !== self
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
            const zbPhase = (ctx.qiaobianPhase as string) ?? ''
            const zbJunk = self.hand.filter((c) => !isSlash(c) && !isDodge(c) && !isPeach(c)).length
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
                // 出牌阶段：只在敌方有关键装备牌时跳过
                const zbFoeEquip = state.generals.some((g) => g.alive
                    && isEnemy(state, g, playerId) && equippedCards(g).length > 0)
                if (zbFoeEquip && zbJunk > 0) payload.action = 'confirm'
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
            const yjCands = ((ctx as any).yanjingCands as number[] | undefined) ?? []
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
            const fyForm = ((ctx as any).fenyueForm as string) ?? 'yang'
            if (fyForm === 'yang' || self.hand.length > 0) payload.action = 'fenyue'
            break
        }
        case 'dongbai_lianzhu': {
            // 连诛的目标侧二选一：给董白两张（＝我们摸两张）还是自己弃两张。
            // 董白是队友就送她摸牌；是敌人时手里够多、弃得起两张才弃，
            // 否则宁可她摸两张也不把自己的牌搭进去（弃牌的挑牌权在引擎手里，可能弃掉好牌）。
            const lzOwner = state.generals[((ctx as any).lianzhuOwnerIndex as number) ?? -1]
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
        case 'menghuo_mou_jixu_duel': {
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
            const dmCands = ((ctx as any).manyiDamageCands as number[] | undefined) ?? []
            const drCands = ((ctx as any).manyiDrawCands as number[] | undefined) ?? []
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
        default:
            break
    }
    return
}

import { respondChooseTarget, respondSkillPickCard } from './ai-respond-targets'
export { respondChooseTarget, respondSkillPickCard } from './ai-respond-targets'


/** 闪响应（DODGE / AOE_DODGE）：留闪判断、八卦、转化闪与各技能的替代响应 */
export function respondDodgeOrAoe(
    state: GameState,
    playerId: string,
    pending: PendingResponse,
    ctx: PendingContext,
    targetIndex: number,
    payload: any,
    traceCandidates: Array<{ key: string; score: number; note?: string }>,
    traceMeta: Record<string, unknown>,
): void {
    const declineKey = `${pending.type}:decline`
    // 利熏①（李肃）：受到的伤害会被锁定技防止，直接放弃响应
    if (lixunWillPrevent(state, targetIndex)) {
        traceCandidates.push({ key: declineKey, score: 84, note: '利熏可免伤，保留手牌' })
        return
    }
    // 卖血将血量安全时宁可吃下这 1 点，换遗计/奸雄等收益
    if (pending.type === ResponseType.AOE_DODGE
        && takeAoeDamageByChoice(state, targetIndex, ctx)) {
        traceCandidates.push({ key: declineKey, score: 78, note: '卖血收益高于 1 点体力' })
        return
    }
    // 不可被响应的【杀】（伏骑/烈弓/诈降等）：直接放弃
    if (pending.type === ResponseType.DODGE && ctx.unavoidable) {
        traceMeta.unavoidable = true
        traceCandidates.push({ key: declineKey, score: 100, note: '不可闪避' })
        return
    }
    // 謇谔（陆凯）①：本回合不能再抵消牌（正在结算的这张牌除外）
    {
        const jianESelf = state.generals[targetIndex]
        const jianECardId = pending.type === ResponseType.DODGE
            ? (ctx.attackCard as Card | undefined)?.id
            : (ctx.sourceCardId as string | undefined)
        if (jianESelf?.jianEBlockNegateThisTurn === true
            && (!jianECardId || jianESelf.jianEBlockExemptCardId !== jianECardId)) {
            traceCandidates.push({ key: declineKey, score: 100, note: '謇谔：本回合不能再抵消牌' })
            return
        }
    }
    const armor = state.generals[targetIndex]?.equip.armor
    const attacker = (ctx.attackerGeneralIndex ?? -1) >= 0 ? state.generals[ctx.attackerGeneralIndex ?? -1] : undefined
    const qinggang = attacker?.equip.weapon?.name === EquipmentCardName.QINGGANG_SWORD
    // 陷阵（界高顺）拼点赢后本回合对其用牌无视防具：八卦阵同样不能判，候选层就得跟着不提
    // 无前（神吕布）等技能把防具整张作废时同理——统一走 damage-hooks 的防具失效钩子（seed 6038/6152 的拒绝动作）
    const armorIgnored = qinggang || xianzhenIgnoresArmor(state, attacker, state.generals[targetIndex])
        || armorIgnoredByHook(state, state.generals[targetIndex])
    // 分敌（闪朱儁）：展示期间「只能使用或打出示过的牌」——约束的是手牌，
    // 八卦阵不消耗手牌，照样可以先判（作者口径 2026-12-04）
    const fendiLimited = fendiDodgeLimit(state, targetIndex, (ctx.attackCard as Card | undefined)?.id)
    // 八卦阵不消耗手牌：先判定，失败后仍可再出【闪】，没有理由先用闪
    const hasBagua = armor
        ? armor.name === EquipmentCardName.EIGHT_TRIGRAMS
        : knowsSkill(state.generals[targetIndex], 'wolong_bazhen')
    // 八卦阵记账：八阵「本次需求是否已经判过」——多闪需求判红后再判一次是允许的
    const baguaAlreadyJudged = !!ctx.eightTrigramsUsed
        && (ctx.eightTrigramsJudgedFor ?? -1) === (ctx.dodgesReceived ?? 0)
    if (hasBagua && !armorIgnored && state.deck.length > 0
        && !baguaAlreadyJudged) {
        traceMeta.eightTrigrams = true
        traceCandidates.push({ key: `${pending.type}:eight_trigrams`, score: 88 })
        traceCandidates.push({ key: declineKey, score: 20 })
        payload.action = 'eight_trigrams'
        return
    }
    const cardId = pickDodge(state, targetIndex, fendiLimited)
    // 留闪：之后大概率吃到酒杀等更痛的一刀时，宁可硬吃这一下
    const hold = cardId && pending.type === ResponseType.DODGE
        ? dodgeHoldValue(state, playerId, targetIndex, ctx.attackerGeneralIndex ?? -1)
        : null
    traceMeta.dodgeAvailable = !!cardId
    traceMeta.hp = state.generals[targetIndex]?.hp ?? 0
    if (hold) {
        traceMeta.hold = hold
        traceMeta.currentDamage = hold.currentDamage
        traceMeta.futureDamage = hold.futureDamage
        traceMeta.futureRisk = hold.futureRisk
    }
    // 只有一张关键防御牌时，为一张 AOE 交光手牌不划算
    if (pending.type === ResponseType.AOE_DODGE && cardId
        && holdsLastHandForAoe(state, targetIndex, cardId)) {
        traceCandidates.push({ key: declineKey, score: 72, note: '保留最后一张关键牌' })
        return
    }
    if (cardId) {
        traceCandidates.push({
            key: `${pending.type}:card`,
            score: hold?.hold ? 35 : 88,
            note: hold?.hold ? `留闪：${hold.reason}` : '出闪',
        })
        traceCandidates.push({
            key: declineKey,
            score: hold?.hold ? 80 : 12,
            note: hold?.hold ? hold.reason : '硬吃伤害',
        })
        if (!hold?.hold) payload.cardId = cardId
        // 留闪时也必须就此结束：继续往下走会让活墨/饰非/傲才/卫境/赈赡
        // 这些比闪更贵的资源替这一刀埋单，比直接出闪亏得更多。
        return
    }
    // 玄注（陆凯·阳）：没有【闪】时置一张牌换【闪】，代价是手里最没用的那张
    {
        const xzSelf = state.generals[targetIndex]
        const xzUsable = (xzSelf?.hand.length ?? 0) > 0
            && knowsSkill(xzSelf, 'lukai_xuanzhu')
            && xzSelf?.xuanzhuYang !== false
            && xzSelf?.xuanzhuTurn !== state.turnSerial
        if (xzUsable) {
            const junk = [...(xzSelf?.hand ?? [])].sort((a, b) => keepValue(a) - keepValue(b))[0]
            if (junk) {
                traceCandidates.push({ key: `${pending.type}:lukai_xuanzhu`, score: 70 })
                traceCandidates.push({ key: declineKey, score: 45 })
                payload.action = 'lukai_xuanzhu'
                payload.cardId = junk.id
                return
            }
        }
    }
    // 嚣翻（彭羕）：手牌无【闪】时从牌堆底取一张，回合外无后续代价
    const xfDodgeSelf = state.generals[targetIndex]
    if (knowsSkill(xfDodgeSelf, 'pengyang_xiaofan')
        && xiaofanResponseCandidates(state, xfDodgeSelf!, 'dodge').length > 0
        && xiaofanResponseWorth(state, xfDodgeSelf!)) {
        traceCandidates.push({ key: `${pending.type}:xiaofan`, score: 72 })
        traceCandidates.push({ key: declineKey, score: 45 })
        payload.action = 'xiaofan'
        return
    }
    // 义烈（周处）：没有【闪】时两张同色手牌当【闪】，只在危险或代价不高时用
    const ylDodgeSelf = state.generals[targetIndex]
    const ylDodgePair = pickYiliePair(state, ylDodgeSelf, 'dodge')
    if (ylDodgePair) {
        const ylDodgeCost = keepValue(ylDodgePair[0]) + keepValue(ylDodgePair[1])
        if ((ylDodgeSelf?.hp ?? 0) <= 2 || ylDodgeCost <= 70) {
            traceCandidates.push({ key: `${pending.type}:yilie`, score: 66 })
            traceCandidates.push({ key: declineKey, score: 45 })
            payload.action = 'yilie'
            payload.cardIds = ylDodgePair.map((c) => c.id)
            return
        }
    }
    // 活墨（钟繇）：无【闪】时可将黑色非基本牌置于牌堆顶顶替
    const huomoGeneral = state.generals[targetIndex]
    const huomoCard = huomoGeneral?.hand.find((c) =>
        c.category !== CardCategory.BASIC
        && (c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB))
    if (knowsSkill(huomoGeneral, 'zhongyao_huomo') && huomoCard) {
        traceCandidates.push({ key: `${pending.type}:huomo`, score: 55 })
        traceCandidates.push({ key: declineKey, score: 45 })
        payload.action = 'huomo'
        payload.cardId = huomoCard.id
        return
    }
    // 饰非（郭图逢纪）：无【闪】时视为使用一张【闪】
    if (knowsSkill(huomoGeneral, 'guotu_shifei') && !ctx.shifeiTried) {
        traceCandidates.push({ key: `${pending.type}:shifei`, score: 62 })
        traceCandidates.push({ key: declineKey, score: 45 })
        payload.action = 'shifei'
        return
    }
    // 傲才（诸葛恪）：回合外无【闪】时尝试牌堆顶两张
    const dodgeGeneral = state.generals[targetIndex]
    if (knowsSkill(dodgeGeneral, 'zhugeke_aocai')
        && state.activeGeneralIndex !== targetIndex
        && state.deck.length > 0
        && !ctx.aocaiTried) {
        traceCandidates.push({ key: `${pending.type}:aocai`, score: 58 })
        traceCandidates.push({ key: declineKey, score: 45 })
        payload.action = 'aocai'
        return
    }
    // 动虚（族陈泰）：无【闪】时执行当前形态并视为使用【闪】
    {
        const dxSelf = state.generals[targetIndex]
        if (knowsSkill(dxSelf, 'chentai_zu_dongxu') && dxSelf) {
            const dxYang = dxSelf.dongxuYang !== false
            const dxEquips = Object.values(dxSelf.equip).filter((c): c is Card => !!c)
            const dxTarget = state.generals.findIndex((g, i) => g.alive && i !== targetIndex)
            if ((!dxYang || dxEquips.length > 0) && (dxYang || dxTarget >= 0)) {
                traceCandidates.push({ key: `${pending.type}:dongxu_dodge`, score: 64 })
                traceCandidates.push({ key: declineKey, score: 45 })
                payload.action = 'dongxu_dodge'
                if (dxYang) {
                    payload.cardId = [...dxEquips].sort((a, b) => keepValue(a) - keepValue(b))[0]?.id
                    payload.targetIndex = dxTarget
                }
                return
            }
        }
    }
    // 领戍（谋淳于琼）：本回合未受伤时把非基本手牌当【闪】
    {
        const lsSelf = state.generals[targetIndex]
        const lsCard = lsSelf?.hand
            .filter((c) => c.category !== CardCategory.BASIC)
            .sort((a, b) => keepValue(a) - keepValue(b))[0]
        if (knowsSkill(lsSelf, 'chunyuqiong_mou_lingshu') && lsSelf && lsCard
            && (lsSelf.damageDealtThisTurn ?? 0) === 0 && (lsSelf.damageTakenThisTurn ?? 0) === 0) {
            traceCandidates.push({ key: `${pending.type}:lingshu_dodge`, score: 63 })
            traceCandidates.push({ key: declineKey, score: 45 })
            payload.action = 'lingshu_dodge'
            payload.cardId = lsCard.id
            return
        }
    }
    // 镇御（谋朱然）：横置未横置角色换一张免费【闪】
    {
        const zySelf = state.generals[targetIndex]
        if (zhenyuReady(state, zySelf)) {
            traceCandidates.push({ key: `${pending.type}:zhenyu_dodge`, score: 79 })
            traceCandidates.push({ key: declineKey, score: 45 })
            payload.action = 'zhenyu_dodge'
            return
        }
    }
    // 卫境（鲁芝）：每轮限一次的免费【闪】，优于需要交换手牌的赈赡
    if (canWeijing(state.generals[targetIndex], state)) {
        traceCandidates.push({ key: `${pending.type}:weijing_dodge`, score: 78 })
        traceCandidates.push({ key: declineKey, score: 45 })
        payload.action = 'weijing_dodge'
        return
    }
    // 娴婉（杨艳）：未横置时横置武将牌换一张【闪】
    if (knowsSkill(state.generals[targetIndex], 'yangyan_xianwan')
        && !state.generals[targetIndex]?.chained) {
        traceCandidates.push({ key: `${pending.type}:xianwan_dodge`, score: 76 })
        traceCandidates.push({ key: declineKey, score: 45 })
        payload.action = 'xianwan_dodge'
        return
    }
    // 赈赡（界全琮）：无【闪】时交换手牌视为使用【闪】
    const zsDodgePartner = pickZhenshanPartner(state, targetIndex, playerId)
    if (zsDodgePartner !== undefined) {
        traceCandidates.push({ key: `${pending.type}:zhenshan`, score: 50 })
        traceCandidates.push({ key: declineKey, score: 45 })
        payload.action = 'zhenshan'
        payload.targetIndex = zsDodgePartner
    } else {
        traceCandidates.push({ key: declineKey, score: 60, note: '无闪可用' })
    }
    return
}

/** 杀响应（决斗 / 南蛮 / 万箭）：出杀、转化杀与各技能的替代响应 */
export function respondSlashOrAoe(
    state: GameState,
    playerId: string,
    pending: PendingResponse,
    ctx: PendingContext,
    targetIndex: number,
    payload: any,
    traceCandidates: Array<{ key: string; score: number; note?: string }>,
    traceMeta: Record<string, unknown>,
): void {
    const declineKey = `${pending.type}:decline`
    const isAoe = pending.type !== ResponseType.ATTACK_DUEL
    // 利熏①（李肃）：受到的伤害会被锁定技防止，直接放弃响应
    if (lixunWillPrevent(state, targetIndex)) {
        traceCandidates.push({ key: declineKey, score: 84, note: '利熏可免伤，保留手牌' })
        return
    }
    if (isAoe && takeAoeDamageByChoice(state, targetIndex, ctx)) {
        traceCandidates.push({ key: declineKey, score: 78, note: '卖血收益高于 1 点体力' })
        return
    }
    const cardId = pickSlash(state, targetIndex)
    traceMeta.slashAvailable = !!cardId
    // 乘变（SP刘备）：没有【杀】时可以把一张手牌当【杀】打出（双方各有次数上限）
    if (!isAoe && ctx.liubei_sp_chengbian_active && !cardId) {
        const cbSide = targetIndex === ctx.initiatorGeneralIndex ? 0 : 1
        const cbCaps = (ctx.liubei_sp_chengbian_caps as number[] | undefined) ?? []
        const cbUses = (ctx.liubei_sp_chengbian_uses as number[] | undefined) ?? []
        const cbMe = state.generals[targetIndex]
        if (cbMe?.alive && (cbUses[cbSide] ?? 0) < (cbCaps[cbSide] ?? 0) && cbMe.hand.length > 0) {
            const cbCard = [...cbMe.hand].sort((a, b) => keepValue(a, cbMe) - keepValue(b, cbMe))[0]
            if (cbCard) {
                payload.action = 'liubei_sp_chengbian_active'
                payload.cardId = cbCard.id
                return
            }
        }
    }
    // 决斗对手是队友（离间的双方、队友的【决斗】）：出【杀】只是把这一刀转给队友，
    // 还白搭一张牌，默认放弃、吃 1 点伤害把牌留住。三种情况才值得出【杀】：
    //   ① 自己已残（≤2 血）而队友健康：转给队友更能扛；
    //   ② 1 血濒死但队里还有【桃】：交给队友这一刀比逼队友出桃便宜；
    //   ③ 主帅吃这一刀就阵亡：主帅阵亡直接判负，一张【杀】换不起。
    // 1 血且全队无桃时仍然放弃：让队友收人头，击杀奖励留在队内，比被敌方收掉划算。
    if (!isAoe && cardId) {
        const duelOppIdx = ctx.initiatorGeneralIndex === undefined
            ? -1
            : (targetIndex === ctx.initiatorGeneralIndex
                ? (ctx.duelTargetIndex ?? -1) : ctx.initiatorGeneralIndex)
        const duelOpp = duelOppIdx >= 0 ? state.generals[duelOppIdx] : undefined
        const me = state.generals[targetIndex]
        if (duelOpp?.alive && me && !isEnemy(state, duelOpp, playerId)) {
            const slashNeeded = ctx.requiredAttacks ?? 1
            const slashOwned = me.hand.filter((c) => isSlash(c)).length
            const teamPeaches = teamView(state, playerId).peaches
            // 主帅吃这一刀就阵亡时无条件出【杀】：统率三军 / 斗地主里主帅阵亡直接判负，
            // 一张【杀】换掉整局没有可比性（其余情况按上面两条例外判断）
            const commanderDying = me.seatRole === SeatRole.COMMANDER && me.hp <= 1
            const shieldAlly = (me.hp <= 2 && duelOpp.hp >= 3 && (me.hp > 1 || teamPeaches > 0))
                || commanderDying
            if (!(shieldAlly && slashOwned >= slashNeeded)) {
                traceCandidates.push({ key: declineKey, score: 74, note: '决斗对手是队友，留牌' })
                return
            }
        }
    }
    if (isAoe && cardId && holdsLastHandForAoe(state, targetIndex, cardId)) {
        traceCandidates.push({ key: declineKey, score: 72, note: '保留最后一张关键牌' })
        return
    }
    // 义烈（周处）：没有【杀】时两张同色手牌当【杀】，只在危险或代价不高时用
    const ylSlashPair = pickYiliePair(state, state.generals[targetIndex], 'sha')
    const ylSlashOk = !!ylSlashPair
        && ((state.generals[targetIndex]?.hp ?? 0) <= 2
            || keepValue(ylSlashPair[0]) + keepValue(ylSlashPair[1]) <= 70)
    if (cardId) {
        traceCandidates.push({ key: `${pending.type}:card`, score: 82 })
        traceCandidates.push({ key: declineKey, score: 10 })
        payload.cardId = cardId
    } else if (knowsSkill(state.generals[targetIndex], 'pengyang_xiaofan')
        && xiaofanResponseCandidates(state, state.generals[targetIndex]!, 'slash').length > 0
        && xiaofanResponseWorth(state, state.generals[targetIndex]!)) {
        traceCandidates.push({ key: `${pending.type}:xiaofan`, score: 72 })
        traceCandidates.push({ key: declineKey, score: 30 })
        payload.action = 'xiaofan'
    } else if (ylSlashPair && ylSlashOk) {
        traceCandidates.push({ key: `${pending.type}:yilie`, score: 60 })
        traceCandidates.push({ key: declineKey, score: 30 })
        payload.action = 'yilie'
        payload.cardIds = ylSlashPair.map((c) => c.id)
    } else if (zhenyuReady(state, state.generals[targetIndex])) {
        traceCandidates.push({ key: `${pending.type}:zhenyu_slash`, score: 72 })
        traceCandidates.push({ key: declineKey, score: 30 })
        payload.action = 'zhenyu_slash'
    } else if (canWeijing(state.generals[targetIndex], state)) {
        traceCandidates.push({ key: `${pending.type}:weijing_slash`, score: 70 })
        traceCandidates.push({ key: declineKey, score: 30 })
        payload.action = 'weijing_slash'
    } else if (knowsSkill(state.generals[targetIndex], 'yangyan_xianwan')
        && state.generals[targetIndex]?.chained) {
        traceCandidates.push({ key: `${pending.type}:xianwan_slash`, score: 68 })
        traceCandidates.push({ key: declineKey, score: 30 })
        payload.action = 'xianwan_slash'
    } else {
        const zsSlashPartner = pickZhenshanPartner(state, targetIndex, playerId)
        if (zsSlashPartner !== undefined) {
            traceCandidates.push({ key: `${pending.type}:zhenshan`, score: 48 })
            traceCandidates.push({ key: declineKey, score: 40 })
            payload.action = 'zhenshan'
            payload.targetIndex = zsSlashPartner
        } else {
            traceCandidates.push({ key: declineKey, score: 60, note: '无杀可用' })
        }
    }
    return
}

/** 求桃（PEACH_SAVE_ASK）：挑付款人、方法与牌，返回应记入 trace 的候选 key */
export function respondPeachSave(
    state: GameState,
    playerId: string,
    pending: PendingResponse,
    ctx: PendingContext,
    targetIndex: number,
    payload: any,
    traceCandidates: Array<{ key: string; score: number; note?: string }>,
    traceMeta: Record<string, unknown>,
): string | undefined {
    try { require('node:fs').appendFileSync('C:/Users/ASUS/MyProjects/SGSOffline/client/.batch/respond-dbg.log', JSON.stringify({ type: pending.type, ctx, targetIndex, tidx: targetIndex }) + '\n') } catch {}
    let traceChosenKey: string | undefined
    const declineKey = `${pending.type}:decline`
    // 领戍（谋淳于琼）：本回合未受伤时把非基本手牌当【桃】救己方
    const lsPeachSelf = state.generals[targetIndex]
    const lsDying = typeof ctx.dyingGeneralIndex === 'number' ? state.generals[ctx.dyingGeneralIndex] : undefined
    const lsPeachCard = lsPeachSelf?.hand
        .filter((c) => c.category !== CardCategory.BASIC)
        .sort((a, b) => keepValue(a) - keepValue(b))[0]
    if (knowsSkill(lsPeachSelf, 'chunyuqiong_mou_lingshu') && lsPeachSelf && lsPeachCard
        && (lsPeachSelf.damageDealtThisTurn ?? 0) === 0 && (lsPeachSelf.damageTakenThisTurn ?? 0) === 0
        && (lsPeachSelf === lsDying || (lsDying && !isEnemy(state, lsDying, playerId)))) {
        traceCandidates.push({ key: `${pending.type}:lingshu`, score: 100 })
        traceCandidates.push({ key: declineKey, score: 12 })
        payload.action = 'lingshu'
        payload.cardId = lsPeachCard.id
        return `${pending.type}:lingshu`
    }
    // 镇御（谋朱然）：可免费视为【桃】时优先用
    if (zhenyuReady(state, state.generals[targetIndex])
        && !!lsDying && (lsDying === state.generals[targetIndex] || !isEnemy(state, lsDying, playerId))) {
        traceCandidates.push({ key: `${pending.type}:zhenyu_peach`, score: 108 })
        traceCandidates.push({ key: declineKey, score: 12 })
        payload.action = 'zhenyu_peach'
        return `${pending.type}:zhenyu_peach`
    }
    const plan = planPeachSave(state, playerId, targetIndex, ctx)
    if (!plan) {
        traceCandidates.push({ key: declineKey, score: 80, note: '无人可救' })
        return
    }
    // 嚣翻（彭羕）：轮到自己出桃时，牌堆底有桃/酒就免手牌救援
    const xfPeachSelf = state.generals[targetIndex]
    const xfDying = typeof ctx.dyingGeneralIndex === 'number' ? state.generals[ctx.dyingGeneralIndex] : undefined
    if (plan.payerIndex === targetIndex && knowsSkill(xfPeachSelf, 'pengyang_xiaofan')
        && xiaofanResponseCandidates(state, xfPeachSelf!, 'peach', xfDying).length > 0) {
        traceCandidates.push({ key: `${pending.type}:xiaofan`, score: 118 })
        traceCandidates.push({ key: declineKey, score: 12 })
        traceChosenKey = `${pending.type}:xiaofan`
        payload.action = 'xiaofan'
        return
    }
    traceMeta.dying = ctx.dyingGeneralIndex
    traceMeta.askers = [targetIndex, ...(ctx.remainingAskers ?? [])]
    traceMeta.payer = plan.payerIndex
    traceMeta.chosenMethod = plan.method.label
    traceMeta.options = plan.options.map((o) => ({
        index: o.index,
        label: o.method.label,
        cost: o.method.cost,
    }))
    for (const option of plan.options) {
        const key = `${pending.type}:${option.method.action}:${option.method.label}@${option.index}`
        traceCandidates.push({ key, score: 120 - option.method.cost, note: option.method.label })
        if (option.index === plan.payerIndex) traceMeta.payerKey = key
    }
    traceCandidates.push({ key: declineKey, score: 12 })
    if (plan.payerIndex === targetIndex) {
        traceChosenKey = traceMeta.payerKey as string
        payload.action = plan.method.action
        if (plan.method.cardId) payload.cardId = plan.method.cardId
        if (plan.method.cardIds) payload.cardIds = plan.method.cardIds
        if (plan.method.targetIndex !== undefined) payload.targetIndex = plan.method.targetIndex
    } else {
        traceChosenKey = declineKey
    }
    return traceChosenKey
}

/** 技能交互类询问（选牌 / 交牌 / 排序 / 拆装 / 改判等），保留原 switch 分派 */
export function respondSkillInteractions(
    state: GameState,
    playerId: string,
    pending: PendingResponse,
    ctx: PendingContext,
    targetIndex: number,
    payload: any,
    traceCandidates: Array<{ key: string; score: number; note?: string }>,
    traceMeta: Record<string, unknown>,
): string | undefined {
    try { require('node:fs').appendFileSync('C:/Users/ASUS/MyProjects/SGSOffline/client/.batch/respond-dbg.log', JSON.stringify({ type: pending.type, ctx, targetIndex, tidx: targetIndex }) + '\n') } catch {}
    let traceChosenKey: string | undefined
    switch (pending.type) {
        case ResponseType.SKILL_GANGLIE_CHOICE: {
            // 刚烈：手牌够2张就弃最没用的两张，否则宁可受1点伤害
            const hand = state.generals[targetIndex]?.hand ?? []
            if (hand.length >= 2) {
                payload.cardId = 'discard'
                payload.cardIds = lowestValueCards(hand, 2)
            }
            break
        }
        case ResponseType.SKILL_FANJIAN_CHOICE: {
            // 反间：同花色牌少就弃牌，牌多且体力吃紧时宁可失去1点体力
            const self = state.generals[targetIndex]
            const suit = ctx.zhouyu_fanjian_suit as CardSuit
            const sameSuit = self?.hand.filter(c => c.suit === suit).length ?? 0
            if (!self) break
            payload.action = sameSuit < 2 ? 'loseHp'
                : (sameSuit <= 2 || self.hp <= 2 ? 'discard' : 'loseHp')
            break
        }
        case ResponseType.SKILL_QIANXI_PICK: {
            // 潜袭：弃最没用的牌，指定最近的敌方角色
            const self = state.generals[targetIndex]
            const candidates = (ctx.candidateIndices as number[]) ?? []
            const enemyIdx = candidates.find(i => state.generals[i] && isEnemy(state, state.generals[i], playerId))
            if (!self || !self.hand.length || enemyIdx === undefined) {
                payload.cardId = 'decline'
                break
            }
            const cardId = lowestValueCards(self.hand, 1)[0]
            payload.cardId = cardId
            payload.cardIds = [cardId]
            payload.targetIndex = enemyIdx
            break
        }
        case ResponseType.SKILL_GANGLIE_TARGET: {
            // 刚烈：优先让手牌最少的敌方角色判定
            const candidates = (ctx.candidateIndices as number[]) ?? []
            const pick = candidates
                .map(i => ({ i, g: state.generals[i] }))
                .filter(({ g }) => g && isEnemy(state, g, playerId))
                .sort((a, b) => a.g.hand.length - b.g.hand.length)[0]
            payload.targetIndex = pick?.i
            break
        }
        case ResponseType.SKILL_DIANHU_TARGET: {
            // 点虎：优先指定敌方角色
            const candidates = (ctx.candidateIndices as number[]) ?? []
            const enemy = candidates.find(i => state.generals[i] && isEnemy(state, state.generals[i], playerId))
            payload.targetIndex = enemy ?? candidates[0]
            break
        }
        case ResponseType.SKILL_SHUOMENG_TARGET: {
            // 说盟：优先与敌方手牌多的角色拼点
            const candidates = (ctx.candidateIndices as number[]) ?? []
            const pick = candidates
                .map(i => ({ i, g: state.generals[i] }))
                .filter(({ g }) => g && g.alive && g.hand.length > 0)
                .sort((a, b) => Number(isEnemy(state, b.g, playerId)) - Number(isEnemy(state, a.g, playerId))
                    || b.g.hand.length - a.g.hand.length)[0]
            if (pick) payload.targetIndex = pick.i
            else payload.action = 'decline'
            break
        }
        case ResponseType.SKILL_SHUOMENG_CARD: {
            // 说盟拼点：出点数最大的手牌
            const hand = state.generals[targetIndex]?.hand ?? []
            const best = [...hand].sort((a, b) => b.value - a.value)[0]
            if (best) payload.cardId = best.id
            break
        }
        case ResponseType.SKILL_MIJI_GIVE: {
            if (ctx.phase === 'target') {
                // 秘计：优先交给手牌最少的队友
                const giver = state.generals[targetIndex]
                const candidates = ((ctx.candidateIndices as number[]) ?? [])
                    .map(i => ({ i, g: state.generals[i] }))
                    .filter(({ g }) => g && g.alive && g !== giver)
                const ally = candidates
                    .filter(({ g }) => !isEnemy(state, g, playerId))
                    .sort((a, b) => a.g.hand.length - b.g.hand.length)[0]
                const pick = ally ?? [...candidates].sort((a, b) => a.g.hand.length - b.g.hand.length)[0]
                if (pick) payload.targetIndex = pick.i
                else payload.action = 'decline'
                break
            }
            const count = Math.max(0, (ctx.count as number) ?? 0)
            const hand = state.generals[targetIndex]?.hand ?? []
            if (count > 0 && hand.length >= count) {
                payload.cardIds = [...hand]
                    .sort((a, b) => keepValue(a) - keepValue(b))
                    .slice(0, count)
                    .map(c => c.id)
            } else {
                payload.action = 'decline'
            }
            break
        }
        case ResponseType.SKILL_QIZHI_TARGET: {
            // 奇制：敌方有装备/判定牌时拆敌；否则弃“失去牌能触发技能”的队友
            // （旋风 / 枭姬 / 连营 / 屯田），这类联动比对敌人随机弃一张更值
            const candidates = (ctx.candidateIndices as number[]) ?? []
            // 候选是询问入队时筛出来的，到真正响应时目标可能已经被掏空，
            // 选到这种目标会撞「该角色没有可弃置的牌」，只能改发放弃，白丢一次奇制。
            const discardable = candidates.filter((idx) => {
                const g = state.generals[idx]
                return !!g?.alive && (g.hand.length > 0 || equippedCards(g).length > 0)
            })
            if (discardable.length === 0) {
                payload.action = 'decline'
                break
            }
            const enemy = rankEnemies(state, playerId)
                .find(({ index, g }) => discardable.includes(index) &&
                    (equippedCards(g).length > 0 || g.judgeZone.length > 0))
            if (enemy) {
                payload.targetIndex = enemy.index
                break
            }
            const combo = discardable
                .map((index) => ({ index, g: state.generals[index] }))
                .filter(({ g }) => g && !isEnemy(state, g, playerId) &&
                    (g.hand.length > 0 || equippedCards(g).length > 0))
                .sort((a, b) => lossBenefit(b.g) - lossBenefit(a.g))[0]
            const fallback = rankEnemies(state, playerId).find(({ index }) => discardable.includes(index))
            payload.targetIndex = combo && lossBenefit(combo.g) > 0
                ? combo.index
                : fallback?.index ?? discardable[0]
            break
        }
        case ResponseType.SKILL_CHOOSE_TARGET: {
            respondChooseTarget(state, playerId, ctx, targetIndex, payload)
            break
        }
        case ResponseType.SKILL_GIVE_CARDS: {
            const self = state.generals[targetIndex]
            const need = Math.max(1, (ctx.count as number) ?? 0)
            // 逆固（孙綝）：手牌紧张时不交，让对手伤害+1
            if ((ctx.skillId as string) === 'sunchen_shi_nigu_give' && (self?.hand.length ?? 0) <= 2) {
                payload.action = 'decline'
                break
            }
            if (self && self.hand.length > 0) {
                payload.cardIds = lowestValueCards(self.hand, Math.min(need, self.hand.length))
            } else if (self && ctx.allowEquip) {
                // 谦雅是“任意张牌”：手牌交完时可以改交装备区
                const equips = (['weapon', 'armor', 'plus_horse', 'minus_horse'] as const)
                    .map(slot => self.equip?.[slot])
                    .filter((c): c is Card => !!c)
                if (equips.length > 0) {
                    payload.cardIds = lowestValueCards(equips, Math.min(need, equips.length))
                } else if (!ctx.mandatory) {
                    payload.action = 'decline'
                }
            } else if (!ctx.mandatory) {
                payload.action = 'decline'
            }
            break
        }
        case ResponseType.LANDLORD_REWARD: {
            const rewardSelf = state.generals[targetIndex]
            if (rewardSelf) {
                // 残血回体力更赚，否则摸两张
                payload.action = rewardSelf.hp < rewardSelf.maxHp ? 'recover' : 'draw'
            }
            break
        }
        case ResponseType.SKILL_PICK_CARD: {
            respondSkillPickCard(state, playerId, ctx, targetIndex, payload)
            break
        }
        case ResponseType.SKILL_JINQU_DISCARD: {
            const count = Math.max(0, (ctx.discardCount as number) ?? 0)
            const hand = state.generals[targetIndex]?.hand ?? []
            if (count > 0 && hand.length >= count) payload.cardIds = lowestValueCards(hand, count)
            break
        }
        case ResponseType.SKILL_DUFENG_CHOICE: {
            // 独锋：体力充裕时失去体力，否则废除最不重要的装备栏
            const self = state.generals[targetIndex]
            const slots = (ctx.candidateSlots as EquipSlot[]) ?? []
            const keepHp = (self?.hp ?? 0) > 2
            // 两个动作互斥、代价不同；写进候选表，复盘时才看得出这一手在权衡什么
            traceCandidates.push({
                key: `${pending.type}:loseHp`, score: keepHp ? 70 : 40, note: '失去 1 点体力',
            })
            traceCandidates.push({
                key: `${pending.type}:abolish`,
                score: keepHp || slots.length === 0 ? 45 : 65,
                note: '废除一个装备栏',
            })
            if (keepHp || slots.length === 0) {
                payload.action = 'loseHp'
            } else {
                payload.action = 'abolish'
                payload.slot = slots[slots.length - 1]
            }
            traceChosenKey = `${pending.type}:${payload.action}`
            break
        }
        case ResponseType.SKILL_ZHONGYONG_GIVE: {
            // 界周仓：整批交出，交给手牌最少的队友
            if (ctx.zhoucang_zhongyong_allCards) {
                const allSelf = state.generals[targetIndex]
                const allRecipient = myGenerals(state, playerId)
                    .filter(({ g }) => g.alive && g !== allSelf)
                    .sort((a, b) => a.g.hand.length - b.g.hand.length)[0]
                payload.action = allRecipient ? 'confirm' : 'decline'
                if (allRecipient) payload.targetIndex = allRecipient.index
                // 整批交出不消耗额外牌，只有「交 / 不交」两个动作；有队友可交就交
                traceCandidates.push({
                    key: `${pending.type}:confirm`, score: allRecipient ? 70 : 0, note: '整批交给队友',
                })
                traceCandidates.push({
                    key: `${pending.type}:decline`, score: allRecipient ? 20 : 60, note: '不交',
                })
                traceChosenKey = `${pending.type}:${payload.action}`
                break
            }
            // 忠勇：把牌交给手牌最少的队友，优先给红色牌（可触发追杀）
            const self = state.generals[targetIndex]
            const recipient = myGenerals(state, playerId)
                .filter(({ g }) => g.alive && g !== self)
                .sort((a, b) => a.g.hand.length - b.g.hand.length)[0]
            if (!recipient) {
                payload.action = 'decline'
                break
            }
            // 可交出的牌是发动时记下的那几张，可能已经不在了（被用掉/被拆）。
            // 之前两个分支都不成立时仍默认发 give_dodge，引擎只会回「没有可交出的牌」。
            const attackCard = ctx.attackCardId
                ? state.discard.find(c => c.id === ctx.attackCardId)
                : undefined
            const dodgeCardId = (ctx.dodgeCardIds as string[] | undefined)?.[0]
            const dodgeCard = dodgeCardId ? state.discard.find(c => c.id === dodgeCardId) : undefined
            // 三个动作的代价不同：红色【闪】能触发追杀，【杀】是即时输出，放弃是保牌。
            // 只把当前真能交出的牌放进候选表，免得统计把 0 分当成「可选但很差」
            if (dodgeCard) {
                traceCandidates.push({
                    key: `${pending.type}:give_dodge`,
                    score: isRedCard(dodgeCard) ? 72 : 60,
                    note: isRedCard(dodgeCard) ? '交出红【闪】（可触发追杀）' : '交出【闪】',
                })
            }
            if (attackCard) {
                traceCandidates.push({ key: `${pending.type}:give_slash`, score: 66, note: '交出【杀】' })
            }
            traceCandidates.push({ key: `${pending.type}:decline`, score: 20, note: '不交' })
            if (dodgeCard && isRedCard(dodgeCard)) {
                payload.action = 'give_dodge'
                payload.targetIndex = recipient.index
            } else if (attackCard) {
                payload.action = 'give_slash'
                payload.targetIndex = recipient.index
            } else if (dodgeCard) {
                payload.action = 'give_dodge'
                payload.targetIndex = recipient.index
            } else {
                payload.action = 'decline'
            }
            traceChosenKey = `${pending.type}:${payload.action}`
            break
        }
        case ResponseType.SKILL_ZHONGYONG_SLASH: {
            // 忠勇：有杀且攻击范围内有敌人时出杀
            const self = state.generals[targetIndex]
            const candidates = (ctx.candidateIndices as number[]) ?? []
            const slash = self?.hand.find(c => isSlash(c) && !xiahuiLocksCard(self, c))
            const target = candidates.find(i => state.generals[i] && isEnemy(state, state.generals[i], playerId))
            if (slash && target !== undefined) {
                payload.action = 'slash'
                payload.cardId = slash.id
                payload.targetIndex = target
            } else {
                payload.action = 'decline'
            }
            break
        }
        case ResponseType.SKILL_GUANXING_ARRANGE: {
            const cards: Card[] = ctx.guanxingCards ?? []
            if (ctx.mode === 'xunxun') {
                // 恂恂：必须恰好两张置顶，牌堆不足时才减少
                const ranked = [...cards].sort((a, b) => keepValue(b) - keepValue(a))
                const xunTop = ranked.slice(0, Math.min(2, ranked.length))
                payload.topCardIds = xunTop.map((c) => c.id)
                payload.bottomCardIds = cards.filter((c) => !xunTop.includes(c)).map((c) => c.id)
                if (getRolloutDepth() === 0) rememberDeckTop(state, payload.topCardIds)
                break
            }
            if (ctx.mode === 'zuilun') {
                // 罪论：左栏为获得的牌（数量必须为 X），右栏为放回牌堆顶的牌
                const gainLimit = Math.min((ctx.zuilunGainCount as number) ?? 0, cards.length)
                const ranked = [...cards].sort((a, b) => keepValue(b) - keepValue(a))
                const gained = ranked.slice(0, gainLimit).map((c) => c.id)
                payload.topCardIds = gained
                payload.bottomCardIds = cards.filter((c) => !gained.includes(c.id)).map((c) => c.id)
                break
            }
            if (ctx.mode === 'chengxiang') {
                // 称象：左栏为获得的牌（点数之和≤13，刚好 13 下次多亮一张），右栏进弃牌堆
                const sumLimit = (ctx.caochong_chengxiang_sumLimit as number) ?? 13
                let bestIds: string[] = []
                let bestScore = -1
                const total = cards.length
                for (let mask = 0; mask < (1 << total); mask++) {
                    const picked = cards.filter((_, i) => (mask & (1 << i)) !== 0)
                    const sum = picked.reduce((s, c) => s + c.value, 0)
                    if (sum > sumLimit) continue
                    const score = picked.reduce((s, c) => s + keepValue(c), 0)
                        + (sum === sumLimit ? 400 : 0)
                    if (score > bestScore) {
                        bestScore = score
                        bestIds = picked.map((c) => c.id)
                    }
                }
                payload.topCardIds = bestIds
                payload.bottomCardIds = cards.filter((c) => !bestIds.includes(c.id)).map((c) => c.id)
                break
            }
            const plan = planGuanxing({
                state,
                selfIndex: targetIndex,
                cards,
                score: (c) => keepValue(c),
                drawScore: (c) => guanxingDrawValue(state, targetIndex, c),
                endPhase: !!ctx.guanxingEndPhase,
            })
            payload.topCardIds = plan.top.map((c) => c.id)
            payload.bottomCardIds = plan.bottom.map((c) => c.id)
            if (getRolloutDepth() === 0) rememberDeckTop(state, payload.topCardIds)
            break
        }
        case ResponseType.SKILL_TUXI_CHOOSE: {
            // 该 pending 会多次询问，必须排除已选过的角色；无新目标时传空数组结束选择
            const max = ctx.remainingPicks ?? 2
            const picked: number[] = ctx.pickedIndices ?? []
            payload.targetIndices = aliveEnemies(state, playerId)
                .filter(({ g, index }) => g.hand.length > 0 && index !== targetIndex && !picked.includes(index))
                .slice(0, max)
                .map(({ index }) => index)
            break
        }
        case ResponseType.SKILL_FANKUI_PICK: {
            const source = state.generals[ctx.sourceGeneralIndex ?? -1]
            if (ctx.lvbu_liyu_triggered) {
                // 利驭：优先拿非装备牌（避免触发决斗），没有则拿价值最高的装备
                const safe = [
                    ...(source?.hand ?? []),
                    ...(source?.judgeZone ?? []),
                ].filter((c) => c.category !== CardCategory.EQUIPMENT)
                    .sort((a, b) => keepValue(b) - keepValue(a))[0]
                const equipCard = source
                    ? Object.values(source.equip).filter((c): c is Card => !!c)
                        .sort((a, b) => keepValue(b) - keepValue(a))[0]
                    : undefined
                if (safe) payload.cardId = safe.id
                else if (equipCard) payload.cardId = equipCard.id
            } else if (source && source.hand.length > 0) {
                payload.cardId = '__random_hand__'
            } else {
                const equipCard = source ? Object.values(source.equip).find((c) => !!c) : undefined
                if (equipCard) payload.cardId = equipCard.id
            }
            break
        }
        case ResponseType.SKILL_SHANGYI_PICK: {
            const victim = state.generals[ctx.jiangqin_shangyi_targetIndex as number]
            const best = victim && victim.hand.length > 0
                ? [...victim.hand].sort((a, b) => keepValue(b) - keepValue(a))[0]
                : undefined
            if (best) payload.cardId = best.id
            break
        }
        case ResponseType.SKILL_QICE_PICK: {
            // 妙弦②（阮瑀）：黑牌当锦囊只求稳收益，固定选【无中生有】（不需要点目标）
            if (ctx.skillId === 'ruanyu_miaoxian') {
                payload.action = 'draw_two'
                break
            }
            // 奇策：默认视为【决斗】，目标已在发动时选定
            payload.action = 'duel'
            break
        }
        case ResponseType.SKILL_FANJIAN_SUIT:
            payload.suit = [CardSuit.HEART, CardSuit.DIAMOND, CardSuit.SPADE, CardSuit.CLUB][randomInt(4)]
            break
        case ResponseType.SKILL_YIJI_DISTRIBUTE: {
            const cards: string[] = ctx.guojia_yiji_cardIds ?? []
            const myFaction = state.players[playerId]?.faction
            const useNeedGift = experimentOn(myFaction, 'gift_need_model', true)
            const receiver = useNeedGift
                ? pickYijiReceiverByNeed(state, targetIndex, myFaction, cards)
                : pickYijiReceiver(state.generals, targetIndex, myFaction)
            if (cards.length > 0 && receiver >= 0) {
                if (useNeedGift) noteExperiment('gift_need_model')
                payload.targetIndex = receiver
                payload.cardIds = cards
            }
            break
        }
        case ResponseType.SKILL_YINGHUN_CHOOSE: {
            // 英魂：给己方（非自己）一张牌多的队友用模式A（摸X弃1），否则放弃
            const self = state.generals[targetIndex]
            const ally = myGenerals(state, playerId)
                .filter(({ g }) => g.alive && g !== self)
                .sort((a, b) => a.g.hand.length - b.g.hand.length || a.index - b.index)[0]
            const lostHp = (ctx.lostHp as number) ?? 0
            if (ally && lostHp >= 1) {
                payload.action = 'modeA'
                payload.targetIndex = ally.index
            } else {
                payload.action = 'skip'
            }
            break
        }
        case ResponseType.SKILL_YINGHUN_DISCARD: {
            const g = state.generals[targetIndex]
            const need = ctx.discardCount ?? 0
            const hand = g?.hand ?? []
            const cardIds = lowestValueCards(hand, Math.min(need, hand.length))
            payload.cardIds = cardIds
            let remain = need - cardIds.length
            const equipSlots: string[] = []
            for (const slot of EQUIP_SLOTS) {
                if (remain <= 0) break
                if (g?.equip[slot]) {
                    equipSlots.push(slot)
                    remain--
                }
            }
            if (equipSlots.length > 0) payload.equipSlots = equipSlots
            break
        }
        case ResponseType.SKILL_TIAOXIN_RESPONSE:
        case ResponseType.BORROW_SWORD_RESPONSE: {
            // 同协跟杀：目标是队友时不跟
            if (ctx.skillId === 'zhaoyan_tongxie_slash') {
                const txVictim = state.generals[(ctx.killTargetIndex as number) ?? -1]
                if (txVictim && !isEnemy(state, txVictim, playerId)) break
            }
            // 借刀杀人：被借刀的人要砍「被砍者」，砍不到（距离不够）时只能放弃——
            // 硬交【杀】会被引擎判「距离太远」整条拒掉（seed 3496 的 2 次拒绝）。
            const bkVictimIndex = ctx.killTargetIndex as number | undefined
            if (ctx.skillId !== 'zhaoyan_tongxie_slash' && typeof bkVictimIndex === 'number') {
                const bkVictim = state.generals[bkVictimIndex]
                const bkSelf = state.generals[targetIndex]
                if (bkVictim && bkSelf && !getAttackRange(bkSelf, bkVictim, state.generals).inRange) break
            }
            // 挑衅类询问：canSlash 为 false 时（目标够不到挑衅者）手里有【杀】也不能交，
            // 引擎会判「你不在其攻击范围内」（seed 3516 连拒 2 次）。这种情况只能令对方弃牌。
            const tiaoxinCanSlash = ctx.jiangwei_tiaoxin_canSlash !== false
            const cardId = tiaoxinCanSlash ? pickSlash(state, targetIndex) : undefined
            if (cardId) payload.cardId = cardId
            else if (tiaoxinCanSlash
                && knowsSkill(state.generals[targetIndex], 'pengyang_xiaofan')
                && xiaofanResponseCandidates(state, state.generals[targetIndex]!, 'slash').length > 0
                && xiaofanResponseWorth(state, state.generals[targetIndex]!)) {
                payload.action = 'xiaofan'
            }
            break
        }
        case ResponseType.SKILL_LUANWU_RESPONSE: {
            const cardId = pickSlash(state, targetIndex)
            if (cardId) payload.cardId = cardId
            else if (knowsSkill(state.generals[targetIndex], 'pengyang_xiaofan')
                && xiaofanResponseCandidates(state, state.generals[targetIndex]!, 'slash').length > 0
                && xiaofanResponseWorth(state, state.generals[targetIndex]!)) {
                payload.action = 'xiaofan'
            }
            break
        }
        case ResponseType.SKILL_LUANWU_PICK_TARGET:
        case ResponseType.SKILL_LUANWU_EXTRA_SLASH:
        case ResponseType.SKILL_LIULI_REDIRECT: {
            // 优先把杀/伤害导向敌方，其次低血、少牌
            const candidates: number[] = ctx.candidateIndices ?? []
            const scored = candidates
                .map((index) => ({ index, g: state.generals[index] }))
                .filter(({ g }) => !!g?.alive)
                .sort((a, b) => {
                    const enemyA = isEnemy(state, a.g, playerId) ? 0 : 1
                    const enemyB = isEnemy(state, b.g, playerId) ? 0 : 1
                    return enemyA - enemyB || a.g.hp - b.g.hp || a.g.hand.length - b.g.hand.length || a.index - b.index
                })
            if (scored.length > 0) payload.targetIndex = scored[0].index
            break
        }
        case ResponseType.SKILL_TIANXIANG_CHOOSE: {
            // 天香：优先把伤害转移给敌方
            const enemyPick = rankEnemies(state, playerId).filter(({ index }) => index !== targetIndex)[0]
            if (enemyPick) {
                payload.targetIndex = enemyPick.index
                break
            }
            const target = otherAliveIndex(state, targetIndex, playerId)
            if (target !== undefined) payload.targetIndex = target
            break
        }
        case ResponseType.SKILL_SHENSU_TARGET: {
            const target = otherAliveIndex(state, targetIndex, playerId)
            if (target !== undefined) payload.targetIndex = target
            break
        }
        case ResponseType.SKILL_TIANXIANG_OPTION: {
            // 天香后续：目标是敌方走伤害选项，否则让其失去体力换回弃牌
            const chosen = state.generals[ctx.chosenIndex as number]
            payload.action = chosen && isEnemy(state, chosen, playerId) ? 'damage' : 'lose'
            break
        }
        case ResponseType.SKILL_KUANGGU_CHOICE: {
            const self = state.generals[targetIndex]
            payload.action = self && self.hp < self.maxHp ? 'heal' : 'draw'
            break
        }
        case ResponseType.SKILL_QIMOU_HP: {
            const maxLoss = ctx.maxHpLoss as number
            const self = state.generals[targetIndex]
            const want = self && self.hp >= 3 ? Math.min(2, maxLoss) : 1
            payload.amount = Math.max(1, want)
            break
        }
        case ResponseType.SKILL_QIANLONG_JUE: {
            // 潜龙③（SP曹髦）：只把 15 个以上的余量换掉——跌破门槛会当场失去那些技能
            const qlMax = Math.max(1, (ctx.caomao_qianlong_jueMax as number) ?? 1)
            payload.amount = Math.max(1, qlMax - 15)
            break
        }
        case ResponseType.SKILL_SHENSU_EQUIP: {
            const g = state.generals[targetIndex]
            const handEquip = firstHandEquipCard(g)
            const slot = firstFilledSlot(g)
            if (handEquip) payload.cardId = handEquip
            else if (slot) payload.action = slot
            break
        }
        case ResponseType.TRICK_TARGET_CARD_PICK: {
            // 选备（杨艳）：从目标区域内挑价值最高的牌
            if (ctx.trickType === 'xuanbei') {
                const xbVictim = state.generals[(ctx.targetIndex as number | undefined) ?? -1]
                if (xbVictim) {
                    const slot = stealSlotOf(state, playerId, xbVictim)
                    if (slot) payload.action = slot
                    else if (xbVictim.hand.length > 0) payload.action = 'hand'
                    else if (xbVictim.judgeZone.length > 0) {
                        payload.action = 'judge'
                        payload.cardId = xbVictim.judgeZone[0].id
                    }
                }
                break
            }
            const victim = state.generals[ctx.targetIndex ?? -1]
            if (victim) {
                const isAllyVictim = !isEnemy(state, victim, playerId)
                const delayed = victim.judgeZone.filter(isDelayedTrickInJudgeZone)
                // 队友：先处理判定区的乐/兵粮（拆掉、顺走都是在帮他）
                if (isAllyVictim) {
                    if (delayed.length > 0) {
                        payload.action = 'judge'
                        payload.cardId = delayed[0].id
                        break
                    }
                    // 队友丢牌要付代价，只有能触发枭姬/连营这类技能时才拿走装备
                    if (lossBenefit(victim) > 0) {
                        const slot = stealableEquipSlots(victim)[0]
                        if (slot) {
                            payload.action = slot
                            break
                        }
                    }
                    // 兜底：必须给出一个合法选择，否则响应会被判无效
                    payload.action = 'hand'
                    break
                }
                // 敌方：判定区的乐/兵粮通常是己方放的，不应主动拆掉；无其他牌时才处理。
                // 装备位只取技能取消不了的那些：奇才②（界黄月英）会取消对手拆其防具，
                // 选它会被引擎判为无效，整张锦囊白费（自对弈 300 局命中 12 次）。
                // 牌位按价值挑最高的：八卦阵比 1 点攻击范围的武器更值得拆。
                const slots = stealableEquipSlots(victim)
                const slot = stealSlotOf(state, playerId, victim)
                const hasOtherCards = victim.hand.length > 0 || slots.length > 0
                if (!hasOtherCards && delayed.length > 0) {
                    payload.action = 'judge'
                    payload.cardId = delayed[0].id
                } else if (slot) {
                    payload.action = slot
                } else if (victim.hand.length > 0) {
                    // 只能拿手牌（敌方手牌本就是随机，交给服务端处理）
                    payload.action = 'hand'
                } else if (delayed.length > 0) {
                    // 只有被技能保护的防具：退而处理判定区，避免给出非法选择
                    payload.action = 'judge'
                    payload.cardId = delayed[0].id
                }
            }
            break
        }
        case ResponseType.EQUIP_ICE_SWORD_PICK: {
            const victim = state.generals[ctx.iceTargetIndex ?? -1]
            if (victim) {
                // 先拆关键装备，再拆手牌；奇才②保护的防具不可选
                const slot = stealSlotOf(state, playerId, victim)
                if (slot) payload.action = slot
                else if (victim.hand.length > 0) payload.action = 'hand'
            }
            break
        }
        case ResponseType.FIRE_ATTACK_SHOW: {
            const hand = state.generals[targetIndex]?.hand ?? []
            if (ctx.stage === 'show') {
                // 被火攻：展示最没用的手牌
                const showCard = [...hand].sort((a, b) => keepValue(a) - keepValue(b))[0]
                if (showCard) payload.cardId = showCard.id
                break
            }
            // 自己发动火攻：弃同花色牌造成1点火焰伤害
            const victim = ctx.victimIndex !== undefined ? state.generals[ctx.victimIndex] : undefined
            const shownSuit = ctx.shownCard?.suit
            if (!victim?.alive) break
            // 黠慧（董白）：自己手里被打标的黑牌不能弃置，选了必然被结算层拒
            const holder = state.generals[targetIndex]
            const sameSuit = [...hand]
                .filter((c) => c.suit === shownSuit && !(holder && xiahuiLocksCard(holder, c)))
                .sort((a, b) => keepValue(a) - keepValue(b))[0]
            if (!sameSuit) break
            // 弃桃/闪去换1点伤害并不划算，除非能直接斩杀
            if (keepValue(sameSuit) <= 70 || victim.hp <= 1) payload.cardId = sameSuit.id
            break
        }
        case ResponseType.EQUIP_DOUBLE_SWORDS_CHOICE: {
            // 雌雄双股剑：有手牌就弃一张最没用的，否则让攻击者摸牌
            // （黠慧锁住的牌弃不掉，只剩它时就改走摸牌）
            const holder = state.generals[targetIndex]
            const hand = (holder?.hand ?? []).filter((c) => !xiahuiLocksCard(holder, c))
            if (hand.length > 0) {
                payload.action = 'discard'
                payload.cardId = lowestValueCards(hand, 1)[0]
            } else {
                payload.action = 'draw'
            }
            break
        }
        case ResponseType.EQUIP_KYLIN_BOW_CHOICE: {
            // 麒麟弓：优先弃对方的 -1 马（影响其进攻），其次 +1 马；加强版可弃任意装备
            const victim = state.generals[ctx.targetIndex ?? -1]
            if (ctx.anyEquip) {
                if (victim?.equip.weapon) payload.action = 'weapon'
                else if (victim?.equip.armor) payload.action = 'armor'
                else if (victim?.equip.minus_horse) payload.action = 'minus_horse'
                else if (victim?.equip.plus_horse) payload.action = 'plus_horse'
                break
            }
            if (victim?.equip.minus_horse) payload.action = 'minus'
            else if (victim?.equip.plus_horse) payload.action = 'plus'
            break
        }
        case ResponseType.HARVEST_PICK: {
            // 五谷丰登：按自身需求取牌，并照顾下家队友/敌人的需求
            const best = pickHarvestCard(state, targetIndex)
            if (best) payload.cardId = best.id
            break
        }
        case ResponseType.SKILL_LEIJI_TARGET: {
            // 雷击（张角）：优先敌方主帅/低血；无合适敌方且自己已受伤时可选自己
            const zhangjiao = state.generals[targetIndex]
            const candidates: number[] = Array.isArray(ctx.candidateIndices) ? ctx.candidateIndices : []
            const enemy = rankEnemies(state, playerId)
                .find(({ index }) => candidates.length === 0 || candidates.includes(index))
            if (enemy) {
                payload.targetIndex = enemy.index
                break
            }
            if (zhangjiao?.alive && zhangjiao.hp < zhangjiao.maxHp) {
                payload.targetIndex = targetIndex
                break
            }
            payload.action = 'decline'
            break
        }
        case ResponseType.JUDGE_INTERVENE: {
            // 鬼才 / 缓释 / 鬼道：只在改判对己方有利时出手
            const judging = state.generals[ctx.judgingGeneralIndex ?? -1]
            const asker = state.generals[targetIndex]
            if (!judging || !asker) break
            const huanshiOwner = typeof ctx.zhugejin_huanshi_ownerIndex === 'number'
                ? state.generals[ctx.zhugejin_huanshi_ownerIndex] : undefined
            const isHuanshi = !!huanshiOwner?.alive
            // 缓释两段式第二步：此刻发问对象是判定者，阵营仍按缓释所有者的阵营判断
            const sideGeneral = isHuanshi ? huanshiOwner! : asker
            const judgeType = ctx.judgeType as string | undefined
            const leijiTarget = judgeType === 'leiji'
                ? state.generals[(typeof ctx.leijiTargetIndex === 'number' ? ctx.leijiTargetIndex : ctx.judgingGeneralIndex) ?? -1]
                : undefined
            // 延时锦囊可能有多张，优先用结算上下文里正在判的那张
            const delayedName = (ctx.delayedTrickName as string | undefined)
                ?? judging.judgeZone.find(isDelayedTrickInJudgeZone)?.name
            /** 判到这个花色（点数）是否就对己方有利 */
            const wantSuit = (suit: CardSuit, value?: number): boolean => {
                if (!judgeType) {
                    // 延时锦囊判定：乐不思蜀判♥解除、兵粮寸断判♣解除、闪电只有♠2~9 中雷
                    if (delayedName === TrickCardName.SUPPLY_SHORTAGE) return suit === CardSuit.CLUB
                    if (delayedName === TrickCardName.LIGHTNING) {
                        return !(suit === CardSuit.SPADE && (value ?? 0) >= 2 && (value ?? 0) <= 9)
                    }
                    return suit === CardSuit.HEART
                }
                switch (judgeType) {
                    case 'ganglie':
                        return suit !== CardSuit.HEART
                    case 'tieqi':
                    case 'eight_trigrams':
                        return suit === CardSuit.HEART || suit === CardSuit.DIAMOND
                    case 'luoshen':
                        return suit === CardSuit.SPADE || suit === CardSuit.CLUB
                    case 'leiji': {
                        // 黑色：张角对判定目标造成1点雷电伤害（并回复1点体力）
                        if (!leijiTarget) return false
                        const isBlackSuit = suit === CardSuit.SPADE || suit === CardSuit.CLUB
                        return isEnemy(state, leijiTarget, playerId) ? isBlackSuit : !isBlackSuit
                    }
                    case 'thunder': {
                        // 雷鸣：判定者是敌人时希望命中，是队友时希望避开
                        const hit = suit === CardSuit.SPADE && (value ?? 0) >= 2 && (value ?? 0) <= 9
                        return isEnemy(state, judging, playerId) ? hit : !hit
                    }
                    default:
                        return false
                }
            }

            traceMeta.judgeType = judgeType ?? null
            traceMeta.delayed = delayedName ?? null
            traceMeta.critical = !judgeType && (!!delayedName || judging.hp <= 1)
            // 判定牌已经对己方有利就不再改判，免得白赔一张牌（QSanguosha 的 needRetrial）
            const currentJudge = ctx.judgeCard as Card | undefined
            if (currentJudge && wantSuit(currentJudge.suit, currentJudge.value)) {
                traceCandidates.push({ key: `${pending.type}:decline`, score: 85, note: '判定已有利' })
                break
            }

            const isJingGuicai = knowsSkill(asker, 'simayi_jing_guicai')
            // 极略·鬼才（神司马懿）：改判要移去 1 枚“忍”，没“忍”就付不起
            const isShenGuicai = knowsSkill(asker, 'simayi_shen_guicai') && (asker.renjieMarks ?? 0) > 0
            const isGuicai = knowsSkill(asker, 'simayi_guicai') || isJingGuicai || isShenGuicai
            const isGuidao = knowsSkill(asker, 'zhangjiao_guidao') || knowsSkill(asker, 'zhangjiao_jie_guidao')
            // AI 策略：鬼才 / 缓释不为敌方改判；鬼道可改任意角色的判定。
            // 按“发问者”所在阵营判断，而不是 AI 自己的阵营——本地对战时两者可能不同。
            if (!isGuidao && judging.faction !== sideGeneral.faction) {
                traceCandidates.push({ key: `${pending.type}:decline`, score: 80, note: '不改敌方判定' })
                break
            }
            // 明哲：回合外失去红牌会补摸一张，红牌改判的实际代价更低
            const ownerHasMingzhe = isHuanshi && !!huanshiOwner
                && (knowsSkill(huanshiOwner, 'zhugejin_jie_mingzhe') || knowsSkill(huanshiOwner, 'zhugejin_mingzhe'))
            const cardCost = (card: Card): number =>
                keepValue(card) - (ownerHasMingzhe && state.activeGeneralIndex !== ctx.zhugejin_huanshi_ownerIndex
                    && isRedCard(card) && !isPeach(card) ? 10 : 0)

            // 延时锦囊、或判定角色濒死时，值得付出的牌更贵一档（但仍不动【桃】）
            const critical = !judgeType && (!!delayedName || judging.hp <= 1)
            const maxKeep = critical ? 90 : 80
            // 缓释第一步：只决定是否发动，牌由判定者挑（挑牌在 pick 阶段）
            if (isHuanshi && ctx.zhugejin_huanshi_stage === 'ask' && huanshiOwner) {
                const pickable = [...huanshiOwner.hand, ...Object.values(huanshiOwner.equip)
                    .filter((c): c is Card => !!c)]
                const usable = pickable.some((c) => wantSuit(c.suit, c.value) && cardCost(c) <= maxKeep)
                if (usable) {
                    traceCandidates.push({ key: `${pending.type}:activate`, score: critical ? 90 : 66 })
                    traceCandidates.push({ key: `${pending.type}:decline`, score: critical ? 25 : 40 })
                    payload.action = 'activate'
                } else {
                    traceCandidates.push({ key: `${pending.type}:decline`, score: 60, note: '无合适改判牌' })
                }
                break
            }
            if (isHuanshi || isGuicai) {
                const equipCards = (g: typeof asker) => Object.values(g.equip)
                    .filter((c): c is Card => !!c)
                const pool: Card[] = isHuanshi
                    ? [...huanshiOwner!.hand, ...equipCards(huanshiOwner!)]
                    : isJingGuicai
                        ? [...asker.hand, ...equipCards(asker)]
                        : [...asker.hand]
                const substitute = pool
                    .filter((c) => wantSuit(c.suit, c.value) && cardCost(c) <= maxKeep)
                    .sort((a, b) => cardCost(a) - cardCost(b))[0]
                if (substitute) {
                    traceCandidates.push({ key: `${pending.type}:card`, score: critical ? 90 : 66, note: substitute.name })
                    traceCandidates.push({ key: `${pending.type}:decline`, score: critical ? 25 : 40 })
                    payload.cardId = substitute.id
                } else {
                    traceCandidates.push({ key: `${pending.type}:decline`, score: 60, note: '无合适改判牌' })
                }
                break
            }
            if (isGuidao) {
                // 鬼道：只能打出黑色牌（手牌或装备区）
                const substitute = [...asker.hand, ...equippedCards(asker)]
                    .filter((c) => isBlackCard(c) && keepValue(c) <= maxKeep && wantSuit(c.suit, c.value))
                    .sort((a, b) => keepValue(a) - keepValue(b))[0]
                if (substitute) {
                    traceCandidates.push({ key: `${pending.type}:card`, score: critical ? 90 : 66, note: substitute.name })
                    traceCandidates.push({ key: `${pending.type}:decline`, score: critical ? 25 : 40 })
                    payload.cardId = substitute.id
                } else {
                    traceCandidates.push({ key: `${pending.type}:decline`, score: 60, note: '无合适改判牌' })
                }
            }
            break
        }
        default:
            break
    }
    return traceChosenKey
}


