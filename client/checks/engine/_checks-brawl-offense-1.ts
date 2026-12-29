/**
 * 乱斗池非族系第二十四批·菜刀/多刀主题（SP蔡文姬 / 曹纯 / 曹性）
 * 攻略规则见 docs/handbook/annotations/groups/{caiwenji_sp,caochun,caoxing}.json。
 */
import { BasicCardName, CardCategory, CardSuit, EquipmentCardName, Faction, TrickCardName, TurnPhase } from 'sgsoffline-shared'
import { respondChooseTarget, respondSkillPickCard, respondSkillActivateConfirm } from '../../src/engine/ai-respond-branches'
import { planCaoxingLiushi } from '../../src/engine/local-ai-play-candidates'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks } from '../harness'

console.log('[乱斗池非族系第二十四批·菜刀/多刀主题（SP蔡文姬/曹纯/曹性）]')

function prep(aiIds: string[], enemyIds: string[], seed: number) {
    const s = build(enemyIds, aiIds, seed)
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = seed
    s.roundSerial = 1
    s.pendingResponseQueue = []
    s.discard = []
    s.log = []
    for (const g of s.generals) { g.hp = g.maxHp; g.hand = [] }
    return s
}

// ── SP蔡文姬·陈情：己方濒死确认；敌方濒死需有己方队友目标才当制衡发动 ──
{
    const s = prep(['caiwenji_sp', 'sunshangxiang', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 9601)
    const self = s.generals[0]
    const outAlly: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'caiwenji_sp_chenqing', caiwenji_sp_chenqing_dyingIndex: 1,
    } as any, 0, outAlly)
    check('陈情 AI：己方角色濒死时确认发动', outAlly.action === 'confirm', outAlly)
    const outEnemy: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'caiwenji_sp_chenqing', caiwenji_sp_chenqing_dyingIndex: 3,
    } as any, 0, outEnemy)
    check('陈情 AI：敌方濒死且己方仍有队友可指定时，当四牌制衡确认发动', outEnemy.action === 'confirm', outEnemy)
    s.generals[1].alive = false
    s.generals[2].alive = false
    const outNoAlly: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'caiwenji_sp_chenqing', caiwenji_sp_chenqing_dyingIndex: 3,
    } as any, 0, outNoAlly)
    check('陈情 AI：敌方濒死但无己方队友可指定时放弃，不白送敌方过牌', outNoAlly.action !== 'confirm', outNoAlly)
    s.generals[1].alive = true
    self.chenqingRound = 1
    const outUsed: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'caiwenji_sp_chenqing', caiwenji_sp_chenqing_dyingIndex: 1,
    } as any, 0, outUsed)
    check('陈情 AI：本轮已发动过时不再确认（每轮限一次）', outUsed.action !== 'confirm', outUsed)
}

// ── SP蔡文姬·陈情选目标：优先有额外摸/弃收益的队友，其次手牌多且花色分散 ──
{
    const s = prep(['caiwenji_sp', 'sunshangxiang', 'caocao'], ['zhenji', 'guojia', 'xiahoudun'], 9602)
    const pair = s.generals[2]
    const xj = s.generals[1]
    pair.hand = [card('cq-a', BasicCardName.ATTACK, CardSuit.SPADE, 2), card('cq-b', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('cq-c', BasicCardName.PEACH, CardSuit.DIAMOND, 4), card('cq-d', BasicCardName.ATTACK, CardSuit.CLUB, 5)] as any
    xj.hand = [card('cq-e', BasicCardName.ATTACK, CardSuit.SPADE, 6)] as any
    const payload: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'caiwenji_sp_chenqing', candidateIndices: [1, 2], caiwenji_sp_chenqing_dyingIndex: 0,
    } as any, 0, payload)
    check('陈情选人：孙尚香（枭姬额外收益）优先于手牌更多的普通队友', payload.targetIndex === 1, payload)
}

// ── SP蔡文姬·陈情选牌：救己方凑四花色；敌方濒死时避开四花色齐全免得救活敌人 ──
{
    const s = prep(['caiwenji_sp', 'sunshangxiang', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 9603)
    const self = s.generals[0]
    self.hand = [
        card('cq-s1', BasicCardName.ATTACK, CardSuit.SPADE, 2), card('cq-s2', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('cq-h1', BasicCardName.DODGE, CardSuit.HEART, 4), card('cq-c1', BasicCardName.ATTACK, CardSuit.CLUB, 5),
        card('cq-d1', BasicCardName.DODGE, CardSuit.DIAMOND, 6),
    ] as any
    const allyPayload: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'caiwenji_sp_chenqing_discard', count: 4,
        candidateCardIds: self.hand.map(c => c.id), caiwenji_sp_chenqing_dyingIndex: 1,
    } as any, 0, allyPayload)
    const allySuits = new Set((allyPayload.cardIds ?? []).map((id: string) => self.hand.find(c => c.id === id)?.suit))
    check('陈情选牌：救己方时尽量凑四花色（四花色不同才视为桃）',
        allySuits.size === 4 && (allyPayload.cardIds ?? []).length === 4, [...allySuits])

    const enemyPayload: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'caiwenji_sp_chenqing_discard', count: 4,
        candidateCardIds: self.hand.map(c => c.id), caiwenji_sp_chenqing_dyingIndex: 3,
    } as any, 0, enemyPayload)
    const enemySuits = new Set((enemyPayload.cardIds ?? []).map((id: string) => self.hand.find(c => c.id === id)?.suit))
    check('陈情选牌：敌方濒死当过牌时故意弃同花色，避免凑齐四花色救活敌人',
        (enemyPayload.cardIds ?? []).length === 4 && enemySuits.size < 4, [...enemySuits])
}

