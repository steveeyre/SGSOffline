/**
 * 技能实现：严夫人 · 保城 / 长醉（乱斗池新增）。
 *
 * 保城：与你距离 1 以内的角色每回合首次成为【杀】的唯一目标后，你可以将之改为【兵临城下】；
 *   此牌亮出♥牌时，你可令其获得这些♥牌，然后此牌再亮出两倍获得数量的牌（可重复获得）。
 *   【兵临城下】本体在 index.ts（爬塔模式的牌），这里只做两件事：
 *   ① 在【杀】的出【闪】询问之前插一个「改为兵临城下」的询问；
 *   ② 亮牌后的♥回收链——因为要接回 index.ts 的 binglinStep，续跑入口由 index.ts 注入。
 *
 * 长醉：你的【酒】对一回合内的【杀】均生效；你可以将装备牌当【酒】使用。
 *   前者是 consumeWineBonus 的豁免（index.ts 里调 isChangzuiWinePersist），
 *   后者是一个主动技：把一张装备牌当【酒】结算，走与酒池相同的 handleBasicCard 入口。
 *
 * 依赖方向：只用状态位与询问，不 import index.ts（翻牌链与用牌原语由 index.ts 注入）。
 */
import { Card, CardCategory, CardSuit, GameState, GeneralInstance, ResponseType } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { cardFullName } from '../card-utils'
import { getGeneralName } from '../generals'
import { pendingCtx } from '../pending-context'
import { registerSkillHandler, registerSkillResponse, type SkillHandler } from '../skill-registry'
import { hasSkill, indexOfGeneral, isWithinDistanceOne } from './base'

export interface YanfurenDeps {
    /** 以装备牌当【酒】结算（等价酒池的入口），由 index.ts 注入 */
    useCardAsWine: (state: GameState, general: GeneralInstance, card: Card) => { error: string } | void
    /** 开始一段【兵临城下】：展示牌堆顶四张、逐张使用其中的【杀】 */
    resumeBinglin: (state: GameState, caster: GeneralInstance, targetIdx: number, revealed: Card[]) => void
    /** 这张【杀】对该目标已结算完毕（用于计数归零） */
    noteSlashTargetResolved: (state: GameState, card: Card | undefined) => void
}

let deps: YanfurenDeps

export function initYanfurenSkills(d: YanfurenDeps): void {
    deps = d
}

const isHeart = (card: Card): boolean => card.suit === CardSuit.HEART

// ═════════════════════════════════════════════════════════════
// 保城
// ═════════════════════════════════════════════════════════════

/**
 * 保城①：唯一目标被【杀】指定后，距离 1 以内的严夫人可把它改成【兵临城下】。
 * 询问用 unshift 顶到出【闪】之前——先决定这张【杀】还算不算【杀】。
 */
export function maybeYanfurenBaocheng(
    state: GameState,
    attacker: GeneralInstance,
    target: GeneralInstance,
    card: Card,
    attackerIdx: number,
): boolean {
    if (!target.alive || target === attacker) return false
    // 「与你距离1以内的角色」包含自己：严夫人自己被【杀】指定、或她自己的【杀】打身边的人都算
    const owner = state.generals.find(g => g.alive
        && hasSkill(g, 'yanfuren_baocheng')
        && g.baochengTurn !== state.turnSerial
        && isWithinDistanceOne(state, g, target))
    if (!owner) return false
    if (state.deck.length === 0) return false
    owner.baochengTurn = state.turnSerial
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, owner),
        context: {
            skillId: 'yanfuren_baocheng',
            skillName: '保城',
            description: `将针对【${getGeneralName(target)}】的${cardFullName(card)}改为【兵临城下】`,
            yanfuren_baocheng_targetIndex: indexOfGeneral(state, target),
            yanfuren_baocheng_casterIndex: attackerIdx,
            attackCard: card,
        },
    })
    addLog(state, `【${getGeneralName(owner)}】可发动【保城】（【${getGeneralName(target)}】成为【杀】的唯一目标）`)
    return true
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'yanfuren_baocheng', (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') === 'decline') return
    const targetIdx = ctx.yanfuren_baocheng_targetIndex as number | undefined
    const casterIdx = ctx.yanfuren_baocheng_casterIndex as number | undefined
    const card = ctx.attackCard as Card | undefined
    if (targetIdx === undefined || casterIdx === undefined) return
    const target = state.generals[targetIdx]
    const caster = state.generals[casterIdx]
    if (!target?.alive || !caster?.alive) return
    // 这张【杀】被整个替换掉：撤掉目标的出【闪】询问，并让【杀】的结算计数归零
    state.pendingResponseQueue = state.pendingResponseQueue.filter(p =>
        !(p.type === ResponseType.DODGE && p.targetGeneralIndex === targetIdx
            && (!card || pendingCtx(p).attackCard?.id === card.id)))
    addLog(state, `【${getGeneralName(general)}】【保城】将${card ? cardFullName(card) : '此【杀】'}改为【兵临城下】`)
    if (card) deps.noteSlashTargetResolved(state, card)
    // 【兵临城下】的使用者仍是原来的出杀者
    const revealed = state.deck.splice(0, Math.min(4, state.deck.length))
    if (revealed.length === 0) {
        addLog(state, `【${getGeneralName(caster)}】【兵临城下】牌堆为空，无事发生`)
        return
    }
    addLog(state, `【${getGeneralName(caster)}】【兵临城下】展示牌堆顶${revealed.length}张牌：${revealed.map(cardFullName).join('、')}`)
    baochengHeartAsk(state, general, targetIdx, caster, revealed)
})

