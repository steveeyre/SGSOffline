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
    TrickType,
    TurnPhase,
} from 'sgsoffline-shared'
import { type DamageOpts } from '../damage-opts'
import { addFx, addLog, getActiveGeneral, getAttackRange, getHandLimit, maybeChunlaoPickup } from '../game-state'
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
    xianzhenIgnoresArmor,
} from './base'
import { consumeSkillUse } from '../skill-limit'
import { drawCards, ensureDeck } from '../deck'
import { getGeneralById, getGeneralName, getMatchGeneralPool, getSkillDefById } from '../generals'
import { isSkillSuppressedByWansha, skillBlockedReason } from '../skill-state'
import { noteDeckDraws, recordDamage, recordKill } from '../combat-stats'
import { pendingCtx } from '../pending-context'
import { randomInt } from '../rng'
import { BAOZU_SKILL_IDS, CLAN_PREFIXES, clanOf, sameColorPairAvailable } from './base'
import { GOUDE_DISCARD_HAND, GOUDE_DRAW, baozuSkillOf, cardCategoryLabel, cardKeepValue, currentPhaseKey, currentRound, equipCardsOf, expAliveIdx, expAttackRange, fenjiActiveLoss, findCardAnywhere, findCardInHandOrEquip, hasCardInArea, indexOfGeneral, isLimitedSkillSpent, isUniqueHandMax, lowValueCard, markGoude, noteFenjiActiveLoss, notifyHpChanged, renjieMarksOf, sameClan, seatOrderFrom, spendRenjie, tryResetChain, virtualCardRegistry, zhanshenEffect } from './base'
import { maybeQianlongDamage, maybeFangzhuAfterDamage } from './caomao-sp-skills'
import { initDamageTriggers, triggerExpansionDamageHooks, maybeShangshi, triggerLingjuFenxin, triggerJiangJieDiscard, maybeBingyiDiscard, maybeZongxuan, triggerJuejing, triggerDamagePassiveSkills, triggerZhendanDraw, checkKuanshiPrevent, triggerChenqing, maybeShanduanDamage, maybeHuaiyuanDeathTransfer, maybeWeishuDiscard, askLuoying, askJiushiAfterDamage, askJiushiDyingWine, maybeGezhi, mingdianAvailableNames, mingdianCandidates, handleZuDamageHooks, handleZhongshiDamageHooks, maybeTanfengDamage, maybeXieshu, expireXuehenCards, markXieshuDisabled, maybeHuanghan, maybeBaozu, maybeSilunDamage, tongxieMarkActive, pushTongxieDamageAsk, maybeTongxieDamage, maybeXianyingDamage } from './damage-triggers'
import type { TongxieDamageQueue } from './damage-triggers'
import { initDying, enterDyingState, handleDeath } from './dying'
import { maybeXujingShangyuDamage, maybeXujingSpCaixia } from './brawl6-skills'
import { hongyiOwnerActive } from './brawl7-skills'
import { maybeMadaiXingYinfeng } from './brawl11-skills'
import { maybeCaorenYinfengAfterDamage, yinfengDamageConverted } from './caoren-skills'
import { noteLvbosheQingjunDamage } from './lvboshe-skills'
import { maybeHuanshiMission } from './brawl24-skills'

/**
 * 弘仪（羊徽瑜）的伤害时机要发起判定，但判定流程在 judge.ts，而 judge.ts 反过来依赖本文件的
 * dealDamage。直接 import 会形成 damage → judge → damage 的环，响应表会在 index.ts 完成前被求值，
 * 所以按 initXxx 的口径注入，避免静态环。
 */
type SkillJudgeRequest = (
    state: GameState,
    general: GeneralInstance,
    judgeType: any,
    judgeName: string,
    extraContext: Record<string, any>,
) => boolean
let requestSkillJudge: SkillJudgeRequest | undefined

export function initDamageJudge(fn: SkillJudgeRequest): void {
    requestSkillJudge = fn
}

// 原先在本文件以 export function 声明、现已下沉到 damage-triggers 的符号，
// 保留出口以维持既有的 import 路径。
export { askLuoying, chainGeneral, checkKuanshiPrevent, expDrawTo, maybeHuaiyuanDeathTransfer, maybeShanduanDamage, maybeWeishuDiscard, maybeZongxuan, triggerChenqing, triggerDamagePassiveSkills, triggerJiangJieDiscard, triggerJuejing, triggerLingjuFenxin, triggerXianfuDamage, triggerYimou, triggerZhendanDraw } from './damage-triggers'
export { duanchangSkillOptions, resolvePangtongNiepan } from './dying'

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
        // 传入弃置的牌：回合内弃置【杀】同样触发屯田（制衡、苦肉等主动弃牌路径）
        checkTuntian(state, general, card)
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
    const hpBeforeLose = target.hp
    target.hp -= amount
    // 同协（赵俨）：记录“本回合失去过体力”，此类角色不能再为同协角色防止伤害
    if (target.tongxieBy !== undefined) target.tongxieLostHpTurn = state.turnSerial
    addLog(state, `【${getGeneralName(target)}】失去${amount}点体力，剩余 ${Math.max(0, target.hp)}/${target.maxHp}`)
    notifyHpChanged(state, target, hpBeforeLose)
    triggerZhaxiang(state, target)
    if (target.hp <= 0) {
        triggerJuejing(state, target, 'enter')
        enterDyingState(state, null, target, undefined, 1, false)
    }
}


