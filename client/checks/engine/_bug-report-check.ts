/**
 * 报 bug 现场包（src/engine/bug-report.ts）的往返检查：
 * 抓快照 → 打包 → 恢复步前局面 → 重放该步，结算日志必须与当时逐条一致。
 * 这条链断在哪一段，界面导出的包就不能复现，所以每一步都单独断言。
 */
import { BasicCardName, CardSuit, EquipmentCardName, Faction, TurnPhase } from 'sgsoffline-shared'
import type { GameState } from 'sgsoffline-shared'
import { advanceOnce } from '../../src/engine/advance'
import { handleUseCard } from '../../src/engine/game-actions'
import { bugBundleFileName, buildBugBundle, captureBugStep, resetBugSnapshots } from '../../src/engine/bug-report'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { beginMatchLog, exportCurrentMatchLog, finishMatchLog, recordMatchAction } from '../../src/engine/match-log'
import { importSessionContext } from '../../src/engine/session-context'
import { buildMatch, card, check, finishChecks } from '../harness'

// match-log 落盘要 localStorage：给一个内存桩（与 _review-check 同款）
class MemoryStorage {
    private map = new Map<string, string>()
    get length() { return this.map.size }
    clear() { this.map.clear() }
    getItem(key: string) { return this.map.get(key) ?? null }
    key(index: number) { return [...this.map.keys()][index] ?? null }
    removeItem(key: string) { this.map.delete(key) }
    setItem(key: string, value: string) { this.map.set(key, value) }
}
;(globalThis as any).localStorage = new MemoryStorage()

console.log('[报 bug 现场包：玩家出牌步骤]')

