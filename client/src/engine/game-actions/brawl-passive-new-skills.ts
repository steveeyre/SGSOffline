import { enterDiscardPile } from './card-loss-hooks'
/**
 * 乱斗池 · 轮次 / 阶段 / 牌区状态触发与标记技能。
 * 技能文本以 generals.ts 为准。
 */
import {
    BasicCardName, Card, CardCategory, CardSuit, EquipSlot, GameState, GeneralInstance,
    ResponseType, TrickCardName, TrickType, TurnPhase,
} from 'sgsoffline-shared'
import { addFx, addLog, getActiveGeneral, getAttackRange } from '../game-state'
import { getGeneralName, getSkillDefById } from '../generals'
import { randomInt } from '../rng'
import { cardFullName, isSlashName } from '../card-utils'
import { isSkillOrdinaryTrickCard } from '../cards'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler, type SkillHandler } from '../skill-registry'
import { pendingCtx, skillPendingCtx } from '../pending-context'
import { registerCardStateSyncHook } from './card-state-sync-hooks'
import { registerCardDeclaredHook, registerCardUsedHook } from './card-used-hooks'
import { registerDamageAftershock } from './damage-aftershock'
import { registerDyingQueueHook, registerDyingStartHook } from './dying-hooks'
import { clearDyingRescuePrompts } from './dying'
import { engineDeps } from './generals-shared'
import { askChooseTarget, askSkill, dealDamage, currentPhaseKey, loseHp, drawToHand } from './damage'
import { continueFromPrepPhase, enterDiscardPhaseOrSkip } from '../turn-manager'
import { askPickCard } from './skill-primitives'
import { applyFieldMove, cardKeepValue, clearCentralMark, currentRound, detachCardFromHandOrEquip, discardCardsOf, drinkVirtualWine, findCardInHandOrEquip, getCentralCards, getDiscardPileCards, hasSkill, indexOfGeneral, markCentralCard, movableFieldCards, recoverHp, registerHealPreHook, tryResetChain, equipCountOf } from './base'
import { registerDamageModifyHook } from './damage-modify-hooks'
import { isDamageCard } from './card-play-tail'
import { finishDrawPhaseTail, runDrawPhaseEndSkills } from '../turn-phase-flow'
import { noteSkillUsesReset } from '../rule-reconciler'

const CHENSHI_QINGBEI = 'chenshi_qingbei'
const LINGLIE_SHOUHU = 'linglie_shouhu'
const LINGLIE_NINGZHUN = 'linglie_ningzhun'
const ZHANGRANG_XING_DUHAI = 'zhangrang_xing_duhai'
const DUYU_SP_QINGSHI = 'duyu_sp_qingshi'
const LIUYONG_FENGXIANG = 'liuyong_fengxiang'
const XUELINGYUN_XIALEI = 'xuelingyun_xialei'
const XUELINGYUN_ANZHI = 'xuelingyun_anzhi'
const ZHANGXUAN_TONGLI = 'zhangxuan_tongli'
const ZHANGXUAN_SHEZANG = 'zhangxuan_shezang'
const XUNXU_DIYIN = 'xunxu_diyin'
const RENWAN_RENSHUANG = 'renwan_renshuang'

const SUITS: string[] = [CardSuit.SPADE, CardSuit.CLUB, CardSuit.HEART, CardSuit.DIAMOND]

function othersAlive(state: GameState, self: GeneralInstance): GeneralInstance[] {
    return state.generals.filter(g => g.alive && g !== self)
}

function ownedCardsOf(g: GeneralInstance): Card[] {
    return [...g.hand, ...Object.values(g.equip).filter((c): c is Card => !!c)]
}

function isRedSuit(suit: string): boolean {
    return suit === CardSuit.HEART || suit === CardSuit.DIAMOND
}

/** 角色拥有的牌 id（手牌 / 装备区）；判定区的牌不属于角色，不计入失去牌 */
function allOwnedIds(g: GeneralInstance): Set<string> {
    const s = new Set<string>()
    for (const c of g.hand) s.add(c.id)
    for (const c of Object.values(g.equip)) if (c) s.add(c.id)
    return s
}

// ═════════════════════════════════════════════════════════════
// 陈式 · 擎北
// ═════════════════════════════════════════════════════════════

const ASK_CHENSHI_QINGBEI = 'chenshi_qingbei_suit'

export function maybeChenshiQingbeiRoundStart(state: GameState): void {
    const round = currentRound(state)
    for (const g of state.generals) {
        if (!g.alive || !hasSkill(g, CHENSHI_QINGBEI)) continue
        if (g.chenshiQingbeiRound === round) continue
        g.chenshiQingbeiRound = round
        g.chenshiQingbeiSuits = []
        askSkill(state, g, ASK_CHENSHI_QINGBEI, '擎北',
            '每轮开始：选择任意种本轮不能使用的花色（可多选，至少一种）',
            {
                multiSelect: true,
                mandatory: true,
                options: [
                    { action: CardSuit.SPADE, label: '♠ 黑桃' },
                    { action: CardSuit.CLUB, label: '♣ 梅花' },
                    { action: CardSuit.HEART, label: '♥ 红桃' },
                    { action: CardSuit.DIAMOND, label: '♦ 方块' },
                ],
                chenshi_qingbei_owner: indexOfGeneral(state, g),
            },
            false,
        )
    }
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_CHENSHI_QINGBEI, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, CHENSHI_QINGBEI)
    const owner = state.generals[ctx.chenshi_qingbei_owner ?? -1] ?? general
    const rawActions = (data as { actions?: unknown; action?: unknown }).actions
    const rawList = Array.isArray(rawActions)
        ? rawActions.map(String)
        : typeof (data as { action?: unknown }).action === 'string' ? [String((data as { action?: unknown }).action)] : []
    const picked = [...new Set(rawList.filter(s => SUITS.includes(s)))]
    if (picked.length === 0) return { error: '【擎北】须至少选择一种花色' }
    state.pendingResponseQueue.shift()
    owner.chenshiQingbeiSuits = picked
    addLog(state, `【${getGeneralName(owner)}】【擎北】选择本轮不能使用的花色：${picked.map(s => `「${s}」`).join('、')}`)
}) as ResponseHandler)

// ═════════════════════════════════════════════════════════════
// 凌烈 · 凝准
// ═════════════════════════════════════════════════════════════

const ASK_LINGLIE_NINGZHUN = 'linglie_ningzhun_option'

function linglieMovableSourceIndices(state: GameState): number[] {
    const alive = state.generals.map((g, i) => ({ g, i })).filter(({ g }) => g.alive)
    return alive
        .filter(({ g }) => alive.some(({ g: other }) => other !== g && movableFieldCards(g, other).length > 0))
        .map(({ i }) => i)
}

function finishLinglieNingzhunOption(state: GameState, owner: GeneralInstance, action: string): void {
    const used = [...(owner.linglieNingzhunUsed ?? [])]
    if (!used.includes(action)) used.push(action)
    if (used.length >= 2) {
        owner.linglieNingzhunUsed = []
        addLog(state, `【${getGeneralName(owner)}】【凝准】已执行两个选项，复原此技能`)
        noteSkillUsesReset(state, owner, LINGLIE_NINGZHUN)
    } else {
        owner.linglieNingzhunUsed = used
    }
}

function maybeLinglieNingzhunAfterCard(state: GameState, general: GeneralInstance): void {
    if (!hasSkill(general, LINGLIE_NINGZHUN)) return
    const turn = state.turnSerial ?? 0
    if (general.linglieNingzhunTurn !== turn) {
        general.linglieNingzhunTurn = turn
        general.linglieNingzhunUsed = []
        general.linglieNingzhunCount = 0
    }
    const usedCount = general.cardsUsedThisTurn ?? 0
    if (usedCount < 2 || usedCount % 2 !== 0) return
    if ((general.linglieNingzhunCount ?? 0) === usedCount) return
    const used = general.linglieNingzhunUsed ?? []
    const opts: Array<{ action: string; label: string }> = []
    if (!used.includes('1')) opts.push({ action: '1', label: '攻击范围-1' })
    if (!used.includes('2')) opts.push({ action: '2', label: '攻击范围+1' })
    if (!used.includes('3') && linglieMovableSourceIndices(state).length > 0) {
        opts.push({ action: '3', label: '移动场上的一张牌' })
    }
    if (opts.length === 0) return
    general.linglieNingzhunCount = usedCount
    askSkill(state, general, ASK_LINGLIE_NINGZHUN, '凝准',
        `本回合累计使用${usedCount}张牌，选择一项：${opts.map(o => o.label).join(' / ')}`,
        {
            options: opts,
            linglie_ningzhun_owner: indexOfGeneral(state, general),
        },
        false,
    )
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_LINGLIE_NINGZHUN, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = skillPendingCtx(pending, LINGLIE_NINGZHUN)
    const ownerIdx = ctx.linglie_ningzhun_owner ?? indexOfGeneral(state, general)
    const owner = state.generals[ownerIdx] ?? general
    const action = String((data as { action?: string }).action ?? '')
    if (!['1', '2', '3'].includes(action)) return
    const used = [...(owner.linglieNingzhunUsed ?? [])]
    if (used.includes(action)) return
    if (action === '1') {
        owner.linglieNingzhunRange = (owner.linglieNingzhunRange ?? 0) - 1
        addLog(state, `【${getGeneralName(owner)}】【凝准】攻击范围-1`)
        finishLinglieNingzhunOption(state, owner, action)
    } else if (action === '2') {
        owner.linglieNingzhunRange = (owner.linglieNingzhunRange ?? 0) + 1
        addLog(state, `【${getGeneralName(owner)}】【凝准】攻击范围+1`)
        finishLinglieNingzhunOption(state, owner, action)
    } else {
        // 选项 3 由发动者本人依次选择来源角色、去向角色与具体场上牌，不再由引擎自动挑牌
        const cands = linglieMovableSourceIndices(state)
        if (cands.length === 0) return
        askChooseTarget(state, owner, 'linglie_ningzhun_src', '凝准',
            '选择要移动谁的一张场上牌', cands, { linglie_ningzhun_owner: ownerIdx })
    }
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'linglie_ningzhun_src', ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const cands = ctx.candidateIndices ?? []
    const idx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    if (idx === undefined || !cands.includes(idx)) return { error: '请选择一名有可移动场上牌的角色' }
    state.pendingResponseQueue.shift()
    const src = state.generals[idx]
    if (!src?.alive) return
    const ownerIdx = ctx.linglie_ningzhun_owner ?? indexOfGeneral(state, general)
    const destCands = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== idx && movableFieldCards(src, g).length > 0)
        .map(({ i }) => i)
    if (destCands.length === 0) return
    askChooseTarget(state, state.generals[ownerIdx] ?? general, 'linglie_ningzhun_dest', '凝准',
        `选择将【${getGeneralName(src)}】的场上牌移动到谁的区域`, destCands,
        { linglie_ningzhun_owner: ownerIdx, linglie_ningzhun_src: idx })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'linglie_ningzhun_dest', ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const cands = ctx.candidateIndices ?? []
    const idx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    if (idx === undefined || !cands.includes(idx)) return { error: '请选择一名合法的去向角色' }
    state.pendingResponseQueue.shift()
    const srcIdx = ctx.linglie_ningzhun_src ?? -1
    const src = state.generals[srcIdx]
    const dest = state.generals[idx]
    if (!src?.alive || !dest?.alive) return
    const ownerIdx = ctx.linglie_ningzhun_owner ?? indexOfGeneral(state, general)
    const cards = movableFieldCards(src, dest).sort((a, b) => cardKeepValue(b) - cardKeepValue(a))
    if (cards.length === 0) return
    askPickCard(state, state.generals[ownerIdx] ?? general, 'linglie_ningzhun_card', '凝准',
        `选择【${getGeneralName(src)}】的一张牌移动到【${getGeneralName(dest)}】`,
        {
            count: 1,
            candidateCardIds: cards.map(c => c.id),
            extra: { linglie_ningzhun_owner: ownerIdx, linglie_ningzhun_src: srcIdx, linglie_ningzhun_dest: idx },
        })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'linglie_ningzhun_card', ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const cardIds = (data.cardIds ?? []) as string[]
    if (cardIds.length !== 1) return { error: '请选择一张牌' }
    const cardId = cardIds[0]
    const allowed = ctx.candidateCardIds ?? []
    if (!allowed.includes(cardId)) return { error: '请选择一张可移动的场上牌' }
    state.pendingResponseQueue.shift()
    const ownerIdx = ctx.linglie_ningzhun_owner ?? indexOfGeneral(state, general)
    const owner = state.generals[ownerIdx] ?? general
    const ok = applyFieldMove(state, owner, ctx.linglie_ningzhun_src ?? -1,
        ctx.linglie_ningzhun_dest ?? -1, cardId, '凝准')
    if (!ok) return { error: '这张牌无法移动' }
    finishLinglieNingzhunOption(state, owner, '3')
}) as ResponseHandler)

// ═════════════════════════════════════════════════════════════// 星张让 · 蠹害
// ═════════════════════════════════════════════════════════════

const ASK_DUHAI_SUIT = 'zhangrang_xing_duhai_suit'

function addDuhaiMark(owner: GeneralInstance, victimIdx: number, suit: string): void {
    const map = owner.zhangrangXingDuhaiSuitsByOwner ?? {}
    const prev = map[String(victimIdx)] ?? []
    if (!prev.includes(suit)) map[String(victimIdx)] = [...prev, suit]
    owner.zhangrangXingDuhaiSuitsByOwner = map
}

registerCardDeclaredHook((state, user, _card, targets) => {
    for (const target of targets) {
        if (target === user || !target.alive || !hasSkill(target, ZHANGRANG_XING_DUHAI)) continue
        askSkill(state, target, ASK_DUHAI_SUIT, '蠹害',
            `【${getGeneralName(user)}】使用牌指定你为目标：选择一种花色，令其获得此花色的“蠹”标记`,
            {
                options: SUITS.map(s => ({ action: s, label: `花色 ${s}` })),
                zhangrang_xing_duhai_owner: indexOfGeneral(state, target),
                zhangrang_xing_duhai_user: indexOfGeneral(state, user),
            },
            false,
        )
    }
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_DUHAI_SUIT, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = skillPendingCtx(pending, ZHANGRANG_XING_DUHAI)
    const owner = state.generals[ctx.zhangrang_xing_duhai_owner ?? -1] ?? general
    const user = state.generals[ctx.zhangrang_xing_duhai_user ?? -1]
    const suit = String((data as { action?: string }).action ?? '')
    if (!user?.alive || !SUITS.includes(suit)) return
    addDuhaiMark(owner, indexOfGeneral(state, user), suit)
    addLog(state, `【${getGeneralName(owner)}】【蠹害】令【${getGeneralName(user)}】获得「${suit}」蠹标记`)
}) as ResponseHandler)

// ═════════════════════════════════════════════════════════════
// SP杜预 · 倾势
// ═════════════════════════════════════════════════════════════

const ASK_QINGSHI_CONFIRM = 'duyu_sp_qingshi_confirm'

registerCardDeclaredHook((state, general, card, targets) => {
    if (!hasSkill(general, DUYU_SP_QINGSHI)) return
    if (general !== getActiveGeneral(state)) return
    if (!isSlashName(String(card.name)) && card.category !== CardCategory.TRICK) return
    if (targets.length < 2) return
    const used = general.cardsUsedThisTurn ?? 0
    if (used !== general.hand.length) return
    if (general.duyuSpQingshiTurn === used && card.id) return
    const victim = targets.find((t, i) => i > 0 && t !== general && t.alive)
    if (!victim) return
    general.duyuSpQingshiTurn = used
    askSkill(state, general, ASK_QINGSHI_CONFIRM, '倾势',
        `此牌为你本回合第${used}张牌（手牌数${general.hand.length}）：你可以对【${getGeneralName(victim)}】造成1点伤害`,
        {
            options: [
                { action: 'confirm', label: `对【${getGeneralName(victim)}】造成1点伤害` },
                { action: 'decline', label: '不发动' },
            ],
            duyu_sp_qingshi_owner: indexOfGeneral(state, general),
            duyu_sp_qingshi_target: indexOfGeneral(state, victim),
        },
        false,
    )
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_QINGSHI_CONFIRM, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = skillPendingCtx(pending, DUYU_SP_QINGSHI)
    const owner = state.generals[ctx.duyu_sp_qingshi_owner ?? -1] ?? general
    const target = state.generals[ctx.duyu_sp_qingshi_target ?? -1]
    if (String((data as { action?: string }).action ?? '') !== 'confirm') return
    if (!owner?.alive || !target?.alive) return
    dealDamage(state, owner, target, 1)
    addLog(state, `【${getGeneralName(owner)}】【倾势】对【${getGeneralName(target)}】造成1点伤害`)
}) as ResponseHandler)

// ═════════════════════════════════════════════════════════════
// 刘永 · 封乡（①标记变化；②受伤后）
// ═════════════════════════════════════════════════════════════

function liuyongUniqueXiTop(state: GameState): number {
    let max = 0
    let top = -1
    let ties = 0
    state.generals.forEach((g, i) => {
        if (!g.alive) return
        const n = g.hand.filter(c => c.liuyongXi).length
        if (n > max) { max = n; top = i; ties = 1 } else if (n === max && n > 0) { ties++ }
    })
    return max > 0 && ties === 1 ? top : -1
}

registerDamageAftershock('afterDamage', 220, (ctx) => {
    const { state, target } = ctx
    if (!target.alive || !hasSkill(target, LIUYONG_FENGXIANG)) return
    const top = liuyongUniqueXiTop(state)
    if (top >= 0) {
        const winner = state.generals[top]
        if (winner?.alive) {
            recoverHp(state, winner, 1)
            addLog(state, `【${getGeneralName(target)}】【封乡】“隙”唯一最多的【${getGeneralName(winner)}】回复1点体力`)
        }
    } else {
        const n = drawToHand(state, target, 1)
        addLog(state, `【${getGeneralName(target)}】【封乡】不存在“隙”唯一最多的角色，摸${n.length}张牌`)
    }
})

