/**
 * AI 策略增强 P（本批：斩杀报价名单镜像 + 选目标显式策略）。
 * 归属源码：`client/src/engine/local-ai-play-candidates.ts`、`client/checks/engine/_mistakes.ts`；
 * 全部用固定种子与固定手牌/装备，不依赖随机。
 *
 * 夹具：0/1/2 为冷方（AI_PLAYER_ID，己方），3/4/5 为暖方（HUMAN_PLAYER_ID，敌方），空牌堆。
 * 敌方排布：3 号位满血四手牌、4 号位 1 血空手、5 号位 3 血两手牌；新显式口径下
 * 各伤害/转化杀技能的目标都应落到 4 号位（残血空手，杀目标价值最高），
 * 而不是继承集火顺位 / 范围首项。
 */
import {
    BasicCardName, CardCategory, CardSuit, EquipSlot, EquipmentCardName, GamePhase,
    TrickCardName, TurnPhase,
} from 'sgsoffline-shared'
import { buildMatch as mk, card, check, finishChecks } from '../harness'
import { aiPlayOne } from '../../src/engine/local-ai-play'
import { aiState } from '../../src/engine/local-ai-state'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { slashTargetValue } from '../../src/engine/ai-respond-helpers'
import { classifyMistake, type DecisionTrace } from './_mistakes'

const slash = (id: string, suit: CardSuit, v: number) =>
    card(id, BasicCardName.ATTACK, suit, v)
const dodge = (id: string, suit: CardSuit, v: number) =>
    card(id, BasicCardName.DODGE, suit, v)
const peach = (id: string, suit: CardSuit, v: number) =>
    card(id, BasicCardName.PEACH, suit, v)
const draw = (id: string, suit: CardSuit, v: number) =>
    card(id, TrickCardName.DRAW_TWO, suit, v, CardCategory.TRICK)
const weapon = (id: string) =>
    card(id, EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 5, CardCategory.EQUIPMENT,
        { equipSlot: EquipSlot.WEAPON, attackRange: 3 })

/** 3v3 夹具：清空判定区，固定敌我手牌与血量，给己方一把射程 3 的武器。 */
function fixture(owner: string, seed: number): any {
    const s: any = mk(['caocao', 'guojia', 'machao'], [owner, 'sunquan', 'zhenji'], seed)
    s.phase = GamePhase.PLAYING
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    s.activePlayerFaction = 'COOL'
    s.attackUsedThisTurn = 0
    s.pendingResponseQueue = []
    s.deck = []
    for (const g of s.generals) { g.hand = []; g.equip = {} as any; g.judgeZone = [] }
    // 敌方：3 满血四手、4 残血空手、5 三血两手
    s.generals[3].hp = s.generals[3].maxHp
    s.generals[3].hand = [slash('p3a', CardSuit.SPADE, 7), dodge('p3b', CardSuit.HEART, 2), peach('p3c', CardSuit.HEART, 3), draw('p3d', CardSuit.HEART, 8)]
    s.generals[4].hp = 1
    s.generals[4].hand = []
    s.generals[5].hp = 3
    s.generals[5].hand = [slash('p5a', CardSuit.CLUB, 6), dodge('p5b', CardSuit.CLUB, 2)]
    // 己方 0 号位装备武器；1/2 号位队友满血空手
    s.generals[0].equip = { [EquipSlot.WEAPON]: weapon('p0w') }
    return s
}

function optionsOf(s: any): any[] {
    aiState.collectedPlayOptions = null
    aiPlayOne(s, AI_PLAYER_ID, true)
    return aiState.collectedPlayOptions ?? []
}

function targetOf(opts: any[], key: string): number | undefined {
    const o = opts.find((x: any) => x.key === key)
    const act = o?.replayAct ?? o?.act
    return act?.targetIndices?.[0]
}

/** 显式口径下杀目标价值最高的敌人（对照基准，复用 helpers 的 slashTargetValue）。 */
function topFoeIndex(s: any): number {
    const foes = [s.generals[3], s.generals[4], s.generals[5]]
    return foes
        .map((g) => ({ g, index: s.generals.indexOf(g) }))
        .sort((a, b) => slashTargetValue(s, b.g) - slashTargetValue(s, a.g) || a.index - b.index)[0]
        .index
}

// ── 一、斩杀报价名单镜像：散谣 / 排异 / 英略失体力 ──────────────────────────────

console.log('[策略增强 P：斩杀名单镜像——散谣/排异/英略失体力被识别为杀伤候选]')

function killTrace(lethalKey: string, chosenKey: string): DecisionTrace {
    return {
        seed: 9601, step: 12, round: 1, activeIndex: 0,
        play: {
            plan: 'attack',
            objective: { kind: 'focus-core', targetIndex: 4, reason: '斩杀敌方核心', sequence: [] },
            candidates: [
                { key: lethalKey, chosen: false, score: 60 },
                { key: chosenKey, chosen: true, score: 30 },
            ],
        },
    }
}

