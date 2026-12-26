import {
    BasicCardName,
    Card,
    CardCategory,
    CardSuit,
    EquipSlot,
    Faction,
    GameMode,
    GamePhase,
    ResponseType,
    SeatRole,
    TrickCardName,
    TrickType,
    TurnPhase,
} from 'sgsoffline-shared'
import { checkGameOver, toClientView } from '../../../src/engine/game-state'
import { handleRespond, handleUseCard, handleUseSkill, negateWindowTimeout } from '../../../src/engine/game-actions'
import { drawTwoCount } from '../../../src/engine/game-actions/skill-core'
import { handleDeath } from '../../../src/engine/game-actions/dying'
import { killEndsGame } from '../../../src/engine/lethal'
import { maybeJinmingXianlveTurnStart } from '../../../src/engine/game-actions/laiyinger-skills'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../../src/engine/local-match'
import { aiRespond } from '../../../src/engine/local-ai'
import { resumeStalledTurn } from '../../../src/engine/turn-manager'
import { advanceFourTurn } from '../../../src/engine/turn-advance'
import { bumpFourRound, nextFourSeat } from '../../../src/modes/FourVFour/four-turn'
import { runSelfPlayLoop } from '../../../src/engine/selfplay-loop'
import { loadPatchBank } from '../../../src/engine/ai-variant'
import { BRAWL_POOL_IDS, getGeneralById } from '../../../src/engine/generals'
import {
    FOUR_BAN_SEQUENCE,
    FOUR_DEPLOY_SEQUENCE,
    FOUR_PICK_SEQUENCE,
    advanceFourAiDraft,
    createFourDraft,
    fourBanGeneral,
    fourBannedBy,
    fourCurrentSide,
    fourDeployGeneral,
    fourPickGeneral,
    fourPickedBy,
    getFourGeneralPool,
} from '../../../src/modes/FourVFour/four-draft'
import { FOUR_FORMATIONS, getFourFormation } from '../../../src/modes/FourVFour/four-formations'
import { createFourMatch, setupFourPlay } from '../../../src/modes/FourVFour/four-match'
import { assert, finishChecks } from '../../harness'

const C = Faction.COOL
const W = Faction.WARM

function probeCard(
    id: string,
    name: string = BasicCardName.DODGE,
    suit: CardSuit = CardSuit.HEART,
    value = 5,
    category: CardCategory = CardCategory.BASIC,
    extra: Record<string, unknown> = {},
): Card {
    return { id, name, suit, value, category, ...extra } as Card
}

const PROBE_IDS = ['guanyu', 'zhangfei', 'sunquan', 'huatuo', 'caocao', 'guojia', 'machao', 'xiahoudun']

/** 固定无联动阵型、固定主公座位：暖方主公 2 号位，冷方主公 1 号位 */
function makeFourState(seed = 4000, humanFaction: Faction = C, deployIds: string[] = PROBE_IDS) {
    const st = createFourMatch(humanFaction, seed, false)
    const draft = st.fourDraft!
    draft.formationId = 'none'
    draft.seatFactions = [C, W, C, W, C, W, C, W]
    draft.lordSeats = [1, 0]
    draft.phase = 'deploy'
    draft.deploy = [...deployIds]
    draft.picks = deployIds.map((id, i) => ({ faction: draft.seatFactions[i], generalId: id }))
    draft.deployLog = draft.deploy.map((id, seat) => ({
        faction: draft.seatFactions[seat],
        seat,
        generalId: id!,
    }))
    draft.candidates = [...deployIds]
    st.phase = GamePhase.DEPLOY
    setupFourPlay(st)
    return st
}

function activeFourState(seed = 4000, humanFaction: Faction = C, deployIds: string[] = PROBE_IDS) {
    const st = makeFourState(seed, humanFaction, deployIds)
    st.pendingResponseQueue = []
    st.fourSetupResume = false
    st.negateWindow = undefined
    st.phase = GamePhase.PLAYING
    st.turnPhase = TurnPhase.ACTION
    st.activeGeneralIndex = 0
    st.activePlayerFaction = st.generals[0].faction
    st.attackUsedThisTurn = 0
    return st
}

console.log('[4v4：五种阵型]')
assert(FOUR_FORMATIONS.length === 5, '共 5 种阵型')
const formationShape = (id: string) => getFourFormation(id as any).seatFactions.join(',')
assert(formationShape('warm23_cold45') === 'cool,warm,warm,cool,cool,warm,warm,cool',
    '暖23冷45联动阵型座位正确')
assert(formationShape('warm23_cold67') === 'cool,warm,warm,cool,warm,cool,cool,warm',
    '暖23冷67联动阵型座位正确')
assert(formationShape('warm23') === 'cool,warm,warm,cool,warm,cool,warm,cool',
    '暖23联动阵型座位正确')
assert(formationShape('warm45') === 'cool,warm,cool,warm,warm,cool,warm,cool',
    '暖45联动阵型座位正确')