// ═════════════════════════════════════════════════════════════
// 张璇 · 同礼 / 奢葬
// ═════════════════════════════════════════════════════════════

const ASK_TONGLI_CONFIRM = 'zhangxuan_tongli_confirm'
const ASK_SHEZANG_CONFIRM = 'zhangxuan_shezang_confirm'

registerCardDeclaredHook((state, general, card, targets) => {
    if (!hasSkill(general, ZHANGXUAN_TONGLI)) return
    if (state.turnPhase !== TurnPhase.ACTION) return
    const phaseKey = currentPhaseKey(state)
    if (general.zhangxuanTongliPhaseKey !== phaseKey) {
        general.zhangxuanTongliPhaseKey = phaseKey
        general.zhangxuanTongliCount = 0
    }
    general.zhangxuanTongliCount = (general.zhangxuanTongliCount ?? 0) + 1
    const x = new Set(general.hand.map(c => c.suit)).size
    if (x <= 0 || general.zhangxuanTongliCount !== x) return
    if (general.zhangxuanTongliAskedCardId === card.id) return
    const aliveTargets = targets.filter(t => t !== general && t.alive).map(t => indexOfGeneral(state, t))
    if (aliveTargets.length === 0) return
    general.zhangxuanTongliAskedCardId = card.id
    askSkill(state, general, ASK_TONGLI_CONFIRM, '同礼',
        `本阶段已使用${x}张牌且手牌有${x}种花色：令${cardFullName(card)}效果额外执行${x}次？`,
        {
            options: [
                { action: 'confirm', label: `额外执行${x}次` },
                { action: 'decline', label: '不发动' },
            ],
            zhangxuan_tongli_owner: indexOfGeneral(state, general),
            zhangxuan_tongli_name: String(card.name),
            zhangxuan_tongli_targets: aliveTargets,
            zhangxuan_tongli_times: x,
        },
        false,
    )
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_TONGLI_CONFIRM, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = skillPendingCtx(pending, ZHANGXUAN_TONGLI)
    const owner = state.generals[ctx.zhangxuan_tongli_owner ?? -1] ?? general
    if (String((data as { action?: string }).action ?? '') !== 'confirm') return
    const name = String(ctx.zhangxuan_tongli_name ?? '')
    const times = ctx.zhangxuan_tongli_times ?? 0
    const targetIdxs = ctx.zhangxuan_tongli_targets ?? []
    if (!owner?.alive || times <= 0) return
    const isSlash = isSlashName(name)
    const isDamageTrick = name === TrickCardName.DUEL || name === TrickCardName.BARBARIANS
        || name === TrickCardName.ARROWS || name === TrickCardName.FIRE_ATTACK
    if (isSlash || isDamageTrick) {
        for (let n = 0; n < times; n++) {
            for (const ti of targetIdxs) {
                const t = state.generals[ti]
                if (t?.alive) dealDamage(state, owner, t, 1, undefined, { fromSlash: isSlash })
            }
        }
        addLog(state, `【${getGeneralName(owner)}】【同礼】令${name}效果额外执行${times}次`)
    } else if (name === String(BasicCardName.PEACH)) {
        recoverHp(state, owner, times)
        addLog(state, `【${getGeneralName(owner)}】【同礼】额外回复${times}点体力`)
    } else {
        const drawn = drawToHand(state, owner, times)
        addLog(state, `【${getGeneralName(owner)}】【同礼】额外执行${times}次，摸${drawn.length}张牌`)
    }
}) as ResponseHandler)

registerDyingStartHook(120, (state, dying) => {
    const round = currentRound(state)
    for (const owner of state.generals) {
        if (!owner.alive || !hasSkill(owner, ZHANGXUAN_SHEZANG)) continue
        if (owner.zhangxuanShezangRound === round) continue
        const active = getActiveGeneral(state)
        const actIdx = active ? indexOfGeneral(state, active) : -1
        const ownerIdx = indexOfGeneral(state, owner)
        const isSelf = dying === owner
        const isOthersInMyTurn = dying !== owner && actIdx === ownerIdx
        if (!isSelf && !isOthersInMyTurn) continue
        askSkill(state, owner, ASK_SHEZANG_CONFIRM, '奢葬',
            `${isSelf ? '你' : `【${getGeneralName(dying)}】`}进入濒死状态：每轮限一次，可从牌堆底依次获得每种花色的牌各一张？`,
            {
                options: [
                    { action: 'confirm', label: '从牌堆底获得每种花色各一张' },
                    { action: 'decline', label: '不发动' },
                ],
                zhangxuan_shezang_owner: ownerIdx,
            },
            false,
        )
    }
    return false
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_SHEZANG_CONFIRM, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = skillPendingCtx(pending, ZHANGXUAN_SHEZANG)
    const owner = state.generals[ctx.zhangxuan_shezang_owner ?? -1] ?? general
    if (!owner?.alive) return
    if (String((data as { action?: string }).action ?? '') !== 'confirm') return
    const round = currentRound(state)
    if (owner.zhangxuanShezangRound === round) return
    owner.zhangxuanShezangRound = round
    const got: Card[] = []
    for (const suit of SUITS) {
        for (let i = state.deck.length - 1; i >= 0; i--) {
            if (state.deck[i].suit === suit) {
                const [card] = state.deck.splice(i, 1)
                owner.hand.push(card)
                got.push(card)
                break
            }
        }
    }
    addLog(state, `【${getGeneralName(owner)}】【奢葬】从牌堆底依次获得${got.length}张牌（${got.map(cardFullName).join('、')}）`)
}) as ResponseHandler)

// ═════════════════════════════════════════════════════════════
// 荀勖 · 笛音（②受伤） / 任婉 · 纫霜
// ═════════════════════════════════════════════════════════════

registerDamageAftershock('afterDamage', 230, (ctx) => {
    const { state, target } = ctx
    if (!target.alive || !hasSkill(target, XUNXU_DIYIN)) return
    const sameHp = state.generals.filter(g => g.alive && g.hp === target.hp)
    for (const g of sameHp) drawToHand(state, g, 1)
    addLog(state, `【${getGeneralName(target)}】【笛音】体力值等于其的角色各摸一张牌（${sameHp.length}名）`)
})

// 暗织：受到伤害后也可发动
registerDamageAftershock('afterDamage', 240, (ctx) => {
    const { state, target, amount } = ctx
    if (amount <= 0 || !target.alive || !hasSkill(target, XUELINGYUN_ANZHI)) return
    const turn = state.turnSerial ?? 0
    if (target.xuelingyunAnzhiDisabledTurn === turn) return
    // 复用暗织的判定逻辑；用独立阶段键避免与出牌阶段重复
    const phaseKey = `${currentPhaseKey(state)}:hurt`
    if (target.xuelingyunAnzhiPhaseKey === phaseKey) return
    target.xuelingyunAnzhiPhaseKey = phaseKey
    if (state.deck.length === 0) return
    const top = state.deck.shift()!
    enterDiscardPile(state, top)
    markCentralCard(state, top)
    addLog(state, `【${getGeneralName(target)}】【暗织】受到伤害后判定：${cardFullName(top)}`)
    if (isRedSuit(top.suit)) {
        target.xuelingyunXialeiCount = 0
        addLog(state, `【${getGeneralName(target)}】【暗织】判定为红色，重置【霞泪】次数`)
        return
    }
    target.xuelingyunAnzhiDisabledTurn = turn
    const active = getActiveGeneral(state)
    const cands = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== indexOfGeneral(state, target)
            && (!active || i !== indexOfGeneral(state, active)))
        .map(({ i }) => i)
    if (cands.length === 0) return
    askChooseTarget(state, target, 'xuelingyun_anzhi_black_target', '暗织',
        '选择一名角色（当前回合角色除外），其获得本回合进入弃牌堆的两张牌', cands, {
            xuelingyun_anzhi_owner: indexOfGeneral(state, target),
        }, true)
})

const ASK_RENSHUANG_CONFIRM = 'renwan_renshuang_confirm'

// ═════════════════════════════════════════════════════════════
// 霞泪 / 笛音① / 封乡① / 纫霜 的牌区同步钩子
// ═════════════════════════════════════════════════════════════

const ownedBaseline = new WeakMap<GameState, Map<number, Set<string>>>()
const discardBaseline = new WeakMap<GameState, Set<string>>()
const xialeiPending = new WeakSet<GameState>()

const ASK_XIALEI_PICK = 'xuelingyun_xialei_pick'

registerCardStateSyncHook((state) => {
    // 1) 凌烈狩虎：其他角色于本阶段进入攻击范围 → 视为未发动
    for (const g of state.generals) {
        if (!g.alive || !hasSkill(g, LINGLIE_SHOUHU)) continue
        const phaseKey = currentPhaseKey(state)
        if (g.linglieShouhuPhaseKey !== phaseKey) continue
        const out = g.linglieShouhuOutRange ?? []
        const entered = out.find(i => state.generals[i]?.alive
            && getAttackRange(g, state.generals[i], state.generals).inRange)
        if (entered !== undefined) {
            g.linglieShouhuPhaseKey = undefined
            noteSkillUsesReset(state, g, LINGLIE_SHOUHU)
            g.linglieShouhuOutRange = []
            addLog(state, `【${getGeneralName(g)}】【狩虎】有角色进入攻击范围，此技能视为未发动过`)
        }
    }

    // 2) 封乡①：隙唯一最多角色改变
    if (state.generals.some(g => g.alive && hasSkill(g, LIUYONG_FENGXIANG))) {
        const top = liuyongUniqueXiTop(state)
        for (const g of state.generals) {
            if (!g.alive || !hasSkill(g, LIUYONG_FENGXIANG)) continue
            if (g.liuyongFengxiangTop === undefined) {
                g.liuyongFengxiangTop = top
            } else if (g.liuyongFengxiangTop !== top) {
                g.liuyongFengxiangTop = top
                const drawn = drawToHand(state, g, 1)
                addLog(state, `【${getGeneralName(g)}】【封乡】“隙”唯一最多的角色改变，摸${drawn.length}张牌`)
            }
        }
    }

    // 3) 记录弃牌堆增量与新失去牌，处理霞泪 / 笛音①
    let prevDiscard = discardBaseline.get(state)
    if (!prevDiscard) {
        prevDiscard = new Set(state.discard.map(c => c.id))
        discardBaseline.set(state, prevDiscard)
    }
    const newDiscardCards = state.discard.filter(c => !prevDiscard!.has(c.id))
    discardBaseline.set(state, new Set(state.discard.map(c => c.id)))

    let prevMap = ownedBaseline.get(state)
    if (!prevMap) {
        prevMap = new Map()
        ownedBaseline.set(state, prevMap)
    }

    // 笛音①：累计失去七次牌后，获得下一张进入弃牌堆的牌
    for (const g of state.generals) {
        if (!g.alive || !hasSkill(g, XUNXU_DIYIN)) continue
        const gi = indexOfGeneral(state, g)
        const prevIds = prevMap.get(gi) ?? new Set<string>()
        const curIds = allOwnedIds(g)
        let lost = 0
        for (const id of prevIds) if (!curIds.has(id)) lost++
        if (lost > 0) {
            g.xunxuDiyinLostCount = (g.xunxuDiyinLostCount ?? 0) + lost
            while ((g.xunxuDiyinLostCount ?? 0) >= 7) {
                g.xunxuDiyinLostCount = (g.xunxuDiyinLostCount ?? 0) - 7
                g.xunxuDiyinPendingGain = true
                addLog(state, `【${getGeneralName(g)}】【笛音】累计失去七次牌，获得下一张进入弃牌堆的牌`)
            }
        }
        if (g.xunxuDiyinPendingGain && newDiscardCards.length > 0) {
            const picked = newDiscardCards[newDiscardCards.length - 1]
            const di = state.discard.findIndex(c => c.id === picked.id)
            if (di >= 0) {
                state.discard.splice(di, 1)
                g.hand.push(picked)
                g.xunxuDiyinPendingGain = false
                addLog(state, `【${getGeneralName(g)}】【笛音】获得进入弃牌堆的${cardFullName(picked)}`)
                discardBaseline.set(state, new Set(state.discard.map(c => c.id)))
            }
        }
    }

    // 霞泪：自己的红色牌进入弃牌堆
    for (const g of state.generals) {
        if (!g.alive || !hasSkill(g, XUELINGYUN_XIALEI)) continue
        const gi = indexOfGeneral(state, g)
        const prevIds = prevMap.get(gi) ?? new Set<string>()
        const curIds = allOwnedIds(g)
        const curSetForRed = new Set([...g.hand, ...Object.values(g.equip).filter((c): c is Card => !!c)]
            .filter(c => isRedSuit(c.suit)).map(c => c.id))
        const lostRed = [...prevIds].filter(id => !curSetForRed.has(id) && !curIds.has(id))
        const entered = lostRed.some(id => state.discard.some(c => c.id === id && isRedSuit(c.suit)))
        if (entered && !xialeiPending.has(state)) {
            const turn = state.turnSerial ?? 0
            if (g.xuelingyunXialeiTurn !== turn) {
                g.xuelingyunXialeiTurn = turn
                g.xuelingyunXialeiCount = 0
            }
            const count = g.xuelingyunXialeiCount ?? 0
            const x = Math.max(0, 3 - count)
            if (x > 0) {
                if (state.deck.length < x) {
                    // 牌堆不足时洗回弃牌堆由 drawForGeneral 保证；这里简单用现有牌堆顶
                }
                const peek = state.deck.slice(0, x)
                if (peek.length > 0) {
                    xialeiPending.add(state)
                    askPickCard(state, g, ASK_XIALEI_PICK, '霞泪',
                        `观看牌堆顶${peek.length}张牌，获得其中一张，其余置于牌堆底`,
                        {
                            count: 1,
                            mode: 'xuelingyun_xialei',
                            candidateCardIds: peek.map(c => c.id),
                            extra: {
                                xuelingyun_xialei_owner: gi,
                                xuelingyun_xialei_cards: peek.map(c => c.id),
                                xuelingyun_xialei_count: count,
                            },
                            immediate: false,
                        })
                }
            }
        }
    }

    // 更新手牌/装备/判定区基线
    for (const g of state.generals) {
        const gi = indexOfGeneral(state, g)
        const prevIds = prevMap.get(gi) ?? new Set<string>()
        const curIds = allOwnedIds(g)
        const lost = [...prevIds].filter(id => !curIds.has(id)).length
        if (lost > 0) {
            // 失去牌也供李? 无：只更新基线；笛音在上面已按差值记过
        }
        prevMap.set(gi, curIds)
    }

    // 4) 纫霜：体力值变为 1
    for (const g of state.generals) {
        if (!g.alive || !hasSkill(g, RENWAN_RENSHUANG)) continue
        if (g.hp !== 1) {
            if (g.renwanRenshuangLastHp !== undefined) g.renwanRenshuangLastHp = g.hp
            else g.renwanRenshuangLastHp = g.hp
            continue
        }
        if (g.renwanRenshuangLastHp === 1) continue
        g.renwanRenshuangLastHp = 1
        if (g.flipped) {
            g.flipped = false
            addFx(state, { kind: 'status', actor: state.generals.indexOf(g), statusChange: 'unflip' })
        }
        tryResetChain(state, g, '纫霜')
        addLog(state, `【${getGeneralName(g)}】【纫霜】体力值变为1，复原武将牌`)
        const round = currentRound(state)
        const key = `${round}:${TrickCardName.DRAW_TWO}`
        if ((g.renwanRenshuangRoundNames ?? []).includes(key)) continue
        askSkill(state, g, ASK_RENSHUANG_CONFIRM, '纫霜',
            '你可以视为使用一张普通锦囊牌（每种牌名每轮限一次）：视为使用【无中生有】？',
            {
                options: [
                    { action: 'confirm', label: '视为使用【无中生有】' },
                    { action: 'decline', label: '不发动' },
                ],
                renwan_renshuang_owner: indexOfGeneral(state, g),
            },
            false,
        )
    }
})

registerSkillResponse(ResponseType.SKILL_PICK_CARD, ASK_XIALEI_PICK, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, XUELINGYUN_XIALEI)
    const owner = state.generals[ctx.xuelingyun_xialei_owner ?? -1] ?? general
    const ids = (data.cardIds as string[] | undefined) ?? (data.cardId ? [String(data.cardId)] : [])
    const pickId = ids[0]
    const peekIds = ctx.xuelingyun_xialei_cards ?? []
    if (!pickId || !peekIds.includes(pickId)) return { error: '请从观看的牌中选择一张' }
    state.pendingResponseQueue.shift()
    xialeiPending.delete(state)
    if (!owner?.alive) return
    const picked: Card[] = []
    const rest: Card[] = []
    for (const id of peekIds) {
        const idx = state.deck.findIndex(c => c.id === id)
        if (idx < 0) continue
        const [c] = state.deck.splice(idx, 1)
        if (id === pickId) picked.push(c)
        else rest.push(c)
    }
    for (const c of picked) owner.hand.push(c)
    for (const c of rest) state.deck.push(c)
    owner.xuelingyunXialeiCount = (ctx.xuelingyun_xialei_count ?? 0) + 1
    owner.xuelingyunXialeiTurn = state.turnSerial ?? 0
    addLog(state, `【${getGeneralName(owner)}】【霞泪】观看牌堆顶${peekIds.length}张牌，获得${picked.map(cardFullName).join('、')}，其余置于牌堆底`)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_RENSHUANG_CONFIRM, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = skillPendingCtx(pending, RENWAN_RENSHUANG)
    const owner = state.generals[ctx.renwan_renshuang_owner ?? -1] ?? general
    if (!owner?.alive) return
    if (String((data as { action?: string }).action ?? '') !== 'confirm') return
    const round = currentRound(state)
    const key = `${round}:${TrickCardName.DRAW_TWO}`
    if ((owner.renwanRenshuangRoundNames ?? []).includes(key)) return
    owner.renwanRenshuangRoundNames = [...(owner.renwanRenshuangRoundNames ?? []), key]
    engineDeps().executeVirtualTrick(state, owner, TrickCardName.DRAW_TWO, CardSuit.HEART, 1,
        [indexOfGeneral(state, owner)], false)
    addLog(state, `【${getGeneralName(owner)}】【纫霜】视为使用【无中生有】`)
}) as ResponseHandler)

