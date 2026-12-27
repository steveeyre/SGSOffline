/**
 * 技能选牌的 AI 取值（`respondSkillPickCard`）：按技能 id 从候选池挑牌。
 */
import { BasicCardName, CardCategory, CardSuit, TrickCardName } from 'sgsoffline-shared'
import type { Card, GameState } from 'sgsoffline-shared'
import { getAttackRange } from './game-state'
import { buildKeepContext, keepValue, payCostList, staticKeepValue } from './ai-keep-context'
import { getCentralCards, getDiscardPileCards } from './game-actions/base'
import { cardNameLength } from './card-name-length'
import { isPeachCard as isPeachPindian } from './card-utils'
import type { PendingContext } from './pending-context'
import { equippedCards, isDodge, isEnemy, isPeach, isSlash, lowestValueCards, equipCardValue } from './ai-respond-branches'
import { JUEZHI_MIN_GAIN, planJuezhi } from './ai-quote-rules'
import { pickFuningCards, pickQingjueCardIds } from './general-playbook'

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
// 天妒（谋郭嘉）：弃两张手牌当普通锦囊，优先弃多出来的重复【闪】/【杀】，保留桃与锦囊。
if (skillId_pick === 'guojia_mou_tiandu') {
    const hand = self.hand
    const dodgeCount = hand.filter((c) => c.name === BasicCardName.DODGE).length
    const slashCount = hand.filter((c) => isSlash(c)).length
    const tianduCost = (c: Card) => staticKeepValue(c)
        - (c.name === BasicCardName.DODGE && dodgeCount > 1 ? 35 : 0)
        - (isSlash(c) && slashCount > 1 ? 20 : 0)
    const need = Math.max(1, Math.min(Number(ctx.count ?? 2), pool.length))
    const picks = [...pool].sort((a, b) => tianduCost(a) - tianduCost(b)).slice(0, need)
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
// 饮战（势魏延）：候选牌在**对方**区域里，不在自己身上，必须排在通用池之前处理
if (skillId_pick === 'weiyan_shi_yinzhan_discard') {
    const yzTarget = state.generals[Number((ctx as any).weiyan_shi_yinzhan_targetIndex ?? -1)]
    if (yzTarget) {
        const yzCards = [...yzTarget.hand, ...Object.values(yzTarget.equip ?? {}).filter((c): c is Card => !!c)]
        // 优先拆装备（武器/防具最贵），其次挑手牌里最便宜的
        const yzPick = yzCards.sort((a, b) => keepValue(a) - keepValue(b))[0]
        if (yzPick) payload.cardIds = [yzPick.id]
    }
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
if (skillId_pick === 'zhongyao_sp_huomo') {    const hmBlack = [...pool]
        .filter((c) => c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB)
        .sort((a, b) => keepValue(a) - keepValue(b))[0]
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
    if (pjPlan && pjPlan.gain >= JUEZHI_MIN_GAIN) {
        payload.cardIds = pjPlan.cardIds
        return
    }
    const pjCtx = buildKeepContext(state, playerId, targetIndex)
    const pjPick = payCostList(pool, pjCtx, 2, self)
    if (pjPick.length >= 2) payload.cardIds = pjPick.map((c) => c.id)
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
    const zfPick = (zfSameSuit.length > 0 ? zfSameSuit : zfHand)[0]
    if (zfPick) payload.cardIds = [zfPick.id]
    else payload.action = 'decline'
    return
}
// 分敌（闪朱儁）：候选在目标手里，挑价值最高的展示（此【杀】造成伤害后能夺走这些牌）
if (skillId_pick === 'zhujun_shan_fendi_pick') {
    const fendiTarget = state.generals[(ctx.zhujun_shan_fendi_targetIndex as number) ?? -1]
    const fendiCap = Math.max(0, Math.min(pickCount, candidates.length))
    const fendiPicks = (fendiTarget?.hand ?? [])
        .filter((c) => candidates.length === 0 || candidates.includes(c.id))
        .sort((a, b) => keepValue(b) - keepValue(a))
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
// 伪溃（SP曹仁）：由曹仁从目标手里指定一张弃掉，挑最值钱的那张（桃/闪优先，其次锦囊）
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
// 尊嫡 / 巧变：移动场上一张牌，优先搬走价值最高的装备（判定区牌兜底）
if (skillId_pick === 'cuiyan_zundi_move_card' || skillId_pick === 'zhanghe_qiaobian_move_card') {
    const moveSrc = state.generals[(ctx.areaOwnerIndex as number) ?? -1]
    if (!moveSrc) return
    const movable = [
        ...Object.values(moveSrc.equip).filter((c): c is Card => !!c),
        ...moveSrc.judgeZone,
    ].filter((c) => candidates.includes(c.id))
    const bestMove = movable
        .sort((a, b) => equipCardValue(b) - equipCardValue(a))[0]
    if (bestMove) payload.cardIds = [bestMove.id]
    return
}
if (skillId_pick === 'jiangwan_jing_shengxi') {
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
    // 知命：把最没用的手牌置于牌堆顶
    payload.cardIds = lowestValueCards(pool, 1)
    return
}
if (skillId_pick === 'qiaozhou_xingbu_discard') {
    // 星卜：弃置最没用的手牌
    payload.cardIds = lowestValueCards(pool, 1)
    return
}
// 诫厉（族钟繇）：从观看过的牌名字数最大的手牌里挑价值最低的交换（至多 maxSwap 张；牌再好也至少换一张试试）
if (skillId_pick === 'yangci_zu_qieyi_top') {
    // 切议：亮出的牌与所用牌颜色/类别不同时，把价值最低的手牌或装备置顶
    const topPick = lowestValueCards(pool, 1)
    if (topPick.length > 0) payload.cardIds = topPick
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
    // 契心②：手牌里的基本牌，优先用【杀】压敌人，其次【桃】/【酒】
    const slashPick = [...pool].filter((c) => isSlash(c))
        .sort((a, b) => keepValue(a) - keepValue(b))[0]
    const chosen = slashPick ?? pool.find((c) => isPeach(c))
        ?? pool.find((c) => c.name === 'wine') ?? pool[0]
    if (chosen) payload.cardIds = [chosen.id]
    return
}
if (skillId_pick === 'wujing_heji') {
    // 合击：使用一张【杀】或【决斗】，挑价值最低的那张
    payload.cardIds = lowestValueCards(pool, 1)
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
// 捷悟②：把最没用的那张手牌置于牌堆顶
if (skillId_pick === 'yangxiu_zu_jiewu_top') {
    const jwRich = state.generals[(ctx.yangxiu_zu_jiewu_top_richIndex as number) ?? -1]
    const jwTopPool = (jwRich?.hand ?? [])
        .filter((c) => candidates.length === 0 || candidates.includes(c.id))
    const jwTop = [...jwTopPool].sort((a, b) => keepValue(a) - keepValue(b))[0]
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
    const giveIds = lowestValueCards(pool, 1)
    payload.cardIds = giveIds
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
    // 献图：按数交出等量牌（优先废牌）
    payload.cardIds = lowestValueCards(pool, Math.min(pool.length, Math.max(1, pickCount)))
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
// 知略·移动（星张郃）：优先搬走敌人价值最高的装备/判定牌
if (skillId_pick === 'zhanghe_xing_zhilue_pick') {
    const owners = (ctx.zhanghe_xing_zhilue_cardOwners as Record<string, number>) ?? {}
    const fieldPool = candidates
        .map((id) => ({ id, owner: state.generals[owners[id]] }))
        .filter(({ owner }) => !!owner?.alive)
    const owned = fieldPool.map((x) => x.id)
    const fromEnemy = owned.filter((id) => isEnemy(state, state.generals[owners[id]], playerId))
    const src = fromEnemy.length > 0 ? fromEnemy : owned
    const cards = [...state.generals.flatMap((g) => [...equippedCards(g), ...g.judgeZone])]
        .filter((c) => src.includes(c.id))
        .sort((a, b) => keepValue(b) - keepValue(a))
    if (cards.length > 0) payload.cardIds = [cards[0].id]
    else payload.action = 'decline'
    return
}
if (skillId_pick === 'zhonghui_quanji') {
    // 权计：把最没用的手牌置于钟会的武将牌上
    payload.cardIds = lowestValueCards(pool, 1)
    return
}
if (skillId_pick === 'fuhuanghou_xuanqiu_give') {
    // 求援：交出一张同类别不同名的牌（挑最便宜的）
    payload.cardIds = lowestValueCards(pool, 1)
    return
}
if (skillId_pick === 'caochong_renxin') {
    // 仁心：优先弃置手牌里的装备牌，其次装备区最不值钱的那张
    const rxHandEquip = pool.filter((c) => c.category === CardCategory.EQUIPMENT)
    if (rxHandEquip.length > 0) {
        payload.cardIds = lowestValueCards(rxHandEquip, 1)
        return
    }
    const rxEquipped = [...equippedCards(self)].sort((a, b) => keepValue(a) - keepValue(b))[0]
    if (rxEquipped) payload.cardIds = [rxEquipped.id]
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
    // 纵玄：置回牌堆顶的牌随后由自己摸到，优先放回价值最高的
    const zxCards = getCentralCards(state).filter((c) => candidates.includes(c.id))
    payload.cardIds = [...zxCards]
        .sort((a, b) => keepValue(b) - keepValue(a))
        .map((c) => c.id)
    if (payload.cardIds.length === 0) payload.action = 'decline'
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
// 驳龙·给牌 / 付牌：一律交最低价值的牌（含装备）
if (skillId_pick === 'wangling_zu_bolong_give') {
    payload.cardIds = lowestValueCards(pool, 1)
    return
}
if (skillId_pick === 'wangling_zu_bolong_pay') {
    const need = Math.max(1, pickCount)
    payload.cardIds = lowestValueCards(pool, need)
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
// 玄注（陆凯）：把手牌里最没用的置为“玄注”
if (skillId_pick === 'lukai_xuanzhu_place') {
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
// 贤膺（秦朗）：本轮不能重复弃牌数，挑最小的未用张数并丢最没用的牌
if (skillId_pick === 'qinlang_xianying_discard') {
    const used = (ctx.qinlang_xianying_discardCounts as number[] | undefined) ?? []
    let take = 0
    for (let n = 0; n <= self.hand.length; n++) {
        if (!used.includes(n)) { take = n; break }
        take = n
    }
    payload.cardIds = lowestValueCards(pool, Math.min(take, pool.length))
    return
}
// 抚宁（赵俨-竞）：须弃满 X 张，优先丢手牌和装备里最没用的
if (skillId_pick === 'zhaoyan_sp_funing_discard') {
    const need = Math.max(1, (ctx.zhaoyan_sp_funing_discardCount as number) ?? 1)
    const all = [...self.hand, ...equippedCards(self)]
    const picks = [...all].sort((a, b) => keepValue(a) - keepValue(b)).slice(0, need)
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
// 矜谨（SP秦朗）：作为伤害来源，弃几张都由自己选，AI 一张也不弃（让秦朗摸满 X 张）
if (skillId_pick === 'qinlang_sp_jinjin_pick') {
    payload.action = 'decline'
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
// 整备 / 神愤：弃置数量固定，按价值从低到高弃满 pickCount 张
if (skillId_pick === 'haozhao_zhengbei' || skillId_pick === 'lvbu_shen_shenfen') {
    const picks = [...pool]
        .sort((a, b) => keepValue(a) - keepValue(b))
        .slice(0, Math.max(0, Math.min(pickCount, pool.length)))
    if (picks.length > 0) payload.cardIds = picks.map((c) => c.id)
    else payload.action = 'decline'
    return
}
// 暮锐（张翼）：这次用牌是白捡的，挑「用出去收益最高」而不是最便宜的：
// 带伤先吃【桃】→ 有敌人时打【杀】/群体锦囊/摸牌锦囊 → 补空装备位 → 兜底仍按最便宜。
if (skillId_pick === 'zhangyi_murui') {
    const mrPool = [...pool]
    const mrFoe = state.generals.some((g) => g.alive && isEnemy(state, g, playerId))
    const mrPick = (self.hp < self.maxHp ? mrPool.find((c) => isPeach(c)) : undefined)
        ?? (mrFoe ? mrPool.find((c) => isSlash(c)) : undefined)
        ?? mrPool.find((c) => c.name === TrickCardName.DRAW_TWO || c.name === TrickCardName.HARVEST
            || c.name === TrickCardName.PEACH_GARDEN
            || (mrFoe && (c.name === TrickCardName.BARBARIANS || c.name === TrickCardName.ARROWS)
                || (mrFoe && c.name === TrickCardName.STEAL)))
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
    if (jxStage === 'foe') {
        const jxBest = [...pool].sort((a, b) => keepValue(b) - keepValue(a))[0]
        if (jxBest) payload.cardIds = [jxBest.id]
        else payload.action = 'decline'
        return
    }
    const jxName = String(ctx.menghuo_mou_jixu_damageName ?? '')
    const jxSlashNames = [BasicCardName.ATTACK, BasicCardName.FIRE_SLASH, BasicCardName.THUNDER_SLASH,
        BasicCardName.ICE_SLASH, BasicCardName.ASSASSINATE].map(String)
    const jxResponder = (c: Card): boolean => {
        if (jxSlashNames.includes(jxName)) return isDodge(c)
        if (jxName === String(TrickCardName.DUEL) || jxName === String(TrickCardName.BARBARIANS)) return isSlash(c)
        if (jxName === String(TrickCardName.ARROWS)) return isDodge(c)
        return false
    }
    const jxGive = [...pool].filter(jxResponder).sort((a, b) => keepValue(a) - keepValue(b))[0]
        ?? [...pool].sort((a, b) => keepValue(a) - keepValue(b))[0]
    if (jxGive) payload.cardIds = [jxGive.id]
    else payload.action = 'decline'
    return
}
// 引兵（祖茂）：把非基本牌置于武将牌上。只从手牌取，绝不拿已装备的武器/防具去存——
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
// 断鞅（黄祖）：重铸目标角色区域里的牌；按该角色**当前**区域与候选交集取，区域变了就少取/取消
if (skillId_pick === 'huangzu_duanyang_pick') {
    const victim = state.generals[Number((ctx as any).huangzu_duanyang_victimIndex ?? -1)]
    const curPool = victim
        ? [...victim.hand, ...equippedCards(victim)].filter((c) => candidates.includes(c.id))
        : []
    const picks = lowestValueCards(curPool, Math.min(pickCount, curPool.length))
    if (picks.length > 0) payload.cardIds = picks
    else payload.action = 'decline'
    return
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
