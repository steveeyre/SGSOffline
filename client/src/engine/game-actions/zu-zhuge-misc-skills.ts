/**
 * 乱斗池：族诸葛诞 / 族诸葛瞻 / 族诸葛果 / 卫瓘 / 谋诸葛瑾 / 黄祖。
 *
 * 族诸葛诞（4 体力 · 魏 · 男）
 *   矫节：当你使用牌后，你可以获得其他目标角色各一张牌。每有一张获得牌与本回合被使用的首张牌
 *         类型不同，你便失去1点体力或变更势力至吴。
 *   抚驭：每回合限一次，当你造成或受到伤害后，你可以交给一名角色一张牌，获得其X张牌
 *         （X为你已损失体力值）。若你与其获得牌类型均相同，你回复1点体力或令其摸一张牌。
 *   纷势：每回合限一次，若有同族角色手牌数等于势力数，你的锦囊牌可额外结算一次（共用 id zhuge_zu_fenshi）。
 * 族诸葛瞻（4 体力 · 魏 · 男）
 *   承望：转换技，每轮你首次使用一个花色的牌后，若体力值大于等于0，可对自己造成一点伤害，
 *         阳：然后从弃牌堆中获得X张花色不同的牌；阴：然后重铸至多X张与此牌花色相同的牌
 *         （X为你已损失体力值+2）。若你因此手牌数变为全场最多或最少，可令一名角色回复一点体力。
 *   纷势：同上。
 * 族诸葛果（3 体力 · 魏 · 女）
 *   扶摇：转换技，出牌阶段，你可以将手牌中展示过和未展示过的牌：阳：展示至两者数量相同；
 *         阴：弃置至两者数量相同。然后视为使用一张本阶段未以此法使用过的单目标普通锦囊牌，并重铸一张牌。
 *   纷势：同上。
 * 卫瓘（3 体力 · 魏 · 男）
 *   忠允：锁定技，每回合每项限一次，当你的体力值/手牌数变化后（失去体力除外），若你的体力值等于手牌数，
 *         你执行对应效果：回复1点体力或对你攻击范围内的一名角色造成1点伤害 / 摸一张牌或弃置一名其他角色的一张牌。
 *   神品：当一名角色的判定牌生效前，你可以打出一张与判定牌颜色不同的牌代替之。
 * 谋诸葛瑾（3 体力 · 吴 · 男）
 *   厚德：当你于其他角色出牌阶段内第一次成为红色【杀】/黑色普通锦囊牌的目标后，
 *         你可以弃置你/其的一张牌，令此牌对你无效。
 *   讨州：出牌阶段，你可以选择一名有手牌的其他角色并选择一个不大于3的正整数（其他角色不可见），
 *         令其交给你任意张手牌（至多三张），此技能失效直到接下来选择数字轮游戏开始。
 *         若其给出的牌数不小于你选择的数字，则你与其各摸一张牌，
 *         否则其下X次受到的伤害+1（若X不小于2，其获得技能“自矜”，X为你选择的数字减去其给出的牌数）。
 *   ☆自矜：锁定技，当你使用牌后，若此牌未造成过伤害，你弃置一张牌或失去1点体力。
 * 黄祖（4 体力 · 群 · 男）
 *   鸱张：你使用伤害类卡牌无距离限制。当你使用手牌中除闪电外的伤害类卡牌指定目标后，
 *         你可以弃置若干张手牌（至少 1 张），令其他角色不能使用或者打出与你以此法弃置牌颜色相同的牌响应此牌。
 *   断鞅：每回合限一次，当你不因使用失去手牌后，你可以将其中随机一张【杀】置于武将牌上，
 *         并于本阶段结束时使用之（无次数限制）；当你以此法使用【杀】造成伤害后，
 *         你可以重铸受伤角色区域里的至多两张牌，然后你摸四张牌。
 *
 * 口径说明（均写入 CHANGELOG）：
 * - 矫节：逐名有牌的其他角色发动并各获得其一张牌；「失去1点体力或变更势力至吴」逐张询问二选一；
 *   文本无「每回合限一次」，每次使用牌后均询问是否发动（首张牌类型按使用者本回合第一张牌计）。
 * - 抚驭：交给哪张牌、选谁、获得哪 X 张牌均由族诸葛诞本人手选（SKILL_CHOOSE_TARGET / SKILL_PICK_CARD），
 *   「回复1点体力或令其摸一张牌」也由本人选择。
 * - 承望：每轮每种花色首次使用即触发；阴/阳取牌改为随机取，重铸改为人工选牌窗口；转换态在每次触发后切换。
 * - 扶摇：按牌 id 记录「展示过/未展示过」，阳展示至两者数量相同，阴弃置至两者数量相同；
 *   可视为使用的单目标普通锦囊限定为【过河拆桥】【顺手牵羊】【无中生有】【决斗】【火攻】，本阶段每个牌名一次。
 * - 忠允：体力变化项——回复1点体力或对攻击范围内一名角色造成1点伤害；手牌变化项——弹出
 *   「摸一张牌/弃置一名其他角色一张牌」二选一人工窗口，弃牌走人工选目标与区域选牌（SKILL_CHOOSE_TARGET / SKILL_AREA_PICK）。
 *   「失去体力除外」由 `loseHp` 写入的 `loseHpSeq` 区分：仅因失去体力造成的体力变化不触发体力变化项。
 * - 神品：走 JUDGE_INTERVENE 通道，只可用手牌，且须与当前判定牌颜色不同。
 * - 厚德：走用牌拦截通道；发动时自选弃置自己/使用者一张牌（无牌则弃置使用者一张牌），重放时把厚德持有者移出目标。
 * - 讨州：失效按所选数字轮数记录（`taozhouUntilRound = 当前轮 + 数字`，到点恢复）；
 *   「其下 X 次受到的伤害 +1」由伤害钩子逐次消耗并 +1；X≥2 时授予☆自矜；
 *   ☆自矜在牌结算完成（runCardUsedHooks）后按 `card.didDamage` 判定是否造成过伤害。
 * - 鸱张：使用手牌中伤害类牌指定目标后询问是否发动，发动后由黄祖本人选若干张（至少 1 张）其他手牌弃置并记录颜色；
 *   放弃则不弃牌；弃置牌的颜色封锁接入响应过滤（chizhangBlocks）。
 * - 断鞅：在「不因使用失去手牌」的弃置/打出路径记录【杀】；本阶段结束时交由黄祖本人选目标
 *   （SKILL_CHOOSE_TARGET|huangzu_shi_duanyang_target，AI 选敌人），只有此【杀】实际造成伤害后才询问重铸
 *   受伤角色区域（手牌/装备/判定区）里的至多两张牌，选完摸四张。
 */
import {
    BasicCardName, Card, CardCategory, CardSuit, GameState, GeneralInstance, ResponseType, TrickCardName, TrickType,
    TurnPhase,
} from 'sgsoffline-shared'
import { addLog, getAttackRange, isSlashLikeCard } from '../game-state'
import { cardFullName, cardNameOf, suitSymbol } from '../card-utils'
import { getGeneralName } from '../generals'
import { borrowSwordPairOk, cardUseInfoOutsideAction, quoteVirtualUse } from '../legal-actions'
import { pendingCtx } from '../pending-context'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler, type SkillHandler } from '../skill-registry'
import { registerDamageAftershock } from './damage-aftershock'
import { registerCardUsedHook } from './card-used-hooks'
import { registerResponseCardUseHook } from './response-card-use-hooks'
import { notifyRecast } from './recast-hooks'
import { registerCardLostHook, enterDiscardPile } from './card-loss-hooks'
import { registerCardUseInterceptHook } from './card-use-intercept'
import { registerSkillResponse as _rs } from '../skill-registry'
import { askPickCard, takeCardFromArea } from './skill-primitives'
import {
    clanSkillIdOf, clearCentralMark, currentPhaseKey, currentRound, detachCardFromHandOrEquip, discardCardsOf, equipCardsOf, getDiscardPileCards, hasSkill, indexOfGeneral, kingdomOf,
    recoverHp, sameClan, virtualCardRegistry,
} from './base'
import { askChooseTarget, askSkill, dealDamage, drawForGeneral, loseHp, removeCardFromHandOrEquip } from './damage';
import { registerDamageHook } from './damage-hook-registry';
import { drawAfterLoss } from './shangshi-timing'
import { registerGeneralTriggerHook } from './general-trigger-hooks'
import { registerPhaseEndHook } from './phase-end-hooks'

void _rs
void kingdomOf

export interface ZhugeMiscSkillDeps {
    dispatchCardUse: typeof import('./card-play').dispatchCardUse
    resumeCardUse: (state: GameState, playerId: string, data: unknown) => unknown
}

let deps: ZhugeMiscSkillDeps

export function initZhugeMiscSkills(d: ZhugeMiscSkillDeps): void {
    deps = d
}

function makeVirtualTrick(state: GameState, owner: GeneralInstance, key: string, name: string): Card {
    const idx = indexOfGeneral(state, owner)
    const id = `${key}_${state.turnSerial ?? 0}_${state.log?.length ?? 0}_${idx}_${name}`
    const vc: Card = {
        id, suit: CardSuit.NONE, value: 1, category: CardCategory.TRICK,
        name: name as TrickCardName, trickType: TrickType.INSTANT, virtual: true,
    } as Card
    virtualCardRegistry.set(id, vc)
    return vc
}

// ═════════════════════════════════════════════════════════════
// 族诸葛诞 · 矫节 / 抚驭
// ═════════════════════════════════════════════════════════════

const JIAOJIE = 'zhugedan_zu_jiaojie'
const FUYU = 'zhugedan_zu_fuyu'

function takeOneCardTo(state: GameState, from: GeneralInstance, to: GeneralInstance): Card | undefined {
    const handPick = [...from.hand].sort((a, b) => a.value - b.value)[0]
    if (handPick) {
        const detached = detachCardFromHandOrEquip(state, from, handPick.id)
        if (!('error' in detached)) {
            to.hand.push(detached)
            return detached
        }
    }
    const eq = [...equipCardsOf(from)].sort((a, b) => a.value - b.value)[0]
    if (eq) {
        const detached = detachCardFromHandOrEquip(state, from, eq.id)
        if (!('error' in detached)) {
            to.hand.push(detached)
            return detached
        }
    }
    return undefined
}

