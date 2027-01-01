/**
 * 伤害结算之后的技能触发群（扩展伤害钩子 / 失去牌 / 濒死与死亡外挂）。
 *
 * 仍留在 damage.ts 的私有辅助由 initDamageTriggers(deps) 注入，保持单向依赖。
 */
import { cardNameLength } from '../card-name-length'
import { cardFullName, isSlashCard } from '../card-utils'
import { type DamageOpts } from '../damage-opts'
import { addFx, addLog, getActiveGeneral, getAttackRange } from '../game-state'
import { getGeneralById, getGeneralName, getSkillDefById } from '../generals'
import { pendingCtx } from '../pending-context'
import { isSkillSuppressedByWansha, skillBlockedReason } from '../skill-state'
import { baozuSkillOf, currentPhaseKey, currentRound, equipCardsOf, aliveGeneralIndices, findCardAnywhere, getCentralCards, hasCardInArea, hasCardInHandOrEquip, hasSkill, indexOfGeneral, isLimitedSkillSpent, isWithinDistanceOne, recoverHp, sameClan, seatOrderFrom, virtualCardRegistry } from './base'
import { BasicCardName, Card, CardCategory, CardSuit, GameState, GeneralInstance, ResponseType, TrickCardName, TurnPhase } from 'sgsoffline-shared'
import { resolveSkillX } from './skill-x'
import { maybeZhurongSpTanluanHit } from './liujinliupei-skills'
import { maybeWeiziLieJie, maybeWeiziYuanziDamage } from './weizi-skills'
import { maybeWangchenAnranDamage } from './wangchen-zu-skills'
import { gainYihunCard } from './zhugeliang-sp-skills'
// 潜龙 / 刚烈 已归位到各自技能包，直接引用（不再经 damage.ts 注入）
import { queueQianlongPrompt } from './caomao-skills'
import { queueGangliePrompts } from './xiahoudun-skills'
// 慨公（骥李典）：受伤管线里两个方向各问一次，直接引用
import { triggerKaigong } from './lidian-skills'
// 夺锐（神张辽）：废除哪个装备栏由神张辽自己选
import { maybeZhangliaoShenDuorui } from './huanjie-skills'
import { maybeCaozhenZhendi } from './caozhen-skills'

export interface DamageTriggersDeps {
    askChooseTarget: typeof import('./damage').askChooseTarget
    askSkill: typeof import('./damage').askSkill
    drawForGeneral: typeof import('./damage').drawForGeneral
    loseHp: typeof import('./damage').loseHp
    resumeDeferredDamageTail: typeof import('./damage').resumeDeferredDamageTail
}

let askChooseTarget: DamageTriggersDeps['askChooseTarget']
let askSkill: DamageTriggersDeps['askSkill']
let drawForGeneral: DamageTriggersDeps['drawForGeneral']
let loseHp: DamageTriggersDeps['loseHp']
let resumeDeferredDamageTail: DamageTriggersDeps['resumeDeferredDamageTail']

export function initDamageTriggers(deps: DamageTriggersDeps): void {
    askChooseTarget = deps.askChooseTarget
    askSkill = deps.askSkill
    drawForGeneral = deps.drawForGeneral
    loseHp = deps.loseHp
    resumeDeferredDamageTail = deps.resumeDeferredDamageTail
}

