/**
 * 乱斗池非族系第二十五批·菜刀/多刀主题（曹髦 / 曹轶 / 董承）
 * 攻略规则见 docs/handbook/generals/ 对应武将卡（攻略整理小节：caomao、caoyi、dongcheng）。
 */
import { BasicCardName, CardCategory, CardSuit, EquipSlot, EquipmentCardName, Faction, ResponseType, TrickCardName, TrickType, TurnPhase } from 'sgsoffline-shared'
import { handleRespond } from '../../src/engine/game-actions'
import { triggerFensi } from '../../src/engine/game-actions/skill-hooks'
import { respondChooseTarget, respondSkillPickCard, respondSkillActivateConfirm, respondSkillInteractions } from '../../src/engine/ai-respond-branches'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { pickDongchengChengzhaoTarget } from '../../src/engine/turn-finish'
import { buildMatch as build, card, check, findPending, finishChecks } from '../harness'

console.log('[乱斗池非族系第二十五批·菜刀/多刀主题（曹髦/曹轶/董承）]')

function prep(aiIds: string[], enemyIds: string[], seed: number) {
    const s = build(enemyIds, aiIds, seed)
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = seed
    s.roundSerial = 1
    s.pendingResponseQueue = []
    s.discard = []
    s.log = []
    for (const g of s.generals) { g.hp = g.maxHp; g.hand = []; g.usedLimitedSkills = [] }
    return s
}

// ── 曹髦·忿肆：改为真正询问目标（含自己）；2 血未用决讨时 AI 主动打自己压 1 血开限定技 ──
{
    const s = prep(['caomao', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 9611)
    const cm = s.generals[0]
    cm.hp = 2
    triggerFensi(s, cm)
    const ask = findPending(s, 'caomao_fensi') as any
    check('忿肆：准备阶段弹出选目标窗口，候选包含自己（体力不小于自己即可）',
        !!ask && ((ask.context?.candidateIndices as number[]) ?? []).includes(0)
        && ((ask.context?.candidateIndices as number[]) ?? []).includes(3), ask?.context ?? null)
    const selfPick: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'caomao_fensi', candidateIndices: ask?.context?.candidateIndices ?? [0, 3, 4, 5],
        caomao_fensi_owner: 0,
    } as any, 0, selfPick)
    check('忿肆 AI：2 血且未用决讨时选自己，压到 1 血准备开大', selfPick.targetIndex === 0, selfPick)
    handleRespond(s, cm.playerId, { targetIndex: 0 } as any)
    check('忿肆：选择自己后只受 1 点伤害，不触发反杀',
        cm.hp === 1 && !s.pendingResponseQueue.some((p: any) => p.type === ResponseType.DODGE),
        { hp: cm.hp, queue: s.pendingResponseQueue.map((p: any) => p.type) })

    const s2 = prep(['caomao', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 9612)
    const cm2 = s2.generals[0]
    cm2.hp = 2
    cm2.usedLimitedSkills = ['caomao_juetao']
    const foePick: any = {}
    respondChooseTarget(s2, AI_PLAYER_ID, {
        skillId: 'caomao_fensi', candidateIndices: [0, 3, 4, 5], caomao_fensi_owner: 0,
    } as any, 0, foePick)
    check('忿肆 AI：决讨已用时改为打体力最高的敌人，不再无意义卖血', foePick.targetIndex !== 0, foePick)
}

