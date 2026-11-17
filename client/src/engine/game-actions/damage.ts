/**
 * 伤害/濒死/死亡结算：dealDamage 及其触发的伤害类技能钩子。
 *
 * 这一层被响应表与主流程共用，所以只依赖引擎其它模块，
 * 不反向引用 index.ts 或 responses/。
 */
import {
    BasicCardName,
    Card,
    CardCategory,
    CardSuit,
    EquipSlot,
    EquipmentCardName,
    Faction,
    GameMode,
    GameState,
    GeneralInstance,
    PendingResponse,
    ResponseType,
    SeatRole,
    SkillTrigger,
    SkillType,
    TrickCardName,
    TurnPhase,
} from 'sgs3v3-shared'
import { type DamageOpts } from '../damage-opts'
import { addFx, addLog, getActiveGeneral, getAttackRange, maybeChunlaoPickup } from '../game-state'
import { cardFullName } from '../card-utils'
import { cardNameLength } from '../card-name-length'
import {
    checkTuntian,
    clearEquipSlot,
    detachCardFromHandOrEquip,
    hasSkill,
    maybeTianfengSijian,
    recoverHp,
    triggerLianying,
    triggerXiaoji,
} from './base'
import { consumeSkillUse } from '../skill-limit'
import { drawCards, ensureDeck } from '../deck'
import { getGeneralById, getGeneralName, getGeneralPool, getSkillDefById } from '../generals'
import { isSkillSuppressedByWansha, skillBlockedReason } from '../skill-state'
import { noteDeckDraws, recordDamage, recordKill } from '../combat-stats'
import { pendingCtx } from '../pending-context'
import { randomInt } from '../rng'
import { traitsOf } from '../position-score'
import { BAOZU_SKILL_IDS, CLAN_PREFIXES, clanOf, sameColorPairAvailable } from './base'
import { GOUDE_DISCARD_HAND, GOUDE_DRAW, baozuSkillOf, cardCategoryLabel, cardKeepValue, currentPhaseKey, currentRound, equipCardsOf, expAliveIdx, expAttackRange, fenjiActiveLoss, findCardAnywhere, findCardInHandOrEquip, hasCardInArea, indexOfGeneral, isLimitedSkillSpent, isUniqueHandMax, lowValueCard, markGoude, noteFenjiActiveLoss, renjieMarksOf, sameClan, seatOrderFrom, spendRenjie, tryResetChain, virtualCardRegistry, zhanshenEffect } from './base'

/** 武器牌加强：青龙偃月刀在【杀】被无效或抵消后补一次出杀次数 */
function compensateGreenDragon(state: GameState, attacker: GeneralInstance | null | undefined): void {
    if (state.weaponEnhance !== true) return
    if (!attacker?.alive) return
    if (attacker.equip.weapon?.name !== EquipmentCardName.GREEN_DRAGON) return
    attacker.extraSlashCount = (attacker.extraSlashCount ?? 0) + 1
    addLog(state, `【${getGeneralName(attacker)}】【青龙偃月刀】此【杀】被抵消，本回合使用【杀】的次数+1`)
}

// ─────────────────────────────────────────────────────────────
// 明哲（诸葛瑾）辅助：非自己回合使用/打出红色牌时摸1牌
// ─────────────────────────────────────────────────────────────

function checkMingzhe(state: GameState, general: GeneralInstance, card: Card): void {
    const isJingMingzhe = hasSkill(general, 'zhugejin_jing_mingzhe')
    if (!hasSkill(general, 'zhugejin_mingzhe') && !isJingMingzhe) return
    // 竞版明哲限定“回合外”，自己回合的准备/判定/摸牌阶段也不触发
    if (isJingMingzhe && state.activeGeneralIndex === indexOfGeneral(state, general)) return
    // 锁定技：出牌阶段外失去红色牌，展示之并摸一张牌。
    // “出牌阶段外”指诸葛瑾自己的出牌阶段之外，不能用全局阶段判断。
    if (state.activeGeneralIndex === indexOfGeneral(state, general)
        && state.turnPhase === TurnPhase.ACTION) return
    if (card.suit !== CardSuit.HEART && card.suit !== CardSuit.DIAMOND) return
    if (isJingMingzhe) {
        askSkill(state, general, 'zhugejin_jing_mingzhe', '明哲',
            `你于出牌阶段外失去了${cardFullName(card)}：可摸一张牌`, {}, false)
        return
    }
    const drawn = drawCards(state, 1)
    general.hand.push(...drawn)
    addLog(state, `【${getGeneralName(general)}】发动【明哲】，展示${cardFullName(card)}并摸${drawn.length}张牌`)
}

/** 泥首（屈晃）：装备区的牌进入弃牌堆后，选择当【闪电】或与手牌最少者交换手牌 */
export function triggerNishou(state: GameState, owner: GeneralInstance, card: Card): void {
    if (!owner.alive || !hasSkill(owner, 'quhuang_nishou')) return
    if (card.category !== CardCategory.EQUIPMENT) return
    if (!state.discard.includes(card)) return
    if (state.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'quhuang_nishou')) return
    const swapUsed = owner.nishouSwapPhase !== undefined && owner.nishouSwapPhase === currentPhaseKey(state)
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(owner),
        context: {
            skillId: 'quhuang_nishou',
            skillName: '泥首',
            description: `【${cardFullName(card)}】进入弃牌堆，选择一项`,
            options: [
                { action: 'lightning', label: '将此牌当【闪电】使用' },
                ...(swapUsed ? [] : [{ action: 'swap', label: '与手牌数最少的角色交换手牌' }]),
            ],
            nishouCardId: card.id,
        },
    })
    addLog(state, `【${getGeneralName(owner)}】可发动【泥首】处理${cardFullName(card)}`)
}

// ── 慨公（骥李典）──────────────────────────────────────────────
/**
 * 慨公（骥李典）：每回合限一次，对他人造成伤害后或受到他人伤害后，
 * 可展示你或该角色的至多两张手牌，与牌堆底的等量张牌交换
 */
function triggerKaigong(
    state: GameState,
    owner: GeneralInstance,
    otherIndex: number,
): void {
    if (!owner.alive || !hasSkill(owner, 'lidian_ji_kaigong')) return
    if (owner.kaigongTurn !== undefined && owner.kaigongTurn === state.turnSerial) return
    const other = state.generals[otherIndex]
    if (!other || other === owner) return
    if (state.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'lidian_ji_kaigong'
        && p.targetGeneralIndex === state.generals.indexOf(owner))) return
    const options: { action: string; label: string }[] = []
    if (owner.hand.length > 0) options.push({ action: 'self', label: '展示你的至多两张手牌进行交换' })
    if (other.alive && other.hand.length > 0) {
        options.push({ action: 'other', label: `展示【${getGeneralName(other)}】的至多两张手牌进行交换` })
    }
    if (options.length === 0) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(owner),
        context: {
            skillId: 'lidian_ji_kaigong',
            skillName: '慨公',
            description: '展示你或该角色的至多两张手牌，与牌堆底的等量张牌交换',
            options,
            kaigongOtherIndex: otherIndex,
        },
    })
    addLog(state, `【${getGeneralName(owner)}】可发动【慨公】`)
}


/**
 * 矢北（沮授）：锁定技，受到伤害后 —— 本回合第一次受伤回复1点体力，否则失去1点体力
 * 必须在 damageTakenThisTurn 累加之前判定（由 dealDamage 调用）
 */
function triggerShibei(state: GameState, target: GeneralInstance): void {
    const firstDamage = !target.damageTakenThisTurn
    if (firstDamage) {
        if (target.hp < target.maxHp) {
            recoverHp(state, target, 1)
            addLog(state, `【${getGeneralName(target)}】发动【矢北】，回复1点体力至 ${target.hp}/${target.maxHp}`)
        } else {
            addLog(state, `【${getGeneralName(target)}】【矢北】已满体力，未回复`)
        }
    } else {
        addLog(state, `【${getGeneralName(target)}】发动【矢北】，本回合非首次受伤，失去1点体力`)
        loseHp(state, target, 1)
    }
}


/**
 * 亢锐（张翼-竞）：一名角色于其回合内首次受到伤害后，张翼可以摸一张牌，
 * 令其回复1点体力或其本回合下次造成的伤害+1。
 * 必须在 damageTakenThisTurn 累加之前调用。
 */
function maybeKangrui(state: GameState, target: GeneralInstance, amount: number): void {
    if (amount <= 0 || !target.alive || target.hp <= 0) return
    if (state.activeGeneralIndex !== state.generals.indexOf(target)) return
    if (target.damageTakenThisTurn) return
    if (target.kangruiTurn === state.turnSerial) return
    const owner = state.generals.find(g => g.alive && hasSkill(g, 'zhangyi_jing_kangrui'))
    if (!owner) return
    target.kangruiTurn = state.turnSerial
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(owner),
        context: {
            skillId: 'zhangyi_jing_kangrui',
            skillName: '亢锐',
            description: `摸一张牌，令【${getGeneralName(target)}】回复1点体力，或令其本回合下次造成的伤害+1`,
            options: [
                { action: 'heal', label: `【${getGeneralName(target)}】回复1点体力` },
                { action: 'bonus', label: `【${getGeneralName(target)}】本回合下次伤害+1` },
                { action: 'decline', label: '不发动' },
            ],
            kangruiTargetIndex: state.generals.indexOf(target),
        },
    })
    addLog(state, `【${getGeneralName(owner)}】可发动【亢锐】（【${getGeneralName(target)}】本回合首次受伤）`)
}

function removeCardFromHandOrEquip(
    state: GameState,
    general: GeneralInstance,
    cardId: string,
): Card | { error: string } {
    general.lostCardTurn = state.turnSerial
    const handIdx = general.hand.findIndex(c => c.id === cardId)
    if (handIdx >= 0) {
        const card = general.hand.splice(handIdx, 1)[0]
        // 本人主动弃置/移除：奋激不把这次失去算作被动
        if (state.generals[state.activeGeneralIndex] === general) noteFenjiActiveLoss(state, general)
        state.discard.push(card)
        maybeWeishuDiscard(state, general)
        askLuoying(state, [card], general)
        maybeChunlaoPickup(state, general, [card])
        checkMingzhe(state, general, card)
        checkTuntian(state, general)
        triggerLianying(state, general)
        triggerJiangJieDiscard(state, [card])
        maybeZongxuan(state, general, [card])
        markGoude(state, general, GOUDE_DISCARD_HAND)
        return card
    }
    for (const slot of Object.values(EquipSlot)) {
        if (general.equip[slot]?.id === cardId) {
            // 奇才②（界黄月英）：其他角色弃置你装备区里的防具牌时，取消之
            if (slot === EquipSlot.ARMOR && hasSkill(general, 'huangyueying_qicai')
                && general.generalId === 'huangyueying_jie'
                && state.generals[state.activeGeneralIndex] !== general) {
                addLog(state, `【${getGeneralName(general)}】【奇才】取消了防具的弃置`)
                return { error: '【奇才】取消了防具的弃置' }
            }
            const card = general.equip[slot]!
            clearEquipSlot(state, general, slot)
            state.discard.push(card)
            maybeWeishuDiscard(state, general)
            askLuoying(state, [card], general)
            maybeChunlaoPickup(state, general, [card])
            triggerXiaoji(state, general)
            triggerNishou(state, general, card)
            checkMingzhe(state, general, card)
            checkTuntian(state, general)
            triggerJiangJieDiscard(state, [card])
            maybeZongxuan(state, general, [card])
            return card
        }
    }
    return { error: '找不到该牌' }
}


// 技能辅助

/** 寸目（许攸/彭羕）：摸牌改为从牌堆底摸 */
function drawForGeneral(state: GameState, general: GeneralInstance, count: number): Card[] {
    let drawn: Card[]
    if (!hasSkill(general, 'xuyou_cunmu') && !hasSkill(general, 'pengyang_cunmu')) {
        drawn = drawCards(state, count)
    } else {
        drawn = []
        for (let i = 0; i < count; i++) {
            if (state.deck.length === 0) break
            drawn.push(state.deck.pop()!)
        }
        noteDeckDraws(state, drawn)
    }
    if (drawn.length > 0) {
        // 腹鳞的“于回合内获得的牌”只统计本人回合内获得的牌
        if (state.activeGeneralIndex === state.generals.indexOf(general)) {
            general.gainedCardsThisTurn = (general.gainedCardsThisTurn ?? 0) + drawn.length
        }
        triggerQingjian(state, general)
        markGoude(state, general, GOUDE_DRAW)
    }
    // 展骥（SP庞统）：出牌阶段内不因此技能摸牌时，摸一张
    if (state.turnPhase === TurnPhase.ACTION && !general.zhanjiDrawing
        && hasSkill(general, 'pangtong_sp_zhanji')) {
        general.zhanjiDrawing = true
        const bonus = drawCards(state, 1)
        general.hand.push(...bonus)
        general.gainedCardsThisTurn = (general.gainedCardsThisTurn ?? 0) + bonus.length
        general.zhanjiDrawing = false
        if (bonus.length > 0) {
            addLog(state, `【${getGeneralName(general)}】【展骥】摸了${bonus.length}张牌`)
        }
    }
    // 泽烈：本回合下一次摸牌后额外摸一张
    if (general.zelieBonusTurn !== undefined && general.zelieBonusTurn === state.turnSerial) {
        general.zelieBonusTurn = undefined
        const zelieExtra = drawCards(state, 1)
        drawn.push(...zelieExtra)
        general.gainedCardsThisTurn = (general.gainedCardsThisTurn ?? 0) + zelieExtra.length
        if (zelieExtra.length > 0) {
            addLog(state, `【${getGeneralName(general)}】【泽烈】额外摸${zelieExtra.length}张牌`)
        }
    }
    return drawn
}

// ─────────────────────────────────────────────────────────────
// 伤害处理
// ─────────────────────────────────────────────────────────────

/**
 * 失去体力（非伤害）：无来源，不触发被动技能（反馈/遗计/刚烈/奸雄等），
 * 但仍需检查濒死。例：苦肉、救主、乱武放弃等
 */
export function loseHp(state: GameState, target: GeneralInstance, amount: number): void {
    if (!target.alive) return
    target.hp -= amount
    // 同协（赵俨）：记录“本回合失去过体力”，此类角色不能再为同协角色防止伤害
    if (target.tongxieBy !== undefined) target.tongxieLostHpTurn = state.turnSerial
    addLog(state, `【${getGeneralName(target)}】失去${amount}点体力，剩余 ${Math.max(0, target.hp)}/${target.maxHp}`)
    triggerZhaxiang(state, target)
    if (target.hp <= 0) {
        triggerJuejing(state, target, 'enter')
        enterDyingState(state, null, target, undefined, 1, false)
    }
}