assert(formationShape('none') === 'cool,warm,cool,warm,cool,warm,cool,warm',
    '无联动阵型座位正确')
for (const f of FOUR_FORMATIONS) {
    const warmSeats = f.seatFactions.filter((x) => x === W).length
    const coolSeats = f.seatFactions.filter((x) => x === C).length
    assert(warmSeats === 4 && coolSeats === 4, `${f.name}：双方各 4 席`)
}

console.log('[4v4：禁将顺序 1-1-1-1-1-1]')
assert(FOUR_BAN_SEQUENCE.join(',') === 'warm,cool,warm,cool,warm,cool',
    '禁将从暖方开始交替 6 步')
assert(FOUR_PICK_SEQUENCE.join(',') === 'warm,cool,cool,warm,warm,cool,cool,warm,warm,cool,cool,warm,warm,cool,cool,warm,warm,cool',
    '选将序列 1-2-2-2-2-2-2-2-2-1')
assert(FOUR_DEPLOY_SEQUENCE.join(',') === 'warm,cool,cool,warm,warm,cool,cool,warm',
    '布阵序列 1-2-2-2-1（共 8 席）')

console.log('[4v4：候选池与随机主公]')
{
    const st = createFourMatch(Faction.WARM, 4101, false)
    const d = st.fourDraft!
    assert(d.candidates.length === 24 && new Set(d.candidates).size === 24, '翻开 24 个互不重复的候选武将')
    const poolIds = new Set(getFourGeneralPool().map((g) => g.id))
    assert(d.candidates.every((id) => poolIds.has(id)), '候选武将来自 4v4 将池（乱斗池 + 专属）')
    const f = getFourFormation(d.formationId)
    assert(d.seatFactions.join(',') === f.seatFactions.join(','), '座位阵营与阵型一致')
    assert(d.lordSeats.length === 2 && d.lordSeats[0] !== d.lordSeats[1], '双方主公座位不同')
    assert(d.seatFactions[d.lordSeats[0]] === W && d.seatFactions[d.lordSeats[1]] === C,
        '暖/冷各自主公落在本方座位内')
    assert(st.log.some((l) => l.text.includes('4v4 阵型') && l.text.includes('暖方主公') && l.text.includes('冷方主公')),
        '日志公开阵型与双方主公号位')
    const draft2 = createFourDraft()
    assert(draft2.candidates.length === 24 && new Set(draft2.candidates).size === 24, '新建草稿同样翻 24 将')
}