export function triggerExpansionDamageHooks(
    state: GameState,
    attacker: GeneralInstance | null,
    target: GeneralInstance,
    amount: number,
    damageCardId: string | undefined,
    nature: 'normal' | 'fire' | 'thunder',
    fromSlash: boolean,
): void {
    if (amount <= 0) return
    // 援资（卫兹）/ 烈节（卫兹）：交牌对象造成伤害后摸两张；受伤后弃牌重摸并拆源
    maybeWeiziYuanziDamage(state, attacker)
    maybeWeiziLieJie(state, target, attacker)
    // 岸然（族王沈）：受到伤害后可发动
    maybeWangchenAnranDamage(state, target)
    const targetIdx = state.generals.indexOf(target)
    // 双雄②（界颜良文丑）：记录本回合对你造成伤害的牌
    if (target.alive && damageCardId && hasSkill(target, 'yanliang_shuangxiong')) {
        target.damagedCardIds = [...(target.damagedCardIds ?? []), damageCardId]
    }
    // 烈刃（界祝融）：已改为「使用【杀】指定目标后」触发，挂在 card-play.ts 的杀目标结算段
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
            // 受伤后的询问插队首：群伤结算到一半时不能落到余下目标之后
            askSkill(state, target, 'xunyu_jieming', '节命',
                '选择一项：1.令一名角色摸X张，然后其将手牌弃置至X张；2.令一名角色摸两张，然后若其手牌数小于体力上限，你可以摸一张（X为其体力上限，至多5）',
                {
                    xunyu_jieming_candidates: candidates,
                    options: [
                        { action: 'mode1', label: '选项1：摸X张，然后弃至X张' },
                        { action: 'mode2', label: '选项2：摸两张，然后可能摸一张' },
                    ],
                }, true)
        }
    }
    // ── 受伤后的技能触发 ──
    if (target.alive) {
        // 筹策（戏志才）：受到1点伤害后判定
        if (hasSkill(target, 'xizhicai_chouce')) {
            askSkill(state, target, 'xizhicai_chouce', '筹策',
                '进行一次判定：黑色你弃置一名角色区域里的一张牌；红色你令一名角色摸一张牌', {}, true)
        }
        // 贲育（程昱）
        if (hasSkill(target, 'chengyu_benyu') && attacker) {
            const byX = attacker.hand.length
            const drawTarget = Math.min(5, byX)
            if (target.hand.length < byX && target.hand.length < drawTarget) {
                askSkill(state, target, 'chengyu_benyu_draw', '贲育',
                    `将手牌摸至${drawTarget}张（至多摸至五）`, { chengyu_benyu_attackerHandCount: byX }, true)
            } else if (target.hand.length > byX) {
                askSkill(state, target, 'chengyu_benyu_discard', '贲育',
                    `将手牌数调整至${byX}张（弃置${target.hand.length - byX}张），对【${getGeneralName(attacker)}】造成1点伤害`,
                    { chengyu_benyu_attackerHandCount: byX, chengyu_benyu_sourceIndex: state.generals.indexOf(attacker) }, true)
            }
        }
        // 贲育（SP程昱）：由技能包 afterDamageSettled 锚点处理
        // 先辅（戏志才）
        triggerXianfuDamage(state, target, amount)
    }
    // 毅谋（鲍信）
    triggerYimou(state, target)
    // 族陈群 / 族陈泰：革制 / 明典 / 奋剑 / 士则
    handleZuDamageHooks(state, attacker, target, amount, damageCardId)
    // 潜心（界徐庶·觉醒技）：造成伤害后若已受伤 → 减1点体力上限，获得【荐言】
    maybeXushuQianxin(state, attacker)
    // 族钟会 / 族钟毓：挟术 / 惶汗
    handleZhongshiDamageHooks(state, attacker, target, amount, damageCardId)
    // 探锋（族陆景）：造成伤害后按装备数差摸牌
    maybeTanfengDamage(state, attacker, target, damageCardId)
    // 利驭（谋吕布）：使用【杀】造成伤害后，可获得其区域里的牌
    if (fromSlash && attacker && attacker.alive && attacker !== target && target.alive
        && hasSkill(attacker, 'lvbu_mou_liyu') && hasCardInArea(target)) {
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: indexOfGeneral(state, attacker),
            context: {
                skillId: 'lvbu_mou_liyu',
                skillName: '利驭',
                description: `获得【${getGeneralName(target)}】区域里至多${amount}张牌`,
                lvbu_liyu_targetIndex: indexOfGeneral(state, target),
                lvbu_mou_liyu_gainCount: amount,
                options: [
                    { action: 'confirm', label: '发动【利驭】' },
                    { action: 'decline', label: '不发动' },
                ],
            },
        })
        addLog(state, `【${getGeneralName(attacker)}】可发动【利驭】`)
    }
    // 探乱（SP祝融）：因【探乱】使用的牌造成伤害后，“蛮后”视为未发动过
    maybeZhurongSpTanluanHit(state, attacker, target)
    // 夺锐（神张辽）：造成伤害后由神张辽自己选一个装备栏废除（直到其下个出牌阶段开始）
    if (attacker && attacker.alive && attacker !== target && target.alive
        && hasSkill(attacker, 'zhangliao_shen_duorui')) {
        maybeZhangliaoShenDuorui(state, attacker, target)
    }
    // 雪恨（关银屏）：先结算“以此牌造成伤害”收尾，再询问本回合首次伤害的雪恨
    maybeXuehenHit(state, damageCardId)
    maybeXuehen(state, attacker, target)
}

export function maybeShangshi(state: GameState, general: GeneralInstance): boolean {
    if (!general.alive || !hasSkill(general, 'zhangchunhua_shangshi')) return false
    const lost = resolveSkillX(state, general, 'zhangchunhua_shangshi', 'x', general.maxHp - general.hp)
    if (lost <= 0 || general.hand.length >= lost) return false
    const idx = indexOfGeneral(state, general)
    // 已经在等待同一个询问时不重复压入
    if (state.pendingResponseQueue.some(p => p.targetGeneralIndex === idx
        && pendingCtx(p).skillId === 'zhangchunhua_shangshi')) return false
    // 受伤后的伤逝询问立即结算，不能排在群伤余下目标之后
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: idx,
        context: {
            skillId: 'zhangchunhua_shangshi',
            skillName: '伤逝',
            description: `将手牌摸至${lost}张（X为你已损失的体力值）`,
            zhangchunhua_shangshi_target: lost,
        },
    })
    return true
}

export function triggerYimou(state: GameState, damaged: GeneralInstance): void {
    for (const owner of state.generals) {
        if (!owner.alive) continue
        if (!hasSkill(owner, 'baoxin_yimou')) continue
        if (!isWithinDistanceOne(state, owner, damaged)) continue
        askSkill(state, owner, 'baoxin_yimou', '毅谋',
            `令【${getGeneralName(damaged)}】选择一项：1.从牌堆中获得一张【杀】；2.将一张手牌交给另一名角色，然后摸一张牌`,
            {
                baoxin_yimou_targetIndex: indexOfGeneral(state, damaged),
                options: [
                    { action: 'gainSlash', label: `其从牌堆中获得一张【杀】` },
                    { action: 'giveDraw', label: '其将一张手牌交给另一名角色，然后摸一张牌' },
                ],
            }, true)
        addLog(state, `【${getGeneralName(owner)}】可发动【毅谋】`)
    }
}

export function triggerXianfuDamage(state: GameState, damaged: GeneralInstance, amount: number): void {
    for (const owner of state.generals) {
        if (!owner.alive || owner === damaged) continue
        if (!hasSkill(owner, 'xizhicai_xianfu')) continue
        if (owner.xianfuIndex !== indexOfGeneral(state, damaged)) continue
        addLog(state, `【${getGeneralName(owner)}】【先辅】：【${getGeneralName(damaged)}】受到${amount}点伤害，其失去等量体力`)
        loseHp(state, owner, amount)
    }
}

