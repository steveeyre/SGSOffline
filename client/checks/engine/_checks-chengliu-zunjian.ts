/**
 * S3 第二批：闪王濬【乘流】与星诸葛瑾【尊谏】。
 *
 * 修复前两条都是「探针 4 局 / 12 局一次都不发」：
 * - 【乘流】是阶段询问型（准备阶段 `SKILL_ACTIVATE_CONFIRM`），AI 侧没有分支，
 *   走到通用兜底就放弃，后面「选目标 → 选方式 → 弃装备继续」三段从不发生；
 * - 【尊谏】有报价分支，但打分是「34 + 9X − 弃牌价值×0.4 ≥ 45」——一张牌底价就 55~65，
 *   扣完永远上不了 45，等于永久关闭。
 *
 * 这里锁住两侧：乘流三段链走完、只打敌人、藤甲改火杀、残局不烧装备；
 * 尊谏按「队伍净赚几张」报价、目标挑手牌最少的队友、不把自己打空。
 */
import { BasicCardName, CardCategory, CardSuit, EquipmentCardName, TrickCardName, Faction } from 'sgsoffline-shared'
import { buildMatch as build, card, check, finishChecks } from '../harness'
import { maybeChengliuTurnStartAsk } from '../../src/engine/game-actions/wangjun-shan-skills'
import { aiPlayOne, aiRespond } from '../../src/engine/local-ai'
import { aiState } from '../../src/engine/local-ai-state'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { pendingCtx } from '../../src/engine/pending-context'

const logText = (s: any) => s.log.map((l: any) => l.text ?? '').join('\n')
const optionKeys = (): string[] => {
    const collected = (aiState.collectedPlayOptions ?? []) as Array<{ key?: unknown }>
    aiState.collectedPlayOptions = null
    return collected.map((o) => String(o.key))
}

/** 闪王濬坐 AI 侧 generals[0]；equips 是给他自己的装备数量，用武器与马凑 */
function chengliuBoard(seed: number, selfEquips: number) {
    const s = build(['caocao', 'sunquan', 'zhenji'], ['wangjun_shan', 'guojia', 'machao'], seed)
    s.generals.forEach((g: any) => { g.hand = [] })
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    const self = s.generals[0]
    self.hp = self.maxHp = 4
    self.chengliuTurn = -1
    self.chengliuChosen = []
    self.chengliuPending = false
    self.equip = {} as any
    const gear = [
        card('cl-w', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6, CardCategory.EQUIPMENT,
            { equipSlot: 'weapon', attackRange: 2 }),
        card('cl-h1', EquipmentCardName.PLUS_HORSE, CardSuit.HEART, 5, CardCategory.EQUIPMENT,
            { equipSlot: 'plus_horse' }),
        card('cl-h2', EquipmentCardName.MINUS_HORSE, CardSuit.DIAMOND, 5, CardCategory.EQUIPMENT,
            { equipSlot: 'minus_horse' }),
    ]
    const slots = ['weapon', 'plus_horse', 'minus_horse']
    for (let i = 0; i < selfEquips; i++) (self.equip as any)[slots[i]] = gear[i]
    return s
}

{
    // ── 乘流：有敌人装备更少时，AI 自己走完三段并打出伤害 ──
    const s = chengliuBoard(6401, 2)
    const victim = s.generals[3]
    victim.hp = victim.maxHp = 3
    const hpBefore = victim.hp
    check('乘流：准备阶段会问是否发动', maybeChengliuTurnStartAsk(s, s.generals[0]), s.pendingResponseQueue.length)
    // 一轮完整流程是 5 段：确认 → 选目标 → 选方式 →（弃装备继续）→ 选装备牌，再回到选目标
    for (let i = 0; i < 10 && s.pendingResponseQueue.length > 0; i++) aiRespond(s, AI_PLAYER_ID)
    check('乘流：AI 接受后走完选目标/选方式，对装备更少的敌人造成 1 点伤害（修复前通用兜底一律放弃）',
        victim.hp === hpBefore - 1 && logText(s).includes('【乘流】'), `${victim.hp} / ${logText(s)}`)
    check('乘流：结算结束时询问队列已清空', s.pendingResponseQueue.length === 0,
        s.pendingResponseQueue.map((p: any) => pendingCtx(p)?.skillId))
}

{
    // ── 乘流：候选里只有队友时不发（不误伤） ──
    const s = chengliuBoard(6402, 2)
    // 敌方全员 2 件装备 = 不比王濬少；只有一个队友 0 件
    for (const i of [3, 4, 5]) {
        s.generals[i].equip = {
            weapon: card(`foe-w${i}`, EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6),
            armor: card(`foe-a${i}`, EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.CLUB, 2),
        } as any
    }
    s.generals[1].equip = {} as any
    maybeChengliuTurnStartAsk(s, s.generals[0])
    aiRespond(s, AI_PLAYER_ID)
    check('乘流：只能打到队友时放弃（不给队友送伤害）', s.pendingResponseQueue.length === 0,
        s.pendingResponseQueue.map((p: any) => pendingCtx(p)?.skillId))
}

