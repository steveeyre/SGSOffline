/**
 * AI 策略增强 S：出牌阶段主动技选目标/报价仍按固定首项、固定手牌数排序的分支修正。
 *
 * 单机引擎回归检查：node scripts/run-engine-checks.mjs checks/engine/_checks-ai-strategy-s.ts
 * 全部用例使用固定种子与固定手牌/装备，失败时退出码非 0。
 * 夹具：0/1/2 为冷方（AI_PLAYER_ID，己方），3/4/5 为暖方（敌人），空牌堆、满体力。
 */
import {
    BasicCardName, CardCategory, CardSuit, EquipSlot, EquipmentCardName,
    Faction, GamePhase, TurnPhase,
} from 'sgsoffline-shared'
import { buildMatch as mk, card, check, finishChecks } from '../harness'
import { aiPlayOne } from '../../src/engine/local-ai-play'
import { aiState } from '../../src/engine/local-ai-state'
import { AI_PLAYER_ID } from '../../src/engine/local-match'

/** 3v3 夹具：0/1/2 己方，3/4/5 敌人，空牌堆、手牌清空、满体力。 */
function fixture(owner: string, mates: string[], foes: string[]): any {
    const s: any = mk(foes, [owner, ...mates], 1101)
    s.phase = GamePhase.PLAYING
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.attackUsedThisTurn = 0
    s.pendingResponseQueue = []
    s.deck = []
    s.turnSerial = 0
    for (const g of s.generals) {
        g.hp = g.maxHp
        g.hand = []
        g.equip = {}
        g.judgeZone = []
    }
    return s
}

function optionsOf(s: any): any[] {
    aiState.collectedPlayOptions = null
    aiPlayOne(s, AI_PLAYER_ID, true)
    return aiState.collectedPlayOptions ?? []
}

function offerOf(opts: any[], key: string): any {
    return opts.find((x: any) => x.key === key)
}

function targetOf(opts: any[], key: string): number | undefined {
    const o = offerOf(opts, key)
    return o?.act?.targetIndices?.[0] ?? o?.replayAct?.targetIndices?.[0]
}

const slash = (id: string, suit: CardSuit, v: number) =>
    card(id, BasicCardName.ATTACK, suit, v)
const dodge = (id: string, suit: CardSuit, v: number) =>
    card(id, BasicCardName.DODGE, suit, v)
const peach = (id: string) =>
    card(id, BasicCardName.PEACH, CardSuit.HEART, 3)
const equip = (id: string, name: EquipmentCardName, suit: CardSuit, slot: EquipSlot) =>
    card(id, name, suit, 3, CardCategory.EQUIPMENT, { equipSlot: slot })

console.log('[策略增强 S：主动技选目标按场面取舍]')

// ── 峻刑（界满宠）：原先只按手牌数取最多者；已翻面的目标被选项2翻回正面等于白送，
//    必须跳过；未翻面目标再按富裕度/威胁排序。 ──────────────────────────────
{
    const s = fixture('manchong_jie', ['sunquan', 'zhenji'], ['caocao', 'guojia', 'machao'])
    s.generals[0].hand = [slash('jx1', CardSuit.SPADE, 7), slash('jx2', CardSuit.CLUB, 8)]
    // 3 号位两手牌、未翻面；4 号位五手牌但已翻面（峻刑翻面选项会把他翻回正面）。
    s.generals[3].hand = [dodge('jx3a', CardSuit.HEART, 2), dodge('jx3b', CardSuit.HEART, 3)]
    s.generals[4].hand = [
        slash('jx4a', CardSuit.SPADE, 7), slash('jx4b', CardSuit.CLUB, 8),
        dodge('jx4c', CardSuit.HEART, 2), dodge('jx4d', CardSuit.HEART, 3), dodge('jx4e', CardSuit.HEART, 4),
    ]
    s.generals[4].flipped = true
    const opts = optionsOf(s)
    check('峻刑：跳过已翻面目标，挑有牌的未翻面敌人（3 号位）',
        targetOf(opts, 'skill:junxing') === 3,
        JSON.stringify(opts.map((o: any) => ({ key: o.key, t: o.act?.targetIndices }))))
}

{
    const s = fixture('manchong_jie', ['sunquan', 'zhenji'], ['caocao', 'guojia', 'machao'])
    s.generals[0].hand = [slash('jy1', CardSuit.SPADE, 7), slash('jy2', CardSuit.CLUB, 8)]
    // 两名目标都未翻面：3 号位两手牌，4 号位三手牌，应挑更富裕的 4 号位。
    s.generals[3].hand = [dodge('jy3a', CardSuit.HEART, 2)]
    s.generals[4].hand = [slash('jy4a', CardSuit.SPADE, 7), slash('jy4b', CardSuit.CLUB, 8), dodge('jy4c', CardSuit.HEART, 2)]
    const opts = optionsOf(s)
    check('峻刑：未翻面目标按牌富裕度优先（4 号位）',
        targetOf(opts, 'skill:junxing') === 4,
        JSON.stringify(opts.map((o: any) => ({ key: o.key, t: o.act?.targetIndices }))))
}

