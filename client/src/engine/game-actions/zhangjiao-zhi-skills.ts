/**
 * 张角（至）· 众信（记录牌名、按记录取牌、弃置记录）。
 *
 * 原在 `index.ts`：两个结算小件与三条登记（选项 / 选牌 / 记录名）。
 *
 * 归位方式见 docs/log/2026-12-09-index-wiring.md §17。
 */
import { cardDisplayName, cardFullName } from '../card-utils'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { skillPendingCtx } from '../pending-context'
import { registerSkillOption, registerSkillResponse } from '../skill-registry'
import { indexOfGeneral } from './base'
import { zhongxinAvailableOf } from './card-play'
import { zhongxinOptionLabel } from './respond'
import { BasicCardName, Card, GameState, GeneralInstance, ResponseType } from 'sgsoffline-shared'

/** 众信②：张角获得对方手里所有“众信记录牌名”的牌 */
export function applyZhongxinGainRecorded(state: GameState, recipient: GeneralInstance, owner: GeneralInstance): Card[] {
    const names = new Set(owner.zhongxinNames ?? [])
    const picked = recipient.hand.filter(c => names.has(c.name))
    if (picked.length === 0) return []
    recipient.hand = recipient.hand.filter(c => !picked.includes(c))
    owner.hand.push(...picked)
    return picked
}

/** 众信·强攻之后：须选择除强攻外的一项将其删除 */
export function pushZhongxinDelete(state: GameState, owner: GeneralInstance): void {
    const deletable = zhongxinAvailableOf(owner).filter(o => o !== 4)
    if (deletable.length === 0) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, owner),
        context: {
            skillId: 'zhangjiao_zhi_zhongxin_remove', skillName: '众信',
            description: '须选择除强攻外的一项将其删除',
            options: deletable.map(o => ({ action: String(o), label: `删除${zhongxinOptionLabel(o)}` })),
        },
    })
}

registerSkillOption('zhangjiao_zhi_zhongxin', (state, recipient, pending, action) => {
    state.pendingResponseQueue.shift()
    const ctx = skillPendingCtx(pending, 'zhangjiao_zhi_zhongxin')
    const owner = state.generals[ctx.zhangjiao_zhi_zhongxin_ownerIndex ?? -1]
    const usedName = String(ctx.zhangjiao_zhi_zhongxin_cardName ?? '')
    const opt = Number(action)
    if (!owner?.alive || !recipient.alive || ![1, 2, 3, 4].includes(opt)) return
    // “本回合未选择过的一项”记在张角身上，同一回合内不能重复挑
    owner.zhongxinChosenTurn = [...new Set([...(owner.zhongxinChosenTurn ?? []), opt])]
    const ownerName = getGeneralName(owner)
    const name = getGeneralName(recipient)

    if (opt === 2) {
        const gained = applyZhongxinGainRecorded(state, recipient, owner)
        addLog(state, `【${name}】【众信】选择②，【${ownerName}】`
            + (gained.length > 0 ? `获得${gained.map(c => cardFullName(c)).join('、')}` : '没有可获得的记录牌名手牌'))
        return
    }
    if (opt === 3) {
        recipient.zhongxinDamageTurn = state.turnSerial
        addLog(state, `【${name}】【众信】选择③，本回合受到的伤害+1`)
        return
    }
    if (opt === 1) {
        const pool = recipient.hand.filter(c => c.name !== usedName)
        if (pool.length === 0) {
            addLog(state, `【${name}】【众信】选择①，但没有牌名不同的手牌`)
            return
        }
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_PICK_CARD,
            targetGeneralIndex: indexOfGeneral(state, recipient),
            context: {
                skillId: 'zhangjiao_zhi_zhongxin_pick', skillName: '众信',
                description: `选择一张牌名不同的手牌交给【${ownerName}】`,
                count: 1, mode: 'discard',
                candidateCardIds: pool.map(c => c.id),
                zhangjiao_zhi_zhongxin_ownerIndex: indexOfGeneral(state, owner),
            },
        })
        return
    }
    // ④强攻：记录一个基本牌名
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, recipient),
        context: {
            skillId: 'zhangjiao_zhi_zhongxin_name', skillName: '众信',
            description: '强攻：记录一个基本牌名',
            options: [
                { action: BasicCardName.ATTACK, label: '杀' },
                { action: BasicCardName.DODGE, label: '闪' },
                { action: BasicCardName.PEACH, label: '桃' },
                { action: BasicCardName.WINE, label: '酒' },
            ],
            zhangjiao_zhi_zhongxin_ownerIndex: indexOfGeneral(state, owner),
            zhangjiao_zhi_zhongxin_cardName: usedName,
        },
    })
})

