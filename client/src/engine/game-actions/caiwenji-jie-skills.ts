/**
 * 界蔡文姬 · 悲歌 / 断肠 / ☆曲终。
 *
 * 悲歌：一名角色受到【杀】造成的伤害后，可以弃一张牌令其判定（结算在 judge.ts 的 'beige'），
 * 四种花色各判过一次后获得【曲终】。
 * 断肠：阵亡时由自己二选一 —— 杀死自己的角色失去一个技能 / 弃置所有牌。
 * 曲终：每个结束阶段可以把本回合自己弃置的一张牌当【杀】使用；
 * 只有这张【杀】造成伤害、因此发动【悲歌】时，悲歌的「其」与「伤害来源」才对调
 * （对调靠把这张虚拟【杀】的牌 id 传进悲歌判定上下文，见 judge.ts 的 'beige'）。
 */
import type { Card, GameState, GeneralInstance } from 'sgsoffline-shared'
import { CardSuit, ResponseType } from 'sgsoffline-shared'
import { addLog, getAttackRange } from '../game-state'
import { cardFullName } from '../card-utils'
import { getGeneralName } from '../generals'
import { pendingCtx } from '../pending-context'
import { registerSkillResponse } from '../skill-registry'
import { detachCardFromHandOrEquip, hasCardInArea, hasSkill, indexOfGeneral } from './base'
import { registerDamageAftershock } from './damage-aftershock'
import { registerDeathSelfAskHook } from './dying-hooks'
import { cardsDiscardedByThisTurn } from './wangji-jie-skills'

const BEIGE = 'caiwenji_jie_beige'
const DUANCHANG = 'caiwenji_jie_duanchang'
const DUANCHANG_OPTION = 'caiwenji_jie_duanchang_option'
const QVZHONG = 'caiwenji_jie_qvzhong'
const QVZHONG_TARGET = 'caiwenji_jie_qvzhong_target'

export const BEIGE_SUITS: readonly CardSuit[] = [
    CardSuit.HEART, CardSuit.DIAMOND, CardSuit.CLUB, CardSuit.SPADE,
]

let useVirtualSlashImpl: (
    state: GameState, source: GeneralInstance, targetIndex: number,
    opts: {
        label?: string; noRange?: boolean; noLimit?: boolean; suit?: CardSuit
        onCreated?: (card: Card) => void
    },
) => { error: string } | void = () => {}
let advanceTurnImpl: (state: GameState) => void = () => {}

/**
 * 曲终这张虚拟【杀】的牌 id。悲歌判定据此判断「本次伤害是不是曲终那张杀造成的」——
 * 只有它是时，「其」与「伤害来源」才互换；普通【杀】的悲歌照常。
 */
let qvzhongSlashCardId: string | null = null

export function initCaiwenjiJie(deps: {
    useVirtualSlash: (
        state: GameState, source: GeneralInstance, targetIndex: number,
        opts: {
            label?: string; noRange?: boolean; noLimit?: boolean; suit?: CardSuit
            onCreated?: (card: Card) => void
        },
    ) => { error: string } | void
    advanceTurnGuarded: (state: GameState) => void
}): void {
    useVirtualSlashImpl = deps.useVirtualSlash
    advanceTurnImpl = deps.advanceTurnGuarded
}

/** 弃置该角色所有牌（手牌 + 装备区），返回实际弃置张数 */
function discardAllCards(state: GameState, general: GeneralInstance): number {
    const cards: Card[] = [
        ...general.hand,
        ...Object.values(general.equip).filter((c): c is Card => !!c),
    ]
    let moved = 0
    for (const c of cards) {
        const detached = detachCardFromHandOrEquip(state, general, c.id)
        if ('error' in detached) continue
        state.discard.push(detached)
        moved += 1
    }
    return moved
}

// ────────────────────────────────────────────────────────────
// 悲歌
// ────────────────────────────────────────────────────────────

registerDamageAftershock('afterDamageSettled', 20, ({ state, attacker, target, amount, fromSlash, damageCardId }) => {
    if (amount <= 0 || !fromSlash || !target.alive) return
    const tgtName = getGeneralName(target)
    // 这一下是不是【曲终】那张【杀】打出来的：是的话悲歌要互换「其」与「伤害来源」
    const fromQvzhong = !!damageCardId && damageCardId === qvzhongSlashCardId
    if (fromQvzhong) qvzhongSlashCardId = null
    for (const bg of state.generals) {
        if (!bg.alive || !hasSkill(bg, BEIGE)) continue
        if (bg.hand.length === 0 && !Object.values(bg.equip).some(Boolean)) continue
        if (state.deck.length === 0) continue
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(bg),
            context: {
                skillId: BEIGE,
                skillName: '悲歌',
                description: `弃置一张牌，令【${tgtName}】进行判定`,
                caiwenji_jie_beige_ownerIndex: state.generals.indexOf(bg),
                caiwenji_jie_beige_victimIndex: state.generals.indexOf(target),
                caiwenji_jie_beige_sourceIndex: attacker ? state.generals.indexOf(attacker) : -1,
                caiwenji_jie_beige_qvzhong: fromQvzhong,
            },
        })
        addLog(state, `【${getGeneralName(bg)}】可发动【悲歌】`)
    }
})

// ────────────────────────────────────────────────────────────
// 断肠
// ────────────────────────────────────────────────────────────

/**
 * 断肠（界蔡文姬）：阵亡时由蔡文姬二选一。
 * ① 杀死她的角色失去一个技能（技能清单由 dying.ts 注入）；
 * ② 杀死她的角色弃置所有牌。
 * 没有击杀者（失去体力阵亡等）时不结算。
 */
