/**
 * 阮籍（第三十四批，2026-12-16）。3 体力 · 魏 · 男。
 *
 * 同醉：其他角色使用仅指定自己为目标的基本牌或普通锦囊牌时，你可以翻面并成为此牌的额外目标。
 * 咏怀：你仅成为过一张牌的目标的回合结束时，你可以视为使用一张与该牌牌名字数和为 5 的
 *   基本牌或普通锦囊牌；若你不处于【酒】状态，以此法使用的牌仅对一个目标生效。
 *
 * 口径（用户未逐条确认时的默认实现，均按技能字面取最直接的解释）：
 * - 同醉「仅指定自己为目标」= 基本牌【桃】/【酒】，或普通锦囊里目标恰为使用者一人的牌
 *   （【无中生有】/ 仅指定自己的【铁索连环】/ 对自己的【火攻】）。群体锦囊天然波及其他角色，不在内。
 * - 同醉的「额外目标」= 阮籍完整吃一次该牌的效果：
 *   桃→回复 1 点体力；酒→进入【酒】状态；无中生有→摸两张牌；
 *   铁索连环 / 火攻→以阮籍为唯一目标单独再结算一次（各自有无懈窗口）。
 * - 咏怀的触发统计：任意角色的回合结束时检查；本回合内「以阮籍为目标的牌」按牌 id 去重后恰为 1 张即可
 *   （含阮籍自己对自己用的【桃】/【酒】）。记账见 target-registry.ts 的 noteTargetedCardRecord。
 * - 咏怀非【酒】状态「仅对一个目标生效」：群体锦囊（南蛮 / 万箭 / 桃园 / 五谷）仍可选，
 *   但只对选定的 1 名角色生效（aoeExclude 排除其余）；处于【酒】状态则按原牌正常展开多目标。
 *   【铁索连环】本身是 1-2 目标牌，这里统一按 1 名目标使用（两种状态下都合法）。
 * - 咏怀的牌名候选按「牌名字数之和 = 5」：1 字牌（杀）配 4 字锦囊、4 字牌配 1 字牌（杀 / 桃 / 酒）；
 *   2 字牌（决斗 / 火攻）需要 3 字牌，牌库里没有 3 字牌，因此无候选。
 * - 阮籍未附原画、用户未给体力势力，取官方口径 3 体力 · 魏 · 男。
 */
import {
    BasicCardName,
    Card,
    CardCategory,
    CardSuit,
    GameState,
    GeneralInstance,
    ResponseType,
    TrickCardName,
    TrickType,
} from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { cardFullName, cardNameOf } from '../card-utils'
import { cardNameLengthOf } from '../card-name-length'
import { quoteVirtualUse } from '../legal-actions'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { registerCardUseInterceptHook } from './card-use-intercept'
import { registerAutoExecute } from './auto-execute'
import { hasSkill, indexOfGeneral, recoverHp, virtualCardRegistry } from './base'
import { drawForGeneral } from './damage'
import { targetedCardNamesThisTurn } from './target-registry'

export interface RuanjiSkillDeps {
    dispatchCardUse: typeof import('./card-play').dispatchCardUse
    handleTrickCard: typeof import('./card-play-tricks').handleTrickCard
    advanceTurnGuarded: typeof import('./skill-core').advanceTurnGuarded
    flipGeneral: typeof import('./respond-tail').flipGeneral
}

let deps: RuanjiSkillDeps

export function initRuanjiSkills(d: RuanjiSkillDeps): void {
    deps = d
}

export const TONGZUI = 'ruanji_tongzui'
export const YONGHUAI = 'ruanji_yonghuai'

const ASK_TONGZUI = 'ruanji_tongzui'
const TONGZUI_EXTRA = 'ruanji_tongzui_extra'
const ASK_YONGHUAI = 'ruanji_yonghuai'
const ASK_YONGHUAI_TARGET = 'ruanji_yonghuai_target'
const YONGHUAI_FINISH = 'ruanji_yonghuai_finish'

const ctxOf = (pending: unknown): Record<string, unknown> =>
    ((pending as { context?: unknown }).context ?? {}) as Record<string, unknown>

// ─────────────────────────────────────────────────────────────
// 同醉（其他角色使用仅指定自己为目标的牌时）
// ─────────────────────────────────────────────────────────────

