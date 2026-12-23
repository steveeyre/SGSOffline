/**
 * 夏侯荣 · 奋剑。
 *
 * 两条分支共用同一份代价「令你受到的伤害+1直到本回合结束」，各自每回合限一次：
 *   ①【决斗】：出牌阶段主动发动，选一名其他角色，视为对其使用一张【决斗】；
 *   ②【桃】：其他角色濒死时由 dying.ts 排队询问，视为对其使用一张【桃】。
 *
 * 代价用 fenjianPenaltyTurn 记回合序号（dealDamage 里按本回合判定，回合一变自然失效），
 * 两条分支各用自己的 fenjianDuelTurn / fenjianPeachTurn 记次数。
 *
 * 依赖方向：只 import base / damage-triggers / skill-state，不 import index.ts；
 * 【决斗】的通用结算入口由 index.ts 通过 initXiahourongSkills 注入，避免与桶文件成环。
 */
import {
    Card, CardCategory, CardSuit, GameState, GeneralInstance, ResponseType, TrickCardName, TrickType,
} from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { pendingCtx, skillPendingCtx } from '../pending-context'
import { isSkillSuppressedByWansha } from '../skill-state'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler, type SkillHandler } from '../skill-registry'
import { indexOfGeneral, hasSkill, recoverHp, renjieMarksOf, spendRenjie } from './base'
import { registerDyingAskHook } from './dying-hooks'
import { triggerDamagePassiveSkills, triggerJuejing } from './damage-triggers'

export interface XiahourongSkillDeps {
    handleTrickCard: (...args: any[]) => any
}

let deps: XiahourongSkillDeps

export function initXiahourongSkills(d: XiahourongSkillDeps): void {
    deps = d
}

/**
 * 奋剑①那张虚拟【决斗】。原文是「你视为使用之」——凭空视为使用，没有实体来源，**无色**：
 * 既不是黑色锦囊，帷幕（黑色锦囊不能指定）也就拦不住它。
 * AI 报价要用同一份牌面去算合法目标，因此单独导出。
 */
export function fenjianDuelCard(turn: number, targetIdx: number): Card {
    return {
        id: `fenjian_duel_${turn}_${targetIdx}`,
        suit: CardSuit.NONE,
        value: 1,
        category: CardCategory.TRICK,
        name: TrickCardName.DUEL,
        trickType: TrickType.INSTANT,
        virtual: true,
    }
}

/** 奋剑①（决斗）：出牌阶段，选择一名其他角色，视为对其使用一张【决斗】 */
const runFenjianDuel: SkillHandler = (state, general, data) => {
    if (!hasSkill(general, 'xiahourong_fenjian')) return { error: '你没有此技能' }
    const turn = state.turnSerial ?? 0
    if (general.fenjianDuelTurn === turn) return { error: '本回合已发动过【奋剑】的【决斗】' }
    const targetIdx = (data.targetIndices ?? [])[0]
    const target = targetIdx === undefined ? undefined : state.generals[targetIdx]
    if (!target?.alive || target === general) return { error: '请选择一名其他角色' }
    const duel = fenjianDuelCard(turn, targetIdx)
    const prevDuel = general.fenjianDuelTurn
    const prevPenalty = general.fenjianPenaltyTurn
    general.fenjianDuelTurn = turn
    general.fenjianPenaltyTurn = turn
    addLog(state, `【${getGeneralName(general)}】【奋剑】令自己本回合受到的伤害+1，视为对【${getGeneralName(target)}】使用一张【决斗】`)
    const result = (deps?.handleTrickCard as any)?.(state, general, duel, -1, [target], { label: '【奋剑】' })
    // 目标合法（帷幕 / 空城 / 智迟…）被拒时不算发动，代价一并撤回
    if (result && 'error' in result) {
        general.fenjianDuelTurn = prevDuel
        general.fenjianPenaltyTurn = prevPenalty
        return result
    }
    return
}
registerSkillHandler('xiahourong_fenjian', runFenjianDuel)

/**
 * 奋剑②（桃）：其他角色濒死时，给持有者排一次「视为使用【桃】」的询问。
 *
 * 只在 dying.ts 算好的询问顺序里挑人，完杀（只有濒死者与完杀拥有者能出【桃】）与
 * 赍志（其他角色不能对其使用【桃】）的口径直接复用，不另写一份。
 */
export function askFenjianPeach(state: GameState, dying: GeneralInstance, askOrder: number[]): void {
    const turn = state.turnSerial ?? 0
    const dyingIdx = state.generals.indexOf(dying)
    for (const idx of askOrder) {
        const owner = state.generals[idx]
        if (!owner?.alive || owner === dying) continue
        if (!hasSkill(owner, 'xiahourong_fenjian')) continue
        if (owner.fenjianPeachTurn === turn) continue
        // 完杀②（界贾诩）：濒死结算期间其他角色的非锁定技失效
        if (isSkillSuppressedByWansha(state, owner)) continue
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: idx,
            context: {
                skillId: 'xiahourong_fenjian',
                skillName: '奋剑',
                description: `令你本回合受到的伤害+1，视为对【${getGeneralName(dying)}】使用一张【桃】`,
                options: [
                    { action: 'confirm', label: '发动' },
                    { action: 'decline', label: '不发动' },
                ],
                xiahourong_fenjian_dyingIndex: dyingIdx,
            },
        })
        addLog(state, `【${getGeneralName(owner)}】可发动【奋剑】视为使用一张【桃】救援【${getGeneralName(dying)}】`)
    }
}

