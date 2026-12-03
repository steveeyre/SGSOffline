/**
 * 濒死救援与死亡结算：enterDyingState / 涅槃 / 死亡处理。
 *
 * 从 game-actions/damage.ts 拆出。
 * 仍留在 damage.ts 的私有辅助由 initDying(deps) 注入，保持单向依赖。
 */
import { cardFullName } from '../card-utils'
import { recordKill } from '../combat-stats'
import { drawCards, ensureDeck } from '../deck'
import { addFx, addLog, getActiveGeneral } from '../game-state'
import { getGeneralById, getGeneralName, getSkillDefById } from '../generals'
import { pendingCtx } from '../pending-context'
import { isSkillSuppressedByWansha } from '../skill-state'
import { clearEquipSlot, hasSkill, indexOfGeneral, maybeTianfengSijian, recoverHp, renjieMarksOf, spendRenjie, triggerXiaoji } from './base'
import { askJiushiDyingWine, markXieshuDisabled, maybeBaozu, maybeHuaiyuanDeathTransfer, triggerChenqing, triggerDamagePassiveSkills, triggerLingjuFenxin } from './damage-triggers'
import { maybeXingshangOnDeath } from './brawl4-skills'
import { maybeCaopiXingshangOnDeath } from './caomao-sp-skills'
import { askFenjianPeach } from './xiahourong-skills'
import { clearHongyiMarksOf } from './brawl7-skills'
import { maybeZhangyuMingding } from './brawl18-skills'
import { maybeZhaoyunJieLongjin } from './brawl19-skills'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { Card, CardCategory, EquipSlot, Faction, GameMode, GameState, GeneralInstance, ResponseType, SeatRole, SkillType } from 'sgsoffline-shared'

export interface DyingDeps {
    askChooseTarget: any
    askSkill: any
    drawForGeneral: any
    triggerNishou: any
}

let askChooseTarget: any
let askSkill: any
let drawForGeneral: any
let triggerNishou: any

export function initDying(deps: DyingDeps): void {
    askChooseTarget = deps.askChooseTarget
    askSkill = deps.askSkill
    drawForGeneral = deps.drawForGeneral
    triggerNishou = deps.triggerNishou
}