function tongzuiRuanji(state: GameState): GeneralInstance | undefined {
    return state.generals.find((g) => g.alive && hasSkill(g, TONGZUI))
}

/** 成为额外目标是否有实际收益（决定「发动」与「不发动」哪个排在前面，AI 取第一项） */
function tongzuiBeneficial(ruanji: GeneralInstance, card: Card): boolean {
    if (card.name === BasicCardName.PEACH) return ruanji.hp < ruanji.maxHp
    if (card.name === BasicCardName.WINE) return ruanji.wineDrunk !== true
    return true
}

function isSelfOnlyUse(card: Card, general: GeneralInstance, targets: GeneralInstance[]): boolean {
    if (card.category === CardCategory.BASIC) {
        const nativeSelf = card.name === BasicCardName.PEACH || card.name === BasicCardName.WINE
        return nativeSelf && (targets.length === 0 || (targets.length === 1 && targets[0] === general))
    }
    if (card.category === CardCategory.TRICK && card.trickType === TrickType.INSTANT) {
        return targets.length === 1 && targets[0] === general
    }
    return false
}

registerCardUseInterceptHook((state, general, card, _cardIdx, targets, extra) => {
    if (extra && extra.__ruanjiTongzuiResume) return false
    const ruanji = tongzuiRuanji(state)
    if (!ruanji || ruanji === general) return false
    if (!isSelfOnlyUse(card, general, targets)) return false
    // 火攻：额外目标须有手牌，否则结算必然失败，不必问
    if (card.name === TrickCardName.FIRE_ATTACK && ruanji.hand.length === 0) return false
    const beneficial = tongzuiBeneficial(ruanji, card)
    const rjIdx = indexOfGeneral(state, ruanji)
    const issue: { action: string; label: string }[] = beneficial
        ? [{ action: 'confirm', label: '翻面并成为此牌的额外目标' }, { action: 'decline', label: '不发动' }]
        : [{ action: 'decline', label: '不发动' }, { action: 'confirm', label: '翻面并成为此牌的额外目标' }]
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: rjIdx,
        context: {
            skillId: ASK_TONGZUI, skillName: '同醉',
            description: `【${getGeneralName(general)}】使用${cardFullName(card)}：翻面并成为此牌的额外目标`,
            options: issue,
            ruanjiTongzuiCardId: card.id,
            ruanjiTongzuiCardName: String(card.name),
            ruanjiTongzuiUserIndex: indexOfGeneral(state, general),
            ruanjiTongzuiRuanjiIndex: rjIdx,
            ruanjiTongzuiExtra: (extra ?? {}) as Record<string, unknown>,
        },
    })
    addLog(state, `【${getGeneralName(ruanji)}】可发动【同醉】`)
    return true
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_TONGZUI, ((state, _general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = ctxOf(pending)
    const rjIdx = Number(ctx.ruanjiTongzuiRuanjiIndex ?? -1)
    const userIdx = Number(ctx.ruanjiTongzuiUserIndex ?? -1)
    const ruanji = state.generals[rjIdx]
    const user = state.generals[userIdx]
    const cardId = String(ctx.ruanjiTongzuiCardId ?? '')
    const extra = (ctx.ruanjiTongzuiExtra as Record<string, unknown> | undefined) ?? {}
    if (!user) return
    const handIdx = user.hand.findIndex((c) => c.id === cardId)
    const card = handIdx >= 0 ? user.hand[handIdx] : state.discard.find((c) => c.id === cardId)
    if (!card) return
    const confirm = String(data.action ?? '') === 'confirm'
    if (confirm && ruanji?.alive && hasSkill(ruanji, TONGZUI)) {
        deps.flipGeneral(state, ruanji, '同醉')
        addLog(state, `【${getGeneralName(ruanji)}】发动【同醉】，翻面并成为${cardFullName(card)}的额外目标`)
        // 额外目标的结算排在本次用牌之后：先压入队尾的自动结算，再续跑原牌
        // （原牌自己的无懈 / 闪询问都是 unshift 到队首，会排在这条之前）。
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: rjIdx,
            context: {
                autoExecute: true,
                skillId: TONGZUI_EXTRA,
                ruanjiTongzuiCardId: cardId,
                ruanjiTongzuiCardName: String(card.name),
                ruanjiTongzuiUserIndex: userIdx,
                ruanjiTongzuiRuanjiIndex: rjIdx,
                ruanjiTongzuiExtra: extra,
            },
        })
    }
    deps.dispatchCardUse(state, user, card, handIdx, [user], { ...extra, __ruanjiTongzuiResume: true })
}) as ResponseHandler)

