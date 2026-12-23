/**
 * 乱斗池：张任（伏匿/穿心）、曹芳（诏图/惊惧/危坠）。
 * 简化口径：
 *  - 伏匿攻击范围 0 由 game-state.getAttackRange 拦截；每轮开始按存活角色均分 X 张【影】。
 *  - 穿心：任意角色结束阶段，询问张任弃一张牌当无距离【杀】使用（目标取攻击范围内外首个可选活角色）。
 *  - 诏图：出牌阶段每轮限一次，红色非锦囊牌当【乐不思蜀】放入目标判定区（额外回合简化记录日志）。
 *  - 惊惧：出牌阶段，将另一名角色判定区一张牌移入自己判定区。
 *  - 危坠：其他魏势力角色结束阶段，可将一张黑色手牌当【过河拆桥】对曹芳使用。
 */
import {
    BasicCardName, CardCategory, CardSuit, ResponseType, TurnPhase,
    type Card, type GameState, type GeneralInstance, TrickType, TrickCardName,
} from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName, getGeneralById } from '../generals'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { skillPendingCtx } from '../pending-context'
import { currentPhaseKey, currentRound, hasSkill, indexOfGeneral } from './base'
import { gainShadowCards } from './shadow-cards'
import { cardFullName } from '../card-utils'
import { handleSlashUse } from './card-play'

export const ZHANGREN_FUNI = 'zhangren_funi'
export const ZHANGREN_CHUANXIN = 'zhangren_chuanxin'
export const CAOFANG_ZHAOTU = 'caofang_zhaotu'
export const CAOFANG_JINGJU = 'caofang_jingju'
export const CAOFANG_WEIZHUI = 'caofang_weizhui'

const CHUANXIN_CONFIRM = 'zhangren_chuanxin_confirm'
const WEIZHUI_SKILL = 'caofang_weizhui_use'

/** 每轮开始：存活张任令任意名角色共计获得 ceil(存活数/2) 张影（自动均分） */
export function maybeZhangrenFuniRoundStart(state: GameState): void {
    const alive = state.generals.filter(g => g.alive)
    const zr = alive.find(g => hasSkill(g, ZHANGREN_FUNI))
    if (!zr) return
    const round = currentRound(state)
    if (zr.funiRound === round) return
    zr.funiRound = round
    const total = Math.ceil(alive.length / 2)
    for (let i = 0; i < total; i++) {
        gainShadowCards(state, alive[i % alive.length], 1)
    }
    addLog(state, `【${getGeneralName(zr)}】【伏匿】本轮令全场共计获得${total}张【影】`)
}

/** 任意角色结束阶段：张任可弃一张手牌当伤害+1（简化 X 取 1）的【杀】使用 */
export function maybeZhangrenChuanxinEnd(state: GameState, actor: GeneralInstance): boolean {
    const zr = state.generals.find(g => g.alive && hasSkill(g, ZHANGREN_CHUANXIN) && g.hand.length > 0)
    if (!zr) return false
    const key = currentPhaseKey(state)
    if (zr.chuanxinEndKey === key) return false
    zr.chuanxinEndKey = key
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, zr),
        context: {
            skillId: CHUANXIN_CONFIRM, skillName: '穿心',
            description: `【${getGeneralName(actor)}】结束阶段：将一张手牌当伤害值+1的【杀】使用？`,
            options: [{ action: 'yes', label: '发动穿心' }, { action: 'decline', label: '不发动' }],
            zhangren_chuanxin_actor: indexOfGeneral(state, actor),
        },
    })
    return true
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, CHUANXIN_CONFIRM, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, ZHANGREN_CHUANXIN)
    state.pendingResponseQueue.shift()
    const actor = state.generals[ctx.zhangren_chuanxin_actor ?? -1]
    if (String(data.action ?? '') === 'yes' && general.hand.length > 0) {
        const card = general.hand.shift()!
        state.discard.push(card)
        const cands = state.generals
            .map((g, i) => ({ g, i }))
            .filter(({ g }) => g.alive && g !== general)
        const target = cands[0]?.g
        if (target) {
            const slash: Card = {
                id: `chuanxin_slash_${state.turnSerial}_${indexOfGeneral(state, general)}`,
                suit: CardSuit.SPADE, value: 1, category: CardCategory.BASIC, name: BasicCardName.ATTACK,
                nature: 'normal', virtual: true,
            }
            ;(slash as any).__chuanxinDamageBonus = 1
            handleSlashUse(state, general, slash, -1, [target], false)
        }
        addLog(state, `【${getGeneralName(general)}】【穿心】将【${card.name}】当【杀】使用`)
    }
}) as ResponseHandler)

