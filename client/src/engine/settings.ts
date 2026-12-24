/**
 * 玩家偏好：AI 演算节奏与静音。
 *
 * 之前这两项都只活在内存里（节奏是模块变量、背景音乐音量写死 0.3），
 * 每次重开都要重新调。这里做成一份带默认值的小配置，读写都在本文件内，
 * 其它模块只调 getSettings/saveSettings。
 */
import { readStorageItem, writeStorageItem } from './storage-keys'

export interface Settings {
    /** AI 每步之间的停顿下限（毫秒）：300 正常 / 160 快速 / 0 瞬时。动画没播完会自动多等，见 `fx/fx-idle` */
    pace: number
    /** 关闭全部音效与语音 */
    muted: boolean
    /** 只关闭语音台词（技能 / 出牌 / 阵亡 / 胜利），音效仍开 */
    voiceMuted: boolean
    /** 精简动效：关闭震屏、全屏层特效与桌面墨尘，动画组并发降为 1 */
    fxLite: boolean
    /** 牌桌留白：放宽武将行间距与中央出牌区留白 */
    boardRoomy: boolean
    /** 语音音量倍率（低 0.6 / 中 0.8 / 高 1） */
    voiceVolume: number
}

/**
 * 节拍下限：从前是「固定停 850ms 给玩家看清」，现在改成「至少停这么久，动画没播完再等」。
 * 固定停顿时长由动画本身决定（出牌 1300ms 的上限仍然兜底），所以这个下限可以压到 300ms。
 */
export const PAUSE_NORMAL = 300
export const PAUSE_FAST = 160

const KEY = 'sgsoffline.settings'

export const DEFAULT_SETTINGS: Settings = {
    pace: PAUSE_NORMAL,
    muted: false,
    voiceMuted: false,
    fxLite: false,
    boardRoomy: false,
    voiceVolume: 1,
}

/** 逐项校验，脏数据回退默认，不让一个坏值把界面拖坏 */
function sanitize(raw: unknown): Settings {
    const src = (raw && typeof raw === 'object' ? raw : {}) as Partial<Settings>
    const pace = src.pace === PAUSE_NORMAL || src.pace === PAUSE_FAST || src.pace === 0
        ? src.pace
        : DEFAULT_SETTINGS.pace
    const muted = typeof src.muted === 'boolean' ? src.muted : DEFAULT_SETTINGS.muted
    const voiceMuted = typeof src.voiceMuted === 'boolean' ? src.voiceMuted : DEFAULT_SETTINGS.voiceMuted
    const fxLite = typeof src.fxLite === 'boolean' ? src.fxLite : DEFAULT_SETTINGS.fxLite
    const boardRoomy = typeof src.boardRoomy === 'boolean' ? src.boardRoomy : DEFAULT_SETTINGS.boardRoomy
    const voiceVolume = src.voiceVolume === 0.6 || src.voiceVolume === 0.8 || src.voiceVolume === 1
        ? src.voiceVolume
        : DEFAULT_SETTINGS.voiceVolume
    return { pace, muted, voiceMuted, fxLite, boardRoomy, voiceVolume }
}

let cached: Settings | null = null

function read(): Settings {
    try {
        if (typeof localStorage === 'undefined') return { ...DEFAULT_SETTINGS }
        const raw = readStorageItem(localStorage, KEY)
        return sanitize(raw ? JSON.parse(raw) : null)
    } catch {
        return { ...DEFAULT_SETTINGS }
    }
}

export function getSettings(): Settings {
    if (!cached) cached = read()
    return cached
}

/** 写入并立即生效（调用方负责把 pace 同步给调度层） */
export function saveSettings(patch: Partial<Settings>): Settings {
    cached = sanitize({ ...getSettings(), ...patch })
    try {
        if (typeof localStorage !== 'undefined') {
            writeStorageItem(localStorage, KEY, JSON.stringify(cached))
        }
    } catch {
        // 存储不可用时只保留本次会话内的设置
    }
    return cached
}