// ── 评荐（许劭）──────────────────────────────────────────────
/** 评荐技能池：整个将池中符合对应时机可发动的技能（不含评荐自身） */
function pingjianSkillPool(timing: 'action' | 'end' | 'damage' = 'action'): string[] {
    let pool: { skills: { id: string; type?: SkillType; trigger?: SkillTrigger }[] }[] = []
    try {
        pool = getGeneralPool()
    } catch {
        pool = getGeneralPool('brawl')
    }
    const ids = new Set<string>()
    for (const g of pool) {
        for (const s of g.skills) {
            if (timing === 'action' && s.type !== SkillType.ACTIVE) continue
            if (timing === 'end' && s.trigger !== SkillTrigger.ON_TURN_END) continue
            if (timing === 'damage' && s.trigger !== SkillTrigger.ON_DAMAGE_RECEIVED) continue
            ids.add(s.id)
        }
    }
    ids.delete('xushao_pingjian')
    return [...ids]
}


/** 评荐（许劭）：从对应时机的技能池抽取三个，令其选择获得一个 */
export function maybePingjian(
    state: GameState,
    owner: GeneralInstance,
    timing: 'action' | 'end' | 'damage' = 'action',
): void {
    if (!owner.alive || !hasSkill(owner, 'xushao_pingjian')) return
    // 界许劭的【评鉴】与旧【评荐】共用基础 id，两者不能混用
    if (hasSkill(owner, 'xushao_jie_pingjian')) return
    if (state.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'xushao_pingjian')) return
    const gained = owner.pingjianGained ?? []
    const pool = pingjianSkillPool(timing).filter(id => !gained.includes(id))
    if (pool.length === 0) return
    const picks: string[] = []
    const bag = [...pool]
    while (picks.length < 3 && bag.length > 0) {
        picks.push(bag.splice(randomInt(bag.length), 1)[0])
    }
    const nameOf = (id: string): string => getSkillDefById(id)?.name ?? id
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(owner),
        context: {
            skillId: 'xushao_pingjian', skillName: '评荐',
            description: '从将池技能中随机抽取三个，选择获得其中一个直到时机结束',
            options: picks.map(id => ({ action: id, label: `获得【${nameOf(id)}】` })),
            pingjianTiming: timing,
        },
    })
    addLog(state, `【${getGeneralName(owner)}】可发动【评荐】`)
}


/**
 * 诈降（界黄盖）：锁定技，失去1点体力后摸三张牌；
 * 若此时在其出牌阶段，本阶段红色【杀】无距离限制、不能被【闪】响应，使用【杀】次数上限+1
 */
function triggerZhaxiang(state: GameState, target: GeneralInstance): void {
    if (!hasSkill(target, 'huanggai_zhaxiang')) return
    const idx = state.generals.indexOf(target)
    if (state.turnPhase === TurnPhase.ACTION && state.activeGeneralIndex === idx) {
        target.extraSlashCount = (target.extraSlashCount ?? 0) + 1
        target.slashRedRangeTurn = true
        target.slashUnavoidableTurn = true
        addLog(state, `【${getGeneralName(target)}】【诈降】本阶段使用红色【杀】无距离限制且不能被【闪】响应，使用【杀】的次数上限+1`)
    }
    if (target.hp > 0) {
        const drawn = drawCards(state, 3)
        target.hand.push(...drawn)
        addLog(state, `【${getGeneralName(target)}】【诈降】摸了${drawn.length}张牌`)
        return
    }
    // 濒死优先结算，摸牌排在其后
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: idx,
        context: {
            skillId: 'huanggai_zhaxiang_draw',
            skillName: '诈降（摸牌）',
            description: '诈降结算：摸3张牌',
            autoExecute: true,
        },
    })
}

/**
 * 评鉴（界许劭）：从“访客”获得的技能发动一次即失效。
 * 主动技能在 handleUseSkill 成功后清理，被动/锁定技在对应时机钩子末尾清理。
 */
export function expireXushaoJiePassive(
    state: GameState,
    general: GeneralInstance,
    trigger: SkillTrigger,
): void {
    const granted = general.xushaoJieGranted
    if (!granted) return
    const def = getSkillDefById(granted)
    if (!def || def.trigger !== trigger) return
    general.acquiredSkills = (general.acquiredSkills ?? []).filter(id => id !== granted)
    general.xushaoJieGranted = undefined
    general.xushaoJieGrantedTurn = undefined
    addLog(state, `【${getGeneralName(general)}】【评鉴】发动【${def.name}】后失去之`)
}

/**
 * 极略·放逐（神司马懿）：受到伤害后，可移去 1 枚“忍”，
 * 令一名其他角色摸 X 张牌（X 为你已损失的体力值）并翻面。
 */
function maybeJilueFangzhu(state: GameState, general: GeneralInstance): void {
    if (!hasSkill(general, 'simayi_shen_fangzhu')) return
    if (renjieMarksOf(general) <= 0) return
    if (state.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'simayi_shen_fangzhu')) return

    const selfIdx = indexOfGeneral(state, general)
    const candidates = state.generals
        .map((g, idx) => ({ g, idx }))
        .filter(({ g, idx }) => g.alive && idx !== selfIdx)
        .map(({ idx }) => idx)
    if (candidates.length === 0) return

    const lost = Math.max(1, general.maxHp - general.hp)
    askChooseTarget(state, general, 'simayi_shen_fangzhu', '极略·放逐',
        `移去1枚“忍”，令一名其他角色摸${lost}张牌并翻面`, candidates, { fangzhuDraw: lost })
}