// ── 曹髦·潜龙：只拿有用牌不必拿满；1 血且决讨未用时把可用牌控到牌堆底末尾 ──
{
    const s = prep(['caomao', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 9613)
    const cm = s.generals[0]
    cm.hp = 1
    cm.usedLimitedSkills = []
    const cards = [
        card('ql-peach', BasicCardName.PEACH, CardSuit.HEART, 4),
        card('ql-atk', BasicCardName.ATTACK, CardSuit.SPADE, 8),
        card('ql-light', TrickCardName.LIGHTNING, CardSuit.SPADE, 1, CardCategory.TRICK, { trickType: TrickType.DELAYED }),
    ] as any
    const payload: any = {}
    respondSkillInteractions(s, AI_PLAYER_ID, { type: ResponseType.SKILL_GUANXING_ARRANGE, targetGeneralIndex: 0 } as any, {
        mode: 'qianlong', guanxingCards: cards, caomao_qianlong_max: 1,
    } as any, 0, payload, [], {})
    check('潜龙 AI：至多拿 1 张时只拿保留价值高的桃，不拿低价值牌，且能控底',
        (payload.topCardIds ?? []).length === 1 && payload.topCardIds[0] === 'ql-peach'
        && (payload.bottomCardIds ?? []).length === 2, payload)
    check('潜龙 AI：1 血且决讨未用时把可用的杀排在牌堆底末尾（决讨 pop 先取可用牌）',
        (payload.bottomCardIds ?? [])[payload.bottomCardIds.length - 1] === 'ql-atk', payload.bottomCardIds)
}

// ── 曹轶·蜜饴：能击杀 1 血敌人先伤害；否则给受伤队友回血；寅君只打敌方且残血不浪费 ──
{
    const s = prep(['caoyi', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 9614)
    s.generals[3].hp = 1
    const killOut: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'caoyi_miyi',
        options: [{ action: 'miyi_heal' }, { action: 'miyi_damage' }, { action: 'decline' }],
        targetCandidates: [0, 1, 2, 3, 4, 5],
    } as any, 0, killOut)
    check('蜜饴 AI：有 1 血敌人时先选伤害，击杀后结束阶段不再被回血',
        killOut.action === 'miyi_damage' && (killOut.targetIndices ?? []).includes(3), killOut)

    const s2 = prep(['caoyi', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 9615)
    s2.generals[1].hp = 2
    const healOut: any = {}
    respondSkillActivateConfirm(s2, AI_PLAYER_ID, {
        skillId: 'caoyi_miyi',
        options: [{ action: 'miyi_heal' }, { action: 'miyi_damage' }, { action: 'decline' }],
        targetCandidates: [0, 1, 2, 3, 4, 5],
    } as any, 0, healOut)
    check('蜜饴 AI：无残血敌人可击杀时给受伤队友回血（只选能承受结束伤害的 hp>1 队友）',
        healOut.action === 'miyi_heal' && (healOut.targetIndices ?? []).length === 1
        && healOut.targetIndices[0] === 1, healOut)

    const s3 = prep(['caoyi', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 9616)
    s3.generals[3].hp = 1
    const yjOut: any = {}
    respondSkillActivateConfirm(s3, AI_PLAYER_ID, {
        skillId: 'caoyi_yinjun', caoyi_yinjun_owner: 0, caoyi_yinjun_target: 3,
    } as any, 0, yjOut)
    check('寅君 AI：追加杀打敌方残血目标时确认', yjOut.action === 'confirm', yjOut)
    const allyOut: any = {}
    respondSkillActivateConfirm(s3, AI_PLAYER_ID, {
        skillId: 'caoyi_yinjun', caoyi_yinjun_owner: 0, caoyi_yinjun_target: 1,
    } as any, 0, allyOut)
    check('寅君 AI：目标为己方时不发动', allyOut.action !== 'confirm', allyOut)
    s3.generals[0].hp = 1
    s3.generals[3].hp = 3
    s3.generals[3].hand = [card('yj-h', BasicCardName.ATTACK, CardSuit.SPADE, 2)] as any
    const wasteOut: any = {}
    respondSkillActivateConfirm(s3, AI_PLAYER_ID, {
        skillId: 'caoyi_yinjun', caoyi_yinjun_owner: 0, caoyi_yinjun_target: 3,
    } as any, 0, yjOut)
    const wasteOut2: any = {}
    respondSkillActivateConfirm(s3, AI_PLAYER_ID, {
        skillId: 'caoyi_yinjun', caoyi_yinjun_owner: 0, caoyi_yinjun_target: 3,
    } as any, 0, wasteOut2)
    check('寅君 AI：自己 1 血时不把次数浪费在血厚且有手牌的敌人上', wasteOut2.action !== 'confirm', wasteOut2)
}

// ── 董承·承诏：目标优先敌方残血；手牌少不强拼；拼点用大点废牌不拿闪/桃/无懈 ──
{
    const s = prep(['dongcheng', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 9617)
    const dc = s.generals[0]
    s.generals[1].hand = [card('dc-ally', BasicCardName.ATTACK, CardSuit.SPADE, 2)] as any
    s.generals[3].hand = [card('dc-f1', BasicCardName.ATTACK, CardSuit.SPADE, 3)] as any
    s.generals[4].hand = [card('dc-f2', BasicCardName.ATTACK, CardSuit.SPADE, 4)] as any
    s.generals[4].hp = 1
    const target = pickDongchengChengzhaoTarget(s, dc)
    check('承诏选目标：优先残血敌方而不是手牌最少的队友/普通敌人',
        target?.i === 4, target ? { i: target.i, hp: target.g.hp } : null)

    dc.hand = [card('dc-h1', BasicCardName.ATTACK, CardSuit.SPADE, 5)] as any
    const lowHandOut: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, { skillId: 'dongcheng_chengzhao' } as any, 0, lowHandOut)
    check('承诏 AI：自己手牌少时不强行拼点（至少留一张）', lowHandOut.action !== 'confirm', lowHandOut)
    dc.hand = [card('dc-h2', BasicCardName.ATTACK, CardSuit.SPADE, 6), card('dc-h3', BasicCardName.ATTACK, CardSuit.CLUB, 7)] as any
    const okOut: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, { skillId: 'dongcheng_chengzhao' } as any, 0, okOut)
    check('承诏 AI：手牌充足时确认发动拼点', okOut.action === 'confirm', okOut)

    dc.hand = [
        card('dc-pk-dodge', BasicCardName.DODGE, CardSuit.HEART, 13),
        card('dc-pk-atk', BasicCardName.ATTACK, CardSuit.SPADE, 12),
        card('dc-pk-peach', BasicCardName.PEACH, CardSuit.DIAMOND, 13),
    ] as any
    ;(s as any).pindian = { skillId: 'dongcheng_chengzhao' }
    const pickPayload: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'pindian', mode: 'pindian', count: 1, candidateCardIds: dc.hand.map(c => c.id),
    } as any, 0, pickPayload)
    check('承诏拼点选牌：不拿闪/桃/无懈等关键防御，改用大点废牌【杀】',
        pickPayload.cardIds?.[0] === 'dc-pk-atk', pickPayload)

    // 两名残血敌人：有防具的目标降权，优先裸装无防御的残血
    const sArm = prep(['dongcheng', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 9618)
    const dcArm = sArm.generals[0]
    sArm.generals[3].hp = 1
    sArm.generals[3].hand = [card('dc-arm-f1', BasicCardName.ATTACK, CardSuit.SPADE, 3)]
    sArm.generals[3].equip.armor = card('dc-arm-eq', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
    sArm.generals[4].hp = 1
    sArm.generals[4].hand = [card('dc-arm-f2', BasicCardName.ATTACK, CardSuit.SPADE, 4)]
    const armTarget = pickDongchengChengzhaoTarget(sArm, dcArm)
    check('承诏选目标：残血有防具的敌人降权，优先裸装残血（4号位）',
        armTarget?.i === 4, armTarget ? { i: armTarget.i, hp: armTarget.g.hp } : null)

    // 已展示的是【杀】不是【闪】：不算明闪，不降权（承诏没有“明置牌”机制，不能用 revealedCardIds 非空当明闪）
    const sRev = prep(['dongcheng', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 9619)
    const dcRev = sRev.generals[0]
    const revSlash = card('cc-r-slash', BasicCardName.ATTACK, CardSuit.SPADE, 3)
    sRev.generals[3].hp = 1
    sRev.generals[3].hand = [revSlash]
    sRev.generals[3].revealedCardIds = [revSlash.id]
    sRev.generals[4].hp = 1
    sRev.generals[4].hand = [card('cc-r-slash2', BasicCardName.ATTACK, CardSuit.SPADE, 4)]
    const revTarget = pickDongchengChengzhaoTarget(sRev, dcRev)
    check('承诏选目标：已展示杀不等于明闪，不被降权（并列时取座次靠前的 3 号位）',
        revTarget?.i === 3, revTarget ? { i: revTarget.i, revealed: sRev.generals[3].revealedCardIds } : null)

    // 已明置的【闪】才算明闪：持明闪的残血敌人降权，优先另一名残血
    const sDodge = prep(['dongcheng', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 9620)
    const dcDodge = sDodge.generals[0]
    const revDodge = card('cc-r-dodge', BasicCardName.DODGE, CardSuit.HEART, 2)
    sDodge.generals[3].hp = 1
    sDodge.generals[3].hand = [revDodge]
    sDodge.generals[3].revealedCardIds = [revDodge.id]
    sDodge.generals[4].hp = 1
    sDodge.generals[4].hand = [card('cc-r-slash3', BasicCardName.ATTACK, CardSuit.SPADE, 4)]
    const dodgeTarget = pickDongchengChengzhaoTarget(sDodge, dcDodge)
    check('承诏选目标：已明置【闪】按明闪降权，优先无明闪的 4 号位',
        dodgeTarget?.i === 4, dodgeTarget ? { i: dodgeTarget.i } : null)
}

finishChecks('乱斗池非族系第二十五批·菜刀/多刀主题（曹髦/曹轶/董承）')