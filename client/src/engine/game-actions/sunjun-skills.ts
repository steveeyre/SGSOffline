/**
 * 孙峻（5 体力）：备诛（乱斗池第二十一批）。
 *
 * 每回合结束时，若你本回合此前满足以下至少一项，你可执行与这些项相邻的一项，
 * 然后你令一名角色执行剩余的另一项：1.至少受到 1 点伤害；2.至少弃置 2 张牌；3.至少摸 3 张牌。
 * 你的回合开始时，你可以交换两个相邻的选项且选项里的数字改为此项序号数。
 *
 * 口径（三选项是「可被执行的效果」而不是纯计数）：
 *  - 选项固定为三项：Ⅰ受到 X 点伤害、Ⅱ弃置 X 张牌、Ⅲ摸 X 张牌，X = 该项当前的序号数（1/2/3）。
 *  - 「满足以下至少一项」的判定与效果同源：位置 i 的限额 X = i + 1，
 *    该项若是「受到伤害／弃置牌／摸牌」，就看本回合是否真的有过 ≥X 的受伤／弃牌／摸牌。
 *    所以回合开始时交换相邻两项，既换了效果次序，也换了对应条件的门槛（把「摸3」换到第 2 位就是「摸2」）。
 *  - 「与这些项相邻的一项」按环形相邻取：满足项左右两边的位置里、排除已满足的位置。
 *    若只剩一个候选，就只执行这一项（没有「另一项」可给别人）；两个候选时先执行你选的那项，
 *    再指定一名角色执行另一项。
 */
import {
    Card, GameState, GeneralInstance, ResponseType,
} from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { pendingCtx } from '../pending-context'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import {
    clearEquipSlot, discardCardsOf, hasSkill,
} from './base'
import { askChooseTarget, askSkill, dealDamage, drawForGeneral } from './damage'
import { askPickCard } from './skill-primitives'
import { registerCardLostHook } from './card-loss-hooks'
import { registerDrawDoneHook } from './draw-event-hooks'
import { registerDamageAftershock } from './damage-aftershock'

export const BEIZHU = 'sunjun_beizhu'

/** 选项效果：0 = 受到伤害 / 1 = 弃置牌 / 2 = 摸牌（位置即序号，X = 位置 + 1） */
const EFFECT_LABEL = ['受到伤害', '弃置牌', '摸牌']

function planOf(general: GeneralInstance): number[] {
    const plan = general.beizhuPlan
    return Array.isArray(plan) && plan.length === 3 ? [...plan] : [0, 1, 2]
}

function ensureTurn(general: GeneralInstance, state: GameState): void {
    const turn = state.turnSerial ?? 0
    if (general.beizhuTurn === turn) return
    general.beizhuTurn = turn
    general.beizhuDamage = 0
    general.beizhuDiscarded = 0
    general.beizhuDrawn = 0
}

// ── 记账 ────────────────────────────────────────────────────

registerDamageAftershock('afterDamageAliveTail', 45, (ctx) => {
    const { state, target, amount } = ctx
    if (!target.alive || amount <= 0 || !hasSkill(target, BEIZHU)) return
    ensureTurn(target, state)
    target.beizhuDamage = (target.beizhuDamage ?? 0) + amount
})

registerCardLostHook((state, owner, cards) => {
    if (!owner.alive || !hasSkill(owner, BEIZHU)) return
    ensureTurn(owner, state)
    owner.beizhuDiscarded = (owner.beizhuDiscarded ?? 0) + cards.length
})

registerDrawDoneHook((state, general, count) => {
    if (!general.alive || count <= 0 || !hasSkill(general, BEIZHU)) return
    ensureTurn(general, state)
    general.beizhuDrawn = (general.beizhuDrawn ?? 0) + count
})

// ── 回合开始：交换相邻选项 ─────────────────────────────────

