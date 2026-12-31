/**
 * 技能实现：谋鲁肃 / 曹婴，以及界夏侯氏 / 界陈群的改动部分。
 *
 * 与 huanjie / liujinliupei 同构：主动技走技能注册表，触发型技能由
 * index.ts / turn-* / damage.ts 调用本文件导出的 maybe* / trigger* 函数。
 */
import {
    Card, CardCategory, GameState, GeneralInstance, ResponseType, TrickCardName,
} from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { cardFullName, isSlashCard } from '../card-utils'
import { getGeneralName } from '../generals'
import { pendingCtx } from '../pending-context'
import { randomInt } from '../rng'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler, type SkillHandler } from '../skill-registry'
import { resolveSkillX } from './skill-x'
import {
    currentPhaseKey, hasCardInArea, hasSkill, isLimitedSkillSpent,
    indexOfGeneral, recoverHp, tryResetChain,
} from './base'
import { askChooseTarget, askSkill, chainGeneral, drawForGeneral, loseHp } from './damage'
import { registerDamageAftershock } from './damage-aftershock'
import { registerDeathBeforeDiscardHook } from './dying-hooks'
import { registerRecastHook } from './recast-hooks'

const draw = (state: GameState, general: GeneralInstance, n: number): Card[] => {
    const drawn = drawForGeneral(state, general, n)
    general.hand.push(...drawn)
    return drawn
}

const otherAlive = (state: GameState, self: GeneralInstance): GeneralInstance[] =>
    state.generals.filter(g => g.alive && g !== self)

/** 伤害类锦囊（【决斗】/【南蛮入侵】/【万箭齐发】/【火攻】） */
const DAMAGE_TRICKS: ReadonlySet<string> = new Set([
    TrickCardName.DUEL, TrickCardName.BARBARIANS, TrickCardName.ARROWS, TrickCardName.FIRE_ATTACK,
])

// ─────────────────────────────────────────────────────────────
// 谋鲁肃 · 英略
// ─────────────────────────────────────────────────────────────

/** 英略（谋鲁肃）：两项各限一次，压低/补牌并挂上后续阶段的修正 */
const runLusuMouYinglue: SkillHandler = (state, general, data) => {
    if (!hasSkill(general, 'lusu_mou_yinglue')) return { error: '你没有此技能' }
    const key = currentPhaseKey(state)
    if (general.yingluePhaseKey !== key) {
        general.yingluePhaseKey = key
        general.yinglueUsed = []
    }
    const rawMode = data.extra?.mode ?? (data as { action?: string }).action
    const mode = rawMode === 'hp' || rawMode === 'draw' ? rawMode : undefined
    if (!mode) return { error: '请选择一项' }
    if ((general.yinglueUsed ?? []).includes(mode)) return { error: '本阶段已发动过该项' }
    const targetIdx = (data.targetIndices ?? [])[0]
    const target = targetIdx === undefined ? undefined : state.generals[targetIdx]
    if (!target?.alive) return { error: '请选择一名角色' }
    general.yinglueUsed = [...(general.yinglueUsed ?? []), mode]
    if (mode === 'hp') {
        loseHp(state, target, 1)
        target.yinglueDrawBonus = (target.yinglueDrawBonus ?? 0) + 2
        addLog(state, `【${getGeneralName(general)}】【英略】令【${getGeneralName(target)}】失去1点体力，其下个摸牌阶段摸牌数+2`)
        return
    }
    const drawn = draw(state, target, 2)
    target.yinglueDiscardPenalty = (target.yinglueDiscardPenalty ?? 0) + 2
    addLog(state, `【${getGeneralName(general)}】【英略】令【${getGeneralName(target)}】摸${drawn.length}张牌，其下个弃牌阶段手牌上限-2`)
}
registerSkillHandler('lusu_mou_yinglue', runLusuMouYinglue)

// ─────────────────────────────────────────────────────────────
// 谋鲁肃 · 盟势
// ─────────────────────────────────────────────────────────────