console.log('[4v4：禁将/选将/布阵流程]')
{
    const st = createFourMatch(Faction.WARM, 4102, false)
    const d = st.fourDraft!
    d.formationId = 'none'
    d.seatFactions = [C, W, C, W, C, W, C, W]
    d.lordSeats = [1, 0]
    const cands = [...d.candidates]
    const warmBan = fourBanGeneral(st, C, cands[0])
    assert('error' in warmBan && warmBan.error.includes('还没到该阵营'), '冷方不能抢暖方的禁将')
    assert(!('error' in fourBanGeneral(st, W, cands[0])), '暖方禁将成功')
    const dupBan = fourBanGeneral(st, C, cands[0])
    assert('error' in dupBan && dupBan.error.includes('已被禁用'), '不能重复禁用同一武将')
    const invalidBan = fourBanGeneral(st, C, 'not_a_candidate')
    assert('error' in invalidBan && invalidBan.error.includes('不在候选池'), '不能禁非候选武将')
    assert(!('error' in fourBanGeneral(st, C, cands[1])), '冷方禁将成功')
    assert(!('error' in fourBanGeneral(st, W, cands[2])), '暖方第 2 禁成功')
    assert(!('error' in fourBanGeneral(st, C, cands[3])), '冷方第 2 禁成功')
    assert(!('error' in fourBanGeneral(st, W, cands[4])), '暖方第 3 禁成功')
    assert(!('error' in fourBanGeneral(st, C, cands[5])), '冷方第 3 禁成功')
    assert(d.phase === 'pick' && d.banned.length === 6, '6 禁后进入选将')
    assert(fourBannedBy(d, W).length === 3 && fourBannedBy(d, C).length === 3, '双方各禁 3 个')
    assert(fourBannedBy(d, W).join(',') === [cands[0], cands[2], cands[4]].join(','),
        '暖方按禁将位次拥有自己的 3 个禁用')

    const remaining = cands.slice(6)
    assert(remaining.length === 18, '24 候选扣 6 禁后剩 18 个')

    const coolSneak = fourPickGeneral(st, C, remaining[0])
    assert('error' in coolSneak && coolSneak.error.includes('还没到该阵营'), '冷方不能抢暖方的首选')
    assert(!('error' in fourPickGeneral(st, W, remaining[0])), '暖方首选成功')
    const coolDup = fourPickGeneral(st, C, remaining[0])
    assert('error' in coolDup && coolDup.error.includes('已被选走'), '不能重复选择已被选走的武将')
    const pickBanned = fourPickGeneral(st, C, cands[0])
    assert('error' in pickBanned && pickBanned.error.includes('已被禁用'), '不能选择已被禁用的武将')

    const used = new Set([remaining[0]])
    let cursor = 1
    for (let i = 1; i < FOUR_PICK_SEQUENCE.length; i++) {
        const side = FOUR_PICK_SEQUENCE[i]
        const id = remaining.find((x) => !used.has(x))!
        const res = fourPickGeneral(st, side, id)
        assert(!('error' in res), `选将第 ${i + 1} 步（${side}）成功`)
        used.add(id)
        cursor++
    }
    assert(cursor === 18 && used.size === 18, '18 次选将全部完成且不重复')
    assert(d.phase === 'deploy' && st.phase === GamePhase.DEPLOY, '选将完成进入布阵')
    assert(fourPickedBy(d, W).length === 9 && fourPickedBy(d, C).length === 9, '双方各选到 9 将')
    assert(d.picks.every((p, i) => p.faction === FOUR_PICK_SEQUENCE[i]), '选将记录阵营与顺序一致')
    assert(d.banned.every((id) => !used.has(id)), '被禁武将不会进入选将结果')

    const warmPicks = fourPickedBy(d, W)
    const coolPicks = fourPickedBy(d, C)
    const expectedSeats = [1, 0, 2, 3, 5, 4, 6, 7]
    let wi = 0
    let ci = 0
    for (let step = 0; step < FOUR_DEPLOY_SEQUENCE.length; step++) {
        const side = FOUR_DEPLOY_SEQUENCE[step]
        if (step === 0) {
            const sneak = fourDeployGeneral(st, C, coolPicks[0])
            assert('error' in sneak && sneak.error.includes('还没到该阵营'), '冷方不能抢暖方的首布')
        }
        if (step === 0) {
            const wrongPool = fourDeployGeneral(st, W, coolPicks[0])
            assert('error' in wrongPool && wrongPool.error.includes('只能选择本方已选武将'),
                '布阵只能使用本方已选武将')
        }
        if (step === 3) {
            const repeat = fourDeployGeneral(st, W, warmPicks[0])
            assert('error' in repeat && repeat.error.includes('已经上阵'), '同一武将不能重复上阵')
        }
        const id = side === W ? warmPicks[wi++] : coolPicks[ci++]
        const res = fourDeployGeneral(st, side, id)
        assert(!('error' in res), `布阵第 ${step + 1} 步（${side}）成功`)
        if (!('error' in res)) {
            assert(res.seat === expectedSeats[step],
                `布阵第 ${step + 1} 步落在 ${expectedSeats[step] + 1} 号位（实际 ${res.seat + 1}）`)
            assert(d.deploy[res.seat] === id, 'deploy 槽位记录对应武将')
        }
    }
    assert(d.deployLog.map((r) => r.seat).join(',') === expectedSeats.join(','),
        '无联动布阵座位顺序为 2→1→3→4→6→5→7→8')
    assert(d.deploy.every((id) => !!id), '8 席全部布满')
    assert(d.deploy.every((id, seat) => fourPickedBy(d, d.seatFactions[seat]).includes(id!)),
        '上阵武将均来自本方选将')
}

console.log('[4v4：落座、初始手牌、主公加体力、置换询问]')
{
    const st = createFourMatch(Faction.COOL, 4201, false)
    const d = st.fourDraft!
    d.formationId = 'none'
    d.seatFactions = [C, W, C, W, C, W, C, W]
    d.lordSeats = [1, 0]
    d.phase = 'deploy'
    d.deploy = [...PROBE_IDS]
    d.picks = PROBE_IDS.map((id, i) => ({ faction: d.seatFactions[i], generalId: id }))
    d.deployLog = d.deploy.map((id, seat) => ({ faction: d.seatFactions[seat], seat, generalId: id! }))
    d.candidates = [...PROBE_IDS]
    st.phase = GamePhase.DEPLOY
    setupFourPlay(st)

    const phaseAfter = st.phase as GamePhase
    assert(phaseAfter === GamePhase.PLAYING && st.mode === GameMode.FOUR_VS_FOUR, '落座后进入 4v4 对局')
    assert(st.generals.length === 8, '8 名武将落座')
    assert(st.generals.map((g) => g.faction).join(',') === 'cool,warm,cool,warm,cool,warm,cool,warm',
        '座位阵营与阵型一致')
    assert(st.generals[0].seatRole === SeatRole.FOUR_LORD && st.generals[1].seatRole === SeatRole.FOUR_LORD,
        '双方各 1 名主公（1、2 号位）')
    assert(st.generals.slice(2).every((g) => g.seatRole === SeatRole.FLANK_A), '其余 6 名均为忠臣')
    for (let seat = 0; seat < 8; seat++) {
        const g = st.generals[seat]
        const def = getGeneralById(PROBE_IDS[seat])!
        if (g.seatRole === SeatRole.FOUR_LORD) {
            assert(g.maxHp === def.maxHp + 1 && g.hp === (def.startingHp ?? def.maxHp) + 1,
                `${seat + 1} 号位主公体力上限与体力 +1`)
        } else {
            assert(g.maxHp === def.maxHp && g.hp === (def.startingHp ?? def.maxHp), `${seat + 1} 号位忠臣体力正常`)
        }
        const expectedHand = seat === 7 ? 5 : 4
        assert(g.hand.length === expectedHand,
            `${seat + 1} 号位起始手牌 ${expectedHand} 张（实际 ${g.hand.length}）`)
        assert(g.playerId === (g.faction === C ? HUMAN_PLAYER_ID : AI_PLAYER_ID), `${seat + 1} 号位归属正确`)
    }
    assert(st.log.some((l) => l.text.includes('【8 号位】初始手牌 +1')), '日志记录 8 号位初始手牌 +1')
    assert(st.deckMeta?.size === 160 && st.deck.length === 160 - 33,
        `160 张牌堆扣除 33 张起手（实际牌堆 ${st.deck.length}）`)
    assert(st.pendingResponseQueue.length === 2
        && st.pendingResponseQueue[0].type === ResponseType.FOUR_MULLIGAN
        && st.pendingResponseQueue[0].targetGeneralIndex === 6
        && st.pendingResponseQueue[1].targetGeneralIndex === 7,
        '先询问 7 号位、再询问 8 号位置换')
    assert(st.fourSetupResume === true, '等待两次置换后再补跑开局与首回合')
    assert(st.activeGeneralIndex === 0 && st.activePlayerFaction === C, '1 号位先手')
}