function handleJiaojieUsed(state: GameState, user: GeneralInstance, card: Card, immediate: boolean): void {
    if (!user.alive || !hasSkill(user, JIAOJIE)) return
    // 魏势力技：仅当前势力为魏时可发动
    if (kingdomOf(user) !== 'wei') return
    if (user.jiaojieFirstTypeTurn !== state.turnSerial) {
        user.jiaojieFirstTypeTurn = state.turnSerial
        user.jiaojieFirstType = String(card.category)
    }
    // 文本没有「每回合限一次」：每次使用牌后都可询问是否发动（含回合外使用闪/桃/无懈等响应牌）
    const hasTarget = state.generals.some(o => o !== user && o.alive
        && (o.hand.length > 0 || equipCardsOf(o).length > 0))
    if (!hasTarget) return
    const pending = {
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, user),
        context: {
            skillId: JIAOJIE,
            skillName: '矫节',
            description: '你可以获得其他角色各一张牌；每有一张获得牌与本回合被使用的首张牌类型不同，你便失去1点体力或变更势力至吴',
            options: [
                { action: 'jiaojie', label: '发动【矫节】' },
                { action: 'decline', label: '不发动' },
            ],
            zhugedan_zu_jiaojie_firstType: user.jiaojieFirstType ?? String(card.category),
        },
    }
    if (immediate) state.pendingResponseQueue.unshift(pending)
    else state.pendingResponseQueue.push(pending)
    addLog(state, `【${getGeneralName(user)}】可发动【矫节】`)
}

registerCardUsedHook((state, user, card) => handleJiaojieUsed(state, user, card, false))
registerResponseCardUseHook((state, user, card) => handleJiaojieUsed(state, user, card, true))

/** 矫节：每有一张获得牌与本回合首张牌类型不同，失去1点体力或变更势力至吴（逐张二选一） */
function askJiaojieMismatch(state: GameState, general: GeneralInstance, remaining: number): void {
    if (!general.alive || remaining <= 0) return
    // 已不是魏势力（矫节是魏势力技）：剩余的差异牌不再结算，避免转吴后还被强制掉血
    if (kingdomOf(general) !== 'wei') return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'zhugedan_zu_jiaojie_choice',
            skillName: '矫节',
            description: `有${remaining}张获得牌与本回合首张牌类型不同：失去1点体力或变更势力至吴`,
            options: [
                { action: 'loseHp', label: '失去1点体力' },
                { action: 'toWu', label: '变更势力至吴' },
            ],
            zhugedan_zu_jiaojie_remaining: remaining,
        },
    })
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, JIAOJIE, ((state, general, pending, data) => {
    const action = String(data.action ?? 'decline')
    state.pendingResponseQueue.shift()
    if (action !== 'jiaojie') return
    if (!general.alive || kingdomOf(general) !== 'wei') return
    const firstType = String(pendingCtx(pending).zhugedan_zu_jiaojie_firstType ?? general.jiaojieFirstType ?? '')
    let mismatches = 0
    for (const other of state.generals) {
        if (!general.alive) break
        if (other === general || !other.alive) continue
        if (other.hand.length === 0 && equipCardsOf(other).length === 0) continue
        const gained = takeOneCardTo(state, other, general)
        if (!gained) continue
        addLog(state, `【${getGeneralName(general)}】【矫节】获得【${getGeneralName(other)}】一张牌`)
        if (String(gained.category) !== firstType) mismatches += 1
    }
    askJiaojieMismatch(state, general, mismatches)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhugedan_zu_jiaojie_choice', ((state, general, pending, data) => {
    const action = String(data.action ?? 'loseHp')
    const remaining = Number(pendingCtx(pending).zhugedan_zu_jiaojie_remaining ?? 0)
    state.pendingResponseQueue.shift()
    if (!general.alive || remaining <= 0) return
    if (action === 'toWu' && kingdomOf(general) === 'wei') {
        general.kingdomOverride = 'wu'
        addLog(state, `【${getGeneralName(general)}】【矫节】获得牌类型与首张牌不同，变更势力至吴`)
        // 变更势力后【矫节】不再是魏势力技，剩余差异牌不再逐张扣血
        return
    }
    loseHp(state, general, 1)
    addLog(state, `【${getGeneralName(general)}】【矫节】获得牌类型与首张牌不同，失去1点体力`)
    askJiaojieMismatch(state, general, remaining - 1)
}) as ResponseHandler)

function finishFuyuEffect(
    state: GameState,
    owner: GeneralInstance,
    target: GeneralInstance,
    given: Card | undefined,
    got: Card[],
): void {
    // 至少获得一张牌才能比较类别；获得 0 张时 not every() 空集为真
    if (!given || got.length === 0 || !got.every(c => c.category === given.category)) return
    if (!owner.alive) return
    const apply = (action: 'recover' | 'draw') => {
        if (action === 'recover') {
            if (!owner.alive || owner.hp >= owner.maxHp) return
            recoverHp(state, owner, 1)
            addLog(state, `【${getGeneralName(owner)}】【抚驭】类型均相同，回复1点体力`)
        } else {
            if (!target.alive) return
            const drawn = drawForGeneral(state, target, 1)
            target.hand.push(...drawn)
            addLog(state, `【${getGeneralName(owner)}】【抚驭】类型均相同，令【${getGeneralName(target)}】摸${drawn.length}张牌`)
        }
    }
    const canRecover = owner.hp < owner.maxHp
    const canDraw = target.alive
    if (!canRecover && !canDraw) return
    if (canRecover && canDraw) {
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: indexOfGeneral(state, owner),
            context: {
                skillId: 'zhugedan_zu_fuyu_choice',
                skillName: '抚驭',
                description: '你与其获得的牌类型均相同：回复1点体力或令其摸一张牌',
                options: [
                    { action: 'recover', label: '回复1点体力' },
                    { action: 'draw', label: `令【${getGeneralName(target)}】摸一张牌` },
                ],
                zhugedan_zu_fuyu_targetIndex: indexOfGeneral(state, target),
            },
        })
        return
    }
    apply(canRecover ? 'recover' : 'draw')
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhugedan_zu_fuyu_choice', ((state, general, pending, data) => {
    const action = String(data.action ?? '')
    if (action !== 'recover' && action !== 'draw') return { error: '请选择回复体力或令其摸牌' }
    const target = state.generals[Number(pendingCtx(pending).zhugedan_zu_fuyu_targetIndex ?? -1)]
    state.pendingResponseQueue.shift()
    if (action === 'recover') {
        if (!general.alive || general.hp >= general.maxHp) return
        recoverHp(state, general, 1)
        addLog(state, `【${getGeneralName(general)}】【抚驭】类型均相同，回复1点体力`)
        return
    }
    if (!target?.alive) return
    const drawn = drawForGeneral(state, target, 1)
    target.hand.push(...drawn)
    addLog(state, `【${getGeneralName(general)}】【抚驭】类型均相同，令【${getGeneralName(target)}】摸${drawn.length}张牌`)
}) as ResponseHandler)

registerDamageAftershock('afterDamageAliveAsk', 48, ({ state, attacker, target, amount }) => {
    if (amount <= 0) return
    const fuyuOk = (g: GeneralInstance | null | undefined): g is GeneralInstance =>
        !!g && g.alive && hasSkill(g, FUYU) && kingdomOf(g) === 'wu'
    const owner = fuyuOk(attacker) ? attacker : (fuyuOk(target) ? target : undefined)
    if (!owner) return
    if (owner.fuyuTurn === state.turnSerial) return
    if (owner.hand.length === 0 && equipCardsOf(owner).length === 0) return
    const candidates = state.generals.map((g, i) => (g.alive ? i : -1)).filter(i => i >= 0)
    if (candidates.length === 0) return
    // 受到伤害后的询问要立即结算，不能排在群伤余下目标之后
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, owner),
        context: {
            skillId: 'zhugedan_zu_fuyu',
            skillName: '抚驭',
            description: '你可以交给一名角色一张牌，获得其X张牌（X为你已损失体力值）',
            options: [
                { action: 'fuyu', label: '发动【抚驭】' },
                { action: 'decline', label: '不发动' },
            ],
            zhugedan_zu_fuyu_candidates: candidates,
        },
    })
    addLog(state, `【${getGeneralName(owner)}】可发动【抚驭】`)
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhugedan_zu_fuyu', ((state, general, pending, data) => {
    const action = String(data.action ?? 'decline')
    state.pendingResponseQueue.shift()
    if (action !== 'fuyu') return
    // 可选技能：只有确认发动才消耗本回合次数，放弃后仍可再次询问
    general.fuyuTurn = state.turnSerial
    const candidates = pendingCtx(pending).zhugedan_zu_fuyu_candidates ?? []
    if (candidates.length === 0 || !general.alive) return
    // 伤害后触发的抚驭整条询问链都要排在队首，不能被群伤余下目标插队
    askChooseTarget(state, general, 'zhugedan_zu_fuyu_target', '抚驭', '选择交给其一张牌的角色', candidates, {}, true)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'zhugedan_zu_fuyu_target', ((state, general, pending, data) => {
    const idx = data.targetIndex as number | undefined
    const ctx = pendingCtx(pending)
    const candidates = ctx.candidateIndices ?? []
    if (idx === undefined || !candidates.includes(idx)) return { error: '请选择一名角色' }
    const target = state.generals[idx]
    if (!target?.alive) return { error: '目标无效' }
    const own = [...general.hand, ...equipCardsOf(general)]
    if (own.length === 0) return { error: '你没有牌可以交给其' }
    state.pendingResponseQueue.shift()
    askPickCard(state, general, 'zhugedan_zu_fuyu_give', '抚驭',
        `选择交给【${getGeneralName(target)}】的一张牌`, {
            count: 1,
            mode: 'give',
            immediate: true,
            candidateCardIds: own.map(c => c.id),
            extra: {
                allowEquip: true,
                minCount: 1,
                mandatory: true,
                zhugedan_zu_fuyu_targetIndex: idx,
            },
        })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'zhugedan_zu_fuyu_give', ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const target = state.generals[Number(ctx.zhugedan_zu_fuyu_targetIndex ?? -1)]
    if (!target?.alive) {
        state.pendingResponseQueue.shift()
        return
    }
    const raw = (data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : [])
    const ids = [...new Set(raw)]
    if (ids.length !== 1) return { error: '请选择一张牌交给其' }
    const own = new Set([...general.hand, ...equipCardsOf(general)].map(c => c.id))
    if (!own.has(ids[0])) return { error: '只能交出自己的牌' }
    state.pendingResponseQueue.shift()
    const detached = detachCardFromHandOrEquip(state, general, ids[0])
    if ('error' in detached) return detached
    target.hand.push(detached)
    addLog(state, `【${getGeneralName(general)}】【抚驭】交给【${getGeneralName(target)}】${cardFullName(detached)}`)
    const x = Math.max(0, general.maxHp - general.hp)
    const pool = [...target.hand, ...equipCardsOf(target)]
    const need = Math.min(x, pool.length)
    if (need > 0) {
        askPickCard(state, general, 'zhugedan_zu_fuyu_gain', '抚驭',
            `选择获得【${getGeneralName(target)}】的${need}张牌`, {
                count: need,
                mode: 'gain',
                immediate: true,
                candidateCardIds: pool.map(c => c.id),
                extra: {
                    allowEquip: true,
                    minCount: need,
                    mandatory: true,
                    zhugedan_zu_fuyu_targetIndex: indexOfGeneral(state, target),
                    zhugedan_zu_fuyu_givenId: detached.id,
                },
            })
        return
    }
    finishFuyuEffect(state, general, target, detached, [])
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'zhugedan_zu_fuyu_gain', ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const target = state.generals[Number(ctx.zhugedan_zu_fuyu_targetIndex ?? -1)]
    if (!target?.alive) {
        state.pendingResponseQueue.shift()
        return
    }
    const ownIds = new Set([...target.hand, ...equipCardsOf(target)].map(c => c.id))
    const raw = (data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : [])
    const ids = [...new Set(raw)]
    const x = Math.max(0, general.maxHp - general.hp)
    const need = Math.min(x, ownIds.size)
    if (ids.length !== need) return { error: `请选择获得${need}张牌` }
    if (!ids.every(id => ownIds.has(id))) return { error: '只能选择该角色区域里的牌' }
    state.pendingResponseQueue.shift()
    const givenId = String(ctx.zhugedan_zu_fuyu_givenId ?? '')
    const given = [...target.hand, ...equipCardsOf(target)].find(c => c.id === givenId)
    const got: Card[] = []
    for (const id of ids) {
        const detached = detachCardFromHandOrEquip(state, target, id)
        if ('error' in detached) continue
        general.hand.push(detached)
        got.push(detached)
    }
    addLog(state, `【${getGeneralName(general)}】【抚驭】获得【${getGeneralName(target)}】${got.length}张牌`)
    finishFuyuEffect(state, general, target, given, got)
}) as ResponseHandler)

