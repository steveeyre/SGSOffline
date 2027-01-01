import { enterDiscardPile } from './card-loss-hooks'
/**
 * 周泰 · 不屈（濒死入口实现）。
 *
 * 不屈：濒死时翻一张牌堆顶置于武将牌上称为“创”；点数不与已有“创”重复则体力回复至 1 点。
 * 这一块原在 `dying.ts` 的 `enterDyingState` 开头（仅在龙烬之后），现在挂到 `dyingStart` 锚点，
 * order 20（龙烬为 10）。返回 true 表示本次濒死已被接管。
 */
import { addLog } from '../game-state'
import { ensureDeck } from '../deck'
import { cardFullName } from '../card-utils'
import { getGeneralName } from '../generals'
import { hasSkill } from './base'
import { registerDyingStartHook } from './dying-hooks'

registerDyingStartHook(20, (state, target) => {
    if (!target.alive || !hasSkill(target, 'zhoutai_buqu') || !ensureDeck(state)) return false
    const chuang = state.deck.shift()!
    const pile = target.generalPile ?? (target.generalPile = [])
    const chuangDup = pile.some(c => c.value === chuang.value)
    if (chuangDup) {
        enterDiscardPile(state, chuang)
        addLog(state, `【${getGeneralName(target)}】【不屈】翻出${cardFullName(chuang)}，点数与已有“创”重复，置入弃牌堆`)
        return false
    }
    pile.push(chuang)
    target.hp = Math.max(target.hp, 1)
    addLog(state, `【${getGeneralName(target)}】【不屈】翻出${cardFullName(chuang)}，置于武将牌上称为“创”（${pile.length}），体力回复至1点`)
    return true
})
