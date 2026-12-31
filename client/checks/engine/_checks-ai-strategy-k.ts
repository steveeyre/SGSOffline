/**
 * AI 策略增强 L：出牌报价里残留的“顺位首项 / 忽略手牌厚薄与牌富度”选目标分支修正。
 *
 * 单机引擎回归检查：npm run check --workspace=client
 * 全部用例使用固定随机种子与固定手牌/装备，失败时退出码非 0。
 * 夹具：0/1/2 为冷方（AI_PLAYER_ID，己方），3/4/5 为暖方（敌人），空牌堆、满体力。
 */
import {
    BasicCardName, CardCategory, CardSuit, EquipSlot, EquipmentCardName,
} from 'sgsoffline-shared'
import { buildMatch as mk, card, check, finishChecks } from '../harness'
import { aiState } from '../../src/engine/local-ai-state'
import { aiPlayOne } from '../../src/engine/local-ai-play'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { classifyMistake } from './_mistakes'

const slash = (id: string, suit: CardSuit, v: number) =>
    card(id, BasicCardName.ATTACK, suit, v)
const dodge = (id: string, suit: CardSuit, v: number) =>
    card(id, BasicCardName.DODGE, suit, v)
const longWeapon = (id: string) =>
    card(id, EquipmentCardName.FANGTIAN_HALBERD, CardSuit.SPADE, 6, CardCategory.EQUIPMENT,
        { equipSlot: EquipSlot.WEAPON, attackRange: 4 }) as any

/** 3v3 夹具：0/1/2 己方（active=0），3/4/5 敌人，空牌堆、手牌清空、满体力。 */
const prep = (seed: number, ownerId: string, mateIds: string[], foeIds: string[]) => {
    const s: any = mk(foeIds, [ownerId, ...mateIds], seed)
    s.activeGeneralIndex = 0
    for (const g of s.generals) { g.hp = g.maxHp; g.hand = [] }
    return s
}

/** 跑一次只收集（不执行）的出牌决策，返回指定键的候选动作目标下标。 */
const offerTarget = (s: any, key: string): number[] | null => {
    aiState.collectedPlayOptions = null
    aiPlayOne(s, AI_PLAYER_ID, true)
    const options = (aiState.collectedPlayOptions ?? []) as any[]
    const option = options.find((o) => o.key === key)
    if (!option) return null
    const act = option.replayAct ?? option.act
    return (act?.targetIndices ?? null) as number[] | null
}

console.log('[AI 策略增强 L：平指（庞宏）按牌富度挑目标]')
{
    // 评骘：观看一名角色手牌并展示一张。原策略取“首个有手牌”的敌人，无视牌富度。
    // 3 号位残血 1 张裸牌（集火顺位靠前）、4 号位满血 4 张且佩长兵器（牌富度更高），
    // 价值口径应挑 4 号位，而不是按集火顺位盲取 3 号位。
    const s = prep(9601, 'panghong', ['guojia', 'huatuo'], ['caocao', 'caocao', 'caocao'])
    s.generals[3].hp = 1
    s.generals[3].hand = [slash('ph3', CardSuit.SPADE, 3)]
    s.generals[4].hand = [
        slash('ph4a', CardSuit.SPADE, 3), slash('ph4b', CardSuit.CLUB, 4),
        slash('ph4c', CardSuit.DIAMOND, 5), slash('ph4d', CardSuit.HEART, 6),
    ]
    s.generals[4].equip.weapon = longWeapon('ph4-w')
    s.generals[5].hand = [slash('ph5', CardSuit.SPADE, 3)]
    s.generals[0].hand = [slash('ph0', CardSuit.SPADE, 7)]
    const target = offerTarget(s, 'panghong_pingzhi')
    check('平指：优先挑牌富度更高（4 号位），不按集火顺位盲取残血 3 号位',
        target?.[0] === 4, JSON.stringify(target))
}