// ═════════════════════════════════════════════════════════════
// 族诸葛瞻 · 承望
// ═════════════════════════════════════════════════════════════

const CHENGWANG = 'zhugezhan_zu_chengwang'
const CHENGWANG_ACTIVATE = 'zhugezhan_zu_chengwang_activate'
const CHENGWANG_YANG_PICK = 'zhugezhan_zu_chengwang_yang_pick'
const CHENGWANG_YIN_PICK = 'zhugezhan_zu_chengwang_yin_pick'
const CHENGWANG_HEAL = 'zhugezhan_zu_chengwang_heal'

function recastCardsDirect(
    state: GameState,
    general: GeneralInstance,
    cards: Card[],
    opts: { log?: string; after?: (drawn: Card[]) => void } = {},
): number {
    const picked: Card[] = []
    for (const card of cards) {
        const i = general.hand.findIndex(c => c.id === card.id)
        if (i < 0) continue
        const [removed] = general.hand.splice(i, 1)
        enterDiscardPile(state, removed)
        picked.push(removed)
    }
    for (const card of picked) notifyRecast(state, general, card)
    if (picked.length === 0) {
        opts.after?.([])
        return 0
    }
    const log = opts.log ?? ''
    // 重铸先失去手牌再摸等量：失去后先给伤逝询问，摸牌排在伤逝之后
    const after = opts.after
        ? (_s: GameState, _g: GeneralInstance, drawn: Card[]) => opts.after!(drawn)
        : undefined
    if (drawAfterLoss(state, general, picked.length, { mode: 'general', log, after })) return picked.length
    const drawn = drawForGeneral(state, general, picked.length)
    general.hand.push(...drawn)
    if (log) addLog(state, log.replace(/\{n\}/g, String(drawn.length)))
    opts.after?.(drawn)
    return picked.length
}

function finishChengwangHeal(state: GameState, user: GeneralInstance): void {
    if (!user.alive) return
    const alive = state.generals.filter(g => g.alive)
    if (alive.length === 0) return
    const counts = alive.map(g => g.hand.length)
    const maxH = Math.max(...counts)
    const minH = Math.min(...counts)
    if (user.hand.length !== maxH && user.hand.length !== minH) return
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && g.hp < g.maxHp)
        .map(({ i }) => i)
    if (candidates.length === 0) return
    askChooseTarget(state, user, CHENGWANG_HEAL, '承望',
        '你的手牌数为全场最多或最少，可令一名角色回复1点体力', candidates, {}, true)
}

function handleChengwangUsed(state: GameState, user: GeneralInstance, card: Card, immediate: boolean): void {
    if (!user.alive || !hasSkill(user, CHENGWANG)) return
    if (card.suit === CardSuit.NONE) return
    // 文本：「每轮你首次使用一个花色的牌后」——按轮（roundSerial）而非按回合重置
    const round = currentRound(state)
    if (user.chengwangRound !== round) {
        user.chengwangRound = round
        user.chengwangSuitsRound = []
    }
    const suits = user.chengwangSuitsRound ?? []
    if (suits.includes(card.suit)) return
    // 无论是否发动，本轮这个花色的首次用牌时机已经过去，避免同花色后续重复询问
    user.chengwangSuitsRound = [...suits, card.suit]
    if (user.hp < 0) return
    const pending = {
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, user),
        context: {
            skillId: CHENGWANG,
            skillName: '承望',
            description: `${user.chengwangYang === false ? '（阴）重铸同花色牌' : '（阳）从弃牌堆获得花色不同的牌'}：是否对自己造成1点伤害？`,
            options: [
                { action: 'activate', label: '对自己造成1点伤害并发动' },
                { action: 'decline', label: '不发动' },
            ],
            zhugezhan_zu_chengwang_suit: card.suit,
        },
    }
    if (immediate) state.pendingResponseQueue.unshift(pending)
    else state.pendingResponseQueue.push(pending)
    addLog(state, `【${getGeneralName(user)}】可发动【承望】${user.chengwangYang === false ? '（阴）' : '（阳）'}`)
}

registerCardUsedHook((state, user, card) => handleChengwangUsed(state, user, card, false))
registerResponseCardUseHook((state, user, card) => handleChengwangUsed(state, user, card, true))

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, CHENGWANG, ((state, general, pending, data) => {
    const action = String(data.action ?? 'decline')
    const suit = String(pendingCtx(pending).zhugezhan_zu_chengwang_suit ?? '')
    state.pendingResponseQueue.shift()
    if (action !== 'activate' && action !== 'confirm') return
    if (!general.alive || general.hp < 0) return
    addLog(state, `【${getGeneralName(general)}】【承望】${general.chengwangYang === false ? '（阴）' : '（阳）'}对自己造成1点伤害`)
    dealDamage(state, null, general, 1)
    if (!general.alive) return
    const x = Math.max(0, general.maxHp - general.hp + 2)
    if (general.chengwangYang !== false) {
        const all = getDiscardPileCards(state).filter(c => c.suit !== CardSuit.NONE)
        const suits = new Set<string>(all.map(c => c.suit))
        const need = Math.min(x, suits.size)
        if (need <= 0) {
            addLog(state, `【${getGeneralName(general)}】【承望】弃牌堆没有可获得的牌`)
            general.chengwangYang = false
            finishChengwangHeal(state, general)
            return
        }
        // 阳：从弃牌堆中获得至多 X 张花色不同的牌；由本人选择具体牌
        askPickCard(state, general, CHENGWANG_YANG_PICK, '承望',
            `从弃牌堆选择${need}张花色不同的牌`, {
                count: need,
                mode: 'gain',
                immediate: true,
                candidateCardIds: all.map(c => c.id),
                extra: {
                    mandatory: true,
                    exactCount: true,
                    minCount: need,
                    zhugezhan_zu_chengwang_need: need,
                },
            })
        return
    }
    // 阴：重铸至多 X 张与此牌花色相同的牌；没有同花色牌时直接结束（不白白触发后续）
    const sameSuit = general.hand.filter(c => c.suit === suit)
    if (sameSuit.length === 0) {
        addLog(state, `【${getGeneralName(general)}】【承望】手牌中没有${suitSymbol(suit as CardSuit)}牌可重铸`)
        general.chengwangYang = true
        finishChengwangHeal(state, general)
        return
    }
    const maxPick = Math.min(x, sameSuit.length)
    askPickCard(state, general, CHENGWANG_YIN_PICK, '承望',
        `选择至多${maxPick}张与此牌同花色的牌重铸`, {
            count: maxPick,
            mode: 'recast',
            immediate: true,
            candidateCardIds: sameSuit.map(c => c.id),
            extra: {
                mandatory: true,
                minCount: 1,
                zhugezhan_zu_chengwang_suit: suit,
            },
        })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, CHENGWANG_YANG_PICK, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const need = Number(ctx.zhugezhan_zu_chengwang_need ?? ctx.count ?? 0)
    const raw = (data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : [])
    const ids = [...new Set(raw)]
    if (ids.length !== need) return { error: `请选择${need}张牌` }
    const cards: Card[] = []
    for (const id of ids) {
        const card = state.discard.find(c => c.id === id)
        if (!card) return { error: '所选牌不在弃牌堆中' }
        cards.push(card)
    }
    if (new Set(cards.map(c => c.suit)).size !== cards.length) {
        return { error: '获得的花色不能重复' }
    }
    state.pendingResponseQueue.shift()
    for (const card of cards) {
        const di = state.discard.findIndex(c => c.id === card.id)
        if (di >= 0) state.discard.splice(di, 1)
        clearCentralMark(card)
        general.hand.push(card)
    }
    addLog(state, `【${getGeneralName(general)}】【承望】从弃牌堆获得${cards.length}张花色不同的牌：${cards.map(cardFullName).join('、')}`)
    general.chengwangYang = false
    finishChengwangHeal(state, general)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, CHENGWANG_YIN_PICK, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const suit = String(ctx.zhugezhan_zu_chengwang_suit ?? '')
    const maxPick = Number(ctx.count ?? 0)
    const raw = (data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : [])
    const ids = [...new Set(raw)]
    if (ids.length === 0) return { error: '请至少选择一张牌重铸' }
    if (ids.length > maxPick) return { error: `至多选择${maxPick}张牌` }
    const picked: Card[] = []
    for (const id of ids) {
        const card = general.hand.find(c => c.id === id)
        if (!card) return { error: '选择的牌不在手牌中' }
        if (card.suit !== suit) return { error: '只能重铸与此牌花色相同的牌' }
        picked.push(card)
    }
    state.pendingResponseQueue.shift()
    recastCardsDirect(state, general, picked, {
        log: `【${getGeneralName(general)}】【承望】重铸${picked.length}张${suitSymbol(suit as CardSuit)}牌，摸{n}张牌`,
        after: () => {
            general.chengwangYang = true
            finishChengwangHeal(state, general)
        },
    })
}) as ResponseHandler)

