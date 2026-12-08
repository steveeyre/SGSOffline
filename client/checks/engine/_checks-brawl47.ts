/**
 * 乱斗池第十六批（2026-12-08）：SP徐晃（长驱）/ 李傕郭汜（凶算）/ 曹彰（将驰，改版）。
 *
 * 片号说明：`_checks-brawl44.ts` 已被并行批次（界周瑜英姿等）占用，本片顺延为 brawl47。
 * buildMatch 的第一个参数落在 3–5 号位；本片把被测武将放在 3 号位。
 *
 * 运行：node scripts/run-engine-checks.mjs checks/engine/_checks-brawl47.ts
 */
import { BasicCardName, CardCategory, CardSuit, ResponseType, TrickCardName, TurnPhase } from 'sgsoffline-shared'
import { card, check, buildMatch as build, findPending, finishChecks, queue } from '../harness'
import { BRAWL_POOL_IDS, getGeneralById } from '../../src/engine/generals'
import { handleRespond, handleUseCard } from '../../src/engine/game-actions'
import { runCardUsedHooks } from '../../src/engine/game-actions/card-used-hooks'
import {
    CHANGQU, JIANGCHI, XIONGSUAN,
    maybeCaozhangJiangchi, maybeLijueXiongsuan,
} from '../../src/engine/game-actions/brawl44-skills'

const dodge = (id: string, suit: CardSuit = CardSuit.CLUB, value = 2) =>
    card(id, BasicCardName.DODGE, suit, value)
const slash = (id: string, suit: CardSuit = CardSuit.SPADE, value = 9) =>
    card(id, BasicCardName.ATTACK, suit, value)
const dismantle = (id: string, suit: CardSuit = CardSuit.SPADE, value = 3) =>
    card(id, TrickCardName.DISMANTLE, suit, value, CardCategory.TRICK)

console.log('[第十六批：SP徐晃 / 李傕郭汜 / 曹彰]')

/** 把队首的【闪】询问都拒掉（用该 pending 自己的 owner 回应，否则会被判「不是你需要响应」） */
function clearDodge(s: any): void {
    let guard = 0
    while (s.pendingResponseQueue[0]?.type === ResponseType.DODGE && guard++ < 8) {
        const idx = s.pendingResponseQueue[0].targetGeneralIndex
        handleRespond(s, s.generals[idx].playerId, { action: 'decline' } as any)
    }
}

// ── ①：定义与池成员 ────────────────────────────────────────
{
    const xh = getGeneralById('xuhuang_sp')
    const lj = getGeneralById('lijue_guosi')
    const cz = getGeneralById('caozhang')
    check('SP徐晃：4 血、魏势力、男性，只有长驱',
        xh?.maxHp === 4 && xh?.kingdom === 'wei' && xh?.gender === 'male'
        && xh.skills.length === 1 && xh.skills[0].id === CHANGQU,
        `${xh?.maxHp}/${xh?.kingdom}/${xh?.skills.map(s => s.id)}`)
    check('李傕郭汜：4 血、群势力、男性，只有凶算',
        lj?.maxHp === 4 && lj?.kingdom === 'qun' && lj?.gender === 'male'
        && lj.skills.length === 1 && lj.skills[0].id === XIONGSUAN,
        `${lj?.maxHp}/${lj?.kingdom}/${lj?.skills.map(s => s.id)}`)
    check('曹彰：4 血、魏势力、男性，只有将驰',
        cz?.maxHp === 4 && cz?.kingdom === 'wei' && cz?.gender === 'male'
        && cz.skills.length === 1 && cz.skills[0].id === JIANGCHI,
        `${cz?.maxHp}/${cz?.kingdom}/${cz?.skills.map(s => s.id)}`)
    check('三名都在乱斗池',
        ['xuhuang_sp', 'lijue_guosi', 'caozhang'].every(id => BRAWL_POOL_IDS.includes(id)),
        BRAWL_POOL_IDS.filter(id => ['xuhuang_sp', 'lijue_guosi', 'caozhang'].includes(id)))
}

