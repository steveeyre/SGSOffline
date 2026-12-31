/**
 * AI 策略增强 AA：审计 `client/src/engine/ai-respond-helpers.ts` 残余的「未排序直接取首项 /
 * 忽略牌值或敌我」分支。
 *
 * 归属源码：client/src/engine/ai-respond-helpers.ts（本批不改源码，见下「审计结论」）。
 *
 * 审计结论：
 *  - 其余选牌分支（酒自救 / 激将 / 惊惧 / 缔盟 / 普通闪 / 赈赡敌方兜底）已由 T、X 及既有
 *    断言锁定，本批不再触碰；
 *  - `otherAliveIndex` 无敌人兜底 `others[0]`（座次首项）经调用点复核后方向歧义，保留不改，
 *    理由见文件尾注释；本切片只落回归守卫，把当前行为钉住，后续若要改盟友排序须先补口径。
 *
 * 全部固定种子 / 固定手牌，不依赖随机。直接调用 helpers，夹具由 harness.buildMatch 构造。
 */
import { BasicCardName, CardSuit, Faction } from 'sgsoffline-shared'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { otherAliveIndex, pickSharedTarget } from '../../src/engine/ai-respond-helpers'
import { buildMatch as mk, card, check, finishChecks } from '../harness'

const slash = (id: string, suit: CardSuit, v: number) =>
    card(id, BasicCardName.ATTACK, suit, v)
const dodge = (id: string, suit: CardSuit, v: number) =>
    card(id, BasicCardName.DODGE, suit, v)

// ── otherAliveIndex：敌方侧按集火价值取最高分（M 批口径回归守卫） ────────────────
console.log('[策略增强 AA：兜底选目标]')

{
    const s = mk(['liubei', 'sunquan', 'zhenji'], ['caocao', 'guojia', 'huatuo'], 101)
    // 3 号满血手牌厚；4 号残血空手（集火价值更高）
    s.generals[3].hp = 4; s.generals[3].maxHp = 4
    s.generals[3].hand = [
        dodge('r1', CardSuit.CLUB, 2),
        slash('r2', CardSuit.SPADE, 5), slash('r3', CardSuit.CLUB, 6),
        slash('r4', CardSuit.DIAMOND, 7),
    ]
    s.generals[4].hp = 1; s.generals[4].maxHp = 4
    s.generals[4].hand = []
    const idx = otherAliveIndex(s, 0, AI_PLAYER_ID)
    check('兜底目标：优先集火残血空手的敌人（4 号）', idx === 4, idx)
}

// ── otherAliveIndex：无敌人兜底（口径存疑，保留座次首项，仅钉住当前行为） ──────────
{
    const s = mk(['liubei', 'sunquan', 'zhenji'], ['caocao', 'guojia', 'huatuo'], 103)
    for (const i of [3, 4, 5]) s.generals[i].faction = Faction.COOL
    const idx = otherAliveIndex(s, 0, AI_PLAYER_ID)
    // 无敌人时候选均为同队盟友；当前实现按座次取 others[0]（1 号）。方向歧义未改，
    // 此断言只防止行为被无意改动，不代表座次首项就是最优选择。
    check('兜底目标：无敌人时退到其他存活角色（1 号）', idx === 1, idx)
}

// ── pickSharedTarget：slash 口径只认敌人，盟友不参与出杀目标 ────────────────────
console.log('[策略增强 AA：通用出杀目标口径]')

{
    const s = mk(['liubei', 'sunquan', 'zhenji'], ['caocao', 'guojia', 'huatuo'], 104)
    // 3 号满血厚手，4 号残血空手，5 号中血；应落到集火价值最高的 4 号
    s.generals[3].hp = 4; s.generals[3].maxHp = 4
    s.generals[3].hand = [dodge('d3', CardSuit.CLUB, 2), slash('s3', CardSuit.SPADE, 5)]
    s.generals[4].hp = 1; s.generals[4].maxHp = 4
    s.generals[4].hand = []
    s.generals[5].hp = 3; s.generals[5].maxHp = 4
    s.generals[5].hand = [slash('s5', CardSuit.HEART, 8)]
    const all = [0, 1, 2, 3, 4, 5]
    const foe = pickSharedTarget(s, AI_PLAYER_ID, all, 'slash')
    check('通用出杀：在敌人中取集火价值最高的残空手目标（4 号）', foe === 4, foe)
}

{
    // 场上没有敌人：slash 口径不返回盟友目标（盟友由各技能自己的分支另行决定）
    const s = mk(['liubei', 'sunquan', 'zhenji'], ['caocao', 'guojia', 'huatuo'], 105)
    for (const i of [3, 4, 5]) s.generals[i].faction = Faction.COOL
    const all = [0, 1, 2, 3, 4, 5]
    const target = pickSharedTarget(s, AI_PLAYER_ID, all, 'slash')
    check('通用出杀：无敌人时 slash 口径不下给盟友', target === undefined, target)
}

finishChecks('AI 策略增强 AA')
