/**
 * 大厅页（菜单页）本地偏好记忆的回归断言：
 * 模式 / 阵营（按模式分开记）/ 奇技 / 限次 / 牌堆优化 / 爬塔难度 / 塔防难度
 * 重新进入菜单页时要读回上次选项，非法脏值回退默认。
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { GameMode } from 'sgsoffline-shared'
import { check, finishChecks } from '../harness'
import {
    getModePreference, getOddityPreference, getRogueDifficultyPreference, getSidePreference,
    getSkillLimitPreference, getTdDifficultyPreference, getWeaponEnhancePreference,
    setModePreference, setOddityPreference, setRogueDifficultyPreference, setSidePreference,
    setSkillLimitPreference, setTdDifficultyPreference, setWeaponEnhancePreference,
} from '../../src/pages/lobby-preferences'

const mem = new Map<string, string>()
const stub = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => { mem.set(k, v) },
    removeItem: (k: string) => { mem.delete(k) },
    clear: () => mem.clear(),
    key: (i: number) => [...mem.keys()][i] ?? null,
    get length() { return mem.size },
}
;(globalThis as unknown as { localStorage: unknown }).localStorage = stub

// 干净存储：全部回默认
mem.clear()
check('大厅偏好：空存储回退默认值',
    getModePreference() === GameMode.DOUDIZHU
    && getSidePreference(GameMode.DOUDIZHU) === 'random'
    && getSidePreference(GameMode.CLASSIC) === 'random'
    && getRogueDifficultyPreference() === 1
    && getTdDifficultyPreference() === 0
    && getOddityPreference() === false
    && getSkillLimitPreference() === 'unlimited'
    && getWeaponEnhancePreference() === false,
    [...mem.entries()])

// 写入后重新读取（模拟离开菜单页再回来）：所有选项都保持上次选择
setModePreference(GameMode.CLASSIC)
setSidePreference(GameMode.DOUDIZHU, 'farmers')
setSidePreference(GameMode.CLASSIC, 'warm')
setSidePreference(GameMode.FOUR_VS_FOUR, 'hotseat')
setOddityPreference(true)
setSkillLimitPreference('limited')
setWeaponEnhancePreference(true)
setRogueDifficultyPreference(4)
setTdDifficultyPreference(3)
check('大厅偏好：模式 / 开关 / 难度读回上次选项',
    getModePreference() === GameMode.CLASSIC
    && getOddityPreference() === true
    && getSkillLimitPreference() === 'limited'
    && getWeaponEnhancePreference() === true
    && getRogueDifficultyPreference() === 4
    && getTdDifficultyPreference() === 3,
    [...mem.entries()])
check('大厅偏好：阵营按模式分别记忆（斗地主地主/农民与冷暖不互通）',
    getSidePreference(GameMode.DOUDIZHU) === 'farmers'
    && getSidePreference(GameMode.CLASSIC) === 'warm'
    && getSidePreference(GameMode.FOUR_VS_FOUR) === 'hotseat'
    && getSidePreference(GameMode.HUANLE_SHUANG) === 'random',
    [...mem.entries()])

// 非法 / 跨模式脏值不能把界面拖成非法阵营
mem.set('sgsoffline.localSide.classic', 'landlord')
mem.set('sgsoffline.localSide.doudizhu', 'cool')
mem.set('sgsoffline.rogueDifficulty', '99')
mem.set('sgsoffline.tdDifficulty', 'abc')
check('大厅偏好：非法阵营 / 难度脏值安全回退',
    getSidePreference(GameMode.CLASSIC) === 'random'
    && getSidePreference(GameMode.DOUDIZHU) === 'random'
    && getRogueDifficultyPreference() === 1
    && getTdDifficultyPreference() === 0,
    [...mem.entries()])

// 页面接线：初始值读偏好、切换模式恢复该模式阵营、点击写入偏好，不再把难度重置为 0
const lobby = readFileSync(join(process.cwd(), 'src', 'pages', 'LobbyPage.tsx'), 'utf8')
check('大厅页：初始状态从偏好读取（含阵营与爬塔/塔防难度）',
    lobby.includes('useState<LocalSide>(() => getSidePreference(mode))')
    && lobby.includes('useState<Difficulty>(() => getRogueDifficultyPreference())')
    && lobby.includes('useState(() => getTdDifficultyPreference())'),
    'LobbyPage.tsx 初始状态未读取偏好')
check('大厅页：切换模式不再清空为随机阵营，而是恢复该模式上次阵营',
    lobby.includes('setSide(getSidePreference(next))')
    && !lobby.includes("setSide('random')")
    && lobby.includes('onClick={() => selectSide(item.value)}'),
    'LobbyPage.tsx 仍会重置阵营或未接线 selectSide')
check('大厅页：爬塔 / 塔防难度点击写入记忆且打开塔防弹窗不重置难度',
    lobby.includes('onClick={() => selectRogueDifficulty(d)}')
    && lobby.includes('onClick={() => selectTdDifficulty(d)}')
    && !lobby.includes('setTdDifficulty(0)'),
    'LobbyPage.tsx 难度选择未持久化或仍被重置')

finishChecks('大厅页偏好记忆')