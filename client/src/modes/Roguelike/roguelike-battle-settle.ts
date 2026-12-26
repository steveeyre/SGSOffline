/**
 * 爬塔战斗回合结算：己方轮次 / 以逸待劳 / 判定摸牌 / 空闲敌人 / 痕迹 / 击杀回血 / 波次与死亡记录。
 */

import { Faction, GameMode, GameState, SeatRole, TurnPhase } from 'sgsoffline-shared'
import { addLog, createGeneralInstance } from '../../engine/game-state'
import { applyLordSkillModeRule } from '../../engine/lord-skill-rules'
import { dealDamage } from '../../engine/game-actions/damage'
import { performSkillJudge } from '../../engine/game-actions/judge'
import { cardFullName } from '../../engine/card-utils'
import { getGeneralById } from '../../engine/generals'
import { AI_PLAYER_ID } from '../../engine/local-match'
import { randomInt } from '../../engine/rng'

/**
 * 己方轮次计数：我方存活角色各开始过一个回合，才算一个完整轮次。
 *
 * 以 `turnSerial` 判定「回合开始」，而不是每次结算都记一次：
 * 一名角色在一个回合里可能出很多张牌，若按结算步计数，1 人队伍会把
 * 每个动作都算成一轮，狂暴在第 2 个引擎轮次就叠满。
 * 阵亡 / 休整中的角色不再行动，所以分母按存活角色算。
 */
import type { RogueContext } from './roguelike-battle'
import { REST_ROUNDS, applyTurnStartRules, beginOwnRound, delayedTricksOn, drawCards, finish, isTiedDown, nameOf, reviveResting } from './roguelike-battle'

/** 我方全灭文案：按实际上阵人数描述，单人开局不能仍写“三人” */
export function allWarmDeadReason(state: GameState): string {
    const total = state.generals.filter(g => g.faction === Faction.WARM).length
    if (total === 3) return '我方三人全部阵亡'
    if (total === 1) return '我方主将阵亡'
    return `我方全员阵亡（${total} 人）`
}

export function countOwnRound(state: GameState, ctx: RogueContext): void {
    const serial = state.turnSerial ?? 0
    if (serial !== ctx.lastAllyTurnSerial) {
        ctx.lastAllyTurnSerial = serial
        const idx = state.activeGeneralIndex
        const g = state.generals[idx]
        if (g && g.faction === Faction.WARM && g.alive && !ctx.specialIndices.has(idx)) {
            ctx.allyTurnsThisRound.add(idx)
        }
    }
    const active = state.generals
        .map((x, i) => ({ x, i }))
        .filter(({ x, i }) => x.alive && x.faction === Faction.WARM && !ctx.specialIndices.has(i))
        .map(({ i }) => i)
    if (active.length === 0) return
    if (active.some(i => !ctx.allyTurnsThisRound.has(i))) return
    ctx.allyTurnsThisRound.clear()
    beginOwnRound(state, ctx)
}

/** 以逸待劳：上一名我方角色回合内未出【杀】，回合结束时摸牌 */
export function settleRestraint(state: GameState, ctx: RogueContext): void {
    const enemyLabels = ctx.enemyMods.labels ?? []
    const prevIndex = ctx.lastActorIndex
    if (prevIndex >= 0) {
        const prevGeneral = state.generals[prevIndex]
        if (prevGeneral && prevGeneral.faction === Faction.COOL && prevGeneral.alive
            && enemyLabels.includes('以逸待劳') && (state.attackUsedThisTurn ?? 0) === 0) {
            prevGeneral.hand.push(...drawCards(state, 1))
            addLog(state, `【以逸待劳·敌】【${nameOf(prevGeneral)}】回合内未出【杀】，摸 1 张牌`)
        }
    }
    if (ctx.restraintDraw <= 0) return
    const prev = ctx.lastActorIndex
    if (prev < 0) return
    const g = state.generals[prev]
    if (!g || g.faction !== Faction.WARM || !g.alive) return
    if (ctx.specialIndices.has(prev)) return
    if (ctx.allySlashUsed.get(prev)) return
    g.hand.push(...drawCards(state, ctx.restraintDraw))
    const name = getGeneralById(g.generalId)?.name ?? g.generalId
    addLog(state, `【以逸待劳】【${name}】回合内未出【杀】，摸 ${ctx.restraintDraw} 张牌`)
}