/** 焚心可获得的技能：死者当前实际持有的技能，排除限定/觉醒/使命/主公/持恒技 */
export function fenxinGainableSkills(dead: GeneralInstance, killer: GeneralInstance) {
    const def = getGeneralById(dead.generalId)
    const ids: string[] = []
    for (const s of def?.skills ?? []) ids.push(s.id)
    for (const id of dead.acquiredSkills ?? []) ids.push(id)
    const lost = new Set(dead.lostSkills ?? [])
    const seen = new Set<string>()
    const out: Array<{ id: string; name: string }> = []
    for (const id of ids) {
        if (seen.has(id) || lost.has(id)) continue
        seen.add(id)
        if ((killer.acquiredSkills ?? []).includes(id) || hasSkill(killer, id)) continue
        const d = getSkillDefById(id)
        if (!d) continue
        if (d.commanderOnly) continue
        const ts = String(d.type)
        if (ts === 'limited' || ts === 'awakened' || ts === 'mission' || ts === 'lord') continue
        const desc = (d.description ?? '').trim()
        if (/^(?:使命技|持恒技)[，,：:]/.test(desc) || /^使命技/.test(desc) || /^持恒技/.test(desc)) continue
        out.push({ id: d.id, name: d.name })
    }
    return out
}

export function triggerLingjuFenxin(
    state: GameState,
    killer: GeneralInstance | null,
    dead: GeneralInstance,
): void {
    if (!killer || killer === dead || !killer.alive) return
    if (!hasSkill(killer, 'lingju_fenxin')) return
    // 文本没有「限一次」：杀死第二个角色时同样可以再获得一次
    const usable = fenxinGainableSkills(dead, killer)
    if (usable.length === 0) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(killer),
        context: {
            skillId: 'lingju_fenxin', skillName: '焚心',
            description: `获得【${getGeneralName(dead)}】的技能：${usable.map(s => s.name).join('、')}`,
            lingju_fenxin_deadIndex: state.generals.indexOf(dead),
        },
    })
    addLog(state, `【${getGeneralName(killer)}】可发动【焚心】`)
}

export function triggerJiangJieDiscard(state: GameState, cards: Card[]): void {
    const target = cards.find(c => c.name === TrickCardName.DUEL
        || (isSlashCard(c) && (c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND)))
    if (!target) return
    if (!getCentralCards(state).some(c => c.id === target.id)) return
    for (const owner of state.generals) {
        if (!owner.alive || owner.generalId !== 'sunce_jie') continue
        if (!hasSkill(owner, 'sunce_jie_jiang')) continue
        if (owner.jiangJieTurn !== undefined && owner.jiangJieTurn === state.turnSerial) continue
        owner.jiangJieTurn = state.turnSerial
        askSkill(state, owner, 'sunce_jiang_jie', '激昂',
            `失去1点体力，获得${cardFullName(target)}`,
            { sunce_jiang_jieCardId: target.id })
        addLog(state, `【${getGeneralName(owner)}】可发动【激昂】获得${cardFullName(target)}`)
    }
}

export function maybeBingyiDiscard(state: GameState, discarder: GeneralInstance): void {
    if (!hasSkill(discarder, 'guyong_jie_bingyi')) return
    const phaseKey = currentPhaseKey(state)
    if (discarder.guyong_bingyi_phaseKey === phaseKey) return
    const allRed = discarder.hand.every(c => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND)
    const allBlack = discarder.hand.every(c => c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB)
    const eligible = discarder.hand.length > 0 && (allRed || allBlack)
    const ownerIdx = state.generals.indexOf(discarder)
    if (ownerIdx < 0) return
    const existing = state.pendingResponseQueue.find((p) => p.type === ResponseType.SKILL_CHOOSE_TARGET
        && pendingCtx(p).skillId === 'guyong_jie_bingyi')
    if (existing) {
        // 一次弃置多张（慎行、制衡…）是逐张通知的：先入队的那条按「弃第一张后」的手牌数定了上限，
        // 整批弃完要把上限刷成最终手牌数；最终手牌已不同色/为空时，这条问询直接撤销。
        // 反例：5 张手牌发动慎行，弃两张后应为「你与至多 3 名角色各摸一张牌」。
        if (!eligible) {
            state.pendingResponseQueue.splice(state.pendingResponseQueue.indexOf(existing), 1)
            return
        }
        const ctx = pendingCtx(existing)
        ctx.description = `你与至多 ${discarder.hand.length} 名角色各摸一张牌`
        ctx.maxPicks = discarder.hand.length
        return
    }
    if (!eligible) return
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
            guyong_bingyi_discardPhase: state.turnPhase === TurnPhase.DISCARD
                && state.activeGeneralIndex === ownerIdx,
            guyong_bingyi_phaseKey: phaseKey,
        },
    })
}

/** 清俭（谋夏侯惇）：每轮每名角色限一次，一名角色的仅一张牌被弃置后，令其获得之，然后你摸一张牌 */
function maybeMouQingjian(state: GameState, discarder: GeneralInstance, cards: Card[]): void {
    if (!discarder.alive || cards.length !== 1) return
    const card = cards[0]
    if (!state.discard.some((c) => c.id === card.id)) return
    const discarderIdx = state.generals.indexOf(discarder)
    if (discarderIdx < 0) return
    const round = state.roundSerial ?? 0
    for (const [idx, owner] of state.generals.entries()) {
        if (!owner.alive || !hasSkill(owner, 'xiahoudun_mou_qingjian')) continue
        if ((owner.mouQingjianRounds ?? {})[discarderIdx] === round) continue
        // 同一张牌只发一次问：弃置链路里可能被多个入口重复通知
        if (state.pendingResponseQueue.some((p) => pendingCtx(p).skillId === 'xiahoudun_mou_qingjian'
            && pendingCtx(p).xiahoudun_mou_qingjian_cardId === card.id)) continue
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: idx,
            context: {
                skillId: 'xiahoudun_mou_qingjian',
                skillName: '清俭',
                description: `令【${getGeneralName(discarder)}】获得${cardFullName(card)}，然后你摸一张牌`,
                xiahoudun_mou_qingjian_cardId: card.id,
                xiahoudun_mou_qingjian_discarderIndex: discarderIdx,
            },
        })
        addLog(state, `【${getGeneralName(owner)}】可发动【清俭】`)
    }
}