/** 盟势（谋鲁肃）：限定技，结束阶段失去X点体力并调平两名角色的体力 */
const runLusuMouMengshi: SkillHandler = (state, general, data) => {
    if (!hasSkill(general, 'lusu_mou_mengshi')) return { error: '你没有此技能' }
    if (general.usedLimitedSkills.includes('lusu_mou_mengshi')) return { error: '此限定技已使用' }
    const selfIdx = indexOfGeneral(state, general)
    const picks = [...new Set((data.targetIndices ?? []).filter(i => i !== selfIdx))]
    if (picks.length !== 2) return { error: '请选择两名其他角色' }
    if (!state.generals[picks[0]]?.alive || !state.generals[picks[1]]?.alive) {
        return { error: '请选择两名存活的其他角色' }
    }
    resolveMengshi(state, general, picks)
}
registerSkillHandler('lusu_mou_mengshi', runLusuMouMengshi)

/** 盟势的结算：失去X点体力 → 体力较少者回复X → 体力较多者失去X */
function resolveMengshi(state: GameState, general: GeneralInstance, picks: number[]): void {
    const first = state.generals[picks[0]]
    const second = state.generals[picks[1]]
    if (!first?.alive || !second?.alive) return
    general.usedLimitedSkills.push('lusu_mou_mengshi')
    const x = Math.abs(first.hp - second.hp)
    const low = first.hp <= second.hp ? first : second
    const high = low === first ? second : first
    addLog(state, `【${getGeneralName(general)}】发动【盟势】，选择【${getGeneralName(low)}】与【${getGeneralName(high)}】，X为${x}`)
    if (x > 0) loseHp(state, general, x)
    const healed = Math.min(x, Math.max(0, low.maxHp - low.hp))
    if (healed > 0) recoverHp(state, low, healed)
    if (x > 0 && high.alive) loseHp(state, high, x)
    general.mengshiActive = true
    general.mengshiTargets = picks
    addLog(state, `【${getGeneralName(general)}】的【盟势】生效：每回合结束时摸一张牌并回复1点体力，直到一名“盟势”角色死亡`)
}

/** 结束阶段由 turn-end-phase 压入的选人询问 */
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'lusu_mou_mengshi', ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (data.action === 'decline') return
    const picks = [...new Set((data.targetIndices ?? (data.targetIndex !== undefined ? [data.targetIndex] : [])))]
        .filter(i => i !== indexOfGeneral(state, general))
    if (picks.length !== 2) return
    resolveMengshi(state, general, picks)
}) as ResponseHandler)

/** 盟势的持续效果：每回合结束时摸一张并回复1点，任一“盟势”角色死亡即结束 */
export function triggerMengshiTurnEnd(state: GameState): void {
    for (const owner of state.generals) {
        if (!owner.alive || !owner.mengshiActive) continue
        if (owner.mengshiTurn === state.turnSerial) continue
        owner.mengshiTurn = state.turnSerial
        const targets = (owner.mengshiTargets ?? []).map(i => state.generals[i])
        if (targets.length !== 2 || targets.some(t => !t?.alive)) {
            owner.mengshiActive = false
            owner.mengshiTargets = undefined
            addLog(state, `【${getGeneralName(owner)}】的“盟势”角色已死亡，持续效果结束`)
            continue
        }
        const drawn = draw(state, owner, 1)
        let healed = 0
        if (owner.hp < owner.maxHp) {
            recoverHp(state, owner, 1)
            healed = 1
        }
        addLog(state, `【${getGeneralName(owner)}】【盟势】回合结束，摸${drawn.length}张牌${healed ? '并回复1点体力' : ''}`)
    }
}

// ─────────────────────────────────────────────────────────────
// 曹婴 · 凌人 / 伏间
// ─────────────────────────────────────────────────────────────

const LINGREN_CATEGORIES = ['basic', 'trick', 'equipment'] as const
type LingrenCategory = typeof LINGREN_CATEGORIES[number]

const LINGREN_LABELS: Record<LingrenCategory, string> = {
    basic: '基本牌', trick: '锦囊牌', equipment: '装备牌',
}

const categoryOf = (general: GeneralInstance, category: LingrenCategory): boolean => {
    const target = category === 'basic' ? CardCategory.BASIC
        : category === 'trick' ? CardCategory.TRICK : CardCategory.EQUIPMENT
    return general.hand.some(c => c.category === target)
}

