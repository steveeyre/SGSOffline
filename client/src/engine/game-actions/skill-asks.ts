import { enterDiscardPile } from './card-loss-hooks'
/**
 * 技能询问：确认、选择、取牌与收尾提示。
 * 依赖下层模块，不反向引用 index.ts。
 */

import { GameState, GeneralInstance, Card, TurnPhase, ResponseType, PendingResponse, BasicCardName, TrickCardName, TrickType, EquipSlot, CardSuit, IntentRespond, CardCategory, EquipmentCardName, SkillType } from 'sgsoffline-shared'
import { addLog, getActiveGeneral, getAttackRange, getHandLimit, isSlashLikeCard } from '../game-state'
import { drawCards } from '../deck'
import { cardDisplayName, cardFullName, isSlashName, suitSymbol } from '../card-utils'
import '../card-name-length'
import { getGeneralById, getGeneralName, getSkillDefById } from '../generals'
import '../position-score'
import '../ai-memory'
import '../public-events'
import { randomInt } from '../rng'
import '../skill-limit'
import { noteDeckDraws } from '../combat-stats'
import '../general-metrics'
import { ResponseHandler, registerSkillResponse } from '../skill-registry'
import { pushPickOwnCardAsk, takePickedCardIds } from './pick-card-ask'
import '../skill-state'
import { pendingCtx } from '../pending-context'
import '../legal-actions'
import { pindianStart } from './pindian'
import '../transient-marks'
import type { DamageOpts } from '../damage-opts'
import '../negate'
import '../rule-hooks'
import { continueFromPrepPhase, finishTurn, beginActionPhase, finishJudgePhaseAndContinue, enterDiscardPhaseOrSkip, enterDiscardPhase } from '../turn-manager'
import { effectiveArmorOf, noteTongshangArmorEffect } from './tongshang-utils'
import { discardCardsOf, cardKeepValue, checkTuntian, clearCentralMark, clearEquipSlot, currentPhaseKey, detachCardFromHandOrEquip, aliveGeneralIndices, findCardInHandOrEquip, hasCardInArea, hasSkill, indexOfGeneral, isHongyanHeart, isWithinDistanceOne, lowValueCard, recoverHp, seatOrderFrom, triggerLianying, triggerXiaoji, tryResetChain, pushReplacedEquip, virtualCardRegistry, limuNoLimit, wenkanNoLimit, wineUsableThisTurn, markWineUsed } from './base'
import { askChooseTarget, dealDamage, drawForGeneral, loseHp, pingjianSkillPool, pushTongxieDamageAsk, removeCardFromHandOrEquip, triggerNishou, TongxieDamageQueue } from './damage'
import { triggerDamagePassiveSkills } from './damage'
import './damage'
import { clearDyingRescuePrompts } from './dying'
import './expansion-cards'
import './duel-response'
import { performSkillJudge } from './judge'
import './dodge-response'
import './auto-execute'
import './card-use'
import './skill-packs-load'
import { runDrawPhase } from '../turn-phase-flow'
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
import { askPickCard, categoryNameOf, drawCardsForGeneral } from './responses/shared'
import './shefu'
import './responses/slash'
import './responses/support'
import './respond-simple'
import './respond-confirm'
// 爬塔模式专属锦囊的响应处理器：注册表是模块级副作用，import 即生效
import './respond-batch'
import {
    advanceTurnGuarded, baoxiTargetCandidates, isZhichiImmune, triggerLiangyin,
    turnDiscardSuitCount,
} from './skill-core'
import {
    dispatchCardUse, gainRandomCardFrom, getDirectionalTargets, handleBasicCard, handleEquipCard,
    handleTrickCard, isCardUsableAsAttack, markBasicUsed, slashDamageOpts,
    slashQuotaThisTurn, triggerCongshi, triggerJianjiang, useVirtualSlash,
    virtualSlashTargetIndices,
} from './card-play'
import {
    runManwangItem,
} from './skill-use'
import {
    AOE_VIRTUAL_TRICKS, VIRTUAL_TRICK_NAMES, calcKillDamage, executeVirtualTrick,
    flipGeneral, handAndEquipOf, handleRespond, markYilieUsed,
    pushTianxiangChoose, resolveSkillOption, resumeAfterJieXuanhuo, sameCardColor,
    settleXuanzhu, xiaofanCategoryCount, yilieNameFree,
} from './respond'
import { kongchengBlocksTarget } from '../target-predicates'


/** SKILL_ACTIVATE_CONFIRM 的响应结算，从 handleRespondImpl 的 switch 中提取 */
/** lusu_jie_haoshi_guard 的发动确认结算（自 handleSkillActivateConfirm 前置链提取） */
export function confirmLusuJieHaoshiGuard(
    state: GameState,
    targetGeneral: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    const ctx = pendingCtx(pending)
    const action = data.action
    state.pendingResponseQueue.shift()
    if (action === 'confirm') {
        const hgOwner = state.generals[ctx.lusu_jie_haoshi_guardOwnerIndex as number]
        if (hgOwner?.alive && targetGeneral.hand.length > 0) {
            const hgGift = [...targetGeneral.hand].sort((a, b) => a.value - b.value)[0]
            targetGeneral.hand.splice(targetGeneral.hand.indexOf(hgGift), 1)
            hgOwner.hand.push(hgGift)
            addLog(state, `【${getGeneralName(targetGeneral)}】因【好施】交给【${getGeneralName(hgOwner)}】${cardFullName(hgGift)}`)
        }
    }
    return
}


/** liyan_duliang_choice 的发动确认结算（自 handleSkillActivateConfirm 前置链提取） */
export function confirmLiyanDuliangChoice(
    state: GameState,
    targetGeneral: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    const ctx = pendingCtx(pending)
    const action = data.action
    state.pendingResponseQueue.shift()
    const dlOther = state.generals[ctx.liyan_duliang_targetIndex as number]
    if (!dlOther?.alive) return
    if (action === 'draw') {
        dlOther.duliangDrawBonusCount = 2
        addLog(state, `【${getGeneralName(targetGeneral)}】【督粮】：【${getGeneralName(dlOther)}】下个回合摸牌阶段多摸两张牌`)
        return
    }
    const dlPeeked = state.deck.splice(0, Math.min(3, state.deck.length))
    const dlBasicsAll = dlPeeked.filter(c => c.category === CardCategory.BASIC)
    // “至多三张基本牌”由发动者选择，未指定时按全部给处理
    const dlPickIds = (data.cardIds as string[] | undefined) ?? []
    const dlBasics = dlPickIds.length > 0
        ? dlBasicsAll.filter(c => dlPickIds.includes(c.id)).slice(0, 3)
        : dlBasicsAll
    for (const c of dlBasics) dlOther.hand.push(c)
    for (const c of dlPeeked) if (!dlBasics.includes(c)) state.deck.unshift(c)
    // 使命成功判定：因“督粮”使其他角色获得的牌累计不少于三张
    targetGeneral.duliangGivenCards = (targetGeneral.duliangGivenCards ?? 0) + dlBasics.length
    addLog(state, `【${getGeneralName(targetGeneral)}】【督粮】观看牌堆顶${dlPeeked.length}张牌，将其中${dlBasics.length}张基本牌交给【${getGeneralName(dlOther)}】`)
    maybeLiyanDuliangSuccess(state, targetGeneral)
    return
}


/** 督粮（李严）：使命成功——因“督粮”使其他角色获得的牌不少于三张，获得【☆辅汉】 */
function maybeLiyanDuliangSuccess(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, 'liyan_duliang')) return
    if (general.duliangMission) return
    if ((general.duliangGivenCards ?? 0) < 3) return
    general.duliangMission = 'success'
    general.acquiredSkills = [...new Set([...(general.acquiredSkills ?? []), 'liyan_fuhan'])]
    addLog(state, `【${getGeneralName(general)}】【督粮】使命成功，获得技能【☆辅汉】`)
}


/** 辅汉的可选技能池：排除限定技 / 觉醒技 / 主公技（与相谶同口径） */
export function fuhanSkillIdsOf(generalId: string): string[] {
    const def = getGeneralById(generalId)
    if (!def) return []
    return [...def.skills, ...(def.grantedSkills ?? [])]
        .filter(s => s.type !== SkillType.LIMITED && s.type !== SkillType.AWAKENED && !s.commanderOnly)
        .map(s => s.id)
}


/** 辅汉的武将牌选项文案：势力 + 武将名 + 可选技能名 */
function fuhanGeneralLabel(generalId: string): string {
    const def = getGeneralById(generalId)
    if (!def) return generalId
    const names = fuhanSkillIdsOf(generalId)
        .map(id => getSkillDefById(id)?.name ?? id)
        .join('、')
    return `${def.name}：${names}`
}


/** ☆辅汉：确认发动 → 选第一张武将牌 */
export function confirmLiyanFuhan(
    state: GameState, general: GeneralInstance, pending: PendingResponse, data: IntentRespond,
): { error: string } | void {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    if (data.action !== 'confirm') {
        continueFromPrepPhase(state)
        return
    }
    general.usedLimitedSkills.push('liyan_fuhan')
    const pool = (ctx.liyan_fuhan_pool as string[] | undefined) ?? []
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'liyan_fuhan_pick', skillName: '☆辅汉',
            description: '选择第一张蜀势力武将牌',
            prepSkill: true,
            options: pool.map(id => ({ action: id, label: fuhanGeneralLabel(id) })),
            liyan_fuhan_pool: pool, liyan_fuhan_picked: [],
        },
    })
}


/** ☆辅汉：选两张武将牌，然后依次从这两张牌上各选一个技能 */
export function confirmLiyanFuhanPick(
    state: GameState, general: GeneralInstance, pending: PendingResponse, data: IntentRespond,
): { error: string } | void {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const pool = (ctx.liyan_fuhan_pool as string[] | undefined) ?? []
    const picked = [...((ctx.liyan_fuhan_picked as string[] | undefined) ?? [])]
    const gid = String(data.action ?? '')
    if (!pool.includes(gid) || picked.includes(gid)) return
    picked.push(gid)
    if (picked.length < 2) {
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: indexOfGeneral(state, general),
            context: {
                skillId: 'liyan_fuhan_pick', skillName: '☆辅汉',
                description: '选择第二张蜀势力武将牌',
                prepSkill: true,
                options: pool.filter(id => !picked.includes(id))
                    .map(id => ({ action: id, label: fuhanGeneralLabel(id) })),
                liyan_fuhan_pool: pool, liyan_fuhan_picked: picked,
            },
        })
        return
    }
    const first = picked[0]
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'liyan_fuhan_gain', skillName: '☆辅汉',
            description: `从【${getGeneralById(first)?.name ?? first}】选择一个技能获得`,
            prepSkill: true,
            options: fuhanSkillIdsOf(first).map(id => ({
                action: id, label: `获得【${getSkillDefById(id)?.name ?? id}】`,
            })),
            liyan_fuhan_picked: picked, liyan_fuhan_gain_skillFrom: first, liyan_fuhan_gain_skillPicked: [],
        },
    })
}


/** ☆辅汉：逐张选技能，选完结算：获得技能并回复体力至上限 */
export function confirmLiyanFuhanSkill(
    state: GameState, general: GeneralInstance, pending: PendingResponse, data: IntentRespond,
): { error: string } | void {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const picked = (ctx.liyan_fuhan_picked as string[] | undefined) ?? []
    const chosen = [...((ctx.liyan_fuhan_gain_skillPicked as string[] | undefined) ?? [])]
    const from = ctx.liyan_fuhan_gain_skillFrom as string
    const skillId = String(data.action ?? '')
    if (!fuhanSkillIdsOf(from).includes(skillId)) return
    chosen.push(skillId)
    if (chosen.length < picked.length) {
        const next = picked[chosen.length]
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: indexOfGeneral(state, general),
            context: {
                skillId: 'liyan_fuhan_gain', skillName: '☆辅汉',
                description: `从【${getGeneralById(next)?.name ?? next}】选择一个技能获得`,
                prepSkill: true,
                options: fuhanSkillIdsOf(next).map(id => ({
                    action: id, label: `获得【${getSkillDefById(id)?.name ?? id}】`,
                })),
                liyan_fuhan_picked: picked, liyan_fuhan_gain_skillFrom: next, liyan_fuhan_gain_skillPicked: chosen,
            },
        })
        return
    }
    general.acquiredSkills = [...new Set([...(general.acquiredSkills ?? []), ...chosen])]
    general.hp = general.maxHp
    const names = chosen.map(id => `【${getSkillDefById(id)?.name ?? id}】`).join('')
    addLog(state, `【${getGeneralName(general)}】【☆辅汉】获得技能${names}，体力回复至上限`)
    continueFromPrepPhase(state)
}


/** ☆庸肆②：弃牌阶段开始时弃置X张牌，结算后回到弃牌阶段 */
export function confirmLiyanYongsiDiscard(
    state: GameState, general: GeneralInstance, pending: PendingResponse, data: IntentRespond,
): { error: string } | void {
    state.pendingResponseQueue.shift()
    const ctx = pendingCtx(pending)
    const need = Math.max(0, (ctx.count as number | undefined) ?? 0)
    const ids = [...new Set((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : []))]
    const picked = ids
        .map(id => general.hand.find(c => c.id === id))
        .filter((c): c is Card => !!c)
    // 锁定技不能不弃：选不够时按保留价值从低到高补齐
    for (const c of [...general.hand].sort((a, b) => cardKeepValue(a) - cardKeepValue(b))) {
        if (picked.length >= need) break
        if (!picked.includes(c)) picked.push(c)
    }
    const cards: Card[] = []
    for (const c of picked.slice(0, need)) {
        const idx = general.hand.indexOf(c)
        if (idx >= 0) cards.push(general.hand.splice(idx, 1)[0])
    }
    discardCardsOf(state, general, cards)
    addLog(state, `【${getGeneralName(general)}】【☆庸肆】弃置${cards.length}张牌`)
    if (!general.alive) return
    enterDiscardPhase(state, general)
    if (state.pendingResponseQueue.length === 0 && general.hand.length <= getHandLimit(general, state.generals)) {
        finishTurn(state)
    }
}


/** 输粮①：令摸牌者改为获得“粮”，随后回到摸牌阶段（跳过摸牌） */
export function confirmLifengShuliangDraw(
    state: GameState, general: GeneralInstance, pending: PendingResponse, data: IntentRespond,
): { error: string } | void {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const target = state.generals[(ctx.lifeng_shuliang_drawTarget as number) ?? -1]
    if (data.action !== 'confirm' || !target?.alive) return
    const liang = general.liangCards ?? []
    const gain = Math.min(general.hp, 5, liang.length)
    if (gain <= 0) return
    const gained = liang.splice(0, gain)
    general.liangCards = [...liang]
    target.hand.push(...gained)
    // 本次摸牌阶段改为获得“粮”：回到摸牌阶段后不再摸牌
    target.shuliangReplaced = true
    addLog(state, `【${getGeneralName(general)}】【输粮】移去${gained.length}张“粮”，【${getGeneralName(target)}】获得之`)
    runDrawPhase(state, target, !!ctx.skipAction, false)
}


/** feiyi_hezhong_mode 的发动确认结算（自 handleSkillActivateConfirm 前置链提取） */
export function confirmFeiyiHezhongMode(
    state: GameState,
    targetGeneral: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    const ctx = pendingCtx(pending)
    const action = data.action
    state.pendingResponseQueue.shift()
    const shownValue = (ctx.feiyi_hezhong_mode_shown as number) ?? 0
    if (action === 'greater' || action === 'less') {
        targetGeneral.hezhongValue = shownValue
        targetGeneral.hezhongMode = action
        targetGeneral.skillsUsedThisTurn.push(
            action === 'greater' ? 'feiyi_hezhong_greater' : 'feiyi_hezhong_less')
        addLog(state, `【${getGeneralName(targetGeneral)}】【和衷】：本回合下一张点数${action === 'greater' ? '大于' : '小于'}${shownValue}的普通锦囊额外结算一次`)
    }
    return
}


