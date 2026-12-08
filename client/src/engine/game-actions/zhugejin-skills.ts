/**
 * 诸葛瑾 / 界诸葛瑾 · 明哲（伤害与失去牌侧实现）。
 *
 * 明哲：当你于出牌阶段外失去红色牌时，你可以摸一张牌（界版为锁定技，展示该牌并摸一张）。
 *
 * 原先整个 `checkMingzhe` 写在 `damage.ts` 里，被十余处调用点静态引用。搬走后
 * `damage.ts` 只留一个出口函数，由本文件在模块求值时用 `initMingzheCheck` 注册实现——
 * 这样核心既不再判断技能 id，也不用反向 import 技能包（`_import-guard-check` 的 CORE_FILES 规则）。
 */
import { CardSuit, TurnPhase, type Card, type GameState, type GeneralInstance } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { cardFullName } from '../card-utils'
import { getGeneralName } from '../generals'
import { drawCards } from '../deck'
import { hasSkill, indexOfGeneral } from './base'
import { askSkill, initMingzheCheck } from './damage'

initMingzheCheck((state: GameState, general: GeneralInstance, card: Card, immediate: boolean) => {
    // 诸葛瑾版「可以摸一张」需要询问；界版是锁定技，直接展示并摸牌。
    // 基 id 查询会同时命中界版，所以先用带形态的查询把界版摘出去。
    const isJieMingzhe = hasSkill(general, 'zhugejin_jie_mingzhe')
    const isPlainMingzhe = !isJieMingzhe && hasSkill(general, 'zhugejin_mingzhe')
    if (!isJieMingzhe && !isPlainMingzhe) return
    // 诸葛瑾版限定“回合外”，自己回合的准备/判定/摸牌阶段也不触发
    if (isPlainMingzhe && state.activeGeneralIndex === indexOfGeneral(state, general)) return
    // 锁定技：出牌阶段外失去红色牌，展示之并摸一张牌。
    // “出牌阶段外”指诸葛瑾自己的出牌阶段之外，不能用全局阶段判断。
    if (state.activeGeneralIndex === indexOfGeneral(state, general)
        && state.turnPhase === TurnPhase.ACTION) return
    if (card.suit !== CardSuit.HEART && card.suit !== CardSuit.DIAMOND) return
    if (isPlainMingzhe) {
        // 调用方在「本条响应已出队」之后传 immediate=true，询问才会插到队首，
        // 即打出牌的当下就发问；默认 tail 只为兼容那些出队发生在调用之后的旧调用点。
        askSkill(state, general, 'zhugejin_mingzhe', '明哲',
            `你于出牌阶段外失去了${cardFullName(card)}：可摸一张牌`, {}, immediate)
        return
    }
    const drawn = drawCards(state, 1)
    general.hand.push(...drawn)
    addLog(state, `【${getGeneralName(general)}】发动【明哲】，展示${cardFullName(card)}并摸${drawn.length}张牌`)
})
