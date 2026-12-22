/**
 * 数曹冲（2 体力 / 魏；原 SP 曹冲改名）：称象 + 仁心（仁心沿用界曹冲的实现）。
 *
 * 称象：
 *   ① 你的手牌上限 +2（getHandLimit 里按技能 id 加）。
 *   ② 当你成为其他角色使用牌的目标时，你可以弃置至少两张能通过加、减、乘、除和括号
 *      （每张牌恰好使用一次）算出此牌点数的牌，以取消此牌的任意个目标，然后你摸两张牌。
 *      - 时机落在「用牌指定目标之后、逐目标结算之前」，沿用【犷骜】的挂起—恢复写法：
 *        把这次用牌存进 `pendingChengxiangSpUse`，问完算式与要取消的目标，再带
 *        `__chengxiangSpResume` / `__chengxiangSpInvalid` 重新进入 `handleUseCardImpl`；
 *        `card-use` 在逐目标结算前把无效目标剔除。
 *      - 代价由玩家**输入算式**决定：算式里的每个数字就是一张要弃的牌（各用一次，至少两张），
 *        引擎按四则运算与括号校验结果是否等于此牌点数；同点数有多张时逐张让玩家挑。
 *      - 取消目标后摸两张牌（在恢复用牌之前结算）。
 *      - AI 没有输入框，由 `chengxiangAiPlan` 反解出一条等价算式连同具体牌一起提交。
 *   ③ 出牌阶段限一次：你可以弃置四张手牌并摸四张牌，然后展示你以此法弃置的牌。
 *      若这些牌的点数能通过四则运算（每张牌恰好使用一次）算出 2 / 10 / 24 / 36：
 *        2  → 摸一张牌；10 → 对一名角色造成 1 点伤害；24 → 摸两张牌；36 → 对一名角色造成 2 点伤害。
 *      （原文截断处按与数张梁【演算】相同的奖励口径补全。）
 *
 * 仁心：当其他角色进入濒死状态时，你可以翻面并弃置一张装备牌，令其将体力回复至1点。
 *   - 询问与结算跟界曹冲共用（caochong-skills.ts 的濒死钩子 + respond-confirm-cases / respond-target-pick）。
 */
import {
    ResponseType,
    type Card, type GameState, type GeneralInstance, type IntentRespond, type PendingResponse,
} from 'sgsoffline-shared'
import { cardDisplayName } from '../card-utils'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { drawCards } from '../deck'
import { pendingCtx } from '../pending-context'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { hasSkill, indexOfGeneral } from './base'
import { drawForGeneral, removeCardFromHandOrEquip } from './damage'
import { handleUseCardImpl } from './card-use'
import { hasComputableSubset } from './calc-puzzle'

export const CHENGXIANG_SP = 'caochong_shu_chengxiang'
const CX_TARGETS = 'caochong_shu_chengxiang_targets'
const CX_PICK = 'caochong_shu_chengxiang_pick'
const CX_ACTIVE_PICK = 'caochong_shu_chengxiang_active_pick'
const CX_ACTIVE_DMG = 'caochong_shu_chengxiang_active_dmg'

// ── 分数运算：避免浮点误差（1/3 这类中间值只在内部使用） ──
interface Frac { n: number; d: number }
const gcd = (a: number, b: number): number => (b === 0 ? Math.abs(a) : gcd(b, a % b))
function frac(n: number, d = 1): Frac {
    if (d === 0) throw new Error('除数不能为 0')
    const sign = d < 0 ? -1 : 1
    const g = gcd(n, d) || 1
    return { n: (sign * n) / g, d: (sign * d) / g }
}
const fAdd = (a: Frac, b: Frac): Frac => frac(a.n * b.d + b.n * a.d, a.d * b.d)
const fSub = (a: Frac, b: Frac): Frac => frac(a.n * b.d - b.n * a.d, a.d * b.d)
const fMul = (a: Frac, b: Frac): Frac => frac(a.n * b.n, a.d * b.d)
const fDiv = (a: Frac, b: Frac): Frac => frac(a.n * b.d, a.d * b.n)
const fEqInt = (a: Frac, v: number): boolean => a.d !== 0 && a.n === v * a.d