/** feiyi_hezhong 的发动确认结算（自 handleSkillActivateConfirm 前置链提取） */
export function confirmFeiyiHezhong(
    state: GameState,
    targetGeneral: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    const ctx = pendingCtx(pending)
    const action = data.action
    state.pendingResponseQueue.shift()
    if (action === 'confirm' && targetGeneral.hand.length === 1) {
        const feiyi_hezhong_mode_shown = targetGeneral.hand[0]
        addLog(state, `【${getGeneralName(targetGeneral)}】【和衷】展示${cardFullName(feiyi_hezhong_mode_shown)}`)
        const drawn = drawForGeneral(state, targetGeneral, 1)
        targetGeneral.hand.push(...drawn)
        addLog(state, `【${getGeneralName(targetGeneral)}】【和衷】摸了${drawn.length}张牌`)
        const hezhongOptions: { action: string; label: string }[] = []
        if (!targetGeneral.skillsUsedThisTurn.includes('feiyi_hezhong_greater')) {
            hezhongOptions.push({
                action: 'greater',
                label: `本回合下一张点数大于${feiyi_hezhong_mode_shown.value}的普通锦囊额外结算一次`,
            })
        }
        if (!targetGeneral.skillsUsedThisTurn.includes('feiyi_hezhong_less')) {
            hezhongOptions.push({
                action: 'less',
                label: `本回合下一张点数小于${feiyi_hezhong_mode_shown.value}的普通锦囊额外结算一次`,
            })
        }
        hezhongOptions.push({ action: 'skip', label: '不选择' })
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(targetGeneral),
            context: {
                skillId: 'feiyi_hezhong_mode', skillName: '和衷',
                description: '选择额外结算的方向',
                options: hezhongOptions,
                feiyi_hezhong_mode_shown: feiyi_hezhong_mode_shown.value,
            },
        })
    }
    return
}


/** caomao_qianlong 的发动确认结算（自 handleSkillActivateConfirm 前置链提取） */
export function confirmCaomaoQianlong(
    state: GameState,
    targetGeneral: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    const ctx = pendingCtx(pending)
    const action = data.action
    state.pendingResponseQueue.shift()
    if (action === 'confirm') {
        const caomao_qianlong_max = Math.max(0, (ctx.caomao_qianlong_max as number) ?? 0)
        const qianlongPeeked = state.deck.splice(0, Math.min(3, state.deck.length))
        if (qianlongPeeked.length === 0) return
        addLog(state, `【${getGeneralName(targetGeneral)}】发动【潜龙】，展示牌堆顶${qianlongPeeked.length}张牌`)
        // 文本要求玩家自己选择“获得其中任意张（至多X）”并以任意顺序置底：
        // 不能由引擎按价值代选，复用观星/罪论的两栏排列面板，左栏=获得、右栏=牌堆底顺序。
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_GUANXING_ARRANGE,
            targetGeneralIndex: state.generals.indexOf(targetGeneral),
            context: {
                skillId: 'caomao_qianlong',
                guanxingCards: qianlongPeeked,
                mode: 'qianlong',
                caomao_qianlong_max,
                guanxingTopLabel: `获得（至多${caomao_qianlong_max}张）`,
                guanxingBottomLabel: '置于牌堆底（可拖动排序）',
            },
        })
    }
    return
}


/** caomao_juetao 的发动确认结算（自 handleSkillActivateConfirm 前置链提取） */
export function confirmCaomaoJuetao(
    state: GameState,
    targetGeneral: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    const ctx = pendingCtx(pending)
    const action = data.action
    state.pendingResponseQueue.shift()
    const jtCandidates = (ctx.caomao_juetao_candidates as number[]) ?? []
    const jtPicked = data.targetIndex
    if (action === 'confirm' && jtCandidates.length > 0) {
        const jtTarget = typeof jtPicked === 'number' && jtCandidates.includes(jtPicked)
            ? jtPicked
            : [...jtCandidates].sort((a, b) => state.generals[b].hp - state.generals[a].hp)[0]
        startJuetao(state, targetGeneral, jtTarget)
    }
    return
}


/** pangtong_sp_guolun_swap 的发动确认结算（自 handleSkillActivateConfirm 前置链提取） */
export function confirmPangtongSpGuolunSwap(
    state: GameState,
    targetGeneral: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    const ctx = pendingCtx(pending)
    const action = data.action
    state.pendingResponseQueue.shift()
    const glTarget = state.generals[ctx.pangtong_sp_guolun_swap_glTargetIndex as number]
    const pangtong_sp_guolun_swap_glShownId = ctx.pangtong_sp_guolun_swap_glShownId as string
    if (!glTarget || !glTarget.alive) return
    const glShownIdx = glTarget.hand.findIndex(c => c.id === pangtong_sp_guolun_swap_glShownId)
    if (glShownIdx < 0) return
    if (action !== 'confirm') {
        addLog(state, `【${getGeneralName(targetGeneral)}】【过论】放弃交换`)
        return
    }
    const glShown = glTarget.hand[glShownIdx]
    const glWantId = data.cardId
        ?? (data.cardIds as string[] | undefined)?.[0]
    const glMine = (typeof glWantId === 'string'
        ? targetGeneral.hand.find(c => c.id === glWantId)
        : undefined)
        ?? [...targetGeneral.hand].sort((a, b) => cardKeepValue(a) - cardKeepValue(b))[0]
    if (!glMine) return
    targetGeneral.hand.splice(targetGeneral.hand.indexOf(glMine), 1)
    glTarget.hand.splice(glShownIdx, 1)
    targetGeneral.hand.push(glShown)
    glTarget.hand.push(glMine)
    addLog(state, `【${getGeneralName(targetGeneral)}】【过论】用${cardFullName(glMine)}交换【${getGeneralName(glTarget)}】的${cardFullName(glShown)}`)
    if (glMine.value < glShown.value) {
        const glBonus = drawForGeneral(state, targetGeneral, 1)
        targetGeneral.hand.push(...glBonus)
        addLog(state, `【${getGeneralName(targetGeneral)}】【过论】交换前点数较小，摸${glBonus.length}张牌`)
    } else if (glShown.value < glMine.value) {
        const glBonus = drawForGeneral(state, glTarget, 1)
        glTarget.hand.push(...glBonus)
        addLog(state, `【${getGeneralName(glTarget)}】【过论】交换前点数较小，摸${glBonus.length}张牌`)
    }
    return
}


/** caiwenji_jie_duanchang 的发动确认结算（自 handleSkillActivateConfirm 前置链提取） */
export function confirmCaiwenjiJieDuanchang(
    state: GameState,
    targetGeneral: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    const ctx = pendingCtx(pending)
    const action = data.action
    state.pendingResponseQueue.shift()
    const dcOptions = ((ctx.options as { action: string; label: string }[] | undefined) ?? [])
    const dcPick = dcOptions.some(o => o.action === action)
        ? action
        : dcOptions[dcOptions.length - 1]?.action
    if (dcPick) {
        targetGeneral.lostSkills = [...(targetGeneral.lostSkills ?? []), dcPick]
        const dcName = (getGeneralById(targetGeneral.generalId)?.skills ?? [])
            .find(s => s.id === dcPick)?.name ?? dcPick
        addLog(state, `【${getGeneralName(targetGeneral)}】【断肠】失去技能【${dcName}】`)
    }
    return
}


/** lvmeng_jie_botu 的发动确认结算（自 handleSkillActivateConfirm 前置链提取） */
export function confirmLvmengJieBotu(
    state: GameState,
    targetGeneral: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    const ctx = pendingCtx(pending)
    const action = data.action
    state.pendingResponseQueue.shift()
    if (action === 'confirm') {
        // 确认发动才记次数与本回合已用；点「不发动」不消耗本轮次数
        const round = state.roundSerial ?? 0
        const used = targetGeneral.botuRound === round ? (targetGeneral.botuUses ?? 0) : 0
        targetGeneral.botuRound = round
        targetGeneral.botuUses = used + 1
        if (!targetGeneral.skillsUsedThisTurn.includes('lvmeng_jie_botu')) {
            targetGeneral.skillsUsedThisTurn.push('lvmeng_jie_botu')
        }
        state.fangquanFor = state.generals.indexOf(targetGeneral)
        state.fangquanLabel = '博图'
        addLog(state, `【${getGeneralName(targetGeneral)}】发动【博图】，本回合结束后执行一个额外回合`)
    }
    advanceTurnGuarded(state)
    return
}


/** lukang_zhuwei_buff 的发动确认结算（自 handleSkillActivateConfirm 前置链提取） */
export function confirmLukangZhuweiBuff(
    state: GameState,
    targetGeneral: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    const ctx = pendingCtx(pending)
    const action = data.action
    state.pendingResponseQueue.shift()
    if (action === 'decline') return
    const zwActive = state.generals[state.activeGeneralIndex]
    if (!zwActive?.alive) return
    zwActive.extraSlashCount = (zwActive.extraSlashCount ?? 0) + 1
    zwActive.handLimitDelta = (zwActive.handLimitDelta ?? 0) + 1
    addLog(state, `【${getGeneralName(targetGeneral)}】【筑围】令【${getGeneralName(zwActive)}】本回合使用【杀】次数上限+1、手牌上限+1`)
    return
}


/** lukang_zhuwei 的发动确认结算（自 handleSkillActivateConfirm 前置链提取） */
export function confirmLukangZhuwei(
    state: GameState,
    targetGeneral: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    const ctx = pendingCtx(pending)
    const action = data.action
    state.pendingResponseQueue.shift()
    if (action === 'decline') return
    const zwId = ctx.lukang_zhuwei_cardId as string
    const zwIdx = state.discard.findIndex(c => c.id === zwId)
    if (zwIdx < 0) return
    const zwCard = state.discard.splice(zwIdx, 1)[0]
    targetGeneral.hand.push(zwCard)
    addLog(state, `【${getGeneralName(targetGeneral)}】【筑围】获得判定牌${cardFullName(zwCard)}`)
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(targetGeneral),
        context: {
            skillId: 'lukang_zhuwei_buff',
            skillName: '筑围',
            description: '令当前回合角色本回合使用【杀】的次数上限+1、手牌上限+1',
        },
    })
    return
}


/** lukang_keshou 的发动确认结算（自 handleSkillActivateConfirm 前置链提取） */
export function confirmLukangKeshou(
    state: GameState,
    targetGeneral: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    const ctx = pendingCtx(pending)
    const action = data.action
    state.pendingResponseQueue.shift()
    const side = ctx.lukang_keshou_side as 'atk' | 'def'
    const attacker = state.generals[ctx.lukang_keshou_attackerIndex as number]
    const damaged = state.generals[ctx.lukang_keshou_targetIndex as number]
    if (!attacker || !damaged) return
    let ok = false
    const keshouIds = ((data.cardIds as string[] | undefined) ?? [])
    if (action !== 'decline' && keshouIds.length === 2 && keshouIds[0] !== keshouIds[1]) {
        const c1 = targetGeneral.hand.find(c => c.id === keshouIds[0])
        const c2 = targetGeneral.hand.find(c => c.id === keshouIds[1])
        const isRed = (c: Card) => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND
        if (c1 && c2 && isRed(c1) === isRed(c2)) {
            for (const c of [c1, c2]) {
                const i = targetGeneral.hand.findIndex(x => x.id === c.id)
                if (i >= 0) enterDiscardPile(state, targetGeneral.hand.splice(i, 1)[0])
            }
            ok = true
        }
    }
    const baseAmount = ctx.lukang_keshou_amount as number
    const amount = baseAmount + (ok ? (side === 'atk' ? 1 : -1) : 0)
    if (ok) addLog(state, `【${getGeneralName(targetGeneral)}】【恪守】令此伤害${side === 'atk' ? '+1' : '-1'}`)
    if (!ok) {
        if (damaged.alive && baseAmount > 0) {
            dealDamage(state, attacker, damaged, baseAmount,
                ctx.lukang_keshou_cardId as string | undefined, ctx.lukang_keshou_opts)
        }
        return
    }
    performSkillJudge(state, targetGeneral, 'keshou', '恪守', {
        keshouResume: {
            attackerIndex: ctx.lukang_keshou_attackerIndex,
            targetIndex: ctx.lukang_keshou_targetIndex,
            amount,
            cardId: ctx.lukang_keshou_cardId,
            opts: ctx.lukang_keshou_opts,
        },
    })
    return
}


/** lvbu_jing_zhanshen 的发动确认结算（自 handleSkillActivateConfirm 前置链提取） */
export function confirmLvbuJingZhanshen(
    state: GameState,
    targetGeneral: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    const ctx = pendingCtx(pending)
    const action = data.action
    state.pendingResponseQueue.shift()
    const zsOptions = ((ctx.options as { action: string; label: string }[] | undefined) ?? [])
    if (action === 'decline' || !zsOptions.some(o => o.action === action)) return
    const pick = Number(action)
    if (![1, 2, 3, 4].includes(pick)) return
    if ((targetGeneral.zhanshenEffects ?? []).includes(pick)) return
    targetGeneral.zhanshenEffects = [...(targetGeneral.zhanshenEffects ?? []), pick]
    addLog(state, `【${getGeneralName(targetGeneral)}】发动【战神】，获得效果${pick}：${zsOptions.find(o => o.action === action)?.label ?? ''}`)
    return
}


/** caiwenji_jie_beige 的发动确认结算（自 handleSkillActivateConfirm 前置链提取） */
export function confirmCaiwenjiJieBeige(
    state: GameState,
    targetGeneral: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    const ctx = pendingCtx(pending)
    const action = data.action
    state.pendingResponseQueue.shift()
    if (action === "confirm") {
        const bgVictim = state.generals[ctx.caiwenji_jie_beige_victimIndex as number]
        if (bgVictim) performSkillJudge(state, bgVictim, 'beige', '悲歌', { ...ctx })
    } else {
        addLog(state, `【${getGeneralName(targetGeneral)}】放弃发动【悲歌】`)
    }
    return
}


/** dongcheng_chengzhao 的发动确认结算（自 handleSkillActivateConfirm 前置链提取） */
export function confirmDongchengChengzhao(
    state: GameState,
    targetGeneral: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    const ctx = pendingCtx(pending)
    const action = data.action
    state.pendingResponseQueue.shift()
    if (action === 'confirm') {
        const ccTarget = state.generals[ctx.dongcheng_chengzhao_targetIndex as number]
        if (ccTarget?.alive && ccTarget.hand.length > 0) {
            pindianStart(state, targetGeneral, ccTarget, 'dongcheng_chengzhao', '承诏')
        }
    }
    return
}


/** guanping_jie_longyin 的发动确认结算（自 handleSkillActivateConfirm 前置链提取） */
export function confirmGuanpingLongyin(
    state: GameState,
    targetGeneral: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    const ctx = pendingCtx(pending)
    const action = data.action
    state.pendingResponseQueue.shift()
    if (action !== 'confirm') return
    // 弃哪张由关平自己挑
    if (pushPickOwnCardAsk(state, targetGeneral, {
        skillId: 'guanping_jie_longyin_discard',
        skillName: '龙吟',
        description: '【龙吟】：选择一张牌弃置',
        extraContext: {
            guanping_jie_longyin_red: !!ctx.guanping_jie_longyin_red,
        },
    })) return
    // 没有牌可弃：这一项不结算
    return
}

// 龙吟的弃牌落地：减次数 → 红色杀摸牌
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'guanping_jie_longyin_discard', ((
    state: GameState,
    general: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
) => {
    const picked = takePickedCardIds(general, pending, data)
    if ('error' in picked) return picked
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const removed = removeCardFromHandOrEquip(state, general, picked.ids[0])
    if ('error' in removed) return removed
    state.attackUsedThisTurn = Math.max(0, state.attackUsedThisTurn - 1)
    addLog(state, `【${getGeneralName(general)}】【龙吟】弃置${cardFullName(removed)}，此【杀】不计入次数`)
    if (ctx.guanping_jie_longyin_red) {
        const lyDrawn = drawForGeneral(state, general, 1)
        general.hand.push(...lyDrawn)
        addLog(state, `【${getGeneralName(general)}】【龙吟】红色【杀】，摸${lyDrawn.length}张牌`)
    }
}) as ResponseHandler)