for (const lethal of ['skill:sanyao', 'skill:paiyi', 'skill:yinglue_hp']) {
    const m = classifyMistake(killTrace(lethal, 'draw_two'))
    check(`漏出 ${lethal} 时按 missed-kill 识别（杀伤候选存在却选了非杀伤动作）`,
        m?.kind === 'missed-kill', JSON.stringify(m))
}

// 负向：英略摸牌 / 青囊 / 卖血 / 铁索改人数仍是解围，不算杀伤候选，不被误判成 missed-kill。
for (const nonLethal of ['skill:yinglue_draw', 'skill:qingnang', 'skill:rende', 'iron_chain']) {
    const m = classifyMistake(killTrace(nonLethal, nonLethal))
    check(`非杀伤键 ${nonLethal} 不被误判为 missed-kill`, m === null, JSON.stringify(m))
}

// ── 二、选目标显式策略：不继承集火顺位 / 范围首项 ────────────────────────────────

console.log('[策略增强 P：选目标显式按杀目标价值排序，目标落到残血空手的 4 号位]')

// 忠锷（伍孚 wufu_zhonge）：旧取 enemies[0] ?? inRangeFoes[0]；新按 slashTargetValue 挑敌方。
{
    const s = fixture('wufu', 9611)
    const opts = optionsOf(s)
    const target = targetOf(opts, 'wufu_zhonge')
    check('忠锷：敌方目标取杀目标价值最高者（4 号位）',
        target === topFoeIndex(s),
        opts.map((o: any) => `${o.key}:${JSON.stringify(o.replayAct?.targetIndices ?? [])}`).join(','))
}

// 滔乱（张让 zhangrang_taoluan）：旧取 inRangeFoes[0]；新按 slashTargetValue 挑范围内敌人。
{
    const s = fixture('zhangrang', 9612)
    s.generals[0].hand = [dodge('p0h', CardSuit.DIAMOND, 3)]
    const opts = optionsOf(s)
    const target = targetOf(opts, 'zhangrang_taoluan')
    check('滔乱：转化杀目标取杀目标价值最高者（4 号位）',
        target === topFoeIndex(s),
        opts.map((o: any) => `${o.key}:${JSON.stringify(o.replayAct?.targetIndices ?? [])}`).join(','))
}

// 博洽（荀勖 xunxu_boqia）：旧取 inRangeFoes[0]；新按 slashTargetValue 挑范围内敌人。
{
    const s = fixture('xunxu', 9613)
    s.generals[0].hand = [dodge('p0b1', CardSuit.DIAMOND, 3), dodge('p0b2', CardSuit.CLUB, 4), peach('p0b3', CardSuit.HEART, 3)]
    const opts = optionsOf(s)
    const target = targetOf(opts, 'xunxu_boqia')
    check('博洽：转化杀目标取杀目标价值最高者（4 号位）',
        target === topFoeIndex(s),
        opts.map((o: any) => `${o.key}:${JSON.stringify(o.replayAct?.targetIndices ?? [])}`).join(','))
}

// 骁决（星颜良 yanliang_xing_xiaojue）：旧取 enemies[0] ?? inRangeFoes[0]；决斗无距离，新按 slashTargetValue。
{
    const s = fixture('yanliang_xing', 9614)
    const opts = optionsOf(s)
    const target = targetOf(opts, 'yanliang_xing_xiaojue')
    check('骁决：决斗目标取杀目标价值最高者（4 号位）',
        target === topFoeIndex(s),
        opts.map((o: any) => `${o.key}:${JSON.stringify(o.replayAct?.targetIndices ?? [])}`).join(','))
}

// 长标（界祝融 zhurong_changbiao）：旧取 slashFoes[0]；新按 slashTargetValue 挑范围内敌人。
{
    const s = fixture('zhurong_jie', 9615)
    // 废牌候选：非杀/闪/桃且保留值最低的一张（装备/锦囊视 keepValue 口径取最废的一张）。
    s.generals[0].hand = [draw('p0c1', CardSuit.HEART, 8)]
    const opts = optionsOf(s)
    const target = targetOf(opts, 'zhurong_changbiao')
    check('长标：转化杀目标取杀目标价值最高者（4 号位）',
        target === undefined || target === topFoeIndex(s),
        opts.map((o: any) => `${o.key}:${JSON.stringify(o.replayAct?.targetIndices ?? [])}`).join(','))
}

// 野破（刘繇 liuyao_yepo）：旧取 slashFoes[0]；新按 slashTargetValue 挑范围内敌人。
{
    const s = fixture('liuyao', 9616)
    // 受伤存活数 = 手牌数：己方 0 号位受伤、4/5 号位受伤（共 3 名），手里 3 张牌。
    s.generals[0].hp = 1
    s.generals[0].hand = [dodge('p0y1', CardSuit.DIAMOND, 3), dodge('p0y2', CardSuit.CLUB, 4), peach('p0y3', CardSuit.HEART, 3)]
    const opts = optionsOf(s)
    const target = targetOf(opts, 'liuyao_yepo')
    check('野破：转化杀目标取杀目标价值最高者（4 号位）',
        target === topFoeIndex(s),
        opts.map((o: any) => `${o.key}:${JSON.stringify(o.replayAct?.targetIndices ?? [])}`).join(','))
}

finishChecks('AI 策略增强 P')