// ── 评荐（许劭）──────────────────────────────────────────────
/** 评荐技能池：本局武将池中符合对应时机可发动的技能（不含评荐自身） */
function pingjianSkillPool(state: GameState, timing: 'action' | 'end' | 'damage' = 'action'): string[] {
    const ids = new Set<string>()
    for (const g of getMatchGeneralPool(state)) {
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
    const pool = pingjianSkillPool(state, timing).filter(id => !gained.includes(id))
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
    const grants = general.xushaoJieGrants ?? []
    const granted = grants.find(id => getSkillDefById(id)?.trigger === trigger)
    if (!granted) return
    const def = getSkillDefById(granted)
    general.acquiredSkills = (general.acquiredSkills ?? []).filter(id => id !== granted)
    general.xushaoJieGrants = grants.filter(id => id !== granted)
    addLog(state, `【${getGeneralName(general)}】【评鉴】发动【${def?.name ?? granted}】后失去之`)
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

    // 放逐只在「受到伤害后」结算，此时已损失体力至少为 1；max(1) 明示本次结算不会摸 0 张
    const lost = Math.max(1, general.maxHp - general.hp)
    askChooseTarget(state, general, 'simayi_shen_fangzhu', '极略·放逐',
        `移去1枚“忍”，令一名其他角色摸${lost}张牌并翻面`, candidates, { fangzhuDraw: lost })
}


/**
 * 伤害修正钩子：供模式层接入全局伤害规则（爬塔模式的〖狂暴〗即用此实现）。
 * 返回修正后的伤害值，返回 0 视为不造成伤害。钩子摯到比的顺序执行。
 */
export interface DamageHookInfo {
    /** 造成伤害的牌 ID；体力流失等无牌伤害为 undefined */
    cardId?: string
    /** 此伤害是否来自【杀】 */
    fromSlash?: boolean
    /** 此伤害是否来自【决斗】 */
    fromDuel?: boolean
    /** 造成伤害的牌名（能在场上 / 各牌区按 id 找回时才有） */
    cardName?: string
    /** 伤害属性（藤甲、火攻连营等依赖它） */
    nature?: 'normal' | 'fire' | 'thunder'
}

export type DamageHook = (
    state: GameState,
    attacker: GeneralInstance | null,
    target: GeneralInstance,
    amount: number,
    info?: DamageHookInfo,
) => number

const damageHooks: DamageHook[] = []

/** 注册伤害钩子，返回注销函数；不注册时引擎行为不变 */
export function registerDamageHook(hook: DamageHook): () => void {
    damageHooks.push(hook)
    return () => {
        const i = damageHooks.indexOf(hook)
        if (i >= 0) damageHooks.splice(i, 1)
    }
}

/** 清空全部伤害钩子（自对弈/检查脚本收尾用） */
export function clearDamageHooks(): void {
    damageHooks.length = 0
}

/**
 * 伤害拦截钩子：命中即「这次伤害由询问接管」，dealDamage 立刻返回。
 * 与 damageHooks（只能改数值）不同，拦截方负责 push 询问，并在玩家放弃时自行恢复结算。
 */
export type DamageInterceptArgs = {
    state: GameState
    attacker: GeneralInstance | null
    target: GeneralInstance
    amount: number
    damageCardId?: string
    resumeOpts: DamageOpts
}

const damageInterceptHooks: Array<(args: DamageInterceptArgs) => boolean> = []

export function registerDamageInterceptHook(hook: (args: DamageInterceptArgs) => boolean): () => void {
    damageInterceptHooks.push(hook)
    return () => {
        const i = damageInterceptHooks.indexOf(hook)
        if (i >= 0) damageInterceptHooks.splice(i, 1)
    }
}

/** 伤害钩子用的牌名：按实例 id 从各牌区找回，找不到则不判定牌名 */
function hookCardNameOf(state: GameState, cardId: string): string | undefined {
    for (const g of state.generals) {
        const inHand = g.hand.find(c => c.id === cardId)
        if (inHand) return inHand.name
        for (const slot of Object.values(EquipSlot)) {
            const eq = g.equip[slot]
            if (eq?.id === cardId) return eq.name
        }
        const inJudge = g.judgeZone.find(c => c.id === cardId)
        if (inJudge) return inJudge.name
    }
    return state.discard.find(c => c.id === cardId)?.name
        ?? state.deck.find(c => c.id === cardId)?.name
}

/** 失路（王瓘）：受到伤害后，摸体力值数张牌，然后令攻击范围内一名角色的一张手牌视为【杀】 */
function maybeWangguanShilu(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, 'wangguan_shilu')) return
    const n = Math.max(0, general.hp)
    if (n > 0) {
        const drawn = drawForGeneral(state, general, n)
        general.hand.push(...drawn)
        addLog(state, `【${getGeneralName(general)}】【失路】摸${drawn.length}张牌`)
    }
    const selfIdx = indexOfGeneral(state, general)
    const cands = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== selfIdx && g.hand.length > 0
            && getAttackRange(general, g, state.generals).inRange)
    if (cands.length === 0) return
    const pick = cands[randomInt(cands.length)]
    const card = pick.g.hand[randomInt(pick.g.hand.length)]
    const converted = {
        ...card,
        name: BasicCardName.ATTACK,
        category: CardCategory.BASIC,
        trickType: undefined,
        nature: undefined,
    } as Card
    const ci = pick.g.hand.findIndex(c => c.id === card.id)
    if (ci < 0) return
    pick.g.hand[ci] = converted
    general.shiluCardId = card.id
    addLog(state, `【${getGeneralName(general)}】【失路】展示【${getGeneralName(pick.g)}】的${cardFullName(card)}，此牌视为【杀】`)
}

/** 勤励（王皑）：受到1点伤害后摸一张牌并标记为“勤励”牌 */
function maybeWangaiQinliDamage(state: GameState, general: GeneralInstance, amount: number): void {
    if (!general.alive || !hasSkill(general, 'wangai_qinli')) return
    const times = Math.min(Math.max(1, amount), 3)
    for (let i = 0; i < times; i++) {
        if (state.deck.length === 0) return
        const drawn = drawForGeneral(state, general, 1)
        general.hand.push(...drawn)
        general.qinliCardIds = [...(general.qinliCardIds ?? []), ...drawn.map(c => c.id)]
    }
    addLog(state, `【${getGeneralName(general)}】【勤励】受到伤害后摸${times}张牌`)
}

/** 矜谨（SP秦朗）：造成或受到伤害后，调整手牌上限并令伤害来源弃牌，然后摸牌 */
function maybeQinlangSpJinjin(state: GameState, owner: GeneralInstance, other: GeneralInstance): void {
    if (!owner.alive || !hasSkill(owner, 'qinlang_sp_jinjin')) return
    if (owner.jinjinUsesTurn !== state.turnSerial) {
        owner.jinjinUsesTurn = state.turnSerial
        owner.jinjinUses = 0
    }
    if ((owner.jinjinUses ?? 0) >= 2) return
    owner.jinjinUses = (owner.jinjinUses ?? 0) + 1
    const limit = getHandLimit(owner)
    const x = Math.max(1, Math.abs(limit - owner.hp))
    owner.handLimitDelta = (owner.handLimitDelta ?? 0) + (owner.hp - limit)
    let discarded = 0
    if (other?.alive) {
        const pool = [
            ...other.hand,
            ...Object.values(other.equip).filter((c): c is Card => !!c),
        ].sort((a, b) => (a.value ?? 0) - (b.value ?? 0))
        for (const c of pool.slice(0, x)) {
            const removed = removeCardFromHandOrEquip(state, other, c.id)
            if (!('error' in removed)) discarded++
        }
    }
    const y = Math.max(0, x - discarded)
    if (y > 0) {
        const drawn = drawForGeneral(state, owner, y)
        owner.hand.push(...drawn)
    }
    addLog(state, `【${getGeneralName(owner)}】【矜谨】手牌上限调整为体力值，令【${getGeneralName(other ?? owner)}】弃置${discarded}张牌，摸${y}张牌`)
}

/** 擅专①（曹爽）：对其他角色造成伤害后，将其一张牌置于其判定区 */
function maybeCaoshuangShanzhuan(
    state: GameState,
    attacker: GeneralInstance,
    target: GeneralInstance,
): void {
    if (!attacker.alive || !hasSkill(attacker, 'caoshuang_shanzhuan')) return
    if (target.judgeZone.length > 0) return
    const pool = [
        ...target.hand,
        ...Object.values(target.equip).filter((c): c is Card => !!c),
    ]
    if (pool.length === 0) return
    const card = pool[randomInt(pool.length)]
    const removed = removeCardFromHandOrEquip(state, target, card.id)
    if ('error' in removed) return
    const red = card.suit === CardSuit.HEART || card.suit === CardSuit.DIAMOND
    target.judgeZone.push({
        ...card,
        name: red ? TrickCardName.OVERINDULGENCE : TrickCardName.SUPPLY_SHORTAGE,
        category: CardCategory.TRICK,
        trickType: TrickType.DELAYED,
        originalName: card.name,
        originalCategory: card.category,
        originalTrickType: card.trickType,
    } as Card)
    addLog(state, `【${getGeneralName(attacker)}】【擅专】将【${getGeneralName(target)}】的${cardFullName(card)}置于其判定区，视为【${red ? '乐不思蜀' : '兵粮寸断'}】`)
}

