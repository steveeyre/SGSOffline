/**
 * 【放逐】的两段结算：界曹丕原生，与神司马懿【极略·放逐】共用。
 *
 * 两边只差「谁付代价、技能叫什么」，选项条件与结算本身必须只有一份——
 * 分开写就会出现「界曹丕版能弃牌、神司马懿版弃不了」这种不一致。
 *
 * 选项条件：第二项「弃置 X 张牌并失去 1 点体力」要求目标**牌数够 X**（手牌 + 装备区）。
 * 不够时报出来也只有半份效果（弃到没有就停），等于白送一点体力 —— 所以这一项不隐藏，
 * 但标成 `disabled` 置灰，并写明还差几张（藏起来玩家会以为【放逐】只有摸牌一条路）。
 */
import type { GameState, GeneralInstance, IntentRespond, PendingResponse } from 'sgsoffline-shared'
import { ResponseType } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { indexOfGeneral } from './base'
import { drawForGeneral, loseHp, removeCardFromHandOrEquip } from './damage'
import { pendingCtx } from '../pending-context'

export interface FangzhuOption {
    action: string
    label: string
    disabled?: boolean
    disabledReason?: string
}

/** 目标可用于「弃置」的牌数：手牌 + 装备区 */
export function fangzhuCardCount(general: GeneralInstance): number {
    return (general.hand?.length ?? 0)
        + Object.values(general.equip ?? {}).filter((c) => !!c).length
}

/** 弃 X 张是否付得出（X = 0 时恒成立） */
export function fangzhuDiscardPlayable(general: GeneralInstance, lost: number): boolean {
    return lost <= 0 || fangzhuCardCount(general) >= lost
}

/** 被放逐者的选项：两项都列出来，牌不够 X 时把「弃置」置灰并说明差多少 */
export function fangzhuChoiceOptions(general: GeneralInstance, lost: number): FangzhuOption[] {
    const playable = fangzhuDiscardPlayable(general, lost)
    const short = Math.max(0, lost - fangzhuCardCount(general))
    return [
        { action: 'draw', label: `摸${lost}张牌并翻面` },
        {
            action: 'discard',
            label: `弃置${lost}张牌并失去1点体力`,
            ...(playable ? {} : {
                disabled: true,
                disabledReason: `你的牌不够${lost}张（当前${fangzhuCardCount(general)}张，还差${short}张），无法支付`,
            }),
        },
    ]
}

/** 选项 1：摸 X 张牌并翻面（翻面走调用方注入的 flip，界曹丕要带法恩 / 酒诗③的连带效果） */
export function applyFangzhuDrawFlip(
    state: GameState,
    general: GeneralInstance,
    lost: number,
    flip: (state: GameState, general: GeneralInstance, reason: string) => void,
    sourceName?: string,
): void {
    const drawn = drawForGeneral(state, general, lost)
    general.hand.push(...drawn)
    addLog(state, `【${getGeneralName(general)}】【放逐】摸${drawn.length}张牌并翻面${sourceName ? `（来自【${sourceName}】）` : ''}`)
    flip(state, general, '（放逐）')
}

/** 选项 2：弃置 X 张牌并失去 1 点体力（因玩家自选，这里只落选中的那几张） */
export function applyFangzhuDiscardIds(state: GameState, general: GeneralInstance, cardIds: string[]): number {
    let dropped = 0
    for (const id of cardIds) {
        const removed = removeCardFromHandOrEquip(state, general, id)
        if ('error' in removed) continue
        dropped++
    }
    addLog(state, `【${getGeneralName(general)}】【放逐】弃置${dropped}张牌并失去1点体力`)
    loseHp(state, general, 1)
    return dropped
}

/**
 * X = 发动者的「已损失体力值」。
 *
 * 必须在**作答时**现算，不能沿用在入队时算好的数：界曹丕 / SP曹髦【放逐】挂在伤害结算的
 * `afterHp`，那一刻体力可能已经扣到 0、濒死询问排在它前面——玩家先出桃救回 1 点体力，
 * 再回头点「发动」，此时 X 应当小一圈（例：上限 4、被救回 1 血 → X=3，而不是入队时的 4）。
 */
export function fangzhuLostOf(general: GeneralInstance): number {
    return Math.max(0, general.maxHp - Math.max(0, general.hp))
}

/** 被放逐者可选来弃置的牌：手牌 + 装备区 */
export function fangzhuPickableIds(general: GeneralInstance): string[] {
    return [
        ...(general.hand ?? []).map((c) => c.id),
        ...Object.values(general.equip ?? {}).filter((c) => !!c).map((c) => c!.id),
    ]
}

/**
 * 选项 2 的「弃哪 X 张」交给被放逐者自己点：推一条选牌询问，选完由
 * `resolveFangzhuDiscardPick` 落地。原先是引擎按 lowValueCard 自动代选，
 * 玩家明明该自己决定弃哪几张（换手牌结构 / 保装备都由这一步决定）。
 */
export function pushFangzhuDiscardPick(
    state: GameState,
    victim: GeneralInstance,
    lost: number,
    skillBase: string,
    skillName: string,
): void {
    const candidates = fangzhuPickableIds(victim)
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: indexOfGeneral(state, victim),
        context: {
            skillId: `${skillBase}_discard`,
            skillName,
            description: `选择${lost}张牌弃置（手牌或装备区）`,
            count: lost,
            minCount: lost,
            exactCount: true,
            candidateCardIds: candidates,
            allowEquip: true,
            // 已经选了「弃置 X 张」这一项，就没有「放弃」这条路
            mandatory: true,
            [skillBase.includes('simayi') ? 'simayi_shen_fangzhu_lost' : 'caopi_jie_fangzhu_lost']: lost,
        },
        validCardIds: candidates,
    })
    addLog(state, `【${getGeneralName(victim)}】【${skillName}】选择要弃置的${lost}张牌`)
}

/** 选牌询问的结算：校验张数与归属后照选的牌弃置，再失去 1 点体力 */
export function resolveFangzhuDiscardPick(
    state: GameState,
    general: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    const ctx = pendingCtx(pending)
    const lost = Math.max(0, Number(ctx.count ?? 0))
    const ids = [...new Set((data.cardIds as string[] | undefined)
        ?? (data.cardId ? [data.cardId as string] : []))]
    const owned = new Set(fangzhuPickableIds(general))
    if (!ids.every((id) => owned.has(id))) return { error: '只能弃置自己的牌' }
    // 选了「弃置 X 张」这一项，就必须如数弃掉（付不出时该选项本来就是置灰的）
    if (ids.length !== lost) return { error: `需要选择${lost}张牌弃置` }
    state.pendingResponseQueue.shift()
    applyFangzhuDiscardIds(state, general, ids)
}