registerAutoExecute(TONGZUI_EXTRA, (state, _general, _pending, ctx) => {
    const raw = ctx as unknown as Record<string, unknown>
    const rjIdx = Number(raw.ruanjiTongzuiRuanjiIndex ?? -1)
    const userIdx = Number(raw.ruanjiTongzuiUserIndex ?? -1)
    const ruanji = state.generals[rjIdx]
    const user = state.generals[userIdx]
    const name = String(raw.ruanjiTongzuiCardName ?? '')
    const cardId = String(raw.ruanjiTongzuiCardId ?? '')
    if (!ruanji?.alive || !hasSkill(ruanji, TONGZUI)) return
    const rjName = getGeneralName(ruanji)
    if (name === BasicCardName.PEACH) {
        if (ruanji.hp < ruanji.maxHp) recoverHp(state, ruanji, 1)
        addLog(state, `【${rjName}】【同醉】成为【桃】的额外目标，回复1点体力`)
        return
    }
    if (name === BasicCardName.WINE) {
        ruanji.wineDrunk = true
        addLog(state, `【${rjName}】【同醉】成为【酒】的额外目标，进入【酒】状态`)
        return
    }
    if (name === TrickCardName.DRAW_TWO) {
        const drawn = drawForGeneral(state, ruanji, 2)
        ruanji.hand.push(...drawn)
        addLog(state, `【${rjName}】【同醉】成为【无中生有】的额外目标，摸${drawn.length}张牌`)
        return
    }
    // 铁索连环 / 火攻：以阮籍为唯一目标，再用同一张牌单独结算一次
    const card = state.discard.find((c) => c.id === cardId)
    if (!card || !user?.alive) return
    const extra = (raw.ruanjiTongzuiExtra as Record<string, unknown> | undefined) ?? {}
    const outcome = deps.handleTrickCard(state, user, card, -1, [ruanji], {
        ...extra,
        __ruanjiTongzuiResume: true,
        __sheyanSecond: true,
        __sheyanAdded: true,
    })
    if (outcome && 'error' in outcome) addLog(state, `【同醉】${outcome.error}`)
})

// ─────────────────────────────────────────────────────────────
// 咏怀（仅成为过一张牌的目标的回合结束时）
// ─────────────────────────────────────────────────────────────

/** 咏怀可选的牌名（基本牌 + 普通锦囊中可主动使用且非响应专用的牌） */
const YONGHUAI_NAMES: readonly string[] = [
    BasicCardName.ATTACK, BasicCardName.PEACH, BasicCardName.WINE,
    TrickCardName.DUEL, TrickCardName.FIRE_ATTACK,
    TrickCardName.DISMANTLE, TrickCardName.STEAL, TrickCardName.DRAW_TWO,
    TrickCardName.BARBARIANS, TrickCardName.ARROWS,
    TrickCardName.PEACH_GARDEN, TrickCardName.HARVEST, TrickCardName.IRON_CHAIN,
]

/** 需要「选 1 名生效目标」的群体锦囊（咏怀非【酒】状态把整张牌收敛到一个人身上） */
const YONGHUAI_AOE_NAMES: readonly string[] = [
    TrickCardName.BARBARIANS, TrickCardName.ARROWS,
    TrickCardName.PEACH_GARDEN, TrickCardName.HARVEST,
]

function makeYonghuaiCard(state: GameState, owner: GeneralInstance, name: string): Card {
    const idx = indexOfGeneral(state, owner)
    const seq = (state.log?.length ?? 0)
    const id = `ruanji_yonghuai_${state.turnSerial ?? 0}_${seq}_${idx}_${name}`
    const isBasic = name === BasicCardName.ATTACK || name === BasicCardName.PEACH || name === BasicCardName.WINE
    const vc: Card = isBasic
        ? {
            id, suit: CardSuit.NONE, value: 1, category: CardCategory.BASIC,
            name: name as BasicCardName, nature: 'normal', virtual: true,
        }
        : {
            id, suit: CardSuit.NONE, value: 1, category: CardCategory.TRICK,
            name: name as TrickCardName, trickType: TrickType.INSTANT, virtual: true,
        }
    virtualCardRegistry.set(id, vc)
    return vc
}

