/**
 * 界丁奉（短兵 / 奋迅）检查，附本次关联改动：界高顺【陷阵】、界孙乾【说盟】。
 *
 * 短兵：使用【杀】可额外指定一名距离1的目标；距离1的目标需两张【闪】；
 *       使用牌结算后，若目标与本回合上一张牌不完全相同，可对重合目标各造成1点伤害。
 * 奋迅：出牌阶段限一次，本回合与一名其他角色距离视为1；界版没有「未造成伤害则弃牌」的代价。
 * 陷阵（界高顺）：拼点没赢 → 不能对其用【杀】、【杀】不计入手牌上限、本回合下一张牌被取消（唯一目标摸两张）；
 *                   拼点赢 → 无视其防具、对其使用牌无距离与次数限制、使用【杀】或普通锦囊可额外指定其为目标。
 * 说盟（界孙乾）：与本体一致——每个阶段结束时，本阶段失去至少两张牌才可发动。
 */
import {
    BasicCardName, CardCategory, CardSuit, EquipmentCardName, Faction, ResponseType, TrickCardName, TurnPhase,
} from 'sgsoffline-shared'
import { handleRespond, handleUseCard, handleUseSkill } from '../../src/engine/game-actions'
import { finishTurn } from '../../src/engine/turn-manager'
import { maybeDuanbingSplash } from '../../src/engine/game-actions'
import { dealDamage } from '../../src/engine/game-actions/damage'
import { resolvePindian } from '../../src/engine/game-actions/pindian'
import { getAttackRange, getHandLimit } from '../../src/engine/game-state'
import { maybeShuomengPhaseEnd } from '../../src/engine/shuomeng'
import {
    BALANCE_EXT_POOL_IDS, BALANCE_POOL_IDS, BRAWL_POOL_IDS, CLASSIC_POOL_IDS, getGeneralById,
} from '../../src/engine/generals'
import { pendingCtx } from '../../src/engine/pending-context'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'

console.log('[界丁奉：短兵 / 奋迅]')

const slash = (id: string, value = 9) => card(id, BasicCardName.ATTACK, CardSuit.SPADE, value)
const dodge = (id: string, value = 5) => card(id, BasicCardName.DODGE, CardSuit.HEART, value)
const deck = (n = 24) => Array.from({ length: n }, (_, i) => dodge(`dk${i}`, (i % 9) + 1))

/** 界丁奉坐 generals[3]（暖方第一个）；曹操[0] 距离 3、甄姬[2] 距离 1 */
function setup() {
    const s: any = build(['dingfeng_jie', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 601)
    const df = s.generals[3]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 11
    s.pendingResponseQueue = []
    s.attackUsedThisTurn = 0
    s.deck = deck()
    df.equip.weapon = {
        ...card('df-bow', EquipmentCardName.KYLIN_BOW, CardSuit.SPADE, 5),
        category: CardCategory.EQUIPMENT, equipSlot: 'weapon', attackRange: 5,
    }
    return { s, df }
}

// ── ① 定义与池归属 ──────────────────────────────────────────
{
    const def = getGeneralById('dingfeng_jie')!
    const sb = def.skills.find(k => k.name === '短兵')!
    const fx = def.skills.find(k => k.name === '奋迅')!
    check('界丁奉：4 体力·吴·男', def.maxHp === 4 && def.kingdom === 'wu' && def.gender === 'male')
    check('界丁奉技能 id 用界版前缀',
        sb.id === 'dingfeng_jie_duanbing' && fx.id === 'dingfeng_jie_fenxun', `${sb.id}/${fx.id}`)
    check('界丁奉只在乱斗池',
        BRAWL_POOL_IDS.includes('dingfeng_jie')
        && ![CLASSIC_POOL_IDS, BALANCE_POOL_IDS, BALANCE_EXT_POOL_IDS]
            .some(pool => pool.includes('dingfeng_jie')))
    check('短兵文本：额外目标 / 两张【闪】 / 重合目标伤害',
        sb.description.includes('额外选择一名距离为1的角色')
        && sb.description.includes('两张【闪】') && sb.description.includes('重合目标各造成1点伤害'),
        sb.description)
    check('奋迅文本：界版没有弃牌代价',
        fx.description.includes('距离视为1') && !fx.description.includes('弃置一张牌'), fx.description)
}

// ── ② 短兵：两个目标（额外目标距离1）合法，第三个目标被拒 ────────
{
    const { s, df } = setup()
    df.hand = [slash('df-s1')]
    const err3 = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'df-s1', targetIndices: [0, 1, 2] } as any)
    check('短兵：最多两个目标', !!err3 && String((err3 as any).error).includes('最多指定2个目标'), err3)
}
{
    const { s, df } = setup()
    df.hand = [slash('df-s2')]
    // 最后一个目标（甄姬[1]）距离 2，不满足「额外目标须在距离1以内」
    const errFar = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'df-s2', targetIndices: [0, 1] } as any)
    check('短兵：额外目标须在距离1以内',
        !!errFar && String((errFar as any).error).includes('额外目标须在距离1以内'), errFar)
}
{
    const { s, df } = setup()
    df.hand = [slash('df-s3')]
    const ok = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'df-s3', targetIndices: [0, 2] } as any)
    check('短兵：曹操[0] + 甄姬[2]（距离1）可以一起指定', !ok || !(ok as any).error, ok)
}