/**
 * 解析玩家输入的算式。
 * 支持 + - * / 与括号、一元负号；数字必须是 1~13（牌的点数），全角符号会被归一化。
 * 返回算式里用到的每个数字（按出现顺序）——它们就是「要弃的牌的点数」。
 */
export function parseChengxiangExpr(src: string, target: number):
    { ok: true; nums: number[] } | { ok: false; error: string } {
    const text = String(src ?? '')
        .replace(/×/g, '*').replace(/÷/g, '/')
        .replace(/（/g, '(').replace(/）/g, ')')
        .replace(/\s+/g, '')
        .replace(/[－–—]/g, '-').replace(/[＋]/g, '+')
    if (!text) return { ok: false, error: '请输入算式，例如 3+4' }
    const nums: number[] = []
    let i = 0

    const peek = () => text[i]
    const eat = (ch: string) => {
        if (text[i] !== ch) throw new Error(`第 ${i + 1} 个字符应为「${ch}」`)
        i++
    }
    // 表达式：项 (('+'|'-') 项)*
    const parseExpr = (): Frac => {
        let v = parseTerm()
        while (i < text.length && (peek() === '+' || peek() === '-')) {
            const op = text[i++]
            const r = parseTerm()
            v = op === '+' ? fAdd(v, r) : fSub(v, r)
        }
        return v
    }
    // 项：因子 (('*'|'/') 因子)*
    const parseTerm = (): Frac => {
        let v = parseFactor()
        while (i < text.length && (peek() === '*' || peek() === '/')) {
            const op = text[i++]
            const r = parseFactor()
            v = op === '*' ? fMul(v, r) : fDiv(v, r)
        }
        return v
    }
    const parseFactor = (): Frac => {
        if (peek() === '-') { i++; return fMul(frac(-1), parseFactor()) }
        if (peek() === '+') { i++; return parseFactor() }
        if (peek() === '(') {
            i++
            const v = parseExpr()
            eat(')')
            return v
        }
        const m = /^\d+/.exec(text.slice(i))
        if (!m) throw new Error(`第 ${i + 1} 个字符不是数字或括号`)
        const num = Number(m[0])
        i += m[0].length
        if (!Number.isInteger(num) || num < 1 || num > 13) throw new Error(`「${num}」不是 1~13 的点数`)
        nums.push(num)
        return frac(num)
    }
    try {
        const value = parseExpr()
        if (i < text.length) throw new Error(`第 ${i + 1} 个字符无法解析`)
        if (nums.length === 0) throw new Error('算式里至少要有一个点数')
        if (!fEqInt(value, target)) return { ok: false, error: `算式结果不是 ${target}` }
        return { ok: true, nums }
    } catch (e) {
        return { ok: false, error: (e as Error).message }
    }
}

type ExprNode = { value: Frac; text: string }

/** 反解一条能凑出 target 的算式（AI 用；同点数可直接写该数字） */
function solveExpr(nums: number[], target: number): string | null {
    const start: ExprNode[] = nums.map((n) => ({ value: frac(n), text: String(n) }))
    const search = (items: ExprNode[]): string | null => {
        if (items.length === 1) return fEqInt(items[0].value, target) ? items[0].text : null
        for (let a = 0; a < items.length; a++) {
            for (let b = a + 1; b < items.length; b++) {
                const rest = items.filter((_, k) => k !== a && k !== b)
                const x = items[a], y = items[b]
                const cands: ExprNode[] = [
                    { value: fAdd(x.value, y.value), text: `(${x.text}+${y.text})` },
                    { value: fSub(x.value, y.value), text: `(${x.text}-${y.text})` },
                    { value: fSub(y.value, x.value), text: `(${y.text}-${x.text})` },
                    { value: fMul(x.value, y.value), text: `(${x.text}*${y.text})` },
                ]
                if (y.value.n !== 0) cands.push({ value: fDiv(x.value, y.value), text: `(${x.text}/${y.text})` })
                if (x.value.n !== 0) cands.push({ value: fDiv(y.value, x.value), text: `(${y.text}/${x.text})` })
                for (const c of cands) {
                    const found = search([...rest, c])
                    if (found) return found
                }
            }
        }
        return null
    }
    const raw = search(start)
    if (!raw) return null
    // 最外层括号去掉，读起来更像玩家会写的东西
    return raw.startsWith('(') && raw.endsWith(')') ? raw.slice(1, -1) : raw
}

