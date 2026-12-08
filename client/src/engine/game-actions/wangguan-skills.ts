/**
 * 王瓘 · 失路（伤害侧实现）。
 *
 * 失路：受到伤害后，摸体力值数张牌，然后令攻击范围内一名角色的一张手牌视为【杀】。
 *
 * 原为 `damage.ts` 的 `maybeWangguanShilu`，在存活段里紧接亢锐之后被调用。
 * 搬出后登记在锚点 `afterDamageAliveEarly` 的 order 20，位置不变。
 * `shiluCardId` 由响应侧（视为【杀】的结算）读取，标记语义不变。
 */
import {
    BasicCardName, CardCategory, type Card, type GameState, type GeneralInstance,
} from 'sgsoffline-shared'
import { addLog, getAttackRange } from '../game-state'
import { cardFullName } from '../card-utils'
import { getGeneralName } from '../generals'
import { randomInt } from '../rng'
import { hasSkill, indexOfGeneral } from './base'
import { drawForGeneral } from './damage'
import { registerDamageAftershock } from './damage-aftershock'

registerDamageAftershock('afterDamageAliveEarly', 20, ({ state, target }) => {
    if (!target.alive || !hasSkill(target, 'wangguan_shilu')) return
    const n = Math.max(0, target.hp)
    if (n > 0) {
        const drawn = drawForGeneral(state, target, n)
        target.hand.push(...drawn)
        addLog(state, `【${getGeneralName(target)}】【失路】摸${drawn.length}张牌`)
    }
    convertOneHandAsSlash(state, target)
})

/** 令攻击范围内一名角色的一张手牌视为【杀】 */
function convertOneHandAsSlash(state: GameState, general: GeneralInstance): void {
    const selfIdx = indexOfGeneral(state, general)
    const cands = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== selfIdx && g.hand.length > 0
            && getAttackRange(general, g, state.generals).inRange)
    if (cands.length === 0) return
    const pick = cands[randomInt(cands.length)]
    const card = pick.g.hand[randomInt(pick.g.hand.length)]
    const converted = {
        ...card,
        name: BasicCardName.ATTACK,
        category: CardCategory.BASIC,
        trickType: undefined,
        nature: undefined,
    } as Card
    const ci = pick.g.hand.findIndex(c => c.id === card.id)
    if (ci < 0) return
    pick.g.hand[ci] = converted
    general.shiluCardId = card.id
    addLog(state, `【${getGeneralName(general)}】【失路】展示【${getGeneralName(pick.g)}】的${cardFullName(card)}，此牌视为【杀】`)
}