console.log('[4v4：7/8 号位置换手牌]')
{
    const st = makeFourState(4301)
    const seat6 = st.generals[6]
    const seat7 = st.generals[7]
    const old6 = seat6.hand.map((c) => c.id)
    const old7 = seat7.hand.map((c) => c.id)
    const deckBefore = st.deck.length

    const wrong = handleRespond(st, AI_PLAYER_ID, { action: 'skip' })
    assert(!!wrong && 'error' in wrong && wrong.error.includes('不是你需要响应'), '非 7 号位玩家不能代为置换')
    assert(st.pendingResponseQueue.length === 2, '被拒绝的置换不推进队列')

    const bad = handleRespond(st, HUMAN_PLAYER_ID, { action: 'mulligan', cardIds: ['not_in_hand'] })
    assert(!!bad && 'error' in bad && bad.error.includes('不在手牌中'), '置换非手牌牌张被拒绝')
    assert(st.pendingResponseQueue.length === 2 && seat6.hand.length === 4, '非法置换不改手牌与队列')

    const chosen = old6.slice(0, 2)
    const kept = old6.slice(2)
    const ok = handleRespond(st, HUMAN_PLAYER_ID, { action: 'mulligan', cardIds: chosen })
    assert(!ok || !('error' in ok), '7 号位置换 2 张成功')
    assert(seat6.hand.length === 4, '置换后手牌数不变')
    assert(kept.every((id) => seat6.hand.some((c) => c.id === id)), '未选择的牌保留在手牌')
    assert(chosen.every((id) => !seat6.hand.some((c) => c.id === id)), '被置换的牌离开手牌')
    assert(chosen.every((id) => st.deck.some((c) => c.id === id)), '被置换的牌洗回牌堆')
    assert(st.deck.length === deckBefore, '置换不改变牌堆总数')
    assert(st.log.some((l) => l.text.includes('置换2张起始手牌')), '日志记录置换张数')
    assert(st.pendingResponseQueue.length === 1
        && st.pendingResponseQueue[0].type === ResponseType.FOUR_MULLIGAN
        && st.pendingResponseQueue[0].targetGeneralIndex === 7, '7 号位置换后轮到 8 号位')

    const skip = handleRespond(st, AI_PLAYER_ID, { action: 'skip' })
    assert(!skip || !('error' in skip), '8 号位可以放弃置换')
    assert(seat7.hand.map((c) => c.id).join(',') === old7.join(','), '放弃置换手牌不变')
    assert(st.pendingResponseQueue.length === 0, '两次置换询问结束')
    assert(st.log.some((l) => l.text.includes('放弃置换起始手牌')), '日志记录放弃置换')
    assert(!st.pendingResponseQueue.some((p) => p.type === ResponseType.FOUR_MULLIGAN), '不会重复询问置换')

    const resumed = resumeStalledTurn(st)
    assert(resumed === true, '置换结束后续接开局流程')
    assert(st.fourSetupResume === false, '开局续接标记清除')
    assert(st.log.some((l) => l.text.includes('第 1 大回合开始')), '补跑第 1 大回合开局日志')
    assert(st.activeGeneralIndex === 0, '1 号位开始首回合')
    assert(st.generals[0].hand.length === 6, `1 号位起手 4 张 + 首回合摸 2 张（实际 ${st.generals[0].hand.length}）`)
    assert(st.turnPhase === TurnPhase.ACTION, '首回合推进到出牌阶段')
}
{
    const st = makeFourState(4302)
    const seat7 = st.generals[7]
    const old7 = seat7.hand.map((c) => c.id)
    const skipRes = handleRespond(st, HUMAN_PLAYER_ID, { action: 'skip' })
    assert(!skipRes || !('error' in skipRes), '7 号位可放弃置换')
    const chosen = old7.slice(0, 1)
    const res = handleRespond(st, AI_PLAYER_ID, { action: 'mulligan', cardIds: chosen })
    assert(!res || !('error' in res), '8 号位可置换 1 张')
    assert(seat7.hand.length === 5 && chosen.every((id) => !seat7.hand.some((c) => c.id === id)),
        '8 号位置换后仍为 5 张且换走所选牌')
    assert(st.pendingResponseQueue.length === 0, '8 号位置换后队列清空')
}

