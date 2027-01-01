/**
 * 单机引擎回归检查：引擎机制与模式规则（不针对具体武将）
 * 全部用例使用固定随机种子，失败时退出码非 0。
 */
import {
    Faction,
    GamePhase,
    TurnPhase,
    CardSuit,
    CardCategory,
    ActionUnitType,
    BasicCardName,
    TrickCardName,
    EquipSlot,
    EquipmentCardName,
    ResponseType,
    TrickType,
} from 'sgsoffline-shared'
import { pendingCtx } from '../../src/engine/pending-context'
import { arenaVerdict } from './arena-verdict'
import { getAttackRange, addLog, toClientView } from '../../src/engine/game-state'
import { GENERALS, getGeneralById, getGeneralName } from '../../src/engine/generals'
import {
    dealDamage,
    handleRespond,
    handleNegateRespond,
    handleUseCard,
    handleUseSkill,
    negateWindowTimeout,
    processAutoExecutePending,
    syncCardState,
    performSkillJudge,
    maybeHongyuan,
    triggerKingdomChoose,
    resolveJueweiRepeat,
} from '../../src/engine/game-actions'
import { slashDamageOpts } from '../../src/engine/game-actions/card-play'
import { loseHp } from '../../src/engine/game-actions/damage'
import { flipGeneral } from '../../src/engine/game-actions/respond-tail'
import { resolveJudge } from '../../src/engine/turn-judge-phase'
import { discardCardsOf, flushCentralZone, getCentralCards, getDiscardPileCards, markCentralCard, recoverHp, slashQuota } from '../../src/engine/game-actions/base'
import { triggerXianfuChooseAll } from '../../src/engine/game-actions/setup'
import { enterDyingState, handleDeath } from '../../src/engine/game-actions/dying'
import { HUMAN_PLAYER_ID, AI_PLAYER_ID, HUMAN2_PLAYER_ID, createLocalMatch, localPickGeneral } from '../../src/engine/local-match'
import { forcedLineup } from '../harness'
import {
    finishJudgePhaseAndContinue,
    handleEndTurn,
    chooseActionUnit,
    runTurnStart,
    handleDiscard,
    startJudgePhase,
    resumeStalledTurn,
} from '../../src/engine/turn-manager'
import { getTurnOrderedTargets } from '../../src/engine/game-actions/card-play-tail'
import { changeMaxHp } from '../../src/engine/game-actions/base'
import { generalHasSkill } from '../../src/engine/skill-state'
import { cardUseInfo } from '../../src/engine/legal-actions'
import { aiAct, aiRespond, takePlayTrace } from '../../src/engine/local-ai'
import { classifyMistake } from './_mistakes'
import { ensureDeck, drawCards } from '../../src/engine/deck'
import { rememberCards } from '../../src/engine/ai-memory'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'
import { beginMatchLog, captureSnapshot, detectKeyEvents } from '../../src/engine/match-log'
import { skillUseBlocked } from '../../src/engine/skill-limit'
import { createPairMatch, pairPickGeneral } from '../../src/modes/HappyPair/pair-match'
import { createLandlordMatch, landlordPickGeneral } from '../../src/modes/FightTheLandlord/landlord-match'
import { ensureBattleStats, noteDeckDraws, noteSkillUsed } from '../../src/engine/combat-stats'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { respondPromptAllowed } from '../../src/pages/game/respond-prompt'
import { negateAlertText } from '../../src/engine/negate-alert'
import { conversionTag, conversionYangOf } from '../../src/engine/conversion-skill'

console.log('[响应失误]')
{
    const base = { seed: 1, step: 7, round: 2, activeIndex: 0 }
    const kindOf = (respond: any) => classifyMistake({ ...base, respond })?.kind ?? null
    check('低价值无懈仍打出 → wasted-negate',
        kindOf({ pendingType: 'negate', targetIndex: 3, chosen: 'negate:play',
            candidates: [], meta: { negateValue: 40, teamNegates: 2 } }) === 'wasted-negate')
    check('高价值无懈放弃 → missed-critical-negate',
        kindOf({ pendingType: 'negate', targetIndex: 3, chosen: 'negate:pass',
            candidates: [], meta: { negateValue: 95, teamNegates: 2 } }) === 'missed-critical-negate')
    check('有闪且非留闪却硬吃致死伤害 → dodge-decline-lethal',
        kindOf({ pendingType: ResponseType.DODGE, targetIndex: 0, chosen: `${ResponseType.DODGE}:decline`,
            candidates: [], meta: { dodgeAvailable: true, hold: { hold: false }, currentDamage: 2, hp: 2 } })
        === 'dodge-decline-lethal')
    check('主动留闪不算失误',
        kindOf({ pendingType: ResponseType.DODGE, targetIndex: 0, chosen: `${ResponseType.DODGE}:decline`,
            candidates: [], meta: { dodgeAvailable: true, hold: { hold: true }, currentDamage: 1, hp: 2 } }) === null)
    check('团队指定后位付桃的放弃不算失误',
        kindOf({ pendingType: ResponseType.PEACH_SAVE_ASK, targetIndex: 1, chosen: 'peach_save_ask:decline',
            candidates: [], meta: { payer: 2, options: [{ index: 2, label: '桃', cost: 100 }] } }) === null)
}