/**
 * 凌人（曹婴）：使用【杀】或伤害类锦囊牌指定目标后，逐项猜测其中一名目标的手牌类别。
 * 结算在三次猜测全部回答之后（见 caoying_lingren_1/2/3 的响应）。
 */
export function maybeCaoyingLingrenUse(
    state: GameState,
    general: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
): void {
    if (!hasSkill(general, 'caoying_lingren') || !general.alive) return
    const isSlash = isSlashCard(card)
    const isDamageTrick = card.category === CardCategory.TRICK && DAMAGE_TRICKS.has(String(card.name))
    if (!isSlash && !isDamageTrick) return
    const key = currentPhaseKey(state)
    if (general.lingrenPhaseKey === key) return
    const living = targets.filter(t => t.alive && t !== general)
    if (living.length === 0) return
    if (state.pendingResponseQueue.some(p => String(pendingCtx(p).skillId ?? '').startsWith('caoying_lingren'))) return
    general.lingrenPhaseKey = key
    if (living.length > 1) {
        // 文本要求「其中一名目标角色」：多目标时必须由发动者选择猜谁，不能由引擎默认拿第一个
        askChooseTarget(state, general, 'caoying_lingren_target', '凌人',
            `选择一名目标角色猜测其手牌（${living.length}名目标）`,
            living.map(t => indexOfGeneral(state, t)),
            { caoying_lingren_cardId: card.id }, true)
        addLog(state, `【${getGeneralName(general)}】可发动【凌人】，选择目标猜测手牌`)
        return
    }
    beginLingrenGuesses(state, general, indexOfGeneral(state, living[0]), card.id)
    addLog(state, `【${getGeneralName(general)}】可发动【凌人】猜测【${getGeneralName(living[0])}】的手牌`)
}

/** 选定猜测目标后，从第一项（基本牌）开始依次询问三项猜测 */
function beginLingrenGuesses(
    state: GameState,
    general: GeneralInstance,
    targetIdx: number,
    cardId: string,
): void {
    const target = state.generals[targetIdx]
    if (!general.alive || !target?.alive) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'caoying_lingren_1',
            skillName: '凌人',
            description: `猜测【${getGeneralName(target)}】的手牌区中是否有基本牌`,
            options: [
                { action: 'yes', label: '有基本牌' },
                { action: 'no', label: '没有基本牌' },
            ],
            caoying_lingren_targetIndex: targetIdx,
            caoying_lingren_cardId: cardId,
            caoying_lingren_step: 0,
            caoying_lingren_guesses: [] as boolean[],
        },
    })
}

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'caoying_lingren_target', ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const candidates = (ctx.candidateIndices as number[] | undefined) ?? []
    const raw = (data.targetIndices as number[] | undefined)
        ?? (data.targetIndex !== undefined ? [data.targetIndex as number] : [])
    const targetIdx = raw.find(i => candidates.includes(i) && state.generals[i]?.alive)
    if (targetIdx === undefined) return { error: '请选择一名目标角色' }
    state.pendingResponseQueue.shift()
    if (!general.alive) return
    beginLingrenGuesses(state, general, targetIdx, String(ctx.caoying_lingren_cardId ?? ''))
}) as ResponseHandler)

/** 凌人的三项猜测：同一套处理按 caoying_lingren_step 推进到下一种类别 */
const lingrenGuess: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const step = (ctx.caoying_lingren_step as number) ?? 0
    const guesses: boolean[] = [...((ctx.caoying_lingren_guesses as boolean[]) ?? [])]
    const picked = data.action === 'yes' ? true : data.action === 'no' ? false : undefined
    if (picked === undefined) return
    guesses.push(picked)
    const targetIdx = ctx.caoying_lingren_targetIndex as number
    const cardId = ctx.caoying_lingren_cardId as string
    if (step + 1 < LINGREN_CATEGORIES.length) {
        const nextCategory = LINGREN_CATEGORIES[step + 1]
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(general),
            context: {
                skillId: `caoying_lingren_${step + 2}`,
                skillName: '凌人',
                description: `猜测【${getGeneralName(state.generals[targetIdx])}】的手牌区中是否有${LINGREN_LABELS[nextCategory]}`,
                options: [
                    { action: 'yes', label: `有${LINGREN_LABELS[nextCategory]}` },
                    { action: 'no', label: `没有${LINGREN_LABELS[nextCategory]}` },
                ],
                caoying_lingren_targetIndex: targetIdx,
                caoying_lingren_cardId: cardId,
                caoying_lingren_step: step + 1,
                caoying_lingren_guesses: guesses,
            },
        })
        return
    }
    resolveLingren(state, general, targetIdx, cardId, guesses)
}
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'caoying_lingren_1', lingrenGuess)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'caoying_lingren_2', lingrenGuess)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'caoying_lingren_3', lingrenGuess)

