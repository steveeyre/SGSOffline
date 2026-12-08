/**
 * 族荀采 · 还阴（锁定技，进入濒死状态时将手牌摸至四张）。
 *
 * 原在 `dying.ts` enterDyingState 入口段内联，挂 `dyingEntry` order 20。
 * `drawForGeneral`（含存木类技能的牌堆处理）由 dying.ts 通过 ctx 注入，本包不回读核心文件。
 */
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { hasSkill } from './base'
import { registerDyingEntryHook } from './dying-hooks'

registerDyingEntryHook(20, ({ state, dying, drawForGeneral }) => {
    if (!hasSkill(dying, 'xuncai_zu_huanyin')) return false
    if (dying.hand.length >= 4) return false
    const hyNeed = 4 - dying.hand.length
    const hyDrawn = drawForGeneral(state, dying, hyNeed)
    dying.hand.push(...hyDrawn)
    addLog(state, `【${getGeneralName(dying)}】【还阴】将手牌摸至四张，摸${hyDrawn.length}张牌`)
    return false
})
