/**
 * 乱斗池人工选牌/选目标口径：凝准（凌烈）、仇讨（阎柔）、纵横（SP蒋干）、素俭（邓芝）。
 * 对照 generals.ts：移动场上的一张牌 / 弃置其一张牌 / 观看后获得并弃置 / 弃置至多等量张牌
 * 均须由发动者本人选择，不再由引擎按阵营或价值自动挑牌。
 */
import { BasicCardName, CardSuit, Faction, ResponseType, TurnPhase } from 'sgsoffline-shared'
import { handleRespond } from '../../src/engine/game-actions'
import { equipCardValue, respondChooseTarget, respondSkillPickCard } from '../../src/engine/ai-respond-branches'
import { keepValue } from '../../src/engine/ai-keep-context'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks } from '../harness'

console.log('[乱斗池人工选牌口径：凝准/仇讨/纵横/素俭]')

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
    s.attackUsedThisTurn = 0
    s.slashUsedThisTurn = 0
    s.deck = Array.from({ length: 20 }, (_, k) => card(`mp-deck-${k}`, BasicCardName.ATTACK, CardSuit.CLUB, (k % 13) + 1)) as any
    for (const g of s.generals) {
        g.hp = g.maxHp; g.hand = []; g.erCards = []; g.judgeZone = []
        g.chained = false; g.usedLimitedSkills = []; g.acquiredSkills = []
        g.kingdomOverride = undefined
        g.skillsUsedThisTurn = []
        ;(g as any).linglieNingzhunUsed = []
        ;(g as any).linglieNingzhunCount = 0
        ;(g as any).linglieNingzhunTurn = undefined
        ;(g as any).linglieNingzhunRange = 0
        ;(g as any).linglieShouhuPhaseKey = undefined
        ;(g as any).yanrouDamage = 0
        ;(g as any).yanrouDamageTurn = undefined
        ;(g as any).yanrouXiangxuUsed = false
    }
    return s
}

const armorCard = (id: string) => ({
    id, name: 'eight_trigrams', suit: CardSuit.SPADE, value: 2,
    category: 'equipment', equipSlot: 'armor',
}) as any
const weaponCard = (id: string) => ({
    id, name: 'qinggang_sword', suit: CardSuit.SPADE, value: 6,
    category: 'equipment', equipSlot: 'weapon',
}) as any

