/**
 * 濒死救援与死亡结算：enterDyingState / 涅槃 / 死亡处理。
 *
 * 仍留在 damage.ts 的私有辅助由 initDying(deps) 注入，保持单向依赖。
 */
import { cardFullName } from '../card-utils'
import { recordKill } from '../combat-stats'
import { drawCards, ensureDeck } from '../deck'
import { addFx, addLog, checkGameOver, getActiveGeneral } from '../game-state'
import { getGeneralById, getGeneralName, getSkillDefById } from '../generals'
import { pendingCtx } from '../pending-context'
import { generalHasSkill, isSkillSuppressedByWansha } from '../skill-state'
import { clearEquipSlot, discardCardsOf, indexOfGeneral, maybeTianfengSijian, recoverHp, triggerXiaoji } from './base'
import { askJiushiDyingWine, markXieshuDisabled, maybeBaozu, maybeHuaiyuanDeathTransfer, triggerChenqing, triggerDamagePassiveSkills, triggerLingjuFenxin } from './damage-triggers'
import {
    resolveDyingWansha, resolveMingdingActivation, runDeathAfterDiscardHooks, runDeathAskHooks,
    runDeathBeforeDiscardHooks, runDeathKillerAfterAskHooks, runDeathKillerRewardHooks, runDeathRecordedHooks,
    runDeathSelfAskHooks, runDyingAskHooks, runDyingEntryHooks, runDyingQueueHooks,
    runDyingRescueAskHooks, runDyingRescueAskTailHooks, runDyingSoloRescueHooks,
    runDyingStartHooks, runDyingDeathInterceptHooks, runDyingTailHooks, runLostSkillCleanups, runQuanfengLossHooks,
} from './dying-hooks'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { Card, EquipSlot, Faction, GameMode, GamePhase, GameState, GeneralInstance, ResponseType, SeatRole, SkillType } from 'sgsoffline-shared'
import {
    clearBloodyNonHandCards,
    incrementBloodyDeath,
    prepareBloodyReplacement,
} from '../../modes/BloodyBattle/bloody-replace'

export interface DyingDeps {
    askChooseTarget: typeof import('./damage').askChooseTarget
    askSkill: typeof import('./damage').askSkill
    drawForGeneral: typeof import('./damage').drawForGeneral
    triggerNishou: typeof import('./damage').triggerNishou
    resumeDeferredDamageTail: typeof import('./damage').resumeDeferredDamageTail
}

let askChooseTarget: DyingDeps['askChooseTarget']
let askSkill: DyingDeps['askSkill']
let drawForGeneral: DyingDeps['drawForGeneral']
let triggerNishou: DyingDeps['triggerNishou']
let resumeDeferredDamageTail: DyingDeps['resumeDeferredDamageTail']

export function initDying(deps: DyingDeps): void {
    askChooseTarget = deps.askChooseTarget
    askSkill = deps.askSkill
    drawForGeneral = deps.drawForGeneral
    triggerNishou = deps.triggerNishou
    resumeDeferredDamageTail = deps.resumeDeferredDamageTail
}


