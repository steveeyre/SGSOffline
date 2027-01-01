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
    GamePhase,
    GameState,
    GeneralInstance,
    PendingDamageTail,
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
import { damageHooks, damageInterceptHooks, registerDamageHook, registerDamageInterceptHook, type DamageHook, type DamageHookInfo, type DamageInterceptArgs } from './damage-hook-registry'
import { enterDiscardPile } from './card-loss-hooks'
export { registerDamageHook, registerDamageInterceptHook, type DamageHook, type DamageHookInfo, type DamageInterceptArgs }
import { baoheBonusAgainst } from './shadow-cards'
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
import { consumeXushaoJieGrant } from './xushao-jie-grants'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { runDrawAmountHooks, runDrawDoneHooks, runDrawExtraHooks, runDrawGainedHooks, runDrawSourceHooks } from './draw-event-hooks'
import { runEquipLossVeto } from './equip-loss-hooks'
import { drawCards, ensureDeck } from '../deck'
import { getGeneralName, getMatchGeneralPool, getSkillDefById } from '../generals'
import { isSkillSuppressedByWansha, skillBlockedReason } from '../skill-state'
import { noteDeckDraws, recordDamage, recordKill } from '../combat-stats'
import { pendingCtx } from '../pending-context'
import { randomInt } from '../rng'
import { BAOZU_SKILL_IDS, CLAN_PREFIXES, clanOf, sameColorPairAvailable } from './base'
import { effectiveArmorOf, noteTongshangArmorEffect } from './tongshang-utils'
import { GOUDE_DISCARD_HAND, GOUDE_DRAW, baozuSkillOf, cardCategoryLabel, currentPhaseKey, currentRound, equipCardsOf, aliveGeneralIndices, generalAttackRange, fenjiActiveLoss, findCardAnywhere, findCardInHandOrEquip, hasCardInArea, indexOfGeneral, isHongyanHeart, isLimitedSkillSpent, isUniqueHandMax, initMaxHpZeroHook, lowValueCard, markCentralCard, markGoude, noteFenjiActiveLoss, notifyHpChanged, renjieMarksOf, sameClan, seatOrderFrom, spendRenjie, tryResetChain, virtualCardRegistry, zhanshenEffect } from './base'
import { noteSkillUsesReset } from '../rule-reconciler'
import { runDamageAftershocks, type DamageAftershockCtx } from './damage-aftershock'
import { runDamagePreventHooks, type DamagePreventCtx } from './damage-prevent-hooks'
import { notifyDamagePrevented } from './damage-prevented-hooks'
import { runDamageModifyHooks } from './damage-modify-hooks'
import { runHpLostHooks } from './hp-lost-hooks'
import { runDamagePreHooks, type DamagePreCtx } from './damage-pre-hooks'
import { armorIgnoredByHook, damageTreatedAsHpLoss, resolveHongyiOwner, runDamageNatureAsks } from './damage-hooks'
import { initDamageTriggers, triggerExpansionDamageHooks, maybeShangshi, triggerLingjuFenxin, triggerJiangJieDiscard, maybeBingyiDiscard, maybeZongxuan, triggerJuejing, triggerDamagePassiveSkills, triggerZhendanDraw, checkKuanshiPrevent, triggerChenqing, maybeShanduanDamage, maybeHuaiyuanDeathTransfer, maybeWeishuDiscard, askLuoying, askJiushiAfterDamage, askJiushiDyingWine, askGezhiForOwner, canGezhiOwner, maybeGezhi, mingdianAvailableNames, mingdianCandidates, handleZuDamageHooks, handleZhongshiDamageHooks, maybeTanfengDamage, maybeXieshu, expireXuehenCards, markXieshuDisabled, maybeHuanghan, maybeBaozu, maybeSilunDamage, tongxieMarkActive, pushTongxieDamageAsk, maybeTongxieDamage, maybeXianyingDamage } from './damage-triggers'
import type { TongxieDamageQueue } from './damage-triggers'
import { initDying, enterDyingState, handleDeath } from './dying'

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

/** 死志（SP貂蝉）的伤害后询问，注入方见 index.ts */
type SizhiAskHook = (state: GameState, general: GeneralInstance) => boolean
let sizhiAskHook: SizhiAskHook | undefined

export function initDiaochanSpSizhi(fn: SizhiAskHook): void {
    sizhiAskHook = fn
}

// 原先在本文件以 export function 声明、现已下沉到 damage-triggers 的符号，
// 保留出口以维持既有的 import 路径。
export { askLuoying, chainGeneral, checkKuanshiPrevent, drawCardsForGeneral, drawCardsToHand, drawToHand, maybeHuaiyuanDeathTransfer, maybeShanduanDamage, maybeWeishuDiscard, maybeZongxuan, triggerChenqing, triggerDamagePassiveSkills, triggerJiangJieDiscard, triggerJuejing, triggerLingjuFenxin, triggerXianfuDamage, triggerYimou, triggerZhendanDraw } from './damage-triggers'
export { duanchangSkillOptions, resolvePangtongNiepan } from './dying'


// ─────────────────────────────────────────────────────────────
// 明哲（诸葛瑾 / 界诸葛瑾）辅助：非自己回合使用/打出红色牌时摸1牌
// ─────────────────────────────────────────────────────────────

/** 明哲实现已下沉到 `zhugejin-skills.ts`：它由该包在模块求值时自行注册，核心只留出口 */
type MingzheCheckHook = (state: GameState, general: GeneralInstance, card: Card, immediate: boolean) => void
let mingzheCheckHook: MingzheCheckHook | undefined

export function initMingzheCheck(fn: MingzheCheckHook): void {
    mingzheCheckHook = fn
}

function checkMingzhe(state: GameState, general: GeneralInstance, card: Card, immediate = false): void {
    mingzheCheckHook?.(state, general, card, immediate)
}

/** 集智结算：摸 1 张并写日志；界黄月英摸到基本牌时再询问集智② */
function jizhiDrawOnce(state: GameState, general: GeneralInstance): void {
    const drawn = drawCards(state, 1)
    general.hand.push(...drawn)
    addLog(state, `【${getGeneralName(general)}】发动【集智】摸 1 张牌`)
    // 集智②（界黄月英）才有弃牌换手牌上限这一项
    const jizhiBasic = general.generalId === 'huangyueying_jie'
        ? drawn.find((c) => c.category === CardCategory.BASIC)
        : undefined
    if (jizhiBasic) {
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: indexOfGeneral(state, general),
            context: {
                skillId: 'huangyueying_jizhi',
                skillName: '集智',
                description: `弃置${cardFullName(jizhiBasic)}，令你本回合的手牌上限+1`,
                huangyueying_jizhi_cardId: jizhiBasic.id,
            },
        })
    }
}

