/**
 * 单机引擎回归检查：npm run check --workspace=client
 * 全部用例使用固定随机种子，失败时退出码非 0。
 */
import { Faction, SeatRole, GamePhase, TurnPhase, CardSuit, CardCategory, BasicCardName, TrickCardName, EquipSlot, EquipmentCardName, ResponseType } from 'sgsoffline-shared'
import { pendingCtx } from '../../src/engine/pending-context'
import { getGeneralById, getSkillDefById, BRAWL_POOL_IDS, BALANCE_POOL_IDS, BALANCE_EXT_POOL_IDS, CLASSIC_POOL_IDS } from '../../src/engine/generals'
import { dealDamage, handleRespond, handleUseCard, handleUseSkill, negateWindowTimeout, processAutoExecutePending, loseHp, syncCardState, triggerGoude, markDaili, triggerDaili, maybeZhuri, kingdomOf, maybePingjian, maybeZongxuan, currentPhaseKey } from '../../src/engine/game-actions'
import { createLocalMatch, localDeployGenerals, HUMAN_PLAYER_ID, AI_PLAYER_ID } from '../../src/engine/local-match'
import { listPlayOptions } from '../../src/engine/local-ai'
import { markCentralCard } from '../../src/engine/game-actions/base'
import { handleEndTurn, finishTurn, runTurnStart, enterDiscardPhaseOrSkip } from '../../src/engine/turn-manager'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'