/** 料事如神：敌方角色于判定阶段判定时，我方全体摸牌 */
export function settleJudgeDraw(state: GameState, ctx: RogueContext): void {
    const enemyLabels = ctx.enemyMods.labels ?? []
    if (enemyLabels.includes('料事如神') && state.turnPhase === TurnPhase.JUDGE) {
        const active = state.generals[state.activeGeneralIndex]
        if (active?.faction === Faction.WARM) {
            const serial = `enemyJudge:${state.turnSerial ?? 0}`
            if (!ctx.ambushSeen.has(serial)) {
                ctx.ambushSeen.add(serial)
                for (const g of state.generals) {
                    if (g.faction !== Faction.COOL || !g.alive) continue
                    g.hand.push(...drawCards(state, 1))
                }
                addLog(state, `【料事如神·敌】【${nameOf(active)}】判定，敌方全体各摸 1 张牌`)
            }
        }
    }
    if (ctx.judgeDraw <= 0) return
    if (state.turnPhase !== TurnPhase.JUDGE) return
    const general = state.generals[state.activeGeneralIndex]
    if (!general || general.faction !== Faction.COOL) return
    const serial = state.turnSerial ?? 0
    if (ctx.judgeSeen.has(serial)) return
    ctx.judgeSeen.add(serial)
    for (const g of state.generals) {
        if (g.faction !== Faction.WARM || !g.alive) continue
        g.hand.push(...drawCards(state, ctx.judgeDraw))
    }
    addLog(state, `【料事如神】【${nameOf(general)}】判定，我方全体各摸 ${ctx.judgeDraw} 张牌`)
}

/** 据险观变：敌方角色整回合没有对其他角色使用过牌时，我方全体摸牌 */
export function settleIdleEnemy(state: GameState, ctx: RogueContext, endedIndex: number): void {
    if (endedIndex < 0) return
    const ended = state.generals[endedIndex]
    if (!ended) return
    const enemyLabels = ctx.enemyMods.labels ?? []
    if (ended.faction === Faction.WARM && enemyLabels.includes('据险观变')
        && (ended.cardsUsedOnOthersThisTurn ?? 0) === 0) {
        for (const g of state.generals) {
            if (g.faction !== Faction.COOL || !g.alive) continue
            g.hand.push(...drawCards(state, 1))
        }
        addLog(state, `【据险观变·敌】【${nameOf(ended)}】整回合没有对其他角色使用过牌，敌方全体各摸 1 张牌`)
    }
    if (ctx.idleRoundDraw <= 0) return
    if (ended.faction !== Faction.COOL) return
    if ((ended.cardsUsedOnOthersThisTurn ?? 0) > 0) return
    for (const g of state.generals) {
        if (g.faction !== Faction.WARM || !g.alive) continue
        g.hand.push(...drawCards(state, ctx.idleRoundDraw))
    }
    addLog(state, `【据险观变】【${nameOf(ended)}】整回合没有对其他角色使用过牌，我方全体各摸 ${ctx.idleRoundDraw} 张牌`)
}

/** 藏锋敛锐：手牌上限 + 护甲数（护甲被打掉后回落） */
export function settleArmorLimit(state: GameState, ctx: RogueContext): void {
    if (!ctx.peachArmor) return
    state.generals.forEach((g, idx) => {
        if (g.faction !== Faction.WARM) return
        const prev = ctx.armorLimitMarks.get(idx) ?? 0
        const cur = g.armorPoints ?? 0
        if (prev === cur) return
        g.handLimitPenalty = (g.handLimitPenalty ?? 0) - (cur - prev)
        ctx.armorLimitMarks.set(idx, cur)
    })
}