// ── SP蔡文姬·默识：残血只剩防御牌时不复制普通杀；高效锦囊仍可复制 ──
{
    const s = prep(['caiwenji_sp', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 9604)
    const self = s.generals[0]
    self.hp = 1
    self.hand = [card('ms-d', BasicCardName.DODGE, CardSuit.HEART, 2), card('ms-p', BasicCardName.PEACH, CardSuit.DIAMOND, 3)] as any
    self.moshiCards = [
        { name: BasicCardName.ATTACK, category: CardCategory.BASIC },
        { name: TrickCardName.DRAW_TWO, category: CardCategory.TRICK },
    ]
    const poorOut: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'caiwenji_sp_moshi', caiwenji_sp_moshi_stage: 0,
    } as any, 0, poorOut)
    check('默识 AI：残血且手里只剩闪/桃时，不为复制普通【杀】打空防御', poorOut.action !== 'confirm', poorOut)
    const keyOut: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'caiwenji_sp_moshi', caiwenji_sp_moshi_stage: 1,
    } as any, 0, keyOut)
    check('默识 AI：即使残血，也优先复制【无中生有】等高效锦囊', keyOut.action === 'confirm', keyOut)
}

// ── SP蔡文姬·默识选牌/目标：杀对仁王盾用红牌；顺差点有牌的敌人、杀/决斗挑最脆目标 ──
{
    const s = prep(['caiwenji_sp', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 9605)
    const self = s.generals[0]
    const nioh = card('ms-shield', EquipmentCardName.NIOH_SHIELD, CardSuit.CLUB, 2) as any
    s.generals[3].equip = { armor: nioh }
    self.hand = [
        card('ms-blk', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('ms-red', BasicCardName.ATTACK, CardSuit.HEART, 8),
    ] as any
    const pickPayload: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'caiwenji_sp_moshi', caiwenji_sp_moshi_name: BasicCardName.ATTACK,
        count: 1, candidateCardIds: self.hand.map(c => c.id),
    } as any, 0, pickPayload)
    check('默识选牌：复制【杀】且敌方装备仁王盾时优先选红牌（可破防具）',
        pickPayload.cardIds?.[0] === 'ms-red', pickPayload)

    const e1 = s.generals[3]
    const e2 = s.generals[4]
    e1.hp = 3; e1.hand = [card('mz-a', BasicCardName.ATTACK, CardSuit.SPADE, 2), card('mz-b', BasicCardName.DODGE, CardSuit.HEART, 3)] as any
    e2.hp = 1; e2.hand = [] as any
    const atkPayload: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'caiwenji_sp_moshi_use', caiwenji_sp_moshi_name: BasicCardName.ATTACK, candidateIndices: [3, 4],
    } as any, 0, atkPayload)
    check('默识选目标：复制【杀】优先打残血手牌少的敌人（补刀，不按座位取第一个）',
        atkPayload.targetIndex === 4, atkPayload)
    const stealPayload: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'caiwenji_sp_moshi_use', caiwenji_sp_moshi_name: TrickCardName.STEAL, candidateIndices: [3, 4],
    } as any, 0, stealPayload)
    check('默识选目标：复制【顺手牵羊】优先选有牌可拿的敌人', stealPayload.targetIndex === 3, stealPayload)
}