export function maybeBeizhuSwap(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, BEIZHU)) return
    ensureTurn(general, state)
    if (general.beizhuSwapTurn === state.turnSerial) return
    general.beizhuSwapTurn = state.turnSerial
    const plan = planOf(general)
    askSkill(state, general, `${BEIZHU}_swap`, '备诛',
        `可交换两个相邻的选项（当前顺序：${plan.map((k, i) => `${i + 1}.${EFFECT_LABEL[k]}${i + 1}`).join('、')}）`, {
            options: [
                { action: 'swap01', label: `交换 1、2 项` },
                { action: 'swap12', label: `交换 2、3 项` },
                { action: 'decline', label: '不交换' },
            ],
            sunjun_beizhu_plan: plan,
        })
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, `${BEIZHU}_swap`, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (!general.alive) return
    const action = String(data.action ?? '')
    if (action !== 'swap01' && action !== 'swap12') return
    const plan = planOf(general)
    const [a, b] = action === 'swap01' ? [0, 1] : [1, 2]
    const t = plan[a]
    plan[a] = plan[b]
    plan[b] = t
    general.beizhuPlan = plan
    addLog(state, `【${getGeneralName(general)}】【备诛】交换第 ${a + 1}、第 ${b + 1} 项，`
        + `当前顺序：${plan.map((k, i) => `${i + 1}.${EFFECT_LABEL[k]}${i + 1}`).join('、')}`)
}) as ResponseHandler)

// ── 回合结束：执行一项 + 令一名角色执行另一项 ────────────────

/** 相邻候选（环形），排除已满足的位置 */
function beizhuCandidates(state: GameState, general: GeneralInstance): { satisfied: number[]; cands: number[] } {
    ensureTurn(general, state)
    const plan = planOf(general)
    // 条件与效果同源：位置 i 的门槛 = i + 1，按该项当前的效果类型去对账本回合的动作
    const satisfied = [0, 1, 2].filter((i) => {
        const need = i + 1
        const kind = plan[i]
        if (kind === 0) return (general.beizhuDamage ?? 0) >= need
        if (kind === 2) return (general.beizhuDrawn ?? 0) >= need
        return (general.beizhuDiscarded ?? 0) >= need
    })
    const cands: number[] = []
    for (const i of satisfied) {
        for (const n of [(i + 2) % 3, (i + 1) % 3]) {
            if (satisfied.includes(n)) continue
            if (!cands.includes(n)) cands.push(n)
        }
    }
    return { satisfied, cands }
}

export function maybeBeizhuTurnEnd(state: GameState, general: GeneralInstance): boolean {
    if (!general.alive || !hasSkill(general, BEIZHU)) return false
    const { satisfied, cands } = beizhuCandidates(state, general)
    if (cands.length === 0) return false
    const plan = planOf(general)
    general.beizhuPlan = plan
    general.beizhuSwapTurn = undefined
    const condText = satisfied.map((i) => `第${i + 1}项（${EFFECT_LABEL[plan[i]]}${i + 1}）已达成`).join('、')
    askSkill(state, general, `${BEIZHU}_ask`, '备诛',
        `本回合满足：${condText}。可执行相邻的一项，然后令一名角色执行剩余的另一项`, {
            options: [
                ...cands.map((p) => ({
                    action: `exec:${p}`,
                    label: `执行第${p + 1}项（${EFFECT_LABEL[plan[p]]}${p + 1}）`,
                })),
                { action: 'decline', label: '放弃' },
            ],
            sunjun_beizhu_plan: plan,
        })
    return true
}

/** 执行一项效果（位置 p，X = p + 1） */
function runBeizhuEffect(state: GameState, general: GeneralInstance, plan: number[], p: number): void {
    if (!general.alive) return
    const kind = plan[p]
    const n = p + 1
    if (kind === 0) {
        addLog(state, `【${getGeneralName(general)}】【备诛】执行第${n}项：受到${n}点伤害`)
        dealDamage(state, null, general, n)
        return
    }
    if (kind === 2) {
        const drawn = drawForGeneral(state, general, n)
        general.hand.push(...drawn)
        addLog(state, `【${getGeneralName(general)}】【备诛】执行第${n}项：摸${drawn.length}张牌`)
        return
    }
    // 弃置牌：由该角色自己挑
    const ids = [...general.hand.map((c) => c.id),
    ...Object.values(general.equip).filter((c): c is Card => !!c).map((c) => c.id)]
    if (ids.length === 0) {
        addLog(state, `【${getGeneralName(general)}】【备诛】没有牌可弃置`)
        return
    }
    askPickCard(state, general, `${BEIZHU}_discard`, '备诛',
        `弃置${n}张牌`, {
            count: Math.min(n, ids.length),
            mode: 'discard',
            candidateCardIds: ids,
            extra: {
                sunjun_beizhu_discardee: state.generals.indexOf(general),
                sunjun_beizhu_count: Math.min(n, ids.length),
            },
        })
}

