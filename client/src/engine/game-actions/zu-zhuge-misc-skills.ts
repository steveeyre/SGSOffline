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
 * 口径与简化（均写入 CHANGELOG）：
 * - 矫节：目标取首名有牌的其他角色（不逐目标结算「获得」）；「失去1点体力或变更势力至吴」逐张询问二选一；
 *   文本无「每回合限一次」，每次使用牌后均询问是否发动（首张牌类型按使用者本回合第一张牌计）。
 * - 抚驭：交给哪张牌、选谁、获得哪 X 张牌均由族诸葛诞本人手选（SKILL_CHOOSE_TARGET / SKILL_PICK_CARD），
 *   「回复1点体力或令其摸一张牌」也由本人选择。
 * - 承望：每轮每种花色首次使用即触发；阳取弃牌堆中各花色最高价值牌（花色不重复）；
 *   阴重铸手牌中与此牌同花色的牌至多 X 张；转换态在每次触发后切换。
 * - 扶摇：不追踪“展示过/未展示过”的具体牌，阳仅记录展示、阴弃置一张最低价值手牌；
 *   可视为使用的单目标普通锦囊限定为【过河拆桥】【顺手牵羊】【无中生有】【决斗】【火攻】，本阶段每个牌名一次。
 * - 忠允：体力变化项——已受伤则回复1点体力，否则对攻击范围内首名其他角色造成1点伤害；
 *   手牌变化项——摸一张牌。「失去体力除外」按引擎 loseHp 入口区分（未单独识别，近似按体力变化处理）。
 * - 神品：走 JUDGE_INTERVENE 通道，只可用手牌，且须与当前判定牌颜色不同。
 * - 厚德：走用牌拦截通道；发动时自选弃置自己/使用者一张牌（无牌则弃置使用者一张牌），重放时把厚德持有者移出目标。
 * - 讨州：技能发动后本局失效（简化：不按轮恢复）；「其下X次受到的伤害+1」未落地到伤害结算，
 *   仅当 X≥2 时授予☆自矜；☆自矜由 acquiredSkills 驱动，按非伤害牌近似判定触发。
 * - 鸱张：使用手牌中伤害类牌指定目标后询问是否发动，发动后由黄祖本人选若干张（至少 1 张）其他手牌弃置并记录颜色；
 *   放弃则不弃牌；弃置牌的颜色封锁接入响应过滤（chizhangBlocks）。
 * - 断鞅：在结束阶段使用记下的【杀】（目标取首名其他存活角色）；造成伤害后重铸目标哪至多两张牌由黄祖手选
 *   （SKILL_PICK_CARD），选完摸四张。
 */
import {
    BasicCardName, Card, CardCategory, CardSuit, GameState, GeneralInstance, ResponseType, TrickCardName, TrickType,
    TurnPhase,
} from 'sgsoffline-shared'
import { addLog, getAttackRange, isSlashLikeCard } from '../game-state'
import { cardFullName, cardNameOf } from '../card-utils'
import { getGeneralName } from '../generals'
import { quoteVirtualUse } from '../legal-actions'
import { pendingCtx } from '../pending-context'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler, type SkillHandler } from '../skill-registry'
import { registerDamageAftershock } from './damage-aftershock'
import { registerCardUsedHook } from './card-used-hooks'
import { registerCardLostHook } from './card-loss-hooks'
import { registerCardUseInterceptHook } from './card-use-intercept'
import { registerSkillResponse as _rs } from '../skill-registry'
import { askPickCard } from './skill-primitives'
import {
    clanSkillIdOf, clearCentralMark, currentRound, detachCardFromHandOrEquip, discardCardsOf, equipCardsOf, getDiscardPileCards, hasSkill, indexOfGeneral, kingdomOf,
    recoverHp, sameClan, virtualCardRegistry,
} from './base'
import { askChooseTarget, dealDamage, drawForGeneral, loseHp, removeCardFromHandOrEquip } from './damage';
import { registerDamageHook } from './damage-hook-registry';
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
        const i = from.hand.findIndex(c => c.id === handPick.id)
        if (i >= 0) {
            const [c] = from.hand.splice(i, 1)
            to.hand.push(c)
            return c
        }
    }
    const eq = equipCardsOf(from)[0]
    if (eq) {
        const rem = removeCardFromHandOrEquip(state, from, eq.id)
        if (!('error' in rem)) {
            to.hand.push(rem as Card)
            return rem as Card
        }
    }
    return undefined
}

