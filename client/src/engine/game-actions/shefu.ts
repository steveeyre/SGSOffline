import { enterDiscardPile } from './card-loss-hooks'
/**
 * 设伏（两版共用一套“扣置伏兵 / 移去伏兵令牌无效”的骨架）：
 *
 * - 程昱（chengyu_shefu）：结束阶段记录一个非装备牌的牌名，称为“伏兵”（不再扣置手牌）；
 *   其他角色使用同名牌时移去该“伏兵”，令之无效，然后摸一张牌；张数不限。
 * - ☆设伏（lvboshe_shefu / chengong_sp_shefu / chengyu_sp_shefu）：结束阶段扣置任意一张牌
 *   （手牌或装备），不记录牌名；其他角色于你的回合外使用【手牌】时，移去一张颜色与类别
 *   均与之相同的“伏兵”令之无效，不摸牌，张数不限。
 *
 * 两版的差异集中在这三处，其余（令牌无效、放弃时重放原用牌）完全共用：
 *   1. 匹配口径：牌名 / 颜色+类别；
 *   2. 触发范围：任何用牌 / 仅使用手牌；
 *   3. 结算额外收益：摸一张牌 / 没有。
 *
 * 依赖方向：本文件不 import index.ts 之外的结算入口，由 index.ts 侧的 triggerShefu /
 * shefuNegateApplies 委托进来，避免再用一份重复实现。
 */
import { BasicCardName, IntentUseCard, Card, CardCategory, CardSuit, GameState, GeneralInstance, ResponseType, TrickCardName } from 'sgsoffline-shared'
import { cardDisplayName, cardFullName, cardNameOf } from '../card-utils'
import { isExTrickName } from '../cards'
import { drawCards } from '../deck'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { pendingCtx, type ShefuResumeContext } from '../pending-context'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { detachCardFromHandOrEquip, hasSkill, indexOfGeneral } from './base'
import { askSkill } from './damage'
import { registerDamageAftershock } from './damage-aftershock'

/**
 * 选牌询问就地拼，不走 responses/shared 的 askPickCard。
 * 那份实现会牵出 responses/control、responses/support 两张响应表，
 * 把 responses 桶拉进 index 的初始化顺序里，_pimc-checks 会在
 * ARCHETYPE_RESPONSE_TABLES 尚未求值时炸掉。
 */
function askShefuPickCard(
    state: GameState,
    general: GeneralInstance,
    skillId: string,
    description: string,
    extra: Record<string, unknown>,
): void {
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId, skillName: '设伏', description,
            count: 1, mode: 'shefu', ...extra,
        },
    })
}

/** 摸牌并入收者手牌（设伏的额外收益只有程昱版有） */
function drawShefu(state: GameState, general: GeneralInstance, count: number): number {
    const drawn = drawCards(state, count)
    general.hand.push(...drawn)
    return drawn.length
}

/**
 * 设伏放弃时要重放被扣住的用牌。重放入口在 index.ts，按依赖方向守卫不能反向 import，
 * 改由 index.ts 在装配阶段注入。
 */
let resumeUseImpl: (state: GameState, playerId: string, useData: IntentUseCard) => void = () => {}

let advanceTurnImpl: (state: GameState) => void = () => {}
let continuePrepImpl: (state: GameState) => void = () => {}

export function initShefu(deps: {
    handleUseCardImpl: (state: GameState, playerId: string, useData: IntentUseCard) => void
    advanceTurnGuarded: (state: GameState) => void
    continueFromPrepPhase: (state: GameState) => void
}): void {
    resumeUseImpl = deps.handleUseCardImpl
    advanceTurnImpl = deps.advanceTurnGuarded
    continuePrepImpl = deps.continueFromPrepPhase
}

/**
 * 扣置链走完后接回原来的流程：结束阶段 → 回合收尾；准备阶段（莽伏）→ 继续准备阶段。
 * 与 wangyuanji 的 resumeAfterChain 同一套口径。
 */