// ── 凝准（凌烈）：选项 3 必须走来源/去向/牌的人工窗口 ──
{
    const s = prep(['linglie', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9901)
    const ll = s.generals[0]
    const foe = s.generals[3]
    foe.equip.armor = armorCard('ll-armor')
    foe.equip.weapon = weaponCard('ll-weapon')
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM, targetGeneralIndex: 0,
        context: {
            skillId: 'linglie_ningzhun_option', skillName: '凝准',
            options: [{ action: '3', label: '移动场上的一张牌' }], linglie_ningzhun_owner: 0,
        },
    }] as any
    handleRespond(s, ll.playerId, { action: '3' } as any)
    const srcAsk: any = s.pendingResponseQueue[0]
    check('凝准：选“移动场上的一张牌”后不自动搬牌，先弹来源角色窗口且敌方装备仍在原位',
        srcAsk?.type === ResponseType.SKILL_CHOOSE_TARGET
            && srcAsk?.context?.skillId === 'linglie_ningzhun_src'
            && (srcAsk?.context?.candidateIndices ?? []).includes(3)
            && foe.equip.armor?.id === 'll-armor' && foe.equip.weapon?.id === 'll-weapon',
        { skill: srcAsk?.context?.skillId, armor: foe.equip.armor?.id, weapon: foe.equip.weapon?.id })

    // 非法来源被拒，询问留在队首
    const badSrc = handleRespond(s, ll.playerId, { targetIndex: 1 } as any) as any
    check('凝准：来源角色只能从有可移动牌的角色中选（空手空装备的友方被拒）',
        !!badSrc?.error && s.pendingResponseQueue[0] === srcAsk,
        { error: badSrc?.error })

    handleRespond(s, ll.playerId, { targetIndex: 3 } as any)
    const destAsk: any = s.pendingResponseQueue[0]
    check('凝准：来源选敌方后进入去向角色窗口（候选为能接收其牌的存活角色）',
        destAsk?.context?.skillId === 'linglie_ningzhun_dest'
            && destAsk?.context?.linglie_ningzhun_src === 3
            && (destAsk?.context?.candidateIndices ?? []).includes(0)
            && !(destAsk?.context?.candidateIndices ?? []).includes(3),
        destAsk?.context ?? null)
    handleRespond(s, ll.playerId, { targetIndex: 0 } as any)
    const cardAsk: any = s.pendingResponseQueue[0]
    check('凝准：去向选自己后进入具体牌窗口（敌方防具与武器都在候选）',
        cardAsk?.type === ResponseType.SKILL_PICK_CARD
            && cardAsk?.context?.skillId === 'linglie_ningzhun_card'
            && (cardAsk?.context?.candidateCardIds ?? []).includes('ll-armor')
            && (cardAsk?.context?.candidateCardIds ?? []).includes('ll-weapon'),
        cardAsk?.context ?? null)
    const badCard = handleRespond(s, ll.playerId, { cardIds: ['not-a-field-card'] } as any) as any
    check('凝准：具体牌只能选候选里的场上牌（非法牌被拒且不推进）',
        !!badCard?.error && s.pendingResponseQueue[0] === cardAsk,
        { error: badCard?.error })
    handleRespond(s, ll.playerId, { cardIds: ['ll-weapon'] } as any)
    check('凝准：按人工所选把敌方武器搬给自己，且本回合已执行选项 3',
        ll.equip.weapon?.id === 'll-weapon' && !foe.equip.weapon
            && (ll.linglieNingzhunUsed ?? []).includes('3')
            && foe.equip.armor?.id === 'll-armor',
        { selfWeapon: ll.equip.weapon?.id, foeWeapon: foe.equip.weapon?.id, used: ll.linglieNingzhunUsed })
}

// ── 凝准 AI：来源拆敌方、去向给自己、牌挑价值最高的装备 ──
{
    const s = prep(['linglie', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9902)
    const ll = s.generals[0]
    s.generals[3].equip.armor = armorCard('ll-ai-armor')
    s.generals[3].equip.weapon = weaponCard('ll-ai-weapon')
    s.generals[1].equip.armor = armorCard('ll-ally-armor')
    const srcPay: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, { skillId: 'linglie_ningzhun_src', candidateIndices: [1, 3] } as any, 0, srcPay)
    check('凝准 AI 来源：优先拆敌方装备（选敌人 3 号）而非搬友方装备',
        srcPay.targetIndex === 3, srcPay)
    const destPay: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'linglie_ningzhun_dest', candidateIndices: [0, 1, 2], linglie_ningzhun_src: 3,
    } as any, 0, destPay)
    check('凝准 AI 去向：拆敌方装备时优先收到自己身上（0 号）', destPay.targetIndex === 0, destPay)
    const cardPay: any = {}
    const cands = ['ll-ai-armor', 'll-ai-weapon']
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'linglie_ningzhun_card', candidateCardIds: cands, linglie_ningzhun_src: 3, linglie_ningzhun_dest: 0,
    } as any, 0, cardPay)
    const best = [...cands].sort((a, b) => {
        const ca = a === 'll-ai-armor' ? armorCard(a) : weaponCard(a)
        const cb = b === 'll-ai-armor' ? armorCard(b) : weaponCard(b)
        return equipCardValue(cb) - equipCardValue(ca)
    })[0]
    check('凝准 AI 选牌：拆敌方时挑价值最高的装备', (cardPay.cardIds ?? [])[0] === best, { picked: cardPay.cardIds, best })
    // 搬己方判定区时优先判定区牌、去向贴给敌方核心
    s.generals[1].judgeZone = [card('ll-judge', 'le_bu', CardSuit.SPADE, 6, 'trick' as any)] as any
    const destPay2: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'linglie_ningzhun_dest', candidateIndices: [3, 4], linglie_ningzhun_src: 1,
    } as any, 0, destPay2)
    check('凝准 AI 去向：搬己方判定牌时贴给敌方角色', [3, 4].includes(destPay2.targetIndex), destPay2)
    const cardPay2: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'linglie_ningzhun_card', candidateCardIds: ['ll-judge', 'll-ally-armor'],
        linglie_ningzhun_src: 1, linglie_ningzhun_dest: 3,
    } as any, 0, cardPay2)
    check('凝准 AI 选牌：搬己方场上牌时优先搬走判定区延时锦囊',
        (cardPay2.cardIds ?? [])[0] === 'll-judge', cardPay2)
}

