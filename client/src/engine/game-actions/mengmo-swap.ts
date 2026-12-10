/**
 * 盟谟（SP鲁肃）的「换区域」这一半。
 *
 * 为什么单独成文件：`respond-batch.ts` 要在无懈窗口里直接调用它（视为使用【无懈可击】之后
 * 同步弃至等量并交换），而 `respond-batch.ts` 原本就与各技能包互相 import；把这段逻辑塞进
 * `lusu-sp-skills.ts` 会让 respond-batch → lusu-sp → registry 形成新的循环，
 * 表现为模块初始化顺序变化后 `takeJianmieColor is not defined` 这类与技能无关的报错。
 * 这个文件只依赖 game-state / generals，不 import 任何技能包，放在依赖链最底端。
 */
import type { GameState, GeneralInstance } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'

/** 交换双方手牌与装备区（判定区不动） */
export function swapAreas(state: GameState, a: GeneralInstance, b: GeneralInstance): void {
    const handA = a.hand
    a.hand = b.hand
    b.hand = handA
    const equipA = a.equip
    a.equip = b.equip
    b.equip = equipA
    addLog(state, `【${getGeneralName(a)}】【盟谟】与【${getGeneralName(b)}】交换手牌与装备区`)
}

/**
 * 弃手牌至与目标等量，然后与其交换手牌与装备区。
 * 弃哪几张按点数从低到高自动挑——人类玩家的选牌询问会把无懈窗口拆成两段，暂不做。
 */
export function applyMengmoSwap(state: GameState, a: GeneralInstance, b: GeneralInstance): void {
    const excess = a.hand.length - b.hand.length
    if (excess > 0) {
        const weakest = [...a.hand]
            .sort((x, y) => (x.value ?? 0) - (y.value ?? 0))
            .slice(0, excess)
        for (const card of weakest) {
            const i = a.hand.findIndex((c) => c.id === card.id)
            if (i >= 0) state.discard.push(a.hand.splice(i, 1)[0])
        }
        addLog(state, `【${getGeneralName(a)}】【盟谟】弃置 ${excess} 张手牌，与【${getGeneralName(b)}】手牌等量`)
    }
    swapAreas(state, a, b)
}

/** 盟谟可以交换的对象：手牌数不多于自己的其他存活角色 */
export function mengmoTargetIndices(state: GameState, selfIndex: number): number[] {
    const self = state.generals[selfIndex]
    if (!self) return []
    return state.generals
        .map((g, i) => (g.alive && i !== selfIndex && g.hand.length <= self.hand.length ? i : -1))
        .filter((i) => i >= 0)
}
