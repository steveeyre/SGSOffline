import {
    Faction,
    GameMode,
    GamePhase,
    ResponseType,
    type GameState,
} from 'sgsoffline-shared'
import { checkGameOver, toClientView } from '../../../src/engine/game-state'
import { handleRespond } from '../../../src/engine/game-actions'
import { handleDeath } from '../../../src/engine/game-actions/dying'
import { drawCards } from '../../../src/engine/deck'
import { drawTwoCount } from '../../../src/engine/game-actions/skill-core'
import { BRAWL_POOL_IDS, getGeneralById } from '../../../src/engine/generals'
import { HUMAN_PLAYER_ID, AI_PLAYER_ID } from '../../../src/engine/local-match'
import { runSelfPlayLoop } from '../../../src/engine/selfplay-loop'
import { loadPatchBank } from '../../../src/engine/ai-variant'
import {
    BLOODY_BAN_SEQUENCE,
    BLOODY_PICK_SEQUENCE,
    BLOODY_SEAT_FACTIONS,
    bloodyBanGeneral,
    bloodyDeployLineup,
    bloodyDeployRevealed,
    bloodyDraftStage,
    bloodyPickGeneral,
    createBloodyDraft,
    toBloodyDraftClientView,
} from '../../../src/modes/BloodyBattle/bloody-draft'
import { createBloodyMatch, setupBloodyPlay } from '../../../src/modes/BloodyBattle/bloody-match'
import {
    advanceBloodyBattleTurn,
    bloodyEligibleSeats,
    chooseBloodyActor,
} from '../../../src/modes/BloodyBattle/bloody-turn'
import { assert, finishChecks } from '../../harness'

const C = Faction.COOL
const W = Faction.WARM

function countSide(seq: Faction[], side: Faction): number {
    return seq.filter((s) => s === side).length
}

/** 走完禁选（每步从候选里取尚未禁/选的第一个），停在布阵前 */
function draftToDeploy(st: GameState): void {
    const draft = st.bloodyDraft!
    const nextFree = () => draft.candidates.find(
        (id) => !draft.banned.includes(id)
            && !draft.picked[W].includes(id)
            && !draft.picked[C].includes(id))!
    for (let i = 0; i < BLOODY_BAN_SEQUENCE.length; i++) {
        const res = bloodyBanGeneral(st, BLOODY_BAN_SEQUENCE[i], nextFree())
        assert(!(res && 'error' in res), `禁将第 ${i + 1} 步成功`)
    }
    for (let i = 0; i < BLOODY_PICK_SEQUENCE.length; i++) {
        const res = bloodyPickGeneral(st, BLOODY_PICK_SEQUENCE[i], nextFree())
        assert(!(res && 'error' in res), `选将第 ${i + 1} 步成功`)
    }
    assert(bloodyDraftStage(draft) === 'deploy', '18 步选将后进入布阵阶段')
}

/** 建局并推进到双方布阵已提交、游戏进行中 */
function playingState(seed = 6001): GameState {
    const st = createBloodyMatch(C, seed, false)
    // 固定候选集，避免随机池造成断言漂移
    st.bloodyDraft!.candidates = BRAWL_POOL_IDS.slice(0, 24)
    draftToDeploy(st)
    const draft = st.bloodyDraft!
    const warmLineup = draft.picked[W].slice(0, 4)
    const coolLineup = draft.picked[C].slice(0, 4)
    const r1 = bloodyDeployLineup(st, W, warmLineup)
    assert(!(r1 && 'error' in r1), '暖色提交 4 席布阵')
    const r2 = bloodyDeployLineup(st, C, coolLineup)
    assert(!(r2 && 'error' in r2), '冷色提交 4 席布阵')
    assert(bloodyDeployRevealed(draft), '双方布阵后亮出')
    setupBloodyPlay(st)
    assert(st.phase === GamePhase.PLAYING, '布阵亮出后进入对局')
    // 测试聚焦行动轮与阵亡流程：清掉开局钩子可能压入的技能询问
    st.pendingResponseQueue = []
    st.negateWindow = undefined
    return st
}

