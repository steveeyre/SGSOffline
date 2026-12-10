/**
 * autoExecute 型 pending 的处理表：这类询问不经过玩家，直接按 skillId 结算。
 *
 * 依赖方向：本文件不 import index；用到的 index 私有结算函数由 index.ts
 * 用 initAutoExecute 注入，保持 index → auto-execute 单向。
 */
import { ResponseType, TurnPhase, Card, GameState, GeneralInstance, PendingResponse } from 'sgsoffline-shared'
import { addLog, getActiveGeneral } from '../game-state'
import { drawCards } from '../deck'
import { cardFullName } from '../card-utils'
import { getGeneralById, getGeneralName } from '../generals'
import { pendingCtx, type PendingContext } from '../pending-context'
import type { ResponseHandler } from '../skill-registry'
import { beginActionPhase, enterDiscardPhaseOrSkip, finishTurn, resumeShuomengPhase } from '../turn-manager'
import { hasCardInArea, indexOfGeneral } from './base'
import { dealDamage, drawForGeneral, loseHp } from './damage'

/** 自动执行表用到的 index.ts 私有结算函数（签名由调用处约束，这里只保证可调用） */
export interface AutoExecuteDeps {
    advanceTurnGuarded: (...args: any[]) => any
    binglinResume: (...args: any[]) => any
    drawTwoCount: (...args: any[]) => any
    expirePingjian: (...args: any[]) => any
    handleTrickCard: (...args: any[]) => any
    juetaoStep: (...args: any[]) => any
    lanjiangDrawStep: (...args: any[]) => any
    maybeXianyingEnd: (...args: any[]) => any
    resolveMoukuiJingAfter: (...args: any[]) => any
    resolveXiantuCost: (...args: any[]) => any
    resumeAfterBizheng: (...args: any[]) => any
    resumeSheyanExtra: (...args: any[]) => any
    resumeXuanqiuExtra: (...args: any[]) => any
    respondSunshaoBizhengTarget: (...args: any[]) => any
    useVirtualDuel: (...args: any[]) => any
    xiaofanAfter: (...args: any[]) => any
    zuojunCleanupUse: (...args: any[]) => any
    zuojunUseNextStep: (...args: any[]) => any
}

let deps: AutoExecuteDeps

/** index.ts 在模块末尾注入依赖；自动执行只在运行期触发，晚于注入 */
export function initAutoExecute(d: AutoExecuteDeps): void {
    deps = d
}

/** index 里零散补充的条目（如玄注结算）走这里登记，避免表被外部改写 */
export function registerAutoExecute(
    skillId: string,
    handler: (state: GameState, general: GeneralInstance, pending: PendingResponse, ctx: PendingContext) => void,
): void {
    AUTO_EXECUTE_HANDLERS[skillId] = handler as never
}