export function enterDyingState(
    state: GameState,
    attacker: GeneralInstance | null,
    target: GeneralInstance,
    damageCardId?: string,
    damageAmount: number = 1,
    /** 因失去体力（非伤害）进入濒死时为 false：被救活后不触发受伤类技能 */
    fromDamage: boolean = true,
    /** 酒诗②（界曹植）：受到此伤害时是否背面朝上 */
    flippedAtDamage: boolean = !!target.flipped,
): void {
    // 命定（张裕）：限定技，可选——询问统一放在本函数末尾，与其他濒死询问一起入队
    // 龙烬（界赵云）：濒死时觉醒——体力回到 2 点并获得【龙胆】【冲阵】
    if (runDyingStartHooks(state, target)) return

    const tgtName = getGeneralName(target)

    // 陈情（SP蔡文姬）：一名角色进入濒死状态时
    triggerChenqing(state, target)

    // 涅槃（界庞统）：限定技，可选 —— 询问放在本函数末尾，与其他濒死询问一起入队，
    // 且最后入队以保证它是濒死结算的第一问（发动后本次濒死直接结束，其余询问作废）

    addLog(state, `【${tgtName}】进入濒死状态！`)
    const dyingSeat = state.generals.indexOf(target)
    if (dyingSeat >= 0) addFx(state, { kind: 'dying', actor: dyingSeat })
    // 定安（族荀彧）：本回合有角色进入过濒死状态则本回合不再发动
    state.dyingTurnSerial = state.turnSerial
    // 赍志(10) → 还阴(20)：各技能包登记在 dyingEntry；赍志回血后若已脱离濒死则整段中止
    // drawForGeneral 来自 damage.ts 的注入，通过 ctx 传给技能包
    if (runDyingEntryHooks({ state, dying: target, drawForGeneral, damageCardId })) return
    // 挟术（族钟会）：本回合有角色进入过濒死状态，本回合此技能失效
    markXieshuDisabled(state)

    // 建立询问顺序：按官方规则，从「当前回合角色」开始按逆时针（座位顺序）依次询问。
    // 座次表 0→1→… 为逆时针方向（与 seatOrderFrom 等一致），逆时针即下标递增。
    // 注意：濒死求桃不是从濒死角色本人开始——若濒死角色不是当前回合角色，必须先问当前回合角色。
    const aliveGenerals = state.generals.filter(g => g.alive || g === target)
    const activeGeneral = getActiveGeneral(state)
    const activePos = activeGeneral ? aliveGenerals.indexOf(activeGeneral) : -1
    const targetPos = aliveGenerals.indexOf(target)
    const startPos = activePos >= 0 ? activePos : (targetPos >= 0 ? targetPos : 0)

    // 完杀（贾诩）：解析出本回合封锁【桃】的角色。神司马懿·极略·完杀是另一套结算
    // （不封锁求桃，而是在有人用【桃】时由本人决定是否取消，见 respond-confirm.ts）
    const wanshaOwner = resolveDyingWansha(state, target, activeGeneral ?? null)

    const askOrder: number[] = [] // 存储 generals 数组中的下标
    for (let i = 0; i < aliveGenerals.length; i++) {
        const idx = (startPos + i) % aliveGenerals.length
        const g = aliveGenerals[idx]

        if (wanshaOwner && g !== target && g !== wanshaOwner) {
            continue
        }
        // 赍志（SP荀彧）：其他角色不能对其使用【桃】→ 濒死救援只问他本人
        if (g !== target && runDyingSoloRescueHooks(state, target)) {
            continue
        }

        askOrder.push(state.generals.indexOf(g))
    }

    if (askOrder.length === 0) {
        // 无人可询问，直接死亡；鹍浴（神庞统）在此时将体力调整至1并移出一张火属性伤害牌
        if (!runDyingDeathInterceptHooks(state, target)) handleDeath(state, attacker, target)
        return
    }

    // 设置第一个被询问者的 PendingResponse
    const firstAskerIdx = askOrder[0]
    const remainingAskers = askOrder.slice(1)

    state.pendingResponseQueue.unshift({
        type: ResponseType.PEACH_SAVE_ASK,
        targetGeneralIndex: firstAskerIdx,
        context: {
            dyingGeneralIndex: state.generals.indexOf(target),
            attackerGeneralIndex: attacker ? state.generals.indexOf(attacker) : -1,
            remainingAskers,
            // 完杀拥有者（含神司马懿·极略·完杀）：界版完杀还要据此压制其他人的非锁定技
            wanshaOwnerIndex: wanshaOwner ? state.generals.indexOf(wanshaOwner) : -1,
            neededHp: 1 - target.hp, // 需要恢复的体力数
            damageCardId, // 传递伤害卡牌 ID 用于被救后触发被动技能
            damageAmount, // 传递伤害量用于遗计等技能
            // 失去体力导致的濒死不是“受伤”，被救活后不触发遗计/刚烈等受伤类技能
            dyingFromDamage: fromDamage,
            damageFlippedAt: flippedAtDamage,
        },
    })

    // 濒死的是被询问者本人时，除了【桃】还能用【酒】自救
    addLog(state, firstAskerIdx === state.generals.indexOf(target)
        ? `请【${getGeneralName(target)}】选择是否使用【桃】/【酒】自救`
        : `请【${getGeneralName(state.generals[firstAskerIdx])}】选择是否使用【桃】救援【${tgtName}】`)

    // 酒诗①（界曹植）：濒死需要【酒】时，若正面朝上可翻面视为使用【酒】
    askJiushiDyingWine(state, target)

    // 奋剑②（夏侯荣）：其他角色濒死时，可令自己本回合受到的伤害+1，视为使用一张【桃】
    runDyingAskHooks(state, target, askOrder)

    // 死谏（势田丰）：进入濒死状态时
    maybeTianfengSijian(state, target)

    // 仁心（界曹冲）：其他角色进入濒死状态时翻面弃装备、令其回复至1点 → 各技能包登记在 dyingRescueAsk
    runDyingRescueAskHooks(state, target)

    // 保族（族钟会 / 族钟毓 / 族钟繇）：一名同族角色进入濒死状态时，可令其横置并回复1点体力
    maybeBaozu(state, target)

    // 补益（界吴国太）：一名角色进入濒死状态时，可展示其一张手牌 → 挂在 dyingRescueAskTail（保族之后）
    runDyingRescueAskTailHooks(state, target)

    // 濒死入队询问（涅槃 / 顽抗 / 劝封 / 命定）：各技能包登记，order 与原书写顺序一致
    runDyingQueueHooks(state, target)

    // 遗计②（谋郭嘉）：每轮首次进入濒死状态时摸两张并可交给一名其他角色。
    // 放在最后入队：本身 unshift 到队首，先摸牌分牌，再是涅槃/求桃。
    runDyingTailHooks(state, target)
}