// ── ③ 短兵：结算后对与上一张牌的重合目标各 1 点伤害 ────────────
{
    const { s, df } = setup()
    // 上一张牌目标为曹操[0]；本张牌目标变成曹操[0] + 甄姬[2]
    df.duanbingPrevTargets = [0]
    df.duanbingPrevTurn = s.turnSerial
    const hpBefore = s.generals[0].hp
    maybeDuanbingSplash(s, df, slash('df-x'), [0, 2])
    const ask = findPending(s, 'dingfeng_jie_duanbing')
    check('短兵：目标不完全相同 → 询问重合目标',
        !!ask && ((pendingCtx(ask)?.dingfeng_duanbing_overlapIndices as number[]) ?? []).join() === '0', queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('短兵：重合目标受到 1 点伤害', s.generals[0].hp === hpBefore - 1,
        `${hpBefore}→${s.generals[0].hp}`)
}
{
    const { s, df } = setup()
    // 目标集合相同（顺序不同）→ 不触发
    df.duanbingPrevTargets = [0, 2]
    df.duanbingPrevTurn = s.turnSerial
    maybeDuanbingSplash(s, df, slash('df-y'), [2, 0])
    check('短兵：目标完全相同 → 不询问', !findPending(s, 'dingfeng_jie_duanbing'), queue(s))
}
{
    const { s, df } = setup()
    // 本回合上一张牌之前（不同回合）→ 不触发
    df.duanbingPrevTargets = [0]
    df.duanbingPrevTurn = s.turnSerial - 1
    maybeDuanbingSplash(s, df, slash('df-z'), [0, 2])
    check('短兵：跨回合的上一张牌不算', !findPending(s, 'dingfeng_jie_duanbing'), queue(s))
}

// ── ④ 奋迅（界）：距离视为1，且没有弃牌代价 ─────────────────
{
    const { s, df } = setup()
    s.turnSerial = 12
    const err = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'dingfeng_jie_fenxun', targetIndices: [0] } as any)
    check('奋迅（界）：可以发动', !err, err)
    check('奋迅（界）：与曹操距离视为1',
        getAttackRange(df, s.generals[0], s.generals).distance === 1,
        getAttackRange(df, s.generals[0], s.generals))
    check('奋迅（界）：不设置弃牌代价标记', df.fenxunNoPenalty === true)
    const errAgain = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'dingfeng_jie_fenxun', targetIndices: [0] } as any)
    check('奋迅（界）：出牌阶段限一次',
        !!errAgain && String((errAgain as any).error).includes('已使用过此技能'), errAgain)
}