/** 绝处逢生 / 养精蓄锐 / 以血还血：按步比对快照触发 */
export function settleTraces(state: GameState, ctx: RogueContext): void {
    const activeIdx = state.activeGeneralIndex
    const enemyLabelsForTrace = ctx.enemyMods.labels ?? []
    state.generals.forEach((g, idx) => {
        const prevHand = ctx.handSnap.get(idx)
        if (enemyLabelsForTrace.includes('绝处逢生') && g.faction === Faction.COOL && g.alive
            && prevHand !== undefined && prevHand > 0 && g.hand.length === 0 && activeIdx !== idx) {
            g.hand.push(...drawCards(state, 1))
            addLog(state, `【绝处逢生·敌】【${nameOf(g)}】回合外失去最后一张手牌，摸 1 张牌`)
        }
        if (enemyLabelsForTrace.includes('及时雨') && g.faction === Faction.COOL && g.alive
            && prevHand !== undefined && prevHand > 0 && g.hand.length === 0 && activeIdx !== idx) {
            g.hand.push(...drawCards(state, 2))
            addLog(state, `【及时雨·敌】【${nameOf(g)}】回合外失去最后一张手牌，摸 2 张牌`)
        }
        if (ctx.lastHandLostDraw > 0 && g.faction === Faction.WARM && g.alive
            && prevHand !== undefined && prevHand > 0 && g.hand.length === 0 && activeIdx !== idx) {
            g.hand.push(...drawCards(state, ctx.lastHandLostDraw))
            addLog(state, `【绝处逢生】【${nameOf(g)}】回合外失去最后一张手牌，摸 ${ctx.lastHandLostDraw} 张牌`)
        }
        if (ctx.timelyRainDraw > 0 && g.faction === Faction.WARM && g.alive
            && prevHand !== undefined && prevHand > 0 && g.hand.length === 0 && activeIdx !== idx) {
            g.hand.push(...drawCards(state, ctx.timelyRainDraw))
            addLog(state, `【及时雨】【${nameOf(g)}】回合外失去最后一张手牌，摸 ${ctx.timelyRainDraw} 张牌`)
        }
        ctx.handSnap.set(idx, g.hand.length)

        const prevHp = ctx.hpSnap.get(idx)
        if (g.faction === Faction.COOL && g.alive && prevHp !== undefined && g.hp > prevHp) {
            const labels = ctx.enemyMods.labels ?? []
            if (labels.includes('养精蓄锐')) {
                g.hand.push(...drawCards(state, 1))
                addLog(state, `【养精蓄锐·敌】【${nameOf(g)}】回复体力，摸 1 张牌`)
            }
            if (labels.includes('以血还血')) {
                const foes = state.generals.filter(x => x.faction === Faction.WARM && x.alive)
                const victim = foes[randomInt(Math.max(1, foes.length))]
                if (victim) {
                    addLog(state, `【以血还血·敌】【${nameOf(g)}】回复体力，【${nameOf(victim)}】受到 1 点伤害`)
                    dealDamage(state, null, victim, 1)
                }
            }
        }
        if (g.faction === Faction.WARM && g.alive && prevHp !== undefined && g.hp > prevHp) {
            const healed = g.hp - prevHp
            if (ctx.healDraw > 0) {
                g.hand.push(...drawCards(state, ctx.healDraw))
                addLog(state, `【养精蓄锐】【${nameOf(g)}】回复 ${healed} 点体力，摸 ${ctx.healDraw} 张牌`)
            }
            if (ctx.healBlast > 0) {
                const foes = state.generals.filter(x => x.faction === Faction.COOL && x.alive)
                const victim = foes[randomInt(Math.max(1, foes.length))]
                if (victim) {
                    addLog(state, `【以血还血】【${nameOf(g)}】回复体力，【${nameOf(victim)}】受到 ${ctx.healBlast} 点伤害`)
                    dealDamage(state, null, victim, ctx.healBlast)
                }
            }
        }
        ctx.hpSnap.set(idx, g.hp)
    })
}

