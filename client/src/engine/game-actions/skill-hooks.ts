import { enterDiscardPile } from './card-loss-hooks'
/**
 * 技能钩子：回合 / 阶段 / 结算时点的触发与可选发动。
 * 依赖下层模块，不反向引用 index.ts。
 */

import { GameState, GeneralInstance, Card, TurnPhase, ResponseType, TrickCardName, TrickType, EquipSlot, CardSuit, CardCategory } from 'sgsoffline-shared'
import { addLog, getAttackRange, getHandLimit, isSlashLikeCard } from '../game-state'
import '../deck'
import { cardFullName, SUIT_SYMBOL } from '../card-utils'
import { cardNameLengthOf } from '../card-name-length'
import { GENERALS, getGeneralName } from '../generals'
import '../position-score'
import '../ai-memory'
import '../public-events'
import { randomInt } from '../rng'
import '../skill-limit'
import '../combat-stats'
import '../general-metrics'
import '../skill-registry'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import '../skill-state'
import { pendingCtx } from '../pending-context'
import '../legal-actions'
import './pindian'
import '../transient-marks'
import '../damage-opts'
import '../negate'
import '../rule-hooks'
import { finishTurn } from '../turn-manager'
import { KINGDOM_NAMES, currentPhaseKey, currentRound, aliveGeneralIndices, getCentralCards, getDiscardPileCards, hasCardInArea, hasSkill, hasWeimu, indexOfGeneral, isLimitedSkillSpent, kingdomCount, kingdomOf, recoverHp, sameClan, limuNoLimit } from './base'
import { askChooseTarget, askSkill, dealDamage, drawForGeneral, removeCardFromHandOrEquip } from './damage'
import './damage'
import './damage'
import './dying'
import { noteExpansionCardUsed } from './expansion-cards'
import './duel-response'
import './judge'
import './dodge-response'
import './auto-execute'
import './card-use'
import './skill-packs-load'
import '../turn-phase-flow'
// 侧效应导入：SP蒋干的「对辩」把拦截钩子挂到 dealDamage 上
// 侧效应导入：卞玥的「庇族」主动技与「无胁」回合结束询问
// 侧效应导入：SP刘备「乘变」的响应处理与延时拼点扣置监听
import './delayed-pindian-start'
import './target-registry'
import './responses'
// 选项类技能的第二阶段处理器在 ./options；依赖由这个模块注入，保持 index → options 单向
import './options'
import './responses/card-advantage'
import './responses/control'
import { askPickCard, hasAnyCardInAreas } from './responses/shared'
import { askShefuPlace } from './shefu'
import './responses/slash'
import './responses/support'
import './respond-simple'
import './respond-confirm'
// 爬塔模式专属锦囊的响应处理器：注册表是模块级副作用，import 即生效
import './respond-batch'
import {
    JIANZHUAN_LABELS, isCardUsableAsAttack, isDamageCard, slashMaxTargets,
    useVirtualSlash,
} from './card-play'
import {
    applyJianzhuanOption, askJueTuTarget,
} from './respond'
import {
    SHIJI_TRICK_NAMES, equipCountOf, findBolanHolder, fuhanSkillIdsOf,
    virtualTrickUsable, xiongjinLostHp, yingtuHasAnyCard,
} from './skill-asks'
import {
    isZhichiImmune,
} from './skill-core'
import { kongchengBlocksTarget } from '../target-predicates'


/** 弘援（界诸葛瑾）：每阶段限一次，一次获得至少两张牌后，可交给至多两名其他角色各一张牌 */
export function maybeHongyuan(state: GameState, owner: GeneralInstance, gainedCount: number): void {
    if (!owner.alive || gainedCount < 2 || !hasSkill(owner, 'zhugejin_jie_hongyuan')) return
    // 诸葛瑾的弘援是摸牌阶段少摸一部分后令他人摸牌（skillId zhugejin_hongyuan），走 turn-phase-flow，不适用本钩子
    if (owner.hand.length === 0) return
    const phaseKey = currentPhaseKey(state)
    if (owner.hongyuanPhaseKey === phaseKey) return
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== indexOfGeneral(state, owner))
        .map(({ i }) => i)
    if (candidates.length === 0) return
    owner.hongyuanPhaseKey = phaseKey
    askSkill(state, owner, 'zhugejin_jie_hongyuan', '弘援',
        '你一次获得了至少两张牌：可交给至多两名其他角色各一张牌',
        { zhugejin_hongyuan_candidates: candidates, hongyuanMax: 2 }, false)
}


// ── 穆荫 / 点盏 / 三恇 / 卑势（族吴苋 / 族荀采 / 族荀谌）────────

/** 穆荫（族吴苋）：回合开始时，令一名手牌上限不为全场最大的同族角色手牌上限+1 */
export function triggerMuyinTurnStart(state: GameState, general: GeneralInstance): void {
    // 族吴班 / 族吴苋 同名同文，共用一份实现
    if (!hasSkill(general, 'wuxian_zu_muyin') && !hasSkill(general, 'wuban_zu_muyin')) return
    const alive = state.generals.filter(g => g.alive)
    if (alive.length === 0) return
    const maxLimit = Math.max(...alive.map(g => getHandLimit(g, state.generals)))
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && sameClan(general, g) && getHandLimit(g, state.generals) < maxLimit)
        .map(({ i }) => i)
    if (candidates.length === 0) return
    askChooseTarget(state, general, 'wuxian_zu_muyin_target', '穆荫',
        '令一名手牌上限不为全场最大的同族角色手牌上限+1', candidates)
    addLog(state, `【${getGeneralName(general)}】发动【穆荫】`)
}


/**
 * 渐专（谋曹爽）：出牌阶段结束时，若本阶段选择过所有选项，
 * 则随机删除一个选项（删除后永久不可再选）。
 */
export function triggerJianzhuanPhaseEnd(state: GameState, general: GeneralInstance): void {
    if (!hasSkill(general, 'caoshuang_mou_jianzhuan')) return
    const used = general.jianzhuanUsedOptions ?? []
    const removed = general.jianzhuanRemovedOptions ?? []
    const pool = [1, 2, 3, 4].filter(o => !removed.includes(o))
    // 「选遍所有选项」= 本阶段用遍了当前仍然存在的全部选项；已删到只剩 1 项时不再删除
    if (pool.length <= 1 || !pool.every(o => used.includes(o))) return
    const deleted = pool[randomInt(pool.length)]
    general.jianzhuanRemovedOptions = [...removed, deleted]
    addLog(state, `【${getGeneralName(general)}】【坚转】本阶段已选遍剩余选项，随机删除一项：${JIANZHUAN_LABELS[deleted]}`)
    general.jianzhuanUsedOptions = []
    general.jianzhuanCount = 0
}


/**
 * 返势（谋曹爽·觉醒技）：结束阶段，若“渐专”剩余选项数小于 2，
 * 执行三次剩余选项（X 视为 1），加 2 点体力上限并回复 2 点体力，
 * 失去【渐专】，获得【覆斗】。
 */
export function triggerFanshiAwaken(state: GameState, general: GeneralInstance): void {
    if (!hasSkill(general, 'caoshuang_mou_fanshi') || general.awakened) return
    const remaining = [1, 2, 3, 4].filter(o => !(general.jianzhuanRemovedOptions ?? []).includes(o))
    if (remaining.length >= 2) return
    general.awakened = true
    const name = getGeneralName(general)
    const option = remaining[0]
    if (option !== undefined) {
        for (let i = 0; i < 3; i++) applyJianzhuanOption(state, general, option, 1)
        addLog(state, `【${name}】【返势】觉醒：执行三次剩余选项（${JIANZHUAN_LABELS[option]}，X视为1）`)
    }
    general.maxHp += 2
    recoverHp(state, general, 2)
    general.lostSkills = [...(general.lostSkills ?? []), 'caoshuang_mou_jianzhuan']
    general.acquiredSkills = [...(general.acquiredSkills ?? []).filter(s => s !== 'caoshuang_mou_fudou'),
        'caoshuang_mou_fudou']
    addLog(state, `【${name}】【返势】加2点体力上限并回复2点体力（${general.hp}/${general.maxHp}），失去【渐专】获得【覆斗】`)
}


/**
 * ☆辅汉（李严）：限定技，准备阶段，从五张蜀势力武将牌中选择两张，
 * 各获得其一个技能，并将体力回复至体力上限。返回 true 表示已排询问。
 */
