/**
 * 乱斗池：界孙鲁班（谮毁 / 骄矜）。
 * 覆盖：定义与池成员、谮毁选择另一名角色（交牌代替使用者 / 也成为目标且本回合失效）、
 * 骄矜弃装备令牌无效并获得此牌、拒绝时正常结算。
 */
import {
    BasicCardName, CardCategory, CardSuit, EquipmentCardName, Faction, ResponseType, TrickCardName, TurnPhase,
} from 'sgsoffline-shared'
import { BRAWL_POOL_IDS, getGeneralById } from '../../src/engine/generals'
import { handleRespond, handleUseCard } from '../../src/engine/game-actions'
import { hasSkill } from '../../src/engine/game-actions/base'
import { buildMatch as build, card, check, findPending, finishChecks } from '../harness'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'

function declineResponses(state: any): void {
    for (let guard = 0; guard < 10 && state.negateWindow; guard++) {
        state.negateWindow = undefined
    }
    for (let guard = 0; guard < 50 && state.pendingResponseQueue.length > 0; guard++) {
        const p = state.pendingResponseQueue[0]
        if (p.type === ResponseType.DODGE || p.type === ResponseType.NEGATE) {
            const g = state.generals[p.targetGeneralIndex ?? 0]
            handleRespond(state, g?.playerId ?? HUMAN_PLAYER_ID, { action: 'decline' } as any)
            continue
        }
        break
    }
}

function setup(seed: number) {
    const s = build(['sunluban_jie', 'liubei', 'sunquan'], ['caocao', 'zhenji', 'guojia'], seed)
    const sl = s.generals[3]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 11
    s.actionPhaseSerial = 1
    s.attackUsedThisTurn = 0
    s.slashUsedThisTurn = 0
    return { s, sl }
}

// ── 定义与将池 ───────────────────────────────────────────────
{
    const def = getGeneralById('sunluban_jie')!
    check('界孙鲁班：3体力吴女，拥有谮毁与骄矜',
        def?.name === '界孙鲁班' && def?.maxHp === 3 && def?.gender === 'female' && def?.kingdom === 'wu'
        && def.skills.map(s => s.name).join(',') === '谮毁,骄矜',
        `${def?.name}/${def?.maxHp}/${def?.gender}/${def?.kingdom}/${def?.skills.map(s => s.name)}`)
    check('界孙鲁班在乱斗池', BRAWL_POOL_IDS.includes('sunluban_jie'))
}

// ── 谮毁：选项1，对方交一张牌后代替成为此牌的使用者 ──────────
{
    const { s, sl } = setup(9201)
    const chooser = s.generals[0]
    const victim = s.generals[4]
    sl.hand = [card('zl-duel', TrickCardName.DUEL, CardSuit.SPADE, 1, CardCategory.TRICK, { trickType: 'instant' })] as any
    chooser.hand = [card('zl-give', BasicCardName.PEACH, CardSuit.HEART, 5)] as any
    victim.hand = [] as any
    chooser.cardsUsedThisTurn = 0
    sl.cardsUsedThisTurn = 0
    handleUseCard(s, sl.playerId, { cardId: 'zl-duel', targetIndices: [4] } as any)
    const targetAsk = findPending(s, 'sunluban_jie_zengling_target')
    check('谮毁：使用黑色普通锦囊指定唯一目标后询问另一名角色', !!targetAsk, s.pendingResponseQueue.map((p: any) => p.type))
    handleRespond(s, sl.playerId, { targetIndex: 0 } as any)
    const choiceAsk = findPending(s, 'sunluban_jie_zengling_choice')
    check('谮毁：被选角色选择交牌或也成为目标', !!choiceAsk && choiceAsk.targetGeneralIndex === 0,
        s.pendingResponseQueue.map((p: any) => `${p.type}:${p.targetGeneralIndex}`))
    handleRespond(s, chooser.playerId, { action: 'give' } as any)
    const pickAsk = findPending(s, 'sunluban_jie_zengling_give')
    check('谮毁：选项1请对方自选一张牌交出', !!pickAsk, s.pendingResponseQueue.map((p: any) => p.type))
    handleRespond(s, chooser.playerId, { cardIds: ['zl-give'] } as any)
    check('谮毁：对方交牌给界孙鲁班，并由对方代替成为原牌使用者',
        sl.hand.some((c: any) => c.id === 'zl-give')
        && !sl.hand.some((c: any) => c.id === 'zl-duel')
        && chooser.cardsUsedThisTurn > 0
        && (s.log ?? []).some((l: any) => String(l?.text ?? l).includes('【谮毁】')),
        { slHand: sl.hand.map((c: any) => c.id), used: chooser.cardsUsedThisTurn })
    check('谮毁：选项1不令此技能本回合失效',
        sl.sunlubanJieZenglingInvalidTurn !== s.turnSerial, sl.sunlubanJieZenglingInvalidTurn)
}