/** 劝封②（羊徽瑜）：濒死时的自救结算 */
export function resolveYanghuiyuQuanfengDying(state: GameState, general: GeneralInstance): void {
    const idx = indexOfGeneral(state, general)
    if (general.usedLimitedSkills.includes('yanghuiyu_quanfeng')) return
    general.usedLimitedSkills.push('yanghuiyu_quanfeng')
    general.maxHp += 2
    const healed = recoverHp(state, general, 4)
    addLog(state, `【${getGeneralName(general)}】【劝封】体力上限+2并回复${healed}点体力（${general.hp}/${general.maxHp}）`)
    // 还没回到 0 以上就仍处于濒死：保留其他人的救援询问
    if (general.hp <= 0) return
    const dyingAsk = state.pendingResponseQueue.find(p => p.type === ResponseType.PEACH_SAVE_ASK
        && pendingCtx(p).dyingGeneralIndex === idx)
    clearDyingRescuePrompts(state, idx)
    if (!dyingAsk) return
    const ctx = pendingCtx(dyingAsk)
    const attacker = ((ctx.attackerGeneralIndex as number) ?? -1) >= 0
        ? state.generals[ctx.attackerGeneralIndex as number]
        : null
    if (ctx.dyingFromDamage !== false) {
        triggerDamagePassiveSkills(state, attacker, general,
            ctx.damageCardId as string | undefined, (ctx.damageAmount as number) ?? 1, !!ctx.damageFlippedAt)
    }
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'yanghuiyu_quanfeng', ((state, general, _pending, data) => {
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') === 'decline') {
        addLog(state, `【${getGeneralName(general)}】放弃发动【劝封】`)
        return
    }
    resolveYanghuiyuQuanfengDying(state, general)
}) as ResponseHandler)

/** 托孤（曹爽）：死亡结算中的询问；确认后获得所选技能 */
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'caoshuang_tuogu', ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = pendingCtx(pending)
    const action = String(data.action ?? '')
    if (action === 'decline') {
        addLog(state, `【${getGeneralName(general)}】放弃发动【托孤】`)
        return
    }
    const victim = state.generals[(ctx.caoshuang_tuogu_victimIndex as number | undefined) ?? -1]
    if (!victim) return
    const def = getGeneralById(victim.generalId)
    const options = (def?.skills ?? [])
        .filter(s => s.type !== SkillType.LIMITED && s.type !== SkillType.AWAKENED)
    const chosen = options.find(s => s.id === action)
    if (!chosen) return
    if (general.tuoguSkillId) {
        general.acquiredSkills = (general.acquiredSkills ?? []).filter(id => id !== general.tuoguSkillId)
    }
    general.acquiredSkills = [...new Set([...(general.acquiredSkills ?? []), chosen.id])]
    general.tuoguSkillId = chosen.id
    addLog(state, `【${getGeneralName(general)}】【托孤】获得【${chosen.name}】（【${getGeneralName(victim)}】的技能）`)
}) as ResponseHandler)

/** 劝封①（羊徽瑜）：其他角色死亡后的询问，确认后按原结算执行 */
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'yanghuiyu_quanfeng_death', ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') === 'decline') {
        addLog(state, `【${getGeneralName(general)}】放弃发动【劝封】`)
        return
    }
    const victim = state.generals[(pendingCtx(pending).yanghuiyu_quanfeng_death_victimIndex as number | undefined) ?? -1]
    if (!victim) return
    resolveYanghuiyuQuanfengDeath(state, general, victim)
}) as ResponseHandler)