console.log('[AI 策略增强 L：挑衅（徐母）按手牌厚薄二次排序]')
{
    // 挑衅：除非目标对你出杀，否则弃其一牌。空手目标是零风险拆牌；有牌目标按厚薄排序。
    // 3 号位残血 2 张（集火顺位靠前）、4 号位空手、5 号位 2 张，应优先空手的 4 号位。
    const s = prep(9602, 'xumu', ['guojia', 'huatuo'], ['caocao', 'caocao', 'caocao'])
    s.generals[3].hp = 1
    s.generals[3].hand = [slash('tx3a', CardSuit.SPADE, 3), slash('tx3b', CardSuit.CLUB, 4)]
    s.generals[3].equip.weapon = longWeapon('tx3-w')
    s.generals[4].equip.weapon = longWeapon('tx4-w')
    s.generals[5].hand = [slash('tx5a', CardSuit.SPADE, 3), slash('tx5b', CardSuit.CLUB, 4)]
    s.generals[0].hand = [dodge('tx0', CardSuit.HEART, 2)]
    const target = offerTarget(s, 'tiaoxin')
    check('挑衅：空手（零风险）敌人优先（4 号位），不按集火顺位盲取残血 3 号位',
        target?.[0] === 4, JSON.stringify(target))
}

console.log('[AI 策略增强 L：诛佞（刘永）攻击目标按杀价值排序]')
{
    // 诛佞：给队友“隙”后印出的杀打敌人。原策略取攻击范围内顺位首项，不按杀目标价值。
    // 3 号位满血 3 张牌、4 号位满血空手，应优先空手的 4 号位。
    const s = prep(9603, 'liuyong', ['guojia', 'huatuo'], ['caocao', 'caocao', 'caocao'])
    s.generals[0].equip.weapon = longWeapon('zy0-w')
    s.generals[0].hand = [slash('zy0', CardSuit.SPADE, 7)]
    s.generals[1].hand = [slash('zy1', CardSuit.SPADE, 3)]
    s.generals[3].hand = [
        slash('zy3a', CardSuit.SPADE, 3), slash('zy3b', CardSuit.CLUB, 4), slash('zy3c', CardSuit.DIAMOND, 5),
    ]
    s.generals[4].hand = []
    s.generals[5].hand = [slash('zy5a', CardSuit.SPADE, 3), slash('zy5b', CardSuit.CLUB, 4), slash('zy5c', CardSuit.DIAMOND, 5)]
    const target = offerTarget(s, 'liuyong_zhuning')
    check('诛佞：攻击目标优先空手敌人（4 号位）',
        target?.[1] === 4, JSON.stringify(target))
}

console.log('[AI 策略增强 L：斩杀名单口径对齐 local-ai KILL_OFFER_KEYS]')
{
    // 义继（SP 关平）红牌当杀，与武圣/龙胆同属转化杀爆发，应进杀伤报价名单。
    const trace: any = {
        seed: 1, step: 1, round: 1, activeIndex: 0,
        play: {
            candidates: [
                { key: 'yiji', score: 70, plans: [], chosen: false },
                { key: 'draw_two', score: 60, plans: [], chosen: true },
            ],
            chosen: { key: 'draw_two', score: 60, plans: [] },
            objective: { kind: 'focus-core', reason: '斩杀敌方核心' },
            reason: '斩杀敌方核心',
        },
    }
    const m = classifyMistake(trace)
    check('义继转化杀计入杀伤名单：漏刀被识别为 missed-kill',
        m?.kind === 'missed-kill', JSON.stringify(m))

    // 对照：候选里没有任何杀伤键时不误报 missed-kill。
    const plain: any = {
        seed: 1, step: 1, round: 1, activeIndex: 0,
        play: {
            candidates: [
                { key: 'draw_two', score: 60, plans: [], chosen: true },
                { key: 'equip_armor', score: 50, plans: [], chosen: false },
            ],
            chosen: { key: 'draw_two', score: 60, plans: [] },
            objective: { kind: 'focus-core', reason: '斩杀敌方核心' },
            reason: '斩杀敌方核心',
        },
    }
    check('无杀伤候选时不误报 missed-kill',
        classifyMistake(plain)?.kind !== 'missed-kill', JSON.stringify(classifyMistake(plain)))
}

finishChecks('AI 策略增强 K')