export function maybeLiyanFuhanStart(state: GameState, general: GeneralInstance): boolean {
    if (!general.alive || !hasSkill(general, 'liyan_fuhan')) return false
    if (general.usedLimitedSkills.includes('liyan_fuhan')) return false
    const pool = GENERALS
        .filter(def => def.kingdom === 'shu' && fuhanSkillIdsOf(def.id).length > 0)
        .map(def => def.id)
    if (pool.length < 2) return false
    const shown: string[] = []
    const bag = [...pool]
    while (shown.length < 5 && bag.length > 0) shown.push(bag.splice(randomInt(bag.length), 1)[0])
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'liyan_fuhan', skillName: '☆辅汉',
            description: '从五张蜀势力武将牌中选择两张，各获得其一个技能，并将体力回复至体力上限',
            prepSkill: true,
            liyan_fuhan_pool: shown,
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【☆辅汉】`)
    return true
}


/** 庸肆②（李严）：弃牌阶段开始时，弃置X张牌（X为场上势力数）。返回 true 表示已排询问 */
export function triggerYongsiDiscard(state: GameState, general: GeneralInstance): boolean {
    if (!general.alive || !hasSkill(general, 'liyan_yongsi')) return false
    if (general.skillsUsedThisTurn.includes('liyan_yongsi_discard')) return false
    const X = kingdomCount(state)
    const count = Math.min(X, general.hand.length)
    general.skillsUsedThisTurn.push('liyan_yongsi_discard')
    if (count <= 0) return false
    askPickCard(state, general, 'liyan_yongsi_discard', '☆庸肆',
        `弃置${count}张手牌（X为场上势力数：${X}）`, { count, mode: 'discard' })
    addLog(state, `【${getGeneralName(general)}】【☆庸肆】弃牌阶段开始时须弃置${count}张牌`)
    return true
}


/** 横置（触发法恩） */

function mingfangOtherCandidates(state: GameState, general: GeneralInstance): number[] {
    const selfIdx = state.generals.indexOf(general)
    return state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== selfIdx)
        .map(({ i }) => i)
}


/** 明访①（谋蒋干）：回合开始时，令一名其他角色展示一张手牌 */
export function maybeMingfangTurnStart(state: GameState, general: GeneralInstance): boolean {
    if (!general.alive || !hasSkill(general, 'jianggan_mou_mingfang')) return false
    const candidates = mingfangOtherCandidates(state, general)
        .filter(i => state.generals[i].hand.length > 0)
    if (candidates.length === 0) return false
    if (state.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'jianggan_mou_mingfang_choose')) return false
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId: 'jianggan_mou_mingfang_choose',
            skillName: '明访',
            description: '令一名其他角色展示一张手牌：此牌在其手牌中时，其受到的伤害+1',
            candidateIndices: candidates,
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【明访】`)
    return true
}


/** 明访②（谋蒋干）：出牌阶段开始时，可与一名其他角色拼点 */
export function maybeMingfangAction(state: GameState, general: GeneralInstance): boolean {
    if (!general.alive || !hasSkill(general, 'jianggan_mou_mingfang')) return false
    if (general.hand.length === 0) return false
    const candidates = mingfangOtherCandidates(state, general)
        .filter(i => state.generals[i].hand.length > 0)
    if (candidates.length === 0) return false
    if (state.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'jianggan_mou_mingfang_target')) return false
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId: 'jianggan_mou_mingfang_target',
            skillName: '明访',
            description: '与一名其他角色拼点：若你赢，对其造成1点伤害且本回合结束阶段可再次拼点；若你没赢，摸一张牌并与其横置',
            candidateIndices: candidates,
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【明访】拼点`)
    return true
}


/** 明访：本回合结束阶段再次拼点（由回合收尾流程调用） */
export function maybeMingfangEndPindian(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !general.mingfangExtraPindian) return
    general.mingfangExtraPindian = false
    if (general.hand.length === 0) return
    const candidates = mingfangOtherCandidates(state, general)
        .filter(i => state.generals[i].hand.length > 0)
    if (candidates.length === 0) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId: 'jianggan_mou_mingfang_end',
            skillName: '明访',
            description: '本回合结束阶段：可与一名其他角色再次拼点',
            candidateIndices: candidates,
        },
    })
    addLog(state, `【${getGeneralName(general)}】的【明访】可在结束阶段再次拼点`)
}


/**
 * 忿肆（曹髦）：锁定技，准备阶段对一名体力值不小于你的角色造成1点伤害；
 * 若该角色不是你，其视为对你使用一张【杀】。
 * 【杀】走完整结算（距离、防具、闪、伤害加成），而不是直接扣血。
 */
export function triggerFensi(state: GameState, caster: GeneralInstance): void {
    const casterIdx = state.generals.indexOf(caster)
    // 文本「对一名体力值不小于你的角色」包含自己，由当前操作者选择（可主动打自己卖血开决讨）
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && g.hp >= caster.hp)
    if (candidates.length === 0) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: casterIdx,
        context: {
            skillId: 'caomao_fensi',
            skillName: '忿肆',
            description: '选择一名体力值不小于你的角色：对其造成1点伤害；若其不为你，其视为对你使用一张【杀】',
            candidateIndices: candidates.map(({ i }) => i),
            caomao_fensi_owner: casterIdx,
        },
    })
    addLog(state, `【${getGeneralName(caster)}】发动【忿肆】，请选择目标`)
}

/** 忿肆（曹髦）：玩家/AI 选定目标后的结算（选自己只受伤，不触发反杀） */
export function resolveFensiTarget(state: GameState, caster: GeneralInstance, target: GeneralInstance): void {
    if (!caster.alive || !target.alive) return
    const casterIdx = state.generals.indexOf(caster)
    addLog(state, `【${getGeneralName(caster)}】发动【忿肆】，对【${getGeneralName(target)}】造成1点伤害`)
    dealDamage(state, caster, target, 1)
    if (target === caster || !target.alive || !caster.alive) return
    // 原文「其视为对你使用一张【杀】」，点名目标 ⇒ 无距离、不计次数
    useVirtualSlash(state, target, casterIdx, { label: '（忿肆）', noRange: true, noLimit: true })
}

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'caomao_fensi', ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const caster = state.generals[Number(ctx.caomao_fensi_owner ?? state.generals.indexOf(general))] ?? general
    const candidates = (ctx.candidateIndices as number[] | undefined) ?? []
    const targetIdx = data.targetIndex as number | undefined
    if (targetIdx === undefined || !candidates.includes(targetIdx)) return { error: '请选择一名体力值不小于你的角色' }
    const target = state.generals[targetIdx]
    if (!target?.alive || !caster?.alive) return
    resolveFensiTarget(state, caster, target)
}) as ResponseHandler)


/**
 * 求援（界伏皇后）：当你成为其他角色使用伤害牌的目标时，
 * 可以选择另一名角色（锦囊牌则须为非目标角色）成为此牌的额外目标。
 * 返回 true 表示已压入询问、本次用牌需要延迟结算。
 */
export function maybeXuanqiu(
    state: GameState,
    user: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
): boolean {
    if (!isDamageCard(card)) return false
    const owner = targets.find(t => t !== user && t.alive
        && hasSkill(t, 'fuhuanghou_xuanqiu'))
    if (!owner) return false
    const targetIndices = targets.map(t => indexOfGeneral(state, t))
    const isTrick = card.category === CardCategory.TRICK
    const candidates = state.generals
        .map((g, idx) => ({ g, idx }))
        .filter(({ g, idx }) => g.alive
            && idx !== indexOfGeneral(state, owner)
            && idx !== indexOfGeneral(state, user)
            && (!isTrick || !targetIndices.includes(idx)))
        .map(({ idx }) => idx)
    if (candidates.length === 0) return false
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, owner),
        context: {
            skillId: 'fuhuanghou_xuanqiu',
            skillName: '求援',
            description: isTrick
                ? '选择另一名不为目标的其他角色：除非其交给你一张与此牌类别相同且牌名不同的牌，否则其也成为此牌的目标'
                : '选择另一名其他角色：除非其交给你一张与此牌类别相同且牌名不同的牌，否则其也成为此牌的目标',
            candidateIndices: candidates,
            fuhuanghou_xuanqiu_ownerIndex: indexOfGeneral(state, owner),
            fuhuanghou_xuanqiu_userIndex: indexOfGeneral(state, user),
            fuhuanghou_xuanqiu_cardId: card.id,
            fuhuanghou_xuanqiu_cardName: card.name,
            fuhuanghou_xuanqiu_cardCategory: card.category,
            fuhuanghou_xuanqiu_targetIndices: targetIndices,
        },
    })
    addLog(state, `【${getGeneralName(owner)}】可发动【求援】`)
    return true
}


/** 决斗结算结束（一方放弃出杀并受伤）：触发合击 */
export function triggerWujingDuelResolved(state: GameState, userIdx: number, targetIdx: number): void {
    const target = state.generals[targetIdx]
    if (!target?.alive || userIdx === targetIdx) return
    for (const owner of state.generals) {
        if (!owner.alive || !hasSkill(owner, 'wujing_heji')) continue
        if (state.generals.indexOf(owner) === targetIdx) continue
        const usable = owner.hand.filter(c => isCardUsableAsAttack(owner, c)
            || c.name === TrickCardName.DUEL)
        if (usable.length === 0) continue
        askSkill(state, owner, 'wujing_heji', '合击',
            `对【${getGeneralName(target)}】使用一张无距离与次数限制的【杀】或【决斗】`,
            { wujing_heji_targetIndex: targetIdx, wujing_heji_cardIds: usable.map(c => c.id) }, false)
    }
}


/** 智盟（鲁肃-竞）：回合结束后，可与一名手牌数不大于自己手牌数+1的其他角色交换手牌 */
export function triggerZhimeng(state: GameState, ending: GeneralInstance): void {
    if (!ending.alive || !hasSkill(ending, 'lusu_jing_zhimeng')) return
    const limit = ending.hand.length + 1
    const cands = aliveGeneralIndices(state, g => g !== ending && g.hand.length <= limit)
    if (cands.length === 0) return
    askSkill(state, ending, 'lusu_jing_zhimeng', '智盟',
        `选择一名手牌数不大于${limit}的其他角色，与其交换手牌`,
        { candidateIndices: cands }, false)
    addLog(state, `【${getGeneralName(ending)}】可发动【智盟】`)
}


// ── 潘濬 ──────────────────────────────────────────────

/** 观微（潘濬）：一名角色的出牌阶段结束时 */
export function triggerGuanwei(state: GameState, active: GeneralInstance): void {
    const suits = active.guanweiSuits ?? []
    if (suits.length < 2 || new Set(suits).size !== 1) return
    const activeIdx = indexOfGeneral(state, active)
    for (const owner of state.generals) {
        // 文本是「一名角色的出牌阶段结束时」：潘濬自己满足条件时同样可以对自己发动
        if (!owner.alive) continue
        if (!hasSkill(owner, 'panjun_guanwei')) continue
        if (owner.guanweiTurn === state.turnSerial) continue
        if (!hasAnyCardInAreas(owner)) continue
        askSkill(state, owner, 'panjun_guanwei', '观微',
            `弃置一张牌，令【${getGeneralName(active)}】摸两张牌并于此阶段结束后执行一个额外的出牌阶段`,
            { panjun_guanwei_targetIndex: activeIdx }, false)
        addLog(state, `【${getGeneralName(owner)}】可发动【观微】`)
    }
}


// ── 程昱 ──────────────────────────────────────────────

/**
 * 设伏：结束阶段扣置“伏兵”。
 * 程昱版与☆设伏（吕伯奢 / SP陈宫）的差异都在 shefu.ts 里，这里只做入口委托。
 */
export function triggerShefu(state: GameState, general: GeneralInstance): void {
    askShefuPlace(state, general)
}


// ── 戏志才 ────────────────────────────────────────────

/** 先辅（戏志才）：首次回合开始时选择一名其他角色 */
export function triggerXianfuChoose(state: GameState, general: GeneralInstance): boolean {
    if (!general.alive || !hasSkill(general, 'xizhicai_xianfu')) return false
    if (general.xianfuIndex !== undefined) return false
    const cands = aliveGeneralIndices(state, g => g !== general)
    if (cands.length === 0) return false
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'xizhicai_xianfu', skillName: '先辅',
            description: '选择一名其他角色：其受到伤害后你受到等量伤害，其回复体力后你回复等量体力',
            candidateIndices: cands,
        },
    })
    addLog(state, `【${getGeneralName(general)}】发动【先辅】，选择一名其他角色`)
    return true
}


// ── 李丰 ──────────────────────────────────────────────

/** 屯储（李丰）：出牌阶段结束时，可将若干张手牌置于武将牌上称为“粮”（若干张 = 至少 1 张） */
export function triggerTunchu(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, 'lifeng_tunchu')) return
    if (general.hand.length === 0) return
    if (general.skillsUsedThisTurn.includes('lifeng_tunchu')) return
    general.skillsUsedThisTurn.push('lifeng_tunchu')
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'lifeng_tunchu', skillName: '屯储',
            description: '将若干张手牌置于你的武将牌上，称为“粮”（至少 1 张）',
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【屯储】`)
}