// ═════════════════════════════════════════════════════════════
// 族诸葛果 · 扶摇
// ═════════════════════════════════════════════════════════════

const FUYAO = 'zhugeguo_zu_fuyao'
const ASK_FUYAO = 'zhugeguo_zu_fuyao'
const ASK_FUYAO_YANG_PICK = 'zhugeguo_zu_fuyao_yang_pick'
const ASK_FUYAO_YIN_PICK = 'zhugeguo_zu_fuyao_yin_pick'
const ASK_FUYAO_TARGET = 'zhugeguo_zu_fuyao_target'
const ASK_FUYAO_BORROW_TARGET = 'zhugeguo_zu_fuyao_borrow_target'
// 单目标普通锦囊全集（与拾昔 SHIXI_SINGLE_TARGET_TRICKS 同一口径）：
// 群体锦囊（南蛮/万箭/桃园/五谷/以逸待劳）、延时锦囊（乐不思蜀/兵粮寸断/闪电）、
// 无懈可击、可指定多名目标的铁索连环均不在内。
export const FUYAO_TRICKS: TrickCardName[] = [
    TrickCardName.DISMANTLE, TrickCardName.STEAL, TrickCardName.DRAW_TWO,
    TrickCardName.DUEL, TrickCardName.FIRE_ATTACK, TrickCardName.BORROW_SWORD,
]

export function fuyaoShownCardIds(general: GeneralInstance): Set<string> {
    const handIds = new Set(general.hand.map(c => c.id))
    const shown = new Set<string>()
    for (const id of [...(general.fuyaoShownIds ?? []), ...(general.revealedCardIds ?? [])]) {
        if (handIds.has(id)) shown.add(id)
    }
    return shown
}

function ensureFuyaoPhase(state: GameState, general: GeneralInstance): string[] {
    const phase = currentPhaseKey(state)
    if (general.fuyaoPhaseKey !== phase) {
        general.fuyaoPhaseKey = phase
        general.fuyaoUsedTurn = []
    }
    return general.fuyaoUsedTurn ?? []
}

export function fuyaoUsedNamesOf(state: GameState, general: GeneralInstance): string[] {
    const phase = currentPhaseKey(state)
    if (general.fuyaoPhaseKey !== phase) return []
    return general.fuyaoUsedTurn ?? []
}

export function fuyaoAvailableNames(state: GameState, general: GeneralInstance): TrickCardName[] {
    const used = fuyaoUsedNamesOf(state, general)
    return FUYAO_TRICKS.filter((name) => {
        if (used.includes(name)) return false
        const vc = makeVirtualTrick(state, general, 'zhugeguo_fuyao_probe', name)
        const info = name === TrickCardName.BORROW_SWORD
            ? cardUseInfoOutsideAction(state, general, vc)
            : quoteVirtualUse(state, general, vc)
        virtualCardRegistry.delete(vc.id)
        if (!info.usable) return false
        if (name === TrickCardName.DRAW_TWO) return true
        return info.targets.length > 0
    })
}

function recordFuyaoUsed(state: GameState, general: GeneralInstance, name: string): void {
    const used = ensureFuyaoPhase(state, general)
    if (!used.includes(name)) general.fuyaoUsedTurn = [...used, name]
}

function offerFuyaoTricks(state: GameState, general: GeneralInstance): void {
    const names = fuyaoAvailableNames(state, general)
    if (names.length === 0) {
        addLog(state, `【${getGeneralName(general)}】【扶摇】没有可视为使用的单目标普通锦囊牌`)
        return
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: ASK_FUYAO, skillName: '扶摇',
            description: '视为使用一张本阶段未以此法使用过的单目标普通锦囊牌，并重铸一张牌',
            options: names.map(nm => ({ action: `use:${nm}`, label: `视为使用【${cardNameOf(nm)}】` })),
        },
    })
}

function askFuyaoRecast(state: GameState, general: GeneralInstance): void {
    if (!general.alive) return
    if (general.hand.length === 0) return
    askPickCard(state, general, `${ASK_FUYAO_TARGET}_recast`, '扶摇',
        '选择重铸一张手牌', {
            count: 1, mode: 'recast',
            candidateCardIds: general.hand.map(c => c.id),
            extra: { mandatory: true, minCount: 1 },
        })
}

function executeFuyaoVirtual(
    state: GameState,
    general: GeneralInstance,
    vc: Card,
    name: TrickCardName,
    targets: GeneralInstance[],
): void {
    recordFuyaoUsed(state, general, name)
    const targetNames = targets.map(g => `【${getGeneralName(g)}】`).join('、')
    addLog(state, `【${getGeneralName(general)}】【扶摇】视为${targetNames ? `对${targetNames}` : ''}使用【${cardNameOf(name)}】`)
    const outcome = deps.dispatchCardUse(state, general, vc, -1, targets)
    if (outcome && 'error' in outcome) addLog(state, `【扶摇】失败：${outcome.error}`)
    askFuyaoRecast(state, general)
}

