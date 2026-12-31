/**
 * 第四十五批：来莺儿（化萍/沙舞）、曹嵩（礼赂/翊正）、胡班（晖云）的攻略口径、人工窗口与 AI 内化。
 */
import {
    BasicCardName, CardCategory, CardSuit, Faction, ResponseType, TrickCardName, TurnPhase,
} from 'sgsoffline-shared'
import {
    respondChooseTarget, respondSkillActivateConfirm, respondSkillPickCard,
} from '../../src/engine/ai-respond-branches'
import { handleRespond, handleUseSkill } from '../../src/engine/game-actions'
import { dealDamage } from '../../src/engine/game-actions/damage'
import { canHuiyunUse } from '../../src/engine/game-actions/response-impls'
import { aiPlayOne } from '../../src/engine/local-ai-play'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks, findPending } from '../harness'

console.log('[第四十五批：来莺儿 / 曹嵩 / 胡班]')

function prep(aiIds: string[], enemyIds: string[], seed: number) {
    const s = build(enemyIds, aiIds, seed)
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = seed
    s.roundSerial = 1
    s.pendingResponseQueue = []
    s.discard = []
    s.deck = []
    s.log = []
    s.attackUsedThisTurn = 0
    s.slashUsedThisTurn = 0
    for (const g of s.generals) {
        g.hp = g.maxHp; g.hand = []; g.erCards = []; g.equip = {} as any; g.judgeZone = []
        g.chained = false; g.usedLimitedSkills = []; g.acquiredSkills = []
        g.generalPile = []
    }
    return s
}