// ═════════════════════════════════════════════════════════════
// 回合开始清理 / 回合结束结算（由 turn-start-phase / turn-finish 调用）
// ═════════════════════════════════════════════════════════════

export function clearNewBatchTurnState(state: GameState): void {
    for (const g of state.generals) {
        g.linglieShouhuDistTargets = []
        g.linglieShouhuOutRange = []
        g.linglieNingzhunUsed = []
        g.linglieNingzhunCount = 0
        g.renwanJuanjiUsed = []
        g.renwanJuanjiCount = 0
        g.renwanJuanjiPhaseKey = undefined
        g.zhangrangTaoluanEndLoseHp = false
        g.zhangrangTaoluanDisabledTurn = undefined
        g.xuelingyunXialeiTurn = state.turnSerial ?? 0
        g.xuelingyunXialeiCount = 0
        g.zhangxuanTongliPhaseKey = undefined
        g.zhangxuanTongliCount = 0
        g.zhangxuanTongliAskedCardId = undefined
    }
}

export function newBatchTurnEnd(state: GameState): void {
    const active = getActiveGeneral(state)
    const activeIdx = active ? indexOfGeneral(state, active) : -1
    maybeZhujiSpChengyeTurnEnd(state)
    // 蠹害：该角色回合结束时，手牌中有与“蠹”花色相同的牌 → 失去对应花色数体力，移去这些花色
    for (const owner of state.generals) {
        if (!owner.alive || !hasSkill(owner, ZHANGRANG_XING_DUHAI)) continue
        const map = owner.zhangrangXingDuhaiSuitsByOwner ?? {}
        const key = String(activeIdx)
        const suits = map[key] ?? []
        if (suits.length === 0) continue
        const hitSuits = suits.filter(s => active?.hand.some(c => c.suit === s))
        if (hitSuits.length > 0 && active?.alive) {
            addLog(state, `【${getGeneralName(owner)}】【蠹害】结算【${getGeneralName(active)}】的蠹标记：${hitSuits.join('、')}`)
            // 失去对应花色数点体力（一次性失去，避免触发多次濒死弹窗）
            loseHp(state, active, hitSuits.length)
        }
        const remain = suits.filter(s => !hitSuits.includes(s))
        if (remain.length > 0) map[key] = remain
        else delete map[key]
        owner.zhangrangXingDuhaiSuitsByOwner = map
    }
    // 滔乱：本回合失效且回合结束失去1点体力
    for (const g of state.generals) {
        if (!g.alive || !g.zhangrangTaoluanEndLoseHp) continue
        g.zhangrangTaoluanEndLoseHp = false
        loseHp(state, g, 1)
        addLog(state, `【${getGeneralName(g)}】【滔乱】本回合结束时失去1点体力`)
    }
}

// 擎北② / 凝准：牌结算结束后
registerCardUsedHook((state, general, card) => {
    if (!general.alive) return
    if (hasSkill(general, CHENSHI_QINGBEI) && card.suit && card.suit !== CardSuit.NONE) {
        const x = (general.chenshiQingbeiSuits ?? []).length
        if (x > 0) {
            const drawn = drawToHand(state, general, x)
            addLog(state, `【${getGeneralName(general)}】【擎北】使用花色的手牌后摸${drawn.length}张牌`)
        }
    }
    maybeLinglieNingzhunAfterCard(state, general)
})

// ═════════════════════════════════════════════════════════════
// SP朱绩 · 事尊 / 承业 / ☆胆卫
// ═════════════════════════════════════════════════════════════

const ZHUJI_SP_SHIZUN = 'zhuji_sp_shizun'
const ZHUJI_SP_CHENGYE = 'zhuji_sp_chengye'
const ZHUJI_SP_DANWEI = 'zhuji_sp_danwei'
const ASK_ZHUJI_SHIZUN = 'zhuji_sp_shizun_choose'
const ASK_ZHUJI_SHIZUN_PICK = 'zhuji_sp_shizun_pick'
const ASK_ZHUJI_DANWEI = 'zhuji_sp_danwei_confirm'

function findCardById(state: GameState, id: string): Card | undefined {
    for (const c of state.discard) if (c.id === id) return c
    for (const c of state.deck) if (c.id === id) return c
    for (const g of state.generals) {
        const h = g.hand.find(c => c.id === id)
        if (h) return h
        for (const c of Object.values(g.equip)) if (c?.id === id) return c
        const j = (g.judgeZone ?? []).find(c => c.id === id)
        if (j) return j
    }
    return undefined
}

function cardFromShizunCtx(ctx: Record<string, any>, id: string): Card {
    const cat = String(ctx.zhuji_sp_shizun_card_category ?? CardCategory.BASIC) as CardCategory
    const card: Card = {
        id,
        name: String(ctx.zhuji_sp_shizun_card_name ?? BasicCardName.ATTACK) as Card['name'],
        suit: String(ctx.zhuji_sp_shizun_card_suit ?? CardSuit.NONE) as CardSuit,
        value: Number(ctx.zhuji_sp_shizun_card_value ?? 1),
        category: cat,
    }
    if (cat === CardCategory.TRICK) {
        card.trickType = String(ctx.zhuji_sp_shizun_card_trick_type ?? TrickType.INSTANT) as TrickType
    }
    if (ctx.zhuji_sp_shizun_card_nature) {
        card.nature = String(ctx.zhuji_sp_shizun_card_nature) as Card['nature']
    }
    return card
}

function shizunVirtualCopy(ctx: Record<string, any>, id: string): Card {
    const src = cardFromShizunCtx(ctx, id)
    return { ...src, id: `${id}_virt_${randomInt(1_000_000_000)}`, virtual: true }
}

function shizunCommit(state: GameState, owner: GeneralInstance): void {
    owner.zhujiSpShizunTurn = state.turnSerial ?? 0
    owner.zhujiSpShizunPending = false
}

function execShizunExtra(state: GameState, owner: GeneralInstance, card: Card, targetIdxs: number[]): void {
    const targets = targetIdxs.map(i => state.generals[i]).filter((g): g is GeneralInstance => !!g && g.alive)
    if (targets.length === 0) return
    card.zhujiSpShizunExtraDone = true
    const res = engineDeps().dispatchCardUse(state, owner, card, -1, targets)
    if (res && 'error' in res) addLog(state, `【${getGeneralName(owner)}】【事尊】额外结算未成立：${res.error}`)
    else addLog(state, `【${getGeneralName(owner)}】【事尊】令${cardFullName(card)}额外结算1次`)
}

function execShizunSelfUse(state: GameState, owner: GeneralInstance, ctx: Record<string, any>): void {
    const cardId = String(ctx.zhuji_sp_shizun_card_id ?? '')
    const vc = shizunVirtualCopy(ctx, cardId)
    const targets = ((ctx.zhuji_sp_shizun_targets as number[]) ?? [])
        .map(i => state.generals[i]).filter((g): g is GeneralInstance => !!g && g.alive)
    if (targets.length === 0) return
    const res = engineDeps().dispatchCardUse(state, owner, vc, -1, targets)
    if (res && 'error' in res) addLog(state, `【${getGeneralName(owner)}】【事尊】视为使用未成立：${res.error}`)
    else addLog(state, `【${getGeneralName(owner)}】【事尊】失去1点体力，视为使用${cardFullName(vc)}`)
}

function execShizunRedirect(state: GameState, owner: GeneralInstance, ctx: Record<string, any>): void {
    const cardId = String(ctx.zhuji_sp_shizun_card_id ?? '')
    const targetIdxs = (ctx.zhuji_sp_shizun_targets as number[]) ?? []
    const ownerIdx = indexOfGeneral(state, owner)
    for (const ti of targetIdxs) {
        if (ti === ownerIdx) continue
        const target = state.generals[ti]
        if (!target?.alive) continue
        const vc = shizunVirtualCopy(ctx, cardId)
        const res = engineDeps().dispatchCardUse(state, target, vc, -1, [owner])
        if (res && 'error' in res) addLog(state, `【${getGeneralName(owner)}】【事尊】${getGeneralName(target)}视为使用未成立：${res.error}`)
        else addLog(state, `【${getGeneralName(owner)}】【事尊】令【${getGeneralName(target)}】视为对其使用${cardFullName(vc)}`)
    }
}

registerCardUsedHook((state, user, card, targets) => {
    if (card.zhujiSpShizunAsked || card.zhujiSpShizunExtraDone) return
    const isBasic = card.category === CardCategory.BASIC
    const isNormalTrick = isSkillOrdinaryTrickCard(card)
    if (!isBasic && !isNormalTrick) return
    let targetIdxs = (targets ?? []).map(t => indexOfGeneral(state, t)).filter(i => i >= 0)
    if (targetIdxs.length === 0 && card.resolvedTargetIndices) targetIdxs = [...card.resolvedTargetIndices]
    for (const owner of state.generals) {
        if (!owner.alive || owner === user || !hasSkill(owner, ZHUJI_SP_SHIZUN)) continue
        const oi = indexOfGeneral(state, owner)
        if (targetIdxs.includes(oi)) continue
        const turn = state.turnSerial ?? 0
        if (owner.zhujiSpShizunTurn === turn || owner.zhujiSpShizunPending) continue
        owner.zhujiSpShizunPending = true
        card.zhujiSpShizunAsked = true
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: oi,
            context: {
                skillId: ASK_ZHUJI_SHIZUN,
                skillName: '事尊',
                description: `【${getGeneralName(user)}】的${cardFullName(card)}结算后：选择一项执行（每回合限一次）`,
                options: [
                    { action: 'extra', label: '弃置1张装备牌，令此牌额外结算1次' },
                    { action: 'selfUse', label: '失去1点体力，然后视为使用此牌' },
                    { action: 'redirect', label: '回复1点体力，然后令此牌目标视为对你使用此牌' },
                    { action: 'decline', label: '不发动' },
                ],
                zhuji_sp_shizun_owner: oi,
                zhuji_sp_shizun_card_id: card.id,
                zhuji_sp_shizun_card_name: String(card.name),
                zhuji_sp_shizun_card_suit: String(card.suit),
                zhuji_sp_shizun_card_value: card.value,
                zhuji_sp_shizun_card_category: String(card.category),
                zhuji_sp_shizun_card_trick_type: String(card.trickType ?? ''),
                zhuji_sp_shizun_card_nature: String(card.nature ?? ''),
                zhuji_sp_shizun_targets: targetIdxs,
            },
        })
        addLog(state, `【${getGeneralName(owner)}】可发动【事尊】`)
        break
    }
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_ZHUJI_SHIZUN, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = skillPendingCtx(pending, ZHUJI_SP_SHIZUN)
    const owner = state.generals[ctx.zhuji_sp_shizun_owner ?? -1] ?? general
    owner.zhujiSpShizunPending = false
    if (!owner?.alive) return
    const action = String((data as { action?: string }).action ?? 'decline')
    if (action === 'decline') {
        addLog(state, `【${getGeneralName(owner)}】【事尊】不发动`)
        return
    }
    if (action === 'extra') {
        const cands: string[] = []
        for (const c of owner.hand) if (c.category === CardCategory.EQUIPMENT) cands.push(c.id)
        for (const c of Object.values(owner.equip)) if (c) cands.push(c.id)
        if (cands.length === 0) {
            addLog(state, `【${getGeneralName(owner)}】【事尊】没有可弃置的装备牌`)
            return
        }
        askPickCard(state, owner, ASK_ZHUJI_SHIZUN_PICK, '事尊',
            '选择弃置一张装备牌，令此牌额外结算1次', {
                count: 1,
                mode: 'zhuji_sp_shizun_pick',
                candidateCardIds: cands,
                extra: {
                    zhuji_sp_shizun_owner: ctx.zhuji_sp_shizun_owner,
                    zhuji_sp_shizun_card_id: ctx.zhuji_sp_shizun_card_id,
                    zhuji_sp_shizun_card_name: ctx.zhuji_sp_shizun_card_name,
                    zhuji_sp_shizun_card_suit: ctx.zhuji_sp_shizun_card_suit,
                    zhuji_sp_shizun_card_value: ctx.zhuji_sp_shizun_card_value,
                    zhuji_sp_shizun_card_category: ctx.zhuji_sp_shizun_card_category,
                    zhuji_sp_shizun_card_trick_type: ctx.zhuji_sp_shizun_card_trick_type,
                    zhuji_sp_shizun_card_nature: ctx.zhuji_sp_shizun_card_nature,
                    zhuji_sp_shizun_targets: ctx.zhuji_sp_shizun_targets,
                },
                immediate: true,
            })
        return
    }
    if (action === 'selfUse') {
        shizunCommit(state, owner)
        loseHp(state, owner, 1)
        execShizunSelfUse(state, owner, ctx)
        return
    }
    if (action === 'redirect') {
        shizunCommit(state, owner)
        recoverHp(state, owner, 1)
        execShizunRedirect(state, owner, ctx)
    }
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, ASK_ZHUJI_SHIZUN_PICK, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, ZHUJI_SP_SHIZUN)
    const owner = state.generals[ctx.zhuji_sp_shizun_owner ?? -1] ?? general
    const ids = (data.cardIds as string[] | undefined) ?? (data.cardId ? [String(data.cardId)] : [])
    const pickId = ids[0]
    const hi = owner?.hand.findIndex(c => c.id === pickId) ?? -1
    const slot = owner ? Object.values(EquipSlot).find(s => owner.equip[s]?.id === pickId) : undefined
    if (!owner || !pickId || (hi < 0 && !slot)) return { error: '请选择一张装备牌弃置' }
    state.pendingResponseQueue.shift()
    let removed: Card | undefined
    if (hi >= 0) {
        ;[removed] = owner.hand.splice(hi, 1)
    } else if (slot) {
        removed = owner.equip[slot]!
        delete owner.equip[slot]
    }
    if (!removed) return
    discardCardsOf(state, owner, [removed])
    shizunCommit(state, owner)
    addLog(state, `【${getGeneralName(owner)}】【事尊】弃置装备${cardFullName(removed)}`)
    const cardId = String(ctx.zhuji_sp_shizun_card_id ?? '')
    const card = findCardById(state, cardId) ?? cardFromShizunCtx(ctx, cardId)
    execShizunExtra(state, owner, card, ctx.zhuji_sp_shizun_targets ?? [])
}) as ResponseHandler)

// 承业：每个回合结束时判定觉醒
export function maybeZhujiSpChengyeTurnEnd(state: GameState): void {
    for (const owner of state.generals) {
        if (!owner.alive || !hasSkill(owner, ZHUJI_SP_CHENGYE) || owner.awakened) continue
        if (owner.hp >= owner.maxHp) continue
        const mine = equipCountOf(owner)
        const otherMax = state.generals
            .filter(g => g.alive && g !== owner)
            .reduce((m, g) => Math.max(m, equipCountOf(g)), 0)
        if (mine > otherMax) continue
        owner.awakened = true
        owner.maxHp += 1
        recoverHp(state, owner, 1)
        let equipped = 0
        while (equipCountOf(owner) < otherMax) {
            const cands: Array<{ card: Card; fromDeck: boolean; idx: number }> = []
            state.deck.forEach((c, idx) => { if (c.category === CardCategory.EQUIPMENT) cands.push({ card: c, fromDeck: true, idx }) })
            getDiscardPileCards(state).forEach((c, idx) => { if (c.category === CardCategory.EQUIPMENT) cands.push({ card: c, fromDeck: false, idx }) })
            if (cands.length === 0) break
            const picked = cands[randomInt(cands.length)]
            const src = picked.fromDeck ? state.deck : state.discard
            const curIdx = src.findIndex(c => c.id === picked.card.id)
            if (curIdx >= 0) src.splice(curIdx, 1)
            const slot = picked.card.equipSlot ?? EquipSlot.WEAPON
            const old = owner.equip[slot]
            if (old) {
                delete owner.equip[slot]
                discardCardsOf(state, owner, [old])
            }
            owner.equip[slot] = picked.card
            equipped++
            addLog(state, `【${getGeneralName(owner)}】【承业】随机使用装备${cardFullName(picked.card)}`)
        }
        owner.acquiredSkills = [...new Set([...(owner.acquiredSkills ?? []), ZHUJI_SP_DANWEI])]
        addLog(state, `【${getGeneralName(owner)}】【承业】觉醒：加1点体力上限并回复1点体力，获得【胆卫】（随机使用${equipped}张装备）`)
    }
}

registerCardDeclaredHook((state, _user, card, targets) => {
    if (!targets.some(t => t?.alive)) return
    const targetCount = targets.filter(t => t?.alive).length
    for (const owner of state.generals) {
        if (!owner.alive || !hasSkill(owner, ZHUJI_SP_DANWEI)) continue
        if (!targets.includes(owner)) continue
        const turn = state.turnSerial ?? 0
        if (owner.zhujiSpDanweiTurn === turn) continue
        owner.zhujiSpDanweiTurn = turn
        const oi = indexOfGeneral(state, owner)
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: oi,
            context: {
                skillId: ASK_ZHUJI_DANWEI,
                skillName: '胆卫',
                description: `每回合首次成为${cardFullName(card)}的目标：摸${targetCount}张牌？`,
                options: [
                    { action: 'confirm', label: `摸${targetCount}张牌` },
                    { action: 'decline', label: '不发动' },
                ],
                zhuji_sp_danwei_owner: oi,
                zhuji_sp_danwei_target_count: targetCount,
            },
        })
        addLog(state, `【${getGeneralName(owner)}】可发动【胆卫】`)
    }
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_ZHUJI_DANWEI, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = skillPendingCtx(pending, ZHUJI_SP_DANWEI)
    const owner = state.generals[ctx.zhuji_sp_danwei_owner ?? -1] ?? general
    if (!owner?.alive) return
    if (String((data as { action?: string }).action ?? '') !== 'confirm') return
    const n = ctx.zhuji_sp_danwei_target_count ?? 0
    const drawn = drawToHand(state, owner, n)
    addLog(state, `【${getGeneralName(owner)}】【胆卫】摸${drawn.length}张牌`)
}) as ResponseHandler)