const runFuyao: SkillHandler = (state, general) => {
    if (!hasSkill(general, FUYAO)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) {
        return { error: '【扶摇】只能在你的出牌阶段发动' }
    }
    if (general.hand.length === 0) return { error: '【扶摇】：没有手牌' }
    ensureFuyaoPhase(state, general)
    if (fuyaoAvailableNames(state, general).length === 0) {
        return { error: '【扶摇】没有可视为使用的单目标普通锦囊牌' }
    }
    const yang = general.fuyaoYang !== false
    const shownSet = fuyaoShownCardIds(general)
    if (yang) {
        const total = general.hand.length
        const shownCount = general.hand.filter(c => shownSet.has(c.id)).length
        if (total % 2 !== 0) {
            return { error: '【扶摇】（阳）：手牌数为奇数，无法使展示过与未展示过的牌数量相同' }
        }
        const needReveal = total / 2 - shownCount
        if (needReveal <= 0) {
            return { error: '【扶摇】（阳）：展示过的牌已不少于同数，无法再以展示调整' }
        }
        const unshown = general.hand.filter(c => !shownSet.has(c.id))
        if (needReveal > unshown.length) {
            return { error: '【扶摇】（阳）：未展示的牌不足' }
        }
        askPickCard(state, general, ASK_FUYAO_YANG_PICK, '扶摇',
            `阳：选择${needReveal}张未展示过的手牌展示`, {
                count: needReveal,
                mode: 'show',
                immediate: true,
                candidateCardIds: unshown.map(c => c.id),
                extra: {
                    mandatory: true,
                    exactCount: true,
                    minCount: needReveal,
                    zhugeguo_zu_fuyao_needReveal: needReveal,
                },
            })
        return undefined
    }
    askPickCard(state, general, ASK_FUYAO_YIN_PICK, '扶摇',
        '阴：选择任意张手牌弃置，使展示过与未展示过的牌数量相同（至少弃一张）', {
            count: general.hand.length,
            mode: 'discard',
            immediate: true,
            candidateCardIds: general.hand.map(c => c.id),
            extra: { mandatory: true, minCount: 1, zhugeguo_zu_fuyao_yin: true },
        })
    return undefined
}
registerSkillHandler(FUYAO, runFuyao)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, ASK_FUYAO_YANG_PICK, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const need = Number(ctx.zhugeguo_zu_fuyao_needReveal ?? ctx.count ?? 0)
    const raw = (data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : [])
    const ids = [...new Set(raw)]
    if (ids.length !== need) return { error: `请选择${need}张手牌展示` }
    const shownBefore = fuyaoShownCardIds(general)
    for (const id of ids) {
        const card = general.hand.find(c => c.id === id)
        if (!card) return { error: '选择的牌不在手牌中' }
        if (shownBefore.has(id)) return { error: '必须选择未展示过的手牌' }
    }
    state.pendingResponseQueue.shift()
    general.fuyaoShownIds = [...new Set([...(general.fuyaoShownIds ?? []), ...ids])]
    general.revealedCardIds = [...new Set([...(general.revealedCardIds ?? []), ...ids])]
    addLog(state, `【${getGeneralName(general)}】【扶摇】（阳）展示${ids.length}张手牌，使展示过与未展示过的牌数量相同`)
    general.fuyaoYang = false
    offerFuyaoTricks(state, general)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, ASK_FUYAO_YIN_PICK, ((state, general, pending, data) => {
    const raw = (data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : [])
    const ids = [...new Set(raw)]
    if (ids.length === 0) return { error: '请至少选择一张牌弃置' }
    const shown = fuyaoShownCardIds(general)
    const idSet = new Set(ids)
    for (const id of ids) {
        if (!general.hand.some(c => c.id === id)) return { error: '选择的牌不在手牌中' }
    }
    const remain = general.hand.filter(c => !idSet.has(c.id))
    const shownRemain = remain.filter(c => shown.has(c.id)).length
    const unshownRemain = remain.length - shownRemain
    if (shownRemain !== unshownRemain) {
        return { error: '弃置后展示过与未展示过的牌数量必须相同' }
    }
    state.pendingResponseQueue.shift()
    let discarded = 0
    for (const id of ids) {
        const res = removeCardFromHandOrEquip(state, general, id)
        if ('error' in res) continue
        discarded += 1
    }
    const handIds = new Set(general.hand.map(c => c.id))
    general.fuyaoShownIds = (general.fuyaoShownIds ?? []).filter(id => !idSet.has(id) && handIds.has(id))
    addLog(state, `【${getGeneralName(general)}】【扶摇】（阴）弃置${discarded}张手牌，使展示过与未展示过的牌数量相同`)
    general.fuyaoYang = true
    offerFuyaoTricks(state, general)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_FUYAO, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const action = String(data.action ?? '')
    if (!action.startsWith('use:')) return
    const name = action.slice(4) as TrickCardName
    if (!FUYAO_TRICKS.includes(name)) return
    if (fuyaoUsedNamesOf(state, general).includes(name)) return
    const vc = makeVirtualTrick(state, general, 'zhugeguo_fuyao_v', name)
    const info = name === TrickCardName.BORROW_SWORD
        ? cardUseInfoOutsideAction(state, general, vc)
        : quoteVirtualUse(state, general, vc)
    if (!info.usable || (name !== TrickCardName.DRAW_TWO && info.targets.length === 0)) {
        virtualCardRegistry.delete(vc.id)
        addLog(state, `【${getGeneralName(general)}】【扶摇】无法使用【${cardNameOf(name)}】，改选其他牌`)
        askFuyaoRecast(state, general)
        return
    }
    if (name === TrickCardName.DRAW_TWO) {
        executeFuyaoVirtual(state, general, vc, name, [])
        return
    }
    const cands = info.targets
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: ASK_FUYAO_TARGET, skillName: '扶摇',
            description: `为视为使用的【${cardNameOf(name)}】选择目标`,
            candidateIndices: cands,
            zhugeguo_zu_fuyao_cardId: vc.id,
            zhugeguo_zu_fuyao_cardName: name,
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ASK_FUYAO_TARGET, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const candidates = (ctx.candidateIndices as number[] | undefined) ?? []
    const tIdx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    if (tIdx === undefined || !candidates.includes(tIdx)) return { error: '请选择一名合法目标' }
    const vc = virtualCardRegistry.get(String(ctx.zhugeguo_zu_fuyao_cardId ?? ''))
    const name = String(ctx.zhugeguo_zu_fuyao_cardName ?? '') as TrickCardName
    const chosen = state.generals[tIdx]
    if (!chosen?.alive) return { error: '目标已阵亡' }
    state.pendingResponseQueue.shift()
    if (!vc) {
        askFuyaoRecast(state, general)
        return
    }
    if (name === TrickCardName.BORROW_SWORD) {
        const victims = state.generals
            .map((_, i) => i)
            .filter(i => i !== tIdx && borrowSwordPairOk(state, general, vc, tIdx, i))
        if (victims.length === 0) {
            addLog(state, `【${getGeneralName(general)}】【扶摇】没有合法的【借刀杀人】第二目标`)
            askFuyaoRecast(state, general)
            return
        }
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_CHOOSE_TARGET,
            targetGeneralIndex: indexOfGeneral(state, general),
            context: {
                skillId: ASK_FUYAO_BORROW_TARGET, skillName: '扶摇',
                description: `为【借刀杀人】选择被要求对【${getGeneralName(chosen)}】出【杀】的角色`,
                candidateIndices: victims,
                zhugeguo_zu_fuyao_cardId: vc.id,
                zhugeguo_zu_fuyao_cardName: name,
                zhugeguo_zu_fuyao_holderIndex: tIdx,
            },
        })
        return
    }
    executeFuyaoVirtual(state, general, vc, name, [chosen])
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ASK_FUYAO_BORROW_TARGET, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const candidates = (ctx.candidateIndices as number[] | undefined) ?? []
    const vIdx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    if (vIdx === undefined || !candidates.includes(vIdx)) return { error: '请选择一名合法目标' }
    const vc = virtualCardRegistry.get(String(ctx.zhugeguo_zu_fuyao_cardId ?? ''))
    const holder = state.generals[Number(ctx.zhugeguo_zu_fuyao_holderIndex ?? -1)]
    const victim = state.generals[vIdx]
    if (!holder?.alive || !victim?.alive) return { error: '目标已阵亡' }
    state.pendingResponseQueue.shift()
    if (!vc) {
        askFuyaoRecast(state, general)
        return
    }
    executeFuyaoVirtual(state, general, vc, TrickCardName.BORROW_SWORD, [holder, victim])
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, `${ASK_FUYAO_TARGET}_recast`, ((state, general, pending, data) => {
    const ids = [...new Set((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : []))]
    if (ids.length !== 1) return { error: '请选择一张手牌' }
    if (!general.hand.some(c => c.id === ids[0])) return { error: '只能选择自己的手牌' }
    state.pendingResponseQueue.shift()
    const card = general.hand.find(c => c.id === ids[0])
    if (!card) return
    recastCardsDirect(state, general, [card], {
        log: `【${getGeneralName(general)}】【扶摇】重铸${cardFullName(card)}并摸{n}张牌`,
    })
}) as ResponseHandler)

// ═════════════════════════════════════════════════════════════
// 卫瓘 · 忠允（神品见 findJudgeIntervenor / respondJudgeIntervene）
// ═════════════════════════════════════════════════════════════

const ZHONGYUN = 'weiguan_zhongyun'
const ZHONGYUN_HAND_CHOICE = 'weiguan_zhongyun_hand_choice'
const ZHONGYUN_TARGET = 'weiguan_zhongyun_target'
const ZHONGYUN_PICK = 'weiguan_zhongyun_pick'

const zhongyunBaseline = new WeakMap<GeneralInstance, { hp: number; hand: number; loseSeq: number }>()

// 判定区的牌不属于该角色：「弃置其一张牌」只算手牌 + 装备区
function zhongyunAreaCount(g: GeneralInstance): number {
    return g.hand.length
        + Object.values(g.equip ?? {}).filter(Boolean).length
}

function zhongyunOtherTargets(state: GameState, owner: GeneralInstance): number[] {
    return state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== indexOfGeneral(state, owner) && zhongyunAreaCount(g) > 0)
        .map(({ i }) => i)
}

function zhongyunDraw(state: GameState, g: GeneralInstance): void {
    const drawn = drawForGeneral(state, g, 1)
    g.hand.push(...drawn)
    addLog(state, `【${getGeneralName(g)}】【忠允】手牌数变化后体力值等于手牌数，摸${drawn.length}张牌`)
}

export function maybeWeiguanZhongyun(state: GameState): void {
    for (const g of state.generals) {
        const prev = zhongyunBaseline.get(g)
        const cur = { hp: g.hp, hand: g.hand.length, loseSeq: g.loseHpSeq ?? 0 }
        zhongyunBaseline.set(g, cur)
        if (!g.alive || !hasSkill(g, ZHONGYUN) || !prev) continue
        const byLoseHp = cur.loseSeq !== prev.loseSeq
        if (cur.hp === cur.hand) {
            if (cur.hp !== prev.hp && !byLoseHp && g.zhongyunHpTurn !== state.turnSerial) {
                g.zhongyunHpTurn = state.turnSerial
                if (g.hp < g.maxHp) {
                    recoverHp(state, g, 1)
                    addLog(state, `【${getGeneralName(g)}】【忠允】体力变化后体力值等于手牌数，回复1点体力`)
                } else {
                    const aliveForRange = state.generals.filter(x => x.alive)
                    const inRange = aliveForRange.filter(o => o !== g && getAttackRange(g, o, aliveForRange).inRange)
                    const foe = inRange.find(o => o.faction !== g.faction)
                    if (foe) {
                        addLog(state, `【${getGeneralName(g)}】【忠允】体力变化后体力值等于手牌数，对【${getGeneralName(foe)}】造成1点伤害`)
                        dealDamage(state, g, foe, 1)
                    }
                }
            }
            if (cur.hand !== prev.hand && g.zhongyunHandTurn !== state.turnSerial) {
                g.zhongyunHandTurn = state.turnSerial
                const targets = zhongyunOtherTargets(state, g)
                if (targets.length === 0) {
                    zhongyunDraw(state, g)
                } else {
                    askSkill(state, g, ZHONGYUN_HAND_CHOICE, '忠允',
                        '手牌数变化后体力值等于手牌数：选择摸一张牌，或弃置一名其他角色的一张牌',
                        {
                            options: [
                                { action: 'draw', label: '摸一张牌' },
                                { action: 'discard', label: '弃置一名其他角色的一张牌' },
                            ],
                            weiguan_zhongyun_owner: indexOfGeneral(state, g),
                        })
                }
            }
        }
    }
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ZHONGYUN_HAND_CHOICE, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = pendingCtx(pending)
    const owner = state.generals[Number(ctx.weiguan_zhongyun_owner ?? -1)] ?? general
    if (!owner?.alive) return
    const action = String((data as { action?: string }).action ?? 'draw')
    if (action === 'discard') {
        const candidates = zhongyunOtherTargets(state, owner)
        if (candidates.length > 0) {
            askChooseTarget(state, owner, ZHONGYUN_TARGET, '忠允',
                '选择一名其他角色，弃置其一张牌', candidates, {}, false)
            return
        }
    }
    zhongyunDraw(state, owner)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ZHONGYUN_TARGET, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = pendingCtx(pending)
    const owner = state.generals[Number(ctx.weiguan_zhongyun_owner ?? -1)] ?? general
    const rawIdx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    const targetIdx = typeof rawIdx === 'number' ? rawIdx : -1
    const target = state.generals[targetIdx]
    if (!owner?.alive) return
    if (!target?.alive || target === owner || zhongyunAreaCount(target) === 0) {
        zhongyunDraw(state, owner)
        return
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_AREA_PICK,
        targetGeneralIndex: indexOfGeneral(state, owner),
        context: {
            skillId: ZHONGYUN_PICK, skillName: '忠允',
            description: `弃置【${getGeneralName(target)}】手牌或装备区的一张牌`,
            areaPickTargetIndex: targetIdx,
            areaPickAction: 'discard',
            weiguan_zhongyun_owner: indexOfGeneral(state, owner),
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_AREA_PICK, ZHONGYUN_PICK, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = pendingCtx(pending)
    const owner = state.generals[Number(ctx.weiguan_zhongyun_owner ?? -1)] ?? general
    const target = state.generals[Number(ctx.areaPickTargetIndex ?? -1)]
    if (!owner?.alive) return
    if (!target?.alive) return
    const rawId = String((data as { cardId?: string; cardIds?: string[] }).cardId
        ?? (data as { cardIds?: string[] }).cardIds?.[0] ?? '')
    let cardId = rawId
    if (cardId === '__random_hand__') {
        cardId = target.hand.length > 0 ? target.hand[Math.floor(Math.random() * target.hand.length)].id : ''
    }
    let removed: Card | undefined
    const hi = target.hand.findIndex(c => c.id === cardId)
    if (hi >= 0) {
        ;[removed] = target.hand.splice(hi, 1)
        if (removed) enterDiscardPile(state, removed)
    } else if (cardId && Object.values(target.equip).some(c => c?.id === cardId)) {
        // 只允许手牌 / 装备区：判定区的牌不属于该角色
        removed = takeCardFromArea(state, target, cardId, true)
    }
    if (!removed) return { error: '请选择其手牌或装备区的一张牌' }
    addLog(state, `【${getGeneralName(owner)}】【忠允】弃置【${getGeneralName(target)}】的${cardFullName(removed)}`)
}) as ResponseHandler)