// ── 来莺儿·化萍：自己阵亡且化萍未发动 → 死主本人人工选继承人 ──
{
    const s = prep(['laiyinger', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99501)
    const ly = s.generals[0]
    ly.laiyingerSha = 2
    dealDamage(s, s.generals[3], ly, 10)
    let drainGuard = 0
    while (s.pendingResponseQueue.length > 0 && drainGuard++ < 20) {
        const first = s.pendingResponseQueue[0] as any
        if (first?.context?.skillId === 'laiyinger_huaping_give') break
        const actor = s.generals[first?.targetGeneralIndex ?? 0] ?? ly
        handleRespond(s, actor.playerId, { action: 'decline' } as any)
    }
    const hpPending = findPending(s, 'laiyinger_huaping_give')
    check('化萍：来莺儿自己阵亡时弹出人工选继承人窗口（阵亡者本人可响应）',
        !!hpPending && hpPending.type === ResponseType.SKILL_CHOOSE_TARGET
        && hpPending.targetGeneralIndex === 0
        && (hpPending.context?.candidateIndices ?? []).includes(1)
        && (hpPending.context?.candidateIndices ?? []).includes(2),
        { pending: hpPending, queue: s.pendingResponseQueue.map((p: any) => p.context?.skillId ?? p.type) })
    handleRespond(s, AI_PLAYER_ID, { targetIndex: 1 } as any)
    const heir = s.generals[1]
    check('化萍：人工选择的继承人获得【☆沙舞】与全部“沙”标记，且标记由来莺儿转出',
        !!heir.acquiredSkills?.includes('laiyinger_shawu') && heir.laiyingerSha === 2
        && (ly.laiyingerSha ?? 0) === 0,
        { heirSkills: heir.acquiredSkills, heirSha: heir.laiyingerSha, lySha: ly.laiyingerSha })
}

// ── 来莺儿·沙舞：弃两张手牌走人工选牌窗口（不再自动挑前两张）；多目标逐个询问 ──
{
    const s = prep(['laiyinger', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99502)
    const ly = s.generals[0]
    const target = s.generals[3]
    target.hp = 2
    ly.hand = [
        card('sw-peach', BasicCardName.PEACH, CardSuit.HEART, 2),
        card('sw-dodge', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('sw-slash1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('sw-slash2', BasicCardName.ATTACK, CardSuit.SPADE, 8),
    ]
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 0,
        context: {
            skillId: 'laiyinger_shawu_ask', skillName: '☆沙舞',
            laiyinger_shawu_target: 3, laiyinger_shawu_remaining: [4],
            options: [{ action: 'cards', label: '弃置两张手牌，造成1点伤害' }],
        },
    }] as any
    handleRespond(s, AI_PLAYER_ID, { action: 'cards' } as any)
    const swPick = findPending(s, 'laiyinger_shawu_pick')
    check('沙舞：选“弃两张手牌”先弹出人工选牌窗口（不自动弃前两张、不提前结算伤害）',
        !!swPick && swPick.type === ResponseType.SKILL_PICK_CARD
        && ly.hand.length === 4 && target.hp === 2,
        { pending: swPick?.context?.skillId, hand: ly.hand.length, hp: target.hp })
    handleRespond(s, AI_PLAYER_ID, { cardIds: ['sw-dodge', 'sw-slash2'] } as any)
    const swNext = findPending(s, 'laiyinger_shawu_ask')
    check('沙舞：按人工选择弃置指定的两张牌并造成1点伤害，随后继续询问下一个目标',
        ly.hand.map((c: any) => c.id).join(',') === 'sw-peach,sw-slash1'
        && s.discard.some((c: any) => c.id === 'sw-dodge') && s.discard.some((c: any) => c.id === 'sw-slash2')
        && target.hp === 1 && swNext?.context?.laiyinger_shawu_target === 4,
        { hand: ly.hand.map((c: any) => c.id), hp: target.hp, next: swNext?.context?.laiyinger_shawu_target })
}

// ── 来莺儿 AI：沙舞优先移沙；无沙只在收口且不交防御牌时弃牌；化萍有实技才收 ──
{
    const s = prep(['laiyinger', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99503)
    const ly = s.generals[0]
    ly.laiyingerSha = 1
    const pMark: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'laiyinger_shawu_ask', laiyinger_shawu_target: 3,
        options: [{ action: 'mark' }, { action: 'cards' }, { action: 'decline' }],
    } as any, 0, pMark)
    check('沙舞 AI：有“沙”时优先移沙打伤害并摸两张牌', pMark.action === 'mark', pMark)

    ly.laiyingerSha = 0
    ly.hand = [
        card('sw-ai-peach', BasicCardName.PEACH, CardSuit.HEART, 2),
        card('sw-ai-dodge', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('sw-ai-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ]
    s.generals[3].hp = 1
    const pCards: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'laiyinger_shawu_ask', laiyinger_shawu_target: 3,
        options: [{ action: 'cards' }, { action: 'decline' }],
    } as any, 0, pCards)
    check('沙舞 AI：无沙且只有一张非防御牌时不硬弃防御牌', pCards.action === 'decline', pCards)

    const pHp: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'laiyinger_huaping_ask', laiyinger_huaping_dead: 3,
    } as any, 0, pHp)
    check('化萍 AI：其他角色阵亡且其技能有实际作用时获得技能', pHp.action === 'take', pHp)
}