export function dealDamage(
    state: GameState,
    attacker: GeneralInstance | null,
    target: GeneralInstance,
    amount: number,
    /** 造成伤害的牌 ID（奸雄可获得此牌） */
    damageCardId?: string,
    opts?: DamageOpts
): void {
    if (!target.alive) return
    // 酒诗②（界曹植）：需要“受到伤害时”也背面朝上，先记录伤害发生前的状态
    const jiushiFlippedAtDamage = !!target.flipped
    // 绝围（族陆景）：弃置装备牌令此牌无效
    if (damageCardId) {
        const voidOwner = state.generals.find(g => g.jueweiVoidCardId === damageCardId)
        if (voidOwner) {
            voidOwner.jueweiVoidCardId = undefined
            addLog(state, `【${getGeneralName(voidOwner)}】【绝围】令此牌无效，伤害被抵消`)
            return
        }
    }
    // ── 椎锋（文鸯）：因发行【决斗】即将受到伤害时，防止此伤害且本阶段技能失效
    if (target.zhuifengDuelCardId && damageCardId === target.zhuifengDuelCardId) {
        target.zhuifengDuelCardId = undefined
        target.zhuifengDisabledTurn = state.turnSerial
        addLog(state, `【${getGeneralName(target)}】【椎锋】防止了此伤害，本阶段【椎锋】失效`)
        return
    }
    // 伤害被询问打断后，恢复时会从函数开头重跑；静态修正只结算一次。
    const staticDone = new Set(opts?.staticApplied ?? [])
    const resumeOpts = (extra: DamageOpts = {}): DamageOpts => ({
        ...(opts ?? {}),
        ...extra,
        staticApplied: [...staticDone],
    })
    // ── 同协（赵俨）：有“协”标记的角色受到伤害时，其他本回合未失去过体力的同协角色
    //    可以防止此伤害并失去1点体力
    if (!opts?.skipTongxie && amount > 0
        && maybeTongxieDamage(state, attacker, target, amount, damageCardId, resumeOpts({ skipTongxie: true }))) {
        return
    }
    // ── 修好（邓芝）：每回合限一次，造成/受到其他角色的伤害时，可防止此伤害，然后伤害来源摸两张牌
    if (!opts?.skipXiuhao && amount > 0 && attacker && attacker !== target
        && attacker.alive && target.alive) {
        const xiuhaoOwner = hasSkill(target, 'dengzhi_xiuhao') ? target
            : hasSkill(attacker, 'dengzhi_xiuhao') ? attacker : null
        if (xiuhaoOwner && xiuhaoOwner.xiuhaoTurn !== state.turnSerial) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: state.generals.indexOf(xiuhaoOwner),
                context: {
                    skillId: 'dengzhi_xiuhao',
                    skillName: '修好',
                    description: `防止此伤害，然后【${getGeneralName(attacker)}】摸两张牌？`,
                    xiuhaoOwnerIndex: state.generals.indexOf(xiuhaoOwner),
                    xiuhaoAttackerIndex: state.generals.indexOf(attacker),
                    xiuhaoTargetIndex: state.generals.indexOf(target),
                    xiuhaoAmount: amount,
                    xiuhaoCardId: damageCardId,
                    xiuhaoOpts: resumeOpts({ skipXiuhao: true }),
                },
            })
            addLog(state, `【${getGeneralName(xiuhaoOwner)}】可发动【修好】`)
            return
        }
    }
    // 潜袭（界马岱）：使用其展示的牌造成的伤害+1
    if (attacker && damageCardId && attacker.qianxiCardId === damageCardId
        && attacker.qianxiTurn === state.turnSerial && !staticDone.has('qianxi')) {
        staticDone.add('qianxi')
        amount += 1
        addLog(state, `【${getGeneralName(attacker)}】【潜袭】使用展示的牌，伤害+1`)
    }
    // 明访（谋蒋干）：展示牌仍在其手牌中时，该角色受到的伤害+1
    if (amount > 0 && !staticDone.has('mingfang')) {
        staticDone.add('mingfang')
        const mfIds = target.mingfangCardIds ?? []
        if (mfIds.length > 0) {
            const mfAlive = mfIds.filter(id => target.hand.some(c => c.id === id))
            if (mfAlive.length !== mfIds.length) target.mingfangCardIds = mfAlive
            if (mfAlive.length > 0) {
                amount += mfAlive.length
                addLog(state, `【${getGeneralName(target)}】【明访】展示牌仍在其手牌中，此伤害+${mfAlive.length}`)
            }
        }
    }
    // 亢锐（张翼-竞）：本回合造成伤害后手牌上限为0；选择“伤害+1”时本次伤害+1
    if (amount > 0 && attacker && attacker.kangruiWatch && !staticDone.has('kangrui')) {
        staticDone.add('kangrui')
        attacker.kangruiWatch = false
        attacker.kangruiHandLimitZero = true
        if (attacker.kangruiBonus) {
            attacker.kangruiBonus = false
            amount += 1
            addLog(state, `【${getGeneralName(attacker)}】【亢锐】此伤害+1，本回合手牌上限为0`)
        } else {
            addLog(state, `【${getGeneralName(attacker)}】【亢锐】本回合手牌上限为0`)
        }
    }
    // 倾袭（界曹休）：本次【杀】中选择了“伤害+1”的目标，伤害结算时补上
    if (amount > 0 && attacker && damageCardId && attacker.qingxiBonusCardId === damageCardId
        && (attacker.qingxiBonusTargets ?? []).includes(state.generals.indexOf(target))) {
        amount += 1
        attacker.qingxiBonusTargets = attacker.qingxiBonusTargets!.filter(i => i !== state.generals.indexOf(target))
        if (attacker.qingxiBonusTargets.length === 0) attacker.qingxiBonusCardId = undefined
        addLog(state, `【${getGeneralName(attacker)}】【倾袭】此伤害+1`)
    }
    // 却敌（文鸯）：已选择弃基本牌加伤的那张牌，伤害结算时补上
    if (amount > 0 && attacker && damageCardId && attacker.quediBonusCardId === damageCardId) {
        amount += 1
        attacker.quediBonusCardId = undefined
        addLog(state, `【${getGeneralName(attacker)}】【却敌】此牌造成的伤害+1`)
    }
    // 追命（转马超）：声明颜色命中后，此【杀】造成的伤害+1
    if (amount > 0 && attacker && damageCardId && attacker.zhuimingBonusCardId === damageCardId) {
        amount += 1
        attacker.zhuimingBonusCardId = undefined
        addLog(state, `【${getGeneralName(attacker)}】【追命】此【杀】造成的伤害+1`)
    }
    const nature = opts?.nature ?? 'normal'

    // ── 公清（潘濬）：锁定技，伤害来源的攻击范围<3 则此伤害调整为1，>3 则+1
    if (amount > 0 && attacker && attacker !== target && attacker.alive
        && hasSkill(target, 'panjun_gongqing') && !staticDone.has('gongqing')) {
        staticDone.add('gongqing')
        const gqRange = expAttackRange(state, attacker)
        if (gqRange < 3 && amount !== 1) {
            addLog(state, `【${getGeneralName(target)}】【公清】伤害来源攻击范围${gqRange}，此伤害调整为1`)
            amount = 1
        } else if (gqRange > 3) {
            addLog(state, `【${getGeneralName(target)}】【公清】伤害来源攻击范围${gqRange}，此伤害+1`)
            amount += 1
        }
    }

    // ── 逆固（孙綝）：本回合下X次造成的伤害+1
    if (amount > 0 && attacker && attacker !== target && attacker.alive
        && (attacker.niguBonus ?? 0) > 0) {
        attacker.niguBonus = (attacker.niguBonus ?? 1) - 1
        amount += 1
        addLog(state, `【${getGeneralName(attacker)}】【逆固】此伤害+1`)
    }

    // ── 战神②（吕布-竞）：使用【杀】造成的伤害+1
    if (amount > 0 && attacker && opts?.fromSlash && zhanshenEffect(attacker, 2)
        && !staticDone.has('zhanshen2')) {
        staticDone.add('zhanshen2')
        amount += 1
        addLog(state, `【${getGeneralName(attacker)}】【战神】使用【杀】造成的伤害+1`)
    }

    // ── 恪守（陆抗）：受到/造成伤害时，可弃两张同色手牌令此伤害-1/+1，然后判定
    if (amount > 0 && attacker && attacker !== target && attacker.alive && target.alive) {
        const keshouDone = opts?.keshouDone ?? []
        const canAtk = !keshouDone.includes('atk') && hasSkill(attacker, 'lukang_keshou')
            && sameColorPairAvailable(attacker)
        const canDef = !keshouDone.includes('def') && hasSkill(target, 'lukang_keshou')
            && sameColorPairAvailable(target)
        const owner = canAtk ? attacker : (canDef ? target : null)
        if (owner) {
            const side: 'atk' | 'def' = owner === attacker ? 'atk' : 'def'
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: state.generals.indexOf(owner),
                context: {
                    skillId: 'lukang_keshou',
                    skillName: '恪守',
                    description: `弃置两张颜色相同的手牌，令此伤害${side === 'atk' ? '+1' : '-1'}，然后判定，红色摸一张牌`,
                    keshouSide: side,
                    keshouAmount: amount,
                    keshouAttackerIndex: state.generals.indexOf(attacker),
                    keshouTargetIndex: state.generals.indexOf(target),
                    keshouCardId: damageCardId,
                    keshouOpts: resumeOpts({ keshouDone: [...keshouDone, side] }),
                },
            })
            addLog(state, `【${getGeneralName(owner)}】可发动【恪守】`)
            return
        }
    }

    // ── 竭缘（灵雎）：造成/受到伤害时可弃牌修正伤害
    if (!opts?.skipJieyuan && amount > 0 && attacker && attacker !== target && attacker.alive) {
        const jyResume = resumeOpts() as Record<string, unknown>
        if (hasSkill(attacker, 'lingju_jieyuan') && target.hp >= attacker.hp
            && attacker.hand.some(c => c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB)) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: state.generals.indexOf(attacker),
                context: {
                    skillId: 'lingju_jieyuan_atk', skillName: '竭缘',
                    description: `弃置一张黑色手牌，令对【${getGeneralName(target)}】的伤害+1`,
                    jieyuanAttackerIndex: state.generals.indexOf(attacker),
                    jieyuanTargetIndex: state.generals.indexOf(target),
                    jieyuanAmount: amount, jieyuanCardId: damageCardId,
                    jieyuanResumeOpts: jyResume,
                },
            })
            addLog(state, `【${getGeneralName(attacker)}】可发动【竭缘】`)
            return
        }
        if (hasSkill(target, 'lingju_jieyuan') && attacker.hp >= target.hp
            && target.hand.some(c => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND)) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: state.generals.indexOf(target),
                context: {
                    skillId: 'lingju_jieyuan_def', skillName: '竭缘',
                    description: `弃置一张红色手牌，令受到的伤害-1`,
                    jieyuanAttackerIndex: state.generals.indexOf(attacker),
                    jieyuanTargetIndex: state.generals.indexOf(target),
                    jieyuanAmount: amount, jieyuanCardId: damageCardId,
                    jieyuanResumeOpts: jyResume,
                },
            })
            addLog(state, `【${getGeneralName(target)}】可发动【竭缘】`)
            return
        }
    }

    // ── 武烈（界孙坚）：有“烈”标记的角色受到伤害时，防止此伤害并移去1个“烈”
    if (amount > 0 && (target.lieMarks ?? 0) > 0) {
        target.lieMarks = (target.lieMarks ?? 1) - 1
        addLog(state, `【${getGeneralName(target)}】的“烈”防止了${amount}点伤害，移去1个“烈”`
            + `（剩余${target.lieMarks}）`)
        return
    }

    // ── 宽释（阚泽）：防止其下一次受到的大于1点的伤害
    if (amount > 1 && checkKuanshiPrevent(state, target, amount)) return

    // ── 绝情（界张春华）：锁定技，你即将造成的伤害视为失去体力
    // 失去体力没有属性与来源、不触发任何受伤类技能，濒死仍由 loseHp 正常处理
    if (amount > 0 && attacker && attacker !== target && attacker.alive
        && hasSkill(attacker, 'zhangchunhua_jueqing')) {
        addLog(state, `【${getGeneralName(attacker)}】发动【绝情】，对【${getGeneralName(target)}】的${amount}点伤害视为失去体力`)
        loseHp(state, target, amount)
        return
    }

    // ── 巧言（李肃）：锁定技，其他角色于你的回合外对你造成伤害时，
    //    若你有“珠”，则其获得“珠”，否则你防止此伤害，摸一张牌并将一张牌置于武将牌上称为“珠”
    if (amount > 0 && attacker && attacker !== target && attacker.alive
        && hasSkill(target, 'lisu_qiaoyan')
        && state.activeGeneralIndex !== state.generals.indexOf(target)) {
        const qyPearls = target.generalPile?.length ?? 0
        if (qyPearls > 0) {
            // “珠”是李肃武将牌上的那张牌：来源“获得珠”即把这张牌置入其手牌
            const pearl = target.generalPile!.pop()!
            attacker.hand.push(pearl)
            target.pearlMarks = Math.max(0, (target.pearlMarks ?? 1) - 1)
            attacker.pearlMarks = (attacker.pearlMarks ?? 0) + 1
            addLog(state, `【${getGeneralName(target)}】发动【巧言】，【${getGeneralName(attacker)}】获得其武将牌上的${cardFullName(pearl)}（“珠”）`)
        } else {
            const qyDrawn = drawForGeneral(state, target, 1)
            target.hand.push(...qyDrawn)
            target.pearlMarks = (target.pearlMarks ?? 0) + 1
            const qyCard = lowValueCard(target)
            if (qyCard) {
                const qyRemoved = detachCardFromHandOrEquip(state, target, qyCard.id)
                if (!('error' in qyRemoved)) {
                    target.generalPile = [...(target.generalPile ?? []), qyCard]
                }
            }
            addLog(state, `【${getGeneralName(target)}】发动【巧言】，防止此伤害，摸${qyDrawn.length}张牌并将一张牌置于武将牌上称为“珠”`)
            return
        }
    }

    // ── 制蛮（马谡）：对其他角色造成伤害时，可防止此伤害并获得其区域里的一张牌
    if (!opts?.skipZhiman && amount > 0 && attacker && attacker !== target && attacker.alive
        && hasSkill(attacker, 'masu_zhiman') && hasCardInArea(target)) {
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(attacker),
            context: {
                skillId: 'masu_zhiman',
                skillName: '制蛮',
                description: `防止对【${getGeneralName(target)}】的伤害，然后获得其区域里的一张牌`,
                zhimanTargetIndex: state.generals.indexOf(target),
                zhimanAmount: amount,
                zhimanCardId: damageCardId,
                zhimanNature: nature,
                zhimanFromSlash: !!opts?.fromSlash,
                zhimanResumeOpts: resumeOpts({ skipZhiman: true }),
            },
        })
        addLog(state, `【${getGeneralName(attacker)}】可发动【制蛮】`)
        return
    }

    // 倾袭（界曹休）：使用【杀】时由目标选择弃牌或伤害+1，见 maybeJieQingxiOnUse

    // ── 倾袭（曹休）：使用【杀】造成伤害时，可令目标弃牌并弃武器，或令伤害+1
    if (!opts?.skipQingxi && amount > 0 && attacker && attacker !== target && attacker.alive
        && opts?.fromSlash && hasSkill(attacker, 'caoxiu_qingxi')
        && attacker.equip.weapon && target.hand.length > 0) {
        const qingxiRange = Math.min(
            Math.max(1, attacker.equip.weapon.attackRange ?? 1),
            target.hand.length,
        )
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(target),
            context: {
                skillId: 'caoxiu_qingxi',
                skillName: '倾袭',
                description: `弃置 ${qingxiRange} 张手牌（其弃置武器），或令此伤害+1`,
                options: [
                    { action: 'discard', label: `弃置 ${qingxiRange} 张手牌` },
                    { action: 'damage', label: '令伤害 +1' },
                ],
                qingxiAttackerIndex: state.generals.indexOf(attacker),
                qingxiCount: qingxiRange,
                qingxiAmount: amount,
                qingxiCardId: damageCardId,
                qingxiNature: nature,
                qingxiResumeOpts: resumeOpts({ skipQingxi: true }),
            },
        })
        addLog(state, `【${getGeneralName(attacker)}】可发动【倾袭】`)
        return
    }

    // ── 怀橘（陆绩）：有“橘”的角色受到伤害时，防止此伤害并移去 1 个“橘”
    if (amount > 0 && (target.orangeMarks ?? 0) > 0) {
        target.orangeMarks = (target.orangeMarks ?? 1) - 1
        addLog(state, `【${getGeneralName(target)}】的“橘”防止了这次伤害（剩余 ${target.orangeMarks} 个）`)
        return
    }

    // ── 链祸（岑昏）：处于连环状态且为火焰伤害起点时，伤害+1
    if (amount > 0 && nature === 'fire' && target.chained && !opts?.chainTransmit
        && hasSkill(target, 'cenhun_lianhuo') && !staticDone.has('lianhuo')) {
        staticDone.add('lianhuo')
        amount += 1
        addLog(state, `【${getGeneralName(target)}】发动【链祸】，火焰伤害+1`)
    }

    // ── 骄恣（麹义）：锁定技，当你造成或受到伤害时，若你的手牌数为全场唯一最多，此伤害+1
    if (amount > 0 && attacker && attacker !== target && attacker.alive
        && hasSkill(attacker, 'quyi_jiaozi') && isUniqueHandMax(state, attacker)
        && !staticDone.has('jiaozi_atk')) {
        staticDone.add('jiaozi_atk')
        amount += 1
        addLog(state, `【${getGeneralName(attacker)}】发动【骄恣】，此伤害+1`)
    }
    if (amount > 0 && target.alive
        && hasSkill(target, 'quyi_jiaozi') && isUniqueHandMax(state, target)
        && !staticDone.has('jiaozi_def')) {
        staticDone.add('jiaozi_def')
        amount += 1
        addLog(state, `【${getGeneralName(target)}】发动【骄恣】，此伤害+1`)
    }

    // ── 畜鸣（成济）：锁定技，造成/受到其他角色伤害时，伤害不为实体牌造成则+1，
    //    否则当前回合结束时，其将造成伤害的牌当【借刀杀人】或【过河拆桥】对成济使用
    if (amount > 0 && attacker && attacker !== target && attacker.alive && target.alive
        && !staticDone.has('chuming')) {
        const chumingOwners = [attacker, target].filter(g => hasSkill(g, 'chengji_chuming'))
        if (chumingOwners.length > 0) {
            staticDone.add('chuming')
            const srcCard = damageCardId
                ? (findCardAnywhere(state, damageCardId) ?? virtualCardRegistry.get(damageCardId))
                : undefined
            const physical = !!srcCard && !srcCard.virtual
            for (const owner of chumingOwners) {
                if (!physical || !damageCardId) {
                    amount += 1
                    addLog(state, `【${getGeneralName(owner)}】【畜鸣】此伤害不为使用实体牌造成的伤害，伤害+1`)
                    continue
                }
                const other = owner === attacker ? target : attacker
                other.chumingDebts = other.chumingDebts ?? []
                other.chumingDebts.push({
                    turn: state.turnSerial ?? 0,
                    sourceIndex: state.generals.indexOf(owner),
                    cardId: damageCardId,
                })
                addLog(state, `【${getGeneralName(owner)}】【畜鸣】${getGeneralName(other)}须于本回合结束时将造成伤害的牌当【借刀杀人】或【过河拆桥】使用`)
            }
        }
    }

    // ── 防具伤害修正（青釭剑无视防具）
    if (!opts?.skipArmor && !opts?.ignoresArmor && target.equip.armor) {
        if (target.equip.armor.name === EquipmentCardName.VINE) {
            if (opts?.fromSlash && nature === 'normal') {
                addLog(state, `【${getGeneralName(target)}】的【藤甲】使普通【杀】无效`)
                if (opts?.fromSlash) compensateGreenDragon(state, attacker)
                return
            }
            if (nature === 'fire') {
                amount += 1
                addLog(state, `【${getGeneralName(target)}】的【藤甲】被火焰引燃，伤害+1`)
            }
        } else if (target.equip.armor.name === EquipmentCardName.SILVER_LION && amount > 1) {
            addLog(state, `【白银狮子】防止多余的伤害（${amount} → 1）`)
            amount = 1
        }
    }

    // ── 天香（小乔）：弃♥手牌防止伤害，再选转移目标与后续效果（红颜：♠也算♥）
    if (!opts?.skipTianxiang && hasSkill(target, 'xiaoqiao_tianxiang')) {
        const hasHeart = target.hand.some(c =>
            c.suit === CardSuit.HEART ||
            (c.suit === CardSuit.SPADE && hasSkill(target, 'xiaoqiao_hongyan'))
        )
        if (hasHeart) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: state.generals.indexOf(target),
                context: {
                    skillId: 'xiaoqiao_tianxiang',
                    skillName: '天香',
                    description: '弃1张♥手牌，防止此伤害并选择另一角色',
                    damageAmount: amount,
                    attackerIndex: attacker ? state.generals.indexOf(attacker) : -1,
                    damageCardId,
                    tianxiangResumeOpts: resumeOpts({ skipArmor: true, skipTianxiang: true }),
                },
            })
            return // 中断伤害，等待响应
        }
    }

    // ── 帷幕②（界贾诩）：你的回合内受到伤害时，防止此伤害并摸伤害值两倍的牌
    if (amount > 0 && !opts?.skipWeimu && hasSkill(target, 'jiaxu_weimu')
        && target.generalId === 'jiaxu_jie'
        && state.activeGeneralIndex === state.generals.indexOf(target)) {
        const wmCards = drawForGeneral(state, target, amount * 2)
        target.hand.push(...wmCards)
        addLog(state, `【${getGeneralName(target)}】发动【帷幕】，防止此伤害并摸${wmCards.length}张牌`)
        return
    }

    // ── 护甲：先以护甲抵扣伤害，被完全抵扣时不视为受到伤害
    // 放在所有“防止伤害”技能之后，护甲等价于一段只在受伤时消耗的额外体力
    let armorBroken = 0
    if (amount > 0 && (target.armorPoints ?? 0) > 0) {
        const absorbed = Math.min(target.armorPoints ?? 0, amount)
        target.armorPoints = (target.armorPoints ?? 0) - absorbed
        amount -= absorbed
        if (target.armorPoints === 0) armorBroken = absorbed
        addLog(state, `【${getGeneralName(target)}】的护甲抵消${absorbed}点伤害（剩余护甲 ${target.armorPoints}）`)
        if (amount <= 0) return
    }

    // ── 流矢（曹性）：因此【杀】受到伤害后，目标手牌上限-1（由斩腕恢复）
    if (amount > 0 && attacker && damageCardId && attacker.liushiAttackId === damageCardId) {
        attacker.liushiAttackId = undefined
        target.handLimitPenalty = (target.handLimitPenalty ?? 0) + 1
        target.liushiPenalty = (target.liushiPenalty ?? 0) + 1
        addLog(state, `【${getGeneralName(target)}】因【流矢】手牌上限-1（累计-${target.liushiPenalty}）`)
    }

    // ── 峻攻（高览）：此【杀】造成伤害后，此技能失效直至本回合结束
    if (amount > 0 && attacker && damageCardId && attacker.jungongSlashId === damageCardId) {
        attacker.jungongSlashId = undefined
        attacker.jungongDisabledTurn = state.turnSerial
        addLog(state, `【${getGeneralName(attacker)}】【峻攻】的【杀】造成伤害，此技能失效直至本回合结束`)
    }

    if (amount > 0) {
        addFx(state, {
            kind: 'damage',
            actor: attacker ? state.generals.indexOf(attacker) : undefined,
            targets: [state.generals.indexOf(target)],
            amount,
        })
    }
    target.hp -= amount
    recordDamage(state, attacker, target, amount)
    // 忍戒（神司马懿）：锁定技，受到伤害后获得 X 枚“忍”（X 为伤害值）
    if (amount > 0 && hasSkill(target, 'simayi_shen_renjie')) {
        target.renjieMarks = renjieMarksOf(target) + amount
        addLog(state, `【${getGeneralName(target)}】【忍戒】获得${amount}枚“忍”（共${target.renjieMarks}枚）`)
    }
    // 吴景【流兵②】：标记此牌造成过伤害
    if (damageCardId) {
        const dmgCard = findCardAnywhere(state, damageCardId) ?? virtualCardRegistry.get(damageCardId)
        if (dmgCard) dmgCard.didDamage = true
        // 烬灭（承许攸）：此【杀】造成伤害后，将其手牌弃至与你相同
        const jmIdx = dmgCard?.jinmieUserIndex
        if (jmIdx !== undefined) {
            delete dmgCard!.jinmieUserIndex
            const jmOwner = state.generals[jmIdx]
            if (amount > 0 && jmOwner?.alive && target.alive && target.hp > 0
                && target.hand.length > jmOwner.hand.length) {
                let jmDrop = target.hand.length - jmOwner.hand.length
                addLog(state, `【${getGeneralName(jmOwner)}】【烬灭】令【${getGeneralName(target)}】弃置${jmDrop}张手牌`)
                while (jmDrop-- > 0) {
                    const jmCard = lowValueCard(target)
                    if (!jmCard) break
                    removeCardFromHandOrEquip(state, target, jmCard.id)
                }
            }
        }
    }
    // 抚蛮（马忠）：以此牌造成的伤害令马忠额外摸一张牌
    if (amount > 0 && attacker && opts?.fromSlash && attacker.fumanDamageOwner !== undefined) {
        const fumanOwner = state.generals[attacker.fumanDamageOwner]
        attacker.fumanDamageOwner = undefined
        if (fumanOwner?.alive) {
            const fumanExtra = drawForGeneral(state, fumanOwner, 1)
            fumanOwner.hand.push(...fumanExtra)
            addLog(state, `【${getGeneralName(fumanOwner)}】【抚蛮】此【杀】造成过伤害，额外摸${fumanExtra.length}张牌`)
        }
    }
    // 御策（满宠）：受伤后可展示一张手牌，令来源弃不同类别的牌，否则令其回复1点体力
    if (amount > 0 && target.alive && attacker && attacker !== target && attacker.alive
        && hasSkill(target, 'manchong_yuce') && target.hand.length > 0) {
        const yuceShown = [...target.hand].sort((a, b) => cardKeepValue(a) - cardKeepValue(b))[0]
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(attacker),
            context: {
                skillId: 'manchong_yuce',
                skillName: '御策',
                description: `弃置一张${cardCategoryLabel(yuceShown.category)}以外的牌，或令【${getGeneralName(target)}】回复1点体力`,
                options: [
                    { action: 'discard', label: '弃置一张不同类别的牌' },
                    { action: 'heal', label: `令【${getGeneralName(target)}】回复1点体力` },
                ],
                yuceOwnerIndex: state.generals.indexOf(target),
                yuceCategory: yuceShown.category,
            },
        })
        addLog(state, `【${getGeneralName(target)}】发动【御策】，展示${cardFullName(yuceShown)}`)
    }
    // 评荐（许劭）：受到伤害后也可发动
    if (amount > 0 && target.alive && hasSkill(target, 'xushao_pingjian')) {
        maybePingjian(state, target, 'damage')
    }
    // 辟田（郑浑）：受到伤害后手牌上限+1
    if (amount > 0 && target.alive && hasSkill(target, 'zhenghun_pitian')) {
        target.pitianBonus = (target.pitianBonus ?? 0) + 1
        addLog(state, `【${getGeneralName(target)}】【辟田】手牌上限+1（累计+${target.pitianBonus}）`)
    }
    // 酒诗（界曹植）：受到伤害后，若于受到此伤害时与现在均背面朝上，可翻面
    if (amount > 0) askJiushiAfterDamage(state, target, jiushiFlippedAtDamage)
    // 穿屋（张华）：造成或受到伤害后，失去武将牌上前X个技能直到回合结束，并摸等量牌
    if (amount > 0) {
        for (const cw of [attacker, target]) {
            if (!cw || !cw.alive || !hasSkill(cw, 'zhanghua_chuanwu')) continue
            const cwRange = Math.max(1, cw.equip.weapon?.attackRange ?? 1)
            const cwNative = getGeneralById(cw.generalId)?.skills ?? []
            const cwLost = [...(cw.chuanwuLost ?? [])]
            let cwGained = 0
            for (const s of cwNative) {
                if (cwGained >= cwRange) break
                if (cwLost.includes(s.id) || cw.lostSkills?.includes(s.id)) continue
                cw.lostSkills = [...(cw.lostSkills ?? []), s.id]
                cwLost.push(s.id)
                cwGained++
            }
            if (cwGained > 0) {
                cw.chuanwuLost = cwLost
                cw.chuanwuTurn = state.turnSerial
                const cwDrawn = drawForGeneral(state, cw, cwGained)
                cw.hand.push(...cwDrawn)
                addLog(state, `【${getGeneralName(cw)}】【穿屋】失去${cwGained}个技能直到回合结束，摸${cwDrawn.length}张牌`)
            }
        }
    }
    // 疠火（程普）：标记本次转化【杀】造成过伤害
    if (attacker && attacker.lihuoFirePhase) attacker.lihuoDamaged = true
    // 勇略（韩浩史涣）：视为使用的【杀】已造成伤害
    if (attacker && attacker.yonglueWatchIndex === state.generals.indexOf(target)) {
        attacker.yonglueWatchIndex = undefined
        attacker.yonglueTurn = undefined
    }
    // 奋迅（丁奉）：记录本回合已对其造成过伤害
    if (attacker && attacker.fenxunTargetIndex === state.generals.indexOf(target)) {
        attacker.fenxunDamagedTarget = true
    }
    // 镇胆②（闪赵云）：受到伤害后摸X张牌
    if (target.alive) triggerZhendanDraw(state, target)
    // 绝境（神赵云）：进入濒死状态时摸一张牌
    if (target.hp <= 0) triggerJuejing(state, target, 'enter')
    const atkName = attacker ? getGeneralName(attacker) : '效果'
    const tgtName = getGeneralName(target)
    addLog(state, `【${tgtName}】受到 ${amount} 点伤害，剩余 ${Math.max(0, target.hp)}/${target.maxHp}`)

    // ── 狭援（谋于禁）：此次伤害令其失去全部护甲后，可弃两张手牌令其重新获得失去的护甲
    if (armorBroken > 0 && target.alive) {
        for (const yj of state.generals) {
            if (!yj.alive || yj === target) continue
            if (!hasSkill(yj, 'yujin_mou_xiayuan')) continue
            if (yj.hand.length < 2) continue
            if (yj.xiayuanRound === state.roundState?.roundNumber) continue
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: state.generals.indexOf(yj),
                context: {
                    skillId: 'yujin_mou_xiayuan',
                    skillName: '狭援',
                    description: `弃置两张手牌，令【${tgtName}】重新获得失去的${armorBroken}点护甲`,
                    xiayuanTargetIndex: state.generals.indexOf(target),
                    xiayuanArmor: armorBroken,
                },
            })
            addLog(state, `【${getGeneralName(yj)}】可发动【狭援】`)
        }
    }

    // ── 悲歌（界蔡文姬）：一名角色受到【杀】造成的伤害后，可令其判定
    if (amount > 0 && opts?.fromSlash && target.alive) {
        for (const bg of state.generals) {
            if (!bg.alive || !hasSkill(bg, 'caiwenji_jie_beige')) continue
            if (bg.hand.length === 0 && !Object.values(bg.equip).some(Boolean)) continue
            if (state.deck.length === 0) continue
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: state.generals.indexOf(bg),
                context: {
                    skillId: 'caiwenji_jie_beige',
                    skillName: '悲歌',
                    description: `令【${tgtName}】进行判定，然后你弃置一张牌决定悲歌效果`,
                    beigeOwnerIndex: state.generals.indexOf(bg),
                    beigeVictimIndex: state.generals.indexOf(target),
                    beigeSourceIndex: attacker ? state.generals.indexOf(attacker) : -1,
                },
            })
            addLog(state, `【${getGeneralName(bg)}】可发动【悲歌】`)
        }
    }

    // 酒池（界董卓）：使用【酒】【杀】造成伤害后，本回合崩坏失效
    if (amount > 0 && attacker && hasSkill(attacker, 'dongzhuo_jiuchi') && opts?.fromSlash) {
        attacker.banghuaiDisabledTurn = state.turnSerial
        addLog(state, '【酒池】使本回合【崩坏】失效')
    }

    // ── 耀武（界华雄）：锁定技，受到牌造成的伤害时，红牌由伤害来源摸一张，否则自己摸一张
    if (amount > 0 && target.alive && damageCardId && hasSkill(target, 'huaxiong_yaowu')) {
        const srcCard = findCardAnywhere(state, damageCardId)
        const isRed = !!srcCard && (srcCard.suit === CardSuit.HEART || srcCard.suit === CardSuit.DIAMOND)
        const drawer = isRed ? attacker : target
        if (drawer && drawer.alive) {
            const bonus = drawCards(state, 1)
            drawer.hand.push(...bonus)
            addLog(state, `【${tgtName}】发动【耀武】，【${getGeneralName(drawer)}】摸一张牌`)
        }
    }

    // ── 狂骨（魏延）：对距离1以内的角色造成伤害后，回复1点体力或摸一张牌
    if (amount > 0 && attacker && attacker !== target && attacker.alive
        && hasSkill(attacker, 'weiyan_kuanggu')) {
        const dist = getAttackRange(attacker, target, state.generals).distance
        if (dist <= 1) {
            const times = Math.min(amount, 2)
            for (let ki = 0; ki < times; ki++) {
                state.pendingResponseQueue.unshift({
                    type: ResponseType.SKILL_KUANGGU_CHOICE,
                    targetGeneralIndex: state.generals.indexOf(attacker),
                    context: { targetIndex: state.generals.indexOf(target) },
                })
            }
            addLog(state, `【${getGeneralName(attacker)}】可发动【狂骨】`)
        }
    }

    // ── 智迟（陈宫）：锁定技，回合外受到伤害后，本回合【杀】和普通锦囊牌对其无效
    // 濒死时仍应置位（结算顺序：伤害→濒死→智迟仍生效），故只要求“存活”而不要求“体力>0”
    const targetIdx = state.generals.indexOf(target)
    if (amount > 0 && target.alive && hasSkill(target, 'chengong_zhichi')
        && state.activeGeneralIndex !== targetIdx && state.activeGeneralIndex >= 0) {
        target.zhichiImmuneTurn = state.activeGeneralIndex
        addLog(state, `【${tgtName}】发动【智迟】，本回合【杀】和普通锦囊牌对其无效`)
    }

    // ── 造成/受到伤害后的触发
    triggerExpansionDamageHooks(state, attacker, target, amount, damageCardId, nature, !!opts?.fromSlash)

    // ── 矢北（沮授）：锁定技，受伤后立即结算（本回合第一次受伤回1血，否则失1血）
    // 判据 damageTakenThisTurn 必须在结算之后累加，故此处先判断再累加
    // 若矢北的“失1点体力”使沮授进入濒死，loseHp 已自行入队濒死询问，
    // 需要标记以避免函数末尾重复入队（否则会出现两次濒死询问）
    let dyingHandledByShibei = false
    if (amount > 0 && target.alive && target.hp > 0
        && (hasSkill(target, 'jushou_shibei') || hasSkill(target, 'jushou_jie_shibei'))) {
        triggerShibei(state, target)
        if (target.hp <= 0) dyingHandledByShibei = true
    }

    // ── 被动技能触发：受伤后（仅存活且未濒死时触发）

    // 善断（周处）：回合外受到伤害后，最小可选数值+1（濒死时同样保留）
    if (target.alive) maybeShanduanDamage(state, target)

    if (target.alive && target.hp > 0) {
        // 亢锐（张翼-竞）：本回合首次受伤
        maybeKangrui(state, target, amount)

        // 先著（闪张郃）：此【杀】造成伤害后，可使用本次弃置的牌
        if (attacker && attacker.alive && damageCardId && attacker.xianzhuSlashId === damageCardId
            && attacker.xianzhuDiscardCardId) {
            const xzCardId = attacker.xianzhuDiscardCardId
            attacker.xianzhuSlashId = undefined
            attacker.xianzhuDiscardCardId = undefined
            const xzCard = state.discard.find(c => c.id === xzCardId)
            if (xzCard) {
                state.pendingResponseQueue.push({
                    type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                    targetGeneralIndex: state.generals.indexOf(attacker),
                    context: {
                        skillId: 'shanzhanghe_xianzhu_use',
                        skillName: '先著',
                        description: `是否使用本次弃置的${cardFullName(xzCard)}（对${getGeneralName(target)}）`,
                        xianzhuCardId: xzCard.id,
                        targetIndex: state.generals.indexOf(target),
                    },
                })
            }
        }

        // 利驭（界吕布）：使用【杀】造成伤害后，可获得其区域里的一张牌
        if (amount > 0 && opts?.fromSlash && attacker && attacker !== target && attacker.alive
            && hasSkill(attacker, 'lvbu_jie_liyu') && hasCardInArea(target)) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: state.generals.indexOf(attacker),
                context: {
                    skillId: 'lvbu_jie_liyu', skillName: '利驭',
                    description: `获得【${getGeneralName(target)}】区域里的一张牌；若此牌不为装备牌，其摸一张牌，否则视为你对其指定的另一名其他角色使用一张【决斗】`,
                    liyuTargetIndex: state.generals.indexOf(target),
                },
            })
            addLog(state, `【${getGeneralName(attacker)}】可发动【利驭】`)
        }

        // 奸雄（曹操）：受伤后可选择获得造成伤害的牌；界曹操额外摸一张
        if ((hasSkill(target, 'caocao_jianxiong') || hasSkill(target, 'caocao_jie_jianxiong'))
            && (damageCardId || hasSkill(target, 'caocao_jie_jianxiong'))
            && !isLimitedSkillSpent(target, 'caocao_jie_jianxiong')) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: state.generals.indexOf(target),
                context: {
                    skillId: 'caocao_jianxiong',
                    skillName: '奸雄',
                    description: hasSkill(target, 'caocao_jie_jianxiong')
                        ? '获得造成伤害的牌并摸一张牌'
                        : '获得造成伤害的牌',
                    damageCardId,
                },
            })
            addLog(state, `【${tgtName}】可发动【奸雄】`)
        }

        // 潜龙（曹髦）：受到伤害后，展示牌堆顶三张，获得其中至多已损失体力值数张
        queueQianlongPrompt(state, target)

        // 殚心（界郭皇后）

        // 极略·放逐（神司马懿）：受到伤害后可移去1枚“忍”，令一名其他角色摸X张牌并翻面
        maybeJilueFangzhu(state, target)
        // 评鉴（界许劭）：从“访客”获得的受伤时机技能，本次受伤后失效
        expireXushaoJiePassive(state, target, SkillTrigger.ON_DAMAGE_RECEIVED)

        // 反馈（司马懿）：每受1点伤害可发动一次
        const cangqiOwner = hasSkill(target, 'simayi_jing_cangqi')
        if ((hasSkill(target, 'simayi_fankui') || cangqiOwner) && attacker) {
            const atkCards = attacker.hand.length
            const atkEquips = Object.values(attacker.equip).filter(Boolean).length
            if (atkCards + atkEquips > 0) {
                for (let fi = 0; fi < amount; fi++) {
                    state.pendingResponseQueue.unshift({
                        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                        targetGeneralIndex: state.generals.indexOf(target),
                        context: {
                            skillId: 'simayi_fankui',
                            skillName: cangqiOwner ? '藏器' : '反馈',
                            description: cangqiOwner
                                ? `获得【${getGeneralName(attacker)}】的一张牌并修改一次“矫诏”（第${fi + 1}/${amount}次）`
                                : `获取【${getGeneralName(attacker)}】的一张牌（第${fi + 1}/${amount}次）`,
                            sourceGeneralIndex: state.generals.indexOf(attacker),
                            cangqiUpgrade: cangqiOwner,
                        },
                    })
                }
                addLog(state, `【${tgtName}】可发动【${cangqiOwner ? '藏器' : '反馈'}】（${amount}次）`)
            }
        }

        // 遗计（郭嘉 / 界郭嘉）：每受1点伤害可发动一次
        const yijiSkillId = hasSkill(target, 'guojia_jie_yiji') ? 'guojia_jie_yiji'
            : hasSkill(target, 'guojia_yiji') ? 'guojia_yiji' : undefined
        if (yijiSkillId && state.deck.length > 0) {
            for (let yi = 0; yi < amount; yi++) {
                state.pendingResponseQueue.unshift({
                    type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                    targetGeneralIndex: state.generals.indexOf(target),
                    context: {
                        skillId: yijiSkillId,
                        skillName: '遗计',
                        description: `${yijiSkillId === 'guojia_jie_yiji' ? '摸两张牌并分配' : '观看牌堆顶2张牌并分配'}（第${yi + 1}/${amount}次）`,
                    },
                })
            }
            addLog(state, `【${tgtName}】可发动【遗计】（${amount}次）`)
        }

        // 审时（蒯良蒯越）：阴面——受到其他角色造成的伤害后，观看其手牌并交给其一张牌
        if (attacker && attacker !== target && target.hand.length > 0
            && target.shenshiYin === true && hasSkill(target, 'kuailiang_shenshi')) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: state.generals.indexOf(target),
                context: {
                    skillId: 'kuailiang_shenshi_yin',
                    skillName: '审时',
                    description: `观看【${getGeneralName(attacker)}】的手牌，然后交给其一张牌`,
                    shenshiAttackerIndex: state.generals.indexOf(attacker),
                    candidateCardIds: target.hand.map((c) => c.id),
                },
            })
            addLog(state, `【${tgtName}】可发动【审时】（阴）`)
        }

        // 刚烈（夏侯惇 / 夏侯惇-竞）：每受1点伤害可发动一次
        queueGangliePrompts(state, target, attacker, amount)

        // 忘隙（界李典）：造成或受到 1 点伤害后，可摸两张牌并交给对方一张
        if (attacker && attacker !== target) {
            const wangxiTimes = Math.min(Math.max(1, amount), 3)
            const wangxiOwners = [attacker, target]
                .filter((g) => g.alive && hasSkill(g, 'lidian_wangxi'))
            for (const wxOwner of wangxiOwners) {
                const other = wxOwner === attacker ? target : attacker
                for (let wi = 0; wi < wangxiTimes; wi++) {
                    state.pendingResponseQueue.unshift({
                        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                        targetGeneralIndex: state.generals.indexOf(wxOwner),
                        context: {
                            skillId: 'lidian_wangxi',
                            skillName: '忘隙',
                            description: `摸两张牌，然后交给其一张牌（第${wi + 1}/${wangxiTimes}次）`,
                            otherIndex: state.generals.indexOf(other),
                        },
                    })
                }
                addLog(state, `【${getGeneralName(wxOwner)}】可发动【忘隙】（${wangxiTimes}次）`)
            }
        }

        // 点虎（黄权）：己方角色对拥有“筹进”标记的角色造成伤害后，每回合限两次摸一张牌
        if (attacker && attacker.faction === target.faction) { /* 己方内部伤害不计 */ }
        const dianhuOwner = state.generals.find(g => g.alive && hasSkill(g, 'huangquan_dianhu')
            && g.dianhuTargetIndex === state.generals.indexOf(target))
        if (attacker && dianhuOwner && attacker.faction === dianhuOwner.faction) {
            if (dianhuOwner.dianhuCountTurn !== state.turnSerial) {
                dianhuOwner.dianhuCountTurn = state.turnSerial
                dianhuOwner.dianhuDrawCount = 0
            }
            if ((dianhuOwner.dianhuDrawCount ?? 0) < 2) {
                dianhuOwner.dianhuDrawCount = (dianhuOwner.dianhuDrawCount ?? 0) + 1
                const dianhuDrawn = drawCards(state, 1)
                dianhuOwner.hand.push(...dianhuDrawn)
                addLog(state, `【${getGeneralName(dianhuOwner)}】发动【点虎】，摸一张牌（本回合第${dianhuOwner.dianhuDrawCount}次）`)
            }
        }

        // 智愚（荀攸）：受伤后可摸一张牌，若手牌颜色均相同，伤害来源弃一张手牌
        if (hasSkill(target, 'xunyou_zhiyu')) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: state.generals.indexOf(target),
                context: {
                    skillId: 'xunyou_zhiyu',
                    skillName: '智愚',
                    description: '摸一张牌并展示手牌；若颜色均相同，伤害来源弃一张手牌',
                    attackerIndex: attacker ? state.generals.indexOf(attacker) : -1,
                },
            })
            addLog(state, `【${tgtName}】可发动【智愚】`)
        }

        // 推锋（李通）：每受到1点伤害后可将一张牌置于武将牌上（“锋”）
        if (hasSkill(target, 'litong_tuifeng')
            && (target.hand.length > 0 || Object.values(target.equip).some(Boolean))) {
            const tuifengTimes = Math.min(Math.max(1, amount), 3)
            for (let ti = 0; ti < tuifengTimes; ti++) {
                state.pendingResponseQueue.unshift({
                    type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                    targetGeneralIndex: state.generals.indexOf(target),
                    context: {
                        skillId: 'litong_tuifeng',
                        skillName: '推锋',
                        description: `将一张牌置于武将牌上，称为“锋”（第${ti + 1}/${tuifengTimes}次）`,
                    },
                })
            }
            addLog(state, `【${tgtName}】可发动【推锋】（${tuifengTimes}次）`)
        }

        // 引兵（祖茂）：受到【杀】或【决斗】伤害后，移去一张“引兵”牌，然后摸一张牌
        if (hasSkill(target, 'zumao_yinbing') && (opts?.fromSlash || opts?.fromDuel)
            && (target.generalPile?.length ?? 0) > 0) {
            const removed = target.generalPile!.pop()!
            state.discard.push(removed)
            const drawn = drawCards(state, 1)
            target.hand.push(...drawn)
            addLog(state, `【${tgtName}】【引兵】移去一张“引兵”牌（剩余${target.generalPile!.length}），摸${drawn.length}张牌`)
        }
    }

    // ── 恩怨（法正）：受到1点伤害后，伤害来源选择交给其一张手牌或失去1点体力
    if (amount > 0 && target.alive && attacker && attacker !== target && attacker.alive
        && hasSkill(target, 'fazheng_enyuan') && attacker.hand.length > 0) {
        for (let ei = 0; ei < Math.min(amount, 3); ei++) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: state.generals.indexOf(attacker),
                context: {
                    skillId: 'fazheng_enyuan',
                    skillName: '恩怨',
                    description: `交给【${getGeneralName(target)}】一张手牌，否则失去1点体力`,
                    options: [
                        { action: 'give', label: '交给其一张手牌' },
                        { action: 'loseHp', label: '失去1点体力' },
                    ],
                    enyuanTargetIndex: state.generals.indexOf(target),
                },
            })
        }
    }

    // ══ 造成/受到伤害后的触发 ══
    // 权计（界钟会）：造成或受到1点伤害后，摸一张牌并令当前回合角色将一张手牌置于其武将牌上
    if (amount > 0 && target.alive) {
        const quanjiOwners = [attacker, target].filter(
            (g): g is GeneralInstance => !!g && g.alive && hasSkill(g, 'zhonghui_quanji')
        )
        for (const qj of quanjiOwners) {
            const times = Math.min(amount, 3)
            for (let qi = 0; qi < times; qi++) {
                const qjPayer = getActiveGeneral(state)
                const qjDesc = qjPayer && qjPayer !== qj && qjPayer.alive
                    ? `摸一张牌，然后由【${getGeneralName(qjPayer)}】将一张手牌置于你的武将牌上，称为“权”`
                    : '摸一张牌，然后将一张手牌置于你的武将牌上，称为“权”'
                state.pendingResponseQueue.unshift({
                    type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                    targetGeneralIndex: state.generals.indexOf(qj),
                    context: {
                        skillId: 'zhonghui_quanji',
                        skillName: '权计',
                        description: qjDesc,
                        quanjiTimes: times,
                    },
                })
            }
            addLog(state, `【${getGeneralName(qj)}】可发动【权计】（${times}次）`)
        }

        // 称象（界曹冲）：受到1点伤害后，亮出牌堆顶的牌并获得点数之和不大于13的任意张
        if (hasSkill(target, 'caochong_chengxiang') && state.deck.length > 0) {
            const cxTimes = Math.min(amount, 3)
            for (let ci = 0; ci < cxTimes; ci++) {
                state.pendingResponseQueue.unshift({
                    type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                    targetGeneralIndex: state.generals.indexOf(target),
                    context: {
                        skillId: 'caochong_chengxiang',
                        skillName: '称象',
                        description: `亮出牌堆顶${4 + (target.chengxiangBonus ?? 0)}张牌，获得其中点数之和不大于13的任意张（第${ci + 1}/${cxTimes}次）`,
                    },
                })
            }
            addLog(state, `【${getGeneralName(target)}】可发动【称象】（${cxTimes}次）`)
        }

        // 恢拓（曹叡）：受到伤害后，令一名角色判定，红色回复1点体力，黑色摸X张牌
        if (hasSkill(target, 'caorui_huituo') && state.deck.length > 0 && target.alive) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: state.generals.indexOf(target),
                context: {
                    skillId: 'caorui_huituo',
                    skillName: '恢拓',
                    description: '令一名角色判定：红色其回复1点体力；黑色其摸X张牌',
                    huituoAmount: amount,
                },
            })
            addLog(state, `【${getGeneralName(target)}】可发动【恢拓】`)
        }
    }

    // 伤逝（界张春华）：受伤后手牌数小于已损失的体力值时可以摸牌
    maybeShangshi(state, target)

    // ── 邀名（界全琮）：造成或受到伤害后，每回合限一次，选择一名角色结算
    if (amount > 0 && target.alive) {
        const yaomingUsers = [attacker, target].filter(
            (g): g is GeneralInstance => !!g && g.alive && hasSkill(g, 'quancong_yaoming')
        )
        for (const qc of yaomingUsers) {
            if (qc.yaomingTurn === state.turnSerial) continue
            const qcIdx = state.generals.indexOf(qc)
            // 邀名可选择任意存活角色，包括界全琮自己（手牌数相同时转入“弃一张/摸一张”选择）
            const candidates = state.generals
                .map((g, i) => ({ g, i }))
                .filter(({ g }) => g.alive)
                .map(({ i }) => i)
            if (candidates.length === 0) continue
            qc.yaomingTurn = state.turnSerial
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_CHOOSE_TARGET,
                targetGeneralIndex: qcIdx,
                context: {
                    skillId: 'quancong_yaoming',
                    skillName: '邀名',
                    description: '选择一名角色：其手牌数不少于你则弃其一张牌，不多于你则令其摸一张牌',
                    candidateIndices: candidates,
                },
            })
        }
    }

    // ── 铁索连环：属性伤害传导（受属性伤害后重置，并向其余横置角色传导）
    // 一次伤害只连锁一轮：先把所有横置角色重置，再逐个结算，传导出的伤害不再二次传导
    if ((nature === 'fire' || nature === 'thunder') && target.chained && !opts?.chainTransmit) {
        // 结营（神刘备）取消重置：本角色仍横置，为避免同一伤害反复传导，本次不传导
        if (!tryResetChain(state, target, '铁索连环')) return
        const transmitters = state.generals.filter(g => g.alive && g.chained)
        for (const chainedTarget of transmitters) chainedTarget.chained = false
        for (const chainedTarget of transmitters) {
            addLog(state, `【铁索连环】${nature === 'fire' ? '火焰' : '雷电'}伤害传导至【${getGeneralName(chainedTarget)}】`)
            dealDamage(state, attacker, chainedTarget, amount, damageCardId, { nature, chainTransmit: true })
        }
    }

    // ── 狞恶（界典韦）：一名角色每回合第二次受到伤害后，若受伤者或伤害来源为典韦，摸一张并弃其场上一张牌
    if (amount > 0) {
        target.damageTimesThisTurn = (target.damageTimesThisTurn ?? 0) + 1
        if (target.damageTimesThisTurn === 2) {
            const ningeOwner = [target, attacker].find(
                g => g && g.alive && hasSkill(g, 'dianwei_jie_ninge')
            )
            if (ningeOwner) {
                const drawn = drawCards(state, 1)
                ningeOwner.hand.push(...drawn)
                const slot = (['weapon', 'armor', 'plus_horse', 'minus_horse'] as const)
                    .find(s => target.equip[s])
                let discarded: Card | undefined
                if (slot) {
                    discarded = target.equip[slot]
                    clearEquipSlot(state, target, slot)
                } else if (target.judgeZone.length > 0) {
                    discarded = target.judgeZone.shift()
                }
                if (discarded) {
                    state.discard.push(discarded)
                    if (slot) {
                        triggerXiaoji(state, target)
                        triggerNishou(state, target, discarded)
                    }
                }
                addLog(state, `【${getGeneralName(ningeOwner)}】发动【狞恶】，摸一张牌`
                    + (discarded ? `并弃置【${getGeneralName(target)}】的${cardFullName(discarded)}` : ''))
            }
        }
    }

    if (target.hp <= 0 && !dyingHandledByShibei) {
        // 进入濒死状态 —— 逆时针询问桃
        enterDyingState(state, attacker, target, damageCardId, amount, true, jiushiFlippedAtDamage)
    }

    // 本回合累计受到的伤害（矢北的“第一次受伤”判据在此累加，晚于技能判定）
    target.damageTakenThisTurn = (target.damageTakenThisTurn ?? 0) + Math.max(0, amount)
    // 成章（界曹植）：本局造成与受到的伤害值之和
    target.damageTakenTotal = (target.damageTakenTotal ?? 0) + Math.max(0, amount)
    // 覆斗（谋曹爽）：记录“已对你造成过伤害”的角色，供黑色牌分支判定
    if (amount > 0 && attacker && attacker !== target && attacker.alive
        && hasSkill(target, 'caoshuang_mou_fudou')) {
        const attackerIdx = state.generals.indexOf(attacker)
        const damagedBy = target.fudouDamagedBy ?? []
        if (attackerIdx >= 0 && !damagedBy.includes(attackerIdx)) {
            target.fudouDamagedBy = [...damagedBy, attackerIdx]
        }
    }
    // 本阶段的伤害总量（佐定判定）与伤害来源的累计伤害（急攻 / 狂骨等）
    state.damageThisActionPhase = (state.damageThisActionPhase ?? 0) + Math.max(0, amount)
    if (attacker && attacker !== target) {
        attacker.damageDealtThisTurn = (attacker.damageDealtThisTurn ?? 0) + Math.max(0, amount)
        attacker.damageDealtTotal = (attacker.damageDealtTotal ?? 0) + Math.max(0, amount)
    }
    // 侻失（彭羕）：标记本次伤害牌已造成伤害
    if (amount > 0 && damageCardId) {
        const tuishiCard = findCardAnywhere(state, damageCardId) ?? virtualCardRegistry.get(damageCardId)
        if (tuishiCard?.__tuishiPending) tuishiCard.__tuishiHit = true
    }
    if (amount > 0) {
        // 金烬：记录下次受伤的回合，该回合结束时归还移出牌与技能
        if ((target.jinjinCards?.length ?? 0) > 0 && target.jinjinReturnArmed === undefined) {
            target.jinjinReturnArmed = state.turnSerial
        }
        // 四论：受到伤害后
        maybeSilunDamage(state, target)
        // 贤膺：受到伤害后
        maybeXianyingDamage(state, target)
    }
}