// ── 仇讨（阎柔）：确认发动后由阎柔自己选弃置使用者哪张牌 ──
{
    const s = prep(['yanrou', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9903)
    const yr = s.generals[0]
    yr.hand = [
        card('ct-own-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('ct-own-dodge', BasicCardName.DODGE, CardSuit.HEART, 2),
    ] as any
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM, targetGeneralIndex: 0,
        context: {
            skillId: 'yanrou_choutao_ask', skillName: '仇讨',
            yanrou_choutao_user: 0, yanrou_choutao_self: true, yanrou_choutao_cardId: 'ct-own-slash',
        },
    }] as any
    handleRespond(s, yr.playerId, { action: 'confirm' } as any)
    const pickAsk: any = s.pendingResponseQueue[0]
    check('仇讨：确认后弹出由阎柔选择弃置自己哪张牌的窗口（不再自动弃第一张）',
        pickAsk?.type === ResponseType.SKILL_PICK_CARD
            && pickAsk?.context?.skillId === 'yanrou_choutao_pick'
            && (pickAsk?.context?.candidateCardIds ?? []).includes('ct-own-dodge')
            && yr.hand.length === 2,
        { skill: pickAsk?.context?.skillId, hand: yr.hand.map(c => c.id) })
    handleRespond(s, yr.playerId, { cardIds: ['ct-own-dodge'] } as any)
    check('仇讨：按阎柔所选弃掉【闪】并保留【杀】',
        !yr.hand.some(c => c.id === 'ct-own-dodge') && yr.hand.some(c => c.id === 'ct-own-slash'),
        yr.hand.map(c => c.id))

    // 敌方成为杀目标时，阎柔从敌方手牌里拆价值最高的一张（桃高于杀）
    const s2 = prep(['yanrou', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9904)
    const yr2 = s2.generals[0]
    s2.generals[3].hand = [
        card('ct-foe-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('ct-foe-peach', BasicCardName.PEACH, CardSuit.HEART, 3),
    ] as any
    s2.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM, targetGeneralIndex: 0,
        context: {
            skillId: 'yanrou_choutao_ask', skillName: '仇讨',
            yanrou_choutao_user: 3, yanrou_choutao_self: false, yanrou_choutao_cardId: 'ct-foe-slash',
        },
    }] as any
    handleRespond(s2, yr2.playerId, { action: 'confirm' } as any)
    const aiPick: any = {}
    respondSkillPickCard(s2, AI_PLAYER_ID, s2.pendingResponseQueue[0].context as any, 0, aiPick)
    check('仇讨 AI：敌方使用【杀】时优先拆其价值最高的牌（桃），而不是手牌第一张',
        (aiPick.cardIds ?? [])[0] === 'ct-foe-peach', aiPick)
}

