import { Faction, type GameState } from 'sgsoffline-shared'
import { drawCards } from '../../engine/deck'
import { addLog, hasSkillOnGeneral } from '../../engine/game-state'
import { triggerDingfurenFudaoStart } from '../../engine/game-actions/brawl-state-skills'
import {
    refillYingmenVisitors,
    triggerHongyanChoose,
    triggerKingdomChoose,
    triggerQiaojiChoose,
    triggerShuzhiChoose,
    triggerXianfuChooseAll,
    triggerZhugeliangSpGameStart,
} from '../../engine/game-actions/setup'
import { initDongzhaoMiaolueState } from '../../engine/game-actions/dongzhao-skills'
import { initCangzhuoRecordsState } from '../../engine/game-actions/wangyun-zu-skills'
import { initXujingShangyuState } from '../../engine/game-actions/xujing-sp-skills'
import { initChengfanMarksState } from '../../engine/game-actions/sunquan-zhi-skills'
import { initQianlongState } from '../../engine/game-actions/caomao-sp-skills'
import { getGeneralById } from '../../engine/generals'
import { runTurnStart } from '../../engine/turn-start-phase'

/** 两次置换都完成后才会被调用（由 resumeStalledTurn 接管） */
export function runFourStartOfGame(state: GameState): void {
    // 怀远（羊祜）：“绥”为最终初始手牌（置换结算后）
    for (const general of state.generals) {
        if (!hasSkillOnGeneral(general, 'yanghu_huaiyuan')) continue
        general.huaiyuanSui = general.hand.map((c) => c.id)
        addLog(state, `【${getGeneralById(general.generalId)?.name ?? general.generalId}】的初始手牌成为“绥”（${general.huaiyuanSui.length}张）`)
    }
    for (const general of state.generals) {
        const name = getGeneralById(general.generalId)?.name ?? general.generalId
        if (hasSkillOnGeneral(general, 'luji_huaiyu')) {
            general.orangeMarks = 3
            addLog(state, `【${name}】发动【怀橘】，获得3个“橘”`)
        }
        if (hasSkillOnGeneral(general, 'zhanghuyuechen_xijue')) {
            general.jueMarks = 4
            addLog(state, `【${name}】发动【袭爵】，获得4个“爵”`)
        }
        if (hasSkillOnGeneral(general, 'liubei_shen_jieying')) {
            general.chained = true
            general.jieyingBonus = true
            addLog(state, `【${name}】发动【结营】，游戏开始时横置自己`)
        }
        if (hasSkillOnGeneral(general, 'mizhu_jujia') && !general.jujiaDrawn) {
            const jujiaCards = drawCards(state, general.maxHp)
            general.hand.push(...jujiaCards)
            general.jujiaDrawn = true
            addLog(state, `【${name}】发动【巨贾】，游戏开始时多摸${jujiaCards.length}张牌`)
        }
        if (hasSkillOnGeneral(general, 'zhanghe_jing_qiaobian')) {
            const qiaobianCards = drawCards(state, 2)
            general.hand.push(...qiaobianCards)
            addLog(state, `【${name}】发动【巧变】，游戏开始时额外摸${qiaobianCards.length}张牌`)
        }
    }

    addLog(state, '═══ 第 1 大回合开始 ═══ 1 号位先手')
    triggerDingfurenFudaoStart(state)
    triggerShuzhiChoose(state)
    triggerQiaojiChoose(state)
    triggerXianfuChooseAll(state)
    triggerZhugeliangSpGameStart(state)
    triggerKingdomChoose(state)
    initCangzhuoRecordsState(state)
    for (const general of state.generals) refillYingmenVisitors(state, general)
    initXujingShangyuState(state)
    initChengfanMarksState(state)
    initQianlongState(state)
    triggerHongyanChoose(state)
    initDongzhaoMiaolueState(state)

    if (state.pendingResponseQueue.length === 0) runTurnStart(state)
    else state.turnStartResume = true
}