console.log('[结算修复]')
{
    // 骁果：目标体力健康时也要询问（旧实现只在体力<=2时问）
    const s = build(['sunquan', 'huatuo', 'guojia'], ['yuejin', 'caocao', 'zhenji'])
    s.generals[0].hand = [card('xg1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    for (const g of s.generals) g.hasActed = false
    s.activeGeneralIndex = 4
    s.activePlayerFaction = Faction.WARM
    s.generals[4].hand = []
    s.generals[4].hp = s.generals[4].maxHp
    handleEndTurn(s, HUMAN_PLAYER_ID)
    check('骁果在目标满血时也询问', !!findPending(s, 'yuejin_xiaoguo'), queue(s))
}

{
    // 拒战（阳）：询问要在【闪】之前
    const s = build(['yanyan', 'caocao', 'zhenji'], ['sunquan', 'huatuo', 'guojia'])
    s.generals[3].juzhanYang = true
    s.generals[3].hand = []
    s.generals[2].hand = [card('jz1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.activeGeneralIndex = 2
    s.activePlayerFaction = Faction.COOL
    handleUseCard(s, AI_PLAYER_ID, { cardId: 'jz1', targetIndices: [3] } as any)
    check('拒战在出闪之前询问', queue(s)[0] === 'skill_activate_confirm/yanyan_juzhan', queue(s))
}

{
    // 铁索：一次属性伤害只沿链传导一轮（传导排在濒死结算之后，由 autoExecute 执行）
    const s = build(['caocao', 'zhenji', 'xiahoudun'], ['sunquan', 'huatuo', 'guojia'])
    for (const g of s.generals) { g.hp = g.maxHp; g.chained = true; g.hand = [] }
    dealDamage(s, null, s.generals[0], 1, undefined, { nature: 'thunder' })
    check('铁索连环：传导先入队，不立即结算',
        s.generals.slice(1).every((g) => g.hp === g.maxHp) && !!findPending(s, 'tie_chain_transmit'),
        s.generals.map((g) => g.hp))
    processAutoExecutePending(s)
    check('铁索连环只传导一轮', s.generals.every((g) => g.hp === g.maxHp - 1), s.generals.map((g) => g.hp))
    check('传导后全部重置', s.generals.every((g) => !g.chained))
}

{
    // 重铸【铁索连环】：重铸只弃牌摸牌、不做牌面结算，fx 必须标记 recast，
    // 语音层据此播「重铸」台词，而不是被重铸牌的「铁索连环」牌名台词。
    const s = build(['sunquan', 'huatuo', 'guojia'], ['caocao', 'zhenji', 'xiahoudun'])
    const g = s.generals[3]
    g.hand = [card('rc1', TrickCardName.IRON_CHAIN, CardSuit.SPADE, 4, CardCategory.TRICK, { trickType: 'instant' })]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    const outcome = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'rc1', targetIndices: [], extra: { recast: true } })
    const fx = s.fx?.[s.fx.length - 1]
    check('重铸铁索连环：fx 标记 recast 且保留牌名（语音据此改播重铸）',
        !(outcome && 'error' in outcome)
        && fx?.kind === 'use' && fx.recast === true && fx.cardName === TrickCardName.IRON_CHAIN, { outcome, fx })
    check('重铸铁索连环：日志记为重铸，且不横置任何角色',
        s.log.some((e) => e.text.includes('重铸') && e.text.includes('【铁索连环】') && /[♠♥♣♦]/.test(e.text))
        && s.generals.every((x) => !x.chained),
        { tail: s.log.slice(-2).map((e) => e.text), chained: s.generals.map((x) => x.chained) })
}

{
    // 慷忾：必须是“成为【杀】目标后”立刻询问，排在出【闪】/伤害之前；
    // 曹昂自己成为【杀】的目标时也满足“一名角色”且距离 0≤1，应正常询问。
    const s = build(['sunquan', 'caocao', 'caoang'], ['caocao', 'zhenji', 'xiahoudun'])
    s.generals[3].hand = [card('kk1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'kk1', targetIndices: [4] } as any)
    check('慷忾：成为【杀】目标后先于出【闪】询问',
        queue(s)[0] === 'skill_activate_confirm/caoang_kangkai'
        && queue(s).some((q: string) => q.startsWith('dodge')), queue(s))

    const s2 = build(['sunquan', 'caocao', 'caoang'], ['caocao', 'zhenji', 'xiahoudun'])
    s2.generals[4].hand = [card('kk2', BasicCardName.ATTACK, CardSuit.SPADE, 8)]
    s2.generals[5].hand = [card('kk2-gift', BasicCardName.DODGE, CardSuit.HEART, 13)]
    s2.deck = [card('kk2-draw', BasicCardName.DODGE, CardSuit.DIAMOND, 2)]
    s2.activeGeneralIndex = 4
    s2.activePlayerFaction = Faction.WARM
    const kkUseRes = handleUseCard(s2, HUMAN_PLAYER_ID, { cardId: 'kk2', targetIndices: [5] } as any)
    const kkSelf = findPending(s2, 'caoang_kangkai')
    check('慷忾：曹昂自己成为【杀】目标后也询问（先于出闪）',
        !(kkUseRes && 'error' in kkUseRes)
        && queue(s2)[0] === 'skill_activate_confirm/caoang_kangkai'
        && kkSelf?.targetGeneralIndex === 5
        && queue(s2).some((q: string) => q.startsWith('dodge')), JSON.stringify({ res: kkUseRes, q: queue(s2) }))
    const kkSelfConfirm = handleRespond(s2, s2.generals[5].playerId, { action: 'confirm' } as any)
    // 规则：曹昂成为自己使用的【杀】的目标时只结算“摸一张牌”，不进入交牌选择
    check('慷忾：曹昂自己成为目标时确认后摸 1 张且不进入交牌选择',
        !(kkSelfConfirm && 'error' in kkSelfConfirm)
        && s2.generals[5].hand.length === 2
        && !findPending(s2, 'caoang_kangkai')
        && queue(s2)[0]?.startsWith('dodge')
        && s2.log.some(e => e.text.includes('慷忾') && e.text.includes('摸一张牌')),
        JSON.stringify({ res: kkSelfConfirm, q: queue(s2) }))
}

{
    // 报 bug（种子 3303546839，a40）：响应日志也应显示实体牌的花色点数，而不是只有【闪】/【杀】牌名
    const s = build(['sunquan', 'huatuo', 'machao'], ['caocao', 'guojia', 'zhenji'], 734)
    const t = s.generals[3]
    t.hand = [card('log-dodge', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s.pendingResponseQueue = [{
        type: ResponseType.DODGE, targetGeneralIndex: 3,
        context: { attackerGeneralIndex: 0, dodgesReceived: 0, requiredDodges: 1 },
    }]
    handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'log-dodge' } as any)
    check('日志：出【闪】响应显示花色点数（♥2【闪】（1/1））',
        s.log.some((e) => e.text.includes('♥2【闪】（1/1）')),
        s.log.map((e) => e.text))

    const s2 = build(['sunquan', 'huatuo', 'machao'], ['caocao', 'guojia', 'zhenji'], 735)
    const t2 = s2.generals[3]
    t2.hand = [card('log-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s2.pendingResponseQueue = [{
        type: ResponseType.ATTACK_DUEL, targetGeneralIndex: 3,
        context: { initiatorGeneralIndex: 0, duelTargetIndex: 3, requiredAttacks: 1, attacksReceived: 0 },
    }]
    handleRespond(s2, HUMAN_PLAYER_ID, { cardId: 'log-slash' } as any)
    check('日志：决斗出【杀】响应显示花色点数（♠7【杀】（1/1））',
        s2.log.some((e) => e.text.includes('♠7【杀】（1/1）')),
        s2.log.map((e) => e.text))
}

{
    // 龙胆（SP赵云）：手牌里的【杀】可以当【闪】打出，日志要写清是「龙胆」而不是普通出【闪】
    const s = build(['zhaoyun_sp', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 731)
    const zd = s.generals[3]
    zd.hand = [card('ld-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.pendingResponseQueue = [{
        type: ResponseType.DODGE, targetGeneralIndex: 3,
        context: { attackerGeneralIndex: 0, dodgesReceived: 0, requiredDodges: 1 },
    }]
    const res = handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'ld-slash' } as any)
    check('龙胆：【杀】可以当【闪】打出',
        !(res && 'error' in res) && zd.hand.length === 0
        && s.log.some(e => e.text.includes('发动【龙胆】')), { res, hand: zd.hand.length })

    const s2 = build(['sunquan', 'huatuo', 'machao'], ['caocao', 'guojia', 'zhenji'], 732)
    const plain = s2.generals[3]
    plain.hand = [card('ld-slash2', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s2.pendingResponseQueue = [{
        type: ResponseType.DODGE, targetGeneralIndex: 3,
        context: { attackerGeneralIndex: 0, dodgesReceived: 0, requiredDodges: 1 },
    }]
    const bad = handleRespond(s2, HUMAN_PLAYER_ID, { cardId: 'ld-slash2' } as any)
    check('没有龙胆时【杀】不能当【闪】', !!(bad && 'error' in bad), bad)

    // 界面守卫：出闪面板给出会呼吸的「龙胆」入口，而不是指望玩家自己去点一张【杀】
    const fallback = readFileSync(join(process.cwd(), 'src/pages/game/dock/respond/respond-fallback.tsx'), 'utf8')
    check('龙胆：出闪面板上有转化按钮入口（含属性杀）',
        /btn-convert-hint/.test(fallback) && /zhaoyun_longdan/.test(fallback)
        && /isSlashCard/.test(fallback),
        '出闪时手牌里有【杀】却没有龙胆按钮')

    // 属性杀（雷杀/火杀）同样属于【杀】，可被龙胆当【闪】打出并触发冲阵
    const sThunder = build(['zhaoyun_sp', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 734)
    const zdThunder = sThunder.generals[3]
    zdThunder.hand = [card('ld-thunder', BasicCardName.THUNDER_SLASH, CardSuit.SPADE, 7)]
    sThunder.pendingResponseQueue = [{
        type: ResponseType.DODGE, targetGeneralIndex: 3,
        context: { attackerGeneralIndex: 0, dodgesReceived: 0, requiredDodges: 1 },
    }]
    const thunderRes = handleRespond(sThunder, HUMAN_PLAYER_ID, { cardId: 'ld-thunder' } as any)
    check('龙胆：雷杀可以当【闪】打出',
        !(thunderRes && 'error' in thunderRes) && zdThunder.hand.length === 0
        && sThunder.log.some(e => e.text.includes('发动【龙胆】')), { thunderRes, hand: zdThunder.hand.length })
    check('龙胆：雷杀当【闪】后仍触发冲阵询问',
        sThunder.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'zhaoyun_sp_chongzhen'),
        sThunder.pendingResponseQueue)

    // 出牌阶段反向转化：【闪】当普通【杀】使用必须被判可用（否则手牌点不动、也没有龙胆按钮）
    const sActive = build(['zhaoyun_sp', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 735)
    sActive.pendingResponseQueue = []
    sActive.turnPhase = TurnPhase.ACTION
    const zdActive = sActive.generals[3]
    const activeDodge = card('ld-active-dodge', BasicCardName.DODGE, CardSuit.HEART, 2)
    zdActive.hand = [activeDodge]
    const activeInfo = cardUseInfo(sActive, HUMAN_PLAYER_ID, activeDodge.id)
    check('龙胆：出牌阶段【闪】可当普通【杀】使用并算出目标',
        activeInfo.usable && activeInfo.targets.includes(2), JSON.stringify(activeInfo))
    const activeUse = handleUseCard(sActive, HUMAN_PLAYER_ID, { cardId: activeDodge.id, targetIndices: [2] })
    check('龙胆：【闪】当【杀】可正常结算', !(activeUse && 'error' in activeUse), activeUse)

    // 反方向：决斗 / 南蛮里【闪】当【杀】，同样要给按钮（引擎侧 isCardUsableAsAttack 早已放行）
    const s3 = build(['zhaoyun_sp', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 733)
    const zd3 = s3.generals[3]
    zd3.hand = [card('ld-dodge', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s3.pendingResponseQueue = [{
        type: ResponseType.ATTACK_DUEL, targetGeneralIndex: 3,
        context: { initiatorGeneralIndex: 0, duelTargetIndex: 3, requiredAttacks: 1, attacksReceived: 0 },
    }]
    const duelRes = handleRespond(s3, HUMAN_PLAYER_ID, { cardId: 'ld-dodge' } as any)
    check('龙胆：决斗中【闪】可以当【杀】打出',
        !(duelRes && 'error' in duelRes) && zd3.hand.length === 0
        && s3.log.some(e => e.text.includes('发动【龙胆】')), { duelRes, hand: zd3.hand.length })
    check('龙胆：决斗 / 南蛮面板上也有对称的转化按钮',
        /龙胆（【闪】当【杀】）/.test(fallback) && /BasicCardName\.DODGE/.test(fallback),
        '只在出闪一侧有按钮，出杀一侧没有')
}

{
    // 先辅：开局就要询问目标（旧实现挂在自己的回合开始，非先手整局都不问）
    const s = build(['xizhicai', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'])
    s.pendingResponseQueue = []
    triggerXianfuChooseAll(s)
    const p = findPending(s, 'xizhicai_xianfu')
    check('先辅：游戏开始时询问选择一名其他角色',
        p?.type === ResponseType.SKILL_CHOOSE_TARGET
        && (p.context?.candidateIndices as number[]).includes(0)
        && !(p.context?.candidateIndices as number[]).includes(3), p?.context)
    // 已经选过的角色不再重复询问
    s.generals[3].xianfuIndex = 0
    s.pendingResponseQueue = []
    triggerXianfuChooseAll(s)
    check('先辅：已有目标后不再重复询问', !findPending(s, 'xizhicai_xianfu'), queue(s))
}

{
    // 先辅：目标回复体力后，戏志才同步回复（魏延【狂骨】等技能回血也要走到）
    const s = build(['xizhicai', 'weiyan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'])
    const xz = s.generals[3]
    const wy = s.generals[4]
    xz.xianfuIndex = 4
    xz.hp = xz.maxHp - 1
    wy.hp = wy.maxHp - 1
    const before = { xz: xz.hp, wy: wy.hp }
    recoverHp(s, wy, 1)
    check('先辅：目标回复体力后戏志才同步回复',
        wy.hp === before.wy + 1 && xz.hp === before.xz + 1, { before, after: [xz.hp, wy.hp] })
}

{
    // 八卦阵：一张【杀】要求两张【闪】时，每张【闪】的需求各能判一次（2026-12-07 修）
    const s = build(['diaochan', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'lvbu'])
    s.activeGeneralIndex = 2
    s.activePlayerFaction = Faction.COOL
    s.generals[2].hand = [card('bg-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    const dc = s.generals[3]
    dc.hand = []
    dc.equip.armor = card('bg-armor', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
    s.deck = [
        card('bg-j1', BasicCardName.PEACH, CardSuit.HEART, 5),
        card('bg-j2', BasicCardName.PEACH, CardSuit.DIAMOND, 6),
        card('bg-j3', BasicCardName.PEACH, CardSuit.HEART, 7),
        card('bg-j4', BasicCardName.PEACH, CardSuit.HEART, 8),
    ]
    handleUseCard(s, AI_PLAYER_ID, { cardId: 'bg-slash', targetIndices: [3] } as any)
    const bgDodge = s.pendingResponseQueue.find((p) => p.type === ResponseType.DODGE)
    const bgCtx = pendingCtx(bgDodge)
    check('无双：装备八卦阵的目标需要两张【闪】',
        !!bgDodge && (bgCtx.requiredDodges ?? 0) === 2, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'eight_trigrams' } as any)
    check('八卦阵：第一张【闪】判红后仍需再出闪',
        !!s.pendingResponseQueue.some((p) => p.type === ResponseType.DODGE)
        && (bgCtx.dodgesReceived ?? 0) === 1, { ctx: bgCtx, queue: queue(s) })
    const bgSecond = handleRespond(s, HUMAN_PLAYER_ID, { action: 'eight_trigrams' } as any)
    check('八卦阵：判红后的第二张【闪】仍可再判定一次',
        !bgSecond && (bgCtx.dodgesReceived ?? 0) === 2
        && !s.pendingResponseQueue.some((p) => p.type === ResponseType.DODGE),
        { error: bgSecond, ctx: bgCtx, queue: queue(s) })
}

{
    // 规则：响应【杀】使用【闪】属于「使用」牌，不是「打出」，应计入本回合非响应使用牌数。
    const s = build(['diaochan', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'lvbu'])
    s.activeGeneralIndex = 2
    s.activePlayerFaction = Faction.COOL
    s.generals[2].hand = [card('du-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    const target = s.generals[3]
    target.hand = [card('du-dodge', BasicCardName.DODGE, CardSuit.HEART, 2)]
    handleUseCard(s, AI_PLAYER_ID, { cardId: 'du-slash', targetIndices: [3] } as any)
    const dodgeAsk = s.pendingResponseQueue.find((p) => p.type === ResponseType.DODGE)
    const dodgeRes = dodgeAsk ? handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'du-dodge' } as any) : 'no-dodge-ask'
    check('响应【杀】的【闪】按「使用」入账（usedCardsTurnNoResponse +1）',
        !(dodgeRes && typeof dodgeRes === 'object' && 'error' in dodgeRes)
        && (target.usedCardsTurnNoResponse ?? 0) === 1,
        { dodgeRes, noResp: target.usedCardsTurnNoResponse })
}

{
    // 规则：八卦阵判红视为使用一张【闪】，应触发「使用或打出【闪】时」的【雷击】。
    const s = build(['zhangjiao', 'huatuo', 'sunquan'], ['diaochan', 'zhenji', 'lvbu'])
    s.activeGeneralIndex = 2
    s.activePlayerFaction = Faction.COOL
    s.generals[2].hand = [card('bg-lj-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    const zj = s.generals[3]
    zj.hand = []
    zj.equip.armor = card('bg-lj-armor', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.HEART, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
    s.deck = [
        card('bg-lj-j1', BasicCardName.PEACH, CardSuit.HEART, 5),
        card('bg-lj-j2', BasicCardName.PEACH, CardSuit.HEART, 6),
    ]
    handleUseCard(s, AI_PLAYER_ID, { cardId: 'bg-lj-slash', targetIndices: [3] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'eight_trigrams' } as any)
    check('八卦阵判红：视为使用【闪】并触发【雷击】',
        s.pendingResponseQueue.some((p) => p.type === ResponseType.SKILL_LEIJI_TARGET && p.targetGeneralIndex === 3)
        && (zj.cardsUsedTurnCount ?? 0) === 1,
        { queue: queue(s), used: zj.cardsUsedTurnCount })
}

{
    // 八卦阵判黑：本次「需要闪」已经用掉，同一次需求不能再判
    const s = build(['diaochan', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'lvbu'])
    s.activeGeneralIndex = 2
    s.activePlayerFaction = Faction.COOL
    s.generals[2].hand = [card('bk-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    const dc = s.generals[3]
    dc.hand = [card('bk-dodge', BasicCardName.DODGE, CardSuit.HEART, 2)]
    dc.equip.armor = card('bk-armor', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
    s.deck = [
        card('bk-j1', BasicCardName.ATTACK, CardSuit.SPADE, 9),
        card('bk-j2', BasicCardName.PEACH, CardSuit.HEART, 5),
        card('bk-j3', BasicCardName.PEACH, CardSuit.HEART, 6),
    ]
    handleUseCard(s, AI_PLAYER_ID, { cardId: 'bk-slash', targetIndices: [3] } as any)
    const bkCtx = pendingCtx(s.pendingResponseQueue.find((p) => p.type === ResponseType.DODGE))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'eight_trigrams' } as any)
    check('八卦阵：判黑后本张【闪】的需求已用完', (bkCtx.dodgesReceived ?? 0) === 0,
        { ctx: bkCtx, queue: queue(s) })
    const bkAgain = handleRespond(s, HUMAN_PLAYER_ID, { action: 'eight_trigrams' } as any)
    check('八卦阵：判黑不能在同一次需求上再判', !!bkAgain?.error, bkAgain)
}

{
    // 白银狮子：被拆掉时回复1点体力
    const s = build(['zhaoyun_jing', 'caocao', 'zhenji'], ['sunquan', 'huatuo', 'guojia'])
    const zy = s.generals[3]
    zy.hp = zy.maxHp - 1
    zy.equip.armor = card('sl1', EquipmentCardName.SILVER_LION, CardSuit.SPADE, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
    zy.hand = []
    s.generals[2].hand = [card('sl2', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: 'instant' })]
    s.activeGeneralIndex = 2
    s.activePlayerFaction = Faction.COOL
    handleUseCard(s, AI_PLAYER_ID, { cardId: 'sl2', targetIndices: [3] } as any)
    negateWindowTimeout(s)
    processAutoExecutePending(s)
    const pick = s.pendingResponseQueue.find((p) => p.type === ResponseType.TRICK_TARGET_CARD_PICK)
    if (pick) handleRespond(s, AI_PLAYER_ID, { action: 'armor' } as any)
    check('失去白银狮子回复体力', zy.hp === zy.maxHp, `${zy.hp}/${zy.maxHp}`)
}

{
    // 类别记账：本回合用过的牌的类别必须对所有武将都记，不能只有恃才在记——
    // 定叛（步骘）的可用次数就是拿这个集合的大小算的，之前只在恃才分支记录，
    // 导致步骘的 usedCardCategories 恒为空、【定叛】永远发不动。
    const s = build(['buzhi', 'liubei', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 9601)
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    const bz = s.generals[3]
    bz.hand = [card('dp-a', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.generals[4].hand = [card('dp-b', BasicCardName.DODGE, CardSuit.HEART, 9)]
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'dp-a', targetIndices: [4] } as any)
    check('非恃才武将也会记账本回合用过的牌的类别', (bz.usedCardCategories ?? []).length === 1,
        `${bz.usedCardCategories}`)
    // 记了类别之后，【定叛】的可用次数才不再是 0
    s.generals[4].equip = { armor: card('dp-c', EquipmentCardName.SILVER_LION, CardSuit.CLUB, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR }) } as any
    const dpUse = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'buzhi_dingpan', targetIndices: [4], cardIds: [] } as any)
    check('本回合用过牌后【定叛】可以发动', !('error' in (dpUse ?? {})), dpUse)
}

{
    // 英魂弃牌：discardCount 在发询问时按「当时」的手牌+装备封顶，目标可能在响应前阵亡、
    // 牌已进弃牌堆。此时手里一张都没有，不应再被「需要弃 N 张」拒掉（seed 3092 连拒 4 次）。
    const s = build(['liujinliupei', 'liubei', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 9602)
    const t = s.generals[3]
    t.hand = []
    t.equip = {}
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_YINGHUN_DISCARD,
        targetGeneralIndex: 3,
        context: { discardCount: 1 },
    } as any]
    const res = handleRespond(s, HUMAN_PLAYER_ID, { cardIds: [] } as any)
    check('英魂：目标手上已无牌时弃 0 张不被拒', !(res && 'error' in (res as any)), res)
}


{
    // 谏计：摸到【杀】要询问受牌者，再由其选目标
    const s = build(['huangquan', 'caocao', 'zhenji'], ['sunquan', 'huatuo', 'guojia'])
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.generals[3].hand = [card('jj0', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s.deck = [card('jj1', BasicCardName.ATTACK, CardSuit.SPADE, 9), card('jj2', BasicCardName.DODGE, CardSuit.HEART, 3)]
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'huangquan_jianji', targetIndices: [4], cardIds: [] } as any)
    check('谏计询问是否使用', !!findPending(s, 'huangquan_jianji'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('谏计确认后选杀的目标', s.pendingResponseQueue.some(
        (p) => p.type === ResponseType.SKILL_CHOOSE_TARGET && pendingCtx(p).skillId === 'huangquan_jianji'),
        queue(s))
}

{
    // 裸衣（界许褚）：亮出牌堆顶 X 张（X=空白装备栏数，5 个栏全空即 X=5），拿走基本牌/武器/决斗，不额外摸两张
    const s = build(['xuchu_jie', 'caocao', 'zhenji'], ['sunquan', 'huatuo', 'guojia'])
    const xc = s.generals[3]
    xc.hand = []
    s.deck = [
        card('ly1', BasicCardName.ATTACK, CardSuit.SPADE, 9),
        card('ly2', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('ly3', TrickCardName.DUEL, CardSuit.CLUB, 9, CardCategory.TRICK, { trickType: 'instant' }),
        card('ly4', BasicCardName.PEACH, CardSuit.HEART, 5),
        card('ly5', BasicCardName.PEACH, CardSuit.HEART, 6),
    ]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.DRAW
    finishJudgePhaseAndContinue(s, xc, false, false)
    const ly = findPending(s, 'xuchu_jie_luoyi')
    if (ly) {
        s.pendingResponseQueue = [ly]
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    }
    check('裸衣 X=5（五栏全空）亮五张拿基本牌/决斗', xc.hand.length === 5 && s.deck.length === 0,
        `${xc.hand.map((c) => c.name)} deck=${s.deck.length}`)
    check('裸衣进入伤害加成状态', (xc as any).luoyiActive === true)
}

{
    // 裸衣 X 随空白栏位缩水：装了武器与防具后 X=3，只亮三张，剩下两张留在牌堆顶
    const s = build(['xuchu_jie', 'caocao', 'zhenji'], ['sunquan', 'huatuo', 'guojia'])
    const xc = s.generals[3]
    xc.hand = []
    xc.equip[EquipSlot.WEAPON] = card('lyw', EquipmentCardName.CROSSBOW, CardSuit.CLUB, 1, CardCategory.EQUIPMENT)
    xc.equip[EquipSlot.ARMOR] = card('lya', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2, CardCategory.EQUIPMENT)
    s.deck = [
        card('ly1', BasicCardName.ATTACK, CardSuit.SPADE, 9),
        card('ly2', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('ly3', TrickCardName.DUEL, CardSuit.CLUB, 9, CardCategory.TRICK, { trickType: 'instant' }),
        card('ly4', BasicCardName.PEACH, CardSuit.HEART, 5),
        card('ly5', BasicCardName.PEACH, CardSuit.HEART, 6),
    ]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.DRAW
    finishJudgePhaseAndContinue(s, xc, false, false)
    const ly2 = findPending(s, 'xuchu_jie_luoyi')
    if (ly2) {
        s.pendingResponseQueue = [ly2]
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    }
    check('裸衣 X=3（空武器/防具外的三栏）只亮三张', xc.hand.length === 3 && s.deck.length === 2,
        `${xc.hand.map((c) => c.name)} deck=${s.deck.length}`)
}

{
    // 谋马超铁骑：AI 对敌方目标发动
    const s = build(['machao_mou', 'caocao', 'zhenji'], ['sunquan', 'huatuo', 'guojia'])
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 0,
        context: { skillId: 'machao_mou_tieqi', skillName: '铁骑', machao_tieqi_targetIndex: 3 },
    }]
    aiAct(s, AI_PLAYER_ID)
    check('谋马超铁骑会发动', !s.pendingResponseQueue.some(
        (p) => pendingCtx(p).skillId === 'machao_mou_tieqi'), queue(s))
}

{
    // 铁骑：残血队友不发动（强压其非锁定技得不偿失）
    const s = build(['machao_mou', 'caocao', 'zhenji'], ['sunquan', 'huatuo', 'guojia'])
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    s.generals[1].hp = 1
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 0,
        context: { skillId: 'machao_mou_tieqi', skillName: '铁骑', machao_tieqi_targetIndex: 1, attackCardId: 'x' },
    }]
    aiAct(s, AI_PLAYER_ID)
    check('铁骑不对残血队友发动', !s.pendingResponseQueue.some(
        (p) => pendingCtx(p).skillId === 'machao_mou_tieqi'), queue(s))
}

{
    // 铁骑：血量健康的队友允许发动（双方均红可摸两张，不偷队友牌）
    const s = build(['machao_mou', 'caocao', 'zhenji'], ['sunquan', 'huatuo', 'guojia'])
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    s.generals[1].hp = 3
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 0,
        context: { skillId: 'machao_mou_tieqi', skillName: '铁骑', machao_tieqi_targetIndex: 1, attackCardId: 'x' },
    }]
    aiAct(s, AI_PLAYER_ID)
    check('铁骑对健康队友也会发动', !s.pendingResponseQueue.some(
        (p) => pendingCtx(p).skillId === 'machao_mou_tieqi'), queue(s))
}

{
    // 铁骑（谋马超）：确认后封【闪】、非锁定技失效，然后双方各展示一张手牌比颜色
    const s = build(['machao_mou', 'caocao', 'zhenji'], ['sunquan', 'huatuo', 'guojia'])
    const mc = s.generals[0]
    const victim = s.generals[3]
    mc.hand = [card('mq1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    victim.hand = [card('mv1', BasicCardName.DODGE, CardSuit.DIAMOND, 6)]
    s.deck = [card('md1', BasicCardName.PEACH, CardSuit.HEART, 5),
        card('md2', BasicCardName.PEACH, CardSuit.HEART, 6)]
    s.pendingResponseQueue = [
        {
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: 0,
            context: { skillId: 'machao_mou_tieqi', skillName: '铁骑', machao_tieqi_targetIndex: 3, attackCardId: 'mq_atk' },
        },
        {
            type: ResponseType.DODGE,
            targetGeneralIndex: 3,
            context: { attackerGeneralIndex: 0, requiredDodges: 1, dodgesReceived: 0 },
        },
    ]
    handleRespond(s, s.generals[0].playerId, { action: 'confirm' } as any)
    check('铁骑封住目标的【闪】', !s.pendingResponseQueue.some(
        (p) => p.type === ResponseType.DODGE), queue(s))
    check('铁骑令目标非锁定技失效', victim.yijueNoSkillTurn === s.turnSerial)
    check('铁骑确认后先请马超展示一张手牌',
        pendingCtx(s.pendingResponseQueue[0] ?? ({} as any)).skillId === 'machao_mou_tieqi_self', queue(s))
    const revealHandBefore = mc.hand.length
    handleRespond(s, mc.playerId, { cardIds: ['mq1'] } as any)
    check('马超展示后轮到目标展示',
        pendingCtx(s.pendingResponseQueue[0] ?? ({} as any)).skillId === 'machao_mou_tieqi_opp', queue(s))
    handleRespond(s, victim.playerId, { cardIds: ['mv1'] } as any)
    check('双方展示牌均为红色时马超摸两张', mc.hand.length === revealHandBefore + 2,
        `${revealHandBefore} -> ${mc.hand.length}`)
}

{
    // 铁骑（谋马超）：双黑 → 目标交给马超一张牌
    const s = build(['machao_mou', 'caocao', 'zhenji'], ['sunquan', 'huatuo', 'guojia'])
    const mc = s.generals[0]
    const victim = s.generals[3]
    mc.hand = [card('mk1', BasicCardName.DODGE, CardSuit.SPADE, 8)]
    victim.hand = [card('vk1', BasicCardName.DODGE, CardSuit.CLUB, 6),
        card('vk2', BasicCardName.PEACH, CardSuit.HEART, 3)]
    s.pendingResponseQueue = [
        { type: ResponseType.SKILL_ACTIVATE_CONFIRM, targetGeneralIndex: 0, context: { skillId: 'machao_mou_tieqi', skillName: '铁骑', machao_tieqi_targetIndex: 3 } },
        { type: ResponseType.DODGE, targetGeneralIndex: 3, context: { attackerGeneralIndex: 0, requiredDodges: 1, dodgesReceived: 0 } },
    ]
    handleRespond(s, mc.playerId, { action: 'confirm' } as any)
    handleRespond(s, mc.playerId, { cardIds: ['mk1'] } as any)
    handleRespond(s, victim.playerId, { cardIds: ['vk1'] } as any)
    check('双方展示牌均为黑色时由马超挑牌（询问发给发动者）',
        pendingCtx(s.pendingResponseQueue[0] ?? ({} as any)).skillId === 'machao_mou_tieqi_gain'
        && s.pendingResponseQueue[0].targetGeneralIndex === 0, queue(s))
    const gainBefore = mc.hand.length
    handleRespond(s, mc.playerId, { cardIds: ['vk2'] } as any)
    check('铁骑：马超获得自己挑中的那张牌', mc.hand.length === gainBefore + 1
        && mc.hand.some((c) => c.id === 'vk2'), mc.hand.map((c) => c.id).join(','))
    check('铁骑：被挑走的那张牌离开目标手牌', !victim.hand.some((c) => c.id === 'vk2'),
        victim.hand.map((c) => c.id).join(','))
}

{
    // 铁骑（谋马超）：AI 能自己走完「确认 → 双方展示」
    const s = build(['machao_mou', 'caocao', 'zhenji'], ['sunquan', 'huatuo', 'guojia'])
    const mc = s.generals[0]
    const victim = s.generals[3]
    mc.hand = [card('ma1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('ma2', BasicCardName.PEACH, CardSuit.CLUB, 4)]
    victim.hand = [card('mb1', BasicCardName.DODGE, CardSuit.CLUB, 5)]
    s.pendingResponseQueue = [
        { type: ResponseType.SKILL_ACTIVATE_CONFIRM, targetGeneralIndex: 0, context: { skillId: 'machao_mou_tieqi', skillName: '铁骑', machao_tieqi_targetIndex: 3 } },
        { type: ResponseType.DODGE, targetGeneralIndex: 3, context: { attackerGeneralIndex: 0, requiredDodges: 1, dodgesReceived: 0 } },
    ]
    aiAct(s, mc.playerId)
    aiAct(s, mc.playerId)
    aiAct(s, victim.playerId)
    check('AI 能自己完成铁骑的展示比较',
        s.log.some((l: any) => String(l.text).includes('【铁骑】展示'))
        && !s.pendingResponseQueue.some((p) => String(pendingCtx(p).skillId ?? '').startsWith('machao_mou_tieqi')),
        queue(s))
}

{
    // 铁骑（谋马超）：任一方没有手牌就跳过颜色比较
    const s = build(['machao_mou', 'caocao', 'zhenji'], ['sunquan', 'huatuo', 'guojia'])
    const mc = s.generals[0]
    const victim = s.generals[3]
    mc.hand = []
    victim.hand = [card('mc1', BasicCardName.DODGE, CardSuit.CLUB, 5)]
    s.pendingResponseQueue = [
        { type: ResponseType.SKILL_ACTIVATE_CONFIRM, targetGeneralIndex: 0, context: { skillId: 'machao_mou_tieqi', skillName: '铁骑', machao_tieqi_targetIndex: 3 } },
        { type: ResponseType.DODGE, targetGeneralIndex: 3, context: { attackerGeneralIndex: 0, requiredDodges: 1, dodgesReceived: 0 } },
    ]
    handleRespond(s, mc.playerId, { action: 'confirm' } as any)
    check('自己无手牌时不进入展示比较',
        !s.pendingResponseQueue.some((p) => String(pendingCtx(p).skillId ?? '').startsWith('machao_mou_tieqi')),
        queue(s))
}

{
    // 界马超铁骑：AI 对敌方目标发动（判定尚未开始，牌堆要有牌）
    const s = build(['machao_jie', 'caocao', 'zhenji'], ['sunquan', 'huatuo', 'guojia'])
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 0,
        context: { skillId: 'machao_jie_tieqi', skillName: '铁骑', machao_tieqi_targetIndex: 3 },
    }]
    aiAct(s, AI_PLAYER_ID)
    check('界马超铁骑会发动', !s.pendingResponseQueue.some(
        (p) => pendingCtx(p).skillId === 'machao_jie_tieqi'), queue(s))
}

{
    // 界马超用【杀】：只弹一次界铁骑询问，不叠加标马超的判定版（基 id 归一）
    const s = build(['machao_jie', 'caocao', 'zhenji'], ['sunquan', 'huatuo', 'guojia'])
    const mc = s.generals[3]
    mc.hand = [card('jx1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.deck = [card('jx2', BasicCardName.PEACH, CardSuit.HEART, 5)]
    const out = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'jx1', targetIndices: [2] } as any)
    check('界马超出【杀】不报错', !out || !('error' in out), out)
    const tieqiAsks = s.pendingResponseQueue.filter((p) => {
        const sid = pendingCtx(p).skillId
        return sid === 'machao_jie_tieqi' || sid === 'machao_tieqi'
    })
    check('界马超出【杀】只弹一次铁骑询问',
        tieqiAsks.length === 1 && pendingCtx(tieqiAsks[0]).skillId === 'machao_jie_tieqi', queue(s))
}

{
    // 界马超铁骑：判定同花色 → 目标可弃一张同花色牌抵消；不弃则不能出闪并直接受伤
    const s = build(['machao_jie', 'caocao', 'zhenji'], ['sunquan', 'huatuo', 'guojia'])
    const victim = s.generals[3]
    victim.hand = [
        card('jt1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('jt2', BasicCardName.PEACH, CardSuit.SPADE, 3),
    ]
    s.deck = [card('jd1', BasicCardName.PEACH, CardSuit.HEART, 7)]
    s.pendingResponseQueue = [
        {
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: 0,
            context: { skillId: 'machao_jie_tieqi', skillName: '铁骑', machao_tieqi_targetIndex: 3, attackCardId: 'jie_atk' },
        },
        {
            type: ResponseType.DODGE,
            targetGeneralIndex: 3,
            context: { attackerGeneralIndex: 0, requiredDodges: 1, dodgesReceived: 0 },
        },
    ]
    const hpBefore = victim.hp
    handleRespond(s, s.generals[0].playerId, { action: 'confirm' } as any)
    check('界铁骑发动即令目标非锁定技失效', victim.yijueNoSkillTurn === s.turnSerial)
    check('界铁骑判定同花色后询问目标弃牌抵消',
        pendingCtx(s.pendingResponseQueue[0] ?? ({} as any)).skillId === 'machao_jie_tieqi_keep',
        queue(s))
    handleRespond(s, victim.playerId, { action: 'decline' } as any)
    check('界铁骑未弃同花色牌：移除【闪】并直接结算伤害',
        !s.pendingResponseQueue.some((p) => p.type === ResponseType.DODGE)
        && victim.hp === hpBefore - 1, `hp ${hpBefore} -> ${victim.hp}, ${queue(s)}`)
}

{
    // 界马超铁骑：弃掉同花色牌后仍可出闪
    const s = build(['machao_jie', 'caocao', 'zhenji'], ['sunquan', 'huatuo', 'guojia'])
    const victim = s.generals[3]
    victim.hand = [
        card('jk1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('jk2', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    s.deck = [card('jd2', BasicCardName.PEACH, CardSuit.HEART, 9)]
    s.pendingResponseQueue = [
        {
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: 0,
            context: { skillId: 'machao_jie_tieqi', skillName: '铁骑', machao_tieqi_targetIndex: 3, attackCardId: 'jie_atk2' },
        },
        {
            type: ResponseType.DODGE,
            targetGeneralIndex: 3,
            context: { attackerGeneralIndex: 0, requiredDodges: 1, dodgesReceived: 0 },
        },
    ]
    handleRespond(s, s.generals[0].playerId, { action: 'confirm' } as any)
    handleRespond(s, victim.playerId, { cardIds: ['jk2'] } as any)
    check('界铁骑弃同花色牌后保留出闪机会',
        victim.hand.length === 1
        && s.pendingResponseQueue.some((p) => p.type === ResponseType.DODGE
            && p.targetGeneralIndex === 3), queue(s))
}

{
    // 牌堆用尽时把弃牌堆洗回牌堆，判定阶段不能无提示卡住
    const s = build(['sunquan', 'huatuo', 'guojia'], ['caocao', 'zhenji', 'machao'])
    s.deck = []
    s.discard = [
        card('rs1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('rs2', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    const ok = ensureDeck(s)
    check('牌堆空时弃牌堆洗回牌堆', ok && s.deck.length === 2 && s.discard.length === 0,
        `deck=${s.deck.length} discard=${s.discard.length}`)
}

console.log('[3v3限技]')
{
    // 忠义：两名队友都有杀且够得着敌人时，用掉限定技让全队杀伤害+1
    const s = build(['caocao', 'zhenji', 'xiahoudun'], ['guanyu', 'machao', 'zhangfei'], 415)
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.attackUsedThisTurn = 0
    s.pendingResponseQueue = []
    const bow = (id: string) => card(id, EquipmentCardName.KYLIN_BOW, CardSuit.HEART, 5,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON })
    s.generals[0].hand = [card('zy-red', TrickCardName.NEGATE, CardSuit.HEART, 2, CardCategory.TRICK)]
    s.generals[0].equip[EquipSlot.WEAPON] = bow('zy-bow0')
    for (const i of [1, 2]) {
        s.generals[i].hand = [card('zy-slash' + i, BasicCardName.ATTACK, CardSuit.SPADE, 7)]
        s.generals[i].equip[EquipSlot.WEAPON] = bow('zy-bow' + i)
    }
    aiAct(s, AI_PLAYER_ID)
    const zyTrace = takePlayTrace()
    check('忠义：队友能出杀时 AI 会发动',
        !!zyTrace?.candidates.some((c) => c.key === 'skill:zhongyi' && c.chosen),
        zyTrace?.candidates.map((c) => `${c.key}${c.chosen ? '*' : ''}`))

    // 队友手里没有杀：仍然值得给自己放一张——把废牌换成等量新牌，自己也能吃到这次的【杀】加成；
    // 但不能把牌空放到出不出杀的队友身上
    const s2 = build(['caocao', 'zhenji', 'xiahoudun'], ['guanyu', 'machao', 'zhangfei'], 416)
    s2.activeGeneralIndex = 0
    s2.activePlayerFaction = Faction.COOL
    s2.attackUsedThisTurn = 0
    s2.pendingResponseQueue = []
    s2.deck = Array.from({ length: 6 }, (_, i) => card('zy2d' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    s2.generals[0].hand = [card('zy2-red', TrickCardName.NEGATE, CardSuit.HEART, 2, CardCategory.TRICK)]
    s2.generals[1].hand = []
    s2.generals[2].hand = []
    aiAct(s2, AI_PLAYER_ID)
    const zyTrace2 = takePlayTrace()
    check('忠义：手牌不足时只给自己放一张（不空放给队友）',
        !!zyTrace2?.candidates.some((c) => c.key === 'skill:zhongyi' && c.chosen)
        && (s2.generals[0].zhongyiCards?.length ?? 0) === 1
        && (s2.generals[1].zhongyiCards?.length ?? 0) === 0
        && (s2.generals[2].zhongyiCards?.length ?? 0) === 0,
        `zy=${s2.generals.map((g) => (g.zhongyiCards ?? []).length).join('/')} trace=${zyTrace2?.candidates.map((c) => c.key)}`)

    // 通常对己方所有角色发动：即使队友手里没杀，也给他们各放一张
    const s3 = build(['caocao', 'zhenji', 'xiahoudun'], ['guanyu', 'machao', 'zhangfei'], 417)
    s3.activeGeneralIndex = 0
    s3.activePlayerFaction = Faction.COOL
    s3.attackUsedThisTurn = 0
    s3.pendingResponseQueue = []
    s3.deck = Array.from({ length: 6 }, (_, i) => card('zy3d' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    s3.generals[0].hand = [
        card('zy3-a', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('zy3-b', BasicCardName.DODGE, CardSuit.DIAMOND, 4),
        card('zy3-c', BasicCardName.DODGE, CardSuit.HEART, 6),
    ]
    s3.generals[1].hand = []
    s3.generals[2].hand = []
    aiAct(s3, AI_PLAYER_ID)
    check('忠义：通常对己方所有角色发动',
        s3.generals.slice(0, 3).every((g) => (g.zhongyiCards?.length ?? 0) === 1),
        `zy=${s3.generals.map((g) => (g.zhongyiCards ?? []).length).join('/')}`)
}

{
    // 弘援（诸葛瑾）：两名队友都能受益才发动，自己少摸一张、队友各摸一张
    const s = build(['caocao', 'zhenji', 'machao'], ['zhugejin', 'sunquan', 'huatuo'], 417)
    for (const g of s.generals) g.hand = []
    s.deck = Array.from({ length: 12 }, (_, i) => card('hyjd' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 0,
        context: { skillId: 'zhugejin_hongyuan' },
    } as any]
    aiRespond(s, AI_PLAYER_ID)
    // 目标由引擎代选两名队友，不再询问
    check('弘援：两名队友都能受益时发动，自己摸一张、两名队友各摸一张',
        s.generals[0].hand.length === 1 && s.generals[1].hand.length === 1 && s.generals[2].hand.length === 1
        && !s.pendingResponseQueue.some((p) => pendingCtx(p).skillId === 'zhugejin_hongyuan'),
        `hand=${s.generals.map((g) => g.hand.length).join('/')} ${queue(s)}`)

    // 一名队友空手空城：己方仍有 3 人，仍发动，但空城队友不摸（不拆空城），只有另一名受益者
    const s2 = build(['caocao', 'zhenji', 'machao'], ['zhugejin', 'zhugeliang', 'sunquan'], 418)
    for (const g of s2.generals) g.hand = []
    s2.deck = Array.from({ length: 12 }, (_, i) => card('hykd' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    s2.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 0,
        context: { skillId: 'zhugejin_hongyuan' },
    } as any]
    aiRespond(s2, AI_PLAYER_ID)
    check('弘援：己方 3 人以上仍发动，但不拆空手空城的队友',
        !s2.pendingResponseQueue.some((p) => pendingCtx(p).skillId === 'zhugejin_hongyuan')
        && s2.generals[0].hand.length === 1
        && s2.generals[1].hand.length === 0
        && s2.generals[2].hand.length === 1,
        `${queue(s2)} hand=${s2.generals.map((g) => g.hand.length).join('/')} deck=${s2.deck.length} log=${JSON.stringify(s2.log.slice(-3).map(l => l.text))}`)

    // 己方仅 2 人：另一名队友用牌能力更强（孙权 hand 系数 > 诸葛瑾）时发动
    const s3 = build(['caocao', 'zhenji', 'machao'], ['zhugejin', 'sunquan', 'huatuo'], 420)
    for (const g of s3.generals) g.hand = []
    s3.generals[2].alive = false
    s3.generals[2].hp = 0
    s3.deck = Array.from({ length: 12 }, (_, i) => card('hys' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    s3.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 0,
        context: { skillId: 'zhugejin_hongyuan' },
    } as any]
    aiRespond(s3, AI_PLAYER_ID)
    check('弘援：己方仅 2 人但队友用牌能力更强时发动',
        s3.generals[0].hand.length === 1 && s3.generals[1].hand.length === 1
        && !s3.pendingResponseQueue.some((p) => pendingCtx(p).skillId === 'zhugejin_hongyuan'),
        `hand=${s3.generals.map((g) => g.hand.length).join('/')} ${queue(s3)}`)

    // 己方仅 2 人：队友用牌能力更弱（郭嘉）时不发动，避免自己白少摸一张
    const s4 = build(['caocao', 'zhenji', 'machao'], ['zhugejin', 'guojia', 'huatuo'], 421)
    for (const g of s4.generals) g.hand = []
    s4.generals[2].alive = false
    s4.generals[2].hp = 0
    s4.deck = Array.from({ length: 12 }, (_, i) => card('hyw' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    s4.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 0,
        context: { skillId: 'zhugejin_hongyuan' },
    } as any]
    aiRespond(s4, AI_PLAYER_ID)
    check('弘援：己方仅 2 人且队友用牌能力更弱时不发动',
        !s4.pendingResponseQueue.some((p) => pendingCtx(p).skillId === 'zhugejin_hongyuan')
        && s4.generals[0].hand.length === 2 && s4.generals[1].hand.length === 0,
        `hand=${s4.generals.map((g) => g.hand.length).join('/')} ${queue(s4)}`)
}

{
    // 弘援（诸葛瑾）：给牌时不塞给空手空城的队友，宁可少给一名
    const s = build(['caocao', 'zhenji', 'machao'], ['zhugejin_jie', 'zhugeliang', 'sunquan'], 419)
    const zj = s.generals[0]
    zj.hand = [
        card('hy-skip', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('hy-give', BasicCardName.DODGE, CardSuit.HEART, 4),
    ]
    s.generals[1].hand = []
    s.generals[2].hand = []
    s.pendingResponseQueue = []
    maybeHongyuan(s, zj, 2)
    for (let i = 0; i < 4; i++) {
        if (!aiRespond(s, AI_PLAYER_ID)) break
    }
    check('弘援：不把牌交给空手空城的队友',
        s.generals[1].hand.length === 0 && s.generals[2].hand.length === 1,
        `1:${s.generals[1].hand.length} 2:${s.generals[2].hand.length} ${queue(s)}`)
}

{
    // 救主：队友濒死时，失去 1 体力 + 弃 1 牌比交出一张桃更便宜
    const s = build(['caocao', 'zhenji', 'machao'], ['zhaoyun_jing', 'sunquan', 'huatuo'], 421)
    const zy = s.generals[0]
    const dying = s.generals[1]
    zy.hand = [
        card('jz-junk', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('jz-peach', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    dying.hp = 0
    s.pendingResponseQueue = [{
        type: ResponseType.PEACH_SAVE_ASK,
        targetGeneralIndex: 0,
        context: {
            dyingGeneralIndex: 1,
            attackerGeneralIndex: 3,
            remainingAskers: [2],
            neededHp: 1,
            dyingFromDamage: true,
        },
    } as any]
    aiRespond(s, AI_PLAYER_ID)
    check('救主：优先于交桃，失去1体力弃1牌救人',
        dying.hp === 1 && zy.hp === zy.maxHp - 1 && zy.hand.some((c) => c.id === 'jz-peach'),
        `dying=${dying.hp} zy=${zy.hp}/${zy.maxHp} hand=${zy.hand.map((c) => c.id)}`)
}

{
    // 缓释：诸葛瑾有明哲时，红牌失去后能补摸一张，改判成本更低
    const s = build(['caocao', 'zhenji', 'machao'], ['zhugejin_jie', 'sunquan', 'huatuo'], 420)
    const zj = s.generals[0]
    zj.hand = [
        card('hs-black', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('hs-red', BasicCardName.ATTACK, CardSuit.DIAMOND, 8),
    ]
    s.deck = [card('hs-judge', BasicCardName.PEACH, CardSuit.HEART, 3)]
    performSkillJudge(s, zj, 'ganglie', '刚烈', { attackerGeneralIndex: 3, xiahoudun_ganglie_sourceIndex: 0 })
    aiRespond(s, AI_PLAYER_ID)   // 第一步：诸葛瑾确认发动
    aiRespond(s, AI_PLAYER_ID)   // 第二步：判定者从他手里挑一张
    check('缓释：明哲红牌优先用于改判',
        !zj.hand.some((c) => c.id === 'hs-red') && zj.hand.some((c) => c.id === 'hs-black'),
        zj.hand.map((c) => c.id))
}

{
    // 界缓释：与经典缓释同一套判定介入流程，技能 id 不同也必须能触发
    const s = build(['caocao', 'zhenji', 'machao'], ['zhugejin', 'sunquan', 'huatuo'], 425)
    const zj = s.generals[0]
    zj.hand = [
        card('jhs-black', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('jhs-red', BasicCardName.ATTACK, CardSuit.DIAMOND, 8),
    ]
    s.deck = [card('jhs-judge', BasicCardName.PEACH, CardSuit.HEART, 3)]
    const intervened = performSkillJudge(s, zj, 'ganglie', '刚烈', { attackerGeneralIndex: 3, xiahoudun_ganglie_sourceIndex: 0 })
    const prompted = s.pendingResponseQueue.some((p) => p.type === ResponseType.JUDGE_INTERVENE)
    aiRespond(s, AI_PLAYER_ID)
    const pickAsk = s.pendingResponseQueue.find((p) => p.type === ResponseType.JUDGE_INTERVENE)
    aiRespond(s, AI_PLAYER_ID)
    check('界缓释：判定介入使用诸葛瑾的牌',
        intervened && prompted && zj.hand.length === 1
        && s.log.some((l) => l.text.includes('发动【缓释】')),
        `intervened=${intervened} prompted=${prompted} hand=${zj.hand.map((c) => c.id)} ${queue(s)}`)
    check('界缓释：先问诸葛瑾发动，再由判定者（刚烈受害者本人）挑牌',
        !!pickAsk && pendingCtx(pickAsk).zhugejin_huanshi_stage === 'pick'
        && pickAsk.targetGeneralIndex === 0 && pendingCtx(pickAsk).zhugejin_huanshi_ownerIndex === 0,
        `pick=${{ idx: pickAsk?.targetGeneralIndex, stage: pickAsk ? pendingCtx(pickAsk).zhugejin_huanshi_stage : undefined }}`)
}

console.log('[明哲：万箭齐发中打出【闪】后立刻询问，不等到整张牌结算完]')
{
    // 种子 1973429898 .a18：竞版明哲原本 push 到队尾，要等其余目标都响应完才弹询问
    const s = build(['sunquan', 'huatuo', 'machao'], ['zhugejin', 'zhenji', 'caocao'], 1973429898)
    const zj = s.generals[0]
    zj.hand = [card('mz-d', BasicCardName.DODGE, CardSuit.DIAMOND, 5)]
    const arrows = card('mz-arrows', TrickCardName.ARROWS, CardSuit.HEART, 1, CardCategory.TRICK)
    s.discard = [arrows]
    s.deck = [card('mz-p1', BasicCardName.PEACH, CardSuit.CLUB, 3)]
    s.pendingResponseQueue = [
        { type: ResponseType.AOE_DODGE, targetGeneralIndex: 0, context: { sourceGeneralIndex: 3, sourceCardId: arrows.id, trickCardName: TrickCardName.ARROWS } },
        { type: ResponseType.AOE_DODGE, targetGeneralIndex: 4, context: { sourceGeneralIndex: 3, sourceCardId: arrows.id, trickCardName: TrickCardName.ARROWS } },
    ] as any[]
    handleRespond(s, AI_PLAYER_ID, { cardId: 'mz-d' } as any)
    const head = s.pendingResponseQueue[0]
    check('明哲：打出【闪】后队首就是明哲询问（早于其他目标响应）',
        head?.type === ResponseType.SKILL_ACTIVATE_CONFIRM
        && pendingCtx(head).skillId === 'zhugejin_mingzhe',
        `${queue(s)}`)
}

console.log('[斗地主飞扬]')
{
    const mk = (seed: number) => build(['caocao', 'zhenji', 'machao'], ['sunquan', 'huatuo', 'guojia'], seed)
    const feiyangPrompt = (s: any) => s.pendingResponseQueue.find((p: any) =>
        p.type === ResponseType.SKILL_PICK_CARD && pendingCtx(p).skillId === 'doudizhu_feiyang')
    const ask = (s: any) => {
        s.pendingResponseQueue = [{
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: 0,
            context: { skillId: 'doudizhu_feiyang', skillName: '飞扬' },
        }]
        aiRespond(s, AI_PLAYER_ID)
    }

    const weak = mk(422)
    const wg = weak.generals[0]
    wg.hp = 1
    wg.hand = [
        card('fy-peach', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('fy-junk', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ]
    wg.judgeZone = [card('fy-le', TrickCardName.OVERINDULGENCE, CardSuit.SPADE, 6, CardCategory.TRICK)]
    ask(weak)
    check('飞扬：濒死时不弃掉最后一张桃清判定', !feiyangPrompt(weak), queue(weak))

    const weak2 = mk(423)
    const wg2 = weak2.generals[0]
    wg2.hp = 1
    wg2.hand = [
        card('fy-p1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('fy-p2', BasicCardName.PEACH, CardSuit.DIAMOND, 4),
    ]
    wg2.judgeZone = [card('fy-le2', TrickCardName.OVERINDULGENCE, CardSuit.SPADE, 6, CardCategory.TRICK)]
    ask(weak2)
    check('飞扬：多出来的桃可以拿来清判定', !!feiyangPrompt(weak2), queue(weak2))

    const safe = mk(424)
    const sg = safe.generals[0]
    sg.hp = sg.maxHp
    sg.hand = [
        card('fy-peach3', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('fy-junk3', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ]
    sg.judgeZone = [card('fy-le3', TrickCardName.OVERINDULGENCE, CardSuit.SPADE, 6, CardCategory.TRICK)]
    ask(safe)
    check('飞扬：体力安全时用废牌清判定', !!feiyangPrompt(safe), queue(safe))
}

{
    // 界华佗青囊：弃红牌可再次发动，但每名角色每阶段限一次
    const s = build(['huatuo_jie', 'sunquan', 'guojia'], ['caocao', 'zhenji', 'machao'])
    const ht = s.generals[3]
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.COOL
    ht.hand = [
        card('qn1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('qn2', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    s.generals[0].hp = 2
    const qnFirst = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'huatuo_qingnang', targetIndices: [0], cardIds: ['qn1'],
    } as any)
    check('界华佗青囊弃红牌回复并可再次发动',
        !(qnFirst && 'error' in qnFirst) && s.generals[0].hp === 3, qnFirst)
    const qnSame = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'huatuo_qingnang', targetIndices: [0], cardIds: ['qn2'],
    } as any)
    check('界华佗青囊每名角色每阶段限一次', !!qnSame && 'error' in qnSame, qnSame)
}

{
    // 镇卫（文聘）：距离光环，别人成为【杀】唯一目标时不再询问转移/无效
    const s = build(['wenpin', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'machao'])
    const wp = s.generals[3]
    const victim = s.generals[5]
    victim.hp = 3
    wp.hand = [
        card('zw1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('zw2', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    s.generals[0].hand = [card('zw-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.deck = [card('zw-d', BasicCardName.PEACH, CardSuit.CLUB, 3)]
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    handleUseCard(s, AI_PLAYER_ID, { cardId: 'zw-slash', targetIndices: [5] } as any)
    check('镇卫不再询问转移/无效', !findPending(s, 'wenpin_zhenwei'), queue(s))
}

{
    // 镇卫（文聘 / 文聘-竞）：同一份距离光环，另一角色受保护
    const s = build(['wenpin_jing', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'machao'], 171)
    const attacker = s.generals[0]
    const auraOwner = s.generals[3]
    const ally = s.generals[4]
    const shielded = getAttackRange(attacker, ally, s.generals)
    check('文聘-竞镇卫光环 +1',
        shielded.modifiers.some(m => m.label === '镇卫' && m.value === 1), shielded.modifiers)
    check('文聘-竞自身不受镇卫光环',
        !getAttackRange(attacker, auraOwner, s.generals).modifiers.some(m => m.label === '镇卫'))
    check('文聘-竞使用共用的镇卫 id', generalHasSkill(auraOwner, 'wenpin_zhenwei'))

    const base = build(['wenpin', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'machao'], 172)
    const baseShielded = getAttackRange(base.generals[0], base.generals[4], base.generals)
    check('文聘镇卫同样提供距离光环',
        baseShielded.modifiers.some(m => m.label === '镇卫' && m.value === 1), baseShielded.modifiers)
    check('文聘拥有镇卫', generalHasSkill(base.generals[3], 'wenpin_zhenwei'))
}

{
    // 挑衅（界姜维）：可选择攻击范围外的角色，但对方不能出杀
    const s = build(['jiangwei_jie', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'machao'])
    const res = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'jiangwei_tiaoxin', targetIndices: [0],
    } as any)
    check('界姜维挑衅可选攻击范围外的角色', !(res && 'error' in res), res)
    const tx = s.pendingResponseQueue.find(p => p.type === ResponseType.SKILL_TIAOXIN_RESPONSE)
    check('界姜维挑衅标记范围外不能出杀', pendingCtx(tx).jiangwei_tiaoxin_canSlash === false, tx?.context)
    const bad = handleRespond(s, AI_PLAYER_ID, { cardId: 'not-there' } as any)
    check('界姜维挑衅：范围外出杀被拒', !!bad && 'error' in bad, bad)
}

{
    // 挑衅（界姜维）：目标出【杀】时按其【无双】要求两张【闪】
    const s = build(['jiangwei_jie', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'lvbu_jie'], 266)
    const lj = s.generals[2]
    lj.hand = [card('tx-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.activeGeneralIndex = 3
    // 回合外响应出的【杀】不受出牌阶段次数限制
    s.attackUsedThisTurn = 5
    const res = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'jiangwei_tiaoxin', targetIndices: [2],
    } as any)
    const prompt = s.pendingResponseQueue.find(p => p.type === ResponseType.SKILL_TIAOXIN_RESPONSE)
    check('挑衅：相邻武将达到出杀条件', !(res && 'error' in res) && !!prompt, res)
    if (prompt) {
        const respondRes = handleRespond(s, AI_PLAYER_ID, { cardId: 'tx-slash' } as any)
        const dodge = s.pendingResponseQueue.find(p => p.type === ResponseType.DODGE)
        check('挑衅目标【杀】计入无双，需两张【闪】',
            !(respondRes && 'error' in respondRes) && pendingCtx(dodge).requiredDodges === 2,
            respondRes ?? dodge?.context)
        check('挑衅回合外的【杀】不受次数限制且不计入次数',
            s.attackUsedThisTurn === 5, s.attackUsedThisTurn)
        check('挑衅目标出的【杀】进入弃牌堆', s.discard.some(c => c.id === 'tx-slash'))
    }
}

{
    // 徐母的 ☆挑衅（id `tiaoxin`）与姜维基础挑衅文本一致，必须走同一份实现。
    // 修复前裸 `tiaoxin` 没有 case，handleUseSkill 直接返回「未知技能：tiaoxin」，这条技能整死。
    const s = build(['xumu', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'huangzhong_jie'], 268)
    s.activeGeneralIndex = 3
    const res = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'tiaoxin', targetIndices: [2] } as any)
    const prompt = s.pendingResponseQueue.find(p => p.type === ResponseType.SKILL_TIAOXIN_RESPONSE)
    check('徐母☆挑衅能进引擎（不再报未知技能）', !(res && 'error' in res) && !!prompt,
        res ?? 'no prompt')
}

{
    // 嚣獚（徐母）的挑衅继承姜维挑衅的合法性：目标攻击范围覆盖不到徐母时只能令她弃牌。
    // 修复前这里写死 canSlash=true，远距离目标被问出【杀】→ 用牌阶段判「距离太远」整条被拒（seed 3516）。
    const s = build(['xumu', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'huangzhong_jie'], 3516)
    s.activeGeneralIndex = 3
    // xiaohuangTurn 与 turnSerial 都是 undefined 时会被判成「本回合已发动过」，这里补一个真实的回合号
    s.turnSerial = 1
    s.generals[0].hp = 3
    s.generals[0].hand = [
        card('xh-a', BasicCardName.ATTACK, CardSuit.SPADE, 6),
        card('xh-b', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('xh-c', BasicCardName.ATTACK, CardSuit.CLUB, 8),
        card('xh-d', BasicCardName.ATTACK, CardSuit.CLUB, 9),
    ]
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'xumu_xiaohuang' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [0] } as any)
    const xhPrompt = s.pendingResponseQueue.find(p => p.type === ResponseType.SKILL_TIAOXIN_RESPONSE)
    check('嚣獚：范围外的目标不能出【杀】（canSlash=false）',
        (xhPrompt?.context as any)?.jiangwei_tiaoxin_canSlash === false,
        xhPrompt?.context)
}

{
    // 营盈（马伦）：攒到上限后视为使用的那张【杀】不能砍自己人。
    // 目标由引擎弹面板，候选里必须只有敌方；选完才进【闪】响应。
    const s = build(['caocao', 'zhenji', 'huatuo'], ['sunquan', 'zhouyu', 'malun'], 269)
    s.activeGeneralIndex = 2
    s.generals[2].hand = [card('yy-junk', TrickCardName.LIGHTNING, CardSuit.SPADE, 5, CardCategory.TRICK)]
    s.generals[2].hp = 3
    handleUseSkill(s, AI_PLAYER_ID, { skillId: 'malun_yingying' } as any)
    handleRespond(s, AI_PLAYER_ID, { action: 'yingying_up' } as any)
    const yyPick = s.pendingResponseQueue.find(p => p.type === ResponseType.SKILL_CHOOSE_TARGET)
    const yyCands = ((yyPick?.context as any)?.candidateIndices ?? []) as number[]
    check('营盈视为使用的【杀】先弹选目标，候选不含队友',
        !!yyPick && yyCands.length > 0 && yyCands.every(i => i >= 3),
        { type: yyPick?.type, cands: yyCands })
    handleRespond(s, AI_PLAYER_ID, { targetIndices: [yyCands[0] ?? 3] } as any)
    const yyDodge = s.pendingResponseQueue.find(p => p.type === ResponseType.DODGE)
    check('营盈视为使用的【杀】不会砍队友',
        !!yyDodge && (yyDodge.targetGeneralIndex ?? -1) >= 3,
        yyDodge?.targetGeneralIndex)
}

{
    // 挑衅：目标出的【杀】走完整用牌管线（烈弓等技能生效）
    const s = build(['jiangwei_jie', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'huangzhong_jie'], 267)
    s.generals[2].hand = [card('tx-liegong', BasicCardName.ATTACK, CardSuit.SPADE, 9)]
    s.activeGeneralIndex = 3
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'jiangwei_tiaoxin', targetIndices: [2] } as any)
    const prompt = s.pendingResponseQueue.find(p => p.type === ResponseType.SKILL_TIAOXIN_RESPONSE)
    check('挑衅：烈弓角色达到出杀条件', !!prompt)
    if (prompt) {
        const r = handleRespond(s, AI_PLAYER_ID, { cardId: 'tx-liegong' } as any)
        check('挑衅目标出【杀】走完整管线（触发烈弓）',
            !(r && 'error' in r)
            && s.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'huangzhong_liegong'),
            r)
    }
}

{
    // 刚烈（夏侯惇）：基础与竞版各只发起一次询问，竞版优先
    const jing = build(['caocao', 'zhenji', 'machao'], ['xiahoudun_jing', 'sunquan', 'huatuo'], 264)
    const xdj = jing.generals[0]
    jing.deck = [card('gl-j1', BasicCardName.ATTACK, CardSuit.SPADE, 8)]
    dealDamage(jing, jing.generals[3], xdj, 1)
    const jingPrompts = jing.pendingResponseQueue.filter(p =>
        p.type === ResponseType.SKILL_ACTIVATE_CONFIRM
        && pendingCtx(p).skillId === 'xiahoudun_jing_ganglie')
    check('竞夏侯惇刚烈只询问一次且不叠基础版',
        jingPrompts.length === 1
        && !jing.pendingResponseQueue.some(p =>
            pendingCtx(p).skillId === 'xiahoudun_ganglie'),
        jing.pendingResponseQueue.map(p => pendingCtx(p).skillId))

    const base = build(['caocao', 'zhenji', 'machao'], ['xiahoudun', 'sunquan', 'huatuo'], 265)
    const xdb = base.generals[0]
    base.deck = [card('gl-b1', BasicCardName.ATTACK, CardSuit.SPADE, 9)]
    dealDamage(base, base.generals[3], xdb, 1)
    const basePrompts = base.pendingResponseQueue.filter(p =>
        p.type === ResponseType.SKILL_ACTIVATE_CONFIRM
        && pendingCtx(p).skillId === 'xiahoudun_ganglie')
    check('基础夏侯惇刚烈仍只询问基础版',
        basePrompts.length === 1
        && !base.pendingResponseQueue.some(p =>
            pendingCtx(p).skillId === 'xiahoudun_jing_ganglie'),
        base.pendingResponseQueue.map(p => pendingCtx(p).skillId))
}

{
    // 刚烈（夏侯惇-竞）：确认后选一名其他角色，判定红色对其造成1点伤害
    const s = build(['caocao', 'zhenji', 'machao'], ['xiahoudun_jing', 'sunquan', 'huatuo'], 268)
    const xd = s.generals[0]
    const src = s.generals[3]
    const victim = s.generals[5]
    s.deck = [card('gjr1', BasicCardName.ATTACK, CardSuit.DIAMOND, 7)]
    dealDamage(s, src, xd, 1)
    const confirm = s.pendingResponseQueue.find(p =>
        p.type === ResponseType.SKILL_ACTIVATE_CONFIRM
        && pendingCtx(p).skillId === 'xiahoudun_jing_ganglie')
    check('竞刚烈：受伤后询问是否发动', !!confirm, queue(s))
    if (confirm) handleRespond(s, AI_PLAYER_ID, { action: 'confirm' } as any)
    const choose = s.pendingResponseQueue.find(p =>
        p.type === ResponseType.SKILL_CHOOSE_TARGET
        && pendingCtx(p).skillId === 'xiahoudun_jing_ganglie')
    check('竞刚烈：发动后选择一名其他角色进行判定',
        !!choose && (pendingCtx(choose).candidateIndices as number[]).join(',') === '1,2,3,4,5',
        choose?.context)
    const srcHp = src.hp
    const victimHp = victim.hp
    if (choose) handleRespond(s, AI_PLAYER_ID, { targetIndex: 5 } as any)
    check('竞刚烈：红色判定对选定角色造成1点伤害',
        victim.hp === victimHp - 1 && src.hp === srcHp,
        `victim=${victim.hp} src=${src.hp}`)
}

{
    // 刚烈（夏侯惇-基础）：伤害来源选择「弃2张牌」时必须真的弃牌，不能落进掉血分支。
    // 前端 respond-skill-ganglie-choice 发的是 { action:'discard', cardIds }，引擎原先只认 data.cardId='discard'，
    // 于是玩家每次点「弃2张牌」都变成自己受 1 点伤害。
    const s = build(['caocao', 'zhenji', 'machao'], ['xiahoudun', 'sunquan', 'huatuo'], 271)
    const xd = s.generals[0]
    const src = s.generals[3]
    src.hand = [
        card('gld1', BasicCardName.DODGE, CardSuit.CLUB, 2),
        card('gld2', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('gld3', BasicCardName.ATTACK, CardSuit.SPADE, 4),
    ]
    s.deck = [card('glj1', BasicCardName.ATTACK, CardSuit.SPADE, 8)]
    const srcHp0 = src.hp
    dealDamage(s, src, xd, 1)
    const glConfirm = s.pendingResponseQueue.find(p =>
        p.type === ResponseType.SKILL_ACTIVATE_CONFIRM && pendingCtx(p).skillId === 'xiahoudun_ganglie')
    check('刚烈：受伤后询问是否发动', !!glConfirm, queue(s))
    if (glConfirm) handleRespond(s, AI_PLAYER_ID, { action: 'confirm' } as any)
    const ask = s.pendingResponseQueue.find(p =>
        p.type === ResponseType.SKILL_GANGLIE_CHOICE && p.targetGeneralIndex === 3)
    check('刚烈：非♥判定后由伤害来源选择弃牌或失血', !!ask, queue(s))
    if (ask) {
        const before = src.hand.length
        const discardBefore = s.discard.length
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'discard', cardIds: ['gld1', 'gld2'] } as any)
        check('刚烈：点「弃2张牌」真的弃掉两张手牌',
            src.hand.length === before - 2 && !src.hand.some(c => c.id === 'gld1' || c.id === 'gld2'),
            src.hand.map(c => c.id))
        check('刚烈：选弃牌后不再掉血、弃牌进弃牌堆',
            src.hp === srcHp0 && s.discard.length === discardBefore + 2,
            `hp=${src.hp}/${srcHp0} discard=${s.discard.length}/${discardBefore}`)
    }
}

{
    // 刚烈（夏侯惇-竞）：判定黑色弃置选定角色一张牌
    const s = build(['caocao', 'zhenji', 'machao'], ['xiahoudun_jing', 'sunquan', 'huatuo'], 269)
    const xd = s.generals[0]
    const src = s.generals[3]
    const victim = s.generals[5]
    victim.hand = [card('gjh1', BasicCardName.DODGE, CardSuit.CLUB, 2)]
    s.deck = [card('gjb1', BasicCardName.ATTACK, CardSuit.SPADE, 9)]
    dealDamage(s, src, xd, 1)
    const confirm = s.pendingResponseQueue.find(p =>
        p.type === ResponseType.SKILL_ACTIVATE_CONFIRM
        && pendingCtx(p).skillId === 'xiahoudun_jing_ganglie')
    if (confirm) handleRespond(s, AI_PLAYER_ID, { action: 'confirm' } as any)
    const choose = s.pendingResponseQueue.find(p =>
        p.type === ResponseType.SKILL_CHOOSE_TARGET
        && pendingCtx(p).skillId === 'xiahoudun_jing_ganglie')
    if (choose) handleRespond(s, AI_PLAYER_ID, { targetIndex: 5 } as any)
    const pick = s.pendingResponseQueue[0]
    check('竞刚烈：黑色判定进入选定角色的弃牌选择',
        pick?.type === ResponseType.TRICK_TARGET_CARD_PICK
        && pendingCtx(pick).trickType === 'dismantle'
        && pendingCtx(pick).targetIndex === 5
        && pendingCtx(pick).label === '刚烈', pick?.type)
    if (pick?.type === ResponseType.TRICK_TARGET_CARD_PICK) {
        const before = victim.hand.length
        const res = handleRespond(s, AI_PLAYER_ID, { action: 'hand' } as any)
        check('竞刚烈：黑色判定弃置选定角色一张手牌',
            !(res && 'error' in res) && victim.hand.length === before - 1, res)
    }
}

{
    // 刚烈（夏侯惇-竞）：按点数逐次询问，且不要求伤害来源在场
    const s = build(['caocao', 'zhenji', 'machao'], ['xiahoudun_jing', 'sunquan', 'huatuo'], 270)
    s.deck = [
        card('gj2a', BasicCardName.ATTACK, CardSuit.HEART, 6),
        card('gj2b', BasicCardName.ATTACK, CardSuit.HEART, 5),
    ]
    dealDamage(s, null, s.generals[0], 2)
    check('竞刚烈：每点伤害各询问一次（无伤害来源也可）',
        s.pendingResponseQueue.filter(p => pendingCtx(p).skillId === 'xiahoudun_jing_ganglie').length === 2,
        queue(s))
}

{
    // 奇谋（魏延）：失去X点体力，摸X张牌，并降低距离/提高杀次数
    const s = build(['weiyan', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'machao'], 271)
    const wy = s.generals[3]
    wy.hand = []
    s.deck = Array.from({ length: 6 }, (_, i) => card('qm' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    s.activeGeneralIndex = 3
    const used = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'weiyan_qimou' } as any)
    check('奇谋：发动后询问失去的体力数',
        !(used && 'error' in used)
        && s.pendingResponseQueue.some(p => p.type === ResponseType.SKILL_QIMOU_HP), used)
    const hpBefore = wy.hp
    const res = handleRespond(s, HUMAN_PLAYER_ID, { amount: 2 } as any)
    check('奇谋：失去2点体力并摸2张牌',
        !(res && 'error' in res)
        && wy.hp === hpBefore - 2
        && wy.hand.length === 2, res ?? `hp=${wy.hp} hand=${wy.hand.length}`)
    check('奇谋：距离-2、杀次数上限+2',
        wy.qimouDistanceReduce === 2 && wy.qimouSlashBonus === 2,
        { dist: wy.qimouDistanceReduce, slash: wy.qimouSlashBonus })
}

{
    // 奇谋上限是「当前体力值」：可以失去全部体力，摸牌与加成要等濒死抢救之后
    const s = build(['weiyan', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'machao'], 273)
    const wy = s.generals[3]
    wy.hp = 2
    wy.hand = [card('qm-self', BasicCardName.PEACH, CardSuit.HEART, 9)]
    s.deck = Array.from({ length: 6 }, (_, i) => card('qm2-' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    s.activeGeneralIndex = 3
    const used = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'weiyan_qimou' } as any)
    check('奇谋：体力2时可以失去全部体力',
        !(used && 'error' in used)
        && s.pendingResponseQueue.some(p => p.type === ResponseType.SKILL_QIMOU_HP
            && (pendingCtx(p).weiyan_qimou_maxHpLoss as number) === 2),
        used ?? pendingCtx(s.pendingResponseQueue[0]).weiyan_qimou_maxHpLoss)
    const res = handleRespond(s, HUMAN_PLAYER_ID, { amount: 2 } as any)
    check('奇谋：失去全部体力当场进濒死，且尚未摸牌',
        !(res && 'error' in res)
        && wy.hp === 0
        && wy.hand.length === 1
        && wy.qimouDistanceReduce === undefined
        && s.pendingResponseQueue[0]?.type === ResponseType.PEACH_SAVE_ASK,
        res ?? `hp=${wy.hp} hand=${wy.hand.length} dist=${wy.qimouDistanceReduce} next=${s.pendingResponseQueue[0]?.type}`)
    const saved = handleRespond(s, HUMAN_PLAYER_ID, { action: 'peach', cardId: 'qm-self' } as any)
    check('奇谋：被桃救回到1点，后续仍在队列里等自动结算',
        !(saved && 'error' in saved)
        && wy.hp === 1
        && wy.hand.length === 0
        && wy.qimouDistanceReduce === undefined
        && s.pendingResponseQueue[0]?.type === ResponseType.SKILL_ACTIVATE_CONFIRM,
        saved ?? `hp=${wy.hp} hand=${wy.hand.length} next=${s.pendingResponseQueue[0]?.type}`)
    const finished = handleRespond(s, HUMAN_PLAYER_ID, {} as any)
    check('奇谋：抢救后自动摸2张并结算距离/杀次数',
        !(finished && 'error' in finished)
        && wy.hand.length === 2
        && wy.qimouDistanceReduce === 2
        && wy.qimouSlashBonus === 2,
        finished ?? `hand=${wy.hand.length} dist=${wy.qimouDistanceReduce} slash=${wy.qimouSlashBonus}`)
}

{
    // 郭嘉遗计与贾诩帷幕的界限版本独立
    const baseGuojia = getGeneralById('guojia')!
    const jieGuojia = getGeneralById('guojia_jie')!
    check('郭嘉遗计分家为独立技能',
        baseGuojia.skills.some(s => s.id === 'guojia_yiji')
        && jieGuojia.skills.some(s => s.id === 'guojia_jie_yiji'))
}

{
    // 转换技阴阳：界面/提示都靠 conversionYangOf 取值，缺省按阳，审时的字段是「阴」标记
    const s = build(['guojia_mou', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'machao'], 2801)
    const gj = s.generals[3]
    check('转换技：缺省按阳（天妒）', conversionYangOf(gj, 'guojia_mou_tiandu') === true,
        conversionYangOf(gj, 'guojia_mou_tiandu'))
    gj.tianduYang = false
    check('转换技：翻面后读到阴（天妒）', conversionYangOf(gj, 'guojia_mou_tiandu') === false,
        conversionYangOf(gj, 'guojia_mou_tiandu'))
    const gjView = toClientView(s, HUMAN_PLAYER_ID).generals[3]
    check('转换技：客户端视图同步形态（天妒阴面）',
        conversionYangOf(gjView, 'guojia_mou_tiandu') === false,
        conversionYangOf(gjView, 'guojia_mou_tiandu'))
    check('转换技：非转换技没有形态', conversionYangOf(gj, 'caocao_jianxiong') === undefined,
        conversionYangOf(gj, 'caocao_jianxiong'))
    const s2 = build(['kuailiangkuaiyue', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'machao'], 2802)
    const kl = s2.generals[3]
    check('转换技：审时按「阴」标记取反', conversionYangOf(kl, 'kuailiang_shenshi') === true,
        conversionYangOf(kl, 'kuailiang_shenshi'))
    kl.shenshiYin = true
    check('转换技：审时阴面读到阴', conversionYangOf(kl, 'kuailiang_shenshi') === false,
        conversionYangOf(kl, 'kuailiang_shenshi'))
    const klView = toClientView(s2, HUMAN_PLAYER_ID).generals[3]
    check('转换技：客户端视图同步形态（审时阴面）',
        conversionYangOf(klView, 'kuailiang_shenshi') === false,
        conversionYangOf(klView, 'kuailiang_shenshi'))
    const convSkills = GENERALS.flatMap(d => d.skills)
        .filter(s => /^(锁定技，)?转换技/.test(s.description))
    const unmapped = convSkills.filter(s => conversionYangOf({}, s.id) === undefined).map(s => s.id)
    check('转换技都有形态映射（界面才能显示阴阳）', unmapped.length === 0 && convSkills.length >= 11, { conv: convSkills.length, unmapped })
    check('转换技：界面后缀', conversionTag(kl, 'kuailiang_shenshi') === '（阴）' && conversionTag(kl, 'caocao_jianxiong') === '',
        conversionTag(kl, 'kuailiang_shenshi'))
}

console.log('[濒死询问：轮转换对象 + 兜底结算]')
{
    const s = build(['sunquan', 'huatuo', 'jiangwei'], ['zhangfei', 'guojia', 'zhenji'], 86)
    const zf = s.generals[0]
    const jw = s.generals[5]
    s.activeGeneralIndex = 5
    zf.hp = 2
    zf.hand = []
    jw.hand = [
        card('dy-w', BasicCardName.WINE, CardSuit.DIAMOND, 9),
        card('dy-s', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ]
    s.deck = Array.from({ length: 12 }, (_, i) => card('dyd' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'dy-w', targetIndices: [] } as any)
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'dy-s', targetIndices: [0] } as any)
    handleRespond(s, AI_PLAYER_ID, {} as any)   // 张飞不出闪 → 2 点伤害 → 濒死
    const firstAsk = s.pendingResponseQueue[0]
    check('酒杀造成濒死并询问救援',
        firstAsk?.type === ResponseType.PEACH_SAVE_ASK && zf.hp <= 0,
        { type: firstAsk?.type, hp: zf.hp })
    check('求桃从当前回合角色开始（姜维 5，而不是濒死角色张飞 0）',
        firstAsk?.targetGeneralIndex === 5,
        { first: firstAsk?.targetGeneralIndex })
    const before = s.pendingResponseQueue[0]
    const beforeAsker = before?.targetGeneralIndex
    const passRes = handleRespond(s, HUMAN_PLAYER_ID, {} as any)   // 姜维（当前回合角色）放弃
    const after = s.pendingResponseQueue[0]
    check('放弃后按逆时针轮转（姜维 5 → 张飞 0）',
        !!after && after.type === ResponseType.PEACH_SAVE_ASK
        && after.targetGeneralIndex !== beforeAsker
        && after.targetGeneralIndex === 0,
        { before: beforeAsker, after: after?.targetGeneralIndex, passRes })
    check('轮转时换成新的询问对象（调用方靠身份判断推进）', after !== before, 'same object')

    // 模拟旧 bug：濒死询问被外部丢弃
    s.pendingResponseQueue = s.pendingResponseQueue.filter((p: any) => p.type !== ResponseType.PEACH_SAVE_ASK)
    processAutoExecutePending(s)
    check('濒死询问丢失时兜底判定阵亡', !zf.alive, `alive=${zf.alive} hp=${zf.hp}`)
}

console.log('[濒死询问：欢乐成双的逆时针方向 = 从当前回合角色 1→2→3→4 号位]')
{
    const s = createPairMatch(Faction.COOL, 4701)
    pairPickGeneral(s, 0, s.pairPick!.pools[0][0].id)
    pairPickGeneral(s, 3, s.pairPick!.pools[3][0].id)
    // 钉死阵容，避免随机池里带濒死询问的武将插到队首
    const ids = ['simayi', 'xiaoqiao', 'guojia', 'huatuo']
    s.generals.forEach((g, i) => { g.generalId = ids[i] })
    s.activeGeneralIndex = 0
    const gj = s.generals[2]
    gj.hp = 0
    enterDyingState(s, null, gj, undefined, 1, true)
    const first = s.pendingResponseQueue.find(p => p.type === ResponseType.PEACH_SAVE_ASK)
    const ctx = first ? pendingCtx(first) : undefined
    const order = first ? [first.targetGeneralIndex, ...((ctx?.remainingAskers as number[]) ?? [])] : []
    check('欢乐成双：求桃从当前回合角色 0 开始，按 0→1→2→3 号位的逆时针方向',
        order.join(',') === '0,1,2,3', { order })
}

console.log('[阵亡清理：死者待回答的询问一并撤掉（曹髦被一击打死仍弹【放逐】）]')
{
    // 种子 1798779873：SP曹髦受到致命伤。【放逐】挂在伤害结算的 afterHp，入队早于濒死判定，
    // 人已经阵亡，询问却还挂在队首等人点「发动」。
    const s = build(['simayi', 'guojia', 'caomao_sp'], ['zhaoyun_jing', 'diaochan', 'lvbu'], 179877)
    const deadIdx = s.generals.findIndex(g => g.generalId === 'caomao_sp')
    const dead = s.generals[deadIdx]
    // 模拟 afterHp 入队的那条放逐确认（等着死者本人回答）
    s.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: deadIdx,
        context: { skillId: 'caopi_jie_fangzhu', skillName: '放逐' },
    })
    handleDeath(s, s.generals[0], dead)
    const left = s.pendingResponseQueue.filter(p => p.targetGeneralIndex === deadIdx
        && pendingCtx(p).skillId === 'caopi_jie_fangzhu')
    check('阵亡后不再保留死者的【放逐】确认询问', left.length === 0, { left: left.length })
}

console.log('[濒死询问：3v3 吕布回合诸葛亮濒死，从当前回合角色逆时针 2→3→4→5→0]')
{
    // 种子 1568478628 的实战：吕布(2) 回合把诸葛亮(3) 打进濒死，貂蝉(1) 已阵亡。
    // 口径（官方规则集「濒死事件结算流程」+ 作者第 1 条）：从当前回合角色开始按逆时针（下标递增）。
    const s = build(['zhugeliang', 'guojia', 'huangyueying'], ['zhaoyun_jing', 'diaochan', 'lvbu'], 156847)
    const diaochan = s.generals[1]
    diaochan.alive = false
    diaochan.hp = 0
    const zgl = s.generals[3]
    zgl.hp = 0
    s.activeGeneralIndex = 2
    enterDyingState(s, s.generals[2], zgl, undefined, 1, true)
    const first = s.pendingResponseQueue.find(p => p.type === ResponseType.PEACH_SAVE_ASK)
    const ctx = first ? pendingCtx(first) : undefined
    const order = first ? [first.targetGeneralIndex, ...((ctx?.remainingAskers as number[]) ?? [])] : []
    check('求桃逆时针：吕布 2 → 诸葛亮 3 → 赵云-竞 4 → 黄月英 5 → 郭嘉 0',
        order.join(',') === '2,3,4,5,0', { order })
}

console.log('[濒死询问：种子 2989436278 的黄盖局，从当前回合角色开始递增]')
{
    // 华佗/司马懿(2) 回合把黄盖(3) 打进濒死：官方规则要求从当前回合角色(2)开始逆时针，
    // 不是从濒死者本人开始。旧断言按「从濒死者开始」写反了，已按规则集与作者第 1 条更正。
    const s = build(['huanggai', 'pangde', 'simayi'], ['zhugeliang', 'huangyueying', 'huatuo'], 2989)
    const huanggai = s.generals[3]
    s.activeGeneralIndex = 2
    s.activePlayerFaction = Faction.COOL
    huanggai.hp = 0
    enterDyingState(s, s.generals[2], huanggai, undefined, 1, true)
    const first = s.pendingResponseQueue.find(p => p.type === ResponseType.PEACH_SAVE_ASK)
    const ctx = first ? pendingCtx(first) : undefined
    const order = first ? [first.targetGeneralIndex, ...((ctx?.remainingAskers as number[]) ?? [])].join(',') : ''
    const names = order.split(',').filter(Boolean).map(i => s.generals[Number(i)].generalId).join('→')
    check('求桃顺序：华佗→黄盖→庞德→司马懿→诸葛亮→黄月英（2,3,4,5,0,1）',
        order === '2,3,4,5,0,1',
        { order, names })
}

console.log('[藤甲：普通【杀】无效，不询问【闪】]')
{
    // 种子 1568478628 的实战：借刀杀人令郭嘉对穿【藤甲】的诸葛亮出普通【杀】，
    // 引擎却先要诸葛亮出【闪】再走伤害，等于让藤甲只挡伤害不挡结算。
    const s = build(['caocao', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'machao'], 1568)
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    const attacker = s.generals[3]
    const target = s.generals[4]
    const targetIdx = 4
    attacker.hand = [card('vine-s1', BasicCardName.ATTACK, CardSuit.CLUB, 3)]
    target.equip.armor = card('vine-a1', EquipmentCardName.VINE, CardSuit.SPADE, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
    target.hand = [card('vine-d1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    const used = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'vine-s1', targetIndices: [targetIdx] } as any)
    check('藤甲：普通【杀】不询问【闪】（修复前会推 DODGE）',
        !(used && 'error' in used)
        && !s.pendingResponseQueue.some(p => p.type === ResponseType.DODGE && p.targetGeneralIndex === targetIdx),
        { pending: queue(s), used })
    check('藤甲：日志写明【杀】无效、目标未受伤、【闪】仍在手里',
        s.log.some(l => l.text.includes('藤甲】使普通【杀】无效'))
        && target.hp === target.maxHp
        && target.hand.some(c => c.id === 'vine-d1'),
        { hp: target.hp + '/' + target.maxHp, hand: target.hand.map(c => c.id) })

    // 火杀不受影响：仍要出闪（藤甲只在命中后加伤）
    const f = build(['caocao', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'machao'], 1570)
    f.activeGeneralIndex = 3
    f.activePlayerFaction = Faction.WARM
    f.generals[3].hand = [card('vine-s2', BasicCardName.FIRE_SLASH, CardSuit.HEART, 4)]
    f.generals[4].equip.armor = card('vine-a3', EquipmentCardName.VINE, CardSuit.SPADE, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
    const fire = handleUseCard(f, HUMAN_PLAYER_ID, { cardId: 'vine-s2', targetIndices: [targetIdx] } as any)
    check('藤甲不挡火【杀】（仍询问【闪】）',
        !(fire && 'error' in fire)
        && f.pendingResponseQueue.some(p => p.type === ResponseType.DODGE && p.targetGeneralIndex === targetIdx),
        { pending: queue(f), fire })

    // 青釭剑无视防具：照常询问闪
    const qg = build(['caocao', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'machao'], 1569)
    qg.activeGeneralIndex = 3
    qg.activePlayerFaction = Faction.WARM
    qg.generals[3].hand = [card('vine-s3', BasicCardName.ATTACK, CardSuit.CLUB, 5)]
    qg.generals[3].equip.weapon = card('vine-w1', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 1,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON })
    qg.generals[4].equip.armor = card('vine-a2', EquipmentCardName.VINE, CardSuit.SPADE, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
    const qgUse = handleUseCard(qg, HUMAN_PLAYER_ID, { cardId: 'vine-s3', targetIndices: [targetIdx] } as any)
    check('青釭剑无视藤甲（仍询问【闪】）',
        !(qgUse && 'error' in qgUse)
        && qg.pendingResponseQueue.some(p => p.type === ResponseType.DODGE && p.targetGeneralIndex === targetIdx),
        { pending: queue(qg), qgUse })
}

console.log('[判定介入：从当前回合角色开始逆时针，而不是从判定者开始]')
{
    // 马超(0) 回合，孙尚香/孙权(4) 因技能判定：张角(1，鬼道) 与 司马懿(5，鬼才) 都能改判。
    // 规则集「结算原则」：多角色响应从当前回合角色(0)开始逆时针 → 先问张角(1)，而不是从判定者(4)开始先问司马懿(5)。
    const s = build(['caocao', 'sunquan', 'simayi'], ['machao', 'zhangjiao', 'huatuo'], 426)
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.WARM
    const judgeOwner = s.generals[4]
    s.generals[1].hand = [card('gd-1', BasicCardName.ATTACK, CardSuit.CLUB, 7)]
    s.generals[5].hand = [card('gc-1', BasicCardName.PEACH, CardSuit.HEART, 7)]
    s.deck = [card('iv-judge', BasicCardName.PEACH, CardSuit.HEART, 3)]
    performSkillJudge(s, judgeOwner, 'ganglie', '刚烈', { attackerGeneralIndex: 4 })
    const firstIntervene = s.pendingResponseQueue.find(p => p.type === ResponseType.JUDGE_INTERVENE)
    check('改判询问从当前回合角色开始逆时针：先问张角(1)，不是判定者下家司马懿(5)',
        firstIntervene?.targetGeneralIndex === 1, queue(s))
}

console.log('[判定：红颜把♠判定牌视为♥]')
{
    const judgeOverindulgence = (generalId: string, seed: number) => {
        const s = build([generalId, 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], seed)
        const owner = s.generals[3]
        s.activeGeneralIndex = 3
        s.activePlayerFaction = Faction.WARM
        s.turnPhase = TurnPhase.JUDGE
        owner.judgeZone = [card('hy-od', TrickCardName.OVERINDULGENCE, CardSuit.HEART, 6,
            CardCategory.TRICK, { trickType: 'delayed' })]
        s.deck = [
            card('hy-j', BasicCardName.ATTACK, CardSuit.SPADE, 12),
            ...Array.from({ length: 12 }, (_, i) => card('hyd' + i, BasicCardName.PEACH, CardSuit.CLUB, 3)),
        ]
        startJudgePhase(s)
        negateWindowTimeout(s)
        return s
    }

    const xq = judgeOverindulgence('xiaoqiao', 4701)
    check('红颜：小乔的♠判定牌视为♥，乐不思蜀解除',
        xq.log.some(l => l.text.includes('乐不思蜀判定♥，解除'))
        && xq.log.some(l => l.text.includes('【红颜】')),
        xq.log.map(l => l.text).slice(-4))
    check('红颜：小乔不再被判乐不思蜀生效',
        !xq.log.some(l => l.text.includes('乐不思蜀生效')), xq.log.map(l => l.text).slice(-3))

    const xqJie = judgeOverindulgence('xiaoqiao_jie', 4702)
    check('红颜：界小乔的♠判定牌同样视为♥',
        xqJie.log.some(l => l.text.includes('乐不思蜀判定♥，解除'))
        && !xqJie.log.some(l => l.text.includes('乐不思蜀生效')),
        xqJie.log.map(l => l.text).slice(-4))

    // 对照：没有红颜的角色，♠判定照常生效（排除“♠一律判♥”的假通过）
    const ctrl = judgeOverindulgence('sunquan', 4703)
    check('对照：无红颜时♠判定仍让乐不思蜀生效',
        ctrl.log.some(l => l.text.includes('乐不思蜀生效，跳过出牌阶段')),
        ctrl.log.map(l => l.text).slice(-4))
}

console.log('[酒：每回合限一次]')
{
    const s = build(['huanggai_jie', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 511)
    const hg = s.generals[3]
    hg.hand = [
        card('w1', BasicCardName.WINE, CardSuit.SPADE, 9),
        card('w2', BasicCardName.WINE, CardSuit.CLUB, 9),
    ]
    const first = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'w1', targetIndices: [] } as any)
    check('第一口酒可以喝', !(first && 'error' in first), first)
    // 酒杀结算会把 wineDrunk 清掉，这里按“刚喝完酒杀”的状态模拟
    hg.wineDrunk = false
    const second = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'w2', targetIndices: [] } as any)
    check('酒杀后同一回合不能再喝', !!second && 'error' in second, second)
    check('第二张酒没有离手', hg.hand.some(c => c.id === 'w2'), hg.hand.map(c => c.id))
}

console.log('[开局日志带复盘 ID]')
{
    const s = build(['sunquan', 'huatuo', 'caocao'], ['guojia', 'zhenji', 'xiahoudun'], 514)
    s.log = [{ timestamp: 0, text: '随机种子 809170953（出现异常时可用此种子复现本局）' } as any]
    beginMatchLog(s, 809170953, 'classic', {})
    check('开局日志补上本局 ID', s.log[0].matchId === s.matchId && !!s.matchId,
        `${s.log[0].matchId}/${s.matchId}`)
}

console.log('[突袭日志：只在我方看得到时写出牌面]')
{
    const s = build(['huatuo', 'sunquan', 'caocao'], ['zhangliao', 'guojia', 'zhenji'], 515)
    s.generals[0].hand = [card('tx0', BasicCardName.DODGE, CardSuit.HEART, 3)]
    s.generals[3].hand = [card('txa', BasicCardName.PEACH, CardSuit.HEART, 3)]
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 0,
        context: { skillId: 'zhangliao_tuxi', skillName: '突袭', description: '' },
    }]
    handleRespond(s, AI_PLAYER_ID, { action: 'confirm', targetIndices: [3] } as any)
    const ownLog = s.log.map(l => l.text).join('\n')
    check('突袭拿我方手牌时日志写出牌面', ownLog.includes('♥3【桃】'), ownLog)

    const h = build(['huatuo', 'sunquan', 'caocao'], ['zhangliao', 'guojia', 'zhenji'], 516)
    h.generals[0].hand = [card('tx1', BasicCardName.DODGE, CardSuit.HEART, 3)]
    h.generals[2].hand = [card('txb', BasicCardName.PEACH, CardSuit.HEART, 5)]
    h.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 0,
        context: { skillId: 'zhangliao_tuxi', skillName: '突袭', description: '' },
    }]
    handleRespond(h, AI_PLAYER_ID, { action: 'confirm', targetIndices: [2] } as any)
    const foeLog = h.log.map(l => l.text).join('\n')
    check('突袭拿敌方手牌时不写牌面',
        foeLog.includes('的一张手牌') && !foeLog.includes('♥5【桃】'), foeLog)
}

console.log('[突袭：可指定要获取的手牌]')
{
    const s = build(['guojia', 'zhenji', 'xiahoudun'], ['zhangliao', 'huatuo', 'sunquan'], 517)
    const zl = s.generals[0]
    const ally = s.generals[1]
    const dodge = card('txc-d', BasicCardName.DODGE, CardSuit.HEART, 3)
    const slash = card('txc-s', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    zl.hand = []
    ally.hand = [dodge, slash]
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 0,
        context: { skillId: 'zhangliao_tuxi', skillName: '突袭', description: '' },
    }]
    const res = handleRespond(s, AI_PLAYER_ID, { action: 'confirm', targetIndices: [1], cardIds: [slash.id] } as any)
    check('突袭可指定队友手牌中的牌',
        !(res && 'error' in res) && zl.hand.some(c => c.id === slash.id) && ally.hand.some(c => c.id === dodge.id),
        `${JSON.stringify(res)} zl=${zl.hand.map(c => c.id)} ally=${ally.hand.map(c => c.id)}`)

    const m = build(['guojia', 'zhenji', 'xiahoudun'], ['zhangliao', 'huatuo', 'sunquan'], 518)
    const zlm = m.generals[0]
    const allym = m.generals[1]
    const keep = card('txm-d', BasicCardName.DODGE, CardSuit.HEART, 3)
    const pick = card('txm-s', BasicCardName.ATTACK, CardSuit.SPADE, 8)
    zlm.hand = []
    allym.hand = [keep, pick]
    m.pendingResponseQueue = [{
        type: ResponseType.SKILL_TUXI_CHOOSE,
        targetGeneralIndex: 0,
        context: {
            skillId: 'zhangliao_tuxi', remainingPicks: 1, zhangliao_tuxi_cap: 2,
            zhangliao_tuxi_skipAll: true,
        },
    }]
    const mres = handleRespond(m, AI_PLAYER_ID, { targetIndices: [1], cardIds: [pick.id] } as any)
    check('突袭两段式也可指定要获取的手牌',
        !(mres && 'error' in mres) && zlm.hand.some(c => c.id === pick.id) && allym.hand.some(c => c.id === keep.id),
        `${JSON.stringify(mres)} zl=${zlm.hand.map(c => c.id)} ally=${allym.hand.map(c => c.id)}`)

    const hy = build(['zhangliao', 'huatuo', 'sunquan'], ['zhanghuyuechen', 'zhenji', 'xiahoudun'], 9519)
    hy.pendingResponseQueue = [{
        type: ResponseType.SKILL_TUXI_CHOOSE,
        targetGeneralIndex: 0,
        context: {
            skillId: 'zhangliao_tuxi', skillName: '突袭', remainingPicks: 2, zhangliao_tuxi_cap: 2,
            zhangliao_tuxi_skipAll: false,
        },
    }]
    const hyRes = handleRespond(hy, AI_PLAYER_ID, { targetIndices: [] } as any)
    check('张虎乐綝突袭：少摸若干张≥1，未选目标不能直接结束',
        !!hyRes && 'error' in hyRes && !!findPending(hy, 'zhangliao_tuxi'),
        JSON.stringify({ res: hyRes, q: hy.pendingResponseQueue.map((p: any) => p.context?.skillId) }))

    const h = build(['guojia', 'zhenji', 'xiahoudun'], ['zhangliao', 'huatuo', 'sunquan'], 519)
    const zlh = h.generals[0]
    const foe = h.generals[3]
    const peach = card('txh-p', BasicCardName.PEACH, CardSuit.HEART, 5)
    zlh.hand = []
    foe.hand = [peach]
    h.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 0,
        context: { skillId: 'zhangliao_tuxi', skillName: '突袭', description: '' },
    }]
    const bad = handleRespond(h, AI_PLAYER_ID, { action: 'confirm', targetIndices: [3], cardIds: [peach.id] } as any)
    check('突袭不能指定敌方未公开手牌',
        !!bad && 'error' in bad && foe.hand.length === 1 && zlh.hand.length === 0,
        `${JSON.stringify(bad)} foe=${foe.hand.map(c => c.id)}`)
    foe.revealedCardIds = [peach.id]
    h.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 0,
        context: { skillId: 'zhangliao_tuxi', skillName: '突袭', description: '' },
    }]
    const ok = handleRespond(h, AI_PLAYER_ID, { action: 'confirm', targetIndices: [3], cardIds: [peach.id] } as any)
    check('突袭可指定敌方已公开手牌',
        !(ok && 'error' in ok) && zlh.hand.some(c => c.id === peach.id),
        `${JSON.stringify(ok)} zl=${zlh.hand.map(c => c.id)}`)
}

console.log('[行动单元：缺人时自动改选]')
{
    const s = build(['sunquan', 'huatuo', 'caocao'], ['guojia', 'zhenji', 'xiahoudun'], 520)
    // 暖方边锋全灭只剩主帅：客户端只会发 FLANKS，引擎应改选主帅而不是拒绝
    s.generals[3].alive = false
    s.generals[5].alive = false
    s.roundState = { roundNumber: 2, firstMover: Faction.COOL, currentActionStep: 2 }
    s.activePlayerFaction = Faction.WARM
    s.activeGeneralIndex = -1
    const res = chooseActionUnit(s, HUMAN_PLAYER_ID, ActionUnitType.FLANKS)
    check('边锋全灭时改选主帅而不是报错',
        !(res && 'error' in res) && s.roundState.secondMoverChoice === ActionUnitType.COMMANDER,
        `${JSON.stringify(res)}/${s.roundState.secondMoverChoice}`)
}

console.log('[开局技能规则：限五次]')
{
    // 黄盖【苦肉】没有每回合一次的声明，正好用来验证“同一技能至多五次”
    const limited = build(['huanggai', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 521)
    limited.skillLimitRule = 'limited'
    const kurou = limited.generals[3]
    kurou.acquiredSkills.push('huanggai_kurou')
    kurou.hp = 8
    kurou.maxHp = 8
    limited.deck = Array.from({ length: 20 }, (_, i) =>
        card('kr' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    let allowed = 0
    for (let i = 0; i < 6; i++) {
        const res = handleUseSkill(limited, HUMAN_PLAYER_ID, { skillId: 'huanggai_kurou' } as any)
        if (!(res && 'error' in res)) allowed++
    }
    check('限五次：同一技能每回合只放行五次', allowed === 5, allowed)

    const free = build(['huanggai', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 522)
    free.skillLimitRule = 'unlimited'
    const freeKurou = free.generals[3]
    freeKurou.acquiredSkills.push('huanggai_kurou')
    freeKurou.hp = 8
    freeKurou.maxHp = 8
    free.deck = Array.from({ length: 20 }, (_, i) =>
        card('kf' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    let freeAllowed = 0
    for (let i = 0; i < 6; i++) {
        const res = handleUseSkill(free, HUMAN_PLAYER_ID, { skillId: 'huanggai_kurou' } as any)
        if (!(res && 'error' in res)) freeAllowed++
    }
    check('无限制：同一技能可以连续发动', freeAllowed === 6, freeAllowed)

    const legacy = build(['huanggai', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 523)
    legacy.skillLimitRule = undefined
    legacy.generals[3].acquiredSkills.push('huanggai_kurou')
    check('未设置规则的老存档按无限制处理', !skillUseBlocked(legacy, legacy.generals[3], 'huanggai_kurou'))
}

console.log('[武器牌加强]')
{
    // 青釭剑：去除加强版后，开启「牌堆优化」也仍只需 1 张闪
    const s = build(['huanggai', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 524)
    s.weaponEnhance = true
    const atk = s.generals[3]
    atk.equip.weapon = card('qg-eq', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6)
    atk.hand = [card('qg-slash', BasicCardName.ATTACK, CardSuit.CLUB, 7)]
    s.pendingResponseQueue = []
    const qgRes = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'qg-slash', targetIndices: [2] } as any)
    const qgDodge = s.pendingResponseQueue.find(p => p.type === ResponseType.DODGE)
    check('牌堆优化不强化青釭剑：仍只需 1 张闪',
        !(qgRes && 'error' in qgRes) && pendingCtx(qgDodge).requiredDodges === 1,
        `${JSON.stringify(qgRes)} ${queue(s)}`)
}

{
    // 青龙偃月刀：去除加强版后，开启「牌堆优化」仍走标准追杀询问，不补出杀次数
    const s = build(['huanggai', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 5241)
    s.weaponEnhance = true
    const atk = s.generals[3]
    atk.equip.weapon = card('gd-eq', EquipmentCardName.GREEN_DRAGON, CardSuit.SPADE, 5)
    atk.hand = [card('gd-slash', BasicCardName.ATTACK, CardSuit.CLUB, 7)]
    const victim = s.generals[2]
    victim.hand = [card('gd-dodge', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s.pendingResponseQueue = []
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'gd-slash', targetIndices: [2] } as any)
    handleRespond(s, AI_PLAYER_ID, { cardId: 'gd-dodge' } as any)
    const gdAsk = s.pendingResponseQueue.find(p => p.type === ResponseType.SKILL_ACTIVATE_CONFIRM
        && pendingCtx(p).skillId === 'equip_green_dragon')
    check('牌堆优化不强化青龙偃月刀：被闪后仍询问标准追杀、不补出杀次数',
        !!gdAsk && (atk.extraSlashCount ?? 0) === 0,
        `ask=${!!gdAsk} extra=${atk.extraSlashCount ?? 0} ${queue(s)}`)
}

{
    // 诸葛连弩（加强）：锁定技，出牌阶段【杀】的上限改为体力上限（看上限，不看当前体力）
    const s = build(['huanggai', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 525)
    s.weaponEnhance = true
    const atk = s.generals[3]
    atk.equip.weapon = card('cb-eq', EquipmentCardName.CROSSBOW, CardSuit.CLUB, 1)
    atk.hp = 1
    atk.hand = [
        card('cb-s1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('cb-s2', BasicCardName.ATTACK, CardSuit.HEART, 8),
    ]
    s.attackUsedThisTurn = atk.maxHp - 1
    check('加强诸葛连弩：额度=体力上限（残血也一样）', slashQuota(s, atk) === atk.maxHp,
        `quota=${slashQuota(s, atk)} maxHp=${atk.maxHp} hp=${atk.hp}`)
    s.pendingResponseQueue = []
    const first = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'cb-s1', targetIndices: [2] } as any)
    const second = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'cb-s2', targetIndices: [2] } as any)
    check('加强诸葛连弩：体力上限张数可用、第 N+1 张被拒',
        !(first && 'error' in first) && !!(second && 'error' in second),
        `${JSON.stringify(first)} / ${JSON.stringify(second)}`)
}

{
    // 诸葛连弩（加强）遇到「无次数限制」技能：不生效，仍按无限制算
    const s = build(['huanggai', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 5251)
    s.weaponEnhance = true
    const atk = s.generals[3]
    atk.equip.weapon = card('cb2-eq', EquipmentCardName.CROSSBOW, CardSuit.CLUB, 1)
    atk.acquiredSkills = ['zhangfei_paoxiao']
    check('加强诸葛连弩遇到咆哮：不生效（仍不限次数）', slashQuota(s, atk) === 999, slashQuota(s, atk))
}

{
    // 雌雄双股剑（加强）：不限性别，但只认非黑色【杀】
    const s = build(['huanggai', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 526)
    s.weaponEnhance = true
    const atk = s.generals[3]
    atk.equip.weapon = card('ds-eq2', EquipmentCardName.DOUBLE_SWORDS, CardSuit.SPADE, 2)
    atk.hand = [card('ds-slash', BasicCardName.ATTACK, CardSuit.HEART, 9)]
    s.pendingResponseQueue = []
    const res = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'ds-slash', targetIndices: [2] } as any)
    check('加强雌雄：同性目标用红【杀】也能触发',
        !(res && 'error' in res)
        && s.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'equip_double_swords'),
        `${JSON.stringify(res)} ${queue(s)}`)
}

{
    // 雌雄双股剑：目标弃置手牌后，日志须写明弃的是哪张牌（如 ♣5【雷杀】）
    const s = build(['huanggai', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 5262)
    const atk = s.generals[3]
    atk.equip.weapon = card('ds-log-eq', EquipmentCardName.DOUBLE_SWORDS, CardSuit.SPADE, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 2 })
    atk.hand = [card('ds-log-slash', BasicCardName.ATTACK, CardSuit.SPADE, 9)]
    const victim = s.generals[1]
    victim.hand = [card('ds-log-hand', BasicCardName.THUNDER_SLASH, CardSuit.CLUB, 5)]
    s.pendingResponseQueue = []
    const dsRes = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'ds-log-slash', targetIndices: [1] } as any)
    const dsConfirm = s.pendingResponseQueue.find(p => p.type === ResponseType.SKILL_ACTIVATE_CONFIRM
        && pendingCtx(p).skillId === 'equip_double_swords')
    check('雌雄双股剑：弃牌前先询问发动', !!dsConfirm, `res=${JSON.stringify(dsRes)} queue=${JSON.stringify(queue(s))} log=${JSON.stringify(s.log.slice(-2).map(l => l.text))}`)
    if (dsConfirm) handleRespond(s, dsConfirm.targetGeneralIndex === 3 ? HUMAN_PLAYER_ID : AI_PLAYER_ID, { action: 'confirm' } as any)
    const dsChoice = s.pendingResponseQueue.find(p => p.type === ResponseType.EQUIP_DOUBLE_SWORDS_CHOICE)
    check('雌雄双股剑：确认后目标选择弃牌或让对方摸牌', !!dsChoice, queue(s))
    if (dsChoice) handleRespond(s, victim.playerId, { action: 'discard', cardId: 'ds-log-hand' } as any)
    const dsLog = s.log[s.log.length - 1]?.text ?? ''
    check('雌雄双股剑：日志写明弃置的具体手牌', dsLog.includes('弃置了1张手牌：♣5【雷杀】') && !victim.hand.some(c => c.id === 'ds-log-hand'), dsLog)
}

{
    // 雌雄双股剑（加强）：黑色【杀】不触发
    const s = build(['huanggai', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 5261)
    s.weaponEnhance = true
    const atk = s.generals[3]
    atk.equip.weapon = card('ds-eq3', EquipmentCardName.DOUBLE_SWORDS, CardSuit.SPADE, 2)
    atk.hand = [card('ds-black', BasicCardName.ATTACK, CardSuit.CLUB, 9)]
    s.pendingResponseQueue = []
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'ds-black', targetIndices: [2] } as any)
    check('加强雌雄：黑色【杀】不触发',
        !s.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'equip_double_swords'),
        queue(s))
}

{
    // 麒麟弓（加强）：造成伤害后，弃1张手牌、弃置目标同花色装备
    const s = build(['huanggai', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 528)
    s.weaponEnhance = true
    const atk = s.generals[3]
    atk.equip.weapon = card('kb2-eq', EquipmentCardName.KYLIN_BOW, CardSuit.HEART, 5,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 5 })
    atk.hand = [
        card('kb2-slash', BasicCardName.ATTACK, CardSuit.CLUB, 7),
        card('kb2-hand', BasicCardName.PEACH, CardSuit.SPADE, 3),
    ]
    const victim = s.generals[1]
    victim.hand = []
    victim.equip.minus_horse = card('kb2-horse', EquipmentCardName.MINUS_HORSE, CardSuit.SPADE, 5,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.MINUS_HORSE })
    s.pendingResponseQueue = []
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'kb2-slash', targetIndices: [1] } as any)
    handleRespond(s, AI_PLAYER_ID, { cardIds: [] } as any)
    const kbAsk = s.pendingResponseQueue.find(p => p.type === ResponseType.EQUIP_KYLIN_BOW_CHOICE
        && pendingCtx(p).equip_kylin_bow_afterDamage === true)
    check('加强麒麟：伤害之后才询问弃手牌拆装备',
        !!kbAsk && victim.hp === victim.maxHp - 1, `hp=${victim.hp}/${victim.maxHp} ${queue(s)}`)
    handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'kb2-hand', action: 'minus_horse' } as any)
    check('加强麒麟：弃同花色手牌并拆掉同花色装备',
        !victim.equip.minus_horse && !atk.hand.some(c => c.id === 'kb2-hand'),
        `hand=${atk.hand.map(c => c.id).join(',')} ${queue(s)}`)
}

{
    // 麒麟弓（加强）：手牌与目标装备没有同花色时，不弹询问
    const s = build(['huanggai', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 5281)
    s.weaponEnhance = true
    const atk = s.generals[3]
    atk.equip.weapon = card('kb3-eq', EquipmentCardName.KYLIN_BOW, CardSuit.HEART, 5,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 5 })
    atk.hand = [
        card('kb3-slash', BasicCardName.ATTACK, CardSuit.CLUB, 7),
        card('kb3-hand', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    const victim = s.generals[1]
    victim.hand = []
    victim.equip.minus_horse = card('kb3-horse', EquipmentCardName.MINUS_HORSE, CardSuit.SPADE, 5,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.MINUS_HORSE })
    s.pendingResponseQueue = []
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'kb3-slash', targetIndices: [1] } as any)
    handleRespond(s, AI_PLAYER_ID, { cardIds: [] } as any)
    check('加强麒麟：没有同花色可拆时不询问',
        !s.pendingResponseQueue.some(p => pendingCtx(p).equip_kylin_bow_afterDamage === true),
        queue(s))
    check('加强麒麟：不询问也照常造成伤害', victim.hp === victim.maxHp - 1, `hp=${victim.hp}/${victim.maxHp}`)
}

{
    // 朱雀羽扇（牌堆优化）：普通【杀】视为【火杀】，可穿藤甲；目标未横置时询问是否横置
    const s = build(['huanggai', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 5271)
    s.weaponEnhance = true
    const atk = s.generals[3]
    atk.equip.weapon = card('zq-eq', EquipmentCardName.ZHUQUE_FAN, CardSuit.DIAMOND, 1,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 4 })
    const zqSlash = card('zq-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    atk.hand = [zqSlash]
    const victim = s.generals[2]
    victim.hand = []
    victim.equip.armor = card('zq-vine', EquipmentCardName.VINE, CardSuit.SPADE, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
    s.pendingResponseQueue = []
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'zq-slash', targetIndices: [2] } as any)
    const zqChainAsk = s.pendingResponseQueue.find(p => p.type === ResponseType.SKILL_ACTIVATE_CONFIRM
        && pendingCtx(p).skillId === 'equip_zhuque_chain')
    check('牌堆优化·朱雀羽扇：普通杀转火杀且可令未横置目标横置',
        !!zqChainAsk && slashDamageOpts(atk, zqSlash, true).nature === 'fire',
        `chainAsk=${!!zqChainAsk} ${queue(s)}`)
}

{
    // 方天画戟：加强版在敌众我寡时可额外指定两个目标
    const s = build(['huanggai', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 527)
    s.weaponEnhance = true
    s.generals[4].alive = false
    s.generals[5].alive = false
    const atk = s.generals[3]
    atk.equip.weapon = card('ft-eq', EquipmentCardName.FANGTIAN_HALBERD, CardSuit.DIAMOND, 12, CardCategory.EQUIPMENT, { attackRange: 3 })
    atk.hand = [
        card('ft-s1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('ft-s2', BasicCardName.DODGE, CardSuit.HEART, 8),
    ]
    s.pendingResponseQueue = []
    const res = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'ft-s1', targetIndices: [0, 1, 2] } as any)
    check('加强方天：敌众我寡时可指定三个目标',
        !(res && 'error' in res), `${JSON.stringify(res)} ${queue(s)}`)
}

console.log('[本地对战：欢乐成双 / 斗地主]')
{
    const s = createPairMatch(Faction.WARM, 901, false, false, undefined, undefined, true)
    check('欢乐成双本地对战：双方都是本地玩家',
        !!s.players[HUMAN_PLAYER_ID] && !!s.players[HUMAN2_PLAYER_ID], Object.keys(s.players))
    check('欢乐成双本地对战：冷方为本地玩家', s.factionPlayerIds[Faction.COOL] === HUMAN2_PLAYER_ID, s.factionPlayerIds[Faction.COOL])
    check('欢乐成双本地对战：不自动补齐 AI 选将',
        !!s.pairPick?.picked.every((id) => id === null), s.pairPick?.picked)
    for (const seat of [0, 1, 2, 3]) {
        const result = pairPickGeneral(s, seat, s.pairPick!.pools[seat][0].id)
        check(`欢乐成双本地对战：${seat + 1} 号位可选`, !(result && 'error' in result), result)
    }
    check('欢乐成双本地对战：四方选完即开局', s.phase === GamePhase.PLAYING, s.phase)
    check('欢乐成双本地对战：席位归属两名本地玩家',
        s.generals.filter(g => g.faction === Faction.WARM).every(g => g.playerId === HUMAN_PLAYER_ID)
        && s.generals.filter(g => g.faction === Faction.COOL).every(g => g.playerId === HUMAN2_PLAYER_ID))
}

{
    const s = createLandlordMatch('landlord', 902, false, false, undefined, undefined, true)
    check('斗地主本地对战：地主与农民都是本地玩家',
        !!s.players[HUMAN_PLAYER_ID] && !!s.players[HUMAN2_PLAYER_ID], Object.keys(s.players))
    check('斗地主本地对战：农民为本地玩家', s.factionPlayerIds[Faction.COOL] === HUMAN2_PLAYER_ID, s.factionPlayerIds[Faction.COOL])
    for (const seat of [0, 1, 2]) {
        const result = landlordPickGeneral(s, seat, s.landlordPick!.pools[seat][0].id)
        check(`斗地主本地对战：${seat === 0 ? '地主' : `农民${seat}`} 可选`,
            !(result && 'error' in result), result)
    }
    check('斗地主本地对战：三方选完即开局', s.phase === GamePhase.PLAYING, s.phase)
    check('斗地主本地对战：地主/农民归属两名本地玩家',
        s.generals[0]?.playerId === HUMAN_PLAYER_ID
        && s.generals[1]?.playerId === HUMAN2_PLAYER_ID
        && s.generals[2]?.playerId === `${HUMAN2_PLAYER_ID}_f2`,
        s.generals.map(g => g.playerId))
}

console.log('[结构化日志]')
{
    const s = build(['sunquan', 'huatuo', 'caocao'], ['guojia', 'zhenji', 'xiahoudun'], 130)
    const caster = s.generals[0]
    const name = getGeneralById(caster.generalId)!.name
    const foeName = getGeneralById(s.generals[3].generalId)!.name
    addLog(s, `【${name}】发动【测试技】，摸2张牌`)
    const skillMeta = s.log[s.log.length - 1].meta
    check('技能日志带结构化字段', skillMeta?.skillName === '测试技' && skillMeta.actorSeat === 0, skillMeta)
    check('技能统计按结构化字段累计', ensureBattleStats(s).cool.skillUses === 1,
        ensureBattleStats(s).cool.skillUses)

    addLog(s, `【${name}】可发动【测试技】`)
    check('“可发动”不计入技能统计', ensureBattleStats(s).cool.skillUses === 1,
        ensureBattleStats(s).cool.skillUses)

    // 地主技【跋扈】是准备阶段的锁定技，每回合自动写一条「发动【跋扈】」日志；
    // 它不是玩家发动的技能，两条累计入口（结构化字段 / noteSkillUsed）都不能记。
    const beforeBahu = ensureBattleStats(s).cool.skillUses
    addLog(s, `【${name}】发动【跋扈】，摸2张牌`)
    check('地主技“跋扈”的日志不计入技能统计', ensureBattleStats(s).cool.skillUses === beforeBahu,
        ensureBattleStats(s).cool.skillUses)
    noteSkillUsed(s, caster, '跋扈')
    check('地主技“跋扈”不经 noteSkillUsed 计入', ensureBattleStats(s).cool.skillUses === beforeBahu,
        ensureBattleStats(s).cool.skillUses)

    addLog(s, `【${name}】对【${foeName}】使用了♠7【杀】`)
    const useMeta = s.log[s.log.length - 1].meta
    check('用牌日志带目标与牌面', useMeta?.visual === 'use' && useMeta.actorSeat === 0
        && useMeta.targetSeats?.[0] === 3 && useMeta.cardName === '♠7杀', useMeta)

    addLog(s, `【${name}】受到 1 点伤害`)
    const hitMeta = s.log[s.log.length - 1].meta
    check('受伤日志带受击目标', hitMeta?.visual === 'damage' && hitMeta.targetSeats?.[0] === 0, hitMeta)

    const before = captureSnapshot(s)
    const from = s.log.length
    addLog(s, '主帅濒死，求桃')
    addLog(s, '【无懈可击】抵消了【决斗】')
    s.generals[3].hp -= 2
    const events = detectKeyEvents(before, captureSnapshot(s), s.log.slice(from).map((l) => l.meta))
    check('复盘事件由结构化标签汇总',
        events.includes('dying') && events.includes('commander_hit')
        && events.includes('negate') && events.includes('trick:决斗') && events.includes('hp_swing'),
        events)

    addLog(s, '完全自定义的文案', { visual: 'use', actorSeat: 1, cardName: '♠7杀' })
    const explicit = s.log[s.log.length - 1].meta
    check('显式结构化事件优先于文案推断',
        explicit?.actorSeat === 1 && explicit.cardName === '♠7杀', explicit)
}

console.log('[战绩统计：补牌 / 过牌]')
{
    const s = build(['huatuo', 'sunquan', 'caocao'], ['guojia', 'zhenji', 'machao'], 178)
    const active = s.generals[3]
    const mate = s.generals[4]
    const foe = s.generals[0]
    for (const g of s.generals) g.hand = []
    foe.hand = [card('st-foe', BasicCardName.PEACH, CardSuit.DIAMOND, 2)]
    s.deck = Array.from({ length: 20 }, (_, i) => card('st-d' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    // 首次同步只建立牌区基线
    syncCardState(s)

    // 摸牌阶段保底 2 张不计入过牌
    const phaseDraw = drawCards(s, 3)
    noteDeckDraws(s, phaseDraw.slice(0, 2), { base: true })
    active.hand.push(...phaseDraw)
    syncCardState(s)
    check('摸牌阶段保底2张不计入过牌', ensureBattleStats(s).warm.selfDraws === 1,
        ensureBattleStats(s).warm.selfDraws)

    // 牌本身效果（无中生有 / 五谷丰登）摸到的牌不计入过牌
    const byCard = drawCards(s, 2)
    noteDeckDraws(s, byCard, { cause: 'card' })
    active.hand.push(...byCard)
    syncCardState(s)
    check('牌效果摸到的牌不计入过牌', ensureBattleStats(s).warm.selfDraws === 1,
        ensureBattleStats(s).warm.selfDraws)

    // 当前回合的队友技能令另一名队友摸牌 → 补牌
    const mateDraw = drawCards(s, 1)
    mate.hand.push(...mateDraw)
    syncCardState(s)
    check('队友技能摸到的牌计为补牌', ensureBattleStats(s).warm.assists === 1,
        ensureBattleStats(s).warm.assists)
    check('队友摸牌不计入自己的过牌', ensureBattleStats(s).warm.selfDraws === 1,
        ensureBattleStats(s).warm.selfDraws)

    // 交给队友的牌（同阵营手牌转移）→ 补牌
    const gift = active.hand.shift()!
    mate.hand.push(gift)
    syncCardState(s)
    check('交给队友的牌计为补牌', ensureBattleStats(s).warm.assists === 2,
        ensureBattleStats(s).warm.assists)

    // 从敌方获得的牌既不是过牌也不是补牌
    const stolen = foe.hand.shift()!
    active.hand.push(stolen)
    syncCardState(s)
    check('从敌方获得的牌不计入过牌/补牌',
        ensureBattleStats(s).warm.selfDraws === 1 && ensureBattleStats(s).warm.assists === 2,
        `${ensureBattleStats(s).warm.selfDraws}/${ensureBattleStats(s).warm.assists}`)

    // 铁索连环的重铸是「牌自己的效果」，不计入过牌（技能的重铸仍然计）
    const rc = build(['sunquan', 'huatuo', 'guojia'], ['caocao', 'zhenji', 'xiahoudun'], 179)
    const rcUser = rc.generals[3]
    for (const g of rc.generals) g.hand = []
    rc.activeGeneralIndex = 3
    rc.activePlayerFaction = Faction.WARM
    rc.deck = Array.from({ length: 10 }, (_, i) => card('rc-d' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    syncCardState(rc)
    rcUser.hand = [card('rc-chain', TrickCardName.IRON_CHAIN, CardSuit.SPADE, 4, CardCategory.TRICK, { trickType: 'instant' })]
    syncCardState(rc)
    handleUseCard(rc, HUMAN_PLAYER_ID, { cardId: 'rc-chain', targetIndices: [], extra: { recast: true } } as any)
    syncCardState(rc)
    check('铁索连环的重铸不计入过牌', ensureBattleStats(rc).warm.selfDraws === 0,
        ensureBattleStats(rc).warm.selfDraws)

    // 观星：置顶的那几张是技能从未知牌里挑的，摸到时算过牌——哪怕正好占满摸牌阶段的保底两张
    const gx = build(['zhugeliang', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 180)
    const gxUser = gx.generals[3]
    for (const g of gx.generals) g.hand = []
    gx.activeGeneralIndex = 3
    gx.activePlayerFaction = Faction.WARM
    gx.turnPhase = TurnPhase.TURN_START
    gx.pendingResponseQueue = []
    gx.deck = Array.from({ length: 10 }, (_, i) => card('gx-d' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    syncCardState(gx)
    const gxViewed = gx.deck.splice(0, 5)
    gx.pendingResponseQueue = [{
        type: ResponseType.SKILL_GUANXING_ARRANGE,
        targetGeneralIndex: 3,
        context: { guanxingCards: gxViewed },
    }]
    handleRespond(gx, HUMAN_PLAYER_ID, {
        topCardIds: [gxViewed[0].id, gxViewed[1].id],
        bottomCardIds: gxViewed.slice(2).map((c) => c.id),
    } as any)
    syncCardState(gx)
    check('观星挑出来的牌计入过牌',
        ensureBattleStats(gx).warm.selfDraws === 2 && gxUser.hand.length === 2,
        `${ensureBattleStats(gx).warm.selfDraws}/${gxUser.hand.length}/${queue(gx)}`)
}

console.log('[装备离场联动]')
{
    // 狞恶弃置目标装备：目标拥有枭姬时应询问摸两张
    const s = build(['dianwei_jie', 'sunshangxiang', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 501)
    const dw = s.generals[3]
    const sx = s.generals[4]
    s.deck = Array.from({ length: 6 }, (_, i) =>
        card('xj-d' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    sx.equip.weapon = card('xj-w', EquipmentCardName.CROSSBOW, CardSuit.SPADE, 1,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON })
    dealDamage(s, dw, sx, 1)
    dealDamage(s, dw, sx, 1)
    // 狞恶“弃置其场上一张牌”由界典韦本人选：先确认选牌询问，再由其选中的牌触发枭姬
    const ngPick = findPending(s, 'dianwei_jie_ninge_pick')
    if (ngPick) {
        s.pendingResponseQueue = [ngPick]
        handleRespond(s, dw.playerId, { cardIds: ['xj-w'] } as any)
    }
    check('狞恶弃装备触发枭姬询问', !!ngPick && !!findPending(s, 'sunshangxiang_xiaoji'), queue(s))

    // 狞恶弃置屈晃装备：泥首应在牌进入弃牌堆后询问
    const s2 = build(['dianwei_jie', 'quhuang', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 502)
    const dw2 = s2.generals[3]
    const qu = s2.generals[4]
    qu.equip.weapon = card('ns-w', EquipmentCardName.CROSSBOW, CardSuit.SPADE, 1,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON })
    dealDamage(s2, dw2, qu, 1)
    dealDamage(s2, dw2, qu, 1)
    const ngPick2 = findPending(s2, 'dianwei_jie_ninge_pick')
    if (ngPick2) {
        s2.pendingResponseQueue = [ngPick2]
        handleRespond(s2, dw2.playerId, { cardIds: ['ns-w'] } as any)
    }
    check('狞恶弃装备触发泥首询问', !!ngPick2 && !!findPending(s2, 'quhuang_nishou'), queue(s2))
}

{
    // 直谏替换目标装备：旧装备进弃牌堆并询问泥首
    const s = build(['zhangzhaozhanghong_jie', 'quhuang', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 503)
    const zz = s.generals[3]
    const qu = s.generals[4]
    s.deck = Array.from({ length: 2 }, (_, i) =>
        card('zj-d' + i, BasicCardName.PEACH, CardSuit.HEART, i + 1))
    zz.hand = [card('zj-new', EquipmentCardName.CROSSBOW, CardSuit.SPADE, 7,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON })]
    qu.equip.weapon = card('zj-old', EquipmentCardName.KYLIN_BOW, CardSuit.HEART, 5,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON })
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhangzhao_zhijian', targetIndices: [4], cardIds: ['zj-new'] } as any)
    check('直谏替换的旧装备进入弃牌堆', s.discard.some(c => c.id === 'zj-old'),
        { discard: s.discard.map(c => c.id), equip: qu.equip.weapon?.id, queue: queue(s) })
    check('直谏替换装备后询问泥首', !!findPending(s, 'quhuang_nishou'), queue(s))
}

{
    // 强袭弃置武器只触发一次枭姬
    const s = build(['sunshangxiang', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 504)
    const sx = s.generals[3]
    sx.acquiredSkills = ['dianwei_jie_qiangxi']
    sx.equip.weapon = card('qx-w', EquipmentCardName.CROSSBOW, CardSuit.SPADE, 1,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON })
    s.deck = Array.from({ length: 8 }, (_, i) =>
        card('qx-d' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'dianwei_jie_qiangxi', targetIndices: [0], cardIds: ['qx-w'] } as any)
    check('强袭弃武器只触发一次枭姬', sx.hand.length === 2,
        { hand: sx.hand.length, queue: queue(s) })
}

{
    // 雄乱废除装备区：每失去一张装备都触发一次枭姬
    const s = build(['zhangxiu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 505)
    const zx = s.generals[3]
    zx.acquiredSkills = ['sunshangxiang_xiaoji']
    zx.equip.weapon = card('xl-w', EquipmentCardName.CROSSBOW, CardSuit.SPADE, 1,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON })
    zx.equip.armor = card('xl-a', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.CLUB, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
    s.deck = Array.from({ length: 8 }, (_, i) =>
        card('xl-d' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhangxiu_xiongluan', targetIndices: [0] } as any)
    check('雄乱废除装备区时每张装备各触发一次枭姬', zx.hand.length === 4,
        { hand: zx.hand.length, queue: queue(s) })
    check('雄乱：记录废除判定区来源', zx.abolishedJudgeZoneSource === '雄乱', zx.abolishedJudgeZoneSource)
}

console.log('[伤害恢复不重复结算]')
{
    // 天香放弃：骄恣在询问前已 +1，恢复时不应再加一次
    const s = build(['xiaoqiao', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 601)
    const xq = s.generals[3]
    xq.acquiredSkills = ['quyi_jiaozi']
    xq.hand = [
        card('tx-h', BasicCardName.PEACH, CardSuit.HEART, 7),
        card('tx-x', BasicCardName.PEACH, CardSuit.CLUB, 8),
    ]
    const hpBefore = xq.hp
    dealDamage(s, s.generals[0], xq, 1)
    check('天香放弃前已询问', !!findPending(s, 'xiaoqiao_tianxiang'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('天香放弃后骄恣只结算一次', hpBefore - xq.hp === 2,
        { sunjian_yinghun_lostHp: hpBefore - xq.hp, queue: queue(s) })
}

{
    // 天香放弃后仍保留 fromSlash，伤害后的【悲歌】应照常询问
    const s = build(['xiaoqiao', 'huatuo', 'sunquan'], ['caocao', 'caiwenji_jie', 'zhenji'], 602)
    const xq = s.generals[3]
    const cwj = s.generals[1]
    xq.hand = [card('tx-h2', BasicCardName.PEACH, CardSuit.HEART, 7)]
    cwj.hand = [card('bg-h', BasicCardName.PEACH, CardSuit.DIAMOND, 3)]
    s.deck = [card('bg-d', BasicCardName.PEACH, CardSuit.HEART, 9)]
    dealDamage(s, s.generals[0], xq, 1, undefined, { fromSlash: true })
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('天香放弃后仍按【杀】触发悲歌', !!findPending(s, 'caiwenji_jie_beige'), queue(s))
}

{
    // 恪守放弃：公清（范围 < 3 调为 1）在询问前已结算，恢复时不应再结算一次
    const s = build(['huatuo', 'guojia', 'lukang'], ['caocao', 'zhenji', 'sunquan'], 603)
    const target = s.generals[5]
    target.acquiredSkills = ['panjun_gongqing']
    target.hand = [
        card('ks2a', BasicCardName.DODGE, CardSuit.DIAMOND, 2),
        card('ks2b', BasicCardName.PEACH, CardSuit.DIAMOND, 3),
    ]
    s.generals[0].equip.weapon = card('ks-w', EquipmentCardName.KYLIN_BOW, CardSuit.HEART, 5,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 2 })
    const hpBefore = target.hp
    dealDamage(s, s.generals[0], target, 2)
    check('恪守放弃前已询问', !!findPending(s, 'lukang_keshou'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('恪守放弃后公清只结算一次（范围<3调为1）', hpBefore - target.hp === 1,
        { hpLoss: hpBefore - target.hp, queue: queue(s) })
}

{
    // 修备（族陆康）：拼点双方有装备牌时须用装备区的牌，手牌为空的角色也能拼点
    const s = build(['huatuo', 'guojia', 'lukang_zu'], ['caocao', 'zhenji', 'sunquan'], 605)
    const lk = s.generals[5]
    const foe = s.generals[0]
    s.turnSerial = 71
    s.activeGeneralIndex = 5
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    lk.hand = [card('xb-h', BasicCardName.ATTACK, CardSuit.CLUB, 9)]
    lk.equip.weapon = card('xb-w', EquipmentCardName.CROSSBOW, CardSuit.HEART, 6,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON })
    foe.hand = [card('xb-f', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.deck = [
        card('xb-d1', BasicCardName.PEACH, CardSuit.HEART, 9),
        card('xb-d2', EquipmentCardName.CROSSBOW, CardSuit.HEART, 2,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON }),
        card('xb-d3', BasicCardName.PEACH, CardSuit.HEART, 4),
    ]
    // 不带目标发动：孤城仍按原样先问拼点目标（带目标时会被 applySkillUseInputs 直接消费，见 _checks-skills-4b）
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'lukang_zu_gucheng' } as any)
    check('修备：孤城先询问拼点目标', !!findPending(s, 'lukang_zu_gucheng_target'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    const xbAsk = findPending(s, 'pindian')
    check('修备：有装备时只能选装备区的牌拼点',
        !!xbAsk && JSON.stringify(pendingCtx(xbAsk).candidateCardIds) === JSON.stringify(['xb-w']),
        { ctx: xbAsk && pendingCtx(xbAsk).candidateCardIds, queue: queue(s) })
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['xb-w'] } as any)
    handleRespond(s, AI_PLAYER_ID, { cardIds: ['xb-f'] } as any)
    check('修备：拼点牌离开装备区并进入弃牌堆',
        !lk.equip.weapon && s.discard.some(c => c.id === 'xb-w'),
        { equip: lk.equip.weapon?.id, discard: s.discard.map(c => c.id) })
    check('修备：没赢时获得同色基本牌与装备牌各一张',
        lk.hand.some(c => c.id === 'xb-d1') && lk.hand.some(c => c.id === 'xb-d2'),
        lk.hand.map(c => c.id))
    check('修备：孤城没赢后照常摸 X 张',
        (lk.guchengCount ?? 0) === 1 && lk.hand.some(c => c.id === 'xb-d3'),
        { count: lk.guchengCount, hand: lk.hand.map(c => c.id) })
}

{
    // 绝围②：结算后可对原目标之一再次使用此牌，【杀】保留属性，群体锦囊不能只对一名目标重复
    const s = build(['lujing_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 606)
    const lj = s.generals[3]
    const foeA = s.generals[4]
    s.turnSerial = 72
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    foeA.hand = []
    const fireSlash = card('jw-fs', BasicCardName.FIRE_SLASH, CardSuit.HEART, 9)
    s.discard.push(fireSlash)
    resolveJueweiRepeat(s, lj, fireSlash, 4)
    const dodge = s.pendingResponseQueue.find(p => p.type === ResponseType.DODGE)
    check('绝围：对原目标再次使用此牌且保留火属性',
        !!dodge && pendingCtx(dodge).attackCard?.nature === 'fire', queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('绝围：再次使用的【杀】照常结算伤害', foeA.hp === foeA.maxHp - 1, foeA.hp)

    s.pendingResponseQueue = []
    const arrows = card('jw-aoe', TrickCardName.BARBARIANS, CardSuit.SPADE, 7, CardCategory.TRICK, { trickType: TrickType.INSTANT })
    s.discard.push(arrows)
    resolveJueweiRepeat(s, lj, arrows, 4)
    check('绝围：群体锦囊不能只对单一目标重复', s.pendingResponseQueue.length === 0, queue(s))
}

{
    // 竭缘选牌结算后恢复：fromSlash 未丢失，伤害后的【悲歌】仍应询问
    const s = build(['lingju', 'huatuo', 'sunquan'], ['caocao', 'caiwenji_jie', 'zhenji'], 604)
    const lj = s.generals[3]
    const cwj = s.generals[1]
    lj.hand = [card('jy-r', BasicCardName.PEACH, CardSuit.HEART, 5)]
    cwj.hand = [card('bg2-h', BasicCardName.PEACH, CardSuit.DIAMOND, 3)]
    s.deck = [card('bg2-d', BasicCardName.PEACH, CardSuit.HEART, 9)]
    dealDamage(s, s.generals[0], lj, 2, undefined, { fromSlash: true })
    check('竭缘受伤时提供发动窗口', !!findPending(s, 'lingju_jieyuan_def'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'discard' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['jy-r'] } as any)
    check('竭缘选牌后伤害-1', lj.hp === lj.maxHp - 1, { hp: lj.hp, queue: queue(s) })
    check('竭缘结算后仍按【杀】触发悲歌', !!findPending(s, 'caiwenji_jie_beige'), queue(s))
}

{
    // 竭缘（灵雎）：背水后只保留一个时机且数值翻倍；另一时机不再询问
    const s = build(['lingju', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 607)
    const lj = s.generals[3]
    lj.maxHp = 6
    lj.hp = 6
    lj.hand = [
        card('jyx-b', BasicCardName.ATTACK, CardSuit.SPADE, 5),
        card('jyx-r1', BasicCardName.PEACH, CardSuit.HEART, 6),
        card('jyx-r2', BasicCardName.PEACH, CardSuit.DIAMOND, 7),
    ]
    s.deck = [
        card('jyx-d1', BasicCardName.DODGE, CardSuit.HEART, 9),
        card('jyx-d2', BasicCardName.PEACH, CardSuit.DIAMOND, 8),
        card('jyx-d3', BasicCardName.PEACH, CardSuit.HEART, 4),
    ]
    s.pendingResponseQueue = []
    dealDamage(s, s.generals[0], lj, 2)
    const bsAsk = findPending(s, 'lingju_jieyuan_def')
    check('竭缘：背水作为一项出现在受伤时机',
        !!bsAsk && ((pendingCtx(bsAsk).options as { action: string }[] | undefined) ?? [])
            .some(o => o.action === 'beishui'),
        bsAsk && pendingCtx(bsAsk).options)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'beishui' } as any)
    check('竭缘背水：本次伤害照常结算且只保留受伤时机',
        lj.hp === 4 && lj.jieyuanMode === 'def', { hp: lj.hp, mode: lj.jieyuanMode })

    s.pendingResponseQueue = []
    dealDamage(s, lj, s.generals[0], 1)
    check('竭缘背水后：造成伤害时不再询问',
        !s.pendingResponseQueue.some(p => String(pendingCtx(p).skillId ?? '').startsWith('lingju_jieyuan')),
        queue(s))

    s.pendingResponseQueue = []
    dealDamage(s, s.generals[0], lj, 3)
    const bsAsk2 = findPending(s, 'lingju_jieyuan_def')
    check('竭缘背水后：弃牌选项改为-2',
        !!bsAsk2 && ((pendingCtx(bsAsk2).options as { action: string; label: string }[] | undefined) ?? [])
            .some(o => o.action === 'discard' && o.label.includes('-2')),
        bsAsk2 && pendingCtx(bsAsk2).options)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'discard' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['jyx-r2'] } as any)
    check('竭缘背水后：弃红牌令伤害-2', lj.hp === 3, { hp: lj.hp, queue: queue(s) })

    s.pendingResponseQueue = []
    const handBeforeJyx = lj.hand.length
    dealDamage(s, s.generals[0], lj, 1)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'gain' } as any)
    check('竭缘背水后：获得牌堆中两张红色牌',
        lj.hand.length === handBeforeJyx + 2,
        { hand: lj.hand.map(c => c.id), queue: queue(s) })
}

console.log('[技能询问缺少响应处理]')
{
    // 集智②（界黄月英）：确认后应弃置摸到的基本牌并 +1 手牌上限
    const s = build(['huangyueying_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 611)
    const hyy = s.generals[3]
    hyy.hand = [card('jz-t', TrickCardName.DRAW_TWO, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: 'instant' })]
    s.generals[0].hand = [card('jz-d', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s.deck = [card('jz-b', BasicCardName.DODGE, CardSuit.HEART, 2)]
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'jz-t' } as any)
    negateWindowTimeout(s)
    check('集智①使用锦囊时先询问摸牌', !!findPending(s, 'huangyueying_jizhi')
        && pendingCtx(findPending(s, 'huangyueying_jizhi')!).huangyueying_jizhi_prompt === true, queue(s))
    // 答①：确认摸牌并继续结算本次锦囊
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    negateWindowTimeout(s)
    check('集智②确认前已询问', !!findPending(s, 'huangyueying_jizhi'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('集智②确认后弃置基本牌并+1手牌上限',
        !hyy.hand.some(c => c.id === 'jz-b') && (hyy.handLimitDelta ?? 0) === 1,
        { hand: hyy.hand.map(c => c.id), delta: hyy.handLimitDelta, queue: queue(s) })
}

{
    // 天命（刘协）：体力最高的另一名角色也要能弃牌摸牌
    const s = build(['caocao', 'liuxie', 'huatuo'], ['guojia', 'zhenji', 'sunquan'], 612)
    const lx = s.generals[4]
    const ht = s.generals[5]
    ht.hp = 5
    lx.hand = [
        card('tm-a', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('tm-b', BasicCardName.ATTACK, CardSuit.CLUB, 3),
    ]
    ht.hand = [
        card('tm-c', BasicCardName.DODGE, CardSuit.DIAMOND, 4),
        card('tm-d', BasicCardName.ATTACK, CardSuit.SPADE, 5),
    ]
    s.generals[3].hand = [card('tm-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.deck = Array.from({ length: 4 }, (_, i) => card('tm-draw' + i, BasicCardName.PEACH, CardSuit.HEART, 9))
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'tm-slash', targetIndices: [4] } as any)
    check('天命先询问刘协', !!findPending(s, 'liuxie_tianming'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    if (s.pendingResponseQueue[0]?.type === ResponseType.DODGE) {
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    }
    check('刘协天命选牌窗口存在', !!findPending(s, 'liuxie_tianming'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['tm-a', 'tm-b'] } as any)
    check('天命随后询问体力最高的角色', !!findPending(s, 'liuxie_tianming_other'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('天命另一角色也出现选牌窗口', !!findPending(s, 'liuxie_tianming_other'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['tm-c', 'tm-d'] } as any)
    check('天命另一角色弃两张后摸两张', ht.hand.length === 2 && ht.hand.every(c => c.id.startsWith('tm-draw')),
        { hand: ht.hand.map(c => c.id), queue: queue(s) })
}

{
    // 毅谋（鲍信）：选择交出手牌后应交给目标并摸一张，而不是被当成弃牌
    const s = build(['baoxin', 'huatuo', 'sunce'], ['sunquan', 'guojia', 'zhenji'], 613)
    const bx = s.generals[3]
    const damaged = s.generals[4]
    const receiver = s.generals[1]
    damaged.hand = [card('ym-give', BasicCardName.DODGE, CardSuit.HEART, 6)]
    s.deck = [card('ym-draw', BasicCardName.PEACH, CardSuit.HEART, 8)]
    dealDamage(s, s.generals[0], damaged, 1)
    check('毅谋受到伤害后询问', !!findPending(s, 'baoxin_yimou'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'giveDraw' } as any)
    check('毅谋选择交牌对象', !!findPending(s, 'baoxin_yimou_give'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 1 } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['ym-give'] } as any)
    check('毅谋交出手牌并摸一张',
        receiver.hand.some(c => c.id === 'ym-give') && damaged.hand.some(c => c.id === 'ym-draw') && damaged.hand.length === 1,
        { receiver: receiver.hand.map(c => c.id), damaged: damaged.hand.map(c => c.id), queue: queue(s) })
}

{
    // 毅谋：自己受到伤害（距离0）也属于“与你距离1以内的一名角色”
    const s = build(['baoxin', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 615)
    const bx = s.generals[3]
    s.pendingResponseQueue = []
    dealDamage(s, s.generals[0], bx, 1)
    check('毅谋：自己受到伤害后也询问', !!findPending(s, 'baoxin_yimou'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
}

{
    // 拾昔（族陆郁生）：选择目标应走 SKILL_CHOOSE_TARGET，而不是登记成发动确认
    const s = build(['luyusheng_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 614)
    const ly = s.generals[3]
    ly.shixiRecords = [{ suit: 'spade', name: 'duel' } as any]
    ly.hand = [card('sx-s', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'luyusheng_zu_shixi' } as any)
    check('拾昔选择记录牌', !!findPending(s, 'luyusheng_zu_shixi'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'shixi_spade' } as any)
    check('拾昔选择使用目标', !!findPending(s, 'luyusheng_zu_shixi_target'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    check('拾昔弃置同花色牌并结算',
        !ly.hand.some(c => c.id === 'sx-s') && s.log.some(l => l.text.includes('【拾昔】')),
        { hand: ly.hand.map(c => c.id), queue: queue(s) })
}

console.log('[伤逝：失去手牌的通用检测]')
{
    // 弃牌阶段：弃到低于已损失体力值后询问；确认摸牌并正常结束回合
    const s = build(['zhangchunhua_jie', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 616)
    const zch = s.generals[3]
    zch.hp = 1
    zch.hand = [
        card('ss1', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('ss2', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('ss3', BasicCardName.PEACH, CardSuit.CLUB, 4),
    ]
    s.turnPhase = TurnPhase.DISCARD
    s.deck = Array.from({ length: 4 }, (_, i) => card('ssd' + i, BasicCardName.PEACH, CardSuit.DIAMOND, (i % 9) + 1))
    handleDiscard(s, HUMAN_PLAYER_ID, ['ss1', 'ss2'])
    const ssPending = findPending(s, 'zhangchunhua_shangshi')
    check('弃牌阶段弃牌后询问伤逝', !!ssPending, queue(s))
    check('伤逝询问带弃牌阶段续接标记', (ssPending?.context as any)?.zhangchunhua_shangshi_discardPhase === true)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('伤逝确认后摸至已损失体力值', zch.hand.length === 2, zch.hand.map((c: any) => c.id))
    check('伤逝结算后弃牌阶段结束', s.activeGeneralIndex !== 3 && !findPending(s, 'zhangchunhua_shangshi'),
        { active: s.activeGeneralIndex, queue: queue(s) })
}

{
    // 弃牌阶段：拒绝伤逝也要结束回合，不能停在弃牌阶段
    const s = build(['zhangchunhua_jie', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 617)
    const zch = s.generals[3]
    zch.hp = 1
    zch.hand = [
        card('sd1', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('sd2', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('sd3', BasicCardName.PEACH, CardSuit.CLUB, 4),
    ]
    s.turnPhase = TurnPhase.DISCARD
    handleDiscard(s, HUMAN_PLAYER_ID, ['sd1', 'sd2'])
    check('拒绝伤逝前已询问', !!findPending(s, 'zhangchunhua_shangshi'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('拒绝伤逝后不再追问', !findPending(s, 'zhangchunhua_shangshi'), queue(s))
    check('拒绝伤逝后弃牌阶段结束', s.activeGeneralIndex !== 3 && zch.hand.length === 1,
        { active: s.activeGeneralIndex, hand: zch.hand.length })
}

{
    // 通用检测：任何入口造成的手牌减少（如顺手牵羊）都要补询问
    const s = build(['zhangchunhua_jie', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 618)
    const zch = s.generals[3]
    zch.hp = 1
    zch.hand = [
        card('tg1', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('tg2', BasicCardName.DODGE, CardSuit.HEART, 3),
    ]
    syncCardState(s)
    zch.hand = zch.hand.slice(1)
    syncCardState(s)
    check('非弃牌阶段失去手牌也询问伤逝', !!findPending(s, 'zhangchunhua_shangshi'), queue(s))
    const ssCount = s.pendingResponseQueue.filter((p: any) => pendingCtx(p).skillId === 'zhangchunhua_shangshi').length
    syncCardState(s)
    check('同一批失去不重复询问', ssCount === 1
        && s.pendingResponseQueue.filter((p: any) => pendingCtx(p).skillId === 'zhangchunhua_shangshi').length === 1,
        queue(s))
}

{
    // 翦灭：弃牌后先询问伤逝，再产生【决斗】
    const s = build(['zhangchunhua_jie', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 619)
    const zch = s.generals[3]
    zch.hp = 2
    zch.hand = [card('jm1', BasicCardName.ATTACK, CardSuit.HEART, 5)]
    s.generals[0].hand = []
    s.deck = [card('jmd', BasicCardName.PEACH, CardSuit.DIAMOND, 6)]
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhangchunhua_jianmie', targetIndices: [0] } as any)
    check('翦灭先询问颜色', !!findPending(s, 'zhangchunhua_jianmie'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'red' } as any)
    handleRespond(s, AI_PLAYER_ID, { action: 'red' } as any)
    check('翦灭弃牌后询问伤逝', !!findPending(s, 'zhangchunhua_shangshi'), queue(s))
    check('伤逝排在翦灭决斗之前',
        queue(s).indexOf('skill_activate_confirm/zhangchunhua_shangshi')
        < queue(s).indexOf('skill_activate_confirm/zhangchunhua_jianmie_duel'), queue(s))
    check('伤逝结算前尚未产生决斗', !s.log.some((l: any) => l.text.includes('视为对')),
        s.log.map((l: any) => l.text))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    processAutoExecutePending(s)
    check('伤逝摸至已损失体力值后再决斗', zch.hand.length === 1
        && s.log.some((l: any) => l.text.includes('视为对') && l.text.includes('决斗')),
        { hand: zch.hand.map((c: any) => c.id), log: s.log.map((l: any) => l.text) })
}

{
    // 翦灭：拒绝伤逝时决斗仍要接续
    const s = build(['zhangchunhua_jie', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 620)
    const zch = s.generals[3]
    zch.hp = 2
    zch.hand = [card('jn1', BasicCardName.ATTACK, CardSuit.HEART, 5)]
    s.generals[0].hand = []
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhangchunhua_jianmie', targetIndices: [0] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'red' } as any)
    handleRespond(s, AI_PLAYER_ID, { action: 'red' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    processAutoExecutePending(s)
    check('拒绝伤逝后仍产生决斗', zch.hand.length === 0
        && s.log.some((l: any) => l.text.includes('视为对') && l.text.includes('决斗')),
        { hand: zch.hand.map((c: any) => c.id), log: s.log.map((l: any) => l.text) })
}

{
    // 重铸铁索连环：先失去手牌询问伤逝，伤逝结算后再摸重铸的那一张，不能先摸牌把伤逝时机吞掉
    const s = build(['zhangchunhua_jie', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 623)
    const zch = s.generals[3]
    zch.maxHp = 4
    zch.hp = 2
    zch.hand = [
        card('rc-ss', TrickCardName.IRON_CHAIN, CardSuit.SPADE, 11, CardCategory.TRICK, { trickType: 'instant' }),
        card('rc-keep', BasicCardName.DODGE, CardSuit.HEART, 5),
    ]
    s.deck = [
        card('rc-d1', BasicCardName.PEACH, CardSuit.CLUB, 6),
        card('rc-d2', BasicCardName.PEACH, CardSuit.DIAMOND, 7),
    ]
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'rc-ss', targetIndices: [], extra: { recast: true } })
    check('重铸：失去手牌后先询问伤逝', !!findPending(s, 'zhangchunhua_shangshi'), queue(s))
    check('重铸：伤逝结算前不先摸重铸牌', zch.hand.length === 1 && zch.hand[0].id === 'rc-keep',
        zch.hand.map((c: any) => c.id))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('重铸：伤逝先摸至已损失体力值', zch.hand.length === 2,
        zch.hand.map((c: any) => c.id))
    processAutoExecutePending(s)
    check('重铸：伤逝结算后再摸重铸牌', zch.hand.length === 3
        && zch.hand.some((c: any) => c.id === 'rc-d1')
        && zch.hand.some((c: any) => c.id === 'rc-d2'),
        zch.hand.map((c: any) => c.id))
    const ssLog = s.log.findIndex((l: any) => l.text.includes('发动【伤逝】'))
    const recastDrawLog = s.log.findIndex((l: any) => l.text.includes('摸了 1 张牌'))
    check('重铸：日志顺序为先伤逝后重铸摸牌', ssLog >= 0 && recastDrawLog > ssLog,
        s.log.map((l: any) => l.text))
}

{
    // 重铸铁索连环：拒绝伤逝时重铸摸牌照常接续
    const s = build(['zhangchunhua_jie', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 624)
    const zch = s.generals[3]
    zch.maxHp = 4
    zch.hp = 2
    zch.hand = [
        card('rd-ss', TrickCardName.IRON_CHAIN, CardSuit.SPADE, 12, CardCategory.TRICK, { trickType: 'instant' }),
        card('rd-keep', BasicCardName.DODGE, CardSuit.HEART, 6),
    ]
    s.deck = [
        card('rd-d1', BasicCardName.PEACH, CardSuit.CLUB, 8),
        card('rd-d2', BasicCardName.PEACH, CardSuit.DIAMOND, 9),
    ]
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'rd-ss', targetIndices: [], extra: { recast: true } })
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    processAutoExecutePending(s)
    check('重铸：拒绝伤逝后仍摸重铸牌', zch.hand.length === 2
        && zch.hand.some((c: any) => c.id === 'rd-d1'),
        zch.hand.map((c: any) => c.id))
}

{
    // 制衡：先弃牌，伤逝（手牌数小于已损失体力）应早于制衡的等量摸牌
    const s = build(['zhangchunhua_jie', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 625)
    const zch = s.generals[3]
    zch.acquiredSkills.push('sunquan_zhiheng')
    zch.maxHp = 4
    zch.hp = 2
    zch.hand = [
        card('zh-throw', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('zh-keep', BasicCardName.DODGE, CardSuit.HEART, 4),
    ]
    s.deck = [
        card('zh-d1', BasicCardName.PEACH, CardSuit.CLUB, 5),
        card('zh-d2', BasicCardName.PEACH, CardSuit.DIAMOND, 6),
        card('zh-d3', BasicCardName.PEACH, CardSuit.HEART, 7),
    ]
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'sunquan_zhiheng', cardIds: ['zh-throw'] } as any)
    check('制衡：弃牌后先询问伤逝', !!findPending(s, 'zhangchunhua_shangshi'), queue(s))
    check('制衡：伤逝结算前不先摸制衡牌', zch.hand.length === 1 && zch.hand[0].id === 'zh-keep',
        zch.hand.map((c: any) => c.id))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('制衡：伤逝先补至已损失体力', zch.hand.length === 2,
        zch.hand.map((c: any) => c.id))
    processAutoExecutePending(s)
    check('制衡：伤逝后再摸制衡牌', zch.hand.length === 3
        && zch.hand.some((c: any) => c.id === 'zh-d1')
        && zch.hand.some((c: any) => c.id === 'zh-d2'),
        zch.hand.map((c: any) => c.id))
}

{
    // 苦肉：失去体力使已损失体力增加，伤逝应早于苦肉摸两张
    const s = build(['zhangchunhua_jie', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 626)
    const zch = s.generals[3]
    zch.acquiredSkills.push('huanggai_kurou')
    zch.maxHp = 4
    zch.hp = 2
    zch.hand = [
        card('kr-a', BasicCardName.ATTACK, CardSuit.SPADE, 8),
        card('kr-b', BasicCardName.DODGE, CardSuit.HEART, 9),
    ]
    s.deck = [
        card('kr-d1', BasicCardName.PEACH, CardSuit.CLUB, 10),
        card('kr-d2', BasicCardName.PEACH, CardSuit.DIAMOND, 11),
        card('kr-d3', BasicCardName.PEACH, CardSuit.HEART, 12),
    ]
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'huanggai_kurou' } as any)
    check('苦肉：失去体力后先询问伤逝', !!findPending(s, 'zhangchunhua_shangshi'), queue(s))
    check('苦肉：伤逝结算前不先摸苦肉牌', zch.hand.length === 2 && zch.hp === 1,
        { hand: zch.hand.map((c: any) => c.id), hp: zch.hp })
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('苦肉：伤逝先补至新的已损失体力', zch.hand.length === 3,
        zch.hand.map((c: any) => c.id))
    processAutoExecutePending(s)
    check('苦肉：伤逝后再摸苦肉的2张牌', zch.hand.length === 5
        && zch.hand.some((c: any) => c.id === 'kr-d2')
        && zch.hand.some((c: any) => c.id === 'kr-d3'),
        zch.hand.map((c: any) => c.id))
}

console.log('[技能发动统计：括号明细日志]')
{
    const s = build(['dingfeng', 'zhangchunhua_jie', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 621)
    addLog(s, '【丁奉】【短兵】令【郭嘉】需使用两张【闪】才能抵消')
    check('括号明细计入技能发动', ensureBattleStats(s).warm.skillUsesByName['短兵'] === 1,
        ensureBattleStats(s).warm.skillUsesByName)
    addLog(s, '【丁奉】【短兵】令【甄姬】需使用两张【闪】才能抵消')
    check('同一技能的连续明细只计一次', ensureBattleStats(s).warm.skillUsesByName['短兵'] === 1,
        ensureBattleStats(s).warm.skillUsesByName)
    addLog(s, '【丁奉】使用了【杀】')
    addLog(s, '【丁奉】【短兵】令【夏侯惇】需使用两张【闪】才能抵消')
    check('间隔后的再次发动正常计数', ensureBattleStats(s).warm.skillUsesByName['短兵'] === 2,
        ensureBattleStats(s).warm.skillUsesByName)

    addLog(s, '【界张春华】【伤逝】摸了1张牌')
    check('伤逝明细先计入', ensureBattleStats(s).warm.skillUsesByName['伤逝'] === 1,
        ensureBattleStats(s).warm.skillUsesByName)
    addLog(s, '【界张春华】发动【伤逝】，摸了1张牌')
    check('明确发动回滚同一次明细', ensureBattleStats(s).warm.skillUsesByName['伤逝'] === 1,
        ensureBattleStats(s).warm.skillUsesByName)

    addLog(s, '【丁奉】【洛神】判定黑色')
    check('非自身技能名的括号日志不计入', ensureBattleStats(s).warm.skillUsesByName['洛神'] === undefined,
        ensureBattleStats(s).warm.skillUsesByName)
}

{
    // 短兵生效时应留下结构化技能日志
    const s = build(['dingfeng', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 622)
    const df = s.generals[3]
    df.hand = [card('df-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'df-slash', targetIndices: [2] } as any)
    check('短兵生效时写入技能日志', s.log.some((l: any) => l.text.includes('发动【短兵】')),
        s.log.map((l: any) => l.text))
    check('短兵日志计入技能发动', ensureBattleStats(s).warm.skillUsesByName['短兵'] === 1,
        ensureBattleStats(s).warm.skillUsesByName)
}

console.log('[承许攸、闪张郃：开局势力选择]')
{
    const s = build(['xuyou_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 713)
    const xy = s.generals.find((g) => g.generalId === 'xuyou_sp')!
    s.pendingResponseQueue = []
    triggerKingdomChoose(s)
    const chooseQun = findPending(s, 'setup_kingdom')
    check('开局：承许攸选择势力', !!chooseQun, queue(s))
    const qunOptions = ((chooseQun?.context.options ?? []) as { action: string }[]).map((o) => o.action).sort()
    check('开局：选项由势力技反推（群/魏）', qunOptions.join() === 'qun,wei', qunOptions)
    if (chooseQun) {
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'qun' } as any)
        check('开局：可选群势力（轻袭）', xy.kingdomOverride === 'qun', xy.kingdomOverride)
        check('开局：选完后待响应清空', s.pendingResponseQueue.length === 0, queue(s))
    }

    const s2 = build(['xuyou_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 714)
    const xy2 = s2.generals.find((g) => g.generalId === 'xuyou_sp')!
    s2.pendingResponseQueue = []
    triggerKingdomChoose(s2)
    if (findPending(s2, 'setup_kingdom')) handleRespond(s2, HUMAN_PLAYER_ID, { action: 'wei' } as any)
    check('开局：可选魏势力（烬灭）', xy2.kingdomOverride === 'wei', xy2.kingdomOverride)

    // 闪张郃（穷途/先著）走的是同一条开局询问，验证不是只为闪张辽/承许攸写的特例
    const s3 = build(['zhanghe_shan', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 715)
    const zh3 = s3.generals.find((g) => g.generalId === 'zhanghe_shan')!
    s3.pendingResponseQueue = []
    triggerKingdomChoose(s3)
    const chooseHe = findPending(s3, 'setup_kingdom')
    check('开局：闪张郃也会询问势力', !!chooseHe, queue(s3))
    if (chooseHe) handleRespond(s3, HUMAN_PLAYER_ID, { action: 'wei' } as any)
    check('开局：闪张郃选魏', zh3.kingdomOverride === 'wei', zh3.kingdomOverride)

    // 没有势力技的武将不该被打扰
    const s4 = build(['huatuo', 'sunquan', 'guojia'], ['caocao', 'zhenji', 'zhouyu'], 716)
    s4.pendingResponseQueue = []
    triggerKingdomChoose(s4)
    check('开局：无势力技武将不询问', findPending(s4, 'setup_kingdom') === undefined, queue(s4))
}

console.log('[技能发动统计：统一钩子]')
{
    // 主动技经 handleUseSkill 成功即记一次；技能内部再写「发动【青囊】」不会再记
    const s = build(['huatuo', 'sunquan', 'zhenji'], ['caocao', 'guojia', 'xiahoudun'], 623)
    const ht = s.generals[3]
    ht.hp = 2
    ht.hand = [card('qn1', BasicCardName.PEACH, CardSuit.HEART, 3)]
    syncCardState(s)
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    const qnResult = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'huatuo_qingnang', cardIds: ['qn1'], targetIndices: [3] } as any)
    const qnUses = ensureBattleStats(s).warm.skillUsesByName['青囊'] ?? 0
    check('主动技：一次发动只计一次（内部“发动【青囊】”不重复）',
        !(qnResult && 'error' in qnResult) && qnUses === 1,
        { qnUses, qnResult, log: s.log.slice(-3).map((l: any) => l.text) })

    // 钩子与紧随其后的明确发动日志只算一次
    noteSkillUsed(s, ht, '青囊')
    addLog(s, '【华佗】发动【青囊】，【华佗】回复至 3/3')
    check('钩子：紧随其后的“发动【技能】”不重复计数',
        (ensureBattleStats(s).warm.skillUsesByName['青囊'] ?? 0) === 2,
        ensureBattleStats(s).warm.skillUsesByName)
}

console.log('[衍生技：觉醒/发动后获得]')
{
    // 姜维：志继觉醒后获得诸葛亮【观星】
    const s = build(['jiangwei', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1201)
    const jw = s.generals[3]
    s.turnSerial = 1201
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.TURN_START
    s.pendingResponseQueue = []
    jw.hand = []
    s.deck = Array.from({ length: 10 }, (_, i) => card('jw-d' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    check('姜维：开局没有观星', !generalHasSkill(jw, 'zhugeliang_guanxing'), jw.acquiredSkills)
    runTurnStart(s)
    check('志继：觉醒后获得诸葛亮【观星】',
        jw.awakened === true && jw.acquiredSkills.includes('zhugeliang_guanxing'), jw.acquiredSkills)
}

{
    // 界姜维：志继觉醒后获得的是界诸葛亮的【观星】
    const s = build(['jiangwei_jie', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1202)
    const jw = s.generals[3]
    s.turnSerial = 1202
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.TURN_START
    s.pendingResponseQueue = []
    jw.hand = []
    s.deck = Array.from({ length: 10 }, (_, i) => card('jwj-d' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    check('界姜维：开局没有观星', !generalHasSkill(jw, 'zhugeliang_jie_guanxing'), jw.acquiredSkills)
    runTurnStart(s)
    check('界姜维志继：获得界诸葛亮【观星】',
        jw.awakened === true && jw.acquiredSkills.includes('zhugeliang_jie_guanxing'), jw.acquiredSkills)
}

{
    // 孙策 / 界孙策：魂姿觉醒后获得英姿与英魂
    const s = build(['sunce', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1203)
    const sc = s.generals[3]
    s.turnSerial = 1203
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.TURN_START
    s.pendingResponseQueue = []
    sc.hp = 1
    s.deck = Array.from({ length: 10 }, (_, i) => card('sc-d' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    check('孙策：开局没有英姿英魂',
        !generalHasSkill(sc, 'zhouyu_yingzi') && !generalHasSkill(sc, 'sunjian_yinghun'), sc.acquiredSkills)
    runTurnStart(s)
    check('魂姿：觉醒后获得英姿与英魂',
        sc.awakened === true && sc.acquiredSkills.includes('zhouyu_yingzi')
        && sc.acquiredSkills.includes('sunjian_yinghun'), sc.acquiredSkills)

    const sj = build(['sunce_jie', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1204)
    const scj = sj.generals[3]
    sj.turnSerial = 1204
    sj.activeGeneralIndex = 3
    sj.activePlayerFaction = Faction.WARM
    sj.turnPhase = TurnPhase.TURN_START
    sj.pendingResponseQueue = []
    scj.hp = 1
    sj.deck = Array.from({ length: 10 }, (_, i) => card('scj-d' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    runTurnStart(sj)
    check('界孙策魂姿：英姿用界周瑜版',
        scj.acquiredSkills.includes('zhouyu_jie_yingzi')
        && scj.acquiredSkills.includes('sunjian_yinghun'), scj.acquiredSkills)
}

{
    // 界邓艾：凿险觉醒后才获得【急袭】
    const s = build(['dengai', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1205)
    const dn = s.generals[3]
    s.turnSerial = 1205
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.TURN_START
    s.pendingResponseQueue = []
    dn.generalPile = [
        card('tt1', BasicCardName.PEACH, CardSuit.CLUB, 3),
        card('tt2', BasicCardName.PEACH, CardSuit.CLUB, 4),
        card('tt3', BasicCardName.PEACH, CardSuit.CLUB, 5),
    ]
    s.deck = Array.from({ length: 10 }, (_, i) => card('dn-d' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    check('界邓艾：开局没有急袭', !generalHasSkill(dn, 'dengai_jixi'), dn.acquiredSkills)
    runTurnStart(s)
    check('凿险：觉醒后获得【急袭】',
        dn.awakened === true && dn.acquiredSkills.includes('dengai_jixi'), dn.acquiredSkills)
}

{
    // 界徐庶【荐言】、界吕蒙【攻心】：都是觉醒后获得，开局不拥有
    const xs = build(['xushu', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1206)
    check('界徐庶：开局没有荐言',
        !generalHasSkill(xs.generals[3], 'xushu_jianyan'), xs.generals[3].acquiredSkills)
    const lm = build(['lvmeng_jie', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1207)
    check('界吕蒙：开局没有攻心',
        !generalHasSkill(lm.generals[3], 'lvmeng_jie_gongxin'), lm.generals[3].acquiredSkills)
}

{
    // SP孟获：叛侵由蛮王第 1 项获得
    const s = build(['menghuo_sp', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1208)
    const mh = s.generals[3]
    s.turnSerial = 1208
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    mh.hand = [card('mw1', BasicCardName.PEACH, CardSuit.HEART, 3)]
    s.deck = Array.from({ length: 10 }, (_, i) => card('mh-d' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    check('SP孟获：开局没有叛侵', !generalHasSkill(mh, 'menghuo_sp_panqin'), mh.acquiredSkills)
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'menghuo_sp_manwang', cardIds: ['mw1'] } as any)
    check('蛮王第1项：获得【叛侵】',
        generalHasSkill(mh, 'menghuo_sp_panqin') && mh.panqinOwned === true, `${mh.acquiredSkills}/${queue(s)}`)
}

console.log('[铁索连环：濒死先结算，传导后结算]')
{
    const s = build(['sunquan', 'zhenji', 'luxun_jie'], ['caocao', 'liubei', 'huatuo'], 1210)
    s.pendingResponseQueue = []
    s.turnSerial = 1210
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    const a = s.generals[3]
    const b = s.generals[4]
    a.hp = 1
    a.chained = true
    b.hp = 4
    b.chained = true
    const hpB = b.hp
    dealDamage(s, s.generals[0], a, 1, undefined, { nature: 'fire' })
    check('铁索：传导伤害不先于濒死结算',
        b.hp === hpB && s.pendingResponseQueue[0]?.type === ResponseType.PEACH_SAVE_ASK
        && !findPending(s, 'tie_chain_transmit'),
        `${b.hp}/${queue(s)}`)
    // 无人救：濒死角色阵亡后，伤害尾段的铁索传导才继续结算
    let chainGuard = 0
    while (s.pendingResponseQueue[0]?.type === ResponseType.PEACH_SAVE_ASK && chainGuard++ < 12) {
        const asker = s.generals[s.pendingResponseQueue[0].targetGeneralIndex]
        handleRespond(s, asker.playerId, {} as any)
    }
    check('铁索：濒死结算完成后才结算传导',
        !!findPending(s, 'tie_chain_transmit') || b.hp < hpB,
        `${b.hp}/${queue(s)}`)
}

console.log('[求援：追加目标不受【短兵】距离约束]')
{
    // 求援（界伏皇后）追加的目标由伏皇后指定，不是丁奉自选的额外目标，不该受
    // 【短兵】「额外目标须在距离1以内」约束。旧实现把它按自选目标校验、整张【杀】被拒，
    // 牌留在手里被 AI 反复重试，整局卡死（seed 6087）。
    const s: any = build(['dingfeng', 'fuhuanghou_jie', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1313)
    s.turnSerial = 1313
    const df = s.generals[3]
    df.hand = [card('xq-slash', BasicCardName.ATTACK, CardSuit.SPADE, 9)]
    s.generals[0].hand = [card('xq-junk', BasicCardName.WINE, CardSuit.DIAMOND, 3)]
    s.generals[4].hand = []
    const farDistance = getAttackRange(df, s.generals[0], s.generals).distance
    const opened = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'xq-slash', targetIndices: [4] } as any)
    check('求援：用【杀】指定伏皇后后压入选择询问',
        !(opened && 'error' in (opened as any)) && !!findPending(s, 'fuhuanghou_xuanqiu'),
        `${JSON.stringify(opened)} ${queue(s)}`)
    const xqAsk = findPending(s, 'fuhuanghou_xuanqiu')
    if (xqAsk) handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    // 华佗手里只有【酒】（与【杀】同类别、牌名不同）——拒交才成为额外目标
    if (findPending(s, 'fuhuanghou_xuanqiu_give')) {
        handleRespond(s, AI_PLAYER_ID, { action: 'decline' } as any)
    }
    // 【杀】先结算首目标（伏皇后），额外目标排在它之后：逐个拒闪直到轮到华佗
    for (let i = 0; i < 4; i += 1) {
        const dodge = s.pendingResponseQueue.find((p: any) => p.type === ResponseType.DODGE)
        if (!dodge || dodge.targetGeneralIndex === 0) break
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    }
    check('求援：距离大于1的角色仍可被追加为目标',
        farDistance > 1
        && s.pendingResponseQueue.some((p: any) => p.type === ResponseType.DODGE && p.targetGeneralIndex === 0),
        `距离${farDistance} ${queue(s)} LOG=${(s.log ?? []).slice(-8).map((l: any) => l.text).join(' / ')}`)
    check('求援：追加目标成立后【杀】离开手牌（不再反复重试）',
        !df.hand.some((c: any) => c.id === 'xq-slash'), df.hand.map((c: any) => c.id).join(','))
}

console.log('[武圣当杀：次数与其他【杀】路径同一口径]')
{
    // handleWushengAttack 的次数与其他【杀】路径同一口径：都走 base.slashQuota，
    // 自算 maxAttacks 会漏 cannotSlashTurn / huaibingCount / yingMark。
    // 这里用 cannotSlashTurn（配额 0）验证。
    const s = build(['guanyu', 'huatuo', 'zhenji'], ['sunquan', 'caocao', 'guojia'], 1972)
    s.activeGeneralIndex = 3
    s.turnSerial = 1972
    const gy = s.generals[3]
    // 用红色【闪】当【杀】：【桃】有主动用途，会先被「满血不能使用【桃】」挡掉，测不到配额
    gy.hand = [card('ws-red', BasicCardName.DODGE, CardSuit.HEART, 7)]
    gy.cannotSlashTurn = true
    const blocked = handleUseCard(s, HUMAN_PLAYER_ID,
        { cardId: 'ws-red', targetIndices: [4], extra: { wusheng: true } } as any)
    check('武圣：cannotSlashTurn 时不能把红牌当【杀】使用（与 handleSlashUse 同一配额）',
        !!(blocked && 'error' in blocked), `${JSON.stringify(blocked)} ${queue(s)}`)
    // 对照：同一局面去掉标记后这张牌照常可用，排除「本来就是用不了」
    delete gy.cannotSlashTurn
    gy.hand = [card('ws-red2', BasicCardName.DODGE, CardSuit.HEART, 7)]
    const allowed = handleUseCard(s, HUMAN_PLAYER_ID,
        { cardId: 'ws-red2', targetIndices: [4], extra: { wusheng: true } } as any)
    check('对照：没有配额限制时武圣杀照常成立',
        !(allowed && 'error' in allowed)
        && s.pendingResponseQueue.some((p: any) => p.type === ResponseType.DODGE),
        `${JSON.stringify(allowed)} ${queue(s)}`)
}

console.log('[无懈窗口独占响应提示]')
{
    // 无懈窗口打开期间，队首的响应询问还没轮到玩家：handleRespondImpl 第一步就拒。
    // 界面上的响应面板这时只是死面板，而且层级更高，会把无懈按钮整块压住。
    const s = build(['guojia'], ['xiaoqiao'], 1901)
    const me = s.generals[1]
    s.harvestPool = [card('hp-1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.pendingResponseQueue = [{
        type: ResponseType.HARVEST_PICK,
        targetGeneralIndex: 1,
        context: {
            sourceGeneralIndex: 1,
            needsNegate: false,
            trickCardName: TrickCardName.HARVEST,
        },
    } as any]
    s.negateWindow = {
        trickCardName: TrickCardName.HARVEST,
        trickUserIndex: 1,
        trickTargetIndex: 1,
        trickTargetName: '小乔',
        isCurrentlyNegated: false,
        deferredEffect: undefined,
        hasFollowUpResponse: true,
        passedPlayerIds: [],
        startedAt: Date.now(),
        anyoneHasNegate: true,
    } as any
    const blocked = handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'hp-1' } as any)
    check('无懈窗口打开时五谷丰登选牌被引擎拒绝（选牌面板画出来也发不出去）',
        !!(blocked && 'error' in blocked) && blocked.error.includes('无懈'),
        JSON.stringify(blocked))
    // 对照：窗口关掉后同一张牌选得动，排除「本来就选不了」
    s.negateWindow = undefined
    const picked = handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'hp-1' } as any)
    check('对照：无懈窗口关闭后同一选牌照常成立',
        !(picked && 'error' in picked) && me.hand.some(c => c.id === 'hp-1'),
        `${JSON.stringify(picked)} hand=${me.hand.map(c => c.id).join(',')}`)

    // 无懈可击按「使用」牌记账：在无懈窗口使用【无懈可击】应计入本阶段/本回合使用牌数，
    // 并进入 usedCardNamesThisTurn（止息计数、明典/承启等「使用牌」口径）。
    const s2 = build(['sunquan'], ['zhangfei'], 1902)
    s2.activeGeneralIndex = 0
    s2.generals[0].hand = [card('wy-use-1', TrickCardName.NEGATE, CardSuit.SPADE, 11)]
    s2.negateWindow = {
        trickCardName: TrickCardName.DUEL,
        trickUserIndex: 0,
        trickTargetIndex: 1,
        trickTargetName: '张飞',
        isCurrentlyNegated: false,
        deferredEffect: undefined,
        hasFollowUpResponse: false,
        passedPlayerIds: [],
        startedAt: Date.now(),
        anyoneHasNegate: true,
    } as any
    const wyRes = handleNegateRespond(s2, s2.generals[0].playerId, { cardId: 'wy-use-1', generalIndex: 0 })
    check('无懈可击计入「使用牌」：本阶段用牌数 +1、本回合非响应使用牌数 +1、牌名进入本回合已使用牌名',
        !(wyRes && 'error' in wyRes)
        && (s2.generals[0].cardsUsedPhaseCount ?? 0) === 1
        && (s2.generals[0].usedCardsTurnNoResponse ?? 0) === 1
        && (s2.generals[0].usedCardNamesThisTurn ?? []).includes(String(TrickCardName.NEGATE)),
        { res: wyRes, phase: s2.generals[0].cardsUsedPhaseCount, noResp: s2.generals[0].usedCardsTurnNoResponse, names: s2.generals[0].usedCardNamesThisTurn })

    // 界面门禁：只有「轮到本方且没有无懈窗口」才画响应提示
    check('无懈窗口打开时不显示响应提示（让位给无懈面板）',
        respondPromptAllowed({ isSpectator: false, negateWindowOpen: true, pendingIsMine: true }) === false)
    check('无懈窗口关闭且轮到本方时照常显示响应提示',
        respondPromptAllowed({ isSpectator: false, negateWindowOpen: false, pendingIsMine: true }) === true)
    check('不是本方的待响应不显示响应提示（观战/对方回合同理）',
        respondPromptAllowed({ isSpectator: false, negateWindowOpen: false, pendingIsMine: false }) === false
        && respondPromptAllowed({ isSpectator: true, negateWindowOpen: false, pendingIsMine: true }) === false)

    // 防回退：GamePage 必须经这个门禁算 myPendingResponse；绕过去两套面板又会叠在一起
    // 先统一换行：文件若是 CRLF，"\n\n" 就切不到块尾，decl 会变成空串
    const page = readFileSync(join(process.cwd(), 'src/pages/GamePage.tsx'), 'utf8').replace(/\r\n/g, '\n')
    const declStart = page.indexOf('const myPendingResponse =')
    const declEnd = declStart >= 0 ? page.indexOf('\n\n', declStart) : -1
    const decl = declStart >= 0 && declEnd > declStart ? page.slice(declStart, declEnd) : ''
    check('GamePage 的 myPendingResponse 经由 respondPromptAllowed 并考虑 negateWindow',
        /respondPromptAllowed\(\{/.test(decl) && /negateWindow/.test(decl),
        decl.trim() || '没找到 const myPendingResponse 的赋值块')

    // 无懈面板：方位必须按“最后一名无懈响应者”的阵营写。旧文案一律写“对方打出”，
    // 己方黄月英抵消时会把玩家自己的操作说成对手的（用户实测）。
    const ally = { generalId: 'huangyueying', faction: Faction.WARM, name: '黄月英' }
    const foe = { generalId: 'simayi', faction: Faction.COOL, name: '司马懿' }
    check('无懈面板：己方打出的无懈写“己方”',
        negateAlertText({ isCurrentlyNegated: true, lastNegateByIdx: 0 }, [ally, foe], Faction.WARM)
        === '己方【黄月英】打出【无懈可击】！现在可以用无懈可击反制')
    check('无懈面板：对方打出的无懈写“对方”',
        negateAlertText({ isCurrentlyNegated: true, lastNegateByIdx: 1 }, [ally, foe], Faction.WARM)
        === '对方【司马懿】打出【无懈可击】！现在可以用无懈可击反制')
    // 无懈面板本身已搬到 panels/negate-panel.tsx（P2⑪），断言跟着规则走，不再盯 GamePage
    const negatePanel = readFileSync(join(process.cwd(), 'src/pages/game/panels/negate-panel.tsx'), 'utf8')
    check('无懈面板用 negateAlertText，不再写死“对方打出”',
        negatePanel.includes('negateAlertText(') && !negatePanel.includes('对方打出【无懈可击】'),
        'negate-panel.tsx 仍在写死无懈方位文案')

    // 视角卡标记：SP曹髦的“决”与袭爵的“爵”共用 jueMarks 这一个计数位，标记名必须按武将分支，
    // 否则【潜龙】的“决”会顶着【袭爵】的“爵”显示（用户实测）。
    const displayParts = readFileSync(join(process.cwd(), 'src/pages/game/display-parts.tsx'), 'utf8')
    check('SP曹髦的标记显示“决”而不是“爵”',
        displayParts.includes("general.generalId === 'caomao_sp'")
        && displayParts.includes('glyph="决" count={general.jueMarks!}')
        && displayParts.includes('glyph="爵" count={general.jueMarks!}'),
        'display-parts.tsx 里 jueMarks 仍只有袭爵那一种文案')

    // 技能询问里的「获得技能」选项要带 title：候选多是别的武将的技能，只给名字等于闭眼选
    const skillConfirm = readFileSync(
        join(process.cwd(), 'src/pages/game/dock/respond/respond-skill-activate-confirm.tsx'), 'utf8')
    check('技能询问的选项把技能原文挂到悬停上',
        skillConfirm.includes('optionSkillDescOf(') && skillConfirm.includes('tooltipEnter(e, optTip)'),
        'respond-skill-activate-confirm.tsx 的选项没有 title')

    // 条件付不出的选项只置灰、不隐藏：藏起来玩家会以为技能只有一条路（作者要求）
    check('付不出的技能选项置灰而不隐藏',
        skillConfirm.includes('opt.disabled') && skillConfirm.includes('disabled={optDisabled}'),
        'respond-skill-activate-confirm.tsx 没有按 opt.disabled 置灰')
    const fangzhuSrc = readFileSync(join(process.cwd(), 'src/engine/game-actions/fangzhu.ts'), 'utf8')
    check('放逐的「弃置」在牌不够时仍列出来，只标 disabled',
        fangzhuSrc.includes('disabled: true') && fangzhuSrc.includes('disabledReason'),
        'fangzhu.ts 又把「弃置」整项藏起来了')

    // 行动引导：一张牌都没选时不写字，只留「出牌 / 结束出牌」按钮（作者要求去掉「轮到你了：① …」那句）
    const actionGuide = readFileSync(
        join(process.cwd(), 'src/pages/game/dock/respond/action-guide.tsx'), 'utf8')
    check('没选牌时不出操作步骤文案，只留按钮',
        !actionGuide.includes('点一张手牌，或按住手牌拖向目标'),
        'action-guide.tsx 还在写「轮到你了：① …」')

    // 音频素材：单文件版是 file:// 打开的，写死 `/audio/...` 会解析到盘符根目录，
    // 也没有 HEAD 可用——音效和语音会整片静音。必须走相对目录 + 构建内嵌清单。
    const audioSource = readFileSync(join(process.cwd(), 'src/audio/audio-source.ts'), 'utf8')
    const sfx = readFileSync(join(process.cwd(), 'src/audio/sfx.ts'), 'utf8')
    const voice = readFileSync(join(process.cwd(), 'src/audio/voice.ts'), 'utf8')
    check('音频路径按页面目录拼（file:// 单文件版可用）',
        /new URL\('\.', href\)/.test(audioSource) && audioSource.includes('audio/${rel}'))
    check('音效/语音里没有写死 /audio/ 绝对路径',
        !/['"`]\/audio\//.test(sfx) && !/['"`]\/audio\//.test(voice))
    check('单文件版把素材清单内嵌并复制 audio 目录',
        (() => {
            const build = readFileSync(join(process.cwd(), 'scripts/build-standalone.mjs'), 'utf8')
            return build.includes('__SGS_AUDIO_MANIFEST__') && build.includes("join(outDir, 'audio')")
        })(),
        'build-standalone.mjs 缺少音频内嵌/复制')

}

{
    // 响应牌动效：闪 / 决斗·南蛮·借刀杀人里的杀 / 救人的桃 都要发 respond 事件。
    // 之前只发 use/skill/damage/death，出【闪】在界面上整片没有演出（闪的逐帧素材白放）。
    const s = build(['caocao', 'zhenji', 'guojia'], ['sunquan', 'huatuo', 'machao'], 601)
    const defender = s.generals[3]
    defender.hand = [card('rfx-dodge', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s.pendingResponseQueue = [{
        type: ResponseType.DODGE,
        targetGeneralIndex: 3,
        context: { attackerGeneralIndex: 0, requiredDodges: 1, dodgesReceived: 0 },
    }]
    handleRespond(s, defender.playerId, { cardId: 'rfx-dodge' } as any)
    const dodgeList = s.fx ?? []
    const dodgeFx = dodgeList[dodgeList.length - 1]
    check('出【闪】发 respond 事件（在响应者面板播闪的帧）',
        dodgeFx?.kind === 'respond' && dodgeFx?.cardName === 'dodge' && dodgeFx?.actor === 3,
        JSON.stringify(dodgeFx))

    // 手里没有闪被拒：不能留下一条 respond 事件（否则会播到下一张牌上）
    const miss = build(['caocao', 'zhenji', 'guojia'], ['sunquan', 'huatuo', 'machao'], 602)
    miss.pendingResponseQueue = [{
        type: ResponseType.DODGE,
        targetGeneralIndex: 3,
        context: { attackerGeneralIndex: 0, requiredDodges: 1, dodgesReceived: 0 },
    }]
    const before = (miss.fx ?? []).length
    const rejected = handleRespond(miss, miss.generals[3].playerId, { cardId: 'not-in-hand' } as any)
    check('闪不成立（手里没有）时不发 respond 事件',
        !!rejected || (miss.fx ?? []).length === before, JSON.stringify(rejected))

    // 求桃：事件落在被救者身上，当【酒】自救时播酒而不是桃
    const p = build(['caocao', 'zhenji', 'guojia'], ['sunquan', 'huatuo', 'machao'], 603)
    const dying = p.generals[3]
    dying.hp = 0
    const saver = p.generals[0]
    saver.hand = [card('rfx-peach', BasicCardName.PEACH, CardSuit.HEART, 3)]
    p.pendingResponseQueue = [{
        type: ResponseType.PEACH_SAVE_ASK,
        targetGeneralIndex: 0,
        context: { dyingGeneralIndex: 3, attackerGeneralIndex: 0, remainingAskers: [], neededHp: 1, dyingFromDamage: true },
    }]
    handleRespond(p, saver.playerId, { action: 'peach', cardId: 'rfx-peach' } as any)
    const peachList = p.fx ?? []
    const peachFx = peachList[peachList.length - 1]
    check('求桃发 respond 事件并落在被救者身上',
        peachFx?.kind === 'respond' && peachFx?.cardName === 'peach'
        && peachFx?.actor === 0 && peachFx?.targets?.[0] === 3,
        JSON.stringify(peachFx))

    const w = build(['caocao', 'zhenji', 'guojia'], ['sunquan', 'huatuo', 'machao'], 604)
    const wineSafer = w.generals[3]
    wineSafer.hp = 0
    wineSafer.hand = [card('rfx-wine', BasicCardName.WINE, CardSuit.SPADE, 9)]
    w.pendingResponseQueue = [{
        type: ResponseType.PEACH_SAVE_ASK,
        targetGeneralIndex: 3,
        context: { dyingGeneralIndex: 3, attackerGeneralIndex: 0, remainingAskers: [], neededHp: 1, dyingFromDamage: true },
    }]
    handleRespond(w, wineSafer.playerId, { action: 'peach', cardId: 'rfx-wine' } as any)
    const wineList = w.fx ?? []
    const wineFx = wineList[wineList.length - 1]
    check('自救喝的【酒】当桃用，播的是酒不是桃',
        wineFx?.kind === 'respond' && wineFx?.cardName === 'wine', JSON.stringify(wineFx))
}

{
    // ── 火攻可以对自己使用（作者口径）──
    // 以前 resolveTrickFireAttack 直接拒绝「对自己使用」，而拒绝发生在手牌已经移除、
    // 牌已经进弃牌堆之后：界面上就是「提示不能使用，牌却从手里消失了」。
    const s = build(['sunquan', 'caocao', 'zhenji'], ['guojia', 'huatuo', 'diaochan'])
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    const me = s.generals[3]
    const fa = card('fa-self', TrickCardName.FIRE_ATTACK, CardSuit.HEART, 2, CardCategory.TRICK,
        { trickType: TrickType.INSTANT })
    const keep = card('fa-keep', BasicCardName.DODGE, CardSuit.HEART, 5)
    me.hand = [fa, keep]
    const selfInfo = cardUseInfo(s, HUMAN_PLAYER_ID, 'fa-self')
    check('火攻的目标候选里包含自己', selfInfo.targets.includes(3), selfInfo.targets)
    const selfUse = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'fa-self', targetIndices: [3] } as any)
    check('火攻可以对自己使用（不再报「不能对自己使用【火攻】」）',
        !selfUse || !('error' in selfUse), selfUse)
    if (s.negateWindow) negateWindowTimeout(s)
    const selfShow = s.pendingResponseQueue[0]
    check('打自己的火攻先问自己展示一张手牌',
        selfShow?.type === ResponseType.FIRE_ATTACK_SHOW && selfShow.targetGeneralIndex === 3
        && pendingCtx(selfShow).stage === 'show', queue(s))
    const selfHpBefore = me.hp
    handleRespond(s, me.playerId, { cardId: 'fa-keep' } as any)
    const selfDiscard = s.pendingResponseQueue[0]
    check('展示后由使用者（也是自己）选择是否弃同花色牌',
        selfDiscard?.type === ResponseType.FIRE_ATTACK_SHOW && selfDiscard.targetGeneralIndex === 3
        && pendingCtx(selfDiscard).stage === 'discard', queue(s))
    handleRespond(s, me.playerId, { cardId: 'fa-keep' } as any)
    check('打自己的火攻照常造成 1 点火焰伤害', me.hp === selfHpBefore - 1, `${me.hp}/${selfHpBefore}`)
}

{
    // 火攻展示后，使用者没有同花色手牌时也必须询问是否放弃，不能由引擎自动取消（同三国杀 OL）
    const s = build(['sunquan', 'caocao', 'zhenji'], ['guojia', 'huatuo', 'diaochan'])
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    const me = s.generals[3]
    const fa = card('fa-none', TrickCardName.FIRE_ATTACK, CardSuit.HEART, 4, CardCategory.TRICK,
        { trickType: TrickType.INSTANT })
    const shown = card('fa-heart', BasicCardName.DODGE, CardSuit.HEART, 5)
    const other = card('fa-spade', BasicCardName.DODGE, CardSuit.SPADE, 6)
    me.hand = [fa, shown, other]
    const useRes = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'fa-none', targetIndices: [3] } as any)
    check('火攻（无同花色测试）：使用成功', !useRes || !('error' in useRes), useRes)
    if (s.negateWindow) negateWindowTimeout(s)
    const showAsk = s.pendingResponseQueue[0]
    check('火攻（无同花色测试）：先询问展示',
        showAsk?.type === ResponseType.FIRE_ATTACK_SHOW && pendingCtx(showAsk).stage === 'show', queue(s))
    const hpBefore = me.hp
    handleRespond(s, me.playerId, { cardId: 'fa-heart' } as any)
    const discardAsk = s.pendingResponseQueue[0]
    check('火攻：没有同花色手牌时仍询问是否放弃，不自动取消',
        discardAsk?.type === ResponseType.FIRE_ATTACK_SHOW && pendingCtx(discardAsk).stage === 'discard'
            && discardAsk.targetGeneralIndex === 3,
        { q: queue(s), pending: discardAsk })
    handleRespond(s, me.playerId, {} as any)
    check('火攻：没有同花色时点击放弃 → 不造成伤害并结束结算',
        me.hp === hpBefore && s.pendingResponseQueue.length === 0,
        { hp: me.hp, q: queue(s) })
}

{
    // 只剩这一张【火攻】时不能打自己（付完牌之后自己没有手牌可展示）；
    // 关键是拒绝时牌不能丢。
    const s = build(['sunquan', 'caocao', 'zhenji'], ['guojia', 'huatuo', 'diaochan'])
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    const me = s.generals[3]
    me.hand = [card('fa-lone', TrickCardName.FIRE_ATTACK, CardSuit.HEART, 3, CardCategory.TRICK,
        { trickType: TrickType.INSTANT })]
    const loneInfo = cardUseInfo(s, HUMAN_PLAYER_ID, 'fa-lone')
    check('只剩一张火攻时自己不在目标候选里', !loneInfo.targets.includes(3), loneInfo.targets)
    const discardBefore = s.discard.length
    const loneUse = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'fa-lone', targetIndices: [3] } as any)
    check('只剩一张火攻时打自己会被拒绝', !!loneUse && 'error' in loneUse, loneUse)
    check('被拒的【火攻】仍在手里', me.hand.some((c) => c.id === 'fa-lone'),
        me.hand.map((c) => c.id))
    check('被拒的【火攻】没有进弃牌堆', s.discard.length === discardBefore,
        `${s.discard.length}/${discardBefore}`)
}

{
    // 防具「无效」：仁王盾挡黑【杀】、藤甲挡普通【杀】——这两条路都不结算、没有伤害事件，
    // 之前界面上整张牌「没有发生」。引擎要在被打的目标身上发一条 nullify，界面才知道放「无效」。
    const armorCard = (id: string, name: EquipmentCardName) =>
        card(id, name, CardSuit.CLUB, 2, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
    // build 把 aiIds 坐 0..2（冷方），当前行动武将是暖方第一个（3），这里把行动权交给 0 号去打 1 号
    const asAttacker = (s: any, idx = 0) => {
        s.activeGeneralIndex = idx
        s.activePlayerFaction = Faction.COOL
    }

    // 仁王盾：黑色【杀】
    const s = build(['caocao', 'zhenji', 'guojia'], ['sunquan', 'huatuo', 'machao'], 605)
    asAttacker(s)
    s.generals[0].hand = [card('nv-black', BasicCardName.ATTACK, CardSuit.CLUB, 7)]
    s.generals[1].equip.armor = armorCard('nv-nioh', EquipmentCardName.NIOH_SHIELD)
    const hpBefore = s.generals[1].hp
    const used = handleUseCard(s, AI_PLAYER_ID, { cardId: 'nv-black', targetIndices: [1] } as any)
    const nvFx = (s.fx ?? []).find((e) => e.kind === 'nullify')
    check('仁王盾挡黑【杀】时发 nullify 事件（目标身上播「无效」）',
        !!nvFx && nvFx.cardName === 'nioh_shield' && nvFx.targets?.[0] === 1,
        `${JSON.stringify(used)} ${JSON.stringify(nvFx)}`)
    check('仁王盾挡掉的【杀】不结算：目标没掉血、也没进响应询问',
        s.generals[1].hp === hpBefore
        && !s.pendingResponseQueue.some((p: any) => p.type === ResponseType.DODGE),
        `hp=${s.generals[1].hp}/${hpBefore} ${queue(s)}`)

    // 藤甲：普通【杀】
    const v = build(['caocao', 'zhenji', 'guojia'], ['sunquan', 'huatuo', 'machao'], 606)
    asAttacker(v)
    v.generals[0].hand = [card('nv-plain', BasicCardName.ATTACK, CardSuit.HEART, 7)]
    v.generals[1].equip.armor = armorCard('nv-vine', EquipmentCardName.VINE)
    handleUseCard(v, AI_PLAYER_ID, { cardId: 'nv-plain', targetIndices: [1] } as any)
    const vineFx = (v.fx ?? []).find((e) => e.kind === 'nullify')
    check('藤甲挡普通【杀】时发 nullify 事件',
        !!vineFx && vineFx.cardName === 'vine' && vineFx.targets?.[0] === 1,
        JSON.stringify(vineFx))

    // 对照：火【杀】穿藤甲照常结算，不能误发「无效」
    const f = build(['caocao', 'zhenji', 'guojia'], ['sunquan', 'huatuo', 'machao'], 607)
    asAttacker(f)
    f.generals[0].hand = [card('nv-fire', BasicCardName.FIRE_SLASH, CardSuit.HEART, 7)]
    f.generals[1].equip.armor = armorCard('nv-vine2', EquipmentCardName.VINE)
    handleUseCard(f, AI_PLAYER_ID, { cardId: 'nv-fire', targetIndices: [1] } as any)
    check('对照：火【杀】不穿「无效」，照常进【闪】的响应询问',
        !(f.fx ?? []).some((e) => e.kind === 'nullify')
        && f.pendingResponseQueue.some((p: any) => p.type === ResponseType.DODGE),
        `${JSON.stringify((f.fx ?? []).filter((e) => e.kind === 'nullify'))} ${queue(f)}`)
}

// ─── 竞技场结论口径 ───
{
    // 只带 experiments 的开关补丁、整批零命中：属于「没测到」，不能被当成基线零点写进 Elo 阶梯
    const noHits = arenaVerdict({
        decided: 60, failures: 0, hasPatchContent: true, candidateHits: 0, winRate: 0.5, pValue: 1,
    })
    check('开关补丁零命中时判为「无测量面」而不是基线', noHits.kind === 'no-hits',
        `kind=${noHits.kind} text=${noHits.text}`)
    // 完全没有补丁内容才是基线校验
    const baseline = arenaVerdict({
        decided: 60, failures: 0, hasPatchContent: false, candidateHits: 0, winRate: 0.5, pValue: 1,
    })
    check('空补丁才走基线对称性校验', baseline.kind === 'baseline', `kind=${baseline.kind}`)
    // 命中了、样本也显著，才谈强弱
    const stronger = arenaVerdict({
        decided: 200, failures: 0, hasPatchContent: true, candidateHits: 6133, winRate: 0.6, pValue: 0.004,
    })
    check('命中且显著时判为更强', stronger.kind === 'candidate' && stronger.text.includes('更强'),
        `kind=${stronger.kind} text=${stronger.text}`)
    const weak = arenaVerdict({
        decided: 200, failures: 0, hasPatchContent: true, candidateHits: 10, winRate: 0.55, pValue: 0.2,
    })
    check('命中但样本不足时不下结论', weak.text.includes('样本不足'), weak.text)
}

console.log('[阵容唯一性：同一武将不得同时出现在双方]')
{
    // 场上出现同一个武将会引出镜像死循环：双 SP鲁肃【盟谟】互顶（F-314 的现场）、
    // 双刘禅互放权。真实对局由 localPickGeneral 的「武将已被选走」拦住，
    // 出问题的是探针与点将审计的强制阵容——它们以前把同一套三名武将塞进双方。
    const warmSeat = forcedLineup('lusu_sp', 'commander')
    check('点将夹具：目标武将坐暖方主将位', warmSeat.warm[0] === 'lusu_sp', `warm=${warmSeat.warm.join(',')}`)
    const flankSeat = forcedLineup('lusu_sp', 'flank')
    check('点将夹具：flank 座位把目标武将放中间', flankSeat.warm[1] === 'lusu_sp', `warm=${flankSeat.warm.join(',')}`)
    for (const lineup of [warmSeat, flankSeat, forcedLineup('liubei', 'commander')]) {
        const all = [...lineup.warm, ...lineup.cool]
        check(`点将夹具：双方 6 名武将互不重复（${lineup.warm.join('/')} vs ${lineup.cool.join('/')}）`,
            all.length === 6 && new Set(all).size === 6)
    }

    // 引擎侧：跨阵营重复选将必须被拒（夹具绕过它，规则本身不能松）
    const pick = createLocalMatch(Faction.WARM, 11)
    pick.phase = GamePhase.GENERAL_PICK
    pick.pickState!.waitingForPickYield = false
    pick.pickState!.pickStep = 0
    const poolId = pick.pickState!.pool[0].id
    const first = localPickGeneral(pick, Faction.WARM, poolId)
    check('选将：暖方首位选将成功', 'done' in first, JSON.stringify(first))
    const dup = localPickGeneral(pick, Faction.COOL, poolId)
    check('选将：同一武将不能被另一方再选走', 'error' in dup && dup.error.includes('已被选走'), JSON.stringify(dup))
}

console.log('[神吕布·狂暴]')
{
    // 狂暴② 是「造成或受到 1 点伤害后」——每一处非致命伤害都要加标记。
    // 修复前这段记在 triggerDamagePassiveSkills 里（只在伤害致濒死时被调用），
    // 非致命伤害一条都不加，标记上限就卡在开局的 2 枚，【神愤】的 6 枚门槛不可达。
    const s = build(['caocao', 'zhenji', 'guojia'], ['lvbu_shen', 'huatuo', 'sunquan'])
    const lvbu = s.generals[0]
    lvbu.fanxinBaoNu = 0
    const victim = s.generals[3]
    victim.hp = victim.maxHp
    dealDamage(s, lvbu, victim, 1)
    check('狂暴：造成 1 点非致命伤害后获得 1 枚“暴怒”', lvbu.fanxinBaoNu === 1, `marks=${lvbu.fanxinBaoNu}`)

    const s2 = build(['caocao', 'zhenji', 'guojia'], ['lvbu_shen', 'huatuo', 'sunquan'])
    const lvbu2 = s2.generals[0]
    lvbu2.fanxinBaoNu = 0
    dealDamage(s2, s2.generals[3], lvbu2, 2)
    check('狂暴：受到 2 点伤害后获得 2 枚“暴怒”', lvbu2.fanxinBaoNu === 2, `marks=${lvbu2.fanxinBaoNu}`)
}




console.log('[离间：帷幕/空城/智迟]')
{
    const freshActive = (s: any, idx: number, faction: Faction) => {
        s.phase = GamePhase.PLAYING
        s.turnPhase = TurnPhase.ACTION
        s.activeGeneralIndex = idx
        s.activePlayerFaction = faction
        s.attackUsedThisTurn = 0
        s.log = []
        s.pendingResponseQueue = []
        s.deck = []
        for (const g of s.generals) {
            g.hand = []
            g.hp = g.maxHp
            g.alive = true
        }
    }
    // 帷幕：离间是无色【决斗】，可以指定贾诩为目标
    {
        const s = build(['diaochan', 'sunquan', 'machao'], ['jiaxu', 'caocao', 'guojia'], 401)
        freshActive(s, 3, Faction.WARM)
        s.generals[3].hand = [card('lj-cost', BasicCardName.DODGE, CardSuit.HEART, 2)]
        s.generals[0].hand = [card('lj-jx', BasicCardName.DODGE, CardSuit.HEART, 3)]
        s.generals[4].hand = [card('lj-sq', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
        const res = handleUseSkill(s, HUMAN_PLAYER_ID, {
            skillId: 'diaochan_lijian', cardIds: ['lj-cost'], targetIndices: [0, 4],
        } as any) as any
        const log = s.log.map((l: any) => l.text).join(' | ')
        check('离间：无色决斗可以指定帷幕贾诩为目标',
            !res?.error && log.includes('【孙权】【离间】视为对【贾诩】使用一张【决斗】'), log)
    }
    // 空城：诸葛亮可以作决斗发起者（t2），带杀队友作目标（t1）令诸葛亮掉血
    {
        const s = build(['diaochan', 'sunquan', 'machao'], ['zhugeliang', 'caocao', 'guojia'], 402)
        freshActive(s, 3, Faction.WARM)
        s.generals[3].hand = [card('lj2-cost', BasicCardName.DODGE, CardSuit.HEART, 2)]
        s.generals[4].hand = [card('lj2-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
        s.generals[0].hand = []
        const res = handleUseSkill(s, HUMAN_PLAYER_ID, {
            skillId: 'diaochan_lijian', cardIds: ['lj2-cost'], targetIndices: [4, 0],
        } as any) as any
        if (s.negateWindow) negateWindowTimeout(s)
        let guard = 0
        while (s.pendingResponseQueue.length > 0 && guard++ < 5) {
            const p = s.pendingResponseQueue[0]
            if (p.type === ResponseType.ATTACK_DUEL && p.targetGeneralIndex === 4) {
                handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'lj2-slash' } as any)
            } else if (p.type === ResponseType.ATTACK_DUEL && p.targetGeneralIndex === 0) {
                handleRespond(s, AI_PLAYER_ID, { action: 'decline' } as any)
            } else break
        }
        check('离间：空城诸葛亮作发起者时，有杀队友可令其掉血',
            !res?.error && s.generals[0].hp === s.generals[0].maxHp - 1,
            `hp=${s.generals[0].hp}/${s.generals[0].maxHp} ${s.log.map((l: any) => l.text).join(' | ')}`)
    }
    // 智迟：陈宫不能成为决斗目标；被驳回时不能先弃掉离间代价
    {
        const s = build(['diaochan', 'sunquan', 'machao'], ['chengong', 'caocao', 'guojia'], 403)
        freshActive(s, 3, Faction.WARM)
        s.generals[3].hand = [card('lj3-cost', BasicCardName.DODGE, CardSuit.HEART, 2)]
        s.generals[4].hand = [card('lj3-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
        s.generals[0].hand = [card('lj3-junk', BasicCardName.DODGE, CardSuit.HEART, 3)]
        s.generals[0].zhichiImmuneTurn = s.activeGeneralIndex
        const beforeHand = s.generals[3].hand.length
        const res = handleUseSkill(s, HUMAN_PLAYER_ID, {
            skillId: 'diaochan_lijian', cardIds: ['lj3-cost'], targetIndices: [0, 4],
        } as any) as any
        check('离间：智迟陈宫不能成为决斗目标，且不弃代价',
            !!res?.error?.includes('智迟') && s.generals[3].hand.length === beforeHand,
            `res=${JSON.stringify(res)} hand=${s.generals[3].hand.length}`)
    }
}

console.log('[奇袭：不能拆自己判定区]')
{
    const fresh = (s: any, idx: number, faction: Faction) => {
        s.phase = GamePhase.PLAYING
        s.turnPhase = TurnPhase.ACTION
        s.activeGeneralIndex = idx
        s.activePlayerFaction = faction
        s.attackUsedThisTurn = 0
        s.log = []
        s.pendingResponseQueue = []
        s.deck = []
        for (const g of s.generals) {
            g.hand = []
            g.hp = g.maxHp
            g.alive = true
            g.judgeZone = []
            g.equip = {}
        }
    }
    {
        const s = build(['ganning', 'caocao', 'guojia'], ['diaochan', 'sunquan', 'machao'], 404)
        fresh(s, 3, Faction.WARM)
        const me = s.generals[3]
        me.hand = [card('qx-self-cost', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
        me.judgeZone = [card('qx-self-le', TrickCardName.OVERINDULGENCE, CardSuit.SPADE, 6, CardCategory.TRICK, { trickType: 'delayed' })]
        const res = handleUseSkill(s, HUMAN_PLAYER_ID, {
            skillId: 'ganning_qixi', cardIds: ['qx-self-cost'], targetIndices: [3],
        } as any) as any
        const log = s.log.map((l: any) => l.text).join(' | ')
        check('奇袭：过河拆桥不能拆自己判定区的延时锦囊',
            !!res?.error?.includes('不能对自己使用') && me.hand.length === 1 && me.judgeZone.length === 1
            && s.pendingResponseQueue.length === 0 && !log.includes('奇袭'),
            `res=${JSON.stringify(res)} hand=${me.hand.length} judge=${me.judgeZone.length} log=${log}`)
    }
    {
        const s = build(['ganning_jie', 'caocao', 'guojia'], ['diaochan', 'sunquan', 'machao'], 405)
        fresh(s, 3, Faction.WARM)
        const me = s.generals[3]
        me.hand = [card('qxj-self-black', BasicCardName.DODGE, CardSuit.SPADE, 7)]
        me.judgeZone = [card('qxj-self-le', TrickCardName.OVERINDULGENCE, CardSuit.SPADE, 6, CardCategory.TRICK, { trickType: 'delayed' })]
        const res = handleUseSkill(s, HUMAN_PLAYER_ID, {
            skillId: 'ganning_jie_qixi', targetIndices: [3],
        } as any) as any
        const log = s.log.map((l: any) => l.text).join(' | ')
        check('界甘宁奇袭：不能拆自己区域内的牌',
            !!res?.error?.includes('不能拆自己') && me.hand.length === 1 && me.judgeZone.length === 1
            && s.pendingResponseQueue.length === 0 && !me.ganningJieQixiPhase && !log.includes('奇袭'),
            `res=${JSON.stringify(res)} hand=${me.hand.length} pending=${s.pendingResponseQueue.length} log=${log}`)
    }
    {
        const s = build(['ganning_sp', 'caocao', 'guojia'], ['diaochan', 'sunquan', 'machao'], 406)
        fresh(s, 3, Faction.WARM)
        const me = s.generals[3]
        me.hand = [card('qxs-self-black', BasicCardName.DODGE, CardSuit.SPADE, 7)]
        me.judgeZone = [card('qxs-self-le', TrickCardName.OVERINDULGENCE, CardSuit.SPADE, 6, CardCategory.TRICK, { trickType: 'delayed' })]
        const res = handleUseSkill(s, HUMAN_PLAYER_ID, {
            skillId: 'ganning_sp_qixi', cardIds: ['qxs-self-black'], targetIndices: [3],
        } as any) as any
        const log = s.log.map((l: any) => l.text).join(' | ')
        check('SP甘宁奇袭：不能拆自己区域内的牌',
            !!res?.error?.includes('不能拆自己') && me.hand.length === 1 && me.judgeZone.length === 1
            && s.pendingResponseQueue.length === 0 && me.qixiUsedThisTurn === undefined && !log.includes('奇袭'),
            `res=${JSON.stringify(res)} hand=${me.hand.length} pending=${s.pendingResponseQueue.length} log=${log}`)
    }
}

console.log('[中央区与弃牌堆]')
{
    // 规则集 3.0：本回合因使用/打出/弃置/判定离场的牌先进入中央区，回合完全结束后才归入弃牌堆
    const s = build(['sunquan', 'caocao', 'zhenji'], ['guojia', 'machao', 'huatuo'], 409)
    const me = s.generals[3]
    s.turnSerial = 12
    const old = card('cz-old', BasicCardName.DODGE, CardSuit.HEART, 2)
    const used = card('cz-used', TrickCardName.DRAW_TWO, CardSuit.DIAMOND, 3, CardCategory.TRICK)
    const judged = card('cz-judge', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    old.centralTurn = 11
    s.discard = [old]
    me.hand = [used]
    discardCardsOf(s, me, [used])
    markCentralCard(s, judged)
    s.discard.push(judged)
    const centralIds = getCentralCards(s).map((c: any) => c.id)
    const pileIds = getDiscardPileCards(s).map((c: any) => c.id)
    check('本回合弃置/判定的牌进入中央区', centralIds.includes('cz-used') && centralIds.includes('cz-judge'), centralIds)
    check('中央区不包含往回合已归入弃牌堆的牌', !centralIds.includes('cz-old'), centralIds)
    check('弃牌堆排除本回合中央区牌、保留往回合牌',
        pileIds.includes('cz-old') && !pileIds.includes('cz-used') && !pileIds.includes('cz-judge'), pileIds)
    flushCentralZone(s)
    const afterCentral = getCentralCards(s).map((c: any) => c.id)
    const afterPile = getDiscardPileCards(s).map((c: any) => c.id)
    check('回合完全结束后中央区牌归入弃牌堆',
        afterCentral.length === 0 && afterPile.includes('cz-used') && afterPile.includes('cz-judge'), `central=${afterCentral} pile=${afterPile}`)

    // 旧技能内部直接 state.discard.push 的牌：由笔记基线兜底标成中央区
    const raw = card('cz-raw', BasicCardName.DODGE, CardSuit.CLUB, 8)
    me.hand = [raw]
    const s2 = build(['sunquan', 'caocao', 'zhenji'], ['guojia', 'machao', 'huatuo'], 410)
    s2.turnSerial = 20
    s2.generals[3].hand = [raw]
    syncCardState(s2, 3)
    s2.generals[3].hand = []
    s2.discard.push(raw)
    syncCardState(s2, 3)
    check('直接 push 进弃牌堆的离场牌由同步基线标为中央区',
        getCentralCards(s2).some((c: any) => c.id === 'cz-raw'), getCentralCards(s2).map((c: any) => c.id))
}

console.log('[体能上限可降到0 / 回合内阵亡立即结束 / 主公阵亡终局 / 多目标顺序 / 焚心过滤]')
{
    const s = build(['guojia', 'zhenji', 'luxun_jie'], ['sunquan', 'machao', 'huatuo'], 8801)
    s.pendingResponseQueue = []
    s.turnSerial = 8801
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0

    // 体力上限 1 → 0 合法，体力随之压到 0
    const u = s.generals[0]
    u.maxHp = 1
    u.hp = 1
    changeMaxHp(s, u, -1)
    check('体力上限可以被降到 0', u.maxHp === 0 && u.hp === 0, `hp=${u.hp} maxHp=${u.maxHp}`)
    check('体力上限归零压得体力为 0 时进入濒死',
        s.pendingResponseQueue[0]?.type === ResponseType.PEACH_SAVE_ASK, queue(s))
    u.maxHp = 4
    u.hp = 4
    s.pendingResponseQueue = []

    // 伤害与濒死插入顺序：先求桃，濒死结算前不触发受伤后技能；救活后继续伤害尾段
    const gj = s.generals[3]
    gj.hp = 1
    gj.hand = []
    s.deck = Array.from({ length: 6 }, (_, i) => card('dy-d' + i, BasicCardName.DODGE, CardSuit.CLUB, i + 1))
    const peach = card('dy-order-peach', BasicCardName.PEACH, CardSuit.HEART, 9)
    u.hand = [peach]
    dealDamage(s, u, gj, 1, undefined, { nature: 'normal' })
    check('致命伤害先进入濒死求桃', s.pendingResponseQueue[0]?.type === ResponseType.PEACH_SAVE_ASK && gj.hp === 0,
        `hp=${gj.hp} queue=${queue(s)}`)
    check('濒死结算前不触发遗计', !findPending(s, 'guojia_yiji'), queue(s))
    const saveAsker = s.generals[s.pendingResponseQueue[0].targetGeneralIndex]
    handleRespond(s, saveAsker.playerId, { action: 'peach', cardId: 'dy-order-peach' } as any)
    check('救活后继续结算伤害后时点（遗计）', gj.alive && gj.hp === 1 && !!findPending(s, 'guojia_yiji'),
        `hp=${gj.hp} alive=${gj.alive} queue=${queue(s)}`)

    // 己方回合内阵亡：resumeStalledTurn 直接结束其回合
    const beforeActive = s.activeGeneralIndex
    const beforeSerial = s.turnSerial
    s.pendingResponseQueue = []
    s.negateWindow = undefined
    s.pendingDamageTails = []
    const active = s.generals[s.activeGeneralIndex]
    active.alive = false
    active.hp = 0
    const moved = resumeStalledTurn(s)
    check('当前回合角色阵亡后其回合立即结束',
        moved && s.activeGeneralIndex !== beforeActive && s.turnSerial > beforeSerial,
        `moved=${moved} active=${s.activeGeneralIndex} serial=${s.turnSerial}/${beforeSerial}`)
}
{
    const s = createLandlordMatch('landlord', 903, false, false, undefined, undefined, true)
    for (const seat of [0, 1, 2]) {
        landlordPickGeneral(s, seat, s.landlordPick!.pools[seat][0].id)
    }
    s.pendingResponseQueue.push({ type: ResponseType.PEACH_SAVE_ASK } as any)
    handleDeath(s, null, s.generals[0])
    check('地主阵亡立刻终局并清空后续询问',
        s.phase === GamePhase.GAME_OVER && s.winnerFaction === Faction.COOL && s.pendingResponseQueue.length === 0,
        `phase=${s.phase} winner=${s.winnerFaction} queue=${queue(s)}`)
}
{
    const s = build(['sunquan', 'zhenji', 'luxun_jie'], ['guojia', 'machao', 'huatuo'], 8802)
    s.activeGeneralIndex = 0
    const caster = s.generals[3]
    const ccw = getTurnOrderedTargets(s, caster, 'counterclockwise', false).map(g => s.generals.indexOf(g)).join(',')
    const all = getTurnOrderedTargets(s, caster, 'counterclockwise', true).map(g => s.generals.indexOf(g)).join(',')
    check('非当前回合角色使用多目标牌：从当前回合角色开始按逆时针', ccw === '0,1,2,4,5', ccw)
    check('包含使用者的多目标牌同样以当前回合角色为起点', all === '0,1,2,3,4,5', all)
}
{
    const s = build(['lingju', 'liubei', 'liru'], [], 8803)
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    const lj = s.generals[0]
    const dead = s.generals[1]
    dead.seatRole = 'flank_b' as any
    dead.alive = false
    // 死者身上额外获得的技能也应随武将牌一起被焚心获得
    dead.acquiredSkills = [...(dead.acquiredSkills ?? []), 'liru_juece']
    handleDeath(s, lj, dead)
    const ask = findPending(s, 'lingju_fenxin')
    check('焚心：阵亡角色已获得的技能也在可获得范围内', !!ask, queue(s))
    if (ask) handleRespond(s, s.generals[0].playerId, { action: 'confirm' } as any)
    check('焚心：获得死者普通技能与已获技能', (lj.acquiredSkills ?? []).includes('liubei_rende')
        && (lj.acquiredSkills ?? []).includes('liru_juece'), lj.acquiredSkills)
    const liubeiDef = getGeneralById('liubei')!
    const commanderSkills = liubeiDef.skills.filter(sk => sk.commanderOnly).map(sk => sk.id)
    check('焚心：不获得主公技', commanderSkills.every(id => !(lj.acquiredSkills ?? []).includes(id)),
        `${commanderSkills} acquired=${lj.acquiredSkills}`)
}
{
    console.log('[最近行动补全]')
    // 乐不思蜀生效：判定翻牌 + 生效结果合并写入动作流（此前只有文字日志）
    {
        const s = build(['sunquan', 'zhenji', 'luxun_jie'], ['guojia', 'machao', 'huatuo'], 8810)
        s.activeGeneralIndex = 0
        s.turnPhase = TurnPhase.JUDGE
        const g = s.generals[0]
        const le = card('le-fx', TrickCardName.OVERINDULGENCE, CardSuit.SPADE, 6, CardCategory.TRICK)
        g.judgeZone = [le]
        for (const x of s.generals) x.hand = []
        resolveJudge(s, g, le, card('le-judge', BasicCardName.ATTACK, CardSuit.SPADE, 7, CardCategory.BASIC), false, false)
        const fx = s.fx?.at(-1)
        check('最近行动：乐不思蜀生效写入判定事件（含判定牌与生效结果）',
            fx?.kind === 'judge' && fx.actor === 0 && fx.judgeName === 'overindulgence'
            && fx.judgeOutcome === 'effect' && fx.judgeCardName === '♠7【杀】',
            JSON.stringify(fx))
    }
    // 技能判定翻牌日志（非延时锦囊）也会进入动作流
    {
        const s = build(['sunquan', 'zhenji', 'luxun_jie'], ['guojia', 'machao', 'huatuo'], 8811)
        addLog(s, `【${getGeneralName(s.generals[0])}】的【铁骑】判定：♠7【杀】`)
        const fx = s.fx?.at(-1)
        check('最近行动：技能判定翻牌写入动作流',
            fx?.kind === 'judge' && fx.actor === 0 && fx.judgeName === '铁骑'
            && fx.judgeCardName === '♠7【杀】',
            JSON.stringify(fx))
    }
    // 阶段跳过：实际生效写入；询问文案不写入
    {
        const s = build(['sunquan', 'zhenji', 'luxun_jie'], ['guojia', 'machao', 'huatuo'], 8812)
        const name = getGeneralName(s.generals[0])
        addLog(s, `【${name}】【神速】跳过出牌阶段`)
        const fx = s.fx?.at(-1)
        const before = s.fx?.length ?? 0
        addLog(s, `【${name}】可发动【神速】跳过出牌阶段？`)
        check('最近行动：阶段跳过写入动作流，询问文案被忽略',
            fx?.kind === 'phase_skip' && fx.actor === 0 && fx.phases?.join(',') === 'action'
            && fx.reason === '神速' && (s.fx?.length ?? 0) === before,
            `${JSON.stringify(fx)} len=${before}->${s.fx?.length ?? 0}`)
        addLog(s, `【${name}】发动【神速一】，跳过判定和摸牌阶段`)
        const multi = s.fx?.at(-1)
        check('最近行动：一次跳过多个阶段全部记录',
            multi?.kind === 'phase_skip' && multi.phases?.join(',') === 'judge,draw' && multi.reason === '神速一',
            JSON.stringify(multi))
    }
    // 回复体力 / 失去体力 / 触发濒死 / 翻面
    {
        const s = build(['sunquan', 'zhenji', 'luxun_jie'], ['guojia', 'machao', 'huatuo'], 8813)
        const target = s.generals[1]
        target.hp = target.maxHp - 1
        recoverHp(s, target, 1)
        const heal = s.fx?.at(-1)
        check('最近行动：回复体力写入动作流', heal?.kind === 'heal' && heal.actor === 1 && heal.amount === 1, JSON.stringify(heal))
        loseHp(s, target, 1)
        const lost = s.fx?.at(-1)
        check('最近行动：失去体力写入动作流', lost?.kind === 'lose_hp' && lost.actor === 1 && lost.amount === 1, JSON.stringify(lost))
        flipGeneral(s, target, '测试')
        const flip = s.fx?.at(-1)
        check('最近行动：翻面写入状态事件', flip?.kind === 'status' && flip.actor === 1 && flip.statusChange === 'flip', JSON.stringify(flip))
    }
    // 翻面跳过本回合：日志解析为整回合跳过，且同时写入翻回正面状态
    {
        const s = build(['sunquan', 'zhenji', 'luxun_jie'], ['guojia', 'machao', 'huatuo'], 8815)
        const g = s.generals[0]
        g.flipped = true
        s.activeGeneralIndex = 0
        s.activePlayerFaction = g.faction
        s.turnPhase = TurnPhase.TURN_START
        s.pendingResponseQueue = []
        runTurnStart(s)
        const fxList = s.fx ?? []
        check('最近行动：翻面跳过本回合写入状态与跳过事件',
            fxList.some(e => e.kind === 'status' && e.actor === 0 && e.statusChange === 'unflip')
            && fxList.some(e => e.kind === 'phase_skip' && e.actor === 0 && e.phases?.includes('turn')),
            JSON.stringify(fxList.slice(-3)))
    }
    // 觉醒：此前只有 awaken 标记、从未真正产出动作流事件
    {
        const s = build(['sunquan', 'zhenji', 'luxun_jie'], ['guojia', 'machao', 'huatuo'], 8814)
        addLog(s, `【${getGeneralName(s.generals[0])}】发动【魂姿】觉醒！`)
        const fx = s.fx?.at(-1)
        check('最近行动：觉醒写入动作流', fx?.kind === 'awaken' && fx.actor === 0 && fx.skillName === '魂姿', JSON.stringify(fx))
    }
// 受伤后技能询问的入队位置：群伤结算到一半时（队列里已有下一个目标的 AOE_ATTACK），
    // 受伤触发的技能询问必须插到队首，先于下一个目标响应结算。
    // 以【愍善】（徐馨）为代表：原先用 push 会被群伤余下目标压后（同管辂【稽疑】F-1057）。
    {
        const s = build(['xuxin', 'liubei', 'zhangfei'], ['caocao', 'machao', 'huatuo'], 8819)
        const target = s.generals[3]
        s.deck.push(
            card('ur-d1', BasicCardName.PEACH, CardSuit.HEART, 3),
            card('ur-d2', BasicCardName.DODGE, CardSuit.DIAMOND, 4),
        )
        s.pendingResponseQueue.push({
            type: ResponseType.AOE_ATTACK,
            targetGeneralIndex: 0,
            context: {
                sourceGeneralIndex: 3, sourceCardId: 'ur-aoe', needsNegate: true,
                trickCardName: TrickCardName.BARBARIANS, trickTargetName: '曹操',
            },
        } as any)
        const sentinel = s.pendingResponseQueue[0]
        dealDamage(s, s.generals[0], target, 1)
        check('受伤后技能询问插队首：不被群伤余下目标压后（愍善）',
            pendingCtx(s.pendingResponseQueue[0]).skillId === 'xuxin_minshan'
                && s.pendingResponseQueue[s.pendingResponseQueue.length - 1] === sentinel,
            queue(s))
    }
}

// 闪电：默认对自己使用，不需要选择目标；空 targets 出牌成功，并在判定区已有闪电 / 判定区废除时禁用
    {
        const s = build(['liubei', 'sunquan', 'zhangfei'], ['caocao', 'machao', 'huatuo'], 8831)
        const me = s.generals[3]
        s.activeGeneralIndex = 3
        s.turnPhase = TurnPhase.ACTION
        s.turnSerial = 91
        const lightning = card('lt-self', TrickCardName.LIGHTNING, CardSuit.SPADE, 1,
            CardCategory.TRICK, { trickType: TrickType.DELAYED })
        const le = card('lt-le', TrickCardName.OVERINDULGENCE, CardSuit.SPADE, 6,
            CardCategory.TRICK, { trickType: TrickType.DELAYED })
        me.hand = [lightning, le]
        const ltInfo = cardUseInfo(s, HUMAN_PLAYER_ID, lightning.id)
        check('闪电：合法目标查询为可用且不需要点选目标',
            ltInfo.usable && ltInfo.targets.length === 0, JSON.stringify(ltInfo))
        const leInfo = cardUseInfo(s, HUMAN_PLAYER_ID, le.id)
        check('乐不思蜀：仍需选择其他角色目标（不被闪电兜底影响）',
            leInfo.usable && leInfo.targets.length > 0 && leInfo.targets.every(i => i !== 3),
            JSON.stringify(leInfo))
        const ltOutcome = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: lightning.id, targetIndices: [] } as any)
        check('闪电：空目标直接对自己使用并进入判定区',
            !(ltOutcome && 'error' in ltOutcome)
            && me.judgeZone.some(c => c.id === lightning.id)
            && !me.hand.some(c => c.id === lightning.id),
            ltOutcome ?? `judge=${me.judgeZone.map(c => c.name)}`)
        const lightning2 = card('lt-self2', TrickCardName.LIGHTNING, CardSuit.HEART, 12,
            CardCategory.TRICK, { trickType: TrickType.DELAYED })
        me.hand = [lightning2]
        const dupInfo = cardUseInfo(s, HUMAN_PLAYER_ID, lightning2.id)
        check('闪电：自己判定区已有闪电时查询为不可用并给出原因',
            !dupInfo.usable && (dupInfo.reason ?? '').includes('判定区已有【闪电】'),
            JSON.stringify(dupInfo))
        me.abolishedJudgeZone = true
        const abolishedInfo = cardUseInfo(s, HUMAN_PLAYER_ID, le.id)
        check('雄乱：判定区废除后延时锦囊查询不可用',
            !abolishedInfo.usable, JSON.stringify(abolishedInfo))
    }

finishChecks('检查')
