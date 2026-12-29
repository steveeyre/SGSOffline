/**
 * 曹芳【惊惧】响应链的共享原语：
 * 闪 / 万箭齐发 / 濒死桃酒响应中，把其他角色判定区（含蓄谋牌）的一张牌移到曹芳判定区，
 * 再打开「视为使用基本牌」选项窗口。这里只放不依赖响应结算器的池枚举、选牌询问与选项构造，
 * 避免 dodge-response ↔ 技能包互相引用成环。
 */
import { ResponseType, type Card, type GameState, type GeneralInstance } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { cardFullName } from '../card-utils'
import { hasSkill, indexOfGeneral } from './base'
import { askPickCard } from './skill-primitives'

export type CaofangJingjuResponseMode = 'dodge' | 'aoe_dodge' | 'peach'

export interface CaofangJingjuResponseSource {
    target: GeneralInstance
    targetIndex: number
    card: Card
    area: 'judge' | 'xumou'
}

/** 其他存活角色的判定区（含蓄谋区）里所有可作为【惊惧】素材的牌 */
export function caofangJingjuResponseSources(
    state: GameState,
    general: GeneralInstance,
): CaofangJingjuResponseSource[] {
    const selfIdx = indexOfGeneral(state, general)
    const out: CaofangJingjuResponseSource[] = []
    state.generals.forEach((g, i) => {
        if (i === selfIdx || !g.alive) return
        for (const card of g.xumouCards ?? []) {
            out.push({ target: g, targetIndex: i, card, area: 'xumou' })
        }
        for (const card of g.judgeZone ?? []) {
            out.push({ target: g, targetIndex: i, card, area: 'judge' })
        }
    })
    return out
}

/** 在响应链中发起【惊惧】：先排入人工选牌询问（候选牌来自其他角色判定区/蓄谋区） */
export function askCaofangJingjuResponsePick(
    state: GameState,
    general: GeneralInstance,
    mode: CaofangJingjuResponseMode,
): { error: string } | void {
    if (!hasSkill(general, 'caofang_jingju')) return { error: '你没有【惊惧】' }
    const sources = caofangJingjuResponseSources(state, general)
    if (sources.length === 0) return { error: '其他角色判定区内没有可移至的牌' }
    // immediate：选牌窗口插在原本的响应询问之前，选完后再接回响应
    askPickCard(state, general, 'caofang_jingju_pick', '惊惧',
        '选择一名其他角色判定区（含蓄谋区）的一张牌移至你的判定区，视为使用基本牌', {
        count: 1,
        minCount: 1,
        candidateCardIds: sources.map((s) => s.card.id),
        immediate: true,
        extra: { caofang_jingju_response_mode: mode },
    })
}

/** 把指定素材移入曹芳判定区（公共日志；调用方保证 card 在 target 判定区/蓄谋区中） */
export function moveCaofangJingjuCardToSelf(
    state: GameState,
    general: GeneralInstance,
    target: GeneralInstance,
    card: Card,
): void {
    const xIdx = target.xumouCards?.findIndex((c) => c.id === card.id) ?? -1
    if (xIdx >= 0) {
        target.xumouCards!.splice(xIdx, 1)
    } else {
        const jIdx = target.judgeZone?.findIndex((c) => c.id === card.id) ?? -1
        if (jIdx >= 0) target.judgeZone!.splice(jIdx, 1)
    }
    general.judgeZone = [...(general.judgeZone ?? []), card]
    addLog(state, `【${getGeneralName(general)}】【惊惧】将【${getGeneralName(target)}】判定区的${cardFullName(card)}移至自己的判定区`)
}

/** 移牌后仍保留「视为使用基本牌」选项窗口；响应链只给当前响应需要的基本牌 */
export function pushCaofangJingjuResponseOptions(
    state: GameState,
    general: GeneralInstance,
    moved: Card,
    mode: CaofangJingjuResponseMode,
    dyingGeneralIndex?: number,
): void {
    const selfIdx = indexOfGeneral(state, general)
    const opts: { action: string; label: string }[] = []
    if (mode === 'peach') {
        opts.push({ action: 'peach', label: '视为使用【桃】' })
        if (dyingGeneralIndex === selfIdx) opts.push({ action: 'wine', label: '视为使用【酒】' })
    } else {
        opts.push({ action: 'dodge', label: '视为使用【闪】' })
    }
    opts.push({ action: 'decline', label: '不视为使用基本牌' })
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: selfIdx,
        context: {
            skillId: 'caofang_jingju_response_use',
            skillName: '惊惧',
            description: '选择视为使用的基本牌',
            options: opts,
            caofang_jingju_response_mode: mode,
            caofang_jingju_response_selfDying: dyingGeneralIndex === selfIdx,
            caofang_jingju_suit: moved.suit,
            caofang_jingju_value: moved.value,
            caofang_jingju_response_cardName: moved.name,
        },
    })
}