registerDeathSelfAskHook(10, ({ state, dead, killer, duanchangSkillOptions }) => {
    if (!hasSkill(dead, DUANCHANG)) return
    if (!killer || killer === dead || !killer.alive) return
    const skillOptions = duanchangSkillOptions(killer)
    const options = [
        ...(skillOptions.length > 0
            ? [{ action: 'lose', label: `【${getGeneralName(killer)}】失去一个技能` }] : []),
        ...(hasCardInArea(killer)
            ? [{ action: 'discard', label: `【${getGeneralName(killer)}】弃置所有牌` }] : []),
    ]
    if (options.length === 0) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(dead),
        context: {
            skillId: DUANCHANG_OPTION,
            skillName: '断肠',
            description: '选择一项',
            options,
            mandatory: true,
            caiwenji_jie_duanchang_killerIndex: state.generals.indexOf(killer),
            caiwenji_jie_duanchang_killerSkillOptions: skillOptions,
        },
    })
    addLog(state, `【${getGeneralName(dead)}】【断肠】：选择一项`)
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, DUANCHANG_OPTION, (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const killerIdx = (ctx.caiwenji_jie_duanchang_killerIndex as number) ?? -1
    const killer = state.generals[killerIdx]
    if (!killer?.alive) return
    const action = String(data.action ?? '')
    if (action === 'discard') {
        const moved = discardAllCards(state, killer)
        addLog(state, `【${getGeneralName(general)}】【断肠】：【${getGeneralName(killer)}】弃置所有牌（${moved}张）`)
        return
    }
    const skillOptions = ((ctx.caiwenji_jie_duanchang_killerSkillOptions as { action: string; label: string }[] | undefined) ?? [])
    if (skillOptions.length === 0) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: killerIdx,
        context: {
            skillId: DUANCHANG, skillName: '断肠',
            mandatory: true,
            description: `【${getGeneralName(general)}】的【断肠】：选择失去一个武将技能`,
            options: skillOptions,
        },
    })
    addLog(state, `【${getGeneralName(general)}】【断肠】：【${getGeneralName(killer)}】选择失去一个技能`)
})

// ────────────────────────────────────────────────────────────
// ☆曲终
// ────────────────────────────────────────────────────────────

/** 曲终：结束阶段询问（由 turn-end-phase 调用） */
export function maybeCaiwenjiJieQvzhongEnd(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, QVZHONG)) return
    const selfIdx = indexOfGeneral(state, general)
    const cards = cardsDiscardedByThisTurn(state, selfIdx)
    if (cards.length === 0) return
    const targetCands = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== selfIdx
            && getAttackRange(general, g, state.generals).inRange)
        .map(({ i }) => i)
    if (targetCands.length === 0) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: selfIdx,
        context: {
            skillId: QVZHONG, skillName: '曲终',
            description: '将你本回合弃置的一张牌当【杀】使用',
            options: cards.map((c) => ({
                action: `use:${c.id}`,
                label: `将${cardFullName(c)}当【杀】使用`,
            })),
            caiwenji_jie_qvzhong_cardIds: cards.map((c) => c.id),
            caiwenji_jie_qvzhong_targets: targetCands,
            endPhaseSkill: true,
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【曲终】`)
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, QVZHONG, (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const action = String(data.action ?? '')
    const cardId = action.startsWith('use:') ? action.slice(4) : undefined
    const cards = ((ctx.caiwenji_jie_qvzhong_cardIds as string[] | undefined) ?? [])
    if (!general?.alive || !cardId || !cards.includes(cardId)) {
        advanceTurnImpl(state)
        return
    }
    const cands = ((ctx.caiwenji_jie_qvzhong_targets as number[] | undefined) ?? [])
        .filter((i) => state.generals[i]?.alive)
    if (cands.length === 0) {
        advanceTurnImpl(state)
        return
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: QVZHONG_TARGET, skillName: '曲终',
            description: '选择【杀】的目标',
            candidateIndices: cands,
            caiwenji_jie_qvzhong_cardIds: [cardId],
        },
    })
})

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, QVZHONG_TARGET, (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const targetIdx = typeof data.targetIndex === 'number'
        ? data.targetIndex
        : Array.isArray(data.targetIndices) ? data.targetIndices[0] : undefined
    const target = targetIdx === undefined ? undefined : state.generals[targetIdx]
    state.pendingResponseQueue.shift()
    if (!target?.alive || !general?.alive) {
        advanceTurnImpl(state)
        return { error: '请选择一名存活角色' }
    }
    const cardId = ((ctx.caiwenji_jie_qvzhong_cardIds as string[] | undefined) ?? [])[0]
    const played = state.discard.find((c) => c.id === cardId)
    // 牌已不在弃牌堆（被回收等）：不视为使用，直接收尾
    if (!played) {
        advanceTurnImpl(state)
        return
    }
    // 这张牌本身要留在弃牌堆里，只标记本回合已使用，避免曲终当回合重复取用
    played.usedTurnSerial = state.turnSerial
    addLog(state, `【${getGeneralName(general)}】【曲终】将${cardFullName(played)}当【杀】使用`)
    useVirtualSlashImpl(state, general, targetIdx!, {
        label: '（曲终）', suit: played.suit as CardSuit, noLimit: true,
        // 记下这张虚拟【杀】的 id：只有它的伤害触发的悲歌才互换「其」与「伤害来源」
        onCreated: (vc) => { qvzhongSlashCardId = vc.id },
    })
    advanceTurnImpl(state)
})
