/**
 * 技能选牌的 AI 取值（`respondSkillPickCard`）：按技能 id 从候选池挑牌。
 */
import { BasicCardName, CardCategory, CardSuit, EquipmentCardName, EquipSlot, TrickCardName, TrickType } from 'sgsoffline-shared'
import type { Card, GameState, GeneralInstance } from 'sgsoffline-shared'
import { getAttackRange, getHandLimit } from './game-state'
import { buildKeepContext, keepValue, payCostList, staticKeepValue } from './ai-keep-context'
import { getCentralCards, getDiscardPileCards } from './game-actions/base'
import { isDamageCard } from './game-actions/generals-shared'
import { pokerCategory } from './game-actions/calc-puzzle'
import { cardNameLength } from './card-name-length'
import { isPeachCard as isPeachPindian } from './card-utils'
import type { PendingContext } from './pending-context'
import { equippedCards, isDodge, isEnemy, isPeach, isSlash, lowestValueCards, equipCardValue } from './ai-respond-branches'
import { deckTopGoesToFriend, pickCaofangJingjuResponseCard } from './ai-respond-helpers'
import { JUEZHI_MIN_GAIN, planJuezhi } from './ai-quote-rules'
import { handleReferenceVariantPick } from './ai-reference-variants'
import { pickFuningCards, pickQingjueCardIds } from './general-playbook'
import { generalHasSkillMaybe as knowsSkill } from './skill-state'

/** 技能选牌（SKILL_PICK_CARD）：按 skillId 从候选池里挑牌，写入 payload.cardIds
 *  搬迁自 local-ai.ts 的 switch 分支，块内 break 已逐条改成 return。 */