/** 分敌（闪朱儁）：此【杀】对其造成伤害后，获得其手牌或弃牌堆中的展示牌 */
function settleShanzhujunFendi(
    state: GameState,
    attacker: GeneralInstance | null,
    target: GeneralInstance,
    damageCardId?: string,
): void {
    if (!attacker || !attacker.alive || !hasSkill(attacker, 'shanzhujun_fendi')) return
    if (attacker.fendiTargetIndex !== indexOfGeneral(state, target)) return
    if (damageCardId && attacker.fendiSlashId !== damageCardId) return
    const ids = attacker.fendiCardIds ?? []
    attacker.fendiCardIds = []
    attacker.fendiSlashId = undefined
    attacker.fendiTargetIndex = undefined
    const gained: Card[] = []
    for (const id of ids) {
        const hi = target.hand.findIndex(c => c.id === id)
        if (hi >= 0) {
            gained.push(...target.hand.splice(hi, 1))
            continue
        }
        const di = state.discard.findIndex(c => c.id === id)
        if (di >= 0) gained.push(...state.discard.splice(di, 1))
    }
    if (gained.length === 0) return
    attacker.hand.push(...gained)
    addLog(state, `【${getGeneralName(attacker)}】【分敌】获得【${getGeneralName(target)}】的${gained.map(c => cardFullName(c)).join('、')}`)
}

/** 仁政（骆统）：一次伤害被减少或防止后摸两张牌（同一伤害只结算一次） */
function notifyRenzhengOnce(state: GameState, done: Set<string>): void {
    if (done.has('renzheng')) return
    done.add('renzheng')
    const owner = state.generals.find(g => g.alive && hasSkill(g, 'luotong_renzheng'))
    if (!owner) return
    const drawn = drawForGeneral(state, owner, 2)
    owner.hand.push(...drawn)
    addLog(state, `【${getGeneralName(owner)}】【仁政】此次伤害被减少或防止，摸${drawn.length}张牌`)
}

/** 竭缘可取（弃）的牌：造成伤害取黑色，受到伤害取红色 */
function isJieyuanCard(card: Card, slot: 'atk' | 'def'): boolean {
    return slot === 'atk'
        ? card.suit === CardSuit.SPADE || card.suit === CardSuit.CLUB
        : card.suit === CardSuit.HEART || card.suit === CardSuit.DIAMOND
}

/**
 * 竭缘选项：背水前造成 / 受到伤害都能选，背水后只留一个时机且数值翻倍（摸两张、伤害±2）。
 * 返回空数组表示该时机已因背水删除。
 */