export function resolveYanghuiyuQuanfengDeath(state: GameState, yh: GeneralInstance, target: GeneralInstance): void {
    const tgtName = getGeneralName(target)
    yh.usedLimitedSkills.push('yanghuiyu_quanfeng')
    // 弘仪（羊徽瑜）：劝封①结算前先失去自身技能并清理标记 —— 各技能包登记在 quanfengLoss
    runQuanfengLossHooks(state, yh)
    const yhDef = getGeneralById(target.generalId)
    const lostOnCard = target.lostSkills ?? []
    const gained = (yhDef?.skills ?? [])
        .map(s => s.id)
        // 这里是「按动态 id 查拥有性」，不是「核心认识某个武将」：
        // 用 generalHasSkill 而不是 hasSkill，让核心文件的武将单点判定计数只统计字面量 id 的用法
        .filter(id => !lostOnCard.includes(id) && !generalHasSkill(yh, id))
    if (gained.length > 0) yh.acquiredSkills = [...new Set([...(yh.acquiredSkills ?? []), ...gained])]
    yh.maxHp += 1
    recoverHp(state, yh, 1)
    const gainedNames = gained.map(id => getSkillDefById(id)?.name ?? id).join('】【')
    addLog(state, `【${getGeneralName(yh)}】【劝封】失去【弘仪】，获得【${tgtName}】的技能`
        + (gainedNames ? `【${gainedNames}】` : '（无）') + '，体力上限+1并回复1点体力')
}

export function resolvePangtongNiepan(state: GameState, general: GeneralInstance): void {
    const name = getGeneralName(general)
    const idx = indexOfGeneral(state, general)
    const removed: Card[] = [...general.hand]
    const lostEquips: Card[] = []
    general.hand = []
    for (const slot of Object.values(EquipSlot)) {
        const eq = general.equip[slot]
        if (!eq) continue
        removed.push(eq)
        lostEquips.push(eq)
        clearEquipSlot(state, general, slot)
        triggerXiaoji(state, general)
    }
    removed.push(...general.judgeZone.splice(0))
    state.discard.push(...removed)
    for (const eq of lostEquips) triggerNishou(state, general, eq)
    general.usedLimitedSkills.push('pangtong_jie_niepan')
    const wasFlipped = general.flipped
    const wasChained = general.chained
    general.flipped = false
    general.chained = false
    if (wasFlipped) addFx(state, { kind: 'status', actor: state.generals.indexOf(general), statusChange: 'unflip' })
    if (wasChained) addFx(state, { kind: 'status', actor: state.generals.indexOf(general), statusChange: 'unchain' })
    general.hp = Math.min(3, general.maxHp)
    general.acquiredSkills = [...new Set([...(general.acquiredSkills ?? []), 'pangtong_jie_fuhuo'])]
    const npDrawn = drawCards(state, 3)
    general.hand.push(...npDrawn)
    addLog(state, `【${name}】发动【涅槃】，弃置${removed.length}张牌，回复至3点体力、摸${npDrawn.length}张牌并获得【覆火】`)

    const dyingAsk = state.pendingResponseQueue.find(p => p.type === ResponseType.PEACH_SAVE_ASK
        && pendingCtx(p).dyingGeneralIndex === idx)
    clearDyingRescuePrompts(state, idx)
    if (!dyingAsk) return
    const ctx = pendingCtx(dyingAsk)
    const attacker = ((ctx.attackerGeneralIndex as number) ?? -1) >= 0
        ? state.generals[ctx.attackerGeneralIndex as number]
        : null
    if (ctx.dyingFromDamage !== false) {
        triggerDamagePassiveSkills(state, attacker, general,
            ctx.damageCardId as string | undefined, (ctx.damageAmount as number) ?? 1, !!ctx.damageFlippedAt)
    }
}

/**
 * 命定（张裕）：询问后由玩家决定是否接管濒死。
 * 接手时先取出现有的求桃询问（读伤害来源等信息），再作废其余救援询问。
 */
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhangyu_mingding', ((state, general, _pending, data) => {
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') === 'decline') {
        addLog(state, `【${getGeneralName(general)}】放弃发动【命定】`)
        return
    }
    const idx = indexOfGeneral(state, general)
    const dyingAsk = state.pendingResponseQueue.find(p => p.type === ResponseType.PEACH_SAVE_ASK
        && pendingCtx(p).dyingGeneralIndex === idx)
    const ctx = dyingAsk ? pendingCtx(dyingAsk) : undefined
    if (!resolveMingdingActivation(state, general)) return
    clearDyingRescuePrompts(state, idx)
    if (!ctx || ctx.dyingFromDamage === false) return
    const attacker = ((ctx.attackerGeneralIndex as number) ?? -1) >= 0
        ? state.generals[ctx.attackerGeneralIndex as number]
        : null
    triggerDamagePassiveSkills(state, attacker, general,
        ctx.damageCardId as string | undefined, (ctx.damageAmount as number) ?? 1, !!ctx.damageFlippedAt)
}) as ResponseHandler)

