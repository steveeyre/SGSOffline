/**
 * 爬塔单局会话：把 roguelike-run 的数据层接到界面与本地对局驱动上。
 *
 * 负责三件事：开局（交互模式）、把 BattleSpec 译成引擎建局参数并交出可逐步驱动的
 * 战斗会话、以及单局存档（localStorage）。规则本身仍只写在 run / battle 两层。
 */
import {
    applyBattleResult,
    beginInitialTactic,
    continueDuel,
    createRun,
    frenzyThreshold,
    tacticAffinityOf,
    type BattleSpec,
    type Difficulty,
    type RunState,
} from './roguelike-run'
import {
    beginRoguelikeBattle,
    victoryLabel,
    type BattleOptions,
    type BattleResult,
    type BattleSession,
} from './roguelike-battle'
import { TRACKS, generateActMap, nodeById } from './roguelike-map'
import { readStorageItem, removeStorageItem, writeStorageItem } from '../../engine/storage-keys'

export const RUN_KEY = 'sgsoffline.roguelikeRun.v1'
const RUN_VERSION = 1

/** 开新局：交互模式下开局先做初始战法三选一，节点奖励走 RunState.pending */
export function newRun(seed: number, difficulty: Difficulty, mainGeneralId?: string): RunState {
    const run = createRun(seed, difficulty, mainGeneralId, true)
    beginInitialTactic(run)
    return run
}

/** 把建局参数译成引擎战斗参数（全部由 BattleSpec 决定，界面不再二次装配） */
export function battleOptionsFor(run: RunState, spec: BattleSpec, seed: number): BattleOptions {
    return {
        seed,
        deck: run.deck,
        allyIds: spec.deploy ?? run.roster,
        coolIds: spec.enemies,
        leaderId: spec.leaderId,
        npcId: spec.npcId,
        allyStartHp: spec.startHp,
        enemyStartHp: spec.startEnemyHp,
        allyMaxHp: spec.maxHp,
        allySkills: spec.skills,
        enemySkills: spec.enemySkills,
        judgeReveal: spec.judgeReveal,
        enemyStartCards: spec.enemyStartCards,
        frenzyThreshold: run.frenzyThreshold,
        enemyExtraHand: spec.extraHand,
        enemyExtraMaxHp: spec.extraMaxHp,
        enemyExtraDraw: spec.extraDraw,
        restEnabled: spec.rest,
        enemyChained: spec.enemyChained,
        enemyChainedLabel: spec.enemyChainedLabel,
        allyEquip: spec.equip,
        allyExtraHand: spec.extraHandCards,
        enemyFirst: spec.enemyFirst,
        allyArmorGift: spec.allyArmorGift,
        enemyHandLimitMinus: spec.enemyHandLimitMinus,
        enemySlashDraw: spec.enemySlashDraw,
        allyMaxHpBonus: spec.allyMaxHpBonus,
        allyChain: spec.allyChain,
        allySlashNoRange: spec.allySlashNoRange,
        allyAvoidSlash: spec.allyAvoidSlash,
        lastStandSave: spec.lastStandSave,
        fireBonus: spec.fireBonus,
        roundEndDiscard: spec.roundEndDiscard,
        shareHand: spec.shareHand,
        waves: spec.waves,
        victory: spec.victory,
        tactic: spec.tactic,
        brief: {
            label: spec.label,
            env: spec.env,
            victory: victoryLabel(spec.victory),
            allyTactics: [...run.tactics],
            allyTacticDetails: spec.allyTacticDetails,
            publicDeck: spec.publicDeck,
        },
        enemyTactics: spec.enemyTactics,
        enemyEquip: spec.enemyEquip,
        phaseShift: spec.phaseShift,
        roundStartDiscardMost: spec.roundStartDiscardMost,
        calmRoundDraw: spec.calmRoundDraw,
        damageReflect: spec.damageReflect,
        killDraw: spec.killDraw,
        lowHandDraw: spec.lowHandDraw,
        allySlashBonus: spec.allySlashBonus,
        firstDamageGuard: spec.firstDamageGuard,
        openingStrike: spec.openingStrike,
        lowHpGuard: spec.lowHpGuard,
        enemyMaxHpMinus: spec.enemyMaxHpMinus,
        roundStartDrain: spec.roundStartDrain,
        killRampage: spec.killRampage,
        scoutDiscard: spec.scoutDiscard,
        bulwark: spec.bulwark,
        breakSupply: spec.breakSupply,
        lonelySlash: spec.lonelySlash,
        hurtDraw: spec.hurtDraw,
        hitSilence: spec.hitSilence,
        // 交互式战斗没有自对弈的步数上限，轮次上限仍保留作为兜底
        maxRounds: 40,
    }
}