resetBugSnapshots()
// 3v3 夹具：冷方 0/1/2 = 曹操/夏侯惇/甄姬，暖方 3/4/5 = 张飞/刘备/关羽；暖方 3 号位行动
const state = buildMatch(['zhangfei', 'liubei', 'guanyu'], ['caocao', 'xiahoudun', 'zhenji'], 7)
state.generals[3].hand = [
    card('bug-equip-1', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6),
    card('bug-sha-1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
]
beginMatchLog(state, 7, '3v3')

// 第 1 步：装备武器（只是给第 2 步垫一个「步前快照」）
const equipPayload = { cardId: 'bug-equip-1', targetIndices: [] }
const equipFrom = state.log.length
const equipResult = handleUseCard(state, HUMAN_PLAYER_ID, equipPayload)
check('夹具：玩家装备武器被引擎接受', !(equipResult && 'error' in equipResult), equipResult)
recordMatchAction(state, 'use_card', equipPayload, equipFrom, { side: 'human' })
captureBugStep(state, HUMAN_PLAYER_ID)
const logLenAfterEquip = state.log.length

// 第 2 步（焦点）：对距离 1 的冷方 2 号位出杀
const payload = { cardId: 'bug-sha-1', targetIndices: [2] }
const logFrom = state.log.length
const useResult = handleUseCard(state, HUMAN_PLAYER_ID, payload)
check('夹具：玩家出杀被引擎接受', !(useResult && 'error' in useResult), useResult)
recordMatchAction(state, 'use_card', payload, logFrom, { side: 'human' })
captureBugStep(state, HUMAN_PLAYER_ID)
const stateLogAfterStep = state.log.map((entry) => entry.text)

const log = exportCurrentMatchLog()
const bundle = buildBugBundle(state, log, { actionSeq: 2 })
check('包基本字段', !!bundle && bundle.kind === 'sgsoffline-bug' && bundle.version === 1)
check('焦点步 = 点中的操作步且步前局面完整', !!bundle && bundle.focus.actionSeq === 2 && bundle.focus.exactBefore && !!bundle.before && !!bundle.after,
    bundle?.focus)
check('文件名带对局与步骤', !!bundle && bugBundleFileName(bundle).endsWith(`-${log!.id}-a2.json`), bundle && bugBundleFileName(bundle))
check('before 是克隆而不是原局面引用', !!bundle && bundle.before!.state !== state)
check('before 停在该步执行前（日志条数 = 上一步结束时）', !!bundle && bundle.before!.state.log.length === logLenAfterEquip,
    { beforeLogs: bundle?.before?.state.log.length, logLenAfterEquip })
check('before.context 带随机游标', !!bundle && typeof bundle.before!.context.cursor === 'number' && typeof bundle.before!.context.seed === 'number')
check('包内记录该步日志', !!bundle && bundle.actions[1].logs.length > 0 && bundle.actions[1].logs.every((line) => stateLogAfterStep.includes(line)),
    bundle?.actions[1].logs)
check('包内日志窗口覆盖该步', !!bundle && bundle.logs.some((entry) => entry.actionSeq === 2))
check('阵容回退到当前局面', !!bundle && bundle.match.generals.length === 6 && bundle.match.generals[3].id === 'zhangfei', bundle?.match.generals)

// 恢复步前局面 → 用同一入口重放 → 结算日志必须逐条一致
const before = bundle!.before!
const replay = JSON.parse(JSON.stringify(before.state)) as GameState
importSessionContext(replay, before.context)
const replayFrom = replay.log.length
const replayResult = handleUseCard(replay, before.actorPlayerId, payload)
const produced = replay.log.slice(replayFrom).map((entry) => entry.text)
const recorded = bundle!.actions[1].logs
check('重放：引擎接受同一操作', !(replayResult && 'error' in replayResult), replayResult)
check('重放：结算日志与当时逐条一致', produced.length === recorded.length && produced.every((line, i) => line === recorded[i]),
    { produced, recorded })
check('重放：步后盘面与原 after 快照体力一致', replay.generals[2].hp === bundle!.after!.state.generals[2].hp,
    { replayHp: replay.generals[2].hp, afterHp: bundle!.after!.state.generals[2].hp })
check('重放：日志总条数与当时一致', replay.log.length === stateLogAfterStep.length,
    { replay: replay.log.length, actual: stateLogAfterStep.length })

// 定位不到（步号越界）时退回最近一步，而不是给一个空包
const fallback = buildBugBundle(state, log, { actionSeq: 999 })
check('越界锚点退回最近一步', !!fallback && fallback.focus.actionSeq === 2 && !!fallback.before, fallback?.focus)

console.log('[报 bug 现场包：AI 步骤重放]')

// 换冷方 0 号位行动：曹操手里一张杀，打距离 1 的暖方 5 号位（关羽）
state.activeGeneralIndex = 0
state.activePlayerFaction = Faction.COOL
state.turnPhase = TurnPhase.ACTION
state.generals[0].hand = [card('bug-sha-2', BasicCardName.ATTACK, CardSuit.SPADE, 8)]
state.attackUsedThisTurn = 0
const aiLogFrom = state.log.length
let aiRecorded = false
const advanced = advanceOnce(state, {
    humanPlayerId: HUMAN_PLAYER_ID,
    aiPlayerId: AI_PLAYER_ID,
    hotseat: false,
    onAiAction: (next, from) => {
        recordMatchAction(next, 'ai_step', undefined, from, { side: 'ai' })
        captureBugStep(next, AI_PLAYER_ID)
        aiRecorded = true
    },
})
check('夹具：AI 步骤推进并产生日志', advanced && aiRecorded && state.log.length > aiLogFrom, { advanced, aiRecorded })
const aiSeq = log!.actions.length
const aiBundle = buildBugBundle(state, log, { actionSeq: aiSeq })
check('AI 步骤：包里有步前局面', !!aiBundle && aiBundle.focus.actionSeq === aiSeq && aiBundle.focus.exactBefore && !!aiBundle.before)
if (aiBundle?.before) {
    const aiReplay = JSON.parse(JSON.stringify(aiBundle.before.state)) as GameState
    importSessionContext(aiReplay, aiBundle.before.context)
    const from = aiReplay.log.length
    advanceOnce(aiReplay, { humanPlayerId: HUMAN_PLAYER_ID, aiPlayerId: AI_PLAYER_ID, hotseat: false })
    const aiProduced = aiReplay.log.slice(from).map((entry) => entry.text)
    const aiRecordedLogs = aiBundle.actions.find((action) => action.seq === aiSeq)!.logs
    check('AI 步骤：重放日志与当时逐条一致', aiProduced.length === aiRecordedLogs.length && aiProduced.every((line, i) => line === aiRecordedLogs[i]),
        { aiProduced, aiRecordedLogs })
}

// 新开一局：没有新快照时不能把上一局的局面塞进新包
resetBugSnapshots()
const freshState = buildMatch(['zhangfei', 'liubei', 'guanyu'], ['caocao', 'xiahoudun', 'zhenji'], 11)
beginMatchLog(freshState, 11, '3v3')
const freshBundle = buildBugBundle(freshState, exportCurrentMatchLog(), null)
check('新局没有快照时不会混入上一局局面', !!freshBundle && freshBundle.before === null && freshBundle.focus.actionSeq === null,
    freshBundle?.focus)

finishMatchLog()
finishChecks('报 bug 现场包')