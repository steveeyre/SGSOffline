/**
 * AI 策略增强 M：响应辅助策略里的「卖血取舍 / 兜底选目标 / 出杀取牌」启发式补强。
 *
 * 归属源码：client/src/engine/ai-respond-helpers.ts
 * 本批修三处：
 *  1. 刚烈（基础 xiahoudun_ganglie / 竞 xiahoudun_jing_ganglie）卖血：旧口径只要 hp>1 且牌堆
 *     非空就硬吃，未评估判定成功率、来源防守/血量与自身血线；改为血量安全线 + 判定不大概率落空
 *     + 反伤/拆牌打得到人才吃。
 *  2. otherAliveIndex：兜底目标旧按座次取第一个敌人，改为按集火价值取敌方最高分。
 *  3. pickSlash：普通【杀】旧按手牌顺序取首张，改为按保留价值取最便宜的一张，属性杀留下。
 *
 * 全部固定种子/固定手牌，不依赖随机。直接调用 helpers，夹具由 harness.buildMatch 构造。
 */
import { BasicCardName, CardSuit, Faction } from 'sgsoffline-shared'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import {
    intentionalDamageDecline, otherAliveIndex, pickSlash,
} from '../../src/engine/ai-respond-helpers'
import { buildMatch as mk, card, check, finishChecks } from '../harness'

/** 0 号冷方（AI）是自己，3 号暖方（WARM）是敌方来源；其余位置空牌堆 */
function freshMatch(selfId: string, seed: number) {
    const s = mk(['guanyu', 'zhangfei', 'machao'], [selfId, 'guojia', 'sunquan'], seed)
    s.generals[0].alive = true
    s.generals[3].alive = true
    return s
}

function plainSlash(id: string, suit: CardSuit, value: number) {
    return card(id, BasicCardName.ATTACK, suit, value)
}

// ── 刚烈（基础夏侯惇）：卖血取舍 ─────────────────────────────────────────────
console.log('[策略增强 M：刚烈（基础）卖血取舍]')

{
    // 血线安全、判定大概率成功、来源残血空手（反伤打得到人）：值得硬吃
    const s = freshMatch('xiahoudun', 11)
    const me = s.generals[0]
    const foe = s.generals[3]
    me.hp = 3; me.maxHp = 4
    foe.hp = 1; foe.hand = []
    s.deck = [
        plainSlash('g1', CardSuit.SPADE, 7), plainSlash('g2', CardSuit.CLUB, 8),
        plainSlash('g3', CardSuit.DIAMOND, 6), plainSlash('g4', CardSuit.HEART, 3),
    ]
    const decline = intentionalDamageDecline(s, 0, 3, undefined)
    check('刚烈：血线安全且来源残血空手时硬吃换反伤', decline === true, decline)
}

{
    // 2 血无狮子：再吃一刀就进濒死，不硬吃
    const s = freshMatch('xiahoudun', 12)
    const me = s.generals[0]
    const foe = s.generals[3]
    me.hp = 2; me.maxHp = 4
    foe.hp = 1; foe.hand = []
    s.deck = [plainSlash('g1', CardSuit.SPADE, 7)]
    const decline = intentionalDamageDecline(s, 0, 3, undefined)
    check('刚烈：2 血无狮子不硬吃', decline === false, decline)
}