console.log('[血战到底：禁选序列与同时布阵]')
{
    assert(BLOODY_BAN_SEQUENCE.length === 6, '禁将共 6 步')
    assert(countSide(BLOODY_BAN_SEQUENCE, W) === 3 && countSide(BLOODY_BAN_SEQUENCE, C) === 3, '禁将每方各 3 个')
    assert(BLOODY_BAN_SEQUENCE[0] === W && BLOODY_BAN_SEQUENCE[5] === C, '禁将暖色先手，1-1-1-1-1-1 交替')
    assert(BLOODY_PICK_SEQUENCE.length === 18, '选将共 18 步')
    assert(countSide(BLOODY_PICK_SEQUENCE, W) === 9 && countSide(BLOODY_PICK_SEQUENCE, C) === 9, '选将每方各 9 个')
    assert(BLOODY_PICK_SEQUENCE[0] === W, '选将暖色先手')
    const pickMid = BLOODY_PICK_SEQUENCE.slice(1, 17)
    assert(pickMid.every((s, i) => s === (Math.floor(i / 2) % 2 === 0 ? C : W)), '选将中段 2-2 交替')
    assert(BLOODY_PICK_SEQUENCE[17] === C, '选将最后一步为冷色（1-2-2-...-1）')
    assert(BLOODY_SEAT_FACTIONS.join(',') === `${C},${C},${C},${C},${W},${W},${W},${W}`, '座位阵营：1–4 冷，5–8 暖')

    const draft = createBloodyDraft('brawl')
    assert(draft.candidates.length === 24 && new Set(draft.candidates).size === 24, '翻开 24 名不重复候选武将')

    const st = createBloodyMatch(C, 6000, false)
    st.bloodyDraft!.candidates = BRAWL_POOL_IDS.slice(0, 24)
    draftToDeploy(st)
    const d = st.bloodyDraft!
    assert(d.banned.length === 6, '候选池记录 6 名禁用')
    assert(d.picked[W].length === 9 && d.picked[C].length === 9, '双方各选到 9 名武将')

    // 同时布阵：双方各自提交后才亮出；亮出前对方看不到已提交的阵容
    const warmLineup = d.picked[W].slice(0, 4)
    const coolLineup = d.picked[C].slice(0, 4)
    const rw = bloodyDeployLineup(st, W, warmLineup)
    assert(!(rw && 'error' in rw) && rw.done === false, '仅一方提交时保持隐藏')
    assert(!bloodyDeployRevealed(d), '未双方提交前不亮出')
    const warmView = toBloodyDraftClientView(d, W)
    const coolView = toBloodyDraftClientView(d, C)
    assert(warmView.deploy[W]?.length === 4, '已提交方能看到自己的布阵')
    assert(coolView.deploy[W] === undefined, '对方未亮出布阵时看不到已提交阵容')
    assert(coolView.deploy[C] === undefined, '自己未提交时也看不到自己布阵')
    const warmViewLog = toClientView(st, HUMAN_PLAYER_ID).log.map((l) => l.text)
    const submittedLine = warmViewLog.find((t) => t.includes('暖方】已提交布阵'))
    assert(!!submittedLine, '先提交方只记录“已提交布阵”')
    assert(warmLineup.every((id) => !submittedLine!.includes(getGeneralById(id)?.name ?? id)), '先提交方的公开日志不含具体武将')
    assert(!warmViewLog.some((t) => t.includes('5号位【')), '亮出前公开日志不泄露暖方座位安排')
    const rc = bloodyDeployLineup(st, C, coolLineup)
    assert(!(rc && 'error' in rc), '冷色提交布阵')
    assert(bloodyDeployRevealed(d), '双方都提交后亮出')
    const revealLine = toClientView(st, HUMAN_PLAYER_ID).log.map((l) => l.text).find((t) => t.includes('双方布阵亮出'))
    assert(!!revealLine && warmLineup.every((id) => revealLine!.includes(getGeneralById(id)?.name ?? id))
        && revealLine!.includes('5号位【') && revealLine!.includes('1号位【'), '双方齐备后统一亮出双方阵容与座位')
    const coolView2 = toBloodyDraftClientView(d, C)
    assert(coolView2.deploy[W]?.length === 4 && coolView2.deploy[C]?.length === 4, '亮出后双方布阵均可见')
    let bad = bloodyDeployLineup(st, C, coolLineup)
    assert(bad && 'error' in bad, '同一方不能重复提交布阵')
    bad = bloodyDeployLineup(st, W, [warmLineup[0], warmLineup[0], warmLineup[1], warmLineup[2]])
    assert(bad && 'error' in bad, '布阵不能重复同一武将')
}