// ── 谮毁：选项1，对方交一张牌后代替成为此牌的使用者（【杀】也不因原使用者距离限制作废） ──
{
    const { s, sl } = setup(9205)
    const chooser = s.generals[0]
    const target = s.generals[4]
    sl.hand = [card('zl-slash-give', BasicCardName.ATTACK, CardSuit.SPADE, 7)] as any
    chooser.hand = [card('zl-give2', BasicCardName.PEACH, CardSuit.HEART, 5)] as any
    target.hand = [] as any
    chooser.cardsUsedThisTurn = 0
    const hpBefore = target.hp
    handleUseCard(s, sl.playerId, { cardId: 'zl-slash-give', targetIndices: [4] } as any)
    handleRespond(s, sl.playerId, { targetIndex: 0 } as any)
    handleRespond(s, chooser.playerId, { action: 'give' } as any)
    handleRespond(s, chooser.playerId, { cardIds: ['zl-give2'] } as any)
    declineResponses(s)
    check('谮毁：选项1替代使用【杀】后正常结算（不因新使用者攻击范围不足而作废）',
        target.hp === hpBefore - 1 && chooser.cardsUsedThisTurn > 0
            && sl.hand.some((c: any) => c.id === 'zl-give2'),
        `hp ${hpBefore}->${target.hp} used=${chooser.cardsUsedThisTurn} slHand=${sl.hand.map((c: any) => c.id)} logs=${(s.log ?? []).slice(-4).map((l: any) => l?.text ?? l).join(' | ')}`)
}

