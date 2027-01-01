/**
 * 彭羕 · 小樊（按牌类别计数，转成额外结算与赠牌）。
 *
 * 原在 `index.ts` 与它的 `registerSkillHandler` 相邻。
 *
 * 归位方式见 docs/archive/log/2026-12-09-index-wiring.md §17。
 */
import { cardFullName } from '../card-utils'
import { ensureDeck } from '../deck'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { pendingCtx } from '../pending-context'
import { SkillHandler, registerSkillHandler } from '../skill-registry'
import { indexOfGeneral } from './base'
import { countTuishiFailures } from './card-play'
import { xiaofanCategoryCount } from './respond'
import { xiaofanCardUsable } from './xiaofan-usable'
import { ResponseType, TurnPhase } from 'sgsoffline-shared'

/** 嚣翻（彭羕）：出牌阶段主动发动，观看牌堆底 X+1 张牌并可使用其中一张 */
export const xiaofanHandler: SkillHandler = (state, general) => {
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) {
        return { error: '出牌阶段才能发动【嚣翻】' }
    }
    if (general.xiaofanDisabledTurn === state.turnSerial) return { error: '本回合【嚣翻】已失效' }
    if (countTuishiFailures(state, general) >= 3) {
        general.xiaofanDisabledTurn = state.turnSerial
        addLog(state, `【${getGeneralName(general)}】【侻失】本回合第三次使用伤害牌未造成伤害，【嚣翻】失效`)
        return { error: '本回合【嚣翻】已失效' }
    }
    if (state.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'pengyang_xiaofan_choose')) {
        return { error: '正在结算【嚣翻】' }
    }
    if (!ensureDeck(state) || state.deck.length === 0) return { error: '牌堆没有牌' }
    const x = xiaofanCategoryCount(state, general)
    const viewCount = Math.min(x + 1, state.deck.length)
    const viewed = state.deck.slice(-viewCount)
    const usable = viewed.filter(c => xiaofanCardUsable(state, general, c))
    if (usable.length === 0) return { error: '牌堆底没有可使用的牌' }
    addLog(state, `【${getGeneralName(general)}】发动【嚣翻】，观看牌堆底${viewCount}张牌：${viewed.map(c => cardFullName(c)).join('、')}`)
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'pengyang_xiaofan_choose',
            skillName: '嚣翻',
            description: `观看牌堆底${viewCount}张牌（X=${x}），可使用其中一张`,
            options: [
                ...usable.map(c => ({ action: c.id, label: `使用${cardFullName(c)}` })),
                { action: 'decline', label: '不发动' },
            ],
            pengyang_xiaofan_cardIds: usable.map(c => c.id),
            pengyang_xiaofan_lostCategoryCount: x,
        },
    })
}

registerSkillHandler('pengyang_xiaofan', xiaofanHandler)