/** 诛害：由玩家选定“当【杀】/当【过河拆桥】”以及具体手牌后执行转化 */
export function resolveXushuZhuhaiChoice(
    state: GameState,
    general: GeneralInstance,
    targetIndex: number,
    choice: 'slash' | 'dismantle',
    cardId: string,
): { error: string } | void {
    const zhTarget = state.generals[targetIndex]
    if (!zhTarget?.alive) return { error: '目标已死亡' }
    const handIdx = general.hand.findIndex(c => c.id === cardId)
    if (handIdx < 0) return { error: '请选择一张手牌' }
    const zhCost = general.hand.splice(handIdx, 1)[0]
    if (choice === 'slash') {
        // 原文「对其使用」点名了目标：无距离限制且不计入次数
        const zhSlash: Card = {
            ...zhCost,
            name: BasicCardName.ATTACK,
            category: CardCategory.BASIC,
            trickType: undefined,
            noRange: true,
            noAttackLimit: true,
        } as Card
        addLog(state, `【${getGeneralName(general)}】【诛害】将${cardFullName(zhCost)}当【杀】对【${getGeneralName(zhTarget)}】使用`)
        return handleBasicCard(state, general, zhSlash, -1, [zhTarget])
    }
    addLog(state, `【${getGeneralName(general)}】【诛害】将${cardFullName(zhCost)}当【过河拆桥】对【${getGeneralName(zhTarget)}】使用`)
    const zhTrick: Card = {
        ...zhCost,
        name: TrickCardName.DISMANTLE,
        category: CardCategory.TRICK,
        trickType: 'instant' as any,
    }
    return handleTrickCard(state, general, zhTrick, -1, [zhTarget], { __fromDiscard: true })
}

/** xushu_zhuhai 的发动确认结算（自 handleSkillActivateConfirm 前置链提取） */
export function confirmXushuZhuhai(
    state: GameState,
    targetGeneral: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    const ctx = pendingCtx(pending)
    const action = data.action
    state.pendingResponseQueue.shift()
    if (action === 'confirm' || action === 'slash' || action === 'dismantle') {
        const targetIndex = ctx.xushu_zhuhai_targetIndex as number
        const zhTarget = state.generals[targetIndex]
        if (!zhTarget?.alive || targetGeneral.hand.length === 0) return
        if (action === 'slash' || action === 'dismantle') {
            pushXushuZhuhaiPick(state, targetGeneral, targetIndex, action)
            return
        }
        // 人类与 AI 均先选转化牌名，再选具体手牌（不允许引擎自动挑牌）
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: indexOfGeneral(state, targetGeneral),
            context: {
                skillId: 'xushu_zhuhai_choice',
                skillName: '诛害',
                description: `将一张手牌当【杀】或【过河拆桥】对【${getGeneralName(zhTarget)}】使用`,
                xushu_zhuhai_targetIndex: targetIndex,
                options: [
                    { action: 'slash', label: '当【杀】使用' },
                    { action: 'dismantle', label: '当【过河拆桥】使用' },
                    { action: 'decline', label: '取消（不发动【诛害】）' },
                ],
            },
        })
    }
    return
}

/** 诛害第二步：选择转化所用的手牌 */
export function pushXushuZhuhaiPick(
    state: GameState,
    general: GeneralInstance,
    targetIndex: number,
    choice: 'slash' | 'dismantle',
): void {
    if (general.hand.length === 0) return
    askPickCard(state, general, 'xushu_zhuhai_pick', '诛害',
        `选择一张手牌当【${choice === 'slash' ? '杀' : '过河拆桥'}】使用`,
        {
            count: 1,
            mode: 'use',
            candidateCardIds: general.hand.map(c => c.id),
            extra: { xushu_zhuhai_targetIndex: targetIndex, xushu_zhuhai_choice: choice },
            immediate: true,
        })
}

/** 诛害第二步确认：玩家选定转化牌名后打开选牌窗口 */
export function confirmXushuZhuhaiChoice(
    state: GameState,
    targetGeneral: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    const ctx = pendingCtx(pending)
    const choice = data.action
    if (choice === 'decline') {
        state.pendingResponseQueue.shift()
        addLog(state, `【${getGeneralName(targetGeneral)}】放弃发动【诛害】`)
        return
    }
    if (choice !== 'slash' && choice !== 'dismantle') return { error: '请选择转换的牌名' }
    const targetIndex = ctx.xushu_zhuhai_targetIndex as number
    const zhTarget = state.generals[targetIndex]
    if (!zhTarget?.alive || targetGeneral.hand.length === 0) {
        state.pendingResponseQueue.shift()
        return
    }
    state.pendingResponseQueue.shift()
    pushXushuZhuhaiPick(state, targetGeneral, targetIndex, choice)
}

/** 诛害第三步：按玩家所选的手牌与牌名执行转化 */
export function confirmXushuZhuhaiPick(
    state: GameState,
    targetGeneral: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    const ctx = pendingCtx(pending)
    const ids = (data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : [])
    if (data.action === 'decline') {
        state.pendingResponseQueue.shift()
        addLog(state, `【${getGeneralName(targetGeneral)}】放弃发动【诛害】`)
        return
    }
    const cardId = ids.find(id => targetGeneral.hand.some(c => c.id === id))
    if (!cardId) return { error: '请选择一张手牌' }
    const choice = ctx.xushu_zhuhai_choice as 'slash' | 'dismantle' | undefined
    const targetIndex = ctx.xushu_zhuhai_targetIndex as number
    state.pendingResponseQueue.shift()
    if (choice !== 'slash' && choice !== 'dismantle') return
    resolveXushuZhuhaiChoice(state, targetGeneral, targetIndex, choice, cardId)
}


/** zhoutai_fenji 的发动确认结算（自 handleSkillActivateConfirm 前置链提取） */
export function confirmZhoutaiFenji(
    state: GameState,
    targetGeneral: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    const ctx = pendingCtx(pending)
    const action = data.action
    state.pendingResponseQueue.shift()
    if (action === 'confirm') {
        const fjVictim = state.generals[ctx.zhoutai_fenji_victimIndex as number]
        loseHp(state, targetGeneral, 1)
        if (fjVictim?.alive) {
            const fjDrawn = drawForGeneral(state, fjVictim, 2)
            fjVictim.hand.push(...fjDrawn)
            addLog(state, `【${getGeneralName(targetGeneral)}】【奋激】令【${getGeneralName(fjVictim)}】摸${fjDrawn.length}张牌`)
        }
    }
    return
}


/** luzhi_qingzhong 的发动确认结算（自 handleSkillActivateConfirm 前置链提取） */
export function confirmLuzhiQingzhong(
    state: GameState,
    targetGeneral: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    const ctx = pendingCtx(pending)
    const action = data.action
    state.pendingResponseQueue.shift()
    if (action !== 'confirm') return
    const qzDrawn = drawForGeneral(state, targetGeneral, 2)
    targetGeneral.hand.push(...qzDrawn)
    targetGeneral.qingzhongActive = true
    addLog(state, `【${getGeneralName(targetGeneral)}】【清忠】摸了${qzDrawn.length}张牌，本阶段结束时交换手牌`)
    return
}


/** dengzhi_xiuhao 的发动确认结算（自 handleSkillActivateConfirm 前置链提取） */
export function confirmDengzhiXiuhao(
    state: GameState,
    targetGeneral: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    const ctx = pendingCtx(pending)
    const action = data.action
    state.pendingResponseQueue.shift()
    const xhOwner = state.generals[ctx.dengzhi_xiuhao_ownerIndex as number]
    const xhAttacker = state.generals[ctx.dengzhi_xiuhao_attackerIndex as number]
    const xhTarget = state.generals[ctx.dengzhi_xiuhao_targetIndex as number]
    if (action === 'confirm') {
        if (xhOwner) xhOwner.xiuhaoTurn = state.turnSerial
        if (xhAttacker?.alive) {
            const xhDrawn = drawForGeneral(state, xhAttacker, 2)
            xhAttacker.hand.push(...xhDrawn)
            addLog(state, `【${getGeneralName(xhOwner)}】【修好】防止此伤害，【${getGeneralName(xhAttacker)}】摸${xhDrawn.length}张牌`)
        }
    } else if (xhAttacker && xhTarget) {
        dealDamage(state, xhAttacker, xhTarget, ctx.dengzhi_xiuhao_amount as number, ctx.dengzhi_xiuhao_cardId as string | undefined, ctx.dengzhi_xiuhao_opts)
    }
    return
}


/** dengzhi_sujian 的发动确认结算（自 handleSkillActivateConfirm 前置链提取） */
/** menghuo_sp_panqin 的发动确认结算（自 handleSkillActivateConfirm 前置链提取） */
export function confirmMenghuoSpPanqin(
    state: GameState,
    targetGeneral: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    const ctx = pendingCtx(pending)
    const action = data.action
    state.pendingResponseQueue.shift()
    if (action === 'confirm') {
        const pqGeneral = state.generals[ctx.menghuo_panqin_ownerIndex as number]
        const pqCount = (ctx.menghuo_panqin_count as number) ?? 0
        if (pqGeneral?.alive && pqCount > 0) {
            const pqCard: Card = {
                id: `panqin_${state.turnSerial}_${state.log.length}`,
                suit: CardSuit.NONE, value: 7, category: CardCategory.TRICK,
                name: TrickCardName.BARBARIANS, virtual: true,
            }
            const pqTargets = state.generals.filter(g => g.alive && g !== pqGeneral)
            addLog(state, `【${getGeneralName(pqGeneral)}】发动【叛侵】，将本阶段弃置的${pqCount}张牌当【南蛮入侵】使用`)
            handleTrickCard(state, pqGeneral, pqCard, -1, [])
            // 若牌数不大于目标数，执行并移除“蛮王”的最后一项
            if (pqCount <= pqTargets.length) {
                addLog(state, `【叛侵】弃置牌数不大于目标数，执行“蛮王”最后一项`)
                runManwangItem(state, pqGeneral, 4, 1)
            }
            pqGeneral.panqinDiscardIds = []
            pqGeneral.panqinPhaseKey = undefined
        }
    }
    const pqSelf = getActiveGeneral(state)
    if (ctx.menghuo_panqin_resume === 'discard') {
        if (pqSelf) finishTurn(state)
    } else if (pqSelf) {
        enterDiscardPhaseOrSkip(state, pqSelf)
    }
    return
}


/** menghuo_sp_manwang_item 的发动确认结算（自 handleSkillActivateConfirm 前置链提取） */
export function confirmMenghuoSpManwangItem(
    state: GameState,
    targetGeneral: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    runManwangItem(state, targetGeneral, ctx.menghuo_sp_manwang_step as number, ctx.menghuo_sp_manwang_item_remaining as number)
    return
}


/** yujin_mou_xiayuan / yujin_mou_jieyue 的发动确认结算（自 handleSkillActivateConfirm 前置链提取） */
export function confirmYujinMouXiayuan(
    state: GameState,
    targetGeneral: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    const ctx = pendingCtx(pending)
    const action = data.action
    return resolveSkillOption(state, targetGeneral, pending, action ?? "decline")
}


/** jiangqin_jianyi 的发动确认结算（自 handleSkillActivateConfirm 前置链提取） */
export function confirmJiangqinJianyi(
    state: GameState,
    targetGeneral: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    const ctx = pendingCtx(pending)
    const action = data.action
    state.pendingResponseQueue.shift()
    const ids = (ctx.jiangqin_jianyi_cardIds as string[]) ?? []
    const chosenId = action?.startsWith('take:') ? action.slice(5) : ids[0]
    const idx = state.discard.findIndex(c => c.id === chosenId)
    if (idx >= 0) {
        const card = state.discard.splice(idx, 1)[0]
        clearCentralMark(card)
        targetGeneral.hand.push(card)
        addLog(state, `【${getGeneralName(targetGeneral)}】发动【俭衣】，获得${cardFullName(card)}`)
    }
    return
}


/** guojia_tiandu / guojia_jie_tiandu / xizhicai_tiandu 的发动确认结算（自 handleSkillActivateConfirm 前置链提取） */
export function confirmGuojiaTiandu(
    state: GameState,
    targetGeneral: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    const ctx = pendingCtx(pending)
    const action = data.action
    state.pendingResponseQueue.shift()
    if (action !== 'confirm') return
    const tdId = ctx.tianduCardId as string
    const tdIdx = state.discard.findIndex(c => c.id === tdId)
    if (tdIdx >= 0) {
        const card = state.discard.splice(tdIdx, 1)[0]
        targetGeneral.hand.push(card)
        addLog(state, `【${getGeneralName(targetGeneral)}】发动【天妒】，获得判定牌${cardFullName(card)}`)
    }
    return
}


/** lvbu_jie_liyu 的发动确认结算（自 handleSkillActivateConfirm 前置链提取） */
export function confirmLvbuJieLiyu(
    state: GameState,
    targetGeneral: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    const ctx = pendingCtx(pending)
    const action = data.action
    state.pendingResponseQueue.shift()
    if (action === 'decline') return
    const victim = state.generals[(ctx.lvbu_liyu_targetIndex as number) ?? -1]
    if (!victim?.alive || !hasCardInArea(victim)) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_FANKUI_PICK,
        targetGeneralIndex: state.generals.indexOf(targetGeneral),
        context: {
            sourceGeneralIndex: state.generals.indexOf(victim),
            lvbu_liyu_triggered: true,
        },
    })
    addLog(state, `【${getGeneralName(targetGeneral)}】发动【利驭】，选择获得【${getGeneralName(victim)}】的一张牌`)
    return
}


/** qiaozhou_xingbu 的发动确认结算（自 handleSkillActivateConfirm 前置链提取） */
export function confirmQiaozhouXingbu(
    state: GameState,
    targetGeneral: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    const ctx = pendingCtx(pending)
    const action = data.action
    state.pendingResponseQueue.shift()
    if (action === 'decline') {
        advanceTurnGuarded(state)
        return
    }
    const reveal = state.deck.slice(0, 3)
    const red = reveal.filter(c => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND).length
    addLog(state, `【${getGeneralName(targetGeneral)}】发动【星卜】，亮出${reveal.map(c => cardFullName(c)).join('、')}，其中红色牌${red}张`)
    const mode = red >= 3 ? 'three' : red === 2 ? 'two' : 'low'
    const cands = aliveGeneralIndices(state, g => g !== targetGeneral)
    if (cands.length === 0) {
        advanceTurnGuarded(state)
        return
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: state.generals.indexOf(targetGeneral),
        context: {
            skillId: 'qiaozhou_xingbu_target', skillName: '星卜',
            description: `亮出${red}张红色牌：选择一名其他角色令其获得对应效果`,
            candidateIndices: cands,
            qiaozhou_xingbu_mode: mode,
            endPhaseSkill: true,
        },
    })
    return
}


/** liuyan_tuyi 的发动确认结算（自 handleSkillActivateConfirm 前置链提取） */
export function confirmLiuyanTuyi(
    state: GameState,
    targetGeneral: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    const ctx = pendingCtx(pending)
    const action = data.action
    state.pendingResponseQueue.shift()
    if (action === 'decline') return
    const tuyiN = drawCardsForGeneral(state, targetGeneral, (ctx.liuyan_tuyi_count as number) ?? 0)
    addLog(state, `【${getGeneralName(targetGeneral)}】发动【图射】，摸${tuyiN}张牌`)
    return
}