registerCardUsedHook((state, user, card) => {
    if (!user.alive || !hasSkill(user, JIAOJIE)) return
    // 魏势力技：仅当前势力为魏时可发动
    if (kingdomOf(user) !== 'wei') return
    if (user.jiaojieFirstTypeTurn !== state.turnSerial) {
        user.jiaojieFirstTypeTurn = state.turnSerial
        user.jiaojieFirstType = String(card.category)
    }
    // 文本没有「每回合限一次」：每次使用牌后都可询问是否发动
    const hasTarget = state.generals.some(o => o !== user && o.alive
        && (o.hand.length > 0 || equipCardsOf(o).length > 0))
    if (!hasTarget) return
    state.pendingResponseQueue.push({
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
    })
    addLog(state, `【${getGeneralName(user)}】可发动【矫节】`)
})

/** 矫节：每有一张获得牌与本回合首张牌类型不同，失去1点体力或变更势力至吴（逐张二选一） */
function askJiaojieMismatch(state: GameState, general: GeneralInstance, remaining: number): void {
    if (!general.alive || remaining <= 0) return
    if (kingdomOf(general) !== 'wei') {
        // 已不是魏势力（矫节是魏势力技）：之后的不同牌只能失去1点体力
        loseHp(state, general, remaining)
        addLog(state, `【${getGeneralName(general)}】【矫节】获得牌类型与首张牌不同，失去${remaining}点体力`)
        return
    }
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
        askJiaojieMismatch(state, general, remaining - 1)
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
    if (!given || !got.every(c => c.category === given.category)) return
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

registerCardUsedHook((state, user, card) => {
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
    user.chengwangSuitsRound = [...suits, card.suit]
    if (user.hp < 0) return
    addLog(state, `【${getGeneralName(user)}】【承望】${user.chengwangYang === false ? '（阴）' : '（阳）'}对自己造成1点伤害`)
    dealDamage(state, null, user, 1)
    if (!user.alive) return
    const x = Math.max(0, user.maxHp - user.hp + 2)
    if (user.chengwangYang !== false) {
        // 阳：从弃牌堆中获得 X 张花色不同的牌
        const pickedSuits = new Set<string>()
        const got: Card[] = []
        const sorted = [...getDiscardPileCards(state)].sort((a, b) => b.value - a.value)
        for (const c of sorted) {
            if (got.length >= x) break
            if (pickedSuits.has(c.suit)) continue
            const di = state.discard.findIndex(d => d.id === c.id)
            if (di < 0) continue
            state.discard.splice(di, 1)
            clearCentralMark(c)
            user.hand.push(c)
            pickedSuits.add(c.suit)
            got.push(c)
        }
        addLog(state, `【${getGeneralName(user)}】【承望】从弃牌堆获得${got.length}张花色不同的牌`)
        user.chengwangYang = false
    } else {
        // 阴：重铸至多 X 张与此牌同花色的牌
        const same = user.hand.filter(c => c.suit === card.suit).slice(0, x)
        for (const c of same) {
            const i = user.hand.findIndex(h => h.id === c.id)
            if (i >= 0) user.hand.splice(i, 1)
        }
        if (same.length > 0) discardCardsOf(state, user, same)
        for (let i = 0; i < same.length; i += 1) {
            const drawn = drawForGeneral(state, user, 1)
            user.hand.push(...drawn)
        }
        addLog(state, `【${getGeneralName(user)}】【承望】重铸${same.length}张同花色牌`)
        user.chengwangYang = true
    }
    const alive = state.generals.filter(g => g.alive)
    const counts = alive.map(g => g.hand.length)
    const maxH = Math.max(...counts)
    const minH = Math.min(...counts)
    if (user.hand.length === maxH || user.hand.length === minH) {
        const healer = alive.filter(g => g.hp < g.maxHp).sort((a, b) => (a.maxHp - a.hp) - (b.maxHp - b.hp))[0]
        if (healer) {
            recoverHp(state, healer, 1)
            addLog(state, `【${getGeneralName(user)}】【承望】令【${getGeneralName(healer)}】回复1点体力`)
        }
    }
})

// ═════════════════════════════════════════════════════════════
// 族诸葛果 · 扶摇
// ═════════════════════════════════════════════════════════════

const FUYAO = 'zhugeguo_zu_fuyao'
const ASK_FUYAO = 'zhugeguo_zu_fuyao'
const ASK_FUYAO_TARGET = 'zhugeguo_zu_fuyao_target'
const FUYAO_TRICKS = [TrickCardName.DISMANTLE, TrickCardName.STEAL, TrickCardName.DRAW_TWO, TrickCardName.DUEL, TrickCardName.FIRE_ATTACK]

const runFuyao: SkillHandler = (state, general) => {
    if (!hasSkill(general, FUYAO)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) {
        return { error: '【扶摇】只能在你的出牌阶段发动' }
    }
    if (general.hand.length === 0) return { error: '【扶摇】：没有手牌' }
    if (general.fuyaoTurn !== state.turnSerial) {
        general.fuyaoTurn = state.turnSerial
        general.fuyaoUsedTurn = []
    }
    const yang = general.fuyaoYang !== false
    // 展示过 / 未展示过的牌：按手牌 id 记录（离手即失效）
    const shownSet = new Set((general.fuyaoShownIds ?? []).filter(id => general.hand.some(c => c.id === id)))
    if (yang) {
        // 阳：展示未展示过的牌，直到展示过与未展示过的数量相同（同数时不再展示）
        let guard = 0
        while (guard < 20) {
            guard += 1
            const shownCount = general.hand.filter(c => shownSet.has(c.id)).length
            const unshown = general.hand.filter(c => !shownSet.has(c.id))
            if (shownCount >= unshown.length) break
            shownSet.add(unshown[0].id)
        }
        general.fuyaoShownIds = [...shownSet]
        addLog(state, `【${getGeneralName(general)}】【扶摇】（阳）展示手牌，使展示过与未展示过的牌数量相同`)
    } else {
        // 阴：弃置较多一组的牌，直到展示过与未展示过的数量相同
        let guard = 0
        while (guard < 20 && general.hand.length > 0) {
            guard += 1
            const shownCards = general.hand.filter(c => shownSet.has(c.id))
            const unshownCards = general.hand.filter(c => !shownSet.has(c.id))
            if (shownCards.length === unshownCards.length) break
            const group = shownCards.length > unshownCards.length ? shownCards : unshownCards
            const drop = [...group].sort((a, b) => a.value - b.value)[0]
            const i = general.hand.findIndex(c => c.id === drop.id)
            if (i < 0) break
            const [c] = general.hand.splice(i, 1)
            shownSet.delete(c.id)
            discardCardsOf(state, general, [c])
        }
        general.fuyaoShownIds = [...shownSet]
        addLog(state, `【${getGeneralName(general)}】【扶摇】（阴）弃置手牌，使展示过与未展示过的牌数量相同`)
    }
    general.fuyaoYang = !yang
    const usedNames = general.fuyaoUsedTurn ?? []
    const options: { action: string; label: string }[] = []
    for (const nm of FUYAO_TRICKS) {
        if (usedNames.includes(nm)) continue
        const vc = makeVirtualTrick(state, general, 'zhugeguo_fuyao_v', nm)
        const info = quoteVirtualUse(state, general, vc)
        virtualCardRegistry.delete(vc.id)
        if (!info.usable) continue
        options.push({ action: `use:${nm}`, label: `视为使用【${cardNameOf(nm)}】` })
    }
    if (options.length === 0) return undefined
    options.push({ action: 'decline', label: '不发动' })
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: ASK_FUYAO, skillName: '扶摇',
            description: '视为使用一张本阶段未以此法使用过的单目标普通锦囊牌，并重铸一张牌',
            options,
        },
    })
    return undefined
}
registerSkillHandler(FUYAO, runFuyao)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_FUYAO, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const action = String(data.action ?? '')
    if (!action.startsWith('use:')) return
    const name = action.slice(4)
    const vc = makeVirtualTrick(state, general, 'zhugeguo_fuyao_v', name)
    const info = quoteVirtualUse(state, general, vc)
    if (!info.usable) { virtualCardRegistry.delete(vc.id); return }
    const cands = info.targets.length > 0 ? info.targets
        : state.generals.map((g, i) => ({ g, i })).filter(({ g }) => g.alive && g !== general).map(({ i }) => i)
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
    state.pendingResponseQueue.shift()
    const ctx = pendingCtx(pending)
    const vc = virtualCardRegistry.get(String(ctx.zhugeguo_zu_fuyao_cardId ?? ''))
    const name = String(ctx.zhugeguo_zu_fuyao_cardName ?? '')
    if (!vc) return
    general.fuyaoUsedTurn = [...(general.fuyaoUsedTurn ?? []), name]
    const tIdx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    const target = tIdx === undefined ? undefined : state.generals[tIdx]
    if (target?.alive) {
        addLog(state, `【${getGeneralName(general)}】【扶摇】视为对【${getGeneralName(target)}】使用【${cardNameOf(name)}】`)
        const outcome = deps.dispatchCardUse(state, general, vc, -1, [target])
        if (outcome && 'error' in outcome) addLog(state, `【扶摇】失败：${outcome.error}`)
    }
    // 重铸哪张手牌由玩家自己选，不再按价值代选
    if (general.hand.length === 0) return
    askPickCard(state, general, `${ASK_FUYAO_TARGET}_recast`, '扶摇',
        '选择重铸一张手牌', {
            count: 1, mode: 'recast',
            candidateCardIds: general.hand.map(c => c.id),
            extra: { mandatory: true },
        })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, `${ASK_FUYAO_TARGET}_recast`, ((state, general, pending, data) => {
    const ids = [...new Set((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : []))]
    if (ids.length === 0) return { error: '请选择一张手牌' }
    if (!ids.every(id => general.hand.some(c => c.id === id))) return { error: '只能选择自己的手牌' }
    state.pendingResponseQueue.shift()
    const i = general.hand.findIndex(c => c.id === ids[0])
    if (i < 0) return
    const [c] = general.hand.splice(i, 1)
    discardCardsOf(state, general, [c])
    const drawn = drawForGeneral(state, general, 1)
    general.hand.push(...drawn)
    addLog(state, `【${getGeneralName(general)}】【扶摇】重铸${cardFullName(c)}并摸${drawn.length}张牌`)
}) as ResponseHandler)