// ── ⑤ 陷阵（界高顺）：拼点没赢的三个标记 ────────────────────
{
    const s: any = build(['gaoshun_jie', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 602)
    const gs = s.generals[3]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 21
    s.pendingResponseQueue = []
    s.pindian = {
        initiatorIndex: 3, opponentIndex: 0,
        skillId: 'gaoshun_xianzhen', skillName: '陷阵', stage: 'initiator', extra: {},
    }
    resolvePindian(s, dodge('gs-low', 3), dodge('op-high', 13))
    check('陷阵没赢：不能对其使用【杀】', gs.xianzhenLoseIndex === 0, gs.xianzhenLoseIndex)
    check('陷阵没赢：【杀】不计入手牌上限', gs.slashNotInHandLimit === true)
    check('陷阵没赢：下一张牌取消标记指向本回合', gs.xianzhenCancelTurn === 21, gs.xianzhenCancelTurn)
    check('陷阵没赢：标记带回合序号', gs.xianzhenTurn === 21, gs.xianzhenTurn)
}

// ── ⑤b 陷阵（界高顺）：没赢后不能对其用【杀】，且只在本回合生效 ──
{
    const s: any = build(['gaoshun_jie', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 620)
    const gs = s.generals[3]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 21
    s.pendingResponseQueue = []
    s.attackUsedThisTurn = 0
    s.deck = deck()
    s.pindian = {
        initiatorIndex: 3, opponentIndex: 2,
        skillId: 'gaoshun_xianzhen', skillName: '陷阵', stage: 'initiator', extra: {},
    }
    resolvePindian(s, dodge('gs-low2', 3), dodge('op-high2', 13))
    // 「下一张牌被取消」先消费掉，单独测「不能对其使用【杀】」这一条
    gs.xianzhenCancelTurn = undefined
    gs.hand = [slash('gs-ns1')]
    // 甄姬[2] 距离 1：本身可以出杀，但陷阵没赢后不能对她出
    const err = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'gs-ns1', targetIndices: [2] } as any)
    check('陷阵没赢：引擎拒绝对该角色使用【杀】',
        !!err && String((err as any).error).includes('陷阵'), err)
    // 换一个回合：标记不再生效
    gs.hand = [slash('gs-ns2')]
    s.turnSerial = 22
    const okNext = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'gs-ns2', targetIndices: [2] } as any)
    check('陷阵没赢：跨回合后不再限制对该角色使用【杀】', !okNext, okNext)
}

// ── ⑤c 陷阵（界高顺）：没赢的「杀不计入手牌上限」随回合结束失效 ──
{
    const s: any = build(['gaoshun_jie', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 621)
    const gs = s.generals[3]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.DISCARD
    s.turnSerial = 31
    s.pendingResponseQueue = []
    s.deck = deck()
    s.discard = []
    gs.hp = 2
    gs.hand = [slash('gs-hl1'), dodge('gs-hl2')]
    gs.slashNotInHandLimit = true
    check('陷阵没赢：手牌上限把【杀】排除在外（2 体力 + 1 张【杀】）',
        getHandLimit(gs) === 3, getHandLimit(gs))
    finishTurn(s)
    check('陷阵没赢：回合结束后「杀不计入手牌上限」失效', gs.slashNotInHandLimit !== true)
}

// ── ⑥ 陷阵（界高顺）：下一张牌被取消，唯一目标摸两张 ──────────
{
    const s: any = build(['gaoshun_jie', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 603)
    const gs = s.generals[3]
    const target = s.generals[0]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 22
    s.pendingResponseQueue = []
    s.deck = deck(20)
    gs.hand = [card('gs-dz', TrickCardName.DISMANTLE, CardSuit.SPADE, 7, CardCategory.TRICK, { trickType: 'instant' })]
    gs.xianzhenCancelTurn = 22
    target.hand = []
    const hpBefore = target.hp
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'gs-dz', targetIndices: [0] } as any)
    check('陷阵：下一张牌被取消并进入弃牌堆',
        !gs.hand.some((c: any) => c.id === 'gs-dz') && s.discard.some((c: any) => c.id === 'gs-dz'),
        `${gs.hand.map((c: any) => c.id)} / ${s.discard.length}`)
    check('陷阵：唯一目标摸两张牌', target.hand.length === 2, target.hand.map((c: any) => c.id))
    check('陷阵：牌被取消后不再结算（目标未受伤、无拆牌询问）',
        target.hp === hpBefore && !s.pendingResponseQueue.some((p: any) => p.type === 'trick_target_card_pick'))
    check('陷阵：取消标记已消费', gs.xianzhenCancelTurn === undefined, gs.xianzhenCancelTurn)
}