console.log('[4v4：AI 置换分支]')
{
    const st = makeFourState(4303)
    assert(aiRespond(st, HUMAN_PLAYER_ID) === true, 'AI 替 7 号位完成置换决策')
    assert(st.pendingResponseQueue.length === 1 && st.pendingResponseQueue[0].targetGeneralIndex === 7,
        'AI 置换后推进到 8 号位')
    assert(aiRespond(st, AI_PLAYER_ID) === true, 'AI 替 8 号位完成置换决策')
    assert(st.pendingResponseQueue.length === 0, '双方 AI 置换后询问清空')
    assert(st.generals[6].hand.length === 4 && st.generals[7].hand.length === 5, 'AI 置换保持手牌数')
}

console.log('[4v4：主公误杀本方忠臣弃置手牌与装备（判定区保留）]')
{
    const st = activeFourState(4401)
    const attacker = st.generals[1]
    const victim = st.generals[3]
    const handA = probeCard('probe_own_hand_a', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    const handB = probeCard('probe_own_hand_b', BasicCardName.DODGE, CardSuit.DIAMOND, 6)
    const weapon = probeCard('probe_own_weapon', BasicCardName.ATTACK, CardSuit.SPADE, 10,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON })
    const armor = probeCard('probe_own_armor', BasicCardName.DODGE, CardSuit.HEART, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
    const judgeCard = probeCard('probe_own_judge', TrickCardName.OVERINDULGENCE, CardSuit.CLUB, 6,
        CardCategory.TRICK, { trickType: TrickType.DELAYED })
    attacker.hand = [handA, handB]
    attacker.equip.weapon = weapon
    attacker.equip.armor = armor
    attacker.judgeZone = [judgeCard]
    victim.hand = []
    victim.judgeZone = []
    const discardBefore = st.discard.length
    handleDeath(st, attacker, victim)
    assert(attacker.hand.length === 0, '误杀本方忠臣后手牌清空')
    assert(!attacker.equip.weapon && !attacker.equip.armor, '装备区全部牌弃置')
    assert(attacker.judgeZone.length === 1 && attacker.judgeZone[0].id === judgeCard.id,
        '判定区牌不归角色所有，保留在判定区')
    assert(st.log.some((l) => l.text.includes('误杀本方忠臣') && l.text.includes('手牌与装备区')),
        '日志记录误杀本方忠臣弃牌')
    assert(st.discard.some((c) => c.id === handA.id) && st.discard.some((c) => c.id === handB.id)
        && st.discard.some((c) => c.id === weapon.id) && st.discard.some((c) => c.id === armor.id),
        '弃置的牌进入弃牌堆')
    assert(!st.discard.some((c) => c.id === judgeCard.id), '判定区牌未进入弃牌堆')
    assert(victim.alive === false, '被击杀忠臣阵亡')
    assert(st.discard.length >= discardBefore + 4, '弃牌堆数量增加')
}

console.log('[4v4：主公击杀敌方忠臣摸 2+X]')
{
    const st = activeFourState(4402)
    const attacker = st.generals[1]
    const victim = st.generals[2]
    attacker.hand = []
    const deckBefore = st.deck.length
    handleDeath(st, attacker, victim)
    assert(attacker.hand.length === 2, `X=0 时摸 2 张（实际 ${attacker.hand.length}）`)
    assert(st.deck.length === deckBefore - 2, '摸牌从牌堆扣除 2 张')
    assert(st.log.some((l) => l.text.includes('击杀敌方忠臣') && l.text.includes('2+0')),
        '日志记录摸牌数 2+0')
}
{
    const st = activeFourState(4403)
    const attacker = st.generals[1]
    const victim = st.generals[2]
    st.generals[3].alive = false
    attacker.hand = []
    const deckBefore = st.deck.length
    handleDeath(st, attacker, victim)
    assert(attacker.hand.length === 3, `敌方多存活 1 人时摸 3 张（实际 ${attacker.hand.length}）`)
    assert(st.deck.length === deckBefore - 3, '摸牌从牌堆扣除 3 张')
    assert(st.log.some((l) => l.text.includes('击杀敌方忠臣') && l.text.includes('2+1')),
        '日志记录摸牌数 2+1')
}
{
    const st = activeFourState(4404)
    const attacker = st.generals[1]
    const victim = st.generals[2]
    st.generals[4].alive = false
    attacker.hand = []
    handleDeath(st, attacker, victim)
    assert(attacker.hand.length === 2, '己方人数占优时 X 取 0 仍摸 2 张')
    assert(st.log.some((l) => l.text.includes('击杀敌方忠臣') && l.text.includes('2+0')),
        '人数占优时日志记录 2+0')
}
{
    const st = activeFourState(4405)
    const attacker = st.generals[3]
    const victim = st.generals[2]
    const only = probeCard('probe_nonlord_hand')
    attacker.hand = [only]
    const deckBefore = st.deck.length
    handleDeath(st, attacker, victim)
    assert(attacker.hand.length === 1 && attacker.hand[0].id === only.id, '非主公击杀敌方忠臣无摸牌奖励')
    assert(st.deck.length === deckBefore, '非主公击杀不消耗牌堆')
}
{
    const st = activeFourState(4406)
    const attacker = st.generals[1]
    const victim = st.generals[0]
    attacker.hand = []
    const deckBefore = st.deck.length
    handleDeath(st, attacker, victim)
    assert(attacker.hand.length === 0 && st.deck.length === deckBefore, '击杀敌方主公不触发忠臣击杀奖励')
}

console.log('[4v4：主公阵亡胜负与斩杀判定]')
{
    const st = activeFourState(4501)
    assert(checkGameOver(st).over === false, '全员存活时对局未结束')
    st.generals[2].alive = false
    assert(checkGameOver(st).over === false, '仅忠臣阵亡不结束对局')
    assert(killEndsGame(st, 2) === false && killEndsGame(st, 3) === false, '击杀忠臣不直接结束对局')
    st.generals[1].alive = false
    const warmDown = checkGameOver(st)
    assert(warmDown.over && warmDown.winnerFaction === C, '暖方主公阵亡 → 冷方获胜')
    st.generals[1].alive = true
    st.generals[0].alive = false
    const coolDown = checkGameOver(st)
    assert(coolDown.over && coolDown.winnerFaction === W, '冷方主公阵亡 → 暖方获胜')
    st.generals[0].alive = true
    st.generals[1].alive = true
    assert(killEndsGame(st, 0) === true && killEndsGame(st, 1) === true, '击杀主公直接结束对局')
    // 造王：主公阵亡时有存活继位者则不终局；敌方忠臣被造王方击杀直接获胜
    st.generals[2].alive = true
    st.generals[2].zaowangSuccessorFaction = C
    assert(killEndsGame(st, 0) === false, '主公阵亡但己方有存活【造王】继位者时不直接终局')
    st.generals[2].alive = false
    assert(killEndsGame(st, 0) === true, '继位者已阵亡时主公阵亡仍终局')
    st.generals[2].alive = true
    st.generals[3].zaowangRewardFaction = C
    assert(killEndsGame(st, 3, C) === true, '造王敌方忠臣被造王方击杀直接结束对局')
    assert(killEndsGame(st, 3, W) === false, '造王敌方忠臣被对方击杀不触发造王胜利')
    st.generals[3].zaowangRewardFaction = undefined
}

console.log('[4v4：座次轮转 1→8 与跳过阵亡]')
{
    const st = activeFourState(4601)
    st.activeGeneralIndex = 0
    assert(nextFourSeat(st)?.index === 1, '1 号位之后到 2 号位')
    st.activeGeneralIndex = 7
    const wrap = nextFourSeat(st)
    assert(wrap?.index === 0 && wrap?.wrapped === true, '8 号位之后回到 1 号位并标记 wrap')
    st.generals[2].alive = false
    st.activeGeneralIndex = 1
    const skip = nextFourSeat(st)
    assert(skip?.index === 3 && skip?.wrapped === false, '跳过阵亡的 3 号位到 4 号位')
    st.roundState.roundNumber = 1
    st.generals[0].hasActed = true
    st.generals[4].hasActed = true
    st.generals[0].acquiredSkills = [...(st.generals[0].acquiredSkills ?? []), 'masu_mou_chengce']
    bumpFourRound(st)
    assert(st.roundState.roundNumber === 2 && st.roundState.currentActionStep === 0, '一轮结束进入第 2 大回合')
    assert(st.pendingResponseQueue.some((p) => p.context?.skillId === 'masu_mou_chengce'),
        '4v4 大回合切换触发轮次开始钩子（呈策询问）')
    assert(!st.generals[0].hasActed && !st.generals[4].hasActed, '新大回合重置双方行动标记')
    assert(st.log.some((l) => l.text.includes('第 2 大回合开始')), '日志记录新大回合开始')
}
{
    const st = activeFourState(4602)
    st.activeGeneralIndex = 7
    st.roundState.roundNumber = 1
    const beforeRound = st.roundState.roundNumber
    advanceFourTurn(st)
    assert(st.activeGeneralIndex === 0 && st.activePlayerFaction === C,
        '8 号位回合结束后轮到 1 号位')
    assert(st.roundState.roundNumber === beforeRound + 1, '跨过 8 号位后大回合数 +1')
}
{
    const st = activeFourState(4603)
    st.activeGeneralIndex = 7
    st.roundState.roundNumber = 1
    st.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 0,
        context: { skillId: 'test_round_hook' },
    })
    advanceFourTurn(st)
    assert(st.activeGeneralIndex === 0 && st.activePlayerFaction === C, '轮初有询问时也先记录下一位行动者')
    assert(st.roundState.roundNumber === 2, '轮初有询问时也已完成大回合递增')
    assert(st.turnPhase === TurnPhase.TURN_START && st.turnStartResume === true,
        '轮初钩子有待响应时挂起准备阶段，避免队列被覆盖')
    assert(st.pendingResponseQueue.length === 1 && st.pendingResponseQueue[0].context?.skillId === 'test_round_hook',
        '挂起期间保留轮初钩子询问')
}