// ═════════════════════════════════════════════════════════════
// 谋诸葛瑾 · 厚德 / 讨州 / ☆自矜
// ═════════════════════════════════════════════════════════════

const HOUDE = 'zhugejin_mou_houde'
const TAOZHOU = 'zhugejin_mou_taozhou'
const ZIQING = 'zhugejin_mou_ziqing'
const ASK_HOUDE = 'zhugejin_mou_houde'
const ASK_TAOZHOU_TARGET = 'zhugejin_mou_taozhou_target'
const ASK_TAOZHOU_NUM = 'zhugejin_mou_taozhou_num'
const ASK_TAOZHOU_PICK = 'zhugejin_mou_taozhou_pick'

function isRedCard(card: Card): boolean {
    return card.suit === CardSuit.HEART || card.suit === CardSuit.DIAMOND
}

registerCardUseInterceptHook((state, user, card, _cardIdx, targets, extra) => {
    if (extra?.__zhugejinMouHoudeResume) return false
    const owner = state.generals.find(g => g.alive && hasSkill(g, HOUDE))
    if (!owner || owner === user) return false
    const ownerIdx = indexOfGeneral(state, owner)
    if (!targets.includes(owner)) return false
    if (state.generals[state.activeGeneralIndex] === owner) return false
    const isRedSlash = isSlashLikeCard(card) && isRedCard(card)
    const isBlackTrick = card.category === CardCategory.TRICK && card.trickType === TrickType.INSTANT && !isRedCard(card)
    if (!isRedSlash && !isBlackTrick) return false
    const usedKey = isRedSlash ? 'houdeRedSlashTurn' : 'houdeBlackTrickTurn'
    if (owner[usedKey] === state.turnSerial) return false
    if (owner.hand.length === 0 && Object.values(owner.equip).every(v => !v) && user.hand.length === 0) return false
    owner[usedKey] = state.turnSerial
    const resumeExtra = {
        ...(extra ?? {}),
        __zhugejinMouHoudeResume: true,
        __zhugejinMouHoudeUserIndex: indexOfGeneral(state, user),
        __zhugejinMouHoudeOwnerIndex: ownerIdx,
        __zhugejinMouHoudeCardId: card.id,
        __zhugejinMouHoudeTargetIndices: targets.map(t => state.generals.indexOf(t)),
        __zhugejinMouHoudeCardName: String(card.name),
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: ownerIdx,
        context: {
            skillId: ASK_HOUDE, skillName: '厚德',
            description: `【${getGeneralName(user)}】对你使用${isRedSlash ? '红色【杀】' : '黑色普通锦囊牌'}：可弃置一张牌，令此牌对你无效`,
            options: [
                { action: 'confirm', label: '发动（弃置一张牌，令此牌对你无效）' },
                { action: 'decline', label: '不发动' },
            ],
            zhugejin_mou_houde_userIndex: indexOfGeneral(state, user),
            zhugejin_mou_houde_targets: targets.map(t => state.generals.indexOf(t)),
            zhugejin_mou_houde_cardId: card.id,
            zhugejin_mou_houde_extra: extra ?? {},
        },
    })
    addLog(state, `【${getGeneralName(owner)}】可发动【厚德】`)
    return true
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_HOUDE, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = pendingCtx(pending)
    const user = state.generals[Number(ctx.zhugejin_mou_houde_userIndex ?? -1)]
    const targetIdxs = ctx.zhugejin_mou_houde_targets ?? []
    const cardId = String(ctx.zhugejin_mou_houde_cardId ?? '')
    const extra = ctx.zhugejin_mou_houde_extra ?? {}
    if (!user?.alive) return
    const card = state.discard.find(c => c.id === cardId) ?? findVirtual(state, cardId)
    if (!card) return
    const action = String(data.action ?? '')
    let nextTargets = targetIdxs.map(i => state.generals[i]).filter((g): g is GeneralInstance => !!g?.alive)
    if (action === 'confirm') {
        const pool = [
            ...general.hand.map(c => c.id), ...equipCardsOf(general).map(c => c.id),
            ...user.hand.map(c => c.id), ...equipCardsOf(user).map(c => c.id),
        ]
        if (pool.length > 0) {
            // 弃置自己还是使用者的一张牌、具体弃哪张，都由厚德拥有者自己选
            askPickCard(state, general, `${ASK_HOUDE}_pay`, '厚德',
                '选择弃置你或使用者的一张牌，令此牌对你无效', {
                    count: 1, mode: 'discard',
                    candidateCardIds: pool,
                    extra: {
                        allowEquip: true, mandatory: true,
                        zhugejin_mou_houde_userIndex: ctx.zhugejin_mou_houde_userIndex,
                        zhugejin_mou_houde_targets: targetIdxs,
                        zhugejin_mou_houde_cardId: cardId,
                        zhugejin_mou_houde_extra: extra,
                    },
                })
            return
        }
    }
    resumeHoudeUse(state, user, card, nextTargets, extra)
}) as ResponseHandler)

function resumeHoudeUse(
    state: GameState,
    user: GeneralInstance,
    card: Card,
    nextTargets: GeneralInstance[],
    extra: Record<string, unknown>,
): void {
    const outcome = deps.dispatchCardUse(state, user, card, -1, nextTargets, {
        ...extra,
        __zhugejinMouHoudeResume: true,
    })
    if (outcome && 'error' in outcome) addLog(state, `【厚德】重放失败：${outcome.error}`)
}

registerSkillResponse(ResponseType.SKILL_PICK_CARD, `${ASK_HOUDE}_pay`, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const user = state.generals[Number(ctx.zhugejin_mou_houde_userIndex ?? -1)]
    const targetIdxs = ctx.zhugejin_mou_houde_targets ?? []
    const cardId = String(ctx.zhugejin_mou_houde_cardId ?? '')
    const extra = ctx.zhugejin_mou_houde_extra ?? {}
    const ids = [...new Set((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : []))]
    if (ids.length === 0) return { error: '请选择一张牌' }
    if (!user?.alive) { state.pendingResponseQueue.shift(); return }
    const card = state.discard.find(c => c.id === cardId) ?? findVirtual(state, cardId)
    if (!card) { state.pendingResponseQueue.shift(); return }
    const pick = ids[0]
    const ownerPool = new Set([...general.hand, ...equipCardsOf(general)].map(c => c.id))
    const userPool = new Set([...user.hand, ...equipCardsOf(user)].map(c => c.id))
    if (!ownerPool.has(pick) && !userPool.has(pick)) return { error: '只能选择厚德拥有者或使用者区域里的牌' }
    state.pendingResponseQueue.shift()
    const payer = ownerPool.has(pick) ? general : user
    const rem = removeCardFromHandOrEquip(state, payer, pick)
    if (rem && typeof rem === 'object' && 'error' in rem) return
    const nextTargets = targetIdxs.map(i => state.generals[i]).filter((g): g is GeneralInstance => !!g?.alive)
        .filter(t => t !== general)
    addLog(state, `【${getGeneralName(general)}】【厚德】弃置${cardFullName(rem as Card)}，令此牌对自己无效`)
    resumeHoudeUse(state, user, card, nextTargets, extra)
}) as ResponseHandler)

function findVirtual(state: GameState, id: string): Card | undefined {
    return virtualCardRegistry.get(id) ?? state.discard.find(c => c.id === id)
}

