/**
 * 乱斗池非族系第二十八批·菜刀/多刀主题（乐綝 / 凌操 / 凌烈）
 * 攻略规则见 docs/handbook/annotations/groups/{lechen,lingcao,linglie}.json。
 */
import { BasicCardName, CardSuit, EquipSlot, Faction, ResponseType, TurnPhase } from 'sgsoffline-shared'
import { handleRespond, handleUseSkill, syncCardState } from '../../src/engine/game-actions'
import { dealDamage, virtualCardRegistry } from '../../src/engine/game-actions/damage'
import { respondSkillInteractions, respondSkillActivateConfirm, respondChooseTarget, respondSkillPickCard } from '../../src/engine/ai-respond-branches'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'

console.log('[乱斗池非族系第二十八批·菜刀/多刀主题（乐綝/凌操/凌烈）]')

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
    for (const g of s.generals) {
        g.hp = g.maxHp; g.hand = []; g.erCards = []; g.judgeZone = []
        g.cardLossTurn = undefined; g.cardLossCount = 0
        g.linglieShouhuPhaseKey = undefined; g.linglieShouhuDistTargets = []; g.linglieShouhuOutRange = []
        g.linglieNingzhunRange = 0; g.linglieNingzhunUsed = []; g.linglieNingzhunCount = 0; g.linglieNingzhunTurn = undefined
    }
    return s
}

// ── 乐綝·破锐：AI 确认 / 选目标 / 弃牌与交牌选牌 ──
{
    const s = prep(['lechen', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9631)
    const lc = s.generals[0]
    lc.hand = [
        card('lc-dodge', BasicCardName.DODGE, CardSuit.HEART, 13),
        card('lc-peach', BasicCardName.PEACH, CardSuit.HEART, 12),
        card('lc-atk', BasicCardName.ATTACK, CardSuit.SPADE, 5),
    ] as any
    s.generals[3].cardLossTurn = s.turnSerial; s.generals[3].cardLossCount = 1
    s.generals[4].cardLossTurn = s.turnSerial; s.generals[4].cardLossCount = 3
    const pay: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'lechen_porui', lechen_porui_candidates: [3, 4],
    } as any, 0, pay)
    check('破锐 AI：有敌人本回合失去多张牌时确认发动', pay.action === 'confirm', pay)
    const allyOnly: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'lechen_porui', lechen_porui_candidates: [1],
    } as any, 0, allyOnly)
    check('破锐 AI：候选只有队友时放弃（不把杀打向队友）', allyOnly.action === 'decline', allyOnly)

    const target: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, { skillId: 'lechen_porui_target', candidateIndices: [3, 4] } as any, 0, target)
    check('破锐 AI：选本回合失去牌最多的敌人（失牌越多杀越多）', target.targetIndex === 4, target)

    const costPick: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'lechen_porui_cost', count: 1, candidateCardIds: lc.hand.map(c => c.id),
    } as any, 0, costPick)
    check('破锐 AI：弃牌成本优先小牌【杀】，保留闪/桃', costPick.cardIds?.[0] === 'lc-atk', costPick)

    lc.hand = [
        card('lc-g1', BasicCardName.ATTACK, CardSuit.CLUB, 4),
        card('lc-g2', BasicCardName.ATTACK, CardSuit.SPADE, 6),
        card('lc-g3', BasicCardName.PEACH, CardSuit.HEART, 9),
    ] as any
    const givePick: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'lechen_porui_give', count: 2, candidateCardIds: lc.hand.map(c => c.id),
    } as any, 0, givePick)
    check('破锐 AI：交牌时避开桃，优先交出最不值钱的两张【杀】',
        Array.isArray(givePick.cardIds) && givePick.cardIds.length === 2
            && !givePick.cardIds.includes('lc-g3'), givePick)
}

