/**
 * aiRespond 的技能交互分支（respondSkillInteractions，47 个 ResponseType 的 switch）。
 *
 * B2 第 1、2 步之后本文件已收缩为门面：
 * - 依赖与 init → ./ai-respond/deps.ts
 * - 闪/杀/桃三个家族分支 → ./ai-respond/dodge-or-aoe.ts、slash-or-aoe.ts、peach-save.ts
 * - 技能发动确认 → ./ai-respond/skill-activate-confirm.ts
 * - 下面剩下的 respondSkillInteractions 是 B2 第 3 步的拆块对象
 *
 * 再导出保持既有 import 路径可用（local-ai.ts / checks 仍从本文件取符号）。
 */
import { aliveEnemies, equipCardValue, equippedCards, getRolloutDepth, guanxingDrawValue, isDelayedTrickInJudgeZone, isDodge, isEnemy, isPeach, isRedCard, isSlash, lowestValueCards, myGenerals, xiaofanResponseCandidates, xiaofanResponseWorth } from './ai-respond/deps'
import { planGuanxing } from './ai-guanxing'
import { analyzeStrategy } from './ai-strategy'
import { guessHand, knownHand } from './ai-memory'
import { keepValue } from './ai-keep-context'
import { chainSplashValue } from './ai-forecast'
import { damageSeverity, effectiveDamage } from './ai-damage'
import { aiArmorCard, aiHasArmor, aiHasHorse } from './ai-equip'
import { rememberDeckTop } from './ai-memory'
import { EQUIP_SLOTS, evaluateBorrowAlly, otherAliveIndex, pickAllyStealCard, pickFankuiTransferCardId, pickHarvestCard, pickSharedTarget, pickSlash, pickYijiReceiverByNeed, planTuxi, rankEnemies } from './ai-respond-helpers'
import { respondChooseTarget, respondSkillPickCard } from './ai-respond-targets'
import { damageBackfire, lossBenefit } from './ai-synergy'
import { experimentOn, noteExperiment } from './ai-variant'
import { isBlackCard } from './card-utils'
import { xiahuiLocksCard } from './game-actions/legal-gates'
import { findBestYanjiaoSplit } from './game-actions/zhangchangpu-skills'
import { getAttackRange, getHandLimit } from './game-state'
import { bestStealSlot, kongchengGiftBlocked, pickTianxiangOption, pickTianxiangTarget, pickYijiReceiver, pickYinghunPlan, stealableEquipSlots } from './general-playbook'
import type { GeneralInstance } from 'sgsoffline-shared'
import type { PendingContext } from './pending-context'
import { randomInt } from './rng'
import { generalHasSkillMaybe as knowsSkill } from './skill-state'
import { BasicCardName, CardCategory, CardSuit, EquipSlot, EquipmentCardName, ResponseType, TrickCardName } from 'sgsoffline-shared'
import type { Card, GameState, PendingResponse } from 'sgsoffline-shared'
import { chooseBloodyAiKeepIds, chooseBloodyAiReplacement } from '../modes/BloodyBattle/bloody-replace'

export { initAiRespondBranches, type AiRespondBranchDeps } from './ai-respond/deps'
// 下面这些是 ai-respond-targets.ts 等外部模块从本文件取的活绑定，转手再导出
export { equippedCards, isDodge, isEnemy, isPeach, isSlash, lowestValueCards, equipCardValue } from './ai-respond/deps'
export { zhimengTarget, pickShuomengPindianCard } from './ai-respond/shared'
import { pickShuomengPindianCard as pickShuomengCard } from './ai-respond/shared'
export { respondSkillActivateConfirm } from './ai-respond/skill-activate-confirm'
export { respondDodgeOrAoe } from './ai-respond/dodge-or-aoe'
export { respondSlashOrAoe } from './ai-respond/slash-or-aoe'
export { respondPeachSave } from './ai-respond/peach-save'
export { respondChooseTarget, respondSkillPickCard } from './ai-respond-targets'

/** 拆/顺/寒冰剑选装备位：在牌面价值之外，威胁到残血队友的距离牌优先级最高。 */
function pickStealSlotForState(state: GameState, playerId: string, victim: GameState['generals'][number]): EquipSlot | undefined {
    const threatensLowAlly = state.generals.some((g) => g.alive && !isEnemy(state, g, playerId)
        && g.hp <= 2 && getAttackRange(victim, g, state.generals).inRange)
    return bestStealSlot(victim, (card) => equipCardValue(card)
        + (threatensLowAlly && card.name === EquipmentCardName.CROSSBOW ? 45 : 0)
        + (threatensLowAlly && card.equipSlot === EquipSlot.WEAPON
            && card.name !== EquipmentCardName.CROSSBOW ? 18 : 0)
        + (threatensLowAlly && card.equipSlot === EquipSlot.MINUS_HORSE ? 15 : 0))
}

/** 判定区延时牌危险度：闪电（3 点雷击）> 乐不思蜀（跳过出牌阶段）> 兵粮寸断（跳过摸牌），与筹计口径一致。 */
function delayedTrickDanger(c: Card): number {
    switch (c.name) {
        case TrickCardName.LIGHTNING: return 80
        case TrickCardName.OVERINDULGENCE: return 60
        case TrickCardName.SUPPLY_SHORTAGE: return 45
        default: return 20
    }
}

/** 从多张判定区延时牌里挑危险度最高的一张；并列按牌 id 兜底，保证结果确定。 */
function pickDangerDelayed(list: Card[]): Card | undefined {
    return [...list].sort((a, b) => delayedTrickDanger(b) - delayedTrickDanger(a)
        || a.id.localeCompare(b.id))[0]
}