// ═════════════════════════════════════════════════════════════
// SP薛灵芸 · 思泣 / 巧织
// ═════════════════════════════════════════════════════════════

const XUELINGYUN_SP_SIQI = 'xuelingyun_sp_siqi'
const XUELINGYUN_SP_QIAOZHI = 'xuelingyun_sp_qiaozhi'
const ASK_SIQI_USE = 'xuelingyun_sp_siqi_use'
const ASK_SIQI_TARGET = 'xuelingyun_sp_siqi_target'

function siqiUsableCard(card: Card, state: GameState): boolean {
    if (card.category === CardCategory.EQUIPMENT) return true
    if (card.name === BasicCardName.PEACH) {
        return state.generals.some(g => g.alive && g.hp < g.maxHp)
    }
    return card.category === CardCategory.TRICK && card.name === TrickCardName.DRAW_TWO
}

function pushSiqiUse(state: GameState, owner: GeneralInstance, cardIds: string[], unusable: number, used: boolean): void {
    const usable = cardIds
        .map(id => state.deck.find(c => c.id === id))
        .filter((c): c is Card => !!c && siqiUsableCard(c, state))
    if (usable.length === 0) {
        if (used && unusable > 0) {
            const drawn = drawToHand(state, owner, unusable)
            addLog(state, `【${getGeneralName(owner)}】【思泣】摸其中无法使用的牌${drawn.length}张`)
        }
        return
    }
    // 受伤后触发 / 使用牌后的连续询问，都插队首，避免落在群伤余下目标之后
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, owner),
        context: {
            skillId: ASK_SIQI_USE,
            skillName: '思泣',
            description: '选择使用牌堆底亮出的牌，或结束本次结算',
            options: [
                ...usable.map(c => ({ action: `use:${c.id}`, label: `使用${cardFullName(c)}` })),
                { action: 'done', label: '结束' },
            ],
            xuelingyun_sp_siqi_owner: indexOfGeneral(state, owner),
            xuelingyun_sp_siqi_cards: cardIds,
            xuelingyun_sp_siqi_unusable: unusable,
            xuelingyun_sp_siqi_used: used,
        },
    })
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_SIQI_USE, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = skillPendingCtx(pending, XUELINGYUN_SP_SIQI)
    const owner = state.generals[ctx.xuelingyun_sp_siqi_owner ?? -1] ?? general
    if (!owner?.alive) return
    const action = String((data as { action?: string }).action ?? 'done')
    const cardIds = ctx.xuelingyun_sp_siqi_cards ?? []
    const unusable = ctx.xuelingyun_sp_siqi_unusable ?? 0
    const used = !!ctx.xuelingyun_sp_siqi_used
    if (action === 'done' || !action.startsWith('use:')) {
        if (used && unusable > 0) {
            const drawn = drawToHand(state, owner, unusable)
            addLog(state, `【${getGeneralName(owner)}】【思泣】摸其中无法使用的牌${drawn.length}张`)
        }
        return
    }
    const cardId = action.slice(4)
    if (!cardIds.includes(cardId) || !state.deck.some(c => c.id === cardId)) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, owner),
        context: {
            skillId: ASK_SIQI_TARGET,
            skillName: '思泣',
            description: '选择以此法使用此牌的目标（可改为一名其他角色）',
            options: [
                { action: 'self', label: '以原目标使用（自己）' },
                ...state.generals.map((g, i) => ({ g, i }))
                    .filter(({ g, i }) => g.alive && i !== indexOfGeneral(state, owner))
                    .map(({ g, i }) => ({ action: `target:${i}`, label: `目标改为【${getGeneralName(g)}】` })),
                { action: 'decline', label: '取消使用' },
            ],
            xuelingyun_sp_siqi_owner: indexOfGeneral(state, owner),
            xuelingyun_sp_siqi_cards: cardIds,
            xuelingyun_sp_siqi_unusable: unusable,
            xuelingyun_sp_siqi_card_id: cardId,
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_SIQI_TARGET, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = skillPendingCtx(pending, XUELINGYUN_SP_SIQI)
    const owner = state.generals[ctx.xuelingyun_sp_siqi_owner ?? -1] ?? general
    if (!owner?.alive) return
    const action = String((data as { action?: string }).action ?? 'decline')
    const cardIds = ctx.xuelingyun_sp_siqi_cards ?? []
    const unusable = ctx.xuelingyun_sp_siqi_unusable ?? 0
    const cardId = String(ctx.xuelingyun_sp_siqi_card_id ?? '')
    const remain = cardIds.filter(id => id !== cardId)
    if (action === 'decline') {
        // 取消使用也要把这一个候选移出本轮列表；否则会再次弹出同一张牌→取消的无限循环
        pushSiqiUse(state, owner, remain, unusable, false)
        return
    }
    let target = owner
    if (action.startsWith('target:')) {
        const ti = Number(action.slice(7))
        target = state.generals[ti]
    }
    if (!target?.alive) return
    const di = state.deck.findIndex(c => c.id === cardId)
    if (di < 0) return
    const card = state.deck[di]
    let applied = false
    if (card.category === CardCategory.EQUIPMENT) {
        state.deck.splice(di, 1)
        const slot = card.equipSlot ?? EquipSlot.WEAPON
        const old = target.equip[slot]
        if (old) { delete target.equip[slot]; discardCardsOf(state, target, [old]) }
        target.equip[slot] = card
        applied = true
        addLog(state, `【${getGeneralName(owner)}】【思泣】令【${getGeneralName(target)}】使用装备${cardFullName(card)}`)
    } else if (card.name === BasicCardName.PEACH) {
        if (target.hp >= target.maxHp) {
            pushSiqiUse(state, owner, remain, unusable, false)
            return
        }
        state.deck.splice(di, 1)
        recoverHp(state, target, 1)
        applied = true
        addLog(state, `【${getGeneralName(owner)}】【思泣】令【${getGeneralName(target)}】使用【桃】`)
    } else if (card.name === TrickCardName.DRAW_TWO) {
        state.deck.splice(di, 1)
        const drawn = drawToHand(state, target, 2)
        applied = true
        addLog(state, `【${getGeneralName(owner)}】【思泣】令【${getGeneralName(target)}】使用【无中生有】，摸${drawn.length}张牌`)
    }
    if (applied) pushSiqiUse(state, owner, remain, unusable, true)
}) as ResponseHandler)

registerDamageAftershock('afterDamage', 250, (ctx) => {
    const { state, target, amount } = ctx
    if (amount <= 0 || !target.alive || !hasSkill(target, XUELINGYUN_SP_SIQI)) return
    const revealed: Card[] = []
    for (let i = state.deck.length - 1; i >= 0 && revealed.length < 3; i--) {
        const c = state.deck[i]
        if (!isRedSuit(c.suit)) break
        revealed.unshift(c)
    }
    if (revealed.length === 0) return
    const usableCount = revealed.filter(c => siqiUsableCard(c, state)).length
    if (usableCount === 0) return
    const unusable = revealed.length - usableCount
    addLog(state, `【${getGeneralName(target)}】可发动【思泣】（牌堆底连续红牌${revealed.length}张）`)
    pushSiqiUse(state, target, revealed.map(c => c.id), unusable, false)
})

// 思泣①：红牌进弃牌堆后置于牌堆底；巧织：失去所得牌后恢复
const siqiOwnedBase = new WeakMap<GameState, Map<number, Set<string>>>()
const siqiDiscardBase = new WeakMap<GameState, Set<string>>()

registerCardStateSyncHook((state) => {
    let prevMap = siqiOwnedBase.get(state)
    if (!prevMap) { prevMap = new Map(); siqiOwnedBase.set(state, prevMap) }
    let prevDiscard = siqiDiscardBase.get(state)
    if (!prevDiscard) {
        prevDiscard = new Set(state.discard.map(c => c.id))
        siqiDiscardBase.set(state, prevDiscard)
    }
    const newDiscard = state.discard.filter(c => !prevDiscard!.has(c.id))
    for (const g of state.generals) {
        if (!g.alive || !hasSkill(g, XUELINGYUN_SP_SIQI)) continue
        const gi = indexOfGeneral(state, g)
        const prevIds = prevMap.get(gi) ?? new Set<string>()
        const curIds = allOwnedIds(g)
        for (const c of newDiscard) {
            if (!isRedSuit(c.suit)) continue
            if (!prevIds.has(c.id) || curIds.has(c.id)) continue
            const di = state.discard.findIndex(x => x.id === c.id)
            if (di >= 0) {
                const [moved] = state.discard.splice(di, 1)
                state.deck.push(moved)
                addLog(state, `【${getGeneralName(g)}】【思泣】将进入弃牌堆的红牌${cardFullName(moved)}置于牌堆底`)
            }
        }
    }
    for (const g of state.generals) {
        if (!g.alive || !hasSkill(g, XUELINGYUN_SP_QIAOZHI)) continue
        const id = g.xuelingyunSpQiaozhiGainedId
        if (!id) continue
        if (!allOwnedIds(g).has(id)) {
            g.xuelingyunSpQiaozhiGainedId = undefined
            addLog(state, `【${getGeneralName(g)}】【巧织】失去以此法获得的牌，此技能恢复`)
        }
    }
    for (const g of state.generals) {
        const gi = indexOfGeneral(state, g)
        prevMap.set(gi, allOwnedIds(g))
    }
    siqiDiscardBase.set(state, new Set(state.discard.map(c => c.id)))
})
// ═════════════════════════════════════════════════════════════
// 本批新增：孙翊 · 激峭 / 凶疑
// ═════════════════════════════════════════════════════════════

const SUNYI_JIQIAO = 'sunyi_jiqiao'
const SUNYI_XIONGYI = 'sunyi_xiongyi'

export function maybeSunyiJiqiaoActionStart(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, SUNYI_JIQIAO)) return
    if (state.deck.length === 0) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: SUNYI_JIQIAO,
            skillName: '激峭',
            description: `将牌堆顶${Math.min(general.maxHp, state.deck.length)}张牌置于武将牌上直到此阶段结束？`,
            options: [
                { action: 'confirm', label: '将牌堆顶牌置于武将牌上' },
                { action: 'decline', label: '不发动' },
            ],
            sunyi_jiqiao_owner: indexOfGeneral(state, general),
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【激峭】`)
}

export function clearSunyiJiqiaoPhaseEnd(state: GameState): void {
    for (const g of state.generals) {
        if (g.sunyiJiqiaoCards && g.sunyiJiqiaoCards.length > 0) g.sunyiJiqiaoCards = []
    }
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, SUNYI_JIQIAO, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = skillPendingCtx(pending, SUNYI_JIQIAO)
    const owner = state.generals[ctx.sunyi_jiqiao_owner ?? -1] ?? general
    if (!owner?.alive) return
    const action = String((data as { action?: string }).action ?? 'decline')
    if (action !== 'confirm') return
    const n = Math.min(owner.maxHp, state.deck.length)
    if (n <= 0) return
    const cards = state.deck.splice(0, n)
    owner.sunyiJiqiaoCards = [...cards]
    addLog(state, `【${getGeneralName(owner)}】【激峭】将牌堆顶${cards.length}张牌置于武将牌上`)
}) as ResponseHandler)

// 激峭②：使用一张牌后，若武将牌上有“激峭”牌，获得其中一张（由玩家选择，不再随机），并比较剩余红黑数量
function resolveSunyiJiqiaoPick(state: GameState, user: GeneralInstance, cardId: string): boolean {
    const cards = user.sunyiJiqiaoCards
    if (!cards || cards.length === 0) return false
    const idx = cards.findIndex(c => c.id === cardId)
    if (idx < 0) return false
    const [got] = cards.splice(idx, 1)
    if (!got) return false
    user.hand.push(got)
    const red = cards.filter(c => suitIsRed(c.suit)).length
    const black = cards.length - red
    addLog(state, `【${getGeneralName(user)}】【激峭】获得${cardFullName(got)}，剩余红${red}张、黑${black}张`)
    if (red === black) {
        if (user.hp < user.maxHp) {
            recoverHp(state, user, 1)
            addLog(state, `【${getGeneralName(user)}】【激峭】剩余两色牌数量相等，回复1点体力`)
        }
    } else {
        loseHp(state, user, 1)
        addLog(state, `【${getGeneralName(user)}】【激峭】剩余两色牌数量不等，失去1点体力`)
    }
    return true
}

registerSkillResponse(ResponseType.SKILL_PICK_CARD, SUNYI_JIQIAO, ((state, general, _pending, data) => {
    const raw = (data.cardIds as string[] | undefined) ?? (data.cardId ? [String(data.cardId)] : [])
    const pickId = raw[0]
    if (!pickId) return { error: '【激峭】须选择一张“激峭”牌' }
    if (!resolveSunyiJiqiaoPick(state, general, pickId)) return { error: '【激峭】只能选择武将牌上的“激峭”牌' }
    state.pendingResponseQueue.shift()
}) as ResponseHandler)

registerCardUsedHook((state, user) => {
    if (!user.alive || !hasSkill(user, SUNYI_JIQIAO)) return
    const cards = user.sunyiJiqiaoCards
    if (!cards || cards.length === 0) return
    if (cards.length === 1) {
        resolveSunyiJiqiaoPick(state, user, cards[0].id)
        return
    }
    // 多个可选时由使用者人工挑选（文本未写随机）；选择会影响剩余红黑是否相等（回血 / 失血）
    askPickCard(state, user, SUNYI_JIQIAO, '激峭',
        '获得一张“激峭”牌（剩余红黑数量相等回复体力，否则失去体力）', {
            count: 1,
            mode: 'sunyi_jiqiao_pick',
            candidateCardIds: cards.map(c => c.id),
            immediate: true,
            extra: { sunyi_jiqiao_owner: indexOfGeneral(state, user) },
        })
})

// 凶疑：限定技，濒死时二选一（徐氏不在场则替换为徐氏，否则回复至1点并获得魂姿）
registerDyingQueueHook(35, (state, target) => {
    if (!target.alive || !hasSkill(target, SUNYI_XIONGYI)) return
    if (target.usedLimitedSkills.includes(SUNYI_XIONGYI)) return
    if (state.pendingResponseQueue.some(p => pendingCtx(p).skillId === SUNYI_XIONGYI)) return
    const xushiAlive = state.generals.some(g => g.alive && g.generalId === 'xushi')
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, target),
        context: {
            skillId: SUNYI_XIONGYI,
            skillName: '凶疑',
            description: xushiAlive
                ? '体力回复至1点并获得技能“魂姿”？'
                : '体力回复至3点并将武将牌替换为“徐氏”（体力上限不变）？',
            options: [
                { action: 'confirm', label: xushiAlive ? '回复至1点并获得魂姿' : '回复至3点并替换为徐氏' },
                { action: 'decline', label: '不发动' },
            ],
            sunyi_xiongyi_owner: indexOfGeneral(state, target),
        },
    })
    addLog(state, `【${getGeneralName(target)}】可发动【凶疑】`)
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, SUNYI_XIONGYI, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = skillPendingCtx(pending, SUNYI_XIONGYI)
    const owner = state.generals[ctx.sunyi_xiongyi_owner ?? -1] ?? general
    if (!owner?.alive) return
    const action = String((data as { action?: string }).action ?? 'decline')
    if (action !== 'confirm') return
    if (owner.usedLimitedSkills.includes(SUNYI_XIONGYI)) return
    owner.usedLimitedSkills.push(SUNYI_XIONGYI)
    const idx = indexOfGeneral(state, owner)
    const xushiAlive = state.generals.some(g => g.alive && g.generalId === 'xushi')
    if (!xushiAlive) {
        owner.generalId = 'xushi'
        owner.hp = Math.min(3, owner.maxHp)
        owner.acquiredSkills = []
        addLog(state, `【${getGeneralName(owner)}】【凶疑】体力回复至${owner.hp}点，武将牌替换为“徐氏”（体力上限${owner.maxHp}不变）`)
    } else {
        owner.hp = Math.min(1, owner.maxHp)
        if (!owner.acquiredSkills.includes('sunyi_hunzi')) owner.acquiredSkills.push('sunyi_hunzi')
        addLog(state, `【${getGeneralName(owner)}】【凶疑】体力回复至${owner.hp}点并获得技能“魂姿”`)
    }
    clearDyingRescuePrompts(state, idx)
}) as ResponseHandler)

// ═════════════════════════════════════════════════════════════
// 本批新增：曹轶 · 蜜饴 / 寅君
// ═════════════════════════════════════════════════════════════

const CAOYI_MIYI = 'caoyi_miyi'
const CAOYI_YINJUN = 'caoyi_yinjun'

export function maybeCaoyiMiyiStart(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, CAOYI_MIYI)) return
    if (general.caoyiMiyiTurn === state.turnSerial) return
    const cands = state.generals.map((g, i) => ({ g, i })).filter(({ g }) => g.alive).map(({ i }) => i)
    if (cands.length === 0) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: CAOYI_MIYI,
            skillName: '蜜饴',
            description: '选择任意名角色并选择一项：令其回复1点体力 / 对其造成1点伤害；本回合结束阶段执行另一项',
            options: [
                { action: 'miyi_heal', label: '令这些角色回复1点体力' },
                { action: 'miyi_damage', label: '对这些角色造成1点伤害' },
                { action: 'decline', label: '不发动' },
            ],
            targetSelectOnActivate: true,
            minTargets: 1,
            maxTargets: cands.length,
            targetCandidates: cands,
            caoyi_miyi_owner: indexOfGeneral(state, general),
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【蜜饴】`)
}