// ═════════════════════ 曹芳 ═════════════════════

registerSkillHandler(CAOFANG_ZHAOTU, (state, general, data) => {
    if (!hasSkill(general, CAOFANG_ZHAOTU)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) {
        return { error: '只能在你的出牌阶段发动' }
    }
    if (general.zhaotuUsedRound === currentRound(state)) return { error: '本轮已发动过【诏图】' }
    const cardId = (data.cardIds ?? [])[0]
    const card = cardId ? general.hand.find(c => c.id === cardId) : undefined
    if (!card || card.category === CardCategory.TRICK || card.category === CardCategory.EQUIPMENT
        || (card.suit !== CardSuit.HEART && card.suit !== CardSuit.DIAMOND)) {
        return { error: '请选择一张红色非锦囊手牌' }
    }
    const tidx = (data.targetIndices ?? [])[0]
    const target = tidx !== undefined ? state.generals[tidx] : undefined
    if (!target?.alive || target === general) return { error: '请选择一名其他角色' }
    const idx = general.hand.findIndex(c => c.id === card.id)
    if (idx >= 0) general.hand.splice(idx, 1)
    const virtual: Card = {
        id: `zhaotu_${card.id}_${currentRound(state)}`,
        suit: card.suit, value: card.value, category: CardCategory.TRICK,
        name: TrickCardName.OVERINDULGENCE, trickType: TrickType.DELAYED, virtual: true,
    }
    target.judgeZone = [...(target.judgeZone ?? []), virtual]
    general.zhaotuUsedRound = currentRound(state)
    addLog(state, `【${getGeneralName(general)}】【诏图】将红色非锦囊牌【${card.name}】当【乐不思蜀】置于【${getGeneralName(target)}】判定区`)
    return
})

registerSkillHandler(CAOFANG_JINGJU, (state, general, data) => {
    if (!hasSkill(general, CAOFANG_JINGJU)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) {
        return { error: '只能在你的出牌阶段发动' }
    }
    const tidx = (data.targetIndices ?? [])[0]
    const target = tidx !== undefined ? state.generals[tidx] : undefined
    if (!target?.alive || target === general || (target.judgeZone?.length ?? 0) === 0) {
        return { error: '请选择一名判定区有牌的其他角色' }
    }
    const moved = target.judgeZone!.shift()!
    general.judgeZone = [...(general.judgeZone ?? []), moved]
    addLog(state, `【${getGeneralName(general)}】【惊惧】将【${getGeneralName(target)}】判定区的${cardFullName(moved)}移至自己的判定区`)
    return
})

registerSkillHandler(CAOFANG_WEIZHUI, (state, general, data) => {
    if (state.turnPhase !== TurnPhase.TURN_END) return { error: '只能在结束阶段发动' }
    const host = state.generals.find(g => g.alive && hasSkill(g, CAOFANG_WEIZHUI))
    if (!host) return { error: '场上没有拥有【危坠】的角色' }
    if (getGeneralById(general.generalId)?.kingdom !== 'wei' || general === host) {
        return { error: '只有其他魏势力角色可以发动【危坠】' }
    }
    const cardId = (data.cardIds ?? [])[0]
    const card = cardId ? general.hand.find(c => c.id === cardId && (c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB)) : undefined
    if (!card) return { error: '请选择一张黑色手牌' }
    const idx = general.hand.findIndex(c => c.id === card.id)
    general.hand.splice(idx, 1)
    state.discard.push(card)
    const victimCard = host.hand.shift() ?? Object.values(host.equip).find(Boolean) as Card | undefined
    if (victimCard) {
        if (host.hand.includes(victimCard)) host.hand.splice(host.hand.indexOf(victimCard), 1)
        else for (const slot of Object.keys(host.equip) as (keyof typeof host.equip)[]) {
            if (host.equip[slot] === victimCard) host.equip[slot] = undefined as any
        }
        state.discard.push(victimCard)
    }
    addLog(state, `【${getGeneralName(general)}】【危坠】将黑色手牌当【过河拆桥】对【${getGeneralName(host)}】使用`)
    return
})

void WEIZHUI_SKILL