export function maybeZongxuan(state: GameState, discarder: GeneralInstance | undefined, cards: Card[]): void {
    if (!discarder || cards.length === 0) return
    // 这个入口同时汇总「牌被弃置后」触发的其他技能（如谋夏侯惇的清俭）
    maybeMouQingjian(state, discarder, cards)
    const centralIds = new Set(getCentralCards(state).map((c) => c.id))
    const ids = cards.filter((c) => centralIds.has(c.id)).map((c) => c.id)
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
            if (!isWithinDistanceOne(state, owner, discarder)) continue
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
                description: '将其中若干张牌置于牌堆顶',
                candidateCardIds: [...ids],
                count: ids.length,
            },
        })
        addLog(state, `【${getGeneralName(owner)}】可发动【纵玄】`)
    }
}

export function triggerJuejing(state: GameState, general: GeneralInstance, phase: 'enter' | 'leave'): void {
    if (!general.alive || !hasSkill(general, 'zhaoyun_shen_juejing')) return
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

export function drawCardsForGeneral(state: GameState, general: GeneralInstance, count: number): number {
    const drawn = drawForGeneral(state, general, count)
    general.hand.push(...drawn)
    return drawn.length
}

/** 摸牌并加入手牌；角色已阵亡或张数不大于 0 时不执行，返回实际摸到的牌 */
export function drawToHand(state: GameState, general: GeneralInstance, count: number): Card[] {
    if (!general.alive || count <= 0) return []
    const drawn = drawForGeneral(state, general, count)
    general.hand.push(...drawn)
    return drawn
}

/** 摸牌并加入手牌，返回实际摸到的张数；判定口径与 drawToHand 相同 */
export function drawCardsToHand(state: GameState, general: GeneralInstance, count: number): number {
    return drawToHand(state, general, count).length
}

/** 把雪恨转化的牌恢复原身份（与 responses/shared 的 restoreOriginalCard 同义，避免循环依赖） */
function restoreXuehenCard(card: Card): void {
    if (!card.originalName) return
    card.name = card.originalName
    card.category = card.originalCategory ?? card.category
    card.trickType = card.originalTrickType
    delete card.originalName
    delete card.originalCategory
    delete card.originalTrickType
}

/** 潜心（界徐庶·觉醒技）：造成伤害后若已受伤 → 减1点体力上限，获得【荐言】 */
export function maybeXushuQianxin(state: GameState, attacker: GeneralInstance | null | undefined): void {
    if (!attacker?.alive || !hasSkill(attacker, 'xushu_qianxin')) return
    if (attacker.awakened || attacker.hp >= attacker.maxHp) return
    attacker.awakened = true
    attacker.maxHp = Math.max(0, attacker.maxHp - 1)
    if (attacker.hp > attacker.maxHp) attacker.hp = attacker.maxHp
    if (!attacker.acquiredSkills.includes('xushu_jianyan')) {
        attacker.acquiredSkills.push('xushu_jianyan')
    }
    addLog(state, `【${getGeneralName(attacker)}】发动【潜心】觉醒！减1点体力上限，获得【荐言】`)
}

/** 役魂（界左慈）：受到伤害后获得一张指定花色的牌 */
function maybeYihunAfterDamage(state: GameState, target: GeneralInstance): void {
    if (hasSkill(target, 'zuoci_jie_yihun') && target.yihunSuit) {
        gainYihunCard(state, target, '受到伤害后')
    }
}

/** 精舟（蔡瑁）：受到伤害后，可选择至多体力值名角色，已横置则重置，否则横置 */
function maybeCaimaoJingzhouAfterDamage(state: GameState, target: GeneralInstance): void {
    if (!hasSkill(target, 'caimao_jingzhou') || target.hp <= 0) return
    // 受到伤害后的精舟询问立即结算，不能排在群伤余下目标之后
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(target),
        context: {
            skillId: 'caimao_jingzhou', skillName: '精舟',
            description: `选择至多${target.hp}名角色：已横置则重置，否则横置`,
            caimao_jingzhou_max: target.hp,
        },
    })
    addLog(state, `【${getGeneralName(target)}】可发动【精舟】`)
}

