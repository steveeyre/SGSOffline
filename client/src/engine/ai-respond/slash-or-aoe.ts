/**
 * 「出杀」类响应的 AI 取值：决斗、南蛮入侵、万箭齐发、借刀杀人要用哪张杀，是否用技能转化。
 *
 * 依赖从 `./deps` 取（见该文件里的活绑定），本文件不自己 import 结算层。
 */
import { zhenyuReady } from './shared'
import { isEnemy, isSlash, lixunWillPrevent, xiaofanResponseCandidates, xiaofanResponseWorth } from './deps'
import { teamView } from '../ai-forecast'
import { keepValue } from '../ai-keep-context'
import { aoeSourceCard, canWeijing, holdsLastHandForAoe, intentionalDamageDecline, pickSlash, pickWeijieTarget, pickYiliePair, pickZhenshanPartner, takeAoeDamageByChoice } from '../ai-respond-helpers'
import type { PendingContext } from '../pending-context'
import { pickShengmoResponseCard, shengmoCanPrintBasic } from '../game-actions/shengmo-utils'
import { generalHasSkillMaybe as knowsSkill } from '../skill-state'
import { BasicCardName, ResponseType, SeatRole } from 'sgsoffline-shared'
import type { GameState, PendingResponse } from 'sgsoffline-shared'
import { isLordRole } from '../lord-role'
import { kingdomOf } from '../game-actions/base'