/** 雷云：判定阶段开始前公开牌堆顶（每个回合一次） */
export function settleJudgeReveal(state: GameState, ctx: RogueContext): void {
    if (!ctx.judgeReveal || state.turnPhase !== TurnPhase.JUDGE) return
    const serial = state.turnSerial ?? 0
    if (ctx.judgeRevealSeen.has(serial)) return
    ctx.judgeRevealSeen.add(serial)
    const top = state.deck[0]
    if (!top) return
    addLog(state, `【雷云】牌堆顶公开：${cardFullName(top)}`)
}

/** 雷鸣：所有角色于判定阶段各进行一次闪电判定（♠2–9 受 3 点雷电伤害） */
export function settleThunderJudge(state: GameState, ctx: RogueContext): void {
    if (!ctx.thunderJudge || state.turnPhase !== TurnPhase.JUDGE) return
    const active = state.generals[state.activeGeneralIndex]
    if (!active || !active.alive) return
    const serial = state.turnSerial ?? 0
    if (ctx.thunderSeen.has(serial)) return
    ctx.thunderSeen.add(serial)
    // 走完整技能判定链：鬼才 / 鬼道 / 缓释可改判，红颜按转换后花色结算，天妒可收判定牌
    performSkillJudge(state, active, 'thunder', '闪电', {})
}