console.log('[血战到底：8 席落座、起始手牌、备选池与冷色先选]')
{
    const st = playingState(6002)
    assert(st.generals.length === 8, '8 席落座')
    assert(st.generals.every((g, i) => g.faction === (i < 4 ? C : W)), '1–4 号位冷色、5–8 号位暖色')
    assert(st.generals.every((g) => g.hand.length === 4), '8 席各获得 4 张起始手牌')
    assert(st.bloodyBattle!.reserves[W].length === 5 && st.bloodyBattle!.reserves[C].length === 5, '双方各 5 名备选武将')
    assert(st.bloodyBattle!.deaths[W] === 0 && st.bloodyBattle!.deaths[C] === 0, '初始累计阵亡为 0')
    assert(st.bloodyBattle!.waitingActorSide === C, '冷色方率先选角')
    assert(st.bloodyBattle!.actedSeats.length === 0, '新行动轮无人行动过')
    assert(st.activeGeneralIndex === -1, '选角前没有当前行动角色')
    assert(st.roundSerial === 0, '行动轮计数从 0 开始，首次选角后由轮初钩子推进')
    assert(st.mode === GameMode.BLOODY_BATTLE, '模式为 BLOODY_BATTLE')
    // 血战沿用经典牌面：即使己方存活少于对方，无中生有仍固定摸 2 张
    st.generals[2].alive = false
    st.generals[3].alive = false
    assert(drawTwoCount(st, st.generals[0]) === 2, '血战到底无中生有固定摸 2 张（不继承统率人少补偿）')
}

console.log('[血战到底：已行动严格按座位记账（替补不重置）]')
{
    const st = playingState(6007)
    const bb = st.bloodyBattle!
    const drain = () => {
        st.pendingResponseQueue = []
        st.negateWindow = undefined
    }
    // 1 号位（下标 0）本行动轮已行动；随后阵亡并被替补
    const pick = chooseBloodyActor(st, C, 0)
    assert(!(pick && 'error' in pick), '冷色选 1 号位行动')
    drain()
    advanceBloodyBattleTurn(st)
    drain()
    assert(bb.waitingActorSide === W, '冷色结束后轮到暖色选角')
    const safeId = 'sunquan'
    bb.reserves[C] = [safeId, ...bb.reserves[C].filter((id) => id !== safeId)].slice(0, 5)
    const victim = st.generals[0]
    victim.hand = victim.hand.slice(0, 3)
    handleDeath(st, st.generals[4], victim)
    assert(bb.pendingReplace?.seatIndex === 0, '已行动座位阵亡后进入替补')
    const repErr = handleRespond(st, HUMAN_PLAYER_ID, { generalId: safeId })
    assert(!repErr || !('error' in repErr), '已行动座位完成替补上场')
    assert(st.generals[0].generalId === safeId && st.generals[0].alive, '新武将落在原座位')
    assert(bb.actedSeats.includes(0), '替补上场不重置该座位本轮的已行动记录')
    assert(!bloodyEligibleSeats(st, C).includes(0), '已行动座位的新武将本轮不能再被选择')

    // 8 个座位各行动一次后进入新行动轮，已行动清空，原座位恢复可选
    bb.waitingActorSide = W
    bb.actedSeats = [0, 1, 2, 3, 4, 5, 6]
    st.activeGeneralIndex = -1
    const lastPick = chooseBloodyActor(st, W, 7)
    assert(!(lastPick && 'error' in lastPick), '暖色选 8 号位完成本轮最后行动')
    drain()
    advanceBloodyBattleTurn(st)
    assert(st.roundSerial === 1 && bb.actedSeats.length === 0, '8 席各行动一次后开启新行动轮')
    assert(bloodyEligibleSeats(st, C).includes(0), '新行动轮原座位的新武将恢复可选')
}