function pickableCardsOf(g: GeneralInstance): Card[] {
    return [
        ...g.hand,
        ...Object.values(g.equip).filter((c): c is Card => !!c),
    ]
}

/** AI 的代价方案：挑最不亏的一组牌（至少两张），并给出等价算式 */
export function chengxiangAiPlan(g: GeneralInstance, value: number): { expr: string; cardIds: string[] } | null {
    const cards = pickableCardsOf(g).filter(c => (c.value ?? 0) >= 1)
    if (cards.length < 2) return null
    const total = Math.min(cards.length, 8)
    const combos: Card[][] = []
    for (let mask = 1; mask < (1 << total); mask++) {
        let cnt = 0
        for (let k = 0; k < total; k++) if (mask & (1 << k)) cnt++
        if (cnt < 2 || cnt > 4) continue
        const combo: Card[] = []
        for (let k = 0; k < total; k++) if (mask & (1 << k)) combo.push(cards[k])
        combos.push(combo)
    }
    // 张数优先、其次少丢大点数
    const cardValue = (c: Card) => 14 - (c.value ?? 0)
    combos.sort((x, y) => x.length - y.length
        || x.reduce((s, c) => s + cardValue(c), 0) - y.reduce((s, c) => s + cardValue(c), 0))
    for (const combo of combos) {
        const values = combo.map((c) => c.value ?? 0)
        if (values.some((v) => v < 1)) continue
        const expr = solveExpr(values, value)
        if (expr) return { expr, cardIds: combo.map((c) => c.id) }
    }
    return null
}

/** 逐张弃置并记账；返回是否全部成功 */
function discardChengxiangCards(state: GameState, general: GeneralInstance, ids: string[]): boolean {
    const removed: Card[] = []
    for (const id of ids) {
        const r = removeCardFromHandOrEquip(state, general, id)
        if ('error' in r) {
            addLog(state, `【称象】弃置失败：${r.error}`)
            break
        }
        removed.push(r)
    }
    if (removed.length === 0) return false
    addLog(state, `【${getGeneralName(general)}】【称象】弃置${removed.map((c) => cardDisplayName(c)).join('、')}`)
    return removed.length === ids.length
}

/**
 * 用牌前的挂起：需要询问时返回 true（本次用牌中止，等询问结束后恢复）。
 * 与【犷骜】同一套写法：目标数组里出现了带【称象】且满足弃牌条件的其他角色就挂起。
 */