console.log('[4v4：同阵营手牌可见]')
{
    const st = activeFourState(4701, C)
    const coolView = toClientView(st, HUMAN_PLAYER_ID)
    const visibleCool = [0, 2, 4, 6]
    const hiddenWarm = [1, 3, 5, 7]
    assert(coolView.myFaction === C, '人类执冷方')
    for (const i of visibleCool) {
        assert(Array.isArray(coolView.generals[i].hand) && coolView.generals[i].hand!.length === st.generals[i].hand.length,
            `冷方玩家可见 ${i + 1} 号位（同阵营）手牌`)
    }
    for (const i of hiddenWarm) {
        assert(coolView.generals[i].hand === undefined, `冷方玩家看不到 ${i + 1} 号位（敌方）手牌`)
    }
    assert(coolView.generals[0].seatRole === SeatRole.FOUR_LORD
        && coolView.generals[1].seatRole === SeatRole.FOUR_LORD, '客户端可见双方主公位置')
    const warmView = toClientView(st, AI_PLAYER_ID)
    for (const i of hiddenWarm) {
        assert(Array.isArray(warmView.generals[i].hand) && warmView.generals[i].hand!.length === st.generals[i].hand.length,
            `AI 暖方可见 ${i + 1} 号位（同阵营）手牌`)
    }
    for (const i of visibleCool) {
        assert(warmView.generals[i].hand === undefined, `AI 暖方看不到 ${i + 1} 号位（敌方）手牌`)
    }
}

