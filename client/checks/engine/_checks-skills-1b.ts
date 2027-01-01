/**
 * 单机引擎回归检查：npm run check --workspace=client
 * 全部用例使用固定随机种子，失败时退出码非 0。
 */
import { Faction, SeatRole, TurnPhase, CardSuit, CardCategory, BasicCardName, TrickCardName, TrickType, EquipSlot, EquipmentCardName, ResponseType } from 'sgsoffline-shared'
import { pendingCtx } from '../../src/engine/pending-context'
import { toClientView } from '../../src/engine/game-state'
import { getGeneralById } from '../../src/engine/generals'
import { dealDamage, handleRespond, handleUseCard, handleUseSkill, negateWindowTimeout, loseHp, performSkillJudge, triggerJueTu } from '../../src/engine/game-actions'
import { HUMAN_PLAYER_ID, AI_PLAYER_ID } from '../../src/engine/local-match'
import { finishTurn, handleDiscard, handleEndTurn, runTurnStart, enterDiscardPhaseOrSkip, beginActionPhase } from '../../src/engine/turn-manager'
import { processNextJudge } from '../../src/engine/turn-judge-phase'
import { currentPhaseKey } from '../../src/engine/game-actions/base'
import { generalHasSkill, skillBlockedReason } from '../../src/engine/skill-state'
import { runCardGainHooks } from '../../src/engine/game-actions/card-gain-hooks'
import { runSelfPlayGame } from '../../src/engine/selfplay'
import { aiAct, aiRespond, keepValueInContext } from '../../src/engine/local-ai'
import { atLeastOneChance, expectedSlashes, KEY_CARD_COUNTS } from '../../src/engine/deck-meta'
import { dodgeHoldValue } from '../../src/engine/ai-forecast'
import { duplicateKeepDelta, keepTieBreak, skillKeepDelta } from '../../src/engine/ai-keep'
import { loadPatchBank } from '../../src/engine/ai-variant'
import { activeAbility, healthState, identityValue, passiveAbility, tauntPresetOf, tauntScore, tauntVector } from '../../src/engine/ai-taunt'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'

console.log('[巧说与纵适（界简雍）]')
{
    const s = build(['jianyong', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 103)
    const jy = s.generals[3]
    const foe = s.generals[0]
    jy.hand = [card('qs1', BasicCardName.ATTACK, CardSuit.SPADE, 13)]
    foe.hand = [card('qs2', BasicCardName.PEACH, CardSuit.HEART, 2)]
    s.deck = [card('qsd1', BasicCardName.PEACH, CardSuit.CLUB, 5)]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 5
    const qsRes = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'jianyong_qiaoshuo', targetIndices: [0],
    } as any)
    check('巧说可以发动', !(qsRes && 'error' in qsRes), qsRes)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['qs1'] } as any)
    handleRespond(s, AI_PLAYER_ID, { cardIds: ['qs2'] } as any)
    check('巧说拼点赢后进入生效状态', jy.qiaoshuoWin === true, jy.qiaoshuoWin)
    check('纵适：拼点赢后弹出可选择发动的确认窗口', !!findPending(s, 'jianyong_zongshi_confirm'), s.pendingResponseQueue.length)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('纵适获得点数较小的拼点牌', jy.hand.some(c => c.id === 'qs2'), jy.hand.map(c => c.id))
    jy.hand = [card('qs-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    jy.qiaoshuoWin = true
    const slashRes = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'qs-slash', targetIndices: [4, 2] } as any)
    check('巧说赢后【杀】可以增加一个目标', !(slashRes && 'error' in slashRes), slashRes)
}

{
    const s = build(['jianyong', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 104)
    const jy = s.generals[3]
    const foe = s.generals[0]
    jy.hand = [card('ql1', BasicCardName.PEACH, CardSuit.HEART, 2)]
    foe.hand = [card('ql2', BasicCardName.ATTACK, CardSuit.SPADE, 13)]
    s.deck = [card('qld1', BasicCardName.PEACH, CardSuit.CLUB, 5)]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 5
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'jianyong_qiaoshuo', targetIndices: [0] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['ql1'] } as any)
    handleRespond(s, AI_PLAYER_ID, { cardIds: ['ql2'] } as any)
    check('巧说没赢后本回合不能使用锦囊牌',
        jy.cannotUseTrickTurn !== undefined, jy.cannotUseTrickTurn)
    check('纵适：拼点没赢后弹出可选择收回的确认窗口', !!findPending(s, 'jianyong_zongshi_confirm'), s.pendingResponseQueue.length)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('纵适没赢收回自己的拼点牌', jy.hand.some(c => c.id === 'ql1'), jy.hand.map(c => c.id))
    jy.hand.push(card('ql-trick', TrickCardName.DRAW_TWO, CardSuit.SPADE, 7, CardCategory.TRICK, { trickType: 'instant' }))
    const trickRes = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'ql-trick', targetIndices: [] } as any)
    check('巧说没赢时锦囊被拒绝', !!(trickRes && 'error' in trickRes), trickRes)
}

console.log('[巧说·增加目标]')
{
    const s = build(['jianyong', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 105)
    const jy = s.generals[3]
    jy.hand = [card('et1', TrickCardName.DISMANTLE, CardSuit.SPADE, 7, CardCategory.TRICK, { trickType: 'instant' })]
    jy.qiaoshuoWin = true
    s.generals[4].hand = [card('et2', BasicCardName.PEACH, CardSuit.HEART, 3)]
    s.generals[2].hand = [card('et3', BasicCardName.PEACH, CardSuit.CLUB, 4)]
    s.deck = [card('etd', BasicCardName.PEACH, CardSuit.CLUB, 5)]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    const etRes = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'et1', targetIndices: [4, 2] } as any)
    check('巧说赢后单个目标锦囊可以增加一个目标', !(etRes && 'error' in etRes), etRes)
}

console.log('[群体锦囊取消目标]')
{
    const s = build(['sunquan', 'huatuo', 'caocao'], ['guojia', 'zhenji', 'xiahoudun'], 106)
    const user = s.generals[3]
    user.hand = [card('aoe1', TrickCardName.BARBARIANS, CardSuit.SPADE, 7, CardCategory.TRICK, { trickType: 'instant' })]
    s.deck = [card('aoed', BasicCardName.PEACH, CardSuit.CLUB, 5)]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    handleUseCard(s, HUMAN_PLAYER_ID, {
        cardId: 'aoe1', targetIndices: [], extra: { excludeTargetIndices: [0] },
    } as any)
    const aoeTargets = s.pendingResponseQueue
        .filter(p => p.type === ResponseType.AOE_ATTACK)
        .map(p => p.targetGeneralIndex)
    check('群体锦囊可以取消一个目标', aoeTargets.length > 0 && !aoeTargets.includes(0), aoeTargets)
}

console.log('[屯储与视为使用杀]')
{
    const setup = (withLiang: boolean) => {
        const s = build(['lisu', 'sunquan', 'huatuo'], ['lifeng', 'zhenji', 'xiahoudun'], 75)
        const lf = s.generals[0]
        lf.liangCards = withLiang ? [card('liang1', BasicCardName.PEACH, CardSuit.HEART, 3)] : []
        // 座位 0 与座位 5 相邻，距离 1，处于李丰的攻击范围内
        s.generals[5].hand = [card('vd2', BasicCardName.DODGE, CardSuit.HEART, 2)]
        s.deck = [card('vd1', BasicCardName.DODGE, CardSuit.HEART, 2)]
        // 由李丰（座位 0）视为使用【杀】：走 useVirtualSlash 的判据
        s.pendingResponseQueue = [{
            type: ResponseType.SKILL_CHOOSE_TARGET,
            targetGeneralIndex: 0,
            context: { skillId: 'liubei_jie_rende_slash', skillName: '仁德', candidateIndices: [5] },
        }]
        handleRespond(s, AI_PLAYER_ID, { targetIndex: 5 } as any)
        return s
    }
    const withLiang = setup(true)
    check('有“粮”时视为使用的杀正常结算',
        withLiang.pendingResponseQueue.some(p => p.type === ResponseType.DODGE), queue(withLiang))
    const noLiang = setup(false)
    check('没有“粮”时视为使用的杀正常结算',
        noLiang.pendingResponseQueue.some(p => p.type === ResponseType.DODGE), queue(noLiang))
}

console.log('[清正 AI]')
{
    // 候选只有队友时，规则 AI 应放弃而不是留下空负载（旧实现会让这一步无进展）
    const s = build(['caocao_jie', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 76)
    s.generals[0].hand = [card('qz1', BasicCardName.PEACH, CardSuit.HEART, 4)]
    s.generals[1].hand = [card('qz2', BasicCardName.DODGE, CardSuit.CLUB, 5)]
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: 0,
        context: { skillId: 'caocao_jie_qingzheng', skillName: '清正', candidateIndices: [1] },
    }]
    aiRespond(s, AI_PLAYER_ID)
    check('清正没有敌方目标时 AI 放弃并移除询问', s.pendingResponseQueue.length === 0, queue(s))
}

{
    // 候选里有敌方时仍应正常选人
    const s = build(['caocao_jie', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 77)
    s.generals[0].hand = [card('qz1', BasicCardName.PEACH, CardSuit.HEART, 4)]
    s.generals[3].hand = [card('qz2', BasicCardName.DODGE, CardSuit.CLUB, 5)]
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: 0,
        context: { skillId: 'caocao_jie_qingzheng', skillName: '清正', candidateIndices: [1, 3] },
    }]
    aiRespond(s, AI_PLAYER_ID)
    const head = s.pendingResponseQueue[0]
    check('清正有敌方目标时 AI 选择敌方',
        head?.type === ResponseType.SKILL_ACTIVATE_CONFIRM
        && pendingCtx(head).caocao_jie_qingzheng_targetIndex === 3, queue(s))
}

console.log('[利熏与馈珠]')
{
    // 利熏①：受到伤害时防止此伤害，并获得等量的“珠”
    const s = build(['sunquan', 'huatuo', 'caocao'], ['lisu', 'zhenji', 'xiahoudun'], 78)
    const lisu = s.generals[0]
    const dw = s.generals[3]
    const hpBefore = lisu.hp
    dealDamage(s, dw, lisu, 2)
    check('利熏防止伤害并获得等量“珠”',
        lisu.hp === hpBefore && (lisu.pearlMarks ?? 0) === 2,
        `hp=${lisu.hp} marks=${lisu.pearlMarks}`)
}

{
    // 利熏②：判定点数小于“珠”数时，弃牌后失去差额体力
    const s = build(['sunquan', 'huatuo', 'caocao'], ['lisu', 'zhenji', 'xiahoudun'], 79)
    const lisu = s.generals[0]
    lisu.pearlMarks = 3
    lisu.hp = 4
    lisu.hand = [
        card('lx1', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('lx2', BasicCardName.PEACH, CardSuit.HEART, 4),
    ]
    s.deck = [card('lxj', BasicCardName.DODGE, CardSuit.CLUB, 2)]
    performSkillJudge(s, lisu, 'lixun', '利熏', {})
    const lxPick = findPending(s, 'lisu_lixun_discard')
    check('利熏判定点数小于“珠”数时询问弃牌', !!lxPick, queue(s))
    if (lxPick) {
        handleRespond(s, AI_PLAYER_ID, { cardIds: ['lx1'] } as any)
        check('利熏弃1张后失去差额体力',
            lisu.hp === 2 && (lisu.pearlMarks ?? 0) === 3 && !lisu.hand.some(c => c.id === 'lx1'),
            `hp=${lisu.hp} marks=${lisu.pearlMarks} hand=${lisu.hand.map(c => c.id).join(',')}`)
    }
}

{
    // 利熏②：描述写「弃置任意张手牌」= 至少 0 张，选 0 张合法，失去全部“珠”数体力
    const s = build(['sunquan', 'huatuo', 'caocao'], ['lisu', 'zhenji', 'xiahoudun'], 801)
    const lisu = s.generals[0]
    lisu.pearlMarks = 2
    lisu.hp = 3
    lisu.hand = [card('lx0', BasicCardName.ATTACK, CardSuit.SPADE, 8)]
    s.deck = [card('lxj0', BasicCardName.DODGE, CardSuit.CLUB, 1)]
    performSkillJudge(s, lisu, 'lixun', '利熏', {})
    const lx0Pick = findPending(s, 'lisu_lixun_discard')
    check('利熏：弃牌询问允许 0 张（任意张）', !!lx0Pick && pendingCtx(lx0Pick).minCount === 0, queue(s))
    const lx0Res = handleRespond(s, AI_PLAYER_ID, { cardIds: [] } as any)
    check('利熏：任意张≥0，选 0 张弃牌合法', lx0Res === undefined, JSON.stringify(lx0Res))
    check('利熏：选 0 张后手牌保留、失去 2 点体力',
        lisu.hand.length === 1 && lisu.hp === 1, `hand=${lisu.hand.length} hp=${lisu.hp}`)
}

{
    // 利熏②：判定点数不小于“珠”数时不弃牌、不失去体力
    const s = build(['sunquan', 'huatuo', 'caocao'], ['lisu', 'zhenji', 'xiahoudun'], 80)
    const lisu = s.generals[0]
    lisu.pearlMarks = 2
    lisu.hp = 4
    lisu.hand = [card('lx3', BasicCardName.ATTACK, CardSuit.SPADE, 9)]
    s.deck = [card('lxj2', BasicCardName.DODGE, CardSuit.CLUB, 9)]
    performSkillJudge(s, lisu, 'lixun', '利熏', {})
    check('利熏判定点数不小于“珠”数时无后续',
        lisu.hp === 4 && !s.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'lisu_lixun_discard'),
        `hp=${lisu.hp} queue=${queue(s)}`)
}

