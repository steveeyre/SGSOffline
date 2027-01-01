/**
 * 出牌阶段扩展武将主动技能候选：奇策与族系列 / 乱斗扩展技能的统一报价。
 */
import { BasicCardName, Card, CardCategory, CardSuit, EquipmentCardName, TrickCardName, TrickType } from 'sgsoffline-shared'
import type { GameState, GeneralInstance } from 'sgsoffline-shared'
import { getAttackRange, getHandLimit } from './game-state'
import { isDodgeCard, isPeachCard, isSlashCard } from './card-utils'
import { currentPhaseKey, currentRound, getCentralCards, hasCardInHandOrEquip } from './game-actions/base'
import { BASE_SCORE, type PlanKind } from './ai-policy'
import { evaluateAoe, predictDuel } from './ai-forecast'
import { keepValue } from './ai-keep-context'
import { distanceTo } from './ai-sim'
import { borrowSwordPairOk, zhichiImmuneNow } from './legal-actions'
import { generalHasSkillMaybe as knowsSkill } from './skill-state'
import { blockedByKongcheng, blockedByWeimu, cardRiches, enemyTargetScore } from './ai-respond-helpers'
import type { GeneralView } from './ai-respond-helpers'
import { pickDanshouChoice, pickFushenTarget, pickFuxunPlan, pickJiefanTarget, planLieshi } from './general-playbook'
import { isEnemy, isDelayedTrickInJudgeZone, equippedCards, junkCardIds, skillAction } from './local-ai'

type ExtendedSkillContext = {
    state: GameState
    playerId: string
    active: any
    allies: any[]
    enemies: any[]
    otherAllies: number[]
    hand: Card[]
    plans: any[]
    strategy: any
    self: number
    allyDeficit: number
    allyHealed: number
    enemyDeficit: number
    enemyHealed: number
    enemyLeavesKillLine: boolean
    focusBias: (index: number) => number
    giftReceiver: (card: Card | undefined) => any
    knownRich: (index: number) => number
    limitedUsed: (skillId: string) => boolean
    onceUsed: (skillId: string) => boolean
    offer: (...args: any[]) => any
    useSkill: (...args: any[]) => any
    useNeedGift: boolean
}