function resolveLingren(
    state: GameState,
    general: GeneralInstance,
    targetIdx: number,
    cardId: string,
    guesses: boolean[],
): void {
    const target = state.generals[targetIdx]
    if (!target?.alive || !general.alive) return
    const actual = LINGREN_CATEGORIES.map(c => categoryOf(target, c))
    const correct = LINGREN_CATEGORIES.filter((_, i) => guesses[i] === actual[i]).length
    addLog(state, `【${getGeneralName(general)}】【凌人】猜对${correct}项`)
    if (correct >= 1) {
        general.lingrenBonusCardId = cardId
        general.lingrenBonusTargetIndex = targetIdx
        addLog(state, `【${getGeneralName(general)}】【凌人】此牌对【${getGeneralName(target)}】的伤害+1`)
    }
    if (correct >= 2) {
        const drawn = draw(state, general, 2)
        addLog(state, `【${getGeneralName(general)}】【凌人】摸${drawn.length}张牌`)
    }
    if (correct === LINGREN_CATEGORIES.length) {
        general.acquiredSkills = [...new Set([...(general.acquiredSkills ?? []), 'caocao_jianxiong', 'caoying_xingshang'])]
        general.lingrenGranted = ['caocao_jianxiong', 'caoying_xingshang']
        addLog(state, `【${getGeneralName(general)}】【凌人】获得技能“奸雄”“行殇”直到你的下个回合开始`)
    }
}

/** 凌人的临时技能在自己下个回合开始时移除 */
export function expireLingrenSkills(state: GameState, general: GeneralInstance): void {
    const granted = general.lingrenGranted
    if (!granted || granted.length === 0) return
    general.acquiredSkills = (general.acquiredSkills ?? []).filter(id => !granted.includes(id))
    general.lingrenGranted = undefined
    if (general.alive) addLog(state, `【${getGeneralName(general)}】【凌人】获得的临时技能已失效`)
}