export function clearDyingRescuePrompts(state: GameState, dyingIdx: number): void {    state.pendingResponseQueue = state.pendingResponseQueue.filter((p) => {
        const ctx = pendingCtx(p)
        if (p.type === ResponseType.PEACH_SAVE_ASK) return ctx.dyingGeneralIndex !== dyingIdx
        if (p.type !== ResponseType.SKILL_ACTIVATE_CONFIRM) return true
        if (ctx.caochong_renxin_targetIndex === dyingIdx) return false
        if (ctx.caochong_shu_renxin_targetIndex === dyingIdx) return false
        if (ctx.wuguotai_jie_buyi_dyingIndex === dyingIdx) return false
        if (ctx.baozuTargetIndex === dyingIdx) return false
        if (ctx.caiwenji_sp_chenqing_dyingIndex === dyingIdx) return false
        if (ctx.xiahourong_fenjian_dyingIndex === dyingIdx) return false
        if (ctx.skillId === 'caozhi_jie_jiushi_wine' && p.targetGeneralIndex === dyingIdx) return false
        return true
    })
}

export function duanchangSkillOptions(victim: GeneralInstance): Array<{ action: string; label: string }> {
    const lost = victim.lostSkills ?? []
    return (getGeneralById(victim.generalId)?.skills ?? [])
        .filter(s => s.type !== SkillType.LOCKED && s.type !== SkillType.LIMITED
            && s.type !== SkillType.AWAKENED && !lost.includes(s.id))
        .map(s => ({ action: s.id, label: `失去【${s.name}】` }))
}

export function handleDeath(
    state: GameState,
    attacker: GeneralInstance | null,
    target: GeneralInstance
): void {
    try {
        handleDeathInner(state, attacker, target)
    } finally {
        if (state.mode === GameMode.BLOODY_BATTLE) {
            // 血战到底：阵亡者的伤害尾不延续到替补新武将（按座位下标清理）
            const deadSeat = state.generals.indexOf(target)
            if (deadSeat >= 0 && state.pendingDamageTails?.length) {
                state.pendingDamageTails = state.pendingDamageTails.filter((t) => t.targetIndex !== deadSeat)
            }
        } else {
            // 阵亡结算完成（或游戏已结束）后，再续接因濒死暂停的伤害后时点
            resumeDeferredDamageTail?.(state, target)
        }
    }
}