function discardBeizhu(state: GameState, owner: GeneralInstance, cardId: string): void {
    const hi = owner.hand.findIndex((c) => c.id === cardId)
    if (hi >= 0) {
        const [card] = owner.hand.splice(hi, 1)
        discardCardsOf(state, owner, [card])
        return
    }
    for (const slot of Object.keys(owner.equip) as Array<keyof GeneralInstance['equip']>) {
        if (owner.equip[slot]?.id !== cardId) continue
        const card = clearEquipSlot(state, owner, slot)
        if (card) discardCardsOf(state, owner, [card])
        return
    }
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, `${BEIZHU}_ask`, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    if (!general.alive) return
    const action = String(data.action ?? '')
    if (!action.startsWith('exec:')) return
    const p = Number(action.slice(5))
    if (![0, 1, 2].includes(p)) return
    const plan = Array.isArray(ctx.sunjun_beizhu_plan) && ctx.sunjun_beizhu_plan.length === 3
        ? [...ctx.sunjun_beizhu_plan as number[]]
        : planOf(general)
    const { cands } = beizhuCandidates(state, general)
    if (!cands.includes(p)) return { error: '该项与已满足的条件不相邻' }
    runBeizhuEffect(state, general, plan, p)
    const other = cands.filter((x) => x !== p)
    if (other.length === 0) return
    const targets = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive)
        .map(({ i }) => i)
    if (targets.length === 0) return
    askChooseTarget(state, general, `${BEIZHU}_other`, '备诛',
        `指定一名角色执行第${other[0] + 1}项（${EFFECT_LABEL[plan[other[0]]]}${other[0] + 1}）`,
        targets, { sunjun_beizhu_plan: plan, sunjun_beizhu_count: other[0] })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${BEIZHU}_other`, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const plan = Array.isArray(ctx.sunjun_beizhu_plan) && ctx.sunjun_beizhu_plan.length === 3
        ? [...ctx.sunjun_beizhu_plan as number[]]
        : planOf(general)
    const p = Number(ctx.sunjun_beizhu_count ?? 0)
    const cands = (ctx.candidateIndices as number[] | undefined) ?? []
    const idx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    if (idx === undefined || !cands.includes(idx)) return { error: '请选择一名合法的角色' }
    state.pendingResponseQueue.shift()
    const target = state.generals[idx]
    if (!target?.alive) return
    addLog(state, `【${getGeneralName(general)}】【备诛】令【${getGeneralName(target)}】执行第${p + 1}项`)
    runBeizhuEffect(state, target, plan, p)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, `${BEIZHU}_discard`, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const idx = Number(ctx.sunjun_beizhu_discardee ?? -1)
    const owner = state.generals[idx]
    const cands = (ctx.candidateCardIds as string[] | undefined) ?? []
    const picked = ((data.cardIds as string[] | undefined) ?? []).filter((id) => cands.includes(id))
    state.pendingResponseQueue.shift()
    if (!owner?.alive) return
    const need = Math.min(Number(ctx.sunjun_beizhu_count ?? 1), cands.length)
    if (picked.length < need) return { error: `需要弃置 ${need} 张牌` }
    for (const id of picked.slice(0, need)) discardBeizhu(state, owner, id)
    addLog(state, `【${getGeneralName(owner)}】【备诛】弃置${need}张牌`)
}) as ResponseHandler)
