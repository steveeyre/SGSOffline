/**
 * 技能实现：界郭图逢纪 · 急攻。
 *
 * 选项处理：选择摸牌数（1 / 2 / 3）并标记本回合手牌上限等于本阶段造成的伤害。
 */
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { registerSkillOption } from '../skill-registry'
import { drawForGeneral } from './damage'

registerSkillOption('guotu_jie_jigong', (state, general, _pending, action) => {
    state.pendingResponseQueue.shift()
    if (action === 'decline') return
    const count = action === 'draw1' ? 1 : action === 'draw2' ? 2 : action === 'draw3' ? 3 : 0
    if (count <= 0) return
    const drawn = drawForGeneral(state, general, count)
    general.hand.push(...drawn)
    general.jigongActive = true
    general.jigongDrawn = drawn.length
    addLog(state, `【${getGeneralName(general)}】发动【急攻】，摸${drawn.length}张牌，本回合手牌上限等于本阶段造成的伤害`)
})