// ── 凌操·独锋：血线充裕两项齐选（多刀）；血线低只废栏保血并优先废+1马 ──
{
    const s = prep(['lingcao', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9632)
    const lc = s.generals[0]
    lc.hp = 4; lc.abolishedSlots = []
    const p1: any = { action: 'both' }
    const pending1: any = {
        type: ResponseType.SKILL_DUFENG_CHOICE, targetGeneralIndex: 0,
        context: {
            candidateSlots: [EquipSlot.WEAPON, EquipSlot.ARMOR, EquipSlot.PLUS_HORSE],
            options: [{ action: 'loseHp' }, { action: 'abolish' }, { action: 'both' }],
        },
    }
    respondSkillInteractions(s, AI_PLAYER_ID, pending1, pending1.context, 0, p1, [], {})
    check('独锋 AI：满血且装备栏未废时两项都执行，堆高 X 变身多刀', p1.action === 'both', p1)
    check('独锋 AI：废除栏位优先选最不重要的 +1 马', p1.slot === EquipSlot.PLUS_HORSE, p1)

    const p2: any = {}
    lc.hp = 2
    const pending2: any = {
        type: ResponseType.SKILL_DUFENG_CHOICE, targetGeneralIndex: 0,
        context: {
            candidateSlots: [EquipSlot.WEAPON, EquipSlot.ARMOR, EquipSlot.PLUS_HORSE],
            options: [{ action: 'loseHp' }, { action: 'abolish' }, { action: 'both' }],
        },
    }
    respondSkillInteractions(s, AI_PLAYER_ID, pending2, pending2.context, 0, p2, [], {})
    check('独锋 AI：低血线不再失血，只废除一个装备栏', p2.action === 'abolish' && p2.slot === EquipSlot.PLUS_HORSE, p2)
}

// ── 凌烈·凝准：AI 选项（有场牌先移动，否则+1攻击范围拉回狩虎目标） ──
{
    const s = prep(['linglie', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9633)
    const ll = s.generals[0]
    ll.hp = 4
    s.generals[3].equip.armor = { id: 'enemy-armor', name: 'eight_trigrams', suit: CardSuit.SPADE, value: 2, category: 'equipment' as any, equipSlot: EquipSlot.ARMOR } as any
    const optMove: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'linglie_ningzhun_option',
        options: [{ action: '1' }, { action: '2' }, { action: '3' }],
    } as any, 0, optMove)
    check('凝准 AI：敌方有防具/武器可拆时优先选“移动场上的一张牌”', optMove.action === '3', optMove)

    s.generals[3].equip.armor = undefined
    const optRange: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'linglie_ningzhun_option',
        options: [{ action: '1' }, { action: '2' }, { action: '3' }],
    } as any, 0, optRange)
    check('凝准 AI：场上无牌可搬时选攻击范围+1，尝试把狩虎目标拉回范围', optRange.action === '2', optRange)

    // 直接执行凝准的移动选项：敌方防具应搬给我方，而不是随便塞给任意角色
    s.generals[3].equip.armor = { id: 'enemy-armor2', name: 'eight_trigrams', suit: CardSuit.SPADE, value: 2, category: 'equipment' as any, equipSlot: EquipSlot.ARMOR } as any
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM, targetGeneralIndex: 0,
        context: { skillId: 'linglie_ningzhun_option', skillName: '凝准', options: [{ action: '3', label: '移动场上的牌' }], linglie_ningzhun_owner: 0 },
    } as any]
    handleRespond(s, ll.playerId, { action: '3' } as any)
    // 现行为人工选牌窗口：先选来源、再选去向、再选具体牌，不再由引擎直接搬走
    const srcAsk: any = s.pendingResponseQueue[0]
    handleRespond(s, ll.playerId, { targetIndex: 3 } as any)
    const destAsk: any = s.pendingResponseQueue[0]
    handleRespond(s, ll.playerId, { targetIndex: 0 } as any)
    const cardAsk: any = s.pendingResponseQueue[0]
    handleRespond(s, ll.playerId, { cardIds: ['enemy-armor2'] } as any)
    const ownerGotArmor = [0, 1, 2].some(i => s.generals[i].equip.armor?.id === 'enemy-armor2')
    check('凝准：移动场上的一张牌走来源/去向/选牌窗口，手动把敌方防具搬给己方（拆敌装）',
        srcAsk?.context?.skillId === 'linglie_ningzhun_src'
            && destAsk?.context?.skillId === 'linglie_ningzhun_dest'
            && cardAsk?.context?.skillId === 'linglie_ningzhun_card'
            && !s.generals[3].equip.armor && ownerGotArmor,
        { src: srcAsk?.context?.skillId, dest: destAsk?.context?.skillId, card: cardAsk?.context?.skillId,
            enemy: s.generals[3].equip.armor?.id, allies: [0, 1, 2].map(i => s.generals[i].equip.armor?.id) })
}