/** 据守（谋曹仁）：弃置至多两张牌并获得等量护甲；弃置的装备牌改为使用 */
export function applyCaorenMouJushouCards(
    state: GameState,
    general: GeneralInstance,
    ids: string[],
): void {
    const picked = [...new Set(ids)].slice(0, 2)
    let armor = 0
    for (const id of picked) {
        const handIdx = general.hand.findIndex(c => c.id === id)
        if (handIdx >= 0) {
            const card = general.hand[handIdx]
            if (card.category === CardCategory.EQUIPMENT && card.equipSlot) {
                general.hand.splice(handIdx, 1)
                const old = general.equip[card.equipSlot]
                if (old) {
                    clearEquipSlot(state, general, card.equipSlot)
                    pushReplacedEquip(state, old)
                    triggerXiaoji(state, general)
                    triggerNishou(state, general, old)
                }
                general.equip[card.equipSlot] = card
                armor++
                addLog(state, `【${getGeneralName(general)}】【据守】使用了${cardFullName(card)}`)
            } else {
                const removed = removeCardFromHandOrEquip(state, general, id)
                if ('error' in removed) continue
                armor++
                addLog(state, `【${getGeneralName(general)}】【据守】弃置${cardFullName(card)}`)
            }
            continue
        }
        const equipped = Object.values(general.equip).find(c => c?.id === id)
        if (equipped) {
            armor++
            addLog(state, `【${getGeneralName(general)}】【据守】将装备区的${cardFullName(equipped)}改为使用`)
        }
    }
    if (armor > 0) gainArmorPoints(state, general, armor, '据守')
}


export const pickCaorenMouJushouCard: ResponseHandler = (state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (!general.alive || !hasSkill(general, 'caoren_mou_jushou')) return
    if (data.action === 'decline') return
    const ids = (data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId] : [])
    applyCaorenMouJushouCards(state, general, ids)
}


/** 馈珠（李肃）：任意其他存活角色候选 */
function lisuKuizhuCandidates(state: GameState, owner: GeneralInstance): number[] {
    return state.generals
        .map((g, idx) => ({ g, idx }))
        .filter(({ g }) => g.alive && g !== owner)
        .map(({ idx }) => idx)
}


/** 馈珠收尾：等伤害/弃牌触发的询问结算完，再回到弃牌阶段 */
export function scheduleLisuKuizhuResume(state: GameState, owner: GeneralInstance): void {
    if (!owner.alive) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(owner),
        context: { skillId: 'lisu_kuizhu_resume', autoExecute: true },
    })
}


/** 馈珠（李肃）的发动确认 */
export function confirmLisuKuizhu(
    state: GameState,
    targetGeneral: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    state.pendingResponseQueue.shift()
    if (data.action !== 'confirm') {
        scheduleLisuKuizhuResume(state, targetGeneral)
        return
    }
    const candidates = lisuKuizhuCandidates(state, targetGeneral)
    if (candidates.length === 0) {
        addLog(state, `【${getGeneralName(targetGeneral)}】【馈珠】没有其他角色`)
        scheduleLisuKuizhuResume(state, targetGeneral)
        return
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: state.generals.indexOf(targetGeneral),
        context: {
            skillId: 'lisu_kuizhu',
            skillName: '馈珠',
            description: '选择一名其他角色，将手牌摸至与其相同（至多摸至五张）',
            candidateIndices: candidates,
        },
    })
    return
}


/** 馈珠：目标弃置自己的手牌 */
export function pickLisuKuizhuDiscard(
    state: GameState,
    targetGeneral: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    const ctx = pendingCtx(pending)
    const owner = state.generals[(ctx.lisu_kuizhu_kuizhuOwnerIndex as number) ?? -1]
    const maxCount = Math.max(0, (ctx.count as number) ?? 0)
    const rawIds = [...new Set((data.cardIds as string[] | undefined)
        ?? (data.cardId ? [data.cardId as string] : []))]
    const ids = String((data as any).action ?? '') === 'decline' ? [] : rawIds
        .filter(id => targetGeneral.hand.some(c => c.id === id))
        .slice(0, maxCount)
    // 文本是「可以弃置若干张手牌」：若干张 = 至少 1 张；不弃用 action=decline 表达
    if (String((data as any).action ?? '') !== 'decline' && ids.length === 0) {
        return { error: '请选择至少一张手牌（或放弃）' }
    }
    state.pendingResponseQueue.shift()
    const discarded: Card[] = []
    for (const id of ids) {
        const removed = removeCardFromHandOrEquip(state, targetGeneral, id)
        if (!('error' in removed)) discarded.push(removed)
    }
    if (discarded.length > 0) {
        addLog(state, `【${getGeneralName(targetGeneral)}】【馈珠】弃置${discarded.length}张手牌`)
    }
    if (!owner?.alive || discarded.length === 0 || owner.hand.length === 0) {
        scheduleLisuKuizhuResume(state, owner)
        return
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: state.generals.indexOf(targetGeneral),
        context: {
            skillId: 'lisu_kuizhu_gain',
            skillName: '馈珠',
            description: `观看【${getGeneralName(owner)}】的手牌：获得其中${discarded.length}张`,
            mode: 'gain',
            count: Math.min(discarded.length, owner.hand.length),
            candidateCardIds: owner.hand.map(c => c.id),
            lisu_kuizhu_kuizhuOwnerIndex: state.generals.indexOf(owner),
            watchHandCards: owner.hand.map(c => ({ ...c })),
            watchHandOwnerIndex: state.generals.indexOf(owner),
        },
    })
    return
}


/** 馈珠：目标从李肃手中取牌 */
export function pickLisuKuizhuGain(
    state: GameState,
    targetGeneral: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    const ctx = pendingCtx(pending)
    const owner = state.generals[(ctx.lisu_kuizhu_kuizhuOwnerIndex as number) ?? -1]
    const want = Math.max(0, (ctx.count as number) ?? 0)
    const ids = [...new Set((data.cardIds as string[] | undefined)
        ?? (data.cardId ? [data.cardId as string] : []))].slice(0, want)
    state.pendingResponseQueue.shift()
    if (!owner?.alive) return
    const gained: Card[] = []
    for (const id of ids) {
        const handIdx = owner.hand.findIndex(c => c.id === id)
        if (handIdx < 0) continue
        gained.push(owner.hand.splice(handIdx, 1)[0])
    }
    targetGeneral.hand.push(...gained)
    addLog(state, `【${getGeneralName(targetGeneral)}】【馈珠】获得【${getGeneralName(owner)}】的${gained.length}张手牌`)
    if (gained.length > 1) {
        const options: { action: string; label: string; disabled?: boolean; disabledReason?: string }[] = []
        options.push((owner.pearlMarks ?? 0) > 0
            ? { action: 'pearl', label: '移去1个“珠”' }
            : {
                action: 'pearl',
                label: '移去1个“珠”',
                disabled: true,
                disabledReason: '你没有“珠”标记，无法支付',
            })
        const victimFrom = state.generals.indexOf(targetGeneral)
        const victims = state.generals
            .map((g, idx) => ({ g, idx }))
            .filter(({ g, idx }) => g.alive && idx !== victimFrom
                && getAttackRange(targetGeneral, g, state.generals).inRange)
            .map(({ idx }) => idx)
        options.push(victims.length > 0
            ? { action: 'damage', label: '令其对其攻击范围内的一名角色造成1点伤害' }
            : {
                action: 'damage',
                label: '令其对其攻击范围内的一名角色造成1点伤害',
                disabled: true,
                disabledReason: '其攻击范围内没有其他角色',
            })
        if (options.some(o => !o.disabled)) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: state.generals.indexOf(owner),
                context: {
                    skillId: 'lisu_kuizhu_option',
                    skillName: '馈珠',
                    description: `【${getGeneralName(targetGeneral)}】获得了${gained.length}张牌：选择一项`,
                    options,
                    lisu_kuizhu_victimFrom: victimFrom,
                    lisu_kuizhu_option_victims: victims,
                },
            })
            return
        }
    }
    scheduleLisuKuizhuResume(state, owner)
    return
}


/** 馈珠：获得多于一张后的二选一 */
export function confirmLisuKuizhuOption(
    state: GameState,
    targetGeneral: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    const ctx = pendingCtx(pending)
    const action = data.action
    state.pendingResponseQueue.shift()
    if (action === 'pearl' && (targetGeneral.pearlMarks ?? 0) > 0) {
        targetGeneral.pearlMarks = Math.max(0, (targetGeneral.pearlMarks ?? 0) - 1)
        addLog(state, `【${getGeneralName(targetGeneral)}】【馈珠】移去1个“珠”（剩${targetGeneral.pearlMarks}个）`)
        scheduleLisuKuizhuResume(state, targetGeneral)
        return
    }
    const fromIdx = (ctx.lisu_kuizhu_victimFrom as number) ?? -1
    const from = state.generals[fromIdx]
    const victims = from?.alive
        ? state.generals
            .map((g, idx) => ({ g, idx }))
            .filter(({ g, idx }) => g.alive && idx !== fromIdx
                && getAttackRange(from, g, state.generals).inRange)
            .map(({ idx }) => idx)
        : []
    if (action === 'damage' && from?.alive && victims.length > 0) {
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_CHOOSE_TARGET,
            targetGeneralIndex: state.generals.indexOf(targetGeneral),
            context: {
                skillId: 'lisu_kuizhu_damage',
                skillName: '馈珠',
                description: `令【${getGeneralName(from)}】对其攻击范围内的一名角色造成1点伤害`,
                candidateIndices: victims,
                lisu_kuizhu_victimFrom: fromIdx,
                lisu_kuizhu_kuizhuOwnerIndex: state.generals.indexOf(targetGeneral),
            },
        })
        return
    }
    if ((targetGeneral.pearlMarks ?? 0) > 0) {
        targetGeneral.pearlMarks = Math.max(0, (targetGeneral.pearlMarks ?? 0) - 1)
        addLog(state, `【${getGeneralName(targetGeneral)}】【馈珠】移去1个“珠”（剩${targetGeneral.pearlMarks}个）`)
    }
    scheduleLisuKuizhuResume(state, targetGeneral)
    return
}


/** 利熏②（李肃）：判定后弃置任意张手牌，再失去差额体力 */
export function pickLisuLixunDiscard(
    state: GameState,
    targetGeneral: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    const ctx = pendingCtx(pending)
    const marks = Math.max(0, (ctx.lisu_lixun_discard_marks as number) ?? 0)
    const ids = [...new Set((data.cardIds as string[] | undefined)
        ?? (data.cardId ? [data.cardId as string] : []))]
        .filter(id => targetGeneral.hand.some(c => c.id === id))
        .slice(0, Math.min(marks, targetGeneral.hand.length))
    state.pendingResponseQueue.shift()
    const discarded: Card[] = []
    for (const id of ids) {
        const removed = removeCardFromHandOrEquip(state, targetGeneral, id)
        if (!('error' in removed)) discarded.push(removed)
    }
    const loseCount = Math.max(0, marks - discarded.length)
    if (discarded.length > 0) {
        addLog(state, `【${getGeneralName(targetGeneral)}】【利熏】弃置${discarded.length}张手牌`)
    }
    if (loseCount > 0) {
        addLog(state, `【${getGeneralName(targetGeneral)}】【利熏】失去${loseCount}点体力`)
        loseHp(state, targetGeneral, loseCount)
    }
    return
}


/** 眩惑（界法正）：交出两张手牌后，选另一名角色 */
export const pickJieXuanhuoGive: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const ids = [...new Set((data.cardIds as string[] | undefined) ?? [])]
    if (ids.length !== 2) return { error: '请选择两张手牌' }
    const receiver = state.generals[ctx.fazheng_jie_xuanhuo_receiverIndex as number]
    const skipAction = ctx.fazheng_jie_xuanhuo_skipAction === true
    if (!receiver?.alive) {
        state.pendingResponseQueue.shift()
        resumeAfterJieXuanhuo(state, state.generals.indexOf(general), skipAction)
        return
    }
    const cards: Card[] = []
    for (const id of ids) {
        const i = general.hand.findIndex(c => c.id === id)
        if (i === -1) return { error: '手牌中没有此牌' }
        cards.push(general.hand.splice(i, 1)[0])
    }
    receiver.hand.push(...cards)
    state.pendingResponseQueue.shift()
    addLog(state, `【${getGeneralName(general)}】【眩惑】将${cards.map(c => cardFullName(c)).join('、')}交给【${getGeneralName(receiver)}】`)
    const selfIdx = state.generals.indexOf(general)
    const receiverIdx = state.generals.indexOf(receiver)
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== selfIdx && i !== receiverIdx)
        .map(({ i }) => i)
    if (candidates.length === 0) {
        resumeAfterJieXuanhuo(state, selfIdx, skipAction)
        return
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: selfIdx,
        context: {
            skillId: 'fazheng_jie_xuanhuo', skillName: '眩惑',
            description: '选择另一名其他角色',
            candidateIndices: candidates,
            fazheng_jie_xuanhuo_stage: 'target',
            fazheng_jie_xuanhuo_receiverIndex: receiverIdx,
            fazheng_jie_xuanhuo_skipAction: skipAction,
        },
    })
}

export const pickJieTianxiangCard: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const cardIds = [...new Set((data.cardIds as string[] | undefined)
        ?? (data.cardId ? [data.cardId as string] : []))]
    const card = cardIds.length > 0 ? findCardInHandOrEquip(general, cardIds[0]) : undefined
    const isHeart = (c: Card) => isHongyanHeart(general, c)
    if (!card || !isHeart(card)) return { error: '请选择一张♥牌' }
    if (state.generals.filter(g => g.alive && g !== general).length === 0) {
        return { error: '没有其他角色可转移伤害' }
    }
    const removed = removeCardFromHandOrEquip(state, general, card.id)
    if ('error' in removed) return removed
    state.pendingResponseQueue.shift()
    addLog(state, `【${getGeneralName(general)}】发动【天香】，弃置${cardFullName(removed)}`)
    pushTianxiangChoose(state, general,
        (ctx.xiaoqiao_tianxiang_damageAmount as number) ?? 1,
        (ctx.xiaoqiao_tianxiang_attackerIndex as number) ?? -1,
        ctx.xiaoqiao_tianxiang_damageCardId as string | undefined,
        removed.id, undefined, getGeneralName(general))
}


/** 明访①：展示者选择要展示的手牌 */
export function chooseMingfangRevealTarget(
    state: GameState,
    general: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const idx = data.targetIndex as number | undefined
    if (idx === undefined) {
        addLog(state, `【${getGeneralName(general)}】放弃发动【明访】`)
        return
    }
    const candidates = (ctx.candidateIndices as number[] | undefined) ?? []
    if (!candidates.includes(idx)) return { error: '目标无效' }
    const target = state.generals[idx]
    if (!target?.alive || target.hand.length === 0) return { error: '目标没有手牌' }
    askPickCard(state, target, 'jianggan_mou_mingfang_show', '明访',
        `【${getGeneralName(general)}】发动【明访】：展示一张手牌（此牌在你手牌中时，你受到的伤害+1）`,
        { count: 1, mode: 'show', candidateCardIds: target.hand.map(c => c.id),
            extra: { jianggan_mou_mingfang_ownerIndex: state.generals.indexOf(general) } })
}


/** 明访②：出牌阶段开始时选择拼点对象 */
export function chooseMingfangTarget(
    state: GameState,
    general: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const idx = data.targetIndex as number | undefined
    if (idx === undefined) {
        addLog(state, `【${getGeneralName(general)}】放弃发动【明访】拼点`)
        return
    }
    const candidates = (ctx.candidateIndices as number[] | undefined) ?? []
    if (!candidates.includes(idx)) return { error: '目标无效' }
    const target = state.generals[idx]
    if (!target?.alive) return { error: '目标无效' }
    if (!pindianStart(state, general, target, 'jianggan_mou_mingfang', '明访')) {
        addLog(state, `【${getGeneralName(general)}】【明访】拼点条件不足`)
    }
}


/** 明访：结束阶段再次拼点的目标选择 */
export function chooseMingfangEndTarget(
    state: GameState,
    general: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const idx = data.targetIndex as number | undefined
    if (idx === undefined) return
    const candidates = (ctx.candidateIndices as number[] | undefined) ?? []
    if (!candidates.includes(idx)) return { error: '目标无效' }
    const target = state.generals[idx]
    if (!target?.alive) return { error: '目标无效' }
    if (!pindianStart(state, general, target, 'jianggan_mou_mingfang_end', '明访')) {
        addLog(state, `【${getGeneralName(general)}】【明访】拼点条件不足`)
    }
}


/**
 * 决讨（曹髦）：限定技，出牌阶段开始时，若体力值为1，可选择一名角色，
 * 依次使用牌堆底的牌直到不能使用为止（只能指定曹髦自己或该角色为目标）。
 */
