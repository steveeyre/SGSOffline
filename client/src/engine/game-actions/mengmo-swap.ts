import { enterDiscardPile } from './card-loss-hooks'
/**
 * 盟谟（SP鲁肃）的「弃至等量 + 换区域」这一半。
 *
 * 为什么单独成文件：`respond-batch.ts` 要在无懈窗口里直接调用它（视为使用【无懈可击】之后
 * 同步弃至等量并交换），而 `respond-batch.ts` 原本就与各技能包互相 import；把这段逻辑塞进
 * `lusu-sp-skills.ts` 会让 respond-batch → lusu-sp → registry 形成新的循环，
 * 表现为模块初始化顺序变化后 `takeJianmieColor is not defined` 这类与技能无关的报错。
 * 这个文件只依赖 game-state / generals，不 import 任何技能包，放在依赖链最底端。
 *
 * 弃牌由调用方显式传入牌 id：人类玩家在无懈面板里自选，AI 在运行期 AI 计算低价值牌。
 * 引擎只负责校验数量/归属，未传或不合法一律报错，不再按点数自动代弃。
 */
import type { Card, GameState, GeneralInstance } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'

/** 交换双方手牌、装备区与判定区（“区域内”按标准术语含判定区） */
export function swapAreas(state: GameState, a: GeneralInstance, b: GeneralInstance): void {
    const handA = a.hand
    a.hand = b.hand
    b.hand = handA
    const equipA = a.equip
    a.equip = b.equip
    b.equip = equipA
    const judgeA = a.judgeZone ?? []
    a.judgeZone = b.judgeZone ?? []
    b.judgeZone = judgeA
    addLog(state, `【${getGeneralName(a)}】【盟谟】与【${getGeneralName(b)}】交换手牌、装备区与判定区`)
}

/**
 * 校验盟谟的弃牌选择。
 * @returns 选中的牌（按传入顺序）；不合法时返回 `{ error }`（不修改任何状态）。
 */
export function validateMengmoDiscard(
    a: GeneralInstance,
    b: GeneralInstance,
    cardIds: string[] | undefined,
): Card[] | { error: string } {
    const excess = a.hand.length - b.hand.length
    const ids = cardIds ?? []
    if (excess <= 0) {
        if (ids.length > 0) return { error: '【盟谟】当前手牌无需弃置' }
        return []
    }
    if (ids.length !== excess) {
        return { error: `【盟谟】请选择弃置 ${excess} 张手牌，与目标手牌等量` }
    }
    if (new Set(ids).size !== ids.length) return { error: '【盟谟】不能重复选择同一张牌' }
    const picked: Card[] = []
    for (const id of ids) {
        const card = a.hand.find(c => c.id === id)
        if (!card) return { error: '【盟谟】选择的牌不在手牌中' }
        picked.push(card)
    }
    return picked
}

/** 弃手牌至与目标等量，然后与其交换手牌、装备区与判定区。弃哪些牌必须由调用方明确传入。 */
export function applyMengmoSwap(
    state: GameState,
    a: GeneralInstance,
    b: GeneralInstance,
    cardIds?: string[],
): { error: string } | void {
    const picked = validateMengmoDiscard(a, b, cardIds)
    if (!Array.isArray(picked)) return picked
    const excess = a.hand.length - b.hand.length
    if (picked.length > 0) {
        for (const card of picked) {
            const i = a.hand.findIndex(c => c.id === card.id)
            if (i >= 0) enterDiscardPile(state, a.hand.splice(i, 1)[0])
        }
        addLog(state, `【${getGeneralName(a)}】【盟谟】弃置 ${excess} 张手牌，与【${getGeneralName(b)}】手牌等量`)
    }
    swapAreas(state, a, b)
}