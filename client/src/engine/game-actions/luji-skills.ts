/**
 * 陆绩：怀橘 / 遗礼 / 整论。
 *
 * 怀橘——游戏开始时获得 3 个“橘”；有“橘”的角色**可以**在受到伤害时移去 1 个“橘”防止此伤害；
 *   有“橘”的角色摸牌阶段多摸一张（+1 摸牌在 `turn-action-phase.ts` 的摸牌阶段入口统一补发）。
 *   防止这一段走 `registerDamagePreventHook('huaiyu')`，位置照旧卡在倾袭之后、伤害值修正之前；
 *   放弃时用 `skipHuaiyu` 把同一笔伤害原样结算回去（与制蛮 / 倾袭同一套路）。
 *
 * 遗礼——出牌阶段开始时，失去 1 点体力或移去 1 个“橘”，令一名其他角色获得“橘”
 *   （询问在 `turn-action-phase.ts`，选项与发放在 `options.ts` / `respond-target-pick.ts`，本次未改）。
 *
 * 整论——摸牌阶段开始时，若“橘”数小于体力上限，可跳过摸牌阶段并获得 1 个“橘”，
 *   然后将手牌摸至 X（X 为“橘”数，含刚获得的那一个）。
 *   入口询问在 `turn-phase-flow.ts`，结算在 `respond-confirm-cases.ts` 的 `confirmCaseLujiZhenglun`。
 */
import { GameState, GeneralInstance, ResponseType } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { pendingCtx } from '../pending-context'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { indexOfGeneral } from './base'
import { dealDamage } from './damage'
import { registerDamagePreventHook, type DamagePreventCtx } from './damage-prevent-hooks'

export const HUAIYU = 'luji_huaiyu'
export const YILI = 'luji_yili'
export const ZHENGLUN = 'luji_zhenglun'

/**
 * 怀橘：有“橘”的角色受到伤害时，先问它要不要移去 1 个“橘”防止此伤害。
 * “橘”只会在受伤者自己身上，所以询问直接发给受伤者。
 */
registerDamagePreventHook('huaiyu', 10, (ctx: DamagePreventCtx) => {
    const { state, attacker, target, amount, damageCardId, opts, resume } = ctx
    if (opts?.skipHuaiyu || amount <= 0) return false
    if (!target.alive) return false
    if ((target.orangeMarks ?? 0) <= 0) return false
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, target),
        context: {
            skillId: HUAIYU,
            skillName: '怀橘',
            description: `受到 ${amount} 点伤害时，移去 1 个“橘”防止此伤害？`,
            options: [
                { action: 'confirm', label: '移去 1 个“橘”，防止此伤害' },
                { action: 'decline', label: '不防止' },
            ],
            luji_huaiyu_targetIndex: indexOfGeneral(state, target),
            luji_huaiyu_attackerIndex: attacker ? indexOfGeneral(state, attacker) : -1,
            luji_huaiyu_amount: amount,
            luji_huaiyu_cardId: damageCardId,
            luji_huaiyu_resumeOpts: resume({ skipHuaiyu: true }),
        },
    })
    addLog(state, `【${getGeneralName(target)}】可发动【怀橘】移去1个“橘”防止此伤害`)
    return true
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, HUAIYU, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const target = state.generals[(ctx.luji_huaiyu_targetIndex as number) ?? -1] ?? general
    if (!target?.alive) return
    if (data.action === 'confirm' && (target.orangeMarks ?? 0) > 0) {
        target.orangeMarks = (target.orangeMarks ?? 1) - 1
        addLog(state, `【${getGeneralName(target)}】的“橘”防止了${(ctx.luji_huaiyu_amount as number) ?? 1}点伤害`
            + `（剩余 ${target.orangeMarks} 个）`)
        return
    }
    // 放弃：把同一笔伤害原样结算回去（参数里已带 skipHuaiyu，不会再问一次）
    const attacker = state.generals[(ctx.luji_huaiyu_attackerIndex as number) ?? -1] ?? null
    const opts = (ctx.luji_huaiyu_resumeOpts as Record<string, unknown> | undefined) ?? {}
    dealDamage(state, attacker, target, (ctx.luji_huaiyu_amount as number) ?? 1,
        ctx.luji_huaiyu_cardId as string | undefined, { ...opts, skipHuaiyu: true } as any)
}) as ResponseHandler)

/** 整论可发动的条件：有技能、且“橘”数小于体力上限 */
export function canZhenglun(general: GeneralInstance): boolean {
    return (general.orangeMarks ?? 0) < general.maxHp
}