export function triggerDamagePassiveSkills(
    state: GameState,
    attacker: GeneralInstance | null,
    target: GeneralInstance,
    damageCardId?: string,
    damageAmount: number = 1,
    /** 酒诗②（界曹植）：受到此伤害时是否背面朝上 */
    flippedAtDamage?: boolean,
): void {
    // 潜心（界徐庶·觉醒技）：目标濒死被救回时仍需检查施害者觉醒
    maybeXushuQianxin(state, attacker)
    if (!target.alive || target.hp <= 0) return
    const tgtName = getGeneralName(target)

    // 伤害在扣血后插入了濒死；这类伤害的剩余时点已挂到 pendingDamageTails，
    // 救活后统一由 resumeDeferredDamageTail 续接（避免与 afterDamageAlive* 重复触发）。
    const hasDeferredTail = state.pendingDamageTails?.some(t => t.targetIndex === state.generals.indexOf(target))
    if (hasDeferredTail) {
        // 仅执行不在伤害时点锚点里的补充触发
        maybeYihunAfterDamage(state, target)
        if (target.kuanshiSourceIndex !== undefined && (target.damageTakenThisTurn ?? 0) >= 2) {
            target.kuanshiSourceIndex = undefined
            recoverHp(state, target, 1)
            addLog(state, `【宽释】【${tgtName}】本回合受到第2点伤害，回复1点体力`)
        }
        maybeCaozhenZhendi(state, target, 'damage')
        maybeCaimaoJingzhouAfterDamage(state, target)
        resumeDeferredDamageTail(state, target)
        return
    }

    // 狂暴（神吕布）的伤害侧记账已迁到 lvbu-shen-skills.ts 的 afterDamageAny 锚点：
    // 放在这里只有「伤害致濒死」这条管线会走到，非致命伤害永远不加标记。
    // 役魂（界左慈）：受到伤害后获得一张指定花色的牌
    maybeYihunAfterDamage(state, target)
    // 宽释（阚泽）：直到阚泽下个回合开始前，该角色于一回合内受到第2点伤害后回复1点体力
    if (target.kuanshiSourceIndex !== undefined && (target.damageTakenThisTurn ?? 0) >= 2) {
        target.kuanshiSourceIndex = undefined
        recoverHp(state, target, 1)
        addLog(state, `【宽释】【${tgtName}】本回合受到第2点伤害，回复1点体力`)
    }

    // 镇敌（曹真）：受到伤害后可令一名角色摸一张牌并封其出牌
    maybeCaozhenZhendi(state, target, 'damage')
    // 酒诗（界曹植）：濒死被救回后，若受伤时与现在均背面朝上，可翻面
    askJiushiAfterDamage(state, target, flippedAtDamage === true)

    // 刚烈：每受1点伤害可发动一次（基础版需伤害来源，竞版可选任意敌方角色）
    queueGangliePrompts(state, target, attacker, damageAmount)

    // 遗计：每受1点伤害可发动一次
    const yijiSkillId2 = ['guojia_jie_yiji', 'guojia_mou_yiji', 'guojia_sp_yiji'].some(id => hasSkill(target, id))
        ? 'guojia_jie_yiji'
        : hasSkill(target, 'guojia_yiji') ? 'guojia_yiji' : undefined
    if (yijiSkillId2 && state.deck.length > 0) {
        for (let yi = 0; yi < damageAmount; yi++) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: state.generals.indexOf(target),
                context: {
                    skillId: yijiSkillId2,
                    skillName: '遗计',
                    description: `${yijiSkillId2 === 'guojia_jie_yiji' ? '摸两张牌并分配' : '观看牌堆顶2张牌并分配'}（第${yi + 1}/${damageAmount}次）`,
                },
            })
        }
        addLog(state, `【${tgtName}】可发动【遗计】（${damageAmount}次）`)
    }

    // 反馈：每受1点伤害可发动一次
    const cangqiOwner2 = hasSkill(target, 'simayi_jing_cangqi')
    if ((hasSkill(target, 'simayi_fankui') || cangqiOwner2) && attacker) {
        const atkCards = attacker.hand.length
        const atkEquips = Object.values(attacker.equip).filter(Boolean).length
        if (atkCards + atkEquips > 0) {
            for (let fi = 0; fi < damageAmount; fi++) {
                state.pendingResponseQueue.unshift({
                    type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                    targetGeneralIndex: state.generals.indexOf(target),
                    context: {
                        skillId: 'simayi_fankui',
                        skillName: cangqiOwner2 ? '藏器' : '反馈',
                        description: cangqiOwner2
                            ? `获得【${getGeneralName(attacker)}】的一张牌并修改一次“矫诏”（第${fi + 1}/${damageAmount}次）`
                            : `获取【${getGeneralName(attacker)}】的一张牌（第${fi + 1}/${damageAmount}次）`,
                        sourceGeneralIndex: state.generals.indexOf(attacker),
                        simayi_jing_cangqi_upgradeOwnerIndex: cangqiOwner2,
                    },
                })
            }
            addLog(state, `【${tgtName}】可发动【${cangqiOwner2 ? '藏器' : '反馈'}】（${damageAmount}次）`)
        }
    }

    // 奸雄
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

    // 潜心（界徐庶·觉醒技）：造成伤害后若已受伤 → 减1点体力上限，获得【荐言】
    maybeXushuQianxin(state, attacker)
    // 精舟（蔡瑁）：受到伤害后可选择角色横置 / 重置（由技能包锚点或此处触发）
    maybeCaimaoJingzhouAfterDamage(state, target)

}

export function chainGeneral(state: GameState, general: GeneralInstance, reason: string): void {
    if (!general.alive || general.chained) return
    general.chained = true
    // 结营（神刘备）：已横置的角色手牌上限+2（结营持有者在场时给横置者打标记）
    if (state.generals.some(g => g.alive && hasSkill(g, 'liubei_shen_jieying'))) general.jieyingBonus = true
    addLog(state, `【${getGeneralName(general)}】横置（${reason}）`)
    const chainSeat = state.generals.indexOf(general)
    if (chainSeat >= 0) addFx(state, { kind: 'status', actor: chainSeat, statusChange: 'chain' })
    for (const g of state.generals) {
        if (!g.alive) continue
        if (hasSkill(g, 'chenqun_faen')) {
            askSkill(state, g, 'chenqun_faen', '法恩', `令【${getGeneralName(general)}】摸一张牌`, { chenqun_faen_targetIndex: indexOfGeneral(state, general) })
        }
        if (hasSkill(g, 'chenqun_sp_faen')) {
            askSkill(state, g, 'chenqun_sp_faen', '法恩', `令【${getGeneralName(general)}】摸一张牌`, { chenqun_faen_spTargetIndex: indexOfGeneral(state, general) })
        }
    }
}

export function triggerZhendanDraw(state: GameState, general: GeneralInstance): void {
    // 镇胆的「本轮」判定与写入侧统一用 roundSerial
    const round = state.roundSerial ?? 0
    if (!general.alive) return
    if (skillBlockedReason(general, 'zhaoyun_shan_zhendan', { roundNumber: round })) return
    if (state.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'zhaoyun_shan_zhendan_draw')) return
    const x = Math.max(1, Math.min(5, state.roundState?.turnsThisRound ?? 1))
    askSkill(state, general, 'zhaoyun_shan_zhendan_draw', '镇胆',
        `摸${x}张牌，然后本轮此技能失效`, { zhaoyun_shan_zhendan_drawCount: x }, true)
    addLog(state, `【${getGeneralName(general)}】可发动【镇胆】摸牌`)
}