/**
 * 濒死处理：从濒死者开始逆时针询问每个角色是否使用桃
 * 简化实现：自动检查所有角色手中的桃
 * TODO: 完整实现需要异步响应链
 */
function enterDyingState(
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

    // 涅槃（谋庞统）：限定技，濒死时弃置区域内所有牌，摸两张，体力回复至2，复原武将牌并修改【连环】
    if (target.alive && hasSkill(target, 'pangtong_niepan') && !target.usedLimitedSkills.includes('pangtong_niepan')) {
        const removed: Card[] = [...target.hand]
        const lostEquips: Card[] = []
        target.hand = []
        for (const slot of Object.values(EquipSlot)) {
            if (!target.equip[slot]) continue
            const eq = target.equip[slot]!
            removed.push(eq)
            lostEquips.push(eq)
            clearEquipSlot(state, target, slot)
            triggerXiaoji(state, target)
        }
        removed.push(...target.judgeZone.splice(0))
        state.discard.push(...removed)
        for (const eq of lostEquips) triggerNishou(state, target, eq)
        target.usedLimitedSkills.push('pangtong_niepan')
        target.flipped = false
        target.chained = false
        target.hp = 2
        target.lianhuanModified = true
        const npDrawn = drawCards(state, 2)
        target.hand.push(...npDrawn)
        addLog(state, `【${tgtName}】发动【涅槃】，弃置${removed.length}张牌，回复至2点体力并摸${npDrawn.length}张牌，修改【连环】`)
        return
    }

    addLog(state, `【${tgtName}】进入濒死状态！`)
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

    addLog(state, `请【${getGeneralName(state.generals[firstAskerIdx])}】选择是否使用【桃】救援【${tgtName}】`)

    // 酒诗①（界曹植）：濒死需要【酒】时，若正面朝上可翻面视为使用【酒】
    askJiushiDyingWine(state, target)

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
}