function readTargetIndices(data: unknown): number[] {
    const d = data as { targetIndices?: number[]; targetIndex?: number }
    if (Array.isArray(d?.targetIndices)) return d.targetIndices.filter(i => typeof i === 'number')
    if (typeof d?.targetIndex === 'number') return [d.targetIndex]
    return []
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, CAOYI_MIYI, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = skillPendingCtx(pending, CAOYI_MIYI)
    const owner = state.generals[ctx.caoyi_miyi_owner ?? -1] ?? general
    if (!owner?.alive) return
    const action = String((data as { action?: string }).action ?? 'decline')
    if (action !== 'miyi_heal' && action !== 'miyi_damage') {
        if (state.turnPhase === TurnPhase.TURN_START) continueFromPrepPhase(state)
        return
    }
    const targetIdxs = readTargetIndices(data)
        .filter(i => state.generals[i]?.alive)
    if (targetIdxs.length === 0) {
        if (state.turnPhase === TurnPhase.TURN_START) continueFromPrepPhase(state)
        return
    }
    const firstOption = action === 'miyi_heal' ? 1 : 2
    owner.caoyiMiyiTurn = state.turnSerial
    owner.caoyiMiyiTargets = targetIdxs
    owner.caoyiMiyiFirstOption = firstOption
    owner.caoyiMiyiEndAskedTurn = undefined
    for (const ti of targetIdxs) {
        const target = state.generals[ti]
        if (!target?.alive) continue
        if (firstOption === 1) {
            recoverHp(state, target, 1)
            addLog(state, `【${getGeneralName(owner)}】【蜜饴】令【${getGeneralName(target)}】回复1点体力`)
        } else {
            dealDamage(state, owner, target, 1)
            addLog(state, `【${getGeneralName(owner)}】【蜜饴】对【${getGeneralName(target)}】造成1点伤害`)
        }
    }
    if (state.turnPhase === TurnPhase.TURN_START) continueFromPrepPhase(state)
}) as ResponseHandler)

export function maybeCaoyiMiyiEnd(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, CAOYI_MIYI)) return
    if (general.caoyiMiyiTurn !== state.turnSerial) return
    if (general.caoyiMiyiEndAskedTurn === state.turnSerial) return
    const firstOption = general.caoyiMiyiFirstOption
    const targetIdxs = general.caoyiMiyiTargets ?? []
    if ((firstOption !== 1 && firstOption !== 2) || targetIdxs.length === 0) return
    general.caoyiMiyiEndAskedTurn = state.turnSerial
    const secondOption = firstOption === 1 ? 2 : 1
    for (const ti of targetIdxs) {
        const target = state.generals[ti]
        if (!target?.alive) continue
        if (secondOption === 1) {
            recoverHp(state, target, 1)
            addLog(state, `【${getGeneralName(general)}】【蜜饴】结束阶段令【${getGeneralName(target)}】回复1点体力`)
        } else {
            dealDamage(state, general, target, 1)
            addLog(state, `【${getGeneralName(general)}】【蜜饴】结束阶段对【${getGeneralName(target)}】造成1点伤害`)
        }
    }
    general.caoyiMiyiTurn = undefined
    general.caoyiMiyiTargets = undefined
    general.caoyiMiyiFirstOption = undefined
    general.caoyiMiyiEndAskedTurn = undefined
}

registerCardUsedHook((state, user, card, targets) => {
    if (!user.alive || !hasSkill(user, CAOYI_YINJUN)) return
    if (!card.usedFromHand) return
    if (user.caoyiYinjunDisabledTurn === state.turnSerial) return
    const targetList = (targets ?? []).filter(t => t?.alive)
    if (targetList.length !== 1) return
    const target = targetList[0]
    if (!target || target === user) return
    // 视为使用【杀】仍需满足攻击范围
    if (!getAttackRange(user, target, state.generals).inRange) return
    const turn = state.turnSerial ?? 0
    if (user.caoyiYinjunTurn !== turn) {
        user.caoyiYinjunTurn = turn
        user.caoyiYinjunCount = 0
    }
    const usedCount = user.caoyiYinjunCount ?? 0
    if (usedCount > user.hp) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, user),
        context: {
            skillId: CAOYI_YINJUN,
            skillName: '寅君',
            description: `视为对【${getGeneralName(target)}】使用一张无次数限制且无伤害来源的【杀】？`,
            options: [
                { action: 'confirm', label: '视为使用【杀】' },
                { action: 'decline', label: '不发动' },
            ],
            caoyi_yinjun_owner: indexOfGeneral(state, user),
            caoyi_yinjun_target: indexOfGeneral(state, target),
        },
    })
    addLog(state, `【${getGeneralName(user)}】可发动【寅君】`)
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, CAOYI_YINJUN, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = skillPendingCtx(pending, CAOYI_YINJUN)
    const owner = state.generals[ctx.caoyi_yinjun_owner ?? -1] ?? general
    if (!owner?.alive) return
    const action = String((data as { action?: string }).action ?? 'decline')
    if (action !== 'confirm') return
    if (owner.caoyiYinjunDisabledTurn === state.turnSerial) return
    const target = state.generals[ctx.caoyi_yinjun_target ?? -1]
    if (!target?.alive || target === owner) return
    const turn = state.turnSerial ?? 0
    if (owner.caoyiYinjunTurn !== turn) {
        owner.caoyiYinjunTurn = turn
        owner.caoyiYinjunCount = 0
    }
    owner.caoyiYinjunCount = (owner.caoyiYinjunCount ?? 0) + 1
    if (owner.caoyiYinjunCount > owner.hp) owner.caoyiYinjunDisabledTurn = turn
    const res = engineDeps().useVirtualSlash(state, owner, indexOfGeneral(state, target), {
        label: '【寅君】',
        noLimit: true,
        onCreated: (vc: Card) => {
            vc.noDamageSource = true
            vc.caoyiYinjunVirtual = true
        },
    })
    if (res && 'error' in res) {
        addLog(state, `【${getGeneralName(owner)}】【寅君】无法使用【杀】：${res.error}`)
    }
}) as ResponseHandler)

// ═════════════════════════════════════════════════════════════
// 本批新增：徐馨 · 育贤 / 愍善
// ═════════════════════════════════════════════════════════════

const XUXIN_YUXIAN = 'xuxin_yuxian'
const XUXIN_MINSHAN = 'xuxin_minshan'

export function maybeXuxinYuxianRoundStart(state: GameState): void {
    const round = currentRound(state)
    for (const g of state.generals) {
        if (!g.alive || !hasSkill(g, XUXIN_YUXIAN)) continue
        if (g.xuxinYuxianRound === round) continue
        g.xuxinYuxianRound = round
        g.xuxinYuxianSuits = []
        if (g.hand.length === 0) continue
        askPickCard(state, g, XUXIN_YUXIAN, '育贤',
            '依次选择至多四张手牌，展示并依次记录花色（直到下一轮开始）', {
                count: Math.min(4, g.hand.length),
                mode: 'show',
                candidateCardIds: g.hand.map(c => c.id),
                extra: { xuxin_yuxian_owner: indexOfGeneral(state, g) },
            })
        addLog(state, `【${getGeneralName(g)}】可发动【育贤】`)
    }
}

registerSkillResponse(ResponseType.SKILL_PICK_CARD, XUXIN_YUXIAN, ((state, _general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = skillPendingCtx(pending, XUXIN_YUXIAN)
    const owner = state.generals[ctx.xuxin_yuxian_owner ?? -1]
    if (!owner?.alive) return
    const d = data as { action?: string; cardIds?: string[]; cardId?: string }
    if (d.action === 'decline') {
        owner.xuxinYuxianSuits = []
        addLog(state, `【${getGeneralName(owner)}】放弃发动【育贤】`)
        if (state.turnPhase === TurnPhase.TURN_START) continueFromPrepPhase(state)
        return
    }
    const ids = [...new Set(d.cardIds ?? (d.cardId ? [d.cardId] : []))]
        .filter(id => owner.hand.some(c => c.id === id))
        .slice(0, 4)
    const cards = ids.map(id => owner.hand.find(c => c.id === id)!).filter(Boolean)
    owner.xuxinYuxianSuits = cards.map(c => c.suit)
    owner.xuxinYuxianRound = currentRound(state)
    addLog(state, `【${getGeneralName(owner)}】【育贤】记录花色：${cards.map(c => cardFullName(c)).join('、') || '无'}`)
    if (state.turnPhase === TurnPhase.TURN_START) continueFromPrepPhase(state)
}) as ResponseHandler)

// 育贤②：其他角色于其出牌阶段内使用牌，若第 X 个花色相同，可与其各摸一张
registerCardUsedHook((state, user, card) => {
    if (state.turnPhase !== TurnPhase.ACTION) return
    if (state.generals[state.activeGeneralIndex] !== user) return
    if (!card.suit || card.suit === CardSuit.NONE) return
    const x = user.cardsUsedPhaseCount ?? 0
    if (x <= 0) return
    const round = currentRound(state)
    for (const owner of state.generals) {
        if (!owner.alive || owner === user || !hasSkill(owner, XUXIN_YUXIAN)) continue
        if (owner.xuxinYuxianRound !== round) continue
        const suit = owner.xuxinYuxianSuits?.[x - 1]
        if (!suit || suit !== card.suit) continue
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: indexOfGeneral(state, owner),
            context: {
                skillId: 'xuxin_yuxian_trigger',
                skillName: '育贤',
                description: `第${x}张牌花色与记录相同：你可以与【${getGeneralName(user)}】各摸一张牌？`,
                options: [
                    { action: 'confirm', label: '各摸一张牌' },
                    { action: 'decline', label: '不发动' },
                ],
                xuxin_yuxian_owner: indexOfGeneral(state, owner),
                xuxin_yuxian_user: indexOfGeneral(state, user),
            },
        })
        addLog(state, `【${getGeneralName(owner)}】可发动【育贤】`)
    }
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'xuxin_yuxian_trigger', ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = skillPendingCtx(pending, XUXIN_YUXIAN)
    // xuxin_yuxian_user 尚未登记进 PendingContext，保留通用读取
    const raw = pendingCtx(pending)
    const owner = state.generals[ctx.xuxin_yuxian_owner ?? -1] ?? general
    const user = state.generals[Number((raw as Record<string, unknown>).xuxin_yuxian_user ?? -1)]
    if (!owner?.alive || !user?.alive) return
    if (String((data as { action?: string }).action ?? 'decline') !== 'confirm') return
    const d1 = drawToHand(state, owner, 1)
    const d2 = drawToHand(state, user, 1)
    addLog(state, `【${getGeneralName(owner)}】【育贤】与【${getGeneralName(user)}】各摸一张牌（${d1.length + d2.length}张）`)
}) as ResponseHandler)

registerDamageAftershock('afterDamage', 260, ({ state, target, amount }) => {
    if (amount <= 0 || !target.alive || !hasSkill(target, XUXIN_MINSHAN)) return
    const cands = state.generals.map((g, i) => ({ g, i })).filter(({ g }) => g.alive).map(({ i }) => i)
    if (cands.length === 0 || state.deck.length === 0) return
    // 受到伤害后的询问要立即结算，不能排在群伤余下目标之后
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, target),
        context: {
            skillId: XUXIN_MINSHAN,
            skillName: '愍善',
            description: '选择一名角色，其随机获得两张牌堆中的牌（优先获得“育贤”记录的花色）？',
            options: [
                { action: 'confirm', label: '选择一名角色' },
                { action: 'decline', label: '不发动' },
            ],
            targetSelectOnActivate: true,
            minTargets: 1,
            maxTargets: 1,
            targetCandidates: cands,
            xuxin_minshan_owner: indexOfGeneral(state, target),
        },
    })
    addLog(state, `【${getGeneralName(target)}】可发动【愍善】`)
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, XUXIN_MINSHAN, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = skillPendingCtx(pending, XUXIN_MINSHAN)
    const owner = state.generals[ctx.xuxin_minshan_owner ?? -1] ?? general
    if (!owner?.alive) return
    const action = String((data as { action?: string }).action ?? 'decline')
    if (action !== 'confirm') return
    const ti = readTargetIndices(data)[0]
    const target = ti !== undefined ? state.generals[ti] : owner
    if (!target?.alive) return
    const recorded = owner.xuxinYuxianRound === currentRound(state)
        ? new Set(owner.xuxinYuxianSuits ?? [])
        : new Set<string>()
    const gained: Card[] = []
    for (let k = 0; k < 2 && state.deck.length > 0; k++) {
        let idxs = state.deck.map((c, i) => i).filter(i => recorded.has(state.deck[i].suit))
        if (idxs.length === 0) idxs = state.deck.map((_c, i) => i)
        const pick = idxs[randomInt(idxs.length)]
        const [card] = state.deck.splice(pick, 1)
        if (!card) break
        target.hand.push(card)
        gained.push(card)
    }
    addLog(state, `【${getGeneralName(owner)}】【愍善】令【${getGeneralName(target)}】随机获得${gained.map(c => cardFullName(c)).join('、') || '0张牌'}`)
}) as ResponseHandler)

// ═════════════════════════════════════════════════════════════
// 本批新增：势曹真 · 伺锋
// ═════════════════════════════════════════════════════════════

const CAOZHEN_SHI_SIFENG = 'caozhen_shi_sifeng'
const CAOZHEN_SHI_SIFENG_DISCARD = 'caozhen_shi_sifeng_discard'

function suitIsRed(suit: CardSuit | string | undefined): boolean {
    return suit === CardSuit.HEART || suit === CardSuit.DIAMOND
}

function cardColor(card: Card | undefined): 'red' | 'black' | 'none' {
    if (!card) return 'none'
    if (suitIsRed(card.suit)) return 'red'
    if (card.suit === CardSuit.SPADE || card.suit === CardSuit.CLUB) return 'black'
    return 'none'
}

