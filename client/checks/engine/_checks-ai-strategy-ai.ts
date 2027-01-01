/**
 * AI 策略增强 AI：别君翻面安全线 / 苟得选项加权 / 苦渡重铸牌与目标 / 绝途逼弃目标。
 *
 * 对照来源：
 *  - src/engine/ai-respond/skill-activate-confirm.ts（确认/选项分支）
 *  - src/engine/ai-respond-targets.ts（绝途目标分支）
 *  - docs/handbook/generals/liwan.md、mengda.md、yangzhong_zu.md
 * 全部固定种子/固定手牌，不依赖随机。
 */
import { BasicCardName, CardCategory, CardSuit, EquipmentCardName } from 'sgsoffline-shared'
import { buildMatch as mk, card, check, finishChecks } from '../harness'
import { respondChooseTarget, respondSkillActivateConfirm } from '../../src/engine/ai-respond-branches'
import { AI_PLAYER_ID } from '../../src/engine/local-match'

/**
 * 3v3 夹具：aiIds 坐冷方（0/1/2，AI 队友），humanIds 坐暖方（3/4/5，敌人），空牌堆、满体力。
 * subject 固定在冷方下标 0，队友下标 1/2，敌人下标 3/4/5。
 */
const prep = (seed: number, aiIds: string[], humanIds: string[]) => {
    const s = mk(humanIds, aiIds, seed)
    for (const g of s.generals) { g.hp = g.maxHp; g.hand = [] }
    return s
}

const peach = (id: string) => card(id, BasicCardName.PEACH, CardSuit.HEART, 3)
const dodge = (id: string) => card(id, BasicCardName.DODGE, CardSuit.HEART, 4)
const slash = (id: string, value: number) => card(id, BasicCardName.ATTACK, CardSuit.SPADE, value)
const weapon = (id: string) =>
    card(id, EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6, CardCategory.EQUIPMENT,
        { equipSlot: 'weapon', attackRange: 2 })

// ── 别君（李婉）②：翻面防伤的安全线 ──
console.log('[策略增强：别君翻面防伤安全线]')
{
    const decide = (hp: number, amount: number, selfHand: any[], allyHand: any[]) => {
        const s = prep(2701, ['liwan', 'huatuo', 'guojia'], ['sunquan', 'zhenji', 'caocao'])
        const lw = s.generals[0]
        lw.hp = hp
        lw.hand = selfHand
        s.generals[1].hand = allyHand
        const payload: any = {}
        respondSkillActivateConfirm(s, AI_PLAYER_ID,
            { skillId: 'liwan_biejun', liwan_biejun_prevent: true, liwan_biejun_amount: amount } as any,
            0, payload)
        return payload
    }

    // 残血、团队无桃无闪兜底：翻面保住性命
    const lethalThin = decide(1, 1, [], [])
    check('别君：1 血空手牌、队友无回复 → 翻面防伤',
        lethalThin.action === 'confirm', JSON.stringify(lethalThin))

    // 这一下直接致死：不翻面就阵亡，翻面保命
    const lethalHit = decide(1, 2, [], [])
    check('别君：1 血吃 2 点致命伤害 → 翻面保命',
        lethalHit.action === 'confirm', JSON.stringify(lethalHit))

    // 2 血自己有桃兜底：不吃翻面跳过回合的代价
    const selfPeach = decide(2, 1, [peach('bj-self-peach')], [])
    check('别君：2 血手里有桃 → 不翻面',
        selfPeach.action === 'decline', JSON.stringify(selfPeach))

    // 2 血自己有闪兜底：不翻面
    const selfDodge = decide(2, 1, [dodge('bj-self-dodge')], [])
    check('别君：2 血手里有闪 → 不翻面',
        selfDodge.action === 'decline', JSON.stringify(selfDodge))

    // 2 血队友有桃兜底：不翻面
    const allyPeach = decide(2, 1, [slash('bj-self-sl', 5)], [peach('bj-ally-peach')])
    check('别君：2 血队友手里有桃 → 不翻面',
        allyPeach.action === 'decline', JSON.stringify(allyPeach))
}

// ── 苟得（孟达）：四项按场面加权取项 ──
console.log('[策略增强：苟得选项加权]')
{
    const decide = (seed: number, opts: string[], foeHands: number[]) => {
        const s = prep(seed, ['mengda', 'huatuo', 'guojia'], ['sunquan', 'zhenji', 'caocao'])
        foeHands.forEach((n, i) => {
            s.generals[3 + i].hand = Array.from({ length: n }, (_, k) => slash(`gd-f${i}-${k}`, 2))
        })
        const payload: any = {}
        respondSkillActivateConfirm(s, AI_PLAYER_ID,
            { skillId: 'mengda_goude', options: opts.map((a) => ({ action: a })) } as any,
            0, payload)
        return payload
    }

    // 有存活且有手牌的敌人：视为使用【杀】参与集火
    const hasFoe = decide(2711, ['1', '2', '4', '8'], [2, 0, 0])
    check('苟得：有敌方可打 → 选视为使用【杀】',
        hasFoe.action === '4', JSON.stringify(hasFoe))

    // 杀/弃置都不可用时，摸牌（稳定收益）优先于变更势力
    const drawFallback = decide(2712, ['1', '8'], [2, 0, 0])
    check('苟得：杀/拆不可用时摸牌优先于变更势力',
        drawFallback.action === '1', JSON.stringify(drawFallback))

    // 杀不可用、敌人有手牌：选弃置手牌压敌
    const discardFoe = decide(2713, ['2', '8'], [2, 0, 0])
    check('苟得：无杀可选而敌有手牌 → 选弃置手牌',
        discardFoe.action === '2', JSON.stringify(discardFoe))

    // 前三项都不可用：变更势力兜底
    const kingdomOnly = decide(2714, ['8'], [2, 0, 0])
    check('苟得：仅剩变更势力可选 → 变更势力兜底',
        kingdomOnly.action === '8', JSON.stringify(kingdomOnly))
}