export function checkKuanshiPrevent(state: GameState, target: GeneralInstance, amount: number): boolean {
    const srcIdx = target.kuanshiSourceIndex
    if (srcIdx === undefined || amount <= 1) return false
    target.kuanshiSourceIndex = undefined
    const src = state.generals[srcIdx]
    if (src?.alive) {
        src.skipDrawNextTurn = true
        src.skipDrawReason = '宽释'
    }
    addLog(state, `【宽释】防止了【${getGeneralName(target)}】受到的${amount}点伤害`
        + (src?.alive ? `，【${getGeneralName(src)}】将跳过下个摸牌阶段` : ''))
    return true
}

export function triggerChenqing(state: GameState, dying: GeneralInstance): void {
    // 陈情「每轮限一次」：轮 = roundSerial（与写入侧一致，不能用行动单元大回合 roundNumber）
    const round = state.roundSerial ?? 0
    const dyingIdx = indexOfGeneral(state, dying)
    for (const owner of state.generals) {
        // 「当一名角色进入濒死状态时」包含自己：只要还存在另一名其他角色即可发动
        if (!owner.alive) continue
        if (!hasSkill(owner, 'caiwenji_sp_chenqing')) continue
        if (owner.chenqingRound === round) continue
        const others = aliveGeneralIndices(state, g => g !== owner && indexOfGeneral(state, g) !== dyingIdx)
        if (others.length === 0) continue
        askSkill(state, owner, 'caiwenji_sp_chenqing', '陈情',
            '令另一名其他角色摸四张牌并弃置四张牌，若其弃置的牌花色均不相同，其视为对濒死角色使用一张【桃】',
            { caiwenji_sp_chenqing_dyingIndex: dyingIdx })
        addLog(state, `【${getGeneralName(owner)}】可发动【陈情】`)
    }
}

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

export function askLuoying(state: GameState, cards: Card[], owner: GeneralInstance | null): void {
    const central = getCentralCards(state)
    const inPile = cards.filter((c) => central.includes(c))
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
            && ids.every((id) => (pendingCtx(p).caozhi_jie_luoying_cardIds ?? []).includes(id)))
        if (dup) continue
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: gIdx,
            context: {
                skillId: 'caozhi_jie_luoying',
                skillName: '落英',
                description: `获得${inPile.map((c) => cardFullName(c)).join('、')}`,
                caozhi_jie_luoying_cardIds: ids.slice(),
            },
        })
        addLog(state, `【${getGeneralName(g)}】可发动【落英】获得${ids.length}张牌`)
    }
}