console.log('[血战到底：开局与新一轮触发轮次开始钩子]')
{
    const st = createBloodyMatch(C, 6008, false)
    st.bloodyDraft!.candidates = BRAWL_POOL_IDS.slice(0, 24)
    draftToDeploy(st)
    const draft = st.bloodyDraft!
    assert(!!getGeneralById('masu_mou'), '测试武将谋马谡存在')
    const displaced = draft.picked[C][0]
    const warmIdx = draft.picked[W].indexOf('masu_mou')
    if (warmIdx >= 0) draft.picked[W][warmIdx] = displaced
    draft.picked[C][0] = 'masu_mou'
    const rw = bloodyDeployLineup(st, W, draft.picked[W].slice(0, 4))
    assert(!(rw && 'error' in rw), '暖色布阵')
    const rc = bloodyDeployLineup(st, C, draft.picked[C].slice(0, 4))
    assert(!(rc && 'error' in rc), '冷色布阵')
    setupBloodyPlay(st)
    assert(st.generals[0].generalId === 'masu_mou', '谋马谡落在冷色 1 号位')
    assert(st.pendingResponseQueue.some((p) => p.context?.skillId === 'masu_mou_chengce'),
        '血战第 1 行动轮开局即触发轮次开始钩子（呈策询问）')
    st.pendingResponseQueue = []
    const bb = st.bloodyBattle!
    bb.actedSeats = [0, 1, 2, 3, 4, 5, 6]
    bb.waitingActorSide = W
    st.activeGeneralIndex = -1
    st.activePlayerFaction = W
    const lastPick = chooseBloodyActor(st, W, 7)
    assert(!(lastPick && 'error' in lastPick), '暖色选 8 号位')
    st.pendingResponseQueue = []
    advanceBloodyBattleTurn(st)
    assert(st.pendingResponseQueue.some((p) => p.context?.skillId === 'masu_mou_chengce'),
        '血战开启新行动轮时再次触发轮次开始钩子（呈策询问）')
}

console.log('[血战到底：行动轮选角与交替]')
{
    const st = playingState(6003)
    const bb = st.bloodyBattle!
    const drain = () => {
        st.pendingResponseQueue = []
        st.negateWindow = undefined
    }
    let err = chooseBloodyActor(st, W, 4)
    assert(!!err && 'error' in err, '未轮到暖色时不能选角')
    err = chooseBloodyActor(st, C, 4)
    assert(!!err && 'error' in err, '不能选择对方阵营角色')
    err = chooseBloodyActor(st, C, 0)
    assert(!(err && 'error' in err), '冷色可选本方存活未行动角色')
    assert(st.activeGeneralIndex === 0 && bb.actedSeats.includes(0) && bb.waitingActorSide === undefined, '选角后进入该角色回合')
    const twice = chooseBloodyActor(st, C, 1)
    assert(!!twice && 'error' in twice, '选角完成后不能再次选角')
    // 所选武将可能有回合开始/结束技能询问，测试聚焦选角流程：每步后清空待响应
    drain()
    advanceBloodyBattleTurn(st)
    drain()
    assert(bb.waitingActorSide === W, '冷色回合结束后轮到暖色选角')
    err = chooseBloodyActor(st, W, 4)
    assert(!(err && 'error' in err), '暖色可选 5 号位（下标 4）')
    drain()
    advanceBloodyBattleTurn(st)
    drain()
    assert(bb.waitingActorSide === C, '暖色回合结束后轮到冷色')
    err = chooseBloodyActor(st, C, 0)
    assert(!!err && 'error' in err, '本行动轮已行动过的角色不能再次被选')
    assert(bloodyEligibleSeats(st, C).join(',') === '1,2,3', '冷色剩余可选 1,2,3 号位')
    err = chooseBloodyActor(st, C, 1)
    assert(!(err && 'error' in err), '冷色可选 2 号位')
    drain()

    // 一方无人可选时另一方连续选；双方都选完进入新行动轮（冷色先选，已行动清空）
    bb.actedSeats = [0, 1, 2, 3, 4]
    bb.waitingActorSide = W
    chooseBloodyActor(st, W, 5)
    drain()
    advanceBloodyBattleTurn(st)
    drain()
    assert(bb.waitingActorSide === W, '冷色全员行动过后暖色连续选角')
    chooseBloodyActor(st, W, 6)
    drain()
    advanceBloodyBattleTurn(st)
    drain()
    assert(bb.waitingActorSide === W, '冷色无人可选时仍由暖色选')
    chooseBloodyActor(st, W, 7)
    drain()
    advanceBloodyBattleTurn(st)
    drain()
    assert(bb.actedSeats.length === 0 && String(bb.waitingActorSide) === String(C), '双方均无未行动者后开启新行动轮，冷色先选')
    assert(st.roundSerial === 1, '新行动轮推进 roundSerial')
}

