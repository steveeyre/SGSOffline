/**
 * SP罗宪：果毅。
 *
 * 果毅——你失去过牌的回合结束时，你可以根据失去牌的类型数依次执行到某一项：
 *   1. 卜算 3；2. 摸两张牌；3. 对一名角色造成 1 点伤害。
 *
 * 口径：
 *   - 「失去牌」按动作前后的「手牌 + 装备区」牌 id 差集判定，覆盖使用 / 弃置 / 被获得 / 被拿走；
 *     装备牌从手牌进自己装备区仍在集合内，不算失去（与定品同一口径）。
 *   - 「类型数」只数基本牌 / 锦囊牌 / 装备牌三种（`CardCategory`），同一类型失去多张仍算一种。
 *   - 「依次执行到某一项」= 类型数 N 就从第 1 项执行到第 N 项，N 最多 3。
 *   - 「卜算 3」= 观看牌堆顶三张，任意张置顶、其余置底，不摸牌（与洞烛先机的卜算同一套排列界面，
 *     用 `busuanDrawCount: 0` 区分「卜算完不摸牌」）。
 */
import { GameState, GeneralInstance, ResponseType } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { pendingCtx } from '../pending-context'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { askChooseTarget, dealDamage, drawForGeneral } from './damage'
import { hasSkill, indexOfGeneral } from './base'

export const GUOYI = 'luoxian_sp_guoyi'

// ── 记账：本回合失去过的牌类型 ───────────────────────────────

const guoyiBaseline = new WeakMap<GameState, Map<number, Map<string, string>>>()
const guoyiTurn = new WeakMap<GameState, number>()

/**
 * 记录「本回合失去过的牌类型」（果毅）。
 * 与定品（势陈群）的失去牌统计同一口径，区别只在这里要留类型而不是张数。
 */
export function syncGuoyiLostKinds(state: GameState): void {
    const watched = state.generals.some((g) => g.alive && hasSkill(g, GUOYI))
    if (!watched) {
        guoyiBaseline.delete(state)
        guoyiTurn.delete(state)
        return
    }
    const turn = state.turnSerial ?? 0
    const newTurn = guoyiTurn.get(state) !== turn
    guoyiTurn.set(state, turn)
    const cur = new Map<number, Map<string, string>>()
    state.generals.forEach((g, i) => {
        const ids = new Map<string, string>()
        for (const c of g.hand) ids.set(c.id, c.category)
        for (const c of Object.values(g.equip)) if (c) ids.set(c.id, c.category)
        cur.set(i, ids)
        if (g.guoyiLostTurn !== turn) {
            g.guoyiLostTurn = turn
            g.guoyiLostKinds = []
        }
    })
    const prev = guoyiBaseline.get(state)
    guoyiBaseline.set(state, cur)
    // 回合刚切换：只重建基线，不把上一回合尾段的丢失算进本回合
    if (!prev || newTurn) return
    for (const [idx, ids] of cur) {
        const general = state.generals[idx]
        if (!general?.alive || !hasSkill(general, GUOYI)) continue
        const before = prev.get(idx)
        if (!before) continue
        for (const [id, category] of before) {
            if (ids.has(id)) continue
            // 装备牌从手牌进装备区仍在集合内（id 没消失），走不到这里
            const kinds = general.guoyiLostKinds ?? (general.guoyiLostKinds = [])
            if (!kinds.includes(category)) kinds.push(category)
        }
    }
}

// ── 结束阶段 ────────────────────────────────────────────────

/** 结束阶段：本回合失去过牌就询问是否发动果毅 */
export function maybeGuoyiEnd(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, GUOYI)) return
    if (general.guoyiAskTurn === state.turnSerial) return
    const n = Math.min(3, general.guoyiLostKinds?.length ?? 0)
    if (n <= 0) return
    general.guoyiAskTurn = state.turnSerial
    const labels = [`卜算 ${Math.min(3, state.deck.length)} 张`, '摸两张牌', '对一名角色造成 1 点伤害']
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: GUOYI, skillName: '果毅',
            description: `本回合你失去过 ${n} 种类型的牌，依次执行：${labels.slice(0, n).join('；')}`,
            options: [
                { action: 'guoyi_yes', label: '发动：依次执行' },
                { action: 'decline', label: '不发动' },
            ],
            luoxian_sp_guoyi_kinds: n,
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【果毅】（本回合失去过 ${n} 种类型的牌）`)
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, GUOYI, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const n = Math.min(3, Math.max(0, Number((ctx as Record<string, unknown>).luoxian_sp_guoyi_kinds ?? 0)))
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') !== 'guoyi_yes') return
    runGuoyiStep(state, general, 1, n)
}) as ResponseHandler)

/**
 * 依次执行第 step 项起。卜算会挂起等待排列，排列完成后由
 * `continueGuoyiAfterBusuan` 从第 2 项续上。
 */
function runGuoyiStep(state: GameState, general: GeneralInstance, step: number, n: number): void {
    if (!general.alive) return
    if (step <= 1 && n >= 1) {
        const count = Math.min(3, state.deck.length)
        if (count > 0) {
            const cards = state.deck.splice(0, count)
            addLog(state, `【${getGeneralName(general)}】【果毅】卜算 ${cards.length} 张牌`)
            state.pendingResponseQueue.push({
                type: ResponseType.SKILL_GUANXING_ARRANGE,
                targetGeneralIndex: indexOfGeneral(state, general),
                context: {
                    skillId: GUOYI, skillName: '果毅',
                    mode: 'busuan_nodraw',
                    luoxian_sp_guoyi_kinds: n,
                    guanxingCards: cards,
                    guanxingTopLabel: '置于牌堆顶',
                    guanxingBottomLabel: '置于牌堆底',
                },
            })
            return
        }
        // 牌堆空：第 1 项无事可做，直接进第 2 项
    }
    if (n >= 2) {
        const drawn = drawForGeneral(state, general, 2)
        general.hand.push(...drawn)
        addLog(state, `【${getGeneralName(general)}】【果毅】摸${drawn.length}张牌`)
    }
    if (n >= 3) {
        // 「对一名角色造成伤害」按其他角色处理：不给自己开自伤口子
        const cands = state.generals
            .map((g, i) => ({ g, i }))
            .filter(({ g }) => g.alive && g !== general)
            .map(({ i }) => i)
        if (cands.length > 0) {
            askChooseTarget(state, general, `${GUOYI}_damage`, '果毅',
                '对一名角色造成 1 点伤害', cands)
        }
    }
}

/** 卜算排列完成后接着执行第 2/3 项（由 respond-simple 的 busuan 分支回调） */
export function continueGuoyiAfterBusuan(
    state: GameState,
    general: GeneralInstance,
    n: number,
): void {
    if (!general.alive) return
    runGuoyiStep(state, general, 2, Math.min(3, Math.max(0, n)))
}

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${GUOYI}_damage`, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const cands = ((ctx as Record<string, unknown>).candidateIndices as number[] | undefined) ?? []
    const idx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    if (idx === undefined || !cands.includes(idx)) return { error: '请选择一名合法的角色' }
    state.pendingResponseQueue.shift()
    const target = state.generals[idx]
    if (!target?.alive) return
    addLog(state, `【${getGeneralName(general)}】【果毅】对【${getGeneralName(target)}】造成1点伤害`)
    dealDamage(state, general, target, 1)
}) as ResponseHandler)