export function askJiushiAfterDamage(state: GameState, target: GeneralInstance, flippedAtDamage: boolean): void {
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

export function askJiushiDyingWine(state: GameState, dying: GeneralInstance): void {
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

/** 一名族陈群角色是否满足革制发动条件（用于受伤后同一时机排序/补问） */
export function canGezhiOwner(
    state: GameState,
    owner: GeneralInstance,
    victim: GeneralInstance,
    source: GeneralInstance | null,
): boolean {
    if (!owner?.alive || !source?.alive || victim?.alive === false) return false
    if (!hasSkill(owner, 'chenqun_zu_gezhi')) return false
    if (owner.gezhiTurn === state.turnSerial) return false
    if (owner === source) return false
    if (victim !== owner && !getAttackRange(owner, victim, state.generals).inRange) return false
    if (!hasCardInHandOrEquip(owner) || !hasCardInHandOrEquip(source)) return false
    const ownerIdx = indexOfGeneral(state, owner)
    if (state.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'chenqun_zu_gezhi'
        && p.targetGeneralIndex === ownerIdx)) return false
    return true
}

export function askGezhiForOwner(
    state: GameState,
    owner: GeneralInstance,
    source: GeneralInstance,
    victim: GeneralInstance = owner,
): void {
    if (!canGezhiOwner(state, owner, victim, source)) return
    askSkill(state, owner, 'chenqun_zu_gezhi', '革制',
        `弃置你与【${getGeneralName(source)}】各一张牌，且可分配这些牌`,
        { chenqun_zu_gezhi_sourceIndex: state.generals.indexOf(source) }, true)
}

export function maybeGezhi(
    state: GameState,
    victim: GeneralInstance,
    source: GeneralInstance | null,
    options?: { skipOwner?: GeneralInstance | null; immediate?: boolean },
): void {
    if (!victim?.alive || !source?.alive) return
    for (const owner of state.generals) {
        if (options?.skipOwner && owner === options.skipOwner) continue
        if (!canGezhiOwner(state, owner, victim, source)) continue
        askSkill(state, owner, 'chenqun_zu_gezhi', '革制',
            `弃置你与【${getGeneralName(source)}】各一张牌，且可分配这些牌`,
            { chenqun_zu_gezhi_sourceIndex: state.generals.indexOf(source) }, options?.immediate ?? true)
    }
}

export function mingdianAvailableNames(state: GameState, owner: GeneralInstance): string[] {
    const round = currentRound(state)
    const used = owner.mingdianRound === round ? (owner.mingdianNames ?? []) : []
    return used
}

export function mingdianCandidates(state: GameState, owner: GeneralInstance): Card[] {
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

export function handleZuDamageHooks(
    state: GameState,
    attacker: GeneralInstance | null,
    target: GeneralInstance,
    amount: number,
    damageCardId: string | undefined,
): void {
    if (amount <= 0) return
    const canMingdian = target.alive && hasSkill(target, 'chenqun_zu_mingdian')
        && mingdianCandidates(state, target).length > 0
    const canVictimGezhi = !!attacker && target.alive && canGezhiOwner(state, target, target, attacker)
    // 其他族陈群角色的革制先入队（目标自己的革制与明典需要按玩家选择的先后顺序入队）
    maybeGezhi(state, target, attacker, { skipOwner: target })
    if (canMingdian && canVictimGezhi && attacker) {
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: indexOfGeneral(state, target),
            context: {
                skillId: 'chenqun_zu_damage_order',
                skillName: '革制/明典',
                mandatory: true,
                description: '受到伤害后，选择【明典】与【革制】的发动顺序',
                chenqun_zu_damage_order_sourceIndex: indexOfGeneral(state, attacker),
                options: [
                    { action: 'mingdian_first', label: '先发动【明典】，再发动【革制】' },
                    { action: 'gezhi_first', label: '先发动【革制】，再发动【明典】' },
                    { action: 'none', label: '均不发动' },
                ],
            },
        })
    } else if (canMingdian) {
        askSkill(state, target, 'chenqun_zu_mingdian', '明典',
            '重铸任意张基本牌（每轮每个牌名限一次）', {}, true)
    } else if (canVictimGezhi && attacker) {
        askGezhiForOwner(state, target, attacker, target)
    }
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

export function handleZhongshiDamageHooks(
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

export function maybeTanfengDamage(state: GameState, attacker: GeneralInstance | null, target: GeneralInstance, damageCardId?: string): void {
    if (!attacker?.tanfengCardId || attacker.tanfengCardId !== damageCardId) return
    attacker.tanfengCardId = undefined
    // 「你与其装备区内牌数之差」按“你 − 其”取有符号差值：对方装备更多时收益为 0，不会倒赚
    const diff = equipCardsOf(attacker).length - equipCardsOf(target).length
    if (diff <= 0) return
    const drawn = drawForGeneral(state, attacker, diff)
    attacker.hand.push(...drawn)
    addLog(state, `【${getGeneralName(attacker)}】【探锋】造成伤害，摸${drawn.length}张牌（装备差${diff}）`)
}

/**
 * 雪恨（关银屏）：每回合首次造成或受到伤害后，展示至多已损失体力值张手牌，
 * 这些牌只能当不计入次数限制的【杀】使用或打出。
 */
export function maybeXuehen(
    state: GameState,
    attacker: GeneralInstance | null | undefined,
    target: GeneralInstance,
): void {
    const seen = new Set<GeneralInstance>()
    for (const g of [attacker, target]) {
        if (!g || seen.has(g)) continue
        seen.add(g)
        if (!g.alive || !hasSkill(g, 'guanyinping_xuehen')) continue
        if (g.xuehenTurn === state.turnSerial) continue
        const max = resolveSkillX(state, g, 'guanyinping_xuehen', 'x', Math.max(0, g.maxHp - g.hp))
        if (max <= 0 || g.hand.length === 0) continue
        g.xuehenTurn = state.turnSerial
        // 造成 / 受到伤害后的雪恨询问立即结算，不能排在群伤余下目标之后
    state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_PICK_CARD,
            targetGeneralIndex: state.generals.indexOf(g),
            context: {
                skillId: 'guanyinping_xuehen', skillName: '雪恨',
                description: `展示至多${max}张手牌，这些牌只能当不计入次数限制的【杀】使用或打出`,
                count: max, minCount: 1, mode: 'show',
                candidateCardIds: g.hand.map(c => c.id),
            },
        })
        addLog(state, `【${getGeneralName(g)}】可发动【雪恨】`)
    }
}

/** 雪恨：以此法转化的【杀】造成伤害后，效果结束；修改版额外摸一张牌（满两张改为永久修改） */
export function maybeXuehenHit(state: GameState, damageCardId: string | undefined): void {
    if (!damageCardId) return
    for (const owner of state.generals) {
        const ids = owner.xuehenCardIds ?? []
        if (!ids.includes(damageCardId)) continue
        owner.xuehenCardIds = []
        for (const id of ids) {
            const c = findCardAnywhere(state, id)
            if (!c) continue
            restoreXuehenCard(c)
            delete c.noAttackLimit
        }
        const hitCard = findCardAnywhere(state, damageCardId)
        addLog(state, `【${getGeneralName(owner)}】【雪恨】${hitCard ? cardFullName(hitCard) : '此牌'}造成伤害，效果结束`)
        const modified = owner.xuehenPermanent === true
            || (owner.xuehenPhaseKey !== undefined && owner.xuehenPhaseKey === currentPhaseKey(state))
        if (!modified) continue
        const drawn = drawForGeneral(state, owner, 1)
        owner.hand.push(...drawn)
        addLog(state, `【${getGeneralName(owner)}】【雪恨】（修改）摸${drawn.length}张牌`)
        if (owner.xuehenPermanent) continue
        owner.xuehenModifyGain = (owner.xuehenModifyGain ?? 0) + drawn.length
        if ((owner.xuehenModifyGain ?? 0) >= 2) {
            owner.xuehenPermanent = true
            addLog(state, `【${getGeneralName(owner)}】【武继】：已因【雪恨】获得${owner.xuehenModifyGain}张牌，永久修改【雪恨】`)
        }
    }
}

/**
 * 雪恨：已离开手牌的雪恨牌恢复原牌名（牌堆里不能长期留着被改写身份的实体牌）。
 * 仍在手牌中的牌继续保留“只能当【杀】”的限制，直到造成伤害或离开手牌。
 */
export function expireXuehenCards(state: GameState): void {
    for (const g of state.generals) {
        const ids = g.xuehenCardIds ?? []
        if (ids.length === 0) continue
        const kept: string[] = []
        for (const id of ids) {
            if (g.hand.some(c => c.id === id)) {
                kept.push(id)
                continue
            }
            const c = findCardAnywhere(state, id)
            if (!c) continue
            restoreXuehenCard(c)
            delete c.noAttackLimit
        }
        g.xuehenCardIds = kept
    }
}