console.log('[血战到底：阵亡无奖惩、清非手牌、保留手牌与替补]')
{
    const st = playingState(6004)
    const bb = st.bloodyBattle!
    const safeId = 'sunquan'
    assert(!!getGeneralById(safeId) && !st.generals.some((g) => g.generalId === safeId), '测试替补武将不在场上')
    bb.reserves[C] = [safeId, ...bb.reserves[C].filter((id) => id !== safeId)].slice(0, 5)

    const victim = st.generals[1]
    // 给阵亡者塞满 8 张手牌与一件装备，验证 >5 张触发选留牌、非手牌区被清
    victim.hand.push(...drawCards(st, 4))
    const equipCard = st.deck.pop()!
    victim.equip.weapon = equipCard
    const handBefore = victim.hand.map((c) => c.id)
    assert(handBefore.length === 8, '阵亡者原有 8 张手牌')

    const attacker = st.generals[4]
    const attackerHandBefore = attacker.hand.length
    handleDeath(st, attacker, victim)

    assert(st.phase === GamePhase.PLAYING, '第 1 次阵亡不结束对局')
    assert(bb.deaths[C] === 1, '冷色累计阵亡 +1')
    assert(victim.alive === false, '阵亡者离场')
    assert(!victim.equip.weapon, '阵亡者装备区（非手牌区域）被清空')
    assert(attacker.hand.length === attackerHandBefore, '击杀无规则层面摸牌奖惩')
    assert(st.pendingResponseQueue[0]?.type === ResponseType.BLOODY_REPLACE_GENERAL, '阵亡后压入替补选将询问')
    const pending = bb.pendingReplace
    assert(!!pending && pending.seatIndex === 1 && pending.side === C && pending.stage === 'general', '记录阵亡替补待选新武将')
    assert(pending!.candidates.length === 5 && pending!.handCardIds.length === 8, '替补候选来自备选池，并定格原有 8 张手牌')

    // 对方视图脱敏：看不到冷色的候选与手牌清单
    const warmView = toClientView(st, AI_PLAYER_ID)
    const oppPending = warmView.bloodyBattle?.pendingReplace
    assert(!!oppPending && oppPending.side === C, '对方能看到正在替补的阵营与座位')
    assert(oppPending!.candidates.length === 0 && oppPending!.handCardIds.length === 0, '对方视图不泄漏备选池与手牌')
    // 备选池来自公开的 9 人名单，布阵亮出后双方可见；脱敏重点是未亮出前的布阵与未选完的候选/留牌
    assert(warmView.bloodyBattle?.reserves[C]?.length === 5, '布阵亮出后备选池公开可见')

    // 选替补武将：手牌 >5 → 进入保留手牌阶段
    const pickErr = handleRespond(st, HUMAN_PLAYER_ID, { generalId: safeId })
    assert(!pickErr || !('error' in pickErr), '从备选池选择替补武将成功')
    assert(st.pendingResponseQueue[0]?.type === ResponseType.BLOODY_KEEP_HAND, '手牌 >5 时继续询问保留手牌')
    assert(bb.pendingReplace?.stage === 'hand' && bb.pendingReplace?.chosenGeneralId === safeId, '记录已选替补武将')

    const keep = handBefore.slice(0, 5)
    const badKeep = handleRespond(st, HUMAN_PLAYER_ID, { cardIds: handBefore.slice(0, 6) })
    assert(!!badKeep && 'error' in badKeep, '保留手牌不能超过 5 张')
    const keepErr = handleRespond(st, HUMAN_PLAYER_ID, { cardIds: keep })
    assert(!keepErr || !('error' in keepErr), '确认保留 5 张手牌成功')

    const replaced = st.generals[1]
    assert(replaced.generalId === safeId && replaced.alive, '替补武将上场并存活')
    assert(replaced.hp === replaced.maxHp, '替补武将满体力上场')
    assert(replaced.hand.length === 5 && replaced.hand.every((c) => keep.includes(c.id)), '只保留选中的 5 张手牌，不再获得起始手牌')
    assert(bb.pendingReplace === undefined, '替补完成后清空待替补状态')
    assert(bb.deaths[C] === 1, '累计阵亡保留为 1')
    assert(bb.reserves[C].length === 4 && !bb.reserves[C].includes(safeId), '备选池消耗所选武将')
    assert(!st.discard.some((c) => keep.includes(c.id)), '保留的手牌未进入弃牌堆')
    assert(st.discard.filter((c) => handBefore.includes(c.id) && !keep.includes(c.id)).length === 3, '未保留的 3 张手牌进入弃牌堆')
}