// ── 纵横（SP蒋干）：获得与弃置都由蒋干本人选牌 ──
{
    const s = prep(['jianggan_sp', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9905)
    const jg = s.generals[0]
    s.generals[3].hand = [
        card('zg-src-peach', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('zg-src-slash', BasicCardName.ATTACK, CardSuit.SPADE, 8),
    ] as any
    s.generals[4].hand = [
        card('zg-other-basic', BasicCardName.ATTACK, CardSuit.CLUB, 9),
        card('zg-other-dodge', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('zg-other-irrelevant', BasicCardName.ATTACK, CardSuit.DIAMOND, 12),
    ] as any
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_CHOOSE_TARGET, targetGeneralIndex: 0,
        context: {
            skillId: 'jianggan_sp_zongheng', skillName: '纵横',
            candidateIndices: [3, 4], multi: true, maxPicks: 2,
        },
    }] as any
    handleRespond(s, jg.playerId, { targetIndices: [3, 4] } as any)
    const gainWhoAsk: any = s.pendingResponseQueue[0]
    handleRespond(s, jg.playerId, { targetIndices: [3] } as any)
    const gainAsk: any = s.pendingResponseQueue[0]
    check('纵横：选完获得对象后先弹蒋干亲自选牌的窗口（不再随机拿）',
        gainWhoAsk?.context?.skillId === 'jianggan_sp_zongheng_gain' && gainAsk?.context?.skillId === 'jianggan_sp_zongheng_gain_card'
            && (gainAsk?.context?.candidateCardIds ?? []).includes('zg-src-peach')
            && s.generals[3].hand.length === 2,
        { skill: gainAsk?.context?.skillId, hand: s.generals[3].hand.map(c => c.id) })
    const gainAi: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, gainAsk.context as any, 0, gainAi)
    check('纵横 AI 获得：从展示过的手牌里挑价值最高的一张（桃）',
        (gainAi.cardIds ?? [])[0] === 'zg-src-peach', gainAi)
    handleRespond(s, jg.playerId, { cardIds: ['zg-src-peach'] } as any)
    const discardCatAsk: any = s.pendingResponseQueue[0]
    const catCands = discardCatAsk?.context?.candidateCardIds ?? []
    check('纵横：获得后弹出弃置另一名角色同类别牌的窗口（可选，不自动弃）',
        discardCatAsk?.context?.skillId === 'jianggan_sp_zongheng_discard'
            && discardCatAsk?.context?.jianggan_sp_zongheng_attr === 'category'
            && catCands.includes('zg-other-basic') && catCands.includes('zg-other-irrelevant')
            && s.generals[4].hand.length === 3,
        { skill: discardCatAsk?.context?.skillId, cands: catCands })
    // 敌方另一名角色：AI 选价值最高的同类牌弃置
    const discardAi: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, discardCatAsk.context as any, 0, discardAi)
    const zgExpected = s.generals[4].hand
        .filter((c: any) => catCands.includes(c.id))
        .sort((a: any, b: any) => keepValue(b) - keepValue(a))[0]?.id
    check('纵横 AI 弃置：对敌方另一名角色选保留价值最高的同类别牌',
        (discardAi.cardIds ?? []).length === 1 && (discardAi.cardIds ?? [])[0] === zgExpected,
        { picked: discardAi.cardIds, expected: zgExpected })
    // 选择“不弃”时仍进入下一项窗口，手牌不变
    handleRespond(s, jg.playerId, { action: 'decline' } as any)
    const discardSuitAsk: any = s.pendingResponseQueue[0]
    check('纵横：空选/不弃本项后继续进入下一项（同花色）窗口，未自动弃牌',
        discardSuitAsk?.context?.skillId === 'jianggan_sp_zongheng_discard'
            && discardSuitAsk?.context?.jianggan_sp_zongheng_attr === 'suit'
            && s.generals[4].hand.length === 3,
        { skill: discardSuitAsk?.context?.skillId, attr: discardSuitAsk?.context?.jianggan_sp_zongheng_attr, hand: s.generals[4].hand.length })
    handleRespond(s, jg.playerId, { action: 'decline' } as any)
    // 同点数窗口无候选（桃 3 点无匹配）自动跳过
    check('纵横：无匹配项自动跳过，流程收束', s.pendingResponseQueue.length === 0, s.pendingResponseQueue.length)
    // 友方作为另一名角色时 AI 不拆队友牌
    const allyDiscard: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'jianggan_sp_zongheng_discard', jianggan_sp_zongheng_other: 1,
        candidateCardIds: ['zg-ally-card'],
    } as any, 0, allyDiscard)
    check('纵横 AI 弃置：另一名角色是友方时选择不弃', allyDiscard.action === 'decline', allyDiscard)
}