export const AUTO_EXECUTE_HANDLERS: Record<string, (state: GameState, general: GeneralInstance, pending: PendingResponse, ctx: PendingContext) => void> = {
    // 佐军（谋沮授）：依次尝试使用本次摸到的牌，最后弃置未使用的牌
    'jushou_mou_zuojun_use_next': (state, general, pending, ctx) => {
        deps.zuojunUseNextStep(state, general, ctx)
    },

    'jushou_mou_zuojun_cleanup': (state, general, pending, ctx) => {
        deps.zuojunCleanupUse(state, general, ctx)
    },

    // 离叛（SP许攸）：额外出牌阶段结束后的收尾
    'xuyou_sp_lipan_finish': (state) => {
        finishTurn(state)
    },

    // 嚣翻（彭羕）：此牌结算结束后依次弃置判定区 / 装备区 / 手牌
    'pengyang_xiaofan_after': (state, general) => {
        deps.xiaofanAfter(state, general)
    },

    'xushao_pingjian_expire': (state, general, pending, ctx) => {
        deps.expirePingjian(state, general, 'damage')
    },

    'wuyan_lanjiang_resume': (state, general, pending, ctx) => {
        deps.lanjiangDrawStep(state, ctx.lanjiangOwnerIndex as number,
            ((ctx.lanjiangEligible as number[] | undefined) ?? []).slice(),
            (ctx.wuyan_lanjiang_yesCount as number) ?? 1)
    },

    'huanggai_kurou_draw': (state, general, pending, ctx) => {
        if (general.alive) {
            const drawn = drawCards(state, 2)
            general.hand.push(...drawn)
            addLog(state, `【${getGeneralName(general)}】苦肉结算：摸了2张牌`)
        }
    },

    // 奇谋（魏延）：失去全部体力进濒死后，摸牌与距离/杀次数加成排到抢救之后再结算
    'weiyan_qimou_finish': (state, general, pending, ctx) => {
        if (!general.alive) return
        const amount = Math.max(0, (ctx.qimouAmount as number | undefined) ?? 0)
        const drawn = drawCards(state, amount)
        general.hand.push(...drawn)
        general.qimouDistanceReduce = amount
        general.qimouSlashBonus = amount
        addLog(state, `【${getGeneralName(general)}】奇谋结算：失去${amount}点体力，摸${drawn.length}张牌：本回合距离-${amount}，【杀】次数上限+${amount}`)
    },

    // 铁索连环：属性伤害传导，排在濒死结算之后续接
    'tie_chain_transmit': (state, _general, _pending, ctx) => {
        const indices = (ctx.chainTargetIndices as number[] | undefined) ?? []
        const amount = (ctx.chainAmount as number) ?? 1
        const cardId = ctx.chainCardId as string | undefined
        const nature = ctx.chainNature as 'fire' | 'thunder'
        const attackerIdx = (ctx.chainAttackerIndex as number) ?? -1
        const attacker = attackerIdx >= 0 ? state.generals[attackerIdx] : null
        for (const idx of indices) {
            const chainedTarget = state.generals[idx]
            if (!chainedTarget?.alive) continue
            addLog(state, `【铁索连环】${nature === 'fire' ? '火焰' : '雷电'}伤害传导至【${getGeneralName(chainedTarget)}】`)
            dealDamage(state, attacker, chainedTarget, amount, cardId, { nature, chainTransmit: true })
        }
    },

    'sunqian_shuomeng_wuzhong': (state, general, pending, ctx) => {
        if (general.alive) {
            const drawn = drawCards(state, deps.drawTwoCount(state, general))
            general.hand.push(...drawn)
            addLog(state, `【${getGeneralName(general)}】视为使用【无中生有】，摸了 ${drawn.length} 张牌`)
        }
        // 说盟的询问可能来自任意阶段的结束检查点，按 resume 标签回到对应流程
        resumeShuomengPhase(state, ctx.sunqian_shuomeng_resume as string | undefined, {
            skipAction: !!ctx.sunqian_shuomeng_skipAction,
            skipDraw: !!ctx.sunqian_shuomeng_skipDraw,
        })
    },

    'huanggai_zhaxiang_draw': (state, general, pending, ctx) => {
        if (general.alive) {
            const drawn = drawCards(state, 3)
            general.hand.push(...drawn)
            addLog(state, `【${getGeneralName(general)}】诈降结算：摸了${drawn.length}张牌`)
        }
    },

    'chengong_mingce_draw': (state, general, pending, ctx) => {
        const mcOther = state.generals[ctx.mingceDrawOtherIndex as number]
        if (general.alive) {
            const mcOwn = drawCards(state, 1)
            general.hand.push(...mcOwn)
            addLog(state, `【${getGeneralName(general)}】【明策】摸1张牌`)
        }
        if (mcOther?.alive) {
            const mcOtherDrawn = drawCards(state, 1)
            mcOther.hand.push(...mcOtherDrawn)
            addLog(state, `【${getGeneralName(mcOther)}】因【明策】摸1张牌`)
        }
    },

    'sunce_jiang_jie_gain': (state, general, pending, ctx) => {
        const jjGainId = ctx.sunce_jiang_jieCardId as string
        const jjGainIdx = state.discard.findIndex(c => c.id === jjGainId)
        if (general.alive && jjGainIdx >= 0) {
            const jjGainCard = state.discard.splice(jjGainIdx, 1)[0]
            general.hand.push(jjGainCard)
            addLog(state, `【${getGeneralName(general)}】【激昂】获得${cardFullName(jjGainCard)}`)
        }
    },

    'yuejin_xiaoguo_apply': (state, general, pending, ctx) => {
        const src = state.generals[ctx.xiaoguoSourceIndex as number]
        const tgt = state.generals[ctx.yuejin_xiaoguo_targetIndex as number]
        if (tgt?.alive) dealDamage(state, src ?? null, tgt, 1)
    },

    'dongyun_sheyan_extra': (state, general, pending, ctx) => {
        deps.resumeSheyanExtra(state, ctx)
    },

    'fuwan_jie_moukui_settle': (state, general, pending, ctx) => {
        const mkCard = ctx.fuwan_moukui_jingSettleCard as Card | undefined
        if (mkCard) deps.resolveMoukuiJingAfter(state, mkCard)
    },

    'fuhuanghou_xuanqiu_extra': (state, general, pending, ctx) => {
        deps.resumeXuanqiuExtra(state, ctx)
    },

    'caomao_juetao_next': (state, general, pending, ctx) => {
        const jtCaster = state.generals[(ctx.juetaoCastIndex as number) ?? -1]
        if (jtCaster?.alive) {
            deps.juetaoStep(state, jtCaster, ctx.juetaoTargetIndex as number,
                (ctx.juetaoUsed as number) ?? 0)
        }
    },

    // 兵临城下：一张【杀】的响应链清空后，继续结算展示区里剩下的【杀】
    'rogue_binglin_next': (state, general, pending, ctx) => {
        const bcCaster = state.generals[(ctx.binglinCasterIndex as number) ?? -1]
        if (bcCaster?.alive) deps.binglinResume(state, bcCaster, ctx)
    },

    'zhanghe_qiaobian_resume': (state, general, pending, ctx) => {
        const zbActive = getActiveGeneral(state)
        if (!zbActive) return
        if (state.pendingResponseQueue.length > 0) {
            state.pendingResponseQueue.push({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: indexOfGeneral(state, zbActive),
                context: { skillId: 'zhanghe_qiaobian_resume', autoExecute: true },
            })
        }
        enterDiscardPhaseOrSkip(state, zbActive)
    },

    'zhangchunhua_jianmie_duel': (state, general, pending, ctx) => {
        if (state.pendingResponseQueue.length > 0) {
            state.pendingResponseQueue.push({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: pending.targetGeneralIndex,
                context: {
                    skillId: 'zhangchunhua_jianmie_duel',
                    autoExecute: true,
                    zhangchunhua_jianmie_duel_userIndex: ctx.zhangchunhua_jianmie_duel_userIndex,
                    zhangchunhua_jianmie_duel_targetIndex: ctx.zhangchunhua_jianmie_duel_targetIndex,
                },
            })
            return
        }
        const jmUser = state.generals[ctx.zhangchunhua_jianmie_duel_userIndex as number]
        if (jmUser?.alive) {
            deps.useVirtualDuel(state, jmUser, ctx.zhangchunhua_jianmie_duel_targetIndex as number, '翦灭')
        }
    },

    // 诈夺（赵云）：【杀】结算完毕后，另一名角色视为对赵云使用一张【决斗】，期间赵云改用其技能
    'zhaoyun_zhaduo_duel': (state, general, pending, ctx) => {
        if (state.pendingResponseQueue.length > 0) {
            state.pendingResponseQueue.push({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: pending.targetGeneralIndex,
                context: {
                    skillId: 'zhaoyun_zhaduo_duel',
                    autoExecute: true,
                    zhaoyun_zhaduo_ownerIndex: ctx.zhaoyun_zhaduo_ownerIndex,
                    zhaoyun_zhaduo_duel_userIndex: ctx.zhaoyun_zhaduo_duel_userIndex,
                    zhaoyun_zhaduo_duel_inheritFrom: ctx.zhaoyun_zhaduo_duel_inheritFrom,
                },
            })
            return
        }
        const zdOwner = state.generals[(ctx.zhaoyun_zhaduo_ownerIndex as number) ?? -1]
        const zdDuelUser = state.generals[(ctx.zhaoyun_zhaduo_duel_userIndex as number) ?? -1]
        const zdInherit = state.generals[(ctx.zhaoyun_zhaduo_duel_inheritFrom as number) ?? -1]
        if (zdOwner?.alive) {
            const zdDef = zdInherit ? getGeneralById(zdInherit.generalId) : undefined
            zdOwner.tempSkills = zdDef
                ? [...zdDef.skills, ...(zdDef.grantedSkills ?? [])].map((s) => s.id)
                : []
            if (zdDuelUser?.alive) {
                deps.useVirtualDuel(state, zdDuelUser, state.generals.indexOf(zdOwner), '诈夺')
            }
        }
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: pending.targetGeneralIndex,
            context: {
                skillId: 'zhaoyun_zhaduo_cleanup',
                autoExecute: true,
                zhaoyun_zhaduo_ownerIndex: ctx.zhaoyun_zhaduo_ownerIndex,
            },
        })
    },

    // 诈夺（赵云）：【决斗】结算完毕，清除结算期临时继承的技能并推进回合
    'zhaoyun_zhaduo_cleanup': (state, general, pending, ctx) => {
        if (state.pendingResponseQueue.length > 0) {
            state.pendingResponseQueue.push({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: pending.targetGeneralIndex,
                context: {
                    skillId: 'zhaoyun_zhaduo_cleanup',
                    autoExecute: true,
                    zhaoyun_zhaduo_ownerIndex: ctx.zhaoyun_zhaduo_ownerIndex,
                },
            })
            return
        }
        const zdClean = state.generals[(ctx.zhaoyun_zhaduo_ownerIndex as number) ?? -1]
        if (zdClean) zdClean.tempSkills = undefined
        deps.advanceTurnGuarded(state)
    },

    'zhangsong_xiantu_cost': (state, general, pending, ctx) => {
        deps.resolveXiantuCost(state, general)
    },

    'zhangsong_xiantu_resume': (state, general, pending, ctx) => {
        const xtActive = getActiveGeneral(state)
        if (xtActive) enterDiscardPhaseOrSkip(state, xtActive)
    },

    'chengpu_lihuo_cost': (state, general, pending, ctx) => {
        if (general.alive) {
            const damaged = !!general.lihuoDamaged
            general.lihuoFirePhase = false
            general.lihuoDamaged = false
            if (damaged) {
                loseHp(state, general, 1)
                addLog(state, `【${getGeneralName(general)}】【疠火】反噬，失去1点体力`)
            }
        }
    },

    'chengpu_jie_lihuo_cost': (state, general, pending, ctx) => {
        if (general.alive) {
            const damaged = !!general.lihuoDamaged
            general.lihuoFirePhase = false
            general.lihuoDamaged = false
            if (damaged) {
                if (hasCardInArea(general)) {
                    state.pendingResponseQueue.unshift({
                        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                        targetGeneralIndex: state.generals.indexOf(general),
                        context: {
                            skillId: 'chengpu_jie_lihuo_cost',
                            skillName: '疠火',
                            description: '此【杀】造成过伤害，选择一项',
                            options: [
                                { action: 'discard', label: '弃置一张牌' },
                                { action: 'loseHp', label: '失去1点体力' },
                            ],
                        },
                    })
                } else {
                    loseHp(state, general, 1)
                    addLog(state, `【${getGeneralName(general)}】【疠火】没有牌可弃，失去1点体力`)
                }
            }
        }
    },

    'fazheng_jie_xuanhuo_resume': (state, general, pending, ctx) => {
        const owner = state.generals[(ctx.xuanhuoResumeIndex as number) ?? -1]
        if (!owner?.alive) return
        if (ctx.fazheng_jie_xuanhuo_skipAction) enterDiscardPhaseOrSkip(state, owner)
        else beginActionPhase(state, owner)
    },

    'extra_target_use': (state, general, pending, ctx) => {
        // 巧说（界简雍）：本牌额外指定的目标，在结算完成后单独再结算一次
        const etSource = state.generals[ctx.extraSourceIndex as number]
        const etTarget = state.generals[ctx.extraTargetIndex as number]
        const etCard = state.discard.find(c => c.id === ctx.extraCardId)
            ?? etSource?.hand.find(c => c.id === ctx.extraCardId)
        if (etSource?.alive && etTarget?.alive && etCard) {
            deps.handleTrickCard(state, etSource, etCard, -1, [etTarget], { __sheyanSecond: true })
        }
    },
}

const AUTO_EXECUTE_HANDLERS_BATCH2 = {
    'zhoubuyi_shiji_finish': (state: GameState) => {
        deps.advanceTurnGuarded(state)
    },
    'qinlang_xianying_end_finish': (state: GameState) => {
        if (deps.maybeXianyingEnd(state)) return
        deps.advanceTurnGuarded(state)
    },
}

for (const [skillId, handler] of Object.entries(AUTO_EXECUTE_HANDLERS_BATCH2)) {
    AUTO_EXECUTE_HANDLERS[skillId] = handler
}