console.log('[血战到底：手牌不足 5 张时直接替补、不再询问留牌]')
{
    const st = playingState(6005)
    const bb = st.bloodyBattle!
    const safeId = 'sunquan'
    assert(!!getGeneralById(safeId) && !st.generals.some((g) => g.generalId === safeId), '测试替补武将不在场上')
    bb.reserves[C] = [safeId, ...bb.reserves[C].filter((id) => id !== safeId)].slice(0, 5)
    const victim = st.generals[2]
    victim.hand = victim.hand.slice(0, 3)
    const handIds = victim.hand.map((c) => c.id)
    handleDeath(st, null, victim)
    assert(bb.pendingReplace?.stage === 'general', '进入替补选将阶段')
    const err = handleRespond(st, HUMAN_PLAYER_ID, { generalId: safeId })
    assert(!err || !('error' in err), '选择替补武将成功')
    assert(bb.pendingReplace === undefined, '手牌 ≤5 时不进入留牌询问，直接完成替补')
    assert(st.pendingResponseQueue.length === 0, '替补完成后无遗留询问')
    const replaced = st.generals[2]
    assert(replaced.generalId === safeId && replaced.alive && replaced.hand.length === 3, '全部原有 3 张手牌保留给替补武将')
    assert(replaced.hand.every((c) => handIds.includes(c.id)), '保留的正是原手牌')
}

console.log('[血战到底：第 6 次阵亡立即判负]')
{
    const st = playingState(6006)
    const bb = st.bloodyBattle!
    bb.deaths[C] = 5
    const victim = st.generals[0]
    handleDeath(st, st.generals[4], victim)
    assert(bb.deaths[C] === 6, '冷色累计阵亡达到 6')
    assert(st.phase === GamePhase.GAME_OVER, '第 6 次阵亡立即进入终局')
    assert(st.winnerFaction === W, '冷色累计阵亡 6 名，暖色获胜')
    assert(bb.pendingReplace === undefined, '第 6 次阵亡不再进入替补选择')
    assert(st.pendingResponseQueue.length === 0, '第 6 次阵亡立即清空待响应，不再结算剩余阵亡询问')
    const over = checkGameOver(st)
    assert(over.over && over.winnerFaction === W, 'checkGameOver 也判定暖色胜')
    assert(over.reason !== undefined && /6/.test(String(over.reason)), '终局原因包含阵亡判负信息')
}

console.log('[血战到底：完整 AI 对局冒烟]')
{
    const experiments = {
        macro_pimc: false, play_rollout: false, value_prior: false,
        respond_rollout: false, negate_rollout: false,
    }
    loadPatchBank({
        warm: { id: 'bloody-check-fast', rules: [], experiments },
        cool: { id: 'bloody-check-fast', rules: [], experiments },
    })
    const st = createBloodyMatch(C, 6010, false)
    st.bloodyDraft!.candidates = BRAWL_POOL_IDS.slice(0, 24)
    draftToDeploy(st)
    const draft = st.bloodyDraft!
    const rW = bloodyDeployLineup(st, W, draft.picked[W].slice(0, 4))
    const rC = bloodyDeployLineup(st, C, draft.picked[C].slice(0, 4))
    assert(!rW || !('error' in rW), 'AI 对局暖色提交布阵')
    assert(!rC || !('error' in rC), 'AI 对局冷色提交布阵')
    setupBloodyPlay(st)
    const result = runSelfPlayLoop(6010, st, {
        resumeStalledOnStuck: true,
        maxRounds: 30,
        maxSteps: 4000,
        step: { resumeBeforeNegate: true },
    })
    assert(result.ok === true, `血战全 AI 对局无卡死（steps=${result.steps}，rounds=${st.roundState.roundNumber}）`)
    assert(!result.winner || result.winner === C || result.winner === W, '血战全 AI 对局产生合法胜方')
    assert((st.turnSerial ?? 0) > 0, '血战全 AI 对局实际推进了回合')
}

finishChecks('血战到底 检查')