/** 奋剑②的结算：视为使用【桃】救回一名其他角色（代价与询问收尾都在这里） */
function applyFenjianPeach(state: GameState, general: GeneralInstance, dyingIdx: number): void {
    const dying = state.generals[dyingIdx]
    const turn = state.turnSerial ?? 0
    if (!general.alive || !dying || dying.hp > 0) return
    if (general.fenjianPeachTurn === turn) return
    general.fenjianPeachTurn = turn
    general.fenjianPenaltyTurn = turn
    recoverHp(state, dying, 1)
    if (dying.hp > 0) triggerJuejing(state, dying, 'leave')
    addLog(state, `【${getGeneralName(general)}】【奋剑】令自己本回合受到的伤害+1，视为对【${getGeneralName(dying)}】使用一张【桃】，其体力回复至 ${dying.hp}/${dying.maxHp}`)
    // 找到对应的濒死询问：救回则撤回，否则更新还差几点体力
    const askPos = state.pendingResponseQueue.findIndex((p) => p.type === ResponseType.PEACH_SAVE_ASK
        && pendingCtx(p).dyingGeneralIndex === dyingIdx)
    if (askPos < 0) return
    if (dying.hp > 0) {
        const ask = state.pendingResponseQueue[askPos]
        const actx = pendingCtx(ask)
        state.pendingResponseQueue.splice(askPos, 1)
        if (actx.dyingFromDamage !== false) {
            const srcIdx = (actx.attackerGeneralIndex as number) ?? -1
            triggerDamagePassiveSkills(state, srcIdx >= 0 ? state.generals[srcIdx] : null, dying,
                actx.damageCardId as string | undefined, (actx.damageAmount as number) ?? 1,
                actx.damageFlippedAt as boolean | undefined)
        }
    } else {
        pendingCtx(state.pendingResponseQueue[askPos]).neededHp = 1 - dying.hp
    }
}

/** 奋剑②的确认：先让神司马懿的【完杀】决定是否取消这张“视为使用”的【桃】 */
const confirmFenjianPeach: ResponseHandler = (state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, 'xiahourong_fenjian')
    const dyingIdx = ctx.xiahourong_fenjian_dyingIndex
    const turn = state.turnSerial ?? 0
    if (data.action !== 'confirm' || dyingIdx === undefined) {
        state.pendingResponseQueue.shift()
        return
    }
    const dying = state.generals[dyingIdx]
    if (!general.alive || !dying || dying.hp > 0) {
        state.pendingResponseQueue.shift()
        return
    }
    if (general.fenjianPeachTurn === turn) {
        state.pendingResponseQueue.shift()
        return
    }
    const wanshaOwner = state.generals[state.activeGeneralIndex]
    if (wanshaOwner && wanshaOwner !== general && wanshaOwner.alive
        && hasSkill(wanshaOwner, 'simayi_shen_wansha') && renjieMarksOf(wanshaOwner) > 0) {
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.activeGeneralIndex,
            context: {
                skillId: 'simayi_shen_wansha_fenjian', skillName: '完杀',
                description: `【${getGeneralName(general)}】【奋剑】视为使用【桃】救援【${getGeneralName(dying)}】，是否移去1枚“忍”取消之？`,
                options: [{ action: 'cancel', label: '移去1枚“忍”，取消之' }, { action: 'decline', label: '不取消' }],
                xiahourong_fenjian_dyingIndex: dyingIdx,
                xiahourong_fenjian_userIndex: indexOfGeneral(state, general),
            },
        })
        addLog(state, `【${getGeneralName(wanshaOwner)}】可发动【完杀】取消【${getGeneralName(general)}】【奋剑】的【桃】`)
        return
    }
    state.pendingResponseQueue.shift()
    applyFenjianPeach(state, general, dyingIdx)
}
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'xiahourong_fenjian', confirmFenjianPeach)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'simayi_shen_wansha_fenjian', ((state, general, pending, data) => {
    // 询问的 skillId 是完杀的，字段前缀仍属奋剑
    const ctx = skillPendingCtx(pending, 'xiahourong_fenjian')
    const dyingIdx = ctx.xiahourong_fenjian_dyingIndex
    const userIdx = ctx.xiahourong_fenjian_userIndex
    state.pendingResponseQueue.shift()
    if (dyingIdx === undefined || userIdx === undefined) return
    const user = state.generals[userIdx]
    // 对应的【奋剑】确认询问：取消与不取消都要把它收掉，避免同一张“桃”被反复确认
    const askPos = state.pendingResponseQueue.findIndex((p) => p.type === ResponseType.SKILL_ACTIVATE_CONFIRM
        && pendingCtx(p).skillId === 'xiahourong_fenjian' && p.targetGeneralIndex === userIdx)
    if (askPos >= 0) state.pendingResponseQueue.splice(askPos, 1)
    if (!user?.alive) return
    if (String(data.action) === 'cancel') {
        if (renjieMarksOf(general) <= 0) return
        spendRenjie(state, general)
        addLog(state, `【${getGeneralName(general)}】【完杀】移去1枚“忍”，取消【${getGeneralName(user)}】【奋剑】的【桃】`)
        return
    }
    applyFenjianPeach(state, user, dyingIdx)
}) as ResponseHandler)

// 濒死求桃段：奋剑②（夏侯荣）视为使用一张【桃】
registerDyingAskHook(10, (state, target, askOrder) => askFenjianPeach(state, target, askOrder))