console.log('[4v4：无中生有固定摸 2 张]')
{
    const st = activeFourState(4801)
    for (const i of [2, 4, 6]) st.generals[i].alive = false
    const user = st.generals[0]
    assert(st.generals.filter((g) => g.faction === C && g.alive).length === 1
        && st.generals.filter((g) => g.faction === W && g.alive).length === 4,
        '构造己方存活 1 人、对方存活 4 人')
    assert(drawTwoCount(st, user) === 2, '4v4 中无中生有摸牌数恒为 2')
    const dt = probeCard('probe_draw_two', TrickCardName.DRAW_TWO, CardSuit.HEART, 8,
        CardCategory.TRICK, { trickType: TrickType.INSTANT })
    user.hand = [dt]
    const deckBefore = st.deck.length
    const use = handleUseCard(st, HUMAN_PLAYER_ID, { cardId: dt.id, targetIndices: [] })
    assert(!use || !('error' in use), '无中生有可以正常使用')
    if (st.negateWindow) negateWindowTimeout(st)
    assert(user.hand.length === 2, `己方人数少也不额外摸牌：用 1 摸 2（实际手牌 ${user.hand.length}）`)
    assert(st.deck.length === deckBefore - 2, '实际从牌堆摸 2 张')
}

console.log('[4v4：AI 草稿与完整 AI 对局]')
{
    const st = createFourMatch(Faction.COOL, 6101, true)
    const d = st.fourDraft!
    assert(d.banned.length === 1 && fourCurrentSide(d) === C,
        'AI 暖方先完成 1 禁后轮到人类冷方')
    advanceFourAiDraft(st, null, () => setupFourPlay(st))
    assert(st.phase === GamePhase.PLAYING, 'AI 完成全部禁选布阵后进入对局')
    assert(d.banned.length === 6 && fourBannedBy(d, W).length === 3 && fourBannedBy(d, C).length === 3,
        'AI 草稿双方各禁 3 将')
    assert(fourPickedBy(d, W).length === 9 && fourPickedBy(d, C).length === 9, 'AI 草稿双方各选 9 将')
    assert(d.deploy.every((id) => !!id) && d.deployLog.length === 8, 'AI 完成 8 席布阵')
    assert(st.generals.length === 8
        && st.generals.every((g, i) => g.playerId === (g.faction === C ? HUMAN_PLAYER_ID : AI_PLAYER_ID)),
        'AI 草稿落座后按阵营归属玩家')
    assert(st.pendingResponseQueue.length === 2
        && st.pendingResponseQueue.every((p) => p.type === ResponseType.FOUR_MULLIGAN),
        'AI 草稿完成后进入 7/8 号位置换询问')
}
{
    const experiments = {
        macro_pimc: false, play_rollout: false, value_prior: false,
        respond_rollout: false, negate_rollout: false,
    }
    loadPatchBank({
        warm: { id: 'four-check-fast', rules: [], experiments },
        cool: { id: 'four-check-fast', rules: [], experiments },
    })
    const st = makeFourState(6102)
    const result = runSelfPlayLoop(6102, st, {
        resumeStalledOnStuck: true,
        maxRounds: 30,
        maxSteps: 4000,
        step: { resumeBeforeNegate: true },
    })
    assert(result.ok === true, `4v4 全 AI 对局无卡死（steps=${result.steps}）`)
    assert(!result.winner || result.winner === C || result.winner === W, '4v4 全 AI 对局产生合法胜方')
    assert(st.log.filter((l) => /置换(\d+)张起始手牌|放弃置换起始手牌/.test(l.text)).length >= 2,
        '全 AI 对局完成 7/8 号位两次置换决策')
}

