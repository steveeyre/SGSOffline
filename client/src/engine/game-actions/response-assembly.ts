import { GameState, ResponseType } from 'sgsoffline-shared'
import { ResponseHandler, registerSkillResponse, resolveTargets } from '../skill-registry'
import { pendingCtx, PendingContext } from '../pending-context'
import { addLog } from '../game-state'
import { cardFullName } from '../card-utils'
import { findCardInHandOrEquip } from './base'
import { jizhiDrawOnce, removeCardFromHandOrEquip } from './damage'
import { dispatchCardUse } from './card-play'
import { getGeneralName } from '../generals'
import { buildArchetypeResponseTables } from './responses'
import { maybeCangzhuoNullify } from './wangyun-zu-skills'

/**
 * 响应表装配：把「按流派拆开的响应表」合成一张，并在这里做重复登记检查。
 *
 * 为什么必须运行时拼：常量会在 `index` 模块体求值，那时 `responses/*` 的表字面量可能还没求值完，
 * 循环引用下 import 绑定就是 `undefined`，而它会被永久捕获——症状是「这名武将永远白板」。
 * 详见 docs/archive/log/2026-12-09-index-wiring.md §13。
 */

/** 集智询问回答后，重新进入用牌流程（skipDraw = 玩家放弃发动） */
function resumeJizhiUse(state: GameState, ctx: PendingContext, skipDraw: boolean): void {
    const caster = state.generals[(ctx.huangyueying_jizhi_casterIndex as number) ?? -1]
    if (!caster?.alive) return
    const cardIdx = caster.hand.findIndex((c) => c.id === ctx.huangyueying_jizhi_cardId)
    if (cardIdx === -1) return
    const card = caster.hand[cardIdx]
    const targets = resolveTargets(state, { targetIndices: (ctx.huangyueying_jizhi_targetIndices as number[]) ?? [] })
    dispatchCardUse(state, caster, card, cardIdx, targets, {
        ...((ctx.huangyueying_jizhi_extra as Record<string, unknown>) ?? {}),
        __jizhiResume: true,
        __jizhiSkip: skipDraw,
    })
}

/** 乱斗版分类之外的武将响应：待归入对应流派 */
function buildUnclassifiedResponses(): Record<string, ResponseHandler> {
    return {
        'SKILL_ACTIVATE_CONFIRM|wolong_jie_cangzhuo_ask': (state, general, pending, data) => {
                const ctx = pendingCtx(pending)
                state.pendingResponseQueue.shift()
                const caster = state.generals[(ctx.wolong_jie_cangzhuo_casterIndex as number) ?? -1]
                const cardId = ctx.wolong_jie_cangzhuo_cardId as string | undefined
                const card = cardId ? caster?.hand.find(c => c.id === cardId) : undefined
                if (!caster?.alive || !card) return
                if (String(data.action ?? '') === 'confirm') {
                    maybeCangzhuoNullify(state, caster, card)
                    return
                }
                addLog(state, `【${getGeneralName(general)}】放弃发动【藏拙】`)
                const cardIdx = caster.hand.findIndex(c => c.id === cardId)
                if (cardIdx < 0) return
                const targets = resolveTargets(state, { targetIndices: (ctx.wolong_jie_cangzhuo_targetIndices as number[]) ?? [] })
                dispatchCardUse(state, caster, card, cardIdx, targets, {
                    ...((ctx.wolong_jie_cangzhuo_extra as Record<string, unknown>) ?? {}),
                    __cangzhuoResume: true,
                })
            },
            'SKILL_ACTIVATE_CONFIRM|huangyueying_jizhi': (state, general, pending, data) => {
            const action = data.action as string | undefined
            const ctx = pendingCtx(pending)
            // ①使用普通锦囊 / 打出无懈时的摸牌询问（可选技）
            if (ctx.huangyueying_jizhi_prompt || ctx.huangyueying_jizhi_drawAsk) {
                state.pendingResponseQueue.shift()
                if (action === 'confirm') {
                    if (ctx.huangyueying_jizhi_prompt) resumeJizhiUse(state, ctx, false)
                    else jizhiDrawOnce(state, general)
                } else {
                    addLog(state, `【${getGeneralName(general)}】放弃发动【集智】`)
                    // 放弃摸牌也要继续本次用牌——牌还压在手里等这个回答
                    if (ctx.huangyueying_jizhi_prompt) resumeJizhiUse(state, ctx, true)
                }
                return
            }
            // ②（界黄月英）：弃置摸到的基本牌，本回合手牌上限+1
            state.pendingResponseQueue.shift()
            if (action !== 'confirm') return
            const jzCardId = ctx.huangyueying_jizhi_cardId as string | undefined
            if (!jzCardId) return
            const jzCard = findCardInHandOrEquip(general, jzCardId)
            if (!jzCard) return
            if ('error' in removeCardFromHandOrEquip(state, general, jzCardId)) return
            general.handLimitDelta = (general.handLimitDelta ?? 0) + 1
            addLog(state, `【${getGeneralName(general)}】【集智】弃置${cardFullName(jzCard)}，本回合手牌上限+1`)
        },
    }
}

/** 注册多张响应处理器表；同一个「类型|skillId」出现两次会在启动时直接报错 */
export function registerResponseTables(tables: Array<Record<string, ResponseHandler>>): void {
    const seen = new Set<string>()
    for (const [i, table] of tables.entries()) {
        if (!table) {
            throw new Error(
                `第 ${i} 张响应表在装配时仍是 undefined（共 ${tables.length} 张）：`
                + '说明该表模块没能求值完就被读走了，常见于 responses/* 直接 import 结算层造成的循环引用，'
                + '原因见 docs/archive/log/2026-12-09-index-wiring.md §13',
            )
        }
        for (const [key, handler] of Object.entries(table)) {
            const [typeName, skillId] = key.split('|')
            const type = (ResponseType as unknown as Record<string, ResponseType>)[typeName]
            if (!type) throw new Error(`响应处理器表里的响应类型无效：${key}`)
            if (seen.has(key)) throw new Error(`响应处理器重复登记：${key}（已在另一张表里）`)
            seen.add(key)
            registerSkillResponse(type, skillId, handler)
        }
    }
}

export function buildResponseTables(): Array<Record<string, ResponseHandler>> {
    return [
        ...buildArchetypeResponseTables(),
        buildUnclassifiedResponses(),
    ]
}