const runTaozhou: SkillHandler = (state, general) => {
    if (!hasSkill(general, TAOZHOU)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) {
        return { error: '【讨州】只能在你的出牌阶段发动' }
    }
    if ((general.taozhouUntilRound ?? 0) > currentRound(state)) {
        return { error: `【讨州】失效中（第${general.taozhouUntilRound}轮起恢复）` }
    }
    const cands = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && g !== general && g.hand.length > 0)
        .map(({ i }) => i)
    if (cands.length === 0) return { error: '【讨州】：没有有手牌的其他角色' }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: ASK_TAOZHOU_TARGET, skillName: '讨州',
            description: '选择一名有手牌的其他角色，然后选一个不大于3的正整数',
            candidateIndices: cands,
        },
    })
    addLog(state, `【${getGeneralName(general)}】发动【讨州】`)
    return undefined
}
registerSkillHandler(TAOZHOU, runTaozhou)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ASK_TAOZHOU_TARGET, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const tIdx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    const target = tIdx === undefined ? undefined : state.generals[tIdx]
    if (!target?.alive || target === general) return
    general.taozhouTargetIndex = tIdx
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: ASK_TAOZHOU_NUM, skillName: '讨州',
            description: '选择一个不大于3的正整数（其他角色不可见）',
            options: [
                { action: 'num1', label: '1' },
                { action: 'num2', label: '2' },
                { action: 'num3', label: '3' },
            ],
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_TAOZHOU_NUM, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const action = String(data.action ?? '')
    const m = action.match(/^num([123])$/)
    const tIdx = general.taozhouTargetIndex
    const target = tIdx === undefined ? undefined : state.generals[tIdx]
    general.taozhouTargetIndex = undefined
    if (!m || !target?.alive) return
    const chosenNum = Number(m[1])
    general.taozhouNumber = chosenNum
    // 依据所选数字，失效相应轮数（从下一轮开始计，共 N 轮）
    general.taozhouUntilRound = currentRound(state) + chosenNum
    const maxPick = Math.min(3, target.hand.length)
    askPickCard(state, target, ASK_TAOZHOU_PICK, '讨州',
        `【讨州】：交给【${getGeneralName(general)}】任意张手牌（至多${maxPick}张）`,
        { count: maxPick, mode: 'taozhou', candidateCardIds: target.hand.map(c => c.id), extra: { minCount: 0 } })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, ASK_TAOZHOU_PICK, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const owner = state.generals.find(g => g.alive && hasSkill(g, TAOZHOU) && g.taozhouNumber !== undefined)
    const num = owner?.taozhouNumber ?? 0
    if (owner) owner.taozhouNumber = undefined
    const ids = ((data.cardIds ?? []) as string[]).filter(id => general.hand.some(c => c.id === id)).slice(0, 3)
    const given: Card[] = []
    for (const id of ids) {
        const i = general.hand.findIndex(c => c.id === id)
        if (i >= 0) given.push(general.hand.splice(i, 1)[0])
    }
    if (owner?.alive) owner.hand.push(...given)
    addLog(state, `【${getGeneralName(general)}】因【讨州】交给【${owner ? getGeneralName(owner) : '?'}】${given.length}张手牌`)
    if (!owner?.alive) return
    if (given.length >= num) {
        for (const g of [owner, general]) {
            if (!g.alive) continue
            const drawn = drawForGeneral(state, g, 1)
            g.hand.push(...drawn)
        }
        addLog(state, `【${getGeneralName(owner)}】【讨州】给出的牌数不小于所选数字${num}，双方各摸一张牌`)
    } else {
        const x = num - given.length
        general.taozhouDamageUp = (general.taozhouDamageUp ?? 0) + x
        addLog(state, `【${getGeneralName(owner)}】【讨州】给出的牌数小于所选数字${num}，【${getGeneralName(general)}】下${x}次受到的伤害+1${x >= 2 ? '，并获得【自矜】' : ''}`)
        if (x >= 2) {
            general.acquiredSkills = [...new Set([...(general.acquiredSkills ?? []), ZIQING])]
        }
    }
}) as ResponseHandler)

// ☆自矜（由 acquiredSkills 驱动）：牌结算完成后，若这张牌未造成过伤害
registerCardUsedHook((state, user, card) => {
    if (!user.alive) return
    if (!(user.acquiredSkills ?? []).includes(ZIQING)) return
    if (card.didDamage === true) return
    const pool = [...user.hand, ...equipCardsOf(user)]
    if (pool.length === 0) {
        addLog(state, `【${getGeneralName(user)}】【自矜】弃置一张牌或失去1点体力：没有牌可弃，失去1点体力`)
        loseHp(state, user, 1)
        return
    }
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, user),
        context: {
            skillId: 'zhugejin_mou_ziqing_choice',
            skillName: '自矜',
            description: '此牌未造成过伤害：弃置一张牌或失去1点体力',
            options: [
                { action: 'discard', label: '弃置一张牌' },
                { action: 'lose', label: '失去1点体力' },
            ],
        },
    })
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhugejin_mou_ziqing_choice', ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const action = String(data.action ?? '')
    if (action === 'lose') {
        addLog(state, `【${getGeneralName(general)}】【自矜】失去1点体力`)
        loseHp(state, general, 1)
        return
    }
    if (action !== 'discard') return { error: '请选择弃置一张牌或失去1点体力' }
    const pool = [...general.hand, ...equipCardsOf(general)]
    if (pool.length === 0) {
        addLog(state, `【${getGeneralName(general)}】【自矜】没有牌可弃，失去1点体力`)
        loseHp(state, general, 1)
        return
    }
    askPickCard(state, general, 'zhugejin_mou_ziqing_pick', '自矜', '选择弃置一张牌', {
        count: 1,
        mode: 'discard',
        candidateCardIds: pool.map(c => c.id),
        immediate: true,
        extra: { allowEquip: true, minCount: 1, mandatory: true },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'zhugejin_mou_ziqing_pick', ((state, general, pending, data) => {
    const raw = (data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : [])
    const ids = [...new Set(raw)]
    if (ids.length !== 1) return { error: '请选择弃置一张牌' }
    const pool = new Set([...general.hand, ...equipCardsOf(general)].map(c => c.id))
    if (!pool.has(ids[0])) return { error: '只能选择自己的牌' }
    state.pendingResponseQueue.shift()
    const removed = removeCardFromHandOrEquip(state, general, ids[0])
    if ('error' in removed) return removed
    addLog(state, `【${getGeneralName(general)}】【自矜】弃置${cardFullName(removed)}`)
}) as ResponseHandler)

// ═════════════════════════════════════════════════════════════
// 黄祖 · 鸱张 / 断鞅
// ═════════════════════════════════════════════════════════════

const CHIZHANG = 'huangzu_shi_chizhang'
const DUANYANG = 'huangzu_shi_duanyang'

function isDamageCard(card: Card): boolean {
    return isSlashLikeCard(card) || ['duel', 'barbarians', 'arrows', 'fire_attack'].includes(String(card.name))
}

registerCardUseInterceptHook((state, user, card, cardIdx, targets, extra) => {
    if (extra?.__huangzu_shiChizhangResume) return false
    if (!user.alive || !hasSkill(user, CHIZHANG)) return false
    if (!isDamageCard(card) || String(card.name) === 'lightning') return false
    // 须为手牌中使用（转化 / 装备区来源不触发）
    if (typeof cardIdx !== 'number' || cardIdx < 0) return false
    if (!Array.isArray(targets) || targets.length === 0) return false
    const hi = user.hand.findIndex(c => c.id === card.id)
    if (hi < 0) return false
    const discards = user.hand.filter(c => c.id !== card.id)
    if (discards.length === 0) return false
    const userIdx = indexOfGeneral(state, user)
    // 文本是「可以弃置若干张手牌」：若干张 = 至少 1 张，由本人选牌；放弃则不发动
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: userIdx,
        context: {
            skillId: CHIZHANG,
            skillName: '鸱张',
            description: `弃置若干张手牌（至少 1 张，至多 ${discards.length} 张），令其他角色不能使用或打出与弃置牌颜色相同的牌响应此牌（放弃则不发动）`,
            mode: 'discard',
            count: discards.length,
            minCount: 1,
            mandatory: false,
            candidateCardIds: discards.map(c => c.id),
            huangzu_shi_chizhang_use: {
                playerId: user.playerId,
                cardId: card.id,
                cardName: String(card.name),
                targetIndices: (targets as GeneralInstance[]).map(t => indexOfGeneral(state, t)),
                extra: { ...(extra ?? {}) },
            },
        },
    })
    addLog(state, `【${getGeneralName(user)}】可发动【鸱张】，选择若干张手牌弃置`)
    return true
})

registerSkillResponse(ResponseType.SKILL_PICK_CARD, CHIZHANG, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const use = ctx.huangzu_shi_chizhang_use
    if (!use) {
        state.pendingResponseQueue.shift()
        return
    }
    const action = String((data as any)?.action ?? '')
    const resume = () => deps.resumeCardUse(state, use.playerId, {
        cardId: use.cardId,
        targetIndices: use.targetIndices,
        extra: { ...(use.extra ?? {}), __huangzu_shiChizhangResume: true },
    })
    if (action === 'decline') {
        state.pendingResponseQueue.shift()
        addLog(state, `【${getGeneralName(general)}】【鸱张】不发动`)
        resume()
        return
    }
    const ids = [...new Set<string>(((data as any)?.cardIds as string[] | undefined)
        ?? ((data as any)?.cardId ? [(data as any).cardId as string] : []))]
    if (ids.length === 0) return { error: '请选择至少一张手牌弃置（不发动请选择放弃）' }
    if (ids.includes(use.cardId)) return { error: '不能弃置正在使用的手牌' }
    if (ids.some(id => !general.hand.some(c => c.id === id && c.id !== use.cardId))) {
        return { error: '只能弃置其他手牌' }
    }
    state.pendingResponseQueue.shift()
    const picked: Card[] = []
    for (const id of ids) {
        const i = general.hand.findIndex(c => c.id === id)
        if (i >= 0) picked.push(general.hand.splice(i, 1)[0])
    }
    discardCardsOf(state, general, picked)
    const colors = [...new Set(picked.map(c => (isRedCard(c) ? 'red' : 'black')))]
    state.chizhangBan = { cardId: use.cardId, userIndex: indexOfGeneral(state, general), colors, turn: state.turnSerial }
    addLog(state, `【${getGeneralName(general)}】【鸱张】弃置${picked.map(c => cardFullName(c)).join('、')}，令其他角色不能使用或打出${colors.map(c => (c === 'red' ? '红色' : '黑色')).join('/')}牌响应此牌`)
    resume()
}) as ResponseHandler)