console.log('[4v4：SP董昭 4v4 专属（先略/造王）]')
{
    const ids = [...PROBE_IDS]
    ids[2] = 'dongzhao_sp'
    assert(!BRAWL_POOL_IDS.includes('dongzhao_sp'), 'SP董昭不在乱斗池')
    assert(getFourGeneralPool().some((g) => g.id === 'dongzhao_sp'), 'SP董昭在 4v4 选将池')

    // 冷方阵容：0 主公 / 1 忠臣（SP董昭）；暖方：1 主公 / 3 忠臣
    const st = activeFourState(4901, C, ids)
    const dz = st.generals[2]
    st.pendingResponseQueue = []
    maybeJinmingXianlveTurnStart(st, dz)
    assert(!st.pendingResponseQueue.some((p) => (p.context as any)?.skillId === 'dongzhao_sp_xianlve_record'),
        '先略①：非己方主公回合不触发')
    st.pendingResponseQueue = []
    maybeJinmingXianlveTurnStart(st, st.generals[0])
    const xlAsk = st.pendingResponseQueue.find((p) => (p.context as any)?.skillId === 'dongzhao_sp_xianlve_record')
    assert(!!xlAsk && xlAsk.targetGeneralIndex === 2, '先略①：己方主公回合开始时由己方 SP董昭记录牌名')
    st.pendingResponseQueue = []
    maybeJinmingXianlveTurnStart(st, st.generals[1])
    assert(!st.pendingResponseQueue.some((p) => (p.context as any)?.skillId === 'dongzhao_sp_xianlve_record'),
        '先略①：敌方主公回合不触发')
    st.pendingResponseQueue = []

    // 造王己方忠臣：己方主公阵亡时交换身份牌（继位）
    st.turnPhase = TurnPhase.ACTION
    st.activeGeneralIndex = 2
    const zwUse = handleUseSkill(st, dz.playerId, { skillId: 'dongzhao_sp_zaowang', targetIndices: [2] } as any)
    assert(!zwUse || !('error' in zwUse), '造王可以发动')
    assert(dz.zaowangSuccessorFaction === C, '造王：己方忠臣记录继位标记')
    const coolLord = st.generals[0]
    handleDeath(st, null, coolLord)
    assert(dz.seatRole === SeatRole.FOUR_LORD && coolLord.seatRole !== SeatRole.FOUR_LORD,
        '造王：己方主公阵亡后己方忠臣与其交换身份牌')
    assert(!checkGameOver(st).over, '造王继位后冷方不因原主公阵亡判负')

    // 造王敌方忠臣：被己方主公/忠臣击杀时己方获胜
    const st2 = activeFourState(4902, C, ids)
    const dz2 = st2.generals[2]
    st2.turnPhase = TurnPhase.ACTION
    st2.activeGeneralIndex = 2
    const zwUse2 = handleUseSkill(st2, dz2.playerId, { skillId: 'dongzhao_sp_zaowang', targetIndices: [3] } as any)
    assert(!zwUse2 || !('error' in zwUse2), '造王可以指定敌方忠臣')
    assert(st2.generals[3].zaowangRewardFaction === C, '造王：敌方忠臣记录击杀获胜标记')
    handleDeath(st2, st2.generals[0], st2.generals[3])
    const go = checkGameOver(st2)
    assert(go.over && go.winnerFaction === C && st2.fourZaowangWinFaction === C,
        '造王：敌方忠臣被己方主公击杀时己方立即获胜')
}

finishChecks('4v4 检查')