export function maybeCaozhenShiSifengEndPhase(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, CAOZHEN_SHI_SIFENG)) return
    if (general.caozhenShiSifengEndTurn === state.turnSerial) return
    if (state.deck.length === 0) return
    const cands = state.generals.map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && g !== general).map(({ i }) => i)
    if (cands.length === 0) return
    general.caozhenShiSifengEndTurn = state.turnSerial
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: CAOZHEN_SHI_SIFENG,
            skillName: '伺锋',
            description: '将牌堆顶三张牌置为“伺锋”，分配并扣置在任意名其他角色的武将牌上？',
            options: [
                { action: 'confirm', label: '分配“伺锋”' },
                { action: 'decline', label: '不发动' },
            ],
            targetSelectOnActivate: true,
            minTargets: 1,
            maxTargets: cands.length,
            targetCandidates: cands,
            caozhen_shi_sifeng_owner: indexOfGeneral(state, general),
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【伺锋】`)
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, CAOZHEN_SHI_SIFENG, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = skillPendingCtx(pending, CAOZHEN_SHI_SIFENG)
    const owner = state.generals[ctx.caozhen_shi_sifeng_owner ?? -1] ?? general
    if (!owner?.alive) return
    if (String((data as { action?: string }).action ?? 'decline') !== 'confirm') return
    const targetIdxs = readTargetIndices(data).filter(i => state.generals[i]?.alive && state.generals[i] !== owner)
    if (targetIdxs.length === 0) return
    const n = Math.min(3, state.deck.length)
    if (n <= 0) return
    const cards = state.deck.splice(0, n)
    for (let i = 0; i < cards.length; i++) {
        const target = state.generals[targetIdxs[i % targetIdxs.length]]
        if (!target?.alive) continue
        target.caozhenShiSifeng = [...(target.caozhenShiSifeng ?? []), cards[i]]
    }
    addLog(state, `【${getGeneralName(owner)}】【伺锋】将牌堆顶${cards.length}张牌作为“伺锋”扣置于${targetIdxs.map(i => `【${getGeneralName(state.generals[i])}】`).join('')}的武将牌上`)
}) as ResponseHandler)

// 伺锋②：其于回合内使用牌后，移去首张“伺锋”，颜色不同则其弃置一张手牌（目标自选）
registerCardUsedHook((state, user, card) => {
    if (!user.alive) return
    if (state.generals[state.activeGeneralIndex] !== user) return
    const stack = user.caozhenShiSifeng
    if (!stack || stack.length === 0) return
    const owner = state.generals.find(g => g.alive && hasSkill(g, CAOZHEN_SHI_SIFENG))
    if (!owner) return
    const removed = stack.shift()!
    addLog(state, `【${getGeneralName(owner)}】【伺锋】移去【${getGeneralName(user)}】武将牌上的“伺锋”${cardFullName(removed)}`)
    const usedColor = cardColor(card)
    const remColor = cardColor(removed)
    if (usedColor !== 'none' && remColor !== 'none' && usedColor !== remColor && user.hand.length > 0) {
        askPickCard(state, user, CAOZHEN_SHI_SIFENG_DISCARD, '伺锋',
            '选择一张手牌弃置', {
                count: 1,
                mode: 'discard',
                candidateCardIds: user.hand.map(c => c.id),
                extra: { caozhen_shi_sifeng_owner: indexOfGeneral(state, owner) },
                immediate: true,
            })
    }
})

registerSkillResponse(ResponseType.SKILL_PICK_CARD, CAOZHEN_SHI_SIFENG_DISCARD, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, CAOZHEN_SHI_SIFENG)
    const ids = ((data as { cardIds?: string[]; cardId?: string }).cardIds
        ?? ((data as { cardId?: string }).cardId ? [(data as { cardId?: string }).cardId!] : []))
        .filter((id, i, arr) => arr.indexOf(id) === i)
    const lost = general.hand.find(c => c.id === ids[0])
    if (!lost) return { error: '请选择一张手牌' }
    state.pendingResponseQueue.shift()
    const pos = general.hand.findIndex(h => h.id === lost.id)
    general.hand.splice(pos, 1)
    discardCardsOf(state, general, [lost])
    const owner = state.generals[Number(ctx.caozhen_shi_sifeng_owner ?? -1)]
    addLog(state, `【${getGeneralName(owner)}】【伺锋】颜色不同，【${getGeneralName(general)}】弃置${cardFullName(lost)}`)
}) as ResponseHandler)

// 伺锋③：其回合结束时，若有“伺锋”未移去，势曹真选择一项
export function maybeCaozhenShiSifengTargetTurnEnd(state: GameState): void {
    const active = getActiveGeneral(state)
    if (!active?.alive) return
    const stack = active.caozhenShiSifeng
    if (!stack || stack.length === 0) return
    if (active.caozhenShiSifengEndTurn === state.turnSerial) return
    const owner = state.generals.find(g => g.alive && hasSkill(g, CAOZHEN_SHI_SIFENG))
    if (!owner) return
    active.caozhenShiSifengEndTurn = state.turnSerial
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, owner),
        context: {
            skillId: 'caozhen_shi_sifeng_turnend',
            skillName: '伺锋',
            description: `【${getGeneralName(active)}】回合结束时仍有“伺锋”：获得其“伺锋”，或移去剩余“伺锋”并对其造成1点伤害`,
            options: [
                { action: 'gain', label: '获得其武将牌上的“伺锋”' },
                { action: 'damage', label: '移去剩余“伺锋”并对其造成1点伤害' },
            ],
            caozhen_shi_sifeng_owner: indexOfGeneral(state, owner),
            caozhen_shi_sifeng_target: indexOfGeneral(state, active),
        },
    })
    addLog(state, `【${getGeneralName(owner)}】【伺锋】${getGeneralName(active)}回合结束，仍有未移去的“伺锋”`)
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'caozhen_shi_sifeng_turnend', ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = skillPendingCtx(pending, CAOZHEN_SHI_SIFENG)
    const owner = state.generals[ctx.caozhen_shi_sifeng_owner ?? -1] ?? general
    const target = state.generals[ctx.caozhen_shi_sifeng_target ?? -1]
    if (!owner || !target) return
    const action = String((data as { action?: string }).action ?? 'gain')
    const stack = target.caozhenShiSifeng ?? []
    if (stack.length === 0) return
    if (action === 'gain') {
        if (!owner.alive) return
        owner.hand.push(...stack)
        target.caozhenShiSifeng = []
        addLog(state, `【${getGeneralName(owner)}】【伺锋】获得【${getGeneralName(target)}】武将牌上的${stack.length}张“伺锋”`)
    } else if (action === 'damage') {
        target.caozhenShiSifeng = []
        enterDiscardPile(state, ...stack)
        addLog(state, `【${getGeneralName(owner)}】【伺锋】移去【${getGeneralName(target)}】剩余的${stack.length}张“伺锋”`)
        if (owner.alive && target.alive) dealDamage(state, owner, target, 1)
    }
}) as ResponseHandler)

// ═════════════════════════════════════════════════════════════
// 本批新增：吕玲绮 / 陶谦 / 谋张绣 / 曹嵩 / 曹宪 / 管宁
// ═════════════════════════════════════════════════════════════

const LVLINGQI_GUOWU = 'lvlingqi_guowu'
const LVLINGQI_ZHUANGRONG = 'lvlingqi_zhuangrong'
const TAOQIAN_ZHAOHE = 'taoqian_zhaohe'
const TAOQIAN_YIXIANG = 'taoqian_yixiang'
const TAOQIAN_YIRANG = 'taoqian_yirang'
const MOUZHANGXIU_FUXI = 'mouzhangxiu_fuxi'
const MOUZHANGXIU_HAOYI = 'mouzhangxiu_haoyi'
const CAOSONG_LILU = 'caosong_lilu'
const CAOSONG_LILU_TARGET = 'caosong_lilu_target'
const CAOSONG_LILU_PICK = 'caosong_lilu_pick'
const CAOSONG_YIZHENG = 'caosong_yizheng'
const CAOXIAN_LINGXI = 'caoxian_lingxi'
const CAOXIAN_ZHIFOU = 'caoxian_zhifou'
const CAOXIAN_ZHIFOU_PICK = 'caoxian_zhifou_pick'
const GUANNING_DUNSHI = 'guanning_dunshi'

// ── 吕玲绮 · 帼武 / 妆戎 ──
export function maybeLvlingqiGuowuActionStart(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, LVLINGQI_GUOWU)) return
    if (general.hand.length === 0) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: LVLINGQI_GUOWU,
            skillName: '帼武',
            description: '展示所有手牌，按包含的类别数获得对应效果？',
            options: [
                { action: 'confirm', label: '展示手牌并发动' },
                { action: 'decline', label: '不发动' },
            ],
            lvlingqi_guowu_owner: indexOfGeneral(state, general),
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【帼武】`)
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, LVLINGQI_GUOWU, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = skillPendingCtx(pending, LVLINGQI_GUOWU)
    const owner = state.generals[ctx.lvlingqi_guowu_owner ?? -1] ?? general
    if (!owner?.alive) return
    if (String((data as { action?: string }).action ?? 'decline') !== 'confirm') return
    const cats = new Set(owner.hand.map(c => c.category)).size
    addLog(state, `【${getGeneralName(owner)}】【帼武】展示手牌，包含${cats}种类别`)
    if (cats >= 1) {
        const idx = state.discard.findIndex(c => c.id === (getDiscardPileCards(state).find(c => isSlashName(c.name))?.id ?? ''))
        if (idx >= 0) {
            const [slash] = state.discard.splice(idx, 1)
            if (slash) {
                owner.hand.push(slash)
                addLog(state, `【${getGeneralName(owner)}】【帼武】从弃牌堆获得${cardFullName(slash)}`)
            }
        }
    }
    if (cats >= 2) {
        owner.infiniteRangePhase = true
        addLog(state, `【${getGeneralName(owner)}】【帼武】本阶段使用牌无距离限制`)
    }
    if (cats >= 3) {
        owner.lvlingqiGuowuExtraTargets = 2
        addLog(state, `【${getGeneralName(owner)}】【帼武】本阶段使用【杀】或普通锦囊牌可多指定至多两个目标`)
    }
}) as ResponseHandler)

export function maybeLvlingqiZhuangrongTurnEnd(state: GameState): void {
    for (const owner of state.generals) {
        if (!owner.alive || owner.awakened || !hasSkill(owner, LVLINGQI_ZHUANGRONG)) continue
        if (owner.hand.length !== 1 && owner.hp !== 1) continue
        owner.awakened = true
        owner.maxHp = Math.max(0, owner.maxHp - 1)
        owner.hp = owner.maxHp
        const need = Math.max(0, owner.maxHp - owner.hand.length)
        if (need > 0) drawToHand(state, owner, need)
        for (const id of ['lvlingqi_shenwei', 'lvlingqi_wushuang']) {
            if (!owner.acquiredSkills.includes(id)) owner.acquiredSkills.push(id)
        }
        addLog(state, `【${getGeneralName(owner)}】【妆戎】觉醒：体力上限减至${owner.maxHp}，回复体力并摸至${owner.maxHp}张，获得“神威”“无双”`)
    }
}

// ── 陶谦 · 招祸 / 义襄 / 揖让 ──
registerDyingQueueHook(37, (state, target) => {
    for (const owner of state.generals) {
        if (!owner.alive || owner === target || !hasSkill(owner, TAOQIAN_ZHAOHE)) continue
        if (owner.maxHp <= 1) continue
        const oldMax = owner.maxHp
        owner.maxHp = 1
        if (owner.hp > 1) owner.hp = 1
        const drawn = drawToHand(state, owner, oldMax - 1)
        addLog(state, `【${getGeneralName(owner)}】【招祸】体力上限减至1，摸${drawn.length}张牌`)
    }
})

// 义襄：每回合限一次，当你成为体力值大于你的角色使用牌的目标后，可随机获得牌堆中一张没有的基本牌
registerCardDeclaredHook((state, user, _card, targets) => {
    if (!user || !targets?.length) return
    for (const target of targets) {
        if (!target?.alive || target === user || !hasSkill(target, TAOQIAN_YIXIANG)) continue
        if (!(user.hp > target.hp)) continue
        if (target.taoqianYixiangTurn === state.turnSerial) continue
        const ti = indexOfGeneral(state, target)
        const already = state.pendingResponseQueue.some(p =>
            p.type === ResponseType.SKILL_ACTIVATE_CONFIRM
            && pendingCtx(p).skillId === TAOQIAN_YIXIANG
            && p.targetGeneralIndex === ti)
        if (already) continue
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: ti,
            context: {
                skillId: TAOQIAN_YIXIANG,
                skillName: '义襄',
                description: '从牌堆中随机获得一张你没有的基本牌',
                options: [
                    { action: 'confirm', label: '发动义襄' },
                    { action: 'decline', label: '不发动' },
                ],
                taoqian_yixiang_owner: ti,
            },
        })
        addLog(state, `【${getGeneralName(target)}】可发动【义襄】`)
    }
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, TAOQIAN_YIXIANG, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, TAOQIAN_YIXIANG)
    const owner = state.generals[ctx.taoqian_yixiang_owner ?? -1] ?? general
    if (!owner?.alive || !hasSkill(owner, TAOQIAN_YIXIANG)) {
        state.pendingResponseQueue.shift()
        return
    }
    state.pendingResponseQueue.shift()
    if (String((data as { action?: string }).action ?? 'decline') !== 'confirm') return
    if (owner.taoqianYixiangTurn === state.turnSerial) return
    owner.taoqianYixiangTurn = state.turnSerial
    const ownedNames = new Set<string>()
    const collect = (cards: Card[] | undefined) => {
        for (const c of cards ?? []) if (c.category === CardCategory.BASIC) ownedNames.add(String(c.name))
    }
    collect(owner.hand)
    collect(owner.judgeZone)
    for (const slot of Object.values(EquipSlot)) collect(owner.equip?.[slot] ? [owner.equip[slot]!] : undefined)
    const candidates = state.deck.filter(c => c.category === CardCategory.BASIC && !ownedNames.has(String(c.name)))
    if (candidates.length === 0) {
        addLog(state, `【${getGeneralName(owner)}】【义襄】牌堆中没有可获得的新的基本牌`)
        return
    }
    const pick = candidates[randomInt(candidates.length)]
    const at = state.deck.indexOf(pick)
    if (at < 0) return
    state.deck.splice(at, 1)
    owner.hand.push(pick)
    addLog(state, `【${getGeneralName(owner)}】【义襄】从牌堆中随机获得${cardFullName(pick)}`)
}) as ResponseHandler)

registerSkillHandler(TAOQIAN_YIRANG, ((state, general) => {
    if (!general?.alive || !hasSkill(general, TAOQIAN_YIRANG)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '只能在出牌阶段发动' }
    if (state.activeGeneralIndex !== indexOfGeneral(state, general)) return { error: '只能在自己的出牌阶段发动' }
    if (general.taoqianYirangPhaseKey === currentPhaseKey(state)) return { error: '本阶段已发动过【揖让】' }
    if (!general.hand.some(c => c.category !== CardCategory.BASIC)) return { error: '没有可交出的非基本牌' }
    const cands = othersAlive(state, general).map(g => indexOfGeneral(state, g))
    if (cands.length === 0) return { error: '没有其他角色' }
    askChooseTarget(state, general, TAOQIAN_YIRANG, '揖让', '选择一名其他角色，然后将若干张非基本牌交给其', cands)
    addLog(state, `【${getGeneralName(general)}】发动【揖让】`)
}) as SkillHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, TAOQIAN_YIRANG, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, TAOQIAN_YIRANG)
    const owner = state.generals[ctx.taoqian_yirang_owner ?? -1] ?? general
    if (!owner?.alive || !hasSkill(owner, TAOQIAN_YIRANG)) return { error: '技能已失效' }
    if (owner.taoqianYirangPhaseKey === currentPhaseKey(state)) return { error: '本阶段已发动过【揖让】' }
    const ti = readTargetIndices(data)[0]
    const cands = (ctx.candidateIndices as number[] | undefined) ?? []
    if (ti === undefined || !cands.includes(ti)) return { error: '请选择一名其他角色' }
    const target = state.generals[ti]
    if (!target?.alive || target === owner) return { error: '目标无效' }
    const nonBasic = owner.hand.filter(c => c.category !== CardCategory.BASIC)
    if (nonBasic.length === 0) return { error: '没有可交出的非基本牌' }
    state.pendingResponseQueue.shift()
    askPickCard(state, owner, TAOQIAN_YIRANG, '揖让',
        `选择交给【${getGeneralName(target)}】的非基本牌（至少1张）`, {
            count: nonBasic.length,
            minCount: 1,
            mode: 'give',
            candidateCardIds: nonBasic.map(c => c.id),
            extra: {
                allowEquip: false,
                mandatory: true,
                taoqian_yirang_owner: indexOfGeneral(state, owner),
                taoqian_yirang_targetIndex: ti,
            },
        })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, TAOQIAN_YIRANG, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, TAOQIAN_YIRANG)
    const owner = state.generals[ctx.taoqian_yirang_owner ?? -1] ?? general
    const target = state.generals[ctx.taoqian_yirang_targetIndex ?? -1]
    if (!owner?.alive || !hasSkill(owner, TAOQIAN_YIRANG)) return { error: '技能已失效' }
    if (!target?.alive || target === owner) return { error: '目标无效' }
    if (owner.taoqianYirangPhaseKey === currentPhaseKey(state)) return { error: '本阶段已发动过【揖让】' }
    const d = data as { cardIds?: string[]; cardId?: string }
    const ids = [...new Set((d.cardIds ?? (d.cardId ? [d.cardId] : [])).map(String))]
    const nonBasic = owner.hand.filter(c => c.category !== CardCategory.BASIC)
    const pool = nonBasic.map(c => c.id)
    if (ids.length === 0 || !ids.every(id => pool.includes(id))) return { error: '请选择至少一张非基本牌' }
    state.pendingResponseQueue.shift()
    const picked: Card[] = []
    for (const id of ids) {
        const at = owner.hand.findIndex(c => c.id === id)
        if (at >= 0) picked.push(owner.hand.splice(at, 1)[0])
    }
    owner.taoqianYirangPhaseKey = currentPhaseKey(state)
    target.hand.push(...picked)
    const x = picked.length
    addLog(state, `【${getGeneralName(owner)}】【揖让】将${x}张非基本牌交给【${getGeneralName(target)}】`)
    if (target.maxHp > owner.maxHp) {
        owner.maxHp = target.maxHp
        addLog(state, `【${getGeneralName(owner)}】【揖让】体力上限增至${owner.maxHp}`)
        recoverHp(state, owner, x)
    }
}) as ResponseHandler)

// ── 谋张绣 · 附袭 / 豪义 ──
export function maybeMouzhangxiuFuxiActionStart(state: GameState, active: GeneralInstance): void {
    if (!active?.alive) return
    const alive = state.generals.filter(g => g.alive)
    const maxHand = Math.max(...alive.map(g => g.hand.length))
    if (active.hand.length <= 0 || active.hand.length < maxHand) return
    for (const owner of alive) {
        if (owner === active || !hasSkill(owner, MOUZHANGXIU_FUXI)) continue
        if (owner.mouzhangxiuFuxiTurn === state.turnSerial) continue
        owner.mouzhangxiuFuxiTurn = state.turnSerial
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: indexOfGeneral(state, owner),
            context: {
                skillId: MOUZHANGXIU_FUXI,
                skillName: '附袭',
                description: `【${getGeneralName(active)}】手牌数为全场最多：交给其一张牌摸两张，或弃置其一张牌并视为对其使用【杀】？`,
                options: [
                    { action: 'give', label: '交给其一张牌，然后摸两张牌' },
                    { action: 'discard', label: '弃置其一张牌，然后视为对其使用一张【杀】' },
                    { action: 'decline', label: '不发动' },
                ],
                mouzhangxiu_fuxi_owner: indexOfGeneral(state, owner),
                mouzhangxiu_fuxi_target: indexOfGeneral(state, active),
            },
        })
        addLog(state, `【${getGeneralName(owner)}】可发动【附袭】`)
    }
}

const MOUZHANGXIU_FUXI_GIVE = 'mouzhangxiu_fuxi_give'
const MOUZHANGXIU_FUXI_DISCARD = 'mouzhangxiu_fuxi_discard'
const MOUZHANGXIU_HAOYI_GIVE = 'mouzhangxiu_haoyi_give'

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, MOUZHANGXIU_FUXI, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = skillPendingCtx(pending, MOUZHANGXIU_FUXI)
    const owner = state.generals[ctx.mouzhangxiu_fuxi_owner ?? -1] ?? general
    const target = state.generals[ctx.mouzhangxiu_fuxi_target ?? -1]
    if (!owner?.alive || !target?.alive) return
    const action = String((data as { action?: string }).action ?? 'decline')
    const ownerIdx = ctx.mouzhangxiu_fuxi_owner ?? indexOfGeneral(state, owner)
    const targetIdx = ctx.mouzhangxiu_fuxi_target ?? indexOfGeneral(state, target)
    if (action === 'give') {
        const pool = ownedCardsOf(owner)
        if (pool.length === 0) return
        askPickCard(state, owner, MOUZHANGXIU_FUXI_GIVE, '附袭', '选择交给其的一张牌', {
            count: 1, minCount: 1, candidateCardIds: pool.map(c => c.id),
            extra: { mouzhangxiu_fuxi_owner: ownerIdx, mouzhangxiu_fuxi_target: targetIdx },
        })
    } else if (action === 'discard') {
        const pool = ownedCardsOf(target)
        if (pool.length === 0) {
            const res = engineDeps().useVirtualSlash(state, owner, targetIdx, { label: '【附袭】' })
            if (res && 'error' in res) addLog(state, `【${getGeneralName(owner)}】【附袭】无法视为使用【杀】：${res.error}`)
            return
        }
        askPickCard(state, owner, MOUZHANGXIU_FUXI_DISCARD, '附袭', '选择弃置其一张牌', {
            count: 1, minCount: 1, candidateCardIds: pool.map(c => c.id),
            extra: { mouzhangxiu_fuxi_owner: ownerIdx, mouzhangxiu_fuxi_target: targetIdx },
        })
    }
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, MOUZHANGXIU_FUXI_GIVE, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, MOUZHANGXIU_FUXI)
    const owner = state.generals[ctx.mouzhangxiu_fuxi_owner ?? -1] ?? general
    const target = state.generals[ctx.mouzhangxiu_fuxi_target ?? -1]
    const id = (data.cardIds ?? [])[0] ?? data.cardId
    if (!owner?.alive || !target?.alive || !id) return { error: '请选择一张牌' }
    const card = findCardInHandOrEquip(owner, id as string)
    if (!card) return { error: '请选择自己的一张牌' }
    state.pendingResponseQueue.shift()
    const taken = detachCardFromHandOrEquip(state, owner, card.id)
    if ('error' in taken) return { error: taken.error }
    target.hand.push(taken)
    const drawn = drawToHand(state, owner, 2)
    addLog(state, `【${getGeneralName(owner)}】【附袭】交给【${getGeneralName(target)}】${cardFullName(taken)}，摸${drawn.length}张牌`)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, MOUZHANGXIU_FUXI_DISCARD, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, MOUZHANGXIU_FUXI)
    const owner = state.generals[ctx.mouzhangxiu_fuxi_owner ?? -1] ?? general
    const target = state.generals[ctx.mouzhangxiu_fuxi_target ?? -1]
    const id = (data.cardIds ?? [])[0] ?? data.cardId
    if (!owner?.alive || !target?.alive || !id) return { error: '请选择一张牌' }
    const card = findCardInHandOrEquip(target, id as string)
    if (!card) return { error: '请选择其一张牌' }
    state.pendingResponseQueue.shift()
    const taken = detachCardFromHandOrEquip(state, target, card.id)
    if ('error' in taken) return { error: taken.error }
    discardCardsOf(state, target, [taken])
    addLog(state, `【${getGeneralName(owner)}】【附袭】弃置【${getGeneralName(target)}】的${cardFullName(taken)}`)
    const res = engineDeps().useVirtualSlash(state, owner, indexOfGeneral(state, target), { label: '【附袭】' })
    if (res && 'error' in res) addLog(state, `【${getGeneralName(owner)}】【附袭】无法视为使用【杀】：${res.error}`)
}) as ResponseHandler)