import { maybeGuojiaMouYijiDying } from './brawl26-skills'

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
    // 命定（张裕）：濒死时接管——体力回到 1 并开启一段伤害免疫，不再走常规濒死流程
    if (maybeZhangyuMingding(state, target)) return
    // 龙烬（界赵云）：濒死时觉醒——体力回到 2 点并获得【龙胆】【冲阵】
    if (maybeZhaoyunJieLongjin(state, target)) return
    // 不屈（周泰）：濒死时翻一张牌堆顶置于武将牌上称为“创”，点数不与已有“创”重复则回复至1体力
    if (target.alive && hasSkill(target, 'zhoutai_buqu') && ensureDeck(state)) {
        const chuang = state.deck.shift()!
        const pile = target.generalPile ?? (target.generalPile = [])
        const chuangDup = pile.some(c => c.value === chuang.value)
        if (chuangDup) {
            state.discard.push(chuang)
            addLog(state, `【${getGeneralName(target)}】【不屈】翻出${cardFullName(chuang)}，点数与已有“创”重复，置入弃牌堆`)
        } else {
            pile.push(chuang)
            target.hp = Math.max(target.hp, 1)
            addLog(state, `【${getGeneralName(target)}】【不屈】翻出${cardFullName(chuang)}，置于武将牌上称为“创”（${pile.length}），体力回复至1点`)
            return
        }
    }

    const tgtName = getGeneralName(target)

    // 陈情（SP蔡文姬）：一名角色进入濒死状态时
    triggerChenqing(state, target)

    // 涅槃（谋庞统）：限定技，可选 —— 询问放在本函数末尾，与其他濒死询问一起入队，
    // 且最后入队以保证它是濒死结算的第一问（发动后本次濒死直接结束，其余询问作废）

    addLog(state, `【${tgtName}】进入濒死状态！`)
    // 定安（族荀彧）：本回合有角色进入过濒死状态则本回合不再发动
    state.dyingTurnSerial = state.turnSerial
    // 赍志（SP荀彧）：每回合首次进入濒死状态时，回复1点体力
    if (hasSkill(target, 'xunyu_sp_jizhi') && target.jizhiTurn !== state.turnSerial) {
        target.jizhiTurn = state.turnSerial
        const jzHealed = recoverHp(state, target, 1)
        addLog(state, `【${tgtName}】【赍志】本回合首次进入濒死状态，回复${jzHealed}点体力`)
        if (target.hp > 0) return
    }
    // 还阴（族荀采）：锁定技，进入濒死状态时将手牌摸至四张
    if (hasSkill(target, 'xuncai_zu_huanyin') && target.hand.length < 4) {
        const hyNeed = 4 - target.hand.length
        const hyDrawn = drawForGeneral(state, target, hyNeed)
        target.hand.push(...hyDrawn)
        addLog(state, `【${tgtName}】【还阴】将手牌摸至四张，摸${hyDrawn.length}张牌`)
    }
    // 挟术（族钟会）：本回合有角色进入过濒死状态，本回合此技能失效
    markXieshuDisabled(state)

    // 建立逆时针询问顺序（从濒死者自己开始）
    const aliveGenerals = state.generals.filter(g => g.alive || g === target)
    const targetPos = aliveGenerals.indexOf(target)

    // 贾诩完杀：锁定技，你的回合内，除你以外，不处于濒死状态的角色不能使用【桃】
    // → 濒死者本人 与 完杀拥有者本人 仍然都留在询问队列中
    const activeGeneral = getActiveGeneral(state)
    const wanshaOwner = activeGeneral && activeGeneral.alive
        && (hasSkill(activeGeneral, 'jiaxu_wansha')
            || (hasSkill(activeGeneral, 'simayi_shen_wansha') && renjieMarksOf(activeGeneral) > 0))
        ? activeGeneral
        : undefined
    // 极略·完杀（神司马懿）：发动一次移去 1 枚“忍”
    if (wanshaOwner && !hasSkill(wanshaOwner, 'jiaxu_wansha')
        && hasSkill(wanshaOwner, 'simayi_shen_wansha')) {
        spendRenjie(state, wanshaOwner)
    }

    const askOrder: number[] = [] // 存储 generals 数组中的下标
    for (let i = 0; i < aliveGenerals.length; i++) {
        const idx = (targetPos - i + aliveGenerals.length) % aliveGenerals.length
        const g = aliveGenerals[idx]

        if (wanshaOwner && g !== target && g !== wanshaOwner) {
            continue
        }
        // 赍志（SP荀彧）：其他角色不能对其使用【桃】→ 濒死救援只问他本人
        if (g !== target && hasSkill(target, 'xunyu_sp_jizhi')) {
            continue
        }

        askOrder.push(state.generals.indexOf(g))
    }

    if (askOrder.length === 0) {
        // 无人可询问，直接死亡
        handleDeath(state, attacker, target)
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
    askFenjianPeach(state, target, askOrder)

    // 死谏（势田丰）：进入濒死状态时
    maybeTianfengSijian(state, target)

    // 仁心（界曹冲）：其他角色进入濒死状态时，可翻面并弃置一张装备牌，令其将体力回复至1点
    for (const rxOwner of state.generals) {
        if (!rxOwner.alive || rxOwner === target) continue
        if (!hasSkill(rxOwner, 'caochong_renxin')) continue
        // 完杀②（界贾诩）：濒死期间其他角色的非锁定技失效
        if (isSkillSuppressedByWansha(state, rxOwner)) continue
        const rxHasEquip = Object.values(rxOwner.equip).some((c) => !!c)
            || rxOwner.hand.some((c) => c.category === CardCategory.EQUIPMENT)
        if (!rxHasEquip) continue
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(rxOwner),
            context: {
                skillId: 'caochong_renxin',
                skillName: '仁心',
                description: `翻面并弃置一张装备牌，令【${tgtName}】将体力回复至1点`,
                renxinTargetIndex: state.generals.indexOf(target),
            },
        })
        addLog(state, `【${getGeneralName(rxOwner)}】可发动【仁心】`)
    }

    // 保族（族钟会 / 族钟毓 / 族钟繇）：一名同族角色进入濒死状态时，可令其横置并回复1点体力
    maybeBaozu(state, target)

    // 补益（界吴国太）：一名角色进入濒死状态时，可展示其一张手牌
    for (const byOwner of state.generals) {
        if (!byOwner.alive || !hasSkill(byOwner, 'wuguotai_jie_buyi')) continue
        if (isSkillSuppressedByWansha(state, byOwner)) continue
        if (target.hand.length === 0) continue
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(byOwner),
            context: {
                skillId: 'wuguotai_jie_buyi',
                skillName: '补益',
                description: `展示【${tgtName}】的一张手牌，若不为基本牌则其弃置之并回复1点体力`,
                buyiDyingIndex: state.generals.indexOf(target),
            },
        })
        addLog(state, `【${getGeneralName(byOwner)}】可发动【补益】`)
    }

    // 涅槃（谋庞统）：限定技 —— 放在最后入队，成为本次濒死结算的第一问
    if (target.alive && hasSkill(target, 'pangtong_niepan')
        && !target.usedLimitedSkills.includes('pangtong_niepan')
        && !isSkillSuppressedByWansha(state, target)) {
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(target),
            context: {
                skillId: 'pangtong_niepan',
                skillName: '涅槃',
                description: '弃置区域内的所有牌，摸三张牌，将体力回复至3点，复原武将牌并获得技能“覆火”',
                niepanDyingIndex: state.generals.indexOf(target),
            },
        })
        addLog(state, `【${tgtName}】可发动【涅槃】`)
    }

    // 顽抗（谋淳于琼）：进入濒死状态时，可回复1点体力、获得“抗”并摸两张牌
    if (target.alive && hasSkill(target, 'chunyuqiong_mou_wankang')
        && target.wankangTurn !== state.turnSerial) {
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(target),
            context: {
                skillId: 'chunyuqiong_mou_wankang',
                skillName: '顽抗',
                description: '回复1点体力，获得一个“抗”并摸两张牌；本回合结束时须用【杀】消尽所有“抗”，否则阵亡',
            },
        })
        addLog(state, `【${tgtName}】可发动【顽抗】`)
    }

    // 劝封②（羊徽瑜）：濒死时加2点体力上限并回复4点体力。限定技与①共用一次，
    // 放在最后入队（同涅槃）：救活后本次濒死直接结束，其余救援询问作废
    if (target.alive && hasSkill(target, 'yanghuiyu_quanfeng')
        && !target.usedLimitedSkills.includes('yanghuiyu_quanfeng')
        && !isSkillSuppressedByWansha(state, target)) {
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(target),
            context: {
                skillId: 'yanghuiyu_quanfeng',
                skillName: '劝封',
                description: '加2点体力上限并回复4点体力（限定技，使用后不能再发动①）',
            },
        })
        addLog(state, `【${tgtName}】可发动【劝封】`)
    }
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
    general.usedLimitedSkills.push('pangtong_niepan')
    general.flipped = false
    general.chained = false
    general.hp = Math.min(3, general.maxHp)
    general.acquiredSkills = [...new Set([...(general.acquiredSkills ?? []), 'pangtong_fuhuo'])]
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