{
    // 牌堆红桃占比 ≥60%：基础刚烈大概率落空，不硬吃
    const s = freshMatch('xiahoudun', 13)
    const me = s.generals[0]
    const foe = s.generals[3]
    me.hp = 3; me.maxHp = 4
    foe.hp = 1; foe.hand = []
    s.deck = [
        card('h1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('h2', BasicCardName.PEACH, CardSuit.HEART, 5),
        card('h3', BasicCardName.PEACH, CardSuit.HEART, 7),
        plainSlash('g4', CardSuit.SPADE, 7), plainSlash('g5', CardSuit.CLUB, 8),
    ]
    const decline = intentionalDamageDecline(s, 0, 3, undefined)
    check('刚烈：牌堆红桃过多、判定大概率落空时不吃', decline === false, decline)
}

{
    // 来源牌厚又有闪：刚烈多半只拆他便宜牌，自己又不是满血，不吃
    const s = freshMatch('xiahoudun', 14)
    const me = s.generals[0]
    const foe = s.generals[3]
    me.hp = 3; me.maxHp = 4
    foe.hp = 3; foe.maxHp = 4
    foe.hand = [
        card('f1', BasicCardName.DODGE, CardSuit.CLUB, 2),
        plainSlash('f2', CardSuit.SPADE, 5), plainSlash('f3', CardSuit.CLUB, 6),
        plainSlash('f4', CardSuit.DIAMOND, 7), plainSlash('f5', CardSuit.HEART, 8),
    ]
    s.deck = [plainSlash('g1', CardSuit.SPADE, 7)]
    const decline = intentionalDamageDecline(s, 0, 3, undefined)
    check('刚烈：来源牌厚且有防时不硬吃', decline === false, decline)
}

{
    // 来源是队友：即便有刚烈也不触发卖血（既有敌我闸门，回归守卫）
    const s = freshMatch('xiahoudun', 15)
    const me = s.generals[0]
    const mate = s.generals[3]
    me.hp = 3; me.maxHp = 4
    mate.faction = Faction.COOL
    mate.hp = 1; mate.hand = []
    s.deck = [plainSlash('g1', CardSuit.SPADE, 7)]
    const decline = intentionalDamageDecline(s, 0, 3, undefined)
    check('刚烈：来源为队友时不卖血', decline === false, decline)
}

// ── 刚烈（竞夏侯惇）：红伤/黑弃，判定落空代价低于基础版 ─────────────────────────
console.log('[策略增强 M：刚烈（竞）卖血取舍]')

{
    const s = freshMatch('xiahoudun_jing', 16)
    const me = s.generals[0]
    const foe = s.generals[3]
    me.hp = 3; me.maxHp = 4
    foe.hp = 1; foe.hand = []
    s.deck = [plainSlash('g1', CardSuit.SPADE, 7)]
    const decline = intentionalDamageDecline(s, 0, 3, undefined)
    check('竞刚烈：来源残血空手时硬吃', decline === true, decline)
}

{
    const s = freshMatch('xiahoudun_jing', 17)
    const me = s.generals[0]
    const foe = s.generals[3]
    me.hp = 2; me.maxHp = 4
    foe.hp = 1; foe.hand = []
    s.deck = [plainSlash('g1', CardSuit.SPADE, 7)]
    const decline = intentionalDamageDecline(s, 0, 3, undefined)
    check('竞刚烈：2 血无狮子不硬吃', decline === false, decline)
}

// ── otherAliveIndex：兜底目标按集火价值排序，不再按座次盲取首个敌人 ───────────
console.log('[策略增强 M：兜底选目标]')

{
    const s = mk(['liubei', 'sunquan', 'zhenji'], ['caocao', 'guojia', 'huatuo'], 21)
    // 3 号满血手牌厚；4 号残血空手（集火价值更高）
    s.generals[3].hp = 4; s.generals[3].maxHp = 4
    s.generals[3].hand = [
        card('r1', BasicCardName.DODGE, CardSuit.CLUB, 2),
        plainSlash('r2', CardSuit.SPADE, 5), plainSlash('r3', CardSuit.CLUB, 6),
        plainSlash('r4', CardSuit.DIAMOND, 7),
    ]
    s.generals[4].hp = 1; s.generals[4].maxHp = 4
    s.generals[4].hand = []
    const idx = otherAliveIndex(s, 0, AI_PLAYER_ID)
    check('兜底目标：优先集火残血空手的敌人（4 号）', idx === 4, idx)
}

{
    // 场上没有敌人：退到任意其他存活角色，不再误判成敌人
    const s = mk(['liubei', 'sunquan', 'zhenji'], ['caocao', 'guojia', 'huatuo'], 22)
    for (const i of [3, 4, 5]) s.generals[i].faction = Faction.COOL
    const idx = otherAliveIndex(s, 0, AI_PLAYER_ID)
    check('兜底目标：无敌人时退到其他存活角色（1 号）', idx === 1, idx)
}

// ── pickSlash：普通杀优先打出，属性杀留下 ────────────────────────────────────
console.log('[策略增强 M：出杀取牌]')

{
    const s = mk(['caocao', 'guojia', 'huatuo'], ['sunquan', 'zhenji', 'luzhi'], 31)
    s.generals[0].hand = [
        card('s-fire', BasicCardName.FIRE_SLASH, CardSuit.SPADE, 4),
        plainSlash('s-plain', CardSuit.SPADE, 7),
    ]
    const id = pickSlash(s, 0)
    check('普通杀优先打出，保留属性杀', id === 's-plain', id)
}

{
    // 只有普通杀：底价相同，稳定排序保持手牌顺序（回归守卫）
    const s = mk(['caocao', 'guojia', 'huatuo'], ['sunquan', 'zhenji', 'luzhi'], 32)
    s.generals[0].hand = [
        plainSlash('s-first', CardSuit.CLUB, 9),
        plainSlash('s-second', CardSuit.SPADE, 7),
    ]
    const id = pickSlash(s, 0)
    check('普通杀之间按手牌顺序取首张', id === 's-first', id)
}

finishChecks('AI 策略增强 M')