/** 输粮①（李丰）：一名其他角色的摸牌阶段开始时，改为获得“粮” */
export function triggerShuliangDraw(state: GameState, drawing: GeneralInstance, skipAction: boolean): void {
    if (!drawing.alive || drawing.shuliangReplaced) return
    for (const owner of state.generals) {
        if (!owner.alive || owner === drawing) continue
        if (!hasSkill(owner, 'lifeng_shuliang')) continue
        if ((owner.liangCards?.length ?? 0) === 0) continue
        if (state.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'lifeng_shuliang_draw')) return
        const gain = Math.min(owner.hp, 5, owner.liangCards!.length)
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: indexOfGeneral(state, owner),
            context: {
                skillId: 'lifeng_shuliang_draw', skillName: '输粮',
                description: `令【${getGeneralName(drawing)}】改为获得${gain}张“粮”（其本阶段不再摸牌）`,
                lifeng_shuliang_drawTarget: indexOfGeneral(state, drawing),
                skipAction,
            },
        })
        addLog(state, `【${getGeneralName(owner)}】可发动【输粮】`)
        return
    }
}


/** 输粮②（李丰）：一名角色的结束阶段，若其手牌数小于体力值，移去一张“粮”令其摸两张牌 */
export function triggerShuliang(state: GameState, ending: GeneralInstance): void {
    if (!ending.alive || ending.hand.length >= ending.hp) return
    for (const owner of state.generals) {
        if (!owner.alive) continue
        if (!hasSkill(owner, 'lifeng_shuliang')) continue
        if ((owner.liangCards?.length ?? 0) === 0) continue
        askSkill(state, owner, 'lifeng_shuliang', '输粮',
            `移去一张“粮”，令【${getGeneralName(ending)}】摸两张牌`,
            { lifeng_shuliang_targetIndex: indexOfGeneral(state, ending), endPhaseSkill: true }, false)
        addLog(state, `【${getGeneralName(owner)}】可发动【输粮】`)
    }
}


/** 慎断（韩浩史涣）：黑色基本牌因弃置进入弃牌堆时，可当无距离限制的【兵粮寸断】使用 */
export function triggerShenduan(state: GameState, general: GeneralInstance, discarded: Card[]): void {
    if (!general.alive || !hasSkill(general, 'hanhaoshihuan_shenduan')) return
    if (state.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'hanhaoshihuan_shenduan')) return
    const central = getCentralCards(state)
    const black = discarded.find(c => central.includes(c) && (c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB)
        && c.category !== CardCategory.TRICK)
    if (!black) return
    askSkill(state, general, 'hanhaoshihuan_shenduan', '慎断',
        `将${cardFullName(black)}当【兵粮寸断】使用（无距离限制）`,
        { hanhaoshihuan_shenduan_cardId: black.id }, false)
    addLog(state, `【${getGeneralName(general)}】可发动【慎断】`)
}


/** 勇略（韩浩史涣）：其他角色的判定阶段开始时入队询问 */
export function triggerYonglueQueue(state: GameState, judging: GeneralInstance): boolean {
    const judgingIdx = state.generals.indexOf(judging)
    let queued = false
    for (const owner of state.generals) {
        if (!owner.alive || owner === judging) continue
        if (!hasSkill(owner, 'hanhaoshihuan_yonglue')) continue
        if (judging.judgeZone.length === 0) continue
        askSkill(state, owner, 'hanhaoshihuan_yonglue', '勇略',
            `弃置【${getGeneralName(judging)}】判定区的一张牌；若其在你攻击范围内，你摸一张牌，否则视为对其使用一张【杀】`,
            { hanhaoshihuan_yonglue_ownerIndex: state.generals.indexOf(owner), hanhaoshihuan_yonglue_targetIndex: judgingIdx }, false)
        addLog(state, `【${getGeneralName(owner)}】可发动【勇略】`)
        queued = true
    }
    return queued
}