{
    // 馈珠：出牌阶段结束时摸至与一名其他角色相同（至多五张），然后二选一：移珠 / 令其造成伤害
    const s = build(['sunquan', 'huatuo', 'caocao'], ['lisu', 'zhenji', 'xiahoudun'], 81)
    const lisu = s.generals[0]
    const target = s.generals[3]
    for (const g of s.generals) g.hp = 3
    target.hp = 4
    lisu.hp = 4
    lisu.pearlMarks = 1
    lisu.hand = [card('kz1', BasicCardName.ATTACK, CardSuit.SPADE, 5)]
    target.hand = [
        card('kz2', BasicCardName.ATTACK, CardSuit.CLUB, 6),
        card('kz3', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('kz4', BasicCardName.PEACH, CardSuit.HEART, 7),
    ]
    s.deck = [
        card('kzd1', BasicCardName.ATTACK, CardSuit.DIAMOND, 8),
        card('kzd2', BasicCardName.DODGE, CardSuit.DIAMOND, 9),
        card('kzd3', BasicCardName.PEACH, CardSuit.SPADE, 10),
    ]
    enterDiscardPhaseOrSkip(s, lisu)
    const kzAsk = findPending(s, 'lisu_kuizhu')
    check('馈珠在出牌阶段结束时询问', !!kzAsk, queue(s))
    handleRespond(s, AI_PLAYER_ID, { action: 'confirm' } as any)
    const kzTarget = findPending(s, 'lisu_kuizhu')
    check('馈珠确认后可选择任意其他角色（不再限体力最大）',
        kzTarget?.type === ResponseType.SKILL_CHOOSE_TARGET
        && (pendingCtx(kzTarget).candidateIndices ?? []).length === 5,
        queue(s))
    handleRespond(s, AI_PLAYER_ID, { targetIndex: 3 } as any)
    check('馈珠把李肃手牌摸至与目标相同（至多五张）且不交换手牌',
        lisu.hand.length === 3 && target.hand.length === 3,
        `lisu=${lisu.hand.map(c => c.id).join(',')} target=${target.hand.length}`)
    const kzOption = findPending(s, 'lisu_kuizhu_option')
    check('馈珠摸牌后直接询问二选一', !!kzOption, queue(s))
    if (kzOption) {
        check('馈珠二选一选项为移珠/造成伤害',
            (pendingCtx(kzOption).options ?? []).some((o: any) => o.action === 'pearl')
            && (pendingCtx(kzOption).options ?? []).some((o: any) => o.action === 'damage'),
            JSON.stringify(pendingCtx(kzOption).options))
        handleRespond(s, AI_PLAYER_ID, { action: 'pearl' } as any)
        check('馈珠移去1个“珠”', (lisu.pearlMarks ?? 0) === 0, lisu.pearlMarks)
    }
}

{
    // 馈珠 AI：有队友可选时确认，并挑手牌最多的队友（摸牌量最大）
    const s = build(['sunquan', 'huatuo', 'caocao'], ['lisu', 'zhenji', 'xiahoudun'], 82)
    const lisu = s.generals[0]
    const ally = s.generals[1]
    for (const g of s.generals) g.hp = 3
    ally.hp = 4
    lisu.hp = 4
    lisu.hand = [card('kza1', BasicCardName.ATTACK, CardSuit.SPADE, 5)]
    ally.hand = [
        card('kza2', BasicCardName.ATTACK, CardSuit.CLUB, 6),
        card('kza3', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('kza4', BasicCardName.PEACH, CardSuit.HEART, 7),
    ]
    s.deck = [
        card('kzad1', BasicCardName.ATTACK, CardSuit.DIAMOND, 8),
        card('kzad2', BasicCardName.DODGE, CardSuit.DIAMOND, 9),
    ]
    enterDiscardPhaseOrSkip(s, lisu)
    aiRespond(s, AI_PLAYER_ID)
    check('馈珠 AI：有队友可选时确认发动',
        s.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'lisu_kuizhu'
            && p.type === ResponseType.SKILL_CHOOSE_TARGET), queue(s))
    aiRespond(s, AI_PLAYER_ID)
    check('馈珠 AI：选择手牌最多的队友并把牌摸至相同',
        lisu.hand.length === 3, `lisuHand=${lisu.hand.length}`)
}
{
    // 出牌阶段开始时自动发起利熏判定
    const s = build(['sunquan', 'huatuo', 'caocao'], ['lisu', 'zhenji', 'xiahoudun'], 83)
    const lisu = s.generals[0]
    lisu.pearlMarks = 2
    lisu.hp = 4
    lisu.hand = [
        card('lxp1', BasicCardName.ATTACK, CardSuit.SPADE, 5),
        card('lxp2', BasicCardName.PEACH, CardSuit.HEART, 6),
    ]
    s.deck = [card('lxjp', BasicCardName.DODGE, CardSuit.CLUB, 1)]
    s.activeGeneralIndex = 0
    s.turnPhase = TurnPhase.ACTION
    beginActionPhase(s, lisu)
    check('出牌阶段开始时自动进行利熏判定',
        !!findPending(s, 'lisu_lixun_discard'), queue(s))
}

console.log('[蒺藜]')
{
    // 攻击范围按“使用这张牌时”算：装备麒麟弓（范围5）这一张牌本身要按装备前的朱雀羽扇（范围4）判断
    const weapon = (id: string, name: any, suit: CardSuit, value: number, range: number) =>
        card(id, name, suit, value, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: range })
    const s = build(['shamoke', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 98)
    const smk = s.generals[3]
    smk.equip.weapon = weapon('eq-zhuque', EquipmentCardName.ZHUQUE_FAN, CardSuit.DIAMOND, 1, 4)
    smk.cardsUsedTurnCount = 3
    smk.hand = [
        weapon('eq-kylin', EquipmentCardName.KYLIN_BOW, CardSuit.HEART, 5, 5),
        card('sl-4', BasicCardName.ATTACK, CardSuit.CLUB, 11),
    ]
    s.deck = Array.from({ length: 12 }, (_, i) => card('jd' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    const equipRes = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'eq-kylin', targetIndices: [] } as any)
    check('装备麒麟弓可以使用', !(equipRes && 'error' in equipRes), equipRes)
    const jili4 = findPending(s, 'shamoke_jili')
    check('第4张装备牌按朱雀羽扇的范围4触发蒺藜',
        !!jili4 && pendingCtx(jili4).shamoke_jili_count === 4,
        jili4 ? pendingCtx(jili4).shamoke_jili_count : queue(s))
    if (jili4) {
        const before = smk.hand.length
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        check('蒺藜摸4张牌', smk.hand.length === before + 4, `${before} -> ${smk.hand.length}`)
    }
    const slashRes = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'sl-4', targetIndices: [0] } as any)
    check('第5张【杀】可以使用', !(slashRes && 'error' in slashRes), slashRes)
    const jili5 = findPending(s, 'shamoke_jili')
    check('第5张牌按麒麟弓的范围5触发蒺藜',
        !!jili5 && pendingCtx(jili5).shamoke_jili_count === 5,
        jili5 ? pendingCtx(jili5).shamoke_jili_count : queue(s))
}

{
    // 打出【闪】同样计入“本回合使用或打出的第 X 张牌”
    const s = build(['sunquan', 'huatuo', 'caocao'], ['shamoke', 'zhenji', 'xiahoudun'], 99)
    const smk = s.generals[0]
    smk.cardsUsedTurnCount = 0
    smk.hand = [card('jd-dodge', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s.pendingResponseQueue = [{
        type: ResponseType.DODGE,
        targetGeneralIndex: 0,
        context: {
            attackerGeneralIndex: 3,
            requiredDodges: 1,
            dodgesReceived: 0,
            attackCard: card('jd-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        },
    }]
    handleRespond(s, AI_PLAYER_ID, { cardId: 'jd-dodge' } as any)
    const jiliPlayed = findPending(s, 'shamoke_jili')
    check('打出【闪】也触发蒺藜（无武器时范围1）',
        !!jiliPlayed && pendingCtx(jiliPlayed).shamoke_jili_count === 1, queue(s))
}

{
    // 使用【杀】后蒺藜应先于出闪/伤害结算询问
    const s = build(['shamoke', 'sunquan', 'huatuo'], ['zhenji', 'xiahoudun', 'simayi_jing'], 100)
    const smk = s.generals[3]
    smk.cardsUsedTurnCount = 0
    smk.hand = [card('jd-sl', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.generals[2].hand = [card('jd-dd', BasicCardName.DODGE, CardSuit.HEART, 2)]
    const res = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'jd-sl', targetIndices: [2] } as any)
    check('沙摩柯对司马懿-竞使用【杀】', !(res && 'error' in res), res)
    check('蒺藜在出闪之前询问',
        pendingCtx(s.pendingResponseQueue[0]).skillId === 'shamoke_jili'
        && s.pendingResponseQueue.some(p => p.type === ResponseType.DODGE), queue(s))
}

console.log('[胆守：弃置装备]')
{
    const s = build(['zhuran_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 101)
    const zr = s.generals[3]
    s.activeGeneralIndex = 3
    zr.hand = []
    zr.equip.weapon = card('ds-eq', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 2 })
    s.generals[0].hand = [card('ds-t', BasicCardName.PEACH, CardSuit.HEART, 3)]
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 3,
        context: {
            skillId: 'zhuran_danshou', skillName: '胆守',
            options: [{ action: '1', label: '①弃置其一张牌' }],
            zhuran_danshou_targetIndex: 0,
        },
    }]
    handleRespond(s, HUMAN_PLAYER_ID, { action: '1' } as any)
    const discardPick = findPending(s, 'zhuran_danshou_discard')
    check('胆守①：弃目标哪张牌由朱然自己选（不是引擎代选）',
        !!discardPick && (pendingCtx(discardPick).candidateCardIds ?? []).includes('ds-t'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'ds-t' } as any)
    const pick = findPending(s, 'zhuran_danshou_cost')
    check('胆守的弃牌代价可选装备',
        !!pick && (pendingCtx(pick).candidateCardIds ?? []).includes('ds-eq'), queue(s))
    if (pick) {
        handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['ds-eq'] } as any)
        check('胆守弃置了装备区的牌',
            !zr.equip.weapon && s.discard.some(c => c.id === 'ds-eq'),
            `weapon=${zr.equip.weapon?.name ?? 'none'}`)
    }
}

console.log('[留闪]')
{
    const slashSetup = (opts: { hp?: number; wineCard?: boolean; crossbow?: boolean }) => {
        const s = build(['sunquan', 'huatuo', 'caocao'], ['guojia', 'zhenji', 'xiahoudun'], 110)
        const atk = s.generals[3]
        const me = s.generals[0]
        me.hp = opts.hp ?? 4
        atk.hand = [card('ah0', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
        if (opts.wineCard) atk.hand.push(card('ah1', BasicCardName.WINE, CardSuit.DIAMOND, 9))
        if (opts.crossbow) {
            atk.equip.weapon = card('eq-cb', EquipmentCardName.CROSSBOW, CardSuit.CLUB, 1,
                CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 1 })
        }
        return { s, atk, me }
    }

    // 普通一刀：正常出闪
    {
        const { s, me } = slashSetup({ hp: 4 })
        const v = dodgeHoldValue(s, HUMAN_PLAYER_ID, s.generals.indexOf(me), 3)
        check('普通一刀不省闪', !v.hold && v.currentDamage === 1, v)
    }
    // 这一刀就是酒杀：必须闪
    {
        const { s, atk, me } = slashSetup({ hp: 4 })
        atk.wineDrunk = true
        const v = dodgeHoldValue(s, HUMAN_PLAYER_ID, s.generals.indexOf(me), 3)
        check('酒杀这一刀必须闪', !v.hold && v.currentDamage === 2, v)
    }
    // 体力厚、对方手里还留着酒 + 诸葛连弩，且自己有桃兜底：留闪给之后的酒杀
    {
        const { s, me } = slashSetup({ hp: 4, wineCard: true, crossbow: true })
        me.hand.push(card('me-peach', BasicCardName.PEACH, CardSuit.HEART, 3))
        const v = dodgeHoldValue(s, HUMAN_PLAYER_ID, s.generals.indexOf(me), 3)
        check('有桃时留闪给之后的酒杀', v.hold && v.futureDamage >= 2 && v.futureRisk >= 0.5, v)
    }
    // 同场景但没有桃：不能为了留闪送命
    {
        const { s, me } = slashSetup({ hp: 4, wineCard: true, crossbow: true })
        const v = dodgeHoldValue(s, HUMAN_PLAYER_ID, s.generals.indexOf(me), 3)
        check('没有救援资源时不拿命留闪', !v.hold, v)
    }
    // 1 血、对方诸葛连弩 + 明牌酒，但自己有桃：先吃这一刀，濒死用桃救，闪留给下一刀
    {
        const { s, me } = slashSetup({ hp: 1, wineCard: true, crossbow: true })
        me.hand.push(card('me-peach-low', BasicCardName.PEACH, CardSuit.HEART, 3))
        const v = dodgeHoldValue(s, HUMAN_PLAYER_ID, s.generals.indexOf(me), 3)
        check('1 血有桃时也留闪', v.hold && v.currentDamage === 1, v)
    }
    // 体力只剩 2：不能为了留闪送命
    {
        const { s, me } = slashSetup({ hp: 2 })
        const v = dodgeHoldValue(s, HUMAN_PLAYER_ID, s.generals.indexOf(me), 3)
        check('体力不足时不冒险留闪', !v.hold, v)
    }
    // 对方只有一张杀、没诸葛连弩、没明牌酒：没有能再出一刀的证据，照常出闪
    {
        const { s, me } = slashSetup({ hp: 4 })
        const v = dodgeHoldValue(s, HUMAN_PLAYER_ID, s.generals.indexOf(me), 3)
        check('没有二次出杀证据时不留闪', !v.hold, v)
    }
}

console.log('[戮连]')
{
    const make = (seed: number) => {
        const s = build(['sunchen_shi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], seed)
        s.deck = Array.from({ length: 12 }, (_, i) => card('ld' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
        return s
    }
    // ① 有目标体力值不大于孙綝 → 此牌所有目标横置；② 有目标装备区牌数不大于孙綝 → 摸一张
    // 两项都满足 → 由孙綝选择一名体力值不为最小的角色，造成 1 点火焰伤害
    {
        const s = make(71)
        const sc = s.generals[3]
        sc.hp = 4
        s.generals[0].hp = 5
        s.generals[1].hp = 3
        s.generals[2].hp = 3
        sc.hand = [
            card('ld-nm', TrickCardName.BARBARIANS, CardSuit.SPADE, 7, CardCategory.TRICK, { trickType: 'instant' }),
            card('ld-eq', EquipmentCardName.KYLIN_BOW, CardSuit.HEART, 5, CardCategory.EQUIPMENT,
                { equipSlot: EquipSlot.WEAPON, attackRange: 5 }),
        ]
        const res = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'ld-nm', targetIndices: [0, 1, 2] } as any)
        check('南蛮入侵可以使用', !(res && 'error' in res), res)
        check('体力值高于孙綝的目标也进入连环状态', s.generals.slice(0, 3).every((g) => g.chained),
            s.generals.slice(0, 3).map((g) => `${g.generalId}:${g.hp}/${g.chained}`))
        check('装备区条件满足时摸一张牌', sc.hand.some((c) => c.id === 'ld0'), sc.hand.map((c) => c.id))
        const ask = findPending(s, 'sunchen_shi_lulian')
        check('两项都满足时询问火焰伤害目标', !!ask, queue(s))
        if (ask) {
            s.pendingResponseQueue = [ask]
            const before = s.generals[1].hp
            handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 1 } as any)
            check('对所选角色造成1点火焰伤害', s.generals[1].hp <= before - 1,
                `${before} -> ${s.generals[1].hp}`)
        }
    }
    {
        const s = make(72)
        s.generals[3].hp = 4
        s.generals[3].hand = [
            card('ld-a1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
            card('ld-a2', BasicCardName.ATTACK, CardSuit.SPADE, 8),
        ]
        handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'ld-a1', targetIndices: [2] } as any)
        check('同类手牌仍有剩余时不发动戮连',
            !s.generals[2].chained && !findPending(s, 'sunchen_shi_lulian'), queue(s))
    }
    // 乘势：只有“装备区牌数不大于你”这一支满足 → 只摸一张，不连环、不造成火焰伤害
    {
        const s = make(73)
        const sc = s.generals[3]
        sc.hp = 2
        s.generals[2].hp = 5
        sc.hand = [card('ld-b1', BasicCardName.ATTACK, CardSuit.SPADE, 9)]
        const handBefore = sc.hand.length
        const ldRes = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'ld-b1', targetIndices: [2] } as any)
        // 【杀】本身离开手牌，摸到的是牌堆顶的 ld0
        check('戮连：只满足一支时只结算那一支（摸牌、不连环）',
            !(ldRes && 'error' in ldRes) && sc.hand.some((c) => c.id === 'ld0')
            && sc.hand.length === handBefore && !s.generals[2].chained,
            `${ldRes}/${sc.hand.map((c) => c.id)}/${s.generals[2].chained}`)
        check('戮连：未同时满足两支时不触发乘势', !findPending(s, 'sunchen_shi_lulian'), queue(s))
    }
}

