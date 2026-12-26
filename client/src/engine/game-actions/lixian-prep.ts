/** 谋黄月英：准备阶段理贤询问的轻量入口（避免 turn-start-phase 反向依赖完整技能包） */
import { GameState, GeneralInstance, ResponseType, TrickCardName } from 'sgsoffline-shared'
import { generalHasSkill } from '../skill-state'

const LIXIAN = 'huangyueying_mou_lixian'

const TRICK_LABEL: Record<string, string> = {
    [String(TrickCardName.DRAW_TWO)]: '无中生有',
    [String(TrickCardName.STEAL)]: '顺手牵羊',
    [String(TrickCardName.DISMANTLE)]: '过河拆桥',
    [String(TrickCardName.IRON_CHAIN)]: '铁索连环',
}

export function maybeHuangyueyingMouLixianPrep(state: GameState, general: GeneralInstance): void {
    if (!general?.alive || !generalHasSkill(general, LIXIAN)) return
    if (general.huangyueyingMouLixianPrepTurn === state.turnSerial) return
    const added = (general.huangyueyingMouLixianNames ?? []).map(String)
    const required = [TrickCardName.STEAL, TrickCardName.DISMANTLE, TrickCardName.IRON_CHAIN].map(String)
    if (!required.every((n) => added.includes(n))) return
    const hasCard = general.hand.length > 0
        || Object.values(general.equip).some((c) => !!c)
        || (general.judgeZone?.length ?? 0) > 0
    if (!hasCard) return
    general.huangyueyingMouLixianPrepTurn = state.turnSerial
    const names = [String(TrickCardName.DRAW_TWO), ...required]
    const options = names.map((name) => ({
        action: `use_${name}`,
        label: `将一张牌当【${TRICK_LABEL[name] ?? name}】使用`,
    }))
    options.push({ action: 'decline', label: '不发动' })
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId: LIXIAN,
            skillName: '理贤',
            description: '选择一张牌视为使用的锦囊牌',
            options,
            huangyueying_mou_lixian_ownerIndex: state.generals.indexOf(general),
        },
    })
}