export function maybeChengxiangSpDefer(
    state: GameState,
    user: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
    extra: Record<string, unknown> | undefined,
): boolean {
    if (extra?.__chengxiangSpResume) return false
    // 重铸（【铁索连环】）不是“使用”，不构成“成为目标”
    if (extra?.recast) return false
    // turnSerial 在开局推进前可能还是空值：未置位时不能与 undefined 相等而误判成「本回合已拒过」
    if (user.chengxiangSkipTurn !== undefined && user.chengxiangSkipTurn === state.turnSerial) return false
    if (!card.value || card.value <= 0) return false
    if (targets.length === 0) return false
    const owner = targets.find((t) => t !== user && t.alive && hasSkill(t, CHENGXIANG_SP)
        && hasComputableSubset(pickableCardsOf(t).map(c => c.value ?? 0), card.value, 2, 4))
    if (!owner) return false
    state.pendingChengxiangSpUse = {
        playerId: user.playerId,
        userIndex: indexOfGeneral(state, user),
        cardId: card.id,
        baseTargets: targets.map((t) => indexOfGeneral(state, t)),
        extra: { ...(extra ?? {}) },
        ownerIndex: indexOfGeneral(state, owner),
        value: card.value,
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, owner),
        context: {
            skillId: CHENGXIANG_SP,
            skillName: '称象',
            description: `成为【${getGeneralName(user)}】的${cardDisplayName(card)}（点数${card.value}）的目标：`
                + '可弃置至少两张能算出该点数的牌，取消任意个目标，然后摸两张牌',
            options: [
                { action: 'confirm', label: '发动【称象】' },
                { action: 'decline', label: '不发动' },
            ],
            caochong_shu_chengxiang_value: card.value,
        },
    })
    addLog(state, `【${getGeneralName(owner)}】可发动【称象】`)
    return true
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, CHENGXIANG_SP, ((
    state: GameState,
    general: GeneralInstance,
    _pending: PendingResponse,
    data: IntentRespond,
) => {
    const use = state.pendingChengxiangSpUse
    const action = String(data.action ?? '')
    if (!use) { state.pendingResponseQueue.shift(); return }
    if (action === 'decline' || action === 'cancel') {
        state.pendingResponseQueue.shift()
        resumeChengxiangSpUse(state, [])
        return
    }
    if (action !== 'calc' && action !== 'confirm') {
        state.pendingResponseQueue.shift()
        resumeChengxiangSpUse(state, [])
        return
    }
    const value = use.value ?? 0
    // AI（或前端已挑好牌）会直接把牌一起提交：算式仍然要校验，牌按点数逐一对账
    const presetIds = (data.cardIds ?? []).filter(Boolean)
    const exprText = String((data as { expr?: string }).expr ?? '')
    const plan = exprText ? parseChengxiangExpr(exprText, value) : null
    if (!plan || !plan.ok) {
        // 先校验后出队：错误要留在队首，玩家还能改算式重交
        return { error: plan && 'error' in plan ? plan.error : '请先输入算式' }
    }
    if (plan.nums.length < 2) return { error: '至少弃置两张牌' }
    const pickable = pickableCardsOf(general)
    const valuesNeeded = [...plan.nums].sort((a, b) => a - b)
    const needCounts = new Map<number, number>()
    for (const v of valuesNeeded) needCounts.set(v, (needCounts.get(v) ?? 0) + 1)
    for (const [v, need] of needCounts) {
        const have = pickable.filter((c) => (c.value ?? 0) === v).length
        if (have < need) {
            return { error: `点数${v}的牌不够（需要 ${need} 张，只有 ${have} 张）` }
        }
    }
    // 预置牌：必须与算式里的点数一一对上
    if (presetIds.length > 0) {
        const presetCards = presetIds.map((id) => pickable.find((c) => c.id === id)).filter((c): c is Card => !!c)
        if (presetCards.length !== presetIds.length) return { error: '所选牌已不在你的区域内' }
        const used = [...presetCards.map((c) => c.value ?? 0)].sort((a, b) => a - b)
        if (used.length !== valuesNeeded.length || used.some((v, k) => v !== valuesNeeded[k])) {
            return { error: '所选的牌与算式里的点数不一致' }
        }
        state.pendingResponseQueue.shift()
        if (!discardChengxiangCards(state, general, presetCards.map((c) => c.id))) {
            return { error: '弃置失败' }
        }
        askChengxiangTargets(state, use, general)
        return
    }
    state.pendingResponseQueue.shift()
    use.payPlan = { values: valuesNeeded, chosen: [], index: 0 }
    stepChengxiangPick(state, general)
}) as ResponseHandler)

/** 一张一张地问：每个数字对应的牌，同点数有多张时由玩家挑 */
function stepChengxiangPick(state: GameState, general: GeneralInstance): void {
    const use = state.pendingChengxiangSpUse
    const plan = use?.payPlan
    if (!use || !plan) return
    if (plan.index >= plan.values.length) {
        if (!discardChengxiangCards(state, general, plan.chosen)) return
        use.payPlan = undefined
        askChengxiangTargets(state, use, general)
        return
    }
    const v = plan.values[plan.index]
    const candidates = pickableCardsOf(general)
        .filter((c) => (c.value ?? 0) === v && !plan.chosen.includes(c.id))
    if (candidates.length === 0) {
        addLog(state, `【称象】点数${v}的牌已经不在你的区域内，放弃发动`)
        use.payPlan = undefined
        resumeChengxiangSpUse(state, [])
        return
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: CX_PICK,
            skillName: '称象',
            description: `弃置一张点数 ${v} 的牌（第 ${plan.index + 1}/${plan.values.length} 张）`,
            count: 1,
            mode: 'discard',
            allowEquip: true,
            candidateCardIds: candidates.map((c) => c.id),
            caochong_shu_chengxiang_pick_value: v,
        },
    })
}