/**
 * 从濒死被救活后触发受伤被动技能（遗计/奸雄/反馈/刚烈）
 * 在 dealDamage 中 target.hp <= 0 时被动不触发，被救后在此补充触发
 */
/** 刚烈（夏侯惇 / 夏侯惇-竞）：受伤后排队发动；竞版令任意敌方角色判定，不要求伤害来源 */
function queueGangliePrompts(
    state: GameState,
    target: GeneralInstance,
    attacker: GeneralInstance | null | undefined,
    amount: number,
): void {
    if (!target.alive || state.deck.length === 0) return
    const tgtName = getGeneralName(target)
    if (hasSkill(target, 'xiahoudun_jing_ganglie')) {
        const hasEnemy = state.generals.some(g => g.alive && g.faction !== target.faction)
        if (!hasEnemy) return
        // 文本为“当你受到伤害后”：按伤害事件发动一次，不按点数拆成多次
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(target),
            context: {
                skillId: 'xiahoudun_jing_ganglie',
                skillName: '刚烈',
                description: '令一名敌方角色判定，非♥则其弃2张手牌或受1点伤害',
            },
        })
        addLog(state, `【${tgtName}】可发动【刚烈】`)
        return
    }
    if (!attacker || !hasSkill(target, 'xiahoudun_ganglie')) return
    for (let gi = 0; gi < amount; gi++) {
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(target),
            context: {
                skillId: 'xiahoudun_ganglie',
                skillName: '刚烈',
                description: `判定，非♥则来源弃2牌或受1伤（第${gi + 1}/${amount}次）`,
                attackerGeneralIndex: state.generals.indexOf(attacker),
            },
        })
    }
    addLog(state, `【${tgtName}】可发动【刚烈】（${amount}次）`)
}


