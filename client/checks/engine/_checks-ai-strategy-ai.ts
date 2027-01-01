/**
 * AI 策略增强 AI：别君翻面安全线 / 苟得选项加权 / 苦渡重铸牌与目标 / 绝途逼弃目标。
 *
 * 对照来源：
 *  - src/engine/ai-respond/skill-activate-confirm.ts（确认/选项分支）
 *  - src/engine/ai-respond-targets.ts（绝途目标分支）
 *  - docs/handbook/generals/liwan.md、mengda.md、yangzhong_zu.md
 * 全部固定种子/固定手牌，不依赖随机。
 */
import { BasicCardName, CardCategory, CardSuit, EquipmentCardName, TrickCardName } from 'sgsoffline-shared'
import { buildMatch as mk, card, check, finishChecks } from '../harness'
import { respondChooseTarget, respondSkillActivateConfirm, respondSkillPickCard } from '../../src/engine/ai-respond-branches'
import { pickSkillOption } from '../../src/engine/ai-skill-option'
import { planCaoxingLiushi } from '../../src/engine/local-ai-play-candidates'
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

// ── 苟得（孟达）：四项按当前场面打分取最高分（不固定顺序） ──
console.log('[策略增强：苟得选项加权]')
{
    const decide = (seed: number, opts: string[], foeHands: number[], setup?: (s: any) => void) => {
        const s = prep(seed, ['mengda', 'huatuo', 'guojia'], ['sunquan', 'zhenji', 'caocao'])
        foeHands.forEach((n, i) => {
            s.generals[3 + i].hand = Array.from({ length: n }, (_, k) => slash(`gd-f${i}-${k}`, 2))
        })
        setup?.(s)
        const payload: any = {}
        respondSkillActivateConfirm(s, AI_PLAYER_ID,
            { skillId: 'mengda_goude', options: opts.map((a) => ({ action: a })) } as any,
            0, payload)
        return payload
    }

    // 敌方残血（1 体力）且空手牌：视为使用【杀】可补刀击杀，压过摸牌的稳定收益
    const killFoe = decide(2711, ['1', '2', '4', '8'], [0, 0, 0], (s) => { s.generals[3].hp = 1 })
    check('苟得：残血空手敌方 → 选视为使用【杀】补刀',
        killFoe.action === '4', JSON.stringify(killFoe))

    // 敌方满血且手牌厚（更可能有【闪】）：杀的价值打折，改选摸牌
    const thickFoe = decide(2712, ['1', '2', '4', '8'], [3, 0, 0])
    check('苟得：敌方满血手牌厚 → 不硬杀，选摸牌',
        thickFoe.action === '1', JSON.stringify(thickFoe))

    // 没有摸牌/杀可选，敌方手牌多：选弃置手牌压敌
    const discardFoe = decide(2713, ['2', '8'], [3, 0, 0])
    check('苟得：无杀无摸而敌手牌多 → 选弃置手牌',
        discardFoe.action === '2', JSON.stringify(discardFoe))

    // 场上手牌最多的是队友（敌方都空手牌）：弃置实际会砸到队友，改选摸牌
    const discardAlly = decide(2714, ['1', '2'], [0, 0, 0], (s) => {
        s.generals[1].hand = Array.from({ length: 5 }, (_, k) => slash(`gd-ally-${k}`, 2))
    })
    check('苟得：弃置会落到队友头上时 → 改选摸牌',
        discardAlly.action === '1', JSON.stringify(discardAlly))

    // 变更势力：只有改成与更多队友同势力（后续同势力角色执行项时自己能再蹭到）才优先于摸牌
    const kingdomGood = decide(2715, ['1', '8'], [0, 0, 0], (s) => {
        s.generals[1].kingdom = 'wei'
        s.generals[2].kingdom = 'wei'
        s.generals[0].hand = [slash('gd-k1', 2), slash('gd-k2', 3), slash('gd-k3', 4)]
    })
    check('苟得：改成与两名队友同势力 → 变更势力优先于摸牌',
        kingdomGood.action === '8', JSON.stringify(kingdomGood))
    const kingdomBad = decide(2716, ['1', '8'], [0, 0, 0], (s) => {
        s.generals[0].hand = [slash('gd-k4', 2), slash('gd-k5', 3), slash('gd-k6', 4)]
    })
    check('苟得：变更势力换不到更多同势力队友 → 选摸牌',
        kingdomBad.action === '1', JSON.stringify(kingdomBad))

    // 前三项都不可用：变更势力兜底
    const kingdomOnly = decide(2717, ['8'], [2, 0, 0])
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

    // 族杨众手里有红桃：敌方 A 两张黑桃（弃不掉该花色→必吃伤害）优先于敌方 B 四张红桃（能弃红桃免伤）
    {
        const s = prep(2733, ['yangzhong_zu', 'huatuo', 'guojia'], ['sunquan', 'zhenji', 'caocao'])
        s.generals[0].hand = [card('jt-owner-heart', BasicCardName.DODGE, CardSuit.HEART, 3)]
        s.generals[3].hand = [
            card('jt-a1', BasicCardName.ATTACK, CardSuit.SPADE, 2),
            card('jt-a2', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        ]
        s.generals[4].hand = Array.from({ length: 4 }, (_, k) => card(`jt-b${k}`, BasicCardName.ATTACK, CardSuit.HEART, 2 + k))
        const payload: any = {}
        respondChooseTarget(s, AI_PLAYER_ID,
            { skillId: 'yangzhong_zu_juetu_target', candidateIndices: [1, 3, 4] } as any, 0, payload)
        check('绝途：优先挑「弃不掉族杨众手牌花色」的必伤目标（即使其手牌更少）',
            payload.targetIndex === 3, JSON.stringify(payload))
    }

    // 敌人都空手牌：退回任意存活角色（此处为有手牌的队友）兜底
    const foeEmpty = decide(2732, [1, 3, 4], { 1: 3, 3: 0, 4: 0 })
    check('绝途：敌人空手牌时退到有手牌的队友兜底',
        foeEmpty.targetIndex === 1, JSON.stringify(foeEmpty))
}

// ── 单牌置顶类技能：下家队友给好牌、下家敌人给废牌 ──
console.log('[策略增强：单牌置顶按下家敌我取舍]')
{
    // 冷方 0/1/2（AI 队友），暖方 3/4/5（敌人）。0 号的下家默认是队友 1 号；
    // 令 1、2 号阵亡后，0 号的下家变成敌人 3 号。
    const topFixture = (seed: number, nextEnemy: boolean) => {
        const s = prep(seed, ['qiaozhou', 'huatuo', 'guojia'], ['sunquan', 'zhenji', 'caocao'])
        if (nextEnemy) { s.generals[1].alive = false; s.generals[2].alive = false }
        return s
    }
    const pickCard = (
        s: any, skillId: string, pool: any[], ctxExtra: Record<string, unknown> = {},
    ) => {
        const payload: any = {}
        respondSkillPickCard(s, AI_PLAYER_ID,
            { skillId, candidateCardIds: pool.map((c) => c.id), ...ctxExtra } as any, 0, payload)
        return payload
    }
    const goodCard = () => card('top-peach', BasicCardName.PEACH, CardSuit.HEART, 3)   // keepValue 100
    const midCard = () => card('top-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)   // keepValue 80
    const junkCard = () => card('top-wine', BasicCardName.WINE, CardSuit.SPADE, 9)     // keepValue 55

    // 知命：下家队友给桃，下家敌人给酒（价值最低）
    for (const nextEnemy of [false, true]) {
        const s = topFixture(2741 + (nextEnemy ? 1 : 0), nextEnemy)
        const pool = [goodCard(), midCard(), junkCard()]
        s.generals[0].hand = pool
        const p = pickCard(s, 'qiaozhou_zhiming_top', pool)
        const want = nextEnemy ? 'top-wine' : 'top-peach'
        check(`知命：下家${nextEnemy ? '敌人' : '队友'} → 置顶${nextEnemy ? '废牌' : '好牌'}（${want}）`,
            p.cardIds?.[0] === want, JSON.stringify(p))
    }
    // 切议：同上，候选含装备区
    for (const nextEnemy of [false, true]) {
        const s = topFixture(2743 + (nextEnemy ? 1 : 0), nextEnemy)
        const pool = [goodCard(), midCard(), junkCard()]
        s.generals[0].hand = pool
        const p = pickCard(s, 'yangci_zu_qieyi_top', pool)
        const want = nextEnemy ? 'top-wine' : 'top-peach'
        check(`切议：下家${nextEnemy ? '敌人' : '队友'} → 置顶${nextEnemy ? '废牌' : '好牌'}（${want}）`,
            p.cardIds?.[0] === want, JSON.stringify(p))
    }
    // 捷悟②：从被观看角色的手牌里置顶
    for (const nextEnemy of [false, true]) {
        const s = topFixture(2745 + (nextEnemy ? 1 : 0), nextEnemy)
        const pool = [goodCard(), midCard(), junkCard()]
        s.generals[0].hand = pool
        const p = pickCard(s, 'yangxiu_zu_jiewu_top', pool, { yangxiu_zu_jiewu_top_richIndex: 0 })
        const want = nextEnemy ? 'top-wine' : 'top-peach'
        check(`捷悟②：下家${nextEnemy ? '敌人' : '队友'} → 置顶${nextEnemy ? '废牌' : '好牌'}（${want}）`,
            p.cardIds?.[0] === want, JSON.stringify(p))
    }
    // 纵玄：弃牌置回牌堆顶——下家队友全放回（好牌在前）；下家敌人只放废牌，都是好牌就放弃
    {
        const s = topFixture(2747, false)
        const pool = [goodCard(), midCard(), junkCard()]
        for (const c of pool) (c as any).centralTurn = s.turnSerial
        s.discard = pool
        const p = pickCard(s, 'yufan_zongxuan', pool)
        check('纵玄：下家队友 → 好牌在前全部放回',
            Array.isArray(p.cardIds) && p.cardIds[0] === 'top-peach' && p.cardIds.length === 3,
            JSON.stringify(p))
    }
    {
        const s = topFixture(2748, true)
        const pool = [goodCard(), midCard(), junkCard()]
        for (const c of pool) (c as any).centralTurn = s.turnSerial
        s.discard = pool
        const p = pickCard(s, 'yufan_zongxuan', pool)
        check('纵玄：下家敌人 → 只放废牌（酒），好牌不给',
            JSON.stringify(p.cardIds) === JSON.stringify(['top-wine']), JSON.stringify(p))
    }
    {
        const s = topFixture(2749, true)
        const pool = [goodCard(), midCard()]
        for (const c of pool) (c as any).centralTurn = s.turnSerial
        s.discard = pool
        const p = pickCard(s, 'yufan_zongxuan', pool)
        check('纵玄：下家敌人且弃牌全是好牌 → 放弃（不送好牌）',
            p.action === 'decline' && !p.cardIds?.length, JSON.stringify(p))
    }

    // 攻心：下家队友 → 把敌方♥牌置顶（挪给自己人）；下家敌人 → 弃置
    for (const nextEnemy of [false, true]) {
        const s = topFixture(2750 + (nextEnemy ? 1 : 0), nextEnemy)
        s.generals[3].hand = [card('gx-heart', BasicCardName.PEACH, CardSuit.HEART, 3)]
        const act = pickSkillOption(s, s.generals[0], AI_PLAYER_ID, 'lvmeng_jie_gongxin_choice',
            [{ action: 'discard', label: '弃置' }, { action: 'top', label: '置顶' }],
            { lvmeng_jie_gongxin_targetIndex: 3 } as any)
        check(`攻心：下家${nextEnemy ? '敌人' : '队友'} → ${nextEnemy ? '弃置' : '置顶'}`,
            act === (nextEnemy ? 'discard' : 'top'), String(act))
    }

    // 雅俊：拼点赢后置顶一张拼点牌——下家队友给桃（价值高），下家敌人给杀（价值低）
    for (const nextEnemy of [false, true]) {
        const s = topFixture(2752 + (nextEnemy ? 1 : 0), nextEnemy)
        const a = card('yj-a', BasicCardName.ATTACK, CardSuit.SPADE, 7)
        const b = card('yj-b', BasicCardName.PEACH, CardSuit.HEART, 8)
        s.discard = [a, b]
        const act = pickSkillOption(s, s.generals[0], AI_PLAYER_ID, 'cuiyan_yajun_place',
            [{ action: `place:${a.id}`, label: 'a' }, { action: `place:${b.id}`, label: 'b' }, { action: 'decline', label: '不放置' }],
            {} as any)
        const want = nextEnemy ? `place:${a.id}` : `place:${b.id}`
        check(`雅俊：下家${nextEnemy ? '敌人' : '队友'} → 置顶${nextEnemy ? '低价值牌' : '高价值牌'}`,
            act === want, String(act))
    }

    // 流矢：♥牌置顶当杀——下家队友挑价值最高的♥，下家敌人只舍得给废♥（好牌不出）
    for (const nextEnemy of [false, true]) {
        const s = topFixture(2754 + (nextEnemy ? 1 : 0), nextEnemy)
        const hand = [
            card('ls-peach', BasicCardName.PEACH, CardSuit.HEART, 3),
            card('ls-draw', TrickCardName.DRAW_TWO, CardSuit.HEART, 7, CardCategory.TRICK),
            card('ls-slash-h', BasicCardName.ATTACK, CardSuit.HEART, 8),
            card('ls-slash-s', BasicCardName.ATTACK, CardSuit.SPADE, 9),
        ]
        s.generals[0].hand = hand
        const enemies = [{ index: 3, g: s.generals[3] }]
        const plan = planCaoxingLiushi(s, s.generals[0], hand, enemies)
        const want = nextEnemy ? 'ls-slash-h' : 'ls-peach'
        check(`流矢：下家${nextEnemy ? '敌人' : '队友'} → 用${nextEnemy ? '废♥' : '好♥'}当杀（${want}）`,
            plan?.cardId === want, JSON.stringify(plan))
    }
}

finishChecks('AI 策略增强 AI：别君 / 苟得 / 苦渡 / 绝途 场面化取舍')