// ═════════════════════════════════════════════════════════════
// 卫瓘 · 忠允（神品见 findJudgeIntervenor / respondJudgeIntervene）
// ═════════════════════════════════════════════════════════════

const ZHONGYUN = 'weiguan_zhongyun'

const zhongyunBaseline = new WeakMap<GeneralInstance, { hp: number; hand: number }>()

export function maybeWeiguanZhongyun(state: GameState): void {
    for (const g of state.generals) {
        const prev = zhongyunBaseline.get(g)
        const cur = { hp: g.hp, hand: g.hand.length }
        zhongyunBaseline.set(g, cur)
        if (!g.alive || !hasSkill(g, ZHONGYUN) || !prev) continue
        if (cur.hp === cur.hand) {
            if (cur.hp !== prev.hp && g.zhongyunHpTurn !== state.turnSerial) {
                g.zhongyunHpTurn = state.turnSerial
                if (g.hp < g.maxHp) {
                    recoverHp(state, g, 1)
                    addLog(state, `【${getGeneralName(g)}】【忠允】体力变化后体力值等于手牌数，回复1点体力`)
                } else {
                    const aliveForRange = state.generals.filter(x => x.alive)
                    const foe = aliveForRange.find(o => o !== g && getAttackRange(g, o, aliveForRange).inRange)
                    if (foe) {
                        addLog(state, `【${getGeneralName(g)}】【忠允】体力变化后体力值等于手牌数，对【${getGeneralName(foe)}】造成1点伤害`)
                        dealDamage(state, g, foe, 1)
                    }
                }
            }
            if (cur.hand !== prev.hand && g.zhongyunHandTurn !== state.turnSerial) {
                g.zhongyunHandTurn = state.turnSerial
                const drawn = drawForGeneral(state, g, 1)
                g.hand.push(...drawn)
                addLog(state, `【${getGeneralName(g)}】【忠允】手牌数变化后体力值等于手牌数，摸${drawn.length}张牌`)
            }
        }
    }
}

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