console.log('[作威与自固（孙綝）]')
{
    // 孙綝：4 血，装 3 张装备；「手牌数」按使用这张牌之前的张数算（使用牌时此牌已离开手牌）
    const make = (seed: number) => {
        const s = build(['sunchen', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], seed)
        const sc = s.generals[3]
        s.activeGeneralIndex = 3
        s.activePlayerFaction = Faction.WARM
        s.turnPhase = TurnPhase.ACTION
        s.turnSerial = 51
        s.deck = Array.from({ length: 8 }, (_, i) => card('zwd' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
        sc.equip.weapon = card('zw-w', EquipmentCardName.KYLIN_BOW, CardSuit.HEART, 5, CardCategory.EQUIPMENT,
            { equipSlot: EquipSlot.WEAPON, attackRange: 5 })
        sc.equip.armor = card('zw-a', EquipmentCardName.NIOH_SHIELD, CardSuit.CLUB, 2, CardCategory.EQUIPMENT,
            { equipSlot: EquipSlot.ARMOR })
        sc.equip.plus_horse = card('zw-h', EquipmentCardName.PLUS_HORSE, CardSuit.CLUB, 5, CardCategory.EQUIPMENT,
            { equipSlot: EquipSlot.PLUS_HORSE })
        return { s, sc }
    }
    // ① 手牌数 == 装备区牌数（4 张手牌，用掉 1 张后为 3 == 3）→ 直伤
    {
        const { s, sc } = make(131)
        sc.hp = sc.maxHp - 1
        sc.hand = [
            card('zw1', BasicCardName.WINE, CardSuit.SPADE, 3),
            card('zw2', BasicCardName.PEACH, CardSuit.HEART, 3),
            card('zw3', BasicCardName.PEACH, CardSuit.HEART, 4),
            card('zw4', BasicCardName.PEACH, CardSuit.HEART, 5),
        ]
        handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'zw1' } as any)
        check('作威：手牌数等于装备区牌数时询问1点直伤', !!findPending(s, 'sunchen_zuowei'), queue(s))
    }
    // ② 手牌数 > 装备区牌数（5 张手牌，用掉 1 张后为 4 > 3）→ 此牌不能被响应，连【无懈可击】都不该问
    {
        const { s, sc } = make(132)
        sc.hand = [
            card('zwc', TrickCardName.DRAW_TWO, CardSuit.HEART, 7, CardCategory.TRICK, { trickType: 'instant' }),
            card('zw5', BasicCardName.PEACH, CardSuit.HEART, 6),
            card('zw6', BasicCardName.PEACH, CardSuit.HEART, 7),
            card('zw7', BasicCardName.PEACH, CardSuit.HEART, 8),
            card('zw8', BasicCardName.PEACH, CardSuit.HEART, 9),
        ]
        const res = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'zwc' } as any)
        check('作威：手牌数大于装备区牌数时不开无懈可击窗口',
            !(res && 'error' in res) && !s.negateWindow && s.pendingResponseQueue.length === 0,
            `${res}/${!!s.negateWindow}/${queue(s)}`)
        check('作威：不能被响应 —— 【无中生有】无人可无懈，当场摸两张',
            sc.hand.length === 6 && sc.hand.some((c: any) => c.id === 'zwd0') && sc.hand.some((c: any) => c.id === 'zwd1'),
            sc.hand.map((c: any) => c.id))
    }
    // ③ 手牌数 < 装备区牌数（2 张手牌，用掉 1 张后为 1 < 3）→ 摸两张，本回合不再发动此项
    {
        const { s, sc } = make(133)
        sc.hp = sc.maxHp - 1
        sc.hand = [
            card('zw9', BasicCardName.WINE, CardSuit.SPADE, 3),
            card('zw10', BasicCardName.PEACH, CardSuit.HEART, 3),
        ]
        handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'zw9' } as any)
        check('作威：手牌数小于装备区牌数时摸两张',
            sc.hand.length === 3 && sc.zuoweiDrawTurn === s.turnSerial,
            `${sc.hand.map((c: any) => c.id)}/${sc.zuoweiDrawTurn}`)
    }
    // ④ 自固：出牌阶段限一次，发动后按钮要灰（引擎侧判定与按钮共用 skillBlockedReason）
    {
        const s = build(['sunchen', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 134)
        const sc = s.generals[3]
        const mate = s.generals[4]
        s.activeGeneralIndex = 3
        s.activePlayerFaction = Faction.WARM
        s.turnPhase = TurnPhase.ACTION
        s.turnSerial = 52
        s.deck = [card('zgd1', BasicCardName.PEACH, CardSuit.CLUB, 5)]
        sc.hand = [card('zg1', BasicCardName.PEACH, CardSuit.HEART, 3)]
        mate.equip.armor = card('zg-armor', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
        check('自固：发动前没有「已发动」判定',
            skillBlockedReason(sc, 'sunchen_zigu', { turnSerial: s.turnSerial }) === undefined,
            skillBlockedReason(sc, 'sunchen_zigu', { turnSerial: s.turnSerial }))
        const zgRes = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'sunchen_zigu', targetIndices: [4], cardIds: ['zg1'] } as any)
        check('自固可以发动', !(zgRes && 'error' in zgRes), zgRes)
        check('自固：发动后按钮应判定「本回合已发动」',
            skillBlockedReason(sc, 'sunchen_zigu', { turnSerial: s.turnSerial }) === '本回合【自固】已发动',
            skillBlockedReason(sc, 'sunchen_zigu', { turnSerial: s.turnSerial }))
    }
    // ⑤ 强峙（郑浑）：同一类缺口——只有 qiangzhiTurn 标记，按钮不灰
    {
        const s = build(['zhenghun', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 135)
        const zh = s.generals[3]
        s.turnSerial = 53
        zh.qiangzhiTurn = s.turnSerial
        check('强峙：发动后按钮应判定「本回合已发动」',
            skillBlockedReason(zh, 'zhenghun_qiangzhi', { turnSerial: s.turnSerial }) === '本回合【强峙】已发动',
            skillBlockedReason(zh, 'zhenghun_qiangzhi', { turnSerial: s.turnSerial }))
        zh.qiangzhiTurn = undefined
        s.turnSerial = 54
        s.turnPhase = TurnPhase.ACTION
        s.activeGeneralIndex = 3
        s.activePlayerFaction = Faction.WARM
        zh.hand = [
            card('qz1', BasicCardName.ATTACK, CardSuit.SPADE, 5),
            card('qz2', BasicCardName.DODGE, CardSuit.HEART, 5),
            card('qz4', BasicCardName.PEACH, CardSuit.DIAMOND, 5),
        ]
        const qzTarget = s.generals[4]
        qzTarget.hand = [card('qz3', BasicCardName.PEACH, CardSuit.CLUB, 5)]
        const qzHp = qzTarget.hp
        const qzRes = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhenghun_qiangzhi', targetIndices: [4] } as any)
        const qzPick = findPending(s, 'zhenghun_qiangzhi_pick') as any
        check('强峙：由郑浑自己选三张弃置（不是引擎代选）',
            !(qzRes && 'error' in qzRes) && !!qzPick && (qzPick.context?.candidateCardIds ?? []).length === 4,
            qzRes ?? s.pendingResponseQueue.map((p: any) => p.context?.skillId))
        handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['qz1', 'qz2', 'qz4'] } as any)
        check('强峙：弃置自己三张牌后自己对其造成1点伤害',
            zh.hand.length === 0 && qzTarget.hand.length === 1 && qzTarget.hp === qzHp - 1,
            { zh: zh.hand.length, target: qzTarget.hand.length, hp: qzTarget.hp, was: qzHp })
    }
    // ⑥ 其余「限次主动技」的同源缺口：结算只写自己的计数 / 阶段键，按钮读不到
    {
        const cases: Array<[string, string, (key: string) => Record<string, unknown>, string]> = [
            ['wuxian_zu', 'wuxian_zu_yirong', () => ({ yirongUsesPhase: 2 }), '本阶段【移荣】已发动两次'],
            ['zhangliao_shan', 'zhangliao_shan_zhengbing', () => ({ zhengbinCount: 3 }), '本阶段【整兵】已发动三次'],
            ['yanghu', 'yanghu_chongxin', (key) => ({ chongxinPhaseKey: key }), '本阶段【崇信】已发动'],
            ['tianfeng_shi', 'tianfeng_shi_ganggeng', (key) => ({ ganggengPhaseKey: key }), '本阶段【刚鲠】已发动'],
        ]
        for (const [generalId, skillId, marks, want] of cases) {
            const s = build([generalId, 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 137)
            s.turnSerial = 54
            s.turnPhase = TurnPhase.ACTION
            const phaseKey = currentPhaseKey(s)
            const g = s.generals[3]
            Object.assign(g, marks(phaseKey))
            const got = skillBlockedReason(g, skillId, { turnSerial: s.turnSerial, phaseKey })
            check(`${skillId}：用满后应判定「${want}」`, got === want, got)
        }
    }
    // ⑦ 不能被响应也管延时锦囊：判定阶段同样不该问无懈可击
    {
        const { s } = make(136)
        const foe = s.generals[0]
        const lc = card('zw-lc', TrickCardName.OVERINDULGENCE, CardSuit.CLUB, 6, CardCategory.TRICK, { trickType: 'delayed' })
        lc.unavoidable = true
        foe.judgeZone = [lc]
        s.deck = [card('zw-judge', BasicCardName.ATTACK, CardSuit.SPADE, 2)]
        processNextJudge(s, foe, [lc], 0, false, false)
        check('作威：延时锦囊判定前不开无懈可击询问', !s.negateWindow,
            `${!!s.negateWindow}/${queue(s)}`)
    }
}

console.log('[纵玄]')
{
    const s = build(['yufan', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 73)
    s.turnPhase = TurnPhase.DISCARD
    const yf = s.generals[3]
    yf.hp = 2
    yf.hand = [
        card('zx1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('zx2', BasicCardName.DODGE, CardSuit.HEART, 4),
        card('zx3', BasicCardName.ATTACK, CardSuit.SPADE, 5),
        card('zx4', BasicCardName.ATTACK, CardSuit.SPADE, 6),
    ]
    s.deck = [card('zxk', BasicCardName.PEACH, CardSuit.CLUB, 1)]
    handleDiscard(s, HUMAN_PLAYER_ID, ['zx1', 'zx2'])
    const ask = s.pendingResponseQueue.find((p: any) => ['yufan_zongxuan', 'yufan_jie_zongxuan'].includes(pendingCtx(p).skillId ?? ''))
    check('弃牌后询问纵玄', !!ask, queue(s))
    if (ask) {
        s.pendingResponseQueue = [ask]
        const zxZero = handleRespond(s, HUMAN_PLAYER_ID, { cardIds: [] } as any)
        check('纵玄：若干张≥1，置 0 张被拒绝且询问保留',
            !!zxZero && 'error' in zxZero && s.pendingResponseQueue.length === 1,
            { res: zxZero, q: queue(s) })
        const res = handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['zx1'] } as any)
        check('纵玄结算成功', !(res && 'error' in res), res)
        check('所选牌置于牌堆顶', s.deck[0]?.id === 'zx1', s.deck.map((c) => c.id))
        check('未选择的牌留在弃牌堆', s.discard.some((c) => c.id === 'zx2'), s.discard.map((c) => c.id))
        check('虞翻没有获得这些牌', !yf.hand.some((c) => c.id === 'zx1' || c.id === 'zx2'),
            yf.hand.map((c) => c.id))
        check('纵玄结算后不再停在弃牌阶段', s.turnPhase !== TurnPhase.DISCARD, `phase=${s.turnPhase}`)
    }
}

console.log('[纵玄：其他弃置来源]')
{
    // 过河拆桥弃置虞翻的手牌：不在弃牌阶段也要询问纵玄
    const s = build(['huatuo', 'sunquan', 'yufan'], ['zhenji', 'caocao', 'guojia'], 74)
    const yf = s.generals[5]
    yf.hand = [card('zx-dm', BasicCardName.PEACH, CardSuit.HEART, 3)]
    s.generals[0].hand = [card('dm-trick', TrickCardName.DISMANTLE, CardSuit.SPADE, 3,
        CardCategory.TRICK, { trickType: 'instant' })]
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    const res = handleUseCard(s, AI_PLAYER_ID, { cardId: 'dm-trick', targetIndices: [5] } as any)
    check('过河拆桥可以使用', !(res && 'error' in res), res)
    negateWindowTimeout(s)
    const pick = s.pendingResponseQueue.find((p: any) => p.type === ResponseType.TRICK_TARGET_CARD_PICK)
    check('进入拆牌选择', !!pick, queue(s))
    if (pick) {
        s.pendingResponseQueue = [pick]
        handleRespond(s, AI_PLAYER_ID, { action: 'hand' } as any)
        const ask = s.pendingResponseQueue.find((p: any) => ['yufan_zongxuan', 'yufan_jie_zongxuan'].includes(pendingCtx(p).skillId ?? ''))
        check('拆掉虞翻的牌后询问纵玄', !!ask, queue(s))
        if (ask) {
            s.pendingResponseQueue = [ask]
            handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['zx-dm'] } as any)
            check('拆掉的牌被置于牌堆顶', s.deck[0]?.id === 'zx-dm', s.deck.map((c) => c.id))
            check('该牌已离开弃牌堆', !s.discard.some((c) => c.id === 'zx-dm'), s.discard.map((c) => c.id))
        }
    }
}

{
    // 上家的牌每回合第一次因弃置进入弃牌堆时询问（甄姬是虞翻的上家）
    const s = build(['huatuo', 'sunquan', 'zhenji', 'yufan_jie', 'guojia', 'caocao'], [], 75)
    const zj = s.generals[2]
    const yf = s.generals[3]
    s.activeGeneralIndex = 2
    s.turnPhase = TurnPhase.DISCARD
    s.turnSerial = 5
    zj.hp = 2
    zj.hand = [
        card('zj1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('zj2', BasicCardName.DODGE, CardSuit.HEART, 4),
        card('zj3', BasicCardName.ATTACK, CardSuit.SPADE, 5),
        card('zj4', BasicCardName.ATTACK, CardSuit.SPADE, 6),
    ]
    s.deck = [card('d1', BasicCardName.PEACH, CardSuit.CLUB, 1), card('d2', BasicCardName.PEACH, CardSuit.CLUB, 2)]
    handleDiscard(s, HUMAN_PLAYER_ID, ['zj1', 'zj2'])
    const ask = s.pendingResponseQueue.find((p: any) => ['yufan_zongxuan', 'yufan_jie_zongxuan'].includes(pendingCtx(p).skillId ?? ''))
    check('上家的弃置询问纵玄', !!ask && ask.targetGeneralIndex === 3, queue(s))
    if (ask) {
        s.pendingResponseQueue = [ask]
        handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['zj1', 'zj2'] } as any)
        check('上家弃置的牌置于牌堆顶', s.deck.slice(0, 2).map((c) => c.id).join() === 'zj1,zj2',
            s.deck.map((c) => c.id))
    }
    check('虞翻没有获得上家的牌', !yf.hand.some((c) => c.id === 'zj1' || c.id === 'zj2'),
        yf.hand.map((c) => c.id))
}