/**
 * 保城②：亮出的牌里有♥时，严夫人可令目标获得这些♥，然后追加亮出两倍数量的牌（可重复）。
 * 没有♥（或严夫人放弃）就交给 index.ts 继续逐张使用其中的【杀】。
 */
function baochengHeartAsk(
    state: GameState,
    owner: GeneralInstance,
    targetIdx: number,
    caster: GeneralInstance,
    revealed: Card[],
): void {
    const hearts = revealed.filter(isHeart)
    if (hearts.length === 0 || !owner.alive) {
        deps.resumeBinglin(state, caster, targetIdx, revealed)
        return
    }
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, owner),
        context: {
            skillId: 'yanfuren_baocheng_gain',
            skillName: '保城',
            description: `令【${getGeneralName(state.generals[targetIdx])}】获得亮出的${hearts.length}张♥牌，然后追加亮出${hearts.length * 2}张牌`,
            yanfuren_baocheng_targetIndex: targetIdx,
            yanfuren_baocheng_casterIndex: indexOfGeneral(state, caster),
            yanfuren_baocheng_cards: revealed,
        },
    })
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'yanfuren_baocheng_gain', (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const targetIdx = ctx.yanfuren_baocheng_targetIndex as number | undefined
    const casterIdx = ctx.yanfuren_baocheng_casterIndex as number | undefined
    const revealed = ((ctx.yanfuren_baocheng_cards as unknown[] | undefined) ?? []) as Card[]
    if (targetIdx === undefined || casterIdx === undefined) return
    const target = state.generals[targetIdx]
    const caster = state.generals[casterIdx]
    if (!target?.alive || !caster?.alive) return
    if (String(data.action ?? '') === 'decline') {
        deps.resumeBinglin(state, caster, targetIdx, revealed)
        return
    }
    const hearts = revealed.filter(isHeart)
    if (hearts.length === 0) {
        deps.resumeBinglin(state, caster, targetIdx, revealed)
        return
    }
    const rest = revealed.filter(c => !isHeart(c))
    target.hand.push(...hearts)
    addLog(state, `【${getGeneralName(general)}】【保城】令【${getGeneralName(target)}】获得${hearts.map(cardFullName).join('、')}`)
    const extra = state.deck.splice(0, Math.min(hearts.length * 2, state.deck.length))
    if (extra.length > 0) {
        addLog(state, `【保城】追加展示牌堆顶${extra.length}张牌：${extra.map(cardFullName).join('、')}`)
    }
    baochengHeartAsk(state, general, targetIdx, caster, [...rest, ...extra])
})

// ═════════════════════════════════════════════════════════════
// 长醉
// ═════════════════════════════════════════════════════════════

/**
 * 长醉①：本回合喝过的【酒】对该回合内所有【杀】都生效。
 * consumeWineBonus 见到这个返回 true 就不清 wineDrunk（原来只绑定紧接的那一张【杀】）。
 */
export function isChangzuiWinePersist(general: GeneralInstance): boolean {
    return hasSkill(general, 'yanfuren_changzui')
}

/** 长醉②：把一张装备牌当【酒】使用 */
const runChangzui: SkillHandler = (state, general, data) => {
    if (!hasSkill(general, 'yanfuren_changzui')) return { error: '你没有此技能' }
    const id = (data.cardIds ?? [])[0]
    const card = id
        ? general.hand.find(c => c.id === id)
        : general.hand.find(c => c.category === CardCategory.EQUIPMENT)
    if (!card) return { error: '需要一张装备牌' }
    if (card.category !== CardCategory.EQUIPMENT) return { error: '【长醉】只能将装备牌当【酒】使用' }
    addLog(state, `【${getGeneralName(general)}】【长醉】将${cardFullName(card)}当【酒】使用`)
    return deps.useCardAsWine(state, general, card)
}

registerSkillHandler('yanfuren_changzui', runChangzui)