// ── 素俭（邓芝）：弃置目标至多等量牌须由邓芝本人选 ──
{
    const s = prep(['dengzhi', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9906)
    const dz = s.generals[0]
    s.generals[3].hand = [
        card('sj-high', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('sj-low', BasicCardName.DODGE, CardSuit.CLUB, 2),
    ] as any
    s.generals[3].equip.armor = armorCard('sj-armor')
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_CHOOSE_TARGET, targetGeneralIndex: 0,
        context: {
            skillId: 'dengzhi_sujian_target', skillName: '素俭',
            candidateIndices: [3], dengzhi_sujian_target_count: 1,
        },
    }] as any
    handleRespond(s, dz.playerId, { targetIndex: 3 } as any)
    const pickAsk: any = s.pendingResponseQueue[0]
    const cands = pickAsk?.context?.candidateCardIds ?? []
    check('素俭：目标角色选定后弹出邓芝选牌窗口（候选含目标手牌与装备，不按价值自动弃）',
        pickAsk?.type === ResponseType.SKILL_PICK_CARD
            && pickAsk?.context?.skillId === 'dengzhi_sujian_discard'
            && cands.includes('sj-high') && cands.includes('sj-armor')
            && s.generals[3].hand.length === 2,
        { skill: pickAsk?.context?.skillId, cands, hand: s.generals[3].hand.length })
    // 人工选高价值桃（旧实现会按价值自动弃【闪】）
    handleRespond(s, dz.playerId, { cardIds: ['sj-high'] } as any)
    check('素俭：按邓芝所选弃置目标的关键牌（桃），保留低价值【闪】',
        !s.generals[3].hand.some(c => c.id === 'sj-high')
            && s.generals[3].hand.some(c => c.id === 'sj-low')
            && s.discard.some(c => c.id === 'sj-high'),
        { hand: s.generals[3].hand.map(c => c.id), discard: s.discard.map(c => c.id) })
    // AI：对敌方目标选价值最高；对友方目标可不弃
    const aiEnemy: any = {}
    const sjCands = ['sj-high', 'sj-low', 'sj-armor']
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'dengzhi_sujian_discard', count: 1, dengzhi_sujian_targetIndex: 3,
        candidateCardIds: sjCands,
    } as any, 0, aiEnemy)
    const sjExpected = [...s.generals[3].hand, s.generals[3].equip.armor]
        .filter((c: any) => sjCands.includes(c.id))
        .sort((a: any, b: any) => keepValue(b) - keepValue(a))[0]?.id
    check('素俭 AI：对敌方目标优先拆保留价值最高的一张',
        (aiEnemy.cardIds ?? [])[0] === sjExpected,
        { picked: aiEnemy.cardIds, expected: sjExpected })
    const aiAlly: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'dengzhi_sujian_discard', count: 1, dengzhi_sujian_targetIndex: 1,
        candidateCardIds: ['sj-ally'],
    } as any, 0, aiAlly)
    check('素俭 AI：弃牌对象为友方时选择不弃（至多等量）', aiAlly.action === 'decline', aiAlly)
}

finishChecks('乱斗池人工选牌口径：凝准/仇讨/纵横/素俭')