// ── 苦渡（族杨众）：重铸牌凑点差、目标给菜刀核心 ──
console.log('[策略增强：苦渡重铸牌与目标]')
{
    // 选牌：闪/桃保留兜底，两张废牌凑最大点差（避免同点开不出额外回合）
    const sPick = prep(2721, ['yangzhong_zu', 'huatuo', 'guojia'], ['sunquan', 'zhenji', 'caocao'])
    sPick.generals[0].hand = [
        dodge('kd-dodge'),
        peach('kd-peach'),
        slash('kd-sl1', 1),
        slash('kd-sl13', 13),
    ]
    const pickPayload: any = {}
    respondSkillActivateConfirm(sPick, AI_PLAYER_ID, { skillId: 'yangzhong_zu_kudu' } as any, 0, pickPayload)
    check('苦渡：重铸牌不挑闪/桃，优先凑大点差的两张废牌',
        pickPayload.action === 'confirm'
            && Array.isArray(pickPayload.cardIds) && pickPayload.cardIds.length === 2
            && !pickPayload.cardIds.includes('kd-dodge')
            && !pickPayload.cardIds.includes('kd-peach')
            && pickPayload.cardIds.includes('kd-sl1')
            && pickPayload.cardIds.includes('kd-sl13'),
        JSON.stringify(pickPayload))

    // 目标：有武器+杀的菜刀队友优先于手牌多的发育型队友
    const sTarget = prep(2722, ['yangzhong_zu', 'huatuo', 'guojia'], ['sunquan', 'zhenji', 'caocao'])
    sTarget.generals[0].hand = [slash('kd-self-a', 2), slash('kd-self-b', 9)]
    // 队友 1：菜刀（武器 + 杀）；队友 2：手牌多但无武器无杀
    const allyBlade = sTarget.generals[1]
    allyBlade.equip.weapon = weapon('kd-ally-weapon')
    allyBlade.hand = [slash('kd-ally-sl', 7)]
    sTarget.generals[2].hand = [
        card('kd-rich-1', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('kd-rich-2', BasicCardName.DODGE, CardSuit.HEART, 5),
        card('kd-rich-3', BasicCardName.PEACH, CardSuit.HEART, 8),
        card('kd-rich-4', BasicCardName.DODGE, CardSuit.HEART, 9),
    ]
    const targetPayload: any = {}
    respondSkillActivateConfirm(sTarget, AI_PLAYER_ID, { skillId: 'yangzhong_zu_kudu' } as any, 0, targetPayload)
    check('苦渡：额外回合优先给持武器的菜刀队友',
        targetPayload.action === 'confirm' && targetPayload.targetIndex === 1,
        JSON.stringify(targetPayload))
}

// ── 绝途（族杨众）：逼弃目标压敌方核心 ──
console.log('[策略增强：绝途逼弃目标]')
{
    const decide = (seed: number, candidates: number[], hands: Record<number, number>) => {
        const s = prep(seed, ['yangzhong_zu', 'huatuo', 'guojia'], ['sunquan', 'zhenji', 'caocao'])
        for (const [idx, n] of Object.entries(hands)) {
            s.generals[Number(idx)].hand = Array.from({ length: n }, (_, k) => slash(`jt-${idx}-${k}`, 2))
        }
        const payload: any = {}
        respondChooseTarget(s, AI_PLAYER_ID,
            { skillId: 'yangzhong_zu_juetu_target', candidateIndices: candidates } as any, 0, payload)
        return payload
    }

    // 敌人 3 号手牌厚、4 号手牌少：逼弃挑手牌厚的敌人
    const richFoe = decide(2731, [1, 3, 4], { 1: 3, 3: 5, 4: 1 })
    check('绝途：逼弃优先挑手牌厚的敌人',
        richFoe.targetIndex === 3, JSON.stringify(richFoe))

    // 敌人都空手牌：退回任意存活角色（此处为有手牌的队友）兜底
    const foeEmpty = decide(2732, [1, 3, 4], { 1: 3, 3: 0, 4: 0 })
    check('绝途：敌人空手牌时退到有手牌的队友兜底',
        foeEmpty.targetIndex === 1, JSON.stringify(foeEmpty))
}

finishChecks('AI 策略增强 AI：别君 / 苟得 / 苦渡 / 绝途 场面化取舍')