{
    // 虞翻由 AI 操作时也要能自行结算纵玄
    const s = build(['huatuo', 'sunquan', 'zhenji'], ['yufan_jie', 'guojia', 'caocao'], 76)
    const yf = s.generals[0]
    s.activeGeneralIndex = 5
    s.turnPhase = TurnPhase.DISCARD
    s.turnSerial = 9
    s.generals[5].hp = 2
    s.generals[5].hand = [
        card('ca1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('ca2', BasicCardName.DODGE, CardSuit.HEART, 4),
        card('ca3', BasicCardName.ATTACK, CardSuit.SPADE, 5),
        card('ca4', BasicCardName.ATTACK, CardSuit.SPADE, 6),
    ]
    s.deck = [card('dd1', BasicCardName.PEACH, CardSuit.CLUB, 1)]
    handleDiscard(s, HUMAN_PLAYER_ID, ['ca1', 'ca2'])
    const ask = s.pendingResponseQueue.find((p: any) => ['yufan_zongxuan', 'yufan_jie_zongxuan'].includes(pendingCtx(p).skillId ?? ''))
    check('AI 的虞翻也会被询问纵玄', !!ask, queue(s))
    if (ask) {
        s.pendingResponseQueue = [ask]
        aiRespond(s, AI_PLAYER_ID)
        check('AI 成功后纵玄询问已结算', !s.pendingResponseQueue.some(
            (p: any) => ['yufan_zongxuan', 'yufan_jie_zongxuan'].includes(pendingCtx(p).skillId ?? '')), queue(s))
        check('AI 把牌放回牌堆顶', s.deck.slice(0, 2).map((c) => c.id).sort().join() === 'ca1,ca2',
            s.deck.map((c) => c.id))
        check('AI 没有把牌留在手里', !yf.hand.some((c) => c.id === 'ca1' || c.id === 'ca2'),
            yf.hand.map((c) => c.id))
    }
}

{
    // 「与你距离1以内的角色」包含自己：界虞翻弃置自己的牌同样询问纵玄
    const s = build(['yufan_jie', 'sunquan', 'zhenji'], ['guojia', 'caocao', 'xiahoudun'], 78)
    const yf = s.generals[3]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.DISCARD
    s.turnSerial = 12
    yf.hp = 2
    yf.hand = [
        card('ye1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('ye2', BasicCardName.DODGE, CardSuit.HEART, 4),
        card('ye3', BasicCardName.ATTACK, CardSuit.SPADE, 5),
        card('ye4', BasicCardName.ATTACK, CardSuit.SPADE, 6),
    ]
    s.deck = [card('yd1', BasicCardName.PEACH, CardSuit.CLUB, 1)]
    handleDiscard(s, HUMAN_PLAYER_ID, ['ye1', 'ye2'])
    const selfAsk = s.pendingResponseQueue.find((p: any) =>
        pendingCtx(p).skillId === 'yufan_jie_zongxuan')
    check('界虞翻弃自己的牌也询问纵玄（距离1以内含自己）',
        !!selfAsk && selfAsk.targetGeneralIndex === 3, queue(s))
}

{
    // 同理，界虞翻自己的结束阶段也要触发直言
    const s = build(['yufan_jie', 'sunquan', 'zhenji'], ['guojia', 'caocao', 'xiahoudun'], 79)
    s.activeGeneralIndex = 3
    s.turnSerial = 13
    s.deck = [card('yd2', BasicCardName.DODGE, CardSuit.HEART, 2)]
    handleEndTurn(s, HUMAN_PLAYER_ID)
    const ownZhiyan = s.pendingResponseQueue.find((p: any) =>
        pendingCtx(p).skillId === 'yufan_jie_zhiyan')
    check('界虞翻自己的结束阶段触发直言（距离1以内含自己）',
        !!ownZhiyan && ownZhiyan.targetGeneralIndex === 3, queue(s))
}

{
    // 慷忾（曹昂）：自己成为【杀】目标也询问（「一名角色」含曹昂自身，距离 0≤1）；
    // 别人成为目标、且在其距离1以内也询问。
    const s = build(['caoang', 'liubei', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 80)
    const za = s.generals[2]
    const caoang = s.generals[3]
    s.turnSerial = 14
    s.activeGeneralIndex = 2
    za.hand = [card('za_slash', BasicCardName.ATTACK, CardSuit.SPADE, 9)]
    caoang.hand = [card('ca1x', BasicCardName.DODGE, CardSuit.HEART, 2)]
    const res: any = handleUseCard(s, AI_PLAYER_ID, { cardId: 'za_slash', targetIndices: [3] } as any)
    check('慷忾：甄姬对曹昂出杀被接受', !res?.error, res?.error)
    const kkSelfAsk = findPending(s, 'caoang_kangkai')
    check('慷忾：曹昂自己成为【杀】目标时也询问',
        !!kkSelfAsk && kkSelfAsk.targetGeneralIndex === 3, queue(s))
}

console.log('[良助]')
{
    // SP孙尚香在自己出牌阶段用【桃】回复体力，也要询问良助
    const s = build(['sunshangxiang_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 81)
    const sp = s.generals[3]
    sp.hp = 2
    sp.hand = [
        card('lz-peach', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('lz-dodge', BasicCardName.DODGE, CardSuit.HEART, 4),
    ]
    s.deck = Array.from({ length: 12 }, (_, i) => card('lzd' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    const res = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'lz-peach', targetIndices: [] } as any)
    check('使用桃可以使用', !(res && 'error' in res), res)
    const ask = findPending(s, 'sp_sunshangxiang_liangzhu')
    check('SP孙尚香自己回血也询问良助', !!ask, queue(s))
    if (ask) {
        check('良助给出两个选项',
            (pendingCtx(ask).options ?? []).filter(o => o.action !== 'decline').length === 2,
            pendingCtx(ask).options)
        s.pendingResponseQueue = [ask]
        const before = sp.hand.length
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'target' } as any)
        check('选择摸两张时摸2张', sp.hand.length === before + 2, `${before} -> ${sp.hand.length}`)
    }
}

console.log('[良助：只有选项二才算“令其摸牌”]')
{
    // 华佗在自己的出牌阶段回血：良助询问 SP孙尚香
    const s = build(['sunshangxiang_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 82)
    const sp = s.generals[3]
    const ht = s.generals[4]
    s.activeGeneralIndex = 4
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    ht.hp = 2
    ht.hand = [card('lz3-peach', BasicCardName.PEACH, CardSuit.HEART, 3)]
    s.deck = Array.from({ length: 12 }, (_, i) => card('lz3d' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    const res = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'lz3-peach', targetIndices: [] } as any)
    check('华佗回血也询问良助', !(res && 'error' in res) && !!findPending(s, 'sp_sunshangxiang_liangzhu'), queue(s))
    const ask = findPending(s, 'sp_sunshangxiang_liangzhu')
    if (ask) {
        s.pendingResponseQueue = [ask]
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'self' } as any)
        check('选项一（自己摸一张）不记录“令其摸牌”',
            (sp.liangzhuHelped ?? []).length === 0, sp.liangzhuHelped)
        ht.hp = 2
        s.activeGeneralIndex = 3
        runTurnStart(s)
        check('没让别人摸过牌的 SP孙尚香不发动返乡', sp.awakened !== true, queue(s))
    }
}

{
    // 选项二（令其摸两张）：记录该角色，且其受伤后 SP孙尚香准备阶段觉醒
    const s = build(['sunshangxiang_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 83)
    const sp = s.generals[3]
    const ht = s.generals[4]
    s.activeGeneralIndex = 4
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    ht.hp = 2
    ht.hand = [card('lz4-peach', BasicCardName.PEACH, CardSuit.HEART, 3)]
    s.deck = Array.from({ length: 12 }, (_, i) => card('lz4d' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'lz4-peach', targetIndices: [] } as any)
    const ask = findPending(s, 'sp_sunshangxiang_liangzhu')
    if (ask) {
        s.pendingResponseQueue = [ask]
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'target' } as any)
        check('选项二记录“良助令其摸牌”的角色',
            (sp.liangzhuHelped ?? []).includes(ht.generalId), sp.liangzhuHelped)
        ht.hp = 2
        s.activeGeneralIndex = 3
        runTurnStart(s)
        check('记录的角色已受伤 → 返乡觉醒', sp.awakened === true, queue(s))
        check('返乡后保留良助并获得枭姬',
            generalHasSkill(sp, 'sp_sunshangxiang_liangzhu') && generalHasSkill(sp, 'sunshangxiang_xiaoji'),
            { lost: sp.lostSkills, got: sp.acquiredSkills })
        check('返乡后势力变更为吴', sp.kingdomOverride === 'wu', sp.kingdomOverride)
    }
}

console.log('[解烦：没有可询问的角色时不消耗限定技]')
{
    const s = build(['handang_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 84)
    const hd = s.generals[3]
    const ht = s.generals[4]
    for (const g of s.generals) if (g !== hd && g !== ht) g.alive = false
    ht.equip.plus_horse = card('jf-plus', EquipmentCardName.PLUS_HORSE, CardSuit.DIAMOND, 5,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.PLUS_HORSE })
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    const res = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'handang_jiefan', cardIds: [], targetIndices: [4],
    } as any)
    check('无人攻击范围内含目标时解烦报错', !!(res && 'error' in res), res)
    check('解烦报错不消耗限定技', !hd.usedLimitedSkills.includes('handang_jiefan'), hd.usedLimitedSkills)
}

console.log('[英魂]')
{
    const s = build(['sunjian_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 80)
    const sj = s.generals[3]
    sj.hp = sj.maxHp - 2
    s.deck = Array.from({ length: 12 }, (_, i) => card('yh' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    runTurnStart(s)
    const ask = s.pendingResponseQueue.find((p: any) => p.type === ResponseType.SKILL_YINGHUN_CHOOSE)
    check('已受伤的孙坚准备阶段询问英魂', !!ask && pendingCtx(ask).sunjian_yinghun_lostHp === 2, queue(s))
    if (ask) {
        s.pendingResponseQueue = [ask]
        const victim = s.generals[1]
        victim.hand = [
            card('yh-a', BasicCardName.ATTACK, CardSuit.SPADE, 7),
            card('yh-b', BasicCardName.ATTACK, CardSuit.SPADE, 8),
        ]
        const handBefore = victim.hand.length
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'modeB', targetIndex: 1 } as any)
        check('模式B先令目标摸1张', victim.hand.length === handBefore + 1,
            `${handBefore} -> ${victim.hand.length}`)
        const discardAsk = s.pendingResponseQueue.find((p: any) => p.type === ResponseType.SKILL_YINGHUN_DISCARD)
        check('模式B再要求目标弃X张', !!discardAsk && pendingCtx(discardAsk).discardCount === 2,
            discardAsk ? pendingCtx(discardAsk).discardCount : queue(s))
    }

    // 界孙坚满血（X=0）也要问：「摸0弃1」与「摸1弃0」都得走通
    const full = build(['sunjian_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 81)
    const sjFull = full.generals[3]
    sjFull.hp = sjFull.maxHp
    full.deck = Array.from({ length: 12 }, (_, i) => card('yf' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    runTurnStart(full)
    const ask0 = full.pendingResponseQueue.find((p: any) => p.type === ResponseType.SKILL_YINGHUN_CHOOSE)
    check('界孙坚满血也询问英魂（X=0）',
        !!ask0 && pendingCtx(ask0).sunjian_yinghun_lostHp === 0, queue(full))
    if (ask0) {
        full.pendingResponseQueue = [ask0]
        const mate = full.generals[1]
        mate.hand = [card('yf-a', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
        handleRespond(full, HUMAN_PLAYER_ID, { action: 'modeB', targetIndex: 1 } as any)
        check('X=0 走模式B：摸1张且不要求弃牌',
            mate.hand.length === 2
            && !full.pendingResponseQueue.some((p: any) => p.type === ResponseType.SKILL_YINGHUN_DISCARD),
            `${mate.hand.length} / ${queue(full)}`)
    }
    // 标孙坚满血仍不询问（文本写着「若你已受伤」）
    const normal = build(['sunjian', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 82)
    const sjNormal = normal.generals[3]
    sjNormal.hp = sjNormal.maxHp
    runTurnStart(normal)
    check('标孙坚满血不询问英魂',
        !normal.pendingResponseQueue.some((p: any) => p.type === ResponseType.SKILL_YINGHUN_CHOOSE), queue(normal))

    // 英魂弃牌触发屯田：必须先问完屯田，再进入界孙坚的判定阶段（不能先弹兵粮寸断的无懈询问）
    const order = build(['sunjian_jie', 'dengai', 'sunquan'], ['caocao', 'huatuo', 'guojia'], 831)
    const sjOrder = order.generals[3]
    const dengaiOrder = order.generals[4]
    sjOrder.hp = sjOrder.maxHp - 1
    sjOrder.judgeZone = [card('yh_bl', TrickCardName.SUPPLY_SHORTAGE, CardSuit.SPADE, 10,
        CardCategory.TRICK, { trickType: TrickType.DELAYED })]
    dengaiOrder.hand = [
        card('yh_d1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('yh_d2', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    order.deck = Array.from({ length: 8 }, (_, i) =>
        card('yh_od' + i, BasicCardName.ATTACK, CardSuit.SPADE, (i % 9) + 1))
    order.pendingResponseQueue = []
    order.negateWindow = undefined
    runTurnStart(order)
    const orderAsk = order.pendingResponseQueue.find((p: any) => p.type === ResponseType.SKILL_YINGHUN_CHOOSE)
    check('英魂先于判定：准备阶段发出英魂询问', !!orderAsk, queue(order))
    if (orderAsk) {
        order.pendingResponseQueue = [orderAsk]
        handleRespond(order, HUMAN_PLAYER_ID, { action: 'modeA', targetIndex: 4 } as any)
        const discardAsk = order.pendingResponseQueue.find((p: any) => p.type === ResponseType.SKILL_YINGHUN_DISCARD)
        check('英魂先于判定：进入弃牌询问', !!discardAsk && pendingCtx(discardAsk).discardCount === 1, queue(order))
        if (discardAsk) {
            handleRespond(order, HUMAN_PLAYER_ID, { cardIds: ['yh_d1'] } as any)
            check('英魂弃牌后先问屯田、不进判定阶段',
                order.turnPhase === TurnPhase.TURN_START
                && !!findPending(order, 'dengai_tuntian')
                && !!order.pendingResponseQueue[0]
                && pendingCtx(order.pendingResponseQueue[0]).skillId === 'dengai_tuntian'
                && !order.negateWindow,
                `phase=${order.turnPhase} negate=${!!order.negateWindow} queue=${queue(order)}`)
            // 确认屯田后应正常续接到判定阶段（否则会停在准备阶段）
            handleRespond(order, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
            check('英魂先于判定：屯田结算后才进入判定阶段',
                order.turnPhase !== TurnPhase.TURN_START
                && order.activeGeneralIndex === 3
                && (order.negateWindow !== undefined || !!findPending(order, 'dengai_tuntian') === false),
                `phase=${order.turnPhase} negate=${!!order.negateWindow} queue=${queue(order)}`)
        }
    }
}

console.log('[武烈的“烈”]')
{
    const s = build(['sunjian', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 82)
    const marked = s.generals[4]
    marked.lieMarks = 1
    const hpBefore = marked.hp
    dealDamage(s, s.generals[0], marked, 2)
    check('有“烈”时伤害被防止', marked.hp === hpBefore, `${hpBefore} -> ${marked.hp}`)
    check('结算后移去1个“烈”', (marked.lieMarks ?? 0) === 0, marked.lieMarks)
    dealDamage(s, s.generals[0], marked, 1)
    check('“烈”用掉后伤害正常结算', marked.hp === hpBefore - 1, `${hpBefore} -> ${marked.hp}`)
}

console.log('[乱武：结算完再问下一人]')
{
    const s = build(['jiaxu', 'guanyu', 'huatuo'], ['huanggai', 'zhangfei', 'sunquan'], 83)
    s.activeGeneralIndex = 3
    s.generals.forEach((g, i) => { g.hand = [card('lw' + i, BasicCardName.ATTACK, CardSuit.SPADE, 7)] })
    const res = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'jiaxu_luanwu', cardIds: [], targetIndices: [],
    } as any)
    check('乱武可以发动', !(res && 'error' in res), res)
    const pidFor = (idx: number) => s.generals[idx].playerId
    const firstAsk = s.pendingResponseQueue[0]
    check('先询问第一名角色', firstAsk?.type === ResponseType.SKILL_LUANWU_RESPONSE, queue(s))
    const firstIdx = firstAsk.targetGeneralIndex
    check('乱武从下家开始按逆时针（贾诩 3 → 关羽 4）', firstIdx === 4, { firstIdx })
    handleRespond(s, pidFor(firstIdx), { cardId: 'lw' + firstIdx } as any)
    const pick = s.pendingResponseQueue.find((p: any) => p.type === ResponseType.SKILL_LUANWU_PICK_TARGET)
    check('多人最近时进入选目标', !!pick, queue(s))
    check('选目标阶段没有提前询问下一名角色',
        !s.pendingResponseQueue.some((p: any) => p.type === ResponseType.SKILL_LUANWU_RESPONSE), queue(s))
    if (pick) {
        const victimIdx = (pendingCtx(pick).candidateIndices as number[])[0]
        handleRespond(s, pidFor(firstIdx), { targetIndex: victimIdx } as any)
        check('选完目标后队列里只剩出【闪】询问',
            s.pendingResponseQueue.length === 1
            && s.pendingResponseQueue[0].type === ResponseType.DODGE, queue(s))
        const logFrom = s.log.length
        handleRespond(s, pidFor(victimIdx), {} as any)
        const damageAt = s.log.findIndex((l: any, i: number) => i >= logFrom
            && l.text.includes('受到 1 点伤害'))
        const nextAskAt = s.log.findIndex((l: any, i: number) => i >= logFrom
            && l.text.includes('距离最近的角色为'))
        check('【杀】结算完才询问下一名角色', damageAt >= 0 && nextAskAt > damageAt,
            { damageAt, nextAskAt, tail: s.log.slice(-4).map((l: any) => l.text) })
    }
}

console.log('[乱武：确认前点好出杀目标]')
{
    // 距离最近有多人时，玩家在确认出杀前就点好目标，不再弹二次选目标
    const s = build(['jiaxu', 'guanyu', 'huatuo'], ['huanggai', 'zhangfei', 'sunquan'], 84)
    s.activeGeneralIndex = 3
    s.generals.forEach((g, i) => { g.hand = [card('lwt' + i, BasicCardName.ATTACK, CardSuit.SPADE, 7)] })
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'jiaxu_luanwu', cardIds: [], targetIndices: [] } as any)
    const pidFor = (idx: number) => s.generals[idx].playerId
    const firstAsk = s.pendingResponseQueue[0]
    const askCtx = pendingCtx(firstAsk)
    const nearest = (askCtx.jiaxu_luanwu_nearestIndices as number[]) ?? []
    check('乱武：询问声明可先选目标', askCtx.targetSelectOnRespond === true && nearest.length > 1,
        { select: askCtx.targetSelectOnRespond, nearest })
    const pickedIdx = nearest[0]
    handleRespond(s, pidFor(firstAsk.targetGeneralIndex),
        { cardId: 'lwt' + firstAsk.targetGeneralIndex, targetIndex: pickedIdx } as any)
    const dodgeAsk = s.pendingResponseQueue.find((p: any) => p.type === ResponseType.DODGE)
    check('乱武：点好目标后直接进【闪】询问，不再二次选目标',
        !!dodgeAsk && dodgeAsk.targetGeneralIndex === pickedIdx
        && !s.pendingResponseQueue.some((p: any) => p.type === ResponseType.SKILL_LUANWU_PICK_TARGET),
        queue(s))
}

console.log('[失去体力进濒死不触发遗计]')
{
    // 乱武放弃出杀 = 失去体力，不是受到伤害：濒死被救回后不应询问遗计
    const setup = (seed: number) => {
        const s = build(['jiaxu', 'guojia', 'sunquan'], ['huanggai', 'huatuo', 'zhangfei'], seed)
        const gj = s.generals[4]
        gj.hp = 1
        gj.hand = [card('yj-peach', BasicCardName.PEACH, CardSuit.HEART, 3)]
        s.deck = Array.from({ length: 12 }, (_, i) => card('yjd' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
        return { s, gj }
    }
    // 求桃从当前回合角色开始逆时针询问，濒死者不一定第一个被问；
    // 先让排在前面的角色依次放弃，直到轮到濒死者本人。
    const advanceToDyingAsker = (s: any, dyingIdx: number) => {
        for (let guard = 0; guard < 8; guard++) {
            const head = s.pendingResponseQueue[0]
            if (!head || head.type !== ResponseType.PEACH_SAVE_ASK) return false
            if (head.targetGeneralIndex === dyingIdx) return true
            handleRespond(s, s.generals[head.targetGeneralIndex].playerId, {} as any)
        }
        return false
    }
    {
        const { s, gj } = setup(84)
        loseHp(s, gj, 1)
        const ask = s.pendingResponseQueue.find((p: any) => p.type === ResponseType.PEACH_SAVE_ASK)
        check('失去体力濒死会询问救援', !!ask, queue(s))
        if (ask && advanceToDyingAsker(s, 4)) {
            const rescueRes = handleRespond(s, HUMAN_PLAYER_ID, { action: 'peach', cardId: 'yj-peach' } as any)
            check('救援结算成功', !(rescueRes && 'error' in rescueRes), rescueRes)
            check('失去体力濒死被救回后不询问遗计',
                !s.pendingResponseQueue.some((p: any) => pendingCtx(p).skillId === 'guojia_yiji'),
                queue(s))
        }
    }
    {
        // 对照：真正受到伤害后（濒死被救回）仍然询问遗计
        const { s, gj } = setup(85)
        dealDamage(s, s.generals[0], gj, 1)
        const ask = s.pendingResponseQueue.find((p: any) => p.type === ResponseType.PEACH_SAVE_ASK)
        check('受到伤害濒死也会询问救援', !!ask, queue(s))
        if (ask && advanceToDyingAsker(s, 4)) {
            handleRespond(s, HUMAN_PLAYER_ID, { action: 'peach', cardId: 'yj-peach' } as any)
            check('受到伤害后正常询问遗计',
                s.pendingResponseQueue.some((p: any) => ['guojia_yiji', 'guojia_jie_yiji'].includes(pendingCtx(p).skillId ?? '')),
                queue(s))
        }
    }
}

console.log('[涅槃：濒死时由玩家决定是否发动]')
{
    const setup = (seed: number) => {
        const s = build(['sunquan', 'huatuo', 'jiangwei'], ['pangtong_jie', 'guojia', 'zhenji'], seed)
        // build(humanIds, aiIds)：aiIds 占下标 0–2，庞统在 generals[0]，孙权在 generals[3]
        const pt = s.generals[0]
        pt.hp = 1
        pt.hand = [
            card('np-h1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
            card('np-h2', BasicCardName.DODGE, CardSuit.HEART, 2),
        ]
        pt.equip.armor = card('np-armor', EquipmentCardName.SILVER_LION, CardSuit.SPADE, 2,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
        pt.judgeZone = [card('np-judge', TrickCardName.OVERINDULGENCE, CardSuit.SPADE, 6,
            CardCategory.TRICK, { trickType: 'delayed' })]
        s.deck = Array.from({ length: 12 }, (_, i) => card('npd' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
        dealDamage(s, s.generals[0], pt, 1)
        return { s, pt }
    }

    const { s, pt } = setup(126)
    const npAsk = s.pendingResponseQueue[0]
    check('濒死时涅槃入队询问而不是自动发动',
        npAsk?.type === ResponseType.SKILL_ACTIVATE_CONFIRM
        && pendingCtx(npAsk).skillId === 'pangtong_jie_niepan', queue(s))
    check('涅槃询问排在桃救援询问之前',
        npAsk?.type === ResponseType.SKILL_ACTIVATE_CONFIRM
        && s.pendingResponseQueue.some((p: any) => p.type === ResponseType.PEACH_SAVE_ASK), queue(s))
    check('未发动涅槃时限定技未消耗', !pt.usedLimitedSkills.includes('pangtong_jie_niepan'), pt.usedLimitedSkills)

    const decline = handleRespond(s, AI_PLAYER_ID, { action: 'decline' } as any)
    check('放弃涅槃不报错', !(decline && 'error' in decline), decline)
    check('放弃涅槃不消耗限定技', !pt.usedLimitedSkills.includes('pangtong_jie_niepan'), pt.usedLimitedSkills)
    check('放弃涅槃后继续询问桃救援',
        s.pendingResponseQueue.some((p: any) => p.type === ResponseType.PEACH_SAVE_ASK), queue(s))

    const { s: s2, pt: pt2 } = setup(127)
    const confirm = handleRespond(s2, AI_PLAYER_ID, { action: 'confirm' } as any)
    check('发动涅槃结算成功', !(confirm && 'error' in confirm), confirm)
    check('涅槃后体力回复至3', pt2.hp === 3, `hp=${pt2.hp}`)
    check('涅槃后手牌只剩摸到的三张', pt2.hand.length === 3
        && pt2.hand.every((c: any) => String(c.id).startsWith('npd')), pt2.hand.map((c: any) => c.id))
    check('涅槃后装备区与判定区清空', !pt2.equip.armor && pt2.judgeZone.length === 0,
        { armor: pt2.equip.armor, judge: pt2.judgeZone.length })
    check('涅槃后限定技已消耗', pt2.usedLimitedSkills.includes('pangtong_jie_niepan'), pt2.usedLimitedSkills)
    check('涅槃后获得【覆火】', generalHasSkill(pt2, 'pangtong_jie_fuhuo'), pt2.acquiredSkills)
    check('涅槃救活后作废本次濒死的桃询问',
        !s2.pendingResponseQueue.some((p: any) => p.type === ResponseType.PEACH_SAVE_ASK), queue(s2))
}

console.log('[界庞统：主动涅槃 / 覆火 / 连环增加目标]')
{
    const s = build(['sunquan', 'huatuo', 'jiangwei'], ['pangtong_jie', 'caocao', 'zhenji'], 160)
    const pt = s.generals[0]
    s.activeGeneralIndex = 0
    s.turnPhase = TurnPhase.ACTION
    pt.hp = 1
    pt.hand = [card('np2-a', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.deck = Array.from({ length: 12 }, (_, i) => card('np2d' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    const npRes = handleUseSkill(s, pt.playerId, {
        skillId: 'pangtong_jie_niepan', cardIds: [], targetIndices: [],
    } as any)
    check('出牌阶段可以主动发动涅槃', !(npRes && 'error' in npRes), npRes)
    check('主动涅槃回复至3点体力', pt.hp === 3, `hp=${pt.hp}`)
    check('主动涅槃摸三张牌', pt.hand.length === 3, pt.hand.map((c: any) => c.id))
    check('主动涅槃消耗限定技', pt.usedLimitedSkills.includes('pangtong_jie_niepan'), pt.usedLimitedSkills)

    // 覆火②：造成伤害时改为火焰伤害；覆火①：造成火焰伤害后摸一张
    const foe = s.generals[1]
    const ptHandBefore = pt.hand.length
    const foeHpBefore = foe.hp
    dealDamage(s, pt, foe, 1)
    const fhAsk = findPending(s, 'pangtong_jie_fuhuo_convert')
    check('覆火②造成伤害时询问是否改为火焰伤害', !!fhAsk, queue(s))
    if (fhAsk) {
        s.pendingResponseQueue = [fhAsk]
        const fhRes = handleRespond(s, pt.playerId, { action: 'confirm' } as any)
        check('覆火②改为火焰伤害结算成功', !(fhRes && 'error' in fhRes), fhRes)
        check('覆火②目标受到1点伤害', foe.hp === foeHpBefore - 1, `${foeHpBefore} -> ${foe.hp}`)
        check('覆火①造成火焰伤害后摸一张牌', pt.hand.length === ptHandBefore + 1,
            `${ptHandBefore} -> ${pt.hand.length}`)
    }
}
{
    // 连环：孙权对已横置的曹操出杀，庞统可把同样横置的庞统加为目标
    const s = build(['sunquan', 'huatuo', 'jiangwei'], ['pangtong_jie', 'caocao', 'zhenji'], 161)
    const pt = s.generals[0]
    const cc = s.generals[1]
    const sq = s.generals[3]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.activePlayerFaction = Faction.WARM
    pt.chained = true
    cc.chained = true
    sq.hand = [card('lh-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    sq.equip.weapon = card('lh-w', EquipmentCardName.KYLIN_BOW, CardSuit.HEART, 5,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 5 })
    s.deck = Array.from({ length: 12 }, (_, i) => card('lhd' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    const lhUse = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'lh-slash', targetIndices: [1] } as any)
    check('连环：出杀结算被延后到增加目标询问', !(lhUse && 'error' in lhUse) && !!findPending(s, 'pangtong_jie_lianhuan'),
        lhUse ?? queue(s))
    const lhAsk = findPending(s, 'pangtong_jie_lianhuan')
    if (lhAsk) {
        s.pendingResponseQueue = [lhAsk]
        const lhRes = handleRespond(s, pt.playerId, { action: 'confirm', targetIndices: [0] } as any)
        check('连环：增加目标结算成功', !(lhRes && 'error' in lhRes), lhRes)
        const dodgeAsks = s.pendingResponseQueue.filter((p: any) => p.type === ResponseType.DODGE)
        check('连环：额外目标也需响应【闪】', dodgeAsks.length === 2,
            s.pendingResponseQueue.map((p: any) => p.type))
        check('连环：额外目标无视距离加入结算',
            s.log.some((l: any) => l.text.includes('对【曹操】、【界庞统】使用了')),
            s.log.slice(-6).map((l: any) => l.text))
    }
}
{
    check('界华雄体力上限为6', getGeneralById('huaxiong_jie')?.maxHp === 6,
        getGeneralById('huaxiong_jie')?.maxHp)
    // 耀武：决斗的伤害也是「牌造成的伤害」。势斩造的虚拟【决斗】没有实体卡 id，
    // 旧实现只按 damageCardId 判定，整段跳过；无色按「否则」自己摸一张。
    const s = build(['sunquan', 'huatuo', 'jiangwei'], ['huaxiong_jie', 'caocao', 'zhenji'], 1634)
    const hx = s.generals[0]
    hx.hand = []
    s.deck = Array.from({ length: 6 }, (_, i) => card('yw' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    dealDamage(s, s.generals[3], hx, 1, undefined, { fromDuel: true })
    check('耀武：决斗造成的伤害也触发（虚拟决斗无色，自己摸一张）', hx.hand.length === 1, hx.hand.length)
}
{
    // AI 界庞统：残血且手牌见底时主动涅槃
    const s = build(['sunquan', 'huatuo', 'jiangwei'], ['pangtong_jie', 'caocao', 'zhenji'], 162)
    const pt = s.generals[0]
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    pt.hp = 1
    pt.hand = []
    s.deck = Array.from({ length: 12 }, (_, i) => card('np3d' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    aiAct(s, AI_PLAYER_ID)
    check('AI 界庞统残血时会主动涅槃', pt.usedLimitedSkills.includes('pangtong_jie_niepan'),
        { hp: pt.hp, used: pt.usedLimitedSkills, log: s.log.slice(-4).map((l: any) => l.text) })
}

console.log('[激昂与坚白：由玩家决定摸牌 / 保留哪个花色]')
{
    const s = build(['sunce', 'huatuo', 'jiangwei'], ['caocao', 'guojia', 'zhenji'], 128)
    const sc = s.generals[3]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    sc.hand = [card('jj-slash', BasicCardName.ATTACK, CardSuit.HEART, 7)]
    sc.equip.weapon = card('jj-w', EquipmentCardName.KYLIN_BOW, CardSuit.HEART, 5,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 5 })
    s.deck = Array.from({ length: 12 }, (_, i) => card('jjd' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    const useRes = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'jj-slash', targetIndices: [0] } as any)
    check('红色【杀】的使用结算成功', !(useRes && 'error' in useRes), useRes)
    const jjAsk = findPending(s, 'sunce_jiang')
    check('红色【杀】触发激昂询问', !!jjAsk, queue(s))
    check('未确认激昂时不摸牌', sc.hand.length === 0, `hand=${sc.hand.length}`)
    if (jjAsk) {
        s.pendingResponseQueue = [jjAsk]
        const jjRes = handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        check('激昂结算成功', !(jjRes && 'error' in jjRes), jjRes)
        check('确认激昂后摸一张牌', sc.hand.length === 1, `hand=${sc.hand.length}`)
    }
}
{
    const s = build(['luyusheng_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 129)
    const jb = s.generals[3]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    jb.hand = [
        card('jb-1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('jb-2', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('jb-3', BasicCardName.PEACH, CardSuit.CLUB, 3),
    ]
    jb.equip.weapon = card('jb-w', EquipmentCardName.KYLIN_BOW, CardSuit.HEART, 5,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 5 })
    s.deck = Array.from({ length: 12 }, (_, i) => card('jbd' + i, BasicCardName.PEACH, CardSuit.DIAMOND, (i % 9) + 1))
    const jbUse = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'jb-1', targetIndices: [0] } as any)
    check('坚白的使用结算成功', !(jbUse && 'error' in jbUse), jbUse)
    const jbAsk = findPending(s, 'luyusheng_zu_jianbai')
    const jbOptions = jbAsk ? ((pendingCtx(jbAsk).options as { action: string }[]) ?? []) : []
    check('坚白按手牌花色给出选项', jbOptions.length >= 2, jbOptions)
    if (jbAsk) {
        s.pendingResponseQueue = [jbAsk]
        const jbRes = handleRespond(s, HUMAN_PLAYER_ID, { action: 'keep:heart' } as any)
        check('坚白选花色结算成功', !(jbRes && 'error' in jbRes), jbRes)
        check('坚白保留了所选花色的牌', jb.hand.some((c: any) => c.id === 'jb-2'),
            jb.hand.map((c: any) => `${c.id}:${String(c.suit)}`))
        check('坚白重铸了其它花色的牌', !jb.hand.some((c: any) => c.id === 'jb-3'),
            jb.hand.map((c: any) => c.id))
    }
}

console.log('[曹髦]')
{
    // 忿肆：锁定的【杀】走完整结算（距离、闪），不是直接扣血
    const fs = build(['caomao', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 90)
    const fsCao = fs.generals[3]
    fs.generals[0].hp = 2
    fs.generals[1].hp = 2
    fs.generals[2].hp = 3
    fs.generals[4].hp = 1
    fs.generals[5].hp = 1
    const fsVictim = fs.generals[2]
    fsVictim.hand = []
    fs.activeGeneralIndex = 3
    fs.activePlayerFaction = Faction.WARM
    fs.turnPhase = TurnPhase.TURN_START
    fs.deck = Array.from({ length: 8 }, (_, i) =>
        card('fsd' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    const fsHp = fsCao.hp
    const fsVictimHp = fsVictim.hp
    runTurnStart(fs)
    const fsAsk = findPending(fs, 'caomao_fensi')
    check('忿肆：准备阶段询问目标（由操作者选择，不自动挑人）',
        !!fsAsk && fsVictim.hp === fsVictimHp, queue(fs))
    if (fsAsk) handleRespond(fs, HUMAN_PLAYER_ID, { targetIndex: 2 } as any)
    check('忿肆令所选的体力最高者受到1点伤害', fsVictim.hp === fsVictimHp - 1, `${fsVictimHp} -> ${fsVictim.hp}`)
    const fsDodge = fs.pendingResponseQueue.find((p: any) => p.type === ResponseType.DODGE)
    check('忿肆的【杀】进入闪响应结算', !!fsDodge, queue(fs))
    if (fsDodge) {
        fs.pendingResponseQueue = [fsDodge]
        handleRespond(fs, HUMAN_PLAYER_ID, {} as any)
        check('忿肆的【杀】命中后曹髦受到伤害', fsCao.hp === fsHp - 1, `${fsHp} -> ${fsCao.hp}`)
    }

    // 决讨：出牌阶段开始时询问，确认后依次使用牌堆底的牌直到不能使用
    check('忿肆的视为【杀】不计入曹髦本回合的【杀】次数',
        fs.attackUsedThisTurn === 0, fs.attackUsedThisTurn)

    // 潜龙：普通受伤（非濒死）也要询问
    const ql = build(['caomao', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 93)
    const qlCao = ql.generals[3]
    ql.deck = Array.from({ length: 6 }, (_, i) =>
        card('qld' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    dealDamage(ql, ql.generals[0], qlCao, 1)
    const qlAsk = findPending(ql, 'caomao_qianlong')
    check('潜龙：普通受伤后询问', !!qlAsk, queue(ql))
    if (qlAsk) {
        ql.pendingResponseQueue = [qlAsk]
        handleRespond(ql, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        const qlArrange = ql.pendingResponseQueue.find((p: any) => p.type === ResponseType.SKILL_GUANXING_ARRANGE)
        check('潜龙：确认发动后进入自选牌排列，不由引擎代选',
            !!qlArrange && pendingCtx(qlArrange).mode === 'qianlong'
            && pendingCtx(qlArrange).caomao_qianlong_max === 1,
            queue(ql))
        if (qlArrange) {
            ql.pendingResponseQueue = [qlArrange]
            const qlTooMany = handleRespond(ql, HUMAN_PLAYER_ID, {
                action: 'guanxing', topCardIds: ['qld0', 'qld1'], bottomCardIds: ['qld2'],
            } as any) as { error?: string } | undefined
            check('潜龙：超过已损失体力值的选择被拒',
                !!qlTooMany?.error && qlTooMany.error.includes('至多获得 1 张'), qlTooMany?.error ?? 'no error')
            handleRespond(ql, HUMAN_PLAYER_ID, {
                action: 'guanxing', topCardIds: ['qld1'], bottomCardIds: ['qld2', 'qld0'],
            } as any)
            check('潜龙：按玩家选择获牌并以选择顺序置于牌堆底',
                qlCao.hand.filter((c: any) => c.id === 'qld1').length === 1
                && qlCao.hand.every((c: any) => !['qld0', 'qld2'].includes(c.id))
                && ql.deck.map((c: any) => c.id).join(',') === 'qld3,qld4,qld5,qld2,qld0'
                && !findPending(ql, 'caomao_qianlong'),
                `hand=${qlCao.hand.map((c: any) => c.id)} deck=${ql.deck.map((c: any) => c.id)}`)
        }
    }

    const jt = build(['caomao', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 91)
    const jtCao = jt.generals[3]
    jtCao.hp = 1
    jt.generals[2].hand = []
    jt.deck = [
        card('jt-top', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('jt-bottom', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ]
    beginActionPhase(jt, jtCao)
    const jtAsk = findPending(jt, 'caomao_juetao')
    check('体力为1时出牌阶段开始询问决讨', !!jtAsk, queue(jt))
    if (jtAsk) {
        jt.pendingResponseQueue = [jtAsk]
        const jtDeckBefore = jt.deck.length
        handleRespond(jt, HUMAN_PLAYER_ID, { action: 'confirm', targetIndex: 2 } as any)
        check('决讨从牌堆底取牌使用', jt.deck.length === jtDeckBefore - 1 && jt.deck[0]?.id === 'jt-top',
            jt.deck.map((c: any) => c.id))
        check('决讨标记为已发动', jtCao.usedLimitedSkills.includes('caomao_juetao'), jtCao.usedLimitedSkills)
        const jtDodge = jt.pendingResponseQueue.find((p: any) => p.type === ResponseType.DODGE)
        check('决讨使用的【杀】正常询问闪', !!jtDodge, queue(jt))
        if (jtDodge) {
            jt.pendingResponseQueue = [jtDodge]
            handleRespond(jt, AI_PLAYER_ID, { action: 'pass' } as any)
            check('决讨使用的【杀】照常结算伤害', jt.generals[2].hp === 3, jt.generals[2].hp)
        }
    }

    // 决讨：牌堆底是不能主动使用的【闪】时立刻停止，牌留在牌堆底
    const jt2 = build(['caomao', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 92)
    const jt2Cao = jt2.generals[3]
    jt2Cao.hp = 1
    jt2.deck = [card('jt2-bottom', BasicCardName.DODGE, CardSuit.HEART, 4)]
    jt2.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 3,
        context: { skillId: 'caomao_juetao', skillName: '决讨', caomao_juetao_candidates: [0, 1, 2] },
    }]
    handleRespond(jt2, HUMAN_PLAYER_ID, { action: 'confirm', targetIndex: 0 } as any)
    check('不能使用的牌留在牌堆底并停止',
        jt2.deck.length === 1 && jt2.deck[0].id === 'jt2-bottom' && jt2Cao.hand.length === 0,
        { deck: jt2.deck.map((c: any) => c.id), hand: jt2Cao.hand.map((c: any) => c.id) })
}

console.log('[追忆：目标由玩家指定，死亡时再次发动]')
{
    // 结束阶段：目标由玩家点选，而不是引擎自动取“已损失体力最多”的角色
    const s = build(['bulianshi_jie', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 311)
    const bl = s.generals[3]
    for (const g of s.generals) g.hand = []
    s.generals[0].hp = 1
    s.generals[4].hp = s.generals[4].maxHp - 1
    s.deck = Array.from({ length: 12 }, (_, i) => card('zyd' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 3,
        context: { skillId: 'bulianshi_zhuiyi', skillName: '追忆', endPhaseSkill: true, targetSelectOnActivate: true, maxTargets: 1 },
    }, { type: ResponseType.SKILL_ACTIVATE_CONFIRM, targetGeneralIndex: 0, context: { skillId: 'dummy' } }]
    const zyCtx = ((toClientView(s, HUMAN_PLAYER_ID) as any).pendingResponse?.context) ?? {}
    check('追忆询问声明可提前选目标，候选不含自己',
        zyCtx.targetSelectOnActivate === true && Array.isArray(zyCtx.targetCandidates)
        && zyCtx.targetCandidates.includes(4) && !zyCtx.targetCandidates.includes(3), zyCtx)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', targetIndices: [4] } as any)
    check('追忆令指定角色摸三张牌并回复1点体力',
        s.generals[4].hand.length === 3 && s.generals[4].hp === s.generals[4].maxHp,
        `hand=${s.generals[4].hand.length} hp=${s.generals[4].hp}/${s.generals[4].maxHp}`)
    check('追忆不再自动改成“损失体力最多”的角色', s.generals[0].hand.length === 0, s.generals[0].hand.length)
    check('追忆记录死亡时可再次发动的对象', bl.zhuiyiTargetSeat === 4, bl.zhuiyiTargetSeat)
    check('追忆标记限定技已用', bl.usedLimitedSkills.includes('bulianshi_zhuiyi'), bl.usedLimitedSkills)
}

{
    // 目标不能是自己：整条询问报错，且不消耗限定技
    const s = build(['bulianshi_jie', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 312)
    const bl = s.generals[3]
    s.deck = Array.from({ length: 6 }, (_, i) => card('zyr' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 3,
        context: { skillId: 'bulianshi_zhuiyi', skillName: '追忆', endPhaseSkill: true, targetSelectOnActivate: true, maxTargets: 1 },
    }, { type: ResponseType.SKILL_ACTIVATE_CONFIRM, targetGeneralIndex: 0, context: { skillId: 'dummy' } }]
    const zyRes = handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', targetIndices: [3] } as any)
    check('追忆不能指定自己', !!zyRes && 'error' in zyRes, zyRes)
    check('追忆被拒时不消耗限定技', !bl.usedLimitedSkills.includes('bulianshi_zhuiyi'), bl.usedLimitedSkills)
}

{
    // 阵亡时可以对结束阶段指定的角色再次发动
    const s = build(['bulianshi_jie', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 313)
    const bl = s.generals[3]
    for (const g of s.generals) g.hand = []
    bl.hp = 0
    bl.zhuiyiTargetSeat = 4
    bl.usedLimitedSkills = ['bulianshi_zhuiyi']
    s.generals[4].hp = s.generals[4].maxHp - 1
    s.deck = Array.from({ length: 12 }, (_, i) => card('zydd' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    s.pendingResponseQueue = [{
        type: ResponseType.PEACH_SAVE_ASK,
        targetGeneralIndex: 0,
        context: { dyingGeneralIndex: 3, attackerGeneralIndex: 0, remainingAskers: [], neededHp: 1, dyingFromDamage: true },
    }]
    handleRespond(s, AI_PLAYER_ID, { action: 'decline' } as any)
    check('追忆：阵亡时询问是否再次发动', !!findPending(s, 'bulianshi_zhuiyi_die'), `${queue(s)} alive=${bl.alive}`)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('追忆死亡时再次发动：目标摸三张并回复1点体力',
        s.generals[4].hand.length === 3 && s.generals[4].hp === s.generals[4].maxHp,
        `hand=${s.generals[4].hand.length} hp=${s.generals[4].hp}/${s.generals[4].maxHp}`)
}

{
    // 未发动过追忆就阵亡：没有“其”可选，不再询问
    const s = build(['bulianshi_jie', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 314)
    const bl = s.generals[3]
    bl.hp = 0
    s.pendingResponseQueue = [{
        type: ResponseType.PEACH_SAVE_ASK,
        targetGeneralIndex: 0,
        context: { dyingGeneralIndex: 3, attackerGeneralIndex: 0, remainingAskers: [], neededHp: 1, dyingFromDamage: true },
    }]
    handleRespond(s, AI_PLAYER_ID, { action: 'decline' } as any)
    check('追忆未发动过时阵亡不询问', !findPending(s, 'bulianshi_zhuiyi_die'), queue(s))
}

{
    // AI 会自己挑一个目标发动，不会留空目标被引擎拒绝
    const s = build(['sunquan', 'huatuo', 'xiahoudun'], ['bulianshi_jie', 'guojia', 'zhenji'], 315)
    const bl = s.generals[0]
    s.deck = Array.from({ length: 12 }, (_, i) => card('zyad' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 0,
        context: { skillId: 'bulianshi_zhuiyi', skillName: '追忆', endPhaseSkill: true, targetSelectOnActivate: true, maxTargets: 1 },
    }, { type: ResponseType.SKILL_ACTIVATE_CONFIRM, targetGeneralIndex: 0, context: { skillId: 'dummy' } }]
    aiRespond(s, AI_PLAYER_ID)
    check('追忆：AI 会指定目标并发动',
        bl.usedLimitedSkills.includes('bulianshi_zhuiyi')
        && s.generals.some((g, i) => i !== 0 && g.hand.length === 3),
        `${bl.usedLimitedSkills} ${s.generals.map((g) => g.hand.length)} ${queue(s)}`)
}

console.log('[诱敌：目标由周鲂指定]')
{
    const s = build(['zhoufang', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 321)
    const zf = s.generals[3]
    zf.hand = [card('yd1', TrickCardName.DUEL, CardSuit.SPADE, 9, CardCategory.TRICK)]
    s.generals[0].hand = [card('yd-t0', BasicCardName.ATTACK, CardSuit.CLUB, 5)]
    s.generals[1].hand = [card('yd-t1', BasicCardName.DODGE, CardSuit.HEART, 4)]
    s.deck = Array.from({ length: 8 }, (_, i) => card('ydd' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 3,
        context: { skillId: 'zhoufang_youdi', skillName: '诱敌', endPhaseSkill: true, targetSelectOnActivate: true, maxTargets: 1 },
    }, { type: ResponseType.SKILL_ACTIVATE_CONFIRM, targetGeneralIndex: 0, context: { skillId: 'dummy' } }]
    const ydCtx = ((toClientView(s, HUMAN_PLAYER_ID) as any).pendingResponse?.context) ?? {}
    check('诱敌询问声明可提前选目标，候选不含自己',
        ydCtx.targetSelectOnActivate === true && Array.isArray(ydCtx.targetCandidates)
        && ydCtx.targetCandidates.includes(1) && !ydCtx.targetCandidates.includes(3), ydCtx)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', targetIndices: [1] } as any)
    check('诱敌由指定角色弃置你的一张手牌', s.discard.some((c) => c.id === 'yd1'), s.discard.map((c) => c.id))
    check('诱敌：非杀的黑色牌 → 获得其一张牌并摸一张',
        zf.hand.length === 2 && s.generals[1].hand.length === 0,
        `zf=${zf.hand.map((c) => c.id)} t1=${s.generals[1].hand.length}`)
}

{
    // 淘汰最不值钱那张牌的旧实现：弃置的是随机手牌，弃到【杀】就不获得牌也不摸牌
    const s = build(['zhoufang', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 322)
    const zf = s.generals[3]
    zf.hand = [card('yd2', BasicCardName.ATTACK, CardSuit.HEART, 7)]
    s.generals[0].hand = [card('yd-t2', BasicCardName.DODGE, CardSuit.HEART, 6)]
    s.deck = Array.from({ length: 8 }, (_, i) => card('ydd2' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 3,
        context: { skillId: 'zhoufang_youdi', skillName: '诱敌', endPhaseSkill: true, targetSelectOnActivate: true, maxTargets: 1 },
    }, { type: ResponseType.SKILL_ACTIVATE_CONFIRM, targetGeneralIndex: 0, context: { skillId: 'dummy' } }]
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', targetIndices: [0] } as any)
    check('诱敌：弃置的是【杀】则不获得其牌也不摸牌',
        zf.hand.length === 0 && s.generals[0].hand.length === 1,
        `zf=${zf.hand.length} t0=${s.generals[0].hand.length}`)

    const self = build(['zhoufang', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 323)
    self.generals[3].hand = [card('yd3', BasicCardName.DODGE, CardSuit.HEART, 2)]
    self.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 3,
        context: { skillId: 'zhoufang_youdi', skillName: '诱敌', endPhaseSkill: true, targetSelectOnActivate: true, maxTargets: 1 },
    }]
    const ydSelfRes = handleRespond(self, HUMAN_PLAYER_ID, { action: 'confirm', targetIndices: [3] } as any)
    check('诱敌不能指定自己', !!ydSelfRes && 'error' in ydSelfRes, ydSelfRes)
}

console.log('[断肠：蔡文姬二选一，目标锁定击杀者]')
{
    const s = build(['caiwenji_jie', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 331)
    const cw = s.generals[3]
    cw.hp = 0
    s.pendingResponseQueue = [{
        type: ResponseType.PEACH_SAVE_ASK,
        targetGeneralIndex: 0,
        context: { dyingGeneralIndex: 3, attackerGeneralIndex: 0, remainingAskers: [], neededHp: 1, dyingFromDamage: true },
    }]
    handleRespond(s, AI_PLAYER_ID, { action: 'decline' } as any)
    const dcAsk = findPending(s, 'caiwenji_jie_duanchang_option')
    check('断肠：阵亡时由蔡文姬二选一（不再自由指定角色）',
        dcAsk?.type === ResponseType.SKILL_ACTIVATE_CONFIRM && dcAsk?.targetGeneralIndex === 3, queue(s))
    check('断肠：询问里锁定击杀者（郭嘉，非击杀者不在候选中）',
        pendingCtx(dcAsk).caiwenji_jie_duanchang_killerIndex === 0,
        pendingCtx(dcAsk).caiwenji_jie_duanchang_killerIndex)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'lose' } as any)
    const dcPick = findPending(s, 'caiwenji_jie_duanchang')
    check('断肠：击杀者选择失去一个技能',
        !!dcPick && dcPick.targetGeneralIndex === 0
        && ((pendingCtx(dcPick).options as any[]) ?? []).length > 0, queue(s))
    const dcOpt = ((pendingCtx(dcPick).options as any[]) ?? [])[0]?.action
    handleRespond(s, AI_PLAYER_ID, { action: dcOpt } as any)
    check('断肠：所选技能进入击杀者的 lostSkills',
        (s.generals[0].lostSkills ?? []).includes(dcOpt), s.generals[0].lostSkills)
}
{
    // 选②：击杀者弃置所有牌（手牌 + 装备）
    const s = build(['caiwenji_jie', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 332)
    const cw = s.generals[3]
    cw.hp = 0
    const killer = s.generals[0]
    killer.hand = [card('dc-k1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    killer.equip.weapon = card('dc-k2', EquipmentCardName.KYLIN_BOW, CardSuit.HEART, 5,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 5 })
    s.pendingResponseQueue = [{
        type: ResponseType.PEACH_SAVE_ASK,
        targetGeneralIndex: 0,
        context: { dyingGeneralIndex: 3, attackerGeneralIndex: 0, remainingAskers: [], neededHp: 1, dyingFromDamage: true },
    }]
    handleRespond(s, AI_PLAYER_ID, { action: 'decline' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'discard' } as any)
    check('断肠②：击杀者弃置所有牌（手牌与装备都进弃牌堆）',
        killer.hand.length === 0 && !killer.equip.weapon
        && s.discard.some((c) => c.id === 'dc-k1') && s.discard.some((c) => c.id === 'dc-k2'),
        `hand=${killer.hand.length} weapon=${killer.equip.weapon?.id}`)
}

console.log('[苦渡：可选发动并由杨众选牌与目标]')
{
    const s = build(['yangzhong_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 341)
    const yz = s.generals[3]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.TURN_END
    yz.hand = [
        card('kd1', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('kd2', BasicCardName.DODGE, CardSuit.HEART, 9),
        card('kd3', BasicCardName.PEACH, CardSuit.HEART, 5),
    ]
    s.deck = Array.from({ length: 20 }, (_, i) => card('kdd' + i, BasicCardName.PEACH, CardSuit.CLUB, 7))
    finishTurn(s)
    const kdAsk = findPending(s, 'yangzhong_zu_kudu')
    check('苦渡：结束阶段先询问是否发动，不自动消耗限定技',
        !!kdAsk && !yz.kuduUsed, `${queue(s)} used=${yz.kuduUsed}`)
    const kdCtx = kdAsk ? ((toClientView(s, HUMAN_PLAYER_ID) as any).pendingResponse?.context) ?? {} : {}
    check('苦渡询问声明可选牌与目标',
        kdCtx.cardSelectOnActivate === true && kdCtx.targetSelectOnActivate === true
        && (kdCtx.candidateCardIds ?? []).length === 3, kdCtx)
    s.pendingResponseQueue = [kdAsk, { type: ResponseType.SKILL_ACTIVATE_CONFIRM, targetGeneralIndex: 0, context: { skillId: 'dummy' } } as any].filter(Boolean)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', cardIds: ['kd1', 'kd2'], targetIndex: 1 } as any)
    check('苦渡：按选定牌重铸（进弃牌堆，剩下的手牌不动）',
        s.discard.some((c) => c.id === 'kd1') && s.discard.some((c) => c.id === 'kd2')
        && !yz.hand.some((c) => c.id === 'kd1') && yz.hand.some((c) => c.id === 'kd3'),
        `discard=${s.discard.map((c) => c.id)} hand=${yz.hand.map((c) => c.id)}`)
    check('苦渡：目标为指定角色', yz.kuduTargetIndex === 1, yz.kuduTargetIndex)
    check('苦渡：摸牌次数为点数之差且至多5', yz.kuduRemaining === 5, yz.kuduRemaining)
    check('苦渡：标记限定技已用', yz.kuduUsed === true, yz.kuduUsed)
}

console.log('[诫训：目标由薛综指定，摸♦数张再弃此前次数张]')
{
    const s = build(['xuezong', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 351)
    const jx = s.generals[3]
    jx.hand = [
        card('jx-a', BasicCardName.ATTACK, CardSuit.SPADE, 4),
        // 手牌中的♦牌不计入「场上♦牌数」
        card('jx-hand-d', BasicCardName.PEACH, CardSuit.DIAMOND, 3),
    ]
    jx.judgeZone = [
        card('jx-d1', BasicCardName.DODGE, CardSuit.DIAMOND, 2),
        card('jx-d2', BasicCardName.PEACH, CardSuit.DIAMOND, 3),
    ]
    s.generals[1].hand = []
    s.generals[2].hand = []
    s.generals[4].hand = [card('jx-t4', BasicCardName.DODGE, CardSuit.CLUB, 6)]
    s.generals[5].hand = []
    s.deck = Array.from({ length: 12 }, (_, i) => card('jxd' + i, BasicCardName.PEACH, CardSuit.CLUB, 6))
    jx.jiexunUses = 1
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 3,
        context: { skillId: 'xuezong_jiexun', skillName: '诫训', endPhaseSkill: true, aiConfirm: true, targetSelectOnActivate: true, maxTargets: 1 },
    }, { type: ResponseType.SKILL_ACTIVATE_CONFIRM, targetGeneralIndex: 0, context: { skillId: 'dummy' } }]
    const jxCtx = ((toClientView(s, HUMAN_PLAYER_ID) as any).pendingResponse?.context) ?? {}
    check('诫训询问声明可提前选目标，候选不含自己',
        jxCtx.targetSelectOnActivate === true && Array.isArray(jxCtx.targetCandidates)
        && jxCtx.targetCandidates.includes(4) && !jxCtx.targetCandidates.includes(3), jxCtx)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', targetIndex: 4 } as any)
    check('诫训：只数装备/判定区♦牌（手牌♦不计），摸2张后弃1张',
        s.generals[4].hand.length === 2, s.generals[4].hand.map((c) => c.id))
    check('诫训：发动次数递增', jx.jiexunUses === 2, jx.jiexunUses)
}

console.log('[诫训：弃光目标手牌时不再失去诫训，而把复难改为强化版]')
{
    const s = build(['xuezong', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 353)
    const jx = s.generals[3]
    const target = s.generals[4]
    for (const g of s.generals) {
        g.hand = []
        for (const slot of Object.values(EquipSlot)) g.equip[slot] = undefined as any
    }
    jx.hand = []
    jx.judgeZone = [card('jxu-d1', BasicCardName.DODGE, CardSuit.DIAMOND, 2)]
    target.hand = []
    s.deck = Array.from({ length: 12 }, (_, i) => card('jxud' + i, BasicCardName.PEACH, CardSuit.CLUB, 6))
    jx.jiexunUses = 1
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 3,
        context: { skillId: 'xuezong_jiexun', skillName: '诫训', endPhaseSkill: true, aiConfirm: true, targetSelectOnActivate: true, maxTargets: 1 },
    }]
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', targetIndex: 4 } as any)
    check('诫训弃光目标手牌：仍保留诫训', generalHasSkill(jx, 'xuezong_jiexun') && !(jx.lostSkills ?? []).includes('xuezong_jiexun'),
        { lost: jx.lostSkills, skills: jx.acquiredSkills })
    check('诫训弃光目标手牌：标记复难升级', jx.funanUpgraded === true, jx.funanUpgraded)
}

console.log('[荐降：并列手牌最少时由蒯良蒯越选人]')
{
    const s = build(['kuailiangkuaiyue', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 352)
    const kl = s.generals[3]
    const pair = (prefix: string) => [
        card(prefix + '-1', BasicCardName.ATTACK, CardSuit.SPADE, 5),
        card(prefix + '-2', BasicCardName.DODGE, CardSuit.HEART, 6),
    ]
    kl.hand = pair('jj-kl')
    s.generals[0].hand = pair('jj-0')
    s.generals[1].hand = pair('jj-1')
    s.generals[2].hand = pair('jj-2')
    s.generals[4].hand = [card('jj-4', BasicCardName.PEACH, CardSuit.CLUB, 3)]
    s.generals[5].hand = [card('jj-5', BasicCardName.PEACH, CardSuit.CLUB, 4)]
    s.deck = Array.from({ length: 12 }, (_, i) => card('jjd' + i, BasicCardName.PEACH, CardSuit.CLUB, 7))
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 3,
        context: { skillId: 'kuailiang_jiandjiang', skillName: '荐降', description: '令全场手牌数最少的一名角色摸一张牌' },
    }]
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    const jjAsk = findPending(s, 'kuailiang_jiandjiang_target')
    const jjCands = (pendingCtx(jjAsk).candidateIndices as number[]) ?? []
    check('荐降：并列最少时由持有者选择，而不是自动取第一个',
        jjAsk?.type === ResponseType.SKILL_CHOOSE_TARGET && jjCands.length === 2
        && jjCands.includes(4) && jjCands.includes(5), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 5 } as any)
    check('荐降：摸牌的是被选中的那名角色',
        s.generals[5].hand.length === 2 && s.generals[4].hand.length === 1,
        `g4=${s.generals[4].hand.length} g5=${s.generals[5].hand.length}`)
}

console.log('[绝途：保留花色由族杨众选，弃牌者也由他指定]')
{
    const s = build(['yangzhong_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 361)
    const yz = s.generals[3]
    s.activeGeneralIndex = 3
    s.turnSerial = 1
    s.turnPhase = TurnPhase.DISCARD
    yz.hand = [
        card('jt-s1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('jt-s2', BasicCardName.DODGE, CardSuit.SPADE, 8),
        card('jt-h1', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    s.generals[0].hand = [card('jt-v0', BasicCardName.DODGE, CardSuit.CLUB, 5)]
    s.generals[1].hand = []
    s.generals[2].hand = []
    triggerJueTu(s, yz)
    const jtKeep = findPending(s, 'yangzhong_zu_juetu_keep')
    check('绝途：同花色多出来的牌交给族杨众自己选',
        jtKeep?.type === ResponseType.SKILL_ACTIVATE_CONFIRM
        && ((pendingCtx(jtKeep).candidateCardIds as string[]) ?? []).length === 3, queue(s))
    s.pendingResponseQueue.push({ type: ResponseType.SKILL_ACTIVATE_CONFIRM, targetGeneralIndex: 0, context: { skillId: 'dummy' } } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', cardIds: ['jt-s2', 'jt-h1'] } as any)
    check('绝途：只保留选定的牌，其余置入弃牌堆',
        yz.hand.length === 2 && yz.hand.some((c) => c.id === 'jt-s2') && yz.hand.some((c) => c.id === 'jt-h1')
        && s.discard.some((c) => c.id === 'jt-s1'),
        `hand=${yz.hand.map((c) => c.id)} discard=${s.discard.map((c) => c.id)}`)
    const jtTarget = findPending(s, 'yangzhong_zu_juetu_target')
    check('绝途：随后由族杨众指定弃牌的角色',
        jtTarget?.type === ResponseType.SKILL_CHOOSE_TARGET
        && ((pendingCtx(jtTarget).candidateIndices as number[]) ?? []).includes(0), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    const jtPick = s.pendingResponseQueue[0]
    check('绝途：由被指定的角色自己决定弃哪一张手牌',
        pendingCtx(jtPick).skillId === 'yangzhong_zu_juetu_discard' && jtPick.targetGeneralIndex === 0, queue(s))
    const jtHpBefore = s.generals[0].hp
    handleRespond(s, s.generals[0].playerId, { action: 'confirm', cardIds: ['jt-v0'] } as any)
    check('绝途：弃置的牌花色不在其手牌中则造成1点伤害',
        s.generals[0].hp === jtHpBefore - 1 && s.discard.some((c) => c.id === 'jt-v0'),
        `hp=${s.generals[0].hp} discard=${s.discard.map((c) => c.id)}`)
}

{
    // 每种花色本来就只有一张：不问保留，直接进入指定弃牌者；弃置的花色手上有则不受伤
    const s = build(['yangzhong_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 362)
    const yz = s.generals[3]
    s.activeGeneralIndex = 3
    s.turnSerial = 1
    s.turnPhase = TurnPhase.DISCARD
    yz.hand = [
        card('jt2-s', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('jt2-h', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    s.generals[0].hand = [card('jt2-v0', BasicCardName.DODGE, CardSuit.HEART, 5)]
    s.generals[1].hand = []
    s.generals[2].hand = []
    triggerJueTu(s, yz)
    check('绝途：没有同花色重复时不再询问保留',
        !findPending(s, 'yangzhong_zu_juetu_keep') && !!findPending(s, 'yangzhong_zu_juetu_target'), queue(s))
    const jt2Hp = s.generals[0].hp
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    handleRespond(s, s.generals[0].playerId, { action: 'confirm', cardIds: ['jt2-v0'] } as any)
    check('绝途：弃置的花色族杨众手上有则不受伤',
        s.generals[0].hp === jt2Hp, `hp=${s.generals[0].hp}`)
}

{
    // 锁定技：玩家在询问上点「放弃」也照常结算，不能把弃牌阶段卡住
    const s = build(['yangzhong_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 363)
    const yz = s.generals[3]
    s.activeGeneralIndex = 3
    s.turnSerial = 1
    s.turnPhase = TurnPhase.DISCARD
    yz.hand = [
        card('jt3-s1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('jt3-s2', BasicCardName.DODGE, CardSuit.SPADE, 8),
        card('jt3-h1', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    s.generals[0].hand = [card('jt3-v0', BasicCardName.DODGE, CardSuit.CLUB, 5)]
    s.generals[1].hand = []
    s.generals[2].hand = []
    triggerJueTu(s, yz)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('绝途是锁定技：点放弃也照样每种花色留一张并继续问弃牌者',
        yz.hand.length === 2 && yz.hand.some((c) => c.id === 'jt3-h1')
        && !!findPending(s, 'yangzhong_zu_juetu_target'),
        `hand=${yz.hand.map((c) => c.id)} ${queue(s)}`)
}

console.log('[寒冰剑：放弃发动时按真实伤害结算]')
{
    // 酒杀命中后询问寒冰剑，放弃发动不能只结算基础 1 点：伤害要在放弃时按当前局面重算
    const setupIce = () => {
        const s = build(['sunquan', 'huatuo', 'caocao'], ['guojia', 'zhenji', 'xiahoudun'], 321)
        const atk = s.generals[3]
        const target = s.generals[1]
        s.activeGeneralIndex = 3
        s.activePlayerFaction = Faction.WARM
        s.turnPhase = TurnPhase.ACTION
        s.turnSerial = 9
        atk.hand = [
            card('ice-wine', BasicCardName.WINE, CardSuit.DIAMOND, 9),
            card('ice-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        ]
        atk.equip.weapon = card('ice-sword', EquipmentCardName.ICE_SWORD, CardSuit.SPADE, 1,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 2 })
        target.hand = [
            card('ice-t1', BasicCardName.DODGE, CardSuit.HEART, 3),
            card('ice-t2', BasicCardName.DODGE, CardSuit.HEART, 4),
        ]
        s.deck = Array.from({ length: 10 }, (_, i) => card(`ice-d${i}`, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
        return { s, atk, target }
    }

    {
        const { s, target } = setupIce()
        const hpBefore = target.hp
        handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'ice-wine', targetIndices: [] } as any)
        handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'ice-slash', targetIndices: [1] } as any)
        handleRespond(s, AI_PLAYER_ID, { cardIds: [] } as any)
        check('寒冰剑：命中后先询问是否弃牌代替伤害', !!findPending(s, 'equip_ice_sword'), queue(s))
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('寒冰剑放弃发动：酒杀按 2 点结算，而不是 1 点',
            target.hp === hpBefore - 2, `hp=${target.hp}/${target.maxHp}`)
        check('寒冰剑放弃发动：日志记下【酒】加成',
            s.log.some((l) => l.text.includes('【酒】加成')), s.log.slice(-6).map((l) => l.text))
    }
    {
        const { s, target } = setupIce()
        const hpBefore = target.hp
        handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'ice-wine', targetIndices: [] } as any)
        handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'ice-slash', targetIndices: [1] } as any)
        handleRespond(s, AI_PLAYER_ID, { cardIds: [] } as any)
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'hand' } as any)
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'hand' } as any)
        check('寒冰剑发动：弃两张牌且不造成伤害',
            target.hp === hpBefore && target.hand.length === 0 && s.pendingResponseQueue.length === 0,
            `hp=${target.hp} hand=${target.hand.length} ${queue(s)}`)
    }
}

console.log('[麒麟弓：询问只做伤害预览，结算时才消耗一次性加成]')
{
    const setupKylin = () => {
        const s = build(['jianyong', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 322)
        const atk = s.generals[3]
        const first = s.generals[1]
        const second = s.generals[2]
        s.activeGeneralIndex = 3
        s.activePlayerFaction = Faction.WARM
        s.turnPhase = TurnPhase.ACTION
        s.turnSerial = 9
        atk.hand = [card('kb-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
        atk.equip.weapon = card('kb-bow', EquipmentCardName.KYLIN_BOW, CardSuit.SPADE, 5,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 5 })
        atk.qiaoshuoWin = true   // 巧说：这一刀可以多指定一个目标
        atk.paoxiaoBonus = true  // 咆哮②：一次性 +1，询问阶段不能被提前消耗
        first.equip.plus_horse = card('kb-plus', EquipmentCardName.PLUS_HORSE, CardSuit.HEART, 5,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.PLUS_HORSE })
        first.hand = [card('kb-f1', BasicCardName.PEACH, CardSuit.HEART, 3)]
        second.hand = [card('kb-f2', BasicCardName.PEACH, CardSuit.HEART, 4)]
        s.deck = Array.from({ length: 10 }, (_, i) => card(`kb-d${i}`, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
        return { s, atk, first, second }
    }

    {
        const { s, atk, first, second } = setupKylin()
        handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'kb-slash', targetIndices: [1, 2] } as any)
        handleRespond(s, AI_PLAYER_ID, { cardIds: [] } as any)
        const bow = findPending(s, 'equip_kylin_bow_auto')
        check('麒麟弓询问里给出真实伤害预览', !!bow && pendingCtx(bow).killDamage === 2, pendingCtx(bow).killDamage)
        check('麒麟弓询问不提前消耗咆哮加成', atk.paoxiaoBonus === true, atk.paoxiaoBonus)
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('放弃麒麟弓：第一目标仍受咆哮加成的 2 点',
            first.hp === first.maxHp - 2, `hp=${first.hp}/${first.maxHp}`)
        handleRespond(s, AI_PLAYER_ID, { cardIds: [] } as any)
        if (findPending(s, 'xiahoudun_ganglie')) {
            handleRespond(s, AI_PLAYER_ID, { action: 'decline' } as any)
        }
        check('放弃麒麟弓：第二目标只受 1 点（咆哮已被第一次伤害消耗）',
            second.hp === second.maxHp - 1, `hp=${second.hp}/${second.maxHp}`)
    }
    {
        const { s, first } = setupKylin()
        handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'kb-slash', targetIndices: [1, 2] } as any)
        handleRespond(s, AI_PLAYER_ID, { cardIds: [] } as any)
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        check('发动麒麟弓：弃掉坐骑', !first.equip.plus_horse && s.discard.some(c => c.id === 'kb-plus'),
            `horse=${first.equip.plus_horse?.id ?? 'none'}`)
        check('发动麒麟弓（自动弃坐骑）：日志写明坐骑的花色点数牌名',
            s.log.some(l => l.text.includes('弃了【甄姬】的坐骑♥5【+1马】')),
            s.log.map(l => l.text).join(' | '))
        check('发动麒麟弓：伤害照常结算（2 点）', first.hp === first.maxHp - 2,
            `hp=${first.hp}/${first.maxHp}`)
    }
    {
        // 两匹马时手动选择：+1马 / -1马 日志同样写出具体牌
        const { s, first } = setupKylin()
        first.equip.minus_horse = card('kb-minus', EquipmentCardName.MINUS_HORSE, CardSuit.DIAMOND, 4,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.MINUS_HORSE })
        handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'kb-slash', targetIndices: [1] } as any)
        handleRespond(s, AI_PLAYER_ID, { cardIds: [] } as any)
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        const choice = s.pendingResponseQueue.find(p => p.type === ResponseType.EQUIP_KYLIN_BOW_CHOICE)
        check('麒麟弓两匹马：确认后由使用者选择弃哪匹', !!choice, queue(s))
        if (choice) handleRespond(s, HUMAN_PLAYER_ID, { action: 'plus' } as any)
        check('麒麟弓手动选+1马：日志写明花色点数牌名',
            !first.equip.plus_horse && s.log.some(l => l.text.includes('弃了【甄姬】的+1马♥5【+1马】')),
            s.log.map(l => l.text).join(' | '))
    }
}

console.log('[王粲：散文]')
{
    const s = build(['wangcan', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 354)
    const wc = s.generals[3]
    s.turnSerial = 301
    s.pendingResponseQueue = []
    wc.hand = [card('wc-sw-old', BasicCardName.PEACH, CardSuit.CLUB, 5)]
    const gained = card('wc-sw-new', BasicCardName.PEACH, CardSuit.HEART, 3)
    wc.hand.push(gained)
    s.deck = [
        card('wc-sw-d1', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('wc-sw-d2', BasicCardName.DODGE, CardSuit.HEART, 4),
        ...Array.from({ length: 6 }, (_, i) => card('wc-sw-dx' + i, BasicCardName.ATTACK, CardSuit.CLUB, 6)),
    ]
    runCardGainHooks(s, wc, [gained.id], new Map(), new Map())
    const ask = s.pendingResponseQueue.find(p => p.type === ResponseType.SKILL_ACTIVATE_CONFIRM
        && pendingCtx(p).skillId === 'wangcan_sanwen')
    check('散文：获得已有同名牌时询问', !!ask, queue(s))
    if (ask) {
        s.pendingResponseQueue = [ask]
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        check('散文：弃置新获得的同名牌', !wc.hand.some(c => c.id === 'wc-sw-new'), wc.hand.map(c => c.id))
        check('散文：保留原有同名牌', wc.hand.some(c => c.id === 'wc-sw-old'), wc.hand.map(c => c.id))
        check('散文：摸弃牌数两倍的牌', wc.hand.length === 3, wc.hand.map(c => c.id))
        check('散文：记录本回合已发动', wc.wangcanSanwenTurn === s.turnSerial, wc.wangcanSanwenTurn)
    }
}

console.log('[王粲：七哀]')
{
    const s = build(['wangcan', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 355)
    const wc = s.generals[3]
    wc.hp = 1
    wc.hand = []
    for (const g of s.generals) g.hand = []
    s.generals[0].hand = [card('wc-qa-1', BasicCardName.ATTACK, CardSuit.SPADE, 5)]
    s.generals[1].hand = [card('wc-qa-2', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s.deck = Array.from({ length: 10 }, (_, i) => card('wc-qa-d' + i, BasicCardName.PEACH, CardSuit.CLUB, 7))
    s.pendingResponseQueue = []
    dealDamage(s, s.generals[0], wc, 1)
    const ask = s.pendingResponseQueue.find(p => p.type === ResponseType.SKILL_ACTIVATE_CONFIRM
        && pendingCtx(p).skillId === 'wangcan_qiai')
    check('七哀：进入濒死时询问发动', !!ask, queue(s))
    if (ask) {
        s.pendingResponseQueue = [ask]
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        let guard = 0
        while (guard++ < 5) {
            const pick = s.pendingResponseQueue.find(p => p.type === ResponseType.SKILL_PICK_CARD
                && pendingCtx(p).skillId === 'wangcan_qiai')
            if (!pick) break
            const giver = s.generals[pick.targetGeneralIndex]
            const cid = giver.hand[0]?.id ?? Object.values(giver.equip).filter((c): c is any => !!c)[0]?.id
            handleRespond(s, giver.playerId, { cardIds: [cid] } as any)
        }
        check('七哀：所有其他角色各交给一张牌',
            ['wc-qa-1', 'wc-qa-2'].every(id => wc.hand.some(c => c.id === id)), wc.hand.map(c => c.id))
        check('七哀：标记限定技已用', wc.usedLimitedSkills.includes('wangcan_qiai'), wc.usedLimitedSkills)
    }
}

console.log('[王粲：登楼]')
{
    const s = build(['wangcan', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 356)
    const wc = s.generals[3]
    s.activeGeneralIndex = 3
    s.turnSerial = 302
    s.pendingResponseQueue = []
    s.discard = []
    wc.hand = []
    wc.usedLimitedSkills = []
    s.deck = [
        card('wc-dl-basic', BasicCardName.PEACH, CardSuit.HEART, 4),
        card('wc-dl-e1', EquipmentCardName.CROSSBOW, CardSuit.CLUB, 1, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON }),
        card('wc-dl-neg', TrickCardName.NEGATE, CardSuit.SPADE, 11, CardCategory.TRICK, { trickType: TrickType.INSTANT }),
        card('wc-dl-e2', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR }),
        ...Array.from({ length: 6 }, (_, i) => card('wc-dl-d' + i, BasicCardName.ATTACK, CardSuit.CLUB, 6)),
    ]
    handleEndTurn(s, HUMAN_PLAYER_ID)
    const ask = s.pendingResponseQueue.find(p => p.type === ResponseType.SKILL_ACTIVATE_CONFIRM
        && pendingCtx(p).skillId === 'wangcan_denglou')
    check('登楼：结束阶段无手牌时询问发动', !!ask, queue(s))
    if (ask) {
        s.pendingResponseQueue = [ask]
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        check('登楼：观看的四张中基本牌直接获得', wc.hand.some(c => c.id === 'wc-dl-basic'), wc.hand.map(c => c.id))
        check('登楼：标记限定技已用', wc.usedLimitedSkills.includes('wangcan_denglou'), wc.usedLimitedSkills)
        const choose1 = s.pendingResponseQueue.find(p => p.type === ResponseType.SKILL_ACTIVATE_CONFIRM
            && pendingCtx(p).skillId === 'wangcan_denglou' && pendingCtx(p).wangcan_denglou_stage === 'choose')
        check('登楼：只列出能使用的非基本牌',
            !!choose1
            && (pendingCtx(choose1).options ?? []).some(o => o.action === 'use:wc-dl-e1')
            && (pendingCtx(choose1).options ?? []).some(o => o.action === 'use:wc-dl-e2')
            && !(pendingCtx(choose1).options ?? []).some(o => o.action === 'use:wc-dl-neg'),
            choose1 ? pendingCtx(choose1).options : queue(s))
        if (choose1) {
            handleRespond(s, HUMAN_PLAYER_ID, { action: 'use:wc-dl-e1' } as any)
            const choose2 = s.pendingResponseQueue.find(p => p.type === ResponseType.SKILL_ACTIVATE_CONFIRM
                && pendingCtx(p).skillId === 'wangcan_denglou' && pendingCtx(p).wangcan_denglou_stage === 'choose')
            check('登楼：使用一张后继续询问剩余牌', !!choose2, queue(s))
            if (choose2) {
                handleRespond(s, HUMAN_PLAYER_ID, { action: 'use:wc-dl-e2' } as any)
            }
        }
        check('登楼：按顺序使用了其中的非基本牌装备',
            wc.equip.weapon?.id === 'wc-dl-e1' && wc.equip.armor?.id === 'wc-dl-e2',
            { weapon: wc.equip.weapon?.id, armor: wc.equip.armor?.id })
        check('登楼：不能使用的非基本牌置入弃牌堆',
            s.discard.some(c => c.id === 'wc-dl-neg'), s.discard.map(c => c.id))
    }
}

finishChecks('检查')