// ── 谮毁：选项2，对方也成为目标且本回合此技能失效 ────────────
{
    const { s, sl } = setup(9202)
    const chooser = s.generals[0]
    const target = s.generals[4]
    sl.hand = [card('zl-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)] as any
    chooser.hand = [] as any
    target.hand = [] as any
    const chopBefore = chooser.hp
    const thpBefore = target.hp
    handleUseCard(s, sl.playerId, { cardId: 'zl-slash', targetIndices: [4] } as any)
    check('谮毁：【杀】指定唯一目标也可发动', !!findPending(s, 'sunluban_jie_zengling_target'),
        s.pendingResponseQueue.map((p: any) => p.type))
    handleRespond(s, sl.playerId, { targetIndex: 0 } as any)
    handleRespond(s, chooser.playerId, { action: 'join' } as any)
    check('谮毁：选项2记录本回合失效',
        sl.sunlubanJieZenglingInvalidTurn === s.turnSerial, sl.sunlubanJieZenglingInvalidTurn)
    declineResponses(s)
    check('谮毁：选项2被选角色也成为【杀】的目标并结算伤害',
        chooser.hp === chopBefore - 1 && target.hp === thpBefore - 1,
        `chooser ${chopBefore}->${chooser.hp}, target ${thpBefore}->${target.hp}, queue=${s.pendingResponseQueue.map((p: any) => p.type)} logs=${(s.log ?? []).slice(-6).map((l: any) => l?.text ?? l).join(' | ')}`)
    // 同回合再次使用【杀】不再询问谮毁
    s.pendingResponseQueue = []
    s.attackUsedThisTurn = 0
    sl.hand = [card('zl-slash2', BasicCardName.ATTACK, CardSuit.SPADE, 8)] as any
    target.hand = [] as any
    handleUseCard(s, sl.playerId, { cardId: 'zl-slash2', targetIndices: [4] } as any)
    check('谮毁：本回合已选择成为目标后不再触发',
        !findPending(s, 'sunluban_jie_zengling_target'), s.pendingResponseQueue.map((p: any) => p.type))
}

// ── 骄矜：弃置一张装备牌，令此牌无效并获得此牌 ───────────────
{
    const { s, sl } = setup(9203)
    const male = s.generals[4]
    s.activeGeneralIndex = 4
    male.hand = [card('jj-slash', BasicCardName.ATTACK, CardSuit.SPADE, 9)] as any
    sl.hand = [] as any
    sl.equip.weapon = card('jj-equip', EquipmentCardName.CROSSBOW, CardSuit.CLUB, 1, CardCategory.EQUIPMENT) as any
    male.cardsUsedThisTurn = 0
    const hpBefore = sl.hp
    handleUseCard(s, male.playerId, { cardId: 'jj-slash', targetIndices: [3] } as any)
    const ask = findPending(s, 'sunluban_jie_jiaojin')
    check('骄矜：成为男性角色的【杀】目标后可询问发动', !!ask && ask.targetGeneralIndex === 3,
        s.pendingResponseQueue.map((p: any) => `${p.type}:${p.targetGeneralIndex}`))
    handleRespond(s, sl.playerId, { action: 'confirm' } as any)
    check('骄矜：确认后选择弃置一张装备牌', !!findPending(s, 'sunluban_jie_jiaojin_pick'),
        s.pendingResponseQueue.map((p: any) => p.type))
    handleRespond(s, sl.playerId, { cardIds: ['jj-equip'] } as any)
    check('骄矜：弃置装备牌令此【杀】无效并获得此牌',
        sl.equip.weapon === undefined && sl.hand.some((c: any) => c.id === 'jj-slash')
        && !s.discard.some((c: any) => c.id === 'jj-slash') && sl.hp === hpBefore,
        { equip: sl.equip.weapon?.id, hand: sl.hand.map((c: any) => c.id), hp: sl.hp })
    check('骄矜：此【杀】不再向界孙鲁班询问出闪',
        !s.pendingResponseQueue.some((p: any) => p.type === ResponseType.DODGE && p.targetGeneralIndex === 3),
        s.pendingResponseQueue.map((p: any) => `${p.type}:${p.targetGeneralIndex}`))
}

// ── 骄矜：拒绝时正常进入【闪】响应 ────────────────────────────
{
    const { s, sl } = setup(9204)
    const male = s.generals[4]
    s.activeGeneralIndex = 4
    male.hand = [card('jj-slash2', BasicCardName.ATTACK, CardSuit.SPADE, 10)] as any
    sl.hand = [] as any
    sl.equip.armor = card('jj-armor', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2, CardCategory.EQUIPMENT) as any
    handleUseCard(s, male.playerId, { cardId: 'jj-slash2', targetIndices: [3] } as any)
    const ask = findPending(s, 'sunluban_jie_jiaojin')
    check('骄矜：成为男性角色普通锦囊/【杀】目标后询问', !!ask, s.pendingResponseQueue.map((p: any) => p.type))
    handleRespond(s, sl.playerId, { action: 'decline' } as any)
    check('骄矜：不发动时保留装备并照常询问出【闪】',
        sl.equip.armor?.id === 'jj-armor'
        && s.pendingResponseQueue.some((p: any) => p.type === ResponseType.DODGE && p.targetGeneralIndex === 3),
        { armor: sl.equip.armor?.id, queue: s.pendingResponseQueue.map((p: any) => `${p.type}:${p.targetGeneralIndex}`) })
    check('骄矜：技能持有者判定', hasSkill(sl, 'sunluban_jie_jiaojin') && hasSkill(sl, 'sunluban_jie_zengling'))
}

finishChecks('界孙鲁班（谮毁 / 骄矜）')