// ── ②：长驱：候选只认偶数手牌 + 选牌 + 上/下家二选一 ──────────
{
    const s = build(['xuhuang_sp', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 4701)
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.turnSerial = 3
    s.deck = Array.from({ length: 12 }, (_, i) => dodge(`dk-${i}`, CardSuit.HEART, (i % 9) + 1))
    const xh = s.generals[3]
    xh.hand = [dodge('xh-h1'), dodge('xh-h2')]
    s.generals[0].hand = [dodge('a1'), dismantle('a2')]           // 偶数 → 合格，且有锦囊可借
    s.generals[1].hand = [dodge('b1'), dodge('b2'), dodge('b3')]  // 奇数 → 不合格
    s.generals[2].hand = [dodge('u1'), dodge('u2')]               // 上家，偶数 → 也合格
    runCardUsedHooks(s, xh, dodge('used-1'))
    const ask = s.pendingResponseQueue[0]
    check('长驱：只把偶数手牌的角色列进候选',
        ask?.type === ResponseType.SKILL_CHOOSE_TARGET
        && ((ask?.context as any)?.candidateIndices ?? []).includes(0)
        && !((ask?.context as any)?.candidateIndices ?? []).includes(1),
        (ask?.context as any)?.candidateIndices)
    handleRespond(s, xh.playerId, { targetIndices: [0] } as any)
    const pick = s.pendingResponseQueue[0]
    check('长驱：观看后要选一张牌（候选是对方的牌，不含闪）',
        pick?.type === ResponseType.SKILL_PICK_CARD
        && ((pick?.context as any)?.candidateCardIds ?? []).includes('a2')
        && !((pick?.context as any)?.candidateCardIds ?? []).includes('a1'),
        (pick?.context as any)?.candidateCardIds)
    handleRespond(s, xh.playerId, { cardId: 'a2' } as any)
    const side = s.pendingResponseQueue[0]
    const sideCands = ((side?.context as any)?.candidateIndices ?? []) as number[]
    check('长驱：可以选上家或下家（两个邻居都在候选里）',
        side?.type === ResponseType.SKILL_CHOOSE_TARGET && sideCands.length === 2,
        sideCands)
    // 选下家（座位 0 的下家是座位 1）
    handleRespond(s, xh.playerId, { targetIndices: [1] } as any)
    check('长驱：这张牌离开了原持有者（按原牌名使用，不折成【杀】）',
        !s.generals[0].hand.some(c => c.id === 'a2'), s.generals[0].hand.map(c => c.id))
}

// ── ③：长驱不限次数 + 下家无合法目标时不硬打 ──────────────────
{
    const s = build(['xuhuang_sp', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 4702)
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.turnSerial = 3
    s.deck = Array.from({ length: 12 }, (_, i) => dodge(`cx-${i}`, CardSuit.HEART, (i % 9) + 1))
    const xh = s.generals[3]
    s.generals[0].hand = [dodge('c1'), slash('c2')]   // 有【杀】才能借
    runCardUsedHooks(s, xh, dodge('used-2'))
    s.pendingResponseQueue = []
    runCardUsedHooks(s, xh, dodge('used-3'))
    check('长驱：同回合第二次使用牌仍然询问（不限次数）',
        s.pendingResponseQueue[0]?.type === ResponseType.SKILL_CHOOSE_TARGET,
        s.pendingResponseQueue[0]?.type)
}

// ── ④：凶算：摸三张 → 可以使用一张【杀】→ 1 点伤害 + 重置 ──────
{
    const s = build(['lijue_guosi', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 4703)
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.TURN_START
    s.activeGeneralIndex = 3
    s.turnSerial = 3
    // 牌堆首尾各放一张【杀】，摸三张后手里一定有【杀】
    s.deck = [slash('xs-slash'), dodge('xs-1'), dodge('xs-2'),
        ...Array.from({ length: 9 }, (_, i) => dodge(`xs-${i + 3}`, CardSuit.HEART, (i % 9) + 1)),
        slash('xs-slash-bottom')]
    const lj = s.generals[3]
    lj.hand = []
    const target = s.generals[5]
    target.hp = 4
    target.maxHp = 4
    target.usedLimitedSkills.push('fake_limited_a', 'fake_limited_b')
    // 让价值判断成立：场上有人的限定技已经用掉
    s.generals[4].usedLimitedSkills.push('fake_limited_c')
    const asked = maybeLijueXiongsuan(s, lj)
    check('凶算：准备阶段弹出选人框', asked && s.pendingResponseQueue[0]?.type === ResponseType.SKILL_CHOOSE_TARGET, asked)
    handleRespond(s, lj.playerId, { targetIndices: [3] } as any)
    const slashAsk = s.pendingResponseQueue[0]
    check('凶算：摸三张后问「可以使用一张【杀】」',
        slashAsk?.type === ResponseType.SKILL_CHOOSE_TARGET
        && String((slashAsk?.context as any)?.skillId) === `${XIONGSUAN}_slash`,
        (slashAsk?.context as any)?.skillId)
    handleRespond(s, lj.playerId, { targetIndices: [2] } as any)
    clearDodge(s)
    const dmgAsk = findPending(s, `${XIONGSUAN}_damage`)
    check('凶算：用【杀】之后进入「1 点伤害 + 重置」的选人',
        dmgAsk?.type === ResponseType.SKILL_CHOOSE_TARGET,
        queue(s))
    const hpBefore = target.hp
    handleRespond(s, lj.playerId, { targetIndices: [5] } as any)
    check('凶算：目标受到 1 点伤害', target.hp === hpBefore - 1 || !target.alive, `${hpBefore}→${target.hp}`)
    check('凶算：重置了目标一个限定技',
        target.usedLimitedSkills.length === 1 && target.usedLimitedSkills[0] === 'fake_limited_b',
        target.usedLimitedSkills)
    check('凶算：记入已用的限定技', lj.usedLimitedSkills.includes(XIONGSUAN), lj.usedLimitedSkills)
}

// ── ⑤：凶算的价值判断 ────────────────────────────────────
{
    const s = build(['lijue_guosi', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 4704)
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.TURN_START
    s.activeGeneralIndex = 3
    const lj = s.generals[3]
    for (const g of s.generals) if (g !== lj) { g.hp = g.maxHp; g.usedLimitedSkills = [] }
    check('凶算：没有收益时不发动', maybeLijueXiongsuan(s, lj) === false, s.pendingResponseQueue.length)
    s.generals[5].hp = 1
    check('凶算：能收掉残血时才发动', maybeLijueXiongsuan(s, lj) === true, s.pendingResponseQueue.length)
}

// ── ⑥：将驰：两次选人 → 摸三张/使用【杀】二选一 → 翻面 ─────────
{
    const s = build(['caozhang', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 4705)
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.TURN_START
    s.activeGeneralIndex = 3
    s.turnSerial = 3
    s.deck = Array.from({ length: 14 }, (_, i) => dodge(`jc-${i}`, CardSuit.HEART, (i % 9) + 1))
    const cz = s.generals[3]
    cz.hand = [slash('jc-slash', CardSuit.SPADE, 10)]
    const asked = maybeCaozhangJiangchi(s, cz)
    check('将驰：准备阶段弹出第一名角色的选人框', asked && s.pendingResponseQueue[0]?.type === ResponseType.SKILL_CHOOSE_TARGET, asked)
    // 常见用法：第一名选自己
    handleRespond(s, cz.playerId, { targetIndices: [3] } as any)
    check('将驰：还要选第二名角色（不能与自己重复）',
        s.pendingResponseQueue[0]?.type === ResponseType.SKILL_CHOOSE_TARGET
        && !((s.pendingResponseQueue[0]?.context as any)?.candidateIndices ?? []).includes(3),
        (s.pendingResponseQueue[0]?.context as any)?.candidateIndices)
    handleRespond(s, cz.playerId, { targetIndices: [5] } as any)
    const mode = s.pendingResponseQueue[0]
    check('将驰：含自己 → 给出「摸三张 / 使用一张【杀】」的选项',
        mode?.type === ResponseType.SKILL_ACTIVATE_CONFIRM
        && (((mode?.context as any)?.options ?? []) as any[]).length === 2,
        (mode?.context as any)?.options)
    check('将驰：两人都挂上本回合标记',
        cz.caozhangJiangchiTurn === 3 && s.generals[5].caozhangJiangchiTurn === 3,
        `${cz.caozhangJiangchiTurn}/${s.generals[5].caozhangJiangchiTurn}`)
    // 选「使用一张【杀】」→ 再选目标
    handleRespond(s, cz.playerId, { action: 'slash' } as any)
    const slashTarget = s.pendingResponseQueue[0]
    check('将驰：选【杀】后要指定目标',
        slashTarget?.type === ResponseType.SKILL_CHOOSE_TARGET
        && String((slashTarget?.context as any)?.skillId) === `${JIANGCHI}_slash`,
        queue(s))
    handleRespond(s, cz.playerId, { targetIndices: [2] } as any)
    clearDodge(s)
    check('将驰：使用了手里的【杀】', !cz.hand.some(c => c.id === 'jc-slash'), cz.hand.map(c => c.id))
    check('将驰：使用基本牌后翻面', cz.flipped === true, cz.flipped)
    // 再使用一张基本牌 → 翻回正面
    cz.hand.push(dodge('jc-second'))
    runCardUsedHooks(s, cz, cz.hand[cz.hand.length - 1])
    check('将驰：第二次使用基本牌翻回正面', cz.flipped !== true, cz.flipped)
}

// ── ⑦：将驰不含自己时只挂标记、不弹选项 ────────────────────
{
    const s = build(['caozhang', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 4706)
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.TURN_START
    s.activeGeneralIndex = 3
    s.turnSerial = 3
    const cz = s.generals[3]
    maybeCaozhangJiangchi(s, cz)
    handleRespond(s, cz.playerId, { targetIndices: [0] } as any)
    handleRespond(s, cz.playerId, { targetIndices: [4] } as any)
    check('将驰：两名角色都不含自己时不要求二选一',
        !s.pendingResponseQueue.some(p => p.type === ResponseType.SKILL_ACTIVATE_CONFIRM), queue(s))
    check('将驰：别人的标记照挂',
        s.generals[0].caozhangJiangchiTurn === 3 && s.generals[4].caozhangJiangchiTurn === 3,
        `${s.generals[0].caozhangJiangchiTurn}/${s.generals[4].caozhangJiangchiTurn}`)
    check('将驰：不含自己时不会触发翻面钩子',
        s.generals[0].caozhangJiangchiTurn !== undefined
        && (runCardUsedHooks(s, cz, dodge('cz-x')), cz.flipped !== true), cz.flipped)
}

// ── ⑧：长驱由「使用【杀】」触发（【杀】走 handleSlashUse，结算收尾才补使用钩子） ──
{
    const s = build(['xuhuang_sp', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 4707)
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.turnSerial = 3
    s.deck = Array.from({ length: 12 }, (_, i) => dodge(`sq-${i}`, CardSuit.HEART, (i % 9) + 1))
    const xh = s.generals[3]
    xh.hand = [slash('xh-slash', CardSuit.SPADE, 8)]
    s.generals[2].hand = [dismantle('sq-a'), dodge('sq-b')]   // 偶数 + 有可外借的锦囊
    handleUseCard(s, xh.playerId, { cardId: 'xh-slash', targetIndices: [2] } as any)
    clearDodge(s)
    check('长驱：使用【杀】结算后也会询问（【杀】不再漏触发使用钩子）',
        s.pendingResponseQueue.some(p => String((p.context as any)?.skillId ?? '') === CHANGQU),
        queue(s))
}

finishChecks('乱斗池第十六批')