export function startJuetao(state: GameState, caster: GeneralInstance, targetIdx: number): void {
    if (!caster.usedLimitedSkills.includes('caomao_juetao')) {
        caster.usedLimitedSkills.push('caomao_juetao')
    }
    addLog(state, `【${getGeneralName(caster)}】发动【决讨】，依次使用牌堆底的牌`)
    juetaoStep(state, caster, targetIdx, 0)
}


export function juetaoStep(
    state: GameState,
    caster: GeneralInstance,
    targetIdx: number,
    used: number,
): void {
    const target = state.generals[targetIdx]
    if (!caster.alive || used >= 30 || state.deck.length === 0) return
    const card = state.deck[state.deck.length - 1]
    state.deck.pop()
    caster.hand.push(card)
    const handIdx = caster.hand.length - 1
    // 只允许指定自己或所选角色：先试所选角色，再试无目标，最后试自己
    const orders: GeneralInstance[][] = []
    if (target?.alive && target !== caster) orders.push([target])
    orders.push([])
    orders.push([caster])
    let applied = false
    // 决讨的牌由曹髦使用：【杀】不受出牌阶段次数限制，【酒】不受每回合一次限制
    const slashUsedBefore = state.attackUsedThisTurn
    const slashLimitBefore = caster.slashLimitDelta ?? 0
    const wineBefore = caster.wineDrunk
    const wineKeyBefore = caster.wineUsedPhaseKey
    if (isSlashLikeCard(card)) caster.slashLimitDelta = slashLimitBefore + 1
    if (card.name === BasicCardName.WINE) {
        caster.wineDrunk = false
        caster.wineUsedPhaseKey = undefined
    }
    for (const targets of orders) {
        const outcome = dispatchCardUse(state, caster, card, handIdx, targets)
        if (!outcome || !('error' in outcome)) {
            applied = true
            break
        }
    }
    if (isSlashLikeCard(card)) {
        caster.slashLimitDelta = slashLimitBefore
        if (applied) state.attackUsedThisTurn = Math.min(state.attackUsedThisTurn, slashUsedBefore)
    }
    if (!applied && card.name === BasicCardName.WINE) {
        caster.wineDrunk = wineBefore
        caster.wineUsedPhaseKey = wineKeyBefore
    }
    if (!applied) {
        const backIdx = caster.hand.findIndex(c => c.id === card.id)
        if (backIdx >= 0) caster.hand.splice(backIdx, 1)
        state.deck.push(card)
        addLog(state, `【${getGeneralName(caster)}】【决讨】牌堆底的${cardFullName(card)}不能使用，停止`)
        return
    }
    addLog(state, `【${getGeneralName(caster)}】【决讨】使用了牌堆底的${cardFullName(card)}`)
    // 这张牌还有待结算的询问（闪、无懈等）时，等队列清空后再继续取下一张
    if (state.pendingResponseQueue.length > 0) {
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(caster),
            context: {
                autoExecute: true,
                skillId: 'caomao_juetao_next',
                caomao_juetao_next_castIndex: state.generals.indexOf(caster),
                caomao_juetao_next_targetIndex: targetIdx,
                caomao_juetao_next_used: used + 1,
            },
        })
        return
    }
    juetaoStep(state, caster, targetIdx, used + 1)
}


// ═════════════════════════════════════════════════════════════
// 武将技能辅助



/** 善刀：取牌完毕，统一置于牌堆顶（后取的在上），再结算五谷/万箭 */
export function finishShandao(state: GameState, general: GeneralInstance, picks: number[], stolen: Card[]): void {
    const name = getGeneralName(general)
    const selfIdx = indexOfGeneral(state, general)
    for (const c of stolen) state.deck.unshift(c)
    const ordered = seatOrderFrom(state, general,
        picks.map(i => state.generals[i]).filter((g): g is GeneralInstance => !!g?.alive))
    addLog(state, `【${name}】发动【善刀】，将${ordered.map(g => `【${getGeneralName(g)}】`).join('')}的各一张牌（${stolen.map(c => cardFullName(c)).join('、') || '无'}）置于牌堆顶`)

    // ② 视为对这些角色使用【五谷丰登】：翻牌数等于实际生效的目标数（智迟不生效）
    const harvestTargets = ordered.filter(g => !isZhichiImmune(state, g))
    const harvestCards = drawCards(state, harvestTargets.length)
    noteDeckDraws(state, harvestCards, { cause: 'card' })
    state.harvestPool = harvestCards
    addLog(state, `【${name}】【善刀】视为对${harvestTargets.map(g => `【${getGeneralName(g)}】`).join('') || '（无）'}使用【五谷丰登】，翻出${harvestCards.map(c => cardFullName(c)).join('、')}`)

    // ③ 视为对除这些角色外的其他角色使用【万箭齐发】（恒不含田畴自己）
    const virtualArrows: Card = {
        id: `virtual_shandao_arrows_${state.turnSerial ?? 0}_${state.log.length}`,
        suit: CardSuit.NONE, value: 1,
        category: CardCategory.TRICK, name: TrickCardName.ARROWS, virtual: true,
    }
    const pickSet = new Set(ordered)
    const arrowsTargets = seatOrderFrom(state, general, state.generals.filter(g => {
        if (!g.alive || g === general || pickSet.has(g)) return false
        const gArmor = effectiveArmorOf(state, g)
        if (gArmor?.card.name === EquipmentCardName.VINE) {
            addLog(state, `【${getGeneralName(g)}】的【藤甲】使【万箭齐发】无效`)
            noteTongshangArmorEffect(state, g, gArmor.shared)
            return false
        }
        if (isZhichiImmune(state, g)) {
            addLog(state, `【${getGeneralName(g)}】的【智迟】使【万箭齐发】对其无效`)
            return false
        }
        return true
    }))
    addLog(state, `【${name}】【善刀】视为对${arrowsTargets.map(g => `【${getGeneralName(g)}】`).join('') || '（无）'}使用一张【万箭齐发】`)
    // 队列是 LIFO：先压万箭、再压五谷，保证五谷先结算；各自按座次从田畴起算
    for (let i = arrowsTargets.length - 1; i >= 0; i--) {
        const tIdx = indexOfGeneral(state, arrowsTargets[i])
        triggerJianjiang(state, arrowsTargets[i], general)
        state.pendingResponseQueue.unshift({
            type: ResponseType.AOE_DODGE,
            targetGeneralIndex: tIdx,
            context: {
                sourceGeneralIndex: selfIdx,
                sourceCardId: virtualArrows.id,
                needsNegate: true,
                trickCardName: TrickCardName.ARROWS,
                trickTargetName: getGeneralName(arrowsTargets[i]),
            },
        })
    }
    for (let i = harvestTargets.length - 1; i >= 0; i--) {
        state.pendingResponseQueue.unshift({
            type: ResponseType.HARVEST_PICK,
            targetGeneralIndex: indexOfGeneral(state, harvestTargets[i]),
            context: {
                sourceGeneralIndex: selfIdx,
                sourceCardId: `virtual_shandao_harvest_${state.turnSerial ?? 0}`,
                needsNegate: true,
                trickCardName: TrickCardName.HARVEST,
                trickTargetName: getGeneralName(harvestTargets[i]),
            },
        })
    }
}


// ─────────────────────────────────────────────────────────────
// 陆凯（玄注 / 謇谔）、郤正（耽意 / 文灿）
// ─────────────────────────────────────────────────────────────

/** 玄注（陆凯）：阳形态可视为使用的基本牌 */
export const XUANZHU_YANG_BASICS: BasicCardName[] = [
    BasicCardName.ATTACK, BasicCardName.FIRE_SLASH, BasicCardName.THUNDER_SLASH,
    BasicCardName.PEACH, BasicCardName.WINE,
]


/** 玄注（陆凯）：阴形态可视为使用的“仅指定唯一目标”的普通锦囊（不含【无懈可击】） */
export const XUANZHU_YIN_TRICKS: TrickCardName[] = [
    TrickCardName.DRAW_TWO, TrickCardName.DUEL, TrickCardName.DISMANTLE,
    TrickCardName.STEAL, TrickCardName.FIRE_ATTACK, TrickCardName.BORROW_SWORD,
]


/** 玄注阳形态的【杀】目标：受攻击范围限制，仍受空城/智迟/謇谔限制 */
function xuanzhuSlashTargets(state: GameState, general: GeneralInstance): number[] {
    const selfIdx = indexOfGeneral(state, general)
    return state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== selfIdx)
        .filter(({ g }) => !(kongchengBlocksTarget(g)))
        .filter(({ g }) => !isZhichiImmune(state, g) && g.jianEImmuneThisTurn !== true)
        .filter(({ g }) => getAttackRange(general, g, state.generals).inRange)
        .map(({ i }) => i)
}


export function xuanzhuBasicUsable(state: GameState, general: GeneralInstance, name: BasicCardName): boolean {
    if (name === BasicCardName.PEACH) return general.hp < general.maxHp && !general.noRecoverUntilKill
    if (name === BasicCardName.WINE) {
        if (!wineUsableThisTurn(state, general)) return false
        const active = getActiveGeneral(state)
        return !(active && active !== general && active.alive && hasSkill(active, 'gaoshun_jinjiu'))
    }
    if (state.attackUsedThisTurn >= slashQuotaThisTurn(state, general)) return false
    return xuanzhuSlashTargets(state, general).length > 0
}


/** 玄注：把“视为使用”的虚拟牌加入登记表，伤害结算时还能找回这张牌 */
function registerVirtualXuanzhuCard(card: Card): void {
    if (virtualCardRegistry.size > 600) virtualCardRegistry.clear()
    virtualCardRegistry.set(card.id, card)
}


/** 玄注：视为使用一张基本牌（桃/酒/杀都走完整结算） */
function useXuanzhuBasic(
    state: GameState,
    general: GeneralInstance,
    name: BasicCardName,
    suit: CardSuit,
    value: number,
    targets: GeneralInstance[],
): void {
    const card: Card = {
        id: `virtual_xuanzhu_${state.turnSerial ?? 0}_${state.log.length}`,
        suit, value, category: CardCategory.BASIC, name, virtual: true,
    }
    if (name === BasicCardName.FIRE_SLASH) card.nature = 'fire'
    if (name === BasicCardName.THUNDER_SLASH) card.nature = 'thunder'
    registerVirtualXuanzhuCard(card)
    const outcome = dispatchCardUse(state, general, card, -1, targets)
    if (outcome && 'error' in outcome) {
        addLog(state, `【${getGeneralName(general)}】【玄注】的${cardDisplayName(card)}无法使用：${outcome.error}`)
    }
    pushXuanzhuSettle(state, general)
}


/** 玄注：视为使用完成后才结算“弃一张牌 / 移去所有玄注并摸等量牌” */
function pushXuanzhuSettle(state: GameState, general: GeneralInstance): void {
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: { autoExecute: true, skillId: 'lukai_xuanzhu_settle' },
    })
}


/** 玄注：把选定的牌置于武将牌上，然后询问视为使用的牌名 */
export function applyXuanzhuPlace(
    state: GameState,
    general: GeneralInstance,
    id: string,
): { error: string } | void {
    const detached = detachCardFromHandOrEquip(state, general, id)
    if ('error' in detached) return detached
    const pile = general.generalPile ?? (general.generalPile = [])
    pile.push(detached)
    addLog(state, `【${getGeneralName(general)}】发动【玄注】，将${cardFullName(detached)}置于武将牌上`)
    const yang = general.xuanzhuYang !== false
    const names: string[] = yang
        ? XUANZHU_YANG_BASICS.filter(n => xuanzhuBasicUsable(state, general, n))
        : XUANZHU_YIN_TRICKS.filter(n => virtualTrickUsable(state, general, n, true))
    if (names.length === 0) {
        addLog(state, `【${getGeneralName(general)}】【玄注】没有可以视为使用的牌`)
        settleXuanzhu(state, general)
        return
    }
    // 转换技：本次发动后切换到另一形态
    general.xuanzhuYang = !yang
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'lukai_xuanzhu_name', skillName: '玄注',
            description: `（${yang ? '阳' : '阴'}）选择视为使用的牌`,
            options: names.map(n => ({ action: n, label: `视为使用【${n}】` })),
            lukai_xuanzhu_yangForm: yang,
        },
    })
}


export const chooseXuanzhuPlace: ResponseHandler = (state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (data.action === 'decline') {
        general.xuanzhuTurn = undefined
        const usedAt = general.skillsUsedThisTurn.lastIndexOf('lukai_xuanzhu')
        if (usedAt >= 0) general.skillsUsedThisTurn.splice(usedAt, 1)
        return
    }
    const id = (data.cardIds ?? [])[0] ?? (data.cardId as string | undefined)
    if (!id) return { error: '请选择一张牌置于武将牌上' }
    return applyXuanzhuPlace(state, general, id)
}


export const chooseXuanzhuName: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const action = data.action as string | undefined
    const yang = ctx.lukai_xuanzhu_yangForm === true
    const pile = general.generalPile ?? []
    const source = pile[pile.length - 1]
    if (!source) return
    if (!action || action === 'decline') {
        settleXuanzhu(state, general)
        return
    }
    if (yang) {
        const name = action as BasicCardName
        if (!XUANZHU_YANG_BASICS.includes(name)) return { error: '不能视为使用此牌' }
        if (isSlashName(String(name))) {
            const candidates = xuanzhuSlashTargets(state, general)
            if (candidates.length === 0) {
                addLog(state, `【${getGeneralName(general)}】【玄注】没有可以指定为目标的角色`)
                settleXuanzhu(state, general)
                return
            }
            askChooseTarget(state, general, 'lukai_xuanzhu_slash_target', '玄注',
                '选择视为使用【杀】的目标', candidates,
                { lukai_xuanzhu_cardName: name, lukai_xuanzhu_suit: source.suit, lukai_xuanzhu_value: source.value })
            return
        }
        useXuanzhuBasic(state, general, name, source.suit, source.value, [])
        return
    }
    const name = action as TrickCardName
    if (!XUANZHU_YIN_TRICKS.includes(name)) return { error: '不能视为使用此锦囊' }
    if (name === TrickCardName.DRAW_TWO) {
        executeVirtualTrick(state, general, name, source.suit, source.value, [], true)
        pushXuanzhuSettle(state, general)
        return
    }
    if (name === TrickCardName.BORROW_SWORD) {
        const holders = borrowHolderCandidates(state, general, true)
        if (holders.length === 0) {
            settleXuanzhu(state, general)
            return
        }
        askChooseTarget(state, general, 'lukai_xuanzhu_holder', '玄注',
            '选择持有武器的角色（其须对另一名角色使用【杀】）', holders,
            { lukai_xuanzhu_suit: source.suit, lukai_xuanzhu_value: source.value })
        return
    }
    const candidates = virtualTrickTargetCandidates(state, general, name, true)
    if (candidates.length === 0) {
        settleXuanzhu(state, general)
        return
    }
    askChooseTarget(state, general, 'lukai_xuanzhu_trick_target', '玄注',
        `选择【${name}】的目标`, candidates,
        { lukai_xuanzhu_cardName: name, lukai_xuanzhu_suit: source.suit, lukai_xuanzhu_value: source.value })
}


export const chooseXuanzhuSlashTarget: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const idx = data.targetIndex
    if (data.action === 'decline' || idx === undefined) {
        settleXuanzhu(state, general)
        return
    }
    const target = state.generals[idx]
    if (!target?.alive) return { error: '目标无效' }
    const name = ctx.lukai_xuanzhu_cardName as BasicCardName
    useXuanzhuBasic(state, general, name,
        (ctx.lukai_xuanzhu_suit as CardSuit | undefined) ?? CardSuit.SPADE,
        Number(ctx.lukai_xuanzhu_value ?? 1), [target])
}