export function maybeMouzhangxiuHaoyiEnd(state: GameState, general: GeneralInstance): void {
    if (!general?.alive || !hasSkill(general, MOUZHANGXIU_HAOYI)) return
    const turn = state.turnSerial
    const pool = getCentralCards(state).filter(c => isDamageCard(c) && c.dealtDamageTurn !== turn)
    if (pool.length === 0) return
    if (state.pendingResponseQueue.some(p => pendingCtx(p).skillId === MOUZHANGXIU_HAOYI)) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: MOUZHANGXIU_HAOYI,
            skillName: '豪义',
            description: `获得本回合进入弃牌堆的未造成伤害的伤害牌（${pool.length}张）？`,
            options: [
                { action: 'confirm', label: '获得这些牌' },
                { action: 'decline', label: '不发动' },
            ],
            mouzhangxiu_haoyi_owner: indexOfGeneral(state, general),
            mouzhangxiu_haoyi_cards: pool.map(c => c.id),
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【豪义】`)
}

function pushMouzhangxiuHaoyiGive(state: GameState, owner: GeneralInstance, ids: string[], step: number): void {
    if (step >= ids.length) return
    const cardId = ids[step]
    const card = owner.hand.find(c => c.id === cardId)
    if (!card) {
        pushMouzhangxiuHaoyiGive(state, owner, ids, step + 1)
        return
    }
    const options = state.generals
        .map((g, idx) => g.alive && g !== owner
            ? { action: `give_${idx}`, label: `将${cardFullName(card)}交给【${getGeneralName(g)}】` }
            : undefined)
        .filter((o): o is { action: string; label: string } => !!o)
    options.push({ action: 'keep', label: '留在手里（不分配）' })
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, owner),
        context: {
            skillId: MOUZHANGXIU_HAOYI_GIVE,
            skillName: '豪义',
            description: `分配${cardFullName(card)}（${step + 1}/${ids.length}）`,
            options,
            mouzhangxiu_haoyi_owner: indexOfGeneral(state, owner),
            mouzhangxiu_haoyi_giveIds: ids,
            mouzhangxiu_haoyi_giveStep: step,
        },
    })
    addLog(state, `【${getGeneralName(owner)}】【豪义】选择是否将${cardFullName(card)}分配给其他角色`)
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, MOUZHANGXIU_HAOYI, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = skillPendingCtx(pending, MOUZHANGXIU_HAOYI)
    const owner = state.generals[ctx.mouzhangxiu_haoyi_owner ?? -1] ?? general
    if (!owner?.alive) return
    if (String((data as { action?: string }).action ?? 'decline') !== 'confirm') return
    const ids = new Set(ctx.mouzhangxiu_haoyi_cards ?? [])
    const gained: Card[] = []
    for (let i = state.discard.length - 1; i >= 0; i--) {
        const c = state.discard[i]
        if (!ids.has(c.id)) continue
        state.discard.splice(i, 1)
        clearCentralMark(c)
        gained.push(c)
    }
    owner.hand.push(...gained)
    addLog(state, `【${getGeneralName(owner)}】【豪义】获得${gained.map(c => cardFullName(c)).join('、') || '0张牌'}`)
    if (gained.length > 0) {
        pushMouzhangxiuHaoyiGive(state, owner, gained.map(c => c.id), 0)
    }
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, MOUZHANGXIU_HAOYI_GIVE, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, MOUZHANGXIU_HAOYI)
    state.pendingResponseQueue.shift()
    const owner = state.generals[ctx.mouzhangxiu_haoyi_owner ?? -1] ?? general
    if (!owner?.alive) return
    const ids = ctx.mouzhangxiu_haoyi_giveIds ?? []
    const step = ctx.mouzhangxiu_haoyi_giveStep ?? 0
    const cardId = ids[step]
    const action = String((data as { action?: string }).action ?? 'keep')
    if (cardId && action.startsWith('give_')) {
        const targetIdx = Number(action.slice(5))
        const target = state.generals[targetIdx]
        const card = owner.hand.find(c => c.id === cardId)
        if (target?.alive && target !== owner && card) {
            const hi = owner.hand.findIndex(c => c.id === cardId)
            if (hi >= 0) owner.hand.splice(hi, 1)
            target.hand.push(card)
            addLog(state, `【${getGeneralName(owner)}】【豪义】将${cardFullName(card)}交给【${getGeneralName(target)}】`)
        }
    }
    pushMouzhangxiuHaoyiGive(state, owner, ids, step + 1)
}) as ResponseHandler)

// ── 曹嵩 · 礼赂 / 翊正 ──
function finishCaosongLiluTail(state: GameState, owner: GeneralInstance, skipAction: boolean): void {
    if (!owner?.alive) return
    if (runDrawPhaseEndSkills(state, owner, skipAction)) return
    finishDrawPhaseTail(state, owner, skipAction)
}

function finishCaosongLilu(state: GameState, owner: GeneralInstance, skipAction: boolean): void {
    if (!owner?.alive) return
    const others = othersAlive(state, owner)
    if (others.length === 0 || owner.hand.length === 0) {
        finishCaosongLiluTail(state, owner, skipAction)
        return
    }
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, owner),
        context: {
            skillId: CAOSONG_LILU_TARGET,
            skillName: '礼赂',
            description: '选择一名其他角色，交给其至少一张手牌',
            candidateIndices: others.map(g => indexOfGeneral(state, g)),
            caosong_lilu_owner: indexOfGeneral(state, owner),
            caosong_lilu_skipAction: skipAction,
        },
    })
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, CAOSONG_LILU, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = skillPendingCtx(pending, CAOSONG_LILU)
    const owner = state.generals[ctx.caosong_lilu_owner ?? -1] ?? general
    const skipAction = Boolean(ctx.caosong_lilu_skipAction)
    if (!owner?.alive) return
    if (String((data as { action?: string }).action ?? 'decline') === 'confirm') {
        const cap = Math.min(5, owner.maxHp)
        const need = Math.max(0, cap - owner.hand.length)
        const drawn = drawToHand(state, owner, need)
        addLog(state, `【${getGeneralName(owner)}】【礼赂】将手牌摸至${owner.hand.length}张（摸${drawn.length}张）`)
        finishCaosongLilu(state, owner, skipAction)
        return
    }
    finishCaosongLiluTail(state, owner, skipAction)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, CAOSONG_LILU_TARGET, ((state, general, pending, data) => {
    const ti = readTargetIndices(data)[0]
    const target = ti !== undefined ? state.generals[ti] : undefined
    if (!target?.alive || target === general) return { error: '请选择一名其他存活角色' }
    state.pendingResponseQueue.shift()
    const ctx = skillPendingCtx(pending, CAOSONG_LILU)
    const owner = state.generals[ctx.caosong_lilu_owner ?? -1] ?? general
    const skipAction = Boolean(ctx.caosong_lilu_skipAction)
    if (!owner?.alive) return
    if (owner.hand.length === 0) {
        finishCaosongLiluTail(state, owner, skipAction)
        return
    }
    askPickCard(state, owner, CAOSONG_LILU_PICK, '礼赂',
        `选择交给【${getGeneralName(target)}】的至少一张手牌`, {
            count: owner.hand.length,
            minCount: 1,
            mode: 'give',
            candidateCardIds: owner.hand.map(c => c.id),
            extra: {
                caosong_lilu_owner: indexOfGeneral(state, owner),
                caosong_lilu_target: indexOfGeneral(state, target),
                caosong_lilu_skipAction: skipAction,
            },
        })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, CAOSONG_LILU_PICK, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, CAOSONG_LILU)
    const owner = state.generals[ctx.caosong_lilu_owner ?? -1] ?? general
    const target = state.generals[ctx.caosong_lilu_target ?? -1]
    const skipAction = Boolean(ctx.caosong_lilu_skipAction)
    const rawIds = (data as any)?.cardIds as string[] | undefined
    const ids = [...new Set(rawIds ?? ((data as any)?.cardId ? [String((data as any).cardId)] : []))]
    if (ids.length === 0) return { error: '请至少交给一张手牌' }
    const cards: Card[] = []
    for (const id of ids) {
        const c = owner?.hand.find(h => h.id === id)
        if (!c) return { error: '请选择手牌' }
        cards.push(c)
    }
    state.pendingResponseQueue.shift()
    if (!owner?.alive || !target?.alive) return
    for (const c of cards) {
        const hi = owner.hand.findIndex(h => h.id === c.id)
        if (hi >= 0) owner.hand.splice(hi, 1)
        target.hand.push(c)
    }
    const given = cards.length
    addLog(state, `【${getGeneralName(owner)}】【礼赂】交给【${getGeneralName(target)}】${cards.map(c => cardFullName(c)).join('、')}`)
    if (given > (owner.caosongLiluLastGiven ?? 0)) {
        owner.maxHp += 1
        recoverHp(state, owner, 1)
        addLog(state, `【${getGeneralName(owner)}】【礼赂】给出牌数大于上次，体力上限+1并回复1点体力`)
    }
    owner.caosongLiluLastGiven = given
    finishCaosongLiluTail(state, owner, skipAction)
}) as ResponseHandler)

export function maybeCaosongYizhengEnd(state: GameState, general: GeneralInstance): void {
    if (!general?.alive || !hasSkill(general, CAOSONG_YIZHENG)) return
    if (general.caosongYizhengTarget !== undefined) return
    const cands = othersAlive(state, general).map(g => indexOfGeneral(state, g))
    if (cands.length === 0) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: CAOSONG_YIZHENG,
            skillName: '翊正',
            description: '选择一名其他角色：直到你的下回合开始，其造成伤害或回复体力时，若其体力上限小于你，你减1点体力上限，此伤害值或回复值+1',
            options: [
                { action: 'confirm', label: '选择一名其他角色' },
                { action: 'decline', label: '不发动' },
            ],
            targetSelectOnActivate: true,
            minTargets: 1,
            maxTargets: 1,
            targetCandidates: cands,
            caosong_yizheng_owner: indexOfGeneral(state, general),
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【翊正】`)
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, CAOSONG_YIZHENG, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = skillPendingCtx(pending, CAOSONG_YIZHENG)
    const owner = state.generals[ctx.caosong_yizheng_owner ?? -1] ?? general
    if (!owner?.alive) return
    if (String((data as { action?: string }).action ?? 'decline') !== 'confirm') return
    const ti = readTargetIndices(data)[0]
    const target = ti !== undefined ? state.generals[ti] : undefined
    if (!target?.alive || target === owner) return
    owner.caosongYizhengTarget = indexOfGeneral(state, target)
    addLog(state, `【${getGeneralName(owner)}】【翊正】选择【${getGeneralName(target)}】（直到${getGeneralName(owner)}下回合开始）`)
}) as ResponseHandler)

export function maybeCaosongYizhengOwnerTurnStart(state: GameState, general: GeneralInstance): void {
    if (!general?.alive) return
    if (general.caosongYizhengTarget === undefined) return
    const prev = state.generals[general.caosongYizhengTarget]
    general.caosongYizhengTarget = undefined
    addLog(state, `【${getGeneralName(general)}】【翊正】下回合开始，${prev ? `对【${getGeneralName(prev)}】的` : ''}效果结束`)
}

registerDamageModifyHook('amount', 245, (ctx) => {
    const { state, attacker, target, amount } = ctx
    if (amount <= 0 || !attacker || attacker === target) return 0
    const attackerIdx = indexOfGeneral(state, attacker)
    const owner = state.generals.find(g => g.alive && g.caosongYizhengTarget === attackerIdx && hasSkill(g, CAOSONG_YIZHENG))
    if (!owner || attacker.maxHp >= owner.maxHp) return 0
    if (ctx.staticDone.has('caosong_yizheng')) return 0
    ctx.staticDone.add('caosong_yizheng')
    owner.maxHp = Math.max(0, owner.maxHp - 1)
    if (owner.hp > owner.maxHp) owner.hp = owner.maxHp
    addLog(state, `【${getGeneralName(owner)}】【翊正】体力上限-1，【${getGeneralName(attacker)}】造成的伤害+1`)
    return 1
})

registerHealPreHook((state, target, amount) => {
    if (amount <= 0) return amount
    const targetIdx = indexOfGeneral(state, target)
    const owner = state.generals.find(g => g.alive && g.caosongYizhengTarget === targetIdx && hasSkill(g, CAOSONG_YIZHENG))
    if (!owner || target.maxHp >= owner.maxHp) return amount
    owner.maxHp = Math.max(0, owner.maxHp - 1)
    if (owner.hp > owner.maxHp) owner.hp = owner.maxHp
    addLog(state, `【${getGeneralName(owner)}】【翊正】体力上限-1，【${getGeneralName(target)}】回复值+1`)
    return amount + 1
})

// ── 曹宪 · 灵犀 / 知否 ──
const ASK_CAOXIAN_LINGXI = 'caoxian_lingxi_pick'

export function maybeCaoxianLingxiStartPhase(state: GameState, general: GeneralInstance): void {
    if (!general?.alive || !hasSkill(general, CAOXIAN_LINGXI)) return
    if (general.hand.length === 0) return
    const key = currentPhaseKey(state)
    if (general.caoxianLingxiPhaseKey === key) return
    general.caoxianLingxiPhaseKey = key
    askPickCard(state, general, ASK_CAOXIAN_LINGXI, '灵犀',
        '将至多体力上限张手牌置于你的武将牌上，称为“翼”', {
            count: Math.min(general.maxHp, general.hand.length),
            mode: 'show',
            candidateCardIds: general.hand.map(c => c.id),
            extra: { caoxian_lingxi_owner: indexOfGeneral(state, general), caoxian_lingxi_phase: 'start' },
        })
    addLog(state, `【${getGeneralName(general)}】可发动【灵犀】`)
}

registerSkillResponse(ResponseType.SKILL_PICK_CARD, ASK_CAOXIAN_LINGXI, ((state, _general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = skillPendingCtx(pending, CAOXIAN_LINGXI)
    const owner = state.generals[ctx.caoxian_lingxi_owner ?? -1]
    const isEnd = ctx.caoxian_lingxi_phase === 'end'
    const resumeEnd = () => {
        if (isEnd && owner?.alive) enterDiscardPhaseOrSkip(state, owner)
    }
    if (!owner?.alive) return
    const d = data as { action?: string; cardIds?: string[]; cardId?: string }
    if (d.action === 'decline') {
        resumeEnd()
        return
    }
    const ids = [...new Set(d.cardIds ?? (d.cardId ? [d.cardId] : []))].slice(0, owner.maxHp)
    const cards = ids.map(id => owner.hand.find(c => c.id === id)).filter((c): c is Card => !!c)
    if (cards.length === 0) {
        resumeEnd()
        return
    }
    owner.hand = owner.hand.filter(c => !cards.some(x => x.id === c.id))
    owner.caoxianYiCards = [...(owner.caoxianYiCards ?? []), ...cards]
    addLog(state, `【${getGeneralName(owner)}】【灵犀】${isEnd ? '出牌阶段结束，' : ''}将${cards.map(c => cardFullName(c)).join('、')}置于武将牌上，称为“翼”`)
    resumeEnd()
}) as ResponseHandler)

export function maybeCaoxianLingxiEndPhase(state: GameState, general: GeneralInstance): void {
    if (!general?.alive || !hasSkill(general, CAOXIAN_LINGXI)) return
    if (general.hand.length === 0) return
    const key = currentPhaseKey(state)
    if (general.caoxianLingxiEndPhaseKey === key) return
    general.caoxianLingxiEndPhaseKey = key
    askPickCard(state, general, ASK_CAOXIAN_LINGXI, '灵犀',
        '出牌阶段结束：将至多体力上限张手牌置于你的武将牌上，称为“翼”', {
            count: Math.min(general.maxHp, general.hand.length),
            mode: 'show',
            candidateCardIds: general.hand.map(c => c.id),
            extra: { caoxian_lingxi_owner: indexOfGeneral(state, general), caoxian_lingxi_phase: 'end' },
        })
    addLog(state, `【${getGeneralName(general)}】可发动【灵犀】（出牌阶段结束）`)
}

function caoxianYiSuitCount(owner: GeneralInstance): number {
    const suits = new Set<string>()
    for (const c of owner.caoxianYiCards ?? []) {
        if (c.suit && c.suit !== CardSuit.NONE) suits.add(c.suit)
    }
    return suits.size
}