/** 下书（阚泽）：出牌阶段开始时询问 */
export function triggerXiashu(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, 'kanze_xiashu')) return
    if (general.hand.length === 0) return
    if (general.xiashuTurn === state.turnSerial) return
    general.xiashuTurn = state.turnSerial
    askSkill(state, general, 'kanze_xiashu', '下书',
        '将所有手牌交给一名其他角色，令其展示任意张手牌，然后你获得其展示的或未展示的手牌', {})
    addLog(state, `【${getGeneralName(general)}】可发动【下书】`)
}


/** 宽释（阚泽）：结束阶段选择一名角色，其下一次受到大于1点的伤害被防止 */
export function triggerKuanshi(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, 'kanze_kuanshi')) return
    const cands = state.generals.map((g, i) => ({ g, i })).filter(({ g }) => g.alive).map(({ i }) => i)
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId: 'kanze_kuanshi', skillName: '宽释',
            description: '选择一名角色：直到你的下个回合开始，其下一次受到大于1点的伤害被防止，然后你跳过下个摸牌阶段',
            candidateIndices: cands, endPhaseSkill: true,
        },
    })
}


/** 清正（界曹操）：出牌阶段开始时询问 */
export function triggerQingzheng(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, 'caocao_jie_qingzheng')) return
    if (isLimitedSkillSpent(general, 'caocao_jie_qingzheng')) return
    if (general.hand.length === 0) return
    const suits = [...new Set(general.hand.map(c => c.suit))] as CardSuit[]
    const targetCands = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== state.generals.indexOf(general) && g.hand.length > 0)
        .map(({ i }) => i)
    if (suits.length === 0 || targetCands.length === 0) return
    askSkill(state, general, 'caocao_jie_qingzheng', '清正',
        '弃置手牌中一种花色的所有牌，并观看一名其他角色的手牌，弃置其中一种花色的所有牌',
        {
            qingzhengSuits: suits,
            options: suits.map(s => ({
                action: s,
                label: `弃置手牌中所有${SUIT_SYMBOL[s] ?? s}牌`,
            })),
        })
}


/** 励战（曹仁）：结束阶段结束时，令任意名已受伤的角色各摸一张牌 */
export function triggerLizhan(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, 'caoren_lizhan')) return
    if (general.lizhanTurn === state.turnSerial) return
    const wounded = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && g.hp < g.maxHp)
        .map(({ i }) => i)
    if (wounded.length === 0) return
    general.lizhanTurn = state.turnSerial
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId: 'caoren_lizhan', skillName: '励战',
            description: '令任意名已受伤的角色各摸一张牌',
            candidateIndices: wounded, multi: true, endPhaseSkill: true,
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【励战】`)
}


// ── 陈琳 ──────────────────────────────────────────────

/** 笔伐（陈琳）：结束阶段扣置一张牌（手牌或装备） */
export function triggerBifa(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, 'chenlin_bifa')) return
    // 改版后不再先摸一张牌：手里与装备区都没有牌时这一问发动不了
    if (general.hand.length === 0 && !Object.values(general.equip).some(Boolean)) return
    const selfIdx = indexOfGeneral(state, general)
    const cands = aliveGeneralIndices(state, g => indexOfGeneral(state, g) !== selfIdx && (g.bifaCards?.length ?? 0) === 0)
    if (cands.length === 0) return
    askSkill(state, general, 'chenlin_bifa', '笔伐',
        '将一张牌扣置于一名没有“笔伐”牌的其他角色武将牌上', { endPhaseSkill: true })
    addLog(state, `【${getGeneralName(general)}】可发动【笔伐】`)
}


// ── 何太后 ────────────────────────────────────────────

/** 鸩毒（何太后）：一名角色出牌阶段开始时 */
export function triggerZhendu(state: GameState, active: GeneralInstance): void {
    const activeIdx = indexOfGeneral(state, active)
    for (const owner of state.generals) {
        // 文本是「一名角色的出牌阶段开始时」，含何太后自己（令自己视为【酒】、不造成伤害）
        if (!owner.alive) continue
        if (!hasSkill(owner, 'hetaihou_zhendu')) continue
        if (owner.hand.length === 0) continue
        askSkill(state, owner, 'hetaihou_zhendu', '鸩毒',
            `弃置一张手牌，令【${getGeneralName(active)}】视为使用一张【酒】，然后你对其造成1点伤害`,
            { hetaihou_zhendu_targetIndex: activeIdx }, false)
        addLog(state, `【${getGeneralName(owner)}】可发动【鸩毒】`)
    }
}


/** 戚乱（何太后）：一名角色的回合结束时 */
export function triggerQiluan(state: GameState, _ending: GeneralInstance): void {
    const deaths = state.turnDeathCount ?? 0
    for (const owner of state.generals) {
        if (!owner.alive || !hasSkill(owner, 'hetaihou_qiluan')) continue
        const idx = indexOfGeneral(state, owner)
        const kills = state.turnKillCounts?.[idx] ?? 0
        const x = kills * 2 + deaths
        if (x <= 0) continue
        askSkill(state, owner, 'hetaihou_qiluan', '戚乱',
            `你本回合杀死 ${kills} 名角色、死亡 ${deaths} 名角色：摸${x}张牌`,
            { hetaihou_qiluan_count: x, endPhaseSkill: true }, false)
        addLog(state, `【${getGeneralName(owner)}】可发动【戚乱】`)
    }
}


// ── 孙鲁育 ────────────────────────────────────────────

/** 魅步（孙鲁育）：其他角色的出牌阶段开始时 */
export function triggerMeibu(state: GameState, active: GeneralInstance): void {
    const activeIdx = indexOfGeneral(state, active)
    for (const owner of state.generals) {
        if (!owner.alive || owner === active) continue
        if (!hasSkill(owner, 'sunluyu_meibu')) continue
        if (!hasAnyCardInAreas(owner)) continue
        if (!getAttackRange(active, owner, state.generals).inRange) continue
        askSkill(state, owner, 'sunluyu_meibu', '魅步',
            `弃置一张牌，令【${getGeneralName(active)}】本阶段视为拥有技能“止息”（若弃置的牌不为【杀】或黑色锦囊牌，其本阶段计算与你的距离视为1）`,
            { sunluyu_meibu_targetIndex: activeIdx }, false)
        addLog(state, `【${getGeneralName(owner)}】可发动【魅步】`)
    }
}


/** 穆穆（孙鲁育）：出牌阶段开始时 */
export function triggerMumu(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, 'sunluyu_mumu')) return
    const selfIdx = indexOfGeneral(state, general)
    const hasEquipOnField = state.generals.some(g => g.alive && equipCountOf(g) > 0)
    const hasArmor = state.generals.some(g => g.alive && !!g.equip[EquipSlot.ARMOR])
    const options: { action: string; label: string }[] = []
    if (hasEquipOnField) options.push({ action: 'discard', label: '弃置场上的一张装备牌' })
    if (hasArmor) options.push({ action: 'gainArmor', label: '获得场上的一张防具牌（本阶段不能使用或打出【杀】）' })
    if (options.length === 0) return
    options.push({ action: 'decline', label: '不发动' })
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: selfIdx,
        context: {
            skillId: 'sunluyu_mumu', skillName: '穆穆',
            description: '选择一项：弃置场上一张装备牌，或获得场上一张防具牌（本阶段不能使用【杀】）',
            options,
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【穆穆】`)
}


// ── 沙摩柯：蒺藜在 noteExpansionCardUsed 中处理 ──

// ── 曹纯 ──────────────────────────────────────────────

/** 缮甲（曹纯）：出牌阶段开始时 */
export function triggerShanjia(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, 'caochun_shanjia')) return
    const x = Math.max(0, 3 - (general.shanjiaLostEquip ?? 0))
    askSkill(state, general, 'caochun_shanjia', '缮甲',
        `摸三张牌，然后弃置${x}张牌；依据弃置的牌获得对应的本阶段加成`, { caochun_shanjia_discardCount: x })
    addLog(state, `【${getGeneralName(general)}】可发动【缮甲】`)
}


/** 默识（SP蔡文姬）：改由弃牌阶段开始询问，见 turn-discard-phase 的 askCaiwenjiSpMoshi */


/** 辟田（郑浑）：结束阶段可摸至手牌上限（至多五张），然后失去因此获得的上限加值 */
export function triggerPitian(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, 'zhenghun_pitian')) return
    if (general.hand.length >= getHandLimit(general, state.generals)) {
        general.pitianBonus = 0
        return
    }
    askSkill(state, general, 'zhenghun_pitian', '辟田',
        '摸至手牌上限（至多摸五张），然后失去因此获得的手牌上限加值', {}, false)
}