/**
 * 回合结束（finishTurnMeta 末尾、advanceAfterTurn 之前）检查咏怀。
 * 返回 true 表示已发出询问（或已排收尾），调用方停止推进。
 */
export function maybeRuanjiYonghuaiEnd(state: GameState): boolean {
    const ruanji = state.generals.find((g) => g.alive && hasSkill(g, YONGHUAI))
    if (!ruanji) return false
    if (ruanji.yonghuaiAskedTurn === state.turnSerial) return false
    const names = targetedCardNamesThisTurn(state, ruanji)
    if (names.length !== 1) return false
    const targetName = names[0]
    const targetLen = cardNameLengthOf(targetName)
    ruanji.yonghuaiAskedTurn = state.turnSerial
    const ownerIdx = indexOfGeneral(state, ruanji)
    const options: { action: string; label: string }[] = []
    for (const nm of YONGHUAI_NAMES) {
        if (cardNameLengthOf(nm) + targetLen !== 5) continue
        const vc = makeYonghuaiCard(state, ruanji, nm)
        const info = quoteVirtualUse(state, ruanji, vc)
        if (!info.usable) {
            virtualCardRegistry.delete(vc.id)
            continue
        }
        options.push({ action: `use:${nm}`, label: `视为使用【${cardNameOf(nm)}】` })
    }
    if (options.length === 0) return false
    options.push({ action: 'decline', label: '不发动' })
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: ownerIdx,
        context: {
            skillId: ASK_YONGHUAI, skillName: '咏怀',
            description: `你本回合仅成为过【${cardNameOf(targetName)}】的目标：可视为使用一张与它牌名字数和为5的基本牌或普通锦囊牌`,
            options,
            ruanjiYonghuaiOwner: ownerIdx,
            ruanjiYonghuaiTargetName: targetName,
        },
    })
    addLog(state, `【${getGeneralName(ruanji)}】可发动【咏怀】`)
    return true
}

/** 咏怀收尾：等所有询问（目标响应 / 无懈 / 闪）都结算完，再把回合推进接回去 */
function scheduleYonghuaiFinish(state: GameState, ownerIdx: number): void {
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: ownerIdx >= 0 ? ownerIdx : 0,
        context: { autoExecute: true, skillId: YONGHUAI_FINISH, ruanjiYonghuaiOwner: ownerIdx },
    })
}

function executeYonghuaiCard(
    state: GameState,
    owner: GeneralInstance,
    vc: Card,
    targets: GeneralInstance[],
    aoeExclude?: number[],
): void {
    scheduleYonghuaiFinish(state, indexOfGeneral(state, owner))
    if (aoeExclude) owner.aoeExclude = aoeExclude
    const outcome = deps.dispatchCardUse(state, owner, vc, -1, targets)
    if (outcome && 'error' in outcome) {
        if (aoeExclude) owner.aoeExclude = undefined
        addLog(state, `【${getGeneralName(owner)}】【咏怀】不能使用【${cardNameOf(String(vc.name))}】：${outcome.error}`)
    }
}