{
    // ── 乘流：目标穿藤甲时改用火杀（火焰伤害 +1） ──
    const s = chengliuBoard(6403, 2)
    const victim = s.generals[3]
    victim.hp = victim.maxHp = 4
    victim.equip = { armor: card('cl-tj', EquipmentCardName.VINE, CardSuit.SPADE, 2) } as any
    maybeChengliuTurnStartAsk(s, s.generals[0])
    for (let i = 0; i < 3 && s.pendingResponseQueue.length > 0; i++) aiRespond(s, AI_PLAYER_ID)
    check('乘流：目标穿藤甲时选「视为使用火【杀】」而不是 1 点伤害',
        logText(s).includes('视为对') && logText(s).includes('使用火【杀】'), logText(s))
}

{
    // ── 乘流：还有敌人可打、且装备不止一件时才弃装备打第二轮 ──
    const s = chengliuBoard(6404, 3)
    for (const i of [3, 4]) {
        s.generals[i].hp = s.generals[i].maxHp = 5
        s.generals[i].equip = {} as any
    }
    const before = [s.generals[3].hp, s.generals[4].hp]
    maybeChengliuTurnStartAsk(s, s.generals[0])
    for (let i = 0; i < 12 && s.pendingResponseQueue.length > 0; i++) aiRespond(s, AI_PLAYER_ID)
    const after = [s.generals[3].hp, s.generals[4].hp]
    const dealt = before.reduce((n, hp, i) => n + (hp - after[i]), 0)
    check('乘流：弃一张装备换第二轮，两个敌人各掉 1 点', dealt >= 2,
        `before=${before} after=${after} / ${logText(s)}`)
    check('乘流：第二轮确实弃了一张装备牌', logText(s).includes('弃置装备牌'), logText(s))
}

/** 星诸葛瑾坐 AI 侧；hand 直接给定，队友手牌数决定目标 */
function zunjianBoard(seed: number, hand: any[], allyHands: number[]) {
    const s = build(['caocao', 'sunquan', 'zhenji'], ['zhugejin_xing', 'guojia', 'machao'], seed)
    s.generals.forEach((g: any) => { g.hand = [] })
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    const self = s.generals[0]
    self.hp = self.maxHp = 3
    self.zunjianSuitsPhase = []
    self.zunjianDisabledTurn = -1
    self.hand = hand
    s.generals[1].hand = Array.from({ length: allyHands[0] }, (_, i) =>
        card(`al1-${i}`, BasicCardName.DODGE, CardSuit.DIAMOND, 3))
    s.generals[2].hand = Array.from({ length: allyHands[1] }, (_, i) =>
        card(`al2-${i}`, BasicCardName.DODGE, CardSuit.DIAMOND, 4))
    s.deck = Array.from({ length: 20 }, (_, i) => card('zj-dk' + i, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    return s
}

{
    // ── 尊谏：弃 1 张换队友摸 3 张（队伍净赚 2 张）就该报 ──
    const hand = [
        card('zj-s1', TrickCardName.IRON_CHAIN, CardSuit.SPADE, 5, CardCategory.TRICK),
        card('zj-h1', BasicCardName.DODGE, CardSuit.HEART, 7),
    ]
    const s = zunjianBoard(6411, hand, [0, 4])
    const self = s.generals[0]
    const ally = s.generals[1]
    const deckBefore = s.deck.length
    aiPlayOne(s, AI_PLAYER_ID, true)
    const keys = optionKeys()
    check('尊谏：弃 1 张换 3 张摸牌（净赚 2 张）要进候选表，修复前按弃牌价值扣分永远上不了 45',
        keys.includes('skill:zunjian'), keys)

    // 真打一遍：目标应是手牌最少的队友，摸 3 张，自己黑桃清空
    // 手牌刻意不用【铁索连环】：它能重铸，报价分会把尊谏挤下去，测的就不是这里了
    const s2 = zunjianBoard(6412, [
        card('zj-s1b', BasicCardName.DODGE, CardSuit.SPADE, 5),
        card('zj-h1b', BasicCardName.DODGE, CardSuit.HEART, 7),
    ], [0, 4])
    const self2 = s2.generals[0]
    const ally2 = s2.generals[1]
    aiPlayOne(s2, AI_PLAYER_ID, false)
    aiState.collectedPlayOptions = null
    check('尊谏：目标挑手牌最少的队友，而不是自己',
        ally2.hand.length === 3 && self2.hand.every((c: any) => c.suit !== CardSuit.SPADE),
        `ally=${ally2.hand.length} self=${self2.hand.map((c: any) => c.suit)}`)
    check('尊谏：日志写明弃了几张、令谁摸几张',
        logText(s2).includes('【尊谏】') && logText(s2).includes('摸3张'), logText(s2))
}

{
    // ── 尊谏：弃完会把自己打成空手时不报 ──
    const s = zunjianBoard(6413, [
        card('zj-s2', TrickCardName.IRON_CHAIN, CardSuit.SPADE, 5, CardCategory.TRICK),
    ], [0, 2])
    aiPlayOne(s, AI_PLAYER_ID, true)
    const keys = optionKeys()
    check('尊谏：弃完手里一张不剩时不报（净赚几张也不换空手）',
        !keys.includes('skill:zunjian'), keys)
}

finishChecks('闪王濬 乘流 / 星诸葛瑾 尊谏')