// ── 曹纯·缮甲：弃牌优先装备；非装备只弃同一类以保住另一项加成 ──
{
    const s = prep(['caochun', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 9606)
    const self = s.generals[0]
    self.hand = [
        card('sj-eq', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6, CardCategory.EQUIPMENT),
        card('sj-b1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('sj-b2', BasicCardName.DODGE, CardSuit.HEART, 8),
        card('sj-t1', TrickCardName.DISMANTLE, CardSuit.CLUB, 3, CardCategory.TRICK),
        card('sj-t2', TrickCardName.STEAL, CardSuit.DIAMOND, 4, CardCategory.TRICK),
    ] as any
    const p2: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'caochun_shanjia', count: 3, candidateCardIds: self.hand.map(c => c.id),
    } as any, 0, p2)
    const chosen = (p2.cardIds ?? []).map((id: string) => self.hand.find(c => c.id === id))
    check('缮甲选牌：优先弃装备，且剩余只弃锦囊不混弃基本牌（保住杀次数+1与虚拟杀）',
        chosen.some((c: any) => c?.id === 'sj-eq')
        && chosen.filter((c: any) => c?.id !== 'sj-eq').every((c: any) => c?.category === CardCategory.TRICK)
        && chosen.length === 3, chosen.map((c: any) => c?.id))

    const keyHand = [card('sj-k1', BasicCardName.PEACH, CardSuit.HEART, 2), card('sj-k2', TrickCardName.NEGATE, CardSuit.SPADE, 3, CardCategory.TRICK)] as any
    self.hand = keyHand
    const skipOut: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'caochun_shanjia', caochun_shanjia_discardCount: 2,
    } as any, 0, skipOut)
    check('缮甲 AI：手牌全是关键牌且无装备可弃时跳过发动', skipOut.action !== 'confirm', skipOut)
    self.hand = [...keyHand, card('sj-eq2', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6, CardCategory.EQUIPMENT)] as any
    const goOut: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'caochun_shanjia', caochun_shanjia_discardCount: 2,
    } as any, 0, goOut)
    check('缮甲 AI：有装备可弃时确认发动', goOut.action === 'confirm', goOut)
    self.hand = keyHand
    const slashPayload: any = {}
    s.generals[3].hp = 3
    s.generals[4].hp = 1
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'caochun_shanjia_slash', candidateIndices: [3, 4],
    } as any, 0, slashPayload)
    check('缮甲虚拟杀选目标：优先补刀残血敌人', slashPayload.targetIndex === 4, slashPayload)
}

// ── 曹性·流矢：下家是敌人时避开好♥牌；留防御；目标叠手牌将超上限的敌人；流矢②只看溢出 ──
{
    const s = prep(['caoxing', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 9607)
    const cx = s.generals[0]
    const heartPeach = card('ls-peach', BasicCardName.PEACH, CardSuit.HEART, 2) as any
    const heartSlash = card('ls-slash', BasicCardName.ATTACK, CardSuit.HEART, 7) as any
    cx.hand = [heartPeach, heartSlash, card('ls-d', BasicCardName.DODGE, CardSuit.DIAMOND, 8)] as any
    const enemies = [1, 2, 3].map(i => ({ index: i, g: s.generals[i] }))
    // 下家是队友（孙权）：允许送桃；这里桃是救命牌，仍要留一张防御（有闪），可以送桃
    const allyPlan = planCaoxingLiushi(s, cx, cx.hand, enemies)
    check('流矢 AI：下家是队友时可把♥桃送给下家', allyPlan?.cardId === 'ls-peach' || allyPlan?.cardId === 'ls-slash', allyPlan)
    // 下家是敌人：不能把♥桃置顶送敌人
    s.generals[1].faction = s.generals[3].faction
    const foePlan = planCaoxingLiushi(s, cx, cx.hand, enemies)
    check('流矢 AI：下家是敌人时不把♥桃置顶送敌人，改选低价值♥杀', foePlan?.cardId === 'ls-slash', foePlan)
    // 目标优先：敌人3手牌将超上限且已叠1层，优先继续叠他
    s.generals[3].hp = 3; s.generals[3].hand = [card('ls-f1', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('ls-f2', BasicCardName.ATTACK, CardSuit.CLUB, 3), card('ls-f3', BasicCardName.ATTACK, CardSuit.DIAMOND, 4)] as any
    s.generals[3].liushiPenalty = 1
    s.generals[3].handLimitPenalty = 1
    const focusPlan = planCaoxingLiushi(s, cx, cx.hand, enemies)
    check('流矢 AI：优先把流矢叠在同一名已叠层/手牌将超上限的敌人身上', focusPlan?.targetIndex === 3, focusPlan)

    // 流矢②：敌方当前回合角色手牌溢出才确认；未溢出时不浪费
    s.activeGeneralIndex = 3
    s.generals[3].liushiPenalty = 0
    s.generals[3].handLimitPenalty = 0
    s.generals[3].hp = 1
    s.generals[3].hand = [] as any
    const noOver: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, { skillId: 'caoxing_liushi_penalty' } as any, 0, noOver)
    check('流矢② AI：敌方当前回合角色手牌未超上限时不发动', noOver.action !== 'confirm', noOver)
    s.generals[3].hand = [card('ls-o1', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('ls-o2', BasicCardName.ATTACK, CardSuit.CLUB, 3)] as any
    const overOut: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, { skillId: 'caoxing_liushi_penalty' } as any, 0, overOut)
    check('流矢② AI：敌方当前回合角色手牌将超上限时确认减其手牌上限', overOut.action === 'confirm', overOut)
}

finishChecks('乱斗池非族系第二十四批·菜刀/多刀主题（SP蔡文姬/曹纯/曹性）')