function resumeAfterChain(state: GameState, ctx: Record<string, unknown>): void {
    if (state.pendingResponseQueue.length > 0) return
    if (ctx.endPhaseSkill) advanceTurnImpl(state)
    else if (ctx.prepSkill) continuePrepImpl(state)
}

/** 拥有“设伏”的武将：程昱版在前 */
export const SHEFU_SKILL_IDS = ['chengyu_shefu', 'lvboshe_shefu', 'chengong_sp_shefu', 'chengyu_sp_shefu'] as const
export type ShefuSkillId = (typeof SHEFU_SKILL_IDS)[number]

/** 该武将拥有的设伏技能 id（没有则 undefined） */
export function shefuSkillIdOf(general: GeneralInstance | undefined): ShefuSkillId | undefined {
    if (!general?.alive) return undefined
    if (hasSkill(general, 'chengyu_shefu')) return 'chengyu_shefu'
    if (hasSkill(general, 'chengyu_sp_shefu')) return 'chengyu_sp_shefu'
    if (hasSkill(general, 'lvboshe_shefu')) return 'lvboshe_shefu'
    if (hasSkill(general, 'chengong_sp_shefu')) return 'chengong_sp_shefu'
    return undefined
}

/** 程昱版：记录牌名匹配、令无效后摸一张牌 */
const isNameShefu = (skillId: string): boolean => skillId === 'chengyu_shefu'

/** 仅记录牌名的“伏兵”用虚拟卡占位，不进入任何实体牌流程 */
const SHEFU_MARK_PREFIX = 'shefu-mark:'
export function isShefuMarkCard(card: Card | undefined): boolean {
    return !!card && card.id.startsWith(SHEFU_MARK_PREFIX)
}
function makeNameMarkCard(name: string): Card {
    return {
        id: `${SHEFU_MARK_PREFIX}${name}`,
        suit: CardSuit.SPADE,
        value: 1,
        category: CardCategory.BASIC,
        name: name as Card['name'],
        virtual: true,
    }
}

/** 牌的颜色（红 / 黑）；无花色的虚拟牌返回 undefined */
function cardColorOf(card: Card): 'red' | 'black' | undefined {
    if (card.suit === CardSuit.HEART || card.suit === CardSuit.DIAMOND) return 'red'
    if (card.suit === CardSuit.SPADE || card.suit === CardSuit.CLUB) return 'black'
    return undefined
}

/** ☆设伏的匹配口径：颜色与类别均相同 */
function commonShefuMatches(fubingCard: Card, used: Card): boolean {
    const color = cardColorOf(fubingCard)
    return !!color && color === cardColorOf(used) && fubingCard.category === used.category
}

/** 程昱版可记录的全部非装备牌牌名（EX 锦囊【以逸待劳】【调虎离山】不进设伏牌名池） */
const NON_EQUIP_NAMES: string[] = [
    ...Object.values(BasicCardName),
    ...Object.values(TrickCardName),
].map(String).filter(name => !isExTrickName(name))

/** 程昱版可记录的牌名（非装备） */
const NAME_OPTIONS: { action: string; label: string }[] = NON_EQUIP_NAMES.map(name => ({
    action: name,
    label: cardNameOf(name),
}))

/**
 * 扣置“伏兵”的询问。
 * 结束阶段、请君（吕伯奢）的“发动设伏”、莽伏（SP陈宫）的“发动等量次设伏”都走这里；
 * count > 1 时每扣置一张会再询问一次。
 */