export function settleStep(state: GameState, ctx: RogueContext): void {
    if (ctx.outcome) return
    const idx = state.activeGeneralIndex
    if (idx !== ctx.lastActorIndex) {
        settleRestraint(state, ctx)
        settleIdleEnemy(state, ctx, ctx.lastActorIndex)
        ctx.lastActorIndex = idx
    }
    const cur = state.generals[idx]
    if (cur && cur.faction === Faction.WARM && !ctx.specialIndices.has(idx)) {
        ctx.allySlashUsed.set(idx, state.attackUsedThisTurn > 0)
    }
    applyTurnStartRules(state, ctx)
    settleJudgeReveal(state, ctx)
    settleThunderJudge(state, ctx)
    settleJudgeDraw(state, ctx)
    const faction = state.activePlayerFaction

    if (faction !== ctx.lastFaction) {
        // 敌方行动轮结束：结算牵制（连续 N 个敌方行动轮未造成伤害 或 判定区 2 张延时锦囊）
        if (ctx.lastFaction === Faction.COOL && ctx.victory.kind === 'tieUp') {
            const bossIndex = state.generals.findIndex(g => g.faction === Faction.COOL)
            if (delayedTricksOn(state, bossIndex) >= 2) {
                finish(state, ctx, 'win', '牵制条件达成：敌方判定区 2 张延时锦囊')
                return
            }
            if (ctx.enemyDamaged) {
                ctx.tieStreak = 0
            } else {
                ctx.tieStreak++
                addLog(state, `【牵制】连续 ${ctx.tieStreak} 个敌方行动轮未对我方造成伤害`)
            }
            if (ctx.tieStreak >= (ctx.victory.streak ?? 2)) {
                finish(state, ctx, 'win', '牵制条件达成：连续 2 个敌方行动轮未造成伤害')
                return
            }
            ctx.enemyDamaged = false
        }
        ctx.lastFaction = faction
    }

    // 己方轮次：我方参战角色各行动一次算一轮；插入行动不计入
    countOwnRound(state, ctx)
    if (ctx.outcome) return

    // 休整回场与己方轮次同步；胜负条件里也用到最新的回场结果
    reviveResting(state, ctx)

    // 首领阶段转换（虎牢关）：体力降到阈值立即暴怒，回血、重置插入行动、伤害加成
    if (ctx.phaseShift && !ctx.phaseDone) {
        const boss = state.generals.find(x => x.faction === Faction.COOL && x.alive)
        if (boss && boss.hp <= ctx.phaseShift.hpAt) {
            ctx.phaseDone = true
            ctx.phaseDamage = ctx.phaseShift.damageBonus
            boss.hp = Math.min(boss.maxHp, ctx.phaseShift.healTo)
            if (ctx.phaseShift.resetOrder) {
                for (const rule of state.specialActions ?? []) {
                    rule.counter = 0
                    rule.used = 0
                }
            }
            // 转换会打断正在累计的牵制条件，逼玩家在第二阶段重新组织
            ctx.tieStreak = 0
            ctx.enemyDamaged = false
            const healed = boss.hp >= boss.maxHp ? `回复至 ${boss.hp}（上限）` : `回复至 ${boss.hp}`
            const tieHint = ctx.victory.kind === 'tieUp'
                ? `；牵制进度清零，需重新连续 ${ctx.victory.streak ?? 2} 个【${nameOf(boss)}】行动轮不造成伤害`
                : ''
            addLog(state, `【阶段转换】【${nameOf(boss)}】暴怒：体力首次降到 ${ctx.phaseShift.hpAt} 或以下触发，${healed}，此后造成的伤害 +${ctx.phaseShift.damageBonus}${tieHint}`)
        }
    }

    const loseAt = ctx.victory.loseOnBroken
    if (ctx.victory.kind === 'decapitate' && ctx.decapTargetIndex !== undefined) {
        const target = state.generals[ctx.decapTargetIndex]
        if (target && !target.alive) {
            finish(state, ctx, 'win', ctx.victory.decapitate === 'leader'
                ? `斩首：${nameOf(target)} 阵亡`
                : `斩将：${nameOf(target)} 阵亡`)
            return
        }
    }
    // 生擒：目标必须存活且体力被压到阈值以内，同时失去行动能力；打死目标判负
    if (ctx.victory.kind === 'capture' && ctx.captureTargetIndex !== undefined) {
        const target = state.generals[ctx.captureTargetIndex]
        if (!target) {
            finish(state, ctx, 'lose', '生擒目标不在场上')
            return
        }
        if (!target.alive) {
            finish(state, ctx, 'lose', `生擒目标【${nameOf(target)}】阵亡`)
            return
        }
        if (target.hp >= 1 && target.hp <= (ctx.victory.capture?.hpAt ?? 1)
            && isTiedDown(state, ctx.captureTargetIndex)) {
            finish(state, ctx, 'win', `生擒：${nameOf(target)} 剩 ${target.hp} 点体力，已失去行动能力`)
            return
        }
    }
    if (ctx.broken >= (loseAt ?? Number.POSITIVE_INFINITY)) {
        finish(state, ctx, 'lose', `我方被击破 ${ctx.broken} 次`)
        return
    }

    // 场上无存活角色即判负（含三人同时处于休整中）；主帅阵亡不单独判负
    if (!state.generals.some(g => g.faction === Faction.WARM && g.alive)) {
        finish(state, ctx, 'lose', allWarmDeadReason(state))
        return
    }

    settleKillHeal(state, ctx)
    settleTraces(state, ctx)
    settleArmorLimit(state, ctx)

    // 敌方全灭：尚有待命波次时交给外层补位，否则直接判胜
    if (ctx.pendingWaves.length === 0
        && !state.generals.some(g => g.faction === Faction.COOL && g.alive)) {
        finish(state, ctx, 'win', '敌方全灭')
    }
}