// ── ⑦ 说盟（界孙乾）：与本体一致，阶段结束 + 失去至少两张 ──────
{
    const def = getGeneralById('sunqian_jie')!
    const sm = def.skills.find(k => k.name === '说盟')!
    check('界孙乾说盟文本：每个阶段结束时 + 失去至少2张牌',
        sm.description.includes('每个阶段结束时') && sm.description.includes('至少2张牌'), sm.description)

    const s: any = build(['sunqian_jie', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 604)
    const sq = s.generals[3]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    sq.hand = [dodge('sq-keep', 4)]
    s.generals[0].hand = [dodge('op-hand', 6)]
    sq.shuomengPhaseIds = ['gone1', 'gone2', 'sq-keep']
    sq.shuomengSnapshotPhase = 'prev'
    const asked = maybeShuomengPhaseEnd(s, 'action')
    check('界孙乾：本阶段失去两张 → 询问说盟',
        asked && !!findPending(s, 'sunqian_shuomeng'), queue(s))

    const s2: any = build(['sunqian_jie', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 605)
    const sq2 = s2.generals[3]
    s2.activeGeneralIndex = 3
    s2.turnPhase = TurnPhase.ACTION
    s2.pendingResponseQueue = []
    sq2.hand = [dodge('sq-keep2', 4)]
    sq2.shuomengPhaseIds = ['gone1', 'sq-keep2']
    sq2.shuomengSnapshotPhase = 'prev'
    const asked2 = maybeShuomengPhaseEnd(s2, 'action')
    check('界孙乾：只失去一张 → 不询问说盟', !asked2 && !findPending(s2, 'sunqian_shuomeng'), queue(s2))
}

// ── ⑧ 陷阵（界高顺）：拼点赢 → 无视防具 / 无距离与次数限制 / 额外目标 ──
/** 界高顺坐 generals[3]（暖方第一个）；曹操[0] 距离 3、甄姬[2] 距离 1 */
function xianzhenWin(seed: number, turnSerial = 21) {
    const s: any = build(['gaoshun_jie', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], seed)
    const gs = s.generals[3]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = turnSerial
    s.pendingResponseQueue = []
    s.attackUsedThisTurn = 0
    s.deck = deck()
    s.pindian = {
        initiatorIndex: 3, opponentIndex: 0,
        skillId: 'gaoshun_xianzhen', skillName: '陷阵', stage: 'initiator', extra: {},
    }
    resolvePindian(s, dodge('xz-win', 13), dodge('xz-low', 4))
    return { s, gs, victim: s.generals[0] }
}

{
    const { gs } = xianzhenWin(606)
    check('陷阵赢：三个标记都指向拼点对手',
        gs.ignoreArmorTargetIndex === 0 && gs.unlimitedTargetIndex === 0 && gs.extraTargetIndex === 0,
        `${gs.ignoreArmorTargetIndex}/${gs.unlimitedTargetIndex}/${gs.extraTargetIndex}`)
    check('陷阵赢：标记带回合序号', gs.xianzhenTurn === 21, gs.xianzhenTurn)
}

{
    // 曹操距离 3：正常【杀】打不到，陷阵赢后可以
    const { s, gs } = xianzhenWin(607)
    gs.hand = [slash('xz-s1')]
    const ok = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'xz-s1', targetIndices: [0] } as any)
    check('陷阵赢：对其使用【杀】无距离限制', !ok, ok)
}

{
    // 次数已用完：对其仍可出【杀】
    const { s, gs } = xianzhenWin(608)
    gs.hand = [slash('xz-s2')]
    s.attackUsedThisTurn = 9
    const ok = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'xz-s2', targetIndices: [0] } as any)
    check('陷阵赢：对其使用【杀】不受次数上限约束', !ok, ok)
}

{
    // 对照：其他角色仍受次数上限约束
    const { s, gs } = xianzhenWin(609)
    gs.hand = [slash('xz-s3')]
    s.attackUsedThisTurn = 9
    const err = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'xz-s3', targetIndices: [2] } as any)
    check('陷阵赢：对其他角色仍受次数上限约束',
        !!err && String((err as any).error).includes('每回合最多使用'), err)
}