export function offerExtendedSkillCandidates(ctx: ExtendedSkillContext): void {
    const {
        state, playerId, active, allies, allyDeficit, allyHealed, enemies, enemyDeficit, enemyHealed, enemyLeavesKillLine, focusBias, giftReceiver, hand, knownRich, limitedUsed, offer, onceUsed, otherAllies, plans, self, strategy, useNeedGift, useSkill,
    } = ctx
    // 奇策（荀攸 / 族荀攸 / 共谋获得的势桓阶）：把全部手牌当一张普通锦囊。
    // 不能固定成某一种，也不能只评估【决斗】且要求“手牌≥2、杀数足够”——
    // 手里只剩一张【杀】时那种门槛永远不会发动。这里按多方信息逐个报价：
    // 顺（最直观的牌差）/拆（够不到顺时）/决斗（打伤害、集火）/南蛮万箭（群伤）/
    // 桃园五谷（巩固优势）/无中生有（赌未知牌，通常不是最优）/借刀杀人（打伤害或卸敌人距离）。
    const qiceSkillId = (knowsSkill(active, 'xunyou_qice')
        && !onceUsed('xunyou_qice') ? 'xunyou_qice'
        : knowsSkill(active, 'xunyou_zu_qice') && !onceUsed('xunyou_zu_qice') ? 'xunyou_zu_qice' : undefined)
    if (qiceSkillId && hand.length > 0 && enemies.length > 0) {
        const qiceVirtualCard = (name: TrickCardName): Card => ({
            id: `qice_probe_${name}`,
            name,
            suit: CardSuit.SPADE,
            value: 1,
            category: CardCategory.TRICK,
            trickType: TrickType.INSTANT,
            virtual: true,
        }) as Card
        const qiceBlackProbe = qiceVirtualCard(TrickCardName.DUEL)
        const qiceFoeOk = (g: GeneralView) => g.alive && !blockedByWeimu(g, qiceBlackProbe)
            && !zhichiImmuneNow(state, state.generals.indexOf(g))
        const qiceHoldsKey = hand.some((c) => isPeachCard(c) || isDodgeCard(c)
            || c.name === TrickCardName.NEGATE)
        const qiceDisposable = !qiceHoldsKey
            && (hand.length <= 2 || junkCardIds(hand, hand.length, active).length === hand.length)
        // 族荀攸【奇策】+【蹈节】：本回合蹈节未发动时，奇策全部手牌后蹈节可把实体牌全部收回，
        // 只付 1 体力/一个锁定技的代价；因此非伤害普通锦囊在“手牌不是废牌”时也可发动。
        const qiceDaojieReady = qiceSkillId === 'xunyou_zu_qice'
            && knowsSkill(active, 'xunyou_zu_daojie')
            && active.daojieTurn !== state.turnSerial
        const qiceCanReturnByDaojie = (trick: TrickCardName) => qiceDaojieReady
            && !([TrickCardName.DUEL, TrickCardName.BARBARIANS, TrickCardName.ARROWS, TrickCardName.FIRE_ATTACK] as string[])
                .includes(String(trick))
        const qiceExtra = (trick: string) => ({ qiceTrick: trick })
        const qiceOffer = (trick: TrickCardName, score: number, plans: PlanKind[], targets: number[] = []) => {
            const viaDaojie = !qiceDisposable && qiceCanReturnByDaojie(trick)
            if (!qiceDisposable && !viaDaojie) return
            const adjusted = viaDaojie ? score - 10 + (qiceHoldsKey ? 12 : 0) : score
            offer(`skill:qice:${trick}`, adjusted, plans,
                () => useSkill(qiceSkillId, targets, [], qiceExtra(trick)),
                skillAction(qiceSkillId, targets, [], qiceExtra(trick)))
        }
        const qiceTargets = enemies.filter(({ g }) => qiceFoeOk(g))
        const qiceTargetValue = (index: number, g: GeneralView) =>
            Math.min(12, Math.floor((cardRiches(g) + knownRich(index)) / 18))
        if (qiceDisposable || qiceDaojieReady) {
            // ── 顺手牵羊：距离 1 内、有牌可拿的敌人，优先牌多/集火对象；最直观的牌差 ──
            const qiceSteal = qiceTargets
                .filter(({ g }) => (knowsSkill(active, 'huangyueying_qicai')
                    || active.infiniteRangePhase === true
                    || distanceTo(state, active, g) <= 1)
                    && (g.hand.length > 0 || equippedCards(g).length > 0))
                .sort((a, b) => qiceTargetValue(b.index, b.g) - qiceTargetValue(a.index, a.g)
                    || (a.index === strategy.focusIndex ? -1 : 0) - (b.index === strategy.focusIndex ? -1 : 0)
                    || a.index - b.index)[0]
            if (qiceSteal) {
                // 顺到的牌直接归己方且敌方少一张，收益比单纯的拆更直观；有顺可用时略压过拆
                qiceOffer(TrickCardName.STEAL,
                    BASE_SCORE.steal + 8 + qiceTargetValue(qiceSteal.index, qiceSteal.g)
                    + (qiceSteal.index === strategy.focusIndex ? 6 : 0), ['control'], [qiceSteal.index])
            }
            // ── 过河拆桥：没有距离限制，拆牌/装备最多的敌人；顺够得到时顺的分更高 ──
            const qiceDismantle = qiceTargets
                .filter(({ g }) => g.hand.length > 0 || equippedCards(g).length > 0)
                .sort((a, b) => qiceTargetValue(b.index, b.g) - qiceTargetValue(a.index, a.g)
                    || (a.index === strategy.focusIndex ? -1 : 0) - (b.index === strategy.focusIndex ? -1 : 0)
                    || a.index - b.index)[0]
            if (qiceDismantle) {
                qiceOffer(TrickCardName.DISMANTLE,
                    BASE_SCORE.dismantle + qiceTargetValue(qiceDismantle.index, qiceDismantle.g)
                    + (qiceDismantle.index === strategy.focusIndex ? 5 : 0), ['control'], [qiceDismantle.index])
            }
            // 拆队友判定区的乐/兵粮：顺不到敌人时仍可帮队友解控
            if (!qiceDismantle) {
                const qiceAllyTrouble = otherAllies
                    .map((index) => ({ index, g: state.generals[index] }))
                    .find(({ g }) => !!g?.alive && g.judgeZone.some(isDelayedTrickInJudgeZone))
                if (qiceAllyTrouble?.g) {
                    qiceOffer(TrickCardName.DISMANTLE, BASE_SCORE.dismantle - 2, ['control'], [qiceAllyTrouble.index])
                }
            }
            // ── 铁索连环：横置未横置的敌人，配合属性伤害/火攻/电杀；奇策+蹈节时也是低代价过牌 ──
            const qiceChain = qiceTargets
                .filter(({ g }) => !g.chained)
                .sort((a, b) => qiceTargetValue(b.index, b.g) - qiceTargetValue(a.index, a.g) || a.index - b.index)[0]
            if (qiceChain) {
                qiceOffer(TrickCardName.IRON_CHAIN, 46 + qiceTargetValue(qiceChain.index, qiceChain.g),
                    ['control'], [qiceChain.index])
            }
            // ── 决斗：奇策把全部手牌弃掉后自己手里没有【杀】，只有目标也出不了【杀】才打得中；
            //    因此按目标手牌里【杀】的分布估算命中率，而不是数自己转化前的杀 ──
            const qiceDuel = qiceTargets
                .filter(({ g }) => !blockedByKongcheng(g))
                .map((entry) => ({ ...entry, hit: predictDuel(state, playerId, 0, entry.g).expectedDamage }))
                .filter(({ hit }) => hit > 0.25)
                .sort((a, b) => (b.hit * (b.g.hp <= 1 ? 1.5 : 1) + (b.index === strategy.focusIndex ? 0.2 : 0))
                    - (a.hit * (a.g.hp <= 1 ? 1.5 : 1) + (a.index === strategy.focusIndex ? 0.2 : 0)))[0]
            if (qiceDuel) {
                qiceOffer(TrickCardName.DUEL,
                    BASE_SCORE.duel + qiceDuel.hit * 25
                    + (qiceDuel.g.hp <= 1 ? 15 : 0)
                    + (qiceDuel.index === strategy.focusIndex ? 8 : 0),
                    ['burst'], [qiceDuel.index])
            }
            // ── 南蛮入侵 / 万箭齐发：逐目标估算响应、免疫、卖血收益与己方误伤 ──
            for (const [trick, kind] of [
                [TrickCardName.BARBARIANS, 'barbarians'],
                [TrickCardName.ARROWS, 'arrows'],
            ] as Array<[TrickCardName, 'barbarians' | 'arrows']>) {
                const ev = evaluateAoe(state, playerId, kind, qiceVirtualCard(trick), self)
                if (ev.allImmune || ev.ownCommanderLethal >= 0.5) continue
                if (ev.net < 0.25 && ev.enemyCommanderLethal < 0.5) continue
                const evScore = Math.max(-20, Math.min(150, ev.score * 0.35))
                qiceOffer(trick, BASE_SCORE[kind] + evScore, ['burst'])
            }
            // ── 桃园结义：己方回复人数多于敌方且不把敌人救出斩杀线 ──
            if (allyHealed > enemyHealed && !enemyLeavesKillLine) {
                qiceOffer(TrickCardName.PEACH_GARDEN,
                    BASE_SCORE.peach_garden + (allyHealed - enemyHealed) * 15
                    + (allyDeficit > enemyDeficit ? 6 : 0) + (allyHealed >= 3 ? 8 : 0), ['value'])
            }
            // ── 五谷丰登：己方拿牌人数占优、扣除自身手牌成本后仍有牌差才用（巩固优势） ──
            const qiceAllyPicks = allies.filter(({ index }) => !zhichiImmuneNow(state, index)).length
            const qiceEnemyPicks = enemies.filter(({ index }) => !zhichiImmuneNow(state, index)).length
            if (qiceAllyPicks - 1 >= qiceEnemyPicks && qiceAllyPicks > qiceEnemyPicks) {
                const edge = qiceAllyPicks - 1 - qiceEnemyPicks
                qiceOffer(TrickCardName.HARVEST,
                    BASE_SCORE.harvest + edge * 8 + (allyDeficit > enemyDeficit ? 4 : 0), ['value'])
            }
            // ── 借刀杀人：敌人持武器、其攻击范围内有另一名敌人 → 逼其出杀（伤害/耗闪）或交出武器 ──
            const qiceBorrowCard = qiceVirtualCard(TrickCardName.BORROW_SWORD)
            let bestBorrow: { holder: number; victim: number; score: number } | undefined
            for (const holder of qiceTargets) {
                if (!holder.g.equip.weapon) continue
                for (const victim of qiceTargets) {
                    if (victim.index === holder.index) continue
                    if (!borrowSwordPairOk(state, active, qiceBorrowCard, holder.index, victim.index)) continue
                    const weaponBonus = holder.g.equip.weapon.name === EquipmentCardName.CROSSBOW ? 20 : 12
                    const s = BASE_SCORE.borrow_sword + weaponBonus
                        + (victim.g.hp <= 1 ? 20 : 0)
                        + (victim.index === strategy.focusIndex ? 8 : 0)
                        + qiceTargetValue(victim.index, victim.g)
                    if (!bestBorrow || s > bestBorrow.score) {
                        bestBorrow = { holder: holder.index, victim: victim.index, score: s }
                    }
                }
            }
            if (bestBorrow) {
                qiceOffer(TrickCardName.BORROW_SWORD, bestBorrow.score, ['control'],
                    [bestBorrow.holder, bestBorrow.victim])
            }
            // ── 无中生有：1 张手牌换 2 张（净 +1），2 张手牌换 2 张（净 0）；赌未知牌，作为兜底 ──
            qiceOffer(TrickCardName.DRAW_TWO, hand.length === 1 ? 48 : 32, ['value'])
        }
    }

    // 承启（族钟繇）：至少两张手牌当一张牌名字数不大于 X 的基本牌或普通锦囊
    if (knowsSkill(active, 'zhongyao_zu_chengqi') && hand.length >= 3) {
        const cqCost = junkCardIds(hand, 2)
        if (cqCost.length >= 2) {
            offer('skill:chengqi', 42, ['value'],
                () => useSkill('zhongyao_zu_chengqi', [], cqCost))
        }
    }
    // 抚循（族王浑）：先凑「双方手牌相同且仅因此法变化」的转化路线；否则拿敌人牌/给队友牌
    if (knowsSkill(active, 'wanghun_zu_fuxun') && !onceUsed('wanghun_zu_fuxun')) {
        const fuxunPlan = pickFuxunPlan(state, self)
        if (fuxunPlan) {
            offer('skill:fuxun', fuxunPlan.convert ? 74 : 42, fuxunPlan.convert ? ['burst', 'value'] : ['control'],
                () => useSkill('wanghun_zu_fuxun', [fuxunPlan.targetIndex]), skillAction('wanghun_zu_fuxun', [fuxunPlan.targetIndex]))
        }
    }
    // 求心（族王沦）：手里【杀】与普通锦囊都有且能杀到目标才声明——敌方目标会专挑你缺的牌类让你空过
    if (knowsSkill(active, 'wanglun_zu_qiuxin') && !onceUsed('wanglun_zu_qiuxin') && enemies.length > 0) {
        const qiuxinTarget = enemies
            .filter(({ g }) => g.alive)
            .sort((a, b) => enemyTargetScore(state, b.g) - enemyTargetScore(state, a.g))[0]
        const hasInstantTrick = hand.some(c => c.category === CardCategory.TRICK
            && (c as any).trickType === TrickType.INSTANT && c.name !== TrickCardName.NEGATE)
        if (qiuxinTarget && hasInstantTrick && hand.some(isSlashCard)
            && getAttackRange(active, qiuxinTarget.g, state.generals).inRange) {
            offer('skill:qiuxin', 96, ['control'],
                () => useSkill('wanglun_zu_qiuxin', [qiuxinTarget.index]), skillAction('wanglun_zu_qiuxin', [qiuxinTarget.index]))
        }
    }
    // 离论（族王广）：手牌或装备区有本回合未重铸过的同名两张即可发动
    if (knowsSkill(active, 'wangguang_zu_lilun') && active.lilunPhaseKey !== currentPhaseKey(state)
        && hand.length + equippedCards(active).length >= 2) {
        const lilunUsed = active.lilunTurn === state.turnSerial
            ? new Set(active.lilunNames ?? [])
            : new Set<string>()
        const nameCounts = new Map<string, number>()
        for (const card of [...hand, ...equippedCards(active)]) {
            const key = String(card.name)
            nameCounts.set(key, (nameCounts.get(key) ?? 0) + 1)
        }
        const hasPair = [...nameCounts.entries()].some(([name, count]) => count >= 2 && !lilunUsed.has(name))
        if (hasPair) offer('skill:lilun', 40, ['value'], () => useSkill('wangguang_zu_lilun', []), skillAction('wangguang_zu_lilun', []))
    }
    // 开济（族王昶）：手里有当前能用的牌（含装备/桃/酒/杀/锦囊）再发动，重铸自己或队友稳定挑可用牌
    if (knowsSkill(active, 'wangchang_zu_kaiji') && !onceUsed('wangchang_zu_kaiji')) {
        const kjRound = currentRound(state)
        const kjUsed = active.kaijiTargetsRound ?? {}
        const hasTarget = state.generals.some((g, i) => g.alive && kjUsed[String(i)] !== kjRound)
        const hasUsable = hand.some(c => {
            if (c.category === CardCategory.EQUIPMENT) return true
            if (c.name === BasicCardName.PEACH) return active.hp < active.maxHp
            if (c.name === BasicCardName.WINE) return hand.some(isSlashCard)
            if (isSlashCard(c)) return enemies.some(({ g }) => g.alive && getAttackRange(active, g, state.generals).inRange)
            if (c.category === CardCategory.TRICK) return c.trickType === TrickType.INSTANT && c.name !== TrickCardName.NEGATE
            return false
        })
        if (hasTarget && hasUsable) {
            offer('skill:kaiji', 55, ['value'], () => useSkill('wangchang_zu_kaiji', []), skillAction('wangchang_zu_kaiji', []))
        }
    }
    // 剩墨（族王明山）：每轮一次，出牌阶段空闲时从本回合弃牌堆取牌并尝试印未用过的基本牌
    if (knowsSkill(active, 'wangmingshan_zu_shengmo')
        && active.shengmoRound !== currentRound(state)
        && getCentralCards(state).some(c => !(active.shengmoUsedPoints ?? []).includes(c.value))) {
        offer('skill:shengmo', 36, ['value'], () => useSkill('wangmingshan_zu_shengmo', []), skillAction('wangmingshan_zu_shengmo', []))
    }
    // 烈誓（族荀采）：按攻略内化——自己缺闪/缺杀时零成本发动；3 血且有判定牌时
    // 才卖 1 血废判定区；按目标缺对应杀/闪或血线选目标，每回合限一次防止引擎因不限次空转。
    if (knowsSkill(active, 'xuncai_zu_lieshi') && !onceUsed('xuncai_zu_lieshi')) {
        const lieshiPlan = planLieshi(state, self, enemies.map((e: any) => e.index))
        if (lieshiPlan) {
            const lieshiScore = Math.max(30, Math.min(62, 38 + Math.round(lieshiPlan.score * 12)))
            offer('skill:lieshi', lieshiScore, ['control'], () => useSkill('xuncai_zu_lieshi', []), skillAction('xuncai_zu_lieshi', []))
        }
    }
    // 熨身（族荀粲）：优先给受伤队友回血；其次自己手少时借队友冰杀自己触伤神；最后冰杀敌人。
    if (knowsSkill(active, 'xuncan_zu_fushen') && !onceUsed('xuncan_zu_fushen') && active.hp > 1) {
        const fushenCandidates = state.generals
            .map((g, i) => (g.alive && g !== active ? i : -1))
            .filter((i) => i >= 0)
        const fushenTarget = pickFushenTarget(state, self, fushenCandidates)
        if (fushenTarget !== null) {
            const fg = state.generals[fushenTarget]
            const fushenAlly = fg.faction === active.faction
            const fushenScore = fushenAlly && fg.hp < fg.maxHp ? 58
                : fushenAlly ? 40
                    : fg.hp <= 2 ? 38 : 28
            offer('skill:fushen', fushenScore, ['value'],
                () => useSkill('xuncan_zu_fushen', []), skillAction('xuncan_zu_fushen', []))
        }
    }
    // 奇策（族荀攸·百出授予）已并入上方统一的奇策候选评估（xunyou_qice / xunyou_zu_qice）

    // ── 乱斗版新增主动技能 ──
    if (knowsSkill(active, 'xuyou_chenglue') && !onceUsed('xuyou_chenglue') && hand.length >= 2
        && junkCardIds(hand, 1).length > 0) {
        offer('skill:chenglue', 50, ['value'], () => useSkill('xuyou_chenglue', []), skillAction('xuyou_chenglue', []))
    }
    if (knowsSkill(active, 'handang_gongqi') && !onceUsed('handang_gongqi')) {
        const gongqiJunk = junkCardIds(hand, 1)
        const hasDistantTarget = enemies.some(({ g }) => g.alive && !getAttackRange(active, g, state.generals).inRange)
        if (gongqiJunk.length > 0 && hand.some(isSlashCard) && hasDistantTarget) {
            offer('skill:gongqi', 62, ['burst'], () => useSkill('handang_gongqi', [], gongqiJunk))
        }
    }
    if (knowsSkill(active, 'handang_jiefan') && !limitedUsed('handang_jiefan')) {
        const jiefanPlan = pickJiefanTarget(state.generals, active.faction, (targetIdx) =>
            state.generals.filter((e) => e.alive && isEnemy(state, e, playerId)
                && getAttackRange(e, state.generals[targetIdx], state.generals).inRange).length)
        if (jiefanPlan) {
            offer('skill:jiefan', 54 + jiefanPlan.enemies * 4, ['control'],
                () => useSkill('handang_jiefan', [jiefanPlan.targetIndex]), skillAction('handang_jiefan', [jiefanPlan.targetIndex]))
        }
    }
    // 散谣（界马谡）：弃 N 张对 N 名“除自己以外体力值最大”的角色各 1 点伤害
    if (knowsSkill(active, 'masu_sanyao') && enemies.length > 0
        && !active.skillsUsedThisTurn.includes('masu_sanyao')) {
        const syOthers = state.generals.filter((g) => g.alive && g !== active)
        if (syOthers.length > 0) {
            const syTopHp = Math.max(...syOthers.map((g) => g.hp))
            const syTopAlive = syOthers.filter((g) => g.hp === syTopHp)
            const syFoeCount = syTopAlive.filter((g) => isEnemy(state, g, playerId)).length
            const syJunk = junkCardIds(hand, Math.max(1, Math.min(syFoeCount, hand.length)))
            if (syFoeCount > 0 && syJunk.length > 0) {
                const syTargets = syTopAlive
                    .map((g) => ({ g, index: state.generals.indexOf(g) }))
                    .filter(({ g }) => isEnemy(state, g, playerId))
                    .slice(0, syJunk.length)
                    .map(({ index }) => index)
                offer('skill:sanyao', 52 + syTargets.length * 6, ['burst'],
                    () => useSkill('masu_sanyao', syTargets, syJunk),
                    skillAction('masu_sanyao', syTargets, syJunk))
            }
        }
    }
    if (knowsSkill(active, 'cenhun_jishe') && active.hp > 1 && hand.length <= active.hp
        && getHandLimit(active, state.generals) > 0) {
        offer('skill:jishe', 30, ['value'], () => useSkill('cenhun_jishe', []), skillAction('cenhun_jishe', []))
    }
    if (knowsSkill(active, 'xiahoushi_yanyu') && (active.yanyuRecast ?? 0) < 2
        && !(active.yanyuDisabledTurn !== undefined && active.yanyuDisabledTurn === (state.turnSerial ?? 0))
        && hand.filter(isSlashCard).length >= 2) {
        const spareSlash = [...hand].filter(isSlashCard).sort((a, b) => keepValue(a) - keepValue(b))[0]
        if (spareSlash) {
            offer('skill:yanyu', 44, ['value'], () => useSkill('xiahoushi_yanyu', [], [spareSlash.id]), skillAction('xiahoushi_yanyu', [], [spareSlash.id]))
        }
    }
    // 怀异（界公孙渊）：一种颜色 = 摸一张并视为未发动过；两种颜色则弃色拿牌（多拿失 1 体力）
    if (knowsSkill(active, 'gongsunyuan_jie_huaiyi')
        && (active.huaiyiUsesPhase ?? 0) === 0
        && hand.length >= 1) {
        const jieRed = hand.filter((c) => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND).length
        if (jieRed === 0 || jieRed === hand.length) {
            offer('skill:huaiyi', 52, ['value'], () => useSkill('gongsunyuan_jie_huaiyi', []), skillAction('gongsunyuan_jie_huaiyi', []))
        } else if (hand.length >= 2) {
            offer('skill:huaiyi', 47, ['value'], () => useSkill('gongsunyuan_jie_huaiyi', []), skillAction('gongsunyuan_jie_huaiyi', []))
        }
    }

    // ── 乱斗版扩展（五）：新增武将主动技 ──
    // 排异（界钟会）：移去一张“权”，敌方受1点伤害（手牌多则再执行另一项）
    if (knowsSkill(active, 'zhonghui_paiyi')
        && (active.generalPile?.length ?? 0) > 0
        && (active.paiyiUsesPhase ?? 0) < (active.paiyiLimitPhase ?? 1)) {
        const pyTarget = enemies[0]
        if (pyTarget) {
            const pyLethal = pyTarget.g.hp <= 1
            offer('skill:paiyi', 56 + (pyLethal ? 30 : 0) + focusBias(pyTarget.index), ['burst', 'control'],
                () => useSkill('zhonghui_paiyi', [pyTarget.index]), skillAction('zhonghui_paiyi', [pyTarget.index]))
        }
    }
    // 翦灭（界张春华）：与敌方各弃一种颜色的手牌
    if (knowsSkill(active, 'zhangchunhua_jianmie') && !onceUsed('zhangchunhua_jianmie')) {
        const jmTarget = enemies
            .filter(({ g }) => g.hand.length >= 2)
            .sort((a, b) => b.g.hand.length - a.g.hand.length)[0]
        if (jmTarget) {
            offer('skill:zhangchunhua_jianmie', 46 + Math.min(12, jmTarget.g.hand.length * 2), ['control'],
                () => useSkill('zhangchunhua_jianmie', [jmTarget.index]), skillAction('zhangchunhua_jianmie', [jmTarget.index]))
        }
    }
    // 胆守（界朱然）：每项限一次，按场面挑一个目标执行
    if (knowsSkill(active, 'zhuran_danshou')
        && hand.length + equippedCards(active).length > 0 && (active.danshouItems?.length ?? 0) < 4) {
        const dsItems = active.danshouItems ?? []
        // 目标按行动价值排序：可击杀敌人优先；其次挑有牌可拆/可获得且牌多的敌人；再按通用威胁分。
        // 不能只看座次第一个存活敌人——若其无牌且③已用，会误判整项无用而跳过对其他敌人的①②。
        const dsFoeScore = (e: { g: GeneralInstance }): number => {
            const lethal = !dsItems.includes(3) && e.g.hp <= 1 ? 100 : 0
            const stealable = (!dsItems.includes(1) || !dsItems.includes(2)) && hasCardInHandOrEquip(e.g)
                ? 40 + cardRiches(e.g) * 5
                : 0
            return lethal + stealable + enemyTargetScore(state, e.g)
        }
        const dsFoe = enemies
            .filter(({ g }) => g.alive)
            .sort((a, b) => dsFoeScore(b) - dsFoeScore(a) || a.index - b.index)[0]
        const dsLethal = !!dsFoe && dsFoe.g.hp <= 1 && !dsItems.includes(3)
        const dsCardCount = hand.length + equippedCards(active).length
        // 敌方只剩④可用（①②已用或目标无牌、③已用）时不要对敌人发动④送其两张牌；
        // 同时按 pickDanshouChoice 预判是否会真的执行，避免报价后 AI 选项又放弃造成空转死循环。
        const dsFoeUseful = !!dsFoe && (
            (!dsItems.includes(1) && hasCardInHandOrEquip(dsFoe.g))
            || (!dsItems.includes(2) && hasCardInHandOrEquip(dsFoe.g))
            || !dsItems.includes(3)
        )
        const dsAlly = otherAllies
            .map((index) => ({ index, g: state.generals[index] }))
            .filter(({ g }) => g.alive)
            .sort((a, b) => a.g.hand.length - b.g.hand.length || a.index - b.index)[0]
        const dsFoeOpts = dsFoe && dsFoeUseful
            ? [
                ...((!dsItems.includes(1) || !dsItems.includes(2)) && hasCardInHandOrEquip(dsFoe.g) ? [{ action: '1' }, { action: '2' }] : []),
                ...(!dsItems.includes(3) ? [{ action: '3' }] : []),
                ...(!dsItems.includes(4) ? [{ action: '4' }] : []),
            ].filter((o) => (o.action === '1' || o.action === '2' ? hasCardInHandOrEquip(dsFoe.g) && !dsItems.includes(Number(o.action)) : true))
            : []
        const dsFoePick = dsFoe ? pickDanshouChoice(dsFoeOpts, true, dsFoe.g.hp, dsCardCount) : 'decline'
        if (dsFoe && dsFoeUseful && dsFoePick !== 'decline') {
            offer('skill:danshou', 50 + (dsLethal ? 30 : 0) + focusBias(dsFoe.index), ['burst', 'control'],
                () => useSkill('zhuran_danshou', [dsFoe.index]), skillAction('zhuran_danshou', [dsFoe.index]))
        } else if (!dsItems.includes(4) && dsAlly) {
            offer('skill:danshou', 34 + (dsAlly.g.hand.length <= 1 ? 8 : 0), ['value'],
                () => useSkill('zhuran_danshou', [dsAlly.index]), skillAction('zhuran_danshou', [dsAlly.index]))
        }
    }
    // 资援（糜竺）：把手牌凑成13点交给受伤的队友
    if (knowsSkill(active, 'mizhu_ziyuan') && !onceUsed('mizhu_ziyuan')) {
        const zyReach: boolean[] = new Array(14).fill(false)
        zyReach[0] = true
        for (const c of hand) {
            for (let v = 13; v >= c.value; v--) {
                if (zyReach[v - c.value]) zyReach[v] = true
            }
        }
        // 攻略：优先残血且能用上牌的队友，兼顾血线与手牌需求（不能只盯着已受伤的人）。
        const zyScore = (g: typeof active): number => {
            const wound = Math.max(0, g.maxHp - g.hp)
            const lowHand = Math.max(0, 3 - g.hand.length)
            return wound * 20 + (g.hp <= 1 ? 40 : 0) + lowHand * 6
        }
        const zyAlly = otherAllies
            .map((index) => ({ index, g: state.generals[index] }))
            .filter(({ g }) => g.alive && (g.hp < g.maxHp || g.hand.length <= 2))
            .sort((a, b) => zyScore(b.g) + focusBias(b.index) - (zyScore(a.g) + focusBias(a.index)) || a.index - b.index)[0]
        if (zyReach[13] && zyAlly) {
            const zyWounded = zyAlly.g.hp < zyAlly.g.maxHp
            offer('skill:ziyuan', (zyWounded ? 56 : 36) + (zyAlly.g.hp <= 1 ? 20 : 0)
                + Math.max(0, 3 - zyAlly.g.hand.length) * 3, ['value', 'defense'],
                () => useSkill('mizhu_ziyuan', [zyAlly.index]), skillAction('mizhu_ziyuan', [zyAlly.index]))
        }
    }
    // 明鉴（曹叡）：把所有手牌交给队友，为其下回合加成
    if (knowsSkill(active, 'caorui_mingjian') && !onceUsed('caorui_mingjian') && hand.length >= 2) {
        const mjCard = [...hand].sort((a, b) => keepValue(b) - keepValue(a))[0]
        const mjTargetScore = (g: GeneralInstance) => {
            const burst = g.hand.filter(c => isSlashCard(c) || c.name === TrickCardName.DUEL
                || c.name === TrickCardName.FIRE_ATTACK || c.name === TrickCardName.BARBARIANS
                || c.name === TrickCardName.ARROWS).length
            const overflowPenalty = g.hand.length > g.hp + 1 ? -6 : 4
            return burst * 4 + (g.equip?.weapon ? 4 : 0) + overflowPenalty + g.hp
        }
        const mjAlly = useNeedGift
            ? giftReceiver(mjCard)
            : otherAllies
                .map((index) => ({ index, g: state.generals[index] }))
                .filter(({ g }) => g.alive)
                .sort((a, b) => mjTargetScore(b.g) - mjTargetScore(a.g) || a.index - b.index)[0]
        if (mjAlly) {
            offer('skill:mingjian', 40 + hand.length * 3, ['value'],
                () => useSkill('caorui_mingjian', [mjAlly.index]), skillAction('caorui_mingjian', [mjAlly.index]))
        }
    }
    // 玲珑（SP蔡文姬）：把最不值钱的一张牌交给队友，令其选择回血或摸两张牌
    if (knowsSkill(active, 'caiwenji_sp_linglong') && !onceUsed('caiwenji_sp_linglong')) {
        const llPool = [...hand, ...equippedCards(active)]
        const llCard = [...llPool].sort((a, b) => keepValue(a) - keepValue(b))[0]
        const llAlly = otherAllies
            .map((index) => ({ index, g: state.generals[index] }))
            .filter(({ g }) => g.alive)
            .sort((a, b) => a.g.hand.length - b.g.hand.length || a.index - b.index)[0]
        if (llCard && llAlly) {
            const llScore = 38 + (llAlly.g.hp <= 1 ? 20 : 0) + (llAlly.index === strategy.focusIndex ? 8 : 0)
            offer('skill:linglong', llScore, ['value', 'defense'],
                () => useSkill('caiwenji_sp_linglong', [llAlly.index], [llCard.id]),
                skillAction('caiwenji_sp_linglong', [llAlly.index], [llCard.id]))
        }
    }
}
