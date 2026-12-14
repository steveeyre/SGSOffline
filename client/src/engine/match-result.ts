/**
 * 结算结果存档：终局时 resume 存档会被立刻清掉（见 local-dispatch 的 finishIfOver / 认输），
 * 但结算页刷新后仍然要知道「谁赢了、我是哪一边、本局统计是什么」。
 *
 * 单独成一个模块，不依赖 local-dispatch：那边会把 Worker 一起拉进来，
 * 引擎检查片无法引入（esbuild 解析不了 `?worker&inline`）。
 */
import type { Faction, GameMode, GameState } from 'sgsoffline-shared'
import { readStorageItem, removeStorageItem, safeStorage, writeStorageItem } from './storage-keys'

export const LAST_RESULT_KEY = 'sgsoffline.lastResult.v1'
/** 结果存档自己的契约版本：字段增删时 bump，旧档直接丢弃（只是展示用，丢了不影响对局） */
export const LAST_RESULT_VERSION = 1

export interface LastResult {
    version: number
    savedAt: number
    seed: number | null
    mode: GameMode
    hotseat: boolean
    myFaction: Faction | null
    winnerFaction: Faction | null
    state: GameState
}

export interface LastResultMeta {
    seed: number | null
    mode: GameMode
    hotseat: boolean
    myFaction: Faction | null
}

/** 终局落一处结果存档：写失败（隐私模式/配额）时结算页退化为原行为，不影响对局 */
export function recordLastResult(
    state: GameState,
    winnerFaction: Faction | null,
    meta: LastResultMeta,
): void {
    const store = safeStorage()
    if (!store) return
    const save: LastResult = {
        version: LAST_RESULT_VERSION,
        savedAt: Date.now(),
        seed: meta.seed,
        mode: meta.mode,
        hotseat: meta.hotseat,
        myFaction: meta.myFaction,
        winnerFaction,
        state,
    }
    try {
        writeStorageItem(store, LAST_RESULT_KEY, JSON.stringify(save))
    } catch {
        // 序列化或配额失败都放弃，不能因为结算存档影响对局
    }
}

/** 结算页读回上一次终局：没有存档（没打过 / 存档过期）时返回 null */
export function getLastResult(): LastResult | null {
    const store = safeStorage()
    if (!store) return null
    try {
        const raw = readStorageItem(store, LAST_RESULT_KEY)
        if (!raw) return null
        const parsed = JSON.parse(raw) as LastResult
        if (parsed?.version !== LAST_RESULT_VERSION || !parsed.state) return null
        if (!Array.isArray((parsed.state as GameState).generals)) return null
        return parsed
    } catch {
        return null
    }
}

/** 开新局时清掉上一次的结果，避免结算页拿到上一局的胜负 */
export function clearLastResult(): void {
    const store = safeStorage()
    if (store) removeStorageItem(store, LAST_RESULT_KEY)
}