export const chooseXuanzhuTrickTarget: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const idx = data.targetIndex
    const name = ctx.lukai_xuanzhu_cardName as TrickCardName | undefined
    if (data.action === 'decline' || idx === undefined || !name) {
        state.pendingResponseQueue.shift()
        settleXuanzhu(state, general)
        return
    }
    const target = state.generals[idx]
    if (!target?.alive) return { error: '目标无效' }
    if (!virtualTrickTargetCandidates(state, general, name, true).includes(idx)) {
        return { error: '目标无效' }
    }
    state.pendingResponseQueue.shift()
    executeVirtualTrick(state, general, name,
        (ctx.lukai_xuanzhu_suit as CardSuit | undefined) ?? CardSuit.SPADE,
        Number(ctx.lukai_xuanzhu_value ?? 1), [idx], true)
    pushXuanzhuSettle(state, general)
}


export const chooseXuanzhuHolder: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const holderIdx = data.targetIndex
    const holder = holderIdx === undefined ? undefined : state.generals[holderIdx]
    if (data.action === 'decline' || !holder?.alive || !holder.equip.weapon) {
        settleXuanzhu(state, general)
        return
    }
    const victims = state.generals
        .map((g, idx) => ({ g, idx }))
        .filter(({ g, idx }) => g.alive && idx !== holderIdx && g !== general
            && !isZhichiImmune(state, g) && g.jianEImmuneThisTurn !== true
            && getAttackRange(holder, g, state.generals).inRange)
        .map(({ idx }) => idx)
    if (victims.length === 0) {
        settleXuanzhu(state, general)
        return
    }
    askChooseTarget(state, general, 'lukai_xuanzhu_victim', '玄注',
        '选择被要求使用【杀】的角色', victims,
        { lukai_xuanzhu_holderIndex: holderIdx, lukai_xuanzhu_suit: ctx.lukai_xuanzhu_suit, lukai_xuanzhu_value: ctx.lukai_xuanzhu_value })
}


export const chooseXuanzhuVictim: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const holderIdx = ctx.lukai_xuanzhu_holderIndex as number | undefined
    const victimIdx = data.targetIndex
    const holder = holderIdx === undefined ? undefined : state.generals[holderIdx]
    const victim = victimIdx === undefined ? undefined : state.generals[victimIdx]
    if (data.action === 'decline' || !holder?.alive || !victim?.alive) {
        settleXuanzhu(state, general)
        return
    }
    executeVirtualTrick(state, general, TrickCardName.BORROW_SWORD,
        (ctx.lukai_xuanzhu_suit as CardSuit | undefined) ?? CardSuit.SPADE,
        Number(ctx.lukai_xuanzhu_value ?? 1), [holderIdx!, victimIdx!], true)
    pushXuanzhuSettle(state, general)
}


export const chooseXuanzhuDiscard: ResponseHandler = (state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const id = (data.cardIds ?? [])[0] ?? (data.cardId as string | undefined)
    if (data.action === 'decline' || !id) return
    const removed = removeCardFromHandOrEquip(state, general, id)
    if ('error' in removed) return removed
    addLog(state, `【${getGeneralName(general)}】【玄注】弃置${cardFullName(removed)}`)
}


export function pushWenkanChoice(
    state: GameState,
    owner: GeneralInstance,
    queue: number[],
    done: number,
): void {
    while (done < queue.length && !state.generals[queue[done]]?.alive) done++
    if (done >= queue.length) return
    const target = state.generals[queue[done]]
    const own = [
        ...target.hand,
        ...Object.values(target.equip).filter((c): c is Card => !!c),
    ]
    const suits = new Set(own.map(c => c.suit))
    const options: { action: string; label: string; disabled?: boolean; disabledReason?: string }[] = []
    // 弃不出两张异花色时这一项仍列出来、只置灰
    options.push(suits.size >= 2
        ? { action: 'discard', label: '弃置两张花色不同的牌' }
        : {
            action: 'discard',
            label: '弃置两张花色不同的牌',
            disabled: true,
            disabledReason: '你没有两张花色不同的牌，无法支付',
        })
    options.push({ action: 'allow', label: '令郤正本回合对你使用牌无距离与次数限制' })
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: queue[done],
        context: {
            skillId: 'xizheng_wenkan', skillName: '文灿',
            description: '选择一项',
            options,
            xizheng_wenkan_ownerIndex: indexOfGeneral(state, owner),
            xizheng_wenkan_queue: queue,
            xizheng_wenkan_done: done,
        },
    })
}


export const chooseWenkanTargets: ResponseHandler = (state, general, pending, data) => {
    if (data.action === 'decline') {
        state.pendingResponseQueue.shift()
        general.wenkanUsedPhase = false
        return
    }
    const indices = [...new Set(data.targetIndices
        ?? (data.targetIndex === undefined ? [] : [data.targetIndex]))]
    const picked = indices
        .map(i => state.generals[i])
        .filter((g): g is GeneralInstance => !!g?.alive && g !== general)
    if (picked.length === 0) return { error: '请选择至少一名其他角色' }
    if (picked.length > 2) return { error: '最多选择两名角色' }
    if (new Set(picked.map(g => g.hp)).size !== picked.length) {
        return { error: '选择的角色体力值必须不同' }
    }
    state.pendingResponseQueue.shift()
    general.wenkanUsedPhase = true
    general.skillsUsedThisTurn.push('xizheng_wenkan')
    addLog(state, `【${getGeneralName(general)}】发动【文灿】，选择${picked.map(g => `【${getGeneralName(g)}】`).join('')}`)
    const queue = seatOrderFrom(state, general, picked).map(g => indexOfGeneral(state, g))
    pushWenkanChoice(state, general, queue, 0)
}


export const pickWenkanDiscard: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const owner = state.generals[(ctx.xizheng_wenkan_ownerIndex as number) ?? -1]
    const queue = (ctx.xizheng_wenkan_queue as number[]) ?? []
    const done = Number(ctx.xizheng_wenkan_done ?? 0)
    const ids = [...new Set(data.cardIds ?? (data.cardId ? [data.cardId as string] : []))]
    if (ids.length !== 2) return { error: '需要弃置两张牌' }
    const picked: Card[] = []
    for (const id of ids) {
        const card = findCardInHandOrEquip(general, id)
        if (card && !picked.some(c => c.id === card.id)) picked.push(card)
    }
    if (picked.length !== 2) return { error: '找不到这些牌' }
    if (picked[0].suit === picked[1].suit) return { error: '需要弃置两张花色不同的牌' }
    state.pendingResponseQueue.shift()
    const discarded: Card[] = []
    for (const card of picked) {
        const removed = removeCardFromHandOrEquip(state, general, card.id)
        if ('error' in removed) return removed
        discarded.push(removed)
    }
    addLog(state, `【${getGeneralName(general)}】【文灿】弃置${discarded.map(c => cardFullName(c)).join('、')}`)
    pushWenkanChoice(state, owner, queue, done + 1)
}


/**
 * 博览技能池：本局武将池中所有出牌阶段可发动的技能。
 * 与【评荐】的出牌阶段池同口径（getMatchGeneralPool 取当前将池，不读全局技能表），
 * 否则“技能池”会脱离本局能遇到的武将。
 */
function bolanSkillPool(state: GameState, current: GeneralInstance): string[] {
    const known = new Set([
        ...(getGeneralById(current.generalId)?.skills ?? []).map(s => s.id),
        ...(current.acquiredSkills ?? []),
    ])
    return pingjianSkillPool(state, 'action').filter(id => !known.has(id) && id !== 'zhongyan_bolan')
}


export function findBolanHolder(state: GameState): GeneralInstance | undefined {
    return state.generals.find(g => g.alive && hasSkill(g, 'zhongyan_bolan'))
}


/** 博览确认：非持有者失去1点体力，然后由钟琰随机抽三个技能三选一 */
export const confirmBolan: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    if (data.action === 'decline') return
    const currentIdx = (ctx.zhongyan_bolan_turnIndex as number | undefined) ?? state.generals.indexOf(general)
    const current = state.generals[currentIdx]
    const holder = findBolanHolder(state)
    if (!current || !holder) return
    const phaseKey = currentPhaseKey(state)
    if (holder.bolanPhaseKey === phaseKey) return
    holder.bolanPhaseKey = phaseKey
    if (current !== holder) {
        loseHp(state, current, 1)
        if (!current.alive) return
    }
    const bag = bolanSkillPool(state, current)
    const candidates: string[] = []
    while (candidates.length < 3 && bag.length > 0) {
        candidates.push(bag.splice(randomInt(bag.length), 1)[0])
    }
    if (candidates.length === 0) return
    const options = candidates.map(id => {
        const def = getSkillDefById(id)
        return { action: id, label: `【${def?.name ?? id}】${def?.description ?? ''}` }
    })
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(holder),
        context: {
            skillId: 'zhongyan_bolan_pick',
            skillName: '博览',
            description: `选择令【${getGeneralName(current)}】本阶段视为拥有的技能`,
            options,
            mandatory: true,
            zhongyan_bolan_turnIndex: currentIdx,
            zhongyan_bolan_candidates: candidates,
        },
    })
}


/** 博览三选一：令当前回合角色本阶段视为拥有所选技能 */
export const pickBolanSkill: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const candidates = (ctx.zhongyan_bolan_candidates as string[] | undefined) ?? []
    if (candidates.length === 0) return
    const action = data.action as string | undefined
    const chosen = action && candidates.includes(action) ? action : candidates[0]
    const currentIdx = (ctx.zhongyan_bolan_turnIndex as number | undefined) ?? -1
    const current = state.generals[currentIdx]
    if (!current?.alive) return
    if (!(current.acquiredSkills ?? []).includes(chosen)) {
        current.acquiredSkills = [...(current.acquiredSkills ?? []), chosen]
    }
    current.bolanGranted = chosen
    addLog(state, `【${getGeneralName(general)}】【博览】：【${getGeneralName(current)}】本阶段视为拥有技能【${getSkillDefById(chosen)?.name ?? chosen}】`)
}


/** 善断：确认本阶段分配的数值，并把流程接回对应阶段 */
export function confirmShanduanChoice(
    state: GameState,
    general: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
    phase: 'draw' | 'action' | 'discard',
): void {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const choices = (ctx.zhouchu_shanduan_choices as number[] | undefined) ?? []
    const m = /^v(\d+)$/.exec(data.action ?? '')
    // 没给合法选项（旧客户端/放弃）时按第一个数值继续，避免阶段停住
    const value = (m ? choices[Number(m[1])] : undefined) ?? choices[0]
    if (value === undefined) return
    const list = general.shanduanTurnValues ?? []
    const idx = list.indexOf(value)
    if (idx >= 0) list.splice(idx, 1)
    if (phase === 'draw') {
        general.shanduanDraw = value
        addLog(state, `【${getGeneralName(general)}】【善断】摸牌数改为 ${value}`)
        finishJudgePhaseAndContinue(state, general, !!ctx.skipAction, false)
        return
    }
    if (phase === 'action') {
        if (ctx.skillId === 'zhouchu_shanduan_range') {
            general.shanduanRange = value
            addLog(state, `【${getGeneralName(general)}】【善断】攻击范围基数改为 ${value}`)
        } else {
            general.shanduanShaValue = value
            general.slashLimitDelta = (general.slashLimitDelta ?? 0) + value - 1
            addLog(state, `【${getGeneralName(general)}】【善断】【杀】的次数上限改为 ${value}`)
        }
        beginActionPhase(state, general)
        return
    }
    general.shanduanHandLimit = value
    general.handLimitOverride = value
    addLog(state, `【${getGeneralName(general)}】【善断】手牌上限改为 ${value}`)
    enterDiscardPhase(state, general)
}


/** 义烈：确认牌名并结算 */
export function confirmZhouchuYiliePick(
    state: GameState,
    general: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const action = data.action as string | undefined
    if (action !== 'sha' && action !== 'peach' && action !== 'wine') return
    if (!yilieNameFree(state, general, action)) return { error: '本轮已用【义烈】使用过此牌' }
    const ids = (ctx.zhouchu_yilie_cardIds as string[] | undefined) ?? []
    const cards = ids.map(id => general.hand.find(c => c.id === id))
    if (ids.length !== 2 || cards.some(c => !c)
        || !sameCardColor(cards[0]!, cards[1]!)) {
        return { error: '所选手牌已变化，无法发动【义烈】' }
    }
    if (action === 'sha') {
        const targetIdx = ((ctx.zhouchu_yilie_targetIndices as number[] | undefined) ?? [])[0]
        const target = targetIdx === undefined ? undefined : state.generals[targetIdx]
        if (!target?.alive || target === general) return { error: '请选择【杀】的目标' }
        if (!getAttackRange(general, target, state.generals).inRange) {
            return { error: '目标不在攻击范围内' }
        }
    }
    if (action === 'peach' && general.hp >= general.maxHp && general.peachToArmor !== true) return { error: '你已满血' }
    if (action === 'wine' && !wineUsableThisTurn(state, general)) {
        return { error: '本阶段已饮过酒' }
    }
    for (const id of ids) {
        const removed = removeCardFromHandOrEquip(state, general, id)
        if ('error' in removed) return removed
    }
    markYilieUsed(state, general, action)
    const cardName = action === 'sha' ? '杀' : action === 'peach' ? '桃' : '酒'
    addLog(state, `【${getGeneralName(general)}】发动【义烈】，将两张同色手牌当【${cardName}】使用`)
    if (action === 'sha') {
        const targetIdx = ((ctx.zhouchu_yilie_targetIndices as number[] | undefined) ?? [])[0]
        return useVirtualSlash(state, general, targetIdx, { label: '（义烈）' })
    }
    if (action === 'peach') {
        recoverHp(state, general, 1)
        markBasicUsed(general, BasicCardName.PEACH)
        return
    }
    markWineUsed(state, general)
}


/** 技能响应表（田畴 / 高览 / 崔琰 / 张翼 / 闪张辽…）：键为 `响应类型|skillId` */
/** 一名角色自身的攻击范围（与具体目标无关） */
export function ownAttackRange(state: GameState, general: GeneralInstance): number {
    const other = state.generals.find(g => g !== general) ?? general
    return getAttackRange(general, other, state.generals).range
}


export function pushGezhiGive(state: GameState, owner: GeneralInstance, step: number): void {
    const ids = owner.gezhiDistributeIds ?? []
    if (step >= ids.length) {
        owner.gezhiDistributeIds = []
        return
    }
    const card = state.discard.find(c => c.id === ids[step])
    if (!card) {
        owner.gezhiDistributeIds = []
        return
    }
    const options = state.generals
        .map((g, idx) => g.alive ? { action: `give_${idx}`, label: `将${cardFullName(card)}交给【${getGeneralName(g)}】` } : undefined)
        .filter((o): o is { action: string; label: string } => !!o)
    options.push({ action: 'give_none', label: '不分配，置入弃牌堆' })
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(owner),
        context: {
            skillId: 'chenqun_zu_gezhi_give',
            skillName: '革制',
            description: `分配${cardFullName(card)}（${step + 1}/${ids.length}）`,
            options,
            chenqun_zu_gezhi_give_step: step,
        },
    })
}


export function finishGezhiDiscard(state: GameState, owner: GeneralInstance, source: GeneralInstance, ownCard: Card): void {
    const sourceCards = handAndEquipOf(source)
    if (sourceCards.length === 0) {
        addLog(state, `【${getGeneralName(owner)}】【革制】弃置${cardFullName(ownCard)}`)
        return
    }
    const sourceCard = [...sourceCards].sort((a, b) => cardKeepValue(a) - cardKeepValue(b))[0]
    removeCardFromHandOrEquip(state, source, sourceCard.id)
    addLog(state, `【${getGeneralName(owner)}】发动【革制】，弃置${cardFullName(ownCard)}与【${getGeneralName(source)}】的${cardFullName(sourceCard)}`)
    if (ownCard.category !== sourceCard.category) {
        const categories = [...new Set([ownCard.category, sourceCard.category])]
        owner.gezhiLockTurn = state.turnSerial
        owner.gezhiLockCategories = categories
        source.gezhiLockTurn = state.turnSerial
        source.gezhiLockCategories = categories
        addLog(state, `【革制】弃置的牌类别不同：${getGeneralName(owner)}与${getGeneralName(source)}本回合只能使用${categories.map(c => categoryNameOf(c)).join('、')}`)
    }
    owner.gezhiDistributeIds = [ownCard.id, sourceCard.id]
    pushGezhiGive(state, owner, 0)
}