export function askShefuPlace(
    state: GameState,
    general: GeneralInstance,
    opts: { skillId?: ShefuSkillId; count?: number; resume?: 'end' | 'prep' } = {},
): boolean {
    if (!general?.alive) return false
    const skillId = opts.skillId ?? shefuSkillIdOf(general)
    if (!skillId) return false
    const nameShefu = isNameShefu(skillId)
    const handCount = general.hand.length
    const equipCount = Object.values(general.equip).filter(Boolean).length
    // 程昱版只记录牌名，不需要扣置牌；☆设伏要扣置手牌或装备
    if (!nameShefu && handCount + equipCount === 0) return false
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId, skillName: '设伏',
            description: nameShefu
                ? '记录一个非装备牌的牌名，称为“伏兵”'
                : '扣置一张牌称为“伏兵”：其他角色于你的回合外使用手牌时，可移去一张颜色与类别均相同的“伏兵”令其无效',
            ...(nameShefu ? { options: NAME_OPTIONS } : {}),
            shefuSkillId: skillId,
            fubingCount: Math.max(1, opts.count ?? 1),
            ...(opts.resume === 'prep' ? { prepSkill: true } : { endPhaseSkill: true }),
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【设伏】`)
    return true
}

/** 找到一张能令此牌无效的“伏兵” */
function findNegateIndex(
    skillId: ShefuSkillId,
    fubing: { card: Card; name: string }[],
    used: Card,
): number {
    if (isNameShefu(skillId)) return fubing.findIndex((f) => f.name === String(used.name))
    return fubing.findIndex((f) => commonShefuMatches(f.card, used))
}

/**
 * 非统一用牌入口（乱武 / 借刀杀人）触发的设伏：放弃或无效后由 autoExecute 续接原流程。
 * 这些入口没有可重放的 IntentUseCard，只能把结算所需的编号带在 context 里。
 */
export type ShefuResume = ShefuResumeContext

/**
 * 其他角色使用牌时的设伏询问（由 card-use.ts 的 shefuNegateApplies 钩子委托）。
 * 返回 true 表示本次用牌已被扣住，等设伏的响应处理完再继续。
 */
export function shefuNegateOnUse(
    state: GameState,
    user: GeneralInstance,
    card: Card,
    useData: IntentUseCard,
): boolean {
    return enqueueNegatePrompt(state, user, card, useData, undefined)
}

/** 乱武 / 借刀杀人等入口：放弃时把 resume 交给 autoExecute 续接 */
export function shefuNegateOnUseWithResume(
    state: GameState,
    user: GeneralInstance,
    card: Card,
    resume: ShefuResume,
): boolean {
    return enqueueNegatePrompt(state, user, card, undefined, resume)
}

function enqueueNegatePrompt(
    state: GameState,
    user: GeneralInstance,
    card: Card,
    useData: IntentUseCard | undefined,
    resume: ShefuResume | undefined,
): boolean {
    const userIdx = indexOfGeneral(state, user)
    // ☆设伏只对“使用手牌”生效；程昱版任何用牌都能响应
    const fromHand = user.hand.some((c) => c.id === card.id)
    for (const owner of state.generals) {
        if (!owner.alive || owner === user) continue
        // “你的回合外”：判定的是设伏拥有者自己的回合，而不是用牌者的回合
        if (state.activeGeneralIndex === indexOfGeneral(state, owner)) continue
        const skillId = shefuSkillIdOf(owner)
        if (!skillId) continue
        if (!isNameShefu(skillId) && !fromHand) continue
        const fubing = owner.fubing ?? []
        if (findNegateIndex(skillId, fubing, card) < 0) continue
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: indexOfGeneral(state, owner),
            context: {
                skillId: `${skillId}_negate`, skillName: '设伏',
                description: isNameShefu(skillId)
                    ? `移去一张“伏兵”，令【${getGeneralName(user)}】使用的${cardFullName(card)}无效，然后摸一张牌`
                    : `移去一张颜色与类别均与${cardFullName(card)}相同的“伏兵”，令其无效`,
                // 匹配所需的牌信息要随询问带过去（结算时原牌对象可能已经不在原处）
                shefuSuit: card.suit,
                shefuCategory: card.category,
                shefuUserIndex: userIdx,
                shefuCardId: card.id,
                shefuName: String(card.name),
                // 统一用牌入口：放弃时用原始请求重放，否则这张牌会凭空消失
                ...(useData ? { shefuUserId: user.playerId, shefuUseData: useData } : {}),
                // 乱武 / 借刀杀人：用 autoExecute 续接
                ...(resume ? { shefuResume: resume } : {}),
            },
        })
        addLog(state, `【${getGeneralName(owner)}】可发动【设伏】令此牌无效`)
        return true
    }
    return false
}

/** 非统一入口的续接：排在队首，按设伏结果继续原流程 */
function scheduleShefuResume(state: GameState, resume: ShefuResume, negated: boolean): void {
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: resume.userIndex,
        context: {
            skillId: 'shefu_resume',
            autoExecute: true,
            shefuResume: resume,
            shefuNegated: negated,
        },
    })
}

/** 扣置结算：☆设伏记录牌本身（程昱版只记录牌名，走下面的直接记录分支） */
const makePlaceHandler = (id: ShefuSkillId): ResponseHandler => (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const cardIds = [...new Set((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : []))]
        state.pendingResponseQueue.shift()
        if (String(data.action ?? '') === 'decline' || cardIds.length === 0) {
            resumeAfterChain(state, ctx)
            return
        }
        const taken = detachCardFromHandOrEquip(state, general, cardIds[0])
        if ('error' in taken) {
            resumeAfterChain(state, ctx)
            return
        }
        general.fubing = [...(general.fubing ?? []), { card: taken, name: '' }]
        // 扣置的牌不公开
        addLog(state, `【${getGeneralName(general)}】【设伏】扣置${cardFullName(taken)}为“伏兵”`, undefined, general.playerId)
        // 莽伏（SP陈宫）的“发动等量次设伏”
        const remain = ((ctx.fubingCount as number) ?? 1) - 1
        if (remain > 0) {
            askShefuPlace(state, general, {
                skillId: id, count: remain,
                resume: ctx.prepSkill ? 'prep' : 'end',
            })
        } else {
            resumeAfterChain(state, ctx)
        }
}
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'lvboshe_shefu', makePlaceHandler('lvboshe_shefu'))
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'chengong_sp_shefu', makePlaceHandler('chengong_sp_shefu'))
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'chengyu_sp_shefu', makePlaceHandler('chengyu_sp_shefu'))

/** 令此牌无效的结算（两版共用；程昱版额外摸一张牌） */
const makeNegateHandler = (id: ShefuSkillId): ResponseHandler => (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        state.pendingResponseQueue.shift()
        const useData = ctx.shefuUseData as IntentUseCard | undefined
        const resume = ctx.shefuResume as ShefuResume | undefined
        if (String(data.action ?? '') !== 'confirm') {
            // 乱武 / 借刀杀人：按原流程续接（牌还在手里）
            if (resume) {
                scheduleShefuResume(state, resume, false)
                return
            }
            // 放弃：用原始请求重放这次用牌，否则这张牌会凭空消失
            if (useData) {
                resumeUseImpl(state, ctx.shefuUserId as string, {
                    ...useData,
                    extra: { ...(useData.extra ?? {}), shefuChecked: true },
                })
            }
            return
        }
        const used = {
            suit: ctx.shefuSuit as CardSuit,
            category: ctx.shefuCategory as CardCategory,
            name: String(ctx.shefuName),
        } as Card
        const fubing = general.fubing ?? []
        const idx = findNegateIndex(id, fubing, used)
        if (idx < 0) return
        const removed = fubing[idx]
        general.fubing = fubing.filter((_, i) => i !== idx)
        // 程昱版“伏兵”只是记录牌名，没有实体牌可进弃牌堆
        if (!isNameShefu(id)) enterDiscardPile(state, removed.card)
        const user = state.generals[ctx.shefuUserIndex as number]
        if (user?.alive) {
            const cardIdx = user.hand.findIndex((c) => c.id === (ctx.shefuCardId as string))
            if (cardIdx >= 0) {
                enterDiscardPile(state, user.hand.splice(cardIdx, 1)[0])
            }
        }
        if (isNameShefu(id)) {
            drawShefu(state, general, 1)
            addLog(state, `【${getGeneralName(general)}】发动【设伏】，移去“伏兵”令此牌无效并摸一张牌`)
        } else {
            addLog(state, `【${getGeneralName(general)}】发动【设伏】，移去颜色与类别相同的“伏兵”令此牌无效`)
        }
        // 乱武 / 借刀杀人：牌已被无效并弃置，只推进原流程的收尾
        if (resume) scheduleShefuResume(state, resume, true)
}
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'chengyu_shefu_negate', makeNegateHandler('chengyu_shefu'))
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'chengyu_sp_shefu_negate', makeNegateHandler('chengyu_sp_shefu'))
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'lvboshe_shefu_negate', makeNegateHandler('lvboshe_shefu'))
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'chengong_sp_shefu_negate', makeNegateHandler('chengong_sp_shefu'))

/** 程昱：记录一个非装备牌的牌名作为“伏兵”（不扣置手牌） */
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'chengyu_shefu', (state, general, pending, data) => {
    const action = data.action as string | undefined
    const cyCtx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    if (!action || action === 'decline' || action === 'confirm' || !NON_EQUIP_NAMES.includes(action)) {
        resumeAfterChain(state, cyCtx)
        return
    }
    general.fubing = [...(general.fubing ?? []), { card: makeNameMarkCard(action), name: action }]
    // 记录的牌名是仅程昱可见的私密信息，只写入其私有日志
    addLog(state, `【${getGeneralName(general)}】【设伏】记录牌名${cardDisplayName({ name: action } as Card)}为“伏兵”`, undefined, general.playerId)
    resumeAfterChain(state, cyCtx)
})

/** ☆设伏：确认后直接选一张牌扣置 */
const makeCommonConfirmHandler = (id: ShefuSkillId): ResponseHandler => (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') !== 'confirm') {
        resumeAfterChain(state, ctx)
        return
    }
    // 续接口径要一路带到扣置结算，否则扣完的最后一张不知道该回结束阶段还是准备阶段
    askShefuPickCard(state, general, id, '扣置一张牌，称为“伏兵”', {
        fubingCount: (ctx.fubingCount as number) ?? 1,
        prepSkill: ctx.prepSkill,
        endPhaseSkill: ctx.endPhaseSkill,
    })
}
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'lvboshe_shefu', makeCommonConfirmHandler('lvboshe_shefu'))
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'chengong_sp_shefu', makeCommonConfirmHandler('chengong_sp_shefu'))
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'chengyu_sp_shefu', makeCommonConfirmHandler('chengyu_sp_shefu'))

// ── 贲育（SP程昱）：受到伤害后按伤害来源手牌数摸牌 / 封技能 / 弃牌并反伤 ──
registerDamageAftershock('afterDamageSettled', 90, ({ state, attacker, target }) => {
    if (!attacker || !hasSkill(target, 'chengyu_sp_benyu')) return
    const byX = attacker.hand.length
    // 受伤后的贲育询问立即结算（原 false 会把询问压到群伤余下目标之后）
    if (target.hand.length < byX) {
        askSkill(state, target, 'chengyu_sp_benyu_draw', '贲育',
            `将手牌摸至${byX}张`, { chengyu_benyu_attackerHandCount: byX }, true)
    } else if (target.hand.length === byX) {
        askSkill(state, target, 'chengyu_sp_benyu_seal', '贲育',
            `令【${getGeneralName(attacker)}】所有技能无效直至本回合结束`,
            { chengyu_benyu_attackerHandCount: byX, chengyu_benyu_sourceIndex: indexOfGeneral(state, attacker) }, true)
    } else {
        askSkill(state, target, 'chengyu_sp_benyu_discard', '贲育',
            `将手牌数调整至${byX}张（弃置${target.hand.length - byX}张），对【${getGeneralName(attacker)}】造成1点伤害`,
            { chengyu_benyu_attackerHandCount: byX, chengyu_benyu_sourceIndex: indexOfGeneral(state, attacker) }, true)
    }
})