// ── 曹嵩·礼赂：人工选受牌对象 + 人工选至少一张手牌；AI 确认/目标/选牌 ──
{
    const s = prep(['caosong', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99504)
    const cs = s.generals[0]
    cs.maxHp = 4; cs.hp = 4
    cs.hand = [
        card('ll-peach', BasicCardName.PEACH, CardSuit.HEART, 2),
        card('ll-dodge', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('ll-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('ll-club', BasicCardName.ATTACK, CardSuit.CLUB, 8),
    ]
    const pConfirm: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'caosong_lilu', options: [{ action: 'confirm' }, { action: 'decline' }],
    } as any, 0, pConfirm)
    check('礼赂 AI：手牌低于上限时发动补牌', pConfirm.action === 'confirm', pConfirm)

    s.generals[1].hand = [card('ll-ally-low', BasicCardName.ATTACK, CardSuit.SPADE, 4)]
    s.generals[2].hand = [
        card('ll-ally-a', BasicCardName.ATTACK, CardSuit.HEART, 5),
        card('ll-ally-b', BasicCardName.ATTACK, CardSuit.HEART, 6),
        card('ll-ally-c', BasicCardName.ATTACK, CardSuit.HEART, 7),
    ]
    s.generals[3].hand = [card('ll-foe-a', BasicCardName.ATTACK, CardSuit.CLUB, 4), card('ll-foe-b', BasicCardName.ATTACK, CardSuit.CLUB, 5)]
    const pTarget: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'caosong_lilu_target', candidateIndices: [1, 2, 3],
    } as any, 0, pTarget)
    check('礼赂目标 AI：优先给己方最缺牌的核心输出队友', pTarget.targetIndex === 1, pTarget)

    cs.caosongLiluLastGiven = 1
    const pPick: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'caosong_lilu_pick', count: 4, minCount: 1,
        candidateCardIds: cs.hand.map((c: any) => c.id),
    } as any, 0, pPick)
    check('礼赂选牌 AI：为触发“大于上次”给 2 张非防御牌（保留桃/闪）',
        Array.isArray(pPick.cardIds) && pPick.cardIds.length === 2
        && !pPick.cardIds.includes('ll-peach') && !pPick.cardIds.includes('ll-dodge'),
        pPick)

    cs.caosongLiluLastGiven = 5
    cs.hand = [
        card('ll-d-peach', BasicCardName.PEACH, CardSuit.HEART, 2),
        card('ll-d-dodge', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('ll-d-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ]
    const pPick2: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'caosong_lilu_pick', count: 3, minCount: 1,
        candidateCardIds: cs.hand.map((c: any) => c.id),
    } as any, 0, pPick2)
    check('礼赂选牌 AI：不为凑数硬塞防御牌（只交 1 张普通牌）',
        Array.isArray(pPick2.cardIds) && pPick2.cardIds.length === 1 && pPick2.cardIds[0] === 'll-d-slash',
        pPick2)
}

// ── 曹嵩·翊正 AI：带目标选择发动，优先己方体力上限低于自己且输出最强的队友 ──
{
    const s = prep(['caosong', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99505)
    const cs = s.generals[0]
    cs.maxHp = 4
    s.generals[1].maxHp = 3
    s.generals[1].hand = [
        card('yz-a', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('yz-b', BasicCardName.ATTACK, CardSuit.SPADE, 8),
    ]
    s.generals[2].maxHp = 4
    const pYz: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'caosong_yizheng',
        options: [{ action: 'confirm' }, { action: 'decline' }],
        targetSelectOnActivate: true, targetCandidates: [1, 2, 3],
    } as any, 0, pYz)
    check('翊正 AI：确认发动并写入体力上限低于自己的己方最强输出目标',
        pYz.action === 'confirm' && Array.isArray(pYz.targetIndices)
        && pYz.targetIndices[0] === 1,
        pYz)
}

