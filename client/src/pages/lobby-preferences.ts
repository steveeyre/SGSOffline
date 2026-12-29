/**
 * 大厅页（菜单页）的本地偏好：各模式记住上次所选阵营、爬塔难度、塔防难度，
 * 以及原本已有的模式 / 奇技 / 限次 / 牌堆优化开关。
 *
 * 独立成文件，便于在 Node 检查脚本里注入 localStorage 做往返验证，
 * 也避免 LobbyPage 里的读写分散遗漏。
 */
import { GameMode, type SkillLimitRule } from 'sgsoffline-shared'
import type { Difficulty } from '../modes/Roguelike/roguelike-run'
import { readStorageItem, safeStorage, writeStorageItem } from '../engine/storage-keys'

export type LocalSide = 'random' | 'cool' | 'warm' | 'hotseat' | 'landlord' | 'farmers'

const MODE_KEY = 'sgsoffline.gameMode'
const ODDITY_KEY = 'sgsoffline.oddityMode'
const SKILL_LIMIT_KEY = 'sgsoffline.skillLimitRule'
const WEAPON_ENHANCE_KEY = 'sgsoffline.weaponEnhance'
const SIDE_KEY_PREFIX = 'sgsoffline.localSide.'
const ROGUE_DIFFICULTY_KEY = 'sgsoffline.rogueDifficulty'
const TD_DIFFICULTY_KEY = 'sgsoffline.tdDifficulty'

function readPref(key: string): string | null {
    try {
        const store = safeStorage()
        return store ? readStorageItem(store, key) : null
    } catch {
        return null
    }
}

function writePref(key: string, value: string): void {
    try {
        const store = safeStorage()
        if (store) writeStorageItem(store, key, value)
    } catch {
        /* ignore */
    }
}

export function getModePreference(): GameMode {
    const stored = readPref(MODE_KEY)
    if (stored === GameMode.DOUDIZHU || stored === GameMode.HUANLE_SHUANG
        || stored === GameMode.FOUR_VS_FOUR || stored === GameMode.BLOODY_BATTLE
        || stored === GameMode.CLASSIC) {
        return stored
    }
    // 无记忆时默认第一项
    return GameMode.DOUDIZHU
}

export function setModePreference(mode: GameMode): void {
    writePref(MODE_KEY, mode)
}

export function getOddityPreference(): boolean {
    return readPref(ODDITY_KEY) === 'on'
}

export function setOddityPreference(on: boolean): void {
    writePref(ODDITY_KEY, on ? 'on' : 'off')
}

export function getSkillLimitPreference(): SkillLimitRule {
    // 无记忆时开关默认关闭，即不限次数
    return readPref(SKILL_LIMIT_KEY) === 'limited' ? 'limited' : 'unlimited'
}

export function setSkillLimitPreference(rule: SkillLimitRule): void {
    writePref(SKILL_LIMIT_KEY, rule)
}

export function getWeaponEnhancePreference(): boolean {
    return readPref(WEAPON_ENHANCE_KEY) === 'on'
}

export function setWeaponEnhancePreference(on: boolean): void {
    writePref(WEAPON_ENHANCE_KEY, on ? 'on' : 'off')
}

/** 每个模式合法的阵营选项：斗地主是地主/农民，其余模式是冷/暖 */
export function validSidesOf(mode: GameMode): LocalSide[] {
    return mode === GameMode.DOUDIZHU
        ? ['random', 'landlord', 'farmers', 'hotseat']
        : ['random', 'cool', 'warm', 'hotseat']
}

export function isSideValidForMode(mode: GameMode, side: LocalSide): boolean {
    return validSidesOf(mode).includes(side)
}

/** 各模式分开记忆上次阵营（切到别的模式再切回来也能恢复），非法值回退随机 */
export function getSidePreference(mode: GameMode): LocalSide {
    const stored = readPref(SIDE_KEY_PREFIX + mode) as LocalSide | null
    return stored && isSideValidForMode(mode, stored) ? stored : 'random'
}

export function setSidePreference(mode: GameMode, side: LocalSide): void {
    if (!isSideValidForMode(mode, side)) return
    writePref(SIDE_KEY_PREFIX + mode, side)
}

export function getRogueDifficultyPreference(): Difficulty {
    const raw = readPref(ROGUE_DIFFICULTY_KEY)
    const n = raw === null || raw === '' ? NaN : Number(raw)
    return Number.isInteger(n) && n >= 0 && n <= 6 ? n as Difficulty : 1
}

export function setRogueDifficultyPreference(difficulty: Difficulty): void {
    if (!Number.isInteger(difficulty) || difficulty < 0 || difficulty > 6) return
    writePref(ROGUE_DIFFICULTY_KEY, String(difficulty))
}

export function getTdDifficultyPreference(): number {
    const raw = readPref(TD_DIFFICULTY_KEY)
    const n = raw === null || raw === '' ? NaN : Number(raw)
    return Number.isInteger(n) && n >= 0 && n <= 5 ? n : 0
}

export function setTdDifficultyPreference(difficulty: number): void {
    if (!Number.isInteger(difficulty) || difficulty < 0 || difficulty > 5) return
    writePref(TD_DIFFICULTY_KEY, String(difficulty))
}