{
    // 额外目标：甄姬[2] + 拼点对手曹操[0] 两个目标
    const { s, gs } = xianzhenWin(610)
    gs.hand = [slash('xz-s4')]
    const ok = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'xz-s4', targetIndices: [2, 0] } as any)
    check('陷阵赢：【杀】可额外指定拼点对手为目标', !ok, ok)
}

{
    // 对照：多出来的目标不是拼点对手时被拒
    const { s, gs } = xianzhenWin(611)
    gs.hand = [slash('xz-s5')]
    const err = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'xz-s5', targetIndices: [1, 2] } as any)
    check('陷阵赢：多出的目标只能是拼点对手',
        !!err && String((err as any).error).includes('额外目标只能是'), err)
}

{
    // 无视防具：曹操装八卦阵，响应时不能发动八卦阵
    const { s, gs, victim } = xianzhenWin(612)
    victim.equip.armor = {
        ...card('xz-bagua', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2),
        category: CardCategory.EQUIPMENT, equipSlot: 'armor',
    }
    gs.hand = [slash('xz-s6')]
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'xz-s6', targetIndices: [0] } as any)
    const dodgeAsk = s.pendingResponseQueue.find((p: any) => p.type === ResponseType.DODGE)
    const res = dodgeAsk ? handleRespond(s, AI_PLAYER_ID, { action: 'eight_trigrams' } as any) : undefined
    check('陷阵赢：无视其防具，八卦阵不能用',
        !!res && String((res as any).error).includes('陷阵'), res ?? dodgeAsk)
}

{
    // 无视防具：藤甲被火焰【杀】不再 +1
    const { s, gs, victim } = xianzhenWin(613)
    victim.equip.armor = {
        ...card('xz-vine', EquipmentCardName.VINE, CardSuit.CLUB, 2),
        category: CardCategory.EQUIPMENT, equipSlot: 'armor',
    }
    const hpBefore = victim.hp
    dealDamage(s, gs, victim, 1, undefined, { nature: 'fire', fromSlash: true })
    check('陷阵赢：藤甲的火焰伤害+1 被无视', victim.hp === hpBefore - 1, victim.hp)
}

{
    // 对照：没发动陷阵时藤甲仍 +1
    const s: any = build(['gaoshun_jie', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 614)
    const gs = s.generals[3]
    const victim = s.generals[0]
    s.turnSerial = 99
    victim.equip.armor = {
        ...card('xz-vine2', EquipmentCardName.VINE, CardSuit.CLUB, 2),
        category: CardCategory.EQUIPMENT, equipSlot: 'armor',
    }
    const hpBefore = victim.hp
    dealDamage(s, gs, victim, 1, undefined, { nature: 'fire', fromSlash: true })
    check('对照：没发动陷阵时藤甲仍使火焰伤害+1', victim.hp === hpBefore - 2, victim.hp)
}

{
    // 额外目标（普通锦囊）：过河拆桥可以额外指定拼点对手，结算后单独再结算一次
    const { s, gs, victim } = xianzhenWin(615)
    victim.hand = [dodge('xz-op-hand', 6)]
    gs.hand = [card('xz-gz', TrickCardName.DISMANTLE, CardSuit.SPADE, 7, CardCategory.TRICK, { trickType: 'instant' })]
    const ok = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'xz-gz', targetIndices: [2, 0] } as any)
    check('陷阵赢：普通锦囊可额外指定拼点对手为目标', !ok, ok)
    check('陷阵赢：额外目标在本牌结算后单独结算',
        s.pendingResponseQueue.some((p: any) => pendingCtx(p).skillId === 'extra_target_use'), queue(s))
}

{
    // 无距离（普通锦囊）：顺手牵羊对距离 3 的拼点对手也能用
    const { s, gs, victim } = xianzhenWin(616)
    victim.hand = [dodge('xz-op-hand2', 6)]
    gs.hand = [card('xz-ss', TrickCardName.STEAL, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: 'instant' })]
    const ok = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'xz-ss', targetIndices: [0] } as any)
    check('陷阵赢：对其使用【顺手牵羊】无距离限制', !ok, ok)
}

finishChecks('界丁奉 / 陷阵 / 说盟检查')