/** 博览（钟琰）：出牌阶段开始时（或任一角色的出牌阶段限一次），询问当前回合角色是否发动 */
export function maybeBolanActionPhasePrompt(state: GameState, current: GeneralInstance): void {
    const holder = findBolanHolder(state)
    if (!holder || !current.alive) return
    const phaseKey = currentPhaseKey(state)
    if (holder.bolanPhaseKey === phaseKey) return
    const currentIdx = state.generals.indexOf(current)
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: currentIdx,
        context: {
            skillId: 'zhongyan_bolan',
            skillName: '博览',
            description: current === holder
                ? '从技能池中随机抽取三个技能，选择令你本阶段视为拥有其中一个'
                : `失去1点体力，令【${getGeneralName(holder)}】从技能池中随机抽取三个技能，其选择其中一个令你本阶段视为拥有`,
            zhongyan_bolan_turnIndex: currentIdx,
        },
    })
    addLog(state, `【${getGeneralName(holder)}】【博览】：【${getGeneralName(current)}】${current === holder ? '可发动' : '可选择失去1点体力发动'}`)
}


/**
 * 畜鸣（成济）：回合结束时结算本回合由实体牌造成的伤害，由伤害的另一方
 * 将那张牌当【借刀杀人】或【过河拆桥】对成济使用。由回合结束流程调用。
 */
export function triggerChumingTurnEnd(state: GameState): void {
    for (let holderIdx = 0; holderIdx < state.generals.length; holderIdx++) {
        const holder = state.generals[holderIdx]
        const debts = holder.chumingDebts
        if (!debts || debts.length === 0) continue
        holder.chumingDebts = []
        if (!holder.alive) continue
        for (const debt of debts) {
            if (debt.turn !== (state.turnSerial ?? 0)) continue
            const owner = state.generals[debt.sourceIndex]
            if (!owner?.alive || owner === holder) continue
            const card = state.discard.find(c => c.id === debt.cardId)
            if (!card) continue
            const canGuohe = owner.hand.length > 0
                || Object.values(owner.equip).some(Boolean)
                || owner.judgeZone.length > 0
            const killTargets = owner.equip.weapon
                ? state.generals
                    .map((g, i) => ({ g, i }))
                    .filter(({ g, i }) => g.alive && i !== debt.sourceIndex
                        && !(kongchengBlocksTarget(g))
                        && !isZhichiImmune(state, g)
                        && getAttackRange(owner, g, state.generals).inRange)
                    .map(({ i }) => i)
                : []
            if (!canGuohe && killTargets.length === 0) {
                addLog(state, `【${getGeneralName(owner)}】【畜鸣】${getGeneralName(holder)}无法使用${cardFullName(card)}，此牌留在弃牌堆`)
                continue
            }
            const options: { action: string; label: string }[] = []
            if (canGuohe) {
                options.push({
                    action: 'guohe',
                    label: `将${cardFullName(card)}当【过河拆桥】对【${getGeneralName(owner)}】使用`,
                })
            }
            for (const kIdx of killTargets) {
                options.push({
                    action: `jiedao:${kIdx}`,
                    label: `将${cardFullName(card)}当【借刀杀人】令【${getGeneralName(owner)}】对【${getGeneralName(state.generals[kIdx])}】使用【杀】`,
                })
            }
            state.pendingResponseQueue.push({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: holderIdx,
                context: {
                    skillId: 'chengji_chuming_end',
                    skillName: '畜鸣',
                    description: `你本回合以${cardFullName(card)}对【${getGeneralName(owner)}】造成伤害，须将其当【借刀杀人】或【过河拆桥】对【${getGeneralName(owner)}】使用`,
                    options,
                    mandatory: true,
                    chengji_chuming_end_sourceIndex: debt.sourceIndex,
                    chengji_chuming_end_cardId: card.id,
                },
            })
        }
    }
}


/**
 * 善断（周处）：各阶段开始时从本回合尚未选择过的数值中挑一个。
 * 返回 true 表示已压入询问，调用方应中止当前流程。
 */
export function maybeShanduanPhase(
    state: GameState,
    general: GeneralInstance,
    phase: 'draw' | 'action' | 'discard',
    skipAction?: boolean,
): boolean {
    if (!hasSkill(general, 'zhouchu_shanduan')) return false
    if (state.generals.indexOf(general) !== state.activeGeneralIndex) return false
    if (!general.alive) return false
    // 本回合第一次进入阶段：快照当前数值，然后数值池回到 1,2,3,4（加值保留到本回合结束）
    if (general.shanduanTurn !== state.turnSerial) {
        general.shanduanTurn = state.turnSerial
        general.shanduanTurnValues = [...(general.shanduanValues ?? [1, 2, 3, 4])]
        general.shanduanValues = [1, 2, 3, 4]
        general.shanduanDraw = undefined
        general.shanduanRange = undefined
        general.shanduanShaValue = undefined
        general.shanduanHandLimit = undefined
    }
    if (phase === 'draw' && general.shanduanDraw !== undefined) return false
    if (phase === 'action' && general.shanduanRange !== undefined
        && general.shanduanShaValue !== undefined) return false
    if (phase === 'discard' && general.shanduanHandLimit !== undefined) return false
    const choices = general.shanduanTurnValues ?? []
    if (choices.length === 0) return false
    const skillId = phase === 'draw' ? 'zhouchu_shanduan_draw'
        : phase === 'action'
            ? (general.shanduanRange === undefined ? 'zhouchu_shanduan_range' : 'zhouchu_shanduan_sha')
            : 'zhouchu_shanduan_limit'
    const prompt = phase === 'draw' ? '善断：为摸牌数分配一个数值'
        : phase === 'action'
            ? (general.shanduanRange === undefined ? '善断：为攻击范围基数分配一个数值' : '善断：为【杀】的次数上限分配一个数值')
            : '善断：为手牌上限分配一个数值'
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId,
            skillName: '善断',
            description: prompt,
            options: choices.map((v, i) => ({ action: `v${i}`, amount: v, label: `数值 ${v}` })),
            zhouchu_shanduan_choices: choices,
            skipAction,
            mandatory: true,
        },
    })
    return true
}


export const weishuSelfDrawIds = new WeakMap<GameState, Set<string>>()


/** 卫戍①：自己的摸牌阶段外，不因此技能摸牌后，令一名角色摸一张牌 */
export function maybeWeishuDraw(
    state: GameState,
    owner: GeneralInstance,
    deckIds: Set<string>,
): void {
    if (deckIds.size === 0) return
    if (!owner.alive || !hasSkill(owner, 'yanghu_weishu') || owner.weishuBusy) return
    // 开局发牌阶段还没有行动者，不算“摸牌阶段外摸牌”
    if (state.activeGeneralIndex < 0) return
    if (state.activeGeneralIndex === state.generals.indexOf(owner)
        && state.turnPhase === TurnPhase.DRAW) return
    // 卫戍自己摸出的牌不再触发①
    const marker = weishuSelfDrawIds.get(state)
    let fresh = 0
    for (const id of deckIds) {
        if (marker?.delete(id)) continue
        fresh += 1
    }
    if (fresh === 0) return
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive)
        .map(({ i }) => i)
    if (candidates.length === 0) return
    askChooseTarget(state, owner, 'yanghu_weishu_draw', '卫戍', '令一名角色摸一张牌', candidates)
    addLog(state, `【${getGeneralName(owner)}】【卫戍】`)
}


/** 族陆郁生 / 族陆景 / 族陆康技能响应：技能响应处理器，键为 `响应类型|skillId` */
// ═════════════════════════════════════════════════════════════
// 族杨修 / 族杨众 / 族王凌
// ═════════════════════════════════════════════════════════════

/** 高视：结束阶段亮出牌堆顶至多X张，可用的牌置入手牌，全部可用则摸两张 */
export function triggerGaoshi(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, 'yangxiu_zu_gaoshi')) return
    if (general.gaoshiTurn === state.turnSerial) return
    general.gaoshiTurn = state.turnSerial
    // X = 本回合发动「捷悟」的次数，描述里没有上限
    const limit = general.jiewuCount ?? 0
    if (limit <= 0) return
    askSkill(state, general, 'yangxiu_zu_gaoshi', '高视',
        `亮出牌堆顶的牌，直到亮出你本回合使用过的牌或${limit}张为止`, { yangxiu_zu_gaoshi_limit: limit })
    addLog(state, `【${getGeneralName(general)}】可发动【高视】`)
}


/**
 * 绝途：弃牌阶段开始时，先由族杨众选择每种花色各保留一张（其余置入弃牌堆），
 * 然后令一名角色弃置一张手牌；若其弃置的牌花色不在族杨众手牌中，则对其造成1点伤害。
 * 返回 true 表示已经把询问压入队列，调用方不能再继续弃牌阶段。
 */