export function clearDyingRescuePrompts(state: GameState, dyingIdx: number): void {
    state.pendingResponseQueue = state.pendingResponseQueue.filter((p) => {
        const ctx = pendingCtx(p)
        if (p.type === ResponseType.PEACH_SAVE_ASK) return ctx.dyingGeneralIndex !== dyingIdx
        if (p.type !== ResponseType.SKILL_ACTIVATE_CONFIRM) return true
        if (ctx.renxinTargetIndex === dyingIdx) return false
        if (ctx.buyiDyingIndex === dyingIdx) return false
        if (ctx.baozuTargetIndex === dyingIdx) return false
        if (ctx.chenqingDyingIndex === dyingIdx) return false
        if (ctx.fenjianDyingIndex === dyingIdx) return false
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
    target.alive = false
    target.hp = 0
    const killer = attacker && attacker !== target ? attacker : null
    recordKill(state, killer, target)
    // 连破（神司马懿）：记录本回合杀死过角色，回合结束时据此获得额外回合
    if (killer && hasSkill(killer, 'simayi_shen_lianpo')) {
        killer.lianpoKillTurn = state.turnSerial
    }
    // 击杀/阵亡动效：界面据此播放连斩与阵亡特效
    addFx(state, {
        kind: 'death',
        actor: killer ? state.generals.indexOf(killer) : undefined,
        targets: [state.generals.indexOf(target)],
    })
    const tgtName = getGeneralName(target)
    addLog(state, `【${tgtName}】阵亡！`)

    // 断肠（界蔡文姬）：死亡时你指定一名角色，其选择失去一个武将技能
    if (hasSkill(target, 'caiwenji_jie_duanchang')) {
        const dcCandidates = state.generals
            .map((g, i) => ({ g, i }))
            .filter(({ g, i }) => g.alive && i !== state.generals.indexOf(target)
                && duanchangSkillOptions(g).length > 0)
            .map(({ i }) => i)
        if (dcCandidates.length > 0) {
            askChooseTarget(state, target, 'caiwenji_jie_duanchang_target', '断肠',
                '指定一名角色，其选择失去一个武将技能', dcCandidates)
            addLog(state, `【${tgtName}】【断肠】：指定一名角色失去一个武将技能`)
        }
    }

    // 追忆（界步练师）：死亡时可对结束阶段指定的角色再次发动
    if (hasSkill(target, 'bulianshi_zhuiyi') && target.zhuiyiTargetSeat !== undefined) {
        const zyAgain = state.generals[target.zhuiyiTargetSeat]
        if (zyAgain?.alive) {
            askSkill(state, target, 'bulianshi_zhuiyi_die', '追忆',
                `对其再次发动【追忆】：令【${getGeneralName(zyAgain)}】摸三张牌并回复1点体力`)
            addLog(state, `【${tgtName}】死亡，可对【${getGeneralName(zyAgain)}】再次发动【追忆】`)
        }
    }

    // 送丧（SP庞统）：限定技，其他角色死亡时，可回复1点体力（否则加1点体力上限）并获得【展骥】
    for (const ss of state.generals) {
        if (!ss.alive || ss === target) continue
        if (!hasSkill(ss, 'pangtong_sp_songsang')) continue
        if (ss.usedLimitedSkills.includes('pangtong_sp_songsang')) continue
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(ss),
            context: {
                skillId: 'pangtong_sp_songsang', skillName: '送丧',
                description: ss.hp < ss.maxHp
                    ? '回复1点体力并获得【展骥】'
                    : '加1点体力上限并获得【展骥】',
            },
        })
        addLog(state, `【${getGeneralName(ss)}】可发动【送丧】`)
    }

    // 托孤（曹爽）：其他角色死亡时，获得其武将牌上一个技能（先失去上次以此法获得的技能）。
    // 死亡结算期间不压待响应：中断死亡流程会让回合停在 TURN_END 无人推进（seed 7101）。
    for (const cs of state.generals) {
        if (!cs.alive || cs === target) continue
        if (!hasSkill(cs, 'caoshuang_tuogu')) continue
        const def = getGeneralById(target.generalId)
        const options = (def?.skills ?? [])
            .filter(s => s.type !== SkillType.LIMITED && s.type !== SkillType.AWAKENED)
        if (options.length === 0) continue
        const chosen = options[0]
        if (cs.tuoguSkillId) {
            cs.acquiredSkills = (cs.acquiredSkills ?? []).filter(id => id !== cs.tuoguSkillId)
        }
        cs.acquiredSkills = [...new Set([...(cs.acquiredSkills ?? []), chosen.id])]
        cs.tuoguSkillId = chosen.id
        addLog(state, `【${getGeneralName(cs)}】【托孤】获得【${chosen.name}】（【${tgtName}】的技能）`)
    }

    // 劝封①（羊徽瑜）：其他角色死亡后，失去【弘仪】并获得其武将牌上的技能，加1点体力上限并回复1点体力。
    // 与托孤同理，死亡结算期间不压待响应——中断死亡流程会让回合停在 TURN_END 无人推进。
    for (const yh of state.generals) {
        if (!yh.alive || yh === target) continue
        if (!hasSkill(yh, 'yanghuiyu_quanfeng')) continue
        if (yh.usedLimitedSkills.includes('yanghuiyu_quanfeng')) continue
        const yhDef = getGeneralById(target.generalId)
        const lostOnCard = target.lostSkills ?? []
        const gained = (yhDef?.skills ?? [])
            .map(s => s.id)
            .filter(id => !lostOnCard.includes(id) && !hasSkill(yh, id))
        if (gained.length === 0 && !hasSkill(yh, 'yanghuiyu_hongyi')) continue
        yh.usedLimitedSkills.push('yanghuiyu_quanfeng')
        if (hasSkill(yh, 'yanghuiyu_hongyi')) {
            yh.lostSkills = [...new Set([...(yh.lostSkills ?? []), 'yanghuiyu_hongyi'])]
            // 失去弘仪后，已打出的标记随之失效
            clearHongyiMarksOf(state, state.generals.indexOf(yh))
        }
        if (gained.length > 0) yh.acquiredSkills = [...new Set([...(yh.acquiredSkills ?? []), ...gained])]
        yh.maxHp += 1
        recoverHp(state, yh, 1)
        const gainedNames = gained.map(id => getSkillDefById(id)?.name ?? id).join('】【')
        addLog(state, `【${getGeneralName(yh)}】【劝封】失去【弘仪】，获得【${tgtName}】的技能`
            + (gainedNames ? `【${gainedNames}】` : '（无）') + '，体力上限+1并回复1点体力')
    }

    // 绝烈（闪孙坚）：因此【杀】杀死角色后，将手牌摸至体力上限
    if (killer && killer.alive && hasSkill(killer, 'shansunjian_juelie')
        && killer.juelieKillTurn === state.turnSerial) {
        killer.juelieKillTurn = undefined
        const need = Math.max(0, killer.maxHp - killer.hand.length)
        if (need > 0) {
            const drawn = drawCards(state, need)
            killer.hand.push(...drawn)
            addLog(state, `【${getGeneralName(killer)}】【绝烈】杀死角色，将手牌摸至体力上限（摸${drawn.length}张牌）`)
        }
    }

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

    // 仇决（文鸯）：杀死其他角色后，加1点体力上限、摸两张牌，本回合【却敌】次数上限+1
    if (attacker && attacker !== target && attacker.alive && hasSkill(attacker, 'wenyang_qiujue')) {
        attacker.maxHp += 1
        if (attacker.quediTurn !== state.turnSerial) {
            attacker.quediTurn = state.turnSerial
            attacker.quediCount = 0
            attacker.quediExtra = 0
        }
        attacker.quediExtra = (attacker.quediExtra ?? 0) + 1
        const qjDrawn = drawCards(state, 2)
        attacker.hand.push(...qjDrawn)
        addLog(state, `【${getGeneralName(attacker)}】发动【仇决】，加1点体力上限（${attacker.maxHp}）并摸${qjDrawn.length}张牌，本回合【却敌】次数上限+1`)
    }
    // 焚心（灵雎）
    triggerLingjuFenxin(state, attacker, target)

    // 行殇（曹婴经【凌人】临时获得）：其他角色死亡时，可获得其所有牌
    maybeXingshangOnDeath(state, target)
    // 行殇（界曹丕）：获得其所有牌 或 回复1点体力
    maybeCaopiXingshangOnDeath(state, target)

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
                        killedName: tgtName,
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
                    killedName: tgtName,
                    options: ['draw', 'recover'],
                    pairReward: true,
                },
            })
            addLog(state, `【${getGeneralName(survivor)}】因同阵营阵亡，可选择摸两张牌或回复1点体力`)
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