/** 战法「以战养战」「反客为主」：敌方减员时的结算 */
export function settleKillHeal(state: GameState, ctx: RogueContext): void {
    const alive = state.generals.filter(g => g.faction === Faction.COOL && g.alive).length
    const killed = Math.max(0, ctx.enemyAlive - alive)
    ctx.enemyAlive = alive
    if (killed <= 0) return
    // 反客为主：敌方减员时我方全体摸牌
    if (ctx.onEnemyDeathDraw > 0) {
        for (const g of state.generals) {
            if (g.faction !== Faction.WARM || !g.alive) continue
            g.hand.push(...drawCards(state, ctx.onEnemyDeathDraw))
        }
        addLog(state, `【反客为主】敌方减员 ${killed} 人，我方全体各摸 ${ctx.onEnemyDeathDraw} 张牌`)
    }
    // 石亭「断其归路」：敌方减员后我方全体摸牌
    if (ctx.killDraw > 0) {
        for (const g of state.generals) {
            if (g.faction !== Faction.WARM || !g.alive) continue
            g.hand.push(...drawCards(state, ctx.killDraw))
        }
        addLog(state, `【断其归路】敌方减员 ${killed} 人，我方全体各摸 ${ctx.killDraw} 张牌`)
    }
    // 洮西「乘胜追击」：击破敌将后，我方本回合【杀】不计次数
    if (ctx.killRampage) {
        state.generals.forEach((g, i) => {
            if (g.faction !== Faction.WARM || !g.alive) return
            g.extraSlashCount = Math.max(g.extraSlashCount ?? 0, 99)
            ctx.rampageMarks.set(i, state.turnSerial ?? 0)
        })
        addLog(state, '【乘胜追击】击破敌将，我方本回合【杀】不计次数')
    }
    const enemyLabels = ctx.enemyMods.labels ?? []
    if (enemyLabels.includes('以战养战')) {
        const wounded = state.generals
            .filter(g => g.faction === Faction.COOL && g.alive && g.hp < g.maxHp)
            .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0]
        if (wounded) {
            const heal = Math.min(killed, wounded.maxHp - wounded.hp)
            wounded.hp += heal
            addLog(state, `【以战养战·敌】【${nameOf(wounded)}】回复 ${heal} 点体力`)
        }
    }
    if (enemyLabels.includes('哀兵必胜')) {
        for (const ally of state.generals) {
            if (ally.faction !== Faction.COOL || !ally.alive) continue
            ally.hand.push(...drawCards(state, 2))
        }
        addLog(state, `【哀兵必胜·敌】敌方有人倒下，其余角色各摸 2 张牌`)
    }
    if (enemyLabels.includes('李代桃僵')) {
        const weakest = state.generals
            .filter(g => g.faction === Faction.COOL && g.alive && g.hp < g.maxHp)
            .sort((a, b) => a.hp - b.hp)[0]
        if (weakest) {
            weakest.hp += 1
            addLog(state, `【李代桃僵·敌】【${nameOf(weakest)}】回复 1 点体力`)
        }
    }
    if (enemyLabels.includes('空营')) {
        for (const g of state.generals) {
            if (g.faction !== Faction.WARM || !g.alive) continue
            dealDamage(state, null, g, 1)
        }
        addLog(state, `【空营·敌】敌方有人倒下，我方全体受到 1 点伤害`)
    }
    if (ctx.onKillHeal <= 0) return
    const wounded = state.generals
        .filter(g => g.faction === Faction.WARM && g.alive && g.hp < g.maxHp)
        .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0]
    if (!wounded) return
    const heal = Math.min(ctx.onKillHeal * killed, wounded.maxHp - wounded.hp)
    wounded.hp += heal
    addLog(state, `【以战养战】【${getGeneralById(wounded.generalId)?.name ?? wounded.generalId}】回复 ${heal} 点体力`)
}

/** 波次战役（过五关斩六将）：场上敌人清空后，待命守将依次补位 */
export function spawnNextWave(state: GameState, ctx: RogueContext): boolean {
    if (ctx.pendingWaves.length === 0) return false
    if (state.generals.some(g => g.faction === Faction.COOL && g.alive)) return false
    const waveId = ctx.pendingWaves.shift()
    if (!waveId) return false
    const def = getGeneralById(waveId)
    if (!def) return spawnNextWave(state, ctx)
    const enemy = createGeneralInstance(def, AI_PLAYER_ID, Faction.COOL, SeatRole.FLANK_A)
    applyLordSkillModeRule(enemy, GameMode.CLASSIC)
    enemy.hand = drawCards(state, ctx.waveHand)
    state.generals.push(enemy)
    ctx.enemyAlive = 1
    addLog(state, `【援军】守将【${def.name}】登场（剩余 ${ctx.pendingWaves.length} 波）`)
    return true
}