export function triggerJueTu(state: GameState, general: GeneralInstance): boolean {
    if (!general.alive || !hasSkill(general, 'yangzhong_zu_juetu')) return false
    if (general.jueTuTurn === state.turnSerial) return false
    general.jueTuTurn = state.turnSerial
    const jueTuSuits = new Set(general.hand.map(c => String(c.suit)))
    // 每种花色本来就只有一张：没有可弃的余牌，直接进入「令一名角色弃置一张手牌」
    if (jueTuSuits.size === general.hand.length) {
        askJueTuTarget(state, general)
        return true
    }
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId: 'yangzhong_zu_juetu_keep',
            skillName: '绝途',
            description: `保留每种花色的手牌各一张（共${jueTuSuits.size}张），其余置入弃牌堆`,
            cardSelectOnActivate: true,
            minCards: jueTuSuits.size,
            maxCards: jueTuSuits.size,
            candidateCardIds: general.hand.map(c => c.id),
        },
    })
    addLog(state, `【${getGeneralName(general)}】【绝途】选择每种花色各保留一张手牌`)
    return true
}


/** 苦渡：目标回合结束时摸一张 */
export function triggerKuduDraw(state: GameState, ending: GeneralInstance): void {
    const owner = state.generals.find(g => hasSkill(g, 'yangzhong_zu_kudu')
        && g.kuduTargetIndex === state.generals.indexOf(ending)
        && (g.kuduRemaining ?? 0) > 0)
    if (!owner) return
    const drawn = drawForGeneral(state, ending, 1)
    ending.hand.push(...drawn)
    owner.kuduRemaining = (owner.kuduRemaining ?? 1) - 1
    addLog(state, `【${getGeneralName(ending)}】因【苦渡】摸${drawn.length}张牌（剩余${owner.kuduRemaining}次）`)
    if ((owner.kuduRemaining ?? 0) <= 0) {
        owner.kuduExtraTurn = state.generals.indexOf(ending)
    }
}


// ── 迂志（族钟会）──────────────────────────────────────────────

/**
 * 迂志①：每轮开始时，展示一张手牌，标记之并摸 X 张牌（X 为此牌牌名字数）。
 *
 * 展示哪张手牌由玩家自己选（`askPickCard('zhonghui_zu_yuzhi_reveal')`，AI 由 ai-respond-skill-pick 分支挑牌名字数最大者）。
 */
export function triggerYuzhiRoundStart(state: GameState): void {
    for (const general of state.generals) {
        if (!general.alive || !hasSkill(general, 'zhonghui_zu_yuzhi')) continue
        // 上一轮因此技能摸的牌数 = 上一轮的 X（没有上一轮时为 -1，不参与判定）
        general.yuzhiPrevDraw = general.yuzhiX ?? -1
        general.roundCardsUsed = 0
        general.yuzhiMarkedCardId = undefined
        general.yuzhiX = 0
        if (general.hand.length === 0) {
            addLog(state, `【${getGeneralName(general)}】【迂志】没有手牌可以展示，本轮不摸牌`)
            continue
        }
        // 展示哪一张由玩家自己选：牌名字数越多，X 越大
        askPickCard(state, general, 'zhonghui_zu_yuzhi_reveal', '迂志',
            '展示一张手牌并标记（X 为此牌牌名字数）',
            { count: 1, mode: 'show', candidateCardIds: general.hand.map(c => c.id) })
        addLog(state, `【${getGeneralName(general)}】【迂志】选择一张手牌展示`)
    }
}


export function triggerYuzhiRoundEnd(state: GameState): void {
    for (const general of state.generals) {
        if (!hasSkill(general, 'zhonghui_zu_yuzhi')) continue
        const markedId = general.yuzhiMarkedCardId
        const x = general.yuzhiX ?? 0
        general.yuzhiMarkedCardId = undefined
        if (!general.alive) continue
        if (markedId) {
            const idx = general.hand.findIndex(c => c.id === markedId)
            if (idx >= 0) {
                const card = general.hand.splice(idx, 1)[0]
                enterDiscardPile(state, card)
                addLog(state, `【${getGeneralName(general)}】【迂志】弃置标记牌${cardFullName(card)}`)
            }
            general.revealedCardIds = (general.revealedCardIds ?? []).filter(id => id !== markedId)
        }
        if (x <= 0) continue
        const used = general.roundCardsUsed ?? 0
        const prev = general.yuzhiPrevDraw ?? -1
        const failUsed = used < x
        const failPrev = prev >= 0 && prev < x
        if (!failUsed && !failPrev) continue
        const options: { action: string; label: string }[] = [
            { action: 'thunder', label: '受到1点雷电伤害' },
        ]
        if (hasSkill(general, 'zhonghui_zu_baozu')) {
            options.push({ action: 'lose_baozu', label: '失去技能“保族”' })
        }
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: indexOfGeneral(state, general),
            context: {
                skillId: 'zhonghui_zu_yuzhi',
                skillName: '迂志',
                mandatory: true,
                description: `本轮使用${used}张牌${prev >= 0 ? `、上一轮摸${prev}张` : ''}，均小于 X=${x}：选择一项`,
                options,
            },
        })
        addLog(state, `【${getGeneralName(general)}】【迂志】本轮使用${used}张牌${prev >= 0 ? `、上一轮摸${prev}张` : ''}（X=${x}），须选择一项`)
    }
}


// ── 诫厉（族钟繇）──────────────────────────────────────────────

/** 本回合使用过的牌中“牌名字数的最大值”（诫厉的 Y） */
function jieliMaxNameLengthOf(general: GeneralInstance): number {
    let y = 0
    for (const name of general.usedCardNamesThisTurn ?? []) {
        y = Math.max(y, cardNameLengthOf(name))
    }
    return y
}