/**
 * 集智（黄月英）：使用普通锦囊牌时询问是否摸一张（可选技，玩家/AI 都要回答）。
 *
 * 询问在 dispatchCardUse 的入口压入并延迟整张牌的结算，答完再重新进入；
 * 这样摸到的【无懈可击】还赶得上这张牌自己的无懈窗口。
 */
function askJizhiOnTrickUse(
    state: GameState,
    general: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
    extra?: Record<string, unknown>,
): void {
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'huangyueying_jizhi',
            skillName: '集智',
            description: `你使用${cardFullName(card)}，是否发动【集智】摸一张牌？`,
            huangyueying_jizhi_prompt: true,
            huangyueying_jizhi_cardId: card.id,
            huangyueying_jizhi_casterIndex: indexOfGeneral(state, general),
            huangyueying_jizhi_targetIndices: targets.map((t) => indexOfGeneral(state, t)),
            huangyueying_jizhi_extra: extra ?? {},
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【集智】`)
}

/**
 * 无懈响应链上的集智询问：这条分支不经过 dispatchCardUse/handleTrickCard，
 * 无懈本身又没有别的结算要等，答完直接摸牌即可。
 */
function askJizhiAfterNegate(state: GameState, general: GeneralInstance): void {
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'huangyueying_jizhi',
            skillName: '集智',
            description: '你打出了【无懈可击】，是否发动【集智】摸一张牌？',
            huangyueying_jizhi_drawAsk: true,
        },
    })
}

/** 泥首（屈晃）实现已下沉到 `quhuang-skills.ts`，该包模块求值时自行注册 */
type NishouHook = (state: GameState, owner: GeneralInstance, card: Card) => void
let nishouHook: NishouHook | undefined

export function initNishouHook(fn: NishouHook): void {
    nishouHook = fn
}

export function triggerNishou(state: GameState, owner: GeneralInstance, card: Card): void {
    nishouHook?.(state, owner, card)
}





/**
 * 亢锐（SP张翼）已迁到 `zhangyi-sp-skills.ts`，登记在锚点 `afterDamageAliveEarly` 的 order 10。
 * 它必须在 `damageTakenThisTurn` 累加之前跑，所以该锚点就放在累加之前的原位。
 */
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
        markCentralCard(state, card)
        enterDiscardPile(state, card)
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
            // 奇才②（界黄月英）：其他角色弃置你装备区里的防具牌时，取消之 → `huangyueying-skills.ts`
            const veto = runEquipLossVeto(state, general, slot)
            if (veto) return { error: veto }
            const card = general.equip[slot]!
            clearEquipSlot(state, general, slot)
            markCentralCard(state, card)
            enterDiscardPile(state, card)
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
    // 倾鼎 / 雄望等：摸牌前先让技能改写张数（0 表示本次摸牌被取消）
    count = runDrawAmountHooks(state, general, count)
    if (count <= 0) return []
    let drawn: Card[]
    if (!runDrawSourceHooks(state, general)) {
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
        // 雄望 / 倾鼎：记录这次摸牌的张数（按实际摸到的算）
        runDrawDoneHooks(state, general, drawn.length)
        // 腹鳞的“于回合内获得的牌”只统计本人回合内获得的牌
        if (state.activeGeneralIndex === state.generals.indexOf(general)) {
            general.gainedCardsThisTurn = (general.gainedCardsThisTurn ?? 0) + drawn.length
        }
        // 清俭（界夏侯惇）等「获得牌后」钩子：各技能包登记在 draw-event-hooks，落点与原内联一致
        runDrawGainedHooks(state, general, drawn.length, drawn)
        markGoude(state, general, GOUDE_DRAW)
    }
    // 展骥（SP庞统）：出牌阶段内不因此技能摸牌时，摸一张 → `pangtong-sp-skills.ts`
    runDrawExtraHooks(state, general, drawn)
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
    // 同协（赵俨）：记录「本回合失去过体力」——不管失去体力时是否已有“协”标记都要记，
    // 否则在本回合早些时候（获得标记之前）失去过体力的角色会被误当成「未失去过体力」
    target.hpLostTurn = state.turnSerial
    target.loseHpSeq = (target.loseHpSeq ?? 0) + 1
    if (target.tongxieBy !== undefined) target.tongxieLostHpTurn = state.turnSerial
    addLog(state, `【${getGeneralName(target)}】失去${amount}点体力，剩余 ${Math.max(0, target.hp)}/${target.maxHp}`)
    const lostSeat = state.generals.indexOf(target)
    if (lostSeat >= 0) addFx(state, { kind: 'lose_hp', actor: lostSeat, amount })
    notifyHpChanged(state, target, hpBeforeLose)
    // 失去体力后的技能钩子（诈降等）：各技能包登记在 hp-lost-hooks，核心不再认武将
    runHpLostHooks({ state, target, amount })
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


/** 评荐（许劭）：实现已下沉到 `xushao-skills.ts`，该包模块求值时自行注册 */
type PingjianHook = (state: GameState, owner: GeneralInstance, timing: 'action' | 'end' | 'damage') => void
let pingjianHook: PingjianHook | undefined

export function initPingjianHook(fn: PingjianHook): void {
    pingjianHook = fn
}

export function maybePingjian(
    state: GameState,
    owner: GeneralInstance,
    timing: 'action' | 'end' | 'damage' = 'action',
): void {
    pingjianHook?.(state, owner, timing)
}



/**
 * 评鉴（界许劭）：从“访客”临时选定的技能在对应时机实际发动后，
 * 消耗该临时技能并询问移去哪一张“访客”（不是获得技能）。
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
    if (def) addLog(state, `【${getGeneralName(general)}】【评鉴】发动【${def.name}】`)
    consumeXushaoJieGrant(state, general, granted)
}

/**
 * 极略·放逐（神司马懿）已迁到 `simayi-shen-skills.ts`，
 * 登记在 `afterDamageAliveCard` 的 order 50（潜龙之后、评鉴之前）。
 */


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

/**
 * 失路（王瓘）已迁到 `wangguan-skills.ts`（锚点 `afterDamageAliveEarly` order 20）；
 * 勤励（王皑）已迁到 `wangyun-zu-skills.ts`（同一锚点 order 30）。
 */


/** 仁政（骆统）：实现已下沉到 `luotong-skills.ts`，该包模块求值时自行注册 */
type RenzhengHook = (state: GameState, done: Set<string>) => void
let renzhengHook: RenzhengHook | undefined

export function initRenzhengHook(fn: RenzhengHook): void {
    renzhengHook = fn
}

/** 一次伤害被减少或防止后摸一张牌（同一伤害只结算一次，去重键 `renzheng`） */
function notifyRenzhengOnce(state: GameState, done: Set<string>): void {
    renzhengHook?.(state, done)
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
    if (opts?.noDamageSource) attacker = null
    for (const hook of damageHooks) {
        amount = hook(state, attacker, target, amount, {
            cardId: damageCardId,
            fromSlash: opts?.fromSlash,
            fromDuel: opts?.fromDuel,
            cardName: damageCardId ? hookCardNameOf(state, damageCardId) : undefined,
            nature: opts?.nature,
        })
    }
    if (amount <= 0) {
        if (damageCardId) notifyDamagePrevented(state, attacker, target, damageCardId)
        return
    }
    // 伤害被询问打断后，恢复时会从函数开头重跑；静态修正只结算一次。
    const staticDone = new Set(opts?.staticApplied ?? [])
    const resumeOpts = (extra: DamageOpts = {}): DamageOpts => ({
        ...(opts ?? {}),
        ...extra,
        staticApplied: [...staticDone],
    })
    // 最前段钩子的上下文（刚直 / 异合 / 进谏）：amount 用可变盒子，改了值由调用方读回
    const preCtx = (): DamagePreCtx => ({
        state, attacker, target, amount: { value: amount }, damageCardId, opts, staticDone,
        resume: resumeOpts,
    })
    // ── 刚直（审配）：见 `shenpei-skills.ts`。放在最前面，与原来一致：
    //    它已经不是「伤害」，护甲 / 防具 / 防止伤害类效果都不再参与
    const convertCtx = preCtx()
    if (runDamagePreHooks('convert', convertCtx)) return
    amount = convertCtx.amount.value
    // ── 识预（王元姬）：被标记角色本轮下一次对王元姬的伤害被防止
    //    直接内联而不从 wangyuanji-skills 导入：那边的结算要用 dealDamage，反向引用会成环
    if (attacker && attacker !== target && attacker.shiyuGuardOwner !== undefined) {
        const guardOwner = state.generals[attacker.shiyuGuardOwner]
        if (attacker.shiyuGuardRound !== (state.roundSerial ?? 0)) {
            attacker.shiyuGuardOwner = undefined
            attacker.shiyuGuardRound = undefined
        } else if (guardOwner === target && guardOwner.alive) {
            attacker.shiyuGuardOwner = undefined
            attacker.shiyuGuardRound = undefined
            addLog(state, `【${getGeneralName(target)}】【识预】防止了【${getGeneralName(attacker)}】的这次伤害`)
            if (damageCardId) notifyDamagePrevented(state, attacker, target, damageCardId)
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
            notifyDamagePrevented(state, attacker, target, damageCardId)
            return
        }
    }
    // ── 椎锋（文鸯）：因发动【椎锋】使用的【决斗】即将受到伤害时，防止此伤害且此技能视为未发动过
    if (target.zhuifengDuelCardId && damageCardId === target.zhuifengDuelCardId) {
        target.zhuifengDuelCardId = undefined
        target.zhuifengDisabledTurn = undefined
        const used = target.skillsUsedThisTurn
        const lastIdx = used.lastIndexOf('wenyang_zhuifeng')
        if (lastIdx >= 0) used.splice(lastIdx, 1)
        // “视为未发动过”要回到本阶段发动前的状态：文本档计数（出牌阶段限一次）、
        // 通用每回合计数与对账器计数一并撤销，否则下次出牌仍会被“次数已用完”拦下。
        const zfPhaseMap = target.skillUsesByPhase
        const zfPhaseKey = `${currentPhaseKey(state)}|wenyang_zhuifeng`
        if (zfPhaseMap && (zfPhaseMap[zfPhaseKey] ?? 0) > 0) {
            zfPhaseMap[zfPhaseKey] = (zfPhaseMap[zfPhaseKey] ?? 0) - 1
        }
        if (target.skillUseCountsThisTurn?.wenyang_zhuifeng) {
            target.skillUseCountsThisTurn.wenyang_zhuifeng -= 1
        }
        noteSkillUsesReset(state, target, 'wenyang_zhuifeng')
        addLog(state, `【${getGeneralName(target)}】【椎锋】防止了此伤害，此技能视为未发动过`)
        notifyDamagePrevented(state, attacker, target, damageCardId)
        return
    }
    // 伤害被询问打断后，恢复时会从函数开头重跑；静态修正只结算一次。
    const preAdjustAmount = amount
    // ── 异合（SP荀彧）：见 `xunyu-sp-skills.ts`，可能把伤害 +1 或让双方各摸两张
    const yiheCtx = preCtx()
    runDamagePreHooks('yihe', yiheCtx)
    amount = yiheCtx.amount.value
    // ── 奋剑（夏侯荣）：发动后到本回合结束，自己受到的伤害+1；标记按回合序号判定，
    //    回合一变自然失效，无需额外清理
    if (amount > 0 && target.fenjianPenaltyTurn === (state.turnSerial ?? 0) && !staticDone.has('fenjian')) {
        staticDone.add('fenjian')
        amount += 1
        addLog(state, `【${getGeneralName(target)}】【奋剑】本回合受到的伤害+1，此伤害+1`)
    }
    // 伤害属性（归一化）：原先在中段才取，现在提前到防止钩子的上下文定义之前——
    // 修好（`xiuhao` stage）比原来那处更早，而 `preventCtx()` 一取就会读到它
    let nature = opts?.nature ?? 'normal'
    // 劫火（闪周瑜）：场上下次出现的伤害改为3点火焰伤害，并记录造成者供使命判定
    if (amount > 0 && !staticDone.has('zhouyuShanJiehuo')) {
        for (let hi = 0; hi < state.generals.length; hi++) {
            const hg = state.generals[hi]
            if (!hg?.alive || !hg.zhouyuShanJiehuoActive) continue
            staticDone.add('zhouyuShanJiehuo')
            hg.zhouyuShanJiehuoActive = false
            hg.zhouyuShanJiehuoResolvedAttackerIndex = attacker ? state.generals.indexOf(attacker) : -1
            amount = 3
            nature = 'fire'
            addLog(state, `【${getGeneralName(hg)}】【劫火】场上下次伤害改为3点火焰伤害`)
            break
        }
    }
    // 英博（谋吕蒙）：本轮已有角色使用过同名伤害牌 ⇒ 此牌改为火属性且伤害+1
    if (amount > 0 && damageCardId && !staticDone.has('yingbo')) {
        const yingboCard = findCardAnywhere(state, damageCardId) ?? virtualCardRegistry.get(damageCardId)
        if (yingboCard?.yingboFire) {
            staticDone.add('yingbo')
            nature = 'fire'
            if (yingboCard.yingboBonus) {
                amount += 1
                addLog(state, `【英博】${attacker ? getGeneralName(attacker) : '某角色'}的此牌改为火属性伤害且伤害+1`)
            }
        }
    }
    // 奋钺（皇甫嵩）：记下「本回合有角色受到过属性伤害」，供每回合结束时判定
    if (amount > 0 && nature !== 'normal') {
        state.elementalDamageTurn = state.turnSerial ?? 0
    }
    // 结算前段的防止 / 改判钩子上下文：每次调用现取，`amount` 是当时已叠完的值
    const preventCtx = (): DamagePreventCtx => ({
        state,
        attacker,
        target,
        amount,
        damageCardId,
        nature,
        opts,
        staticDone,
        resume: resumeOpts,
        loseHp,
    })
    // ── 进谏（骆统）：见 `luotong-skills.ts`。文案是「你可以」：先询问，确认后才加/减；
    //    上一次发动留下的反向修正仍自动生效
    const jinjianCtx = preCtx()
    if (runDamagePreHooks('jinjian', jinjianCtx)) {
        if (damageCardId) notifyDamagePrevented(state, attacker, target, damageCardId)
        return
    }
    amount = jinjianCtx.amount.value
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
    // ── 修好（邓芝）：见 `dengzhi-skills.ts`。位置同协之后、潜袭之前，可防止此伤害
    if (runDamagePreventHooks('xiuhao', preventCtx())) { if (damageCardId) notifyDamagePrevented(state, attacker, target, damageCardId); return }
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
    // 亢锐（SP张翼）：本回合造成伤害后手牌上限为0；选择“伤害+1”时本次伤害+1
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
    // 饮战（势魏延）：加伤与「结算结束后弃牌」由技能包登记的伤害钩子接管（damage-hooks 之外的单向边）
    // 背誓（闪司马懿）：于其回合内失去过装备牌的角色，下次受到的伤害+1
    if (amount > 0 && target.beishiMark) {
        amount += 1
        target.beishiMark = undefined
        addLog(state, `【${getGeneralName(target)}】因【背誓】受到的伤害+1`)
    }

    // ── 造成伤害时改属性（覆火等）：条件与询问都由注册钩子处理，返回 true 表示已入队询问
    if (amount > 0 && runDamageNatureAsks({
        state, attacker, target, amount, damageCardId, nature, opts,
        resume: (extra) => resumeOpts((extra ?? {}) as DamageOpts),
    })) return

    // 誓仇（SP马超）：累计本张【杀】造成的伤害，结算结束后判定是否摸牌
    if (attacker && damageCardId && attacker.shichouCardId === damageCardId) {
        attacker.shichouDamage = (attacker.shichouDamage ?? 0) + amount
    }

    // ── 公清（潘濬）：见 `panjun-skills.ts`。锁定技，据来源攻击范围把伤害调整为 1 或防止此伤害
    amount = runDamageModifyHooks('gongqing', {
        state, attacker, target, damageCardId, nature, opts, staticDone,
    }, amount)
    if (amount > 0 && runDamagePreventHooks('gongqing', preventCtx())) {
        if (damageCardId) notifyDamagePrevented(state, attacker, target, damageCardId)
        return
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
    // ── 无双②（谋吕布）：见 `huanjie-skills.ts`。位置卡在凌人与绝烈之间，单独一个 stage
    amount = runDamageModifyHooks('wushuang', {
        state, attacker, target, damageCardId, nature, opts, staticDone,
    }, amount)
    if (amount > 0 && attacker && damageCardId && attacker.juelieUsedCardId === damageCardId) {
        // 本次【杀】发动过【绝烈】：记下回合，若因此【杀】杀死角色由击杀钩子摸至体力上限
        // 不对标记做清除：【杀】可能有多个目标，每个目标的伤害都要单独判定
        attacker.juelieKillTurn = state.turnSerial
        // 只有「牌型较大」的目标才 +1 伤害
        const juelieBonusTargets = attacker.juelieBonusTargets ?? []
        if (juelieBonusTargets.includes(state.generals.indexOf(target))) {
            amount += 1
            addLog(state, `【${getGeneralName(attacker)}】【绝烈】此【杀】伤害+1`)
        }
    }

    // ── 荡异（司马昭）：造成伤害时 +1，本局限 X 次（先挂人工确认；确认后恢复结算在此叠加）
    if (amount > 0 && attacker && opts?.dangyiBonus && !staticDone.has('dangyi')) {
        staticDone.add('dangyi')
        amount += 1
        addLog(state, `【${getGeneralName(attacker)}】【荡异】此伤害+1（剩余${attacker.dangyiLeft ?? 0}次）`)
    }
    // ── 暴喝（SP张飞）：有目标响应此【杀】后，对其余目标伤害+1
    if (amount > 0 && damageCardId && baoheBonusAgainst(damageCardId, state.generals.indexOf(target))) {
        amount += 1
        addLog(state, `【暴喝】有目标响应了此【杀】，伤害+1`)
    }
    // ── 恪守（陆抗）：见 `lukang-skills.ts`。位置在绝烈之后、竭缘之前
    if (runDamagePreventHooks('keshou', preventCtx())) { if (damageCardId) notifyDamagePrevented(state, attacker, target, damageCardId); return }

    // ── 竭缘（灵雎）：见 `lingju-skills.ts`。位置在恪守之后
    if (runDamagePreventHooks('jieyuan', preventCtx())) { if (damageCardId) notifyDamagePrevented(state, attacker, target, damageCardId); return }

    // ── 武烈（界孙坚）：有“烈”标记的角色受到伤害时，防止此伤害并移去1个“烈”
    if (amount > 0 && (target.lieMarks ?? 0) > 0) {
        target.lieMarks = (target.lieMarks ?? 1) - 1
        addLog(state, `【${getGeneralName(target)}】的“烈”防止了${amount}点伤害，移去1个“烈”`
            + `（剩余${target.lieMarks}）`)
        if (damageCardId) notifyDamagePrevented(state, attacker, target, damageCardId)
        return
    }

    // ── 宽释（阚泽）：改为“受到第2点伤害后回复1点体力”，在伤害结算后处理

    // ── 绝情（界张春华）：不再是结算前改写，改为伤害后弃牌，见 `zhangchunhua-skills.ts`

    // ── 阴锋（曹仁）：被标记的角色造成与受到的伤害均视为失去体力
    if (amount > 0 && (damageTreatedAsHpLoss(state, attacker) || damageTreatedAsHpLoss(state, target))) {
        addLog(state, `【${getGeneralName(target)}】受【阴锋】影响，${attacker && attacker !== target ? `【${getGeneralName(attacker)}】的` : ''}${amount}点伤害视为失去体力`)
        loseHp(state, target, amount)
        return
    }

    // ── 利熏①（李肃）：见 `lisu-skills.ts`，按「阴锋之后、制蛮之前」的位置跑钩子
    if (runDamagePreventHooks('lixun', preventCtx())) { if (damageCardId) notifyDamagePrevented(state, attacker, target, damageCardId); return }

    // ── 制蛮（马谡）：见 `masu-skills.ts`，按「利熏之后、倾袭之前」的位置跑钩子
    if (runDamagePreventHooks('zhiman', preventCtx())) { if (damageCardId) notifyDamagePrevented(state, attacker, target, damageCardId); return }

    // 倾袭（界曹休）：使用【杀】时由目标选择弃牌或伤害+1，见 `caoxiu-skills.ts` 的 maybeJieQingxiOnUse

    // ── 倾袭（曹休）：见 `caoxiu-skills.ts`，按「制蛮之后、怀橘之前」的位置跑钩子
    if (runDamagePreventHooks('qingxi', preventCtx())) { if (damageCardId) notifyDamagePrevented(state, attacker, target, damageCardId); return }

    // ── 怀橘（陆绩）：有“橘”的角色受到伤害时**可以**防止此伤害并移去 1 个“橘”。
    //    文案是「其可以」，所以询问发给“橘”的持有者，见 `luji-skills.ts`；位置仍在倾袭之后
    if (runDamagePreventHooks('huaiyu', preventCtx())) { if (damageCardId) notifyDamagePrevented(state, attacker, target, damageCardId); return }

    // ── 伤害值修正（链祸 / 骄恣 / 畜鸣）：见 `cenhun-skills` / `quyi-skills` / `chengji-skills`，
    //    三者按 10 / 20 / 30 / 40 串行，保持原「链祸 → 骄恣来源 → 骄恣受方 → 畜鸣」的顺序
    amount = runDamageModifyHooks('amount', {
        state, attacker, target, damageCardId, nature, opts, staticDone,
    }, amount)

    // ── 防具伤害修正（青釭剑 / 陷阵 / 无前无视防具）
    const armorIgnored = opts?.ignoresArmor === true
        || xianzhenIgnoresArmor(state, attacker, target)
        || armorIgnoredByHook(state, target)
    const dmgArmor = (!opts?.skipArmor && !armorIgnored) ? effectiveArmorOf(state, target) : undefined
    if (dmgArmor) {
        if (dmgArmor.card.name === EquipmentCardName.VINE) {
            if (opts?.fromSlash && nature === 'normal') {
                addLog(state, `【${getGeneralName(target)}】的【藤甲】使普通【杀】无效`)
                if (damageCardId) notifyDamagePrevented(state, attacker, target, damageCardId)
                                return
            }
            if (nature === 'fire') {
                amount += 1
                addLog(state, `【${getGeneralName(target)}】的【藤甲】被火焰引燃，伤害+1`)
                noteTongshangArmorEffect(state, target, dmgArmor.shared)
            }
        } else if (dmgArmor.card.name === EquipmentCardName.SILVER_LION && amount > 1) {
            addLog(state, `【白银狮子】防止多余的伤害（${amount} → 1）`)
            amount = 1
            noteTongshangArmorEffect(state, target, dmgArmor.shared)
        }
    }

    // ── 弘仪（羊徽瑜）：被标记的角色造成伤害时，其判定，红色受伤角色摸一张牌，黑色此伤害-1
    if (amount > 0 && attacker && attacker !== target && attacker.alive
        && attacker.hongyiOwnerIndex !== undefined && !staticDone.has('hongyi')) {
        const hongyiOwner = resolveHongyiOwner(state, attacker.hongyiOwnerIndex)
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

    // ── 天香（小乔 / 界小乔）：见 `xiaoqiao-skills.ts`，按「弘仪之后、别君之前」的位置跑钩子
    if (runDamagePreventHooks('tianxiang', preventCtx())) { if (damageCardId) notifyDamagePrevented(state, attacker, target, damageCardId); return }

    // ── 别君②（李婉）：见 `sunquan-zhi-skills.ts`，按「天香之后、帷幕之前」的位置跑钩子
    if (runDamagePreventHooks('biejun', preventCtx())) { if (damageCardId) notifyDamagePrevented(state, attacker, target, damageCardId); return }

    // ── 帷幕②（界贾诩）：见 `jiaxu-skills.ts`，按「别君之后、护甲抵扣之前」的位置跑钩子
    if (runDamagePreventHooks('weimu', preventCtx())) { if (damageCardId) notifyDamagePrevented(state, attacker, target, damageCardId); return }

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
        if (amount <= 0) {
            if (damageCardId) notifyDamagePrevented(state, attacker, target, damageCardId)
            return
        }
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
    if (attacker) {
        const attackerIdx = state.generals.indexOf(attacker)
        if (attackerIdx >= 0) {
            const damagedBy = target.roundDamagedByIndices ?? []
            if (!damagedBy.includes(attackerIdx)) target.roundDamagedByIndices = [...damagedBy, attackerIdx]
        }
    }
    notifyHpChanged(state, target, hpBeforeDamage)
    // 濒死插入：扣减体力后若体力值不大于 0，必须立即进入濒死结算；
    // 「受到伤害后」等时点在濒死（求桃/阵亡）完整结算后才继续触发。
    const tailDesc: PendingDamageTail = {
        attackerIndex: attacker ? state.generals.indexOf(attacker) : -1,
        targetIndex: state.generals.indexOf(target),
        amount,
        damageCardId,
        nature,
        opts: opts as unknown as Record<string, unknown> | undefined,
        jiushiFlippedAtDamage,
        preAdjustAmount,
        armorBroken,
        enteredDying: target.hp <= 0,
        duwuJieOwnerIndex: opts?.duwuJieOwnerIndex,
    }
    if (target.hp <= 0) {
        if (!state.pendingDamageTails) state.pendingDamageTails = []
        state.pendingDamageTails.push(tailDesc)
        enterDyingState(state, attacker, target, damageCardId, amount, true, jiushiFlippedAtDamage)
        // 濒死可能在 enterDyingState 内被同步救活（龙烬/还阴等）或直接阵亡；
        // 异步求桃路径由 triggerDamagePassiveSkills / handleDeath 负责续接。
        if (!target.alive || target.hp > 0) resumeDeferredDamageTail(state, target)
        return
    }
    runDamageTail(state, tailDesc)
}



/**
 * 涅槃（界庞统）的结算：限定技，弃置区域内所有牌，摸两张，体力回复至2，复原武将牌并修改【连环】。
 * 发动即结束本次濒死，因此要作废其余针对该角色的救援询问，并补触发受伤后的被动技。
 */
/** 濒死已被技能救活：作废其余针对该角色的救援询问（桃 / 仁心 / 保族 / 陈情 / 酒诗） */
/**
 * 从濒死被救活后触发受伤被动技能（遗计/奸雄/反馈/刚烈）
 * 在 dealDamage 中 target.hp <= 0 时被动不触发，被救后在此补充触发
 */

/** 断肠（界蔡文姬）：目标可失去的技能项（锁定/限定/觉醒技与已失去的技能不可选） */
/** 处理角色死亡：弃置所有牌、击杀奖励 */
/** 清俭（界夏侯惇）：摸牌阶段外获得牌后，可将一张牌交给其他角色，当前回合角色手牌上限+1 */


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
    immediate = false,
): void {
    const pending = {
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: { skillId, skillName, description, candidateIndices, ...extra },
    }
    // immediate：受到伤害后等时点触发的询问必须排在已在队里的后续响应（如群伤的下一个目标）之前
    if (immediate) state.pendingResponseQueue.unshift(pending)
    else state.pendingResponseQueue.push(pending)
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
export { BAOZU_SKILL_IDS, CLAN_PREFIXES, GOUDE_DISCARD_HAND, GOUDE_DRAW, askChooseTarget, askJiushiAfterDamage, askJiushiDyingWine, askGezhiForOwner, canGezhiOwner, askSkill, baozuSkillOf, cardCategoryLabel, checkMingzhe, clanOf, currentPhaseKey, drawForGeneral, enterDyingState, equipCardsOf, aliveGeneralIndices, generalAttackRange, fenjiActiveLoss, findCardAnywhere, findCardInHandOrEquip, handleDeath, handleZhongshiDamageHooks, handleZuDamageHooks, hasCardInArea, indexOfGeneral, isLimitedSkillSpent, isUniqueHandMax, lowValueCard, markGoude, markXieshuDisabled, maybeBaozu, maybeBingyiDiscard, maybeGezhi, maybeHuanghan, maybeShangshi, maybeSilunDamage, maybeTanfengDamage, maybeTongxieDamage, maybeXianyingDamage, maybeXieshu, expireXuehenCards, mingdianAvailableNames, mingdianCandidates, noteFenjiActiveLoss, pingjianSkillPool, pushTongxieDamageAsk, removeCardFromHandOrEquip, sameClan, sameColorPairAvailable, seatOrderFrom, tongxieMarkActive, triggerExpansionDamageHooks, askJizhiAfterNegate, askJizhiOnTrickUse, jizhiDrawOnce, virtualCardRegistry, zhanshenEffect }


interface DamageTailRuntime {
    amount: number
    damageCardId?: string
    nature: 'normal' | 'fire' | 'thunder'
    opts?: DamageOpts
    jiushiFlippedAtDamage: boolean
    preAdjustAmount: number
    armorBroken: number
}

function runDamageTail(state: GameState, tail: PendingDamageTail): void {
    const attacker = tail.attackerIndex >= 0 ? (state.generals[tail.attackerIndex] ?? null) : null
    const target = state.generals[tail.targetIndex]
    if (!target) return
    const { amount, damageCardId, nature, jiushiFlippedAtDamage, preAdjustAmount, armorBroken } = tail
    const opts = tail.opts as unknown as DamageOpts | undefined
    // 黩武（界诸葛恪）：因本次伤害进入濒死的目标，若在濒死结算结束后存活，来源失去1点体力且本回合【黩武】失效。
    // 伤害尾在目标阵亡时也会由 handleDeath 续接，届时 target.alive 为 false，不触发。
    if (tail.enteredDying && tail.duwuJieOwnerIndex !== undefined && target.alive && target.hp > 0) {
        const duwuOwner = state.generals[tail.duwuJieOwnerIndex]
        if (duwuOwner?.alive) {
            duwuOwner.duwuLockedThisPhase = true
            addLog(state, `【${getGeneralName(duwuOwner)}】【黩武】${getGeneralName(target)}于濒死结算后存活，失去1点体力且本回合【黩武】失效`)
            loseHp(state, duwuOwner, 1)
        }
    }
    runDamageAftershocks('afterHp', { state, attacker, target, amount, damageCardId, nature })
    // 领戍②（谋淳于琼）：每回合首次造成或受到伤害后，随机获得一张本回合进入弃牌堆的牌
    if (amount > 0) {
        // 领戍（5/7）、还施（10）、顽抗（15）、忍戒（20）都在 afterDamage 锚点，按 order 复原原顺序
        runDamageAftershocks('afterDamage', { state, attacker, target, amount, damageCardId, nature })
    }
    // 吴景【流兵②】与结算后效：先标记「此牌造成过伤害」，再把牌交给各技能包（覆阵 / 竭逐 / 烬灭）
    if (damageCardId) {
        const dmgCard = findCardAnywhere(state, damageCardId) ?? virtualCardRegistry.get(damageCardId)
        if (dmgCard) {
            dmgCard.didDamage = true
            dmgCard.lianzhanDamageCount = (dmgCard.lianzhanDamageCount ?? 0) + 1
        }
        runDamageAftershocks('afterDamageCard', {
            state, attacker, target, amount, damageCardId, nature, card: dmgCard,
        })
    }
    // 抚蛮（马忠，order 10）→ 御策（满宠，order 20）：各技能包登记在 afterDamageCardPost
    runDamageAftershocks('afterDamageCardPost', {
        state, attacker, target, amount, damageCardId, nature, fromSlash: !!opts?.fromSlash,
    })
    // 评荐（许劭）：受到伤害后也可发动（技能判定已随实现下沉到 `xushao-skills.ts`）
    if (amount > 0 && target.alive) {
        maybePingjian(state, target, 'damage')
    }
    // 死志（SP貂蝉）：受到伤害后可摸两张牌并拼点。
    // 拼点流程所在的模块会反向 import 本文件，静态引入会把 damage 的顶层初始化拖进环里
    // （luxun-shan 的伤害钩子注册会在 damageHooks 还没建好时执行），因此按 initXxx 口径注入。
    // 技能判定在 `maybeDiaochanSpSizhi` 内已有一份，这里不再重复判。
    if (amount > 0 && target.alive) {
        sizhiAskHook?.(state, target)
    }
    // 辟田（郑浑）：技能包登记在 afterDamagePitian（被 评荐 / 死志 隔开，故独立锚点）
    runDamageAftershocks('afterDamagePitian', { state, attacker, target, amount, damageCardId, nature })
    // 酒诗（界曹植）：受到伤害后，若于受到此伤害时与现在均背面朝上，可翻面
    if (amount > 0) askJiushiAfterDamage(state, target, jiushiFlippedAtDamage)
    // 穿屋（张华）：技能包登记在 afterDamageChuanwu（被 酒诗 隔开，故独立锚点，排在酒诗之后）
    runDamageAftershocks('afterDamageChuanwu', { state, attacker, target, amount, damageCardId, nature })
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

    // ── 牌生效、伤害日志之后的收尾段：狭援(10) → 悲歌(20) → 酒池(30) → 耀武(40)
    //    → 推锋(50) → 狂骨(60) → 智迟(70)；各技能包登记在 afterDamageSettled，order 复原原内联顺序
    runDamageAftershocks('afterDamageSettled', {
        state, attacker, target, amount, damageCardId, nature,
        fromSlash: !!opts?.fromSlash, fromDuel: !!opts?.fromDuel, armorBroken,
    })

    // ── 造成/受到伤害后的触发
    triggerExpansionDamageHooks(state, attacker, target, amount, damageCardId, nature, !!opts?.fromSlash)

    // ── 矢北（沮授）等「damageTakenThisTurn 累加之前」的锁定技：锚点 beforeDamageTakenAccrual
    // 判据 damageTakenThisTurn 必须在结算之后累加，故此处先判断再累加。
    // 若其中某条锁定技的「失去体力」使角色进入濒死，钩子会置 ctx.dyingQueued，
    // 据此跳过函数末尾的濒死入队（否则会出现两次濒死询问）
    const preAccrualCtx: DamageAftershockCtx = {
        state, attacker, target, amount, damageCardId, nature,
    }
    runDamageAftershocks('beforeDamageTakenAccrual', preAccrualCtx)
    let dyingHandledByShibei = preAccrualCtx.dyingQueued === true

    // ── 被动技能触发：受伤后（仅存活且未濒死时触发）

    // 阴锋（曹仁）：每回合首次造成伤害后，压体力上限并挂“伤害视为失去体力”
    runDamageAftershocks('afterDamageAny', { state, attacker, target, amount, damageCardId, nature })

    // 善断（周处）：回合外受到伤害后，最小可选数值+1（濒死时同样保留）
    if (target.alive) maybeShanduanDamage(state, target)

    if (target.alive && target.hp > 0) {
        // 亢锐(10) → 失路(20) → 勤励(30)：各技能包登记在 afterDamageAliveEarly，
        // 位置即原内联处（`damageTakenThisTurn` 累加之前、矜谨之前）
        runDamageAftershocks('afterDamageAliveEarly', { state, attacker, target, amount, damageCardId, nature })
        // 矜谨·目标侧（SP秦朗）：各技能包登记在 afterDamageAliveJinjin（勤励之后、赏誉之前）
        runDamageAftershocks('afterDamageAliveJinjin', { state, attacker, target, amount, damageCardId, nature })
        // 赏誉 / 才瑕（SP许靖）：锚点 afterDamageAlive，顺序 赏誉 → 才瑕(目标) → 才瑕(来源)
        runDamageAftershocks('afterDamageAlive', { state, attacker, target, amount, damageCardId, nature })
        if (attacker && attacker !== target && attacker.alive) {
            // 矜谨·来源侧（SP秦朗）：锚点 afterDamageAliveJinjinSource
            runDamageAftershocks('afterDamageAliveJinjinSource', { state, attacker, target, amount, damageCardId, nature })
        }
        // 擅专（曹爽，order 10）→ 分敌（闪朱儁，order 20）：技能包登记在同一锚点。
        // 放在 if 之外是安全的：擅专自带「来源存活且非目标」判定，与原内联条件等价；
        // 分敌原本就在 if 之外，无来源时由技能自判。
        runDamageAftershocks('afterDamageAliveShanzhuan', { state, attacker, target, amount, damageCardId, nature })

        // 先著(10) → 利驭(20) → 奸雄(30)：各技能包登记在 afterDamageAliveCard，位置在 分敌 之后
        runDamageAftershocks('afterDamageAliveCard', {
            state, attacker, target, amount, damageCardId, nature, fromSlash: !!opts?.fromSlash,
        })

        // 潜龙（曹髦）：技能包登记在 afterDamageAliveCard 的 order 40（排在奸雄之后）


        // 极略·放逐（神司马懿）：技能包登记在 afterDamageAliveCard 的 order 50（潜龙之后）
        // 评鉴（界许劭）：从“访客”获得的受伤时机技能，本次受伤后失效
        expireXushaoJiePassive(state, target, SkillTrigger.ON_DAMAGE_RECEIVED)

        // 反馈(10) → 遗计(20) → 流矢(30)：各技能包登记在 afterDamageAliveAsk，位置在评鉴之后
        runDamageAftershocks('afterDamageAliveAsk', { state, attacker, target, amount, damageCardId, nature })

        // 刚烈（夏侯惇系）：技能包登记在 afterDamageAliveAsk 的 order 40（排在流矢之后）

        // 解围①（谋曹仁）：技能包登记在 afterDamageAliveAsk 的 order 50（排在刚烈之后）

        // 存活且未濒死段的尾部：忘隙(10) → 点虎(20) → 智愚(30) → 推锋(40) → 引兵(50)
        // 各技能包登记在 afterDamageAliveTail，order 复原原内联顺序（流矢、刚烈、解围仍在锚点之前）
        runDamageAftershocks('afterDamageAliveTail', {
            state, attacker, target, amount, damageCardId, nature,
            fromSlash: !!opts?.fromSlash, fromDuel: !!opts?.fromDuel,
        })
    }

    // 评鉴（界许劭）：从“访客”获得的造成伤害时机技能（如畜鸣），实际造成伤害后消耗
    if (attacker?.alive) expireXushaoJiePassive(state, attacker, SkillTrigger.ON_DAMAGE_DEALT)

    // ── 「造成或受到伤害后」段：恩怨(10) → 权计(20) → 称象(30) → 恢拓(40) → 明鉴·恢拓(50)
    // 各技能包登记在 afterDamageBoth；这一段落原在「存活且未濒死段」之外，目标濒死时仍会跑
    runDamageAftershocks('afterDamageBoth', { state, attacker, target, amount, damageCardId, nature })

    // （原「造成/受到伤害后的触发」段：权计 / 称象 / 恢拓 / 明鉴·恢拓 已随 afterDamageBoth 搬入各技能包）

    // 伤逝（界张春华）：受伤后手牌数小于已损失的体力值时可以摸牌
    maybeShangshi(state, target)

    // ── 邀名（界全琮）：造成或受到伤害后，每回合限一次，选择一名角色结算
    // 它原来排在 伤逝 之后，所以挂在 afterDamageBothTail（伤逝仍是本文件的模块级 helper）
    runDamageAftershocks('afterDamageBothTail', {
        state, attacker, target, amount, damageCardId, nature,
        chainTransmit: !!opts?.chainTransmit,
    })

    // ── 铁索连环：属性伤害传导（受属性伤害后重置，并向其余横置角色传导）
    // 一次伤害只连锁一轮：先把所有横置角色重置，再逐个结算，传导出的伤害不再二次传导。
    // 传导伤害排在濒死结算之后：伤害来源本身的濒死（含救援）先完整走完，再由 autoExecute 续接。
    if ((nature === 'fire' || nature === 'thunder') && target.chained && !opts?.chainTransmit) {
        // 结营（神刘备）取消重置：本角色仍横置，为避免同一伤害反复传导，本次不传导
        if (target.alive) {
            if (!tryResetChain(state, target, '铁索连环')) return
        } else {
            // 受到属性伤害后即便阵亡，连环状态仍会在伤害结算后向其他横置角色传导
            target.chained = false
            addFx(state, { kind: 'status', actor: state.generals.indexOf(target), statusChange: 'unchain' })
        }
        const transmitters = state.generals.filter(g => g.alive && g.chained)
        for (const chainedTarget of transmitters) {
            chainedTarget.chained = false
            addFx(state, { kind: 'status', actor: state.generals.indexOf(chainedTarget), statusChange: 'unchain' })
        }
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(target),
            context: {
                skillId: 'tie_chain_transmit',
                autoExecute: true,
                chainTargetIndices: transmitters.map(g => state.generals.indexOf(g)),
                chainAmount: amount,
                chainCardId: damageCardId,
                chainNature: nature,
                chainAttackerIndex: attacker ? state.generals.indexOf(attacker) : -1,
            },
        })
    }

    // ── 狞恶（界典韦）：见 `dianwei-jie-skills.ts`。受伤计数也在该包内维护
    if (amount > 0) {
        runDamageAftershocks('ninge', { state, attacker, target, amount, damageCardId, nature })
    }


    // 本回合累计受到的伤害（矢北的“第一次受伤”判据在此累加，晚于技能判定）
    target.damageTakenThisTurn = (target.damageTakenThisTurn ?? 0) + Math.max(0, amount)
    // 成章（界曹植）：本局造成与受到的伤害值之和
    target.damageTakenTotal = (target.damageTakenTotal ?? 0) + Math.max(0, amount)
    // 覆斗（谋曹爽）：记录“已对你造成过伤害”的角色，见 `caoshuang-mou-skills.ts`
    runDamageAftershocks('fudou', { state, attacker, target, amount, damageCardId, nature })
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
        if (tuishiCard) tuishiCard.dealtDamageTurn = state.turnSerial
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

/** 该角色是否有一笔伤害正在等待濒死结算完毕后继续 */
export function hasDeferredDamageTail(state: GameState, target: GeneralInstance): boolean {
    const idx = state.generals.indexOf(target)
    return !!state.pendingDamageTails?.some(t => t.targetIndex === idx)
}

/** 濒死结算完成（救活或阵亡）后，继续这笔伤害的剩余时点 */
export function resumeDeferredDamageTail(state: GameState, target: GeneralInstance): void {
    const list = state.pendingDamageTails
    if (!list || list.length === 0) return
    const idx = state.generals.indexOf(target)
    const at = list.findIndex(t => t.targetIndex === idx)
    if (at < 0) return
    const [tail] = list.splice(at, 1)
    if (state.phase === GamePhase.GAME_OVER) return
    runDamageTail(state, tail)
}

initDamageTriggers({
    askChooseTarget,
    askSkill,
    drawForGeneral,
    loseHp,
    resumeDeferredDamageTail,
})

initDying({
    askChooseTarget,
    askSkill,
    drawForGeneral,
    triggerNishou,
    resumeDeferredDamageTail,
})
// 体力上限降到 0 导致当前体力压到 0 时，按失去体力（非伤害）进入濒死
initMaxHpZeroHook((state, general) => {
    if (general.alive && general.hp <= 0) {
        enterDyingState(state, null, general, undefined, 1, false)
    }
})





