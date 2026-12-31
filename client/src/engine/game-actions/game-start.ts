/**
 * 各模式共用的「游戏开始时」钩子。
 *
 * 统率三军、王者之战 4v4、欢乐成双、斗地主、血战到底及血战替补都要跑同一套
 * 开局效果；各模式只在「何时发起始手牌 / 何时等置换」上不同，效果本身从这里取，
 * 避免某个模式漏掉后来新增的开局技能。
 */
import type { GameState } from 'sgsoffline-shared'
import { drawCards } from '../deck'
import { addLog, hasSkillOnGeneral } from '../game-state'
import { resolveSkillX } from './skill-x'
import { getGeneralById } from '../generals'
import { triggerDingfurenFudaoStart } from './brawl-state-skills'
import {
    refillYingmenVisitors,
    triggerHongyanChoose,
    triggerJiangjiChoose,
    triggerKingdomChoose,
    triggerQiaojiChoose,
    triggerShuzhiChoose,
    triggerXianfuChooseAll,
    triggerZhugeliangSpGameStart,
} from './setup'
import { initDongzhaoMiaolueState } from './dongzhao-skills'
import { initCangzhuoRecordsState } from './wangyun-zu-skills'
import { initXujingShangyuState } from './xujing-sp-skills'
import { initChengfanMarksState } from './sunquan-zhi-skills'
import { initQianlongState } from './caomao-sp-skills'
import { maybePangtongMouYinmouGameStart } from './pangtong-mou-skills'
import { maybeCaozhenSpSidiGameStart } from './caozhen-sp-skills'
import { triggerSimaHuiJiancaiGameStart } from './sima-hui-skills'

function nameOf(general: GameState['generals'][number]): string {
    return getGeneralById(general.generalId)?.name ?? general.generalId
}

/** 发初始手牌之前/之后均可：开局标记（怀橘、袭爵、结营），按座位可只处理单席 */
export function applyStartMarks(state: GameState, onlyIndex?: number): void {
    const indices = onlyIndex === undefined
        ? state.generals.map((_, index) => index)
        : [onlyIndex]
    for (const index of indices) {
        const general = state.generals[index]
        if (!general) continue
        const name = nameOf(general)
        if (hasSkillOnGeneral(general, 'luji_huaiyu') && !general.orangeMarks) {
            general.orangeMarks = 3
            addLog(state, `【${name}】发动【怀橘】，获得3个“橘”`)
        }
        if (hasSkillOnGeneral(general, 'zhanghuyuechen_xijue') && !general.jueMarks) {
            general.jueMarks = 4
            addLog(state, `【${name}】发动【袭爵】，获得4个“爵”`)
        }
        if (hasSkillOnGeneral(general, 'liubei_shen_jieying') && !general.chained) {
            general.chained = true
            general.jieyingBonus = true
            addLog(state, `【${name}】发动【结营】，游戏开始时横置自己`)
        }
    }
}

/**
 * 发完起始手牌后调用：怀远标记“绥”、巨贾多摸、巧变额外摸两张。
 * 怀远必须在巨贾/巧变之前，保证“绥”只覆盖初始手牌。
 */
export function applyStartHandBonuses(state: GameState, onlyIndex?: number): void {
    const indices = onlyIndex === undefined
        ? state.generals.map((_, index) => index)
        : [onlyIndex]
    for (const index of indices) {
        const general = state.generals[index]
        if (!general) continue
        const name = nameOf(general)
        if (hasSkillOnGeneral(general, 'yanghu_huaiyuan') && general.huaiyuanSui === undefined) {
            general.huaiyuanSui = general.hand.map((c) => c.id)
            addLog(state, `【${name}】的初始手牌成为“绥”（${general.huaiyuanSui.length}张）`)
        }
        if (hasSkillOnGeneral(general, 'mizhu_jujia') && !general.jujiaDrawn) {
            const cards = drawCards(state, resolveSkillX(state, general, 'mizhu_jujia', 'x', general.maxHp))
            general.hand.push(...cards)
            general.jujiaDrawn = true
            addLog(state, `【${name}】发动【巨贾】，游戏开始时多摸${cards.length}张牌`)
        }
        if (hasSkillOnGeneral(general, 'zhanghe_jing_qiaobian') && !general.qiaobianStartDrawn) {
            const cards = drawCards(state, 2)
            general.hand.push(...cards)
            general.qiaobianStartDrawn = true
            addLog(state, `【${name}】发动【巧变】，游戏开始时额外摸${cards.length}张牌`)
        }
    }
}

/**
 * 会抛出询问 / 依赖全场信息的开局钩子。
 * 传 `onlyIndex` 用于血战替补：只给该座位补妙略/潜龙/抚悼/盈门，其余全局钩子靠各自幂等标记跳过既有角色。
 */
export function runGlobalGameStartHooks(state: GameState, onlyIndex?: number): void {
    triggerDingfurenFudaoStart(state, onlyIndex)
    triggerShuzhiChoose(state)
    triggerQiaojiChoose(state)
    triggerJiangjiChoose(state)
    triggerXianfuChooseAll(state)
    triggerZhugeliangSpGameStart(state)
    // 寅谋（谋庞统）：游戏开始时选择初始阴阳形态
    maybePangtongMouYinmouGameStart(state)
    triggerKingdomChoose(state)
    initCangzhuoRecordsState(state)
    if (onlyIndex !== undefined) {
        const general = state.generals[onlyIndex]
        if (general) refillYingmenVisitors(state, general)
    } else {
        for (const general of state.generals) refillYingmenVisitors(state, general)
    }
    initXujingShangyuState(state)
    initChengfanMarksState(state)
    initQianlongState(state, onlyIndex)
    triggerHongyanChoose(state)
    initDongzhaoMiaolueState(state, onlyIndex)
    maybeCaozhenSpSidiGameStart(state, onlyIndex)
    triggerSimaHuiJiancaiGameStart(state, onlyIndex)
}