console.log('[乱斗版·牌差类]')
{
    // 峻刑：弃牌后目标选择翻面摸牌
{
    // 潜心（觉醒技）：造成伤害后若已受伤 → 减1点体力上限并获得【荐言】
    const s = build(['xushu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'xiahoudun'], 96)
    const xs = s.generals[3]
    s.activeGeneralIndex = 3
    xs.hp = xs.maxHp - 1
    const qxMaxHp = xs.maxHp
    dealDamage(s, xs, s.generals[2], 1)
    check('潜心：造成伤害后已受伤即觉醒（不必等到目标濒死）',
        xs.awakened === true && xs.maxHp === qxMaxHp - 1, `${xs.awakened}/${xs.maxHp}`)
    check('潜心：觉醒后获得【荐言】', xs.acquiredSkills.includes('xushu_jianyan'), xs.acquiredSkills)
}
console.log('[界徐庶：荐言]')
{
    const s = build(['xushu', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 94)
    const xs = s.generals[3]
    xs.acquiredSkills = ['xushu_jianyan']
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    s.deck = [
        card('jy1', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: 'instant' }),
        card('jy2', BasicCardName.PEACH, CardSuit.HEART, 2),
        card('jy3', EquipmentCardName.QINGGANG_SWORD, CardSuit.CLUB, 6,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON }),
    ]
    const jyUse = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'xushu_jianyan' } as any)
    const kindAsk = findPending(s, 'xushu_jianyan_kind')
    check('荐言：发动后询问类别或颜色',
        !(jyUse as any)?.error && !!kindAsk && (pendingCtx(kindAsk).options ?? []).length === 5,
        `${JSON.stringify(jyUse)} ${JSON.stringify(pendingCtx(kindAsk).options)}`)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'equipment' } as any)
    const jyAsk = findPending(s, 'xushu_jianyan_target')
    check('荐言：按所选类别亮出牌堆中的牌',
        !!jyAsk && s.log.some((l: any) => l.text.includes('荐言') && l.text.includes('青釭剑')),
        `${queue(s)}${s.log.slice(-2).map((l: any) => l.text)}`)
    const jyCandidates = (pendingCtx(jyAsk).candidateIndices ?? []) as number[]
    // 新文本不再限定男性：任何存活角色都可获得
    check('荐言：可选任意存活角色（不限性别）',
        jyCandidates.includes(0) && jyCandidates.includes(1) && jyCandidates.includes(3), jyCandidates)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    check('荐言：选定的角色获得亮出的牌',
        s.generals[0].hand.some((c: any) => c.id === 'jy3') && s.generals[0].hand.length === 1,
        s.generals[0].hand.map((c: any) => c.id))
    // 类别与颜色各限一次：用掉装备类别后仍可用颜色，同一类别不可重复
    const jyColor = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'xushu_jianyan' } as any)
    const jyColorAsk = findPending(s, 'xushu_jianyan_kind')
    check('荐言：用掉一个类别后仍可再发动（选颜色）',
        !(jyColor as any)?.error && (pendingCtx(jyColorAsk).options ?? []).some((o: any) => o.action === 'red'),
        `${JSON.stringify(jyColor)} ${JSON.stringify(pendingCtx(jyColorAsk).options)}`)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'red' } as any)
    const jyRedAsk = findPending(s, 'xushu_jianyan_target')
    if (jyRedAsk) handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    const jyAgain = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'xushu_jianyan' } as any)
    const jyAgainAsk = findPending(s, 'xushu_jianyan_kind')
    check('荐言：同一类别用过后不可重选（类别各限一次）',
        !(jyAgain as any)?.error
        && !(pendingCtx(jyAgainAsk).options ?? []).some((o: any) => o.action === 'equipment'),
        `${JSON.stringify(jyAgain)} ${JSON.stringify(pendingCtx(jyAgainAsk).options)}`)
    // 牌堆里只剩【过河拆桥】：选「基本牌」无牌可亮，不记入已用项
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'basic' } as any)
    check('荐言：牌堆无符合要求的牌时不占用该类别',
        !findPending(s, 'xushu_jianyan_target') && s.generals[3].jianyanUsed?.includes('basic') !== true,
        `${queue(s)}${s.generals[3].jianyanUsed}`)
    const jyLast = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'xushu_jianyan' } as any)
    const jyLastAsk = findPending(s, 'xushu_jianyan_kind')
    const jyLastOptions = ((pendingCtx(jyLastAsk).options ?? []) as any[]).map((o: any) => o.action).sort()
    check('荐言：已用项不再出现在选项里',
        !(jyLast as any)?.error
        && JSON.stringify(jyLastOptions) === JSON.stringify(['basic', 'black', 'trick']),
        `${JSON.stringify(jyLast)} ${JSON.stringify(jyLastOptions)}`)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'trick' } as any)
    const jyTrickAsk = findPending(s, 'xushu_jianyan_target')
    if (jyTrickAsk) handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    const jyFinal = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'xushu_jianyan' } as any)
    const jyFinalOptions = ((pendingCtx(findPending(s, 'xushu_jianyan_kind')).options ?? []) as any[])
        .map((o: any) => o.action).sort()
    check('荐言：锦囊用过后仅剩基本牌与黑色',
        !(jyFinal as any)?.error && JSON.stringify(jyFinalOptions) === JSON.stringify(['basic', 'black']),
        `${JSON.stringify(jyFinal)} ${JSON.stringify(jyFinalOptions)}`)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
}
{
    // 荐言：选择颜色时亮出的牌符合该颜色
    const s = build(['xushu', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 95)
    const xs = s.generals[3]
    xs.acquiredSkills = ['xushu_jianyan']
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    s.deck = [
        card('jyb1', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: 'instant' }),
        card('jyb2', BasicCardName.PEACH, CardSuit.HEART, 2),
    ]
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'xushu_jianyan' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'red' } as any)
    const redAsk = findPending(s, 'xushu_jianyan_target')
    check('荐言：选择颜色时亮出同色牌',
        !!redAsk && s.log.some((l: any) => l.text.includes('荐言') && l.text.includes('桃')),
        queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 3 } as any)
    check('荐言：可以把牌交给自己', xs.hand.some((c: any) => c.id === 'jyb2'), xs.hand.map((c: any) => c.id))
}

    const jx = build(['manchong_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 108)
    const jxMan = jx.generals[3]
    jx.deck = Array.from({ length: 6 }, (_, i) =>
        card('jxd' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    jxMan.hand = [
        card('jx1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('jx2', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    const jxTarget = jx.generals[0]
    jxTarget.hand = [card('jxt1', BasicCardName.PEACH, CardSuit.HEART, 3)]
    handleUseSkill(jx, HUMAN_PLAYER_ID, { skillId: 'manchong_junxing', targetIndices: [0] } as any)
    const jxPick = findPending(jx, 'manchong_junxing')
    check('峻刑：弃牌询问要求至少 1 张（若干张）',
        jxPick?.type === ResponseType.SKILL_PICK_CARD && pendingCtx(jxPick).minCount === 1
        && pendingCtx(jxPick).mandatory === true, JSON.stringify(jxPick?.context ?? null))
    const jxZero = handleRespond(jx, HUMAN_PLAYER_ID, { cardIds: [] } as any)
    check('峻刑：若干张≥1，选 0 张被拒绝', !!jxZero && 'error' in jxZero, JSON.stringify(jxZero))
    check('峻刑：拒绝 0 张后询问仍在队列', !!findPending(jx, 'manchong_junxing'), queue(jx))
    handleRespond(jx, HUMAN_PLAYER_ID, { cardIds: ['jx1'] } as any)
    check('峻刑询问目标', !!findPending(jx, 'manchong_junxing_choice'), queue(jx))
    handleRespond(jx, AI_PLAYER_ID, { action: 'flip' } as any)
    check('峻刑翻面并摸等量牌', jxTarget.flipped === true && jxTarget.hand.length === 2,
        { flipped: jxTarget.flipped, hand: jxTarget.hand.length })

    // 御策：受伤后来源选择令其回复体力
    const yc = build(['manchong_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 109)
    const ycMan = yc.generals[3]
    ycMan.hand = [card('yc1', BasicCardName.ATTACK, CardSuit.SPADE, 5)]
    dealDamage(yc, yc.generals[0], ycMan, 1)
    const ycAsk = findPending(yc, 'manchong_yuce')
    check('御策受伤后先询问满宠是否发动', !!ycAsk && ycAsk.targetGeneralIndex === 3, queue(yc))
    if (ycAsk) {
        yc.pendingResponseQueue = [ycAsk]
        handleRespond(yc, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        const ycSourceAsk = findPending(yc, 'manchong_yuce')
        check('御策满宠确认后询问伤害来源', !!ycSourceAsk && ycSourceAsk.targetGeneralIndex === 0, queue(yc))
        if (ycSourceAsk) {
            yc.pendingResponseQueue = [ycSourceAsk]
            handleRespond(yc, AI_PLAYER_ID, { action: 'heal' } as any)
            check('御策令满宠回复1点体力', ycMan.hp === ycMan.maxHp, `${ycMan.hp}/${ycMan.maxHp}`)
        }
    }

    // 弼昏：手牌数大于上限时，指定他人的牌被取消并由唯一目标获得
    const bh = build(['zhanghua', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 110)
    const bhZhang = bh.generals[3]
    bhZhang.hp = 3
    bhZhang.handLimitDelta = -2
    bhZhang.hand = [
        card('bh-trick', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: 'instant' }),
        card('bh2', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    bh.generals[0].hand = [card('bh-peach', BasicCardName.PEACH, CardSuit.HEART, 4)]
    handleUseCard(bh, HUMAN_PLAYER_ID, { cardId: 'bh-trick', targetIndices: [0] } as any)
    check('弼昏取消并令唯一目标获得此牌',
        bh.generals[0].hand.some((c: any) => c.id === 'bh-trick'), bh.generals[0].hand.map((c: any) => c.id))

    // 辟田：受伤后手牌上限+1
    const pt = build(['zhenghun', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 111)
    const ptZheng = pt.generals[3]
    dealDamage(pt, pt.generals[0], ptZheng, 1)
    check('辟田受伤后手牌上限+1', ptZheng.pitianBonus === 1, ptZheng.pitianBonus)

    // 移荣：摸至手牌上限，然后手牌上限-1
    const yr = build(['wuxian_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 112)
    const yrWu = yr.generals[3]
    yr.deck = Array.from({ length: 6 }, (_, i) =>
        card('yrd' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    yrWu.hand = [card('yr1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    handleUseSkill(yr, HUMAN_PLAYER_ID, { skillId: 'wuxian_zu_yirong' } as any)
    handleRespond(yr, HUMAN_PLAYER_ID, { action: 'draw' } as any)
    check('移荣摸至上限并令上限-1', yrWu.hand.length === 3 && yrWu.handLimitDelta === -1,
        { hand: yrWu.hand.length, delta: yrWu.handLimitDelta })

    // 泥首：装备区的牌进入弃牌堆后，可当【闪电】置于判定区
    const ns = build(['quhuang', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 115)
    const nsQu = ns.generals[3]
    nsQu.equip.weapon = card('ns-old', EquipmentCardName.CROSSBOW, CardSuit.SPADE, 1,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON })
    nsQu.hand = [card('ns-new', EquipmentCardName.KYLIN_BOW, CardSuit.HEART, 5,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON })]
    handleUseCard(ns, HUMAN_PLAYER_ID, { cardId: 'ns-new', targetIndices: [] } as any)
    const nsAsk = findPending(ns, 'quhuang_nishou')
    check('泥首装备牌进弃牌堆后询问', !!nsAsk, queue(ns))
    if (nsAsk) {
        ns.pendingResponseQueue = [nsAsk]
        handleRespond(ns, HUMAN_PLAYER_ID, { action: 'lightning' } as any)
        check('泥首将弃牌当闪电置于判定区',
            nsQu.judgeZone.length === 1 && nsQu.judgeZone[0].name === TrickCardName.LIGHTNING,
            nsQu.judgeZone.map((c: any) => c.name))
    }

    // 冲阵结算完要接着问目标出【闪】（不是把这次【杀】结算丢掉）
    const cz2 = build(['zhaoyun_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 118)
    const cz2Zhao = cz2.generals[3]
    cz2Zhao.hand = [card('cz2-dodge', BasicCardName.DODGE, CardSuit.HEART, 7)]
    cz2.generals[2].hand = [card('cz2-f1', BasicCardName.PEACH, CardSuit.DIAMOND, 3)]
    cz2.deck = Array.from({ length: 6 }, (_, i) => card('cz2d' + i, BasicCardName.ATTACK, CardSuit.CLUB, (i % 9) + 1))
    handleUseCard(cz2, HUMAN_PLAYER_ID, { cardId: 'cz2-dodge', targetIndices: [2] } as any)
    handleRespond(cz2, HUMAN_PLAYER_ID, { action: 'steal' } as any)
    check('冲阵结算后接着询问目标出【闪】',
        queue(cz2)[0] === 'dodge' || queue(cz2)[0]?.startsWith('dodge'), queue(cz2))
    const cz = build(['zhaoyun_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 116)
    const czZhao = cz.generals[3]
    const czFoe = cz.generals[2]
    czZhao.hand = [card('cz-dodge', BasicCardName.DODGE, CardSuit.HEART, 7), card('cz-keep', BasicCardName.ATTACK, CardSuit.SPADE, 6)]
    czFoe.hand = [card('cz-f1', BasicCardName.PEACH, CardSuit.DIAMOND, 3), card('cz-f2', BasicCardName.DODGE, CardSuit.CLUB, 4)]
    cz.deck = Array.from({ length: 6 }, (_, i) => card('czd' + i, BasicCardName.ATTACK, CardSuit.CLUB, (i % 9) + 1))
    handleUseCard(cz, HUMAN_PLAYER_ID, { cardId: 'cz-dodge', targetIndices: [2] } as any)
    const czAsk = findPending(cz, 'zhaoyun_sp_chongzhen')
    check('冲阵龙胆当杀后询问', !!czAsk, queue(cz))
    // 顺序：冲阵先结算（拿牌/伤害），再去问目标出不出【闪】
    check('冲阵排在目标出【闪】之前',
        queue(cz)[0] === 'skill_activate_confirm/zhaoyun_sp_chongzhen'
        && queue(cz).some((q: string) => q.startsWith('dodge')), queue(cz))
    if (czAsk) {
        const czFoeBefore = czFoe.hand.length
        cz.pendingResponseQueue = [czAsk]
        handleRespond(cz, HUMAN_PLAYER_ID, { action: 'steal' } as any)
        check('冲阵获得对方一张手牌',
            czZhao.hand.length === 2 && czFoe.hand.length === czFoeBefore - 1,
            { own: czZhao.hand.length, foe: czFoe.hand.length })
    }

    // 苟得：同势力角色本回合执行过项后，回合结束时可执行一个未执行过的项
    const gd = build(['mengda', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 117)
    const gdMeng = gd.generals[3]
    gd.turnSerial = 5
    gd.deck = Array.from({ length: 6 }, (_, i) => card('gdd' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    gdMeng.goudeTurn = 5
    gdMeng.goudeMask = 1
    triggerGoude(gd, gd.generals[0])
    const gdAsk = findPending(gd, 'mengda_goude')
    check('苟得同势力执行过项后询问', !!gdAsk && (pendingCtx(gdAsk).options ?? []).filter((o: any) => o.action !== 'decline').length === 3, queue(gd))
    if (gdAsk) {
        gd.pendingResponseQueue = [gdAsk]
        handleRespond(gd, HUMAN_PLAYER_ID, { action: '2' } as any)
        check('苟得弃置一名角色一张手牌',
            gdMeng.goudeMask === 3 && gd.generals.slice(0, 3).some((g: any) => g.hand.length === 0),
            { mask: gdMeng.goudeMask, hands: gd.generals.map((g: any) => g.hand.length) })
    }

    // 慨公：对他人造成伤害后，可展示手牌与牌堆底交换
    const kg = build(['lidian_ji', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 118)
    const kgOwner = kg.generals[3]
    kgOwner.hand = [
        card('kg1', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('kg2', BasicCardName.DODGE, CardSuit.HEART, 4),
    ]
    kg.deck = Array.from({ length: 6 }, (_, i) => card('kgd' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    kg.generals[0].hand = []
    dealDamage(kg, kgOwner, kg.generals[0], 1)
    const kgAsk = findPending(kg, 'lidian_ji_kaigong')
    check('慨公对他人造成伤害后询问', !!kgAsk, queue(kg))
    if (kgAsk) {
        kg.pendingResponseQueue = [kgAsk]
        handleRespond(kg, HUMAN_PLAYER_ID, { action: 'self' } as any)
        const kgPick = findPending(kg, 'lidian_ji_kaigong_pick')
        check('慨公可展示自己的手牌', !!kgPick, queue(kg))
        if (kgPick) {
            kg.pendingResponseQueue = [kgPick]
            handleRespond(kg, HUMAN_PLAYER_ID, { action: 'confirm', cardIds: ['kg1'] } as any)
            check('慨公展示牌与牌堆底交换',
                !kgOwner.hand.some((c: any) => c.id === 'kg1')
                && kg.deck[kg.deck.length - 1]?.id === 'kg1'
                && kgOwner.kaigongTurn === kg.turnSerial,
                { hand: kgOwner.hand.map((c: any) => c.id), bottom: kg.deck[kg.deck.length - 1]?.id })
        }
    }

    // 带砺：手牌被展示时标记，回合结束时偶数张可翻面摸三张并展示
    const dl = build(['luoxian', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 119)
    const dlLuo = dl.generals[3]
    dlLuo.hand = [
        card('dl1', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('dl2', BasicCardName.DODGE, CardSuit.HEART, 4),
        card('dl3', BasicCardName.PEACH, CardSuit.CLUB, 5),
    ]
    dl.deck = Array.from({ length: 6 }, (_, i) => card('dld' + i, BasicCardName.PEACH, CardSuit.DIAMOND, (i % 9) + 1))
    markDaili(dl, dlLuo, [dlLuo.hand[0], dlLuo.hand[1]])
    check('带砺标记展示的手牌', (dlLuo.dailiCardIds ?? []).length === 2, { ids: dlLuo.dailiCardIds })
    triggerDaili(dl, dl.generals[0])
    const dlAsk = findPending(dl, 'luoxian_daili')
    check('带砺偶数张回合结束询问', !!dlAsk, queue(dl))
    if (dlAsk) {
        dl.pendingResponseQueue = [dlAsk]
        handleRespond(dl, HUMAN_PLAYER_ID, { action: 'flip' } as any)
        check('带砺翻面摸三张并展示',
            dlLuo.flipped === true && dlLuo.hand.length === 6 && (dlLuo.dailiCardIds ?? []).length === 5,
            { flipped: dlLuo.flipped, hand: dlLuo.hand.length, ids: dlLuo.dailiCardIds })
    }

    // 带砺：奇数张时不询问
    const dl2 = build(['luoxian', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 120)
    const dl2Luo = dl2.generals[3]
    dl2Luo.hand = [
        card('dl2a', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('dl2b', BasicCardName.DODGE, CardSuit.HEART, 4),
    ]
    markDaili(dl2, dl2Luo, [dl2Luo.hand[0]])
    triggerDaili(dl2, dl2.generals[0])
    check('带砺奇数张不询问', !findPending(dl2, 'luoxian_daili'), queue(dl2))

    // 带砺：0 张带砺牌也是偶数，回合结束时同样询问（攻略：0张也算偶数）
    const dl0 = build(['luoxian', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 122)
    dl0.generals[3].hand = [card('dl0a', BasicCardName.ATTACK, CardSuit.SPADE, 3)]
    triggerDaili(dl0, dl0.generals[0])
    check('带砺0张带砺牌（偶数）也询问翻面', !!findPending(dl0, 'luoxian_daili'), queue(dl0))
    // 贵相：本回合第 X 个阶段（X=手牌上限）改为出牌阶段
    const gx = build(['wuxian_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 121)
    const gxWu = gx.generals[3]
    gxWu.hp = 2
    gx.activeGeneralIndex = 3
    gx.turnPhase = TurnPhase.TURN_START
    gx.pendingResponseQueue = []
    runTurnStart(gx)
    // 族吴苋的【穆荫】会在准备阶段最前面询问，先放弃以继续推进阶段
    const gxMuyin = findPending(gx, 'wuxian_zu_muyin_target')
    if (gxMuyin) {
        gx.pendingResponseQueue = [gxMuyin]
        handleRespond(gx, HUMAN_PLAYER_ID, {} as any)
    }
    check('贵相将第2个阶段（判定）改为出牌阶段',
        gxWu.guixiangPhases === 2 && (gx.turnPhase as TurnPhase) === TurnPhase.ACTION,
        { phases: gxWu.guixiangPhases, phase: gx.turnPhase, queue: queue(gx) })

    // 逐日：阶段结束时手牌数变化则拼点
    const zr = build(['jiangwei_mou', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 122)
    const zrJw = zr.generals[3]
    zrJw.hand = [card('zr1', BasicCardName.ATTACK, CardSuit.SPADE, 13)]
    zr.generals[0].hand = [card('zr-f1', BasicCardName.PEACH, CardSuit.CLUB, 3)]
    maybeZhuri(zr, zrJw)
    zrJw.hand.push(card('zr2', BasicCardName.ATTACK, CardSuit.HEART, 13))
    zr.turnPhase = TurnPhase.DRAW
    maybeZhuri(zr, zrJw)
    const zrAsk = findPending(zr, 'jiangwei_mou_zhuri')
    check('逐日手牌数变化后询问拼点', !!zrAsk, queue(zr))
    if (zrAsk) {
        zr.pendingResponseQueue = [zrAsk]
        handleRespond(zr, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
        const zrPick = findPending(zr, 'pindian_pick')
        check('逐日拼点由发起者自选手牌', !!zrPick && zrPick.targetGeneralIndex === 3, queue(zr))
        if (zrPick) {
            zr.pendingResponseQueue = [zrPick]
            handleRespond(zr, HUMAN_PLAYER_ID, { action: 'confirm', cardIds: ['zr1'] } as any)
            const zrOppPick = findPending(zr, 'pindian_pick')
            check('拼点由对方自选手牌', !!zrOppPick && zrOppPick.targetGeneralIndex === 0, queue(zr))
            if (zrOppPick) {
                zr.pendingResponseQueue = [zrOppPick]
                handleRespond(zr, AI_PLAYER_ID, { action: 'confirm', cardIds: ['zr-f1'] } as any)
            }
            check('逐日拼点赢后可选用拼点牌', !!findPending(zr, 'jiangwei_mou_zhuri_use'), queue(zr))
        }
    }

    // 逐日：同阶段内摸牌又用牌，手牌数回到原值也算「变化过」
    const zr2 = build(['jiangwei_mou', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 124)
    const zr2Jw = zr2.generals[3]
    zr2Jw.hand = [card('zr2a', BasicCardName.ATTACK, CardSuit.SPADE, 5)]
    zr2.generals[0].hand = [card('zr2-f1', BasicCardName.PEACH, CardSuit.CLUB, 3)]
    maybeZhuri(zr2, zr2Jw)
    zr2Jw.hand = [card('zr2b', BasicCardName.DODGE, CardSuit.HEART, 6)]
    zr2.turnPhase = TurnPhase.DRAW
    maybeZhuri(zr2, zr2Jw)
    check('逐日：手牌数回到原值但牌换过时仍询问',
        !!findPending(zr2, 'jiangwei_mou_zhuri'), queue(zr2))

    // 逐日：手牌数与原值、牌名都没变时不询问
    const zr3 = build(['jiangwei_mou', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 125)
    const zr3Jw = zr3.generals[3]
    zr3Jw.hand = [card('zr3a', BasicCardName.ATTACK, CardSuit.SPADE, 5)]
    maybeZhuri(zr3, zr3Jw)
    zr3.turnPhase = TurnPhase.DRAW
    maybeZhuri(zr3, zr3Jw)
    check('逐日：手牌没有任何变化时不询问',
        !findPending(zr3, 'jiangwei_mou_zhuri'), queue(zr3))

    // 燃己：按本回合用牌阶段数获得【困奋】/【诈降】，然后调整手牌或体力
    const rj = build(['jiangwei_mou', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 126)
    const rjJw = rj.generals[3]
    rjJw.hp = rjJw.maxHp - 1
    rjJw.hand = [card('rj1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    rj.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 3,
        context: {
            skillId: 'jiangwei_mou_ranji', skillName: '燃己',
            description: '本回合于1个阶段使用过牌，获得一个技能',
            options: [
                { action: 'kunfen', label: '获得【困奋】' },
                { action: 'zhaoxiang', label: '获得【诈降】' },
            ],
        },
    }]
    handleRespond(rj, HUMAN_PLAYER_ID, { action: 'zhaoxiang' } as any)
    check('燃己获得【诈降】并限定技已用',
        rjJw.acquiredSkills.includes('huanggai_zhaxiang')
        && rjJw.usedLimitedSkills.includes('jiangwei_mou_ranji'),
        { acquired: rjJw.acquiredSkills, limited: rjJw.usedLimitedSkills })
    const rjAdjust = findPending(rj, 'jiangwei_mou_ranji_adjust')
    check('燃己随后询问调整手牌或体力', !!rjAdjust, queue(rj))
    if (rjAdjust) {
        rj.pendingResponseQueue = [rjAdjust]
        handleRespond(rj, HUMAN_PLAYER_ID, { action: 'hp' } as any)
    }
    check('燃己调整体力至上限并禁止回复',
        rjJw.hp === rjJw.maxHp && rjJw.noRecoverUntilKill === true,
        { hp: rjJw.hp, maxHp: rjJw.maxHp, noRecover: rjJw.noRecoverUntilKill })

    // 困奋：结束阶段失去1点体力，摸两张牌
    const kf = build(['jiangwei_mou', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 127)
    const kfJw = kf.generals[3]
    kfJw.hp = kfJw.maxHp - 1
    const kfHpBefore = kfJw.hp
    const kfHandBefore = kfJw.hand.length
    for (let i = 0; i < 4; i++) {
        kf.deck.push(card(`kf-deck-${i}`, BasicCardName.DODGE, CardSuit.HEART, i + 2))
    }
    kf.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 3,
        context: {
            skillId: 'jiangwei_mou_kunfen', skillName: '困奋',
            description: '失去1点体力，摸两张牌',
            options: [
                { action: 'loseHp', label: '失去1点体力，摸两张牌' },
                { action: 'decline', label: '不发动' },
            ],
        },
    }]
    handleRespond(kf, HUMAN_PLAYER_ID, { action: 'loseHp' } as any)
    check('困奋失去1点体力并摸两张牌',
        kfJw.hp === kfHpBefore - 1 && kfJw.hand.length === kfHandBefore + 2,
        { hp: kfJw.hp, hand: kfJw.hand.length, queue: queue(kf) })

    // 晖云：一张牌当【火攻】，结算后令目标摸牌
    const hy = build(['huban', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 128)
    const hyHuban = hy.generals[3]
    hy.activeGeneralIndex = 3
    hy.turnPhase = TurnPhase.ACTION
    hyHuban.hand = [card('hy1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    hy.generals[0].hand = [card('hy-t', BasicCardName.DODGE, CardSuit.HEART, 2)]
    for (let i = 0; i < 4; i++) {
        hy.deck.push(card(`hy-d${i}`, BasicCardName.DODGE, CardSuit.CLUB, i + 2))
    }
    const hyOut = handleUseSkill(hy, HUMAN_PLAYER_ID, { skillId: 'huban_huiyun', cardIds: ['hy1'], targetIndices: [0] } as any)
    for (let i = 0; i < 4 && hy.negateWindow; i++) negateWindowTimeout(hy)
    const hyShow = hy.pendingResponseQueue.find(p => p.type === ResponseType.FIRE_ATTACK_SHOW)
    check('晖云将手牌当【火攻】使用', !!hyShow, { queue: queue(hy), err: hyOut })
    if (hyShow) {
        hy.pendingResponseQueue = [hyShow]
        handleRespond(hy, AI_PLAYER_ID, { cardId: 'hy-t' } as any)
        const hyAsk = findPending(hy, 'huban_huiyun')
        check('晖云火攻结算后询问选项', !!hyAsk, queue(hy))
        if (hyAsk) {
            const hyFoeBefore = hy.generals[0].hand.length
            hy.pendingResponseQueue = [hyAsk]
            handleRespond(hy, HUMAN_PLAYER_ID, { action: 'draw' } as any)
            check('晖云选项令目标摸一张牌', hy.generals[0].hand.length === hyFoeBefore + 1,
                { hand: hy.generals[0].hand.length })
        }
    }

    // 晖云（胡班）的 AI 接线：目标残血且手上有牌时才报价。修复前探针 2 局【晖云】×0 ——
    // 引擎结算与「亮牌」后的选项策略都在，唯独没有报价，AI 永远看不见这个技能。
    const hyAi = build(['caocao', 'huatuo', 'sunquan'], ['huban', 'guojia', 'zhenji'], 132)
    hyAi.generals[0].hand = [
        card('hy-a1', BasicCardName.ATTACK, CardSuit.SPADE, 6),
        card('hy-a2', BasicCardName.DODGE, CardSuit.HEART, 3),
    ]
    hyAi.generals[3].hp = 2
    hyAi.generals[3].hand = [card('hy-b1', BasicCardName.DODGE, CardSuit.CLUB, 4)]
    hyAi.turnPhase = TurnPhase.ACTION
    hyAi.activeGeneralIndex = 0
    hyAi.turnSerial = 3
    const hyAiKeys = listPlayOptions(hyAi, AI_PLAYER_ID).map(o => o.key)
    check('晖云（AI）目标残血时进入出牌候选', hyAiKeys.some(k => k.includes('huban_huiyun')), hyAiKeys)
    // 智迟（陈宫）：回合外【火攻】对其无效，晖云报价必须同步过滤，否则被引擎拒
    hyAi.generals[3].zhichiImmuneTurn = hyAi.activeGeneralIndex
    const hyAiZhichi = listPlayOptions(hyAi, AI_PLAYER_ID).map(o => o.key)
    check('晖云（AI）不把智迟免疫目标报成候选',
        !hyAiZhichi.some(k => k.includes('huban_huiyun')), hyAiZhichi)

    // 评荐：随机抽取三个技能并获得其中一个
    const pj = build(['xushao', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 129)
    const pjXu = pj.generals[3]
    maybePingjian(pj, pjXu)
    const pjAsk = findPending(pj, 'xushao_pingjian')
    const pjOptions = ((pendingCtx(pjAsk).options ?? []) as { action: string; desc?: string }[])
        .filter((o) => o.action !== 'decline')
    check('评荐随机抽取三个技能', !!pjAsk && pjOptions.length === 3, pjOptions.map(o => o.action))
    // 悬停可读：候选是别的武将的技能，光给名字玩家选不明白（作者要求悬停展示技能详情）
    check('评荐的“获得”选项带技能原文',
        pjOptions.length === 3 && pjOptions.every((o) => {
            const def = getSkillDefById(o.action)
            return !!def && !!o.desc && o.desc === def.description
        }),
        pjOptions.map(o => ({ action: o.action, desc: (o.desc ?? '').slice(0, 12) })))
    if (pjAsk) {
        pj.pendingResponseQueue = [pjAsk]
        handleRespond(pj, HUMAN_PLAYER_ID, { action: pjOptions[0].action } as any)
    }
    check('评荐获得所选技能',
        pjOptions.length > 0 && pjXu.acquiredSkills.includes(pjOptions[0].action)
        && (pjXu.pingjianGained ?? []).includes(pjOptions[0].action),
        { acquired: pjXu.acquiredSkills, gained: pjXu.pingjianGained })

    // 每轮机制：同一角色第二次行动时轮次+1
    const rd = build(['huatuo', 'sunquan', 'caocao'], ['guojia', 'zhenji', 'zhangfei'], 123)
    const rdStartRound = rd.roundSerial ?? 0
    rd.activeGeneralIndex = 3
    runTurnStart(rd)
    check('首轮不推进轮次', (rd.roundSerial ?? 0) === rdStartRound,
        { serial: rd.roundSerial, seen: rd.roundSeen })
    rd.activeGeneralIndex = 3
    runTurnStart(rd)
    check('同一角色再次行动时轮次+1', (rd.roundSerial ?? 0) === rdStartRound + 1,
        { serial: rd.roundSerial, seen: rd.roundSeen })

    // 泥首：交换选项为每阶段限一次
    const ns2 = build(['quhuang', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 124)
    const ns2Qu = ns2.generals[3]
    ns2Qu.nishouSwapPhase = currentPhaseKey(ns2)
    ns2Qu.equip.weapon = card('ns2-old', EquipmentCardName.CROSSBOW, CardSuit.SPADE, 1,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON })
    ns2Qu.hand = [card('ns2-new', EquipmentCardName.KYLIN_BOW, CardSuit.HEART, 5,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON })]
    handleUseCard(ns2, HUMAN_PLAYER_ID, { cardId: 'ns2-new', targetIndices: [] } as any)
    const ns2Ask = findPending(ns2, 'quhuang_nishou')
    const ns2Options = (pendingCtx(ns2Ask).options ?? []) as { action: string }[]
    check('泥首本阶段已交换过则不再提供交换选项',
        !!ns2Ask && !ns2Options.some(o => o.action === 'swap'),
        ns2Options.map(o => o.action))

    // 苟得：变更势力按魏/蜀/吴/群轮换
    const gd2 = build(['mengda', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 125)
    const gd2Meng = gd2.generals[3]
    gd2.generals[0].kingdomOverride = undefined
    gd2Meng.kingdomOverride = undefined
    gd2.turnSerial = 3
    gd2.turnPhase = TurnPhase.TURN_END
    gd2Meng.goudeTurn = 3
    gd2Meng.goudeMask = 1
    const gd2KingdomBefore = kingdomOf(gd2Meng)
    triggerGoude(gd2, gd2Meng)
    const gd2Ask = findPending(gd2, 'mengda_goude')
    check('苟得询问包含变更势力项',
        !!gd2Ask && (pendingCtx(gd2Ask).options ?? []).some((o: any) => o.action === '8'),
        (pendingCtx(gd2Ask).options ?? []).map((o: any) => o.action))
    if (gd2Ask) {
        gd2.pendingResponseQueue = [gd2Ask]
        handleRespond(gd2, HUMAN_PLAYER_ID, { action: '8' } as any)
    }
    check('变更势力后势力随之改变', kingdomOf(gd2Meng) !== gd2KingdomBefore,
        { before: gd2KingdomBefore, after: kingdomOf(gd2Meng) })
}

console.log('[刘备仁德：若干张手牌≥1]')
    {
        const s = build(['liubei', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 430)
        s.activeGeneralIndex = 3
        s.turnPhase = TurnPhase.ACTION
        const liu = s.generals[3]
        const ally = s.generals[4]
        ally.hand = []
        liu.hand = [card('rd0', BasicCardName.DODGE, CardSuit.HEART, 2)]
        const r0 = handleUseSkill(s, HUMAN_PLAYER_ID, {
            skillId: 'liubei_rende',
            targetIndices: [4],
            cardIds: [],
        } as any)
        check('仁德：若干张手牌≥1，给 0 张被拒绝',
            !!r0 && 'error' in r0 && liu.hand.length === 1 && ally.hand.length === 0,
            { res: JSON.stringify(r0 ?? null), hand: liu.hand.length, ally: ally.hand.length })
        const r1 = handleUseSkill(s, HUMAN_PLAYER_ID, {
            skillId: 'liubei_rende',
            targetIndices: [4],
            cardIds: ['rd0'],
        } as any)
        check('仁德：给 1 张仍可正常发动',
            !(r1 && 'error' in r1) && liu.hand.length === 0 && ally.hand.length === 1,
            { res: JSON.stringify(r1 ?? null), hand: liu.hand.length, ally: ally.hand.length })
    }

    console.log('[界刘备仁德 / 司马懿-竞]')
{
    const s = build(['liubei_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 431)
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    const liu = s.generals[3]
    liu.hp = 2
    liu.hand = [
        card('rd1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('rd2', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('rd3', BasicCardName.PEACH, CardSuit.DIAMOND, 3),
    ]
    const allyA = s.generals[4]
    const allyB = s.generals[5]
    handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'liubei_jie_rende',
        targetIndices: [s.generals.indexOf(allyA)],
        cardIds: ['rd1'],
    } as any)
    check('界刘备首张仁德不触发基本牌', !findPending(s, 'liubei_jie_rende_use'), queue(s))
    handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'liubei_jie_rende',
        targetIndices: [s.generals.indexOf(allyB)],
        cardIds: ['rd2'],
    } as any)
    const rdAsk = findPending(s, 'liubei_jie_rende_use')
    check('界刘备第二张仁德触发基本牌选择', !!rdAsk, queue(s))
    if (rdAsk) {
        s.pendingResponseQueue = [rdAsk]
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'peach' } as any)
    }
    check('界刘备仁德选择桃回复1点体力', liu.hp === 3, { hp: liu.hp })
    const rdZero = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'liubei_jie_rende',
        targetIndices: [s.generals.indexOf(allyA)],
        cardIds: [],
    } as any)
    check('界刘备仁德：若干张手牌≥1，给 0 张被拒绝', !!rdZero && 'error' in rdZero, rdZero)
    // 界刘备仁德：本回合已用过【酒】（basicUsedThisTurn 含 WINE；wineDrunk 已被【杀】消耗为 false）时，选项不再下发 wine
    const s3 = build(['liubei_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 433)
    s3.activeGeneralIndex = 3
    s3.turnPhase = TurnPhase.ACTION
    const liu3 = s3.generals[3]
    liu3.hp = liu3.maxHp
    liu3.wineDrunk = false
    liu3.basicUsedThisTurn = [BasicCardName.WINE] as any
    liu3.wineUsedPhaseKey = `${s3.turnSerial ?? 0}:${s3.turnPhase}:${s3.actionPhaseSerial ?? 0}`
    liu3.hand = [
        card('r3-1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('r3-2', BasicCardName.DODGE, CardSuit.HEART, 3),
    ]
    handleUseSkill(s3, HUMAN_PLAYER_ID, { skillId: 'liubei_jie_rende', targetIndices: [4], cardIds: ['r3-1'] } as any)
    handleUseSkill(s3, HUMAN_PLAYER_ID, { skillId: 'liubei_jie_rende', targetIndices: [5], cardIds: ['r3-2'] } as any)
    const r3Ask = findPending(s3, 'liubei_jie_rende_use') as any
    const r3Acts = (r3Ask?.context?.options ?? []).map((o: any) => o.action)
    check('界刘备仁德：本阶段已饮过酒时选项不含 wine', r3Acts.length > 0 && !r3Acts.includes('wine'), { acts: r3Acts })
    s3.pendingResponseQueue = []

    const s2 = build(['simayi_jing', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 432)
    const sim = s2.generals[3]
    const attacker = s2.generals[0]
    attacker.hand = [card('cq1', BasicCardName.ATTACK, CardSuit.CLUB, 8)]
    dealDamage(s2, attacker, sim, 1)
    const cqAsk = findPending(s2, 'simayi_fankui')
    check('藏器在受伤后提供反馈/获得牌询问', !!cqAsk, queue(s2))
    if (cqAsk) {
        s2.pendingResponseQueue = [cqAsk]
        handleRespond(s2, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    }
    check('藏器修改一次矫诏', sim.jiaozhaoUpgrade === 1, { upgrade: sim.jiaozhaoUpgrade })
    check('藏器随后进入获得伤害来源牌的询问',
        s2.pendingResponseQueue.some(p => p.type === ResponseType.SKILL_FANKUI_PICK), queue(s2))
}

console.log('[界刘备：激将（主公技）]')
{
    const def = getSkillDefById('liubei_jie_jijiang')
    check('激将登记为主帅技', def?.commanderOnly === true, def)
    check('激将已改为回合结束被动主公技', def?.type === 'passive' && def?.trigger === 'on_turn_end', def)
}

console.log('[关羽：武圣 / 忠义]')
{
    // 武圣：方块【杀】无距离限制，其他花色的【杀】仍受距离限制
    const s = build(['guanyu', 'sunquan', 'caocao'], ['zhangfei', 'guojia', 'zhenji'], 435)
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    const gy = s.generals[3]
    s.generals[0].hand = []
    gy.hand = [
        card('ws-spade', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('ws-diamond', BasicCardName.ATTACK, CardSuit.DIAMOND, 9),
    ]
    // 3 号位到 0 号位距离 3：黑色【杀】够不到
    const farSpade = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'ws-spade', targetIndices: [0] } as any)
    check('武圣：非方块【杀】仍受攻击距离限制', !!farSpade && 'error' in farSpade, farSpade)
    const farDiamond = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'ws-diamond', targetIndices: [0] } as any)
    check('武圣：方块【杀】无距离限制', !(farDiamond && 'error' in farDiamond), farDiamond)
}

{
    // 忠义：任意名己方角色各放置一张牌并摸等量张；有“忠义”牌的【杀】无视防具且伤害+1，结算完进弃牌堆
    const s = build(['guanyu', 'sunquan', 'caocao'], ['zhangfei', 'guojia', 'zhenji'], 436)
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    const gy = s.generals[3]
    const ally = s.generals[4]
    const foe = s.generals[0]
    gy.hand = [
        card('zy1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('zy2', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('zy3', BasicCardName.PEACH, CardSuit.CLUB, 3),
    ]
    s.deck = Array.from({ length: 6 }, (_, i) => card('zyd' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    const zyRes = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'guanyu_zhongyi', targetIndices: [3, 4], cardIds: ['zy1', 'zy2'],
    } as any)
    check('忠义：可发动', !(zyRes && 'error' in zyRes), zyRes)
    check('忠义：两名己方角色各有一张“忠义”牌',
        (gy.zhongyiCards?.length ?? 0) === 1 && (ally.zhongyiCards?.length ?? 0) === 1,
        `${gy.zhongyiCards?.length}/${ally.zhongyiCards?.length}`)
    check('忠义：交几张摸几张', gy.hand.length === 3, `hand=${gy.hand.length}`)
    check('忠义：限定技已用', gy.usedLimitedSkills.includes('guanyu_zhongyi'))
    const dupRes = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'guanyu_zhongyi', targetIndices: [3], cardIds: [gy.hand[0].id],
    } as any)
    check('忠义：限定技只能用一次', !!dupRes && 'error' in dupRes, dupRes)

    // 无防具目标 + 忠义：1 点基础伤害 + 1 点忠义加成
    foe.hand = []
    foe.hp = 4
    gy.hand.push(card('zy-slash', BasicCardName.ATTACK, CardSuit.DIAMOND, 8))
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'zy-slash', targetIndices: [0] } as any)
    const zyDodge = s.pendingResponseQueue.find((p: any) => p.type === ResponseType.DODGE)
    if (zyDodge) handleRespond(s, AI_PLAYER_ID, {} as any)
    check('忠义：使用【杀】伤害+1', foe.hp === 2, `hp=${foe.hp}`)
    check('忠义：此【杀】结算完毕后“忠义”牌进弃牌堆',
        (gy.zhongyiCards?.length ?? 0) === 0 && s.discard.some((c: any) => c.id === 'zy1'),
        `pile=${(gy.zhongyiCards ?? []).map((c: any) => c.id).join(',')}`)

    // 藤甲目标：普通【杀】本应无效，忠义令其无视防具
    const s2 = build(['guanyu', 'sunquan', 'caocao'], ['zhangfei', 'guojia', 'zhenji'], 437)
    s2.activeGeneralIndex = 3
    s2.turnPhase = TurnPhase.ACTION
    const gy2 = s2.generals[3]
    const foe2 = s2.generals[0]
    gy2.hand = [card('zy21', BasicCardName.DODGE, CardSuit.HEART, 5)]
    s2.deck = Array.from({ length: 4 }, (_, i) => card('zy2d' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    handleUseSkill(s2, HUMAN_PLAYER_ID, {
        skillId: 'guanyu_zhongyi', targetIndices: [3], cardIds: ['zy21'],
    } as any)
    foe2.equip.armor = card('zy-vine', EquipmentCardName.VINE, CardSuit.SPADE, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
    foe2.hand = []
    foe2.hp = 4
    gy2.hand.push(card('zy2-slash', BasicCardName.ATTACK, CardSuit.DIAMOND, 9))
    handleUseCard(s2, HUMAN_PLAYER_ID, { cardId: 'zy2-slash', targetIndices: [0] } as any)
    const zy2Dodge = s2.pendingResponseQueue.find((p: any) => p.type === ResponseType.DODGE)
    if (zy2Dodge) handleRespond(s2, AI_PLAYER_ID, {} as any)
    check('忠义：无视藤甲（普通【杀】也造成伤害）', foe2.hp < 4,
        `hp=${foe2.hp} pile=${(gy2.zhongyiCards ?? []).length} log=${s2.log.slice(-4).map(l => l.text).join(' | ')}`)
}

console.log('[祖茂 / 蒋琬-竞]')
{
    const s = build(['zumao', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 433)
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    const zumao = s.generals[3]
    zumao.hp = 4
    zumao.hand = [
        card('yb1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('yb2', TrickCardName.DRAW_TWO, CardSuit.HEART, 8, CardCategory.TRICK, { trickType: 'instant' }),
        card('yb3', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.CLUB, 2, CardCategory.EQUIPMENT,
            { equipSlot: EquipSlot.ARMOR }),
    ]
    enterDiscardPhaseOrSkip(s, zumao)
    check('引兵在出牌阶段结束时询问', !!findPending(s, 'zumao_yinbing'), queue(s))
    const ybAsk = findPending(s, 'zumao_yinbing')
    if (ybAsk) {
        s.pendingResponseQueue = [ybAsk]
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        const ybPick = findPending(s, 'zumao_yinbing')
        check('引兵进入非基本牌选择', !!ybPick && ybPick.type === ResponseType.SKILL_PICK_CARD, queue(s))
        check('引兵：若干张≥1（选牌下限为 1 张）', pendingCtx(ybPick).minCount === 1,
            JSON.stringify(pendingCtx(ybPick).minCount ?? null))
        const ybIds = pendingCtx(ybPick).candidateCardIds ?? []
        check('引兵候选只含非基本牌', ybIds.length === 2
            && !ybIds.includes('yb1') && ybIds.includes('yb2') && ybIds.includes('yb3'), ybIds)
        if (ybPick) {
            s.pendingResponseQueue = [ybPick]
            handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['yb2', 'yb3'] } as any)
        }
        check('引兵将牌置于武将牌上', (zumao.generalPile?.length ?? 0) === 2,
            zumao.generalPile?.map((c: any) => c.id))
    }

    s.deck = Array.from({ length: 5 }, (_, i) =>
        card('ybd' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    const ybHand = zumao.hand.length
    dealDamage(s, s.generals[0], zumao, 1, 'yb-slash', { fromSlash: true })
    check('引兵受伤后移去一张并摸一张',
        (zumao.generalPile?.length ?? 0) === 1 && zumao.hand.length === ybHand + 1,
        `${zumao.generalPile?.length}/${ybHand}->${zumao.hand.length}`)

    zumao.generalPile = [card('jd1', TrickCardName.DRAW_TWO, CardSuit.HEART, 8,
        CardCategory.TRICK, { trickType: 'instant' })]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.TURN_START
    runTurnStart(s)
    const jdAsk = findPending(s, 'zumao_juedi')
    check('绝地在准备阶段提供两个选项', !!jdAsk
        && (pendingCtx(jdAsk).options as any[]).filter((o: any) => o.action !== 'decline').length === 2, queue(s))
    if (jdAsk) {
        s.pendingResponseQueue = [jdAsk]
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'draw' } as any)
    }
    check('绝地移去所有引兵并摸至体力上限',
        (zumao.generalPile?.length ?? 0) === 0 && zumao.hand.length >= zumao.maxHp,
        `${zumao.generalPile?.length}/${zumao.hand.length}/${zumao.maxHp}`)

    // 绝地改版：目标从「体力值不大于你的其他角色」放宽到「一名角色」（含自己、不限体力）
    zumao.generalPile = [card('jd2', TrickCardName.DRAW_TWO, CardSuit.HEART, 6,
        CardCategory.TRICK, { trickType: 'instant' })]
    s.generals[0].hp = 1
    s.generals[3].hp = 3
    s.turnPhase = TurnPhase.TURN_START
    runTurnStart(s)
    const jdAsk2 = findPending(s, 'zumao_juedi')
    const jdCands = ((jdAsk2 ? pendingCtx(jdAsk2).zumao_juedi_candidates : []) as number[]) ?? []
    const aliveIdx = s.generals.map((g: any, i: number) => (g.alive ? i : -1)).filter((i: number) => i >= 0)
    check('绝地目标不限体力且可含自己',
        !!jdAsk2 && jdCands.length === aliveIdx.length && aliveIdx.every((i: number) => jdCands.includes(i)),
        jdCands)
    if (jdAsk2) {
        s.pendingResponseQueue = [jdAsk2]
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'give' } as any)
        const jdPick = findPending(s, 'zumao_juedi_give')
        check('绝地选“令一名角色获得”后进入选人', !!jdPick, queue(s))
        if (jdPick) {
            s.pendingResponseQueue = [jdPick]
            handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 3 } as any)
        }
        check('绝地可以指定自己获得引兵并回复体力、摸等量牌',
            (zumao.generalPile?.length ?? 0) === 0 && zumao.hp === 4, `${zumao.generalPile?.length}/${zumao.hp}`)
    }

    // 放弃也要继续准备阶段：选项型询问不经过 handleConfirmDecline 的兜底续接
    zumao.generalPile = [card('jd3', TrickCardName.DRAW_TWO, CardSuit.HEART, 7,
        CardCategory.TRICK, { trickType: 'instant' })]
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.TURN_START
    runTurnStart(s)
    const jdAsk3 = findPending(s, 'zumao_juedi')
    if (jdAsk3) {
        s.pendingResponseQueue = [jdAsk3]
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    }
    check('绝地放弃后仍继续准备阶段',
        s.turnPhase !== TurnPhase.TURN_START && (zumao.generalPile?.length ?? 0) === 1,
        `phase=${s.turnPhase} pile=${zumao.generalPile?.length} queue=${queue(s)}`)

    // 主动发动引兵后，出牌阶段结束不应因剩余非基本牌再次询问
    const yb2 = build(['zumao', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 435)
    yb2.activeGeneralIndex = 3
    yb2.turnPhase = TurnPhase.ACTION
    yb2.pendingResponseQueue = []
    const zumao2 = yb2.generals[3]
    zumao2.hand = [
        card('yb2a', TrickCardName.DRAW_TWO, CardSuit.HEART, 8, CardCategory.TRICK, { trickType: 'instant' }),
        card('yb2b', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: 'instant' }),
        card('yb2c', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ]
    handleUseSkill(yb2, HUMAN_PLAYER_ID, { skillId: 'zumao_yinbing', cardIds: ['yb2a'] } as any)
    check('主动引兵后阶段结束不再二次询问',
        !findPending(yb2, 'zumao_yinbing') && (zumao2.generalPile?.length ?? 0) === 1,
        queue(yb2))

    const sx = build(['jiangwan_jing', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 434)
    sx.activeGeneralIndex = 3
    sx.turnPhase = TurnPhase.ACTION
    const jiangwan = sx.generals[3]
    jiangwan.hp = 2
    jiangwan.hand = [
        card('sx1', BasicCardName.ATTACK, CardSuit.SPADE, 4),
        card('sx2', BasicCardName.DODGE, CardSuit.HEART, 5),
    ]
    handleEndTurn(sx, HUMAN_PLAYER_ID)
    const sxAsk = findPending(sx, 'jiangwan_jing_shengxi')
    check('生息在受伤角色回合结束时询问', !!sxAsk, queue(sx))
    if (sxAsk) {
        sx.pendingResponseQueue = [sxAsk]
        handleRespond(sx, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        const sxPick = findPending(sx, 'jiangwan_jing_shengxi')
        check('生息进入弃牌选择', !!sxPick && sxPick.type === ResponseType.SKILL_PICK_CARD, queue(sx))
        if (sxPick) {
            sx.pendingResponseQueue = [sxPick]
            handleRespond(sx, HUMAN_PLAYER_ID, { cardIds: ['sx1', 'sx2'] } as any)
        }
    }
    check('生息弃两张后回复1点体力', jiangwan.hp === 3, jiangwan.hp)

    const sc = build(['sunquan', 'huatuo', 'jiangwan_jing'], ['caocao', 'guojia', 'zhenji'], 435)
    const scVictim = sc.generals[0]
    scVictim.hand = [card('sc1', BasicCardName.ATTACK, CardSuit.SPADE, 6)]
    sc.activeGeneralIndex = 3
    sc.turnPhase = TurnPhase.DISCARD
    sc.deck = [card('scd1', BasicCardName.PEACH, CardSuit.CLUB, 1)]
    syncCardState(sc, 3)
    scVictim.hand = []
    syncCardState(sc, 3)
    const scAsk = findPending(sc, 'jiangwan_jing_shoucheng')
    check('守成在出牌阶段外失去最后手牌时询问', !!scAsk, queue(sc))
    if (scAsk) {
        sc.pendingResponseQueue = [scAsk]
        handleRespond(sc, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    }
    check('守成令失去最后手牌的角色摸一张', scVictim.hand.length === 1,
        scVictim.hand.map((c: any) => c.id))
}

console.log('[武将调整：孙权/周仓/张角/孙乾]')
{
    check('徐晃持基础断粮，界徐晃持界版断粮',
        !!getGeneralById('xuhuang')?.skills.some(s => s.id === 'xuhuang_duanliang')
        && !!getGeneralById('xuhuang_jie')?.skills.some(s => s.id === 'xuhuang_jie_duanliang'),
        getGeneralById('xuhuang')?.skills.map(s => s.id))
    check('徐晃与界徐晃没有奇才',
        !getGeneralById('xuhuang')?.skills.some(s => s.id.includes('qicai'))
        && !getGeneralById('xuhuang_jie')?.skills.some(s => s.id.includes('qicai')),
        getGeneralById('xuhuang')?.skills.map(s => s.id))
    check('已删除界司马懿', !getGeneralById('simayi_jie'))
    check('已删除界孙权（由孙权-竞取代）', !getGeneralById('sunquan_jie'))
    check('已删除谋大乔', !getGeneralById('daqiao_mou'))
    check('新增界张角', !!getGeneralById('zhangjiao_jie'))
    check('乱斗版使用孙权-竞/界张角/界徐晃',
        BRAWL_POOL_IDS.includes('sunquan_jing') && !BRAWL_POOL_IDS.includes('sunquan_jie')
        && BRAWL_POOL_IDS.includes('zhangjiao_jie')
        && BRAWL_POOL_IDS.includes('xuhuang_jie') && !BRAWL_POOL_IDS.includes('xuhuang'))
    check('平衡版/平衡扩展版/乱斗版使用界大乔',
        BALANCE_POOL_IDS.includes('daqiao_jie') && !BALANCE_POOL_IDS.includes('daqiao')
        && BALANCE_EXT_POOL_IDS.includes('daqiao_jie') && !BALANCE_EXT_POOL_IDS.includes('daqiao')
        && CLASSIC_POOL_IDS.includes('daqiao')
        && BRAWL_POOL_IDS.includes('daqiao_jie') && !BRAWL_POOL_IDS.includes('daqiao_mou'))
    check('乱斗版使用界甘宁并新增陆抗',
        BRAWL_POOL_IDS.includes('ganning_jie') && !BRAWL_POOL_IDS.includes('ganning_jing')
        && BRAWL_POOL_IDS.includes('lukang')
        && !!getGeneralById('lukang') && !getGeneralById('ganning_jing'))
    check('经典/平衡池使用徐晃',
        CLASSIC_POOL_IDS.includes('xuhuang') && BALANCE_POOL_IDS.includes('xuhuang')
        && BALANCE_EXT_POOL_IDS.includes('xuhuang'))
}

{
    // 流离（大乔）：成为【杀】目标时可询问；点「不发动」不记次、牌不动
    const s = build(['caocao', 'daqiao', 'machao'], ['zhenji', 'sunquan', 'huatuo'], 772)
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.generals[3].hand = [card('ll-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.generals[4].hand = [card('ll-dodge', BasicCardName.DODGE, CardSuit.HEART, 2)]
    const useLl = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'll-slash', targetIndices: [4] } as any)
    const llPending = s.pendingResponseQueue.find((p: any) => {
        const c = pendingCtx(p)
        return c.skillId === 'daqiao_liuli' || c.skillId === 'daqiao_jie_liuli'
    })
    check('流离：成为【杀】目标时可询问（可弃一张牌转移）', !useLl && !!llPending, { useLl, queue: queue(s) })
    if (llPending) {
        handleRespond(s, s.generals[4].playerId, { action: 'decline' } as any)
        check('流离：点「不发动」不记次、牌不动',
            s.generals[4].hand.length === 1 && s.generals[4].hand[0].id === 'll-dodge',
            s.generals[4].hand.map((c: any) => c.id))
    }
}

{
    const b = build(['sunquan', 'huatuo', 'guojia'], ['caocao', 'zhenji', 'machao'], 502)
    const sqb = b.generals[3]
    sqb.hand = [
        card('zh3', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('zh4', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    b.deck = Array.from({ length: 6 }, (_, i) => card('zhb' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    handleUseSkill(b, HUMAN_PLAYER_ID, { skillId: 'sunquan_zhiheng', cardIds: ['zh3', 'zh4'] } as any)
    check('基础孙权制衡不多摸', sqb.hand.length === 2, sqb.hand.length)
}

{
    // 忠勇：交黑牌不再摸牌，交红牌可令受牌者出杀
    const s = build(['zhoucang', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 503)
    const zc = s.generals[3]
    const receiver = s.generals[0]
    zc.hand = []
    receiver.hand = []
    s.discard = [card('zyb', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ZHONGYONG_GIVE,
        targetGeneralIndex: 3,
        context: {
            skillId: 'zhoucang_zhongyong', skillName: '忠勇',
            attackCardId: 'zyb', dodgeCardIds: [], zhongyongTargetIndex: 0,
        },
    }]
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'give_slash', targetIndex: 0 } as any)
    check('周仓忠勇交黑牌不再摸牌', receiver.hand.length === 1,
        receiver.hand.map((c: any) => c.id))

    const s2 = build(['zhoucang', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 504)
    const zc2 = s2.generals[3]
    const receiver2 = s2.generals[0]
    zc2.hand = []
    receiver2.hand = []
    s2.discard = [card('zyr', BasicCardName.ATTACK, CardSuit.HEART, 7)]
    s2.pendingResponseQueue = [{
        type: ResponseType.SKILL_ZHONGYONG_GIVE,
        targetGeneralIndex: 3,
        context: {
            skillId: 'zhoucang_zhongyong', skillName: '忠勇',
            attackCardId: 'zyr', dodgeCardIds: [], zhongyongTargetIndex: 0,
        },
    }]
    handleRespond(s2, HUMAN_PLAYER_ID, { action: 'give_slash', targetIndex: 0 } as any)
    check('周仓忠勇交红牌后受牌者可出杀',
        s2.pendingResponseQueue.some(p => p.type === ResponseType.SKILL_ZHONGYONG_SLASH),
        queue(s2))
}

{
    // 界周仓忠勇：结算完成后交此牌与抵消牌；同色方可令受牌者无距离且伤害+1出杀
    const s = build(['zhoucang_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 5081)
    const zc = s.generals[3]
    const receiver = s.generals[0]
    zc.hand = []
    receiver.hand = []
    s.deck = [card('zyjd', BasicCardName.PEACH, CardSuit.CLUB, 4)]
    s.discard = [
        card('zyj1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('zyj2', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ZHONGYONG_GIVE,
        targetGeneralIndex: 3,
        context: {
            skillId: 'zhoucang_jie_zhongyong', skillName: '忠勇', zhoucang_zhongyong_allCards: true,
            attackCardId: 'zyj1', dodgeCardIds: ['zyj2'],
            candidateIndices: [0, 3, 4, 5],
        },
    }]
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', targetIndex: 0 } as any)
    check('界周仓忠勇一次交出此牌与抵消牌', receiver.hand.some(c => c.id === 'zyj1')
        && receiver.hand.some(c => c.id === 'zyj2'), receiver.hand.map((c: any) => c.id))
    check('界周仓忠勇交给的牌颜色不同：不摸牌也不能出杀',
        !s.pendingResponseQueue.some(p => p.type === ResponseType.SKILL_ZHONGYONG_SLASH)
        && !receiver.hand.some(c => c.id === 'zyjd'), queue(s))

    // 同色（红+红）：受牌者获得额外【杀】；目标不限距离
    const s3 = build(['zhoucang_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 5082)
    const zc3 = s3.generals[3]
    const recv3 = s3.generals[0]
    zc3.hand = []
    recv3.hand = []
    s3.discard = [
        card('zyj3', BasicCardName.ATTACK, CardSuit.HEART, 7),
        card('zyj4', BasicCardName.DODGE, CardSuit.DIAMOND, 2),
    ]
    s3.pendingResponseQueue = [{
        type: ResponseType.SKILL_ZHONGYONG_GIVE,
        targetGeneralIndex: 3,
        context: {
            skillId: 'zhoucang_jie_zhongyong', skillName: '忠勇', zhoucang_zhongyong_allCards: true,
            attackCardId: 'zyj3', dodgeCardIds: ['zyj4'],
            candidateIndices: [0, 3, 4, 5],
        },
    }]
    handleRespond(s3, HUMAN_PLAYER_ID, { action: 'confirm', targetIndex: 0 } as any)
    const zySlashAsk = s3.pendingResponseQueue.find(p => p.type === ResponseType.SKILL_ZHONGYONG_SLASH)
    const zySlashCtx = zySlashAsk ? pendingCtx(zySlashAsk) : undefined
    check('界周仓忠勇同色可出杀，且无距离限制、伤害+1、仅限本回合未因此获得牌者',
        !!zySlashAsk
        && zySlashCtx?.zhoucang_zhongyong_noRange === true
        && zySlashCtx?.zhoucang_zhongyong_damagePlus === true
        && (zySlashCtx?.candidateIndices as number[] | undefined)?.length === 5
        && recv3.zhongyongJieGainTurn === s3.turnSerial,
        `${queue(s3)} ${JSON.stringify(zySlashCtx)}`)

    // 完整链路：界周仓用红【杀】→ 目标红【闪】→ 结算完成询问 → 交给无距离队友 → 队友无距离伤害+1【杀】
    const s4 = build(['zhoucang_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 5083)
    for (const g of s4.generals) g.hand = []
    const zc4 = s4.generals[3]
    const dodgeTarget = s4.generals[2]
    const ally = s4.generals[4]
    zc4.hand = [card('zyj5', BasicCardName.ATTACK, CardSuit.HEART, 7)]
    dodgeTarget.hand = [card('zyj6', BasicCardName.DODGE, CardSuit.HEART, 2)]
    ally.hand = [card('zyj7', BasicCardName.ATTACK, CardSuit.SPADE, 8)]
    s4.activeGeneralIndex = 3
    s4.activePlayerFaction = Faction.WARM
    s4.turnPhase = TurnPhase.ACTION
    handleUseCard(s4, HUMAN_PLAYER_ID, { cardId: 'zyj5', targetIndices: [2] } as any)
    handleRespond(s4, AI_PLAYER_ID, { action: 'dodge', cardId: 'zyj6' } as any)
    const giveAsk4 = s4.pendingResponseQueue.find(p => p.type === ResponseType.SKILL_ZHONGYONG_GIVE)
    const giveCtx4 = giveAsk4 ? pendingCtx(giveAsk4) : undefined
    check('界周仓忠勇：杀结算完成后才询问，并带上此【杀】与抵消的【闪】',
        !!giveAsk4 && giveCtx4?.attackCardId === 'zyj5'
        && (giveCtx4?.dodgeCardIds as string[] | undefined)?.includes('zyj6') === true
        && (giveCtx4?.candidateIndices as number[] | undefined)?.includes(3) === true,
        `${queue(s4)} ${JSON.stringify(giveCtx4)}`)
    handleRespond(s4, HUMAN_PLAYER_ID, { action: 'confirm', targetIndex: 4 } as any)
    check('界周仓忠勇：可交给本回合未因此获得牌的任意角色（含自己）且同色触发无距离杀',
        ally.hand.some(c => c.id === 'zyj5') && ally.hand.some(c => c.id === 'zyj6')
        && ally.zhongyongJieGainTurn === s4.turnSerial
        && s4.pendingResponseQueue.some(p => p.type === ResponseType.SKILL_ZHONGYONG_SLASH),
        `${queue(s4)} ${ally.hand.map((c: any) => c.id)}`)
    // 选不在攻击范围内的角色 1（6 人桌距离 3），应允许
    const bonusTarget = s4.generals[1]
    bonusTarget.hp = 3
    const slashUse = handleRespond(s4, ally.playerId, {
        action: 'slash', cardId: 'zyj7', targetIndex: 1,
    } as any)
    check('界周仓忠勇：受牌者可对攻击范围外目标使用【杀】',
        !(slashUse as any)?.error && s4.pendingResponseQueue.some(p => p.type === ResponseType.DODGE),
        `${JSON.stringify(slashUse)} ${queue(s4)}`)
    handleRespond(s4, bonusTarget.playerId, { action: 'decline' } as any)
    check('界周仓忠勇：受牌者以此法使用的【杀】伤害+1',
        bonusTarget.hp === 1, `hp=${bonusTarget.hp}`)

    // 红色伤害锦囊：结算完成后才询问，且为整张牌只询问一次
    const s5 = build(['zhoucang_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 5084)
    for (const g of s5.generals) g.hand = []
    const zc5 = s5.generals[3]
    const duelTarget = s5.generals[2]
    zc5.hand = [card('zyj8', TrickCardName.DUEL, CardSuit.DIAMOND, 1, CardCategory.TRICK, { trickType: 'instant' })]
    s5.activeGeneralIndex = 3
    s5.activePlayerFaction = Faction.WARM
    s5.turnPhase = TurnPhase.ACTION
    handleUseCard(s5, HUMAN_PLAYER_ID, { cardId: 'zyj8', targetIndices: [2] } as any)
    check('界周仓忠勇：红色伤害锦囊结算过程中尚未询问',
        !!s5.negateWindow
        && !s5.pendingResponseQueue.some(p => p.type === ResponseType.SKILL_ZHONGYONG_GIVE),
        `${queue(s5)} negate=${!!s5.negateWindow}`)
    negateWindowTimeout(s5)
    if (s5.pendingResponseQueue[0]?.type === ResponseType.ATTACK_DUEL) {
        handleRespond(s5, duelTarget.playerId, { action: 'decline' } as any)
    }
    if (s5.pendingResponseQueue[0]?.type === ResponseType.ATTACK_DUEL) {
        handleRespond(s5, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    }
    processAutoExecutePending(s5)
    const trickGive = s5.pendingResponseQueue.find(p => p.type === ResponseType.SKILL_ZHONGYONG_GIVE)
    const trickGiveCtx = trickGive ? pendingCtx(trickGive) : undefined
    check('界周仓忠勇：红色伤害牌结算完成后询问交牌（且仅一次）',
        !!trickGive && trickGiveCtx?.attackCardId === 'zyj8'
        && s5.pendingResponseQueue.filter(p => p.type === ResponseType.SKILL_ZHONGYONG_GIVE).length === 1,
        `${queue(s5)} ${JSON.stringify(trickGiveCtx)}`)
}

{
    // 界张角：出闪 → 雷击判定 → 黑色选择角色
    const s = build(['zhangjiao_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 505)
    const zj = s.generals[3]
    const victim = s.generals[0]
    victim.hp = 4
    zj.hand = [card('zjd', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s.deck = [card('jdg', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.pendingResponseQueue = [{
        type: ResponseType.DODGE,
        targetGeneralIndex: 3,
        context: {
            attackerGeneralIndex: 0,
            requiredDodges: 1,
            dodgesReceived: 0,
            attackCard: card('zja', BasicCardName.ATTACK, CardSuit.SPADE, 8),
        },
    }]
    handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'zjd' } as any)
    const ask = findPending(s, 'zhangjiao_jie_leiji')
    check('界张角出闪后询问雷击判定', !!ask, queue(s))
    if (ask) {
        s.pendingResponseQueue = [ask]
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    }
    const after = findPending(s, 'zhangjiao_jie_leiji_after')
    check('界张角判定黑色后可选择角色',
        !!after && after.type === ResponseType.SKILL_CHOOSE_TARGET, queue(s))
    if (after) {
        s.pendingResponseQueue = [after]
        handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    }
    check('界张角♠判定造成2点雷电伤害', victim.hp === 2, victim.hp)
}

{
    // 孙乾说盟：赢 → 视为使用无中生有，并可触发谦雅
    const s = build(['sunqian', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 506)
    const sq = s.generals[3]
    const opp = s.generals[0]
    sq.hand = [
        card('sm1', BasicCardName.ATTACK, CardSuit.SPADE, 13),
        card('sm2', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    opp.hand = [card('sm3', BasicCardName.ATTACK, CardSuit.CLUB, 1)]
    s.deck = Array.from({ length: 6 }, (_, i) => card('smd' + i, BasicCardName.PEACH, CardSuit.DIAMOND, 4))
    // 说盟的触发条件是「本阶段失去至少2张牌」：给一个含两张已失去牌的上阶段快照
    sq.shuomengPhaseIds = ['sm-lost1', 'sm-lost2', 'sm1', 'sm2']
    sq.shuomengSnapshotPhase = 'prev'
    handleEndTurn(s, HUMAN_PLAYER_ID)
    const targetAsk = s.pendingResponseQueue.find(p => p.type === ResponseType.SKILL_SHUOMENG_TARGET)
    check('孙乾出牌阶段结束可发动说盟', !!targetAsk, queue(s))
    if (targetAsk) {
        s.pendingResponseQueue = [targetAsk]
        handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
        handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'sm1' } as any)
        handleRespond(s, AI_PLAYER_ID, { cardId: 'sm3' } as any)
    }
    const qianya = findPending(s, 'sunqian_qianya')
    check('说盟赢后触发谦雅', !!qianya, queue(s))
    if (qianya) handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    processAutoExecutePending(s)
    check('说盟赢后视为使用无中生有摸两张', sq.hand.length === 3,
        `hand=${sq.hand.length} ${queue(s)}`)
}

{
    // 界张角鬼道：打出♠2~9替换判定后摸一张
    const s = build(['zhangjiao_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 507)
    const zj = s.generals[3]
    const oldJudge = card('gjudge', BasicCardName.PEACH, CardSuit.HEART, 3)
    zj.hand = [card('gspade', BasicCardName.ATTACK, CardSuit.SPADE, 5)]
    s.discard = [oldJudge]
    s.deck = [card('gdraw', BasicCardName.PEACH, CardSuit.CLUB, 4)]
    s.pendingResponseQueue = [{
        type: ResponseType.JUDGE_INTERVENE,
        targetGeneralIndex: 3,
        context: {
            judgeType: 'leiji_jie',
            judgingGeneralIndex: 3,
            judgeCardId: 'gjudge',
            judgeCard: oldJudge,
            judgeName: '雷击',
        },
    }]
    handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'gspade' } as any)
    check('界张角鬼道以♠2~9替换判定后摸一张', zj.hand.length === 1,
        zj.hand.map((c: any) => c.id))
}

{
    // 尚义（蒋钦）：弃一张牌，令目标观看你的手牌，然后你观看其手牌并获得其中一张
    const s = build(['jiangqin', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 508)
    const jq = s.generals[3]
    const opp = s.generals[0]
    jq.hand = [
        card('sy1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('sy2', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    opp.hand = [card('sy3', BasicCardName.PEACH, CardSuit.HEART, 9)]
    const syRes = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'jiangqin_shangyi', targetIndices: [0], cardIds: ['sy2'],
    } as any)
    check('尚义弃置一张牌后询问选牌', !(syRes && 'error' in syRes) && jq.hand.length === 1, syRes)
    const syPick = findPending(s, 'jiangqin_shangyi')
    check('尚义进入观看手牌选牌', !!syPick, queue(s))
    if (syPick) {
        s.pendingResponseQueue = [syPick]
        handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'sy3' } as any)
    }
    check('尚义获得目标一张手牌', jq.hand.length === 2 && opp.hand.length === 0,
        `jq=${jq.hand.length} opp=${opp.hand.length}`)
}

{
    // 俭衣（蒋钦）：其他角色回合结束时，获得本回合因弃置置入的防具牌
    const s = build(['jiangqin', 'caocao', 'guojia'], ['sunquan', 'huatuo', 'zhenji'], 509)
    const jq = s.generals[3]
    s.turnSerial = 21
    s.activeGeneralIndex = 0
    s.turnPhase = TurnPhase.TURN_END
    const armor = card('jy1', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR, discardTurn: 21 })
    const usedArmor = card('jy2', EquipmentCardName.SILVER_LION, CardSuit.CLUB, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR, discardTurn: 20 })
    s.discard = [armor, usedArmor]
    markCentralCard(s, armor)
    finishTurn(s)
    const jyPick = findPending(s, 'jiangqin_jianyi')
    check('俭衣只认本回合弃置的防具牌', !!jyPick
        && (pendingCtx(jyPick).jiangqin_jianyi_cardIds ?? []).length === 1, queue(s))
    if (jyPick) {
        s.pendingResponseQueue = [jyPick]
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'take:jy1' } as any)
    }
    check('俭衣获得该防具牌', jq.hand.some(c => c.id === 'jy1')
        && !s.discard.some(c => c.id === 'jy1'), jq.hand.map(c => c.id))
}

console.log('[武烈：只标记己方并列出名字]')
{
    const s = build(['sunjian_jie', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 512)
    const sj = s.generals[3]
    s.activeGeneralIndex = 3
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 3,
        context: { skillId: 'sunjian_wulie', skillName: '武烈', targetSelectOnActivate: true, maxTargets: 3 },
    } as any]
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', targetIndices: [] } as any)
    const marked = s.generals.filter(g => (g.lieMarks ?? 0) > 0)
    check('武烈自动选中己方角色', marked.length > 0 && marked.every(g => g.faction === sj.faction),
        marked.map(g => `${g.generalId}:${g.faction}`))
    const wlLog = s.log.map(l => l.text).find(text => text.includes('【武烈】')) ?? ''
    check('武烈日志列出获得“烈”的角色',
        marked.length > 0 && marked.every(g => wlLog.includes(getGeneralById(g.generalId)!.name)), wlLog)
}

console.log('[界虞翻：纵玄每回合一次]')
{
    const s = build(['yufan_jie', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 513)
    const yf = s.generals[3]
    s.turnSerial = 7
    const c1 = card('zx1', BasicCardName.ATTACK, CardSuit.SPADE, 3)
    const c2 = card('zx2', BasicCardName.DODGE, CardSuit.HEART, 4)
    s.discard = [c1, c2]
    markCentralCard(s, c1)
    markCentralCard(s, c2)
    maybeZongxuan(s, yf, [c1])
    check('纵玄：本回合第一次弃置询问', !!findPending(s, 'yufan_jie_zongxuan'), queue(s))
    s.pendingResponseQueue = []
    maybeZongxuan(s, yf, [c2])
    check('纵玄：同一回合第二次弃置不再询问', !findPending(s, 'yufan_jie_zongxuan'), queue(s))
    s.turnSerial = 8
    markCentralCard(s, c2)
    maybeZongxuan(s, yf, [c2])
    check('纵玄：下一回合重新可以询问', !!findPending(s, 'yufan_jie_zongxuan'), queue(s))
    s.pendingResponseQueue = []
    markCentralCard(s, c1)
    maybeZongxuan(s, s.generals[0], [c1])
    check('纵玄：距离之外的角色弃置不询问', !findPending(s, 'yufan_jie_zongxuan'), queue(s))
}

console.log('[龙胆：日志说明转化]')
{
    const s = build(['zhaoyun_jing', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 517)
    s.generals[3].hand = [card('ld1', BasicCardName.DODGE, CardSuit.DIAMOND, 11)]
    const res = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'ld1', targetIndices: [4] } as any)
    const text = s.log.map(l => l.text).join('\n')
    check('龙胆当杀时日志写明转化',
        !(res && 'error' in res) && text.includes('发动【龙胆】') && text.includes('当【杀】使用'),
        text || JSON.stringify(res))
}

console.log('[密诏：拼点赢后视为使用杀]')
{
    const s = build(['liuxie', 'lvbu', 'sunquan'], ['zhaoyun_jing', 'guojia', 'zhenji'], 518)
    s.generals[3].hand = [card('mz1', BasicCardName.ATTACK, CardSuit.SPADE, 13)]
    s.generals[4].hand = [card('mz2', BasicCardName.ATTACK, CardSuit.HEART, 12)]
    s.generals[0].hand = [card('mz3', BasicCardName.DODGE, CardSuit.DIAMOND, 4)]
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'liuxie_mizhao', targetIndices: [4, 0] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['mz2'] } as any)
    handleRespond(s, AI_PLAYER_ID, { cardIds: ['mz3'] } as any)
    const text = s.log.map(l => l.text).join('\n')
    check('密诏拼点赢视为出杀',
        text.includes('【密诏】拼点赢') && queue(s).some((q: string) => q.startsWith('dodge/')),
        text + ' || ' + queue(s))
}

console.log('[天命：先于出闪询问]')
{
    const s = build(['lvbu_jing', 'liuxie', 'sunquan'], ['zhaoyun_jing', 'guojia', 'zhenji'], 519)
    s.generals[3].hand = [card('tm1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.generals[4].hand = [
        card('tm2', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('tm3', BasicCardName.ATTACK, CardSuit.CLUB, 3),
    ]
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'tm1', targetIndices: [4] } as any)
    check('天命询问排在出闪之前',
        queue(s)[0] === 'skill_activate_confirm/liuxie_tianming', queue(s))
}

console.log('[谯周 / 刘焉 / 界吕布]')
{
    // 知命：准备阶段摸一张并询问置顶
    const s = build(['qiaozhou', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'machao'], 601)
    const qz = s.generals[3]
    qz.hand = []
    s.deck = [
        card('zm0', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('zm1', BasicCardName.DODGE, CardSuit.DIAMOND, 4),
    ]
    s.pendingResponseQueue = []
    runTurnStart(s)
    check('知命：准备阶段摸一张并询问置顶',
        qz.hand.length === 1 && queue(s).includes('skill_pick_card/qiaozhou_zhiming_top'), queue(s))

    // 置顶：用一张手牌换到牌堆顶（插入占位响应避免继续推进回合）
    s.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 0,
        context: { skillId: 'dummy' },
    } as any)
    const placedId = qz.hand[0].id
    handleRespond(s, HUMAN_PLAYER_ID, { cardId: placedId } as any)
    check('知命：可将一张手牌置于牌堆顶', s.deck[0]?.id === placedId, s.deck[0]?.id)
}

{
    // 星卜：结束阶段亮出三张；2 张红牌 → 杀次数-1、跳过弃牌阶段
    const s = build(['qiaozhou', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'machao'], 602)
    s.turnPhase = TurnPhase.TURN_END
    s.pendingResponseQueue = []
    s.deck = [
        card('xb_r1', BasicCardName.ATTACK, CardSuit.HEART, 7),
        card('xb_r2', BasicCardName.DODGE, CardSuit.DIAMOND, 8),
        card('xb_b1', BasicCardName.ATTACK, CardSuit.SPADE, 9),
        card('xb_b2', BasicCardName.PEACH, CardSuit.CLUB, 10),
    ]
    finishTurn(s)
    check('星卜：结束阶段询问', queue(s).includes('skill_activate_confirm/qiaozhou_xingbu'), queue(s))
    s.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 0,
        context: { skillId: 'dummy' },
    } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('星卜：亮出三张后进入选目标',
        s.pendingResponseQueue[0]?.type === ResponseType.SKILL_CHOOSE_TARGET
        && pendingCtx(s.pendingResponseQueue[0]).skillId === 'qiaozhou_xingbu_target',
        queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 4 } as any)
    check('星卜：红色牌为2时设置下回合效果', s.generals[4].qiaozhou_xingbu_mode === 'two',
        s.generals[4].qiaozhou_xingbu_mode)
}

{
    // 星卜效果在目标下个回合开始时生效
    const s = build(['qiaozhou', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'machao'], 603)
    const target = s.generals[4]
    target.qiaozhou_xingbu_mode = 'two'
    s.activeGeneralIndex = 4
    s.activePlayerFaction = target.faction
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 6 }, (_, i) =>
        card('xbd' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    s.turnPhase = TurnPhase.TURN_START
    runTurnStart(s)
    check('星卜：目标回合开始时杀次数-1并跳过弃牌',
        target.qiaozhou_xingbu_mode === undefined && target.slashLimitDelta === -1 && target.skipDiscardPhase === true,
        `mode=${target.qiaozhou_xingbu_mode} delta=${target.slashLimitDelta} skip=${target.skipDiscardPhase}`)
}

{
    // 图射：使用非装备牌指定目标后，若没有基本牌则摸目标数张
    const s = build(['liuyan', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'machao'], 604)
    const ly = s.generals[3]
    ly.hp = 2
    ly.hand = [card('ts_peach', BasicCardName.PEACH, CardSuit.HEART, 3)]
    s.deck = [card('ts_draw', BasicCardName.DODGE, CardSuit.CLUB, 4)]
    s.pendingResponseQueue = []
    const res = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'ts_peach', targetIndices: [3] } as any)
    check('图射：使用非装备牌后询问',
        !(res && 'error' in res) && queue(s).some((q: string) => q.startsWith('skill_activate_confirm/liuyan_tuyi')),
        `${JSON.stringify(res)} ${queue(s)}`)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('图射：摸目标数张牌', ly.hand.length === 1, ly.hand.map(c => c.id))
}

{
    // 立牧：将一张♦牌当乐不思蜀置于自己判定区并回复1点体力
    const s = build(['liuyan', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'machao'], 605)
    const ly = s.generals[3]
    ly.hp = 2
    ly.hand = [card('lm_heart', TrickCardName.DRAW_TWO, CardSuit.HEART, 7, CardCategory.TRICK)]
    const wrongSuit = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'liuyan_limu', cardIds: ['lm_heart'] } as any)
    check('立牧：非♦牌不能当【乐不思蜀】',
        !!(wrongSuit && 'error' in wrongSuit) && ly.hand.length === 1 && ly.judgeZone.length === 0,
        JSON.stringify(wrongSuit))

    ly.hand = [card('lm_junk', TrickCardName.DRAW_TWO, CardSuit.DIAMOND, 7, CardCategory.TRICK)]
    const res = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'liuyan_limu', cardIds: ['lm_junk'] } as any)
    check('立牧：放置乐不思蜀并回复1点体力',
        !(res && 'error' in res)
        && ly.judgeZone.some(c => c.name === TrickCardName.OVERINDULGENCE)
        && ly.hp === 3,
        `${JSON.stringify(res)} hp=${ly.hp} judge=${ly.judgeZone.map(c => c.name)}`)
}

{
    // 立牧②：判定区有牌时，对攻击范围内的其他角色用牌无次数与距离限制
    const s = build(['liuyan', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'machao'], 606)
    const ly = s.generals[3]
    s.attackUsedThisTurn = 1
    ly.hand = [card('lm_s1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    const blocked = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'lm_s1', targetIndices: [2] } as any)
    check('立牧②：判定区无牌时仍受杀次数限制', !!(blocked && 'error' in blocked),
        JSON.stringify(blocked))

    ly.judgeZone = [{
        id: 'lm_le', name: TrickCardName.OVERINDULGENCE, suit: CardSuit.SPADE,
        value: 1, category: CardCategory.TRICK,
    } as any]
    ly.hand = [card('lm_s2', BasicCardName.ATTACK, CardSuit.HEART, 8)]
    const allowed = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'lm_s2', targetIndices: [2] } as any)
    check('立牧②：判定区有牌时无距离与次数限制', !(allowed && 'error' in allowed),
        JSON.stringify(allowed))
}

{
    // 无双：界吕布使用杀需目标出两张闪
    const s = build(['lvbu_jie', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'machao'], 607)
    const lj = s.generals[3]
    lj.hand = [card('lj_slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.pendingResponseQueue = []
    const res = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'lj_slash', targetIndices: [2] } as any)
    const dodge = s.pendingResponseQueue.find(p => p.type === ResponseType.DODGE)
    check('界吕布：无双需两张闪',
        !(res && 'error' in res) && pendingCtx(dodge).requiredDodges === 2,
        `${JSON.stringify(res)} ${queue(s)}`)
}

{
    // 利驭：获得非装备牌 → 目标摸一张
    const s = build(['lvbu_jie', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'machao'], 608)
    const lj = s.generals[3]
    const victim = s.generals[0]
    victim.hp = 3
    victim.hand = [card('ly_hand', TrickCardName.DRAW_TWO, CardSuit.HEART, 7, CardCategory.TRICK)]
    s.pendingResponseQueue = []
    s.deck = [card('ly_draw', BasicCardName.DODGE, CardSuit.CLUB, 5)]
    dealDamage(s, lj, victim, 1, undefined, { fromSlash: true })
    check('利驭：使用杀造成伤害后询问', queue(s).includes('skill_activate_confirm/lvbu_jie_liyu'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('利驭：确认后进入选牌', s.pendingResponseQueue[0]?.type === ResponseType.SKILL_FANKUI_PICK,
        queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'ly_hand' } as any)
    check('利驭：获得非装备牌后目标摸一张',
        lj.hand.some(c => c.id === 'ly_hand') && victim.hand.length === 1,
        `lj=${lj.hand.map(c => c.id)} victim=${victim.hand.map(c => c.id)}`)
}

{
    // 利驭：获得装备牌 → 视为对另一名其他角色使用决斗
    const s = build(['lvbu_jie', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'machao'], 609)
    const lj = s.generals[3]
    const victim = s.generals[0]
    victim.hp = 3
    victim.hand = []
    victim.equip.weapon = card('ly_eq', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 2 })
    s.pendingResponseQueue = []
    dealDamage(s, lj, victim, 1, undefined, { fromSlash: true })
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'ly_eq' } as any)
    const duelPick = s.pendingResponseQueue.find(p =>
        p.type === ResponseType.SKILL_CHOOSE_TARGET
        && pendingCtx(p).skillId === 'lvbu_jie_liyu_duel')
    check('利驭：获得装备牌后进入决斗目标选择', !!duelPick, queue(s))
}

console.log('[竞版调整：战神/恪守/孙权-竞]')
{
    // 战神：准备阶段选择一项未获得的效果
    const s = build(['sunquan', 'huatuo', 'lvbu_jing'], ['caocao', 'zhenji', 'guojia'], 700)
    const lv = s.generals[5]
    s.activeGeneralIndex = 5
    s.turnPhase = TurnPhase.TURN_START
    runTurnStart(s)
    const zsAsk = findPending(s, 'lvbu_jing_zhanshen')
    check('战神准备阶段提供效果选项', !!zsAsk
        && ((pendingCtx(zsAsk).options as any[])?.length ?? 0) >= 3, queue(s))
    if (zsAsk) {
        s.pendingResponseQueue = [zsAsk]
        handleRespond(s, HUMAN_PLAYER_ID, { action: '2' } as any)
    }
    check('战神记录已获得效果', (lv.zhanshenEffects ?? []).includes(2), lv.zhanshenEffects)
}

{
    // 恪守：受伤时弃两张同色手牌令伤害-1，红色判定摸一张
    const s = build(['huatuo', 'guojia', 'lukang'], ['caocao', 'zhenji', 'sunquan'], 701)
    const lukang = s.generals[5]
    lukang.hp = 4
    lukang.hand = [
        card('ks1', BasicCardName.ATTACK, CardSuit.SPADE, 1),
        card('ks2', BasicCardName.DODGE, CardSuit.CLUB, 2),
    ]
    s.deck = [
        card('ks_judge', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('ks_draw', BasicCardName.PEACH, CardSuit.DIAMOND, 4),
    ]
    const before = lukang.hp
    dealDamage(s, s.generals[0], lukang, 1, undefined, { fromSlash: true })
    const ksAsk = findPending(s, 'lukang_keshou')
    check('恪守受伤时提供发动窗口', !!ksAsk, queue(s))
    if (ksAsk) {
        s.pendingResponseQueue = [ksAsk]
        handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['ks1', 'ks2'] } as any)
    }
    check('恪守弃两张同色手牌令伤害-1', lukang.hp === before,
        `${before}->${lukang.hp} ${queue(s)}`)
    check('恪守红色判定摸一张', lukang.hand.length === 1,
        lukang.hand.map(c => c.id))
}

{
    // 孙权-竞制衡：己方阵亡且弃尽手牌时额外摸阵亡数张
    const s = build(['sunquan_jing', 'huatuo', 'guojia'], ['caocao', 'zhenji', 'machao'], 702)
    const sq = s.generals[3]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    sq.hand = [
        card('zhj1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('zhj2', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    s.generals[4].alive = false
    s.generals[5].alive = false
    s.deck = Array.from({ length: 8 }, (_, i) => card('zhjd' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'sunquan_jing_zhiheng', cardIds: ['zhj1', 'zhj2'],
    } as any)
    check('孙权-竞制衡按阵亡数额外摸牌', sq.hand.length === 4,
        `hand=${sq.hand.length} ${queue(s)}`)
}

console.log('[界荀彧 / 吴景]')
{
    // 节命：受伤后必须先选一项
    const s = build(['xunyu'], ['caocao'])
    const jm = s.generals[1]
    s.turnSerial = 1
    jm.hand = [card('jm1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    dealDamage(s, s.generals[0], jm, 1)
    const jmPrompt: any = findPending(s, 'xunyu_jieming')
    check('节命：受伤后提供两个选项', jmPrompt?.context?.options?.length === 2, queue(s))

    s.deck = [
        card('jmd1', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('jmd2', BasicCardName.DODGE, CardSuit.DIAMOND, 4),
    ]
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'mode2' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'target', targetIndex: 1 } as any)
    check('节命②：目标摸两张', jm.hand.length === 3, jm.hand.map(c => c.id))

    const s2 = build(['xunyu'], ['caocao'])
    const jm2 = s2.generals[1]
    s2.turnSerial = 1
    jm2.hand = Array.from({ length: 5 }, (_, i) => card('jmh' + i, BasicCardName.DODGE, CardSuit.HEART, 2))
    s2.deck = Array.from({ length: 4 }, (_, i) => card('jmb' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    dealDamage(s2, s2.generals[0], jm2, 1)
    handleRespond(s2, HUMAN_PLAYER_ID, { action: 'mode1' } as any)
    handleRespond(s2, HUMAN_PLAYER_ID, { action: 'target', targetIndex: 1 } as any)
    const jmDiscard: any = findPending(s2, 'xunyu_jieming')
    check('节命①：摸X张后弃至体力上限', jmDiscard?.type === ResponseType.SKILL_PICK_CARD
        && jmDiscard.context.count === 5, queue(s2))
}

{
    // 流兵①：出牌阶段第一张非虚拟杀花色视为♦
    const s = build(['wujing'], ['caocao'])
    const wj = s.generals[1]
    s.turnSerial = 1
    const slash = card('lj1', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    wj.hand = [slash]
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'lj1', targetIndices: [0] } as any)
    check('流兵①：第一张杀花色视为♦', (slash as any).suitOverride === CardSuit.DIAMOND, slash)
    check('流兵①：正常进入杀结算', queue(s).some((q: string) => q.startsWith('dodge/')), queue(s))
}

{
    // 流兵②：其他角色黑色杀被闪避后获得之
    const s = build(['wujing'], ['caocao'])
    const cc = s.generals[0]
    const wj = s.generals[1]
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnSerial = 1
    cc.hand = [card('lj2', BasicCardName.ATTACK, CardSuit.SPADE, 5)]
    wj.hand = [card('lj3', BasicCardName.DODGE, CardSuit.HEART, 2)]
    handleUseCard(s, AI_PLAYER_ID, { cardId: 'lj2', targetIndices: [1] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'lj3' } as any)
    check('流兵②：获得未造成伤害的黑色杀', wj.hand.some(c => c.id === 'lj2'), wj.hand.map(c => c.id))
    check('流兵②：此牌离开弃牌堆', !s.discard.some(c => c.id === 'lj2'))
}

{
    // 合击：红色杀结算结束后，可对原目标再使用一张杀
    const s = build(['wujing'], ['caocao', 'zhangfei'])
    const cc = s.generals[0]
    const zf = s.generals[1]
    const wj = s.generals[2]
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnSerial = 1
    cc.hand = [card('hj1', BasicCardName.ATTACK, CardSuit.HEART, 9)]
    wj.hand = [card('hj2', BasicCardName.ATTACK, CardSuit.DIAMOND, 6)]
    handleUseCard(s, AI_PLAYER_ID, { cardId: 'hj1', targetIndices: [1] } as any)
    handleRespond(s, AI_PLAYER_ID, {} as any)
    check('合击：红色杀结算结束后询问', !!findPending(s, 'wujing_heji'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    const hjPick: any = findPending(s, 'wujing_heji')
    check('合击：确认后进入选牌', hjPick?.type === ResponseType.SKILL_PICK_CARD, queue(s))
    const zfHpBefore = zf.hp
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['hj2'] } as any)
    check('合击：对原目标使用一张【杀】', s.pendingResponseQueue.some(p => p.type === ResponseType.DODGE
        && p.targetGeneralIndex === 1), queue(s))
    check('合击：目标尚未再次结算伤害', zf.hp === zfHpBefore, zf.hp)
}

console.log('[神甘宁开局体力]')
{
    // 魄袭：6 体力上限，起始体力 3
    const s = createLocalMatch(Faction.WARM, 7031)
    s.phase = GamePhase.DEPLOY
    s.deployState = { warmDeployed: false, coolDeployed: false }
    const pick = s.pickState!
    pick.warmPicked = ['huatuo', 'ganning_shen', 'sunquan'].map((id) => getGeneralById(id)!)
    pick.coolPicked = ['guojia', 'zhenji', 'xiahoudun'].map((id) => getGeneralById(id)!)
    pick.pickStep = 6
    localDeployGenerals(s, Faction.WARM, 'huatuo', 'ganning_shen', 'sunquan')
    localDeployGenerals(s, Faction.COOL, 'guojia', 'zhenji', 'xiahoudun')
    const gan = s.generals.find((g) => g.generalId === 'ganning_shen')!
    check('神甘宁开局 3/6（6 上限失去 3 点体力）', gan.hp === 3 && gan.maxHp === 6, `${gan.hp}/${gan.maxHp}`)
}

console.log('[文鸯]')
{
    // 却敌：获得目标一张手牌
    const s = build(['wenyang', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 81)
    const wy = s.generals[3]
    const cc = s.generals[2]
    s.turnSerial = 1
    wy.hand = [
        card('wd1', BasicCardName.ATTACK, CardSuit.SPADE, 10),
        card('wd2', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    cc.hand = [
        card('wc1', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('wc2', BasicCardName.PEACH, CardSuit.DIAMOND, 4),
    ]
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'wd1', targetIndices: [2] } as any)
    check('却敌：使用【杀】后询问', !!findPending(s, 'wenyang_quedi'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'gain' } as any)
    check('却敌：获得目标一张手牌', wy.hand.some(c => c.id === 'wc1' || c.id === 'wc2'),
        wy.hand.map(c => c.id))
    check('却敌：本回合次数已用', wy.quediCount === 1, wy.quediCount)
}

{
    // 却敌：弃基本牌令伤害+1
    const s = build(['wenyang', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 82)
    const wy = s.generals[3]
    const cc = s.generals[2]
    s.turnSerial = 1
    wy.hand = [
        card('we1', BasicCardName.ATTACK, CardSuit.SPADE, 10),
        card('we2', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    cc.hand = []
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'we1', targetIndices: [2] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'bonus' } as any)
    const pick = findPending(s, 'wenyang_quedi_discard')
    check('却敌：进入弃基本牌选择', !!pick && pick.type === ResponseType.SKILL_PICK_CARD, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['we2'] } as any)
    check('却敌：已挂上伤害加成', wy.quediBonusCardId === 'we1', wy.quediBonusCardId)
    handleRespond(s, AI_PLAYER_ID, {} as any)
    check('却敌：此【杀】伤害+1', cc.hp === cc.maxHp - 2, `${cc.hp}/${cc.maxHp}`)
    check('却敌：伤害加成用完即清', wy.quediBonusCardId === undefined, wy.quediBonusCardId)
}

{
    // 却敌：两项都选，减1点体力上限
    const s = build(['wenyang', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 83)
    const wy = s.generals[3]
    const cc = s.generals[2]
    s.turnSerial = 1
    const maxHpBefore = wy.maxHp
    wy.hand = [
        card('wf1', BasicCardName.ATTACK, CardSuit.SPADE, 10),
        card('wf2', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    cc.hand = [card('wc3', BasicCardName.PEACH, CardSuit.DIAMOND, 4)]
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'wf1', targetIndices: [2] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'both' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['wf2'] } as any)
    check('却敌：两项都选后减1点体力上限', wy.maxHp === maxHpBefore - 1, wy.maxHp)
    check('却敌：两项都选也获得手牌', wy.hand.some(c => c.id === 'wc3'), wy.hand.map(c => c.id))
}

{
    // 仇决：杀死角色后加体力上限、摸两张、却敌上限+1
    const s = build(['wenyang', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 84)
    const wy = s.generals[3]
    const cc = s.generals[0]
    s.turnSerial = 5
    cc.hp = 1
    wy.maxHp = 4
    wy.quediTurn = 5
    wy.quediCount = 0
    wy.quediExtra = 0
    const handBefore = wy.hand.length
    s.deck = Array.from({ length: 10 }, (_, i) =>
        card('qd' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    dealDamage(s, wy, cc, 1)
    for (let i = 0; i < 12 && s.pendingResponseQueue.length > 0; i++) {
        const head = s.pendingResponseQueue[0]
        handleRespond(s, s.generals[head.targetGeneralIndex].playerId, { action: 'skip_all' } as any)
    }
    check('仇决：目标阵亡', !cc.alive)
    check('仇决：加1点体力上限', wy.maxHp === 5, wy.maxHp)
    // 3v3 边锋阵亡击杀奖励 2 张 + 仇决 2 张
    check('仇决：摸两张牌', wy.hand.length === handBefore + 4,
        `hand=${wy.hand.length} before=${handBefore} cards=${wy.hand.map((c: any) => c.id).join(',')}`)
    check('仇决：本回合却敌次数上限+1', (wy.quediExtra ?? 0) === 1, wy.quediExtra)
}

{
    // 椎锋：失去1点体力视为使用【决斗】；因掉血时防止并失效
    const s = build(['wenyang', 'huatuo', 'sunquan'], ['zhangfei', 'guojia', 'zhenji'], 85)
    const wy = s.generals[3]
    const zf = s.generals[2]
    s.turnSerial = 1
    wy.hp = 4
    wy.hand = []
    zf.hand = [card('zf1', BasicCardName.ATTACK, CardSuit.SPADE, 8)]
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'wenyang_zhuifeng', targetIndices: [2] } as any)
    check('椎锋：失去1点体力', wy.hp === 3, wy.hp)
    check('椎锋：视为使用【决斗】（无懈窗口）', !!s.negateWindow, queue(s))
    negateWindowTimeout(s)
    check('椎锋：决斗进入响应', s.pendingResponseQueue.some(p => p.type === ResponseType.ATTACK_DUEL),
        queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    handleRespond(s, AI_PLAYER_ID, { cardId: 'zf1' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, {} as any)
    check('椎锋：防止决斗反伤', wy.hp === 3, wy.hp)
    check('椎锋：此技能视为未发动过', (wy.zhuifengDisabledTurn ?? 0) !== 1, wy.zhuifengDisabledTurn)
    const again = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'wenyang_zhuifeng', targetIndices: [2] } as any)
    check('椎锋：视为未发动过后可再次发动', !again || !('error' in again), again)
    check('椎锋：再次发动仍失去1点体力', wy.hp === 2, wy.hp)
}

{
    // 长标：若干张手牌 ≥1，选 0 张被拒绝
    const s = build(['zhurong_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 86)
    const zr = s.generals[0]
    zr.hand = [card('zb1', BasicCardName.ATTACK, CardSuit.SPADE, 8)]
    s.activeGeneralIndex = 0
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 1
    const cbZero = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhurong_changbiao', targetIndices: [3], cardIds: [] } as any)
    check('长标：若干张≥1，选 0 张被拒绝', !!cbZero && 'error' in cbZero && zr.hand.length === 1,
        `${JSON.stringify(cbZero)}/${zr.hand.length}`)
}

finishChecks('检查')
