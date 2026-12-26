/**
 * 出牌阶段扩展武将主动技能候选：奇策与族系列 / 乱斗扩展技能的统一报价。
 */
import { BasicCardName, Card, CardCategory, CardSuit, EquipmentCardName, TrickCardName, TrickType } from 'sgsoffline-shared'
import type { GameState } from 'sgsoffline-shared'
import { getAttackRange, getHandLimit } from './game-state'
import { isDodgeCard, isPeachCard, isSlashCard } from './card-utils'
import { currentPhaseKey } from './game-actions/base'
import { BASE_SCORE, type PlanKind } from './ai-policy'
import { evaluateAoe, predictDuel } from './ai-forecast'
import { keepValue } from './ai-keep-context'
import { distanceTo } from './ai-sim'
import { borrowSwordPairOk, zhichiImmuneNow } from './legal-actions'
import { generalHasSkillMaybe as knowsSkill } from './skill-state'
import { blockedByKongcheng, blockedByWeimu, cardRiches, enemyTargetScore } from './ai-respond-helpers'
import type { GeneralView } from './ai-respond-helpers'
import { pickJiefanTarget } from './general-playbook'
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
        const qiceExtra = (trick: string) => ({ qiceTrick: trick })
        const qiceOffer = (trick: TrickCardName, score: number, plans: PlanKind[], targets: number[] = []) => {
            offer(`skill:qice:${trick}`, score, plans,
                () => useSkill(qiceSkillId, targets, [], qiceExtra(trick)),
                skillAction(qiceSkillId, targets, [], qiceExtra(trick)))
        }
        const qiceTargets = enemies.filter(({ g }) => qiceFoeOk(g))
        const qiceTargetValue = (index: number, g: GeneralView) =>
            Math.min(12, Math.floor((cardRiches(g) + knownRich(index)) / 18))
        if (qiceDisposable) {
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
                    BASE_SCORE.peach_garden + (allyHealed - enemyHealed) * 12
                    + (allyDeficit > enemyDeficit ? 6 : 0), ['value'])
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
    // 抚循（族王浑）：拿走手牌最多的敌人的一张牌
    if (knowsSkill(active, 'wanghun_zu_fuxun') && !onceUsed('wanghun_zu_fuxun')) {
        const fuxunTarget = enemies
            .filter(({ g }) => g.alive && g.hand.length > 0)
            .sort((a, b) => b.g.hand.length - a.g.hand.length)[0]
        if (fuxunTarget) {
            offer('skill:fuxun', 44, ['control'],
                () => useSkill('wanghun_zu_fuxun', [fuxunTarget.index]), skillAction('wanghun_zu_fuxun', [fuxunTarget.index]))
        }
    }
    // 求心（族王沦）：有敌人就声明，后续视为锦囊/杀
    if (knowsSkill(active, 'wanglun_zu_qiuxin') && !onceUsed('wanglun_zu_qiuxin') && enemies.length > 0) {
        const qiuxinTarget = enemies
            .filter(({ g }) => g.alive)
            .sort((a, b) => enemyTargetScore(state, b.g) - enemyTargetScore(state, a.g))[0]
        if (qiuxinTarget) {
            // 求心本身不造成伤害，价值在于后续同目标的第一张【杀】/普通锦囊结算后
            // 再免费视为一张【杀】/普通锦囊。手里有【杀】且够得到目标时，
            // 这等于白送一张牌，必须排在普通【杀】之前（标尺 brawl-1049-325：
            // 求心 43 分压不过【杀】70 分，基准差 45.4）。
            const canSlashTarget = hand.some(isSlashCard)
                && getAttackRange(active, qiuxinTarget.g, state.generals).inRange
            offer('skill:qiuxin', canSlashTarget ? 96 : 43, ['control'],
                () => useSkill('wanglun_zu_qiuxin', [qiuxinTarget.index]), skillAction('wanglun_zu_qiuxin', [qiuxinTarget.index]))
        }
    }
    // 离论（族王广）：手里有本回合未重铸过的同名牌才发动
    if (knowsSkill(active, 'wangguang_zu_lilun') && active.lilunPhaseKey !== currentPhaseKey(state) && hand.length >= 2) {
        const lilunUsed = active.lilunTurn === state.turnSerial
            ? new Set(active.lilunNames ?? [])
            : new Set<string>()
        const nameCounts = new Map<string, number>()
        for (const card of hand) {
            const key = String(card.name)
            nameCounts.set(key, (nameCounts.get(key) ?? 0) + 1)
        }
        const hasPair = [...nameCounts.entries()].some(([name, count]) => count >= 2 && !lilunUsed.has(name))
        if (hasPair) offer('skill:lilun', 40, ['value'], () => useSkill('wangguang_zu_lilun', []), skillAction('wangguang_zu_lilun', []))
    }
    // 烈誓（族荀采）：有零代价选项就发动；否则在体力充足且判定区未废除时先废除判定区。
    // 技能本身不限次，但「缺闪或缺杀」几乎长期成立，不自己限一次就会在同一回合反复发动
    // （自对弈 seed 8005 曾因此跑到 6 万步仍未结束）。
    if (knowsSkill(active, 'xuncai_zu_lieshi') && !onceUsed('xuncai_zu_lieshi')) {
        const ownDodge = hand.filter(c => c.name === BasicCardName.DODGE).length
        const ownSlash = hand.filter(isSlashCard).length
        if (ownDodge === 0 || ownSlash === 0) {
            offer('skill:lieshi', 44, ['control'], () => useSkill('xuncai_zu_lieshi', []), skillAction('xuncai_zu_lieshi', []))
        } else if (active.hp >= 3 && !active.abolishedJudgeZone) {
            offer('skill:lieshi', 32, ['control'], () => useSkill('xuncai_zu_lieshi', []), skillAction('xuncai_zu_lieshi', []))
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
        const dsFoe = enemies.find(({ g }) => g.alive)
        const dsLethal = !!dsFoe && dsFoe.g.hp <= 1 && !dsItems.includes(3)
        if (dsFoe) {
            offer('skill:danshou', 50 + (dsLethal ? 30 : 0) + focusBias(dsFoe.index), ['burst', 'control'],
                () => useSkill('zhuran_danshou', [dsFoe.index]), skillAction('zhuran_danshou', [dsFoe.index]))
        } else {
            offer('skill:danshou', 34, ['value'], () => useSkill('zhuran_danshou', [self]), skillAction('zhuran_danshou', [self]))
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
        const zyAlly = otherAllies
            .map((index) => ({ index, g: state.generals[index] }))
            .filter(({ g }) => g.alive && g.hp < g.maxHp)
            .sort((a, b) => (a.g.hp - a.g.maxHp) - (b.g.hp - b.g.maxHp))[0]
        if (zyReach[13] && zyAlly) {
            offer('skill:ziyuan', 50 + (zyAlly.g.hp <= 1 ? 20 : 0), ['value', 'defense'],
                () => useSkill('mizhu_ziyuan', [zyAlly.index]), skillAction('mizhu_ziyuan', [zyAlly.index]))
        }
    }
    // 明鉴（曹叡）：把所有手牌交给队友，为其下回合加成
    if (knowsSkill(active, 'caorui_mingjian') && !onceUsed('caorui_mingjian') && hand.length >= 2) {
        const mjCard = [...hand].sort((a, b) => keepValue(b) - keepValue(a))[0]
        const mjAlly = useNeedGift
            ? giftReceiver(mjCard)
            : otherAllies
                .map((index) => ({ index, g: state.generals[index] }))
                .filter(({ g }) => g.alive)
                .sort((a, b) => b.g.hand.length - a.g.hand.length)[0]
        if (mjAlly) {
            offer('skill:mingjian', 40 + hand.length * 3, ['value'],
                () => useSkill('caorui_mingjian', [mjAlly.index]), skillAction('caorui_mingjian', [mjAlly.index]))
        }
    }
}