// ── 强峙（郑浑）：原先取第一个有牌的敌人；先校验合并牌堆满三张，再优先残血敌人。 ──
{
    const s = fixture('zhenghun', ['sunquan', 'zhenji'], ['caocao', 'guojia', 'machao'])
    s.generals[0].hand = [slash('qz1', CardSuit.SPADE, 7), slash('qz2', CardSuit.CLUB, 8), dodge('qz3', CardSuit.HEART, 2)]
    // 3 号位满血两手牌；4 号位一血一手牌。
    s.generals[3].hp = 3
    s.generals[3].hand = [dodge('qz3a', CardSuit.HEART, 2), dodge('qz3b', CardSuit.HEART, 3)]
    s.generals[4].hp = 1
    s.generals[4].hand = [slash('qz4a', CardSuit.SPADE, 7)]
    const opts = optionsOf(s)
    check('强峙：合并牌堆满三张且优先残血敌人（4 号位）',
        targetOf(opts, 'skill:qiangzhi') === 4,
        JSON.stringify(opts.map((o: any) => ({ key: o.key, t: o.act?.targetIndices }))))
}

{
    const s = fixture('zhenghun', ['sunquan', 'zhenji'], ['caocao', 'guojia', 'machao'])
    // 自己只有一张、3 号位一手牌（合并仅两张）、4 号位空手：牌堆不足三张，引擎必然驳回，不应报价。
    s.generals[0].hand = [slash('qq1', CardSuit.SPADE, 7)]
    s.generals[3].hand = [dodge('qq3a', CardSuit.HEART, 2)]
    const opts = optionsOf(s)
    check('强峙：合并牌堆不足三张时不报价',
        !offerOf(opts, 'skill:qiangzhi'),
        JSON.stringify(opts.map((o: any) => ({ key: o.key, t: o.act?.targetIndices }))))
}

// ── 势斩（界华雄）：原先按体力缺额排序；应优先手里没有【杀】的敌人（被迫掉血）。 ──
{
    const s = fixture('huaxiong_jie', ['sunquan', 'zhenji'], ['caocao', 'guojia', 'machao'])
    s.generals[0].hand = [slash('hz1', CardSuit.SPADE, 7)]
    // 3 号位一手杀、2 血（上限 4，缺额 -2）；4 号位空手、1 血（上限 3，缺额 -2）。
    // 缺额相同时应挑无杀可出的 4 号位。
    s.generals[3].hp = 2
    s.generals[3].hand = [slash('hz3a', CardSuit.SPADE, 7)]
    s.generals[4].hp = 1
    s.generals[4].hand = []
    const opts = optionsOf(s)
    check('势斩：缺额相同时优先空手（无杀可出）的敌人（4 号位）',
        targetOf(opts, 'skill:shizhan') === 4,
        JSON.stringify(opts.map((o: any) => ({ key: o.key, t: o.act?.targetIndices }))))
}

// ── 厉行（SP于禁）：兵粮压手牌最多的敌人（≥3 手牌另外 +28 报价）。F-1263 曾把它改成
//    与断粮共用「少手牌优先」，与 F-969 在《_checks-ai.ts》的回归断言直接冲突，已回退。 ──
{
    const s = fixture('yujin_sp', ['sunquan', 'zhenji'], ['caocao', 'guojia', 'machao'])
    s.generals[0].hand = [
        card('lx1', BasicCardName.WINE, CardSuit.CLUB, 3),
        equip('lx2', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, EquipSlot.WEAPON),
    ]
    // 3 号位四手牌；4 号位一手牌；5 号位三手牌。厉行按手牌最多优先 → 3 号位。
    s.generals[3].hand = [
        slash('lx3a', CardSuit.SPADE, 7), slash('lx3b', CardSuit.CLUB, 8),
        dodge('lx3c', CardSuit.HEART, 2), dodge('lx3d', CardSuit.HEART, 3),
    ]
    s.generals[4].hand = [dodge('lx4a', CardSuit.HEART, 2)]
    s.generals[5].hand = [
        dodge('lx5a', CardSuit.HEART, 2), dodge('lx5b', CardSuit.DIAMOND, 3), dodge('lx5c', CardSuit.HEART, 4),
    ]
    const opts = optionsOf(s)
    check('厉行：兵粮目标选手牌最多的敌人（3 号位）',
        targetOf(opts, 'skill:lixing') === 3,
        JSON.stringify(opts.map((o: any) => ({ key: o.key, t: o.act?.targetIndices }))))
}

// ── 离魂（界貂蝉，巧计授予）：原先按手牌数排序；净赚 = 手牌 - 体力，按净牌差挑目标。 ──
{
    const s = fixture('diaochan_jie', ['sunquan', 'zhenji'], ['caocao', 'guojia', 'machao'])
    const dc = s.generals[0]
    dc.acquiredSkills = ['diaochan_jie_lihun']
    dc.hand = [dodge('lh1', CardSuit.HEART, 2), slash('lh2', CardSuit.SPADE, 7)]
    // 3 号位 5 手 3 血（净 2）；4 号位 4 手 1 血（净 3）。
    s.generals[3].hp = 3
    s.generals[3].hand = [
        peach('lh3a'), dodge('lh3b', CardSuit.DIAMOND, 4), dodge('lh3c', CardSuit.HEART, 2),
        slash('lh3d', CardSuit.SPADE, 7), dodge('lh3e', CardSuit.HEART, 3),
    ]
    s.generals[4].hp = 1
    s.generals[4].hand = [
        peach('lh4a'), dodge('lh4b', CardSuit.DIAMOND, 4),
        slash('lh4c', CardSuit.CLUB, 8), dodge('lh4d', CardSuit.HEART, 2),
    ]
    const opts = optionsOf(s)
    check('离魂：按净赚牌差（手牌-体力）挑目标（4 号位）',
        targetOf(opts, 'skill:lihun') === 4,
        JSON.stringify(opts.map((o: any) => ({ key: o.key, t: o.act?.targetIndices }))))
}

finishChecks('AI 策略增强 S')