export function finishGaoshi(state: GameState, general: GeneralInstance): void {
    const revealed = general.gaoshiRevealedCount ?? 0
    const used = general.gaoshiUsedCount ?? 0
    general.gaoshiPendingIds = undefined
    general.gaoshiRevealedCount = undefined
    general.gaoshiUsedCount = undefined
    if (revealed <= 0 || used !== revealed) return
    const drawn = drawForGeneral(state, general, 2)
    general.hand.push(...drawn)
    addLog(state, '【高视】亮出的牌全部使用，摸两张牌')
}


/** 绝途收尾：伤害等结算完再回到弃牌阶段的后续流程 */
export function resumeJueTuDiscardPhase(state: GameState, owner: GeneralInstance): void {
    if (!owner.alive) return
    if (state.pendingResponseQueue.length > 0) {
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(owner),
            context: {
                skillId: 'yangzhong_zu_juetu_resume',
                autoExecute: true,
                yangzhong_zu_juetu_ownerIndex: state.generals.indexOf(owner),
            },
        })
        return
    }
    enterDiscardPhaseOrSkip(state, owner)
}


// ─────────────────────────────────────────────────────────────
// 吕范 / 孙邵 / 吾彦
// ─────────────────────────────────────────────────────────────

/** 结束出牌阶段后的续接：回到当前回合角色的弃牌阶段 */
export function resumeAfterActionEnd(state: GameState): void {
    const active = getActiveGeneral(state)
    if (active) enterDiscardPhaseOrSkip(state, active)
}


function diaoduSourceCandidates(state: GameState, owner: GeneralInstance): number[] {
    return state.generals
        .map((g, idx) => ({ g, idx }))
        .filter(({ g }) => g.alive
            && isWithinDistanceOne(state, owner, g)
            && Object.values(g.equip).some(Boolean))
        .map(({ idx }) => idx)
}


/** 调度（吕范）：进入“选装备来源”提示；afterEnd 表示本次调度由典财在出牌阶段结束时触发 */
function startDiaodu(state: GameState, owner: GeneralInstance, afterEnd: boolean): boolean {
    const candidates = diaoduSourceCandidates(state, owner)
    const hasRecipient = state.generals.some(g => g.alive && g !== owner)
    if (candidates.length === 0 || !hasRecipient) return false
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: state.generals.indexOf(owner),
        context: {
            skillId: 'lvfan_diaodu', skillName: '调度',
            description: '选择一名角色，获得其装备区里的一张牌',
            candidateIndices: candidates,
            lvfan_diaodu_stage: 'source',
            lvfan_diaodu_afterEnd: afterEnd,
        },
    })
    return true
}


export const confirmLvfanDiaodu: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const afterEnd = ctx?.lvfan_diaodu_afterEnd === true
    if (data.action === 'confirm' && startDiaodu(state, general, afterEnd)) return
    if (afterEnd) resumeAfterActionEnd(state)
}


export const pickLvfanDiaodu: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const cardIds = [...new Set((data.cardIds as string[] | undefined)
        ?? (data.cardId ? [data.cardId as string] : []))]
    state.pendingResponseQueue.shift()
    const afterEnd = ctx.lvfan_diaodu_afterEnd === true
    const sourceIdx = ctx.areaOwnerIndex as number
    const source = state.generals[sourceIdx]
    if (data.action === 'decline' || cardIds.length === 0 || !source?.alive) {
        if (afterEnd) resumeAfterActionEnd(state)
        return
    }
    const card = takeCardFromArea(state, source, cardIds[0], false)
    if (!card) {
        if (afterEnd) resumeAfterActionEnd(state)
        return
    }
    general.hand.push(card)
    addLog(state, `【${getGeneralName(general)}】【调度】获得【${getGeneralName(source)}】的${cardFullName(card)}`)
    const recipients = state.generals
        .map((g, idx) => ({ g, idx }))
        .filter(({ g }) => g.alive && g !== general)
        .map(({ idx }) => idx)
    if (recipients.length === 0 || !card.equipSlot) {
        if (afterEnd) resumeAfterActionEnd(state)
        return
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId: 'lvfan_diaodu', skillName: '调度',
            description: `将${cardFullName(card)}交给另一名角色`,
            candidateIndices: recipients,
            lvfan_diaodu_stage: 'recipient',
            lvfan_diaodu_cardId: card.id,
            lvfan_diaodu_afterEnd: afterEnd,
        },
    })
}


export const confirmLvfanDiaoduUse: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const owner = state.generals[ctx.lvfan_diaodu_ownerIndex as number]
    const card = general.hand.find(c => c.id === ctx.lvfan_diaodu_cardId)
    const afterEnd = ctx.lvfan_diaodu_afterEnd === true
    if (data.action === 'confirm' && card?.equipSlot) {
        handleEquipCard(state, general, card, general.hand.indexOf(card))
        if (owner?.alive) {
            const drawn = drawForGeneral(state, owner, 1)
            owner.hand.push(...drawn)
            addLog(state, `【${getGeneralName(general)}】使用了${cardFullName(card)}，【${getGeneralName(owner)}】摸一张牌`)
        }
    } else {
        if (card) {
            const drawn = drawForGeneral(state, general, 1)
            general.hand.push(...drawn)
        }
        addLog(state, `【${getGeneralName(general)}】未使用${card ? cardFullName(card) : '此牌'}，摸一张牌`)
    }
    if (afterEnd) resumeAfterActionEnd(state)
}


export const confirmLvfanDiancai: ResponseHandler = (state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (data.action !== 'confirm') {
        resumeAfterActionEnd(state)
        return
    }
    const cap = Math.min(5, general.maxHp)
    const need = Math.max(0, cap - general.hand.length)
    if (need > 0) {
        const drawn = drawForGeneral(state, general, need)
        general.hand.push(...drawn)
        addLog(state, `【${getGeneralName(general)}】【典财】将手牌摸至${cap}张（摸${drawn.length}张）`)
        if (startDiaodu(state, general, true)) return
    } else {
        addLog(state, `【${getGeneralName(general)}】【典财】手牌数已不小于上限，未摸牌`)
    }
    resumeAfterActionEnd(state)
}


/** 弼政（孙邵）的续接：弃牌阶段/出牌阶段按摸牌阶段结束时的 skipAction 决定 */
export function resumeAfterBizheng(state: GameState, owner: GeneralInstance, skipAction: boolean): void {
    if (skipAction) {
        enterDiscardPhaseOrSkip(state, owner)
    } else {
        beginActionPhase(state, owner)
    }
}


export const confirmSunshaoBizheng: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const skipAction = ctx.skipAction === true
    state.pendingResponseQueue.shift()
    if (data.action !== 'confirm') {
        resumeAfterBizheng(state, general, skipAction)
        return
    }
    const candidates = state.generals
        .map((g, idx) => ({ g, idx }))
        .filter(({ g }) => g.alive && g !== general)
        .map(({ idx }) => idx)
    if (candidates.length === 0) {
        resumeAfterBizheng(state, general, skipAction)
        return
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId: 'sunshao_bizheng', skillName: '弼政',
            description: '令一名其他角色摸两张牌',
            candidateIndices: candidates,
            sunshao_bizheng_ownerIndex: state.generals.indexOf(general),
            sunshao_bizheng_skipAction: skipAction,
        },
    })
}


export function bizhengNextDiscard(state: GameState, ownerIdx: number, pendingIdx: number[], skipAction: boolean): void {
    const owner = state.generals[ownerIdx]
    let rest = pendingIdx
    while (rest.length > 0) {
        const idx = rest[0]
        const g = state.generals[idx]
        rest = rest.slice(1)
        if (!g?.alive) continue
        const owned = [
            ...g.hand,
            ...Object.values(g.equip).filter((c): c is Card => !!c),
        ]
        if (owned.length === 0) continue
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_PICK_CARD,
            targetGeneralIndex: idx,
            context: {
                skillId: 'sunshao_bizheng_discard', skillName: '弼政',
                description: '手牌数大于体力上限：弃置两张牌',
                count: Math.min(2, owned.length), mode: 'discard',
                candidateCardIds: owned.map(c => c.id),
                sunshao_bizheng_ownerIndex: ownerIdx,
                sunshao_bizheng_skipAction: skipAction,
                sunshao_bizheng_remaining: rest,
            },
        })
        return
    }
    if (owner) resumeAfterBizheng(state, owner, skipAction)
}


export const pickSunshaoBizhengDiscard: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const cardIds = [...new Set((data.cardIds as string[] | undefined)
        ?? (data.cardId ? [data.cardId as string] : []))]
    const ownedCount = general.hand.length + Object.values(general.equip).filter(Boolean).length
    const need = Math.min(2, ownedCount)
    if (data.action !== 'decline' && cardIds.length !== need) {
        return { error: `请选择 ${need} 张牌` }
    }
    state.pendingResponseQueue.shift()
    const ownerIdx = ctx.sunshao_bizheng_ownerIndex as number
    const skipAction = ctx.sunshao_bizheng_skipAction === true
    const remaining = (ctx.sunshao_bizheng_remaining as number[] | undefined) ?? []
    const owner = state.generals[ownerIdx]
    if (data.action !== 'decline') {
        for (const id of cardIds) {
            const removed = removeCardFromHandOrEquip(state, general, id)
            if ('error' in removed) return removed
        }
        addLog(state, `【${getGeneralName(general)}】【弼政】弃置${cardIds.length}张牌`)
    }
    bizhengNextDiscard(state, ownerIdx, remaining, skipAction)
    if (!owner) return
}


export function lanjiangDrawStep(state: GameState, ownerIdx: number, eligible: number[], yesCount: number): void {
    const owner = state.generals[ownerIdx]
    if (!owner?.alive || yesCount <= 0) {
        advanceTurnGuarded(state)
        return
    }
    const candidates = eligible.filter(idx => {
        const g = state.generals[idx]
        return g?.alive && g.hand.length < owner.hand.length
    })
    if (candidates.length === 0) {
        advanceTurnGuarded(state)
        return
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: ownerIdx,
        context: {
            skillId: 'wuyan_lanjiang_draw', skillName: '澜疆',
            description: '令其中一名手牌数小于你的角色摸一张牌',
            candidateIndices: candidates,
            wuyan_lanjiang_ownerIndex: ownerIdx,
        },
    })
}

/** 澜疆：询问序列结束后，进入“伤害/摸牌”阶段 */
function lanjiangAfterAsks(state: GameState, ownerIdx: number, eligible: number[], yes: number): void {
    const owner = state.generals[ownerIdx]
    if (!owner?.alive || yes === 0) {
        advanceTurnGuarded(state)
        return
    }
    const equalCands = eligible.filter(idx => {
        const g = state.generals[idx]
        return idx !== ownerIdx && g?.alive && g.hand.length === owner.hand.length
    })
    if (equalCands.length === 0) {
        lanjiangDrawStep(state, ownerIdx, eligible, yes)
        return
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: ownerIdx,
        context: {
            skillId: 'wuyan_lanjiang_damage', skillName: '澜疆',
            description: '对其中一名手牌数等于你的角色造成1点伤害',
            candidateIndices: equalCands,
            wuyan_lanjiang_ownerIndex: ownerIdx,
            wuyan_lanjiang_eligible: eligible,
            wuyan_lanjiang_yesCount: yes,
        },
    })
}

/** 澜疆：依次询问；吾彦本人在列表中时自动选择令自己摸牌 */
export function lanjiangAskNext(state: GameState, ownerIdx: number, asked: number[], eligible: number[], yes: number): void {
    const owner = state.generals[ownerIdx]
    let rest = asked.slice()
    let count = yes
    if (owner?.alive) {
        while (rest.length > 0 && rest[0] === ownerIdx) {
            rest = rest.slice(1)
            const drawn = drawForGeneral(state, owner, 1)
            owner.hand.push(...drawn)
            count += 1
            addLog(state, `【${getGeneralName(owner)}】响应【澜疆】，令自己摸一张牌`)
        }
    }
    if (rest.length > 0) {
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: rest[0],
            context: {
                skillId: 'wuyan_lanjiang_ask', skillName: '澜疆',
                description: owner ? `是否令【${getGeneralName(owner)}】摸一张牌？` : '是否令吾彦摸一张牌？',
                wuyan_lanjiang_ownerIndex: ownerIdx,
                wuyan_lanjiang_asked: rest.slice(1),
                wuyan_lanjiang_eligible: eligible,
                wuyan_lanjiang_yesCount: count,
            },
        })
        return
    }
    lanjiangAfterAsks(state, ownerIdx, eligible, count)
}

export const confirmWuyanLanjiang: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const asked = ((ctx.wuyan_lanjiang_asked as number[] | undefined) ?? []).slice()
    if (data.action !== 'confirm' || asked.length === 0) {
        advanceTurnGuarded(state)
        return
    }
    lanjiangAskNext(state, state.generals.indexOf(general), asked, asked, 0)
}

export const pickJueTuDiscard: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const owner = state.generals[(ctx.yangzhong_zu_juetu_ownerIndex as number | undefined) ?? -1]
    const cardId = ((data.cardIds as string[] | undefined)?.[0] ?? data.cardId) as string | undefined
    const card = cardId ? general.hand.find(c => c.id === cardId) : undefined
    if (card) {
        const idx = general.hand.indexOf(card)
        if (idx >= 0) general.hand.splice(idx, 1)
        enterDiscardPile(state, card)
        addLog(state, `【${getGeneralName(general)}】因【绝途】弃置${cardFullName(card)}`)
        if (owner?.alive && !owner.hand.some(c => String(c.suit) === String(card.suit))) {
            addLog(state, `【绝途】【${getGeneralName(owner)}】手牌中没有此花色的牌，对【${getGeneralName(general)}】造成1点伤害`)
            dealDamage(state, owner, general, 1)
        }
    }
    if (owner?.alive) resumeJueTuDiscardPhase(state, owner)
}

// ─────────────────────────────────────────────────────────────
// 神孙权
// ─────────────────────────────────────────────────────────────

/** 驭衡技能池（15 个；数据登记在 generals.ts 的 神孙权.obtainableSkills） */
const YUHENG_SKILL_POOL: string[] = getGeneralById('sunquan_shen')?.obtainableSkills ?? []

/** 帝力觉醒后按顺序获得的三个锁定技 */
const SUNQUAN_SHEN_DIANLI_SKILLS: string[] = [
    'sunquan_shen_shengzhi', 'sunquan_shen_quandao', 'sunquan_shen_chigang',
]

/** 当前实际拥有的技能（原生 + 已获得，剔除已失去/失效的） */
function sunquanShenSkillIds(general: GeneralInstance): string[] {
    const ids: string[] = []
    for (const s of getGeneralById(general.generalId)?.skills ?? []) {
        if (hasSkill(general, s.id) && !ids.includes(s.id)) ids.push(s.id)
    }
    for (const id of general.acquiredSkills ?? []) {
        if (hasSkill(general, id) && !ids.includes(id)) ids.push(id)
    }
    return ids
}

/** 帝力：技能数大于体力上限时觉醒；返回 true 表示已压入觉醒询问 */
export function maybeSunquanShenDianli(state: GameState, general: GeneralInstance): boolean {
    if (!general.alive || general.awakened) return false
    if (!hasSkill(general, 'sunquan_shen_dianli')) return false
    if (state.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'sunquan_shen_dianli')) return false
    const skills = sunquanShenSkillIds(general)
    if (skills.length <= general.maxHp) return false
    const candidates = skills.filter(id => id !== 'sunquan_shen_dianli'
        && !SUNQUAN_SHEN_DIANLI_SKILLS.includes(id))
    const maxLose = Math.min(3, candidates.length)
    const nameOf = (id: string): string => getSkillDefById(id)?.name ?? id
    const options: { action: string; label: string; amount?: number }[] = []
    for (let k = 1; k <= maxLose; k++) {
        options.push({
            action: `dianli_${k}`,
            amount: k,
            label: `失去${k}个其他技能，获得${SUNQUAN_SHEN_DIANLI_SKILLS.slice(0, k).map(id => `【${nameOf(id)}】`).join('')}`,
        })
    }
    options.push({ action: 'dianli_0', amount: 0, label: '不失去技能' })
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId: 'sunquan_shen_dianli', skillName: '帝力',
            description: `技能数（${skills.length}）大于体力上限（${general.maxHp}）：减1点体力上限后，失去任意个其他技能并获得前等量个☆技能`,
            options,
            // 觉醒技强制：只有"失去几个技能"的选择，没有"不发动"
            mandatory: true,
            sunquan_shen_dianli_loseCandidates: candidates,
        },
    })
    addLog(state, `【${getGeneralName(general)}】满足【帝力】觉醒条件`)
    return true
}