/** 伏间（曹婴）：准备阶段，可观看一名其他角色的 X 张手牌（X 为你的体力值） */
export function maybeCaoyingFujianPrepare(state: GameState, general: GeneralInstance): boolean {
    if (!hasSkill(general, 'caoying_fujian') || !general.alive) return false
    const others = otherAlive(state, general).filter(g => g.hand.length > 0)
    if (others.length === 0) return false
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'caoying_fujian',
            skillName: '伏间',
            description: `准备阶段：是否观看一名其他角色的${resolveSkillX(state, general, 'caoying_fujian', 'x', Math.max(0, general.hp))}张手牌？`,
            options: [
                { action: 'confirm', label: '发动伏间' },
                { action: 'decline', label: '不发动' },
            ],
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【伏间】`)
    return true
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'caoying_fujian', ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') !== 'confirm') return
    if (!general.alive || !hasSkill(general, 'caoying_fujian')) return
    const others = otherAlive(state, general).filter(g => g.hand.length > 0)
    if (others.length === 0) return
    if (others.length === 1) {
        viewFujianTarget(state, general, others[0])
        return
    }
    askChooseTarget(state, general, 'caoying_fujian_target', '伏间',
        `选择一名其他角色，观看其${resolveSkillX(state, general, 'caoying_fujian', 'x', Math.max(0, general.hp))}张手牌`,
        others.map(t => indexOfGeneral(state, t)), undefined, true)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'caoying_fujian_target', ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const candidates = (ctx.candidateIndices as number[] | undefined) ?? []
    const raw = (data.targetIndices as number[] | undefined)
        ?? (data.targetIndex !== undefined ? [data.targetIndex as number] : [])
    const targetIdx = raw.find(i => candidates.includes(i) && state.generals[i]?.alive)
    if (targetIdx === undefined) return { error: '请选择一名其他角色' }
    state.pendingResponseQueue.shift()
    viewFujianTarget(state, general, state.generals[targetIdx])
}) as ResponseHandler)

function viewFujianTarget(state: GameState, general: GeneralInstance, target: GeneralInstance): void {
    if (!general.alive || !target?.alive) return
    const x = resolveSkillX(state, general, 'caoying_fujian', 'x', Math.max(0, general.hp))
    if (x <= 0 || target.hand.length === 0) return
    const pool = [...target.hand]
    const shown: Card[] = []
    for (let i = 0; i < x && pool.length > 0; i++) {
        shown.push(pool.splice(randomInt(pool.length), 1)[0])
    }
    target.revealedCardIds = [...new Set([...(target.revealedCardIds ?? []), ...shown.map(c => c.id)])]
    addLog(state, `【${getGeneralName(general)}】【伏间】观看【${getGeneralName(target)}】的${shown.length}张手牌：${shown.map(c => cardFullName(c)).join('、')}`)
}

/** 行殇（曹婴临时获得）：其他角色死亡时，可获得其所有牌 */
export function maybeXingshangOnDeath(state: GameState, dying: GeneralInstance): void {
    for (const owner of state.generals) {
        if (!owner.alive || owner === dying) continue
        if (!hasSkill(owner, 'caoying_xingshang')) continue
        if (!hasCardInArea(dying)) continue
        if (state.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'caoying_xingshang')) continue
        askSkill(state, owner, 'caoying_xingshang', '行殇',
            `获得【${getGeneralName(dying)}】的所有牌`, { caopi_jie_xingshang_targetIndex: indexOfGeneral(state, dying) }, false)
        addLog(state, `【${getGeneralName(owner)}】可发动【行殇】`)
    }
}
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'caoying_xingshang', ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    if (data.action === 'decline') return
    const dying = state.generals[(ctx.caopi_jie_xingshang_targetIndex as number) ?? -1]
    if (!dying) return
    const taken: Card[] = []
    for (const slot of Object.keys(dying.equip) as (keyof typeof dying.equip)[]) {
        const card = dying.equip[slot]
        if (!card) continue
        dying.equip[slot] = undefined as any
        taken.push(card)
    }
    taken.push(...dying.judgeZone.splice(0))
    taken.push(...dying.hand.splice(0))
    general.hand.push(...taken)
    addLog(state, `【${getGeneralName(general)}】【行殇】获得【${getGeneralName(dying)}】的${taken.length}张牌`)
}) as ResponseHandler)

// ─────────────────────────────────────────────────────────────
// 界夏侯氏 · 樵拾 / 燕语
// ─────────────────────────────────────────────────────────────

/** 樵拾（界夏侯氏）：每个结束阶段与当前回合角色各摸一张；手牌数不相等则本轮失效 */
export function maybeQiaoshiEndPhase(state: GameState, turnOwner: GeneralInstance): void {
    for (const owner of state.generals) {
        if (!owner.alive) continue
        if (!hasSkill(owner, 'xiahoushi_qiaoshi')) continue
        if (owner.qiaoshiDisabledRound !== undefined && owner.qiaoshiDisabledRound === (state.roundSerial ?? 0)) continue
        if (state.deck.length === 0) continue
        if (state.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'xiahoushi_qiaoshi')) continue
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: indexOfGeneral(state, owner),
            context: {
                skillId: 'xiahoushi_qiaoshi',
                skillName: '樵拾',
                description: owner === turnOwner
                    ? '你与当前回合角色（你自己）各摸一张牌'
                    : `你与【${getGeneralName(turnOwner)}】各摸一张牌`,
                xiahoushi_qiaoshi_partnerIndex: indexOfGeneral(state, turnOwner),
            },
        })
        addLog(state, `【${getGeneralName(owner)}】可发动【樵拾】`)
    }
}

/** 燕语（界夏侯氏）：本阶段失去【杀】时累计，用于出牌阶段结束时的判定 */
export function noteYanyuSlashLost(state: GameState, general: GeneralInstance, card: Card): void {
    if (!hasSkill(general, 'xiahoushi_yanyu')) return
    if (!isSlashCard(card)) return
    const key = currentPhaseKey(state)
    if (general.yanyuPhaseKey !== key) {
        general.yanyuPhaseKey = key
        general.yanyuLostSlashes = 0
    }
    general.yanyuLostSlashes = (general.yanyuLostSlashes ?? 0) + 1
}

/** 燕语（界夏侯氏）：本回合是否已因第三次重铸非【杀】牌而失效 */
export function yanyuDisabledThisTurn(state: GameState, general: GeneralInstance): boolean {
    return general.yanyuDisabledTurn !== undefined
        && general.yanyuDisabledTurn === (state.turnSerial ?? 0)
}

/**
 * 燕语（界夏侯氏）：以【燕语】自身重铸非【杀】牌时累计，第三次后本回合此技能失效。
 * 仅在燕语主动技结算中调用；【铁索连环】等通用重铸不计入。
 */
export function noteYanyuNonSlashRecast(state: GameState, general: GeneralInstance): void {
    if (!hasSkill(general, 'xiahoushi_yanyu')) return
    if (yanyuDisabledThisTurn(state, general)) return
    general.yanyuNonSlashRecasts = (general.yanyuNonSlashRecasts ?? 0) + 1
    if (general.yanyuNonSlashRecasts >= 3) {
        general.yanyuNonSlashRecasts = 3
        general.yanyuDisabledTurn = state.turnSerial ?? 0
        addLog(state, `【${getGeneralName(general)}】【燕语】本回合已第三次重铸非【杀】牌，此技能本回合失效`)
    }
}

// 燕语重铸【杀】同样属于“失去【杀】”；通用重铸只记【杀】的失去，不计非【杀】重铸次数
registerRecastHook((state, general, card) => {
    if (!hasSkill(general, 'xiahoushi_yanyu')) return
    if (isSlashCard(card)) noteYanyuSlashLost(state, general, card)
})

// ─────────────────────────────────────────────────────────────
// 界陈群 · 品第（横置/重置分支）
// ─────────────────────────────────────────────────────────────

/** 品第（界陈群）：目标已受伤时，未横置则横置、已横置则重置 */
export function applyPindiChain(state: GameState, general: GeneralInstance, target: GeneralInstance): void {
    if (target.hp >= target.maxHp) return
    if (!general.chained) {
        chainGeneral(state, general, '品第')
        return
    }
    tryResetChain(state, general, '品第')
}

// 阵亡弃牌前：行殇（曹婴经【凌人】临时获得）获得其所有牌
registerDeathBeforeDiscardHook(10, (state, dead) => maybeXingshangOnDeath(state, dead))

/**
 * 奸雄（曹操 / 界曹操）：受伤后可选择获得造成伤害的牌；界曹操额外摸一张（每局限一次）。
 *
 * 原内联在 `damage.ts` 的「存活且未濒死」段里（先著、利驭之后），
 * 由锚点 `afterDamageAliveCard` 以 order 30 接回：曹操与曹婴的【凌人】都在这一处。
 */
registerDamageAftershock('afterDamageAliveCard', 30, ({ state, target, damageCardId }) => {
    const isJie = hasSkill(target, 'caocao_jie_jianxiong')
    if (!hasSkill(target, 'caocao_jianxiong') && !isJie) return
    if (!damageCardId && !isJie) return
    if (isLimitedSkillSpent(target, 'caocao_jie_jianxiong')) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(target),
        context: {
            skillId: 'caocao_jianxiong',
            skillName: '奸雄',
            description: isJie ? '获得造成伤害的牌并摸一张牌' : '获得造成伤害的牌',
            damageCardId,
        },
    })
    addLog(state, `【${getGeneralName(target)}】可发动【奸雄】`)
})