/** 诫厉：结束阶段，观看一名角色牌名字数最大的手牌，并可用其中任意张交换牌堆顶的等量牌 */
export function triggerJieliEnd(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, 'zhongyao_zu_jieli')) return
    const y = jieliMaxNameLengthOf(general)
    if (y <= 0) return
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && g.hand.length > 0)
        .map(({ i }) => i)
    if (candidates.length === 0) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'zhongyao_zu_jieli',
            skillName: '诫厉',
            description: `观看一名角色的手牌中牌名字数最大的牌，然后可用其中任意张交换牌堆顶的${y}张牌中的等量张（Y=${y}）`,
            zhongyao_zu_jieli_maxNameLength: y,
            zhongyao_zu_jieli_candidateIndices: candidates,
            endPhaseSkill: true,
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【诫厉】（Y=${y}）`)
}


/** 相邻的存活角色下标（环形座位，跳过已阵亡者） */
function adjacentAliveIndices(state: GameState, idx: number): number[] {
    const n = state.generals.length
    const out: number[] = []
    for (const step of [-1, 1]) {
        for (let d = 1; d < n; d++) {
            const j = ((idx + step * d) % n + n) % n
            if (j === idx) break
            if (state.generals[j]?.alive) {
                out.push(j)
                break
            }
        }
    }
    return [...new Set(out)]
}


/** 见机：视为使用的【杀】的可选目标（其他存活且在攻击范围内） */
export function jianjiSlashTargets(state: GameState, owner: GeneralInstance): number[] {
    const selfIdx = indexOfGeneral(state, owner)
    return state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => i !== selfIdx && g.alive
            && getAttackRange(owner, g, state.generals).inRange)
        .map(({ i }) => i)
}


/** 见机（族王广）：回合结束时，按回合角色的相邻角色本回合行为触发 */
export function triggerJianjiTurnEnd(state: GameState, turnGeneral: GeneralInstance): void {
    const endingIdx = indexOfGeneral(state, turnGeneral)
    if (endingIdx < 0) return
    const neighbors = adjacentAliveIndices(state, endingIdx)
    if (neighbors.length === 0) return
    for (const owner of state.generals) {
        if (!owner.alive || !hasSkill(owner, 'wangguang_zu_jianji')) continue
        if (isLimitedSkillSpent(owner, 'wangguang_zu_jianji')) continue
        // 两项条件互相独立，也可以只执行其中一项
        const drawable = neighbors.some(i => state.generals[i]?.usedCardTurnSerial !== state.turnSerial)
        // 「视为使用一张【杀】」必须落在合法目标上：没有可选目标时不给这个选项，
        // 否则玩家选完才发现距离不合法，效果作废而限定技已被消耗。
        const slashable = neighbors.some(i => state.generals[i]?.targetedBySlashDuelTurn !== state.turnSerial)
            && jianjiSlashTargets(state, owner).length > 0
        if (!drawable && !slashable) continue
        const options = [
            ...(drawable ? [{ action: 'draw', label: `与【${getGeneralName(turnGeneral)}】各摸一张牌` }] : []),
            ...(slashable ? [{ action: 'slash', label: '视为使用一张【杀】' }] : []),
            ...(drawable && slashable ? [{ action: 'both', label: '两项都执行' }] : []),
        ]
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: indexOfGeneral(state, owner),
            context: {
                skillId: 'wangguang_zu_jianji',
                skillName: '见机',
                description: '相邻角色本回合未使用过牌，可与其各摸一张牌；未成为过【杀】或【决斗】的目标，可视为使用一张【杀】（目标任意）',
                options,
                wangguang_zu_jianji_turnIndex: endingIdx,
            },
        })
        addLog(state, `【${getGeneralName(owner)}】可发动【见机】`)
    }
}


const YIDIAN_TRICK_NAMES: string[] = [
    TrickCardName.DISMANTLE, TrickCardName.STEAL, TrickCardName.DUEL,
    TrickCardName.FIRE_ATTACK, TrickCardName.IRON_CHAIN,
]


/**
 * 佚典（孙邵）：使用基本牌/普通锦囊指定目标后，弃牌堆没有同名牌时可额外选择一个目标。
 * 额外目标与【杀】【铁索连环】一同结算；单目标锦囊沿用巧说的“结算后再结算一次”。
 */
export function maybeYidianDefer(
    state: GameState,
    caster: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
    extra?: Record<string, unknown>,
): boolean {
    if (!hasSkill(caster, 'sunshao_yidian')) return false
    if (card.virtual || targets.length !== 1) return false
    const slashLike = isSlashLikeCard(card)
    const trickName = card.trickType === TrickType.INSTANT ? String(card.name) : undefined
    if (!slashLike && !(trickName && YIDIAN_TRICK_NAMES.includes(trickName))) return false
    if (getDiscardPileCards(state).some(c => c.name === card.name)) return false
    const casterIdx = state.generals.indexOf(caster)
    const isBlack = card.suit === CardSuit.SPADE || card.suit === CardSuit.CLUB
    const candidates = state.generals
        .map((g, idx) => ({ g, idx }))
        .filter(({ g, idx }) => {
            if (!g.alive || idx === casterIdx || targets.includes(g)) return false
            if (slashLike) {
                if (kongchengBlocksTarget(g)) return false
                // 【杀】的目标数上限没把【佚典】算在内，额外目标根本加不进去。
                // 给出这种选项会让恢复用牌被校验拒掉、牌留在手里被反复重试。
                if (slashMaxTargets(state, caster, card) < 2) return false
                const noRange = hasSkill(caster, 'guanyu_jie_wusheng')
                    || caster.infiniteRangePhase || card.noRange === true
                if (!noRange && !getAttackRange(caster, g, state.generals).inRange) return false
                return true
            }
            if (isBlack && hasWeimu(g)) return false
            if (trickName === TrickCardName.DUEL) {
                return !(kongchengBlocksTarget(g))
            }
            if (trickName === TrickCardName.FIRE_ATTACK) return g.hand.length > 0
            if (trickName === TrickCardName.STEAL) {
                if (g === caster) return false
                const free = hasSkill(caster, 'huangyueying_qicai') || limuNoLimit(state, caster, [g])
                return free || getAttackRange(caster, g, state.generals).distance <= 1
            }
            return true
        })
        .map(({ idx }) => idx)
    if (candidates.length === 0) return false
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: casterIdx,
        context: {
            skillId: 'sunshao_yidian', skillName: '佚典',
            description: '弃牌堆中没有同名牌：额外选择一个目标',
            candidateIndices: candidates,
            sunshao_yidian_cardId: card.id,
            sunshao_yidian_cardName: card.name,
            sunshao_yidian_baseTargets: targets.map(t => state.generals.indexOf(t)),
            sunshao_yidian_extra: { ...(extra ?? {}) },
        },
    })
    addLog(state, `【${getGeneralName(caster)}】可发动【佚典】`)
    return true
}


/** 【连环】可额外增加目标的单体锦囊 */
const LIANHUAN_EXTRA_TRICK_NAMES: string[] = [
    TrickCardName.DUEL, TrickCardName.FIRE_ATTACK,
    TrickCardName.DISMANTLE, TrickCardName.STEAL,
]


/**
 * 连环（界庞统）：每回合限一次，一名角色首次对连环状态的目标使用牌时，
 * 为此牌增加任意名处于连环状态的目标。
 *
 * 【杀】把额外目标并进同一次结算（目标上限与距离由 lianhuanExtraTargets 豁免），
 * 单体锦囊在主目标结算后逐个补结算同一张牌。
 */
export function maybePangtongLianhuanDefer(
    state: GameState,
    caster: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
    extra?: Record<string, unknown>,
): boolean {
    if (extra?.__lianhuanResume) return false
    if (card.virtual || targets.length === 0 || !targets.some(t => t.chained)) return false
    const owner = state.generals.find(g => g.alive && hasSkill(g, 'pangtong_jie_lianhuan')
        && (state.turnSerial === undefined || g.lianhuanTurn !== state.turnSerial))
    if (!owner) return false
    const slashLike = isSlashLikeCard(card)
    const trickName = card.trickType === TrickType.INSTANT ? String(card.name) : undefined
    if (!slashLike && !(trickName && LIANHUAN_EXTRA_TRICK_NAMES.includes(trickName))) return false
    const isBlack = card.suit === CardSuit.SPADE || card.suit === CardSuit.CLUB
    const casterIdx = state.generals.indexOf(caster)
    const candidates = state.generals
        .map((g, idx) => ({ g, idx }))
        .filter(({ g, idx }) => {
            if (!g.alive || !g.chained || targets.includes(g)) return false
            // 白名单只含【杀】与单体伤害锦囊，均不能以自己为目标
            if (idx === casterIdx) return false
            if (g.jianEImmuneThisTurn === true) return false
            if (slashLike) {
                return !(kongchengBlocksTarget(g))
            }
            if (isBlack && hasWeimu(g)) return false
            if (trickName === TrickCardName.DUEL) {
                return !(kongchengBlocksTarget(g))
            }
            if (trickName === TrickCardName.FIRE_ATTACK) return g.hand.length > 0
            if (trickName === TrickCardName.DISMANTLE) return hasCardInArea(g)
            if (trickName === TrickCardName.STEAL) {
                const free = hasSkill(caster, 'huangyueying_qicai') || limuNoLimit(state, caster, [g])
                return free || getAttackRange(caster, g, state.generals).distance <= 1
            }
            return true
        })
        .map(({ idx }) => idx)
    if (candidates.length === 0) return false
    owner.lianhuanTurn = state.turnSerial
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(owner),
        context: {
            skillId: 'pangtong_jie_lianhuan', skillName: '连环',
            description: `为${cardFullName(card)}增加任意名连环状态的角色为目标`,
            pangtong_jie_lianhuan_cardId: card.id,
            pangtong_jie_lianhuan_casterIndex: casterIdx,
            pangtong_jie_lianhuan_baseTargets: targets.map(t => state.generals.indexOf(t)),
            candidateIndices: candidates,
            pangtong_jie_lianhuan_extra: { ...(extra ?? {}) },
        },
    })
    addLog(state, `【${getGeneralName(owner)}】可发动【连环】为此牌增加连环状态的目标`)
    return true
}


/**
 * 营图：距离 1 的其他角色于摸牌阶段外获得牌后，陈珪可获得其一张牌，
 * 再交给其另一侧相邻角色一张牌（装备牌由接收者使用）。
 */
export function maybeYingtuTrigger(state: GameState, gainer: GeneralInstance): void {
    if (state.turnPhase === TurnPhase.DRAW) return
    const gainerIdx = indexOfGeneral(state, gainer)
    for (const [idx, chen] of state.generals.entries()) {
        if (!chen.alive || chen === gainer) continue
        if (!hasSkill(chen, 'chengui_yingtu')) continue
        if (chen.yingtuTurn === state.turnSerial) continue
        const neighbors = adjacentAliveIndices(state, idx)
        if (!neighbors.includes(gainerIdx)) continue
        if (!yingtuHasAnyCard(gainer)) continue
        const recipientIdx = neighbors.find(i => i !== gainerIdx) ?? gainerIdx
        chen.yingtuTurn = state.turnSerial
        const recipient = state.generals[recipientIdx]
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: idx,
            context: {
                skillId: 'chengui_yingtu', skillName: '营图',
                description: `【${getGeneralName(gainer)}】获得了牌：获得其一张牌，然后交给【${getGeneralName(recipient)}】一张牌`,
                chengui_yingtu_gainerIndex: gainerIdx,
                chengui_yingtu_recipientIndex: recipientIdx,
            },
        })
        addLog(state, `【${getGeneralName(chen)}】可发动【营图】`)
        return
    }
}


// ─────────────────────────────────────────────────────────────
// 离叛（SP许攸）
// ─────────────────────────────────────────────────────────────

/**
 * 离叛：回合结束时，可变更势力、摸 X 张牌并执行额外出牌阶段。
 * 返回 true 表示已压入询问（finishTurn 应立即返回等待）。
 */
export function triggerLipanTurnEnd(state: GameState, general: GeneralInstance): boolean {
    if (!general.alive || !hasSkill(general, 'xuyou_sp_lipan')) return false
    if (general.lipanUsedTurn === state.turnSerial) return false
    const current = kingdomOf(general)
    const options = (['wei', 'shu', 'wu', 'qun'] as const)
        .filter(k => k !== current)
        .map(k => ({ action: k, label: `变更为${KINGDOM_NAMES[k]}势力` }))
    if (options.length === 0) return false
    general.lipanUsedTurn = state.turnSerial
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'xuyou_sp_lipan', skillName: '离叛',
            description: '变更势力，然后摸 X 张牌并执行一个额外的出牌阶段',
            options: [...options, { action: 'decline', label: '不发动' }],
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【离叛】`)
    return true
}