function handleDeathInner(
    state: GameState,
    attacker: GeneralInstance | null,
    target: GeneralInstance
): void {
    target.alive = false
    target.hp = 0
    // 阵亡时装备区与判定区一并消失：废除栏不应再计入止啼，也不该再显示
    target.abolishedSlots = []
    // 阵亡者不能再作答：把队列里「等他回答」的询问全部撤掉。
    // 关键场景：放逐（界曹丕 / 潜龙授予）是「受到伤害后」触发，在伤害结算的 afterHp 就入队，
    // 而濒死判定排在它之后——曹髦被这一下打死时，人已经阵亡，询问还挂在队首等人点「发动」。
    // 这里只清「等他作答」的（targetGeneralIndex 指向他），死亡流程自己的询问由后面的钩子重新入队。
    const deadIdx = state.generals.indexOf(target)
    if (deadIdx >= 0) {
        state.pendingResponseQueue = state.pendingResponseQueue.filter(p => p.targetGeneralIndex !== deadIdx)
        // 夺锐的选栏询问挂在神张辽身上，但对象已经死了：这条询问也一并撤掉
        state.pendingResponseQueue = state.pendingResponseQueue.filter(p => {
            const ctx = pendingCtx(p)
            return ctx.skillId !== 'zhangliao_shen_duorui' || ctx.zhangliao_shen_duorui_targetIndex !== deadIdx
        })
    }
    const wasFourLord = state.mode === GameMode.FOUR_VS_FOUR && target.seatRole === SeatRole.FOUR_LORD
    // 4v4 造王：己方忠臣在主公阵亡时立即继位（先于胜负判定与其他阵亡结算）
    if (wasFourLord) {
        const successor = state.generals.find((g) => g.alive && g.faction === target.faction
            && g.seatRole !== SeatRole.FOUR_LORD
            && g.zaowangSuccessorFaction === target.faction)
        if (successor) {
            target.seatRole = SeatRole.FLANK_A
            successor.seatRole = SeatRole.FOUR_LORD
            addLog(state, `【造王】${getGeneralName(target)}阵亡，${getGeneralName(successor)}与其交换身份牌，成为${target.faction === Faction.WARM ? '暖' : '冷'}方主公`)
        }
    }
    const killer = attacker && attacker !== target ? attacker : null
    recordKill(state, killer, target)
    // 连破（神司马懿）：记录本回合杀死过角色，回合结束时据此获得额外回合
    // 必须在任何阵亡询问之前记账，故挂在 deathRecorded
    runDeathRecordedHooks(state, target, killer)
    // 击杀/阵亡动效：界面据此播放连斩与阵亡特效
    addFx(state, {
        kind: 'death',
        actor: killer ? state.generals.indexOf(killer) : undefined,
        targets: [state.generals.indexOf(target)],
    })
    const tgtName = getGeneralName(target)
    addLog(state, `【${tgtName}】阵亡！`)

    // 血战到底：无击杀奖惩；累计阵亡 6 立即判负；1–5 次冻结手牌进入替补
    if (state.mode === GameMode.BLOODY_BATTLE) {
        handleBloodyBattleDeath(state, attacker, target)
        return
    }

    // 主公/主帅/地主阵亡：插入胜负判定，游戏立刻结束，不再进行遗言、技能与奖惩结算
    const lordOrCommanderDied = state.mode === GameMode.DOUDIZHU
        ? target.faction === Faction.WARM
        : (state.mode === GameMode.FOUR_VS_FOUR
            ? wasFourLord && target.seatRole === SeatRole.FOUR_LORD
            : (state.mode === GameMode.HUANLE_SHUANG ? false : target.seatRole === SeatRole.COMMANDER))
    if (lordOrCommanderDied) {
        const over = checkGameOver(state)
        if (over.over) {
            state.phase = GamePhase.GAME_OVER
            state.winnerFaction = over.winnerFaction
            state.gameOverReason = over.reason
            state.gameOverSettled = false
            state.pendingResponseQueue = []
            state.negateWindow = undefined
            state.pendingDamageTails = []
            addLog(state, `游戏结束：${over.reason}`)
            return
        }
    }

    // 断肠(10) → 追忆(20)：阵亡者本人的结算，各技能包登记在 deathSelfAsk
    // askChooseTarget / askSkill / duanchangSkillOptions 由本文件注入，技能包不回读 dying.ts
    runDeathSelfAskHooks({
        state, dead: target, killer, askChooseTarget, askSkill, duanchangSkillOptions,
    })

    // 阵亡询问（送丧 10 / 托孤 20 / 劝封① 30）：各技能包登记，push 到队尾，order 复原原书写顺序
    runDeathAskHooks(state, target)

    // 绝烈（闪孙坚）：杀死角色后摸至体力上限——挂在 deathKillerAfterAsk，位置在阵亡询问之后
    runDeathKillerAfterAskHooks(state, target, killer)

    // 燃己（谋姜维）：杀死角色后解除体力回复限制
    if (attacker && attacker !== target && attacker.noRecoverUntilKill) {
        attacker.noRecoverUntilKill = false
        addLog(state, `【${getGeneralName(attacker)}】杀死角色，【燃己】的体力回复限制解除`)
    }

    // 戚乱（何太后）：记录本回合击杀数与死亡数
    if (attacker && attacker !== target) {
        const killerIdx = state.generals.indexOf(attacker)
        if (killerIdx >= 0) {
            const counts = state.turnKillCounts ?? []
            counts[killerIdx] = (counts[killerIdx] ?? 0) + 1
            state.turnKillCounts = counts
        }
    }
    state.turnDeathCount = (state.turnDeathCount ?? 0) + 1

    // 仇决（文鸯）：杀死其他角色后加体力上限并摸两张——挂在 deathKillerReward，
    // 位置在戚乱/死亡计数之后（与绝烈之间隔着燃己与计数两块内联）
    runDeathKillerRewardHooks(state, target, killer)
    // 焚心（灵雎）
    triggerLingjuFenxin(state, attacker, target)

    // 行殇（曹婴 / 界曹丕）：其他角色死亡时，弃牌前结算（牌还在阵亡者区域里）
    runDeathBeforeDiscardHooks(state, target)

    // 弃置所有牌
    state.discard.push(...target.hand)
    target.hand = []
    for (const slot of Object.values(EquipSlot)) {
        if (target.equip[slot]) {
            const lostEquip = clearEquipSlot(state, target, slot)
            if (lostEquip) state.discard.push(lostEquip)
        }
    }
    state.discard.push(...target.judgeZone)
    target.judgeZone = []

    // 怀远②（羊祜）：死亡时可把以怀远增加的加值交给一名其他角色
    maybeHuaiyuanDeathTransfer(state, target)
    // 燔心（SP诸葛亮）：被指定角色死亡后，可改指另一名其他角色
    runDeathAfterDiscardHooks(state, target)

    // 斗地主：农民阵亡时由存活农民二选一（摸2张 / 回复1点体力），地主击杀无奖励
    if (state.mode === GameMode.DOUDIZHU) {
        if (target.faction === Faction.COOL) {
            const survivor = state.generals.find(
                (g) => g.faction === Faction.COOL && g.alive && g !== target)
            if (survivor) {
                state.pendingResponseQueue.push({
                    type: ResponseType.LANDLORD_REWARD,
                    targetGeneralIndex: state.generals.indexOf(survivor),
                    context: {
                        options: ['draw', 'recover'],
                    },
                })
                addLog(state, `【${getGeneralName(survivor)}】获得阵亡奖励：摸两张牌或回复1点体力`)
            }
        }
        return
    }

    // 欢乐成双：同阵营角色阵亡时，存活的队友二选一（摸2张 / 回复1点体力）
    if (state.mode === GameMode.HUANLE_SHUANG) {
        const survivor = state.generals.find(
            (g) => g.faction === target.faction && g.alive && g !== target)
        if (survivor) {
            state.pendingResponseQueue.push({
                type: ResponseType.LANDLORD_REWARD,
                targetGeneralIndex: state.generals.indexOf(survivor),
                context: {
                    options: ['draw', 'recover'],
                },
            })
            addLog(state, `【${getGeneralName(survivor)}】因同阵营阵亡，可选择摸两张牌或回复1点体力`)
        }
        return
    }

    // 4v4：造王（SP董昭）身份效果与主公击杀忠臣的奖惩
    if (state.mode === GameMode.FOUR_VS_FOUR) {
        // 敌方忠臣：被造王者一方的主公或忠臣击杀时，该方立即获胜
        const zaowangRewardFaction = target.zaowangRewardFaction
        if (zaowangRewardFaction && attacker && attacker.alive
            && String(attacker.faction) === String(zaowangRewardFaction)) {
            state.fourZaowangWinFaction = zaowangRewardFaction as Faction
            addLog(state, `【造王】敌方忠臣${getGeneralName(target)}被${attacker.faction === Faction.WARM ? '暖' : '冷'}方${getGeneralName(attacker)}击杀，${attacker.faction === Faction.WARM ? '暖' : '冷'}方获胜`)
        }
        if (!wasFourLord && attacker && attacker.alive && attacker.seatRole === SeatRole.FOUR_LORD
            && target.seatRole !== SeatRole.FOUR_LORD) {
            if (target.faction === attacker.faction) {
                // 主公击杀本方忠臣：弃置自己的手牌与装备区全部牌（判定区不归角色所有）
                const lost = [...attacker.hand]
                attacker.hand = []
                for (const slot of Object.values(EquipSlot)) {
                    if (attacker.equip[slot]) {
                        const eq = clearEquipSlot(state, attacker, slot)
                        if (eq) lost.push(eq)
                    }
                }
                if (lost.length > 0) {
                    discardCardsOf(state, attacker, lost)
                    addLog(state, `【${getGeneralName(attacker)}】误杀本方忠臣，弃置自己的${lost.length}张牌（手牌与装备区）`)
                } else {
                    addLog(state, `【${getGeneralName(attacker)}】误杀本方忠臣，没有可弃置的牌（手牌与装备区）`)
                }
            } else {
                // 击杀敌方忠臣：摸 2+X，X = 包括刚阵亡者在内的敌方存活数 − 己方存活数（至少 0）
                const enemyAlive = state.generals.filter((g) => g.alive && g.faction === target.faction).length + 1
                const ownAlive = state.generals.filter((g) => g.alive && g.faction === attacker.faction).length
                const x = Math.max(0, enemyAlive - ownAlive)
                const reward = drawCards(state, 2 + x)
                attacker.hand.push(...reward)
                addLog(state, `【${getGeneralName(attacker)}】击杀敌方忠臣，摸${reward.length}张牌（2+${x}）`)
            }
        }
        return
    }

    // 击杀奖励（统率）：仅边锋阵亡时击杀者摸 2 张，无论敌我；主帅击杀不摸
    if (attacker && attacker.alive && target.seatRole !== SeatRole.COMMANDER) {
        const bonus = drawCards(state, 2)
        attacker.hand.push(...bonus)
        addLog(state, `【${getGeneralName(attacker)}】获得击杀奖励，摸 2 张牌`)
    }
}

