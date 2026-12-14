/**
 * 合法动作全枚举：把「引擎此刻真的会接受的动作」列出来，用来对照 AI 的报价表。
 *
 * 存在的理由（决策 A/B 的局限 3）：那把尺子只在报价表内部比较候选，
 * 「规则层根本没报价的动作」在它的视野之外——补 `act` 补不掉这一层，因为那些动作
 * 连候选都不是。只有把「能出」变成可枚举，「没考虑」才成为可测量的事实。
 *
 * 口径与边界：
 * - 牌：`cardUseInfo().usable` 即「引擎此刻接受」，与 AI 的 `use()` 是同一层判定；
 * - 技能：`skillUseInfo()` 只判持有、次数与失效，判不了目标与牌耗，所以再用
 *   `applyPlayAction` 在克隆局面上真发一次——走通才算合法，走不通就不报（宁可漏报不误报）；
 * - 每个 cardId / skillId 只出一条，目标取代表值：本文件回答「这张牌 / 这个技能
 *   有没有进候选表」，不回答「该打谁」，所以目标维度不参与对照。
 *
 * 它产出的是**候选清单，不是错手清单**：一张牌「能出但不该出」（手牌溢出时喝酒之类）
 * 也会出现在这里。要判它该不该出，得把这条动作并进决策 A/B 的候选池再比一次。
 */
import type { GameState } from 'sgsoffline-shared'
import { getActiveGeneral } from './game-state'
import { cardUseInfo, skillUseInfo } from './legal-actions'
import { applyPlayAction, cloneGameState, type PlayAction } from './ai-sim'
import { getGeneralById } from './generals'
import type { PlayTrace } from './local-ai-play'

/** 一条「引擎此刻接受」的动作，`id` 是牌 id 或技能 id，`label` 是可读名（牌名 / 技能 id） */
export interface LegalPlayAction {
    kind: 'card' | 'skill'
    id: string
    label: string
    act: PlayAction
}

/**
 * 出牌者可执行的动作全集（不含 PASS）。报价表之外的补充候选由它提供。
 *
 * `perTarget`：默认每张牌只出一条（目标取合法列表首个），用于「这类动作有没有进候选表」的统计；
 * 置真时每个合法目标各出一条，供决策 A/B 把「对谁用」也纳入比较——否则
 * 【过河拆桥】会被固定成打 `targets[0]`（很可能是自己人），给出的是「打队友很差」这种无意义结论。
 */
export function enumeratePlayActions(
    state: GameState,
    playerId: string,
    perTarget = false,
): LegalPlayAction[] {
    const active = getActiveGeneral(state)
    if (!active || active.playerId !== playerId) return []
    const out: LegalPlayAction[] = []
    for (const card of active.hand) {
        const info = cardUseInfo(state, playerId, card.id)
        if (!info.usable) continue
        const targetSets = perTarget
            ? (info.targets.length > 0 ? info.targets.map((index) => [index]) : [[]])
            : [info.targets.length > 0 ? [info.targets[0]] : []]
        for (const targetIndices of targetSets) {
            out.push({
                kind: 'card', id: card.id, label: card.name,
                act: { kind: 'card', cardId: card.id, targetIndices },
            })
        }
    }
    // 技能按武将定义 + 已获得技能去重；形态合成的伪 id 查不到定义也无妨，
    // 它们本来就得靠技能分支自己把关（与 skillUseInfo 的注释同口径）。
    const skillIds = new Set<string>()
    for (const skill of getGeneralById(active.generalId)?.skills ?? []) skillIds.add(skill.id)
    for (const id of active.acquiredSkills ?? []) skillIds.add(id)
    for (const skillId of skillIds) {
        if (!skillUseInfo(state, active, skillId).usable) continue
        const act: PlayAction = { kind: 'skill', skillId, targetIndices: [], cardIds: [] }
        const probe = cloneGameState(state)
        if (!probe) continue
        if (!applyPlayAction(probe, playerId, act)) continue
        out.push({ kind: 'skill', id: skillId, label: skillId, act })
    }
    return out
}

/** 报价表里出现过的牌 / 技能 id：`act` 缺失的候选看不见，所以这里只认带 act 的 */
export function quotedPlayIds(trace: PlayTrace): { cardIds: Set<string>; skillIds: Set<string> } {
    const cardIds = new Set<string>()
    const skillIds = new Set<string>()
    for (const candidate of trace.candidates) {
        const act = candidate.act
        if (!act) continue
        if (act.kind === 'card') cardIds.add(act.cardId)
        else skillIds.add(act.skillId)
    }
    return { cardIds, skillIds }
}

/**
 * 报价表漏掉的动作：引擎接受、但报价表里没有任何一条候选用到**同类动作**。
 *
 * 对照按牌名 / 技能 id，不按牌 id：手里两张【杀】时 AI 只会报一条 `slash`，
 * 用哪张是执行细节——按 id 对照会把另一张杀报成「漏报价」，实测让 8 局里
 * 出现 196 条这种假信号，把真正的漏报全淹了。
 * 所以这里查的是「这类牌 / 这个技能压根没被考虑过」，不是「同一张牌有没有被选」。
 *
 * **这是宽口径清单，不是错手清单。** 引擎准入比 AI 的策略门槛宽，所以它必然混进
 * 「能出但不该出」：只能打队友的【杀】、次数已用满的技能、手牌溢出时才该喝的【酒】。
 * 实测 8 局 532 个出牌决策里 345 个都"有漏"，比例本身没有意义。
 * 它的用途是给决策 A/B（`--include-legal`）挑候选；判「值不值得」只能靠推演。
 */
export function legalGap(
    trace: PlayTrace,
    actions: LegalPlayAction[],
    labelOfCard: (cardId: string) => string | undefined,
): LegalPlayAction[] {
    const quoted = quotedPlayIds(trace)
    const quotedCardLabels = new Set<string>()
    for (const id of quoted.cardIds) {
        const label = labelOfCard(id)
        if (label) quotedCardLabels.add(label)
    }
    return actions.filter((action) => action.kind === 'card'
        ? !quotedCardLabels.has(action.label)
        : !quoted.skillIds.has(action.id))
}