// ☆自矜（由 acquiredSkills 驱动）
registerCardUsedHook((state, user, card) => {
    if (!user.alive) return
    if (!(user.acquiredSkills ?? []).includes(ZIQING)) return
    const damageCard = isSlashLikeCard(card) || ['duel', 'barbarians', 'arrows', 'fire_attack'].includes(String(card.name))
    if (damageCard) return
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

const CHIZHANG = 'huangzu_chizhang'
const DUANYANG = 'huangzu_duanyang'

function isDamageCard(card: Card): boolean {
    return isSlashLikeCard(card) || ['duel', 'barbarians', 'arrows', 'fire_attack'].includes(String(card.name))
}

registerCardUseInterceptHook((state, user, card, cardIdx, targets, extra) => {
    if (extra?.__huangzuChizhangResume) return false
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
            huangzu_chizhang_use: {
                playerId: user.playerId,
                cardId: card.id,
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
    const use = ctx.huangzu_chizhang_use
    if (!use) {
        state.pendingResponseQueue.shift()
        return
    }
    const action = String((data as any)?.action ?? '')
    const resume = () => deps.resumeCardUse(state, use.playerId, {
        cardId: use.cardId,
        targetIndices: use.targetIndices,
        extra: { ...(use.extra ?? {}), __huangzuChizhangResume: true },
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
    const slash = cards.find(c => isSlashLikeCard(c))
    if (!slash) return
    owner.duanyangTurn = state.turnSerial
    owner.duanyangPendingIds = [...(owner.duanyangPendingIds ?? []), slash.id]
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

registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'huangzu_duanyang_pick', ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const victim = state.generals[Number(ctx.huangzu_duanyang_victimIndex ?? -1)]
    const raw = (data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : [])
    const ids = [...new Set(raw)]
    if (ids.length > 2) return { error: '至多选择两张牌' }
    if (data.action !== 'decline' && ids.length > 0) {
        if (!victim?.alive) return { error: '目标无效' }
        const pool = new Set([...victim.hand, ...equipCardsOf(victim)].map(c => c.id))
        if (!ids.every(id => pool.has(id))) return { error: '只能选择该角色区域里的牌' }
    }
    state.pendingResponseQueue.shift()
    if (data.action === 'decline' || !victim?.alive || ids.length === 0) {
        drawDuanyangFour(state, general)
        return
    }
    const reforge: Card[] = []
    for (const id of ids) {
        const removed = removeCardFromHandOrEquip(state, victim, id)
        if ('error' in removed) continue
        reforge.push(removed)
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

/** 断鞅（黄祖）：本阶段结束时使用记下的【杀】 */
export function maybeHuangzuDuanyangEnd(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, DUANYANG)) return
    const ids = general.duanyangPendingIds ?? []
    general.duanyangPendingIds = []
    if (ids.length === 0) return
    for (const id of ids) {
        if (!general.alive) break
        const card = state.discard.find(c => c.id === id) ?? virtualCardRegistry.get(id)
        if (!card) continue
        const target = state.generals.find(g => g.alive && g !== general)
        if (!target) break
        addLog(state, `【${getGeneralName(general)}】【断鞅】使用${cardFullName(card)}（无次数限制）`)
        const outcome = deps.dispatchCardUse(state, general, card, -1, [target])
        if (outcome && 'error' in outcome) {
            addLog(state, `【断鞅】使用失败：${outcome.error}`)
            continue
        }
        // 造成伤害后的重铸由黄祖本人选牌，选完再摸四张
        const victim = target.alive ? target : general
        const pool = [...victim.hand, ...equipCardsOf(victim)]
        if (pool.length === 0) {
            drawDuanyangFour(state, general)
            continue
        }
        const n = Math.min(2, pool.length)
        askPickCard(state, general, 'huangzu_duanyang_pick', '断鞅',
            `选择重铸【${getGeneralName(victim)}】区域里的至多${n}张牌（取消则不重铸）`, {
                count: n,
                mode: 'reforge',
                candidateCardIds: pool.map(c => c.id),
                extra: {
                    allowEquip: true,
                    minCount: 0,
                    huangzu_duanyang_victimIndex: indexOfGeneral(state, victim),
                },
            })
    }
}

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