registerAutoExecute(YONGHUAI_FINISH, (state, general, _pending, ctx) => {
    const raw = ctx as unknown as Record<string, unknown>
    const ownerIdx = Number(raw.ruanjiYonghuaiOwner ?? indexOfGeneral(state, general))
    if (state.pendingResponseQueue.length > 0) {
        // 队列里还有别的询问：排到队尾等它们结算完
        scheduleYonghuaiFinish(state, ownerIdx)
        return
    }
    deps.advanceTurnGuarded(state)
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_YONGHUAI, ((state, _general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = ctxOf(pending)
    const ownerIdx = Number(ctx.ruanjiYonghuaiOwner ?? -1)
    const owner = state.generals[ownerIdx]
    const action = String(data.action ?? '')
    if (!owner?.alive || !hasSkill(owner, YONGHUAI) || !action.startsWith('use:')) {
        scheduleYonghuaiFinish(state, ownerIdx)
        return
    }
    const name = action.slice(4)
    const vc = makeYonghuaiCard(state, owner, name)
    const info = quoteVirtualUse(state, owner, vc)
    if (!info.usable) {
        addLog(state, `【${getGeneralName(owner)}】【咏怀】无法视为使用【${cardNameOf(name)}】：${info.reason ?? ''}`)
        virtualCardRegistry.delete(vc.id)
        scheduleYonghuaiFinish(state, ownerIdx)
        return
    }
    // 群体锦囊：非【酒】状态只对一名选定角色生效；处于【酒】状态按原牌正常展开
    if (YONGHUAI_AOE_NAMES.includes(name) && owner.wineDrunk !== true) {
        const includeSelf = name === TrickCardName.PEACH_GARDEN || name === TrickCardName.HARVEST
        const candidates = state.generals
            .map((g, i) => ({ g, i }))
            .filter(({ g, i }) => g.alive && (includeSelf || i !== ownerIdx))
            .map(({ i }) => i)
        if (candidates.length === 0) {
            virtualCardRegistry.delete(vc.id)
            scheduleYonghuaiFinish(state, ownerIdx)
            return
        }
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_CHOOSE_TARGET,
            targetGeneralIndex: ownerIdx,
            context: {
                skillId: ASK_YONGHUAI_TARGET, skillName: '咏怀',
                description: `为【${cardNameOf(name)}】选择唯一生效的目标（不处于【酒】状态）`,
                candidateIndices: candidates,
                ruanjiYonghuaiOwner: ownerIdx,
                ruanjiYonghuaiCardId: vc.id,
                ruanjiYonghuaiCardName: name,
                ruanjiYonghuaiAoe: true,
            },
        })
        return
    }
    const needsTarget = (vc.category === CardCategory.BASIC && name === BasicCardName.ATTACK)
        || (vc.category === CardCategory.TRICK && !YONGHUAI_AOE_NAMES.includes(name) && info.targets.length > 0)
    if (needsTarget) {
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_CHOOSE_TARGET,
            targetGeneralIndex: ownerIdx,
            context: {
                skillId: ASK_YONGHUAI_TARGET, skillName: '咏怀',
                description: `为【${cardNameOf(name)}】选择目标`,
                candidateIndices: info.targets,
                ruanjiYonghuaiOwner: ownerIdx,
                ruanjiYonghuaiCardId: vc.id,
                ruanjiYonghuaiCardName: name,
            },
        })
        return
    }
    addLog(state, `【${getGeneralName(owner)}】【咏怀】视为使用【${cardNameOf(name)}】`)
    executeYonghuaiCard(state, owner, vc, [])
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ASK_YONGHUAI_TARGET, ((state, _general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = ctxOf(pending)
    const ownerIdx = Number(ctx.ruanjiYonghuaiOwner ?? -1)
    const owner = state.generals[ownerIdx]
    const cid = String(ctx.ruanjiYonghuaiCardId ?? '')
    const cname = String(ctx.ruanjiYonghuaiCardName ?? '')
    const vc = virtualCardRegistry.get(cid)
    if (!owner?.alive || !vc) {
        scheduleYonghuaiFinish(state, ownerIdx)
        return
    }
    const cands = (ctx.candidateIndices as number[] | undefined) ?? []
    const tIdx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    const declined = String(data.action ?? '') === 'decline'
    const target = tIdx === undefined ? undefined : state.generals[tIdx]
    if (declined || tIdx === undefined || !cands.includes(tIdx) || !target?.alive) {
        addLog(state, `【${getGeneralName(owner)}】【咏怀】${declined ? '放弃使用' : '目标无效'}【${cardNameOf(cname)}】`)
        scheduleYonghuaiFinish(state, ownerIdx)
        return
    }
    if (ctx.ruanjiYonghuaiAoe === true) {
        const exclude = state.generals.map((_, i) => i).filter((i) => i !== tIdx)
        addLog(state, `【${getGeneralName(owner)}】【咏怀】视为使用【${cardNameOf(cname)}】（仅对【${getGeneralName(target)}】生效）`)
        executeYonghuaiCard(state, owner, vc, [], exclude)
        return
    }
    addLog(state, `【${getGeneralName(owner)}】【咏怀】视为对【${getGeneralName(target)}】使用【${cardNameOf(cname)}】`)
    executeYonghuaiCard(state, owner, vc, [target])
}) as ResponseHandler)