export function recordDeaths(state: GameState, ctx: RogueContext): void {
    // 夷陵「连营」：每名我方角色每场首次阵亡改为保留 1 点体力
    if (ctx.lastStandSave) {
        state.generals.forEach((g, idx) => {
            if (g.faction !== Faction.WARM || g.alive) return
            if (ctx.lastStandSaved.has(idx)) return
            ctx.lastStandSaved.add(idx)
            g.alive = true
            g.hp = 1
            addLog(state, `【连营】【${nameOf(g)}】营垒未破，以 1 点体力留在场上`)
        })
    }
    state.generals.forEach((g, idx) => {
        if (g.faction !== Faction.WARM || g.alive) return
        if (ctx.restAt.has(idx)) return
        if (ctx.deadSeen?.has(idx)) return
        ctx.deadSeen = ctx.deadSeen ?? new Set<number>()
        ctx.deadSeen.add(idx)
        ctx.broken++
        // 哀兵必胜：我方有人阵亡，其余角色摸牌
        if (ctx.onAllyDownDraw > 0) {
            for (const ally of state.generals) {
                if (ally.faction !== Faction.WARM || !ally.alive) continue
                ally.hand.push(...drawCards(state, ctx.onAllyDownDraw))
            }
            addLog(state, `【哀兵必胜】我方有人倒下，其余角色各摸 ${ctx.onAllyDownDraw} 张牌`)
        }
        const name = getGeneralById(g.generalId)?.name ?? g.generalId
        // 敌方战法「反客为主」：我方减员时敌方全体摸牌
        if ((ctx.enemyMods.allyDownDraw ?? 0) > 0) {
            for (const foe of state.generals) {
                if (foe.faction !== Faction.COOL || !foe.alive) continue
                foe.hand.push(...drawCards(state, ctx.enemyMods.allyDownDraw as number))
            }
            addLog(state, `【敌方战法·反客为主】【${name}】倒下，敌方全体各摸 ${ctx.enemyMods.allyDownDraw} 张牌`)
        }
        // 李代桃僵：减员时体力最低的另一名我方角色回复体力
        if (ctx.lastGaspHeal > 0) {
            const weakest = state.generals
                .filter(x => x !== g && x.faction === Faction.WARM && x.alive && x.hp < x.maxHp)
                .sort((a, b) => a.hp - b.hp)[0]
            if (weakest) {
                const heal = Math.min(ctx.lastGaspHeal, weakest.maxHp - weakest.hp)
                weakest.hp += heal
                addLog(state, `【李代桃僵】【${nameOf(weakest)}】替【${name}】承受，回复 ${heal} 点体力`)
            }
        }
        // 空营：我方减员时对敌方全体反伤
        if (ctx.deathBlast > 0) {
            for (const enemy of state.generals) {
                if (enemy.faction !== Faction.COOL || !enemy.alive) continue
                dealDamage(state, null, enemy, ctx.deathBlast)
            }
            addLog(state, `【空营】【${name}】倒下，敌方全体受到 ${ctx.deathBlast} 点伤害`)
        }
        if (!ctx.restEnabled) {
            addLog(state, `【击破】我方【${name}】阵亡（本战役无休整，不再回到战斗）`)
            return
        }
        const restRounds = Math.max(1, REST_ROUNDS - ctx.restRoundsMinus)
        ctx.restAt.set(idx, ctx.ownRound + restRounds)
        addLog(state, `【击破】我方【${name}】阵亡，进入休整（第 ${ctx.ownRound + restRounds} 个己方轮次回场）`)
    })
}