registerCardLostHook((state, owner, cards) => {
    if (!owner.alive || !hasSkill(owner, DUANYANG)) return
    if (owner.duanyangTurn === state.turnSerial) return
    const slashes = cards.filter(c => isSlashLikeCard(c))
    if (slashes.length === 0) return
    // 文本是「其中随机一张【杀】」：多张【杀】同时失去时随机取一张
    const slash = slashes[Math.floor(Math.random() * slashes.length)]
    owner.duanyangTurn = state.turnSerial
    // 从弃牌堆物理移出并完整暂存到武将牌上；避免被其他“从弃牌堆获得牌”的效果拿走失效
    const discardIdx = state.discard.findIndex(c => c.id === slash.id)
    if (discardIdx >= 0) state.discard.splice(discardIdx, 1)
    clearCentralMark(slash)
    owner.duanyangCards = [...(owner.duanyangCards ?? []), slash]
    addLog(state, `【${getGeneralName(owner)}】【断鞅】将${cardFullName(slash)}置于武将牌上，本阶段结束时使用之`)
})

/** 每个阶段结束时调用（准备/判定/摸牌/出牌/弃牌/结束阶段）：断鞅 + 佯疾 */
export function maybePhaseEndBatchSkills(state: GameState): void {
    if (state.pendingResponseQueue.length > 0) return
    for (const g of state.generals) {
        if (!g.alive) continue
        if (hasSkill(g, DUANYANG)) maybeHuangzuDuanyangEnd(state, g)
    }
}

function drawDuanyangFour(state: GameState, general: GeneralInstance): void {
    if (!general.alive) return
    const four = drawForGeneral(state, general, 4)
    general.hand.push(...four)
    addLog(state, `【${getGeneralName(general)}】【断鞅】摸${four.length}张牌`)
}

/** 断鞅标记：记录「以此法使用、尚未结算伤害」的【杀】，避免把普通【杀】或未命中的【杀】算成断鞅 */
const duanyangSlashMarks = new WeakMap<GameState, Map<string, { ownerIndex: number; targetIndex: number; turn: number }>>()

function markDuanyangSlash(state: GameState, cardId: string, ownerIndex: number, targetIndex: number): void {
    let map = duanyangSlashMarks.get(state)
    if (!map) { map = new Map(); duanyangSlashMarks.set(state, map) }
    map.set(cardId, { ownerIndex, targetIndex, turn: state.turnSerial ?? 0 })
}

function consumeDuanyangSlash(state: GameState, cardId: string | undefined): { ownerIndex: number; targetIndex: number; turn: number } | undefined {
    if (!cardId) return undefined
    const map = duanyangSlashMarks.get(state)
    const mark = map?.get(cardId)
    if (!mark) return undefined
    map!.delete(cardId)
    return mark
}

/** 断鞅的杀造成伤害后：重铸受伤角色区域里的至多两张牌，然后摸四张 */
registerDamageAftershock('afterDamage', 960, ({ state, attacker, target, amount, damageCardId }) => {
    if ((amount ?? 0) <= 0 || !attacker || !attacker.alive || !hasSkill(attacker, DUANYANG)) return
    const mark = consumeDuanyangSlash(state, damageCardId)
    if (!mark) return
    if (state.generals[mark.ownerIndex] !== attacker) return
    if (mark.turn !== (state.turnSerial ?? 0)) return
    const victim = target?.alive ? target : undefined
    const pool = victim ? [...victim.hand, ...equipCardsOf(victim), ...(victim.judgeZone ?? [])] : []
    if (!victim || pool.length === 0) {
        drawDuanyangFour(state, attacker)
        return
    }
    const n = Math.min(2, pool.length)
    askPickCard(state, attacker, 'huangzu_shi_duanyang_pick', '断鞅',
        `选择重铸【${getGeneralName(victim)}】区域里的至多${n}张牌（取消则不重铸）`, {
            count: n,
            mode: 'reforge',
            candidateCardIds: pool.map(c => c.id),
            extra: {
                allowEquip: true,
                allowJudge: true,
                minCount: 0,
                huangzu_shi_duanyang_victimIndex: indexOfGeneral(state, victim),
            },
        })
})

function removeDuanyangVictimCard(state: GameState, victim: GeneralInstance, id: string): Card | undefined {
    const jz = (victim.judgeZone ?? []).findIndex(c => c.id === id)
    if (jz >= 0) {
        const [card] = victim.judgeZone.splice(jz, 1)
        if (card) enterDiscardPile(state, card)
        return card
    }
    const removed = removeCardFromHandOrEquip(state, victim, id)
    return 'error' in removed ? undefined : removed
}

registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'huangzu_shi_duanyang_pick', ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const victim = state.generals[Number(ctx.huangzu_shi_duanyang_victimIndex ?? -1)]
    const raw = (data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : [])
    const ids = [...new Set(raw)]
    if (ids.length > 2) return { error: '至多选择两张牌' }
    if (data.action !== 'decline' && ids.length > 0) {
        if (!victim?.alive) return { error: '目标无效' }
        const pool = new Set([...victim.hand, ...equipCardsOf(victim), ...(victim.judgeZone ?? [])].map(c => c.id))
        if (!ids.every(id => pool.has(id))) return { error: '只能选择该角色区域里的牌' }
    }
    state.pendingResponseQueue.shift()
    if (data.action === 'decline' || !victim?.alive || ids.length === 0) {
        drawDuanyangFour(state, general)
        return
    }
    const reforge: Card[] = []
    for (const id of ids) {
        const removed = removeDuanyangVictimCard(state, victim, id)
        if (removed) reforge.push(removed)
    }
    if (reforge.length > 0) {
        for (let i = 0; i < reforge.length; i += 1) {
            if (!victim.alive) break
            const drawn = drawForGeneral(state, victim, 1)
            victim.hand.push(...drawn)
        }
        addLog(state, `【${getGeneralName(general)}】【断鞅】重铸【${getGeneralName(victim)}】区域里的${reforge.length}张牌`)
    }
    drawDuanyangFour(state, general)
}) as ResponseHandler)

/** 断鞅（黄祖）：本阶段结束时使用记下的【杀】（目标由黄祖本人/AI 选择） */
export function maybeHuangzuDuanyangEnd(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, DUANYANG)) return
    const stored = general.duanyangCards ?? []
    if (stored.length > 0) {
        const card = stored[0]
        const selfIdx = indexOfGeneral(state, general)
        const candidates = state.generals
            .map((g, i) => ({ g, i }))
            .filter(({ g, i }) => i !== selfIdx && g.alive)
            .map(({ i }) => i)
        if (candidates.length === 0) {
            enterDiscardPile(state, card)
            general.duanyangCards = []
            return
        }
        askChooseTarget(state, general, 'huangzu_shi_duanyang_target', '断鞅',
            `选择${cardFullName(card)}的目标（本阶段结束时使用，无次数限制）`, candidates, {
                huangzu_shi_duanyang_cardId: card.id,
            })
        return
    }
    // 旧存档/旧路径兼容：没有实体牌时仍按 id 查找
    const ids = general.duanyangPendingIds ?? []
    if (ids.length === 0) return
    const [id, ...restIds] = ids
    const card = state.discard.find(c => c.id === id) ?? virtualCardRegistry.get(id)
    general.duanyangPendingIds = restIds
    if (!card) return
    const selfIdx = indexOfGeneral(state, general)
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => i !== selfIdx && g.alive)
        .map(({ i }) => i)
    if (candidates.length === 0) return
    askChooseTarget(state, general, 'huangzu_shi_duanyang_target', '断鞅',
        `选择${cardFullName(card)}的目标（本阶段结束时使用，无次数限制）`, candidates, {
            huangzu_shi_duanyang_cardId: card.id,
        })
}

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'huangzu_shi_duanyang_target', ((state, general, pending, data) => {
    if (String((data as any)?.action ?? '') === 'decline') {
        state.pendingResponseQueue.shift()
        const declinedId = String(pendingCtx(pending).huangzu_shi_duanyang_cardId ?? '')
        const held = general.duanyangCards ?? []
        const di = held.findIndex(c => c.id === declinedId)
        if (di >= 0) {
            const [back] = held.splice(di, 1)
            enterDiscardPile(state, back)
            general.duanyangCards = held
        }
        addLog(state, `【${getGeneralName(general)}】【断鞅】放弃使用【杀】`)
        return
    }
    const ctx = pendingCtx(pending)
    const idx = data.targetIndex as number | undefined
    const candidates = ctx.candidateIndices ?? []
    if (idx === undefined || !candidates.includes(idx)) return { error: '请选择【杀】的目标' }
    const target = state.generals[idx]
    if (!target?.alive) return { error: '目标无效' }
    state.pendingResponseQueue.shift()
    const cardId = String(ctx.huangzu_shi_duanyang_cardId ?? '')
    const heldList = general.duanyangCards ?? []
    const heldAt = heldList.findIndex(c => c.id === cardId)
    let card: Card | undefined
    if (heldAt >= 0) {
        card = heldList[heldAt]
        heldList.splice(heldAt, 1)
        general.duanyangCards = heldList
        enterDiscardPile(state, card)
    } else {
        card = state.discard.find(c => c.id === cardId) ?? virtualCardRegistry.get(cardId)
    }
    if (!card) {
        addLog(state, '【断鞅】记为的【杀】已不在武将牌上，无法使用')
        return
    }
    addLog(state, `【${getGeneralName(general)}】【断鞅】使用${cardFullName(card)}（无次数限制）`)
    const ownerIdx = indexOfGeneral(state, general)
    markDuanyangSlash(state, card.id, ownerIdx, idx)
    const outcome = deps.dispatchCardUse(state, general, card, -1, [target])
    if (outcome && 'error' in outcome) {
        consumeDuanyangSlash(state, card.id)
        addLog(state, `【断鞅】使用失败：${outcome.error}`)
    }
}) as ResponseHandler)

// 讨州：下 X 次受到的伤害 +1（伤害结算最前段）
registerDamageHook((state, _attacker, target, amount) => {
    if (!target || (amount ?? 0) <= 0) return amount
    const up = target.taozhouDamageUp ?? 0
    if (up <= 0) return amount
    target.taozhouDamageUp = up - 1
    addLog(state, `【讨州】：【${getGeneralName(target)}】下${up}次受到的伤害+1，此伤害+1`)
    return amount + 1
})

void currentRound
void sameClan
void BasicCardName
void clanSkillIdOf
registerGeneralTriggerHook(maybeWeiguanZhongyun)

registerPhaseEndHook(maybePhaseEndBatchSkills)