function caoxianAdjustHandAfterYiRemoved(state: GameState, owner: GeneralInstance): void {
    const targetCount = caoxianYiSuitCount(owner) * 2
    if (owner.hand.length < targetCount) {
        const drawn = drawToHand(state, owner, targetCount - owner.hand.length)
        addLog(state, `【${getGeneralName(owner)}】【灵犀】“翼”包含${caoxianYiSuitCount(owner)}种花色，将手牌补至${targetCount}张（摸${drawn.length}张）`)
    } else if (owner.hand.length > targetCount) {
        const need = owner.hand.length - targetCount
        const removed = owner.hand.splice(targetCount, need)
        if (removed.length > 0) discardCardsOf(state, owner, removed)
        addLog(state, `【${getGeneralName(owner)}】【灵犀】“翼”包含${caoxianYiSuitCount(owner)}种花色，将手牌弃至${targetCount}张`)
    }
}

registerCardUsedHook((state, user) => {
    if (!user.alive || !hasSkill(user, CAOXIAN_ZHIFOU)) return
    if (state.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'caoxian_zhifou_trigger')) return
    const turn = state.turnSerial ?? 0
    const used = user.caoxianZhifouTurn === turn ? (user.caoxianZhifouOptions ?? []) : []
    const remaining = [1, 2, 3].filter(o => !used.includes(o))
    if (remaining.length === 0) return
    const count = user.caoxianZhifouTurn === turn ? (user.caoxianZhifouCount ?? 0) : 0
    const x = Math.max(1, count + 1)
    const yi = user.caoxianYiCards ?? []
    if (yi.length < x) return
    const cands = state.generals.map((g, i) => ({ g, i })).filter(({ g }) => g.alive).map(({ i }) => i)
    if (cands.length === 0) return
    const optionLabels: Record<number, string> = {
        1: '将一张牌置入“翼”',
        2: '弃置两张牌',
        3: '失去1点体力',
    }
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, user),
        context: {
            skillId: 'caoxian_zhifou_trigger',
            skillName: '知否',
            description: `移去${x}张“翼”，令一名角色执行本回合未选择过的一项？`,
            options: [
                ...remaining.map(o => ({ action: String(o), label: optionLabels[o] })),
                { action: 'decline', label: '不发动' },
            ],
            targetSelectOnActivate: true,
            minTargets: 1,
            maxTargets: 1,
            targetCandidates: cands,
            caoxian_zhifou_owner: indexOfGeneral(state, user),
            caoxian_zhifou_remove: x,
        },
    })
    addLog(state, `【${getGeneralName(user)}】可发动【知否】`)
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'caoxian_zhifou_trigger', ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = skillPendingCtx(pending, CAOXIAN_ZHIFOU)
    const owner = state.generals[ctx.caoxian_zhifou_owner ?? -1] ?? general
    if (!owner?.alive) return
    const action = String((data as { action?: string }).action ?? 'decline')
    if (!['1', '2', '3'].includes(action)) return
    const opt = Number(action)
    const turn = state.turnSerial ?? 0
    if (owner.caoxianZhifouTurn !== turn) {
        owner.caoxianZhifouTurn = turn
        owner.caoxianZhifouCount = 0
        owner.caoxianZhifouOptions = []
    }
    const used = owner.caoxianZhifouOptions ?? []
    if (used.includes(opt)) return
    const removeCount = ctx.caoxian_zhifou_remove ?? 1
    const yi = owner.caoxianYiCards ?? []
    if (yi.length < removeCount) return
    const removed = yi.splice(0, removeCount)
    owner.caoxianYiCards = yi
    if (removed.length > 0) discardCardsOf(state, owner, removed)
    owner.caoxianZhifouOptions = [...used, opt]
    owner.caoxianZhifouCount = (owner.caoxianZhifouCount ?? 0) + 1
    addLog(state, `【${getGeneralName(owner)}】【知否】移去${removed.length}张“翼”，选择第${opt}项`)
    caoxianAdjustHandAfterYiRemoved(state, owner)
    const ti = readTargetIndices(data)[0]
    const target = ti !== undefined ? state.generals[ti] : undefined
    if (!target?.alive) return
    if (opt === 1 || opt === 2) {
        const pool: Card[] = opt === 1
            ? [...target.hand]
            : [...target.hand, ...Object.values(target.equip).filter((c): c is Card => !!c)]
        if (pool.length === 0) {
            addLog(state, opt === 1 ? `【${getGeneralName(target)}】没有手牌可置入“翼”` : `【${getGeneralName(target)}】没有牌可弃置`)
            return
        }
        askPickCard(state, target, CAOXIAN_ZHIFOU_PICK, '知否',
            opt === 1 ? '选择一张手牌置入“翼”' : '选择两张牌弃置', {
                count: opt === 1 ? 1 : 2,
                minCount: opt === 1 ? 1 : 2,
                mode: 'discard',
                candidateCardIds: pool.map(c => c.id),
                extra: {
                    caoxian_zhifou_opt: opt,
                    caoxian_zhifou_target: indexOfGeneral(state, target),
                    caoxian_zhifou_owner: indexOfGeneral(state, owner),
                },
                immediate: true,
            })
    } else if (opt === 3) {
        loseHp(state, target, 1)
        addLog(state, `【${getGeneralName(owner)}】【知否】令【${getGeneralName(target)}】失去1点体力`)
    }
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, CAOXIAN_ZHIFOU_PICK, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, CAOXIAN_ZHIFOU)
    const opt = Number(ctx.caoxian_zhifou_opt)
    const owner = state.generals[Number(ctx.caoxian_zhifou_owner ?? -1)]
    const target = general
    const targetIdx = Number(ctx.caoxian_zhifou_target ?? -1)
    if (targetIdx >= 0 && targetIdx !== indexOfGeneral(state, general)) return { error: '不是你需要响应' }
    const ids = ((data as { cardIds?: string[]; cardId?: string }).cardIds
        ?? ((data as { cardId?: string }).cardId ? [(data as { cardId?: string }).cardId!] : []))
        .filter((id, i, arr) => arr.indexOf(id) === i)
    const inPool = (id: string) =>
        target.hand.some(c => c.id === id) || Object.values(target.equip).some(c => c?.id === id)
    const rows: Card[] = []
    for (const id of ids) {
        if (!inPool(id)) continue
        const detached = detachCardFromHandOrEquip(state, target, id)
        if ('error' in detached) continue
        rows.push(detached)
    }
    const need = opt === 1 ? 1 : 2
    if (rows.length !== need) return { error: `请选择${need}张牌` }
    state.pendingResponseQueue.shift()
    if (opt === 1) {
        const card = rows[0]
        if (owner?.alive) owner.caoxianYiCards = [...(owner.caoxianYiCards ?? []), card]
        addLog(state, `【${getGeneralName(owner)}】【知否】令【${getGeneralName(target)}】将${cardFullName(card)}置入“翼”`)
    } else {
        discardCardsOf(state, target, rows)
        addLog(state, `【${getGeneralName(owner)}】【知否】令【${getGeneralName(target)}】弃置${rows.map(c => cardFullName(c)).join('、')}`)
    }
}) as ResponseHandler)

// ── 管宁 · 遁世 ──
const GUANNING_DUNSHI_NAMES = ['杀', '闪', '桃', '酒']

export function maybeGuanningDunshiActionStart(state: GameState, general: GeneralInstance): void {
    if (!general?.alive || !hasSkill(general, GUANNING_DUNSHI)) return
    const turn = state.turnSerial ?? 0
    if (general.guanningDunshiTurn === turn) return
    const deleted = general.guanningDunshiDeletedNames ?? []
    const names = GUANNING_DUNSHI_NAMES.filter(n => !deleted.includes(n))
    if (names.length === 0) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: GUANNING_DUNSHI,
            skillName: '遁世',
            description: '视为使用或打出一张基本牌（每回合限一次）？',
            options: [
                ...names.map(n => ({ action: n, label: `视为使用或打出【${n}】` })),
                { action: 'decline', label: '不发动' },
            ],
            guanning_dunshi_owner: indexOfGeneral(state, general),
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【遁世】`)
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, GUANNING_DUNSHI, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = skillPendingCtx(pending, GUANNING_DUNSHI)
    const owner = state.generals[ctx.guanning_dunshi_owner ?? -1] ?? general
    if (!owner?.alive) return
    const action = String((data as { action?: string }).action ?? 'decline')
    const deleted = owner.guanningDunshiDeletedNames ?? []
    if (!GUANNING_DUNSHI_NAMES.includes(action) || deleted.includes(action)) return
    const turn = state.turnSerial ?? 0
    if (owner.guanningDunshiTurn === turn) return
    owner.guanningDunshiTurn = turn
    owner.guanningDunshiCardName = action
    owner.guanningDunshiActiveIndex = state.activeGeneralIndex
    owner.guanningDunshiPendingDamageTurn = turn
    owner.guanningDunshiEffectDoneTurn = undefined
    if (action === '杀') {
        const targets = othersAlive(state, owner).filter(t => getAttackRange(owner, t, state.generals).inRange)
        if (targets.length === 0) {
            addLog(state, `【${getGeneralName(owner)}】【遁世】没有攻击范围内的目标，无法视为使用【杀】`)
        } else {
            // 视为使用【杀】须由管宁本人选择目标，不能由引擎自动挑第一个角色
            state.pendingResponseQueue.push({
                type: ResponseType.SKILL_CHOOSE_TARGET,
                targetGeneralIndex: indexOfGeneral(state, owner),
                context: {
                    skillId: 'guanning_dunshi_slash_target',
                    skillName: '遁世',
                    description: '将此牌视为【杀】使用，选择目标（可放弃）',
                    candidateIndices: targets.map(t => indexOfGeneral(state, t)),
                    guanning_dunshi_owner: indexOfGeneral(state, owner),
                },
            })
            addLog(state, `【${getGeneralName(owner)}】【遁世】选择视为使用【杀】的目标`)
        }
    } else if (action === '闪') {
        addLog(state, `【${getGeneralName(owner)}】【遁世】视为打出一张【闪】`)
    } else if (action === '桃') {
        if (owner.hp < owner.maxHp) recoverHp(state, owner, 1)
        addLog(state, `【${getGeneralName(owner)}】【遁世】视为使用一张【桃】`)
    } else if (action === '酒') {
        const ok = drinkVirtualWine(state, owner)
        addLog(state, `【${getGeneralName(owner)}】【遁世】${ok ? '视为使用一张【酒】' : '本回合已使用过【酒】，视为使用【酒】失败'}`)
    }
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'guanning_dunshi_slash_target', ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = pendingCtx(pending)
    const owner = state.generals[ctx.guanning_dunshi_owner ?? -1] ?? general
    if (!owner?.alive) return
    const candidates = (ctx.candidateIndices as number[] | undefined) ?? []
    const targetIdx = Number((data as { targetIndex?: number }).targetIndex ?? -1)
    if (targetIdx < 0 || !candidates.includes(targetIdx) || !state.generals[targetIdx]?.alive) {
        addLog(state, `【${getGeneralName(owner)}】【遁世】放弃使用【杀】`)
        return
    }
    const target = state.generals[targetIdx]
    const res = engineDeps().useVirtualSlash(state, owner, targetIdx, { label: '【遁世】' })
    if (res && 'error' in res) addLog(state, `【${getGeneralName(owner)}】【遁世】无法使用【杀】：${res.error}`)
    else addLog(state, `【${getGeneralName(owner)}】【遁世】视为对【${getGeneralName(target)}】使用一张【杀】`)
}) as ResponseHandler)

registerDamageAftershock('afterDamageAny', 270, ({ state, attacker, target, amount }) => {
    if (!attacker || amount <= 0) return
    const attackerIdx = indexOfGeneral(state, attacker)
    for (const owner of state.generals) {
        if (!owner.alive || !hasSkill(owner, GUANNING_DUNSHI)) continue
        if (owner.guanningDunshiPendingDamageTurn !== state.turnSerial) continue
        if (owner.guanningDunshiActiveIndex !== attackerIdx) continue
        if (owner.guanningDunshiEffectDoneTurn === state.turnSerial) continue
        if (state.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'guanning_dunshi_damage')) continue
        owner.guanningDunshiEffectDoneTurn = state.turnSerial
        owner.guanningDunshiPendingDamageTurn = undefined
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: indexOfGeneral(state, owner),
            context: {
                skillId: 'guanning_dunshi_damage',
                skillName: '遁世',
                description: `【${getGeneralName(attacker)}】本次造成${amount}点伤害：选择两项执行`,
                options: [
                    { action: '12', label: '1.防止此伤害并令其获得“仁义礼智信”技能；2.减1点体力上限摸X张牌' },
                    { action: '13', label: '1.防止此伤害并令其获得“仁义礼智信”技能；3.删除本次视为使用的牌名' },
                    { action: '23', label: '2.减1点体力上限摸X张牌；3.删除本次视为使用的牌名' },
                ],
                guanning_dunshi_owner: indexOfGeneral(state, owner),
                guanning_dunshi_attacker: attackerIdx,
                guanning_dunshi_target: indexOfGeneral(state, target),
                guanning_dunshi_amount: amount,
                guanning_dunshi_card_name: owner.guanningDunshiCardName ?? '',
            },
        })
        addLog(state, `【${getGeneralName(owner)}】【遁世】${getGeneralName(attacker)}造成伤害，选择两项`)
    }
})

const GUANNING_RYZQ_SKILLS = [
    'liubei_jie_rende', 'caochong_shu_renxin', 'caochong_renxin', 'liuzhang_mou_renshan', 'luotong_renzheng',
    'guanyu_zhongyi', 'zhouchu_yilie', 'guanyu_jie_yijue', 'guanyu_sp_yijue', 'taishici_tianyi',
    'gongsunzan_yicong', 'jiangqin_shangyi', 'mouzhangxiu_haoyi', 'taoqian_yixiang',
    'zhangxuan_tongli', 'caosong_lilu',
    'huangyueying_jizhi', 'huangyueying_jie_jizhi', 'ganfuren_zhijie', 'lusu_jing_zhimeng',
    'xunyou_zhiyu', 'xunyou_jie_zhiyu', 'chengong_zhichi', 'chengong_jie_zhichi', 'zhongyu_zhidui',
    'yanghu_chongxin', 'zhangjiao_zhi_zhongxin',
]

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'guanning_dunshi_grant_skill', ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = pendingCtx(pending)
    const attacker = state.generals[Number(ctx.guanning_dunshi_attacker ?? -1)]
    if (!attacker?.alive) return
    const rawAction = String((data as { action?: string }).action ?? '')
    const skillId = rawAction.startsWith('skill:') ? rawAction.slice('skill:'.length) : rawAction
    if (!GUANNING_RYZQ_SKILLS.includes(skillId)
        || hasSkill(attacker, skillId) || attacker.acquiredSkills.includes(skillId)) return
    attacker.acquiredSkills.push(skillId)
    addLog(state, `【${getGeneralName(attacker)}】获得技能「${getSkillDefById(skillId)?.name ?? skillId}」`)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'guanning_dunshi_damage', ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = skillPendingCtx(pending, GUANNING_DUNSHI)
    const owner = state.generals[ctx.guanning_dunshi_owner ?? -1] ?? general
    if (!owner?.alive) return
    const action = String((data as { action?: string }).action ?? 'decline')
    if (!['12', '13', '23'].includes(action)) return
    const attacker = state.generals[ctx.guanning_dunshi_attacker ?? -1]
    const target = state.generals[ctx.guanning_dunshi_target ?? -1]
    const amount = ctx.guanning_dunshi_amount ?? 0
    if (action.includes('1')) {
        if (target?.alive && amount > 0) {
            const healed = Math.min(amount, target.maxHp - target.hp)
            if (healed > 0) recoverHp(state, target, healed)
        }
        addLog(state, `【${getGeneralName(owner)}】【遁世】防止此伤害`)
        if (attacker?.alive) {
            const attackerIdx = indexOfGeneral(state, attacker)
            const grantPool = GUANNING_RYZQ_SKILLS.filter(id => !hasSkill(attacker, id)
                && !attacker.acquiredSkills.includes(id))
            const grantThree = grantPool.slice(0, 3)
            if (grantThree.length > 0) {
                // 选项 1 的“三选一”必须由管宁本人（技能发动者）人工选择，不能由引擎替选第一个
                state.pendingResponseQueue.unshift({
                    type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                    targetGeneralIndex: indexOfGeneral(state, owner),
                    context: {
                        skillId: 'guanning_dunshi_grant_skill',
                        skillName: '遁世',
                        description: `选择令【${getGeneralName(attacker)}】获得的“仁义礼智信”技能`,
                        mandatory: true,
                        options: grantThree.map(id => ({
                            action: `skill:${id}`,
                            label: `获得技能「${getSkillDefById(id)?.name ?? id}」`,
                        })),
                        guanning_dunshi_owner: indexOfGeneral(state, owner),
                        guanning_dunshi_attacker: attackerIdx,
                    },
                })
                addLog(state, `【${getGeneralName(owner)}】【遁世】令【${getGeneralName(attacker)}】从三个未拥有技能中选择一个获得`)
            } else {
                addLog(state, `【${getGeneralName(attacker)}】已拥有全部“仁义礼智信”技能，无法获得新技能`)
            }
        }
    }
    if (action.includes('2')) {
        owner.maxHp = Math.max(0, owner.maxHp - 1)
        if (owner.hp > owner.maxHp) owner.hp = owner.maxHp
        const x = owner.guanningDunshiOpt3Count ?? 0
        const drawn = drawToHand(state, owner, x)
        addLog(state, `【${getGeneralName(owner)}】【遁世】体力上限-1，摸${drawn.length}张牌`)
    }
    if (action.includes('3')) {
        owner.guanningDunshiOpt3Count = (owner.guanningDunshiOpt3Count ?? 0) + 1
        const name = String(ctx.guanning_dunshi_card_name ?? '')
        const deleted = owner.guanningDunshiDeletedNames ?? []
        if (name && !deleted.includes(name)) {
            owner.guanningDunshiDeletedNames = [...deleted, name]
            addLog(state, `【${getGeneralName(owner)}】【遁世】删除描述中的【${name}】`)
        }
    }
}) as ResponseHandler)
