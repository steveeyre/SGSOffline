/**
 * 乱斗池新批次（庞宏 / 夏侯杰）。
 * 技能文本以 generals.ts 为准。
 */
import {
    Card, CardSuit, EquipSlot, GameState, GeneralInstance, ResponseType,
    TrickCardName, TurnPhase,
} from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { cardFullName } from '../card-utils'
import { pendingCtx } from '../pending-context'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { registerDamageAftershock } from './damage-aftershock'
import {
    currentPhaseKey, drawForGeneral, handleDeath, loseHp,
} from './damage'
import { discardCardsOf, hasSkill, indexOfGeneral, isUniqueHandMax } from './base'
import { engineDeps, useHandCard, resolveUseHandCardTarget } from './generals-shared'
import { registerSkillUseCase } from './use-case-registry'

const PANGHONG_PINGZHI = 'panghong_pingzhi'
const PANGHONG_GANGJIAN = 'panghong_gangjian'
const XIAHOUJIE_LIEDAN = 'xiahoujie_liedan'
const XIAHOUJIE_ZHUANGDAN = 'xiahoujie_zhuangdan'

function drawTo(state: GameState, general: GeneralInstance, n: number): Card[] {
    if (!general.alive || n <= 0) return []
    const drawn = drawForGeneral(state, general, n)
    general.hand.push(...drawn)
    return drawn
}

function equipCount(general: GeneralInstance): number {
    return Object.values(EquipSlot).filter((slot) => !!general.equip[slot]).length
}

/** 评骘是否满足“本回合可再次发动”（上一次结算已产生对应结果） */
export function canPanghongPingzhiAgain(state: GameState, general: GeneralInstance): boolean {
    if (general.panghongPingzhiWatchTurn !== state.turnSerial) return false
    // 结算链尚未跑完时不能抢着再次发动
    if (state.pendingResponseQueue.length > 0 || state.negateWindow) return false
    const mode = general.panghongPingzhiWatchMode
    const damaged = general.panghongPingzhiWatchDamaged === true
    if (mode === 'yang') return !damaged
    if (mode === 'yin') return damaged
    return false
}

function panghongPingzhiBlockedReason(state: GameState, general: GeneralInstance): string | undefined {
    if (state.turnPhase !== TurnPhase.ACTION) return '现在不是出牌阶段'
    const phaseKey = currentPhaseKey(state)
    if (general.panghongPingzhiLastPhaseKey !== phaseKey) return undefined
    if (canPanghongPingzhiAgain(state, general)) return undefined
    return '本阶段【评骘】已发动'
}

function useCasePanghongPingzhi({ state, general, targets }: {
    state: GameState
    general: GeneralInstance
    targets: GeneralInstance[]
    cardIds: string[]
    phaseKey?: string
}): { error: string } | void {
    if (!hasSkill(general, PANGHONG_PINGZHI)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '只能在出牌阶段发动' }
    if (panghongPingzhiBlockedReason(state, general)) return { error: '本阶段【评骘】已发动' }
    const target = targets[0]
    if (!target?.alive) return { error: '请选择一名角色' }
    if (target.hand.length === 0) return { error: '该角色没有手牌' }
    const targetIdx = indexOfGeneral(state, target)
    if (targetIdx < 0) return { error: '目标无效' }
    const yang = general.panghongPingzhiYang !== false
    const phaseKey = currentPhaseKey(state)
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: `${PANGHONG_PINGZHI}_pick`,
            skillName: '评骘',
            description: `观看【${getGeneralName(target)}】的手牌并展示其中一张（${yang ? '阳' : '阴'}）`,
            count: 1,
            minCount: 1,
            mode: 'reuse',
            candidateCardIds: target.hand.map((c) => c.id),
            panghong_pingzhi_target: targetIdx,
            panghong_pingzhi_yang: yang,
            panghong_pingzhi_phaseKey: phaseKey,
            // 观看手牌：对手手牌在客户端视图里是脱敏的，界面需要随询问下发可点选的牌
            watchHandCards: target.hand.map((c) => ({ ...c })),
            watchHandOwnerIndex: targetIdx,
        },
    })
    addLog(state, `【${getGeneralName(general)}】发动【评骘】，观看【${getGeneralName(target)}】的手牌`)
}
registerSkillUseCase(PANGHONG_PINGZHI, useCasePanghongPingzhi)