registerSkillResponse(ResponseType.SKILL_PICK_CARD, CX_PICK, ((
    state: GameState,
    general: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
) => {
    const use = state.pendingChengxiangSpUse
    const plan = use?.payPlan
    if (!use || !plan) { state.pendingResponseQueue.shift(); return }
    const ctx = pendingCtx(pending)
    const value = Number(ctx.caochong_shu_chengxiang_pick_value ?? 0)
    const id = (data.cardIds ?? [])[0] ?? data.cardId ?? ''
    const card = id ? pickableCardsOf(general).find((c) => c.id === id) : undefined
    if (!card) return { error: '请选择一张点数对应的牌' }
    if ((card.value ?? 0) !== value) return { error: `请选择点数 ${value} 的牌` }
    if (plan.chosen.includes(card.id)) return { error: '这张牌已经选过了' }
    state.pendingResponseQueue.shift()
    plan.chosen.push(card.id)
    plan.index += 1
    stepChengxiangPick(state, general)
}) as ResponseHandler)

function askChengxiangTargets(state: GameState, use: NonNullable<GameState['pendingChengxiangSpUse']>, general: GeneralInstance): void {
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: CX_TARGETS,
            skillName: '称象',
            description: '选择任意名目标角色取消（至少一名）',
            candidateIndices: use.baseTargets,
            multi: true,
            maxPicks: use.baseTargets.length,
        },
    })
}

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, CX_TARGETS, ((
    state: GameState,
    general: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
) => {
    const ctx = pendingCtx(pending)
    const use = state.pendingChengxiangSpUse
    state.pendingResponseQueue.shift()
    const allowed = (ctx.candidateIndices as number[] | undefined) ?? []
    const picks = ((data.targetIndices as number[] | undefined) ?? [])
        .filter((i, k, arr) => arr.indexOf(i) === k && allowed.includes(i))
    if (picks.length === 0) return { error: '至少取消一名目标' }
    addLog(state, `【${getGeneralName(general)}】【称象】取消${picks.length}名目标，摸两张牌`)
    // 取消目标后摸两张牌（在恢复用牌之前结算）
    const drawn = drawCards(state, 2)
    general.hand.push(...drawn)
    resumeChengxiangSpUse(state, picks)
}) as ResponseHandler)

/** 询问结束：带标记重新执行这次用牌 */
function resumeChengxiangSpUse(state: GameState, invalid: number[]): void {
    const use = state.pendingChengxiangSpUse
    if (!use) return
    state.pendingChengxiangSpUse = undefined
    // 同一势力有 3 名角色（主帅 + 双前锋），playerId 不唯一：必须按座位下标取回使用者
    const user = state.generals[use.userIndex ?? -1]
    if (!user?.alive || user.playerId !== use.playerId) return
    const outcome = handleUseCardImpl(state, use.playerId, {
        cardId: use.cardId,
        targetIndices: [...use.baseTargets],
        extra: { ...(use.extra ?? {}), __chengxiangSpResume: true, __chengxiangSpInvalid: invalid },
    } as any)
    // 恢复后的用牌被拒（距离 / 次数 / 目标数等）：本回合不再为这名角色挂起，
    // 否则「挂起—恢复—拒绝—AI 重试」会原地打转（与犷骜同一处理）。
    if (outcome && 'error' in outcome) {
        user.chengxiangSkipTurn = state.turnSerial
        addLog(state, `【称象】恢复用牌被拒（${outcome.error}）`)
    }
}