export function respondSkillPickCard(
    state: GameState,
    playerId: string,
    ctx: PendingContext,
    targetIndex: number,
    payload: any,
): void {
const self = state.generals[targetIndex]
const skillId_pick = (ctx.skillId as string) ?? ''
if (!self) return
const candidates = (ctx.candidateCardIds as string[]) ?? []
// 候选里可能显式包含装备区的牌（修备的拼点、胆守等），手牌池要一并算上
const rawPool = candidates.length > 0
    ? [...self.hand, ...equippedCards(self)].filter((c) => candidates.includes(c.id))
    : self.hand
// 同一个 id 只留一份：下面的分支全是「按张数从池里挑」，池里混进同一张牌两份时
// 会选出 [x, x] 这种负载，引擎按「张数 + 每张都要能移除」校验，整条拒绝——
// 表现就是技能白扔、再强制跳过（悲歌梅花「弃两张」踩过）。
const pool = rawPool.filter((c, i) => rawPool.findIndex((o) => o.id === c.id) === i)
const pickCount = (ctx.count as number) ?? 1
if (skillId_pick === 'dongzhao_mou_yishi') {
    // 移势：每个已有花色各保留一张，挑各花色保留价值最低的
    const bySuit = new Map<string, Card>()
    for (const c of pool) {
        if (!c.suit || c.suit === CardSuit.NONE) continue
        const prev = bySuit.get(String(c.suit))
        if (!prev || keepValue(c, self) < keepValue(prev, self)) bySuit.set(String(c.suit), c)
    }
    const keep = [...bySuit.values()]
    if (keep.length > 0) payload.cardIds = keep.map((c) => c.id)
    return
}
if (skillId_pick === 'dongzhao_mou_yishi_card') {
    // 移势：从移出方的场上牌里挑价值最高的一张（通常是拆敌人装备/判定牌）
    const srcIdx = Number(ctx.dongzhao_mou_yishi_src ?? -1)
    const src = state.generals[srcIdx]
    const field = src ? [...equippedCards(src), ...(src.judgeZone ?? [])] : []
    const cands = field.filter((c) => candidates.includes(c.id))
    const best = [...cands].sort((a, b) => keepValue(b, src ?? self) - keepValue(a, src ?? self))[0]
    if (best) payload.cardIds = [best.id]
    return
}
if (skillId_pick === 'guotu_qushi_pick') {
    // 趋势：扣置最低价值的一张手牌作为“趋”
    const qsPick = [...pool].sort((a, b) => keepValue(a, self) - keepValue(b, self) || a.id.localeCompare(b.id))[0]
    if (qsPick) payload.cardIds = [qsPick.id]
    return
}
if (skillId_pick === 'tianfeng_mou_zhijian_give') {
    // 执谏：交给目标一张价值最低的手牌作为“谏”
    const zjPick = [...pool].sort((a, b) => keepValue(a, self) - keepValue(b, self) || a.id.localeCompare(b.id))[0]
    if (zjPick) payload.cardIds = [zjPick.id]
    return
}
if (skillId_pick === 'pangji_biguo_discard') {
    // 愎果：弃置价值最低的一张手牌
    const bgPick = [...pool].sort((a, b) => keepValue(a, self) - keepValue(b, self) || a.id.localeCompare(b.id))[0]
    if (bgPick) payload.cardIds = [bgPick.id]
    return
}
if (skillId_pick === 'dongzhao_mou_shunji_give') {
    // 顺机：按询问张数交出价值最低的手牌
    const sjNeed = Math.max(1, Math.min(Number(ctx.dongzhao_mou_shunji_count ?? pickCount ?? 1), pool.length))
    const sjPick = [...pool].sort((a, b) => keepValue(a, self) - keepValue(b, self) || a.id.localeCompare(b.id)).slice(0, sjNeed)
    if (sjPick.length > 0) payload.cardIds = sjPick.map((c) => c.id)
    return
}
if (skillId_pick === 'ganfuren_zhijie_show') {
    // 智诫：被展示者自选一张手牌展示，交价值最低的一张
    const zsPick = [...pool].sort((a, b) => keepValue(a, self) - keepValue(b, self) || a.id.localeCompare(b.id))[0]
    if (zsPick) payload.cardIds = [zsPick.id]
    return
}
if (skillId_pick === 'caozhen_shi_sifeng_discard') {
    // 伺锋②：目标自选一张手牌弃置，弃价值最低的一张
    const sfPick = [...pool].sort((a, b) => keepValue(a, self) - keepValue(b, self) || a.id.localeCompare(b.id))[0]
    if (sfPick) payload.cardIds = [sfPick.id]
    return
}
if (skillId_pick === 'yangzhong_zu_juetu_discard') {
    // 绝途：弃出的牌花色不在族杨众手牌中 → 自己受到 1 点伤害。
    // 优先弃族杨众手里已有花色的牌来免伤，同花色里再挑保留价值最低的。
    const jtOwner = state.generals[Number(ctx.yangzhong_zu_juetu_ownerIndex ?? -1)]
    const jtOwnerSuits = new Set((jtOwner?.hand ?? []).map((c) => String(c.suit)))
    const jtPick = [...pool].sort((a, b) => {
        const sa = jtOwnerSuits.has(String(a.suit)) ? 0 : 1
        const sb = jtOwnerSuits.has(String(b.suit)) ? 0 : 1
        return sa - sb || keepValue(a, self) - keepValue(b, self) || a.id.localeCompare(b.id)
    })[0]
    if (jtPick) payload.cardIds = [jtPick.id]
    return
}
if (skillId_pick === 'caoxian_zhifou_pick') {
    // 知否：目标自选；选项1交出一张入翼、选项2弃两张，均取保留价值最低的
    const zfOpt = Number(ctx.caoxian_zhifou_opt ?? 1)
    const zfNeed = Math.max(1, Math.min(zfOpt === 1 ? 1 : 2, pool.length))
    const zfPick = [...pool].sort((a, b) => keepValue(a, self) - keepValue(b, self) || a.id.localeCompare(b.id)).slice(0, zfNeed)
    if (zfPick.length > 0) payload.cardIds = zfPick.map((c) => c.id)
    return
}
if (skillId_pick === 'zhaoang_sushou_pick_own') {
    // 夙守：从观看的敌方手牌里挑价值更高的换回来，交出的牌挑自己价值最低的
    const zsActiveIdx = Number(ctx.zhaoang_sushou_active ?? -1)
    const zsActive = state.generals[zsActiveIdx]
    if (!zsActive?.alive) return
    const zsShown = ((ctx.zhaoang_sushou_shown as string[] | undefined) ?? [])
        .map(id => zsActive.hand.find(c => c.id === id))
        .filter((c): c is Card => !!c)
    const zsOwn = [...pool].sort((a, b) => keepValue(a, self) - keepValue(b, self) || a.id.localeCompare(b.id))
    const zsTake = [...zsShown].sort((a, b) => keepValue(b, zsActive) - keepValue(a, zsActive) || a.id.localeCompare(b.id))
    const zsCap = Math.min(pickCount, zsOwn.length, zsTake.length)
    const zsGiveOut: string[] = []
    for (let i = 0; i < zsCap; i++) {
        if (keepValue(zsTake[i], zsActive) > keepValue(zsOwn[i], self)) {
            zsGiveOut.push(zsOwn[i].id)
        }
    }
    if (zsGiveOut.length > 0) {
        payload.cardIds = zsGiveOut
    } else payload.action = 'decline'
    return
}
if (skillId_pick === 'zhaoang_sushou_pick_target') {
    // 夙守第二步：从观看的牌里挑价值最高的等量张
    const zsActiveIdx = Number(ctx.zhaoang_sushou_active ?? -1)
    const zsActive = state.generals[zsActiveIdx]
    if (!zsActive?.alive) return
    const zsCands = zsActive.hand
        .filter(c => candidates.includes(c.id))
        .sort((a, b) => keepValue(b, zsActive) - keepValue(a, zsActive) || a.id.localeCompare(b.id))
    if (zsCands.length > 0) payload.cardIds = zsCands.slice(0, pickCount).map(c => c.id)
    return
}
if (skillId_pick === 'guanhai_youque_pick') {
// 诱阙（管亥）：被拼点方选牌——挑点数最大的牌拼点（同点数优先少花价值高的牌）
const yqPick = [...pool].sort((a, b) => (b.value ?? 0) - (a.value ?? 0)
    || keepValue(a, self) - keepValue(b, self) || a.id.localeCompare(b.id))[0]
if (yqPick) payload.cardIds = [yqPick.id]
return
}
if (skillId_pick === 'zhugejin_mou_ziqing_pick') {
    // 自矜：弃置一张牌——挑保留价值最低的一张（桃/闪等防御牌由 keepValue 自然抬高）
    const zqPick = [...pool].sort((a, b) => keepValue(a, self) - keepValue(b, self) || a.id.localeCompare(b.id))[0]
    if (zqPick) payload.cardIds = [zqPick.id]
    return
}
if (skillId_pick === 'wangjun_shan_jianlou_discard') {
    // 舰楼②：本回合非第一次获得装备牌，弃置一张手牌——挑保留价值最低的一张
    const jlPick = [...pool].sort((a, b) => keepValue(a, self) - keepValue(b, self) || a.id.localeCompare(b.id))[0]
    if (jlPick) payload.cardIds = [jlPick.id]
    return
}
if (skillId_pick === 'guanyinping_xuehen') {
    // 雪恨（作者口径）：不设自身 HP 阈值；按「团队回复牌/回复支援 + 自身攻击需求」综合判断是否爆发转化。
    // 团队有桃/桃园/回复技，且敌方进入残血线或自己缺攻击牌时，【闪】【酒】【桃】【无懈可击】也可作为可转化牌；
    // 仍优先废牌并尽量保留一张价值最高的防御牌。
    const xhDefensive = new Set<string>([BasicCardName.PEACH, BasicCardName.DODGE, BasicCardName.WINE, TrickCardName.NEGATE])
    const xhHealSkills = ['huatuo_jijiu', 'huatuo_qingnang', 'sunshangxiang_jieyin', 'wugu_fengdeng']
    const xhMax = Math.max(1, Number(ctx.count ?? 1))
    const xhFoes = state.generals.filter((g) => g.alive && g !== self && isEnemy(state, g, playerId))
    const xhAllies = state.generals.filter((g) => g.alive && !isEnemy(state, g, playerId))
    const xhHasHealSupport = xhAllies.some((g) => g.hand.some((c) => c.name === BasicCardName.PEACH
        || c.name === TrickCardName.PEACH_GARDEN)
        || xhHealSkills.some((sid) => knowsSkill(g, sid)))
    const xhAttackCards = self.hand.filter((c) => isSlash(c)
        || c.name === TrickCardName.DUEL || c.name === TrickCardName.FIRE_ATTACK
        || c.name === TrickCardName.BARBARIANS || c.name === TrickCardName.ARROWS)
    const xhAttackNeed = xhAttackCards.length === 0 || xhFoes.some((g) => g.hp <= 2)
    const xhBurst = xhAttackNeed && xhHasHealSupport
    const xhNonDef = pool.filter((c) => !xhDefensive.has(String(c.name)))
    const xhDef = pool.filter((c) => xhDefensive.has(String(c.name)))
    let xhUsable = xhNonDef
    if (xhBurst) {
        const xhKeptDef = [...xhDef].sort((a, b) => keepValue(b, self) - keepValue(a, self))[0]
        xhUsable = [...xhNonDef, ...xhDef.filter((c) => c !== xhKeptDef)]
    }
    if (xhUsable.length === 0) { payload.action = 'decline'; return }
    const xhPick = [...xhUsable].sort((a, b) => keepValue(a, self) - keepValue(b, self))
        .slice(0, Math.min(xhMax, xhUsable.length))
    payload.cardIds = xhPick.map((c) => c.id)
    return
}
if (skillId_pick === 'wangjun_chengliu_discard') {
// 乘流（王濬）：未发动或交换后仍需弃牌时，从手牌里弃价值最低的几张（先弃冗余攻击牌/装备，留桃闪无懈）
const clNeed = Math.max(1, Math.min(pickCount, pool.length))
const clPick = [...pool].sort((a, b) => keepValue(a, self) - keepValue(b, self) || a.id.localeCompare(b.id))
if (clPick.length > 0) payload.cardIds = clPick.slice(0, clNeed).map((c) => c.id)
return
}
if (skillId_pick === 'xiahoushang_wenfeng_discard') {
    // 问锋（夏侯尚）：弃置猜“是”角色的一张牌，从其手牌/装备中挑价值最高的牌弃置
    const wfTarget = state.generals[Number(ctx.xiahoushang_wenfeng_discard_target ?? -1)]
    if (wfTarget?.alive) {
        const wfCands = candidates.length > 0 ? candidates : [...wfTarget.hand, ...equippedCards(wfTarget)].map(c => c.id)
        const wfPool = [...wfTarget.hand, ...equippedCards(wfTarget)].filter(c => wfCands.includes(c.id))
        const wfBest = [...wfPool].sort((a, b) => keepValue(b, wfTarget) - keepValue(a, wfTarget))[0]
        if (wfBest) payload.cardIds = [wfBest.id]
    }
    return
}
if (handleReferenceVariantPick(state, playerId, ctx, self, pool, candidates, pickCount, payload)) return
if (skillId_pick === 'zhangbao_shoufu') {
// 授符（张宝）：放置一张手牌为“箓”，优先放置价值最低的手牌
const sfPick = [...pool].sort((a, b) => keepValue(a, self) - keepValue(b, self))[0]
if (sfPick) payload.cardIds = [sfPick.id]
return
}if (skillId_pick === 'sunluyu_mumu') {
// 穆穆（孙鲁育）：弃置目标装备区里的牌，选价值最高的一张（候选来自 areaOwnerIndex 的装备区）
const mmOwnerIdx = Number((ctx as Record<string, unknown>).areaOwnerIndex ?? -1)
const mmOwner = state.generals[mmOwnerIdx]
const mmCand = ((ctx.candidateCardIds as string[] | undefined) ?? [])
    .map(id => [...Object.values(mmOwner?.equip ?? {}).filter(Boolean), ...(mmOwner?.hand ?? [])].find(c => c!.id === id))
    .filter((c): c is Card => !!c)
const mmBest = [...mmCand].sort((a, b) => equipCardValue(b) - equipCardValue(a))[0]
if (mmBest) payload.cardIds = [mmBest.id]
return
}if (skillId_pick === 'sunluyu_meibu') {
// 魅步（孙鲁育）：弃一张牌令敌方“止息”，弃置价值最低的一张
const mbPick = [...pool].sort((a, b) => keepValue(a, self) - keepValue(b, self))[0]
if (mbPick) payload.cardIds = [mbPick.id]
return
}if (skillId_pick === 'zhangte_kuangcheng') {
// 诳城（张特）：展示手牌只亮价值最低的一张
const kcPick = [...pool].sort((a, b) => keepValue(a, self) - keepValue(b, self))[0]
if (kcPick) payload.cardIds = [kcPick.id]
return
}if (skillId_pick === 'zhangte_kuangcheng_gain') {
// 诳城（张特）：从展示牌中获得价值最高的一张
const kcShown = (((ctx as Record<string, unknown>).watchHandCards as Card[] | undefined) ?? [])
const kcBest = [...kcShown].sort((a, b) => keepValue(b, self) - keepValue(a, self))[0]
if (kcBest) payload.cardIds = [kcBest.id]
return
}if (skillId_pick === 'zhangte_kuangcheng_give') {
// 诳城（张特）：给牌时交出价值最低的一张
const kcGive = [...pool].sort((a, b) => keepValue(a, self) - keepValue(b, self))[0]
if (kcGive) payload.cardIds = [kcGive.id]
return
}if (skillId_pick === 'zhangte_shanyuan') {
// 缮垣（张特）：两张手牌当【顺手牵羊】，优先用价值最低的两张（同花色更省本回合可用花色）
const zsPool = [...pool].sort((a, b) => keepValue(a, self) - keepValue(b, self) || String(a.suit).localeCompare(String(b.suit)))
if (zsPool.length >= 2) payload.cardIds = [zsPool[0].id, zsPool[1].id]
return
}if (skillId_pick === 'zhangte_liangzi') {
// 量资（张特）：弃置一张手牌换其他类别牌，优先弃价值最低的一张
const zlPick = [...pool].sort((a, b) => keepValue(a, self) - keepValue(b, self))[0]
if (zlPick) payload.cardIds = [zlPick.id]
return
}if (skillId_pick === 'lvmeng_sp_keji_pick') {
// 克己（SP吕蒙）：弃手牌或装备换取摸牌阶段，按 keepValue 从低到高弃
const kjNeed = (ctx.lvmeng_sp_keji_pickCount as number | undefined) ?? pickCount
const kjPick = [...pool].sort((a, b) => keepValue(a, self) - keepValue(b, self)).slice(0, kjNeed)
payload.cardIds = kjPick.map(c => c.id)
return
}if (skillId_pick === 'lvmeng_sp_keji_discard') {
// 克己不发动时的正常弃牌阶段：从手牌中弃 keepValue 最低的 count 张
const kjExcess = (ctx.count as number | undefined) ?? pickCount
const kjHand = self.hand.filter(c => candidates.length === 0 || candidates.includes(c.id))
const kjPick = [...kjHand].sort((a, b) => keepValue(a, self) - keepValue(b, self)).slice(0, kjExcess)
payload.cardIds = kjPick.map(c => c.id)
return
}if (skillId_pick === 'luyusheng_cangxin') {
    // 藏心②：展示牌堆底三张，弃 1 张♥牌即可防止本次全部伤害；没有♥牌则不弃牌
    const bottomIds = new Set(candidates.length > 0 ? candidates : state.deck.slice(-3).map(c => c.id))
    const heart = state.deck.find(c => bottomIds.has(c.id) && c.suit === CardSuit.HEART)
    payload.cardIds = heart ? [heart.id] : []
    return
}if (skillId_pick === 'xuelingyun_xialei_pick') {
// 霞泪：观看牌堆顶 X 张，从中获得价值最高的一张，其余置于牌堆底
const xlIds = new Set(candidates.length > 0 ? candidates : state.deck.slice(0, 3).map(c => c.id))
const xlCards = state.deck.filter(c => xlIds.has(c.id))
const xlBest = [...xlCards].sort((a, b) => keepValue(b, self) - keepValue(a, self))[0]
if (xlBest) payload.cardIds = [xlBest.id]
return
}if (skillId_pick === 'huangzu_jinggong_pick') {
    // 精弓：优先用更低价值的手牌装备，其次才是已装备的装备牌
    const pick = [...pool].sort((a, b) => {
        const ha = self.hand.some(h => h.id === a.id) ? 0 : 1
        const hb = self.hand.some(h => h.id === b.id) ? 0 : 1
        return keepValue(a, self) - keepValue(b, self) || ha - hb
    })[0]
    if (pick) payload.cardIds = [pick.id]
    return
}
if (skillId_pick === 'huangzu_xiaojun_self_pick') {
    // 骁隽代价：弃置自己一半手牌，按 keepValue 升序保留闪桃等关键牌
    const need = Math.max(1, Number(ctx.huangzu_xiaojun_selfCount ?? ctx.count ?? 1) || 1)
    payload.cardIds = [...pool].sort((a, b) => keepValue(a, self) - keepValue(b, self)).slice(0, need).map(c => c.id)
    return
}if (skillId_pick === 'xiahouba_huijia') {
    // 回驾弃装备：手牌充裕（≥4，付得起未命中弃2手牌的代价）时优先拆敌方高价值装备；
    // 否则弃自己价值最低的装备（命中还能摸2），避免把关键装备或手牌赔进去
    const owned: Array<{ c: Card; owner: GeneralInstance }> = []
    for (const g of state.generals) {
        if (!g.alive) continue
        for (const c of Object.values(g.equip ?? {})) {
            if (c && candidates.includes(c.id)) owned.push({ c: c as Card, owner: g })
        }
    }
    const enemyEq = owned.filter(x => isEnemy(state, x.owner, playerId))
        .sort((a, b) => equipCardValue(b.c) - equipCardValue(a.c))[0]
    const ownEq = owned.filter(x => !isEnemy(state, x.owner, playerId))
        .sort((a, b) => equipCardValue(a.c) - equipCardValue(b.c))[0]
    const pick = (self.hand.length >= 4 && enemyEq) ? enemyEq : (ownEq ?? enemyEq)
    if (pick) payload.cardIds = [pick.c.id]
    return
}
if (skillId_pick === 'xiahouba_huijia_discard') {
    // 回驾未命中弃两2张手牌：弃最低价值的两张，保留桃闪
    const need = Math.max(1, Number(ctx.count ?? 2) || 2)
    payload.cardIds = [...pool].sort((a, b) => keepValue(a, self) - keepValue(b, self)).slice(0, need).map(c => c.id)
    return
}// 厚德弃牌（谋诸葛瑾）：优先弃敌人的牌（红杀/黑锦囊使用者），否则弃己方最低价值非防御牌
if (skillId_pick === 'zhugejin_mou_houde_pay' && candidates.length > 0) {
    const userIdx = Number((ctx as any).zhugejin_mou_houde_userIndex ?? -1)
    const hdUser = state.generals[userIdx]
    const allPool: Card[] = []
    for (const g of state.generals) {
        for (const c of [...g.hand, ...equippedCards(g)]) {
            if (candidates.includes(c.id) && !allPool.some((o) => o.id === c.id)) allPool.push(c)
        }
    }
    if (allPool.length > 0) {
        const userIds = new Set(hdUser ? [...hdUser.hand, ...equippedCards(hdUser)].map((c) => c.id) : [])
        const userCards = allPool.filter((c) => userIds.has(c.id))
        const ownCards = allPool.filter((c) => !userIds.has(c.id))
        const poolUse = hdUser && hdUser.faction !== self.faction && userCards.length > 0
            ? userCards
            : ownCards.length > 0 ? ownCards : userCards
        const defense = (c: Card) => isDodge(c) || isPeach(c) || c.name === TrickCardName.NEGATE
        const p = [...poolUse].sort((a, b) =>
            Number(defense(a)) - Number(defense(b)) || keepValue(a, self) - keepValue(b, self))[0]
        if (p) { payload.cardIds = [p.id]; return }
    }
}
// 讨州交牌（谋诸葛瑾）：队友给出足量手牌换双方各摸一张；敌方尽量不给牌触发加伤
if (skillId_pick === 'zhugejin_mou_taozhou_pick') {
    const tzOwner = state.generals.find((g) => (g as any).taozhouNumber !== undefined)
    const allyOfOwner = !!tzOwner && tzOwner.faction === self.faction
    if (allyOfOwner && pool.length > 0) {
        const maxN = Math.min(3, Number((ctx as any).count ?? 3) || 3, pool.length)
        payload.cardIds = [...pool].sort((a, b) => keepValue(a, self) - keepValue(b, self))
            .slice(0, maxN).map((c) => c.id)
    } else {
        payload.cardIds = []
    }
    return
}
// 挟征置顶（司马昭）：为己方时若手里有【杀】优先置顶【杀】以配合【兵临城下】打伤害；
// 作为敌方被选中时避免把【杀】送给对方，优先置顶非【杀】废牌。
if (skillId_pick === 'simazhao_xiezheng_place' && pool.length > 0) {
    const xzpOwner = state.generals[Number((ctx as any).simazhao_xiezheng_ownerIdx ?? -1)]
    const xzpFriend = !!xzpOwner?.alive && !isEnemy(state, xzpOwner, playerId)
    const xzpSlashes = pool.filter((c) => isSlash(c))
    const xzpPick = xzpFriend
        ? (xzpSlashes.length > 0
            ? [...xzpSlashes].sort((a, b) => keepValue(a, self) - keepValue(b, self))[0]
            : [...pool].sort((a, b) => keepValue(a, self) - keepValue(b, self))[0])
        : [...(pool.filter((c) => !isSlash(c)).length > 0 ? pool.filter((c) => !isSlash(c)) : pool)]
            .sort((a, b) => keepValue(a, self) - keepValue(b, self))[0]
    if (xzpPick) { payload.cardIds = [xzpPick.id]; return }
}
// 烈节（卫兹）：弃至多三张并摸等量，然后按弃置的红色牌数拆伤害来源。
// 伤害来源还有牌时优先弃低价值红牌（凑红牌数），避免为了拆一张牌折掉桃/闪；无来源时才纯换废牌。
if (skillId_pick === 'weizi_liejie_pick' && pool.length > 0) {
    const wlAttIdx = Number((ctx as any).weizi_liejie_attackerIndex ?? -1)
    const wlAtt = state.generals[wlAttIdx]
    const wlCanStrip = !!wlAtt?.alive && (wlAtt.hand.length + equippedCards(wlAtt).length) > 0
    const wlRed = (c: Card) => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND
    const wlKeep = (c: Card) => keepValue(c, self)
    const wlSorted = [...pool].sort((a, b) => {
        const ca = wlKeep(a) - (wlCanStrip && wlRed(a) ? 55 : 0)
        const cb = wlKeep(b) - (wlCanStrip && wlRed(b) ? 55 : 0)
        return ca - cb
    })
    const wlMax = Math.min(3, pool.length)
    const wlWanted = wlSorted.filter((c) => wlKeep(c) <= 60
        || (wlCanStrip && wlRed(c) && wlKeep(c) <= 80 && !isPeach(c) && !isDodge(c)))
        .slice(0, wlMax)
    const wlPick = wlWanted.length > 0 ? wlWanted : [wlSorted[0]]
    payload.cardIds = wlPick.map((c) => c.id)
    return
}
// 烈节·拆来源（卫兹）：至多弃伤害来源 X 张牌，优先拆其高价值牌/装备（不是先弃废牌）。
if (skillId_pick === 'weizi_liejie_attacker') {
    const wlAtt = state.generals[Number((ctx as any).weizi_liejie_attackerIndex ?? -1)]
    const wlCands = (ctx.candidateCardIds as string[] | undefined) ?? []
    const wlAttEquip = wlAtt ? equippedCards(wlAtt) : []
    const wlAttPool = wlAtt
        ? [...wlAtt.hand, ...wlAttEquip].filter((c) => wlCands.includes(c.id))
        : []
    if (wlAttPool.length > 0) {
        const wlRed = Math.max(1, Number((ctx as any).weizi_liejie_red ?? pickCount ?? 1))
        const wlTake = Math.min(wlRed, wlAttPool.length)
        const wlEp = new Set(wlAttEquip.map((c) => c.id))
        const wlPick = [...wlAttPool].sort((a, b) => {
            const ai = wlEp.has(a.id) ? equipCardValue(a) + 40 : keepValue(a, wlAtt!)
            const bi = wlEp.has(b.id) ? equipCardValue(b) + 40 : keepValue(b, wlAtt!)
            return bi - ai
        }).slice(0, wlTake)
        if (wlPick.length > 0) { payload.cardIds = wlPick.map((c) => c.id); return }
    }
}
// 救陷重铸（陈泰）：优先重铸非防御冗余牌，保留闪/桃/无懈与续决斗的杀
if (skillId_pick === 'chentai_jiuxian_pick' && pool.length > 0) {
    const need = Number((ctx as any).chentai_jiuxian_count ?? pickCount ?? 1)
    const defense = (c: Card) => isDodge(c) || isPeach(c) || c.name === TrickCardName.NEGATE
    const ordered = [...pool].sort((a, b) =>
        Number(defense(a)) - Number(defense(b)) || keepValue(a, self) - keepValue(b, self))
    payload.cardIds = ordered.slice(0, Math.max(1, Math.min(need, ordered.length))).map((c) => c.id)
    return
}
// 暝眩交牌（谋杨婉）：交最低价值的一张，保留防御牌
if (skillId_pick === 'yangwan_mou_mingxuan_give' && pool.length > 0) {
    const p = [...pool].sort((a, b) => keepValue(a, self) - keepValue(b, self))[0]
    if (p) { payload.cardIds = [p.id]; return }
}
// 陷仇弃牌（谋杨婉）：配合卖血/借刀时弃最低价值的一张
if (skillId_pick === 'yangwan_mou_xianchou_discard' && pool.length > 0) {
    const p = [...pool].sort((a, b) => keepValue(a, self) - keepValue(b, self))[0]
    if (p) { payload.cardIds = [p.id]; return }
}
// 离魂（界貂蝉）：阶段结束交还 X 张牌，交还价值最低的 X 张，保留防御/关键牌
if (skillId_pick === 'diaochan_jie_lihun_return') {
    const debt = Math.max(0, ((ctx as any).lihun_debt as number | undefined) ?? 0)
    const picks = lowestValueCards(pool, debt)
    if (picks.length > 0) payload.cardIds = picks
    return
}
// 神魅弃牌（神貂蝉）：优先保证弃牌含♥/♠并控制数量优势，多弃一张低价值牌凑“其弃牌≤我”
if (skillId_pick === 'diaochan_shen_shenmei_my_pick' && pool.length > 0) {
    const hs = pool.filter((c) => c.suit === CardSuit.HEART || c.suit === CardSuit.SPADE)
        .sort((a, b) => keepValue(a, self) - keepValue(b, self))[0]
    const sorted = [...pool].sort((a, b) => keepValue(a, self) - keepValue(b, self))
    const picks: Card[] = []
    if (hs) picks.push(hs)
    else picks.push(sorted[0])
    if (sorted.length > 1 && picks.length < 2) picks.push(sorted.find((c) => c.id !== picks[0].id)!)
    payload.cardIds = picks.filter(Boolean).map((c) => c.id)
    return
}
// 神魅对方弃牌：欠债对象是敌人时至少多弃一张，避免落入“其弃牌不大于你”
if (skillId_pick === 'diaochan_shen_shenmei_his_pick') {
    const ownerIdx = Number((ctx as any).diaochan_shen_shenmei_owner ?? -1)
    const owner = state.generals[ownerIdx]
    const mySuits = ((ctx as any).diaochan_shen_shenmei_mySuits as string[] | undefined) ?? []
    if (owner?.alive && self && owner.faction !== self.faction) {
        const n = Math.min(pool.length, mySuits.length + 1)
        payload.cardIds = [...pool].sort((a, b) => keepValue(a, self) - keepValue(b, self))
            .slice(0, n).map((c) => c.id)
    } else {
        payload.cardIds = []
    }
    return
}
// 谮毁给牌（界孙鲁班）：被迫交牌时交最低价值的一张，保留防御核心
if (skillId_pick === 'sunluban_jie_zengling_give' && pool.length > 0) {
    const p = [...pool].sort((a, b) => keepValue(a, self) - keepValue(b, self))[0]
    if (p) { payload.cardIds = [p.id]; return }
}
// 骄矜弃装备（界孙鲁班）：优先弃价值最低的装备，尽量保留其他装备
if (skillId_pick === 'sunluban_jie_jiaojin_pick' && pool.length > 0) {
    const p = [...pool].sort((a, b) => keepValue(a, self) - keepValue(b, self))[0]
    if (p) { payload.cardIds = [p.id]; return }
}
// 育贤选牌（徐馨）：覆盖更多不同花色，每色优先保留低价值牌展示
if (skillId_pick === 'xuxin_yuxian' && pool.length > 0) {
    const bySuit = new Map<string, Card>()
    for (const c of [...pool].sort((a, b) => keepValue(a, self) - keepValue(b, self))) {
        if (!bySuit.has(String(c.suit))) bySuit.set(String(c.suit), c)
        if (bySuit.size >= 4) break
    }
    payload.cardIds = [...bySuit.values()].slice(0, 4).map((c) => c.id)
    return
}
// 切谏选牌（屈晃）：拆敌人优先价值最高的装备/手牌；拆己方只弃最低价值牌
if (skillId_pick === 'quhuang_qiejian_pick' && pool.length > 0) {
    const qjHolder = state.generals[Number((ctx as any).areaOwnerIndex ?? -1)]
    const qjFoe = !!qjHolder && isEnemy(state, qjHolder, playerId)
    if (qjFoe) {
        // 拆敌方：装备按保留价值从高到低取；无装备时手牌也取最高价值的一张，
        // 不再复用己方“最低价值”口径把敌方的桃/防具留下来。
        const qjEquip = [...pool].filter((c) => c.category === CardCategory.EQUIPMENT)
            .sort((a, b) => equipCardValue(b) - equipCardValue(a) || keepValue(b, qjHolder) - keepValue(a, qjHolder))[0]
        if (qjEquip) { payload.cardIds = [qjEquip.id]; return }
        const qjHigh = [...pool].sort((a, b) => keepValue(b, qjHolder) - keepValue(a, qjHolder))[0]
        if (qjHigh) { payload.cardIds = [qjHigh.id]; return }
    }
    const low = lowestValueCards(pool, 1)
    if (low.length > 0) { payload.cardIds = low; return }
}
// 谦吞展示（司马昭）：目标只展示一张最低价值牌，降低对方获胜所得
if (skillId_pick === 'simazhao_qiantun_reveal' && pool.length > 0) {
    const p = [...pool].sort((a, b) => keepValue(a, self) - keepValue(b, self))[0]
    if (p) { payload.cardIds = [p.id]; return }
}
// 谦吞拼点（司马昭）：主动方用点数最大的牌提高拼赢概率；目标只能从展示牌中取最大点数
if ((skillId_pick === 'simazhao_qiantun_own' || skillId_pick === 'simazhao_qiantun_target_pick') && pool.length > 0) {
    const p = [...pool].sort((a, b) => b.value - a.value || keepValue(a, self) - keepValue(b, self))[0]
    if (p) { payload.cardIds = [p.id]; return }
}
// 威肆扣置（司马昭）：目标保留一张【杀】应对决斗，其余手牌扣出防止被夺
if (skillId_pick === 'simazhao_weisi_pick' && pool.length > 0) {
    const slash = pool.find((c) => isSlash(c))
    const keepId = slash?.id
    const picks = pool.filter((c) => c.id !== keepId).map((c) => c.id)
    if (picks.length > 0) payload.cardIds = picks
    else payload.cardIds = []
    return
}
// 寅谋（谋庞统）：阳态给队友挑价值最高的牌，阴态给敌人挑最低价值牌（重点不在送好牌）
if (skillId_pick === 'pangtong_mou_yinmou' && String((ctx as any).pangtong_mou_yinmou_stage ?? '') === 'pick_card' && pool.length > 0) {
    const owner = state.generals[Number((ctx as any).pangtong_mou_yinmou_owner ?? targetIndex)] ?? self
    const yang = owner.pangtongMouYinmouYang !== false
    const ranked = [...pool].sort((a, b) => keepValue(b, self) - keepValue(a, self))
    const p = yang ? ranked[0] : ranked[ranked.length - 1]
    if (p) { payload.cardIds = [p.id]; return }
}
// 宏策（谋庞统）：选项1弃半数手牌换伤害牌、选项2重铸一张，均挑最低价值牌/废牌
if (skillId_pick === 'pangtong_mou_hongce' && pool.length > 0) {
    const hcStage = String((ctx as any).pangtong_mou_hongce_stage ?? '')
    if (hcStage === 'option1_pick' || hcStage === 'option2_recast') {
        const n = Math.max(1, Number((ctx as any).count ?? (ctx as any).minCount ?? 1))
        payload.cardIds = lowestValueCards(pool, Math.min(n, pool.length))
        return
    }
}
// 理贤（谋黄月英）：转化用最低价值牌，保留闪/桃/无懈等防御牌
if (skillId_pick === 'huangyueying_mou_lixian_pick' && pool.length > 0) {
    const p = [...pool].sort((a, b) => keepValue(a, self) - keepValue(b, self))[0]
    if (p) { payload.cardIds = [p.id]; return }
}
// 并才（谋黄月英）：优先重铸无法使用的废锦囊给理贤补牌名，其次最低价值非防御牌
if (skillId_pick === 'huangyueying_mou_bingcai_pick' && pool.length > 0) {
    const tricks = pool.filter((c) => c.category === CardCategory.TRICK)
    const base = tricks.length > 0 ? tricks : pool
    const p = [...base].sort((a, b) =>
        ((isDodge(a) || isPeach(a) || a.name === TrickCardName.NEGATE) ? 1 : 0)
        - ((isDodge(b) || isPeach(b) || b.name === TrickCardName.NEGATE) ? 1 : 0)
        || keepValue(a, self) - keepValue(b, self))[0]
    if (p) { payload.cardIds = [p.id]; return }
}
// 泽光（董予安）：重铸三张，优先多余装备/重复牌/废锦囊，保留闪桃无懈
if (skillId_pick === 'dongyuan_zeguang_pick' && pool.length > 0) {
    const ranked = [...pool].sort((a, b) =>
        keepValue(a, self) - keepValue(b, self))
    payload.cardIds = ranked.slice(0, Math.min(3, ranked.length)).map((c) => c.id)
    return
}
// 守玺（界曹节）：只需弃置一张伤害牌触发反伤，优先最低价值伤害牌；不强求与来袭牌同名
if (skillId_pick === 'caojie_jie_shouxi_pick' && pool.length > 0) {
    const dmgPool = pool.filter((c) => isDamageCard(c))
    if (dmgPool.length > 0) {
        const pick = [...dmgPool].sort((a, b) =>
            ((isPeach(a) || isDodge(a) || a.name === TrickCardName.NEGATE) ? 1 : 0)
            - ((isPeach(b) || isDodge(b) || b.name === TrickCardName.NEGATE) ? 1 : 0)
            || keepValue(a, self) - keepValue(b, self))[0]
        payload.cardIds = [pick.id]
        return
    }
    payload.action = 'decline'
    return
}
// 双雄（界颜良文丑）：弃牌颜色决定本回合可当【决斗】的牌色——弃少数色，留下更多异色牌当决斗
if (skillId_pick === 'yanliang_shuangxiong_discard' && pool.length > 0) {
    const reds = pool.filter((c) => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND)
    const blacks = pool.filter((c) => c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB)
    let discardPool = pool
    if (reds.length > 0 && blacks.length > 0) {
        // 弃红 → 留黑当决斗；弃黑 → 留红当决斗；看哪种异色余量更多
        if (blacks.length > reds.length) discardPool = reds
        else if (reds.length > blacks.length) discardPool = blacks
        else discardPool = [...pool].sort((a, b) => keepValue(a) - keepValue(b)).slice(0, 1)
    }
    payload.cardIds = lowestValueCards(discardPool, 1)
    return
}
// 谗逆（SP严夫人）：交给队友低价值牌，至多 3 张且至少留 1 张保命牌
if (skillId_pick === 'yanfuren_sp_channi_pick') {
    const n = Math.min(pool.length, Math.max(1, Math.min(3, pool.length - 1)))
    if (n > 0) payload.cardIds = lowestValueCards(pool, n)
    return
}
// 镇军（界于禁）：自己弃牌抵消敌方摸牌，优先丢低价值/非防御的牌
// 惊惧（曹芳）：优先移走敌人的蓄谋牌，其次才是判定区延时牌；
// 响应链（闪/桃酒）候选来自所有其他角色，按同一口径挑来源。
if (skillId_pick === 'caofang_jingju_pick') {
    const cjMode = ctx.caofang_jingju_response_mode as string | undefined
    if (cjMode) {
        const cjPick = pickCaofangJingjuResponseCard(state, targetIndex, playerId,
            cjMode === 'peach' ? 'peach' : 'dodge', candidates)
        if (cjPick) payload.cardIds = [cjPick.cardId]
        else if (candidates[0]) payload.cardIds = [candidates[0]]
        return
    }
    const cjIdx = ctx.caofang_jingju_targetIndex as number | undefined
    const cjTarget = cjIdx !== undefined ? state.generals[cjIdx] : undefined
    const cjXumou = (cjTarget?.xumouCards ?? []).filter((c) => candidates.includes(c.id))
        .sort((a, b) => keepValue(b, cjTarget) - keepValue(a, cjTarget))[0]
    const cjJudgeDanger = (c: Card) => c.name === TrickCardName.LIGHTNING ? 80
        : c.name === TrickCardName.OVERINDULGENCE ? 60
            : c.name === TrickCardName.SUPPLY_SHORTAGE ? 45 : 20
    const cjJudge = (cjTarget?.judgeZone ?? []).filter((c) => candidates.includes(c.id))
        .sort((a, b) => cjJudgeDanger(b) - cjJudgeDanger(a))[0]
    const cjPick = cjXumou ?? cjJudge
    if (cjPick) payload.cardIds = [cjPick.id]
    return
}
// 灵犀（曹宪）：薄置“翼”牌，优先低价值；尽量保留防御牌与不少于两张手牌，同分时补新花色
if (skillId_pick === 'caoxian_lingxi_pick') {
    const cxOwner = state.generals[Number(ctx.caoxian_lingxi_owner ?? -1)] ?? self
    const cxWant = Math.min(pickCount, Math.max(0, pool.length - 2))
    if (cxWant <= 0) {
        payload.action = 'decline'
        return
    }
    const cxSuits = new Set<string>((cxOwner.caoxianYiCards ?? []).map(c => c.suit).filter(s => s && s !== CardSuit.NONE))
    const cxRemaining = [...pool].sort((a, b) => {
        const av = keepValue(a, self)
        const bv = keepValue(b, self)
        if (av !== bv) return av - bv
        return String(a.id).localeCompare(String(b.id))
    })
    const cxPicked: Card[] = []
    const cxSeenSuits = new Set(cxSuits)
    while (cxPicked.length < cxWant && cxRemaining.length > 0) {
        const minV = keepValue(cxRemaining[0], self)
        let idx = cxRemaining.findIndex(c =>
            keepValue(c, self) <= minV + 2 && c.suit && c.suit !== CardSuit.NONE && !cxSeenSuits.has(c.suit))
        if (idx < 0) idx = 0
        const [c] = cxRemaining.splice(idx, 1)
        if (!c) break
        cxPicked.push(c)
        if (c.suit && c.suit !== CardSuit.NONE) cxSeenSuits.add(c.suit)
    }
    if (cxPicked.length > 0) payload.cardIds = cxPicked.map(c => c.id)
    else payload.action = 'decline'
    return
}
// 狞恶（界典韦）：优先拆敌方关键装备（武器/防具/+1马）或判定区兵粮/乐不思蜀
if (skillId_pick === 'caofang_weizhui_pick') {
    const wzHostIdx = Number(ctx.caofang_weizhui_host_index ?? -1)
    const wzHost = state.generals[wzHostIdx]
    const wzAlly = !!wzHost && !isEnemy(state, wzHost, playerId)
    const wzBlackPool = pool.filter((c) => c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB)
    const wzWanted = (wzAlly ? wzBlackPool : wzBlackPool.filter((c) =>
        !isPeach(c) && !isDodge(c) && c.name !== TrickCardName.NEGATE))
    const wzPick = [...(wzWanted.length > 0 ? wzWanted : wzBlackPool)]
        .sort((a, b) => keepValue(a) - keepValue(b))[0] ?? pool[0]
    if (wzPick) payload.cardIds = [wzPick.id]
    return
}
if (skillId_pick === 'dianwei_jie_ninge_pick') {
    const ngTarget = state.generals[Number((ctx as any).dianwei_jie_ninge_targetIndex ?? -1)]
    const ngJudge = new Set((ngTarget?.judgeZone ?? []).map((c) => c.id))
    const ngWeapon = new Set([ngTarget?.equip?.weapon?.id].filter(Boolean))
    const ngArmor = new Set([ngTarget?.equip?.armor?.id].filter(Boolean))
    const ngPlus = new Set([ngTarget?.equip?.plus_horse?.id].filter(Boolean))
    const ngPool = [
        ...['weapon', 'armor', 'plus_horse', 'minus_horse', 'treasure']
            .map((s) => ngTarget?.equip?.[s as keyof typeof ngTarget.equip]).filter(Boolean),
        ...(ngTarget?.judgeZone ?? []),
    ].filter((c: any) => candidates.includes(c.id))
    const ngScore = (c: any) => {
        if (ngJudge.has(c.id)) return 90
        if (ngWeapon.has(c.id)) return 80
        if (ngArmor.has(c.id)) return 70
        if (ngPlus.has(c.id)) return 65
        return 40
    }
    const ngPick = [...ngPool].sort((a: any, b: any) => ngScore(b) - ngScore(a))[0]
    if (ngPick) payload.cardIds = [ngPick.id]
    return
}
// 佛宗（笮融）：将超出 7 张的手牌置于武将牌上，优先放置低价值/易被替代的牌
if (skillId_pick === 'zerong_fozong_place') {
    const zfCount = Math.min(pickCount, pool.length)
    const zfPick = [...pool]
        .sort((a, b) => keepValue(a, self) - keepValue(b, self) || a.id.localeCompare(b.id))
        .slice(0, Math.max(1, zfCount))
    if (zfPick.length > 0) payload.cardIds = zfPick.map((c) => c.id)
    return
}
// 绮胄（势贺齐）：敌方目标优先标【杀】触发下次摸牌并弃掉其杀，其次标最高价值牌；己方只标低价值废牌
if (skillId_pick === 'heqi_shi_qizhou_pick') {
    const qzTarget = state.generals[Number(ctx.heqi_shi_qizhou_target ?? -1)]
    const qzCands = (ctx.candidateCardIds as string[]) ?? []
    const qzPool = (qzTarget?.hand ?? []).filter((c) => qzCands.length === 0 || qzCands.includes(c.id))
    if (qzTarget?.alive && qzPool.length > 0) {
        const qzFoe = isEnemy(state, qzTarget, playerId)
        const qzPick = [...qzPool].sort((a, b) => {
            if (qzFoe) {
                return Number(isSlash(b)) - Number(isSlash(a))
                    || keepValue(b) - keepValue(a) || a.id.localeCompare(b.id)
            }
            return keepValue(a) - keepValue(b) || a.id.localeCompare(b.id)
        })[0]
        if (qzPick) payload.cardIds = [qzPick.id]
    }
    return
}
// 诛宦（何进）：受到伤害后自选弃置 X 张牌，优先丢低价值牌
if (skillId_pick === 'hejin_zhuhuan_discard') {
    const hjNeed = Math.min(Number(ctx.hejin_zhuhuan_x ?? pickCount), pool.length)
    const hjPick = [...pool]
        .sort((a, b) => keepValue(a, self) - keepValue(b, self) || a.id.localeCompare(b.id))
        .slice(0, Math.max(1, hjNeed))
    if (hjPick.length > 0) payload.cardIds = hjPick.map((c) => c.id)
    return
}
// 备诛（孙峻）：弃牌项优先丢废牌（保留桃/闪/无懈等高价值牌）
if (skillId_pick === 'sunjun_beizhu_discard') {
    const bzCount = Math.min(Number(ctx.sunjun_beizhu_count ?? pickCount), pool.length)
    const bzPick = [...pool]
        .sort((a, b) => keepValue(a, self) - keepValue(b, self) || a.id.localeCompare(b.id))
        .slice(0, Math.max(1, bzCount))
    if (bzPick.length > 0) payload.cardIds = bzPick.map((c) => c.id)
    return
}
// 安恤（界步练师）：选牌时敌人优先拿防御坐骑/防具/武器/进攻坐骑再拿高价值手牌；队友拿最高价值牌帮其补牌
if (skillId_pick === 'bulianshi_anxu_pick') {
    const axTargets = (ctx.bulianshi_anxu_pick_targets as number[] | undefined) ?? []
    const axStage = Number(ctx.bulianshi_anxu_pick_stage ?? 0)
    const axVictim = state.generals[axTargets[axStage] ?? -1]
    const axCands = (ctx.candidateCardIds as string[] | undefined) ?? []
    if (axVictim?.alive) {
        const axPool = [...axVictim.hand, ...equippedCards(axVictim)].filter((c) => axCands.includes(c.id))
        const axEquipScore = (c: Card) => {
            for (const [slot, eq] of Object.entries(axVictim.equip)) {
                if (eq?.id !== c.id) continue
                if (slot === 'plusHorse') return 50
                if (slot === 'armor') return 40
                if (slot === 'weapon') return 30
                if (slot === 'minusHorse') return 20
                if (slot === 'treasure') return 10
            }
            return 0
        }
        const axFoe = isEnemy(state, axVictim, playerId)
        const axPick = [...axPool].sort((a, b) => {
            if (axFoe) return axEquipScore(b) - axEquipScore(a) || keepValue(b, self) - keepValue(a, self) || a.id.localeCompare(b.id)
            return keepValue(b, self) - keepValue(a, self) || a.id.localeCompare(b.id)
        })[0]
        if (axPick) payload.cardIds = [axPick.id]
    }
    return
}
if (skillId_pick === 'yujin_jie_zhenjun_selfDiscard') {
    const zjPick = [...pool]
        .sort((a, b) => keepValue(a, self) - keepValue(b, self) || a.id.localeCompare(b.id))
        .slice(0, Math.min(pickCount, pool.length))
    if (zjPick.length > 0) payload.cardIds = zjPick.map((c) => c.id)
    return
}
if (skillId_pick === 'yujin_jie_zhenjun_discard') {
    // 镇军：由发动者选目标区域牌——优先弃置目标明牌装备（价值高的先拆），不足再选手牌
    const zjOwner = state.generals[Number((ctx as any).areaOwnerIndex ?? -1)]
    if (!zjOwner?.alive) return
    const zjCandIds = candidates.length > 0
        ? candidates
        : [...zjOwner.hand, ...equippedCards(zjOwner)].map((c) => c.id)
    const zjEquips = equippedCards(zjOwner)
        .filter((c) => zjCandIds.includes(c.id))
        .sort((a, b) => keepValue(b, zjOwner) - keepValue(a, zjOwner) || a.id.localeCompare(b.id))
    const zjHands = zjOwner.hand
        .filter((c) => zjCandIds.includes(c.id))
        .sort((a, b) => keepValue(b, zjOwner) - keepValue(a, zjOwner) || a.id.localeCompare(b.id))
    const zjPick = [...zjEquips, ...zjHands].slice(0, Math.max(1, Math.min(pickCount, zjCandIds.length)))
    if (zjPick.length > 0) payload.cardIds = zjPick.map((c) => c.id)
    return
}
// 强识（界张松）：展示观看目标手牌中与张松自己手牌类别最合拍的一张（同类别牌越多越好）
if (skillId_pick === 'zhangsong_qiangshi') {
    const qsVictim = state.generals[(ctx.zhangsong_qiangshi_victimIndex as number) ?? -1]
    if (!qsVictim?.alive || qsVictim.hand.length === 0) {
        payload.action = 'decline'
        return
    }
    const qsPool = qsVictim.hand.filter((c) => candidates.length === 0 || candidates.includes(c.id))
    const qsCategoryOwn = (cat: any) => self.hand.filter((c) => c.category === cat).length
    const qsPick = [...qsPool]
        .sort((a, b) => qsCategoryOwn(b.category) - qsCategoryOwn(a.category)
            || keepValue(b, qsVictim) - keepValue(a, qsVictim) || a.id.localeCompare(b.id))[0]
    if (qsPick) payload.cardIds = [qsPick.id]
    else payload.action = 'decline'
    return
}
// 陈情（SP蔡文姬）：救己方/自己时尽量凑四花色；敌方濒死时只当过牌，尽量避开四花色齐全免得救活敌人
if (skillId_pick === 'caiwenji_sp_chenqing_discard') {
    const dying = state.generals[Number(ctx.caiwenji_sp_chenqing_dyingIndex ?? -1)]
    const wantSave = !dying || !isEnemy(state, dying, self.playerId)
    const cnt = Math.min(pickCount, pool.length)
    if (cnt <= 0) return
    const sorted = [...pool].sort((a, b) => keepValue(a, self) - keepValue(b, self))
    if (wantSave) {
        const chosen: Card[] = []
        for (const suit of [CardSuit.SPADE, CardSuit.HEART, CardSuit.CLUB, CardSuit.DIAMOND]) {
            if (chosen.length >= cnt) break
            const pick = sorted.find((c) => c.suit === suit && !chosen.some(x => x.id === c.id))
            if (pick) chosen.push(pick)
        }
        for (const c of sorted) {
            if (chosen.length >= cnt) break
            if (!chosen.some(x => x.id === c.id)) chosen.push(c)
        }
        payload.cardIds = chosen.map(c => c.id)
        return
    }
    let chosen = lowestValueCards(pool, cnt)
        .map((id) => pool.find(c => c.id === id))
        .filter((c): c is Card => !!c)
    if (cnt >= 4 && new Set(chosen.map(c => c.suit)).size === chosen.length) {
        // 找一对同花色牌替换进去，避免四花色齐救回敌人
        let pair: Card[] | null = null
        for (const suit of [CardSuit.SPADE, CardSuit.HEART, CardSuit.CLUB, CardSuit.DIAMOND]) {
            const same = sorted.filter(c => c.suit === suit)
            if (same.length >= 2) {
                const p = same.slice(0, 2)
                if (!pair || keepValue(p[0], self) + keepValue(p[1], self)
                    < keepValue(pair[0], self) + keepValue(pair[1], self)) pair = p
            }
        }
        if (pair) {
            const rest = sorted.filter(c => !pair.some(p => p.id === c.id)).slice(0, Math.max(0, cnt - 2))
            chosen = [...pair, ...rest]
        }
    }
    payload.cardIds = chosen.map(c => c.id)
    return
}
// 默识（SP蔡文姬）：把最低价值的牌转化；复制【杀】且敌方有仁王盾时优先用红牌突破防具
if (skillId_pick === 'caiwenji_sp_moshi') {
    const moshiName = String(ctx.caiwenji_sp_moshi_name ?? '')
    const sorted = [...pool].sort((a, b) => keepValue(a, self) - keepValue(b, self))
    if (sorted.length === 0) return
    const hasNioh = moshiName === BasicCardName.ATTACK
        && state.generals.some(g => g.alive && isEnemy(state, g, self.playerId)
            && Object.values(g.equip ?? {}).some(e => e?.name === EquipmentCardName.NIOH_SHIELD))
    const pick = hasNioh
        ? (sorted.find(c => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND) ?? sorted[0])
        : sorted[0]
    payload.cardIds = [pick.id]
    return
}
// 缮甲（曹纯）：优先弃装备拿满三项加成；非弃不可时只弃同一类非装备（保另一项），不把基本/锦囊混着弃
if (skillId_pick === 'caochun_shanjia') {
    const cnt = Math.min(pickCount, pool.length)
    if (cnt <= 0) return
    const sorted = [...pool].sort((a, b) => keepValue(a, self) - keepValue(b, self))
    const equips = sorted.filter(c => c.category === CardCategory.EQUIPMENT).slice(0, cnt)
    let rest: Card[] = []
    const remain = cnt - equips.length
    if (remain > 0) {
        const nonEquip = sorted.filter(c => c.category !== CardCategory.EQUIPMENT)
        const basics = nonEquip.filter(c => c.category === CardCategory.BASIC)
        const tricks = nonEquip.filter(c => c.category === CardCategory.TRICK)
        if (tricks.length >= remain) rest = tricks.slice(0, remain)
        else if (basics.length >= remain) rest = basics.slice(0, remain)
        else rest = nonEquip.slice(0, remain)
    }
    const chosen = [...equips, ...rest]
    if (chosen.length > 0) payload.cardIds = chosen.map(c => c.id)
    return
}
// ☆沙舞（来莺儿）：弃两张手牌优先非防御牌，保留桃/闪/无懈
if (skillId_pick === 'laiyinger_shawu_pick') {
    const swRank = (c: Card) => (isPeach(c) || isDodge(c) || c.name === TrickCardName.NEGATE ? 1000 : 0)
        + keepValue(c, self)
    const swPick = [...pool].sort((a, b) => swRank(a) - swRank(b) || a.id.localeCompare(b.id))
        .slice(0, Math.min(2, pool.length))
    if (swPick.length > 0) payload.cardIds = swPick.map(c => c.id)
    return
}
// 礼赂（曹嵩）：给牌选非防御低价值牌；能多给一张触发「大于上次」涨上限时适当多给，但不硬塞防御牌
if (skillId_pick === 'caosong_lilu_pick') {
    const llIsDef = (c: Card) => isPeach(c) || isDodge(c) || c.name === TrickCardName.NEGATE
    const llNonDef = [...pool].filter(c => !llIsDef(c)).sort((a, b) => keepValue(a, self) - keepValue(b, self))
    const llSortedAll = [...pool].sort((a, b) => keepValue(a, self) - keepValue(b, self))
    const llLast = self.caosongLiluLastGiven ?? 0
    const llWant = Math.min(pool.length, llLast + 1)
    let llPick: Card[]
    if (llNonDef.length > 0) {
        const llCount = llNonDef.length >= llWant ? llWant : 1
        llPick = llNonDef.slice(0, llCount)
    } else {
        llPick = llSortedAll.slice(0, 1)
    }
    if (llPick.length > 0) payload.cardIds = llPick.map(c => c.id)
    return
}
// 晖云（胡班）：目标选择是否使用展示牌/手牌——能合法使用才用，优先输出牌；桃满血、闪/无懈不用
if (skillId_pick === 'huban_huiyun_use') {
    const hyUsable = pool.filter(c => {
        if (c.name === BasicCardName.DODGE || c.name === TrickCardName.NEGATE) return false
        if (c.name === BasicCardName.PEACH) return self.hp < self.maxHp
        return true
    })
    const hyScore = (c: Card) => {
        if (c.category === CardCategory.BASIC && isSlash(c)) return 60
        if (c.category === CardCategory.TRICK && ([
            TrickCardName.DUEL, TrickCardName.FIRE_ATTACK, TrickCardName.BARBARIANS,
            TrickCardName.ARROWS, TrickCardName.DRAW_TWO, TrickCardName.STEAL, TrickCardName.DISMANTLE,
        ] as string[]).includes(c.name)) return 50
        if (c.category === CardCategory.TRICK) return 35
        if (c.category === CardCategory.EQUIPMENT) return 30
        if (c.name === BasicCardName.PEACH) return 20
        if (c.name === BasicCardName.WINE) return 15
        return 10
    }
    const hyPick = [...hyUsable].sort((a, b) => hyScore(b) - hyScore(a)
        || keepValue(a, self) - keepValue(b, self) || a.id.localeCompare(b.id))[0]
    if (hyPick) payload.cardIds = [hyPick.id]
    else payload.action = 'decline'
    return
}
// 传舆（胡烈）：素材优先给容易用出去的【杀】或高质量锦囊，闪/桃/无懈留自己
if (skillId_pick === 'hulie_chuanyu_pick') {
    const hlScore = (c: Card): number => {
        if (isSlash(c)) return 92
        if (c.category === CardCategory.TRICK) {
            if (c.name === TrickCardName.NEGATE) return 8
            if ([TrickCardName.DRAW_TWO, TrickCardName.DUEL, TrickCardName.STEAL,
                TrickCardName.DISMANTLE, TrickCardName.FIRE_ATTACK, TrickCardName.BARBARIANS,
                TrickCardName.ARROWS].includes(c.name as any)) return 82
            return c.trickType === TrickType.INSTANT ? 62 : 40
        }
        if (isPeach(c) || isDodge(c)) return 10
        return c.category === CardCategory.BASIC ? 45 : 30
    }
    const hlPick = [...pool].sort((a, b) => hlScore(b) - hlScore(a)
        || keepValue(a, self) - keepValue(b, self) || a.id.localeCompare(b.id))[0]
    if (hlPick) payload.cardIds = [hlPick.id]
    else payload.action = 'decline'
    return
}
// 丰姿（王荣）：弃一张同类型手牌——优先非防御低价值牌，桃/闪/无懈留到最后
if (skillId_pick === 'wangrong_fengzi_pick') {
    const fzSafe = pool.filter((c) => !isPeach(c) && !isDodge(c) && c.name !== TrickCardName.NEGATE)
    const fzPick = [...(fzSafe.length > 0 ? fzSafe : pool)]
        .sort((a, b) => keepValue(a, self) - keepValue(b, self) || a.id.localeCompare(b.id))[0]
    if (fzPick) payload.cardIds = [fzPick.id]
    return
}
// 屯储（李丰）：优先把用不出去的杀/装备/废牌存粮，桃闪无懈保留；不压空手牌，溢出时才存防御
if (skillId_pick === 'lifeng_tunchu') {
    const lfDefense = (c: Card) => isPeach(c) || isDodge(c) || c.name === TrickCardName.NEGATE
    const lfExcess = Math.max(0, self.hand.length - getHandLimit(self, state.generals))
    const lfJunk = pool.filter((c) => !lfDefense(c))
        .filter((c) => c.category === CardCategory.EQUIPMENT || isSlash(c) || keepValue(c, self) <= 68)
        .sort((a, b) => keepValue(a, self) - keepValue(b, self) || a.id.localeCompare(b.id))
    let lfPicks = lfJunk
    if (lfPicks.length === 0 && lfExcess > 0) {
        lfPicks = [...pool].sort((a, b) => keepValue(a, self) - keepValue(b, self)
            || a.id.localeCompare(b.id)).slice(0, lfExcess)
    }
    // 回合外不要把手牌打空：至少留一张
    if (lfPicks.length >= self.hand.length) lfPicks = lfPicks.slice(0, Math.max(0, self.hand.length - 1))
    if (lfPicks.length > 0) payload.cardIds = lfPicks.map((c) => c.id)
    else payload.action = 'decline'
    return
}
// 绝烈（闪孙坚）：被指定目标弃等量牌——尽量凑出不低于对方牌型的牌组，其次少弃高价值牌
if (skillId_pick === 'sunjian_shan_juelie_target_pick') {
    const jlNeed = Math.max(1, Math.min(pickCount, pool.length))
    if (pool.length === 0) { payload.action = 'decline'; return }
    const ownerCat = Number(ctx.sunjian_shan_juelie_myCategory ?? 0)
    let best: Card[] = []
    let bestRank = -Infinity
    const walk = (start: number, picked: Card[]): void => {
        if (picked.length === jlNeed) {
            const cat = pokerCategory(picked)
            const cost = picked.reduce((sum, c) => sum + keepValue(c, self), 0)
            const safe = cat > ownerCat ? 2 : cat === ownerCat ? 1 : 0
            const rank = safe * 100000 - cost
            if (rank > bestRank) { bestRank = rank; best = [...picked] }
            return
        }
        for (let i = start; i < pool.length && pool.length - i >= jlNeed - picked.length; i++) {
            picked.push(pool[i])
            walk(i + 1, picked)
            picked.pop()
        }
    }
    walk(0, [])
    if (best.length > 0) payload.cardIds = best.map((c) => c.id)
    return
}
// 催进（乐就）：弃牌加伤优先弃非防御低价值牌，桃/闪/无懈留到最后
if (skillId_pick === 'lejiu_cuijin_pick') {
    const ljNonDef = pool.filter(c => !isPeach(c) && !isDodge(c) && c.name !== TrickCardName.NEGATE)
    const ljPick = [...(ljNonDef.length > 0 ? ljNonDef : pool)]
        .sort((a, b) => keepValue(a, self) - keepValue(b, self) || a.id.localeCompare(b.id))[0]
    if (ljPick) payload.cardIds = [ljPick.id]
    return
}
// 观微（潘濬）：弃牌代价优先非防御低价值牌，桃/闪/无懈与关键装备不交；无安全牌则放弃
if (skillId_pick === 'panjun_guanwei') {
    const gwSafe = pool.filter(c => !isPeach(c) && !isDodge(c) && c.name !== TrickCardName.NEGATE
        && (c.category !== CardCategory.EQUIPMENT || keepValue(c, self) <= 45))
    if (gwSafe.length === 0) {
        payload.action = 'decline'
        return
    }
    const gwPick = [...gwSafe].sort((a, b) => keepValue(a, self) - keepValue(b, self) || a.id.localeCompare(b.id))[0]
    if (gwPick) payload.cardIds = [gwPick.id]
    return
}
// 龙吟（界关平）：弃牌优先非防御低价值牌，避开竭勇要用的最后一张红牌
if (skillId_pick === 'guanping_jie_longyin_discard') {
    const jlRed = pool.filter(c => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND)
    const jlLastRed = jlRed.length === 1 ? jlRed[0] : undefined
    const jlSafe = pool.filter(c => c.id !== jlLastRed?.id
        && !isPeach(c) && !isDodge(c) && c.name !== TrickCardName.NEGATE)
    const jlPick = [...(jlSafe.length > 0 ? jlSafe : pool)]
        .sort((a, b) => keepValue(a, self) - keepValue(b, self) || a.id.localeCompare(b.id))[0]
    if (jlPick) payload.cardIds = [jlPick.id]
    return
}
// 享乐（界刘禅）：杀的使用者面对敌方刘禅——有可弃的废基本牌就弃掉继续杀，只有桃/闪则让杀无效
if (skillId_pick === 'liushan_jie_xiangle_discard') {
    const xlOwner = state.generals[Number((ctx as any).liushan_jie_targetIndex ?? -1)]
    const xlBasics = pool.filter(c => c.category === CardCategory.BASIC)
    const xlJunk = xlBasics.filter(c => !isPeach(c) && !isDodge(c))
    if (xlOwner?.alive && isEnemy(state, xlOwner, self.playerId) && xlJunk.length > 0) {
        const xlPick = [...xlJunk].sort((a, b) => keepValue(a, self) - keepValue(b, self))[0]
        if (xlPick) payload.cardIds = [xlPick.id]
    } else {
        payload.action = 'decline'
    }
    return
}
// 秉正（董允）：令目标弃一张手牌时由目标本人选择，AI 弃保留价值最低的一张
if (skillId_pick === 'dongyun_bingzheng_pick') {
    const bzPick = lowestValueCards(pool, Math.min(pickCount, pool.length))
    if (bzPick.length > 0) payload.cardIds = bzPick
    return
}
// 据土①（谋刘璋）：只能弃红色牌，优先弃保留价值最低的红色牌（红桃桃/锦囊靠后）
if (skillId_pick === 'liuzhang_mou_jutu_pick') {
    const jtPick = lowestValueCards(pool, Math.min(pickCount, pool.length))
    if (jtPick.length > 0) payload.cardIds = jtPick
    return
}
// 解围②（谋曹仁）：翻回正面后可弃一张牌，弃当前保留价值最低的一张
if (skillId_pick === 'caoren_mou_jiewei_discard') {
    const jwPick = lowestValueCards(pool, 1)
    if (jwPick.length > 0) payload.cardIds = jwPick
    return
}
// 蔽扦（势程普）：被令弃置至体力值时，优先丢冗余低价值牌，保留闪/桃/无懈
if (skillId_pick === 'chengpu_shi_biqian_pick') {
    const bqPick = lowestValueCards(pool, Math.min(pickCount, pool.length))
    if (bqPick.length > 0) payload.cardIds = bqPick
    return
}
// 事尊（SP朱绩）：弃一件装备令牌额外结算，优先弃保留价值最低的装备
if (skillId_pick === 'zhuji_sp_shizun_pick') {
    const szEquip = [...pool].sort((a, b) => keepValue(a, self) - keepValue(b, self))[0]
    if (szEquip) payload.cardIds = [szEquip.id]
    return
}
// 润微（陆郁生）：被令弃一张手牌时，弃保留价值最低的一张
if (skillId_pick === 'luyusheng_runwei_pick') {
    const rwCard = [...pool].sort((a, b) => keepValue(a, self) - keepValue(b, self))[0]
    if (rwCard) payload.cardIds = [rwCard.id]
    return
}
// 狭援（谋于禁）：从自己的手牌中选两张弃置，优先弃保留价值最低的冗余牌进人工选牌结果
if (skillId_pick === 'yujin_mou_xiayuan_cost') {
    const yjCost = [...pool]
        .sort((a, b) => keepValue(a, self) - keepValue(b, self))
        .slice(0, Math.min(pickCount, 2))
    if (yjCost.length === 2) payload.cardIds = yjCost.map(c => c.id)
    return
}
// 龙魂双牌弃置当前回合角色一张牌（神赵云）：从目标手牌/装备区里选一张。
// 目标装备优先拆掉（按装备价值最高者），只剩手牌时选择其保留价值最高的一张。
if (skillId_pick === 'zhaoyun_shen_longhun_discard') {
    const lhTarget = state.generals[Number(ctx.zhaoyun_shen_longhun_discard_targetIndex ?? -1)]
    if (!lhTarget?.alive) return
    const lhPool = [...lhTarget.hand, ...equippedCards(lhTarget)]
        .filter(c => candidates.length === 0 || candidates.includes(c.id))
    if (lhPool.length === 0) return
    const lhEquipIds = new Set(equippedCards(lhTarget).map(c => c.id))
    const lhEquip = lhPool.filter(c => lhEquipIds.has(c.id))
        .sort((a, b) => equipCardValue(b) - equipCardValue(a))
    const lhHand = lhPool.filter(c => !lhEquipIds.has(c.id))
        .sort((a, b) => keepValue(b, lhTarget) - keepValue(a, lhTarget))
    const lhPick = lhEquip[0] ?? lhHand[0]
    if (lhPick) payload.cardIds = [lhPick.id]
    return
}
// 抚驭（族诸葛诞）：选交出的牌——优先最低保留价值的冗余牌，残血留住桃/闪
if (skillId_pick === 'zhugedan_zu_fuyu_give') {
    const fyGive = [...pool].sort((a, b) => keepValue(a, self) - keepValue(b, self))[0]
    if (fyGive) payload.cardIds = [fyGive.id]
    return
}
// 抚驭：从目标区域选获得的牌——若候选中有与交出牌同类别的牌，优先凑齐同类以触发回血/摸牌；否则拿价值最高的
if (skillId_pick === 'zhugedan_zu_fuyu_gain') {
    const fyTarget = state.generals[Number(ctx.zhugedan_zu_fuyu_targetIndex ?? -1)]
    if (fyTarget) {
        const fyPool = [...fyTarget.hand, ...equippedCards(fyTarget)]
            .filter(c => candidates.length === 0 || candidates.includes(c.id))
        const fyNeed = Math.min(Math.max(0, self.maxHp - self.hp), fyPool.length)
        const fyGivenId = String(ctx.zhugedan_zu_fuyu_givenId ?? '')
        const fyGiven = [...self.hand, ...equippedCards(self), ...fyPool].find(c => c.id === fyGivenId)
        const fyPicks: Card[] = []
        if (fyGiven) {
            const sameCat = fyPool.filter(c => c.category === fyGiven.category)
                .sort((a, b) => keepValue(b, self) - keepValue(a, self))
            if (sameCat.length >= fyNeed) fyPicks.push(...sameCat.slice(0, fyNeed))
        }
        if (fyPicks.length < fyNeed) {
            const rest = fyPool.filter(c => !fyPicks.includes(c))
                .sort((a, b) => keepValue(b, self) - keepValue(a, self))
            fyPicks.push(...rest.slice(0, fyNeed - fyPicks.length))
        }
        if (fyPicks.length > 0) payload.cardIds = fyPicks.map(c => c.id)
    }
    return
}
// 承望·阳（族诸葛瞻）：从弃牌堆选花色不同的牌，每个花色取保留价值最高的一张
if (skillId_pick === 'zhugezhan_zu_chengwang_yang_pick') {
    const cwNeed = Number(ctx.zhugezhan_zu_chengwang_need ?? pickCount)
    const cwDiscard = state.discard.filter(c => candidates.includes(c.id))
    const cwBySuit = new Map<string, Card>()
    for (const c of cwDiscard) {
        const prev = cwBySuit.get(c.suit)
        if (!prev || keepValue(c, self) > keepValue(prev, self)) cwBySuit.set(c.suit, c)
    }
    const cwPicks = [...cwBySuit.values()]
        .sort((a, b) => keepValue(b, self) - keepValue(a, self))
        .slice(0, cwNeed)
    if (cwPicks.length > 0) payload.cardIds = cwPicks.map(c => c.id)
    return
}
// 承望·阴（族诸葛瞻）：重铸至多 X 张同花色手牌，优先重铸保留价值最低的牌
if (skillId_pick === 'zhugezhan_zu_chengwang_yin_pick') {
    const cwLimit = Math.min(Math.max(1, Number(ctx.count ?? pickCount)), pool.length)
    const cwPicks = [...pool].sort((a, b) => keepValue(a, self) - keepValue(b, self)).slice(0, cwLimit)
    if (cwPicks.length > 0) payload.cardIds = cwPicks.map(c => c.id)
    return
}
// 扶摇·阳（族诸葛果）：展示 k 张未展示手牌，优先展示保留价值最低的牌
if (skillId_pick === 'zhugeguo_zu_fuyao_yang_pick') {
    const fyNeed = Number(ctx.zhugeguo_zu_fuyao_needReveal ?? ctx.count ?? 1)
    const fyPicks = [...pool].sort((a, b) => keepValue(a, self) - keepValue(b, self)).slice(0, fyNeed)
    if (fyPicks.length > 0) payload.cardIds = fyPicks.map(c => c.id)
    return
}
// 扶摇·阴（族诸葛果）：选择弃置手牌使展示过与未展示过的数量相等；弃置数尽量少，且只弃低价值牌
if (skillId_pick === 'zhugeguo_zu_fuyao_yin_pick') {
    const fyHand = self.hand
    const fyHandIds = new Set(fyHand.map(c => c.id))
    const fyShown = new Set<string>()
    for (const id of [...(self.fuyaoShownIds ?? []), ...(self.revealedCardIds ?? [])]) {
        if (fyHandIds.has(id)) fyShown.add(id)
    }
    const fyShownCards = fyHand.filter(c => fyShown.has(c.id))
    const fyUnshownCards = fyHand.filter(c => !fyShown.has(c.id))
    let yinIds: string[] = []
    if (fyShownCards.length > fyUnshownCards.length) {
        const diff = fyShownCards.length - fyUnshownCards.length
        yinIds = [...fyShownCards].sort((a, b) => keepValue(a, self) - keepValue(b, self))
            .slice(0, diff).map(c => c.id)
    } else if (fyUnshownCards.length > fyShownCards.length) {
        const diff = fyUnshownCards.length - fyShownCards.length
        yinIds = [...fyUnshownCards].sort((a, b) => keepValue(a, self) - keepValue(b, self))
            .slice(0, diff).map(c => c.id)
    } else if (fyShownCards.length > 0) {
        const loShown = [...fyShownCards].sort((a, b) => keepValue(a, self) - keepValue(b, self))[0]
        const loUnshown = [...fyUnshownCards].sort((a, b) => keepValue(a, self) - keepValue(b, self))[0]
        yinIds = [loShown, loUnshown].filter(Boolean).map(c => c.id)
    }
    if (yinIds.length === 0 && fyHand.length > 0) {
        const all = [...fyHand].sort((a, b) => keepValue(a, self) - keepValue(b, self))
        yinIds = all.map(c => c.id)
    }
    if (yinIds.length > 0) payload.cardIds = yinIds
    return
}
// 隽谋（谋陆逊）：阳把最便宜的牌当火【杀】；阴选手里数量更多的颜色来扩手牌上限
if (skillId_pick === 'luxun_mou_junmou_pick') {
    if (pool.length === 0) return
    const isYang = self.luxunMouJunmouYang !== false
    let pickPool = pool
    if (!isYang) {
        const reds = pool.filter((c) => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND)
        const blacks = pool.filter((c) => c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB)
        pickPool = reds.length >= blacks.length && reds.length > 0 ? reds : (blacks.length > 0 ? blacks : pool)
    }
    const picked = [...pickPool].sort((a, b) => keepValue(a) - keepValue(b))[0] ?? pool[0]
    if (picked) payload.cardIds = [picked.id]
    return
}
// 革制选自己弃置的牌：优先让封牌类别包含基本牌（保留桃/闪/杀），残血或队友可能濒死时尤其不要轻易封掉基本牌
if (skillId_pick === 'chenqun_zu_gezhi_self') {
    const basics = pool.filter(c => c.category === CardCategory.BASIC)
    const pickPool = self.hp <= 2 && basics.length > 0 ? basics : pool
    const pick = [...pickPool].sort((a, b) => keepValue(a) - keepValue(b))[0]
    if (pick) payload.cardIds = [pick.id]
    return
}
// 明典（族陈群）：优先重铸本回合使用过的牌名（触发额外获得基本牌），同优先下挑保留价值最低的
if (skillId_pick === 'chenqun_zu_mingdian_pick') {
    const mdSelf = self
    const used = mdSelf.usedCardNamesThisTurn ?? []
    const mdPick = [...pool].sort((a, b) => {
        const aUsed = used.includes(String(a.name)) ? 0 : 1
        const bUsed = used.includes(String(b.name)) ? 0 : 1
        return aUsed - bUsed || keepValue(a) - keepValue(b)
    })[0]
    if (mdPick) payload.cardIds = [mdPick.id]
    return
}
// 天妒（谋郭嘉）：弃两张手牌当普通锦囊，优先弃多出来的重复【闪】/【杀】，保留桃与锦囊。
if (skillId_pick === 'guojia_mou_tiandu') {
    const hand = self.hand
    const dodgeCount = hand.filter((c) => c.name === BasicCardName.DODGE).length
    const slashCount = hand.filter((c) => isSlash(c)).length
    const tianduCost = (c: Card) => staticKeepValue(c)
        - (c.name === BasicCardName.DODGE && dodgeCount > 1 ? 35 : 0)
        - (isSlash(c) && slashCount > 1 ? 20 : 0)
    const need = Math.max(1, Math.min(Number(ctx.count ?? 2), pool.length))
    // 保住保命牌：桃、无懈、以及只有单张的【闪】不当素材；多余的【闪】（≥2 张）可以拿来换锦囊，
    // 否则会把手里现成的锦囊（南蛮/桃园）当柴火烧掉换一张虚拟锦囊，反而亏一张真锦囊。
    const tdSafe = pool.filter(c => !isPeach(c) && c.name !== TrickCardName.NEGATE
        && !(isDodge(c) && dodgeCount <= 1))
    const tdFrom = tdSafe.length >= need ? tdSafe : pool
    const picks = [...tdFrom].sort((a, b) => tianduCost(a) - tianduCost(b)).slice(0, need)
    if (picks.length > 0) payload.cardIds = picks.map((c) => c.id)
    return
}
// 横槊（曹操 / 界曹操）：选价值最低的【杀】用来准备阶段出杀
if (skillId_pick === 'caocao_hengshuo_pick') {
    const pick = [...pool].sort((a, b) => keepValue(a) - keepValue(b))[0]
    if (pick) payload.cardIds = [pick.id]
    return
}
// 乱击（界袁绍）：必须选两张花色相同的手牌，按花色分组后挑最便宜的一对
if (skillId_pick === 'yuanshao_jie_luanji_pick') {
    const ljBySuit = new Map<string, Card[]>()
    for (const c of pool) {
        if (!ljBySuit.has(c.suit)) ljBySuit.set(c.suit, [])
        ljBySuit.get(c.suit)!.push(c)
    }
    const ljPair = [...ljBySuit.values()].filter((cs) => cs.length >= 2)
        .map((cs) => cs.sort((a, b) => keepValue(a) - keepValue(b)).slice(0, 2))[0]
    if (ljPair) payload.cardIds = ljPair.map((c) => c.id)
    return
}
// 义绝（界关羽）：目标自己决定展示哪张。红色只是丢一张牌（关羽拿走、可能给他回血），
// 黑色要付「非锁定技失效 + 本回合不能用打手牌 + 关羽♥杀伤害+1」，所以宁可交红色里最贵的一张。
if (skillId_pick === 'guanyu_jie_yijue_show') {
    const yjRed = pool.filter((c) => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND)
    const yjPool = yjRed.length > 0 ? yjRed : pool
    const yjPick = [...yjPool].sort((a, b) => keepValue(a) - keepValue(b))[0]
    if (yjPick) payload.cardIds = [yjPick.id]
    return
}
// 从风（SP陆逊）：候选牌在使用者区域里（不在发动者自己身上），从使用者手牌+装备里挑最便宜的两张
if (skillId_pick === 'luxun_sp_congfeng_pick') {
    const cfUser = state.generals[Number((ctx as any).luxun_sp_congfeng_userId ?? -1)]
    if (cfUser) {
        const cfPool = [...cfUser.hand, ...equippedCards(cfUser)].filter((c) => candidates.includes(c.id))
        const need = Math.min(2, cfPool.length)
        const picks = [...cfPool].sort((a, b) => keepValue(a) - keepValue(b)).slice(0, need)
        if (picks.length > 0) payload.cardIds = picks.map((c) => c.id)
    }
    return
}
// 龙吟（SP关平）：弃牌代价——先避开桃/闪/无懈，再尽量弃与【杀】同色的低价值牌拿团队摸牌
if (skillId_pick === 'guanping_sp_longyin_discard') {
    const ylColor = String(ctx.guanping_sp_longyin_color ?? '')
    const ylRed = (c: Card) => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND
    const ylKey = (c: Card) => (isPeach(c) || isDodge(c) || c.name === TrickCardName.NEGATE) ? 1 : 0
    const ylPick = [...pool].sort((a, b) => {
        const am = (ylColor === 'red' ? ylRed(a) : !ylRed(a)) ? 0 : 1
        const bm = (ylColor === 'red' ? ylRed(b) : !ylRed(b)) ? 0 : 1
        return ylKey(a) - ylKey(b) || am - bm || keepValue(a) - keepValue(b)
    })[0]
    if (ylPick) payload.cardIds = [ylPick.id]
    return
}
// 饮战（势魏延）：候选牌在**对方**区域里，不在自己身上，必须排在通用池之前处理
if (skillId_pick === 'weiyan_shi_yinzhan_discard') {
    const yzTarget = state.generals[Number((ctx as any).weiyan_shi_yinzhan_targetIndex ?? -1)]
    if (yzTarget) {
        const yzCards = [...yzTarget.hand, ...Object.values(yzTarget.equip ?? {}).filter((c): c is Card => !!c)]
            .filter((c) => candidates.length === 0 || candidates.includes(c.id))
        // 弃置后乘势会拿回来：优先拆目标最贵的装备/手牌
        const yzPick = [...yzCards].sort((a, b) => keepValue(b) - keepValue(a))[0]
        if (yzPick) payload.cardIds = [yzPick.id]
    }
    return
}
// 壮誓（势魏延）：弃牌换前等量张牌无距离且不可响应——只弃非桃/闪/无懈的废牌，
// 张数覆盖手中进攻牌（最多 3 张），避免把关键防御牌丢掉或弃高价值牌
if (skillId_pick === 'weiyan_shi_zhuangshi_cards') {
    const zsSafe = pool.filter((c) => !isDodge(c) && !isPeach(c)
        && c.name !== TrickCardName.NEGATE)
    if (zsSafe.length === 0) {
        payload.action = 'decline'
        return
    }
    const zsAttacks = pool.filter((c) => isSlash(c) || c.name === TrickCardName.DUEL).length
    const zsNeed = Math.min(zsSafe.length, Math.max(1, Math.min(3, zsAttacks + 1)))
    payload.cardIds = lowestValueCards(zsSafe, zsNeed)
    return
}
// 评骘（庞宏）：候选牌在目标角色手牌里，不在自己手上，必须排在通用池之前处理
if (skillId_pick === 'panghong_pingzhi_pick') {
    const phTarget = state.generals[Number((ctx as any).panghong_pingzhi_target ?? -1)]
    if (phTarget) {
        const phCards = phTarget.hand.filter((c) => candidates.includes(c.id))
        const phYang = (ctx as any).panghong_pingzhi_yang !== false
        // 阳：弃置目标的最贵手牌；阴：令其使用最不值钱的手牌
        const phPick = [...phCards].sort((a, b) => phYang
            ? keepValue(b) - keepValue(a)
            : keepValue(a) - keepValue(b))[0]
        if (phPick) payload.cardIds = [phPick.id]
    }
    return
}
// 抑挫（仓慈）：候选牌在目标区域里，优先拿目标最贵的牌
if (skillId_pick === 'cangci_yicuo_take') {
    const ycTarget = state.generals[(ctx.cangci_yicuo_target as number) ?? -1]
    if (ycTarget) {
        const ycCards = [...ycTarget.hand, ...Object.values(ycTarget.equip ?? {}).filter((c): c is Card => !!c)]
            .filter((c) => candidates.includes(c.id))
        const ycPick = [...ycCards].sort((a, b) => keepValue(b) - keepValue(a))[0]
        if (ycPick) payload.cardIds = [ycPick.id]
    }
    return
}
if (skillId_pick === 'zhongyao_sp_huomo') {    // 星钟繇活墨：置顶的黑色牌由下家摸到（自己从牌堆底摸一张）——
    // 下家是己方给价值最高的，下家是敌人给最没用的
    const hmToFriend = deckTopGoesToFriend(state, targetIndex, playerId)
    const hmBlack = [...pool]
        .filter((c) => c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB)
        .sort((a, b) => hmToFriend ? keepValue(b) - keepValue(a) : keepValue(a) - keepValue(b))[0]
    if (hmBlack) payload.cardIds = [hmBlack.id]
    else payload.action = 'decline'
    return
}
// 魄袭（神甘宁）：候选是「你与其手牌」，且必须累计四张不同花色；通用池只从自己手牌挑，
// 会连续挑出同花色 ⇒ 引擎拒绝（须选择不同花色的牌）。
// 从双方手牌里按保留价值升序每花色至多取一张，至多四张；有自己一张未用的花色时优先掺一张自己的，
// 避免 pxMine=0 白白掉体力上限或 pxMine=1 被迫结束出牌阶段。
if (skillId_pick === 'ganning_shen_poxi_pick') {
    const pxTarget = state.generals[Number((ctx as any).ganning_shen_poxi_targetIndex ?? -1)]
    const pxAll = [
        ...self.hand.map((c) => ({ c, mine: true })),
        ...((pxTarget?.hand ?? []).map((c) => ({ c, mine: false }))),
    ].filter((x) => candidates.length === 0 || candidates.includes(x.c.id))
    pxAll.sort((a, b) => keepValue(a.c) - keepValue(b.c))
    const pxSeen = new Set<CardSuit>()
    const pxPicks: string[] = []
    const pxCap = Math.max(1, Math.min(4, pickCount))
    for (const x of pxAll) {
        if (pxPicks.length >= pxCap) break
        if (pxSeen.has(x.c.suit)) continue
        pxSeen.add(x.c.suit)
        pxPicks.push(x.c.id)
    }
    if (pxPicks.length > 0) {
        const pxMine = pxAll.filter((x) => pxPicks.includes(x.c.id) && x.mine).length
        if (pxMine === 0) {
            const suitOf = (id: string) => pxAll.find((x) => x.c.id === id)!.c.suit
            for (const alt of pxAll.filter((x) => x.mine)) {
                // 同花色直接替换；否则找一个替换后仍保持花色互不相同的槽位
                let idx = pxPicks.findIndex((id) => suitOf(id) === alt.c.suit)
                if (idx < 0) {
                    idx = pxPicks.findIndex((_, i) => pxPicks
                        .filter((__, j) => j !== i).every((id) => suitOf(id) !== alt.c.suit))
                }
                if (idx >= 0) { pxPicks[idx] = alt.c.id; break }
            }
        }
        payload.cardIds = [...new Set(pxPicks)]
    } else {
        payload.action = 'decline'
    }
    return
}
// 金烬（谋戏志才）：候选牌在「本回合弃牌堆」里，不在自己手牌 / 装备区，必须排在通用池之前处理。
// 移出的牌会在下次受伤的回合结束时连技能一起交给一名角色（AI 那边优先给自己或队友），
// 所以按花色各取一张（引擎要求花色互不相同），花色越全交给队友的牌越多，单张取价值最低的。
if (skillId_pick === 'xizhicai_mou_jinjin_pick') {
    const jjSeenSuits = new Set<string>()
    const jjPick = candidates
        .map((id) => state.discard.find((c) => c.id === id))
        .filter((c) => !!c)
        .sort((a, b) => keepValue(a!) - keepValue(b!))
        .filter((c) => (jjSeenSuits.has(c!.suit) ? false : (jjSeenSuits.add(c!.suit), true)))
        .slice(0, Math.max(1, (ctx.maxPicks as number) ?? 1))
    if (jjPick.length > 0) payload.cardIds = jjPick.map((c) => c!.id)
    else payload.action = 'decline'
    return
}
// 爵制（裴秀）：交哪两张必须与报价侧同一套算法（planJuezhi）——点数决定换到哪一档，
// 临场按代价表挑两张会让点数落空，引擎只会记一句「牌堆中没有点数为X的牌」，两张白扔。
// 报价侧只在净值达标时报，这里同样要求达标；不达标就退回旧的代价表口径，保持行为兜底。
if (skillId_pick === 'peixiu_juezhi') {
    const pjPlan = planJuezhi(self, state.deck, pool)
    // 安全牌（非闪/桃/无懈）不足两张或净值不达标就不交牌，不能为了换牌把防御关键牌丢掉
    if (pjPlan && pjPlan.gain >= JUEZHI_MIN_GAIN) {
        payload.cardIds = pjPlan.cardIds
        return
    }
    payload.action = 'decline'
    return
}
// 款塞（牵招）交牌：交给对方最不值钱的一张，避开闪/桃/无懈等防御关键牌
if (skillId_pick === 'qianzhao_kuansai_give') {
    const ksSafe = pool.filter(c => !isDodge(c) && !isPeach(c) && c.name !== TrickCardName.NEGATE)
    const ksPick = [...(ksSafe.length > 0 ? ksSafe : pool)]
        .sort((a, b) => keepValue(a, self) - keepValue(b, self))[0]
    if (ksPick) payload.cardIds = [ksPick.id]
    else payload.action = 'decline'
    return
}
// 定措（杨仪）：颜色不同要弃一张手牌，弃最没用的那张
if (skillId_pick === 'yangyi_dingcuo_discard') {
    const dcPick = [...pool].sort((a, b) => keepValue(a) - keepValue(b))[0]
    if (dcPick) payload.cardIds = [dcPick.id]
    else payload.action = 'decline'
    return
}
// 逆固（势孙綝）：弃任意张花色不同的牌即可，X 只看「不交牌的人数」，1 张就够。
// ctx.count 是整手牌，通用分支会一次把牌全弃光——这里只弃最便宜的一张。
if (skillId_pick === 'sunchen_shi_nigu') {
    const niguPick = [...pool].sort((a, b) => keepValue(a) - keepValue(b))[0]
    if (niguPick) payload.cardIds = [niguPick.id]
    else payload.action = 'decline'
    return
}
// 弘雅（星诸葛瑾）：挑点数最低的那张重铸（弃一张换一张，点数越大越亏）；
// 唯一候选价值过高（>=10，等于白扔一张好牌）时宁可不发
if (skillId_pick === 'zhugejin_xing_hongya_pick') {
    const hongyaPick = [...pool].sort((a, b) => keepValue(a) - keepValue(b))[0]
    if (hongyaPick && pool.length <= 1 && keepValue(hongyaPick) >= 10) payload.action = 'decline'
    else if (hongyaPick) payload.cardIds = [hongyaPick.id]
    else payload.action = 'decline'
    return
}
// 观骨（族钟琰）：候选来自牌堆顶或目标手牌，不在自己手里——通用池会是空的，按 ctx 从源区取
if (skillId_pick === 'zhongyan_zu_guangu') {
    const guSource = (ctx.zhongyan_zu_guangu_kind as string) === 'hand'
        ? (state.generals[(ctx.zhongyan_zu_guangu_sourceIndex as number) ?? -1]?.hand ?? [])
        : state.deck
    const guPool = guSource.filter((c) => candidates.includes(c.id))
    const guPick = [...guPool].sort((a, b) => keepValue(b) - keepValue(a))[0]
    if (guPick) payload.cardIds = [guPick.id]
    else payload.action = 'decline'
    return
}
// 振翼（势赵云）：已弃牌付完成本，候选来自牌堆 / 弃牌堆，不在自己手里。
// 通用池（self.hand ∩ candidates）必为空 ⇒ 以前这里发不出 cardIds，引擎以「请选择一张牌」驳回、
// 又把 pending 弹掉，重试放弃变成「当前没有待响应的事件」（自对弈里成对出现的拒绝即此）。
// 振翼买到就必须拿一张，所以这里直接按保留价值从两个源区里挑最好的一张。
if (skillId_pick === 'zhaoyun_shi_zhenyi_pick') {
    const zyPick = [...state.deck, ...getDiscardPileCards(state)]
        .filter((c) => candidates.includes(c.id))
        .sort((a, b) => keepValue(b) - keepValue(a))[0]
    if (zyPick) payload.cardIds = [zyPick.id]
    return
}
// 铁骑（谋马超）：自己展示一张手牌。想摸 2（手牌紧）留红，想偷敌牌（敌有好牌）留黑；
// 避开闪/桃/无懈等关键防御牌，同色内取保留价值最低的。
if (skillId_pick === 'machao_mou_tieqi_self') {
    const tqVictim = state.generals[(self.machao_mou_tieqi_victimIndex as number) ?? -1]
    const tqVictimRich = (tqVictim?.hand.length ?? 0) >= 2
    const tqAlly = !!tqVictim?.alive && !isEnemy(state, tqVictim, playerId)
    // 打队友不偷牌：只争双方均红摸两张，自展示优先红；敌人且手牌厚、自己有两张时才争双黑偷一张。
    const tqWantBlack = !tqAlly && tqVictimRich && self.hand.length >= 2
    const tqSafe = pool.filter((c) => !isDodge(c) && !isPeach(c) && c.name !== TrickCardName.NEGATE)
    const tqPool = tqSafe.length > 0 ? tqSafe : pool
    const tqRed = (c: Card) => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND
    const tqWanted = (c: Card) => (tqWantBlack ? !tqRed(c) : tqRed(c))
    const tqPick = [...tqPool].sort((a, b) => {
        const ca = tqWanted(a) ? 0 : 1
        const cb = tqWanted(b) ? 0 : 1
        return ca - cb || keepValue(a, self) - keepValue(b, self) || a.id.localeCompare(b.id)
    })[0]
    if (tqPick) payload.cardIds = [tqPick.id]
    return
}
// 铁骑（谋马超）：目标展示一张手牌。目标保护自己的好牌，挑保留价值最低的 junk 展示。
if (skillId_pick === 'machao_mou_tieqi_opp') {
    const tqOppPick = [...pool]
        .sort((a, b) => keepValue(a, self) - keepValue(b, self) || a.id.localeCompare(b.id))[0]
    if (tqOppPick) payload.cardIds = [tqOppPick.id]
    return
}
// 铁骑（谋马超）：候选牌在目标手里，由马超挑——通用池（self.hand ∩ candidates）必为空。
// 「获得其一张牌」挑保留价值最高的（拿走对方的好牌最划算）。
if (skillId_pick === 'machao_mou_tieqi_gain') {
    const tqCtx = ctx as unknown as Record<string, unknown>
    const tqVictim = state.generals[(tqCtx.machao_mou_tieqi_victimIndex as number) ?? -1]
    const tqPool = (tqVictim?.hand ?? []).filter((c) => candidates.includes(c.id))
    const tqPick = [...tqPool].sort((a, b) => keepValue(b) - keepValue(a))[0]
    if (tqPick) payload.cardIds = [tqPick.id]
    return
}
// 醉锋（谋周瑜）：候选牌在“目标”手里，不在自己手里——通用池（self.hand ∩ candidates）会是空的。
// 优先挑与弃牌花色相同的牌（展示后能造成火焰伤害），没有同花色的就随便挑一张保证询问能结算。
if (skillId_pick === 'taishici_sp_zhenfeng_gain') {
    const zfgTarget = state.generals[ctx.taishici_sp_zhenfeng_target ?? -1]
    const zfgPool = (zfgTarget?.hand ?? []).filter((c) => candidates.includes(c.id))
    const zfgPick = [...zfgPool].sort((a, b) => keepValue(b) - keepValue(a))[0]
    if (zfgPick) payload.cardIds = [zfgPick.id]
    return
}
if (skillId_pick === 'taishici_sp_zhenfeng_discard') {
    const zfdTarget = state.generals[ctx.taishici_sp_zhenfeng_target ?? -1]
    const zfdArea = zfdTarget
        ? [
            ...zfdTarget.hand,
            ...Object.values(zfdTarget.equip ?? {}).filter((c): c is NonNullable<typeof c> => !!c),
            ...(zfdTarget.judgeZone ?? []),
        ]
        : []
    const zfdPool = zfdArea.filter((c) => candidates.includes(c.id))
    const zfdPick = [...zfdPool].sort((a, b) => keepValue(b) - keepValue(a))[0]
    if (zfdPick) payload.cardIds = [zfdPick.id]
    return
}if (skillId_pick === 'zhouyu_mou_zuifeng_pick') {
    const zfTarget = state.generals[ctx.zhouyu_mou_zuifeng_targetIndex ?? -1]
    const zfHand = zfTarget?.hand ?? []
    const zfSuit = ctx.zhouyu_mou_zuifeng_suit
    const zfSameSuit = zfHand.filter((c) => c.suit === zfSuit)
    // 同花色优先（造成火伤）；同花色内部与兜底池都挑保留价值最低的那张，
    // 避免把【酒】等关键牌展示给对方被其当【酒】反用
    const zfPool = zfSameSuit.length > 0 ? zfSameSuit : zfHand
    const zfPick = [...zfPool]
        .sort((a, b) => keepValue(a, zfTarget) - keepValue(b, zfTarget) || a.id.localeCompare(b.id))[0]
    if (zfPick) payload.cardIds = [zfPick.id]
    else payload.action = 'decline'
    return
}
// 分敌（闪朱儁）：尽量展示非【闪】/非无懈的手牌——把目标的响应牌封在未展示牌里，
// 同时优先挑高价值牌以便【杀】造成伤害后夺走；只有全是响应牌时再按价值选。
if (skillId_pick === 'zhujun_shan_fendi_pick') {
    const fendiTarget = state.generals[(ctx.zhujun_shan_fendi_targetIndex as number) ?? -1]
    const fendiCap = Math.max(0, Math.min(pickCount, candidates.length))
    const fendiSeal = (c: Card) => (isDodge(c) || c.name === TrickCardName.NEGATE ? -60 : 0)
        + keepValue(c, fendiTarget ?? self)
    const fendiPicks = (fendiTarget?.hand ?? [])
        .filter((c) => candidates.length === 0 || candidates.includes(c.id))
        .sort((a, b) => fendiSeal(b) - fendiSeal(a) || a.id.localeCompare(b.id))
        .slice(0, fendiCap)
    if (fendiPicks.length > 0) payload.cardIds = fendiPicks.map((c) => c.id)
    else payload.action = 'decline'
    return
}
// 登锋（谋张辽）：拆目标装备区价值最高的至多两张（牌进对方手牌，但装备位没了）
if (skillId_pick === 'zhangliao_mou_dengfeng_pick') {
    const dfTarget = state.generals[(ctx.zhangliao_mou_dengfeng_targetIndex as number) ?? -1]
    const equipPool = (dfTarget ? Object.values(dfTarget.equip).filter((c): c is Card => !!c) : [])
        .filter((c) => candidates.length === 0 || candidates.includes(c.id))
        .sort((a, b) => equipCardValue(b) - equipCardValue(a))
    const take = equipPool.slice(0, Math.max(1, Math.min(2, pickCount)))
    if (take.length > 0) payload.cardIds = take.map((c) => c.id)
    else payload.action = 'decline'
    return
}
// 筑围（闪陆抗）：候选牌在「来源角色」的装备区里，不在自己手上——通用池（self.hand ∩ candidates）必为空，
// 不特判就会发出空负载被引擎以「请选择一张牌」驳回，放弃也被驳回（探针里成对出现的拒绝即此）。
// 移牌的目的地通常是自己，所以拿来源最值钱的那件。
if (skillId_pick === 'lukang_shan_zhuwei_card') {
    const zwCardSrc = state.generals[ctx.lukang_shan_zhuwei_src ?? -1]
    const zwCardPool = (zwCardSrc ? Object.values(zwCardSrc.equip).filter((c): c is Card => !!c) : [])
        .filter((c) => candidates.includes(c.id))
        .sort((a, b) => equipCardValue(b) - equipCardValue(a))
    if (zwCardPool[0]) payload.cardIds = [zwCardPool[0].id]
    else payload.action = 'decline'
    return
}
// 扫奸（阳球）：不计这张牌本身的价值，只看「指定第几张」的弃牌量——
// 引擎从目标手牌[0] 起依次弃，弃到指定那张或五张为止，所以指定越靠后弃得越多。
// 候选就是目标手牌的原始顺序，固定取第 min(4, 末位) 张＝让人弃满 min(5, 手牌数) 张。
if (skillId_pick === 'yangqiu_saojian_pick') {
    const saoLast = candidates[Math.min(candidates.length - 1, 4)]
    if (saoLast) payload.cardIds = [saoLast]
    else payload.action = 'decline'
    return
}
// 弼政（孙邵）：从弃牌堆挑两张价值最高的普通锦囊牌或装备牌
if (skillId_pick === 'sunshao_bizheng_pick') {
    const szPool = candidates
        .map((id) => state.discard.find((c) => c.id === id))
        .filter((c): c is Card => !!c)
        .sort((a, b) => keepValue(b) - keepValue(a))
    const szTake = szPool.slice(0, 2)
    if (szTake.length >= 2) payload.cardIds = szTake.map((c) => c.id)
    else payload.action = 'decline'
    return
}
// 苦肉（界黄盖）：交出桃/酒改为失去 2 点体力，优先交非桃非酒的废牌，兜底才交桃/酒
if (skillId_pick === 'huanggai_jie_kurou_give') {
    const jkPool = [
        ...(self?.hand ?? []),
        ...Object.values(self?.equip ?? {}).filter((c): c is Card => !!c),
    ].filter((c) => candidates.length === 0 || candidates.includes(c.id))
    const jkNonPec = jkPool.filter((c) => c.name !== BasicCardName.PEACH && c.name !== BasicCardName.WINE)
    const jkFrom = jkNonPec.length > 0 ? jkNonPec : jkPool
    const jkPick = jkFrom.sort((a, b) => keepValue(a) - keepValue(b))[0]
    if (jkPick) payload.cardIds = [jkPick.id]
    else payload.action = 'decline'
    return
}
// 伪溃（SP曹仁）：由曹仁从目标手里指定一张获得，挑最值钱的那张（桃/闪优先，其次锦囊）
if (skillId_pick === 'caoren_weikui_pick') {
    const wkTarget = state.generals[(ctx.caoren_weikui_targetIndex as number) ?? -1]
    const wkPick = (wkTarget?.hand ?? [])
        .filter((c) => candidates.length === 0 || candidates.includes(c.id))
        .sort((a, b) => keepValue(b) - keepValue(a))[0]
    if (wkPick) payload.cardIds = [wkPick.id]
    else payload.action = 'decline'
    return
}
// 树上开花（爬塔锦囊）：先弃一张价值不高的装备牌换来额外一张，再补手上最没用的牌
if (skillId_pick === 'rogue_shushang') {
    const shushangCap = Math.max(0, Math.min(2, pickCount))
    const shushangEquips = equippedCards(self)
        .filter((c) => candidates.length === 0 || candidates.includes(c.id))
        .sort((a, b) => equipCardValue(a) - equipCardValue(b))
    const shushangHand = [...self.hand]
        .filter((c) => candidates.length === 0 || candidates.includes(c.id))
        .sort((a, b) => keepValue(a) - keepValue(b))
    const shushangPicks: Card[] = []
    if (shushangEquips.length > 0 && equipCardValue(shushangEquips[0]) <= 60) shushangPicks.push(shushangEquips[0])
    for (const card of shushangHand) {
        if (shushangPicks.length >= shushangCap) break
        if (keepValue(card) > 60) break
        shushangPicks.push(card)
    }
    if (shushangPicks.length === 0 && shushangCap > 0 && shushangHand.length > 0) shushangPicks.push(shushangHand[0])
    if (shushangPicks.length > 0) payload.cardIds = shushangPicks.map((c) => c.id)
    else payload.action = 'decline'
    return
}
// 崇信（羊祜）：双方各重铸一张。被问的一方永远用自己的废牌去换，别把桃/闪重铸掉。
if (skillId_pick === 'yanghu_chongxin_recast') {
    const cxWorst = [...pool].sort((a, b) => keepValue(a) - keepValue(b))[0]
    if (cxWorst) payload.cardIds = [cxWorst.id]
    else payload.action = 'decline'
    return
}
// 突袭（界张辽）：弃最没用的 1~2 张，换敌人手里的牌；手牌不多时只弃一张
if (skillId_pick === 'zhangliao_jie_tuxi_pick') {
    const txCap = Math.max(1, Math.min(pickCount, pool.length))
    const txWant = pool.length >= 4 ? txCap : 1
    payload.cardIds = lowestValueCards(pool, txWant)
    if (!payload.cardIds || payload.cardIds.length === 0) payload.action = 'decline'
    return
}
// 突袭（谋张辽）：只重铸明显没用的牌，牌价值不低就留着
if (skillId_pick === 'zhangliao_mou_tuxi_recast') {
    const worst = [...pool].sort((a, b) => keepValue(a) - keepValue(b))[0]
    if (worst && keepValue(worst) < 60) payload.cardIds = [worst.id]
    else payload.action = 'decline'
    return
}
// 离叛反噬：只对敌方许攸出【决斗】，队友发动的离叛不去挑衅
if (skillId_pick === 'xuyou_sp_lipan_backfire') {
    const xy = state.generals[(ctx.xuyou_sp_lipan_backfire_index as number) ?? -1]
    if (!xy?.alive || !isEnemy(state, xy, playerId)) {
        payload.action = 'decline'
        return
    }
    const own = [...self.hand, ...equippedCards(self)]
        .filter((c) => candidates.length === 0 || candidates.includes(c.id))
        .sort((a, b) => keepValue(a) - keepValue(b))
    if (own.length > 0) payload.cardIds = [own[0].id]
    else payload.action = 'decline'
    return
}
// 素俭（邓芝）：弃置目标至多等量张牌由邓芝自己挑 —— 敌方挑价值最高的拆掉，己方则不弃
if (skillId_pick === 'dengzhi_sujian_discard') {
    const sjTarget = state.generals[(ctx.dengzhi_sujian_targetIndex as number | undefined) ?? -1]
    if (!sjTarget || !isEnemy(state, sjTarget, playerId)) {
        payload.action = 'decline'
        return
    }
    const sjPool = [...sjTarget.hand, ...equippedCards(sjTarget)].filter((c) => candidates.includes(c.id))
    const sjTake = Math.min(Math.max(0, pickCount), sjPool.length)
    if (sjTake <= 0) {
        payload.action = 'decline'
        return
    }
    const sjPicked = [...sjPool].sort((a, b) => keepValue(b) - keepValue(a)).slice(0, sjTake)
    payload.cardIds = sjPicked.map((c) => c.id)
    return
}// 纵横（SP蒋干）：观看两名角色手牌后由蒋干自己挑要获得的一张（优先大牌）
if (skillId_pick === 'jianggan_sp_zongheng_gain_card') {
    const zgSrc = state.generals[(ctx.jianggan_sp_zongheng_source as number | undefined) ?? -1]
    if (!zgSrc) return
    const zgPool2 = zgSrc.hand.filter((c) => candidates.length === 0 || candidates.includes(c.id))
    const zgGain = [...zgPool2].sort((a, b) => keepValue(b) - keepValue(a))[0]
    if (zgGain) payload.cardIds = [zgGain.id]
    else payload.action = 'decline'
    return
}
// 纵横（SP蒋干）：弃置另一名角色同类别/花色/点数的至多各一张 —— 敌方挑价值最高的弃，己方则不弃
if (skillId_pick === 'jianggan_sp_zongheng_discard') {
    const zgOther = state.generals[(ctx.jianggan_sp_zongheng_other as number | undefined) ?? -1]
    if (!zgOther || !isEnemy(state, zgOther, playerId)) {
        payload.action = 'decline'
        return
    }
    const zgPool3 = zgOther.hand.filter((c) => candidates.includes(c.id))
    const zgDrop = [...zgPool3].sort((a, b) => keepValue(b) - keepValue(a))[0]
    if (zgDrop) payload.cardIds = [zgDrop.id]
    else payload.action = 'decline'
    return
}// 螽集（张曼成）：弃置 X 张牌由张曼成自己选，优先弃低价值手牌/装备
if (skillId_pick === 'zhangmancheng_zhongji_pick') {
    const zjPool = [...self.hand, ...equippedCards(self)].filter((c) => candidates.includes(c.id))
    const zjNeed = Math.max(1, pickCount)
    const zjPick = [...zjPool].sort((a, b) => keepValue(a) - keepValue(b) || a.id.localeCompare(b.id)).slice(0, zjNeed)
    if (zjPick.length > 0) payload.cardIds = zjPick.map((c) => c.id)
    return
}// 暴喝（SP张飞）：弃置素材优先“影”和低价值冗余牌，避开杀/桃/关键锦囊
if (skillId_pick === 'zhangfei_sp_baohe_pick') {
    const bhPool = [...self.hand, ...equippedCards(self)].filter((c) => candidates.includes(c.id))
    const bhPick = [...bhPool]
        .sort((a, b) => (a.isShadow ? -1 : 0) - (b.isShadow ? -1 : 0)
            || keepValue(a) - keepValue(b) || a.id.localeCompare(b.id))
        .slice(0, Math.max(1, pickCount))
    if (bhPick.length > 0) payload.cardIds = bhPick.map((c) => c.id)
    return
}// 仇讨（阎柔）：由发动者选择弃置【杀】使用者一张牌 —— 敌方使用者拆价值最高的牌，己方/自己则弃最不值钱的牌
if (skillId_pick === 'yanrou_choutao_pick') {
    const ctUser = state.generals[(ctx.yanrou_choutao_user as number | undefined) ?? -1]
    if (!ctUser) return
    const ctPool = [...ctUser.hand, ...equippedCards(ctUser)].filter((c) => candidates.includes(c.id))
    if (ctPool.length === 0) return
    const ctSorted = [...ctPool].sort((a, b) => keepValue(b) - keepValue(a))
    const ctPick = isEnemy(state, ctUser, playerId) ? ctSorted[0] : ctSorted[ctSorted.length - 1]
    if (ctPick) payload.cardIds = [ctPick.id]
    return
}// 尊嫡 / 巧变：移动场上一张牌，优先搬走价值最高的装备（判定区牌兜底）
if (skillId_pick === 'cuiyan_zundi_move_card' || skillId_pick === 'zhanghe_qiaobian_move_card') {
    const moveSrc = state.generals[(ctx.areaOwnerIndex as number) ?? -1]
    if (!moveSrc) return
    const moveDest = state.generals[Number(ctx.zhanghe_jie_qiaobian_moveDest ?? ctx.cuiyan_zundi_moveDest ?? -1)]
    const movable = [
        ...Object.values(moveSrc.equip).filter((c): c is Card => !!c),
        ...moveSrc.judgeZone,
    ].filter((c) => candidates.includes(c.id))
    // 巧变：从己方搬判定区延时锦囊给敌方时优先选判定牌，别把队友的装备送给敌人
    const movingJudgeToFoe = skillId_pick === 'zhanghe_qiaobian_move_card'
        && !!moveDest?.alive && isEnemy(state, moveDest, playerId)
        && !isEnemy(state, moveSrc, playerId) && moveSrc.judgeZone.length > 0
    const movableFiltered = movingJudgeToFoe ? movable.filter((c) => moveSrc.judgeZone.includes(c)) : movable
    const bestMove = movableFiltered
        .sort((a, b) => equipCardValue(b) - equipCardValue(a))[0]
    if (bestMove) payload.cardIds = [bestMove.id]
    return
}
// 凝准（凌烈）选项 3：拆敌方时搬走价值最高的场上牌；搬己方判定牌时优先搬走判定区的延时锦囊
if (skillId_pick === 'linglie_ningzhun_card') {
    const lnSrc = state.generals[(ctx.linglie_ningzhun_src as number | undefined) ?? -1]
    if (!lnSrc) return
    const lnCards = [
        ...Object.values(lnSrc.equip).filter((c): c is Card => !!c),
        ...lnSrc.judgeZone,
    ].filter((c) => candidates.includes(c.id))
    if (lnCards.length === 0) return
    const lnPick = isEnemy(state, lnSrc, playerId)
        ? [...lnCards].sort((a, b) => equipCardValue(b) - equipCardValue(a))[0]
        : (lnCards.find((c) => lnSrc.judgeZone.some((j) => j.id === c.id))
            ?? [...lnCards].sort((a, b) => equipCardValue(a) - equipCardValue(b))[0])
    if (lnPick) payload.cardIds = [lnPick.id]
    return
}if (skillId_pick === 'jiangwan_jing_shengxi') {
    const victim = state.generals[(ctx.jiangwan_jing_shengxi_targetIndex as number) ?? -1]
    if (!victim) return
    const victimCards = [
        ...victim.hand,
        ...Object.values(victim.equip).filter((c): c is Card => !!c),
    ].filter(c => candidates.includes(c.id))
    payload.cardIds = lowestValueCards(victimCards, Math.max(1, pickCount))
    return
}
if (skillId_pick === 'qiaozhou_zhiming_top') {
    // 知命：置顶的牌由下家摸到——下家是己方给价值最高的手牌，下家是敌人给最没用的手牌
    const zmPool = [...pool].sort((a, b) => keepValue(b, self) - keepValue(a, self))
    const zmPick = deckTopGoesToFriend(state, targetIndex, playerId) ? zmPool[0] : zmPool[zmPool.length - 1]
    if (zmPick) payload.cardIds = [zmPick.id]
    return
}
if (skillId_pick === 'qiaozhou_xingbu_discard') {
    // 星卜：弃置最没用的手牌
    payload.cardIds = lowestValueCards(pool, 1)
    return
}
// 诫厉（族钟繇）：从观看过的牌名字数最大的手牌里挑价值最低的交换（至多 maxSwap 张；牌再好也至少换一张试试）
if (skillId_pick === 'luxun_lianying') {
    // 连营：手牌调整至1，保留价值最高的一张，弃掉其余价值最低的
    const sorted = [...pool].sort((a, b) => keepValue(b, self) - keepValue(a, self))
    const keep = sorted[0]
    let discard = sorted.slice(1).map(c => c.id)
    if (discard.length > Math.max(0, pool.length - 1)) discard = discard.slice(0, Math.max(0, pool.length - 1))
    if (keep && discard.length > 0) payload.cardIds = discard
    return
}if (skillId_pick === 'liuling_shizui') {
    // 酾醉弃牌：面对敌方牌时优先弃同花色（♣ 还能获得其牌），否则弃价值最低的牌
    const use = (ctx as any).liuling_shizui_use
    const src = use ? state.generals[use.userIndex] : undefined
    const srcFoe = !!src && src !== self && isEnemy(state, src, playerId)
    const allPool = [...pool]
    let pick: Card | undefined
    if (srcFoe && use) {
        const matches = allPool.filter(c => c.suit === use.cardSuit)
        const club = matches.filter(c => c.suit === CardSuit.CLUB)
        pick = club.length > 0
            ? club.sort((a, b) => keepValue(a, self) - keepValue(b, self))[0]
            : (matches.length > 0 ? matches.sort((a, b) => keepValue(a, self) - keepValue(b, self))[0] : undefined)
    }
    if (!pick) pick = allPool.sort((a, b) => keepValue(a, self) - keepValue(b, self))[0]
    if (pick) payload.cardIds = [pick.id]
    return
}if (skillId_pick === 'fuqian_pojiang') {
    // 破降：交给队友一张价值最低的牌，自己摸三张并失去1点体力
    const pick = [...pool].sort((a, b) => keepValue(a, self) - keepValue(b, self))[0]
    if (pick) payload.cardIds = [pick.id]
    return
}if (skillId_pick === 'jiangwei_shen_jiufa') {
    // 九伐：亮出的牌不在手牌里，按点数分组，每组拿保留价值最高的一张
    const revealed = (self.shenjiangweiJiufaRevealed ?? []) as Card[]
    const cands = revealed.filter(c => candidates.includes(c.id))
    const groups = new Map<number, Card[]>()
    for (const c of cands) {
        if (!groups.has(c.value)) groups.set(c.value, [])
        groups.get(c.value)!.push(c)
    }
    const picks: string[] = []
    for (const list of groups.values()) {
        const best = [...list].sort((a, b) => keepValue(b, self) - keepValue(a, self))[0]
        if (best) picks.push(best.id)
    }
    if (picks.length > 0) payload.cardIds = picks
    return
}if (skillId_pick === 'liuhong_yujue') {
    // 鬻爵交牌：被敌方刘宏索取时交最低价值牌；若主人是己方则给最高价值牌
    const owner = state.generals[Number((ctx as any).liuhong_yujue_ownerIndex ?? -1)]
    const ownerFoe = !!owner && owner !== self && isEnemy(state, owner, playerId)
    const sorted = [...pool].sort((a, b) => keepValue(a, self) - keepValue(b, self))
    const pick = ownerFoe ? sorted[0] : sorted[sorted.length - 1]
    if (pick) payload.cardIds = [pick.id]
    return
}if (skillId_pick === 'sunliang_jie_chezheng_discard') {
    // 掣政：因对攻击范围不含自己的角色用牌而弃一张牌，弃自己价值最低的牌
    const pick = [...pool].sort((a, b) => keepValue(a, self) - keepValue(b, self))[0]
    if (pick) payload.cardIds = [pick.id]
    return
}
if (skillId_pick === 'sunliang_jie_chezheng_victim') {
    // 掣政②：非实体牌伤害后弃置受伤角色一张牌，从其候选里挑价值最高的一张
    const victim = state.generals[Number((ctx as any).sunliang_jie_chezheng_target ?? -1)]
    const allPool: Card[] = []
    if (victim) {
        for (const c of [...victim.hand, ...equippedCards(victim), ...victim.judgeZone]) {
            if (candidates.includes(c.id) && !allPool.some(o => o.id === c.id)) allPool.push(c)
        }
    }
    const pick = allPool.sort((a, b) => keepValue(b, self) - keepValue(a, self))[0]
    if (pick) payload.cardIds = [pick.id]
    return
}if (skillId_pick === 'liyan_yongsi_discard') {
    // 庸肆：弃牌阶段开始时弃 X 张手牌，弃最低价值的牌
    const need = Math.min(Number((ctx as any).pickCount ?? (ctx as any).count ?? 1), pool.length)
    const sorted = [...pool].sort((a, b) => keepValue(a, self) - keepValue(b, self))
    payload.cardIds = sorted.slice(0, need).map(c => c.id)
    return
}if (skillId_pick === 'zhugeliang_sp_bingqu_pick') {
    // 并驱：指定半数手牌转化为锦囊，优先交出价值最低的牌
    const need = Math.min(Number((ctx as any).pickCount ?? (ctx as any).count ?? 1), pool.length)
    const sorted = [...pool].sort((a, b) => keepValue(a, self) - keepValue(b, self))
    payload.cardIds = sorted.slice(0, need).map(c => c.id)
    return
}if (skillId_pick === 'chengui_yingtu_give') {
    // 营图交牌：给队友优先给能直接装上的装备或高价值牌；给敌人交最低价值的牌
    const recipientIdx = Number((ctx as any).chengui_yingtu_recipientIndex ?? -1)
    const recipient = state.generals[recipientIdx]
    const ally = !!recipient && !isEnemy(state, recipient, playerId)
    let pick: Card | undefined
    if (ally && recipient) {
        const equipUseful = pool.filter(c => c.category === CardCategory.EQUIPMENT
            && !(recipient.equip as any)?.[c.equipSlot ?? ''])
        pick = (equipUseful.length > 0 ? equipUseful : [...pool])
            .sort((a, b) => keepValue(b, self) - keepValue(a, self))[0]
    } else {
        pick = [...pool].sort((a, b) => keepValue(a, self) - keepValue(b, self))[0]
    }
    if (pick) payload.cardIds = [pick.id]
    return
}if (skillId_pick === 'hetaihou_zhendu') {
    // 鸩毒：弃一张手牌，优先弃冗余锦囊/废牌，保留闪桃等防御牌
    const pick = [...pool].sort((a, b) => keepValue(a, self) - keepValue(b, self))[0]
    if (pick) payload.cardIds = [pick.id]
    return
}if (skillId_pick === 'huangquan_mou_qiaodui_pick') {
    // 巧对：至多两张手牌交给队友，只交 1 张最低价值的牌，避免把关键防御牌交光
    const pick = [...pool].sort((a, b) => keepValue(a, self) - keepValue(b, self))[0]
    if (pick) payload.cardIds = [pick.id]
    return
}if (skillId_pick === 'duanwei_langmie_pick') {
    // 狼灭弃一张牌打1点伤害：弃自己价值最低的牌（手牌/装备）
    const pick = [...pool].sort((a, b) => keepValue(a, self) - keepValue(b, self))[0]
    if (pick) payload.cardIds = [pick.id]
    return
}if (skillId_pick === 'yuanhuan_qushu') {
    // 取书：从弃牌堆非基本牌候选里拿保留价值最高的一张
    const pile = state.discard.filter(c => candidates.includes(c.id) && c.category !== CardCategory.BASIC)
    const pick = pile.sort((a, b) => keepValue(b, self) - keepValue(a, self))[0]
    if (pick) payload.cardIds = [pick.id]
    return
}if (skillId_pick === 'zhugeliang_shi_yuanlv_pick') {
    // 远虑：从本回合中央区候选牌里拿价值最高的一张（每轮每种牌名限一次）
    const central = getCentralCards(state).filter(c => candidates.includes(c.id))
    const pick = central.sort((a, b) => keepValue(b, self) - keepValue(a, self))[0]
    if (pick) payload.cardIds = [pick.id]
    return
}if (skillId_pick === 'xiahouba_tuoxin') {
    // 托心被指定交牌：至少交一张，选自己价值最低的牌
    const pick = [...pool].sort((a, b) => keepValue(a, self) - keepValue(b, self))[0]
    if (pick) payload.cardIds = [pick.id]
    return
}if (skillId_pick === 'luzhi_lu_kejian') {
    // 克坚弃置的是敌方目标手牌 / 装备区的牌（判定区的牌不属于该角色，不在候选里）；
    // 优先弃高价值牌/装备，最多两张；其中的【杀】会回到卢植手里
    const allPool: Card[] = []
    for (const g of state.generals) {
        for (const c of [...g.hand, ...equippedCards(g)]) {
            if (candidates.includes(c.id) && !allPool.some(o => o.id === c.id)) allPool.push(c)
        }
    }
    const pick = allPool.sort((a, b) => keepValue(b, self) - keepValue(a, self))
        .slice(0, Math.min(pickCount, 2)).map(c => c.id)
    if (pick.length > 0) payload.cardIds = pick
    return
}if (skillId_pick === 'luotong_mou_kangming') {
    // 抗明：展示反打牌时优先选能直接造成伤害的牌（杀/决斗/火攻/南蛮/万箭等）
    const usable = pool
    const dmg = usable.filter((c) => isDamageCard(c))
    const pick = [...(dmg.length > 0 ? dmg : usable)].sort((a, b) => keepValue(a) - keepValue(b))[0]
    if (pick) payload.cardIds = [pick.id]
    return
}if (skillId_pick === 'yangci_zu_qieyi_top') {
    // 切议：置顶的牌由下家摸到——下家是己方给价值最高的手牌/装备，下家是敌人给价值最低的废牌
    const topPool = [...pool].sort((a, b) => keepValue(b, self) - keepValue(a, self))
    const topPick = deckTopGoesToFriend(state, targetIndex, playerId) ? topPool[0] : topPool[topPool.length - 1]
    if (topPick) payload.cardIds = [topPick.id]
    else payload.action = 'decline'
    return
}
if (skillId_pick === 'zhongyao_zu_jieli_pick') {
    const jlTarget = state.generals[(ctx.zhongyao_zu_jieli_targetIndex as number) ?? -1]
    const jlMax = Math.max(0, (ctx.zhongyao_zu_jieli_maxSwap as number) ?? 0)
    const jlPool = jlTarget?.hand.filter(c => candidates.includes(c.id)) ?? []
    if (jlMax > 0 && jlPool.length > 0) {
        const sorted = [...jlPool].sort((a, b) => keepValue(a) - keepValue(b))
        const cheapest = sorted.filter(c => keepValue(c) <= 5)
        const picks = (cheapest.length > 0 ? cheapest : sorted.slice(0, 1)).slice(0, jlMax)
        payload.cardIds = picks.map(c => c.id)
    } else if (jlMax > 0) {
        payload.action = 'decline'
    }
    return
}
// 惶汗（族钟毓）：从手牌/装备区挑价值最低的若干张弃置
if (skillId_pick === 'zhongyu_zu_huanghan_pick') {
    const hhNeed = Math.max(0, (ctx.minCount as number) ?? (ctx.count as number) ?? 0)
    const hhPick = lowestValueCards(pool, hhNeed)
    if (hhPick.length > 0) payload.cardIds = hhPick
    return
}
if (skillId_pick === 'zhonghui_zu_yuzhi_reveal') {
    // 迂志：X 是牌名字数，挑字数最多的手牌
    const best = [...pool].sort((a, b) => cardNameLength(b) - cardNameLength(a))[0]
    if (best) payload.cardIds = [best.id]
    return
}
// 鸱张（黄祖）：按伤害牌类型弃对应颜色的安全手牌压响应；手牌宝贵，只在关键命中回合发动。
// 【杀】/【万箭】→ 红牌压红【闪】；【南蛮】/【决斗】→ 黑牌压黑【杀】；【火攻】不靠响应牌，放弃。
if (skillId_pick === 'huangzu_shi_chizhang') {
    const czUse = (ctx as any).huangzu_shi_chizhang_use as
        { cardId?: string; cardName?: string; targetIndices?: number[] } | undefined
    const czName = String(czUse?.cardName ?? '')
    const czTargets = (czUse?.targetIndices ?? [])
        .map(i => state.generals[i])
        .filter((g): g is NonNullable<typeof g> => !!g?.alive && isEnemy(state, g, self.playerId))
    const czDanger = czTargets.some(g => g.hand.length > 0)
    const czUrgent = czTargets.some(g => g.hp <= 2 || g.hand.length >= 2) || self.hand.length >= 4
    if (!czDanger || !czUrgent) {
        payload.action = 'decline'
        return
    }
    const isRed = (c: Card) => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND
    const isBlack = (c: Card) => c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB
    const czSafe = pool.filter(c => !isDodge(c) && !isPeach(c)
        && c.name !== TrickCardName.NEGATE && c.id !== czUse?.cardId)
    const czRed = czSafe.filter(isRed).sort((a, b) => keepValue(a, self) - keepValue(b, self))
    const czBlack = czSafe.filter(isBlack).sort((a, b) => keepValue(a, self) - keepValue(b, self))
    let czWant: Card[][] = []
    if (czName === BasicCardName.ATTACK || czName === TrickCardName.ARROWS) {
        // 红【闪】是主流：有红色安全牌才值得为【杀】弃牌，没有就放弃
        czWant = czRed.length > 0 ? [czRed] : []
    } else if (czName === TrickCardName.BARBARIANS || czName === TrickCardName.DUEL) {
        // 黑【杀】是主流：有黑色安全牌才值得为【南蛮】/【决斗】弃牌
        czWant = czBlack.length > 0 ? [czBlack] : []
    } else {
        payload.action = 'decline'
        return
    }
    if (czWant.length === 0) {
        payload.action = 'decline'
        return
    }
    // 能一波斩杀且目标手牌≥2 时，允许再补另一色形成「两色全封」；
    // 其余情况只弃 1 张，保住黄祖本就紧张的手牌。
    const czOther = czName === BasicCardName.ATTACK || czName === TrickCardName.ARROWS ? czBlack : czRed
    const czTarget = czTargets.slice().sort((a, b) => a.hp - b.hp || b.hand.length - a.hand.length)[0]
    if (czTarget && czTarget.hp <= 2 && czTarget.hand.length >= 2 && czOther.length > 0
        && self.hand.length >= 4) {
        czWant.push(czOther)
    }
    const czPick = czWant.map(list => list[0]).filter((c): c is Card => !!c)
    if (czPick.length === 0) payload.action = 'decline'
    else payload.cardIds = czPick.map(c => c.id)
    return
}
// 拼点选牌：pushPindianPick 里下发的是 `skillId='pindian'`（不是 'pindian_pick'），
// 原先只认 'pindian_pick'，于是下面这几条「按技能反着挑」的分支全部落不到，
// 一律走「挑点数最大的那张」——捐往求输、孤城求不赢、雅俊求赢全被统一口径盖掉了。
if (skillId_pick === 'pindian_pick' || ctx.mode === 'pindian' || skillId_pick === 'pindian') {
    const pinSkill = state.pindian?.skillId ?? ''
    // 捐往（张嶷）：拼点「没赢」才是收益——输家可以把拼点牌里的伤害牌直接打出去，并继续拼点，
    // 于是每次拼输都是一刀。所以反过来挑点数值最小的伤害牌（同点数取最不值钱的），
    // 保证拼点牌里一定有伤害牌，宁可输也不拿【桃】【无懈】去搏赢。
    if (pinSkill === 'zhangni_juanwang') {
        const jwDamage = pool.filter((c) => isSlash(c) || c.name === TrickCardName.DUEL
            || c.name === TrickCardName.BARBARIANS || c.name === TrickCardName.ARROWS
            || c.name === TrickCardName.FIRE_ATTACK)
        const jwPick = [...jwDamage]
            .sort((a, b) => a.value - b.value || keepValue(a) - keepValue(b))[0]
        if (jwPick) payload.cardIds = [jwPick.id]
        else payload.action = 'decline'
        return
    }
    // 孤城（族陆康）：奖励在「没赢」——X=1 才弃对方一张并让本回合【杀】不计次数，
    // 所以反过来挑点数最小的一张去输；同点数里挑最不值钱的，【桃】尽量不拿去拼。
    if (pinSkill === 'lukang_zu_gucheng') {
        const gkNoPeach = pool.filter((c) => !isPeachPindian(c))
        const gkPick = [...(gkNoPeach.length > 0 ? gkNoPeach : pool)]
            .sort((a, b) => a.value - b.value || keepValue(a) - keepValue(b))[0]
        if (gkPick) payload.cardIds = [gkPick.id]
        else payload.action = 'decline'
        return
    }
    // 雅俊②（崔琰）：从手牌里挑点数期望最高的一张拼点
    if (pinSkill === 'cuiyan_yajun') {
        const yjPick = [...pool].sort((a, b) =>
            (b.value * 6 - keepValue(b) * 0.8) - (a.value * 6 - keepValue(a) * 0.8))[0]
        if (yjPick) payload.cardIds = [yjPick.id]
        else payload.action = 'decline'
        return
    }
    // 破锐（乐綝）：弃牌成本优先冗余小牌/装备，保留闪、桃；交牌同样从最不值钱的开始，尽量留住防御牌
if (skillId_pick === 'lechen_porui_cost' || skillId_pick === 'lechen_porui_give') {
    const lpNeed = Math.max(1, Math.min(pickCount, pool.length))
    const lpSafe = pool.filter(c => !isDodge(c) && !isPeach(c) && c.name !== TrickCardName.NEGATE)
    const lpOrder = (lpSafe.length >= lpNeed ? lpSafe : pool).slice()
        .sort((a, b) => keepValue(a, self) - keepValue(b, self))
    const lpPick = lpOrder.slice(0, lpNeed)
    if (lpPick.length > 0) payload.cardIds = lpPick.map(c => c.id)
    else payload.action = 'decline'
    return
}
// 逐日（谋姜维）：用不出去的大点牌拼点（赢了还能拿回来用），优先避开闪/桃等防御牌
    if (pinSkill === 'jiangwei_mou_zhuri') {
        const zrSafe = pool.filter(c => !isDodge(c) && !isPeach(c) && c.name !== TrickCardName.NEGATE)
        const zrPool = zrSafe.length > 0 ? zrSafe : pool
        const zrPick = [...zrPool].sort((a, b) => (b.value - a.value) || (keepValue(a) - keepValue(b)))[0]
        if (zrPick) payload.cardIds = [zrPick.id]
        else payload.action = 'decline'
        return
    }
    // 陷阵（界高顺）：用高点数废牌拼点，保留红桃闪/桃做回合外防御，不拿关键防御牌去拼
    if (pinSkill === 'gaoshun_xianzhen') {
        const xzSafe = pool.filter(c => !isDodge(c) && !isPeach(c) && c.name !== TrickCardName.NEGATE)
        const xzPick = [...xzSafe].sort((a, b) => (b.value - a.value) || (keepValue(a) - keepValue(b)))[0]
        if (xzPick) payload.cardIds = [xzPick.id]
        else payload.action = 'decline'
        return
    }
    // 承诏（董承）：拼点用大点废牌，不拿闪/桃/无懈等关键防御去拼
    if (pinSkill === 'dongcheng_chengzhao') {
        const ccSafe = pool.filter(c => !isDodge(c) && !isPeach(c) && c.name !== TrickCardName.NEGATE)
        const ccPool = ccSafe.length > 0 ? ccSafe : pool
        const ccPick = [...ccPool].sort((a, b) => (b.value - a.value) || (keepValue(a) - keepValue(b)))[0]
        if (ccPick) payload.cardIds = [ccPick.id]
        else payload.action = 'decline'
        return
    }
    // 死志（SP貂蝉）：优先用红色大点拼点——赢且拼点牌为红色立即终止重复流程；
// 没有红色大点时退而求点数最大（赢了至少不累计没赢次数），同点保留价值低的优先。
    if (pinSkill === 'diaochan_sp_sizhi') {
        const szRed = pool.filter(c => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND)
        const szRedBig = szRed.filter(c => c.value >= 9)
        const szFrom = szRedBig.length > 0 ? szRedBig : pool
        const szPick = [...szFrom].sort((a, b) =>
            (b.value - a.value)
            || ((b.suit === CardSuit.HEART || b.suit === CardSuit.DIAMOND ? 1 : 0)
                - (a.suit === CardSuit.HEART || a.suit === CardSuit.DIAMOND ? 1 : 0))
            || (keepValue(a, self) - keepValue(b, self)))[0]
        if (szPick) payload.cardIds = [szPick.id]
        else payload.action = 'decline'
        return
    }
    // 驱虎（界荀彧）：用大点非防御废牌拼点求胜，尽量不拿闪/桃/无懈去拼
    if (pinSkill === 'xunyu_quhu_skill') {
        const qhSafe = pool.filter(c => !isDodge(c) && !isPeach(c) && c.name !== TrickCardName.NEGATE)
        const qhFrom = qhSafe.length > 0 ? qhSafe : pool
        const qhPick = [...qhFrom].sort((a, b) => b.value - a.value || keepValue(a, self) - keepValue(b, self))[0]
        if (qhPick) payload.cardIds = [qhPick.id]
        else payload.action = 'decline'
        return
    }
    // 天义（界太史慈）：想赢就出大点、避开闪/桃/无懈；手上有两张以上【杀】时用点数最大的【杀】拼点
    // （酣战②结算后可回收拼点牌中点数最大的【杀】，相当于无损拆），唯一【杀】要留着输出，不拿去拼。
    if (pinSkill === 'taishici_tianyi') {
        const tySlashes = pool.filter(c => isSlash(c))
        const tySafe = pool.filter(c => !isDodge(c) && !isPeach(c) && c.name !== TrickCardName.NEGATE)
        let tyPick: typeof pool[number] | undefined
        if (tySlashes.length >= 2) {
            tyPick = [...tySlashes].sort((a, b) => b.value - a.value || keepValue(a, self) - keepValue(b, self))[0]
        } else {
            const tyNonSlash = tySafe.filter(c => !isSlash(c))
            const tyFrom = tyNonSlash.length > 0 ? tyNonSlash : (tySafe.length > 0 ? tySafe : pool)
            tyPick = [...tyFrom].sort((a, b) => b.value - a.value || keepValue(a, self) - keepValue(b, self))[0]
        }
        if (tyPick) payload.cardIds = [tyPick.id]
        else payload.action = 'decline'
        return
    }
    // 其余拼点：点数决定胜负，手牌价值决定代价，按“点数×6 − 保留价值×0.8”取期望最高者
    const pindianBest = [...pool].sort((a, b) =>
        (b.value * 6 - keepValue(b) * 0.8) - (a.value * 6 - keepValue(a) * 0.8))[0]
    if (pindianBest) payload.cardIds = [pindianBest.id]
    else payload.action = 'decline'
    return
}
// 峻攻（高览）：弃置 X 张牌，优先废牌（手牌与装备区都算）
if (skillId_pick === 'gaolan_jungong_discard') {
    const jgCost = Math.max(1, (ctx.gaolan_jungong_cost as number) ?? 1)
    const jgAll = [...self.hand, ...equippedCards(self)]
        .filter((c) => candidates.length === 0 || candidates.includes(c.id))
        .sort((a, b) => keepValue(a) - keepValue(b))
    payload.cardIds = jgAll.slice(0, Math.min(jgCost, jgAll.length)).map((c) => c.id)
    if (payload.cardIds.length < jgCost) payload.action = 'decline'
    return
}
if (skillId_pick === 'xunchen_zu_sankuang_give') {
    // 三恇：只有下限是强制的，交出保留价值最低的牌
    const skCount = Math.max(0, Number(ctx.minCount ?? 0))
    payload.cardIds = lowestValueCards(pool, Math.min(skCount, pool.length))
    if (payload.cardIds.length === 0) payload.action = 'decline'
    return
}
if (skillId_pick === 'doudizhu_feiyang' || skillId_pick === 'huanle_feiyang') {
    // 飞扬：弃两张最没用的手牌。手牌在确认之后可能已被前面的结算
    // 用掉，凑不满两张时只能放弃——给不足张数的负载会被引擎整条拒绝。
    if (pool.length < 2) {
        payload.action = 'decline'
        return
    }
    payload.cardIds = lowestValueCards(pool, 2)
    return
}
if (skillId_pick === 'machao_jie_tieqi_keep') {
    // 铁骑：同花色牌都已由 candidateCardIds 过滤，弃价值最低的一张保住出闪机会
    payload.cardIds = lowestValueCards(pool, 1)
    return
}
if (skillId_pick === 'lusu_haoshi_give') {
    // 好施：须交出固定张数的牌，挑最没用的给
    payload.cardIds = lowestValueCards(pool, Math.min(pool.length, Math.max(1, pickCount)))
    return
}
if (skillId_pick === 'pangtong_sp_guolun') {
    // 过论：出点数最小的牌，交换前点数小的一方摸一张
    const glPick = [...pool].sort((a, b) => a.value - b.value)[0]
    if (glPick) payload.cardIds = [glPick.id]
    else payload.action = 'decline'
    return
}
if (skillId_pick === 'feiyi_yanru_discard') {
    // 晏如：只需弃到下限，挑最没用的
    const feiyi_yanru_min = Math.max(1, (ctx.feiyi_yanru_min as number) ?? 1)
    payload.cardIds = lowestValueCards(pool, Math.min(pool.length, feiyi_yanru_min))
    return
}
if (skillId_pick === 'liujinliupei_qixin_pick') {
    // 契心②：手牌里的基本牌，优先用【杀】压敌人，其次【桃】/【酒】，兜底取保留价值最低的
    const slashPick = [...pool].filter((c) => isSlash(c))
        .sort((a, b) => keepValue(a) - keepValue(b))[0]
    const chosen = slashPick ?? pool.find((c) => isPeach(c))
        ?? pool.find((c) => c.name === 'wine')
        ?? [...pool].sort((a, b) => keepValue(a) - keepValue(b) || a.id.localeCompare(b.id))[0]
    if (chosen) payload.cardIds = [chosen.id]
    return
}
if (skillId_pick === 'wujing_heji') {
    // 合击：优先用实体【杀】/【决斗】（不为转化牌才能随机摸红牌），再挑价值最低的；
    // 没有实体牌时才退而用可转化牌
    const hjPhysical = pool.filter((c) => isSlash(c) || c.name === TrickCardName.DUEL)
    payload.cardIds = lowestValueCards(hjPhysical.length > 0 ? hjPhysical : pool, 1)
    return
}
if (skillId_pick === 'zhanghe_sp_zhouxuan') {
    // 周旋：手牌充足且回合外还能打出（闪/杀/桃/酒/无懈）时，置 3-5 张换后续摸牌；
    // 优先把回合外用不出去的牌置上，保住防御牌
    const outdoorUseful = (c: Card) => isDodge(c) || isSlash(c) || isPeach(c)
        || c.name === 'wine' || c.name === 'negate'
    const spare = pool.filter((c) => !outdoorUseful(c))
    const useful = pool.filter((c) => outdoorUseful(c))
    const wantCount = pool.length >= 5 && useful.length >= 2
        ? Math.min(5, Math.max(3, pool.length - useful.length))
        : Math.max(1, Math.min(2, pool.length))
    const picked = lowestValueCards(spare, Math.min(wantCount, spare.length))
    if (picked.length < wantCount) {
        picked.push(...lowestValueCards(useful, wantCount - picked.length))
    }
    payload.cardIds = picked.slice(0, Math.min(pickCount > 0 ? pickCount : 5, picked.length))
    return
}
if (skillId_pick === 'wenyang_quedi_discard') {
    // 却敌：弃最没用的一张基本牌换伤害+1
    payload.cardIds = lowestValueCards(pool, 1)
    return
}
if (skillId_pick === 'xunyu_jieming') {
    // 节命：手牌弃置至 X 张，挑最没用的弃
    payload.cardIds = lowestValueCards(pool, Math.min(pickCount, pool.length))
    return
}
if (skillId_pick === 'guanqiujian_hongju') {
    // 鸿举：用最没用的手牌换“荣”，觉醒优先
    payload.cardIds = lowestValueCards(pool, Math.min(pickCount, pool.length))
    return
}
if (skillId_pick === 'guanqiujian_qingce') {
    payload.cardIds = lowestValueCards(pool, 1)
    return
}
if (skillId_pick === 'bulianshi_anxu_give') {
    // 安恤：展示获得的牌交给手牌较少者——给队友留好牌，给对手丢废牌
    const receiver = state.generals[(ctx.bulianshi_anxu_receiverIndex as number) ?? -1]
    const sorted = [...pool].sort((a, b) => keepValue(a) - keepValue(b))
    const chosen = receiver && !isEnemy(state, receiver, playerId)
        ? sorted[sorted.length - 1]
        : sorted[0]
    if (chosen) payload.cardIds = [chosen.id]
    else payload.action = 'decline'
    return
}
if (skillId_pick === 'chengpu_chunlao') {
    const slashes = pool.filter((c) => isSlash(c))
    if (slashes.length > 0) payload.cardIds = lowestValueCards(slashes, Math.min(2, slashes.length))
    return
}
// 捷悟（族杨修）：优先展示与所用牌同花色的牌（可摸一张），否则挑最没用的
if (skillId_pick === 'yangxiu_zu_jiewu_show') {
    const jwVictim = state.generals[(ctx.yangxiu_zu_jiewu_victimIndex as number) ?? -1]
    const jwSuit = ctx.yangxiu_zu_jiewu_cardSuit as string | undefined
    const jwPool = (jwVictim?.hand ?? [])
        .filter((c) => candidates.length === 0 || candidates.includes(c.id))
    const jwSame = jwSuit ? jwPool.find((c) => String(c.suit) === jwSuit) : undefined
    const jwPick = jwSame ?? [...jwPool].sort((a, b) => keepValue(a) - keepValue(b))[0]
    if (jwPick) payload.cardIds = [jwPick.id]
    else payload.action = 'decline'
    return
}
// 捷悟②：置顶的牌由下家摸到——下家是己方给价值最高的那张，下家是敌人给最没用的
if (skillId_pick === 'yangxiu_zu_jiewu_top') {
    const jwRich = state.generals[(ctx.yangxiu_zu_jiewu_top_richIndex as number) ?? -1]
    const jwTopPool = (jwRich?.hand ?? [])
        .filter((c) => candidates.length === 0 || candidates.includes(c.id))
        .sort((a, b) => keepValue(b, self) - keepValue(a, self))
    const jwTop = deckTopGoesToFriend(state, targetIndex, playerId)
        ? jwTopPool[0]
        : jwTopPool[jwTopPool.length - 1]
    if (jwTop) payload.cardIds = [jwTop.id]
    return
}
// 坚白②（族陆郁生）：交出去的牌保留次数越多摸得越多 —— 先比保留次数，再挑价值低的
if (skillId_pick === 'luyusheng_zu_jianbai_end_card') {
    const jbKept = self.jianbaiKept ?? {}
    const jbPool = self.hand
        .filter((c) => candidates.length === 0 || candidates.includes(c.id))
    const jbPick = [...jbPool].sort((a, b) =>
        ((jbKept[b.id] ?? 0) - (jbKept[a.id] ?? 0)) || (keepValue(a) - keepValue(b)))[0]
    if (jbPick) payload.cardIds = [jbPick.id]
    return
}
// 款曲（族陆昙）：项1「弃置至多两张牌」由执行者自选。
// - 自己执行：按后续项算出手牌数→体力值要弃几张，凑满「手牌＝体力」拿偷牌与转嫁；
// - 目标执行剩余项：只是被迫弃牌，挑价值最低的至多两张弃掉。
if (skillId_pick === 'lutan_zu_kuqu_discard') {
    const kqdOwner = Number(ctx.lutan_zu_kuqu_chain_owner ?? targetIndex)
    const kqdRest = ((ctx.lutan_zu_kuqu_chain_rest as number[] | undefined) ?? [])
    if (kqdOwner === targetIndex) {
        let kqdHp = self.hp
        if (kqdRest.includes(2)) kqdHp -= 1
        if (kqdRest.includes(3) && kqdHp < self.maxHp) kqdHp += 1
        const kqdNeed = Math.max(0, Math.min(2, pool.length, self.hand.length - kqdHp))
        if (kqdNeed > 0) payload.cardIds = lowestValueCards(pool, kqdNeed)
        else payload.action = 'decline'
        return
    }
    const kqdTake = Math.min(2, pool.length)
    if (kqdTake > 0) payload.cardIds = lowestValueCards(pool, kqdTake)
    return
}
if (skillId_pick === 'gongsunzan_mou_jiaodi_discard' || skillId_pick === 'gongsunzan_mou_jiaodi_gain') {
    // 剿狄：弃目标区域牌/拿目标手牌，候选属于目标而非自己；handler 不支持 decline，必须提交候选牌
    const jdVictim = state.generals[Number(ctx.gongsunzan_mou_jiaodi_target ?? -1)]
    const jdCands = (ctx.candidateCardIds as string[] | undefined) ?? []
    if (!jdVictim?.alive) {
        if (jdCands.length > 0) payload.cardIds = [jdCands[0]]
        else payload.action = 'decline'
        return
    }
    const jdAvail = [...jdVictim.hand, ...equippedCards(jdVictim)].filter((c) => jdCands.includes(c.id))
    const jdEnemy = isEnemy(state, jdVictim, playerId)
    const jdSorted = [...jdAvail].sort((a, b) => keepValue(a, self) - keepValue(b, self))
    const jdPick = jdEnemy ? jdSorted[jdSorted.length - 1] : jdSorted[0]
    if (jdPick) payload.cardIds = [jdPick.id]
    else if (jdCands.length > 0) payload.cardIds = [jdCands[0]]
    else payload.action = 'decline'
    return
}
if (skillId_pick === 'guanyu_mou_juao') {
    // 倨傲：优先把废牌/冗余牌转成即时收益，桃、闪、无懈等自保牌尽量留在手里
    const juaoSafe = pool.filter((c) => !isDodge(c) && !isPeach(c) && c.name !== TrickCardName.NEGATE)
    const juaoPick = lowestValueCards(juaoSafe.length > 0 ? juaoSafe : pool, 1)[0]
    if (juaoPick) payload.cardIds = [juaoPick]
    else payload.action = 'decline'
    return
}
if (skillId_pick === 'guanyu_mou_weishi') {
    const wRaw = ctx.guanyu_mou_weishi_use as
        | { kind?: string; count?: number }
        | undefined
    if (wRaw?.kind === 'invalidate') {
        const need = Math.max(1, Number(wRaw.count ?? Math.ceil(self.hand.length / 2)))
        const wSafe = pool.filter((c) => !isDodge(c) && !isPeach(c) && c.name !== TrickCardName.NEGATE)
        const wPool = wSafe.length >= need ? wSafe : pool
        payload.cardIds = lowestValueCards(wPool, Math.min(need, wPool.length))
        return
    }
    if (wRaw?.kind === 'attack') {
        // 威势②：补到的牌里挑一张最不值得留的可用【杀】反打
        const wSlash = lowestValueCards(pool, 1)[0]
        if (wSlash) payload.cardIds = [wSlash]
        else payload.action = 'decline'
        return
    }
}
if (skillId_pick === 'lingju_jieyuan_atk' || skillId_pick === 'lingju_jieyuan_def') {
    // 竭缘：优先弃无用小牌支付，桃、闪、无懈等关键响应牌保留
    const ljSafe = pool.filter((c) => !isDodge(c) && !isPeach(c) && c.name !== TrickCardName.NEGATE)
    const ljPick = lowestValueCards(ljSafe.length > 0 ? ljSafe : pool, 1)[0]
    if (ljPick) payload.cardIds = [ljPick]
    else payload.action = 'decline'
    return
}
if (skillId_pick === 'caoxiu_jie_qingxi') {
    payload.cardIds = lowestValueCards(pool, Math.max(1, pickCount))
    return
}
// 乱斗版扩展（四）：新增武将选牌
if (skillId_pick === 'liru_fencheng_discard') {
    // 焚城：弃最少但要满足下限
    const need = Math.max(1, (ctx.liru_fencheng_need as number) ?? 1)
    payload.cardIds = lowestValueCards(pool, Math.min(pool.length, need))
    return
}
if (skillId_pick === 'sunxiu_xingxue') {
    // 兴学：把最没用的手牌置于牌堆顶
    payload.cardIds = lowestValueCards(pool, 1)
    return
}
if (skillId_pick === 'zhangxiu_congjian_give') {
    // 从谏：交装备牌自己摸两张、其他牌只摸一张；装备按低保留价值优先
    const cjScore = (c: Card) => keepValue(c) - (c.category === CardCategory.EQUIPMENT ? 40 : 0)
    const cjPick = [...pool].sort((a, b) => cjScore(a) - cjScore(b))[0]
    payload.cardIds = cjPick ? [cjPick.id] : []
    return
}
if (skillId_pick === 'liru_mieji_give') {
    payload.cardIds = lowestValueCards(pool, 1)
    return
}
if (skillId_pick === 'liru_mieji_extra') {
    payload.cardIds = lowestValueCards(pool, Math.min(pool.length, Math.max(1, pickCount)))
    return
}
if (skillId_pick === 'liru_mieji' || skillId_pick === 'sunxiu_yanzhu') {
    payload.cardIds = lowestValueCards(pool, Math.min(pool.length, Math.max(1, pickCount)))
    return
}
// ══ 乱斗版扩展（五）：新增武将选牌 ══
if (skillId_pick === 'zhangsong_xiantu_give') {
    // 献图：按数交出等量牌；适配队友用牌习惯（菜刀给杀、辅助给锦囊/装备），
    // 桃/闪/无懈尽量留在自己手里，别把关键防御牌全交光
    const xtTo = state.generals[Number(ctx.zhangsong_xiantu_giveToIndex ?? -1)]
    const xtNeed = Math.max(1, Math.min(Number(ctx.zhangsong_xiantu_giveCount ?? pickCount ?? 1), pool.length))
    if (pool.length > 0) {
        const xtSlashInHand = xtTo?.hand.filter((c) => isSlash(c)).length ?? 0
        const xtIsFighter = xtSlashInHand >= 1 || !!xtTo?.equip?.weapon
        const xtGiveScore = (c: Card) => {
            if (c.name === BasicCardName.PEACH || isDodge(c) || c.name === TrickCardName.NEGATE) return 0
            if (xtIsFighter && isSlash(c)) return 120
            if (!xtIsFighter && c.category === CardCategory.TRICK) return 105
            if (c.category === CardCategory.EQUIPMENT) return xtIsFighter ? 70 : 95
            if (c.category === CardCategory.TRICK) return xtIsFighter ? 90 : 80
            if (isSlash(c)) return xtIsFighter ? 100 : 55
            if (c.name === BasicCardName.WINE) return xtIsFighter ? 85 : 30
            return 40
        }
        const xtPicks = [...pool]
            .sort((a, b) => xtGiveScore(b) - xtGiveScore(a)
                || keepValue(a, self) - keepValue(b, self) || a.id.localeCompare(b.id))
            .slice(0, xtNeed)
        if (xtPicks.length > 0) payload.cardIds = xtPicks.map((c) => c.id)
        else payload.action = 'decline'
    } else {
        payload.action = 'decline'
    }
    return
}
if (skillId_pick === 'zhuran_danshou_cost') {
    // 胆守可用装备凑数：手牌不足时必须把候选里的装备一并计入，
    // 否则引擎按 exactCount 要求满额，AI 给不够张数会被整条拒绝
    const dsAll = [...self.hand, ...equippedCards(self)]
    const dsPool = candidates.length > 0
        ? dsAll.filter((c) => candidates.includes(c.id))
        : dsAll
    payload.cardIds = [...dsPool]
        .sort((a, b) => keepValue(a) - keepValue(b))
        .slice(0, Math.max(1, pickCount))
        .map((c) => c.id)
    return
}
// 知略·移动（星张郃）：最优先搬走己方/自己判定区的延时锦囊贴给敌人（乐不思蜀收益最高），
// 其次拆敌人价值最高的装备；纯敌方判定牌只在无其他牌时兜底
if (skillId_pick === 'zhanghe_xing_zhilue_pick') {
    const owners = (ctx.zhanghe_xing_zhilue_cardOwners as Record<string, number>) ?? {}
    const cardOf = (ownerIdx: number, id: string): any =>
        [...state.generals[ownerIdx]?.judgeZone ?? [], ...Object.values(state.generals[ownerIdx]?.equip ?? {}).filter(Boolean) as any[]]
            .find((c: any) => c?.id === id)
    const fieldPool = candidates
        .map((id) => ({ id, owner: state.generals[owners[id]], ownerIdx: owners[id] }))
        .filter(({ owner }) => !!owner?.alive)
    const allyJudgeFirst = fieldPool
        .filter(({ owner, id }) => !isEnemy(state, owner, playerId) && owner.judgeZone.some((c) => c.id === id))
        .sort((a, b) => {
            const ca = cardOf(a.ownerIdx, a.id)
            const cb = cardOf(b.ownerIdx, b.id)
            const pa = ca && String(ca.name) === 'le_bu' ? 2 : 1
            const pb = cb && String(cb.name) === 'le_bu' ? 2 : 1
            return pb - pa || (cb?.value ?? 0) - (ca?.value ?? 0)
        })[0]
    const keepOf = (ownerIdx: number, id: string): number => {
        const c = cardOf(ownerIdx, id)
        return c ? keepValue(c) : 0
    }
    const enemyEquip = fieldPool
        .filter(({ owner, id }) => isEnemy(state, owner, playerId)
            && Object.values(owner.equip).some((c: any) => c?.id === id))
        .sort((a, b) => keepOf(b.ownerIdx, b.id) - keepOf(a.ownerIdx, a.id))[0]
    const fallback = [...fieldPool]
        .sort((a, b) => keepOf(b.ownerIdx, b.id) - keepOf(a.ownerIdx, a.id))[0]
    const pick = allyJudgeFirst ?? enemyEquip ?? fallback
    if (pick) payload.cardIds = [pick.id]
    else payload.action = 'decline'
    return
}if (skillId_pick === 'zhonghui_quanji') {
    // 权计：把最没用的手牌置于钟会的武将牌上
    payload.cardIds = lowestValueCards(pool, 1)
    return
}
if (skillId_pick === 'fuhuanghou_xuanqiu_give') {
    // 求援：交出一张同类别不同名的牌（挑最便宜的）
    payload.cardIds = lowestValueCards(pool, 1)
    return
}
// 嬉战（花鬘）：花色决定效果——♥无中生有、♦火杀当前回合角色、♣铁索、♠令其视为使用酒。
// 对敌人避免♠（送酒）；能斩杀优先♦，否则优先♥过牌；对队友优先♠配合酒杀，其次♥过牌。
if (skillId_pick === 'huaman_xizhan_pick') {
    const hxTarget = state.generals[Number(ctx.huaman_xizhan_target ?? -1)]
    const hxEnemy = !!hxTarget && isEnemy(state, hxTarget, playerId)
    let preferred: CardSuit[]
    if (hxEnemy) {
        const lethalDiamond = hxTarget.alive && hxTarget.hp <= 1
        preferred = lethalDiamond
            ? [CardSuit.DIAMOND, CardSuit.HEART, CardSuit.CLUB, CardSuit.SPADE]
            : [CardSuit.HEART, CardSuit.DIAMOND, CardSuit.CLUB, CardSuit.SPADE]
    } else {
        preferred = [CardSuit.SPADE, CardSuit.HEART, CardSuit.CLUB, CardSuit.DIAMOND]
    }
    let hxPick: Card | undefined
    for (const suit of preferred) {
        const matched = pool.filter((c) => c.suit === suit)
            .sort((a, b) => keepValue(a, self) - keepValue(b, self))
        if (matched.length > 0) {
            hxPick = matched[0]
            break
        }
    }
    if (hxPick) payload.cardIds = [hxPick.id]
    return
}
if (skillId_pick === 'huangquan_mou_tuicheng_pick') {
    // 推诚交回：按保留值从低到高交出（由调用方排除本回合刚给你的牌）
    const tcCount = Math.max(1, Number(ctx.count ?? ctx.huangquan_mou_tuicheng_count ?? 1) || 1)
    if (pool.length > 0) payload.cardIds = lowestValueCards(pool, Math.min(tcCount, pool.length))
    return
}
if (skillId_pick === 'menghuo_jie_huoshou_pick') {
    // 界孟获【祸首①】：其他角色使用【南蛮入侵】造成伤害时，弃1张手牌令其伤害+1 或失去1点体力。
    // 目标是敌方且手里有牌时先弃最不值钱的一张打加伤；目标是友方/自己或没牌时不发动（选项窗口为人工兜底）。
    const hsTarget = state.generals[Number(ctx.menghuo_jie_huoshou_targetIndex ?? -1)]
    const hsEnemyHit = !!hsTarget && hsTarget.alive && isEnemy(state, hsTarget, playerId)
    if (hsEnemyHit && pool.length > 0) payload.cardIds = lowestValueCards(pool, 1)
    else payload.action = 'decline'
    return
}
if (skillId_pick === 'caochong_renxin' || skillId_pick === 'caochong_shu_renxin') {
    // 仁心：优先弃置手牌里的装备牌，其次装备区最不值钱的那张；装备区尽量保住防具
    const rxHandEquip = pool.filter((c) => c.category === CardCategory.EQUIPMENT)
    if (rxHandEquip.length > 0) {
        payload.cardIds = lowestValueCards(rxHandEquip, 1)
        return
    }
    const rxEquipped = [...equippedCards(self)].sort((a, b) =>
        Number(a.equipSlot === EquipSlot.ARMOR) - Number(b.equipSlot === EquipSlot.ARMOR)
        || keepValue(a) - keepValue(b))[0]
    if (rxEquipped) payload.cardIds = [rxEquipped.id]
    return
}
// 去疾（司马朗）：弃两张牌。优先低保留价值的冗余牌（不把桃/闪凑进去）；残血（当前体力≤2）时
// 尽量避免弃黑色牌，防止先失去 1 点体力把自己压进濒死（攻略：弃黑牌前确认血线与回血手段）。
if (skillId_pick === 'simalang_quji_pay') {
    const qjCards = pool.slice(0, Math.min(pool.length, 12))
    let qjBest: Card[] = []
    let qjBestScore = Number.POSITIVE_INFINITY
    const qjLowHp = self.hp <= 2
    for (let i = 0; i < qjCards.length; i++) {
        for (let j = i + 1; j < qjCards.length; j++) {
            const pair = [qjCards[i], qjCards[j]]
            const hasBlack = pair.some(c => c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB)
            const score = pair.reduce((sum, c) => sum + keepValue(c, self), 0) + (qjLowHp && hasBlack ? 100 : 0)
            if (score < qjBestScore) { qjBestScore = score; qjBest = pair }
        }
    }
    if (qjBest.length === 2) payload.cardIds = qjBest.map(c => c.id)
    else payload.action = 'decline'
    return
}
if (skillId_pick === 'mizhu_ziyuan') {
    // 资援：找出一组点数之和恰为 13 的牌（保留大牌，优先丢小点）
    const zySorted = [...pool].sort((a, b) => a.value - b.value)
    const zyTargetSum = 13
    let bestPick: Card[] = []
    let bestScore = Number.POSITIVE_INFINITY
    const walk = (start: number, sum: number, acc: Card[]) => {
        if (sum === zyTargetSum) {
            const score = acc.reduce((s, c) => s + keepValue(c), 0)
            if (score < bestScore) {
                bestScore = score
                bestPick = [...acc]
            }
            return
        }
        for (let i = start; i < zySorted.length; i++) {
            if (sum + zySorted[i].value > zyTargetSum) break
            acc.push(zySorted[i])
            walk(i + 1, sum + zySorted[i].value, acc)
            acc.pop()
        }
    }
    walk(0, 0, [])
    if (bestPick.length > 0) payload.cardIds = bestPick.map((c) => c.id)
    else payload.action = 'decline'
    return
}
if (skillId_pick === 'yufan_zongxuan' || skillId_pick === 'yufan_jie_zongxuan') {
    // 纵玄：置回牌堆顶的牌由下家摸到——下家是己方就全部按价值从高到低放回；
    // 下家是敌人只放回价值最低的废牌（keepValue ≤ 60），没有废牌就放弃，不把好牌白送给敌方
    const zxCards = getCentralCards(state).filter((c) => candidates.includes(c.id))
    const zxFriend = deckTopGoesToFriend(state, targetIndex, playerId)
    const zxPick = zxFriend
        ? [...zxCards].sort((a, b) => keepValue(b, self) - keepValue(a, self))
        : zxCards.filter((c) => keepValue(c, self) <= 60).sort((a, b) => keepValue(a, self) - keepValue(b, self))
    if (zxPick.length > 0) payload.cardIds = zxPick.map((c) => c.id)
    else payload.action = 'decline'
    return
}
if (skillId_pick === 'wangguang_zu_lilun_pick') {
    // 离论：候选含手牌与装备区；优先重铸「重铸后就能用」的牌名（杀/桃/装备/锦囊），再比总价值
    const byName = new Map<string, Card[]>()
    for (const card of pool) {
        const key = String(card.name)
        const arr = byName.get(key) ?? []
        if (!arr.includes(card)) arr.push(card)
        byName.set(key, arr)
    }
    const usableBonus = (c: Card): number => {
        if (c.category === CardCategory.EQUIPMENT) return 28
        if (isSlash(c)) {
            const hit = state.generals.some(g => g.alive && g !== self
                && isEnemy(state, g, playerId) && getAttackRange(self, g, state.generals).inRange)
            return hit ? 34 : 8
        }
        if (c.name === BasicCardName.PEACH) return self.hp < self.maxHp ? 26 : 0
        if (c.name === BasicCardName.WINE) return self.hand.some(x => isSlash(x)) ? 16 : 0
        if (c.category === CardCategory.TRICK && c.name !== TrickCardName.NEGATE) return 18
        if (isDodge(c)) return 4
        return 0
    }
    const pair = [...byName.values()]
        .filter((arr) => arr.length >= 2)
        .sort((a, b) => (keepValue(a[0]) + keepValue(a[1]) - usableBonus(a[0]))
            - (keepValue(b[0]) + keepValue(b[1]) - usableBonus(b[0])))[0]
    if (pair) payload.cardIds = pair.slice(0, 2).map((c) => c.id)
    else payload.action = 'decline'
    return
}
// 简远 / 沉雅：重铸低价值牌；全是高价值牌就放弃，避免把桃闪换掉
if (skillId_pick === 'wanglun_zu_jianyuan_pick' || skillId_pick === 'wanghun_zu_chenya_pick') {
    const worth = pool
        .filter(c => keepValue(c) <= 55)
        .sort((a, b) => keepValue(a) - keepValue(b))
    if (worth.length > 0) payload.cardIds = worth.map(c => c.id)
    else payload.action = 'decline'
    return
}
// 抚循·交牌：给最低价值的牌
if (skillId_pick === 'wanghun_zu_fuxun_give') {
    payload.cardIds = lowestValueCards(pool, 1)
    if (payload.cardIds.length === 0) payload.action = 'decline'
    return
}
// 抚循·转化代价：挑最低价值的牌；变【酒】时尽量保留最后一张【杀】
if (skillId_pick === 'wanghun_zu_fuxun_convert_cost') {
    const convertName = String(ctx.wanghun_zu_fuxun_convertName ?? '')
    const slashCount = pool.filter(c => isSlash(c)).length
    const sorted = [...pool].sort((a, b) => keepValue(a) - keepValue(b))
    const pick = (convertName === 'wine' && slashCount <= 1
        ? sorted.find(c => !isSlash(c)) : undefined) ?? sorted[0]
    if (pick) payload.cardIds = [pick.id]
    else payload.action = 'decline'
    return
}
// 驳龙·给牌 / 付牌：敌方目标时装备牌最后交，先交手里的废牌
if (skillId_pick === 'wangling_zu_bolong_give') {
    const blTarget = state.generals[Number(ctx.wangling_zu_bolong_targetIndex ?? -1)]
    const blFoe = !!blTarget?.alive && isEnemy(state, blTarget, playerId)
    const blScore = (c: Card) => keepValue(c) + (blFoe && c.category === CardCategory.EQUIPMENT ? 35 : 0)
    const blPick = [...pool].sort((a, b) => blScore(a) - blScore(b))[0]
    payload.cardIds = blPick ? [blPick.id] : []
    return
}
if (skillId_pick === 'wangling_zu_bolong_pay') {
    const blOwner = state.generals[Number(ctx.wangling_zu_bolong_ownerIndex ?? -1)]
    const blFoe = !!blOwner?.alive && isEnemy(state, blOwner, playerId)
    const blScore = (c: Card) => keepValue(c) + (blFoe && c.category === CardCategory.EQUIPMENT ? 35 : 0)
    const blNeed = Math.min(pool.length, Math.max(1, pickCount))
    const blPick = [...pool].sort((a, b) => blScore(a) - blScore(b)).slice(0, blNeed)
    payload.cardIds = blPick.map((c) => c.id)
    return
}
// 铭戒②：从本回合弃牌堆候选里挑最值得复用的一张
if (skillId_pick === 'wangyun_zu_mingjie_reuse') {
    const central = getCentralCards(state).filter(c => candidates.includes(c.id))
    const score = (c: Card): number => {
        if (c.category === CardCategory.EQUIPMENT) {
            const slot = (c as Card & { equipSlot?: keyof typeof self.equip }).equipSlot
            return slot && !self.equip[slot] ? 80 : 52
        }
        if (isSlash(c)) {
            const hit = state.generals.some(g => g.alive && g !== self && isEnemy(state, g, playerId)
                && getAttackRange(self, g, state.generals).inRange)
            return hit ? 84 : 15
        }
        if (c.name === BasicCardName.PEACH) return self.hp < self.maxHp ? 82 : 10
        if (c.name === BasicCardName.WINE) return self.hand.some(x => isSlash(x)) ? 55 : 20
        if (c.category === CardCategory.TRICK) {
            if (c.name === TrickCardName.DRAW_TWO) return 86
            if (c.name === TrickCardName.PEACH_GARDEN) return self.hp < self.maxHp ? 70 : 45
            if (c.name === TrickCardName.STEAL) return 68
            if (c.name === TrickCardName.DISMANTLE) return 64
            if (c.name === TrickCardName.DUEL || c.name === TrickCardName.FIRE_ATTACK) return 66
            if (c.name === TrickCardName.BARBARIANS || c.name === TrickCardName.ARROWS) return 58
            return 48
        }
        return 25
    }
    const best = [...central].sort((a, b) => score(b) - score(a))[0]
    // 允许依次使用多张：只继续使用有实际收益的牌，价值低时主动停手
    if (best && score(best) >= 40) payload.cardIds = [best.id]
    else payload.action = 'decline'
    return
}
// 剩墨：优先选非极值点数（还能印基本牌）、留在手里价值高的一张
if (skillId_pick === 'wangmingshan_zu_shengmo_pick') {
    const central = getCentralCards(state).filter(c => candidates.includes(c.id))
    const vals = getCentralCards(state).map(c => c.value)
    const maxV = Math.max(...vals)
    const minV = Math.min(...vals)
    const nonExtreme = central.filter(c => c.value !== maxV && c.value !== minV)
    const pick = [...(nonExtreme.length > 0 ? nonExtreme : central)]
        .sort((a, b) => keepValue(b) - keepValue(a) || a.value - b.value)[0]
    if (pick) payload.cardIds = [pick.id]
    else payload.action = 'decline'
    return
}
// 调度（吕范）：从目标装备区挑价值最高的一张
if (skillId_pick === 'lvfan_diaodu') {
    const src = state.generals[(ctx.areaOwnerIndex as number) ?? -1]
    const equips = src
        ? Object.values(src.equip)
            .filter((c): c is Card => !!c && candidates.includes(c.id))
        : []
    const best = [...equips].sort((a, b) => keepValue(b) - keepValue(a))[0]
    if (best) payload.cardIds = [best.id]
    else payload.action = 'decline'
    return
}
// 驭衡（神孙权）：每种花色各弃一张最没用的牌，尽量多换技能
if (skillId_pick === 'sunquan_shen_yuheng') {
    const bySuit = new Map<CardSuit, Card>()
    for (const card of pool) {
        const prev = bySuit.get(card.suit)
        if (!prev || keepValue(card) < keepValue(prev)) bySuit.set(card.suit, card)
    }
    const picks = [...bySuit.values()].map((card) => card.id)
    if (picks.length > 0) payload.cardIds = picks
    else payload.action = 'decline'
    return
}
// 玄注（陆凯）：优先把装备牌置为“玄注”（结算后移去所有玄注牌并摸等量，不亏牌）；没有装备才丢最没用手牌
if (skillId_pick === 'lukai_xuanzhu_place') {
    const xzEquip = pool.filter((c) => c.category === CardCategory.EQUIPMENT)
    if (xzEquip.length > 0) {
        const pickEquip = [...xzEquip].sort((a, b) => keepValue(a, self) - keepValue(b, self) || a.id.localeCompare(b.id))[0]
        if (pickEquip) {
            payload.cardIds = [pickEquip.id]
            return
        }
    }
    payload.cardIds = lowestValueCards(pool, 1)
    return
}
// 文灿（郤正）：弃置时要两张花色不同，挑最没用的两种花色
if (skillId_pick === 'xizheng_wenkan_discard') {
    const all = [...self.hand, ...equippedCards(self)]
        .filter((c) => candidates.length === 0 || candidates.includes(c.id))
        .sort((a, b) => keepValue(a) - keepValue(b))
    const picks: Card[] = []
    for (const card of all) {
        if (picks.length >= 2) break
        if (picks.length === 0) {
            picks.push(card)
            continue
        }
        if (card.suit !== picks[0].suit) picks.push(card)
    }
    if (picks.length === 2) payload.cardIds = picks.map((c) => c.id)
    else payload.action = 'decline'
    return
}
// 弼政（孙邵）：弃两张最没用的牌（手牌、装备都算）
if (skillId_pick === 'sunshao_bizheng_discard') {
    const ownCards = [...self.hand, ...equippedCards(self)]
        .filter(c => candidates.length === 0 || candidates.includes(c.id))
        .sort((a, b) => keepValue(a) - keepValue(b))
    const need = Math.min(Math.max(1, pickCount), ownCards.length)
    payload.cardIds = ownCards.slice(0, need).map(c => c.id)
    if (payload.cardIds.length < need) payload.action = 'decline'
    return
}
// 三陈（杜预）：弃三张；优先类别各异的废牌，触发摸牌并把本阶段次数上限+1
if (skillId_pick === 'duyu_sanchen_discard') {
    const need = Math.min(3, pool.length)
    const byCat = new Map<CardCategory, Card>()
    for (const card of pool) {
        const prev = byCat.get(card.category)
        if (!prev || keepValue(card) < keepValue(prev)) byCat.set(card.category, card)
    }
    const picks = [...byCat.values()]
        .sort((a, b) => keepValue(a) - keepValue(b))
        .slice(0, need)
    if (picks.length < need) {
        const rest = pool
            .filter((c) => !picks.includes(c))
            .sort((a, b) => keepValue(a) - keepValue(b))
        picks.push(...rest.slice(0, need - picks.length))
    }
    payload.cardIds = picks.map((c) => c.id)
    return
}
// 贤膺（秦朗）：本轮不能重复弃牌数，挑最小的未用张数。素材不扔装备、延时锦囊（兵/乐/闪电）、
// 闪、满血桃、酒——这些印不回来或要留作回合外防御；同名牌优先（弃同名牌回合结束才能视为使用），
// 其余按保留价值从低到高。
if (skillId_pick === 'qinlang_xianying_discard') {
    const used = (ctx.qinlang_xianying_discardCounts as number[] | undefined) ?? []
    const xyAreaCount = pool.length
    let take = 0
    for (let n = 0; n <= xyAreaCount; n++) {
        if (!used.includes(n)) { take = n; break }
        take = n
    }
    const xySafe = pool.filter((c) => {
        if (c.category === CardCategory.EQUIPMENT) return false
        if (isDodge(c) || c.name === BasicCardName.WINE) return false
        if (isPeach(c) && self.hp >= self.maxHp) return false
        if (c.category === CardCategory.TRICK
            && [String(TrickCardName.LIGHTNING), String(TrickCardName.OVERINDULGENCE),
                String(TrickCardName.SUPPLY_SHORTAGE)].includes(String(c.name))) return false
        return true
    })
    const xyByName = new Map<string, Card[]>()
    for (const c of xySafe) {
        const arr = xyByName.get(String(c.name)) ?? []
        arr.push(c)
        xyByName.set(String(c.name), arr)
    }
    const xyGroups = [...xyByName.values()].sort((a, b) => b.length - a.length
        || keepValue(a[0], self) - keepValue(b[0], self))
    const xyPicks: Card[] = []
    for (const g of xyGroups) {
        for (const c of [...g].sort((x, y) => keepValue(x, self) - keepValue(y, self))) {
            if (xyPicks.length >= take) break
            xyPicks.push(c)
        }
        if (xyPicks.length >= take) break
    }
    payload.cardIds = xyPicks.map((c) => c.id)
    return
}
// 抚宁（赵俨-竞）：须弃满 X 张；先丢手牌里最没用的，装备牌作为弃牌空间尽量留到后面
if (skillId_pick === 'zhaoyan_sp_funing_discard') {
    const need = Math.max(1, (ctx.zhaoyan_sp_funing_discardCount as number) ?? 1)
    const handPicks = [...self.hand].sort((a, b) => keepValue(a) - keepValue(b))
    const equipPicks = [...equippedCards(self)].sort((a, b) => keepValue(a) - keepValue(b))
    const picks = [...handPicks, ...equipPicks].slice(0, need)
    if (picks.length >= need) payload.cardIds = picks.map((c) => c.id)
    else payload.action = 'decline'
    return
}
// 利熏②（李肃）：弃牌保血——残血时多弃，否则只丢明显没用的牌
if (skillId_pick === 'lisu_lixun_discard') {
    const marks = Math.max(0, (ctx.lisu_lixun_discard_marks as number) ?? 0)
    const budget = (self.hp ?? 0) <= 2 ? marks : Math.min(marks, 2)
    const junk = [...pool]
        .sort((a, b) => keepValue(a) - keepValue(b))
        .filter((c) => keepValue(c) < 55)
        .slice(0, budget)
    if (junk.length > 0) payload.cardIds = junk.map((c) => c.id)
    else payload.action = 'decline'
    return
}
// 馈珠：受牌者挑自己的废牌弃掉，再换取李肃手牌里更值钱的牌
if (skillId_pick === 'lisu_kuizhu_discard') {
    const owner = state.generals[(ctx.lisu_kuizhu_kuizhuOwnerIndex as number) ?? -1]
    const max = Math.max(0, (ctx.count as number) ?? 0)
    if (!owner?.alive || max === 0) {
        payload.action = 'decline'
        return
    }
    const ownSorted = [...pool].sort((a, b) => keepValue(a) - keepValue(b))
    const ownerSorted = [...owner.hand].sort((a, b) => keepValue(b) - keepValue(a))
    let bestK = 0
    let bestGain = 0
    let accOwn = 0
    let accGain = 0
    for (let k = 1; k <= Math.min(max, ownSorted.length, ownerSorted.length); k++) {
        accOwn += keepValue(ownSorted[k - 1])
        accGain += keepValue(ownerSorted[k - 1])
        const net = accGain - accOwn
        if (net > bestGain) {
            bestGain = net
            bestK = k
        }
    }
    if (bestK === 0) payload.action = 'decline'
    else payload.cardIds = ownSorted.slice(0, bestK).map((c) => c.id)
    return
}
// 矜谨（SP秦朗）：作为伤害来源，弃几张都由自己选。
// 秦朗是队友时一张不弃（让他摸满 X 张）；秦朗是敌方时用低价值非防御牌（保留值≤88，如【杀】）尽量顶掉其摸牌，
// 保留【闪】【桃】等防御牌；没有低价值牌时放弃。
if (skillId_pick === 'qinlang_sp_jinjin_pick') {
    const jjOwner = state.generals[Number(ctx.jinjinPickOwnerIndex ?? -1)]
    if (jjOwner?.alive && isEnemy(state, jjOwner, playerId)) {
        const jjMax = Math.min(pickCount, pool.length)
        const jjPicks = [...pool]
            .sort((a, b) => keepValue(a, self) - keepValue(b, self))
            .slice(0, jjMax)
            .filter((c) => keepValue(c, self) <= 88)
        if (jjPicks.length > 0) payload.cardIds = jjPicks.map((c) => c.id)
        else payload.action = 'decline'
    } else payload.action = 'decline'
    return
}
// 竭逐（朱绩）：须弃置固定张数（到全场唯一手牌数的差），挑最没用的
if (skillId_pick === 'zhuji_jiezhu') {
    const need = Math.max(1, pickCount)
    const picks = lowestValueCards(pool, Math.min(need, pool.length))
    if (picks.length >= need) payload.cardIds = picks
    else payload.action = 'decline'
    return
}
// 眩惑（界法正）：须交固定两张手牌，挑最没用的
if (skillId_pick === 'fazheng_jie_xuanhuo') {
    const need = Math.max(1, pickCount)
    const picks = lowestValueCards(pool, Math.min(need, pool.length))
    if (picks.length >= need) payload.cardIds = picks
    else payload.action = 'decline'
    return
}
// 馈珠：从李肃手牌里挑价值最高的
if (skillId_pick === 'lisu_kuizhu_gain') {
    const owner = state.generals[(ctx.lisu_kuizhu_kuizhuOwnerIndex as number) ?? -1]
    const gainPool = (owner?.hand ?? []).filter((c) => candidates.includes(c.id))
    const picks = [...gainPool]
        .sort((a, b) => keepValue(b) - keepValue(a))
        .slice(0, Math.max(1, pickCount))
    if (picks.length > 0) payload.cardIds = picks.map((c) => c.id)
    else payload.action = 'decline'
    return
}
// 整备（界郝昭）：优先弃冗余牌/非防御牌，尽量保住桃、闪、无懈
if (skillId_pick === 'haozhao_zhengbei') {
    const zbCount = (name: string) => self.hand.filter((c) => c.name === name).length
    const zbIsDefense = (c: Card) => c.name === BasicCardName.PEACH || isDodge(c) || c.name === TrickCardName.NEGATE
    const picks = [...pool]
        .sort((a, b) => Number(zbIsDefense(a)) - Number(zbIsDefense(b))
            || (zbCount(String(b.name)) > 1 ? -1 : 0) - (zbCount(String(a.name)) > 1 ? -1 : 0)
            || keepValue(a, self) - keepValue(b, self) || a.id.localeCompare(b.id))
        .slice(0, Math.max(0, Math.min(pickCount, pool.length)))
    if (picks.length > 0) payload.cardIds = picks.map((c) => c.id)
    else payload.action = 'decline'
    return
}
// 整备 / 神愤：弃置数量固定，按价值从低到高弃满 pickCount 张
if (skillId_pick === 'lvbu_shen_shenfen') {
    const picks = [...pool]
        .sort((a, b) => keepValue(a) - keepValue(b))
        .slice(0, Math.max(0, Math.min(pickCount, pool.length)))
    if (picks.length > 0) payload.cardIds = picks.map((c) => c.id)
    else payload.action = 'decline'
    return
}
// 威风·阴（星张辽）：获得目标的一张牌——优先拿保留价值最高的牌（装备/关键手牌）
// 「其一张牌」只含手牌 + 装备区，判定区的牌不属于该角色
if (skillId_pick === 'zhangliao_xing_weifeng_gain_pick') {
    const wfGainTarget = state.generals[Number((ctx as any).zhangliao_xing_weifeng_gain_target ?? -1)]
    if (!wfGainTarget?.alive) return
    const wfGainPool = [...wfGainTarget.hand, ...equippedCards(wfGainTarget)]
        .filter((c) => candidates.length === 0 || candidates.includes(c.id))
    const wfGainPick = [...wfGainPool].sort((a, b) => keepValue(b, wfGainTarget) - keepValue(a, wfGainTarget)
        || Number(b.category === CardCategory.EQUIPMENT) - Number(a.category === CardCategory.EQUIPMENT)
        || a.id.localeCompare(b.id))[0]
    if (wfGainPick) payload.cardIds = [wfGainPick.id]
    else payload.action = 'decline'
    return
}
// 诈夺（赵云）：从目标区域里人工选一张牌获得——优先拿保留价值最高的牌（装备/关键手牌）
if (skillId_pick === 'zhaoyun_zhaduo_pick') {
    const zdPickTarget = state.generals[Number((ctx as any).zhaoyun_zhaduo_pick_target ?? -1)]
    if (!zdPickTarget?.alive) return
    // 判定区的牌不属于该角色：「获得其一张牌」只含手牌 + 装备区
    const zdPickPool = [...zdPickTarget.hand, ...equippedCards(zdPickTarget)]
        .filter((c) => candidates.length === 0 || candidates.includes(c.id))
    const zdPick = [...zdPickPool].sort((a, b) => keepValue(b, zdPickTarget) - keepValue(a, zdPickTarget)
        || Number(b.category === CardCategory.EQUIPMENT) - Number(a.category === CardCategory.EQUIPMENT)
        || a.id.localeCompare(b.id))[0]
    if (zdPick) payload.cardIds = [zdPick.id]
    else payload.action = 'decline'
    return
}
// 利驭（谋吕布）：拿牌优先装备区（拿到装备才能视为对其指定另一名角色使用【决斗】），再拿价值最高的牌
if (skillId_pick === 'lvbu_mou_liyu_pick') {
    const lyVictim = state.generals[Number(ctx.lvbu_liyu_targetIndex ?? -1)]
    if (!lyVictim?.alive) return
    const lyWant = Math.max(1, Number(ctx.lvbu_mou_liyu_gainCount ?? 1))
    const lyPool = [...lyVictim.hand, ...equippedCards(lyVictim)]
        .filter((c) => candidates.length === 0 || candidates.includes(c.id))
    const lyEquip = [...lyPool.filter(c => c.category === CardCategory.EQUIPMENT)]
        .sort((a, b) => keepValue(b, lyVictim) - keepValue(a, lyVictim) || a.id.localeCompare(b.id))
    const lyRest = [...lyPool.filter(c => c.category !== CardCategory.EQUIPMENT)]
        .sort((a, b) => keepValue(b, lyVictim) - keepValue(a, lyVictim) || a.id.localeCompare(b.id))
    const lyPick = [...lyEquip, ...lyRest].slice(0, Math.min(lyWant, lyPool.length))
    if (lyPick.length > 0) payload.cardIds = lyPick.map((c) => c.id)
    else payload.action = 'decline'
    return
}
// 附袭（谋张绣）：交牌优先给低价值牌；弃牌对敌方拆价值最高的牌，对己方选最低价值
if (skillId_pick === 'mouzhangxiu_fuxi_give') {
    const fuxiPool = [...self.hand, ...equippedCards(self)].filter((c) => candidates.length === 0 || candidates.includes(c.id))
    const fuxiPick = [...fuxiPool].sort((a, b) => keepValue(a, self) - keepValue(b, self) || a.id.localeCompare(b.id))[0]
    if (fuxiPick) payload.cardIds = [fuxiPick.id]
    else payload.action = 'decline'
    return
}
if (skillId_pick === 'mouzhangxiu_fuxi_discard') {
    const fuxiTarget = state.generals[Number(ctx.mouzhangxiu_fuxi_target ?? -1)]
    if (!fuxiTarget) return
    const fuxiPool = [...fuxiTarget.hand, ...equippedCards(fuxiTarget)]
        .filter((c) => candidates.length === 0 || candidates.includes(c.id))
    const foe = isEnemy(state, fuxiTarget, playerId)
    const fuxiPick = [...fuxiPool].sort((a, b) => foe
        ? keepValue(b, fuxiTarget) - keepValue(a, fuxiTarget)
        : keepValue(a, fuxiTarget) - keepValue(b, fuxiTarget))[0]
    if (fuxiPick) payload.cardIds = [fuxiPick.id]
    else payload.action = 'decline'
    return
}
// 穿心（张任）：把一张牌当伤害+X的杀使用，优先弃低保留价值的牌（手牌或装备均可）
if (skillId_pick === 'zhangren_chuanxin_pick') {
    const cxPool = [...self.hand, ...equippedCards(self)].filter((c) => candidates.length === 0 || candidates.includes(c.id))
    const cxPick = [...cxPool].sort((a, b) => keepValue(a, self) - keepValue(b, self) || a.id.localeCompare(b.id))[0]
    if (cxPick) payload.cardIds = [cxPick.id]
    else payload.action = 'decline'
    return
}
// 暮锐（张翼）：这次用牌是白捡的，挑「用出去收益最高」而不是最便宜的：
// 带伤先吃【桃】→ 有敌人时打【杀】/群体锦囊/摸牌锦囊 → 补空装备位 → 兜底仍按最便宜。
if (skillId_pick === 'zhangyi_murui') {
    const mrPool = [...pool]
    const mrFoes = state.generals.filter((g) => g.alive && isEnemy(state, g, playerId))
    const mrFoe = mrFoes.length > 0
    const mrSlashLegal = mrPool.find((c) => isSlash(c)
        && mrFoes.some((g) => getAttackRange(self, g, state.generals).inRange))
    // 暮锐的核心目标是「造成伤害」以摸二并删除选项、解锁鏖刃回收次数；
    // 能稳定命中时优先伤害牌，残血才先吃桃，其次过牌，最后补装备/兜底。
    const mrDamageTrick = mrFoe ? mrPool.find((c) => c.name === TrickCardName.DUEL
        || c.name === TrickCardName.FIRE_ATTACK
        || c.name === TrickCardName.BARBARIANS
        || c.name === TrickCardName.ARROWS) : undefined
    const mrPick = (self.hp <= 1 ? mrPool.find((c) => isPeach(c)) : undefined)
        ?? mrSlashLegal
        ?? mrDamageTrick
        ?? (self.hp < self.maxHp ? mrPool.find((c) => isPeach(c)) : undefined)
        ?? mrPool.find((c) => c.name === TrickCardName.DRAW_TWO || c.name === TrickCardName.HARVEST
            || c.name === TrickCardName.PEACH_GARDEN
            || (mrFoe && c.name === TrickCardName.STEAL))
        ?? [...mrPool.filter((c) => c.category === CardCategory.EQUIPMENT)]
            .sort((a, b) => keepValue(a) - keepValue(b))[0]
        ?? [...mrPool].sort((a, b) => keepValue(a) - keepValue(b))[0]
    if (mrPick) payload.cardIds = [mrPick.id]
    else payload.action = 'decline'
    return
}
// 奋钺·阴（皇甫嵩）：这张牌是「白用」的，所以挑最有用而不是最便宜的：
// 残血先补【桃】，有敌人先出【杀】，其次顺手锦囊，最后才拿废牌凑数。
if (skillId_pick === 'huangfusong_fenyue_pick') {
    const fyFoe = state.generals.some((g) => g.alive && isEnemy(state, g, playerId))
    const fyPick = (self.hp < self.maxHp ? pool.find((c) => isPeach(c)) : undefined)
        ?? (fyFoe ? pool.find((c) => isSlash(c)
            && state.generals.some((g) => g.alive && isEnemy(state, g, playerId)
                && getAttackRange(self, g, state.generals).inRange)) : undefined)
        ?? (fyFoe ? pool.find((c) => c.name === TrickCardName.DISMANTLE || c.name === TrickCardName.STEAL
            || c.name === TrickCardName.DUEL || c.name === TrickCardName.DRAW_TWO) : undefined)
        ?? [...pool].sort((a, b) => keepValue(a) - keepValue(b))[0]
    if (fyPick) payload.cardIds = [fyPick.id]
    else payload.action = 'decline'
    return
}
// 击虚·交换（谋孟获）：两段选牌共用这一支。
//   self＝我们交出去的那张：能响应这张伤害牌的最便宜牌优先（交换牌里出现响应牌就摸两张），否则给最便宜的；
//   foe＝从目标手里拿的那张：拿他最有价值的。
if (skillId_pick === 'menghuo_mou_jixu_swap') {
    const jxStage = String(ctx.menghuo_mou_jixu_swapStage ?? 'self')
    const jxName = String(ctx.menghuo_mou_jixu_damageName ?? '')
    const jxSlashNames = [BasicCardName.ATTACK, BasicCardName.FIRE_SLASH, BasicCardName.THUNDER_SLASH,
        BasicCardName.ICE_SLASH, BasicCardName.ASSASSINATE].map(String)
    const jxResponder = (c: Card): boolean => {
        if (jxSlashNames.includes(jxName)) return isDodge(c)
        if (jxName === String(TrickCardName.DUEL) || jxName === String(TrickCardName.BARBARIANS)) return isSlash(c)
        if (jxName === String(TrickCardName.ARROWS)) return isDodge(c)
        if (jxName === String(TrickCardName.NEGATE)) return c.name === TrickCardName.NEGATE
        return false
    }
    if (jxStage === 'foe') {
        // 目标手牌不在自己的手牌/装备里（pool 会为空），按 pending 记录的目标与候选快照取牌；
        // 优先拿走能响应该伤害牌的防御牌（闪/杀/无懈），保证后续伤害打中，其次拿最高价值牌
        const jxTargetIdx = Number(ctx.menghuo_mou_jixu_targetIndex ?? -1)
        const jxTargetHand = state.generals[jxTargetIdx]?.hand ?? []
        const jxFoePool = jxTargetHand.filter((c) => candidates.length === 0 || candidates.includes(c.id))
        const jxTakeResponder = jxFoePool.filter(jxResponder).sort((a, b) => keepValue(a) - keepValue(b))[0]
        const jxBest = jxTakeResponder ?? [...jxFoePool].sort((a, b) => keepValue(b) - keepValue(a))[0]
        if (jxBest) payload.cardIds = [jxBest.id]
        else payload.action = 'decline'
        return
    }
    // 自己交出去的牌：攻略明确“不要贪摸两张把闪递回去导致打不出伤害”，
    // 优先交最不值钱且不能响应此伤害牌的牌；手里全是响应牌时宁可放弃交换
    const jxGive = [...pool].filter((c) => !jxResponder(c))
        .sort((a, b) => keepValue(a) - keepValue(b))[0]
    if (jxGive) payload.cardIds = [jxGive.id]
    else payload.action = 'decline'
    return
}// 击虚·决斗（谋孟获）：伤害已成立后，把手牌当【决斗】逐张打向敌人；张数取至多存活敌人数，
// 优先用低价值牌，避免把桃/闪都砸光或把决斗丢到队友身上
if (skillId_pick === 'menghuo_mou_jixu_duel_pick') {
    const jxDuelFoes = state.generals.filter((g) => g.alive && g !== self && isEnemy(state, g, playerId)).length
    const jxCount = Math.max(1, Math.min(jxDuelFoes || 1, pool.length))
    const jxPick = [...pool].sort((a, b) => keepValue(a) - keepValue(b)).slice(0, jxCount)
    if (jxPick.length > 0) payload.cardIds = jxPick.map((c) => c.id)
    else payload.action = 'decline'
    return
}// 引兵（祖茂）：把非基本牌置于武将牌上。只从手牌取，绝不拿已装备的武器/防具去存——
// 存掉装备会立刻失去它的距离/防御效果，只换到受伤后摸一张。
if (skillId_pick === 'zumao_yinbing') {
    const ybPick = [...self.hand]
        .filter((c) => c.category !== CardCategory.BASIC
            && (candidates.length === 0 || candidates.includes(c.id)))
        .sort((a, b) => keepValue(a) - keepValue(b))
        .slice(0, Math.max(1, pickCount))
    if (ybPick.length > 0) payload.cardIds = ybPick.map((c) => c.id)
    else payload.action = 'decline'
    return
}
// 奸雄（界曹操）：候选在「本回合弃牌堆」里，不在自己手中——通用池必为空、会退回 decline，
// 而引擎只接受「1 张本回合进弃牌堆的牌」，所以直接按保留价值从弃牌堆里挑最好的一张。
if (skillId_pick === 'caocao_jie_jianxiong_pick') {
    const jxPick = state.discard
        .filter((c) => candidates.includes(c.id))
        .sort((a, b) => keepValue(b) - keepValue(a))[0]
    if (jxPick) payload.cardIds = [jxPick.id]
    else payload.action = 'decline'
    return
}
// 颂词（陈琳）：被指定的一方「须弃置两张」，通用分支只取 1 张会让引擎判「已选 1 张」而卡住询问；
// 这里按 count 取足，从最没用的牌开始。
if (skillId_pick === 'chenlin_songci_discard') {
    const scNeed = Math.max(1, Math.min(pickCount, pool.length))
    const scPick = lowestValueCards(pool, scNeed)
    if (scPick.length >= scNeed) payload.cardIds = scPick
    else payload.action = 'decline'
    return
}
// 刺【杀】：弃置手牌是牌面写死的代价（没有「可以」），弃不出来这张【闪】就无效，
// 所以这里不能走通用兜底的「交不出牌就 decline」——引擎会直接判非法动作。
if (skillId_pick === 'stab_discard') {
    const sdPick = lowestValueCards(pool, 1)
    if (sdPick.length > 0) payload.cardIds = sdPick
    return
}
// 必须凑满张数的询问（去疾付两张、镇军按 X 拆牌）：通用兜底只取 1 张，引擎会回「请弃置两张牌」
// 而反复询问；这里按 count 取足。只在 exactCount 明确时生效，避免把「至多」类技能多弃。
if (ctx.exactCount === true && Number(ctx.count ?? 1) > 1) {
    const ecNeed = Math.max(1, Number(ctx.count ?? 1))
    const ecPick = lowestValueCards(pool, Math.min(ecNeed, pool.length))
    if (ecPick.length >= ecNeed) payload.cardIds = ecPick
    else payload.action = 'decline'
    return
}
// 断鞅（黄祖）：重铸目标角色区域（手牌/装备/判定区）里的牌；按该角色**当前**区域与候选交集取，区域变了就少取/取消。
// 对队友：优先重铸其判定区里的兵/乐/闪电，其余不瞎换；对敌人：只拆其高价值装备，其余放弃（避免帮敌换牌）。
if (skillId_pick === 'huangzu_shi_duanyang_pick') {
    const victim = state.generals[Number((ctx as any).huangzu_shi_duanyang_victimIndex ?? -1)]
    const area = victim
        ? [...victim.hand, ...equippedCards(victim), ...(victim.judgeZone ?? [])]
        : []
    const curPool = area.filter((c) => candidates.includes(c.id))
    if (curPool.length === 0) {
        payload.action = 'decline'
        return
    }
    const ally = !!victim && !isEnemy(state, victim, self.playerId)
    let picks: Card[] = []
    if (ally) {
        const badJudge = curPool.filter(c => [TrickCardName.OVERINDULGENCE, TrickCardName.SUPPLY_SHORTAGE, TrickCardName.LIGHTNING]
            .includes(c.name as TrickCardName)).slice(0, 2)
        picks = badJudge
    } else {
        const eq = equippedCards(victim).filter(c => curPool.some(x => x.id === c.id))
            .sort((a, b) => equipCardValue(b) - equipCardValue(a))
        picks = eq.slice(0, 2)
    }
    if (picks.length > 0) payload.cardIds = picks.map(c => c.id)
    else payload.action = 'decline'
    return
}
// 破军（徐盛）：回合结束归还「军」时人工选牌，AI 优先把低价值牌交回，把高价值牌留给自己
if (skillId_pick === 'xusheng_pojun_return') {
    const pjReturnPool = [...(self.pojunCards ?? [])].filter((c) => candidates.length === 0 || candidates.includes(c.id))
    const pjReturnNeed = Math.max(0, Math.min(pickCount, pjReturnPool.length))
    const pjReturnPick = [...pjReturnPool]
        .sort((a, b) => keepValue(a, self) - keepValue(b, self) || a.id.localeCompare(b.id))
        .slice(0, pjReturnNeed)
    if (pjReturnPick.length > 0) payload.cardIds = pjReturnPick.map((c) => c.id)
    return
}
// 箜声（界周妃）：扣置当前回合角色的牌（候选属于 holder，不是周妃自己的手牌）。
// 优先扣置价值最高的牌，留到其结束阶段由周妃使用一张；其余会归还，不白拿。
if (skillId_pick === 'zhoufei_kongsheng') {
    const ksHolder = state.generals[Number(ctx.zhoufei_kongsheng_holderIndex ?? -1)]
    if (ksHolder?.alive) {
        const ksPool = [...ksHolder.hand, ...equippedCards(ksHolder)]
            .filter(c => candidates.length === 0 || candidates.includes(c.id))
        const ksPick = [...ksPool].sort((a, b) => staticKeepValue(b) - staticKeepValue(a))[0]
        if (ksPick) {
            payload.cardIds = [ksPick.id]
            return
        }
    }
}
// 箜声结束阶段：从周妃可选用的扣置牌中挑价值最高的一张使用
if (skillId_pick === 'zhoufei_kongsheng_use') {
    const ksHolder = state.generals[Number(ctx.zhoufei_kongsheng_holderIndex ?? -1)]
    const ksPool = [...(ksHolder?.generalPile ?? []), ...(ksHolder?.hand ?? [])]
        .filter(c => candidates.length === 0 || candidates.includes(c.id))
    const ksPick = [...ksPool].sort((a, b) => staticKeepValue(b) - staticKeepValue(a))[0]
    if (ksPick) {
        payload.cardIds = [ksPick.id]
        return
    }
}
// 候选来自别人的区域（镇军拆牌、剿狄弃牌/取牌）：pool 只装自己的牌，按候选单独取。
// 弃牌类挑最没用的，取牌类挑最有价值的；张数照 ctx.count 取足，否则引擎会判「需要弃置 N 张牌」。
if (candidates.length > 0 && pool.length === 0) {
    const foreignOf = (id: string): Card | undefined => {
        for (const g of state.generals) {
            const h = g.hand.find((c) => c.id === id)
            if (h) return h
            for (const c of Object.values(g.equip ?? {})) {
                if (c && (c as Card).id === id) return c as Card
            }
        }
        return state.deck.find((c) => c.id === id)
    }
    const want = Math.max(1, Math.min(Number(ctx.count ?? 1), candidates.length))
    const takeHigh = /_gain$/.test(skillId_pick)
    const ranked = [...candidates]
        .map((id) => ({ id, v: foreignOf(id) ? keepValue(foreignOf(id)!) : 50 }))
        .sort((a, b) => takeHigh ? b.v - a.v : a.v - b.v)
    const chosenIds = ranked.slice(0, want).map((x) => x.id)
    if (chosenIds.length > 0) payload.cardIds = chosenIds
    else payload.action = 'decline'
    return
}
// 放逐（界曹丕 / 神司马懿·极略·放逐）的「弃置 X 张」：必须凑够 X 张（选这项时已校验付得出）
if (skillId_pick === 'caopi_jie_fangzhu_discard' || skillId_pick === 'simayi_shen_fangzhu_discard') {
    const fzNeed = Math.max(0, (ctx.count as number) ?? 0)
    payload.cardIds = lowestValueCards(pool, Math.min(fzNeed, pool.length))
    return
}
// 贲育（程昱 / SP程昱）：按当前手牌数动态算需要弃几张，不能沿用确认时的 count（中途可能有摸牌）
if (skillId_pick === 'chengyu_benyu_discard' || skillId_pick === 'chengyu_sp_benyu_discard') {
    const byX = Number((ctx as any).chengyu_benyu_attackerHandCount ?? 0)
    const need = Math.max(1, self.hand.length - byX)
    const picks = lowestValueCards(pool, Math.min(need, pool.length))
    if (picks.length > 0) payload.cardIds = picks
    return
}
// 强峙（郑浑）：候选横跨自己与目标两人的手牌+装备，必须从合并候选里选满三张；
// 走通用兜底只会按自己区域的牌数截断（自己不足 3 张时少选被拒）。
if (skillId_pick === 'zhenghun_qiangzhi_pick') {
    const target = state.generals[Number((ctx as any).zhenghun_qiangzhi_targetIndex ?? -1)]
    const allCards = [
        ...self.hand,
        ...equippedCards(self),
        ...(target?.hand ?? []),
        ...(target ? equippedCards(target) : []),
    ]
    const byId = new Map(allCards.map(c => [c.id, c]))
    const curPool = candidates.map(id => byId.get(id)).filter((c): c is Card => !!c)
    const need = Math.max(0, Math.min(Number(ctx.count ?? 3), curPool.length))
    const picks = lowestValueCards(curPool, need)
    if (picks.length > 0) payload.cardIds = picks
    return
}
// 清绝（族荀莳）：弃掉所有重复花色牌，触发「获得缺少花色」并把萦香牌交给队友。
if (skillId_pick === 'xunshi_zu_qingjue') {
    const pickedIds = pickQingjueCardIds(self.hand).filter((id) => candidates.length === 0 || candidates.includes(id))
    if (pickedIds.length > 0) {
        payload.cardIds = pickedIds
        return
    }
}
// 抚宁（族荀彧）：同色牌优先（回血）；交给自己时凑到「大于本回合受伤角色数」触发补牌。
if (skillId_pick === 'xunyu_zu_funing_pick') {
    const min = Math.max(1, Number(ctx.xunyu_zu_funing_min ?? 1))
    const recipientIndex = Number(ctx.xunyu_zu_funing_recipientIndex ?? -1)
    const pickedIds = pickFuningCards(state, targetIndex, recipientIndex, min)
        .filter((id) => candidates.length === 0 || candidates.includes(id))
    if (pickedIds.length >= min) {
        payload.cardIds = pickedIds
        return
    }
}
// 佯疾（族荀爽）：引擎会替无目标牌挑「第一个其他角色」，因此第一个其他角色是队友时
// 不能选【杀】/单体伤害锦囊去误伤队友；优先出能安全使用的【杀】或低价值安全牌。
if (skillId_pick === 'xunshuang_zu_banji_card') {
    const firstOther = state.generals.find((g) => g.alive && g !== self)
    const firstOtherIsAlly = !!firstOther && !isEnemy(state, firstOther, playerId)
    const safe = pool.filter((c) => {
        if (c.category === CardCategory.EQUIPMENT) return true
        if (c.name === BasicCardName.PEACH || c.name === BasicCardName.WINE) return true
        if (c.name === TrickCardName.DRAW_TWO || c.name === TrickCardName.BARBARIANS
            || c.name === TrickCardName.ARROWS || c.name === TrickCardName.PEACH_GARDEN) return true
        if (isSlash(c)) return !firstOtherIsAlly
        return c.category === CardCategory.TRICK && !firstOtherIsAlly
    })
    const slash = safe.filter((c) => isSlash(c))
    const pick = slash.length > 0 ? slash[0] : [...safe].sort((a, b) => keepValue(a) - keepValue(b))[0]
    if (pick) {
        payload.cardIds = [pick.id]
        return
    }
    payload.action = 'decline'
    return
}
// 慷忾（曹昂）：给队友牌时优先给【闪】保证其能响应【杀】；目标无防具且手上有防具则优先给防具；
// 自己成为目标时引擎只会摸牌不走选牌。其余情况走兜底低价值牌，避免把关键牌交出去。
if (skillId_pick === 'caoang_kangkai') {
    const kkTo = state.generals[(ctx.caoang_kangkai_targetIndex as number) ?? -1]
    if (kkTo && kkTo.alive && kkTo !== self) {
        const kkDodge = pool.find(c => c.name === BasicCardName.DODGE)
        const kkArmor = pool.find(c => c.category === CardCategory.EQUIPMENT
            && c.equipSlot === 'armor' && !kkTo.equip.armor)
        const kkPick = kkDodge ?? kkArmor
        if (kkPick) {
            payload.cardIds = [kkPick.id]
            return
        }
    }
}
// 平讨（闪孙坚）：目标选择交给闪孙坚一张牌。对敌人只交最低价值牌，保住桃/闪；
// 对队友则优先递酒、诸葛连弩或延时锦囊等能直接形成联动的关键牌。
if (skillId_pick === 'sunjian_shan_pingtao_give') {
    const ptOwner = state.generals[Number(ctx.sunjian_shan_pingtao_ownerIndex ?? -1)]
    if (pool.length > 0) {
        const ownerIsEnemy = !!ptOwner?.alive && isEnemy(state, ptOwner, playerId)
        const keyCard = (c: Card) => c.name === BasicCardName.WINE
            || c.name === EquipmentCardName.CROSSBOW
            || (c.category === CardCategory.TRICK && c.trickType === TrickType.DELAYED)
        const pick = ownerIsEnemy
            ? [...pool].sort((a, b) => keepValue(a, self) - keepValue(b, self))[0]
            : ([...pool].sort((a, b) => Number(keyCard(b)) - Number(keyCard(a))
                || keepValue(b, self) - keepValue(a, self))[0])
        if (pick) {
            payload.cardIds = [pick.id]
            return
        }
    }
}
// 望族（SP陈登）：弃一张手牌减伤，优先低价值非防御牌，保桃/闪/无懈
if (skillId_pick === 'chendeng_sp_wangzu' && pool.length > 0) {
    const wzPick = [...pool].sort((a, b) =>
        ((isPeach(a) || isDodge(a) || a.name === TrickCardName.NEGATE) ? 1 : 0)
        - ((isPeach(b) || isDodge(b) || b.name === TrickCardName.NEGATE) ? 1 : 0)
        || keepValue(a) - keepValue(b))[0]
    if (wzPick) { payload.cardIds = [wzPick.id]; return }
}
// 营说（SP陈登）：交给对方一张牌，选低价值非防御牌；被迫交回两张时同样先交废牌
if ((skillId_pick === 'chendeng_sp_yingshuo_give' || skillId_pick === 'chendeng_sp_yingshuo_back') && pool.length > 0) {
    const ysNeed = Math.min(pickCount > 0 ? pickCount : 1, pool.length)
    const ysSorted = [...pool].sort((a, b) =>
        ((isPeach(a) || isDodge(a) || a.name === TrickCardName.NEGATE) ? 1 : 0)
        - ((isPeach(b) || isDodge(b) || b.name === TrickCardName.NEGATE) ? 1 : 0)
        || keepValue(a) - keepValue(b))
    const ysPick = ysSorted.slice(0, ysNeed)
    if (ysPick.length > 0) { payload.cardIds = ysPick.map((c) => c.id); return }
}// 峻刑（界满宠）：一般只弃 1 张逼对方二选一，优先非防御废牌；被峻刑者弃牌也先弃非防御低价值牌
if (skillId_pick === 'manchong_junxing' && pool.length > 0) {
    const jxPick = [...pool].sort((a, b) =>
        ((isPeach(a) || isDodge(a) || a.name === TrickCardName.NEGATE) ? 1 : 0)
        - ((isPeach(b) || isDodge(b) || b.name === TrickCardName.NEGATE) ? 1 : 0)
        || keepValue(a, self) - keepValue(b, self))[0]
    if (jxPick) { payload.cardIds = [jxPick.id]; return }
}
if (skillId_pick === 'manchong_junxing_discard' && pool.length > 0) {
    const jxNeed = Math.min(pickCount > 0 ? pickCount : 1, pool.length)
    const jxSorted = [...pool].sort((a, b) =>
        ((isPeach(a) || isDodge(a) || a.name === TrickCardName.NEGATE) ? 1 : 0)
        - ((isPeach(b) || isDodge(b) || b.name === TrickCardName.NEGATE) ? 1 : 0)
        || keepValue(a, self) - keepValue(b, self))
    if (jxSorted.length > 0) { payload.cardIds = jxSorted.slice(0, jxNeed).map(c => c.id); return }
}// 指逆（王必）：从目标被展示的手牌里挑要重铸的两张 / 再挑要弃置的一张——都挑其最低价值牌
if ((skillId_pick === 'wangbi_zhini_recast' || skillId_pick === 'wangbi_zhini_discard') && candidates.length > 0) {
    const tIdx = Number((skillId_pick === 'wangbi_zhini_recast'
        ? (ctx as any).wangbi_zhini_recast_targetIndex
        : (ctx as any).wangbi_zhini_discard_targetIndex) ?? -1)
    const victim = state.generals[tIdx]
    const allPool: Card[] = []
    if (victim?.alive) {
        for (const c of [...victim.hand, ...equippedCards(victim)]) {
            if (candidates.includes(c.id) && !allPool.some(o => o.id === c.id)) allPool.push(c)
        }
    }
    const need = skillId_pick === 'wangbi_zhini_recast'
        ? Math.max(1, Number((ctx as any).wangbi_zhini_recast_recastCount ?? pickCount))
        : 1
    const sorted = [...allPool].sort((a, b) => keepValue(a, self) - keepValue(b, self))
    const picks = sorted.slice(0, Math.max(1, Math.min(need, sorted.length)))
    if (picks.length > 0) {
        payload.cardIds = picks.map(c => c.id)
        return
    }
}
// 炴营（王必）：从全场选三张牌重铸——优先挑自己的低价值牌（重铸/蓄谋收益归己），不足再挑他人低价值牌
if (skillId_pick === 'wangbi_yingying_pick' && candidates.length > 0) {
    const allPool: Card[] = []
    for (const g of state.generals) {
        if (!g.alive) continue
        for (const c of [...g.hand, ...equippedCards(g)]) {
            if (candidates.includes(c.id) && !allPool.some(o => o.id === c.id)) allPool.push(c)
        }
    }
    const ownIds = new Set([...self.hand, ...equippedCards(self)].map(c => c.id))
    const need = Math.max(1, Math.min(pickCount > 0 ? pickCount : 3, allPool.length))
    const sorted = [...allPool].sort((a, b) =>
        (ownIds.has(a.id) ? 0 : 1) - (ownIds.has(b.id) ? 0 : 1)
        || keepValue(a, self) - keepValue(b, self))
    const picks = sorted.slice(0, need)
    if (picks.length > 0) {
        payload.cardIds = picks.map(c => c.id)
        return
    }
}
// 炴营（王必）失去基本牌后选择当火杀/火攻：选最不值钱的一张手牌
if (skillId_pick === 'wangbi_yingying_use_card' && pool.length > 0) {
    const pick = [...pool].sort((a, b) => keepValue(a, self) - keepValue(b, self))[0]
    if (pick) { payload.cardIds = [pick.id]; return }
}
// 兜底：张数按询问要求（minCount 优先——能付下限就不多付；没有则按 count；都没有则 1 张）。
// 只取 1 张会让「弃 X 张」这类询问被引擎判成「需要选择 N 张牌」。
const needDefault = Math.max(1, Math.min(
    Number(ctx.minCount ?? pickCount ?? 1),
    pool.length,
))
const ids = lowestValueCards(pool, needDefault)
if (ids.length > 0) {
    payload.cardIds = ids
} else {
    // 候选牌在询问入队与响应之间可能已被用掉（骁果的候选是基本牌快照，
    // 换过牌就空了）。装备区不在候选里时不能拿来凑数，引擎只会回「该牌不可选」，
    // 自对弈 800 局里这一类占 34 次。交不出牌就放弃。
    const equip = equippedCards(self)
        .find((c) => candidates.length === 0 || candidates.includes(c.id))
    if (equip) payload.cardIds = [equip.id]
    else payload.action = 'decline'
}
return
}