function jieyuanOptions(
    state: GameState,
    general: GeneralInstance,
    slot: 'atk' | 'def',
): { action: string; label: string }[] {
    if (general.jieyuanMode && general.jieyuanMode !== slot) return []
    const doubled = !!general.jieyuanMode
    const color = slot === 'atk' ? '黑色' : '红色'
    const options: { action: string; label: string }[] = []
    if (state.deck.some(c => isJieyuanCard(c, slot))) {
        options.push({ action: 'gain', label: `获得牌堆中${doubled ? '两' : '一'}张${color}牌` })
    }
    if (general.hand.some(c => isJieyuanCard(c, slot))) {
        options.push({
            action: 'discard',
            label: `弃置一张${color}牌，令此伤害${slot === 'atk' ? '+' : '-'}${doubled ? 2 : 1}`,
        })
    }
    if (!general.jieyuanMode) {
        options.push({
            action: 'beishui',
            label: `背水：删除${slot === 'atk' ? '受到伤害' : '造成伤害'}时的效果，令竭缘改为数值翻倍`,
        })
    }
    if (options.length === 0) return []
    options.push({ action: 'decline', label: '不发动' })
    return options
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
    for (const hook of damageHooks) {
        amount = hook(state, attacker, target, amount, {
            cardId: damageCardId,
            fromSlash: opts?.fromSlash,
            fromDuel: opts?.fromDuel,
            cardName: damageCardId ? hookCardNameOf(state, damageCardId) : undefined,
            nature: opts?.nature,
        })
    }
    if (amount <= 0) return
    // ── 刚直（审配）：其他角色对审配的伤害、审配对其他角色的伤害，均视为失去体力
    //    放在最前面：它已经不是「伤害」，护甲 / 防具 / 防止伤害类效果都不再参与
    if (attacker && attacker !== target
        && (hasSkill(attacker, 'shenpei_gangzhi') || hasSkill(target, 'shenpei_gangzhi'))) {
        addLog(state, `【${getGeneralName(target)}】【刚直】此伤害视为失去体力`)
        loseHp(state, target, amount)
        return
    }
    // ── 识预（王元姬）：被标记角色本轮下一次对王元姬的伤害被防止
    //    直接内联而不从 brawl8-skills 导入：那边的结算要用 dealDamage，反向引用会成环
    if (attacker && attacker !== target && attacker.shiyuGuardOwner !== undefined) {
        const guardOwner = state.generals[attacker.shiyuGuardOwner]
        if (attacker.shiyuGuardRound !== (state.roundSerial ?? 0)) {
            attacker.shiyuGuardOwner = undefined
            attacker.shiyuGuardRound = undefined
        } else if (guardOwner === target && guardOwner.alive) {
            attacker.shiyuGuardOwner = undefined
            attacker.shiyuGuardRound = undefined
            addLog(state, `【${getGeneralName(target)}】【识预】防止了【${getGeneralName(attacker)}】的这次伤害`)
            return
        }
    }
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
    const preAdjustAmount = amount
    // ── 进谏（骆统）：造成伤害时+1 / 受到伤害时-1，然后本回合下一次反向修正
    if (amount > 0 && !staticDone.has('jinjian')) {
        staticDone.add('jinjian')
        const jinjianTurn = state.turnSerial ?? 0
        if (attacker && attacker !== target && attacker.alive && hasSkill(attacker, 'luotong_jinjian')) {
            if (attacker.jinjianPenalty === 'atk' && attacker.jinjianTurn === jinjianTurn) {
                attacker.jinjianPenalty = undefined
                amount = Math.max(1, amount - 1)
                addLog(state, `【${getGeneralName(attacker)}】【进谏】上次已加伤，此次伤害-1`)
            } else {
                attacker.jinjianPenalty = 'atk'
                attacker.jinjianTurn = jinjianTurn
                amount += 1
                addLog(state, `【${getGeneralName(attacker)}】【进谏】此伤害+1，本回合下次造成伤害时-1`)
            }
        }
        if (target.alive && hasSkill(target, 'luotong_jinjian')) {
            if (target.jinjianPenalty === 'def' && target.jinjianTurn === jinjianTurn) {
                target.jinjianPenalty = undefined
                amount += 1
                addLog(state, `【${getGeneralName(target)}】【进谏】上次已减伤，此次伤害+1`)
            } else if (amount > 1) {
                target.jinjianPenalty = 'def'
                target.jinjianTurn = jinjianTurn
                amount -= 1
                addLog(state, `【${getGeneralName(target)}】【进谏】此伤害-1，本回合下次受到伤害时+1`)
            }
        }
    }
    // ── 异合（SP荀彧）：锁定技，回合内各限一次。一名角色受到伤害时，比较其与来源的
    //    体力值、手牌数大小关系：不同则此伤害+1；相同则双方各摸两张牌
    if (amount > 0 && attacker && attacker !== target && attacker.alive && !staticDone.has('yihe')) {
        staticDone.add('yihe')
        const yiheOwner = state.generals.find(g => g.alive && hasSkill(g, 'xunyu_sp_yihe'))
        if (yiheOwner) {
            const yiheTurn = state.turnSerial ?? 0
            const sign = (n: number) => (n > 0 ? 1 : n < 0 ? -1 : 0)
            const hpRel = sign(target.hp - attacker.hp)
            const handRel = sign(target.hand.length - attacker.hand.length)
            if (hpRel !== handRel) {
                if (yiheOwner.yiheDamageTurn !== yiheTurn) {
                    yiheOwner.yiheDamageTurn = yiheTurn
                    amount += 1
                    addLog(state, `【${getGeneralName(yiheOwner)}】【异合】其与来源的体力值与手牌数大小关系不同，此伤害+1`)
                }
            } else if (yiheOwner.yiheDrawTurn !== yiheTurn) {
                yiheOwner.yiheDrawTurn = yiheTurn
                for (const g of [target, attacker]) {
                    if (!g.alive) continue
                    const yiheDrawn = drawForGeneral(state, g, 2)
                    g.hand.push(...yiheDrawn)
                    addLog(state, `【${getGeneralName(g)}】【异合】大小关系相同，摸${yiheDrawn.length}张牌`)
                }
            }
        }
    }
    // ── 奋剑（夏侯荣）：发动后到本回合结束，自己受到的伤害+1；标记按回合序号判定，
    //    回合一变自然失效，无需额外清理
    if (amount > 0 && target.fenjianPenaltyTurn === (state.turnSerial ?? 0) && !staticDone.has('fenjian')) {
        staticDone.add('fenjian')
        amount += 1
        addLog(state, `【${getGeneralName(target)}】【奋剑】本回合受到的伤害+1，此伤害+1`)
    }
    const resumeOpts = (extra: DamageOpts = {}): DamageOpts => ({
        ...(opts ?? {}),
        ...extra,
        staticApplied: [...staticDone],
    })
    // ── 伤害拦截钩子（对辩等需要先询问再决定是否防止伤害的技能）
    for (const hook of damageInterceptHooks) {
        if (hook({ state, attacker, target, amount, damageCardId, resumeOpts: resumeOpts() })) return
    }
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
    // 诛（界孙休）：有“诛”的角色受到伤害时，移去“诛”，此伤害+1
    if (amount > 0 && target.yanzhuMarked && !staticDone.has('yanzhu')) {
        staticDone.add('yanzhu')
        target.yanzhuMarked = false
        amount += 1
        addLog(state, `【${getGeneralName(target)}】的“诛”被移去，此伤害+1`)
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

    // ── 覆火②（谋庞统）：造成伤害时，可改为造成等量的火焰伤害
    if (!opts?.skipFuhuo && amount > 0 && nature !== 'fire'
        && attacker && attacker !== target && attacker.alive && hasSkill(attacker, 'pangtong_fuhuo')) {
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(attacker),
            context: {
                skillId: 'pangtong_fuhuo_convert',
                skillName: '覆火',
                description: `将对此伤害改为等量火焰伤害（${amount}点）`,
                fuhuoAttackerIndex: state.generals.indexOf(attacker),
                fuhuoTargetIndex: state.generals.indexOf(target),
                fuhuoAmount: amount,
                fuhuoCardId: damageCardId,
                fuhuoOpts: resumeOpts({ skipFuhuo: true }),
            },
        })
        addLog(state, `【${getGeneralName(attacker)}】可发动【覆火】`)
        return
    }

    // 誓仇（SP马超）：累计本张【杀】造成的伤害，结算结束后判定是否摸牌
    if (attacker && damageCardId && attacker.shichouCardId === damageCardId) {
        attacker.shichouDamage = (attacker.shichouDamage ?? 0) + amount
    }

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

    // ── 摧破（朱儁）：本回合第 X 张牌造成的伤害+X（同一张牌对多个目标都要生效，牌结算结束才清除）
    if (amount > 0 && attacker && damageCardId && attacker.cuipoBonus?.cardId === damageCardId
        && !staticDone.has('cuipo')) {
        staticDone.add('cuipo')
        const cuipoX = attacker.cuipoBonus.amount
        amount += cuipoX
        addLog(state, `【${getGeneralName(attacker)}】【摧破】此牌造成的伤害+${cuipoX}`)
    }
    // ── 众信③（志张角）：本回合该角色受到的伤害+1
    if (amount > 0 && target.zhongxinDamageTurn !== undefined
        && target.zhongxinDamageTurn === (state.turnSerial ?? 0)) {
        amount += 1
        addLog(state, `【${getGeneralName(target)}】因【众信】本回合受到的伤害+1`)
    }
    // ── 天启（志张角）：其下一次受到伤害后，武将牌上的牌回到手牌
    if (amount > 0 && (target.tianqiCards?.length ?? 0) > 0) {
        const tqBack = target.tianqiCards ?? []
        target.tianqiCards = undefined
        target.hand.push(...tqBack)
        addLog(state, `【${getGeneralName(target)}】受到伤害，取回【天启】置于武将牌上的${tqBack.length}张牌`)
    }
    // ── 威风（星张辽）：目标下次受到的伤害+1
    if (amount > 0 && target.weifengBonus !== undefined) {
        target.weifengBonus = undefined
        amount += 1
        addLog(state, `【${getGeneralName(target)}】因【威风】本次受到的伤害+1`)
    }
    // ── 枪舞（张星彩）：乘势，点数与弃置牌相同的【杀】伤害+1
    if (amount > 0 && attacker && damageCardId && attacker.qiangwuBonusCardId === damageCardId) {
        amount += 1
        addLog(state, `【${getGeneralName(attacker)}】【枪舞】乘势，此【杀】伤害+1`)
    }
    // ── 凌人（曹婴）：猜对至少一项时，此牌对该目标造成的伤害+1
    if (amount > 0 && attacker && damageCardId && attacker.lingrenBonusCardId === damageCardId
        && attacker.lingrenBonusTargetIndex === state.generals.indexOf(target)) {
        amount += 1
        addLog(state, `【${getGeneralName(attacker)}】【凌人】猜中手牌类别，此牌造成的伤害+1`)
    }
    // ── 无双②（谋吕布）：每回合限一次，对方未使用或打出【杀】/【闪】时此【杀】/【决斗】伤害+1
    if (amount > 0 && attacker && attacker !== target && (opts?.fromSlash || opts?.fromDuel)
        && hasSkill(attacker, 'lvbu_mou_wushuang')
        && attacker.wushuangBonusTurn !== state.turnSerial && !staticDone.has('lvbuMouWushuang')) {
        staticDone.add('lvbuMouWushuang')
        attacker.wushuangBonusTurn = state.turnSerial
        amount += 1
        addLog(state, `【${getGeneralName(attacker)}】【无双】对方未使用【杀】或【闪】，此伤害+1`)
    }
    if (amount > 0 && attacker && damageCardId && attacker.juelieBonusCardId === damageCardId) {
        // 不对标记做清除：【杀】可能有多个目标，每个目标的伤害都要 +1
        attacker.juelieKillTurn = state.turnSerial
        amount += 1
        addLog(state, `【${getGeneralName(attacker)}】【绝烈】此【杀】伤害+1`)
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

    // ── 竭缘（灵雎）：造成/受到伤害时可摸牌或弃牌修正；背水后只留一个时机且数值翻倍
    if (!opts?.skipJieyuan && amount > 0 && attacker && attacker !== target && attacker.alive) {
        const jyResume = resumeOpts() as Record<string, unknown>
        const owners: { owner: GeneralInstance; slot: 'atk' | 'def'; other: GeneralInstance }[] = []
        if (hasSkill(attacker, 'lingju_jieyuan')) owners.push({ owner: attacker, slot: 'atk', other: target })
        if (hasSkill(target, 'lingju_jieyuan')) owners.push({ owner: target, slot: 'def', other: attacker })
        for (const { owner, slot, other } of owners) {
            const options = jieyuanOptions(state, owner, slot)
            if (options.length === 0) continue
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: state.generals.indexOf(owner),
                context: {
                    skillId: slot === 'atk' ? 'lingju_jieyuan_atk' : 'lingju_jieyuan_def',
                    skillName: '竭缘',
                    description: `对【${getGeneralName(other)}】的${amount}点伤害，选择一项`,
                    options,
                    jieyuanAttackerIndex: state.generals.indexOf(attacker),
                    jieyuanTargetIndex: state.generals.indexOf(target),
                    jieyuanAmount: amount, jieyuanCardId: damageCardId,
                    jieyuanResumeOpts: jyResume,
                },
            })
            addLog(state, `【${getGeneralName(owner)}】可发动【竭缘】`)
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

    // ── 宽释（阚泽）：改为“受到第2点伤害后回复1点体力”，在伤害结算后处理

    // ── 绝情（界张春华）：锁定技，你即将造成的伤害视为失去体力
    // 失去体力没有属性与来源、不触发任何受伤类技能，濒死仍由 loseHp 正常处理
    if (amount > 0 && attacker && attacker !== target && attacker.alive
        && hasSkill(attacker, 'zhangchunhua_jueqing')) {
        addLog(state, `【${getGeneralName(attacker)}】发动【绝情】，对【${getGeneralName(target)}】的${amount}点伤害视为失去体力`)
        loseHp(state, target, amount)
        return
    }

    // ── 阴锋（曹仁）：被标记的角色造成与受到的伤害均视为失去体力
    if (amount > 0 && (yinfengDamageConverted(state, attacker) || yinfengDamageConverted(state, target))) {
        addLog(state, `【${getGeneralName(target)}】受【阴锋】影响，${attacker && attacker !== target ? `【${getGeneralName(attacker)}】的` : ''}${amount}点伤害视为失去体力`)
        loseHp(state, target, amount)
        return
    }

    // ── 利熏①（李肃）：锁定技，受到伤害时，防止此伤害并获得伤害值数个“珠”
    if (amount > 0 && hasSkill(target, 'lisu_lixun') && !staticDone.has('lixun')) {
        staticDone.add('lixun')
        target.pearlMarks = (target.pearlMarks ?? 0) + amount
        addLog(state, `【${getGeneralName(target)}】发动【利熏】，防止${amount}点伤害并获得${amount}个“珠”（共${target.pearlMarks}个）`)
        return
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

    // ── 防具伤害修正（青釭剑 / 陷阵无视防具）
    const armorIgnored = opts?.ignoresArmor === true || xianzhenIgnoresArmor(state, attacker, target)
    if (!opts?.skipArmor && !armorIgnored && target.equip.armor) {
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

    // ── 弘仪（羊徽瑜）：被标记的角色造成伤害时，其判定，红色受伤角色摸一张牌，黑色此伤害-1
    if (amount > 0 && attacker && attacker !== target && attacker.alive
        && attacker.hongyiOwnerIndex !== undefined && !staticDone.has('hongyi')) {
        const hongyiOwner = hongyiOwnerActive(state, attacker.hongyiOwnerIndex)
        if (!hongyiOwner || !requestSkillJudge) {
            attacker.hongyiOwnerIndex = undefined
            attacker.hongyiOwnerTurn = undefined
        } else {
            staticDone.add('hongyi')
            // 判定可能被改判介入，伤害由 resolveSkillJudge 的 'hongyi' 分支接着结算
            requestSkillJudge(state, attacker, 'hongyi', '弘仪', {
                hongyiResume: {
                    attackerIndex: state.generals.indexOf(attacker),
                    targetIndex: state.generals.indexOf(target),
                    amount,
                    cardId: damageCardId,
                    opts: resumeOpts(),
                },
            })
            return
        }
    }

    // ── 天香（小乔/界小乔）：弃♥牌防止伤害，再选转移目标与后续效果（红颜：♠也算♥）
    // 界小乔的“一张♥牌”含装备区；普通小乔仍只弃手牌
    const jieTianxiang = hasSkill(target, 'xiaoqiao_jie_tianxiang')
    if (!opts?.skipTianxiang && (jieTianxiang || hasSkill(target, 'xiaoqiao_tianxiang'))) {
        const txHearts = [
            ...target.hand,
            ...(jieTianxiang
                ? Object.values(target.equip).filter((c): c is Card => !!c)
                : []),
        ].filter(c =>
            c.suit === CardSuit.HEART ||
            (c.suit === CardSuit.SPADE && hasSkill(target, 'xiaoqiao_hongyan')),
        )
        if (txHearts.length > 0) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: state.generals.indexOf(target),
                context: {
                    skillId: jieTianxiang ? 'xiaoqiao_jie_tianxiang' : 'xiaoqiao_tianxiang',
                    skillName: '天香',
                    description: jieTianxiang
                        ? '弃1张♥牌（手牌或装备区），防止此伤害并选择另一角色'
                        : '弃1张♥手牌，防止此伤害并选择另一角色',
                    damageAmount: amount,
                    attackerIndex: attacker ? state.generals.indexOf(attacker) : -1,
                    damageCardId,
                    tianxiangResumeOpts: resumeOpts({ skipArmor: true, skipTianxiang: true }),
                },
            })
            return // 中断伤害，等待响应
        }
    }

    // ── 别君②（李婉）：手牌中没有本回合以此法获得的牌时，可翻面防止此伤害
    if (!opts?.skipBiejun && amount > 0 && target.alive
        && hasSkill(target, 'liwan_biejun')
        && target.biejunPreventTurn !== state.turnSerial
        && !(target.biejunGivenTurn === state.turnSerial
            && target.hand.some(c => (target.biejunGivenIds ?? []).includes(c.id)))) {
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(target),
            context: {
                skillId: 'liwan_biejun', skillName: '别君',
                description: `翻面，防止此${amount}点伤害`,
                biejunPrevent: true,
                biejunAmount: amount,
                biejunAttackerIndex: attacker ? state.generals.indexOf(attacker) : -1,
                biejunCardId: damageCardId,
                biejunResumeOpts: resumeOpts({ skipBiejun: true }),
            },
        })
        return // 中断伤害，等待响应
    }

    // ── 帷幕②（界贾诩）：你的回合内受到伤害时，防止此伤害并摸伤害值两倍的牌
    // 用界版技能 id 判定形态：奇技授予的【帷幕】同样生效，普通贾诩不会误触发
    if (amount > 0 && !opts?.skipWeimu && hasSkill(target, 'jiaxu_jie_weimu')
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
        if (absorbed > 0) notifyRenzhengOnce(state, staticDone)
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
    if (amount > 0 && amount < preAdjustAmount) notifyRenzhengOnce(state, staticDone)
    const hpBeforeDamage = target.hp
    target.hp -= amount
    recordDamage(state, attacker, target, amount)
    notifyHpChanged(state, target, hpBeforeDamage)
    // 潜龙（SP曹髦）：受到 / 造成伤害后获得“决”（可能当场跨过阈值授技）
    if (amount > 0) maybeQianlongDamage(state, attacker, target, amount)
    // 放逐（界曹丕 / 潜龙获得）：受到伤害后，令一名其他角色二选一
    if (amount > 0 && target.alive) maybeFangzhuAfterDamage(state, target)
    // 请君（吕伯奢）：请君的额外回合里参与者受到过伤害，回合结束时不再视为使用【杀】
    noteLvbosheQingjunDamage(state, target)
    // 隐锋（星马岱）：造成伤害 / 受到伤害时选择一项
    maybeMadaiXingYinfeng(state, attacker, target, damageCardId)
    // ── 覆火①（谋庞统）：造成或受到火焰伤害后摸一张牌
    if (amount > 0 && nature === 'fire') {
        const fuhuoDrawers = new Set<GeneralInstance>()
        if (attacker && attacker.alive && hasSkill(attacker, 'pangtong_fuhuo')) fuhuoDrawers.add(attacker)
        if (target.alive && hasSkill(target, 'pangtong_fuhuo')) fuhuoDrawers.add(target)
        for (const owner of fuhuoDrawers) {
            const fuhuoDrawn = drawForGeneral(state, owner, 1)
            owner.hand.push(...fuhuoDrawn)
            addLog(state, `【${getGeneralName(owner)}】【覆火】因火焰伤害摸${fuhuoDrawn.length}张牌`)
        }
    }
    // 领戍②（谋淳于琼）：每回合首次造成或受到伤害后，随机获得一张本回合进入弃牌堆的牌
    if (amount > 0) {
        if (attacker && attacker !== target) maybeLingshuDamageGain(state, attacker)
        maybeLingshuDamageGain(state, target)
        // 还施·使命（朱绩）：造成或受到伤害后，若本次伤害值等于其体力值 → 使命成功
        maybeHuanshiMission(state, attacker, target, amount)
        // 顽抗（谋淳于琼）：记录本回合对其造成过伤害的角色
        if (attacker && attacker !== target && hasSkill(target, 'chunyuqiong_mou_wankang')) {
            target.wankangSources = [...new Set([
                ...(target.wankangSources ?? []), indexOfGeneral(state, attacker),
            ])]
        }
    }
    // 忍戒（神司马懿）：锁定技，受到伤害后获得 X 枚“忍”（X 为伤害值）
    if (amount > 0 && hasSkill(target, 'simayi_shen_renjie')) {
        target.renjieMarks = renjieMarksOf(target) + amount
        addLog(state, `【${getGeneralName(target)}】【忍戒】获得${amount}枚“忍”（共${target.renjieMarks}枚）`)
    }
    // 吴景【流兵②】：标记此牌造成过伤害
    if (damageCardId) {
        const dmgCard = findCardAnywhere(state, damageCardId) ?? virtualCardRegistry.get(damageCardId)
        if (dmgCard) dmgCard.didDamage = true
        // 覆阵（SP文鸯）：记录此【杀】对哪些目标造成过伤害（摸牌数与“秘密目标是否受伤”都用它）
        if (dmgCard?.fuzhenTargets && amount > 0) {
            const fzIdx = indexOfGeneral(state, target)
            if (!(dmgCard.fuzhenDamaged ?? []).includes(fzIdx)) {
                dmgCard.fuzhenDamaged = [...(dmgCard.fuzhenDamaged ?? []), fzIdx]
            }
        }
        // 竭逐（朱绩）：同样记录造成过伤害的目标（收尾判定「全部命中」用）
        if (dmgCard?.jiezhuTargets && amount > 0) {
            const jzIdx = indexOfGeneral(state, target)
            if (!(dmgCard.jiezhuDamaged ?? []).includes(jzIdx)) {
                dmgCard.jiezhuDamaged = [...(dmgCard.jiezhuDamaged ?? []), jzIdx]
            }
        }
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
    addLog(state, `【${tgtName}】受到 ${amount} 点伤害，剩余 ${Math.max(0, target.hp)}/${target.maxHp}`, {
        // 伤害行的座位在这里是已知的：写成结构化字段，战略层的“谁在挨打”
        // 统计就不必再从中文名字反查（同名武将反查会归错人）
        visual: 'damage',
        targetSeats: [state.generals.indexOf(target)],
    })

    // ── 龙临（闪赵云）：因【龙临】的【决斗】受到伤害后，本阶段使用的下一张牌只能指定自己为目标
    if (target.longlinDuelCardId && damageCardId === target.longlinDuelCardId) {
        target.longlinDuelCardId = undefined
        target.onlySelfTargetPhase = true
        addLog(state, `【${tgtName}】【龙临】受到决斗伤害，本阶段使用的下一张牌只能指定自己为目标`)
    }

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
        const srcCard = findCardAnywhere(state, damageCardId) ?? virtualCardRegistry.get(damageCardId)
        const isRed = !!srcCard && (srcCard.suit === CardSuit.HEART || srcCard.suit === CardSuit.DIAMOND)
        const drawer = isRed ? attacker : target
        if (drawer && drawer.alive) {
            const bonus = drawCards(state, 1)
            drawer.hand.push(...bonus)
            addLog(state, `【${tgtName}】发动【耀武】，【${getGeneralName(drawer)}】摸一张牌`)
        }
    }

    // ── 推锋（界李通）：每造成1点伤害后，可以摸一张牌然后将一张牌置于武将牌上（“锋”）
    if (amount > 0 && attacker && attacker !== target && attacker.alive
        && hasSkill(attacker, 'litong_jie_tuifeng')) {
        const tuifengTimes = Math.min(Math.max(1, amount), 3)
        for (let ti = 0; ti < tuifengTimes; ti++) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: state.generals.indexOf(attacker),
                context: {
                    skillId: 'litong_jie_tuifeng',
                    skillName: '推锋',
                    description: `造成伤害后：摸一张牌，然后将一张牌置于武将牌上，称为“锋”（第${ti + 1}/${tuifengTimes}次）`,
                },
            })
        }
        addLog(state, `【${getGeneralName(attacker)}】可发动【推锋】（${tuifengTimes}次）`)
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

    // 阴锋（曹仁）：每回合首次造成伤害后，压体力上限并挂“伤害视为失去体力”
    maybeCaorenYinfengAfterDamage(state, attacker, target, amount)

    // 善断（周处）：回合外受到伤害后，最小可选数值+1（濒死时同样保留）
    if (target.alive) maybeShanduanDamage(state, target)

    if (target.alive && target.hp > 0) {
        // 亢锐（张翼-竞）：本回合首次受伤
        maybeKangrui(state, target, amount)

        // 失路（王瓘）：受到伤害后摸体力值数张牌，并令一名角色一张手牌视为【杀】
        maybeWangguanShilu(state, target)
        // 勤励（王皑）：受到1点伤害后摸一张并标记为“勤励”牌
        maybeWangaiQinliDamage(state, target, amount)
        // 矜谨（SP秦朗）：造成或受到伤害后
        if (attacker && attacker !== target) maybeQinlangSpJinjin(state, target, attacker)
        // 赏誉①（SP许靖）：标记的【杀】造成伤害后，许靖与使用者各摸一张牌
        maybeXujingShangyuDamage(state, attacker, damageCardId)
        // 才瑕（SP许靖）：造成或受到伤害后，摸至多 X 张牌
        maybeXujingSpCaixia(state, target)
        if (attacker && attacker !== target) maybeXujingSpCaixia(state, attacker)
        if (attacker && attacker !== target && attacker.alive) {
            maybeQinlangSpJinjin(state, attacker, target)
            // 擅专①（曹爽）：对其他角色造成伤害后，将其一张牌置于其判定区
            maybeCaoshuangShanzhuan(state, attacker, target)
        }
        // 分敌（闪朱儁）：此【杀】造成伤害后获得展示过的牌
        settleShanzhujunFendi(state, attacker, target, damageCardId)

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
        // 谋郭嘉的遗计与界郭嘉同一形态（摸两张 + 任意手牌分配），共用 guojia_jie_yiji 的结算
        const yijiSkillId = hasSkill(target, 'guojia_jie_yiji') || hasSkill(target, 'guojia_mou_yiji')
            ? 'guojia_jie_yiji'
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

        // 刚烈（夏侯惇 / 夏侯惇-竞）：每受1点伤害可发动一次
        queueGangliePrompts(state, target, attacker, amount)

        // 解围①（谋曹仁）：受到伤害后若武将牌背面朝上，选择翻面或获得1点护甲
        queueCaorenMouJieweiPrompt(state, target)

        // 忘隙：造成或受到 1 点伤害后，可与对方互动。
        // 李典：各摸一张；界李典：摸两张并交给对方一张（技能 id 带 _jie_ 段）
        if (attacker && attacker !== target) {
            const wangxiTimes = Math.min(Math.max(1, amount), 3)
            const wangxiId = (g: GeneralInstance): string | undefined =>
                hasSkill(g, 'lidian_jie_wangxi') ? 'lidian_jie_wangxi'
                    : hasSkill(g, 'lidian_wangxi') ? 'lidian_wangxi' : undefined
            const wangxiOwners = [attacker, target]
                .filter((g) => g.alive && !!wangxiId(g))
            for (const wxOwner of wangxiOwners) {
                const other = wxOwner === attacker ? target : attacker
                const skillId = wangxiId(wxOwner)!
                const jie = skillId === 'lidian_jie_wangxi'
                for (let wi = 0; wi < wangxiTimes; wi++) {
                    state.pendingResponseQueue.unshift({
                        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                        targetGeneralIndex: state.generals.indexOf(wxOwner),
                        context: {
                            skillId,
                            skillName: '忘隙',
                            description: jie
                                ? `摸两张牌，然后交给其一张牌（第${wi + 1}/${wangxiTimes}次）`
                                : `与其各摸一张牌（第${wi + 1}/${wangxiTimes}次）`,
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

        // 智愚（荀攸 / 界荀攸）：受伤后可摸一张牌；界版无论颜色都令伤害来源弃一张手牌
        const zhiyuJie = hasSkill(target, 'xunyou_jie_zhiyu')
        if (zhiyuJie || hasSkill(target, 'xunyou_zhiyu')) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: state.generals.indexOf(target),
                context: {
                    skillId: zhiyuJie ? 'xunyou_jie_zhiyu' : 'xunyou_zhiyu',
                    skillName: '智愚',
                    description: zhiyuJie
                        ? '摸一张牌并展示手牌，然后令伤害来源弃一张手牌'
                        : '摸一张牌并展示手牌；若颜色均相同，伤害来源弃一张手牌',
                    attackerIndex: attacker ? state.generals.indexOf(attacker) : -1,
                },
            })
            addLog(state, `【${tgtName}】可发动【智愚】`)
        }

        // 推锋（李通 / 界李通）：每受到1点伤害后可将一张牌置于武将牌上（“锋”）
        // 界版先摸一张牌再置牌，手牌 / 装备都空时仍可发动
        const tuifengJie = hasSkill(target, 'litong_jie_tuifeng')
        const tuifengCanPay = target.hand.length > 0 || Object.values(target.equip).some(Boolean)
        if (hasSkill(target, 'litong_tuifeng')
            && (tuifengJie ? (tuifengCanPay || state.deck.length > 0 || state.discard.length > 0) : tuifengCanPay)) {
            const tuifengTimes = Math.min(Math.max(1, amount), 3)
            for (let ti = 0; ti < tuifengTimes; ti++) {
                state.pendingResponseQueue.unshift({
                    type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                    targetGeneralIndex: state.generals.indexOf(target),
                    context: {
                        skillId: tuifengJie ? 'litong_jie_tuifeng' : 'litong_tuifeng',
                        skillName: '推锋',
                        description: tuifengJie
                            ? `摸一张牌，然后将一张牌置于武将牌上，称为“锋”（第${ti + 1}/${tuifengTimes}次）`
                            : `将一张牌置于武将牌上，称为“锋”（第${ti + 1}/${tuifengTimes}次）`,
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

        // 恢拓（界曹叡）：受到伤害后，令一名角色判定，红色回复1点体力，黑色摸X张牌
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

        // 明鉴（界曹叡）：被明鉴的角色于其下个回合首次造成伤害后，界曹叡可以发动一次【恢拓】
        if (amount > 0 && attacker && attacker !== target && attacker.mingjianHuituoOwner !== undefined
            && state.activeGeneralIndex === state.generals.indexOf(attacker)) {
            const mjOwner = state.generals[attacker.mingjianHuituoOwner]
            attacker.mingjianHuituoOwner = undefined
            if (mjOwner?.alive && hasSkill(mjOwner, 'caorui_huituo') && state.deck.length > 0) {
                state.pendingResponseQueue.unshift({
                    type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                    targetGeneralIndex: state.generals.indexOf(mjOwner),
                    context: {
                        skillId: 'caorui_huituo',
                        skillName: '恢拓',
                        description: `【${getGeneralName(attacker)}】首次造成伤害，令一名角色判定：红色其回复1点体力；黑色其摸X张牌`,
                        huituoAmount: amount,
                    },
                })
                addLog(state, `【${getGeneralName(mjOwner)}】【明鉴】令【${getGeneralName(attacker)}】首次造成伤害，可发动【恢拓】`)
            }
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


/** 领戍②（谋淳于琼）：每回合首次造成或受到伤害后，随机获得一张本回合进入弃牌堆的牌 */
function maybeLingshuDamageGain(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, 'chunyuqiong_mou_lingshu')) return
    if (general.lingshuTurn === state.turnSerial) return
    general.lingshuTurn = state.turnSerial
    const pool = state.discard.filter(c => c.discardTurn === state.turnSerial)
    if (pool.length === 0) return
    const card = pool[randomInt(pool.length)]
    const idx = state.discard.indexOf(card)
    if (idx >= 0) state.discard.splice(idx, 1)
    general.hand.push(card)
    addLog(state, `【${getGeneralName(general)}】【领戍】获得本回合进入弃牌堆的${cardFullName(card)}`)
}

/**
 * 濒死处理：从濒死者开始逆时针询问每个角色是否使用桃
 * 简化实现：自动检查所有角色手中的桃
 * TODO: 完整实现需要异步响应链
 */
/**
 * 涅槃（谋庞统）的结算：限定技，弃置区域内所有牌，摸两张，体力回复至2，复原武将牌并修改【连环】。
 * 发动即结束本次濒死，因此要作废其余针对该角色的救援询问，并补触发受伤后的被动技。
 */
/** 濒死已被技能救活：作废其余针对该角色的救援询问（桃 / 仁心 / 保族 / 陈情 / 酒诗） */
/**
 * 从濒死被救活后触发受伤被动技能（遗计/奸雄/反馈/刚烈）
 * 在 dealDamage 中 target.hp <= 0 时被动不触发，被救后在此补充触发
 */
/** 解围①（谋曹仁）：受到伤害后，若武将牌背面朝上，可选择翻面或获得1点护甲（每次伤害只问一次） */
function queueCaorenMouJieweiPrompt(state: GameState, target: GeneralInstance): void {
    if (!target.alive || !hasSkill(target, 'caoren_mou_jiewei')) return
    if (!target.flipped) return
    const ownerIdx = state.generals.indexOf(target)
    if (state.pendingResponseQueue.some((p) => pendingCtx(p).skillId === 'caoren_mou_jiewei'
        && p.targetGeneralIndex === ownerIdx)) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: ownerIdx,
        context: {
            skillId: 'caoren_mou_jiewei',
            skillName: '解围',
            description: '选择一项：1.翻面；2.获得1点“护甲”',
            options: [
                { action: 'flip', label: '翻面' },
                { action: 'armor', label: '获得1点“护甲”' },
            ],
        },
    })
    addLog(state, `【${getGeneralName(target)}】可发动【解围】`)
}

/** 刚烈（夏侯惇 / 夏侯惇-竞）：受伤后排队发动；竞版先选一名其他角色再判定，不要求伤害来源 */
function queueGangliePrompts(
    state: GameState,
    target: GeneralInstance,
    attacker: GeneralInstance | null | undefined,
    amount: number,
): void {
    // 谋夏侯惇【刚烈】不用判定牌，先于牌堆检查处理：一次伤害只问一次
    if (target.alive && hasSkill(target, 'xiahoudun_mou_ganglie')) {
        if (!attacker || !attacker.alive) return
        const mouOwnerIdx = state.generals.indexOf(target)
        const mouSrcIdx = state.generals.indexOf(attacker)
        const areaOf = (g: GeneralInstance) =>
            g.hand.length + Object.values(g.equip).filter(Boolean).length + g.judgeZone.length
        const canDiscard = areaOf(target) > 0 || (attacker !== target && areaOf(attacker) > 0)
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: mouOwnerIdx,
            context: {
                skillId: 'xiahoudun_mou_ganglie',
                skillName: '刚烈',
                description: '选择一项执行：1.弃置你或伤害来源的一张牌；2.对伤害来源造成1点伤害',
                options: [
                    ...(canDiscard ? [{ action: 'ganglie_mou_option1', label: '弃置你或伤害来源的一张牌' }] : []),
                    { action: 'ganglie_mou_option2', label: `对【${getGeneralName(attacker)}】造成1点伤害` },
                ],
                ganglieMouOwnerIndex: mouOwnerIdx,
                ganglieMouSourceIndex: mouSrcIdx,
            },
        })
        addLog(state, `【${getGeneralName(target)}】可发动【刚烈】`)
        return
    }
    if (!target.alive || state.deck.length === 0) return
    const tgtName = getGeneralName(target)
    if (hasSkill(target, 'xiahoudun_jing_ganglie')) {
        // 文本为“当你受到1点伤害后”：按点数逐次询问；判定对象由夏侯惇自己选
        if (!state.generals.some(g => g.alive && g !== target)) return
        for (let gi = 0; gi < amount; gi++) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: state.generals.indexOf(target),
                context: {
                    skillId: 'xiahoudun_jing_ganglie',
                    skillName: '刚烈',
                    description: `选择一名其他角色判定：红色你对其造成1点伤害、黑色你弃其一张牌（第${gi + 1}/${amount}次）`,
                },
            })
        }
        addLog(state, `【${tgtName}】可发动【刚烈】（${amount}次）`)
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

/** 断肠（界蔡文姬）：目标可失去的技能项（锁定/限定/觉醒技与已失去的技能不可选） */
/** 处理角色死亡：弃置所有牌、击杀奖励 */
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
/** 伤逝（界张春华）：手牌数小于已损失的体力值时，可以将手牌摸至该值 */
// ── 鲍信 ──────────────────────────────────────────────

/** 毅谋（鲍信）：一名角色受到伤害后，距离1以内可令其执行一项 */
/** 先辅：目标受到伤害后 */
/** 焚心（灵雎）：被你杀死的角色亮出身份牌前，可获得其武将牌上的技能 */
/**
 * 激昂②（界孙策）：每回合首次有【决斗】或红色【杀】因弃置进入弃牌堆后，
 * 孙策可失去1点体力并获得之
 */
/**
 * 纵玄（界虞翻）：你距离 1 以内角色的牌每回合第一次因弃置而置入弃牌堆时，
 * 可以将其中任意张牌置于牌堆顶。cards 必须已经进入 state.discard。
 */
/** 秉壹（界顾雍）：每阶段限一次，你的牌因弃置置入弃牌堆后，展示手牌，颜色均相同则你与至多X名角色各摸一张 */
/** 绝境（神赵云）：进入/脱离濒死状态时摸一张牌 */
/** 摸牌至手牌（返回实际摸到的张数）：技能结算的通用摸牌原语 */
/** 横置（触发结营加值、法恩询问） */
/** 镇胆②（闪赵云）：受伤后或轮末摸X张牌，然后本轮此技能失效 */
/** 宽释的伤害防止（dealDamage 前置检查） */
// ── SP蔡文姬 ──────────────────────────────────────────

/** 陈情（SP蔡文姬）：一名角色进入濒死状态时 */
/** 善断①：回合外受到伤害后，最小的可选数值+1（至多9） */
/** 怀远②：死亡时把“以此法增加的加值”交给一名其他角色 */
/** 卫戍②：自己的弃牌阶段外，弃置牌后弃置一名其他角色的一张牌 */
/** 落英（界曹植）：其他角色的牌因判定或弃置置入弃牌堆后，询问是否获得 */
/** 酒诗②：受到伤害后，若受伤时与现在均背面朝上，可翻面 */
/** 酒诗①：濒死需要【酒】时，若正面朝上可翻面视为使用【酒】 */
// ── 革制（族陈群）──

// ── 明典（族陈群）──

/** 族陈群 / 族陈泰：伤害结算后的触发 */
/** 族钟会 / 族钟毓：伤害后的挟术 / 惶汗 */
/** 探锋：造成伤害后按装备数差摸牌 */
// ── 挟术（族钟会）──────────────────────────────────────────────

/**
 * 挟术：当你使用牌造成伤害后，或受到牌造成的伤害后，你可以横置并弃置
 * 伤害牌名字数张牌，摸已损失体力值数张牌。若本回合有角色进入过濒死状态，本回合此技能失效。
 */
/**
 * 挟术的失效条件：本回合有角色进入过濒死状态，则本回合此技能失效。
 * 在 enterDyingState 里给场上持有【挟术】的角色打上本回合失效标记。
 */
// ── 惶汗（族钟毓）──────────────────────────────────────────────

/**
 * 惶汗：当你受到牌造成的伤害后，你可以摸伤害牌名字数张牌，弃置已损失体力值数张牌。
 * 然后若你本回合发动此技能的次数大于 1，你复原技能“保族”。
 */
// ── 保族（三名族钟氏各一份）────────────────────────────────────

/** 保族：当一名同族角色进入濒死状态时，你可以令其横置并回复 1 点体力（限定技） */
/** 受到伤害后：询问四论 */
// ── 赵俨：同协 ───────────────────────────────────────────────

/** “协”标记是否仍有效：标记来源（赵俨）存活 */
/** 同协②：逐个询问“协”角色是否防止伤害；返回是否还有询问排队 */
/** 同协②：目标受到伤害时，其他未失去过体力的“协”角色可防止；返回是否已暂停伤害结算 */
/** 受到伤害后：询问贤膺 */
export type { TongxieDamageQueue }
export { BAOZU_SKILL_IDS, CLAN_PREFIXES, GOUDE_DISCARD_HAND, GOUDE_DRAW, askChooseTarget, askJiushiAfterDamage, askJiushiDyingWine, askSkill, baozuSkillOf, cardCategoryLabel, checkMingzhe, clanOf, compensateGreenDragon, currentPhaseKey, drawForGeneral, enterDyingState, equipCardsOf, expAliveIdx, expAttackRange, fenjiActiveLoss, findCardAnywhere, findCardInHandOrEquip, handleDeath, handleZhongshiDamageHooks, handleZuDamageHooks, hasCardInArea, indexOfGeneral, isLimitedSkillSpent, isUniqueHandMax, lowValueCard, markGoude, markXieshuDisabled, maybeBaozu, maybeBingyiDiscard, maybeGezhi, maybeHuanghan, maybeJieQingxiOnUse, maybeJilueFangzhu, maybeKangrui, maybeShangshi, maybeSilunDamage, maybeTanfengDamage, maybeTongxieDamage, maybeXianyingDamage, maybeXieshu, expireXuehenCards, mingdianAvailableNames, mingdianCandidates, noteFenjiActiveLoss, pingjianSkillPool, pushTongxieDamageAsk, queueGangliePrompts, queueQianlongPrompt, removeCardFromHandOrEquip, sameClan, sameColorPairAvailable, seatOrderFrom, tongxieMarkActive, triggerExpansionDamageHooks, triggerKaigong, triggerQingjian, triggerShibei, triggerZhaxiang, virtualCardRegistry, zhanshenEffect }

initDamageTriggers({
    askChooseTarget,
    askSkill,
    drawForGeneral,
    loseHp,
    queueGangliePrompts,
    queueQianlongPrompt,
    triggerKaigong,
})

initDying({
    askChooseTarget,
    askSkill,
    drawForGeneral,
    triggerNishou,
})