/** 潜龙（曹髦）：受到伤害后，展示牌堆顶三张，获得其中至多已损失体力值数张 */
function queueQianlongPrompt(state: GameState, target: GeneralInstance): void {
    if (!hasSkill(target, 'caomao_qianlong') || state.deck.length === 0) return
    const lost = Math.max(0, target.maxHp - target.hp)
    if (lost <= 0) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(target),
        context: {
            skillId: 'caomao_qianlong', skillName: '潜龙',
            description: `展示牌堆顶三张，获得其中至多${lost}张`,
            qianlongMax: lost,
        },
    })
    addLog(state, `【${getGeneralName(target)}】可发动【潜龙】`)
}

/** 处理角色死亡：弃置所有牌、击杀奖励 */
function handleDeath(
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

    // 断肠（界蔡文姬）：死亡时你指定一名角色，其选择失去一个武将技能；优先敌方能力最强者
    if (hasSkill(target, 'caiwenji_jie_duanchang')) {
        const dcPower = (g: GeneralInstance): number => {
            const def = getGeneralById(g.generalId)
            if (!def) return 0
            const t = traitsOf(def)
            return t.offense + t.control + t.support + t.tempo + t.survive * 0.5 - t.fragile * 0.5
        }
        // 断肠只在还有敌方角色时发生（敌方全灭即游戏结束），所以只从敌方里选能力最强者
        const dcVictim = state.generals
            .filter(g => g.alive && g !== target && g.faction !== target.faction)
            .sort((a, b) => dcPower(b) - dcPower(a))[0]
        if (dcVictim) {
            const dcLost = dcVictim.lostSkills ?? []
            const dcOptions = (getGeneralById(dcVictim.generalId)?.skills ?? [])
                .filter(s => s.type !== SkillType.LOCKED && s.type !== SkillType.LIMITED
                    && s.type !== SkillType.AWAKENED && !dcLost.includes(s.id))
                .map(s => ({ action: s.id, label: `失去【${s.name}】` }))
            if (dcOptions.length > 0) {
                state.pendingResponseQueue.push({
                    type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                    targetGeneralIndex: state.generals.indexOf(dcVictim),
                    context: {
                        skillId: 'caiwenji_jie_duanchang', skillName: '断肠',
                        description: `【${tgtName}】的【断肠】：选择失去一个武将技能`,
                        options: dcOptions,
                    },
                })
                addLog(state, `【${tgtName}】【断肠】：【${getGeneralName(dcVictim)}】选择失去一个技能`)
            }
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

/** 清俭（界夏侯惇）：摸牌阶段外获得牌后，可将一张牌交给其他角色，当前回合角色手牌上限+1 */
function triggerQingjian(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, 'xiahoudun_qingjian')) return
    if (state.generals[state.activeGeneralIndex] !== general) return
    if (state.turnPhase === TurnPhase.DRAW) return
    if (general.skillsUsedThisTurn.includes('xiahoudun_qingjian')) return
    if (general.hand.length === 0) return
    const friend = state.generals
        .filter(o => o !== general && o.alive && o.faction === general.faction)
        .sort((a, b) => a.hand.length - b.hand.length)[0]
    if (!friend) return
    const gift = [...general.hand].sort((a, b) => (a.value ?? 0) - (b.value ?? 0))[0]
    askSkill(state, general, 'xiahoudun_qingjian', '清俭',
        `将${cardFullName(gift)}交给【${getGeneralName(friend)}】，当前回合角色本回合手牌上限+1`,
        { qingjianCardId: gift.id, qingjianTargetIndex: state.generals.indexOf(friend) })
}


/** 询问是否发动一个可选技能（immediate=true 时插到队首） */
function askSkill(
    state: GameState,
    general: GeneralInstance,
    skillId: string,
    skillName: string,
    description: string,
    extra: Record<string, unknown> = {},
    immediate = true,
): void {
    // 开局技能规则：同一技能每回合至多发动五次，达到上限后不再询问
    if (!consumeSkillUse(state, general, skillId)) return
    const pending: PendingResponse = {
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: { skillId, skillName, description, ...extra },
    }
    if (immediate) state.pendingResponseQueue.unshift(pending)
    else state.pendingResponseQueue.push(pending)
}


function askChooseTarget(
    state: GameState,
    general: GeneralInstance,
    skillId: string,
    skillName: string,
    description: string,
    candidateIndices: number[],
    extra: Record<string, unknown> = {},
): void {
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: { skillId, skillName, description, candidateIndices, ...extra },
    })
}

/** 倾袭（界曹休）：使用【杀】时，令所有目标分别选择弃牌或令此【杀】伤害+1 */
function maybeJieQingxiOnUse(
    state: GameState,
    attacker: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
): void {
    if (!hasSkill(attacker, 'caoxiu_jie_qingxi')) return
    const targetIndices = targets.filter(t => t.alive).map(t => state.generals.indexOf(t))
    if (targetIndices.length === 0) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(attacker),
        context: {
            skillId: 'caoxiu_jie_qingxi_use',
            skillName: '倾袭',
            description: '令所有目标分别选择：弃置你攻击范围张牌，或令此【杀】伤害+1',
            options: [
                { action: 'activate', label: '发动倾袭' },
                { action: 'decline', label: '不发动' },
            ],
            qingxiJieAttackerIndex: state.generals.indexOf(attacker),
            qingxiCardId: card.id,
            qingxiTargetIndices: targetIndices,
            qingxiHasWeapon: !!attacker.equip[EquipSlot.WEAPON],
        },
    })
    addLog(state, `【${getGeneralName(attacker)}】可发动【倾袭】`)
}

/** 伤害结算后的技能触发 */
function triggerExpansionDamageHooks(
    state: GameState,
    attacker: GeneralInstance | null,
    target: GeneralInstance,
    amount: number,
    damageCardId: string | undefined,
    nature: 'normal' | 'fire' | 'thunder',
    fromSlash: boolean,
): void {
    if (amount <= 0) return
    const targetIdx = state.generals.indexOf(target)
    // 双雄②（界颜良文丑）：记录本回合对你造成伤害的牌
    if (target.alive && damageCardId && hasSkill(target, 'yanliang_shuangxiong')) {
        target.damagedCardIds = [...(target.damagedCardIds ?? []), damageCardId]
    }
    // 虎啸（关银屏）：对一名角色造成火焰伤害后，其摸一张牌，本回合你对其使用牌无次数限制
    if (attacker && attacker.alive && attacker !== target && hasSkill(attacker, 'guanyinping_huxiao')
        && nature === 'fire') {
        const drawn = drawForGeneral(state, target, 1)
        target.hand.push(...drawn)
        attacker.unlimitedTargetIndex = targetIdx
        addLog(state, `【${getGeneralName(attacker)}】发动【虎啸】，【${getGeneralName(target)}】摸一张牌`)
    }
    // 烈刃（界祝融）：使用【杀】造成伤害后，可与其拼点
    if (attacker && attacker.alive && attacker !== target && fromSlash && target.alive
        && hasSkill(attacker, 'zhurong_lierend')) {
        askSkill(state, attacker, 'zhurong_lierend', '烈刃',
            `与【${getGeneralName(target)}】拼点，赢则获得其一张牌`,
            { lierendTargetIndex: targetIdx })
    }
    // 慨公（骥李典）：对他人造成伤害后，或受到他人造成的伤害后
    if (attacker && attacker !== target) {
        triggerKaigong(state, attacker, targetIdx)
        triggerKaigong(state, target, state.generals.indexOf(attacker))
    }
    // 节命（界荀彧）：受到1点伤害后，选择一项：①令一名角色摸X张，然后其将手牌弃置至X张；②令一名角色摸两张，然后若其手牌数小于体力上限，你可以摸一张（X为其体力上限，至多5）
    if (target.alive && hasSkill(target, 'xunyu_jieming')) {
        const candidates = state.generals
            .map((g, i) => ({ g, i }))
            .filter(({ g }) => g.alive)
            .map(({ i }) => i)
        if (candidates.length > 0) {
            askSkill(state, target, 'xunyu_jieming', '节命',
                '选择一项：1.令一名角色摸X张，然后其将手牌弃置至X张；2.令一名角色摸两张，然后若其手牌数小于体力上限，你可以摸一张（X为其体力上限，至多5）',
                {
                    jiemingCandidates: candidates,
                    options: [
                        { action: 'mode1', label: '选项1：摸X张，然后弃至X张' },
                        { action: 'mode2', label: '选项2：摸两张，然后可能摸一张' },
                    ],
                }, false)
        }
    }
    // ── 受伤后的技能触发 ──
    if (target.alive) {
        // 筹策（戏志才）：受到1点伤害后判定
        if (hasSkill(target, 'xizhicai_chouce')) {
            askSkill(state, target, 'xizhicai_chouce', '筹策',
                '进行一次判定：黑色你弃置一名角色区域里的一张牌；红色你令一名角色摸一张牌', {}, false)
        }
        // 贲育（程昱）
        if (hasSkill(target, 'chengyu_benyu') && attacker) {
            const byX = attacker.hand.length
            if (target.hand.length < byX) {
                askSkill(state, target, 'chengyu_benyu_draw', '贲育',
                    `将手牌摸至${Math.min(5, byX)}张（至多摸五张）`, { benyuX: byX }, false)
            } else if (target.hand.length > byX) {
                askSkill(state, target, 'chengyu_benyu_discard', '贲育',
                    `弃置至少${byX + 1}张手牌，对【${getGeneralName(attacker)}】造成1点伤害`,
                    { benyuX: byX, benyuSourceIndex: state.generals.indexOf(attacker) }, false)
            }
        }
        // 先辅（戏志才）
        triggerXianfuDamage(state, target, amount)
    }
    // 毅谋（鲍信）
    triggerYimou(state, target)
    // 族陈群 / 族陈泰：革制 / 明典 / 奋剑 / 士则
    handleZuDamageHooks(state, attacker, target, amount, damageCardId)
    // 族钟会 / 族钟毓：挟术 / 惶汗
    handleZhongshiDamageHooks(state, attacker, target, amount, damageCardId)
    // 探锋（族陆景）：造成伤害后按装备数差摸牌
    maybeTanfengDamage(state, attacker, target, damageCardId)
}


/** 伤逝（界张春华）：手牌数小于已损失的体力值时，可以将手牌摸至该值 */
function maybeShangshi(state: GameState, general: GeneralInstance): boolean {
    if (!general.alive || !hasSkill(general, 'zhangchunhua_shangshi')) return false
    const lost = general.maxHp - general.hp
    if (lost <= 0 || general.hand.length >= lost) return false
    const idx = indexOfGeneral(state, general)
    // 已经在等待同一个询问时不重复压入
    if (state.pendingResponseQueue.some(p => p.targetGeneralIndex === idx
        && pendingCtx(p).skillId === 'zhangchunhua_shangshi')) return false
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: idx,
        context: {
            skillId: 'zhangchunhua_shangshi',
            skillName: '伤逝',
            description: `将手牌摸至${lost}张（X为你已损失的体力值）`,
            shangshiTarget: lost,
        },
    })
    return true
}