function notePanghongShown(state: GameState, general: GeneralInstance): void {
    const turn = state.turnSerial ?? 0
    if (general.panghongShownTurn !== turn) {
        general.panghongShownTurn = turn
        general.panghongShownCount = 0
    }
    general.panghongShownCount = (general.panghongShownCount ?? 0) + 1
}

function beginPingzhiWatch(
    general: GeneralInstance,
    mode: 'yang' | 'yin',
    cardId: string,
    actorIdx: number,
    turn: number,
): void {
    general.panghongPingzhiWatchMode = mode
    general.panghongPingzhiWatchCardId = cardId
    general.panghongPingzhiWatchActorIndex = actorIdx
    general.panghongPingzhiWatchTurn = turn
    general.panghongPingzhiWatchDamaged = false
}

registerSkillResponse(ResponseType.SKILL_PICK_CARD, `${PANGHONG_PINGZHI}_pick`, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const targetIdx = Number(ctx.panghong_pingzhi_target ?? -1)
    const target = state.generals[targetIdx]
    const chosenId = (data.cardIds ?? [])[0] ?? (data.cardId as string | undefined)
    if (!target?.alive || !chosenId) return { error: '请选择一张牌' }
    const cardIdx = target.hand.findIndex((c) => c.id === chosenId)
    if (cardIdx < 0) return { error: '目标手牌中没有这张牌' }
    const card = target.hand[cardIdx]
    const yang = ctx.panghong_pingzhi_yang !== false
    state.pendingResponseQueue.shift()

    const turn = state.turnSerial ?? 0
    general.panghongPingzhiYang = !yang
    general.panghongPingzhiLastPhaseKey = String(ctx.panghong_pingzhi_phaseKey ?? currentPhaseKey(state))
    general.panghongPingzhiUsedTurn = turn
    general.panghongPingzhiWatchTurn = undefined
    general.panghongPingzhiWatchMode = undefined
    general.panghongPingzhiWatchCardId = undefined
    general.panghongPingzhiWatchActorIndex = undefined
    general.panghongPingzhiWatchDamaged = false
    notePanghongShown(state, general)
    target.revealedCardIds = [...new Set([...(target.revealedCardIds ?? []), card.id])]
    addLog(state, `【${getGeneralName(general)}】【评骘】（${yang ? '阳' : '阴'}）展示【${getGeneralName(target)}】的${cardFullName(card)}`)

    if (yang) {
        target.hand.splice(cardIdx, 1)
        discardCardsOf(state, general, [card])
        addLog(state, `【${getGeneralName(general)}】【评骘】弃置此牌，视为【${getGeneralName(target)}】对【${getGeneralName(general)}】使用一张【火攻】`)
        const ownerIdx = indexOfGeneral(state, general)
        const watcher = state.generals[ownerIdx]
        if (!watcher?.alive) return
        // 与 executeVirtualTrick 内部的虚拟牌 id 口径保持一致
        const fireId = `virtual_trick_${TrickCardName.FIRE_ATTACK}_${state.log.length}_${targetIdx}`
        beginPingzhiWatch(general, 'yang', fireId, targetIdx, turn)
        engineDeps().executeVirtualTrick(
            state, target, TrickCardName.FIRE_ATTACK, CardSuit.SPADE, 1, [ownerIdx], true,
        )
        return
    }

    // 阴：若该角色可以使用此牌，其使用此牌
    beginPingzhiWatch(general, 'yin', card.id, targetIdx, turn)
    const used = useHandCard(state, target, card, `${PANGHONG_PINGZHI}_use`, '评骘')
    if (!used) {
        general.panghongPingzhiWatchTurn = undefined
        general.panghongPingzhiWatchMode = undefined
        general.panghongPingzhiWatchCardId = undefined
        general.panghongPingzhiWatchActorIndex = undefined
        general.panghongPingzhiWatchDamaged = false
        addLog(state, `【${getGeneralName(target)}】无法使用此牌，【评骘】结束`)
    }
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${PANGHONG_PINGZHI}_use_target`, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const cands = ((ctx as Record<string, unknown>).candidateIndices as number[] | undefined) ?? []
    const idx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    if (idx === undefined || !cands.includes(idx)) return { error: '请选择合法目标' }
    state.pendingResponseQueue.shift()
    resolveUseHandCardTarget(state, general, ctx as Record<string, unknown>, idx)
}) as ResponseHandler)

// 评骘伤害观察：阳为火攻对庞宏造成伤害；阴为被展示牌造成伤害（任意目标）
registerDamageAftershock('afterDamageAny', 110, ({ state, target, amount, damageCardId }) => {
    if (amount <= 0 || !damageCardId) return
    for (const owner of state.generals) {
        if (!owner.alive || !hasSkill(owner, PANGHONG_PINGZHI)) continue
        if (owner.panghongPingzhiWatchTurn !== state.turnSerial) continue
        if (!owner.panghongPingzhiWatchCardId || owner.panghongPingzhiWatchCardId !== damageCardId) continue
        if (owner.panghongPingzhiWatchMode === 'yang') {
            if (target === owner) owner.panghongPingzhiWatchDamaged = true
        } else if (owner.panghongPingzhiWatchMode === 'yin') {
            owner.panghongPingzhiWatchDamaged = true
        }
    }
})

/** 刚简（庞宏）：一名角色的回合结束时，若本回合未受到过伤害，摸已展示牌数（至多5） */
export function maybePanghongGangjianTurnEnd(state: GameState): void {
    for (const owner of state.generals) {
        if (!owner.alive || !hasSkill(owner, PANGHONG_GANGJIAN)) continue
        if ((owner.damageTakenThisTurn ?? 0) > 0) continue
        if (owner.panghongShownTurn !== state.turnSerial) continue
        const x = Math.min(5, owner.panghongShownCount ?? 0)
        if (x <= 0) continue
        const drawn = drawTo(state, owner, x)
        addLog(state, `【${getGeneralName(owner)}】【刚简】本回合未受到过伤害，摸${drawn.length}张牌`)
    }
}

/** 裂胆（夏侯杰）：自己的准备阶段，若“裂”标记数不小于5则死亡 */
export function maybeXiahoujieLiedanOwnPrep(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, XIAHOUJIE_LIEDAN)) return
    const marks = general.xiahoujieLieMarks ?? 0
    if (marks < 5) return
    addLog(state, `【${getGeneralName(general)}】【裂胆】“裂”标记数达到${marks}，你死亡`)
    handleDeath(state, null, general)
}

/** 裂胆（夏侯杰）：其他角色的准备阶段，按三项大于其的个数摸牌并可能成长/获得“裂” */
export function maybeXiahoujieLiedanOtherPrep(state: GameState, current: GeneralInstance): void {
    for (const owner of state.generals) {
        if (!owner.alive || owner === current || !hasSkill(owner, XIAHOUJIE_LIEDAN)) continue
        if (owner.xiahoujieLiedanDisabled) continue
        let x = 0
        if (owner.hand.length > current.hand.length) x += 1
        if (owner.hp > current.hp) x += 1
        if (equipCount(owner) > equipCount(current)) x += 1
        const drawn = drawTo(state, owner, x)
        addLog(state, `【${getGeneralName(owner)}】【裂胆】在【${getGeneralName(current)}】的准备阶段摸${drawn.length}张牌（X=${x}）`)
        if (x === 3) {
            if (owner.maxHp < 8) {
                owner.maxHp += 1
                addLog(state, `【${getGeneralName(owner)}】【裂胆】X为3，体力上限+1（${owner.maxHp}）`)
            } else {
                addLog(state, `【${getGeneralName(owner)}】【裂胆】X为3，体力上限已达上限8`)
            }
        } else if (x === 0) {
            owner.xiahoujieLieMarks = (owner.xiahoujieLieMarks ?? 0) + 1
            addLog(state, `【${getGeneralName(owner)}】【裂胆】X为0，获得1个“裂”标记（${owner.xiahoujieLieMarks}）`)
            loseHp(state, owner, 1)
        }
    }
}

/** 壮胆（夏侯杰）：其他角色的回合结束时若手牌数为全场唯一最大则封锁裂胆，直到自己下个回合结束 */
export function maybeXiahoujieZhuangdanTurnEnd(state: GameState, active: GeneralInstance): void {
    for (const owner of state.generals) {
        if (!owner.alive || !hasSkill(owner, XIAHOUJIE_ZHUANGDAN)) continue
        if (owner === active) {
            if (owner.xiahoujieLiedanDisabled) {
                owner.xiahoujieLiedanDisabled = false
                addLog(state, `【${getGeneralName(owner)}】【壮胆】“裂胆”失效结束`)
            }
            continue
        }
        if (!isUniqueHandMax(state, owner)) continue
        if (owner.xiahoujieLiedanDisabled) continue
        owner.xiahoujieLiedanDisabled = true
        addLog(state, `【${getGeneralName(owner)}】【壮胆】手牌数为全场唯一最大，“裂胆”失效直到你的下个回合结束`)
    }
}