// ── 雄进 ────────────────────────────────────────────────────

/**
 * 出牌阶段开始时询问雄进：自己回合发动①（摸牌后弃非基本牌），
 * 其他角色回合由星董卓决定是否发动②（令其摸牌后弃基本牌）。
 */
export function maybeXiongjinActionStart(state: GameState, general: GeneralInstance): void {
    const dong = state.generals.find(g => g.alive && hasSkill(g, 'dongzhuo_xing_xiongjin'))
    if (!dong) return
    const round = currentRound(state)
    const x = xiongjinLostHp(dong)
    if (general === dong) {
        if (dong.xiongjinSelfRound === round) return
        dong.xiongjinSelfRound = round
        askSkill(state, dong, 'dongzhuo_xing_xiongjin_self', '雄进',
            `摸${x}张牌；本回合的弃牌阶段开始时，弃置所有非基本牌`,
            { xiongjinDiscardKind: 'nonbasic' }, false)
        return
    }
    if (dong.xiongjinOtherRound === round) return
    if (!general.alive) return
    dong.xiongjinOtherRound = round
    askSkill(state, dong, 'dongzhuo_xing_xiongjin_other', '雄进',
        `令【${getGeneralName(general)}】摸${x}张牌；本回合的弃牌阶段开始时，其弃置所有基本牌`,
        { dongzhuo_xing_xiongjin_drawTargetIndex: indexOfGeneral(state, general) }, false)
}


/** 弃牌阶段开始时执行雄进的强制弃牌 */
export function maybeXiongjinDiscardPhase(state: GameState, general: GeneralInstance): boolean {
    if (general.xiongjinDiscardTurn !== state.turnSerial || !general.xiongjinDiscardKind) return false
    const kind = general.xiongjinDiscardKind
    general.xiongjinDiscardTurn = undefined
    general.xiongjinDiscardKind = undefined
    const cards = general.hand.filter(c => kind === 'basic'
        ? c.category === CardCategory.BASIC
        : c.category !== CardCategory.BASIC)
    if (cards.length === 0) return false
    const names: string[] = []
    for (const card of cards) {
        const removed = removeCardFromHandOrEquip(state, general, card.id)
        if (!('error' in removed)) names.push(cardFullName(removed))
    }
    if (names.length > 0) {
        addLog(state, `【${getGeneralName(general)}】【雄进】弃置所有${kind === 'basic' ? '基本' : '非基本'}牌：${names.join('、')}`)
    }
    return names.length > 0
}


/** 金烬归还：受伤回合结束时，令一名角色获得移出牌与本技能 */
export function maybeJinjinReturn(state: GameState): void {
    for (const owner of state.generals) {
        if (!owner.alive || owner.jinjinReturnArmed !== state.turnSerial) continue
        owner.jinjinReturnArmed = undefined
        const cards = owner.jinjinCards ?? []
        if (cards.length === 0) continue
        if (state.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'xizhicai_mou_jinjin_return'
            && p.targetGeneralIndex === indexOfGeneral(state, owner))) continue
        const candidates = state.generals.map((g, idx) => ({ g, idx }))
            .filter(({ g }) => g.alive).map(({ idx }) => idx)
        if (candidates.length === 0) continue
        askChooseTarget(state, owner, 'xizhicai_mou_jinjin_return', '金烬',
            '令一名角色获得移出的牌和【金烬】', candidates,
            { jinjinOwnerIndex: indexOfGeneral(state, owner) })
    }
}


/** 结束阶段：本回合未造成伤害的角色可被周不疑声明牌名 */
export function maybeShijiEnd(state: GameState, ending: GeneralInstance): void {
    if (!ending.alive) return
    if ((ending.damageDealtThisTurn ?? 0) > 0) return
    if (ending.hand.length === 0 && equipCountOf(ending) === 0) return
    const endingIdx = indexOfGeneral(state, ending)
    const round = currentRound(state)
    for (const owner of state.generals) {
        if (!owner.alive || !hasSkill(owner, 'zhoubuyi_shiji')) continue
        if (owner.shijiTurn === state.turnSerial) continue
        if (owner.shijiRound !== round) {
            owner.shijiRound = round
            owner.shijiNames = []
        }
        const used = owner.shijiNames ?? []
        const usable = SHIJI_TRICK_NAMES
            .filter(n => !used.includes(n) && virtualTrickUsable(state, ending, n, true))
        if (usable.length === 0) continue
        owner.shijiTurn = state.turnSerial
        const ownerIdx = indexOfGeneral(state, owner)
        const options: { action: string; label: string }[] = usable.map(n => ({ action: n, label: `【${n}】` }))
        options.push({ action: 'decline', label: '不发动' })
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: ownerIdx,
            context: {
                skillId: 'zhoubuyi_shiji', skillName: '十计',
                description: `令【${getGeneralName(ending)}】将一张牌当声明的普通锦囊使用（其不能指定自己为目标）`,
                options,
                zhoubuyi_shiji_endingIndex: endingIdx,
            },
        })
        addLog(state, `【${getGeneralName(owner)}】可发动【十计】`)
    }
}


// ── 四论 ────────────────────────────────────────────────────

/** 准备阶段：询问四论（每次准备阶段一次） */
export function maybeSilunPrep(state: GameState, general: GeneralInstance): boolean {
    if (!general.alive || !hasSkill(general, 'zhoubuyi_silun')) return false
    if (general.silunPrepTurn === state.turnSerial) return false
    general.silunPrepTurn = state.turnSerial
    askSkill(state, general, 'zhoubuyi_silun', '四论',
        '摸四张牌，然后依次将四张牌置于场上、牌堆顶或牌堆底', { zhoubuyi_silun_prep: true })
    return true
}


/** 同协（赵俨）：出牌阶段开始时，令自己与至多两名其他角色获得“协”标记 */
export function maybeTongxie(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, 'zhaoyan_tongxie')) return
    const selfIdx = indexOfGeneral(state, general)
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== selfIdx)
        .map(({ i }) => i)
    if (candidates.length === 0) return
    askSkill(state, general, 'zhaoyan_tongxie', '同协',
        '令你与至多两名其他角色获得“协”标记，直到你的下回合开始；然后其中手牌唯一最少的角色摸一张牌',
        {candidateIndices: candidates })
}


// ── 贤膺（秦朗） ─────────────────────────────────────────────

/** 准备阶段：询问贤膺 */
export function maybeXianyingPrep(state: GameState, general: GeneralInstance): boolean {
    if (!general.alive || !hasSkill(general, 'qinlang_xianying')) return false
    if (general.xianyingPromptTurn === state.turnSerial) return false
    if (state.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'qinlang_xianying'
        && p.targetGeneralIndex === indexOfGeneral(state, general))) return false
    general.xianyingPromptTurn = state.turnSerial
    askSkill(state, general, 'qinlang_xianying', '贤膺',
        '摸两张牌，然后弃置任意张牌（本轮不能弃置与此前相同数量的牌）')
    return true
}