// ── 鲍信 ──────────────────────────────────────────────

/** 毅谋（鲍信）：一名角色受到伤害后，距离1以内可令其执行一项 */
export function triggerYimou(state: GameState, damaged: GeneralInstance): void {
    for (const owner of state.generals) {
        if (!owner.alive) continue
        if (!hasSkill(owner, 'baoxin_yimou')) continue
        if (getAttackRange(owner, damaged, state.generals).distance > 1) continue
        askSkill(state, owner, 'baoxin_yimou', '毅谋',
            `令【${getGeneralName(damaged)}】选择一项：1.从牌堆中获得一张【杀】；2.将一张手牌交给另一名角色，然后摸一张牌`,
            {
                yimouTargetIndex: indexOfGeneral(state, damaged),
                options: [
                    { action: 'gainSlash', label: `其从牌堆中获得一张【杀】` },
                    { action: 'giveDraw', label: '其将一张手牌交给另一名角色，然后摸一张牌' },
                ],
            }, false)
        addLog(state, `【${getGeneralName(owner)}】可发动【毅谋】`)
    }
}


/** 先辅：目标受到伤害后 */
export function triggerXianfuDamage(state: GameState, damaged: GeneralInstance, amount: number): void {
    for (const owner of state.generals) {
        if (!owner.alive || owner === damaged) continue
        if (!hasSkill(owner, 'xizhicai_xianfu')) continue
        if (owner.xianfuIndex !== indexOfGeneral(state, damaged)) continue
        addLog(state, `【${getGeneralName(owner)}】【先辅】：【${getGeneralName(damaged)}】受到${amount}点伤害，其失去等量体力`)
        loseHp(state, owner, amount)
    }
}



/** 焚心（灵雎）：被你杀死的角色亮出身份牌前，可获得其武将牌上的技能 */
export function triggerLingjuFenxin(
    state: GameState,
    killer: GeneralInstance | null,
    dead: GeneralInstance,
): void {
    if (!killer || killer === dead || !killer.alive) return
    if (!hasSkill(killer, 'lingju_fenxin')) return
    if (killer.fenxinGained) return
    const skip = ['limited', 'awakened', 'mission', 'lord']
    const usable = (getGeneralById(dead.generalId)?.skills ?? [])
        .filter(s => !skip.includes(String(s.type)))
        .filter(s => !(killer.acquiredSkills ?? []).includes(s.id))
    if (usable.length === 0) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(killer),
        context: {
            skillId: 'lingju_fenxin', skillName: '焚心',
            description: `获得【${getGeneralName(dead)}】的技能：${usable.map(s => s.name).join('、')}`,
            fenxinDeadIndex: state.generals.indexOf(dead),
        },
    })
    addLog(state, `【${getGeneralName(killer)}】可发动【焚心】`)
}


/**
 * 激昂②（界孙策）：每回合首次有【决斗】或红色【杀】因弃置进入弃牌堆后，
 * 孙策可失去1点体力并获得之
 */
export function triggerJiangJieDiscard(state: GameState, cards: Card[]): void {
    const target = cards.find(c => c.name === TrickCardName.DUEL
        || (c.name === BasicCardName.ATTACK
            && (c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND)))
    if (!target) return
    if (!state.discard.some(c => c.id === target.id)) return
    for (const owner of state.generals) {
        if (!owner.alive || owner.generalId !== 'sunce_jie') continue
        if (!hasSkill(owner, 'sunce_jie_jiang')) continue
        if (owner.jiangJieTurn !== undefined && owner.jiangJieTurn === state.turnSerial) continue
        owner.jiangJieTurn = state.turnSerial
        askSkill(state, owner, 'sunce_jiang_jie', '激昂',
            `失去1点体力，获得${cardFullName(target)}`,
            { jiangJieCardId: target.id })
        addLog(state, `【${getGeneralName(owner)}】可发动【激昂】获得${cardFullName(target)}`)
    }
}


/**
 * 纵玄（界虞翻）：你距离 1 以内角色的牌每回合第一次因弃置而置入弃牌堆时，
 * 可以将其中任意张牌置于牌堆顶。cards 必须已经进入 state.discard。
 */
/** 秉壹（界顾雍）：每阶段限一次，你的牌因弃置置入弃牌堆后，展示手牌，颜色均相同则你与至多X名角色各摸一张 */
function maybeBingyiDiscard(state: GameState, discarder: GeneralInstance): void {
    if (!hasSkill(discarder, 'guyong_jie_bingyi')) return
    if (discarder.hand.length === 0) return
    const phaseKey = `${state.turnSerial}:${state.turnPhase}`
    if (discarder.bingyiPhaseKey === phaseKey) return
    const allRed = discarder.hand.every(c => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND)
    const allBlack = discarder.hand.every(c => c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB)
    if (!allRed && !allBlack) return
    const ownerIdx = state.generals.indexOf(discarder)
    const existing = state.pendingResponseQueue.find((p) => p.type === ResponseType.SKILL_CHOOSE_TARGET
        && pendingCtx(p).skillId === 'guyong_jie_bingyi')
    if (existing) return
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== ownerIdx)
        .map(({ i }) => i)
    addLog(state, `【${getGeneralName(discarder)}】展示手牌（颜色均相同），可发动【秉壹】`)
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: ownerIdx,
        context: {
            skillId: 'guyong_jie_bingyi',
            skillName: '秉壹',
            description: `你与至多 ${discarder.hand.length} 名角色各摸一张牌`,
            candidateIndices: candidates,
            multi: true,
            maxPicks: discarder.hand.length,
            bingyiDiscardPhase: state.turnPhase === TurnPhase.DISCARD
                && state.activeGeneralIndex === ownerIdx,
            bingyiPhaseKey: phaseKey,
        },
    })
}


export function maybeZongxuan(state: GameState, discarder: GeneralInstance | undefined, cards: Card[]): void {
    if (!discarder || cards.length === 0) return
    const ids = cards.filter((c) => state.discard.some((d) => d.id === c.id)).map((c) => c.id)
    if (ids.length === 0) return
    const discarderIdx = state.generals.indexOf(discarder)
    if (discarderIdx < 0) return
    maybeBingyiDiscard(state, discarder)
    for (const [idx, owner] of state.generals.entries()) {
        const zongxuanId = hasSkill(owner, 'yufan_jie_zongxuan') ? 'yufan_jie_zongxuan'
            : hasSkill(owner, 'yufan_zongxuan') ? 'yufan_zongxuan' : undefined
        if (!owner.alive || !zongxuanId) continue
        const isJieYufan = zongxuanId === 'yufan_jie_zongxuan'
        if (!isJieYufan && idx !== discarderIdx) continue
        if (isJieYufan) {
            // 界虞翻：距离 1 以内（含自己）的角色每回合第一次因弃置进弃牌堆时才询问
            if (getAttackRange(owner, discarder, state.generals).distance > 1) continue
            const turn = state.turnSerial ?? 0
            const asked = owner.zongxuanAskedTurns ?? {}
            if (asked[discarderIdx] === turn) continue
            owner.zongxuanAskedTurns = { ...asked, [discarderIdx]: turn }
        }
        const existing = state.pendingResponseQueue.find((p) => p.type === ResponseType.SKILL_PICK_CARD
            && pendingCtx(p).skillId === zongxuanId && p.targetGeneralIndex === idx)
        if (existing) {
            const ctx = pendingCtx(existing)
            const merged: string[] = [...new Set([...(ctx.candidateCardIds ?? []), ...ids])]
            ctx.candidateCardIds = merged
            ctx.count = merged.length
            continue
        }
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_PICK_CARD,
            targetGeneralIndex: idx,
            context: {
                skillId: zongxuanId,
                skillName: '纵玄',
                description: '将其中任意张牌置于牌堆顶',
                candidateCardIds: [...ids],
                count: ids.length,
            },
        })
        addLog(state, `【${getGeneralName(owner)}】可发动【纵玄】`)
    }
}


/** 绝境（神赵云）：进入/脱离濒死状态时摸一张牌 */
export function triggerJuejing(state: GameState, general: GeneralInstance, phase: 'enter' | 'leave'): void {
    if (!general.alive || !hasSkill(general, 'shenzhaoyun_juejing')) return
    if (phase === 'enter') {
        if (general.juejingDying) return
        general.juejingDying = true
    } else {
        if (!general.juejingDying) return
        general.juejingDying = false
    }
    const drawn = drawForGeneral(state, general, 1)
    general.hand.push(...drawn)
    addLog(state, `【${getGeneralName(general)}】发动【绝境】，摸${drawn.length}张牌`)
}


/** 镇胆②（闪赵云）：受伤后或轮末摸X张牌，然后本轮此技能失效 */
export function triggerZhendanDraw(state: GameState, general: GeneralInstance): void {
    const round = state.roundState?.roundNumber ?? 0
    if (!general.alive) return
    if (skillBlockedReason(general, 'shanzhaoyun_zhendan', { roundNumber: round })) return
    if (state.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'shanzhaoyun_zhendan_draw')) return
    const x = Math.max(1, Math.min(5, state.roundState?.turnsThisRound ?? 1))
    askSkill(state, general, 'shanzhaoyun_zhendan_draw', '镇胆',
        `摸${x}张牌，然后本轮此技能失效`, { zhendanDrawCount: x }, false)
    addLog(state, `【${getGeneralName(general)}】可发动【镇胆】摸牌`)
}


/** 宽释的伤害防止（dealDamage 前置检查） */
export function checkKuanshiPrevent(state: GameState, target: GeneralInstance, amount: number): boolean {
    const srcIdx = target.kuanshiSourceIndex
    if (srcIdx === undefined || amount <= 1) return false
    target.kuanshiSourceIndex = undefined
    const src = state.generals[srcIdx]
    if (src?.alive) src.skipDrawNextTurn = true
    addLog(state, `【宽释】防止了【${getGeneralName(target)}】受到的${amount}点伤害`
        + (src?.alive ? `，【${getGeneralName(src)}】将跳过下个摸牌阶段` : ''))
    return true
}

// ── SP蔡文姬 ──────────────────────────────────────────

/** 陈情（SP蔡文姬）：一名角色进入濒死状态时 */
export function triggerChenqing(state: GameState, dying: GeneralInstance): void {
    const round = state.roundState?.roundNumber ?? 0
    const dyingIdx = indexOfGeneral(state, dying)
    for (const owner of state.generals) {
        if (!owner.alive || owner === dying) continue
        if (!hasSkill(owner, 'caiwenji_sp_chenqing')) continue
        if (owner.chenqingRound === round) continue
        const others = expAliveIdx(state, g => g !== owner && indexOfGeneral(state, g) !== dyingIdx)
        if (others.length === 0) continue
        askSkill(state, owner, 'caiwenji_sp_chenqing', '陈情',
            '令另一名其他角色摸四张牌并弃置四张牌，若其弃置的牌花色均不相同，其视为对濒死角色使用一张【桃】',
            { chenqingDyingIndex: dyingIdx })
        addLog(state, `【${getGeneralName(owner)}】可发动【陈情】`)
    }
}

/** 善断①：回合外受到伤害后，最小的可选数值+1（至多9） */
export function maybeShanduanDamage(state: GameState, target: GeneralInstance): void {
    if (!hasSkill(target, 'zhouchu_shanduan')) return
    if (state.activeGeneralIndex === state.generals.indexOf(target)) return
    const values = target.shanduanValues ?? (target.shanduanValues = [1, 2, 3, 4])
    let pick = -1
    for (let i = 0; i < values.length; i++) {
        if (values[i] >= 9) continue
        if (pick < 0 || values[i] < values[pick]) pick = i
    }
    if (pick < 0) return
    values[pick] += 1
    addLog(state, `【${getGeneralName(target)}】【善断】可选数值变为 ${values.join('/')}`)
}


/** 怀远②：死亡时把“以此法增加的加值”交给一名其他角色 */
export function maybeHuaiyuanDeathTransfer(state: GameState, dead: GeneralInstance): void {
    if (!hasSkill(dead, 'yanghu_huaiyuan')) return
    const n1 = dead.huaiyuanHandLimit ?? 0
    const n2 = dead.huaiyuanRange ?? 0
    if (n1 <= 0 && n2 <= 0) return
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && g !== dead)
        .map(({ i }) => i)
    if (candidates.length === 0) return
    const parts: string[] = []
    if (n1 > 0) parts.push(`手牌上限+${n1}`)
    if (n2 > 0) parts.push(`攻击范围+${n2}`)
    askChooseTarget(state, dead, 'yanghu_huaiyuan_die', '怀远',
        `令一名其他角色获得你以此法增加的${parts.join('、')}`, candidates)
    addLog(state, `【${getGeneralName(dead)}】的【怀远】可将${parts.join('、')}交给一名其他角色`)
}


/** 卫戍②：自己的弃牌阶段外，弃置牌后弃置一名其他角色的一张牌 */
export function maybeWeishuDiscard(state: GameState, owner: GeneralInstance): void {
    if (!owner.alive || !hasSkill(owner, 'yanghu_weishu') || owner.weishuBusy) return
    if (state.activeGeneralIndex === state.generals.indexOf(owner)
        && state.turnPhase === TurnPhase.DISCARD) return
    const selfIdx = state.generals.indexOf(owner)
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== selfIdx
            && (g.hand.length > 0 || Object.values(g.equip).some(Boolean)))
        .map(({ i }) => i)
    if (candidates.length === 0) return
    askChooseTarget(state, owner, 'yanghu_weishu_discard', '卫戍', '弃置一名其他角色的一张牌', candidates)
    addLog(state, `【${getGeneralName(owner)}】【卫戍】`)
}


/** 落英（界曹植）：其他角色的牌因判定或弃置置入弃牌堆后，询问是否获得 */
export function askLuoying(state: GameState, cards: Card[], owner: GeneralInstance | null): void {
    const inPile = cards.filter((c) => state.discard.includes(c))
    if (inPile.length === 0) return
    const ids = inPile.map((c) => c.id)
    for (const g of state.generals) {
        if (!g.alive || g === owner) continue
        if (!hasSkill(g, 'caozhi_jie_luoying')) continue
        if (isSkillSuppressedByWansha(state, g)) continue
        const gIdx = state.generals.indexOf(g)
        // 同一批牌已在询问中就不重复入队
        const dup = state.pendingResponseQueue.some((p) => p.targetGeneralIndex === gIdx
            && pendingCtx(p).skillId === 'caozhi_jie_luoying'
            && ids.every((id) => (pendingCtx(p).luoyingCardIds ?? []).includes(id)))
        if (dup) continue
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: gIdx,
            context: {
                skillId: 'caozhi_jie_luoying',
                skillName: '落英',
                description: `获得${inPile.map((c) => cardFullName(c)).join('、')}`,
                luoyingCardIds: ids.slice(),
            },
        })
        addLog(state, `【${getGeneralName(g)}】可发动【落英】获得${ids.length}张牌`)
    }
}