// ── 胡班·晖云：装备区牌可转化火攻；闪/无懈不可作为展示牌使用；选项与使用 AI ──
{
    const negate = card('hy-negate', TrickCardName.NEGATE, CardSuit.SPADE, 11, CardCategory.TRICK, { trickType: 'instant' })
    const dodge = card('hy-dodge', BasicCardName.DODGE, CardSuit.HEART, 2)
    const slash = card('hy-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    const equip = card('hy-eq-can', 'crossbow', CardSuit.CLUB, 13, CardCategory.EQUIPMENT, { equipSlot: 'weapon' })
    check('晖云：闪/无懈不可直接使用，杀与装备牌可作为可用牌',
        !canHuiyunUse(negate) && !canHuiyunUse(dodge) && canHuiyunUse(slash) && canHuiyunUse(equip),
        { negate: canHuiyunUse(negate), dodge: canHuiyunUse(dodge), slash: canHuiyunUse(slash), equip: canHuiyunUse(equip) })

    const s = prep(['huban', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99506)
    const hb = s.generals[0]
    const equipCard = card('hy-equip-weapon', 'crossbow', CardSuit.CLUB, 13, CardCategory.EQUIPMENT, { equipSlot: 'weapon' })
    hb.equip = { weapon: equipCard } as any
    hb.hand = [card('hy-hand-peach', BasicCardName.PEACH, CardSuit.HEART, 2)]
    s.generals[3].hand = [card('hy-show-spade', BasicCardName.ATTACK, CardSuit.SPADE, 9)]
    const useRes: any = handleUseSkill(s, AI_PLAYER_ID, {
        skillId: 'huban_huiyun', targetIndices: [3], cardIds: [equipCard.id],
    } as any)
    check('晖云引擎：装备区牌可以作为【火攻】素材使用（不再只查手牌）',
        !useRes || !useRes.error,
        useRes)
    check('晖云引擎：装备区素材被卸下并进入火攻结算（日志记录晖云）',
        !hb.equip.weapon && s.log.some((l: any) => String(l).includes('晖云') || (l?.text ?? '').includes('晖云')),
        { equip: hb.equip.weapon, logs: s.log.slice(-4) })
}

// ── 胡班 AI：对队友优先使用展示牌/手牌做汰换；目标自己按可用性决定使用或放弃；单牌也能对队友报价 ──
{
    const s = prep(['huban', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99507)
    const hb = s.generals[0]
    const ally = s.generals[1]
    hb.hand = [card('hy-ai-card', BasicCardName.ATTACK, CardSuit.SPADE, 5)]
    ally.hand = [card('hy-ai-shown', BasicCardName.ATTACK, CardSuit.SPADE, 8)]

    const pAlly: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'huban_huiyun', huban_huiyun_targetIndex: 1, huban_huiyun_shownCardId: 'hy-ai-shown',
        options: [{ action: 'shown' }, { action: 'hand' }, { action: 'draw' }],
    } as any, 0, pAlly)
    check('晖云选项 AI：对队友优先令其使用展示牌再重铸胡班手牌', pAlly.action === 'shown', pAlly)

    const pUseDecline: any = {}
    const fullHp = s.generals[1].hp
    s.generals[1].hand = [card('hy-ai-peach', BasicCardName.PEACH, CardSuit.HEART, 2)]
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'huban_huiyun_use', huban_huiyun_ownerIndex: 0,
        candidateCardIds: ['hy-ai-peach'],
    } as any, 1, pUseDecline)
    check('晖云目标 AI：满血只有【桃】时选择放弃使用选项（不白交牌）',
        pUseDecline.action === 'decline' && !pUseDecline.cardIds && fullHp === s.generals[1].hp,
        pUseDecline)

    const sOffer = prep(['huban', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99508)
    const hbO = sOffer.generals[0]
    hbO.hand = [card('hy-offer-peach', BasicCardName.PEACH, CardSuit.HEART, 2)]
    sOffer.generals[1].hand = [card('hy-offer-ally', BasicCardName.ATTACK, CardSuit.SPADE, 9)]
    sOffer.generals[2].hand = [card('hy-offer-ally2', BasicCardName.DODGE, CardSuit.HEART, 2)]
    sOffer.generals[3].hand = [card('hy-offer-foe', BasicCardName.DODGE, CardSuit.HEART, 3)]
    aiPlayOne(sOffer, AI_PLAYER_ID)
    check('晖云报价 AI：只有一张素材牌时也会对卡手队友报价（对队友/自己可用火攻做汰换）',
        sOffer.pendingResponseQueue.length > 0 || sOffer.log.some((l: any) =>
            String(l).includes('晖云') || (l?.text ?? '').includes('晖云')),
        { pending: sOffer.pendingResponseQueue.map((p: any) => p.context?.skillId ?? p.type), logs: sOffer.log.slice(-5) })
}