/** 血战到底：任一方累计阵亡 6 立即判负（不再结算后续阵亡询问） */
function settleBloodyDefeat(state: GameState, loser: Faction): void {
    const winner = loser === Faction.WARM ? Faction.COOL : Faction.WARM
    const over = checkGameOver(state)
    state.phase = GamePhase.GAME_OVER
    state.winnerFaction = over.winnerFaction ?? winner
    state.gameOverReason = over.reason ?? `${loser === Faction.WARM ? '暖色' : '冷色'}方累计阵亡6名武将`
    state.gameOverSettled = false
    state.pendingResponseQueue = []
    state.negateWindow = undefined
    state.pendingDamageTails = []
    addLog(state, `游戏结束：${state.gameOverReason}`)
}

function handleBloodyBattleDeath(
    state: GameState,
    attacker: GeneralInstance | null,
    target: GeneralInstance,
): void {
    const bb = state.bloodyBattle
    if (!bb) return
    const deadIdx = state.generals.indexOf(target)
    const side = target.faction
    const sideName = side === Faction.WARM ? '暖色' : '冷色'
    const deaths = incrementBloodyDeath(state, side)
    addLog(state, `【${sideName}方】累计阵亡 ${deaths} / 6 名武将`)

    // 第 6 次阵亡：立即判负，不再进入阵亡询问与击杀后技能结算
    if (deaths >= 6) {
        state.discard.push(...target.hand)
        target.hand = []
        clearBloodyNonHandCards(state, target)
        settleBloodyDefeat(state, side)
        return
    }

    const killer = attacker && attacker !== target ? attacker : null

    // 阵亡者/击杀者的「阵亡时」「杀死角色后」技能仍正常触发；规则层面不设击杀奖惩
    runDeathSelfAskHooks({
        state, dead: target, killer, askChooseTarget, askSkill, duanchangSkillOptions,
    })
    runDeathAskHooks(state, target)
    runDeathKillerAfterAskHooks(state, target, killer)
    if (attacker && attacker !== target && attacker.noRecoverUntilKill) {
        attacker.noRecoverUntilKill = false
        addLog(state, `【${getGeneralName(attacker)}】杀死角色，【燃己】的体力回复限制解除`)
    }
    if (attacker && attacker !== target) {
        const killerIdx = state.generals.indexOf(attacker)
        if (killerIdx >= 0) {
            const counts = state.turnKillCounts ?? []
            counts[killerIdx] = (counts[killerIdx] ?? 0) + 1
            state.turnKillCounts = counts
        }
    }
    state.turnDeathCount = (state.turnDeathCount ?? 0) + 1
    runDeathKillerRewardHooks(state, target, killer)
    triggerLingjuFenxin(state, attacker, target)
    runDeathBeforeDiscardHooks(state, target)

    // 只弃置手牌以外的区域牌；手牌冻结给替补留牌选择（>5 张时由选手选至多 5 张）
    clearBloodyNonHandCards(state, target)
    maybeHuaiyuanDeathTransfer(state, target)
    runDeathAfterDiscardHooks(state, target)

    // 当前行动者死在自己的回合（含额外回合）内：替补完成后中止原回合
    if (deadIdx >= 0 && deadIdx === state.activeGeneralIndex) {
        bb.turnAbortedByDeath = true
    }

    if (!prepareBloodyReplacement(state, target)) {
        // 备选池提前耗尽（正常 9 选 4 上阵 + 5 备选，只会在第 6 死同时发生）：按判负处理
        bb.deaths[side] = 6
        addLog(state, `【${sideName}方】已无可用替补，累计阵亡视为 6 名`)
        state.discard.push(...target.hand)
        target.hand = []
        settleBloodyDefeat(state, side)
        return
    }

    state.pendingResponseQueue.push({
        type: ResponseType.BLOODY_REPLACE_GENERAL,
        targetGeneralIndex: deadIdx >= 0 ? deadIdx : 0,
        context: {
            skillName: '阵亡替补',
            description: `【${sideName}方】选择一名备选武将继续战斗`,
            bloodySide: side,
        },
    })
    addLog(state, `【${sideName}方】选择替补武将上场（保留至多 5 张手牌）`)
}
