/**
 * 李异谢旌：斗阵。
 *
 * 斗阵——转换技，锁定技，只在李异谢旌自己的回合内生效：
 *   阳：黑色基本牌不再按原牌面使用，改为当作【决斗】使用；使用时获得目标区域里的一张牌
 *       （代选第一张手牌，没有手牌则取第一张装备）。
 *   阴：红色基本牌改为当作【杀】使用（useVirtualSlash，noLimit）；打出侧由
 *       `registerSlashConversion` 登记，响应【决斗】/【南蛮】/【借刀杀人】时同样认作【杀】。
 *   每次接管用牌后切换形态。
 */
import { BasicCardName, Card, CardCategory, CardSuit, GameState, GeneralInstance, ResponseType } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { cardFullName, isBlackCard, isRedCard } from '../card-utils'
import { getGeneralName } from '../generals'
import { hasSkill, indexOfGeneral } from './base'
import { DOUZHEN, engineDeps } from './generals-shared'
import { registerSlashConversion } from './legal-gates'

/** 回合开始：记下「本回合是李异谢旌的回合」，斗阵的使用/打出判据靠它 */
export function noteDouzhenTurnStart(general: GeneralInstance): void {
    general.douzhenActive = hasSkill(general, DOUZHEN)
}

/** 回合结束：清掉回合内标记（下个回合谁行动谁再置位） */
export function clearDouzhenTurn(general: GeneralInstance): void {
    general.douzhenActive = false
}

/** 斗阵阴面是否为「红色基本牌」（打出转化的判据，不含回合归属） */
function douzhenYinRedBasic(general: GeneralInstance, card: Card): boolean {
    return general.douzhenActive === true
        && general.douzhenYang === false
        && card.category === CardCategory.BASIC
        && (card.suit === CardSuit.HEART || card.suit === CardSuit.DIAMOND)
}

// 打出侧：阴面的红色基本牌可以（也只能）当【杀】打出。
// 使用侧不走这里——它在 card-use 被 maybeDouzhenIntercept 接管成 useVirtualSlash(noLimit)。
registerSlashConversion({
    matches: douzhenYinRedBasic,
    convert: (card) => ({ ...card, name: BasicCardName.ATTACK } as Card),
})

/** 是否由斗阵接管这次用牌（自己的回合内、基本牌） */
export function maybeDouzhenIntercept(state: GameState, general: GeneralInstance, card: Card): boolean {
    if (!general.alive || !hasSkill(general, DOUZHEN)) return false
    if (state.activeGeneralIndex !== indexOfGeneral(state, general)) return false
    if (card.category !== CardCategory.BASIC) return false
    const yang = general.douzhenYang !== false
    return yang ? isBlackCard(card) : isRedCard(card)
}

/** 斗阵接管：黑牌当【决斗】并顺手拿目标一张牌；红牌当【杀】且不计次数 */
export function useDouzhenCard(
    state: GameState,
    general: GeneralInstance,
    card: Card,
    data: { targetIndices?: number[] },
): { error: string } | void {
    const yang = general.douzhenYang !== false
    const targetIdx = (data.targetIndices ?? [])[0]
    const target = targetIdx === undefined ? undefined : state.generals[targetIdx]
    if (!target || !target.alive) return { error: `【斗阵】（${yang ? '阳' : '阴'}）需要指定一个合法目标` }
    // 两种形态都不能压到自己身上：阳面是【决斗】、阴面是【杀】，对手必须是别人。
    // （阳面之前漏了这条，AI 喝酒时被接管成「决斗自己」，引擎报「目标无效」）
    if (target === general) return { error: `【斗阵】不能对自己使用${yang ? '【决斗】' : '【杀】'}` }
    const cardIdx = general.hand.findIndex((c) => c.id === card.id)
    if (cardIdx < 0) return { error: '手牌中没有这张牌' }
    const used = general.hand.splice(cardIdx, 1)[0]
    state.discard.push(used)
    general.douzhenYang = !yang
    addLog(state, `【${getGeneralName(general)}】【斗阵】（${yang ? '阳' : '阴'}）将${cardFullName(used)}当${yang ? '【决斗】' : '【杀】'}使用，转为${yang ? '阴' : '阳'}`)
    if (yang) {
        const hasAreaCard = target.hand.length > 0
            || Object.values(target.equip).some((c) => !!c)
            || target.judgeZone.length > 0
        if (hasAreaCard) {
            // 获得其区域内哪张牌由李异谢旌自己选（沿用顺手牵羊的区域选择协议）
            state.pendingResponseQueue.unshift({
                type: ResponseType.TRICK_TARGET_CARD_PICK,
                targetGeneralIndex: indexOfGeneral(state, general),
                context: {
                    skillId: 'liyixiejing_douzhen',
                    skillName: '斗阵',
                    trickType: 'snatch',
                    label: '斗阵',
                    description: `选择获得【${getGeneralName(target)}】区域内的一张牌`,
                    targetIndex: targetIdx,
                },
            })
            return
        }
        return startDouzhenDuel(state, general, targetIdx!)
    }
    return engineDeps().useVirtualSlash(state, general, targetIdx!, { noLimit: true, label: '斗阵' })
}

/** 斗阵阳面选完牌后继续结算【决斗】（由 respondTrickTargetCardPick 调用） */
export function startDouzhenDuel(state: GameState, general: GeneralInstance, targetIdx: number): { error: string } | void {
    return engineDeps().useVirtualDuel(state, general, targetIdx, '斗阵')
}

/** 界面用：当前形态 */
export function douzhenForm(general: GeneralInstance): string {
    return general.douzhenYang === false ? '阴' : '阳'
}
