/**
 * 谋陆逊 检查。
 *
 * 覆盖：乱斗池与 3 体力；【隽谋】开局选阴阳、成为牌目标后阳（摸牌/火杀/转阴/失效）与阴
 * （颜色不计手牌上限/横置/横置两人失效/转阳）；【绽炎】限定技回满血、横置伤害来源、
 * 展示手牌与同花色弃牌火焰伤害、全额受伤后重复、失去牌摸等量。
 */
import { BasicCardName, CardSuit, ResponseType, TurnPhase } from 'sgsoffline-shared'
import { BRAWL_POOL_IDS, getGeneralById } from '../../src/engine/generals'
import { dealDamage, handleRespond, handleUseSkill, processAutoExecutePending } from '../../src/engine/game-actions'
import { runCardUsedHooks } from '../../src/engine/game-actions/card-used-hooks'
import { triggerLuxunMouJunmouChoose } from '../../src/engine/game-actions/luxun-mou-skills'
import { getHandLimit } from '../../src/engine/game-state'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks } from '../harness'

function activeWith(seed: number): { s: any; me: any } {
    const s: any = build(['luxun_mou', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], seed)
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 400 + seed
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 16 }, (_, i) => card(`lm-${seed}-${i}`, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    // 对手清掉技能与手牌，避免伤害后触发其他武将询问干扰断言
    for (const g of s.generals.slice(0, 3)) {
        g.skills = []
        g.hand = []
        g.hp = 5
        g.maxHp = 5
    }
    return { s, me: s.generals[3] }
}