export const pickSunquanShenYuheng: ResponseHandler = (state, general, pending, data) => {
    const action = data.action as string | undefined
    const cardIds = [...new Set((data.cardIds as string[] | undefined)
        ?? (data.cardId ? [data.cardId as string] : []))]
    state.pendingResponseQueue.shift()
    if (action !== 'decline') {
        const usedSuits: CardSuit[] = []
        const discarded: Card[] = []
        for (const id of cardIds) {
            const card = general.hand.find(c => c.id === id)
            if (!card || usedSuits.includes(card.suit)) continue
            const removed = removeCardFromHandOrEquip(state, general, id)
            if ('error' in removed) continue
            usedSuits.push(card.suit)
            discarded.push(card)
        }
        if (discarded.length > 0) {
            addLog(state, `【${getGeneralName(general)}】【驭衡】弃置${discarded.map(c => cardFullName(c)).join('、')}`)
            const exclude = new Set(sunquanShenSkillIds(general))
            const bag = YUHENG_SKILL_POOL.filter(id => !exclude.has(id))
            const gained: string[] = []
            while (gained.length < discarded.length && bag.length > 0) {
                gained.push(bag.splice(randomInt(bag.length), 1)[0])
            }
            if (gained.length > 0) {
                general.acquiredSkills = [...(general.acquiredSkills ?? []), ...gained]
                general.yuhengSkills = [...(general.yuhengSkills ?? []), ...gained]
                addLog(state, `【${getGeneralName(general)}】【驭衡】获得技能${gained.map(id => `【${getSkillDefById(id)?.name ?? id}】`).join('')}直到回合结束`)
            }
        }
    }
    if (maybeSunquanShenDianli(state, general)) return
    continueFromPrepPhase(state)
}

export const confirmSunquanShenDianli: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    if (general.awakened) {
        continueFromPrepPhase(state)
        return
    }
    const action = String(data.action ?? 'dianli_0')
    const wanted = action.startsWith('dianli_') ? Number(action.slice('dianli_'.length)) : 0
    general.awakened = true
    general.maxHp = Math.max(0, general.maxHp - 1)
    if (general.hp > general.maxHp) general.hp = general.maxHp
    addLog(state, `【${getGeneralName(general)}】【帝力】觉醒！减1点体力上限`)
    // 优先失去本回合驭衡获得的临时技能，其次其他已获得技能，最后原生技能
    const candidates = ((ctx.sunquan_shen_dianli_loseCandidates as string[] | undefined) ?? [])
    const yuhengSet = new Set(general.yuhengSkills ?? [])
    const native = new Set((getGeneralById(general.generalId)?.skills ?? []).map(s => s.id))
    const ordered = [
        ...candidates.filter(id => yuhengSet.has(id)),
        ...candidates.filter(id => !yuhengSet.has(id) && !native.has(id)),
        ...candidates.filter(id => native.has(id)),
    ]
    const lose = ordered.slice(0, Math.max(0, Math.min(3, wanted)))
    for (const id of lose) {
        if (native.has(id)) {
            general.lostSkills = [...(general.lostSkills ?? []), id]
        } else {
            general.acquiredSkills = (general.acquiredSkills ?? []).filter(s => s !== id)
        }
    }
    if (lose.length > 0) {
        addLog(state, `【${getGeneralName(general)}】【帝力】失去技能${lose.map(id => `【${getSkillDefById(id)?.name ?? id}】`).join('')}`)
    }
    const gain = SUNQUAN_SHEN_DIANLI_SKILLS.slice(0, lose.length)
    if (gain.length > 0) {
        general.acquiredSkills = [...(general.acquiredSkills ?? []), ...gain]
        addLog(state, `【${getGeneralName(general)}】【帝力】获得技能${gain.map(id => `【${getSkillDefById(id)?.name ?? id}】`).join('')}`)
    }
    continueFromPrepPhase(state)
}

// ─────────────────────────────────────────────────────────────
// 营图（陈珪）
// ─────────────────────────────────────────────────────────────

export function yingtuHasAnyCard(general: GeneralInstance): boolean {
    // 判定区的牌不属于该角色：营图的「获得其一张牌」只算手牌 + 装备区
    return general.hand.length > 0
        || Object.values(general.equip).some(c => !!c)
}

export const confirmYingtu: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    if (data.action === 'decline') return
    const gainerIdx = ctx.chengui_yingtu_gainerIndex as number | undefined
    const recipientIdx = ctx.chengui_yingtu_recipientIndex as number | undefined
    const gainer = gainerIdx === undefined ? undefined : state.generals[gainerIdx]
    if (!gainer?.alive || !yingtuHasAnyCard(gainer) || recipientIdx === undefined) return
    state.pendingResponseQueue.push({
        type: ResponseType.TRICK_TARGET_CARD_PICK,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'chengui_yingtu', label: '营图', trickType: 'steal',
            noJudge: true,
            targetIndex: gainerIdx,
            chengui_yingtu_recipientIndex: recipientIdx,
        },
    })
}

export function startZuojun(
    state: GameState,
    owner: GeneralInstance,
    target: GeneralInstance,
): { error: string } | void {
    if (!target.alive) return { error: '目标无效' }
    owner.zuojunPhaseKey = currentPhaseKey(state)
    owner.skillsUsedThisTurn.push('jushou_mou_zuojun')
    const drawn = drawForGeneral(state, target, 3)
    target.hand.push(...drawn)
    addLog(state, `【${getGeneralName(owner)}】【佐军】令【${getGeneralName(target)}】摸${drawn.length}张牌`)
    if (drawn.length === 0) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, target),
        context: {
            skillId: 'jushou_mou_zuojun_choose', skillName: '佐军',
            description: '选择一项',
            options: [
                { action: 'tag', label: '直到其下个回合结束，不能使用这些牌且不计入手牌上限' },
                { action: 'use', label: '失去1点体力，摸一张牌并使用这四张牌中的任意张牌（不计入次数限制）' },
            ],
            jushou_mou_zuojun_drawnIds: drawn.map(c => c.id),
        },
    })
}

export const chooseZuojunTarget: ResponseHandler = (state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (data.action === 'decline') return
    const target = data.targetIndex === undefined ? undefined : state.generals[data.targetIndex]
    if (!target?.alive) return
    return startZuojun(state, general, target)
}

export const chooseZuojunOption: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const action = data.action as string | undefined
    state.pendingResponseQueue.shift()
    if (action !== 'tag' && action !== 'use') return
    const drawnIds = ((ctx.jushou_mou_zuojun_drawnIds as string[] | undefined) ?? [])
        .filter(id => general.hand.some(c => c.id === id))
    if (action === 'tag') {
        general.zuojunSkipTurn = state.turnSerial
        for (const c of general.hand) {
            if (drawnIds.includes(c.id)) c.zuojunTagged = true
        }
        addLog(state, `【${getGeneralName(general)}】【佐军】这些牌直到其下个回合结束不能使用，且不计入手牌上限`)
        return
    }
    loseHp(state, general, 1)
    if (!general.alive) return
    const extra = drawForGeneral(state, general, 1)
    general.hand.push(...extra)
    const useIds = [...drawnIds, ...extra.map(c => c.id)]
    addLog(state, `【${getGeneralName(general)}】【佐军】失去1点体力，摸一张牌并使用此次摸到的牌`)
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            autoExecute: true, skillId: 'jushou_mou_zuojun_use_next',
            skillName: '佐军', description: '使用此次摸到的牌',
            jushou_mou_zuojun_useIds: useIds,
        },
    })
}

import { borrowHolderCandidates, virtualTrickTargetCandidates, virtualTrickUsable } from './skill-candidates'
import { equipCountOf, gainArmorPoints, reduceMaxHp } from './base'
import { chooseQingxiTarget } from './skill-asks-branches'
export { executeQingxi, chooseQingxiTarget, chooseJinmieTarget, executeJinmie, xiongjinLostHp, confirmXiongjinSelf, confirmXiongjinOther, confirmBaoxi, pickBaoxiCard, chooseBaoxiTarget, confirmXinchuan, chooseXinchuanTarget, pickXinchuanDiscard, chooseVirtualTrickSingleTarget, chooseVirtualTrickHolder, applyJinjinCards, chooseJinjinName, chooseJinjinCards, chooseJinjinReturnTarget, SHIJI_TRICK_NAMES, confirmShiji, pickShijiCard, confirmSilun, pickSilunCard, chooseSilunPlace, chooseSilunField, confirmWeicheng, chooseDaoshuTarget, pickDaoshuGive, confirmFuning, pickFuningDiscard, chooseBingjiCard, chooseBingjiTarget, confirmTongxie, chooseTongxieTargets, confirmTongxieDamage, confirmXianying, pickXianyingDiscard, maybeXianyingEnd, confirmXianyingEnd, chooseXianyingEndTarget, chooseXianyingEndHolder, finishXianyingEnd, consumeTuishiBuff, chooseXiaofanResponse, xiaofanAfter, chooseXiaofanCard, chooseXiaofanTarget, chooseXiaofanHolder, lingshuNoDamageThisTurn, confirmLingshuPick, confirmWankang, applyDongxuForm, confirmDongxuPierce, confirmWuguotaiBuyi } from './skill-asks-branches'
export { equipCountOf, gainArmorPoints, reduceMaxHp } from './base'
export { borrowHolderCandidates, virtualTrickTargetCandidates, virtualTrickUsable } from './skill-candidates'

// takeCardFromArea 2026-12-09 下移到 skill-primitives：技能包要 import 它，
// 经 skill-asks 会连成 包 → skill-asks → index → 包 的环；本文件内部仍在用，故 import + 再导出。
import { takeCardFromArea } from './skill-primitives'
export { takeCardFromArea }

// 以下响应处理器实现于本模块：由本模块求值时自登记，避免集中到 skill-wiring.ts
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'lukai_xuanzhu_place', chooseXuanzhuPlace)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'lukai_xuanzhu_name', chooseXuanzhuName)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'lukai_xuanzhu_slash_target', chooseXuanzhuSlashTarget)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'lukai_xuanzhu_trick_target', chooseXuanzhuTrickTarget)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'lukai_xuanzhu_holder', chooseXuanzhuHolder)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'lukai_xuanzhu_victim', chooseXuanzhuVictim)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'lukai_xuanzhu_discard', chooseXuanzhuDiscard)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'xizheng_wenkan_targets', chooseWenkanTargets)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'xizheng_wenkan_discard', pickWenkanDiscard)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhongyan_bolan', confirmBolan)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhongyan_bolan_pick', pickBolanSkill)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhouchu_yilie_pick', confirmZhouchuYiliePick)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'lusu_jie_haoshi_guard', confirmLusuJieHaoshiGuard)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'liyan_duliang_choice', confirmLiyanDuliangChoice)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'liyan_fuhan', confirmLiyanFuhan)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'liyan_fuhan_pick', confirmLiyanFuhanPick)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'liyan_fuhan_gain', confirmLiyanFuhanSkill)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'liyan_yongsi_discard', confirmLiyanYongsiDiscard)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'lifeng_shuliang_draw', confirmLifengShuliangDraw)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'feiyi_hezhong_mode', confirmFeiyiHezhongMode)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'feiyi_hezhong', confirmFeiyiHezhong)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'caomao_qianlong', confirmCaomaoQianlong)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'caomao_juetao', confirmCaomaoJuetao)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'pangtong_sp_guolun_swap', confirmPangtongSpGuolunSwap)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'caiwenji_jie_duanchang', confirmCaiwenjiJieDuanchang)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'lvmeng_jie_botu', confirmLvmengJieBotu)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'lukang_zhuwei_buff', confirmLukangZhuweiBuff)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'lukang_zhuwei', confirmLukangZhuwei)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'lukang_keshou', confirmLukangKeshou)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'lvbu_jing_zhanshen', confirmLvbuJingZhanshen)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'caiwenji_jie_beige', confirmCaiwenjiJieBeige)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'dongcheng_chengzhao', confirmDongchengChengzhao)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'guanping_jie_longyin', confirmGuanpingLongyin)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'xushu_zhuhai', confirmXushuZhuhai)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'xushu_zhuhai_choice', confirmXushuZhuhaiChoice)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'xushu_zhuhai_pick', confirmXushuZhuhaiPick)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhoutai_fenji', confirmZhoutaiFenji)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'luzhi_qingzhong', confirmLuzhiQingzhong)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'dengzhi_xiuhao', confirmDengzhiXiuhao)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'menghuo_sp_panqin', confirmMenghuoSpPanqin)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'menghuo_sp_manwang_item', confirmMenghuoSpManwangItem)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'yujin_mou_xiayuan', confirmYujinMouXiayuan)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'yujin_mou_jieyue', confirmYujinMouXiayuan)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'jiangqin_jianyi', confirmJiangqinJianyi)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'guojia_tiandu', confirmGuojiaTiandu)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'guojia_jie_tiandu', confirmGuojiaTiandu)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'xizhicai_tiandu', confirmGuojiaTiandu)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'lvbu_jie_liyu', confirmLvbuJieLiyu)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'qiaozhou_xingbu', confirmQiaozhouXingbu)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'liuyan_tuyi', confirmLiuyanTuyi)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'lisu_kuizhu', confirmLisuKuizhu)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'lisu_kuizhu_discard', pickLisuKuizhuDiscard)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'lisu_kuizhu_gain', pickLisuKuizhuGain)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'lisu_kuizhu_option', confirmLisuKuizhuOption)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'lisu_lixun_discard', pickLisuLixunDiscard)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'lvfan_diaodu', confirmLvfanDiaodu)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'lvfan_diaodu_use', confirmLvfanDiaoduUse)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'lvfan_diancai', confirmLvfanDiancai)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'sunshao_bizheng', confirmSunshaoBizheng)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'wuyan_lanjiang', confirmWuyanLanjiang)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'yangzhong_zu_juetu_discard', pickJueTuDiscard)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'lvfan_diaodu', pickLvfanDiaodu)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'sunshao_bizheng_discard', pickSunshaoBizhengDiscard)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'xiaoqiao_jie_tianxiang', pickJieTianxiangCard)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'fazheng_jie_xuanhuo', pickJieXuanhuoGive)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'sunquan_shen_yuheng', pickSunquanShenYuheng)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'sunquan_shen_dianli', confirmSunquanShenDianli)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'chengui_yingtu', confirmYingtu)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'jushou_mou_zuojun_choose', chooseZuojunOption)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'jushou_mou_zuojun', chooseZuojunTarget)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'xuyou_sp_qingxi', chooseQingxiTarget)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'jianggan_mou_mingfang_choose', chooseMingfangRevealTarget)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'jianggan_mou_mingfang_target', chooseMingfangTarget)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'jianggan_mou_mingfang_end', chooseMingfangEndTarget)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'caoren_mou_jushou', pickCaorenMouJushouCard)

// 周处善断：确认选项后的四种分支结算
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhouchu_shanduan_draw', (state, general, pending, data) => confirmShanduanChoice(state, general, pending, data, 'draw'))
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhouchu_shanduan_range', (state, general, pending, data) => confirmShanduanChoice(state, general, pending, data, 'action'))
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhouchu_shanduan_sha', (state, general, pending, data) => confirmShanduanChoice(state, general, pending, data, 'action'))
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhouchu_shanduan_limit', (state, general, pending, data) => confirmShanduanChoice(state, general, pending, data, 'discard'))