export function maybeXieshu(
    state: GameState,
    owner: GeneralInstance,
    amount: number,
    damageCardId: string | undefined,
): void {
    if (amount <= 0 || !owner.alive) return
    if (skillBlockedReason(owner, 'zhonghui_zu_xieshu', {
        turnSerial: state.turnSerial, roundNumber: state.roundSerial ?? 0,
    })) return
    // 已处于连环（横置）状态不能再触发【挟术】
    if (owner.chained) return
    // 已损失体力为 0 时仍可发动（摸 0 张），横置本身依然生效
    const lost = Math.max(0, owner.maxHp - owner.hp)
    const card = damageCardId ? (findCardAnywhere(state, damageCardId) ?? virtualCardRegistry.get(damageCardId)) : undefined
    const x = cardNameLength(card)
    if (x <= 0) return
    if (owner.hand.length + equipCardsOf(owner).length < x) return
    if (state.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'zhonghui_zu_xieshu'
        && p.targetGeneralIndex === state.generals.indexOf(owner))) return
    askSkill(state, owner, 'zhonghui_zu_xieshu', '挟术',
        `横置并弃置${x}张牌，摸${lost}张牌（已损失${lost}点体力）`,
        { zhonghui_zu_xieshu_discardCount: x, zhonghui_zu_xieshu_drawCount: lost },
        true)
    addLog(state, `【${getGeneralName(owner)}】可发动【挟术】`)
}

export function markXieshuDisabled(state: GameState): void {
    for (const g of state.generals) {
        if (!g.alive || !hasSkill(g, 'zhonghui_zu_xieshu')) continue
        g.xieshuDisabledTurn = state.turnSerial
    }
}

export function maybeHuanghan(
    state: GameState,
    target: GeneralInstance,
    amount: number,
    damageCardId: string | undefined,
): void {
    if (amount <= 0 || !target.alive) return
    if (!hasSkill(target, 'zhongyu_zu_huanghan')) return
    const card = damageCardId ? (findCardAnywhere(state, damageCardId) ?? virtualCardRegistry.get(damageCardId)) : undefined
    const x = cardNameLength(card)
    if (x <= 0) return
    const lost = Math.max(0, target.maxHp - target.hp)
    if (state.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'zhongyu_zu_huanghan'
        && p.targetGeneralIndex === state.generals.indexOf(target))) return
    askSkill(state, target, 'zhongyu_zu_huanghan', '惶汗',
        `摸${x}张牌，然后弃置${lost}张牌`,
        { zhongyu_zu_huanghan_drawCount: x, zhongyu_zu_huanghan_discard: lost },
        true)
    addLog(state, `【${getGeneralName(target)}】可发动【惶汗】`)
}

export function maybeBaozu(state: GameState, dying: GeneralInstance): void {
    // 已处于连环（横置）状态：无法再令其横置，不能发动【保族】
    if (dying.chained) return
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

export function maybeSilunDamage(state: GameState, target: GeneralInstance): void {
    if (!target.alive || target.hp <= 0) return
    if (!hasSkill(target, 'zhoubuyi_silun')) return
    if (state.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'zhoubuyi_silun'
        && p.targetGeneralIndex === indexOfGeneral(state, target))) return
    askSkill(state, target, 'zhoubuyi_silun', '四论',
        '摸四张牌，然后依次将四张牌置于场上、牌堆顶或牌堆底', { zhoubuyi_silun_prep: false }, true)
}

export function tongxieMarkActive(state: GameState, general: GeneralInstance): boolean {
    return general.tongxieBy !== undefined && !!state.generals[general.tongxieBy]?.alive
}

export function pushTongxieDamageAsk(state: GameState, q: TongxieDamageQueue): boolean {
    while (q.pos < q.candidates.length) {
        const i = q.candidates[q.pos]
        q.pos += 1
        const g = state.generals[i]
        const target = state.generals[q.targetIdx]
        if (!g?.alive || !target?.alive) continue
        if (g.hpLostTurn === state.turnSerial || g.tongxieLostHpTurn === state.turnSerial) continue
        if (!tongxieMarkActive(state, g)) continue
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: i,
            context: {
                skillId: 'zhaoyan_tongxie_damage',
                skillName: '同协',
                description: `失去1点体力，防止【${getGeneralName(target)}】受到的${q.amount}点伤害？`,
                zhaoyan_tongxie_candidates: q.candidates,
                zhaoyan_tongxie_candidatePos: q.pos,
                zhaoyan_tongxie_damage_targetIndex: q.targetIdx,
                zhaoyan_tongxie_damage_attackerIndex: q.attackerIdx,
                zhaoyan_tongxie_damage_amount: q.amount,
                zhaoyan_tongxie_damage_cardId: q.cardId,
                zhaoyan_tongxie_damage_opts: q.resume,
            },
        })
        return true
    }
    return false
}

export function maybeTongxieDamage(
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
            && tongxieMarkActive(state, g)
        && g.hpLostTurn !== state.turnSerial && g.tongxieLostHpTurn !== state.turnSerial)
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

export function maybeXianyingDamage(state: GameState, target: GeneralInstance): void {
    if (!target.alive || target.hp <= 0 || !hasSkill(target, 'qinlang_xianying')) return
    if (state.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'qinlang_xianying'
        && p.targetGeneralIndex === indexOfGeneral(state, target))) return
    askSkill(state, target, 'qinlang_xianying', '贤膺',
        '摸两张牌，然后弃置任意张牌（本轮不能弃置与此前相同数量的牌）', {}, true)
}

export interface TongxieDamageQueue {
    candidates: number[]
    pos: number
    targetIdx: number
    attackerIdx?: number
    amount: number
    cardId?: string
    resume: DamageOpts
}