registerSkillOption('zhangjiao_zhi_zhongxin_name', (state, recipient, pending, action) => {
    state.pendingResponseQueue.shift()
    const ctx = skillPendingCtx(pending, 'zhangjiao_zhi_zhongxin')
    const owner = state.generals[ctx.zhangjiao_zhi_zhongxin_ownerIndex ?? -1]
    if (!owner?.alive || !recipient.alive) return
    owner.zhongxinNames = [...new Set([...(owner.zhongxinNames ?? []), String(action)])]
    addLog(state, `【${getGeneralName(recipient)}】【众信】强攻：记录基本牌名【${cardDisplayName({ name: action })}】`)
    // 强攻之后依次执行其余选项：②③直接结算，①需要对方挑牌
    owner.zhongxinChosenTurn = [...new Set([...(owner.zhongxinChosenTurn ?? []), 2, 3])]
    const gained = applyZhongxinGainRecorded(state, recipient, owner)
    if (gained.length > 0) {
        addLog(state, `【${getGeneralName(owner)}】因【众信】强攻顺带获得${gained.map(c => cardFullName(c)).join('、')}`)
    }
    recipient.zhongxinDamageTurn = state.turnSerial
    addLog(state, `【${getGeneralName(recipient)}】【众信】强攻顺带：本回合受到的伤害+1`)
    const usedName = String(ctx.zhangjiao_zhi_zhongxin_cardName ?? '')
    const pool = recipient.hand.filter(c => c.name !== usedName)
    const ownerIdx = indexOfGeneral(state, owner)
    if (pool.length > 0) {
        owner.zhongxinChosenTurn = [...new Set([...(owner.zhongxinChosenTurn ?? []), 1])]
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_PICK_CARD,
            targetGeneralIndex: indexOfGeneral(state, recipient),
            context: {
                skillId: 'zhangjiao_zhi_zhongxin_pick', skillName: '众信',
                description: `选择一张牌名不同的手牌交给【${getGeneralName(owner)}】`,
                count: 1, mode: 'discard',
                candidateCardIds: pool.map(c => c.id),
                zhangjiao_zhi_zhongxin_ownerIndex: ownerIdx,
                zhangjiao_zhi_zhongxin_deleteAfter: true,
            },
        })
        return
    }
    pushZhongxinDelete(state, owner)
})

registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'zhangjiao_zhi_zhongxin_pick', (state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, 'zhangjiao_zhi_zhongxin')
    const ids = (data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : [])
    const picked = ids.length > 0 ? general.hand.find(c => c.id === ids[0]) : undefined
    const owner = state.generals[ctx.zhangjiao_zhi_zhongxin_ownerIndex ?? -1]
    if (!picked) return { error: '请选择一张手牌' }
    if (!owner?.alive) {
        state.pendingResponseQueue.shift()
        return
    }
    state.pendingResponseQueue.shift()
    general.hand = general.hand.filter(c => c !== picked)
    owner.hand.push(picked)
    addLog(state, `【${getGeneralName(general)}】【众信】将${cardFullName(picked)}交给【${getGeneralName(owner)}】`)
    if (ctx.zhangjiao_zhi_zhongxin_deleteAfter) pushZhongxinDelete(state, owner)
})