// ── 晖云人工选目标：目标角色使用【杀】/单体锦囊时由使用者本人选目标，不再由引擎按阵营自动挑 ──
{
    const s = prep(['huban', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99509)
    const user = s.generals[1]
    const slash = card('hy-use-slash', BasicCardName.ATTACK, CardSuit.SPADE, 9)
    user.hand = [slash]
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: 1,
        context: {
            skillId: 'huban_huiyun_use', skillName: '晖云', candidateCardIds: [slash.id],
            huban_huiyun_ownerIndex: 0, huban_huiyun_shownCardId: '',
        },
    }] as any
    handleRespond(s, AI_PLAYER_ID, { cardIds: [slash.id] } as any)
    const hyTargetPending = findPending(s, 'huban_huiyun_use_target')
    check('晖云人工选目标：目标角色选择使用【杀】时弹出人工选目标窗口（不引擎自动切目标）',
        !!hyTargetPending && hyTargetPending.targetGeneralIndex === 1
        && (hyTargetPending.context?.candidateIndices ?? []).length > 0
        && user.hand.some((c: any) => c.id === slash.id),
        { pending: hyTargetPending?.context?.skillId, hand: user.hand.map((c: any) => c.id) })
    const hyChoose = (hyTargetPending?.context?.candidateIndices ?? [])[0]
    const hyUseRes: any = handleRespond(s, AI_PLAYER_ID, { targetIndex: hyChoose } as any)
    check('晖云人工选目标：选定目标后按所选角色使用该牌并记入日志',
        hyChoose !== undefined && s.log.some((l: any) => String(l?.text ?? l).includes('晖云】使用了'))
        && !user.hand.some((c: any) => c.id === slash.id),
        { res: hyUseRes, hand: user.hand.map((c: any) => c.id), logs: s.log.slice(-5), queue: s.pendingResponseQueue.map((p: any) => p.context?.skillId) })

    s.generals[4].hp = 3
    s.generals[3].hp = 1
    const pUseTgt: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'huban_huiyun_use_target', huban_huiyun_use_card: slash.id,
        candidateIndices: [1, 3, 4],
    } as any, 1, pUseTgt)
    check('晖云选目标 AI：使用输出牌时优先选择残血敌人', pUseTgt.targetIndex === 3, pUseTgt)
}

// ── 来莺儿·沙舞：「弃两张」的选牌询问必须插在目标的【闪】询问之前（4913 冷臂 4 次「请选择两张手牌」）──
{
    const s = prep(['laiyinger', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99506)
    const ly = s.generals[0]
    ly.hand = [
        card('sw2-a', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('sw2-b', BasicCardName.ATTACK, CardSuit.SPADE, 8),
    ]
    // 目标对这张【杀】的【闪】询问已排在队里（原来的 push 会把选牌排在它后面，手牌先用掉一张就只剩 1 张）
    s.pendingResponseQueue = [
        {
            type: ResponseType.SKILL_ACTIVATE_CONFIRM, targetGeneralIndex: 0,
            context: {
                skillId: 'laiyinger_shawu_ask', skillName: '☆沙舞',
                laiyinger_shawu_target: 3, laiyinger_shawu_remaining: [],
                options: [{ action: 'cards', label: '弃置两张手牌，造成1点伤害' }],
            },
        },
        { type: ResponseType.DODGE, targetGeneralIndex: 3, context: {} },
    ] as any
    handleRespond(s, AI_PLAYER_ID, { action: 'cards' } as any)
    const swPick2 = findPending(s, 'laiyinger_shawu_pick')
    check('沙舞：选「弃两张」后的选牌询问插队首（排在目标【闪】询问之前）',
        !!swPick2 && s.pendingResponseQueue[0] === swPick2
        && s.pendingResponseQueue[1]?.type === ResponseType.DODGE,
        { queue: s.pendingResponseQueue.map((p: any) => p.type + '/' + (p.context?.skillId ?? '')) })
    // 手牌已不足两张（付不出「弃两张」）：静默撤下询问，不报「请选择两张手牌」触发强制跳过
    ly.hand = [ly.hand[0]]
    const rDrop: any = handleRespond(s, AI_PLAYER_ID, {} as any)
    check('沙舞：手牌不足两张时选牌询问静默撤下（不返回错误）',
        !(rDrop && 'error' in rDrop) && !findPending(s, 'laiyinger_shawu_pick'),
        { res: rDrop, queue: s.pendingResponseQueue.map((p: any) => p.type + '/' + (p.context?.skillId ?? '')) })
}

finishChecks('第四十五批')