/** 技能交互类询问（选牌 / 交牌 / 排序 / 拆装 / 改判等），保留原 switch 分派 */
export function respondSkillInteractions(
    state: GameState,
    playerId: string,
    pending: PendingResponse,
    ctx: PendingContext,
    targetIndex: number,
    payload: any,
    traceCandidates: Array<{ key: string; score: number; note?: string }>,
    traceMeta: Record<string, unknown>,
): string | undefined {
    let traceChosenKey: string | undefined
    switch (pending.type) {
        case ResponseType.SKILL_GANGLIE_CHOICE: {
            // 刚烈：手牌够2张就弃最没用的两张；两张都是桃/闪这类关键防御牌时，受 1 点伤害更划算
            const hand = state.generals[targetIndex]?.hand ?? []
            if (hand.length >= 2) {
                const ids = lowestValueCards(hand, 2)
                const picked = ids.map((id) => hand.find((c) => c.id === id)).filter((c): c is Card => !!c)
                const bothKey = picked.length === 2 && picked.every((c) => keepValue(c) >= 90)
                if (!bothKey) {
                    payload.cardId = 'discard'
                    payload.cardIds = ids
                }
            }
            break
        }
        case ResponseType.SKILL_FANJIAN_CHOICE: {
            // 反间：同花色牌少就弃牌，牌多且体力吃紧时宁可失去1点体力
            const self = state.generals[targetIndex]
            const suit = ctx.zhouyu_fanjian_suit as CardSuit
            const sameSuit = self?.hand.filter(c => c.suit === suit).length ?? 0
            if (!self) break
            payload.action = sameSuit < 2 ? 'loseHp'
                : (sameSuit <= 2 || self.hp <= 2 ? 'discard' : 'loseHp')
            break
        }
        case ResponseType.SKILL_QIANXI_PICK: {
            // 潜袭（界马岱）：展示一张手牌（不是弃牌），优先展示能打伤害的牌让本回合伤害+1：
            // 群体伤害（万箭/南蛮）>【杀】>【决斗】；颜色按目标手牌结构选——已知红防御（闪/桃）
            // 多就封红，已知黑杀/锦囊多就封黑，同档内取保留价值最低的。
            const qxSelf = state.generals[targetIndex]
            const qxIds = (ctx.candidateCardIds as string[] | undefined) ?? []
            const qxPool = (qxSelf?.hand ?? []).filter(c => qxIds.length === 0 || qxIds.includes(c.id))
            if (!qxSelf || qxPool.length === 0) {
                payload.cardId = 'decline'
                payload.action = 'decline'
                break
            }
            let qxRedLean = 0
            let qxBlackLean = 0
            for (let gi = 0; gi < state.generals.length; gi++) {
                const qxTarget = state.generals[gi]
                if (!qxTarget.alive || gi === targetIndex || !isEnemy(state, qxTarget, qxSelf.playerId)) continue
                if (getAttackRange(qxSelf, qxTarget, state.generals).distance > 1) continue
                for (const c of knownHand(state, gi)) {
                    if (isDodge(c) || isPeach(c)) qxRedLean += 1
                    else if (isSlash(c) || c.category === CardCategory.TRICK) qxBlackLean += 1
                }
            }
            const qxWantRed = qxRedLean >= qxBlackLean
            const qxRank = (c: Card) => {
                let score = 0
                if (c.category === CardCategory.TRICK && (c.name === TrickCardName.ARROWS || c.name === TrickCardName.BARBARIANS)) score = 130
                else if (isSlash(c)) score = 110
                else if (c.name === TrickCardName.DUEL) score = 80
                else score = 30
                if (isRedCard(c) === qxWantRed) score += 12
                else score -= 4
                return score
            }
            const qxPick = [...qxPool].sort((a, b) => qxRank(b) - qxRank(a)
                || keepValue(b, qxSelf) - keepValue(a, qxSelf)
                || a.id.localeCompare(b.id))[0]
            payload.cardId = qxPick.id
            payload.cardIds = [qxPick.id]
            break
        }
        case ResponseType.SKILL_GANGLIE_TARGET: {
            // 刚烈：优先压残血敌方；其次挑手牌最少（难弃牌）的角色判定
            const candidates = (ctx.candidateIndices as number[]) ?? []
            const pick = candidates
                .map(i => ({ i, g: state.generals[i] }))
                .filter(({ g }) => g && isEnemy(state, g, playerId))
                .sort((a, b) => a.g.hp - b.g.hp || a.g.hand.length - b.g.hand.length || a.i - b.i)[0]
            payload.targetIndex = pick?.i
            break
        }
        case ResponseType.SKILL_DIANHU_TARGET: {
            // 点虎：标记敌方核心/容易被己方集火的目标，避开防御强、难命中的人。
            // 评分：残血 > 手牌少（难防/缺闪） > 己方更多队友攻击范围覆盖；防具/+1 马扣分。
            const candidates = (ctx.candidateIndices as number[]) ?? []
            const team = myGenerals(state, playerId).filter(({ index }) => index !== targetIndex)
            const score = (g: (typeof state.generals)[number]) => {
                const wounded = (g.maxHp - g.hp) * 10
                const handShort = Math.max(0, 3 - g.hand.length) * 4
                const covered = team.filter(({ g: ally }) => ally.alive
                    && getAttackRange(ally, g, state.generals).inRange).length * 8
                const defense = (aiArmorCard(state, g) ? 8 : 0)
                    + (aiHasHorse(state, g, 'plus') ? 6 : 0)
                    + (aiHasHorse(state, g, 'minus') ? 2 : 0)
                return wounded + handShort + covered - defense
            }
            const pick = candidates
                .map(i => ({ i, g: state.generals[i] }))
                .filter(({ g }) => g && g.alive && isEnemy(state, g, playerId))
                .sort((a, b) => score(b.g) - score(a.g) || a.i - b.i)[0]
            // 无存活敌方可标记时放弃发动：不再盲取候选首项（可能是已阵亡角色，引擎会整条拒绝）
            if (pick) payload.targetIndex = pick.i
            else payload.action = 'decline'
            break
        }
        case ResponseType.SKILL_SHUOMENG_TARGET: {
            // 说盟：优先与敌方手牌多的角色拼点
            const candidates = (ctx.candidateIndices as number[]) ?? []
            const pick = candidates
                .map(i => ({ i, g: state.generals[i] }))
                .filter(({ g }) => g && g.alive && g.hand.length > 0)
                .sort((a, b) => Number(isEnemy(state, b.g, playerId)) - Number(isEnemy(state, a.g, playerId))
                    || b.g.hand.length - a.g.hand.length)[0]
            if (pick) payload.targetIndex = pick.i
            else payload.action = 'decline'
            break
        }
        case ResponseType.SKILL_SHUOMENG_CARD: {
            // 说盟拼点：选牌兼顾赢面与保留价值，不再固定出最大点数。
            // 评分口径见 shared.ts 的 shuomengPindianScore（确认层用同一个函数估胜算）。
            const hand = state.generals[targetIndex]?.hand ?? []
            const best = pickShuomengCard(hand, state.generals[targetIndex])
            if (best) payload.cardId = best.id
            break
        }
        case ResponseType.SKILL_MIJI_GIVE: {
            if (ctx.phase === 'target') {
                // 秘计：优先交给手牌最少的队友；文本为「可以」交牌，无队友可交时直接放弃，不把牌交给敌人。
                const giver = state.generals[targetIndex]
                const candidates = ((ctx.candidateIndices as number[]) ?? [])
                    .map(i => ({ i, g: state.generals[i] }))
                    .filter(({ g }) => g && g.alive && g !== giver)
                // 排序：己方缺牌（手牌少）优先；其次「有失去牌/用牌能力强」技能的武将（旋风/枭姬/连营/屯田，
                // lossBenefit 加权）；并列按座次兜底。只在己方盟友里挑，敌人永不入选。
                const ally = candidates
                    .filter(({ i, g }) => !isEnemy(state, g, playerId) && !kongchengGiftBlocked(state, i))
                    .sort((a, b) => a.g.hand.length - b.g.hand.length
                        || lossBenefit(b.g) - lossBenefit(a.g)
                        || a.i - b.i)[0]
                if (ally) payload.targetIndex = ally.i
                else payload.action = 'decline'
                break
            }
            const count = Math.max(0, (ctx.count as number) ?? 0)
            const hand = state.generals[targetIndex]?.hand ?? []
            if (count > 0 && hand.length >= count) {
                payload.cardIds = [...hand]
                    .sort((a, b) => keepValue(a) - keepValue(b))
                    .slice(0, count)
                    .map(c => c.id)
            } else {
                payload.action = 'decline'
            }
            break
        }
        case ResponseType.SKILL_QIZHI_TARGET: {
            // 奇制：敌方有装备/判定牌时拆敌；否则弃“失去牌能触发技能”的队友
            // （旋风 / 枭姬 / 连营 / 屯田），这类联动比对敌人随机弃一张更值
            const candidates = (ctx.candidateIndices as number[]) ?? []
            // 候选是询问入队时筛出来的，到真正响应时目标可能已经被掏空，
            // 选到这种目标会撞「该角色没有可弃置的牌」，只能改发放弃，白丢一次奇制。
            const discardable = candidates.filter((idx) => {
                const g = state.generals[idx]
                return !!g?.alive && (g.hand.length > 0 || equippedCards(g).length > 0)
            })
            if (discardable.length === 0) {
                payload.action = 'decline'
                break
            }
            const enemy = rankEnemies(state, playerId)
                .find(({ index, g }) => discardable.includes(index) &&
                    equippedCards(g).length > 0)
            if (enemy) {
                payload.targetIndex = enemy.index
                break
            }
            const combo = discardable
                .map((index) => ({ index, g: state.generals[index] }))
                .filter(({ g }) => g && !isEnemy(state, g, playerId) &&
                    (g.hand.length > 0 || equippedCards(g).length > 0))
                .sort((a, b) => lossBenefit(b.g) - lossBenefit(a.g))[0]
            const fallback = rankEnemies(state, playerId).find(({ index }) => discardable.includes(index))
            if (combo && lossBenefit(combo.g) > 0) payload.targetIndex = combo.index
            else if (fallback) payload.targetIndex = fallback.index
            else payload.action = 'decline'
            break
        }
        case ResponseType.SKILL_CHOOSE_TARGET: {
            // 断津（骥李典）：只在敌方里选，优先有装备（可拆关键装备）的敌人，其次手牌多者
            if (ctx.skillId === 'lidian_ji_duanjin') {
                const cands = (ctx.candidateIndices as number[] | undefined) ?? []
                const eqScore = (g: any) => {
                    let s = 0
                    for (const c of Object.values(g.equip ?? {}) as any[]) if (c) s += equipCardValue(c)
                    return s
                }
                const pick = cands
                    .map(i => ({ i, g: state.generals[i] }))
                    .filter(x => x.g?.alive && isEnemy(state, x.g, playerId)
                        && (x.g.hand.length > 0 || Object.values(x.g.equip ?? {}).some(Boolean)))
                    .sort((a, b) => eqScore(b.g) - eqScore(a.g) || b.g.hand.length - a.g.hand.length || a.i - b.i)[0]
                if (pick) payload.targetIndex = pick.i
                else payload.action = 'decline'
                break
            }
            // 方统（张梁）：只对敌人造成雷伤，优先残血敌人；无敌人时放弃
            if (ctx.skillId === 'zhangliang_fangtong_target') {
                const cands = (ctx.candidateIndices as number[] | undefined) ?? []
                const pick = cands
                    .map(i => ({ i, g: state.generals[i] }))
                    .filter(x => x.g?.alive && isEnemy(state, x.g, playerId))
                    .sort((a, b) => a.g.hp - b.g.hp || a.g.hand.length - b.g.hand.length || a.i - b.i)[0]
                if (pick) payload.targetIndex = pick.i
                else payload.action = 'decline'
                break
            }
            // 英博（谋吕蒙）：攻略要求不可响应伤害牌结算后优先交给己方缺牌/菜刀核心，不给敌方；无队友则放弃
            if (ctx.skillId === 'lvmeng_mou_yingbo') {
                const cands = (ctx.candidateIndices as number[] | undefined) ?? []
                const pick = cands
                    .map(i => ({ i, g: state.generals[i] }))
                    .filter(x => x.g?.alive && !isEnemy(state, x.g, playerId))
                    .sort((a, b) => a.g.hand.length - b.g.hand.length
                        || (b.g.equip?.weapon ? 1 : 0) - (a.g.equip?.weapon ? 1 : 0)
                        || a.i - b.i)[0]
                if (pick) payload.targetIndex = pick.i
                else payload.action = 'decline'
                break
            }
            // 穆穆（SP孙鲁育）：弃装备时挑敌方装备最多/最有价值者；获得时优先带防具的目标
            if (ctx.skillId === 'sunluyu_sp_mumu') {
                const cands = (ctx.candidateIndices as number[] | undefined) ?? []
                const action = String(ctx.sunluyu_sp_mumu_action ?? 'discard')
                const eqScore = (g: any) => {
                    let s = 0
                    for (const c of Object.values(g.equip ?? {}) as any[]) if (c) s += equipCardValue(c)
                    return s
                }
                const pick = cands
                    .map(i => ({ i, g: state.generals[i] }))
                    .filter(x => x.g?.alive && Object.values(x.g.equip ?? {}).some(Boolean))
                    .sort((a, b) => {
                        if (action === 'gain') {
                            const aa = a.g.equip?.armor ? 1 : 0
                            const ba = b.g.equip?.armor ? 1 : 0
                            if (aa !== ba) return ba - aa
                            const ae = isEnemy(state, a.g, playerId) ? 1 : 0
                            const be = isEnemy(state, b.g, playerId) ? 1 : 0
                            if (ae !== be) return be - ae
                        } else {
                            const ae = isEnemy(state, a.g, playerId) ? 1 : 0
                            const be = isEnemy(state, b.g, playerId) ? 1 : 0
                            if (ae !== be) return be - ae
                        }
                        return eqScore(b.g) - eqScore(a.g) || a.i - b.i
                    })[0]
                if (pick) payload.targetIndex = pick.i
                break
            }
            // 匡弼（界孙登）：优先手牌多的队友，避开残血且只剩单牌的队友（不掏空其防御）
            if (ctx.skillId === 'sundeng_jie_kuangbi_target') {
                const cands = (ctx.candidateIndices as number[] | undefined) ?? []
                const pick = cands
                    .map(i => ({ i, g: state.generals[i] }))
                    .filter(x => x.g?.alive && !isEnemy(state, x.g, playerId) && x.g.hand.length > 0
                        && !(x.g.hp <= 2 && x.g.hand.length === 1))
                    .sort((a, b) => b.g.hand.length - a.g.hand.length || b.g.hp - a.g.hp || a.i - b.i)[0]
                if (pick) payload.targetIndex = pick.i
                break
            }
            // 荡尘（星丁奉）：攻略要求选本回合要集火的敌人（且要有手牌可交，否则荡尘直接结束）
            if (ctx.skillId === 'dingfeng_xing_dangchen_target') {
                const cands = (ctx.candidateIndices as number[] | undefined) ?? []
                const pick = cands
                    .map(i => ({ i, g: state.generals[i] }))
                    .filter(x => x.g?.alive && isEnemy(state, x.g, playerId) && x.g.hand.length > 0)
                    .sort((a, b) => a.g.hp - b.g.hp || b.g.hand.length - a.g.hand.length || a.i - b.i)[0]
                if (pick) payload.targetIndex = pick.i
                break
            }
            // 燔心（SP诸葛亮）：按攻略「看谁更能攒暴怒与扛锦囊代价」——优先给敌人（无谋消耗其锦囊、暴怒由 SP诸葛亮收回摸牌），
            // 没有可选的敌人时才给血量/手牌更厚的队友。
            if (ctx.skillId === 'zhugeliang_sp_fanxin_target') {
                const cands = (ctx.candidateIndices as number[] | undefined) ?? []
                const pick = cands
                    .map(i => ({ i, g: state.generals[i] }))
                    .filter(x => x.g?.alive)
                    .sort((a, b) => {
                        const ea = isEnemy(state, a.g, playerId) ? 1 : 0
                        const eb = isEnemy(state, b.g, playerId) ? 1 : 0
                        if (ea !== eb) return eb - ea
                        return (b.g.hp * 2 + b.g.hand.length) - (a.g.hp * 2 + a.g.hand.length)
                    })[0]
                if (pick) payload.targetIndex = pick.i
                break
            }
            respondChooseTarget(state, playerId, ctx, targetIndex, payload)
            break
        }
        case ResponseType.SKILL_GIVE_CARDS: {
            const self = state.generals[targetIndex]
            const need = Math.max(1, (ctx.count as number) ?? 0)
            // 逆固（孙綝）：手牌紧张时不交，让对手伤害+1
            if ((ctx.skillId as string) === 'sunchen_shi_nigu_give' && (self?.hand.length ?? 0) <= 2) {
                payload.action = 'decline'
                break
            }
            if (self && self.hand.length > 0) {
                payload.cardIds = lowestValueCards(self.hand, Math.min(need, self.hand.length))
            } else if (self && ctx.allowEquip) {
                // 谦雅是“任意张牌”：手牌交完时可以改交装备区
                const equips = (['weapon', 'armor', 'plus_horse', 'minus_horse'] as const)
                    .map(slot => self.equip?.[slot])
                    .filter((c): c is Card => !!c)
                if (equips.length > 0) {
                    payload.cardIds = lowestValueCards(equips, Math.min(need, equips.length))
                } else if (!ctx.mandatory) {
                    payload.action = 'decline'
                }
            } else if (!ctx.mandatory) {
                payload.action = 'decline'
            }
            break
        }
        case ResponseType.LANDLORD_REWARD: {
            const rewardSelf = state.generals[targetIndex]
            if (rewardSelf) {
                // 仅濒死线（1 血）回血保命；血线健康时摸两张补牌差更赚，不再一受伤就回体力
                payload.action = rewardSelf.hp <= 1 ? 'recover' : 'draw'
            }
            break
        }
        case ResponseType.FOUR_MULLIGAN: {
            const self = state.generals[targetIndex]
            const low = (self?.hand ?? []).filter(c => keepValue(c) < 70)
            if (low.length > 0) {
                payload.action = 'mulligan'
                payload.cardIds = low.map(c => c.id)
            } else {
                payload.action = 'skip'
            }
            break
        }
        case ResponseType.BLOODY_REPLACE_GENERAL: {
            const id = chooseBloodyAiReplacement(state, targetIndex)
            if (id) {
                payload.action = 'replace'
                payload.generalId = id
            }
            break
        }
        case ResponseType.BLOODY_KEEP_HAND: {
            const ids = chooseBloodyAiKeepIds(state, targetIndex)
            payload.action = 'keep'
            payload.cardIds = ids
            break
        }
        case ResponseType.SKILL_PICK_CARD: {
            // 断津（骥李典）：优先拆敌方关键装备（明置），没有装备才盲拆一张手牌
            if (ctx.skillId === 'lidian_ji_duanjin') {
                const owner = state.generals[Number(ctx.areaOwnerIndex ?? -1)]
                const equips = Object.values(owner?.equip ?? {}).filter((c): c is Card => !!c)
                if (equips.length > 0) {
                    const best = [...equips].sort((a, b) => equipCardValue(b) - equipCardValue(a))[0]
                    payload.cardIds = [best.id]
                } else if (owner && owner.hand.length > 0) {
                    payload.cardIds = [owner.hand[0].id]
                }
                break
            }
            // 慨公（骥李典）：只把低价值手牌（保留值≤80）拿去与牌堆底交换，至多2张；全关键牌就放弃
            if (ctx.skillId === 'lidian_ji_kaigong_pick') {
                const self = state.generals[targetIndex]
                const hand = self?.hand ?? []
                const low = hand.filter(c => keepValue(c, self) <= 88)
                if (low.length > 0) payload.cardIds = lowestValueCards(low, Math.min(2, low.length))
                else payload.action = 'decline'
                break
            }
            // 方统（张梁）：置入手牌时优先选能与现有“方”凑成 36 点的牌（可打 3 点雷伤），否则弃最不值钱的牌
            if (ctx.skillId === 'zhangliang_fangtong_put') {
                const self = state.generals[targetIndex]
                const hand = self?.hand ?? []
                if (hand.length > 0) {
                    const fang = self?.zhangliangFang ?? []
                    const canReach36 = (extra: number): boolean => {
                        const target = 36 - extra
                        if (target < 0) return false
                        const vals = fang.map(c => c.value)
                        const dp = new Set<number>([0])
                        for (const v of vals) {
                            for (const s of [...dp]) {
                                const ns = s + v
                                if (ns === target) return true
                                if (ns < target) dp.add(ns)
                            }
                        }
                        return target === 0
                    }
                    const reachable = hand.filter(c => canReach36(c.value))
                    const pool = reachable.length > 0 ? reachable : hand
                    payload.cardIds = lowestValueCards(pool, 1)
                }
                break
            }
            // 激峭（孙翊）：选牌后若剩余红黑相等则回复体力、否则失去体力；优先选能让剩余两色相等的牌，
            // 否则优先抽数量多的颜色以缩小差距，最后按牌面保留价值挑最便宜的。
            if (ctx.skillId === 'sunyi_jiqiao') {
                const self = state.generals[targetIndex]
                const pool = self?.sunyiJiqiaoCards ?? []
                if (pool.length > 0) {
                    const reds = pool.map(c => CardSuit.HEART === c.suit || CardSuit.DIAMOND === c.suit)
                    const totalRed = reds.filter(Boolean).length
                    const totalBlack = pool.length - totalRed
                    const scored = pool.map((c, i) => {
                        const isRed = reds[i]
                        const remRed = totalRed - (isRed ? 1 : 0)
                        const remBlack = totalBlack - (isRed ? 0 : 1)
                        const balanced = remRed === remBlack
                        const diff = Math.abs(remRed - remBlack)
                        return { id: c.id, balanced, diff, keep: keepValue(c) }
                    }).sort((a, b) => (b.balanced ? 1 : 0) - (a.balanced ? 1 : 0)
                        || a.diff - b.diff || a.keep - b.keep)
                    payload.cardIds = [scored[0].id]
                }
                break
            }
            // 魅步（SP孙鲁育）/ 穆穆（SP孙鲁育）/ 止息（SP孙鲁育授予）：
            // 魅步弃最不值钱的牌；止息弃最低价值手牌；穆穆弃/取装备时按装备价值挑（弃敌方最贵、取防御装）
            if (ctx.skillId === 'sunluyu_sp_meibu_pick') {
                const self = state.generals[targetIndex]
                const all = [...(self?.hand ?? []), ...Object.values(self?.equip ?? {}).filter((c): c is Card => !!c)]
                if (all.length > 0) payload.cardIds = lowestValueCards(all, 1)
                break
            }
            if (ctx.skillId === 'sunluyu_sp_zhixi_pick') {
                const self = state.generals[targetIndex]
                if ((self?.hand.length ?? 0) > 0) payload.cardIds = lowestValueCards(self!.hand, 1)
                break
            }
            if (ctx.skillId === 'sunluyu_sp_mumu_pick') {
                const owner = state.generals[Number(ctx.areaOwnerIndex ?? -1)]
                const cards = Object.values(owner?.equip ?? {}).filter((c): c is Card => !!c)
                if (cards.length > 0) {
                    const sorted = [...cards].sort((a, b) => equipCardValue(b) - equipCardValue(a))
                    const action = String(ctx.sunluyu_sp_mumu_action ?? 'discard')
                    const pick = action === 'gain'
                        ? (sorted.find(c => c.id === owner?.equip?.armor?.id) ?? sorted[0])
                        : sorted[0]
                    payload.cardIds = [pick.id]
                }
                break
            }
            // 匡弼（界孙登）：队友把至多3张最低价值牌暂放到孙登武将牌上；敌人直接不给；残血只剩单牌的队友不掏空
            if (ctx.skillId === 'sundeng_jie_kuangbi_pick') {
                const self = state.generals[targetIndex]
                const owner = state.generals.find(g => g.kuangbiJieTargetIndex === targetIndex)
                if (self && owner && !isEnemy(state, owner, playerId)) {
                    if (!(self.hp <= 2 && self.hand.length === 1)) {
                        const n = Math.min(3, self.hand.length)
                        if (n > 0) payload.cardIds = lowestValueCards(self.hand, n)
                    }
                }
                break
            }
            // 荡尘（星丁奉）：目标交牌时只交1张最不值钱的牌（交给友方时让 X 可压到1）；
            // 星丁奉自己弃牌时也只弃1张，X=1 保证本阶段对其用的每张【杀】/普通锦囊都判定为倍数、额外结算。
            if (ctx.skillId === 'dingfeng_xing_dangchen_give' || ctx.skillId === 'dingfeng_xing_dangchen_discard') {
                const self = state.generals[targetIndex]
                const hand = self?.hand ?? []
                if (hand.length > 0) payload.cardIds = lowestValueCards(hand, 1)
                break
            }
            respondSkillPickCard(state, playerId, ctx, targetIndex, payload)
            break
        }
        case ResponseType.SKILL_JINQU_DISCARD: {
            const count = Math.max(0, (ctx.discardCount as number) ?? 0)
            const hand = state.generals[targetIndex]?.hand ?? []
            if (count > 0 && hand.length >= count) payload.cardIds = lowestValueCards(hand, count)
            break
        }
        case ResponseType.SKILL_DUFENG_CHOICE: {
            // 独锋（凌操）：满血/血线充裕时两项都执行（涨 X 变多刀）；血线低时只废除最不重要的栏位保血
            const self = state.generals[targetIndex]
            const slots = (ctx.candidateSlots as EquipSlot[]) ?? []
            const actions = ((ctx.options as { action?: string }[] | undefined) ?? []).map(o => o.action)
            const hasAction = (a: string) => actions.length === 0 ? true : actions.includes(a)
            const keepHp = (self?.hp ?? 0) > 2
            // 废除空栏不丢装备；已装备的栏按装备价值从低到高挑最不值的一件废掉。
            // 多个空栏并列时按「+1马 → -1马 → 武器 → 防具」优先废最不重要的栏位
            //（旧写法按 localeCompare 排序，空栏并列时总是先废防具）。
            const dufSlotValue = (s: EquipSlot): number => {
                const card = self?.equip?.[s]
                return card ? equipCardValue(card) : -1
            }
            const dufEmptyRank: Record<string, number> = {
                [EquipSlot.PLUS_HORSE]: 0, [EquipSlot.MINUS_HORSE]: 1, [EquipSlot.WEAPON]: 2, [EquipSlot.ARMOR]: 3,
            }
            const worstSlot = [...slots].sort((a, b) => dufSlotValue(a) - dufSlotValue(b)
                || (dufEmptyRank[a] ?? 9) - (dufEmptyRank[b] ?? 9))[0]
            traceCandidates.push({
                key: `${pending.type}:loseHp`, score: keepHp ? 70 : 40, note: '失去 1 点体力',
            })
            traceCandidates.push({
                key: `${pending.type}:abolish`, score: keepHp ? 45 : 70, note: '废除一个装备栏',
            })
            if (hasAction('both') && (self?.hp ?? 0) >= 3 && slots.length > 0) {
                payload.action = 'both'
                payload.slot = worstSlot
            } else if (hasAction('loseHp') && (keepHp || slots.length === 0)) {
                payload.action = 'loseHp'
            } else if (hasAction('abolish') && slots.length > 0) {
                payload.action = 'abolish'
                payload.slot = worstSlot
            } else if (hasAction('loseHp')) {
                payload.action = 'loseHp'
            } else {
                payload.action = 'decline'
            }
            traceChosenKey = `${pending.type}:${payload.action}`
            break
        }
        case ResponseType.SKILL_ZHONGYONG_GIVE: {
            // 界周仓：整批交出，交给满足条件且手牌最少的队友（无队友时优先交给自己）
            if (ctx.zhoucang_zhongyong_allCards) {
                const allSelf = state.generals[targetIndex]
                const candSet = Array.isArray(ctx.candidateIndices)
                    ? new Set(ctx.candidateIndices as number[]) : undefined
                const turn = state.turnSerial ?? 0
                const eligible = (index: number, g: GeneralInstance) => g.alive
                    && !kongchengGiftBlocked(state, index)
                    && (!candSet || candSet.has(index))
                    && g.zhongyongJieGainTurn !== turn
                const teammates = myGenerals(state, playerId)
                    .filter(({ index, g }) => g !== allSelf && eligible(index, g))
                    .sort((a, b) => a.g.hand.length - b.g.hand.length)
                const selfEligible = !!allSelf && eligible(targetIndex, allSelf)
                const allRecipient = teammates[0] ?? (selfEligible ? { index: targetIndex, g: allSelf } : undefined)
                payload.action = allRecipient ? 'confirm' : 'decline'
                if (allRecipient) payload.targetIndex = allRecipient.index
                // 整批交出不消耗额外牌，只有「交 / 不交」两个动作；有队友可交就交
                traceCandidates.push({
                    key: `${pending.type}:confirm`, score: allRecipient ? 70 : 0, note: '整批交给队友',
                })
                traceCandidates.push({
                    key: `${pending.type}:decline`, score: allRecipient ? 20 : 60, note: '不交',
                })
                traceChosenKey = `${pending.type}:${payload.action}`
                break
            }
            // 忠勇：把牌交给手牌最少的队友，优先给红色牌（可触发追杀）
            const self = state.generals[targetIndex]
            const recipient = myGenerals(state, playerId)
                .filter(({ index, g }) => g.alive && g !== self && !kongchengGiftBlocked(state, index))
                .sort((a, b) => a.g.hand.length - b.g.hand.length)[0]
            if (!recipient) {
                payload.action = 'decline'
                break
            }
            // 可交出的牌是发动时记下的那几张，可能已经不在了（被用掉/被拆）。
            // 之前两个分支都不成立时仍默认发 give_dodge，引擎只会回「没有可交出的牌」。
            const attackCard = ctx.attackCardId
                ? state.discard.find(c => c.id === ctx.attackCardId)
                : undefined
            const dodgeIds = (ctx.dodgeCardIds as string[] | undefined) ?? []
            const availableDodges = dodgeIds
                .map(id => state.discard.find(c => c.id === id))
                .filter((c): c is Card => !!c)
            // 多张【闪】（无双/短兵需两张闪等场景）：技能口径红牌可触发追杀，红牌优先；
            // 同色取保留价值最低的一张，不再被弃牌堆顺序锁死首项。
            availableDodges.sort((a, b) =>
                Number(isBlackCard(a)) - Number(isBlackCard(b))
                || keepValue(a) - keepValue(b)
                || a.id.localeCompare(b.id))
            const dodgeCard = availableDodges[0]
            // 三个动作的代价不同：红色【闪】能触发追杀，【杀】是即时输出，放弃是保牌。
            // 只把当前真能交出的牌放进候选表，免得统计把 0 分当成「可选但很差」
            if (dodgeCard) {
                traceCandidates.push({
                    key: `${pending.type}:give_dodge`,
                    score: isRedCard(dodgeCard) ? 72 : 60,
                    note: isRedCard(dodgeCard) ? '交出红【闪】（可触发追杀）' : '交出【闪】',
                })
            }
            if (attackCard) {
                traceCandidates.push({ key: `${pending.type}:give_slash`, score: 66, note: '交出【杀】' })
            }
            traceCandidates.push({ key: `${pending.type}:decline`, score: 20, note: '不交' })
            if (dodgeCard && isRedCard(dodgeCard)) {
                payload.action = 'give_dodge'
                payload.cardId = dodgeCard.id
                payload.targetIndex = recipient.index
            } else if (attackCard) {
                payload.action = 'give_slash'
                payload.targetIndex = recipient.index
            } else if (dodgeCard) {
                payload.action = 'give_dodge'
                payload.cardId = dodgeCard.id
                payload.targetIndex = recipient.index
            } else {
                payload.action = 'decline'
            }
            traceChosenKey = `${pending.type}:${payload.action}`
            break
        }
        case ResponseType.SKILL_ZHONGYONG_SLASH: {
            // 忠勇：有杀且攻击范围内有敌人时出杀；目标按通用 slash 口径挑集火/残血敌人
            const self = state.generals[targetIndex]
            const candidates = (ctx.candidateIndices as number[]) ?? []
            const slashId = pickSlash(state, targetIndex)
            const slash = slashId ? self?.hand.find(c => c.id === slashId) : undefined
            const target = pickSharedTarget(state, playerId, candidates, 'slash')
            if (slash && target !== undefined) {
                payload.action = 'slash'
                payload.cardId = slash.id
                payload.targetIndex = target
            } else {
                payload.action = 'decline'
            }
            break
        }
        case ResponseType.SKILL_GUANXING_ARRANGE: {
            const cards: Card[] = ctx.guanxingCards ?? []
            if (ctx.mode === 'aocai') {
                // 傲才：从牌堆顶翻开的牌里挑一张可用的【闪】；没有可用的就不出闪
                const usableIds = new Set((ctx.zhugeke_aocai_usableIds ?? []) as string[])
                const usable = cards.filter((c) => usableIds.has(c.id))
                payload.action = 'aocai_pick'
                if (usable.length > 0) {
                    const best = [...usable].sort((a, b) => keepValue(b) - keepValue(a))[0]
                    payload.cardId = best.id
                }
                break
            }
            if (ctx.mode === 'yuhua') {
                // 羽化（结束阶段）：本人本回合不再判定/摸牌，控顶只看下一存活角色——
                // 下家是队友：好牌置顶给其判定/摸到；下家是敌人：废牌置顶让其先摸，好牌置底。
                const yuhuaPlan = planGuanxing({
                    state,
                    selfIndex: targetIndex,
                    cards,
                    score: (c) => keepValue(c),
                    drawScore: (c) => guanxingDrawValue(state, targetIndex, c),
                    nextDrawScore: (c, nextIndex) => guanxingDrawValue(state, nextIndex, c),
                    endPhase: true,
                })
                payload.topCardIds = yuhuaPlan.top.map((c) => c.id)
                payload.bottomCardIds = yuhuaPlan.bottom.map((c) => c.id)
                if (getRolloutDepth() === 0) rememberDeckTop(state, payload.topCardIds)
                break
            }
            if (ctx.mode === 'yingshi') {
                // 鹰视：观到的牌 + 自己区域牌按下家阵营分配——队友摸到好牌，敌人摸到废牌。
                // 翻面角色下回合被跳过，牌堆顶由下一名存活角色先摸。
                const yingshiSelf = state.generals[targetIndex]
                let yingshiNext: GeneralInstance | undefined
                const yingshiN = state.generals.length
                for (let step = 1; step < yingshiN; step++) {
                    const g = state.generals[(targetIndex + step) % yingshiN]
                    if (g?.alive) { yingshiNext = g; break }
                }
                const yingshiFriendly = !!yingshiSelf && !!yingshiNext
                    && yingshiNext.faction === yingshiSelf.faction
                const yingshiRanked = [...cards].sort((a, b) => keepValue(a) - keepValue(b))
                const top = yingshiFriendly ? yingshiRanked.slice(-1) : yingshiRanked.slice(0, 1)
                payload.topCardIds = top.map((c) => c.id)
                payload.bottomCardIds = cards.filter((c) => !top.includes(c)).map((c) => c.id)
                break
            }
            if (ctx.mode === 'xunxun') {
                // 恂恂：必须恰好两张置顶，牌堆不足时才减少
                const ranked = [...cards].sort((a, b) => keepValue(b) - keepValue(a))
                const xunTop = ranked.slice(0, Math.min(2, ranked.length))
                payload.topCardIds = xunTop.map((c) => c.id)
                payload.bottomCardIds = cards.filter((c) => !xunTop.includes(c)).map((c) => c.id)
                if (getRolloutDepth() === 0) rememberDeckTop(state, payload.topCardIds)
                break
            }
            if (ctx.mode === 'zuilun') {
                // 罪论：左栏为获得的牌（数量必须为 X，优先高价值牌）；右栏为按顺序放回牌堆顶的牌，
                // 依下家阵营控顶——下家是敌人时把低价值牌排在最前让其先摸，是队友时把高价值牌排前。
                const gainLimit = Math.min((ctx.zhugezhan_zuilun_gainCount as number) ?? 0, cards.length)
                const ranked = [...cards].sort((a, b) => keepValue(b) - keepValue(a))
                const gained = ranked.slice(0, gainLimit).map((c) => c.id)
                payload.topCardIds = gained
                const rest = cards.filter((c) => !gained.includes(c.id))
                const n = state.generals.length
                let nextIdx = -1
                for (let step = 1; step <= n; step++) {
                    const j = (targetIndex + step) % n
                    if (j !== targetIndex && state.generals[j]?.alive) { nextIdx = j; break }
                }
                const next = nextIdx >= 0 ? state.generals[nextIdx] : undefined
                if (next) {
                    const nextIsEnemy = isEnemy(state, next, playerId)
                    rest.sort((a, b) => nextIsEnemy ? keepValue(a) - keepValue(b) : keepValue(b) - keepValue(a))
                }
                payload.bottomCardIds = rest.map((c) => c.id)
                break
            }
            if (ctx.mode === 'qianlong') {
                // 潜龙：左栏为获得的牌（至多已损失体力值张），右栏为按顺序置于牌堆底。
                // 只拿保留价值 ≥55 的有用牌（不用全拿，低价值牌控底）；
                // 若主人 1 血且决讨未用，把可用输出/锦囊排在牌堆底末尾（pop 先取到）。
                const qianlongLimit = Math.min(
                    Math.max(0, (ctx.caomao_qianlong_max as number) ?? 0), cards.length)
                const ranked = [...cards].sort((a, b) => keepValue(b) - keepValue(a))
                const gained = ranked.filter((c) => keepValue(c) >= 55)
                    .slice(0, qianlongLimit).map((c) => c.id)
                payload.topCardIds = gained
                const qlOwner = state.generals[targetIndex]
                const qlReady = !!qlOwner?.alive && qlOwner.hp === 1
                    && !(qlOwner.usedLimitedSkills ?? []).includes('caomao_juetao')
                const qlUsable = (c: Card) => c.category === CardCategory.BASIC
                    || (c.category === CardCategory.TRICK && String(c.trickType ?? '') === 'instant')
                const remaining = cards.filter((c) => !gained.includes(c.id))
                if (qlReady) remaining.sort((a, b) => Number(qlUsable(a)) - Number(qlUsable(b)))
                payload.bottomCardIds = remaining.map((c) => c.id)
                break
            }
            if (ctx.mode === 'chengxiang') {
                // 称象：左栏为获得的牌（点数之和≤13，刚好 13 下次多亮一张），右栏进弃牌堆
                const sumLimit = (ctx.caochong_chengxiang_sumLimit as number) ?? 13
                let bestIds: string[] = []
                let bestScore = -1
                const total = cards.length
                for (let mask = 0; mask < (1 << total); mask++) {
                    const picked = cards.filter((_, i) => (mask & (1 << i)) !== 0)
                    const sum = picked.reduce((s, c) => s + c.value, 0)
                    if (sum > sumLimit) continue
                    const score = picked.reduce((s, c) => s + keepValue(c), 0)
                        + (sum === sumLimit ? 400 : 0)
                    if (score > bestScore) {
                        bestScore = score
                        bestIds = picked.map((c) => c.id)
                    }
                }
                payload.topCardIds = bestIds
                payload.bottomCardIds = cards.filter((c) => !bestIds.includes(c.id)).map((c) => c.id)
                break
            }
            if (ctx.mode === 'yanjiao') {
                // 严教：左栏给张昌蒲、右栏给自己的等和两组；未分组的牌进弃牌堆
                const ownerIdx = Number(ctx.yanjiao_ownerIndex ?? ctx.zhangchangpu_yanjiao_ownerIndex)
                const owner = state.generals[ownerIdx]
                const ownerAlly = !!owner && !isEnemy(state, owner, playerId)
                const best = cards.length >= 2
                    ? findBestYanjiaoSplit(cards, (ownerCards, targetCards) => {
                        const used = new Set([...ownerCards, ...targetCards].map((c) => c.id))
                        const leftover = cards.length - used.size
                        const ownerValue = ownerCards.reduce((s, c) => s + keepValue(c), 0)
                        const targetValue = targetCards.reduce((s, c) => s + keepValue(c), 0)
                        const penalty = leftover > 1 ? 8 : 0
                        return ownerAlly
                            ? ownerValue + targetValue - penalty
                            : targetValue - ownerValue + penalty
                    })
                    : null
                payload.action = 'guanxing'
                payload.topCardIds = best ? best.ownerIds : []
                payload.bottomCardIds = best ? best.targetIds : []
                break
            }
            const plan = planGuanxing({
                state,
                selfIndex: targetIndex,
                cards,
                score: (c) => keepValue(c),
                drawScore: (c) => guanxingDrawValue(state, targetIndex, c),
                nextDrawScore: (c, nextIndex) => guanxingDrawValue(state, nextIndex, c),
                endPhase: !!ctx.guanxingEndPhase,
            })
            payload.topCardIds = plan.top.map((c) => c.id)
            payload.bottomCardIds = plan.bottom.map((c) => c.id)
            if (getRolloutDepth() === 0) rememberDeckTop(state, payload.topCardIds)
            break
        }
        case ResponseType.SKILL_TUXI_CHOOSE: {
            // 该 pending 会多次询问，必须排除已选过的角色；无新目标时传空数组结束选择
            const max = ctx.remainingPicks ?? 2
            const picked: number[] = ctx.zhangliao_tuxi_pickedIndices ?? []
            const plan = planTuxi(state, playerId, targetIndex, {
                excludeIndices: picked,
                maxPicks: max,
            })
            payload.targetIndices = plan.map((p) => p.targetIndex)
            const ids = plan.map((p) => p.cardId ?? '')
            if (ids.some(Boolean)) payload.cardIds = ids
            break
        }
        case ResponseType.SKILL_FANKUI_PICK: {
            const source = state.generals[ctx.sourceGeneralIndex ?? -1]
            if (ctx.lvbu_liyu_triggered) {
                // 利驭：优先拿非装备牌（避免触发决斗），没有则拿价值最高的装备
                const safe = [
                    ...(source?.hand ?? []),
                    ...(source?.judgeZone ?? []),
                ].filter((c) => c.category !== CardCategory.EQUIPMENT)
                    .sort((a, b) => keepValue(b) - keepValue(a))[0]
                const equipCard = source
                    ? Object.values(source.equip).filter((c): c is Card => !!c)
                        .sort((a, b) => keepValue(b) - keepValue(a))[0]
                    : undefined
                if (safe) payload.cardId = safe.id
                else if (equipCard) payload.cardId = equipCard.id
            } else if (source && !isEnemy(state, source, playerId)) {
                // 反馈对队友只传递需要的牌（缺闪/酒、杀多缺连弩）；其余情况退而拿最便宜的一张
                const wanted = pickFankuiTransferCardId(state, targetIndex, ctx.sourceGeneralIndex ?? -1)
                if (wanted) {
                    payload.cardId = wanted
                } else {
                    const pool = [...source.hand, ...equippedCards(source)]
                        .sort((a, b) => keepValue(a) - keepValue(b))
                    if (pool[0]) payload.cardId = pool[0].id
                    else if (source.hand.length > 0) payload.cardId = '__random_hand__'
                }
            } else if (source && source.hand.length > 0) {
                // 反馈敌方：拿走保留价值最高的手牌，不再随机取一张
                const bestHand = [...source.hand]
                    .sort((a, b) => keepValue(b) - keepValue(a) || a.id.localeCompare(b.id))[0]
                payload.cardId = bestHand.id
            } else {
                const equipCard = source
                    ? Object.values(source.equip).filter((c): c is Card => !!c)
                        .sort((a, b) => equipCardValue(b) - equipCardValue(a))[0]
                    : undefined
                if (equipCard) payload.cardId = equipCard.id
            }
            break
        }
        case ResponseType.SKILL_AREA_PICK: {
            // 横征（界董卓）/ 忠允（卫瓘）/ 摧冰（闪诸葛诞）：从指定角色「区域」选一张。
            const areaIdx = Number((ctx.areaPickTargetIndex ?? ctx.dongzhuo_hengzheng_targetIndex) ?? -1)
            const owner = state.generals[areaIdx]
            if (!owner) break
            const poolAll: Card[] = [
                ...owner.hand,
                ...Object.values(owner.equip).filter((c): c is Card => !!c),
                // 忠允是「弃置其一张牌」：判定区的牌不属于该角色，不算候选
                ...(ctx.skillId === 'weiguan_zhongyun_pick' ? [] : owner.judgeZone),
            ]
            const zdCandidates = ctx.skillId === 'yanbaihu_zhidao' && Array.isArray(ctx.yanbaihu_zhidao_candidateIds)
                ? new Set(ctx.yanbaihu_zhidao_candidateIds as string[])
                : undefined
            const pool = zdCandidates ? poolAll.filter(c => zdCandidates.has(c.id)) : poolAll
            if (pool.length === 0) break
            const vsFoe = isEnemy(state, owner, playerId)
            if (ctx.skillId === 'zhugedan_shan_cuibing_pick' && !vsFoe) {
                payload.action = 'decline'
                break
            }
            const areaScore = (c: Card): number => {
                if (ctx.skillId !== 'weiguan_zhongyun_pick' && ctx.skillId !== 'zhugedan_shan_cuibing_pick') return keepValue(c)
                const judge = owner.judgeZone.some(j => j.id === c.id)
                const equipHere = Object.values(owner.equip).some(e => e?.id === c.id)
                if (judge) return 500
                if (equipHere) return 300 + keepValue(c)
                return keepValue(c)
            }
            const ranked = [...pool].sort((a, b) => vsFoe ? areaScore(b) - areaScore(a) : keepValue(a) - keepValue(b))
            payload.cardId = ranked[0].id
            break
        }
        case ResponseType.SKILL_SHANGYI_PICK: {
            const victim = state.generals[ctx.jiangqin_shangyi_targetIndex as number]
            // 尚义拿牌：攻略顺序——桃 > 防具/连弩 > 关键锦囊（无懈/无中/顺/拆等）> 拆其闪 > 普通牌。
            const shangyiPickScore = (c: Card): number => {
                if (c.name === BasicCardName.PEACH) return 130
                if (c.name === EquipmentCardName.CROSSBOW) return 118
                if (c.category === CardCategory.EQUIPMENT && c.equipSlot === EquipSlot.ARMOR) return 112
                if (c.category === CardCategory.TRICK) {
                    if (c.name === TrickCardName.NEGATE || c.name === TrickCardName.DRAW_TWO
                        || c.name === TrickCardName.STEAL || c.name === TrickCardName.DISMANTLE) return 104
                    if (c.name === TrickCardName.DUEL || c.name === TrickCardName.FIRE_ATTACK
                        || c.name === TrickCardName.BARBARIANS || c.name === TrickCardName.ARROWS
                        || c.name === TrickCardName.OVERINDULGENCE) return 96
                }
                if (c.name === BasicCardName.DODGE) return 85
                return keepValue(c)
            }
            const best = victim && victim.hand.length > 0
                ? [...victim.hand].sort((a, b) => shangyiPickScore(b) - shangyiPickScore(a))[0]
                : undefined
            if (best) payload.cardId = best.id
            break
        }
        case ResponseType.SKILL_QICE_PICK: {
            // 并驱（SP诸葛亮）声明锦囊：自己声明的牌由对方拿半数手牌使用。
            // 对方是队友 ⇒ 声明【无中生有】让队友白嫖摸二；对方是敌人 ⇒ 声明【铁索连环】（无目标，收益最低）。
            if (ctx.skillId === 'zhugeliang_sp_bingqu_declare') {
                const owner = state.generals[(ctx.zhugeliang_sp_bingqu_ownerIndex as number | undefined) ?? -1]
                const partner = state.generals[owner?.bingquTargetIndex ?? -1]
                const partnerIsEnemy = partner ? isEnemy(state, partner, playerId) : true
                payload.action = partnerIsEnemy ? 'iron_chain' : 'draw_two'
                break
            }
            // 妙弦②（阮瑀）：黑牌当普通锦囊。敌人有手牌/装备优先顺手牵羊，
            // 仅有判定区牌时过河拆桥；无可取目标才退回不需要点目标的【无中生有】。
            if (ctx.skillId === 'ruanyu_miaoxian') {
                const mxSelf = state.generals[targetIndex]
                const mxFoes = state.generals.filter(g => g.alive && g !== mxSelf && isEnemy(state, g, playerId))
                const mxStealable = mxFoes.some(g => g.hand.length > 0
                    || Object.values(g.equip ?? {}).some(Boolean))
                const mxHasCards = mxFoes.some(g => g.hand.length > 0
                    || Object.values(g.equip ?? {}).some(Boolean) || g.judgeZone.length > 0)
                if (mxStealable) payload.action = 'steal'
                else if (mxHasCards) payload.action = 'dismantle'
                else payload.action = 'draw_two'
                break
            }
            // 天妒阳（谋郭嘉）：按攻略优先级选即时收益锦囊：顺手牵羊 > 过河拆桥 > 无中生有 > 决斗
            if (ctx.skillId === 'guojia_mou_tiandu') {
                const self = state.generals[targetIndex]
                const foes = state.generals.filter(g => g.alive && g !== self && isEnemy(state, g, playerId))
                const hasCards = foes.some(g => g.hand.length > 0
                    || Object.values(g.equip ?? {}).some(Boolean) || g.judgeZone.length > 0)
                const hasStealable = foes.some(g => g.hand.length > 0
                    || Object.values(g.equip ?? {}).some(Boolean))
                if (hasStealable) payload.action = 'steal'
                else if (hasCards) payload.action = 'dismantle'
                else if ((self?.hand.length ?? 0) <= 2) payload.action = 'draw_two'
                else payload.action = 'duel'
                break
            }
            // 奇策：AI 发动时可按手牌与场面预选锦囊（见 local-ai-play）；面板/旧路径默认视为【决斗】
            payload.action = typeof ctx.xunyou_qice_trick === 'string' ? ctx.xunyou_qice_trick : 'duel'
            break
        }
        case ResponseType.SKILL_FANJIAN_SUIT:
            payload.suit = [CardSuit.HEART, CardSuit.DIAMOND, CardSuit.SPADE, CardSuit.CLUB][randomInt(4)]
            break
        case ResponseType.SKILL_YIJI_DISTRIBUTE: {
            const cards: string[] = ctx.guojia_yiji_cardIds ?? []
            const myFaction = state.players[playerId]?.faction
            const useNeedGift = experimentOn(myFaction, 'gift_need_model', true)
            const receiver = useNeedGift
                ? pickYijiReceiverByNeed(state, targetIndex, myFaction, cards)
                : pickYijiReceiver(state.generals, targetIndex, myFaction, { state })
            if (cards.length > 0 && receiver >= 0) {
                if (useNeedGift) noteExperiment('gift_need_model')
                // 谋郭嘉【遗计】：自己至少留一张防御牌（桃/闪/无懈），其余再分给队友
                let giveIds = cards
                const giver = state.generals[targetIndex]
                if (giver && knowsSkill(giver, 'guojia_mou_yiji') && cards.length > 1) {
                    const drawnCards = cards
                        .map(id => giver.hand.find(c => c.id === id))
                        .filter((c): c is Card => !!c)
                    const defend = drawnCards
                        .filter(c => isPeach(c) || c.name === BasicCardName.DODGE || c.name === TrickCardName.NEGATE)
                        .sort((a, b) => keepValue(b) - keepValue(a))[0]
                    if (defend) giveIds = cards.filter(id => id !== defend.id)
                }
                if (giveIds.length > 0) {
                    payload.targetIndex = receiver
                    payload.cardIds = giveIds
                }
            }
            break
        }
        case ResponseType.SKILL_YINGHUN_CHOOSE: {
            // 英魂：优先给队友模式A（摸X弃1，X=0 时模式B 摸1弃0）；
            // 没有队友可给时，仅 X≥3 才对敌人模式B（摸1弃3/弃4），X=2 的摸1弃2 收益不高
            const sunjian_yinghun_lostHp = (ctx.sunjian_yinghun_lostHp as number) ?? 0
            const plan = pickYinghunPlan(state, targetIndex, sunjian_yinghun_lostHp)
            payload.action = plan.action
            if (plan.targetIndex !== undefined) payload.targetIndex = plan.targetIndex
            break
        }
        case ResponseType.SKILL_YINGHUN_DISCARD: {
            const g = state.generals[targetIndex]
            const need = ctx.discardCount ?? 0
            const hand = g?.hand ?? []
            const cardIds = lowestValueCards(hand, Math.min(need, hand.length))
            payload.cardIds = cardIds
            let remain = need - cardIds.length
            const equipSlots: string[] = []
            for (const slot of EQUIP_SLOTS) {
                if (remain <= 0) break
                if (g?.equip[slot]) {
                    equipSlots.push(slot)
                    remain--
                }
            }
            if (equipSlots.length > 0) payload.equipSlots = equipSlots
            break
        }
        case ResponseType.SKILL_TIAOXIN_RESPONSE:
        case ResponseType.BORROW_SWORD_RESPONSE: {
            // 同协跟杀：目标是队友时不跟
            if (ctx.skillId === 'zhaoyan_tongxie_slash') {
                const txVictim = state.generals[(ctx.killTargetIndex as number) ?? -1]
                if (txVictim && !isEnemy(state, txVictim, playerId)) break
            }
            // 借刀杀人：被借刀杀人的人要砍「被砍者」，砍不到（距离不够）时只能放弃——
            // 硬交【杀】会被引擎判「距离太远」整条拒掉（seed 3496 的 2 次拒绝）。
            const bkVictimIndex = ctx.killTargetIndex as number | undefined
            if (ctx.skillId !== 'zhaoyan_tongxie_slash' && typeof bkVictimIndex === 'number') {
                const bkVictim = state.generals[bkVictimIndex]
                const bkSelf = state.generals[targetIndex]
                if (bkVictim && bkSelf && !getAttackRange(bkSelf, bkVictim, state.generals).inRange) break
                // 被要求砍的是队友：宁可放弃出杀、把武器交给借刀者，也不能被敌人借刀杀队友
                // （可能致死，或触发【断肠】等阵亡惩罚；武器再贵也不该拿队友换）。
                if (pending.type === ResponseType.BORROW_SWORD_RESPONSE
                    && bkVictim && !isEnemy(state, bkVictim, playerId)) break
                // 借刀杀人找的是队友（使用者是队友）：武器交给使用者更有价值时，队友应放弃出杀交出武器，
                // 而不是手里有杀就无条件砍敌方（题23：B 的诸葛连弩交给有三张杀的 A）。
                if (pending.type === ResponseType.BORROW_SWORD_RESPONSE
                    && typeof ctx.userIndex === 'number' && bkVictim && bkSelf) {
                    const bkUser = state.generals[ctx.userIndex]
                    if (bkUser && !isEnemy(state, bkUser, playerId)
                        && evaluateBorrowAlly(state, targetIndex, ctx.userIndex, bkVictimIndex).refuse) break
                }
            }
            // 挑衅类询问：canSlash 为 false 时（目标够不到挑衅者）手里有【杀】也不能交，
            // 引擎会判「你不在其攻击范围内」（seed 3516 连拒 2 次）。这种情况只能令对方弃牌。
            const tiaoxinCanSlash = ctx.jiangwei_tiaoxin_canSlash !== false
            const cardId = tiaoxinCanSlash ? pickSlash(state, targetIndex) : undefined
            if (cardId) payload.cardId = cardId
            else if (tiaoxinCanSlash
                && knowsSkill(state.generals[targetIndex], 'pengyang_xiaofan')
                && xiaofanResponseCandidates(state, state.generals[targetIndex]!, 'slash').length > 0
                && xiaofanResponseWorth(state, state.generals[targetIndex]!)) {
                payload.action = 'xiaofan'
            }
            break
        }
        case ResponseType.SKILL_LUANWU_RESPONSE: {
            const self = state.generals[targetIndex]
            const cardId = pickSlash(state, targetIndex)
            if (cardId && self) {
                const nearest = (ctx.jiaxu_luanwu_nearestIndices ?? [])
                    .filter((index) => state.generals[index]?.alive)
                const wushuang = knowsSkill(self, 'lvbu_wushuang') || knowsSkill(self, 'lvbu_mou_wushuang')
                // 出杀要花掉一张杀、还可能打到自己人；只有比直接失去 1 点体力更划算时才出，
                // 目标在最近角色里按「对己方最不亏」选（敌人优先，其次打得到闪的队友）。
                const choices = nearest.map((index) => {
                    const target = state.generals[index]
                    const friendly = !isEnemy(state, target, playerId)
                    const pDodge = guessHand(state, playerId, index).atLeastOne('dodge')
                    const hitChance = 1 - Math.pow(pDodge, wushuang ? 2 : 1)
                    const worth = target.hp <= 1 ? 1.5 : 1
                    const cost = 45 + (friendly ? 1 : -1) * hitChance * 110 * worth
                    return { index, cost }
                }).sort((a, b) => a.cost - b.cost || a.index - b.index)
                const best = choices[0]
                const loseHpCost = 110 * (self.hp <= 1 ? 1.5 : 1)
                if (best && best.cost <= loseHpCost) {
                    payload.cardId = cardId
                    if (nearest.length > 1) payload.targetIndex = best.index
                }
            } else if (knowsSkill(self, 'pengyang_xiaofan')
                && xiaofanResponseCandidates(state, self!, 'slash').length > 0
                && xiaofanResponseWorth(state, self!)) {
                payload.action = 'xiaofan'
            }
            break
        }
        case ResponseType.SKILL_LUANWU_EXTRA_SLASH: {
            // 乱武②（界贾诩）：只把额外【杀】导向敌人并优先残血/少牌；候选只剩队友时放弃，不误伤友方
            const lwCandidates = (ctx.candidateIndices ?? [])
                .map((index) => ({ index, g: state.generals[index] }))
                .filter(({ g }) => !!g?.alive && isEnemy(state, g, playerId))
                .sort((a, b) => a.g.hp - b.g.hp || a.g.hand.length - b.g.hand.length || a.index - b.index)
            if (lwCandidates.length > 0) payload.targetIndex = lwCandidates[0].index
            else payload.action = 'decline'
            break
        }
        case ResponseType.SKILL_LUANWU_PICK_TARGET:
        case ResponseType.SKILL_LIULI_REDIRECT: {
            // 优先把杀/伤害导向敌方核心；范围内只剩队友时优先卖血/仁王盾/藤甲队友，不丢给残血普通队友。
            const candidates: number[] = ctx.candidateIndices ?? []
            const allyBackfire = (g: (typeof state.generals)[number]) =>
                damageBackfire(g) + ((aiHasArmor(state, g, EquipmentCardName.NIOH_SHIELD)
                    || aiHasArmor(state, g, EquipmentCardName.VINE)) ? 3 : 0)
            const scored = candidates
                .map((index) => ({ index, g: state.generals[index] }))
                .filter(({ g }) => !!g?.alive)
                .filter(({ g }) => isEnemy(state, g, playerId) || g.hp > 1)
                .sort((a, b) => {
                    const enemyA = isEnemy(state, a.g, playerId) ? 0 : 1
                    const enemyB = isEnemy(state, b.g, playerId) ? 0 : 1
                    if (enemyA !== enemyB) return enemyA - enemyB
                    if (enemyA === 1) {
                        const backA = allyBackfire(a.g)
                        const backB = allyBackfire(b.g)
                        if (backA !== backB) return backB - backA
                    }
                    return a.g.hp - b.g.hp || a.g.hand.length - b.g.hand.length || a.index - b.index
                })
            if (scored.length > 0) payload.targetIndex = scored[0].index
            else payload.action = 'decline'
            break
        }
        case ResponseType.SKILL_TIANXIANG_CHOOSE: {
            // 天香：按目标收益选人（优先斩杀；避开卖血/高已损体力会摸牌的敌人；可转给卖血队友）
            const xqSelf = state.generals[targetIndex]
            const discardedId = ctx.xiaoqiao_tianxiang_discardedCardId as string | undefined
            const discardedCard = discardedId
                ? state.discard.find((c) => c.id === discardedId)
                : undefined
            const picked = xqSelf
                ? pickTianxiangTarget(state, targetIndex, {
                    attackerIndex: ctx.attackerIndex as number | undefined,
                    damageAmount: (ctx.damageAmount as number) || 1,
                    jie: knowsSkill(xqSelf, 'xiaoqiao_jie_tianxiang'),
                    discardedCard,
                })
                : null
            if (picked) {
                payload.targetIndex = picked.targetIndex
                break
            }
            const target = otherAliveIndex(state, targetIndex, playerId)
            if (target !== undefined) payload.targetIndex = target
            break
        }
        case ResponseType.SKILL_SHENSU_TARGET: {
            // 神速视为无距离限制的【杀】：按通用集火口径挑残血/少牌敌人；无敌人时兜底任意存活角色
            const candidates = state.generals
                .map((g, i) => ({ g, i }))
                .filter(({ g, i }) => g.alive && i !== targetIndex)
                .map(({ i }) => i)
            const target = pickSharedTarget(state, playerId, candidates, 'slash')
                ?? otherAliveIndex(state, targetIndex, playerId)
            if (target !== undefined) payload.targetIndex = target
            break
        }
        case ResponseType.SKILL_TIANXIANG_OPTION: {
            // 界天香后续：敌方选失去体力（不触发受伤技能、不摸牌），卖血队友选伤害（触发卖血并摸牌）
            const xqSelf = state.generals[targetIndex]
            const chosenIndex = ctx.chosenIndex as number
            const chosen = state.generals[chosenIndex]
            const discardedId = ctx.xiaoqiao_tianxiang_discardedCardId as string | undefined
            const discardedCard = discardedId
                ? state.discard.find((c) => c.id === discardedId)
                : undefined
            if (xqSelf && chosen) {
                payload.action = pickTianxiangOption(state, targetIndex, chosenIndex, {
                    attackerIndex: ctx.attackerIndex as number | undefined,
                    discardedCard,
                })
            } else {
                payload.action = chosen && isEnemy(state, chosen, playerId) ? 'lose' : 'damage'
            }
            break
        }
        case ResponseType.SKILL_KUANGGU_CHOICE: {
            // 狂骨（魏延）：通常摸牌找输出；只有濒死线（1 血）或摸牌会溢出手牌上限时才回血
            const self = state.generals[targetIndex]
            if (!self || self.hp >= self.maxHp) {
                payload.action = 'draw'
            } else {
                const overflow = self.hand.length + 1 > getHandLimit(self, state.generals)
                payload.action = self.hp <= 1 || overflow ? 'heal' : 'draw'
            }
            break
        }
        case ResponseType.SKILL_QIMOU_HP: {
            // 奇谋（魏延）：按集火目标距离定 X，输出牌多可多失血换过牌与杀次数；
            // 至少留 1 血（安全线），不会无牌自爆
            const maxLoss = Number(ctx.weiyan_qimou_maxHpLoss ?? 1)
            const self = state.generals[targetIndex]
            if (!self) {
                payload.amount = 1
                break
            }
            const safetyCap = Math.max(0, Math.min(maxLoss, self.hp - 1))
            if (safetyCap < 1) {
                payload.amount = 1
                break
            }
            const qmEnemies = state.generals.filter(g => g.alive && g !== self && isEnemy(state, g, self.playerId))
            const qmOutputs = self.hand.filter(c => isSlash(c)
                || c.name === TrickCardName.DUEL
                || c.name === TrickCardName.BARBARIANS
                || c.name === TrickCardName.ARROWS
                || c.name === TrickCardName.FIRE_ATTACK)
            let want = 1
            if (qmEnemies.length > 0) {
                // 集火目标：优先残血 / 手牌少的敌人
                const focusEnemy = [...qmEnemies].sort((a, b) => a.hp - b.hp || b.hand.length - a.hand.length)[0]
                const dist = getAttackRange(self, focusEnemy, state.generals).distance
                want = Math.max(want, dist - 1)
                if (qmOutputs.length >= 2) want += 1
            }
            payload.amount = Math.max(1, Math.min(safetyCap, want))
            break
        }
        case ResponseType.SKILL_QIANLONG_JUE: {
            // 决讨（SP曹髦）：只把 15 个以上的余量换掉——跌破门槛会当场失去那些技能
            const jtMax = Math.max(1, (ctx.caomao_sp_juetao_jueMax as number) ?? 1)
            payload.amount = Math.max(1, jtMax - 15)
            break
        }
        case ResponseType.SKILL_SHENSU_EQUIP: {
            const g = state.generals[targetIndex]
            if (!g) break
            // 手牌装备优先付掉；两类池内都按保留价值挑最便宜的一件，贵防具/武器留下
            const handEquip = g.hand
                .filter((c) => c.category === CardCategory.EQUIPMENT)
                .sort((a, b) => keepValue(a) - keepValue(b) || a.id.localeCompare(b.id))[0]
            if (handEquip) {
                payload.cardId = handEquip.id
                break
            }
            const equipped = EQUIP_SLOTS
                .map((slot) => ({ slot, card: g.equip[slot] }))
                .filter((x): x is { slot: EquipSlot; card: Card } => !!x.card)
                .sort((a, b) => equipCardValue(a.card) - equipCardValue(b.card)
                    || a.slot.localeCompare(String(b.slot)))
            const slotPick = equipped[0]
            if (slotPick) payload.action = slotPick.slot
            break
        }
        case ResponseType.TRICK_TARGET_CARD_PICK: {
            // 开济（族王昶）：由被指定角色弃置王昶一张手牌；己方帮忙挑「拿到就能用」的牌，敌方挑最贵的拆
            if (ctx.skillId === 'wangchang_zu_kaiji') {
                const owner = state.generals[(ctx.targetIndex as number | undefined) ?? -1]
                const picker = state.generals[targetIndex]
                if (owner && picker) {
                    if (owner.hand.length > 0) {
                        const ally = !isEnemy(state, owner, playerId)
                        let chosen: Card | undefined
                        if (ally) {
                            const usableScore = (c: Card): number => {
                                if (c.category === CardCategory.EQUIPMENT) return 92
                                if (isPeach(c)) return owner.hp < owner.maxHp ? 88 : 5
                                if (isSlash(c)) {
                                    const hit = state.generals.some(g => g.alive && g !== owner && isEnemy(state, g, playerId)
                                        && getAttackRange(owner, g, state.generals).inRange)
                                    return hit ? 84 : 20
                                }
                                if (c.name === BasicCardName.WINE) return owner.hand.some(x => isSlash(x)) ? 60 : 15
                                if (c.category === CardCategory.TRICK && c.name !== TrickCardName.NEGATE) return 74
                                return -keepValue(c)
                            }
                            chosen = [...owner.hand].sort((a, b) => usableScore(b) - usableScore(a))[0]
                        } else {
                            chosen = [...owner.hand].sort((a, b) => keepValue(b) - keepValue(a))[0]
                        }
                        if (chosen) {
                            payload.action = 'hand'
                            payload.cardId = chosen.id
                            break
                        }
                    }
                }
            }
            // 选备（杨艳）：从目标区域内挑价值最高的牌
            if (ctx.trickType === 'xuanbei') {
                const xbVictim = state.generals[(ctx.targetIndex as number | undefined) ?? -1]
                if (xbVictim) {
                    const slot = pickStealSlotForState(state, playerId, xbVictim)
                    if (slot) payload.action = slot
                    else if (xbVictim.hand.length > 0) payload.action = 'hand'
                    else if (xbVictim.judgeZone.length > 0) {
                        const xbJudge = pickDangerDelayed(xbVictim.judgeZone)
                        if (xbJudge) {
                            payload.action = 'judge'
                            payload.cardId = xbJudge.id
                        }
                    }
                }
                break
            }
            const victim = state.generals[ctx.targetIndex ?? -1]
            if (victim) {
                const isAllyVictim = !isEnemy(state, victim, playerId)
                // noJudge：「弃置/获得其一张牌」不能动判定区（判定区的牌不属于该角色）
                const delayed = ctx.noJudge === true ? [] : victim.judgeZone.filter(isDelayedTrickInJudgeZone)
                // 队友：先处理判定区的乐/兵粮（拆掉、顺走都是在帮他）
                if (isAllyVictim) {
                    if (delayed.length > 0) {
                        const allyJudge = pickDangerDelayed(delayed)
                        if (allyJudge) {
                            payload.action = 'judge'
                            payload.cardId = allyJudge.id
                            break
                        }
                    }
                    // 队友丢牌要付代价：枭姬/旋风触发与丢掉哪件装备无关，挑装备价值最低的一件拿走，
                    // 尽量保住队友的强装备；旧静态顺位固定先丢武器/防具。
                    if (lossBenefit(victim) > 0) {
                        let worst: EquipSlot | undefined
                        let worstValue = Infinity
                        for (const slot of stealableEquipSlots(victim)) {
                            const card = victim.equip[slot]
                            const value = card ? equipCardValue(card) : Infinity
                            if (value < worstValue) { worstValue = value; worst = slot }
                        }
                        if (worst) {
                            payload.action = worst
                            break
                        }
                    }
                    // 顺手牵羊拿队友关键群体锦囊：同阵营手牌可见，精确指定那张牌，
                    // 避免引擎随机拿成队友的桃/闪
                    if (ctx.trickType === 'steal' && victim.hand.length > 0) {
                        const transfer = pickAllyStealCard(state, playerId, targetIndex, ctx.targetIndex ?? -1)
                        if (transfer) {
                            payload.action = 'hand'
                            payload.cardId = transfer.card.id
                            break
                        }
                    }
                    // 兜底：必须给出一个合法选择，否则响应会被判无效
                    if (victim.hand.length > 0) {
                        payload.action = 'hand'
                        break
                    }
                    const allyFallbackSlot = stealableEquipSlots(victim)[0]
                    if (allyFallbackSlot) payload.action = allyFallbackSlot
                    break
                }
                // 敌方：判定区的乐/兵粮通常是己方放的，不应主动拆掉；无其他牌时才处理。
                // 装备位只取技能取消不了的那些：奇才②（界黄月英）会取消对手拆其防具，
                // 选它会被引擎判为无效，整张锦囊白费（自对弈 300 局命中 12 次）。
                // 牌位按价值挑最高的：八卦阵比 1 点攻击范围的武器更值得拆。
                const victimIndex = ctx.targetIndex ?? -1
                const focusIndex = analyzeStrategy(state, playerId).focusIndex
                const picker = state.generals[targetIndex]
                const pickerWansha = knowsSkill(picker, 'jiaxu_wansha')
                    || knowsSkill(picker, 'jiaxu_sp_wansha')
                const knownPeach = guessHand(state, playerId, victimIndex).known.some(isPeach)
                // 贾诩有完杀：集火目标濒死时队友的桃进不来，优先拆他自己的手牌；
                // 没有完杀时则优先拆掉持有明桃的队友，免得到了濒死被救回来。
                const handPriority = victim.hand.length > 0
                    && ((pickerWansha && victimIndex === focusIndex) || (!pickerWansha && knownPeach))
                const slots = stealableEquipSlots(victim)
                const slot = pickStealSlotForState(state, playerId, victim)
                const hasOtherCards = victim.hand.length > 0 || slots.length > 0
                const focusDefense = victimIndex === focusIndex
                const armorSlot = focusDefense ? slots.find((s) => s === EquipSlot.ARMOR) : undefined
                if (handPriority) {
                    payload.action = 'hand'
                } else if (armorSlot) {
                    // 己方集火目标的防具优先拆掉；防具受奇才保护时 slots 已过滤。
                    payload.action = armorSlot
                } else if (focusDefense && victim.hand.length > 0) {
                    // 集火目标的另一类防御牌是手牌；没有防具时不先拆武器/坐骑。
                    payload.action = 'hand'
                } else if (!hasOtherCards && delayed.length > 0) {
                    const foeJudge = pickDangerDelayed(delayed)
                    if (foeJudge) {
                        payload.action = 'judge'
                        payload.cardId = foeJudge.id
                    }
                } else if (slot) {
                    payload.action = slot
                } else if (victim.hand.length > 0) {
                    // 只能拿手牌（敌方手牌本就是随机，交给服务端处理）
                    payload.action = 'hand'
                } else if (delayed.length > 0) {
                    // 只有被技能保护的防具：退而处理判定区，避免给出非法选择
                    const foeJudge2 = pickDangerDelayed(delayed)
                    if (foeJudge2) {
                        payload.action = 'judge'
                        payload.cardId = foeJudge2.id
                    }
                }
            }
            break
        }
        case ResponseType.EQUIP_ICE_SWORD_PICK: {
            const victim = state.generals[ctx.iceTargetIndex ?? -1]
            if (victim) {
                // 先拆关键装备，再拆手牌；奇才②保护的防具不可选
                const slot = pickStealSlotForState(state, playerId, victim)
                if (slot) payload.action = slot
                else if (victim.hand.length > 0) payload.action = 'hand'
            }
            break
        }
        case ResponseType.FIRE_ATTACK_SHOW: {
            const hand = state.generals[targetIndex]?.hand ?? []
            if (ctx.stage === 'show') {
                // 被火攻：展示最没用的手牌
                const showCard = [...hand].sort((a, b) => keepValue(a) - keepValue(b))[0]
                if (showCard) payload.cardId = showCard.id
                break
            }
            // 自己发动火攻：弃同花色牌造成1点火焰伤害
            const victim = ctx.victimIndex !== undefined ? state.generals[ctx.victimIndex] : undefined
            const shownSuit = ctx.shownCard?.suit
            if (!victim?.alive) break
            // 黠慧（董白）：自己手里被打标的黑牌不能弃置，选了必然被结算层拒
            const holder = state.generals[targetIndex]
            const sameSuit = [...hand]
                .filter((c) => c.suit === shownSuit && !(holder && xiahuiLocksCard(holder, c)))
                .sort((a, b) => keepValue(a) - keepValue(b))[0]
            if (!sameSuit) break
            // 对自己火攻且已横置：弃同花色牌点燃自己，火焰伤害会经铁索传给横置敌人
            let selfChainWorth = false
            if (ctx.victimIndex === targetIndex && holder && victim.chained) {
                const fireDamage = effectiveDamage(victim, { state, amount: 1, nature: 'fire' })
                if (victim.hp > fireDamage) {
                    const splash = chainSplashValue(state, holder, targetIndex, fireDamage, 'fire')
                    const selfCost = damageSeverity(victim, { state, source: holder, amount: 1, nature: 'fire' })
                    selfChainWorth = splash > selfCost
                }
            }
            // 弃桃/闪去换1点伤害并不划算，除非能直接斩杀或自绑传导划算
            if (keepValue(sameSuit) <= 70 || victim.hp <= 1 || selfChainWorth) payload.cardId = sameSuit.id
            break
        }
        case ResponseType.EQUIP_DOUBLE_SWORDS_CHOICE: {
            // 雌雄双股剑：有手牌就弃一张最没用的，否则让攻击者摸牌
            // （黠慧锁住的牌弃不掉，只剩它时就改走摸牌）
            const holder = state.generals[targetIndex]
            const hand = (holder?.hand ?? []).filter((c) => !xiahuiLocksCard(holder, c))
            if (hand.length > 0) {
                payload.action = 'discard'
                payload.cardId = lowestValueCards(hand, 1)[0]
            } else {
                payload.action = 'draw'
            }
            break
        }
        case ResponseType.EQUIP_KYLIN_BOW_CHOICE: {
            // 麒麟弓：优先弃对方的 -1 马（影响其进攻），其次 +1 马；加强版可弃任意装备
            const victim = state.generals[ctx.targetIndex ?? -1]
            if (ctx.equip_kylin_bow_afterDamage) {
                // 加强版：弃一张最不值钱、且花色对得上的手牌，换对方一件同花色装备
                const self = state.generals[targetIndex]
                const slotOf: Array<[string, Card | undefined]> = [
                    ['weapon', victim?.equip.weapon],
                    ['armor', victim?.equip.armor],
                    ['minus_horse', victim?.equip.minus_horse],
                    ['plus_horse', victim?.equip.plus_horse],
                    ['treasure', victim?.equip.treasure],
                ]
                const allowed = ctx.equipSlots as string[] | undefined
                const hand = [...(self?.hand ?? [])]
                    .filter((c) => !xiahuiLocksCard(self, c))
                    .sort((a, b) => keepValue(a) - keepValue(b))
                for (const handCard of hand) {
                    // 拆一件装备不值得交桃/闪
                    if (keepValue(handCard) > 90) break
                    const hit = slotOf.find(([slot, c]) => !!c && c.suit === handCard.suit
                        && (!allowed || allowed.includes(slot)))
                    if (!hit) continue
                    payload.cardId = handCard.id
                    payload.action = hit[0]
                    break
                }
                if (!payload.cardId) payload.action = 'decline'
                break
            }
            if (ctx.anyEquip) {
                const slot = victim ? pickStealSlotForState(state, playerId, victim) : undefined
                if (slot) payload.action = slot
                else if (victim?.equip.weapon) payload.action = 'weapon'
                else if (victim?.equip.armor) payload.action = 'armor'
                else if (victim?.equip.minus_horse) payload.action = 'minus_horse'
                else if (victim?.equip.plus_horse) payload.action = 'plus_horse'
                break
            }
            if (victim?.equip.minus_horse) payload.action = 'minus'
            else if (victim?.equip.plus_horse) payload.action = 'plus'
            break
        }
        case ResponseType.HARVEST_PICK: {
            // 五谷丰登：按自身需求取牌，并照顾下家队友/敌人的需求
            const best = pickHarvestCard(state, targetIndex)
            if (best) payload.cardId = best.id
            break
        }
        case ResponseType.SKILL_LEIJI_TARGET: {
            // 雷击（张角）：优先敌方主帅/低血；无合适敌方且自己已受伤时可选自己
            const zhangjiao = state.generals[targetIndex]
            const candidates: number[] = Array.isArray(ctx.candidateIndices) ? ctx.candidateIndices : []
            const enemy = rankEnemies(state, playerId)
                .find(({ index }) => candidates.length === 0 || candidates.includes(index))
            if (enemy) {
                payload.targetIndex = enemy.index
                break
            }
            if (zhangjiao?.alive && zhangjiao.hp < zhangjiao.maxHp) {
                payload.targetIndex = targetIndex
                break
            }
            payload.action = 'decline'
            break
        }
        case ResponseType.JUDGE_INTERVENE: {
            // 鬼才 / 缓释 / 鬼道：只在改判对己方有利时出手
            const judging = state.generals[ctx.judgingGeneralIndex ?? -1]
            const asker = state.generals[targetIndex]
            if (!judging || !asker) break
            const huanshiOwner = typeof ctx.zhugejin_huanshi_ownerIndex === 'number'
                ? state.generals[ctx.zhugejin_huanshi_ownerIndex] : undefined
            const isHuanshi = !!huanshiOwner?.alive
            // 缓释两段式第二步：此刻发问对象是判定者，阵营仍按缓释所有者的阵营判断
            const sideGeneral = isHuanshi ? huanshiOwner! : asker
            const judgeType = ctx.judgeType as string | undefined
            const leijiTarget = judgeType === 'leiji'
                ? state.generals[(typeof ctx.zhangjiao_leiji_targetIndex === 'number' ? ctx.zhangjiao_leiji_targetIndex : ctx.judgingGeneralIndex) ?? -1]
                : undefined
            // 延时锦囊可能有多张，优先用结算上下文里正在判的那张
            const delayedName = (ctx.delayedTrickName as string | undefined)
                ?? judging.judgeZone.find(isDelayedTrickInJudgeZone)?.name
            /** 判到这个花色（点数）是否就对己方有利 */
            const wantSuit = (suit: CardSuit, value?: number): boolean => {
                if (!judgeType) {
                    // 延时锦囊判定：乐不思蜀判♥解除、兵粮寸断判♣解除、闪电只有♠2~9 中雷
                    if (delayedName === TrickCardName.SUPPLY_SHORTAGE) return suit === CardSuit.CLUB
                    if (delayedName === TrickCardName.LIGHTNING) {
                        return !(suit === CardSuit.SPADE && (value ?? 0) >= 2 && (value ?? 0) <= 9)
                    }
                    return suit === CardSuit.HEART
                }
                switch (judgeType) {
                    case 'ganglie':
                        return suit !== CardSuit.HEART
                    case 'tieqi':
                    case 'eight_trigrams':
                        return suit === CardSuit.HEART || suit === CardSuit.DIAMOND
                    case 'luoshen':
                        return suit === CardSuit.SPADE || suit === CardSuit.CLUB
                    case 'leiji': {
                        // 黑色：张角对判定目标造成1点雷电伤害（并回复1点体力）
                        if (!leijiTarget) return false
                        const isBlackSuit = suit === CardSuit.SPADE || suit === CardSuit.CLUB
                        return isEnemy(state, leijiTarget, playerId) ? isBlackSuit : !isBlackSuit
                    }
                    case 'thunder': {
                        // 雷鸣：判定者是敌人时希望命中，是队友时希望避开
                        const hit = suit === CardSuit.SPADE && (value ?? 0) >= 2 && (value ?? 0) <= 9
                        return isEnemy(state, judging, playerId) ? hit : !hit
                    }
                    default:
                        return false
                }
            }

            traceMeta.judgeType = judgeType ?? null
            traceMeta.delayed = delayedName ?? null
            traceMeta.critical = !judgeType && (!!delayedName || judging.hp <= 1)
            // 延时锦囊：wantSuit 表示判定者「天过/解除」（对判定者有利）。
            // 判的是敌人时，我方希望的是反过来的结果：乐/兵粮生效、闪电命中敌人。
            const enemyDelayedJudge = !judgeType && !!delayedName && judging.faction !== sideGeneral.faction
            /** 这个判定结果对我方（sideGeneral 一方）是否已经有利 */
            const favorableForUs = (suit: CardSuit, value?: number): boolean =>
                enemyDelayedJudge ? !wantSuit(suit, value) : wantSuit(suit, value)
            const currentJudge = ctx.judgeCard as Card | undefined
            if (currentJudge && favorableForUs(currentJudge.suit, currentJudge.value)) {
                traceCandidates.push({ key: `${pending.type}:decline`, score: 85, note: '判定已有利' })
                break
            }

            const isJingGuicai = knowsSkill(asker, 'simayi_jing_guicai')
            // 极略·鬼才（神司马懿）：改判要移去 1 枚“忍”，没“忍”就付不起
            const isShenGuicai = knowsSkill(asker, 'simayi_shen_guicai') && (asker.renjieMarks ?? 0) > 0
            const isGuicai = knowsSkill(asker, 'simayi_guicai') || isJingGuicai || isShenGuicai
            const isGuidao = knowsSkill(asker, 'zhangjiao_guidao') || knowsSkill(asker, 'zhangjiao_jie_guidao')
            const isShenpin = knowsSkill(asker, 'weiguan_shenpin')
            // 神品：手牌中与当前判定牌异色、且结果对己方有利的牌；敌方八卦判定按反向（让八卦失败）算收益
            const enemyEightTrigrams = judgeType === 'eight_trigrams' && judging.faction !== sideGeneral.faction
            const shenpinFavorable = (suit: CardSuit, value?: number): boolean =>
                (enemyDelayedJudge || enemyEightTrigrams) ? !wantSuit(suit, value) : wantSuit(suit, value)
            const shenpinCanBypassEnemy = isShenpin && (enemyDelayedJudge || enemyEightTrigrams)
            // 缓释例外（用户口径）：敌人的延时锦囊天过，而诸葛瑾手牌和装备区没有任何牌能让它通过时，
            // 发动缓释强迫敌人改判（换上的牌必然让乐/兵粮生效）是纯收益。
            const huanshiForceEnemy = isHuanshi && !isGuicai && enemyDelayedJudge && !!currentJudge
                && !!huanshiOwner && wantSuit(currentJudge.suit, currentJudge.value)
                && (() => {
                    const pickable = [...huanshiOwner.hand, ...Object.values(huanshiOwner.equip)
                        .filter((c): c is Card => !!c)]
                    return pickable.length > 0 && !pickable.some((c) => wantSuit(c.suit, c.value))
                })()
            // AI 策略：鬼才 / 缓释不为敌方改判（上述强迫改判的例外除外）；鬼道可改任意角色的判定。
            // 按“发问者”所在阵营判断，而不是 AI 自己的阵营——本地对战时两者可能不同。
            if (!isGuidao && !shenpinCanBypassEnemy && judging.faction !== sideGeneral.faction && !huanshiForceEnemy) {
                traceCandidates.push({ key: `${pending.type}:decline`, score: 80, note: '不改敌方判定' })
                break
            }
            // 明哲：回合外失去红牌会补摸一张，红牌改判的实际代价更低
            const ownerHasMingzhe = isHuanshi && !!huanshiOwner
                && (knowsSkill(huanshiOwner, 'zhugejin_jie_mingzhe') || knowsSkill(huanshiOwner, 'zhugejin_mingzhe'))
            const cardCost = (card: Card): number =>
                keepValue(card) - (ownerHasMingzhe && state.activeGeneralIndex !== ctx.zhugejin_huanshi_ownerIndex
                    && isRedCard(card) && !isPeach(card) ? 10 : 0)

            // 延时锦囊、或判定角色濒死时，值得付出的牌更贵一档（但仍不动【桃】）
            const critical = !judgeType && (!!delayedName || judging.hp <= 1)
            const maxKeep = critical ? 90 : 80
            // 缓释第一步：只决定是否发动，牌由判定者挑（挑牌在 pick 阶段）
            if (isHuanshi && ctx.zhugejin_huanshi_stage === 'ask' && huanshiOwner) {
                const pickable = [...huanshiOwner.hand, ...Object.values(huanshiOwner.equip)
                    .filter((c): c is Card => !!c)]
                const usable = pickable.some((c) => favorableForUs(c.suit, c.value) && cardCost(c) <= maxKeep)
                if (usable) {
                    traceCandidates.push({ key: `${pending.type}:activate`, score: critical ? 90 : 66 })
                    traceCandidates.push({ key: `${pending.type}:decline`, score: critical ? 25 : 40 })
                    payload.action = 'activate'
                } else {
                    traceCandidates.push({ key: `${pending.type}:decline`, score: 60, note: '无合适改判牌' })
                }
                break
            }
            if (isHuanshi || isGuicai) {
                const equipCards = (g: typeof asker) => Object.values(g.equip)
                    .filter((c): c is Card => !!c)
                const pool: Card[] = isHuanshi
                    ? [...huanshiOwner!.hand, ...equipCards(huanshiOwner!)]
                    : isJingGuicai
                        ? [...asker.hand, ...equipCards(asker)]
                        : [...asker.hand]
                const substitute = pool
                    .filter((c) => favorableForUs(c.suit, c.value) && cardCost(c) <= maxKeep)
                    .sort((a, b) => cardCost(a) - cardCost(b))[0]
                if (substitute) {
                    traceCandidates.push({ key: `${pending.type}:card`, score: critical ? 90 : 66, note: substitute.name })
                    traceCandidates.push({ key: `${pending.type}:decline`, score: critical ? 25 : 40 })
                    payload.cardId = substitute.id
                } else {
                    traceCandidates.push({ key: `${pending.type}:decline`, score: 60, note: '无合适改判牌' })
                }
                break
            }
            if (isGuidao) {
                // 鬼道：只能打出黑色牌（手牌或装备区）
                const substitute = [...asker.hand, ...equippedCards(asker)]
                    .filter((c) => isBlackCard(c) && keepValue(c) <= maxKeep && wantSuit(c.suit, c.value))
                    .sort((a, b) => keepValue(a) - keepValue(b))[0]
                if (substitute) {
                    traceCandidates.push({ key: `${pending.type}:card`, score: critical ? 90 : 66, note: substitute.name })
                    traceCandidates.push({ key: `${pending.type}:decline`, score: critical ? 25 : 40 })
                    payload.cardId = substitute.id
                } else {
                    traceCandidates.push({ key: `${pending.type}:decline`, score: 60, note: '无合适改判牌' })
                }
                break
            }
            if (isShenpin) {
                // 神品：只能打出手牌，且须与当前判定牌颜色不同（判定牌未知或无色时不限颜色）
                const judgeColorKnown = !!currentJudge && currentJudge.suit !== CardSuit.NONE
                const oppositeColor = (c: Card): boolean => !judgeColorKnown || c.suit === CardSuit.NONE
                    || isRedCard(c) !== isRedCard(currentJudge!)
                const substitute = [...asker.hand]
                    .filter((c) => oppositeColor(c) && shenpinFavorable(c.suit, c.value) && cardCost(c) <= maxKeep)
                    .sort((a, b) => cardCost(a) - cardCost(b))[0]
                if (substitute) {
                    traceCandidates.push({ key: `${pending.type}:card`, score: critical ? 90 : 66, note: substitute.name })
                    traceCandidates.push({ key: `${pending.type}:decline`, score: critical ? 25 : 40 })
                    payload.cardId = substitute.id
                } else {
                    traceCandidates.push({ key: `${pending.type}:decline`, score: 60, note: '无合适改判牌' })
                }
            }
            break
        }
        default:
            break
    }
    return traceChosenKey
}