/** 酒诗②：受到伤害后，若受伤时与现在均背面朝上，可翻面 */
function askJiushiAfterDamage(state: GameState, target: GeneralInstance, flippedAtDamage: boolean): void {
    if (!target.alive || target.hp <= 0) return
    if (!target.flipped || !flippedAtDamage) return
    if (!hasSkill(target, 'caozhi_jie_jiushi')) return
    const tIdx = state.generals.indexOf(target)
    if (state.pendingResponseQueue.some((p) => p.targetGeneralIndex === tIdx
        && pendingCtx(p).skillId === 'caozhi_jie_jiushi_flip')) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: tIdx,
        context: {
            skillId: 'caozhi_jie_jiushi_flip',
            skillName: '酒诗',
            description: target.jiushiModified ? '翻面' : '翻面并从牌堆随机获得一张锦囊牌',
        },
    })
    addLog(state, `【${getGeneralName(target)}】可发动【酒诗】翻面`)
}


/** 酒诗①：濒死需要【酒】时，若正面朝上可翻面视为使用【酒】 */
function askJiushiDyingWine(state: GameState, dying: GeneralInstance): void {
    if (dying.flipped || !hasSkill(dying, 'caozhi_jie_jiushi')) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(dying),
        context: {
            skillId: 'caozhi_jie_jiushi_wine',
            skillName: '酒诗',
            description: '翻面，视为使用一张【酒】',
        },
    })
    addLog(state, `【${getGeneralName(dying)}】可发动【酒诗】翻面视为使用一张【酒】`)
}

// ── 革制（族陈群）──

function maybeGezhi(state: GameState, victim: GeneralInstance, source: GeneralInstance | null): void {
    if (!victim?.alive || !source?.alive) return
    for (const owner of state.generals) {
        if (!owner.alive || !hasSkill(owner, 'chenqun_zu_gezhi')) continue
        if (owner.gezhiTurn === state.turnSerial) continue
        if (owner === source) continue
        if (victim !== owner && !getAttackRange(owner, victim, state.generals).inRange) continue
        if (!hasCardInArea(owner) || !hasCardInArea(source)) continue
        if (state.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'chenqun_zu_gezhi')) continue
        askSkill(state, owner, 'chenqun_zu_gezhi', '革制',
            `弃置你与【${getGeneralName(source)}】各一张牌，且可分配这些牌`,
            { gezhiSourceIndex: state.generals.indexOf(source) }, false)
    }
}


// ── 明典（族陈群）──

function mingdianAvailableNames(state: GameState, owner: GeneralInstance): string[] {
    const round = currentRound(state)
    const used = owner.mingdianRound === round ? (owner.mingdianNames ?? []) : []
    return used
}


function mingdianCandidates(state: GameState, owner: GeneralInstance): Card[] {
    const used = mingdianAvailableNames(state, owner)
    const seen = new Set<string>()
    return owner.hand.filter((c) => {
        if (c.category !== CardCategory.BASIC) return false
        const name = String(c.name)
        if (used.includes(name) || seen.has(name)) return false
        seen.add(name)
        return true
    })
}


/** 族陈群 / 族陈泰：伤害结算后的触发 */
function handleZuDamageHooks(
    state: GameState,
    attacker: GeneralInstance | null,
    target: GeneralInstance,
    amount: number,
    damageCardId: string | undefined,
): void {
    if (amount <= 0) return
    if (target.alive && hasSkill(target, 'chenqun_zu_mingdian')
        && mingdianCandidates(state, target).length > 0) {
        askSkill(state, target, 'chenqun_zu_mingdian', '明典',
            '重铸任意张基本牌（每轮每个牌名限一次）', {}, false)
    }
    maybeGezhi(state, target, attacker)
    if (attacker?.fenjianCardId && damageCardId === attacker.fenjianCardId) {
        attacker.fenjianRangePenalty = (attacker.fenjianRangePenalty ?? 0) + 1
        attacker.fenjianCardId = undefined
        addLog(state, `【${getGeneralName(attacker)}】【奋剑】造成伤害，本回合攻击范围-1（-${attacker.fenjianRangePenalty}）`)
    }
    if (target.shizeBonus) {
        addLog(state, `【${getGeneralName(target)}】受到伤害，【士则】的攻击范围加成消失`)
        target.shizeBonus = undefined
    }
}


/** 族钟会 / 族钟毓（2026-11-14）：伤害后的挟术 / 惶汗 */
function handleZhongshiDamageHooks(
    state: GameState,
    attacker: GeneralInstance | null,
    target: GeneralInstance,
    amount: number,
    damageCardId: string | undefined,
): void {
    if (attacker) maybeXieshu(state, attacker, amount, damageCardId)
    maybeXieshu(state, target, amount, damageCardId)
    maybeHuanghan(state, target, amount, damageCardId)
}

/** 探锋：造成伤害后按装备数差摸牌 */
function maybeTanfengDamage(state: GameState, attacker: GeneralInstance | null, target: GeneralInstance, damageCardId?: string): void {
    if (!attacker?.tanfengCardId || attacker.tanfengCardId !== damageCardId) return
    attacker.tanfengCardId = undefined
    const diff = Math.abs(equipCardsOf(attacker).length - equipCardsOf(target).length)
    if (diff <= 0) return
    const drawn = drawForGeneral(state, attacker, diff)
    attacker.hand.push(...drawn)
    addLog(state, `【${getGeneralName(attacker)}】【探锋】造成伤害，摸${drawn.length}张牌`)
}

// ── 挟术（族钟会）──────────────────────────────────────────────

/**
 * 挟术：当你使用牌造成伤害后，或受到牌造成的伤害后，你可以横置并弃置
 * 伤害牌名字数张牌，摸已损失体力值数张牌。若本回合有角色进入过濒死状态，本回合此技能失效。
 */
function maybeXieshu(
    state: GameState,
    owner: GeneralInstance,
    amount: number,
    damageCardId: string | undefined,
): void {
    if (amount <= 0 || !owner.alive) return
    if (skillBlockedReason(owner, 'zhonghui_zu_xieshu', {
        turnSerial: state.turnSerial, roundNumber: state.roundState?.roundNumber ?? 0,
    })) return
    const lost = Math.max(0, owner.maxHp - owner.hp)
    if (lost <= 0) return
    const card = damageCardId ? findCardAnywhere(state, damageCardId) : undefined
    const x = cardNameLength(card)
    if (x <= 0) return
    if (owner.hand.length < x) return
    if (state.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'zhonghui_zu_xieshu'
        && p.targetGeneralIndex === state.generals.indexOf(owner))) return
    askSkill(state, owner, 'zhonghui_zu_xieshu', '挟术',
        `横置并弃置${x}张牌，摸${lost}张牌（已损失${lost}点体力）`,
        { xieshuX: x, xieshuDraw: lost },
        false)
    addLog(state, `【${getGeneralName(owner)}】可发动【挟术】`)
}


/**
 * 挟术的失效条件：本回合有角色进入过濒死状态，则本回合此技能失效。
 * 在 enterDyingState 里给场上持有【挟术】的角色打上本回合失效标记。
 */
function markXieshuDisabled(state: GameState): void {
    for (const g of state.generals) {
        if (!g.alive || !hasSkill(g, 'zhonghui_zu_xieshu')) continue
        g.xieshuDisabledTurn = state.turnSerial
    }
}


// ── 惶汗（族钟毓）──────────────────────────────────────────────

/**
 * 惶汗：当你受到牌造成的伤害后，你可以摸伤害牌名字数张牌，弃置已损失体力值数张牌。
 * 然后若你本回合发动此技能的次数大于 1，你复原技能“保族”。
 */
function maybeHuanghan(
    state: GameState,
    target: GeneralInstance,
    amount: number,
    damageCardId: string | undefined,
): void {
    if (amount <= 0 || !target.alive) return
    if (!hasSkill(target, 'zhongyu_zu_huanghan')) return
    const card = damageCardId ? findCardAnywhere(state, damageCardId) : undefined
    const x = cardNameLength(card)
    if (x <= 0) return
    const lost = Math.max(0, target.maxHp - target.hp)
    if (state.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'zhongyu_zu_huanghan'
        && p.targetGeneralIndex === state.generals.indexOf(target))) return
    askSkill(state, target, 'zhongyu_zu_huanghan', '惶汗',
        `摸${x}张牌，然后弃置${lost}张牌`,
        { huanghanX: x, huanghanDiscard: lost },
        false)
    addLog(state, `【${getGeneralName(target)}】可发动【惶汗】`)
}


// ── 保族（三名族钟氏各一份）────────────────────────────────────

/** 保族：当一名同族角色进入濒死状态时，你可以令其横置并回复 1 点体力（限定技） */
function maybeBaozu(state: GameState, dying: GeneralInstance): void {
    for (const owner of state.generals) {
        if (!owner.alive) continue
        const skillId = baozuSkillOf(owner)
        if (!skillId) continue
        if (owner.usedLimitedSkills.includes(skillId)) continue
        if (!sameClan(owner, dying)) continue
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: indexOfGeneral(state, owner),
            context: {
                skillId,
                skillName: '保族',
                description: `令同族角色【${getGeneralName(dying)}】横置并回复1点体力`,
                baozuTargetIndex: indexOfGeneral(state, dying),
                baozuSkillId: skillId,
            },
        })
        addLog(state, `【${getGeneralName(owner)}】可发动【保族】救援同族【${getGeneralName(dying)}】`)
    }
}


/** 受到伤害后：询问四论 */
function maybeSilunDamage(state: GameState, target: GeneralInstance): void {
    if (!target.alive || target.hp <= 0) return
    if (!hasSkill(target, 'zhoubuyi_silun')) return
    if (state.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'zhoubuyi_silun'
        && p.targetGeneralIndex === indexOfGeneral(state, target))) return
    askSkill(state, target, 'zhoubuyi_silun', '四论',
        '摸四张牌，然后依次将四张牌置于场上、牌堆顶或牌堆底', { silunPrep: false }, false)
}


// ── 赵俨：同协 ───────────────────────────────────────────────

/** “协”标记是否仍有效：标记来源（赵俨）存活 */
function tongxieMarkActive(state: GameState, general: GeneralInstance): boolean {
    return general.tongxieBy !== undefined && !!state.generals[general.tongxieBy]?.alive
}


interface TongxieDamageQueue {
    candidates: number[]
    pos: number
    targetIdx: number
    attackerIdx?: number
    amount: number
    cardId?: string
    resume: DamageOpts
}


/** 同协②：逐个询问“协”角色是否防止伤害；返回是否还有询问排队 */
function pushTongxieDamageAsk(state: GameState, q: TongxieDamageQueue): boolean {
    while (q.pos < q.candidates.length) {
        const i = q.candidates[q.pos]
        q.pos += 1
        const g = state.generals[i]
        const target = state.generals[q.targetIdx]
        if (!g?.alive || !target?.alive) continue
        if (g.tongxieLostHpTurn === state.turnSerial) continue
        if (!tongxieMarkActive(state, g)) continue
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: i,
            context: {
                skillId: 'zhaoyan_tongxie_damage',
                skillName: '同协',
                description: `失去1点体力，防止【${getGeneralName(target)}】受到的${q.amount}点伤害？`,
                tongxieCandidates: q.candidates,
                tongxieCandidatePos: q.pos,
                tongxieTargetIndex: q.targetIdx,
                tongxieAttackerIndex: q.attackerIdx,
                tongxieAmount: q.amount,
                tongxieCardId: q.cardId,
                tongxieOpts: q.resume,
            },
        })
        return true
    }
    return false
}


/** 同协②：目标受到伤害时，其他未失去过体力的“协”角色可防止；返回是否已暂停伤害结算 */
function maybeTongxieDamage(
    state: GameState,
    attacker: GeneralInstance | null,
    target: GeneralInstance,
    amount: number,
    damageCardId: string | undefined,
    resume: DamageOpts,
): boolean {
    const ownerIdx = target.tongxieBy
    if (ownerIdx === undefined || !state.generals[ownerIdx]?.alive) return false
    const marked = state.generals
        .filter(g => g.alive && g !== target && g.tongxieBy === ownerIdx
            && tongxieMarkActive(state, g) && g.tongxieLostHpTurn !== state.turnSerial)
    if (marked.length === 0) return false
    const active = getActiveGeneral(state) ?? target
    const candidates = seatOrderFrom(state, active, marked).map(g => state.generals.indexOf(g))
    if (candidates.length === 0) return false
    addLog(state, `【${getGeneralName(target)}】受到伤害，“协”角色可为其防止`)
    pushTongxieDamageAsk(state, {
        candidates,
        pos: 0,
        targetIdx: state.generals.indexOf(target),
        attackerIdx: attacker ? state.generals.indexOf(attacker) : undefined,
        amount,
        cardId: damageCardId,
        resume,
    })
    return true
}


/** 受到伤害后：询问贤膺 */
function maybeXianyingDamage(state: GameState, target: GeneralInstance): void {
    if (!target.alive || target.hp <= 0 || !hasSkill(target, 'qinlang_xianying')) return
    if (state.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'qinlang_xianying'
        && p.targetGeneralIndex === indexOfGeneral(state, target))) return
    askSkill(state, target, 'qinlang_xianying', '贤膺',
        '摸两张牌，然后弃置任意张牌（本轮不能弃置与此前相同数量的牌）', {}, false)
}

export type { TongxieDamageQueue }
export { BAOZU_SKILL_IDS, CLAN_PREFIXES, GOUDE_DISCARD_HAND, GOUDE_DRAW, askChooseTarget, askJiushiAfterDamage, askJiushiDyingWine, askSkill, baozuSkillOf, cardCategoryLabel, checkMingzhe, clanOf, compensateGreenDragon, currentPhaseKey, drawForGeneral, enterDyingState, equipCardsOf, expAliveIdx, expAttackRange, fenjiActiveLoss, findCardAnywhere, findCardInHandOrEquip, handleDeath, handleZhongshiDamageHooks, handleZuDamageHooks, hasCardInArea, indexOfGeneral, isLimitedSkillSpent, isUniqueHandMax, lowValueCard, markGoude, markXieshuDisabled, maybeBaozu, maybeBingyiDiscard, maybeGezhi, maybeHuanghan, maybeJieQingxiOnUse, maybeJilueFangzhu, maybeKangrui, maybeShangshi, maybeSilunDamage, maybeTanfengDamage, maybeTongxieDamage, maybeXianyingDamage, maybeXieshu, mingdianAvailableNames, mingdianCandidates, noteFenjiActiveLoss, pingjianSkillPool, pushTongxieDamageAsk, queueGangliePrompts, queueQianlongPrompt, removeCardFromHandOrEquip, sameClan, sameColorPairAvailable, seatOrderFrom, tongxieMarkActive, triggerExpansionDamageHooks, triggerKaigong, triggerQingjian, triggerShibei, triggerZhaxiang, virtualCardRegistry, zhanshenEffect }