console.log('[谋陆逊：隽谋 / 绽炎]')
{
    check('谋陆逊在乱斗池', BRAWL_POOL_IDS.includes('luxun_mou'))
    const def = getGeneralById('luxun_mou')
    check('谋陆逊 吴 3 体力', def?.maxHp === 3 && def?.startingHp === 3 && def?.kingdom === 'wu',
        `${def?.maxHp}/${def?.startingHp}/${def?.kingdom}`)
    check('谋陆逊拥有隽谋与绽炎', (def?.skills ?? []).some((x: any) => x.id === 'luxun_mou_junmou')
        && (def?.skills ?? []).some((x: any) => x.id === 'luxun_mou_zhanyan'))

    // 开局选阴阳：选阴
    {
        const { s, me } = activeWith(401)
        me.hand = [card('lm-choose-h', BasicCardName.PEACH, CardSuit.HEART, 3)]
        triggerLuxunMouJunmouChoose(s)
        const ask = findPending(s, 'luxun_mou_junmou_choose')
        check('隽谋：开局询问初始阴阳', !!ask && ask.targetGeneralIndex === 3)
        if (ask) handleRespond(s, HUMAN_PLAYER_ID, { action: 'yin' } as any)
        check('隽谋：开局可选阴', me.luxunMouJunmouChosen === true && me.luxunMouJunmouYang === false,
            `${me.luxunMouJunmouChosen}/${me.luxunMouJunmouYang}`)
    }
    // 开局选阴阳：放弃保持默认阳
    {
        const { s, me } = activeWith(402)
        me.hand = [card('lm-choose-y', BasicCardName.PEACH, CardSuit.HEART, 3)]
        triggerLuxunMouJunmouChoose(s)
        const ask = findPending(s, 'luxun_mou_junmou_choose')
        if (ask) handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('隽谋：放弃则保持阳', me.luxunMouJunmouChosen === true && me.luxunMouJunmouYang !== false,
            `${me.luxunMouJunmouYang}`)
    }

    // 隽谋·阳：成为目标→确认→选牌→摸1→火杀（无距离次数限制）→转阴
    {
        const { s, me } = activeWith(410)
        me.hand = [
            card('lm-yang-slash', BasicCardName.DODGE, CardSuit.SPADE, 2),
            card('lm-yang-keep', BasicCardName.PEACH, CardSuit.HEART, 5),
        ]
        me.luxunMouJunmouChosen = true
        me.luxunMouJunmouYang = true
        runCardUsedHooks(s, s.generals[0], card('lm-used', BasicCardName.ATTACK, CardSuit.SPADE, 7), [me])
        const confirm = findPending(s, 'luxun_mou_junmou')
        check('隽谋：成为牌目标后询问是否发动', !!confirm)
        if (confirm) handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        const pick = findPending(s, 'luxun_mou_junmou_pick')
        check('隽谋：确认后进入选牌', !!pick)
        if (pick) handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['lm-yang-slash'] } as any)
        const option = findPending(s, 'luxun_mou_junmou_option')
        check('隽谋：阳选牌后询问摸牌选项', !!option)
        const beforeDraw = me.hand.length
        if (option) handleRespond(s, HUMAN_PLAYER_ID, { action: 'draw1' } as any)
        check('隽谋：阳摸一张牌', me.hand.length === beforeDraw + 1, `${beforeDraw}->${me.hand.length}`)
        check('隽谋：阳发动后转为阴', me.luxunMouJunmouYang === false)
        const targetAsk = findPending(s, 'luxun_mou_junmou_target')
        check('隽谋：摸牌后询问火【杀】目标', !!targetAsk)
        const foeBefore = s.generals[0].hp
        let targetRes: any
        if (targetAsk) targetRes = handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
        // 目标无手牌：让 AI 放弃出【闪】，火杀直接造成 1 点火伤
        if (s.pendingResponseQueue[0]?.type === ResponseType.DODGE) {
            handleRespond(s, AI_PLAYER_ID, {} as any)
        }
        // 目标无手牌，火杀直接造成 1 点火伤
        check('隽谋：阳视为火【杀】造成伤害', s.generals[0].hp === foeBefore - 1,
            `${foeBefore}->${s.generals[0].hp} res=${JSON.stringify(targetRes)} queue=${JSON.stringify(s.pendingResponseQueue.map((p: any) => p.type + ':' + p.context?.skillId))} log=${JSON.stringify(s.log.slice(-3).map((e: any) => e.text))}`)
        check('隽谋：火【杀】消耗原手牌', !me.hand.some((c: any) => c.id === 'lm-yang-slash'))
        check('隽谋：阳结算日志记录火杀', s.log.some((e: any) => String(e?.text ?? '').includes('视为火【杀】')))
    }

    // 隽谋·阳：选摸2则本阶段失效
    {
        const { s, me } = activeWith(420)
        me.hand = [
            card('lm-d2-slash', BasicCardName.DODGE, CardSuit.CLUB, 4),
            card('lm-d2-keep', BasicCardName.PEACH, CardSuit.HEART, 6),
        ]
        me.luxunMouJunmouChosen = true
        me.luxunMouJunmouYang = true
        runCardUsedHooks(s, s.generals[0], card('lm-used2', BasicCardName.ATTACK, CardSuit.SPADE, 8), [me])
        if (findPending(s, 'luxun_mou_junmou')) handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        if (findPending(s, 'luxun_mou_junmou_pick')) handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['lm-d2-slash'] } as any)
        const before = me.hand.length
        if (findPending(s, 'luxun_mou_junmou_option')) handleRespond(s, HUMAN_PLAYER_ID, { action: 'draw2' } as any)
        check('隽谋：阳选摸2摸两张牌', me.hand.length === before + 2, `${before}->${me.hand.length}`)
        check('隽谋：摸2后本阶段失效并记录阶段键', !!me.luxunMouJunmouDisabledPhaseKey)
        if (findPending(s, 'luxun_mou_junmou_target')) handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
        s.pendingResponseQueue = []
        runCardUsedHooks(s, s.generals[0], card('lm-used3', BasicCardName.ATTACK, CardSuit.SPADE, 9), [me])
        check('隽谋：本阶段失效后不再询问', !findPending(s, 'luxun_mou_junmou'))
    }

    // 隽谋·阴：选择颜色不计手牌上限 + 横置两人失效 + 转阳
    {
        const { s, me } = activeWith(430)
        me.hand = [
            card('lm-yin-heart', BasicCardName.PEACH, CardSuit.HEART, 3),
            card('lm-yin-spade', BasicCardName.DODGE, CardSuit.SPADE, 6),
        ]
        me.luxunMouJunmouChosen = true
        me.luxunMouJunmouYang = false
        runCardUsedHooks(s, s.generals[0], card('lm-used4', BasicCardName.ATTACK, CardSuit.SPADE, 10), [me])
        if (findPending(s, 'luxun_mou_junmou')) handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        if (findPending(s, 'luxun_mou_junmou_pick')) handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['lm-yin-heart'] } as any)
        check('隽谋：阴选择颜色后转为阳', me.luxunMouJunmouYang === true)
        check('隽谋：阴记录当前红色手牌不计上限', Array.isArray(me.luxunMouJunmouNoLimitCardIds)
            && me.luxunMouJunmouNoLimitCardIds.includes('lm-yin-heart'), JSON.stringify(me.luxunMouJunmouNoLimitCardIds))
        // 手牌上限：发动后再摸到的红色牌不计入豁免（官方口径：只算发动当时的手牌）
        me.hand.push(card('lm-yin-heart2', BasicCardName.PEACH, CardSuit.HEART, 4))
        const withLimit = getHandLimit(me, s.generals)
        me.luxunMouJunmouNoLimitCardIds = undefined
        const baseLimit = getHandLimit(me, s.generals)
        me.luxunMouJunmouNoLimitCardIds = ['lm-yin-heart']
        check('隽谋：阴只把发动时该颜色手牌排除在手牌上限外', withLimit === baseLimit + 1,
            `${baseLimit}->${withLimit}`)
        const askTargets = findPending(s, 'luxun_mou_junmou_targets')
        check('隽谋：阴询问横置至多两名角色', !!askTargets)
        if (askTargets) handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', targetIndices: [0, 1] } as any)
        check('隽谋：阴横置两名角色', s.generals[0].chained === true && s.generals[1].chained === true,
            `${s.generals[0].chained}/${s.generals[1].chained}`)
        check('隽谋：横置两名后本阶段失效', !!me.luxunMouJunmouDisabledPhaseKey)
    }

    // 隽谋·阴：横置一名不失效（用新局避免上一局禁用阶段残留）
    {
        const { s, me } = activeWith(435)
        me.hand = [card('lm-yin-one', BasicCardName.DODGE, CardSuit.SPADE, 6)]
        me.luxunMouJunmouChosen = true
        me.luxunMouJunmouYang = false
        runCardUsedHooks(s, s.generals[0], card('lm-used5', BasicCardName.ATTACK, CardSuit.SPADE, 11), [me])
        if (findPending(s, 'luxun_mou_junmou')) handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        if (findPending(s, 'luxun_mou_junmou_pick')) handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['lm-yin-one'] } as any)
        check('隽谋：阴选黑色只记录当前黑色手牌', Array.isArray(me.luxunMouJunmouNoLimitCardIds)
            && me.luxunMouJunmouNoLimitCardIds.includes('lm-yin-one'),
            JSON.stringify(me.luxunMouJunmouNoLimitCardIds))
        if (findPending(s, 'luxun_mou_junmou_targets')) {
            handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', targetIndices: [0] } as any)
        }
        check('隽谋：横置一名不触发失效', !me.luxunMouJunmouDisabledPhaseKey && s.generals[0].chained === true)
    }

    // 绽炎：受伤来源记账 → 发动回满并横置来源 → 展示→弃牌火伤→全伤重复→放弃后结束
    {
        const { s, me } = activeWith(440)
        me.hp = 2
        me.hand = [
            card('lm-zy-heart', BasicCardName.PEACH, CardSuit.HEART, 2),
            card('lm-zy-spade', BasicCardName.DODGE, CardSuit.SPADE, 8),
        ]
        s.generals[0].hand = [card('lm-zy-foe-h', BasicCardName.PEACH, CardSuit.HEART, 7)]
        // 本局伤害来源记账
        dealDamage(s, s.generals[0], me, 1)
        check('绽炎：记录对谋陆逊造成过伤害的角色',
            (me.luxunMouZhanyanDamagedBy ?? []).includes(0) && me.hp === 1,
            JSON.stringify(me.luxunMouZhanyanDamagedBy))
        s.pendingResponseQueue = []
        const used: any = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'luxun_mou_zhanyan' } as any)
        check('绽炎：出牌阶段可发动', !used?.error, JSON.stringify(used))
        check('绽炎：回复所有体力', me.hp === me.maxHp, `${me.hp}/${me.maxHp}`)
        check('绽炎：横置所有伤害来源', s.generals[0].chained === true)
        check('绽炎：限定技标记已用', (me.usedLimitedSkills ?? []).includes('luxun_mou_zhanyan'))
        const targetAsk = findPending(s, 'luxun_mou_zhanyan_target')
        check('绽炎：询问选择已横置的其他角色', !!targetAsk)
        if (targetAsk) handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', targetIndices: [0] } as any)
        const pick = findPending(s, 'luxun_mou_zhanyan_pick')
        check('绽炎：展示手牌后询问弃同花色牌', !!pick && ((pick.context as any).candidateCardIds ?? []).includes('lm-zy-heart'),
            JSON.stringify((pick?.context as any)?.candidateCardIds))
        const foeHpBefore = s.generals[0].hp
        const handBefore = me.hand.length
        if (pick) handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', cardIds: ['lm-zy-heart'] } as any)
        check('绽炎：弃置同花色牌造成火焰伤害', s.generals[0].hp === foeHpBefore - 1,
            `${foeHpBefore}->${s.generals[0].hp}`)
        check('绽炎：结算期间失去牌摸等量（弃 1 摸 1）', me.hand.length === handBefore - 1 + 1,
            `${handBefore}->${me.hand.length}`)
        processAutoExecutePending(s)
        const repeatPick = findPending(s, 'luxun_mou_zhanyan_pick')
        check('绽炎：所选角色均受伤则重复流程', !!repeatPick)
        let declineRes: any
        if (repeatPick) declineRes = handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('绽炎：放弃弃牌后结算结束并清理状态', !me.luxunMouZhanyanResolving
            && !me.luxunMouZhanyanSelected && !me.luxunMouZhanyanReveal,
            `${me.luxunMouZhanyanResolving} res=${JSON.stringify(declineRes)} head=${JSON.stringify(s.pendingResponseQueue[0]?.context?.skillId)} log=${JSON.stringify(s.log.slice(-3).map((e: any) => e.text))}`)
    }
}

finishChecks('谋陆逊')