/** 杀响应（决斗 / 南蛮 / 万箭）：出杀、转化杀与各技能的替代响应 */
export function respondSlashOrAoe(
    state: GameState,
    playerId: string,
    pending: PendingResponse,
    ctx: PendingContext,
    targetIndex: number,
    payload: any,
    traceCandidates: Array<{ key: string; score: number; note?: string }>,
    traceMeta: Record<string, unknown>,
): void {
    const declineKey = `${pending.type}:decline`
    const isAoe = pending.type !== ResponseType.ATTACK_DUEL
    // 利熏①（李肃）：受到的伤害会被锁定技防止，直接放弃响应
    if (lixunWillPrevent(state, targetIndex)) {
        traceCandidates.push({ key: declineKey, score: 84, note: '利熏可免伤，保留手牌' })
        return
    }
    if (isAoe && takeAoeDamageByChoice(state, targetIndex, ctx)) {
        traceCandidates.push({ key: declineKey, score: 78, note: '卖血收益高于 1 点体力' })
        return
    }
    // 鸱张（黄祖）：按结算层 chizhangBlocks 同口径取源牌 id，避免报出被同色封锁的【杀】被引擎拒绝
    const legacyCardId: unknown = Reflect.get(ctx, 'cardId')
    const chizhangSourceIds = [
        ctx.sourceCardId,
        ctx.attackCardId,
        ctx.duelCardId,
        typeof legacyCardId === 'string' ? legacyCardId : undefined,
        ctx.attackCard?.id,
    ]
    const cardId = pickSlash(state, targetIndex, chizhangSourceIds)
    traceMeta.slashAvailable = !!cardId
    // 卖血主动放弃响应：奸雄拿高价值牌 / 刚烈反伤（南蛮等有杀可响应时）
    if (cardId && isAoe) {
        const incSourceIndex = ctx.sourceGeneralIndex ?? ctx.attackerGeneralIndex ?? -1
        if (intentionalDamageDecline(state, targetIndex, incSourceIndex, aoeSourceCard(state, ctx))) {
            traceMeta.intentionalDamage = true
            traceCandidates.push({ key: declineKey, score: 86, note: '卖血收益：主动吃伤害发动技能' })
            return
        }
    }
    // 乘变（SP刘备）：没有【杀】时可以把一张手牌当【杀】打出（双方各有次数上限）
    if (!isAoe && ctx.liubei_sp_chengbian_active && !cardId) {
        const cbSide = targetIndex === ctx.initiatorGeneralIndex ? 0 : 1
        const cbCaps = (ctx.liubei_sp_chengbian_caps as number[] | undefined) ?? []
        const cbUses = (ctx.liubei_sp_chengbian_uses as number[] | undefined) ?? []
        const cbMe = state.generals[targetIndex]
        if (cbMe?.alive && (cbUses[cbSide] ?? 0) < (cbCaps[cbSide] ?? 0) && cbMe.hand.length > 0) {
            const cbCard = [...cbMe.hand].sort((a, b) => keepValue(a, cbMe) - keepValue(b, cbMe))[0]
            if (cbCard) {
                payload.action = 'liubei_sp_chengbian_active'
                payload.cardId = cbCard.id
                return
            }
        }
    }
    // 决斗对手是队友（离间的双方、队友的【决斗】）：出【杀】只是把这一刀转给队友，
    // 还白搭一张牌，默认放弃、吃 1 点伤害把牌留住。三种情况才值得出【杀】：
    //   ① 自己已残（≤2 血）而队友健康：转给队友更能扛；
    //   ② 1 血濒死但队里还有【桃】：交给队友这一刀比逼队友出桃便宜；
    //   ③ 主帅吃这一刀就阵亡：主帅阵亡直接判负，一张【杀】换不起。
    // 1 血且全队无桃时仍然放弃：让队友收人头，击杀奖励留在队内，比被敌方收掉划算。
    if (!isAoe && cardId) {
        const duelOppIdx = ctx.initiatorGeneralIndex === undefined
            ? -1
            : (targetIndex === ctx.initiatorGeneralIndex
                ? (ctx.duelTargetIndex ?? -1) : ctx.initiatorGeneralIndex)
        const duelOpp = duelOppIdx >= 0 ? state.generals[duelOppIdx] : undefined
        const me = state.generals[targetIndex]
        if (duelOpp?.alive && me && !isEnemy(state, duelOpp, playerId)) {
            const slashNeeded = ctx.requiredAttacks ?? 1
            const slashOwned = me.hand.filter((c) => isSlash(c)).length
            const teamPeaches = teamView(state, playerId).peaches
            // 主帅吃这一刀就阵亡时无条件出【杀】：统率三军 / 斗地主里主帅阵亡直接判负，
            // 一张【杀】换掉整局没有可比性（其余情况按上面两条例外判断）
            const commanderDying = isLordRole(me.seatRole) && me.hp <= 1
            const shieldAlly = (me.hp <= 2 && duelOpp.hp >= 3 && (me.hp > 1 || teamPeaches > 0))
                || commanderDying
            if (!(shieldAlly && slashOwned >= slashNeeded)) {
                traceCandidates.push({ key: declineKey, score: 74, note: '决斗对手是队友，留牌' })
                return
            }
        }
    }
    if (isAoe && cardId && holdsLastHandForAoe(state, targetIndex, cardId)) {
        traceCandidates.push({ key: declineKey, score: 72, note: '保留最后一张关键牌' })
        return
    }
    // 义烈（周处）：没有【杀】时两张同色手牌当【杀】，只在危险或代价不高时用
    const ylSlashPair = pickYiliePair(state, state.generals[targetIndex], 'sha')
    const ylSlashOk = !!ylSlashPair
        && ((state.generals[targetIndex]?.hp ?? 0) <= 2
            || keepValue(ylSlashPair[0]) + keepValue(ylSlashPair[1]) <= 70)
    if (cardId) {
        traceCandidates.push({ key: `${pending.type}:card`, score: 82 })
        traceCandidates.push({ key: declineKey, score: 10 })
        payload.cardId = cardId
    } else if (knowsSkill(state.generals[targetIndex], 'pengyang_xiaofan')
        && xiaofanResponseCandidates(state, state.generals[targetIndex]!, 'slash').length > 0
        && xiaofanResponseWorth(state, state.generals[targetIndex]!)) {
        traceCandidates.push({ key: `${pending.type}:xiaofan`, score: 72 })
        traceCandidates.push({ key: declineKey, score: 30 })
        payload.action = 'xiaofan'
    } else if (state.generals[targetIndex]
        && shengmoCanPrintBasic(state, state.generals[targetIndex], BasicCardName.ATTACK)
        && pickShengmoResponseCard(state, state.generals[targetIndex])) {
        traceCandidates.push({ key: `${pending.type}:shengmo`, score: 68 })
        traceCandidates.push({ key: declineKey, score: 30 })
        payload.action = 'shengmo'
        payload.cardId = pickShengmoResponseCard(state, state.generals[targetIndex])
    } else if (!isAoe
        && knowsSkill(state.generals[targetIndex], 'liuchen_qinwang')
        && (() => {
            const qwSelf = state.generals[targetIndex]
            const qwOppIdx = ctx.initiatorGeneralIndex === undefined
                ? -1
                : (targetIndex === ctx.initiatorGeneralIndex
                    ? (ctx.duelTargetIndex ?? -1) : ctx.initiatorGeneralIndex)
            const qwOpp = qwOppIdx >= 0 ? state.generals[qwOppIdx] : undefined
            if (qwOpp?.alive && !isEnemy(state, qwOpp, playerId)) return false
            return state.generals.some((g) => g.alive && g !== qwSelf
                && kingdomOf(g) === 'shu' && g.hand.some(isSlash))
        })()) {
        traceCandidates.push({ key: `${pending.type}:qinwang`, score: 70 })
        traceCandidates.push({ key: declineKey, score: 30 })
        payload.action = 'qinwang'
    } else if (ylSlashPair && ylSlashOk) {
        traceCandidates.push({ key: `${pending.type}:yilie`, score: 60 })
        traceCandidates.push({ key: declineKey, score: 30 })
        payload.action = 'yilie'
        payload.cardIds = ylSlashPair.map((c) => c.id)
    } else if (zhenyuReady(state, state.generals[targetIndex])) {
        traceCandidates.push({ key: `${pending.type}:zhenyu_slash`, score: 72 })
        traceCandidates.push({ key: declineKey, score: 30 })
        payload.action = 'zhenyu_slash'
    } else if (canWeijing(state.generals[targetIndex], state)) {
        traceCandidates.push({ key: `${pending.type}:weijing_slash`, score: 70 })
        traceCandidates.push({ key: declineKey, score: 30 })
        payload.action = 'weijing_slash'
    } else if (knowsSkill(state.generals[targetIndex], 'yangyan_xianwan')
        && state.generals[targetIndex]?.chained) {
        traceCandidates.push({ key: `${pending.type}:xianwan_slash`, score: 68 })
        traceCandidates.push({ key: declineKey, score: 30 })
        payload.action = 'xianwan_slash'
    } else {
        const wjSlashTarget = pickWeijieTarget(state, targetIndex, playerId)
        if (wjSlashTarget !== undefined) {
            traceCandidates.push({ key: `${pending.type}:weijie`, score: 46 })
            traceCandidates.push({ key: declineKey, score: 40 })
            payload.action = 'weijie'
            payload.targetIndex = wjSlashTarget
        } else {
            const zsSlashPartner = pickZhenshanPartner(state, targetIndex, playerId)
            const zhSlashSelf = state.generals[targetIndex]
            const zanheSlashReady = !!zhSlashSelf && knowsSkill(zhSlashSelf, 'feishi_zanhe')
                && zhSlashSelf.hand.length > 0 && zhSlashSelf.feishiZanheRound !== state.roundSerial
            if (zsSlashPartner !== undefined) {
                traceCandidates.push({ key: `${pending.type}:zhenshan`, score: 48 })
                traceCandidates.push({ key: declineKey, score: 40 })
                payload.action = 'zhenshan'
                payload.targetIndex = zsSlashPartner
            } else if (zanheSlashReady) {
                traceCandidates.push({ key: `${pending.type}:zanhe`, score: 44 })
                traceCandidates.push({ key: declineKey, score: 40 })
                payload.action = 'zanhe'
            } else {
                traceCandidates.push({ key: declineKey, score: 60, note: '无杀可用' })
            }
        }
    }
    return
}