// ── 凌烈·狩虎：目标进攻击范围外时记入可刷新名单；+1 范围后狩虎复原 ──
{
    const s = prep(['linglie', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9634)
    const ll = s.generals[0]
    ll.hp = 4
    ll.hand = []
    // 人类视角夹具：把 linglie 放到 human 位更便于 handleUseSkill
    const s2 = build(['linglie', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9635)
    s2.turnSerial = 1; s2.roundSerial = 1; s2.turnPhase = TurnPhase.ACTION; s2.activeGeneralIndex = 3
    s2.deck = Array.from({ length: 20 }, (_, k) => card('ll-s' + k, BasicCardName.ATTACK, CardSuit.HEART, (k % 13) + 1)) as any
    const ll2 = s2.generals[3]
    ll2.hp = 4; ll2.hand = []; ll2.linglieShouhuPhaseKey = undefined
    s2.generals[4].hand = []; s2.generals[4].hp = 4
    s2.pendingResponseQueue = []
    const res = handleUseSkill(s2, HUMAN_PLAYER_ID, { skillId: 'linglie_shouhu', targetIndices: [4] } as any)
    s2.pendingResponseQueue = []
    const out = ll2.linglieShouhuOutRange ?? []
    check('狩虎：使用后对目标距离+1；目标若因此超出攻击范围，记入可刷新名单（含该目标）',
        !(res && 'error' in res) && out.includes(4), { res, out })
    // 凝准 +1 攻击范围，再同步牌区状态触发“进入范围 → 狩虎视为未发动”
    s2.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM, targetGeneralIndex: 3,
        context: { skillId: 'linglie_ningzhun_option', skillName: '凝准', options: [{ action: '2', label: '攻击范围+1' }], linglie_ningzhun_owner: 3 },
    } as any]
    handleRespond(s2, ll2.playerId, { action: '2' } as any)
    syncCardState(s2)
    check('凝准 +1 攻击范围使目标重新进入范围后，狩虎视为未发动过可再次发动',
        ll2.linglieNingzhunRange === 1 && !ll2.linglieShouhuPhaseKey,
        { range: ll2.linglieNingzhunRange, phaseKey: ll2.linglieShouhuPhaseKey })
}

// ── 凌烈·狩虎：目标因此进入濒死时摸体力上限数张牌，且这些牌使用无次数限制 ──
{
    const s = prep(['linglie', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9636)
    const ll = s.generals[0]
    ll.hp = 4; ll.hand = []
    const victim = s.generals[3]
    victim.hp = 1; victim.alive = true
    s.deck = Array.from({ length: 12 }, (_, k) => card(`ll-d${k}`, BasicCardName.ATTACK, CardSuit.HEART, (k % 13) + 1)) as any
    const vc: any = {
        id: 'shouhu-vc', suit: CardSuit.NONE, value: 1, category: 'basic' as any,
        name: BasicCardName.ATTACK, virtual: true,
    }
    vc.__linglieShouhuOwner = 0
    virtualCardRegistry.set(vc.id, vc)
    dealDamage(s, ll, victim, 1, vc.id, { fromSlash: true })
    check('狩虎：目标因此进入濒死时凌烈摸体力上限（4）张牌',
        ll.hand.length === 4, ll.hand.length)
    check('狩虎：濒死摸到的牌均标记为使用无次数限制',
        ll.hand.length > 0 && ll.hand.every(c => (c as any).linglieFreeUse === true),
        ll.hand.map(c => (c as any).linglieFreeUse))
}

finishChecks('乱斗池非族系第二十八批·菜刀/多刀主题（乐綝/凌操/凌烈）')