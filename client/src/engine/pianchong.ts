/**
 * 偏宠（闪郭照）：每回合限一次，每阶段结束时，若你于此阶段内失去过牌，
 * 你可以进行一次判定；红色摸「此阶段进入弃牌堆的红色牌数」张，黑色摸黑色牌数张。
 *
 * 「本阶段失去过牌」沿用说盟（sunqian_shuomeng）的口径：阶段结束时把当前区域
 * （手牌 / 装备 / 判定）与上个检查点做差集；「此阶段进入弃牌堆的牌」用阶段开始时的
 * 弃牌堆 id 快照做差集。六个阶段结束的检查点分别落在 turn-manager /
 * turn-phase-flow / turn-discard-phase / turn-finish，询问结算完由
 * resumeShuomengPhase（turn-manager）按 resume 标签续接。
 *
 * 这里只放「检查点 + 询问」，判定与摸牌的结算在 game-actions/guozhao-shan-skills.ts，
 * 以免 turn-manager → pianchong → turn-manager 成环。
 */
import { CardSuit, GameState, GeneralInstance, ResponseType } from 'sgsoffline-shared'
import { addLog } from './game-state'
import { getGeneralName } from './generals'
import { generalHasSkill } from './skill-state'
import { currentPhaseKey } from './game-actions/base'

export const PIANCHONG = 'guozhao_shan_pianchong'

/** 角色区域内的所有牌 id（手牌 / 装备 / 判定） */
function areaCardIds(general: GeneralInstance): string[] {
    return [
        ...general.hand.map((c) => c.id),
        ...Object.values(general.equip).filter((c) => !!c).map((c) => c!.id),
        ...general.judgeZone.map((c) => c.id),
    ]
}

/**
 * 阶段结束检查点：刷新快照，并在「本阶段失去过牌」时询问偏宠。
 * 返回 true 表示已排上询问，调用方必须立刻 return。
 */
export function maybePianchongPhaseEnd(
    state: GameState,
    resume: string,
    extra: { skipAction?: boolean; skipDraw?: boolean; phaseKey?: string } = {},
): boolean {
    const phaseKey = extra.phaseKey ?? currentPhaseKey(state)
    let asked = false
    for (const general of state.generals) {
        if (!general.alive || !generalHasSkill(general, PIANCHONG)) continue
        if (general.pianchongTurn === state.turnSerial) continue
        if (general.pianchongPhaseKey === phaseKey) continue
        const baseline = general.pianchongPhaseIds
        const current = areaCardIds(general)
        const currentSet = new Set(current)
        const lost = baseline ? baseline.filter((id) => !currentSet.has(id)).length : 0
        // 本阶段进入弃牌堆的牌（判定牌等在本阶段结束之后产生的不计）
        const discardBase = new Set(general.pianchongDiscardIds ?? [])
        const fresh = state.discard.filter((c) => !discardBase.has(c.id) && c.centralTurn === state.turnSerial)
        const red = fresh.filter((c) => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND).length
        const black = fresh.filter((c) => c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB).length
        // 无论是否发动，本阶段的快照到此为止
        general.pianchongPhaseIds = current
        general.pianchongDiscardIds = state.discard.map((c) => c.id)
        general.pianchongPhaseKey = phaseKey
        if (asked || lost === 0) continue
        if (red === 0 && black === 0) continue
        general.pianchongRed = red
        general.pianchongBlack = black
        general.pianchongResume = resume
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(general),
            context: {
                skillId: PIANCHONG,
                skillName: '偏宠',
                description: `本阶段失去了${lost}张牌：可判定，红色摸${red}张、黑色摸${black}张`,
                options: [
                    { action: 'yes', label: '发动判定' },
                    { action: 'no', label: '不发动' },
                ],
                guozhao_shan_pianchong_resume: resume,
                guozhao_shan_pianchong_skipAction: !!extra.skipAction,
                guozhao_shan_pianchong_skipDraw: !!extra.skipDraw,
            },
        })
        addLog(state, `【${getGeneralName(general)}】可发动【偏宠】（本阶段失去${lost}张牌，红${red}/黑${black}）`)
        asked = true
    }
    return asked
}