/** 进入战斗：钩子装好后交给界面逐步驱动 */
export function openBattle(run: RunState, spec: BattleSpec, seed: number): BattleSession {
    return beginRoguelikeBattle(battleOptionsFor(run, spec, seed))
}

/** 战斗结束回写单局状态（体力保留、奖励、幕推进） */
export function settleBattle(run: RunState, nodeId: string, result: BattleResult): void {
    applyBattleResult(run, nodeId, result)
}

/** 斗将节点打完一场但整条队列未分胜负时，返回下一场 1v1 的节点与建局参数 */
export function pendingDuelBattle(run: RunState): { nodeId: string; spec: BattleSpec } | undefined {
    if (run.defeated || run.cleared) return undefined
    if (!run.duel || run.duel.winner) return undefined
    if (!run.current) return undefined
    const spec = continueDuel(run)
    return spec ? { nodeId: run.current, spec } : undefined
}

interface RunSave {
    version: number
    savedAt: number
    run: RunState
}

function storage(): Storage | null {
    try {
        return typeof localStorage !== 'undefined' ? localStorage : null
    } catch {
        return null
    }
}

export function saveRun(run: RunState): void {
    const store = storage()
    if (!store) return
    const save: RunSave = { version: RUN_VERSION, savedAt: Date.now(), run }
    writeStorageItem(store, RUN_KEY, JSON.stringify(save))
}

/**
 * 旧存档补字段：读盘时把后加的字段补成默认值。
 * 不做这一步，旧档进页面第一次读 `run.bench.length` 就会崩。
 */
export function migrateRun(saved: RunState): RunState {
    const run = saved
    run.bench ??= []
    run.skillPackage ??= []
    run.skillChoices ??= null
    run.tacticChoices ??= null
    run.tactics ??= []
    run.tacticBias ??= tacticAffinityOf(run.roster[0] ?? '')
    run.initialTactic ??= false
    run.equipment ??= []
    run.extraHand ??= []
    run.teamHp ??= {}
    run.maxHpPenalty ??= 0
    run.maxHpBonus ??= {}
    run.shopBought ??= []
    run.shopRefresh ??= 0
    run.deckTrims ??= 0
    run.interactive ??= false
    run.log ??= []
    run.gold ??= 0
    run.cleared ??= false
    run.defeated ??= false
    run.brokenCount ??= 0
    run.nodesCleared ??= 0
    run.battlesWon ??= 0
    run.difficulty ??= 1
    run.frenzyThreshold ??= frenzyThreshold(run.difficulty)
    run.maxSlots ??= Math.min(3, Math.max(1, run.roster?.length ?? 1))
    // 旧档可能只推进了 act 而没有换地图：按幕次重建，否则首领胜利后仍回到上一幕节点
    if (run.actMap.act !== run.act) {
        run.actMap = generateActMap(run.seed, run.act)
        run.current = null
    } else if (run.current && !nodeById(run.actMap, run.current)) {
        run.current = null
    }
    // 早先的地图没有轨道号，按同层次序补一个，否则渲染时定位不到列
    for (const layer of run.actMap.layers) {
        layer.forEach((node, i) => { node.col ??= i % TRACKS })
    }
    return run
}

export function loadRun(): RunState | undefined {
    const store = storage()
    if (!store) return undefined
    try {
        const raw = readStorageItem(store, RUN_KEY)
        if (!raw) return undefined
        const parsed = JSON.parse(raw) as RunSave
        if (parsed?.version !== RUN_VERSION || !parsed.run?.actMap) return undefined
        return migrateRun(parsed.run)
    } catch {
        return undefined
    }
}

export function clearRun(): void {
    const store = storage()
    if (store) removeStorageItem(store, RUN_KEY)
}

export function hasSavedRun(): boolean {
    return loadRun() !== undefined
}
