/** 谋马谡：轮次开始 / 结束的轻量钩子（避免 turn-manager 反向依赖完整技能包） */
import { GameState, ResponseType } from 'sgsoffline-shared'
import { generalHasSkill } from '../skill-state'

const CHENGCE = 'masu_mou_chengce'
const XINZHAN = 'masu_mou_xinzhan'

export function cleanupMashuMouRoundEnd(state: GameState): void {
    const currentRound = state.roundSerial ?? 0
    for (const g of state.generals) {
        if (g.mashuMouXinzhanRound !== undefined && g.mashuMouXinzhanRound <= currentRound) {
            g.tempSkills = (g.tempSkills ?? []).filter((id) => id !== XINZHAN)
            g.mashuMouXinzhanRound = undefined
        }
        if (g.mashuMouSlashRound !== undefined && g.mashuMouSlashRound <= currentRound) {
            g.mashuMouSlashCardIds = undefined
            g.mashuMouSlashRound = undefined
        }
    }
}

export function maybeMashuMouChengceRoundStart(state: GameState): void {
    for (const g of state.generals) {
        if (!g.alive || !generalHasSkill(g, CHENGCE)) continue
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(g),
            context: {
                skillId: CHENGCE,
                skillName: '呈策',
                description: '观看牌堆顶两张牌并可用手牌替换，然后令一名其他角色选择其中一张获得',
                options: [
                    { action: 'confirm', label: '发动呈策' },
                    { action: 'decline', label: '不发动' },
                ],
            },
        })
    }
}